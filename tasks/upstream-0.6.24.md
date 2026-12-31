# From 0.6.23 to 0.6.24 (371a62e to fa18a86)

Written by scripts/upstream.sh. Account for every part below; the steps are in docs/UPDATING.md.

## 1. Rewritten by hand: every changed line
```diff
diff --git a/index.js b/index.js
index 7e8939c..50ccc38 100644
--- a/index.js
+++ b/index.js
@@ -17,6 +17,7 @@ import { attachWorld } from './native-world.js';
 import { attachBonds } from './native-bonds.js';
 import { attachAbilities } from './native-abilities.js';
 import { attachReputation } from './native-reputation.js';
+import { textAsKept, textToKeep } from './ui/reputation-model.js';
 import { attachSeeds } from './native-seeds.js';
 import { attachBody } from './native-body.js';
 import { attachQuests } from './native-quests.js';
@@ -139,12 +140,12 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
     return moves.has(key) ? null : key;
   }
   const storage = {
-    getItem: key => { const at = physicalKey(key); return at === null ? null : hostWindow.localStorage.getItem(at); },
+    getItem: key => { const at = physicalKey(key); return at === null ? null : textAsKept(hostWindow.localStorage.getItem(at)); },
     setItem: (key, value) => {
       if (waitingMoves().size) retryWaitingMoves();
       const at = physicalKey(key);
       if (at === null) throw new Error('Browser storage is full: a renamed chat’s Radiance workspace is still waiting to move away from this name.');
-      hostWindow.localStorage.setItem(at, value);
+      hostWindow.localStorage.setItem(at, textToKeep(value));
     },
   };
   // A chat whose workspace was never saved runs on the defaults the workspace shows for it,
```
## 2. New files: does the port need them?
- native-group-lore.js
- ui/group-lore.js
- ui/renown.js
## 3. Files that are gone
## 4. New lines that name SillyTavern, or the browser as the place of saves
```
native-group-lore.js:   // A lorebook linked to the chat, the character or the persona while playing is told by no event of SillyTavern's.
ui/reputation-model.js: // An extraordinary deed as it stands in the browser's storage. Versions before 0.6.24 know no weight above "major" and
```
## 4b. Every other new sentence a player may see: files, settings or places that Lumiverse does not have?
```
ui/infamy.js:   secret: [['You did something terrible. Nobody outside {who} knows yet.']],
ui/infamy.js:   world: [['The whole world now sees you as {title}.']], goodWorld: [['The whole world now recognizes you as {title}.']],
ui/renown.js: const LIKED = ['Nothing between you yet', 'Useful', 'Trusted', 'Valued', 'Honored'], DISLIKED = [LIKED[0], 'Doubted', 'Unwelcome', 'Despised', 'Hated'];
ui/renown.js: export const standingLabel = (score, divided = false, past = false) => !score && divided ? 'Neither for nor against you' : !score && past ? FORGOTTEN : (score < 0 ? DISLIKED : LIKED)[titleRank(Math.abs(score))];
ui/reputation-tracking.js:         raw = here ? here.name : town ? town : place ? `People at ${place}` : 'People who were there';
ui/reputation-tracking.js:     if (verdict && verdict !== record.public) { next.public = verdict; said.push(`To the public now a ${verdict} deed`); }
ui/reputation-tracking.js:   const counts = `A group is a village, a household, a guild, an order, never one person${bonds ? ' (how one person feels belongs in Bonds)' : ''}. Name the lasting group, such as the villagers, not the crowd of the moment, nor the brokers of an underworld apart from it${world ? '' : ', and never th
ui/reputation-tracking.js:     `- A group knows only what is listed under it${world ? ' and what the whole world knows, as everyone does' : ', and someone outside every group has heard nothing'}. Knowing the name is not knowing the face: a stranger connects them only when ${who} is named, described or recognized.`,
ui/reputation-tracking.js:     `- Let it show in how members of a group greet, serve, trust, warn or avoid ${who}, more the better known it is, and without reciting it. Some believe a rumor and some doubt it. An active bounty tempts those who want the money.${known.some(isOrganization) ? ` Standing with an organization is how
ui/reputation-tracking.js:   if (world) out.push(`- Rulers and strangers far away have heard of ${who} too. Where it fits, it shows: in reports and talk, in a summons, an honor, a bounty. A group with a view or a nickname of its own goes by that, anyone else by the world's.`);
ui/reputation-tracking.js:     ...(unsaid.length ? [`- Not said yet with Faction: ${unsaid.map(name => `${name}${loreOf(name) ? ` (the lorebook: “${loreOf(name)}”)` : ''}`).join('; ')}. Say it once in this reply.`] : []),
ui/reputation-tracking.js:     ...(callers.length ? [`- By now ${callers.join(', ')} would have a nickname for ${who}, each place its own: kind where they admire ${who}, unkind where they condemn ${who}. When one of them speaks to or about ${who}, let them use one that fits what they know, and report it with a Nickname line. 
ui/reputation.js:   const trackingRow = `<div class="setting-row"><div class="setting-copy"><span class="setting-label">Let the story spread word of you</span><p>Deeds that get around, rumors, news, bounties, public roles and nicknames are added here, with who told it and who heard it. Word reaches another group only
ui/reputation.js:   if (!(world[side] > 0)) return places.length ? `${places.length} of ${WORLD_AFTER} settlements ${places.length === 1 ? 'holds' : 'hold'} you at ${FAR_TITLES[side]}${who}` : `No settlement holds you at ${FAR_TITLES[side]} yet`;
ui/reputation.js: const deedBasis = (count, word, other, title) => count ? `From ${plural(count, 'confirmed deed')} known here` : other ? `Nothing known here brings you ${title}` : `No ${word} deeds known here`;
ui/reputation.js:   return parts.length ? `From ${parts.join(' and ')} known here` : 'No admired or condemned deeds known here';
ui/reputation.js:   const { audience } = view, total = view.bountyTotals.length ? view.bountyTotals.map(item => money(item.amount, item.currency)).join(' · ') : 'No confirmed active notices', faded = fadedTitles(views, view);
ui/reputation.js:   return `${summaryCards(views, view)}<div class="rp-overview-columns"><section class="reputation-panel">${sectionHeading('What you’re known for', 'Confirmed deeds that reached this audience.', button('All deeds', 'tab', `${attrs(audience)} data-panel="deeds"`, 'rp-text-button'))}<div class="rp-reco
ui/reputation.js:   const body = `<strong>${icon('globe')}<span>${world.open ? 'The whole world knows you' : 'The whole world does not know you yet'}</span></strong>${lines}`, isActive = !!group && group.id === active.id;
ui/reputation.js:     return button(`<strong>${esc(item.name)}</strong><small>${esc(view.recognitionLabel)}</small><span class="rp-across-titles">${titles || `<span>${!view.judges ? esc(view.standingLabel) : view.fameDeeds + view.infamyDeeds > 0 ? FORGOTTEN : 'No fame or infamy yet'}</span>`}</span>${view.nickname ? 
ui/reputation.js:   if (view.isWorld && world.open && !view.recognitionEvents) return world.legends.length ? 'From an extraordinary deed' : `From ${Math.max(world.places.fame.length, world.places.infamy.length)} settlements`;
ui/reputation.js:   const header = `<div class="rp-toolbar rp-header"><div class="rp-audience-heading"><span class="rp-person-symbol">${icon('user')}</span><div><div class="rp-header-name-row"><h2 class="rp-header-name">${esc(displayName(state))}</h2>${button(icon('pen'), 'subject-edit', 'aria-label="Edit your public
ui/reputation.js:   return `<div class="rp-workspace">${settings}${header}${worldCard(views, audience)}${acrossAudiences(views, audience)}<div class="reputation-tabs" role="tablist" aria-label="Reputation sections">${TAB_OPTIONS.map(tab => button(tabLabel(tab), 'tab', `${attrs(audience)} data-panel="${tab.id}" role="
ui/reputation.js:   api.modal({ title: 'How reputation becomes known', body: `<div class="rp-knowledge-guide"><p>The story reports what gets around, and you can add or correct it. Either way, an audience knows something only when a source vouches for it and someone carried it there.</p><ol><li><strong>Someone can kno
ui/reputation.js:   api.modal({ title: 'Whose view are you seeing?', body: `<p class="rp-modal-intro">Choose a place, faction or circle. Each audience knows only the reports that reached it.</p><div class="rp-audience-list">${audiences.map(audience => `<article class="rp-audience-card"><div>${button(`<span class="rp-
ui/reputation.js: const SIDE_GUESS = { lawful: 'The name alone says lawful, so they count as lawful until the story or you say otherwise.', criminal: 'The name alone says criminal, so they count as criminals until the story or you say otherwise.', '': 'The name alone does not tell. The lorebook or the story can, or y
ui/reputation.js: const sideHint = name => `${SIDE_GUESS[sideByName(name)]} Criminals have only a standing with you, no Fame or Infamy.`;
ui/reputation.js:   api.modal({ title: audience ? 'Edit audience' : 'Add an audience', body: `<div class="rp-editor" data-guard-changes ${draftStamp(api, 'audience', { id: audience?.id || '' })}>${field('Audience name', input('name', audience?.name || '', 'maxlength="80" required placeholder="e.g. Northbridge residen
ui/reputation.js:   api.modal({ title: has ? 'Edit nickname' : 'Give a nickname', body: `<div class="rp-editor" data-guard-changes ${draftStamp(api, 'nickname', { id: group?.id || '' })}><div class="rp-editor-context">${icon(world ? 'globe' : 'home')}<span>${esc(world ? 'The whole world' : group.name)}</span></div>${
ui/reputation.js:   const publicField = PUBLIC_KINDS.includes(kind) ? field('What the public makes of it', select('public', PUBLIC_VIEWS, record?.public || ''), 'This is apart from how this audience sees it: a gang can admire a killing that is a bad deed to everyone else.') : '';
ui/reputation.js:     ? `<div class="form-grid">${field('How this audience sees it', select('impact', IMPACTS, record?.impact || 'positive'))}${field('Significance', select('significance', SIGNIFICANCE, record?.significance || 'notable'))}</div>${publicField}`
ui/reputation.js:     : `<div class="form-grid">${field('How much attention it drew', select('significance', SIGNIFICANCE, record?.significance || 'minor'))}</div><p class="rp-editor-help">${ATTENTION_HELP}</p>${publicField}`;
ui/reputation.js:   api.modal({ title: record.title, body: `<div class="rp-record-details"><div class="rp-detail-badges"><span class="rp-kind-label">${icon(KINDS[record.kind].icon)}${esc(KINDS[record.kind].label)}</span>${certaintyBadge(record)}${record.kind === 'deed' ? `<span class="rp-impact is-${esc(record.impact
ui/reputation.js:       if (draft.target.id && !found) throw new TypeError('That audience was removed.');
ui/reputation.js:       if (gone && !had) throw new TypeError('There is no nickname to remove.');
ui/reputation.js:       if (!gone && !text) throw new TypeError(had?.text ? 'Write what they call you, or choose Remove.' : 'Write what they call you.');
```
## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
```
## 6. Presets
## 7. All other changed files: by file
```
 CHANGELOG.md              |  16 +++++
 index.js                  |   5 +-
 manifest.json             |   2 +-
 native-group-lore.js      |  36 +++++++++++
 native-reputation.js      |  25 +++++---
 ui/group-lore.js          |  36 +++++++++++
 ui/infamy-notice.js       |   9 +--
 ui/infamy.js              | 108 ++++++++++++++++++++------------
 ui/last-reply.js          |   6 +-
 ui/main.js                |   4 +-
 ui/renown.js              | 163 ++++++++++++++++++++++++++++++++++++++++++++++++
 ui/reputation-model.js    |  70 ++++++++++++---------
 ui/reputation-tracking.js | 291 +++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++---------------------
 ui/reputation.css         |  27 ++++++++
 ui/reputation.js          | 208 +++++++++++++++++++++++++++++++++++++++++++++++--------------
 15 files changed, 801 insertions(+), 205 deletions(-)
```

# What became of each part

- **Part 1:** `index.js`, the browser's storage: *ported to* `src/backend/files.ts`. An extraordinary deed is written to disk in the words that versions before 0.6.24 can read, and read back as what it is. Everything above the file (memory, the page, the frame) has the new words, as everything above `storage` has in the original.
- **Part 2:**
  - `ui/renown.js`, `ui/group-lore.js`: *taken as they are*; trackers and the page import them.
  - `native-group-lore.js`: *taken as it is*, but it asks SillyTavern which lorebooks are on, and without an answer it reads fewer of them (none at all here) and says nothing. *Ported to* `src/core/core.ts`: Fame gets the same `importWorldInfo` as Planted Seeds. `loadWorldInfo` and `WORLDINFO_UPDATED` are answered since 0.11.0. `WORLDINFO_SETTINGS_UPDATED` is not: the list of books is asked for anew at each reply and another list forgets what was read, so nothing is missed. A changed permission counts as changed books (`UserSession.startAgain`): an entry that could not be read is kept as one that says nothing.
  - What was found is kept for the page's "What the AI receives". In the original one object writes the prompt and is read by the page; here the backend writes it. *Ported to* a new call, `groupLore` (`src/shared/contract.ts`, `src/backend/user-session.ts`), which `src/workspace/bridge.ts` asks for with the other answers it keeps.
- **Part 3:** none. **Part 4:** two comments. Nothing to patch.
- **Part 4b:** all of them hold for Lumiverse too: *taken as they are*.
- **Part 5, 6:** nothing.
- **Part 7:**
  - `native-reputation.js`: *taken as it is*. Its instruction may be waited for now, as that of Planted Seeds; the port waits for all.
  - `ui/infamy.js`, `ui/infamy-notice.js`: *taken as they are*. `character-bar.ts` draws the notices with the original's own functions, so the new lines come along.
  - `ui/reputation.js`, `ui/reputation.css`, `ui/reputation-model.js`, `ui/reputation-tracking.js`, `ui/last-reply.js`, `ui/main.js`: *taken as they are*.
  - `manifest.json`, `CHANGELOG.md`: the original's own records.

Contracts: 7 different lines in the prompts, all of the Fame & Infamy instruction and all from the original. Pinned.

Tests changed: the group in `backend.test.ts` that goes by two names was an underworld. Criminals have no titles any more, so it is a police force now. The calls that `bridge.test.ts` counts have `groupLore` among them. The page may be 2.9 MB instead of 2.8: the original's code grew.

Found by the full run, and not of this version: `came-in.ts` noted that the notices came to rest once for every animation that ended in the same frame, so a slow frame failed the test. It notes the first now.
