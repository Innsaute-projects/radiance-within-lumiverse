# Task 4 progress
Plan: read lab + page tests -> own lab (task4, 7884/7885) -> tests/e2e/groups.ts -> tests/e2e/two-users.ts -> full check -> report.
Done: worktree on ede4f06, setup run.
Next: learn Lumiverse's group and user APIs.
Open: none. Last checks: none.
Lab up: LAB_NAME=task4 LAB_PORT=7884 LAB_FAKE_PORT=7885 (built, seeded, installed). Second user: POST /users {username,password}; Lab object by Object.assign(cookie,userId,seeded).
Groups: POST /chats/group {character_ids}, POST|DELETE /chats/:id/members/:cid, generate body target_character_id; page: member bar buttons title=<name>. Extension is operator scope = both accounts.
groups.ts first draft written; next: run it, then two-users.ts
groups.ts: 14 checks, All passed in the lab, committed. No port bug found in groups.
Next: two-users.ts (markers ALDER / BIRCH in every text of each account; raw socket frames of both pages scanned for the other's marker and ids).
two-users.ts written, second run in progress (background, log scratchpad/u.log). Report needs a 'Keepalive:' section (user's wish).
FOUND port bug 1: extension-only restart -> open page never sends rw:hello (client.ts listens to CONNECTED, CHAT_SWITCHED, SETTINGS_UPDATED only), bars/window stale till reload/chat switch. Repro scratchpad/x4.ts. Mark as known in two-users.ts. Investigating 'Lumiverse restarts' failure next (x5).
x5/u2: 'Lumiverse restarts' failure was the test's own (two sockets of one sign-in evict each other); fixed with frontend_session. Rerunning two-users.ts (scratchpad/u.log) via park run.
two-users.ts: 10 checks, All passed, 1 known (stale page after extension-only restart). Left: helper looks at the shots, full check, lab down, report (with Keepalive section), commit, log built.
All done: fresh-lab run passed, check PASS, scope UNCHANGED, report written, lab down.
ROUND 2: fixing the 4 review concerns (tasks/task-4.verify.txt in main checkout): exact bars for two mentions; deletion positive control; helper comparing bars+window+workspace+prompt; exact stale state per account.
Round 2 edits written, typecheck ok; first fresh-lab run: scratchpad/final2.log
Round 2: groups.ts passes alone; final run of both + check.sh: scratchpad/final3.log
Round 2 done: both scripts and check.sh pass, report updated, committed.
