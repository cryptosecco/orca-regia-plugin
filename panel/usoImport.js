// Manual import of uncompressed JSON / JSONL logs (Codex, Claude, DSH events, Captain trace fields).
// This runs only in the visible panel: the worker never receives imported files. Limits: at most 12 files,
// each at most 32 MiB, at most 60,000 events in total; every excerpt is capped at 3,000 characters.
import { capExcerpt, maskSensitiveText } from './usoPrivacy.js'

export const IMPORT_LIMITS = Object.freeze({ files: 12, bytes: 32 * 1024 * 1024, events: 60000, excerpt: 3000 })

const MAX_EXCERPT = IMPORT_LIMITS.excerpt
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
const arr = (v) => (Array.isArray(v) ? v : [])
const str = (v) => (typeof v === 'string' ? v : v === null || v === undefined ? '' : String(v))
const num = (v) => {
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return Math.round(v)
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    if (Number.isFinite(n) && n >= 0) return Math.round(n)
  }
  return null
}
const numAny = (v) => {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    if (Number.isFinite(n)) return n
  }
  return null
}
const parseTime = (v) => {
  if (typeof v === 'number' && Number.isFinite(v)) return v > 1e11 ? Math.round(v) : Math.round(v * 1000)
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v)
    if (Number.isFinite(n) && v.trim() === String(n)) return parseTime(n)
    const t = Date.parse(v)
    if (!Number.isNaN(t)) return t
  }
  return null
}
const pickTime = (...vals) => {
  for (const v of vals) {
    const t = parseTime(v)
    if (t !== null) return t
  }
  return null
}
const basename = (p) => {
  const parts = String(p || '').replace(/[\\/]+$/, '').split(/[\\/]/).filter(Boolean)
  return parts[parts.length - 1] || ''
}
const firstLine = (text, max = 140) => {
  const line = String(text || '').trim().split(/\r?\n/, 1)[0]?.trim() || ''
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line
}
const dayKey = (ms) => {
  const d = new Date(ms)
  const two = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

export function emptyUsage() {
  return { otherInput: 0, cachedInput: 0, cacheWrite: 0, output: 0, reasoning: 0, total: 0, inputKnown: false, outputKnown: false, breakdownKnown: false }
}

const firstNum = (o, keys) => {
  for (const k of keys) {
    if (k in o) {
      const n = num(o[k])
      if (n !== null) return n
    }
  }
  return null
}

function buildUsage(parts, total) {
  const sum = parts.otherInput + parts.cachedInput + parts.cacheWrite + parts.output
  return {
    otherInput: parts.otherInput,
    cachedInput: parts.cachedInput,
    cacheWrite: parts.cacheWrite,
    output: parts.output,
    reasoning: parts.reasoning,
    total: total !== null && total !== undefined && total > 0 ? total : sum,
    inputKnown: parts.inputKnown,
    outputKnown: parts.outputKnown,
    breakdownKnown: parts.inputKnown || parts.outputKnown || parts.otherInput > 0 || parts.cachedInput > 0 || parts.cacheWrite > 0 || parts.output > 0
  }
}

const CODEX_IN = ['input_tokens', 'inputTokens', 'prompt_tokens', 'promptTokens']
const CLAUDE_IN = ['input_tokens', 'inputTokens']
const CACHED = ['cached_input_tokens', 'cachedInputTokens', 'cache_read_input_tokens', 'cacheReadInputTokens', 'cache_read_tokens', 'cacheReadTokens']
const CACHE_WRITE = ['cache_write_input_tokens', 'cacheWriteInputTokens', 'cache_creation_input_tokens', 'cacheCreationInputTokens', 'cache_creation_tokens', 'cacheCreationTokens']
const OUT = ['output_tokens', 'outputTokens', 'completion_tokens', 'completionTokens']
const REASON = ['reasoning_output_tokens', 'reasoningOutputTokens', 'reasoning_tokens', 'reasoningTokens']
const TOT = ['total_tokens', 'totalTokens']

function normalizeCodex(r) {
  r = obj(r)
  const input = firstNum(r, CODEX_IN)
  const cached = firstNum(r, CACHED) ?? 0
  const cacheWrite = firstNum(r, CACHE_WRITE) ?? 0
  const output = firstNum(r, OUT)
  const reasoning = firstNum(r, REASON) ?? 0
  const total = firstNum(r, TOT)
  if (input === null && output === null && total === null && !cached && !cacheWrite) return emptyUsage()
  return buildUsage({ otherInput: input === null ? 0 : Math.max(0, input - cached), cachedInput: cached, cacheWrite, output: output ?? 0, reasoning, inputKnown: input !== null, outputKnown: output !== null }, total ?? (input !== null && output !== null ? input + output : null))
}
function normalizeClaude(r) {
  r = obj(r)
  const input = firstNum(r, CLAUDE_IN)
  const cached = firstNum(r, CACHED) ?? 0
  const cacheWrite = firstNum(r, CACHE_WRITE) ?? 0
  const output = firstNum(r, OUT)
  const reasoning = firstNum(r, REASON) ?? 0
  const total = firstNum(r, TOT)
  if (input === null && output === null && total === null && !cached && !cacheWrite) return emptyUsage()
  return buildUsage({ otherInput: input ?? 0, cachedInput: cached, cacheWrite, output: output ?? 0, reasoning, inputKnown: input !== null || cached > 0 || cacheWrite > 0, outputKnown: output !== null }, total)
}
function normalizeGeneric(r) {
  r = obj(r)
  const input = firstNum(r, ['input_tokens', 'inputTokens', 'prompt_tokens', 'promptTokens'])
  const cached = firstNum(r, CACHED) ?? 0
  const cacheWrite = firstNum(r, CACHE_WRITE) ?? 0
  const output = firstNum(r, ['output_tokens', 'outputTokens', 'completion_tokens', 'completionTokens'])
  const reasoning = firstNum(r, REASON) ?? 0
  const total = firstNum(r, TOT)
  if (input === null && output === null && total === null && !cached && !cacheWrite) return emptyUsage()
  const openai = 'cached_input_tokens' in r || 'cachedInputTokens' in r || 'prompt_tokens' in r || 'promptTokens' in r
  return buildUsage({ otherInput: input === null ? 0 : openai ? Math.max(0, input - cached) : input, cachedInput: cached, cacheWrite, output: output ?? 0, reasoning, inputKnown: input !== null || cached > 0 || cacheWrite > 0, outputKnown: output !== null }, total)
}
function addUsage(a, b) {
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

function textFromContent(content) {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    const out = []
    for (const part of content) {
      if (typeof part === 'string') out.push(part)
      else if (part && typeof part === 'object') {
        const t = part.text ?? part.content ?? part.summary_text ?? part.input_text ?? part.output_text
        if (typeof t === 'string' && t.trim()) out.push(t)
        else if (Array.isArray(t)) out.push(textFromContent(t))
      }
    }
    return out.join('\n').trim()
  }
  if (content && typeof content === 'object') {
    if (typeof content.text === 'string') return content.text
    if (typeof content.content === 'string') return content.content
  }
  return ''
}

function parseMaybeJson(v) {
  if (typeof v !== 'string') return v
  const t = v.trim()
  if (!t) return {}
  try {
    return JSON.parse(t)
  } catch {
    return { raw: t }
  }
}

function stringifyOutput(v) {
  if (typeof v === 'string') return v
  if (v === null || v === undefined) return ''
  try {
    return JSON.stringify(v)
  } catch {
    return String(v)
  }
}

const USAGE_KEYS = ['input_tokens', 'inputTokens', 'prompt_tokens', 'cached_input_tokens', 'cachedInputTokens', 'cache_read_input_tokens', 'cache_creation_input_tokens', 'cache_write_input_tokens', 'output_tokens', 'outputTokens', 'completion_tokens', 'reasoning_output_tokens', 'total_tokens', 'totalTokens']
const hasUsage = (v) => v && typeof v === 'object' && !Array.isArray(v) && USAGE_KEYS.some((k) => typeof v[k] === 'number')
function findUsage(rec) {
  const candidates = [rec.usage, rec.token_usage, rec.tokenUsage, rec.payload?.usage, rec.payload?.token_usage, rec.payload?.tokenUsage, rec.data?.usage, rec.message?.usage, rec.response?.usage, rec.metrics?.usage, rec.info?.usage]
  for (const c of candidates) if (hasUsage(c)) return c
  return null
}

function pathsOf(args) {
  const out = []
  const add = (v) => {
    if (typeof v === 'string' && v.trim()) out.push(v.trim())
    else if (Array.isArray(v)) v.forEach(add)
  }
  add(args.file_path)
  add(args.path)
  add(args.file)
  add(args.notebook_path)
  add(args.target_file)
  add(args.filename)
  if (Array.isArray(args.edits)) for (const e of args.edits) if (e && typeof e === 'object') add(e.file_path ?? e.path)
  return [...new Set(out)]
}
function commandOf(args) {
  for (const k of ['command', 'cmd', 'shell_command', 'script']) {
    const v = args[k]
    if (typeof v === 'string' && v.trim()) return v.trim()
    if (Array.isArray(v) && v.length) return v.map(String).join(' ')
  }
  if (Array.isArray(args.argv) && args.argv.length) return args.argv.map(String).join(' ')
  return ''
}

function newCtx(sessionId, agent) {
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
    lastTotal: null,
    toolSeq: 0,
    seenMessages: new Set()
  }
}
const touch = (ctx, ts) => {
  if (ts === null) return
  if (ctx.createdAt === null || ts < ctx.createdAt) ctx.createdAt = ts
  if (ctx.updatedAt === null || ts > ctx.updatedAt) ctx.updatedAt = ts
}
const currentTurn = (ctx) => (ctx.turn <= 0 ? (ctx.turn = 1) : ctx.turn)
const nextTurn = (ctx) => {
  ctx.userTurns += 1
  ctx.turn = ctx.userTurns
  return ctx.turn
}
function addStep(ctx, p) {
  const step = {
    index: ctx.steps.length,
    turn: p.turn ?? currentTurn(ctx),
    timestamp: p.timestamp ?? null,
    model: p.model || ctx.model,
    role: p.role,
    kind: p.kind,
    title: p.title || '',
    excerpt: capExcerpt(p.excerpt || '', MAX_EXCERPT),
    usage: p.usage || emptyUsage(),
    costUsd: null,
    ...(p.toolName ? { toolName: p.toolName } : {}),
    ...(p.toolCallId ? { toolCallId: p.toolCallId } : {}),
    ...(p.files ? { files: p.files } : {}),
    ...(p.command ? { command: p.command } : {}),
    ...(p.contextWindow !== undefined ? { contextWindow: p.contextWindow } : {}),
    ...(p.contextTokens !== undefined ? { contextTokens: p.contextTokens } : {}),
    ...(p.snapshot !== undefined ? { snapshot: p.snapshot } : {})
  }
  ctx.steps.push(step)
  return step
}
function addRequest(ctx, usage, ts, model, source) {
  if (!usage.total && !usage.inputKnown && !usage.outputKnown) return null
  const req = { index: ctx.requests.length, timestamp: ts, model: model || ctx.model || '', usage, costUsd: null, turn: currentTurn(ctx), source }
  ctx.requests.push(req)
  touch(ctx, ts)
  return req
}
function placeUsage(ctx, req, ts) {
  if (!req || req.usage.total <= 0) return
  const last = [...ctx.steps].reverse().find((s) => s.role !== 'system' && s.kind !== 'context' && s.usage.total === 0)
  if (last) {
    last.usage = req.usage
    last.usageSource = req.source
  } else {
    const created = addStep(ctx, { timestamp: ts ?? req.timestamp, role: 'assistant', kind: 'event', title: 'Usage', excerpt: '', usage: req.usage })
    created.usageSource = req.source
  }
}
function addTool(ctx, input) {
  const args = obj(input.args)
  const name = input.name || 'tool'
  const id = input.id || `tool_${++ctx.toolSeq}`
  const files = pathsOf(args)
  const command = commandOf(args)
  const tool = { id, name, timestamp: input.timestamp ?? null, durationMs: null, status: 'unknown', ...(command ? { command } : {}), ...(files[0] ? { file: files[0] } : {}), inputExcerpt: capExcerpt(input.inputExcerpt ?? (Object.keys(args).length ? JSON.stringify(args) : ''), MAX_EXCERPT), outputExcerpt: '', stepIndex: input.stepIndex }
  ctx.tools.push(tool)
  ctx.toolMap.set(id, tool)
  if (command) ctx.commands.push({ command, timestamp: input.timestamp ?? null, durationMs: null, exitCode: null, outputExcerpt: '' })
  return tool
}
function completeTool(ctx, id, ts, output) {
  const tool = ctx.toolMap.get(id)
  if (!tool) return null
  if (tool.timestamp !== null && ts !== null && ts >= tool.timestamp) tool.durationMs = ts - tool.timestamp
  tool.outputExcerpt = capExcerpt(stringifyOutput(output), MAX_EXCERPT)
  tool.status = /(^|\n)(error|failed|exception)|\bexit code [1-9]\b/i.test(tool.outputExcerpt) ? 'error' : 'ok'
  const cmd = tool.command ? ctx.commands.find((c) => c.command === tool.command && c.timestamp === tool.timestamp) : null
  if (cmd) {
    cmd.durationMs = tool.durationMs
    cmd.outputExcerpt = tool.outputExcerpt
    const m = /exit code[:\s]+(-?\d+)/i.exec(tool.outputExcerpt)
    if (m) cmd.exitCode = Number(m[1])
  }
  return tool
}
function noteContext(ctx, opts) {
  if (numAny(opts.window) !== null && numAny(opts.window) > 0) ctx.contextWindow = Math.round(numAny(opts.window))
  if (numAny(opts.tokens) !== null) {
    ctx.contextTokens = Math.round(numAny(opts.tokens))
    ctx.contextSource = 'explicit'
  } else if (opts.explicit) ctx.contextSource = 'explicit'
}
function addContextEvent(ctx, ts, kind, label, detail, tokens = null) {
  ctx.contextEvents.push({ timestamp: ts, kind, label, detail: capExcerpt(detail, MAX_EXCERPT), tokens })
  addStep(ctx, { timestamp: ts, role: 'system', kind: 'context', title: label, excerpt: detail, contextWindow: ctx.contextWindow, contextTokens: ctx.contextTokens, snapshot: true })
}
function maybeDelegation(ctx, rec, ts, text) {
  const kind = `${str(rec.type)} ${str(rec.event)} ${str(rec.kind)} ${str(rec.name)}`.toLowerCase()
  if (!/sub.?agent|delegat|spawn|child_session|task_started/.test(kind) && !/sub-?agent|delegat/i.test(text || '')) return
  const payload = obj(rec.payload ?? rec.data)
  ctx.delegations.push({
    id: str(rec.id ?? rec.delegation_id ?? payload.delegation_id ?? payload.id) || `delegation_${ctx.delegations.length + 1}`,
    parentSessionId: str(rec.parent_session_id ?? payload.parent_session_id ?? ctx.sessionId),
    childSessionId: str(rec.child_session_id ?? payload.child_session_id ?? payload.session_id) || null,
    agent: str(rec.agent ?? rec.model ?? payload.agent ?? payload.model),
    name: str(rec.name ?? rec.description ?? payload.name ?? payload.description ?? payload.task_title ?? payload.title) || 'delegated task',
    timestamp: ts,
    status: str(rec.status ?? rec.state ?? payload.status ?? payload.state),
    excerpt: capExcerpt(text || str(rec.name) || '', MAX_EXCERPT)
  })
}

