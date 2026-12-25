# Handoff
- **Where:** `main`, 0.2.0 (upstream 0.6.3), tasks 1 to 5 merged. Not pushed: the user pushes, or says so.
- **In flight:** nothing once the last gate is done (its result is in `tasks/log.tsv`). The user restarts WSL (8 GB limit); /tmp is lost with it.
- **Next:** the fix waves, `/wave` on `tasks/review-list.md` (D-13, D-15). Designs and failing tests: `tasks/bugs/W1.md` to `W6.md`, `tasks/bugs/repro/`. W3's A-4 first; W1 and W2 both live in `client.ts`, best by one owner; then W4, W5; W6 last. Every group changes `tests/engine/fake-spindle.ts`: do its changes first, as scaffold.
- **Waiting for the user's yes (contracts):** W1, `RadianceClient.core` null again while a chat loads; W6, removing `PROTOCOL`, `Snapshot.protocol`, `Snapshot.version` and `removeItem`, `key`, `length` of `SyncStore`. Told, not asked: "Use this preset" also updates an unedited older copy (W4).
- **Waiting too:** `tasks/keepalive-proposal.md` (script fix, and `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`), `worktree.baseRef: head` for this project.
- **New upstream:** 0.6.4 (`41be75b`): 36 files, of the rewritten ones only `index.js` (24 lines); "Continue in a new chat" (`next-chat.js`), Abilities; its Summaryception rule has no counterpart here. The user decides (D-1 holds the port at 0.6.3).
- **To do with the fixes:** remind the user to grant `regex_scripts` and to use Recompile Memories in old chats; T3-1's tab case to be seen in the lab ("This tab is inactive").
- **New worktrees** start on origin/main: fast-forward them to `main` at launch.
- **Read first:** `~/.claude/skills/dispatch/run-loop.md`, `~/.claude/skills/wave/SKILL.md`, `tasks/bugs/PREP.md`. Reviewers' scripts and trial copies: `~/.cache/radiance-within-lumiverse/review-scripts`.
