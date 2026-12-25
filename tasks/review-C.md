# Review C: workspace, presets, build and shared

Reviewed on `ede4f06` (before tasks 1 to 3). "Run" means confirmed with a script, "read" means from the code only. The scripts are in
`/tmp/claude-1000/s/175805990614/scratchpad/review-C/` (`client.ts`, `import.ts`, `roundtrip.ts`, `finger.ts`, `fresh.ts`, `meta.ts`).
"LV" is Lumiverse 1.3.0's source. No browser and no lab was run. What only a real Lumiverse can show is marked as read.

12 findings: 8 bugs, 2 closer to the original, 2 complexity.

## Findings, by how much a player notices

### C-1  A switched preset is blamed on a binding that does not exist
**Bug, medium.** `src/frontend/index.ts:23,53-57`, `src/frontend/workspace-window.ts:25,178-187`. Original: `release-runtime.js`, `useRelease`, `settle = 4000`.

- Sequence: a long chat, or a phone on a slower line, with another preset selected. Press "turn on" in the drawer or in Quick access.
  The port waits 2.5 s, then says the chat "still uses X, which is bound to the chat, the character or the persona. Change that
  binding". No binding exists, and a moment later everything is on.
- Why: Lumiverse saves the chosen preset only after 1.5 s without another setting change (LV `frontend/src/store/slices/settings.ts:209`,
  `FLUSH_DELAY`). Only then does the page hear of it, ask the backend, and receive the whole chat again. About 1 s is left for all that.
  The workspace waits 4 s, so about 2.5 s is left there. Then it says "Lumiverse did not select the preset".
- The original waits 4 s for something that happens in the same page.
- Evidence: read, both sides. How long it takes on a real line was not measured.
- Direction: one wait for both places, in `use-preset.ts`, longer than Lumiverse's delay plus a snapshot. Name a binding only when there is
  one: `spindle.presets.getActive()` returns `source` (`chat`, `persona`, `character`, `connection`, `defaults`, `none`). The text also
  leaves out bindings to a connection, which exist.

### C-2  With "Use system prompt" off, every reply warns about missing sections, and the trackers' text is still sent as `system`
**Bug, medium for whoever uses that setting; none for the others.** `src/backend/preset.ts:191-200` (`checkRequest`), and from my side of area A
`src/backend/chat-session.ts:213`.

- Lumiverse turns system messages into user messages while it assembles the prompt (LV `prompt-assembly.service.ts:4419, 7393`), before
  extensions see it (LV `generate.service.ts:1252`). The check looks only for `system` messages.
- Result 1: "found a missing, repeated, unexpected, or reordered release section" after every reply, and "Some parts of the preset were missing"
  on the Preset page. All 11 sections count as failed. Run (`finger.ts`).
- Result 2: the trackers' instruction goes in afterwards with the role `system`. No later step in Lumiverse converts it, so a model
  for which this setting was switched off still gets a system message. Read.
- "Restore the original preset" keeps this setting on purpose, so it does not help.
- Direction: read the preset's `completionSettings.useSystemPrompt`. When it is false, give the sections and the instruction the role `user`.

### C-3  Reopening the workspace before a save is confirmed shows the old state, and then refuses to save
**Bug, medium on a slow line, not noticeable on a fast one.** `src/frontend/workspace-window.ts:153-156`, `src/frontend/client.ts` (`post`). Original:
`host-state.js`, `save`: the next read sees it at once.

- Sequence: change something, "Save & Close", open the workspace again before the answer is back. The page's own copy of the store
  learns of the frame's save only from the backend's echo. So the new window shows the values from before. When the echo arrives, the
  next change in that window fails with "A newer workspace exists. Export this draft and reopen."
- The World State window and the bars show the old state for the same time.
- Evidence: run, with the real client, core and bridge (`client.ts`, part A: saved 5, the reopened window shows 3, the next save throws).
- Direction: when a `rw:store-set` from the frame passes through, the page puts it into its own store at once, as a pending write. The
  new window must also be able to build on it (the backend knows writes by `clientId`, so `workspace-1` and `workspace-2` count as strangers).

### C-4  Sharing and "Open in the Background" are lost without a word when changed while the connection is down
**Bug, medium: rare, but settings end up in the wrong place.** `src/core/view-core.ts:42-49` (`saveSettings`), `src/frontend/client.ts:47-55`. Original: `index.js`,
`setSharing` and `setDock`.

- Saves of the store are remembered and sent again after a reconnect. `rw:settings-patch` is not. Lumiverse drops what is sent while the
  socket is not open (LV `frontend/src/ws/client.ts:798`).
- Sequence: a phone wakes up, the socket is still dead. Switch on "the same settings in every chat". The page says "Every bot and chat now uses
  these settings." After the reconnect the snapshot brings the old value back, silently.
- Worse for sharing: the settings written for everybody do arrive, the switch does not. Settings changed in between were kept out of the chat's
  own save (`keepOwnSettings`), so this chat goes back to its old ones and new chats start with the new ones. This last step is read.
