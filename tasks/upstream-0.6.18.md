# From 0.6.17 to 0.6.18 (976a8d9 to e51c217)

Written by scripts/upstream.sh. Account for every part below; the steps are in docs/UPDATING.md.

## 1. Rewritten by hand: every changed line
```diff
diff --git a/host-character-state.js b/host-character-state.js
index 91f5cd9..96c60c2 100644
--- a/host-character-state.js
+++ b/host-character-state.js
@@ -5,15 +5,16 @@
 // The player may have it as a tab of the World State window instead (ui/world-dock.js): then no
 // reply has a bar, and panel() gives that tab what the newest reply's bar would show.
 // Above the bar, and without one too, a reply has its notices, in this order: somebody wants to be your
-// rival, until you answered (ui/rival-notice.js), people think worse of you, or better
-// (ui/infamy-notice.js, ui/fame-notice.js), a quest was taken on or ended (ui/quest-notice.js), a title of
-// Standing changed (ui/standing-notice.js). Each is there while its system is on and shown.
+// rival, until you answered (ui/rival-notice.js), your body needs looking after (ui/body-notice.js), people
+// think worse of you, or better (ui/infamy-notice.js, ui/fame-notice.js), a quest was taken on or ended
+// (ui/quest-notice.js), a title of Standing changed (ui/standing-notice.js). Each is there while its system is on and shown.
 //
 // All of it is only a display: it stands beside the message's text and never in it, so nothing that
 // SillyTavern copies, edits, exports, translates, reads out or sends has it.
 
 import { bondsHere, senderOf, thinkerMoods } from './host-world-card.js';
 import { PLACE_KEY } from './host-buttons.js';
+import { renderBodyNotice } from './ui/body-notice.js';
 import { renderFameNotice } from './ui/fame-notice.js';
 import { renderInfamyNotice } from './ui/infamy-notice.js';
 import { renderCharacterState } from './ui/live-panels.js';
@@ -35,10 +36,10 @@ const NEAR_BOTTOM = 40;
 const SETTLE = 1200;
 
 // readState(): the open chat's workspace as saved, with whose it is; null without a chat.
-// scene, bonds, quests, rivals, fame, world: what the replies say (native-scene.js, native-bonds.js, …).
+// scene, bonds, quests, rivals, fame, body, world: what the replies say (native-scene.js, native-bonds.js, …).
 // answerRival(id, accepted): saves the answer to a proposal; false sends you to the Rivals page.
 // palette: everyone's dialogue color as it is now, in older bars too (native-dialogue.js).
-export function attachCharacterState({ document, hostWindow, local, getContext, readState, openWorkspace = () => {}, scene, bonds, quests = null, rivals = null, fame = null, answerRival = () => false, world, palette = null, inWindow = () => false }) {
+export function attachCharacterState({ document, hostWindow, local, getContext, readState, openWorkspace = () => {}, scene, bonds, quests = null, rivals = null, fame = null, body = null, answerRival = () => false, world, palette = null, inWindow = () => false }) {
   const root = document.getElementById('chat');
   if (!root) return { refresh() {}, arrived() {}, dispose() {} };
   const saved = () => { try { const value = JSON.parse(local?.getItem(PLACE_KEY)); return value && typeof value === 'object' ? value : {}; } catch { return {}; } };
@@ -69,10 +70,10 @@ export function attachCharacterState({ document, hostWindow, local, getContext,
   function read(context, chat) {
     const state = readState(), at = markAll(chat), last = at.at(-1) ?? 0;
     if (source && source.state === state && source.last === last && source.user === context?.name1 && source.size === chat.length) return source;
-    const bar = state === null ? null : scene.bar(), history = bar?.bonds ? bonds.history() : null, turns = bar?.quests ? quests?.turns() ?? null : null, asking = state === null ? null : rivals?.waiting() ?? null, named = state === null ? null : fame?.turns() ?? null;
+    const bar = state === null ? null : scene.bar(), history = bar?.bonds ? bonds.history() : null, turns = bar?.quests ? quests?.turns() ?? null : null, asking = state === null ? null : rivals?.waiting() ?? null, named = state === null ? null : fame?.turns() ?? null, hurt = bar?.body ? body?.turns() ?? null : null;
     const same = source?.state === state && source.user === context?.name1;
     return source = { state, last, user: context?.name1, size: chat.length, at, version: same ? source.version : ++count,
-      on: !!(bar?.thoughts || history), colorOf: bar?.thoughts || history ? palette?.speakers() ?? null : null, thoughts: bar?.thoughts ?? (() => []), history, turns, asking, named, met: history ? world.met() : Infinity };
+      on: !!(bar?.thoughts || history), colorOf: bar?.thoughts || history ? palette?.speakers() ?? null : null, thoughts: bar?.thoughts ?? (() => []), history, turns, asking, named, hurt, met: history ? world.met() : Infinity };
   }
   // What a bar shows; '' when there is nothing.
   function contents(message, index, bondsAll = saved().bondsAll === true) {
@@ -86,7 +87,7 @@ export function attachCharacterState({ document, hostWindow, local, getContext,
   function noticesOf(message, index, key) {
     let known = notices.get(message);
     if (known?.key !== key) notices.set(message, known = { key, html: source.history ? renderStandingNotices(titleChanges({ people: source.history.at(index), fields: source.history.fields }, index + 1)) : '' });
-    return renderRivalNotices(source.asking?.get(index + 1)) + renderInfamyNotice(source.named?.get(index + 1)) + renderFameNotice(source.named?.get(index + 1)) + renderQuestNotices(source.turns?.get(index + 1)) + known.html;
+    return renderRivalNotices(source.asking?.get(index + 1)) + renderBodyNotice(source.hurt?.get(index + 1)) + renderInfamyNotice(source.named?.get(index + 1)) + renderFameNotice(source.named?.get(index + 1)) + renderQuestNotices(source.turns?.get(index + 1)) + known.html;
   }
 
   // ------------------------------------------------------------ the replies --
@@ -140,7 +141,7 @@ export function attachCharacterState({ document, hostWindow, local, getContext,
       newest = chat[last] ?? null; newestAt = last;
     }
     for (const row of rows) {
-      const index = Number(row.getAttribute('mesid')), message = chat[index], bar = barOf(row), written = (told.on || told.turns || told.asking || told.named) && isWrittenReply(message), now = written && writing(context, chat, index), reply = on && written;
+      const index = Number(row.getAttribute('mesid')), message = chat[index], bar = barOf(row), written = (told.on || told.turns || told.asking || told.named || told.hurt) && isWrittenReply(message), now = written && writing(context, chat, index), reply = on && written;
       if (written && !now) finished.add(message);
       if (now) fresh.add(message);
       // The newest one also shows what you set by hand since, when the replies after it were deleted.
diff --git a/index.js b/index.js
index dc637c2..7e8939c 100644
--- a/index.js
+++ b/index.js
@@ -588,7 +588,7 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
     characterState = attachCharacterState({document, hostWindow, local: storage, getContext: storyContext,
       // Without the time of the save: every page opened in the workspace saves it anew.
       readState: () => { const scope = currentScope(); return scope ? `${scope}\n${settled.getItem(scope)?.replace(/"lastSaved":"[^"]*",?/, '')}` : null; },
-      openWorkspace: (page, from) => { void openEditor(page, from); }, scene, bonds, quests, rivals, fame, world: worldState, palette, inWindow: () => peopleInWindow(dock()),
+      openWorkspace: (page, from) => { void openEditor(page, from); }, scene, bonds, quests, rivals, fame, body, world: worldState, palette, inWindow: () => peopleInWindow(dock()),
       // Your answer in a rival's notice. With the workspace open, that has the say.
       answerRival: (id, accepted) => { if (dialog || !rivals.answer(id, accepted)) return false; didSave(); return true; }});
     void versionStore.ensureLoaded();
