// The text table of the panel: every sentence, label, tooltip and status word a person reads lives
// here, in English, the base language. The views (viste.js) and the glue (regia.js) take all their text from `T`.
// A language is another object with the same keys (strings, or functions that return strings when the text holds
// values): Simplified Chinese is in testi.zh.js, Russian in testi.ru.js. A key a language does not have falls back to English.
// `T` is one object for the whole panel and `impostaLingua` refills it in place, so a module that keeps `T` or one of
// its sections (`const G = T.gerarchia`) reads the new language at its next use, with no reload. A module must not
// keep a single string of it in a constant, though: a string does not change by itself.
// Words that follow a number are lists, `[one, many]` in English, used as `plurale(n, ...T.n.agent)`. A language with
// more forms writes more of them (Russian: `[one, few, many]`): plurali.js picks the one that goes with the number.
import { EDIZIONE } from './edizione.js'
import { ZH } from './testi.zh.js'
import { RU } from './testi.ru.js'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// The hover box marks the line that says what a click does with this prefix (regia.js styles it).
const CLICK = 'click: '

const TESTI = {
  click: CLICK,
  openInOrca: 'Open in Orca',
  // The button that takes a filter off, where the filter hides everything.
  showAll: 'show all',
  who: 'Who hands work to whom',
  howToRead: 'how to read this',

  // Words that follow a number, with a singular and a plural form.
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
    providerAgent: (nome) => [`${nome} agent`, `${nome} agents`],
    // States after a number: «3 working». The first form is the word of `stato`. `forYou` is the short «waiting on you»,
    // where there is no room for it: same order, so that the same number takes the same form.
    working: ['working', 'working'],
    waitingOnYou: ['waiting on you', 'waiting on you'],
    idle: ['idle', 'idle'],
    forYou: ['for you', 'for you'],
    itemOpen: ['open', 'open'],
    prOpen: ['open', 'open']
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
    waiting: 'waiting',
    snoozed: 'snoozed',
    paused: 'paused',
    listening: 'listening',
    workersBusy: 'workers busy',
    comingSoon: 'coming soon',
    failed: 'failed',
    failing: 'failing'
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
    waiting: ['waiting', 'waiting'],
    errors: ['errors', 'errors'],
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
  schede: { overview: 'Overview', queue: 'Queue', flows: 'Flows', office: 'Office', overlaps: 'Overlaps', hierarchy: 'Hierarchy' },

  // Agent statistics (model, effort, context, cache, sub-agents).
  stat: {
    noData: 'No data: nothing is made up',
    missing: '— missing',
    model: 'model',
    effort: 'effort',
    context: 'context',
    cache: 'cache',
    subAgents: 'sub-agents',
    // The short name of the line, on a narrow card.
    sub: 'sub',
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
    prChecks: (rif, controlli) => `${rif}, checks: ${controlli}`,
    workerPrLine: (nome, rif) => `${nome} → ${rif}`,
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
    moreInOrca: (bot) => `In Orca this item has more questions or options than fit here, or a title or a text too long to show whole: answer it in ${bot}’s chat.`,
    noTitle: (bot) => `This item has no title in Orca, so a choice sent from here would not say what it answers: answer it in ${bot}’s chat.`,
    noTitleShort: 'Off: this item has no title, answer it in the chat',
    noTitleRow: (bot) => `An item of this row has no title in Orca, so a choice sent from here would not say what it answers: answer in ${bot}’s chat.`,
    noTitleRowShort: 'Off: an item of this row has no title, answer it in the chat',
    noTitleWord: '(no title)',
    moreInOrcaShort: 'Off: answer this one in the chat',
    pickManyEach: (bot) => `You can pick more than one: each one goes to ${bot} on its own.`,
    sending: (scelta, bot) => `Sending ${scelta} to ${bot}…`,
    sent: (bot, ora, scelta) => `✓ Sent to ${bot}${ora ? ` at ${ora}` : ''}: ${scelta}. Regia does not answer the item: in Orca it changes when ${bot} records your choice.`,
    changed: 'The title or the question has changed: nothing was sent.',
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

  // The one queue (the Queue view): the items of every bot and the agents stopped in a terminal, in one order.
  fila: {
    heading: 'Queue',
    // Under the heading: whose rows these are. `n`: how many computers are read (this one and the paired servers).
    everyone: (n) => (n > 1 ? `every bot and agent, ${n} computers` : 'every bot and agent'),
    // The two ways to look at the queue; the choice is remembered.
    modeLabel: 'How the queue is shown',
    modeLine: 'one queue',
    modeLanes: (cosa) => `by ${cosa}`,
    tabsLabel: 'What the queue shows',
    tabs: { tu: 'Waiting on you', corso: 'In progress', attesa: 'Waiting', previsti: 'Planned' },
    // The strip of bot pictures: a filter. `n` is the count for the open tab.
    botsLabel: 'Show one bot only',
    allBots: 'everyone',
    botCount: (nome, n) => `${nome}: ${n}`,
    bands: ['Today and tomorrow', 'Within 3 days', 'This week', 'When you can'],
    // The P mark of a row is a button. `chi` is the bot that wrote the priority in the title.
    pNone: '–',
    pByBot: (p, chi) => `Priority P${p}, proposed by ${chi}`,
    pByYou: (p) => `Priority P${p}, set by you`,
    pMissing: (chi) => `No priority: ${chi} has not set one`,
    pMissingAgent: 'No priority',
    pChange: 'Change it',
    pMenu: (titolo) => `Priority of ${titolo}`,
    pChoice: (p, fascia) => `P${p} · ${fascia}`,
    pBack: 'back to the bot’s',
    pBackNone: 'no priority',
    pHint: 'Stays in Regia: the item and its title do not change, and nothing is sent to the bot.',
    pAll: (n) => `For all ${n} items of this row.`,
    pFailed: (motivo) => `The priority did not change: ${motivo}`,
    pNotHere: 'Priorities are set from the panel in Orca.',
    // Why a row is where it is: only what Regia can work out.
    due: (quando) => `due ${quando}`,
    stopped: (n) => `${n} ${n === 1 ? 'agent' : 'agents'} stopped`,
    waitingFor: (d) => `waiting for ${d}`,
    byYou: 'set by you',
    stoppedFor: (d) => `stopped for ${d}`,
    questions: (n) => `${n} questions`,
    lastActivity: 'last activity',
    // An agent stopped in a terminal, with no item.
    inTerminal: (chi) => `${chi}, in its terminal`,
    agentIn: (dove) => `an agent in ${dove}, in its terminal`,
    // A worker of a bot, stopped on a question, whose item is not waiting on you (in progress, waiting, planned or snoozed).
    workerOf: (bot) => `a worker of ${bot}, in its terminal`,
    forItem: (numero) => `for item ${numero}`,
    forItemSnoozed: (numero) => `for item ${numero}, snoozed in Orca`,
    openAgent: 'open ›',
    agentSign: '>_',
    // The same thing asked more than once.
    sameQuestion: (n) => `same question on ${n} items, answer once`,
    rowTaken: (etichetta) => `This row is already answering “${etichetta}” for its items: nothing else was sent.`,
    answerGoesTo: (n) => `One answer goes to these ${n} items:`,
    itemNumber: (numero) => `item ${numero}`,
    alsoItem: (numero, bot) => `also: item ${numero} (${bot})`,
    alsoItems: (n) => `also on ${n} other items`,
    twinOutcome: (numero, esito) => `item ${numero}: ${esito}`,
    twinSent: 'sent',
    twinSending: 'sending…',
    twinFailed: (motivo) => `not sent: ${motivo}`,
    // It may have arrived: the reason says where to look.
    twinUnsure: (motivo) => `not confirmed: ${motivo}`,
    // Where a choice goes, said before the click.
    goesToItem: (bot) => `A choice goes to ${bot}, in this item’s chat.`,
    goesToHome: (bot) => `A choice goes to ${bot}, in its Home chat.`,
    goesNowhere: (chi) => `Nothing is sent from here: a choice copies your answer and opens ${chi}’s chat.`,
    rowOpen: (n, titolo) => `${n}. ${titolo}`,
    // A choice that was sent: the row leaves Waiting on you and waits here for the bot. Regia writes nothing on the item:
    // the word is «sent», never «answered» or «done».
    sendingShort: 'Sending…',
    sentGroup: (n) => `Sent, waiting for the bot · ${n}`,
    // Under the group's title: why the same items still wait in Orca.
    sentHint: 'In Orca these items still say Needs you until the bot records your choice.',
    sentLine: (scelta, bot, ora) => `✓ “${scelta}” sent to ${bot} at ${ora}`,
    sentShort: (bot, ora) => `sent to ${bot} at ${ora}`,
    sentStale: (d, bot) => `sent ${d} ago, ${bot} has not picked it up`,
    sentAnnounce: (scelta, bot) => `Sent “${scelta}” to ${bot}. The row moved to “Sent, waiting for the bot”.`,
    openChat: 'open chat ›',
    // Snoozed in Orca, and the empty states.
    snoozed: (n) => `${n} snoozed in Orca`,
    snoozedHint: 'Snoozed items come back here when their snooze ends.',
    nothingToDecide: 'Nothing to decide',
    nothingToDecideSub: 'When a bot or an agent needs you, it shows up here.',
    allSnoozed: (n) => `Nothing to decide now · ${n} snoozed`,
    nothingForBot: 'Nothing here for this bot.',
    nothingHere: { corso: 'Nothing in progress right now.', attesa: 'Nothing is waiting on something else.', previsti: 'Nothing planned.' },
    showEveryone: 'show everyone',
    // With one bot picked: the rows of the open tab that belong to someone else. After «show everyone», on one line: keep it short.
    othersHidden: { tu: (n) => `${n} more waiting on you`, altro: (n) => `${n} more here` },
    notUpdated: 'not updated',
    // Asking the bots to write the priority in the title of their items.
    noPriority: (n) => `${n} ${n === 1 ? 'item has' : 'items have'} no priority.`,
    askBots: 'Ask the bots to set it…',
    askTitle: 'The message for the bots',
    askIntro: 'Nothing has been sent yet. Each bot below gets this message once, in its Home chat; it asks to change only the titles.',
    askTo: 'Goes to',
    askAlready: (ora) => `already sent ${ora}`,
    askSkipped: (motivo) => `skipped: ${motivo}`,
    askWhy: {
      assente: () => 'Orca does not list this bot right now: nothing can be sent to it.',
      nonLetto: (server) => `It is on the paired server “${server}”, which Regia is not reading (Paired servers).`,
      muto: (server) => `It is on the paired server “${server}”, which is not answering right now.`
    },
    askConfirm: (n) => `Send to ${n} ${n === 1 ? 'bot' : 'bots'}`,
    askCancel: 'cancel',
    askNobody: 'Every bot already has this message, or cannot be reached: nothing to send.',
    askSending: 'Sending…',
    askPreparing: 'Preparing the message…',
    askDone: 'Done',
    askOutcome: { inviata: 'sent', gia: 'already had it', saltato: 'skipped', errore: 'not sent' },
    askFailed: (motivo) => `Nothing was sent: ${motivo}`,
    askClose: 'close'
  },

  // The board: the Queue as columns, one per item state. Columns follow Orca's states and are read-only.
  board: {
    mode: 'board',
    label: 'The queue as a board',
    colsLabel: 'Which column is shown',
    cols: { tu: 'Needs you', corso: 'In progress', attesa: 'Waiting', previsti: 'Planned', fatti: 'Done' },
    // The four urgency bands of the queue, inside every column.
    bands: ['P0 · today and tomorrow', 'P1 · within 3 days', 'P2 · this week', 'P3 · when you can'],
    decideNow: (n) => `decide now · ${n}`,
    later: (n) => `then · ${n} more, by urgency`,
    item: (n) => `item ${n}`,
    noProject: 'no project',
    inTerminal: 'in its terminal, no item',
    // How long a card has been in its column. `d` is a duration, as «35 min».
    since: { tu: (d) => `asked ${d} ago`, corso: (d) => `in progress for ${d}`, attesa: (d) => `waiting for ${d}`, previsti: (d) => `planned ${d} ago` },
    closed: (d) => `closed ${d} ago`,
    canceled: 'canceled',
    waitsFor: 'waits for',
    until: (when) => `until ${when}`,
    workers: (n) => `${n} workers`,
    noWorker: 'no worker linked',
    pr: { open: 'open', draft: 'draft', merged: 'merged', closed: 'closed' },
    checks: { failure: 'checks failing', pending: 'checks running' },
    open: 'open',
    close: 'close',
    // The label of a one-line card: a click opens it.
    openCard: (bot, title) => `${bot}: ${title}. Open the card`,
    snoozed: (n) => `Snoozed in Orca · ${n}`,
    doneLast: (n) => `closed in the last ${n} days`,
    showDone: (n) => `Show the Done column: ${n} closed`,
    hideDone: 'close',
    empty: { tu: 'Nothing to decide now.', corso: 'Nothing in progress.', attesa: 'Nothing is waiting.', previsti: 'Nothing planned.', fatti: 'Nothing closed in the last days.' },
    emptyFiltered: 'Nothing here with these filters.',
    // The filters above the columns.
    botCount: (name, n, you) => `${name}: ${n} open${you ? `, ${you} waiting on you` : ''}`,
    project: 'project',
    computer: 'computer',
    allProjects: 'all projects',
    allComputers: 'all computers',
    thisComputer: 'this computer',
    clear: 'clear filters',
    hiddenYou: (n) => `${n} waiting on you hidden`,
    // Dragging a card up or down, inside its column, changes its priority in Regia. Columns are read-only.
    drag: {
      grip: 'Drag up or down to change the priority, or press Alt+↑ and Alt+↓',
      to: (p) => `→ P${p} in Regia`,
      same: 'already here',
      notState: 'the bot decides the state',
      noteSame: (band) => `Already in ${band}. Inside a band the order is the queue’s: due date, stopped workers, then age.`,
      noteColumn: (bot) => `Not moved: a column is the item’s state in Orca, and the state is ${bot}’s to change. Drag up or down for the priority; for the state, ask ${bot} in the chat.`,
      noteColumnAgent: 'Not moved: this agent waits in its terminal, and only its answer moves it. Drag up or down for the priority.'
    },
    // «Ask the bot»: three moves between columns can be asked of the bot that has the item, by dragging or with the
    // button on the card. The card shows the whole message first. Regia never changes the item.
    ask: {
      moves: { parti: 'start now', riprendi: 'resume now', rimetti: 'put back in Planned' },
      hint: {
        parti: (bot) => `Ask ${bot} to start this item now. You see the message before it goes.`,
        riprendi: (bot) => `Ask ${bot} to stop waiting and resume this item now. You see the message before it goes.`,
        rimetti: (bot) => `Ask ${bot} to put this item back in Planned. You see the message before it goes.`
      },
      // What the card in hand says over a column it can be asked into.
      drop: { parti: 'start now: ask the bot', riprendi: 'resume now: ask the bot', rimetti: 'put back: ask the bot' },
      dropAsked: 'already asked',
      title: { parti: (bot) => `Ask ${bot} to start this now?`, riprendi: (bot) => `Ask ${bot} to stop waiting and resume?`, rimetti: (bot) => `Ask ${bot} to put this back in Planned?` },
      goes: (bot) => `One message goes to ${bot}, about this item. Regia does not change the item: the card moves when ${bot} changes its state.`,
      subject: 'Subject:',
      preparing: 'Preparing the message…',
      send: (bot) => `Send to ${bot}`,
      sending: (bot) => `Sending to ${bot}…`,
      cancel: 'Cancel',
      // The line that stays on the card after the message went: `at` is a time, as «14:02».
      asked: {
        parti: (bot, at) => `asked ${bot} to start · ${at} · not moved yet`,
        riprendi: (bot, at) => `asked ${bot} to resume · ${at} · not moved yet`,
        rimetti: (bot, at) => `asked ${bot} to put it back · ${at} · not moved yet`
      },
      // Ten minutes later, with the item still where it was. `d` is a duration, as «12 min».
      stale: {
        parti: (bot, at, d) => `asked ${bot} to start at ${at}, ${d} ago: ${bot} has not moved it. You can ask again, or write in its chat.`,
        riprendi: (bot, at, d) => `asked ${bot} to resume at ${at}, ${d} ago: ${bot} has not moved it. You can ask again, or write in its chat.`,
        rimetti: (bot, at, d) => `asked ${bot} to put it back at ${at}, ${d} ago: ${bot} has not moved it. You can ask again, or write in its chat.`
      },
      shadow: (n, bot) => `item ${n}: asked, ${bot} has not moved it yet`,
      // An item of a bot that lives on a paired server. Orca does not let a plugin mail a bot on another computer, so
      // the request goes to the bot that coordinates on this computer, which passes it on; with no such bot it is not asked.
      via: (bot, through) => `${bot} (through ${through})`,
      goesVia: (through, bot, server) => `${bot} lives on the paired server ${server}, and Orca does not let Regia write to a bot on another computer. One message goes to ${through}, on this computer, asking it to pass this on to ${bot}. Regia does not change the item: the card moves when ${bot} changes its state.`,
      server: (bot, server) => `${bot} lives on the paired server ${server}: Orca does not let Regia write to a bot on another computer. Ask in its chat.`,
      noteAsked: (bot) => `Already asked: ${bot} has not moved it yet. Nothing was sent again.`,
      // The worker did not answer the panel. Before the confirmation nothing can have been sent; after it, it may have.
      noPreview: (reason) => `The message could not be prepared (${reason}): nothing was sent.`,
      noAnswer: (reason) => `Regia did not answer (${reason}). Check the bot’s chat before asking again: the request may have reached it.`,
      // Why a card dropped on another column was not asked for.
      no: {
        toYou: 'Not moved: only a bot can ask you something, so nothing goes into Needs you.',
        fromYou: 'Not moved: this one waits for your answer. Use the buttons on the card.',
        done: (bot) => `Not moved: closing an item is ${bot}’s call. Regia does not ask for it.`,
        waiting: (bot) => `Not moved: Waiting needs a reason that ${bot} writes. Ask in the chat.`,
        other: 'Not moved: Regia asks a bot for three moves only: start now, resume now, put back in Planned.',
        server: (bot, server) => `Not moved: ${bot} lives on the paired server ${server}, and Orca does not let Regia write to a bot on another computer. Ask in its chat.`
      }
    }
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
  // Bots grouped by machine too: one zone for this computer and one for each paired Orca server.
  zone: {
    thisComputer: 'This computer',
    thisComputerIn: 'this computer',
    emptyLong: 'No bot of yours lives here.',
    ariaOne: (name, n, state) => `${name}: ${n}${state ? `, ${state}` : ''}`,
    alsoOn: (n, where) => `+${n} on ${where}`,
    leadOn: (name, where) => `Lead: ${name}, on ${where}`,
    server: 'server',
    empty: 'no bots',
    nMachine: ['machine', 'machines'],
    silent: 'not answering',
    silentSince: (hm) => `not answering since ${hm}`,
    off: 'not read',
    on: (where) => `on ${where}`,
    partOf: (n, total) => `${n} of ${total}`,
    here: (n, where) => `${n} on ${where}`,
    elsewhere: (n, where) => `${n} on ${where}`,
    leadElsewhere: (where) => `Lives on ${where}: the bots below report to it from here`,
    link: (name, where) => `${name} leads the bots of this group on ${where} too`,
    aria: (list) => `By machine: ${list}.`,
    legend: 'one group on two machines',
    help: ' The bots are grouped by machine first: one zone for this computer and one for each paired Orca server, with the server mark and its name on top; a bot on a server keeps only the mark on its card. A group with bots on two machines shows in both zones with the same name and colour: the part without the lead carries a small card of the lead that says where it lives, and a line ties it to the lead’s own card. A server that is not answering keeps its zone, which says so.'
  },
  // The «colors» section of the preferences box: the colour templates of this panel (colors.js).
  colori: {
    label: 'Colors',
    head: 'colors',
    nomi: { orca: 'Orca', classic: 'Classic', terminal: 'Terminal', contrast: 'High contrast' },
    brevi: { orca: "the default, follows Orca's theme", classic: "Regia's look before 0.13", terminal: 'green on a dark screen', contrast: 'black and white, for bright light' },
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
    // A GitLab merge request: GitLab writes them with "!".
    mr: (n) => `MR !${n}`,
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
    allHidden: (filtro, n) => `The filter “${filtro}” matches no recent message and hides ${n}.`,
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
    // `filtro` is the state, the provider, or both: «Codex · working».
    allHidden: (filtro, n) => `The filter “${filtro}” matches nobody right now and hides ${n} ${n === 1 ? 'agent' : 'agents'}.`,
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
    mb: 'MB',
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
  // shows unless the optional state file carries the context of at least one agent.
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
      noHome: 'no reading for its Home chat'
    },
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
    how: () => 'Bots and agents together, fullest context window first. The bar is the context used out of the model window, with two fixed marks at 60% and 80%; the last column is what the session is doing and for how long. Both numbers come from the optional state file, as whoever writes it measured them: a session without them is listed at the bottom with a dash, never with a made-up number. A bot’s number is the one of its Home chat, the session named “Home”; its other chats have a row of their own, named after them, and without a Home session the bot has no number. Clicking a row opens that chat or terminal.'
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
    ruleAsk: 'a bot may ask you directly: a question for you from a bot that reports to another bot is not outside the rules',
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
    // The teams when they are the groups of the Orca sidebar (0.11.0).
    nGroup: ['group', 'groups'],
    orcaTitle: 'Groups',
    orcaSub: (n) => `${n}, the same as in the Orca sidebar: name, icon, colour, bots, order and pins.`,
    orcaStale: 'not updated',
    orcaStaleLong: 'Orca’s groups cannot be read right now: these are the last ones read.',
    orcaEdit: 'The groups are Orca’s. To create or rename one, move a bot or pin a group, use the Orca sidebar: Regia follows within a few seconds and never writes there.',
    tagOrca: 'group · Orca',
    tagPinned: 'pinned',
    leadOf: (gruppo) => `Lead of ${gruppo}`,
    leadDefault: (bot) => `${bot} · first in Orca’s order`,
    leadMark: 'lead',
    leadFixed: 'The lead of its group: to change it, pick another one in the group above',
    leadFailed: (motivo) => `The lead was not saved: ${motivo}`,
    looseTitle: 'not in a group',
    looseNote: 'A bot in no group has no lead: it answers you directly, and a question from it is never outside the rules.',
    looseLong: (n) => `not in a group (${n}): they answer you directly, and no rule applies to them`,
    noneOrca: 'No levels yet. Turn them on and every group gets a lead (its first bot in Orca’s order, until you pick another) with the other bots reporting to it; a bot in no group answers you directly. The diagram draws it, Regia flags what goes around it, and “Apply to bots” tells each bot its rule.',
    presetOrca: 'Turn on levels: Owner › Lead › Worker in every group',
    subOrca: (n) => `${n} levels, inside every group. Pick the lead of a group in its card above; the other bots go below.`,
    subOrcaFlat: (n) => `${n} levels: every bot of a group reports to you. Add a level to get a lead in each group.`,
    ruleBaseOrca: 'Always: in every group the bots report to the level right above them, and the lead reports to you. A bot in no group answers you directly.',
    helpOrca: 'The teams are the groups of the Orca sidebar, in the same order, pinned ones first: Regia reads them and never changes them. A Lucide icon of a group is not drawn here; an emoji or letters are. In every group one bot is the lead: the one you pick, or the first bot of the group in Orca’s order; the choice is saved per group and forgotten when that bot leaves the group. The other bots of the group report to it. A bot in no group has no lead and answers you directly. “Outside the rules” lists a bot that has an open question for you while it should go through its lead, and a message between two bots that may not write to each other (only messages after the hierarchy was last saved). When the sidebar is not sorted by hand, Regia still shows the saved order. If Orca stops giving the groups, the last ones read stay, marked “not updated”. Everything here is saved in the plugin’s storage; nothing reaches a bot until you confirm “Apply to bots”.',
    treeLoose: 'not in a group',
    treeLooseN: (n) => `Not in a group: ${n}`,
    treeGroup: (nome, n) => `Group ${nome}: ${n}`,
    treeLegendGroup: 'group',
    treeHelpOrca: 'One frame per group of the Orca sidebar, in the same order, pinned ones first, with the colour of the group on its top edge. Bots in no group stand outside the frames and report to you. Inside a frame, each bot hangs under the bots it reports to; the top row reports to you. A red tag on a card is something outside the rules: “↗ You” is a bot that asked you directly instead of its lead, “↗” and a name is a message to a bot it may not write to. Point at the card, or reach it with Tab, and a red line runs from who wrote to who received; click the tag to keep the line shown. Change groups in the Orca sidebar, leads and levels in the Hierarchy view.',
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
    // Next to a button that had just moved, or was not there: the click did nothing (mira.js). Short: it sits on the edge of the button.
    clickAgain: 'page just changed: click again',
    questionChanged: 'The title or the question of this item has just changed: nothing was sent. Look at the card again.',
    workerSlow: 'the worker took too long. Check the chat before trying again: the choice may have reached it.',
    workerNoAnswer: (codice) => `the worker did not answer (${codice}). Check the chat before trying again: the choice may have reached it.`
  },

  // What an agent runs on: platform and model (models.js), and the panel preferences for it.
  // The gear in the top bar and its box of preferences (prefs.js): one section per subject. `button` is its tooltip and name.
  prefs: {
    button: 'preferences',
    title: 'Panel preferences',
    // The switch for Orca's sidebar groups: only where they are not always read.
    groupsTitle: 'Orca groups',
    groupsFollow: 'Follow Orca’s groups',
    groupsNote: 'Reads the sidebar groups, the pins and the order of the bots from Orca’s local storage on this computer. Read-only.',
    failed: (motivo) => `The choice was not saved: ${motivo}`,
    // The «Board» section: the switch that lets the board ask a bot to move an item. Only where the switch exists.
    askTitle: 'Board',
    askSwitch: 'Ask the bot to move an item',
    askNote: 'On the board, three moves can be asked of the bot that has the item: from Planned or Waiting to In progress, and from In progress back to Planned. You see the whole message and confirm it; then one message goes to that bot. Regia never changes the item. Off: the columns are read-only.'
  },
  // The guided start (avvio.js): the “Set up Regia” list on the Overview, the one-time confirmation before the first
  // choice is sent, the one-line hint of each view, the single line for whoever updates, and the «Setup» section of the preferences.
  avvio: {
    title: 'Set up Regia',
    done: (fatte, voci) => `${fatte} of ${voci} done`,
    hide: 'hide',
    note: 'Nothing here is required: Regia already works, read-only. Each step says what it changes before you turn it on.',
    next: 'Next:',
    all: (n) => `all ${n}`,
    allSet: 'All set. Close this list when you like: it stays in the preferences (the gear at the top right), where you can reopen it.',
    close: 'close',
    stateDone: 'Done: ',
    stateTodo: 'To do: ',
    change: 'change',
    whatChanges: 'What changes:',
    ifOn: 'If you turn it on:',
    whatSent: 'What is sent, and when:',
    failed: (motivo) => `Nothing changed: ${motivo}`,
    bot: {
      name: 'Your bots are here',
      done: (n, computer) => `Regia reads ${n} ${n === 1 ? 'bot' : 'bots'} from Orca${computer > 1 ? `, on ${computer} computers` : ''}. Read-only.`,
      body: 'The names, pictures and states are the ones Orca gives. Regia asks Orca’s own CLI on this computer; nothing leaves it.'
    },
    coord: {
      name: 'Does one bot coordinate the others?',
      body: 'If one bot hands work to the others, tell Regia. Its items become your queue, grouped by project, and the Overview puts it in the middle. If not, nothing is wrong: Regia keeps showing every bot’s items, grouped by bot.',
      doneBot: (bot) => `${bot} holds the queue.`,
      doneNone: 'No coordinator: every bot’s items, by bot.',
      suggested: (bot) => `Suggested: ${bot}.`,
      // `a`: how many other bots it wrote to; `altri`: the most any other bot wrote to; `giorni`: how far back the messages read go, in days rounded up (not a number: unknown).
      reasonMessages: (a, altri, giorni) => `It wrote to ${a} other bots ${typeof giorni !== 'number' ? 'in the messages Regia can read' : giorni <= 1 ? 'in the last 24 hours' : `in the last ${giorni} days`}; ${altri > 0 ? `no other bot wrote to more than ${altri}` : 'no other bot wrote to another bot'}.`,
      reasonLead: (gruppo) => `You picked it as the lead of “${gruppo}”, the group pinned in Orca’s sidebar.`,
      onlySuggests: 'Regia only suggests: you decide.',
      noSuggestion: 'No suggestion: no bot stands out in the messages Regia can read.',
      notRead: 'No suggestion yet: Orca’s CLI has not answered in full, so Regia has not read enough to suggest a bot.',
      paused: 'paused',
      use: (bot) => `Use ${bot}`,
      another: 'another bot…',
      anotherLabel: 'Another bot',
      none: 'No coordinator',
      changes: 'this sets “Bot that holds the queue” in Regia’s settings. Nothing is sent to any bot. Change it there, or here, at any time.',
      savedBot: (bot) => `${bot} now holds the queue (“Bot that holds the queue”). Nothing was sent to any bot.`,
      savedNone: 'No coordinator: the queue shows every bot’s items, by bot. Nothing was sent.'
    },
    choices: {
      name: 'What should a click on an answer do?',
      body: 'Bots ask you questions with options, and the Queue shows them as buttons. As installed, a click sends nothing: it copies your answer and opens the bot’s chat, where you paste it.',
      keepSub: 'As installed. Regia never writes to a bot.',
      askedSub: 'Each choice goes to the bot whose item it is.',
      botSub: (bot) => `Every choice goes to ${bot}, also for another bot’s item.`,
      sent: 'one message per click, from you, to that bot, with the item number and the option you picked. Regia does not answer the item itself: the item changes in Orca when the bot records your choice. Picking this sends nothing; only a click on an answer does.',
      turnOn: 'Turn on sending',
      keep: 'Keep it read-only',
      doneOff: 'Nothing is sent: it copies your answer and opens the chat.',
      doneAsked: 'It sends your choice to the bot that asked.',
      doneBot: (bot) => `It sends your choice to ${bot}.`,
      savedOff: 'Read-only kept: a click copies your answer and opens the chat.',
      savedOn: (chi) => `Sending is on, to ${chi}. Nothing was sent: only a click on an answer sends.`
    },
    server: {
      name: 'Read your paired servers too?',
      body: (n, nomi) => `Orca names ${n} paired ${n === 1 ? 'server' : 'servers'}: ${nomi}. Regia is reading only this computer, so a bot that lives there shows with nothing about it.`,
      on: 'on every refresh Regia also asks Orca’s CLI for the bots, items and workers of that server, so a refresh takes a little longer. What you click about one of those bots goes to its server. Nothing is sent to any bot now.',
      read: (nome) => `Read ${nome}`,
      readAll: 'Read every one',
      keep: 'Keep it off',
      doneOn: 'Paired servers are read next to this computer.',
      doneOff: 'Off: only this computer is read.',
      savedOn: 'Paired servers are read next to this computer. Nothing was sent to any bot.',
      savedOff: 'Paired servers stay off.'
    },
    groups: {
      name: 'Use the groups from Orca’s sidebar?',
      body: 'Regia can show your bots in the same groups, pins and order as Orca’s sidebar, instead of the teams it works out by itself.',
      on: 'Regia reads them from Orca’s local storage on this computer. Read-only: nothing in Orca changes, and nothing is sent.',
      follow: 'Follow Orca’s groups',
      keep: 'Keep Regia’s teams',
      doneOn: 'Regia follows Orca’s groups, pins and order.',
      doneOff: 'Regia keeps its own teams.',
      savedOn: 'Regia follows Orca’s groups. Read-only.',
      savedOff: 'Regia keeps its own teams.'
    },
    empty: {
      title: 'No bots yet',
      body: 'Regia shows the bots you create in Orca: what waits on you, who is working on what, and how the work reaches pull requests. Right now Orca lists no bots on this computer.',
      one: 'Create a bot in Orca.',
      two: 'It shows up here within a minute. There is nothing to set up first.',
      again: 'Read Orca again',
      cli: 'You do have bots? Then Regia is not reaching Orca’s CLI: check “Orca CLI executable” in Regia’s settings.'
    },
    first: {
      title: 'Before your first send',
      intro: 'This click sends a message.',
      what: 'Here is what happens:',
      one: (lettera, etichetta, bot, numero) => `“${lettera} · ${etichetta}” goes to ${bot} as a message from you about item ${numero}.`,
      two: (bot) => `${bot} records it on the item.`,
      three: 'Only then does the item change in Orca. Until it does, this row waits under “Sent, waiting for the bot”.',
      // A row that answers several items at once: how many messages leave, and for which items.
      introMany: (n) => `This click sends ${n} messages, one for each of these items:`,
      oneMany: (lettera, etichetta, bot) => `“${lettera} · ${etichetta}” goes to ${bot} as a message from you about each item.`,
      twoMany: (bot) => `${bot} records it on each item.`,
      threeMany: 'Only then do the items change in Orca. Until they do, this row waits under “Sent, waiting for the bot”.',
      changed: 'The title or the question changed while the explanation was open: it closed and nothing was sent. Start again from the option.',
      send: (bot) => `Send to ${bot}`,
      dont: 'Don’t send',
      once: 'Shown once. From the next time a click sends right away.',
      notSent: 'Nothing was sent. The explanation shows again at your next click.'
    },
    hint: {
      panoramica: 'Who hands work to whom, live: you at the top, then your bots, the agents they started and the pull requests. Click a node to open it in Orca.',
      coda: 'Everything that waits on you, in one order: the bots’ open items and the agents stopped in a terminal. Under each question a line says what a click on an option does. “board” shows the same queue as columns.',
      flussi: 'The messages between bots, coordinators and workers, newest first. Read-only.',
      ufficio: 'Every agent on this computer, by project: what it runs on and what it is doing right now.',
      incroci: 'Two agents touching the same files. It needs the optional state file: without it this view stays empty, and that is not an error.',
      gerarchia: 'Your teams and who reports to whom. Drawing them here sends nothing; “Apply to bots” sends each bot its rule, after a confirmation that shows the message.',
      contesto: 'How full each agent’s context window is. It needs the optional state file.',
      close: 'Close this hint. It will not show again.',
      closed: 'Hint closed. You can show the hints again from the preferences (the gear at the top right).'
    },
    whatsNew: {
      lead: 'New in 0.12:',
      text: 'a short setup list for new installs. You are already set up, so it stays closed. It is in the preferences (the gear at the top right) if you want it.',
      close: 'Close. It will not show again.'
    },
    prefs: {
      title: 'Setup',
      line: (fatte, voci) => `Setup list: ${fatte} of ${voci} done.`,
      nothing: 'Setup list: nothing to set up yet.',
      show: 'Show the list on the Overview',
      hints: 'Show the view hints again',
      where: 'What you closed is remembered in the plugin’s storage on this computer. Nothing leaves it.',
      unfinished: 'setup not finished',
      hidden: 'Setup list hidden. Show it again from the preferences (the gear at the top right).',
      shown: 'The setup list is on the Overview.',
      hintsBack: 'The view hints show again, once each.'
    }
  },
  // The language of the panel: the first section of the preferences (lingua.js). Its title is in every language, in every table.
  lingua: {
    head: 'language · 语言 · язык',
    names: { en: 'English', 'zh-CN': '简体中文 (Simplified Chinese)', ru: 'Русский (Russian)' },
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
    // Who wrote a message, when its name is not known.
    session: 'session',
    coordinator: 'coordinator',
    worker: 'worker',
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

/** The languages of the panel, in the order of the preferences. The first one is the base, complete language. */
export const LINGUE = ['en', 'zh-CN', 'ru']
export const linguaValida = (l) => typeof l === 'string' && LINGUE.includes(l)
/** The tables as they are written, before the fallback and the overrides: the tests compare them. */
export const TABELLE = { en: TESTI, 'zh-CN': ZH, ru: RU }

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
 * The language to start from when nobody chose one: Chinese or Russian if that is the first language of the system,
 * otherwise English. `lingue` is `navigator.languages` (most wanted first).
 */
export function linguaDiSistema(lingue = globalThis.navigator?.languages ?? [globalThis.navigator?.language]) {
  const prima = String((Array.isArray(lingue) ? lingue[0] : lingue) ?? '').toLowerCase()
  const di = (codice) => prima === codice || prima.startsWith(codice + '-') || prima.startsWith(codice + '_')
  return di('zh') ? 'zh-CN' : di('ru') ? 'ru' : 'en'
}
