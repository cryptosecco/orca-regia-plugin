// Usage / Context Insights: synthetic Codex/Claude/DSH/Captain log parsing, usage aggregation, day
// attribution, heatmap, cost rates, unlinked folder matching, masking, limits, local session verification
// and worker batching/cache. No test reads the real home directory.
import { assert, test } from 'orca/testing'
import {
  USO_MAX_EVENTS,
  USO_MAX_EXCERPT,
  USO_HEADER_BYTES,
  addUsage,
  applyFolderMatches,
  buildComposition,
  buildHeatmap,
  buildTrend,
  cacheHitRate,
  createHistorySession,
  createLocalUsageSession,
  dailyBuckets,
  dayKey,
  estimateCost,
  filterUsageSessions,
  folderMatchKey,
  groupUnlinked,
  heatmapFromSessions,
  mergeUsageSessions,
  normalizeClaudeUsage,
  normalizeCodexUsage,
  normalizeGenericUsage,
  rangeDayKeys,
  summarizeUsage,
  usageDaTotale,
  type HostSession,
  type UsageSession
} from './uso'
import { matchCodexFolders, parseUsageLog, readLocalSession, readLogRecords, type LogFileDeps } from './usoLog'
import { capExcerpt, maskSensitiveText } from './usoPrivacy'

const NOW = new Date(2026, 5, 10, 12, 0, 0).getTime()
const UUID_A = '11111111-1111-4111-8111-111111111111'
const UUID_B = '22222222-2222-4222-8222-222222222222'
const DAY = 24 * 60 * 60 * 1000

const codexLog = () =>
  [
    JSON.stringify({ timestamp: '2026-06-10T09:00:00.000Z', type: 'session_meta', payload: { id: UUID_A, timestamp: '2026-06-10T09:00:00.000Z', cwd: '/Users/alice/projects/demo', git: { branch: 'main' } } }),
    JSON.stringify({ timestamp: '2026-06-10T09:00:01.000Z', type: 'turn_context', payload: { model: 'gpt-5-codex', cwd: '/Users/alice/projects/demo' } }),
    JSON.stringify({ timestamp: '2026-06-10T09:00:02.000Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Fix the failing test' }] } }),
    JSON.stringify({ timestamp: '2026-06-10T09:00:03.000Z', type: 'response_item', payload: { type: 'reasoning', summary: [{ type: 'summary_text', text: 'Look at the test output first.' }] } }),
    JSON.stringify({ timestamp: '2026-06-10T09:00:04.000Z', type: 'response_item', payload: { type: 'function_call', name: 'shell', arguments: JSON.stringify({ command: ['npm', 'test'], workdir: '/Users/alice/projects/demo' }), call_id: 'call_1' } }),
    JSON.stringify({ timestamp: '2026-06-10T09:00:06.500Z', type: 'response_item', payload: { type: 'function_call_output', call_id: 'call_1', output: 'exit code 1\nTests failed' } }),
    JSON.stringify({ timestamp: '2026-06-10T09:00:07.000Z', type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'I will update the failing assertion.' }] } }),
    JSON.stringify({
      timestamp: '2026-06-10T09:00:08.000Z',
      type: 'token_usage_record',
      model: 'gpt-5-codex',
      usage: { input_tokens: 1000, cached_input_tokens: 600, output_tokens: 200, reasoning_output_tokens: 50, total_tokens: 1200 }
    }),
    JSON.stringify({
      timestamp: '2026-06-10T09:00:09.000Z',
      type: 'event_msg',
      payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 1000, cached_input_tokens: 600, output_tokens: 200, total_tokens: 1200 }, last_token_usage: { input_tokens: 1000, cached_input_tokens: 600, output_tokens: 200, reasoning_output_tokens: 50, total_tokens: 1200 }, model_context_window: 258400 } }
    }),
    JSON.stringify({ timestamp: '2026-06-10T09:00:10.000Z', type: 'event_msg', payload: { type: 'task_complete', last_agent_message: 'Fixed.' } })
  ].join('\n')

