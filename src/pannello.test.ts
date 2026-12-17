// Le viste pure della revisione e dei Run / 工单: filtri, conteggi coerenti con le righe mostrate,
// badge cliccabili, storia nascosta, salute/doctor e fuga del testo ostile.
import { assert, test } from 'orca/testing'
import * as V from '../panel/viste.js'
import { T } from '../panel/testi.js'

const NOW = new Date(2026, 5, 10, 12, 0, 0).getTime()

const q = {
  quando: NOW,
  fermo: false,
  bot: [],
  progetti: [],
  conteggi: { agenti: 0, lavoro: 0, aspettano: 0, errori: 0, incroci: 0 },
  fonti: { cli: { ok: true, quando: NOW, errore: null, server: [] }, motore: { ok: false, aggiornato: null, errore: null, spento: true }, ufficioDa: 'niente', incrociDisponibili: false },
  coda: { bot: '', diTutti: true, presente: true, voci: [], aspettano: 0, decidi: [], oggi: 0, inCorso: 0, progetti: [] },
  messaggi: [],
  schede: [],
  attese: [],
  automazioni: [],
  botInArrivo: [],
  incroci: [],
  zone: []
}

const card = (over: Record<string, any> = {}) => ({
  id: 'local::c1',
  sessionId: 'c1',
  host: 'local',
  hostName: 'This computer',
  kind: 'chat',
  agent: 'claude',
  rawState: 'done',
  bucket: 'review',
  needsDecision: false,
  activeChildCount: 0,
  waitingForChildren: false,
  env: 'local',
  isBotChat: false,
  worktreeId: 'wt-1',
  workspace: 'alpha',
  repo: 'alpha',
  paneKey: 'pane-1',
  title: 'Fix the build',
  replyPreview: 'Tests pass now.',
  updatedAt: NOW - 60_000,
  reviewSinceAt: NOW - 60_000,
  completedAt: null,
  ...over
})

const revisione = {
  cards: [
    card({ id: 'local::c1', title: 'Fix the build', workspace: 'alpha', host: 'local' }),
    card({ id: 'hub::c2', title: 'Review deploy', workspace: 'beta', host: 'hub', hostName: 'hub', env: 'hub', needsDecision: true }),
    card({ id: 'local::c3', title: 'Write docs', workspace: 'alpha', bucket: 'working', rawState: 'working', needsDecision: false }),
    card({ id: 'local::c4', title: 'Old task', workspace: 'alpha', bucket: 'done', completedAt: NOW - 120_000 })
  ],
  workspaces: [
    { name: 'alpha', repo: 'alpha', reviewCount: 1, workingCount: 1, host: 'local' },
    { name: 'beta', repo: 'beta', reviewCount: 1, workingCount: 0, host: 'hub' }
  ],
  hosts: [
    { key: 'local', name: 'This computer', kind: 'local', reviewCount: 1, workingCount: 1, error: null },
    { key: 'hub', name: 'hub', kind: 'remote', reviewCount: 1, workingCount: 0, error: null }
  ],
  counts: { review: 2, working: 1, done: 1 },
  warnings: [],
  refreshedAt: NOW,
  settings: {
    queueScanEvery: 'off',
    notifyOnBlocked: true,
    notifyOnOverdue: true,
    notifyOnFailed: true,
    notifyOnReviewReady: true,
    showCompleted: false,
    showLastReply: true,
    includeBots: true,
    includeRemoteHosts: true,
    seedExistingDoneOnFirstRun: true,
    hiddenWorkspaces: []
  },
  error: null
}

const row = (over: Record<string, any> = {}) => ({
  key: 'local:run_1:t1',
  id: 'runcard::local::run_1::task::t1',
  host: 'local',
  hostName: 'This computer',
  runId: 'run_1',
  runName: 'Run one',
  kind: 'task',
  taskId: 't1',
  title: 'Rotate key',
  status: 'blocked',
  ticketStatus: 'blocked',
  section: 'attention',
  agent: 'claude',
  workspace: 'ws1',
  workspaceName: 'alpha',
  project: 'p1',
  projectName: 'Alpha',
  summary: 'Question: rotate now?',
  updatedAt: new Date(NOW - 60_000).toISOString(),
  overdue: false,
  dependencies: [],
  canReassess: true,
  unread: false,
  spec: 'Rotate the key',
  result: 'Question: rotate now?',
  objective: 'Fix the auth flow',
  fingerprint: 'fp1',
  messages: [],
  ...over
})

