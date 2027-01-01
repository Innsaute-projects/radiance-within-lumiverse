# Plan: Radiance Within port, from 0.4.2 to 0.6.3, then a review of the port

The groundwork is in the base commit: `upstream/` is 0.6.3, the build and all tests pass on it, the third preset is shipped by
`src/backend/preset.ts`. What is left is what the port wrote by hand beside the original's `index.js`, `host-buttons.js`,
`host-character-state.js`, `host-dock.js` and `release-runtime.js`: those files changed, and no test fails for a part that is missing.

See every change of the original with `git diff ab254ed HEAD -- upstream/<file>`.

## Contracts (version 9)
Agents never change this section. The orchestrator may add to it (a new optional field, a new function) and bumps the version. Changing or removing an existing item needs the user's explicit yes first.

### Function signatures
- `core.dock(): { on: boolean; size: number; side: 'left' | 'right'; people: 'reply' | 'window' }`, `core.setDock(patch): boolean`. As upstream's `dockSettings`.
- `core.services.palette.speakers(): ((name: string) => string | null) | null`: upstream's; the same function until a color changes.
- `core.services.bonds.history(): { fields, at, askers(index: number): string[] } | null`: `askers` names who gave a quest still open after message `index`. The core hands the quests' `askers` to `attachBonds`, as upstream's `index.js` does.
- `bars.panel(): { here: string; all: string } | null` (what `attachCharacterBars` returns gains it), as upstream's `attachCharacterState().panel`: null while the bars stand under the replies; empty strings when no reply is finished yet.
- `client.call('useRelease', { restore?: boolean; name?: string })`: `name` is one of upstream's `releaseNames`; without it, the default. Unchanged in `src/shared/contract.ts`.

- (v2) `rw:generating` gains `writing?: string | null`: the `lumiId` of the message the reply is written into; null when that is none a page shows as unfinished (a swipe made in the background). For a new reply it is the staged message, which `rw:messages` leaves out until it has text. `Snapshot` gains `running?: { type: string; writing: string | null }`, there while `generating` is true. A page goes by these and guesses nothing.

- (v3) `ChatContext.presetBound?: boolean`: Lumiverse chose the preset by a binding (chat, persona, character or connection), from the `source` of `presets.getActive()`. Absent when that was not asked.

- (v4, D-16, D-20) The connection. A page asks for a whole snapshot (`rw:hello`) only when it may have lost its view or needs another chat; `rw:snapshot.ask` names the question it answers. For a changed persona, preset, connection or binding it sends `rw:context-changed`, which the backend answers only by what differs. `RadianceClient.core` is null again from a chat switch until the new chat's snapshot is in; nobody keeps it across an `await`.
- (v4, D-20) What an unsaved chat runs on is the backend's text, `Snapshot.fresh`; pages and the frame take it over. It is forgotten only when upstream's `freshState` cache would be: another chat or persona, the workspace opening (`rw:hello.opening`), a save of the chat's own, sharing switched on or off. Never for another chat's save, the dock or a preset.
- (v4, D-20) `rw:updated`, backend to page: upstream's `onUpdate`. Only the workspace answers to it, by reading its status again.
- (v4, D-20) `ViewCore.take(message)` takes a write made in the frame into the page's own copy; `ViewCore.waiting()` and `RadianceClient.waiting()` say whether a write is not confirmed yet; `RadianceClient.onRefused((key) => void)` tells of a save made in the workspace that somebody else's came before. Signatures: `tasks/bugs/W2.md`, Contract. `clientId` in `ws:init` is the page's own.
- (v5, D-24) Settings: the newest choice wins, by when it was made. `rw:settings-patch` gains `id?: string` and `ages?: Record<string, number>` (for each key, the milliseconds since it was changed; absent: now). The backend keeps for each key when it was last changed, by its own clock and across a restart, and leaves out a change that is older. `rw:settings` gains `answers?: string`, to the page that sent it: the patch of that id is dealt with, and `settings` is what counts, whether it was taken or not.
- (v4, D-15, D-20) `RadianceSettings.memoryScript?: { id; find }`, written by the backend only; a tenth permission, `regex_scripts`.
- (v4, D-17) `PROTOCOL`, `Snapshot.protocol`, `Snapshot.version` and `SyncStore`'s `removeItem`, `key`, `length` go, in task 11 and not before.

