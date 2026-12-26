# From 0.6.7 to 0.6.8 (710df5b to 6d8aa3e)

Written by scripts/upstream.sh. Account for every part below; the steps are in docs/UPDATING.md.

## 1. Rewritten by hand: every changed line
```diff
diff --git a/host-buttons.js b/host-buttons.js
index a261919..ecfb840 100644
--- a/host-buttons.js
+++ b/host-buttons.js
@@ -757,8 +757,9 @@ export function attachHostButtons({document, hostWindow, local, readValues = ()
     menu.addEventListener('click', event => {
       const button = event.target.closest('.radiance-quick-item');
       if (!button) return;
-      closeMenu({focus: false});
-      if (button.dataset.action === 'use-release') { void turnOn(); return; }
+      const use = button.dataset.action === 'use-release';
+      closeMenu({focus: use});
+      if (use) { void turnOn(); return; }
       openWorkspace(button.dataset.page || null, quickButton);
     });
     menu.addEventListener('keydown', event => {
@@ -778,13 +779,14 @@ export function attachHostButtons({document, hostWindow, local, readValues = ()
     quickButton.classList.add('is-open');
     menu.querySelector('.radiance-quick-item')?.focus({preventScroll: true});
   }
+  // Leaves the focus where it is: the World State window has this button too, and hears Escape
+  // only while the focus is in it.
   async function turnOn() {
     let state = 'unavailable';
     try { state = (await useRelease())?.state ?? 'unavailable'; } catch { state = 'unavailable'; }
     const message = RELEASE_MESSAGES[state] ?? RELEASE_MESSAGES.unavailable;
     const toast = hostWindow.toastr;
     if (toast) (['added', 'selected'].includes(state) ? toast.success : toast.warning).call(toast, message, 'Radiance Within');
-    quickButton.focus({preventScroll: true});
   }
   function closeMenu({focus = true} = {}) {
     if (!menu) return;
diff --git a/host.css b/host.css
index e150b06..fda852f 100644
--- a/host.css
+++ b/host.css
@@ -270,6 +270,8 @@ body:has(#left-nav-panel.openDrawer) :is(#radiance-hud-window.is-docked, #radian
 #radiance-hud-window .bs-ring-name > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
 #radiance-hud-window .bs-ring-name .icon { flex: none; width: 13px; height: 13px; }
 #radiance-hud-window .bs-ring-amount { max-width: 100%; color: #9fb3c2; font-size: .72rem; line-height: 1.4; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
+#radiance-hud-window .bs-ring-notes { display: grid; gap: 4px; margin: 10px 0 0; padding: 10px 0 0; border-top: 1px solid #dce6ef13; list-style: none; color: #c3d0da; font-size: .8125rem; line-height: 1.5; }
+#radiance-hud-window .bs-ring-notes b { color: color-mix(in srgb, var(--resource-color), #fff 25%); font-weight: 600; }
 /* Injury history: what hurts now, then what the story reported, newest first. */
 #radiance-hud-window .bs-live-now-list { display: grid; gap: 6px; }
 #radiance-hud-window .bs-live-now, #radiance-hud-window .bs-history-item { display: flex; align-items: stretch; gap: 10px; width: 100%; min-width: 0; padding: 7px 10px 7px 8px; border: 1px solid #c1d9e414; border-radius: 7px; background: #c1d9e405; color: inherit; text-align: left; line-height: 1.5; }
diff --git a/index.js b/index.js
index bc44e07..a835807 100644
--- a/index.js
+++ b/index.js
@@ -578,8 +578,9 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
       readPeople: () => characterState?.panel() ?? null,
       presetName: () => selectedPresetName(getContext()),
       readDock: dock, chatKey: currentScope});
-    // Character thoughts and Bonds in a bar at the end of each reply, or in a tab of the window.
-    characterState = attachCharacterState({document, hostWindow, local: storage, getContext,
+    // Character thoughts and Bonds in a bar at the end of each reply, or in a tab of the window. The
+    // tab is read at that moment of a swipe or regeneration too; the bars are drawn later, from the chat as it is.
+    characterState = attachCharacterState({document, hostWindow, local: storage, getContext: storyContext,
       // Without the time of the save: every page opened in the workspace saves it anew.
       readState: () => { const scope = currentScope(); return scope ? `${scope}\n${settled.getItem(scope)?.replace(/"lastSaved":"[^"]*",?/, '')}` : null; },
       openWorkspace: (page, from) => { void openEditor(page, from); }, scene, bonds, world: worldState, palette, inWindow: () => peopleInWindow(dock())});