const rows = [
  row(),
  row({ id: 'runcard::hub::run_2::task::t2', key: 'hub:run_2:t2', host: 'hub', hostName: 'hub', runId: 'run_2', runName: 'Run two', workspace: 'ws2', workspaceName: 'beta', project: 'p2', projectName: 'Beta', ticketStatus: 'failed', status: 'failed', title: 'Deploy', summary: 'boom', fingerprint: 'fp2' }),
  row({ id: 'runcard::local::run_1::msg::m1', key: 'local:run_1:msg:m1', kind: 'message', messageId: 'm1', ticketStatus: 'unanswered', status: 'question', title: 'Need a decision', summary: 'Unread, awaiting reply · Which key?', fingerprint: 'fp3', unread: true }),
  row({ id: 'runcard::local::run_1::task::t3', key: 'local:run_1:t3', taskId: 't3', ticketStatus: 'dispatched', status: 'dispatched', section: 'working', title: 'Running one', summary: 'Running', fingerprint: 'fp4' }),
  row({ id: 'runcard::local::run_1::task::t4', key: 'local:run_1:t4', taskId: 't4', ticketStatus: 'completed', status: 'completed', section: 'history', title: 'Done one', summary: 'Task completed', fingerprint: 'fp5' }),
  row({ id: 'runcard::local::run_1::task::t5', key: 'local:run_1:t5', taskId: 't5', ticketStatus: 'failed', status: 'failed', section: 'history', lost: true, title: 'Lost one', summary: 'Execution window ended / lost · boom', fingerprint: 'fp6' })
]

const runsSnapshot = {
  runs: [],
  workspaces: [],
  projects: [],
  agents: [],
  stats: { totalRuns: 0, totalTasks: 0, completedTasks: 0, activeTasks: 0, blockedTasks: 0, failedTasks: 0, overduePendingTasks: 0, actionableMessages: 0, noRouterRuns: 0, byRun: [], byProject: [], byWorkspace: [], byAgent: [] },
  more: false,
  warnings: [],
  refreshedAt: NOW
}

const stato = (over: Record<string, any> = {}) => ({
  revisione,
  runs: runsSnapshot,
  rows,
  hosts: revisione.hosts,
  scan: null,
  doctor: null,
  filtro: { host: '__all__', workspace: '__all__' },
  sezione: '',
  mostraCompletati: false,
  espansi: [],
  dettagli: {},
  rispondi: '',
  esiti: {},
  runsFiltro: { status: '', gruppo: 'run', storico: false, query: '', project: '__all__', agent: '__all__' },
  espansiRuns: [],
  dettagliRuns: {},
  rispondiRuns: '',
  feedbackRuns: {},
  ...over
})

test('counts equal the rows actually shown for the current host/workspace scope', () => {
  const all = V.contiCombinati(revisione, rows, V.REV_TUTTO)
  assert.deepEqual([all.review, all.runTickets, all.todo, all.urgent, all.working], [2, 3, 5, 3, 2])
  assert.equal(all.otherUrgent, 0)

  const hub = V.contiCombinati(revisione, rows, { host: 'hub', workspace: '__all__' })
  assert.deepEqual([hub.review, hub.runTickets, hub.todo, hub.urgent, hub.working], [1, 1, 2, 2, 0])
  assert.equal(hub.otherUrgent, 1)

  const localAlpha = V.contiCombinati(revisione, rows, { host: 'local', workspace: 'alpha' })
  assert.deepEqual([localAlpha.review, localAlpha.runTickets, localAlpha.urgent, localAlpha.working], [1, 2, 1, 2])
  assert.equal(localAlpha.otherUrgent, 2)

  const empty = V.contiCombinati(revisione, rows, { host: 'local', workspace: 'nope' })
  assert.deepEqual([empty.review, empty.runTickets, empty.todo, empty.urgent, empty.working], [0, 0, 0, 0, 0])
  assert.equal(empty.otherUrgent, 3)

  const schede = Object.fromEntries(V.schede(q, { revisione, rows, filtro: { host: '__all__', workspace: '__all__' } }).map((x: any[]) => [x[0], x[2]]))
  assert.equal(schede.revisione, 3)
  assert.equal(schede.runs, 4)
})

