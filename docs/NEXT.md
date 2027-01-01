# What is left

**The rule, from the owner:** do not change the behaviour in any way. Keep it exactly the same as the original; only port it.
What Lumiverse makes different all the same is listed in CHANGES.md.

1. (done) The drawer tab that did not open at the first click was Lumiverse's, mended by our pull request 590; the lab has it since 29 December.
2. Not tested: real Safari (only Playwright's WebKit on Linux) and a real phone. Groups, two accounts and Firefox are part of the checks.
3. The fixes the user chose from the reviews: `tasks/review-list.md`, prepared in `tasks/bugs/W1.md` to `W6.md`.
4. For a newer original: `docs/UPDATING.md`.
5. What the bug hunt found and is not mended yet, also in Lumiverse (a server that ends on a stop, C-L1; a Context Size that is passed, B-H1) and in the original: `tasks/hunt/INDEX.md`.
6. **For the owner to look at (1 January 2027): World State fills the whole screen in a small window on a computer too,** from 0.16.0 on. It goes by the
   window's size, not by the device: up to 700 pixels wide, or up to 1000 wide and 500 high (`FULL_SCREEN` in `upstream/host-buttons.js`, the original's rule
   since 0.9.0), or up to 600 in Lumiverse's own scaled pixels (the port's, from before). Until 0.15.0 only the last one counted, so a window of 601 to 700, or a
   low one, had the floating window. It is kept as the original has it. To change it, `isSheet` in `src/frontend/inchat/place.ts` is the one place that
   decides (`(pointer: coarse)` would tell a finger from a mouse); it would be a difference from the original, for `CHANGES.md` and `decisions.md`. The
   workspace's window goes by the same sizes, in `src/frontend/workspace-window.ts`.

`src/core/vault.ts`, its test `tests/engine/vault.test.ts` and `lab/review/split.ts` are from an earlier build and are kept on purpose
(the owner's choice). The extension does not use them: they are not in `dist/`.
