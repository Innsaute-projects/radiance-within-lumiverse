# From 0.6.18 to 0.6.19 (e51c217 to 130a4a8)

Written by scripts/upstream.sh. Account for every part below; the steps are in docs/UPDATING.md.

## 1. Rewritten by hand: every changed line
```diff
diff --git a/host-buttons.js b/host-buttons.js
index ecfb840..7b248c7 100644
--- a/host-buttons.js
+++ b/host-buttons.js
@@ -715,7 +715,7 @@ export function attachHostButtons({document, hostWindow, local, readValues = ()
   }
 
   // --------------------------------------------------------- Quick access --
-  let menu = null;
+  let menu = null, menuWidth = 0;
   function openMenu() {
     if (menu) return;
     let values = {};
@@ -772,13 +772,17 @@ export function attachHostButtons({document, hostWindow, local, readValues = ()
       else if (event.key === 'Tab') closeMenu({focus: false});
     });
     body.append(menu);
-    const box = quickButton.getBoundingClientRect(), height = hostWindow.innerHeight || 800;
-    menu.style.left = `${Math.max(4, Math.round(box.left))}px`;
-    menu.style.bottom = `${Math.max(4, Math.round(height - box.top + 6))}px`;
+    menuWidth = hostWindow.innerWidth;
+    placeMenu();
     quickButton.setAttribute('aria-expanded', 'true');
     quickButton.classList.add('is-open');
     menu.querySelector('.radiance-quick-item')?.focus({preventScroll: true});
   }
+  function placeMenu() {
+    const box = quickButton.getBoundingClientRect(), height = hostWindow.innerHeight || 800;
+    menu.style.left = `${Math.max(4, Math.round(box.left))}px`;
+    menu.style.bottom = `${Math.max(4, Math.round(height - box.top + 6))}px`;
+  }
   // Leaves the focus where it is: the World State window has this button too, and hears Escape
   // only while the focus is in it.
   async function turnOn() {
@@ -797,7 +801,8 @@ export function attachHostButtons({document, hostWindow, local, readValues = ()
     if (focus) quickButton.focus({preventScroll: true});
   }
   listen(document, 'pointerdown', event => { if (menu && !menu.contains(event.target) && !quickButton.contains(event.target)) closeMenu({focus: false}); }, true);
-  listen(hostWindow, 'resize', () => { closeMenu({focus: false}); if (hud.open) keepOnScreen(); });
+  // A phone's keyboard goes away as the menu opens: only the height changes, and the menu moves with its button.
+  listen(hostWindow, 'resize', () => { if (menu && hostWindow.innerWidth === menuWidth) placeMenu(); else closeMenu({focus: false}); if (hud.open) keepOnScreen(); });
   setDock();
 
   return {
diff --git a/host-dock.js b/host-dock.js
index 460f3c7..d31fdca 100644
--- a/host-dock.js
+++ b/host-dock.js
@@ -36,7 +36,7 @@ export function watchDock({ document, hostWindow, changed }) {
   // The part of the column that holds messages or the message box, and the chat's scroll bar.
   function middle(box) {
     const area = chat?.getBoundingClientRect(), typed = form?.getBoundingClientRect(), style = area && hostWindow.getComputedStyle?.(chat);
-    if (!style || !(area.right > area.left) || !(typed?.right > typed.left)) return { left: box.left, right: box.right, bars: null };
+    if (!style || !(area.right > area.left) || !(typed?.right > typed?.left)) return { left: box.left, right: box.right, bars: null };
     const bars = Math.max(0, (chat.offsetWidth || 0) - (chat.clientWidth || 0) - px(style.borderLeftWidth) - px(style.borderRightWidth));
     const left = Math.min(typed.left, area.left + px(style.borderLeftWidth) + px(style.paddingLeft)), right = Math.max(typed.right, area.right - px(style.borderRightWidth) - bars - px(style.paddingRight));
     // An ordinary column has its messages from edge to edge.
```
## 2. New files: does the port need them?
## 3. Files that are gone
## 4. New lines that name SillyTavern, or the browser as the place of saves
```
```
## 4b. Every other new sentence a player may see: files, settings or places that Lumiverse does not have?
```
ui/npc-relationships.js:   return `<section class="nr-map-panel"><header><div><h3>${icon('link')}Connection map</h3><p>${shown ? `Showing ${esc(shown.name)}’s love life. ` : ''}Choose a couple to follow their story. <span class="nr-map-how">Point at a person to light up who they are linked to; arrow keys move between peop
```
## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
```
## 6. Presets
## 7. All other changed files: by file
```
 CHANGELOG.md             | 16 ++++++++++++++++
 host-buttons.js          | 15 ++++++++++-----
 host-dock.js             |  2 +-
 manifest.json            |  2 +-
 ui/bonds.css             |  8 ++++++++
 ui/family-tree.js        | 15 +++++++++++++--
 ui/main.js               |  3 ++-
 ui/npc-relationships.css |  7 +++++++
 ui/npc-relationships.js  | 12 +++++++++++-
 ui/quest-state.css       |  2 +-
 ui/radiance.css          |  4 +++-
 ui/reputation.css        |  2 ++
 ui/world-live.css        |  5 +++--
 ui/world-state.css       |  2 ++
 14 files changed, 80 insertions(+), 15 deletions(-)
```

---

# What became of it

Port version 0.9.0. Three commits of the original in one step: the port's own pull request 5, its merge, and 0.6.19. Only the last changes files written by hand.

**Part 1**
- `host-buttons.js`: `menuWidth`, `placeMenu()` and the `resize` handler ported to `src/frontend/inchat/buttons.ts`. While only the height changes, the menu is placed anew over its button (on a phone over the message box) instead of closed. `keepOnScreen()` after it is the World State window's, which Lumiverse keeps on the screen here.
- `host-dock.js`: `typed?.left`, a guard in `middle()` for a page without a message box: left out, because that part of `watchDock()` is not used. `dock-room.ts` measures Lumiverse's column and already answers "none" without one.

**Parts 2, 3 and 4:** nothing.

**Part 4b:** `ui/npc-relationships.js`: taken as it is. "Swipe the map sideways to see everyone." shows when the map is wider than its frame, and "Point at a person…" is hidden without a pointer.

**Part 5:** `host-state.js` is the same. `ui/main.js` calls `mountRelationshipMap()` after it has drawn that page, as it does for the Family Tree; it asks its host for nothing new.

**Part 6:** nothing.

**Part 7:** every file runs as it is.
- `ui/bonds.css`: the fix for the trackers is the one the port had in `src/workspace/frame.css` (D-43), which is gone from there. The test for it stays. The list of titles is new.
- `ui/family-tree.js`, `ui/npc-relationships.js`: measure their part of the page when it is drawn. That also holds in the sandbox frame: the new test compares the numbers with the original's.
- `ui/npc-relationships.css`, `ui/quest-state.css`, `ui/radiance.css`, `ui/reputation.css`, `ui/world-live.css`, `ui/world-state.css`: rules for narrow or touch screens, and the line of its own for a search category. `world-live.css`, `world-state.css` and `bonds.css` also reach the World State window and the bars, `quest-state.css` only the window (`src/frontend/inchat/styles.ts`).
- `manifest.json`, `CHANGELOG.md`: number and words.

**Contracts:** nothing changed.

**Tests:** "on a phone the pages fit, and the map and the tree open as in the original" (`tests/workspace/browser.ts`) opens all 17 pages at 390 pixels in both; the menu that stays when the keyboard goes away: "on a phone" in `tests/inchat/browser.ts` and in `tests/inchat/real.ts`, there in a real Lumiverse.
