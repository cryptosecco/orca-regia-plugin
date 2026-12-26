# Changelog

## Unreleased

It asks for one more capability, `history:read`, so updating needs a new approval, and it needs Orca 1.4.291 or newer.

### New

- **A Chats view**: one row per chat, with one status (Needs you, Working, Failed, Done, Idle) and the reason for it, with the agents outside the bots' homes by project below. N, Shift+N, J, K, the arrows, Enter, 1 to 5 and Esc work in that view. Its behaviour, and parts of its code, come from Mission Control by Junior Sartori (MIT, see NOTICE.md).
- **Close an agent's terminal from the Chats view**, after a confirm in the row. Only an agent with its own session, in a terminal of this computer; never a chat. The confirmation is good once, for one minute, for that agent as it was.
- **Model, tokens and text of each chat**, three boxes in **[ prefs ]**, off at first.
- **Context use without a state file**, off at first: the numbers of the last reply in each Claude Code transcript. Only numbers reach the panel.
- **The last recorded account of each chat**, off at first: the Claude organization its transcript names last.
- **The server's name** is written on every tile of a bot on a paired server, not only on hover.

### Changed

- **What an agent said is shown only with "show the text of each chat" on.** Without `programStatus`, 0.9.7 fills the line that says what an agent is doing with the first line of its last message, for everyone. That box, off at first, now decides it. With it on, that text still never goes into the Queue or a notification.
- **A box unticked in [ prefs ] takes effect at the click**, and a choice that could not be saved says so.
- **The Office card with no state file** keeps the account and the context use when they are turned on.

### Fixed

- **The panel really waits two minutes for the picture.** The limit was passed in the wrong place, so Orca's default of 30 seconds still applied.
- **Commands for this computer stay on this computer**, also when Orca was started with `ORCA_ENVIRONMENT`, `ORCA_PAIRING_CODE` or `ORCA_REMOTE_PAIRING` set.
- **A chat counts as opened only when Orca's answer names that chat**, and a click that names a malformed server opens nothing. A paired server that did not answer in the last minute is not asked again by a click.
- **A named pipe in place of a file is refused at once**: pictures, the state file, `bot.json` and transcripts.

## 0.9.7 — 2026-12-24

It asks for the same capabilities and settings as 0.9.6, so updating needs no new approval. It runs one more command of the Orca CLI, and only when you click a chat link: `orca bot chats open`, see below.

Thank you to **arkadiyg**, who found that chat links stopped at the bot's workspace and pointed at the command that opens the chat itself (#33), and to **giangise1105**, who ran Regia with more than ten bots on Windows 11 and wrote up, with a test case for each, the four groups of problems fixed below (#29). Thank you to **PudiPara** (#28) and **ryanlawyer** (#16), who timed every CLI command on their machines and showed that the red banners were about a slow CLI and one slow read, not a dead one, and to **Avis-Rio** (#7), who first reported "Not updating" with a remote server. Thank you to **StaggerLee5**, who asked to see which sub-agents a worker runs and noticed the state file already had one entry for each (#30).

### New

