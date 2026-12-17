// Lettura dei Run / 工单 / messaggi di orchestrazione dalla CLI di Orca, e mappatura pura dei record
// grezzi nel modello di `src/osa.ts`. Adattata (MIT) da rengaryang/orca-review-board v0.2.6
// (src/osaCollect.ts). Ogni comando passa da `Esegui` (solo lettura) e i server abbinati si chiedono
// con `--environment`.
import {
  ACTIVE_RUN_DETAIL_CACHE_TTL_MS,
  COMPLETED_TASK_STATUSES,
  DEFAULT_DETAIL_RUNS_PER_HOST,
  DEFAULT_INBOX_LIMIT,
  RUN_DETAIL_CACHE_TTL_MS,
  RUN_HISTORY_MAX_AGE_MS,
  RUN_METADATA_CACHE_TTL_MS,
  blockedQuestion,
  isSystemReceipt,
  pendingReviewDate,
  type MessageView,
  type RunAgentOption,
  type RunProjectView,
  type RunView,
  type TaskView,
  type WorkerView,
  type WorkspaceView
} from './osa'
import { LOCAL_HOST, hostLabel } from './revisione'

/** Esegue un comando di lettura e restituisce `result` (già scartato l'involucro `{ ok, result }`). */
export type Esegui = (argomenti: string[]) => Promise<any>

/** Un'Orca che si legge: questo computer o un server abbinato. */
export interface BoardHost {
  key: string
  name: string
  kind: 'local' | 'remote'
  id: string
  sshConnected: boolean | null
}

export const LOCAL_HOST_INFO: BoardHost = {
  key: LOCAL_HOST,
  name: hostLabel(LOCAL_HOST),
  kind: 'local',
  id: LOCAL_HOST,
  sshConnected: null
}

export interface CollectOptions {
  limit?: number
  force?: boolean
  includeHistory?: boolean
  historyMaxAgeMs?: number
  inboxLimit?: number
  maxDetailedRuns?: number
  metadataTtlMs?: number
  detailTtlMs?: number
  activeDetailTtlMs?: number
  cache?: RunCollectionCache
  now?: number
}

export interface HostRunCollection {
  host: BoardHost
  ok: boolean
  runs: RunView[]
  workspaces: WorkspaceView[]
  projects: RunProjectView[]
  agents: RunAgentOption[]
  warnings: string[]
  more: boolean
  error?: string
  fetchedAt?: number
}

export interface HostMetadataCacheEntry {
  at: number
  workspaces: WorkspaceView[]
  projects: RunProjectView[]
  agents: RunAgentOption[]
  terminals: Record<string, any>[]
}

export interface RunDetailCacheEntry {
  updatedAt: string
  at: number
  active: boolean
  tasks: Record<string, any>[]
  workers: Record<string, any>[]
}

export interface RunCollectionCache {
  metadata: Map<string, HostMetadataCacheEntry>
  details: Map<string, RunDetailCacheEntry>
}

export function createRunCollectionCache(): RunCollectionCache {
  return { metadata: new Map(), details: new Map() }
}

export interface RunReadInput {
  host: BoardHost
  rawRun: Record<string, any>
  rawTasks: Record<string, any>[]
  rawWorkers: Record<string, any>[]
  rawMessages: Record<string, any>[]
  workspaces?: WorkspaceView[]
  projects?: RunProjectView[]
}

export function parseJsonValue(value: unknown): any {
  if (typeof value !== 'string') return value || {}
  try {
    return JSON.parse(value)
  } catch {
    return {}
  }
}

// I timestamp di SQLite senza fuso sono UTC.
export function normalizeTime(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value)
    return Number.isFinite(date.getTime()) ? date.toISOString() : ''
  }
  if (typeof value !== 'string' || !value.trim()) return ''
  const clean = value.trim()
  if (/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(clean)) return `${clean.replace(' ', 'T')}Z`
  return clean
}

