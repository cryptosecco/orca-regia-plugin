// The text table of the panel: every sentence, label, tooltip and status word a person reads lives
// here, in English, the base language. The views (viste.js) and the glue (regia.js) take all their text from `T`.
// A language is another object with the same keys (strings, or functions that return strings when the text holds
// values): Simplified Chinese is in testi.zh.js. A key a language does not have falls back to English.
// `T` is one object for the whole panel and `impostaLingua` refills it in place, so a module that keeps `T` or one of
// its sections (`const G = T.gerarchia`) reads the new language at its next use, with no reload. A module must not
// keep a single string of it in a constant, though: a string does not change by itself.
// Plural pairs are `[one, many]`, used as `plurale(n, ...T.n.agent)`.
import { EDIZIONE } from './edizione.js'
import { ZH } from './testi.zh.js'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// The hover box marks the line that says what a click does with this prefix (regia.js styles it).
const CLICK = 'click: '

const TESTI = {
  click: CLICK,
  openInOrca: 'Open in Orca',
  who: 'Who hands work to whom',
  howToRead: 'how to read this',

  // Nouns with a singular and a plural form.
  n: {
    agent: ['agent', 'agents'],
    agentIs: ['agent is', 'agents are'],
    taskIs: ['task is', 'tasks are'],
    moreAgent: ['more agent', 'more agents'],
    moreWorker: ['more worker', 'more workers'],
    overlap: ['overlap', 'overlaps'],
    handoff: ['handoff', 'handoffs'],
    message: ['message', 'messages'],
    messageToday: ['message today', 'messages today'],
    openItem: ['open item', 'open items'],
    idleTab: ['idle tab', 'idle tabs'],
    tab: ['tab', 'tabs'],
    subAgent: ['sub-agent', 'sub-agents'],
    otherBot: ['other bot', 'other bots'],
    worker: ['worker', 'workers'],
    room: ['room', 'rooms'],
    subAgentWorking: ['sub-agent working', 'sub-agents working'],
    automationOff: ['automation off', 'automations off'],
    providerAgent: (nome) => [`${nome} agent`, `${nome} agents`]
  },

  // Time.
  tempo: {
    unit: { s: ' s', min: ' min', h: ' h', d: ' d' },
    ago: (d) => `${d} ago`,
    in: (d) => `in ${d}`,
    late: 'late',
    forDur: (d) => ` for ${d}`,
    // A day of the year: `mese` counts from 0; `anno` only when it must be said.
    date: (giorno, mese, anno) => `${giorno} ${MONTHS[mese]}${anno ? ` ${anno}` : ''}`,
    everyDayAt: (hm) => `every day at ${hm}`,
    onDemand: 'on demand'
  },

  // Status words (the views keep the Italian keys; these are what is shown).
  stato: {
    working: 'working',
    waitingOnYou: 'waiting on you',
    forYou: 'for you',
    // Two states at once: who has something waiting on you and is working meanwhile.
    both: (lavora, aspetta) => `${lavora} · ${aspetta}`,
    subAgentsBusy: 'sub-agents busy',
    done: 'done',
    error: 'error',
    idle: 'idle',
    planned: 'planned',
    inProgress: 'in progress',
    closed: 'closed',
    blocked: 'blocked',
    snoozed: 'snoozed',
    paused: 'paused',
    listening: 'listening',
    workersBusy: 'workers busy',
    comingSoon: 'coming soon',
    failed: 'failed',
    failing: 'failing',
    open: 'open'
  },

  // Header: silent while everything arrives; a line shows only when a source is down.
  fonti: {
    // A paired server picked in the «Paired servers» menu that is not answering.
    serverSilent: (server) => `Server ${server} is not answering: what it holds is the last data read`,
    botsCliStale: (ago) => `Bots: the CLI is not answering, data from ${ago}`,
    botsCliDown: 'Bots: the Orca CLI is not answering',
    botsPartial: (ago, secondi) => `Bots: the last full list, read ${ago}. Orca's bot list, which also asks the paired servers, did not answer in ${secondi} s`,
    botsCliOnlyState: 'Bots: the CLI is not answering, only what the state file knows',
    notUpdating: (ago) => `Not updating: last data from ${ago}`
  },

  // The optional state file was asked for and has stopped being updated. None of this is ever shown to
  // someone who set no state file.
  fermo: {
    title: 'State file stopped',
    since: (dur, hm) => `for ${dur} · last data ${hm}`,
    noData: 'it cannot be read',
    lastWithCli: 'Sub-agents, context and cache show its last data, marked “not updated”. States come from the Orca CLI. No overlaps.',
    lastOnly: 'Everything in the Office is its last data, marked “not updated”. No overlaps.',
    without: {
      cli: 'States come from the Orca CLI, with the model of orchestration workers: effort, context, cache and sub-agents are missing. No overlaps.',
      api: 'States come from Orca: no context, sub-agents or overlaps.',
      motore: 'No context or overlaps.',
      niente: 'No data on the agents: no context, sub-agents or overlaps.'
    },
    restart: 'Restart the program that writes the file set in the plugin’s “State file” setting, or clear that setting.',
    notUpdated: 'not updated',
    notUpdatedSince: (hm) => `not updated since ${hm}`,
    lastValue: 'The state file has stopped: this is the last value it carried',
    wasWorking: 'not updated: it was working when the state file stopped',
    subsThen: (x) => `${x} when the state file stopped`,
    avatar: (stato, hm) => `State file stopped: ${stato ? 'state, ' : ''}context and sub-agents not updated since ${hm}`
  },

  // The scoreboard on top of every view, and the line at the bottom.
  tabellone: {
    clearFilter: ' (click to clear the filter)',
    ofWorking: (n, di) => `${n} of ${di} working now`,
    working: 'working',
    waiting: 'waiting',
    errors: 'errors',
    areWaiting: (x) => `${x} waiting on you`,
    inError: (x) => `${x} in error`,
    other: 'other',
    openChat: 'Open its chat',
    openTerminal: 'Open its terminal',
    noDetail: 'no detail',
    clearOffice: 'clear the Office filter ✕',
    showInOffice: 'show in Office ›',
    moreInOffice: (n) => `and ${n} more in the Office`
  },
  piede: {
    toDecide: (n) => `${n} to decide`,
    today: (n) => `${n} today`,
    nothing: 'nothing to decide',
    goTo: (laCoda) => `Go to ${laCoda}`,
    working: (n) => `${n} working`
  },
  schede: { overview: 'Overview', chats: 'Chats', queue: 'Queue', flows: 'Flows', office: 'Office', overlaps: 'Overlaps', hierarchy: 'Hierarchy' },

  // Agent statistics (model, effort, context, cache, sub-agents).
  stat: {
    noData: 'No data: nothing is made up',
    missing: '— missing',
    model: 'model',
    effort: 'effort',
    context: 'context',
    cache: 'cache',
    subAgents: 'sub-agents',
    // One sub-agent at work whose kind the state file does not say, and how many more are at work than the lines shown.
    subAgent: 'sub-agent',
    subMore: (n) => `+${n} more`,
    agent: 'agent',
    session: 'session',
    of: (w) => `of ${w}`,
    contextUsed: (usati, finestra) => `Context used: ${usati} of ${finestra} tokens`,
    expiresIn: 'expires in ',
    cold: 'cold',
    missingList: (lista) => `missing: ${lista}`
  },

  // Hover box lines (the ones that start with CLICK say what a click does).
  hover: {
    itsTerminal: CLICK + 'its terminal in Orca',
    itsCard: CLICK + 'its card',
    workerTerminal: CLICK + 'the worker\'s terminal in Orca',
    queueView: CLICK + 'the Queue view',
    officeView: CLICK + 'the Office view',
    officeViewWaiting: CLICK + 'the Office view, on who is waiting',
    botChat: (nome, chat) => `${CLICK}${nome}'s ${chat ? 'chat in Orca' : 'card'}`,
    toYou: (nome) => `${nome} → YOU`,
    tasksWaitingAnswer: (x) => `${x} waiting on your answer`,
    inQueueOverall: (n) => `${n} in the queue overall`,
    youTo: (lead) => `YOU → ${lead}`,
    nothingWaitingQueue: 'nothing is waiting on you in the queue',
    nothingWaitingItsQueue: 'nothing is waiting on you in its queue',
    notOrcaBot: 'not one of Orca\'s bots',
    officeToYou: 'Office → YOU',
    agentsWaitingTerminals: (x) => `${x} waiting on you in the terminals`,
    youToOffice: 'YOU → Office',
    agentsWorking: (x, n) => `${x}, ${n} working`,
    noOneWaitingTerminals: 'no one is waiting on you in the terminals',
    leadOffice: (lead) => `${lead} ⇢ Office`,
    leadWatches: (lead) => `${lead} keeps an eye on the agents in the terminals`,
    tasksWaitingIn: (x, dove) => `${x} waiting on you in ${dove}`,
    nothingWaitingIn: (dove) => `nothing is waiting on you in ${dove}`,
    noAgentWaitingTerminals: 'no agent is waiting on you in the terminals',
    queueNode: 'Queue · the open items of every bot',
    orchestrator: (nome) => `${nome} · orchestrator`,
    queueLine: (a, n) => `queue: ${a} waiting on you, ${n} open`,
    handoffs: (x, inCorso) => `${x}${inCorso ? `, ${inCorso} in progress` : ''}`,
    todayWithWorkers: (x) => `${x} today with workers`,
    tasksWaiting: (x) => `${x} waiting on you`,
    checkSetting: 'check the “Bot that holds the queue” setting',
    officeNode: 'Office · the agents in the terminals',
    comingSoonNotBot: 'coming soon: not an Orca bot yet',
    openInQueue: (x) => `${x} in the queue`,
    today: (x) => `${x} today`,
    active15: 'active in the last 15 minutes',
    todayWithLead: (x, lead) => `${x} today with ${lead}`,
    botKind: (nome, previsto) => `${nome} · ${previsto ? 'bot coming soon' : 'bot'}`,
    notOrcaBotYet: 'not an Orca bot yet',
    workerOf: (nome, capo) => `${nome} · ${capo}'s worker`,
    noPr: 'no PR',
    prChecks: (n, controlli) => `PR #${n}, checks: ${controlli}`,
    workerPrLine: (nome, n) => `${nome} → PR #${n}`,
    noRoom: 'no room here: they are all in the Office',
    noWorkerAgent: 'no worker has an agent inside',
    workersToPr: 'Workers → Pull requests',
    noWorkerPr: 'no worker above has a PR',
    prLands: 'where the workers\' work lands',
    startedAgents: (x, parole) => `started ${x}: ${parole}`
  },

  // The flow diagram.
  diagramma: {
    you: 'YOU',
    office: 'Office',
    queue: 'Queue',
    watches: 'watches',
    itsWorkers: 'its workers',
    nForYou: (n) => `${n} for you`,
    nInTerminals: (n) => `${n} in terminals`,
    msgBadge: (n) => `${n}${n > 9 ? '' : ' '}msg`,
    msgToday: (n) => `${n} msg today`,
    allBots: 'all bots',
    orchestrator: 'orchestrator',
    notBotYet: 'not a bot yet',
    noOneWaiting: 'no one waiting',
    ofWorking: (a, b) => `${a} of ${b} working`,
    noneWorking: 'none working',
    noneWorkingIdle: (x) => `none working, ${x}`,
    workers: 'Workers',
    pullRequests: 'Pull requests',
    noneOpen: 'none open',
    moreWorkers: (n) => (n === 1 ? 'more worker' : 'more workers'),
    ariaLabelQueueAll: 'the queue of every bot',
    ariaLabelLead: (lead) => `${lead} orchestrating`,
    ariaLabel: (centro, bot, worker) => `Workflow: you, ${centro}, ${bot}, ${worker}, the pull requests. Nodes can be clicked.`,
    legend: {
      waiting: 'waiting on you',
      active: 'active now',
      done: 'done',
      quiet: 'quiet channel',
      soon: 'coming soon',
      agentStarted: 'agent started by a bot',
      subAgent: 'sub-agent'
    },
    help: (nota) => `Click a bot for its chat, a worker for its terminal, the Office for its view. Hover for the numbers: ${nota}the filled number at its top left counts the agents it started that are active now (working, waiting or failed). The small nodes hanging under a bot are those agents: they pulse while working and fade when done. A bot that has something waiting on you and is working meanwhile says both, with a blue edge on its amber card. Dashes flow toward whoever receives the work; on a quiet wire the small square marks the receiver.`,
    helpMsg: (lead) => `«N msg» at a bot's top right counts today's messages with ${lead}; `
  },

  // The agents a bot started (the badge and the small hanging nodes).
  figlio: {
    type: { worker: 'worker', agente: 'agent', sub: 'sub-agent' },
    kindOf: (nome, tipo, padre) => `${nome} · ${tipo} of ${padre}`,
    gone: 'gone',
    moreStartedBy: (x, padre) => `${x} started by ${padre}`,
    listedBelow: 'they are listed in its card below',
    startedBy: (x, padre) => `${x} started by ${padre}`
  },

  // The queue.
  coda: {
    theQueue: 'the queue',
    botQueue: (bot) => `${bot}'s queue`,
    priority: ['today or overdue', 'within 3 days', 'this week', 'whenever'],
    noProject: 'No project',
    priorityLine: (p, testo) => `P${p}: ${testo}`,
    noPriority: 'no priority in the title: counts as whenever',
    noQuestion: 'No written question: the details are in the chat.',
    recommended: 'recommended',
    answerIn: (nome) => `answer in ${nome}'s chat`,
    goCard: (nome) => `go to ${nome}'s card`,
    createBotBadge: 'Create bot card',
    createBotBody: (nome, bot, server, chat) => `This item mentions a Create bot card${nome ? ` for ${nome}` : ''}. Orca shows that card only in ${bot}'s chat${server ? ` on ${server}` : ''}${chat ? `, perhaps in “${chat}”` : ''}.`,
    openBotInOrca: (bot) => `Open ${bot} in Orca`,
    open: (da) => `open ${da}`,
    nothing: { oggi: 'Nothing due today', decidere: 'Nothing to decide', corso: 'Nothing in progress right now', '': 'Nothing in the queue' },
    clearFilter: 'Clear the filter',
    showOnly: 'Show only these',
    threeNumbers: 'The queue in three numbers',
    today: 'today',
    toDecide: 'to decide',
    empty: 'The queue is empty',
    noBotItem: 'No bot has an open item.',
    botNothingPending: (bot) => `${bot} has nothing pending for you.`,
    bot: 'bot',
    project: 'project',
    labelBot: 'Bot',
    labelProject: 'Project',
    theBot: 'the bot',
    // The buttons of a question's options. `bot` is the bot that receives choices (the «Send choices to» menu);
    // `chi` is the bot whose chat a click opens when nothing is sent.
    sendsTo: (bot) => `Sends your choice to ${bot}.`,
    sentTo: (bot) => `Sent to ${bot}.`,
    copiesAndOpens: (chi) => `Nothing is sent from here: copies your answer and opens ${chi}'s chat.`,
    pickMany: 'You can pick more than one.',
    pickManyEach: (bot) => `You can pick more than one: each one goes to ${bot} on its own.`,
    sending: (scelta, bot) => `Sending ${scelta} to ${bot}…`,
    sent: (bot, ora, scelta) => `✓ Sent to ${bot}${ora ? ` at ${ora}` : ''}: ${scelta}. The card stays until the item is updated.`,
    changed: 'This question has changed: nothing was sent.',
    notSent: (motivo, chi) => `Not sent: ${motivo} You can try again, or answer in ${chi}'s chat.`,
    notConfirmed: (motivo) => `Not confirmed: ${motivo}`,
    unknownError: 'unknown error.',
    answerThere: (scelta, chi) => `Not sent from here: answer ${scelta} in ${chi}'s chat.`,
    copied: ' Copied, ready to paste.',
    // The line under «Decide now»: what a click on an option does.
    readOnly: (chi) => `Nothing is sent from here: a choice copies your answer and opens ${chi}'s chat, where you answer.`,
    choicesGo: (bot) => `A choice goes to ${bot} as your answer, to record on the item. Nothing is sent without your click.`,
    choicesBotMissing: (nome) => `“${nome}”, chosen in Send choices to, is no longer one of Orca's bots, so nothing is sent: a choice copies your answer and opens the chat.`,
    // The menu under «Decide now» that picks the bot a click sends choices to. Picking one sends nothing.
    sendChoicesTo: 'Send choices to',
    nobody: 'nobody: copy and open the chat',
    // The menu entry that sends each choice to the bot whose item it is, whoever that is.
    theBotThatAsked: 'the bot that asked',
    choicesGoOwner: 'A choice goes to the bot that asked, as your answer, to record on the item. Nothing is sent without your click.',
    menuHint: 'Which bot receives your choice when you click an option. Changing it sends nothing.',
    menuFailed: (motivo) => `The bot for your choices did not change: ${motivo}`,
    // What is copied when nothing is sent: the item's number, then the answer as Orca's quick reply writes it.
    answerText: (numero, domanda, scelta) => `Item ${numero}: ${domanda ? `${domanda} → ` : ''}${scelta}`,
    otherWait: (n) => ` The other ${n} wait in their lanes.`,
    nothingToDecideToday: 'Nothing to decide today',
    whenChoice: (dove) => `When a choice needs you, ${dove}.`,
    itShowsUp: 'it shows up here',
    botPutsIt: (bot) => `${bot} puts it here`,
    all: 'all',
    filtersLabel: 'Queue filters',
    allOf: (cosa) => `all ${cosa}s`,
    nOf: (a, b) => `${a} of ${b}`,
    inLane: (nome) => ` in ${nome}`,
    showWhole: 'show the whole queue',
    decideNow: 'Decide now',
    wholeBy: (cosa) => `The whole queue, by ${cosa}`,
    by: (cosa) => `By ${cosa}`,
    noCli: (laCoda) => `The Orca CLI is not answering: ${laCoda} comes back as soon as it does.`,
    noBots: 'Orca lists no bots yet: the queue fills in as soon as a bot has an open item.',
    botNotFound: (bot) => `“${bot}” is not one of Orca's bots: there is no queue. Check the “Bot that holds the queue” setting, or leave it empty to see every bot's items.`,
    outside: (chi, dove) => `Outside the queue: <b>${chi}</b> (${dove}) is waiting on you.`,
    inShort: (laCoda) => `${laCoda}, in short`,
    noBotItemYet: 'No bot has an open item yet.',
    botNoTasks: (bot) => `${bot} has no tasks in the queue yet.`,
    briefNothing: 'Nothing to decide today.',
    openQueue: 'open the queue ›'
  },

  // Due dates, in words.
  // The «Paired servers» menu at the bottom of the Overview.
  server: {
    label: 'Paired servers',
    none: 'off',
    every: 'every one',
    gone: (name) => `${name} (not found)`,
    old: 'not updated',
    // The mark next to a bot or an agent that lives on a paired server.
    livesOn: (name) => `On the paired server ${name}`,
    lastRead: (name) => `Server ${name} is not answering: this is the last data read from it`,
    off: 'Off: only this computer is read. A bot that lives on a paired server shows with nothing about it; a click still opens its chat.',
    on: 'The bots of the servers picked are read from them, and what you click about one goes to its server.',
    hint: 'Which paired Orca servers to read next to this computer. Nothing is sent to any bot.',
    failed: (reason) => `The paired servers did not change: ${reason}`
  },
  // The «colors» section of the «[ prefs ]» box: the colour templates of this panel (colors.js).
  colori: {
    label: 'Colors',
    head: 'colors',
    nomi: { classic: 'Classic', orca: 'Orca', terminal: 'Terminal', contrast: 'High contrast' },
    brevi: { classic: 'the default', orca: "follows Orca's theme", terminal: 'green on a dark screen', contrast: 'black and white, for bright light' },
    hint: 'The colours of this panel. Orca follows the light or dark theme of Orca, High contrast too; Terminal stays dark.',
    failed: (reason) => `The colours did not change: ${reason}`
  },
  scad: {
    due: (x) => `Due: ${x}`,
    overdueSince: (hm) => `overdue since ${hm}`,
    overdueToday: 'overdue today',
    overdueYesterday: 'overdue since yesterday',
    overdueBy: (n) => `overdue by ${n} days`,
    todayAt: (hm) => `today ${hm}`,
    today: 'today',
    tomorrowAt: (hm) => `tomorrow ${hm}`,
    tomorrow: 'tomorrow',
    inDays: (n) => `in ${n} days`
  },

  // Pull requests and their checks.
  pr: {
    num: (n) => `PR #${n}`,
    checks: (x) => `checks: ${x}`,
    none: 'none',
    state: { errore: 'failing', finito: 'passed', lavoro: 'running', fermo: 'none' }
  },

  // The bot cards (Overview).
  bot: {
    tag: 'bot',
    openChat: 'open chat ›',
    stateNotUpdated: 'The state file is not being updated',
    stateNoSession: 'The state file has no session for this bot',
    cannotRead: (perche) => `${perche}: model, effort, context and cache cannot be read.`,
    cliDown: 'The Orca CLI is not answering: only this bot\'s session shows, as the state file reports it. Items, workers and automations come back as soon as the CLI answers.',
    rows: { now: 'now', items: 'items', spawned: 'spawned', next: 'next', said: 'said' },
    followingWorker: (titolo, dur) => `following worker «${titolo}»${dur ? `, for ${dur}` : ''}`,
    inProgressTitle: (titolo) => `in progress: ${titolo}`,
    lastRequest: (ago) => `<span class="muto">last request${ago ? ` (${ago})` : ''}:</span>`,
    answering: (dur) => `answering${dur ? ` for ${dur}` : ''}`,
    listeningNoRequest: 'listening, no recent request',
    handoffsClosed: (fatte, x) => `${fatte} of ${x} closed`,
    goQueue: 'go to the queue ›',
    andMore: (n) => `and ${n} more`,
    noOpenItems: 'no open items',
    started: 'started',
    subFinished: (x) => `${x} finished earlier`,
    andIdleTabs: (x) => `and ${x}`,
    noAgents: 'no agents running',
    runsOnlyIfNeeded: 'runs only if needed',
    noAutomations: 'no automations',
    nothingRecent: 'nothing recent',
    comingSoonTag: 'coming soon',
    notBotYetLong: 'Not an Orca bot yet. Once it is, what it is doing, its items, workers and automations show up here.',
    title: 'What the bots are doing',
    nActive: (n) => `${n} active`,
    nComing: (n) => `, ${n} coming soon`,
    noBots: 'No bots: the Orca CLI lists none.'
  },

  // Overview.
  panoramica: {
    between: (lead) => `between you, ${lead}the bots and the workers`
  },

  // Flows.
  flussi: {
    type: { handoff: 'handoff', question: 'question', status: 'status', worker_done: 'work done', escalation: 'blocker' },
    recent: 'Recent messages',
    all: 'all',
    showLast8: 'Show only the last 8',
    showAll: (n) => `Show all ${n}`,
    noMessages: 'No messages between bots, coordinators and workers.',
    cliSilent: 'Messages come from the Orca CLI, which is not answering right now.',
    note: 'Messages show subject and first line. Names are inferred: Orca\'s mail only records terminals and sessions.'
  },

  // Office.
  ufficio: {
    workingFor: (d) => `working · ${d}`,
    waitingFor: (d) => `waiting for ${d}`,
    idleFor: (d) => `idle for ${d}`,
    agent: 'agent',
    tab: (x) => `tab «${x}»`,
    inBackground: 'in background',
    outsideOrca: 'outside Orca',
    onlyProvider: (nome) => `${nome} only ✕`,
    clearProvider: 'Clear the provider filter',
    noAgents: 'No agents to show.',
    emptyRooms: 'Empty rooms',
    clickDesk: 'Clicking a desk takes Orca to that agent.',
    onlyAria: (nome) => `${nome} only: clear the filter`,
    only: 'only ✕',
    howToShow: 'How to show the office',
    map: 'map',
    list: 'list',
    legend: { working: 'at a desk, typing: working', waiting: '? waiting on you', both: 'typing with a ?: working and waiting on you', error: '! error', couch: 'on the couch: idle or done', messages: 'messages' },
    clickAvatar: 'Click an avatar to see what it is doing and open its chat or terminal.',
    mapHelp: 'One room per project. Who is working sits at a desk and types; who is waiting on you has a question mark; who is doing both types with a question mark; the others rest on the couch at the bottom of the room. New workers walk in and leave when they are gone. A light travels between a bot and the agents it is talking to.',
    avatarAria: (nome, tipo, stato, stanza) => `${nome}, ${tipo}, ${stato}, in ${stanza}`,
    msgActive: (x) => `${x} today, active in the last 15 minutes`,
    mapAria: (stanze, agenti) => `Office map: ${stanze}, ${agenti}. Avatars can be clicked.`,
    openChat: 'open chat',
    openTerminal: 'open terminal',
    openInOrca: 'open in Orca',
    noTab: 'Orca has no tab to open for this agent.',
    closeCard: 'Close the card',
    close: 'Close',
    nothingToReport: 'Nothing to report right now.',
    notes: {
      cliOff: {
        cli: 'States come from the Orca CLI. An agent’s face is derived from its name.',
        api: 'The Orca CLI is not answering: only tabs with something in progress show, as Orca reports them.',
        niente: 'No source is answering.'
      },
      cliWithLast: 'The state file is not being updated: states come from the Orca CLI. Model, effort, context, cache and sub-agents are the last ones it carried, marked “not updated”; an agent the CLI cannot see keeps its last state, faded.',
      full: {
        motore: 'The bar is the context used out of the model window; it turns amber at 60% and red at 80%. Cache is the time left before it expires. The state file carries model, effort, context and cache only for Claude Code sessions: for other agents they are missing. An agent’s face is derived from its name.',
        cli: 'The state file is not being updated: states come from the Orca CLI, with the model of orchestration workers; effort, context, cache and sub-agents are missing.',
        api: 'Neither the state file nor the CLI is answering: only tabs with something in progress show, as Orca reports them.',
        niente: 'No source is answering.'
      }
    }
  },

  // Overlaps.
  incroci: {
    unavailable: 'Overlaps unavailable',
    needFile: 'Overlaps need the optional state file, which says who touches which files. Set its path in the plugin’s settings.',
    notUpdated: (errore) => `Who touches which files comes from the state file, and it is not being updated right now${errore ? ` (${errore})` : ''}.`,
    rightNow: (x) => `${x} right now`,
    none: 'No overlaps right now',
    decide: 'Two agents have their hands on the same spot: decide who goes ahead.',
    noneDetail: 'In the last 20 minutes no file was touched by two agents, and no folder was changed by two agents together.',
    overlaps: 'Overlaps',
    shared: 'Shared areas',
    sharedHint: 'same folder, but read-only or at different times',
    noShared: 'No shared areas.',
    single: 'Single-agent areas',
    singleHint: 'last 20 minutes',
    noOther: 'No other files touched in the last 20 minutes.',
    rule: 'The rule comes with the state file: there is an overlap when two agents touch the same file and at least one changes it, or they change files in the same folder, within the same 20-minute window.'
  },

  // The audit sandbox (~/orca/sandbox): shown only where it exists on this machine.
  sandbox: {
    room: 'Sandbox',
    inSandbox: 'in sandbox',
    blocked: 'blocked',
    blockedN: (n) => `${n} blocked`,
    attempt: ['attempt', 'attempts'],
    run: ['run', 'runs'],
    starting: 'starting',
    startingDots: 'starting…',
    closing: 'closing, writing the log',
    running: (d) => `running${d ? ` for ${d}` : ''}`,
    ended: (ago) => `ended${ago ? ' ' + ago : ''}`,
    say: (what, blocked) => `In the sandbox: ${what}${blocked ? `, ${blocked} blocked` : ''}. Open the run`,
    hover: (what, blocked) => `in the sandbox: ${what}${blocked ? ` · ${blocked} blocked` : ''}`,
    clickRun: CLICK + 'the run',
    clickCardOrLock: CLICK + 'its card · the lock: the run',
    guestAria: (name) => `${name}, in the sandbox: open the run`,
    tabAria: (who) => `${who} running third-party code in the sandbox: open the run`,
    blockedAria: (attempts) => `${attempts} blocked by the sandbox: open the run`,
    roomSays: (runs, attempts) => `${runs} in the sandbox${attempts ? `, ${attempts} blocked` : ''}`,
    roomEmpty: 'Sandbox: nobody inside',
    roomAria: (says) => `${says}: open the run`,
    roomHover: 'third-party code runs here, inside the sandbox’s limits',
    nRunning: (n) => `${n} running`,
    nobody: 'nobody inside',
    legend: 'fenced room: running third-party code',
    help: 'The fenced Sandbox room holds who is running third-party code in the sandbox: they walk in when the run starts and go back to their room when it ends; every attempt the sandbox blocks flashes red and adds to the count. Click the room, a lock or the count to open the run.',
    netOnly: (domain) => `only <b>${domain}</b>, through the proxy`,
    oneDomain: 'one domain',
    netClosed: 'closed',
    of: (n) => `of ${n}`,
    k: { command: 'command', folder: 'folder', network: 'network', limits: 'limits', elapsed: 'elapsed', memory: 'memory', processes: 'processes' },
    logLater: 'The log is written when the run ends: until then this card is live.',
    log: 'log',
    logAria: 'Log of this run',
    noLog: (file) => `No log found for this run${file ? ` (${file})` : ''}: it may have been stopped before the log was written.`,
    readingLog: 'reading the log…',
    moreLines: (n) => `… ${n} more lines in the file`,
    runAria: (name) => `Sandbox run ${name}`,
    tagLive: 'sandbox · live',
    tagEnded: 'sandbox · ended',
    closeRun: 'Close the run',
    runBy: (who) => `run by ${who}`,
    runsAria: 'Sandbox runs'
  },

  // The context windows: the ring on the pictures, the two numbers in the scoreboard, the Context view. None of this
  // shows unless «show context use» is on, or the optional state file carries the context of at least one agent.
  contesto: {
    tab: 'Context',
    used: 'Context used',
    stopped: ' (not updated: the state file has stopped)',
    hover: (n, of) => `context ${n}%${of ? ` of ${of}` : ''}`,
    window: ['window', 'windows'],
    windowIs: ['context window is', 'context windows are'],
    badge80: 'context ≥80%',
    badge60: '60-80%',
    over80: (x) => `${x} at 80% or more`,
    over60: (x) => `${x} between 60% and 80%`,
    link: 'Context ›',
    seeIn: (x) => `${x}: see it in Context`,
    showIn: 'show in Context ›',
    more: (n) => `and ${n} more in Context`,
    since: (stato, parola, d) => `${parola} for ${d}`,
    why: {
      noFile: 'no state file is set',
      stopped: 'the state file has stopped',
      notYet: 'no context in the file',
      unknown: 'no context in the file',
      noSession: 'no open session',
      noHome: 'no reading for its Home chat',
      // With «show context use» on (src/campi.ts): why Claude Code's own transcript gives no number for this chat.
      programma: 'not a Claude Code chat',
      server: 'on a paired server',
      cronologia: 'Orca’s session history does not answer',
      sessione: 'no session in Orca’s history matches it',
      ambigua: 'more than one session matches it',
      trascrizione: 'its transcript was not found',
      compattata: 'just compacted, no reply yet',
      nessuna: 'no reply yet',
      lontana: 'its last reply is too far back',
      attesa: 'not read yet',
      home: 'no open Home chat',
      finestra: 'window unknown'
    },
    // The «agents» section of [ prefs ].
    prefsHead: 'agents',
    prefShow: 'show context use',
    prefWhere: 'Off at first. While a panel is open, it asks Orca for its agent session history and reads the end of Claude Code’s own transcripts: only the numbers of the last reply reach the panel, never the text. If a state file is set, its numbers win.',
    tokensOnly: (n) => `Context used: ${n} tokens. The window of this model is not known for certain, so there is no percentage.`,
    unknownWindow: 'Window unknown',
    unknownWindowWhat: 'The tokens are known; how many this model has room for is not, so there is no percentage.',
    stoppedSince: (hm) => `State file stopped: not updated since ${hm}`,
    clickChat: CLICK + 'its chat',
    clickTerminal: CLICK + 'its terminal',
    clickOther: CLICK + 'open in Orca',
    // A chat of a bot that is not its Home chat: it has a row of its own, named after it.
    otherChat: (bot) => `other chat of ${bot}`,
    untitled: 'untitled chat',
    noDataHover: (perche) => `No context data: ${perche}. Nothing is made up.`,
    noDataAria: 'no data',
    title: 'Context windows',
    needFile: 'How full a context window is comes from the optional state file, and none is set.',
    none: 'No session with a context reading right now.',
    noneStopped: 'Context comes from the state file, which is not being updated right now.',
    atLeast60: (x) => `${x} at 60% or more.`,
    nobody60: 'Nobody is at 60% yet.',
    legend: 'Fullest first; the two marks are 60% and 80%.',
    noData: 'No data',
    // `officeNote` follows the Office's «how to read this» when there is a ring to read.
    officeNote: ' The frame around a face is the same context meter: it fills clockwise from the bottom-left corner, green below 60%, amber from 60%, red from 80%, with the number under the name; with no data the frame stays plain.',
    how: (q) => 'Bots and agents together, fullest context window first. The bar is the context used out of the model window, with two fixed marks at 60% and 80%; the last column is what the session is doing and for how long. ' + (q?.fonti.trascrizioni ? 'The tokens are those of the last reply in Claude Code’s own transcript, and the window is the one its documentation gives for that model; for a session the optional state file covers, both come from there. Claude Code may compact a chat well before its window is full. A session' : 'Both numbers come from the optional state file, as whoever writes it measured them: a session') + ' without them is listed at the bottom with a dash, never with a made-up number. A bot’s number is the one of its Home chat, the session named “Home”; its other chats have a row of their own, named after them, and without a Home session the bot has no number. Clicking a row opens that chat or terminal.'
  },

  // The last recorded Claude account of each chat (conti.js), with «show last recorded account» on.
  conto: {
    label: 'last recorded account',
    is: (who) => `Last recorded account: ${who}`,
    ofHome: (who) => `Last recorded account of its Home chat: ${who}`,
    // What is known is the organization; the email is of the one account Orca has there.
    org: (name) => `org ${name}`,
    orgOf: (name) => `org of ${name}`,
    who: (email, org) => `${org ? `organization ${org}, where Orca knows only ${email}` : `the organization of ${email}`}; the person is not confirmed`,
    why: {
      server: 'on a paired server',
      cronologia: 'Orca’s session history does not answer',
      sessione: 'no session in Orca’s history matches it',
      ambigua: 'more than one session matches it',
      trascrizione: 'its transcript was not found',
      titolare: 'its transcript does not say',
      sconosciuto: 'not one of the accounts Orca knows',
      condivisa: 'more than one account in that organization',
      elenco: 'Orca’s account list does not answer',
      attesa: 'not read yet',
      home: 'no Home chat'
    },
    prefShow: 'show last recorded account',
    prefWhere: 'Off at first. While a panel is open, it reads which organization each Claude Code transcript names last and finds it in “orca account list”. It shows that organization: which person in it ran the chat is not confirmed, and a move to another account may not be recorded. The full email is only in the tooltip.'
  },

  // Teams and the hierarchy builder (gerarchia.js), and the tree of the diagram when there is more than one team.
  gerarchia: {
    nTeam: ['team', 'teams'],
    nBot: ['bot', 'bots'],
    teamsTitle: 'Teams',
    teamsSub: (n) => `${n}, proposed from group chats, messages, projects and servers. Rename one or move a bot: what you fix by hand stays.`,
    noBots: 'No bots yet: teams appear when Orca lists some.',
    tagProposed: 'team · proposed',
    tagByHand: 'team · by hand',
    teamName: 'Team name',
    teamOf: (bot) => `Team of ${bot}`,
    newTeam: 'a new team…',
    newTeamName: (n) => `Team ${n}`,
    backToProposal: 'back to the proposal ›',
    title: 'Hierarchy',
    sub: (n) => `${n} levels, from you down. Drag a bot to a level, or pick it in its menu.`,
    none: 'No hierarchy yet. Define who reports to whom: the diagram draws it, Regia flags what goes around it, and “Apply to bots” tells each bot its rule.',
    preset: 'Start from 3 levels: Owner › Lead › Worker',
    presetAgain: 'reset to 3 levels ›',
    remove: 'remove the hierarchy ›',
    levelOwner: 'Owner',
    levelLead: 'Lead',
    levelWorker: 'Worker',
    newLevelName: (n) => `Level ${n}`,
    levelName: 'Level name',
    levelOf: (bot) => `Level of ${bot}`,
    noLevel: 'no level',
    noLevelLong: (n) => `not in the hierarchy (${n}): no rule applies to them`,
    dropHere: 'no bot here: drag one in',
    you: 'you',
    moveUp: 'Move this level up',
    moveDown: 'Move this level down',
    removeLevel: 'Remove this level: its bots stay without a level',
    dragLevel: 'Drag to reorder',
    addLevel: '+ level',
    rulesTitle: 'who can write to whom',
    ruleBase: 'Always: each bot reports to the level right above it, in its own team; the first level of bots reports to you.',
    ruleSkip: 'a bot may also write above the level it reports to (for example a worker straight to you)',
    rulePeers: 'bots on the same level of a team may write to each other',
    ruleTeams: 'Between teams',
    teamsLeads: 'only the leads write to each other',
    teamsAll: 'every bot may write to every bot',
    teamsNone: 'no bot writes to another team',
    applyTitle: 'Apply to bots',
    applyNote: 'Regia sends each bot in the hierarchy one message with its rule: who it reports to and who it must not write to directly. Only when you click, after you have read the messages and confirmed. A bot that already got the same rule is not sent it again. No file of any bot is touched.',
    apply: 'Apply to bots…',
    preparing: 'preparing the preview…',
    allSent: (n) => `every bot has the current rule (${n})`,
    someSent: (x, n) => `${x} of ${n} bots have the current rule`,
    noneSent: (n) => `not sent yet (${n === 1 ? '1 bot' : `${n} bots`})`,
    nobodyInside: 'no bot has a level yet',
    previewTag: 'preview · nothing sent yet',
    previewLead: (n) => `${n} will be sent, one per bot, to its Home chat. Read them, then confirm.`,
    previewNothing: 'Nothing to send: every bot already has this rule, or cannot be reached.',
    willSend: 'will be sent',
    alreadyAt: (ora) => `already sent at ${ora}, not sent again`,
    cannot: (motivo) => `cannot be sent: ${motivo}`,
    confirm: (n) => `Send ${n}`,
    sending: 'sending…',
    cancel: 'cancel',
    resultTag: 'sent just now',
    sent: 'sent',
    alreadySent: 'already had this rule',
    skipped: 'skipped',
    notSent: 'not sent',
    at: (ora) => `at ${ora}`,
    failed: (motivo) => `The hierarchy was not saved: ${motivo}`,
    teamsFailed: (motivo) => `The teams were not saved: ${motivo}`,
    applyFailed: (motivo) => `Nothing was sent: ${motivo}`,
    outsideTitle: 'Outside the rules',
    outsideNone: 'Nothing is outside the rules right now.',
    askedYou: (bot) => `${bot} asked you directly`,
    wroteTo: (da, a) => `${da} wrote to ${a}`,
    through: (nomi) => `instead of going through ${nomi}`,
    help: 'Teams are proposed from what Regia already reads, strongest first: bots in the same group chat, bots that wrote to each other, bots with a tab in the same project, bots on the same computer. The bots are split only on strong evidence (a group chat, or two sets of bots that write among themselves); otherwise there is one team with everyone. A team you rename, or move a bot into or out of, is yours from then on and the proposal no longer changes it. In the hierarchy the first level is you; a bot reports to the bots of its own team on the level above. “Outside the rules” lists a bot that has an open question for you while it should go through its lead, and a message between two bots that may not write to each other (only messages after the hierarchy was last saved). Everything here is saved in the plugin’s storage; nothing reaches a bot until you confirm “Apply to bots”.',
    // The tree in the diagram.
    treeTeam: (nome, n) => `Team ${nome}: ${n}`,
    treeNoLevel: 'no level',
    treeReportsTo: (nomi) => `reports to ${nomi}`,
    treeReportsToYou: 'reports to you',
    treeWaiting: (bot) => `${bot} waiting on you`,
    treeLevel: (livello, team) => `${livello} · ${team}`,
    treeOutside: (n) => `${n} outside the rules`,
    treeLegendOutside: 'outside the rules',
    // The tag on the card of a bot that went outside the rules: who received, or how many when there is more than one.
    skipYou: 'You',
    skipTag: (nome, n) => `↗ ${nome}${n > 1 ? ` ×${n}` : ''}`,
    skipTagMany: (n) => `↗ ${n}`,
    skipTitle: (bot, n) => `${bot}: ${n} outside the rules`,
    skipKeep: CLICK + 'keep its line shown',
    skipHide: CLICK + 'hide its line',
    treeLegendReports: 'reports to',
    treeLegendTeam: 'team',
    treeAria: (team, bot) => `Hierarchy: you, ${team}, ${bot}. Nodes can be clicked.`,
    treeHelp: 'One frame per team. Inside, each bot hangs under the bots it reports to; the top row reports to you. A red tag on a card is something outside the rules: “↗ You” is a bot that asked you directly instead of its lead, “↗” and a name is a message to a bot it may not write to. Point at the card, or reach it with Tab, and a red line runs from who wrote to who received; click the tag to keep the line shown. Change teams and levels in the Hierarchy view.'
  },

  // The Chats view (chat.js): one row per chat, whatever its bot is.
  chat: {
    home: 'Home',
    newChat: 'New chat',
    ofBots: 'Chats of your bots',
    nOpen: ['open', 'open'],
    agents: 'Other agents, by project',
    elsewhere: 'elsewhere',
    openChat: 'Open this chat in Orca',
    fold: 'fold',
    unfold: 'unfold',
    filterBy: 'Show only these chats',
    filterKey: (n) => `show only these, or stop (key ${n})`,
    keys: 'N / Shift+N next that needs you · J K or ↑ ↓ move · Enter open or fold · 1–5 filter · Esc clear',
    none: 'No bot and no agent yet.',
    noneOpen: 'no open chat',
    noneMatch: 'No open chat is in these states.',
    showClosed: (n) => `▸ ${n} closed recently`,
    hideClosed: '▾ closed recently',
    via: (bot) => `via ${bot}`,
    tokens: (n) => `${n} tokens`,
    // Closing the terminal of an agent: never a chat.
    close: 'close',
    closeOf: (title) => `Close the terminal of ${title}`,
    closeTitle: 'Close this agent’s terminal',
    closeAsk: 'Close this terminal? The agent in it stops.',
    closeAskWorking: 'Close this terminal? The agent in it is working now, and stops.',
    closeYes: 'Close terminal',
    closeNo: 'cancel',
    closing: 'closing…',
    closed: 'Terminal closed.',
    notClosed: (reason) => `Not closed. ${reason}`.trim(),
    askFailed: 'The plugin did not answer: click close again.',
    closeUnknown: 'No answer from Orca: look at the terminal, it may have closed.',
    prefsHead: 'chats view',
    prefModel: 'show the model of each chat',
    prefTokens: 'show the tokens of each chat',
    prefPreview: 'show the text of each chat',
    prefWhere: 'All three are off at first. While the Chats view is open, model and tokens ask Orca for its agent session history; the model also reads the end of Claude Code’s own transcripts. A chat that Orca’s history does not match by workspace and title shows neither.',
    // What a row says without and with the text: README.md says the same.
    prefPreviewWhat: 'Text off: a row has its title, status and reason, program, times, project and workspace, and no message text; the title is Orca’s own, often the start of the first message. Text on: also up to 240 characters of the last reply or, in a bot’s chat with no reply, of the last thing you asked. In the Office and in the lists under the numbers at the top, an agent that Orca gives no activity for shows the first line of its last message, up to 90 characters. It is only shown, never stored.',
    stati: { 'aspetta te': 'Needs you', 'al lavoro': 'Working', errore: 'Failed', finito: 'Done', fermo: 'Idle' },
    // Why a row has its status: the first rule that held (src/chat.ts).
    perche: {
      risposta: 'waiting for your answer',
      worker: (n) => (n === 1 ? 'a worker is waiting for you' : `${n} workers are waiting for you`),
      item: (n) => (n === 1 ? '1 item needs you' : `${n} items need you`),
      risponde: 'replying now',
      workerAlLavoro: (n) => (n === 1 ? '1 worker running' : `${n} workers running`),
      turnoFallito: 'its last turn failed',
      workerFallito: (n) => (n === 1 ? 'a worker failed' : `${n} workers failed`),
      nonLetto: 'finished, not read yet',
      daPoco: 'finished recently',
      ferma: '',
      senzaRiquadro: 'no tab in Orca',
      chiusa: 'closed'
    },
    help: 'One row per chat. The status is the first of these that holds: Needs you (it asks you something, one of its workers does, or one of its queue items is waiting), Working (it is replying, or a worker it started is running), Failed (its last turn, or a worker in the last half hour), Done (finished in the last half hour, or not read yet), Idle. A click opens that chat in Orca; one with no tab, or a closed one, gets its tab back. Under each bot are its five most recently closed chats. Agents outside the bots’ homes are grouped by project, with the bot that started them.'
  },

  // Messages of the glue (regia.js), and the fixed words of the page (index.html).
  pannello: {
    heading: 'regia — your bots, live',
    refresh: '[ refresh ]',
    refreshTitle: 'Re-read every source now',
    views: 'Views',
    glance: 'Agents at a glance',
    reading: 'reading the data…',
    loading: 'loading',
    workerDown: (motivo) => `The plugin’s worker is not answering (${motivo}). Try Refresh.`,
    errorWord: 'error',
    workerDownStale: 'The worker is not answering: what you see is the last data read.',
    openChatFallback: 'Cannot open the chat in Orca: taking you to its card.',
    cannotOpen: 'Cannot open it in Orca.',
    questionChanged: 'This question has just changed: nothing was sent. Look at the card again.',
    workerSlow: 'the worker took too long. Check the chat before trying again: the choice may have reached it.',
    workerNoAnswer: (codice) => `the worker did not answer (${codice}). Check the chat before trying again: the choice may have reached it.`
  },

  // What an agent runs on: platform and model (models.js), and the panel preferences for it.
  // The «[ prefs ]» button in the top bar and its box (prefs.js): one section per subject.
  prefs: {
    button: '[ prefs ]',
    title: 'Panel preferences',
    failed: (reason) => `The preference was not saved: ${reason}. The boxes show what is saved.`
  },
  // The language of the panel: the «EN / 中文» switch in the top bar (lingua.js).
  lingua: {
    label: 'Language',
    names: { en: 'English', 'zh-CN': '简体中文 (Simplified Chinese)' },
    failed: (reason) => `The language was not saved: ${reason}`
  },
  // The few fixed phrases the worker writes into the data when it has nothing better (a permission request with no
  // text, a team nobody named): the panel shows them in its language. What agents and bots wrote is never touched.
  daWorker: {
    askingPermission: 'Asking for a permission',
    waitingAnswer: 'Waiting for your answer',
    allBots: 'All bots',
    otherBots: 'Other bots',
    ownQueue: 'its own queue',
    workerNamed: (titolo, altri) => `worker «${titolo}»${altri ? ` and ${altri} more` : ''}`,
    projectSummary: (nome, agenti, lavorano) => `project ${nome}: ${agenti} ${agenti === 1 ? 'agent' : 'agents'}, ${lavorano ? `${lavorano} working` : 'idle'}`,
    teamOf: (nome) => `Team ${nome}`
  },
  modelli: {
    effort: (x) => `effort ${x}`,
    prefsHead: 'platform and model',
    show: 'show on cards and tooltips',
    form: 'label',
    short: 'short',
    shortEg: 'Claude · Opus 5.5',
    long: 'long',
    longEg: 'Claude Code · claude-opus-5-5 · effort xhigh',
    where: 'Saved in the storage of the plugin. Model and effort come from Orca for orchestration workers, and from the optional state file for the rest; when neither says, the label shows the platform alone. The effort shows in the long label and in tooltips.'
  }
}