function handleCodexToken(ctx, rec, payload, ts) {
  const model = str(payload.model ?? rec.model ?? ctx.model)
  const info = obj(payload.info ?? rec.info ?? payload)
  const totalRaw = obj(info.total_token_usage ?? payload.total_token_usage ?? rec.total_token_usage)
  const lastRaw = obj(info.last_token_usage ?? payload.last_token_usage ?? rec.last_token_usage)
  const window = numAny(info.model_context_window ?? payload.model_context_window ?? rec.model_context_window)
  const explicit = numAny(payload.context_tokens ?? payload.contextTokens ?? rec.context_tokens)
  if (window !== null && window > 0) ctx.contextWindow = Math.round(window)
  if (explicit !== null) noteContext(ctx, { window, tokens: explicit })
  const rawUse = hasUsage(payload.usage) ? payload.usage : hasUsage(rec.usage) ? rec.usage : hasUsage(lastRaw) ? lastRaw : null
  if (rawUse) {
    placeUsage(ctx, addRequest(ctx, normalizeCodex(rawUse), ts, model, 'codex:token_usage_record'), ts)
    if (hasUsage(totalRaw)) ctx.lastTotal = normalizeCodex(totalRaw).total
    return
  }
  if (hasUsage(lastRaw)) {
    placeUsage(ctx, addRequest(ctx, normalizeCodex(lastRaw), ts, model, 'codex:token_count'), ts)
  } else if (hasUsage(totalRaw)) {
    const tot = normalizeCodex(totalRaw)
    let delta = tot
    if (ctx.lastTotal !== null && tot.total >= ctx.lastTotal) delta = { ...tot, total: Math.max(0, tot.total - ctx.lastTotal) }
    ctx.lastTotal = tot.total
    placeUsage(ctx, addRequest(ctx, delta, ts, model, 'codex:token_count'), ts)
  }
  if (hasUsage(totalRaw)) ctx.lastTotal = normalizeCodex(totalRaw).total
}

