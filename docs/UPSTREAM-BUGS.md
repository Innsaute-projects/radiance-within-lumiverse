# Bugs that are not the port's

Found while comparing the port with the original 0.6.3 and 0.6.4 and with Lumiverse 1.3.0; the original mended 1 to 4 in its
0.6.8 (its issues 1 to 3), 6 and 7 in its 0.6.15 (pull request 4) and 5, 8 and 9 in its 0.6.19 (issue 6, pull request 5), and on 26 December 2026 none was fixed on Lumiverse's `staging`. Issue texts ready to post: `tasks/outside-bugs.md`. "Run" means tried with their own code, "read" only seen in it.

## In Radiance Within (the original)

1. **Character thoughts are asked for in the wrong preset's words.** `live-assembly.js` (`innerChatter`) takes them from the version in use in
   Dev mode, also when a fixed preset is selected. To see it: leave Holo Alpha 1 in use in Dev mode, import and select Radiant Rays V3.4, put
   Character thoughts among the blocks, send a message. The prompt says "Protect mysteries in freely chosen thoughts", which is Holo's. Run.
   The port asks in the words of the preset in use. **Mended in 0.6.8.**
2. **The Character State tab stays on the old reply during Regenerate.** `index.js` gives `attachCharacterState` the plain `getContext`, not
   `storyContext`. To see it: "Open in the Background" on, Character State "In the World State window", open that tab, press Regenerate. The
   other tabs show the story without the reply that is being replaced; this one shows that reply until the new one is finished. Run. **Mended in 0.6.8.**
3. **The workspace can stay behind the story.** `ui/main.js`, `storyUpdated`: nothing is drawn while a dialog is open or, on World State, Inventory,
   Notebook and Blocks, while a field has the focus, and it is not made up for. To see it: open the search with Ctrl+K, let a reply with updates
   finish, press Escape. The old values stand until the next click. Run. **Mended in 0.6.8,** and with it in the port.
4. **"Use the Radiance Within preset" takes the focus out of the World State window.** `host-buttons.js`, `turnOn` always focuses the Quick access
   button. To see it: select another preset, open World State, press the button in its note, press Escape. The window stays open. Run. The
   port does not do this. **Mended in 0.6.8.**
5. **Quick access may close at once on a phone with the keyboard open.** `host-buttons.js`: opening moves the focus to the menu, the keyboard
   goes away, and the `resize` closes the menu. To try: Android, tap into the message box, then Quick access. Run on 27 December
   in the port, in a real Lumiverse at phone size with the keyboard simulated by a lower window: the menu is gone. Not on a real phone. **Mended in 0.6.19,** and with it in the port.
6. **Golden buttons flash dark when the pointer comes to them.** `ui/styles.css`, `.btn-primary`: it rests on a gradient over no colour and goes to the plain
   `#fff0c6` under the pointer with `transition: background .15s`. The gradient goes at once, the colour fades in from transparent. To see it: any page with
   a golden button. A `background-color` under the gradient mends it. Run. `host.css` has no hover rule for
   `.rw-ext .btn-primary` at all, so one would turn dark blue there, but none is shown there today. Read.
   The star at the top left (`ui/radiance.css`, `.rail-home`) has the same fault; on a phone it shows whenever the menu opens. Run. **Mended in 0.6.15.**
7. **The whole workspace goes blank for a frame at a switch, on a phone.** `ui/main.js`: `render()` gives `#app` new HTML, and `raiseToasts()` takes the
   messages down and up again, so every layer is a new one. To see it: Chrome with GPU raster, phone size, `--force-gpu-mem-available-mb=8`, then flip
   World State (7 of 8 times). Run. Only what differs is replaced now (`ui/draw.js`). **Mended in 0.6.15.** On the user's phone (Android, Brave) nothing
   blanks any more with 0.4.2. An earlier note here said that the first flip after a pause still did: that video was most likely of 0.4.1, as the
   phone had never switched to the test branch.
8. **On a phone, Bonds writes what a tracker measures one letter to a line**, and "Edit trackers" cuts off their names (at 360 pixels nothing is left for them). `ui/bonds.css`, `.b-tracker` and
   `.b-tracker-row`: the fixed columns take the room first. To see it: open Bonds at 390 pixels or less. Run. Mended in the port with 0.6.1,
   and **in 0.6.19** by the same fix (its pull request 5), so the port's own is gone.

9. **More that does not fit on a phone.** All pages were opened at 390 and 360 pixels on 27 December, in the port and in the original 0.6.16; each of these was seen in the original. Run.
   - World State: with Open in the Background on and a size other than 100%, "Back to 100%" is off the screen and out of reach (`ui/radiance.css`, `.dock-choice`).
   - Fame & Infamy: the list of audiences runs off the right edge, by 51 pixels at 390, and the page scrolls sideways (`ui/reputation.css`, `.rp-menu`).
   - Inventory: the cards are 330 pixels wide at least, 20 more than their column at 390, and cut off at 360 (`ui/world-live.css`, `.rp-inv-groups:has(.w-item-tools)`).
   - Settings, Systems: 76 pixels for a name, five lines each. Words split in two: "Acquaintance" (Bonds), "Appreciated" (Fame).
   - World State, "Changed this reply": the preview has 7 pixels. The map of NPC Relationships and the Family Tree open with people out of sight (a swipe shows them).
   - The buttons of an item are 24 by 24. In the search results no space stands between the category and the description.
   All of it is **mended in 0.6.19.** Posted as its issue 6, with 5 (Quick access) in it. Text and pictures: `~/radiance-pr/phone-review`.