export function mapWorkerRow(worker: Record<string, any>): WorkerView {
  const projection = worker.projection && typeof worker.projection === 'object' ? worker.projection : {}
  const resource = worker.resource && typeof worker.resource === 'object' ? worker.resource : {}
  const agent = projection.provider?.id || worker.agent || ''
  return {
    dispatchId: String(worker.dispatchId || worker.dispatch_id || '').trim(),
    taskId: String(worker.taskId || worker.task_id || '').trim(),
    state: String(projection.outcome || worker.workerState || worker.state || '').trim(),
    liveness: String(projection.liveness?.verdict || '').trim(),
    activity: String(projection.stage?.activity || '').trim(),
    agent,
    agentSource: projection.provider ? 'dispatch record' : '',
    terminal: String(worker.agentTerminalHandle || resource.terminalHandle || worker.terminal || '').trim(),
    terminalState: String(worker.terminalState || '').trim(),
    workspace: String(projection.workspace?.id || resource.worktreeId || '').trim(),
    hostId: String(projection.host?.id || worker.hostId || '').trim(),
    updatedAt: normalizeTime(
      resource.releaseCompletedAt || resource.releaseRequestedAt || projection.liveness?.observedAt || worker.updatedAt
    )
  }
}

function mapDependencies(rawTask: Record<string, any>, rawTasks: Record<string, any>[]): string[] {
  const parsed = parseJsonValue(rawTask.deps ?? rawTask.dependencies)
  const values: unknown[] = Array.isArray(parsed) ? parsed : []
  const names: string[] = []
  for (const value of values) {
    if (typeof value !== 'string' || !value.trim()) continue
    const dependency = rawTasks.find((candidate) => candidate.id === value)
    if (!dependency) {
      names.push(value)
      continue
    }
    if (!COMPLETED_TASK_STATUSES.has(String(dependency.status || ''))) {
      names.push(String(dependency.task_title || dependency.title || dependency.display_name || value))
    }
  }
  return names
}

export function mapTaskRow(
  rawTask: Record<string, any>,
  rawTasks: Record<string, any>[],
  workers: WorkerView[] = [],
  runId = ''
): TaskView {
  const resultPayload = parseJsonValue(rawTask.result)
  const resultRecord = resultPayload && typeof resultPayload === 'object' && !Array.isArray(resultPayload) ? resultPayload : {}
  const resultText =
    typeof resultRecord.body === 'string' && resultRecord.body
      ? resultRecord.body
      : typeof resultRecord.subject === 'string' && resultRecord.subject
        ? resultRecord.subject
        : typeof rawTask.result === 'string' && !rawTask.result.trim().startsWith('{')
          ? rawTask.result
          : ''
  const status = String(rawTask.status || 'unknown')
  const dispatchId = String(rawTask.dispatch_id || rawTask.dispatchId || '').trim()
  const worker = workers.find((candidate) => dispatchId && candidate.dispatchId === dispatchId) || workers.find((candidate) => candidate.taskId === rawTask.id)
  const view: TaskView = {
    id: String(rawTask.id || ''),
    runId: String(rawTask.run_id || rawTask.runId || runId || ''),
    title: String(rawTask.task_title || rawTask.title || rawTask.display_name || 'Unnamed task'),
    status,
    spec: String(rawTask.spec || ''),
    result: resultText,
    resultTitle: typeof resultRecord.subject === 'string' ? resultRecord.subject : '',
    resultSource: typeof resultRecord.provenance === 'string' ? resultRecord.provenance : '',
    dependencies: mapDependencies(rawTask, rawTasks),
    updatedAt: normalizeTime(rawTask.updated_at || rawTask.updatedAt || rawTask.completed_at || rawTask.created_at),
    dispatchId: dispatchId || worker?.dispatchId || '',
    assignee: String(rawTask.assignee_handle || rawTask.assignee || '').trim(),
    ...(worker ? { worker } : {})
  }
  if (status === 'pending') {
    const reviewDate = pendingReviewDate(resultText)
    if (reviewDate) view.reviewDate = reviewDate
  }
  if (status === 'blocked') view.blockedQuestion = blockedQuestion(view)
  return view
}

const REPLY_TYPES = new Set(['answer', 'status', 'worker_done', 'merge_ready', 'decision_gate'])
const REQUEST_TYPES = new Set(['question', 'escalation', 'handoff', 'dispatch'])

