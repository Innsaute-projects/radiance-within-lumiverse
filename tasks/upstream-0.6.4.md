# From 0.6.3 to 0.6.4 (e3a7e4d to 41be75b)

Written by scripts/upstream.sh. Account for every part below; the steps are in docs/UPDATING.md.

## 1. Rewritten by hand: every changed line
```diff
diff --git a/index.js b/index.js
index 445354a..cb11536 100644
--- a/index.js
+++ b/index.js
@@ -26,6 +26,8 @@ import { attachReplyVeil } from './ui/reply-veil.js';
 import { attachHostButtons } from './host-buttons.js';
 import { attachCharacterState } from './host-character-state.js';
 import { freshChatState, normalizeState } from './ui/workspace-state.js';
+import { attachSummaryRule } from './summary-rule.js';
+import { continueInNewChat, nextChatPlan } from './next-chat.js';
 import { dockSettings, peopleInWindow } from './ui/world-dock.js';
 import { isStoryReply, replyStamps, stamp } from './ui/reply-blocks.js';
 import { PREFERENCES_KEY, keepOwnSettings, keepStarts, preferencesKey, preferencesOf, sameSettings, shareSettings, withPreferences, withStarts } from './preferences.js';
@@ -72,7 +74,7 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
   let language = null;
   let notebook = null;
   let worldState = null;
-  let historyFilter = null, secretFilter = null, replyVeil = null;
+  let historyFilter = null, secretFilter = null, replyVeil = null, summaryRule = null;
   let buttons = null;
   let characterState = null;
   let returnTo = null;
@@ -426,10 +428,17 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
       readActiveLore: () => readActiveLore(getContext),
       freshState: alone => freshState(scope, alone),
       closeWorkspace: () => setTimeout(() => { if (active?.scope === scope) dismiss(); }, 0),
-      didSave: () => {dialogue?.refresh(); sounds?.refresh(); language?.refresh(); notebook?.refresh(); worldState?.refresh(); bonds?.refresh(); abilities?.refresh(); fame?.refresh(); rivals?.refresh(); family?.refresh(); relations?.refresh(); quests?.refresh(); seeds?.refresh(); writing?.refresh(); buttons?.refresh?.(); characterState?.refresh();},
+      didSave: () => {summaryRule?.refresh(); dialogue?.refresh(); sounds?.refresh(); language?.refresh(); notebook?.refresh(); worldState?.refresh(); bonds?.refresh(); abilities?.refresh(); fame?.refresh(); rivals?.refresh(); family?.refresh(); relations?.refresh(); quests?.refresh(); seeds?.refresh(); writing?.refresh(); buttons?.refresh?.(); characterState?.refresh();},
       dev,
       hasChat: !home,
       dock: () => ({...dock(), room: buttons?.dockRoom?.() ?? 'none'}), setDock,
+      summaries: () => summaryRule?.read() ?? null, setSummaries: on => summaryRule?.set(on) ?? false,
+      nextChat: () => home ? null : nextChatPlan(getContext()),
+      // The window closes when the new chat opens, so SillyTavern's own message says that it did.
+      continueChat: async (state, count) => {
+        await continueInNewChat({ getContext, scope, storage: { setItem: storage.setItem, removeItem: key => hostWindow.localStorage.removeItem(key) }, state, count, fetch: (...args) => hostWindow.fetch(...args), busy: () => Boolean(document.body?.dataset?.generating) || !frameCurrent() });
+        hostWindow.toastr?.success?.('Your story goes on here. The old chat is still in your chat list.', 'Radiance Within', { timeOut: 9000 });
+      },
       sharing, setSharing: on => { const done = setSharing(on === true, scope); if (done) { notifyFrame(); buttons?.refresh?.(); characterState?.refresh(); } return done; },
       // Without a chat there are no replies, records or speakers to read.
       ...(home ? Object.fromEntries(CHAT_READERS.map(name => [name, () => null])) : {}),
@@ -529,12 +538,17 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
     relations = attachRelations(nativeServices);
     // The writing check reads recent replies locally; it never edits one or calls a model.
     writing = attachWriting(nativeServices);
+    const chatTags = () => { const scope = currentScope(); if (!scope) return []; try { return customBlockTags(JSON.parse(settled.getItem(scope))?.values); } catch { return []; } };
     // Old hidden update blocks stay out of the history replies read and the lorebook scan.
     historyFilter = attachHistoryFilter(hostWindow, { isActive: () => radianceActive(getContext()),
       // The chat's custom blocks are reply panels too, and leave the history the same way.
-      extraTags: () => { const scope = currentScope(); if (!scope) return []; try { return customBlockTags(JSON.parse(settled.getItem(scope))?.values); } catch { return []; } } });
+      extraTags: chatTags });
     // Truths and seeds stay out of what other extensions send, such as a summary of the chat.
     secretFilter = attachSecretFilter({ getContext, isActive: () => radianceActive(getContext()) });
+    // Every hidden block stays out of the summaries Summaryception writes.
+    summaryRule = attachSummaryRule({ getContext, isActive: () => selectedRelease(getContext()), extraTags: chatTags,
+      isLoaded: () => Boolean(document.querySelector('script[src*="ummaryception/"]') || document.getElementById('sc_enabled')) });
+    summaryRule.refresh();
     // The hidden blocks of a reply stay unread while it streams in.
     replyVeil = attachReplyVeil({ getContext });
     publicContext = createPublicContext({...nativeServices,readWorld:()=>story.read(getContext().chat,requests.receiptFor).world});
@@ -850,13 +864,14 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
   }
   hostWindow.addEventListener('pagehide', dispose);
   for (const event of ['CHARACTER_MESSAGE_RENDERED','MESSAGE_SWIPED','MESSAGE_EDITED','MESSAGE_DELETED','MORE_MESSAGES_LOADED','OAI_PRESET_CHANGED_AFTER']) on(event,()=>dialogue?.refresh());
+  for (const event of ['CHAT_CHANGED','OAI_PRESET_CHANGED_AFTER','MAIN_API_CHANGED']) on(event,()=>summaryRule?.refresh());
   // The World State pop-up follows replies, edits, swipes and the preset in use.
   for (const event of ['MESSAGE_RECEIVED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED','MESSAGE_EDITED','MESSAGE_UPDATED','MESSAGE_DELETED','OAI_PRESET_CHANGED_AFTER','GENERATION_ENDED']) on(event,()=>buttons?.refresh?.());
   // The bar under each reply follows the same, and what SillyTavern draws again without saying so.
   for (const event of ['CHAT_CHANGED','CHAT_LOADED','PERSONA_CHANGED','MESSAGE_RECEIVED','CHARACTER_MESSAGE_RENDERED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED','MESSAGE_EDITED','MESSAGE_UPDATED','MESSAGE_DELETED','MORE_MESSAGES_LOADED','GENERATION_ENDED','GENERATION_STOPPED']) on(event,()=>characterState?.refresh());
   if (types.APP_READY) on('APP_READY', ready);
   else void ready();
-  return {dispose, get disposed() { return disposed; }};
+  return {dispose, leave: () => summaryRule?.leave(), get disposed() { return disposed; }};
 }
 
 // A page restored from the browser's back-forward cache was put away with the host
@@ -871,6 +886,7 @@ export function activate() {
   }
 }
 export function deactivate() {
+  globalThis[instanceKey]?.leave?.();
   globalThis[instanceKey]?.dispose();
   delete globalThis[instanceKey];
 }
```
## 2. New files: does the port need them?
- next-chat.js
- summary-rule.js
- ui/message-place.js
## 3. Files that are gone
## 4. New lines that name SillyTavern, or the browser as the place of saves
```
index.js:       // The window closes when the new chat opens, so SillyTavern's own message says that it did.
next-chat.js:   // SillyTavern's own Summarize keeps its summary in the message it was made after.
next-chat.js:   } catch { throw new Error('SillyTavern did not answer. Check that it is still running.'); }
next-chat.js:   try { storage.setItem(key, text); } catch { throw new Error('Your browser’s storage is full, so no new chat was made. Delete chats you no longer need, then try again.'); }
summary-rule.js: // the "Alter Outgoing Prompt" scripts of SillyTavern's Regex extension over every message
summary-rule.js: // SillyTavern runs the script on story requests too. It takes out no more there than
summary-rule.js: // The script's pattern, as SillyTavern's Regex extension writes one. extraTags: the chat's
ui/settings-panel.js:   regex: 'SillyTavern’s Regex extension is off, so this has no effect. Turn it on under Extensions, Manage extensions.',
ui/settings-panel.js:     + '<p class="settings-note">Your chat and your trackers stay as they are, and so do summaries already written. It works through a rule in SillyTavern’s Regex list, “Radiance Within: keep tracker notes out of summaries”.</p>', 'settings-summaries');
```
## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
diff --git a/host-state.js b/host-state.js
index 280b69a..1de208b 100644
--- a/host-state.js
+++ b/host-state.js
@@ -34,7 +34,7 @@ function validateState(value) {
 }
 
 // One atomic value per scope; an open panel refuses to overwrite an intervening edit.
