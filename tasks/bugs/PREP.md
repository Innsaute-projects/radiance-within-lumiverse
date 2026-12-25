# Preparing the fixes (read this first, in full)

You prepare fixes that other agents build later. You do not build them. The project is /home/innsaute/radiance-within-lumiverse, a port of the SillyTavern extension
"Radiance Within" to Lumiverse (Spindle). Read `CLAUDE.md`, `decisions.md`, `plan.md` (Contracts), `docs/ARCHITECTURE.md` and `tasks/review-list.md`, then the
entries of your findings in `tasks/review-A.md`, `-B.md`, `-C.md`, `tasks/options-server.md`, `tasks/options-page.md`, and T4-1 in `tasks/task-4.report.md`.

- The reviews were written before tasks 1 to 4 were merged. Work on the code as it is now in the main checkout. A finding that is settled by now: say so and stop there.
- The rule of the project: behave exactly like the original (`upstream/`, 0.6.3, never edited). Where the original has the bug too, it is not fixed.
- Lumiverse 1.3.0, read-only: `~/.cache/radiance-within-lumiverse/lumiverse-source`. Check every claim about the host there. The reviewers' scripts: `~/.cache/radiance-within-lumiverse/review-scripts`.

## What to deliver
1. `tasks/bugs/<your group>.md`, with for each finding:
   - **Where:** file and function now.
   - **Cause:** the real one, traced, with the sequence of events. Say what you ran and what you only read.
   - **Repro:** the path of a failing test (below), or steps with real values if a test is not possible without a browser.
   - **Expected:** what the original does.
   - **Fix:** the direct one a later reader would expect, function by function, precise enough to build without asking: new or changed signatures, messages, fields, order of
     effects, what is removed. Name what it could break and who else reads what it changes. No workarounds: if a contract or another group's file has to change, say so.
   - **Tests:** what the regression test and the browser check must show.
   - **Size:** lines, roughly, and the risk.
   Then a section **Files** (every file the group has to edit, and why), **Shared** (state, messages or order of effects it shares with another group), **Contract** (the exact
   change to `plan.md`'s Contracts, if any) and **For the user** (choices that change what a player sees; give a recommendation. Empty is best).
2. Repro tests in `tasks/bugs/repro/<ID>.test.ts` (`bun:test`; import with relative paths, `../../../tests/engine/harness` and so on). Each fails now for the reason
   you give, and says in one comment line what it shows. `tests/engine/harness.ts` and `fake-spindle.ts` are a whole make-believe Lumiverse.

## Limits
- Change nothing else in the repo: no source, no existing test. No git command that changes state. Several agents write here at once, each only its own files.
- The laptop is busy with a long test run: no lab, no browser, no `scripts/check.sh`. Allowed: single repro tests, `scripts/bun.sh test ./tasks/bugs/repro/<ID>.test.ts`, one at a time.
- About 15 minutes. Write the file as you go, the most important finding first, so that nothing is lost if you are stopped. Do not start agents. Do not wait for anything.
- Return at most ten lines: what you found that changes the picture, contract changes, choices for the user, and overlaps with other groups' files.

The other groups: W1 connection and chat switch; W2 saves, settings and the workspace window; W3 backend sessions; W4 prompt and presets; W5 secrets and permissions; W6 simplifications.