test('Review view: cards, filters, done hidden by default, details, reply and confirm actions', () => {
  const html = V.revisione(q, NOW, stato())
  assert.ok(html.includes('Fix the build') && html.includes('Review deploy') && html.includes('Write docs'))
  assert.ok(html.includes('Tests pass now.'))
  assert.ok(html.includes('data-rev-azione="completa"') && html.includes('data-rev-azione="apri"') && html.includes('data-rev-apri-rispondi'))
  assert.ok(html.includes('data-rev-espandi="local::c1"'))
  assert.equal(html.includes('Old task'), false, 'done cards stay hidden by default')
  assert.ok(html.includes('data-rev-corpo-done'))
  assert.equal(html.includes('data-rev-card="local::c4"'), false)
  const shownDone = V.revisione(q, NOW, stato({ mostraCompletati: true }))
  assert.ok(shownDone.includes('Old task'))

  // Host filter narrows both list and counts; the empty scope shows a hint to view all.
  const hub = V.revisione(q, NOW, stato({ filtro: { host: 'hub', workspace: '__all__' } }))
  assert.ok(hub.includes('Review deploy'))
  assert.equal(hub.includes('Fix the build'), false)
  assert.ok(hub.includes('1</b> Waiting on my review'))
  const vuoto = V.revisione(q, NOW, stato({ filtro: { host: 'hub', workspace: 'nope' } }))
  assert.ok(vuoto.includes(T.revisione.noneWaiting) && vuoto.includes('data-rev-tutto'))
  assert.ok(vuoto.includes(V.e(T.revisione.otherUrgent(3))))

  // Expanded card shows the loaded full reply; reply box and feedback are rendered when active.
  const conDettaglio = V.revisione(q, NOW, stato({ espansi: ['local::c1'], dettagli: { 'local::c1': { stato: 'pronto', testo: 'Full reply text.' } }, rispondi: 'local::c1', esiti: { 'local::c1': { stato: 'ok', testo: 'Marked as done.' } } }))
  assert.ok(conDettaglio.includes('Full reply text.') && conDettaglio.includes('data-rev-invia="local::c1"') && conDettaglio.includes('Marked as done.'))

  // A section filter shows only that section.
  const soloWorking = V.revisione(q, NOW, stato({ sezione: 'working' }))
  assert.ok(soloWorking.includes('Write docs') && !soloWorking.includes('Fix the build'))
})

