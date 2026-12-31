# The port at the original's 0.6.24 (`fa18a86`) and 0.6.25 (`b2abeb1`)

Port versions 0.12.0 and 0.13.0 (D-68), 31 December, made one after the other in the local `main`. Pushed the same day (D-71).

**New for players:** see `CHANGELOG.md`. 0.12.0: Fame & Infamy tells good deeds from bad ones, standing with organizations, the whole world, fading names, nicknames. 0.13.0: every tracker in English.

**What needed work,** all of it in 0.12.0:
- Fame now looks up in the lorebooks what an organization is. The original's reader says nothing when nobody tells it which books are on; the core tells it now, as it does for Planted Seeds.
- What it found is shown in "What the AI receives" on the page. Here the backend reads the books, so the workspace asks it (`groupLore`, Contracts version 8).
- An extraordinary deed is saved in words that older versions can read (`src/backend/files.ts`).
- A changed permission counts as changed lorebooks. Before, books that were allowed only later stayed "says nothing" for Fame.

0.13.0 needed no change in `src/`. The account of every part: `tasks/upstream-0.6.24.md`, `tasks/upstream-0.6.25.md`.

**What differs from the original:** nothing new that a player notices.

**Checks.** The full run (three browsers, real Lumiverse at the pinned commit) passed on `5d364f0`, 0.13.0, and `scripts/check-seams.sh` too. On `827ea8f`, 0.12.0, it failed in one test in WebKit: the test counted one coming to rest once for every animation that ended in the same slow frame. Shown by holding the page for four seconds: it failed in all three browsers, and passes in all three with the count mended. 0.12.0 as repaired (`b87d825`) had no full run of its own; its code is in 0.13.0. Scope: ten areas each, the prompts and the page of Fame & Infamy, the prompts and the Settings page (`tasks/scope/`), all explained by the original's changelog.

**Review** (the verifier, `tasks/task-23.verify.txt`): two concerns with 0.12.0, a number in `CHANGES.md` and the permission above, both mended; none after that.

**Not tested:** a real phone; real Safari; how well a model follows the new lines.

**Where the steps failed:** they did not. As with 0.6.23, "by hand" named `index.js` alone, and the new `native-group-lore.js` was the larger part of the work.