const claudeLog = () =>
  [
    JSON.stringify({ type: 'user', sessionId: UUID_B, cwd: '/home/alice/work/app', gitBranch: 'feature/x', timestamp: '2026-06-09T10:00:00.000Z', message: { role: 'user', content: 'Add a cache' } }),
    JSON.stringify({
      type: 'assistant',
      sessionId: UUID_B,
      timestamp: '2026-06-09T10:00:05.000Z',
      message: {
        id: 'msg_1',
        role: 'assistant',
        model: 'claude-sonnet-4-20250514',
        content: [{ type: 'text', text: 'I will inspect the file.' }, { type: 'tool_use', id: 'toolu_1', name: 'Read', input: { file_path: '/home/alice/work/app/cache.ts' } }],
        usage: { input_tokens: 100, cache_read_input_tokens: 200, cache_creation_input_tokens: 50, output_tokens: 40 }
      }
    }),
    JSON.stringify({
      type: 'assistant',
      sessionId: UUID_B,
      timestamp: '2026-06-09T10:00:05.100Z',
      message: { id: 'msg_1', role: 'assistant', model: 'claude-sonnet-4-20250514', content: [{ type: 'thinking', thinking: 'Check the test runner.' }], usage: { input_tokens: 100, cache_read_input_tokens: 200, cache_creation_input_tokens: 50, output_tokens: 40 } }
    }),
    JSON.stringify({ type: 'user', sessionId: UUID_B, timestamp: '2026-06-09T10:00:06.000Z', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: 'export const cache = new Map()' }] } }),
    JSON.stringify({
      type: 'assistant',
      sessionId: UUID_B,
      timestamp: '2026-06-09T10:00:09.000Z',
      message: {
        id: 'msg_2',
        role: 'assistant',
        model: 'claude-sonnet-4-20250514',
        content: [{ type: 'tool_use', id: 'toolu_2', name: 'Bash', input: { command: 'npm test' } }, { type: 'text', text: 'Done.' }],
        usage: { input_tokens: 30, cache_read_input_tokens: 300, cache_creation_input_tokens: 0, output_tokens: 20 }
      }
    }),
    JSON.stringify({ type: 'summary', sessionId: UUID_B, timestamp: '2026-06-09T10:00:12.000Z', summary: 'Compacted earlier work' })
  ].join('\n')

const RATES = { inputPerM: 3, outputPerM: 15 }

function fakeFs(files: Record<string, string>, opts: { maxHead?: number } = {}): { deps: LogFileDeps; reads: { path: string; max: number; head: boolean }[] } {
  const dirs = new Map<string, string[]>()
  for (const path of Object.keys(files)) {
    const parts = path.split('/')
    for (let i = 1; i < parts.length; i += 1) {
      const dir = parts.slice(0, i).join('/')
      const name = parts[i]
      const list = dirs.get(dir) ?? []
      if (!list.includes(name)) list.push(name)
      dirs.set(dir, list)
    }
  }
  const enc = new TextEncoder()
  const reads: { path: string; max: number; head: boolean }[] = []
  const deps: LogFileDeps = {
    casa: '/home/demo',
    elenca: async (dir) => {
      const list = dirs.get(dir)
      if (!list) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
      return list
    },
    leggiByte: async (path, max) => {
      reads.push({ path, max, head: false })
      const text = files[path]
      if (text === undefined) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
      const bytes = enc.encode(text)
      if (bytes.length > max) throw new Error('file too large or not a regular file')
      return bytes
    },
    leggiTesta: async (path, max) => {
      reads.push({ path, max, head: true })
      const text = files[path]
      if (text === undefined) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
      return enc.encode(text).slice(0, max)
    },
    stato: async (path) => {
      const text = files[path]
      if (text === undefined) throw new Error('ENOENT')
      return { file: true, byte: enc.encode(text).length, modificato: 0 }
    }
  }
  return { deps, reads }
}

const dayPath = (ms: number): string => {
  const d = new Date(ms)
  return `${String(d.getFullYear())}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`
}

