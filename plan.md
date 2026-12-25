# Plan: Radiance Within port, from 0.4.2 to 0.6.3, then a review of the port

The groundwork is in the base commit: `upstream/` is 0.6.3, the build and all tests pass on it, the third preset is shipped by
`src/backend/preset.ts`. What is left is what the port wrote by hand beside the original's `index.js`, `host-buttons.js`,
`host-character-state.js`, `host-dock.js` and `release-runtime.js`: those files changed, and no test fails for a part that is missing.

See every change of the original with `git diff ab254ed HEAD -- upstream/<file>`.

## Contracts (version 3)
Agents never change this section. The orchestrator may add to it (a new optional field, a new function) and bumps the version. Changing or removing an existing item needs the user's explicit yes first.

### Function signatures
- `core.dock(): { on: boolean; size: number; side: 'left' | 'right'; people: 'reply' | 'window' }`, `core.setDock(patch): boolean`. As upstream's `dockSettings`.
- `core.services.palette.speakers(): ((name: string) => string | null) | null`: upstream's; the same function until a color changes.
- `core.services.bonds.history(): { fields, at, askers(index: number): string[] } | null`: `askers` names who gave a quest still open after message `index`. The core hands the quests' `askers` to `attachBonds`, as upstream's `index.js` does.
- `bars.panel(): { here: string; all: string } | null` (what `attachCharacterBars` returns gains it), as upstream's `attachCharacterState().panel`: null while the bars stand under the replies; empty strings when no reply is finished yet.
- `client.call('useRelease', { restore?: boolean; name?: string })`: `name` is one of upstream's `releaseNames`; without it, the default. Unchanged in `src/shared/contract.ts`.

- (v2) `rw:generating` gains `writing?: string | null`: the `lumiId` of the message the reply is written into; null when that is none a page shows as unfinished (a swipe made in the background). For a new reply it is the staged message, which `rw:messages` leaves out until it has text. `Snapshot` gains `running?: { type: string; writing: string | null }`, there while `generating` is true. A page goes by these and guesses nothing.

- (v3) `ChatContext.presetBound?: boolean`: Lumiverse chose the preset by a binding (chat, persona, character or connection), from the `source` of `presets.getActive()`. Absent when that was not asked.

### State shape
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

## Risks
- A feature missing in the hand-written parts fails no test. Hence the line-by-line account in each report, checked by the verifier and at the merge.
- Several agents wait for one lock. Owners run their own test files while building and the full gate once.
- Reviews A to C read code that tasks 1 to 3 are changing: each finding is checked again on the merged code.
- The lab's model is fake: how well a weak model follows Radiant Rays is for the user to judge.
