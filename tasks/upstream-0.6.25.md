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

# What became of each part

- **Parts 1, 2, 3, 4, 5, 6:** nothing. No file written by hand here is changed, and none asks anything new of its host.
- **Part 4b:** all of them hold for Lumiverse too: *taken as they are*.
- **Part 7:**
  - `native-language.js`, `story-language.js`: *taken as they are*. What they read of the host (the preset's cards and whether its tags are filled) is what they read before.
  - `native-relations.js`, `native-rivals.js`, `ui/reply-blocks.js`, `ui/story-names.js`, `ui/story-prose.js`, `ui/world-model.js`, `ui/abilities-model.js`, `ui/bonds-model.js`: *taken as they are*. They read the stored reply with its hidden blocks, which the port gives them unchanged.
  - `ui/settings-panel.js`, `ui/writing-check-model.js`: *taken as they are*.
  - `manifest.json`, `CHANGELOG.md`: the original's own records.

Contracts: 5 different lines in the prompts, all from the original: the line about the trackers' language, and "or not in English" in World State's. Pinned.
