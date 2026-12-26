# Megumin Suite for Lumiverse: can the port follow the original more closely?

## Summary

- **Answer: a little, not much.** Megumin Suite does exist for Lumiverse (11.5, same author, nearly the same code). But the original does not *work together* with it: its README says to keep Megumin Suite **switched off**, and its World State window warns that "the two will clash".
- **Reply cards: nothing to port.** The original still has the code for showing Megumin's cards in its window, but 0.6.3 never runs it, and 0.6.4 is the same. Only our reason in CHANGES.md is wrong.
- **Two small things can now be followed:** the warning in the World State window, and hiding Megumin's cards under replies. Without the second, Megumin draws a card out of *our* hidden blocks, with Notebook secrets behind a "Show" button.
- **`[[tags]]` presets are possible**, but bring little: the texts filled in are Radiance's own, which our three presets already carry. Dev mode never depended on Megumin Suite in Lumiverse.
- **Installed together today, the prompt survives** (from the code). The trouble is on the page, plus a wait of up to 4 seconds per reply when no page is open.
- **Recommendation:** add the warning, hide the cards while a Radiance preset is in use, add "keep Megumin Suite off" to the README, correct CHANGES.md. Leave `[[tags]]` and Dev mode out.

**Decisions for you**
1. Build the warning? (advice: yes)
2. Hide Megumin's cards: only while a Radiance preset is in use (advice), always as the original does, or not at all?
3. Hide Megumin's floating button too, as the original does? (advice: no, it is the way to Megumin's own off switch)
4. Do `[[tags]]` presets stay out (D-7)? (advice: yes, with a new reason in CHANGES.md)

---

How to read this: **Known** means read in the code. **Supposed** means concluded, not seen running. Nothing was installed or run.

| Short name | Where |
|---|---|
| `up/` | `upstream/` (Radiance Within 0.6.3) |
| `src/` | this port |
| `ML/` | `~/.cache/radiance-within-lumiverse/contrib/megumin-suite-lumiverse/` (commit `45554d2`) |
| `MS/` | `~/.cache/radiance-within-lumiverse/contrib/megumin-suite-sillytavern/` (commit `215d15b`, the one `up/NOTICE.md:3` names) |
| `LV/` | `~/.cache/radiance-within-lumiverse/lumiverse-source/` (1.3.0) |

## 1. What the original does with Megumin Suite

The rule it goes by is `up/README.md:11`: "Keep the original Megumin Suite extension switched off while you use it."

| # | Touch point | Where | What a player gets |
|---|---|---|---|
| T1 | A preset with `[[prompt1]]` in a card counts as a Megumin preset, whatever its name | `up/megumin-preset.js:16`, `up/release-runtime.js:14-24` | The trackers run with Megumin's own preset, also when Megumin Suite is on |
| T2 | Fills the preset's `[[tags]]` with Dev mode's version in use, only when Megumin Suite is off; removes the tags it has nothing for | `up/release-runtime.js:131-137`, `up/live-assembly.js:114-123`, `up/megumin-preset.js:30-94` | Megumin's V11 or V10 preset works without Megumin Suite, with Radiance's texts in it |
| T3 | Checks that each filled part is in the request | `up/megumin-preset.js:99`, `up/release-runtime.js:159-165` | A warning when parts are missing. With Megumin Suite on: "could not be checked" |
| T4 | Story language and pronouns go into `[[Language]]` and `[[pronouns]]` instead of a message of their own | `up/native-language.js:13`, `up/story-language.js:66-81` | The rule is not sent twice |
| T5 | Notices that Megumin Suite is on: its button `#prompt-slot-fixed-btn` without `ps-suite-off`, or a card `.meg-blocks` in the chat | `up/host-buttons.js:146-147`, `up/release-runtime.js:101-106` | See T2 and T6 |
| T6 | Warning in the World State window | `up/host-world-card.js:100`, `up/host-buttons.js:423` | "Megumin Suite is also switched on. Switch it off … or the two will clash." |
| T7 | Hides Megumin's floating button, always | `up/host.css:39`, `up/host-buttons.js:135` | One button less. Megumin's window cannot be opened from it |
| T8 | Hides Megumin's cards under replies, except choices | `up/host.css:41-47`, `up/host-buttons.js:136-137` | No second set of trackers under each reply |
| T9 | Moves Megumin's card into the World State window, with "Earlier reply", "Later reply", "Under replies too", and shows its helper model at work | `up/host-buttons.js:353-394, 498-546`, `up/host.css:48-58` | **Nothing: it never runs.** Both ways to show the window set `hud.native = true` (lines 553 and 631), `sync()` then returns at line 500, and `up/host.css:142-144` hides the three controls. Only the dot on the World State button while the helper works is left (`host.css:55`) |
| T10 | Reads chats begun with Megumin Suite: `<Scene>` lists, `<World_State>` in the final `<Blocks>`, older one-line forms | `up/ui/world-model.js:572-575, 848-862, 958-966`, `up/ui/reply-blocks.js:11-22` | An old Megumin chat goes on with its people and places |
| T11 | Imports engines exported from Megumin's Dev Mode | `up/release/engine-format.js`, `up/ui/dev-mode.js` | Own writing engines, in Radiance's Dev mode |