test('Codex JSONL: session_meta, tool pairing, usage, context window, cost and masking', () => {
  const parsed = parseUsageLog(codexLog(), { rates: RATES, fileName: 'rollout-2026-06-10.jsonl', sourceHint: 'codex' })
  assert.equal(parsed.ok, true)
  assert.equal(parsed.sessions.length, 1)
  const s = parsed.sessions[0]
  assert.equal(s.sessionId, UUID_A)
  assert.equal(s.agent, 'codex')
  assert.equal(s.title, 'Fix the failing test')
  assert.equal(s.folder, 'demo')
  assert.equal(s.cwd, '/Users/[user]/projects/demo', 'home folder name is masked')
  assert.equal(s.branch, 'main')
  assert.equal(s.model, 'gpt-5-codex')
  assert.equal(s.totals.otherInput, 400)
  assert.equal(s.totals.cachedInput, 600)
  assert.equal(s.totals.output, 200)
  assert.equal(s.totals.reasoning, 50)
  assert.equal(s.totals.total, 1200)
  assert.equal(s.requests.length, 1, 'token_count is not double counted next to token_usage_record')
  assert.equal(s.costUsd, 0.006, '(1000*3 + 200*15) / 1e6')
  assert.equal(Math.round((s.cacheHitRate || 0) * 1000), 600)
  assert.equal(s.tools.length, 1)
  assert.equal(s.tools[0].name, 'shell')
  assert.equal(s.tools[0].durationMs, 2500)
  assert.equal(s.tools[0].command, 'npm test')
  assert.equal(s.tools[0].status, 'error')
  assert.equal(s.toolTimeMs, 2500)
  assert.equal(s.commands.length, 1)
  assert.equal(s.commands[0].command, 'npm test')
  assert.equal(s.contextWindow, 258400)
  assert.ok(s.contextTokens === 1200 && s.contextSource === 'estimated')
  assert.ok(s.steps.some((x) => x.kind === 'message' && x.role === 'assistant'))
  assert.ok(s.steps.some((x) => x.kind === 'reasoning'))
  assert.ok(s.steps.some((x) => x.kind === 'tool_call'))
  assert.ok(s.steps.some((x) => x.kind === 'tool_result'))
  assert.equal(s.turns, 1)
  assert.equal(s.source, 'local')
})

test('Claude JSONL: message usage dedupe, cache accounting, tool pairing, summary context event', () => {
  const parsed = parseUsageLog(claudeLog(), { rates: RATES, fileName: `${UUID_B}.jsonl`, sourceHint: 'claude' })
  assert.equal(parsed.ok, true)
  const s = parsed.sessions[0]
  assert.equal(s.sessionId, UUID_B)
  assert.equal(s.agent, 'claude')
  assert.equal(s.title, 'Add a cache')
  assert.equal(s.branch, 'feature/x')
  assert.equal(s.requests.length, 2, 'repeated assistant lines with the same message.id count once')
  assert.equal(s.totals.otherInput, 130)
  assert.equal(s.totals.cachedInput, 500)
  assert.equal(s.totals.cacheWrite, 50)
  assert.equal(s.totals.output, 60)
  assert.equal(s.totals.total, 740)
  assert.equal(s.tools.length, 2)
  assert.equal(s.tools.find((t) => t.name === 'Read')?.durationMs, 1000)
  assert.equal(s.files.length, 1)
  assert.ok(s.files[0].path.includes('/home/[user]/work/app/cache.ts'))
  assert.equal(s.commands.length, 1)
  assert.equal(s.commands[0].command, 'npm test')
  assert.ok(s.contextEvents.some((c) => c.kind === 'summary'))
  assert.ok(s.costUsd !== null)
  assert.equal(s.steps.filter((x) => x.kind === 'message' && x.role === 'assistant').length, 2)
  assert.equal(s.turns, 1)
  assert.equal(s.contextSource, 'estimated')
  assert.equal(s.composition.mode, 'estimate')
})

