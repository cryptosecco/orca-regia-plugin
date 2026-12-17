// Dettaglio di un Run / 工单 e azioni esplicite della persona (aprire, rispondere, chiedere al Router
// di rivalutare). Adattato (MIT) da rengaryang/orca-review-board v0.2.6 (src/osaDetail.ts e
// src/worker.ts). Le azioni scrivono solo quando la persona clicca.
import {
  type MessageView,
  type RunAction,
  type RunActionResult,
  type RunDetail,
  type RunView,
  type Selection,
  type TaskView,
  type WorkerView
} from './osa'
import { type BoardHost, type Esegui, mapWorkerRow, messageViews, normalizeTime, readRunFromRaw } from './osaRaccolta'

const envArgs = (host: BoardHost): string[] => (host.kind === 'remote' ? ['--environment', host.key] : [])

/** Un valore che entra in un comando non deve cominciare con `-` né portare caratteri di controllo. */
export function safeOptionValue(name: string, value: unknown): string {
  const clean = String(value ?? '').trim()
  if (!clean || clean.startsWith('-') || /[\x00-\x1f\x7f]/.test(clean) || clean.length > 400) {
    throw new Error(`Invalid ${name}`)
  }
  return clean
}

export const RUN_ID_RE = /^run_[A-Za-z0-9_-]{1,120}$/

function rowsOf(result: unknown, key: string): Record<string, any>[] {
  if (!result || typeof result !== 'object' || !(key in result)) return []
  const rows = (result as Record<string, unknown>)[key]
  return Array.isArray(rows) ? (rows as Record<string, any>[]) : []
}

export interface ResolvedRunSelection {
  host: BoardHost
  run: RunView
  task?: TaskView
  worker?: WorkerView
  coordinatorHandle: string
  rawRun: Record<string, any>
}

export function belongsToTask(message: MessageView, task: TaskView, worker?: WorkerView): boolean {
  if (message.taskId) return message.taskId === task.id
  if (message.dispatchId) return message.dispatchId === (worker?.dispatchId || task.dispatchId)
  return Boolean(worker && worker.terminal) && (message.from === worker!.terminal || message.to === worker!.terminal)
}

async function workersForRun(esegui: Esegui, host: BoardHost, runId: string): Promise<Record<string, any>[]> {
  const result = await esegui(['orchestration', 'worker-list', '--run', runId, '--limit', '100', '--full', ...envArgs(host)])
  return rowsOf(result, 'workers')
}