function handleCodexResponse(ctx, rec, payload, ts) {
  const type = str(payload.type || rec.payload_type || rec.kind)
  if (type === 'message' || payload.role) {
    const text = textFromContent(payload.content ?? payload.text ?? payload.message)
    if (!text) return
    const role = str(payload.role || 'assistant').toLowerCase() === 'user' ? 'user' : 'assistant'
    if (role === 'user') nextTurn(ctx)
    if (!ctx.title && role === 'user') ctx.title = firstLine(text, 120)
    ctx.messageCount += 1
    addStep(ctx, { timestamp: ts, role, kind: 'message', title: firstLine(text, 120), excerpt: text })
  } else if (type === 'reasoning') {
    const text = [textFromContent(payload.summary), textFromContent(payload.content), str(payload.text)].filter(Boolean).join('\n\n')
    if (text) addStep(ctx, { timestamp: ts, role: 'assistant', kind: 'reasoning', title: 'Reasoning', excerpt: text })
  } else if (['function_call', 'custom_tool_call', 'web_search_call', 'local_shell_call'].includes(type)) {
    const args = obj(parseMaybeJson(payload.arguments ?? payload.input ?? payload.action))
    const name = str(payload.name || payload.action?.type || (type === 'local_shell_call' ? 'shell' : type === 'web_search_call' ? 'web_search' : 'tool'))
    const call = addTool(ctx, { id: str(payload.call_id ?? payload.id), name, timestamp: ts, args, inputExcerpt: JSON.stringify(args).slice(0, MAX_EXCERPT) })
    const step = addStep(ctx, { timestamp: ts, role: 'assistant', kind: 'tool_call', title: `Tool call · ${name}`, excerpt: `${name} ${JSON.stringify(args)}`, toolName: name, toolCallId: call.id, files: pathsOf(args), ...(commandOf(args) ? { command: commandOf(args) } : {}) })
    call.stepIndex = step.index
    if (['task', 'agent', 'subagent', 'delegate'].includes(name.toLowerCase())) maybeDelegation(ctx, { name, type: 'subagent', payload: { ...args, description: str(args.description ?? args.prompt) } }, ts, str(args.description ?? args.prompt))
  } else if (['function_call_output', 'custom_tool_call_output', 'tool_result'].includes(type)) {
    const callId = str(payload.call_id ?? payload.tool_use_id ?? payload.id)
    const output = payload.output ?? payload.content ?? payload.result
    const tool = completeTool(ctx, callId, ts, output)
    addStep(ctx, { timestamp: ts, role: 'tool', kind: 'tool_result', title: `Tool result${tool ? ` · ${tool.name}` : ''}`, excerpt: stringifyOutput(output), ...(tool ? { toolName: tool.name, toolCallId: tool.id } : {}) })
  } else if (type === 'token_count' || type === 'token_usage_record') {
    handleCodexToken(ctx, rec, payload, ts)
  }
}

