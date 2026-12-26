// The chats of the bots: opening the very chat that was clicked (`orca bot chats open`), and the Chats view.
import { execFileSync } from 'node:child_process'
import { appendFileSync, closeSync, constants, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assert, mockHost, mountWorker, test, afterEach } from 'orca/testing'
import { BOTS, CHATS, HOME, demoChats, demoHomes, demoSessioni } from '../demo/demo.mjs'
import { agenteVisto, argomentiChat, argomentiChiudi, argomentiDi, argomentiLegame, argomentiTerminali, chiudiTerminaleDi, COMANDI, dipendenzeVere, ID_CHAT, leggiItem, mandaScelta, memoriaCli, apriChat, fondoDi as fondoDelFile, type Dipendenze, type FileAperto } from './fonti'
import { CHIAVE_AGENTI, CHIAVE_CAMPI, dalFondo, finestraDi, FONDO_BYTE, leggiTrascrizione, memoriaTrascrizioni, normaSessioni, sessioneCerta, sessioneDi, type MemoriaTrascrizioni } from './campi'
import { contiDelle, normaConti, titolareDalFondo } from './conti'
import { componi, normaCli, normaMotore, oggettoScelta } from './norma'
import { componiChat, FINITA_DA_POCO_MS, inUnTerminale, leggiLegame, oraDelDatabase } from './chat'
import { ATTESA_TUTTO_MS, avvia, deactivate } from './worker'

const NOW = Date.UTC(2026, 5, 10, 12, 0, 0)

type Finte = { cli: Record<string, any>; dip: Dipendenze; lanci: string[]; timer: { ms: number; fn: () => void }[]; ora: { adesso: number }; rifiuta: Set<string> }
/** A stand-in Orca over `demoChats`. `lanci`: every command, without `--json`; `rifiuta`: the ones it says no to, by how they start. */
function finte(): Finte {
  const cli = demoChats(NOW) as Record<string, any>
  const homes = demoHomes() as Record<string, unknown>
  const lanci: string[] = [], timer: Finte['timer'] = [], ora = { adesso: NOW }, rifiuta = new Set<string>()
  const manca = async (): Promise<never> => {
    throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
  }
  const dip: Dipendenze = {
    casa: HOME,
    vivo: () => true,
    adesso: () => ora.adesso,
    lancia: async (_eseguibile, argomenti) => {
      const c = argomenti.filter((a) => a !== '--json').join(' ')
      lanci.push(c)
      if ([...rifiuta].some((r) => c.startsWith(r))) return JSON.stringify({ ok: false, error: { code: 'invalid_argument', message: 'No such chat' } })
      if (/^bot chats open /.test(c)) return JSON.stringify({ ok: true, result: { chatId: c.split(' ')[3], focused: true } })
      if (!(c in cli)) throw new Error('no such command in the demo: ' + c)
      return JSON.stringify({ ok: true, result: cli[c] })
    },
    lanciaCon: async () => {
      throw new Error('nothing here writes to a bot')
    },
    leggiFile: async (percorso) => {
      const casa = /\/\.orca\/bots\/([^/]+)\/bot\.json$/.exec(percorso)?.[1]
      return casa && homes[casa] ? JSON.stringify(homes[casa]) : manca()
    },
    elenca: async (cartella) => (cartella.endsWith('/.orca/bots') ? Object.keys(homes) : manca()),
    stato: manca,
    vero: async (percorso) => percorso,
    leggiByte: manca,
    leggiFondo: manca,
    dopo: (ms, fn) => {
      timer.push({ ms, fn })
      return { annulla() {} }
    },
    osserva: () => ({ chiudi() {} })
  }
  return { cli, dip, lanci, timer, ora, rifiuta }
}

let attivo: { deactivate(): Promise<void> | void } | undefined
afterEach(async () => {
  await attivo?.deactivate()
  attivo = undefined
})
async function monta(f: Finte, storage: Record<string, any> = {}, risultati: Record<string, unknown> = {}) {
  const casa = (f.cli['worktree ps --limit 300'].worktrees as any[]).map((w) => ({ id: w.worktreeId, kind: w.repo === 'Bots' ? 'folder' : 'worktree', name: w.displayName, path: w.path, branch: null, hostId: 'local' }))
  const host = mockHost({
    results: { 'workspace.list': { workspaces: casa, truncated: false }, 'terminal.focus': { focused: true }, 'workspace.open': { opened: true }, 'commands.run': { ran: true }, 'notifications.show': { delivered: true }, 'statusBar.update': { ok: true }, ...risultati },
    settings: {},
    storage
  })
  const worker = await mountWorker({ default: (orca) => avvia(orca, f.dip), deactivate }, { host, events: ['agent.status.changed', 'workspace.changed', 'workspace.created', 'workspace.removed'], commands: ['show'] })
  attivo = worker
  // Orca refuses a whole reply that has one `undefined` in it: every reply goes through its own check.
  const diretta = worker.request
  worker.request = (async (...a: any[]) => {
    const reply = await (diretta as any)(...a)
    await mockHost({ requests: { reply } }).bridge.call('plugin.request', { name: 'reply' })
    return reply
  }) as typeof worker.request
  return { host, worker }
}
/** The targets of the elements whose tag carries `segno`, decoded. */
const bersagli = (html: string, segno: string) => [...html.matchAll(/<button[^>]*data-apri="([^"]*)"[^>]*>/g)].filter((m) => m[0].includes(segno)).map((m) => JSON.parse(m[1].replace(/&quot;/g, '"')))

// ---------- opening a chat ----------

test('the command that opens a chat takes a bot id and a chat id, and nothing else', () => {
  assert.deepEqual(argomentiChat(BOTS.atlas.id, CHATS.pricing), ['bot', 'chats', 'open', CHATS.pricing, '--bot', BOTS.atlas.id, '--focus', '--json'])
  assert.deepEqual(argomentiChat(BOTS.atlas.id, CHATS.pricing, 'hub').slice(-3), ['--environment', 'hub', '--json'])
  for (const chat of ['', '--all', '-x', 'a b', '../x', 'x'.repeat(200)]) {
    assert.equal(ID_CHAT.test(chat), false, chat)
    assert.throws(() => argomentiChat(BOTS.atlas.id, chat), /invalid chat id/)
  }
  assert.throws(() => argomentiChat('Atlas', CHATS.pricing), /invalid bot id/)
  assert.throws(() => argomentiChat(BOTS.atlas.id, CHATS.pricing, '--help'), /invalid server name/)
  // The general builder does not let the template through with its placeholder in it.
  assert.throws(() => argomentiDi('chatApri', BOTS.atlas.id), /needs argomentiChat/)
})

test('a bot card opens its Home Chat, a queue item the chat it came from, or the Home Chat when it does not say', async () => {
  const f = finte()
  const { host, worker } = await monta(f)
  const q = await worker.request('regia.aggiorna')
  const V = await import('../panel/viste.js')
  const casa = '~/.orca/bots/atlas'
  assert.deepEqual(bersagli(V.panoramica(q, NOW, {}), 'collega chat').find((b) => b.bot === BOTS.atlas.id), { percorso: casa, terminale: null, bot: BOTS.atlas.id, chat: CHATS.atlas })
  const coda = V.coda(q, NOW, {})
  const voce = (n: number) => bersagli(coda, `data-k="va:${BOTS.atlas.id}:demo-${n}"`)[0]
  assert.equal(voce(12).chat, CHATS.pricing)
  assert.equal(voce(14).chat, CHATS.atlas)
  // The click opens that chat, and neither the folder nor a terminal.
  f.lanci.length = 0
  assert.deepEqual(await worker.request('regia.apri', voce(12)), { aperto: true, come: 'chat' })
  assert.deepEqual(f.lanci, [`bot chats open ${CHATS.pricing} --bot ${BOTS.atlas.id} --focus`])
  assert.equal(host.callsOf('workspace.open').length + host.callsOf('terminal.focus').length, 0)
})

test('when Orca does not open the chat the click falls back to the bot\'s home, as before', async () => {
  const f = finte()
  const { host, worker } = await monta(f)
  await worker.request('regia.aggiorna')
  const b = { percorso: `${HOME}/.orca/bots/atlas`, terminale: null, bot: BOTS.atlas.id, chat: CHATS.pricing }
  f.rifiuta.add('bot chats open')
  assert.deepEqual(await worker.request('regia.apri', b), { aperto: true, come: 'scheda', motivo: "Opened Atlas's workspace, not the chat: No such chat." })
  assert.deepEqual(host.callsOf('workspace.open'), [{ workspaceId: 'folder:demo-home-0' }])
  // Ids that are not ids never reach a command: straight to the fallback.
  f.lanci.length = 0
  // Nor does the id of a bot that `bot list` did not give.
  for (const male of [{ chat: '--all' }, { bot: 'Atlas' }, { bot: '00000000-0000-4000-8000-00000000dead' }]) assert.equal((await worker.request('regia.apri', { ...b, ...male })).come, 'scheda')
  assert.deepEqual(f.lanci, [])
})

test('an answer that does not name the chat is not a success: the bot\'s home opens, and the note says why', async () => {
  const f = finte()
  const { host, worker } = await monta(f)
  await worker.request('regia.aggiorna')
  const lancia = f.dip.lancia
  f.dip.lancia = async (e, a, s) => (a.join(' ').startsWith('bot chats open ') ? JSON.stringify({ ok: true, result: { chatId: '', focused: true } }) : lancia(e, a, s))
  const b = { percorso: `${HOME}/.orca/bots/atlas`, terminale: null, bot: BOTS.atlas.id, chat: CHATS.pricing }
  assert.deepEqual(await worker.request('regia.apri', b), { aperto: true, come: 'scheda', motivo: "Opened Atlas's workspace, not the chat: the answer of Orca does not name this chat." })
  assert.deepEqual(host.callsOf('workspace.open'), [{ workspaceId: 'folder:demo-home-0' }])
})

test('a click that names a malformed server opens nothing: it never becomes a click on this computer', async () => {
  const f = finte()
  const { host, worker } = await monta(f)
  await worker.request('regia.aggiorna')
  const b = { percorso: `${HOME}/.orca/bots/atlas`, terminale: 'term_demo', bot: BOTS.atlas.id, chat: CHATS.pricing }
  f.lanci.length = 0
  for (const server of ['--all', ' hub', 'hub ', 'local', 'a"b', 'a\nb', 'x'.repeat(129), 7, 0, false, true, {}, ['hub']]) assert.deepEqual(await worker.request('regia.apri', { ...b, server }), { aperto: false, motivo: 'Cannot find this tab in Orca.' }, JSON.stringify(server))
  assert.deepEqual(f.lanci, [])
  assert.equal(host.callsOf('workspace.open').length + host.callsOf('terminal.focus').length, 0)
  // No server, or an empty one, is this computer, as always.
  for (const altro of [{}, { server: '' }]) assert.deepEqual(await worker.request('regia.apri', { ...b, ...altro }), { aperto: true, come: 'chat' })
  assert.equal(f.lanci.length, 2)
})

test('"open chat" on a bot in the Office opens the chat it is showing, not always the Home Chat', async () => {
  const f = finte()
  const casa = (f.cli['worktree ps --limit 300'].worktrees as any[]).find((w) => w.bot === 'Atlas' && w.botHome)
  // The Office shows the most urgent chat of a bot: here the one that waits for you.
  casa.agents.find((g: any) => g.orcaSessionId === CHATS.pricing).state = 'waiting'
  const { worker } = await monta(f)
  const q = await worker.request('regia.aggiorna')
  const V = await import('../panel/viste.js')
  const bot = q.bot.find((b: any) => b.id === BOTS.atlas.id), avatar = q.progetti.flatMap((p: any) => p.agenti).find((a: any) => a.bot && a.nome === 'Atlas')
  assert.deepEqual([avatar.stato, avatar.terminale], ['aspetta te', `orca_session_id:${CHATS.pricing}`])
  const bersaglio = V.versoAgente(avatar, bot)
  assert.deepEqual([bersaglio.bot, bersaglio.chat], [BOTS.atlas.id, CHATS.pricing])
  f.lanci.length = 0
  assert.deepEqual(await worker.request('regia.apri', bersaglio), { aperto: true, come: 'chat' })
  assert.deepEqual(f.lanci, [`bot chats open ${CHATS.pricing} --bot ${BOTS.atlas.id} --focus`])
  // The bot itself (its card) still opens the Home Chat.
  assert.equal(V.chatDi(bot).chat, CHATS.atlas)
})

test('a bot in the Office with no chat address opens the bot\'s workspace, as before the chats could be opened: never the Home Chat', async () => {
  const V = await import('../panel/viste.js')
  for (const address of [undefined, 'term_demo_shell']) {
    const f = finte()
    const casa = (f.cli['worktree ps --limit 300'].worktrees as any[]).find((w) => w.bot === 'Atlas' && w.botHome)
    // An agent in a terminal of the bot's home waits for you: it is the one the Office shows.
    casa.agents.push({ ...(address ? { address } : {}), orcaSessionId: 'shell', paneKey: 'tab-1:leaf-1', agentType: 'codex', state: 'waiting', updatedAt: NOW })
    const { host, worker } = await monta(f)
    const q = await worker.request('regia.aggiorna')
    const bot = q.bot.find((b: any) => b.id === BOTS.atlas.id), avatar = q.progetti.flatMap((p: any) => p.agenti).find((a: any) => a.bot && a.nome === 'Atlas')
    assert.deepEqual([avatar.stato, avatar.terminale], ['aspetta te', address ?? null])
    const bersaglio = V.versoAgente(avatar, bot)
    assert.deepEqual(bersaglio, { percorso: '~/.orca/bots/atlas', terminale: null })
    f.lanci.length = 0
    assert.deepEqual(await worker.request('regia.apri', bersaglio), { aperto: true, come: 'scheda' })
    assert.equal(f.lanci.some((c) => c.startsWith('bot chats open')), false)
    assert.deepEqual(host.callsOf('workspace.open'), [{ workspaceId: 'folder:demo-home-0' }])
    // Without a session of the bot, an agent with a terminal of its own opens that one.
    if (address) assert.equal(V.versoAgente(avatar, { ...bot, sessione: null }).terminale, address)
    await worker.deactivate()
    attivo = undefined
  }
})

// ---------- the Chats view: the rows ----------

/** The next timed round: the clock moves on and the last timer fires. Then the replies in the background get to land. */
async function avanti(f: Finte, worker: { request: (...a: any[]) => Promise<any> }, ms = 5000) {
  f.ora.adesso += ms
  f.timer.at(-1)?.fn()
  const q = await worker.request('regia.quadro')
  for (let i = 0; i < 40; i++) await new Promise((r) => setImmediate(r))
  return q
}
/** The Chats view open for a few rounds. */
async function aperta(f: Finte, worker: { request: (...a: any[]) => Promise<any> }) {
  await worker.request('regia.aggiorna')
  for (let i = 0; i < 4; i++) {
    await worker.request('regia.chat')
    await avanti(f, worker)
  }
  return worker.request('regia.chat')
}
const righe = (x: any) => Object.fromEntries([...x.bot, ...x.progetti].flatMap((g: any) => g.aperte.map((r: any) => [r.chiave, r])))

/** One bot with a Home and one more chat; `cambia` edits the raw data. */
const casi = (cambia: { stato?: string; unread?: boolean; min?: number; outcome?: string; operai?: any[]; item?: any[]; altri?: any[] }) => {
  const g = { orcaSessionId: 'home', paneKey: 'structured-agent-session-home:home', agentType: 'claude', state: cambia.stato ?? 'done', updatedAt: NOW - (cambia.min ?? 120) * 60_000, mainAgent: { outcome: cambia.outcome ?? 'success' } }
  const grezza: any = {
    bots: [{ id: BOTS.atlas.id, name: 'Atlas' }],
    perBot: { [BOTS.atlas.id]: { chat: { chats: [{ id: 'home', title: 'x', home: true }] }, item: { items: cambia.item ?? [] } } },
    schede: [{ repo: 'Bots', botHome: true, bot: 'Atlas', path: `${HOME}/.orca/bots/atlas`, agents: [g, ...(cambia.altri ?? [])] }],
    operai: cambia.operai ?? [], automazioni: [], posta: []
  }
  const legami = Object.fromEntries((cambia.operai ?? []).map((w) => [w.dispatchId, { creatore: 'home', incaricato: w.di ?? '', finita: w.finita ?? null }]))
  const r = componiChat(grezza, { adesso: NOW, casa: HOME, legami }).bot[0].aperte.find((x) => x.home)
  return r ? [r.stato, r.perche, r.n] : null
}

test('a chat has one status: the first rule that holds', () => {
  const live = (di = '') => ({ dispatchId: 'd-' + di, state: 'running', liveness: 'live', di })
  const suo = (state: string) => ({ orcaSessionId: 'w', paneKey: 'tab:leaf', state })
  const item = { number: 3, status: 'needs_you' }
  assert.deepEqual(casi({ stato: 'blocked', operai: [live()], item: [item] }), ['aspetta te', 'risposta', 0])
  assert.deepEqual(casi({ stato: 'waiting' }), ['aspetta te', 'risposta', 0])
  assert.deepEqual(casi({ stato: 'working', operai: [live('w')], altri: [suo('blocked')], item: [item] }), ['aspetta te', 'worker', 1])
  // An item waiting on you counts for the chat it names; for the Home when it names none, or one that is not there.
  assert.deepEqual(casi({ stato: 'working', item: [item, { ...item, chat: { id: 'gone' } }, { number: 4, status: 'in_progress' }] }), ['aspetta te', 'item', 2])
  assert.deepEqual(casi({ stato: 'working', outcome: 'failure' }), ['al lavoro', 'risponde', 0])
  assert.deepEqual(casi({ operai: [live()], outcome: 'failure' }), ['al lavoro', 'workerAlLavoro', 1])
  // A live worker whose turn is over waits on who started it: it is neither running nor asking.
  assert.deepEqual(casi({ operai: [live('w')], altri: [suo('done')] }), ['fermo', 'ferma', 0])
  assert.deepEqual(casi({ outcome: 'failure', min: 5 }), ['errore', 'turnoFallito', 0])
  const fallito = (min: number) => ({ dispatchId: 'f', state: 'failed', liveness: 'exited', finita: NOW - min * 60_000 })
  assert.deepEqual(casi({ operai: [fallito(5)] }), ['errore', 'workerFallito', 1])
  assert.deepEqual(casi({ operai: [fallito(5), live()] }), ['al lavoro', 'workerAlLavoro', 1])
  assert.deepEqual(casi({ operai: [fallito(31)] }), ['fermo', 'ferma', 0])
  assert.deepEqual(casi({ min: 29 }), ['finito', 'daPoco', 0])
  assert.deepEqual(casi({ min: FINITA_DA_POCO_MS / 60_000 }), ['fermo', 'ferma', 0])
})