export async function resolveRunSelection(esegui: Esegui, host: BoardHost, selection: Selection): Promise<ResolvedRunSelection> {
  if (!selection || !selection.runId || !RUN_ID_RE.test(selection.runId)) throw new Error('Invalid Run')
  const env = envArgs(host)
  const [shown, inbox, tasksResponse, rawWorkers, worktrees, projects] = await Promise.all([
    esegui(['orchestration', 'run-show', '--id', selection.runId, '--full', ...env]),
    esegui(['orchestration', 'inbox', '--limit', '1000', '--full', '--run', selection.runId, ...env]).catch(() => ({ messages: [] as Record<string, any>[] })),
    esegui(['orchestration', 'task-list', '--run', selection.runId, '--full', ...env]),
    workersForRun(esegui, host, selection.runId),
    esegui(['worktree', 'ps', '--limit', '300', ...env]).catch(() => ({ worktrees: [] as Record<string, any>[] })),
    esegui(['project', 'list', ...env]).catch(() => ({ projects: [] as Record<string, any>[] }))
  ])
  if (!shown?.run) throw new Error('Run no longer exists: refresh')
  const projectRows = rowsOf(projects, 'projects').map((project) => ({
    id: String(project.id || ''),
    name: String(project.displayName || project.name || project.id || ''),
    host: host.key
  }))
  const workspaceRows = rowsOf(worktrees, 'worktrees').map((worktree) => ({
    id: String(worktree.id || ''),
    name: String(worktree.displayName || worktree.path || worktree.id || ''),
    path: String(worktree.path || ''),
    project: String(worktree.projectId || worktree.repoId || ''),
    projectName: '',
    host: host.key
  }))
  const run = readRunFromRaw({
    host,
    rawRun: shown.run,
    rawTasks: rowsOf(tasksResponse, 'tasks'),
    rawWorkers,
    rawMessages: rowsOf(inbox, 'messages'),
    workspaces: workspaceRows,
    projects: projectRows
  })
  const task = selection.taskId
    ? run.tasks.find((candidate) => candidate.id === selection.taskId)
    : selection.messageId
      ? run.tasks.find((candidate) => {
          const message = run.messages.find((item) => item.id === selection.messageId)
          return Boolean(message && ((message.taskId && message.taskId === candidate.id) || (message.dispatchId && message.dispatchId === candidate.dispatchId)))
        })
      : undefined
  if (selection.taskId && !task) throw new Error('Task no longer exists: refresh')
  const message = selection.messageId ? run.messages.find((candidate) => candidate.id === selection.messageId) : undefined
  let worker = selection.dispatchId
    ? run.workers.find((candidate) => candidate.dispatchId === selection.dispatchId && (!task || candidate.taskId === task.id))
    : run.workers.find((candidate) => candidate.dispatchId === task?.dispatchId) ||
      run.workers.find((candidate) => candidate.taskId === task?.id) ||
      run.workers.find((candidate) => (!!message?.dispatchId && candidate.dispatchId === message.dispatchId) || (!!message?.from && candidate.terminal === message.from)) ||
      (task ? undefined : run.workers[0])
  if (!worker) {
    const dispatchId = selection.dispatchId || task?.dispatchId
    if (dispatchId) {
      try {
        const shownWorker = await esegui(['orchestration', 'worker-show', '--dispatch', dispatchId, '--full', ...env])
        if (shownWorker?.worker || shownWorker?.dispatch) {
          worker = mapWorkerRow({ ...(shownWorker.worker || {}), ...(shownWorker.dispatch || {}), dispatchId })
        }
      } catch {
        // worker-show is a best-effort fallback.
      }
    }
  }
  if (selection.dispatchId && !worker) throw new Error('Execution record does not belong to this task: refresh')
  if (worker?.terminal && (!worker.workspace || !worker.agent)) {
    const terminalResult = (await esegui(['terminal', 'show', '--terminal', worker.terminal, ...env]).catch(() => ({}))) as Record<string, any>
    const terminal = terminalResult.terminal as Record<string, any> | undefined
    if (terminal) {
      worker.workspace ||= String(terminal.worktreeId || terminal.workspaceId || '')
      worker.agent ||= String(terminal.agentIdentity || '')
    }
  }
  return {
    host,
    run,
    ...(task ? { task } : {}),
    ...(worker ? { worker } : {}),
    coordinatorHandle: String(shown.run.coordinator_handle || '').trim(),
    rawRun: shown.run
  }
}

export interface FormattedWorkerRead {
  source: string
  text: string
  cursor: string
  limited: boolean
  warnings: string[]
}

