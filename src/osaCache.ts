// L'anteprima in cache dei Run / 工单: al massimo 250 KB nello storage del plugin. Prima si tengono
// tutte le voci che aspettano una persona (anche se vanno accorciate), poi le altre più recenti, e si
// dice quante ne sono state mostrate e quante omesse. Adattata (MIT) da rengeryang/orca-review-board
// v0.2.6 (src/osaCache.ts).
import {
  RUN_HISTORY_MAX_AGE_MS,
  RUN_LOST_GRACE_MS,
  buildRunDescriptors,
  buildRunVisibility,
  emptyRunBoardSnapshot,
  emptyRunStats,
  type CacheInfo,
  type MessageView,
  type RunBoardSnapshot,
  type RunView,
  type TaskView,
  type WorkerView
} from './osa'

export const CACHE_VERSION = 1
export const CACHE_MAX_BYTES = 250_000

export interface CachedRuns {
  version: number
  snapshot: RunBoardSnapshot
}

export function migrateCache(value: unknown): RunBoardSnapshot | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Partial<CachedRuns> & Partial<RunBoardSnapshot>
  const candidate = raw.version === CACHE_VERSION && raw.snapshot ? raw.snapshot : (raw as RunBoardSnapshot)
  if (!candidate || !Array.isArray(candidate.runs) || typeof candidate.refreshedAt !== 'number') return null
  return { ...emptyRunBoardSnapshot(candidate.refreshedAt), ...candidate }
}

const bytesOf = (value: unknown): number => {
  try {
    return new TextEncoder().encode(JSON.stringify(value)).length
  } catch {
    return Number.POSITIVE_INFINITY
  }
}

function trimTask(task: TaskView): TaskView {
  return {
    ...task,
    spec: task.spec.length > 400 ? `${task.spec.slice(0, 400)}...` : task.spec,
    result: task.result.length > 400 ? `${task.result.slice(0, 400)}...` : task.result
  }
}

function trimMessage(message: MessageView): MessageView {
  return {
    ...message,
    body: message.body.length > 220 ? `${message.body.slice(0, 220)}...` : message.body
  }
}

function trimWorker(worker: WorkerView): WorkerView {
  return { ...worker }
}

function trimRun(run: RunView, light = false): RunView {
  return {
    ...run,
    objective: light && run.objective.length > 240 ? `${run.objective.slice(0, 240)}...` : run.objective,
    tasks: run.tasks.map((task) => (light ? { ...trimTask(task), spec: '', result: task.result.slice(0, 120) } : trimTask(task))),
    workers: run.workers.map(trimWorker),
    messages: light ? [] : run.messages.map(trimMessage)
  }
}

function runIsPending(run: RunView, now: number): boolean {
  const visibility = buildRunVisibility({ ...emptyRunBoardSnapshot(now), runs: [run] }, now, RUN_HISTORY_MAX_AGE_MS, RUN_LOST_GRACE_MS)
  return visibility.pending.length > 0
}

function infoFor(
  original: RunBoardSnapshot,
  kept: RunView[],
  bytes: number,
  truncated: boolean
): CacheInfo {
  const omittedRuns = Math.max(0, original.runs.length - kept.length)
  const keptRunIds = new Set(kept.map((run) => `${run.host}::${run.runId}`))
  let omittedTasks = 0
  let omittedMessages = 0
  let omittedWorkers = 0
  for (const run of original.runs) {
    if (keptRunIds.has(`${run.host}::${run.runId}`)) continue
    omittedTasks += run.tasks.length
    omittedMessages += run.messages.length
    omittedWorkers += run.workers.length
  }
  return {
    truncated,
    omittedRuns,
    omittedTasks,
    omittedMessages,
    omittedWorkers,
    omittedWorkspaces: 0,
    omittedProjects: 0,
    omittedWarnings: 0,
    bytes,
    maxBytes: CACHE_MAX_BYTES,
    shownRuns: kept.length,
    totalRuns: original.runs.length
  }
}

/**
 * Riduce lo snapshot sotto `maxBytes` (250 KB) tenendo prima i Run con voci da gestire, poi i più recenti.
 * Se anche così non ci sta, accorcia i dettagli dei Run in attenzione e, per ultimo, ne lascia fuori qualcuno.
 */
