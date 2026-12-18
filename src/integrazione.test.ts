// Integrazione worker: lettura sessioni/Run da una CLI finta, persistenza `review-store-v1`,
// azioni esplicite (agent send / orchestration reply / send), pulizia, scansione con notifiche
// deduplicate, Doctor e barra di stato.
import { afterEach, assert, mockHost, mountWorker, test } from 'orca/testing'
import { BOTS, HOME, demoCli, demoHomes } from '../demo/demo.mjs'
import { avvia, deactivate } from './worker'
import type { Dipendenze } from './fonti'

const NOW = Date.UTC(2026, 5, 10, 12, 0, 0)
const CHAT_ID = 'c0000000-0000-4000-8000-000000000001'
const RUN_ID = 'run_1'

function fixture() {
  return {
    agents: [
      {
        orcaSessionId: CHAT_ID,
        kind: 'chat',
        agent: 'claude',
        state: 'done',
        worktreeId: 'wt_alpha',
        workspace: 'alpha',
        repo: 'alpha',
        paneKey: 'pane_1',
        title: 'Fix the build',
        lastAssistantMessage: 'All tests pass.',
        updatedAt: NOW
      }
    ],
    worktrees: [
      {
        worktreeId: 'wt_alpha',
        isActive: true,
        repo: 'alpha',
        displayName: 'main',
        agents: [{ orcaSessionId: CHAT_ID, paneKey: 'pane_1', state: 'done', prompt: 'Fix the build', stateStartedAt: NOW - 1000 }]
      }
    ],
    runs: [{ id: RUN_ID, name: 'Fix auth', objective: 'Fix the auth flow', coordinator_handle: 'bot:Atlas', project: 'p1', updated_at: '2026-06-10 11:45:00' }] as any[],
    tasks: {
      [RUN_ID]: [
        { id: 't1', run_id: RUN_ID, task_title: 'Rotate key', status: 'blocked', spec: 'Rotate the key', result: 'Question: rotate now?', updated_at: '2026-06-10 11:30:00', dispatch_id: 'ctx_1' },
        { id: 't2', run_id: RUN_ID, task_title: 'Done one', status: 'completed', spec: '', result: 'ok', updated_at: '2026-06-10 11:20:00' }
      ]
    },
    runWorkers: {
      [RUN_ID]: [{ dispatchId: 'ctx_1', taskId: 't1', agent: 'claude', state: 'running', projection: { liveness: { verdict: 'live' } }, agentTerminalHandle: 'term_1' }]
    },
    inbox: [
      {
        id: 'msg_q1',
        run_id: RUN_ID,
        type: 'question',
        from_handle: 'term_1',
        to_handle: `run:${RUN_ID}`,
        subject: 'Need a decision',
        body: 'Which key?',
        read: 0,
        payload: JSON.stringify({ taskId: 't1', dispatchId: 'ctx_1' }),
        created_at: '2026-06-10 11:00:00'
      }
    ] as any[],
    workerRead: {
      source: 'transcript',
      transcript: { messages: [{ role: 'user', blocks: [{ type: 'text', text: 'Rotate the key' }] }, { role: 'assistant', blocks: [{ type: 'text', text: 'Waiting for the key.' }] }] },
      cursor: 'c1'
    },
    hubFail: false,
    resetError: false,
    scripts: [] as string[][]
  }
}

function aggiungiUnbound(fx: ReturnType<typeof fixture>, ids: string[]): void {
  fx.runs.push({ id: 'run_unbound', objective: 'Mail from terminals in no Run', coordinator_handle: null, updated_at: '2026-06-10 11:46:00' })
  for (const id of ids) {
    fx.inbox.push({
      id,
      run_id: 'run_unbound',
      type: 'status',
      from_handle: 'orca:items',
      to_handle: 'orca_session_id:c1',
      subject: `Unbound ${id}`,
      body: `Body ${id}`,
      read: 1,
      payload: null,
      created_at: '2026-06-10 11:40:00'
    })
  }
}

