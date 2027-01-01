# Task 26: the original's 0.8.0, 0.8.1 and 0.9.0

**Approach.** 0.8.x runs as the original's own code; tests show what the port has to show. 0.9.0's rules for a phone's screen are ported into the port's windows, with upstream's `FULL_SCREEN`. Every part: `tasks/upstream-0.9.0.md`.

**Built.** World State window: full screen on a phone upright and on its side (the place and size from a wider screen kept; opened from the drawer it is Lumiverse's pop-up), closed by the back gesture (`CloseWatcher`; Lumiverse handles none). Quick access stays on the screen and scrolls. Workspace window: full screen at the same sizes. One patch takes out `host.css`'s full-screen `!important` rule, which would break the window inside Lumiverse's widget.

**Checks.** `scripts/check.sh` PASS (typecheck, unit and Chrome browser groups; not `--browsers`, not `--e2e`). Screens looked at in the fake Lumiverse: 320, 360, 390, 412 wide, on their side, a tablet. Contracts: pinned in `9cdb43a`, 0 different lines, all from the original. No real phone.
**Tests added:** `tests/engine/story-time.test.ts`; phone checks in `tests/inchat/browser.ts` and `tests/workspace/browser.ts`; `phone.css` last in `build.test.ts`.
**Tests changed:** `build.test.ts` page limit 3.2 to 3.4 MB (the original's 0.8/0.9 pages; 3.22 now); `next-chat.test.ts` sets aside "It was saved after the chat's last reply" in the new chat, as the original's own `next-chat.test.mjs` does.

**Scope** (32 areas against `12fdf24`, `tasks/scope/task-26.txt`): prompts = 0.8.0 monthly question and fields, 0.8.1 date/season/time, ROLEPLAY FIRST; `workspace_desktop_family` = 0.8.0 cards; `workspace_desktop_world` = 0.8.1 "date, time and season already count"; `workspace_phone_*` = 0.9.0 `phone.css` and the window without border; `chat_phone_page` and `chat_phone_Character_State` = 0.9.0 bonds choices in one line, smaller; `World_State_window_*` = 0.9.0 `world-live.css` (a phase in the story's own words takes the room, also wide; the phone's narrow layout). No wide screen changes but the original's content.

**Assumptions.** The menu stays anchored from the bottom (only SillyTavern's page has no height on a phone). The `#leftSendForm` rules are left out: at those widths the buttons are in the Extras menu.
**Not done:** no helper or builder (no tool for it here). The real-Lumiverse test was not run.

**Upstream bugs:** the Family Tree's "What the AI receives" leaves out the monthly question and what a character is near: `family.read().asks` is a function, and `host-state.js` `readFamily` passes the reading through JSON (`family-tree.js`, `host.asks?.(view)`). To see it: a story month after a made character was last looked at, open that view. Same in the port.

**For the docs (orchestrator's).** CHANGELOG, after "Moved to Radiance Within 0.9.0, from 0.7.1. Its own words are in `upstream/CHANGELOG.md`.":
- **The Family Tree follows the story:** cards in sections, lasting changes written down by themselves, a look once a story month, death and divorce. **The date, season and time are told by every reply,** and one the reply shows you counts. The chat outweighs every record.
- **Phones:** the World State window and the workspace fill the screen, upright and on its side; the back gesture closes them; menus, pages and notices fit screens from 320 pixels.
Token cost: as the original's changelog says. CHANGES.md line 39: "On a phone held upright, World State and Quick access are in the Extras menu." Line 40: "fills the screen on a phone, upright or on its side (opened from the drawer there, it is a pop-up)". `docs/UPSTREAM-BUGS.md`: the bug above. ARCHITECTURE: nothing.

**After the review (its four concerns, all mended; each new check in `tests/inchat/browser.ts` failed before):**
- A window hidden with Lumiverse's "Hide" no longer hears the back gesture, and does again when shown (`world-window.ts`, a `ResizeObserver` on its root).
- The gesture asks `isSheet`, as the window does: also a sheet by the "UI scale" alone has it.
- The drawer's pop-up is laid out anew at a resize, and on a phone asks for a height that does both ways.
- Quick access covers its button rather than leave the view (long draft, keyboard). The accounting says so.
Full `scripts/check.sh` PASS and check-scope again (32 areas, same) on that commit. The fake Lumiverse got a UI scale (`host.scale`).
CHANGES.md: line 40 above already says the drawer's pop-up on a phone; it follows the phone as it turns, so nothing more is needed.
