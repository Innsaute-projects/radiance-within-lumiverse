# Task 5 progress
Plan: 1 setup.sh installs Firefox and WebKit into $RW_TOOLS/browsers; 2 lab/config.ts `launch()` chooses by BROWSER; 3 both browser files use it; 4 run and sort failures; 5 check.sh --browsers, and groups/two-users in --e2e (4th lab, at most 3 at once), known: lines shown in PASS; 6 report.
Done: read everything.
1 done (WebKit starts without root), 2, 3 done.
Next: 4.
Firefox: both files All passed (really Firefox, checked). WebKit: 5 failures to sort: "every page reads as the original" x3 (preset), "the fixed presets can be downloaded" (underscores in the name), inchat "bars follow the story" (swipe?). Logs /tmp/claude-1000/s/175805990614/scratchpad/wk-*.log
Sorted: WebKit's five are all the test browser, none ours: innerText drops the space where a line wraps before an inline-block; Playwright's WebKit puts _ for spaces in download names (both seen on a bare page); "bars follow the story" was a late animation frame under load (362/723 ms; the bar came right after).
Next: handle those three for WebKit only, printed as `exception:` lines; then check.sh (--browsers; e2e: groups then two-users in lab 3 AFTER one of the three is free), shows known:/exception: in PASS.
Next: test check.sh --browsers, --e2e. Pool of three labs written (in_lab).
check --browsers: all 18 browser groups pass; unit fails only on the contract of presets, fixed on main in b0d1b2d: asked main to bring it here (uncommitted work, none of its files). Next: --e2e, then full --browsers again, commit, report.
Worktree is on b0d1b2d (review base). Running: check --e2e tests/preset, park id 6b2ec2d0065a44c7, log /tmp/claude-1000/s/175805990614/scratchpad/e2e.log
e2e run 1: full, inchat pass; e2e-groups failed twice over: groups.ts D-9 (drawer tab, no second try) and everything after it; two-users.ts: page hears "Runtime exited SIGTERM" as Lumiverse goes down. Both files are task 4's: asked main. Screenshots compared (helper): only the quick menu's blur is missing in FF/WK, on a bare page too: the test builds do not paint backdrop-filter.
main allowed both edits (done). check --browsers was running while I edited (check.sh is read as it runs!): rerun all.

Full run: all pass but webkit-workspace-1 'another preset is chosen elsewhere without a chat' (last step, Default: active row stays 30 s). Investigating a race.
Cause proven: the stage's late confirmation (150 ms) in the test, not the port; fixed in browser.ts. Rerun: check --browsers full, then commit/report.
All done: check --browsers PASS, e2e groups passed, scope UNCHANGED against b0d1b2d. Committed; next is only the review.