function handleCodex(ctx, rec, ts) {
  const type = str(rec.type)
  const payload = obj(rec.payload ?? rec.data)
  if (type === 'session_meta' || str(payload.type) === 'session_meta') {
    const p = Object.keys(payload).length ? payload : rec
    if (str(p.id) && !ctx.sessionId) ctx.sessionId = str(p.id)
    if (str(p.cwd)) ctx.cwd = str(p.cwd)
    if (str(p.git?.branch)) ctx.branch = str(p.git.branch)
    else if (str(p.git_branch ?? p.branch)) ctx.branch = str(p.git_branch ?? p.branch)
    return
  }
  if (type === 'turn_context' || str(payload.type) === 'turn_context') {
    if (str(payload.model ?? rec.model)) ctx.model = str(payload.model ?? rec.model)
    if (str(payload.cwd ?? rec.cwd)) ctx.cwd = str(payload.cwd ?? rec.cwd)
    return
  }
  if (type === 'token_usage_record' || str(payload.type) === 'token_usage_record') {
    const raw = hasUsage(payload.usage) ? payload.usage : findUsage(rec)
    if (raw) placeUsage(ctx, addRequest(ctx, normalizeCodex(raw), ts, str(payload.model ?? rec.model), 'codex:token_usage_record'), ts)
    return
  }
  if (type === 'event_msg' || str(payload.type) === 'event_msg') {
    const pt = str(payload.type)
    if (pt === 'token_count') return handleCodexToken(ctx, rec, payload, ts)
    if (pt === 'task_started' || pt === 'turn_started') {
      ctx.running = true
      maybeDelegation(ctx, rec, ts, str(payload.prompt ?? payload.message))
      addStep(ctx, { timestamp: ts, role: 'system', kind: 'event', title: pt, excerpt: str(payload.message ?? payload.prompt) || pt })
      return
    }
    if (pt === 'task_complete' || pt === 'turn_complete') {
      ctx.running = false
      addStep(ctx, { timestamp: ts, role: 'system', kind: 'event', title: pt, excerpt: str(payload.last_agent_message ?? payload.message) || pt })
      return
    }
    if (/compact|context/i.test(pt)) {
      noteContext(ctx, { window: payload.model_context_window ?? payload.context_window, tokens: payload.context_tokens, explicit: true })
      addContextEvent(ctx, ts, pt, pt.replace(/_/g, ' '), textFromContent(payload.summary ?? payload.content ?? payload.message) || pt)
      return
    }
    if (pt === 'agent_message' || pt === 'user_message') {
      const text = textFromContent(payload.message ?? payload.text ?? payload.content)
      if (!text) return
      const role = pt === 'user_message' ? 'user' : 'assistant'
      if (role === 'user') nextTurn(ctx)
      if (!ctx.title && role === 'user') ctx.title = firstLine(text, 120)
      ctx.messageCount += 1
      addStep(ctx, { timestamp: ts, role, kind: 'message', title: firstLine(text, 120), excerpt: text })
      return
    }
  }
  if (type === 'response_item' || payload.type) {
    if (['session_meta', 'turn_context', 'event_msg', 'response_item'].includes(type)) return handleCodexResponse(ctx, rec, payload, ts)
    if (['message', 'reasoning', 'function_call', 'function_call_output', 'custom_tool_call', 'custom_tool_call_output', 'web_search_call', 'local_shell_call', 'tool_result', 'token_count'].includes(str(payload.type))) return handleCodexResponse(ctx, rec, payload, ts)
  }
  const raw = findUsage(rec)
  if (raw) placeUsage(ctx, addRequest(ctx, normalizeCodex(raw), ts, str(rec.model ?? ctx.model), 'codex'), ts)
}