function dipFinto(fx: ReturnType<typeof fixture>): { dip: Dipendenze; scritture: string[][] } {
  const cli = demoCli(NOW) as Record<string, unknown>
  const homes = demoHomes() as Record<string, unknown>
  const scritture: string[][] = []
  const dip: Dipendenze = {
    casa: HOME,
    vivo: () => true,
    adesso: () => NOW,
    lancia: async (_eseguibile, argomenti) => {
      if (argomenti.length === 1 && argomenti[0] === '--version') return '1.4.312\n'
      if (fx.hubFail && argomenti.includes('--environment')) throw new Error('host unreachable')
      const chiave = argomenti.filter((a) => a !== '--json').join(' ')
      // Scritture esplicite: registrate, mai lanciate durante le letture.
      if (chiave.startsWith('agent send ') || chiave.startsWith('orchestration reply ') || chiave.startsWith('orchestration send ') || chiave.startsWith('bot chats open ')) {
        scritture.push(argomenti)
        fx.scripts.push(argomenti)
        return JSON.stringify({ ok: true, result: { accepted: true, messageId: 'msg_new' } })
      }
      if (chiave === 'orchestration reset --messages') {
        scritture.push(argomenti)
        fx.scripts.push(argomenti)
        if (fx.resetError) return JSON.stringify({ ok: false, error: { code: 'permission_denied', message: 'reset denied' } })
        const cleared = fx.inbox.length
        fx.inbox = []
        return JSON.stringify({ ok: true, result: { cleared } })
      }
      const risposta = (result: unknown) => JSON.stringify({ ok: true, result })
      if (chiave === 'agent list') return risposta({ agents: fx.agents })
      if (chiave === 'agent read --id orca_session_id:' + CHAT_ID + ' --limit 100') return risposta({ entries: [{ kind: 'message', role: 'assistant', text: 'Full reply from the transcript.' }] })
      if (chiave === 'worktree ps --limit 200') return risposta({ worktrees: fx.worktrees })
      if (chiave === 'worktree ps --limit 300') return risposta({ worktrees: fx.worktrees })
      if (chiave === 'orchestration inbox --limit 100 --full' || chiave === 'orchestration inbox --limit 40 --full') return risposta({ messages: fx.inbox })
      if (chiave === 'orchestration inbox --limit 1000 --full --run ' + RUN_ID) return risposta({ messages: fx.inbox })
      if (chiave === 'orchestration worker-list --limit 100 --full') return risposta({ workers: [] })
      if (chiave === 'orchestration worker-list --run ' + RUN_ID + ' --limit 100 --full') return risposta({ workers: fx.runWorkers[RUN_ID] })
      if (chiave === 'orchestration run-list --limit 50 --full' || chiave === 'orchestration run-list --limit 40 --full') return risposta({ runs: fx.runs })
      if (chiave === 'orchestration run-list --limit 1 --full') return risposta({ runs: fx.runs.slice(0, 1) })
      if (chiave === 'orchestration run-show --id ' + RUN_ID + ' --full') return risposta({ run: fx.runs[0] })
      if (chiave === 'orchestration run-show --id run_unbound --full') return risposta({ run: fx.runs.find((r) => r.id === 'run_unbound') })
      if (chiave === 'orchestration task-list --run ' + RUN_ID + ' --full') return risposta({ tasks: fx.tasks[RUN_ID] })
      if (chiave === 'orchestration task-list --run run_unbound --full') return risposta({ tasks: [] })
      if (chiave === 'orchestration worker-list --run run_unbound --limit 100 --full') return risposta({ workers: [] })
      if (chiave.startsWith('orchestration worker-read --dispatch ctx_1 --limit 32 --full')) return risposta(fx.workerRead)
      if (chiave.startsWith('orchestration worker-read --dispatch ctx_1 --limit 50 --full')) return risposta({ ...fx.workerRead, transcript: { messages: [{ role: 'assistant', blocks: [{ type: 'text', text: 'Older turn.' }] }] }, cursor: '' })
      if (chiave === 'orchestration worker-show --dispatch ctx_1 --full') return risposta({ worker: fx.runWorkers[RUN_ID][0] })
      if (chiave === 'terminal show --terminal term_1') return risposta({ terminal: { worktreeId: 'wt_alpha', agentIdentity: 'claude' } })
      if (chiave === 'terminal list --limit 10000') return risposta({ terminals: [] })
      if (chiave === 'project list') return risposta({ projects: [{ id: 'p1', name: 'Alpha' }] })
      if (chiave === 'agent installed') return risposta({ agents: [] })
      if (chiave === 'status') return risposta({ runtime: { reachable: true, appVersion: '1.4.312' }, app: { running: true, desktopWindowStatus: 'available' } })
      if (chiave === 'bot list') return risposta(cli['bot list'])
      if (chiave.startsWith('bot chats --bot ') && chiave.endsWith(' --all')) return risposta({ chats: [] })
      if (chiave in cli) return JSON.stringify({ ok: true, result: cli[chiave] })
      throw new Error('no such command in the fixture: ' + chiave)
    },
    lanciaCon: async () => JSON.stringify({ ok: true, result: { messageId: 'msg_demo' } }),
    leggiFile: async (percorso) => {
      const casa = /\/\.orca\/bots\/([^/]+)\/bot\.json$/.exec(percorso)?.[1]
      if (casa && homes[casa]) return JSON.stringify(homes[casa])
      throw new Error('ENOENT: ' + percorso)
    },
    elenca: async (cartella) => {
      if (cartella.endsWith('/.orca/bots')) return Object.keys(homes)
      throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
    },
    stato: async () => {
      throw new Error('ENOENT')
    },
    vero: async (percorso) => percorso,
    leggiByte: async () => {
      throw new Error('ENOENT')
    },
    dopo: () => ({ annulla() {} }),
    osserva: () => ({ chiudi() {} })
  }
  return { dip, scritture }
}