```
## 2. New files: does the port need them?
## 3. Files that are gone
## 4. New lines that name SillyTavern, or the browser as the place of saves
```
native-scene.js: // innerChatter(): the Inner Chatter text of the preset selected in SillyTavern, or ''.
ui/dev-mode.js: // The version whose text is sent: a fixed preset selected in SillyTavern sends its own, whatever is in use here.
ui/main.js:   case'release:use':case'release:restore':{const result=await state.host?.useRelease?.({restore:name==='release:restore'});const outcome=result?.state;await checkRelease();if(RELEASE_RESULT[outcome])toast(RELEASE_RESULT[outcome],{error:!['added','selected'].includes(outcome)});else if(outcome==='cha
```
## 4b. Every other new sentence a player may see: files, settings or places that Lumiverse does not have?
```
ui/body-state.js:     ${list.length ? `<div class="bs-ring-list">${list.map(item => trackerRing(item, page)).join('')}</div>${trackerNotes(list)}` : `<p class="bs-live-none">No trackers. Add the resources your story uses${page ? '' : ' on the Body State page'}.</p>`}
ui/body-state.js:   api.modal({ title: item ? `Edit ${item.label.toLowerCase()}` : 'Add a resource tracker', body: `<div class="bs-editor" data-body-form="tracker" data-guard-changes data-id="${esc(source.id)}">${field('Tracker name', input('label', source.label, 'text', 'maxlength="60" placeholder="e.g. Focus, energ
ui/live-panels.js:     return `<li${n ? ` class="${n > 0 ? 'is-gain' : 'is-loss'}"` : ''}><span>${esc(itemTitle(item.name))}${what ? `<small class="is-about">${esc(what)}</small>` : ''}${about ? `<small title="${esc(about)}">${esc(about)}</small>` : ''}</span>${item.qty > 1 ? `<b>×${esc(item.qty)}</b>` : ''}${n ? `<em
ui/main.js:   case'release:use':case'release:restore':{const result=await state.host?.useRelease?.({restore:name==='release:restore'});const outcome=result?.state;await checkRelease();if(RELEASE_RESULT[outcome])toast(RELEASE_RESULT[outcome],{error:!['added','selected'].includes(outcome)});else if(outcome==='cha
ui/world-model.js:   condition: 'how their body fares and why, such as tired, hungry, hurt, drunk or soaked; Fine when nothing ails them',
ui/world-model.js:   passing: 'a passing state and why, such as tired, hungry, drunk or soaked, never an injury, which belongs to Body State; Fine when nothing ails them',
ui/world-model.js:     if (on('cast') && npcFields.length) rules.push(`Name is anyone in the scene but ${name}. ${empty ? 'Everyone present gets' : 'Whoever enters the scene, or comes back to it, gets'} every Name line in this reply.`);
ui/world-model.js:     if (!empty && on('cast') && checked.length) rules.push(`Every reply, check the ${listText(checked)} of everyone in the scene, which shift often, and rewrite each line that no longer fits.`);
ui/world-model.js:     if (on('outfit') && (on('player') || on('cast'))) rules.push('Take an Outfit from the character card, the lore and the story; where they say nothing, choose what fits the setting and keep to it.');
ui/world-model.js:     lacking.length ? `Not recorded yet, or too brief: write these in full in this reply, for whoever is still in the scene: ${lacking.join('; ')}.` : '',
ui/world-model.js:     plain.length ? `Listed without a description, so also write Item: name | About: … for each in this reply’s <Inventory_Update>: ${plain.join('; ')}.` : '',
ui/world-model.js:     '<!--\n' + block.join('\n') + '\n-->\n' + rules.filter(Boolean).join(' ') + (empty ? '' : still ? ` ${still}` : ' Most replies need only a few lines.');
ui/world-panels.js:   outfit: 'Everything worn, from head to foot, with colors and materials', position: 'Where exactly, and doing what', condition: 'Tired, hurt, soaked, and from what',
ui/world-panels.js:   mood: 'What they feel and why', agenda: 'What they want right now', hands: 'At most one thing per hand, or Empty', opinion: 'A few words, such as “wary, but curious”',
ui/world-panels.js:     body: `<div class="s-modal-form" data-guard-changes data-item="${esc(item?.name || '')}">${modalField('item-name', 'Item', item?.name || '', 'text', 'Rope')}${modalField('item-qty', 'How many', String(item?.qty || 1), 'number', '', `min="1" max="${WORLD_LIMITS.qty}" step="1"`)}${modalField('item
ui/world-panels.js:     api.modal({ title: 'You', body: `<div class="s-modal-form" data-guard-changes>${PLAYER_FIELDS.map(field => detailField('player', field, player[field.id])).join('')}<p class="w-hint">In hands keeps only what is held. Pockets, bags and worn storage belong in the Inventory.</p></div>`, footer: foot
```
## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
```
## 6. Presets
## 7. All other changed files: by file
```
 CHANGELOG.md           |  18 ++++++++
 host-buttons.js        |   8 ++--
 host.css               |   2 +
 index.js               |   5 ++-
 live-assembly.js       |   9 +++-
 manifest.json          |   2 +-
 native-scene.js        |   2 +-
 ui/body-state-model.js |   4 +-
 ui/body-state.css      |   2 +
 ui/body-state.js       |  11 +++--
 ui/body-tracking.js    |  26 ++++++++----
 ui/building-people.js  |  10 ++++-
 ui/dev-mode.js         |  14 +++++--
 ui/engine-sizes.js     |   2 +-
 ui/live-panels.js      |   8 ++--
 ui/main.js             |  24 ++++++++---
 ui/token-breakdown.js  |   2 +-
 ui/world-live.css      |   6 ++-
 ui/world-model.js      | 205 ++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++---------------------------
 ui/world-panels.js     |  31 +++++++++-----
 20 files changed, 278 insertions(+), 113 deletions(-)
```

# What became of it

**Part 1**
- `host-buttons.js`, the menu's click and `turnOn`: ported to `src/frontend/inchat/buttons.ts`. The focus goes to the button when the menu closes and no longer after the preset was chosen. The World State window's own button never moved the focus here. Test: `tests/inchat/browser.ts`, "World State and Quick access at the message box".
- `host.css`, `.bs-ring-notes`: taken as it is (`styles.ts` loads the file; the window's root has the same id).
- `index.js`, `getContext: storyContext`: nothing to do. The port's `panel()` leaves out the reply that is being written since it was made; the line about it in `CHANGES.md` is gone, as there is no difference any more.

**Parts 2, 3, 6:** empty.

**Part 4, SillyTavern:** `native-scene.js` and `ui/dev-mode.js`: comments. `ui/main.js`, `release:use`: the sentence was there before and has its patch; both patches on that line still match.

**Part 4b:** taken as they are. They speak of Body State, World State and Inventory only, or go to the model.

**Part 5:** the script found none, and `ui/main.js` asks its host for nothing new. By hand:
- `storyUpdated`, `drawStory`, `catchUp`, `storyMissed`, `pressed`: taken as they are. The port's own event `radiance-preset-changed` calls `storyUpdated()` and so is made up for too. `draw()` takes the focus off a field, which is a `focusout`, but `render()` has cleared `storyMissed` by then. Test: `tests/workspace/browser.ts`, "an update behind a dialog or a field in use is drawn once it has closed or is left".
- `primeDevMode` after `release:use`: runs and finds no versions in the frame, as when the page opens. The popover's sizes come from `measure()` in `src/workspace/boot.ts`, which has always taken the preset in use.

**Part 7**
- `live-assembly.js`: not used by the port, whose thoughts are asked for in the words of the preset in use already.
- `ui/dev-mode.js`, `ui/engine-sizes.js`, `ui/token-breakdown.js`: taken as they are; see `primeDevMode` above.
- `native-scene.js`: a comment.
- `ui/body-*.js`, `ui/body-state.css`, `ui/building-people.js`, `ui/live-panels.js`, `ui/world-live.css`, `ui/world-model.js`, `ui/world-panels.js`: taken as they are.
- `manifest.json`, `CHANGELOG.md`: not used.

**Contracts:** only the instructions changed (33 lines), each from `ui/world-model.js` or `ui/body-tracking.js`. Saved fields and presets did not.
