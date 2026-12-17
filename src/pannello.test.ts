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
