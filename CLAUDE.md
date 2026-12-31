# Radiance Within for Lumiverse

Project facts for every agent. The full contracts are in `plan.md`, section Contracts: read it before writing code and match it exactly. How to work (asking, logging, committing, waiting) is in your agent definition, not here, except the rule below, which binds every agent and the orchestrator.

- **No workarounds.** Fix the cause, everywhere it shows up. If the clean fix needs a frozen item changed, ask (log `question` with the change you propose); the user approves such changes readily. Never dodge the freeze with a narrower or unconventional patch. Frozen means guarded, not fixed in place: it exists so no change to those items slips in unnoticed; a deliberate, approved change is welcome. Choose the fix first as if nothing were frozen (the direct one a later reader would expect), then list the frozen items it touches and ask for them. A frozen item is never a reason to pick a different fix: if your reasoning reads "that would change frozen X, so the simpler route is Y", stop; that is the dodge, ask for X.

- What it is: a port of a SillyTavern extension. **It behaves exactly like the original**, which stands in `upstream/` (0.6.25) and is never edited. How it fits together: `docs/ARCHITECTURE.md`. Known differences: `CHANGES.md`.
- What the original changed since the port was made: `git diff ab254ed HEAD -- upstream/`, and `upstream/CHANGELOG.md`.
- No saved chat message is ever written to. Nothing in `src/` may do it.
- Runtime: Bun 1.5.0 through `scripts/bun.sh <args>`; never another bun.
- Fresh worktree setup: `scripts/setup.sh`. Build: `scripts/bun.sh run build`. Tracked build output: `dist/`, left out of task commits (`git add -A -- . ':!dist'`); the orchestrator rebuilds it.
- Tests: `scripts/check.sh [path...]` (about 95 seconds without a path) prints failures and a final PASS or FAIL line; full output in `.check/<group>.log`. It takes a machine-wide lock itself: run it in the foreground, never in parallel, and never run test groups any other way. `scripts/check.sh --e2e [path]` also plays through a real Lumiverse, `--browsers` also runs the browser tests in Firefox and WebKit; only where your task says so. Each takes 6 to 9 minutes, both together 12 or more: start them through `park.sh run`.
- `tests/workspace/browser.ts` compares every workspace page with the original's, side by side. Nothing does that for the chat page: compare the code.
- Contract snapshots: a change needs a line in `tasks/approved-changes/task-N.tsv` (kind, scenario or *, exact item, decisions.md line), tab-separated. A newer original goes by `docs/UPDATING.md` instead, there and for `dist/`.
- `scripts/check-scope.sh --label task-N` reports where behaviour changed against the tag `baseline`; it never fails.
- Wait for a server with `scripts/wait-ready.sh <url | port>`, never with `sleep`.
- Log: `scripts/log.sh <task number> <status> "<one line>"` (statuses are listed in the script).
- Text a player sees says Lumiverse, never SillyTavern. A changed upstream text goes through `scripts/patches.ts`; each patch must match exactly once.
- Code style: comments say why, in plain words, like the ones around them. Names follow the original's, so the two can be compared.
- Paths come from `lab/config.ts` and `scripts/env.sh`.
- The agents and skills in `.claude/` are copies: never edit them here, run `scripts/claude-files.sh` (it says how).
- A bug that the original has too is not fixed. Put it in your report under `Upstream bugs:` with where it is and how to reproduce it; no tests, no long search.
- Decisions the user made that are not in `plan.md` are in `decisions.md`. Read it before deciding anything it might already cover.
- Pushing, publishing, paid model calls and anything sent off this machine need the user's explicit OK first.
