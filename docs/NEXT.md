# What is left

**The rule, from the owner:** do not change the behaviour in any way. Keep it exactly the same as the original; only port it.
What Lumiverse makes different all the same is listed in CHANGES.md.

1. The drawer tab sometimes does not open at the first click. **Not our bug, and nothing to change here.** Lumiverse 1.3.0
   replaces an extension's tab icon whenever the drawer renders again; if that falls between press and release on the icon, the
   browser sends no click. A second click works. Fixed in our pull request https://github.com/prolix-oc/Lumiverse/pull/590
   (open since 25 December 2026, against `staging`). Details: `~/lumiverse-pr/CLAUDE.md`.
   - Until a Lumiverse with the fix is in the lab, `scripts/check.sh --e2e` can fail now and then with the tab not opening:
     `tests/inchat/real.ts`, a timeout in `tab()` waiting for `.tab [data-do="world"]`. That one failure can be ignored; run it
     again. Any other failure counts. `tests/e2e/full.ts` tries a second time and prints a note.
   - Once the fix is in a release: move `LUMIVERSE_TAG` and `LUMIVERSE_COMMIT` in `scripts/setup.sh`, rebuild the lab's copy, and
     remove this item and the second try in `full.ts`.
2. Not tested: Firefox, Safari, a real phone, two real accounts on one server, group chats on the page.

`src/core/vault.ts`, its test `tests/engine/vault.test.ts` and `lab/review/split.ts` are from an earlier build and are kept on purpose
(the owner's choice). The extension does not use them: they are not in `dist/`.
