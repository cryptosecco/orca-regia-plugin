// Lettura dei log locali di Codex e Claude (e di eventi DSH / Captain trace) per Usage.
// Il parser è puro e lavora su testo; l'accesso ai file passa da dipendenze iniettabili, così i test non
// leggono mai la cartella personale vera. Gli id di sessione accettati sono solo UUID e vengono verificati
// nel file prima di restituire qualsiasi dettaglio.
import {
  USO_HEADER_BYTES,
  USO_MAX_EVENTS,
  USO_MAX_EXCERPT,
  USO_MAX_LOCAL_READ_BYTES,
  addUsage,
  buildComposition,
  cacheHitRate,
  dayKey,
  emptyUsage,
  estimateCost,
  folderMatchKey,
  normalizeClaudeUsage,
  normalizeCodexUsage,
  normalizeGenericUsage,
  usageDaTotale,
  type FolderMatch,
  type ParsedSession,
  type UsageCommand,
  type UsageContextEvent,
  type UsageDelegation,
  type UsageFile,
  type UsageRates,
  type UsageRequest,
  type UsageStep,
  type UsageTool,
  type UsageTotals
} from './uso'
import { capExcerpt, maskSensitiveText } from './usoPrivacy'

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type LogFileDeps = {
  casa: string
  elenca: (cartella: string) => Promise<string[]>
  leggiByte: (percorso: string, massimo: number) => Promise<Uint8Array>
  leggiTesta?: (percorso: string, massimo: number) => Promise<Uint8Array>
  stato?: (percorso: string) => Promise<{ file: boolean; byte: number; modificato: number }>
}

export type LogParseOptions = {
  rates?: UsageRates
  maxEvents?: number
  fileName?: string
  sourceHint?: string
  now?: number
}

export type LogParseResult = {
  ok: boolean
  sessions: ParsedSession[]
  events: number
  errors: string[]
  limited: boolean
}

const DEC = new TextDecoder('utf-8')
const obj = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {})
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : [])
const str = (v: unknown): string => (typeof v === 'string' ? v : v === null || v === undefined ? '' : String(v))
const numAny = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    if (Number.isFinite(n)) return n
  }
  return null
}

/** Istante in ms da numero (secondi o millisecondi) o stringa ISO/data. */
export function parseTime(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v > 1e11 ? Math.round(v) : v > 1e9 ? Math.round(v * 1000) : Math.round(v * 1000)
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v)
    if (Number.isFinite(n) && v.trim() === String(n)) return parseTime(n)
    const t = Date.parse(v)
    if (!Number.isNaN(t)) return t
  }
  return null
}

function pickTime(...vals: unknown[]): number | null {
  for (const v of vals) {
    const t = parseTime(v)
    if (t !== null) return t
  }
  return null
}

const USAGE_KEYS = [
  'input_tokens',
  'inputTokens',
  'prompt_tokens',
  'promptTokens',
  'cached_input_tokens',
  'cachedInputTokens',
  'cache_read_input_tokens',
  'cacheReadInputTokens',
  'cache_creation_input_tokens',
  'cacheCreationInputTokens',
  'cache_write_input_tokens',
  'cacheWriteInputTokens',
  'output_tokens',
  'outputTokens',
  'completion_tokens',
  'completionTokens',
  'reasoning_output_tokens',
  'reasoningOutputTokens',
  'total_tokens',
  'totalTokens'
]

function isUsageObject(v: unknown): v is Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const r = v as Record<string, unknown>
  return USAGE_KEYS.some((k) => typeof r[k] === 'number' || (typeof r[k] === 'string' && r[k] !== ''))
}

function extractUsageObject(rec: Record<string, any>): Record<string, unknown> | null {
  const candidates: unknown[] = [
    rec.usage,
    rec.token_usage,
    rec.tokenUsage,
    rec.payload?.usage,
    rec.payload?.token_usage,
    rec.payload?.tokenUsage,
    rec.data?.usage,
    rec.data?.token_usage,
    rec.message?.usage,
    rec.response?.usage,
    rec.metrics?.usage,
    rec.info?.usage
  ]
  for (const c of candidates) if (isUsageObject(c)) return c
  return null
}

function textFromContent(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    const pezzi: string[] = []
    for (const part of content) {
      if (typeof part === 'string') pezzi.push(part)
      else if (part && typeof part === 'object') {
        const p = part as Record<string, any>
        const t = p.text ?? p.content ?? p.summary_text ?? p.input_text ?? p.output_text
        if (typeof t === 'string' && t.trim()) pezzi.push(t)
        else if (Array.isArray(t)) pezzi.push(textFromContent(t))
      }
    }
    return pezzi.join('\n').trim()
  }
  if (content && typeof content === 'object') {
    const c = content as Record<string, any>
    if (typeof c.text === 'string') return c.text
    if (typeof c.content === 'string') return c.content
  }
  return ''
}

function parseMaybeJson(v: unknown): any {
  if (typeof v !== 'string') return v
  const t = v.trim()
  if (!t) return {}
  try {
    return JSON.parse(t)
  } catch {
    return { raw: t }
  }
}

function stringifyOutput(v: unknown): string {
  if (typeof v === 'string') return v
  if (v === null || v === undefined) return ''
  try {
    return JSON.stringify(v)
  } catch {
    return String(v)
  }
}

function basename(path: string): string {
  const clean = String(path || '').replace(/[\\/]+$/, '')
  const parts = clean.split(/[\\/]/).filter(Boolean)
  return parts[parts.length - 1] || ''
}

function firstLine(text: string, max = 140): string {
  const t = String(text || '').trim().split(/\r?\n/, 1)[0]?.trim() || ''
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t
}

function extractPaths(args: Record<string, any>): string[] {
  const out: string[] = []
  const add = (v: unknown): void => {
    if (typeof v === 'string' && v.trim()) out.push(v.trim())
    else if (Array.isArray(v)) for (const x of v) add(x)
  }
  add(args.file_path)
  add(args.path)
  add(args.file)
  add(args.notebook_path)
  add(args.target_file)
  add(args.filename)
  if (Array.isArray(args.edits)) for (const e of args.edits) if (e && typeof e === 'object') add((e as Record<string, any>).file_path ?? (e as Record<string, any>).path)
  return [...new Set(out)]
}

function extractCommand(args: Record<string, any>): string {
  for (const k of ['command', 'cmd', 'shell_command', 'script']) {
    const v = args[k]
    if (typeof v === 'string' && v.trim()) return v.trim()
    if (Array.isArray(v) && v.length) return v.map((x) => String(x)).join(' ')
  }
  if (Array.isArray(args.argv) && args.argv.length) return args.argv.map((x) => String(x)).join(' ')
  return ''
}

function toolNameFromArgs(args: Record<string, any>): string {
  if (typeof args.name === 'string') return args.name
  if (typeof args.tool_name === 'string') return args.tool_name
  if (typeof args.tool === 'string') return args.tool
  if (args.function && typeof args.function === 'object' && typeof (args.function as Record<string, any>).name === 'string') return (args.function as Record<string, any>).name
  return ''
}

type Ctx = {
  sessionId: string
  agent: string
  title: string
  cwd: string
  branch: string
  model: string
  createdAt: number | null
  updatedAt: number | null
  messageCount: number
  running: boolean
  requests: UsageRequest[]
  steps: UsageStep[]
  tools: UsageTool[]
  toolMap: Map<string, UsageTool>
  commands: UsageCommand[]
  contextEvents: UsageContextEvent[]
  contextWindow: number | null
  contextTokens: number | null
  contextSource: 'explicit' | 'estimated' | 'unknown'
  explicitComposition: { key: string; label?: string; tokens: number }[] | null
  delegations: UsageDelegation[]
  warnings: string[]
  turn: number
  userTurns: number
  lastTotalTokens: number | null
  lastRequest: UsageTotals | null
  tokenCounts: number
  tokenUsageRecords: number
  seenMessageIds: Set<string>
  seenRequestKeys: Set<string>
  toolSeq: number
}

