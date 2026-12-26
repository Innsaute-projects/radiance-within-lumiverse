# Task 10 report: OS-1, hidden blocks stay out of Lumiverse's memory
- OS-1 fixed. Cause: Lumiverse copies stored replies into its memory, tags removed and text kept. New `src/backend/memory-script.ts` (`FIND`, `keepMemoryScript`); user-session.ts `guardMemory`, `startAgain`, `read`, `settingsPatch`; backend.ts `intercept`; spindle.json and drawer.ts (`regex_scripts`). Test: `tests/engine/memory.test.ts` (the repro moved there, on the fake's `scripts`).
- One global script, placement `memory` only, per account, only while a Radiance Within preset is in use; deleted or off stays so, and an edited pattern is not written over. A page's patch can neither set nor remove `settings.memoryScript` (tested).
- Against the design: the `[` exception is for `World_Update` alone (upstream `accepts`; a Notebook starting with `[` goes); an empty line may end in CRLF; a row already holding today's pattern counts as ours even if the record is older (stopped before saving); `startAgain` retries only a failed try, after waiting for it, so that two never run at once.
## Checks
`scripts/check.sh` PASS. `check-scope --label task-10`: UNCHANGED. No test changed, no contract snapshot line. Removing each of the four call sites or guards fails a test. Pattern at 100,000 characters: under 100 ms.
Lab (task10, 7894/7895, removed): one row after a reply; the host's `applyRegexScripts` with it leaves only the story in `memory` and changes nothing in the four other placements; switched off stays off and single after a restart. The vectorized memory itself was not tried (no embedding endpoint).
## For others
- `dist/` is not committed: rebuild before the push (D-26). After the update an admin has to press Allow for `regex_scripts`; chats already in the memory need "Recompile Memories" once.
- Open, as designed: a preset switched on in an open chat gets the script at the next reply, not at the switch. The search text for memories runs no script.
- My mistake: I ran check-scope under `flock` on the check lock, which it takes itself; it deadlocked and held the lock about 10 minutes before I stopped it and reran.
## CHANGES.md
Row "It asks for nine permissions, …": "nine" -> "ten". Replace the row beginning `With "vectorize chat messages" on, Lumiverse's long-term memory and vector search keep …` by:
| With "vectorize chat messages" on, a regex script of the extension keeps hidden blocks out of Lumiverse's long-term memory. What was stored before stays until you choose "Recompile Memories". Hidden lines of the latest replies still influence which memories are found. | Lumiverse reads the stored replies for it, and lets no extension change the text it searches with. |
## CHANGELOG.md (new bullet)
- Hidden blocks, Notebook secrets too, stay out of Lumiverse's long-term memory. It needs a new permission, which an admin allows once.
## README.md
Permissions table, new row: | `regex_scripts` | Add one regex script that keeps hidden blocks out of Lumiverse's long-term memory |
End of "How it treats your chats", new paragraph: **Lumiverse's long-term memory.** With "Vectorize chat messages" on, Lumiverse copies replies into a memory of its own. Radiance Within adds a regex script, "Radiance Within: hidden blocks stay out of memory", that takes the hidden blocks out of that copy. If you do not want it, switch it off in the Regex Scripts panel; it is not added again, also not when you delete it. For chats that were in the memory before, open **Extras** at the message box and choose **Recompile Memories**, once in each chat. This uses your embedding model again. The script stays when you remove the extension; delete it in the same panel.
"Differences", replace the bullet "Lumiverse's own memory, summaries, …" by: - Lumiverse's own summaries and Council read replies with their hidden blocks, Notebook secrets too.
## docs/ARCHITECTURE.md
File table: | `src/backend/memory-script.ts` | The regex script that keeps hidden blocks out of Lumiverse's memory |
"Hidden blocks": "Three places leave them out" -> "Four places leave them out", and a new bullet: - **Lumiverse's memory**: a regex script in its `memory` placement (`src/backend/memory-script.ts`), made once for each account; `settings.memoryScript` says which row is ours and what was written into it. No other placement is touched.
## Review fixes (tasks/task-10.verify.txt)
1. A block outside a comment no longer runs over `<!--` or another opening of its own name to find an end tag; one that meets either first goes up to there, no further than the first empty line (upstream's `withoutSecretBlocks` stops at the same marks). Test: "a block that was opened and left …". Up to 108,000 characters with 6,000 stray openings: under 10 ms; the earlier worst cases: under 70 ms.
2. A refused try rests until the next start or a permission change (`guardMemory`, `startAgain`). Test: "a refusal is tried once …". Both new tests fail with their fix taken out.
3. "Edited" is the pattern: other changed fields still get a new pattern, and nothing else is written. Said in `keepMemoryScript`'s comment; the README text above promises nothing about editing, so it stands.
`scripts/check.sh` PASS. No lab, as asked; check-scope not rerun (only the pattern and the retry changed).
