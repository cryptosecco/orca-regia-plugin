// Usage / Context Insights: modello puro dei consumi, dei costi stimati, delle serie giornaliere e della
// heatmap. Non importa Node né Orca: si prova con dati sintetici. Le regole di attribuzione sono due e
// restano distinte: i riepiloghi del host Orca contano i token nel giorno dell'ultima attività; i dettagli
// letti dai log locali contano i token nel giorno di ogni richiesta. Token cumulativi ≠ contesto corrente.
import type { ImpostazioniUso } from './opzioni'

export const USO_HISTORY_LIMIT = 200
export const USO_HISTORY_CACHE_MS = 15_000
export const USO_POLL_MS = 6_500
export const USO_MAX_SESSION_FILES = 12
export const USO_MAX_FILE_BYTES = 32 * 1024 * 1024
export const USO_MAX_EVENTS = 60_000
export const USO_MAX_EXCERPT = 3_000
export const USO_MAX_LOCAL_READ_BYTES = 32 * 1024 * 1024
export const USO_HEADER_BYTES = 64 * 1024
export const USO_RECENT_CHOICE_HINT_MS = 5 * 60_000
export const USO_HEATMAP_WEEKS = 8

export type UsageRange = 'today' | '7d' | '30d'

export type UsageTotals = {
  /** Token di input non in cache. */
  otherInput: number
  /** Token di input letti dalla cache. */
  cachedInput: number
  /** Token scritti nella cache (Claude `cache_creation_input_tokens`). */
  cacheWrite: number
  /** Token di output. */
  output: number
  /** Token di ragionamento (di solito un sottoinsieme di `output`). */
  reasoning: number
  /** Token totali fatturabili del record (non del contesto corrente). */
  total: number
  inputKnown: boolean
  outputKnown: boolean
  breakdownKnown: boolean
}

export const EMPTY_USAGE: UsageTotals = Object.freeze({
  otherInput: 0,
  cachedInput: 0,
  cacheWrite: 0,
  output: 0,
  reasoning: 0,
  total: 0,
  inputKnown: false,
  outputKnown: false,
  breakdownKnown: false
})

export const emptyUsage = (): UsageTotals => ({ ...EMPTY_USAGE })

const num = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return Math.round(v)
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    if (Number.isFinite(n) && n >= 0) return Math.round(n)
  }
  return null
}
const primo = (obj: Record<string, unknown>, chiavi: readonly string[]): number | null => {
  for (const k of chiavi) {
    if (k in obj) {
      const n = num(obj[k])
      if (n !== null) return n
    }
  }
  return null
}
const comeOggetto = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

/** Token di un riepilogo del host: solo il totale è noto, input/output e cache restano sconosciuti. */
export function usageDaTotale(totalTokens: unknown): UsageTotals {
  const total = num(totalTokens) ?? 0
  return { ...emptyUsage(), total, inputKnown: false, outputKnown: false, breakdownKnown: false }
}

function chiudiUso(parti: { otherInput: number; cachedInput: number; cacheWrite: number; output: number; reasoning: number; total?: number | null; inputKnown: boolean; outputKnown: boolean }): UsageTotals {
  const somma = parti.otherInput + parti.cachedInput + parti.cacheWrite + parti.output
  return {
    otherInput: parti.otherInput,
    cachedInput: parti.cachedInput,
    cacheWrite: parti.cacheWrite,
    output: parti.output,
    reasoning: parti.reasoning,
    total: parti.total !== null && parti.total !== undefined && parti.total > 0 ? parti.total : somma,
    inputKnown: parti.inputKnown,
    outputKnown: parti.outputKnown,
    breakdownKnown: parti.inputKnown || parti.outputKnown || parti.otherInput > 0 || parti.cachedInput > 0 || parti.cacheWrite > 0 || parti.output > 0
  }
}

/** Formato Codex/OpenAI: `input_tokens` include `cached_input_tokens`; `reasoning_output_tokens` è dentro l'output. */
export function normalizeCodexUsage(raw: unknown): UsageTotals {
  const r = comeOggetto(raw)
  const input = primo(r, ['input_tokens', 'inputTokens', 'prompt_tokens', 'promptTokens'])
  const cached = primo(r, ['cached_input_tokens', 'cachedInputTokens', 'cache_read_input_tokens', 'cacheReadInputTokens']) ?? 0
  const cacheWrite = primo(r, ['cache_write_input_tokens', 'cacheWriteInputTokens', 'cache_creation_input_tokens', 'cacheCreationInputTokens']) ?? 0
  const output = primo(r, ['output_tokens', 'outputTokens', 'completion_tokens', 'completionTokens'])
  const reasoning = primo(r, ['reasoning_output_tokens', 'reasoningOutputTokens', 'reasoning_tokens', 'reasoningTokens']) ?? 0
  const total = primo(r, ['total_tokens', 'totalTokens'])
  if (input === null && output === null && total === null && cached === 0 && cacheWrite === 0 && reasoning === 0) return emptyUsage()
  const knownIn = input !== null
  const otherInput = input === null ? 0 : Math.max(0, input - cached)
  const knownOut = output !== null
  const out = output ?? 0
  return chiudiUso({ otherInput, cachedInput: cached, cacheWrite, output: out, reasoning, total: total ?? (input !== null && output !== null ? input + output : null), inputKnown: knownIn, outputKnown: knownOut })
}