/** The languages of the panel, in the order of the switch. The first one is the base, complete language. */
export const LINGUE = ['en', 'zh-CN']
/** What the switch shows for each one. */
export const SIGLE = { en: 'EN', 'zh-CN': '中文' }
export const linguaValida = (l) => typeof l === 'string' && LINGUE.includes(l)
/** The tables as they are written, before the fallback and the overrides: the tests compare them. */
export const TABELLE = { en: TESTI, 'zh-CN': ZH }

const aRami = (x) => typeof x === 'object' && x !== null && !Array.isArray(x)
/** The table, with the words of edizione.js over it: only the keys named there change. */
const sopra = (base, suoi) => (suoi === undefined ? base : aRami(base) ? Object.fromEntries(Object.entries(base).map(([k, v]) => [k, sopra(v, suoi[k])])) : suoi)
/** `suoi`, and under it `base` for every key `suoi` does not have. */
const conRipiego = (suoi, base) => (suoi === undefined ? base : aRami(suoi) && aRami(base) ? Object.fromEntries([...new Set([...Object.keys(base), ...Object.keys(suoi)])].map((k) => [k, conRipiego(suoi[k], base[k])])) : suoi)

/**
 * The whole table of a language: its own words, English where it has none, and over them the overrides of
 * edizione.js (`testi` in English, `testiIn[lingua]` in another language, English where that has none).
 */
