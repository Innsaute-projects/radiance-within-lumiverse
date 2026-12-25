# What is left

**The rule, from the owner:** do not change the behaviour in any way. Keep it exactly the same as the original; only port it.
What Lumiverse makes different all the same is listed in CHANGES.md.

1. Delete `src/core/vault.ts`, `tests/engine/vault.test.ts` and `lab/review/split.ts`. Nothing in the extension uses them any more.
   Waits for the owner's yes.
2. Find out why the drawer tab sometimes does not open at the first click (3 times in about 130 in the lab). `tests/e2e/full.ts`
   prints a note when it happens.
3. Not tested: Firefox, Safari, a real phone, two real accounts on one server, group chats on the page.
