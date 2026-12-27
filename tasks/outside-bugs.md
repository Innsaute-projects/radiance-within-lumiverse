# Bugs in other people's projects: checked, and ready to post

**Later on 26 December:** Radiance Within 1 to 4 were posted (its issues 1 to 3) and are mended in its 0.6.8; 5 was not posted and is still there (also in 0.6.17). Lumiverse 2, 3 and 4 are its pull requests 596 to 598.

Checked on 26 December 2026. Nothing was posted then. Line numbers of Radiance Within are those of 0.6.4 (25 December); its version 0.6.6 still had all five; those of Lumiverse are 1.3.0, and the files concerned are the same on `staging` (c22db50).

## Verdicts

**Radiance Within**
1. Character thoughts in the wrong preset's words: **confirmed by running** (its own modules in node). Happens with the default Dev mode choice, so to anybody who selects Radiant Rays V3.4.
2. Character State tab stays on the old reply during Regenerate: **confirmed by running** (its own test simulator). A swipe is right, only Regenerate is wrong. The one-word fix was tried: it works, and the 41 dock and Character State tests still pass.
3. The workspace stays behind the story: **confirmed by running** (its real page in jsdom). Our steps were wrong: the Bonds page has no field to click into. An open dialog does it on every page, a focused field only on World State, Inventory, Notebook and Blocks.
4. "Use the Radiance Within preset" takes the focus out of the window: **confirmed by running** (its own small test page).
5. Quick access closes on a phone with the keyboard open: **holds by reading**, not tried on a phone. That a `resize` closes the menu was run. SillyTavern's page has `interactive-widget=resizes-content`, so on Chrome for Android the keyboard does cause one.

