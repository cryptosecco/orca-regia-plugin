// La macchina a tre stati della Revisione: conversazioni normali, chat di Bot, sub-agenti/deleghe,
// grazia della risposta rapida, jitter dei timestamp, conferma/riapertura, prime esecuzioni.
import { assert, test } from 'orca/testing'
import {
  LOCAL_HOST,
  buildCards,
  emptyStore,
  hashText,
  markCardDone,
  markCardWorking,
  reconcileSessions,
  reopenCardToReview,
  scopeSessionId,
  type LiveSession,
  type PersistedReviewStore
} from './revisione'
import {
  argomentiAgenti,
  argomentiChatBot,
  argomentiLetturaAgente,
  argomentiRispostaMessaggio,
  argomentiRispostaSessione,
  argomentiRivaluta,
  argomentiRunList,
  argomentiRunShow,
  argomentiTaskList,
  argomentiWorkerRead
} from './fonti'

const NOW = Date.UTC(2026, 5, 10, 12, 0, 0)
const s = (over: Partial<LiveSession> = {}): LiveSession => ({
  id: 'local::a0000000-0000-4000-8000-000000000001',
  kind: 'chat',
  agent: 'claude',
  rawState: 'done',
  worktreeId: 'wt-1',
  workspace: 'alpha',
  repo: 'alpha',
  paneKey: 'pane-1',
  title: 'Fix the build',
  lastAssistantMessage: 'Done: tests pass.',
  updatedAt: NOW,
  ...over
})
const avviato = (): PersistedReviewStore => ({ ...emptyStore(), bootstrapped: true })

test('first run silently archives existing conversations as done; a new reply later brings one back to review', () => {
  const first = reconcileSessions(emptyStore(), [s()], { now: NOW, seedExistingDoneOnFirstRun: true })
  assert.equal(first.store.bootstrapped, true)
  assert.equal(first.newlyInReview.length, 0)
  assert.equal(first.store.records[s().id].bucket, 'done')

  const same = reconcileSessions(first.store, [s({ updatedAt: NOW + 1000 })], { now: NOW + 2000, seedExistingDoneOnFirstRun: true })
  assert.equal(same.store.records[s().id].bucket, 'done')
  assert.equal(same.newlyInReview.length, 0)

  const newer = reconcileSessions(first.store, [s({ lastAssistantMessage: 'Done: one more fix.', updatedAt: NOW + 3000 })], {
    now: NOW + 4000,
    seedExistingDoneOnFirstRun: true
  })
  assert.equal(newer.store.records[s().id].bucket, 'review')
  assert.equal(newer.newlyInReview.length, 1)
})

test('a normal chat that finishes goes to review and stays there until confirmed; viewing changes nothing', () => {
  const first = reconcileSessions(avviato(), [], { now: NOW, seedExistingDoneOnFirstRun: true })
  const working = s({ rawState: 'working', lastAssistantMessage: '', updatedAt: NOW })
  const inWork = reconcileSessions(first.store, [working], { now: NOW + 1000, seedExistingDoneOnFirstRun: true })
  assert.equal(inWork.store.records[working.id].bucket, 'working')

  const done = { ...working, rawState: 'done' as const, lastAssistantMessage: 'All set.', updatedAt: NOW + 5000 }
  const inReview = reconcileSessions(inWork.store, [done], { now: NOW + 6000, seedExistingDoneOnFirstRun: true })
  assert.equal(inReview.store.records[done.id].bucket, 'review')
  assert.equal(inReview.newlyInReview.length, 1)
  const cards = buildCards(inReview.store, [done], [])
  assert.deepEqual(cards.counts, { review: 1, working: 0, done: 0 })

  // Reading/reconciling again does not clear it.
  const again = reconcileSessions(inReview.store, [done], { now: NOW + 7000, seedExistingDoneOnFirstRun: true })
  assert.equal(again.store.records[done.id].bucket, 'review')

  const confirmed = markCardDone(again.store, done, NOW + 8000)
  assert.equal(confirmed.records[done.id].bucket, 'done')
  const reopened = reopenCardToReview(confirmed, done, NOW + 9000)
  assert.equal(reopened.records[done.id].bucket, 'review')
  assert.equal(reopened.records[done.id].manualReopenAt, NOW + 9000)
})

test('Bot chats complete on their own, but blocked/waiting Bot chats still enter review', () => {
  const first = reconcileSessions(avviato(), [], { now: NOW, seedExistingDoneOnFirstRun: true })
  const botDone = s({
    id: 'local::b0000000-0000-4000-8000-000000000001',
    workspace: 'Atlas',
    repo: 'Bots',
    isBotChat: true,
    botName: 'Atlas',
    botChatHome: true,
    rawState: 'done',
    lastAssistantMessage: 'Back to you.'
  })
  const res = reconcileSessions(first.store, [botDone], { now: NOW + 1000, seedExistingDoneOnFirstRun: true })
  assert.equal(res.store.records[botDone.id].bucket, 'done')
  assert.equal(res.newlyInReview.length, 0)

  const botWaiting = { ...botDone, rawState: 'waiting' as const }
  const res2 = reconcileSessions(res.store, [botWaiting], { now: NOW + 2000, seedExistingDoneOnFirstRun: true })
  assert.equal(res2.store.records[botDone.id].bucket, 'review')
  assert.equal(res2.newlyInReview.length, 1)
})

