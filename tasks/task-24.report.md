# Task 24: the original's 0.7.0, the rooms of the Building Layout

**Approach:** upstream's `attachRooms` in the core, its records to the bridge and to the World State window's layout; the rest is the original's code, which runs as it is. Every changed line: `tasks/upstream-0.7.0.md`, "What became of each part".

**Built:** `core.ts`, `contract.ts` (`services.rooms`), `bridge.ts` (`readRooms`), `inchat/readers.ts` (`rooms`, held while a reply is written), `inchat/world-panel.ts` (the new view and zoom buttons keep the focus, as in upstream's `host-buttons.js`). `<Room_Update>` is hidden everywhere through upstream's lists, no change needed.

**Checks:** `scripts/check.sh` PASS (with `CHROME=/opt/pw-browsers/chromium`). Not run: `--e2e`, `--browsers` (yours). Looked at the window and dock at 1440x900 and the window at 390x844; the workspace page is compared with the original's by `browser-workspace`.
**Tests:** new `tests/engine/rooms.test.ts` and one check in `tests/inchat/browser.ts`; extended `next-chat.test.ts` (fails without the rooms), `bridge.test.ts`, `workspace/story.ts`.
Changed old test: `build.test.ts`, page limit 2.9 -> 3.2 MB (now 3.17; the original's new drawings, as at 0.12.0). The next rounds may need it raised again.
**Contracts:** pinned in `a18d267`, additions only (rooms prompt, `buildingLayout.rooms`/`absorbed`); no approval lines needed.

**Scope** (`tasks/scope/task-24.txt`, 18 areas, all from the changelog's Building Layout overhaul):
- 7 `prompt_*`: the `[ROOMS: …]` instruction, lines added only.
- 3 `saved_*`, 3 `message_*`: the two new saved fields.
- 2 `World_State_window_*_Building_Layout`, 2 `workspace_*_layout`: the new plan, view switch and room card.

**For `CHANGELOG.md` (0.14.0),** word for word:
> Moved to Radiance Within 0.7.0, from 0.6.25. Its own words are in `upstream/CHANGELOG.md`.
>
> - **The Building Layout is overhauled.** Every room gets its own size, shape, furniture and story from the roleplay and keeps up with it; there is ground around the building, and the plan opens on your room.
> - **The AI describes each room once, in hidden lines of its reply,** and is shown the room the scene is in. No extra requests are made.
> - **"Continue in a new chat"** takes the rooms along.
>
> The instruction is about 600 tokens, plus 200 to 400 for the current room. It is not sent while the Building Layout, the World State or its Location is off.

`CHANGES.md`: no new difference. Its counts are yours to redo (`scripts/used.ts`).
**Assumptions:** the page limit above. **Open issues:** none. **Upstream bugs:** none found. **Note:** no `helper`/`builder` tool was available to me, so I did the browser look myself.