- **Which sub-agents a worker is running.** A card used to say only how many sub-agents were at work. With a state file that says more about each one, the card now lists them under the count, one short line each: its agent type or description, then its model and how long it has been running, when the file gives them. In the file, an entry of `subAgentiAttivi` can be a line of text ("builder: Write the migration") or an object with `tipo`, `descrizione`, `modello` and `daSecondi` (Claude Code's `subagent_type`, `description` and `model` are read too). Four lines are shown, then "+N more"; the count is the real one. In English and in Chinese. A file that gives only the number shows what it did before. Orca itself does not say which sub-agents an agent runs, so without a state file there is nothing to list. Thanks to StaggerLee5 (#30).

### Fixed

- **"open chat" and "answer in <bot>'s chat" open the chat.** They used to open the bot's home folder as a workspace, so you landed on whatever chat that bot's tab last showed. Now the click runs one more command of the plugin's fixed list, `orca bot chats open <chat id> --bot <bot id> --focus`: "open chat" on a bot's card, in the Office and in the diagram opens its Home chat; "answer in <bot>'s chat" on a Queue item opens the chat that item belongs to, and the Home chat when Orca does not say which one it is. The command gives the chat its tab back (also a chat Orca had closed) and brings it to the front; it sends nothing to the bot. Only ids enter it: the bot's id from `bot list` and a chat id from `bot chats` or from the item, both checked before the command runs. For a bot on a paired server the command goes to that server (`--environment`), and the bot's workspace is opened as well. On an Orca that does not have the command yet, or when Orca refuses or does not answer, the click does what it did before, opens the bot's workspace, and a note says why the chat itself was not opened. Thanks to arkadiyg (#33).

- **Slow is not stopped.** Three red banners came up for a CLI that was only slow:
  - *"Bots: the Orca CLI is not answering".* Every read was stopped after 10 seconds; on Windows `bot list` alone can take 6 to 17. A read of a round now gets 30 seconds. After the first read that runs out, the rest of that round to the same computer gets 10 again, so a CLI that really is down costs about what it did. A single missed round with good data a few seconds old is no longer said in red: it is after a minute. No data at all is said at once, as before. Thanks to PudiPara (#28).
  - *"Server … is not answering".* One read about one bot stopped by the limit (`bot chats` of a bot with many chats took 13 seconds) silenced the whole server for a minute, again and again. Now such a read only skips that bot and that read for a minute, as on this computer. A server is silent when its own lists do not answer or it cannot be reached; those are asked first, so a server that is down is found by the first group of commands. A server that had answered is named in the header when it has been silent for a minute; its bots are marked "not updated" at once. Thanks to ryanlawyer (#16).
  - *"Not updating: last data from … ago".* It showed whenever the picture was older than 30 seconds, and a round that reads a slow CLI takes longer than that by itself. The picture now says how long its round took, and the banner waits 30 seconds plus twice that, five minutes at most. Thanks to Avis-Rio (#7), PudiPara (#28) and ryanlawyer (#16).

  Nothing runs more often or more at once than before: commands to this computer one at a time, to a server six at most.
- **Bots on a paired server: where #7 stands.** *Opening:* a chat link of a server's bot now opens that chat on the server (`orca bot chats open … --environment <server>`) and then the bot's workspace there; before, it opened the workspace only. *"Not updating":* see "Slow is not stopped" above. *Pictures:* a mascot or an emoji shows since 0.9.3; a picture uploaded on the server still shows only when a bot on this computer has the same upload, because neither `orca bot list --json` nor the plugin API gives it (checked again on Orca 1.4.320). Thanks to Avis-Rio (#7).
- **Windows: bots are recognised from paths written with `\`.** Orca lists a bot's home as `C:\Users\you\.orca\bots\<name>`; the plugin looked for `/`, so on Windows a bot had no folder name (and with it no picture from its folder), and a click on its card or on an agent ended with "Cannot find this tab in Orca." Paths of Windows are now compared with either separator, `~\` expands like `~/`, and the folder of the state file is watched there too. The check that a picture or a log really is inside its folder, links refused, is unchanged. Thanks to giangise1105 (#29).
- **A slow CLI no longer looks like a dead worker.** The panel waited 30 seconds for the picture, Orca's default; where each CLI command takes seconds (Windows, many bots) the first read and a refresh take longer, and the panel said the worker was not answering. It now waits two minutes, and "refresh" answers after 25 seconds at most with the picture it has while the full read goes on; the panel redraws when it ends. The background `worker-show` commands can no longer pile up: those in flight and those waiting are 24 at most together, and one whose dispatch is gone is dropped. Commands to this computer still run one at a time. Thanks to giangise1105 (#29).
- **"What it is doing" is back on agent cards.** Recent versions of Orca no longer give `programStatus` in `worktree ps`, so the line was empty. It now falls back to the first line of the agent's last message, cut to 90 characters. (`activity`, in Orca 1.4.320, is the chat's title and state, not what the agent does: it is used only if it is plain text.) Thanks to giangise1105 (#29).
- **The Office card of an agent** no longer shows the empty rows of the state file (context, cache, sub-agents, and what is missing) when no state file is set, like the other cards. Model and effort stay when Orca gives them for an orchestration worker. Thanks to giangise1105 (#29).

### Changed

- **More agents by name.** `opencode2` is OpenCode, `copilot` Copilot, `dsh` DeepSeek Harness, `muse` Muse and `omp` OMP: the ids and names Orca's own CLI lists. Any other id is still written as it is.

### Limits

- The Windows fixes were tried with Windows paths and answers on macOS, not on a Windows machine.
- A worker whose `worktree ps` row has no `taskTitle` still gets no model from `worker-list` unless its terminal matches: on Orca 1.4.320 the title is there, and without it nothing tells a worker from a chat in the same workspace.

## 0.9.6 — 2026-12-22

It asks for the same capabilities and settings as 0.9.5, so updating needs no new approval. It can now send one more kind of message, and only after you have read it and confirmed: see "Apply to bots" below. What it keeps is in the plugin's own storage.

Thank you to **hrrym**, who fixed uploaded pictures on Windows and wrote the test (#26), and to **kamiyusense**, who found the cause (#11).

### New

- **Teams.** Bots that work together are shown together. Orca does not say which team a bot is in, so the panel proposes the teams from what it already reads: bots in the same group chat, bots that wrote to each other, bots with a workspace in the same project. It splits the bots only on strong evidence (a group chat, or two sets of bots that write among themselves); otherwise there is one team and nothing changes on screen. With more than one team the Overview groups the bot cards by team, the Office gives each team its own room, and the diagram becomes a tree with one frame per team instead of a single centre.
- **The team tree keeps the moving wires.** With more than one team, or a hierarchy, the diagram is a tree; its wires light up as in the single diagram: blue dashes run between two bots that wrote to each other in the last 15 minutes and towards a team whose lead is working, amber ones run from a team to you when a bot that reports to you is waiting. With reduced motion they stand still.
- **A Hierarchy view**, last of the tabs. Rename a team, move a bot to another team or to a new one: what you correct by hand is kept, and the proposal no longer changes it. Below, a builder for who reports to whom: levels from you down, a bot dragged onto a level or picked in its menu, levels reordered, added, renamed and removed. "Start from 3 levels" gives Owner › Lead › Worker with one lead per team. Three rules say who may write to whom: skipping a level, bots on the same level, and between teams (every bot, only the leads, nobody).
- **Outside the rules.** With a hierarchy defined, the panel flags a bot that has an open question for you while it should go through its lead, and a message between two bots that may not write to each other: with a red tag on its card in the diagram ("↗ You", or "↗" and who received the message; point at the card, reach it with Tab or click the tag to see the line from who wrote to who received, routed around the cards), listed in the Hierarchy view, counted on its tab, and one desktop notification for each new one.
- **简体中文.** The whole panel is now also in Simplified Chinese: views, labels, tooltips, buttons, statuses, empty and error messages, relative times, dates and counts. An **EN / 中文** switch sits in the top bar; the change is immediate, with no reload. It starts in Chinese when the first language of your system is Chinese, in English otherwise, and your choice is kept in the plugin's own storage, so it survives a restart and every open panel follows it. Only the interface is translated: what your bots and agents write (names, item titles, messages) is shown as it is. Fonts fall back to the system's Chinese ones (PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans SC). Still in English: the status bar entry, desktop notifications, the plugin's settings in Orca, the reasons the worker gives when something fails, and the hierarchy rules sent to the bots.
- **Apply to bots.** Defining the hierarchy sends nothing. "Apply to bots…" shows the message each bot would get (its team and level, who it reports to, who it must not write to directly, who reports to it); only after you confirm, the plugin sends them with one more command of its fixed list, `orca orchestration send --to bot:<id> --type status --subject "Regia · hierarchy rules"`, one message per bot, in its Home chat. A bot that already has the same rule is not sent it again. No file of any bot is read or changed.

### Fixed

- **Windows: a bot's uploaded picture shows.** It was skipped, and the bot got its drawn icon, because the check that the file really is in the bot's folder compared two spellings of the same path, one with `\` and one with `/`. The check is still there: a link that points outside the folder is refused as before. Thanks to hrrym (#26) and kamiyusense (#11).

### Limits

- The hierarchy is a message to the bots, not something Orca enforces. The panel flags what it can read: open questions, and the mail the CLI still lists.
- Two teams whose bots write to each other look like one until you split them by hand.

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
