# Decisions

2026-12-25  D-1: move the port to the original 0.6.3 (`e3a7e4d`) and stay there, even if a newer version appears (user)
2026-12-25  D-2: no backups and no tests of migrating real stories: nothing is saved with this port yet (user)
2026-12-25  D-3: bugs the original has too are only noted for a bug report, with a way to reproduce them; no tests (user)
2026-12-25  D-4: cover the untested items of docs/NEXT.md: groups, two accounts, Firefox, WebKit; the user tries a real phone (user)
2026-12-25  D-5: after the update, review the port for bugs it brought in, needless complexity, and differences that could follow the original more closely, listed in CHANGES.md or not. The user picks what is fixed (user)
2026-12-25  D-6: work is committed straight to `main`, without asking each time; nothing is pushed (user)
2026-12-25  D-7: Dev mode, `[[tags]]` presets, Megumin's reply cards and importing SillyTavern stories stay out (no objection)
2026-12-25  D-8: Radiant Rays V3.4 ships, Holo Alpha 1 stays the default; the port becomes 0.2.0 (no objection)
2026-12-25  D-9: the drawer tab that does not open at the first click is Lumiverse's bug; the test stays as a known failure (user)
2026-12-25  D-10: prompts, saved fields and presets were pinned again at 0.6.3; what changed there is the original's own (follows D-1)
2026-12-25  D-11: optional fields `rw:generating.writing` and `Snapshot.running`, so that a page knows which message is being written (orchestrator, an addition; contract v2)
2026-12-25  D-12: optional field `ChatContext.presetBound`, so that a page can say that a bound preset goes first (orchestrator, an addition; contract v3)
2026-12-26  D-13: the review list goes by the orchestrator's advice: groups A and B (1 to 11) fixed first, then macros in custom blocks (13), a card's post-history instructions right after the chat (14) and the simplifications (17). The prompt preview stays (15), the World State window is not rebuilt (16) (user)
2026-12-26  D-14: secrets out of Lumiverse's memory (12): the advice was "yes, if vectorize chat messages is used". Whether it is used is still open: ask before building it
2026-12-26  D-15: build 12 (OS-1): a regex script of the extension keeps hidden blocks out of Lumiverse's memory, with a tenth permission, `regex_scripts`; the user uses "vectorize chat messages" at times (user)
2026-12-26  D-16: `RadianceClient.core` may be null again from a chat switch until the new chat's snapshot is in, so that no edit lands in the old story (user; contract change for W1)
2026-12-26  D-17: `PROTOCOL`, `Snapshot.protocol`, `Snapshot.version` and `removeItem`, `key`, `length` of `SyncStore` are removed (user; contract change for W6)
2026-12-26  D-18: "Use this preset" also updates an older copy that was not edited (user; W4, C-9)
2026-12-26  D-19: after the fix waves the port moves to the original's 0.6.4 (`41be75b`), "Continue in a new chat" included (user; until then D-1 holds)
2026-12-26  D-20: optional additions the designs need: W1 `rw:context-changed`, `ask` on `rw:snapshot`; W2 `ViewCore.take`, `ViewCore.waiting`, `RadianceClient.waiting`, `RadianceClient.onRefused`; W3 `Snapshot.fresh`, `rw:hello.opening`, `rw:updated`; W5 `RadianceSettings.memoryScript` and the permission `regex_scripts` (D-15) (orchestrator)
2026-12-26  D-21: the fix waves are built by Sonnet task owners, as causes and fixes are worked out already (user); every task is reviewed by an Opus verifier (user)
2026-12-26  D-22: an unsaved chat takes the settings of now whenever it or its workspace is opened, also when another page shows it; the other pages are brought up to date (from the user's question; replaces the "known limit" of W3.md, A-4)
2026-12-26  D-23: worktrees are deleted by the orchestrator once they are merged, without asking (user)
2026-12-26  D-24: of two devices that change the same setting, the newest choice wins, by when it was made and not by when it arrives (user; replaces "the one that comes back wins" of W2.md; optional additions to the contract, v5)
2026-12-26  D-25: beside Megumin Suite for Lumiverse: the original's warning is built; its cards under replies are hidden while a Radiance Within preset is in use (the original hides them always); its floating button stays; `[[tags]]` presets and Dev mode stay out (user; adds to D-7)
2026-12-26  D-26: `main` is pushed once after task 10 is merged and the full run has passed, so that others can update (user); only `main`, no tags; everything after that needs a new word
2026-12-26  D-27: after a server's clock was put back, the first choice of a setting to arrive stands, once per setting: times from before cannot be compared (orchestrator; exception to D-24)
2026-12-26  D-28: after 0.6.4, whose steps are written down as a procedure, the port moves on to 0.6.6 (`b2a4a23`, with 0.6.5 in it) as the first test of that procedure (user; adds to D-19)
2026-12-26  D-29: "Continue in a new chat" copies the preset binding of the old chat, when it has one, so that the new chat runs on the same preset as in the original (orchestrator; told to the user)
2026-12-26  D-30: "Continue in a new chat" does not copy the preset binding of the old chat; it is a line in CHANGES.md (user; replaces D-29)
2026-12-26  D-31: the preset binding is copied after all, as in D-29; the user may reverse it later, so it stays one function with one call (user; replaces D-30)
2026-12-26  D-32: `main` with 0.4.0 is pushed (user); only `main`, no tags; everything after that needs a new word
2026-12-26  D-33: the golden buttons' dark flash on hover, a fault of the original, is mended in the port all the same (user; an exception to D-3, for looks only)
2026-12-26  D-34: `main` with 0.4.1 is pushed (user); only `main`, no tags; everything after that needs a new word
2026-12-26  D-35: a message for presets made of `[[tags]]` (the original's SillyTavern file from Discord), with the optional field `ChatContext.presetTags`; how to take it out is in CHANGES.md (user; adds to D-7)
2026-12-26  D-36: the flicker bugs are mended before the next push, also where the original has them: the blank workspace at a switch and the star's dark flash (user; adds to D-33)
2026-12-26  D-37: `main` with 0.4.2 is pushed as the branch `test-0.4.2`, for a try on the user's phone (user); `main` itself waits; the branch goes once `main` is pushed
2026-12-26  D-38: `main` with 0.4.2 is pushed and the branch `test-0.4.2` deleted (user); only `main`, no tags; everything after that needs a new word. The flicker that is left is looked into on the user's phone, over wireless debugging
2026-12-26  D-39: no trace on the user's phone: it had never switched to the test branch, and with 0.4.2 from `main` everything seems to work there (user)
2026-12-26  D-40: the port moves to the original's 0.6.8 as 0.5.0, and `main` is pushed once the full check passes (user); 0.4.0 was up as the branch `old-0.4.0` for a video, deleted again
2026-12-27  D-41: the port moves to the original's 0.6.16 as 0.6.0, all eight versions in one step; not pushed. The notices follow Lumiverse's Font Scale from 14px, the size of its chat text; who admires you is read from the Settings page, then from the persona's description, as Lumiverse gives extensions no pronouns (user). Our own copy of the flicker fix goes, as the original has it now (adds to D-36)
2026-12-27  D-42: `main` with 0.6.0 is pushed (user); only `main`, no tags; everything after that needs a new word
2026-12-27  D-43: the trackers of Bonds are made readable on a phone in the port, though the original has the fault too, and the original gets a pull request with the same fix (user; a third exception to D-3). Goes from the port once the original has it
2026-12-27  D-44: `main` with 0.6.1 is pushed, and the Bonds fix goes to the original as a pull request (user); only `main`, no tags; everything after that needs a new word
2026-12-27  D-45: the repository goes to the organisation `Innsaute-projects` and becomes public, so that nobody needs a token to clone it; README, `spindle.json` and `dist/` name the new address (user). Done on 27 December, pushed with D-46
2026-12-27  D-46: `main` is pushed to `Innsaute-projects` before the repository becomes public (user); only `main`, no tags; everything after that needs a new word
2026-12-27  D-47: the port moves to the original's 0.6.17 as 0.7.0, and `main` is pushed once the full check passes (user); only `main`, no tags; everything after that needs a new word
2026-12-27  D-48: the port moves to the original's 0.6.18 as 0.8.0 and its 0.6.19 as 0.9.0, and `main` is pushed once every test passes, a reviewer's points are mended, and `CHANGES.md` has no new difference that a player notices (user, from a cloud session); only `main`, no tags; everything after that needs a new word
2026-12-27  D-49: the chat jumping while scrolling back, a fault of the port alone, is repaired as 0.9.1 and `main` is pushed (user, from a cloud session); only `main`, no tags; everything after that needs a new word
2026-12-28  D-50: `main` with 0.9.2 is pushed, with the agents and skills of the workflow in the public repository (user); only `main`, no tags; everything after that needs a new word. The branch `test-0.6.1` was pushed for a try on the user's phone (user), and goes once they are off it
2026-12-28  D-51: the Body State notices get a look of the port's own, an ink smear with a heartbeat in place of the glass, and the original gets a pull request with the same look (user; a fourth exception to D-3, and to "nothing because it seemed nicer" in CHANGES.md). Goes from the port once the original has it. `main` with 0.9.3 is pushed (user, from a cloud session); only `main`, no tags; everything after that needs a new word
2026-12-28  D-52: the jump that is left while scrolling back is not worked around in the port; it is mended in Lumiverse, and the user gets a copy with the fix and the extension over their own Tailscale to try (user). The pull request is posted by the user. The branch `test-0.6.1` is deleted
2026-12-28  D-53: the branch `fix/greeting-button-scroll-jump` is pushed to the user's Lumiverse fork (user), who tried the fix and opens the pull request themselves
2026-12-28  D-54: the user opened Lumiverse's pull request #602; the test copies are deleted and Tailscale's sharing is off (user); the local commits since D-50 stay local for now and are pushed later, on the user's word
2026-12-28  D-55: `main` is merged with the cloud's 0.9.3 and pushed, the notes held back since D-50 with it (user); only `main`, no tags; everything after that needs a new word. The local decisions D-51 to D-53 became D-52 to D-54, as the cloud had given out D-51 too: commits up to `16d0f69` still name the old numbers
2026-12-28  D-56: the port moves to the original's 0.6.20 as 0.10.0 (user). The original took the user's pull request 7, so the look of the port's own from D-51 is gone from here and the exception to D-3 with it
2026-12-28  D-57: `main` with 0.10.0 is pushed (user); only `main`, no tags; everything after that needs a new word
2026-12-29  D-58: the newest Body State notice goes on moving until its wound is looked after or a newer notice comes, instead of stopping with the next message as in the original; "as bad as it says" is measured by the original's own stages, so a critical wound beats though it is treated, and lost blood counts by itself; any wound that a reply told of can keep it going, not only its own, but no lasting injury from before the story (user; an exception to D-3). As 0.10.1, not pushed
2026-12-29  D-59: the lab runs Lumiverse's `staging`, as almost everyone uses that, pinned to one commit in `lab/lumiverse.json`; `scripts/newest-lumiverse.sh` moves it (user). The second tries at the drawer tab are gone, as pull request 590 is in it
2026-12-30  D-60: the beating wound of D-58 is set aside on the branch `beating-wound`, to be looked at later; the notices move as in the original again. `lab/try` stays. The port moves to the original's 0.6.23; Lumiverse stays at the commit it is pinned to (user)
2026-12-30  D-61: 0.11.0 is merged into the local `main`, not pushed; then the lab moves to the newest `staging` of Lumiverse, to see whether anything breaks, and after that the beating wound is looked at again (user)
2026-12-30  D-63: the beating wound, built anew as 0.11.1 (D-62, on the branch `beating-wound`), stays apart from `main` for now; pull request 8 offers it to the original (user)
2026-12-30  D-64: `main` with 0.11.0 is pushed (user); only `main`, no tags and not `beating-wound`; everything after that needs a new word
2026-12-30  D-65: a bug hunt over what the model is sent and how that is kept up to date, with agents (user). It runs in Lumiverse only; no real SillyTavern is set up. What looks like the original's own bug is written down and tested later. A copy of one of the user's chats may be used: it stays in `~/.cache/radiance-within-lumiverse/hunt` and nothing of its text goes into the repository. Nothing is fixed before the user has seen the list (orchestrator's proposal, agreed)
2026-12-30  D-66: of the bug hunt's list the five from A-H1 to A-H2 are fixed now, as 0.11.2 (0.11.1 is the beating wound's, D-62); A-H3, B-H5, Lumiverse's own and the original's own are noted in `tasks/hunt/INDEX.md` and come later (user). Not pushed
2026-12-30  D-67: the branch `dock-room-text` is merged and deleted, and `main` with 0.11.2 is pushed (user); only `main`, no tags; everything after that needs a new word
2026-12-31  D-68: the port moves to the original's 0.6.24 as 0.12.0 and its 0.6.25 as 0.13.0, worked on in the local `main` itself instead of on a branch; then the branch `beating-wound` is brought up to date (user). Nothing is pushed
2026-12-30  D-69: the branch `beating-wound` (0.11.1) is pushed, so that the user can try it on their own Lumiverse; it stays apart from `main` (user). Until 31 December this one was D-65 here, a number that `main` had given out too
2026-12-31  D-70: the beating wound is brought to 0.13.0 (D-68) as 0.13.1, on the same branch (user). Not pushed: the pushed branch is still 0.11.1
2026-12-31  D-71: `main` with 0.13.0 and the branch `beating-wound` with 0.13.1 are pushed (user), the branch while its full run was going on for the second time; no tags; everything after that needs a new word