- Evidence: run (`client.ts`, part B: `true` before, `false` after, no second patch sent).
- Direction: keep patches until a `rw:settings` or a snapshot shows them, and send them again, as for saves.

### C-5  A save refused after the window closed is lost silently
**Bug, medium to low.** `src/frontend/index.ts:86-93`, `src/core/view-core.ts` (`rw:store-conflict`), `src/workspace/boot.ts:98`. Original: a conflict shows at
once, and the window stays open with the changes in it.

- Sequence: the same story on two devices. Device A lost its connection or lags behind. Change something there and close within the round trip,
  or before the 30 s limit. The backend refuses the save, because device B saved first. The frame that would say so is gone, and
  the page ignores conflicts that are not its own. Only failed saves are said after closing.
- After a reconnect it is the same: the client sends the old save again with its old revision, gets the refusal, and nobody hears it.
- Evidence: run for the page's part (`client.ts`, part C: the message arrives, `unsaved` stays empty). The way there is read.
- Direction: when a conflict names a closed workspace window, say it with the toast that failed saves use. Better: do not close until the save
  is answered, for a short time.
- Related, very narrow: `keepPlayed` in the backend writes the chat's first save by itself. A change in the open workspace that crosses it
  on the way is refused as "a newer workspace", although nobody else changed anything. Read.

### C-6  A preset profile that switches Dialogue Colors off causes a false warning after every reply
**Bug, low to medium.** `src/backend/preset.ts:191-200`, `src/backend/user-session.ts:143-155` (`presetOf`).

- Lumiverse can bind a preset to a chat, character, persona or connection together with which blocks are on (`block_states`). Those states win
  over the preset (LV `prompt-assembly.service.ts:2097`). The port asks `presets.getActive()` but uses only `preset_id`.
- Sequence: bind the preset while Dialogue Colors is off, later switch the card on in the preset, as the workspace tells you to. The card is on in the
  preset and off in the request, so every reply brings the "missing section" toast, with the hint to check the context budget.
- The other way round, a profile that switches off a core section gives the toast but never the "was edited" banner, and "Restore"
  does not help, since the profile stays.
- Evidence: the check's answer is run (`roundtrip.ts`: `failed: ["dialogueColor"]`). That a binding keeps its old states is read.
- Direction: lay `block_states` over `prompt_order` before `checkRequest` and `differs`. `getActive()` gives them already. In the interceptor, only use
  them when it names the same preset.

### C-7  A block limited to some characters does not count as edited
**Bug, low.** `src/backend/preset.ts:148-170` (`fingerprint`). Original: `release/frame.js`, `matchesPreset`, where any limit on a card counts.

- `characterTagTrigger` leaves a block out for characters without that tag (LV `prompt-assembly.service.ts`, `promptBlockMatchesCharacterTags`). The fingerprint
  does not look at it. So a core section can be missing from requests while the workspace offers no "Restore".
- Evidence: run (`finger.ts`: `edited? false`). Direction: add it beside `injectionTrigger`.

### C-8  A changed binding is noticed late
**Bug, low.** `src/frontend/client.ts:19` (`WATCHED`), `docs/ARCHITECTURE.md`.

- Lumiverse stores bindings without `SETTINGS_UPDATED` on purpose and sends `PRESET_PROFILE_CHANGED` instead (LV `preset-profiles.service.ts:43-49`). The
  page's `ctx.events.on` can hear it; the port does not listen. A change of the active connection (`activeProfileId`) is not watched either.
- Often hidden, because Lumiverse then also selects the bound preset, which is watched. What stays: a binding whose preset was selected
  already, or changed on another device. The bar and the workspace say "off" or "on" wrongly until the next reply, chat change or reload. What
  the prompt gets is right, because the interceptor asks again.
- Evidence: read. Direction: `on('PRESET_PROFILE_CHANGED', moved)`, and `activeProfileId` in `WATCHED`.

### C-9  A card's post-history instructions stand last instead of right after the chat
**Closer to the original, medium for cards that have them. Not in CHANGES.md.** `src/backend/preset.ts:29-42` (`MARKERS`).

- In SillyTavern, a card's Post-History Instructions fill the preset's `jailbreak` prompt (with "Prefer Char. Jailbreak", which is on by default; from my
  knowledge of SillyTavern, its source is not in the repo). In this preset that is directly after the chat, before Roleplay Planning, the rules and
  Player Agency.
- Lumiverse does not fill its `jailbreak` block from the card. Without a block for it, it appends the card's text at the very end, after
  Player Agency (LV `prompt-assembly.service.ts:3839-3856`). So the card has the last word instead of the preset. Read.
- Possible: Lumiverse has a marker `post_history_instructions`. A block of that kind, with position `post_history`, in the place of `jailbreak` (whose text is
  empty in all three presets) gives the original's order. The card's system prompt needs nothing: Lumiverse puts it first, which is where `main` stands.
