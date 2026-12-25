# Handoff
- **Where:** `main`, batch 1 (tasks 1 to 4, reviews A to C), base commit cd47574. Nothing is pushed.
- **In flight:** see `tasks/log.tsv` for worktrees. Reviews write `tasks/review-A.md`, `-B.md`, `-C.md` here.
- **Open:** reviews A, B and C are in; check each finding on the merged code, then give the user one ranked list to pick from (D-5).
- **For the user:** send a push notification when tasks 1 to 5 are merged and `check.sh --e2e` passes, or when only they can decide something. Collect the `Keepalive:` sections of all reports (ask task 5 for one too).
- **Next:** verify each task as it logs `built` (verifier on opus), merge 1 to 4, then task 5.
- **Read first:** `~/.claude/skills/dispatch/run-loop.md`.
