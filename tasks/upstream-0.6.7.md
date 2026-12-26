# From 0.6.6 to 0.6.7 (b2a4a23 to 710df5b)

Written by scripts/upstream.sh. Account for every part below; the steps are in docs/UPDATING.md.

## 1. Rewritten by hand: every changed line
```diff
diff --git a/host-character-state.js b/host-character-state.js
index eef3e83..6dc6810 100644
--- a/host-character-state.js
+++ b/host-character-state.js
@@ -4,17 +4,21 @@
 // open and older ones are closed, and a closed one is drawn when it is opened.
 // The player may have it as a tab of the World State window instead (ui/world-dock.js): then no
 // reply has a bar, and panel() gives that tab what the newest reply's bar would show.
+// A reply that changed a title of Standing also has a notice of it (ui/standing-notice.js), above
+// the bar and without one, for as long as Standing is on and Bonds is shown.
 //
-// It is only a display: it stands beside the message's text and never in it, so nothing that
+// All of it is only a display: it stands beside the message's text and never in it, so nothing that
 // SillyTavern copies, edits, exports, translates, reads out or sends has it.
 
 import { bondsHere, senderOf, thinkerMoods } from './host-world-card.js';
 import { PLACE_KEY } from './host-buttons.js';
 import { renderCharacterState } from './ui/live-panels.js';
 import { isWrittenReply } from './ui/reply-blocks.js';
+import { renderStandingNotices, titleChanges } from './ui/standing-notice.js';
 import { icon } from './ui/ui.js';
 
 export const BAR_CLASS = 'radiance-cstate';
+export const NOTICES_CLASS = 'radiance-notices';
 // How long the first bars wait for their styles.
 const STYLES_WAIT = 3000;
 // This near to its end, the chat counts as being at the bottom: SillyTavern's line of swipes comes
@@ -36,8 +40,10 @@ export function attachCharacterState({ document, hostWindow, local, getContext,
   let ready = false, frame = 0, disposed = false, source = null, newest = null, newestAt = -1, count = 0;
   // By message: whether the player opened or closed its bar, and whether it stood in the chat finished.
   const byHand = new WeakMap(), finished = new WeakSet(), marks = new WeakMap(), nothing = new WeakMap();
-  // By bar: its message, its place in the chat, and what it was drawn from.
-  const drawn = new WeakMap();
+  // By message: what its notices say, and what they said when they last came in.
+  const notices = new WeakMap(), greeted = new WeakMap();
+  // By bar: its message, its place in the chat, and what it was drawn from. By notices: their markup.
+  const drawn = new WeakMap(), said = new WeakMap();
 
   // ------------------------------------------------------- what replies say --
   // A number for each message that stays the same while it and everything before it do.
@@ -68,6 +74,15 @@ export function attachCharacterState({ document, hostWindow, local, getContext,
       bonds: split && (split.people.length || split.starting.length) ? { ...split, fields: source.history.fields, at: index + 1 } : null });
   }
 
+  // The notices of a reply; '' when it changed no title. key: what they are read from.
+  function noticesOf(message, index, key) {
+    const known = notices.get(message);
+    if (known?.key === key) return known.html;
+    const html = source.history ? renderStandingNotices(titleChanges({ people: source.history.at(index), fields: source.history.fields }, index + 1)) : '';
+    notices.set(message, { key, html });
+    return html;
+  }
+
   // ------------------------------------------------------------ the replies --
   // While a reply is being written, or goes on, it has no bar, so its text stands at the end of the chat.
   function writing(context, chat, index) {
@@ -79,7 +94,20 @@ export function attachCharacterState({ document, hostWindow, local, getContext,
     return index === chat.length - 1 && (!finished.has(message) || now.type === 'swipe');
   }
   const isOpen = message => byHand.get(message) ?? (message === newest && saved().stateOpen !== false);
-  const barOf = row => { const block = row.querySelector('.mes_block'); return block ? [...block.children].find(node => node.classList.contains(BAR_CLASS)) ?? null : null; };
+  const partOf = (row, name) => { const block = row.querySelector('.mes_block'); return block ? [...block.children].find(node => node.classList.contains(name)) ?? null : null; };
+  const barOf = row => partOf(row, BAR_CLASS);
+  // The notices stand between the reply and its bar.
+  function announce(row, message, html) {
+    const block = row.querySelector('.mes_block'), known = partOf(row, NOTICES_CLASS);
+    if (!html || !block) { known?.remove(); return; }
+    const node = known ?? document.createElement('div');
+    // They come in once, under the reply that was just written.
+    node.className = `${NOTICES_CLASS} rw-ext${message === newest && greeted.get(message) !== html ? ' is-new' : ''}`;
+    greeted.set(message, html);
+    node.innerHTML = html;
+    said.set(node, html);
+    if (!known) block.insertBefore(node, barOf(row));
+  }
 
   // stay: the bar the player just used, which keeps its place on the screen.
   function sync(stay = null) {
@@ -98,6 +126,8 @@ export function attachCharacterState({ document, hostWindow, local, getContext,
       if (written && !now) finished.add(message);
       // The newest one also shows what you set by hand since, when the replies after it were deleted.
       const key = `${at[index]}|${version}|${index === last}`;
+      const news = written && !now ? noticesOf(message, index, key) : '', shown = partOf(row, NOTICES_CLASS);
+      if (news !== (shown ? said.get(shown) : '')) changes.push(() => announce(row, message, news));
       if (!reply || now || nothing.get(message) === key || !(index >= source.met || source.thoughts(message).length || source.history?.at(index).length)) { if (bar) changes.push(() => bar.remove()); continue; }
       const open = isOpen(message), known = bar && drawn.get(bar), full = `${key}|${open}|${open && saved().bondsAll === true}`;
       if (known?.key === full && known.message === message && (!open || known.colorOf === source.colorOf)) { known.index = index; continue; }
@@ -248,7 +278,7 @@ export function attachCharacterState({ document, hostWindow, local, getContext,
       for (const observer of observers) observer.disconnect();
       root.removeEventListener?.('scroll', settle);
       for (const type of HANDS) document.removeEventListener?.(type, byPlayer, { capture: true });
-      for (const row of root.children) barOf(row)?.remove();
+      for (const row of root.children) for (const name of [BAR_CLASS, NOTICES_CLASS]) partOf(row, name)?.remove();
       sheet?.remove();
     },
   };
```
## 2. New files: does the port need them?
- ui/standing-notice.js
## 3. Files that are gone
## 4. New lines that name SillyTavern, or the browser as the place of saves
```
```
## 4b. Every other new sentence a player may see: files, settings or places that Lumiverse does not have?
```
ui/bonds-panels.js:     <p class="w-hint">One reply moves Standing by ${reply} at most, and about ten replies together raise it by ${rise} or lower it by ${fall} at most. A great deed, such as saving their life, adds up to ${deed}. Serious harm costs ${harm[0]} to ${harm[1]} at once, and something that cannot be forgiv
```
## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
```
## 6. Presets
## 7. All other changed files: by file
```
 CHANGELOG.md             | 11 +++++++++++
 host-character-state.css | 18 ++++++++++++++++++
 host-character-state.js  | 40 +++++++++++++++++++++++++++++++++++-----
 manifest.json            |  2 +-
 ui/bonds-model.js        | 20 +++++++++++++++-----
 ui/bonds-panels.js       |  2 +-
 ui/standing-notice.js    | 56 ++++++++++++++++++++++++++++++++++++++++++++++++++++++++
 7 files changed, 137 insertions(+), 12 deletions(-)
