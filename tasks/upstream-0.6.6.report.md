# The port at the original's 0.6.6 (`b2a4a23`, with 0.6.5 in it)

Steps 1 to 6 and 8 of `docs/UPDATING.md` are done, and of step 7 the three checks named below. Committed on the branch
`worktree-agent-ac7917f71828cd423`; not merged, not pushed, `baseline` not moved.

## New for players (port version 0.4.0)
- "Join with…" makes two entries that are one person or group into one: Bonds, Family Tree, Fame & Infamy.
- Writing Check takes your own list of tired phrases.
- NPC Relationships: "Your character does not know after all", and since when two people are together.
- Notebook: the clues planted for a truth can be corrected.
- Every tracker reads many more ways of wording a report. The instructions to the AI grew by about 40 tokens.

## What needed work
- One line by hand: `src/workspace/bridge.ts` hands the Writing Check the phrases not saved yet, as `index.js` does. No check had
  noticed it. Its test in `tests/workspace/bridge.test.ts` fails without the fix.
- Contracts pinned again: instructions reworded by the original and the new saved field `writing.own`.
- No patch had to be mended, no new difference for `CHANGES.md`, no new permission.
- Every part of the script's report is accounted for at the end of `tasks/upstream-0.6.6.md`.

## Open questions
None under step 5.

## Checks
- `scripts/check.sh`: first run after step 2 failed in `unit-contracts` only. PASS after the work, and PASS again on the last
  build (version 0.4.0, `dist/` as committed).
- `scripts/check-seams.sh`: PASS.
- `scripts/check-scope.sh --label upstream-0.6.6` against `baseline` (`300516c`): CHANGED 22 areas, all explained by the original's
  changelog: instructions (0.6.5), the field `writing.own`, and the Bonds, Family Tree, NPC Relationships and Writing Check pages
  (0.6.6). Report: `tasks/scope/upstream-0.6.6.txt`.

## Not tested
- `--browsers` and `--e2e`.
- The new controls (joining, the phrase list, making a couple secret, correcting clues) were not clicked through in the port. The
  page comparison only shows that the pages look as the original's.
- No independent review yet.

## Procedure
Where `docs/UPDATING.md` or `scripts/upstream.sh` failed or left a guess.

1. **Files the port replaces are missing from part 1.** `BY_HAND` and step 4 leave out `ui/reply-veil.js` (`veil.ts`),
   `native-active-lore.js` (`backend/lore.ts`) and `next-chat.js` (`frontend/next-chat.ts`); `CHANGES.md`, section 3, names them. A
   change to one would show only in part 7, which the steps do not ask to read. None changed this time.
2. **Step 3, contracts:** `check.sh` shows only the first few lines of the difference (178 items here). To compare each line with the
   original I had to write a script around `differences()`. A `--list` in `contracts.ts` would do it.
3. **Step 3 against the other rules:** `CLAUDE.md` wants an approval line in `tasks/approved-changes/` for a changed snapshot, and
   `contracts.ts` calls `--update` the orchestrator's, after a merge. I went by `UPDATING.md`.
4. **Step 1:** to know whether a version changes files of part 1, one must diff in `~/.cache/radiance-within-lumiverse/original`
   by hand; `upstream.sh` lists commits only. Where to read the changelog before step 2 is not said either.
5. **Step 4:** "every changed line" does not say what to write for part 7 (about 2400 lines); I wrote it by file. Part 4 of the
   script's report finds only "SillyTavern", "browser" and "Prompt Manager", so sentences about files or places need reading all
   new text by hand, and nothing lists it.
6. **Step 7:** does not say that `tasks/scope/<label>` is to be committed (earlier ones were). A check that waits for the lock can
   outlast a ten-minute command limit (my first: 11.5 minutes); the step does not mention `park.sh`.
7. **Step 7 and the tag:** the scope check means something only if `baseline` stands on the previous version. At the start it stood
   before 0.6.4. Step 8 moves it on a branch that the owner has not merged yet; `HANDOFF.md` says after the merge.
8. **Step 8:** no rule for the port's new version number (I took 0.4.0, as 0.3.0 went with 0.6.4). It changes the version and `dist/`
   after the last check of step 7; I ran `check.sh` once more. "`dist/` built and committed" differs from `CLAUDE.md`, which leaves
   `dist/` to the orchestrator, and nothing says to leave the `dist/` of step 3 out until then.
9. **Step 8 leaves out** `HANDOFF.md` and `tasks/outside-bugs.md`, which still name 0.6.4 as the newest. I did not touch them.
10. **`upstream.sh`** also rewrites the version in `CLAUDE.md`, the project's instructions, which an agent may not otherwise be
    allowed to edit. The step does not mention it.

## Upstream bugs
None new. The five in `docs/UPSTREAM-BUGS.md` are in files or functions that 0.6.6 leaves as they were.