test('who started a worker: only the reply about that very dispatch counts, and Orca\'s database times are UTC', () => {
  assert.equal(oraDelDatabase('2026-06-10 11:20:00'), Date.UTC(2026, 5, 10, 11, 20))
  assert.equal(oraDelDatabase('2026-06-10T11:20:00Z'), Date.UTC(2026, 5, 10, 11, 20))
  assert.equal(oraDelDatabase(null), null)
  assert.equal(oraDelDatabase('soon'), null)
  const d = { id: 'ctx_1', creator_orca_session_id: 'a', assignee_orca_session_id: 'b', completed_at: null, body: 'private' }
  assert.deepEqual(leggiLegame({ dispatch: d }, 'ctx_1'), { creatore: 'a', incaricato: 'b', finita: null })
  assert.equal(leggiLegame({ dispatch: d }, 'ctx_2'), null)
  assert.equal(leggiLegame(null, 'ctx_1'), null)
  assert.throws(() => argomentiLegame('--help'), /invalid task id/)
})

test('the closed chats and who started the workers are read only while the Chats view is open', async () => {
  const f = finte()
  const { worker } = await monta(f)
  const prima = await worker.request('regia.aggiorna')
  await avanti(f, worker)
  const inPiu = () => f.lanci.filter((c) => c.includes('--all') || c.includes('dispatch-show'))
  assert.deepEqual(inPiu(), [])
  // The view opens: one round reads every bot's chats with the closed ones, once each, not at every round.
  await worker.request('regia.chat')
  f.lanci.length = 0
  await avanti(f, worker)
  const bots = Object.values(BOTS).map((b: any) => b.id)
  assert.deepEqual(f.lanci.filter((c) => c.includes('--all')).map((c) => c.split(' ').at(-1)).sort(), [...bots].sort())
  assert.ok(f.lanci.some((c) => c.startsWith('orchestration dispatch-show --task ')))
  assert.equal(f.lanci.some((c) => c.startsWith('bot chats --bot')), false)
  const legami = f.lanci.filter((c) => c.includes('dispatch-show'))
  assert.equal(new Set(legami).size, legami.length)
  f.lanci.length = 0
  await worker.request('regia.chat')
  const q = await avanti(f, worker)
  assert.ok(f.lanci.filter((c) => c.includes('--all')).length < bots.length)
  assert.deepEqual(f.lanci.filter((c) => c.includes('dispatch-show')), [])
  // The closed chats change nothing in the rest of the picture.
  const chatDi = (x: any) => x.bot.map((b: any) => [b.id, b.chatHome?.id])
  assert.deepEqual(chatDi(q), chatDi(prima))
  // The view closes (nobody asks for the rows any more): back to the plain reads.
  await avanti(f, worker, 16_000)
  f.lanci.length = 0
  for (let i = 0; i < 6; i++) await avanti(f, worker)
  assert.deepEqual(inPiu(), [])
  assert.ok(f.lanci.some((c) => c.startsWith('bot chats --bot')))
})

test('the rows: one per open chat, the workers under their projects with the bot that started them, five closed chats', async () => {
  const f = finte()
  const { worker } = await monta(f)
  const x = await aperta(f, worker)
  const r = righe(x)
  assert.equal(r[CHATS.atlas].home, true)
  assert.equal(r[CHATS.pricing].stato, 'aspetta te')
  assert.equal(r[CHATS.pricing].perche, 'item')
  assert.deepEqual([r[CHATS.audit].stato, r[CHATS.audit].perche], ['errore', 'turnoFallito'])
  assert.equal(r[CHATS.newsletter].stato, 'finito')
  assert.deepEqual([r[CHATS.migration].genere, r[CHATS.migration].via], ['agente', 'Pixel'])
  const atlas = x.bot.find((b: any) => b.id === BOTS.atlas.id)
  assert.equal(atlas.aperte.length, 3)
  assert.deepEqual(atlas.chiuse.map((c: any) => [c.titolo, c.perche]), ['Icon set', 'Sprint notes', 'Status page', 'Old onboarding', 'Domain renewal'].map((t) => [t, 'chiusa']))
  // No agent is both a chat of a bot and a row of a project, and Orca's own workspace ids stay out of the panel.
  const chiavi = [...x.bot, ...x.progetti].flatMap((g: any) => g.aperte.map((y: any) => y.chiave))
  assert.equal(new Set(chiavi).size, chiavi.length)
  assert.equal(JSON.stringify(x).includes('folder:demo-home'), false)
  // The number on the tab is the rows that need you.
  const q = await worker.request('regia.quadro')
  assert.equal(q.chatInAttesa, chiavi.filter((c) => r[c].stato === 'aspetta te').length)
  assert.ok(q.chatInAttesa > 0)
  // A click on a closed chat opens it again.
  f.lanci.length = 0
  assert.deepEqual(await worker.request('regia.apri', atlas.chiuse[0].apri), { aperto: true, come: 'chat' })
  assert.deepEqual(f.lanci, [`bot chats open ${atlas.chiuse[0].chiave} --bot ${BOTS.atlas.id} --focus`])
})

test('every chat that is not closed has its row, with or without a tab in Orca; only closed chats are cut to five', () => {
  const chat = (id: string, min: number, altro = {}) => ({ id, title: id, home: false, closed: false, lastActivityAt: NOW - min * 60_000, ...altro })
  const senzaScheda = Array.from({ length: 11 }, (_, i) => chat(`open-${i}`, 100 + i)), chiuse = Array.from({ length: 7 }, (_, i) => chat(`closed-${i}`, i, { closed: true }))
  const g = { orcaSessionId: 'home', paneKey: 'structured-agent-session-home:home', agentType: 'claude', state: 'done', updatedAt: NOW - 200 * 60_000 }
  // An Orca that does not say whether a chat is closed: it is not.
  const muta = { id: 'old-cli', title: 'old-cli', lastActivityAt: NOW - 300 * 60_000 }
  const grezza: any = {
    bots: [{ id: BOTS.atlas.id, name: 'Atlas' }],
    perBot: { [BOTS.atlas.id]: { chat: { chats: [chat('home', 200, { home: true }), ...chiuse, ...senzaScheda, muta] }, item: { items: [] } } },
    schede: [{ repo: 'Bots', botHome: true, bot: 'Atlas', path: `${HOME}/.orca/bots/atlas`, agents: [g] }],
    operai: [], automazioni: [], posta: []
  }
  const [atlas] = componiChat(grezza, { adesso: NOW, casa: HOME, legami: {} }).bot
  assert.deepEqual(atlas.aperte.map((r) => r.chiave), ['home', ...senzaScheda.map((c) => c.id), 'old-cli'])
  assert.ok(atlas.aperte.filter((r) => r.chiave !== 'home').every((r) => r.stato === 'fermo' && r.perche === 'senzaRiquadro'))
  assert.deepEqual(atlas.chiuse.map((r) => [r.chiave, r.perche]), [0, 1, 2, 3, 4].map((i) => [`closed-${i}`, 'chiusa']))
})

test('with slow rounds the open view adds no round of its own; closing it still stops the extra reads', async () => {
  const f = finte(), lancia = f.dip.lancia
  let lento = 0
  // A round takes `lento` ms: the clock moves on during its `worktree ps`.
  f.dip.lancia = async (...a) => {
    if (a[1].includes('ps')) f.ora.adesso += lento
    return lancia(...a)
  }
  const { worker } = await monta(f)
  await worker.request('regia.aggiorna')
  /** The next round, after the pause the worker asked for; then the panel asks what it asks after each round. */
  const giro = async (vista: boolean) => {
    const t = f.timer.at(-1)!
    f.ora.adesso += t.ms
    t.fn()
    await worker.request('regia.quadro')
    for (let i = 0; i < 40; i++) await new Promise((r) => setImmediate(r))
    await worker.request('regia.quadro')
    if (vista) await worker.request('regia.chat')
    return t.ms
  }
  for (lento of [1000, 12_000, 40_000]) {
    // The view is closed long enough, then opens: one round at once, and no other but the timed ones.
    for (let i = 0; i < 6; i++) await giro(false)
    f.lanci.length = 0
    for (let i = 0; i < 6; i++) await giro(false)
    assert.equal(f.lanci.some((c) => c.includes('--all')), false, `closed, ${lento}`)
    await worker.request('regia.chat')
    const pause: number[] = []
    for (let i = 0; i < 6; i++) pause.push(await giro(true))
    assert.deepEqual(pause, [400, 4000, 4000, 4000, 4000, 4000], `open, ${lento}`)
    assert.ok(f.lanci.some((c) => c.includes('--all')))
  }
})

test('a chat Orca shows in a bot\'s home before `bot chats` names it is a new chat of that bot; a terminal there is an agent', async () => {
  const f = finte()
  const casa = (f.cli['worktree ps --limit 300'].worktrees as any[]).find((w) => w.bot === 'Atlas' && w.botHome)
  casa.agents.push({ orcaSessionId: 'just-born', paneKey: 'structured-agent-session-just-born:just-born', agentType: 'claude', state: 'working', updatedAt: NOW }, { orcaSessionId: 'shell', paneKey: 'tab-1:leaf-1', agentType: 'codex', state: 'working', updatedAt: NOW })
  const { worker } = await monta(f)
  const x = await aperta(f, worker)
  const nuova = x.bot.find((b: any) => b.id === BOTS.atlas.id).aperte.find((r: any) => r.chiave === 'just-born')
  assert.deepEqual([nuova.titolo, nuova.home, nuova.stato, nuova.apri.chat], ['', false, 'al lavoro', 'just-born'])
  assert.equal(x.progetti.flatMap((p: any) => p.aperte).find((r: any) => r.chiave === 'shell').genere, 'agente')
})

// ---------- the Chats view: the page ----------

test('the view: a fold for a bot with two or more open chats, filters that add up, closed chats on request, both languages', async () => {
  const f = finte()
  const { worker } = await monta(f)
  const elenco = await aperta(f, worker)
  const q = await worker.request('regia.quadro')
  const V = await import('../panel/viste.js'), { chat, STATI_CHAT } = await import('../panel/chat.js'), { impostaLingua } = await import('../panel/testi.js')
  assert.deepEqual(V.schede(q).slice(0, 3).map((s: any) => s[0]), ['panoramica', 'chat', 'coda'])
  assert.ok(chat(q, NOW, {}).includes('class="scheletro"'))
  const html = chat(q, NOW, { elenco })
  assert.equal(/undefined|NaN|\[object|style=/.test(html), false)
  const quante = (h: string) => (h.match(/data-chat-r=/g) || []).length
  const tutte = [...elenco.bot, ...elenco.progetti].flatMap((g: any) => g.aperte)
  assert.equal(quante(html), tutte.length)
  for (const b of elenco.bot) assert.equal(html.includes(`data-chat-piega="b:${b.id}"`), b.aperte.length > 1, b.nome)
  assert.ok(html.includes('via Pixel'))
  const piegata = chat(q, NOW, { elenco, chatPiegate: [`b:${BOTS.atlas.id}`] })
  assert.equal(quante(piegata), tutte.length - 3)
  assert.ok(piegata.includes('aria-expanded="false"'))
  // Two filters show both states; a folded group opens for what it holds.
  const filtrata = chat(q, NOW, { elenco, chatStati: ['errore', 'aspetta te'], chatPiegate: [`b:${BOTS.atlas.id}`] })
  assert.equal(quante(filtrata), tutte.filter((r: any) => ['errore', 'aspetta te'].includes(r.stato)).length)
  assert.equal((filtrata.match(/data-chat-stato="[^"]+"[^>]*aria-pressed="true"/g) || []).length, 2)
  assert.equal(quante(chat(q, NOW, { elenco, chatChiuse: [`b:${BOTS.atlas.id}`] })), tutte.length + 5)
  assert.equal(STATI_CHAT.length, 5)
  assert.ok(chat(q, NOW, { elenco: { quando: NOW, bot: [], progetti: [] } }).includes('class="niente"'))
  impostaLingua('zh-CN')
  try {
    const zh = chat(q, NOW, { elenco })
    assert.ok(zh.includes('等你处理') && !zh.includes('Needs you') && !/undefined|\[object/.test(zh))
  } finally {
    impostaLingua('en')
  }
  // Whatever a bot writes comes out escaped.
  const cattivo = '"><img src=x onerror=alert(1)>'
  const avvelena = (x: any, k = ''): any => (typeof x === 'string' ? (['stato', 'perche', 'genere'].includes(k) ? x : x + cattivo) : Array.isArray(x) ? x.map((y) => avvelena(y, k)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([n, y]) => [n, avvelena(y, n)])) : x)
  const sporca = chat(q, NOW, { elenco: avvelena(elenco), chatChiuse: elenco.bot.map((b: any) => `b:${b.id}${cattivo}`) })
  assert.equal(sporca.includes('<img src=x'), false)
  assert.ok(sporca.includes('&lt;img src=x'))
})

test('the keys of the view: which ones it takes, where each one goes, and what N opens up to get there', async () => {
  const { tasto, prossima, mostraAttese } = await import('../panel/chat.js')
  const premi = (key: string, altro = {}) => tasto({ key, ...altro })
  assert.deepEqual([premi('n'), premi('N', { shiftKey: true })], [{ vai: 1, attesa: true }, { vai: -1, attesa: true }])
  assert.deepEqual([premi('j'), premi('ArrowDown'), premi('k'), premi('ArrowUp')], [{ vai: 1 }, { vai: 1 }, { vai: -1 }, { vai: -1 }])
  assert.deepEqual([premi('1'), premi('5')], [{ stato: 'aspetta te' }, { stato: 'fermo' }])
  // Shortcuts of Orca and of the system, and the keys the panel already uses, are left alone.
  for (const [k, altro] of [['n', { metaKey: true }], ['n', { ctrlKey: true }], ['j', { altKey: true }], ['ArrowDown', { shiftKey: true }], ['Enter', {}], [' ', {}], ['Escape', {}], ['Tab', {}], ['6', {}], ['0', {}], ['n', { isComposing: true }]] as const) assert.equal(premi(k, altro), null, k)
  const voci = [{ k: 'a', stato: '' }, { k: 'b', stato: 'aspetta te' }, { k: 'c', stato: 'fermo' }, { k: 'd', stato: 'aspetta te' }]
  assert.deepEqual([prossima(voci, '', 1), prossima(voci, '', -1), prossima(voci, 'a', 1), prossima(voci, 'a', -1), prossima(voci, 'd', 1)], ['a', 'd', 'b', 'a', 'd'])
  assert.deepEqual([prossima(voci, '', 1, true), prossima(voci, 'b', 1, true), prossima(voci, 'd', 1, true), prossima(voci, 'b', -1, true), prossima(voci, '', -1, true), prossima(voci, 'c', 1, true)], ['b', 'd', 'b', 'd', 'd', 'd'])
  assert.deepEqual([prossima([], '', 1), prossima([voci[0]], 'a', 1, true)], ['', ''])
  const elenco = { quando: NOW, bot: [{ id: '1', nome: 'A', aperte: [{ stato: 'aspetta te' }], chiuse: [] }, { id: '2', nome: 'B', aperte: [{ stato: 'fermo' }], chiuse: [] }], progetti: [] }
  assert.deepEqual(mostraAttese(elenco, { chatPiegate: ['b:1', 'b:2'], chatStati: ['fermo'] }), { chatPiegate: ['b:2'], chatStati: [] })
  assert.deepEqual(mostraAttese(elenco, { chatPiegate: [], chatStati: ['fermo', 'aspetta te'] }).chatStati, ['fermo', 'aspetta te'])
})

test('J and K from a button inside a row start from that row', async () => {
  const { prossima, voceDi } = await import('../panel/chat.js')
  const voci = [{ k: 'piega:b:1', stato: '' }, { k: 'chat:a', stato: 'fermo' }, { k: 'chat:b', stato: 'fermo' }, { k: 'chat:c', stato: 'fermo' }]
  for (const k of ['chat:b', 'chiudi:b', 'conferma:b']) assert.deepEqual([prossima(voci, voceDi(k), 1), prossima(voci, voceDi(k), -1)], ['chat:c', 'chat:a'], k)
  // "cancel" has no row in its key: it belongs to the one that asks.
  assert.equal(prossima(voci, voceDi('annulla-chiusura', 'b'), 1), 'chat:c')
  assert.deepEqual([voceDi('piega:b:1'), voceDi(''), voceDi('annulla-chiusura')], ['piega:b:1', '', ''])
})

test('an agent on a paired server says so on its row, and so does the group of a bot that lives there', async () => {
  const f = finte()
  const { worker } = await monta(f)
  const elenco = await aperta(f, worker), q = await worker.request('regia.quadro')
  const { chat } = await import('../panel/chat.js')
  const segni = (h: string) => (h.match(/class="su-server"/g) || []).length
  assert.equal(segni(chat(q, NOW, { elenco })), 0)
  const p = elenco.progetti[0], riga = p.aperte[0]
  const misto = { ...elenco, progetti: [{ ...p, aperte: [riga, { ...riga, chiave: 'there', server: 'hub', chiudibile: undefined }] }] }
  const html = chat(q, NOW, { elenco: misto })
  assert.equal(segni(html), 1)
  assert.ok(html.includes('hub'))
  const lontano = { ...q, bot: q.bot.map((b: any) => (b.id === BOTS.nova.id ? { ...b, nome: 'Nova (hub)', server: { via: 'hub', nome: 'hub' } } : b)) }
  const gruppo = chat(lontano, NOW, { elenco })
  assert.equal(segni(gruppo), 1)
  // The group has the server's name in writing, after the bot's own.
  assert.match(gruppo, /<b class="con-srv"><span class="taglia">Nova<\/span><span class="srv">.*?aria-hidden="true"[^>]*>hub<\/span>/)
})

// ---------- the optional fields: model and tokens ----------

const ultimoModello = (testo: string) => dalFondo(testo).modello
const leggiModello = async (...x: Parameters<typeof leggiTrascrizione>) => (await leggiTrascrizione(...x))?.modello ?? ''
const risposta = (model: string, altro = {}) => JSON.stringify({ type: 'assistant', message: { role: 'assistant', model, content: [] }, ...altro })
/** What the file layer says of a file with this text: its state, and its last bytes. One file per path, changed when `modificato` is. */
const statoDi = (testo: string, modificato: number) => ({ file: true, byte: Buffer.byteLength(testo), modificato, nodo: '1', impronta: `${modificato}:${Buffer.byteLength(testo)}` })
const fondoDi = (testo: string, modificato: number, massimo: number) => ({ fondo: new Uint8Array(Buffer.from(testo).subarray(-massimo)), byte: Buffer.byteLength(testo), impronta: statoDi(testo, modificato).impronta })
/** The transcripts of Claude Code on this machine, by session id; `letti`: which ones were opened. */
function trascrizioni(f: Finte, file: Record<string, { testo: string; modificato: number }>) {
  const letti: string[] = [], radice = `${HOME}/.claude/projects`, elenca = f.dip.elenca
  const di = (p: string) => (p.startsWith(`${radice}/demo-b/`) ? file[p.slice(radice.length + 8).replace('.jsonl', '')] : undefined)
  f.dip.elenca = async (c) => (c === radice ? ['demo-a', 'demo-b'] : elenca(c))
  f.dip.stato = async (p) => {
    const t = di(p)
    if (!t) throw new Error('ENOENT')
    return statoDi(t.testo, t.modificato)
  }
  f.dip.leggiFondo = async (p, massimo) => {
    letti.push(p)
    return fondoDi(di(p)!.testo, di(p)!.modificato, massimo)
  }
  return letti
}

test('the model of a transcript is the one of the last reply of the chat itself', () => {
  const testo = ['"model":"claude-cut-line"}', risposta('claude-sonnet-5-5'), risposta('claude-opus-5-5'), risposta('claude-haiku-5-5', { isSidechain: true }), risposta('<synthetic>'), JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: '{"model":"gpt-9"}' }] }, toolUseResult: { model: 'gpt-9' } })].join('\n')
  assert.equal(ultimoModello(testo), 'claude-opus-5-5')
  assert.equal(ultimoModello(risposta('"><img src=x>')), '')
  assert.equal(ultimoModello(''), '')
})