let attivo: { deactivate(): Promise<void> | void } | undefined
afterEach(async () => {
  await attivo?.deactivate()
  attivo = undefined
})

async function monta(
  fx: ReturnType<typeof fixture>,
  settings: Record<string, any> = {},
  storage: Record<string, any> = {},
  modifica?: (dip: ReturnType<typeof dipFinto>['dip'], scritture: string[][]) => void
) {
  const { dip, scritture } = dipFinto(fx)
  modifica?.(dip, scritture)
  const host = mockHost({
    results: {
      'workspace.list': { workspaces: [{ id: 'wt_alpha', name: 'alpha', path: '/repo/alpha', project: 'p1' }] },
      'workspace.open': { opened: true },
      'terminal.focus': { focused: true },
      'commands.run': { ran: true },
      'notifications.show': { delivered: true },
      'statusBar.update': { ok: true },
      'workspace.readContext': null
    },
    settings,
    storage
  })
  const worker = await mountWorker({ default: (orca) => avvia(orca, dip), deactivate }, { host, events: ['agent.status.changed', 'workspace.changed', 'workspace.created', 'workspace.removed'], commands: ['show'] })
  attivo = worker
  return { host, worker, scritture }
}

test('first review read silently archives existing conversations in review-store-v1; a new reply enters review', async () => {
  const fx = fixture()
  const { worker, host } = await monta(fx)
  const primo = await worker.request('regia.revisione', { forza: true })
  assert.equal(primo.revisione.cards.length, 1)
  assert.equal(primo.revisione.cards[0].bucket, 'done', 'first run seeds history silently')
  assert.equal(primo.revisione.counts.review, 0)
  assert.ok(host.data().storage['review-store-v1'], 'review-store-v1 is persisted')
  assert.ok(host.data().storage['review-runs-v1'], 'review-runs-v1 is persisted')
  assert.ok(primo.rows.some((r: any) => r.title === 'Rotate key' && r.ticketStatus === 'blocked'))
  assert.equal(primo.scan, null)

  fx.agents[0].lastAssistantMessage = 'All tests pass, one more fix.'
  fx.agents[0].updatedAt = NOW + 10_000
  const secondo = await worker.request('regia.revisione', { forza: true })
  assert.equal(secondo.revisione.cards[0].bucket, 'review')
  assert.equal(secondo.revisione.counts.review, 1)
  const cardId = secondo.revisione.cards[0].id
  assert.equal(cardId, `local::${CHAT_ID}`)
  assert.ok(secondo.rows.some((r: any) => r.id.startsWith('runcard::local::run_1::task::t1')))
  // No write commands during reads.
  assert.equal(fx.scripts.length, 0)
})

