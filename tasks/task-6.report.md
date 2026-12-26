# Task 6 report: wave 1/A sessions and the core
A-4 fixed. Cause: backend, page and frame forgot an unsaved chat's text at different moments. core.ts (`changedOwner(fresh)`, `freshText`), view-core.ts, user-session.ts (`storeSet`, `settingsPatch`, `read`, `hello`, `sendSnapshot`), chat-session.ts (`refresh`, `setContext`), workspace-window.ts (`startFromNow`). Tests: sessions.test.ts, "unsaved chat" tests; browser.ts, opening hello.
A-1 fixed. Cause: `onUpdate` was passed to nobody. view-core.ts, boot.ts, chat-session.ts `makeCore`, `sendUpdated`, `rw:updated`. Tests: "view of the workspace says", "tracker's news"; browser.ts, rw:updated.
A-2 fixed. Cause: only the first to name a workspace read its receipts. user-session.ts `loadFor`, `folders`. Tests: the three receipt tests.
A-6 fixed. Cause: a damaged save counted as stored. `isReadable`, `hasWorkspace`; `Snapshot.fresh` carries the text to Start over. Test: "Start over in a branch".
A-7 fixed. Cause: the backend's first save made the page's save a conflict. user-session.ts store writer and `storeSet`. Tests: "first reply ends", "only one of two pages".
A-8 fixed. Cause: any end cleared `justSent`. `Running.answers`, `settle`, `started`. Test: backend.test.ts "end of an old reply".

Against W3.md, for task 8 (W3's steps 3 of A-1 and 4 of A-4, untried there, are built):
- `storeSet` as the design. `read(chatId, session, wanted, opening)` forgets when `(opening || page.chatId !== chatId)` and no OTHER page shows the chat; `page` is looked up before `values()`.
- `sendSnapshot` works out `fresh` before `page.chatId` and `seq` (it can write a branch's first save), and leaves the field out when undefined. `applySnapshot` calls `changedOwner(next.fresh)`.
- `startFromNow` (top of `addFrame`) sends `rw:hello` with `opening` and `ask: <window clientId>:open` through `client.send`, takes the next `rw:snapshot`, gives up after 5 s. W2's `fromWindow` and W1's `post` rule must pass it on unchanged.

Checks: `scripts/check.sh` PASS (all groups, Chrome). No `--browsers`, no `--e2e`; the two-tab and Start-over steps of the design were not tried in a real Lumiverse.
Old tests changed: none. tests/workspace/host-page.ts now answers `rw:hello`, or each open there would wait 5 s. Six repros removed after joining them.
Scope: one area, `message to the page rw:snapshot`, 150 lines, all `snapshot.fresh<json>.*` (D-20), in tasks/approved-changes/task-6.tsv.
Open: a damaged (not missing) save sends no `opening`, as designed ("never saved"), so its Start over uses the settings the backend last worked out, not those of the moment the workspace opened.

CHANGES.md, section 1, "Stories, chats and people", new row:
| Pages that show one chat before it is first saved share the settings it runs on; opening the workspace takes newer ones only when no other page shows the chat. | The server keeps one text for all of them. In SillyTavern each tab has its own. |
docs/ARCHITECTURE.md, after "a stale one comes back as a conflict.":
What a chat without a save of its own runs on is the backend's text (`Snapshot.fresh`), which pages and the frame take over. It is forgotten when upstream's own cache would be: another chat or persona, the workspace opening (`rw:hello.opening`), a save of the chat's own, sharing switched on or off. `rw:updated` is upstream's `onUpdate`; only the workspace answers to it.
README.md: nothing.
Keepalive: no parking; only the check's lock made runs wait.
