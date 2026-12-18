# Changelog

## 0.13.2 — 2026-12-18

### Fixed

- **Usage fills request, cache and tool metrics from local logs.** For local Codex and Claude sessions, the worker now enriches host summaries in the background from local rollouts (up to 60 recent sessions, four at a time, cached by session modification time, changes posted every four sessions). This populates requests, tool calls, cache hit rate and daily buckets without opening a session detail. Cost remains `—` until input/output USD per million rates are set.

## 0.13.1 — 2026-12-18

### Fixed

- **True multi-select in the Queue.** A question that allows more than one option now renders checkable options with one **Send choice** button. The selected labels are sent together in one answer, joined with `", "` (matching Orca's native multi-select answers), stored under the question's single choice key, and the item is hidden locally as soon as that combined answer is sent. Stale clicks return the original combined choice instead of sending again; single-choice questions keep their existing behavior and storage keys.
- **Working bots no longer show as listening.** A bot's representative Home session now prefers a working chat over an older finished agent in the same home, so a bot actively working shows **working** (or **working · N waiting on you**) in the diagram and tables instead of **listening**.

## 0.12.0 — 2026-12-17

Regia 0.12.0 adds explicit click-to-clean controls for two long-lived lists, synchronizing real Orca state where the CLI allows it and keeping local dismissals honest where it does not.

### New

- **Bot SPAWNED cleanup.** The **spawned** section of each Bot card now offers a compact **Clean** button when the bot has finished, failed or stopped agents with an Orca handle, plus a small per-entry action. A compact inline confirmation states what will happen before any write. On confirm, Regia re-reads fresh `worktree ps`, `bot work list` and `worker-list --limit 100 --full` on that bot's host (including paired servers via `--environment`):
  - a matched settled orchestration worker is released first with `orca orchestration worker-release --dispatch <id>`; `released` and `already_released` count as cleaned, while `release_pending`, `release_unknown`, user-kept/retained terminals and release errors are handled without forcing;
  - terminal agents with a `term_...` address and no usable supervised release are closed with `orca terminal close --terminal <handle>`;
  - structured chat sessions (`orca_session_id:...`) cannot be closed through Orca's CLI: Regia persists a local dismissal in plugin storage (`spawned.hidden`, scoped by host + bot + child key/address) and reports clearly that Orca chat tabs can only be closed in Orca; it never fakes Orca deletion.
  - Working (`lavoro`) and waiting (`aspetta`) agents are never cleaned, and Claude sub-agents (`tipo: 'sub'`) have no Orca handle and are excluded. Hidden entries disappear from the Bot card, diagram and spawned lists (and can be restored with **N hidden · restore**); new entries still show, and a dismissal is forgotten once Orca no longer lists the entry. After cleanup Regia forces a fresh read round and invalidates the Run/Review snapshot cache so counts, status bar and notifications follow.
- **`run_unbound` / "Mail from terminals in no Run" cleanup.** The no-router card for `run_unbound` (and its detail and grouped header) now offers **Clean** with an honest inline confirmation showing the group message count and the total orchestration message count across that Orca host:
  - **Hide in Regia** persists the dismissed message ids in plugin storage (`runs.messages.hidden`) so the card disappears immediately and after reload, with no Orca write; new message ids surface the card again.
  - **Clean in Orca** warns explicitly that it calls `orca orchestration reset --messages`, deletes **all** orchestration messages on that host across every Run (not only this group), and cannot be undone. It requires an explicit confirm flag and runs only after that click. On success Regia clears local dismissals for that host, invalidates the Run/inbox caches, re-reads fresh, clears `review-runs-v1` records for `run_unbound`, recomposes the picture and updates the scan summary, status bar and notifications; `run_unbound` with 0 messages, no tasks and no workers no longer appears in the main Runs list/counts. On failure local state stays unchanged and the error is shown.
- **Run_unbound as a visible no-router card.** `run_unbound` with mail is now a first-class no-router pending card (counted in `stats.noRouterRuns`, status bar and queue scan) instead of a "Run has its Router back" working row; its fingerprint includes its visible messages.
- **New explicit CLI write whitelist entries:** `orchestration worker-release --dispatch <id>`, `terminal close --terminal <handle>` and `orchestration reset --messages`, with their own validating argument builders and `--environment` support. They are only reachable from confirmed click handlers, never from read rounds. `argomentiDi` refuses to build them outside those handlers.
- No manifest settings or capabilities were added; `engines.orca` remains `>=1.4.299`. Version bumped to 0.12.0.

## 0.11.0 — 2026-12-17

Regia 0.11.0 adds Usage / Context Insights on top of the 0.10.0 Review, Runs and Health work. It is an independent MIT implementation; it references the behavior of LeriusLei/orca-context (GPL-3.0) and dsh-context without copying their code, comments or assets. Existing views, paired-server behavior, choices, colours and tests are retained.

### New

- **Usage / Context Insights view (`uso`).** New Usage tab fed by Orca's `agent.listSessions` (`history:read`, guarded with `host.has`) with a 200-session limit, truncation notice, 15-second cache, forced refresh and bounded batch scan of other workspaces (4 at a time, up to 30 workspaces). Host summaries are attributed to the last active day; local traces to request time, and the two rules are labelled separately. Cumulative tokens are shown separately from current context size.
- **Overview.** Last 7 days of billed tokens and estimated cost as two series with independent scales, an 8-week activity heatmap with clickable day filtering, today/7d/30d range, workspace/agent/date filters, search, sort by usage/context/recent activity, KPIs (tokens, estimated cost, cache hit rate, sessions, requests, tool calls) and unlinked-session grouping by agent.
- **Unlinked project matching.** **Find unlinked projects → Match folders** reads only the first 64 KiB of matching local Codex rollout headers to find their working folder. The result is a temporary grouping key that can be cleared and never edits Orca's projects.
- **Explicit local session reading.** **Read this session** finds a matching Codex rollout under `~/.codex/sessions` near its creation date or a Claude file under `~/.claude/projects`, verifies the UUID session id and returns the parsed summary/excerpts. Back to list discards local detail. Codex and Claude logs support session metadata, model context, token usage and token counts, messages, reasoning, function/tool calls and outputs, task events and context changes.
- **Manual local log import.** **Open local logs** accepts uncompressed JSON/JSONL (Codex, Claude, DSH events, Captain trace fields), processed only in the visible panel: at most 12 files, each at most 32 MiB, at most 60,000 events in total; clearable with **Clear imports**. Excerpts are capped at 3,000 characters.
- **Context detail, Trend and Browser/DNA.** Usage breakdown (cached input, other input, cache write, output, reasoning), cache hit rate, paired tool time, composition (explicit snapshot first, character-distribution estimate fallback), context window, tool calls/results, file activity, command execution, context events, Trend with step/turn and Total/Change, Browser/DNA excerpts and category filters, two-point comparison, current/cumulative excerpt toggle, and a **Quick summary (/context)** button.
- **Fleet & delegations.** Live agents reuse Regia's Overview/Office data; recorded delegations with timestamps come from loaded local logs. Clicking a member opens its session detail when available.
- **Privacy.** Best-effort masking of common credentials and personal home folder names in displayed titles and excerpts. No network calls and no model calls; local details are not persisted.
- **Estimated cost settings.** Configurable USD per million input and output tokens; only requests with known input and output and both rates above zero are billed, unknown stays `—`, estimates are marked. Cached input and cache writes count as input.
- **New settings:** `usageDefaultRange`, `usageInputUsdPerM`, `usageOutputUsdPerM`, `usageTrendGranularity`, `usageTrendMode`, `usageFleetVisible`, `usageToolOrder`, `usageFileOrder`. Manifest capability `history:read` added; `engines.orca` raised to `>=1.4.299`; version bumped to 0.11.0.

### Fixed

- **Queue choices now clear immediately.** After a successful choice sent with a bot selected, the item/question (`item + question.eventId`) is treated as resolved locally at once: it leaves the Queue, Decide now, waiting counts, status bar and notifications, and the resolution persists in plugin storage across panel and worker restarts. The real Orca item remains visible in Overview, Office and Flows. The same eventId stays hidden while the bot has not updated Orca; a new question eventId (or an item that left Needs you and reopened) shows again. Multi-question items hide only the answered question group; paired-server and group-chat behaviour and duplicate-send protection are preserved. Failed sends keep the item visible with the error and retry; with no bot selected the copy-and-open behavior is unchanged.
- **Clearer bot request.** The status message now says `Please record the owner choice on item <n>: <label>` and asks the bot to record it with `orca bot item set` (or its usual update), so the bot can clear Needs you; the plugin never forges an owner answer.
- **Choice-sent record.** A lightweight note keeps the chosen time and shows "Bot has not recorded this choice yet" after five minutes, without counting it as waiting on you.

## 0.10.0 — 2026-12-17

Regia 0.10.0 is a fork of `cryptosecco/orca-regia-plugin` 0.9.5 (MIT), maintained at `rengaryang/orca-regia-plugin`. It keeps every existing Regia view, test, paired-server read, choice-sending behaviour and colour preference, and integrates the core capabilities of `rengaryang/orca-review-board` v0.2.6 (MIT, same owner). New settings were added to the manifest; existing capabilities are unchanged.

### New

- **Review view (`revisione`).** A persistent three-state store (`review-store-v1`): Waiting on my review / In progress / Done (done hidden by default). Conversations come from `orca agent list --json` and Bot chats (`orca bot list/chats`), on this computer and selected paired servers (host-scoped ids, per-host degradation). First use quietly archives existing conversations as Done; a new reply brings them back. Reply hashes plus a 5-second timestamp jitter guard prevent false resurrections. Quick replies (`orca agent send`) move a card to In progress with a grace window; viewing/expanding never clears a card; delegated/subordinate turns report to their Bot/coordinator; Bot chats auto-complete unless blocked/waiting. Cards show agent, title, workspace, reply preview, time, details, reply, open, confirm done and reopen. Bot "Needs you" items remain in the Queue and are not duplicated.
- **Runs & tickets view (`runs`).** Reads `orchestration run-list --limit <N> --full`, `task-list --run <id> --full`, `run-show --id <id> --full`, `worker-read --dispatch <id> --limit <N> --full` and the existing worker/inbox/worktree/project/terminal/agent reads. Shows blocked (with blocked question), ready, pending (overdue `复查：YYYY-MM-DD` / `Review: YYYY-MM-DD`), failed, dispatched, completed and cancelled tickets, dependencies, Router/Executor messages, spec/result, completed counts grouped by Run/project/workspace/agent, and Run-level "No Router" rows. Blocked/failed/overdue tickets with no live worker and an ended execution window for over 60 minutes are marked lost and archived. Clean history persists `dismissedAt`. Details paginate `worker-read` history. Filters: clickable badges, host/workspace/project/agent/status, search, grouping. A 250 KB cache preview keeps pending Runs first and reports shown/total.
- **Explicit click-only actions.** Run message reply (`orchestration reply`), Router reassess (`orchestration send --type question`), session quick reply (`agent send`), Bot chat open/reopen. Confirm/reopen/Clean only touch plugin storage. Ordinary reads, scans and Doctor never write.
- **Queue scan, notifications and status bar counts.** Optional periodic scans (off/15m/30m/1h/6h) and manual scans for blocked, unanswered, overdue-pending, failed and no-router items, with per-category fingerprint deduplication and a silent first baseline. The status bar adds filtered review/Run counts. Panel badges, host/workspace filters, the scan and lists share the same visible set; when the current scope has zero items but other scopes have urgent ones, the panel offers "Show all".
- **Health & Doctor.** Collapsible panel section with Run scan / Run doctor buttons, last scan summary, and checks for CLI/runtime versions, manifest `engines`, storage schema and host API availability.
- **New manifest settings:** `queueScanEvery`, `notifyOnBlocked`, `notifyOnOverdue`, `notifyOnFailed`, `notifyOnReviewReady`, `showCompleted`, `showLastReply`, `includeBots`, `includeRemoteHosts`, `seedExistingDoneOnFirstRun`, `hiddenWorkspaces`.

### Changed

- Manifest repository points to `https://github.com/rengaryang/orca-regia-plugin`; version bumped to 0.10.0; README and NOTICE credit the MIT fork and `orca-review-board` v0.2.6.
- Status bar item and notifications now include Review/Runs counts and scan alerts while keeping the original Queue behaviour when no review data is present.

## 0.9.5 — 2026-12-11

It asks for the same capabilities and settings as 0.9.4, so updating needs no new approval. The preferences below are kept in the plugin's own storage.

Thank you to **HandyJoshua**, who wrote the three things in this version and their tests (#22).

### New

- **Platform and model on every card.** Agents, bots, their workers and the Queue's items show what they run on, in a small bordered label such as "Claude · Opus 5.5"; the exact id and the effort are in the tooltip, and in the long form of the label. The model comes from the optional state file, or from Orca for orchestration workers (`orchestration worker-list`). When neither says, the label shows the platform alone, and an effort nobody gave is left out: nothing is guessed. The labels are on by default; the **[ prefs ]** box turns them off, or makes them long.
- **The effort of orchestration workers.** Orca gives it one worker at a time, so the plugin runs one more read command, `orchestration worker-show --dispatch <id> --full`: in the background, once for each dispatch of this computer that `worker-list` lists with its agent. A round never waits for it; at most two run at a time, each with an 8-second timeout; one that does not answer is asked again a minute later; only the 24 most recent dispatches are asked; and none is asked while the labels are off. Workers of paired servers stay without effort.
- **Colour templates.** Four of them: **Classic**, today's colours and the default, so nothing changes until you pick another; **Orca**, the colours of Orca around the panel, following its light or dark theme; **Terminal**, green on a dark screen; **High contrast**, text at 7:1 or more. The switch shows at once, without a reload. The server mark and "working · waiting on you" keep at least 4.5:1 on their card in every template.
- **A [ prefs ] box** in the top bar, one section per topic: platform and model, and colours.

## 0.9.4 — 2026-12-10

It asks for the same capabilities and settings as 0.9.3, so updating needs no new approval.

### New

- **Working and waiting on you, both at once.** A bot with an item in Needs you used to say only "1 waiting on you", also while its chat had a turn in progress or one of its agents was working: the work was hidden behind the question. Now it says both, "working · 1 waiting on you" (or "workers busy · 1 waiting on you"). In the diagram its card stays amber, with "working" in blue above the count and a straight blue edge on the left; on its card in the lists the two states stand side by side, each with its mark; on the Office map its avatar sits at the desk and types, with the question mark above it. The same goes for an agent that waits on you in its terminal while its sub-agents are busy. Who only waits looks as before.

### Changed

- **A handoff in progress counts as work.** A bot whose worker is still on a handoff says "workers busy" also when that worker runs in a folder that is not one of the bot's workspaces, where only the handoff tells. It used to say "listening", or only "1 waiting on you".

### Fixed

- **The "now" row of a bot's card no longer runs into the rows below it.** Since 0.9.3 its lines (what the bot is answering, the worker it follows, the last request) were stacked on top of each other and over "items", because the rule that places the lit wires of the diagram also caught them.

## 0.9.3 — 2026-12-08

It asks for the same capabilities and settings as 0.9.2, so updating needs no new approval.

### New

- **A server mark next to every bot and agent that lives on a paired Orca server**: the two shelves of the "server" icon Orca itself puts next to them. It is on the bot's card in the diagram, next to its name in the lists and cards, and on the corner of its avatar on the Office map; hovering says which server. With the mark there, a bot that shares its name with one of yours no longer carries the server's name in brackets.
- **A bot of a paired server always opens with a click**, also while that server is off in the Paired servers menu. Until now the click answered that the server was not being read, or did nothing when the bot's home was not known. The panel now sends which bot it is, and the worker asks that server for its tabs once (`worktree ps`), finds the bot's home there and opens it. Reading the server stays off until you turn it on; a server that does not answer is said, and is left alone for a minute.
- **The picture of a bot on a paired server.** A picture uploaded for a bot is a file on the computer the bot lives on, and neither Orca's CLI nor its plugin API hands it over, so those bots showed a drawing made from their name. Now, when a bot on this computer has the very same upload (a bot you moved to a server keeps it), that file is shown. Otherwise the bot shows its initials, like any bot whose uploaded picture cannot be read. Emoji and mascots work as before (#7).

### Changed

- **Lit wires in the diagram no longer redraw the page at every frame**, the Office's keys, bubbles and sub-agent dots moved to a layer above the map, and the spinner and the cursor animate without steps: the panel costs less to keep open.
- With every paired server read, one that does not answer and has nothing on screen is no longer a red line in the header.

## 0.9.2 — 2026-12-05

Thank you to the people who use Regia and sent these changes:

- **icaceresc** measured what Regia cost with the panel closed and fixed it (#17).
- **sanastasiou** found why the CLI never paused (#13), made a click open the chats and workspaces of a paired server (#14), and brought Create bot cards to the Queue (#15).
- **backpropagation6** brought choices to the bot that asked and to items in group chats (#18).
- **arqueon** found on a real paired server that Orca opens a server's workspace by the id `worktree ps` gives (#19), and tried choices to each item's own bot with local and server bots in one Queue (#20). Both were already on their way in through #14 and #18; his two cases are now tests.
- **zumarchworks-blip** tested 0.9.0 on a real Windows 11 desktop (#10).

It asks for the same capabilities and settings as 0.9.1, so updating needs no new approval.

### New

- **Send choices to: the bot that asked.** A new entry in the menu sends each choice to the bot whose item it is, instead of one bot for every item. With one bot picked, choices on other bots' items reach that bot's Home chat, where it usually cannot record them. Thanks to backpropagation6 (#18). With paired servers read, an item of a server goes to its bot on that server and an item of this computer to its bot here, from the same Queue: the case arqueon tested live (#20).
- **Create bot cards in the Queue.** When an item that waits on you mentions a Create bot card and has no options of its own, the Queue shows a note on it. Orca draws that card only in the bot's chat, so the note says whose chat it is, with the chat's title as a hint, and its button opens that bot in Orca like the item's own link. The proposed bot's name is shown only when the text gives it with `--name` or in bold right after "proposed". Thanks to sanastasiou (#15).

### Changed

- **With no panel open, the CLI is read once a minute** instead of all the time. The status bar and notifications stay on, up to a minute late. Opening the panel reads again at once: the queue, agent states and messages come first, the rest in turns. Thanks to icaceresc (#17).
- **With the panel open, the four-second pause now runs from the end of a read**, not from its start. With many bots a read takes longer than four seconds, so the next one began at once and the CLI ran back to back. An Orca event no longer starts a read of its own: the next one is a few seconds away. The queue now shows up a few seconds later than before, and a full turn of the slow refresh takes longer when a read is long. The idea comes from sanastasiou (#13).

### Fixed

- **A click on a paired server's bot or workspace opens it.** Orca's workspace list often leaves paired servers out, so the click found nothing and fell back to the bot's card. The id that Orca opens is now taken from that server's `worktree ps`, and it stays in the worker. Right after the worker was resting only that server's `worktree ps` is read, not a whole round, and a server that does not answer is left alone for a minute. A git worktree of a server, which Orca does not open yet, opens its bot's home instead and says so; any other error is shown as Orca gives it. Thanks to sanastasiou (#14) and to arqueon, who confirmed it on a real paired server (#19).
- **A bot with no open session still has "Open chat":** it opens the bot's home, when Orca lists it. A click on one of its agents keeps going to the agent's own terminal when it has one. Thanks to sanastasiou (#14).
- **Items in a group chat.** A choice on an item whose chat belongs to a group of bots was refused by Orca ("Group bot sessions accept peer requests only from current members of their own group"), because Regia is not a member. It now goes to the bot's Home chat, with the item's number. Thanks to backpropagation6 (#18).
- **A bot on a paired server shows its picture.** It had a drawn icon, because the CLI lists those bots without an avatar and their folder is on the server. The plugin now takes the emoji or mascot from the list Orca keeps on this computer for its own sidebar (see "What it reads" in the README). This is one more place read on disk, and only when `bot list` shows a bot on a paired server. A picture uploaded for such a bot is still not shown.
- **A bot's context window is that of its Home chat.** With a state file, a bot with several chats showed the number of its most active one, so an old, full chat could pass for the bot. Now the ring, the card, the diagram, the scoreboard and the Context view use the session named `Home` (or `Home-two-words`). The bot's other chats get a row of their own, named after them and marked "other chat of …". With no Home session, or with two, the bot has no number. An earlier Home still running is set aside when `orca bot chats` shows that the Home chat moved well after it, or that the new Home has not been used yet. If your state file names a bot's Home session in another way, write `Home` in its `nome`.

## 0.9.1 — 2026-11-30

- The description of the plugin in the marketplace has been rewritten.

## 0.9.0 — 2026-11-30

This release brings fixes for Windows and Linux and support for paired Orca servers, most of them contributed by people who use Regia. Thank you to Simple-YU-268, wolverin0, pangpang778, CoolLoong and ryanlawyer.

It asks for the same capabilities and settings as 0.8.5, so updating needs no new approval.

### New

- **Paired Orca servers.** Off until you turn them on in the new **Paired servers** menu at the bottom of the Overview. When on, each server's bots, items, workspaces, messages and automations show next to this computer's. A click or a choice about one of them goes to its server, or does nothing. A server that does not answer is named, keeps its bots and items on screen marked as not updated, and is left alone for a minute. Thanks to ryanlawyer (#1).
- **Context windows**, if your state file carries them: a ring on each agent's and bot's picture (green below 60%, amber from 60%, red from 80%) with the number next to it, "context ≥80%" and "60-80%" in the scoreboard, and a Context view with everyone, fullest first. An agent without a number gets no ring: nothing is estimated. Without a state file, nothing changes. The README lists the fields the file needs, with an example.
- **The CLI's name instead of the provider's**, when it is known and all of that provider's agents run it: on the agent's card, in the tooltips and in the scoreboard ("2 of 4 Claude Code agents working now"). No new logos.

### Fixed

- **Windows:** with Orca before 1.4.280 the plugin worker starts without `APPDATA` and `LOCALAPPDATA`, so every CLI call failed. They are now put back for the CLI, and the CLI is called by its full path. Choices sent to a bot use the same environment. Thanks to Simple-YU-268 (#3) and wolverin0 (#4).
- **Windows:** bots' mascots are read from the Orca app wherever it is installed. Thanks to pangpang778 (#9).
- **Linux:** the CLI is found in Orca's data folder, in the installed app, then as `orca-ide`. A plain `orca` is never run, because on Linux that is the GNOME screen reader. Thanks to CoolLoong (#5).
- **A `bot list` that does not answer no longer takes the panel down.** The last full list stays on screen with an amber line saying how old it is, the list is asked again every minute in the background, and Refresh always asks again. Choices already sent are not forgotten in the meantime. Thanks to wolverin0 (#6).
- **One slow bot no longer holds up the others:** its read is skipped for a minute and its last data stays. The queue's own reads are never skipped.
- **"Data stalled"** in the status bar now needs every source to be down. With only the CLI silent, it warns that the queue may be out of date.
- **If you clear the state file setting** while a view that needs it is open, the panel goes back to the Overview. A file that cannot be read for a moment keeps the view open and says so.

### Not covered yet

- Bots on a remote Orca server still show the drawn icon instead of their avatar, because Orca does not expose those pictures (#7).
- Tested on macOS and in Linux virtual machines; not yet on real Windows and Linux desktops or with a real paired server. Reports are welcome.

## 0.8.5 — 2026-11-27

- The options of a question in the Queue are buttons, one per line, with the recommended one marked; an item with several questions gets one group per question, and an option's note shows under its label.
- A new menu in the Queue, **Send choices to**, under "Decide now": nobody (the default) or one of your bots. Nobody: a click sends nothing; it copies your answer and opens the chat of the bot that asked. A bot: a click sends your choice to that bot as a status message, once, so it can record it on the item. The card says "Sending…", "Sent at 10:42" or "Not sent" with the reason. Picking a bot sends nothing, and nothing is ever sent without your click.
- Same capabilities and settings as 0.8.4: the pick is kept in the plugin's own storage, so updating does not ask for approval again.

## 0.8.4 — 2026-11-26

- Fixed: a bot counted once per chat. Orca lists every chat a bot has ever had in its home, old and finished ones included, and the Office made an avatar of each: with about ten bots the bots' room could show 65 avatars and the Office 74 agents. Now each bot is one avatar, known by its id, with the state of its most active chat (waiting on you, then working, then in error, then the latest) and a click opens that chat. The Office tab, the scoreboard, the "all" and "idle" counts and the status bar count the same avatars. Workers a bot started stay agents, one each. A chat that waits on you is still among what waits on you.
- Fixed: a bot's workspaces are matched by id, not by name, so a bot with a workspace called "main" no longer gets every other project's "main" and its agents.
- Fixed: the same bot listed twice by `orca bot list` (once from a paired server that is the same Orca) is one bot. With the optional state file, an agent that edits a bot's files from a project stays an agent of that project.
- Same capabilities and settings as 0.8.3: no new approval.

## 0.8.3 — 2026-11-26

- CLI marks: the scoreboard and the Office show the `>_` of Codex and the mark of Grok CLI instead of a plain shape. Claude Code and Gemini CLI keep a plain shape with the name written: their owners' trademark rules ask for permission first. Details and attributions in NOTICE.md.
- The audit sandbox, if you have one: when `~/orca/sandbox/` exists and a run is going, the scoreboard says "N in sandbox" and "N blocked", whoever runs third-party code gets a lock and walks into a fenced Sandbox room in the Office, every blocked attempt flashes red, and a click opens the run, live, then its log. The status-file format is in the README. Without that folder nothing appears, nothing is read and nothing is watched.
- Same capabilities and settings as 0.8.2: no new approval.

## 0.8.2 — 2026-11-24

- The Office is a map: one room per project, one avatar per bot and agent, at a desk when working, with a question mark when waiting on you. The list is one click away.
- The scoreboard goes from total to detail: agents working, then by provider, then waiting and failing. A number opens the list of those agents.
- Quieter pages: fewer colors, decisions as cards, long explanations behind "how to read this"; the header speaks only when a source stops answering.
- If the optional "State file" setting is filled in and the file stops updating for more than a minute, a red band and a red status bar item say so, and its last data stays on screen marked "not updated since". Without that setting nothing changes.
- Fixed: two worker cards could overlap in the diagram.
- Same capabilities and settings as 0.8.1: no new approval.

## 0.8.1 — 2026-11-21

- Smaller package: screenshots as WebP at 1600×1000.

## 0.8.0 — 2026-11-21

- First public release: a read-only control room for Orca bots in the right sidebar, with four views (Overview, Queue, Flows, Office), a status bar item and a desktop notification when something new waits on you.