export function formatWorkerRead(result: Record<string, any>, history: boolean): FormattedWorkerRead {
  const transcript = result.transcript
  const cursor = String(result.cursor || transcript?.nextCursor || '')
  const messages: any[] = Array.isArray(transcript?.messages) ? transcript.messages : []
  const warnings: string[] = Array.isArray(result.warnings) ? result.warnings.map(String) : []
  let text = ''
  let partial = false
  let clipped = false
  const source = `${result.source || 'Execution history'} · ${history ? 'history' : transcript ? 'latest turn' : 'terminal tail (no complete turn found)'}`
  if (transcript && !history) {
    const conversation = messages
      .filter((message) => ['user', 'assistant'].includes(message.role))
      .map((message) => ({
        role: message.role,
        text: (Array.isArray(message.blocks) ? message.blocks : [])
          .filter((block: any) => block?.type === 'text')
          .map((block: any) => String(block.text || ''))
          .join('\n')
      }))
      .filter((message) => message.text.trim())
    const lastUser = conversation.map((message) => message.role).lastIndexOf('user')
    partial = lastUser < 0
    const user = lastUser >= 0 ? conversation[lastUser].text : ''
    const replies = (lastUser >= 0 ? conversation.slice(lastUser + 1) : conversation.slice(-1))
      .filter((message) => message.role === 'assistant')
      .map((message) => message.text)
      .join('\n\n')
    clipped = user.length > 4000 || replies.length > 7900
    text = `${user ? `user: ${user.slice(0, 4000)}` : ''}${user && replies ? '\n\n' : ''}${replies ? `assistant: ${replies.slice(-7900)}` : ''}`
    if (!text) text = 'No user input or agent reply in the latest window.'
  } else if (transcript) {
    text = messages
      .filter((message) => message.role !== 'reasoning')
      .map((message) => {
        const body = (Array.isArray(message.blocks) ? message.blocks : [])
          .map((block: any) => {
            if (block?.type === 'text') return String(block.text || '')
            if (block?.type === 'tool-call') return `[tool ${block.name || 'call'}]`
            if (block?.type === 'tool-result') return String(block.output || '')
            return ''
          })
          .filter(Boolean)
          .join('\n')
        return `${message.role}: ${body}`
      })
      .join('\n\n')
    clipped = text.length > 60_000
    text = text.slice(0, 60_000)
  } else {
    text = (Array.isArray(result.terminal?.tail) ? result.terminal.tail : Array.isArray(result.tail) ? result.tail : []).join('\n')
    partial = true
  }
  if (partial && transcript) warnings.push('No user input in the tail window; only the latest reply is shown, so this turn is incomplete.')
  if (clipped) warnings.push('Output exceeded the display budget and was truncated; open history to read more.')
  if (result.contentComplete === false) warnings.push('Earlier execution output exists; load history to continue.')
  return {
    source,
    text: text || 'No readable conversation on this page.',
    cursor,
    limited: partial || clipped || result.contentComplete === false,
    warnings
  }
}

export async function buildRunDetail(esegui: Esegui, host: BoardHost, input: Selection & { cursor?: string; history?: boolean }): Promise<RunDetail> {
  const resolved = await resolveRunSelection(esegui, host, input)
  const { run, task, worker } = resolved
  const env = envArgs(host)
  let messages = task ? run.messages.filter((message) => belongsToTask(message, task, worker)) : run.messages
  if (input.messageId) {
    const selected = run.messages.find((message) => message.id === input.messageId)
    if (selected) {
      const related = new Set(
        run.messages
          .filter(
            (message) =>
              message.id === selected.id ||
              (selected.threadId && message.threadId === selected.threadId) ||
              message.repliedBy === selected.id ||
              message.id === selected.repliedBy
          )
          .map((message) => message.id)
      )
      messages = run.messages.filter((message) => related.has(message.id))
    }
  }
  const warnings: string[] = []
  if (messages.length > 200) {
    warnings.push(`${messages.length} messages in total; showing the latest 200.`)
    messages = messages.slice(-200)
  }
  const fields = {
    host: host.key,
    runId: run.runId,
    ...(task ? { taskId: task.id } : {}),
    ...(worker ? { dispatchId: worker.dispatchId } : {}),
    run: {
      runId: run.runId,
      name: run.name,
      objective: run.objective,
      project: run.project,
      projectName: run.projectName,
      handle: run.handle,
      canReassess: Boolean(resolved.coordinatorHandle),
      updatedAt: run.updatedAt,
      host: run.host,
      hostName: run.hostName
    },
    ...(task ? { task } : {}),
    workers: run.workers,
    spec: task?.spec || run.objective,
    result: task?.result || '',
    messages
  }
  if (!worker) {
    return { ...fields, source: 'No session yet', text: 'There is no executor session yet; task and message records are below.', cursor: '', limited: false, warnings }
  }
  let result: Record<string, any>
  try {
    result = await esegui([
      'orchestration',
      'worker-read',
      '--dispatch',
      worker.dispatchId,
      '--limit',
      input.history ? '50' : '32',
      '--full',
      ...(input.cursor ? ['--cursor', safeOptionValue('cursor', input.cursor)] : []),
      ...env
    ])
  } catch (error) {
    return {
      ...fields,
      source: 'Task and message records',
      text: '',
      cursor: '',
      limited: true,
      warnings: [...warnings, `Executor session record unavailable: ${error instanceof Error ? error.message : String(error)}`]
    }
  }
  const formatted = formatWorkerRead(result, Boolean(input.history))
  return {
    ...fields,
    history: Boolean(input.history),
    source: formatted.source,
    text: formatted.text,
    cursor: formatted.cursor,
    limited: formatted.limited,
    warnings: [...warnings, ...formatted.warnings]
  }
}