test('a session belongs to a chat by workspace and title: the running one first, then the newest', () => {
  const riga = (sessionId: string, altro = {}) => ({ sessionId, agent: 'claude', title: 'Plan', workspaceId: 'w', updatedAt: 1, totalTokens: 5, running: false, ...altro })
  const x = normaSessioni({ sessions: [riga('a', { updatedAt: 9 }), riga('b', { running: true }), riga('c', { workspaceId: null }), riga('d', { title: ' ' }), null, riga('e', { workspaceId: 'z', totalTokens: 'many' })] })
  assert.deepEqual(x.map((s) => s.id), ['a', 'b', 'e'])
  assert.equal(x[2].token, 0)
  assert.equal(sessioneDi(x, ['w'], ['Plan'])?.id, 'b')
  assert.equal(sessioneDi(x.filter((s) => !s.gira), ['w'], [null, 'Plan'])?.id, 'a')
  assert.equal(sessioneDi(x, ['w'], ['Other', undefined, '']), null)
  assert.deepEqual(normaSessioni(null), [])
})

test('a transcript is read again only when it changed; a missing one is looked for again after a minute', async () => {
  const f = finte(), id = 'd3500000-0000-4000-8000-000000000001', file: Record<string, any> = {}, mem: MemoriaTrascrizioni = memoriaTrascrizioni()
  const letti = trascrizioni(f, file)
  assert.equal(await leggiModello(f.dip, mem, '../../secret'), '')
  assert.equal(mem.sessioni.size, 0)
  assert.equal(await leggiModello(f.dip, mem, id), '')
  file[id] = { testo: risposta('claude-opus-5-5'), modificato: 1 }
  assert.equal(await leggiModello(f.dip, mem, id), '')
  f.ora.adesso += 60_000
  assert.equal(await leggiModello(f.dip, mem, id), 'claude-opus-5-5')
  await leggiModello(f.dip, mem, id)
  assert.equal(letti.length, 1)
  // The whole file is read: what it does not say is not known, whatever was there before.
  file[id] = { testo: '{"type":"user"}', modificato: 2 }
  assert.equal(await leggiModello(f.dip, mem, id), '')
  assert.equal(letti.length, 2)
})

test('model and tokens are off until turned on in the prefs: then the history and the transcripts are read, only for the view', async () => {
  const f = finte(), S = (n: number) => `d3500000-0000-4000-8000-${String(n).padStart(12, '0')}`
  const letti = trascrizioni(f, { [S(1)]: { testo: risposta('claude-opus-5-5'), modificato: 1 }, [S(2)]: { testo: risposta('claude-sonnet-5-5'), modificato: 1 }, [S(5)]: { testo: risposta('claude-never'), modificato: 1 } })
  const { host, worker } = await monta(f, {}, { 'agent.listSessions': demoSessioni(NOW) })
  const spente = righe(await aperta(f, worker))
  assert.equal(host.callsOf('agent.listSessions').length + letti.length, 0)
  assert.equal(Object.values(spente).some((r: any) => 'modello' in r || 'token' in r), false)

  // Tokens alone: the history, and no transcript.
  await host.bridge.call('storage.set', { key: CHIAVE_CAMPI, value: { token: true } })
  const soloToken = righe(await worker.request('regia.chat'))
  assert.equal(soloToken[CHATS.atlas].token, 3_412_000)
  assert.equal(soloToken[CHATS.pricing].token, 412_300)
  assert.equal(soloToken[CHATS.web1].token, 187_000)
  assert.equal('token' in soloToken[CHATS.newsletter], false)
  assert.equal('modello' in soloToken[CHATS.atlas], false)
  assert.equal(letti.length, 0)

  await host.bridge.call('storage.set', { key: CHIAVE_CAMPI, value: { modello: true, token: true } })
  const tutti = await worker.request('regia.chat'), r = righe(tutti)
  assert.deepEqual([r[CHATS.atlas].modello, r[CHATS.pricing].modello], ['claude-opus-5-5', 'claude-sonnet-5-5'])
  // A Codex session has no Claude transcript to look for.
  assert.equal(letti.some((p) => p.includes(S(5))), false)
  assert.equal(host.callsOf('agent.listSessions').length, 1)
  const V = await import('../panel/chat.js'), q = await worker.request('regia.quadro')
  const html = V.chat(q, NOW, { elenco: tutti })
  assert.ok(html.includes('Claude · Opus 5.5') && html.includes('3.4M tokens') && html.includes('412k tokens'))
  assert.equal(/undefined|NaN/.test(html), false)
  // The number on the tab is counted without them, and other views read none of this.
  f.ora.adesso += 60_000
  await avanti(f, worker)
  assert.equal(host.callsOf('agent.listSessions').length, 1)
})

test('without the history the rows are still there, and a worker still shows the model Orca started it with', async () => {
  const f = finte()
  for (const w of f.cli['orchestration worker-list'].workers) if (w.dispatchId === 'ctx_demo_9') w.agent = 'claude/claude-opus-5-5'
  const { worker } = await monta(f, { [CHIAVE_CAMPI]: { modello: true, token: true } }, { 'agent.listSessions': () => { throw new Error('permission_denied') } })
  const r = righe(await aperta(f, worker))
  assert.equal(r[CHATS.rate].modello, 'claude-opus-5-5')
  assert.equal(Object.values(r).some((x: any) => 'token' in x), false)
})

test('the prefs section: all three boxes start empty, a tick is saved before the rows are asked for again', async () => {
  const { sezioneChat, tokenCorti } = await import('../panel/chat.js')
  const passi: any[] = []
  const { sezione } = await sezioneChat({ storage: { get: async () => null, set: async (k: string, v: any) => void passi.push([k, v]) }, cambiate: () => passi.push('righe') })
  assert.equal((sezione.disegna().match(/type="checkbox"/g) || []).length, 3)
  assert.equal(sezione.disegna().includes(' checked'), false)
  assert.equal(sezione.cambia({ dataset: { pref: 'vedi' }, checked: true }), false)
  assert.equal(sezione.cambia({ dataset: { pref: 'chat-token' }, checked: true }), true)
  await new Promise((r) => setTimeout(r, 0))
  // At the click, so that a field turned off goes at once, and again when it is saved.
  assert.deepEqual(passi, ['righe', [CHIAVE_CAMPI, { modello: false, token: true, anteprima: false }], 'righe'])
  assert.ok(/ checked data-pref="chat-token"/.test(sezione.disegna()))
  const rotta = await sezioneChat({ storage: { get: () => { throw new Error('no') } }, cambiate: () => {} })
  assert.ok(rotta.sezione.disegna().includes('chat-modello'))
  assert.deepEqual([950, 1000, 12_345, 999_499, 999_500, 1_000_000, 3_412_000, 99_940_000, 99_960_000].map(tokenCorti), ['950', '1k', '12k', '999k', '1M', '1M', '3.4M', '99.9M', '100M'])
})

test('a transcript behind a link is never opened: neither its folder nor the file, not even when it becomes one later', async () => {
  const f = finte(), id = 'd3500000-0000-4000-8000-000000000001', radice = `${HOME}/.claude/projects`, file: Record<string, any> = { [id]: { testo: risposta('claude-opus-5-5'), modificato: 1 } }
  const letti = trascrizioni(f, file), stato = f.dip.stato
  // The project folder is a link to somewhere else.
  f.dip.vero = async (p) => p.replace(`${radice}/demo-b`, '/elsewhere')
  assert.equal(await leggiModello(f.dip, memoriaTrascrizioni(), id), '')
  assert.deepEqual(letti, [])
  // `~/.claude/projects` itself may be one: people keep it elsewhere.
  f.dip.vero = async (p) => p.replace(radice, '/moved/projects')
  const mem: MemoriaTrascrizioni = memoriaTrascrizioni()
  assert.equal(await leggiModello(f.dip, mem, id), 'claude-opus-5-5')
  assert.equal(letti.length, 1)
  // The file is replaced by a link after the first read.
  file[id] = { testo: risposta('claude-haiku-5-5'), modificato: 2 }
  f.dip.stato = async (p) => ({ ...(await stato(p)), file: false })
  assert.equal(await leggiModello(f.dip, mem, id), '')
  assert.equal(letti.length, 1)
})

test('two first reads of one transcript at the same time get the same answer', async () => {
  const f = finte(), id = S(1), mem = memoriaTrascrizioni()
  const letti = trascrizioni(f, { [id]: { testo: [risposta('claude-opus-5-5'), diChi(id, 1)].join('\n'), modificato: 1 } })
  // The Chats view asks while a refresh is still searching; one of the two wants the owner as well.
  const [a, b, c] = await Promise.all([leggiTrascrizione(f.dip, mem, id), leggiTrascrizione(f.dip, mem, id, true), leggiTrascrizione(f.dip, mem, id, true)])
  assert.deepEqual([a, b, c].map((x) => x?.modello), Array(3).fill('claude-opus-5-5'))
  assert.equal(b?.titolare?.org, ORG(1))
  // The second read is for the owner, which the first did not ask for; the third finds it there.
  assert.equal(letti.length, 2)
  assert.equal(mem.inCorso.size, 0)
})

// The two below use the real file layer, on a temporary folder. Windows has neither named pipes in folders nor these two flags.
const WINDOWS = process.platform === 'win32'
const conCartella = async (fai: (cartella: string) => Promise<void>) => {
  const cartella = mkdtempSync(join(tmpdir(), 'regia-'))
  try {
    await fai(cartella)
  } finally {
    rmSync(cartella, { recursive: true, force: true })
  }
}

test('a file that has become a link by the time it is opened is not read', () =>
  conCartella(async (cartella) => {
    if (WINDOWS) return
    const dip = dipendenzeVere(), vero = join(cartella, 'real.jsonl'), link = join(cartella, 'link.jsonl')
    writeFileSync(vero, 'the tail')
    symlinkSync(vero, link)
    const letto = await dip.leggiFondo(vero, 4, '')
    assert.deepEqual([Buffer.from(letto.fondo).toString(), letto.byte], ['tail', 8])
    // Read or looked at, it is the same version of the file.
    assert.equal(letto.impronta, (await dip.stato(vero)).impronta)
    // The state file may be a link, and is read whole.
    assert.equal(await dip.leggiFile(link), 'the tail')
    await assert.rejects(dip.leggiFondo(link, 4, ''), (e: any) => e.code === 'ELOOP')
  }))

test('a named pipe in place of a file is refused at once: the open does not wait for a writer', () =>
  conCartella(async (cartella) => {
    if (WINDOWS) return
    const dip = dipendenzeVere(), pipe = join(cartella, 'pipe.jsonl')
    execFileSync('mkfifo', [pipe])
    for (const leggi of [dip.leggiFondo, dip.leggiByte, dip.leggiFile]) {
      const esito = leggi(pipe, 100, '').then(() => 'read', (e: Error) => e.message)
      const primo = await Promise.race([esito, new Promise((ok) => setTimeout(ok, 1500, 'still waiting'))])
      // An open that waits holds a thread until somebody writes: let it go, or the test run never ends.
      if (primo === 'still waiting') {
        closeSync(openSync(pipe, constants.O_RDWR | constants.O_NONBLOCK))
        await esito
      }
      assert.match(String(primo), /not a regular file/)
    }
  }))

// ---------- the context in use, from the same transcripts ----------

/** A reply with its usage: `token` is what was in the context, split as Claude Code writes it. */
const conUso = (model: string, token: number, altro: any = {}) => JSON.stringify({ type: 'assistant', isSidechain: false, message: { role: 'assistant', model, content: [], usage: { input_tokens: 10, cache_creation_input_tokens: 90, cache_read_input_tokens: token - 100, output_tokens: 7777 } }, ...altro })
const COMPATTATA = JSON.stringify({ type: 'system', subtype: 'compact_boundary', compactMetadata: { preTokens: 900_000, postTokens: 1234 } })
const S = (n: number) => `d3500000-0000-4000-8000-${String(n).padStart(12, '0')}`

test('the context in use is the input of the last reply of the chat itself, cache included and output left out', () => {
  assert.deepEqual(dalFondo([conUso('claude-opus-5-5', 100_000), conUso('claude-opus-5-5', 250_000)].join('\n')).uso, { token: 250_000, modello: 'claude-opus-5-5' })
  // After it: a sub-agent, a made-up reply, an error, a cut line, lines that are not what they look like.
  const dopo = [conUso('claude-haiku-5-5', 5_000, { isSidechain: true }), conUso('<synthetic>', 200), conUso('claude-opus-5-5', 300, { isApiErrorMessage: true }), '{"type":"assistant","message":{"model":"claude-', '"model"', 'null "model"', '["model"]']
  assert.deepEqual(dalFondo([conUso('claude-opus-5-5', 250_000), ...dopo].join('\n')), { modello: 'claude-opus-5-5', uso: { token: 250_000, modello: 'claude-opus-5-5' } })
  // Numbers that are not numbers give none, not a zero.
  for (const usage of [undefined, null, {}, { input_tokens: '12' }, { input_tokens: -5 }, { input_tokens: 0 }, { input_tokens: 1, cache_read_input_tokens: 1.5 }]) {
    assert.equal(dalFondo(JSON.stringify({ type: 'assistant', message: { model: 'claude-opus-5-5', usage } })).uso, 'nessuna', JSON.stringify(usage))
  }
})

test('after a compaction the number of before is not shown: none until the next reply', () => {
  const riassunto = JSON.stringify({ type: 'user', isCompactSummary: true, message: { role: 'user', content: 'x' } })
  assert.deepEqual(dalFondo([conUso('claude-opus-5-5', 380_000), COMPATTATA, riassunto].join('\n')), { modello: 'claude-opus-5-5', uso: 'compattata' })
  assert.equal(dalFondo([conUso('claude-opus-5-5', 380_000), riassunto].join('\n')).uso, 'compattata')
  assert.deepEqual(dalFondo([conUso('claude-opus-5-5', 380_000), COMPATTATA, conUso('claude-opus-5-5', 30_000)].join('\n')).uso, { token: 30_000, modello: 'claude-opus-5-5' })
  // The compaction of a sub-agent is not one of the chat.
  assert.deepEqual(dalFondo([conUso('claude-opus-5-5', 30_000), JSON.stringify({ type: 'system', subtype: 'compact_boundary', isSidechain: true })].join('\n')).uso, { token: 30_000, modello: 'claude-opus-5-5' })
})

test('the window is the documented one of that exact model, or it is unknown', () => {
  for (const m of ['claude-opus-5-5', 'claude-opus-4-7', 'claude-sonnet-5', 'claude-fable-5-2', 'claude-haiku-5-5', 'claude-opus-4-6[1m]', 'claude-sonnet-4-6[1m]']) assert.equal(finestraDi(m, 1000), 1_000_000, m)
  for (const m of ['claude-haiku-4-5-20251001', 'claude-opus-4-5', 'claude-sonnet-4-20250514']) assert.equal(finestraDi(m, 1000), 200_000, m)
  // Both sizes exist for these, or nobody has said.
  for (const m of ['claude-opus-4-6', 'claude-sonnet-4-6', 'claude-opus-9', 'claude-opus-5-55', 'gpt-5', 'constructor', 'claude-constructor-1', '']) assert.equal(finestraDi(m, 1000), null, m)
  // More tokens than the window holds: that is not its window.
  assert.equal(finestraDi('claude-opus-4-5', 200_001), null)
})

/** `n` bytes of messages without a reply, whole lines, each with its id. */
const messaggi = (n: number, primo: number) => {
  const riga = (i: number, testo: string) => JSON.stringify({ type: 'user', message: { content: testo }, uuid: S(primo + i) }) + '\n'
  const vuota = riga(0, '').length, quante = Math.max(1, Math.floor(n / 4096)), lunga = Math.floor(n / quante)
  return Array.from({ length: quante }, (_, i) => riga(i, 'x'.repeat((i ? lunga : n - lunga * (quante - 1)) - vuota))).join('')
}

test('a last reply beyond the tail has no number, model or owner until the transcript says them again', async () => {
  const f = finte(), id = S(1), mem = memoriaTrascrizioni(), file = { [id]: { testo: messaggi(2 * FONDO_BYTE, 1000) + [diChi(id, 1), conUso('claude-opus-5-5', 50_000), ''].join('\n'), modificato: 1 } }
  const letti = trascrizioni(f, file)
  const letta = async () => {
    const t = await leggiTrascrizione(f.dip, mem, id, true)
    return [t?.modello, t?.uso, t?.titolare?.org ?? null]
  }
  const aggiungi = (t: string) => void ((file[id].testo += t), file[id].modificato++)
  const pieno = ['claude-opus-5-5', { token: 50_000, modello: 'claude-opus-5-5' }, ORG(1)]
  assert.deepEqual(await letta(), pieno)
  aggiungi(messaggi(FONDO_BYTE / 2, 2000))
  assert.deepEqual(await letta(), pieno)
  // Above the tail now. One read each, and none while nothing changes.
  aggiungi(messaggi(FONDO_BYTE / 2, 3000))
  assert.deepEqual(await letta(), ['', 'lontana', null])
  assert.deepEqual(await letta(), ['', 'lontana', null])
  assert.equal(letti.length, 3)
  aggiungi([diChi(id, 2), conUso('claude-opus-5-5', 60_000), ''].join('\n'))
  assert.deepEqual(await letta(), ['claude-opus-5-5', { token: 60_000, modello: 'claude-opus-5-5' }, ORG(2)])
  // Rewritten shorter: the whole file is read, and there is no reply in it.
  file[id] = { testo: '{"type":"user"}', modificato: 99 }
  assert.deepEqual(await letta(), ['', 'nessuna', null])
})

