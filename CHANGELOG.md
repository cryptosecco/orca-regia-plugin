# Changelog

## Unreleased

### Added

- **The panel in Russian.** "Русский" in the **language** section of the preferences; a system whose first language is Russian starts in it. Counts take the three Russian forms (1, 2, 5). What is sent to bots, the notifications, the status bar and the plugin's settings stay in English, as in Chinese.

### Fixed

- **In Chinese, a choice that may have arrived read "not sent, you can try again".** When the worker does not answer in time the choice may have reached the bot, and the panel must send you to the chat first. It told the two cases apart by an English sentence; now the answer carries a flag (issue 48). The line of another item of the same row says "not confirmed" too, in every language.
- **Words left in English in Chinese.** The results of "Apply to bots", "cache" and "sub" on a narrow card, the state of a pull request and of its checks on a bot's card, the seconds of a sandbox run's limits, an item that is "waiting", the tag "worker" in the Office list, and "session", "coordinator" and "worker" in place of an unknown name in Flows now follow the language of the panel.

## 0.13.3 — 2027-01-01

A click could answer the wrong question. This version stops the click when the buttons have just moved under your pointer; it does not stop every wrong click, and the limits below say which ones still get through. It asks for the same capabilities and settings as 0.13.2, so updating needs no new approval; it runs no new command, sends nothing new and remembers nothing new.

### Fixed

- **A click could send an answer you did not pick, or answer another bot's question.** The Queue redraws by itself. When something came in above the answers between your aim and your click, the buttons moved down, and the click went to whatever had arrived under the pointer: another option of the same question, or an option of another bot's question. The message left as your answer, and a sent message cannot be taken back. The checks on the item and on its text did not stop it, because the question that was hit was a real one.
  - It happened when a more urgent question came in on top, when the line "Not updating" came or went, when the line that says how an action went appeared and disappeared, and when the strip of bot pictures went to a second line. In the one queue, in the board and in the lanes, at any width. It is the limit written in 0.13.2.
  - The earlier versions with answers as buttons have it too. If an item went a way you do not remember picking, look at what its bot recorded in Orca.
- **Now a click that sends something counts only if that button was already there when you aimed.** When the page has just changed, the panel looks at what was in that point before. If it was another button, or none, or the question itself has changed, nothing leaves, and next to the button you read "page just changed: click again".
  - "Just" means in the last 0.6 seconds, or 1.5 if the mouse has not moved since. In three cases a click counts sooner, because you have seen the new page: the mouse was still and starts moving a quarter of a second or more after the change; you scroll by more than 24 pixels after it; or you made the change yourself, by opening a row for example, and then moved the mouse to a button that took no other button's place.
  - A button that was covered counts as not there: under the list that opens from a number at the top, under the top bar, under the cards at the bottom. If the list gets shorter or closes under your pointer, the answer it was covering is not sent.
  - When the panel changes width or zoom, none of these buttons counts for that same moment. A change of height alone does not do that.
- **The second click goes**, if it comes at least half a second after the refused one. Before that it is taken for the second half of a double click, and nothing leaves.
- **What counts is where you press.** Pressing on one button and releasing on another sends nothing, also when it is the page that moved in between. If the row is redrawn while you press, the click is lost even with the button still in its place: now it says so.
- The same holds for every button that sends something to a bot or to Orca: the answers, "Send" of the first answer and of a move on the board, "Apply to bots", "Ask the bots", and the links that open a chat or a terminal in Orca. And for the priority picked from the menu of a row, which is kept in Regia.

### Limits

A wrong click can still get through:

- If you click later than that without noticing that the page moved.
- If you had already aimed, and your mouse starts a quarter of a second or more after the change: it is taken as a new aim.
- If you scroll, or a trackpad is still coasting, by more than 24 pixels after the change: that too is taken as a new aim.
- After "click again", that button goes at the next click for four seconds, even if the page moves again in the meantime and brings it under a click meant for another one.
- If only the height of the panel changes while the page is scrolled to the bottom: the page can move up by itself, and the click is not stopped.
- If your system waits longer than half a second for the second half of a double click.

A click you meant can be refused: click again.

- If the page changes and you click a different button at once, with the mouse already on its way.
- Right after the panel changed width or zoom.
- If you close the list that opens from a number at the top and, within about half a second, pick an answer it was covering.
- If you open the priority menu of a row and pick a priority within about half a second, where the button of an answer was before.

It does not happen when you open a row and pick an answer right away, after you scroll, or when the button only moved a little under the pointer.

And:

- The keyboard is never held back: the focus follows its button, wherever it goes. Dragging a card on the board is not either: you see the card while you carry it.
- The buttons still move when something comes in above them. This version does not keep them still: it stops the click.
- The clicks were not tried in the real Orca panel: they were tried in the tests and in the demo page, with real clicks in Chromium and WebKit and invented data. The touch and the zoom were simulated. In the real panel this version was only loaded, 478 and 320 pixels wide and with real data: it showed no error.

## 0.13.2 — 2026-12-31

The filters stay where you left them, starting with "working" in the Office. It asks for the same capabilities and settings as 0.13.1, so updating needs no new approval; it runs no new command and sends nothing new.

### Fixed

- **A filter picked in the Office stays on.** With "working" picked, moving to another tab of the right sidebar and coming back showed "all" again: 0.13.1 brought back the view, not its filter. The filter is now kept in the plugin's own storage, like the view, and is there from the first drawing.
  - In the Office: the state (working, waiting on you, error, done, idle) and the provider.
  - In the Queue: the open tab ("Waiting on you", "In progress"…), the bot picked in the strip of pictures, and in the lanes the filter and the project. The two menus of the board and its Done column were already kept.
  - In Flows: the kind of message.
  - Going to the Office from its box in the Overview diagram, or from the lines that lead to it, keeps the filter too. Until now that click took it off. The box with the workers that do not fit ("+3") still takes it off, because it is there to show them all, and that is what comes back next.
