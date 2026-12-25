# Task 2 progress
Plan: readers (colors, people, type) -> character-bar (0.6.3 rules, panel()) -> world-panel (tab, switch, focus) -> styles -> index wiring -> unit + browser checks -> one real-Lumiverse check -> screenshots by a helper -> check, e2e, report.
Findings: the port hid the bar of a finished reply while the next one is awaited after it (groups, empty send); upstream does not (`finished`). Fixed with the same rule.
Done: all code in src/frontend; unit tests; new checks in tests/inchat/browser.ts (7) and real.ts (1).
Next: nothing; built and committed, waiting for the review.
