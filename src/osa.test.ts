// Il modello Run / 工单: mappatura dei record grezzi, stati, scadenze, persi, pulizia, filtri,
// scansione, anteprima 250 KB, Doctor e notifiche deduplicate.
import { assert, test } from 'orca/testing'
import {
  RUN_HISTORY_MAX_AGE_MS,
  RUN_LOST_GRACE_MS,
  applyHiddenMessages,
  buildRunDescriptors,
  buildRunRows,
  buildRunVisibility,
  buildScanItems,
  chiaveMessaggioNascosto,
  cleanRunCards,
  confirmRunCard,
  decisioniRun,
  emptyRunStore,
  groupRunRows,
  isLostActionableTask,
  localDateString,
  normalizeRunStore,
  normalizzaMessaggiNascosti,
  reconcileRunCards,
  reopenRunCard,
  runMessageCardId,
  runRowMatches,
  runRowView,
  summarizeRunVisibility,
  summarizeScanItems,
  workerWindowEnded,
  type RunBoardSnapshot,
  type RunView
} from './osa'
import { cachePreview } from './osaCache'
import { mapTaskRow, mapWorkerRow, messageViews, readRunFromRaw } from './osaRaccolta'
import { formatWorkerRead } from './osaDettaglio'
import { dispatchScanNotifications } from './osaNotifiche'
import { hostCapabilities, probeRuntime, runDoctor, manifestRequiredVersion } from './osaDoctor'

const NOW = new Date(2026, 5, 10, 12, 0, 0).getTime()
const TODAY = localDateString(new Date(NOW))
const host = { key: 'local', name: 'This computer', kind: 'local' as const, id: 'local', sshConnected: null }

function rawTask(over: Record<string, any> = {}) {
  return { id: 'task_1', run_id: 'run_1', task_title: 'Rotate key', status: 'blocked', spec: 'Rotate the key', result: 'Question: rotate now?', updated_at: '2026-06-10 11:30:00', dispatch_id: 'ctx_1', ...over }
}

function buildRawRun(): RunView {
  const tasks = [
    rawTask({ id: 'task_1', status: 'blocked', result: 'Question: rotate now?', deps: ['task_done'] }),
    rawTask({ id: 'task_pending', task_title: 'Recheck', status: 'pending', result: `Review: 2020-01-01` }),
    rawTask({ id: 'task_ready', task_title: 'Ready one', status: 'ready', result: '' }),
    rawTask({ id: 'task_dispatch', task_title: 'Running one', status: 'dispatched', result: '' }),
    rawTask({ id: 'task_done', task_title: 'Done one', status: 'completed', result: 'ok' }),
    rawTask({ id: 'task_failed', task_title: 'Failed one', status: 'failed', result: 'boom' })
  ]
  const workers = [
    { dispatchId: 'ctx_1', taskId: 'task_1', agent: 'claude', state: 'running', projection: { liveness: { verdict: 'live' } }, agentTerminalHandle: 'term_1' },
    { dispatchId: 'ctx_done', taskId: 'task_done', projection: { outcome: 'succeeded', liveness: { verdict: 'released' } } }
  ]
  const messages = [
    { id: 'msg_q1', run_id: 'run_1', type: 'question', from_handle: 'term_1', to_handle: 'run:run_1', subject: 'Need a decision', body: 'Which key?', read: 0, payload: JSON.stringify({ taskId: 'task_1', dispatchId: 'ctx_1' }), created_at: '2026-06-10 11:00:00' },
    { id: 'msg_stop_1', run_id: 'run_1', type: 'escalation', from_handle: 'term_1', to_handle: 'run:run_1', subject: 'Did not reach worker', body: 'worker stopped without reporting', read: 0, created_at: '2026-06-10 11:05:00' }
  ]
  return readRunFromRaw({
    host,
    rawRun: { id: 'run_1', name: 'Fix auth', objective: 'Fix the auth flow', coordinator_handle: 'bot:Atlas', project: 'p1', updated_at: '2026-06-10 11:45:00' },
    rawTasks: tasks,
    rawWorkers: workers,
    rawMessages: messages,
    workspaces: [{ id: 'ws_1', name: 'main', path: '/repo', project: 'p1', projectName: 'Alpha', host: 'local' }],
    projects: [{ id: 'p1', name: 'Alpha', host: 'local' }]
  })
}