- **A filter that hides everything says so.** "working" when nobody works used to read "No agents to show.", and the button of the filter was gone. The button now stays, at 0, and a line says which filter is on and how many agents it hides, with "show all" beside it. Flows does the same with its messages.
- **With one bot picked in the Queue, a line says how many more rows are waiting on you**, beside "show everyone"; the board says it next to "clear filters". The number on the Queue tab, the line at the bottom and the status bar count everything, as before. Its place is kept also when there is nothing to say, so this line does not push the answers down when it has something to say.
- **The answers no longer move when the number on the Queue tab goes from one digit to two.** In a very narrow panel (320 px) the bar of the views went to a second line by itself, and a click aimed at one answer could send the one beside it. The tabs of the one queue keep room for two digits too.
- **In the lanes, "to decide" looks pressed when it is on.** It filtered, but did not show it, and a screen reader did not say it.

### Limits

- **If the rows move between the moment you aim and the click, your choice can go to another option, or to another bot's question.** It happens when a bot asks something, or a question closes, just then: what is below moves up or down. This version removes one of the causes, the number on the Queue tab, and not the others; earlier versions have them all. A fix is on its way; until then, look at the row again before you press an answer.
- The rows you opened, the agent card in the Office, "show all" in Flows and the groups "Sent, waiting for the bot" and "Snoozed in Orca" start over when Orca loads the panel again: they are about what you were reading, and the rows change meanwhile.
- "N to decide", at the bottom of the panel, opens the Queue with the tab, the bot and the lane filters taken off, as before, and that is what comes back next. The two menus of the board stay as you left them.
- A remembered bot or project that is not there any more filters nothing. If it comes back, so does the filter.
- Two Regia panels open in Orca share what is remembered: neither moves the other, and the next one to open shows the last filter picked in either.
- In the one queue the strip of bot pictures still goes to a second line when more bots ask than fit in a narrow panel, and what is below it moves down, as before.
- That the filters come back was tried in the real Orca panel. The rest was tried in the tests and in the demo page, with invented data.

## 0.13.1 — 2026-12-31

The panel opens on the view you were looking at, and a bot at work no longer looks idle in the Overview. It asks for the same capabilities and settings as 0.13.0, so updating needs no new approval; it runs no new command and sends nothing new.

### Fixed

- **The panel opens on the last view you looked at.** Until now, coming back to Regia always opened the Overview. Orca unloads the panel when you move to another tab of the right sidebar, and loads it again when you come back; the view you had picked was kept in memory only, and went away with it. It is now kept in the plugin's own storage, like the way you look at the Queue, and is read before the first drawing: the Overview does not flash first.
  - It holds for every view. The Queue comes back as you left it (the one queue, the board or the lanes, as before) and so does the Office (the map or the list, new).
  - The first time, or when the view you left has no tab any more, the panel opens on the Overview.
  - It is written only when you pick another view, never when the panel redraws. A second panel open somewhere else stays where it is.
  - What the panel remembers is now read all at once, so with a slow storage it opens sooner than 0.13.0 did.