function newCtx(sessionId: string, agent = 'unknown'): Ctx {
  return {
    sessionId,
    agent,
    title: '',
    cwd: '',
    branch: '',
    model: '',
    createdAt: null,
    updatedAt: null,
    messageCount: 0,
    running: false,
    requests: [],
    steps: [],
    tools: [],
    toolMap: new Map(),
    commands: [],
    contextEvents: [],
    contextWindow: null,
    contextTokens: null,
    contextSource: 'unknown',
    explicitComposition: null,
    delegations: [],
    warnings: [],
    turn: 0,
    userTurns: 0,
    lastTotalTokens: null,
    lastRequest: null,
    tokenCounts: 0,
    tokenUsageRecords: 0,
    seenMessageIds: new Set(),
    seenRequestKeys: new Set(),
    toolSeq: 0
  }
}

function touch(ctx: Ctx, ts: number | null): void {
  if (ts === null) return
  if (ctx.createdAt === null || ts < ctx.createdAt) ctx.createdAt = ts
  if (ctx.updatedAt === null || ts > ctx.updatedAt) ctx.updatedAt = ts
}

function nextTurn(ctx: Ctx): number {
  ctx.userTurns += 1
  ctx.turn = ctx.userTurns
  return ctx.turn
}

function currentTurn(ctx: Ctx): number {
  if (ctx.turn <= 0) ctx.turn = 1
  return ctx.turn
}

function addStep(ctx: Ctx, partial: Omit<UsageStep, 'index' | 'turn' | 'model' | 'usage' | 'costUsd'> & { turn?: number; model?: string; usage?: UsageTotals; costUsd?: number | null }): UsageStep {
  const step: UsageStep = {
    index: ctx.steps.length,
    turn: partial.turn ?? currentTurn(ctx),
    timestamp: partial.timestamp ?? null,
    model: partial.model || ctx.model,
    role: partial.role,
    kind: partial.kind,
    title: partial.title,
    excerpt: capExcerpt(partial.excerpt || '', USO_MAX_EXCERPT),
    usage: partial.usage ?? emptyUsage(),
    costUsd: partial.costUsd ?? null,
    ...(partial.toolName ? { toolName: partial.toolName } : {}),
    ...(partial.toolCallId ? { toolCallId: partial.toolCallId } : {}),
    ...(partial.files ? { files: partial.files } : {}),
    ...(partial.command ? { command: partial.command } : {}),
    ...(partial.contextWindow !== undefined ? { contextWindow: partial.contextWindow } : {}),
    ...(partial.contextTokens !== undefined ? { contextTokens: partial.contextTokens } : {}),
    ...(partial.snapshot !== undefined ? { snapshot: partial.snapshot } : {})
  }
  ctx.steps.push(step)
  return step
}

/** Mette l'uso di una richiesta sul passo più recente che non ne ha ancora, o ne crea uno. */
function placeUsage(ctx: Ctx, req: UsageRequest | null, ts: number | null, model = ''): void {
  if (!req || req.usage.total <= 0) return
  const last = [...ctx.steps].reverse().find((s) => s.role !== 'system' && s.kind !== 'context' && s.usage.total === 0)
  if (last) {
    last.usage = req.usage
    last.costUsd = req.costUsd
    last.usageSource = req.source
    return
  }
  const created = addStep(ctx, { timestamp: ts ?? req.timestamp, role: 'assistant', kind: 'event', title: 'Usage', excerpt: '', model: model || req.model, usage: req.usage, costUsd: req.costUsd })
  created.usageSource = req.source
}

function addRequest(ctx: Ctx, usage: UsageTotals, ts: number | null, model: string, source: string, rates: UsageRates): UsageRequest | null {
  if (!usage.total && !usage.inputKnown && !usage.outputKnown) return null
  const key = `${ts ?? ''}|${usage.total}|${usage.otherInput}|${usage.cachedInput}|${usage.output}|${source === 'codex:token_count' ? 'tc' : ''}`
  if (ctx.seenRequestKeys.has(key) && source !== 'codex:token_count') return null
  ctx.seenRequestKeys.add(key)
  const request: UsageRequest = {
    index: ctx.requests.length,
    timestamp: ts,
    model: model || ctx.model || '',
    usage,
    costUsd: estimateCost(usage, rates),
    turn: currentTurn(ctx),
    source
  }
  ctx.requests.push(request)
  ctx.lastRequest = usage
  touch(ctx, ts)
  return request
}

function noteContext(ctx: Ctx, opts: { window?: unknown; tokens?: unknown; explicit?: boolean }): void {
  const w = numAny(opts.window)
  if (w !== null && w > 0) ctx.contextWindow = Math.round(w)
  const t = numAny(opts.tokens)
  if (t !== null && t >= 0) {
    ctx.contextTokens = Math.round(t)
    ctx.contextSource = 'explicit'
  } else if (opts.explicit) {
    ctx.contextSource = 'explicit'
  }
}

function addContextEvent(ctx: Ctx, ts: number | null, kind: string, label: string, detail: string, tokens: number | null = null): void {
  ctx.contextEvents.push({ timestamp: ts, kind, label, detail: capExcerpt(detail, USO_MAX_EXCERPT), tokens })
  addStep(ctx, {
    timestamp: ts,
    role: 'system',
    kind: 'context',
    title: label,
    excerpt: detail,
    usage: emptyUsage(),
    contextWindow: ctx.contextWindow,
    contextTokens: ctx.contextTokens,
    snapshot: true
  })
}

function addTool(ctx: Ctx, input: { id?: string; name: string; timestamp: number | null; args?: Record<string, any>; inputExcerpt?: string; stepIndex?: number }): UsageTool {
  const args = input.args && typeof input.args === 'object' ? input.args : {}
  const name = input.name || 'tool'
  const id = input.id || `tool_${++ctx.toolSeq}`
  const files = extractPaths(args)
  const file = files[0]
  const command = extractCommand(args)
  const tool: UsageTool = {
    id,
    name,
    timestamp: input.timestamp,
    durationMs: null,
    status: 'unknown',
    ...(command ? { command } : {}),
    ...(file ? { file } : {}),
    inputExcerpt: capExcerpt(input.inputExcerpt ?? (Object.keys(args).length ? JSON.stringify(args) : ''), USO_MAX_EXCERPT),
    outputExcerpt: '',
    ...(input.stepIndex !== undefined ? { stepIndex: input.stepIndex } : {})
  }
  ctx.tools.push(tool)
  ctx.toolMap.set(id, tool)
  if (command) {
    ctx.commands.push({ command, timestamp: input.timestamp, durationMs: null, exitCode: null, outputExcerpt: '' })
  }
  return tool
}

function completeTool(ctx: Ctx, id: string, ts: number | null, output: unknown): UsageTool | null {
  const tool = ctx.toolMap.get(id)
  if (!tool) return null
  tool.endTimestamp = ts
  if (tool.timestamp !== null && ts !== null && ts >= tool.timestamp) tool.durationMs = ts - tool.timestamp
  tool.outputExcerpt = capExcerpt(stringifyOutput(output), USO_MAX_EXCERPT)
  const out = tool.outputExcerpt
  tool.status = /(^|\n)(error|failed|exception)|\bexit code [1-9]\b/i.test(out) ? 'error' : 'ok'
  const cmd = tool.command ? ctx.commands.find((c) => c.command === tool.command && c.timestamp === tool.timestamp) : undefined
  if (cmd) {
    cmd.durationMs = tool.durationMs
    cmd.outputExcerpt = tool.outputExcerpt
    const m = /exit code[:\s]+(-?\d+)/i.exec(out)
    if (m) cmd.exitCode = Number(m[1])
  }
  return tool
}