test('Runs view: badge filters, history toggle, search, grouping, cache hint and Doctor area', () => {
  const base = V.runs(q, NOW, stato())
  assert.ok(base.includes('Rotate key') && base.includes('Deploy') && base.includes('Running one'))
  assert.ok(base.includes('data-runs-filtro-stato="blocked"') && base.includes('data-runs-filtro-stato="completed"'))
  assert.ok(base.includes('data-runs-filtro-stato="run"'))
  assert.ok(base.includes('data-runs-scan="1"') && base.includes('data-runs-doctor="1"') && base.includes('data-runs-pulisci="1"'))
  assert.equal(base.includes('Lost one'), false, 'history stays hidden by default')
  assert.ok(base.includes(V.e(T.runs.hiddenCount(2))))

  const storico = V.runs(q, NOW, stato({ runsFiltro: { status: '', gruppo: 'run', storico: true, query: '', project: '__all__', agent: '__all__' } }))
  assert.ok(storico.includes('Done one') && storico.includes('Lost one') && storico.includes(V.e(T.runs.lostTag)))

  // Clicking a badge filters by ticket status, exactly like the click handler does.
  const blocked = V.runs(q, NOW, stato({ runsFiltro: { status: 'blocked', gruppo: 'run', storico: false, query: '', project: '__all__', agent: '__all__' } }))
  assert.ok(blocked.includes('Rotate key'))
  assert.equal(blocked.includes('Deploy'), false)
  assert.equal(blocked.includes('Need a decision'), false)

  const failed = V.runs(q, NOW, stato({ runsFiltro: { status: 'failed', gruppo: 'run', storico: false, query: '', project: '__all__', agent: '__all__' } }))
  assert.ok(failed.includes('Deploy') && !failed.includes('Rotate key'))

  const cerca = V.runs(q, NOW, stato({ runsFiltro: { status: '', gruppo: 'run', storico: false, query: 'which key', project: '__all__', agent: '__all__' } }))
  assert.ok(cerca.includes('Need a decision') && !cerca.includes('Rotate key'))

  const gruppo = V.runs(q, NOW, stato({ runsFiltro: { status: '', gruppo: 'workspace', storico: false, query: '', project: '__all__', agent: '__all__' } }))
  assert.ok(gruppo.includes('<h2>alpha') && gruppo.includes('<h2>beta'))

  // A truncated cache preview says how many Runs are shown out of the total.
  const troncato = V.runs(q, NOW, stato({ runs: { ...runsSnapshot, runs: [{}], cache: { truncated: true, shownRuns: 5, totalRuns: 12 } } }))
  assert.ok(troncato.includes(V.e(T.runs.cacheHint(5, 12))))

  // Expanded detail shows spec/result/messages/workers and older-history button when a cursor exists.
  const dettaglio = V.runs(
    q,
    NOW,
    stato({
      espansiRuns: ['runcard::local::run_1::task::t1'],
      dettagliRuns: {
        'runcard::local::run_1::task::t1': {
          stato: 'pronto',
          dati: {
            spec: 'Rotate the key',
            result: 'Question: rotate now?',
            messages: [{ id: 'm1', from: 'term', to: 'run:run_1', subject: 'Need a decision', body: 'Which key?', type: 'question', createdAt: '', unread: true, replied: false }],
            workers: [{ dispatchId: 'ctx_1', state: 'stopped', liveness: 'exited', agent: 'claude', terminal: 'term_1' }],
            text: 'assistant: waiting for the key',
            source: 'transcript · latest turn',
            cursor: 'c1',
            limited: true,
            warnings: []
          }
        }
      }
    })
  )
  assert.ok(dettaglio.includes('Which key?') && dettaglio.includes('ctx_1') && dettaglio.includes('data-runs-piu='))
  assert.ok(dettaglio.includes('Load older history'))

  // Scan/Doctor summary renders when present.
  const salute = V.runs(
    q,
    NOW,
    stato({
      scan: { ok: true, scannedAt: new Date(NOW).toISOString(), reason: 'manual', summary: { blocked: 1, unanswered: 0, overduePending: 0, failed: 0, noRouter: 0, total: 1, items: [], itemsTruncated: false }, notificationCount: 0, warnings: [] },
      doctor: { ok: true, checkedAt: new Date(NOW).toISOString(), cliVersion: '1.4.312', runtimeVersion: '1.4.312', contractOk: true, manifest: { version: '0.10.0', engines: '>=1.4.259', requiredVersion: '1.4.259', compatible: true }, storage: { schemaVersion: 1, supported: 1, readOnly: false }, host: { available: [], missing: [] }, warnings: [], errors: [] }
    })
  )
  assert.ok(salute.includes(V.e(T.salute.scanSummary(1, 0, 0, 0, 0))) && salute.includes('1.4.312') && salute.includes('0.10.0'))
})

test('hostile text is escaped in Review and Runs, and the page never emits raw markup from data', () => {
  const veleno = '"><img src=x onerror=alert(1)><script>alert(2)</script>'
  const rev = {
    ...revisione,
    cards: [card({ title: 'T' + veleno, replyPreview: 'R' + veleno, workspace: 'W' + veleno, agent: 'A' + veleno })]
  }
  const r = row({ title: 'T' + veleno, summary: 'S' + veleno, runName: 'Run' + veleno, agent: 'A' + veleno, workspaceName: 'W' + veleno })
  const html = V.revisione(q, NOW, stato({ revisione: rev, rows: [r] })) + V.runs(q, NOW, stato({ revisione: rev, rows: [r] }))
  for (const vivo of ['<img src=x', '<script>alert', 'onerror=alert(1)>']) assert.equal(html.includes(vivo), false, vivo)
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'))
})

