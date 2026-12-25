# Review A: core, compat and backend

Read on the base of batch 1 (`ede4f06`), against `upstream/` 0.6.3 and Lumiverse 1.3.0. What tasks 1 to 3 add (`keepStarts`,
`withStarts`, `askers`, `dock.people`) is left out. "Run" means a small script over `tests/engine/harness.ts`, the make-believe
Lumiverse; where a finding depends on the host, the place in its real source is given. No browser or lab was used.

Counts: 7 bugs, 3 complexity, 3 closer to the original. Nothing found loses or changes a saved story or message, apart from the one
edit in A-7.

## Findings, by how much they matter to a player

### A-1 · bug · medium · A requested update does not show up in the open workspace
- Port: `src/core/view-core.ts:50` builds the core without `onUpdate`; so does `src/backend/chat-session.ts:64`. `src/core/core.ts:42` and `:221` only pass it on.
- Original: `index.js:509` (`onUpdate: notifyFrame`), used at `story-runtime-requests.js:216`.
- What happens: `receiptFor` works out the digests on its first look, answers "no" for now, and calls `onUpdate` when it can say yes. In the
  original the workspace draws again. In the port nobody listens, so the report is missing until something else redraws the page: a click,
  the next message, or a change of the preset status. Sequence: Body State on with its tracking off, ask for an update, the reply comes, look at the page.
  The same after opening the workspace on a chat that has such reports.
- Evidence: run. A new view reads 0 reports, 200 ms later 1, and heard of no change in between. That the frame has no other trigger is read
  from `src/workspace/boot.ts:84-92`, where the receipt's own message redraws exactly once, which is the look that answers "no".
  Not seen in a browser. `tests/engine/sessions.test.ts:277` works around it by looking twice.
- Direction: `createViewCore` passes `onUpdate` and tells its listeners; the frame answers with `storyUpdated()`.

### A-2 · bug · medium · Two pages that connect at once: the second gets no receipts
- Port: `src/backend/user-session.ts:98-104` (`loadFor`). The original reads localStorage at once, so it has no such case.
- What happens: `known` says the workspace is loaded as soon as its own file is asked for. The second caller waits only for that file, not for the
  folder of receipts, makes the chat session and sends a snapshot without them. They arrive in memory later, and nobody is told. The
  requested updates of that chat are then missing on that page until it asks for a new snapshot. Sequence: extension or server restarts with the chat open on a
  phone and a computer, and both reconnect.
- Evidence: run. 15 receipts on disk, two pages after a restart: one has 15, the other 0. With a single receipt both had it.
- Direction: keep one promise per scope for workspace and receipts together, and let every caller wait for it.

### A-3 · closer to the original, not in CHANGES.md · medium · Macros in custom blocks reach the model unfilled
- Port: `src/compat/context.ts:87`, used at `:108`, fills only `{{user}}` and `{{char}}`.
- Original: SillyTavern runs all its macros over the joined instructions (`getExtensionPrompt` ends in `substituteParams`; from my knowledge of SillyTavern, its source is not here).
- What happens: a custom block with `{{random::red::blue}}` or `{{time}}` in it sends those words literally.
- Evidence: run. The prompt holds `Pick {{random::red::blue}} for Ari at {{time}}`.
- Direction: `spindle.macros.resolve(text, { chatId, characterId, userId })` exists and needs no permission the port lacks
  (`worker-host.ts:5748`). Call it only when a `{{` is left. Two things to decide: `commit` (SillyTavern does commit variables), and what to
  do in a persona chosen for one generation, since the host takes the selected one. If not wanted, CHANGES.md needs a row.

### A-4 · bug · low to medium · Another page's settings reach an unplayed chat in the backend, not on its own page
- Port: `src/backend/user-session.ts:373` calls `changedOwner()` for every loaded chat on any save, which forgets the text of unsaved chats.
  The page only calls `refresh()` (`src/core/view-core.ts:142`) and keeps its text.
- Original: `index.js:157` says the text is kept until the chat or the open workspace changes, "so another tab saving its own chat never makes this one look changed".
- Sequence: page A has a new chat open that was never saved; on page B a setting is changed in another chat. A goes on showing the old setting,
  while the next reply in A's chat is written and saved with the new one.
- Evidence: run. `seeds.enabled`: page true, backend false.
- Direction: in `storeSet`, `changedOwner()` only for the chat the key belongs to and `refresh()` for the others; forget the text when a page opens the chat (`read()`).