test('raw Run rows map to tasks, workers, messages, dependencies and overdue review dates', () => {
  const run = buildRawRun()
  assert.equal(run.name, 'Fix auth')
  assert.equal(run.tasks.length, 6)
  const blocked = run.tasks.find((t) => t.id === 'task_1')!
  assert.equal(blocked.blockedQuestion, 'Question: rotate now?')
  assert.deepEqual(blocked.dependencies, [])
  const pending = run.tasks.find((t) => t.id === 'task_pending')!
  assert.equal(pending.reviewDate, '2020-01-01')
  assert.equal(run.workers[0].dispatchId, 'ctx_1')
  assert.equal(run.workers[0].liveness, 'live')
  assert.equal(run.messages.find((m) => m.id === 'msg_q1')!.unread, true)
  assert.equal(run.messages.find((m) => m.id === 'msg_stop_1')!.systemReceipt, true)
  // A reply after the question marks it replied.
  const replied = messageViews(
    [
      { id: 'msg_q2', type: 'question', from_handle: 'term_1', to_handle: 'run:run_1', subject: 'Q', body: 'b', thread_id: 'msg_q2', created_at: '2026-06-10 11:00:00' },
      { id: 'msg_a2', type: 'answer', from_handle: 'bot:Atlas', to_handle: 'term_1', subject: 'A', body: 'yes', thread_id: 'msg_q2', created_at: '2026-06-10 11:01:00' }
    ],
    { id: 'run_1', coordinator_handle: 'bot:Atlas' }
  )
  assert.equal(replied[0].replied, true)
  assert.equal(replied[0].repliedBy, 'msg_a2')
})

test('ticket states: blocked, failed, overdue-pending, completed, cancelled, ready, dispatched; no-router Run row', () => {
  const run = buildRawRun()
  const { descriptors, stats } = buildRunDescriptors([run], [{ id: 'ws_1', name: 'main', path: '/repo', project: 'p1', projectName: 'Alpha', host: 'local' }], [{ id: 'p1', name: 'Alpha', host: 'local' }], NOW)
  const byTitle = new Map(descriptors.map((d) => [d.title, d]))
  assert.equal(byTitle.get('Rotate key')!.ticketStatus, 'blocked')
  assert.equal(byTitle.get('Recheck')!.ticketStatus, 'overdue-pending')
  assert.equal(byTitle.get('Failed one')!.ticketStatus, 'failed')
  assert.equal(byTitle.get('Done one')!.ticketStatus, 'completed')
  assert.equal(byTitle.get('Ready one')!.desiredBucket, 'working')
  assert.equal(byTitle.get('Running one')!.ticketStatus, 'dispatched')
  assert.equal(stats.blockedTasks >= 1, true)
  assert.equal(stats.overduePendingTasks, 1)
  // A Run without a coordinator handle has a Run-level no-router row.
  const noRouter = readRunFromRaw({
    host,
    rawRun: { id: 'run_2', name: 'Orphan run', objective: 'x', coordinator_handle: '', updated_at: '2026-06-10 11:45:00' },
    rawTasks: [rawTask({ id: 't', run_id: 'run_2', status: 'pending', result: '' })],
    rawWorkers: [],
    rawMessages: []
  })
  const nr = buildRunDescriptors([noRouter], [], [], NOW)
  assert.ok(nr.descriptors.some((d) => d.ticketStatus === 'no-router' && d.desiredBucket === 'review'))
  assert.equal(nr.stats.noRouterRuns, 1)
})

test('completed tasks count by Run, project, workspace and agent', () => {
  const run = buildRawRun()
  const { stats } = buildRunDescriptors([run], [{ id: 'ws_1', name: 'main', path: '/repo', project: 'p1', projectName: 'Alpha', host: 'local' }], [{ id: 'p1', name: 'Alpha', host: 'local' }], NOW)
  assert.equal(stats.completedTasks, 1)
  assert.deepEqual(stats.byRun.map((g) => [g.label, g.count]), [['Fix auth', 1]])
  assert.deepEqual(stats.byProject.map((g) => [g.label, g.count]), [['Alpha', 1]])
  assert.equal(stats.byWorkspace.length, 1)
  assert.equal(stats.byAgent[0].count, 1)
})