test('DSH events and Captain trace fields parse generically with explicit composition', () => {
  const dsh = [
    JSON.stringify({ session_id: 'dsh-1', type: 'user_message', timestamp: '2026-06-08T10:00:00Z', role: 'user', text: 'Summarize the repo', model: 'deepseek' }),
    JSON.stringify({
      session_id: 'dsh-1',
      type: 'llm.response',
      timestamp: '2026-06-08T10:00:05Z',
      model: 'deepseek',
      usage: { prompt_tokens: 500, cached_input_tokens: 200, completion_tokens: 100, reasoning_tokens: 20 },
      text: 'Here is the summary.'
    }),
    JSON.stringify({ session_id: 'dsh-1', type: 'context.snapshot', timestamp: '2026-06-08T10:00:06Z', context_window: 64000, context_tokens: 900, composition: [{ key: 'system', tokens: 300 }, { key: 'user', tokens: 400 }, { key: 'assistant', tokens: 200 }] })
  ].join('\n')
  const parsed = parseUsageLog(dsh, { rates: RATES, sourceHint: 'dsh' })
  assert.equal(parsed.ok, true)
  const s = parsed.sessions[0]
  assert.equal(s.agent, 'dsh')
  assert.equal(s.sessionId, 'dsh-1')
  assert.equal(s.requests.length, 1)
  assert.equal(s.totals.otherInput, 300)
  assert.equal(s.totals.cachedInput, 200)
  assert.equal(s.totals.output, 100)
  assert.equal(s.totals.reasoning, 20)
  assert.equal(s.contextWindow, 64000)
  assert.equal(s.contextTokens, 900)
  assert.equal(s.contextSource, 'explicit')
  assert.equal(s.composition.mode, 'snapshot')
  assert.equal(s.composition.parts.length, 3)
  const captain = JSON.stringify({ trace_id: 'cap-1', event: 'tool.call', timestamp: '2026-06-08T11:00:00Z', tool_name: 'shell', arguments: { command: 'ls' }, call_id: 'c1' }) + '\n' + JSON.stringify({ trace_id: 'cap-1', event: 'tool.result', timestamp: '2026-06-08T11:00:02Z', call_id: 'c1', output: 'ok', usage: { inputTokens: 10, outputTokens: 5 } })
  const p2 = parseUsageLog(captain, { sourceHint: 'captain' })
  assert.equal(p2.sessions[0].agent, 'captain')
  assert.equal(p2.sessions[0].tools.length, 1)
  assert.equal(p2.sessions[0].tools[0].durationMs, 2000)
  assert.equal(p2.sessions[0].totals.total, 15)
})

test('usage normalization, cache hit rate and rate-based cost estimation with unknown values', () => {
  const c = normalizeCodexUsage({ input_tokens: 1000, cached_input_tokens: 700, output_tokens: 100, total_tokens: 1100 })
  assert.deepEqual([c.otherInput, c.cachedInput, c.output, c.total], [300, 700, 100, 1100])
  assert.equal(cacheHitRate(c), 0.7)
  assert.equal(estimateCost(c, { inputPerM: 2, outputPerM: 10 }), 0.003)
  assert.equal(estimateCost(c, { inputPerM: 0, outputPerM: 0 }), null, 'rates not configured stay unknown')
  assert.equal(estimateCost(c, { inputPerM: 2, outputPerM: 0 }), null)
  const unknown = normalizeClaudeUsage({ input_tokens: 100 })
  assert.equal(unknown.outputKnown, false)
  assert.equal(estimateCost(unknown, RATES), null, 'missing output is not billed')
  const host = usageDaTotale(5000)
  assert.equal(host.total, 5000)
  assert.equal(host.breakdownKnown, false)
  assert.equal(estimateCost(host, RATES), null, 'host summaries show — for cost')
  const generic = normalizeGenericUsage({ promptTokens: 100, cachedInputTokens: 40, completionTokens: 20 })
  assert.equal(generic.otherInput, 60)
  assert.equal(generic.cachedInput, 40)
  assert.equal(generic.total, 120)
})