**Lumiverse**
1. Drawer tab: skipped, reported already (#590, open).
2. A page misses a preset chosen elsewhere: **confirmed by running** (the real `settings.ts` with a stand-in for the server), and seen before on a real server. Cause found, and wider than presets: it can hit any setting.
3. `ui.layout` gives zeros: **confirmed by running** (the real `state-selectors.ts` with the class names of a production build).
4. `match: { isDryRun }` never matches: **confirmed by running** (the real pipeline). `isDryRun: false` is worse than useless: the interceptor never runs at all.

None is "not a bug", none is fixed on staging or in 0.6.6.

**Duplicates:** none found. Radiance Within has no issues or pull requests at all. In Lumiverse, all 69 issue titles, the titles of the newest 100 pull requests, and searches for the terms concerned were looked at. The closed #544 repairs one consequence of number 2, not its cause.

## What to report, in which order

1. **Lumiverse 2** (issue L-A). Affects ordinary users, and the cause is known.
2. **Radiance Within 1** (issue R-A). Changes what the AI is told. By itself, since it is the one that matters most there.
3. **Lumiverse 3 and 4** together (issue L-B): both are small, and only extension authors meet them.
4. **Radiance Within 2 and 3** together (issue R-B): both show an old state.
5. **Radiance Within 4 and 5** together (issue R-C): minor. Try 5 on an Android phone first. If it does not happen, delete that half.

Before posting: Lumiverse's bug template asks for the report from Settings → Diagnostics; paste it where marked, and look through it for private things. For L-A, run the steps once more with two devices: what was seen on the real server is the end result, and the order of events behind it was only reproduced in a script.

---

## L-A (Lumiverse)

**Title:** [Bug]: A settings change from another device is ignored once after this page saved the same setting

## Issue description

Lumiverse 1.3.0. If I pick a preset on one device and then pick a different one on another device, the first page can keep showing the old preset. Picking the old one again on that page then does nothing, because the page thinks it is still selected.

It isn't only about presets, any setting that is saved the same way can be affected.

## Steps to reproduce

1. Open Lumiverse on two devices, A and B.
2. On A, select preset 1. Wait a few seconds so it is saved.
3. On B, select preset 2.
4. Look at A: it still shows preset 1.
5. On A, select preset 1 again.

It depends on timing (see below), so it may not happen every time.

## Expected behavior

A switches to preset 2 after step 3. If it missed that, step 5 should at least select preset 1 again.

## Actual behavior

A stays on preset 1, and step 5 sends nothing. The server keeps preset 2.

## Diagnostics report

<details>
<summary>Diagnostics report (click to expand)</summary>

```text
REPLACE WITH THE REPORT FROM SETTINGS → DIAGNOSTICS
```

</details>

## Additional context

I think the cause is in `frontend/src/store/slices/settings.ts`:

- `persistBatch` (line 337) notes the saved keys in `lastCommittedSettingsKeys` when the PUT has been answered, so that the page can ignore its own `SETTINGS_UPDATED`.
- The server sends that event before it answers the PUT (`putManyAsync` in `src/services/settings.service.ts`, line 180). So the page's own event usually arrives first, and is already skipped because a save is still running.
- The note is made after that and nothing uses it up. The next `SETTINGS_UPDATED` for that key, which is somebody else's, is then taken for the page's own in `consumeOwnSettingsUpdate` (line 648) and dropped.
- `setSetting` skips a value the page already has, so choosing the preset again does nothing.

I ran the real `settings.ts` in a small script with a fake server. With the event before the answer, the first change from elsewhere is ignored and the second one works. With the event after the answer, both work. I also saw the end result on a running 1.3.0. The file is the same on `staging` right now.

Possible fix (not tried): when the page's own event arrives while its save is still running, remember that, and don't add those keys to `lastCommittedSettingsKeys` afterwards. An id of the sending page in the event would be safer, since the page could then tell its own events apart for sure.

#544 looks related: it handles a client that still has the old preset, and this could be one way a client gets there.

Found while porting an extension to Lumiverse.

---

## R-A (Radiance Within)

**Title:** Character thoughts use Holo Alpha 1's wording when Radiant Rays V3.4 is selected

Version: 0.6.3, and the code is the same in 0.6.6.

**What happens**

With the fixed preset Radiant Rays V3.4 selected, the Character thoughts block is still asked for in the words of the version that is in use in Dev mode. That is Holo Alpha 1 unless you changed it, so it happens with the default settings.

**Steps**

1. Leave Dev mode as it is (Holo Alpha 1 in use).
2. Select the preset Radiant Rays V3.4.
3. Put Character thoughts among the blocks.
4. Send a message and look at the prompt.

The block says "Protect mysteries in freely chosen thoughts", which is Holo's text. Radiant Rays has "A fresh thought can arise from the current moment" there.

**What I would expect**

The wording of the selected preset. The changelog also says that thoughts are asked for in the preset's own words.

**Where**

`innerChatter()` in `live-assembly.js`, line 125, always reads `store.active()`, which is Dev mode's version. It is used in `index.js`, line 532. That is right for the live preset and for Megumin presets, but not for a fixed one.

**Possible fix**

When `selectedMode(...)` is `'release'`, find the entry of `RELEASES` whose name is the selected preset and read `store.get(entry.id)` instead. `store.active()` can stay for everything else.

I ran the extension's own modules in node with a stand-in for SillyTavern, and the text above is what it handed over for the prompt. I didn't try the fix. Found while porting the extension to Lumiverse. Thanks for making it!

---

## L-B (Lumiverse)

**Title:** [Bug]: Two extension API values don't work: `ui.layout` is always 0, and `match.isDryRun` never matches

## Issue description

Lumiverse 1.3.0, lumiverse-spindle-types 0.6.88. Two small things for extension authors. I put them together because both look like short fixes, but I can split them if you prefer.

**1.** `ctx.state.get('ui.layout')` gives 0 for `chatRowWidth`, `chatRowHeight` and `chatColumnInnerMaxWidth`, also with a chat open.

**2.** An interceptor registered with `match: { isDryRun: false }` never runs, not even for normal generations. With `isDryRun: true` it never runs either.

## Steps to reproduce

1. In a frontend extension, open a chat and log `ctx.state.get('ui.layout')`.
2. In a backend extension, register an interceptor with `{ match: { isDryRun: false } }` that logs a line, then send a message.

## Expected behavior

1. The real sizes of the chat.
2. `false` runs for real generations, `true` for dry runs.

## Actual behavior

1. All three sizes are 0, only `uiScale` is filled in.
2. The interceptor is never called.

## Diagnostics report

<details>
<summary>Diagnostics report (click to expand)</summary>

```text
REPLACE WITH THE REPORT FROM SETTINGS → DIAGNOSTICS
```

</details>

## Additional context

**`ui.layout`:** `readLayout` in `frontend/src/lib/spindle/state-selectors.ts` (lines 80 to 82) looks for `.body`, `.chatColumn` and `.chatColumnInner`. Those are CSS module names, and the build renames them, for example to `_chatColumn_1vmpm_120`. The same elements in `ChatView.tsx` already have fixed names, so this should do:

```ts
const body = document.querySelector('[data-lumiverse-surface="chat-body"]')
const chatColumn = document.querySelector('[data-lumiverse-surface="chat-column"]')
const chatColumnInner = document.querySelector('[data-lumiverse-surface="chat-column-inner"]')
```

The existing test passes because its fake document answers to `.body`, so it would need the new selector too.

**`isDryRun`:** `matchesInterceptorContext` in `src/spindle/interceptor-pipeline.ts` (line 66) reads `value.isDryRun`, but the context built in `src/services/generate.service.ts` (line 1078) only has `dryRun`. Comparing with `value.dryRun` would fix the filter. The types also promise `isDryRun` in the context an interceptor receives, and as far as I can see in the code it is missing there as well, so setting both names in the context might be the better fix.

I ran both modules in small scripts: the first with the class names of a production build, the second with contexts like the ones `generate.service.ts` builds. I didn't try them through an installed extension, and I didn't try the fixes. All of these lines are the same on `staging` right now.

Found while porting an extension to Lumiverse.

---

## R-B (Radiance Within)

**Title:** Two places keep showing the old state: the Character State tab during Regenerate, and the workspace after a dialog

Version: 0.6.3, and the code is the same in 0.6.6.

### 1. Character State tab during Regenerate

**Steps**

1. Turn "Open in the Background" on, and set Character State to "In the World State window".
2. Open the Character State tab.
3. Press Regenerate on the last reply.

While the new reply is written, the tab still shows the thoughts and bonds of the reply that is being replaced. The other tabs show the story without it. With a swipe the tab is right too, so it is only Regenerate.

**Where:** `index.js`, line 582. `attachCharacterState` gets the plain `getContext`, and the trackers get `storyContext`, which leaves out the reply that is being replaced.

**Fix:** pass `getContext: storyContext` there. I tried this in your test simulator: the tab then shows the reply before, and the tests in `dock.test.mjs` and `character-state.test.mjs` still pass.

### 2. The workspace misses an update while a dialog is open

**Steps**

1. Send a message, and open the workspace on the Bonds page while the reply is being written.
2. Open a dialog, for example the search with Ctrl+K.
3. Wait until the reply is finished, then close the dialog with Escape.

The page still shows the values from before that reply, until you click something that redraws it or the next update comes. The same happens on pages with a field (World State, Inventory, Notebook, Blocks) if the field has the focus when the reply ends.

**Where:** `storyUpdated()` in `ui/main.js`, line 619. It returns early when a dialog is open or a field has the focus, which makes sense, but nothing draws the page afterwards.

**Possible fix (not tried):** remember that an update was skipped, and call `storyUpdated()` again when the dialog closes or the field loses the focus.

I tried this with the real workspace page in jsdom, not in a browser. Both found while porting the extension to Lumiverse.

---

## R-C (Radiance Within)

**Title:** Quick access: focus leaves the World State window, and the menu may close at once on phones

Version: 0.6.3, and the code is the same in 0.6.6. Both are small.

### 1. Escape doesn't close the World State window after "Use the Radiance Within preset"

**Steps**

1. Select another preset and open the World State window.
2. Press "Use the Radiance Within preset" in its note.
3. Press Escape.

The window stays open. I would expect Escape to close it, as it does before the button is pressed.

**Where:** `turnOn()` in `host-buttons.js`, line 787, always moves the focus to the Quick access button. That fits when it was started from the Quick access menu, but this button is in the window, and the window only hears Escape while the focus is inside it.

**Possible fix (not tried):** move that `focus` call to the menu's own click handler (line 761), and put the focus on the window when the button in the window was used.

I ran this with the small test page from your `dev` folder.

### 2. The Quick access menu may close right after opening on a phone

I only read this one in the code, I haven't tried it on a phone.

**Steps to try:** on Android, tap into the message box so the keyboard opens, then tap Quick access.

Opening the menu moves the focus to it, so the keyboard goes away. SillyTavern's page uses `interactive-widget=resizes-content`, so that changes the height of the window and sends a `resize`, and `host-buttons.js` (line 798) closes the menu on every `resize`.

**Possible fix (not tried):** when only the height changed, place the menu again instead of closing it.

Found while porting the extension to Lumiverse.