test('run_unbound with mail is a visible no-router card; hiding all its mail removes it from rows, stats and scan', () => {
  const unbound = readRunFromRaw({
    host,
    rawRun: { id: 'run_unbound', objective: 'Mail from terminals in no Run', coordinator_handle: null, updated_at: '2026-06-10 11:45:00' },
    rawTasks: [],
    rawWorkers: [],
    rawMessages: [
      { id: 'msg_u1', run_id: 'run_unbound', type: 'status', from_handle: 'orca:items', to_handle: 'orca_session_id:c1', subject: 'Item changed', body: 'first', created_at: '2026-06-10 11:00:00' },
      { id: 'msg_u2', run_id: 'run_unbound', type: 'status', from_handle: 'orca:items', to_handle: 'orca_session_id:c1', subject: 'Item changed again', body: 'second', created_at: '2026-06-10 11:10:00' }
    ]
  })
  const snapshot: RunBoardSnapshot = { runs: [unbound], workspaces: [], projects: [], agents: [], stats: buildRunDescriptors([unbound], [], [], NOW).stats, more: false, warnings: [], refreshedAt: NOW }
  const built = buildRunDescriptors([unbound], [], [], NOW)
  const descriptor = built.descriptors.find((d) => d.runId === 'run_unbound')!
  assert.equal(descriptor.ticketStatus, 'no-router')
  assert.equal(descriptor.desiredBucket, 'review')
  assert.equal(descriptor.needsDecision, true)
  assert.ok(descriptor.preview.includes('Mail from terminals in no Run · 2 messages'))
  assert.equal(built.stats.noRouterRuns, 1)
  assert.equal(built.stats.actionableMessages, 0)
  assert.equal(built.stats.totalRuns, 1)

  const rows = buildRunRows(snapshot, NOW)
  const row = rows.find((r) => r.runId === 'run_unbound')!
  assert.equal(row.section, 'attention')
  assert.equal(row.ticketStatus, 'no-router')
  assert.equal(row.messages.length, 2)
  const visibility = summarizeRunVisibility(rows)
  assert.equal(visibility.noRouter.length, 1)
  const scan = summarizeScanItems(buildScanItems(snapshot, NOW))
  assert.equal(scan.noRouter, 1)
  assert.equal(scan.total, 1)

  // Hide one message: the card stays with one message.
  const uno = applyHiddenMessages(snapshot, new Set([chiaveMessaggioNascosto('local', 'msg_u1')]))
  assert.equal(uno.runs[0].messages.length, 1)
  assert.equal(uno.stats.noRouterRuns, 1)

  // Hide the last visible message: run_unbound disappears from rows, counts and scan.
  const tutti = applyHiddenMessages(snapshot, new Set([chiaveMessaggioNascosto('local', 'msg_u1'), chiaveMessaggioNascosto('local', 'msg_u2')]))
  assert.equal(tutti.runs.length, 0)
  assert.equal(tutti.stats.noRouterRuns, 0)
  assert.equal(buildRunRows(tutti, NOW).some((r) => r.runId === 'run_unbound'), false)
  assert.equal(summarizeScanItems(buildScanItems(tutti, NOW)).total, 0)

  // An empty run_unbound (0 messages, no tasks or workers) never becomes a card.
  const vuoto = readRunFromRaw({
    host,
    rawRun: { id: 'run_unbound', objective: 'Mail from terminals in no Run', coordinator_handle: null, updated_at: '2026-06-10 11:45:00' },
    rawTasks: [],
    rawWorkers: [],
    rawMessages: []
  })
  const niente = buildRunDescriptors([vuoto], [], [], NOW)
  assert.equal(niente.descriptors.some((d) => d.runId === 'run_unbound'), false)
  assert.equal(niente.stats.totalRuns, 0)
  assert.equal(niente.stats.noRouterRuns, 0)
  assert.equal(buildRunRows({ runs: [vuoto], workspaces: [], projects: [], agents: [], stats: niente.stats, more: false, warnings: [], refreshedAt: NOW }, NOW).length, 0)

  // Hidden-message records are validated and deduplicated.
  assert.deepEqual(normalizzaMessaggiNascosti([{ host: 'hub', id: 'msg_u1', hiddenAt: 5 }, { host: 'hub', id: 'msg_u1', hiddenAt: 6 }, { host: 'hub', id: '' }, 7]), [{ host: 'hub', id: 'msg_u1', hiddenAt: 5 }])
})

