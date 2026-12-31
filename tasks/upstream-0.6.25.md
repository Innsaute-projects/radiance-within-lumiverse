# From 0.6.24 to 0.6.25 (fa18a86 to b2abeb1)

Written by scripts/upstream.sh. Account for every part below; the steps are in docs/UPDATING.md.

## 1. Rewritten by hand: every changed line
```diff
```
## 2. New files: does the port need them?
## 3. Files that are gone
## 4. New lines that name SillyTavern, or the browser as the place of saves
```
```
## 4b. Every other new sentence a player may see: files, settings or places that Lumiverse does not have?
```
ui/abilities-model.js:     ...(abroad.length ? [`- Not in English yet: ${abroad.map(ability => ability.name).join(', ')}. In this reply, also write ${abroad.length === 1 ? 'it' : 'each of them'} anew in English, with nothing else about it changed: Changed: ${abroad[0].name} | Name: its English name | Does: what it does, a
ui/settings-panel.js:   return card('Story language', 'The language your story is written in, and how it refers to your character. Trackers and everything else in the extension stay in English.', `<div class="form-grid">${
ui/story-names.js:     who.length ? `Listed by a description so far: ${who.join(', ')}. As soon as the story has told ${user} what one of them is called, write it here once, such as ${who[0]}.Name: their name, and use that name in every block of this reply and from then on.` : '',
ui/story-names.js:     foreign.length ? `Listed in another alphabet: ${foreign.join(', ')}. In this reply, write each of them once as ${foreign[0]}.Name: their name in its usual English spelling, and use that one in every block of this reply and from then on.` : '',
ui/world-model.js:     lacking.length ? `Not recorded yet, too brief or not in English: write these in full in this reply, for whoever is still in the scene: ${lacking.join('; ')}.` : '',
```
## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
```
## 6. Presets
## 7. All other changed files: by file
```
 CHANGELOG.md              | 15 +++++++++++++++
 manifest.json             |  2 +-
 native-language.js        | 12 +++++++++++-
 native-relations.js       |  4 ++--
 native-rivals.js          |  4 ++--
 story-language.js         | 34 ++++++++++++++++++----------------
 ui/abilities-model.js     | 14 +++++++++++---
 ui/bonds-model.js         |  6 ++++--
 ui/reply-blocks.js        | 17 +++++++++++++++++
 ui/settings-panel.js      |  2 +-
 ui/story-names.js         | 12 +++++++++---
 ui/story-prose.js         |  9 +++++++++
 ui/world-model.js         | 28 +++++++++++++++++-----------
 ui/writing-check-model.js | 13 +++----------
 14 files changed, 120 insertions(+), 52 deletions(-)
```
