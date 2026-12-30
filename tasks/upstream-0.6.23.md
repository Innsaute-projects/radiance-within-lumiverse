# From 0.6.20 to 0.6.23 (cccee15 to 371a62e)

Written by scripts/upstream.sh. Account for every part below; the steps are in docs/UPDATING.md.

## 1. Rewritten by hand: every changed line
```diff
```
## 2. New files: does the port need them?
- native-arc-lore.js
- ui/arc-events.js
- ui/blood-loss.js
## 3. Files that are gone
## 4. New lines that name SillyTavern, or the browser as the place of saves
```
native-arc-lore.js: // and kept until SillyTavern says that it was changed. Nothing is changed or saved.
ui/arc-events.js: // the canon in an arc entry ("5. **The Village Errand (Day 5, ~10:00, Arlam Village):** …"). SillyTavern
ui/arc-events.js: // As SillyTavern reads a key: a pattern, or whole words. "Post-Arc 6" is not Arc 6.
ui/dev-mode.js: // The text that is sent: a fixed preset selected in SillyTavern sends its own, whatever is in use here.
```
## 4b. Every other new sentence a player may see: files, settings or places that Lumiverse does not have?
```
ui/blood-loss.js:     lines.push(`Blood a bleeding wound costs as it lands: ${of(BLOOD_AT_ONCE)}${blood.unit ? ` ${blood.unit}` : ''}; then each minute it stays open: ${of(BLOOD_A_MINUTE)}. While one is open, every reply has a Blood line.`);
ui/blood-loss.js:   if (lines.length) lines.push('When a death is undone or time turns back, the resources go back too.');
ui/body-state.js: const noticeSwitch = state => { const html = toggle('bodyState.notices', 'Body State notices', 'A reply that wounds you, or makes a wound worse, shows a notice under it, redder the graver the wound is. Each is told once.', state, true); return tracking(state) ? html : html.replace('<button', '<butto
ui/body-tracking.js:     ...(trackers.length ? ['Resource lines are for the resources listed above. A new one only when the story gives it: Resource+: Name value/max.', ...lossScale(trackers)] : []),
ui/dev-mode.js:   return card('Reader', `Every section of ${esc(summary?.label ?? 'this version')} with its headings, in the order ${esc(frameName)} sends it. ${state.host?.presetMode === 'megumin' ? 'Your own preset has its own order. ' : ''}${summary?.picked ? `Writing style: ${esc(summary.styleFile)}. ` : ''}${e
ui/dev-mode.js:       api.toast(`${summaryOf(id)?.label ?? 'The version'} is now in use${back ? ', with its own writing style' : ''}. The next story request gets it.`);
ui/dev-mode.js:       if (!(await dev.setStyle(id))) throw new Error('That writing style is no longer available.');
ui/dev-mode.js:       api.toast(`${status.styles?.find(style => style.id === id)?.label ?? 'It'} is now your writing style. The next story request gets it.`);
ui/dev-mode.js:       api.modal({ title: 'Delete this version?', body: `<p><strong>${esc(summary.label)}</strong> will be removed from Dev mode. ${summary.active ? 'It is in use, so the built-in version takes its place.' : status.inUse?.picked && status.inUse.styleId === id ? 'Its writing style is in use, so the ve
ui/seeds-model.js:   if (told) lines.push(`  The lorebook on it${told.when ? ` (${told.when})` : ''}: ${named(told.text, who)}`);
ui/seeds-model.js:   canon.counted ? `The next events of the canon, from the lorebook entry "${clip(canon.title, 90)}", in the order they come:` : `The events of the canon from here on, from the lorebook entry "${clip(canon.title, 90)}", in their order. The story itself shows how far it has come:`,
ui/seeds-model.js:   `In this reply, plant the first of these ${canon.counted ? '' : 'that is still to come '}as kind canon, with the id ${nextId}: its name as written here, then what happens; ${canon.counted ? 'its day and time as When' : 'as When the time it comes, counted from the story time now'}. Never a later on
ui/seeds-model.js:       `${plantHow(who)} ${canonDue ? '' : `${CANON_RULE} `}One seed at most. When nothing has a real cause yet, leave the block out.`,
ui/seeds-model.js:   out.push(now ? `Story time now: ${clip(now, SEED_LIMITS.time)}${today === said ? '' : ` (Day ${day})`}.` : 'The story time now is not given: judge from the story itself how much time has passed.');
ui/seeds-model.js:     `- Plant only for a real story reason: a threat made, a plan begun, a promise given, a canon event drawing near. At most one new seed per reply, with the id ${nextId}${look || canonDue ? '' : '; most replies plant nothing'}. ${plantHow(who)}`,
ui/seeds.js:     <p class="sd-how"><span>What can change it</span>${esc(seed.changes || 'Nothing so far')}</p>
ui/seeds.js:     return `<div class="sd-open"><h3>Seeds in play · ${list.length}</h3><p class="w-hint">What is on its way in the story. Once you save, a change you make here holds from the next reply on.</p>
ui/seeds.js:       ${list.length ? `<div class="sd-past-list">${list.map(openRow).join('')}</div>` : '<p class="w-empty">Nothing is planted now.</p>'}
ui/seeds.js:   return `<div class="sd-vault"><span class="sd-vault-icon" aria-hidden="true">${icon('lock')}</span><div><strong>Seeds in play: sealed until the story brings them</strong><p>Until you open them, this page shows neither what they are nor how many, so a new one cannot be spotted after a reply. The st
ui/seeds.js:   return `<div class="sd-canon"><h3>Canon events</h3><p class="w-hint">Events from the canon your story follows, such as a novel, anime or game. When a lorebook of this chat has an entry with the arc’s events and their days, the story plants the next ones from it by itself, in their order. You can a
ui/seeds.js:     ${opened(state) ? '' : `<div class="s-card-actions">${btn(`${icon('plus')} Add a canon event`, 'seeds:new', focusAttr('new'), 'btn secondary')}</div>`}</div>`;
ui/seeds.js:   const meta = `<div class="s-world-meta sd-meta"><span>${icon(opened(state) ? 'eye' : 'lock')}${opened(state) ? 'Open to you' : 'Sealed while in play'}</span><span>${icon(planting(state) ? 'check' : 'close')}New planting ${planting(state) ? 'on' : 'off'}</span></div>`;
ui/seeds.js:   const main = card('Planted seeds', 'Events already in motion, out of sight: a threat on its way, a promise someone is waiting on, a canon event of this world. Your character learns of one only inside the story.',
ui/seeds.js:     title: seed ? 'Edit this seed' : open ? 'Plant a seed' : 'Add a canon event',
ui/seeds.js:       ${field('When it comes', `<input name="sd-when" maxlength="${SEED_LIMITS.when}" value="${esc(seed?.when ?? '')}" placeholder="Day 40, within two weeks, the spring after the festival…">`, 'Use the story’s own time. A day such as “Day 40”, “12 May” or “within two weeks” lets the AI count the day
ui/seeds.js:       ${field('What can change it', `<textarea name="sd-changes" maxlength="${SEED_LIMITS.changes}" rows="2" placeholder="Leave empty if nothing in the story can stop it.">${esc(seed?.changes ?? '')}</textarea>`)}
ui/seeds.js:       ${field('Does your character know it is coming?', `<select name="sd-known">${option('no', 'No', !seed?.known)}${option('yes', 'Yes', !!seed?.known)}</select>`)}
ui/seeds.js:       ${open ? '' : `<div class="s-note">${icon('lock')}<span>Once planted, this event is sealed: it is not shown unless you open the seeds in play. It happens in the story when its time comes, unless what you wrote under What can change it happens first.</span></div>`}</div>`,
ui/seeds.js:   if (!when) { api.toast('Say when it comes.', { error: true }); return null; }
ui/seeds.js:   if (!seed) { api.closeModal(); changed(api, 'That seed is not in play any more.', 'open'); return false; }
ui/seeds.js:   if (!next) { api.toast('That seed could not be saved.', { error: true }); return false; }
ui/seeds.js:     changed(api, opened(api.state) ? 'The seed is planted.' : 'The canon event is planted and sealed.', 'new');
ui/seeds.js:     api.modal({ title: 'Open the seeds in play?', body: '<p>This spoils the story: it shows every threat, promise and event on its way, with its time, also those your character knows nothing of. They stay open until you hide them again.</p>', footer: footer('Open them', 'seeds:open-show-confirm') })
ui/seeds.js:     if (seed) editor(api, seed); else changed(api, 'That seed is not in play any more.', 'open');
ui/seeds.js:     if (done) { api.closeModal(); changed(api, 'The seed is changed.', `edit-${id}`); }
ui/seeds.js:     if (rewrite(api, el.dataset.id, seed => ({ ...seed, status: happened ? 'attended' : 'dismissed', outcome: happened ? 'You marked it as happened.' : 'You removed it.', endedTime: storyNow(api.state), ...(at === null ? {} : { endedAt: at }) }))) changed(api, happened ? 'The seed has happened. The 
ui/story-panels.js:    (styles.length < 2 ? '' : card('Writing styles', 'A preset brings its own. You can use another one with it.', ownBelow(styles, row('dev:use-style', 'Use this style', item => item.builtin || item.from === item.label ? '' : `From ${item.from}`), 'writing styles')));
```
## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
diff --git a/host-state.js b/host-state.js
index b33393d..e2ec6b9 100644
--- a/host-state.js
+++ b/host-state.js
@@ -202,6 +202,7 @@ export function openWorkspace({key, storage, rawStorage = storage, isCurrent, ha
     devCheck(input) { return copy(needDev().store.check(versionInput(input))); },
     devAdd(input, options) { return copy(needDev().store.add(versionInput(input), { activate: options?.activate === true })); },
     devSetActive(id) { return needDev().store.setActive(String(id)) === true; },
+    devSetStyle(id) { return needDev().store.setStyle(String(id)) === true; },
     devRename(id, label) { return needDev().store.rename(String(id), text(label, 200)) === true; },
     devRemove(id) { return needDev().store.remove(String(id)) === true; },
     devExport(id) { return copy(needDev().store.exportFiles(String(id))); },
```
## 6. Presets
- release/engine-format.js
- release/version-store.js
## 7. All other changed files: by file
```
 CHANGELOG.md             |  53 +++++++++++++++++++++++++
 README.md                |   2 +-
 host-state.js            |   1 +
 manifest.json            |   2 +-
 native-arc-lore.js       |  31 +++++++++++++++
 native-body.js           |  36 ++++++++++++++---
 native-seeds.js          |  22 ++++++++---
 native-story-slot.js     |   2 +-
 release/engine-format.js |   4 +-
 release/version-store.js |  89 +++++++++++++++++++++++++++++++++---------
 ui/arc-events.js         | 183 +++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++
 ui/blood-loss.js         |  59 ++++++++++++++++++++++++++++
 ui/body-alerts.js        | 106 ++++++++++++++++++++++++++++++--------------------
 ui/body-state.js         |   4 +-
 ui/body-tracking.js      | 128 ++++++++++++++++++++++++++++++++++++++++++++++++-------------
 ui/dev-mode.css          |   3 ++
 ui/dev-mode.js           |  74 +++++++++++++++++++++++++----------
 ui/main.js               |   1 +
 ui/seeds-model.js        |  42 +++++++++++++-------
 ui/seeds.css             |   4 ++
 ui/seeds.js              | 125 ++++++++++++++++++++++++++++++++++++++++++++---------------
 ui/story-due.js          |   5 ++-
 ui/story-panels.js       |   9 +++--
 ui/workspace-state.js    |   2 +-
 24 files changed, 812 insertions(+), 175 deletions(-)
```

# What became of each part

Three versions at once (0.6.21, 0.6.22, 0.6.23), as none of them changes a file written by hand.

- **Part 1:** no line.
- **Part 2:**
  - `ui/arc-events.js`, `ui/blood-loss.js`: *taken as they are*; trackers and pages import them.
  - `native-arc-lore.js`: *taken as it is*, but it asks SillyTavern for the lorebooks, and without an answer it gives no events and says nothing. *Ported to* `src/backend/lore.ts` (`chatLore`: which books are on, and their entries), `src/compat/context.ts` (`loadWorldInfo`, `WORLDINFO_UPDATED`) and `src/core/core.ts` (`importWorldInfo` for Planted Seeds). `src/backend/backend.ts` hears of changed books. Only the backend has it, as prompts are written there. In a group the books of the card that speaks count, as SillyTavern makes that one the open card meanwhile.
- **Part 4:** three comments, and one in `ui/dev-mode.js`, which no page shows. Nothing to patch.
- **Part 4b:** `ui/dev-mode.js`: *left out*, Dev mode. The sentences of Seeds, Body State and the prompts hold for Lumiverse too. `ui/story-panels.js`, "Writing styles": *left out*, the list is Dev mode's.
- **Part 5:** `devSetStyle`: *left out*, Dev mode; no page of the port calls it.
- **Part 6:** `release/engine-format.js`, `release/version-store.js`: Dev mode's versions. No preset changed.
- **Part 7:**
  - `native-seeds.js`, `native-story-slot.js`: *taken as they are*. A tracker's instruction may be waited for now; the port waited for all of them already.
  - `native-body.js`, `ui/body-alerts.js`, `ui/body-tracking.js`, `ui/body-state.js`: *taken as they are*. Notices are told once; blood is estimated. The beating wound (D-58) needed the old rules and is set aside (D-60).
  - `ui/seeds-model.js`, `ui/seeds.js`, `ui/seeds.css`, `ui/story-due.js`, `ui/workspace-state.js`: *taken as they are*. A new saved field, `seeds.openShown`.
  - `ui/story-panels.js`: *taken*, with its two patches for the preset list rewritten and one added. The shipped presets say that they are built in, or they would stand under "Your own".
  - `ui/main.js`, `host-state.js`, `ui/dev-mode.js`, `ui/dev-mode.css`: *taken as they are*; the new parts are Dev mode's.
  - `manifest.json`, `README.md`, `CHANGELOG.md`: the original's own records.

Contracts: nine different lines, all from the original: four of the scale for blood, Stamina and Mana, and `seeds.openShown` in five places. Pinned.
