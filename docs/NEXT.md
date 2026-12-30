# What is left

**The rule, from the owner:** do not change the behaviour in any way. Keep it exactly the same as the original; only port it.
What Lumiverse makes different all the same is listed in CHANGES.md.

1. (done) The drawer tab that did not open at the first click was Lumiverse's, mended by our pull request 590; the lab has it since 29 December.
2. Not tested: real Safari (only Playwright's WebKit on Linux) and a real phone. Groups, two accounts and Firefox are part of the checks.
3. The fixes the user chose from the reviews: `tasks/review-list.md`, prepared in `tasks/bugs/W1.md` to `W6.md`.
4. For a newer original: `docs/UPDATING.md`.
5. What the bug hunt found and is not mended yet, also in Lumiverse (a server that ends on a stop, C-L1; a Context Size that is passed, B-H1) and in the original: `tasks/hunt/INDEX.md`.

`src/core/vault.ts`, its test `tests/engine/vault.test.ts` and `lab/review/split.ts` are from an earlier build and are kept on purpose
(the owner's choice). The extension does not use them: they are not in `dist/`.