export function tabella(lingua) {
  if (lingua === LINGUE[0] || !linguaValida(lingua)) return sopra(TESTI, EDIZIONE.testi)
  return sopra(conRipiego(TABELLE[lingua], TESTI), conRipiego(EDIZIONE.testiIn?.[lingua], EDIZIONE.testi))
}

/** Pours `nuova` into `dove` keeping every object and every list that is already there: who holds one sees the new words. */
function versa(dove, nuova) {
  for (const k of Object.keys(dove)) if (!(k in nuova)) delete dove[k]
  for (const [k, v] of Object.entries(nuova)) {
    if (aRami(v)) {
      if (!aRami(dove[k])) dove[k] = {}
      versa(dove[k], v)
    } else if (Array.isArray(v)) {
      if (!Array.isArray(dove[k])) dove[k] = []
      dove[k].splice(0, Infinity, ...v)
    } else dove[k] = v
  }
}

let attuale = LINGUE[0]
/** The words on screen. English until `impostaLingua` says otherwise. */
export const T = {}
versa(T, tabella(attuale))

/** The language of `T` right now. */
export const lingua = () => attuale
/** Changes the language of `T`, in place. True if it changed; a language that is not one of `LINGUE` changes nothing. */
export function impostaLingua(nuova) {
  if (!linguaValida(nuova) || nuova === attuale) return false
  attuale = nuova
  versa(T, tabella(attuale))
  return true
}

/**
 * The language to start from when nobody chose one: Chinese if the first language of the system is Chinese,
 * otherwise English. `lingue` is `navigator.languages` (most wanted first).
 */
export function linguaDiSistema(lingue = globalThis.navigator?.languages ?? [globalThis.navigator?.language]) {
  const prima = String((Array.isArray(lingue) ? lingue[0] : lingue) ?? '').toLowerCase()
  return prima === 'zh' || prima.startsWith('zh-') || prima.startsWith('zh_') ? 'zh-CN' : 'en'
}