test('review actions: confirm, reopen, reply (agent send), open, and full reply detail (agent read)', async () => {
  const fx = fixture()
  const { worker, host, scritture } = await monta(fx)
  await worker.request('regia.revisione', { forza: true })
  fx.agents[0].lastAssistantMessage = 'Ready for review.'
  fx.agents[0].updatedAt = NOW + 10_000
  const q = await worker.request('regia.revisione', { forza: true })
  const id = q.revisione.cards[0].id

  const dettaglio = await worker.request('regia.revisione.dettaglio', { id })
  assert.equal(dettaglio.ok, true)
  assert.ok(dettaglio.testo.includes('Full reply from the transcript.'))

  const confermato = await worker.request('regia.revisione.azione', { id, tipo: 'completa' })
  assert.equal(confermato.ok, true)
  assert.equal(confermato.quadro?.revisione.cards[0].bucket, 'done')
  const riaperto = await worker.request('regia.revisione.azione', { id, tipo: 'riapri' })
  assert.equal(riaperto.quadro?.revisione.cards[0].bucket, 'review')

  const risposto = await worker.request('regia.revisione.azione', { id, tipo: 'rispondi', testo: 'Looks good, ship it.' })
  assert.equal(risposto.ok, true)
  assert.equal(risposto.quadro?.revisione.cards[0].bucket, 'working')
  assert.equal(scritture.length, 1)
  assert.deepEqual(scritture[0], ['agent', 'send', '--id', `orca_session_id:${CHAT_ID}`, '--text', 'Looks good, ship it.', '--json'])

  const aperto = await worker.request('regia.revisione.azione', { id, tipo: 'apri' })
  assert.equal(aperto.ok, true)
  assert.ok((host.callsOf('workspace.open') as any[]).some((c) => c.workspaceId === 'wt_alpha'))
  assert.equal((host.data().storage['review-store-v1'] as any).records[id].bucket, 'working')
})

test('run actions: reply, reassess, open, detail and clean write only on explicit clicks', async () => {
  const fx = fixture()
  const { worker, host, scritture } = await monta(fx)
  const q = (await worker.request('regia.runs', { forza: true })) as any
  const taskRow = q.rows.find((r: any) => r.taskId === 't1')
  const msgRow = q.rows.find((r: any) => r.messageId === 'msg_q1')
  assert.ok(taskRow && msgRow)
  assert.equal(scritture.length, 0)

  const dettaglio = await worker.request('regia.runs.dettaglio', { host: 'local', runId: RUN_ID, taskId: 't1' })
  assert.ok(dettaglio.text.includes('Waiting for the key.'))
  assert.equal(dettaglio.spec, 'Rotate the key')

  const aperto = await worker.request('regia.runs.azione', { host: 'local', runId: RUN_ID, taskId: 't1', kind: 'open' })
  assert.equal(aperto.ok, true)
  assert.ok((host.callsOf('terminal.focus') as any[]).some((c) => c.terminalId === 'term_1'))

  const rivalutato = await worker.request('regia.runs.azione', { host: 'local', runId: RUN_ID, taskId: 't1', kind: 'reassess' })
  assert.equal(rivalutato.ok, true)
  assert.equal(scritture.length, 1)
  assert.ok(scritture[0].includes('orchestration') && scritture[0].includes('send') && scritture[0].includes('question'))
  assert.ok(scritture[0].some((a) => a.includes('run:run_1')))

  const risposto = await worker.request('regia.runs.azione', { host: 'local', runId: RUN_ID, messageId: 'msg_q1', kind: 'reply', text: 'Rotate now.' })
  assert.equal(risposto.ok, true)
  assert.equal(scritture.length, 2)
  assert.deepEqual(scritture[1].slice(0, 6), ['orchestration', 'reply', '--id', 'msg_q1', '--body', 'Rotate now.'])
  assert.ok(scritture[1].includes('--full'))
  // The replied message is archived out of the attention list.
  assert.equal(risposto.quadro?.rows.some((r: any) => r.messageId === 'msg_q1' && r.section === 'attention'), false)

  const puliti = await worker.request('regia.runs.pulisci')
  assert.equal(puliti.ok, true)
  assert.ok(puliti.cleaned >= 1, 'the completed task can be cleaned')
})