export function normalizeDetailCursor(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value.trim() : ''
}

/** Chiede al Router del Run di rivalutare: un messaggio question al coordinatore, solo su clic esplicito. */
export async function sendReassess(esegui: Esegui, host: BoardHost, input: { runId: string; taskId?: string; dispatchId?: string }): Promise<Record<string, unknown>> {
  const runId = safeOptionValue('runId', input.runId)
  if (!RUN_ID_RE.test(runId)) throw new Error('Invalid Run')
  const shown = await esegui(['orchestration', 'run-show', '--id', runId, '--full', ...envArgs(host)])
  const coordinatorHandle = typeof shown?.run?.coordinator_handle === 'string' ? shown.run.coordinator_handle.trim() : ''
  if (!coordinatorHandle) throw new Error('This Run has no Router bound: cannot ask for reassessment')
  const phrase = 'Conditions may be ready, reassess'
  const payload = JSON.stringify({
    source: 'regia',
    runId,
    ...(input.taskId ? { taskId: input.taskId } : {}),
    ...(input.dispatchId ? { dispatchId: input.dispatchId } : {})
  })
  return esegui([
    'orchestration',
    'send',
    '--run',
    runId,
    '--to',
    `run:${runId}`,
    '--from',
    `run:${runId}`,
    '--type',
    'question',
    '--subject',
    phrase,
    '--body',
    phrase,
    '--payload',
    payload,
    '--full',
    ...envArgs(host)
  ])
}

/** Risponde a un messaggio di orchestrazione: solo su clic esplicito. */
export async function replyMessage(esegui: Esegui, host: BoardHost, input: { messageId: string; body: string; runId?: string }): Promise<Record<string, unknown>> {
  const messageId = safeOptionValue('messageId', input.messageId)
  const body = (input.body || '').trim()
  if (!body) throw new Error('Reply text is empty')
  const args = ['orchestration', 'reply', '--id', messageId, '--body', body.slice(0, 8000), '--full']
  if (input.runId) {
    const runId = safeOptionValue('runId', input.runId)
    if (!RUN_ID_RE.test(runId)) throw new Error('Invalid Run')
    args.push('--run', runId)
  }
  args.push(...envArgs(host))
  return esegui(args)
}

/** Azione di un Run / 工单 scelta dalla persona (reply | reassess): `open` la gestisce il worker. */
export async function performRunAction(esegui: Esegui, host: BoardHost, action: RunAction): Promise<RunActionResult> {
  if (action.kind === 'open') return { ok: false, message: 'Open is handled by the worker.' }
  if (action.kind === 'reply') {
    if (!action.messageId) return { ok: false, message: 'No message selected to reply to.' }
    try {
      const receipt = await replyMessage(esegui, host, { messageId: action.messageId, body: action.text || '', ...(action.runId ? { runId: action.runId } : {}) })
      return { ok: true, message: 'Reply sent.', receipt: JSON.stringify(receipt, null, 2) }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) }
    }
  }
  if (action.kind === 'reassess') {
    try {
      const receipt = await sendReassess(esegui, host, {
        runId: action.runId,
        ...(action.taskId ? { taskId: action.taskId } : {}),
        ...(action.dispatchId ? { dispatchId: action.dispatchId } : {})
      })
      return { ok: true, message: 'Asked the Router to reassess; task status is unchanged.', receipt: JSON.stringify(receipt, null, 2) }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) }
    }
  }
  return { ok: false, message: 'Unsupported action.' }
}

export { normalizeTime, messageViews }