/** Formato Claude: `input_tokens` è l'input non in cache; cache read/creation sono a parte. */
export function normalizeClaudeUsage(raw: unknown): UsageTotals {
  const r = comeOggetto(raw)
  const input = primo(r, ['input_tokens', 'inputTokens'])
  const cached = primo(r, ['cache_read_input_tokens', 'cacheReadInputTokens', 'cached_input_tokens', 'cachedInputTokens']) ?? 0
  const cacheWrite = primo(r, ['cache_creation_input_tokens', 'cacheCreationInputTokens', 'cache_write_input_tokens', 'cacheWriteInputTokens']) ?? 0
  const output = primo(r, ['output_tokens', 'outputTokens'])
  const reasoning = primo(r, ['reasoning_output_tokens', 'reasoningOutputTokens']) ?? 0
  const total = primo(r, ['total_tokens', 'totalTokens'])
  if (input === null && output === null && total === null && cached === 0 && cacheWrite === 0) return emptyUsage()
  const knownIn = input !== null || cached > 0 || cacheWrite > 0
  const knownOut = output !== null
  return chiudiUso({ otherInput: input ?? 0, cachedInput: cached, cacheWrite, output: output ?? 0, reasoning, total, inputKnown: knownIn, outputKnown: knownOut })
}

/** Formato generico (DSH eventi, Captain trace, usage vari): accetta snake_case e camelCase. */
export function normalizeGenericUsage(raw: unknown): UsageTotals {
  const r = comeOggetto(raw)
  const input = primo(r, ['input_tokens', 'inputTokens', 'prompt_tokens', 'promptTokens'])
  const cached = primo(r, ['cache_read_input_tokens', 'cacheReadInputTokens', 'cached_input_tokens', 'cachedInputTokens', 'cache_read_tokens', 'cacheReadTokens']) ?? 0
  const cacheWrite = primo(r, ['cache_creation_input_tokens', 'cacheCreationInputTokens', 'cache_write_input_tokens', 'cacheWriteInputTokens', 'cache_creation_tokens', 'cacheCreationTokens']) ?? 0
  const output = primo(r, ['output_tokens', 'outputTokens', 'completion_tokens', 'completionTokens'])
  const reasoning = primo(r, ['reasoning_output_tokens', 'reasoningOutputTokens', 'reasoning_tokens', 'reasoningTokens']) ?? 0
  const total = primo(r, ['total_tokens', 'totalTokens'])
  if (input === null && output === null && total === null && cached === 0 && cacheWrite === 0) return emptyUsage()
  const openai = 'cached_input_tokens' in r || 'cachedInputTokens' in r || 'prompt_tokens' in r || 'promptTokens' in r
  const knownIn = input !== null || cached > 0 || cacheWrite > 0
  const knownOut = output !== null
  const otherInput = input === null ? 0 : openai ? Math.max(0, input - cached) : input
  return chiudiUso({ otherInput, cachedInput: cached, cacheWrite, output: output ?? 0, reasoning, total, inputKnown: knownIn, outputKnown: knownOut })
}

export function addUsage(a: UsageTotals, b: UsageTotals): UsageTotals {
  return {
    otherInput: a.otherInput + b.otherInput,
    cachedInput: a.cachedInput + b.cachedInput,
    cacheWrite: a.cacheWrite + b.cacheWrite,
    output: a.output + b.output,
    reasoning: a.reasoning + b.reasoning,
    total: a.total + b.total,
    inputKnown: a.inputKnown || b.inputKnown,
    outputKnown: a.outputKnown || b.outputKnown,
    breakdownKnown: a.breakdownKnown || b.breakdownKnown
  }
}

/** La parte di input fatturabile (non in cache + letta dalla cache + scritta nella cache). */
export const billableInput = (u: UsageTotals): number => u.otherInput + u.cachedInput + u.cacheWrite

/** Frazione di input servita dalla cache, 0..1. Null se la scomposizione input/cache non è nota. */
export function cacheHitRate(u: UsageTotals): number | null {
  if (!u.breakdownKnown) return null
  const denom = billableInput(u)
  if (denom <= 0) return null
  return Math.max(0, Math.min(1, u.cachedInput / denom))
}