test('Bot card SPAWNED: Clean is offered only for finished agents, with confirm, feedback and hidden restore', () => {
  const figlio = (over: Record<string, any> = {}) => ({
    chiave: 't:term_a',
    nome: 'Finished worker',
    tipo: 'worker',
    stato: 'finito',
    agente: 'Claude Code',
    terminale: 'term_a',
    da: NOW - 60_000,
    apri: { percorso: '/repo/alpha', terminale: 'term_a' },
    ...over
  })
  const bot = {
    id: 'a0000000-0000-4000-8000-000000000001',
    nome: 'Atlas',
    casa: 'atlas',
    foto: null,
    emoji: null,
    fotoSua: null,
    inPausa: false,
    agente: 'Claude Code',
    specialita: '',
    sessione: null,
    chat: [],
    item: [],
    worker: [],
    automazioni: [],
    figli: [
      figlio(),
      figlio({ chiave: 't:orca_session_id:c1', nome: 'Old chat', tipo: 'worker', terminale: 'orca_session_id:c1' }),
      figlio({ chiave: 't:term_working', nome: 'Working now', tipo: 'worker', stato: 'lavoro', terminale: 'term_working' }),
      figlio({ chiave: 't:term_waiting', nome: 'Waiting', tipo: 'worker', stato: 'aspetta', terminale: 'term_waiting' }),
      figlio({ chiave: 's:1', nome: 'sub-agent 1', tipo: 'sub', stato: 'lavoro', terminale: null })
    ],
    subConclusi: null
  }
  const qBot = { ...q, bot: [bot] }
  const html = V.panoramica(qBot, NOW, {})
  assert.ok(html.includes('data-spawned-pulisci="1"'))
  assert.ok(html.includes('Clean 2'))
  assert.ok(html.includes('data-spawned-chiave="t:term_a"') && html.includes('data-spawned-chiave="t:orca_session_id:c1"'))
  assert.equal(html.includes('data-spawned-chiave="t:term_working"'), false, 'working agents cannot be cleaned')
  assert.equal(html.includes('data-spawned-chiave="t:term_waiting"'), false, 'waiting agents cannot be cleaned')
  assert.equal(html.includes('data-spawned-chiave="s:1"'), false, 'Claude sub-agents have no Orca handle')

  const conferma = V.panoramica(qBot, NOW, { spawnedConfirm: { bot: bot.id, server: '', chiavi: ['t:term_a'] } })
  assert.ok(conferma.includes('data-spawned-conferma="1"') && conferma.includes('data-spawned-annulla="1"'))
  assert.ok(conferma.includes(V.e(T.bot.cleanConfirm(1))))
  assert.ok(conferma.includes('Orca chat tabs can only be closed in Orca'))

  const feedback = V.panoramica(qBot, NOW, { spawnedFeedback: { [`${''}:${bot.id}`]: { stato: 'ok', testo: 'Cleaned 1 in Orca; hidden 1 in Regia.' } } })
  assert.ok(feedback.includes('✓ Cleaned 1 in Orca'), 'feedback is rendered')

  const conNascosti = V.panoramica({ ...q, bot: [{ ...bot, figli: [], figliNascosti: 2 }] }, NOW, {})
  assert.ok(conNascosti.includes('data-spawned-ripristina="1"') && conNascosti.includes('2 hidden · restore'))
})

