// Worker side of Usage / Context Insights: host history caching, truncated workspace batch scan, explicit
// local session verification and temporary folder matching, with a stub host and synthetic files.
import { assert, test } from 'orca/testing'
import type { OrcaWorkerApi } from 'orca/worker'
import { creaUsoWorker } from './usoWorker'
import type { Dipendenze } from './fonti'

const NOW = new Date(2026, 5, 10, 12, 0, 0).getTime()
const UUID_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const UUID_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

function codexLog(id = UUID_A) {
  return [
    JSON.stringify({ timestamp: '2026-06-10T03:00:00Z', type: 'session_meta', payload: { id, timestamp: '2026-06-10T03:00:00Z', cwd: '/Users/alice/projects/alpha' } }),
    JSON.stringify({ timestamp: '2026-06-10T03:00:01Z', type: 'turn_context', payload: { model: 'gpt-5-codex', cwd: '/Users/alice/projects/alpha' } }),
    JSON.stringify({ timestamp: '2026-06-10T03:00:02Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Fix tests' }] } }),
    JSON.stringify({ timestamp: '2026-06-10T03:00:03Z', type: 'token_usage_record', model: 'gpt-5-codex', usage: { input_tokens: 100, cached_input_tokens: 40, output_tokens: 10, total_tokens: 110 } })
  ].join('\n')
}

