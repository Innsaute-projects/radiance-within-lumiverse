# Task 2 progress
Plan: readers (colors, people, type) -> character-bar (0.6.3 rules, panel()) -> world-panel (tab, switch, focus) -> styles -> index wiring -> unit + browser checks -> one real-Lumiverse check -> screenshots by a helper -> check, e2e, report.
Findings: the port hid the bar of a finished reply while the next one is awaited after it (groups, empty send); upstream does not (`finished`). Fixed with the same rule.
Done: all code in src/frontend; unit tests; new checks in tests/inchat/browser.ts (7) and real.ts (1).
Next: nothing; built and committed, waiting for the review.

## Round 2 (review: 4 concerns; contract v2 in the main plan.md)
Plan:
- contract.ts: `writing?` in rw:generating, `running?` in Snapshot. backend.ts passes backgroundSwipe. user-session.ts works out `writing` (target id; background: null; continue: last reply of the mirror, told anew when the mirror changes). view-core.ts keeps snapshot.running and tells 'generating' on any change.
- readers.ts: follow snapshot.running, no onBackendMessage; hold only at a reply's start and while docked (upstream replyStarting/setDock); drop when the dock goes off. `people(starting)`: a reply that goes on counts only while held.
- character-bar.ts: no `before`/`writingIndex`; the bar is missing on `running.writing`. veil.ts line 126 has the same guess: use `running.writing`.
- world-frame.ts: not docked and generating: no redraw (upstream `later`), except for a settings change.
- inchat.css: `.radiance-cstate:not(.is-tab)`.
- tests: stand-in sends what the backend sends; new tests/engine/writing.test.ts; browser.ts and real.ts updated. TSV lines for the contract snapshots.
Done: round 2 committed, waiting for the re-check.