export type UsageRates = { inputPerM: number; outputPerM: number }
export const ratesFrom = (s: Pick<ImpostazioniUso, 'tariffaInput' | 'tariffaOutput'>): UsageRates => ({ inputPerM: s.tariffaInput, outputPerM: s.tariffaOutput })

/**
 * Costo stimato di un record: solo se entrambe le tariffe sono impostate (>0) e input e output sono noti.
 * Cached input e cache write sono contati come input (sconti e modelli misti cambiano il conto vero).
 */
export function estimateCost(u: UsageTotals, rates: UsageRates): number | null {
  if (!rates || !(rates.inputPerM > 0) || !(rates.outputPerM > 0)) return null
  if (!u.inputKnown || !u.outputKnown || !u.breakdownKnown) return null
  const cost = (billableInput(u) / 1_000_000) * rates.inputPerM + (u.output / 1_000_000) * rates.outputPerM
  return Number.isFinite(cost) ? Math.round(cost * 1_000_000) / 1_000_000 : null
}

export type UsageRequest = {
  index: number
  timestamp: number | null
  model: string
  usage: UsageTotals
  costUsd: number | null
  turn: number
  source: string
}

export type UsageTool = {
  id: string
  name: string
  timestamp: number | null
  endTimestamp?: number | null
  durationMs: number | null
  status: 'ok' | 'error' | 'unknown'
  command?: string
  file?: string
  inputExcerpt: string
  outputExcerpt: string
  stepIndex?: number
}

export type UsageFile = { path: string; count: number; lastAt: number | null; operations: string[] }
export type UsageCommand = { command: string; timestamp: number | null; durationMs: number | null; exitCode: number | null; outputExcerpt: string }
export type UsageContextEvent = { timestamp: number | null; kind: string; label: string; detail: string; tokens: number | null }

export type UsageStep = {
  index: number
  turn: number
  timestamp: number | null
  model: string
  role: 'user' | 'assistant' | 'tool' | 'system'
  kind: 'message' | 'reasoning' | 'tool_call' | 'tool_result' | 'command' | 'context' | 'event'
  title: string
  excerpt: string
  usage: UsageTotals
  costUsd: number | null
  toolName?: string
  toolCallId?: string
  /** Da dove viene l'uso attaccato al passo (per scartare un token_count quando c'è un record esplicito). */
  usageSource?: string
  files?: string[]
  command?: string
  contextWindow?: number | null
  contextTokens?: number | null
  snapshot?: boolean
}

export type UsageCompositionPart = { key: string; label: string; tokens: number; pct: number }
export type UsageComposition = {
  mode: 'snapshot' | 'estimate' | 'unknown'
  parts: UsageCompositionPart[]
  total: number
  note: string
}

export type UsageDelegation = {
  id: string
  parentSessionId: string | null
  childSessionId: string | null
  agent: string
  name: string
  timestamp: number | null
  status: string
  excerpt: string
}

export type ParsedSession = {
  sessionId: string
  agent: string
  title: string
  cwd: string
  folder: string
  branch: string
  model: string
  createdAt: number | null
  updatedAt: number | null
  messageCount: number
  running: boolean
  source: 'local' | 'import' | 'history' | 'both'
  requests: UsageRequest[]
  totals: UsageTotals
  costUsd: number | null
  costPartial: boolean
  cacheHitRate: number | null
  toolTimeMs: number
  tools: UsageTool[]
  files: UsageFile[]
  commands: UsageCommand[]
  contextEvents: UsageContextEvent[]
  contextWindow: number | null
  contextTokens: number | null
  contextSource: 'explicit' | 'estimated' | 'unknown'
  composition: UsageComposition
  steps: UsageStep[]
  turns: number
  stepCount: number
  delegations: UsageDelegation[]
  warnings: string[]
  fileLabel?: string
}

/** Riepilogo del host Orca, come lo dà `agent.listSessions`. */
export type HostSession = {
  sessionId: string
  agent: string
  title: string
  workspaceId: string | null
  hostId: string
  branch: string | null
  createdAt: number | null
  updatedAt: number
  messageCount: number
  totalTokens: number
  running: boolean
}