test('delegated/subordinate turns are reviewed by their Bot or coordinator, unless a direct human turn is open', () => {
  const first = reconcileSessions(avviato(), [], { now: NOW, seedExistingDoneOnFirstRun: true })
  const worker = s({
    id: 'local::c0000000-0000-4000-8000-000000000001',
    workspace: 'worker-space',
    hasLiveParent: true,
    promptMailType: 'handoff',
    prompt: 'Handoff to worker'
  })
  const res = reconcileSessions(first.store, [worker], { now: NOW + 1000, seedExistingDoneOnFirstRun: true })
  assert.equal(res.store.records[worker.id].bucket, 'done')

  // A human prompt on the same worker is not swallowed.
  const human = {
    ...worker,
    prompt: 'Please fix the login bug',
    promptMailType: undefined,
    promptMailFromRunId: undefined,
    lastAssistantMessage: 'Fixed the login bug.',
    hasLiveParent: false,
    isSupervisedWorker: true,
    updatedAt: NOW + 10_000
  }
  const res2 = reconcileSessions(res.store, [human], { now: NOW + 11_000, seedExistingDoneOnFirstRun: true })
  assert.equal(res2.store.records[worker.id].bucket, 'review')
})

test('a conversation with live children stays in progress, with a short handoff grace window', () => {
  const first = reconcileSessions(avviato(), [], { now: NOW, seedExistingDoneOnFirstRun: true })
  const coord = s({ rawState: 'done', activeChildCount: 2, lastAssistantMessage: 'Working on it.' })
  const withChildren = reconcileSessions(first.store, [coord], { now: NOW + 1000, seedExistingDoneOnFirstRun: true })
  assert.equal(withChildren.store.records[coord.id].bucket, 'working')
  const rec = withChildren.store.records[coord.id]
  assert.equal(rec.waitingForChildren, true)

  // Children gone, same reply: grace window holds in working.
  const cleared = { ...coord, activeChildCount: 0, updatedAt: NOW + 2000 }
  const inGrace = reconcileSessions(withChildren.store, [cleared], { now: NOW + 3000, seedExistingDoneOnFirstRun: true })
  assert.equal(inGrace.store.records[coord.id].bucket, 'working')
  // After the grace window it surfaces into review.
  const afterGrace = reconcileSessions(inGrace.store, [cleared], { now: NOW + 60_000, seedExistingDoneOnFirstRun: true })
  assert.equal(afterGrace.store.records[coord.id].bucket, 'review')
})

test('quick reply moves to working with a grace window, then back to review on a new reply or timeout', () => {
  const first = reconcileSessions(avviato(), [], { now: NOW, seedExistingDoneOnFirstRun: true })
  const done = s()
  let store: PersistedReviewStore = reconcileSessions(first.store, [done], { now: NOW + 1000, seedExistingDoneOnFirstRun: true }).store
  assert.equal(store.records[done.id].bucket, 'review')

  store = markCardWorking(store, done, NOW + 2000)
  assert.equal(store.records[done.id].bucket, 'working')

  // Poll before the assistant answer: still working during the grace window.
  const early = reconcileSessions(store, [done], { now: NOW + 5000, seedExistingDoneOnFirstRun: true })
  assert.equal(early.store.records[done.id].bucket, 'working')

  // A new assistant reply ends the turn and puts it back in review.
  const replied = { ...done, lastAssistantMessage: 'I checked the logs.', updatedAt: NOW + 6000 }
  const afterReply = reconcileSessions(early.store, [replied], { now: NOW + 7000, seedExistingDoneOnFirstRun: true })
  assert.equal(afterReply.store.records[done.id].bucket, 'review')
  assert.equal(afterReply.newlyInReview.length, 1)

  // Without a reply, after the grace window the stale poll also returns to review.
  const stale = reconcileSessions(store, [done], { now: NOW + 30_000, seedExistingDoneOnFirstRun: true })
  assert.equal(stale.store.records[done.id].bucket, 'review')
})