test('a big transcript that is rewritten keeps nothing of the old one, however alike', () =>
  conCartella(async (casa) => {
    const id = S(1), cartella = join(casa, '.claude', 'projects', 'demo-b'), percorso = join(cartella, `${id}.jsonl`), vere = dipendenzeVere()
    mkdirSync(cartella, { recursive: true })
    let letture = 0
    // The real file layer, on a home of its own.
    const dip: Dipendenze = { ...finte().dip, casa, posto: { sistema: 'darwin', ambiente: {} } as any, elenca: vere.elenca, vero: vere.vero, stato: vere.stato, leggiFondo: (p, massimo, nodo) => (letture++, assert.equal(massimo, FONDO_BYTE), assert.match(nodo, /^\d+:[1-9]\d*$/), vere.leggiFondo(p, massimo, nodo)) }
    const detto = [diChi(id, 1), conUso('claude-opus-5-5', 50_000), ''].join('\n'), inizio = messaggi(FONDO_BYTE, 1000), seguito = messaggi(FONDO_BYTE / 2, 2000)
    const ultima = JSON.stringify({ type: 'user', message: { content: 'the last one' }, uuid: S(9) }) + '\n'
    const vuoto = ['', 'lontana', null], pieno = ['claude-opus-5-5', { token: 50_000, modello: 'claude-opus-5-5' }, ORG(1)]
    const prova = async (cambia: () => void, atteso: unknown[], altreLetture: number, nome: string) => {
      writeFileSync(percorso, inizio + detto + seguito + ultima)
      // A whole second: `utimes` can put it back exactly.
      utimesSync(percorso, 1_700_000_000, 1_700_000_000)
      const mem = memoriaTrascrizioni(), letta = async () => {
        const t = await leggiTrascrizione(dip, mem, id, true)
        return [t?.modello, t?.uso, t?.titolare?.org ?? null]
      }
      assert.deepEqual(await letta(), pieno, nome)
      const prima = letture
      cambia()
      assert.deepEqual(await letta(), atteso, nome)
      assert.deepEqual(await letta(), atteso, nome)
      assert.equal(letture - prima, altreLetture, nome)
    }
    const senza = messaggi(detto.length, 5000)
    await prova(() => {}, pieno, 0, 'nothing changed')
    await prova(() => appendFileSync(percorso, messaggi(1000, 3000)), pieno, 1, 'an append that leaves them in the tail')
    await prova(() => appendFileSync(percorso, messaggi(FONDO_BYTE / 2, 3000)), vuoto, 1, 'an append that pushes them out of the tail')
    // The records gone, padding of the same length in their place: the 128 kB before the old end are the same bytes at the same offset.
    const riscritto = (dopo: string) => () => {
      const nodo = statSync(percorso).ino, coda = readFileSync(percorso).subarray(-FONDO_BYTE / 2)
      writeFileSync(percorso, inizio + senza + seguito + ultima + dopo)
      const ora = readFileSync(percorso), fine = ora.length - dopo.length
      assert.equal(statSync(percorso).ino, nodo)
      assert.ok(ora.subarray(fine - FONDO_BYTE / 2, fine).equals(coda))
    }
    await prova(riscritto(messaggi(300, 7000)), vuoto, 1, 'rewritten in place, same end, a little longer')
    await prova(riscritto(messaggi(FONDO_BYTE / 2, 7000)), vuoto, 1, 'rewritten in place, same end, where the records were is out of the tail')
    await prova(riscritto(''), vuoto, 1, 'rewritten in place, same end, same size')
    // The last message is still there, the file is a little bigger, and nobody says who or what any more.
    await prova(() => writeFileSync(percorso, inizio + messaggi(detto.length + 300, 5000) + seguito + ultima), vuoto, 1, 'rewritten in place')
    // The same size and the same time as before.
    await prova(() => {
      const prima = statSync(percorso, { bigint: true })
      writeFileSync(percorso, inizio + senza + messaggi(FONDO_BYTE / 2, 6000) + ultima)
      utimesSync(percorso, 1_700_000_000, 1_700_000_000)
      const dopo = statSync(percorso, { bigint: true })
      assert.deepEqual([dopo.size, dopo.mtimeNs, dopo.ino], [prima.size, prima.mtimeNs, prima.ino])
    }, vuoto, 1, 'same size and time')
    // Another file under the same name, whose end is the old one byte by byte, with something after it.
    await prova(() => {
      writeFileSync(percorso + '.new', inizio + senza + seguito + ultima + messaggi(300, 7000))
      renameSync(percorso + '.new', percorso)
    }, vuoto, 1, 'another file in its place')
  }))

test('a transcript that looks unchanged is read again after a minute: a clock too coarse can hide a rewrite', async () => {
  const f = finte(), id = S(1), mem = memoriaTrascrizioni(), file: Record<string, any> = {}, letti = trascrizioni(f, file)
  const testo = (org: number, token: number) => [diChi(id, org), conUso('claude-opus-5-5', token)].join('\n')
  const letta = async () => {
    const t = await leggiTrascrizione(f.dip, mem, id, true)
    return [(t?.uso as any)?.token, t?.titolare?.org]
  }
  file[id] = { testo: testo(1, 50_000), modificato: 1 }
  assert.deepEqual(await letta(), [50_000, ORG(1)])
  // Same size, same times: nothing in its state tells.
  file[id] = { testo: testo(2, 70_000), modificato: 1 }
  f.ora.adesso += 59_999
  assert.deepEqual([await letta(), letti.length], [[50_000, ORG(1)], 1])
  f.ora.adesso += 1
  assert.deepEqual([await letta(), letti.length], [[70_000, ORG(2)], 2])
})

const testoDi = (b: Uint8Array) => new TextDecoder().decode(b)
/** An open file made of `testo`, as the real one would answer; `altro` changes how. */
const aperto = (testo: () => string, altro: Partial<Record<'ino' | 'ctimeNs', bigint>> = {}, legge?: (quanti: number) => number): FileAperto => ({
  stat: async () => ({ dev: 1n, ino: 7n, size: BigInt(testo().length), mtimeNs: 1n, ctimeNs: 1n, ...altro, isFile: () => true }),
  read: async (buffer, dove, quanti, da) => {
    const pezzo = new TextEncoder().encode(testo()).subarray(da, da + (legge ? legge(quanti) : quanti))
    buffer.set(pezzo, dove)
    return { bytesRead: pezzo.length }
  }
})

test('where the file system gives no file number, two files are never taken for the same one', async () => {
  const id = S(1), detto = [diChi(id, 1), conUso('claude-opus-5-5', 50_000), ''].join('\n'), inizio = messaggi(FONDO_BYTE, 1000), fine = messaggi(FONDO_BYTE / 2 + 500, 2000)
  let testo = inizio + detto + fine
  const f = finte(), mem = memoriaTrascrizioni(), nodi: string[] = [], file = aperto(() => testo, { ino: 0n })
  trascrizioni(f, { [id]: { testo, modificato: 1 } })
  const stato = f.dip.stato
  f.dip.stato = async (p) => ({ ...(await stato(p)), nodo: '', impronta: String(testo.length) })
  f.dip.leggiFondo = (_p, massimo, nodo) => (nodi.push(nodo), fondoDelFile(file, massimo, nodo))
  const letta = async () => {
    const t = await leggiTrascrizione(f.dip, mem, id, true)
    return [t?.modello, t?.uso, t?.titolare?.org ?? null]
  }
  assert.deepEqual(await letta(), ['claude-opus-5-5', { token: 50_000, modello: 'claude-opus-5-5' }, ORG(1)])
  // Another file with the same end, and something after it.
  testo = inizio + messaggi(detto.length, 5000) + fine + messaggi(300, 7000)
  assert.deepEqual(await letta(), ['', 'lontana', null])
  assert.deepEqual(nodi, ['', ''])
  // Zero is not a number that a check can match.
  await assert.rejects(fondoDelFile(file, 4, '1:0'), /not the file that was checked/)
})

test('the end of a file is read whole, however few bytes each read gives', () =>
  conCartella(async (cartella) => {
    const percorso = join(cartella, 'a.jsonl')
    writeFileSync(percorso, '0123456789')
    const vero = await open(percorso, 'r')
    try {
      let letture = 0
      const corto: FileAperto = { stat: (o) => vero.stat(o), read: (b, dove, quanti, da) => (letture++, vero.read(b, dove, Math.min(quanti, 3), da)) }
      const letto = await fondoDelFile(corto, 8, '')
      assert.deepEqual([testoDi(letto.fondo), letto.byte, letture], ['23456789', 10, 3])
      assert.equal(letto.impronta, (await dipendenzeVere().stato(percorso)).impronta)
    } finally {
      await vero.close()
    }
  }))

test('a file cut or rewritten while it is read is read again from the start, and refused if it keeps changing', () =>
  conCartella(async (cartella) => {
    const percorso = join(cartella, 'a.jsonl')
    // `cambia` runs after the first piece of each attempt; the second piece comes from the file as it is by then.
    const prova = async (cambia: (volta: number) => void) => {
      writeFileSync(percorso, 'old-old-old-old-')
      const vero = await open(percorso, 'r')
      let volte = 0
      const f: FileAperto = {
        stat: (o) => vero.stat(o),
        read: async (b, dove, quanti, da) => {
          const r = await vero.read(b, dove, Math.min(quanti, 4), da)
          if (dove === 0) cambia(++volte)
          return r
        }
      }
      try {
        const letto = await fondoDelFile(f, 8, '').then((x) => [testoDi(x.fondo), x.byte], (e: Error) => e.message)
        return [letto, volte]
      } finally {
        await vero.close()
      }
    }
    assert.deepEqual(await prova(() => {}), [['old-old-', 16], 1])
    // Cut: the read ends too soon. Then cut to less than one tail.
    assert.deepEqual(await prova((n) => n === 1 && writeFileSync(percorso, 'new+new+new+')), [['new+new+', 12], 2])
    assert.deepEqual(await prova((n) => n === 1 && writeFileSync(percorso, 'new')), [['new', 3], 2])
    // Longer: every byte asked for is there, half of them old and half new.
    assert.deepEqual(await prova((n) => n === 1 && writeFileSync(percorso, 'new+'.repeat(5))), [['new+new+', 20], 2])
    assert.deepEqual(await prova((n) => writeFileSync(percorso, 'new+'.repeat(5 + n))), ['the file keeps changing', 3])
  }))

test('a file cut between its state and the read gives an error, not a part of it', async () => {
  let volte = 0
  // Two attempts find it shorter than it said; at the third it is what it says.
  const f = aperto(() => 'abcdefgh', {}, (quanti) => (++volte <= 2 ? 0 : quanti))
  assert.equal(testoDi((await fondoDelFile(f, 4, '1:7')).fondo), 'efgh')
  assert.equal(volte, 3)
  await assert.rejects(fondoDelFile(aperto(() => 'abcdefgh', {}, () => 0), 4, '1:7'), /keeps changing/)
})

test('a project folder that becomes a link after the check does not lead the read to another file', () =>
  conCartella(async (casa) => {
    if (WINDOWS) return
    const id = S(1), progetti = join(casa, '.claude', 'projects'), altrove = join(casa, 'elsewhere'), vere = dipendenzeVere()
    for (const [c, org] of [[join(progetti, 'demo-b'), 1], [altrove, 2]] as const) {
      mkdirSync(c, { recursive: true })
      writeFileSync(join(c, `${id}.jsonl`), diChi(id, org) + '\n')
    }
    let scambia = false
    const errori: string[] = []
    const dip: Dipendenze = {
      ...finte().dip, casa, posto: { sistema: 'darwin', ambiente: {} } as any, elenca: vere.elenca, vero: vere.vero, stato: vere.stato,
      leggiFondo: (p, massimo, nodo) => {
        if (scambia) {
          renameSync(join(progetti, 'demo-b'), join(progetti, 'demo-old'))
          symlinkSync(altrove, join(progetti, 'demo-b'))
        }
        return vere.leggiFondo(p, massimo, nodo).catch((e: Error) => (errori.push(e.message), Promise.reject(e)))
      }
    }
    assert.equal((await leggiTrascrizione(dip, memoriaTrascrizioni(), id, true))?.titolare?.org, ORG(1))
    scambia = true
    assert.equal(await leggiTrascrizione(dip, memoriaTrascrizioni(), id, true), null)
    assert.deepEqual(errori, ['not the file that was checked'])
  }))

test('transcripts are looked for in the known folders only: ~/.claude, Orca\'s account profiles and the folders Orca has seen in use', async () => {
  const f = finte(), orca = `${HOME}/Library/Application Support/orca`, id = S(1)
  f.dip.posto = { sistema: 'darwin', ambiente: {} } as any
  const file: Record<string, { uso: number; modificato: number }> = {}, elencate: string[] = [], elenco = `${orca}/claude-observed-config-dirs.json`
  let viste: any = [`${HOME}/altro-profilo`, `${HOME}/altro-profilo/`, '/etc', `${HOME}/../etc`, `${HOME}finto`, 'relativo', 7]
  let unFile = true
  f.dip.elenca = async (c) => {
    elencate.push(c)
    if (c === `${orca}/claude-profiles`) return ['uno', '..', 'a/b']
    if (c.endsWith('/projects')) return ['demo-b']
    throw new Error('ENOENT')
  }
  f.dip.stato = async (p) => {
    if (p === elenco) return { file: unFile, byte: 100, modificato: 1, nodo: '', impronta: '1' }
    if (!file[p]) throw new Error('ENOENT')
    return statoDi(conUso('claude-opus-5-5', file[p].uso), file[p].modificato)
  }
  f.dip.leggiByte = async (p, massimo) => (assert.equal(p, elenco), assert.ok(massimo <= 64 * 1024), new TextEncoder().encode(typeof viste === 'string' ? viste : JSON.stringify(viste)))
  f.dip.leggiFondo = async (p, massimo) => fondoDi(conUso('claude-opus-5-5', file[p].uso), file[p].modificato, massimo)
  const uso = async (mem = memoriaTrascrizioni()) => ((await leggiTrascrizione(f.dip, mem, id))?.uso as any)?.token
  const inR = (r: string) => `${r}/projects/demo-b/${id}.jsonl`
  file[inR(`${HOME}/altro-profilo`)] = { uso: 7000, modificato: 5 }
  assert.equal(await uso(), 7000)
  assert.deepEqual(elencate.filter((c) => c.endsWith('/projects')), [`${HOME}/.claude/projects`, `${orca}/claude-profiles/uno/home/projects`, `${HOME}/altro-profilo/projects`])
  // The same session in two places: the one written last.
  file[inR(`${orca}/claude-profiles/uno/home`)] = { uso: 8000, modificato: 9 }
  assert.equal(await uso(), 8000)
  // A profile that is a link to ~/.claude is that folder, and is not gone through twice.
  elencate.length = 0
  f.dip.vero = async (p) => p.replace(`${orca}/claude-profiles/uno/home/projects`, `${HOME}/.claude/projects`)
  assert.equal(await uso(), 7000)
  assert.equal(elencate.some((c) => c.includes('claude-profiles/uno')), false)
  // Orca's list replaced by a link, or by something else: only the other folders.
  f.dip.vero = async (p) => p
  unFile = false
  delete file[inR(`${orca}/claude-profiles/uno/home`)]
  assert.equal(await uso(), undefined)
  unFile = true
  for (viste of ['not json', { a: 1 }, null]) assert.equal(await uso(), undefined)
})

test('a chat resumed with another Claude profile is followed to its new file within a minute, by looking at one file per folder', async () => {
  const f = finte(), orca = `${HOME}/Library/Application Support/orca`, id = S(1), mem = memoriaTrascrizioni()
  f.dip.posto = { sistema: 'darwin', ambiente: {} } as any
  const prima = `${HOME}/.claude/projects`, dopo = `${orca}/claude-profiles/uno/home/projects`
  const file: Record<string, { testo: string; modificato: number }> = { [`${prima}/demo-b/${id}.jsonl`]: { testo: [conUso('claude-opus-5-5', 5000), diChi(id, 1)].join('\n'), modificato: 5 } }
  const guardati: string[] = [], progetti = Array.from({ length: 50 }, (_, i) => `demo-${i}`).concat('demo-b')
  f.dip.elenca = async (c) => (c === `${orca}/claude-profiles` ? ['uno'] : c === prima || c === dopo ? progetti : Promise.reject(new Error('ENOENT')))
  f.dip.stato = async (p) => {
    guardati.push(p)
    if (!file[p]) throw new Error('ENOENT')
    return statoDi(file[p].testo, file[p].modificato)
  }
  f.dip.leggiFondo = async (p, massimo) => fondoDi(file[p].testo, file[p].modificato, massimo)
  const letta = async () => {
    guardati.length = 0
    const t = await leggiTrascrizione(f.dip, mem, id, true)
    return [t?.modello, (t?.uso as any)?.token, t?.titolare?.org]
  }
  assert.deepEqual(await letta(), ['claude-opus-5-5', 5000, ORG(1)])
  // The new file starts without a reply and without an owner: nothing of the old one stands in for them.
  file[`${dopo}/demo-b/${id}.jsonl`] = { testo: '{"type":"user"}', modificato: 9 }
  assert.deepEqual(await letta(), ['claude-opus-5-5', 5000, ORG(1)])
  assert.equal(guardati.length, 1)
  f.ora.adesso += 60_000
  assert.deepEqual(await letta(), ['', undefined, undefined])
  // One per folder, Orca's own list, and the file itself: not the fifty other projects.
  assert.ok(guardati.length <= 4, String(guardati.length))
  file[`${dopo}/demo-b/${id}.jsonl`] = { testo: [conUso('claude-sonnet-5-5', 7000), diChi(id, 2)].join('\n'), modificato: 10 }
  assert.deepEqual(await letta(), ['claude-sonnet-5-5', 7000, ORG(2)])
  // Under another project name it takes the full search, every ten minutes.
  file[`${prima}/demo-7/${id}.jsonl`] = { testo: conUso('claude-haiku-5-5', 9000), modificato: 20 }
  f.ora.adesso += 60_000
  assert.equal((await letta())[1], 7000)
  f.ora.adesso += 9 * 60_000
  assert.equal((await letta())[1], 9000)
})

test('a transcript replaced by a slightly bigger one keeps nothing of the old one', async () => {
  const f = finte(), id = S(1), mem = memoriaTrascrizioni(), file: Record<string, any> = {}
  trascrizioni(f, file)
  file[id] = { testo: [conUso('claude-opus-5-5', 50_000), diChi(id, 1)].join('\n'), modificato: 1 }
  const prima = await leggiTrascrizione(f.dip, mem, id, true)
  assert.deepEqual([prima?.modello, prima?.titolare?.org], ['claude-opus-5-5', ORG(1)])
  file[id] = { testo: JSON.stringify({ type: 'user', message: { content: 'y'.repeat(file[id].testo.length) } }), modificato: 2 }
  const dopo = await leggiTrascrizione(f.dip, mem, id, true)
  assert.deepEqual([dopo?.modello, dopo?.uso, dopo?.titolare], ['', 'nessuna', null])
})

test('a number needs one session: two running with the same title, or an old one with that title, give none', () => {
  const s = (id: string, altro = {}) => ({ id, agente: 'claude', titolo: 'Plan', scheda: 'w', quando: NOW, gira: false, token: 1, ...altro })
  assert.equal(sessioneCerta([s('a', { gira: true }), s('b', { gira: true })], ['w'], ['Plan']), 'ambigua')
  assert.equal((sessioneCerta([s('a', { gira: true }), s('b')], ['w'], ['Plan']) as any).id, 'a')
  assert.equal((sessioneCerta([s('a')], ['w'], ['Plan'], NOW + 60_000) as any).id, 'a')
  assert.equal(sessioneCerta([s('a')], ['w'], ['Plan'], NOW + 10 * 60_000), null)
  assert.equal(sessioneCerta([], ['w'], ['Plan']), null)
})