test('Runs view: run_unbound offers Hide in Regia and Clean in Orca with honest global-reset counts', () => {
  const unboundId = 'runcard::local::run_unbound::run'
  const unboundRow = row({
    id: unboundId,
    key: 'local:run_unbound:run',
    kind: 'run',
    runId: 'run_unbound',
    runName: 'Mail from terminals in no Run',
    ticketStatus: 'no-router',
    status: 'no-router',
    section: 'attention',
    title: 'Mail from terminals in no Run',
    summary: 'Mail from terminals in no Run · 2 messages',
    canReassess: false,
    messages: [
      { id: 'msg_u1', from: 'orca:items', to: 'orca_session_id:c1', subject: 'One', body: 'b1', type: 'status', createdAt: '', unread: false, replied: false },
      { id: 'msg_u2', from: 'orca:items', to: 'orca_session_id:c1', subject: 'Two', body: 'b2', type: 'status', createdAt: '', unread: false, replied: false }
    ]
  })
  // A real active Run (with a live worker in the fixture) never gets the unbound control.
  const senzaUnbound = V.runs(q, NOW, stato())
  assert.equal(senzaUnbound.includes('data-runs-unbound'), false)

  const tutti = [...rows, unboundRow]
  const html = V.runs(q, NOW, stato({ rows: tutti }))
  assert.ok(html.includes('data-runs-unbound="1"'))
  assert.ok(html.includes('Mail from terminals in no Run'))
  // Group header and row both offer the control for run_unbound.
  assert.ok(html.includes(`data-runs-host="local"`) && html.includes(`data-runs-run="run_unbound"`))
  // Inline confirmation: two clearly distinct options with global reset warning and safe cancel.
  const conferma = V.runs(
    q,
    NOW,
    stato({ rows: tutti, unboundConfirm: { host: 'local', runId: 'run_unbound', rowId: unboundId, groupMessages: 2, totalMessages: 13 } })
  )
  assert.ok(conferma.includes('data-runs-unbound-azione="nascondi"') && conferma.includes('data-runs-unbound-azione="azzera"'))
  assert.ok(conferma.includes('data-runs-unbound-annulla="1"'))
  assert.ok(conferma.includes('Hide in Regia') && conferma.includes('Clean in Orca'))
  assert.ok(conferma.includes('ALL 13 orchestration message(s)') && conferma.includes('not only these 2'))
  assert.ok(conferma.includes('cannot be undone'))
  // Detail also has the control.
  const dettaglio = V.runs(
    q,
    NOW,
    stato({
      rows: tutti,
      espansiRuns: [unboundId],
      dettagliRuns: { [unboundId]: { stato: 'pronto', dati: { messages: unboundRow.messages, workers: [], spec: '', result: '', text: '', warnings: [] } } }
    })
  )
  const corpoDettaglio = dettaglio.slice(dettaglio.indexOf('runs-dettaglio'))
  assert.ok(corpoDettaglio.includes('data-runs-unbound="1"'))
  // Global feedback stays visible even after the card disappears.
  const dopo = V.runs(q, NOW, stato({ rows, feedbackRuns: { __unbound: { stato: 'ok', testo: 'Hidden 12 message(s) in Regia only.' } } }))
  assert.ok(dopo.includes('Hidden 12 message(s) in Regia only.'))
})

// ---------- Usage / Context Insights panel ----------

