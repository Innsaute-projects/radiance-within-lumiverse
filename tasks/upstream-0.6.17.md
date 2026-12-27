# From 0.6.16 to 0.6.17 (a1555ce to 976a8d9)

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
ui/reputation-tracking.js:   const counts = `A group is a village, a household, a guild, an order, never one person${bonds ? ' (how one person feels belongs in Bonds)' : ''}. Name the lasting group, such as the villagers, not the crowd of the moment, nor the brokers of an underworld apart from it. Seen as is the side most of 
ui/reputation-tracking.js:     `- Report each thing once: use a listed headline and group name exactly as written, a new group name only for people none of them covers, and Spread when another group hears of it.${quests ? ` A finished quest is a Deed only when a group hears of it.` : ''}${abilities ? ` An ability shown to a c
ui/reputation.js:   api.modal({ title: 'How reputation becomes known', body: `<div class="rp-knowledge-guide"><p>The story reports what gets around, and you can add or correct it. Either way, an audience knows something only when a source vouches for it and someone carried it there.</p><ol><li><strong>Someone can kno
ui/reputation.js:   api.modal({ title: record.title, body: `<div class="rp-record-details"><div class="rp-detail-badges"><span class="rp-kind-label">${icon(KINDS[record.kind].icon)}${esc(KINDS[record.kind].label)}</span>${certaintyBadge(record)}${record.kind === 'deed' ? `<span class="rp-impact is-${esc(record.impact
```
## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
```
## 6. Presets
## 7. All other changed files: by file
```
 CHANGELOG.md              |  15 +++++
 manifest.json             |   2 +-
 ui/infamy.js              |  23 +++++--
 ui/reputation-model.js    |   9 +--
 ui/reputation-tracking.js | 288 ++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++--------------
 ui/reputation.js          |  28 ++++++---
 6 files changed, 300 insertions(+), 65 deletions(-)
```

---

# What became of it

Port version 0.7.0.

**Parts 1, 2, 3, 5 and 6:** nothing changed.

**Part 4:** nothing.

**Part 4b:** taken as they are. The two of `ui/reputation-tracking.js` are instructions for the model; those of `ui/reputation.js` are the Fame & Infamy page's own, and name nothing Lumiverse does not have.

**Part 7:** every file runs as it is.
- `ui/reputation-tracking.js`: which names are one group (`namesApart` and what follows it), and how a deed is seen. `projectFame` gives the notices the groups' present names, so `fame.turns()`, which `character-bar.ts` reads, has them without a change of ours.
- `ui/reputation.js`: the page, and what an edit takes in. It saves through the same `host.state.values` as before.
- `ui/reputation-model.js`: a divisive deed counts for neither side.
- `ui/infamy.js`: one side for a group in one reply, also in saved replies.
- `manifest.json`, `CHANGELOG.md`: number and words.

**Contracts:** four lines of the Fame instruction, in all eight prompts; all from `ui/reputation-tracking.js`. A fifth changed line is sent only once groups are known, which no pinned prompt has: the test "one group under two names is one" in `tests/engine/backend.test.ts` looks for it, and plays joined groups through the port.