test('scan deduplicates notifications by fingerprint; doctor checks versions; status bar reflects review counts', async () => {
  const fx = fixture()
  const { worker, host } = await monta(fx)
  await worker.request('regia.aggiorna')
  await worker.request('regia.revisione', { forza: true })
  fx.agents[0].lastAssistantMessage = 'Waiting for you.'
  fx.agents[0].updatedAt = NOW + 10_000
  await worker.request('regia.revisione', { forza: true })

  const primo = await worker.request('regia.runs.scansione', { motivo: 'manual', forza: true })
  assert.equal(primo.ok, true)
  assert.equal(primo.scan.summary.blocked >= 1, true)
  assert.equal(primo.scan.notificationCount, 0, 'first scan records a silent baseline')
  const secondo = await worker.request('regia.runs.scansione', { motivo: 'manual', forza: true })
  assert.equal(secondo.scan.notificationCount, 0, 'unchanged queue does not re-notify')

  // A new blocked task changes the fingerprint and sends one notification.
  fx.tasks[RUN_ID].push({ id: 't3', run_id: RUN_ID, task_title: 'Another blocked', status: 'blocked', spec: '', result: 'Question: now?', updated_at: '2026-06-10 11:50:00' })
  const terzo = await worker.request('regia.runs.scansione', { motivo: 'manual', forza: true })
  assert.equal(terzo.scan.summary.blocked >= 2, true)
  assert.equal(terzo.scan.notificationCount, 1)
  assert.ok((host.callsOf('notifications.show') as any[]).length >= 1)

  const doc = await worker.request('regia.runs.doctor', { forza: true })
  assert.equal(doc.ok, true)
  assert.equal(doc.report.cliVersion, '1.4.312')
  assert.equal(doc.report.manifest.compatible, true)

  const barra = host.callsOf('statusBar.update').at(-1) as any
  assert.ok(barra.text.includes('to review') || String(barra.tooltip).includes('Review'), JSON.stringify(barra))
  assert.equal(barra.id, 'status')
})

test('a silent paired server degrades per host: local Review/Runs still load and the host reports its error', async () => {
  const fx = fixture()
  fx.hubFail = true
  const { worker } = await monta(fx, {}, { 'server.scelto': { via: 'hub', nome: 'hub' } })
  const q = await worker.request('regia.revisione', { forza: true })
  assert.equal(q.revisione.cards.length, 1)
  assert.equal(q.revisione.cards[0].host, 'local')
  const hub = q.hosts.find((h: any) => h.key === 'hub')
  assert.ok(hub && hub.error, 'silent host carries an error')
  assert.ok(q.warnings.some((w: string) => w.includes('hub')))
  assert.ok(q.rows.some((r: any) => r.title === 'Rotate key' && r.host === 'local'))
})

test('regia.apri with a chat opens that exact tab through the explicit write command and never opens the workspace', async () => {
  const fx = fixture()
  const { worker, host, scritture } = await monta(fx)
  await worker.request('regia.aggiorna')

  const esito = await worker.request('regia.apri', { percorso: null, terminale: null, bot: BOTS.atlas.id, chat: CHAT_ID })
  assert.deepEqual(esito, { aperto: true, come: 'scheda' })
  assert.deepEqual(scritture, [['bot', 'chats', 'open', `--chat=${CHAT_ID}`, '--bot=Atlas', '--focus', '--json']])
  assert.equal(host.callsOf('workspace.open').length, 0)
  assert.equal(host.callsOf('terminal.focus').length, 0)

  const cattivo = await worker.request('regia.apri', { percorso: null, terminale: null, bot: BOTS.atlas.id, chat: '--oops' })
  assert.equal(cattivo.aperto, false)
  assert.match(String(cattivo.motivo), /invalid bot chat id/)
  assert.equal(scritture.length, 1)

  const ignoto = await worker.request('regia.apri', { percorso: null, terminale: null, bot: 'a0000000-0000-4000-8000-0000000000ff', chat: CHAT_ID })
  assert.equal(ignoto.aperto, false)
  assert.equal(scritture.length, 1)
})

test('regia.apri with a chat on a paired server passes --environment and focuses that tab there', async () => {
  const fx = fixture()
  const { worker, host, scritture } = await monta(fx, {}, {}, (dip) => {
    const base = dip.lancia
    dip.lancia = async (e, a, s) => {
      if (a[0] === 'bot' && a[1] === 'list' && !a.includes('--environment')) {
        const res = JSON.parse(await base(e, a, s))
        res.result.bots = res.result.bots.map((b: any) => (b.id === BOTS.atlas.id ? { ...b, server: { name: 'hub', on: 'hub' } } : b))
        return JSON.stringify(res)
      }
      return base(e, a, s)
    }
  })
  await worker.request('regia.aggiorna')

  const esito = await worker.request('regia.apri', { percorso: null, terminale: null, server: 'hub', bot: BOTS.atlas.id, chat: CHAT_ID })
  assert.deepEqual(esito, { aperto: true, come: 'scheda' })
  assert.deepEqual(scritture, [['bot', 'chats', 'open', `--chat=${CHAT_ID}`, '--bot=Atlas', '--focus', '--environment', 'hub', '--json']])
  assert.equal(host.callsOf('workspace.open').length, 0)
})