/** Una sessione nella lista Usage: o riepilogo del host, o dettaglio locale, o entrambi fusi. */
export type UsageSession = {
  key: string
  sessionId: string
  agent: string
  title: string
  workspaceId: string | null
  workspaceName: string
  hostId: string
  hostLabel: string
  branch: string | null
  createdAt: number | null
  updatedAt: number
  messageCount: number
  totalTokens: number
  running: boolean
  source: 'host' | 'local' | 'both'
  dayAttribution: 'lastActive' | 'requestTime'
  daily?: Record<string, { tokens: number; costUsd: number | null }>
  contextTokens: number | null
  contextWindow: number | null
  costUsd: number | null
  costPartial?: boolean
  cacheHitRate: number | null
  requests: number
  tools: number
  inputTokens?: number
  cachedInputTokens?: number
  outputTokens?: number
  reasoningTokens?: number
  localOnly?: boolean
  matchedFolder?: string | null
  matchKey?: string | null
}

export type UsageDay = { date: string; tokens: number; costUsd: number | null; costKnown: boolean; historyTokens: number; localTokens: number }
export type HeatmapCell = { date: string; tokens: number; level: 0 | 1 | 2 | 3 | 4; week: number; weekday: number; future?: boolean }
export type UsageHeatmap = { cells: HeatmapCell[]; max: number; weeks: number }

export type UsageKpis = {
  sessions: number
  totalTokens: number
  costUsd: number | null
  costPartial: boolean
  cacheHitRate: number | null
  requests: number
  tools: number
  running: number
  turns: number
  steps: number
}

const due = (n: number): string => String(n).padStart(2, '0')

/** Giorno locale `AAAA-MM-GG` di un istante. */
export function dayKey(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`
}

export function dayStart(ms: number): number {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function rangeDays(range: UsageRange): number {
  return range === 'today' ? 1 : range === '7d' ? 7 : 30
}

/** Inizio locale della fascia: oggi, gli ultimi 7 giorni (oggi compreso) o gli ultimi 30. */
export function rangeStart(now: number, range: UsageRange): number {
  const d = new Date(dayStart(now))
  d.setDate(d.getDate() - (rangeDays(range) - 1))
  return d.getTime()
}

/** Elenco dei giorni della fascia, dal più vecchio a oggi. */
export function rangeDayKeys(now: number, range: UsageRange): string[] {
  const keys: string[] = []
  const start = rangeStart(now, range)
  for (let i = 0; i < rangeDays(range); i += 1) {
    const d = new Date(start)
    d.setDate(d.getDate() + i)
    keys.push(dayKey(d.getTime()))
  }
  return keys
}

export function createHistorySession(h: HostSession, workspaceName = '', hostLabel = ''): UsageSession {
  return {
    key: `${h.hostId || 'local'}::${h.sessionId}`,
    sessionId: h.sessionId,
    agent: h.agent || 'unknown',
    title: h.title || 'Untitled session',
    workspaceId: h.workspaceId,
    workspaceName: workspaceName || '',
    hostId: h.hostId || 'local',
    hostLabel: hostLabel || (h.hostId && h.hostId !== 'local' ? h.hostId : 'This computer'),
    branch: h.branch,
    createdAt: h.createdAt,
    updatedAt: h.updatedAt,
    messageCount: h.messageCount || 0,
    totalTokens: h.totalTokens || 0,
    running: Boolean(h.running),
    source: 'host',
    dayAttribution: 'lastActive',
    contextTokens: null,
    contextWindow: null,
    costUsd: null,
    cacheHitRate: null,
    requests: 0,
    tools: 0
  }
}

/** Dettaglio locale (letto da log o importato) → riga della lista Usage, con giorni per data di richiesta. */
export function createLocalUsageSession(p: ParsedSession, opts: { hostId?: string; hostLabel?: string; fileLabel?: string } = {}): UsageSession {
  const daily: Record<string, { tokens: number; costUsd: number | null }> = {}
  let costKnown = false
  let costUnknown = false
  for (const r of p.requests) {
    const ts = r.timestamp ?? p.updatedAt ?? p.createdAt
    if (ts === null) continue
    const key = dayKey(ts)
    const cur = daily[key] ?? { tokens: 0, costUsd: 0 }
    cur.tokens += r.usage.total
    if (r.costUsd === null) {
      costUnknown = true
      cur.costUsd = null
    } else {
      costKnown = true
      cur.costUsd = (cur.costUsd ?? 0) + r.costUsd
    }
    daily[key] = cur
  }
  if (!p.requests.length && (p.updatedAt || p.createdAt)) {
    const key = dayKey((p.updatedAt ?? p.createdAt)!)
    daily[key] = { tokens: p.totals.total, costUsd: p.costUsd }
  }
  const lastTs = Math.max(...p.requests.map((r) => r.timestamp ?? 0), p.updatedAt ?? 0, p.createdAt ?? 0)
  const u = p.totals
  return {
    key: `${opts.hostId || 'local'}::${p.sessionId}`,
    sessionId: p.sessionId,
    agent: p.agent || 'unknown',
    title: p.title || p.folder || 'Untitled session',
    workspaceId: null,
    workspaceName: '',
    hostId: opts.hostId || 'local',
    hostLabel: opts.hostLabel || 'This computer',
    branch: p.branch || null,
    createdAt: p.createdAt,
    updatedAt: lastTs || p.createdAt || p.updatedAt || 0,
    messageCount: p.messageCount,
    totalTokens: u.total,
    running: p.running,
    source: 'local',
    dayAttribution: 'requestTime',
    daily,
    contextTokens: p.contextTokens,
    contextWindow: p.contextWindow,
    costUsd: p.costUsd,
    costPartial: p.costPartial || (costKnown && costUnknown),
    cacheHitRate: p.cacheHitRate,
    requests: p.requests.length,
    tools: p.tools.length,
    inputTokens: u.otherInput + u.cachedInput + u.cacheWrite,
    cachedInputTokens: u.cachedInput,
    outputTokens: u.output,
    reasoningTokens: u.reasoning,
    localOnly: true,
    ...(opts.fileLabel ? { matchedFolder: null } : {})
  }
}

/**
 * Unisce riepiloghi del host e dettagli locali, senza doppioni: la stessa sessione locale (stesso
 * `sessionId`, host locale) si fonde col riepilogo del host. Il dettaglio locale porta il giorno di
 * ogni richiesta; il riepilogo del host resta nel giorno dell'ultima attività.
 */
export function mergeUsageSessions(history: UsageSession[], local: UsageSession[]): UsageSession[] {
  const out = new Map<string, UsageSession>()
  for (const h of history) out.set(h.key, { ...h })
  const bySession = new Map<string, string>()
  for (const [k, s] of out) if (s.hostId === 'local' || !s.hostId) bySession.set(s.sessionId.toLowerCase(), k)
  for (const l of local) {
    const matchKey = bySession.get(l.sessionId.toLowerCase())
    if (matchKey && out.has(matchKey)) {
      const h = out.get(matchKey)!
      out.set(matchKey, {
        ...h,
        ...l,
        key: h.key,
        sessionId: h.sessionId || l.sessionId,
        title: l.title || h.title,
        agent: l.agent && l.agent !== 'unknown' ? l.agent : h.agent,
        workspaceId: h.workspaceId,
        workspaceName: h.workspaceName,
        hostId: h.hostId,
        hostLabel: h.hostLabel,
        branch: h.branch || l.branch,
        createdAt: h.createdAt ?? l.createdAt,
        updatedAt: Math.max(h.updatedAt || 0, l.updatedAt || 0),
        messageCount: Math.max(h.messageCount || 0, l.messageCount || 0),
        totalTokens: l.totalTokens || h.totalTokens,
        running: h.running,
        source: 'both',
        dayAttribution: l.daily && Object.keys(l.daily).length ? 'requestTime' : 'lastActive',
        daily: l.daily,
        costUsd: l.costUsd ?? h.costUsd,
        cacheHitRate: l.cacheHitRate,
        requests: l.requests,
        tools: l.tools,
        localOnly: false
      })
    } else {
      out.set(matchKey ? `${l.key}#local` : l.key, { ...l, source: l.source === 'both' ? 'both' : 'local' })
    }
  }
  return [...out.values()].sort((a, b) => b.updatedAt - a.updatedAt)
}