function handleClaude(ctx, rec, ts) {
  const type = str(rec.type).toLowerCase()
  const message = obj(rec.message)
  if (str(rec.cwd)) ctx.cwd = str(rec.cwd)
  if (str(rec.gitBranch)) ctx.branch = str(rec.gitBranch)
  if (str(message.model)) ctx.model = str(message.model)
  if (type === 'summary') {
    if (str(rec.summary)) addContextEvent(ctx, ts, 'summary', 'Session summary', str(rec.summary))
    return
  }
  if (type === 'system') {
    const text = textFromContent(rec.content ?? message.content)
    if (text) addStep(ctx, { timestamp: ts, role: 'system', kind: 'event', title: firstLine(text, 80) || 'System', excerpt: text })
    return
  }
  if (type === 'assistant') {
    const model = str(message.model ?? rec.model ?? ctx.model)
    if (model) ctx.model = model
    const msgId = str(message.id ?? rec.messageId ?? rec.uuid ?? rec.requestId)
    const raw = findUsage(rec) ?? (hasUsage(message.usage) ? message.usage : null)
    let usage = emptyUsage()
    let req = null
    if (raw && (!msgId || !ctx.seenMessages.has(`assistant:${msgId}`))) {
      if (msgId) ctx.seenMessages.add(`assistant:${msgId}`)
      usage = normalizeClaude(raw)
      req = addRequest(ctx, usage, ts, model, 'claude')
    }
    let used = false
    const take = () => {
      if (used) return emptyUsage()
      used = true
      return usage
    }
    const content = message.content ?? rec.content
    const blocks = Array.isArray(content) ? content : [{ type: 'text', text: typeof content === 'string' ? content : textFromContent(content) }]
    const texts = []
    const thinks = []
    let added = false
    for (const b of blocks) {
      if (!b || typeof b !== 'object') continue
      const bt = str(b.type).toLowerCase()
      if (bt === 'text' && str(b.text)) texts.push(str(b.text))
      else if (bt === 'thinking' && str(b.thinking ?? b.text)) thinks.push(str(b.thinking ?? b.text))
      else if (bt === 'tool_use') {
        const name = str(b.name) || 'tool'
        const input = obj(b.input)
        const tool = addTool(ctx, { id: str(b.id), name, timestamp: ts, args: input, inputExcerpt: JSON.stringify(input).slice(0, MAX_EXCERPT) })
        const step = addStep(ctx, { timestamp: ts, role: 'assistant', kind: 'tool_call', title: `Tool call · ${name}`, excerpt: `${name} ${JSON.stringify(input)}`, usage: take(), toolName: name, toolCallId: tool.id, files: pathsOf(input), ...(commandOf(input) ? { command: commandOf(input) } : {}) })
        tool.stepIndex = step.index
        added = true
        if (['task', 'agent', 'subagent'].includes(name.toLowerCase())) maybeDelegation(ctx, { name, type: 'subagent', payload: input }, ts, str(input.description ?? input.prompt))
      }
    }
    if (texts.length) {
      const text = texts.join('\n\n')
      ctx.messageCount += 1
      addStep(ctx, { timestamp: ts, role: 'assistant', kind: 'message', title: firstLine(text, 120), excerpt: text, usage: take() })
      added = true
    }
    if (thinks.length) {
      addStep(ctx, { timestamp: ts, role: 'assistant', kind: 'reasoning', title: 'Reasoning', excerpt: thinks.join('\n\n'), usage: take() })
      added = true
    }
    if (!added) addStep(ctx, { timestamp: ts, role: 'assistant', kind: 'event', title: 'Assistant turn', excerpt: textFromContent(content), usage: take() })
    if (req && !ctx.steps.some((s) => s.usage === req.usage)) placeUsage(ctx, req, ts)
    return
  }
  // user
  const content = message.content ?? rec.content
  const blocks = Array.isArray(content) ? content : [{ type: 'text', text: typeof content === 'string' ? content : textFromContent(content) }]
  let text = ''
  for (const b of blocks) {
    if (!b || typeof b !== 'object') continue
    if (str(b.type).toLowerCase() === 'tool_result') {
      const id = str(b.tool_use_id ?? b.toolUseId)
      const output = b.content ?? b.output ?? b.result
      const tool = completeTool(ctx, id, ts, output)
      addStep(ctx, { timestamp: ts, role: 'tool', kind: 'tool_result', title: `Tool result${tool ? ` · ${tool.name}` : ''}`, excerpt: stringifyOutput(output), ...(tool ? { toolName: tool.name, toolCallId: tool.id } : {}) })
    } else if (str(b.type).toLowerCase() === 'text' && str(b.text)) {
      text += (text ? '\n\n' : '') + str(b.text)
    }
  }
  if (!Array.isArray(content) && typeof content === 'string') text = content
  if (text) {
    nextTurn(ctx)
    if (!ctx.title) ctx.title = firstLine(text, 120)
    ctx.messageCount += 1
    addStep(ctx, { timestamp: ts, role: 'user', kind: 'message', title: firstLine(text, 120), excerpt: text })
  }
}