function maybeDelegation(ctx: Ctx, rec: Record<string, any>, ts: number | null, text: string): void {
  const kind = `${str(rec.type)} ${str(rec.event)} ${str(rec.kind)} ${str(rec.name)}`.toLowerCase()
  if (!/sub.?agent|delegat|spawn|child_session|task_started/.test(kind)) {
    if (!text || !/sub-?agent|delegat/i.test(text)) return
  }
  const payload = obj(rec.payload ?? rec.data)
  const id = str(rec.id ?? rec.delegation_id ?? payload.delegation_id ?? payload.id) || `delegation_${ctx.delegations.length + 1}`
  const child = str(rec.child_session_id ?? rec.childSessionId ?? payload.child_session_id ?? payload.session_id ?? payload.sessionId)
  const parent = str(rec.parent_session_id ?? rec.parentSessionId ?? payload.parent_session_id ?? payload.parentSessionId ?? ctx.sessionId)
  const agent = str(rec.agent ?? rec.model ?? payload.agent ?? payload.model)
  const name = str(rec.name ?? rec.description ?? payload.name ?? payload.description ?? payload.task_title ?? payload.title)
  const status = str(rec.status ?? rec.state ?? payload.status ?? payload.state)
  ctx.delegations.push({
    id,
    parentSessionId: parent || ctx.sessionId,
    childSessionId: child || null,
    agent,
    name: name || 'delegated task',
    timestamp: ts,
    status,
    excerpt: capExcerpt(text || name || '', USO_MAX_EXCERPT)
  })
}

function handleCodexResponseItem(ctx: Ctx, rec: Record<string, any>, payload: Record<string, any>, ts: number | null, rates: UsageRates): void {
  const type = str(payload.type || rec.payload_type || rec.kind)
  if (type === 'message' || payload.role || typeof payload.content === 'string') {
    const role = str(payload.role || payload.author || 'assistant').toLowerCase() === 'user' ? 'user' : 'assistant'
    const text = textFromContent(payload.content ?? payload.text ?? payload.message)
    if (!text) return
    if (role === 'user') nextTurn(ctx)
    else currentTurn(ctx)
    if (!ctx.title && role === 'user') ctx.title = firstLine(text, 120)
    ctx.messageCount += 1
    addStep(ctx, { timestamp: ts, role, kind: 'message', title: firstLine(text, 120), excerpt: text, usage: emptyUsage() })
    return
  }
  if (type === 'reasoning') {
    const text = [textFromContent(payload.summary), textFromContent(payload.content), str(payload.text)].filter(Boolean).join('\n\n')
    if (text) addStep(ctx, { timestamp: ts, role: 'assistant', kind: 'reasoning', title: 'Reasoning', excerpt: text, usage: emptyUsage() })
    return
  }
  if (type === 'function_call' || type === 'custom_tool_call' || type === 'web_search_call' || type === 'local_shell_call') {
    const args = parseMaybeJson(payload.arguments ?? payload.input ?? payload.action)
    const toolObj = obj(args)
    const name = str(payload.name || payload.action?.type || (type === 'local_shell_call' ? 'shell' : type === 'web_search_call' ? 'web_search' : 'tool'))
    const callId = str(payload.call_id ?? payload.id ?? payload.callId)
    const call = addTool(ctx, { id: callId, name, timestamp: ts, args: toolObj, inputExcerpt: JSON.stringify(toolObj).slice(0, USO_MAX_EXCERPT) })
    const step = addStep(ctx, {
      timestamp: ts,
      role: 'assistant',
      kind: 'tool_call',
      title: `Tool call · ${name}`,
      excerpt: `${name} ${JSON.stringify(toolObj)}`,
      usage: emptyUsage(),
      toolName: name,
      toolCallId: call.id,
      files: extractPaths(toolObj),
      ...(extractCommand(toolObj) ? { command: extractCommand(toolObj) } : {})
    })
    call.stepIndex = step.index
    if (['task', 'agent', 'subagent', 'delegate'].includes(name.toLowerCase())) {
      const desc = str(toolObj.description ?? toolObj.prompt ?? toolObj.subagent_type ?? '')
      maybeDelegation(ctx, { name, type: 'subagent', payload: { ...toolObj, description: desc } }, ts, desc)
    }
    return
  }
  if (type === 'function_call_output' || type === 'custom_tool_call_output' || type === 'tool_result') {
    const callId = str(payload.call_id ?? payload.tool_use_id ?? payload.id)
    const output = payload.output ?? payload.content ?? payload.result
    const tool = completeTool(ctx, callId, ts, output)
    addStep(ctx, { timestamp: ts, role: 'tool', kind: 'tool_result', title: `Tool result${tool ? ` · ${tool.name}` : ''}`, excerpt: stringifyOutput(output), usage: emptyUsage(), ...(tool ? { toolName: tool.name, toolCallId: tool.id } : {}) })
    return
  }
  if (type === 'token_count' || type === 'token_usage_record') {
    handleCodexTokenUsage(ctx, rec, payload, ts, rates, type)
  }
}

function handleCodexTokenUsage(ctx: Ctx, rec: Record<string, any>, payload: Record<string, any>, ts: number | null, rates: UsageRates, type: string): void {
  const model = str(payload.model ?? rec.model ?? ctx.model)
  const info = obj(payload.info ?? rec.info ?? payload)
  const totalRaw = obj(info.total_token_usage ?? payload.total_token_usage ?? rec.total_token_usage)
  const lastRaw = obj(info.last_token_usage ?? payload.last_token_usage ?? rec.last_token_usage)
  const window = numAny(info.model_context_window ?? payload.model_context_window ?? rec.model_context_window)
  const explicitTokens = numAny(payload.context_tokens ?? payload.contextTokens ?? rec.context_tokens ?? info.context_tokens)
  if (window !== null && window > 0) ctx.contextWindow = Math.round(window)
  if (explicitTokens !== null) noteContext(ctx, { window, tokens: explicitTokens, explicit: true })
  const usageRaw = isUsageObject(payload.usage) ? payload.usage : isUsageObject(rec.usage) ? rec.usage : isUsageObject(lastRaw) ? lastRaw : null
  if (usageRaw) {
    const usage = normalizeCodexUsage(usageRaw)
    ctx.tokenUsageRecords += 1
    if (isUsageObject(totalRaw)) ctx.lastTotalTokens = normalizeCodexUsage(totalRaw).total
    placeUsage(ctx, addRequest(ctx, usage, ts, model, `codex:${type}`, rates), ts, model)
    return
  }
  // `token_count`: last_token_usage è il delta della richiesta; total_token_usage è cumulativo.
  if (isUsageObject(lastRaw)) {
    ctx.tokenCounts += 1
    const usage = normalizeCodexUsage(lastRaw)
    placeUsage(ctx, addRequest(ctx, usage, ts, model, 'codex:token_count', rates), ts, model)
  } else if (isUsageObject(totalRaw)) {
    const tot = normalizeCodexUsage(totalRaw)
    let delta = tot
    if (ctx.lastTotalTokens !== null && tot.total >= ctx.lastTotalTokens) {
      const d = Math.max(0, tot.total - ctx.lastTotalTokens)
      delta = { ...tot, total: d }
    }
    ctx.lastTotalTokens = tot.total
    ctx.tokenCounts += 1
    placeUsage(ctx, addRequest(ctx, delta, ts, model, 'codex:token_count', rates), ts, model)
  }
  if (isUsageObject(totalRaw)) {
    const tot = normalizeCodexUsage(totalRaw)
    ctx.lastTotalTokens = tot.total
  }
}