/** Costo complessivo delle sessioni; parziale se qualcuna ha un costo sconosciuto. */
export function totalCost(sessions: UsageSession[]): { costUsd: number | null; partial: boolean } {
  let sum = 0
  let known = 0
  let unknown = 0
  for (const s of sessions) {
    if (s.costUsd === null || s.costUsd === undefined) unknown += 1
    else {
      sum += s.costUsd
      known += 1
    }
  }
  return { costUsd: known ? Math.round(sum * 1_000_000) / 1_000_000 : null, partial: known > 0 && unknown > 0 }
}

export function summarizeUsage(sessions: UsageSession[]): UsageKpis {
  let totalTokens = 0
  let requests = 0
  let tools = 0
  let running = 0
  let cached = 0
  let input = 0
  let cacheKnown = false
  for (const s of sessions) {
    totalTokens += s.totalTokens || 0
    requests += s.requests || 0
    tools += s.tools || 0
    if (s.running) running += 1
    if (typeof s.cachedInputTokens === 'number' && typeof s.inputTokens === 'number' && s.inputTokens > 0) {
      cached += s.cachedInputTokens
      input += s.inputTokens
      cacheKnown = true
    }
  }
  const c = totalCost(sessions)
  return {
    sessions: sessions.length,
    totalTokens,
    costUsd: c.costUsd,
    costPartial: c.partial,
    cacheHitRate: cacheKnown && input > 0 ? cached / input : null,
    requests,
    tools,
    running,
    turns: 0,
    steps: 0
  }
}

