# Task 1: core and backend

**Approach.** Read every changed line of `index.js`, `chat-branch.js`, `preferences.js`, `host-state.js` (unchanged) and `native-*.js`, ported what `core.ts` writes by hand, then looked for anything new the services read from their host.

**Built**
- `src/core/core.ts`: `keepStarts` for a branch, `withStarts` for a save without a chat and a save while sharing, `askers` for Bonds. Order and failure paths as upstream. The backend, its dry run and both views build this one core.
- `src/compat/messages.ts`: a picture that Lumiverse's image generation posts as a message gets `inline_image: false`, as SillyTavern marks one. Without it `isWrittenReply` took it for the newest reply.
- `src/backend/{backend,user-session,chat-session}.ts`: character thoughts are asked for in the words of the preset in use. It was always Holo Alpha 1's; Radiant Rays has its own.
- `tests/engine/bonds.test.ts`: 8 tests.

**`upstream/index.js`, every changed line**
| Change | Here |
|---|---|
| imports `keepStarts`, `withStarts`; `freshState`; `setItem` home and shared (`shared`, also in `sharedTexts`) | ported |
| `attachBonds({ askers })` | ported |
| turning sharing on | unchanged upstream: it calls neither function there, so nothing to port |
| `peopleInWindow`; `setDock` redraws buttons and Character State; `readColors`, `readPeople`; `palette` and `inWindow` for Character State | the page: task 2. `core.setDock` stores `people` and every page hears `settings` |
| `windowOf`, `dismiss`, `notifyFrame`, "The workspace could not load" | the workspace window: task 3 |

**The other files**
- `preferences.js`, `chat-branch.js` (`familyTree.before`, `npcRelations.before`, `bonds.base`, `bonds.standing` go along), `native-abilities`, `-family`, `-notebook`, `-quests`, `-relations`, `-reputation`, `-rivals`, `-seeds`, `-world`: come along by themselves; no caller has to pass anything new.
- `native-bonds.js`: takes `askers` (ported). `native-dialogue.js`: `speakers()` comes along. `native-scene.js`: `thoughts(message, speaker)` is for task 2.
- Audit: no new event, prompt slot or context field. New message fields: `extra.inline_image` (above). `extra.type` was there.

**Checks.** `scripts/check.sh` PASS (all groups). Each change was taken out in turn and a test failed for it, except the words by preset, whose test looks for both presets' texts. No existing test or snapshot changed.
**Scope.** UNCHANGED (`tasks/scope/task-1.txt`): its story has no old chat, open quest, picture or Radiant Rays.
**Assumptions.** (1) In the original the words for thoughts follow the version chosen on the Preset page; here that choice is a preset, so they follow the preset. (2) A picture message is known by the name `ImageGen` and `extra.image_gen`, as `image-gen.service.ts` writes it.
**For others.** `bonds.history().askers(index)` gives names; `history().at(i)` holds people met in passing too, so the page leaves them out with `setAside`. `dist/backend.js` now also holds the Radiant Rays engine file (132 KB).
**Upstream bugs:** with Radiant Rays imported as a fixed preset, thoughts are still asked for in the words of Dev mode's version (`index.js` 523, `live-assembly.js` `innerChatter`). To see it: leave Holo Alpha 1 in use in Dev mode, select the imported Radiant Rays V3.4, put Character thoughts among the blocks, send a message: the prompt says "Protect mysteries in freely chosen thoughts", which is Holo's.
**Keepalive:** the waits themselves were right, `park.sh run` included (6b2ea625683c6efb, 22:51 to 23:12). Three wakes were for older ids. `hold.sh` (lines 17 to 20) takes the first registered id that is not cleared, not the one in `parked <id>`: 6b2ea09722ad47d4 (plan.md, met while I still worked) woke me when I parked on 6b2ea3f600d33ce1, whose DONE woke me on 6b2ea42a50e85738, whose DONE woke me on 6b2ea625683c6efb (22:51). The wake line names the condition, not the id, and nothing says how to drop a wait. With DONE twice came "[handback-send-enforce] Call SubagentHandback now", once while the job still ran; SKILL.md covers that for TICK only.