test('daily attribution separates host last-active day from local request-time buckets; merge dedupes', () => {
  const host: HostSession[] = [
    { sessionId: UUID_A, agent: 'codex', title: 'Host summary', workspaceId: 'ws1', hostId: 'local', branch: 'main', createdAt: NOW - 4 * DAY, updatedAt: NOW, messageCount: 4, totalTokens: 5000, running: false },
    { sessionId: 'old-host', agent: 'claude', title: 'Yesterday', workspaceId: null, hostId: 'local', branch: null, createdAt: NOW - 2 * DAY, updatedAt: NOW - DAY, messageCount: 2, totalTokens: 3000, running: false }
  ]
  const parsed = parseUsageLog(codexLog(), { rates: RATES, sourceHint: 'codex', fileName: `${UUID_A}.jsonl` }).sessions[0]
  const localSession = createLocalUsageSession(parsed, { hostId: 'local' })
  const merged = mergeUsageSessions(host.map((h) => createHistorySession(h, h.sessionId === UUID_A ? 'Demo' : '')), [localSession])
  assert.equal(merged.length, 2, 'same session on local host is merged, not duplicated')
  const both = merged.find((s) => s.sessionId === UUID_A)!
  assert.equal(both.source, 'both')
  assert.equal(both.dayAttribution, 'requestTime')
  assert.equal(both.workspaceName, 'Demo')
  const days = dailyBuckets(merged, NOW, 7)
  const today = days.find((d) => d.date === dayKey(NOW))!
  const yesterday = days.find((d) => d.date === dayKey(NOW - DAY))!
  assert.equal(today.localTokens, 1200, 'local detail attributed to request time (UTC morning is local evening same day)')
  assert.equal(today.historyTokens, 0)
  assert.equal(yesterday.historyTokens, 3000, 'host-only summary attributed to last active day')
  const hm = heatmapFromSessions(merged, NOW, 8)
  assert.equal(hm.cells.length, 56)
  assert.ok(hm.max >= 3000)
  assert.ok(hm.cells.some((c) => c.tokens > 0 && c.level > 0))
  assert.equal(rangeDayKeys(NOW, '7d').length, 7)
  const filtered = filterUsageSessions(merged, { range: 'today', sort: 'usage' }, NOW)
  assert.equal(filtered.length, 1)
  assert.equal(filtered[0].sessionId, UUID_A)
  const sum = summarizeUsage(merged)
  assert.equal(sum.sessions, 2)
  assert.equal(sum.totalTokens, 4200)
})

test('trend series supports steps/turns and total/change with capped excerpts, composition snapshot vs fallback', () => {
  const parsed = parseUsageLog(claudeLog(), { rates: RATES, sourceHint: 'claude' }).sessions[0]
  const stepTotal = buildTrend(parsed, 'step', 'total')
  const stepDelta = buildTrend(parsed, 'step', 'change')
  assert.ok(stepTotal.length >= 4)
  assert.equal(stepTotal.at(-1)!.total, parsed.totals.total)
  assert.ok(stepDelta.some((p) => p.delta > 0))
  const turnTotal = buildTrend(parsed, 'turn', 'total')
  assert.equal(turnTotal.length, parsed.turns)
  assert.equal(turnTotal.at(-1)!.total, parsed.totals.total)
  assert.ok(stepTotal.every((p) => p.excerpt.length <= USO_MAX_EXCERPT))
  const explicit = buildComposition({ ...parsed, explicitComposition: [{ key: 'user', tokens: 100 }, { key: 'assistant', tokens: 300 }], contextTokens: 400, contextWindow: 1000, contextSource: 'explicit' })
  assert.equal(explicit.mode, 'snapshot')
  assert.equal(explicit.total, 400)
  const estimate = buildComposition({ ...parsed, explicitComposition: null, contextTokens: 1000, contextWindow: 2000, contextSource: 'estimated' })
  assert.equal(estimate.mode, 'estimate')
  assert.ok(estimate.parts.length > 0)
})