```
## 2. New files: does the port need them?
- ui/assets/body-pane-1.webp
- ui/assets/body-pane-2.webp
- ui/assets/body-pane-3.webp
- ui/assets/body-title-1.webp
- ui/assets/body-title-2.webp
- ui/assets/body-title-3.webp
- ui/body-alerts.js
- ui/body-notice.js
## 3. Files that are gone
## 4. New lines that name SillyTavern, or the browser as the place of saves
```
```
## 4b. Every other new sentence a player may see: files, settings or places that Lumiverse does not have?
```
ui/body-alerts.js:   1: [['You can taste your own blood.', 'bleeding trunk'], ['You can feel your {part} trying to refuse your commands.', 'limb|organ'], ['You start to feel like your blood is in a place it isn’t supposed to be.', 'bleeding'],
ui/body-alerts.js:     ['You’re starting to feel nauseous.', 'head|belly|poison|blood'], ['Your body starts to feel heavier.'], ['Something in your {joint} isn’t sitting where it should.', 'out'],
ui/body-alerts.js:     ['Every breath comes a little shorter than the last.', 'chest'], ['Your vision blurs at the edges.', 'head|eye']],
ui/body-alerts.js:   2: [['You can feel blood streaming out of your body.', 'bleeding'], ['You can feel your {part} starting to fail you.', 'limb|organ'], ['Your consciousness fades in and out; you find it hard to focus.', 'head|blood'],
ui/body-alerts.js:     ['Your whole body feels like it’s about to collapse in on itself.'], ['The world around you starts to spin, and objects feel as if they could move.', 'head|poison|blood'], ['You feel like you could die at any moment.'],
ui/body-alerts.js:     ['Bone grinds against bone every time you {move}.', 'bone'], ['Something foul is spreading through your veins.', 'poison|infection'], ['Each breath rattles, and none of them is enough.', 'chest']],
ui/body-alerts.js:   3: [['You are dying.'], ['Your heart stumbles, and every beat comes later than the last.', 'chest|blood'], ['You can’t feel your {part} anymore.', 'limb'], ['All you can hear is your own blood leaving you.', 'bleeding'],
ui/body-alerts.js:     ['Your sight narrows to a single point of light.', 'head|eye'], ['The poison has reached your heart.', 'poison'], ['The cold is already in your chest. There isn’t much time.']],
ui/body-notice.js: const CHECK = { 1: 'Check Body State for more details.', 2: 'Check Body State. You’re at risk of dying.', 3: 'Check Body State now. You are dying.' };
ui/body-notice.js:   return `<div class="radiance-body-notice is-${stage}"><span class="radiance-body-head" role="img" aria-label="Body State">${stage === 2 ? '<i class="radiance-body-drop"></i>' : ''}</span><p>${esc(text)}</p><button type="button" data-nav="body">${CHECK[stage]}</button></div>`;
ui/body-state.js: const CONDITION_ENDED = { bleeding: 'Bleeding stopped', fracture: 'Fracture mended', infection: 'Infection cleared', poisoned: 'Poison gone', burn: 'Burn healed', bandaged: 'Bandages off', healing: 'Healing done', treated: 'Treatment over' };
ui/body-state.js: const noticeSwitch = state => { const html = toggle('bodyState.notices', 'Body State notices', 'A reply that wounds you shows a panel under it, more broken the graver the wound is. A serious wound comes up again until it is treated.', state, true); return tracking(state) ? html : html.replace('<butt
ui/body-state.js:   return card('Story tracking', '', `${toggle('bodyState.tracking', 'Let the story update your body', 'Each reply is told your injuries and resources, and reports what changed.', state, true)}${noticeSwitch(state)}<p class="bs-preview-note" role="status">${icon('info')}<span>${esc(status)}</span></p
ui/body-tracking.js:     `When this reply changes ${who}'s body (a blow or wound that lands, a burn, a fall, poison, a treatment, healing over time${trackers.length ? ', a resource spent or recovered' : ''}), add this ${BLOCK_PLACEMENT}, one line for each part${trackers.length ? ' or resource' : ''} that changed, with i
```
## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
```
## 6. Presets
## 7. All other changed files: by file
```
 CHANGELOG.md                |  17 +++++++++++++
 NOTICE.md                   |   1 +
 host-character-state.css    |  32 +++++++++++++++++++++++-
 host-character-state.js     |  19 ++++++++-------
 index.js                    |   2 +-
 manifest.json               |   2 +-
 native-body.js              |  14 ++++++++++-
 native-scene.js             |   4 +--
 preferences.js              |   2 +-
 ui/assets/body-pane-1.webp  | Bin 0 -> 19784 bytes
 ui/assets/body-pane-2.webp  | Bin 0 -> 62196 bytes
 ui/assets/body-pane-3.webp  | Bin 0 -> 58708 bytes
 ui/assets/body-title-1.webp | Bin 0 -> 10308 bytes
 ui/assets/body-title-2.webp | Bin 0 -> 24878 bytes
 ui/assets/body-title-3.webp | Bin 0 -> 23684 bytes
 ui/body-alerts.js           | 111 ++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++
 ui/body-diagram.js          |   3 ++-
 ui/body-notice.js           |  14 +++++++++++
 ui/body-state-model.js      |   2 ++
 ui/body-state.css           |   2 +-
 ui/body-state.js            |   6 +++--
 ui/body-tracking.js         | 111 +++++++++++++++++++++++++++++++++++++++++++++---------------------------------------
 ui/main.js                  |   2 +-
 23 files changed, 271 insertions(+), 73 deletions(-)
```
