# Radiance Within for Lumiverse

A port of the SillyTavern extension [Radiance Within](https://github.com/stalinjozef346-cmyk/RadianceWithin) 0.4.2 to
Lumiverse's extension system (Spindle). It keeps track of a roleplay story in the background: World State, Body State,
Building Layout, Bonds, Quests, Inventory, Abilities, Fame & Infamy, Rivals, The Notebook, Planted Seeds, Family Tree,
NPC Relationships, Blocks, Dialogue Colors and Writing Check.

This is a modified port. Neither the Radiance Within nor the Megumin Suite authors made or endorsed it. See `NOTICE.md`.

Like the original, it is laid out for desktop screens.

## Requirements

- Lumiverse 1.3.0 or newer.
- The instance's owner or an admin account, to install it.
- `git` on the server, and access to this private repository.

## Install

Paths below use Lumiverse's data folder: `DATA_DIR`, or `data` inside the Lumiverse folder if that is not set.

1. On the server, as the user Lumiverse runs as, clone the repository:

   ```
   git clone https://github.com/Innsaute-glitch/radiance-within-lumiverse.git <DATA_DIR>/extensions/radiance_within
   ```

   Git needs your GitHub sign-in here (for example after `gh auth login` and `gh auth setup-git`).
2. In Lumiverse open **Extensions**, press **Add Extension**, then **Import Local**.
3. Enable **Radiance Within**.
4. Open its permissions and press **Enable All**. Most of them are not granted on their own.

The built files are in `dist/`, so nothing has to be built.

**Without git on the server:** copy the repository (with `spindle.json` and `dist/`, without `node_modules/`) to the same
folder and use Import Local. Lumiverse then runs `bun install` for it, which needs network access, and the **Update**
button will not work.

**Install from Source** (pasting the repository address) also works, but only if `git` on the server can clone this
private repository without asking for anything.

### Update

**Update** in the Extensions panel resets the folder to the remote branch, so changes you made inside it are lost. The
server's `git` needs to still have access.

## Permissions

| Permission | Why |
|---|---|
| `chats` | Know which chat is open and notice when chats change or are deleted |
| `chat_mutation` | Read the messages, and move the hidden tracker blocks out of reply text |
| `generation` | Be told when a reply starts, ends or is stopped |
| `interceptor` | Add the trackers' instructions to the prompt |
| `presets` | Add, check, restore and select the Radiance Within preset |
| `characters` | Character names, to keep each story separate |
| `personas` | Your persona's name and id, for the same |
| `world_books` | Read the active lorebook entries for Abilities and story currencies |
| `ui_panels` | The floating and docked windows |

## First run

1. Add the preset: open Radiance Within from the drawer and use the workspace's **Preset** page. There are two:
   **Radiance Within Holo Alpha 1** (full writing style) and **… Experimental** (shorter writing style).
2. Make sure it is the selected preset. If it is not, pick it in Lumiverse's preset list. A preset bound to a chat,
   character or persona takes priority over the selected one.
3. Open a chat and write. The trackers run only while a Radiance Within preset is in use.

The preset holds prompts only. Your model, connection and samplers are your own.

## Differences from the SillyTavern version

- The presets are Lumiverse (Loom) presets, converted the way Lumiverse imports a SillyTavern preset.
- Tracked stories are kept by the Lumiverse server, not in one browser.
- When a reply is finished, its hidden tracker blocks are moved out of the message text into this extension's data on
  that message. This keeps them out of lorebook matching and long-term memory. The `vault` setting switches this off.
  If you remove the extension, those blocks do not return to the message text.
- The trackers' instructions are added by a prompt interceptor, as one system message after the chat history.

## Not ported

- Dev mode's imported engine versions and the Radiance Within Live frame.
- Filling the `[[tags]]` of Megumin Suite presets.
- Moving saved stories over from SillyTavern.
- Following renames: Lumiverse chat ids do not change, so there is nothing to follow.

## Privacy

Tracked data is stored on your Lumiverse server. The extension sends it nowhere else. What the trackers add to a prompt
goes to your model provider, like the rest of the prompt.

Removing the extension can delete what it has stored.

## Development

Needs [Bun](https://bun.sh).

```
bun install
bun run typecheck
bun run build          # writes dist/, which is committed
bun run test
bun run test:upstream  # upstream's own tests, needs Node 22 or newer
```

`upstream/` is a verbatim copy of the original and is never edited; see `UPSTREAM.md`. `docs/ARCHITECTURE.md` describes
how the port is put together.

## License

[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/): credit is required and commercial use is not allowed.
See `LICENSE` and `NOTICE.md`. The bundled fonts are under the SIL Open Font License (`upstream/ui/fonts/OFL.txt`).