/** The demo with a transcript for the sessions of `demoSessioni`. */
const conTrascrizioni = (f: Finte) =>
  trascrizioni(f, { [S(1)]: { testo: conUso('claude-opus-5-5', 640_000), modificato: 1 }, [S(2)]: { testo: conUso('claude-opus-4-6', 90_000), modificato: 1 }, [S(4)]: { testo: [conUso('claude-opus-5-5', 380_000), COMPATTATA].join('\n'), modificato: 1 }, [S(6)]: { testo: conUso('claude-sonnet-5-5', 187_000), modificato: 1 } })
const tuttiGliAgenti = (q: any): any[] => q.progetti.flatMap((p: any) => p.agenti)

test('show context use is off until turned on: no history, no transcript, no new field in what the panel gets', async () => {
  const f = finte(), letti = conTrascrizioni(f)
  let elencate = 0
  const elenca = f.dip.elenca
  f.dip.elenca = async (c) => (c.endsWith('/projects') || c.includes('claude-profiles') ? elencate++ : 0, elenca(c))
  const { host, worker } = await monta(f, {}, { 'agent.listSessions': demoSessioni(NOW) })
  await worker.request('regia.aggiorna')
  const q = await avanti(f, worker)
  assert.equal(host.callsOf('agent.listSessions').length + letti.length + elencate, 0)
  assert.equal(/"(misura|ctxDa|ctxManca|trascrizioni|home)":/.test(JSON.stringify({ p: q.progetti, s: q.schede, f: q.fonti })), false)
  const V = await import('../panel/viste.js')
  assert.equal(V.schede(q).some(([id]: any) => id === 'contesto'), false)
  // A value that is not a plain yes is a no.
  await host.bridge.call('storage.set', { key: CHIAVE_AGENTI, value: { contesto: 'yes' } })
  await avanti(f, worker)
  assert.equal(host.callsOf('agent.listSessions').length + letti.length, 0)
})