It reads none of Megumin's saved settings (`up/NOTICE.md:35`) and listens to none of its events.

**Dev mode** belongs to T2 and T11, but does not need Megumin Suite. It fills its own preset, "Radiance Within Live", through SillyTavern macros (`up/release/frame.js`, `up/live-assembly.js:56-71`).

**How the port cuts this out today**
- T1: `src/backend/preset.ts:137` goes by the three names only (and older ones).
- T2, T3: nothing calls that code. T4: `src/compat/context.ts:84` gives upstream an empty card list, so its Megumin branch never applies.
- T5, T6: `src/frontend/inchat/world-panel.ts:65` always passes `megumin: false`.
- T7 to T9: not ported (`world-panel.ts:1-3`).
- **T10 is in the port**: it is upstream's own tracker code, used as it is.
- T11 and the Dev mode page: removed by patches in `scripts/patches.ts` ("Dev mode is not part of the port" and the ones after it).

## 2. What the Lumiverse version has

**Version, care, licence (known).** Both are 11.5. The Lumiverse one began in August 2026; its last change is of 23 November 2026, the same day as the commit the original was written against. One open issue, not archived. The SillyTavern one has since only had a README change. Licence CC BY-NC 4.0, as ours. It asks for eleven permissions (`ML/spindle.json`), says "Lumiverse 0.1.0 or newer", and its last changes include a fix for "newer Lumiverse". Whether it runs well on 1.3.0 was not tried.

**How alike (known).** Leaving line endings aside, all of `data/` (engines, tags, block texts) and `src/state/` (tracking) are identical. The prompt filling (`src/engine/injection.js`) is identical too. Different: storage, message access, how cards are attached, images. Missing: Memory Core and the side panel. New: a server part.

| Point | In the Lumiverse version | Where |
|---|---|---|
| Preset name | Same: "Megumin Suite V11 Universal". The file is "… Universal Lumi.json", already in Lumiverse's format. The two V10 files are byte for byte the same | `ML/Presets/` |
| `[[tags]]` | Same set, compared by script | `ML/Presets/…Lumi.json`, `ML/data/slots.js` |
| Reply markup | Same: `<Blocks>` with `World_State`, `World_Update`, `NPC_Inner_Chatter`, `Bonds`, `Character_Sheet`, `CYOA`, and `Notebook`, `Notebook_Update`, `Scene` | `ML/src/features/blocks/registry.js:57-175`, `ML/src/features/notebook/card.js:17-20` |
| Card markup | Same classes. It hangs in a box of its own after the text, no longer inside it | `ML/src/features/blocks/chat.js:275-287`, `ML/src/blocks/render.js:738-746` |
| Floating button and off switch | Same id and same class, now in a Lumiverse float widget | `ML/src/lumi/window.js:97-102`, `ML/src/core/power.js:53` |
| Engine export | Same format; its Dev Mode differs only in the word "Lumiverse" | `ML/src/ui/devmode.js` |

**How its text gets into the prompt (known).** A prompt interceptor with priority 50 (`ML/src/backend.js:398-450`). It sends the assembled messages to the open Lumiverse page, which fills the tags and sends them back. Lumiverse runs lower numbers first (`LV/src/spindle/interceptor-pipeline.ts:30, 89`) and ours has 100 (`src/backend/backend.ts:154`). So **Megumin always goes first**, and our instruction is put in afterwards.

## 3. How two Lumiverse extensions can see each other

| Way | Usable? |
|---|---|
| Stored reply text | Yes. Each sees everything the model wrote, the other's hidden blocks too |
| Interceptor | Yes. The later one sees what the earlier one left. We see whether `[[tags]]` are still unfilled |
| The preset's blocks | Yes, with the `presets` permission, which we have |
| The page | Yes. Both run in the same document, and `ctx.dom.addStyle` without a scope applies to all of it (`LV/frontend/src/lib/spindle/dom-helper.ts:139-153`). The original's checks in T5 to T8 work here in principle |
| `window.megumin` | Exists (`ML/src/frontend.js:662`), but it is meant for the console. Better not to build on it |
| `spindle.rpcPool` | Lumiverse's official way (`LV/src/spindle/shared-rpc-pool.service.ts`). The other side has to offer something, and Megumin Suite offers nothing |
| Asking which extensions are installed | I found no call for it in `LV/src/spindle/worker-runtime.ts` |