function handleCodexEvent(ctx: Ctx, rec: Record<string, any>, payload: Record<string, any>, ts: number | null, rates: UsageRates): void {
  const type = str(payload.type ?? rec.event_type ?? rec.kind ?? rec.type)
  if (type === 'token_count') {
    handleCodexTokenUsage(ctx, rec, payload, ts, rates, 'token_count')
    return
  }
  if (type === 'token_usage_record') {
    handleCodexTokenUsage(ctx, rec, payload, ts, rates, 'token_usage_record')
    return
  }
  if (type === 'task_started' || type === 'turn_started') {
    ctx.running = true
    maybeDelegation(ctx, rec, ts, str(payload.prompt ?? payload.message ?? payload.text))
    addStep(ctx, { timestamp: ts, role: 'system', kind: 'event', title: type, excerpt: str(payload.message ?? payload.prompt ?? payload.text) || type, usage: emptyUsage() })
    return
  }
  if (type === 'task_complete' || type === 'turn_complete') {
    ctx.running = false
    const text = str(payload.last_agent_message ?? payload.message ?? payload.text)
    addStep(ctx, { timestamp: ts, role: 'system', kind: 'event', title: type, excerpt: text || type, usage: emptyUsage() })
    if (text && !ctx.title) ctx.title = firstLine(text, 120)
    return
  }
  if (/context_compact|compact|context_snapshot|context_compacted|compaction/i.test(type)) {
    const detail = textFromContent(payload.summary ?? payload.content ?? payload.message ?? payload.text ?? payload.detail)
    noteContext(ctx, { window: payload.model_context_window ?? payload.context_window, tokens: payload.context_tokens ?? payload.contextTokens, explicit: true })
    if (Array.isArray(payload.composition)) {
      ctx.explicitComposition = payload.composition.map((p: any) => ({ key: str(p.key ?? p.name ?? 'other'), label: str(p.label ?? p.name), tokens: numAny(p.tokens ?? p.value) ?? 0 })).filter((p: any) => p.tokens > 0)
    }
    addContextEvent(ctx, ts, type, type.replace(/_/g, ' '), detail || type, ctx.contextTokens)
    return
  }
  if (type === 'agent_message' || type === 'user_message') {
    const text = textFromContent(payload.message ?? payload.text ?? payload.content)
    if (!text) return
    const role = type === 'user_message' ? 'user' : 'assistant'
    if (role === 'user') nextTurn(ctx)
    if (!ctx.title && role === 'user') ctx.title = firstLine(text, 120)
    ctx.messageCount += 1
    addStep(ctx, { timestamp: ts, role, kind: 'message', title: firstLine(text, 120), excerpt: text, usage: emptyUsage() })
    return
  }
  if (rec.usage || payload.usage) {
    const raw = extractUsageObject({ ...rec, ...payload })
    if (raw) {
      const model = str(payload.model ?? rec.model)
      placeUsage(ctx, addRequest(ctx, normalizeCodexUsage(raw), ts, model, 'codex:event', rates), ts, model)
    }
  }
}

function handleCodex(ctx: Ctx, rec: Record<string, any>, ts: number | null, rates: UsageRates): void {
  const type = str(rec.type)
  const payload = obj(rec.payload ?? rec.data)
  if (type === 'session_meta' || str(payload.type) === 'session_meta') {
    const p = Object.keys(payload).length ? payload : rec
    if (str(p.id) && !ctx.sessionId) ctx.sessionId = str(p.id)
    if (str(p.cwd)) ctx.cwd = str(p.cwd)
    if (str(p.git?.branch)) ctx.branch = str(p.git.branch)
    else if (str(p.git_branch ?? p.branch)) ctx.branch = str(p.git_branch ?? p.branch)
    const t = pickTime(p.timestamp, rec.timestamp, rec.time)
    if (t !== null) touch(ctx, t)
    return
  }
  if (type === 'turn_context' || str(payload.type) === 'turn_context') {
    if (str(payload.model ?? rec.model)) ctx.model = str(payload.model ?? rec.model)
    if (str(payload.cwd ?? rec.cwd)) ctx.cwd = str(payload.cwd ?? rec.cwd)
    return
  }
  if (type === 'token_usage_record' || str(payload.type) === 'token_usage_record') {
    const raw = isUsageObject(payload.usage) ? payload.usage : extractUsageObject(rec)
    const model = str(payload.model ?? rec.model ?? ctx.model)
    if (raw) {
      ctx.tokenUsageRecords += 1
      placeUsage(ctx, addRequest(ctx, normalizeCodexUsage(raw), ts, model, 'codex:token_usage_record', rates), ts, model)
    }
    noteContext(ctx, { window: payload.model_context_window ?? payload.context_window ?? rec.model_context_window, tokens: payload.context_tokens ?? payload.contextTokens })
    return
  }
  if (type === 'response_item' || str(payload.type) === 'response_item' || (payload.type && ['message', 'reasoning', 'function_call', 'function_call_output', 'custom_tool_call', 'custom_tool_call_output', 'web_search_call', 'local_shell_call', 'tool_result'].includes(str(payload.type)))) {
    handleCodexResponseItem(ctx, rec, payload, ts, rates)
    return
  }
  if (type === 'event_msg' || str(payload.type) === 'event_msg' || (payload.type && ['token_count', 'task_started', 'task_complete', 'agent_message', 'user_message', 'turn_started', 'turn_complete'].includes(str(payload.type)))) {
    handleCodexEvent(ctx, rec, payload, ts, rates)
    return
  }
  if (payload.type && type !== 'response_item' && type !== 'event_msg') {
    handleCodexResponseItem(ctx, rec, payload, ts, rates)
    return
  }
  const raw = extractUsageObject(rec)
  if (raw) {
    ctx.tokenUsageRecords += 1
    addRequest(ctx, normalizeCodexUsage(raw), ts, str(rec.model ?? ctx.model), 'codex', rates)
  }
}

