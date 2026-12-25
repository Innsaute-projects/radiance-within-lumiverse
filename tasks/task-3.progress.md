# Task 3 progress
Plan:
1. Preset card: patches in story-panels.js (`choices`), button -> `release:use` with data-name; main.js passes the name; host-state.js useRelease hands `name` on; sizes and token counts computed at build time (scripts/build-workspace.ts); popover sizes follow the preset in use.
2. workspace-window useRelease waits for the chosen name, not just presetActive. install(): without a name, the release in use (upstream useRelease does so).
3. SillyTavern words sweep, setDock redraw, "could not load".
4. Tests (preset, bridge, browser), account of every changed upstream line, report.
Done: base fixed by orchestrator, setup, read everything.
Done 2: patches.ts, build-workspace.ts (presetSummaries), messages.ts, boot.ts, bridge.ts, workspace-window.ts, preset.ts written; typecheck clean.
Next: nothing; committed and reported. Last: check PASS, e2e PASS, scope only the Preset page.
TOO_LARGE wording: allowed by main and done (contract.ts + patch + test).

Round 2 (review concerns 1-3): 1 stale Preset page, 2 two quick choices, 3 bound preset words. Tests each, full check, report round 2, commit, built.
Round 2 code and tests written; running with/without fixes (scratchpad r2.log), then full check, report round 2, commit, built.
Round 2: presetBound (D-12) added and used; tests/preset/bound.test.ts. Next: full check + real server (scratchpad r2b.sh, log r3.log), update report round 2 (presetBound replaces the inference), commit, built.
Round 2 done: check PASS, committed.
