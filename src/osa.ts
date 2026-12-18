// Il modello dei Run / 工单 / messaggi di orchestrazione e la sua macchina a tre stati, con le query pure
// per la vista Runs. Adattato (MIT) da rengaryang/orca-review-board v0.2.6 (src/osaProtocol.ts,
// src/osaState.ts, src/osaCache.ts). Testi visibili in inglese, come quelli di Regia.
//
// Sta in sola lettura verso l'orchestrazione: solo i clic espliciti della persona chiamano
// `orchestration reply` o `orchestration send`.
import { hashText } from './revisione'

export const PLUGIN_VERSION = '0.13.0'
export const SUPPORTED_SCHEMA_VERSION = 1
export const PLUGIN_ENGINES = '>=1.4.299'
export const MIN_ORCA_VERSION = '1.4.299'

/** Un Run/工单 vecchio e chiuso diventa storia oltre questa età. */
export const RUN_HISTORY_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000
/** Un task blocked/failed/overdue con finestra di esecuzione finita si archivia dopo questa grazia. */
export const RUN_LOST_GRACE_MS = 60 * 60 * 1000
export const DEFAULT_INBOX_LIMIT = 100
export const DEFAULT_DETAIL_RUNS_PER_HOST = 8
export const RUN_METADATA_CACHE_TTL_MS = 5 * 60 * 1000
export const RUN_DETAIL_CACHE_TTL_MS = 5 * 60 * 1000
export const ACTIVE_RUN_DETAIL_CACHE_TTL_MS = 20 * 1000

export const ACTIVE_TASK_STATUSES = new Set(['pending', 'ready', 'dispatched'])
export const COMPLETED_TASK_STATUSES = new Set(['completed', 'succeeded', 'success', 'done'])
export const TERMINAL_TASK_STATUSES = new Set([
  'completed',
  'succeeded',
  'success',
  'done',
  'cancelled',
  'canceled'
])

export type QueueScanEvery = 'off' | '15m' | '30m' | '1h' | '6h'
export const QUEUE_SCAN_INTERVALS: readonly QueueScanEvery[] = ['off', '15m', '30m', '1h', '6h']

export interface RunBoardSettingsView {
  queueScanEvery: QueueScanEvery
  notifyOnBlocked: boolean
  notifyOnOverdue: boolean
  notifyOnFailed: boolean
  notifyOnReviewReady: boolean
  showCompleted: boolean
  showLastReply: boolean
  includeBots: boolean
  seedExistingDoneOnFirstRun: boolean
}

export interface MessageView {
  id: string
  from: string
  to: string
  subject: string
  body: string
  type: string
  createdAt: string
  unread: boolean
  deliveredAt: string
  delivered: boolean
  taskId: string
  dispatchId: string
  threadId: string
  replied: boolean
  repliedBy?: string
  source: string
  systemReceipt: boolean
}

export function isSystemReceipt(message: Pick<MessageView, 'id' | 'subject' | 'body'> & { systemReceipt?: boolean }): boolean {
  return (
    message.systemReceipt === true ||
    message.id.toLowerCase().startsWith('msg_stop_') ||
    /did\s+not\s+reach|reach\s+the\s+finished\s+worker|worker\s+stopped\s+without\s+reporting|waiting\s+on\s+a\s+prompt/i.test(
      `${message.subject} ${message.body}`
    )
  )
}

export interface WorkerView {
  dispatchId: string
  taskId: string
  state: string
  liveness: string
  activity: string
  agent: string
  agentSource: string
  terminal: string
  terminalState: string
  workspace: string
  hostId: string
  updatedAt: string
}

/** La finestra di esecuzione del worker è finita/rilasciata: un task bloccato o fallito non si può più riprendere. */
export function workerWindowEnded(worker: Pick<WorkerView, 'state' | 'liveness'> | undefined | null): boolean {
  if (!worker) return false
  const outcome = (worker.state || '').trim().toLowerCase()
  const liveness = (worker.liveness || '').trim().toLowerCase()
  return outcome === 'stopped' || outcome === 'failed' || liveness === 'exited' || liveness === 'released' || liveness === 'stopped'
}

export interface TaskView {
  id: string
  runId: string
  title: string
  status: string
  spec: string
  result: string
  resultTitle: string
  resultSource: string
  dependencies: string[]
  updatedAt: string
  dispatchId: string
  assignee: string
  searchMatch?: string
  blockedQuestion?: string
  reviewDate?: string
  overdue?: boolean
  worker?: WorkerView
}

export function blockedQuestion(task: Pick<TaskView, 'result' | 'dependencies'>): string {
  const result = task.result.trim()
  const note = task.dependencies?.length ? `depends on: ${task.dependencies.join(', ')}` : ''
  const question = /^(?:问题|Question)\s*[：:]\s*/i.test(result)
    ? result
    : `Blocked without stating what to decide${result ? `; note: ${result.slice(0, 120)}` : ''}`
  return [note, question].filter(Boolean).join('; ')
}

