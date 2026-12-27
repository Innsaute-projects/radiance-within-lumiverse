# From 0.6.8 to 0.6.16 (6d8aa3e to a1555ce)

Written by scripts/upstream.sh. Account for every part below; the steps are in docs/UPDATING.md.

## 1. Rewritten by hand: every changed line
```diff
diff --git a/host-character-state.js b/host-character-state.js
index 6dc6810..91f5cd9 100644
--- a/host-character-state.js
+++ b/host-character-state.js
@@ -4,16 +4,22 @@
 // open and older ones are closed, and a closed one is drawn when it is opened.
 // The player may have it as a tab of the World State window instead (ui/world-dock.js): then no
 // reply has a bar, and panel() gives that tab what the newest reply's bar would show.
-// A reply that changed a title of Standing also has a notice of it (ui/standing-notice.js), above
-// the bar and without one, for as long as Standing is on and Bonds is shown.
+// Above the bar, and without one too, a reply has its notices, in this order: somebody wants to be your
+// rival, until you answered (ui/rival-notice.js), people think worse of you, or better
+// (ui/infamy-notice.js, ui/fame-notice.js), a quest was taken on or ended (ui/quest-notice.js), a title of
+// Standing changed (ui/standing-notice.js). Each is there while its system is on and shown.
 //
 // All of it is only a display: it stands beside the message's text and never in it, so nothing that
 // SillyTavern copies, edits, exports, translates, reads out or sends has it.
 
 import { bondsHere, senderOf, thinkerMoods } from './host-world-card.js';
 import { PLACE_KEY } from './host-buttons.js';
+import { renderFameNotice } from './ui/fame-notice.js';
+import { renderInfamyNotice } from './ui/infamy-notice.js';
 import { renderCharacterState } from './ui/live-panels.js';
+import { renderQuestNotices } from './ui/quest-notice.js';
 import { isWrittenReply } from './ui/reply-blocks.js';
+import { renderRivalNotices } from './ui/rival-notice.js';
 import { renderStandingNotices, titleChanges } from './ui/standing-notice.js';
 import { icon } from './ui/ui.js';
 
@@ -29,19 +35,21 @@ const NEAR_BOTTOM = 40;
 const SETTLE = 1200;
 
 // readState(): the open chat's workspace as saved, with whose it is; null without a chat.
-// scene, bonds, world: what the replies say (native-scene.js, native-bonds.js, native-world.js).
+// scene, bonds, quests, rivals, fame, world: what the replies say (native-scene.js, native-bonds.js, …).
+// answerRival(id, accepted): saves the answer to a proposal; false sends you to the Rivals page.
 // palette: everyone's dialogue color as it is now, in older bars too (native-dialogue.js).
-export function attachCharacterState({ document, hostWindow, local, getContext, readState, openWorkspace = () => {}, scene, bonds, world, palette = null, inWindow = () => false }) {
+export function attachCharacterState({ document, hostWindow, local, getContext, readState, openWorkspace = () => {}, scene, bonds, quests = null, rivals = null, fame = null, answerRival = () => false, world, palette = null, inWindow = () => false }) {
   const root = document.getElementById('chat');
-  if (!root) return { refresh() {}, dispose() {} };
+  if (!root) return { refresh() {}, arrived() {}, dispose() {} };
   const saved = () => { try { const value = JSON.parse(local?.getItem(PLACE_KEY)); return value && typeof value === 'object' ? value : {}; } catch { return {}; } };
   // Kept where the World State window keeps its size.
   const remember = patch => { try { local?.setItem(PLACE_KEY, JSON.stringify({ ...saved(), ...patch })); } catch { /* Kept for this visit only. */ } };
   let ready = false, frame = 0, disposed = false, source = null, newest = null, newestAt = -1, count = 0;
   // By message: whether the player opened or closed its bar, and whether it stood in the chat finished.
   const byHand = new WeakMap(), finished = new WeakSet(), marks = new WeakMap(), nothing = new WeakMap();
-  // By message: what its notices say, and what they said when they last came in.
-  const notices = new WeakMap(), greeted = new WeakMap();
+  // By message: what its notices of Standing say, and what all of them said when they last came in.
+  // fresh: written just now, while the chat was open; an opened chat and a hand edit bring none.
+  const notices = new WeakMap(), greeted = new WeakMap(), fresh = new WeakSet();
   // By bar: its message, its place in the chat, and what it was drawn from. By notices: their markup.
   const drawn = new WeakMap(), said = new WeakMap();
 
@@ -61,10 +69,10 @@ export function attachCharacterState({ document, hostWindow, local, getContext,
   function read(context, chat) {
     const state = readState(), at = markAll(chat), last = at.at(-1) ?? 0;
     if (source && source.state === state && source.last === last && source.user === context?.name1 && source.size === chat.length) return source;
-    const bar = state === null ? null : scene.bar(), history = bar?.bonds ? bonds.history() : null;
+    const bar = state === null ? null : scene.bar(), history = bar?.bonds ? bonds.history() : null, turns = bar?.quests ? quests?.turns() ?? null : null, asking = state === null ? null : rivals?.waiting() ?? null, named = state === null ? null : fame?.turns() ?? null;
     const same = source?.state === state && source.user === context?.name1;
     return source = { state, last, user: context?.name1, size: chat.length, at, version: same ? source.version : ++count,
-      on: !!(bar?.thoughts || history), colorOf: bar?.thoughts || history ? palette?.speakers() ?? null : null, thoughts: bar?.thoughts ?? (() => []), history, met: history ? world.met() : Infinity };
+      on: !!(bar?.thoughts || history), colorOf: bar?.thoughts || history ? palette?.speakers() ?? null : null, thoughts: bar?.thoughts ?? (() => []), history, turns, asking, named, met: history ? world.met() : Infinity };
   }
   // What a bar shows; '' when there is nothing.
   function contents(message, index, bondsAll = saved().bondsAll === true) {
@@ -74,13 +82,11 @@ export function attachCharacterState({ document, hostWindow, local, getContext,
       bonds: split && (split.people.length || split.starting.length) ? { ...split, fields: source.history.fields, at: index + 1 } : null });
   }
 
-  // The notices of a reply; '' when it changed no title. key: what they are read from.
+  // The notices of a reply; '' when it has none. key: what those of Standing are read from; a quest's title can also change with a later reply.
   function noticesOf(message, index, key) {
-    const known = notices.get(message);
-    if (known?.key === key) return known.html;
-    const html = source.history ? renderStandingNotices(titleChanges({ people: source.history.at(index), fields: source.history.fields }, index + 1)) : '';
-    notices.set(message, { key, html });
-    return html;
+    let known = notices.get(message);
+    if (known?.key !== key) notices.set(message, known = { key, html: source.history ? renderStandingNotices(titleChanges({ people: source.history.at(index), fields: source.history.fields }, index + 1)) : '' });
+    return renderRivalNotices(source.asking?.get(index + 1)) + renderInfamyNotice(source.named?.get(index + 1)) + renderFameNotice(source.named?.get(index + 1)) + renderQuestNotices(source.turns?.get(index + 1)) + known.html;
   }
 
   // ------------------------------------------------------------ the replies --
@@ -96,17 +102,29 @@ export function attachCharacterState({ document, hostWindow, local, getContext,
   const isOpen = message => byHand.get(message) ?? (message === newest && saved().stateOpen !== false);
   const partOf = (row, name) => { const block = row.querySelector('.mes_block'); return block ? [...block.children].find(node => node.classList.contains(name)) ?? null : null; };
   const barOf = row => partOf(row, BAR_CLASS);
+  // Accept or Deny in a rival's notice, which goes away with the answer, and the line that opens a page.
+  function answered(event) {
+    const page = event.target?.closest?.('[data-nav]');
+    if (page) { openWorkspace(page.dataset.nav, page); return; }
+    const button = event.target?.closest?.('[data-rival]');
+    // A double click is one answer: by then the next rival's button stands in the same place.
+    if (button && event.detail > 1) return;
+    if (button && !answerRival(button.dataset.rival, button.dataset.answer === 'accept')) openWorkspace('rivals', button);
+  }
   // The notices stand between the reply and its bar.
-  function announce(row, message, html) {
+  function announce(row, message, html, isNew) {
     const block = row.querySelector('.mes_block'), known = partOf(row, NOTICES_CLASS);
-    if (!html || !block) { known?.remove(); return; }
+    if (!html || !block) { known?.remove(); return null; }
     const node = known ?? document.createElement('div');
     // They come in once, under the reply that was just written.
-    node.className = `${NOTICES_CLASS} rw-ext${message === newest && greeted.get(message) !== html ? ' is-new' : ''}`;
-    greeted.set(message, html);
+    const met = !!greeted.get(message)?.includes(html);
+    node.className = `${NOTICES_CLASS} rw-ext${message === newest && isNew && !met ? ' is-new' : ''}`;
+    if (!met) greeted.set(message, html);
     node.innerHTML = html;
     said.set(node, html);
-    if (!known) block.insertBefore(node, barOf(row));
+    if (known) return node;
+    node.addEventListener('click', answered);
+    return block.insertBefore(node, barOf(row));
   }
 
   // stay: the bar the player just used, which keeps its place on the screen.
@@ -122,12 +140,13 @@ export function attachCharacterState({ document, hostWindow, local, getContext,
       newest = chat[last] ?? null; newestAt = last;
     }
     for (const row of rows) {
-      const index = Number(row.getAttribute('mesid')), message = chat[index], bar = barOf(row), written = told.on && isWrittenReply(message), now = written && writing(context, chat, index), reply = on && written;
+      const index = Number(row.getAttribute('mesid')), message = chat[index], bar = barOf(row), written = (told.on || told.turns || told.asking || told.named) && isWrittenReply(message), now = written && writing(context, chat, index), reply = on && written;
       if (written && !now) finished.add(message);
+      if (now) fresh.add(message);
       // The newest one also shows what you set by hand since, when the replies after it were deleted.
       const key = `${at[index]}|${version}|${index === last}`;
-      const news = written && !now ? noticesOf(message, index, key) : '', shown = partOf(row, NOTICES_CLASS);
-      if (news !== (shown ? said.get(shown) : '')) changes.push(() => announce(row, message, news));
+      const isNew = !now && fresh.delete(message), news = written && !now ? noticesOf(message, index, key) : '', shown = partOf(row, NOTICES_CLASS);
+      if (news !== (shown ? said.get(shown) : '')) changes.push(() => { const node = announce(row, message, news, isNew); if (isNew && message === newest) opened = node; });
       if (!reply || now || nothing.get(message) === key || !(index >= source.met || source.thoughts(message).length || source.history?.at(index).length)) { if (bar) changes.push(() => bar.remove()); continue; }
       const open = isOpen(message), known = bar && drawn.get(bar), full = `${key}|${open}|${open && saved().bondsAll === true}`;
       if (known?.key === full && known.message === message && (!open || known.colorOf === source.colorOf)) { known.index = index; continue; }
@@ -189,32 +208,36 @@ export function attachCharacterState({ document, hostWindow, local, getContext,
   // ---------------------------------------------------------------- scrolling --
   // Bars come and go without moving what is being read: at the bottom the chat stays there, as
   // SillyTavern keeps it, and anywhere else the text in view stays where it was. The open bar of
-  // the newest reply takes the lower half of the view at most, so the reply's last lines stay in it.
+  // the newest reply takes the lower half of the view at most, and its notices with it three quarters, so
+  // the reply's last lines stay in it.
   function keepView(context, stay, change) {
     const follow = context?.powerUserSettings?.auto_scroll_chat_to_bottom !== false && !context?.powerUserSettings?.waifuMode;
     if (!root.getBoundingClientRect || !root.clientHeight) { change(); return; }
     const bottom = follow && !stay && root.scrollHeight - root.scrollTop - root.clientHeight <= NEAR_BOTTOM;
     const top = root.getBoundingClientRect().top, first = stay ?? [...root.querySelectorAll('.mes_text')].find(node => node.getBoundingClientRect().bottom > top + root.clientHeight / 4), was = first?.getBoundingClientRect().top;
     const opened = change();
-    if (opened && follow && !stay) settling = { bar: opened, until: Date.now() + SETTLE };
+    if (opened && follow && !stay) settling = { node: opened, until: Date.now() + SETTLE };
     if (bottom) {
-      root.scrollTop = Math.max(0, Math.min(root.scrollHeight, opened ? halfOf(opened) : Infinity));
+      root.scrollTop = Math.max(0, Math.min(root.scrollHeight, opened ? restAt(opened) : Infinity));
       return;
     }
     const moved = first?.isConnected ? first.getBoundingClientRect().top - was : 0;
     if (moved) root.scrollTop += moved;
   }
-  // Where the chat stands with a bar in the lower half of the view.
-  const halfOf = bar => root.scrollTop + bar.getBoundingClientRect().top - root.getBoundingClientRect().top - root.clientHeight / 2;
+  // Where the chat stands with a bar in the lower half of the view, and the notices above it in the lower three quarters.
+  const restAt = node => {
+    const at = (part, share) => part ? root.scrollTop + part.getBoundingClientRect().top - root.getBoundingClientRect().top - root.clientHeight * share : Infinity;
+    return Math.min(at(node.classList.contains(BAR_CLASS) ? node : null, 1 / 2), at(partOf(node.closest('.mes'), NOTICES_CLASS), 1 / 4));
+  };
   // SillyTavern took the chat to its end. The player's own scrolling is left alone.
   let settling = null;
   const settle = () => {
     if (!settling) return;
-    const { bar, until } = settling;
-    if (Date.now() > until || !bar.isConnected || !bar.classList.contains('is-open')) { settling = null; return; }
+    const { node, until } = settling;
+    if (Date.now() > until || !node.isConnected || (node.classList.contains(BAR_CLASS) && !node.classList.contains('is-open'))) { settling = null; return; }
     if (root.scrollHeight - root.scrollTop - root.clientHeight > NEAR_BOTTOM) return;
-    const half = halfOf(bar);
-    if (half < root.scrollTop) root.scrollTop = Math.max(0, half);
+    const rest = restAt(node);
+    if (rest < root.scrollTop) root.scrollTop = Math.max(0, rest);
   };
   const byPlayer = () => { settling = null; };
   const HANDS = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
@@ -272,6 +295,8 @@ export function attachCharacterState({ document, hostWindow, local, getContext,
   return {
     // The chat, the workspace or the persona changed.
     refresh,
+    // SillyTavern has the whole reply: one that came at once was never seen being written.
+    arrived(index) { const message = getContext()?.chat?.[index]; if (message && typeof message === 'object') fresh.add(message); },
     panel,
     dispose() {
       disposed = true;
diff --git a/host.css b/host.css
index fda852f..fff6052 100644
--- a/host.css
+++ b/host.css
@@ -158,7 +158,6 @@ body:has(#left-nav-panel.openDrawer) :is(#radiance-hud-window.is-docked, #radian
 :where(.rw-ext) :is(strong, b) { font-weight: 650; }
 :where(.rw-ext) small { font-size: inherit; }
 :where(.rw-ext) details > summary { cursor: pointer; }
-.rw-ext .rp-thread-card ul { list-style: disc; }
 .rw-ext .icon { display: inline-block; vertical-align: middle; flex-shrink: 0; width: 18px; height: 18px; }
 .rw-ext .btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 32px; padding: 5px 11px; border: 1px solid #e4edf425; border-radius: 6px; background: linear-gradient(135deg, #fffaf109, transparent), var(--surface2); color: var(--text); font-size: .8125rem; font-weight: 550; white-space: nowrap; text-decoration: none; transition: background .15s, border-color .15s; }
 .rw-ext .btn:hover { background: var(--surface3); border-color: #e4edf445; }
@@ -183,15 +182,10 @@ body:has(#left-nav-panel.openDrawer) :is(#radiance-hud-window.is-docked, #radian
 #radiance-hud-window .rp-tab-count { font-size: .8rem; }
 #radiance-hud-window .rp-panel { padding: 20px 22px 22px; }
 /* A little larger than the workspace's preview, for reading beside the chat. */
-#radiance-hud-window .rp-world-pill, #radiance-hud-window .rp-world-pill > span, #radiance-hud-window .rp-world-pill strong { font-size: .8125rem; }
-#radiance-hud-window .rp-atmosphere { font-size: .875rem; margin: 0 0 18px; }
-#radiance-hud-window .rp-elsewhere, #radiance-hud-window .rp-thread-card ul, #radiance-hud-window .rp-items > li { font-size: .875rem; }
 #radiance-hud-window .rp-panel-foot > span, #radiance-hud-window .rp-panel-caption { font-size: .8125rem; }
 #radiance-hud-window .rp-panel-foot:has(> span:empty) { border-top: 0; margin-top: 12px; padding-top: 0; justify-content: flex-start; }
 #radiance-hud-window .rp-panel-foot > span:empty { display: none; }
-#radiance-hud-window .rp-world-meta { margin-bottom: 16px; }
 #radiance-hud-window .rp-character dl > div, #radiance-hud-window .rp-facts > div { grid-template-columns: 104px minmax(0, 1fr); }
-#radiance-hud-window .rp-wealth { margin-bottom: 20px; }
 /* Your own card: its details in two columns. */
 #radiance-hud-window .rp-you:not(.is-compact) .rp-facts { grid-template-columns: repeat(auto-fill, minmax(max(320px, calc((100% - 20px) / 2)), 1fr)); column-gap: 20px; }
 /* Notes above the panels: Radiance Within is off, or Megumin Suite is also on. */
@@ -247,14 +241,6 @@ body:has(#left-nav-panel.openDrawer) :is(#radiance-hud-window.is-docked, #radian
 #radiance-hud-window .bs-live-picked-name { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
 #radiance-hud-window .bs-live-picked-name strong { margin-right: 2px; color: #f0e6cf; font-size: .95rem; }
 #radiance-hud-window .bs-live-picked p { margin: 0; color: #d5dfe4; font-size: .8125rem; line-height: 1.55; }
-#radiance-hud-window .bs-live-key { display: flex; flex-wrap: wrap; gap: 7px 14px; margin: 0; padding: 0; list-style: none; }
-#radiance-hud-window .bs-live-key li { display: flex; align-items: center; gap: 7px; min-width: 0; color: #b9c9d6; font-size: .75rem; line-height: 1.4; }
-#radiance-hud-window .bs-live-key li > i { display: grid; place-items: center; flex: none; width: 12px; height: 12px; border-radius: 50%; background: var(--injury-color); box-shadow: 0 0 0 2px color-mix(in srgb, var(--injury-color), transparent 75%); }
-#radiance-hud-window .bs-live-key li.is-lost > i { background: #0b1620; border: 1px solid #c9d5df; box-shadow: none; color: #e7eef4; }
-#radiance-hud-window .bs-live-key li.is-lost > i .icon { width: 8px; height: 8px; }
-#radiance-hud-window .bs-live-key li.is-unassessed > i { background: transparent; border: 1px dashed #9aaab8; box-shadow: none; }
-#radiance-hud-window .bs-live-key li.has-parts { color: #eef1ee; }
-#radiance-hud-window .bs-live-key li > small { padding: 0 6px; border-radius: 999px; background: #dce6ef14; color: #dfe7ea; font-size: .6875rem; font-variant-numeric: tabular-nums; }
 /* Trackers as rings. */
 #radiance-hud-window .bs-ring-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 8px; }
 #radiance-hud-window .bs-ring { display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; align-content: start; gap: 5px; min-width: 0; padding: 8px 6px 9px; border: 1px solid transparent; border-radius: 8px; color: inherit; text-align: center; }
@@ -291,7 +277,6 @@ body:has(#left-nav-panel.openDrawer) :is(#radiance-hud-window.is-docked, #radian
 #radiance-hud-window .bs-history-from { color: #9fb3c2; font-size: .75rem; }
 #radiance-hud-window .bs-history-arrow { color: #8fa8bb; font-size: .75rem; }
 #radiance-hud-window .bs-history-note { color: #b9c9d6; font-size: .78rem; }
-#radiance-hud-window .bs-live .bs-finding-symbols { margin-left: 0; }
 /* Narrower windows: the gear goes above, then one column. */
 @container rw-body-live (max-width: 860px) {
   #radiance-hud-window .bs-live { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
diff --git a/index.js b/index.js
index a835807..dc637c2 100644
--- a/index.js
+++ b/index.js
@@ -31,7 +31,7 @@ import { continueInNewChat, nextChatPlan } from './next-chat.js';
 import { dockSettings, peopleInWindow } from './ui/world-dock.js';
 import { isStoryReply, replyStamps, stamp } from './ui/reply-blocks.js';
 import { PREFERENCES_KEY, keepOwnSettings, keepStarts, preferencesKey, preferencesOf, sameSettings, shareSettings, withPreferences, withStarts } from './preferences.js';
-import { branchValues } from './chat-branch.js';
+import { branchLeft, branchValues } from './chat-branch.js';
 import { createPublicContext } from './story-runtime-context.js';
 import { createHostVersionStore, frameStatus, installFrame } from './engine-versions.js';
 import { createLiveAssembly } from './live-assembly.js';
@@ -187,6 +187,7 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
     const build = (base, names) => {
       const state = withPreferences(freshChatState(), base);
       for (const name of names) if (parentValues?.[name] != null && typeof parentValues[name] === typeof state.values[name] && Array.isArray(parentValues[name]) === Array.isArray(state.values[name])) state.values[name] = parentValues[name];
+      if (parentValues) state.values['systems.left'] = branchLeft(parentValues, names);
       return JSON.stringify(state);
     };
     // What is carried must pass the check every save passes, or the chat would open as
@@ -383,6 +384,10 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
     if (dialog) dismiss(true);
     buttons?.chatChanged();
   }
+  // After a chat's workspace was saved.
+  function didSave() {
+    summaryRule?.refresh(); dialogue?.refresh(); sounds?.refresh(); language?.refresh(); notebook?.refresh(); worldState?.refresh(); bonds?.refresh(); abilities?.refresh(); fame?.refresh(); rivals?.refresh(); family?.refresh(); relations?.refresh(); quests?.refresh(); seeds?.refresh(); writing?.refresh(); buttons?.refresh?.(); characterState?.refresh();
+  }
   function addFrame(scope, page = null) {
     freshTexts = new Map();
     homeText = null;
@@ -428,7 +433,7 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
       readActiveLore: () => readActiveLore(getContext),
       freshState: alone => freshState(scope, alone),
       closeWorkspace: () => setTimeout(() => { if (active?.scope === scope) dismiss(); }, 0),
-      didSave: () => {summaryRule?.refresh(); dialogue?.refresh(); sounds?.refresh(); language?.refresh(); notebook?.refresh(); worldState?.refresh(); bonds?.refresh(); abilities?.refresh(); fame?.refresh(); rivals?.refresh(); family?.refresh(); relations?.refresh(); quests?.refresh(); seeds?.refresh(); writing?.refresh(); buttons?.refresh?.(); characterState?.refresh();},
+      didSave,
       dev,
       hasChat: !home,
       dock: () => ({...dock(), room: buttons?.dockRoom?.() ?? 'none'}), setDock,
@@ -531,7 +536,7 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
     // Character thoughts and custom blocks, read from the latest reply.
     scene = attachScene({...nativeServices, innerChatter: () => live.innerChatter()});
     // Accepted rivals reach each story reply, and replies report what happens with them.
-    rivals = attachRivals(nativeServices);
+    rivals = attachRivals({...nativeServices, readFamily: () => family?.read()});
     // The family reaches each story reply, and replies report who joins it and what changes.
     family = attachFamily(nativeServices);
     // How the people around the player stand with each other, on stage and off.
@@ -583,7 +588,9 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
     characterState = attachCharacterState({document, hostWindow, local: storage, getContext: storyContext,
       // Without the time of the save: every page opened in the workspace saves it anew.
       readState: () => { const scope = currentScope(); return scope ? `${scope}\n${settled.getItem(scope)?.replace(/"lastSaved":"[^"]*",?/, '')}` : null; },
-      openWorkspace: (page, from) => { void openEditor(page, from); }, scene, bonds, world: worldState, palette, inWindow: () => peopleInWindow(dock())});
+      openWorkspace: (page, from) => { void openEditor(page, from); }, scene, bonds, quests, rivals, fame, world: worldState, palette, inWindow: () => peopleInWindow(dock()),
+      // Your answer in a rival's notice. With the workspace open, that has the say.
+      answerRival: (id, accepted) => { if (dialog || !rivals.answer(id, accepted)) return false; didSave(); return true; }});
     void versionStore.ensureLoaded();
     try { live.register(); } catch { /* The section check reports a missing slot. */ }
     const cleanup = await attachRuntime(getContext(), {live});