### A-5 · bug · low to medium · A preset bound to the chat, character or persona goes unnoticed until the next reply
- Port: `src/frontend/client.ts:19` and `:164` (reviewer B's file; the effect is the backend's `presetActive`). Lumiverse announces a binding only as `PRESET_PROFILE_CHANGED`
  (`preset-profiles.service.ts:48`), which it does not pass to an extension's backend (`worker-host.ts:3069`), but the page's `ctx.events.on` takes any event of the socket (`frontend/src/lib/spindle/loader.ts:1566`).
- What happens: bind another preset to the open chat, or remove a binding: the page goes on showing trackers as on, or off. The prompt itself is right, because the generation names its preset.
- Original: `OAI_PRESET_CHANGED_AFTER` refreshes everything at once (`index.js:852`, `:854`).
- Evidence: run for "nothing asks again"; that the page can hear the event is read from code.
- Direction: `on('PRESET_PROFILE_CHANGED', moved)`.

### A-6 · bug · low · "Start over" in a branch with an unreadable workspace forgets the parent
- Port: `src/backend/user-session.ts:290` and `:310` send a page only its own chat's texts, so `freshState(scope, false)` in the frame (`src/workspace/bridge.ts:134`) finds no parent and falls back to your last settings.
- Original: `index.js:170-204`, asked by `ui/main.js:644` (`bridge.fresh()` without `alone`). The ordinary Reset asks with `alone` and is not affected.
- Evidence: run. The page's fresh text has none of the parent's `writing.ignore` and another chat's settings; the backend's has both right.
- Direction: put the parent's text into the snapshot of a branch, or let the backend answer. Also: `loadFor` reads the parent only while the
  branch has no text, and a damaged one counts as text, so after a restart the parent has to be loaded for this case too. The other swipes, which
  `branchValues` looks at, are not on the page either.

### A-7 · bug · low · A setting saved in the moment the first reply ends is refused
- Port: `src/core/core.ts:205` (`keepPlayed`) writes the chat's first save in the backend, `src/backend/user-session.ts:369` then finds the page's save based on revision 0.
- Original: both happen in one page, and the first save holds the very text the workspace already showed, so the edit is saved.
- Sequence: a chat never saved, workspace open; press Save within one trip to the server of the first reply's end. The page is told that a newer workspace exists and has to be reopened.
- Evidence: run. Answer `rw:store-conflict`, setting lost on both sides. Earlier in the reply, and later, it is kept.
- Direction: a save based on "nothing stored" is current when what stands there is the text `keepPlayed` wrote.

### A-8 · bug · low · The end of an old reply can make a new message count as already seen
- Port: `src/backend/chat-session.ts:227` clears `justSent` when `settle()` gets its turn in the queue, not when the end is announced.
- Sequence: stop a reply and send the next message while the chat's queue is still busy (a long chat being read). The next instruction is written with that message in view, which SillyTavern's order avoids.
- Evidence: run, with the queue held up on purpose. A person would have to be quick.
- Direction: clear it in `UserSession.finished()`, before `chat.run`.

### A-9 · closer to the original, listed · low · The prompt preview shows the trackers' instructions
- Port: `src/backend/chat-session.ts:61-74`, `:174-192`. Original: every tracker ignores a dry run (`native-story-slot.js`, `start`: `if (dryRun !== false) return`).
- The reason in CHANGES.md ("It shows a dry run as the real prompt") explains why the port chose this; it is not something Lumiverse forces. The host says `dryRun` in the context, so the original's behaviour is one early return away.
- It would also remove the second core with its copied store and settings, and the second `contextOf`. Against it: a player looking for the instructions would find them only in the breakdown of a reply that was really sent (the port names them there). The user's choice.
- Do not use the host's `match: { isDryRun }` for it: 1.3.0 compares `isDryRun` with a context that only has `dryRun` (`interceptor-pipeline.ts:66`, `generate.service.ts:1078`), so `isDryRun: false` would match nothing.

### A-10 · closer to the original, reason not true · low · Lorebook entries with a "not" key
- CHANGES.md: "An extension can take an entry out of a scan, not put one in." It can: a scan handler may also return `enabled` and `forced` (`src/spindle/world-info-interceptor.ts`, `rebuildWorking`).
- `forced` makes the entry constant for that prompt, so it skips the budget, the lowest priority and its counters. It equals the original only for a plain entry (no sticky, cooldown, delay, chance or group), and the budget is not told to an extension.
- Evidence: read from code. Direction: correct the reason ("...it could only force one in, past the budget and its counters"). Building it is not worth the risk.