test('lost tickets: only without live workers, after the worker window ends and past the 60 m grace', () => {
  const old = new Date(NOW - 2 * RUN_LOST_GRACE_MS).toISOString()
  assert.equal(workerWindowEnded({ state: 'stopped', liveness: 'exited' }), true)
  assert.equal(workerWindowEnded({ state: 'running', liveness: 'live' }), false)
  const base = { actionable: true, runHasLiveWorker: false, task: { updatedAt: old }, run: { updatedAt: old }, nowMs: NOW, lostGraceMs: RUN_LOST_GRACE_MS }
  assert.equal(isLostActionableTask({ ...base, worker: { state: 'stopped', liveness: 'exited', updatedAt: old } as any }), true)
  assert.equal(isLostActionableTask({ ...base, runHasLiveWorker: true, worker: { state: 'stopped', liveness: 'exited', updatedAt: old } as any }), false)
  assert.equal(isLostActionableTask({ ...base, worker: { state: 'running', liveness: 'live', updatedAt: old } as any }), false)
  const recent = new Date(NOW - 1000).toISOString()
  assert.equal(isLostActionableTask({ ...base, task: { updatedAt: recent }, worker: { state: 'stopped', liveness: 'exited', updatedAt: recent } as any }), false)
})

test('reconcile, confirm, reopen, clean and dismissed history', () => {
  const run = buildRawRun()
  const descriptors = buildRunDescriptors([run], [], [], NOW).descriptors
  const first = reconcileRunCards(emptyRunStore(), descriptors, { now: NOW, bootstrapped: true })
  assert.equal(first.store.bootstrapped, true)
  const blockedId = descriptors.find((d) => d.title === 'Rotate key')!.id
  assert.equal(first.store.records[blockedId].bucket, 'review')
  const confirmed = confirmRunCard(first.store, blockedId, first.store.records[blockedId].fingerprint, NOW + 1)
  assert.equal(confirmed.records[blockedId].bucket, 'done')
  assert.equal(confirmed.records[blockedId].manualConfirmed, true)
  const reopened = reopenRunCard(confirmed, blockedId, NOW + 2)
  assert.equal(reopened.records[blockedId].bucket, 'review')
  assert.equal(reopened.records[blockedId].manualReopenAt, NOW + 2)

  // Clean archives completed/history but leaves pending work alone.
  const clean = cleanRunCards(confirmed, descriptors, { now: NOW + 3 })
  assert.ok(clean.cleanedIds.length >= 1)
  assert.equal(clean.store.records[blockedId]?.dismissedAt, undefined)
  const doneId = descriptors.find((d) => d.title === 'Done one')!.id
  const doneRow = buildRunRows({ runs: [run], workspaces: [], projects: [], agents: [], stats: buildRunDescriptors([run], [], [], NOW).stats, more: false, warnings: [], refreshedAt: NOW }, NOW)
  assert.equal(doneRow.some((r) => r.id === doneId), true)
  const afterClean = cleanRunCards({ ...clean.store, records: { ...clean.store.records, [doneId]: { ...confirmed.records[blockedId], id: doneId, fingerprint: descriptors.find((d) => d.id === doneId)!.fingerprint } } }, descriptors, { now: NOW + 4 })
  assert.ok(afterClean.cleanedIds.includes(doneId))
  assert.ok(afterClean.store.records[doneId].dismissedAt)
  const decisioni = decisioniRun(afterClean.store, descriptors)
  assert.ok(decisioni.dismissedIds.includes(doneId))
  assert.equal(normalizeRunStore(afterClean.store).version, 1)
  assert.equal(buildRunRows({ runs: [run], workspaces: [], projects: [], agents: [], stats: buildRunDescriptors([run], [], [], NOW).stats, more: false, warnings: [], refreshedAt: NOW }, NOW, undefined, undefined, afterClean.store.records).some((r) => r.id === doneId), false)
})