function handleClaude(ctx: Ctx, rec: Record<string, any>, ts: number | null, rates: UsageRates): void {
  const type = str(rec.type).toLowerCase()
  const message = obj(rec.message)
  if (str(rec.cwd)) ctx.cwd = str(rec.cwd)
  if (str(rec.gitBranch)) ctx.branch = str(rec.gitBranch)
  if (str(message.model)) ctx.model = str(message.model)
  if (type === 'summary') {
    const text = str(rec.summary)
    if (text) addContextEvent(ctx, ts, 'summary', 'Session summary', text, null)
    return
  }
  if (type !== 'assistant' && type !== 'user' && type !== 'system') {
    const raw = extractUsageObject(rec)
    if (raw) addRequest(ctx, normalizeClaudeUsage(raw), ts, str(message.model ?? rec.model ?? ctx.model), 'claude', rates)
    return
  }
  if (type === 'system') {
    const text = textFromContent(rec.content ?? message.content)
    if (text) addStep(ctx, { timestamp: ts, role: 'system', kind: 'event', title: firstLine(text, 80) || 'System', excerpt: text, usage: emptyUsage() })
    return
  }
  if (type === 'assistant') {
    const model = str(message.model ?? rec.model ?? ctx.model)
    if (model) ctx.model = model
    const msgId = str(message.id ?? rec.messageId ?? rec.uuid ?? rec.requestId)
    const raw = extractUsageObject(rec) ?? (isUsageObject(message.usage) ? message.usage : null)
    let usage = emptyUsage()
    let cost: number | null = null
    if (raw && (!msgId || !ctx.seenMessageIds.has(`assistant:${msgId}`))) {
      if (msgId) ctx.seenMessageIds.add(`assistant:${msgId}`)
      usage = normalizeClaudeUsage(raw)
      const req = addRequest(ctx, usage, ts, model, 'claude', rates)
      cost = req?.costUsd ?? null
    }
    const content = message.content ?? rec.content
    const blocks = Array.isArray(content) ? content : [{ type: 'text', text: typeof content === 'string' ? content : textFromContent(content) }]
    let usedUsage = false
    const takeUsage = (): { usage: UsageTotals; costUsd: number | null } => {
      if (usedUsage) return { usage: emptyUsage(), costUsd: null }
      usedUsage = true
      return { usage, costUsd: cost }
    }
    const texts: string[] = []
    const thinkings: string[] = []
    let addedAny = false
    for (const b of blocks) {
      if (!b || typeof b !== 'object') continue
      const block = b as Record<string, any>
      const bt = str(block.type).toLowerCase()
      if (bt === 'text') {
        const t = str(block.text)
        if (t) texts.push(t)
      } else if (bt === 'thinking') {
        const t = str(block.thinking ?? block.text)
        if (t) thinkings.push(t)
      } else if (bt === 'tool_use') {
        const name = str(block.name) || 'tool'
        const input = obj(block.input)
        const id = str(block.id) || `tool_${++ctx.toolSeq}`
        const files = extractPaths(input)
        const command = extractCommand(input)
        const tool = addTool(ctx, { id, name, timestamp: ts, args: input, inputExcerpt: JSON.stringify(input).slice(0, USO_MAX_EXCERPT) })
        const u = takeUsage()
        const step = addStep(ctx, {
          timestamp: ts,
          role: 'assistant',
          kind: 'tool_call',
          title: `Tool call · ${name}`,
          excerpt: `${name} ${JSON.stringify(input)}`,
          usage: u.usage,
          costUsd: u.costUsd,
          toolName: name,
          toolCallId: tool.id,
          files,
          ...(command ? { command } : {})
        })
        tool.stepIndex = step.index
        addedAny = true
        if (['task', 'agent', 'subagent'].includes(name.toLowerCase())) {
          const desc = str(input.description ?? input.prompt ?? input.subagent_type ?? '')
          maybeDelegation(ctx, { name, type: 'subagent', payload: { ...input, description: desc } }, ts, desc)
        }
      }
    }
    if (texts.length) {
      const text = texts.join('\n\n')
      const u = takeUsage()
      ctx.messageCount += 1
      addStep(ctx, { timestamp: ts, role: 'assistant', kind: 'message', title: firstLine(text, 120), excerpt: text, usage: u.usage, costUsd: u.costUsd })
      addedAny = true
    }
    if (thinkings.length) {
      const text = thinkings.join('\n\n')
      const u = takeUsage()
      addStep(ctx, { timestamp: ts, role: 'assistant', kind: 'reasoning', title: 'Reasoning', excerpt: text, usage: u.usage, costUsd: u.costUsd })
      addedAny = true
    }
    if (!addedAny) {
      const u = takeUsage()
      addStep(ctx, { timestamp: ts, role: 'assistant', kind: 'event', title: 'Assistant turn', excerpt: textFromContent(content), usage: u.usage, costUsd: u.costUsd })
    }
    return
  }
  // user
  const content = message.content ?? rec.content
  const blocks = Array.isArray(content) ? content : [{ type: 'text', text: typeof content === 'string' ? content : textFromContent(content) }]
  let userText = ''
  let hasToolResult = false
  for (const b of blocks) {
    if (!b || typeof b !== 'object') continue
    const block = b as Record<string, any>
    if (str(block.type).toLowerCase() === 'tool_result') {
      hasToolResult = true
      const id = str(block.tool_use_id ?? block.toolUseId)
      const output = block.content ?? block.output ?? block.result
      const tool = completeTool(ctx, id, ts, output)
      addStep(ctx, { timestamp: ts, role: 'tool', kind: 'tool_result', title: `Tool result${tool ? ` · ${tool.name}` : ''}`, excerpt: stringifyOutput(output), usage: emptyUsage(), ...(tool ? { toolName: tool.name, toolCallId: tool.id } : {}) })
    } else if (str(block.type).toLowerCase() === 'text') {
      const t = str(block.text)
      if (t) userText += (userText ? '\n\n' : '') + t
    }
  }
  if (!Array.isArray(content) && typeof content === 'string' && content) userText = content
  if (userText) {
    nextTurn(ctx)
    if (!ctx.title) ctx.title = firstLine(userText, 120)
    ctx.messageCount += 1
    addStep(ctx, { timestamp: ts, role: 'user', kind: 'message', title: firstLine(userText, 120), excerpt: userText, usage: emptyUsage() })
  } else if (hasToolResult) {
    currentTurn(ctx)
  }
}

function detectGenericAgent(rec: Record<string, any>): string {
  const t = `${str(rec.agent)} ${str(rec.source)} ${str(rec.type)} ${str(rec.event)} ${str(rec.kind)}`.toLowerCase()
  if (/captain/.test(t)) return 'captain'
  if (/dsh/.test(t)) return 'dsh'
  if (/codex/.test(t)) return 'codex'
  if (/claude|anthropic/.test(t)) return 'claude'
  return 'unknown'
}

function handleGeneric(ctx: Ctx, rec: Record<string, any>, ts: number | null, rates: UsageRates): void {
  const payload = obj(rec.payload ?? rec.data ?? rec.attributes ?? rec)
  const type = `${str(rec.type)} ${str(rec.event)} ${str(rec.kind)} ${str(payload.type)} ${str(payload.event)}`.trim().toLowerCase()
  const stepsBefore = ctx.steps.length
  if (str(rec.cwd ?? payload.cwd ?? rec.workspace ?? payload.workspace)) ctx.cwd = str(rec.cwd ?? payload.cwd ?? rec.workspace ?? payload.workspace)
  if (str(rec.branch ?? payload.branch ?? rec.git_branch ?? payload.git_branch)) ctx.branch = str(rec.branch ?? payload.branch ?? rec.git_branch ?? payload.git_branch)
  if (str(rec.model ?? payload.model ?? rec.message?.model)) ctx.model = str(rec.model ?? payload.model ?? rec.message?.model)
  const raw = extractUsageObject(rec)
  let req: UsageRequest | null = null
  if (raw) {
    const usage = normalizeGenericUsage(raw)
    req = addRequest(ctx, usage, ts, ctx.model, `generic:${ctx.agent}`, rates)
  }
  const contextWindow = numAny(rec.context_window ?? payload.context_window ?? rec.model_context_window ?? payload.model_context_window ?? rec.contextWindow)
  const contextTokens = numAny(rec.context_tokens ?? payload.context_tokens ?? rec.contextTokens ?? payload.contextTokens)
  if (contextWindow !== null || contextTokens !== null) {
    noteContext(ctx, { window: contextWindow, tokens: contextTokens, explicit: contextTokens !== null })
  }
  if (Array.isArray(rec.composition ?? payload.composition)) {
    const list = arr(rec.composition ?? payload.composition)
    ctx.explicitComposition = list.map((p: any) => ({ key: str(p.key ?? p.name ?? 'other'), label: str(p.label ?? p.name), tokens: numAny(p.tokens ?? p.value) ?? 0 })).filter((p: any) => p.tokens > 0)
  }
  const text = textFromContent(rec.text ?? rec.content ?? rec.prompt ?? rec.message ?? rec.excerpt ?? rec.delta ?? payload.text ?? payload.content ?? payload.message ?? payload.prompt ?? payload.output)
  if (/compact|summary|context/.test(type) && text) {
    addContextEvent(ctx, ts, str(rec.type ?? rec.event ?? 'context') || 'context', 'Context event', text, contextTokens)
  }
  const toolName = str(rec.tool_name ?? rec.toolName ?? rec.tool ?? payload.tool_name ?? payload.toolName ?? payload.name ?? rec.function?.name ?? (type.includes('tool') ? rec.name : ''))
  const toolCallId = str(rec.call_id ?? rec.callId ?? rec.tool_use_id ?? rec.toolUseId ?? rec.id ?? payload.call_id ?? payload.id)
  if (toolName && /call|use|start|invoke|request/.test(type) && !/result|output/.test(type)) {
    const args = obj(parseMaybeJson(rec.input ?? rec.arguments ?? rec.args ?? payload.input ?? payload.arguments ?? payload.args))
    const tool = addTool(ctx, { id: toolCallId, name: toolName, timestamp: ts, args, inputExcerpt: JSON.stringify(args).slice(0, USO_MAX_EXCERPT) })
    const step = addStep(ctx, {
      timestamp: ts,
      role: 'assistant',
      kind: 'tool_call',
      title: `Tool call · ${toolName}`,
      excerpt: `${toolName} ${JSON.stringify(args)}`,
      usage: emptyUsage(),
      toolName,
      toolCallId: tool.id,
      files: extractPaths(args),
      ...(extractCommand(args) ? { command: extractCommand(args) } : {})
    })
    tool.stepIndex = step.index
  } else if (toolCallId && /result|output|end|complete/.test(type)) {
    const output = rec.output ?? rec.result ?? rec.content ?? payload.output ?? payload.result ?? payload.content ?? text
    const tool = completeTool(ctx, toolCallId, ts, output)
    addStep(ctx, { timestamp: ts, role: 'tool', kind: 'tool_result', title: 'Tool result', excerpt: stringifyOutput(output), usage: emptyUsage(), ...(tool ? { toolName: tool.name, toolCallId: tool.id } : {}) })
  } else if (text) {
    const roleRaw = str(rec.role ?? payload.role ?? rec.actor ?? payload.actor ?? '').toLowerCase()
    const role = /user|human|prompt/.test(roleRaw + ' ' + type) ? 'user' : /tool/.test(roleRaw + ' ' + type) ? 'tool' : 'assistant'
    if (role === 'user') {
      nextTurn(ctx)
      if (!ctx.title) ctx.title = firstLine(text, 120)
    }
    if (role === 'user' || role === 'assistant') ctx.messageCount += 1
    addStep(ctx, { timestamp: ts, role, kind: /reason/.test(type) ? 'reasoning' : 'message', title: firstLine(text, 120), excerpt: text, usage: emptyUsage() })
  }
  if (req) {
    const created = ctx.steps.slice(stepsBefore).find((s) => s.usage.total === 0)
    if (created) {
      created.usage = req.usage
      created.costUsd = req.costUsd
    } else placeUsage(ctx, req, ts, ctx.model)
  }
  maybeDelegation(ctx, rec, ts, text)
}