```

# What became of it

**Part 1, `host-character-state.js`:** ported to `src/frontend/inchat/character-bar.ts`.
- `notices`, `noticesOf`: ported, by message id instead of message object.
- `greeted`, `is-new`: ported. The class goes once the notice has come in, or it would come in again whenever Lumiverse puts a reply that was scrolled away back on the page.
- `said`, `NOTICES_CLASS`, `partOf`, `announce`: ported in another form. The notices and the bar of a reply are one injected part (`Bar.notices`, `Bar.box`), so the notices always stand above the bar. Either can be there without the other.
- The line in `sync`: ported; as there, it does not ask whether the bars are in the World State window.
- `dispose`: the part goes as a whole (`drop`), as before.
- The comments: taken where they fit.

**Part 2, `ui/standing-notice.js`:** used as it is, imported by `character-bar.ts`. It names neither SillyTavern nor the browser.

**Part 4b, the hint on the Bonds page:** taken as it is; the settings it speaks of are on that page.

**Part 7:**
- `host-character-state.css`: taken as it is, with the margins, font and font size of the port's bar over it (`inchat.css`).
- `ui/bonds-model.js`, `ui/bonds-panels.js`: taken as they are. `manifest.json`, `CHANGELOG.md`: not used.
- Tests: `tests/inchat/browser.ts`, "a reply that changed a title of Standing says so, above its bar". The original's own tests of the reading run in `check.sh` (group `upstream`).