test('unlinked sessions group by agent, and folder matches form a temporary grouping without touching Orca', () => {
  const sessions: UsageSession[] = [
    { key: 'local::a', sessionId: 'a', agent: 'codex', title: 'A', workspaceId: null, workspaceName: '', hostId: 'local', hostLabel: 'This computer', branch: null, createdAt: NOW, updatedAt: NOW, messageCount: 1, totalTokens: 100, running: false, source: 'host', dayAttribution: 'lastActive', contextTokens: null, contextWindow: null, costUsd: null, cacheHitRate: null, requests: 0, tools: 0 },
    { key: 'local::b', sessionId: 'b', agent: 'codex', title: 'B', workspaceId: null, workspaceName: '', hostId: 'local', hostLabel: 'This computer', branch: null, createdAt: NOW, updatedAt: NOW, messageCount: 1, totalTokens: 50, running: false, source: 'host', dayAttribution: 'lastActive', contextTokens: null, contextWindow: null, costUsd: null, cacheHitRate: null, requests: 0, tools: 0 },
    { key: 'local::c', sessionId: 'c', agent: 'claude', title: 'C', workspaceId: 'w', workspaceName: 'Demo', hostId: 'local', hostLabel: 'This computer', branch: null, createdAt: NOW, updatedAt: NOW, messageCount: 1, totalTokens: 10, running: false, source: 'host', dayAttribution: 'lastActive', contextTokens: null, contextWindow: null, costUsd: null, cacheHitRate: null, requests: 0, tools: 0 }
  ]
  const before = groupUnlinked(sessions)
  assert.equal(before.linked.length, 1)
  assert.equal(before.groups.length, 1)
  assert.equal(before.groups[0].kind, 'agent')
  assert.equal(before.groups[0].label, 'codex')
  const matches = { a: { folder: 'demo-app', key: folderMatchKey('demo-app') }, b: { folder: 'demo-app', key: folderMatchKey('demo-app') } }
  const after = applyFolderMatches(sessions, matches)
  const grouped = groupUnlinked(after)
  assert.equal(grouped.groups.length, 1)
  assert.equal(grouped.groups[0].kind, 'folder')
  assert.equal(grouped.groups[0].label, 'demo-app')
  assert.equal(grouped.groups[0].sessions.length, 2)
  assert.equal(sessions[0].matchedFolder, undefined, 'original list is not mutated')
})

test('masking removes common credentials and home folder names; excerpts are capped at 3000 chars', () => {
  const fakeKey = 'sk-ant-api03-' + 'abcdefghijklmnopqrstuvwxyz'
  const fakeGitHub = 'ghp_' + 'abcdefghijklmnopqrstuvwxyz1234'
  const fakeBearer = 'abcdefghijklmnopqrstuvwxyz'
  const fakePassKey = 'pass' + 'word'
  const fakePassValue = 'hunter' + '2'
  const text = `token ${fakeKey} ${fakeGitHub} Bearer ${fakeBearer} ${fakePassKey}=${fakePassValue} /Users/alice/work /home/bob/app C:\\Users\\carol\\x`
  const masked = maskSensitiveText(text)
  for (const secret of [fakeKey, fakeGitHub, fakeBearer, fakePassValue, '/Users/alice', '/home/bob', 'C:\\Users\\carol']) {
    assert.ok(!masked.includes(secret), `still contains ${secret}: ${masked}`)
  }
  assert.ok(masked.includes('/Users/[user]'))
  const long = 'a'.repeat(5000)
  const capped = capExcerpt(long)
  assert.equal(capped.length, USO_MAX_EXCERPT)
  assert.ok(capped.endsWith('…'))
  const parsed = parseUsageLog(codexLog(), { rates: RATES, sourceHint: 'codex' }).sessions[0]
  assert.ok(parsed.steps.every((s) => s.excerpt.length <= USO_MAX_EXCERPT))
})