function processRecord(ctx: Ctx, rec: unknown, ts: number | null, rates: UsageRates, sourceHint?: string): void {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return
  const r = rec as Record<string, any>
  const type = str(r.type)
  const payload = obj(r.payload ?? r.data)
  const hint = str(sourceHint).toLowerCase()
  const claudeish = hint === 'claude' || type === 'assistant' || type === 'user' || type === 'summary' || (type === 'progress' && r.message)
  const codexish =
    hint === 'codex' ||
    ['session_meta', 'turn_context', 'response_item', 'event_msg', 'token_usage_record'].includes(type) ||
    ['token_count', 'task_started', 'task_complete', 'function_call', 'function_call_output'].includes(str(payload.type))
  if (codexish && !claudeish) {
    if (ctx.agent === 'unknown') ctx.agent = 'codex'
    return handleCodex(ctx, r, ts, rates)
  }
  if (claudeish && !codexish) {
    if (ctx.agent === 'unknown') ctx.agent = 'claude'
    return handleClaude(ctx, r, ts, rates)
  }
  if (hint === 'dsh' || hint === 'captain') {
    ctx.agent = hint
    return handleGeneric(ctx, r, ts, rates)
  }
  if (r.message && (type === 'assistant' || type === 'user' || type === 'system' || type === 'summary')) {
    if (ctx.agent === 'unknown') ctx.agent = 'claude'
    return handleClaude(ctx, r, ts, rates)
  }
  if (['session_meta', 'turn_context', 'response_item', 'event_msg', 'token_usage_record'].includes(type)) {
    if (ctx.agent === 'unknown') ctx.agent = 'codex'
    return handleCodex(ctx, r, ts, rates)
  }
  const genericAgent = detectGenericAgent(r)
  if (ctx.agent === 'unknown' && genericAgent !== 'unknown') ctx.agent = genericAgent
  handleGeneric(ctx, r, ts, rates)
}

function sessionIdOfRecord(r: Record<string, any>, fallback = ''): string {
  const payload = obj(r.payload ?? r.data)
  const direct =
    r.sessionId ??
    r.session_id ??
    r.conversation_id ??
    r.conversationId ??
    r.thread_id ??
    r.threadId ??
    r.trace_id ??
    r.traceId ??
    r.run_id ??
    r.runId ??
    payload.session_id ??
    payload.sessionId ??
    payload.conversation_id ??
    payload.thread_id ??
    payload.trace_id ??
    (r.type === 'session_meta' ? payload.id : undefined) ??
    (payload.type === 'session_meta' ? payload.id : undefined) ??
    (r.type === 'session_meta' ? r.id : undefined)
  const s = str(direct).trim()
  if (s && s !== 'root') return s
  return fallback
}

function uuidInFileName(name: string): string {
  const m = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(name)
  return m ? m[1] : ''
}

export type RecordSet = { records: unknown[]; events: number; errors: string[]; limited: boolean }

/** Legge un file JSON (array od oggetto) o JSONL; non lancia: gli errori finiscono in `errors`. */
export function readLogRecords(text: string, maxEvents = USO_MAX_EVENTS): RecordSet {
  const clean = String(text ?? '').replace(/^\uFEFF/, '').trim()
  if (!clean) return { records: [], events: 0, errors: ['The file is empty.'], limited: false }
  const errors: string[] = []
  let records: unknown[] = []
  if (clean.startsWith('[') || clean.startsWith('{')) {
    try {
      const parsed = JSON.parse(clean)
      if (Array.isArray(parsed)) records = parsed
      else if (parsed && typeof parsed === 'object') {
        const p = parsed as Record<string, any>
        if (Array.isArray(p.events)) records = p.events
        else if (Array.isArray(p.records)) records = p.records
        else if (Array.isArray(p.spans)) records = p.spans
        else records = [parsed]
      }
    } catch {
      // JSONL
    }
  }
  if (!records.length) {
    const lines = clean.split(/\r?\n/)
    const parsed: unknown[] = []
    let malformed = 0
    for (const line of lines) {
      const t = line.trim()
      if (!t) continue
      try {
        parsed.push(JSON.parse(t))
      } catch {
        malformed += 1
      }
      if (parsed.length > maxEvents) break
    }
    records = parsed
    if (malformed) errors.push(`${malformed} malformed line(s) skipped.`)
  }
  const always = records.length > maxEvents
  return {
    records: records.slice(0, maxEvents),
    events: records.length,
    errors: always ? [...errors, `Too many events: ${records.length} (limit ${maxEvents}).`] : errors,
    limited: always
  }
}

