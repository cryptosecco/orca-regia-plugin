// Bot chat tabs: the chooser reads only the open tabs of the bot's Bots home, the explicit CLI builder
// validates both bot and chat, and the panel exposes the chooser only when there is something to choose.
import { assert, test } from 'orca/testing'
import { HOME } from '../demo/demo.mjs'
import { argomentiApriChatBot, argomentiDi } from './fonti'
import { componi, normaCli } from './norma'
import { NEUTRE } from './opzioni'

const NOW = Date.UTC(2026, 5, 10, 12, 0, 0)
const CHAT = '49df02fd-0d0b-4c65-8b71-5f0304d6444f'
const SERVER = { name: 'hub', on: 'hub' }

function quadroChat(agenti: any[], chats: any[] = [], altreSchede: any[] = []) {
  const parte = normaCli(
    {
      bots: [{ id: 'bot-atlas', name: 'Atlas', agent: 'claude', server: SERVER }],
      perBot: { 'bot-atlas': { item: { items: [] }, lavori: { workspaces: [] }, chat: { chats } } },
      schede: [
        {
          workspaceKind: 'folder-workspace',
          worktreeId: 'folder:casa',
          repo: 'Bots',
          displayName: 'Atlas',
          path: '/home/demo-server/.orca/bots/atlas',
          bot: 'Atlas',
          botHome: true,
          _server: 'hub',
          agents: agenti
        },
        ...altreSchede
      ],
      automazioni: [],
      posta: []
    },
    HOME
  )
  return componi({ adesso: NOW, cli: { parte, quando: NOW, errore: null }, motore: { parte: null, errore: null }, motoreSpento: true, api: { workspaces: null }, botInArrivo: [], casa: HOME, opzioni: NEUTRE })
}

test('opening a specific bot chat has its own validated builder and is never part of a read command', () => {
  assert.deepEqual(argomentiApriChatBot(CHAT, 'mac-work'), ['bot', 'chats', 'open', `--chat=${CHAT}`, '--bot=mac-work', '--focus', '--json'])
  assert.deepEqual(argomentiApriChatBot(CHAT, 'mac-work', { server: 'hub' }), ['bot', 'chats', 'open', `--chat=${CHAT}`, '--bot=mac-work', '--focus', '--environment', 'hub', '--json'])
  assert.deepEqual(argomentiApriChatBot(CHAT, 'mac-work', { focus: false }), ['bot', 'chats', 'open', `--chat=${CHAT}`, '--bot=mac-work', '--json'])
  assert.deepEqual(argomentiApriChatBot(CHAT, 'mac-work', { riapri: true }), ['bot', 'chats', 'open', `--chat=${CHAT}`, '--bot=mac-work', '--json'])

  for (const x of ['', '-x', 'chat id', 'chat;rm', 'x'.repeat(122)]) assert.throws(() => argomentiApriChatBot(x, 'mac-work'), /invalid bot chat id/)
  for (const x of ['', '   ', '-bot', '\u0001bot', 'x'.repeat(162)]) assert.throws(() => argomentiApriChatBot(CHAT, x), /invalid bot name/)
  for (const x of ['local', ' hub', '--x', 'x\ny']) assert.throws(() => argomentiApriChatBot(CHAT, 'mac-work', { server: x }), /invalid server name/)
  for (const c of ['apriChatBot', 'riapriChatBot'] as const) assert.throws(() => argomentiDi(c), /explicit action builder/)
})

