# Task 9 report: wave 3, the prompt and the presets (W4, D-18)
## Per finding (all fixed)
- C-2 fixed. Cause: the check looked only at system messages, and the instruction stayed system with "Use system prompt" off. preset.ts `sentAs`, `checkRequest`; chat-session.ts `prompt`, `write`. Tests: prompt.test.ts, "without them nothing is missing".
- C-6 fixed. Cause: a profile's block switches were not read. user-session.ts `blockStates`, `checkRequest`. Tests: prompt.test.ts, the two profile tests.
- C-7 fixed. Cause: `characterTagTrigger` was not compared. preset.ts `fingerprint`. Test: preset.test.ts "a limit to some characters counts".
- A-3 fixed. Cause: only `{{user}}` and `{{char}}` were filled. compat/context.ts `substituteParams`, `storyInstructions`; user-session.ts `macros`, `closed`; chat-session.ts `write`. Tests: prompt.test.ts "macros in custom blocks".
- C-9 and D-18 fixed. Cause: the preset's `jailbreak` block is an empty text in Lumiverse, so the card's text went to the very end. preset.ts `MARKERS`, `fingerprint`, `install`, `bringUpToDate`. Tests: preset.test.ts.
## Against the design
`macros` gives the text back without a call when every `{{` is an open one: Lumiverse leaves `\{\{` standing in a text with no macro. The upgrade of an old copy changes `marker` and `isLocked` only, so the block keeps whatever else it has.
## Checks
`scripts/check.sh --e2e` PASS (e2e-full, e2e-groups, e2e-inchat 1 and 2). One test was added to after that run (below); `scripts/check.sh` PASS again with it.
Real Lumiverse, new in full.ts: macros and open brace, order chat / card / planning, no system messages, a chat profile with Dialogue Colors off, upgrade of an old copy. Lumiverse's preset editor saves the preset and it stays unedited.
Old tests changed: preset.test.ts marker list (`jailbreak` -> `post_history_instructions`, D-13). Repros moved into tests/engine/prompt.test.ts (+ prompt-table.ts) and tests/preset/preset.test.ts.
Contract snapshots: one block in each of the three presets, tasks/approved-changes/task-9.tsv (D-13). ## Scope
`check-scope --label task-9`: three areas, `preset` of each release, 2 lines came and 2 went: the one Post-History block (C-9, D-13). No prompt, message or saved file changed.
Assumption: a lab of my own (task9, ports 7890/7891, removed) to try the new checks.
## Asked for after the start (C-9, from the user)
An older copy that was also edited: "Use this preset" selects it, says it was edited and writes nothing; the Restore of the banner gives the shipped version, the Post-History block in the old one's place with its id, the edited text back, samplers and custom body untouched (installPreset writes no connection), and it no longer counts as edited. All of it held: no change to the source. Test: preset.test.ts "an edited older copy stays as it is, and a restore brings it to the version shipped now".
## CHANGES.md
Section 1, the preset row, replace with: | The three presets are Lumiverse (Loom) presets. They are converted the way Lumiverse itself imports a SillyTavern preset, except for one block: a character card's post-history instructions stand right after the chat, as in SillyTavern. | Lumiverse has no Chat Completion presets. |
"What the model is sent", new rows:
| A variable set in a custom block (`{{setvar}}`, `{{setgvar}}`) holds only inside that instruction, and `{{getvar}}` finds nothing set elsewhere. `{{getgvar}}` and `{{getchatvar}}` read saved ones. | Lumiverse fills an extension's macros in an environment it throws away. |
| `{{time}}` and `{{date}}` are the server's, in 24 hours; `{{isotime}}` is a full date and time, `{{datetimeformat …}}` does not take SillyTavern's patterns, `{{random::1::6}}` is any number from 1 to 6, `{{pick}}` can change with each reply, `{{roll:6}}` gives 0 (write `1d6`), and `{{idle_duration}}` counts from the reply being written. | These are Lumiverse's macros. |
| `{{persona}}` and pronouns are the selected persona's, also when one generation names another. `{{groupNotMuted}}` is empty. | Lumiverse is not told either. |
## README.md
Nothing.
## docs/ARCHITECTURE.md, "Prompt injection"
After the paragraph "SillyTavern joins all slots ...": Macros in the instruction are filled as SillyTavern fills them, over the whole text and before the secret filter: first the names and last messages, which the port knows better (compat `substituteParams`), then the rest by Lumiverse's `macros.resolve`, with open `{{` escaped. With "Use system prompt" off Lumiverse has turned its system messages into user ones already; the instruction is turned after upstream's listeners have seen it (`sentAs`).
Replace the last paragraph of that section with: After each story request upstream's `inspectMessages` checks that the preset's sections are all in it, as Lumiverse sends them: trimmed, with the switches of a profile (`blockStates`) over the preset's and in the role system messages go with. `releaseStatus` tells the result.
## Keepalive
`park.sh run` for the lab runs and the final run, `until` for the helper.
## Review fixes (tasks/task-9.verify.txt)
1. A failed upgrade of an older copy logs a warning and answers `selected` (preset.ts `bringUpToDate`); Restore still fails openly. Test: preset.test.ts "cannot be written is still used".
2. `storyInstructions` gives its slots' texts, each filled on its own; `macros` closes each before joining. Only caller: chat-session.ts `write`. Tests: prompt.test.ts, the two "braces" tests. Limit: all custom blocks share one slot (`reply-panels`), so an open `{{` in one can still pair with a `}}` in a later custom block.
3. `macros` gets the generation's signal; Stop ends the waiting. Test: "Stop ends the waiting for macros".
4. Changed with the orchestrator's yes: the switches are asked beside `presetOf`, the reply never waits, and `checkWhenKnown` checks a copy of the request when the answer comes. As first worded the check would have been skipped on nearly every reply. Nothing is said or stored for a stopped reply (`UserSession.finished` clears `request` at once), a disposed chat, a newer reply or another preset. Tests: five in prompt.test.ts, from "the switches are those the request was built from" on.
`scripts/check.sh` PASS; no `--e2e` after these (orchestrator, after the merge).
For docs/ARCHITECTURE.md, after the replaced last paragraph: The switches of a profile are asked for before the request is built and the reply does not wait for them: the check is made when the answer comes.