test('timestamp jitter alone does not resurrect a done conversation; a new reply does', () => {
  const first = reconcileSessions(emptyStore(), [], { now: NOW, seedExistingDoneOnFirstRun: true })
  const done = s()
  const seeded = reconcileSessions(first.store, [done], { now: NOW + 1000, seedExistingDoneOnFirstRun: true })
  assert.equal(seeded.store.records[done.id].bucket, 'done')
  const completed = markCardDone(seeded.store, done, NOW + 1000)

  const jitter = { ...done, updatedAt: done.updatedAt + 1 }
  const same = reconcileSessions(completed, [jitter], { now: NOW + 2000, seedExistingDoneOnFirstRun: true })
  assert.equal(same.store.records[done.id].bucket, 'done')

  const changed = { ...done, lastAssistantMessage: 'A different answer.', updatedAt: done.updatedAt + 2 }
  const back = reconcileSessions(completed, [changed], { now: NOW + 3000, seedExistingDoneOnFirstRun: true })
  assert.equal(back.store.records[done.id].bucket, 'review')
  assert.equal(back.store.records[done.id].completedReplyHash, null)
})

test('cards are filtered by hidden workspaces, grouped by host/workspace and sorted with decisions first', () => {
  const first = reconcileSessions(emptyStore(), [], { now: NOW, seedExistingDoneOnFirstRun: true })
  const a = s({ id: 'local::a0000000-0000-4000-8000-000000000001', workspace: 'alpha', title: 'A' })
  const b = s({ id: 'hub::a0000000-0000-4000-8000-000000000002', env: 'hub', sessionId: 'a0000000-0000-4000-8000-000000000002', workspace: 'beta', title: 'B', rawState: 'blocked' })
  const hidden = s({ id: 'local::a0000000-0000-4000-8000-000000000003', workspace: 'archive', title: 'C' })
  const res = reconcileSessions(first.store, [a, b, hidden], { now: NOW + 1000, seedExistingDoneOnFirstRun: false })
  const cards = buildCards(res.store, [a, b, hidden], ['archive'])
  assert.equal(cards.cards.length, 2)
  assert.equal(cards.cards[0].title, 'B')
  assert.equal(cards.cards[0].needsDecision, true)
  assert.equal(cards.workspaces.length, 2)
  assert.ok(cards.workspaces.some((w) => w.host === 'hub' && w.name === 'beta'))
  assert.equal(cards.counts.review, 2)
})

test('session ids are scoped by host so the same uuid on two machines never shares a record', () => {
  assert.notEqual(scopeSessionId('local', 'ABC-123'), scopeSessionId('hub', 'ABC-123'))
  assert.equal(scopeSessionId(LOCAL_HOST, 'chat:ABC'), 'local::abc')
  assert.equal(hashText(' same '), hashText('same'))
})

test('the Run/session CLI whitelist builds exact JSON commands and rejects unsafe ids', () => {
  assert.deepEqual(argomentiRunList(20), ['orchestration', 'run-list', '--limit', '20', '--full', '--json'])
  assert.deepEqual(argomentiRunShow('run_abc'), ['orchestration', 'run-show', '--id', 'run_abc', '--full', '--json'])
  assert.deepEqual(argomentiTaskList('run_abc'), ['orchestration', 'task-list', '--run', 'run_abc', '--full', '--json'])
  assert.deepEqual(argomentiWorkerRead('ctx_1', 32), ['orchestration', 'worker-read', '--dispatch', 'ctx_1', '--limit', '32', '--full', '--json'])
  assert.deepEqual(argomentiWorkerRead('ctx_1', 50, 'hub', 'cur_1'), ['orchestration', 'worker-read', '--dispatch', 'ctx_1', '--limit', '50', '--full', '--cursor', 'cur_1', '--environment', 'hub', '--json'])
  assert.deepEqual(argomentiAgenti('hub'), ['agent', 'list', '--environment', 'hub', '--json'])
  assert.deepEqual(argomentiLetturaAgente('c0000000-0000-4000-8000-000000000001'), ['agent', 'read', '--id', 'orca_session_id:c0000000-0000-4000-8000-000000000001', '--limit', '100', '--json'])
  assert.deepEqual(argomentiChatBot('Atlas'), ['bot', 'chats', '--bot', 'Atlas', '--all', '--json'])
  assert.deepEqual(argomentiRispostaSessione('c0000000-0000-4000-8000-000000000001', 'looks good'), ['agent', 'send', '--id', 'orca_session_id:c0000000-0000-4000-8000-000000000001', '--text', 'looks good', '--json'])
  assert.deepEqual(argomentiRispostaMessaggio('msg_1', 'yes', 'run_abc'), ['orchestration', 'reply', '--id', 'msg_1', '--body', 'yes', '--full', '--run', 'run_abc', '--json'])
  const reassess = argomentiRivaluta('run_abc', '{"source":"regia"}')
  assert.ok(reassess.includes('--type') && reassess.includes('question') && reassess.includes('--payload'))
  for (const bad of [
    () => argomentiRunShow('--to'),
    () => argomentiTaskList('run with spaces'),
    () => argomentiWorkerRead('-bad', 10),
    () => argomentiRispostaSessione('not-a-session', 'x'),
    () => argomentiRispostaMessaggio('msg_1', '   ')
  ]) {
    assert.throws(bad)
  }
})
