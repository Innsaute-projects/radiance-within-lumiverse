# Task 2: the chat page

**Approach.** The port's own files next to the original's `host-character-state.js`, `host-buttons.js` and `host-dock.js` were brought to 0.6.3 line by line, with upstream's functions for everything that is drawn or decided. Nothing new is on the page but the tab.

**Built** (`src/frontend/`)
- `character-bar.ts`: `isWrittenReply`, `senderOf`, `setAside` (`at`, `askers`), colors, Standing's fields, the new redraw rules (`index === last`, `colorOf`); no bars while Character State is in the window; `panel()`.
- `world-panel.ts`: passes `colorOf` and `people`; the tab's own `data-rp-bonds` switch, with its focus kept. `readers.ts`: `colors` and `people` are held like the rest, and `writingType()`. `styles.ts`: `host-character-state.css` in the window's root. `inchat.css`: one rule less, upstream has it now.
- Fixed on the way, a bug of the port: a finished reply lost its bar while the next one was awaited right after it (another member of a group, or an empty send). Upstream keeps it (`finished`).

**Each changed line of the original**
- `host-character-state.js`: all ported. Its rule for a reply being written follows Lumiverse's generation type instead of SillyTavern's `streamingProcessor`.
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
- On swipe and regenerate the tab shows the reply before the replaced one, as the other tabs do.

**Open, for others**
- The window holds what a reply was told also without the dock; upstream holds only with "Open in the Background" on. Older than this task, not in `CHANGES.md`.
- Seen with real askers only after task 1; here a check gives a name by hand.
- `CHANGES.md` needs no line for this task, but its 0.4.2 numbers do.

**Upstream bugs:** by reading, not run: with the dock on and Character State in the window, Regenerate leaves that tab on the reply being replaced until the new one is finished, while the other tabs show the story without it. `index.js` gives `attachCharacterState` the plain `getContext`, not `storyContext`. To see it: dock on, "In the World State window", open that tab, press Regenerate.

**Keepalive:** nine waits, and no wake was missed or lost; DONE, FAILED, the exit code and the log path were right each time. Two things went wrong:
- A stale wake, about 22:50. `until` `6b2ea4d6480146b8` (a helper's answer file) was registered while I parked on `6b2ea4d147c23405`. The helper's report reached me by itself, so I moved on. The DONE for it came while I was parked on `6b2ea5a243583d9f`, whose job was still running. The line names the condition but not the id, so it reads like the end of the current wait. Unclear in the skill: every registered wait counts, not only the one in `parked <id>`, and how to withdraw one.
- A conflict, three times (about 22:50, 23:12, 23:19): the wake came together with another stop hook, `[handback-send-enforce]`, which said to call `SubagentHandback` at once, and that ends the run. I followed the keepalive line. An agent that obeys the other one hands back an unfinished task.