const USO_UUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const FAKE_PASS_KEY = 'pass' + 'word'
const FAKE_PASS_VALUE = 'hunter' + '2'
const USO_CODEX = [
  JSON.stringify({ timestamp: '2026-06-10T03:00:00Z', type: 'session_meta', payload: { id: USO_UUID, cwd: '/Users/alice/projects/demo' } }),
  JSON.stringify({ timestamp: '2026-06-10T03:00:01Z', type: 'turn_context', payload: { model: 'gpt-5-codex' } }),
  JSON.stringify({ timestamp: '2026-06-10T03:00:02Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: `Fix /Users/alice token sk-ant-api03-abcdefghijklmnop and ${FAKE_PASS_KEY}=${FAKE_PASS_VALUE}` }] } }),
  JSON.stringify({ timestamp: '2026-06-10T03:00:03Z', type: 'response_item', payload: { type: 'function_call', name: 'shell', arguments: JSON.stringify({ command: 'npm test' }), call_id: 'c1' } }),
  JSON.stringify({ timestamp: '2026-06-10T03:00:05Z', type: 'response_item', payload: { type: 'function_call_output', call_id: 'c1', output: 'ok' } }),
  JSON.stringify({ timestamp: '2026-06-10T03:00:06Z', type: 'token_usage_record', model: 'gpt-5-codex', usage: { input_tokens: 1000, cached_input_tokens: 600, output_tokens: 200, reasoning_output_tokens: 50, total_tokens: 1200 } })
].join('\n')

const usageSnapshot = (over: Record<string, any> = {}) => ({
  quando: NOW,
  sessions: [
    {
      key: `local::${USO_UUID}`,
      sessionId: USO_UUID,
      agent: 'codex',
      title: 'Host summary title',
      workspaceId: null,
      workspaceName: '',
      hostId: 'local',
      hostLabel: 'This computer',
      branch: null,
      createdAt: NOW - 5000,
      updatedAt: NOW - 1000,
      messageCount: 2,
      totalTokens: 1200,
      running: false,
      source: 'host',
      dayAttribution: 'lastActive',
      contextTokens: null,
      contextWindow: null,
      costUsd: null,
      cacheHitRate: null,
      requests: 0,
      tools: 0
    },
    {
      key: 'local::bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      sessionId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      agent: 'claude',
      title: 'Unlinked claude session',
      workspaceId: null,
      workspaceName: '',
      hostId: 'local',
      hostLabel: 'This computer',
      branch: null,
      createdAt: NOW - 9000,
      updatedAt: NOW - 3000,
      messageCount: 1,
      totalTokens: 500,
      running: true,
      source: 'host',
      dayAttribution: 'lastActive',
      contextTokens: null,
      contextWindow: null,
      costUsd: null,
      cacheHitRate: null,
      requests: 0,
      tools: 0
    }
  ],
  workspaces: [{ id: 'ws1', name: 'demo' }],
  history: { available: true, truncated: true, rawCount: 200, scannedWorkspaces: 2, error: null, updatedAt: NOW },
  settings: { fasciaPredefinita: '7d', tariffaInput: 3, tariffaOutput: 15, granularitaTrend: 'step', modalitaTrend: 'total', fleetVisibile: true, ordineStrumenti: 'time', ordineFile: 'recent' },
  warnings: [],
  refreshing: false,
  ...over
})

test('Usage view renders overview, charts, heatmap day filter, unlinked matching and session detail actions', () => {
  const parsed = V.parseUsageImportFiles([{ name: 'rollout-demo.jsonl', size: USO_CODEX.length, text: USO_CODEX }])
  assert.equal(parsed.ok, true)
  assert.equal(parsed.sessions[0].sessionId, USO_UUID)
  assert.equal(parsed.sessions[0].totals.total, 1200)
  assert.ok(parsed.sessions[0].steps.every((s: any) => s.excerpt.length <= 3000))
  const local = parsed.sessions[0]

  const baseState = {
    dati: usageSnapshot(),
    range: '7d',
    filtro: { workspace: '__all__', agent: '__all__', day: '', search: '', sort: 'usage' },
    importi: [local],
    letto: local,
    selected: '',
    detail: { stato: 'idle' },
    trend: { granularity: 'step', mode: 'total', index: 0, step: null, compare: null, view: 'browser', cumulative: false, category: 'all' },
    quick: false,
    importErrors: [],
    importInfo: { files: 1, events: 6 },
    matchOpen: true,
    matches: {},
    matchWarnings: [],
    settingsOpen: false,
    feedback: ''
  }
  const overview = V.uso(q, NOW, baseState)
  for (const piece of [
    'Usage &amp; Context Insights',
    'data-uso-range="today"',
    'data-uso-range="7d"',
    'data-uso-range="30d"',
    'data-uso-workspace',
    'data-uso-agent',
    'data-uso-search',
    'data-uso-sort',
    'data-uso-giorno=',
    'Find unlinked projects',
    'Match folders',
    'data-uso-match="1"',
    'data-uso-sessione=',
    'Open local logs',
    'Clear imports',
    'data-uso-setting="usageInputUsdPerM"',
    'data-uso-setting="usageOutputUsdPerM"',
    'data-uso-setting="usageTrendGranularity"',
    'data-uso-setting="usageFleetVisible"',
    'Fleet &amp; delegations',
    'Last 7 days',
    '8 weeks of activity',
    'best-effort',
    'cache 15 s'
  ]) {
    assert.ok(overview.includes(piece), `missing ${piece}`)
  }
  // Masking: the synthetic secret and home folder name never reach the HTML.
  assert.ok(!overview.includes('sk-ant-api03-abcdefghijklmnop'))
  assert.ok(!overview.includes(FAKE_PASS_VALUE))
  assert.ok(!overview.includes('/Users/alice'))
  // The heatmap day button carries a clickable date.
  const day = /data-uso-giorno="([0-9-]+)"/.exec(overview)?.[1]
  assert.ok(day, 'heatmap has a clickable day')
  const filtered = V.uso(q, NOW, { ...baseState, filtro: { ...baseState.filtro, day } })
  assert.ok(filtered.includes('data-uso-pulisci-giorno') && filtered.includes('Filtered to'))

  // Selected session detail: explicit read buttons, breakdown, trend/browser/DNA, quick summary and masking.
  const detail = V.uso(q, NOW, { ...baseState, selected: `local::${USO_UUID}` })
  for (const piece of [
    'data-uso-indietro="1"',
    'Read this session',
    'Open local logs',
    'Quick summary (/context)',
    'Usage &amp; context breakdown',
    'Current context window',
    'Trend &amp; browser',
    'data-uso-trend-gran="step"',
    'data-uso-trend-gran="turn"',
    'data-uso-trend-mode="change"',
    'data-uso-view="dna"',
    'data-uso-point',
    'data-uso-compare',
    'data-uso-cumulative="1"',
    'data-uso-cat="tools"',
    'data-uso-step=',
    'Tool calls',
    'File activity',
    'Command execution',
    'Context changes &amp; events',
    'Paired tool time',
    '3,000 characters'
  ]) {
    assert.ok(detail.includes(piece), `missing ${piece}`)
  }
  assert.ok(detail.includes('$0.0060'), 'estimated cost from configured rates')
  assert.ok(!detail.includes('sk-ant-api03-abcdefghijklmnop') && !detail.includes('/Users/alice'))
  const dna = V.uso(q, NOW, { ...baseState, selected: `local::${USO_UUID}`, trend: { ...baseState.trend, view: 'dna' } })
  assert.ok(dna.includes('data-uso-step=') && dna.includes('uso-dna'))
  const compare = V.uso(q, NOW, { ...baseState, selected: `local::${USO_UUID}`, trend: { ...baseState.trend, index: 0, compare: 1 } })
  assert.ok(compare.includes('Compare with'))
  const quick = V.uso(q, NOW, { ...baseState, selected: `local::${USO_UUID}`, quick: true })
  assert.ok(quick.includes('Context summary (/context)') && quick.includes('Quick summary'))

  // Host-only session: no local detail is invented; explicit read prompt is shown.
  const hostOnly = V.uso(q, NOW, { ...baseState, importi: [], letto: null, selected: 'local::bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' })
  assert.ok(hostOnly.includes('Read this session') && hostOnly.includes('Host summary') && hostOnly.includes('Local logs are only available for sessions on this computer.') === false)
  assert.ok(hostOnly.includes('Host summary title') === false)

  // Tab count comes from the usage snapshot.
  const tabs = Object.fromEntries(V.schede(q, { revisione, rows, filtro: { host: '__all__', workspace: '__all__' }, uso: usageSnapshot() }).map((x: any[]) => [x[0], x[2]]))
  assert.equal(tabs.uso, 2)
})

test('Usage manual import limits: 12 files, 32 MiB each, 60,000 events, masked 3,000 char excerpts', () => {
  const files = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `f${i}.jsonl`, size: 10, text: JSON.stringify({ session_id: `s${i}`, type: 'message', timestamp: new Date(NOW).toISOString(), role: 'user', text: 'hello' }) }))
  assert.equal(V.parseUsageImportFiles(files(13)).ok, false)
  assert.match(V.parseUsageImportFiles(files(13)).errors.join(' '), /Too many files/)
  const big = V.parseUsageImportFiles([{ name: 'big.json', size: 33 * 1024 * 1024, text: '' }])
  assert.equal(big.ok, false)
  assert.match(big.errors.join(' '), /larger than 32 MiB/)
  const many = Array.from({ length: 60001 }, () => '{}').join('\n')
  const tooMany = V.parseUsageImportFiles([{ name: 'many.jsonl', size: many.length, text: many }])
  assert.equal(tooMany.ok, false)
  assert.match(tooMany.errors.join(' '), /Too many events/)
  // Excerpt cap + masking in the browser-side parser.
  const huge = JSON.stringify({ session_id: 's1', type: 'message', timestamp: new Date(NOW).toISOString(), role: 'user', text: `sk-ant-api03-abcdefghijklmnop /Users/alice ${'z'.repeat(10000)}` })
  const parsed = V.parseUsageImportFiles([{ name: 'huge.jsonl', size: huge.length, text: huge }])
  assert.equal(parsed.ok, true)
  const excerpt = parsed.sessions[0].steps[0].excerpt
  assert.equal(excerpt.length, 3000)
  assert.ok(!excerpt.includes('sk-ant-api03-abcdefghijklmnop') && !excerpt.includes('/Users/alice'))
  assert.ok(excerpt.includes('[redacted]') && excerpt.includes('/Users/[user]'))
})
