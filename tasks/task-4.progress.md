# Task 4 progress
Plan: read lab + page tests -> own lab (task4, 7884/7885) -> tests/e2e/groups.ts -> tests/e2e/two-users.ts -> full check -> report.
Done: worktree on ede4f06, setup run.
Next: learn Lumiverse's group and user APIs.
Open: none. Last checks: none.
Lab up: LAB_NAME=task4 LAB_PORT=7884 LAB_FAKE_PORT=7885 (built, seeded, installed). Second user: POST /users {username,password}; Lab object by Object.assign(cookie,userId,seeded).
Groups: POST /chats/group {character_ids}, POST|DELETE /chats/:id/members/:cid, generate body target_character_id; page: member bar buttons title=<name>. Extension is operator scope = both accounts.
groups.ts first draft written; next: run it, then two-users.ts
