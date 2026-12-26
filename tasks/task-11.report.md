# Task 11: W6 except A-13, with D-17 (commit 37b96fc; src+scripts -72 lines, tests -141)
Each line was looked at again on today's code and, where it rests on the host, in Lumiverse 1.3.0's source.

## Per finding (cause: code or a guard with no user left; all fixed)
- C-12: `scripts/build.ts`, `build-workspace.ts`, both `stand-in-core.ts` gone. Proof: `dist/` was byte for byte the same after it.
- B-10: `core.ts`, `view-core.ts` no longer paint. Proof: `backend.test.ts` (speaker), `inchat/browser.ts` (painting).
- A-12, N-1: `compat/context.ts`, `store.ts`, `prompt.ts`. Proof: trial Proxy that throws on a name the context has not: no miss in engine tests or the scope story.
- A-11: `user-session.ts`, `backend.ts`, `files.ts`. Proof: `sessions.test.ts` "deleted chats and characters" (the fake already deletes the chats first).
- OS-3: `prompt.ts`, `chat-session.ts`, `backend.ts`. Proof: new Continue lines in `e2e/full.ts`, real Lumiverse.
- C-11: `use-preset.ts` (`presetInUse`, shared; polls every 100 ms, the drawer's was 150), `index.ts`, `workspace-window.ts`, `bridge.ts`. Proof: `patches.test.ts`, `inchat.test.ts`, both browser files.
- N-3 to N-8, N-9 (delay only), N-10, B-11, vault comment, D-17 (with `value` now `string` in `StoreWrite`, as nothing removes by the store): typecheck, engine, browser tests.

## Left out
- A-12 `before` in `StoreWrite`: in use since task 6 (`user-session.ts`, `createStore` callback). N-2 (W5 gave it a job), A-13: untouched.
- N-9: the `openChat()` condition is gone since W1, and comment 18 is true now (1.3.0 tells backends of `activeChatId` only, which left the list).

## For the orchestrator
- Check N-7: the published `InterceptorContextDTO` names `isDryRun`, 1.3.0 sends `dryRun`. If a later Lumiverse follows its types, a preview counts as a real request. I followed W6; the belt is `context.isDryRun === true ||` back in `backend.ts` and `chat-session.ts`.
- A-11, as W6 accepts: without the permission `chats`, a deleted character now leaves its files.
- Tests updated (C-11): two sentences in `inchat/browser.ts` say "in the presets."; `inchat.test.ts` lost the missing-action case (same as the throwing one) and its SillyTavern line (now `patches.test.ts`); `bridge.test.ts` lost `scope`.

## Checks
`check.sh` PASS. `--browsers --e2e`: all passed except `e2e-inchat-2`, Lumiverse's drawer tab (D-9, screenshot shows it) and what followed from it. `--e2e` again: PASS. `check-scope task-11`: only D-17's two snapshot lines (`approved-changes/task-11.tsv`). No helpers; no process left.

## Texts
CHANGES.md, README.md: none. docs/ARCHITECTURE.md:
- Prompt injection, last sentence of the SillyTavern paragraph: "On `continue` Lumiverse has moved the reply being continued behind those blocks and no longer counts it as history, so the instruction stands before it."
- Hidden blocks, history: "The reply being continued keeps its text: Lumiverse no longer counts it as history."
- Line 147: "A deleted chat's workspaces are deleted. A deleted character's chats go first, each named by itself, so theirs go too."
Keepalive: two `park.sh run` waits, ended FAILED then DONE, no trouble; the handback hook spoke alongside and was ignored. Upstream bugs: none.