export function computeReplied(messages: MessageView[], runRaw: Record<string, any>): Map<string, string> {
  const repliedBy = new Map<string, string>()
  const sorted = [...messages].sort((left, right) => (Date.parse(left.createdAt) || 0) - (Date.parse(right.createdAt) || 0))
  const runId = String(runRaw.id || '')
  const coordinator = String(runRaw.coordinator_handle || '').trim()
  const runHandle = runId ? `run:${runId}` : ''
  for (const message of sorted) {
    if (!message.id) continue
    const messageTs = Date.parse(message.createdAt) || 0
    const recipients = new Set<string>()
    if (message.to) recipients.add(message.to)
    if (runHandle && message.to === runHandle && coordinator) recipients.add(coordinator)
    if (message.dispatchId) recipients.add(`dispatch:${message.dispatchId}`)

    const reply = sorted.find((candidate) => {
      if (!candidate.id || candidate.id === message.id) return false
      const replyTs = Date.parse(candidate.createdAt) || 0
      if (messageTs > 0 && replyTs > 0 && replyTs <= messageTs) return false
      if (candidate.from && candidate.from === message.from) return false
      const fromRecipient =
        recipients.has(candidate.from) ||
        (runHandle && message.to === runHandle && !!coordinator && candidate.from === coordinator)
      if (!fromRecipient) return false
      const directThread = Boolean(candidate.threadId) && candidate.threadId === message.id
      const toOriginalSender =
        !candidate.to ||
        candidate.to === message.from ||
        (message.dispatchId && candidate.to === `dispatch:${message.dispatchId}`) ||
        candidate.to === message.to
      const sameThread = Boolean(message.threadId) && candidate.threadId === message.threadId
      const looksLikeReply = REPLY_TYPES.has(candidate.type) || REQUEST_TYPES.has(message.type)
      return (directThread && toOriginalSender) || (sameThread && looksLikeReply && toOriginalSender)
    })
    if (reply?.id) repliedBy.set(message.id, reply.id)
  }
  return repliedBy
}

export function messageViews(rawMessages: Record<string, any>[], runRaw: Record<string, any>): MessageView[] {
  const mapped: MessageView[] = rawMessages.map((message) => {
    const payload = parseJsonValue(message.payload)
    const subject = String(message.subject || '')
    const body = String(message.body || '')
    const deliveredAt = normalizeTime(message.delivered_at || message.deliveredAt)
    const read = message.read
    const unread = read === 0 || read === false || read === '0'
    return {
      id: String(message.id || ''),
      from: String(message.from_handle || message.from || ''),
      to: String(message.to_handle || message.to || ''),
      subject,
      body,
      type: String(message.type || ''),
      createdAt: normalizeTime(message.created_at || message.createdAt),
      unread,
      deliveredAt,
      delivered: Boolean(deliveredAt),
      taskId: String(payload?.taskId || payload?.task_id || ''),
      dispatchId: String(payload?.dispatchId || payload?.dispatch_id || ''),
      threadId: String(message.thread_id || ''),
      replied: false,
      source: String(payload?.source || ''),
      systemReceipt: isSystemReceipt({ id: String(message.id || ''), subject, body })
    }
  })
  const repliedBy = computeReplied(mapped, runRaw)
  return mapped.map((message) => {
    const replyId = repliedBy.get(message.id)
    return replyId ? { ...message, replied: true, repliedBy: replyId } : message
  })
}

function runName(rawRun: Record<string, any>, tasks: TaskView[], runId: string): string {
  if (typeof rawRun.name === 'string' && rawRun.name.trim()) return rawRun.name.trim()
  const objective = typeof rawRun.objective === 'string' ? rawRun.objective.trim() : ''
  if (objective && !/^osa\s+[a-f0-9]{16}/i.test(objective)) return objective
  return tasks[0]?.title || runId
}

export function readRunFromRaw(input: RunReadInput): RunView {
  const { host, rawRun, rawTasks, rawWorkers, rawMessages } = input
  const runId = String(rawRun.id || '')
  const workers = rawWorkers.map(mapWorkerRow)
  const tasks = rawTasks.map((task) => mapTaskRow(task, rawTasks, workers, runId))
  const messages = messageViews(
    rawMessages.filter((message) => String(message.run_id || message.runId || '') === runId),
    rawRun
  )
  const project = String(rawRun.project || rawRun.projectId || rawRun.project_id || '')
  const projectName = (input.projects || []).find((candidate) => candidate.id === project)?.name || project
  const handle = String(rawRun.coordinator_handle || '').trim()
  const updatedAt =
    normalizeTime(rawRun.updated_at || rawRun.updatedAt) ||
    [...tasks.map((task) => task.updatedAt), ...messages.map((message) => message.createdAt)]
      .filter((value) => Number.isFinite(Date.parse(value)))
      .sort((a, b) => Date.parse(b) - Date.parse(a))[0] ||
    ''
  return {
    runId,
    name: runName(rawRun, tasks, runId),
    objective: String(rawRun.objective || ''),
    project,
    projectName,
    handle,
    canReassess: Boolean(handle),
    activeTaskCount: tasks.filter((task) => ['pending', 'ready', 'dispatched'].includes(task.status)).length,
    tasks,
    workers,
    messages,
    updatedAt,
    host: host.key,
    hostName: hostLabel(host.key)
  }
}