function finalizeSession(ctx: Ctx, rates: UsageRates, fileName?: string): ParsedSession {
  // Se ci sono `token_usage_record` espliciti, i `token_count` della stessa sessione sono solo il cumulativo.
  const requestsAll = ctx.tokenUsageRecords > 0 ? ctx.requests.filter((r) => r.source !== 'codex:token_count') : ctx.requests
  const requests = requestsAll.map((r, i) => ({ ...r, index: i }))
  const steps = ctx.steps.map((st) => (ctx.tokenUsageRecords > 0 && st.usageSource === 'codex:token_count' ? { ...st, usage: emptyUsage(), costUsd: null } : st))
  for (const r of requests) {
    r.costUsd = estimateCost(r.usage, rates)
  }
  let totals = emptyUsage()
  let costSum = 0
  let costKnown = 0
  let costUnknown = 0
  for (const r of requests) {
    totals = addUsage(totals, r.usage)
    if (r.costUsd === null) costUnknown += 1
    else {
      costSum += r.costUsd
      costKnown += 1
    }
  }
  const tools = ctx.tools.map((t) => ({
    ...t,
    ...(t.command ? { command: maskSensitiveText(t.command) } : {}),
    ...(t.file ? { file: maskSensitiveText(t.file) } : {}),
    inputExcerpt: capExcerpt(t.inputExcerpt, USO_MAX_EXCERPT),
    outputExcerpt: capExcerpt(t.outputExcerpt, USO_MAX_EXCERPT)
  }))
  let toolTimeMs = 0
  for (const t of tools) if (t.durationMs !== null && t.durationMs > 0) toolTimeMs += t.durationMs
  const filesMap = new Map<string, UsageFile>()
  const addFile = (path: string, ts: number | null, op: string): void => {
    if (!path) return
    const cur = filesMap.get(path) ?? { path, count: 0, lastAt: null, operations: [] }
    cur.count += 1
    if (ts !== null && (cur.lastAt === null || ts > cur.lastAt)) cur.lastAt = ts
    if (!cur.operations.includes(op)) cur.operations.push(op)
    filesMap.set(path, cur)
  }
  for (const t of tools) {
    const ops = /write|edit|create|apply|patch/i.test(t.name) ? 'write' : /read|view|cat|open/i.test(t.name) ? 'read' : 'tool'
    if (t.file) addFile(t.file, t.timestamp, ops)
    const argsPaths = extractPaths((() => {
      try {
        return JSON.parse(t.inputExcerpt) as Record<string, any>
      } catch {
        return {}
      }
    })())
    for (const p of argsPaths) addFile(p, t.timestamp, ops)
  }
  const files = [...filesMap.values()].map((f) => ({ ...f, path: maskSensitiveText(f.path) }))
  const commands = ctx.commands
    .filter((c) => c.command)
    .map((c) => ({ ...c, command: maskSensitiveText(c.command), outputExcerpt: capExcerpt(c.outputExcerpt, USO_MAX_EXCERPT) }))
  if (!ctx.title) {
    ctx.title = ctx.cwd ? basename(ctx.cwd) : ctx.agent && ctx.agent !== 'unknown' ? `${ctx.agent} session` : 'Imported session'
  }
  let contextTokens: number | null = ctx.contextTokens
  let contextSource: 'explicit' | 'estimated' | 'unknown' = ctx.contextSource
  const lastRequest = requests[requests.length - 1]
  if (lastRequest && contextSource !== 'explicit') {
    contextTokens = lastRequest.usage.total
    contextSource = 'estimated'
  } else if (contextSource !== 'explicit' && contextTokens === null) {
    contextSource = 'unknown'
  }
  const base: Pick<ParsedSession, 'steps' | 'totals' | 'contextTokens' | 'contextWindow' | 'contextSource'> & { explicitComposition?: { key: string; label?: string; tokens: number }[] | null } = {
    steps,
    totals,
    contextTokens,
    contextWindow: ctx.contextWindow,
    contextSource,
    explicitComposition: ctx.explicitComposition
  }
  const composition = buildComposition(base)
  const turns = Math.max(1, ctx.userTurns, ...ctx.steps.map((s) => s.turn || 1))
  return {
    sessionId: ctx.sessionId || `imported-${dayKey(ctx.createdAt ?? 0)}`,
    agent: ctx.agent === 'unknown' && !ctx.sessionId ? 'generic' : ctx.agent,
    title: capExcerpt(ctx.title || 'Session', 160),
    cwd: maskSensitiveText(ctx.cwd),
    folder: ctx.cwd ? basename(ctx.cwd) : '',
    branch: maskSensitiveText(ctx.branch),
    model: ctx.model,
    createdAt: ctx.createdAt,
    updatedAt: ctx.updatedAt ?? ctx.createdAt,
    messageCount: ctx.messageCount,
    running: ctx.running,
    source: 'local',
    requests,
    totals,
    costUsd: costKnown ? Math.round(costSum * 1_000_000) / 1_000_000 : null,
    costPartial: costKnown > 0 && costUnknown > 0,
    cacheHitRate: cacheHitRate(totals),
    toolTimeMs,
    tools,
    files,
    commands,
    contextEvents: ctx.contextEvents,
    contextWindow: ctx.contextWindow,
    contextTokens,
    contextSource,
    composition,
    steps,
    turns,
    stepCount: steps.length,
    delegations: ctx.delegations,
    warnings: ctx.warnings,
    ...(fileName ? { fileLabel: fileName } : {})
  }
}

/**
 * Legge un log JSON/JSONL Codex, Claude, DSH o Captain trace in una o più sessioni.
 * Nessun accesso a file: il testo arriva da chi chiama (import del pannello o lettura locale esplicita).
 */
export function parseUsageLog(text: string, options: LogParseOptions = {}): LogParseResult {
  const rates = options.rates ?? { inputPerM: 0, outputPerM: 0 }
  const maxEvents = options.maxEvents ?? USO_MAX_EVENTS
  const set = readLogRecords(text, maxEvents)
  if (set.limited) return { ok: false, sessions: [], events: set.events, errors: set.errors, limited: true }
  if (!set.records.length) return { ok: false, sessions: [], events: 0, errors: set.errors.length ? set.errors : ['No JSON records found in the file.'], limited: false }
  const fallbackId = uuidInFileName(options.fileName || '')
  const contexts = new Map<string, Ctx>()
  let genericSeq = 0
  let lastCtx: Ctx | null = null
  const ordered: Ctx[] = []
  for (const raw of set.records) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const r = raw as Record<string, any>
    const ts = pickTime(r.timestamp, r.time, r.ts, r.created_at, r.createdAt, r.startedAt, r.start_time, r.payload?.timestamp, r.data?.timestamp)
    let sid = sessionIdOfRecord(r, '')
    if (!sid && lastCtx) sid = lastCtx.sessionId
    if (!sid) sid = fallbackId
    if (!sid) {
      // Contesto unico per record generici senza sessione; più record con lo stesso tipo restano insieme.
      const tipo = `${str(r.type)}/${str(r.event)}/${str(r.kind)}`
      const existing = [...contexts.values()].find((c) => c.sessionId === `imported:${tipo || 'session'}`)
      sid = existing ? existing.sessionId : `imported:${tipo || `session-${++genericSeq}`}`
    }
    let ctx = contexts.get(sid)
    if (!ctx) {
      ctx = newCtx(sid, options.sourceHint === 'dsh' || options.sourceHint === 'captain' ? options.sourceHint : 'unknown')
      contexts.set(sid, ctx)
      ordered.push(ctx)
    }
    lastCtx = ctx
    if (ts !== null) touch(ctx, ts)
    processRecord(ctx, r, ts, rates, options.sourceHint)
  }
  // Fonde eventuali contesti generici senza id in uno solo se non hanno session id esplicito.
  const sessions = ordered.map((ctx, i) => {
    if (ctx.sessionId.startsWith('imported:') && ordered.filter((c) => c.sessionId.startsWith('imported:')).length === 1) {
      ctx.sessionId = `imported-${i + 1}`
    }
    return finalizeSession(ctx, rates, options.fileName)
  })
  return {
    ok: true,
    sessions,
    events: set.events,
    errors: set.errors,
    limited: false
  }
}

function decode(bytes: Uint8Array): string {
  return DEC.decode(bytes)
}

async function readHead(deps: LogFileDeps, percorso: string, massimo = USO_HEADER_BYTES): Promise<string> {
  if (typeof deps.leggiTesta === 'function') return decode(await deps.leggiTesta(percorso, massimo))
  return decode(await deps.leggiByte(percorso, massimo))
}

async function headRecord(deps: LogFileDeps, percorso: string): Promise<Record<string, any> | null> {
  let text: string
  try {
    text = await readHead(deps, percorso, USO_HEADER_BYTES)
  } catch {
    return null
  }
  const firstLine = text.split(/\r?\n/, 1)[0]?.trim() || ''
  if (!firstLine) return null
  try {
    const parsed = JSON.parse(firstLine)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, any>
  } catch {
    // Forse è un JSON con più righe? Prova la prima parte.
  }
  return null
}

const safeName = (n: string): boolean => Boolean(n) && !/[\\/]/.test(n) && n !== '.' && n !== '..'