test('open chat tabs come only from listed agents in the bot home, Home first and titled from the chat list', () => {
  const q = quadroChat(
    [
      { orcaSessionId: 'chat-old', address: 'orca_session_id:chat-old', state: 'done', activity: { listed: false, title: 'Old chat' } },
      { orcaSessionId: 'chat-other', address: 'orca_session_id:chat-other', state: 'done', activity: { listed: true, status: 'waiting', title: 'Activity title' } },
      { orcaSessionId: 'chat-child', address: 'orca_session_id:chat-child', state: 'working', activity: { listed: true, childOf: 'parent' } },
      { orcaSessionId: 'chat-folded', address: 'orca_session_id:chat-folded', state: 'working', activity: { listed: true, foldedChild: true } },
      { address: 'orca_session_id:chat-addr', conversationName: 'Conversation title', state: 'done', activity: { listed: true, status: 'done' } },
      { orcaSessionId: 'chat-home', address: 'orca_session_id:chat-home', state: 'done', activity: { listed: true, status: 'working', title: 'Activity Home' } }
    ],
    [
      { id: 'chat-other', title: 'Other title from chats', closed: false, home: false },
      { id: 'chat-home', title: 'Home', closed: false, home: true }
    ],
    [
      {
        workspaceKind: 'worktree',
        worktreeId: 'wt_other',
        repo: 'alpha',
        displayName: 'alpha',
        path: '/home/demo-server/alpha',
        bot: 'Atlas',
        _server: 'hub',
        agents: [{ orcaSessionId: 'chat-row', address: 'orca_session_id:chat-row', state: 'working', activity: { listed: true, title: 'Not a home tab' } }]
      }
    ]
  )
  const bot = q.bot.find((b: any) => b.id === 'bot-atlas')
  assert.ok(bot)
  assert.deepEqual(bot.chatTabs, [
    { id: 'chat-home', titolo: 'Home', home: true, stato: 'al lavoro' },
    { id: 'chat-other', titolo: 'Other title from chats', home: false, stato: 'aspetta te' },
    { id: 'chat-addr', titolo: 'Conversation title', home: false, stato: 'finito' }
  ])
  assert.equal(bot.chatTabs.some((t: any) => t.id === 'chat-old' || t.id === 'chat-child' || t.id === 'chat-folded' || t.id === 'chat-row'), false)

  const senzaTab = quadroChat([{ orcaSessionId: 'chat-old', state: 'done', activity: { listed: false } }])
  const senzaBot = senzaTab.bot.find((b: any) => b.id === 'bot-atlas')
  assert.ok(senzaBot)
  assert.equal('chatTabs' in senzaBot, false)
})

test('the panel offers a chooser only for a bot with more than one open tab and keeps direct targets unchanged', async () => {
  const V = await import('../panel/viste.js')
  const q = quadroChat(
    [
      { orcaSessionId: 'chat-home', state: 'done', activity: { listed: true, title: 'Home' } },
      { orcaSessionId: 'chat-other', state: 'done', activity: { listed: true, title: 'Other title' } }
    ],
    [
      { id: 'chat-home', title: 'Home', home: true },
      { id: 'chat-other', title: 'Other title', home: false }
    ]
  )
  const bot = q.bot.find((b: any) => b.id === 'bot-atlas')
  assert.equal(V.haSceltaChat(bot), true)
  assert.equal(V.azScegliChat(bot), ' data-chat-scelta="bot-atlas" aria-haspopup="menu" aria-expanded="false"')
  assert.deepEqual(V.bersaglioChat(bot, 'chat-other'), { percorso: null, terminale: null, server: 'hub', bot: 'bot-atlas', chat: 'chat-other' })
  assert.deepEqual(V.chatDi(bot), { percorso: '/home/demo-server/.orca/bots/atlas', terminale: null, server: 'hub', bot: 'bot-atlas' })
  const f = V.flusso(q, NOW)
  assert.ok(V.haSceltaChat(f.orchestratore) || f.bot.some((b: any) => V.haSceltaChat(b)))

  const html = V.panoramica(q, NOW, {})
  assert.ok(html.includes('class="collega chat" data-apri="'))
  assert.ok(html.includes('data-chat-scelta="bot-atlas" aria-haspopup="menu" aria-expanded="false"'))
  const bottone = /class="collega chat" data-apri="([^"]*)" data-chat-scelta="bot-atlas"/.exec(html)
  assert.ok(bottone?.[1])
  assert.deepEqual(JSON.parse(bottone[1].replace(/&quot;/g, '"')), { percorso: '/home/demo-server/.orca/bots/atlas', terminale: null, server: 'hub', bot: 'bot-atlas' })

  const uno = quadroChat([{ orcaSessionId: 'chat-home', state: 'done', activity: { listed: true, title: 'Home' } }], [{ id: 'chat-home', title: 'Home', home: true }])
  const botUno = uno.bot.find((b: any) => b.id === 'bot-atlas')
  assert.equal(V.haSceltaChat(botUno), false)
  assert.equal(V.azScegliChat(botUno), '')
  assert.equal(V.panoramica(uno, NOW, {}).includes('data-chat-scelta'), false)
})
