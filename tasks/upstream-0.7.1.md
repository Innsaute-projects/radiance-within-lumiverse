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
## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
```
## 6. Presets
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