- (v6, task 13) `BackendCalls.saveRecords({ chatId, text }): boolean`, true only once the text is on disk; `toast` takes `duration?`; the frame asks its window `continueChat(state, count)` (`src/workspace/messages.ts`).
- (v7, D-41) `ChatContext.personaText?: string`: the persona's description, at most 20,000 characters, for the original's guess at who admires the player; absent without one. `RadianceClient.byHand(key)`: a save the page itself has just made was a person's own act (the answer to a rival), so `onRefused` tells of it too.
- (v8, D-68) `BackendCalls.groupLore(): Record<string, string>`: what the lorebooks said of organizations for the last reply, by their names. The backend alone reads them; the workspace shows them in "What the AI receives" of Fame & Infamy.
- (v9, D-72) `services.rooms` (`src/shared/contract.ts`): what upstream's `attachRooms` returns. The backend's core writes its prompt; pages and the frame read it with their own core. The bridge answers `readRooms`, and what the World State window hands to upstream's layout carries `rooms` beside `worldState` and `colors`, as `readLayout` in upstream's `index.js`.

### State shape
- A write that is not confirmed is held by the page, never by the frame alone.
- `settings().dock.people`: `'reply'` (default; also for anything unreadable) or `'window'`. For the account, not the chat. Written only through `core.setDock`. A change reaches every page as `rw:settings`, and there `client.onChange('settings')`.
- `values['bonds.base']` holds the starting numbers of Bonds; the tracker fields hold none any more. In shared settings and in branches it is carried by upstream's `keepStarts` and `withStarts`, at the places upstream's `index.js` calls them.
- `memory` (`src/frontend/inchat/local.ts`) `bondsAll: boolean`: shared by the bar and the window's tab, as upstream shares `saved().bondsAll`.

### Naming and file tree
As it is; `docs/ARCHITECTURE.md` lists the files. New names follow the original's.

### File ownership
| Task | Owns |
|---|---|
| Orchestrator | `upstream/`, `docs/`, `CHANGES.md`, `CHANGELOG.md`, `README.md`, `spindle.json`, `package.json`, `dist/`, `scripts/*.sh`, `lab/`, `tests/seams/`, `tests/scope/`, `tests/contracts/`, `src/shared/` |
| 1 | `src/core/`, `src/compat/`, `src/backend/` except `preset.ts`; `tests/engine/` |
| 2 | `src/frontend/index.ts`, `src/frontend/inchat/` except `use-preset.ts`; `tests/inchat/` |
| 3 | `src/backend/preset.ts`, `src/frontend/inchat/use-preset.ts`, `src/frontend/workspace-window.ts`, `src/workspace/`, `scripts/*.ts`; `tests/workspace/`, `tests/preset/` |
| 4 | new files only: `tests/e2e/groups.ts`, `tests/e2e/two-users.ts` |
| 5 | after 1 to 3 are merged: the launch part of `tests/workspace/browser.ts` and `tests/inchat/browser.ts`, `lab/config.ts`, `scripts/setup.sh`, `scripts/check.sh` |

Nobody edits another task's files. A need for it is a `question`.

For the fix waves (tasks 6 to 11) the `Owns` line of each task counts instead. The orchestrator keeps `docs/`, `CHANGES.md`, `CHANGELOG.md`, `README.md`, `dist/`, `scripts/*.sh`, `lab/`, `tests/seams/`, `tests/scope/`; what a task needs there goes into its report, word for word.

### Errors and logging
A part that cannot be read shows nothing and warns `[Radiance Within] …`; it never takes the page down. An error in the interceptor never breaks a generation.

