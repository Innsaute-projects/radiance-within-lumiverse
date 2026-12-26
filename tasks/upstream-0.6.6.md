# From 0.6.4 to 0.6.6 (41be75b to b2a4a23)

Written by scripts/upstream.sh. Account for every part below; the steps are in docs/UPDATING.md.

## 1. Rewritten by hand: every changed line
```diff
diff --git a/index.js b/index.js
index cb11536..bc44e07 100644
--- a/index.js
+++ b/index.js
@@ -422,7 +422,7 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
       readQuests: () => quests?.read(),
       readColors: () => palette?.read(),
       readBlocks: () => scene?.read() ?? null,
-      readWriting: window => writing?.read(window),
+      readWriting: (window, own) => writing?.read(window, own),
       useRelease: options => useRelease(getContext, options),
       presetEdited: async () => selectedMode(getContext()) === 'release' && !await matchesRelease(getContext()),
       readActiveLore: () => readActiveLore(getContext),
```
## 2. New files: does the port need them?
- ui/join-entries.css
- ui/join-entries.js
- ui/loose-lines.js
- ui/own-phrases.js
## 3. Files that are gone
## 4. New lines that name SillyTavern, or the browser as the place of saves
```
```
## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
diff --git a/host-state.js b/host-state.js
index 1de208b..b33393d 100644
--- a/host-state.js
+++ b/host-state.js
@@ -1,3 +1,5 @@
+import { normalizeOwnPhrases } from './ui/own-phrases.js';
+
 // Stored separately from ST settings, presets, chat files and the standalone preview.
 const KEY_PREFIX = 'radiance-within:host-manual:v1:';
 const MAX_CODE_UNITS = 4_000_000;
@@ -158,9 +160,9 @@ export function openWorkspace({key, storage, rawStorage = storage, isCurrent, ha
       assertCurrent();
       return parseForFrame(JSON.stringify(readColors?.() ?? null));
     },
-    readWriting(window) {
+    readWriting(window, own) {
       assertCurrent();
-      return parseForFrame(JSON.stringify(readWriting?.(['6', '10', '20'].includes(window) ? window : undefined) ?? null));
+      return parseForFrame(JSON.stringify(readWriting?.(['6', '10', '20'].includes(window) ? window : undefined, Array.isArray(own) ? normalizeOwnPhrases(own) : undefined) ?? null));
     },
     // Adds and selects the Radiance Within preset (Prompts only; samplers stay as they are).
     // The SillyTavern lore this chat is reading, for Abilities and story currencies.
```
## 6. Presets
## 7. All changed files
```
 CHANGELOG.md                 |  35 +++++++
 host-state.js                |   6 +-
 host-world-card.js           |  12 +--
 index.js                     |   2 +-
 manifest.json                |   2 +-
 native-body.js               |   8 +-
 native-dialogue.js           |  35 ++++---
 native-notebook.js           |  12 ++-
 native-reputation.js         |  14 +--
 native-writing.js            |  10 +-
 preferences.js               |   2 +-
 ui/abilities-model.js        | 222 +++++++++++++++++++++++++++++++++++++-------
 ui/body-tracking.js          | 160 +++++++++++++++++++++++++-------
 ui/bonds-model.js            | 418 +++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++----------------------
 ui/bonds-panels.js           |  47 ++++++++--
 ui/building-floors.js        |   7 +-
 ui/building-people.js        |  19 +++-
 ui/building-track.js         |  59 ++++++++++--
 ui/family-model.js           |   3 +-
 ui/family-tracking.js        | 190 +++++++++++++++++++++++++++++++-------
 ui/family-tree.js            |  37 +++++++-
 ui/index.html                |   1 +
 ui/join-entries.css          |  22 +++++
 ui/join-entries.js           |  44 +++++++++
 ui/last-reply.js             |   9 ++
 ui/loose-lines.js            |  58 ++++++++++++
 ui/main.js                   |   5 +-
 ui/notebook-model.js         | 134 ++++++++++++++++++---------
 ui/npc-relationship-model.js |  12 +++
 ui/npc-relationships.css     |   2 +-
 ui/npc-relationships.js      |  22 ++++-
 ui/own-phrases.js            |  69 ++++++++++++++
 ui/quest-tracking.js         | 158 +++++++++++++++++++++++++------
 ui/relations-tracking.js     |  99 +++++++++++++++-----
 ui/reply-panels.js           |  84 ++++++++++++++---
 ui/reputation-model.js       |   3 +-
 ui/reputation-tracking.js    | 185 ++++++++++++++++++++++++++++++-------
 ui/reputation.js             |  48 ++++++++--
 ui/rivals-tracking.js        | 131 +++++++++++++++++++++-----
 ui/seeds-model.js            |  68 ++++++++++----
 ui/standing.js               |   8 ++
 ui/story-due.js              |   4 +-
 ui/story-names.js            |  36 +++++++-
 ui/story-panels.js           |  19 +++-
 ui/workspace-state.js        |   2 +
 ui/world-clock.js            |  45 +++++++++
 ui/world-model.js            | 221 +++++++++++++++++++++++++++++++++++---------
 ui/writing-check-model.js    | 141 ++++++++++++++++++----------
 ui/writing-check.css         |   1 +
 ui/writing-check.js          |  51 +++++++++--
 50 files changed, 2394 insertions(+), 588 deletions(-)
```
