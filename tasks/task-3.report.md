# Task 3: presets and the workspace

**Approach.** Upstream's own card is drawn by upstream's own code. Patches feed it the shipped presets with the one in use marked, and point its button at `release:use` with a name. The build measures the presets with upstream's version store (`presetSummaries`), so names, notes and token counts are upstream's. Everything else is upstream's code in the bundle.

**Built**
- Preset page: card "Presets" always, for all three. The button adds and selects by name (`main.js` -> `host-state.js` -> bridge -> `useRelease({ restore, name })`), with Dev mode's own words for that button ("… is now in use. The next story request gets it."). The token popover measures the preset in use, as it measures the chosen version in the original.
- `workspace-window.ts` waits for the chosen name, not for any Radiance preset: from one of ours to another, the old check was satisfied at once.
- `preset.ts`: without a name, the shipped preset in use, else the default (upstream's `useRelease`). Before, restoring an edited Radiant Rays rewrote or added Holo Alpha 1 instead.
- A page that does not come says upstream's new words, with Lumiverse in them. "browser storage" is gone from the other message.
- Texts: "Open Radiance from an active Lumiverse chat.", the sharing switch's failure, and "Workspace too large to save. Export a copy." (also `TOO_LARGE` in `src/shared/contract.ts`, allowed by main; for `CHANGES.md`).

**Upstream's changed lines**
| File | Account |
|---|---|
| `release/contract.js`, `integrity.js`, `version-store.js` | Third preset, its hashes, engines of their own: used by the build and `preset.ts`; `missing` stops the build. `frame.js` and `engine-format.js` did not change |
| `release-runtime.js` | No change since 0.4.2; its rule for the name was not followed, now is |
| `ui/main.js` | Comes along: Bonds input and trackers, `before` in `forgetOtherChat`, `people` in `windowTabs`, Bonds without a chat, `dock:people`, Bonds' words |
| `ui/settings-panel.js` | Comes along: Character State card, mixed language, `languageLabel` |
| `ui/story-panels.js` | Comes along: Standing, `bonds.base`, notebook `told` and `notebookTakeIn`, the old field editor gone. "Presets" card: patched |
| `index.js`, workspace window | `windowOf` in `dismiss` and `notifyFrame`: not needed, the frame is asked by message and only once it runs (`running`). `load` listener: the failed fetch in `addFrame`. `setDock`'s redraws: task 2, by `onChange('settings')`. The rest of `index.js` is task 1's and 2's |

**Checks** `scripts/check.sh`: PASS. `scripts/check.sh --e2e tests/preset`: PASS (run before a one-line type fix in `preset.test.ts`; nothing in `src/` changed after it). A one-off script in a real Lumiverse, not kept: each preset chosen in turn, one copy each, selected there, its text in the next request, an edited Radiant Rays noticed and restored: all passed.
- New: preset in use without a name; sizes and tokens counted again from the preset files; same "too large" words on both sides; sweep for SillyTavern words; in Chrome beside the original: the card (markup, boxes, popover), Character State's switch, Standing and the tracker editor; an edited and a refused choice.
- Updated: "a page that does not load" expects the new words (task entry); two checks find the banner's button by its name, now that the card has buttons with the same action; the popover test became part of the size test; the download check has three presets.
**Scope** `workspace_desktop_preset` and `workspace_phone_preset` only (69 lines came, 43 went, each): the card. Nothing else changed.
**Assumptions**
- "Every text a player can see": words that no path of the port reaches keep upstream's text. `patches.test.ts` lists them and fails on a new one.
- The restore toast keeps upstream's words, "The Radiance Within preset was added and selected.", for every preset.

**Upstream bugs:** none found.
**Open:** `CHANGES.md` (orchestrator): four new differences: the card, the popover, the load message, the two storage texts; the patch count.

**Keepalive:** it worked: 5 waits, none lost, the ones I needed woke me within seconds (e.g. `6b2ea2fb57081a00`: check ended 22:39:50, woken 22:39:54). Two things to know:
- The hook serves the oldest open wait, not the id in `parked <id>`. Twice I registered a wait and then went on working because it was settled already (`6b2ea09b35e97520` 22:28:03, `6b2ea24300e77365` 22:35:07). At my first real stop, 22:38, both woke me before the one I had named. Harmless, but SKILL.md does not say it, nor how to drop a wait.
- At the end of `6b2ea69b661e2723` (23:07:12) the wake came together with a "[handback-send-enforce] report not delivered, hand back now" line, while the task was not committed yet. The two contradict each other; I finished first.