### Commands
Bun 1.5.0 through `scripts/bun.sh`. Setup: `scripts/setup.sh`. Gate: `scripts/check.sh [path...]`, lock `/tmp/radiance-within-check.lock`, output `.check/<group>.log`; with `--e2e` also the real Lumiverse on ports 7870 to 7875. Seams: `scripts/check-seams.sh` (orchestrator). Build: `scripts/bun.sh run build` into the tracked `dist/`. Scope: `scripts/check-scope.sh --label <name> [--base <ref>]`, baseline tag `baseline`. Wait: `scripts/wait-ready.sh <url | port> [seconds]`. Approved snapshot changes: `tasks/approved-changes/task-N.tsv`.

### Screen and display
Widths for screenshots: 1440x900 and 390x844. The World State window's tabs come from upstream's `renderWorldCard`; `TAB_PAGES.people` is the page `bonds`.

| Shown as | Field | Unit / format | Capped? | Change shown as |
|---|---|---|---|---|
| Standing | `person.values.Standing` | whole number, -100 to 100, with a title for every 25 | yes, by upstream's rules per reply | upstream's |

Everything shown is drawn by upstream's own functions. The port decides only where it stands, when it is drawn again and what is passed in.

---

## Tasks

### Task 1: core and backend   [owner]
Model:       opus
Depends on:  the base commit only
Owns:        `src/core/`, `src/compat/`, `src/backend/` except `preset.ts`; `tests/engine/`
Accepts:     upstream 0.6.3
Produces:    `core.dock().people`; `bonds.history().askers` with real names; `bonds.base` carried as upstream does
Shared:      `dock.people` with 2 (reads) and 3 (sets, through `core.setDock`). `bonds.history().askers` with 2 (reads).
Does:
- goes through every changed line of upstream's `index.js`, `chat-branch.js`, `preferences.js`, `host-state.js` and the `native-*.js` signatures, and accounts for each in the report: ported, comes along by itself, or not wanted here and why
- `keepStarts` and `withStarts` at the same places as upstream: a branch's fresh state, a save on the home page, a save while sharing, turning sharing on. Compare order and failure paths, not only the calls
- `askers` for Bonds, in all three places the core runs
- checks every upstream service the backend uses for new events, new context fields or new prompt slots the compat layer does not give (such as `message.extra` fields, `isWrittenReply`)
- tests in `tests/engine/` for what the port wrote: starting numbers through sharing on, sharing off and a branch; somebody who gave an open quest is not set aside after 30 messages; the instruction in the prompt says so too
Does NOT:    draw anything; test upstream's own rules again (its 930 tests do)
Done-check:  `scripts/check.sh` PASS; the report accounts for every changed line of `upstream/index.js`

