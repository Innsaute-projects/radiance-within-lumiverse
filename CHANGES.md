# Changes from the original

Everything that differs between this port and the original
[Radiance Within](https://github.com/stalinjozef346-cmyk/RadianceWithin) 0.4.2 (commit `3134794`).

The aim is that it behaves exactly the same. So each difference below has its reason, and nothing was added or changed because it
seemed nicer.

**In short**

- The original's code is in `upstream/`, unedited. 118 of its 122 script files run in the port as they are, 17 of them with
  small text patches made while building.
- The preset texts are word for word the same.
- Saved chat messages are never changed, as in the original.
- Left out: Dev mode, Megumin Suite support, and moving old SillyTavern stories over.

Contents: [1. What you may notice](#1-what-you-may-notice) · [2. Left out](#2-left-out) ·
[3. Changed under the hood](#3-changed-under-the-hood) · [4. Patches to the original's files](#4-patches-to-the-originals-files) ·
[5. Not changed](#5-not-changed)

## 1. What you may notice

### Setup and presets

| Difference | Why |
|---|---|
| The two presets are Lumiverse (Loom) presets. They are converted the way Lumiverse itself imports a SillyTavern preset. | Lumiverse has no Chat Completion presets. |
| It asks for nine permissions, and says which are missing and what each is for. | Lumiverse extensions need permissions; SillyTavern has none. |
| There is a drawer tab: on or off in this chat, the workspace, World State, Quick access, missing permissions. | It stands in for SillyTavern's Extensions page. |
| It tells you when a preset bound to the chat, character or persona goes before the Radiance one. | SillyTavern's selected preset cannot be overruled that way. |
| Texts say Lumiverse instead of SillyTavern, and "preset editor" instead of "Prompt Manager". | It is where you are. |

### In the chat

| Difference | Why |
|---|---|
| On a phone, World State and Quick access are in the Extras menu. | Lumiverse's message box has no room for two more buttons there. |
| The World State window keeps 12 pixels from the screen's edges, lies under Lumiverse's drawer and over the Quick access menu, and fills the screen on a phone. Without the `ui_panels` permission it opens as a pop-up. | It is one of Lumiverse's floating widgets. |
| "Open in the Background" shows nothing at Lumiverse's usual chat width. Set the chat to "compact" or "comfortable" to see it. | The rule is the original's: it only takes room that is free beside the chat. Lumiverse's usual width is "full", which leaves none. |
| The Character State bar stands under a reply, not inside its card. | Lumiverse's cards take swipes and touches for themselves. |
| A hidden update block quoted as code is hidden too. | Lumiverse takes tags out before it knows what is code. |
| A hidden comment at the start of a line that never ends hides everything after it. | Lumiverse draws an open comment that way. |
| A very short reply can show hidden lines in Lumiverse's message browser and chat list. | They show the raw beginning of a message, as SillyTavern's chat list does. |
| Multiplayer guests receive the raw text of a reply, and see a tracker block that the model wrote without its hidden comment. | Guests do not run this extension's page. |

### The workspace

| Difference | Why |
|---|---|
| Stories are saved by the server, not in the browser, so every device you use sees the same ones. The header says "Saved in Lumiverse". | An extension has no browser storage it can rely on. |
| A save that fails shows a moment later. The window can also say that a change is "not confirmed" or that Lumiverse "does not answer". The save is tried again for as long as Lumiverse runs. | Saves travel to the server. The browser's storage answers at once. |
| The page behind the open workspace is slightly darker. | The window stands inside Lumiverse's own dialog. |
| Escape closes the workspace while a reply is being written and does not stop the reply. | Lumiverse would otherwise take the key for itself. |
| The Family Tree names a character card by its id. | Lumiverse has no card file names. |

### Stories, chats and people

| Difference | Why |
|---|---|
| A group's story belongs to its chat. | Lumiverse groups have no id of their own. |
| Changing the persona in one tab changes it, and with it the workspace, in all of them. | Lumiverse keeps one selected persona for the account. |
| Nothing has to follow a renamed chat or card. | Ids never change in Lumiverse. The original moves stories to the new name. |

### What the model is sent

| Difference | Why |
|---|---|
| Lumiverse's own memory, summaries, Council and vector search, and requests other extensions send by themselves, read the stored replies with their hidden blocks, Notebook secrets too. | They do not pass through anything an extension can change. The original cleans such requests in SillyTavern. |
| Old hidden blocks still count when Lumiverse decides how much history fits, so a long chat can lose its oldest messages a little earlier. | It cuts the history before an extension sees the prompt. |
| Lumiverse's prompt preview shows the trackers' instructions. | It shows a dry run as the real prompt. |
| An entry found by vector search can be found because of a hidden block. | An extension cannot change what that search looks for. |
| A lorebook entry with a "not" key that stands only in a hidden block stays asleep. | An extension can take an entry out of a scan, not put one in. |
| If a "not" key is written differently in the story (other capitals, or part of a longer word), an entry that only a hidden block wakes can stay awake. | Lumiverse does not tell an extension whether it forces case or whole words. |
| A lorebook entry left out of a scan does not count that turn for its delay or cooldown. | Lumiverse stops counting for entries that are left out. |

## 2. Left out

| Not in the port | What it was | Why |
|---|---|---|
| Dev mode and "Radiance Within Live" | Importing, comparing and switching versions of the writing instructions, and the empty preset they are poured into. Its "Writing styles" card went with it. | Agreed with the owner. The two fixed presets do not use it. |
| `[[tags]]` presets | Filling the blanks (`[[prompt1]]`, `[[banned]]` and so on) in Megumin Suite's presets. | Agreed with the owner. |
| Megumin Suite's reply cards, with "Earlier reply", "Later reply" and "Under replies too" | Showing Megumin's cards in the World State window. | Megumin Suite does not exist for Lumiverse. |
| Moving stories over | Tracked stories saved in SillyTavern are not imported. | They are kept under SillyTavern's file names and dates, which do not exist in Lumiverse. |

## 3. Changed under the hood

Things that work differently inside so that they work the same outside.

**Where it runs.** The original is one page: it reads the chat, saves, and writes the prompt in one place. Lumiverse splits an extension into
a server part and a page part. The port runs the original's trackers in three places (server, chat page, workspace), each with its own copy
of the chat, and the server's copy decides. `docs/ARCHITECTURE.md` describes it.

**Replaced files.** Four of the original's script files are not used:

| Original file | In the port |
|---|---|
| `index.js` | `src/core/core.ts` for settings, branches and trackers; `src/frontend/index.ts` and `workspace-window.ts` for the page |
| `host-character-state.js` | `src/frontend/inchat/character-bar.ts` |
| `engine-versions.js`, `live-assembly.js` | None: they belong to Dev mode |

Of some other files only the parts that do not touch SillyTavern's page are used:

| Original file | In the port |
|---|---|
| `host-buttons.js`, `host-dock.js` | `buttons.ts`, `world-window.ts` and `dock.ts` in `src/frontend/inchat/` |
| `ui/reply-veil.js` | `veil.ts`, there too. It also covers how Lumiverse draws comments and tags. |
| `native-active-lore.js` | `src/backend/lore.ts`, which reads Lumiverse's lorebooks |
| `release-runtime.js` | `src/backend/preset.ts` |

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

**Pictures.** The background and the cat are the same pictures as WebP, 0.2 MB instead of 3.6 MB, with the cat scaled down to 480 pixels
(it is shown at 198 at most).

## 4. Patches to the original's files

39 small text replacements in 17 files, made while building. Each must match exactly once, or the build stops. The full list
is in `scripts/patches.ts`.

| Patches | What for |
|---|---|
| 4 in `ui/main.js` | The sandboxed frame has no address and cannot reach the page around it or load a picture |
| 1 in `ui/main.js`, 2 in `ui/story-panels.js` | No page, button or text for Dev mode |
| 2 in `ui/main.js` | "Saved in Lumiverse" instead of "Saved in this browser" |
| 30 in all 17 files | Lumiverse instead of SillyTavern in visible texts |

## 5. Not changed

- What is tracked, how replies are read, and every instruction written for the model.
- The texts of both presets.
- The trackers run only while a Radiance Within preset is in use, known by its name. A renamed copy is your own preset.
- Swipes, edits, deleted messages, Continue and branches count as in the original. What you set by hand comes along to a branch.
- Settings carry over to new chats, and can be shared by all chats.
- Workspaces exported from the original's Settings page have the same format.
- The credits and the license, CC BY-NC 4.0. See `NOTICE.md`.
