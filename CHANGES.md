# Changes from the original

Everything that differs between this port and the original
[Radiance Within](https://github.com/stalinjozef346-cmyk/RadianceWithin) 0.6.25 (commit `b2abeb1`).

The aim is that it behaves exactly the same. So each difference below has its reason, and nothing was added or changed because it
seemed nicer, with one exception: how long the heart of a Body State notice goes on beating, which the owner of the port chose.

**In short**

- The original's code is in `upstream/`, unedited. 144 of its 149 script files run in the port as they are, 21 of them with
  small text patches made while building.
- The preset texts are word for word the same.
- Saved chat messages are never changed, as in the original.
- Left out: Dev mode, presets made of `[[tags]]`, and moving old SillyTavern stories over.

Contents: [1. What you may notice](#1-what-you-may-notice) · [2. Left out](#2-left-out) ·
[3. Changed under the hood](#3-changed-under-the-hood) · [4. Patches to the original's files](#4-patches-to-the-originals-files) ·
[5. Not changed](#5-not-changed)

## 1. What you may notice

### Setup and presets

| Difference | Why |
|---|---|
| The three presets are Lumiverse (Loom) presets. They are converted the way Lumiverse itself imports a SillyTavern preset, except for one block: a character card's post-history instructions stand right after the chat, as in SillyTavern. | Lumiverse has no Chat Completion presets. |
| It asks for ten permissions, and says which are missing and what each is for. | Lumiverse extensions need permissions; SillyTavern has none. |
| The Preset page always offers the three presets, each with "Use this preset", and marks the one in use. The token popover measures that one. | The original offers them there only for the preset that Dev mode fills. Otherwise you download the file and import it. |
| There is a drawer tab: on or off in this chat, the workspace, World State, Quick access, missing permissions. | It stands in for SillyTavern's Extensions page. |
| It tells you when a preset bound to the chat, character, persona or connection goes before the one you chose. | SillyTavern's selected preset cannot be overruled that way. |
| When the preset in use is made of `[[tags]]`, it says so and names the button for one that works: in the drawer tab, the World State window and the workspace, and once in a notice when a story reply is asked for. Not for Megumin Suite's own preset while Megumin Suite runs. How to take it out: [below](#the-message-for-tags-presets). | The original fills these tags in; the port does not (see "Left out"). Players of the port loaded the original's preset file for SillyTavern ("Radiance Within V1.0 Alpha", from Discord; nearly Megumin Suite V11's own), saw only "off", and did not know why. |
| Texts say Lumiverse instead of SillyTavern, and "preset editor" instead of "Prompt Manager". | It is where you are. |

### In the chat

| Difference | Why |
|---|---|
| On a phone, World State and Quick access are in the Extras menu. | Lumiverse's message box has no room for two more buttons there. |
| The World State window keeps 12 pixels from the screen's edges, lies under Lumiverse's drawer and over the Quick access menu, and fills the screen on a phone. Without the `ui_panels` permission it opens as a pop-up. | The port makes it one of Lumiverse's floating widgets, which have these rules. |
| "Open in the Background" shows nothing at Lumiverse's usual chat width. Set Chat Width to "Compact" or "Comfortable" in Lumiverse's settings, under Chat, to see it. The World State page says so. | The rule is the original's: it only takes room that is free beside the chat. Lumiverse's usual width is "full", which leaves none. |
| The Character State bar, and the notices above it, stand under a reply, not inside its card. | Lumiverse's cards take swipes and touches for themselves. |
| The newest Body State notice goes on moving after your next message and later replies, for as long as your body is in as bad a way as it says, or worse. It stands still once every wound that grave is looked after and no longer critical, and enough blood is back, or with a newer notice. An injury that no reply told of does not count, nor does the loss of an eye or a limb by itself. | The owner of the port chose it. In the original a notice moves under the last message of the chat only, so it stops as you answer. |
| The notices follow Lumiverse's Font Scale from 14 pixels, not SillyTavern's from 15. | They are to be as large as the chat's text, which starts at 14 here. |
| Who admires you, for some lines of a Fame notice, is read from the Settings page and then from the persona's description, not from the pronouns in Lumiverse's persona editor. | The order is the original's. Lumiverse does not show those pronouns to extensions. |
| When an answer to a rival is refused because the same workspace was changed somewhere else first, a notice says so and the question is back. | The original knows at once; here the answer goes to the server. |
| A hidden update block quoted as code is hidden too. | Lumiverse takes tags out before it knows what is code. |
| A hidden comment at the start of a line that never ends hides everything after it. | Lumiverse draws an open comment that way. |
| A very short reply can show hidden lines in Lumiverse's message browser, in its chat list, and in the push notification for a finished reply, also on a lock screen. | They show the raw beginning of a message (a notification its first 120 characters), as SillyTavern's chat list does. |
| Multiplayer guests receive the raw text of a reply, and see a tracker block that the model wrote without its hidden comment. | Guests do not run this extension's page. |
| With Megumin Suite installed too, its cards under replies are hidden while a Radiance Within preset is in use; of a card with choices only the choices show. With another preset they show as usual. | The original hides them always. With Megumin's own preset that would leave them nowhere to be read. |
| Megumin Suite's floating button stays. | The original hides it. It is the way to Megumin Suite's own off switch. |

### The workspace

| Difference | Why |
|---|---|
| Stories are saved by the server, not in the browser, so every device you use sees the same ones. The header says "Saved in Lumiverse", and messages about a save speak of Lumiverse, not of the browser's storage. | The server writes the prompt, so it needs them. |
| A save that fails shows a moment later. The window can also say that a change is "not confirmed" or that Lumiverse "does not answer". The save is tried again for as long as Lumiverse runs. | Saves travel to the server. The browser's storage answers at once. |
| The page behind the open workspace is slightly darker. | The window stands inside Lumiverse's own dialog. |
| Escape closes the workspace while a reply is being written and does not stop the reply. | Lumiverse would otherwise take the key for itself. |
| The Family Tree names a character card by its id. | Lumiverse has no card file names. |

### Stories, chats and people

| Difference | Why |
|---|---|
| A group's story belongs to its chat. | Lumiverse groups have no id of their own. |
| Opening Lumiverse in a second tab closes the workspace in the first; an editor that was not saved is lost. | Lumiverse keeps one tab active per browser and switches the other off. Settings → Account → Enforce one active browser tab. |
| With several tabs or devices, choosing another persona, or opening a chat that has another one, changes it in all of them, and with it the workspace. | Lumiverse keeps one selected persona for the account, and sets it when a chat is opened. |
| An update asked for with "Request update on next reply" still comes with the next reply after you were in another chat meanwhile. | The original forgets it when another chat is opened. Lumiverse's server goes on with a chat that no page shows, and the request is still what you asked for. |
| Close can take up to a second when Lumiverse answers slowly. | The window waits for the last save to be confirmed or refused. |
| A save of the workspace that is refused after its window closed is said by a notice. | The original knows at once; here the answer can come after the window is gone. |
| Of two devices that change the same setting, the newer choice wins, also when the other one was offline and sends it later. | SillyTavern keeps whatever was saved last. |
| Opening a chat that was never saved, or its workspace, gives every page that shows it the newest settings. | The server keeps one text for all of them. In SillyTavern each tab keeps its own. |
| "Continue in a new chat" first makes the chat, through Lumiverse's export and import, and then saves its records. If something fails or the old chat changes meanwhile, the new chat is deleted again; if it cannot be, you are told its name. | Extensions have no call that makes a chat, and its id is only known once it is there. |
| The new chat counts as a branch of the old one. It does not take timed lorebook effects, the memory cortex's index, a multiplayer room or Lumiverse's long-term memory (vectorized messages) along. | They belong to the old chat's messages. |
| A preset bound to the old chat is bound to the new one too, with its block switches. | In the original the new chat runs on the same preset. A branch in Lumiverse does not take the binding along. |
| The new chat uses the same audio files as the old one. Deleting either chat, or such a message, deletes the file for both. | It is so with every branch in Lumiverse. |
| Nothing has to follow a renamed chat or card. | Ids never change in Lumiverse. The original moves stories to the new name. |

### What the model is sent

| Difference | Why |
|---|---|
| Lumiverse's own summaries and Council, and requests other extensions send by themselves, read the stored replies with their hidden blocks, Notebook secrets too. | They do not pass through anything an extension can change. The original cleans such requests in SillyTavern. |
| With "vectorize chat messages" on, a regex script of the extension keeps hidden blocks out of Lumiverse's long-term memory. What was stored before stays until you choose "Recompile Memories". Hidden lines of the latest replies still influence which memories are found. | Lumiverse reads the stored replies for it, and lets no extension change the text it searches with. |
| Old hidden blocks still count when Lumiverse decides how much history fits, so a long chat can lose its oldest messages a little earlier. | It cuts the history before it calls the extension's prompt interceptor. |
| Lumiverse's prompt preview shows the trackers' instructions. | It shows a dry run as the real prompt. |
| An entry found by vector search can be found because of a hidden block. | An extension cannot change what that search looks for. |
| A lorebook entry with a "not" key that stands only in a hidden block stays asleep. | The port only takes entries out of a scan. Putting one in would go past Lumiverse's own counting. |
| If a "not" key is written differently in the story (other capitals, or part of a longer word), an entry that only a hidden block wakes can stay awake. | Lumiverse does not tell an extension whether it forces case or whole words. |
| A lorebook entry left out of a scan does not count that turn for its delay or cooldown. | Lumiverse stops counting for entries that are left out. |
| A variable set in a custom block (`{{setvar}}`, `{{setgvar}}`) holds only inside that instruction, and `{{getvar}}` finds nothing set elsewhere. `{{getgvar}}` and `{{getchatvar}}` read saved ones. | Lumiverse fills an extension's macros in an environment it throws away. |
| `{{time}}` and `{{date}}` are the server's, in 24 hours; `{{isotime}}` is a full date and time, `{{datetimeformat …}}` does not take SillyTavern's patterns, `{{random::1::6}}` is any number from 1 to 6, `{{pick}}` can change with each reply, `{{roll:6}}` gives 0 (write `1d6`), and `{{idle_duration}}` counts from the reply being written. | These are Lumiverse's macros. |
| `{{persona}}` and pronouns are the selected persona's, also when one generation names another. `{{groupNotMuted}}` is empty. | Lumiverse is not told either. |

## 2. Left out

| Not in the port | What it was | Why |
|---|---|---|
| Dev mode and "Radiance Within Live" | Importing, comparing and switching versions of the writing instructions, and the empty preset they are poured into. Its lists of your own presets and of writing styles on the Preset page went with it: another style under a shipped preset is something only Dev mode can send. | Agreed with the owner. The two fixed presets do not use it. |
| `[[tags]]` presets | Filling the blanks (`[[prompt1]]`, `[[banned]]` and so on) in Megumin Suite's presets. So the trackers do not run with such a preset, which in the original they do. | Agreed with the owner. The texts they are filled with are the original's own, which the three presets hold already. |
| Notes kept out of Summaryception | A switch on the Settings page, and that extension's summaries in "Continue in a new chat". | Summaryception is an extension for SillyTavern. For Lumiverse's own memory see "What the model is sent". |
| Moving stories over | Tracked stories saved in SillyTavern are not imported. | They are kept under SillyTavern's file names and dates, which do not exist in Lumiverse. |

## 3. Changed under the hood

Things that work differently inside so that they work the same outside.

**Where it runs.** The original is one page: it reads the chat, saves, and writes the prompt in one place. Lumiverse splits an extension into
a server part and a page part. The port runs the original's trackers in three places (server, chat page, workspace), each with its own copy
of the chat, and the server's copy decides. `docs/ARCHITECTURE.md` describes it.

**Replaced files.** Five of the original's script files are not used:

| Original file | In the port |
|---|---|
| `index.js` | `src/core/core.ts` for settings, branches and trackers; `src/frontend/index.ts` and `workspace-window.ts` for the page |
| `host-character-state.js` | `src/frontend/inchat/character-bar.ts` |
| `engine-versions.js`, `live-assembly.js` | None: they belong to Dev mode |
| `summary-rule.js` | None: it is for Summaryception. Lumiverse's own memory has `src/backend/memory-script.ts` |

Of some other files only the parts that do not touch SillyTavern's page are used:

| Original file | In the port |
|---|---|
| `host-buttons.js`, `host-dock.js` | `buttons.ts`, `world-window.ts` and `dock.ts` in `src/frontend/inchat/` |
| `ui/reply-veil.js` | `veil.ts`, there too. It also covers how Lumiverse draws comments and tags. |
| `native-active-lore.js` | `src/backend/lore.ts`, which reads Lumiverse's lorebooks, also for the canon events of Planted Seeds and the organizations of Fame & Infamy |
| `release-runtime.js` | `src/backend/preset.ts` |
| `next-chat.js` | `src/frontend/next-chat.ts`, which asks Lumiverse for the new chat |

**Instead of SillyTavern:**

| The original uses | The port uses |
|---|---|
| `getContext()` | An object of the same shape, filled from Lumiverse (`src/compat/`) |
| `localStorage` | Files kept by Lumiverse for each user, behind an object that works like `localStorage`. The keys have the original's format, with Lumiverse's ids in them. |
| `setExtensionPrompt` | A prompt interceptor. As in SillyTavern, all instructions become one system message at the same place: after the last chat message. |
| `generate_interceptor`, which cleans the history before the lorebook scan | Two hooks, because Lumiverse scans first. One cleans the history. The other works out which entries only a hidden block would wake, and leaves those out of that scan (`src/backend/world-info.ts`). |
| A frame that calls the page around it | A sandboxed frame that exchanges messages with it. Everything it shows is inside one file, because the sandbox loads nothing. |
| Toasts and confirmation of saves in the page | Lumiverse's toasts, raised by the server part |

**Only here, because of the network:** long chats and large workspaces are sent in parts, a repeated request for the chat is not answered
twice, and two windows that save the same story are told about it in the original's own words.

**Pictures.** The background and the cat are the same pictures, 0.2 MB instead of 0.6 MB, with the cat scaled down to 480 pixels
(it is shown at 198 at most). The pictures of the Body State notices are the original's, copied by the build into `dist/assets`, where
Lumiverse serves them to the page.

## 4. Patches to the original's files

57 small text replacements in 21 script files and one stylesheet, made while building. Each must match exactly once, or the build stops. The full list
is in `scripts/patches.ts`.

| Patches | What for |
|---|---|
| In `ui/main.js` | The sandboxed frame has no address and cannot reach the page around it or load a picture |
| In `ui/main.js`, `ui/story-panels.js` and `host-state.js` | No page, button or text for Dev mode. Its card "Presets" chooses among the presets in Lumiverse, and the page follows a preset that is changed elsewhere |
| In `ui/main.js` and `host-state.js` | Saves are kept by Lumiverse, not by the browser |
| One each in `ui/main.js` and `host-world-card.js` | Why a preset made of `[[tags]]` does not count |
| 32 in all but `host-state.js`, `native-active-lore.js` and `ui/body-alerts.js` | Lumiverse instead of SillyTavern in visible texts |
| One in `ui/body-alerts.js` | Tells which of the open wounds the replies told of, for the notice that goes on moving |
| One in `native-active-lore.js` | It does not load SillyTavern's own script, which says there which lorebooks are on. The port says it |
| One in `host-character-state.css` | What moves in a Body State notice. The original finds its message by names that SillyTavern's page has; the port marks the notice itself, and longer (section 1). The rule that keeps a notice still when your system is set to reduce motion needs the same change |

### The message for `[[tags]]` presets

Added in 0.4.2 at the owner's wish. It only shows text: no prompt, save or preset is touched, so it can go without a trace.
To take it out:

1. Delete `src/shared/tags-preset.ts`, `src/frontend/inchat/tags-notice.ts` and `tests/preset/tags.test.ts`.
2. Undo every part that `git grep -nE 'presetTags|presetNote|madeOfTags|tagsPresetNote|tagsNote|attachTagsNotice'` shows. With
   them go: `frameName` in `src/backend/preset.ts`, `tags` in `PresetInfo` and in `preset()` (`src/backend/user-session.ts`),
   `megumin` in `ChatPage` (`src/workspace/messages.ts`, `src/workspace/boot.ts`, `src/frontend/workspace-window.ts`), and
   `refresh` in what `createDrawer` returns. `meguminRunning` can stay: `megumin.ts` uses it itself.
3. Remove the two patches under "A preset made of [[tags]]" in `scripts/patches.ts`, and the check "a preset made of [[tags]]" in
   `tests/inchat/browser.ts` and in `tests/workspace/browser.ts`.
4. Here: this section, the row under "Setup and presets", the row in the table above, and two off the number of patches. In
   `README.md`, the sentence about `[[tags]]` presets.

## 5. Not changed

- What is tracked, how replies are read, and every instruction written for the model.
- The texts of the three presets.
- The trackers run only while a Radiance Within preset is in use, known by its name. A renamed copy is your own preset.
  (The original also runs them with the two kinds of presets under "Left out".)
- Swipes, edits, deleted messages, Continue and branches count as in the original. What you set by hand comes along to a branch.
- Beside Megumin Suite the World State window warns that it is switched on too, as in the original.
- Settings carry over to new chats, and can be shared by all chats.
- Workspaces exported from the original's Settings page have the same format.
- The credits and the license, CC BY-NC 4.0. See `NOTICE.md`.