### Task 2: the chat page   [owner]
Model:       opus
Depends on:  the base commit only
Owns:        `src/frontend/index.ts`, `src/frontend/inchat/` except `use-preset.ts`; `tests/inchat/`
Accepts:     `core.dock().people`, `palette.speakers()`, `bonds.history().askers`: all there in the base (askers empty until task 1)
Produces:    the bar and the window as in 0.6.3; `bars.panel()`
Shared:      `dock.people` with 1 and 3. A change of it arrives as `onChange('settings')`: the bars go or come at once, and the window and the dock are drawn again.
Does:
- goes through every changed line of `host-character-state.js`, `.css`, `host-buttons.js`, `host-world-card.js`, `host.css`, `host-dock.js`, `ui/live-panels.*` and `ui/world-dock.js`, and accounts for each in the report as task 1 does
- the tab "Character State" in the window and in the dock, with its own `here` / `all` switch (`data-rp-bonds`) and focus kept across it
- dialogue colors in thoughts, bonds and World State; Standing; people met in passing; `isWrittenReply` and `senderOf`; the redraw rules (`index === last`, `colorOf`)
- `heldReads` with the two new readers: while a reply is written the window shows what that reply was told
- styles in the shadow roots: every class the new markup uses has its rule there, in Lumiverse's dark and light theme, at both widths
- checks in `tests/inchat/browser.ts` for: the switch in both directions with the window open, the dock, a phone, a reply streaming in, swipe and delete of the newest reply, colors on and off
Does NOT:    change where existing things stand; add settings of its own
Done-check:  `scripts/check.sh` PASS and `scripts/check.sh --e2e tests/inchat` PASS (D-9's failure aside)

### Task 3: presets and the workspace   [owner]
Model:       opus
Depends on:  the base commit only
Owns:        `src/backend/preset.ts`, `src/frontend/inchat/use-preset.ts`, `src/frontend/workspace-window.ts`, `src/workspace/`, `scripts/*.ts`; `tests/workspace/`, `tests/preset/`
Accepts:     `useRelease({ name })`
Produces:    a way to choose each of the three presets on the Preset page
Shared:      `dock.people` with 1 and 2: the workspace's switch calls the bridge's `setDock`, and its page shows the new place at once.
Does:
- the original offers its presets in a card "Presets", each with "Use this preset" (`renderPreset` in `ui/story-panels.js`), but only for the preset Dev mode fills, which the port leaves out (D-7). Here that card stands on the Preset page always, with upstream's markup, names, notes and token counts, marks the one in use, and its button adds and selects that preset in Lumiverse through `useRelease({ name })`. Everything else on the page stays as upstream has it for a fixed preset
- the ways that already add a preset without a name keep giving Holo Alpha 1; restoring an edited preset restores the one in use, not the default
- goes through every changed line of `release/*.js`, `ui/main.js`, `ui/settings-panel.js`, `ui/story-panels.js` and the part of `index.js` about the workspace window, and accounts for each in the report as task 1 does
- "The workspace could not load": what the port's window does when its page does not come, beside upstream's new words
- every text a player can see in 0.6.3 that says SillyTavern gets a patch; so does one that speaks of files or settings that do not exist here
- the comparison in `tests/workspace/browser.ts` covers the new switch, and Standing and the tracker editor on the Bonds page, in both the original and the port
Does NOT:    bring back Dev mode or `[[tags]]`; touch the drawer or the message box
Done-check:  `scripts/check.sh` PASS and `scripts/check.sh --e2e tests/preset` PASS (D-9's failure aside)

### Task 4: groups and two accounts in a real Lumiverse   [owner]
Model:       opus
Depends on:  the base commit only
Owns:        `tests/e2e/groups.ts`, `tests/e2e/two-users.ts`
Accepts:     the lab (`lab/README.md`) with this worktree's build
Produces:    two scripts that end with `All passed` or `<n> failed`, written like `tests/e2e/full.ts`; findings with a way to reproduce each
Shared:      none
Does:
- groups: a group chat of three on the real page. Replies by each member, somebody's turn chosen by hand, swipe, regenerate, continue, a branch, a member added and removed, the lorebook, the persona changed. The bars, the window, the workspace and the prompt each say what they should; the story belongs to the chat
- two accounts on one server at the same time, both with the extension: each in chats of their own, replies streaming in at once, settings and presets of their own, saves that cross; a page of one never receives a message, a story, a toast or a preset of the other; the same after the extension and Lumiverse restart. Look at the raw socket messages, not only at the page
- its own lab: `LAB_NAME=task4 LAB_PORT=7884 LAB_FAKE_PORT=7885`, taken down at the end; each run under `flock /tmp/radiance-within-check.lock`
Does NOT:    fix the port. A bug found goes into the report (what happens, what the original does, steps, the likely place), and its check stays in the script marked `known: <short name>`, said in the output and not counted as failed
Done-check:  both scripts end with `All passed`

### Task 5: Firefox and WebKit   [owner]
Model:       opus
Depends on:  1, 2, 3 merged
Owns:        see File ownership
Accepts:     the two browser test files
Produces:    `BROWSER=firefox|webkit` for both files; `scripts/check.sh --browsers` runs them in all three
Shared:      none
Does:        installs Playwright's Firefox and WebKit through `scripts/setup.sh` (into `$RW_TOOLS`); runs every check in both; sorts each failure into a bug of the port, a bug of the original too, or a limit of the test browser. A bug of the port is reported, not fixed
             Also puts `tests/e2e/groups.ts` and `tests/e2e/two-users.ts` into `scripts/check.sh --e2e`, one after the other in a lab of
             their own (fresh, like the others; two-users.ts restarts it). No more than three labs at the same time: with six, checks
             failed for the load alone. Their `known:` lines are shown in the output of a PASS too.
Does NOT:    change what a check expects in Chrome; loosen a check for all browsers because one differs
Done-check:  `scripts/check.sh` PASS; `scripts/check.sh --browsers` ends in PASS with every exception named and explained

### Fix waves (D-13 to D-20)
Read `tasks/wave-brief.md` first. The designs are in `tasks/bugs/W1.md` to `W6.md`; `tasks/bugs/INDEX.md` lists every finding.

### Task 6: wave 1/A sessions and the core   [owner]
Model:       sonnet (D-21)
Owns:        `src/backend/user-session.ts`, `src/backend/chat-session.ts`, `src/core/`, `src/shared/contract.ts` (only `rw:updated`, as in version 4), `src/workspace/boot.ts`, `src/frontend/workspace-window.ts`; `tests/engine/`, `tests/workspace/`
Produces:    A-4 first, then A-1, A-2, A-6, A-7, A-8, as in W3.md, the parts marked "not tried" included
Does NOT:    touch `client.ts` (task 8) or anything in `src/frontend/inchat/` (task 7)
Shared:      none with task 7. Task 8 builds on `storeSet`, `read`, `sendSnapshot`, `applySnapshot` as this task leaves them: say in the report what changed against W3.md.
Group:       W3.md
Done-check:  every repro of the group passes in `tests/engine/`; `scripts/check.sh` PASS; `scripts/check-scope.sh --label task-6` changes only what the findings explain

### Task 7: wave 1/B covered text and the bars   [owner]
Model:       sonnet (D-21)
Owns:        `src/frontend/inchat/veil.ts`, `character-bar.ts`, `drawer.ts`; `tests/inchat/browser.ts`, `tests/inchat/page.ts`
Produces:    B-3 first, then B-6, OP-3 (the one line of W5.md, without the words for `regex_scripts`, which are task 10's)
Does NOT:    build OS-1 (task 10) or B-9 (text, the orchestrator's)
Shared:      none with task 6
Group:       W5.md, sections B-3, B-6, OP-3
Done-check:  a browser check for each finding that fails before and passes after; `scripts/check.sh` PASS

### Task 8: wave 2 the connection, the chat switch and saves   [owner]
Model:       sonnet (D-21)
Depends on:  6, 7 merged
Owns:        `src/frontend/client.ts`, `src/frontend/index.ts`, `src/frontend/inchat/dock.ts`, `src/frontend/workspace-window.ts`, `src/workspace/bridge.ts`, `src/workspace/messages.ts`, `src/workspace/boot.ts`, `src/core/view-core.ts`, `src/backend/user-session.ts`, `src/shared/contract.ts` (only the members of version 4 that are not there yet, and the comments W1.md and W2.md name); `tests/engine/`, `tests/workspace/`, `tests/inchat/`, `tests/e2e/two-users.ts`
Produces:    W1.md whole (B-2, B-5, OP-4, T4-1, A-5, C-8, B-4), then W2.md whole (C-4, C-3, C-5). T3-1 needs no code
Does NOT:    build OP-2
Shared:      with task 6, merged before (read its report, and round 1 to 3 in `tasks/task-6.verify.txt`): `rw:hello.opening` and the window's own `ask` pass through the client as they are; a snapshot that answers it counts for the page by its chat.
             The backend forgets once for each such `ask` (`opened`) and tells page loads apart by the client id before ':' (`lastShown`). W2.md gives the window the page's `clientId`: the `ask` then still has to be another one for each opening, or the second opening gets the old settings. Add a test for that
Group:       W1.md, W2.md
Done-check:  every repro of both passes in `tests/engine/`; `scripts/check.sh --browsers` PASS; `scripts/check.sh --e2e` PASS (D-9 aside)

### Task 9: wave 3 the prompt and the presets   [owner]
Model:       sonnet (D-21)
Depends on:  8 merged
Owns:        `src/backend/preset.ts`, `src/backend/chat-session.ts`, `src/backend/user-session.ts`, `src/compat/context.ts`; `tests/engine/`, `tests/preset/`, `tests/contracts/`, `tests/e2e/full.ts`
Produces:    C-2, C-6, C-7, A-3, C-9; and D-18: "Use this preset" also brings an older copy that was not edited up to date
Shared:      none
Group:       W4.md
Done-check:  every repro passes in `tests/engine/` or `tests/preset/`; `scripts/check.sh --e2e` PASS (D-9 aside); the changed preset snapshots each have a line in `tasks/approved-changes/task-9.tsv`

### Task 10: wave 4 hidden blocks and Lumiverse's memory   [owner]
Model:       sonnet (D-21)
Depends on:  9 merged
Owns:        `src/backend/memory-script.ts` (new), `src/backend/user-session.ts`, `src/backend/backend.ts`, `src/frontend/inchat/drawer.ts`, `spindle.json`; `tests/engine/`, `tests/inchat/browser.ts`
Produces:    OS-1
Shared:      none
Group:       W5.md, section OS-1
Done-check:  the repro and the cases of W5.md pass; `scripts/check.sh` PASS; in the lab, one row after a reply, and off stays off after a restart

### Task 11: wave 5 simplifications   [owner]
Model:       sonnet (D-21)
Depends on:  10 merged
Owns:        what W6.md names
Produces:    W6.md except A-13, with D-17's removals; no visible change
Shared:      none
Group:       W6.md
Done-check:  `scripts/check.sh --browsers` PASS; `scripts/check.sh --e2e` PASS (D-9 aside); `scripts/check-scope.sh --label task-11` UNCHANGED but for D-17

### Task 12: beside Megumin Suite   [owner]
Model:       sonnet (D-21)
Depends on:  11 merged
Owns:        `src/frontend/inchat/world-panel.ts`, one new file in `src/frontend/inchat/`, `src/frontend/index.ts`, `scripts/patches.ts`; `tests/inchat/`, `tests/workspace/patches.test.ts`
Accepts:     `tasks/megumin-lumiverse.md`, sections 1, 4 (A, B) and 5
Produces:    the original's warning in the World State window when Megumin Suite is switched on too, in Lumiverse's words; Megumin's cards under replies hidden while a Radiance Within preset is in use, choices left visible as in the original (D-25)
Does NOT:    hide Megumin's floating button; fill `[[tags]]`; call or change anything of Megumin Suite
Shared:      none
Done-check:  browser checks for both, with the markup taken from Megumin Suite's source; `scripts/check.sh` PASS; in a lab of its own, Megumin Suite 11.5 (`~/.cache/radiance-within-lumiverse/contrib/megumin-suite-lumiverse`) installed beside the port: the seven checks of section 5, each with what was seen

### Task 13: the original's 0.6.4, "Continue in a new chat"   [owner]
Model:       sonnet (D-21)
Depends on:  12 merged, `upstream/` at 0.6.4
Owns:        `src/frontend/next-chat.ts` (new), `src/frontend/workspace-window.ts`, `src/frontend/client.ts`, `src/workspace/bridge.ts`, `src/backend/user-session.ts`, `scripts/patches.ts`, `src/shared/contract.ts` (optional additions only); `tests/engine/`, `tests/workspace/`, `tests/inchat/`, `tests/e2e/full.ts`; `tasks/upstream-0.6.4.md`
Accepts:     `tasks/next-chat.md` (the design), `docs/UPDATING.md`, step 4
Produces:    "Continue in a new chat" as in the original; every line of parts 1, 2, 4 and 5 of `tasks/upstream-0.6.4.md` accounted for in that file. New messages between frame, window, page and backend: optional additions; optional ones may be added to `src/shared/contract.ts`; name them in the report for the Contracts. Changing an existing one is a question
Does NOT:    port the Summaryception rule; write to the old chat
Shared:      none
Done-check:  the tests of the design; `scripts/check.sh` PASS; `scripts/check.sh --e2e tests/e2e/full.ts` PASS

### Rounds to the original's 0.9.0 (D-72)
One after the other: each replaces `upstream/`. The orchestrator does steps 2, 7, 8 and 9 of `docs/UPDATING.md` and owns `docs/`, `CHANGES.md`, `CHANGELOG.md`, `README.md`, `HANDOFF.md`, the version numbers, `dist/` and `upstream/`; a task does steps 3, 4 and 6, and puts what belongs in those documents into its report, word for word. In a cloud session every check needs `CHROME=/opt/pw-browsers/chromium`, and the `--browsers` and `--e2e` runs are the orchestrator's.

### Task 24: the original's 0.7.0, the Building Layout overhaul   [owner]
Depends on:  `upstream/` at 0.7.0
Owns:        `src/core/`, `src/backend/`, `src/compat/`, `src/workspace/`, `src/frontend/`, `src/shared/contract.ts` (only what version 9 of the Contracts names), `scripts/patches.ts`, `scripts/build.ts`, `scripts/build-workspace.ts`; `tests/engine/`, `tests/workspace/`, `tests/inchat/`, `tests/contracts/`; `tasks/upstream-0.7.0.md`
Accepts:     `docs/UPDATING.md`, steps 3, 4 and 6; `git diff c57b768 HEAD -- upstream/` is what the original changed
Produces:    the room tracker at every place the original has it: attached, refreshed after a save and disposed of in the core; its instruction in the prompt of a story reply (also swipe, regenerate, continue, a dry run), and none while the layout, the World State or its Location is off; `readRooms` in the workspace; `rooms` in the layout of the World State window and the dock; "Continue in a new chat" takes the rooms along. Every changed line of parts 1 to 6 accounted for in `tasks/upstream-0.7.0.md`, one line for each file of part 7
Shared:      none
Does:        reads what `native-rooms.js` and everything it imports ask of their host, and what of it nobody answers here; checks that `<Room_Update>` blocks are hidden and kept out of everything the other hidden blocks are kept out of (the memory script, the veil, a page that is still writing); checks what the new pages and the window draw against styles, pictures and events in the shadow roots, at both widths; where the window holds reads back while a reply is written (`heldReads`), the rooms are held too
Does NOT:    change upstream's rules or test them again; push; touch the version numbers
Done-check:  `scripts/check.sh` PASS; tests for what the port wrote (the prompt in the backend, the bridge, the window); contracts pinned in a commit of their own, each difference found in the original's diff; `scripts/check-scope.sh --label task-24 --base c57b768` changes only what the original's changelog explains

### Task 25: the original's 0.7.1, the notices of Stamina and Mana   [owner]
Depends on:  24 merged, `upstream/` at 0.7.1
Owns:        as task 24, without `src/shared/contract.ts` and with `tests/preset/` left alone; `tasks/upstream-0.7.1.md` in place of the other
Accepts:     `docs/UPDATING.md`, steps 3, 4 and 6; `git diff cee1a40 HEAD -- upstream/` is what the original changed
Produces:    the notices of Stamina and Mana under a reply, in the original's order (after the wound, before Infamy); every changed line of parts 1 to 6 accounted for in `tasks/upstream-0.7.1.md`, one line for each file of part 7
Shared:      none
Does:        every reader of what `body.turns()` gives goes by its new shape (`wounds`, `meters`), not only the one in `character-bar.ts`: search for them; the patch in `scripts/patches.ts` that takes the rules between two comments of `host-character-state.css` still takes what it means to and no more, and the new rules are treated for what that patch is for; the eight new pictures are in `dist/assets` and are fetched by the address the others use; a notice has its height at once, so that the chat does not jump (0.9.1 in `HANDOFF.md`); reduced motion; the notice coming again after a swipe, a deleted reply, a chat switch and while a reply is written
Does NOT:    change upstream's rules or test them again; push; touch the version numbers; touch the branch `beating-wound`
Done-check:  `scripts/check.sh` PASS; a browser check for the new notices in `tests/inchat/browser.ts`, with their pictures and their order; contracts, if any differ, pinned in a commit of their own; `scripts/check-scope.sh --label task-25 --base cee1a40` changes only what the original's changelog explains

### Task 26: the original's 0.8.0, 0.8.1 and 0.9.0: the Family Tree, the story's own time, phones   [owner]
Depends on:  25 merged, `upstream/` at 0.9.0
Owns:        as task 24, without `src/shared/contract.ts`; `tests/preset/` too; `tasks/upstream-0.9.0.md` in place of the other
Accepts:     `docs/UPDATING.md`, steps 3, 4 and 6; `git diff 12fdf24 HEAD -- upstream/` is what the original changed
Produces:    the three versions as in the original; every changed line of parts 1 to 6 accounted for in `tasks/upstream-0.9.0.md` (`host.css` and `host-buttons.js` rule by rule: ported to where, comes along, or left out because Lumiverse does it or has no such thing), one line for each file of part 7
Shared:      none
Does:        0.8.0: `family.read()` has a new member `asks`, a function: find who calls it in the original, whether it reaches them there and here (the frame, `bridge.ts`), and do as the original does. The question once a story month in the prompt of the backend, asked in two replies and not again
             0.8.1: the date, time and season a reply shows its reader count, also when its hidden update is missing or cut off: the text the core hands to `native-world.js` has to be the whole reply, on the page, in the frame and in the backend alike, also after Lumiverse's own regex scripts and in a group; `world.savedAt` and "what you set by hand holds"; the new sentence [ROLEPLAY FIRST] in every prompt that has trackers
             0.9.0: the page's `phone.css` is in the built page, last of the sheets; its rules by width, height and touch hold in the frame, whose size is the window's. The World State window fills the screen of a phone upright and on its side (the original's FULL_SCREEN; here `isSheet` in `place.ts` asks for the width alone), its place and size from a wider screen kept and not overwritten, no grip and no size there; the phone's back gesture closes it, if Lumiverse does not do that already; the workspace's window likewise. Quick access stays on the screen at every size, also on its side, and scrolls. The new rules of `host.css` and `host-character-state.css` in the shadow roots. What is about SillyTavern's own message box is looked at in Lumiverse before it is left out. Looked at: 320, 360, 390 and 412 wide, upright and on its side, and a tablet
Does NOT:    change upstream's rules or test them again; push; touch the version numbers; change what a wide screen shows
Done-check:  `scripts/check.sh` PASS; tests for what the port wrote, each at the sizes it is about; contracts pinned in a commit of their own, each difference found in the original's diff; `scripts/check-scope.sh --label task-26 --base 12fdf24` changes only what the original's changelog explains

### Review A, B, C: the port beside the original   [read-only, general-purpose, opus]
Not numbered tasks: they change nothing and write `tasks/review-A.md`, `-B.md`, `-C.md` in the main checkout. A: core, compat and backend. B: the chat page. C: workspace, presets, build and shared. They start with batch 1 on the base commit and leave out what tasks 1 to 3 are to add. The orchestrator checks their findings after the merge, and the user picks what is fixed (`/wave`).

---

## Fixtures and stubs
None: the base has working code at every path. Stories for tests: `tests/inchat/story.ts`, `tests/workspace/story.ts`; a whole make-believe Lumiverse: `tests/engine/fake-spindle.ts`.

## Seam checks
- `tests/seams/people-place.seam.ts`: `dock.people` between 1, 2 and 3.
- `tests/seams/presets.seam.ts`: `useRelease({ name })` between 3, 1 and 2.
- `tests/seams/bonds-askers.seam.ts`: `history().askers` between 1 and 2.

## Batches
1. Tasks 1, 2, 3 and 4, and reviews A, B and C beside them. Files are disjoint; heavy runs queue on the check's lock.
2. Task 5.
3. Fix waves: 6 and 7 together, then 8, 9, 10 and 11 one after the other, since each edits `user-session.ts`. Then 12.

## Risks
- A feature missing in the hand-written parts fails no test. Hence the line-by-line account in each report, checked by the verifier and at the merge.
- Several agents wait for one lock. Owners run their own test files while building and the full gate once.
- Reviews A to C read code that tasks 1 to 3 are changing: each finding is checked again on the merged code.
- The lab's model is fake: how well a weak model follows Radiant Rays is for the user to judge.