function handleGeneric(ctx, rec, ts) {
  const payload = obj(rec.payload ?? rec.data ?? rec.attributes ?? rec)
  const type = `${str(rec.type)} ${str(rec.event)} ${str(rec.kind)} ${str(payload.type)} ${str(payload.event)}`.trim().toLowerCase()
  if (str(rec.cwd ?? payload.cwd ?? rec.workspace ?? payload.workspace)) ctx.cwd = str(rec.cwd ?? payload.cwd ?? rec.workspace ?? payload.workspace)
  if (str(rec.branch ?? payload.branch ?? rec.git_branch ?? payload.git_branch)) ctx.branch = str(rec.branch ?? payload.branch ?? rec.git_branch ?? payload.git_branch)
  if (str(rec.model ?? payload.model ?? rec.message?.model)) ctx.model = str(rec.model ?? payload.model ?? rec.message?.model)
  const before = ctx.steps.length
  let req = null
  const raw = findUsage(rec)
  if (raw) req = addRequest(ctx, normalizeGeneric(raw), ts, ctx.model, 'generic')
  const cw = numAny(rec.context_window ?? payload.context_window ?? rec.model_context_window ?? payload.model_context_window)
  const ct = numAny(rec.context_tokens ?? payload.context_tokens)
  if (cw !== null || ct !== null) noteContext(ctx, { window: cw, tokens: ct, explicit: ct !== null })
  if (Array.isArray(rec.composition ?? payload.composition)) {
    ctx.explicitComposition = (rec.composition ?? payload.composition).map((p) => ({ key: str(p.key ?? p.name ?? 'other'), label: str(p.label ?? p.name), tokens: numAny(p.tokens ?? p.value) ?? 0 })).filter((p) => p.tokens > 0)
  }
  const text = textFromContent(rec.text ?? rec.content ?? rec.prompt ?? rec.message ?? rec.excerpt ?? rec.delta ?? payload.text ?? payload.content ?? payload.message ?? payload.prompt ?? payload.output)
  if (/compact|summary|context/.test(type) && text) addContextEvent(ctx, ts, str(rec.type ?? rec.event ?? 'context'), 'Context event', text)
  const toolName = str(rec.tool_name ?? rec.toolName ?? rec.tool ?? payload.tool_name ?? payload.name ?? rec.function?.name ?? (type.includes('tool') ? rec.name : ''))
  const callId = str(rec.call_id ?? rec.tool_use_id ?? rec.id ?? payload.call_id ?? payload.id)
  if (toolName && /call|use|start|invoke|request/.test(type) && !/result|output/.test(type)) {
    const args = obj(parseMaybeJson(rec.input ?? rec.arguments ?? rec.args ?? payload.input ?? payload.arguments ?? payload.args))
    const tool = addTool(ctx, { id: callId, name: toolName, timestamp: ts, args, inputExcerpt: JSON.stringify(args).slice(0, MAX_EXCERPT) })
    const step = addStep(ctx, { timestamp: ts, role: 'assistant', kind: 'tool_call', title: `Tool call · ${toolName}`, excerpt: `${toolName} ${JSON.stringify(args)}`, toolName, toolCallId: tool.id, files: pathsOf(args), ...(commandOf(args) ? { command: commandOf(args) } : {}) })
    tool.stepIndex = step.index
  } else if (callId && /result|output|end|complete/.test(type)) {
    const output = rec.output ?? rec.result ?? rec.content ?? payload.output ?? payload.result ?? payload.content ?? text
    const tool = completeTool(ctx, callId, ts, output)
    addStep(ctx, { timestamp: ts, role: 'tool', kind: 'tool_result', title: 'Tool result', excerpt: stringifyOutput(output), ...(tool ? { toolName: tool.name, toolCallId: tool.id } : {}) })
  } else if (text) {
    const roleRaw = str(rec.role ?? payload.role ?? rec.actor ?? '').toLowerCase()
    const role = /user|human|prompt/.test(roleRaw + ' ' + type) ? 'user' : /tool/.test(roleRaw + ' ' + type) ? 'tool' : 'assistant'
    if (role === 'user') {
      nextTurn(ctx)
      if (!ctx.title) ctx.title = firstLine(text, 120)
    }
    if (role === 'user' || role === 'assistant') ctx.messageCount += 1
    addStep(ctx, { timestamp: ts, role, kind: /reason/.test(type) ? 'reasoning' : 'message', title: firstLine(text, 120), excerpt: text })
  }
  if (req) {
    const created = ctx.steps.slice(before).find((s) => s.usage.total === 0)
    if (created) created.usage = req.usage
    else placeUsage(ctx, req, ts)
  }
  maybeDelegation(ctx, rec, ts, text)
}