test('with it on every agent has its number, its tokens or the reason why not, and only numbers reach the panel', async () => {
  const f = finte(), letti = conTrascrizioni(f)
  for (const w of f.cli['worktree ps --limit 300'].worktrees) for (const g of w.agents) if (g.orcaSessionId === CHATS.pricing) g.conversationName = 'Pricing page copy'
  const { host, worker } = await monta(f, { [CHIAVE_AGENTI]: { contesto: true } }, { 'agent.listSessions': demoSessioni(NOW) })
  await worker.request('regia.aggiorna')
  const q = await avanti(f, worker), agenti = tuttiGliAgenti(q)
  assert.equal(q.fonti.trascrizioni, true)
  // The avatar of a bot has the number of its Home Chat, known from `bot chats`; its other chat has a row of its own.
  const atlas = agenti.find((a) => a.bot && a.nome === 'Atlas')
  assert.deepEqual([atlas.contesto, atlas.finestra, atlas.contestoPct, atlas.ctxDa], [640_000, 1_000_000, 64, 'trascrizione'])
  assert.equal('nonHome' in atlas || 'home' in atlas || 'vecchio' in atlas, false)
  const altra = atlas.altreChat.find((c: any) => c.contesto === 90_000)
  assert.deepEqual([altra.finestra, altra.contestoPct, altra.titolo], [null, null, 'Pricing page copy'])
  assert.deepEqual([agenti.find((a) => a.terminale === 'term_demo_web1').contesto, agenti.find((a) => a.terminale === 'term_demo_sync').ctxManca], [187_000, 'programma'])
  for (const a of agenti) assert.ok(a.contesto !== null ? a.ctxDa === 'trascrizione' && !a.ctxManca : a.ctxManca, a.nome)
  // Not the session ids, not the paths of the transcripts.
  assert.equal(/d3500000-|\.jsonl|\.claude/.test(JSON.stringify({ p: q.progetti, s: q.schede })), false)
  // Unchanged files are not read again; the history at most twice a minute.
  const n = letti.length
  await avanti(f, worker)
  assert.equal(letti.length, n)
  assert.equal(host.callsOf('agent.listSessions').length, 1)

  const V = await import('../panel/viste.js'), { contesto, righeContesto } = await import('../panel/contesto.js')
  const r = righeContesto(q, NOW), html = contesto(q, NOW)
  assert.equal(r.con[0].a.nome, 'Atlas')
  assert.deepEqual(r.ignote.map((x: any) => x.a.contesto), [90_000])
  assert.ok(html.includes('Window unknown') && html.includes('90k') && html.includes('not a Claude Code chat') && html.includes('64%'))
  for (const [nome, t] of [['contesto', html], ['panoramica', V.panoramica(q, NOW, {})], ['ufficio', V.ufficio(q, NOW, { scelto: 'term_demo_sync' })], ['lista', V.ufficio(q, NOW, { lista: true })]]) assert.equal(/undefined|NaN|null%|\[object/.test(t), false, nome)
  assert.ok(V.tabellone(q).includes('60-80%') && !V.tabellone(q).includes('context ≥80%'))

  // Turned off again: the next picture has none of it.
  await host.bridge.call('storage.set', { key: CHIAVE_AGENTI, value: { contesto: false } })
  const spento = await avanti(f, worker), dopo = await worker.request('regia.quadro')
  assert.equal(/"(misura|ctxDa|ctxManca|trascrizioni)":/.test(JSON.stringify(dopo ?? spento)), false)
})

test('with no panel open nothing is read, and the last numbers stay', async () => {
  const f = finte(), file: any = { [S(1)]: { testo: conUso('claude-opus-5-5', 640_000), modificato: 1 } }, letti = trascrizioni(f, file)
  const { host, worker } = await monta(f, { [CHIAVE_AGENTI]: { contesto: true } }, { 'agent.listSessions': demoSessioni(NOW) })
  await worker.request('regia.aggiorna')
  const storie = host.callsOf('agent.listSessions').length, n = letti.length
  assert.deepEqual([storie, n], [1, 1])
  file[S(1)] = { testo: conUso('claude-opus-5-5', 700_000), modificato: 2 }
  for (let i = 0; i < 3; i++) {
    f.ora.adesso += 61_000
    f.timer.at(-1)?.fn()
    for (let k = 0; k < 40; k++) await new Promise((r) => setImmediate(r))
  }
  assert.deepEqual([host.callsOf('agent.listSessions').length, letti.length], [storie, n])
  // The panel comes back: first what was known, then the new number.
  const di = (q: any) => tuttiGliAgenti(q).find((a) => a.bot && a.nome === 'Atlas').contesto
  assert.equal(di(await worker.request('regia.quadro')), 640_000)
  await avanti(f, worker)
  assert.equal(di(await worker.request('regia.quadro')), 700_000)
})

test('when Orca\'s history does not answer, every Claude Code chat says so and none gets a number', async () => {
  const f = finte(), letti = conTrascrizioni(f)
  const { worker } = await monta(f, { [CHIAVE_AGENTI]: { contesto: true } }, { 'agent.listSessions': () => { throw new Error('permission_denied') } })
  const q = await worker.request('regia.aggiorna')
  assert.ok(tuttiGliAgenti(q).every((a) => a.contesto === null && a.ctxManca))
  assert.equal(tuttiGliAgenti(q).find((a) => a.terminale === 'term_demo_web1').ctxManca, 'cronologia')
  assert.deepEqual(letti, [])
})

test('a state file wins for the agents it covers; the transcript fills only the others, and is not marked as not updated', () => {
  const cartella = '/work/api', agente = (address: string, titolo: string, misura: any) => ({ g: { agentType: 'claude', state: 'working', conversationName: titolo, address }, misura })
  const tre = [agente('t1', 'One', { contesto: 111_000, finestra: 1_000_000 }), agente('t2', 'Two', { contesto: 222_000, finestra: 1_000_000 }), agente('t3', 'Three', { contesto: 333_000, finestra: null })]
  const parte = normaCli({ bots: [], perBot: {}, schede: [{ worktreeId: 'w', repo: 'api', displayName: 'main', path: cartella, workspaceKind: 'git', agents: tre.map((x) => x.g) }], automazioni: [], posta: [] }, HOME)
  const conMisure = (si: boolean) => ({ parte: { ...parte, schede: parte.schede.map((s) => ({ ...s, agenti: s.agenti.map((g, i) => (si ? { ...g, misura: tre[i].misura } : g)) })) }, quando: NOW, errore: null })
  const a = (nome: string, altro: any) => ({ nome, tipo: 'interattiva', stato: 'al lavoro', cartella, ...altro })
  const stato = { aggiornato: new Date(NOW - 5000).toISOString(), progetti: [{ nome: 'api', schede: ['main'], agenti: [a('One', { terminaleOrca: 't1', contesto: 500_000, finestra: 1_000_000 }), a('Two', { terminaleOrca: 't2' }), a('Three', {}), a('Outside Orca', {})] }] }
  const quadro = (adesso: number, si = true) => componi({ adesso, cli: conMisure(si), trascrizioni: si, motore: { parte: normaMotore(stato, [], HOME), errore: null }, api: { workspaces: null }, botInArrivo: [], casa: HOME })
  const di = (q: any) => Object.fromEntries(tuttiGliAgenti(q).map((x) => [x.nome, [x.contesto, x.ctxDa ?? x.ctxManca]]))
  const attesi = { One: [500_000, undefined], Two: [222_000, 'trascrizione'], Three: [333_000, 'trascrizione'], 'Outside Orca': [null, 'sessione'] }
  assert.deepEqual(di(quadro(NOW)), attesi)
  // The same with the file stopped: its own numbers are marked, the others are not.
  const fermo = quadro(NOW + 10 * 60_000)
  assert.deepEqual(di(fermo).One, attesi.One)
  assert.deepEqual(di(fermo).Two, attesi.Two)
  assert.ok(tuttiGliAgenti(fermo).find((x) => x.nome === 'One').vecchio)
  // With the preference off the picture is the one of the state file alone.
  assert.deepEqual(di(quadro(NOW, false)), { One: [500_000, undefined], Two: [null, undefined], Three: [null, undefined], 'Outside Orca': [null, undefined] })
})

test('the agents section of the prefs: two boxes, empty at first, saved together under their own key', async () => {
  const { sezioneAgenti, CHIAVE_AGENTI: chiave, ctxDi } = await import('../panel/contesto.js')
  const salvati: any[] = []
  const { sezione } = await sezioneAgenti({ storage: { get: async () => salvati.at(-1)?.[1] ?? { contesto: 1 }, set: async (k: string, v: any) => void salvati.push([k, v]) }, cambiate: () => {} })
  assert.equal(chiave, CHIAVE_AGENTI)
  assert.equal(/ checked/.test(sezione.disegna()), false)
  assert.equal(sezione.cambia({ dataset: { pref: 'agenti-contesto' }, checked: true }), true)
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(sezione.cambia({ dataset: { pref: 'agenti-conto' }, checked: true }), true)
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(salvati, [[CHIAVE_AGENTI, { contesto: true, conto: false }], [CHIAVE_AGENTI, { contesto: true, conto: true }]])
  assert.equal(ctxDi({ contesto: 5, finestra: 10, vecchio: 1, ctxDa: 'trascrizione' }).vecchio, false)
  assert.equal(ctxDi({ contesto: 5, finestra: 10, vecchio: 1 }).vecchio, true)
})

// ---------- the Claude account of each chat, from the same transcripts ----------

const ORG = (n: number) => `0a000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const PERSONA = (n: number) => `0b000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const diChi = (sessione: string, org: number, persona = org) => JSON.stringify({ type: 'session-owner', sessionId: sessione, accountUuid: PERSONA(persona), organizationUuid: ORG(org) })
const account = (n: number, email: string, altro: any = {}) => ({ id: `acc-${n}`, email, organizationUuid: ORG(n), organizationName: `Org ${n}`, authMethod: 'oauth', home: '/home/demo/secret-home', ...altro })
const ELENCO = 'account list --agent claude'
/** The transcripts of four sessions and the account list: Atlas's Home is on the first account, its other chat on the second. */
function conConti(f: Finte, accounts: any[] = [account(1, 'demo.one@example.com'), account(2, 'demo.two@example.org')]) {
  f.cli[ELENCO] = { accounts, activeAccountId: 'acc-2', systemDefaultEmail: null, systemDefaultOrganizationUuid: null }
  for (const w of f.cli['worktree ps --limit 300'].worktrees) for (const g of w.agents) if (g.orcaSessionId === CHATS.pricing) g.conversationName = 'Pricing page copy'
  const file: Record<string, { testo: string; modificato: number }> = Object.fromEntries([[1, 1], [2, 2], [4, 9], [6, 1]].map(([n, org]) => [S(n), { testo: [conUso('claude-opus-5-5', 1000), diChi(S(n), org)].join('\n'), modificato: 1 }]))
  return { file, letti: trascrizioni(f, file) }
}
const quante = (f: Finte) => f.lanci.filter((c) => c.startsWith('account')).length

test('the owner of a session is the last session-owner line of that session; one that cannot be read hides the older ones', () => {
  const uno = { org: ORG(1), persona: PERSONA(1) }
  assert.deepEqual(titolareDalFondo([diChi(S(1), 2), diChi(S(1), 1), risposta('claude-opus-5-5')].join('\n'), S(1)), uno)
  // Another session's line, a cut line and the same words inside a message do not count.
  assert.deepEqual(titolareDalFondo([diChi(S(1), 1), diChi(S(2), 2), JSON.stringify({ type: 'user', message: { content: diChi(S(1), 3) } }), diChi(S(1), 2).slice(0, 60)].join('\n'), S(1)), uno)
  assert.equal(titolareDalFondo([diChi(S(1), 1), JSON.stringify({ type: 'session-owner', sessionId: S(1), organizationUuid: 'x' })].join('\n'), S(1)), null)
  assert.equal(titolareDalFondo(risposta('claude-opus-5-5'), S(1)), undefined)
})

test('of the account list only organization, name and email are kept, and every short label is different', () => {
  const conti = normaConti({ accounts: [account(1, 'demo@example.com', { usage: { left: 5 } }), account(2, 'other@example.com')], systemDefaultEmail: 'DEMO@example.com', systemDefaultOrganizationUuid: ORG(1), codex: { accounts: [{ email: 'codex@example.com' }] } })
  assert.deepEqual(conti, [{ org: ORG(1), email: 'demo@example.com', nome: 'Org 1', etichetta: 'demo' }, { org: ORG(2), email: 'other@example.com', nome: 'Org 2', etichetta: 'other' }])
  const etichette = (...a: any[]) => normaConti({ claude: { accounts: a } }).map((c) => c.etichetta)
  assert.deepEqual(etichette(account(1, 'demo@example.com'), account(2, 'demo@sample.org'), account(3, 'x@sample.org')), ['demo · example', 'demo · sample', 'x'])
  // The same email in two organizations, then with names that do not help. A name with the email in it is never a label.
  assert.deepEqual(etichette(account(1, 'demo@example.com'), account(2, 'demo@example.com')), ['demo · Org 1', 'demo · Org 2'])
  assert.deepEqual(etichette(account(1, 'demo@example.com', { organizationName: "demo@example.com's Organization" }), account(2, 'demo@example.com', { organizationName: '' })), ['demo · example', 'demo · example 2'])
  const lunghe = etichette(account(1, 'a-very-long-invented-name-one@example.com'), account(2, 'a-very-long-invented-name-two@example.com'))
  assert.equal(new Set(lunghe).size, 2)
  assert.ok(lunghe.every((t) => t.length <= 40 && !t.includes('@')))
  // Without an organization or an email it is not an account to match; without a list it is not an answer.
  assert.deepEqual(etichette({ email: 'demo@example.com' }, { organizationUuid: ORG(1) }), [])
  assert.throws(() => normaConti({ claude: {} }))
})

test('the account is off until turned on: no account list, no history, no transcript, no field', async () => {
  const f = finte(), { letti } = conConti(f)
  const { host, worker } = await monta(f, { [CHIAVE_AGENTI]: { conto: 'yes' } }, { 'agent.listSessions': demoSessioni(NOW) })
  const elenco = await aperta(f, worker), q = await avanti(f, worker)
  assert.equal(quante(f) + letti.length + host.callsOf('agent.listSessions').length, 0)
  assert.equal(/"conto":|example\.(com|org)/.test(JSON.stringify([elenco, q])), false)
  // Context use alone does not ask for the accounts either.
  await host.bridge.call('storage.set', { key: CHIAVE_AGENTI, value: { contesto: true } })
  const solo = await avanti(f, worker)
  assert.ok(letti.length > 0)
  assert.equal(quante(f), 0)
  assert.equal(JSON.stringify([solo, await worker.request('regia.chat')]).includes('"conto":'), false)
})

test('with it on each chat has its own account, a bot the one of its Home Chat, and what is not certain says why', async () => {
  const f = finte(), { letti } = conConti(f)
  const { host, worker } = await monta(f, { [CHIAVE_AGENTI]: { conto: true } }, { 'agent.listSessions': demoSessioni(NOW) })
  const elenco = await aperta(f, worker), r = righe(elenco), q = await avanti(f, worker)
  const uno = { sigla: 'Org 1', nome: 'demo.one', email: 'demo.one@example.com', org: 'Org 1' }, due = { sigla: 'Org 2', nome: 'demo.two', email: 'demo.two@example.org', org: 'Org 2' }
  assert.deepEqual(r[CHATS.atlas].conto, uno)
  assert.deepEqual(r[CHATS.pricing].conto, due)
  assert.deepEqual(r[CHATS.web1].conto, uno)
  // An organization Orca has no account for; a chat the history does not have; another program.
  assert.deepEqual([r[CHATS.sync].conto, r[CHATS.newsletter].conto, r[CHATS.migration].conto], [{ manca: 'sconosciuto' }, { manca: 'sessione' }, { manca: 'programma' }])
  assert.ok(Object.values(r).every((x: any) => x.conto))
  const atlas = tuttiGliAgenti(q).find((a) => a.bot && a.nome === 'Atlas')
  assert.deepEqual([q.bot.find((b: any) => b.nome === 'Atlas').conto, atlas.conto], [uno, uno])
  // Context use is off: none of its fields came along.
  assert.equal(/"(misura|ctxDa|ctxManca|trascrizioni|home)":/.test(JSON.stringify({ p: q.progetti, s: q.schede, f: q.fonti })), false)
  // The ids, the account in use for new launches and the rest of the list stay in the worker; storage has only the tick.
  assert.equal(/0a000000-|0b000000-|acc-\d|secret-home|d3500000-/.test(JSON.stringify([elenco, q])), false)
  assert.equal(/example\.(com|org)/.test(JSON.stringify(host.calls)), false)
  // Nothing changed: no second list, no second read.
  const n = letti.length
  await avanti(f, worker)
  assert.deepEqual([letti.length], [n])

  const V = await import('../panel/viste.js'), C = await import('../panel/chat.js')
  const pagine: [string, string][] = [['chat', C.chat(q, NOW, { elenco })], ['panoramica', V.panoramica(q, NOW, {})], ['lista', V.ufficio(q, NOW, { lista: true })], ['mappa', V.ufficio(q, NOW, {})]]
  for (const [nome, html] of pagine) {
    assert.ok(html.includes('demo.one@example.com'), nome)
    assert.equal(/undefined|NaN|\[object/.test(html), false, nome)
    // The full email only inside an attribute, never as text.
    assert.equal(html.replace(/<[^>]*>/g, ' ').includes('@example'), false, nome)
  }
  assert.ok(pagine[0][1].includes('>org Org 2</span>') && pagine[0][1].includes('— not one of the accounts Orca knows'))
  assert.ok(pagine[1][1].includes('Last recorded account of its Home chat: organization Org 1, where Orca knows only demo.one@example.com; the person is not confirmed'))

  // Off again: nothing of it is left in the picture.
  await host.bridge.call('storage.set', { key: CHIAVE_AGENTI, value: {} })
  await avanti(f, worker)
  assert.equal(JSON.stringify([await worker.request('regia.quadro'), await worker.request('regia.chat')]).includes('"conto":'), false)
})

test('two accounts in one organization, or two people on this computer in it, are never told apart by a guess', async () => {
  for (const caso of ['elenco', 'persone']) {
    const f = finte(), { file } = conConti(f, caso === 'elenco' ? [account(1, 'demo.one@example.com'), account(1, 'demo.three@example.com'), account(2, 'demo.two@example.org')] : undefined)
    if (caso === 'persone') file[S(6)].testo = diChi(S(6), 1, 7)
    const { worker } = await monta(f, { [CHIAVE_AGENTI]: { conto: true } }, { 'agent.listSessions': demoSessioni(NOW) })
    const r = righe(await aperta(f, worker))
    assert.deepEqual([r[CHATS.atlas].conto, r[CHATS.web1].conto, r[CHATS.pricing].conto.nome], [{ manca: 'condivisa' }, { manca: 'condivisa' }, 'demo.two'], caso)
    await attivo?.deactivate()
  }
})

test('one account in an organization, and a transcript of somebody else in it: only the organization is claimed, never that person', async () => {
  const f = finte(), { file } = conConti(f)
  // The only transcript of that organization names a person Orca has no account for: `account list` gives no person id to see it by.
  file[S(2)].testo = diChi(S(2), 2, 7)
  const { worker } = await monta(f, { [CHIAVE_AGENTI]: { conto: true } }, { 'agent.listSessions': demoSessioni(NOW) })
  const elenco = await aperta(f, worker), q = await avanti(f, worker), conto = righe(elenco)[CHATS.pricing].conto
  assert.equal(conto.sigla, 'Org 2')
  const C = await import('../panel/chat.js'), { contoHtml, contoInfo, rigaConto } = await import('../panel/conti.js'), { T, impostaLingua } = await import('../panel/testi.js')
  const html = C.chat(q, NOW, { elenco })
  assert.ok(html.includes('last recorded account: <span class="chi-conto" title="Last recorded account: organization Org 2, where Orca knows only demo.two@example.org; the person is not confirmed">org Org 2</span>'))
  // With no name to show (it holds an email), it is still the organization that is named, and the same words are on every form of it.
  const senza = { sigla: '', nome: 'demo', email: 'demo@example.com', org: '' }
  assert.equal(contoHtml(senza).replace(/<[^>]*>/g, ''), 'org of demo')
  assert.equal(contoInfo(senza), 'Last recorded account: the organization of demo@example.com; the person is not confirmed')
  try {
    for (const lingua of ['en', 'zh-CN']) {
      impostaLingua(lingua)
      assert.equal(T.conto.label, lingua === 'en' ? 'last recorded account' : '最后记录的账号')
      for (const c of [conto, senza, { manca: 'titolare' }]) for (const diBot of [false, true]) {
        assert.ok(rigaConto(c, diBot).includes(`<span class="k">${T.conto.label}</span>`))
        assert.ok(contoInfo(c, diBot).toLowerCase().includes(lingua === 'en' ? 'last recorded account' : '最后记录的账号'))
      }
      assert.ok(contoInfo(conto).includes(lingua === 'en' ? 'not confirmed' : '未经确认'))
    }
  } finally {
    impostaLingua('en')
  }
})

test('two organizations with the same name are told apart by their account', () => {
  const g = { orcaSessionId: 's1', agentType: 'claude' }
  const di = (accounts: any[]) => contiDelle({ schede: [{ agents: [g] }], righe: [{ id: S(1), agente: 'claude', titolo: 'A', scheda: 'w', quando: NOW, gira: true, token: 1 }], idDi: () => ['w'], chat: new Map([['s1', { titolo: 'A', home: false }]]), trascrizioni: new Map([[S(1), { percorso: 'x', titolare: { org: ORG(1), persona: PERSONA(1) } } as any]]), conti: normaConti({ accounts }), aperto: true }).conto({ chiave: 's1', g, titoli: [], programma: '', server: false })
  assert.deepEqual(di([account(1, 'demo.one@example.com', { organizationName: 'Acme' }), account(2, 'demo.two@example.com')]), { sigla: 'Acme', nome: 'demo.one', email: 'demo.one@example.com', org: 'Acme' })
  assert.deepEqual(di([account(1, 'demo.one@example.com', { organizationName: 'Acme' }), account(2, 'demo.two@example.com', { organizationName: 'ACME' })]), { sigla: '', nome: 'demo.one', email: 'demo.one@example.com', org: 'Acme' })
})

test('names in an account come out escaped, as text and in the tooltip', async () => {
  const { contoHtml, rigaConto } = await import('../panel/conti.js')
  const cattivo = `"><img src=x onerror=alert(1)>'&`, buono = '&quot;&gt;&lt;img src=x onerror=alert(1)&gt;&#39;&amp;'
  for (const c of [{ sigla: cattivo, nome: 'n', email: 'e', org: 'o' }, { sigla: '', nome: cattivo, email: 'e', org: '' }, { sigla: 's', nome: 'n', email: cattivo, org: 'o' }, { sigla: 's', nome: 'n', email: 'e', org: cattivo }])
    for (const html of [contoHtml(c), rigaConto(c, true)]) {
      assert.equal(html.includes('<img'), false)
      assert.ok(html.includes(buono))
      // One title, closed where it should be: nothing in the names ends it early.
      assert.match(html, /<span class="chi-conto" title="[^"<>]*">[^<>]*<\/span>/)
    }
})

test('a chat that moves to another account shows the new one at the next line that says so', async () => {
  const f = finte(), { file } = conConti(f)
  const { worker } = await monta(f, { [CHIAVE_AGENTI]: { conto: true } }, { 'agent.listSessions': demoSessioni(NOW) })
  assert.equal(righe(await aperta(f, worker))[CHATS.atlas].conto.nome, 'demo.one')
  file[S(1)] = { testo: file[S(1)].testo + '\n' + diChi(S(1), 2), modificato: 2 }
  assert.equal(righe(await worker.request('regia.chat'))[CHATS.atlas].conto.nome, 'demo.two')
})

test('of the closed chats only the five on screen are looked up; the others are never read, but their title still counts', async () => {
  const f = finte(), { file, letti } = conConti(f), sessioni = demoSessioni(NOW), scheda = sessioni.sessions[0].workspaceId
  const titoli = f.cli[`bot chats --all --bot ${BOTS.atlas.id}`].chats.filter((c: any) => c.closed)
  assert.equal(titoli.length, 7)
  // The seventh has the title of the first, which has the only session with it: whose it is cannot be told.
  titoli[6].title = titoli[0].title
  titoli.slice(0, 6).forEach((c: any, i: number) => {
    sessioni.sessions.push({ ...sessioni.sessions[1], sessionId: S(20 + i), title: c.title, workspaceId: scheda })
    file[S(20 + i)] = { testo: [risposta('claude-opus-5-5'), diChi(S(20 + i), 1)].join('\n'), modificato: 1 }
  })
  const lette = () => [20, 21, 22, 23, 24, 25].filter((n) => letti.some((p) => p.includes(S(n))))
  const { host, worker } = await monta(f, { [CHIAVE_AGENTI]: { conto: true } }, { 'agent.listSessions': sessioni })
  const chiuse = (await aperta(f, worker)).bot.find((b: any) => b.nome === 'Atlas').chiuse
  assert.deepEqual(chiuse.map((c: any) => c.conto.nome ?? c.conto.manca), ['ambigua', ...Array(4).fill('demo.one')])
  assert.deepEqual(lette(), [21, 22, 23, 24])
  // The same for the model alone.
  letti.length = 0
  f.ora.adesso += 1000
  for (const t of Object.values(file)) t.modificato++
  await host.bridge.call('storage.set', { key: CHIAVE_AGENTI, value: {} })
  await host.bridge.call('storage.set', { key: CHIAVE_CAMPI, value: { modello: true } })
  assert.equal((await worker.request('regia.chat')).bot.find((b: any) => b.nome === 'Atlas').chiuse.length, 5)
  assert.deepEqual(lette(), [20, 21, 22, 23, 24])
})

test('two chats without a pane and with the same title, or two sessions for one, have no account', async () => {
  const f = finte(), { file } = conConti(f), sessioni = demoSessioni(NOW), scheda = sessioni.sessions[0].workspaceId
  // Closed chats of Atlas: "Icon set" has one session, "Sprint notes" two; "Status page" shares its title with another chat.
  sessioni.sessions.push(...[[11, 'Icon set'], [12, 'Sprint notes'], [13, 'Sprint notes'], [14, 'Status page']].map(([n, title]) => ({ ...sessioni.sessions[1], sessionId: S(n as number), title: title as string, workspaceId: scheda })))
  for (const n of [11, 12, 13, 14]) file[S(n)] = { testo: diChi(S(n), 1), modificato: 1 }
  const tutte = f.cli[`bot chats --all --bot ${BOTS.atlas.id}`].chats
  tutte.find((c: any) => c.title === 'Old onboarding').title = 'Status page'
  const { worker } = await monta(f, { [CHIAVE_AGENTI]: { conto: true } }, { 'agent.listSessions': sessioni })
  const elenco = await aperta(f, worker), chiuse = elenco.bot.find((b: any) => b.nome === 'Atlas').chiuse
  const di = (t: string) => chiuse.filter((c: any) => c.titolo === t).map((c: any) => c.conto.nome ?? c.conto.manca)
  assert.deepEqual([di('Icon set'), di('Sprint notes'), di('Status page')], [['demo.one'], ['ambigua'], ['ambigua', 'ambigua']])
})

test('an account list that does not answer gives a reason, is asked again after a minute, and its answer is not logged', async () => {
  const f = finte()
  conConti(f)
  f.rifiuta.add('account list')
  const { host, worker } = await monta(f, { [CHIAVE_AGENTI]: { conto: true } }, { 'agent.listSessions': demoSessioni(NOW) })
  assert.deepEqual(righe(await aperta(f, worker))[CHATS.atlas].conto, { manca: 'elenco' })
  const prima = quante(f)
  await worker.request('regia.chat')
  assert.equal(quante(f), prima)
  f.rifiuta.clear()
  f.ora.adesso += 61_000
  assert.equal(righe(await worker.request('regia.chat'))[CHATS.atlas].conto.nome, 'demo.one')
  assert.equal(JSON.stringify(host.calls).includes('example.com'), false)
  // And only this one command about accounts exists: nothing that selects, adds or removes one.
  assert.deepEqual(Object.values(COMANDI).filter((c) => (c as readonly string[])[0] === 'account').map((c) => c.join(' ')), [ELENCO])
  assert.throws(() => argomentiDi('conti', undefined, '--all'))
})

test('a chat on a paired server has a dash with that reason, and nothing of it is looked up here', () => {
  const g = { orcaSessionId: 's1', paneKey: 'p1', agentType: 'claude', state: 'done', conversationName: 'Home' }
  for (const server of [{ on: 'hub', name: 'Hub' }, { name: 'A server Orca gives no name to ask it by' }]) {
    const bot = { id: BOTS.atlas.id, name: 'Atlas', agent: 'claude', server }
    const chiesti: any[] = []
    const grezza: any = { bots: [bot], perBot: { [bot.id]: { chat: { chats: [{ id: 's1', title: 'Home', home: true }, { id: 's2', title: 'Other' }] } } }, schede: [{ worktreeId: 'w', path: '/srv/demo', repo: 'api', displayName: 'main', _server: 'hub', agents: [{ ...g, orcaSessionId: 's9' }] }], operai: [] }
    const { conto, sessioni } = contiDelle({ schede: grezza.schede, righe: [{ id: S(1), agente: 'claude', titolo: 'Home', scheda: 'w', quando: NOW, gira: true, token: 1 }], idDi: (w) => (chiesti.push(w), ['w']), chat: new Map(), trascrizioni: new Map(), conti: [], aperto: true })
    const elenco = componiChat(grezza, { adesso: NOW, casa: HOME, conto }), tutte = [...elenco.bot, ...elenco.progetti].flatMap((x) => x.aperte)
    assert.equal(tutte.length, 3)
    assert.deepEqual(tutte.map((r) => r.conto), [{ manca: 'server' }, { manca: 'server' }, { manca: 'server' }])
    assert.deepEqual([sessioni.size, chiesti.length], [0, 0])
  }
})

// ---------- closing the terminal of an agent ----------

/** The terminals Orca lists for the workspace of an agent: its own and another one. */
function terminali(f: Finte, sessione: string, altro: any[] = []) {
  const w = (f.cli['worktree ps --limit 300'].worktrees as any[]).find((x) => x.agents.some((a: any) => a.orcaSessionId === sessione))
  const a = w.agents.find((x: any) => x.orcaSessionId === sessione), [tabId, leafId] = a.paneKey.split(':')
  f.cli[`terminal list --worktree path:${w.path}`] = { terminals: [{ handle: 'term_other', tabId: 'tab-other', leafId: 'leaf-other' }, { handle: a.address, tabId, leafId }, ...altro] }
  f.cli[`terminal close --terminal ${a.address}`] = { closed: true }
  return { w, a, elenco: `terminal list --worktree path:${w.path}`, chiudi: `terminal close --terminal ${a.address}` }
}
const chiusure = (f: Finte) => f.lanci.filter((c) => c.startsWith('terminal close'))
/** The two clicks: the first gets the confirmation from the worker, the second sends it back. */
const conferma = async (worker: any, chiave: string): Promise<string> => (await worker.request('regia.chiudi', { chiave })).conferma
const chiudiDavvero = async (worker: any, chiave: string) => worker.request('regia.chiudi', { chiave, conferma: await conferma(worker, chiave) })
/** What Orca says of an agent from now on. */
const adessoE = (f: Finte, sessione: string, cambia: Record<string, unknown>) =>
  void (f.cli['worktree ps --limit 300'] = { worktrees: f.cli['worktree ps --limit 300'].worktrees.map((w: any) => ({ ...w, agents: w.agents.map((a: any) => (a.orcaSessionId === sessione ? { ...a, ...cambia } : a)) })) })

test('the two commands behind a close take a path and a terminal handle, and nothing that closes more than one', () => {
  assert.deepEqual(argomentiTerminali('/work/api'), ['terminal', 'list', '--worktree', 'path:/work/api', '--json'])
  assert.deepEqual(argomentiChiudi('term_ab-1'), ['terminal', 'close', '--terminal', 'term_ab-1', '--json'])
  for (const p of ['', 'work/api', '~/api', '--all', '/a\nb', '/a\0b']) assert.throws(() => argomentiTerminali(p), /invalid path/, JSON.stringify(p))
  for (const t of ['', '--all', 'term_', 'term_a --all', 'active', 'x'.repeat(200)]) assert.throws(() => argomentiChiudi(t), /invalid terminal handle/, t)
  assert.throws(() => argomentiDi('terminali'), /needs argomentiTerminali/)
  assert.throws(() => argomentiDi('chiudi'), /needs argomentiChiudi/)
  assert.ok(Object.values(COMANDI).every((c) => !(c as readonly string[]).includes('close') || c.join(' ') === 'terminal close --terminal {terminale}'))
})

test('only agents in a terminal of this computer can be closed: no chat, no agent of a paired server', async () => {
  const f = finte()
  const { worker } = await monta(f)
  const elenco = await aperta(f, worker)
  assert.equal(elenco.bot.flatMap((b: any) => [...b.aperte, ...b.chiuse]).some((r: any) => 'chiudibile' in r), false)
  assert.ok(elenco.progetti.flatMap((p: any) => p.aperte).every((r: any) => r.chiudibile === true))
  const g = { paneKey: 'tab:leaf' }
  assert.equal(inUnTerminale(g, { path: '/w' }), true)
  assert.equal(inUnTerminale(g, { path: 'C:\\w' }), true)
  assert.equal(inUnTerminale(g, { path: '/w', _server: 'hub' }), false)
  assert.equal(inUnTerminale({ paneKey: 'structured-agent-session-a:a' }, { path: '/w' }), false)
  assert.equal(inUnTerminale({}, { path: '/w' }), false)
  // Asked anyway, by the key of a chat or of nothing: no command at all.
  f.lanci.length = 0
  for (const chiave of [CHATS.atlas, CHATS.pricing, 'nobody', '', null, { a: 1 }]) assert.equal((await worker.request('regia.chiudi', { chiave })).chiuso, false)
  assert.equal((await worker.request('regia.chiudi')).chiuso, false)
  assert.deepEqual(f.lanci, [])
})

test('a close finds the terminal again in that moment, closes that one once, and the row goes away', async () => {
  const f = finte()
  const { worker } = await monta(f)
  await aperta(f, worker)
  const t = terminali(f, CHATS.web2)
  f.lanci.length = 0
  const si = { chiave: CHATS.web2, conferma: await conferma(worker, CHATS.web2) }
  assert.deepEqual(f.lanci, [])
  const [uno, due] = await Promise.all([worker.request('regia.chiudi', si), worker.request('regia.chiudi', si)])
  assert.deepEqual([uno, due.chiuso], [{ chiuso: true }, false])
  assert.deepEqual(f.lanci, [t.elenco, 'worktree ps --limit 300', t.chiudi])
  const r = righe(await worker.request('regia.chat'))
  assert.equal(CHATS.web2 in r, false)
  assert.equal(CHATS.web1 in r, true)
})

test('nothing is closed when the agent has moved, its terminal is gone or is not the only one, or Orca says no', async () => {
  const f = finte()
  const { worker } = await monta(f)
  await aperta(f, worker)
  const chiudi = () => chiudiDavvero(worker, CHATS.web2)
  // Orca does not list the terminals.
  assert.match((await chiudi()).motivo, /Nothing was closed/)
  const t = terminali(f, CHATS.web2), buona = f.cli[t.elenco]
  f.cli[t.elenco] = { terminals: buona.terminals.slice(0, 1) }
  assert.match((await chiudi()).motivo, /no longer in a terminal/)
  f.cli[t.elenco] = { terminals: [...buona.terminals, buona.terminals[1]] }
  assert.match((await chiudi()).motivo, /no longer in a terminal/)
  f.cli[t.elenco] = { terminals: [{ ...buona.terminals[1], handle: '--all' }] }
  assert.match((await chiudi()).motivo, /no longer in a terminal/)
  // The row on screen is a few seconds old: by now another agent runs in that pane.
  f.cli[t.elenco] = buona
  const ps = f.cli['worktree ps --limit 300']
  f.cli['worktree ps --limit 300'] = JSON.parse(JSON.stringify(ps).replaceAll(CHATS.web2, 'someone-else'))
  assert.match((await chiudi()).motivo, /no longer in a terminal/)
  f.cli['worktree ps --limit 300'] = ps
  assert.deepEqual(chiusure(f), [])
  f.rifiuta.add('terminal close')
  assert.match((await chiudi()).motivo, /Orca did not close it/)
  assert.equal(chiusure(f).length, 1)
  assert.equal(CHATS.web2 in righe(await worker.request('regia.chat')), true)
})

test('when nobody knows how a close ended, the panel says so instead of "Not closed"', async () => {
  const f = finte()
  const { worker } = await monta(f)
  await aperta(f, worker)
  const t = terminali(f, CHATS.web2), lancia = f.dip.lancia
  f.dip.lancia = async (...a) => {
    if (a[1].includes('close')) throw Object.assign(new Error('Command failed'), { killed: true })
    return lancia(...a)
  }
  const r = await chiudiDavvero(worker, CHATS.web2)
  assert.deepEqual([r.chiuso, r.incerto], [false, true])
  assert.ok(f.lanci.includes(t.elenco))
  const { esitoChiusura } = await import('../panel/chat.js'), { impostaLingua } = await import('../panel/testi.js')
  // No reply at all (the panel's own timeout, or a worker that died): the same words.
  for (const x of [r, null, undefined]) assert.match(esitoChiusura(x), /^No answer.*it may have closed/)
  assert.equal(esitoChiusura({ chiuso: true }), 'Terminal closed.')
  assert.equal(esitoChiusura({ chiuso: false, motivo: 'Already closing it.' }), 'Not closed. Already closing it.')
  impostaLingua('zh-CN')
  try {
    assert.ok(!esitoChiusura(null).includes('未关闭') && !/No answer/.test(esitoChiusura(null)))
  } finally {
    impostaLingua('en')
  }
})

test('the page asks before closing: the first click only opens the question, and a chat has no button', async () => {
  const f = finte()
  const { worker } = await monta(f)
  const elenco = await aperta(f, worker), q = await worker.request('regia.quadro')
  const { chat } = await import('../panel/chat.js')
  const agenti = elenco.progetti.flatMap((p: any) => p.aperte)
  const html = chat(q, NOW, { elenco, chatChiuse: elenco.bot.map((b: any) => `b:${b.id}`) })
  assert.deepEqual([...html.matchAll(/data-chat-chiudi="([^"]*)"/g)].map((m) => m[1]).sort(), agenti.map((r: any) => r.chiave).sort())
  assert.equal(html.includes('data-chat-conferma'), false)
  // Until the worker has sent its confirmation there is nothing to confirm with.
  const attende = chat(q, NOW, { elenco, chatDaChiudere: CHATS.web2 })
  assert.ok(/data-chat-conferma="[^"]*"[^>]* disabled/.test(attende) && !/data-k="annulla-chiusura" disabled/.test(attende))
  // The row on screen may be older than what the worker knows: the warning holds if either says it is working.
  assert.equal(attende.includes('is working now, and stops'), false)
  assert.ok(chat(q, NOW, { elenco, chatDaChiudere: CHATS.web2, chatGettone: 'x', chatLavora: true }).includes('is working now, and stops'))
  const chiede = chat(q, NOW, { elenco, chatDaChiudere: CHATS.web1, chatGettone: 'x' })
  assert.equal(/data-chat-conferma="[^"]*"[^>]* disabled/.test(chiede), false)
  assert.deepEqual([...chiede.matchAll(/data-chat-conferma="([^"]*)"/g)].map((m) => m[1]), [CHATS.web1])
  assert.ok(chiede.includes('is working now, and stops'))
  assert.equal(chat(q, NOW, { elenco, chatDaChiudere: CHATS.atlas }).includes('data-chat-conferma'), false)
  assert.equal((chat(q, NOW, { elenco, chatDaChiudere: CHATS.web1, chatGettone: 'x', chatInChiusura: true }).match(/ disabled/g) || []).length, 2)
})

test('no text of a conversation leaves the worker until its box is on: not hidden, not sent', async () => {
  const f = finte()
  for (const w of f.cli['worktree ps --limit 300'].worktrees) for (const a of w.agents) a.lastAssistantMessage = 'SAID by an agent'
  for (const [k, v] of Object.entries<any>(f.cli)) if (k.startsWith('bot chats')) for (const c of v.chats) Object.assign(c, { lastSaid: null, lastAsked: 'ASKED by the owner' })
  const { host, worker } = await monta(f)
  const accendi = (value: unknown) => host.bridge.call('storage.set', { key: CHIAVE_CAMPI, value })
  const niente = async (elenco: any) => {
    assert.ok(Object.keys(righe(elenco)).length > 5)
    assert.equal(/SAID by|ASKED by|"anteprima"/.test(JSON.stringify(elenco)), false)
  }
  await niente(await aperta(f, worker))
  // The other two boxes do not turn it on, and neither does anything but a plain yes.
  for (const v of [{ modello: true, token: true }, { anteprima: 'true' }, { anteprima: 1 }, null]) {
    await accendi(v)
    await niente(await worker.request('regia.chat'))
  }
  await accendi({ anteprima: true })
  const prima = host.callsOf('agent.listSessions').length, r = righe(await worker.request('regia.chat'))
  assert.equal(r[CHATS.web1].anteprima, 'SAID by an agent')
  assert.ok(Object.values(r).some((x: any) => x.anteprima === 'ASKED by the owner'))
  // The text needs neither the history nor a transcript.
  assert.equal(host.callsOf('agent.listSessions').length, prima)
  await accendi({ anteprima: false })
  await niente(await worker.request('regia.chat'))
})

test('what an agent said is in the picture only while the box of the chat text is on, and never in the Queue or in a title', async () => {
  const V = await import('../panel/viste.js'), { conDatiScelti } = await import('../panel/contesto.js')
  const f = finte()
  for (const w of f.cli['worktree ps --limit 300'].worktrees) for (const a of w.agents) Object.assign(a, { programStatus: undefined, activity: { status: 'x', title: 'y' }, lastAssistantMessage: 'SAID by an agent' })
  ;(f.cli['worktree ps --limit 300'].worktrees as any[]).flatMap((w) => w.agents).find((a) => a.orcaSessionId === CHATS.web1).state = 'waiting'
  const { host, worker } = await monta(f)
  const disegni = (q: any) => [V.ufficio(q, NOW, { lista: true }), V.tabellone(q, { aperto: 'lavoro' }), V.tabellone(q, { aperto: 'aspettano' })].join('')
  const senza = (q: any) => assert.equal(/SAID by|"detto"/.test(JSON.stringify(q) + disegni(q)), false)
  // `avanti` answers with the picture of before: the one its round made is asked for after.
  const nuovo = async () => (await avanti(f, worker), worker.request('regia.quadro'))
  // The very first picture, and one with every other box on.
  senza(await worker.request('regia.aggiorna'))
  await host.bridge.call('storage.set', { key: CHIAVE_CAMPI, value: { modello: true, token: true, anteprima: 'true' } })
  senza(await nuovo())
  await host.bridge.call('storage.set', { key: CHIAVE_CAMPI, value: { anteprima: true } })
  const q = await nuovo()
  assert.deepEqual(tuttiGliAgenti(q).filter((a) => a.detto !== 'SAID by an agent' || a.dettaglio), [])
  assert.ok(disegni(q).includes('SAID by an agent'))
  assert.ok(q.attese.some((a: any) => a.origine === 'agente'))
  assert.equal(/SAID by/.test(JSON.stringify({ ...q, progetti: [] })), false)
  // Unticked: gone from the picture on screen at once, then from the next one.
  senza(conDatiScelti(q, { contesto: true, conto: true, anteprima: false }))
  senza(conDatiScelti(q, {}))
  assert.ok(disegni(conDatiScelti(q, { anteprima: true })).includes('SAID by an agent'))
  // The saved choice books a round at once, sooner than the timed one that was waiting.
  const prenotati = f.timer.length, attesa = f.timer.at(-1)!.ms
  await host.bridge.call('storage.set', { key: CHIAVE_CAMPI, value: { anteprima: false } })
  await new Promise((r) => setImmediate(r))
  assert.ok(f.timer.length > prenotati && f.timer.at(-1)!.ms < attesa, `${f.timer.at(-1)!.ms} of ${attesa}`)
  // Until that round the picture kept is the old one: it is sent without the text, also to a refresh that takes too long.
  senza(await worker.request('regia.quadro'))
  const lancia = f.dip.lancia
  let sblocca = () => {}
  const fermo = new Promise<void>((r) => (sblocca = r))
  f.dip.lancia = async (...a) => (await fermo, lancia(...a))
  const primaDi = f.timer.length, lenta = worker.request('regia.aggiorna')
  for (let i = 0; i < 40; i++) await new Promise((r) => setImmediate(r))
  const sveglia = f.timer.slice(primaDi).find((t) => t.ms === ATTESA_TUTTO_MS)
  assert.ok(sveglia, 'the refresh gives up waiting')
  sveglia.fn()
  senza(await lenta)
  sblocca()
  for (let i = 0; i < 40; i++) await new Promise((r) => setImmediate(r))
  senza(await nuovo())
})

test('with a state file that stopped, what an agent said comes along only if its workspace row has it', async () => {
  const { ufficioFermo } = await import('./norma')
  const agente = { nome: 'x', bot: false, stato: 'al lavoro', dettaglio: '', daSecondi: 5, agente: 'Claude Code', scheda: '', terminale: 't1', cartella: '/x', ruolo: '', tocca: [], subAttivi: 0, subConclusi: null }
  const fermo = (detto: object) => ufficioFermo({ aggiornato: NOW, progetti: [{ nome: 'r', schede: [], agenti: [agente] }] } as any, [{ progetto: 'r', nome: 'd', percorso: '/x', bot: null, agenti: [{ tipo: 'claude', stato: 'al lavoro', titolo: 'x', scheda: '', cosaFa: '', da: NOW, worker: false, terminale: 't1', ...detto }] }] as any)[0].agenti[0]
  assert.equal(fermo({ detto: 'SAID' }).detto, 'SAID')
  assert.equal('detto' in fermo({}), false)
})

test('an agent with no session id cannot be closed: its pane may hold another agent by the second click', async () => {
  const f = finte(), t = terminali(f, CHATS.web2), pane = t.a.paneKey
  adessoE(f, CHATS.web2, { orcaSessionId: undefined })
  const { worker } = await monta(f)
  const r = righe(await aperta(f, worker))
  assert.ok(r[pane])
  assert.equal('chiudibile' in r[pane], false)
  f.lanci.length = 0
  // Asked anyway, by its pane: refused, with and without a confirmation.
  for (const x of [{ chiave: pane }, { chiave: pane, conferma: 'x' }, { chiave: pane, conferma: undefined }]) {
    const no = await worker.request('regia.chiudi', x)
    assert.deepEqual([no.chiuso, 'conferma' in no], [false, false])
  }
  assert.deepEqual(f.lanci, [])
  // A pane is no name for an agent that has a session either.
  assert.equal('conferma' in (await worker.request('regia.chiudi', { chiave: righe(await worker.request('regia.chat'))[CHATS.web1].chiave + 'x' })), false)
})

test('one request never closes: the worker wants the confirmation it gave, once, for that agent, within a minute', async () => {
  const f = finte()
  const { worker } = await monta(f)
  await aperta(f, worker)
  const t = terminali(f, CHATS.web2)
  f.lanci.length = 0
  const chiede = (chiave: string, c?: unknown) => worker.request('regia.chiudi', c === undefined ? { chiave } : { chiave, conferma: c })
  const uno = await chiede(CHATS.web2)
  assert.deepEqual([uno.chiuso, uno.lavora, typeof uno.conferma], [false, false, 'string'])
  assert.ok(String(uno.conferma).length >= 32)
  assert.equal((await chiede(CHATS.web1)).lavora, true)
  // Made up, empty, of another type, or given for another agent.
  for (const c of ['made-up', '', null, true, { a: 1 }]) assert.match((await chiede(CHATS.web2, c)).motivo, /Nothing was closed/, JSON.stringify(c))
  assert.match((await chiede(CHATS.web1, uno.conferma)).motivo, /Nothing was closed/)
  // A second question makes the first one void.
  const due = await chiede(CHATS.web2)
  assert.notEqual(due.conferma, uno.conferma)
  assert.match((await chiede(CHATS.web2, uno.conferma)).motivo, /Nothing was closed/)
  // Too late.
  f.ora.adesso += 60_001
  assert.match((await chiede(CHATS.web2, due.conferma)).motivo, /Nothing was closed/)
  assert.deepEqual(f.lanci, [])
  // Used once, even when that close did not work.
  const tre = await conferma(worker, CHATS.web2)
  f.rifiuta.add('terminal close')
  assert.match((await chiede(CHATS.web2, tre)).motivo, /Orca did not close it/)
  f.rifiuta.clear()
  assert.match((await chiede(CHATS.web2, tre)).motivo, /Nothing was closed/)
  assert.equal(chiusure(f).length, 1)
  assert.deepEqual(await chiudiDavvero(worker, CHATS.web2), { chiuso: true })
  assert.deepEqual(chiusure(f), [t.chiudi, t.chiudi])
})

test('nothing is closed when the agent started working, or changed, after the first click', async () => {
  const f = finte()
  const { worker } = await monta(f)
  await aperta(f, worker)
  // Both agents run in the same workspace: its list has the two terminals.
  const uno = terminali(f, CHATS.web1), t = terminali(f, CHATS.web2, f.cli[uno.elenco].terminals.slice(1))
  const prima = f.cli['worktree ps --limit 300'], da = t.a.stateStartedAt
  const dopo = async (chiave: string, cambia: Record<string, unknown>) => {
    f.cli['worktree ps --limit 300'] = prima
    const c = await conferma(worker, chiave)
    adessoE(f, chiave, cambia)
    return worker.request('regia.chiudi', { chiave, conferma: c })
  }
  assert.match((await dopo(CHATS.web2, { state: 'working', stateStartedAt: da + 1 })).motivo, /started working/)
  assert.match((await dopo(CHATS.web2, { state: 'working' })).motivo, /started working/)
  // It was working at the first click: a new turn is not the one the question was about.
  assert.match((await dopo(CHATS.web1, { stateStartedAt: NOW + 1 })).motivo, /started working/)
  assert.match((await dopo(CHATS.web1, { state: 'waiting', stateStartedAt: NOW + 1 })).motivo, /changed/)
  assert.match((await dopo(CHATS.web2, { agentType: 'codex' })).motivo, /changed/)
  assert.match((await dopo(CHATS.web2, { paneKey: 'tab-x:leaf-x' })).motivo, /no longer in a terminal/)
  assert.deepEqual(chiusure(f), [])
  // Working all along, and only its last sign of life is newer: the owner was told, and it closes.
  assert.deepEqual(await dopo(CHATS.web1, { updatedAt: NOW + 5 }), { chiuso: true })
  assert.equal(chiusure(f).length, 1)
})

// ---------- commands for this computer, wherever Orca was started from ----------

test('commands for this computer go to it even with a remote server selected in the environment', () =>
  conCartella(async (cartella) => {
    if (WINDOWS) return
    // A stand-in CLI that picks its computer as the real one does: the option first, then the three variables.
    const cli = join(cartella, 'orca'), diario = join(cartella, 'log')
    const agente = { orcaSessionId: 'web', paneKey: 'tab-1:leaf-1', agentType: 'claude', state: 'done', stateStartedAt: 1, address: 'term_here' }
    const scheda = { path: '/work/api', repo: 'api', displayName: 'main', agents: [agente] }
    const dice: Record<string, unknown> = {
      'worktree ps': { worktrees: [scheda] },
      'terminal list': { terminals: [{ handle: 'term_here', tabId: 'tab-1', leafId: 'leaf-1' }] },
      'terminal close': { closed: true },
      'orchestration send': { sent: true },
      'bot item': { item: { number: 7 } }
    }
    const casi = Object.entries(dice).map(([c, result]) => `"${c}") echo '${JSON.stringify({ ok: true, result })}' ;;`).join('\n')
    writeFileSync(cli, `#!/bin/sh
dove="\${ORCA_ENVIRONMENT:-}\${ORCA_PAIRING_CODE:-}\${ORCA_REMOTE_PAIRING:-}"
case " $* " in *" --environment hub "*) dove=hub ;; esac
echo "$1 $2 @ \${dove:-here}" >> "${diario}"
case "$1 $2" in
${casi}
esac
`, { mode: 0o755 })
    const nomi = ['ORCA_ENVIRONMENT', 'ORCA_PAIRING_CODE', 'ORCA_REMOTE_PAIRING'], com = nomi.map((n) => process.env[n])
    const andati = () => {
      const righe = readFileSync(diario, 'utf8').trim().split('\n')
      rmSync(diario)
      return righe
    }
    nomi.forEach((n) => (process.env[n] = 'elsewhere'))
    try {
      const dip = dipendenzeVere(), bot = BOTS.atlas.id
      // The list; then the close, which finds the terminal, reads the agent again and closes.
      await dip.lancia(cli, argomentiDi('schede'))
      assert.deepEqual(andati(), ['worktree ps @ here'])
      assert.equal(await chiudiTerminaleDi(dip, cli, memoriaCli(), 'web', agenteVisto({ g: agente, w: scheda })), null)
      assert.deepEqual(andati(), ['terminal list @ here', 'worktree ps @ here', 'terminal close @ here'])
      // A choice: the item read right before, and the message.
      const scelta = { bot, numero: 7, oggetto: oggettoScelta(7), corpo: 'yes' }
      await leggiItem(dip, cli, 7)
      assert.equal(await mandaScelta(dip, cli, scelta), null)
      assert.deepEqual(andati(), ['bot item @ here', 'orchestration send @ here'])
      // A paired server is still reached by its name.
      await dip.lancia(cli, argomentiDi('schede', undefined, 'hub'))
      await leggiItem(dip, cli, 7, 'hub')
      assert.equal(await mandaScelta(dip, cli, { ...scelta, server: 'hub' }), null)
      assert.deepEqual(andati(), ['worktree ps @ hub', 'bot item @ hub', 'orchestration send @ hub'])
    } finally {
      nomi.forEach((n, i) => (com[i] === undefined ? delete process.env[n] : (process.env[n] = com[i])))
    }
  }))

// ---------- a preference turned off, and one that is not saved ----------

/** A storage whose every save waits for `via` (or fails, with `via(error)`). `dentro`: what it really holds. */
function lento(dentro: any) {
  const attese: ((errore?: Error) => void)[] = [], cambi: ((c: any) => void)[] = []
  const st = {
    dentro,
    storage: {
      get: async () => st.dentro,
      set: (_k: string, v: any) => new Promise<void>((ok, no) => void attese.push((errore) => (errore ? no(errore) : ((st.dentro = v), ok())))),
      onDidChange: (fn: (c: any) => void) => void cambi.push(fn)
    },
    via: async (errore?: Error) => {
      attese.shift()!(errore)
      await quiete()
    },
    altrove: async (v: any) => {
      st.dentro = v
      for (const fn of cambi) fn({ key: undefined })
      await quiete()
    }
  }
  return st
}
/** The two sections of [ prefs ] made of boxes. */
const sezioniPrefs = async () => ({ ...(await import('../panel/chat.js')), ...(await import('../panel/contesto.js')) })
const quiete = () => new Promise((r) => setTimeout(r, 0))
const spunta = (sezione: any, pref: string, checked: boolean) => sezione.cambia({ dataset: { pref }, checked })
const accesa = (sezione: any, pref: string) => new RegExp(` checked data-pref="${pref}"`).test(sezione.disegna())

test('a preview turned off goes at once, and neither a late reply nor one of before the change brings it back', async () => {
  const { sezioneChat, tieniRighe, chat } = await import('../panel/chat.js')
  const f = finte(), { worker } = await monta(f, { [CHIAVE_CAMPI]: { anteprima: true } })
  const conTesto = await aperta(f, worker), q = await worker.request('regia.quadro')
  const st = lento({ anteprima: true })
  let righeTenute: any
  const { sezione, visti } = await sezioneChat({ storage: st.storage, cambiate: () => righeTenute.scelta() })
  const risposte: ((r: any) => void)[] = []
  righeTenute = tieniRighe({ chiedi: () => new Promise((ok) => void risposte.push(ok)), vedi: () => ({ ...visti(), conto: true }) })
  const testi = () => chat(q, NOW, { elenco: righeTenute.righe() }).split('class="ch-a"').length - 1
  const chiede = () => [righeTenute.carica(), risposte.shift()!] as const
  const [prima, risponde] = chiede()
  risponde(conTesto)
  assert.equal(await prima, true)
  assert.ok(testi() > 0)

  // Asked before the click, answered after: it is dropped. While the save is on its way a new reply still has the text.
  const [vecchia, rispondeTardi] = chiede()
  spunta(sezione, 'chat-anteprima', false)
  assert.equal(testi(), 0)
  rispondeTardi(conTesto)
  assert.equal(await vecchia, false)
  const [intanto, rispondeIntanto] = chiede()
  rispondeIntanto(conTesto)
  assert.equal(await intanto, true)
  assert.equal(testi(), 0)
  assert.equal(JSON.stringify(righeTenute.righe()).includes('"anteprima"'), false)
  await quiete()
  await st.via()
  assert.deepEqual(st.dentro, { modello: false, token: false, anteprima: false })
  assert.equal(testi(), 0)

  // Two replies in the wrong order: the newer one stays.
  const a = chiede(), b = chiede()
  b[1]({ ...conTesto, bot: [] })
  assert.equal(await b[0], true)
  a[1](conTesto)
  assert.equal(await a[0], false)
  assert.equal(righeTenute.righe().bot.length, 0)
})

test('a storage event that waits behind a save does not undo what was turned off after it', async () => {
  const { sezioneChat, sezioneAgenti } = await sezioniPrefs()
  for (const [monta1, campo, pref, altra] of [[sezioneChat, 'anteprima', 'chat-anteprima', 'chat-modello'], [sezioneAgenti, 'conto', 'agenti-conto', 'agenti-contesto']] as any[]) {
    const st = lento({ [campo]: true }), visto: unknown[] = []
    const { sezione, visti } = await monta1({ storage: st.storage, cambiate: (daFuori?: boolean) => visto.push([visti()[campo], daFuori === true]) })
    // The first save is on its way, the event queues behind it, then the click that turns the field off.
    spunta(sezione, altra, true)
    await st.altrove(st.dentro)
    spunta(sezione, pref, false)
    assert.deepEqual([visti()[campo], visto.length], [false, 2])
    // Now the storage holds the first save, where the field is still on: the event is of before the click.
    await st.via()
    assert.equal(st.dentro[campo], true)
    assert.deepEqual([visti()[campo], accesa(sezione, pref), visto.length], [false, false, 2])
    await st.via()
    assert.deepEqual([st.dentro[campo], visti()[campo], accesa(sezione, pref), accesa(sezione, altra)], [false, false, false, true])
    assert.deepEqual(visto, [[true, false], [false, false], [false, false]])
    // A choice made elsewhere with nothing on its way still arrives.
    await st.altrove({ [campo]: true })
    assert.deepEqual([visti()[campo], visto.at(-1)], [true, [true, true]])
  }
})

test('a storage event that a click has overtaken reads nothing and changes nothing', async () => {
  const { sezioneChat, sezioneAgenti } = await sezioniPrefs()
  for (const [monta1, campo, pref, altra, prefAltra] of [[sezioneChat, 'anteprima', 'chat-anteprima', 'modello', 'chat-modello'], [sezioneAgenti, 'conto', 'agenti-conto', 'contesto', 'agenti-contesto']] as any[]) {
    const st = lento({ [campo]: true, [altra]: true }), letture: { ok: (v: any) => void; no: (e: Error) => void }[] = []
    let lette = 0
    const get = st.storage.get
    st.storage.get = () => (lette++, get())
    const { sezione, visti } = await monta1({ storage: st.storage, cambiate: () => {} })
    const stato = () => [visti()[campo], accesa(sezione, pref), visti()[altra], accesa(sezione, prefAltra)]
    assert.deepEqual([stato(), lette], [[true, true, true, true], 1])

    // Overtaken while it waits behind a save. The two reads more are those of the two saves, one each: the event makes none.
    spunta(sezione, prefAltra, true)
    await st.altrove(st.dentro)
    spunta(sezione, pref, false)
    await quiete()
    await st.via()
    assert.deepEqual([stato(), lette], [[false, false, true, true], 3])
    await st.via()
    assert.deepEqual([stato(), lette, st.dentro[campo]], [[false, false, true, true], 3, false])

    // Overtaken while it reads, by a read that gets no answer: the save does not wait for it, and its late answer is dropped.
    await st.altrove({ [campo]: true, [altra]: true })
    assert.deepEqual([stato(), lette], [[true, true, true, true], 4])
    const contate = st.storage.get, appese = () => (lette++, new Promise((ok, no) => void letture.push({ ok, no })))
    st.storage.get = appese
    await st.altrove(st.dentro)
    assert.equal(lette, 5)
    st.storage.get = contate
    spunta(sezione, pref, false)
    await quiete()
    await st.via()
    assert.deepEqual([st.dentro[campo], stato()], [false, [false, false, true, true]])
    letture.shift()!.no(new Error('timeout'))
    await quiete()
    assert.deepEqual(stato(), [false, false, true, true])

    st.storage.get = appese
    // Two events: only the answer to the newer one counts, whichever comes last.
    await st.altrove(st.dentro)
    await st.altrove(st.dentro)
    letture[1].ok({ [campo]: false, [altra]: false })
    await quiete()
    letture[0].ok({ [campo]: true, [altra]: true })
    await quiete()
    assert.deepEqual([stato(), lette], [[false, false, false, false], 8])
  }
})

test('a preference that is not saved goes back to what is saved, and says so; until then what was turned off stays hidden', async () => {
  const { sezioneChat, sezioneAgenti } = await sezioniPrefs()
  for (const [monta1, campo, pref] of [[sezioneChat, 'anteprima', 'chat-anteprima'], [sezioneAgenti, 'conto', 'agenti-conto'], [sezioneAgenti, 'contesto', 'agenti-contesto']] as any[]) {
    const st = lento({ [campo]: true }), detti: string[] = []
    let volte = 0
    const { sezione, visti } = await monta1({ storage: st.storage, cambiate: () => volte++, fallita: (m: string) => detti.push(m) })
    assert.equal(visti()[campo], true)
    spunta(sezione, pref, false)
    assert.deepEqual([visti()[campo], accesa(sezione, pref), volte], [false, false, 1])
    await quiete()
    await st.via(new Error('disk full'))
    assert.deepEqual([visti()[campo], accesa(sezione, pref), detti, volte], [true, true, ['disk full'], 2])
    // Turning it on: nothing shows before it is saved, and nothing is left ticked if it is not.
    await st.altrove({})
    assert.deepEqual([visti()[campo], accesa(sezione, pref)], [false, false])
    spunta(sezione, pref, true)
    assert.equal(visti()[campo], false)
    await quiete()
    await st.via(new Error('disk full'))
    assert.deepEqual([visti()[campo], accesa(sezione, pref), detti.length], [false, false, 2])
    // Off and on again in a hurry, the first save failing: the last click decides, and there is nothing to report.
    spunta(sezione, pref, true)
    spunta(sezione, pref, false)
    await quiete()
    await st.via(new Error('busy'))
    await st.via()
    assert.deepEqual([st.dentro[campo], visti()[campo], accesa(sezione, pref), detti.length], [false, false, false, 2])
  }
})

test('a box ticked in one window does not turn back on one just unticked in another', async () => {
  const { sezioneChat, sezioneAgenti } = await sezioniPrefs()
  for (const [monta1, campo, pref, altra, prefAltra] of [[sezioneChat, 'anteprima', 'chat-anteprima', 'modello', 'chat-modello'], [sezioneAgenti, 'conto', 'agenti-conto', 'contesto', 'agenti-contesto']] as any[]) {
    const nuova = async (dentro: any) => {
      const st = lento(dentro), visto: boolean[] = [], detti: string[] = []
      const { sezione, visti } = await monta1({ storage: st.storage, cambiate: (daFuori?: boolean) => visto.push(daFuori === true), fallita: (m: string) => detti.push(m), pazienza: 20 })
      const stato = () => [st.dentro[campo], visti()[campo], accesa(sezione, pref), st.dentro[altra], visti()[altra], accesa(sezione, prefAltra)]
      return { st, sezione, visto, detti, stato }
    }
    // Changed in the other window (`st.dentro`), and this one has not heard of it when the other box is clicked.
    const a = await nuova({ [campo]: true, [altra]: false })
    a.st.dentro = { [campo]: false, [altra]: false }
    spunta(a.sezione, prefAltra, true)
    await quiete()
    await a.st.via()
    assert.deepEqual(a.stato(), [false, false, false, true, true, true])
    // The boxes on screen are drawn again, as for any change made elsewhere.
    assert.deepEqual([a.visto, a.detti], [[false, true], []])

    // Changed there between two clicks here: the second save does not repeat the first one's box.
    const b = await nuova({ [campo]: false, [altra]: false })
    spunta(b.sezione, pref, true)
    spunta(b.sezione, prefAltra, true)
    await quiete()
    const get = b.st.storage.get
    b.st.storage.get = async () => ((b.st.dentro = { ...b.st.dentro, [campo]: false }), b.st.dentro)
    await b.st.via()
    b.st.storage.get = get
    await b.st.via()
    assert.deepEqual(b.stato(), [false, false, false, true, true, true])

    // A failed save followed by a good one: both clicks of this window are kept.
    const c = await nuova({ [campo]: true, [altra]: false })
    spunta(c.sezione, pref, false)
    spunta(c.sezione, prefAltra, true)
    await quiete()
    await c.st.via(new Error('busy'))
    await c.st.via()
    assert.deepEqual([c.stato(), c.detti], [[false, false, false, true, true, true], []])

    // A failed save that nothing follows is over, and was reported: a later click does not repeat it.
    for (const acceso of [true, false]) {
      const d = await nuova({ [campo]: !acceso, [altra]: false })
      spunta(d.sezione, pref, acceso)
      await quiete()
      await d.st.via(new Error('disk full'))
      spunta(d.sezione, prefAltra, true)
      await quiete()
      await d.st.via()
      assert.deepEqual([d.stato(), d.detti], [[!acceso, !acceso, !acceso, true, true, true], ['disk full']])
    }

    // A box ticked here whose save fails, then turned on and off in the other window: the next save does not bring it back, and says so.
    const e = await nuova({ [campo]: false, [altra]: false })
    spunta(e.sezione, pref, true)
    spunta(e.sezione, prefAltra, true)
    await quiete()
    e.st.dentro = { [campo]: false, [altra]: false }
    await e.st.via(new Error('busy'))
    await e.st.via()
    assert.deepEqual([e.stato(), e.detti], [[false, false, false, true, true, true], ['busy']])

    // A storage that refuses the read, or does not answer it: nothing is written from what this window remembers, and it says so.
    for (const [get, motivo] of [[() => Promise.reject(new Error('gone')), 'gone'], [() => new Promise<never>(() => {}), 'storage timeout']] as [() => Promise<never>, string][]) {
      const f = await nuova({ [campo]: true, [altra]: false }), prima = f.st.storage.get
      f.st.dentro = { [campo]: false, [altra]: false }
      f.st.storage.get = get
      spunta(f.sezione, prefAltra, true)
      await new Promise((r) => setTimeout(r, 80))
      assert.deepEqual([f.st.dentro, f.detti], [{ [campo]: false, [altra]: false }, [motivo]])
      // What was on here may be off by now: nothing stays on screen.
      assert.deepEqual(f.stato(), [false, false, false, false, false, false])
      // The same for a change made elsewhere that cannot be read, with no click.
      f.st.storage.get = prima
      await f.st.altrove({ [campo]: true, [altra]: true })
      assert.deepEqual(f.stato(), [true, true, true, true, true, true])
      f.st.dentro = { [campo]: false, [altra]: false }
      f.st.storage.get = get
      await f.st.altrove(f.st.dentro)
      await new Promise((r) => setTimeout(r, 40))
      assert.deepEqual([f.stato(), f.visto.at(-1)], [[false, false, false, false, false, false], true])
      // And for that change overtaken by a click while it is being read.
      f.st.storage.get = prima
      await f.st.altrove({ [campo]: true, [altra]: false })
      f.st.storage.get = get
      await f.st.altrove({ [campo]: false, [altra]: false })
      spunta(f.sezione, prefAltra, true)
      await new Promise((r) => setTimeout(r, 80))
      assert.deepEqual([f.stato(), f.detti], [[false, false, false, false, false, false], [motivo, motivo]])
      // Once it answers again, a click is saved.
      f.st.storage.get = prima
      spunta(f.sezione, prefAltra, true)
      await quiete()
      await f.st.via()
      assert.deepEqual([f.stato(), f.detti.length], [[false, false, false, true, true, true], 2])
    }
  }
})

test('a save that fails, with a storage that then cannot be read again, does not bring back what another window turned off', async () => {
  const { sezioneChat, sezioneAgenti } = await sezioniPrefs()
  const mute: [string, () => Promise<never>, string][] = [['refused', () => Promise.reject(new Error('gone')), 'gone'], ['no answer', () => new Promise<never>(() => {}), 'storage timeout']]
  for (const [monta1, campo, pref, altra, prefAltra] of [[sezioneChat, 'anteprima', 'chat-anteprima', 'modello', 'chat-modello'], [sezioneAgenti, 'conto', 'agenti-conto', 'contesto', 'agenti-contesto']] as any[]) {
    for (const [come, muta, motivo] of mute) {
      for (const inCoda of [true, false]) {
        const caso = `${campo}, ${come}, ${inCoda ? 'a click queued' : 'no click queued'}`
        const st = lento({ [campo]: true, [altra]: false }), detti: string[] = []
        // What the boxes look like each time the panel is told to draw again.
        const disegnate: boolean[][] = []
        const { sezione, visti } = await monta1({ storage: st.storage, cambiate: () => disegnate.push([visti()[campo], accesa(sezione, pref)]), fallita: (m: string) => detti.push(m), pazienza: 20 })
        const stato = () => [visti()[campo], accesa(sezione, pref), visti()[altra], accesa(sezione, prefAltra)]
        assert.deepEqual(stato(), [true, true, false, false], caso)

        // Turned off in the other window, and this one has not heard of it. Its first save reads that, then nothing can be read.
        st.dentro = { [campo]: false, [altra]: false }
        const { get, set } = st.storage
        let lette = 0
        // The value of that box in each write asked of the storage.
        const scritte: boolean[] = []
        st.storage.get = () => (lette++ ? muta() : get())
        st.storage.set = (k, v) => (scritte.push(v[campo]), set(k, v))
        spunta(sezione, prefAltra, true)
        if (inCoda) spunta(sezione, prefAltra, false)
        await quiete()
        await st.via(new Error('disk full'))
        // Longer than the reads that do not answer: the one after the failure and, with a click queued, the two of its save.
        await new Promise((r) => setTimeout(r, 80))
        // A queued click cannot read either: it writes nothing, not even what this window remembers.
        assert.deepEqual([st.dentro, scritte], [{ [campo]: false, [altra]: false }, [false]], caso)
        assert.deepEqual(stato(), [false, false, false, false], caso)
        assert.deepEqual(disegnate.at(-1), [false, false], caso)
        // Said once, by the last save.
        assert.equal(lette, inCoda ? 4 : 2, caso)
        assert.deepEqual(detti, [inCoda ? motivo : 'disk full'], caso)
      }
    }
  }
})

test('context and accounts turned off leave the picture on screen at once, as in one made with them off', async () => {
  const { conDatiScelti } = await import('../panel/contesto.js')
  const quadro = async (vuole: any) => {
    const f = finte()
    conConti(f)
    const { worker } = await monta(f, { [CHIAVE_AGENTI]: vuole }, { 'agent.listSessions': demoSessioni(NOW) })
    await aperta(f, worker)
    return avanti(f, worker)
  }
  const pieno = await quadro({ contesto: true, conto: true })
  assert.ok(/"ctxDa"/.test(JSON.stringify(pieno)) && JSON.stringify(pieno).includes('demo.one@example.com'))
  for (const vedi of [{ contesto: false, conto: false }, { contesto: true, conto: false }, { contesto: false, conto: true }]) {
    const atteso = await quadro(vedi), avuto = conDatiScelti(pieno, vedi)
    for (const k of ['bot', 'progetti', 'ufficio', 'fonti']) assert.deepEqual(avuto[k], atteso[k], `${k} ${JSON.stringify(vedi)}`)
  }
  assert.equal(conDatiScelti(pieno, { contesto: true, conto: true, anteprima: true }), pieno)
  // The box of the text takes away neither.
  assert.deepEqual(conDatiScelti(pieno, { contesto: true, conto: true, anteprima: false }), pieno)
})

test('the panel draws the rows and the picture only through what the prefs allow now, and reports a failed save', () => {
  const regia = readFileSync(new URL('../panel/regia.js', import.meta.url), 'utf8')
  assert.equal(regia.split("request('regia.chat')").length - 1, 1)
  assert.match(regia, /CHAT\.tieniRighe\(\{ chiedi: \(\) => api\.plugin\.request\('regia\.chat'\), vedi: campiVisti \}\)/)
  assert.match(regia, /disegnaQuadro\(V\.nellaLingua\(conDatiScelti\(quadro, campiVisti\(\)\)\)/)
  for (const s of ['CHAT.sezioneChat', 'sezioneAgenti']) assert.ok(regia.includes(`await ${s}({ storage: api.storage, cambiate: campiCambiati, fallita: nonSalvata })`), s)
  assert.match(regia, /function nonSalvata\(motivo\) \{\n {2}avviso\(T\.prefs\.failed\(/)
})

test('on a narrow idle card the reason of a missing account leaves room for the dot, or its start is cut off', () => {
  const css = readFileSync(new URL('../panel/regia.css', import.meta.url), 'utf8')
  assert.match(css, /\.carta\.ferma \.stat \{ --sep: 18px;[^}]*clip-path: inset\(0 0 0 var\(--sep\)\)/)
  assert.match(css, /\.carta\.ferma \.stat \.di-conto \.v \{ max-width: calc\(100% - var\(--sep\)\); \}/)
})
