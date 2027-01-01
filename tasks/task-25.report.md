# Task 25: the original's 0.7.1, the notices of Stamina and Mana
**Approach:** only `noticesOf` was written by hand; the notices, their wordings, rules and pictures are upstream's and run as they are.
**Built:** `character-bar.ts` draws `renderMeterNotices` after the wound and before Infamy, and reads the new `{ wounds, meters }` of `body.turns()` (its only reader in `src/`). With `upstream/` alone it threw in `noticesOf` for any chat with a wound or a spent meter. `patches.ts`: the range between the two comments now holds the wound's and the meters' rules, and no other notice's; `#chat .last_mes` and `#chat` come out of both (only comment and name of the range changed). The 8 pictures reach `dist/assets` and `assets.url` by themselves. Every line accounted for in `tasks/upstream-0.7.1.md`.
**Checks:** `scripts/check.sh` PASS (Chrome). New in `tests/inchat/browser.ts`: order, all 8 looks with their pictures, same height before and after the pictures arrive, what moves (newest only), reduced motion, scroll away, swipe, delete, chat switch, reply being written, regenerate, the switch off, a phone. New in `tests/workspace/patches.test.ts`: no rule of the sheet still asks for `#chat` or `.last_mes`. Screenshots looked at (1440 and 390).
**Tests changed (D-72, upstream 0.7.1):** `engine/backend.test.ts` reads `turns().wounds`. `inchat/browser.ts`: the story's own "Stamina: 60/100" now has a notice under `m5`, with its 3 pictures; the all-notices reply (`TOLD`, `ALL`) has Stamina and Mana too.
**Contracts:** none differ; no approval lines.
**Scope** (`--base cee1a40`, 6 areas, `tasks/scope/task-25.txt`): `chat_{desktop,phone}_{page,Character_State}`: the Stamina notice under the story's 60/100 reply and what moves down for it. `workspace_{desktop,phone}_body`: the longer words of the "Body State notices" switch. Both are in upstream's 0.7.1 changelog.
**For `CHANGELOG.md` (0.15.0),** word for word:
> Moved to Radiance Within 0.7.1, from 0.7.0. Its own words are in `upstream/CHANGELOG.md`.
>
> - **Stamina and Mana have notices of their own** under a reply, as either falls to 60, 30 and 10 percent and when it is full again. The switch "Body State notices" turns them off too. They cost no tokens.
> - **A repair:** in a room upstairs, "a door to the upstairs hallway" no longer gives the building one more floor on the plan.

**For `CHANGES.md`** (no new difference; two lines to widen): "The pictures of the Body State notices are" -> "The pictures of the Body State, Stamina and Mana notices are"; "What moves in a Body State notice moves" -> "What moves in a Body State, Stamina or Mana notice moves". Counts: `scripts/used.ts`.
**Assumptions:** the light around the lungs and crystal reaches about 12px past the notice, as upstream draws it (the heart's does too); on the stand-in phone page the chat gets no sideways scroll.
**Open issues:** not seen in a real Lumiverse, Firefox or WebKit (the orchestrator's runs). Optional, `lab/` is not mine: `lab/try` could get a `!stamina` / `!mana` command. **Upstream bugs:** none found. **Note:** no `helper`/`builder` tool, so I looked at the pages myself.