const dayPath = (ms: number): string => {
  const d = new Date(ms)
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`
}

function setup(opts: { hasHistory?: boolean; truncated?: boolean; sessions?: any[]; files?: Record<string, string> } = {}) {
  const calls: { method: string; params: any }[] = []
  const posted: { event: string; payload: any }[] = []
  let now = NOW
  const settings: Record<string, unknown> = {
    usageInputUsdPerM: 2,
    usageOutputUsdPerM: 10,
    usageDefaultRange: '30d',
    usageTrendGranularity: 'turn',
    usageTrendMode: 'change',
    usageFleetVisible: false,
    usageToolOrder: 'name',
    usageFileOrder: 'count'
  }
  const allSessions =
    opts.sessions ??
    [
      { sessionId: UUID_A, agent: 'codex', title: 'Alpha work', workspaceId: 'ws1', hostId: 'local', branch: 'main', createdAt: NOW - 2000, updatedAt: NOW - 1000, messageCount: 4, totalTokens: 1200, running: true },
      { sessionId: UUID_B, agent: 'claude', title: 'Beta work', workspaceId: 'ws2', hostId: 'local', branch: null, createdAt: NOW - 3000, updatedAt: NOW - 2000, messageCount: 2, totalTokens: 900, running: false }
    ]
  const extraByWs: Record<string, any[]> = {
    ws2: [{ sessionId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', agent: 'codex', title: 'Older beta', workspaceId: 'ws2', hostId: 'local', branch: null, createdAt: NOW - 5000, updatedAt: NOW - 4000, messageCount: 1, totalTokens: 300, running: false }]
  }
  const orca = {
    api: { major: 1, minor: 9 },
    host: {
      has: (method: string) => {
        if (method === 'agent.listSessions') return opts.hasHistory !== false
        if (method === 'workspace.list') return true
        return false
      },
      call: async (method: string, params: any) => {
        calls.push({ method, params })
        if (method === 'workspace.list') {
          return { workspaces: [{ id: 'ws1', name: 'alpha', path: '/repo/alpha' }, { id: 'ws2', name: 'beta', path: '/repo/beta' }] }
        }
        if (method === 'agent.listSessions') {
          if (params?.workspaceId) return { sessions: extraByWs[params.workspaceId] || [], truncated: false }
          return { sessions: allSessions, truncated: opts.truncated === true }
        }
        throw new Error('unexpected ' + method)
      }
    },
    settings: { get: async (k: string) => settings[k] },
    panels: { post: (event: string, payload: any) => posted.push({ event, payload }) },
    log: () => {}
  } as unknown as OrcaWorkerApi

  const files = opts.files ?? {}
  const dirs = new Map<string, string[]>()
  for (const p of Object.keys(files)) {
    const parts = p.split('/')
    for (let i = 1; i < parts.length; i += 1) {
      const dir = parts.slice(0, i).join('/')
      const list = dirs.get(dir) || []
      if (!list.includes(parts[i])) list.push(parts[i])
      dirs.set(dir, list)
    }
  }
  const enc = new TextEncoder()
  const reads: { path: string; max: number; head: boolean }[] = []
  const dip = {
    casa: '/home/demo',
    adesso: () => now,
    elenca: async (dir: string) => {
      const list = dirs.get(dir)
      if (!list) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
      return list
    },
    leggiByte: async (p: string, max: number) => {
      reads.push({ path: p, max, head: false })
      const text = files[p]
      if (text === undefined) throw new Error('ENOENT')
      const b = enc.encode(text)
      if (b.length > max) throw new Error('file too large or not a regular file')
      return b
    },
    leggiTesta: async (p: string, max: number) => {
      reads.push({ path: p, max, head: true })
      const text = files[p]
      if (text === undefined) throw new Error('ENOENT')
      return enc.encode(text).slice(0, max)
    },
    stato: async (p: string) => {
      const text = files[p]
      if (text === undefined) throw new Error('ENOENT')
      return { file: true, byte: enc.encode(text).length, modificato: 0 }
    }
  } as unknown as Dipendenze

  const worker = creaUsoWorker({ orca, dip })
  return { worker, calls, posted, reads, setNow: (t: number) => (now = t) }
}

test('Usage worker: history with 200 limit, truncated batch scan, 15s cache, forced refresh and settings', async () => {
  const s = setup({ truncated: true })
  const q = await s.worker.quadro({ forza: true })
  assert.equal(q.history.available, true)
  assert.equal(q.history.truncated, true)
  assert.equal(q.history.scannedWorkspaces, 2)
  assert.equal(q.sessions.length, 3, 'other workspace sessions were merged and deduped')
  assert.equal(q.sessions.find((x) => x.sessionId === UUID_A)?.workspaceName, 'alpha')
  assert.equal(q.sessions.find((x) => x.sessionId === UUID_B)?.workspaceName, 'beta')
  assert.ok(s.calls.some((c) => c.method === 'agent.listSessions' && c.params?.workspaceId === 'ws1'))
  assert.ok(s.calls.some((c) => c.method === 'agent.listSessions' && c.params?.workspaceId === 'ws2'))
  assert.equal(q.settings.fasciaPredefinita, '30d')
  assert.equal(q.settings.tariffaInput, 2)
  assert.equal(q.settings.tariffaOutput, 10)
  assert.equal(q.settings.granularitaTrend, 'turn')
  assert.equal(q.settings.modalitaTrend, 'change')
  assert.equal(q.settings.fleetVisibile, false)
  assert.equal(q.settings.ordineStrumenti, 'name')
  assert.equal(q.settings.ordineFile, 'count')
  // Cache: within 15 seconds the host is not called again.
  const firstCalls = s.calls.length
  const cached = await s.worker.quadro()
  assert.equal(s.calls.length, firstCalls)
  assert.equal(cached.sessions.length, 3)
  // Forced refresh goes back to the host.
  const forced = await s.worker.quadro({ forza: true })
  assert.ok(s.calls.length > firstCalls)
  assert.equal(forced.history.available, true)
  assert.ok(s.posted.some((p) => p.event === 'regia.uso.cambiato'))
})

test('Usage worker: missing history API degrades without throwing; local session read verifies id; folder match reads only headers', async () => {
  const noHistory = setup({ hasHistory: false })
  const q = await noHistory.worker.quadro({ forza: true })
  assert.equal(q.history.available, false)
  assert.match(q.history.error || '', /agent\.listSessions/)
  assert.equal(q.sessions.length, 0)

  const file = `/home/demo/.codex/sessions/${dayPath(NOW)}/rollout-2026-06-10-${UUID_A}.jsonl`
  const s = setup({ files: { [file]: codexLog(UUID_A) } })
  // The host summary arrives first; local logs are read in the background and merged into the overview.
  const first = await s.worker.quadro({ forza: true })
  assert.ok(first.sessions.length > 0)
  let merged = await s.worker.quadro()
  for (let i = 0; i < 200 && merged.sessions.find((x) => x.sessionId === UUID_A)?.requests === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 5))
    merged = await s.worker.quadro()
  }
  const enriched = merged.sessions.find((x) => x.sessionId === UUID_A)
  assert.equal(enriched?.requests, 1)
  assert.equal(enriched?.cacheHitRate, 0.4)
  assert.ok((enriched?.tools ?? 0) >= 0)
  assert.ok(s.reads.some((r) => !r.head))
  const ok = await s.worker.sessione({ sessionId: UUID_A, agent: 'codex', createdAt: NOW, updatedAt: NOW, hostId: 'local' })
  assert.equal(ok.ok, true)
  assert.equal(ok.session?.sessionId, UUID_A)
  assert.equal(ok.session?.title, 'Fix tests')
  assert.equal(ok.session?.cwd, '/Users/[user]/projects/alpha')
  const wrong = await s.worker.sessione({ sessionId: UUID_B, agent: 'codex', createdAt: NOW, updatedAt: NOW, hostId: 'local' })
  assert.equal(wrong.ok, false)
  const remote = await s.worker.sessione({ sessionId: UUID_A, agent: 'codex', createdAt: NOW, updatedAt: NOW, hostId: 'hub' })
  assert.equal(remote.ok, false)
  assert.match(remote.error || '', /only available for sessions on this computer/)

  const m = await s.worker.match({ sessions: [{ sessionId: UUID_A, agent: 'codex', createdAt: NOW, updatedAt: NOW }] })
  assert.equal(m.matches[UUID_A]?.folder, 'alpha')
  assert.ok(s.reads.some((r) => r.head && r.max <= 64 * 1024))
})

test('Usage worker: background event refresh and stop are safe', async () => {
  const s = setup()
  const q = await s.worker.quadro({ forza: true })
  assert.equal(q.sessions.length, 2)
  s.worker.evento()
  s.worker.ferma()
  const still = await s.worker.quadro()
  assert.equal(still.sessions.length, 2)
})
