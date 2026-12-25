# Task 2: the chat page

**Approach.** The port's own files next to the original's `host-character-state.js`, `host-buttons.js` and `host-dock.js` were brought to 0.6.3 line by line, with upstream's functions for everything that is drawn or decided. Nothing new is on the page but the tab.

**Built** (`src/frontend/`)
- `character-bar.ts`: `isWrittenReply`, `senderOf`, `setAside` (`at`, `askers`), colors, Standing's fields, the new redraw rules (`index === last`, `colorOf`); no bars while Character State is in the window; `panel()`.
- `world-panel.ts`: passes `colorOf` and `people`; the tab's own `data-rp-bonds` switch, with its focus kept. `readers.ts`: `colors` and `people` are held like the rest, and `writingType()`. `styles.ts`: `host-character-state.css` in the window's root. `inchat.css`: one rule less, upstream has it now.
- Fixed on the way, a bug of the port: a finished reply lost its bar while the next one was awaited right after it (another member of a group, or an empty send). Upstream keeps it (`finished`).

**Each changed line of the original**
- `host-character-state.js`: all ported. Which reply is being written comes from the backend instead of SillyTavern's `streamingProcessor` (round 2).
- `host-buttons.js`: readers, `heldReads`, `drawNative`, the switch and `focusKey` ported; the rest is a comment.
- `host-world-card.js`, `ui/live-panels.js`: run as they are. `TAB_PAGES.people` makes Edit open Bonds.
- `host-character-state.css`, `host.css`, `ui/live-panels.css`, `ui/bonds.css`, `ui/world-live.css`: used as they are.
- `ui/world-dock.js`: `peopleInWindow` used here; `renderPeoplePlace` is the workspace's (task 3). `host-dock.js`: did not change.
- `index.js`, the parts for the chat page: `readColors`, `readPeople`, `palette`, `inWindow` wired in `index.ts`. The redraw after `setDock` comes by `onChange('settings')`. The workspace window's part is task 3's.

**Checks**
- `scripts/check.sh`: PASS. `scripts/check.sh --e2e tests/inchat`: PASS, on the same code. One earlier run also hit D-9's `dock` failure.
- New in `browser.ts`, seven checks: the switch both ways with the window open, the tab through a new reply, swipe, regenerate, continue and delete, the dock, a phone, colors on, changed and off, Standing with sender and people met in passing, the bar that waits for the next reply. New in `real.ts`: the same tab in a real Lumiverse, chosen in the workspace, through a send, a regeneration and a delete.
- The real run found a bug of mine: during a regeneration the tab showed the empty new version. Fixed. The make-believe page had hidden it, because `stand-in-client.ts` passed messages on before the core had them; the real client does it after. It now has the real order.
- A helper looked at ten screenshots, wide, dock and phone: nothing unstyled, cut off or too wide.

**Tests changed.** `inchat.test.ts`, "only the last reply is being written": `writingIndex` takes the kind of generation (D-1, D-5: as upstream).

**Scope.** `check-scope`: UNCHANGED. Its probe has no dialogue colors and Character State under the replies, so it does not reach what is new here; the checks above do.

**Assumptions**
- None left; round 2 settled the one there was.

**Open, for others**
- Seen with real askers only after task 1; here a check gives a name by hand.
- `CHANGES.md` needs the line about regenerate (round 2, 4), and its 0.4.2 numbers changed.

**Upstream bugs:** by reading, not run: with the dock on and Character State in the window, Regenerate leaves that tab on the reply being replaced until the new one is finished, while the other tabs show the story without it. `index.js` gives `attachCharacterState` the plain `getContext`, not `storyContext`. To see it: dock on, "In the World State window", open that tab, press Regenerate.

## Round 2 (review: four concerns, contract v2, D-11)
1 and 2. The page no longer guesses. The backend names the message being written in `rw:generating.writing` and `Snapshot.running`; `before`, `writingIndex` and the kept generation type are gone. A background swipe names none. For Continue, which Lumiverse does not name, the backend takes the last reply, and says it again if the chat turns out to end otherwise. `view-core.ts` tells `generating` for every change of it, so a reply that begins without an end of the first one reaches the readers, and held panels are taken anew. `veil.ts` had the same guess (`chat.at(-1)`), and goes by the name now.
3. Held only with "Open in the Background" on, at a reply's start, and let go when it is switched off, as upstream's `replyStarting` and `setDock`. The open window without it says "Live" and is not drawn again before the end (upstream's `later`), except for a changed setting, so Character State never vanishes there. With the dock on, the tab follows at the reply's end, as in the original. This also settles B-7.
4. The bar's font rule leaves out `.is-tab`.
**Regenerate.** The difference stays, for `CHANGES.md`: Lumiverse empties the reply (an empty version, `addSwipe` in its `generate.service.ts`) before it announces the generation, so the replaced text is gone when the page could read it. The tab shows the reply before.
**Files outside my Owns**, as allowed: `contract.ts` (the two fields), `backend.ts`, `user-session.ts`, `view-core.ts`, `decisions.md` (D-11).
**Tests.** New `tests/engine/writing.test.ts`: reload and second page, empty send, swipe, regenerate, continue, background, impersonate, two members without an end between them, Continue before the chat is read. `browser.ts`: the same on the page, and the setting switched both ways during a reply, dock off and on. `real.ts`: a reply after an empty send with a reload in the middle, and the window with and without the dock. `stand-in-client.ts` and the older checks send what the backend sends: no empty new message. Changed on purpose: the readers' unit test (holding needs the dock now), the `writingIndex` test is gone with the function (D-11).
**Snapshots.** Two lines in `tasks/approved-changes/task-2.tsv`, D-11.
**Results.** `scripts/check.sh --e2e tests/inchat` PASS, then `scripts/check.sh` PASS, on the committed code. The e2e run before that failed once, only on D-9's `dock`. `check-scope`: one area, the two lines of `rw:generating` that D-11 allows; its probe never draws a page while a reply is written.

**Keepalive:** twelve waits, and no wake was missed or lost; DONE, FAILED, the exit code and the log path were right each time. Two things went wrong:
- A stale wake, about 22:50. `until` `6b2ea4d6480146b8` (a helper's answer file) was registered while I parked on `6b2ea4d147c23405`. The helper's report reached me by itself, so I moved on. The DONE for it came while I was parked on `6b2ea5a243583d9f`, whose job was still running. The line names the condition but not the id, so it reads like the end of the current wait. Unclear in the skill: every registered wait counts, not only the one in `parked <id>`, and how to withdraw one.
- A conflict, on five of the wakes (about 22:50, 23:12, 23:19, 23:55, 00:09) and not on the others, for no reason I can see: the wake came together with another stop hook, `[handback-send-enforce]`, which said to call `SubagentHandback` at once, and that ends the run. I followed the keepalive line. An agent that obeys the other one hands back an unfinished task.