test('Usage worker handlers read history summaries, reject bad local reads and return empty matches safely', async () => {
  const fx = fixture()
  const { worker, host } = await monta(fx, { usageInputUsdPerM: 2, usageOutputUsdPerM: 10 })
  host.respond('workspace.list', { workspaces: [{ id: 'wt_alpha', kind: 'worktree', name: 'alpha', path: '/repo/alpha', branch: 'main', hostId: 'local' }], truncated: false })
  host.respond('agent.listSessions', {
    sessions: [
      { sessionId: 'c0000000-0000-4000-8000-000000000001', agent: 'codex', title: 'History session', workspaceId: 'wt_alpha', hostId: 'local', branch: 'main', createdAt: NOW - 5000, updatedAt: NOW - 1000, messageCount: 2, totalTokens: 1234, running: false }
    ],
    truncated: false
  })
  const q = await worker.request('regia.uso', { forza: true })
  assert.equal(q.history.available, true)
  assert.equal(q.sessions.length, 1)
  assert.equal(q.sessions[0].title, 'History session')
  assert.equal(q.sessions[0].workspaceName, 'alpha')
  const bad = await worker.request('regia.uso.sessione', { sessionId: 'not-a-uuid', agent: 'codex' })
  assert.equal(bad.ok, false)
  const m = await worker.request('regia.uso.match', { sessions: [] })
  assert.equal(m.checked, 0)
  assert.deepEqual(m.matches, {})
})

test('run_unbound: visible no-router card, counts and scan agree; Hide in Regia persists and new mail surfaces', async () => {
  const fx = fixture()
  aggiungiUnbound(fx, ['msg_u1', 'msg_u2'])
  const { worker, host, scritture } = await monta(fx)
  const q = await worker.request('regia.runs', { forza: true })
  const row = q.rows.find((r: any) => r.runId === 'run_unbound')
  assert.ok(row, 'run_unbound is shown as a no-router card')
  assert.equal(row.ticketStatus, 'no-router')
  assert.equal(row.section, 'attention')
  assert.equal(row.messages.length, 2)
  assert.equal(row.summary, 'Mail from terminals in no Run · 2 messages')
  assert.equal(q.runs.stats.noRouterRuns, 1)
  assert.equal(q.runs.stats.actionableMessages, 1, 'the real Run question is still counted separately')
  assert.equal(scritture.length, 0)

  const scan = (await worker.request('regia.runs.scansione', { motivo: 'manual', forza: true })) as any
  assert.equal(scan.scan.summary.noRouter, 1)
  assert.equal(scan.scan.summary.unanswered, 1)

  // Counting is read-only and reads the live inbox.
  const conta = (await worker.request('regia.runs.messaggi', { azione: 'conta', host: 'local', runId: 'run_unbound' })) as any
  assert.equal(conta.ok, true)
  assert.equal(conta.groupMessages, 2)
  assert.equal(conta.totalMessages, fx.inbox.length)
  assert.equal(scritture.length, 0)

  // Hide in Regia: no Orca write; the card disappears and stats/scan follow the rendered rows.
  const nascosto = (await worker.request('regia.runs.messaggi', { azione: 'nascondi', host: 'local', runId: 'run_unbound' })) as any
  assert.equal(nascosto.ok, true)
  assert.equal(nascosto.hidden, 2)
  assert.equal(scritture.length, 0)
  assert.equal(nascosto.quadro.rows.some((r: any) => r.runId === 'run_unbound'), false)
  assert.equal(nascosto.quadro.runs.stats.noRouterRuns, 0)
  assert.equal(nascosto.quadro.runs.stats.actionableMessages, 1)
  assert.equal(nascosto.quadro.scan.summary.noRouter, 0)
  assert.equal((host.data().storage['runs.messages.hidden'] as any[]).length, 2)
  // The main Flows view reads the same storage and hides those message ids too, without touching Orca.
  const principale = (await worker.request('regia.aggiorna')) as any
  assert.equal(principale.messaggi.some((m: any) => m.id === 'msg_u1' || m.id === 'msg_u2'), false)
  assert.equal(principale.messaggi.some((m: any) => m.id === 'msg_q1'), true)

  // Reload: still hidden.
  const salvato = structuredClone(host.data().storage)
  await worker.deactivate()
  const dopo = await monta(fx, {}, salvato)
  const ricaricato = (await dopo.worker.request('regia.runs', { forza: true })) as any
  assert.equal(ricaricato.rows.some((r: any) => r.runId === 'run_unbound'), false)
  assert.equal(ricaricato.runs.stats.noRouterRuns, 0)

  // A new message id surfaces the card again, showing only the new mail.
  fx.inbox.push({
    id: 'msg_u3',
    run_id: 'run_unbound',
    type: 'status',
    from_handle: 'orca:items',
    to_handle: 'orca_session_id:c1',
    subject: 'New unbound',
    body: 'new',
    read: 1,
    payload: null,
    created_at: '2026-06-10 11:55:00'
  })
  const nuovo = (await dopo.worker.request('regia.runs', { forza: true })) as any
  const riga = nuovo.rows.find((r: any) => r.runId === 'run_unbound')
  assert.ok(riga)
  assert.equal(riga.messages.length, 1)
  assert.equal(riga.messages[0].id, 'msg_u3')
  assert.equal(nuovo.runs.stats.noRouterRuns, 1)

  // Only run_unbound may be cleaned here; active real Runs are rejected.
  const rifiutato = (await dopo.worker.request('regia.runs.messaggi', { azione: 'azzera', host: 'local', runId: RUN_ID, conferma: true })) as any
  assert.equal(rifiutato.ok, false)
  assert.equal(dopo.scritture.length, 0)
})

