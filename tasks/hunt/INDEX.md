# The bug hunt of 30 December 2026 (D-65)

What the model is sent, and how that follows every change. Port 0.11.0, the original's 0.6.23, Lumiverse `d59e1369`. Every repro named here was run a second time by the orchestrator.
Accounts: `A-state.md`, `B-requests.md`, `C-timing.md`.

**Fixed in 0.11.2 (D-66):** A-H1, B-H3 = C-H2, C-H1, B-H2, B-H4 and two parts of A-H2 (the third is a row in `CHANGES.md`); tests in `tests/engine/hunt.test.ts`.
**For later (user):** A-H3, B-H5, everything of Lumiverse's and of the original's below, and what was not covered.

## In the port
| ID | What goes wrong | Weight | Recommendation |
|---|---|---|---|
| A-H1 | In a group, the instruction for the first reply already counts the message just sent ("1 message ago" for "in the last message"). Our comment and `docs/ARCHITECTURE.md` were wrong about SillyTavern (`group-chats.js`, read in 1.12.0, 1.19.0 and the release) | low to medium: each first reply in a group | fix |
| B-H3 = C-H2 | "Edit and send" without a branch, on a message that another one of the player follows: the state told is that of the end of the chat | low, rare | fix |
| C-H1 | A message sent within 0.3 s of choosing another persona: old text of that persona's own custom blocks stays in the history | low, rare | fix |
| B-H2, B-H4 | Lumiverse changes a stored reply before we clean it (its "HTML tags" filter; its closing of open font tags), so pieces of hidden blocks stay. With the filter on and a Notebook block that was never closed, a secret reaches Impersonate | low; the filter is off by default | fix, one cause |
| A-H2 | "Request update on next reply" outlives leaving the chat and deleting the shown swipe, and is lost by hiding a message | low | fix the last two; the first as a row in CHANGES.md |
| A-H3 | A message queued without a reply is left out of the counts when a reply is asked for later; since 0.11.2 also for the first who answers in a group | low | a row in CHANGES.md |
| B-H5 | A preview in a group is written for whoever spoke last; after a restart for nobody, so the canon events of a card's book are missing in it (orchestrator) | preview only | a row in CHANGES.md |
| B-H6 | Found while fixing B-H4. A reply with an open color tag and its block bare at the end, no comment around it: Lumiverse saves a `</font>` behind the block (`response-processing.ts`), and the trackers do not read the update at all. With the comment the preset asks for it is read. Run with Lumiverse's own code in the make-believe host | low, rare; but the update is lost | **later:** let `toStMessage` set that `</font>` aside |

## Lumiverse's own
| ID | What goes wrong | Recommendation |
|---|---|---|
| C-L1 | A reply stopped or replaced in the moment between the finished prompt and the request can end the whole server. `generate.service.ts`, `raceWithSignal`: with a signal already aborted the promise it was given is left without a handler. 3 of 5 and 1 of 4 aimed runs, also with the extension off; the function alone ends a process each time | pull request |
| B-H1 | With a Context Size set, the request can be larger than it: the history is cut before extensions add to the prompt, and nothing is counted after. SillyTavern counts it (`openai.js`, `populateChatHistory`) | pull request, and a row in CHANGES.md until then |
| C-L2 | Two restarts of an extension at the same instant leave two running: the instruction goes out twice | issue |
| - | Lorebook entries "at depth" count from the end of the whole request; an open `{{` in a message cuts off its rest; post-processing drops pictures of merged messages (read only) | issue, if wanted |

## The original's own (to be tested later)
- A reply that names a tag in its prose, or in its thinking, before the real block loses all updates of that block (`ui/reply-blocks.js`, `locateHiddenBlocks`).
- A hidden block that was never closed, as after a cut reply, stays in the history (`history-filter.js`).
- The first filling of Abilities and Fame is not asked for again when its reply is deleted (`abilities.filled`, `reputation.filled`).
- A new swipe with the very same words keeps the older one's name until the page is loaded again. No effect seen.

## What the clean runs are worth
The first `twin.ts` missed 34 of 37 planted faults: its 435 clean stories proved little. The one here caught 29 of 34 (`lab/hunt/faults.ts`; brought in line with 0.11.2, with three more faults. The two about a deleted swipe need a sequence that random stories seldom have: `tasks/hunt/repro/A-H2.ts` and `tests/engine/hunt.test.ts` show them) and found no further difference in about 2,900 stories of hunter A and 175 fresh ones of the orchestrator.
Hunter C's 1,998 prompts share `toStMessage` and `core.ts` with the port.

## Not covered
A secret in a block that was never closed can still reach Impersonate with a preset that is not ours, when Lumiverse's "HTML tags" filter is on: the port does not read the chat then (seen while fixing B-H2, by reading).
In a story reply, words of an old block can stay when that filter took its tags alone and the block stood bare or the reply has a comment of its own (review of 0.11.2, by reading).
With that filter on, a secret of which every line was changed on the way (macros, a regex script) can still reach Impersonate when it stood bare, when the reply was cut off before its `-->`, or when the reply has a comment of its own. Nothing tells it from the story then; left so on purpose.
"Continue in a new chat" while something is under way; a second extension that changes prompts; Council, memory and cortex summaries; multiplayer; Regenerate in a group; bindings of a preset to a character, persona or connection; slow lines; whether a model follows what it is told.
The make-believe Lumiverse of our tests sends no `CHAT_CHANGED` around replies and knows no "edit and send" (C-timing.md): worth mending with the fixes.
