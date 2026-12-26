# Task 7 report (wave 1/B): covered text and the bars

## Per finding (all fixed; tests are in tests/inchat/browser.ts, each failed before its fix)
- **B-3 fixed.** Cause: the teardown reused `uncover`, which puts the covered text back. `veil.ts`: new `leave(area)`, used by
  the teardown: hidden boxes are removed (a React-made one gets its `display` back), the text stays off. Test: "taken off the page, it leaves what was covered off".
- **B-3, second cause found (fixed, beyond the design).** `away` could record one box twice (emptied again by a trailing line break),
  the second time as `was: 'none'`, so a React-made box stayed hidden for good, also after a re-cover (`uncover`). `away` now skips
  a hidden box. Same test (the wrapper around the paragraphs; it failed with the design's fix alone).
- **B-6 fixed.** Cause: the new message is not in `chat` until it has text. `character-bar.ts` (`begun`, `sync`, `list.onChange`):
  it counts as the newest once words of it stand on the page. Test: the added step of "no bar while a reply is written".
- **OP-3 fixed.** `drawer.ts`: `SPINDLE_PERMISSION_CHANGED` of this extension asks again. Test: "the list of what is not allowed follows by itself".
  No words for `regex_scripts` (task 10's).

## Checks
`scripts/check.sh` PASS (typecheck, build, upstream, units, browser). `scripts/check-scope.sh --label task-7`: UNCHANGED.
No old test changed its expectation. No `--e2e` or lab run (not in the done-check).

## Texts
CHANGES.md: none. README.md: none. docs/ARCHITECTURE.md: none.

## Assumptions and open issues
- Not seen in a real Lumiverse: the React case of B-3 (the stand-in fakes the React mark) and B-6 with a real staged row.
- B-6: a row of the new reply that is scrolled out of the virtual list before its first words leaves the bar before it open until it is mounted.
- As the design says, Lumiverse itself draws whole blocks outside comments again once the extension is off.
- `dist/` is not committed.
## Review defect 2 (fixed): extension stopped and started again on the same page
- Cause: the new veil looked for a block already gone from the page and could hide the story behind it. `veil.ts`: `leave` keeps the shown text on the element, `cover` returns while it is unchanged. New check "stopped and started again on the same page, ..." (failed before; needs 12+ letters before the block).
- check.sh PASS. Earlier runs failed outside my change: time limits under load (vault.test.ts, upstream "slow filter"); and `tests/engine/sessions.test.ts:127` is flaky: `not.toContain('u1')` also matches a random page id (not in my Owns).