### A-11 · complexity · `forgetCharacter`
- `src/backend/user-session.ts:243-246`, the `character` half of `UserFiles.forget` (`src/backend/files.ts:156-158`), `CHARACTER_DELETED` in `src/backend/backend.ts:19` and `:59`.
- Lumiverse deletes a character's chats one by one first, each with its own `CHAT_DELETED` (`characters.service.ts`, `runCharacterDeletionCascade`; `chats.service.ts`, `deleteChatsAsync` to `finishChatDeletion`), for single and batch deletion alike. `forgetChat` has then removed everything.
- Safe because the port asks for `chats` anyway and tracks nothing without it. Only somebody who takes `chats` away later and then deletes a character would leave files behind. Read from code. The fake's `deleteCharacter` sends no `CHAT_DELETED`, which is why the test needs this code: fix the fake with it.

### A-12 · complexity · Leftovers in the compat layer
Nothing in `src/` or in the upstream files the port runs uses these: `EventSource.makeLast`, `once` with `onces`, and `count` (`src/compat/context.ts:10-35`);
`StoreWrite.before` (`src/compat/store.ts:4`); `StoryType` (`src/backend/prompt.ts:8`); `Running.startedAt` (`src/backend/chat-session.ts:20`).
`key`, `length` and `removeItem` of the store are used upstream only by `index.js`, which is not run; they belong to the contract, so removing them needs a yes. The comment above `presetFor` (`src/compat/context.ts:57`) says a renamed copy is still ours; the code and CHANGES.md say the opposite.

### A-13 · complexity · A second full read of the chat after a failed or stopped reply
`src/backend/chat-session.ts:229` reads the whole chat again when the reply it was told about is gone. Lumiverse deletes an empty reply and says so (`MESSAGE_DELETED`) before it announces the end, so the read can only confirm that it is gone, and `reply` is undefined either way. So it can go for a chat that is already read and an end without a `messageId`. Keep it where the host names a message, and for a session that has not read its chat yet (events pass it by until then). Read from code; the gain is only the time of one read.

`src/core/vault.ts` (239 lines) is unused too, but `docs/NEXT.md` says it is kept on purpose, so it is not counted.

## Bugs in the original

1. **Inner Chatter of the wrong preset.** `live-assembly.js:125` takes the words for character thoughts from the version chosen in Dev mode, which is Holo Alpha 1 unless changed, not from the preset in use. Radiant Rays V3.4 has its own text (`npc_inner_chatter` in its engine file). Reproduce: select Radiant Rays V3.4, turn Character thoughts on, send a message, look at the prompt: the block says "Protect mysteries in freely chosen thoughts", which is Holo's. The port does the same (`backend.ts:25`). Read from code.

I did not search for more.

## Checked and found right

- **Sequences** (the main ones run, the rest read against the host's source): swipe, background swipe, swipe of an earlier reply, regenerate, Continue, delete, hide, stop before and after the first words, failure with part of a reply, edit-and-send in a branch. The order of the host's events fits what `settle`, `put` and `hold` expect.
- **Reading while something changes**: the host reads messages and answers in one step, so an older reading cannot replace a newer event.
- **Settings**: `freshState`, `sharedText`, `settled` and `setSharing` match `index.js` line by line, apart from what task 1 adds.
- **Two users**: every call and message names its user, and `getMessages`, which cannot, runs only after the chat was read as that user's. Read, not played.
- **Persona**: Lumiverse's own page always generates with the selected persona, so the prompt and the page agree. Only an extension or API call that names another one would switch the workspace for a moment (run).
- **Preset for Inner Chatter, `presetFor`, `chatCompletionSettings`**: needed by `native-language.js` through `release-runtime.js`; not leftovers.
- **CHANGES.md**: still true for the raw text in memory, summaries and Council; vector search; "force case" and "whole words" not told; delay and cooldown of entries left out; a group's story belonging to its chat; ids that never change. For history that is cut before an extension sees it: a macro interceptor does run earlier, but only for messages with a macro in them, so it does not help. A prompt-target regex script would, but it would have to be written into the player's own list.
- **Time limits**: 30 s for the interceptor is set in `spindle.json`; the lorebook scan has a fixed 10 s in the host, after which the entries are simply scanned unfiltered.
