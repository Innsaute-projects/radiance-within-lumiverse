# Task 6 report: wave 1/A sessions and the core
A-4 fixed. Cause: backend, page and frame forgot an unsaved chat's text at different moments. core.ts (`changedOwner(fresh)`, `freshText`), view-core.ts, user-session.ts (`storeSet`, `settingsPatch`, `read`, `hello`, `sendSnapshot`), chat-session.ts (`refresh`, `setContext`), workspace-window.ts (`startFromNow`). Tests: sessions.test.ts, "unsaved chat" tests; browser.ts, opening hello.
A-1 fixed. Cause: `onUpdate` was passed to nobody. view-core.ts, boot.ts, chat-session.ts `makeCore`, `sendUpdated`, `rw:updated`. Tests: "view of the workspace says", "tracker's news"; browser.ts, rw:updated.
A-2 fixed. Cause: only the first to name a workspace read its receipts. user-session.ts `loadFor`, `folders`. Tests: the three receipt tests.
A-6 fixed. Cause: a damaged save counted as stored. `isReadable`, `hasWorkspace`; `Snapshot.fresh` carries the text to Start over. Test: "Start over in a branch".
A-7 fixed. Cause: the backend's first save made the page's save a conflict. user-session.ts store writer and `storeSet`. Tests: "first reply ends", "only one of two pages".
A-8 fixed. Cause: any end cleared `justSent`. `Running.answers`, `settle`, `started`. Test: backend.test.ts "end of an old reply".

Review fixes and D-22 (these replace W3.md where they differ; for task 8):
- Concern 1: `rw:hello.opening` stands beside `asks` (`showOpening`). A page that shows the chat is answered from memory, in the chat's turn; any other goes through `read` outside `asks`, not through `show` as asked, or a crossing question of the page would leave the window unanswered. `sendSnapshot(page, chat, ask, keep)`: `keep` stops a later snapshot replacing the answer on its way. The window takes only its own `ask`; after START_LIMIT it says so and waits on.
- Concern 2: `lastShown` (by the page's client id, the part before ':') instead of a field on the chat, so a second page does not overwrite it.
- D-22: other pages no longer stop the forgetting; when `freshText` changes, they get a snapshot (`forgetUnsaved`, only inside `chat.run`). Accepted: a workspace open there is refused its next save.
- W2's `fromWindow` and W1's `post` rule must pass `opening` and the window's `ask` on unchanged.
- Concern 3 stays, as accepted.
- Concern 4: while its answer is out, any other snapshot makes the window say the question again, same `ask`, no timer. Tests: browser.ts "lost is said again".
- "A repeat gets the same text" did not hold by itself (it forgot anew, so a save elsewhere in between changed it): the backend now forgets once per `ask` (`opened`, `answeredBefore`). Concern 5 accepted (D-22).

Checks: `scripts/check.sh` PASS (all groups, Chrome). No `--browsers`, no `--e2e`; the two-tab and Start-over steps of the design were not tried in a real Lumiverse.
Old tests changed: none but this task's own (the two-page limit of W3.md, D-22). tests/workspace/host-page.ts now answers `rw:hello` with its `ask`, or no workspace would open there. Six repros removed after joining them.
Scope: one area, `message to the page rw:snapshot`, 150 lines, all `snapshot.fresh<json>.*` (D-20), in tasks/approved-changes/task-6.tsv.
Open: a damaged (not missing) save sends no `opening`, as designed ("never saved"), so its Start over uses the settings the backend last worked out, not those of the moment the workspace opened.

CHANGES.md, section 1, "Stories, chats and people", new row:
| Opening a chat that was never saved, or its workspace, gives every page that shows it the newest settings. | The server keeps one text for all of them. In SillyTavern each tab keeps its own. |
docs/ARCHITECTURE.md, after "a stale one comes back as a conflict.":
What a chat without a save of its own runs on is the backend's text (`Snapshot.fresh`), which pages and the frame take over. It is forgotten when upstream's own cache would be: another chat or persona, the workspace opening (`rw:hello.opening`), a save of the chat's own, sharing switched on or off. `rw:updated` is upstream's `onUpdate`; only the workspace answers to it.
README.md: nothing.
Keepalive: no parking; only the check's lock made runs wait.