- The price: this is no longer exactly what Lumiverse's own import gives. `fingerprint` should treat both forms as unedited, or a preset imported by hand
  counts as edited. Somebody should decide this; if it stays, it belongs in CHANGES.md.

### C-10  The page behind the workspace need not be darker
**Closer to the original, low.** `src/frontend/workspace-window.ts:58`, CHANGES.md "The page behind the open workspace is slightly darker".

- The reason given is true for `showModal`, which draws a dark, blurred layer of its own. But that modal is only used as a place to put the dialog.
  `ctx.dom.inject(document.body, '<div></div>')` gives a place in the body as well, needs no permission, and is taken away with the extension
  (LV `dom-helper.ts:60-132`). A dialog in there stands as in the original (`document.body.append(dialog)`).
- `onDismiss` has to be replaced by the extension's own teardown, which already closes the window (`index.ts:42`). Read, not tried.

### C-11  Two halves of one job, and code that does nothing
**Complexity, small.** Except where said, each can go without a change a player could see.

- `src/frontend/inchat/use-preset.ts:37`: `.replaceAll('SillyTavern', …).replace('in the Chat Completion presets', …)` never matches. The two
  `host-buttons.js` patches at the end of `scripts/patches.ts` have changed the same texts while building. Keep the patches. `tests/inchat/serve.ts` builds
  without them, so it needs the patch plugin then.
- `use-preset.ts:26`: the look through `surfaces.list()` for "older hosts". `minimum_lumiverse_version` is 1.3.0, which has the action. If it is missing,
  `invoke` throws and the `catch` below gives the same answer.
- The wait for the preset is written twice, with two limits (`index.ts:53`, `workspace-window.ts:182`). See C-1.
- `PROTOCOL`, `Snapshot.protocol` and `Snapshot.version` (`src/shared/contract.ts:4,66`): written and copied, never read. Lumiverse reloads
  the page's part when it hears of an update. A page that was offline just then may keep the old one, and only there could the number help. So either compare
  it and ask for a reload, or remove it. The `version` in the preset's mark (`preset.ts:131`) is not read either; the mark itself is needed.
- `WorkspaceBridge.scope` (`src/workspace/bridge.ts`) is used by tests only.

### C-12  The build still guards against parts that were not written yet
**Complexity, small.** `scripts/build.ts:13-28,41-49`, `scripts/build-workspace.ts:57-64`.

- `build.ts` checks that four source files exist, imports two of its own modules at run time, searches one of them for "whatever looks like" a plugin, and
  checks that `buildWorkspace` is a function. Two plain imports do the same, and a missing file fails just as clearly.
- It then passes the plugin on to `buildWorkspace`, which filters it out by name and adds its own copy.
- `external: ['/scripts/world-info.js']` is needed for the backend only. The page and the workspace build to the same size without it. Run (`meta.ts`).
- In the tests: `tests/workspace/stand-in-core.ts` (82 lines), `realCore` and `RADIANCE_STAND_IN` stand in for a core that has long been written.

## Bugs in the original

- **A page of the workspace can stay behind the story.** `ui/main.js`, `storyUpdated`: nothing is redrawn while a text field has the focus or a dialog is
  open, and it is not made up for afterwards. To reproduce: open Bonds or World State, click into a text field, let a reply with updates finish, then leave
  the field without changing it. The page shows the old values until the next event or click that redraws. Read, not tried.

## Checked and found right

- **Preset conversion:** compared with Lumiverse's own import field by field, by running Lumiverse's `coerceImportedLoomPreset` and `marshalPreset` on all three
  shipped files. The only difference is our mark in `metadata`. A plain save in Lumiverse's preset editor does not make it "edited". Run.
- **Patches:** all are still needed: the frame has no address, parent or pictures of its own, and each changed text can be seen in the port. Read. The only double work is C-11's.
- **Long messages in parts:** 300 rounds with random restarts that lost everything on the way. Nothing came out of order. A whole message can arrive
  twice after a reconnect, which every receiver takes well (numbers, equal values). Run for the order, read for the receivers.
- **Safety of the frame:** it has no access to the page around it and no network, and nothing from it is put into the page as HTML. File names and types are
  cleaned, only `https:` links are opened, and calls go only to the backend's own list. If a story text ever got through upstream's `esc`, it could change
  this extension's own data, but not reach Lumiverse, which is less than in the original. Read.
- **Chat or persona switch, closing while saving, a save that fails on disk, a deleted chat with the workspace open, export, import and the unreadable save:** the
  order of messages holds, apart from C-3 and C-5. Read.
- **Extension updated while a page is open:** with a live connection Lumiverse takes the modal away and loads the new part. The workspace file's address changes with the build. Read.
- **CHANGES.md, workspace rows:** "Saved in Lumiverse", late failures, Escape during a reply and the Family Tree's ids are still true, and no API of 1.3.0
  avoids them. "A group's story belongs to its chat" is no visible difference: the original's key names the chat too.
- `src/core/vault.ts` is unused, but kept on purpose (`docs/NEXT.md`).