/** Serie giornaliera: riepiloghi del host nel giorno dell'ultima attività; dettagli locali per data di richiesta. */
export function dailyBuckets(sessions: UsageSession[], now: number, days: number): UsageDay[] {
  const keys: string[] = []
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(dayStart(now))
    d.setDate(d.getDate() - i)
    keys.push(dayKey(d.getTime()))
  }
  const map = new Map<string, UsageDay>()
  for (const k of keys) map.set(k, { date: k, tokens: 0, costUsd: null, costKnown: false, historyTokens: 0, localTokens: 0 })
  const add = (key: string, tokens: number, costUsd: number | null | undefined, source: 'history' | 'local'): void => {
    const day = map.get(key)
    if (!day) return
    day.tokens += tokens
    if (source === 'history') day.historyTokens += tokens
    else day.localTokens += tokens
    if (typeof costUsd === 'number' && Number.isFinite(costUsd)) {
      day.costUsd = (day.costUsd ?? 0) + costUsd
      day.costKnown = true
    }
  }
  for (const s of sessions) {
    if (s.daily && Object.keys(s.daily).length) {
      for (const [k, v] of Object.entries(s.daily)) add(k, v.tokens, v.costUsd, 'local')
      continue
    }
    const ts = s.updatedAt || s.createdAt
    if (ts) add(dayKey(ts), s.totalTokens || 0, s.costUsd, s.source === 'local' ? 'local' : 'history')
  }
  return keys.map((k) => map.get(k)!)
}

/** Heatmap di 8 settimane (56 giorni) che finisce oggi; il livello va da 0 a 4 in proporzione al massimo. */
export function buildHeatmap(days: UsageDay[], now: number, weeks = USO_HEATMAP_WEEKS): UsageHeatmap {
  const byDate = new Map(days.map((d) => [d.date, d.tokens]))
  const cells: HeatmapCell[] = []
  let max = 0
  const today = dayStart(now)
  const weekday = (new Date(today).getDay() + 6) % 7
  const start = today - (weekday + (weeks - 1) * 7) * 24 * 60 * 60 * 1000
  for (let w = 0; w < weeks; w += 1) {
    for (let dow = 0; dow < 7; dow += 1) {
      const ts = start + (w * 7 + dow) * 24 * 60 * 60 * 1000
      const future = ts > today
      const key = dayKey(ts)
      const tokens = future ? 0 : byDate.get(key) ?? 0
      if (tokens > max) max = tokens
      cells.push({ date: key, tokens, level: 0, week: w, weekday: dow, ...(future ? { future: true } : {}) })
    }
  }
  if (max > 0) {
    for (const cell of cells) {
      if (cell.tokens <= 0) continue
      const ratio = cell.tokens / max
      cell.level = ratio <= 0.25 ? 1 : ratio <= 0.5 ? 2 : ratio <= 0.75 ? 3 : 4
    }
  }
  return { cells, max, weeks }
}

/** Serie giornaliera delle 8 settimane per la heatmap (indipendente dalla fascia scelta). */
export function heatmapFromSessions(sessions: UsageSession[], now: number, weeks = USO_HEATMAP_WEEKS): UsageHeatmap {
  const days = dailyBuckets(sessions, now, weeks * 7)
  return buildHeatmap(days, now, weeks)
}

export type TrendGranularity = 'step' | 'turn'
export type TrendMode = 'total' | 'change'
export type TrendPoint = {
  index: number
  label: string
  timestamp: number | null
  total: number
  delta: number
  input: number
  cachedInput: number
  cacheWrite: number
  output: number
  reasoning: number
  excerpt: string
  steps: number[]
}

/**
 * Serie del Trend: per passo o per turno, in modalità Total (cumulativa) o Change (Delta).
 * Ogni punto porta l'estratto del passo/turno (già tagliato a 3000 caratteri) per il Browser/DNA.
 */
