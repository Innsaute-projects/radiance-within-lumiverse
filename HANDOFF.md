# Handoff
- **Where:** `main`, 0.2.0 (upstream 0.6.3). Batch 1 (tasks 1 to 4) is merged; batch 2 is task 5. Nothing is pushed.
- **In flight:** the gate on the merge; task 5 (see `tasks/log.tsv` for its worktree).
- **Open:** one ranked list for the user (D-5) out of `tasks/review-A.md`, `-B.md`, `-C.md`, `options-server.md`, `options-page.md`, T4-1 (page stale after a restart of the extension alone) and T3-1 (workspace closes when another tab opens a chat). Check each on the merged code first. Settled by now: B-1, B-7, C-1.
- **Bugs for others:** in the reports of tasks 1 to 3 (upstream, Lumiverse); they go into `docs/UPSTREAM-BUGS.md`.
- **For the user:** push notification when task 5 is merged and `check.sh --e2e` passes. The `Keepalive:` notes of all reports.
- **Next:** gate result, baseline move, then the list.
- **Read first:** `~/.claude/skills/dispatch/run-loop.md`.
