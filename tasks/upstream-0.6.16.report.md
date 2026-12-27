# The port at the original's 0.6.16 (`a1555ce`, with everything from 0.6.9 on)

Port version 0.6.0 (D-41). All eight versions in one step, not one after the other as `docs/UPDATING.md` says: their changes to the files written by hand are about 280 lines of diff in all, and three of them mend the version before.

**New for players:** see `CHANGELOG.md`.

**What needed work**
- The notices of rivals, Infamy, Fame and quests in `src/frontend/inchat/character-bar.ts`, with Accept and Deny (`answerRival` in `src/frontend/index.ts`), which save from the chat page.
- Font Scale and the persona's description (D-41, `CHANGES.md`).
- `systems.left` for branches (`src/core/core.ts`).
- Our copy of the flicker fix and the gold rules are gone: the original has them since pull request 4.

**Scope** (`tasks/scope/upstream-0.6.16.txt`): 20 areas, all explained by the original's changelog, but for one line of our own: `personaText`. On the chat page the only new thing is the parchment of a quest; the rest moved down by it.

**Checks:** the full run on `95cc4e2` passed (three browsers, real Lumiverse, seams) but for one check of `tests/inchat/browser.ts`, which used a helper before it was made. That file alone was changed after it, and passed whole in all three browsers. No code of the port changed after the full run.

**Review** (`tasks/task-17.verify.txt`): 4 small concerns, 2 mended, 2 kept and written down; none open.

**Still in the original, so also here:** Quick access may close at once on a phone with the keyboard open.

**Not tested:** a real model's replies to the new instructions; a real phone; real Safari.

**Procedure:** the original's speed test "A chat of 300 replies stays fast" failed once in four full runs, on a busy machine; alone it passes.