export function buildTrend(session: Pick<ParsedSession, 'steps' | 'requests'>, granularity: TrendGranularity, mode: TrendMode): TrendPoint[] {
  const points: TrendPoint[] = []
  if (granularity === 'turn') {
    const perTurn = new Map<number, { ts: number | null; usage: UsageTotals; excerpts: string[]; steps: number[] }>()
    for (const st of session.steps) {
      const t = st.turn || 1
      const cur = perTurn.get(t) ?? { ts: st.timestamp, usage: emptyUsage(), excerpts: [], steps: [] }
      cur.steps.push(st.index)
      if (st.timestamp && (!cur.ts || st.timestamp < cur.ts)) cur.ts = st.timestamp
      if (st.excerpt) cur.excerpts.push(st.excerpt)
      if (st.usage.total > 0) cur.usage = addUsage(cur.usage, st.usage)
      perTurn.set(t, cur)
    }
    const turns = [...perTurn.entries()].sort((a, b) => a[0] - b[0])
    let cum = 0
    for (const [turn, v] of turns) {
      cum += v.usage.total
      points.push({
        index: turn,
        label: `Turn ${turn}`,
        timestamp: v.ts,
        total: mode === 'total' ? cum : v.usage.total,
        delta: v.usage.total,
        input: v.usage.otherInput,
        cachedInput: v.usage.cachedInput,
        cacheWrite: v.usage.cacheWrite,
        output: v.usage.output,
        reasoning: v.usage.reasoning,
        excerpt: capText(v.excerpts.join('\n\n'), USO_MAX_EXCERPT),
        steps: v.steps
      })
    }
    return points
  }
  let cum = 0
  for (const st of session.steps) {
    const delta = st.usage.total
    cum += delta
    points.push({
      index: st.index,
      label: `Step ${st.index + 1}${st.toolName ? ` · ${st.toolName}` : ''}`,
      timestamp: st.timestamp,
      total: mode === 'total' ? cum : delta,
      delta,
      input: st.usage.otherInput,
      cachedInput: st.usage.cachedInput,
      cacheWrite: st.usage.cacheWrite,
      output: st.usage.output,
      reasoning: st.usage.reasoning,
      excerpt: st.excerpt,
      steps: [st.index]
    })
  }
  return points
}

function capText(t: string, max: number): string {
  if (t.length <= max) return t
  if (max <= 1) return t.slice(0, Math.max(0, max))
  return `${t.slice(0, max - 1).trimEnd()}…`
}

/** Composizione: snapshot esplicito se c'è, altrimenti distribuzione per caratteri degli ultimi passi (stimata). */
export function buildComposition(session: Pick<ParsedSession, 'steps' | 'totals' | 'contextTokens' | 'contextWindow' | 'contextSource'> & { explicitComposition?: { key: string; label?: string; tokens: number }[] | null }): UsageComposition {
  if (session.explicitComposition && session.explicitComposition.length) {
    const total = session.explicitComposition.reduce((n, p) => n + Math.max(0, p.tokens), 0)
    return {
      mode: 'snapshot',
      total,
      parts: session.explicitComposition.map((p) => ({ key: p.key, label: p.label || p.key, tokens: Math.max(0, p.tokens), pct: total > 0 ? (100 * Math.max(0, p.tokens)) / total : 0 })),
      note: 'Explicit snapshot recorded in the log.'
    }
  }
  const cats = new Map<string, number>()
  for (const st of session.steps.slice(-80)) {
    const key = st.kind === 'reasoning' ? 'reasoning' : st.kind === 'tool_call' || st.kind === 'tool_result' || st.kind === 'command' ? 'tools' : st.role
    cats.set(key, (cats.get(key) ?? 0) + (st.excerpt ? st.excerpt.length : 0))
  }
  const somma = [...cats.values()].reduce((a, b) => a + b, 0)
  if (somma <= 0) return { mode: 'unknown', parts: [], total: 0, note: 'No text or explicit snapshot recorded: composition is unknown.' }
  const scala = session.contextTokens && session.contextTokens > 0 ? session.contextTokens : session.totals.total
  const labels: Record<string, string> = { user: 'User', assistant: 'Assistant', reasoning: 'Reasoning', tools: 'Tools', system: 'System' }
  return {
    mode: 'estimate',
    total: scala || somma,
    parts: [...cats.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([key, chars]) => ({ key, label: labels[key] || key, tokens: scala > 0 ? Math.round((chars / somma) * scala) : chars, pct: (100 * chars) / somma })),
    note: 'Estimated from the character distribution of recorded excerpts; not an explicit snapshot.'
  }
}

/** Chiave temporanea di raggruppamento per una cartella trovata nei log Codex (non modifica i progetti di Orca). */
export function folderMatchKey(folder: string): string {
  return `folder:${String(folder || '').trim().toLowerCase()}`
}

export type FolderMatch = { folder: string; cwd?: string; key: string }

/** Applica i match di cartella solo alla lista Usage, come raggruppamento temporaneo; nessuna scrittura su Orca. */
export function applyFolderMatches(sessions: UsageSession[], matches: Record<string, FolderMatch>): UsageSession[] {
  return sessions.map((s) => {
    if (s.workspaceId || s.workspaceName) return s
    const m = matches[s.sessionId]
    if (!m || !m.folder) return s
    return { ...s, matchedFolder: m.folder, matchKey: m.key || folderMatchKey(m.folder) }
  })
}