const envArgs = (host: BoardHost): string[] => (host.kind === 'remote' ? ['--environment', host.key] : [])

async function workersFor(esegui: Esegui, host: BoardHost, runId: string): Promise<Record<string, any>[]> {
  const result = await esegui(['orchestration', 'worker-list', '--run', runId, '--limit', '100', '--full', ...envArgs(host)])
  return Array.isArray(result?.workers) ? result.workers : []
}

function runUpdatedAt(rawRun: Record<string, any>): string {
  return normalizeTime(rawRun.updated_at || rawRun.updatedAt || rawRun.created_at || rawRun.createdAt)
}

function runUpdatedMs(rawRun: Record<string, any>): number {
  const ms = Date.parse(runUpdatedAt(rawRun))
  return Number.isFinite(ms) ? ms : 0
}

function runIsActive(tasks: Record<string, any>[], workers: Record<string, any>[]): boolean {
  const activeStatuses = new Set(['pending', 'ready', 'dispatched'])
  if (tasks.some((task) => activeStatuses.has(String(task.status || '')))) return true
  return workers.some((worker) => {
    const projection = worker.projection && typeof worker.projection === 'object' ? worker.projection : {}
    return String(projection.liveness?.verdict || worker.liveness || '') === 'live'
  })
}

function rowsOf(result: unknown, key: string): Record<string, any>[] {
  if (!result || typeof result !== 'object' || !(key in result)) return []
  const rows = (result as Record<string, unknown>)[key]
  return Array.isArray(rows) ? (rows as Record<string, any>[]) : []
}