export function cachePreview(data: RunBoardSnapshot, priorityRunIds: readonly string[] = [], maxBytes = CACHE_MAX_BYTES): RunBoardSnapshot {
  const fullSize = bytesOf({ version: CACHE_VERSION, snapshot: data })
  if (fullSize <= maxBytes) {
    const { stats } = buildRunDescriptors(data.runs, data.workspaces, data.projects, data.refreshedAt || Date.now())
    return {
      ...data,
      stats,
      cache: {
        truncated: false,
        omittedRuns: 0,
        omittedTasks: 0,
        omittedMessages: 0,
        omittedWorkers: 0,
        omittedWorkspaces: 0,
        omittedProjects: 0,
        omittedWarnings: 0,
        bytes: fullSize,
        maxBytes,
        shownRuns: data.runs.length,
        totalRuns: data.runs.length
      }
    }
  }
  const now = data.refreshedAt || Date.now()
  const priority = new Set(priorityRunIds)
  const trimmed = data.runs.map((run, index) => ({ run, index, pending: priority.has(run.runId) || runIsPending(run, now) }))
  trimmed.sort((left, right) => {
    if (left.pending !== right.pending) return left.pending ? -1 : 1
    const lms = Date.parse(left.run.updatedAt) || 0
    const rms = Date.parse(right.run.updatedAt) || 0
    if (lms !== rms) return rms - lms
    return left.index - right.index
  })

  const make = (kept: { run: RunView; pending: boolean }[], light: boolean): RunBoardSnapshot => {
    const runs = kept.map((entry) => trimRun(entry.run, light && !entry.pending))
    const { stats } = buildRunDescriptors(runs, data.workspaces, data.projects, now)
    const snapshot: RunBoardSnapshot = {
      ...data,
      runs,
      stats,
      cache: infoFor(data, runs, 0, true)
    }
    snapshot.cache = { ...snapshot.cache!, bytes: bytesOf({ version: CACHE_VERSION, snapshot }) }
    return snapshot
  }

  // Passo 1: accorcia i Run non in attenzione.
  let kept = trimmed.map(({ run, pending }) => ({ run, pending }))
  let light = true
  let candidate = make(kept, light)
  if (candidate.cache!.bytes! <= maxBytes) return candidate

  // Passo 2: accorcia anche i Run in attenzione.
  light = false
  let allEntry = trimmed.map(({ run, pending }) => ({ run, pending }))
  const smallAll = (() => {
    const runs = allEntry.map((entry) => trimRun(entry.run, true))
    const { stats } = buildRunDescriptors(runs, data.workspaces, data.projects, now)
    const snapshot: RunBoardSnapshot = { ...data, runs, stats, cache: infoFor(data, runs, 0, true) }
    snapshot.cache = { ...snapshot.cache!, bytes: bytesOf({ version: CACHE_VERSION, snapshot }) }
    return snapshot
  })()
  if (smallAll.cache!.bytes! <= maxBytes) return smallAll

  // Passo 3: lascia fuori i Run non in attenzione dal più vecchio, poi, se serve, gli ultimi in attenzione.
  const budget = maxBytes - 4000
  kept = []
  let bytes = 2000
  for (const entry of trimmed) {
    const nextRuns = [...kept, entry].map((x) => trimRun(x.run, true))
    const { stats } = buildRunDescriptors(nextRuns, data.workspaces, data.projects, now)
    const trial: RunBoardSnapshot = { ...data, runs: nextRuns, stats, cache: infoFor(data, nextRuns, 0, true) }
    const size = bytesOf({ version: CACHE_VERSION, snapshot: trial })
    if (size > budget && entry.pending && kept.some((x) => x.pending)) break
    if (size <= budget || entry.pending) {
      kept.push(entry)
      bytes = size
      candidate = { ...trial, cache: { ...trial.cache!, bytes: size } }
    }
  }
  if (!kept.length) {
    const empty: RunBoardSnapshot = { ...data, runs: [], stats: emptyRunStats(), cache: infoFor(data, [], 0, true) }
    return { ...empty, cache: { ...empty.cache!, bytes: bytesOf({ version: CACHE_VERSION, snapshot: empty }) } }
  }
  return candidate
}
