# Task 13: "Continue in a new chat" (0.6.4). Built; review round 1 fixed (see the end)

Approach: `src/frontend/next-chat.ts` on the page (export, import, preset binding, history anchor, records, then `ctx.host.surfaces` route `/chat/:id`), upstream's `nextChatPlan`/`startOf`/`nextName`/`movedPlaces`/`normalizeState` as they are; the frame asks through the window. Accounting of parts 1, 2, 4, 5: `tasks/upstream-0.6.4.md`.

Built: the button and dialog work; `saveRecords` in the backend, true only once on disk; `UserFiles.written`/`stop` (main OK'd); one line in `backend.ts` (not in Owns, told main; main OK'd with "only ends waits").
For the Contracts (all additions): `BackendCalls.saveRecords({chatId,text})`; `toast` args `duration?`; frame call `continueChat(state,count)` (`Calls`, `src/workspace/messages.ts`); `UserFiles.written(key)`, `stop()`.
Tests: `tests/engine/next-chat.test.ts` (18: same instruction, refusals, failed saves, binding), `written.test.ts` (4); dialog beside the original in `tests/workspace/browser.ts` (also PASS in Firefox, WebKit with ONLY=continue; full --browsers not run); one check in `tests/e2e/full.ts`. No old test or snapshot changed. The fake Lumiverse got REST routes, chat names, bindings.
Scope (`--label task-13`): 10 areas, all the original's 0.6.4 Abilities text (8 prompts, 2 Abilities pages). None is mine.

Metadata of the new chat: a branch's (all keys, `branched_from`, `branch_at_message` = old last message), except `wi_state`, `loom_last_summarized_at`, `cortex_rebuild_state`, `ltcm_config_hash`, `multiplayer*`, `joined_room`, `_lumiverse_source_filename` (dropped); `context_history_anchor_message_id` mapped or dropped; `_swipe_variable_state` dropped when its message stays behind. `loom_summary`, variables, world books, author's note, persona, `hidden_from_recent` go along.
Assumptions: `branched_from` is the port's `main_chat`; the storage-full sentence says "Lumiverse's storage is full"; binding copied (user's final word, `takeBinding`, one call).
Open: if Lumiverse makes the chat and its answer is lost, that chat stays (without records). Real Lumiverse's chat memory is not rebuilt for the new chat by us.

CHANGES.md (current, replaces the first round's):
- "Continue in a new chat" makes the chat through Lumiverse's export and import. It becomes a branch of the old one once its records are saved. The new chat does not take timed lorebook effects, the memory cortex index or a multiplayer room.
- Lumiverse's long-term memory (vectorized messages) of the old chat does not come along.
- A preset bound to the old chat is bound to the new one too, with its block switches, which a branch in Lumiverse does not do.
- There is no Summaryception: its Settings card never shows. The records are saved just after the new chat is made, not before; when that or a later step fails, the chat is deleted again.
- The new chat names the same audio files as the old one. In Lumiverse, deleting either chat (or that message) deletes the file for both. When the extension takes a new chat away again it first removes the audio from its messages; if it cannot, the chat stays and you are told its name.
README.md: "**Continue in a new chat** (in the workspace's actions menu): the story goes on in a fresh chat of the same character, with its last replies and everything tracked. The old chat stays as it was."
CHANGELOG.md: "New: Continue in a new chat, as in Radiance Within 0.6.4."
docs/ARCHITECTURE.md: "`src/frontend/next-chat.ts`: Continue in a new chat, on the chat page (the frame asks the window: `continueChat`); records through `saveRecords`."

Upstream bugs: `ui/message-place.js` `movedPlaces`: a record placed on the last message left behind moves to -1, not 0, so "N messages ago" reads one more in the new chat. Repro: continue with 1 reply so that a seed was planted in the reply before the one that goes along (`upstream/dev/host-tests`, `go(1)` after two replies).
Procedure: (1) step 4 should say to write the account into `tasks/upstream-<v>.md`; (2) the counterparts of `index.js` miss `src/workspace/` and `workspace-window.ts`, where its workspace part lives; (3) no test reads sentences of new files that only `index.js` imports; (4) say that `upstream/dev/host-tests` shows what the port's test has to show.
Keepalive: parking worked every time. Note: a helper read one file under `~/lumiverse-contrib/frontend/node_modules` (read only; nothing touched). My lab (task13, 7890/7891) is down.

## Review round 1 (`tasks/task-13.verify.txt`), each with a test
1 audio: undo takes audio attachments out by `PUT` message (deletes no file), then deletes; else the chat stays, named. 2 `busy()` again before opening. 3 every request has a limit (30 s, import 60 s); `boot.ts` sets none on `continueChat` (not in Owns, as told). 4 `continueChat` counts per chat id. 5 import without `branched_from`/`branch_at_message`, both in the PATCH with the anchor. 6 a failed opening: notice, window closes, no undo. 7 `NOT_KEPT` gone.
Added contract: `NextChat.close?`. My own tests changed with the fixes: storage-full sentence (7), "no PATCH without anchor" (5).
For docs/UPSTREAM-BUGS.md (Lumiverse 1.3.0, reproduced in the lab): a branch and its parent share audio files; deleting one takes the file from the other. `src/services/chats.service.ts`, `cleanupMessageAttachments(Async)` deletes audio without asking who else names it (images are checked). Steps: give a message an audio attachment; branch the chat there; delete the branch; `GET /api/v1/audio/<id>` is 404 while the parent still names it.
Checks after round 1: `scripts/check.sh` PASS. `scripts/check.sh --e2e tests/e2e/full.ts`: all four e2e groups PASS (full.ts with the audio case included), but FAIL overall because `check.sh` also runs a named `tests/e2e/full.ts` as a unit test, with no lab on 7860 (ECONNREFUSED). That done-check cannot pass as written; `scripts/check.sh --e2e` without a path is what runs it (scripts/check.sh is yours).