export async function collectHostRuns(esegui: Esegui, host: BoardHost, options: CollectOptions = {}): Promise<HostRunCollection> {
  const empty: HostRunCollection = { host, ok: false, runs: [], workspaces: [], projects: [], agents: [], warnings: [], more: false }
  if (host.kind === 'remote' && host.sshConnected === false) {
    return { ...empty, error: `SSH tunnel is not connected (${host.name})` }
  }
  const limit = Math.max(1, Math.min(200, Math.trunc(options.limit ?? 40)))
  const nowMs = options.now ?? Date.now()
  const warnings: string[] = []

  let rawRuns: Record<string, any>[] = []
  let more = false
  try {
    const listResult = await esegui(['orchestration', 'run-list', '--limit', String(limit), '--full', ...envArgs(host)])
    rawRuns = rowsOf(listResult, 'runs')
    more = Boolean(listResult?.nextCursor || listResult?.more)
  } catch (error) {
    return { ...empty, error: error instanceof Error ? error.message : String(error) }
  }

  const inboxLimit = Math.max(1, Math.min(1000, Math.trunc(options.inboxLimit ?? DEFAULT_INBOX_LIMIT)))
  const cache = options.cache
  const metadataTtlMs = options.metadataTtlMs ?? RUN_METADATA_CACHE_TTL_MS
  const cachedMetadata = cache?.metadata.get(host.key)
  const useCachedMetadata = Boolean(!options.force && cachedMetadata && nowMs - cachedMetadata.at < metadataTtlMs)
  const inboxPromise = esegui(['orchestration', 'inbox', '--limit', String(inboxLimit), '--full', ...envArgs(host)]).catch((error) => {
    warnings.push(`Messages could not be read: ${error instanceof Error ? error.message : String(error)}`)
    return { messages: [] as Record<string, any>[] }
  })

  let projects: RunProjectView[]
  let workspaces: WorkspaceView[]
  let terminals: Record<string, any>[]
  let agents: RunAgentOption[]
  let inboxResult: { messages: Record<string, any>[] }
  if (useCachedMetadata && cachedMetadata) {
    inboxResult = await inboxPromise
    projects = cachedMetadata.projects
    workspaces = cachedMetadata.workspaces
    terminals = cachedMetadata.terminals
    agents = cachedMetadata.agents
  } else {
    const [inbox, worktreesResult, projectsResult, terminalsResult, agentsResult] = await Promise.all([
      inboxPromise,
      esegui(['worktree', 'ps', '--limit', '300', ...envArgs(host)]).catch((error) => {
        warnings.push(`Workspaces could not be read: ${error instanceof Error ? error.message : String(error)}`)
        return { worktrees: [] as Record<string, any>[], failed: true }
      }),
      esegui(['project', 'list', ...envArgs(host)]).catch((error) => {
        warnings.push(`Projects could not be read: ${error instanceof Error ? error.message : String(error)}`)
        return { projects: [] as Record<string, any>[], failed: true }
      }),
      esegui(['terminal', 'list', '--limit', '10000', ...envArgs(host)]).catch(() => ({ terminals: [] as Record<string, any>[], failed: true })),
      esegui(['agent', 'installed', ...envArgs(host)]).catch(() => ({ agents: [] as Record<string, any>[], failed: true }))
    ])
    inboxResult = inbox
    projects = rowsOf(projectsResult, 'projects').map((project) => ({
      id: String(project.id || ''),
      name: String(project.displayName || project.name || project.id || ''),
      host: host.key
    }))
    workspaces = rowsOf(worktreesResult, 'worktrees').map((worktree) => {
      const project = String(worktree.projectId || worktree.repoId || '')
      const path = String(worktree.path || '')
      return {
        id: String(worktree.id || ''),
        name: String(worktree.displayName || path.split(/[\\/]/).filter(Boolean).pop() || worktree.id || ''),
        path,
        project,
        projectName: projects.find((candidate) => candidate.id === project)?.name || project,
        host: host.key
      }
    })
    terminals = rowsOf(terminalsResult, 'terminals')
    agents = rowsOf(agentsResult, 'agents')
      .filter((agent) => typeof agent?.id === 'string' && agent.id.trim())
      .map((agent) => ({ id: String(agent.id).trim(), name: String(agent.name || agent.id).trim(), host: host.key }))
    const metadataComplete = !(
      (worktreesResult as { failed?: boolean }).failed ||
      (projectsResult as { failed?: boolean }).failed ||
      (terminalsResult as { failed?: boolean }).failed ||
      (agentsResult as { failed?: boolean }).failed
    )
    if (cache && metadataComplete) cache.metadata.set(host.key, { at: nowMs, workspaces, projects, agents, terminals })
  }
  const inboxMessages = Array.isArray(inboxResult.messages) ? inboxResult.messages : []

  const includeHistory = options.includeHistory === true
  const historyMaxAgeMs = options.historyMaxAgeMs ?? RUN_HISTORY_MAX_AGE_MS
  const historyCutoff = historyMaxAgeMs > 0 ? nowMs - historyMaxAgeMs : Number.NEGATIVE_INFINITY
  const detailKey = (rawRun: Record<string, any>): string => `${host.key}::${String(rawRun.id || '')}`
  const candidates = includeHistory
    ? [...rawRuns]
    : rawRuns.filter((rawRun) => {
        if (String(rawRun?.id || '') === 'run_unbound') return true
        const cached = cache?.details.get(detailKey(rawRun))
        if (cached?.active) return true
        const updatedMs = runUpdatedMs(rawRun)
        return updatedMs <= 0 || updatedMs >= historyCutoff
      })
  const maxDetailedRuns = Math.max(1, Math.min(200, Math.trunc(options.maxDetailedRuns ?? DEFAULT_DETAIL_RUNS_PER_HOST)))
  candidates.sort((left, right) => {
    const leftUnbound = String(left?.id || '') === 'run_unbound' ? 1 : 0
    const rightUnbound = String(right?.id || '') === 'run_unbound' ? 1 : 0
    if (leftUnbound !== rightUnbound) return rightUnbound - leftUnbound
    const leftActive = cache?.details.get(detailKey(left))?.active ? 1 : 0
    const rightActive = cache?.details.get(detailKey(right))?.active ? 1 : 0
    if (leftActive !== rightActive) return rightActive - leftActive
    return runUpdatedMs(right) - runUpdatedMs(left)
  })
  const detailedRawRuns = candidates.slice(0, maxDetailedRuns)
  const detailTtlMs = options.detailTtlMs ?? RUN_DETAIL_CACHE_TTL_MS
  const activeDetailTtlMs = options.activeDetailTtlMs ?? ACTIVE_RUN_DETAIL_CACHE_TTL_MS
  const runs: RunView[] = []

  for (let index = 0; index < detailedRawRuns.length; index += 2) {
    const batch = await Promise.all(
      detailedRawRuns.slice(index, index + 2).map(async (rawRun) => {
        const key = detailKey(rawRun)
        const updatedAt = runUpdatedAt(rawRun)
        const cached = cache?.details.get(key)
        let rawTasks: Record<string, any>[]
        let rawWorkers: Record<string, any>[]
        const cacheFresh = Boolean(cached && cached.updatedAt === updatedAt && nowMs - cached.at < (cached.active ? activeDetailTtlMs : detailTtlMs))
        if (!options.force && cached && cacheFresh) {
          rawTasks = cached.tasks
          rawWorkers = cached.workers
        } else {
          try {
            const [tasksResponse, workers] = await Promise.all([
              esegui(['orchestration', 'task-list', '--run', String(rawRun.id || ''), '--full', ...envArgs(host)]),
              workersFor(esegui, host, String(rawRun.id || ''))
            ])
            rawTasks = rowsOf(tasksResponse, 'tasks')
            rawWorkers = workers
            cache?.details.set(key, { updatedAt, at: nowMs, active: runIsActive(rawTasks, rawWorkers), tasks: rawTasks, workers: rawWorkers })
          } catch (error) {
            if (cached) {
              warnings.push(`${rawRun.id} refresh failed, showing cached data: ${error instanceof Error ? error.message : String(error)}`)
              rawTasks = cached.tasks
              rawWorkers = cached.workers
            } else {
              warnings.push(`${rawRun.id} could not be read: ${error instanceof Error ? error.message : String(error)}`)
              return null
            }
          }
        }
        try {
          const view = readRunFromRaw({ host, rawRun, rawTasks, rawWorkers, rawMessages: inboxMessages, workspaces, projects })
          for (const worker of view.workers) {
            if (!worker.terminal) continue
            const found = terminals.find((candidate) => candidate.handle === worker.terminal || candidate.id === worker.terminal || candidate.terminalId === worker.terminal)
            if (found) {
              if (!worker.agent && found.agentIdentity) {
                worker.agent = String(found.agentIdentity)
                worker.agentSource = 'current window'
              }
              if (!worker.workspace) worker.workspace = String(found.worktreeId || found.workspaceId || '')
            }
          }
          return view
        } catch (error) {
          warnings.push(`${rawRun.id} could not be read: ${error instanceof Error ? error.message : String(error)}`)
          return null
        }
      })
    )
    runs.push(...batch.filter((run): run is RunView => run !== null))
  }

  return { host, ok: true, runs, workspaces, projects, agents, warnings, more, fetchedAt: Date.now() }
}

export interface AllHostsRunCollection {
  hosts: HostRunCollection[]
  warnings: string[]
}

export async function collectRunsAcrossHosts(esegui: Esegui, hosts: BoardHost[], options: CollectOptions = {}): Promise<AllHostsRunCollection> {
  const outcomes = await Promise.all(
    hosts.map(async (host): Promise<HostRunCollection> => {
      try {
        return await collectHostRuns(esegui, host, options)
      } catch (error) {
        return { host, ok: false, runs: [], workspaces: [], projects: [], agents: [], warnings: [], more: false, error: error instanceof Error ? error.message : String(error) }
      }
    })
  )
  const warnings: string[] = []
  for (const outcome of outcomes) {
    if (!outcome.ok) {
      warnings.push(`${outcome.host.key === LOCAL_HOST ? 'This computer' : `Host "${outcome.host.name}"`} Run/ticket read failed: ${outcome.error || 'unknown error'}`)
    }
    for (const warning of outcome.warnings) warnings.push(`${outcome.host.key === LOCAL_HOST ? 'This computer' : outcome.host.name}: ${warning}`)
  }
  return { hosts: outcomes, warnings }
}