function sessionIdOf(rec, fallback) {
  const payload = obj(rec.payload ?? rec.data)
  const s = str(rec.sessionId ?? rec.session_id ?? rec.conversation_id ?? rec.thread_id ?? rec.trace_id ?? rec.run_id ?? payload.session_id ?? payload.sessionId ?? payload.trace_id ?? (rec.type === 'session_meta' ? payload.id : undefined) ?? (payload.type === 'session_meta' ? payload.id : undefined))
  return s && s !== 'root' ? s : fallback
}

export function readImportRecords(text, maxEvents = IMPORT_LIMITS.events + 1) {
  const clean = String(text ?? '').replace(/^\uFEFF/, '').trim()
  if (!clean) return { records: [], errors: ['The file is empty.'] }
  let records = []
  const errors = []
  if (clean.startsWith('[') || clean.startsWith('{')) {
    try {
      const parsed = JSON.parse(clean)
      if (Array.isArray(parsed)) records = parsed
      else if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.events)) records = parsed.events
        else if (Array.isArray(parsed.records)) records = parsed.records
        else if (Array.isArray(parsed.spans)) records = parsed.spans
        else records = [parsed]
      }
    } catch {
      // JSONL
    }
  }
  if (!records.length) {
    let bad = 0
    for (const line of clean.split(/\r?\n/)) {
      const t = line.trim()
      if (!t) continue
      try {
        records.push(JSON.parse(t))
      } catch {
        bad += 1
      }
      if (records.length > maxEvents) break
    }
    if (bad) errors.push(`${bad} malformed line(s) skipped.`)
  }
  return { records, errors }
}

function finalize(ctx, fileName) {
  const hasExplicitTokenRecords = (ctx.requests || []).some((r) => r.source === 'codex:token_usage_record')
  const requests = (ctx.requests || []).filter((r) => !(hasExplicitTokenRecords && r.source === 'codex:token_count')).map((r, i) => ({ ...r, index: i }))
  const steps = ctx.steps.map((s) => (hasExplicitTokenRecords && s.usageSource === 'codex:token_count' ? { ...s, usage: emptyUsage(), costUsd: null } : s))
  let totals = emptyUsage()
  for (const r of requests) totals = addUsage(totals, r.usage)
  let toolTimeMs = 0
  for (const t of ctx.tools) if (t.durationMs !== null && t.durationMs > 0) toolTimeMs += t.durationMs
  const filesMap = new Map()
  const addFile = (path, ts, op) => {
    if (!path) return
    const cur = filesMap.get(path) || { path, count: 0, lastAt: null, operations: [] }
    cur.count += 1
    if (ts !== null && (cur.lastAt === null || ts > cur.lastAt)) cur.lastAt = ts
    if (!cur.operations.includes(op)) cur.operations.push(op)
    filesMap.set(path, cur)
  }
  for (const t of ctx.tools) {
    const op = /write|edit|create|apply|patch/i.test(t.name) ? 'write' : /read|view|cat|open/i.test(t.name) ? 'read' : 'tool'
    if (t.file) addFile(maskSensitiveText(t.file), t.timestamp, op)
  }
  const files = [...filesMap.values()].sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0) || a.path.localeCompare(b.path))
  let contextTokens = ctx.contextTokens
  let contextSource = ctx.contextSource
  const lastReq = requests[requests.length - 1]
  if (lastReq && contextSource !== 'explicit') {
    contextTokens = lastReq.usage.total
    contextSource = 'estimated'
  } else if (contextSource !== 'explicit' && contextTokens === null) contextSource = 'unknown'
  const composition = buildComposition({ ...ctx, steps }, totals, contextTokens)
  const title = capExcerpt(ctx.title || (ctx.cwd ? basename(ctx.cwd) : ctx.agent && ctx.agent !== 'unknown' ? `${ctx.agent} session` : 'Imported session'), 160)
  const turns = Math.max(1, ctx.userTurns, ...ctx.steps.map((s) => s.turn || 1))
  return {
    sessionId: ctx.sessionId || `imported-${dayKey(ctx.createdAt ?? 0)}`,
    agent: ctx.agent && ctx.agent !== 'unknown' ? ctx.agent : 'generic',
    title,
    cwd: maskSensitiveText(ctx.cwd),
    folder: ctx.cwd ? basename(ctx.cwd) : '',
    branch: maskSensitiveText(ctx.branch),
    model: ctx.model,
    createdAt: ctx.createdAt,
    updatedAt: ctx.updatedAt ?? ctx.createdAt,
    messageCount: ctx.messageCount,
    running: ctx.running,
    source: 'import',
    requests,
    totals,
    costUsd: null,
    costPartial: false,
    cacheHitRate: null,
    toolTimeMs,
    tools: ctx.tools.map((t) => ({ ...t, ...(t.command ? { command: maskSensitiveText(t.command) } : {}), ...(t.file ? { file: maskSensitiveText(t.file) } : {}), inputExcerpt: capExcerpt(t.inputExcerpt, MAX_EXCERPT), outputExcerpt: capExcerpt(t.outputExcerpt, MAX_EXCERPT) })),
    files,
    commands: ctx.commands.filter((c) => c.command).map((c) => ({ ...c, command: maskSensitiveText(c.command), outputExcerpt: capExcerpt(c.outputExcerpt, MAX_EXCERPT) })),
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

function buildComposition(ctx, totals, contextTokens) {
  if (ctx.explicitComposition && ctx.explicitComposition.length) {
    const total = ctx.explicitComposition.reduce((n, p) => n + Math.max(0, p.tokens), 0)
    return {
      mode: 'snapshot',
      total,
      parts: ctx.explicitComposition.map((p) => ({ key: p.key, label: p.label || p.key, tokens: Math.max(0, p.tokens), pct: total > 0 ? (100 * p.tokens) / total : 0 })),
      note: 'Explicit snapshot recorded in the log.'
    }
  }
  const cats = new Map()
  for (const st of ctx.steps.slice(-80)) {
    const key = st.kind === 'reasoning' ? 'reasoning' : ['tool_call', 'tool_result', 'command'].includes(st.kind) ? 'tools' : st.role
    cats.set(key, (cats.get(key) || 0) + (st.excerpt ? st.excerpt.length : 0))
  }
  const sum = [...cats.values()].reduce((a, b) => a + b, 0)
  if (!sum) return { mode: 'unknown', parts: [], total: 0, note: 'No text or explicit snapshot recorded: composition is unknown.' }
  const scale = contextTokens && contextTokens > 0 ? contextTokens : totals.total
  const labels = { user: 'User', assistant: 'Assistant', reasoning: 'Reasoning', tools: 'Tools', system: 'System' }
  return {
    mode: 'estimate',
    total: scale || sum,
    parts: [...cats.entries()].sort((a, b) => b[1] - a[1]).map(([key, chars]) => ({ key, label: labels[key] || key, tokens: scale > 0 ? Math.round((chars / sum) * scale) : chars, pct: (100 * chars) / sum })),
    note: 'Estimated from the character distribution of recorded excerpts; not an explicit snapshot.'
  }
}

export function parseImportText(text, fileName = '', sourceHint = '') {
  const { records, errors } = readImportRecords(text)
  if (records.length > IMPORT_LIMITS.events) {
    return { ok: false, sessions: [], events: records.length, errors: [`Too many events: more than ${IMPORT_LIMITS.events} (limit ${IMPORT_LIMITS.events}).`] }
  }
  const contexts = new Map()
  const ordered = []
  let lastCtx = null
  const hint = String(sourceHint || '').toLowerCase()
  const fileUuid = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(fileName)?.[1] || ''
  for (const raw of records) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const r = raw
    const ts = pickTime(r.timestamp, r.time, r.ts, r.created_at, r.createdAt, r.startedAt, r.payload?.timestamp, r.data?.timestamp)
    let sid = sessionIdOf(r, '') || lastCtx?.sessionId || fileUuid || 'imported-1'
    let ctx = contexts.get(sid)
    if (!ctx) {
      ctx = newCtx(sid, hint || 'unknown')
      contexts.set(sid, ctx)
      ordered.push(ctx)
    }
    lastCtx = ctx
    if (ts !== null) touch(ctx, ts)
    const type = str(r.type)
    const payload = obj(r.payload ?? r.data)
    const claudeish = hint === 'claude' || ['assistant', 'user', 'system', 'summary'].includes(type) || (type === 'progress' && r.message)
    const codexish = hint === 'codex' || ['session_meta', 'turn_context', 'response_item', 'event_msg', 'token_usage_record'].includes(type) || ['token_count', 'task_started', 'task_complete', 'function_call', 'function_call_output'].includes(str(payload.type))
    if (codexish && !claudeish) {
      if (ctx.agent === 'unknown') ctx.agent = 'codex'
      handleCodex(ctx, r, ts)
    } else if (claudeish && !codexish) {
      if (ctx.agent === 'unknown') ctx.agent = 'claude'
      handleClaude(ctx, r, ts)
    }
    else if (hint === 'dsh' || hint === 'captain') {
      ctx.agent = hint
      handleGeneric(ctx, r, ts)
    } else {
      const t = `${str(r.agent)} ${str(r.source)} ${str(r.type)} ${str(r.event)}`.toLowerCase()
      if (/captain/.test(t)) ctx.agent = 'captain'
      else if (/dsh/.test(t)) ctx.agent = 'dsh'
      handleGeneric(ctx, r, ts)
    }
  }
  return {
    ok: records.length > 0,
    sessions: ordered.map((ctx, i) => {
      if (ctx.sessionId === 'imported-1' && ordered.length > 1) ctx.sessionId = `imported-${i + 1}`
      return finalize(ctx, fileName)
    }),
    events: records.length,
    errors
  }
}

