# Task 8 report: wave 2, the connection, the chat switch and saves (W1, W2)
## Per finding (all fixed; tests in tests/engine unless said)
- B-2 fixed. Cause: the old chat's core stayed up during a switch. client.ts (`away`, `takeSnapshot`, chat.active), index.ts, inchat/dock.ts. connection.test.ts "gone the moment"; browser checks in tests/inchat and tests/workspace.
- B-5, OP-4 fixed. Cause: one question for two different things, asked on too many events. client.ts events, user-session.ts (`rw:context-changed`, `ask` on the snapshot, `contextChanged`). connection.test.ts "asks once", "one snapshot", home page.
- T4-1 fixed. Cause: a restarted extension went unheard. `SPINDLE_EXTENSION_LOADED`. connection.test.ts; e2e two-users `goneStale` is now an ordinary check.
- A-5, C-8 fixed. Cause: bindings and `activeProfileId` not listened to. connection.test.ts, two pages.
- B-4 fixed. Cause: brightness measured only with a snapshot. client.ts `tellLight` and a MutationObserver. connection.test.ts; seen in a real Lumiverse (one patch per switch).
- C-4, C-3, C-5 fixed. Cause: nobody held a write made in the frame, nor a settings change. view-core.ts (`changed`, `take`, `waiting`), client.ts (`fromWindow`, `onRefused`), workspace-window.ts (`leave`, `workspaceShows`), index.ts toast, `savesMatter`, user-session.ts `settingsPatch`. transport.test.ts, browser checks.
- T3-1 not a bug, confirmed in the lab: the first tab shows "This tab is inactive / Another tab is using this account. Reload this tab to take over." and names Settings -> Account -> Enforce one active browser tab; the workspace and buttons are gone.
- Task's extra test: each opening of the workspace asks under its own `ask` (tests/workspace/browser.ts).
## Against the designs
`take` forgets an unsaved chat's text only for that chat's own save (backend and D-20), not for every write; a snapshot drops `fresh` while a sharing switch is unconfirmed; `savesMatter` is in workspace/messages.ts (keeps the bridge out of the page bundle); queued hellos replace each other only with the same `opening`. A save that fails on disk still closes the window (the echo comes first); the page's toast then says it.
## Old tests changed
backend/sessions: waits 60 -> 400 ms after a persona or preset choice (W1, 300 ms); sessions restart test counts only its two questions (T4-1); sessions helpers and transport "too long"/"lost save" follow `client.send` (W2); workspace browser clientId `page` (W2). tests/inchat/real.ts: the bar before now closes at the next reply's first word. That is task 7's B-6, which did not run --e2e; the new check also passes on the build from before task 8.
## Checks
check.sh PASS, --browsers PASS, --e2e PASS. One later run failed "of two choices in quick succession" (timing, 1.2 s delay) with the machine slow; 3/3 alone and the next full run passed. check-scope: one area, `ask: string` on rw:snapshot (D-20, task-8.tsv). tests/inchat/stand-in-window.ts also exports the old `workspaceOpen`, or the baseline's page does not open there.
## CHANGES.md
In place of "| Changing the persona in one tab changes it, and with it the workspace, in all of them. | ... |":
| Opening Lumiverse in a second tab closes the workspace in the first; an editor that was not saved is lost. | Lumiverse keeps one tab active per browser and switches the other off. Settings → Account → Enforce one active browser tab. |
| With several tabs or devices, choosing another persona, or opening a chat that has another one, changes it in all of them, and with it the workspace. | Lumiverse keeps one selected persona for the account, and sets it when a chat is opened. |
New rows:
| Close can take up to a second when Lumiverse answers slowly. | The window waits for the last save to be confirmed or refused. |
| A save of the workspace that is refused after its window closed is said by a notice. | The original knows at once; here the answer can come after the window is gone. |
## README.md
Nothing.
## docs/ARCHITECTURE.md, in "Page and backend"
Replace the "**Asking.**" item with: - **Asking.** Two questions. `rw:hello` asks for a whole snapshot, only when the page may have lost its view (a new connection, a restarted extension, a gap in `seq`) or needs another chat; `RadianceClient.core` is null from a change of chat until that snapshot is in. It carries an `ask` id, which its snapshot repeats, and is confirmed at once; said again under the same id it is not answered twice. `rw:context-changed` says that the persona, preset, connection or a binding may be another one, and is answered only by what differs.
Add before "**Saves.**": - **Who holds a write.** The page holds every write that is not confirmed, the workspace frame's too: `client.send` takes them into the page's copy (`ViewCore.take`) and sends them under the page's `clientId`; after a reconnect they go again, texts first, then settings. The frame's copy is a copy of the page's. The window closes once nothing is waiting, or after 1 s; a later refusal is said by the page (`RadianceClient.onRefused`).
## Keepalive
`park.sh run` for --browsers and --e2e, `until` for the browser helper; every wait woke me correctly. Each park also drew a "call SubagentHandback now" notice, which I ignored until done.

## Review defects (commit 9987e8b); each check fails on the source before it
- 1: the window speaks for a save only while its page runs and answers (`running`, not `unanswered`). workspace-window.ts; browser checks in tests/workspace.
- 2: while closing the frame is inert, the focus waits on Close and goes back if a refusal keeps the window. Chrome, Firefox, WebKit.
- 5: `usePreset` waits for `presetActive === true`; no core at the end is "not selected" (with a core and no chat, as before). tests/inchat.
- The "two choices" check holds the slow answer by hand; my closing checks hold LEAVE_LIMIT too, so load no longer matters.
## D-24 (commit 606d02a): the newer choice of a setting counts
contract.ts (`id`, `ages`, `answers`), view-core.ts, client.ts, user-session.ts; transport.test.ts "of two choices..." (8; 6 fail before, the 2 where A is later passed before too). Stand-in backends now answer with `answers`.
Beyond the words: the client adds the time a patch waited behind a long save to its ages; `take` keeps a newer choice of the page over an older one the frame says again; on a sharing switch taken back the page asks for a snapshot, for the backend's text of an unsaved chat.
Limit, accepted between devices: a time holds the way its message took, so two devices' choices closer together than that can be ordered wrongly. A page's own newest choice never loses to its own older one: the backend keeps in memory which client made each key's last change, takes that client's changes without comparing, and keeps the later time (test: first slow, second lost and sent again). After a restart of the backend the times decide for everybody. This rests on a page saying only its latest value again; the page writes only `lightPage` and the frame the others.
Task 10: a setting the backend writes itself (`memoryScript`) gets no time and needs none, as no page patches it.
Checks: check.sh PASS, --browsers PASS (both after D-24), no --e2e. check-scope: the one area as before (host-page.ts now imports the window module as a whole, for the baseline).
CHANGES.md, one more row:
| Of two devices that change the same setting, the newer choice wins, also when the other one was offline and sends it later. | SillyTavern keeps whatever was saved last. |
docs/ARCHITECTURE.md, after "Who holds a write":
- **Settings.** No revisions: of two choices of a key the newer one counts, by when it was made. `rw:settings-patch` says how long ago each key was changed (`ages`, as two devices' clocks differ), and the backend leaves out another client's change that is older than the last one it took; a client's own changes count in the order it says them. In the user's extension storage: the settings in `settings.json`, the time of each key in a record of its own (`radiance-within:port-settings-times`, a file under `other/`) that goes to no page. The sender's copy of `rw:settings` names the patch it answers (`answers`); until then, or until a snapshot shows the value, the page keeps its own on top.
Keepalive: as before.
