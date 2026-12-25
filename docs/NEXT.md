# What is left

**The rule, from the owner:** do not change the behaviour in any way. Keep it exactly the same as the original; only port it.
What Lumiverse makes different all the same is listed in CHANGES.md.

1. Find out why the drawer tab sometimes does not open at the first click (3 times in about 130 in the lab). `tests/e2e/full.ts`
   prints a note when it happens.
2. Not tested: Firefox, Safari, a real phone, two real accounts on one server, group chats on the page.

`src/core/vault.ts`, its test `tests/engine/vault.test.ts` and `lab/review/split.ts` are from an earlier build and are kept on purpose
(the owner's choice). The extension does not use them: they are not in `dist/`.