-export function openWorkspace({key, storage, rawStorage = storage, isCurrent, hasChat = true, sharing, setSharing, dock, setDock, parseForFrame = JSON.parse, readPresetName, readPresetMode, readReleaseStatus,
+export function openWorkspace({key, storage, rawStorage = storage, isCurrent, hasChat = true, sharing, setSharing, dock, setDock, summaries, setSummaries, nextChat, continueChat, parseForFrame = JSON.parse, readPresetName, readPresetMode, readReleaseStatus,
   readStoryUpdates, requestStoryUpdate,
   lookupFamilyCards,
   currentSpeaker, inspectDialogue, didSave, queuePublicContext, publicContextStatus, readNotebook, readWorldState, readWorldChanges, readBonds, readAbilities, readReputation, readRivals, readFamily, readRelations, readSeeds, readBody, readQuests, readColors, readBlocks, readWriting, useRelease, presetEdited, readActiveLore, dev, freshState, closeWorkspace}) {
@@ -78,6 +78,16 @@ export function openWorkspace({key, storage, rawStorage = storage, isCurrent, ha
     // "Open in the Background": the choices, and what the window finds beside the chat.
     get dock() { assertCurrent(); return copy(dock?.() ?? null); },
     setDock(patch) { assertCurrent(); return setDock?.(JSON.parse(JSON.stringify(patch ?? null))) === true; },
+    // Whether Summaryception gets our notes: { on, why }, or null without it.
+    get summaries() { assertCurrent(); return copy(summaries?.() ?? null); },
+    setSummaries(on) { assertCurrent(); return setSummaries?.(on === true) === true; },
+    // What "Continue in a new chat" would take along, or null; and doing it.
+    get nextChat() { assertCurrent(); return copy(nextChat?.() ?? null); },
+    async continueChat(state, count) {
+      assertCurrent();
+      if (!read || damaged) throw new Error('This chat’s workspace could not be read, so it cannot go along.');
+      return continueChat?.(JSON.parse(JSON.stringify(state)), Number(count));
+    },
     get presetName() {
       assertCurrent();
       return readPresetName?.();
```
## 6. Presets
## 7. All changed files
```
 CHANGELOG.md            | 13 +++++++++++++
 README.md               |  4 ++++
 host-state.js           | 12 +++++++++++-
 index.js                | 24 ++++++++++++++++++++----
 manifest.json           |  2 +-
 native-abilities.js     | 14 +++++++++-----
 native-story-time.js    |  6 +++---
 next-chat.js            | 83 ++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++
 summary-rule.js         | 87 ++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++
 ui/abilities-live.js    |  3 ++-
 ui/abilities-model.js   | 90 +++++++++++++++++++++++++++++++++++++++++++++++++++++++++++------------------------------
 ui/abilities.js         | 26 +++++++++++++++++++-------
 ui/bonds-model.js       |  9 +++++----
 ui/bonds-panels.js      |  5 +++--
 ui/family-model.js      |  3 ++-
 ui/inventory-log.js     |  3 ++-
 ui/live-panels.js       |  3 ++-
 ui/main.js              | 30 +++++++++++++++++++++++++++++-
 ui/message-place.js     | 35 +++++++++++++++++++++++++++++++++++
 ui/notebook-model.js    | 11 ++++++-----
 ui/npc-relationships.js |  2 +-
 ui/quest-model.js       |  3 ++-
 ui/quest-state.js       |  2 +-
 ui/reply-blocks.js      |  3 ++-
 ui/reputation-model.js  |  5 +++--
 ui/reputation.js        |  5 +++--
 ui/rival-model.js       |  5 +++--
 ui/rivals.js            |  3 ++-
 ui/seeds-model.js       |  3 ++-
 ui/seeds.js             |  2 +-
 ui/settings-panel.js    | 18 +++++++++++++++++-
 ui/story-panels.js      |  7 ++++---
 ui/system-switch.js     | 16 ++++++++++++++++
 ui/ui.js                |  1 +
 ui/world-model.js       | 11 ++++++-----
 ui/world-panels.js      |  5 +++--
 36 files changed, 463 insertions(+), 91 deletions(-)
```

## Accounting (task 13)
"Left out (S)": there is no Summaryception in Lumiverse, so `summaries` is never there and its card never shows. Keeping
hidden blocks out of summaries is Lumiverse's memory's case, which `src/backend/memory-script.ts` covers already.

### Part 1, `index.js`, each changed line
| Changed | What became of it |
|---|---|
| import `attachSummaryRule` | left out (S) |
| import `continueInNewChat`, `nextChatPlan` | ported: `src/frontend/next-chat.ts` makes the chat, `src/workspace/bridge.ts` asks for the plan |
| `summaryRule = null` in the variables | left out (S) |
| `didSave`: `summaryRule?.refresh()` first | left out (S); the rest of the line is unchanged and was ported before |
| `summaries`, `setSummaries` | left out (S): the bridge gives neither, `host-state.js` answers null and false |
| `nextChat: () => home ? null : nextChatPlan(getContext())` | ported to `bridge.ts`, the same words over the frame's own copy of the chat |
| `continueChat`, its comment | ported: `bridge.ts` -> frame message `continueChat` -> `workspace-window.ts` -> `next-chat.ts` |
| `storage.setItem` (records) | ported: backend call `saveRecords` (`user-session.ts`), after the import, as only then the key is known |
| `storage.removeItem` (on failure) | ported: the new chat is deleted again; Lumiverse's `CHAT_DELETED` takes its records, and `saveRecords` drops what it could not write |
| `fetch` with `hostWindow` | ported: the page's own `fetch`, signed in by cookie |
| `busy`: a generation or `!frameCurrent()` | ported: this chat is generating, the window was closed, or another chat is open |
| toast "Your story goes on here...", `timeOut: 9000` | ported: the `toast` call, which now takes a `duration` |
| `chatTags` taken out of the history filter; `extraTags: chatTags` | left out: a refactor for the summary rule; the port cleans history in `chat-session.ts` (`forHistory`) |
| `attachSummaryRule(...)`, `summaryRule.refresh()`, their comment | left out (S) |
| `CHAT_CHANGED`, `OAI_PRESET_CHANGED_AFTER`, `MAIN_API_CHANGED` refresh the rule | left out (S) |
| returned `leave: () => summaryRule?.leave()`; `deactivate` calls it | left out (S): the port wrote no rule that would have to rest |

### Part 2, new files
| File | What became of it |
|---|---|
| `next-chat.js` | only `index.js` imports it: counterpart `src/frontend/next-chat.ts`. `nextChatPlan`, `startOf`, `nextName` are imported from it; `continueInNewChat` (SillyTavern's routes) is not bundled; `earlierHistory` is Summaryception's |
| `summary-rule.js` | left out (S) |
| `ui/message-place.js` | comes along by itself: pages import it; `movedPlaces` is used by `next-chat.ts` |

### Part 4, sentences
| Line | What became of it |
|---|---|
| `index.js` comment "SillyTavern's own message says that it did" | comment only; in `next-chat.ts` it says Lumiverse |
| `next-chat.js` comment about SillyTavern's Summarize | Lumiverse keeps its summary in the chat (`loom_summary`), which goes along with the metadata |
| "SillyTavern did not answer. Check that it is still running." | "Lumiverse did not answer. Check that it is still running." (`next-chat.ts`) |
| "Your browser’s storage is full, ..." | "Lumiverse’s storage is full, so no new chat was made. ..." (`next-chat.ts`) |
| `summary-rule.js`, two comments | left out (S) |
| `settings-panel.js`, the `regex` reason and the note about the Regex list | never shown (S); already in the list of `tests/workspace/patches.test.ts`. No patch |

### Part 5, what the workspace asks of its host
| Member | Answer in `src/workspace/bridge.ts` |
|---|---|
| `summaries`, `setSummaries` | none: null, so the card is not drawn (S) |
| `nextChat` | `nextChatPlan(core.getContext())`, null without a chat (the button is then not there) |
| `continueChat` | asks the window around the frame; `host-state.js` refuses first when the workspace could not be read |

Parts 3 and 6 are empty.