export type UnlinkedGroup = { key: string; label: string; kind: 'agent' | 'folder'; sessions: UsageSession[] }

/** Le sessioni senza workspace sono raggruppate per agente, oppure per la cartella trovata (chiave temporanea). */
export function groupUnlinked(sessions: UsageSession[]): { linked: UsageSession[]; groups: UnlinkedGroup[] } {
  const linked: UsageSession[] = []
  const groups = new Map<string, UnlinkedGroup>()
  for (const s of sessions) {
    if (s.workspaceId || s.workspaceName) {
      linked.push(s)
      continue
    }
    const folder = s.matchedFolder?.trim()
    const key = folder ? s.matchKey || folderMatchKey(folder) : `agent:${(s.agent || 'unknown').toLowerCase()}`
    const g = groups.get(key) ?? { key, label: folder || s.agent || 'Unknown agent', kind: folder ? 'folder' : 'agent', sessions: [] }
    g.sessions.push(s)
    groups.set(key, g)
  }
  return { linked, groups: [...groups.values()].sort((a, b) => b.sessions.length - a.sessions.length || a.label.localeCompare(b.label)) }
}

export type UsageFilter = {
  range: UsageRange
  workspace: string
  agent: string
  day: string
  search: string
  sort: 'usage' | 'context' | 'recent'
}

/** Filtro e ordine della lista Usage; le sessioni fuori dalla fascia o dal giorno scelto non entrano. */
export function filterUsageSessions(sessions: UsageSession[], filter: Partial<UsageFilter>, now: number): UsageSession[] {
  const range = filter.range || '7d'
  const start = rangeStart(now, range)
  const end = dayStart(now) + 24 * 60 * 60 * 1000
  const needle = String(filter.search || '').trim().toLowerCase()
  const day = String(filter.day || '')
  const listed = sessions.filter((s) => {
    if (filter.workspace && filter.workspace !== '__all__' && (s.workspaceName || '__unlinked__') !== filter.workspace) return false
    if (filter.agent && filter.agent !== '__all__' && (s.agent || 'unknown').toLowerCase() !== filter.agent.toLowerCase()) return false
    if (day) {
      if (s.daily && Object.keys(s.daily).length) {
        if (!(day in s.daily)) return false
      } else {
        const ts = s.updatedAt || s.createdAt
        if (!ts || dayKey(ts) !== day) return false
      }
    } else {
      const ts = s.daily && Object.keys(s.daily).length ? Math.max(...Object.keys(s.daily).map((k) => new Date(`${k}T00:00:00`).getTime())) : s.updatedAt || s.createdAt
      if (!ts || ts < start || ts >= end) return false
    }
    if (needle) {
      const hay = `${s.title} ${s.agent} ${s.workspaceName} ${s.branch || ''} ${s.sessionId} ${s.matchedFolder || ''}`.toLowerCase()
      if (!hay.includes(needle)) return false
    }
    return true
  })
  const sort = filter.sort || 'usage'
  return [...listed].sort((a, b) => {
    if (sort === 'usage') return totalInRange(b, day) - totalInRange(a, day) || b.updatedAt - a.updatedAt
    if (sort === 'context') return (b.contextTokens ?? -1) - (a.contextTokens ?? -1) || b.updatedAt - a.updatedAt
    return b.updatedAt - a.updatedAt
  })
}

function totalInRange(s: UsageSession, day: string): number {
  if (day && s.daily) return s.daily[day]?.tokens ?? 0
  return s.totalTokens || 0
}

/** Le combinazioni di filtri disponibili (workspace, agenti) per i menu del pannello. */
export function filterOptions(sessions: UsageSession[]): { workspaces: string[]; agents: string[] } {
  const ws = new Set<string>()
  const ag = new Set<string>()
  for (const s of sessions) {
    if (s.workspaceName) ws.add(s.workspaceName)
    if (s.agent) ag.add(s.agent)
  }
  return { workspaces: [...ws].sort((a, b) => a.localeCompare(b)), agents: [...ag].sort((a, b) => a.localeCompare(b)) }
}

/** Token di oggi/7g/30g da una lista; usato dal riepilogo worker. */
export function totalsInRange(sessions: UsageSession[], now: number, range: UsageRange): { tokens: number; costUsd: number | null; costPartial: boolean } {
  const days = dailyBuckets(sessions, now, rangeDays(range))
  let tokens = 0
  let cost = 0
  let known = false
  let unknown = false
  for (const d of days) {
    tokens += d.tokens
    if (d.costUsd !== null) {
      cost += d.costUsd
      known = true
    } else if (d.tokens > 0) unknown = true
  }
  return { tokens, costUsd: known ? Math.round(cost * 1_000_000) / 1_000_000 : null, costPartial: known && unknown }
}
