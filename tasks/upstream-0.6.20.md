# From 0.6.19 to 0.6.20 (130a4a8 to cccee15)

Written by scripts/upstream.sh. Account for every part below; the steps are in docs/UPDATING.md.

## 1. Rewritten by hand: every changed line
```diff
```
## 2. New files: does the port need them?
- ui/assets/body-bleed-1.webp
- ui/assets/body-bleed-2.webp
- ui/assets/body-bleed-3.webp
- ui/assets/body-glow.webp
- ui/assets/body-heart.webp
- ui/assets/body-ink.webp
## 3. Files that are gone
- ui/assets/body-pane-1.webp
- ui/assets/body-pane-2.webp
- ui/assets/body-pane-3.webp
- ui/assets/body-title-1.webp
- ui/assets/body-title-2.webp
- ui/assets/body-title-3.webp
## 4. New lines that name SillyTavern, or the browser as the place of saves
```
```
## 4b. Every other new sentence a player may see: files, settings or places that Lumiverse does not have?
```
```
## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
```
## 6. Presets
## 7. All other changed files: by file
```
 CHANGELOG.md                |  13 ++++++++
 NOTICE.md                   |   2 +-
 host-character-state.css    | 150 +++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++-----------------
 manifest.json               |   2 +-
 ui/assets/body-bleed-1.webp | Bin 0 -> 57034 bytes
 ui/assets/body-bleed-2.webp | Bin 0 -> 65712 bytes
 ui/assets/body-bleed-3.webp | Bin 0 -> 73558 bytes
 ui/assets/body-glow.webp    | Bin 0 -> 8834 bytes
 ui/assets/body-heart.webp   | Bin 0 -> 68524 bytes
 ui/assets/body-ink.webp     | Bin 0 -> 29260 bytes
 ui/assets/body-pane-1.webp  | Bin 19784 -> 0 bytes
 ui/assets/body-pane-2.webp  | Bin 62196 -> 0 bytes
 ui/assets/body-pane-3.webp  | Bin 58708 -> 0 bytes
 ui/assets/body-title-1.webp | Bin 10308 -> 0 bytes
 ui/assets/body-title-2.webp | Bin 24878 -> 0 bytes
 ui/assets/body-title-3.webp | Bin 23684 -> 0 bytes
 ui/body-notice.js           |   6 ++--
 ui/body-state.js            |   2 +-
 ui/body-tracking.js         |   7 ++--
 19 files changed, 145 insertions(+), 37 deletions(-)
```

# What became of each part

- **1:** nothing changed in those files.
- **2, 3:** *taken as they are.* The six new pictures are byte for byte those that stood in `src/frontend/inchat/pictures/`. `scripts/build.ts` copies the ones the stylesheet names, so the six old ones are gone from `dist/` too.
- **4, 4b, 5, 6:** nothing.
- **7:**
  - `host-character-state.css`: *taken as it is*, with one patch for the shadow root. Compared rule by rule with the port's own `body-notice.css` of 0.9.3: only the selectors differ: `#chat .last_mes` there is `.is-last` here, and the `#chat` before the rules for reduced motion is gone. That file, its pictures and its three patches are gone.
  - `ui/body-notice.js`, `ui/body-state.js`, `ui/body-tracking.js`: *taken as they are*. The first has the markup that two of our patches made before; the second a new sentence in the switch; the third is the repair of the notes.
  - `NOTICE.md`, `manifest.json`, `CHANGELOG.md`: the original's own records.