**Out of reach:** our server part cannot see Megumin's off switch; only the page can. And upstream's selectors `#chat .mes` do not exist in Lumiverse, so its CSS cannot be copied word for word.

## 4. Can the port follow the original now?

Line counts are estimates, without tests.

### Worth it

**A. The warning (T5, T6).** In `world-panel.ts:65`, pass whether Megumin's button is on the page without `ps-suite-off`, or a card is in the chat. One new patch for "SillyTavern's extension list" in `host-world-card.js`. About 15 lines. Low risk. It stays exactly the original's behaviour.

**B. Hide the cards (T8).** A style rule for `.meg-blocks`, with the original's exception for choices, switched on and off from the page. About 25 lines in `src/frontend/inchat/`. Low risk.
- The original does this *always*, also in a chat on Megumin's own preset. There the cards are then shown nowhere, and the switch to bring them back is hidden too.
- "Only while a Radiance preset is in use" avoids that, but is a difference for CHANGES.md. That is decision 2.

**C. Documents.** Section 6.

### Possible, but little gain

**D. `[[tags]]` presets (T1 to T4).**
- *How:* recognise the preset by `[[prompt1]]`, and run upstream's `fillMeguminMessages` in our interceptor. Megumin runs first, so tags that are still there mean it is off or did not answer: simpler than the original's check of the page.
- *Size:* 300 to 500 lines. `preset.ts`, `user-session.ts`, `chat-session.ts`, `backend.ts`, `compat/context.ts`, `contract.ts` (frozen), the Preset page's patches, and a place to keep which of the three versions is in use. Without Dev mode, the choice would be those three.
- *Risk:* medium. Trackers would start in chats where they are off today. Following the original exactly, they would also run beside a switched-on Megumin Suite, and both would ask the model for `<World_Update>`.
- *Stays different:* the filled text is not counted when Lumiverse cuts the history to size, because that happens before interceptors. If Megumin is on but does not answer, we would fill the tags where the original leaves them.
- *Gain:* Megumin's card layout and its two "this is fiction" messages, around texts our presets already have.

**E. Dev mode, with engine import (T11).** Another 600 to 1000 lines. Megumin Suite's arrival makes engine files easier to come by for Lumiverse users, and changes nothing else about D-7.

**F. Hide the floating button (T7).** One line. It takes away the way to Megumin's off switch, which is what the warning asks for. Whether Lumiverse's own frame around the widget would stay visible is open.

### Not possible, or nothing to do

**G. Reply cards in the World State window (T9).** The original does not do it either. A port would add something the original lacks.

**H. Old Megumin chats (T10).** Already in the port. *Supposed* to work with chats from Megumin Suite for Lumiverse, since the markup is the same and the reply is stored as written.

## 5. Do they get in each other's way today?

Case: both installed and on, a Radiance preset in use, unless it says otherwise.