test('local log discovery verifies the session id, respects limits, and reads only 64 KiB for folder matches', async () => {
  const head = codexLog().split('\n').slice(0, 2).join('\n') + '\n'
  const path = `/home/demo/.codex/sessions/${dayPath(NOW)}/rollout-2026-06-10-${UUID_A}.jsonl`
  const fsx = fakeFs({ [path]: codexLog() })
  const found = await readLocalSession({ deps: fsx.deps, sessionId: UUID_A, agent: 'codex', createdAt: NOW, updatedAt: NOW, rates: RATES, now: NOW })
  assert.equal(found.ok, true)
  assert.equal(found.source, 'codex')
  assert.equal(found.session?.sessionId, UUID_A)
  assert.ok(found.session?.costUsd !== null)
  // Wrong session id must not return data.
  const wrong = await readLocalSession({ deps: fsx.deps, sessionId: UUID_B, agent: 'codex', createdAt: NOW, updatedAt: NOW, now: NOW })
  assert.equal(wrong.ok, false)
  // Not a UUID: rejected before any filesystem access.
  const bad = await readLocalSession({ deps: fsx.deps, sessionId: '../../etc/passwd', agent: 'codex', now: NOW })
  assert.equal(bad.ok, false)
  // Folder matching reads only the header (max 64 KiB) and returns a temporary folder key.
  const headers = fakeFs({ [path]: head })
  const matched = await matchCodexFolders({ deps: headers.deps, sessions: [{ sessionId: UUID_A, agent: 'codex', createdAt: NOW, updatedAt: NOW }], now: NOW })
  assert.equal(matched.matches[UUID_A]?.folder, 'demo')
  assert.equal(matched.matches[UUID_A]?.key, folderMatchKey('demo'))
  assert.ok(headers.reads.every((r) => r.head && r.max <= USO_HEADER_BYTES))
  // Claude exact filename.
  const cpath = `/home/demo/.claude/projects/-home-alice-work-app/${UUID_B}.jsonl`
  const cfs = fakeFs({ [cpath]: claudeLog() })
  const claude = await readLocalSession({ deps: cfs.deps, sessionId: UUID_B, agent: 'claude', createdAt: NOW, updatedAt: NOW, rates: RATES, now: NOW })
  assert.equal(claude.ok, true)
  assert.equal(claude.source, 'claude')
  assert.equal(claude.session?.sessionId, UUID_B)
  // Oversized file is refused with a pointer to manual import.
  const big = fakeFs({ [path]: codexLog() })
  big.deps.leggiByte = async () => {
    throw new Error('file too large or not a regular file')
  }
  const failed = await readLocalSession({ deps: big.deps, sessionId: UUID_A, agent: 'codex', createdAt: NOW, updatedAt: NOW, now: NOW })
  assert.equal(failed.ok, false)
  assert.match(failed.error || '', /too large|Could not read/)
})

test('event and import limits: 60,000 events maximum, 3,000 char excerpts, JSONL parser stays bounded', () => {
  const many = Array.from({ length: USO_MAX_EVENTS + 2 }, (_, i) => JSON.stringify({ type: 'user', sessionId: UUID_A, timestamp: new Date(NOW + i).toISOString(), message: { role: 'user', content: `m${i}` } })).join('\n')
  const set = readLogRecords(many)
  assert.equal(set.limited, true)
  assert.equal(set.records.length, USO_MAX_EVENTS)
  const parsed = parseUsageLog(many)
  assert.equal(parsed.ok, false)
  assert.equal(parsed.limited, true)
  // DSH fallback when there are no explicit steps: composition stays unknown or estimated, never fabricated.
  const empty = parseUsageLog(JSON.stringify({ session_id: 'empty', type: 'note', timestamp: new Date(NOW).toISOString() }))
  assert.equal(empty.ok, true)
  assert.equal(empty.sessions[0].composition.mode, 'unknown')
})

test('unlinked Codex folder match reads the header from the date folder and never modifies Orca projects', async () => {
  const path = `/home/demo/.codex/sessions/${dayPath(NOW)}/rollout-2026-06-10-${UUID_A}.jsonl`
  const fsx = fakeFs({ [path]: codexLog() })
  const res = await matchCodexFolders({ deps: fsx.deps, sessions: [{ sessionId: UUID_A, agent: 'codex', createdAt: NOW, updatedAt: NOW }, { sessionId: 'not-a-uuid', agent: 'codex' }], now: NOW })
  assert.equal(res.checked, 1)
  assert.equal(res.matches[UUID_A].folder, 'demo')
  assert.equal(res.matches[UUID_A].key, 'folder:demo')
})