/**
 * Parse a batch of imported files. `files`: [{ name, size, text }]. Returns all sessions or an error when
 * the batch exceeds the limits (12 files, 32 MiB each, 60,000 events in total).
 */
export function parseImportFiles(files) {
  const list = Array.isArray(files) ? files : []
  const errors = []
  if (!list.length) return { ok: false, sessions: [], errors: ['Choose one or more JSON/JSONL files to import.'], events: 0, files: 0 }
  if (list.length > IMPORT_LIMITS.files) errors.push(`Too many files: ${list.length} (limit ${IMPORT_LIMITS.files}).`)
  for (const f of list) {
    const size = typeof f.size === 'number' ? f.size : String(f.text ?? '').length
    if (size > IMPORT_LIMITS.bytes) errors.push(`${f.name || 'file'} is larger than 32 MiB.`)
  }
  if (errors.length) return { ok: false, sessions: [], errors, events: 0, files: list.length }
  const sessions = []
  let events = 0
  for (const f of list) {
    const parsed = parseImportText(f.text ?? '', f.name || '')
    events += parsed.events
    if (events > IMPORT_LIMITS.events) {
      return { ok: false, sessions: [], errors: [`Too many events: ${events} (limit ${IMPORT_LIMITS.events}).`], events, files: list.length }
    }
    if (!parsed.ok) {
      if (parsed.errors?.length) errors.push(...parsed.errors.map((e) => `${f.name || 'file'}: ${e}`))
      else errors.push(`${f.name || 'file'}: no JSON records found.`)
      continue
    }
    if (parsed.errors?.length) errors.push(...parsed.errors.map((e) => `${f.name || 'file'}: ${e}`))
    for (const s of parsed.sessions) sessions.push({ ...s, fileLabel: f.name || s.fileLabel })
  }
  return { ok: sessions.length > 0, sessions, errors, events, files: list.length }
}