/** Cerca il rollout Codex della sessione: cartelle di data vicine a `createdAt` (o `updatedAt`), prima riga ≤64 KiB. */
export async function findCodexFile(deps: LogFileDeps, sessionId: string, createdAt: number | null, updatedAt: number | null, now = Date.now()): Promise<string | null> {
  if (!UUID_RE.test(sessionId)) return null
  const baseMs = createdAt ?? updatedAt ?? now
  const root = `${deps.casa}/.codex/sessions`
  const days = new Set<string>()
  for (let delta = -2; delta <= 2; delta += 1) {
    const d = new Date(baseMs)
    d.setDate(d.getDate() + delta)
    const key = dayKey(d.getTime())
    const [y, m, day] = key.split('-')
    days.add(`${y}/${m}/${day}`)
  }
  const dirs = [...days]
  for (const rel of dirs) {
    const dir = `${root}/${rel}`
    let names: string[]
    try {
      names = await deps.elenca(dir)
    } catch {
      continue
    }
    const candidates = names.filter((n) => safeName(n) && /\.jsonl$/i.test(n)).sort((a, b) => {
      const ha = a.toLowerCase().includes(sessionId.toLowerCase()) ? 0 : 1
      const hb = b.toLowerCase().includes(sessionId.toLowerCase()) ? 0 : 1
      return ha - hb || b.localeCompare(a)
    })
    for (const name of candidates.slice(0, 400)) {
      const file = `${dir}/${name}`
      const rec = await headRecord(deps, file)
      if (!rec) continue
      const payload = obj(rec.payload ?? rec.data)
      const id = str(payload.id ?? rec.id ?? payload.session_id ?? payload.sessionId)
      if (id.toLowerCase() === sessionId.toLowerCase()) return file
    }
  }
  return null
}

/** Cerca il file esatto della sessione Claude in `~/.claude/projects/<progetto>/<id>.jsonl`. */
export async function findClaudeFile(deps: LogFileDeps, sessionId: string): Promise<string | null> {
  if (!UUID_RE.test(sessionId)) return null
  const root = `${deps.casa}/.claude/projects`
  let projects: string[]
  try {
    projects = await deps.elenca(root)
  } catch {
    return null
  }
  for (const project of projects) {
    if (!safeName(project)) continue
    const dir = `${root}/${project}`
    let names: string[]
    try {
      names = await deps.elenca(dir)
    } catch {
      continue
    }
    const exact = names.find((n) => n.toLowerCase() === `${sessionId.toLowerCase()}.jsonl` || n.toLowerCase() === `${sessionId.toLowerCase()}.json`)
    if (!exact) continue
    const file = `${dir}/${exact}`
    const rec = await headRecord(deps, file)
    if (!rec) continue
    const id = str(rec.sessionId ?? rec.session_id ?? rec.message?.sessionId)
    if (!id || id.toLowerCase() === sessionId.toLowerCase()) return file
  }
  return null
}

export type LocalReadResult = {
  ok: boolean
  session?: ParsedSession
  source?: 'codex' | 'claude'
  fileLabel?: string
  error?: string
}

async function readWholeText(deps: LogFileDeps, percorso: string): Promise<string> {
  if (typeof deps.stato === 'function') {
    const s = await deps.stato(percorso)
    if (!s.file) throw new Error('not a regular file')
    if (s.byte > USO_MAX_LOCAL_READ_BYTES) throw new Error('file larger than 32 MiB; use Open local logs instead')
  }
  return decode(await deps.leggiByte(percorso, USO_MAX_LOCAL_READ_BYTES))
}

/**
 * Lettura esplicita di una sessione locale (UUID): cerca il rollout Codex o il file Claude, verifica che
 * l'id dentro il file corrisponda e restituisce il dettaglio mascherato. Non tiene nulla in memoria.
 */
export async function readLocalSession(input: {
  deps: LogFileDeps
  sessionId: string
  agent?: string
  createdAt?: number | null
  updatedAt?: number | null
  rates?: UsageRates
  now?: number
}): Promise<LocalReadResult> {
  const { deps } = input
  if (!UUID_RE.test(input.sessionId || '')) return { ok: false, error: 'This session does not have a local UUID: it cannot be read from local logs.' }
  const hint = String(input.agent || '').toLowerCase()
  const tryCodex = !hint || /codex|openai/.test(hint)
  const tryClaude = !hint || /claude|anthropic/.test(hint)
  const sources: ('codex' | 'claude')[] = []
  if (tryCodex) sources.push('codex')
  if (tryClaude) sources.push('claude')
  for (const source of sources) {
    const file = source === 'codex' ? await findCodexFile(deps, input.sessionId, input.createdAt ?? null, input.updatedAt ?? null, input.now ?? Date.now()) : await findClaudeFile(deps, input.sessionId)
    if (!file) continue
    let text: string
    try {
      text = await readWholeText(deps, file)
    } catch (e) {
      return { ok: false, source, error: `Could not read the local log: ${String((e as Error)?.message ?? e)}.` }
    }
    const parsed = parseUsageLog(text, { rates: input.rates, fileName: file.split('/').pop(), sourceHint: source, maxEvents: USO_MAX_EVENTS })
    if (parsed.limited) return { ok: false, source, error: 'This log has too many events (limit 60,000): open it with Open local logs instead.' }
    if (!parsed.ok || !parsed.sessions.length) {
      return { ok: false, source, error: parsed.errors[0] || 'The local log could not be parsed.' }
    }
    const session = parsed.sessions.find((s) => s.sessionId.toLowerCase() === input.sessionId.toLowerCase())
    if (!session) return { ok: false, source, error: 'The file found does not belong to this session id; nothing was returned.' }
    return { ok: true, source, session, fileLabel: file.split('/').pop() }
  }
  return { ok: false, error: `No local ${sources.join('/')} log found for this session near its created date.` }
}

/** Primo record utile di un rollout Codex (≤64 KiB) per trovare `cwd` e raggruppare una sessione senza workspace. */
export async function readCodexHeaderInfo(deps: LogFileDeps, file: string): Promise<{ sessionId: string; cwd: string; folder: string } | null> {
  const rec = await headRecord(deps, file)
  if (!rec) return null
  const payload = obj(rec.payload ?? rec.data)
  const id = str(payload.id ?? rec.id ?? payload.session_id)
  const cwd = str(payload.cwd ?? rec.cwd)
  if (!cwd) return null
  return { sessionId: id, cwd: maskSensitiveText(cwd), folder: basename(cwd) }
}

/** Per le sessioni Codex senza workspace: legge solo la testa del file candidato e propone una cartella temporanea. */
export async function matchCodexFolders(input: {
  deps: LogFileDeps
  sessions: { sessionId: string; agent?: string; createdAt?: number | null; updatedAt?: number | null }[]
  now?: number
}): Promise<{ matches: Record<string, FolderMatch>; checked: number; warnings: string[] }> {
  const matches: Record<string, FolderMatch> = {}
  const warnings: string[] = []
  let checked = 0
  for (const s of input.sessions) {
    if (!UUID_RE.test(s.sessionId || '')) continue
    if (s.agent && !/codex/i.test(s.agent)) continue
    checked += 1
    const file = await findCodexFile(input.deps, s.sessionId, s.createdAt ?? null, s.updatedAt ?? null, input.now ?? Date.now())
    if (!file) {
      warnings.push(`No local Codex log found for ${s.sessionId}.`)
      continue
    }
    const info = await readCodexHeaderInfo(input.deps, file)
    if (!info || !info.folder) {
      warnings.push(`The Codex log for ${s.sessionId} has no working folder in its header.`)
      continue
    }
    if (info.sessionId && info.sessionId.toLowerCase() !== s.sessionId.toLowerCase()) {
      warnings.push(`The Codex log for ${s.sessionId} belongs to another session.`)
      continue
    }
    matches[s.sessionId] = { folder: info.folder, key: folderMatchKey(info.folder) }
  }
  return { matches, checked, warnings }
}