test('Clean in Orca needs explicit confirmation, resets all messages, clears local dismissals and records, and keeps state on failure', async () => {
  const fx = fixture()
  aggiungiUnbound(fx, ['msg_u1', 'msg_u2'])
  const { worker, host, scritture } = await monta(fx)
  await worker.request('regia.runs', { forza: true })
  const scan = (await worker.request('regia.runs.scansione', { motivo: 'manual', forza: true })) as any
  assert.equal(scan.scan.summary.noRouter, 1)
  // Hide first, so a successful reset must clear the local dismissals.
  await worker.request('regia.runs.messaggi', { azione: 'nascondi', host: 'local', runId: 'run_unbound' })
  assert.equal((host.data().storage['runs.messages.hidden'] as any[]).length, 2)

  // Without explicit confirmation the reset never runs and local state stays unchanged.
  const nonConfermato = (await worker.request('regia.runs.messaggi', { azione: 'azzera', host: 'local', runId: 'run_unbound' })) as any
  assert.equal(nonConfermato.ok, false)
  assert.equal(scritture.length, 0)
  assert.equal((host.data().storage['runs.messages.hidden'] as any[]).length, 2)

  const esito = (await worker.request('regia.runs.messaggi', { azione: 'azzera', host: 'local', runId: 'run_unbound', conferma: true })) as any
  assert.equal(esito.ok, true)
  assert.equal(scritture.length, 1)
  assert.deepEqual(scritture[0], ['orchestration', 'reset', '--messages', '--json'])
  assert.ok(esito.message.includes('ALL orchestration messages'))
  assert.equal(esito.quadro.rows.some((r: any) => r.runId === 'run_unbound'), false)
  assert.equal(esito.quadro.runs.stats.noRouterRuns, 0)
  assert.equal(esito.quadro.runs.stats.actionableMessages, 0)
  assert.equal(esito.quadro.scan.summary.noRouter, 0)
  assert.equal(esito.quadro.scan.summary.unanswered, 0)
  assert.equal(esito.quadro.scan.summary.blocked, 1)
  assert.deepEqual(host.data().storage['runs.messages.hidden'], [])
  const records = (host.data().storage['review-runs-v1'] as any).records
  assert.equal(Object.keys(records).some((id) => id.startsWith('runcard::local::run_unbound::')), false)

  // A failed reset keeps local state and does not claim success.
  await worker.deactivate()
  const fx2 = fixture()
  aggiungiUnbound(fx2, ['msg_u1'])
  fx2.resetError = true
  const secondo = await monta(fx2)
  await secondo.worker.request('regia.runs', { forza: true })
  await secondo.worker.request('regia.runs.messaggi', { azione: 'nascondi', host: 'local', runId: 'run_unbound' })
  const fallito = (await secondo.worker.request('regia.runs.messaggi', { azione: 'azzera', host: 'local', runId: 'run_unbound', conferma: true })) as any
  assert.equal(fallito.ok, false)
  assert.ok(fallito.message.includes('reset denied') && fallito.message.includes('Nothing was changed in Regia'), fallito.message)
  assert.equal((secondo.host.data().storage['runs.messages.hidden'] as any[]).length, 1)
  assert.ok(secondo.scritture.some((a) => a[1] === 'reset'))
})