| # | What happens | Known or supposed | How bad |
|---|---|---|---|
| 1 | **Megumin draws a card out of our hidden blocks.** It looks for its tags anywhere in the stored reply, also inside our HTML comment, whatever preset is in use (`ML/src/blocks/render.js:70-110`, `ML/src/features/blocks/chat.js:311-333`). `World_Update`, `NPC_Inner_Chatter` and `Notebook_Update` have the same names. Notebook lines are behind "Show what the story is hiding" (`ML/src/features/notebook/card.js:128-148`), so a click from a spoiler (it asks first, until told not to in that chat, line 196). Its off switch does not stop the cards (`ML/src/core/power.js:4-11`); only disabling the extension does | Code known, look supposed | **The one that matters** |
| 2 | **Megumin records our blocks as its own** World State (if switched on there) and Notebook (on by default with its V11 engine) for that chat (`ML/src/state/index.js:723-727, 893, 1523-1553`). It shows when that chat later uses Megumin's preset | Known | Small |
| 3 | **Every reply takes a detour through the page.** Megumin rewrites the messages of any preset there. With no page open it waits 4 seconds, then gives up (`ML/src/backend.js:359, 392`). If its helper model is still at work, up to 30 seconds (`ML/src/frontend.js:215-228`) | Known | A nuisance |
| 4 | **Its helper model can run after our replies too**, which costs calls. There is no check of the preset (`ML/src/frontend.js:249-300`). Off unless the user sets it up | Known | Only for those who use it |
| 5 | **History:** Megumin takes its own tags out first, ours follow (`ML/src/engine/hideBlocks.js`, `src/backend/prompt.ts:18`). No block gets through. If a reply held only tags Megumin knows, an empty `<!-- -->` stays | Known | None |
| 6 | **Continue:** we leave the reply being continued as it is; Megumin strips its tags from it all the same | Known | Small. The model may write the blocks again |
| 7 | **Our presets' text:** Megumin squeezes blank lines and removes some image code in every message (`ML/src/engine/injection.js:446-461`). I ran the same replacements over our three presets: nothing changes, so our check of the request should not complain | Known for today's presets | None |
| 8 | **Where our instruction goes** depends on marks on each history message. Megumin keeps them since 29 October 2026 (its pull request 1). With an older Megumin, our instruction would land at the very end and the history would not be cleaned by us | Known | None with 11.5 |
| 9 | **Hidden tags on the page:** both hide `Notebook` and `Notebook_Update`. Lumiverse allows that (`LV/frontend/src/lib/spindle/message-interceptors.ts:259-268`). While a reply streams, "Megumin Suite is processing…" could show, because we hide only our own note (`src/frontend/inchat/veil.ts:113-114`) and Lumiverse shows the note of whoever registered first (line 279) | Supposed | Cosmetic |
| 10 | **Megumin changes saved messages**, to put images in and with one add-on (`ML/src/st.js:238-292`, `ML/src/frontend.js:421-430`). We never do. For us that is an ordinary edit | Known; that nothing is lost is supposed | Small |
| 11 | **With Megumin's preset in use** our trackers are off and we leave its story prompts alone. In Impersonate we take its Notebook text out of the prompt (`src/backend/backend.ts:117`), as the original would | Known | None |
| 12 | **Preset choice and regex scripts:** neither selects a preset by itself. The scripts in Megumin's preset file are tied to that preset when it is imported and switched off with it (`LV/frontend/src/hooks/useLoomBuilder.ts:865-879`, `LV/src/services/regex-scripts.service.ts:423-431`) | Known | None |
| 13 | **Styles:** Megumin's sheet applies to the whole page. Our window stands in a shadow root and the workspace in a frame, out of its reach | Known | None |

**What a lab test would have to show** (Megumin Suite 11.5 and the port in one Lumiverse 1.3.0, fake model):
1. A reply with `World_Update`, `NPC_Inner_Chatter` and `Notebook_Update` in one comment: which card appears, what is readable without a click, and the same with Megumin's switch off.
2. The prompt of a second reply: our instruction in its usual place, no old blocks, no "missing section" warning.
3. The same reply with every page closed: the wait of about 4 seconds, then our instruction still there.
4. Streaming: does "Megumin Suite is processing…" show?
5. Continue with both on: are blocks written twice?
6. After A and B: the warning comes and goes with Megumin's switch, the card is gone, choices still work.
7. A chat begun on Megumin's preset, then switched to ours: people and places are taken over.

## 6. What to correct in our documents

| Where | Now | Should say |
|---|---|---|
| `CHANGES.md:86` | Left out because "Megumin Suite does not exist for Lumiverse" | Wrong twice. It exists, and the original no longer shows the cards either. Drop the row, or say the unused code is left out |
| `CHANGES.md:15` | "Left out: … Megumin Suite support" | "Presets made of `[[tags]]`". There is no other support to leave out |
| `CHANGES.md:85` | `[[tags]]`: "Agreed with the owner" | Add what a player notices: the trackers do not run with Megumin's preset, while in the original they do |
| `CHANGES.md:147` | Under "Not changed": trackers run only with a Radiance Within preset | Incomplete. The original also runs them with "Radiance Within Live" and any `[[tags]]` preset |
| `CHANGES.md`, sections 1 and 2 | Nothing on the warning (T6), the hidden cards (T8), the hidden button (T7) | A row for each one that is not built |
| `CHANGES.md:133` | "50 small text replacements in 18 files" | Count again if A is built |
| `README.md` | Nothing | The original's own advice is missing: keep Megumin Suite switched off. In Lumiverse that means disabling the extension, as its off switch leaves the cards |
| `README.md:94` | `[[tags]]` presets are not included | Right. Could add that such a preset needs Megumin Suite itself |
| `docs/ARCHITECTURE.md:133`, `NOTICE.md:32` | `[[tags]]` presets are left out | Right |
| `decisions.md`, D-7 | "Megumin's reply cards" stay out | Still fine as a decision. Whatever you decide now goes in as a new line |

The original's 0.6.4 (D-19) changes none of this: the six files that deal with Megumin Suite on the page and in the prompt are the same as in 0.6.3.