@@ -852,11 +859,11 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
     // A stopped stream saves its text after this event.
     setTimeout(() => settleContinue('final'), 0);
   });
-  on('MESSAGE_RECEIVED', (_index, type) => {
+  on('MESSAGE_RECEIVED', (index, type) => {
     // The continued text is saved: its dates are final.
     if (type === 'continue' || type === 'appendFinal') settleContinue('final');
     // A greeting, a line sent by a command or a picture is no story reply yet.
-    if (!['first_message', 'command', 'extension'].includes(type)) keepPlayed();
+    if (!['first_message', 'command', 'extension'].includes(type)) { keepPlayed(); characterState?.arrived(index); }
     notifyFrame();
   });
   onFirst('GENERATION_ENDED', () => { settleContinue('end'); notifyFrame(); });
```
## 2. New files: does the port need them?
- ui/assets/radiance-background-clean.webp
- ui/assets/radiance-sidebar-cat-doodle.webp
- ui/draw.js
- ui/fame-notice.js
- ui/infamy-notice.js
- ui/infamy.js
- ui/quest-notice.js
- ui/remembered.js
- ui/rival-notice.js
- ui/rivals-own.js
## 3. Files that are gone
- ui/assets/radiance-background-clean.png
- ui/assets/radiance-sidebar-cat-doodle.png
## 4. New lines that name SillyTavern, or the browser as the place of saves
```
host-character-state.js:     // SillyTavern has the whole reply: one that came at once was never seen being written.
ui/draw.js: // Giving #app new HTML makes every element a new one, and so every layer the browser painted them on. A phone without
```
## 4b. Every other new sentence a player may see: files, settings or places that Lumiverse does not have?
```
ui/fame-notice.js:   return lines.length ? `<div class="radiance-fame-notice">${mark('sparkle', '✨')}${paneOf(lines, { start: 'Due to your recent goodwill,', sees: 'recognize you as', highest: 'Renowned',
ui/fame-notice.js:     ending: highest => highest ? 'There is hardly anybody left who does not look up to you.' : 'Resume your actions, and people will look up to you even more.' })}${mark('sparkle', '✨')}${mark('shield', '🛡️')}${mark('shine', '')}</div>` : '';
ui/infamy-notice.js:   return `<div>${first}${rest}<button type="button" data-nav="reputation">Open the Fame/Infamy tab in the extension to view more details.</button></div>`;
ui/infamy-notice.js:   return lines.length ? `<div class="radiance-infamy-notice">${bone}${paneOf(lines, { start: 'Due to your recent choices,', sees: 'see you as', highest: 'Widely condemned',
ui/infamy-notice.js:     ending: highest => highest ? 'You have reached a point beyond return.' : 'Resume your actions, and you may reach a point beyond return.' })}${bone}${skull}</div>` : '';
ui/infamy.js:   deeds: [['Word among the people spreads about the things you’ve done.'], ['News about your recent course of action has caught up with the people.'], ['Conversations stop when you come near.', 'here'], ['The world knows what you did.', 'wide']],
ui/infamy.js:   rumors: [['There are bad rumors circling around you.'], ['{who} are looking away from you and whispering between each other.', 'here'], ['There are bad rumors about you circling among {who}.', 'away']],
ui/infamy.js:   bounty: [['You have a strange feeling of being followed.'], ['You feel people staring at you with odd intents.', 'here'], ['You feel like you’re being watched.'], ['A stranger looks at your face a moment too long.', 'here']],
ui/infamy.js:   tie: [['{who} recognize you as a member of {org}.', 'narrow'], ['The world now brands you as an associate of {org}.', 'wide']],
ui/infamy.js:   goodDeeds: [['The good things you’ve done have caught up with the people.'], ['Good news about you spreads like wildfire.'], ['The world seems better today.']],
ui/infamy.js:   goodRumors: [['There is pleasant news surrounding you.'], ['{who} offer you smiles and waves.', 'here place'], ['Girls shyly avert their gaze from you.', 'here place girls'], ['Men offer you winks and adore you.', 'here place men'], ['Children run ahead of you, laughing in joy.', 'here place'], ['
ui/infamy.js:   goodBounty: [['You can feel hostile stares from the shadows.'], ['Shady figures look at you before going about their business.'], ['You feel like someone is watching your every move.']],
ui/infamy.js:   goodTie: [['{who} recognize you as an associate of {org} and exchange good words about you with one another.', 'warm'], ['{who} invite you for tea.', 'warm here place'], ['The world knows you work for {org}.', 'wide'], ['{who} recognize you as an associate of {org}.', 'known narrow']],
ui/main.js:  <aside class="sidebar" aria-label="Radiance Within navigation"><div class="brand"><div class="brand-heading"><div class="brand-title">Radiance Within</div>${renderTokenButton()}<button class="icon-btn sidebar-close" data-action="close-nav" aria-label="Close navigation">${icon('close')}</button></di
ui/main.js:  draw(app,`<div class="app-shell">${renderSidebar()}<div class="main-shell" ${sidebarOpen?'inert':''}>${renderToolbar()}<main class="content-wrap" id="page-content" tabindex="-1">${renderPageHeader(tab)}${renderReleaseBanner()}${body}${away||!on?'':renderStoryReports(tab.id,state)}<footer class="con
ui/reputation-tracking.js:     if (view.started === false) return ['<Player_Reputation>', `Nothing is written down yet about what people have heard of ${who}. In this reply, ${BLOCK_PLACEMENT}, write down what groups already know or say about ${who}, as the persona, the character card, the lore and the story so far give it: a
ui/reputation.js:   return card('Story tracking', '', trackingRow + noticeRows + storyStatus(state, view) + `<div class="s-card-actions">${button(`${icon('eye')} See what the AI receives`, 'prompt', '', 'btn secondary')}${told && view.started !== false ? button(`${icon('refresh')} Let the story fill in what is missin
ui/reputation.js:   const typeFields = kind === 'bounty' ? `<section class="rp-editor-section"><h3>Notice details</h3><div class="form-grid">${field('Reward amount', input('amount', bounty.amount ?? 0, 'type="number" min="0" max="1000000000" step="0.01" required'))}${field('Currency', input('currency', bounty.currenc
ui/rival-notice.js:   return (waiting ?? []).map(({ id, name }) => `<div class="radiance-rival-notice">${sword}<div><p><b>${esc(name)}</b> would like to become your rival. Will you accept their proposal?</p><div class="radiance-rival-answers">${answer(id, 'accept', 'Accept')}${answer(id, 'deny', 'Deny')}</div><small>Ch
ui/rivals-tracking.js:   const strict = `New is only for someone who in earnest sets out to rival ${who}: a challenge, a vow to outdo ${who}, envy of what ${who} achieved, a grudge, or going after the same goal against ${who}. Teasing, scolding, flirting, a game for fun, a nameless attacker or a romantic partner is no riv
```
## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
```
## 6. Presets
- release/engine-format.js
## 7. All other changed files: by file
```
 CHANGELOG.md                               | 121 ++++++++++++++++++++++++++++++++++++++++++++++++++++++++
 NOTICE.md                                  |   2 +-
 chat-branch.js                             |  10 ++++-
 host-character-state.css                   |  69 ++++++++++++++++++++++++++++++--
 host-character-state.js                    |  89 ++++++++++++++++++++++++++---------------
 host.css                                   |  15 -------
 index.js                                   |  19 ++++++---
 manifest.json                              |   2 +-
 megumin-preset.js                          |   1 -
 native-bonds.js                            |   4 +-
 native-dialogue.js                         |   9 +++--
 native-quests.js                           |   8 ++++
 native-relations.js                        |   8 ++--
 native-reputation.js                       |  31 +++++++++++++--
 native-rivals.js                           |  35 ++++++++++++++--
 native-scene.js                            |   4 +-
 native-world-history.js                    |  11 +++---
 native-world.js                            |   8 ++--
 preferences.js                             |   2 +-
 release/engine-format.js                   |   1 -
 ui/abilities.js                            |   6 +--
 ui/assets/radiance-background-clean.png    | Bin 1993497 -> 0 bytes
 ui/assets/radiance-background-clean.webp   | Bin 0 -> 310064 bytes
 ui/assets/radiance-sidebar-cat-doodle.png  | Bin 1642674 -> 0 bytes
 ui/assets/radiance-sidebar-cat-doodle.webp | Bin 0 -> 315886 bytes
 ui/blocks.js                               |   3 +-
 ui/body-diagram.js                         |   1 -
 ui/bonds-model.js                          |  39 ++++++++++++------
 ui/bonds-panels.js                         |  13 +++---
 ui/bonds.css                               |   5 ---
 ui/building-diagram.css                    |   2 -
 ui/building-layout.js                      |   4 +-
 ui/building-people.js                      |  71 +++++++++++++++++++++++++++++----
 ui/building-track.js                       |  25 +++++++++---
 ui/dialogue-colors.css                     |   3 --
 ui/dialogue-colors.js                      |   8 ++--
 ui/draw.js                                 |  56 ++++++++++++++++++++++++++
 ui/fame-notice.js                          |  14 +++++++
 ui/family-diagram.js                       |   1 -
 ui/family-tree.css                         |   2 -
 ui/infamy-notice.js                        |  33 ++++++++++++++++
 ui/infamy.js                               | 149 +++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++
 ui/last-reply.js                           |  94 ++++++++++++++++++++++++++++++-------------
 ui/live-panels.css                         |   6 +--
 ui/live-panels.js                          |   5 +--
 ui/main.js                                 |  28 +++++++------
 ui/message-place.js                        |  27 ++++++++++++-
 ui/npc-relationships.css                   |   6 +--
 ui/quest-model.js                          |   3 +-
 ui/quest-notice.js                         |  14 +++++++
 ui/quest-state.js                          |   3 --
 ui/quest-tracking.js                       | 140 +++++++++++++++++++++++++++++++++++++++++++++++++++-------------
 ui/radiance.css                            |  21 +++++-----
 ui/remembered.js                           |  11 ++++++
 ui/reputation-model.js                     |  24 +++++++----
 ui/reputation-tracking.js                  | 114 ++++++++++++++++++++++++++++++++++++++++++-----------
 ui/reputation.css                          |  38 +++---------------
 ui/reputation.js                           |  23 +++++++----
 ui/rival-model.js                          |   3 --
 ui/rival-notice.js                         |  13 ++++++
 ui/rivals-own.js                           |  48 ++++++++++++++++++++++
 ui/rivals-tracking.js                      |  26 +++++++++++-
 ui/rivals.css                              |   6 ---
 ui/rivals.js                               |  53 ++++++-------------------
 ui/seeds.js                                |   2 +-
 ui/speaker-colors.js                       |  11 +++++-
 ui/standing-notice.js                      |   2 +-
 ui/standing.js                             |   6 ++-
 ui/story-panels.css                        |  11 +++---
 ui/story-panels.js                         |   4 +-
 ui/story-prose.js                          |   1 -
 ui/styles.css                              |  12 +++---
 ui/system-switch.js                        |   2 +-
 ui/workspace-state.js                      |  12 ++++--
 ui/world-clock.js                          |   4 +-
 ui/world-live.css                          |   2 +-
 ui/world-model.js                          | 120 +++++++++++++++++++++++++++++++++++--------------------
 ui/world-panels.js                         |  45 +++++++++++++++------
 ui/world-state.css                         |  22 -----------
 79 files changed, 1376 insertions(+), 470 deletions(-)
```

# What became of it

All eight versions were taken in one step: what they change in the files written by hand is about 280 lines of diff in all, and three of them mend the version before.

**Part 1**
- `host-character-state.js`: ported to `src/frontend/inchat/character-bar.ts`, line by line:
  - the order of the notices, `read()` with `turns`, `asking`, `named`, `noticesOf()`, `answered()`, the double click: as there.
  - `fresh`: the original marks a message while it sees it being written, and in `arrived()`. Here a message counts as fresh while the backend says that it is written, and one that was not in the chat at the last look does too; both for 3 seconds after the end, since the end and the text come as two messages in either order. An answer by hand ends it. Two small differences come of it, both only in whether notices move as they come: a hand edit within those 3 seconds can bring them in again, and a greeting, a command's line or another extension's message, which `arrived()` leaves out, counts as new too when it brings updates.
  - `restAt()`: ported to `settle()`: the bar in the lower half, the notices in the lower three quarters.
  - `is-new` goes only when the last animation in the notices has ended, as the light on a Fame notice runs longer. The original never takes it off; here Lumiverse puts rows back that were scrolled away.
- `index.js`:
  - `branchLeft`: ported to `src/core/core.ts`.
  - `attachRivals` with `readFamily`: ported to `src/core/core.ts`.
  - `didSave`: became a function only; the port's pages refresh by the change of the store.
  - `quests, rivals, fame, answerRival`: ported to `character-bar.ts` and `src/frontend/index.ts`; with the workspace open (`workspaceOpen()`) an answer is not saved, as there. A refused save is told (`RadianceClient.byHand`).
  - `characterState?.arrived(index)`: see `fresh`.
- `host.css`: only rules that nothing used are gone; taken as it is.

**Part 2**
- The two pictures: the build puts smaller copies of the same ones in (`scripts/build-workspace.ts`).
- `ui/draw.js`: the port's own fix, now the original's. `src/workspace/draw.ts`, its three patches, its test and the gold rules of `frame.css` are gone; the test for gold stays.
- `ui/fame-notice.js`, `ui/infamy-notice.js`, `ui/quest-notice.js`, `ui/rival-notice.js`: drawn by `character-bar.ts`. No sentence names SillyTavern or a place that is not there; none stores anything.
- `ui/infamy.js`, `ui/remembered.js`, `ui/rivals-own.js`: come along by themselves.

**Part 3:** the two PNGs; the patch for the cat and `BACKGROUND` in the build name the new files.

**Part 4:** comments only.

**Part 4b:** taken as they are. They speak of the Fame/Infamy and Rivals tabs, which the port has, or go to the model.

**Part 5:** nothing new from `host-state.js`, and `ui/main.js` asks its host for no new member. `readReputation()` has a new field, `admirers`, which `native-reputation.js` fills from `getContext().powerUserSettings.persona_description`: given by `src/compat/context.ts` from the new `ChatContext.personaText`.

**Part 6:** `release/engine-format.js` lost a helper nothing used. The presets are the same.

**Part 7:** every other file runs as it is. `preferences.js`: the two new switches are among the settings that carry over. `chat-branch.js`: used by `core.ts`. `ui/message-place.js`: used by `src/frontend/next-chat.ts`, which passes the same arguments. `host-character-state.css`: its `--mainFontSize` is set in `inchat.css`. `manifest.json`, `CHANGELOG.md`, `NOTICE.md`: not used.

**Size:** the workspace page is 2.71 MB, so its own limit in `tests/workspace/build.test.ts` went from 2.7 to 2.8 MB: the original's code grew.

**Contracts:** one line of the port's own, `personaText` (D-41), and 21 lines from the original: two saved switches, `reputation.turns`, and the three lines of the Fame instruction, all from `ui/reputation-tracking.js`.