test('rows, visibility, filters, grouping and scan items agree on the same visible set', () => {
  const run = buildRawRun()
  const snapshot: RunBoardSnapshot = { runs: [run], workspaces: [], projects: [], agents: [], stats: buildRunDescriptors([run], [], [], NOW).stats, more: false, warnings: [], refreshedAt: NOW }
  const rows = buildRunRows(snapshot, NOW)
  const visibility = summarizeRunVisibility(rows)
  assert.ok(visibility.pending.length >= 2)
  assert.ok(visibility.urgent.length >= 2)
  assert.deepEqual(visibility.visible.map((r) => r.id).sort(), [...visibility.pending, ...visibility.working].map((r) => r.id).sort())
  assert.equal(runRowMatches(visibility.pending[0], { status: 'attention' }), true)
  assert.equal(runRowMatches(visibility.pending[0], { status: 'blocked' }), visibility.pending[0].ticketStatus === 'blocked')
  assert.equal(runRowMatches(visibility.visible[0], { includeHistory: false }), true)
  const groups = groupRunRows(rows.filter((r) => r.section !== 'history'), 'agent')
  assert.equal(groups.length >= 1, true)
  assert.equal(groups.reduce((n, g) => n + g.rows.length, 0), rows.filter((r) => r.section !== 'history').length)

  const items = buildScanItems(snapshot, NOW)
  const summary = summarizeScanItems(items)
  assert.equal(summary.total, items.length)
  assert.equal(summary.blocked, items.filter((i) => i.kind === 'blocked').length)
  assert.equal(summary.overduePending, 1)
  // Filtering by another host yields zero items and zero counts: no inflated numbers.
  const none = buildScanItems(snapshot, NOW, {}, undefined, undefined, { host: 'hub' })
  assert.equal(summarizeScanItems(none).total, 0)
  // Row views carry the fields the panel needs without duplicating whole Runs.
  const view = runRowView(rows[0])
  assert.equal('run' in view, false)
  assert.ok(view.messages.length >= 0)
})

test('the 250 KB cache preview keeps pending runs first and reports shown/total', () => {
  const big = (i: number, blocked: boolean): RunView => ({
    runId: `run_${i}`,
    name: `Run ${i}`,
    objective: 'x'.repeat(5000),
    project: 'p1',
    projectName: 'Alpha',
    handle: blocked ? '' : 'bot:Atlas',
    tasks: [{ id: `t${i}`, runId: `run_${i}`, title: `Task ${i}`, status: blocked ? 'blocked' : 'completed', spec: 's'.repeat(5000), result: blocked ? 'Question: now?' : 'r'.repeat(5000), resultTitle: '', resultSource: '', dependencies: [], updatedAt: new Date(NOW).toISOString(), dispatchId: '', assignee: '' }],
    workers: [],
    messages: Array.from({ length: 10 }, (_, k) => ({ id: `m${i}_${k}`, from: 'a', to: 'run:run_x', subject: 's'.repeat(500), body: 'b'.repeat(2000), type: 'status', createdAt: new Date(NOW).toISOString(), unread: true, deliveredAt: '', delivered: true, taskId: '', dispatchId: '', threadId: '', replied: false, source: '', systemReceipt: false })),
    updatedAt: new Date(NOW - i * 1000).toISOString(),
    host: 'local',
    hostName: 'This computer'
  })
  const runs = Array.from({ length: 35 }, (_, i) => big(i, i === 20))
  runs[20].handle = ''
  runs[20].tasks[0].status = 'pending'
  runs[20].tasks[0].result = 'Review: 2020-01-01'
  const snapshot: RunBoardSnapshot = { runs, workspaces: [], projects: [], agents: [], stats: buildRunDescriptors(runs, [], [], NOW).stats, more: false, warnings: [], refreshedAt: NOW }
  const preview = cachePreview(snapshot, ['run_20'])
  assert.ok(preview.cache!.truncated)
  assert.ok(preview.cache!.bytes! <= 250_000)
  assert.equal(preview.cache!.shownRuns, preview.runs.length)
  assert.equal(preview.cache!.totalRuns, runs.length)
  assert.ok(preview.runs.some((r) => r.runId === 'run_20'), 'the pending run is kept')
  const direct = cachePreview(snapshot, ['run_20'])
  assert.equal(direct.cache!.truncated, true)
})

