# From 0.7.0 to 0.7.1 (406c1b9 to 1807898)

Written by scripts/upstream.sh. Account for every part below; the steps are in docs/UPDATING.md.

## 1. Rewritten by hand: every changed line
```diff
diff --git a/host-character-state.js b/host-character-state.js
index 96c60c2..0a9225d 100644
--- a/host-character-state.js
+++ b/host-character-state.js
@@ -5,9 +5,10 @@
 // The player may have it as a tab of the World State window instead (ui/world-dock.js): then no
 // reply has a bar, and panel() gives that tab what the newest reply's bar would show.
 // Above the bar, and without one too, a reply has its notices, in this order: somebody wants to be your
-// rival, until you answered (ui/rival-notice.js), your body needs looking after (ui/body-notice.js), people
-// think worse of you, or better (ui/infamy-notice.js, ui/fame-notice.js), a quest was taken on or ended
-// (ui/quest-notice.js), a title of Standing changed (ui/standing-notice.js). Each is there while its system is on and shown.
+// rival, until you answered (ui/rival-notice.js), your body needs looking after (ui/body-notice.js), your
+// stamina or mana runs low or is full again (ui/meter-notice.js), people think worse of you, or better
+// (ui/infamy-notice.js, ui/fame-notice.js), a quest was taken on or ended (ui/quest-notice.js), a title of
+// Standing changed (ui/standing-notice.js). Each is there while its system is on and shown.
 //
 // All of it is only a display: it stands beside the message's text and never in it, so nothing that
 // SillyTavern copies, edits, exports, translates, reads out or sends has it.
@@ -18,6 +19,7 @@ import { renderBodyNotice } from './ui/body-notice.js';
 import { renderFameNotice } from './ui/fame-notice.js';
 import { renderInfamyNotice } from './ui/infamy-notice.js';
 import { renderCharacterState } from './ui/live-panels.js';
+import { renderMeterNotices } from './ui/meter-notice.js';
 import { renderQuestNotices } from './ui/quest-notice.js';
 import { isWrittenReply } from './ui/reply-blocks.js';
 import { renderRivalNotices } from './ui/rival-notice.js';
@@ -87,7 +89,7 @@ export function attachCharacterState({ document, hostWindow, local, getContext,
   function noticesOf(message, index, key) {
     let known = notices.get(message);
     if (known?.key !== key) notices.set(message, known = { key, html: source.history ? renderStandingNotices(titleChanges({ people: source.history.at(index), fields: source.history.fields }, index + 1)) : '' });
-    return renderRivalNotices(source.asking?.get(index + 1)) + renderBodyNotice(source.hurt?.get(index + 1)) + renderInfamyNotice(source.named?.get(index + 1)) + renderFameNotice(source.named?.get(index + 1)) + renderQuestNotices(source.turns?.get(index + 1)) + known.html;
+    return renderRivalNotices(source.asking?.get(index + 1)) + renderBodyNotice(source.hurt?.wounds.get(index + 1)) + renderMeterNotices(source.hurt?.meters.get(index + 1)) + renderInfamyNotice(source.named?.get(index + 1)) + renderFameNotice(source.named?.get(index + 1)) + renderQuestNotices(source.turns?.get(index + 1)) + known.html;
   }
 
   // ------------------------------------------------------------ the replies --
```
**Accounted for** (every changed line above is in `host-character-state.js`, whose counterpart is `src/frontend/inchat/character-bar.ts`):

| Lines | What became of them |
|---|---|
| the header comment, -3 +4: Stamina and Mana among the notices and in their order | ported to the header comment of `character-bar.ts` |
| `import { renderMeterNotices } from './ui/meter-notice.js'` | ported to `character-bar.ts` |
| `noticesOf`: `renderBodyNotice(source.hurt?.wounds.get(…))` and then `renderMeterNotices(source.hurt?.meters.get(…))` | ported to `noticesOf` in `character-bar.ts`, the only reader of `body.turns()` in `src/` (the other is a test, `tests/engine/backend.test.ts`, brought to the new shape; `lab/hunt/twin.ts` compares whatever it gives, Maps included, and needs nothing) |

## 2. New files: does the port need them?
- ui/assets/mana-crystal-2.webp
- ui/assets/mana-crystal-3.webp
- ui/assets/mana-crystal.webp
- ui/assets/mana-glow.webp
- ui/assets/mana-smear.webp
- ui/assets/stamina-glow.webp
- ui/assets/stamina-lungs.webp
- ui/assets/stamina-smear.webp
- ui/meter-alerts.js
- ui/meter-notice.js

**Accounted for:** the eight pictures are taken as they are: `scripts/build.ts` finds them in the style sheet and puts them into `dist/assets`, and `styles.ts` writes Lumiverse's address for them, as for the others. `ui/meter-alerts.js` is imported by `ui/body-alerts.js` and comes along; it asks nothing of its host. `ui/meter-notice.js` is imported by `host-character-state.js`, so `character-bar.ts` imports it.

