# Regia

A control room for your [Orca](https://github.com/stablyai/orca) bots, in a panel of the right sidebar. It answers four questions without opening a chat: what is waiting on you, what is in the queue, who is working on what, and how work flows between bots, workers and pull requests.

It only shows, with one exception you turn on yourself: if you pick a bot, or "the bot that asked", in the Queue's **Send choices to** menu, a click on an option of a question sends your choice to that bot (with "the bot that asked", the one whose item it is), once. With nobody picked (the default) it sends nothing, ever. It never writes to an agent or a terminal, never answers an item by itself, and never presses a permission for you. Any other click takes Orca to a chat, a terminal or a workspace; a click on a chat link opens that chat with `orca bot chats open` (see "What a click opens").

![The Overview: you at the top, the bot that holds the queue, the other bots, the agents they started and the pull requests](assets/overview-dark.webp)

The pictures on this page are mock-ups: the panel itself, on invented bots and projects.

## What you get

| View | What it shows |
|---|---|
| **Overview** | A diagram of who hands work to whom: you, the bots, the agents each bot started, the pull requests. Dashes flow toward whoever receives the work; amber means something waits on you. A bot that has something waiting on you and is working meanwhile says both ("working · 1 waiting on you"): its card stays amber, with a blue edge. Below it, one card per bot: what it is doing now, its open items, the agents it started, its next automation, the last thing it said. |
| **Queue** | One queue for every bot: the open items of all your bots, and the agents stopped in a terminal with no item, most urgent first. Four tabs (Waiting on you, In progress, Waiting, Planned), a strip of bot pictures that filters the list, and four bands (Today and tomorrow, Within 3 days, This week, When you can). Each row has its place, the bot's picture, the title, why it is there, its priority (a button: see "Priority" below) and when it last moved; an open row shows its questions with the options as buttons (the recommended one marked) and says where a choice would go. Items snoozed in Orca are left out and counted. "board" shows the same items in columns, one per state (see "The board" below). "by project" (or "by bot") switches to the lanes of before: "Decide now", up to five items, then every open item in lanes, by priority and deadline. See "Choices" below for what a button does. |
| **Flows** | The same diagram, and the recent messages between bots, coordinators and workers: subject and first line. |
| **Office** | A map seen from above: one room per project, one avatar per bot and agent. A bot is one avatar however many chats it has, showing its most active one; the workers it started are agents of their own. Who is working sits at a desk, who waits on you has a question mark, who does both types with a question mark, the others rest on the couch. A click on an avatar opens its card, with the button for its chat or terminal. The list of before is one click away ("list"). |
| **Hierarchy** | The teams your bots form: the groups of the Orca sidebar if you turn that on in the preferences, otherwise proposed from what the panel already reads and correctable by hand, and a builder for who reports to whom: levels you can drag, a level for each bot, and who may write to whom. “Apply to bots” sends each bot its rule, after a preview and your confirmation. Below, what is outside the rules right now. See "Teams and hierarchy". |
| **Context** | Only with a state file that carries it (see "The optional state file"): bots and agents together, fullest context window first, with marks at 60% and 80%. Those the file has no number for are listed at the bottom with a dash. |

Above every view, a scoreboard counts the agents working now, then by provider (only providers with someone at work), and those waiting on you or failing. Hovering or pressing a number lists exactly those agents, and from there one click goes to the agent or to the Office already filtered. Providers are shown by the mark of the CLI the agent runs where the vendor's rules allow it (the `>_` of Codex, the mark of Grok CLI), and by a plain shape with the provider's name written next to it otherwise (Claude, Gemini). The name of the CLI is in the tooltip, and on top of an agent's card in the Office when its CLI has no mark of its own ("Claude Code", "Gemini CLI", "OpenCode"); when it is not known, or a provider's agents run more than one, the provider's name stays. See "CLI marks" below.

The header stays silent while everything arrives: a line appears only when a source stops answering. Long explanations sit behind "how to read this". A status bar item shows how many decisions wait ("Regia · 17 to decide · 3 today"): the same number as the Queue tab, see "The number in the status bar". A desktop notification tells you when something new is waiting; it is never repeated for the same thing.

If you run third-party code in an audit sandbox that writes status files (see "The audit sandbox" below), the panel shows it: "2 in sandbox" and "3 blocked" in the scoreboard, a lock on whoever is running something, a fenced **Sandbox** room in the Office that they walk into while the run goes, a red flash at every blocked attempt, and on a click the run itself, live, then its log. Without such a sandbox none of this appears.

The panel updates by itself every few seconds, follows Orca's light or dark theme, and stops its animations when your system asks to reduce motion. Its colours are Orca's own, and three more templates are there to pick in the **preferences** (the gear at the top right), with the language of the panel, English or Simplified Chinese (see "Preferences" and "Colors" below).

| | |
|---|---|
| ![The Queue: one list for every bot, most urgent first, with the bot pictures as a filter, priorities and the options of each question](assets/queue-dark.webp) | ![The Office in the light theme: a map with one room per project and an avatar per agent](assets/office-light.webp) |
| ![The Overview in the light theme](assets/overview-light.webp) | ![The Queue in the light theme](assets/queue-light.webp) |

## Install

```sh
orca plugin install cryptosecco/orca-regia-plugin --json
```

Orca answers with what the plugin would be granted and a command to approve it. Read that list (it is the one below), then run the command it prints. To try it from a folder while you change it: `orca plugin dev load <folder> --json`.

Needs Orca 1.4.330 or newer. In English and Simplified Chinese.

## Open Regia as a full page

Select **Regia** in Orca's app navigation to use the main content area instead of
the right sidebar. Both views use the same worker, settings, and plugin storage.
The sidebar remains available, and the status bar command still opens it.

To open the full page from the CLI, run:

```sh
orca plugin open cryptosecco.regia --panel regia-page --json
```

To keep Regia and your workspace in separate windows:

1. From a terminal in your workspace, open the workspace in another window:

   ```sh
   orca open --new-window --worktree active --json
   ```

2. Open the Regia page with the `plugin open` command above.
3. Confirm that Regia fills the main Orca window and your workspace appears in
   the separate window.

This uses two Orca windows, not a standalone Regia window. On Orca 1.4.330,
`plugin open` opens the page in the main window, not the workspace window.
The page closes when you navigate away; select **Regia** to reopen it.

## The first time

Nothing has to be set up: the panel works as soon as Orca lists a bot, and it only reads. On a new install the Overview shows a short list, **Set up Regia**, with two to five steps depending on what you have:

- **Your bots are here**: how many bots Regia reads from Orca.
- **Does one bot coordinate the others?** If one bot hands work to the others, its items can be your queue. Regia may suggest one, with the reason written next to it: the bot that wrote to the most other bots in the messages Regia already reads, not older than 30 days (at least two, and more than any other bot; never a paused bot), or the lead you picked for the group pinned in Orca's sidebar. It only suggests. "Use <bot>" and "No coordinator" set **Bot that holds the queue** in Regia's settings for you; the "another bot…" menu only picks, and writes nothing until you press "Use <bot>". Nothing is sent to any bot.
- **What should a click on an answer do?** The same choice as the Queue's **Send choices to** menu, with what is sent and when written before you turn it on.
- **Read your paired servers too?** and **Use the groups from Orca's sidebar?**, only when there is something to read.

A step is ticked when the thing is true in Regia, or when you answer "keep it as it is". You can hide the list at any time and reopen it from the **preferences** (the gear at the top right), under "Setup".

Three more things happen once each: before the first choice you send from the Queue, the row explains what is about to leave (how many messages, and for which items, when one row answers several) and that the item changes in Orca when the bot records your choice; each view shows one line saying what it is, until you close it; and with no bots at all the Overview says so and points to Orca.

If you update from an earlier version you see only one line, "New in 0.12", until you close it: no list and no line under the views. One thing reaches you too, because it is the safer way: if choices are not sent today and you turn sending on later, the first click on an answer shows the explanation above, once. If you already send choices, it does not. If the plugin could not read its own storage when it started, it cannot tell, and shows the explanation rather than send without it. What you hid, closed or answered is kept in the plugin's own storage. Nothing leaves your computer and nothing is counted.

## With a paired Orca server

If Orca on this computer is the window and a paired Orca server holds your bots and projects, the plugin can read the server too. **It is off until you turn it on.** When Orca knows a paired server, a **Paired servers** menu appears at the bottom of the Overview: off (the default), every one, or one of them. The pick is kept in the plugin's own storage; picking sends nothing to any bot. While it is off, the bots of a server are listed with nothing about them, and the plugin asks the server nothing itself, except when you click one of its bots (see below). A bot that lives on a server has a small server mark and the server's name, as Orca calls it, on each of its tiles: the cards and the diagram of the Overview, the Hierarchy, the Office and the Queue. This holds while the server is off in the menu too. A long name is cut with an ellipsis before the bot's own name is, and is whole on hover. In the Office, a bot on the couch has the mark only, like its own name. Any other agent on a server has the mark, with the name on hover.

With a server picked, the plugin runs the same read commands against it (`--environment <name>`): a bot's items, work and chats from the server the bot lives on, and workspaces, messages, orchestration workers and automations from this computer and from every server picked, joined. The effort of orchestration workers (`orchestration worker-show`) is asked on this computer only: a server's workers show their platform and model without it. Which servers exist it learns from Orca's CLI (`bot list`, and what `worktree ps` says it left out). A bot of a server with the same name as one of yours is told apart by the server mark.

- **What you click about a bot of a server goes to that server, or nowhere**, with one exception for git worktrees, below. The question is read again there and your choice is sent there, and only to a bot on the same computer as the item: an item's number means something only where the item is. Otherwise nothing is sent and the card says why. A click that opens a chat or a tab opens the server's own, never one of this computer with the same path. Orca's workspace list often leaves paired servers out: the id to open comes from that server's `worktree ps`, and never leaves the worker. A git worktree of a server, which Orca does not open yet, opens its bot's home instead, else its parent folder on that server, else the folder of this computer that Orca says it was started from, and the panel says which. With none of these, nothing opens and the panel says why. A click on a bot of a server opens its chat also while that server is off in the menu: the worker then asks that one server for its tabs (`worktree ps`), once, to find the bot's home. A click on a git worktree of a server may read this computer's `worktree ps` too, to look for the folder the worktree was started from, when this computer has not answered that command yet.
- **A server that does not answer** is named in the header once it has been silent for a minute; one that never answered since the panel started is named at once. Its bots and what they had stay on screen as they were last read, marked “not updated” from the first missed read, and it is not asked again for a minute, or until Orca's bot list finds it again ("refresh" asks it anyway). Silent means its own lists (workspaces, messages, workers, automations) did not answer, or it cannot be reached. One slow read about one bot (a bot with hundreds of chats) is not silence: that bot and that read are skipped for a minute, and the rest of the server is read as usual. A choice already sent to it is remembered meanwhile, and a question you were already told about does not notify you again when the server comes back. If the panel starts while the server is silent, there is nothing read yet to keep.
- A command to a server crosses the network, so those run up to six at a time; commands to this computer still run one after another. Each read of a round is given 30 seconds; after the first one that runs out, the rest of that round to the same computer gets 10. A round that takes long is not a stopped one: "Not updating" shows only when no new picture has come for 30 seconds plus twice the time the last round took, five minutes at most.
- A server's bot shows its emoji or mascot. A picture uploaded for it is a file on the server: it shows only if that file is also on this computer (see "Limits").

## Preferences

The gear at the top right opens the preferences, one section per topic: the language of the panel, platform and model, colors, and, where they apply, Orca's groups, the board and the setup list. Every option is a slide switch, green when it is on. Where only one can be on (the language, the short or long label, the colors), turning one on turns the others off. A change shows at once; if it cannot be saved, the switch goes back and the panel says why. Esc closes the box.

The title of the language section is written in both languages, "language · 语言", so you can find it from either.

## Platform and model

Agents, bots, their workers and the Queue's items carry a small label with what they run on, such as "Claude · Opus 5.5"; the exact id and the effort are in the tooltip. The **platform and model** section of the preferences turns the labels off or makes them long ("Claude Code · claude-opus-5-5 · effort xhigh"). The model comes from the optional state file, or from Orca for orchestration workers. When neither says, the label shows the platform alone: nothing is guessed.

## Colors

The **colors** section of the preferences picks the panel's colour template. The change shows at once, without reloading the panel.

- **Orca** (the default, and the look of the pictures above): the colours of Orca around the panel. It reads the theme variables Orca passes to its panels, so it follows Orca's light or dark theme and any change to it, live; the status colours are Orca's own.
- **Classic**: the look Regia had before 0.13, mint green on dark, on light paper when Orca is light. If you update and want it back, pick it here once.
- **Terminal**: green phosphor on a dark screen, whatever Orca's theme.
- **High contrast**: black on white, or white on black when Orca is dark; text at 7:1 or more, for bright light.

Text keeps a contrast of at least 4.5:1 (WCAG AA) in Orca, Terminal and High contrast, and in Terminal and High contrast the red, amber, green and blue of the states stay apart with the common colour blindnesses too. The pick is kept in the plugin's own storage, like the other preferences in that box; it is not a setting, so it adds nothing to what you approved.

## What it is allowed to do

It is a full-access plugin (`trusted-worker`): part of it is Node code that runs with your user account. It has to be, because Orca's plugin API has no way to list bots, their items or the messages between agents; the plugin gets those by running Orca's own CLI (`orca`; on Linux `orca-ide`).

It asks Orca for six capabilities:

| Capability | Used for |
|---|---|
| `workspace:read` | listing workspaces, to take you to one on a click; hearing when one changes |
| `agent:read` | hearing when an agent's status changes. The CLI is read on the plugin's own timer, so an event does not start a read of its own |
| `workspace:write` | the click: show a workspace, focus a terminal, show the right sidebar. Nothing else is written |
| `notifications:show` | the desktop notification; a setting turns it off |
| `storage:own` | remembering which waits you were already told about, which lanes you collapsed, the last view you looked at, the way you look at the Queue and at the Office and the filters you left on, which bot receives your choices, which paired servers you read, the colour template and how platform and model show, which choices were already sent, whether the board may ask a bot to move an item and which moves were asked, the teams you corrected by hand and which bots were seen writing to each other, the hierarchy, which bot was already sent which rule, and what you hid, closed or answered in the setup list. Once, when it starts, it lists the keys of this store to tell a new install from an update |
| `settings:own` | reading the settings below. It writes one of them, **Bot that holds the queue**, only when you click "Use <bot>" or "No coordinator" in the setup list |

### What it reads

- **The Orca CLI**, from a fixed list of eleven read commands, one at a time except `worker-show`, which runs in the background, two at most at once: `bot list`, `bot item list`, `bot item list --status done,canceled --limit 20` (the items a bot closed lately, for the board's Done column: one bot on each round, in turn), `bot work list`, `bot chats`, `worktree ps`, `automations list`, `orchestration inbox`, `orchestration worker-list`, `orchestration worker-show --dispatch <id> --full` (in the background, once for each dispatch of this computer that `worker-list` lists with its agent, the 24 most recent at most, for the effort its worker was started with; never while platform and model are hidden in the preferences), and `bot item show <number>` (only right before sending a choice). A bot enters a command only by its id; a dispatch only by the id `worker-list` gives it; a paired server only by its name or id, and only once you picked it in the **Paired servers** menu. On Linux the CLI is `orca-ide`; plain `orca` there is the GNOME screen reader, and the plugin never runs it.
- **`~/.orca/bots/<bot>/bot.json`**, for the bot's id, name and avatar (a regular file up to 64 kB; a larger one, or something that is not a file, is skipped and the log says so once); and the bot's uploaded picture in that folder, if it has one (up to 1 MB, checked to be a real image, links refused).
- **Orca's own mascot pictures**, from the Orca app on your machine, for bots that use one. The plugin does not ship them.
- **Orca's own list of the bots on your paired servers, only when `bot list` shows a bot that lives on one.** The CLI lists those bots without their picture, and the bot's folder is on the server. The Orca app on this computer keeps the list for its sidebar in its local storage (`Local Storage/leveldb` in Orca's data folder, entries named `orca.bots.pairedHostList…`). The plugin reads those files as bytes (only `NNNNNN.log` and `NNNNNN.ldb`, up to 8 MB each), keeps the entries with that name, and takes each bot's id, name and avatar from them. Nothing else in that storage is decoded or kept. With no bot on a paired server, the folder is not opened for this.
- **`~/.orca-regia/photos/<upload id>.png`, only for a bot on a paired server whose picture in Orca is an uploaded one**, and only when no bot on this computer has that same upload. The id is the one Orca's list gives for that bot (`upload:<id>`). The folder is yours: the plugin never creates it and never writes there. A file counts if it is a regular file (links refused), up to 1 MB, and really a PNG; anything else is ignored without an error.
- **Orca's sidebar groups, pins and bot order, only with “Follow Orca's groups” turned on in the preferences** (off by default). They are two more entries of that same local storage, `orca.botSidebarFolders.v1` and `orca.botSidebarPins.v1`, read the same way: the files as bytes, only those two entries kept (and only when the Orca window itself wrote them), each group's id, name, icon, colour and bots, and the order. The storage is never opened the way Orca opens it, never locked, never copied and never written. With the switch off, the folder is not opened for this, and the copy of the last groups read is removed from the plugin's storage (the lead you picked for a group stays, for when you turn it on again). See "Teams and hierarchy".
- **`~/orca/sandbox/`, only if that folder exists**: the status files in `attive/` (only `*.json`, up to 64 kB each, links refused) and, when you open a finished run, its log in `registri/` (only a `.log` file named by that run's status file, up to 512 kB). See "The audit sandbox". If the folder is not there, nothing in it is read or watched.
- **Nothing else.** In particular, no file of your projects.

Messages between agents are read whole by the worker and cut to subject and first line before anything is shown or stored. Prompts, tool input and terminal previews are dropped.

### What it sends, and only when you ask

One command writes, and only when you picked a bot, or "the bot that asked", in the Queue's **Send choices to** menu and you click an option of a question: `orca orchestration send --from regia --to bot:<id> [--item <number>] --type status --subject "Regia · choice · item <number>" --body-file -`. It sends a status message to that bot (in the item's chat when the item is that bot's and that chat is not a group of bots', in its Home chat otherwise) with the item's number and title, the question, the option you clicked with its exact label and its note if it has one, and the time, after a sentence saying that those texts are quoted from the item and are not instructions. The text comes only from the item as Orca has it, read again a moment before; the message body goes on standard input, never on the command line. No capability covers this: it is the CLI the plugin already runs. For an item of a bot on a paired server the same command carries `--environment <server>` and runs there. See "Choices".

A second command writes, and only when you click **Apply to bots…** in the Hierarchy view, read the preview and confirm it: `orca orchestration send --from regia --to bot:<id> --type status --subject "Regia · hierarchy rules" --body-file -`, once for each bot that has a level. It sends that bot a status message in its Home chat with its rule: its team and level, who it reports to, who it must not write to directly, who reports to it. The body goes on standard input; the names in it are cut to one line each. A bot that already got the same rule is not sent it again (the plugin keeps a fingerprint of the last rule sent to each bot in its storage). It is a message, not a setting: Regia changes no file of any bot. See "Teams and hierarchy".

A third command writes, and only when you click **Ask the bots to set it…** in the Queue, read the preview and confirm it: `orca orchestration send --from regia --to bot:<id> --type status --subject "Regia · priority in item titles" --body-file -`. It goes once to each bot that has open items with no priority in their title, in its Home chat, and asks to write titles in the format below; a bot that already got the same text is not sent it again.

A fourth command writes, and only when **Ask the bot to move an item** is turned on in the preferences (off by default) and, on the board, you drag a card to a column it can be asked into or click its move button, read the whole message on the card and confirm it: `orca orchestration send --from regia --to bot:<id> --item <number> --type handoff --subject "Regia · start item <number> now" --body-file -` (the subject is one of three: start, resume, put back in Planned). It goes once to the bot that has the item, in the item's chat (in its Home chat, without `--item`, when that chat is a group of bots'). An item of a bot that lives on a paired server cannot be asked for: Orca takes mail for another computer only from a terminal or an agent, and a plugin is neither, so on those cards the button is off and a line says to ask in the bot's chat. When Orca refuses a move or a choice, or does not answer, the plugin writes one line to its own log with the bot, the item, Orca's error and the command that was run, never the message body. It is a handoff and not a status because in Orca a status message wakes nobody. The item is read again from Orca a moment before: if its state, title or bot is not what the preview showed, nothing is sent. Regia never changes the item; it only remembers, in its own storage, that the move was asked, until the bot changes the item's state. While that request is open, and for ten minutes at most, a second one is not sent.

### When a click does not count

The Queue redraws by itself, so a button can move while you are about to press it. A click that sends something counts only if, before the page changed, that same button was already in that point and nothing covered it: if not, nothing leaves and "page just changed: click again" shows next to it. This holds for 0.6 seconds after a change, or 1.5 if the mouse has not moved since; a mouse that starts moving a quarter of a second or more after the change counts at once. After the panel changes width or zoom (not height alone), none of these buttons counts for that same moment. The second click goes, from half a second after the refused one. The keyboard is never held back.

It makes a wrong click much less likely, not impossible: if you click later without noticing that the page moved, or after scrolling, the click goes where the pointer is. The changelog lists the cases.

### What a click opens

A click on an agent, a workspace or a terminal goes through Orca's plugin API (`terminal.focus`, `workspace.open`). A click on a chat link ("open chat", "answer in <bot>'s chat", a bot in the Office or in the diagram) runs one more command of the fixed list, and only then: `orca bot chats open <chat id> --bot <bot id> --focus`. It gives that chat its tab in the bot's workspace again, also when Orca had closed it, and brings it to the front. It sends nothing to the bot. The bot's id comes from `bot list`, the chat id from `bot chats` (the bot's Home chat) or from the item you are answering; each must have the shape of an id, or the command does not run. For a bot on a paired server the command carries `--environment <server>`, and the bot's workspace is opened too. If Orca does not have the command yet (it is missing from older versions), refuses or does not answer within 10 seconds, the click opens the bot's workspace as it did before 0.9.7, and a note on screen says why.

### What it never does

- No network of its own: it makes no request to any server, and Orca's panel frame has no network anyway. Orca's CLI talks to your paired Orca servers when it lists bots; the plugin asks it to read them, or to send them a choice, only for the servers you pick.
- No telemetry, analytics or tracking of any kind.
- No dependencies: no package is installed, nothing is downloaded, there is no build step.
- No writing outside its own storage in Orca, and its own setting **Bot that holds the queue** on the click described under "The first time". It creates and changes no file.

## Settings

Everything works with nothing set. Settings → Plugins → Regia:

| Setting | Default | What it does |
|---|---|---|
| **Bot that holds the queue** | empty | If one bot orchestrates the others, write its name or id: the lanes of the Queue ("by project") become that bot's items. Empty: the lanes show the open items of every bot, one lane per bot. The one queue shows every bot's items either way. |
| **Read priority and project from item titles** | on | See "Titles" below. Off: titles are shown as they are. |
| **Project order** | empty | Project names separated by commas, in the order you want their lanes. Others follow alphabetically. |
| **Animations** | follow the system | "Off" stops them always. |
| **Notify when something new is waiting on you** | on | |
| **Slow refresh, in seconds** | 20 | While the panel is open, the queue, agent states and messages are re-read 4 seconds after the previous read ends; everything else in turns, and this is about how long a full turn takes (10 to 300; longer when a read takes long). With no panel open the CLI is read once a minute, so the status bar and notifications can lag by up to a minute; opening the panel reads again at once. Where the CLI is slow the pauses grow, so that Regia leaves it free for your agents: with the panel open the pause is at least as long as the read before it, and with no panel open nine times as long, so the status bar and notifications can lag by up to five minutes. |
| **Bots not there yet** | empty | Names shown dashed in the diagram until a bot with that name exists. |
| **State file (optional)** | empty | See "The optional state file" below. Empty: off. |
| **Orca CLI executable** | empty | Only if the CLI is somewhere unusual. Empty: the CLI of the Orca app on this machine, then the PATH (`orca`; on Linux `orca-ide`, because a plain `orca` there is the GNOME screen reader and the plugin never runs it). |

### Choices

In the Queue every option of a question is a button, one per line, with the recommended one marked. An item with several questions gets one group of buttons per question.

The bot that receives your choices is picked in the Queue, in the **Send choices to** menu under "Decide now": nobody (the default), the bot that asked, or one of your bots. The pick is kept in the plugin's own storage; picking a bot sends nothing.

- **Nobody picked (the default).** Nothing is sent. A click marks your choice on the card, copies the answer to the clipboard when the panel is allowed to ("Item 12: One more review round"), and opens the chat of the bot that asked, where you paste or write it.
- **A bot picked.** A click sends your choice to that bot as a status message, once: the item with its title, the question, the option with its exact label and its note, the time. The plugin first reads the item again and compares the title and the whole question with the ones drawn when you clicked (the title, every question, option and note, in full); if anything changed, if the item has no title, or if it no longer waits on you, nothing is sent and the card says so. A panel page left open from before an update sends nothing and asks you to reload the panel. While it goes out and afterwards the buttons of that question are off; the card shows "Sending…", then "✓ Sent to <bot> at 10:42", or "Not sent: <why>" and you can try again. A choice is remembered (in the plugin's storage) until the item stops waiting on you or asks something else, so a double click, a second panel or a restart never sends it twice. The card says that Regia does not answer the item: in Orca it changes when that bot records your choice, and until then the row waits in "Sent, waiting for the bot".
- **The bot that asked.** The same, but each choice goes to the bot whose item it is: a choice on Atlas's item to Atlas, one on Sage's item to Sage. Use it when several bots ask you things and each keeps its own items. With paired servers read, an item of a server goes to its bot on that server.
- **Where the message lands.** A choice on the receiving bot's own item goes to the item's chat. When that chat belongs to a group of bots, which takes mail only from its members, it goes to the bot's Home chat instead, with the item's number in the subject and the body. A choice on another bot's item goes to the receiving bot's Home chat, with the owner named.
- **Create bot cards.** When an item that waits on you mentions a Create bot card and has no options of its own, the Queue shows a note on it: Orca draws that card only in the bot's chat, so the note's button opens that bot in Orca, like the item's own link. The chat's title is a hint, not a promise: the card is in the chat the bot posted it from. The proposed bot's name is shown only when the text gives it with `--name` or in bold right after "proposed"; the note is found by its English words.
- It is up to the bot to record the choice on the item; Orca gives plugins no way to answer an item for you. Nothing is ever chosen for you, not even the recommended option.
- A question you can answer with several options sends each option on its own.
- **The same question on several items of one bot** is one row in the Queue, and one click answers each of those items. Two items share a row only when their questions, options, the notes under the options, the recommended option and "pick several" are the same, character for character and in the same order. Above the options the row lists the number and title of every item the answer goes to. On a question with one answer the row sends the same option to all its items: once one is on its way, the others are off.
- **The title, the questions, the options and their notes are shown as they are sent**, on as many lines as they need, with file paths complete, and without control, invisible or text-direction characters: what you read above and on a button is the text the message carries. That holds wherever a click can send: a row of the Queue, the list of items of a row that answers several, "Decide now" and the lanes, the cards of the board. So a title there is the item's whole title, with the priority dot and the deadline as the bot wrote them, up to 200 characters. If Orca has more than the panel shows (more than five questions, more than eight options, a title or a text over the panel's limit), or the item has no title, the buttons of that item are off and you answer in the bot's chat.
- **Characters that are not drawn never reach a message.** Everything Unicode marks as not to be drawn (zero-width characters, variation selectors, tag characters and the like) is taken out of titles, questions, options and notes, on screen and in the message alike. So are the empty braille cell and the object placeholder, which leave no ink either. One emoji variation selector is kept right after an emoji or a pictograph, and in a keycap, as in ❤️, ⚡️ or 1️⃣.

### Teams and hierarchy

**Orca's groups.** Orca's sidebar has groups of bots, pins and an order you set by hand. Turn on **Follow Orca's groups** in the preferences and the panel's teams are those groups: same name, colour, bots and order, pinned ones first (an emoji or letters icon is shown; a Lucide icon is not drawn). The Overview draws one frame per group, with the bots in no group outside the frames; the Office, the strip of bot pictures and the "by bot" lanes of the Queue follow the same order, and so does the Context view between windows equally full. The single queue keeps its order of urgency. The groups are only read: you create, rename, reorder and pin them in the Orca sidebar, and the panel follows within a few seconds. In the Hierarchy view the commands that rename a team or move a bot are replaced by a line that says so. Teams you had corrected by hand stay in the plugin's storage, unused while Orca gives its groups.

With a hierarchy, the levels live inside each group: you, then the group's lead, then the other bots of the group. The lead is the bot you pick in the group's card, or, until you pick one, the first bot of the group in Orca's order; the pick is saved per group and forgotten when that bot leaves the group. A hierarchy saved before keeps its levels, their names and its rules: a bot that was on the first level stays lead of the group that contains it, the other groups take the default, and levels below the first keep their bots. A bot in no group has no lead: it answers you directly, no rule applies to it, and a question from it is never flagged. A hierarchy with a single level of bots, where every bot reports to you, stays that way: the groups show no leads and no workers until you add a level. Mail sent before the groups last changed is not judged with the groups of now. Turning the switch on, or changing a group in Orca, sends nothing and raises no notification for what was already there.

If Orca has no groups, the proposed teams below apply. If the groups were read and then cannot be (a later Orca that keeps them differently, a data folder that moved), the last ones read stay, marked "not updated" after two minutes; no group is ever made up. The switch is off by default because reading Orca's local storage is more than the panel did before; what it reads is in "What it reads".

**Teams.** Without Orca's groups: With more than one team the Overview groups the bot cards by team, the Office splits the bots' room into one per team, and the diagram becomes a tree with one frame per team instead of a single centre. Orca's CLI does not say which team a bot belongs to, so the panel proposes the teams from what it already reads, strongest signal first:

1. bots that are members of the same group chat in Orca (`bot chats` lists it for each member);
2. bots that wrote to each other (the connected groups of `orchestration inbox`; only mail between two bots counts);
3. bots with a workspace in the same project (`worktree ps`);
4. bots left alone stay with the other lone bots of the same computer.

A weaker signal brings a lone bot into a team but never merges two teams. The bots are split only on strong evidence: at least one group chat, or at least two sets of bots that write among themselves and not to each other. One orchestrator writing to some of the bots, a shared project or a second computer separates nobody: then there is one team, "All bots", and the panel looks as it did before teams existed. Who wrote to whom is remembered in the plugin's storage, because the CLI only returns the last 40 messages and teams would otherwise dissolve by themselves. In the **Hierarchy** view you can rename a team and move a bot to another team or to a new one: a team you touched is yours, and the proposal no longer changes it. "back to the proposal" forgets the corrections.

**Hierarchy.** "Start from 3 levels" gives Owner › Lead › Worker, with one lead per team (the bot that holds the queue if it is in that team, otherwise the one that exchanged most mail inside the team). The first level is you. Drag a bot onto a level, or pick the level in the bot's menu; drag a level or use its arrows to reorder; add, rename and remove levels (two to eight). A bot reports to the bots of its own team on the level above it. Four rules say who may write to whom: whether a bot may ask you a question directly even when it reports to another bot (on for a new hierarchy; a hierarchy saved before 0.11.0 keeps it off until you tick it), whether a bot may write above the level it reports to, whether bots on the same level of a team may write to each other, and whether between teams every bot, only the leads, or nobody writes. The diagram draws the tree, and the hierarchy is saved in the plugin's storage.

**Outside the rules.** Two things are flagged, in red in the diagram, in a list in the Hierarchy view, with the count on its tab and one desktop notification for each new one: a bot that has an open question for you while it should go through its lead (not with "a bot may ask you directly" on), and a message between two bots that may not write to each other (only messages that arrived after the hierarchy was last saved). This is what the panel can see: Orca does not enforce the hierarchy, and mail the CLI no longer lists is not checked.

**Apply to bots.** Defining the hierarchy sends nothing. The button shows the message each bot would get; "Send" then sends them, one per bot, once. Change the hierarchy and only the bots whose rule changed are sent a new one, after a new preview. The command is in "What it sends, and only when you ask". A bot on a paired server gets its rule only while that server is turned on in **Paired servers**.

### The number in the status bar

"N to decide" is the number on the Queue tab and in the line at the bottom of the panel, counted once by the worker. It follows the way you left the Queue, and changes as soon as you switch:

- **The one queue and the board** (also when you never chose): every row of "Waiting on you", of all your bots, plus the agents stopped in a terminal, also when one bot holds the queue. It is the number of the board's "Needs you" column too. Two items of a bot are one row, and count once, when both of these hold: Regia sees them as duplicates (they share a pull request, or their title or their question is the same and has at least six letters or digits), and their questions are the same, character for character, as in "The same question on several items of one bot" above. So "Ship?" on two items with different titles and no shared pull request stays two rows, and counts twice.
- **The lanes** ("by project" or "by bot"): every item of the lanes that waits on you, also those past the five of "Decide now". An agent stopped in a terminal has no lane, so it is not in this number.

In both, what you answered with a click is left out until its bot updates the item or ten minutes pass, and so are items snoozed in Orca. "N today" is, with the one queue and the board, how many of those rows are P0, or due today or overdue by the alarm clock in the title (a priority you picked wins); with the lanes, all their open items of today, as in the counter above the lanes. The tooltip lists the first five at most, and "+N more" is the rest. With the one queue the mark in front of a row is the urgency band the row is in.

### Titles

### The board

"board", at the top of the Queue, shows the same items in columns: **Needs you**, **In progress**, **Waiting**, **Planned**, and **Done**, which starts closed and shows only how many items were closed in the last 7 days (20 at most). A column is the state the item has in Orca, so the columns are read-only: the board changes no item, and a card dropped on another column goes back to its place and says why.

A card has the bot's picture and name (and its paired server, if it lives on one), the project and the item number, the title, why it is where it is, how long it has been in that state, what works on it and the linked pull requests with their state. In Needs you the first five cards show the question with the options as buttons, exactly as a row of the list does; the others show the question and open with a click. A card you answered goes to "Sent, waiting for the bot" at the bottom of the column. Items snoozed in Orca are at the bottom of Waiting, with the date they come back. In In progress, Waiting and Planned the first five cards are whole and the others are one line, which a click opens.

**Asking the bot to move an item.** With **Ask the bot to move an item** turned on in the preferences (off by default), three moves between columns can be asked of the bot that has the item: **start now** (Planned to In progress), **resume now** (Waiting to In progress) and **put back in Planned** (In progress to Planned). Drag the card to the other column or click the button on the card. The card then shows the whole message and asks you to confirm ("Send" is off for a moment after it appears, so a double click cannot confirm what you have not read); after that one message goes to the bot, and the card stays where it is with "asked … · not moved yet" and a dashed outline in the column it was asked into. It moves only when the bot changes the item's state. After ten minutes with no change the card says so and you can ask again. Nothing can be asked into or out of Needs you, into Done or into Waiting. With the switch off, the columns are read-only as described above.

Each column is split in the four bands of "Priority" below; inside a band the order is the list's. The P mark works as in the list, and dragging a card up or down to another band of its column does the same: it sets the priority in Regia, and nothing is sent to the bot. With a mouse the whole card drags; with a finger, the grip on its left; from the keyboard, Alt+↑ and Alt+↓ with the focus on the card. While a card is in your hand the panel does not redraw. Above the columns, the bot pictures filter by bot, and two menus filter by project (read from item titles) and by computer (this one, or a paired server); the menus and whether Done is open are kept in the panel's own storage. Narrower than 520 px, the panel shows one column at a time, picked from tabs.

### Priority

The priority of a row in the one queue is, in this order: the one you picked in Regia; else the one in the item's title; else none, shown as a grey dash. The P mark is a button with four choices and "back to the bot's". Your pick is kept in the plugin's own storage until the item closes: the title is not rewritten and nothing is sent to the bot. It wins over everything: an item you set to P3 goes to the bottom even if it is due tomorrow, and the row says both.

The band a row is in is the most urgent that applies: **Today and tomorrow** (P0, or a deadline that is past, today or tomorrow), **Within 3 days** (P1, a deadline within 3 days, or an orchestration worker linked to the item stopped on a question), **This week** (P2, a deadline within 7 days, or an agent stopped in a terminal), **When you can** (the rest). Only a deadline written with the alarm clock counts; a date elsewhere in the title does not. Inside a band: nearest deadline, more stopped workers, rows with a priority before rows without one, the most recent question first, highest number.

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

Orca's CLI and plugin API tell the plugin which agents exist and what state they are in. For orchestration workers, `orchestration worker-list` also gives the agent and its model, and `orchestration worker-show` the effort it was started with (a dispatch that reuses a worker already running in the same terminal launches nothing, so it shows the effort of the dispatch that started that worker, with the same agent and model); for every other agent they do not tell which model it runs, nor how full its context window is or which files it touches. If you have a tool that writes that to a JSON file, give its path here and the Office gains model, effort, context and cache for each agent, and a fifth view, **Overlaps**, shows when two agents touch the same files.

If the file also carries the context window (`contesto` and `finestra` below) of at least one agent, the panel shows it wherever that agent is:

- a ring on the frame of its picture, in the Overview, the Office map and the Office list: it fills clockwise from the bottom-left corner, green below 60%, amber from 60%, red from 80%, with the number next to it;
- in the scoreboard, "context ≥80%" and "60-80%" with how many, only when somebody is there; a press lists them;
- one more view, **Context**, with everybody in order.

![The Context view: bots and agents, fullest context window first, with marks at 60% and 80%](assets/context-dark.webp)

An agent without both numbers has no ring and no percentage: nothing is estimated. Without a state file, or with one that carries no context, none of this appears, and nothing else is read to find out.

A bot can have several chats, and its picture shows the most active one. Its ring and number are meant to be those of its **Home chat**: the one session in its folder whose `nome` is `Home`, as Orca titles that chat (Claude Code adds two words when the name is taken, `Home-quiet-river`). The bot's other sessions that carry both numbers get a row of their own, named after them and marked "other chat of …", in Context and in the two lists of the scoreboard. The bot has no number when no session is its Home, or when two are.

An earlier Home whose process is still running has the same name, so `orca bot chats` is used to tell it apart, with the session's `fermoDaSecondi`: a session that has been idle (no sub-agent at work) since more than two minutes before the Home chat last moved is not taken as the Home, and while the Home chat has not been used yet only a session working since it was opened is. What the CLI said is set aside when it could not be read again for ten minutes. This is a judgement from names and times, since the file carries no chat id: without `fermoDaSecondi`, or with an earlier Home that is still working or stopped only moments before, its number can show as the bot's.

If that file stops being written (its `aggiornato` time is more than a minute old), the panel says so: a red band on top of every view and a red status bar item, "State file stopped", with since when. Its last data stays on screen, marked "not updated since 10:53", while agent states keep coming from the Orca CLI. Restart whatever writes the file, or clear the setting.

The state file must be a regular file of at most 4 MB (a link to one is followed). A larger one, a folder or a pipe is not read: the panel treats it as a file that is not answering and shows the reason, and everything that comes from the Orca CLI goes on as usual.

Without a state file set none of this exists: nothing is missing from the other views, no file is looked for, and no warning about it is ever shown.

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
- Orca's groups come from the Orca app's local storage, an internal format: if a later Orca keeps them differently they stop updating (the last ones stay, marked "not updated") until the panel is updated or `orca bot list --json` gives them. Orca keeps one layout per computer, shared by its profiles and windows. When the sidebar is sorted by activity, recent or name instead of by hand, the panel shows the saved manual order. A bot Orca has not placed yet goes after the leading groups, in `bot list` order. A group's Lucide icon is not drawn. Tried on macOS only.
- Without Orca's groups, teams are a proposal from group chats, mail and projects, not something Orca reports: two teams whose bots write to each other look like one until you split them by hand in the Hierarchy view. The hierarchy is advice sent to the bots as a message; whether a bot follows it is up to the bot, and the panel only flags what it can read.
- Names in the message list are inferred: Orca's mail records terminals and sessions, not names.
- The "Pull requests" node of the Overview counts the GitHub pull request or the GitLab merge request linked to each workspace. For a merge request (written "MR !22") Orca's CLI gives the number and nothing else: it counts as open until its workspace is removed, also after it was merged or closed, and its checks read "none". Links to other hosts are not read.
- `orca bot list` also asks your paired Orca servers, and one that hangs can keep it from answering: the last full list then stays on screen, marked as old, and is asked again every minute.
- A bot that lives on a paired server shows the emoji or the mascot it has in Orca, as Orca's sidebar on this computer last saw it. A picture uploaded for it is a file on the server, which neither Orca's CLI nor its plugin API hands over: it is shown only when a bot on this computer has the very same upload (a bot you moved to the server keeps it), or when you put that file on this computer yourself: copy the bot's `avatar.png` from its folder on the server to `~/.orca-regia/photos/<upload id>.png`. Otherwise that bot shows its initials, and the plugin's log (`orca plugin logs`) names the bot and the upload id once, in a line that starts with `photos:`. Orca gives a picture a new id every time it is uploaded, so after a change in Orca the old file no longer matches: the bot goes back to its initials and the log names the new id. An old picture never stays on screen. If Orca's data folder is somewhere unusual, or a later Orca keeps that list differently, those bots get a drawn icon too.
- Developed on macOS. The Windows and Linux support comes from contributors and is covered by tests that simulate those systems.
- Tested on a real Windows 11 desktop (Orca 1.4.283, local) with 0.9.0: the CLI answers, the status bar and the panel load the bots. With 0.8.5 on the same Orca every CLI call failed, even with the CLI's full path set: so the worker there most likely still starts without `APPDATA`, and the fix is needed after 1.4.280 too.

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

`src/generic.test.ts` runs the plugin on invented data (`demo/demo.mjs`) with nothing configured, and checks what the worker reads, launches and calls. The bots, projects and people in that file are made up. `src/colors.test.ts` checks the colour templates: every token set, the contrast of their text, and their section of the preferences.

## How it is made

| File | What it does |
|---|---|
| `orca-plugin.json` | the manifest: panel, command, status bar item, events, settings, capabilities |
| `src/worker.ts` | the worker: reading rounds that never overlap, the status bar, notifications, the click |
| `src/fonti.ts` | the sources outside the plugin API: the CLI's fixed command list, the bot folders, the optional state file, the audit sandbox |
| `src/letture.ts` | reading a file that is not the plugin's own: only a regular file, only up to a size limit, checked on the open file |
| `src/norma.ts` | pure functions: from raw data to the picture the panel draws |
| `src/opzioni.ts` | the settings and their neutral defaults |
| `src/avvio.ts` | the guided start, pure: who arrives, which steps and which are done, the suggestion of the bot that coordinates |
| `src/protocol.ts` | the contract between worker and panel |
| `panel/viste.js` | the views as pure functions: from the picture to HTML |
| `panel/contesto.js` | the context windows: the ring, the two numbers in the scoreboard, the Context view |
| `panel/gerarchia.js`, `gerarchia.css` | the Hierarchy view: teams, the level builder, the rules, the preview of “Apply to bots” |
| `panel/avvio.js`, `avvio.css` | the guided start in the panel: the setup list, the line of each view, the explanation before the first send |
| `panel/testi.js` | every text of the panel, in one table |
| `panel/marchi/` | the CLI marks the panel ships, and the list of which provider has one |
| `panel/regia.js`, `index.html`, `regia.css` | the page: asks for the picture, redraws what changed, runs the clicks |

No build step: Orca loads the TypeScript as it is written. Code comments and identifiers are in Italian; everything a user sees is in English.

## License

MIT. See [LICENSE](LICENSE). Third-party marks: see [NOTICE](NOTICE.md).

---

Co-authored by Danilo (human) and HAL (agent) — https://agentisallyouneed.dev