10. **An old injury gets a notice of its own after a save on the Body State page.** `ui/body-alerts.js`, `bodyAlerts`: replies taken into your own record are told again
   from a blank body, so one that only spoke of a leg lost before the story looks like a new wound (until 0.6.22 with reminders). Set a leg to lost, let a reply restate it with another
   note, then save anything on the page. Read, not run.
11. **Stamina and Mana say nothing after you filled them by hand.** `ui/meter-alerts.js`, `followMeters`: a line that was told is forgotten only when a reply lifts the meter clear
   of it, not when you do. To see it: let a reply bring Stamina to 25, set it to 100 on the Body State page, and let the next reply bring it to 55. No notice comes; after a reply that
   fills it again, one does. Run, with that function alone, in 0.7.1.
12. **The Family Tree's "What the AI receives" leaves out part of what is sent:** the question once a story month, and the whole cards of those who are near. `native-family.js` gives its
   reading a function, `asks`, and `host-state.js`, `readFamily`, passes the reading through JSON, which drops it; `ui/family-tree.js` asks `host.asks?.(view)` and gets nothing. The AI
   does receive it. To see it: let a story month pass for a character made in the story, and open that view. Read, in 0.9.0.
13. **The phone's back gesture is settled as the World State window opens.** `host-buttons.js`, where `hud.back` is made: a window opened on a wide screen that then becomes a phone's (a
   phone that folds, a split screen) fills the screen without the gesture, and one opened on a phone still closes on back, or on Escape, when it floats. Read, in 0.9.0.

Only in its tests: `dev/tests/blocks.test.mjs`, "A new block does not begin with what a deleted one of the same tag held", looks for `12` in a text that also holds
the clock (`blk_<milliseconds>`), so it fails now and then. Run it again.

The fix for 6 and 7 was the port's own, given to the original as pull request 4 and taken out here with 0.6.0.

## In Lumiverse 1.3.0

1. **An extension's drawer tab does not open at the first click.** Reported: https://github.com/prolix-oc/Lumiverse/pull/590.
2. **A page can miss a preset that was chosen on another device.** Choose preset A in Lumiverse's own menu, choose B on another device or by the API,
   then choose A again on the first: nothing happens, because that page still takes A for selected. Seen on a real server, and run: the page's own save event
   arrives before the answer to its save, so the next change from elsewhere is taken for its own (`consumeOwnSettingsUpdate` in
   `frontend/src/store/slices/settings.ts`). It can hit any setting.
3. **`ctx.state.get('ui.layout')` always gives zeros.** It looks for class names that the build renames. Run.
4. **An interceptor's `match: { isDryRun }` never matches.** `interceptor-pipeline.ts` compares `isDryRun` with a context that has only `dryRun`
   (`generate.service.ts`). With `isDryRun: false` it never runs at all. Run.
5. **Deleting a branch takes the audio from the chat it came from**, and the other way round. `chats.service.ts`, `cleanupMessageAttachments` and its
   `Async` twin delete audio files without asking who else names them; for images they ask. To see it: a message with an audio attachment, branch the
   chat there, delete the branch. `GET /api/v1/audio/<id>` is 404 while the first chat still names it. Run.
6. **A preset an extension adds is missing from the Loom list until the page is reloaded**, and the list shows "-- Select Preset --" though the preset is in use:
   every player sees it after their first "Use this preset". `createPreset` in `src/db/preset-operations.ts` announces nothing, unlike an update or a
   deletion. Also for a preset made on another device. Fix ready on 26 December: `~/lumiverse-pr/preset-created` (branch
   `fix/announce-created-presets`, merged as #599), text in `~/lumiverse-pr/preset-created-body.md`. Run.
7. **The chat jumps while scrolling back, each time the first message comes back onto the page.** `GreetingNav.tsx` starts without its character and
   fetches it each time it is mounted, so the greetings button comes late and the row grows. Rows above are not made up for while scrolling up.
   To see it: a phone, a character with alternate greetings, a chat of 30 messages; scroll over the edge between the 11th and the 12th message and back.
   5 of 5 times in the lab (36 pixels), the same without this extension; on the user's phone 44 pixels, three times in a recording of 28 December.
   Still in `staging` on 28 December. Script: `~/lumiverse-pr/greeting-jump`. Run.

Pull requests against `staging`, as of 28 December: item 1 (#590), 2 (#596) and 6 (#599) are merged there, not yet in `main`; 3 (#597) and 4 (#598) are
open, without a review, their test runs waiting for the maintainer's approval. Item 7 is #602, merged into its `staging` on 30 December. Item 5 has none yet.