## 3. Files that are gone
## 4. New lines that name SillyTavern, or the browser as the place of saves
```
```
## 4b. Every other new sentence a player may see: files, settings or places that Lumiverse does not have?
```
ui/body-state.js: const noticeSwitch = state => { const html = toggle('bodyState.notices', 'Body State notices', 'A reply that wounds you, or makes a wound worse, shows a notice under it, redder the graver the wound is. Stamina and Mana have theirs as they fall to 60, 30 and 10 percent, and when they are full again.'
ui/meter-alerts.js:     1: ['You can feel your muscles starting to feel sore.', 'You can feel your heart rate increasing with each breath.', 'You feel slightly exhausted.', 'Your breaths are starting to become heavier.'],
ui/meter-alerts.js:     2: ['You feel like you can barely keep going.', 'You can feel your limbs lagging behind.', 'You start sweating heavily.', 'Your lungs are starting to hurt and feel heavy.', 'Each movement takes great effort.'],
ui/meter-alerts.js:     3: ['It starts to hurt between breaths. Your throat feels like barbed wire.', 'It hurts to move your limbs.', 'You doubt you can lift anything.', 'You feel like your body is giving up.'],
ui/meter-alerts.js:     1: ['You can feel your magic energy draining from you.', 'You’re starting to feel as if your power is growing weak.', 'Your mana levels are swaying.'],
ui/meter-alerts.js:     2: ['It takes great effort to cast even a basic spell.', 'Your arcane fuel is down to its last reserves.', 'Your magical mastery is growing dimmer.', 'You can feel your hand shake between spells.'],
ui/meter-alerts.js:     3: ['You feel like you can’t cast anything.', 'The arcane power you once had feels like a distant memory.', 'You used to be a mage.', 'The arcane fuel is at the brink of being lost.'],
ui/meter-alerts.js:     full: ['Your arcane fuel is back at full capacity.'],
ui/meter-notice.js: const NAMES = { stamina: 'Stamina State', mana: 'Mana State' };
```

**Accounted for:** none of these names a file, a setting or a place that Lumiverse does not have. The sayings and the two names are upstream's and are shown as they are; "Body State notices" is the switch on the Body State page, which is there.

## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
```

**Accounted for:** nothing new is asked.

## 6. Presets

**Accounted for:** no preset changed.

## 7. All other changed files: by file
```
 CHANGELOG.md                  |  16 +++++++++++++
 NOTICE.md                     |   2 +-
 host-character-state.css      | 104 +++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++-
 host-character-state.js       |  10 ++++----
 manifest.json                 |   2 +-
 native-body.js                |   5 ++--
 ui/assets/mana-crystal-2.webp | Bin 0 -> 36864 bytes
 ui/assets/mana-crystal-3.webp | Bin 0 -> 39442 bytes
 ui/assets/mana-crystal.webp   | Bin 0 -> 36514 bytes
 ui/assets/mana-glow.webp      | Bin 0 -> 5190 bytes
 ui/assets/mana-smear.webp     | Bin 0 -> 69748 bytes
 ui/assets/stamina-glow.webp   | Bin 0 -> 5160 bytes
 ui/assets/stamina-lungs.webp  | Bin 0 -> 35166 bytes
 ui/assets/stamina-smear.webp  | Bin 0 -> 66510 bytes
 ui/body-alerts.js             |  13 +++++++----
 ui/body-state.js              |   2 +-
 ui/building-floors.js         |   5 ++--
 ui/meter-alerts.js            |  61 ++++++++++++++++++++++++++++++++++++++++++++++++
 ui/meter-notice.js            |  14 +++++++++++
 19 files changed, 218 insertions(+), 16 deletions(-)
```

**Accounted for:**

| File | What became of it |
|---|---|
| `CHANGELOG.md` | upstream's own words; the port's entry is the orchestrator's |
| `NOTICE.md` | upstream's own credits; the port's `NOTICE.md` points to it |
| `host-character-state.css` | taken as it is, but for the patch: the new rules stand between the same two comments as the wound's, so `#chat .last_mes` and `#chat` are taken out of them too (`scripts/patches.ts`, checked in `tests/workspace/patches.test.ts`) |
| `host-character-state.js` | written again by hand, part 1 |
| `manifest.json` | the original's version number; the port has its own |
| `native-body.js` | runs as it is: `turns()` now gives `{ wounds, meters }` |
| `ui/assets/mana-crystal-2.webp` | taken as it is |
| `ui/assets/mana-crystal-3.webp` | taken as it is |
| `ui/assets/mana-crystal.webp` | taken as it is |
| `ui/assets/mana-glow.webp` | taken as it is |
| `ui/assets/mana-smear.webp` | taken as it is |
| `ui/assets/stamina-glow.webp` | taken as it is |
| `ui/assets/stamina-lungs.webp` | taken as it is |
| `ui/assets/stamina-smear.webp` | taken as it is |
| `ui/body-alerts.js` | runs as it is |
| `ui/body-state.js` | runs as it is: the switch's new words are on the workspace page |
| `ui/building-floors.js` | runs as it is: the repair of the floor for an "upstairs hallway" |
| `ui/meter-alerts.js` | runs as it is |
| `ui/meter-notice.js` | runs as it is |