test('Clean in Orca on a paired server carries --environment and leaves the other host untouched', async () => {
  const fx = fixture()
  aggiungiUnbound(fx, ['msg_local'])
  const hub = {
    runs: [{ id: 'run_unbound', objective: 'Mail from terminals in no Run', coordinator_handle: null, updated_at: '2026-06-10 11:46:00' }],
    inbox: [
      {
        id: 'msg_hub',
        run_id: 'run_unbound',
        type: 'status',
        from_handle: 'orca:items',
        to_handle: 'orca_session_id:c1',
        subject: 'Hub unbound',
        body: 'hub',
        read: 1,
        payload: null,
        created_at: '2026-06-10 11:40:00'
      }
    ]
  }
  const { worker, host, scritture } = await monta(fx, {}, { 'server.scelto': { via: '*', nome: '' } }, (dip, scritture) => {
    const base = dip.lancia
    dip.lancia = async (e, a, s) => {
      const i = a.indexOf('--environment')
      const server = i >= 0 ? a[i + 1] : ''
      if (!server) {
        if (a[0] === 'bot' && a[1] === 'list') {
          const res = JSON.parse(await base(e, a, s))
          res.result.bots = res.result.bots.map((b: any, n: number) => (n === 0 ? { ...b, server: { name: 'hub', on: 'hub' } } : b))
          return JSON.stringify(res)
        }
        return base(e, a, s)
      }
      if (server !== 'hub') return base(e, a, s)
      const key = a.filter((x, n) => x !== '--json' && n !== i && n !== i + 1).join(' ')
      const risposta = (result: unknown) => JSON.stringify({ ok: true, result })
      if (key === 'orchestration reset --messages') {
        scritture.push(a)
        hub.inbox = []
        return risposta({ cleared: 1 })
      }
      if (key === 'orchestration run-list --limit 40 --full' || key === 'orchestration run-list --limit 50 --full') return risposta({ runs: hub.inbox.length ? hub.runs : [] })
      if (key === 'orchestration inbox --limit 100 --full' || key === 'orchestration inbox --limit 40 --full') return risposta({ messages: hub.inbox })
      if (key === 'orchestration task-list --run run_unbound --full') return risposta({ tasks: [] })
      if (key === 'orchestration worker-list --run run_unbound --limit 100 --full') return risposta({ workers: [] })
      if (key === 'orchestration worker-list --limit 100 --full' || key === 'orchestration worker-list') return risposta({ workers: [] })
      if (key === 'worktree ps --limit 300') return risposta({ worktrees: [] })
      if (key === 'project list') return risposta({ projects: [] })
      if (key === 'terminal list --limit 10000') return risposta({ terminals: [] })
      if (key === 'agent installed' || key === 'agent list') return risposta({ agents: [] })
      if (key.startsWith('bot chats')) return risposta({ chats: [] })
      return risposta({})
    }
  })
  await worker.request('regia.aggiorna')
  const q = (await worker.request('regia.runs', { forza: true })) as any
  assert.equal(q.rows.filter((r: any) => r.runId === 'run_unbound').length, 2)
  assert.equal(q.runs.stats.noRouterRuns, 2)
  const esito = (await worker.request('regia.runs.messaggi', { azione: 'azzera', host: 'hub', runId: 'run_unbound', conferma: true })) as any
  assert.equal(esito.ok, true)
  assert.deepEqual(scritture, [['orchestration', 'reset', '--messages', '--environment', 'hub', '--json']])
  const rimasti = esito.quadro.rows.filter((r: any) => r.runId === 'run_unbound')
  assert.equal(rimasti.length, 1)
  assert.equal(rimasti[0].host, 'local')
  assert.equal(esito.quadro.runs.stats.noRouterRuns, 1)
  const records = (host.data().storage['review-runs-v1'] as any).records
  assert.equal(Object.keys(records).some((id) => id.startsWith('runcard::hub::run_unbound::')), false)
  assert.ok(Object.keys(records).some((id) => id.startsWith('runcard::local::run_unbound::')))
})