test('worker-read formats latest turn, history and capped output in English', () => {
  const latest = formatWorkerRead(
    {
      source: 'transcript',
      transcript: {
        messages: [
          { role: 'user', blocks: [{ type: 'text', text: 'Fix the bug' }] },
          { role: 'assistant', blocks: [{ type: 'text', text: 'Fixed and tested.' }] }
        ]
      }
    },
    false
  )
  assert.ok(latest.text.includes('user: Fix the bug'))
  assert.ok(latest.text.includes('assistant: Fixed and tested.'))
  assert.equal(latest.source, 'transcript · latest turn')
  const history = formatWorkerRead({ source: 'transcript', cursor: 'c1', transcript: { messages: [{ role: 'assistant', blocks: [{ type: 'text', text: 'old' }] }] } }, true)
  assert.equal(history.cursor, 'c1')
  assert.ok(history.source.includes('history'))
})

test('Doctor checks CLI/runtime versions, manifest engines, storage schema and host capabilities', async () => {
  const probe = await probeRuntime(
    { version: async () => '1.4.312', status: async () => ({ runtime: { reachable: true, appVersion: '1.4.312' } }), check: async () => ({}) },
    { now: NOW }
  )
  assert.equal(probe.contractOk, true)
  assert.equal(probe.cliVersion, '1.4.312')
  const capabilities = hostCapabilities({ api: { major: 1, minor: 10 }, has: (m) => m !== 'workspace.readContext' })
  assert.ok(capabilities.missing.includes('workspace.readContext'))
  const report = runDoctor({
    probe,
    host: capabilities,
    storage: { schemaVersion: 1, supported: 1, readOnly: false },
    manifest: { version: '0.10.0', engines: '>=1.4.259', valid: true },
    now: new Date(NOW)
  })
  assert.equal(report.ok, true)
  assert.equal(report.manifest.compatible, true)
  assert.ok(report.warnings.some((w) => w.includes('workspace.readContext')))
  assert.equal(manifestRequiredVersion('>=1.4.259'), '1.4.259')

  const stale = await probeRuntime(
    { version: async () => '1.4.200', status: async () => ({ runtime: { reachable: true, appVersion: '1.4.200' } }), check: async () => ({}) },
    { now: NOW }
  )
  const bad = runDoctor({
    probe: stale,
    host: hostCapabilities({ has: () => true }),
    storage: { schemaVersion: 2, supported: 1, readOnly: true },
    manifest: { valid: true, engines: '>=1.4.259', version: '0.10.0' },
    now: new Date(NOW)
  })
  assert.equal(bad.ok, false)
  assert.ok(bad.errors.some((e) => e.includes('does not satisfy manifest engines')))
  assert.ok(bad.errors.some((e) => e.includes('newer than supported')))
})

test('scan notifications deduplicate by fingerprint, stay silent on the first baseline, and honor category toggles', async () => {
  const items = [
    { kind: 'blocked' as const, key: 'k1', host: 'local', runId: 'run_1', title: 'Blocked one', detail: 'needs decision' },
    { kind: 'failed' as const, key: 'k2', host: 'local', runId: 'run_1', title: 'Failed one', detail: 'boom' }
  ]
  const summary = summarizeScanItems(items)
  const calls: { title: string; body: string }[] = []
  const notify = async (title: string, body: string) => {
    calls.push({ title, body })
    return true
  }
  const settings = { notifyOnBlocked: true, notifyOnOverdue: true, notifyOnFailed: true }
  const first = await dispatchScanNotifications({ summary, items, previousNotified: null, settings, notify })
  assert.equal(first.notificationCount, 0)
  assert.equal(calls.length, 0)

  const second = await dispatchScanNotifications({ summary, items, previousNotified: first.notified, settings, notify })
  assert.equal(second.notificationCount, 0)
  assert.equal(calls.length, 0)

  const changed = [
    ...items,
    { kind: 'blocked' as const, key: 'k3', host: 'local', runId: 'run_2', title: 'Another', detail: 'now' }
  ]
  const third = await dispatchScanNotifications({ summary: summarizeScanItems(changed), items: changed, previousNotified: second.notified, settings, notify })
  assert.equal(third.notificationCount, 1)
  assert.equal(calls.length, 1)
  assert.ok(calls[0].title.includes('blocked tasks'))

  const off = await dispatchScanNotifications({
    summary: summarizeScanItems(changed),
    items: changed,
    previousNotified: first.notified,
    settings: { notifyOnBlocked: false, notifyOnOverdue: false, notifyOnFailed: false },
    notify
  })
  assert.equal(off.notificationCount, 0)
})
