# The port at the original's 0.7.1 (`1807898`)

Port version 0.15.0 (D-72), 1 January, cloud session, pushed to `main` as `12fdf24` (D-73): task 25, built by a task-owner.

**New for players:** see `CHANGELOG.md`: notices for Stamina and Mana.

**What needed work:** one line. `body.turns()` gives `{ wounds, meters }` now; without the change the notices of any chat with a wound or a spent meter would have failed. The patch that fits the wound's rules to the shadow root covers the new ones, which stand between the same two comments. The account of every part: `tasks/upstream-0.7.1.md`.

**What differs from the original:** nothing new.

**Checks.** The full run (three browsers, real Lumiverse at the pinned commit) and `scripts/check-seams.sh` passed on `12fdf24`. Scope: 6 areas, the notice under the test story's reply with "Stamina: 60/100" and the longer words of the switch. The real Lumiverse was not asked for the eight new pictures in that run; `tests/e2e/full.ts` does so since `b0e5995`, and `--e2e` passed with it on the same build.

**Review:** two verifiers, the second on Opus (D-75), `tasks/task-25.verify-1.txt` and `tasks/task-25.verify.txt`: no concerns. The second found a bug of the original (`docs/UPSTREAM-BUGS.md`, 11).

**Not tested:** a real phone; real Safari.

**Where the steps failed you:** they did not.