- **A bot at work no longer looks idle in the Overview** ([#45](https://github.com/cryptosecco/orca-regia-plugin/pull/45)). Orca lists every chat of a bot's home, also the finished ones, and the Overview looked only at the first of the list.
  - It now looks at the chat the Office already showed for that bot: one that waits on you first, then one at work, then one in error, then the others; the most recent among equals.
  - A bot with one chat that waits on you and another at work shows as working, on its card, in the diagram and in the Office. "answering for…" counts from the most recent chat at work.
  - A worker that runs in the bot's own home is not taken for the bot's chat: the bot reads "workers busy".

### Thanks

- Thanks to **justmcl** for [#45](https://github.com/cryptosecco/orca-regia-plugin/pull/45): the cause, the fix and its tests, written again in this version's source; justmcl is a co-author of its commit.

### Limits

- Filters, the open tab of the Queue ("Waiting on you", "In progress"…) and the rows you opened are not kept: they start over when Orca loads the panel again, as before.
- Two Regia panels open in Orca share what is remembered: the next one to open shows the last view picked in either.
- Coming back to the last view was tried in the real Orca panel. The other fix was not yet seen on a real bot with a finished chat listed before one at work: it was tried in the tests, with invented data.

## 0.13.0 — 2026-12-30

The panel opens in Orca's own colours, and its preferences are behind a gear, with slide switches. It asks for the same capabilities and settings as 0.12.6, so updating needs no new approval; it runs no new command and sends nothing new.

### Changed

- **Orca is the default colour template.** Until now it was Classic, the mint green one. Orca takes the colours of the app around the panel and follows its light or dark theme, live.
  - **To go back to Classic**: press the gear at the top right and turn on Classic under "colors". It is one click, it shows at once, and it is kept.
  - If you had already picked a template, Classic included, nothing changes for you. If you never picked one you had Classic, and you now see Orca.
  - The panel is drawn in Orca's colours from the first moment. With another template picked, the empty top bar shows in Orca's colours for an instant while your choice is read.
- **A gear at the top right opens the preferences**, in place of the "[ prefs ]" button.
- **The language of the panel is chosen there**, in the first section, in place of the "EN / 中文" switch of the top bar. Its title is always in both languages, "language · 语言". The language you had picked stays.
- **Every option in the preferences is a slide switch**, green when it is on and grey when it is off, in every colour template and with a customised Orca theme. The whole row can be clicked. In the language, the label and the colors one option is on at a time.
- **A choice that cannot be saved goes back, and the panel says so**, for the language and for platform and model too: until now the language stayed changed on screen, and platform and model said nothing.
- Under "colors" Orca comes first, and says it is the default; Classic says it is the look from before 0.13.
- The pictures of the README and of the store show the new default.

### Limits

- **Classic by habit looks like no choice.** The plugin only knows what was picked. If you liked Classic and never touched the colours, or clicked Classic while it was already selected, nothing was saved, and you see Orca after the update.
- 0.13.0 was loaded in the real Orca panel with a customised dark theme: the panel took its colours, with no errors. The light theme was tried only on the demo page, with invented data.

## 0.12.6 — 2026-12-29

GitLab merge requests count in the Overview. It asks for the same capabilities and settings as 0.12.5, so updating needs no new approval; it runs no new command and sends nothing new.

### Fixed

- **With GitLab the "Pull requests" node always said "none open"** ([#44](https://github.com/cryptosecco/orca-regia-plugin/issues/44)). The panel only read the GitHub pull request of a workspace. A workspace with a GitLab merge request now counts as one open pull request.
- **A merge request is written "MR !22"**, not "PR #22": on the line from the worker to the node, in the worker's tooltip and on the bot's card, in English and in Chinese.
- **A merge request is never counted as failing** and never drawn in red: Orca gives its number and nothing else, so its checks read "none".
- A workspace that has both a GitHub pull request and a GitLab merge request is counted as the pull request, which comes with a state and checks: once while it is open, not at all after it was merged or closed. The merge request is not read.

### Thanks

- **stefanone91**, for [#44](https://github.com/cryptosecco/orca-regia-plugin/issues/44), with the output of Orca's CLI that showed the cause.

### Limits

- **A merge request that was merged or closed keeps counting as open** until its workspace is removed: Orca's CLI does not say what state it is in. "checks: none" means Orca says nothing about them, not that there is no pipeline.
- 0.12.6 was loaded in the real Orca panel with no errors, but on a Mac with no GitLab workspace. The GitLab part was tried only with invented data and with the example sent in the report (Orca 1.4.324 on Windows), never against a real GitLab project.
- The cards of the board show the pull requests linked to an item as Orca writes them; that is unchanged. Links to other hosts (Bitbucket, Azure DevOps, Gitea) are not read.

## 0.12.5 — 2026-12-29

The status bar says the number that is on the Queue tab. It asks for the same capabilities and settings as 0.12.4, so updating needs no new approval; it runs no new command and sends nothing new.

### Fixed

- **The status bar never said more than "5 to decide"** ([#42](https://github.com/cryptosecco/orca-regia-plugin/pull/42)). It counted the "Decide now" shortlist, which stops at five, while the Queue tab could say 17. Now the status bar, the Queue tab and the line at the bottom of the panel say the same number.
  - With **the one queue** and **the board**: every row that waits on you, of all your bots, plus the agents stopped in a terminal. Items of one bot that share a row count once.
  - With **the lanes**: every item of the lanes that waits on you. The tab and the bottom line stopped at five there too.
  - The number follows the way you left the Queue, and changes when you switch.
  - **"N today"**, with the one queue and the board, is how many of those rows are P0, or due today or overdue; a priority you picked in the panel wins. With the lanes it is the "today" counter above them, as before. The line at the bottom now says it with the one queue too.
  - In the tooltip, the rows listed plus "+N more" always make the number.
  - "Decide now" still lists five, and notifications are unchanged.
- **A refresh could show, for a moment, a queue that did not match the rest of the panel**, if you changed a priority, sent a choice or asked for a move while it was ending. A refresh now comes out all together.

### Changed

- **One more read of the plugin's own storage.** To follow the view, the worker reads the key where the panel already keeps the way you look at the Queue. Nothing is written.

### Thanks

- **arkadiyg** (Arkadiy Goykhberg), for [#42](https://github.com/cryptosecco/orca-regia-plugin/pull/42): the cause, the fix and its tests. This version is his pull request, written again on top of 0.12.4; he is a co-author of its commit.

### Limits

- Tried in the real Orca panel: the number in the status bar, on the Queue tab and in the line at the bottom was the same (17, with the data of that day). Switching between the one queue and the lanes was tried with the automated tests only, not live.
- The status bar item and its tooltip stay in English.

## 0.12.4 — 2026-12-29

The Queue as a board, a guided start for a new install, and asking a bot to move an item. The title of an item is now shown as it is sent.

There were no 0.12.0, 0.12.1, 0.12.2 or 0.12.3 releases: what was prepared under those numbers is all in this version.

It asks for the same capabilities and settings as 0.11.3, so updating needs no new approval. What it does that 0.11.3 did not:

- it runs one new command of the Orca CLI, a read: `bot item list --status done,canceled --limit 20 --bot <id>`, for the items a bot closed lately;
- it lists the keys of its own storage when it starts, to tell a new install from an update;
- it writes one of its own settings, "Bot that holds the queue", and only when you click "Use <bot>" or "No coordinator" in the guided start;
- it can send one new kind of message, off by default: with **Ask the bot to move an item** turned on in **[ prefs ]**, confirming a move on the board runs `orca orchestration send --to bot:<id> --item <number> --type handoff`, once, to the bot that has the item;
- the messages it already sent for a choice change their text slightly (under "Changed").

### Added

- **The Queue as a board.** A third way to look at the Queue, next to "one queue" and "by project": the same items in columns, one per state the item has in Orca. The list is unchanged.
  - **Needs you** has the questions, with the options as buttons on the card. **In progress**, **Waiting** and **Planned** say what works on the item, what it waits for, and its pull requests. **Done** has the items closed in the last 7 days, 20 at most, and starts closed.
  - In each column the first five cards are open; the others are one line and open with a click.
  - Drag a card up or down inside its column to change its priority (Alt+↑ and Alt+↓ from the keyboard). That sets the priority in Regia, as the P mark does, and sends nothing.
  - Filters: the strip of bot pictures, a project menu and a computer menu.
  - In a panel narrower than 520 px one column shows at a time, picked from tabs.
- **A guided start.** A short "Set up Regia" list on the Overview of a new install, two to five steps: your bots, whether one bot coordinates the others, what a click on an answer does, your paired servers, the groups of Orca's sidebar. Nothing in it is required, every step says what it changes before you turn it on, and you can hide the list and reopen it from **[ prefs ]**.
  - Regia can suggest the bot that coordinates, with the numbers it used; you decide. "Use <bot>" and "No coordinator" write the one setting named above. Nothing is sent to any bot.
  - **Before the first choice you send from the Queue, the row explains what is about to happen**, once: the option goes to the bot as a message from you, and the item changes in Orca only when the bot records it. "Send" then sends as before; "Don't send" sends nothing.
  - One line under the heading of each view the first time you open it, and "No bots yet" on an Overview with no bots.
  - If you update from an earlier version you see one line, "New in 0.12", once. The list stays closed and is in **[ prefs ]**. If choices are not sent today and you turn sending on later, you see the explanation before the first send too.
  - What you closed, hid or answered is kept in the plugin's own storage on your computer. Nothing leaves it.
- **Ask the bot to move an item, from the board.** A switch in **[ prefs ]**, off by default. With it off the columns are read-only: a card dropped on another column goes back and says why. With it on, three moves can be asked of the bot that has the item: **start now** (Planned to In progress), **resume now** (Waiting to In progress) and **put back in Planned** (In progress to Planned). Never into or out of Needs you, never into Done, never into Waiting.
  - Drag the card to the other column, or click the button on the card. The card opens a confirmation with the whole message and who it goes to. "Send" sends exactly that text, and is off for a moment after the confirmation appears, so a double click sends nothing.
  - **Regia never changes the item.** One message goes to the bot. The card stays where it is, marked "asked … · not moved yet", and moves when the bot changes the item's state. While a request is open it cannot be asked twice; after ten minutes with no change the button comes back.
  - The item is read again from Orca a moment before sending: if its state, its title or its bot changed since the preview, nothing is sent.
  - The message is a handoff, not a status: in Orca a status wakes nobody. The choices of the Queue, "Apply to bots" and "Ask the bots to set it" are still status messages.
- What did not go is in the plugin's log. When a confirmed move, or a choice clicked in the Queue, is refused by Orca or gets no answer, the plugin writes one line to its log (`orca plugin logs <plugin>`): the bot, the item, the move or the option, Orca's error and the command that was run. The message body is never in it.

### Changed

- **The title you read is the title the bot receives.** Wherever a click can send something (the rows of the Queue, "Decide now", the cards of the board, the confirmations), the title is now the item's whole title as the bot wrote it, on one line, up to 200 characters, with file paths complete. The other tabs, the status bar and the Overview keep the short title.
  - A choice or a move is sent only if the item's title in Orca is still, character for character, the one that was on screen when you clicked. If it changed, nothing is sent and the row says so.
  - If an item has no title, or its title is longer than 200 characters, its buttons are off and a line says to answer in the bot's chat.
- **Characters that are not drawn are removed** from titles, questions, options and notes, on screen and in the message alike. Emoji stay as they were written.
- **In "Decide now" the question is shown whole**, on as many lines as it needs.
- **The note of the option you clicked is in the message**, on a line of its own after the choice. An option with no note adds no line.
- **The message says which of its texts are quoted from the item**: one more line after the first in a choice; in the messages of the board the title follows on its own line.
- One more read on each round: the closed items of one bot, in turn. The first round after the panel opens, and **[ refresh ]**, read them for every bot.

### Fixed

- **The Overview counted merged and closed pull requests as open** ([#43](https://github.com/cryptosecco/orca-regia-plugin/issues/43)). The "Pull requests" node now counts only the ones still open, and only those can count as failing. On a bot's card and on the cards of the board, the checks of a merged or closed pull request are no longer red; its state stays written next to it. When Orca gives no state (an older CLI) the pull request counts as open, as before.

### Thanks

- **arkadiyg**, for the report about how an item's title is shown.
- **woollover**, for [#43](https://github.com/cryptosecco/orca-regia-plugin/issues/43), with the cause and the line.

### Limits

What was tried, and what was not:

- **This package itself, installed in Orca, was not tried.** It was run through its tests, with made-up bots and items against a stand-in for Orca and its CLI, and on the demo page at 320, 545 and 1100 px, light and dark, in English and Chinese.
- **The guided start was never run inside Orca.** Telling a new install from an update, writing the setting and reading the state were tried only against the stand-in, never against a real Orca.
- **The board was looked at once with real data**, in a development build of its first version, on a page outside Orca's panel; nothing was clicked or dragged there. Dragging was tried on the demo page with a mouse, and with simulated touch only, not on a touch screen.
- **Asking a bot was tried once for real**, in a development build, before the last changes: a "start now" to a bot on the same computer was sent and arrived, and one to a bot on a paired server was refused by Orca. Since then no message was sent to a real bot: the texts of this version's messages and the line in the log were tried against the stand-in CLI only. Whether a bot of yours acts on the handoff, and how fast, is to be seen.
- Not tried: a real screen reader, and Windows.

How it works:

- **An item of a bot on a paired server cannot be asked for from the board.** Orca refuses mail to another computer from a plugin. The button is off and the card says to ask in the bot's chat.
- **Regia cannot tell whether the bot read the message**: it only sees the item's state.
- **Outside Orca** (a page that shows the panel without the plugin's worker) nothing can be asked: the board is read-only.
- **Inside a band of the board there is no order by hand**: the order is the queue's.
- **The project filter needs the title format**: a project is read from a title only when it starts with the priority dot. Other items are under "no project".
- **Rows are taller where titles are long**, and a title longer than 200 characters turns the buttons of its item off.
- **A panel page left open from before the update sends nothing** and asks you to reload the panel.
- **Bots that parse the choice message by position** find one more line near the top, and one more after the choice when the option has a note.

## 0.11.3 — 2026-12-28

It asks for the same capabilities and settings as 0.11.1, so updating needs no new approval. It runs no new command of the Orca CLI and sends nothing new. It reads one more folder, and only in the case under "Added".

There was no 0.11.2 release: what was prepared under that number, the pictures of bots on a paired server, is part of this version.

Thank you to **arkadiyg**, who reported both problems (#40, #41).

### Fixed

- **Different questions are no longer answered together.** In the Queue, items of one bot that ask the same question share one row, and one click answers them all. Questions used to count as the same once punctuation, symbols, spaces and capitals were removed, and the notes under the options were not compared. So "Deploy 1.11 to production?" and "Deploy 11.1 to production?", "score < 100" and "score > 100", "+5" and "-5" ended up in one row (#40).
  - Now two items share a row only if their questions, the options, the notes under the options, the recommended option and "pick more than one" are the same, character for character and in the same order. Two things are ignored: spaces at the start and at the end, and the two ways Unicode can write the same accented letter. When in doubt they stay two rows.
  - **The row lists every item before you click.** Above the options it now says "One answer goes to these N items:" with the number and title of each one. Before, the other items' numbers showed only after the click.
  - **One row, one answer.** On a question with a single answer, once an option is on its way for one item of the row, the other options are off for the whole row. If an item of the row did not get it, you can try again with that same option only.
- **A damaged or very large file can no longer slow or stop the plugin** (#41). Each bot's `bot.json` is read on every round, and the optional state file too; both used to be read whole, whatever they were. Now a `bot.json` is read up to 64 KB and the state file up to 4 MB, and only if it is a regular file (a link to a regular file still works). Anything else is skipped and the round goes on:
  - for a `bot.json`, the plugin's log (`orca plugin logs`) gets one line that starts with `bots:`, with the folder's name and the reason, once for each folder and reason. That bot is still listed, without what the plugin takes from that file: its own picture and its home folder;
  - for the state file, the panel shows the reason where it says the file is not updating.
- A choice you sent no longer stays in the plugin's storage for good. The plugin remembers a sent choice, so that it is never sent twice, until the item stops waiting on you or asks something else. With the item ids that Orca really gives, it was never removed afterwards. Nothing looked different in the panel.

### Changed

- **Questions and options are shown whole.** The question, each option and the note under it used to be cut for display (at 200, 150 and 200 characters, with "…"), and file paths inside them were shortened to the file name. Now they are shown in full, on as many lines as they need, with the paths complete. Titles and the other views are as before.
  - **What you read is what is sent.** The text on a button and the text in the message to the bot are the same, cleaned the same way: one line, without control characters, invisible characters, or characters that change the direction of the text.
  - **A choice is sent only if the question in Orca is still exactly the one you saw.** The plugin reads the item again before sending and compares every question, option and note in full, the recommended option and "pick more than one". If anything changed, nothing is sent and the panel says so. A panel page left open from before the update cannot say what it had on screen: it sends nothing and asks you to reload the panel.
  - **After a click the panel says what happens next.** Under the options: "Sent to <bot> … Regia does not answer the item: in Orca it changes when <bot> records your choice", with the name of the bot the choice went to. Under "Sent, waiting for the bot": "In Orca these items still say Needs you until the bot records your choice."
  - **When Orca has more than the panel shows, you answer in the chat.** If an item has more than five questions, a question has more than eight options, or a text is longer than the panel's limit (2,000 characters for a question, 500 for an option, 1,000 for a note), the buttons of that item are off and a line says to answer in the bot's chat. The same happens, with the texts shortened, to the questions that come after 150,000 characters of question text in one reading of the queue; real questions use a few hundred. Nothing is cut silently.

### Added

- **The uploaded picture of a bot on a paired server, from a folder on this computer.** Such a picture is a file in the bot's folder on the server, and neither Orca's CLI nor its plugin API hands it over, so the bot showed its initials unless a bot on this computer had the very same upload. Now you can put the file here yourself: copy the bot's `avatar.png` from the server to `~/.orca-regia/photos/<upload id>.png`, and the bot shows it in every view.
  - The plugin only reads that folder: it never creates it and never writes there. A file counts if it is a regular file (links refused), up to 1 MB, and really a PNG. Anything else is ignored without an error, and the bot keeps its initials.
  - **A missing picture is said, once.** The plugin's log (`orca plugin logs`) gets a line that starts with `photos:`, with the bot's name, its server, the upload id and the file name to use. The data the panel receives lists the same bots.
  - **A picture changed in Orca never stays behind as the old one.** Orca gives every upload a new id, so the old file no longer matches: the bot goes back to its initials, and the log names the new id.
  - The folder is opened only when a bot on a paired server has an uploaded picture that no bot on this computer has. It is watched while such a bot is on screen, so a file you add shows up without waiting for the next round.

### Limits

- **Fewer rows are grouped than before.** That is on purpose: one more row costs a click, a wrong answer costs more.
- **"also: item N"** still links rows that look alike (same title, same pull request, or a similar first question). It only takes you to the other row and sends nothing.
- **In the list above the options, a title longer than 140 characters is cut**, as in the row itself; the item's number always tells two items apart.
- **Bots are not grouped by computer.** The panel's code can now group bots by machine as well, with one zone per computer; that is switched off in this package.
- **Orca still does not hand the picture over**, so nothing brings the file to this computer by itself.
- **What was tried live, and what was not.** On one Mac, with a build of our own installed in Orca, three answers were sent from the Queue to items of one bot, with the whole text on the button: "Sent" appeared and the bot received them. Two things went in after that and are covered by the tests only: the sent choices that are now forgotten, and the text after a click. Everything else was tried with invented data only: tests with made-up bots, questions and files, and the panel drawn at 1100 and 320 px, in English and Chinese. For the pictures of a server's bots that means the reading, the log lines and the change of id. **Not tried live:** a row that joins several items, a question over the panel's limits, a panel page left open from before the update, this package itself installed in Orca, Windows, Linux, and a screen reader.

## 0.11.1 — 2026-12-28

It asks for the same capabilities and settings as 0.11.0, so updating needs no new approval. It runs no new kind of command of the Orca CLI and sends nothing new.

Thank you to **arkadiyg**, who wrote both changes (#37, #38).

### Fixed

- **A click on an agent in a git worktree of a paired server opens a folder close to it.** It used to end with "no workspace has this id" and open nothing. Orca does not open a git worktree of a paired server yet, and the plugin was meant to open the bot's home on that server instead, or the worktree's parent folder there. But it waited for an error code that Orca never gives to plugins, so that never ran. It now recognises the answer Orca really gives; any other error of Orca is still shown as it is.
  - **One more folder to fall back on.** When the server has neither the bot's home nor a parent folder, the click opens the folder of this computer that the worktree was started from, and the note says "on this computer". Only when the server's row names this very installation of Orca and that folder is still listed on this computer. With none of these nothing opens, and the panel says why.
  - To know this computer's folders, such a click runs `orca worktree ps` here if this computer has not answered that command yet, in a round or at an earlier click: the same command the rounds run. It runs again at every such click until this computer has answered.
  - A row of `worktree ps` whose kind contradicts its id is left out.

### Changed

- **The server's name is written next to each of its bots.** A bot on a paired server had a small server mark, with the server's name on hover. The name, as Orca calls it, is now written next to the bot's own: in the Overview (the diagram, the team tree, the cards and the list under the numbers at the top), the Hierarchy, the Office (map, list and card) and the Queue (the one queue, its strip of bot pictures, and the lanes). This holds while the server is off in the **Paired servers** menu too.
  - A long name is cut with an ellipsis before the bot's own name is, and is whole on hover.
  - Unchanged: bots on this computer; any other agent on a server, which keeps the mark with the name on hover; a bot on the Office couch, which has the mark only, like its own name.
  - Not in the Context view, nor in the short queue list of the Overview.
  - For a screen reader nothing is said twice: the written name is hidden from it, and the mark or the tile's label says the server, as before.

### Limits

- **The worktree itself still does not open.** That needs Orca: stablyai/orca#51917, with an open pull request, stablyai/orca#51918.
- **The new fallback trusts the paired server** to say which folder a worktree was started from. It can only open a folder that this computer already lists.
- **What was tried live, and what was not.** On one Mac (Orca 1.4.324) with one real paired server, the Overview was drawn 1100 and 320 px wide by a build of our own installed in Orca, which has the same panel code as this package: the server's name is under each of that server's bots, also inside the frames of Orca's groups, and the panel reported no error. **This package itself, installed in Orca, was not tried.** The other views were looked at with invented data only, 320 px wide, in English and in Chinese. **The click on a git worktree of a paired server was tried live once**, on that Mac and that server, with that build of our own: a click on an agent in a git worktree of the server opened a folder, and the note appeared. Which of the three fallbacks ran is not known, so they were not each tried live: the tests cover them, answering as Orca 1.4.324 does, and that answer was read in the code of the installed app. Not tried: Windows, Linux, and a real screen reader.

## 0.11.0 — 2026-12-27

It asks for the same capabilities and settings as 0.10.1, so updating needs no new approval. It runs no new command of the Orca CLI and sends nothing new. One thing it can read is new, and it is **off until you turn it on**: see below.

### Added

- **The same groups as the Orca sidebar.** Orca now has groups of bots, pins and a manual order in its sidebar. With **Follow Orca's groups** on, in the **[ prefs ]** box, the teams of the panel are those groups: same name, colour, bots and order, pinned ones first. An emoji or letters icon is shown too. They are read, never changed: to create or rename a group, move a bot or pin something, use the Orca sidebar, and the panel follows within a few seconds.
  - **One order everywhere.** The Overview (one frame per group, bots in no group outside the frames), the Office, the strip of bot pictures and the "by bot" lanes of the Queue, and the Context view at equal fullness, follow the sidebar. The single queue keeps its order of urgency.
  - **Levels inside each group.** With a hierarchy, every group has a lead: the bot you pick in the Hierarchy view, or the first bot of the group in Orca's order. The other bots of the group report to it. The pick is saved per group, in the plugin's storage, and forgotten when that bot leaves the group. A hierarchy you saved before is kept: its levels, their names and the rules stay, and each bot is placed inside its group. Nothing is sent to any bot because of this; "Apply to bots" still needs your click, and shows which bots do not have the current rule.
  - **A bot in no group has no lead.** It answers you directly, and a question from it is never flagged as outside the rules.
  - **A hierarchy with a single level of bots stays as it was.** If every bot reported to you, the groups are shown without leads and workers, with no new notification and no new rule; leads appear when you add a level.
  - **Mail from before the groups last changed is not judged** with the groups of now: it never shows in "Outside the rules".
  - **Never an invented group.** If Orca has no groups, or the switch is off, the teams are the ones the panel proposes, as before. If the groups were read and then cannot be, the last ones read stay, marked "not updated" after two minutes.

- **A rule for direct questions: "a bot may ask you directly".** In the Hierarchy view, next to the other rules. On: a bot that reports to another bot may still put a question to you; it gets no red tag in the diagram, is not listed in "Outside the rules" and raises no notification, and its "Apply to bots" message says that questions for you may go direct while results and blockers go through its lead. Messages between bots that may not write to each other are flagged as before. A new hierarchy starts with it on; a hierarchy you saved before keeps it off until you tick it, so nothing changes by itself.

### What it reads, when the switch is on

Two entries of the Orca app's local storage on this computer (`Local Storage/leveldb` in Orca's data folder): `orca.botSidebarFolders.v1` and `orca.botSidebarPins.v1`. The files are read as bytes, like the list of bots on paired servers since 0.9.2: the storage is never opened the way Orca opens it, never locked, never copied, never written. Nothing else in it is decoded or kept, and only entries written by the Orca window itself count. With the switch off, those files are not opened for this, and the last groups read are removed from the plugin's storage.

### Limits

- **Lucide icons of a group are not drawn.** The panel ships no icon set: such a group shows its colour and its name.
- **When the sidebar is not sorted by hand** (by activity, recent, or name), the panel still shows the saved manual order: Orca reorders the bots by itself there, and that is not reproduced.
- **A bot Orca has not placed yet** (in no group and never moved) goes after the leading groups, in the order `bot list` gives, which may differ from where the sidebar shows it until you move it once.
- **A pinned bot that is in a group** comes first in the picture strip and in the lanes, and stays inside its group's frame in the Overview.
- **One layout per computer.** Orca keeps these two entries once for the app, not per profile or per window: with several Orca profiles on one computer, they share the groups, in Orca and here.
- **It is Orca's internal format.** If a later Orca keeps the groups differently, the last ones read stay, marked "not updated", and the switch can be turned off. When `orca bot list --json` gives the groups, the panel will use that instead.
- **A few seconds late.** Chromium writes its local storage to disk some seconds after a change, and the panel reads it on its next round.
- **What was tried live, and what was not.** On one Mac (Orca 1.4.324), on the author's own setup, where the groups are always read: a bot dragged into a group in the Orca sidebar, and out again, was followed by the panel within a couple of seconds, and the lead of the group stayed the same. **Pins were tried only with invented data**, not live. Not tried either: Windows and Linux (where the folder is looked for under `%APPDATA%` and `~/.config`), two Orca profiles on one computer, and the "Follow Orca's groups" switch inside Orca, which is covered by tests only.

## 0.10.1 — 2026-12-27

It asks for the same capabilities and settings as 0.10.0, so updating needs no new approval. It runs no new command of the Orca CLI.

### Fixed

- **A choice you sent no longer looks as if nothing happened.** In 0.10.0 the answer reached the bot in a couple of seconds, but the row stayed in "Waiting on you", unchanged at a glance, until the bot updated the item. Now:
  - the button you press says "Sending…" at once;
  - as soon as the choice is sent, and every question of the item has one, the row leaves "Waiting on you" and goes to a group at the bottom of the same tab, "Sent, waiting for the bot · N", closed at first. Open, each row says what was sent, to which bot and when, with "open chat ›". An item with two questions and one choice sent stays where it is, with that question marked as sent and the other still active. A row that holds several items leaves when each item got its choice;
  - the counts (the tab, the strip of bot pictures, the number next to "Queue", the line at the bottom of the panel, the status bar item) no longer count sent rows, and no notification repeats;
  - the keyboard focus moves to the next row, and what was sent, and to whom, is announced for screen readers;
  - when the bot updates the item, the row follows the item: closed or in progress, it leaves the group; a new question brings it back to "Waiting on you";
  - if after 10 minutes the bot has not touched the item, the row comes back to "Waiting on you" saying "sent 12 min ago, <bot> has not picked it up", with its buttons still off: nothing is sent a second time, by itself or by mistake. The time counts from when the choice was sent, also across a restart;
  - a choice that could not be sent leaves the row where it is, with the reason and the buttons active again, as before.

  The same holds for the lanes ("by project", "by bot") and for "Decide now": a sent item gives its place to the next one, and its lane row says "sent to <bot> at 15:30". With "Send choices to: nobody" nothing changes, because nothing is sent. Regia still writes nothing on the item: the word is "sent", because only the bot can record the answer in Orca.

### Limits

- **Answers to bots: tried once for real, not yet with other people's bots.** With 0.10.0 on macOS, a choice sent to the bot that holds the queue reached it and woke it up. A choice sent to another bot, to a bot on a paired server or into a group chat, and "Ask the bots to set it", have only been tested against a stand-in for the Orca CLI. Everything is sent only when you click, and the page says what was sent and to whom; if a bot does not react, the message is still in its chat, and after 10 minutes the row comes back and says so.
- **Windows.** Not tried there.

## 0.10.0 — 2026-12-27

It asks for the same capabilities and settings as 0.9.8, so updating needs no new approval. Nothing new is sent without a click.

The Queue view looks different after this update. To get the view of before, press "by project" (or "by bot") at the top right of the Queue: the choice is remembered.

### Added

- **One queue for every bot.** The Queue view now opens as one list: the open items of all your bots, and the agents stopped in a terminal with no item, in one order, most urgent first. Four tabs (Waiting on you, In progress, Waiting, Planned), a strip of bot pictures that filters the list and shows each bot's count for the open tab, and four bands: Today and tomorrow, Within 3 days, This week, When you can. Each row has its place in line, the bot's picture, the title, why it is there, its priority and when it last moved. The first two rows are open, with their questions. The lanes of before are one click away ("by project", or "by bot"), and the choice is remembered. With a bot set in "Bot that holds the queue", the lanes are still that bot's; the one queue is always everybody's.

- **A priority the bot proposes and you can change.** The priority shown is the one in the item title (`🔴 Project · what to do · ⏰ 24/12 17:00`), as before. An item with none shows a grey dash, never a guessed one. The P mark is a button: pick P0 to P3, or go back to the bot's. Your pick stays in the plugin's storage until the item closes; it does not rewrite the title and sends nothing to the bot. It wins over everything else: an item you set to P3 goes to the bottom even if it is due tomorrow, and the row says so.

- **Reasons that are only worked out, never written by hand.** A row moves up for a deadline written with the alarm clock in the title (dates elsewhere in the text do not count), for orchestration workers linked to the item that are stopped on a question, and it says how long it has waited once that is a day or more. "Tomorrow" is the next calendar day, also on the night the clocks change. Inside a band the order is: nearest deadline, more stopped workers, rows with a priority before rows without one, the most recent question first.

- **"Ask the bots to set it".** When items have no priority in their title, the Queue says how many and offers to ask their bots. The click shows the message and who would get it; it is sent only when you confirm, once per bot, as a status message in the bot's Home chat. What is sent is the previewed text, letter for letter. A bot that already got the same text is not sent it twice, and a bot on a server that is off or not answering is skipped, and the page says so. It runs one new command of the Orca CLI, `orchestration send` with a fixed subject, and only from that click.

- **A worker stopped on a question is never lost.** When an orchestration worker linked to an item is stopped on a question and that item is already waiting on you, the item's row says "1 agent stopped". When the item is in progress, waiting, planned or snoozed, the worker gets a row of its own in Waiting on you, under Within 3 days, with its name and a link to its item.

- **Orca's snoozes and waits.** An item snoozed in Orca is out of the queue, of the counts, of the status bar item and of the notifications until its snooze ends; the queue says how many are snoozed. What a waiting item is waiting for, as its bot wrote it, shows under it in Waiting.

- **The same thing asked more than once.** Items of one bot that ask the same question with the same answers are one row ("same question on 3 items"): one click sends your choice to each, and each says how it went; a priority you pick on that row applies to all of its items. Items that share a pull request, a title or a question across bots stay separate rows that point at each other. Regia only points: nothing is merged or closed in Orca.

### Changed

- **A choice you sent stays sent.** A choice already sent was forgotten when its bot was missing from one read of the bot list, and could then be sent a second time. It is now forgotten only when the question is read as closed or changed.

- **Two bots with the same name on one computer.** A choice on an item of the second one was never sent ("this question has changed"). The bot is now found by its id.

- **Where a choice goes is said before the click.** Under the options of an open row: to which bot, and whether in the item's chat or in the bot's Home chat (an item whose chat is a group of bots), or that nothing is sent and the click copies your answer and opens the chat. "Send choices to" stays as it was, with "nobody" as the default.

- **The number next to "Queue"** counts the rows waiting on you in the one queue; with the lanes it counts "Decide now", as before. The status bar item is unchanged.

### Not yet tried with real bots

- **Sending a choice to the bot that asked, and "Ask the bots to set it".** Both were tested against a stand-in for the Orca CLI, not yet with real bots. What is not known is whether a status message always wakes the bot it is sent to. Both happen only when you click, and the page says what was sent and to whom; if a bot does not react, the message is still in its chat.
- **Windows.** Not tried there.

## 0.9.8 — 2026-12-27

It asks for the same capabilities and settings as 0.9.7, so updating needs no new approval. It runs no new command of the Orca CLI.

Thank you to **arkadiyg**, who found that the panel's two-minute wait never applied and that commands for this computer could end up on a server (#35), and to **wangweijun-ai**, who timed Orca's window jumping to the front on Windows once a minute, to the millisecond, and switched Regia off and on to show the link (#34).

### Fixed

- **The panel really waits two minutes for the picture.** 0.9.7 said it did, but the wait was passed to Orca in the wrong place (as the request's data, not as its options), so Orca's 30 seconds still applied: where the first read takes longer than that, the panel could still say the worker was not answering. "refresh" still answers after 25 seconds at most with the picture it has. Thanks to arkadiyg (#35).

- **Commands for this computer stay on this computer.** When Orca itself was started with `ORCA_ENVIRONMENT`, `ORCA_PAIRING_CODE` or `ORCA_REMOTE_PAIRING` set, its CLI sends every command that names no server to that server, and the plugin passed those variables on: the rounds could read the server and show it as this computer. The three variables are now left out of the environment the CLI is launched with. A command for a paired server says so itself, with `--environment`, as before. Thanks to arkadiyg (#35).

### Changed

- **Windows: the command `orca` by name alone is not run when it would be the app itself.** When no CLI answers, the last thing tried was the bare name `orca`. Windows looks for a bare name in the current folder before PATH, and the worker runs in Orca's own folder, where `orca` is `Orca.exe`: the app, not the CLI. That launch never answered a command (#2). It is now left out when the folder the worker runs in is the folder of the executable that runs it. The CLI is still looked for by its full path, and the "Orca CLI" setting still comes first. Nothing changes on macOS or Linux, or on Windows when the worker runs anywhere else.

- **A slow CLI gets room.** The Orca CLI also serves your agents and you, and Regia read it on a fixed beat: 4 seconds after the previous read with the panel open, a minute with no panel open, however long a read took. Where a round of reads takes 20 seconds, that kept the CLI busy most of the time. The pause now follows the round before it: with the panel open it is at least as long as that round (the CLI is busy with Regia half of the time at most), and with no panel open nine times as long (about a tenth), five minutes at most. With a quick CLI nothing changes. Where the CLI is slow, the status bar item and the notifications can lag by up to five minutes with no panel open; opening the panel still reads at once. An Orca event inside the pause still adds no read. "Not updating" waits for the longer pause too: 30 seconds plus three times the last round, five minutes at most.

### Not fixed: Orca's window jumping to the front on Windows (#34)

Not confirmed as fixed, because we have no Windows machine and the cause is not proven. What was checked:

- **Regia's own calls are ruled out by a test**, shipped in the package: at rest and with a panel open, with no click, the worker only calls `workspace.list`, `settings.get`, its own `storage`, `statusBar.update` and `notifications.show`, and only runs the read commands of its fixed list. Nothing that opens or focuses a window, a chat or a terminal. A once-a-minute round with nothing new calls `settings.get` once per setting and `workspace.list` once, and reads the CLI.
- **In Orca's code** (1.4.324, read on macOS), the sequence in the report (window raised, always-on-top for 250 ms, focus) is reached only when a second Orca process is started for the same profile. No plugin call leads to it.
- So the likely link is a command launch that starts `Orca.exe` itself instead of the CLI. The change above removes the one such launch in Regia's code. Whether that is what happens on the reporter's machine is not known: it needs a test there.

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
