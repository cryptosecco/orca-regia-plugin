# Regia

A control room for your [Orca](https://github.com/stablyai/orca) bots, in a panel of the right sidebar. It answers four questions without opening a chat: what is waiting on you, what is in the queue, who is working on what, and how work flows between bots, workers and pull requests.

It only shows, with one exception you turn on yourself: if you pick a bot, or "the bot that asked", in the Queue's **Send choices to** menu, a click on an option of a question sends your choice to that bot (with "the bot that asked", the one whose item it is), once. With nobody picked (the default) it sends nothing, ever. It never writes to an agent or a terminal, never answers an item by itself, and never presses a permission for you. The Chats view can also close the terminal of an agent, after a second click that confirms it (see "Closing an agent's terminal"). Any other click takes Orca to a chat, a terminal or a workspace; a click on a chat link opens that chat with `orca bot chats open` (see "What a click opens").

![The Overview: you at the top, the bot that holds the queue, the other bots, the agents they started and the pull requests](assets/overview-dark.webp)

The pictures on this page are mock-ups: the panel itself, on invented bots and projects.

## What you get

| View | What it shows |
|---|---|
| **Overview** | A diagram of who hands work to whom: you, the bots, the agents each bot started, the pull requests. Dashes flow toward whoever receives the work; amber means something waits on you. A bot that has something waiting on you and is working meanwhile says both ("working · 1 waiting on you"): its card stays amber, with a blue edge. Below it, one card per bot: what it is doing now, its open items, the agents it started, its next automation, the last thing it said. |
| **Chats** | One row per chat, grouped by bot, with one status each: Needs you, Working, Failed, Done or Idle, and why. The most urgent come first. A bot with two or more open chats folds. The status buttons on top filter, several at once. A chat you did not close keeps its row even when it has no tab in Orca (after a restart, for example); the row says so. Under each bot are its five most recently closed chats; a click opens one again. Below, the agents outside the bots' homes, by project, with "via Pixel" on those a bot started. See "The Chats view" below. |
| **Queue** | "Decide now": up to five items that wait on your answer, each question with its options as buttons (the recommended one marked). Then every open item in lanes, by priority and deadline. See "Choices" below for what a button does. |
| **Flows** | The same diagram, and the recent messages between bots, coordinators and workers: subject and first line. |
| **Office** | A map seen from above: one room per project, one avatar per bot and agent. A bot is one avatar however many chats it has, showing its most active one; the workers it started are agents of their own. Who is working sits at a desk, who waits on you has a question mark, who does both types with a question mark, the others rest on the couch. A click on an avatar opens its card, with the button for its chat or terminal. The list of before is one click away ("list"). |
| **Hierarchy** | The teams your bots form, proposed from what the panel already reads and correctable by hand, and a builder for who reports to whom: levels you can drag, a level for each bot, and who may write to whom. “Apply to bots” sends each bot its rule, after a preview and your confirmation. Below, what is outside the rules right now. See "Teams and hierarchy". |
| **Context** | Only with "show context use" on in **[ prefs ]** (see "Context use"), or with a state file that carries it (see "The optional state file"): bots and agents together, fullest context window first, with marks at 60% and 80%. Those with no number are listed at the bottom with a dash and the reason. |

Above every view, a scoreboard counts the agents working now, then by provider (only providers with someone at work), and those waiting on you or failing. Hovering or pressing a number lists exactly those agents, and from there one click goes to the agent or to the Office already filtered. Providers are shown by the mark of the CLI the agent runs where the vendor's rules allow it (the `>_` of Codex, the mark of Grok CLI), and by a plain shape with the provider's name written next to it otherwise (Claude, Gemini). The name of the CLI is in the tooltip, and on top of an agent's card in the Office when its CLI has no mark of its own ("Claude Code", "Gemini CLI", "OpenCode"); when it is not known, or a provider's agents run more than one, the provider's name stays. See "CLI marks" below.

The header stays silent while everything arrives: a line appears only when a source stops answering. Long explanations sit behind "how to read this". A status bar item shows how many decisions wait ("Regia · 3 to decide · 1 today"), and a desktop notification tells you when something new is waiting; it is never repeated for the same thing.

If you run third-party code in an audit sandbox that writes status files (see "The audit sandbox" below), the panel shows it: "2 in sandbox" and "3 blocked" in the scoreboard, a lock on whoever is running something, a fenced **Sandbox** room in the Office that they walk into while the run goes, a red flash at every blocked attempt, and on a click the run itself, live, then its log. Without such a sandbox none of this appears.

The panel updates by itself every few seconds, follows Orca's light or dark theme, and stops its animations when your system asks to reduce motion. Its colours come in four templates, picked in the **[ prefs ]** box of the top bar (see "Colors" below).

| | |
|---|---|
| ![The Queue: three decisions to take now, then every open item in lanes by project](assets/queue-dark.webp) | ![The Office in the light theme: a map with one room per project and an avatar per agent](assets/office-light.webp) |
| ![The Overview in the light theme](assets/overview-light.webp) | ![The Queue in the light theme](assets/queue-light.webp) |

## Install

```sh
orca plugin install cryptosecco/orca-regia-plugin --json
```

Orca answers with what the plugin would be granted and a command to approve it. Read that list (it is the one below), then run the command it prints. To try it from a folder while you change it: `orca plugin dev load <folder> --json`.

Needs Orca 1.4.291 or newer (it reads Orca's agent session history when you ask for it). English only, for now.

## With a paired Orca server

If Orca on this computer is the window and a paired Orca server holds your bots and projects, the plugin can read the server too. **It is off until you turn it on.** When Orca knows a paired server, a **Paired servers** menu appears at the bottom of the Overview: off (the default), every one, or one of them. The pick is kept in the plugin's own storage; picking sends nothing to any bot. While it is off, the bots of a server are listed with nothing about them, and the plugin asks the server nothing itself, except when you click one of its bots (see below). A bot that lives on a server has a small server mark and the server's name, as Orca calls it, on each of its tiles: the cards and the diagram of the Overview, the Hierarchy, the Office, the Queue by bot and the Chats view. This holds while the server is off in the menu too. A long name is cut with an ellipsis before the bot's own name is, and is whole on hover. In the Office, a bot on the couch has the mark only, like its own name. Any other agent on a server has the mark, with the name on hover.

With a server picked, the plugin runs the same read commands against it (`--environment <name>`): a bot's items, work and chats from the server the bot lives on, and workspaces, messages, orchestration workers and automations from this computer and from every server picked, joined. The effort of orchestration workers (`orchestration worker-show`) is asked on this computer only: a server's workers show their platform and model without it. Which servers exist it learns from Orca's CLI (`bot list`, and what `worktree ps` says it left out). A bot of a server with the same name as one of yours is told apart by the server mark.

- **What you click about a bot of a server goes to that server, or nowhere.** The question is read again there and your choice is sent there, and only to a bot on the same computer as the item: an item's number means something only where the item is. Otherwise nothing is sent and the card says why. A click that opens a chat or a tab opens the server's own, never one of this computer with the same path. Orca's workspace list often leaves paired servers out: the id to open comes from that server's `worktree ps`, and never leaves the worker. A git worktree of a server, which Orca does not open yet, opens its bot's home instead, and the panel says so. A click on a bot of a server opens its chat also while that server is off in the menu: the worker then asks that one server for its tabs (`worktree ps`), once, to find the bot's home.
- **A server that does not answer** is named in the header once it has been silent for a minute; one that never answered since the panel started is named at once. Its bots and what they had stay on screen as they were last read, marked “not updated” from the first missed read, and it is not asked again for a minute, or until Orca's bot list finds it again ("refresh" asks it anyway). Silent means its own lists (workspaces, messages, workers, automations) did not answer, or it cannot be reached. One slow read about one bot (a bot with hundreds of chats) is not silence: that bot and that read are skipped for a minute, and the rest of the server is read as usual. A choice already sent to it is remembered meanwhile, and a question you were already told about does not notify you again when the server comes back. If the panel starts while the server is silent, there is nothing read yet to keep.
- A command to a server crosses the network, so those run up to six at a time; commands to this computer still run one after another. Each read of a round is given 30 seconds; after the first one that runs out, the rest of that round to the same computer gets 10. A round that takes long is not a stopped one: "Not updating" shows only when no new picture has come for 30 seconds plus twice the time the last round took, five minutes at most.
- Not shown for a server's bots: their pictures, which are files on the server.

## Context use

**Show context use**, in the **agents** section of **[ prefs ]**, shows how full each Claude Code chat's context window is, with no state file. It is off at first; while it is off nothing more is read or sent to the panel. While it is on, the rings, the scoreboard, the cards and the **Context** view work as described in "The optional state file".

- **The tokens** are those of the last reply in the chat's own transcript: input, cache written and cache read, as Claude Code counts them. Replies of sub-agents and error messages do not count. After a compaction there is no number until the next reply.
- **The window** is the one Anthropic's documentation gives for that exact model: 1M for the Fable models, Sonnet 5 and later, Haiku 5.5, and Opus 4.7 and later ([model configuration](https://code.claude.com/docs/en/model-config)), 200K for the older ones with a single window ([models overview](https://platform.claude.com/docs/en/models/overview)), 1M for a name that ends in `[1m]`. Opus 4.6 and Sonnet 4.6 can have either, and the transcript does not say which: for those, and for any model not listed, the panel shows the tokens and "window unknown", with no percentage.
- **Which chat a transcript belongs to** is worked out from Orca's session history, by workspace and title. When two running sessions match, or none does, there is no number.
- **No number, and why.** Agents of other CLIs, agents on a paired server, chats with no match, no transcript or no reply yet show a dash with the reason.
- **With a state file too, the file wins** for every agent it gives a context for. The transcripts fill in only the others.

It reads while a panel is open, at most the end of each transcript that changed (and once a minute of one that looks unchanged), and asks Orca for the session history at most every 30 seconds.

## Last recorded account

**Show last recorded account**, in the **agents** section of **[ prefs ]**, shows the last Claude account recorded for each Claude Code chat on this computer: on every row of the Chats view, on the bots' cards in the Overview, and in the Office. It is off at first; while it is off nothing more is read or sent to the panel.

- **What is known is the organization.** Claude Code writes in a chat's transcript the ids of the organization and of the person the session belongs to, more than once. The last of those lines counts. `orca account list` names the organization but gives no person id, so the plugin cannot match the person. The panel therefore shows the organization ("org Acme"), and the tooltip gives the email of the one account Orca has there and says that the person is not confirmed: somebody else in that organization may have run the chat.
- **"Last recorded" is not always "current".** Those lines are written from time to time. A chat moved to another account shows the earlier one until Claude Code writes a new line, and it may not write one.
- **The label** is the organization's name. When that name contains an email address, is missing, or is shared by two organizations, it is "org of" and the part of the email before the @ (with more of the domain, the organization's name or a number when two accounts would share it). The full email is only in the tooltip.
- **A dash and the reason** stand where even that is not certain: the chat's transcript cannot be told, does not say, or names an organization Orca has no account for; Orca has two accounts in the organization; or transcripts on this computer name two people in it. The account selected in Orca is the one for new launches and says nothing about a chat already open, so it is not used.
- **A bot** shows the one of its Home Chat; the Chats view shows the one of each chat.
- **Chats on a paired server** have a dash: `orca account list` answers for this computer only.

The chat's transcript is found as for "Context use". Those lines in it are not documented by Anthropic: if a later Claude Code writes them differently, the accounts become dashes.

## Platform and model

Agents, bots, their workers and the Queue's items carry a small label with what they run on, such as "Claude · Opus 5.5"; the exact id and the effort are in the tooltip. The **platform and model** section of the **[ prefs ]** box, in the top bar, turns the labels off or makes them long ("Claude Code · claude-opus-5-5 · effort xhigh"). The model comes from the optional state file, or from Orca for orchestration workers. When neither says, the label shows the platform alone: nothing is guessed.

## Colors

The **colors** section of the **[ prefs ]** box, in the top bar, picks the panel's colour template. The change shows at once, without reloading the panel.

- **Classic** (the default): the dark terminal look of the pictures above, on light paper when Orca is light.
- **Orca**: the colours of Orca around the panel. It reads the theme variables Orca passes to its panels, so it follows Orca's light or dark theme and any change to it, live; the status colours are Orca's own.
- **Terminal**: green phosphor on a dark screen, whatever Orca's theme.
- **High contrast**: black on white, or white on black when Orca is dark; text at 7:1 or more, for bright light.

Text keeps a contrast of at least 4.5:1 (WCAG AA) in Orca, Terminal and High contrast, and in Terminal and High contrast the red, amber, green and blue of the states stay apart with the common colour blindnesses too. The pick is kept in the plugin's own storage, like the other preferences in that box; it is not a setting, so it adds nothing to what you approved.

## What it is allowed to do

It is a full-access plugin (`trusted-worker`): part of it is Node code that runs with your user account. It has to be, because Orca's plugin API has no way to list bots, their items or the messages between agents; the plugin gets those by running Orca's own CLI (`orca`; on Linux `orca-ide`).

It asks Orca for seven capabilities:

| Capability | Used for |
|---|---|
| `workspace:read` | listing workspaces, to take you to one on a click; hearing when one changes |
| `agent:read` | hearing when an agent's status changes. The CLI is read on the plugin's own timer, so an event does not start a read of its own |
| `workspace:write` | the click: show a workspace, focus a terminal, show the right sidebar. Nothing else is written |
| `notifications:show` | the desktop notification; a setting turns it off |
| `storage:own` | remembering which waits you were already told about, which lanes you collapsed, which bot receives your choices, which paired servers you read, the colour template and how platform and model show, which optional fields the Chats view shows, whether context use and the last recorded account show, which choices were already sent, the teams you corrected by hand and which bots were seen writing to each other, the hierarchy, and which bot was already sent which rule |
| `settings:own` | reading the settings below |
| `history:read` | the model and the tokens on the rows of the Chats view, context use, and the last recorded account of each chat, all off at first: while the view (for the last two, a panel) is open and one of them is on, the list of the 200 most recent agent sessions of this computer (`agent.listSessions`: title, workspace, tokens, never the conversation) |

### What it reads

- **The Orca CLI**, from a fixed list of thirteen read commands, one at a time except `worker-show` and `dispatch-show`, which run in the background, two of each at most at once, and `account list`: `bot list`, `bot item list`, `bot work list`, `bot chats`, `worktree ps`, `automations list`, `orchestration inbox`, `orchestration worker-list`, `orchestration worker-show --dispatch <id> --full` (in the background, once for each dispatch of this computer that `worker-list` lists with its agent, the 24 most recent at most, for the effort its worker was started with; never while platform and model are hidden in **[ prefs ]**), `bot item show <number>` (only right before sending a choice), and two more only while the Chats view is on screen: `bot chats --all`, which also lists the closed chats, in place of `bot chats`, and `orchestration dispatch-show --task <id>` (in the background, for workers of this computer still running or failed, once for each state, 40 at most; only who started the worker, who runs it and when it ended are kept). The thirteenth is `account list --agent claude`, only with "show last recorded account" on in **[ prefs ]** and a panel open, every five minutes at most (after a minute if it did not answer or a chat's account is not in it): of each Claude account the organization's id and name and the email are kept, in memory only, and the rest of the answer (usage, which account is selected) is dropped at once. The plugin has no command that selects, adds or removes an account. A bot enters a command only by its id; a dispatch and its task only by the ids `worker-list` gives them; a paired server only by its name or id, and only once you picked it in the **Paired servers** menu. On Linux the CLI is `orca-ide`; plain `orca` there is the GNOME screen reader, and the plugin never runs it.
- **`~/.orca/bots/<bot>/bot.json`**, for the bot's id, name and avatar; and the bot's uploaded picture in that folder, if it has one (up to 1 MB, checked to be a real image, links refused).
- **Orca's own mascot pictures**, from the Orca app on your machine, for bots that use one. The plugin does not ship them.
- **Orca's own list of the bots on your paired servers, only when `bot list` shows a bot that lives on one.** The CLI lists those bots without their picture, and the bot's folder is on the server. The Orca app on this computer keeps the list for its sidebar in its local storage (`Local Storage/leveldb` in Orca's data folder, entries named `orca.bots.pairedHostList…`). The plugin reads those files as bytes (only `NNNNNN.log` and `NNNNNN.ldb`, up to 8 MB each), keeps the entries with that name, and takes each bot's id, name and avatar from them. Nothing else in that storage is decoded or kept. With no bot on a paired server, the folder is never opened.
- **`~/orca/sandbox/`, only if that folder exists**: the status files in `attive/` (only `*.json`, up to 64 kB each, links refused) and, when you open a finished run, its log in `registri/` (only a `.log` file named by that run's status file, up to 512 kB). See "The audit sandbox". If the folder is not there, nothing in it is read or watched.
- **The end of Claude Code's own transcripts, only with "show the model of each chat" on in [ prefs ] and the Chats view open, or with "show context use" or "show last recorded account" on and a panel open** (`<root>/*/<session>.jsonl`, the last 256 kB, links refused for the file and its project folder, only the sessions that match a chat or an agent on screen, with at most the five most recent closed chats of each bot, when the file changed, and once a minute when it looks unchanged). Those files hold the conversation; the plugin keeps the model id and the token counts of the last reply and, for the account, the two ids (organization and person) of the last line that says whose session it is, and drops the rest. The roots are the `projects` folders of `~/.claude`, of Orca's own Claude profiles (`claude-profiles/<id>/home` in Orca's data folder), and of the configuration folders Orca has seen in use, which it lists in `claude-observed-config-dirs.json` in the same data folder (read up to 64 kB). Only folders inside your home, 20 of each kind at most; the disk is not searched. A chat resumed with another profile writes to a new file: once a minute the plugin looks for a newer one in the project folder of the same name under each root, and every ten minutes in all their project folders.
- **Nothing else.** In particular, no file of your projects.

A command goes to this computer unless it names a paired server: the variables that point Orca's CLI elsewhere (`ORCA_ENVIRONMENT`, `ORCA_PAIRING_CODE`, `ORCA_REMOTE_PAIRING`) are removed from its environment.

Messages between agents are read whole by the worker and cut to subject and first line before anything is shown or stored. Tool input and terminal previews are dropped.

**What of a conversation is shown.** Titles come from Orca, and a title is often the start of a chat's first message. A bot's card shows the first line, up to 130 characters, of the last thing its latest chat said and of the last thing you asked it. The Chats view, and the line in the Office and in the lists under the numbers at the top that says what an agent is doing, show no message text unless you turn it on (see "The Chats view"). No prompt is shown in full.

### What it sends, and only when you ask

One command writes, and only when you picked a bot, or "the bot that asked", in the Queue's **Send choices to** menu and you click an option of a question: `orca orchestration send --from regia --to bot:<id> [--item <number>] --type status --subject "Regia · choice · item <number>" --body-file -`. It sends a status message to that bot (in the item's chat when the item is that bot's and that chat is not a group of bots', in its Home chat otherwise) with the item, the question, the option you clicked with its exact label, and the time. The text comes only from the item as Orca has it, read again a moment before; the message body goes on standard input, never on the command line. No capability covers this: it is the CLI the plugin already runs. For an item of a bot on a paired server the same command carries `--environment <server>` and runs there. See "Choices".

A second command writes, and only when you click **Apply to bots…** in the Hierarchy view, read the preview and confirm it: `orca orchestration send --from regia --to bot:<id> --type status --subject "Regia · hierarchy rules" --body-file -`, once for each bot that has a level. It sends that bot a status message in its Home chat with its rule: its team and level, who it reports to, who it must not write to directly, who reports to it. The body goes on standard input; the names in it are cut to one line each. A bot that already got the same rule is not sent it again (the plugin keeps a fingerprint of the last rule sent to each bot in its storage). It is a message, not a setting: Regia changes no file of any bot. See "Teams and hierarchy".

### Closing an agent's terminal

In the Chats view, an agent that runs in a terminal of this computer, and for which Orca gives a session id, has a **close** on its row. The first click only asks, in the row itself, with the focus on "cancel"; **Esc** cancels too. That click also gets a confirmation from the plugin's worker: a random token for that agent as it is at that moment (its terminal, program, state and since when), good once and for one minute. **Close terminal** sends it back; without a valid one the worker runs nothing. It then runs, in this order: `orca terminal list --worktree path:<path>`, to find the terminal's handle; `orca worktree ps`, to see that the agent is still there and as it was; `orca terminal close --terminal <handle>`, once. If the agent has started working or changed state since the first click, has moved, or its terminal is not found or is not the only match, nothing is closed and the panel says so. If Orca does not answer the close, the panel says that the terminal may have closed, and nothing is tried again. The agent in that terminal stops; what it had not saved is lost. The panel sends only the key of the row and the token: the path and the handle come from Orca. Bot chats, agents in Orca's own chats, agents without a session id (another agent could be in their pane by the second click) and anything on a paired server have no such button, and the worker refuses them.

### What a click opens

A click on an agent, a workspace or a terminal goes through Orca's plugin API (`terminal.focus`, `workspace.open`). A click on a chat link ("open chat", "answer in <bot>'s chat", a bot in the Office or in the diagram) runs one more command of the fixed list, and only then: `orca bot chats open <chat id> --bot <bot id> --focus`. It gives that chat its tab in the bot's workspace again, also when Orca had closed it, and brings it to the front. It sends nothing to the bot. A bot's card opens its Home Chat; a bot in the Office opens the chat it is showing there, or the bot's workspace when Orca gives no address for that chat; an item of the Queue opens the chat it came from, or the Home Chat when Orca does not say; a row of the Chats view opens its own chat. The bot's id comes from `bot list`, the chat id from `bot chats` or from the item you are answering; each must have the shape of an id, or the command does not run. For a bot on a paired server the command carries `--environment <server>`, and the bot's workspace is opened too; a server that did not answer in the last minute is not asked again. If Orca does not have the command yet (it is missing from older versions), refuses or does not answer within 10 seconds, the click opens the bot's workspace as it did before 0.9.7, and a note on screen says why.

### The Chats view

Each chat has one status, the first of these that holds:

1. **Needs you**: it is waiting for your answer, or one of the workers it started is, or one of its queue items is (an item that names no chat counts for the Home Chat).
2. **Working**: it is replying, or a worker it started is running.
3. **Failed**: its last turn failed, or a worker it started failed in the last half hour and nothing newer runs.
4. **Done**: it finished in the last half hour; for an agent in a workspace, also when you have not read it yet.
5. **Idle**: everything else.

With the keyboard, in this view only: **N** and **Shift+N** go to the next and the previous chat that needs you (opening a folded group or clearing a filter that hides it), **J** / **K** or the arrows move one by one, **Enter** opens the chat or folds the group, **1** to **5** switch the five status filters, **Esc** clears them. They do nothing while you type in a field, use a menu or have **[ prefs ]** open.

Three more fields per row are off at first, in the **chats view** section of **[ prefs ]**: the **model** (from the chat's Claude Code transcript; for another agent's or an unmatched worker, the one Orca started it with) and the **tokens** it used in all, as Orca's session history counts them. That history does not say which chat a session belongs to, so the plugin matches them by workspace and title: a chat it cannot match shows neither, and of two sessions with the same title in the same workspace it takes the running one, then the newest. Chats of a paired server show neither.

The third is the **text** of the chat:

- **Off**, a row has its title, status and reason, program, time, project and workspace, and the bot that started it; the worker sends the panel no message text for this view. The title is Orca's own, often the start of the first message.
- **On**, a row also has up to 240 characters of the last reply. A bot's chat with no reply shows the last thing you asked there instead. In the Office and in the lists under the numbers at the top, an agent that Orca gives no activity for shows the first line of its last message, up to 90 characters; that text never goes into the Queue or a notification. This holds for chats of a paired server too. The text comes from the Orca CLI, goes to the panel only, and is not stored.

The view has no refresh of its own: it is drawn from the reads the panel already does. When you open it one round starts at once and reads the closed chats of every bot; from then on they come with the rotation (see **Slow refresh**). Leave the view and those reads stop within 15 seconds. The rules come from [Mission Control](https://github.com/sartorijr92/orca-mission-control) by Junior Sartori (MIT, see [NOTICE](NOTICE.md)).

Until Orca has answered who started a worker, and always for workers of a paired server, that worker does not count for the chat that started it, and its "via" is the bot Orca gives to its workspace.

### What it never does

- No network of its own: it makes no request to any server, and Orca's panel frame has no network anyway. Orca's CLI talks to your paired Orca servers when it lists bots; the plugin asks it to read them, or to send them a choice, only for the servers you pick.
- No telemetry, analytics or tracking of any kind.
- No dependencies: no package is installed, nothing is downloaded, there is no build step.
- No writing outside its own storage in Orca. It creates and changes no file.
- No closing of a chat, and no closing of a terminal without your confirmation.

## Settings

Everything works with nothing set. Settings → Plugins → Regia:

| Setting | Default | What it does |
|---|---|---|
| **Bot that holds the queue** | empty | If one bot orchestrates the others, write its name or id: the Queue becomes that bot's items, in lanes by project. Empty: the Queue shows the open items of every bot, in one lane per bot. |
| **Read priority and project from item titles** | on | See "Titles" below. Off: titles are shown as they are. |
| **Project order** | empty | Project names separated by commas, in the order you want their lanes. Others follow alphabetically. |
| **Animations** | follow the system | "Off" stops them always. |
| **Notify when something new is waiting on you** | on | |
| **Slow refresh, in seconds** | 20 | While the panel is open, the queue, agent states and messages are re-read 4 seconds after the previous read ends; everything else in turns, and this is about how long a full turn takes (10 to 300; longer when a read takes long). With no panel open the CLI is read once a minute, so the status bar and notifications can lag by up to a minute; opening the panel reads again at once. |
| **Bots not there yet** | empty | Names shown dashed in the diagram until a bot with that name exists. |
| **State file (optional)** | empty | See "The optional state file" below. Empty: off. |
| **Orca CLI executable** | empty | Only if the CLI is somewhere unusual. Empty: the CLI of the Orca app on this machine, then the PATH (`orca`; on Linux `orca-ide`, because a plain `orca` there is the GNOME screen reader and the plugin never runs it). |

### Choices

In the Queue every option of a question is a button, one per line, with the recommended one marked. An item with several questions gets one group of buttons per question.

The bot that receives your choices is picked in the Queue, in the **Send choices to** menu under "Decide now": nobody (the default), the bot that asked, or one of your bots. The pick is kept in the plugin's own storage; picking a bot sends nothing.

- **Nobody picked (the default).** Nothing is sent. A click marks your choice on the card, copies the answer to the clipboard when the panel is allowed to ("Item 12: One more review round"), and opens the chat of the bot that asked, where you paste or write it.
- **A bot picked.** A click sends your choice to that bot as a status message, once: the item, the question, the option with its exact label, the time. The plugin first reads the item again; if the question changed or the item no longer waits on you, nothing is sent and the card says so. While it goes out and afterwards the buttons of that question are off; the card shows "Sending…", then "✓ Sent to <bot> at 10:42", or "Not sent: <why>" and you can try again. A choice is remembered (in the plugin's storage) until the item stops waiting on you or asks something else, so a double click, a second panel or a restart never sends it twice. The card stays until the bot updates the item.
- **The bot that asked.** The same, but each choice goes to the bot whose item it is: a choice on Atlas's item to Atlas, one on Sage's item to Sage. Use it when several bots ask you things and each keeps its own items. With paired servers read, an item of a server goes to its bot on that server.
- **Where the message lands.** A choice on the receiving bot's own item goes to the item's chat. When that chat belongs to a group of bots, which takes mail only from its members, it goes to the bot's Home chat instead, with the item's number in the subject and the body. A choice on another bot's item goes to the receiving bot's Home chat, with the owner named.
- **Create bot cards.** When an item that waits on you mentions a Create bot card and has no options of its own, the Queue shows a note on it: Orca draws that card only in the bot's chat, so the note's button opens that bot in Orca, like the item's own link. The chat's title is a hint, not a promise: the card is in the chat the bot posted it from. The proposed bot's name is shown only when the text gives it with `--name` or in bold right after "proposed"; the note is found by its English words.
- It is up to the bot to record the choice on the item; Orca gives plugins no way to answer an item for you. Nothing is ever chosen for you, not even the recommended option.
- A question you can answer with several options sends each option on its own.

### Teams and hierarchy

**Teams.** With more than one team the Overview groups the bot cards by team, the Office splits the bots' room into one per team, and the diagram becomes a tree with one frame per team instead of a single centre. Orca's CLI does not say which team a bot belongs to, so the panel proposes the teams from what it already reads, strongest signal first:

1. bots that are members of the same group chat in Orca (`bot chats` lists it for each member);
2. bots that wrote to each other (the connected groups of `orchestration inbox`; only mail between two bots counts);
3. bots with a workspace in the same project (`worktree ps`);
4. bots left alone stay with the other lone bots of the same computer.

A weaker signal brings a lone bot into a team but never merges two teams. The bots are split only on strong evidence: at least one group chat, or at least two sets of bots that write among themselves and not to each other. One orchestrator writing to some of the bots, a shared project or a second computer separates nobody: then there is one team, "All bots", and the panel looks as it did before teams existed. Who wrote to whom is remembered in the plugin's storage, because the CLI only returns the last 40 messages and teams would otherwise dissolve by themselves. In the **Hierarchy** view you can rename a team and move a bot to another team or to a new one: a team you touched is yours, and the proposal no longer changes it. "back to the proposal" forgets the corrections.

**Hierarchy.** "Start from 3 levels" gives Owner › Lead › Worker, with one lead per team (the bot that holds the queue if it is in that team, otherwise the one that exchanged most mail inside the team). The first level is you. Drag a bot onto a level, or pick the level in the bot's menu; drag a level or use its arrows to reorder; add, rename and remove levels (two to eight). A bot reports to the bots of its own team on the level above it. Three rules say who may write to whom: whether a bot may write above the level it reports to, whether bots on the same level of a team may write to each other, and whether between teams every bot, only the leads, or nobody writes. The diagram draws the tree, and the hierarchy is saved in the plugin's storage.

**Outside the rules.** Two things are flagged, in red in the diagram, in a list in the Hierarchy view, with the count on its tab and one desktop notification for each new one: a bot that has an open question for you while it should go through its lead, and a message between two bots that may not write to each other (only messages that arrived after the hierarchy was last saved). This is what the panel can see: Orca does not enforce the hierarchy, and mail the CLI no longer lists is not checked.

**Apply to bots.** Defining the hierarchy sends nothing. The button shows the message each bot would get; "Send" then sends them, one per bot, once. Change the hierarchy and only the bots whose rule changed are sent a new one, after a new preview. The command is in "What it sends, and only when you ask". A bot on a paired server gets its rule only while that server is turned on in **Paired servers**.

### Titles

If you (or the bot that keeps your queue) write item titles like this, the Queue sorts them by priority and deadline and groups them by project:

```text
🔴 Website · Approve the pricing page · ⏰ 24/12 17:00
```

| Part | Meaning |
|---|---|
| the dot | 🔴 today or overdue, 🟠 within 3 days, 🟡 this week, ⚪ whenever |
| `Website` | the project, up to the first `·` |
| `⏰ 24/12 17:00` | an optional deadline: day/month, and optionally the time. `⏰ 24/12` means by the end of that day |

A deadline of today, or one already passed, moves the item to the top whatever its dot says. A title written any other way is left exactly as it is, with no priority and no project: nothing is guessed. Dates are day first, then month.

### The audit sandbox

There is no setting for it. At every round the worker looks whether `~/orca/sandbox/` exists; if it does not, that is the end of it: no file is read, no folder is watched, and the panel shows no room, lock, count or error about it.

If it exists, the worker reads, and only reads, what a sandbox tool keeps there while it runs third-party code:

- `attive/<id>.json`, one per run in progress, removed when the run ends. `<id>` is `<yyyymmdd-hhmmss>-<name>-<pid>` and must match the `id` field. Fields: `stato` (`avvio`, `in_corso`, `chiusura`), `pid` (the run's process: a file whose process is gone is ignored), `agente`, `bot`, `terminale` (the Orca terminal handle, which ties the run to an agent in the Office), `worktree`, `workspace`, `scheda`, `cartella`, `comando`, `nome`, `inizio` (ISO time), `rete` (`si` or `no`), `dominio`, `tempo_max`, `cpu_max`, `mem_max_mb`, `bloccati` (attempts blocked so far), `memoria_mb`, `processi`, `secondi`, `registro` (the path of the log, of which only the file name is used). Missing or `null` fields stay empty. `*.json.tmp` files are ignored.
- `registri/<name>.log`, the log written when a run ends, read only when you open that run.

A run that ends stays in the Office for a quarter of an hour, so its log can still be opened. The plugin never writes, deletes or launches anything there. The format comes from a small macOS sandbox script (Seatbelt) we use for audits; it is not a standard and may change.

### The optional state file

Orca's CLI and plugin API tell the plugin which agents exist and what state they are in. For orchestration workers, `orchestration worker-list` also gives the agent and its model, and `orchestration worker-show` the effort it was started with (a dispatch that reuses a worker already running in the same terminal launches nothing, so it shows the effort of the dispatch that started that worker, with the same agent and model); for every other agent they do not tell which model it runs, nor how full its context window is (for Claude Code chats, "Context use" above can work it out) or which files it touches. If you have a tool that writes that to a JSON file, give its path here and the Office gains model, effort, context and cache for each agent, and a fifth view, **Overlaps**, shows when two agents touch the same files.

If the file also carries the context window (`contesto` and `finestra` below) of at least one agent, the panel shows it wherever that agent is:

- a ring on the frame of its picture, in the Overview, the Office map and the Office list: it fills clockwise from the bottom-left corner, green below 60%, amber from 60%, red from 80%, with the number next to it;
- in the scoreboard, "context ≥80%" and "60-80%" with how many, only when somebody is there; a press lists them;
- one more view, **Context**, with everybody in order.

![The Context view: bots and agents, fullest context window first, with marks at 60% and 80%](assets/context-dark.webp)

An agent without both numbers has no ring and no percentage: nothing is estimated. Without a state file, or with one that carries no context, none of this appears and nothing else is read to find out, unless you turn on "show context use" (see "Context use").

A bot can have several chats, and its picture shows the most active one. Its ring and number are meant to be those of its **Home chat**: the one session in its folder whose `nome` is `Home`, as Orca titles that chat (Claude Code adds two words when the name is taken, `Home-quiet-river`). The bot's other sessions that carry both numbers get a row of their own, named after them and marked "other chat of …", in Context and in the two lists of the scoreboard. The bot has no number when no session is its Home, or when two are.

An earlier Home whose process is still running has the same name, so `orca bot chats` is used to tell it apart, with the session's `fermoDaSecondi`: a session that has been idle (no sub-agent at work) since more than two minutes before the Home chat last moved is not taken as the Home, and while the Home chat has not been used yet only a session working since it was opened is. What the CLI said is set aside when it could not be read again for ten minutes. This is a judgement from names and times, since the file carries no chat id: without `fermoDaSecondi`, or with an earlier Home that is still working or stopped only moments before, its number can show as the bot's.

If that file stops being written (its `aggiornato` time is more than a minute old), the panel says so: a red band on top of every view and a red status bar item, "State file stopped", with since when. Its last data stays on screen, marked "not updated since 10:53", while agent states keep coming from the Orca CLI. Restart whatever writes the file, or clear the setting.

Without a state file set, and with "show context use" off, none of this exists: nothing is missing from the other views, no file is looked for, and no warning about it is ever shown.

#### What the file holds

While the file is fresh, the rooms and the agents of the Office are the ones it lists, with the states it gives: write every agent you want to see there, not only the ones you have numbers for. When it stops, they come from the Orca CLI again.

The names are Italian, like the rest of the code, and the states are the words below, exactly as written. Every field is optional unless it says otherwise; a missing or `null` one stays empty in the panel. It is not a standard and may change: the code that reads it is `normaMotore` in `src/norma.ts`.

| Field | Meaning |
|---|---|
| `aggiornato` | **required**: when the file was written, as an ISO time or in milliseconds. Rewrite the file at least once a minute, even when nothing changed. Write it to another name and rename it, so that it is never read half-written |
| `progetti` | the rooms of the Office: a list of `{ "nome", "schede", "agenti" }`. `schede` is a list of tab names (or of `{ "nome" }`) |
| `incroci` | the overlaps: a list of `{ "tipo", "percorso", "agenti" }`, with the names of the agents that touch that path |

Each agent in `agenti`:

| Field | Meaning |
|---|---|
| `nome` | its name. For a bot's Home chat write `Home` (or `Home-two-words`): it is the session the bot's context window is read from |
| `stato` | `al lavoro` (working), `aspetta te` (waiting on you), `errore` (error), `finito` (done), `fermo` (idle, the default) |
| `contesto` | **for the context window**: the tokens in the context now, a number above zero |
| `finestra` | **for the context window**: how many tokens the model's window holds, a number above zero |
| `terminaleOrca` | the Orca terminal handle (`term_…`, as `orca terminal list` prints it): it ties the agent to its terminal, so that a click goes there |
| `cartella` | its working folder, as a full path. A session whose folder is in `~/.orca/bots/<bot>` is that bot |
| `tipo` | `interattiva` or `in background` for a Claude Code session; `agente <name>` for another CLI (`agente codex`) |
| `modello`, `sforzo` | the model; the effort: `low`, `medium`, `high`, `xhigh`, `max` |
| `dettaglio`, `domanda` | what it is doing, in a line; what it is asking you |
| `fermoDaSecondi` | for how many seconds it has been in this state |
| `cacheScadeTraSecondi` | in how many seconds its prompt cache expires; negative: it expired that long ago |
| `subAgentiAttivi`, `subAgentiConclusi` | a list with one entry per sub-agent at work; how many have finished. An entry can be a short line of text (`"builder: Write the migration"`) or an object with any of `tipo` (its agent type), `descrizione`, `modello` and `daSecondi` (for how many seconds it has been running); Claude Code's own names, `subagent_type`, `description` and `model`, are read too. Each one is a line under the count on the agent's card: what it is, then its model and how long, when given. Six lines at most reach the panel and four are shown, with "+N more" after them. Entries of any other kind only count |
| `tocca` | the files it touches: paths, or `{ "percorso" }` |
| `ruolo` | a word shown next to its kind |

An example, with everything invented:

```json
{
  "aggiornato": "2026-06-10T12:00:00Z",
  "progetti": [
    {
      "nome": "orbit-api",
      "schede": ["rate-limits"],
      "agenti": [
        {
          "nome": "Rate limits: middleware and tests",
          "stato": "al lavoro",
          "dettaglio": "Running the test suite",
          "tipo": "interattiva",
          "terminaleOrca": "term_demo_rate",
          "cartella": "/home/demo/code/orbit-api-rate-limits",
          "modello": "opus-5-5",
          "sforzo": "high",
          "contesto": 656000,
          "finestra": 1000000,
          "fermoDaSecondi": 540
        }
      ]
    }
  ],
  "incroci": []
}
```

That agent shows 66%, in amber.

## Limits

- Orca's CLI returns up to 50 open items per bot and the last 40 messages; the panel shows those.
- A bot's mascot is read from the Orca app: on macOS at its default location; on Windows the app that runs the plugin, wherever it is installed, then `%LOCALAPPDATA%\Programs\orca`. Elsewhere the bot gets a drawn icon derived from its name; uploaded pictures and emoji avatars work everywhere.
- Teams are a proposal from group chats, mail and projects, not something Orca reports: two teams whose bots write to each other look like one until you split them by hand in the Hierarchy view. The hierarchy is advice sent to the bots as a message; whether a bot follows it is up to the bot, and the panel only flags what it can read.
- Names in the message list are inferred: Orca's mail records terminals and sessions, not names.
- `orca bot list` also asks your paired Orca servers, and one that hangs can keep it from answering: the last full list then stays on screen, marked as old, and is asked again every minute.
- A bot that lives on a paired server shows the emoji or the mascot it has in Orca, as Orca's sidebar on this computer last saw it. A picture uploaded for it is a file on the server, which neither Orca's CLI nor its plugin API hands over: it is shown only when a bot on this computer has the very same upload (a bot you moved to the server keeps it); otherwise that bot shows its initials. If Orca's data folder is somewhere unusual, or a later Orca keeps that list differently, those bots get a drawn icon too.
- Developed on macOS. The Windows and Linux support comes from contributors and is covered by tests that simulate those systems.
- Tested on a real Windows 11 desktop (Orca 1.4.283, local) with 0.9.0: the CLI answers, the status bar and the panel load the bots. With 0.8.5 on the same Orca every CLI call failed, even with the CLI's full path set: so the worker there most likely still starts without `APPDATA`, and the fix is needed after 1.4.280 too.

- Context use from the transcripts: Claude Code may compact a chat well before its window is full (near 367K tokens on models with a 1M window, unless you raise it with `/autocompact`), so on those the 60% and 80% marks may never light. With `CLAUDE_CODE_DISABLE_1M_CONTEXT=1` those models have 200K, which the transcript does not say: the percentage is then too low. A chat whose last reply is more than 256 kB from the end of its transcript, as after a very long tool result, has no number and no model until the next one; what was read before is not kept, because only reading the whole file again could tell that it is still there. A chat renamed a moment ago may have none until Orca's history has the new title.

## CLI marks

Where an agent's CLI is known, the scoreboard and the Office show its mark instead of the provider's name, or its name on the agent's card. What each vendor's trademark rules say was checked on 26 November 2026; the details are in [NOTICE](NOTICE.md).

| CLI | What is shown | Why |
|---|---|---|
| Codex (OpenAI) | `>_`, written in the panel's monospace font | the two characters its start screen opens with; no logo file |
| Grok CLI (xAI) | the mark its start screen draws in braille, dot for dot (`panel/marchi/grok-cli.svg`), white on dark, black on light | xAI's brand guidelines allow its marks to accurately refer to its services |
| Claude Code (Anthropic) | a circle and the name "Claude"; "Claude Code" on the agent's card | Anthropic allows its marks only as it specifically permits, in materials approved beforehand; a plain-text mention is fine |
| Gemini CLI (Google) | a triangle and the name "Gemini"; "Gemini CLI" on the agent's card | Google licenses its brand features only after approving a permission request |

The name of the CLI, when it is known, is in the tooltip and the accessible label (otherwise the provider's), and comes back on screen if an image does not load. Codex and Grok are trademarks of their owners; they are used only to say which tool an agent runs, and imply no endorsement.

## Tests

```sh
orca plugin validate . --json
orca plugin test . --json
```

`src/generic.test.ts` runs the plugin on invented data (`demo/demo.mjs`) with nothing configured, and checks what the worker reads, launches and calls. The bots, projects and people in that file are made up. `src/colors.test.ts` checks the colour templates: every token set, the contrast of their text, and their section of **[ prefs ]**. `src/chats.test.ts` checks the clicks that open a chat and the Chats view.

## How it is made

| File | What it does |
|---|---|
| `orca-plugin.json` | the manifest: panel, command, status bar item, events, settings, capabilities |
| `src/worker.ts` | the worker: reading rounds that never overlap, the status bar, notifications, the click |
| `src/fonti.ts` | the sources outside the plugin API: the CLI's fixed command list, the bot folders, the optional state file, the audit sandbox |
| `src/norma.ts` | pure functions: from raw data to the picture the panel draws |
| `src/chat.ts` | pure functions: the rows of the Chats view and their status |
| `src/campi.ts` | what comes from Orca's session history and Claude Code's transcripts: the optional fields of the Chats view, context use |
| `src/conti.ts` | pure functions: the last recorded Claude account of each chat, or why it is not known |
| `src/opzioni.ts` | the settings and their neutral defaults |
| `src/protocol.ts` | the contract between worker and panel |
| `panel/viste.js` | the views as pure functions: from the picture to HTML |
| `panel/contesto.js` | the context windows: the ring, the two numbers in the scoreboard, the Context view |
| `panel/conti.js` | the last recorded Claude account of a chat, in words |
| `panel/gerarchia.js`, `gerarchia.css` | the Hierarchy view: teams, the level builder, the rules, the preview of “Apply to bots” |
| `panel/chat.js`, `chat.css` | the Chats view |
| `panel/testi.js` | every text of the panel, in one table |
| `panel/marchi/` | the CLI marks the panel ships, and the list of which provider has one |
| `panel/regia.js`, `index.html`, `regia.css` | the page: asks for the picture, redraws what changed, runs the clicks |

No build step: Orca loads the TypeScript as it is written. Code comments and identifiers are in Italian; everything a user sees is in English.

## License

MIT. See [LICENSE](LICENSE). Third-party marks: see [NOTICE](NOTICE.md).

---

Co-authored by Danilo (human) and HAL (agent) — https://agentisallyouneed.dev
