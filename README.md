# Radiance Within for Lumiverse

A port of the SillyTavern extension [Radiance Within](https://github.com/stalinjozef346-cmyk/RadianceWithin) 0.6.24 to
Lumiverse's extension system (Spindle). It keeps track of a roleplay story in the background: World State, Body State,
Building Layout, Bonds, Quests, Inventory, Abilities, Fame & Infamy, Rivals, The Notebook, Planted Seeds, Family Tree,
NPC Relationships, Blocks, Dialogue Colors and Writing Check.

This is a modified port. Neither the Radiance Within nor the Megumin Suite authors made or endorsed it. See `NOTICE.md`.

Like the original, it is laid out for desktop screens.

## Requirements

- Lumiverse 1.3.0 or newer, as released on 19 December 2026. Builds of the `staging` branch from before 15 December also
  call themselves 1.3.0, but the workspace cannot open there: "Unable to open the workspace. Check the host version…".
  The same happens when Lumiverse was updated with `git pull` but its page was not rebuilt. Update, then start once with
  `./start.sh --build`, and reload the browser. The extension can stay installed.
- The instance's owner or an admin account, to install it.
- `git` on the server.

## Install

Paths below use Lumiverse's data folder: `DATA_DIR`, or `data` inside the Lumiverse folder if that is not set.

1. On the server, as the user Lumiverse runs as, clone the repository:

   ```
   git clone https://github.com/Innsaute-projects/radiance-within-lumiverse.git <DATA_DIR>/extensions/radiance_within
   ```
2. In Lumiverse open **Extensions**, press **Add Extension**, then **Import Local**.
3. Enable **Radiance Within**.
4. Open its permissions and press **Enable All**. Most of them are not granted on their own.
5. If you have **Megumin Suite**, disable that extension while you use this one, as the original asks. Its own off switch is not
   enough: it still draws its cards from the hidden blocks, Notebook secrets
   among them, and they show with any other preset. While it is enabled, a reply with no page open waits about
   four seconds longer.

The built files are in `dist/`, so nothing has to be built.

**Without git on the server:** copy the repository (with `spindle.json` and `dist/`, without `node_modules/`) to the same
folder and use Import Local. Lumiverse then runs `bun install` for it, which needs network access, and the **Update**
button will not work.

**Install from Source** (pasting the repository address) also works.

### Update

**Update** in the Extensions panel resets the folder to the remote branch, so changes you made inside it are lost.

## Permissions

| Permission | Why |
|---|---|
| `chats` | Know which chat is open and notice when chats change or are deleted |
| `chat_mutation` | Read the messages. Lumiverse has no smaller permission for that; the extension never changes one |
| `generation` | Be told when a reply starts, ends or is stopped, and look at a lorebook scan before it happens |
| `interceptor` | Add the trackers' instructions to the prompt, and take old hidden blocks out of its history |
| `presets` | Add, check, restore and select the Radiance Within preset |
| `characters` | Character names, to keep each story separate and to find a card for the Family Tree |
| `personas` | Your persona's name and id, for the same |
| `world_books` | Read lorebook entries, for Abilities, story currencies, the canon events of Planted Seeds, what an organization is (Fame & Infamy) and the lorebook scan |
| `ui_panels` | The World State window. Without it that window opens as a pop-up |
| `regex_scripts` | Add one regex script that keeps hidden blocks out of Lumiverse's long-term memory |

## First run

1. Add the preset: open Radiance Within from the drawer, go to the workspace's **Preset** page and press **Use this
   preset** at one of them. It is added to Lumiverse and selected.
   - **Radiance Within Holo Alpha 1**: the full writing style, and the default.
   - **Radiant Rays V3.4**: lighter, aimed at weaker models such as GLM.
   - **Radiance Within Holo Alpha 1 Experimental**: Holo Alpha 1 with a shorter writing style.
2. A preset bound to a chat, character, persona or connection takes priority over the selected one.
3. Open a chat and write. The trackers run only while a Radiance Within preset is in use, and they know it by its name,
   as the original does: a copy you rename is your own preset, and nothing is tracked with it.

The preset holds prompts only. Your model, connection and samplers are your own.

## When a chat has become long

**Continue in a new chat**, under ••• in the workspace: the story goes on in a fresh chat of the same character, with its last
replies and everything tracked. The old chat stays as it was. Not in groups.

## How it treats your chats

Like the original, it never changes a saved message. A reply keeps its hidden tracker blocks, and is stored as the model
wrote it. They are taken out only where they are used: they are hidden on the page, left out of the history that later
prompts carry (Impersonate too), and do not wake lorebook entries.

**Multiplayer guests** do not run this extension's page. The full text of each reply reaches them, secrets included:
Lumiverse does not draw most of it, but it does show a block the model wrote without its hidden comment.

**Lumiverse's long-term memory.** With "Vectorize chat messages" on, Lumiverse copies replies into a memory of its own.
Radiance Within adds a regex script, "Radiance Within: hidden blocks stay out of memory", that takes the hidden blocks
out of that copy. If you do not want it, switch it off in the Regex Scripts panel; it is not added again, also not when
you delete it. For chats that were in the memory before, open **Extras** at the message box and choose **Recompile
Memories**, once in each chat. This uses your embedding model again. The script stays when you remove the extension;
delete it in the same panel.

## Differences from the SillyTavern version

It is meant to behave exactly like the original. `CHANGES.md` lists every difference, with the reason. The ones most worth
knowing:

- "Open in the Background" shows nothing until you set Chat Width to "Compact" or "Comfortable" in Lumiverse's settings, under
  Chat. It only takes room that is free beside the chat, as in the original.
- Lumiverse's own summaries and Council read replies with their hidden blocks, Notebook secrets too.
- Dev mode, Megumin Suite's `[[tags]]` presets and stories saved in SillyTavern are not included. With a `[[tags]]` preset, the port says so and which button to press.

## Privacy

Tracked data is stored on your Lumiverse server. The extension sends it nowhere else. What the trackers add to a prompt
goes to your model provider, like the rest of the prompt.

Removing the extension can delete what it has stored.

## Development

Needs Node 22 or newer, `jq` and Chrome. `scripts/setup.sh` fetches the rest (Bun 1.5.0, Playwright, the source of one
Lumiverse version from its `staging` branch, named in `lab/lumiverse.json`) into `~/.cache/radiance-within-lumiverse`, once for all worktrees. `lab/config.ts` has every path, and the
environment variables that change them.

```
scripts/setup.sh                      # a checkout or a fresh worktree
scripts/check.sh [path...]            # every test, or only these; ends with PASS or FAIL
scripts/check.sh --e2e                # and the whole extension in a real Lumiverse (lab/README.md)
scripts/check.sh --browsers           # the browser tests in Firefox and WebKit too
scripts/check-scope.sh --label <name> # where behaviour differs from the git tag `baseline`
scripts/check-seams.sh                # tests/seams, where tasks of a plan meet
scripts/newest-lumiverse.sh           # tests against the newest Lumiverse from now on
scripts/try.sh                        # a chat to see every notice and bar in, by commands (lab/try/README.md)
scripts/wait-ready.sh <url | port>    # until a server answers
scripts/bun.sh run build              # writes dist/, which is committed
```

`tests/contracts/snapshot` pins the prompts, messages, saved files, notices and presets. An intended change needs its exact
line in `tasks/approved-changes/*.tsv`; `scripts/bun.sh tests/contracts/contracts.ts --update` then pins the new state.

`upstream/` is a verbatim copy of the original and is never edited; see `UPSTREAM.md`. `docs/ARCHITECTURE.md` describes
how the port is put together.

## License

[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/): credit is required and commercial use is not allowed.
See `LICENSE` and `NOTICE.md`. The bundled fonts are under the SIL Open Font License (`upstream/ui/fonts/OFL.txt`).