export function pendingReviewDate(result: string): string | undefined {
  const match = (result || '').match(/(?:复查|review)\s*[：:]\s*(\d{4}-\d{2}-\d{2})/i)
  if (!match) return undefined
  const date = match[1]
  const parsed = new Date(`${date}T00:00:00Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : undefined
}

export function localDateString(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function isOverduePending(task: Pick<TaskView, 'status' | 'reviewDate'>, today: string): boolean {
  return task.status === 'pending' && !!task.reviewDate && task.reviewDate < today
}

export function taskHasTerminalStatus(status: string): boolean {
  return TERMINAL_TASK_STATUSES.has(status)
}

export function taskIsCompleted(status: string): boolean {
  return COMPLETED_TASK_STATUSES.has(status)
}

export function runCanReassess(run: Pick<RunView, 'handle'>): boolean {
  return Boolean(run.handle && run.handle.trim())
}

export function parseVersionParts(version: string): number[] | null {
  const match = (version || '').trim().match(/(\d+)\.(\d+)\.(\d+)/)
  if (!match) return null
  return match.slice(1, 4).map(Number)
}

export function versionAtLeast(actual: string, minimum: string): boolean {
  const left = parseVersionParts(actual)
  const right = parseVersionParts(minimum)
  if (!left || !right) return false
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] > right[index]
  }
  return true
}

export function isLiveRun(run: Pick<RunView, 'workers' | 'tasks' | 'activeTaskCount'>): boolean {
  return (
    run.workers.some((worker) => worker.liveness === 'live') ||
    Boolean(run.activeTaskCount ?? run.tasks.filter((task) => ACTIVE_TASK_STATUSES.has(task.status)).length)
  )
}

export function isTerminalRun(run: Pick<RunView, 'workers' | 'tasks'>): boolean {
  if (run.workers.some((worker) => worker.liveness === 'live')) return false
  if (run.tasks.length === 0 && run.workers.length === 0) return false
  return run.tasks.length > 0
    ? run.tasks.every((task) => TERMINAL_TASK_STATUSES.has(task.status))
    : run.workers.every((worker) => ['exited', 'stopped', 'released', 'unknown'].includes(worker.liveness))
}

export interface RunView {
  runId: string
  name: string
  objective: string
  project: string
  projectName: string
  handle: string
  canReassess?: boolean
  activeTaskCount?: number
  actionableMessageCount?: number
  completedTasks?: Pick<TaskView, 'id' | 'dispatchId'>[]
  tasks: TaskView[]
  workers: WorkerView[]
  messages: MessageView[]
  updatedAt: string
  host: string
  hostName: string
}

export interface WorkspaceView {
  id: string
  name: string
  path: string
  project: string
  projectName: string
  host: string
}

export interface RunProjectView {
  id: string
  name: string
  host: string
}

export interface RunAgentOption {
  id: string
  name: string
  host: string
}

export interface CompletedCountGroup {
  key: string
  label: string
  count: number
}

export interface RunStats {
  totalRuns: number
  totalTasks: number
  completedTasks: number
  activeTasks: number
  blockedTasks: number
  failedTasks: number
  overduePendingTasks: number
  actionableMessages: number
  noRouterRuns: number
  byRun: CompletedCountGroup[]
  byProject: CompletedCountGroup[]
  byWorkspace: CompletedCountGroup[]
  byAgent: CompletedCountGroup[]
}

export interface CacheInfo {
  truncated: boolean
  omittedRuns: number
  omittedTasks: number
  omittedMessages: number
  omittedWorkers: number
  omittedWorkspaces: number
  omittedProjects: number
  omittedWarnings: number
  bytes?: number
  maxBytes?: number
  shownRuns?: number
  totalRuns?: number
}

export interface RunBoardSnapshot {
  runs: RunView[]
  workspaces: WorkspaceView[]
  projects: RunProjectView[]
  agents: RunAgentOption[]
  stats: RunStats
  more: boolean
  warnings: string[]
  cache?: CacheInfo
  refreshedAt: number
  currentWorkspace?: string
  currentProject?: string
  confirmedIds?: string[]
  dismissedIds?: string[]
}

/** Dove restano i messaggi nascosti localmente (nascondi in Regia): coppie host + message id. */
export const RUNS_HIDDEN_KEY = 'runs.messages.hidden'
const MASSIMO_MESSAGGI_NASCOSTI = 5000

export interface RunMessageHidden {
  host: string
  id: string
  hiddenAt: number
}

export function chiaveMessaggioNascosto(host: string, id: string): string {
  return `${host}\u0000${id}`
}

export function normalizzaMessaggiNascosti(raw: unknown): RunMessageHidden[] {
  if (!Array.isArray(raw)) return []
  const fuori: RunMessageHidden[] = []
  const visti = new Set<string>()
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue
    const r = x as Record<string, unknown>
    const host = typeof r.host === 'string' ? r.host : ''
    const id = typeof r.id === 'string' ? r.id.trim() : ''
    if (!id || id.length > 200) continue
    const sig = chiaveMessaggioNascosto(host, id)
    if (visti.has(sig)) continue
    visti.add(sig)
    fuori.push({ host, id, hiddenAt: typeof r.hiddenAt === 'number' && Number.isFinite(r.hiddenAt) ? r.hiddenAt : 0 })
    if (fuori.length >= MASSIMO_MESSAGGI_NASCOSTI) break
  }
  return fuori
}

/** Un Run `run_unbound` senza compiti, worker né messaggi non è più un Run da mostrare. */
export function isEmptyUnboundRun(run: Pick<RunView, 'runId' | 'tasks' | 'workers' | 'messages'>): boolean {
  return run.runId === 'run_unbound' && run.tasks.length === 0 && run.workers.length === 0 && run.messages.length === 0
}

/** Toglie i messaggi nascosti localmente e lascia fuori i Run `run_unbound` rimasti vuoti. */
export function filterHiddenRunMessages(runs: readonly RunView[], hidden: ReadonlySet<string>): RunView[] {
  const fuori: RunView[] = []
  for (const run of runs) {
    const messages = hidden.size ? run.messages.filter((m) => !hidden.has(chiaveMessaggioNascosto(run.host, m.id))) : run.messages
    const prossimo = messages === run.messages ? run : { ...run, messages }
    if (isEmptyUnboundRun(prossimo)) continue
    fuori.push(prossimo)
  }
  return fuori
}

/** Applica i messaggi nascosti a uno snapshot completo, ricalcolando stats e lasciando fuori i Run vuoti. */
export function applyHiddenMessages(snapshot: RunBoardSnapshot, hidden: ReadonlySet<string>): RunBoardSnapshot {
  const runs = filterHiddenRunMessages(snapshot.runs, hidden)
  if (runs.length === snapshot.runs.length && runs.every((r, i) => r === snapshot.runs[i])) return snapshot
  const { stats } = buildRunDescriptors(runs, snapshot.workspaces, snapshot.projects, snapshot.refreshedAt || Date.now())
  return { ...snapshot, runs, stats }
}

export function emptyRunStats(): RunStats {
  return {
    totalRuns: 0,
    totalTasks: 0,
    completedTasks: 0,
    activeTasks: 0,
    blockedTasks: 0,
    failedTasks: 0,
    overduePendingTasks: 0,
    actionableMessages: 0,
    noRouterRuns: 0,
    byRun: [],
    byProject: [],
    byWorkspace: [],
    byAgent: []
  }
}

export function emptyRunBoardSnapshot(now = 0): RunBoardSnapshot {
  return {
    runs: [],
    workspaces: [],
    projects: [],
    agents: [],
    stats: emptyRunStats(),
    more: false,
    warnings: [],
    refreshedAt: now
  }
}

export interface Selection {
  host?: string
  runId: string
  taskId?: string
  dispatchId?: string
  messageId?: string
}

export type RunActionKind = 'open' | 'reassess' | 'reply'

export interface RunAction extends Selection {
  kind: RunActionKind
  text?: string
}

export interface RunActionResult {
  ok: boolean
  message: string
  receipt?: string
}

export interface RunDetail {
  host: string
  runId: string
  taskId?: string
  dispatchId?: string
  run: {
    runId: string
    name: string
    objective: string
    project: string
    projectName: string
    handle: string
    canReassess: boolean
    updatedAt: string
    host: string
    hostName: string
  }
  task?: TaskView
  workers: WorkerView[]
  spec: string
  result: string
  messages: MessageView[]
  source: string
  text: string
  cursor: string
  limited: boolean
  history?: boolean
  warnings: string[]
}

export type ScanItemKind = 'blocked' | 'unanswered' | 'overdue-pending' | 'failed' | 'no-router'

export interface ScanItem {
  kind: ScanItemKind
  key: string
  host: string
  runId: string
  title: string
  detail: string
  taskId?: string
  messageId?: string
}

export interface ScanSummary {
  blocked: number
  unanswered: number
  overduePending: number
  failed: number
  noRouter: number
  total: number
  items: ScanItem[]
  itemsTruncated: boolean
}

export interface ScanResult {
  ok: boolean
  scannedAt: string
  summary: ScanSummary
  notified: Record<string, string>
  notificationCount: number
  warnings: string[]
  error?: string
  reason?: 'manual' | 'scheduled' | 'event' | 'startup'
}

export function emptyScanSummary(): ScanSummary {
  return {
    blocked: 0,
    unanswered: 0,
    overduePending: 0,
    failed: 0,
    noRouter: 0,
    total: 0,
    items: [],
    itemsTruncated: false
  }
}

export interface DoctorReport {
  ok: boolean
  checkedAt: string
  cliVersion: string
  runtimeVersion: string
  contractOk: boolean
  manifest: {
    version: string
    engines: string
    requiredVersion: string
    compatible: boolean
  }
  storage: {
    schemaVersion: number
    supported: number
    readOnly: boolean
  }
  host: {
    api?: { major: number; minor: number }
    available: string[]
    missing: string[]
  }
  warnings: string[]
  errors: string[]
}

export interface RuntimeProbe {
  cliVersion: string
  runtimeVersion: string
  contractOk: boolean
  warnings: string[]
  lastProbeAt: string
}

/** Bucket leggero per card e filtri. */
export type RunTicketState =
  | 'blocked'
  | 'failed'
  | 'overdue-pending'
  | 'pending'
  | 'ready'
  | 'dispatched'
  | 'cancelled'
  | 'completed'
  | 'unanswered'
  | 'no-router'

export interface RunCardRecord {
  id: string
  bucket: 'review' | 'working' | 'done'
  fingerprint: string
  reviewSinceAt: number | null
  completedAt: number | null
  manualConfirmed: boolean
  manualReopenAt: number | null
  lastSeenAt: number
  dismissedAt?: number | null
}

export interface PersistedRunStore {
  version: 1
  bootstrapped: boolean
  records: Record<string, RunCardRecord>
}

export interface RunCardDescriptor {
  id: string
  host: string
  hostName: string
  runId: string
  runName: string
  taskId?: string
  messageId?: string
  dispatchId?: string
  project: string
  projectName: string
  workspace: string
  workspaceName: string
  agent: string
  title: string
  preview: string
  rawState: 'working' | 'blocked' | 'waiting' | 'done'
  needsDecision: boolean
  ticketStatus: RunTicketState
  status: string
  blockedQuestion?: string
  reviewDate?: string
  overdue?: boolean
  dependencies?: string[]
  updatedAt: string
  fingerprint: string
  canReassess: boolean
  spec?: string
  result?: string
  unread?: boolean
  messageType?: string
  workerTerminal?: string
  lost?: boolean
  desiredBucket: 'review' | 'working' | 'done'
  trackedOnly?: boolean
  historical?: boolean
}

const RUN_CARD_PREFIX = 'runcard::'
export const RUN_RECORD_PRUNE_MS = 30 * 24 * 60 * 60 * 1000
const MAX_RUN_RECORDS = 2000
const MAX_SCAN_SUMMARY_ITEMS = 200

export function isRunCardId(id: string): boolean {
  return typeof id === 'string' && id.startsWith(RUN_CARD_PREFIX)
}

export function runTaskCardId(host: string, runId: string, taskId: string): string {
  return `${RUN_CARD_PREFIX}${host}::${runId}::task::${taskId}`
}

export function runMessageCardId(host: string, runId: string, messageId: string): string {
  return `${RUN_CARD_PREFIX}${host}::${runId}::msg::${messageId}`
}

export function runNoRouterCardId(host: string, runId: string): string {
  return `${RUN_CARD_PREFIX}${host}::${runId}::run`
}

export function emptyRunStore(): PersistedRunStore {
  return { version: 1, bootstrapped: false, records: {} }
}

export function normalizeRunStore(raw: unknown): PersistedRunStore {
  if (!raw || typeof raw !== 'object') return emptyRunStore()
  const value = raw as Partial<PersistedRunStore>
  if (value.version !== 1 || !value.records || typeof value.records !== 'object') return emptyRunStore()
  return { version: 1, bootstrapped: Boolean(value.bootstrapped), records: { ...value.records } }
}

export function taskFingerprint(task: TaskView, overdue = false): string {
  return hashText(
    [
      task.status,
      task.updatedAt,
      task.resultTitle,
      task.result,
      task.blockedQuestion || '',
      (task.dependencies || []).join(','),
      task.reviewDate || '',
      overdue ? 'overdue' : ''
    ].join('\u0001')
  )
}

export function messageFingerprint(message: MessageView, reason = ''): string {
  return hashText(
    [
      message.type,
      message.createdAt,
      message.unread ? 'unread' : 'read',
      message.replied ? 'replied' : 'open',
      message.delivered ? 'delivered' : 'pending',
      message.taskId,
      message.dispatchId,
      message.subject,
      hashText(message.body),
      reason
    ].join('\u0001')
  )
}

export function noRouterFingerprint(run: RunView, hasUnfinished: boolean, actionableMessages: number): string {
  const ultimo = run.messages.length ? run.messages[run.messages.length - 1] : null
  return hashText(
    [
      run.handle || '',
      run.updatedAt,
      hasUnfinished ? 'unfinished' : 'settled',
      String(actionableMessages),
      String(run.workers.filter((worker) => worker.liveness === 'live').length),
      String(run.messages.length),
      ultimo ? `${ultimo.id}:${ultimo.createdAt}` : ''
    ].join('\u0001')
  )
}

export interface MessageActionContext {
  run: Pick<RunView, 'runId' | 'handle' | 'tasks' | 'workers'>
  task?: Pick<TaskView, 'id' | 'status'> | null
  localConfirmed?: boolean
  fingerprintChanged?: boolean
}

export interface MessageEvaluation {
  actionable: boolean
  reason: string
  task?: Pick<TaskView, 'id' | 'status'>
}

/** Un messaggio è azionabile se la persona deve ancora rispondere (mai solo per thread id). */
export function evaluateMessage(message: MessageView, context: MessageActionContext): MessageEvaluation {
  if (message.systemReceipt) return { actionable: false, reason: 'system-receipt' }
  const source = (message.source || '').toLowerCase()
  if (['osa-panel', 'osa-superagent', 'review-board', 'review_board', 'regia'].includes(source)) {
    return { actionable: false, reason: 'plugin-source' }
  }
  const from = (message.from || '').trim()
  const to = (message.to || '').trim()
  if (from && to && from === to) return { actionable: false, reason: 'self' }
  const runHandle = `run:${context.run.runId}`
  if (from === runHandle && to === runHandle) return { actionable: false, reason: 'self' }
  const addressedToRun = to === runHandle || (!!context.run.handle && to === context.run.handle.trim())
  if (!addressedToRun) return { actionable: false, reason: 'not-addressed' }
  const type = (message.type || '').toLowerCase()
  if (type !== 'question' && type !== 'escalation') return { actionable: false, reason: 'not-request' }
  if (message.replied) return { actionable: false, reason: 'replied' }

  const task =
    context.task ||
    (message.taskId ? context.run.tasks.find((candidate) => candidate.id === message.taskId) : undefined) ||
    context.run.tasks.find((candidate) => Boolean(message.dispatchId) && candidate.dispatchId === message.dispatchId)
  if (task && taskHasTerminalStatus(task.status)) return { actionable: false, reason: 'task-terminal', task }
  if (isTerminalRun(context.run)) return { actionable: false, reason: 'run-terminal', task }
  if (context.localConfirmed && !context.fingerprintChanged) return { actionable: false, reason: 'locally-confirmed', task }
  return { actionable: true, reason: message.unread ? 'unread' : 'read-unanswered', task }
}

export function isActionableMessage(message: MessageView, context: MessageActionContext): boolean {
  return evaluateMessage(message, context).actionable
}

function compactPreview(text: string, max = 240): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max).trimEnd()}...` : clean
}

function timestampMs(value: string): number {
  const ms = Date.parse(value || '')
  return Number.isFinite(ms) ? ms : 0
}

interface Located {
  workspace: string
  workspaceName: string
  project: string
  projectName: string
  agent: string
}

function locateRunContext(
  run: RunView,
  workspaces: readonly WorkspaceView[],
  projects: readonly RunProjectView[],
  worker?: WorkerView
): Located {
  const fallbackWorker = run.workers.find((candidate) => candidate.workspace) || run.workers[0]
  const workspaceId = worker?.workspace || fallbackWorker?.workspace || ''
  const workspace = workspaces.find((candidate) => candidate.id === workspaceId)
  const projectId = workspace?.project || run.project || ''
  const projectName =
    workspace?.projectName || run.projectName || projects.find((candidate) => candidate.id === projectId)?.name || projectId
  return {
    workspace: workspaceId,
    workspaceName: workspace?.name || (workspaceId ? workspaceId.split(/[\\/]/).pop() || workspaceId : ''),
    project: projectId,
    projectName: projectName || 'Unassigned project',
    agent: worker?.agent || 'Unspecified'
  }
}

function cancelledFailed(task: TaskView): boolean {
  return task.status === 'failed' && /^cancelled(?::|：|\s|$)/i.test(task.result || '')
}

function taskTicketState(task: TaskView, overdue: boolean): RunTicketState {
  if (task.status === 'blocked') return 'blocked'
  if (task.status === 'failed') return cancelledFailed(task) ? 'cancelled' : 'failed'
  if (task.status === 'pending' && overdue) return 'overdue-pending'
  if (task.status === 'pending') return 'pending'
  if (task.status === 'ready') return 'ready'
  if (task.status === 'dispatched') return 'dispatched'
  if (task.status === 'cancelled' || task.status === 'canceled') return 'cancelled'
  if (COMPLETED_TASK_STATUSES.has(task.status)) return 'completed'
  return 'pending'
}

function taskPreview(task: TaskView, ticketState: RunTicketState, worker?: WorkerView, lost = false): string {
  const prefix = lost ? 'Execution window ended / lost · ' : ''
  return `${prefix}${taskPreviewBody(task, ticketState, worker)}`
}

function taskPreviewBody(task: TaskView, ticketState: RunTicketState, worker?: WorkerView): string {
  if (ticketState === 'blocked') return task.blockedQuestion || blockedQuestion(task)
  if (ticketState === 'failed') return compactPreview(task.resultTitle || task.result || 'Task status is failed')
  if (ticketState === 'overdue-pending') {
    const suffix = task.resultTitle || task.result
    return compactPreview(`Review date ${task.reviewDate} has passed${suffix ? ` · ${suffix}` : ''}`)
  }
  if (ticketState === 'cancelled') return compactPreview(task.resultTitle || task.result || 'Task was cancelled')
  if (ticketState === 'completed') return compactPreview(task.resultTitle || task.result || 'Task completed')
  if (task.dependencies?.length) return `Waiting on: ${task.dependencies.join(', ')}`
  if (ticketState === 'ready') return 'Ready · waiting to be dispatched'
  if (ticketState === 'dispatched') {
    return worker?.liveness === 'live'
      ? worker.activity === 'working'
        ? 'Running'
        : 'Execution window online'
      : 'Dispatched · runtime unknown'
  }
  return compactPreview(task.resultTitle || task.result || 'Pending · waiting on an external event')
}

interface LostTaskContext {
  actionable: boolean
  runHasLiveWorker: boolean
  task: Pick<TaskView, 'updatedAt'>
  worker?: WorkerView | null
  run: Pick<RunView, 'updatedAt'>
  nowMs: number
  lostGraceMs: number
}

function latestActivityMs(task: Pick<TaskView, 'updatedAt'>, worker: WorkerView | null | undefined, run: Pick<RunView, 'updatedAt'>): number {
  const values = [task.updatedAt, worker?.updatedAt || '', run.updatedAt].map(timestampMs).filter((ms) => ms > 0)
  return values.length ? Math.max(...values) : 0
}

/**
 * Un task blocked/failed/overdue è perso quando il Run non ha worker vivi, la finestra del worker è
 * finita (stopped/failed/exited/released) e l'ultima attività è più vecchia della grazia breve.
 */
export function isLostActionableTask(context: LostTaskContext): boolean {
  if (!context.actionable) return false
  if (context.runHasLiveWorker) return false
  const worker = context.worker
  if (!worker) return false
  if ((worker.liveness || '').trim().toLowerCase() === 'live') return false
  if (!workerWindowEnded(worker)) return false
  const activityMs = latestActivityMs(context.task, worker, context.run)
  if (activityMs <= 0) return false
  return context.nowMs - activityMs > Math.max(0, context.lostGraceMs)
}

function addCompletedGroup(map: Map<string, { label: string; count: number }>, key: string, label: string): void {
  const cleanKey = key || '__none__'
  const existing = map.get(cleanKey)
  if (existing) existing.count += 1
  else map.set(cleanKey, { label: label || cleanKey, count: 1 })
}

function groupsFromMap(map: Map<string, { label: string; count: number }>): CompletedCountGroup[] {
  return [...map.entries()]
    .map(([key, value]) => ({ key, label: value.label, count: value.count }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label))
}

export interface DescriptorBuildResult {
  descriptors: RunCardDescriptor[]
  stats: RunStats
}

export function computeRunStats(
  runs: readonly RunView[],
  workspaces: readonly WorkspaceView[],
  projects: readonly RunProjectView[],
  now: number | Date = Date.now()
): RunStats {
  return buildRunDescriptors(runs, workspaces, projects, now).stats
}

function locOfRun(run: RunView, workspaces: readonly WorkspaceView[], projects: readonly RunProjectView[]): Located {
  const worker = run.workers.find((candidate) => candidate.workspace) || run.workers[0]
  return locateRunContext(run, workspaces, projects, worker)
}

export function buildRunDescriptors(
  runs: readonly RunView[],
  workspaces: readonly WorkspaceView[],
  projects: readonly RunProjectView[],
  now: number | Date = Date.now(),
  historyMaxAgeMs: number = RUN_HISTORY_MAX_AGE_MS,
  lostGraceMs: number = RUN_LOST_GRACE_MS
): DescriptorBuildResult {
  const today = localDateString(now instanceof Date ? now : new Date(now))
  const nowMs = now instanceof Date ? now.getTime() : now
  const historyCutoff = historyMaxAgeMs > 0 ? nowMs - historyMaxAgeMs : Number.NEGATIVE_INFINITY
  const isStale = (updatedAt: string): boolean => {
    const ms = timestampMs(updatedAt)
    return ms > 0 && ms < historyCutoff
  }
  const descriptors: RunCardDescriptor[] = []
  const stats = emptyRunStats()
  let totalRuns = 0
  const completedByRun = new Map<string, { label: string; count: number }>()
  const completedByProject = new Map<string, { label: string; count: number }>()
  const completedByWorkspace = new Map<string, { label: string; count: number }>()
  const completedByAgent = new Map<string, { label: string; count: number }>()

  for (const run of runs) {
    const unbound = run.runId === 'run_unbound'
    if (unbound && run.tasks.length === 0 && run.workers.length === 0 && run.messages.length === 0) continue
    totalRuns += 1
    const runLoc = locOfRun(run, workspaces, projects)
    let actionableMessages = 0
    let runHasUnfinished = false
    const runHasLiveWorker = run.workers.some((worker) => worker.liveness === 'live')

    for (const task of run.tasks) {
      stats.totalTasks += 1
      const worker =
        task.worker ||
        run.workers.find((candidate) => task.dispatchId && candidate.dispatchId === task.dispatchId) ||
        run.workers.find((candidate) => candidate.taskId === task.id)
      const loc = locateRunContext(run, workspaces, projects, worker)
      const reviewDate = task.reviewDate || (task.status === 'pending' ? pendingReviewDate(task.result) : undefined)
      const blockedText = task.blockedQuestion || (task.status === 'blocked' ? blockedQuestion(task) : undefined)
      const normalizedTask: TaskView = {
        ...task,
        ...(reviewDate ? { reviewDate } : {}),
        ...(blockedText ? { blockedQuestion: blockedText } : {})
      }
      const overdue = isOverduePending(normalizedTask, today)
      const ticketStatus = taskTicketState(normalizedTask, overdue)
      const terminal = taskHasTerminalStatus(task.status) || ticketStatus === 'cancelled'
      const baseActionable = ticketStatus === 'blocked' || ticketStatus === 'failed' || ticketStatus === 'overdue-pending'
      const activeTask = ACTIVE_TASK_STATUSES.has(task.status) && ticketStatus !== 'overdue-pending'
      const lost = isLostActionableTask({
        actionable: baseActionable,
        runHasLiveWorker,
        task: normalizedTask,
        worker,
        run,
        nowMs,
        lostGraceMs
      })
      const historical =
        !runHasLiveWorker &&
        (ticketStatus === 'completed' ||
          ticketStatus === 'cancelled' ||
          lost ||
          (!activeTask && isStale(normalizedTask.updatedAt || run.updatedAt)))
      const actionable = baseActionable && !historical
      if (!terminal && !historical) runHasUnfinished = true
      if (!historical && ACTIVE_TASK_STATUSES.has(task.status)) stats.activeTasks += 1
      if (!historical) {
        if (task.status === 'blocked') stats.blockedTasks += 1
        if (task.status === 'failed' && ticketStatus !== 'cancelled') stats.failedTasks += 1
        if (overdue) stats.overduePendingTasks += 1
      }

      if (COMPLETED_TASK_STATUSES.has(task.status)) {
        stats.completedTasks += 1
        addCompletedGroup(completedByRun, run.runId, run.name)
        addCompletedGroup(completedByProject, loc.project, loc.projectName)
        addCompletedGroup(completedByWorkspace, loc.workspace, loc.workspaceName || 'Ungrouped workspace')
        addCompletedGroup(completedByAgent, loc.agent, loc.agent)
      }

      const desiredBucket: 'review' | 'working' | 'done' = actionable
        ? 'review'
        : !historical && activeTask
          ? 'working'
          : 'done'
      descriptors.push({
        id: runTaskCardId(run.host, run.runId, task.id),
        host: run.host,
        hostName: run.hostName,
        runId: run.runId,
        runName: run.name,
        taskId: task.id,
        dispatchId: task.dispatchId || worker?.dispatchId || '',
        project: loc.project,
        projectName: loc.projectName,
        workspace: loc.workspace,
        workspaceName: loc.workspaceName,
        agent: loc.agent,
        title: normalizedTask.title,
        preview: taskPreview(normalizedTask, ticketStatus, worker, lost),
        rawState: actionable ? 'blocked' : !historical && activeTask ? 'working' : 'done',
        needsDecision: actionable,
        ticketStatus,
        status: task.status,
        ...(normalizedTask.blockedQuestion ? { blockedQuestion: normalizedTask.blockedQuestion } : {}),
        ...(normalizedTask.reviewDate ? { reviewDate: normalizedTask.reviewDate } : {}),
        ...(overdue ? { overdue: true } : {}),
        ...(task.dependencies.length ? { dependencies: task.dependencies } : {}),
        updatedAt: task.updatedAt || run.updatedAt,
        fingerprint: taskFingerprint(normalizedTask, overdue),
        canReassess: Boolean(run.canReassess ?? run.handle),
        spec: compactPreview(task.spec, 300),
        result: compactPreview(task.result, 300),
        ...(worker?.terminal ? { workerTerminal: worker.terminal } : {}),
        ...(lost ? { lost: true } : {}),
        desiredBucket,
        ...(desiredBucket === 'done' ? { trackedOnly: true } : {}),
        ...(historical ? { historical: true } : {})
      })
    }

    for (const message of run.messages) {
      const type = (message.type || '').toLowerCase()
      const runHandle = `run:${run.runId}`
      const addressedToRun = message.to === runHandle || (!!run.handle && message.to === run.handle.trim())
      if (!addressedToRun || (type !== 'question' && type !== 'escalation')) continue
      const evaluation = evaluateMessage(message, { run })
      if (evaluation.actionable) actionableMessages += 1
      const task =
        run.tasks.find((candidate) => message.taskId && candidate.id === message.taskId) ||
        run.tasks.find((candidate) => message.dispatchId && candidate.dispatchId === message.dispatchId)
      const worker =
        run.workers.find((candidate) => message.dispatchId && candidate.dispatchId === message.dispatchId) ||
        run.workers.find((candidate) => candidate.terminal && candidate.terminal === message.from)
      const loc = locateRunContext(run, workspaces, projects, worker)
      const actionable = evaluation.actionable
      const targetTask = task || evaluation.task
      const historical = !runHasLiveWorker && isStale(message.createdAt || run.updatedAt)
      descriptors.push({
        id: runMessageCardId(run.host, run.runId, message.id),
        host: run.host,
        hostName: run.hostName,
        runId: run.runId,
        runName: run.name,
        ...(targetTask?.id ? { taskId: targetTask.id } : {}),
        ...(message.dispatchId ? { dispatchId: message.dispatchId } : {}),
        messageId: message.id,
        project: loc.project,
        projectName: loc.projectName,
        workspace: loc.workspace,
        workspaceName: loc.workspaceName,
        agent: loc.agent,
        title: message.subject || (actionable ? 'Awaiting your reply' : 'Handled message'),
        preview: compactPreview(
          actionable
            ? `${message.unread ? 'Unread, awaiting reply' : 'Read, awaiting reply'} · ${message.body || message.subject}`
            : message.body || message.subject
        ),
        rawState: actionable ? 'blocked' : 'done',
        needsDecision: actionable,
        ticketStatus: 'unanswered',
        status: message.type,
        ...(task?.dependencies?.length ? { dependencies: task.dependencies } : {}),
        updatedAt: message.createdAt || run.updatedAt,
        fingerprint: messageFingerprint(message, evaluation.reason),
        canReassess: Boolean(run.canReassess ?? run.handle),
        spec: compactPreview(task?.spec || run.objective || '', 300),
        result: compactPreview(task?.result || '', 300),
        unread: message.unread,
        messageType: message.type,
        ...(worker?.terminal ? { workerTerminal: worker.terminal } : {}),
        desiredBucket: actionable ? 'review' : 'done',
        ...(actionable ? {} : { trackedOnly: true }),
        ...(historical ? { historical: true } : {})
      })
    }

    const noRouter = unbound ? true : !(run.canReassess ?? Boolean(run.handle)) && (runHasUnfinished || actionableMessages > 0 || runHasLiveWorker)
    if (noRouter) stats.noRouterRuns += 1
    const noRouterHistorical = !unbound && !runHasLiveWorker && isStale(run.updatedAt)
    const unboundPreview = `Mail from terminals in no Run · ${run.messages.length} message${run.messages.length === 1 ? '' : 's'}`
    descriptors.push({
      id: runNoRouterCardId(run.host, run.runId),
      host: run.host,
      hostName: run.hostName,
      runId: run.runId,
      runName: run.name,
      project: runLoc.project,
      projectName: runLoc.projectName,
      workspace: runLoc.workspace,
      workspaceName: runLoc.workspaceName,
      agent: runLoc.agent,
      title: run.name,
      preview: noRouter
        ? unbound
          ? unboundPreview
          : `Run has no Router${runHasUnfinished ? ' · unfinished tasks remain' : actionableMessages > 0 ? ` · ${actionableMessages} messages awaiting reply` : ''}`
        : 'Run has its Router back',
      rawState: noRouter ? 'blocked' : 'done',
      needsDecision: noRouter,
      ticketStatus: 'no-router',
      status: 'no-router',
      updatedAt: run.updatedAt,
      fingerprint: noRouterFingerprint(run, runHasUnfinished, actionableMessages),
      canReassess: false,
      spec: compactPreview(run.objective || '', 300),
      result: '',
      desiredBucket: noRouter ? 'review' : 'done',
      ...(noRouter ? {} : { trackedOnly: true }),
      ...(noRouterHistorical ? { historical: true } : {})
    })
  }

  stats.actionableMessages = descriptors.filter(
    (descriptor) => descriptor.ticketStatus === 'unanswered' && descriptor.desiredBucket === 'review' && !descriptor.historical
  ).length
  stats.noRouterRuns = descriptors.filter(
    (descriptor) => descriptor.ticketStatus === 'no-router' && descriptor.desiredBucket === 'review' && !descriptor.historical
  ).length
  stats.totalRuns = totalRuns
  stats.byRun = groupsFromMap(completedByRun)
  stats.byProject = groupsFromMap(completedByProject)
  stats.byWorkspace = groupsFromMap(completedByWorkspace)
  stats.byAgent = groupsFromMap(completedByAgent)
  return { descriptors, stats }
}

export interface ReconcileRunOptions {
  now: number
  bootstrapped?: boolean
}

export interface ReconcileRunResult {
  store: PersistedRunStore
  cards: RunCardRecord[]
  newlyInReview: RunCardDescriptor[]
}

export function reconcileRunCards(
  prevInput: PersistedRunStore,
  descriptors: readonly RunCardDescriptor[],
  options: ReconcileRunOptions
): ReconcileRunResult {
  const prev = normalizeRunStore(prevInput)
  const isFirstRun = !prev.bootstrapped
  const nextRecords: Record<string, RunCardRecord> = { ...prev.records }
  const cards: RunCardRecord[] = []
  const newlyInReview: RunCardDescriptor[] = []
  const seenIds = new Set<string>()

  for (const descriptor of descriptors) {
    seenIds.add(descriptor.id)
    const old = prev.records[descriptor.id]
    const fingerprintChanged = Boolean(old && old.fingerprint !== descriptor.fingerprint)
    if (old?.dismissedAt && !fingerprintChanged && (descriptor.historical || descriptor.desiredBucket === 'done')) {
      const record: RunCardRecord = { ...old, bucket: 'done', reviewSinceAt: null, lastSeenAt: options.now }
      nextRecords[descriptor.id] = record
      cards.push(record)
      continue
    }
    if (old?.manualConfirmed && !fingerprintChanged && old.bucket === 'done') {
      const record: RunCardRecord = { ...old, lastSeenAt: options.now }
      nextRecords[descriptor.id] = record
      cards.push(record)
      continue
    }
    if (descriptor.trackedOnly && !old) continue

    let record: RunCardRecord
    if (descriptor.desiredBucket === 'done') {
      if (!old) continue
      if (!descriptor.historical && old.bucket === 'review' && old.manualReopenAt && !fingerprintChanged) {
        record = { ...old, lastSeenAt: options.now }
        nextRecords[descriptor.id] = record
        cards.push(record)
        continue
      }
      record = {
        id: descriptor.id,
        bucket: 'done',
        fingerprint: descriptor.fingerprint,
        reviewSinceAt: null,
        completedAt: old.completedAt ?? options.now,
        manualConfirmed: old.manualConfirmed,
        manualReopenAt: old.manualReopenAt ?? null,
        lastSeenAt: options.now,
        ...(old.dismissedAt && !fingerprintChanged ? { dismissedAt: old.dismissedAt } : {})
      }
    } else if (descriptor.desiredBucket === 'review') {
      if (old && old.bucket === 'done' && !fingerprintChanged && !old.dismissedAt) {
        record = { ...old, lastSeenAt: options.now, fingerprint: descriptor.fingerprint }
      } else {
        const enteringReview = !old || old.bucket !== 'review'
        record = {
          id: descriptor.id,
          bucket: 'review',
          fingerprint: descriptor.fingerprint,
          reviewSinceAt: old && old.bucket === 'review' ? (old.reviewSinceAt ?? options.now) : options.now,
          completedAt: null,
          manualConfirmed: false,
          manualReopenAt: old?.manualReopenAt ?? null,
          lastSeenAt: options.now
        }
        if (enteringReview && !isFirstRun) newlyInReview.push(descriptor)
      }
    } else {
      record = {
        id: descriptor.id,
        bucket: 'working',
        fingerprint: descriptor.fingerprint,
        reviewSinceAt: null,
        completedAt: null,
        manualConfirmed: false,
        manualReopenAt: old?.manualReopenAt ?? null,
        lastSeenAt: options.now
      }
    }
    nextRecords[descriptor.id] = record
    cards.push(record)
  }

  for (const [id, record] of Object.entries(nextRecords)) {
    if (seenIds.has(id)) continue
    if (options.now - record.lastSeenAt > RUN_RECORD_PRUNE_MS) delete nextRecords[id]
  }
  const entries = Object.entries(nextRecords)
  if (entries.length > MAX_RUN_RECORDS) {
    entries.sort((left, right) => right[1].lastSeenAt - left[1].lastSeenAt)
    const kept = new Set(entries.slice(0, MAX_RUN_RECORDS).map(([id]) => id))
    for (const id of Object.keys(nextRecords)) if (!kept.has(id)) delete nextRecords[id]
  }

  return {
    store: {
      version: 1,
      bootstrapped: prev.bootstrapped || options.bootstrapped === true || descriptors.length > 0,
      records: nextRecords
    },
    cards,
    newlyInReview
  }
}

/** Pulisce storia e task persi in un clic; non tocca lavoro vivo, sessione, Bot o revisioni in corso. */
export function cleanRunCards(
  prevInput: PersistedRunStore,
  descriptors: readonly RunCardDescriptor[],
  options: { now: number }
): { store: PersistedRunStore; cleanedIds: string[] } {
  const prev = normalizeRunStore(prevInput)
  const nextRecords: Record<string, RunCardRecord> = { ...prev.records }
  const cleanedIds: string[] = []
  for (const descriptor of descriptors) {
    const cleanable = descriptor.historical || descriptor.ticketStatus === 'completed' || descriptor.ticketStatus === 'cancelled'
    if (!cleanable || descriptor.desiredBucket === 'working') continue
    const old = prev.records[descriptor.id]
    if (old?.dismissedAt && old.bucket === 'done' && old.fingerprint === descriptor.fingerprint) continue
    cleanedIds.push(descriptor.id)
    nextRecords[descriptor.id] = {
      id: descriptor.id,
      bucket: 'done',
      fingerprint: descriptor.fingerprint,
      reviewSinceAt: null,
      completedAt: old?.completedAt ?? options.now,
      manualConfirmed: old?.manualConfirmed ?? false,
      manualReopenAt: null,
      lastSeenAt: options.now,
      dismissedAt: options.now
    }
  }
  return { store: { ...prev, bootstrapped: true, records: nextRecords }, cleanedIds }
}

export function confirmRunCard(prevInput: PersistedRunStore, id: string, fingerprint: string, now: number): PersistedRunStore {
  const prev = normalizeRunStore(prevInput)
  const old = prev.records[id]
  const record: RunCardRecord = {
    id,
    bucket: 'done',
    fingerprint: fingerprint || old?.fingerprint || '',
    reviewSinceAt: null,
    completedAt: now,
    manualConfirmed: true,
    manualReopenAt: null,
    lastSeenAt: now
  }
  return { ...prev, bootstrapped: true, records: { ...prev.records, [id]: record } }
}

export function reopenRunCard(prevInput: PersistedRunStore, id: string, now: number): PersistedRunStore {
  const prev = normalizeRunStore(prevInput)
  const old = prev.records[id]
  const record: RunCardRecord = {
    id,
    bucket: 'review',
    fingerprint: old?.fingerprint || '',
    reviewSinceAt: now,
    completedAt: null,
    manualConfirmed: false,
    manualReopenAt: now,
    lastSeenAt: now
  }
  return { ...prev, bootstrapped: true, records: { ...prev.records, [id]: record } }
}

export interface RunRow {
  key: string
  id: string
  host: string
  hostName: string
  runId: string
  runName: string
  kind: 'task' | 'message' | 'run'
  taskId?: string
  messageId?: string
  dispatchId?: string
  title: string
  status: string
  ticketStatus: RunTicketState | string
  section: 'attention' | 'working' | 'history'
  agent: string
  workspace: string
  workspaceName: string
  project: string
  projectName: string
  summary: string
  updatedAt: string
  overdue: boolean
  lost?: boolean
  dependencies: string[]
  blockedQuestion?: string
  reviewDate?: string
  canReassess: boolean
  unread: boolean
  confirmed?: boolean
  spec: string
  result: string
  run: RunView
  task?: TaskView
  worker?: WorkerView
  messages: MessageView[]
  fingerprint: string
  historical?: boolean
}

/** La riga come va al pannello: senza i corpi pesanti di Run, task e worker (che si leggono nel dettaglio). */
export type RunRowView = Omit<RunRow, 'run' | 'task' | 'worker' | 'messages'> & {
  objective: string
  workerTerminal?: string
  messages: { id: string; from: string; to: string; subject: string; body: string; type: string; createdAt: string; unread: boolean; replied: boolean }[]
}

export function runRowView(row: RunRow): RunRowView {
  const { run, task, worker, messages, ...rest } = row
  return {
    ...rest,
    objective: run.objective,
    ...(worker?.terminal ? { workerTerminal: worker.terminal } : {}),
    messages: messages.slice(-40).map((message) => ({
      id: message.id,
      from: message.from,
      to: message.to,
      subject: message.subject,
      body: message.body.length > 200 ? `${message.body.slice(0, 200)}...` : message.body,
      type: message.type,
      createdAt: message.createdAt,
      unread: message.unread,
      replied: message.replied
    }))
  }
}

function messagesForTask(run: RunView, task: TaskView, worker?: WorkerView): MessageView[] {
  return run.messages.filter(
    (message) =>
      (message.taskId && message.taskId === task.id) ||
      (message.dispatchId && message.dispatchId === task.dispatchId) ||
      (worker?.terminal && (message.from === worker.terminal || message.to === worker.terminal))
  )
}

/**
 * Righe visibili della vista Runs, con le decisioni salvate applicate: confermate e pulite diventano
 * storia (o spariscono), i task riaperti a mano tornano in attenzione, i persi restano in storia.
 */
export function buildRunRows(
  snapshot: RunBoardSnapshot,
  now: number | Date = Date.now(),
  historyMaxAgeMs: number = RUN_HISTORY_MAX_AGE_MS,
  lostGraceMs: number = RUN_LOST_GRACE_MS,
  records: Readonly<Record<string, RunCardRecord>> = {}
): RunRow[] {
  const { descriptors } = buildRunDescriptors(snapshot.runs, snapshot.workspaces, snapshot.projects, now, historyMaxAgeMs, lostGraceMs)
  const confirmedIds = new Set(snapshot.confirmedIds || [])
  const dismissedIds = new Set(snapshot.dismissedIds || [])
  const runById = new Map(snapshot.runs.map((run) => [`${run.host}::${run.runId}`, run]))
  const rows: RunRow[] = []

  for (const descriptor of descriptors) {
    const run = runById.get(`${descriptor.host}::${descriptor.runId}`)
    if (!run) continue
    const stored = records[descriptor.id]
    const fingerprintMatches = !stored || stored.fingerprint === descriptor.fingerprint
    const rowConfirmed =
      confirmedIds.has(descriptor.id) ||
      Boolean(stored && fingerprintMatches && stored.manualConfirmed && stored.bucket === 'done')
    const rowDismissed = dismissedIds.has(descriptor.id) || Boolean(stored?.dismissedAt && fingerprintMatches)
    if (rowDismissed) continue
    const manualReopened = Boolean(
      stored && fingerprintMatches && stored.bucket === 'review' && stored.manualReopenAt && descriptor.desiredBucket === 'done'
    )
    const task = descriptor.taskId ? run.tasks.find((candidate) => candidate.id === descriptor.taskId) : undefined
    const message = descriptor.messageId ? run.messages.find((candidate) => candidate.id === descriptor.messageId) : undefined
    const worker = task
      ? task.worker ||
        run.workers.find((candidate) => task.dispatchId && candidate.dispatchId === task.dispatchId) ||
        run.workers.find((candidate) => candidate.taskId === task.id)
      : run.workers.find(
          (candidate) =>
            (!!descriptor.dispatchId && candidate.dispatchId === descriptor.dispatchId) ||
            (!!message?.from && candidate.terminal === message.from)
        )
    const actionable = descriptor.needsDecision && !descriptor.historical
    const terminal = descriptor.ticketStatus === 'completed' || descriptor.ticketStatus === 'cancelled'
    const section: RunRow['section'] = rowConfirmed
      ? 'history'
      : descriptor.historical || descriptor.lost
        ? 'history'
        : manualReopened || actionable
          ? 'attention'
          : terminal
            ? 'history'
            : 'working'
    const kind: RunRow['kind'] = descriptor.messageId ? 'message' : descriptor.taskId ? 'task' : 'run'
    const messages = task ? messagesForTask(run, task, worker) : descriptor.messageId && message ? [message] : run.messages
    rows.push({
      key: `${descriptor.host}:${descriptor.runId}:${descriptor.taskId || descriptor.messageId || 'run'}`,
      id: descriptor.id,
      host: descriptor.host,
      hostName: descriptor.hostName,
      runId: descriptor.runId,
      runName: descriptor.runName,
      kind,
      ...(descriptor.taskId ? { taskId: descriptor.taskId } : {}),
      ...(descriptor.messageId ? { messageId: descriptor.messageId } : {}),
      ...(descriptor.dispatchId ? { dispatchId: descriptor.dispatchId } : {}),
      title: descriptor.title,
      status: descriptor.status,
      ticketStatus: descriptor.ticketStatus,
      section,
      agent: descriptor.agent,
      workspace: descriptor.workspace,
      workspaceName: descriptor.workspaceName,
      project: descriptor.project,
      projectName: descriptor.projectName,
      summary: descriptor.preview,
      updatedAt: descriptor.updatedAt,
      overdue: Boolean(descriptor.overdue),
      ...(descriptor.lost ? { lost: true } : {}),
      dependencies: descriptor.dependencies || [],
      ...(descriptor.blockedQuestion ? { blockedQuestion: descriptor.blockedQuestion } : {}),
      ...(descriptor.reviewDate ? { reviewDate: descriptor.reviewDate } : {}),
      canReassess: descriptor.canReassess,
      unread: Boolean(descriptor.unread),
      ...(rowConfirmed ? { confirmed: true } : {}),
      spec: descriptor.spec || '',
      result: descriptor.result || '',
      run,
      ...(task ? { task } : {}),
      ...(worker ? { worker } : {}),
      messages,
      fingerprint: descriptor.fingerprint,
      ...(descriptor.historical ? { historical: true } : {})
    })
  }
  return rows
}

export const URGENT_RUN_TICKET_STATUSES = new Set(['blocked', 'failed', 'overdue-pending'])

type RowFlag = Pick<RunRow, 'section' | 'confirmed' | 'lost'>
type RowStatus = RowFlag & Pick<RunRow, 'ticketStatus'>

export function runRowIsPending(row: RowFlag): boolean {
  return row.section === 'attention' && !row.confirmed && !row.lost
}

export function runRowIsWorking(row: RowFlag): boolean {
  return row.section === 'working' && !row.confirmed && !row.lost
}

export function runRowIsVisible(row: RowFlag): boolean {
  return runRowIsPending(row) || runRowIsWorking(row)
}

export function runRowIsUrgent(row: RowStatus): boolean {
  return runRowIsPending(row) && URGENT_RUN_TICKET_STATUSES.has(row.ticketStatus)
}

export function runRowMatchesScope(row: Pick<RunRow, 'host' | 'workspace' | 'workspaceName'>, scope: { host?: string; workspace?: string }): boolean {
  if (scope.host && scope.host !== '__all__' && row.host !== scope.host) return false
  if (scope.workspace && scope.workspace !== '__all__') {
    const candidates = [row.workspace, row.workspaceName].filter(Boolean)
    if (!candidates.includes(scope.workspace)) return false
  }
  return true
}

export interface RunVisibility {
  rows: RunRow[]
  visible: RunRow[]
  pending: RunRow[]
  urgent: RunRow[]
  working: RunRow[]
  active: RunRow[]
  blocked: RunRow[]
  failed: RunRow[]
  overdue: RunRow[]
  unanswered: RunRow[]
  noRouter: RunRow[]
  completed: RunRow[]
  history: RunRow[]
}

export function summarizeRunVisibility(rows: readonly RunRow[]): RunVisibility {
  const list = [...rows]
  const pending = list.filter(runRowIsPending)
  const working = list.filter(runRowIsWorking)
  return {
    rows: list,
    visible: list.filter(runRowIsVisible),
    pending,
    urgent: list.filter(runRowIsUrgent),
    working,
    active: working.filter((row) => ACTIVE_TASK_STATUSES.has(row.ticketStatus)),
    blocked: pending.filter((row) => row.ticketStatus === 'blocked'),
    failed: pending.filter((row) => row.ticketStatus === 'failed'),
    overdue: pending.filter((row) => row.ticketStatus === 'overdue-pending'),
    unanswered: pending.filter((row) => row.ticketStatus === 'unanswered'),
    noRouter: pending.filter((row) => row.ticketStatus === 'no-router'),
    completed: list.filter((row) => row.ticketStatus === 'completed' && !row.lost),
    history: list.filter((row) => row.section === 'history')
  }
}

export function buildRunVisibility(
  snapshot: RunBoardSnapshot,
  now: number | Date = Date.now(),
  historyMaxAgeMs: number = RUN_HISTORY_MAX_AGE_MS,
  lostGraceMs: number = RUN_LOST_GRACE_MS,
  records: Readonly<Record<string, RunCardRecord>> = {}
): RunVisibility {
  return summarizeRunVisibility(buildRunRows(snapshot, now, historyMaxAgeMs, lostGraceMs, records))
}

export interface RunFilter {
  host?: string
  workspace?: string
  project?: string
  agent?: string
  status?: string
  query?: string
  includeHistory?: boolean
}

export function runRowMatches(row: RunRow, filter: RunFilter): boolean {
  if (!runRowMatchesScope(row, { host: filter.host, workspace: filter.workspace })) return false
  if (filter.project && filter.project !== '__all__' && row.project !== filter.project) return false
  if (filter.agent && filter.agent !== '__all__' && row.agent !== filter.agent) return false
  if (filter.status && filter.status !== '__all__') {
    if (filter.status === 'attention') {
      if (!runRowIsPending(row)) return false
    } else if (filter.status === 'active') {
      if (!runRowIsWorking(row) || !ACTIVE_TASK_STATUSES.has(row.ticketStatus)) return false
    } else if (filter.status === 'urgent') {
      if (!runRowIsUrgent(row)) return false
    } else if (filter.status === 'history') {
      if (row.section !== 'history') return false
    } else if (filter.status === 'run') {
      if (row.kind !== 'run') return false
    } else if (row.ticketStatus !== filter.status) {
      return false
    }
  }
  if (!filter.includeHistory && row.section === 'history') return false
  const needle = (filter.query || '').trim().toLocaleLowerCase()
  if (needle) {
    const haystack = [
      row.title,
      row.summary,
      row.spec,
      row.result,
      row.runName,
      row.run.objective,
      row.agent,
      row.workspaceName,
      row.projectName,
      row.status,
      ...row.messages.map((message) => `${message.subject} ${message.body}`)
    ]
      .join(' ')
      .toLocaleLowerCase()
    if (!haystack.includes(needle)) return false
  }
  return true
}

export type RunGroupMode = 'run' | 'project' | 'workspace' | 'agent'

export interface RunRowGroup {
  key: string
  name: string
  rows: RunRow[]
}

export function groupRunRows(rows: readonly RunRow[], mode: RunGroupMode): RunRowGroup[] {
  const groups = new Map<string, RunRowGroup>()
  for (const row of rows) {
    const key =
      mode === 'run'
        ? row.runId
        : mode === 'project'
          ? row.project || '__none__'
          : mode === 'workspace'
            ? row.workspace || '__none__'
            : row.agent || '__none__'
    const name =
      mode === 'run'
        ? row.runName || row.runId
        : mode === 'project'
          ? row.projectName || 'Unassigned project'
          : mode === 'workspace'
            ? row.workspaceName || 'Ungrouped workspace'
            : row.agent || 'Unspecified agent'
    const existing = groups.get(key)
    if (existing) existing.rows.push(row)
    else groups.set(key, { key, name, rows: [row] })
  }
  return [...groups.values()].sort((left, right) => right.rows.length - left.rows.length || left.name.localeCompare(right.name))
}

export function filterRunSnapshotForQuery(snapshot: RunBoardSnapshot, query: string): RunBoardSnapshot {
  const needle = (query || '').trim().toLocaleLowerCase()
  if (!needle) return snapshot
  const runs: RunView[] = []
  for (const run of snapshot.runs) {
    const noRouterTerms = !(run.canReassess ?? Boolean(run.handle)) ? 'no router no-router unbound' : ''
    const runMatches =
      [run.name, run.objective, run.projectName, run.project, run.runId].join(' ').toLocaleLowerCase().includes(needle) ||
      noRouterTerms.includes(needle)
    const taskMatches = run.tasks.filter((task) =>
      [task.title, task.spec, task.result, task.resultTitle, task.blockedQuestion || '', task.dependencies.join(' '), task.status]
        .join(' ')
        .toLocaleLowerCase()
        .includes(needle)
    )
    const messageMatches = run.messages.filter((message) =>
      [message.subject, message.body, message.from, message.to, message.type].join(' ').toLocaleLowerCase().includes(needle)
    )
    if (!runMatches && taskMatches.length === 0 && messageMatches.length === 0) continue
    runs.push(runMatches ? run : { ...run, tasks: taskMatches, messages: messageMatches, completedTasks: [] })
  }
  const { stats } = buildRunDescriptors(runs, snapshot.workspaces, snapshot.projects, snapshot.refreshedAt || Date.now())
  return { ...snapshot, runs, stats }
}

/** Gli id confermati e puliti che valgono ancora (stessa impronta) per lo snapshot. */
export function decisioniRun(store: PersistedRunStore, descriptors: readonly RunCardDescriptor[]): { confirmedIds: string[]; dismissedIds: string[] } {
  const byId = new Map(descriptors.map((d) => [d.id, d.fingerprint]))
  const confirmedIds: string[] = []
  const dismissedIds: string[] = []
  for (const [id, record] of Object.entries(store.records)) {
    if (!record) continue
    if (byId.has(id) && byId.get(id) !== record.fingerprint) continue
    if (record.dismissedAt) dismissedIds.push(id)
    else if (record.manualConfirmed) confirmedIds.push(id)
  }
  return { confirmedIds, dismissedIds }
}

export function buildScanItems(
  snapshot: RunBoardSnapshot,
  now: number | Date = Date.now(),
  records: Readonly<Record<string, RunCardRecord>> = {},
  historyMaxAgeMs: number = RUN_HISTORY_MAX_AGE_MS,
  lostGraceMs: number = RUN_LOST_GRACE_MS,
  filter: RunFilter = {}
): ScanItem[] {
  const rows = buildRunRows(snapshot, now, historyMaxAgeMs, lostGraceMs, records).filter((row) => runRowMatches(row, { ...filter, status: undefined, includeHistory: false }))
  const items: ScanItem[] = []
  for (const row of rows) {
    if (!runRowIsPending(row)) continue
    const detail = row.summary.replace(/\s+/g, ' ').trim().slice(0, 180)
    const title = row.runName && row.runName !== row.title ? `${row.runName} · ${row.title}` : row.title
    if (row.ticketStatus === 'blocked') {
      items.push({ kind: 'blocked', key: row.id, host: row.host, runId: row.runId, ...(row.taskId ? { taskId: row.taskId } : {}), title, detail })
    } else if (row.ticketStatus === 'failed') {
      items.push({ kind: 'failed', key: row.id, host: row.host, runId: row.runId, ...(row.taskId ? { taskId: row.taskId } : {}), title, detail: detail || 'Task status is failed' })
    } else if (row.ticketStatus === 'overdue-pending') {
      items.push({ kind: 'overdue-pending', key: row.id, host: row.host, runId: row.runId, ...(row.taskId ? { taskId: row.taskId } : {}), title, detail: detail || `Review date ${row.reviewDate || ''} has passed` })
    } else if (row.ticketStatus === 'unanswered') {
      items.push({ kind: 'unanswered', key: row.id, host: row.host, runId: row.runId, ...(row.taskId ? { taskId: row.taskId } : {}), ...(row.messageId ? { messageId: row.messageId } : {}), title, detail })
    } else if (row.ticketStatus === 'no-router') {
      items.push({ kind: 'no-router', key: row.id, host: row.host, runId: row.runId, title, detail: detail || 'Run has no Router' })
    }
  }
  items.sort((left, right) => left.kind.localeCompare(right.kind) || left.runId.localeCompare(right.runId) || left.title.localeCompare(right.title))
  return items
}

export function summarizeScanItems(items: readonly ScanItem[]): ScanSummary {
  const count = (kind: ScanItem['kind']) => items.filter((item) => item.kind === kind).length
  const blocked = count('blocked')
  const unanswered = count('unanswered')
  const overduePending = count('overdue-pending')
  const failed = count('failed')
  const noRouter = count('no-router')
  return {
    blocked,
    unanswered,
    overduePending,
    failed,
    noRouter,
    total: blocked + unanswered + overduePending + failed + noRouter,
    items: items.slice(0, MAX_SCAN_SUMMARY_ITEMS),
    itemsTruncated: items.length > MAX_SCAN_SUMMARY_ITEMS
  }
}
