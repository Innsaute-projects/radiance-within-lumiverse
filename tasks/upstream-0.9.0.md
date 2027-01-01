# From 0.7.1 to 0.9.0 (1807898 to 0c4da29)

Written by scripts/upstream.sh. Account for every part below; the steps are in docs/UPDATING.md.

## 1. Rewritten by hand: every changed line
```diff
diff --git a/host-buttons.js b/host-buttons.js
index 7b248c7..9de3436 100644
--- a/host-buttons.js
+++ b/host-buttons.js
@@ -29,6 +29,8 @@ const HUD_CARD = '.meg-blocks:not(.meg-blocks-empty)';
 const MEGUMIN_LAUNCHER = 'prompt-slot-fixed-btn';
 const INLINE_KEY = 'radiance-within:hud-inline';
 export const PLACE_KEY = 'radiance-within:hud-window';
+// A phone, upright or on its side: the same sizes as in host.css.
+export const FULL_SCREEN = '(max-width: 700px), (max-width: 1000px) and (max-height: 500px)';
 const WITHDRAWN_AFTER = 400;
 export const HUD_BUTTON_ID = 'radiance-within-hud-button';
 export const QUICK_BUTTON_ID = 'radiance-within-quick-button';
@@ -137,10 +139,12 @@ export function attachHostButtons({document, hostWindow, local, readValues = ()
   body.classList.toggle(POPUP_CLASS, !inline());
 
   // ----------------------------------------------------- World State window --
-  const hud = {open: false, docked: false, el: null, content: null, where: null, prev: null, next: null, shown: null, following: true, observer: null, timer: 0, native: false, tick: 0, clockTick: 0, drawn: '', tab: 'world', bodyValues: null, resizer: null, sizeTimer: 0, applied: null, openCards: new Set(), folds: null};
+  const hud = {open: false, docked: false, el: null, content: null, where: null, prev: null, next: null, shown: null, following: true, observer: null, timer: 0, native: false, tick: 0, clockTick: 0, drawn: '', tab: 'world', bodyValues: null, resizer: null, sizeTimer: 0, applied: null, openCards: new Set(), folds: null, back: null};
   // Where the window was left, its size, and whether it was made large.
   const saved = () => { try { const value = JSON.parse(read(PLACE_KEY)); return value && typeof value === 'object' ? value : {}; } catch { return {}; } };
   const remember = patch => write(PLACE_KEY, JSON.stringify({...saved(), ...patch}));
+  // On a phone the window fills the screen (host.css): it is not moved, and its size there is not kept.
+  const fullScreen = () => !!hostWindow.matchMedia?.(FULL_SCREEN)?.matches;
   const chat = () => document.getElementById('chat');
   const replies = () => [...(chat()?.querySelectorAll('.mes') ?? [])].filter(mes => mes.querySelector(HUD_CARD) || mes === hud.shown?.mes);
   // Megumin's power switch marks its launcher ps-suite-off while the suite is off.
@@ -310,7 +314,7 @@ export function attachHostButtons({document, hostWindow, local, readValues = ()
   }
   function keepSize() {
     const el = hud.el;
-    if (!el?.isConnected || hud.docked || el.classList.contains('is-big')) return;
+    if (!el?.isConnected || hud.docked || el.classList.contains('is-big') || fullScreen()) return;
     const width = Math.round(parseFloat(el.style.width)), height = Math.round(parseFloat(el.style.height));
     if (!Number.isFinite(width) || !Number.isFinite(height)) return;
     if (hud.applied && width === hud.applied.width && height === hud.applied.height) return;
@@ -323,7 +327,7 @@ export function attachHostButtons({document, hostWindow, local, readValues = ()
     if (Number.isFinite(keep.left) && Number.isFinite(keep.top)) place(el, keep.left, keep.top);
     let start = null;
     handle.addEventListener('pointerdown', event => {
-      if (event.button !== 0 || event.target.closest('button, input, label') || hud.docked || el.classList.contains('is-big')) return;
+      if (event.button !== 0 || event.target.closest('button, input, label') || hud.docked || el.classList.contains('is-big') || fullScreen()) return;
       const box = el.getBoundingClientRect();
       start = {x: event.clientX, y: event.clientY, left: box.left, top: box.top, id: event.pointerId};
       handle.setPointerCapture?.(event.pointerId);
@@ -570,10 +574,12 @@ export function attachHostButtons({document, hostWindow, local, readValues = ()
     // A clock shown as running (none today) still moves on each minute.
     if (hud.native) hud.clockTick = hostWindow.setInterval(() => tickLiveClocks(hud.content), 1000);
     hud.el.focus({preventScroll: true});
+    // There a phone's back gesture closes it, where the browser can tell us, instead of leaving SillyTavern.
+    if (fullScreen() && hostWindow.CloseWatcher) try { hud.back = new hostWindow.CloseWatcher(); hud.back.onclose = () => { hud.back = null; closeHud(); }; } catch { hud.back = null; }
   }
   // A place saved on a wider screen is brought back into view.
   function keepOnScreen() {
-    if (!hud.el?.isConnected || hud.el.classList.contains('is-big')) return;
+    if (!hud.el?.isConnected || hud.el.classList.contains('is-big') || fullScreen()) return;
     const box = hud.el.getBoundingClientRect();
     if (!hud.el.style.left) {
       // Never moved: it opens where the styles put it, or centred when that does not fit.
@@ -587,6 +593,8 @@ export function attachHostButtons({document, hostWindow, local, readValues = ()
     if (!hud.open) return;
     keepSize();
     hud.open = false;
+    hud.back?.destroy();
+    hud.back = null;
     hud.observer?.disconnect();
     hud.observer = null;
     if (hud.timer) { hostWindow.clearTimeout(hud.timer); hud.timer = 0; }
@@ -779,9 +787,13 @@ export function attachHostButtons({document, hostWindow, local, readValues = ()
     menu.querySelector('.radiance-quick-item')?.focus({preventScroll: true});
   }
   function placeMenu() {
-    const box = quickButton.getBoundingClientRect(), height = hostWindow.innerHeight || 800;
-    menu.style.left = `${Math.max(4, Math.round(box.left))}px`;
-    menu.style.bottom = `${Math.max(4, Math.round(height - box.top + 6))}px`;
+    // Measured from the top: SillyTavern's page has no height of its own on a phone, so a place counted from the
+    // bottom ends up above the screen. Where the menu is taller than the room above the button, it scrolls.
+    const box = quickButton.getBoundingClientRect(), room = Math.max(120, Math.round(box.top) - 10);
+    menu.style.maxHeight = `${room}px`;
+    const width = menu.offsetWidth || 0, height = Math.min(menu.offsetHeight || 0, room);
+    menu.style.left = `${Math.max(4, Math.min(Math.round(box.left), (hostWindow.innerWidth || 1280) - width - 4))}px`;
+    menu.style.top = `${Math.max(4, Math.round(box.top) - 6 - height)}px`;
   }
   // Leaves the focus where it is: the World State window has this button too, and hears Escape
   // only while the focus is in it.
diff --git a/host.css b/host.css
index fff6052..df2f202 100644
--- a/host.css
+++ b/host.css
@@ -25,8 +25,13 @@
 /* The theme colors SillyTavern's buttons; this one stands in the workspace's own frame. */
 #radiance-within-dialog > header .menu_button { width: auto; margin: 0; padding: 6px 14px; color: #f2e8ce; background: #213549; border: 1px solid #e4edf425; border-radius: 7px; font-size: .875rem; text-shadow: none; filter: none; }
 #radiance-within-dialog > header .menu_button:is(:hover, :focus-visible) { color: #fff1d5; background: #30465c; border-color: #e4edf445; }
-@media (max-width:700px) {
-  #radiance-within-dialog { width: 100%; height: 100dvh; border-radius: 0; }
+/* On a phone, upright or on its side (the same sizes as FULL_SCREEN in host-buttons.js): the whole screen, inside its notch. */
+@media (max-width:700px), (max-width:1000px) and (max-height:500px) {
+  #radiance-within-dialog { width: 100%; height: 100dvh; border: 0; border-radius: 0; padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px); }
+}
+@media (max-width:1000px) and (max-height:500px) {
+  #radiance-within-dialog header { padding-top: 2px; padding-bottom: 2px; }
+  #radiance-within-dialog > header .menu_button { padding-top: 4px; padding-bottom: 4px; }
 }
 
 #chat .mes_text q.radiance-card-dialogue { color: var(--radiance-card-color) !important; }
@@ -35,6 +40,14 @@
 #leftSendForm > #radiance-within-hud-button { order: 5; font-size: var(--bottomFormIconSize); }
 #leftSendForm > #radiance-within-quick-button { order: 6; font-size: var(--bottomFormIconSize); }
 #leftSendForm > .radiance-send-button.is-open { opacity: 1; }
+/* On an upright phone SillyTavern stacks these buttons in one column: in two, the message box keeps its height. */
+@media screen and (max-width: 450px) {
+  #leftSendForm:has(> .radiance-send-button) { width: calc(2 * var(--bottomFormBlockSize) + 2px); }
+  /* With "Compact Input Area", as SillyTavern comes, all stay in one row: slimmer, so there is room to write. */
+  #send_form.compact #leftSendForm:has(> .radiance-send-button) { width: auto; }
+  #send_form.compact #leftSendForm:has(> .radiance-send-button) > div { width: min(var(--bottomFormBlockSize), 32px); }
+  #send_form.compact #leftSendForm > .radiance-send-button { font-size: min(var(--bottomFormIconSize), 26px); }
+}
 /* Megumin's floating wand: its preset options are replaced by the Radiance Within preset. */
 body.radiance-hide-megumin-launcher #prompt-slot-fixed-btn { display: none !important; }
 /* The reply panels live in the World State window, not under each reply. */
@@ -114,7 +127,7 @@ body:has(#left-nav-panel.openDrawer) :is(#radiance-hud-window.is-docked, #radian
 
 
 #radiance-quick-menu {
-  position: fixed; z-index: 3020; min-width: 230px; max-width: 320px; padding: 6px;
+  position: fixed; z-index: 3020; min-width: 230px; max-width: 320px; padding: 6px; overflow-y: auto; overscroll-behavior: contain;
   display: flex; flex-direction: column; gap: 2px;
   color: var(--SmartThemeBodyColor, #e8e3d8);
   background: var(--SmartThemeBlurTintColor, #14161dee);
@@ -133,6 +146,8 @@ body:has(#left-nav-panel.openDrawer) :is(#radiance-hud-window.is-docked, #radian
 #radiance-quick-menu .radiance-quick-item i { width: 1.2em; text-align: center; opacity: .8; }
 #radiance-quick-menu .radiance-quick-item:hover,
 #radiance-quick-menu .radiance-quick-item:focus-visible { background: var(--white20a, #ffffff1f); outline: none; }
+#radiance-quick-menu > * { flex-shrink: 0; }
+@media (pointer: coarse) { #radiance-quick-menu .radiance-quick-item { min-height: 42px; } }
 
 /* The window's card: the workspace's own reply panels (ui/live-panels.css,
    ui/world-live.css, ui/world-state.css, ui/bonds.css, ui/quest-state.css,
@@ -298,7 +313,7 @@ body:has(#left-nav-panel.openDrawer) :is(#radiance-hud-window.is-docked, #radian
 #radiance-hud-window .bs-history-earlier { margin: 4px 0 0; }
 #radiance-hud-window .bs-history-earlier .rp-drawer-body { padding: 4px 12px 12px; }
 /* Abilities: a card for each, two to a row, its history folded. */
-#radiance-hud-window .rp-abilities { display: grid; grid-template-columns: repeat(auto-fill, minmax(max(320px, calc((100% - 12px) / 2)), 1fr)); gap: 12px; }
+#radiance-hud-window .rp-abilities { display: grid; grid-template-columns: repeat(auto-fill, minmax(max(min(320px, 100%), calc((100% - 12px) / 2)), 1fr)); gap: 12px; }
 #radiance-hud-window .rp-abilities:has(details[open]) { align-items: start; }
 #radiance-hud-window .rp-ability { display: flex; flex-direction: column; gap: 9px; min-width: 0; padding: 14px 16px 10px; border: 1px solid #dce6ef22; border-radius: 9px; background: linear-gradient(150deg, #dce9ef05, transparent), #0c1a26; }
 #radiance-hud-window .rp-ability.is-fresh { border-left: 3px solid #e7c47a; padding-left: 14px; }
@@ -351,3 +366,16 @@ body:has(#left-nav-panel.openDrawer) :is(#radiance-hud-window.is-docked, #radian
 #radiance-hud-window .qt-hud .qt-reward-icon { width: 30px; height: 30px; }
 #radiance-hud-window .qt-hud .qt-reward > div > span { font-size: .75rem; text-transform: uppercase; letter-spacing: .06em; color: #9fb3c2; }
 #radiance-hud-window .qt-hud .qt-reward strong { font-size: .9375rem; }
+
+/* On a phone the World State window fills the screen: no place or size to set, and none of those kept from a wider one. */
+@media (max-width:700px), (max-width:1000px) and (max-height:500px) {
+  #radiance-hud-window:not(.is-docked) {
+    top: 0 !important; left: 0 !important; right: auto !important; width: 100vw !important; height: 100vh !important; height: 100dvh !important; transform: none !important;
+    min-width: 0; min-height: 0; max-width: none; max-height: none; resize: none; border: 0; border-radius: 0;
+    padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);
+  }
+  #radiance-hud-window:not(.is-docked) :is(.radiance-hud-grip, .radiance-hud-size) { display: none; }
+  #radiance-hud-window:not(.is-docked) .radiance-hud-head { padding: .4rem .5rem .4rem .75rem; cursor: default; }
+  #radiance-hud-window:not(.is-docked) .radiance-hud-tools .menu_button { min-width: 40px; min-height: 38px; justify-content: center; }
+  #radiance-hud-window .radiance-hud-body { overscroll-behavior: contain; }
+}
```
## 2. New files: does the port need them?
- ui/family-growth.js
- ui/phone.css
- ui/visible-scene.js
## 3. Files that are gone
## 4. New lines that name SillyTavern, or the browser as the place of saves
```
host-buttons.js:     // There a phone's back gesture closes it, where the browser can tell us, instead of leaving SillyTavern.
host-buttons.js:     // Measured from the top: SillyTavern's page has no height of its own on a phone, so a place counted from the
```
## 4b. Every other new sentence a player may see: files, settings or places that Lumiverse does not have?
```
ui/abilities-model.js:     `- An ability works as written here, and as the chat has shown it since: it does what "What it does" says and no more, its cost is paid and its drawbacks happen every time ${who} uses it, and its limitations hold; where one counts uses or time, go by when it was last used. If a lorebook entry de
ui/family-diagram.js:   return `<g class="fd-node ${root?'is-root':''} ${selected?'is-selected':''} ${connected?'':'is-unlinked'} ${person.deceased?'is-deceased':''} fd-node-${esc(person.kind)}" transform="translate(${number(left)} ${point.y})" role="button" tabindex="0" aria-pressed="${selected}" aria-label="${esc(`${pe
ui/family-model.js:   { id: 'physical', label: 'Physical traits', fields: metadata([
ui/family-model.js:     { id: 'height', label: 'Height', hint: 'Such as 160 cm. The story updates the number as they grow.' },
ui/family-model.js:     { id: 'build', label: 'Build', hint: 'Such as slim, sturdy or muscular.' },
ui/family-model.js:     { id: 'physique', label: 'Other physical traits', hint: 'Weight, strength, pointed ears, a limp.' },
ui/family-model.js:     { id: 'eyes', label: 'Eyes', hint: 'Colour and shape.' },
ui/family-model.js:     { id: 'appearance', label: 'Other looks', hint: 'Skin, freckles, scars, tattoos and other visible marks.' },
ui/family-model.js:   { id: 'attire', label: 'Attire', fields: metadata([{ id: 'clothing', label: 'Attire', hint: 'Usual clothing and lasting style, not the outfit of the day.' }]) },
ui/family-model.js:   { id: 'age', label: 'Age', fields: metadata([{ id: 'age', label: 'Age', hint: 'Age or life stage in the story, such as 6 years.' }]) },
ui/family-model.js:   { id: 'biography', label: 'Biography', fields: metadata([{ id: 'background', label: 'Biography', hint: 'Where they come from and what has happened to them.' }]) },
ui/family-model.js:   { id: 'alignment', label: 'Alignment in the family', fields: metadata([]) },
ui/family-model.js:   { id: 'interests', label: 'Interests', hint: 'Lasting interests, favorite activities, and meaningful preferences.' },
ui/family-model.js: export const changedLabel = (bot, id) => id === 'closest' ? 'Likes most' : id === 'tie' ? 'Tie' : id === 'appearance' ? 'Appearance' : fieldsOf(bot).find(item => item.id === id)?.label.split('/')[0].trim() || 'Detail';
ui/family-model.js:   if (!bot || !bot.members?.some(person => person.id === id)) return 'Not linked yet';
ui/family-model.js:     if (!carers.length) return 'Not linked yet';
ui/family-model.js:     if (carers.includes(bot.rootId)) return 'Your pet';
ui/family-model.js:     throw new TypeError('An age change needs a new age. Update the age, or choose another kind of change.');
ui/family-tracking.js: export const UNSAID = 'Changed in the story.';
ui/family-tracking.js:   'Adoptive parent': ['Adoptive mother', 'Adoptive father'], 'Adopted child': ['Adopted daughter', 'Adopted son'], 'Foster parent': ['Foster mother', 'Foster father'], 'Foster child': ['Foster daughter', 'Foster son'], 'Former spouse': ['Former wife', 'Former husband'], 'Divorced spouse': ['Divorced
ui/family-tracking.js:       const head = `- ${clip(member.name, 80)}${member.kind === 'custom' ? ' (made in this story)' : ''}: ${ties.map(([label, others]) => `${label} of ${others.map(nameOf).join(' and ')}`).join(', ')}.${member.deceased ? ` Dead${member.deceasedAt || member.deceasedNote ? ` (${[member.deceasedAt, mem
ui/family-tracking.js:     out.push('', 'Rules:', '- Keep to these ties, ages and looks until the story shows them changed. Relatives live their own lives: one appears only when the scene gives a reason, never because they are listed here.');
ui/family-tracking.js:     else out.push(`- Only when this reply names a new relative or changes something here, such as a marriage, birth, adoption, pet, birthday, growth, new skill or mark, parting or death, report it ${where}. Most replies need none:`);
ui/family-tracking.js:       ...(empty ? [] : ['Changed: Name | Age: the new one | Skills: + the new one | Why: what happened', `Ended: Name | Wife of ${who} | Why: …`, 'Died: Name | When: date and time | Why: … | Last words: …']), '</Family_Update>-->',
ui/family-tracking.js:       `- The tie names the other person: "Daughter of ${who} and Name", "Husband of Name", or "Late father of Name" once dead. Give the closest one known, with their parents when those are listed: "Brother of Name, son of Name". Only ${who}'s relatives by blood, marriage or adoption, betrothed or sp
ui/family-tracking.js:       `- Kind is lore for someone a card or the lore already describes, story for someone this chat made up. Only story people and pets carry details, in short phrases: ${fields.join(', ')}. Leave out what was not said.`,
ui/family-tracking.js:       ...(empty ? [] : ['- Changed is for what lasts, also when it happened off screen or during a time skip: a birthday, growing taller, a new hairstyle, tattoo or scar, getting stronger, a learned skill, new work, or “Likes most: Name” when somebody’s favorite relative changes. Not for cloth
ui/family-tracking.js:     out.push(`- Time has passed in the story since ${due.length > 1 ? 'these were' : 'this one was'} last looked at: ${since}. In this reply, also write one Changed line for each whose age, body, looks, skills, work or favorite relative would by now have changed naturally for that time, their age, s
ui/family-tree.js: const KIND_LABELS = { user: 'You', existing: 'Existing character', custom: 'Made in this story', pet: 'Pet' };
ui/family-tree.js:       return part(section.label, `<div class="form-grid">${field('Likes most', select('closest', [{ id: '', label: 'Nobody in particular' }, ...others], source.closest || ''))}${field('Why (optional)', input('closestWhy', source.closestWhy || '', 'maxlength="200" placeholder="She always listens to h
ui/family-tree.js:     <details class="ft-more"><summary>More details${filled ? ` <span>${filled} filled in</span>` : ''}</summary><div class="form-grid ft-profile-editor">${bot.template.map(item => fieldEditor(item, value(item.id))).join('') || '<p>Add fields of your own through Template.</p>'}</div></details>`;
ui/family-tree.js: const passingEditor = source => `<div class="ft-passing"><label class="ft-check"><input type="checkbox" name="deceased" ${source.deceased ? 'checked' : ''}><span>Has died</span></label><div class="form-grid ft-passing-more">${field('Date and time of death', input('deceasedAt', source.deceasedAt || '
ui/family-tree.js:     <p class="ft-growth-intro">${member.kind === 'pet' ? 'Keep the milestones: age-ups, lasting changes, and meaningful development.' : 'The milestones you write yourself. What the story changes by itself stands under Background changes on the profile.'}</p>
ui/family-tree.js:     ${entries.length ? `<ol class="ft-timeline">${entries.map(entry => `<li><span class="ft-timeline-dot" aria-hidden="true"></span><div class="ft-timeline-heading"><strong>${esc(entry.storyDate || 'Story date not recorded')}</strong><span>${esc(GROWTH_TYPES.find(type => type.id === entry.type)?.lab
ui/family-tree.js:   return `<section class="ft-log">${btn(`<span>Background changes</span><em>${entries.length}</em>${icon('down')}`, 'log', `${data(bot, member)} aria-expanded="${open}" aria-controls="${esc(id)}"`, 'ft-log-toggle')}
ui/family-tree.js:     <div class="ft-log-body" id="${esc(id)}" ${open ? '' : 'hidden'}>${entries.length ? `<ol>${entries.map((entry, n) => `<li${n && entry.storyDate === entries[n - 1].storyDate ? ' class="is-same-day">' : `><small>${esc(entry.storyDate || 'Story date not recorded')}</small>`}${entry.summary === UNSA
ui/family-tree.js:   const closest = member.closest && personFor(bot, member.closest), likes = closest ? `<div><dt>Likes most</dt><dd>${btn(avatar(closest, 'ft-avatar-small') + `<span>${esc(closest.id === bot.rootId ? `${closest.name} (you)` : closest.name)}</span>`, 'select', `data-id="${esc(closest.id)}"`, 'ft-perso
ui/family-tree.js:   if (!known.length && !likes) return `<section class="ft-profile-section" aria-label="${member.kind === 'pet' ? 'Pet profile' : 'Character profile'}"><p class="ft-empty-copy">${fields.length ? 'Nothing is written down yet. Details join when the story gives them, or add them with Edit.' : 'Add field
ui/family-tree.js:   return `<section class="ft-profile-section" aria-label="${member.kind === 'pet' ? 'Pet profile' : 'Character profile'}"><dl class="ft-profile-fields">${known.map(definition => `<div class="${SHORT_FIELDS.has(definition.id) ? 'ft-profile-short' : ''}"><dt>${esc(definition.label)}</dt><dd>${esc(memb
ui/family-tree.js:   const existingNote = !full ? `<div class="ft-existing-note">${icon(member.kind === 'user' ? 'user' : 'book')}<p>${member.kind === 'user' ? 'Your character details stay in your own persona.' : 'This character’s profile stays in their card or lorebook. If the story made them up, choose that under 
ui/family-tree.js:     <header class="ft-member-header"><div class="ft-member-identity">${btn(avatar(member, 'ft-avatar-large') + `<span class="ft-portrait-camera" aria-hidden="true">${cameraIcon}</span>`, 'portrait-upload', pictureAttrs, 'ft-portrait-edit')}<div class="ft-member-heading"><span class="ft-eyebrow">${es
ui/family-tree.js:   api.modal({ title: 'Add to the family', body: `<div class="ft-add-options">${option('custom', 'spark', 'Create an original family member', 'For a new child or relative with no existing character card. They get a card of their own.') }${option('existing', 'book', 'Add an existing character', 'Alrea
ui/family-tree.js:     ${api.state.nativeMode && !member && ['custom','existing'].includes(source.kind) ? '<div data-family-source-choice></div>' : ''}<div class="ft-editor-intro">${member && ['custom', 'existing'].includes(source.kind) && !source.sourceKey ? field('Where they come from', select('origin', [{ id: 'cust
ui/family-tree.js:     ${full ? `<div class="ft-profile-editor-heading"><div><h3>${source.kind === 'pet' ? 'Pet details' : 'Character details'}</h3><p>Fill in what is established in your story. Unknown details can stay blank.</p></div>${source.kind === 'custom' && !api.state.nativeMode ? `<div class="ft-profile-exampl
ui/family-tree.js:     hair: young ? 'Soft dark curls' : 'Wavy, chestnut',
ui/family-tree.js:     eyes: young ? 'Warm brown' : 'Bright brown',
ui/family-tree.js:     appearance: young ? 'Round cheeks. Expressions change quickly while exploring.' : 'A dusting of freckles. Quick, curious expressions.',
ui/family-tree.js:     build: young ? 'Sturdy for a one-year-old' : 'Slight and quick',
ui/family-tree.js:   api.modal({ title: 'Original character template', size: 'wide', body: `<div class="ft-editor" data-family-form="template" data-guard-changes data-bot-id="${esc(bot.id)}"><p class="ft-editor-help">Shape the fields under “More details” on the card of somebody made in this story. The sections abo
ui/family-tree.js:         form.insertAdjacentHTML('afterbegin', `<p class="ft-limit-note ft-growth-warning" role="status">${icon('info')}<span>The details and changes on this card are removed, because a character from a card or the lorebook keeps none here.</span></p>`);
ui/family-tree.js:         el.textContent = 'Save anyway'; form.scrollIntoView?.({ block: 'start' });
ui/family-tree.js:       if (commitBot(api, bot.id, next)) { selection.set(bot.id, member.id); finish(api, origin === 'custom' && existing.kind === 'existing' ? `${member.name} has a card of their own now. Fill it in with Edit, or let the story do it.` : existing ? 'Family member updated.' : 'Family member added.'); }
ui/notebook-model.js:     `- A truth never changes once written; it gains clues and comes out. One that what the chat has shown makes impossible is closed as offscreen. ${room > 0 ? `Write a new one only when the story has grown a new secret, at most one per reply, and only while fewer than ${limit} are live.` : `No Trut
ui/rooms-model.js:   const head = `[ROOMS: the player sees a floor plan drawn from your <Room_Update>.${here ? ' Keep the story true to the room above; where they differ, the story is right.' : ''}${others.length ? ` On record already: ${others.join(', ')}.` : ''}`, frame = 'In the hidden comment all updates share, af
ui/world-model.js:   parts.push(`World state tracking: this keeps ${world ? 'the scene and the people in it' : ''}${world && inventory ? ', and ' : ''}${inventory ? `${name}’s belongings and money` : ''} between replies. It is a continuity record: keep the story consistent with it, and where it disagrees with what t
ui/world-model.js:       : empty && !view.scene.clock ? '' : `The clock does not run on its own: Clock moves on by the time this reply takes${ask('date') ? ', and after midnight or a night’s sleep Date is the next day' : ''}.`);
ui/world-model.js:     if (everyTime.length) rules.push(`${listText(everyTime)} ${everyTime.length > 1 ? 'go' : 'goes'} into every block, changed or not, as the story stands when this reply ends. The roleplay decides ${everyTime.length > 1 ? 'them' : 'it'}, not the record: when the chat, ${name}’s newest message or 
ui/world-model.js:       rules.push('Date is the full date in the story’s own calendar: the weekday, the day, the month and the year, such as Monday, 1 May, Year 417. Take it from the story, the character card and the lorebook; choose only what they leave open, to fit the setting, and keep counting from it.' +
ui/world-model.js:         (!view.scene.date ? (empty ? '' : ' No date is recorded yet: write Date in full in this reply.') :
ui/world-model.js:     if (ask('season')) rules.push('Season is the time of year in the story’s own calendar and turns with its months; one day’s weather never changes it.');
ui/world-model.js:       : `Updates: write this hidden block in every roleplay reply, ${BLOCK_PLACEMENT}. Write one change per line with its complete new value, and leave out every ${everyTime.length ? 'other ' : ''}line that did not change.${extra} ${everyTime.length ? `When nothing else changed, the World_Update hol
ui/world-panels.js:     : `<p class="w-empty">No status block is listed. If this character writes one in every reply, such as Day, Time, Location or who is present, find it here. Its date, time and season already count without that.</p>`) +
```
## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
```
## 6. Presets
## 7. All other changed files: by file
```
 CHANGELOG.md             |  64 ++++++++++++++++++++
 README.md                |   2 +-
 host-buttons.js          |  26 ++++++---
 host-character-state.css |  29 +++++++++
 host.css                 |  36 ++++++++++--
 manifest.json            |   2 +-
 native-family.js         |  55 +++++++++++++----
 native-world.js          |  17 ++++--
 story-language.js        |   5 +-
 ui/abilities-model.js    |   2 +-
 ui/building-diagram.css  |   3 +-
 ui/card-status.js        |   6 +-
 ui/dev-mode.css          |   2 +-
 ui/family-diagram.css    |   2 +
 ui/family-diagram.js     |  34 ++++++++---
 ui/family-growth.js      | 179 ++++++++++++++++++++++++++++++++++++++++++++++++++++++++
 ui/family-model.js       | 109 ++++++++++++++++++++++++----------
 ui/family-tracking.js    | 279 ++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++---------------------------
 ui/family-tree.css       |  36 +++++++++++-
 ui/family-tree.js        | 112 +++++++++++++++++++++++++----------
 ui/index.html            |   1 +
 ui/main.js               |   5 +-
 ui/notebook-model.js     |   2 +-
 ui/phone.css             |  53 +++++++++++++++++
 ui/reputation.css        |   1 +
 ui/rivals.css            |   1 +
 ui/rooms-model.js        |   2 +-
 ui/visible-scene.js      |  96 ++++++++++++++++++++++++++++++
 ui/world-clock.js        |  56 +++++++++++++++---
 ui/world-live.css        |  21 ++++++-
 ui/world-model.js        |  85 +++++++++++++++++++--------
 ui/world-panels.js       |   2 +-
 32 files changed, 1091 insertions(+), 234 deletions(-)
```

# What became of each part

## Part 1: `host-buttons.js`, change by change
- `FULL_SCREEN` (the sizes of a phone, upright or on its side): *comes along*, exported by upstream's file; the port asks it in `inchat/place.ts` (`isSheet`), `inchat/world-window.ts` and `workspace-window.ts`.
- `hud.back` and `fullScreen()`: *ported to* `inchat/world-window.ts` (`gesture`) and `inchat/place.ts` (`isSheet`). A screen as narrow as Lumiverse's phones, also by its "UI scale" alone, stays a sheet as before, and `hearBack` asks the same `isSheet`. Lumiverse's own "Hide" takes the window off the page: a hidden one is not listened for.
- `keepSize`, `keepOnScreen` and the drag's `pointerdown` do nothing on a full screen: *ported to* `inchat/world-window.ts`: a sheet is a full-screen widget, which has no place or size to keep and which Lumiverse does not drag. The place and size kept from a wider screen stay.
- `CloseWatcher` on opening, destroyed on closing: *ported to* `inchat/world-window.ts` (`hearBack`, `gone`). Lumiverse handles no back gesture itself (its source has no `popstate` or `CloseWatcher`). Lumiverse's pop-up gets it too.
- `placeMenu`, the height and the sides: *ported to* `inchat/buttons.ts` (`placeMenu`): it scrolls where it is taller than the room above its button, and stays inside both sides.
- `placeMenu`, measured from the top and kept at 4 or lower: *ported to* `inchat/buttons.ts` as a limit on `bottom`: with too little room above the button the menu covers it instead of leaving the view. It stays hung from the bottom, which the layer of the chat view allows (SillyTavern's page has no height on a phone).
- The two comment lines that name SillyTavern (part 4): *left out*, comments.

## Part 1: `host.css`, rule by rule
- `#radiance-within-dialog` at the sizes of a phone, with the notch's padding and no border: *comes along* (`workspace-window.ts` takes `host.css`); the port's own rule for the UI scale now asks the same sizes.
- The dialog's header and its button on a phone on its side: *comes along*.
- `#leftSendForm`, all rules under 450 pixels: *left out, because* they size SillyTavern's message box. At these widths Lumiverse has the port's two buttons in its Extras menu, and its message box is laid out by itself.
- `#radiance-quick-menu` scrolls, its items do not shrink and are 42 pixels for a finger: *comes along* (the chat page's layer).
- `.rp-abilities` may be narrower than 320 pixels: *comes along* (the window's shadow root).
- `#radiance-hud-window:not(.is-docked)` fills the screen (`100vw`, `100dvh`, no minimum, maximum, resize or border, the notch's padding): *left out, by `scripts/patches.ts`, because* the window stands in a widget of Lumiverse's, which is what fills the screen, and the rule's `!important` sizes would break it there. No border or size of its own was already so (`inchat/inchat.css`), and the notch's padding stands there under `.is-sheet`.
- Grip and size button hidden: *comes along*, and `.is-sheet` says the same.
- The head's padding and the size of its buttons: *comes along*; the port's `.is-sheet` rules, which were there before and are a little larger, win.
- `.radiance-hud-body` `overscroll-behavior: contain`: *comes along*; what scrolls in the port is the window's shadow host, which had it already (`inchat/world-frame.ts`).

## `host-character-state.css` (part 7, rule by rule as asked)
- Under 340 pixels of notices: the fame, infamy, rival and small notices take the whole width: *comes along* (the notices' shadow roots); seen at 320.
- For a finger: taller answers, links and buttons that take taps from around them: *comes along*.
- Under 420 pixels of Character State: whose bonds in one line: *comes along*; seen at 320.

## Part 2: new files
- `ui/family-growth.js`: imported by `family-tracking.js` and `family-tree.js`; *comes along*. It asks nothing of its host.
- `ui/visible-scene.js`: imported by `native-world.js`; *comes along*. It asks nothing of its host; the text handed to it is the stored message, whole, as Lumiverse's response regex scripts left it (a script for display only changes nothing stored).
- `ui/phone.css`: *comes along*: `build-workspace.ts` takes every sheet of `ui/index.html` in its order, so it is the last of upstream's sheets.

## Parts 3, 5 and 6
Nothing: no file is gone, no member or argument of what the workspace asks is new in `host-state.js` or `ui/main.js`, and no preset changed.
`family.read()` has a new member, the function `asks`. Its only caller is `ui/family-tracking.js` (`familyHost`). In the original it does not reach the page: `host-state.js` hands `readFamily()` on through JSON. The port does the same (`workspace/bridge.ts`); see Upstream bugs in the report.

## Part 4b: new sentences
*Taken as they are*, all of them: the Family Tree's new fields, hints and messages, its sentences to a model, and those of the World State, the notebook, rooms and abilities. None speaks of a file, setting or place that Lumiverse does not have. "Lorebook" is said as before.

## Part 7: by file
- `CHANGELOG.md`, `README.md`: the original's; the orchestrator writes the port's.
- `manifest.json`: the original's version number.
- `host-buttons.js`, `host.css`: see part 1.
- `host-character-state.css`: see above.
- `native-family.js`, `native-world.js`: run in the core as they are.
- `story-language.js`: [ROLEPLAY FIRST], through `native-language.js`; runs as it is.
- `ui/abilities-model.js`, `ui/notebook-model.js`, `ui/rooms-model.js`, `ui/world-model.js`, `ui/card-status.js`, `ui/world-clock.js`: run as they are, in the core and the page.
- `ui/family-model.js`, `ui/family-tracking.js`, `ui/family-tree.js`, `ui/family-diagram.js`, `ui/world-panels.js`: run as they are.
- `ui/building-diagram.css`, `ui/world-live.css`, `ui/family-diagram.css`, `ui/family-tree.css`, `ui/dev-mode.css`, `ui/reputation.css`, `ui/rivals.css`: in the workspace page, and those of the chat page in its shadow roots; come along.
- `ui/main.js`: runs in the page; the port's patches still match.
- `ui/index.html`: names `phone.css`; built into the page.
- `ui/family-growth.js`, `ui/phone.css`, `ui/visible-scene.js`: see part 2.
