# Regia

A control room for your [Orca](https://github.com/stablyai/orca) bots, in a panel of the right sidebar. It answers what is waiting on you, what is in the queue, who is working on what, how work flows between bots, workers and pull requests, which conversations wait for your review, and which orchestration Runs and tickets need a decision.

This repository (`rengaryang/orca-regia-plugin`) is an MIT fork of [cryptosecco/orca-regia-plugin](https://github.com/cryptosecco/orca-regia-plugin) 0.9.5. Version 0.10.0 integrated the core capabilities of [rengaryang/orca-review-board](https://github.com/rengaryang/orca-review-board) v0.2.6 (MIT, same owner): a three-state Review board, the Run / ticket view, queue scanning with deduplicated notifications, and Doctor self-checks. Version 0.11.0 adds Usage / Context Insights, inspired by the behavior of [LeriusLei/orca-context](https://github.com/LeriusLei/orca-context) (GPL-3.0) and [dsh-context](https://github.com/bowenliang123/dsh-context): it is an independent MIT reimplementation for Regia and contains no GPL code. Version 0.12.0 adds explicit click-to-clean controls for the Bot card's spawned agents and for `run_unbound` mail, syncing real Orca state where the CLI allows it. Original MIT licensing and NOTICE are retained.

It is read-only by default. It writes only on explicit clicks: a queue choice when you enable **Send choices to** (with nobody picked, a click only copies the answer and opens the chat), a Review quick reply (`agent send`), a Run message reply (`orchestration reply`), asking a Run's Router to reassess, cleaning a bot's finished spawned agents (`orchestration worker-release` / `terminal close`), or explicitly clearing `run_unbound` mail in Orca (`orchestration reset --messages`, global and confirmed). It never answers an item by itself and never presses a permission for you. Other clicks take Orca to a chat, a terminal or a workspace.

![The Overview: you at the top, the bot that holds the queue, the other bots, the agents they started and the pull requests](assets/overview-dark.webp)

The pictures on this page are mock-ups: the panel itself, on invented bots and projects.

## What you get

| View | What it shows |
|---|---|
| **Overview** | A diagram of who hands work to whom: you, the bots, the agents each bot started, the pull requests. Dashes flow toward whoever receives the work; amber means something waits on you. A bot that has something waiting on you and is working meanwhile says both ("working · 1 waiting on you"): its card stays amber, with a blue edge. Below it, one card per bot: what it is doing now, its open items, the agents it started (finished ones can be cleaned in Orca or hidden in Regia from the spawned row), its next automation, the last thing it said. |
| **Queue** | "Decide now": up to five items that wait on your answer, each question with its options as buttons (the recommended one marked). Then every open item in lanes, by priority and deadline. See "Choices" below for what a button does. |
| **Flows** | The same diagram, and the recent messages between bots, coordinators and workers: subject and first line. |
| **Office** | A map seen from above: one room per project, one avatar per bot and agent. A bot is one avatar however many chats it has, showing its most active one; the workers it started are agents of their own. Who is working sits at a desk, who waits on you has a question mark, who does both types with a question mark, the others rest on the couch. A click on an avatar opens its card, with the button for its chat or terminal. The list of before is one click away ("list"). |
| **Context** | Only with a state file that carries it (see "The optional state file"): bots and agents together, fullest context window first, with marks at 60% and 80%. Those the file has no number for are listed at the bottom with a dash. |
| **Review** | Conversations waiting on your review, in progress, and completed (hidden by default). A finished turn stays in Waiting on my review until you confirm, reopen or reply; viewing or expanding never clears it. Bot chats complete on their own unless they need a decision, and delegated subtasks report to their Bot/coordinator instead of cluttering your queue. Filter by host and workspace; cards show agent, title, workspace, last reply preview and time, with details, reply, open, confirm and reopen actions. |
| **Runs** | Orchestration Runs and tickets: blocked, failed, overdue review dates (`复查：YYYY-MM-DD`), unanswered question/escalation messages, and Runs without a Router. Clickable badges filter pending/Run/blocked/failed/overdue/completed/active views; search by title/spec/result/message; filter by host, workspace, project, agent and status; group by Run, project, workspace or agent. Details page through `worker-read` execution history. Historical and lost items (no live worker, execution window ended for more than 60 minutes) are archived automatically; "Clean history" persists a dismissal. The `run_unbound` no-router card offers a Clean action with two honest choices: hide the mail in Regia only, or clear all orchestration messages in Orca after a global-reset warning. |
| **Usage** | Usage / Context Insights: last 7 days of tokens and estimated cost (independent scales), an 8-week daily activity heatmap, range/filter/search/sort, KPIs, unlinked-session grouping by agent with temporary Codex folder matching, session detail with an explicit **Read this session** / **Open local logs** step, usage and context breakdown, composition, Trend (steps/turns, Total/Change), Browser/DNA excerpts with comparison, Fleet live agents and recorded delegations, and a **Quick summary (/context)** button. |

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
orca plugin install rengaryang/orca-regia-plugin --json
```

Orca answers with what the plugin would be granted and a command to approve it. Read that list (it is the one below), then run the command it prints. To try it from a folder while you change it: `orca plugin dev load <folder> --json`.

Needs Orca 1.4.299 or newer. English only, for now.

## With a paired Orca server

If Orca on this computer is the window and a paired Orca server holds your bots and projects, the plugin can read the server too. **It is off until you turn it on.** When Orca knows a paired server, a **Paired servers** menu appears at the bottom of the Overview: off (the default), every one, or one of them. The pick is kept in the plugin's own storage; picking sends nothing to any bot. While it is off, the bots of a server are listed with nothing about them, and the plugin asks the server nothing itself, except when you click one of its bots (see below). A bot or an agent that lives on a server carries a small server mark next to its name, on its card and on its avatar.

With a server picked, the plugin runs the same read commands against it (`--environment <name>`): a bot's items, work and chats from the server the bot lives on, and workspaces, messages, orchestration workers and automations from this computer and from every server picked, joined. The effort of orchestration workers (`orchestration worker-show`) is asked on this computer only: a server's workers show their platform and model without it. Which servers exist it learns from Orca's CLI (`bot list`, and what `worktree ps` says it left out). A bot of a server with the same name as one of yours is told apart by the server mark.

Review and Runs also read the selected paired servers. Session keys are scoped by host (`<host>::<sessionId>`), so the same session id on two machines never shares a record. A host that does not answer degrades to the last data read for that host, or shows an error on its card, without blocking this computer. Bot chats, sessions and Runs from different hosts never merge.

- **What you click about a bot of a server goes to that server, or nowhere.** The question is read again there and your choice is sent there, and only to a bot on the same computer as the item: an item's number means something only where the item is. Otherwise nothing is sent and the card says why. A click that opens a chat or a tab opens the server's own, never one of this computer with the same path. Orca's workspace list often leaves paired servers out: the id to open comes from that server's `worktree ps`, and never leaves the worker. A git worktree of a server, which Orca does not open yet, opens its bot's home instead, and the panel says so. A click on a bot of a server opens its chat also while that server is off in the menu: the worker then asks that one server for its tabs (`worktree ps`), once, to find the bot's home.
- **A server that does not answer** is named in the header. Its bots and what they had stay on screen as they were last read, marked “not updated”, and it is not asked again for a minute, or until Orca's bot list finds it again ("refresh" asks it anyway). A choice already sent to it is remembered meanwhile, and a question you were already told about does not notify you again when the server comes back. If the panel starts while the server is silent, there is nothing read yet to keep.
- A command to a server crosses the network, so those run up to six at a time; commands to this computer still run one after another. With a slow connection and many bots on the server a round can take long enough for "Not updating" to show for a moment.
- Not shown for a server's bots: their pictures, which are files on the server.

## Platform and model

Agents, bots, their workers and the Queue's items carry a small label with what they run on, such as "Claude · Opus 5.5"; the exact id and the effort are in the tooltip. The **platform and model** section of the **[ prefs ]** box, in the top bar, turns the labels off or makes them long ("Claude Code · claude-opus-5-5 · effort xhigh"). The model comes from the optional state file, or from Orca for orchestration workers. When neither says, the label shows the platform alone: nothing is guessed.

## Colors

The **colors** section of the **[ prefs ]** box, in the top bar, picks the panel's colour template. The change shows at once, without reloading the panel.

- **Classic** (the default): the dark terminal look of the pictures above, on light paper when Orca is light.
- **Orca**: the colours of Orca around the panel. It reads the theme variables Orca passes to its panels, so it follows Orca's light or dark theme and any change to it, live; the status colours are Orca's own.
- **Terminal**: green phosphor on a dark screen, whatever Orca's theme.
- **High contrast**: black on white, or white on black when Orca is dark; text at 7:1 or more, for bright light.

Text keeps a contrast of at least 4.5:1 (WCAG AA) in Orca, Terminal and High contrast, and in Terminal and High contrast the red, amber, green and blue of the states stay apart with the common colour blindnesses too. The pick is kept in the plugin's own storage, like the other preferences in that box; it is not a setting, so it adds nothing to what you approved.

## Usage / Context Insights

The **Usage** view explores session usage and context without uploading anything or calling a model. It has two clearly separated sources of data:

- **Orca host history:** read with `agent.listSessions` (`history:read`; host API 1.9+ / Orca 1.4.299+), up to 200 summaries per query. If the list is truncated, other workspaces are scanned in batches (at most 30 workspaces, 4 at a time) and the panel says so. Host summaries carry titles, agent, workspace, branch, times, message count, total tokens and whether the session runs; they have no input/output or cache split. Their tokens are bucketed on the **last active day**. History is cached for 15 seconds; **Refresh** forces a new query, and the panel polls about every 6.5 seconds while visible.
- **Local traces:** For local Codex and Claude sessions, Regia enriches the host summaries in the background from local logs (up to 60 recent sessions, cached per session modification time) so requests, tool calls, cache hit rate and daily buckets fill in without opening a detail view. **Read this session** still loads full detail on demand, and **Open local logs** handles manual imports. Local usage is bucketed at **request time**. Cumulative tokens across a session are never shown as the current context window: the current context is a separate measurement from the latest recorded request or explicit snapshot.

The overview shows last 7 days of billed tokens and estimated cost as two series with independent scales, an 8-week heatmap (click a day to filter), range today / 7 days / 30 days, workspace/agent/date filters, search, sorting by usage, context size or recent activity, and KPIs (tokens, estimated cost, cache hit rate, sessions, requests, tool calls). Sessions without a workspace are grouped by agent. **Find unlinked projects → Match folders** reads only the first 64 KiB of matching local Codex rollouts to find their working folder; matches are a temporary grouping key and can be cleared, and they never edit Orca's projects.

Prices can be set in the manifest settings (or in the Usage settings box) as USD per million input and output tokens. Cost is estimated only for requests with known input and output and both rates above zero; unknown values stay `—`. Cached input and cache writes are counted as input, and discounts or mixed models can change the real bill.

### Session detail

**Read this session** is an explicit local-file action. For a listed local Codex or Claude session with a UUID, the worker looks for a matching rollout under `~/.codex/sessions` near the recorded creation date, or an exact `<sessionId>.jsonl` under `~/.claude/projects`; it verifies the session id before returning anything. Going back to the list discards the local detail.

The detail shows cached input, other input, cache write, output and reasoning tokens; cache hit rate; paired tool time; composition (explicit snapshot first, otherwise a character-distribution fallback marked estimated); current context window separately from cumulative usage; tool calls and results; file activity; command execution; recorded context changes; Trend with steps/turns and Total/Change; Browser and DNA views with category filters and two-point comparison; and a **Quick summary (/context)** button. Excerpts are capped at 3,000 characters (snapshot truncation protection). **Fleet & delegations** reuses Regia's live Overview/Office data and adds recorded delegations with timestamps; clicking a member opens its session detail when one matches.

**Open local logs** accepts uncompressed JSON / JSONL (Codex, Claude, DSH events and Captain trace fields) and processes the files only in the visible panel. Limits: at most 12 files, each at most 32 MiB, at most 60,000 events in total; **Clear imports** discards them. Local details are kept in panel memory only and are discarded when the panel closes; nothing is uploaded.

### Privacy

Titles, excerpts, commands and paths shown by Usage are masked best-effort for common credentials (API keys, GitHub/Slack tokens, JWTs, Bearer tokens, private-key blocks and credential key/value assignments) and personal home folder names (`/Users/<name>`, `/home/<name>`, `C:\Users\<name>`). The worker makes no network calls and no model calls. Titles can contain parts of prompts; check visible text before sharing.

## Review

Review keeps a persistent three-state store (`review-store-v1`) in the plugin's own storage:

- **Waiting on my review:** a normal chat or terminal whose turn finished, plus any blocked or waiting session. Viewing or expanding a card never clears it. Confirm done, reply, or open the conversation.
- **In progress:** sessions whose turn is still running, or coordinators still waiting on live child workers/sub-agents, with a short handoff grace window. A quick reply moves the card to In progress immediately; it returns to review when a new reply arrives or after the grace window.
- **Done:** completed or manually confirmed conversations, hidden by default unless **Show completed conversations and Run history** is on.

On first use, existing conversations are quietly archived as Done (configurable). A later new reply brings them back to review. Reply hashes plus a 5-second timestamp jitter guard avoid resurrections from identical text or a 1 ms timestamp bump. Delegated and subordinate turns (supervised workers, `worker-list` dispatches, agent mail handoffs, `agent launch` delegations) are reviewed by their Bot/coordinator; direct human turns stay in your review. Bot chats complete automatically when a normal turn ends; blocked/waiting Bot chats still enter review. Bot "Needs you" items stay in the Queue and are not duplicated here.

## Runs & tickets

The Runs view reads orchestration data through a fixed whitelist: `orchestration run-list --limit <N> --full`, `orchestration task-list --run <id> --full`, `orchestration run-show --id <id> --full`, `orchestration worker-read --dispatch <id> --limit <N> --full`, plus the existing `worker-list`, `worker-show`, `inbox`, `worktree ps`, `agent list`, `terminal list`, `project list` and `agent installed` reads.

Ticket states: `blocked` (with `blockedQuestion`), `ready`, `pending` (an overdue `复查：YYYY-MM-DD` / `Review: YYYY-MM-DD` date is highlighted), `failed`, `dispatched`, `completed` and `cancelled`. Dependencies, Router/Executor messages, spec/result and completed-task counts grouped by Run, project, workspace and agent are shown. Runs without a coordinator handle get a Run-level "No Router" row. Blocked/failed/overdue tickets whose Run has no live worker and whose execution window ended (`stopped`/`failed`/`exited`/`released`) for more than 60 minutes are marked lost and archived as history.

The panel receives a cache preview capped at 250 KB (`review-runs-cache-v1`), keeping every pending Run first and reporting `shown / total`. Historical items are hidden by default; **Clean history** persists `dismissedAt` so unchanged archived items stay hidden while a changed fingerprint can surface again.

All writes in Runs are explicit clicks: replying to a message (`orchestration reply --id <msgId> --body <text> --full`), asking the Router to reassess (`orchestration send --type question` to the Run coordinator), and session quick replies (`agent send`). Confirm/reopen/Clean history only touch the plugin's own storage; the separate `run_unbound` actions are described below.

### Cleaning `run_unbound` ("Mail from terminals in no Run")

`run_unbound` is Orca's pseudo-Run for mail sent by terminals that belong to no Run. Regia shows it as a no-router pending card with its message count. **Clean** offers two clearly distinct actions:

- **Hide in Regia** dismisses the currently visible message ids in the plugin's own storage (`runs.messages.hidden`) so the card disappears immediately and after reload. No Orca data is changed; a new message id surfaces the card again.
- **Clean in Orca** calls `orca orchestration reset --messages` on that Orca host (with `--environment <server>` for a paired server). This command is **global**: it deletes **all** orchestration messages on that host across every Run and cannot be undone. The inline confirmation shows the total host message count, not only the group count, and requires an explicit confirmation flag before anything runs.

On success Regia clears local dismissals for that host, invalidates the Run/inbox caches, re-reads fresh, clears local `review-runs-v1` records for `run_unbound`, recomposes the picture and updates the scan summary, status bar and notifications. A `run_unbound` with 0 messages, no tasks and no workers no longer appears as an active/no-router card in Runs or counts. If the reset fails, local state stays unchanged and the error is shown.

### Cleaning a bot's spawned agents

In the **spawned** row of a Bot card, finished, failed or stopped agents with an Orca handle can be cleaned after an inline confirmation. Working and waiting agents are never offered or touched, and Claude sub-agents (no Orca handle) are excluded. On confirm Regia re-reads fresh `worktree ps`, `bot work list` and `worker-list --limit 100 --full` on that bot's host:

- a matched settled supervised worker is released first with `orca orchestration worker-release --dispatch <id>`; `released` / `already_released` count as cleaned, while `release_pending`, `release_unknown`, user-kept or retained terminals and errors are reported without forcing;
- a terminal agent (`term_...`) with no usable supervised release is closed with `orca terminal close --terminal <handle>`;
- a structured chat session (`orca_session_id:...`) cannot be closed through Orca's CLI: Regia persists a local dismissal (`spawned.hidden`, scoped by host + bot + child key/address) and clearly reports that Orca chat tabs can only be closed in Orca. The entry disappears from the Bot card, diagram and spawned lists, and **N hidden · restore** brings it back. New entries keep showing, and a dismissal is forgotten once Orca no longer lists the entry.

After either cleanup, Regia forces a fresh read round and invalidates the cached Runs preview so the Bot card, Office/Overview counts, status bar and notifications follow immediately. `orca worktree rm` is never used, and Orca's SQLite database is never read or written directly.

## Queue scan, notifications and Doctor

- **Queue scan:** off by default; choose 15m / 30m / 1h / 6h in Settings or run it manually from **Health & Doctor** in the Runs view. It scans the same visible set as the Runs list for `blocked`, unanswered `question`/`escalation`, `overdue-pending`, `failed` and `no-router` items. Desktop notifications are deduplicated by a stable per-category fingerprint; unchanged queues never re-notify, and the first scan records a silent baseline. Category toggles are separate settings.
- **Status bar:** adds filtered review/Run counts (`N to review · M urgent`) next to the Queue counts. Counts, the panel scoreboard, host/workspace filters, the scan and the list all use the same visible set (history, lost, confirmed and cleaned items excluded). When the current host/workspace scope has zero items but other scopes have urgent ones, the panel says so and offers **Show all**.
- **Doctor:** checks CLI and runtime versions, manifest `engines`, storage schema version/read-only state, and available/required host API methods. Results are shown in the collapsible **Health & Doctor** area of the Runs view.

## What it is allowed to do

It is a full-access plugin (`trusted-worker`): part of it is Node code that runs with your user account. It has to be, because Orca's plugin API has no way to list bots, their items or the messages between agents; the plugin gets those by running Orca's own CLI (`orca`; on Linux `orca-ide`).

It asks Orca for seven capabilities:

| Capability | Used for |
|---|---|
| `workspace:read` | listing workspaces, to take you to one on a click; hearing when one changes |
| `agent:read` | hearing when an agent's status changes. The CLI is read on the plugin's own timer, so an event does not start a read of its own |
| `workspace:write` | the click: show a workspace, focus a terminal, show the right sidebar. Nothing else is written |
| `notifications:show` | the desktop notification; a setting turns it off |
| `storage:own` | remembering which waits you were already told about, which lanes you collapsed, which bot receives your choices, which paired servers you read, the colour template and how platform and model show, which choices were already sent (also used to hide locally answered Queue questions), `review-store-v1`, `review-runs-v1`, the Run cache preview, scan/doctor records, the selected Review host/workspace filter, `spawned.hidden` (locally dismissed finished agents) and `runs.messages.hidden` (messages hidden from Runs in Regia only) |
| `settings:own` | reading the settings below |
| `history:read` | reading Orca's Agent Session History summaries on this computer (`agent.listSessions`: title, agent, workspace, branch, times, message and token counts); never the conversation itself |

### What it reads

- **The Orca CLI**, from a fixed list of read commands. The main Regia round runs one at a time except `worker-show` in the background (two at most at once): `bot list`, `bot item list`, `bot work list`, `bot chats`, `worktree ps`, `automations list`, `orchestration inbox`, `orchestration worker-list`, `orchestration worker-show --dispatch <id> --full`, and `bot item show <number>` (only right before sending a choice). When the panel asks for Review/Runs, a scan or Doctor runs, a separate whitelist is used: `agent list`, `agent read`, `agent installed`, `bot list`, `bot chats --bot <name> --all`, `worktree ps`, `project list`, `terminal list`, `terminal show`, `status`, `orchestration run-list --limit <N> --full`, `run-show --id <id> --full`, `task-list --run <id> --full`, `worker-list`, `worker-show`, `worker-read --dispatch <id> --limit <N> --full`, and `inbox`. A confirmed spawned-agent cleanup or `run_unbound` reset also re-reads `worktree ps`, `bot work list`, `orchestration worker-list --limit 100 --full` and `orchestration inbox --limit 1000 --full` on that host. A bot enters a command only by its id; a dispatch/chat/Run only by a validated id; a paired server only by its name or id, and only once you picked it in the **Paired servers** menu (a bot of a paired server may be cleaned directly on that server's host, or reports a clear error if it does not answer). On Linux the CLI is `orca-ide`; plain `orca` there is the GNOME screen reader, and the plugin never runs it.
- **`~/.orca/bots/<bot>/bot.json`**, for the bot's id, name and avatar; and the bot's uploaded picture in that folder, if it has one (up to 1 MB, checked to be a real image, links refused).
- **Orca's own mascot pictures**, from the Orca app on your machine, for bots that use one. The plugin does not ship them.
- **Orca's own list of the bots on your paired servers, only when `bot list` shows a bot that lives on one.** The CLI lists those bots without their picture, and the bot's folder is on the server. The Orca app on this computer keeps the list for its sidebar in its local storage (`Local Storage/leveldb` in Orca's data folder, entries named `orca.bots.pairedHostList…`). The plugin reads those files as bytes (only `NNNNNN.log` and `NNNNNN.ldb`, up to 8 MB each), keeps the entries with that name, and takes each bot's id, name and avatar from them. Nothing else in that storage is decoded or kept. With no bot on a paired server, the folder is never opened.
- **`~/orca/sandbox/`, only if that folder exists**: the status files in `attive/` (only `*.json`, up to 64 kB each, links refused) and, when you open a finished run, its log in `registri/` (only a `.log` file named by that run's status file, up to 512 kB). See "The audit sandbox". If the folder is not there, nothing in it is read or watched.
- **Usage history and local logs:** `agent.listSessions` summaries through Orca's host API; for local Codex/Claude sessions, background summaries read the matching local rollout under `~/.codex/sessions` or `~/.claude/projects/<project>/<sessionId>.jsonl` after verifying the UUID session id (up to 60 sessions, each up to 32 MiB and 60,000 events; summaries cached in worker memory by `updatedAt`); **Read this session** loads full local detail on demand; **Match folders** reads only the first 64 KiB of eligible Codex rollout headers. Manual imports are read only in the visible panel and never sent to the worker. Local log detail is not persisted.
- **Nothing else.** In particular, no file of your projects.

Messages between agents are read whole by the worker and cut to subject and first line before anything is shown or stored. Prompts, tool input and terminal previews are dropped.

### What it sends, and only when you ask

| Action | Command | When |
|---|---|---|
| Queue choice | `orca orchestration send --from regia --to bot:<id> [--item <number>] --type status --subject "Regia · choice · item <number>" --body-file -` | Only after you picked a bot (or "the bot that asked") in the Queue's **Send choices to** menu and clicked an option of a question. The body asks the bot to record the owner choice on the item (`Please record the owner choice on item <n>: <label>`) and tells it to use `orca bot item set`; plugins cannot answer an item for you |
| Confirm / reopen / Clean | none (plugin storage only) | Explicit click in Review or Runs |
| Review quick reply | `orca agent send --id orca_session_id:<id> --text <text>` | Explicit Send in a Review card; a closed Bot chat is reopened with `orca bot chats open --chat=<id> --bot=<name>` first |
| Run message reply | `orca orchestration reply --id <msgId> --body <text> --full` | Explicit Send in a Run/ticket row |
| Ask Router to reassess | `orca orchestration send --run <id> --to run:<id> --from run:<id> --type question --subject "Conditions may be ready, reassess" --body ... --payload <json> --full` | Explicit **Ask Router to reassess** click |
| Open a Bot chat | `orca bot chats open --chat=<id> --bot=<name> --focus` | Explicit bot or chat **Open** click; when the bot has more than one listed chat tab, a chooser picks the specific tab (single tab opens directly) |
| Release a finished supervised worker | `orca orchestration worker-release --dispatch <id>` | Explicit confirmed **Clean** in a Bot card's spawned section; only for a settled worker matched to the selected finished child. Idempotent; `retained`/`release_pending`/`release_unknown` are not forced |
| Close a finished terminal pane | `orca terminal close --terminal <handle>` | Explicit confirmed **Clean** in a Bot card's spawned section; only for a `term_...` child with no usable supervised release |
| Clear unbound mail in Orca | `orca orchestration reset --messages` | Explicit **Clean in Orca** inside the `run_unbound` confirmation, with the global warning and a confirmation flag. Deletes **all** orchestration messages on that host and cannot be undone |

Everything else is read-only. No read from the panel, scan or Doctor sends a message; the whitelist rejects every other write command. A paired-server command carries `--environment <server>`. The text for Queue choices comes only from the item as Orca has it, read again a moment before; the message body goes on standard input, never on the command line.

### What it never does

- No network of its own: it makes no request to any server, and Orca's panel frame has no network anyway. Orca's CLI talks to your paired Orca servers when it lists bots; the plugin asks it to read them, or to send them a choice, only for the servers you pick.
- No telemetry, analytics or tracking of any kind.
- No dependencies: no package is installed, nothing is downloaded, there is no build step.
- No writing outside its own storage in Orca. It creates and changes no file.
- No `orca worktree rm`, no direct Orca SQLite access, and no faked deletion of chat tabs: structured chat sessions that Orca's CLI cannot close are only hidden locally until you close them in Orca.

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
| **Queue scan interval** | off | Off, 15 minutes, 30 minutes, 1 hour or 6 hours. Scans Runs/tickets for blocked, unanswered, overdue, failed and no-Router items and notifies only when the set changes. |
| **Notify on blocked tasks and unanswered messages** | on | Desktop notification for new `blocked` tasks and unanswered `question`/`escalation` messages. |
| **Notify on overdue reviews and Runs without a Router** | on | Desktop notification for pending tasks past their review date and Runs without a coordinator. |
| **Notify on failed tasks** | on | Desktop notification for new failed tasks. |
| **Notify when a conversation enters Review** | on | Desktop notification when a conversation finishes a turn and enters Waiting on my review. |
| **Show completed conversations and Run history** | off | Shows the Done section in Review and history Runs by default. |
| **Show the last reply preview on Review cards** | on | Shows a short preview of the last assistant reply on Review cards. |
| **Include Bot chats in Review** | on | Reads Bot chats via `orca bot list/chats` and includes them in Review. |
| **Include paired servers in Review and Runs** | on | Uses the selected Paired servers for Review and Runs reads as well. |
| **Archive existing history as done on first run** | on | Quietly archives existing conversations as Done on first use so old history does not flood Review. |
| **Workspaces to ignore in Review** | empty | Comma-separated workspace names Review should not track. |
| **Usage default range** | last 7 days | Range shown when Usage opens: today, last 7 days or last 30 days. |
| **Estimated USD per million input tokens** | 0 | Optional input rate for estimated Usage cost. 0 keeps cost unknown (`—`). |
| **Estimated USD per million output tokens** | 0 | Optional output rate for estimated Usage cost. 0 keeps cost unknown (`—`). |
| **Usage trend granularity** | step | Default Trend grouping: step or turn. |
| **Usage trend mode** | total | Default Trend mode: cumulative Total or Change (delta). |
| **Show Fleet in Usage** | on | Show live agents and recorded delegations with timestamps in Usage. |
| **Usage tool order** | time | Tool call ordering in session detail: time, name or call count. |
| **Usage file order** | recent | Touched-file ordering: recent activity, name or touch count. |

### Choices

In the Queue every option of a question is a button, one per line, with the recommended one marked. An item with several questions gets one group of buttons per question.

The bot that receives your choices is picked in the Queue, in the **Send choices to** menu under "Decide now": nobody (the default), the bot that asked, or one of your bots. The pick is kept in the plugin's own storage; picking a bot sends nothing.

- **Nobody picked (the default).** Nothing is sent. A click marks your choice on the card, copies the answer to the clipboard when the panel is allowed to ("Item 12: One more review round"), and opens the chat of the bot that asked, where you paste or write it.
- **A bot picked.** A click sends your choice to that bot as a status message, once: the item, the question, the option with its exact label, the time, and an explicit request to record the owner choice on the item (using `orca bot item set`), so the bot can clear Needs you. The plugin first reads the item again; if the question changed or the item no longer waits on you, nothing is sent and the card says so. A successful send immediately hides that item/question from the Queue, Decide now, waiting counts, status bar and notifications for that `item + question.eventId`, persisted in the plugin's storage across panel and worker restarts. The real Orca item stays in Overview, Office and Flows. A second click or a stale panel never sends it twice. The same `eventId` stays hidden while the bot has not updated Orca; a **new `question.eventId`** or an item that left `needs_you` and reopened shows again. For a multi-question item only the answered question group is hidden; unanswered questions remain visible. A small "Choice sent" record notes when the bot has not recorded the choice yet after five minutes, without counting it as waiting on you. Failure keeps the item visible with the error and allows retry.
- **The bot that asked.** The same, but each choice goes to the bot whose item it is: a choice on Atlas's item to Atlas, one on Sage's item to Sage. Use it when several bots ask you things and each keeps its own items. With paired servers read, an item of a server goes to its bot on that server.
- **Where the message lands.** A choice on the receiving bot's own item goes to the item's chat. When that chat belongs to a group of bots, which takes mail only from its members, it goes to the bot's Home chat instead, with the item's number in the subject and the body. A choice on another bot's item goes to the receiving bot's Home chat, with the owner named.
- **Create bot cards.** When an item that waits on you mentions a Create bot card and has no options of its own, the Queue shows a note on it: Orca draws that card only in the bot's chat, so the note's button opens that bot in Orca, like the item's own link. The chat's title is a hint, not a promise: the card is in the chat the bot posted it from. The proposed bot's name is shown only when the text gives it with `--name` or in bold right after "proposed"; the note is found by its English words.
- It is up to the bot to record the choice on the item; Orca gives plugins no way to answer an item for you. Nothing is ever chosen for you, not even the recommended option.
- A question that allows several choices uses checkable options and one **Send choice** button; the chosen labels are sent together in one answer, joined with `", "`, and one click cannot send the same question twice.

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
| `subAgentiAttivi`, `subAgentiConclusi` | a list with one entry per sub-agent at work (only its length is used); how many have finished |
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
- Names in the message list are inferred: Orca's mail records terminals and sessions, not names.
- `orca bot list` also asks your paired Orca servers, and one that hangs can keep it from answering: the last full list then stays on screen, marked as old, and is asked again every minute.
- A bot that lives on a paired server shows the emoji or the mascot it has in Orca, as Orca's sidebar on this computer last saw it. A picture uploaded for it is a file on the server, which neither Orca's CLI nor its plugin API hands over: it is shown only when a bot on this computer has the very same upload (a bot you moved to the server keeps it); otherwise that bot shows its initials. If Orca's data folder is somewhere unusual, or a later Orca keeps that list differently, those bots get a drawn icon too.
- Developed on macOS. The Windows and Linux support comes from contributors and is covered by tests that simulate those systems.
- Tested on a real Windows 11 desktop (Orca 1.4.283, local) with 0.9.0: the CLI answers, the status bar and the panel load the bots. With 0.8.5 on the same Orca every CLI call failed, even with the CLI's full path set: so the worker there most likely still starts without `APPDATA`, and the fix is needed after 1.4.280 too.
- Usage host history returns at most 200 sessions per query; truncated results trigger a bounded batch scan of up to 30 workspaces (4 at a time, at most 1,600 sessions merged) and say that history is truncated. Remote/SSH history, subagent transcripts and hidden conversations are not available from the host API.
- Usage local session reading accepts UUID session ids only, files up to 32 MiB, and 60,000 events; manual import accepts at most 12 files, 32 MiB each and 60,000 events in total. Excerpts are capped at 3,000 characters. Custom roots and WSL paths may need a manual import.
- Usage cost is an estimate from configured per-million rates and recorded input/output tokens; it is not a bill. Masking of credentials and home folder names is best effort.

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
orca plugin check . --json
```

`src/generic.test.ts` runs the plugin on invented data (`demo/demo.mjs`) with nothing configured, and checks what the worker reads, launches and calls. The bots, projects and people in that file are made up. `src/colors.test.ts` checks the colour templates: every token set, the contrast of their text, and their section of **[ prefs ]**.

`src/revisione.test.ts` covers the three-state review machine (first-run archive, Bot auto-complete, blocked/waiting, delegation filtering, child handoff and quick-reply grace windows, reply-hash/jitter guards, confirm/reopen). `src/osa.test.ts` covers Run/ticket mapping, statuses, overdue review dates, lost archiving, cleanup, filters, scan items, `run_unbound` hiding and the 250 KB cache preview, Doctor, and deduplicated notifications. `src/pannello.test.ts` checks Review/Runs pure HTML rendering, the spawned-agent and `run_unbound` cleanup controls, and count consistency across host/workspace filters. `src/integrazione.test.ts` drives the worker over a fake CLI: persistence (`review-store-v1`, `review-runs-v1`, local dismissals), explicit actions, `run_unbound` hide/reset, scans, Doctor and the status bar. `src/generic.test.ts` covers the explicit CLI write builders, Bot SPAWNED cleanup (worker-release before terminal close, structured chat dismissal, paired-server scoping, retained/pending/unknown handling), and that read rounds never invoke a write command.

`src/uso.test.ts` covers synthetic Codex/Claude/DSH/Captain parsing, usage aggregation, last-active-day vs request-time attribution, heatmap levels, rate-based estimated cost, unlinked folder matching, masking, local log verification/limits and 3,000-character excerpt caps without reading the real home directory. `src/usoWorker.test.ts` covers `agent.listSessions` caching, truncated workspace batch scanning, background local-log enrichment, explicit local reads and folder matching. `src/pannello.test.ts` checks Usage overview/detail HTML, clickable controls and manual import limits.

## How it is made

| File | What it does |
|---|---|
| `orca-plugin.json` | the manifest: panel, command, status bar item, events, settings, capabilities |
| `src/worker.ts` | the worker: reading rounds that never overlap, the status bar, notifications, the click |
| `src/fonti.ts` | the sources outside the plugin API: the CLI's fixed command list, the bot folders, the optional state file, the audit sandbox |
| `src/norma.ts` | pure functions: from raw data to the picture the panel draws |
| `src/opzioni.ts` | the settings and their neutral defaults |
| `src/protocol.ts` | the contract between worker and panel |
| `src/revisione.ts` | pure three-state review state machine (conversations, Bot chats, delegation filtering, grace windows) |
| `src/sessioni.ts` | reads local/paired sessions and Bot chats, enriches hierarchy, and runs explicit session reply/open actions |
| `src/osa.ts` | pure Run / ticket model: mapping contracts, states, lost/clean/reconcile, visibility, filters, scan items |
| `src/osaRaccolta.ts`, `src/osaDettaglio.ts`, `src/osaCache.ts` | Run CLI collection and mapping, Run detail/actions, 250 KB cache preview |
| `src/osaNotifiche.ts`, `src/osaDoctor.ts` | deduplicated scan notifications; version/manifest/storage/host Doctor checks |
| `src/revisioneWorker.ts` | worker-side Review/Runs subsystem: persistence, scans, Doctor, actions, status summary |
| `src/scelteLocali.ts` | pure Queue choice resolution: hides answered items/questions from the queue and counts while keeping real Orca data for Overview/Office/Flows |
| `src/spawned.ts` | pure Bot SPAWNED cleanup helpers: fresh child matching against `worktree ps`/`bot work list`/`worker-list`, release outcome parsing, and local dismissal persistence/filtering |
| `src/uso.ts` | pure Usage model: usage normalization, cost estimation, daily attribution, heatmap, trend, composition, merging and unlinked grouping |
| `src/usoLog.ts` | Codex/Claude/DSH/Captain log parsing, local log discovery and UUID verification, 64 KiB header folder matching |
| `src/usoWorker.ts` | worker-side Usage subsystem: `agent.listSessions`, 15 s cache, workspace batch scan, on-demand local read and matching |
| `src/usoPrivacy.ts` | best-effort credential and home folder masking, excerpt cap |
| `panel/viste.js` | the views as pure functions: from the picture to HTML |
| `panel/contesto.js` | the context windows: the ring, the two numbers in the scoreboard, the Context view |
| `panel/uso.js`, `panel/usoImport.js`, `panel/usoPrivacy.js` | Usage overview/detail views, visible-panel manual import parser and limits, panel masking |
| `panel/testi.js` | every text of the panel, in one table |
| `panel/marchi/` | the CLI marks the panel ships, and the list of which provider has one |
| `panel/regia.js`, `index.html`, `regia.css` | the page: asks for the picture, redraws what changed, runs the clicks |

No build step: Orca loads the TypeScript as it is written. Code comments and identifiers are in Italian; everything a user sees is in English.

## License

MIT. See [LICENSE](LICENSE). Original Regia © 2026 cryptosecco; fork maintained by rengaryang. The Review/Runs/scan/Doctor capabilities are adapted from rengaryang/orca-review-board v0.2.6 © 2026 ahang008 (MIT). Usage / Context Insights references the behavior of [LeriusLei/orca-context](https://github.com/LeriusLei/orca-context) (GPL-3.0) and [dsh-context](https://github.com/bowenliang123/dsh-context) but is an independent MIT reimplementation; no GPL code, comments or assets are included. Third-party marks: see [NOTICE](NOTICE.md).

---

Co-authored by Danilo (human) and HAL (agent) — https://agentisallyouneed.dev
