# Where this stands (paused 2026-12-25)

**The rule, from the owner:** do not change the behaviour in any way. Keep it exactly the same as the original; only port it.
It overrides docs/ARCHITECTURE.md wherever the two differ.

`main` at 8951ed2 is complete and passed its unit, in-chat and end-to-end tests in a real Lumiverse, but it still has the
vault and the problems below. Don't install it for real use yet.

## To do

1. **Remove the vault** (`src/core/vault.ts`, `settings.vault`, its switch, tests and docs). It rewrites saved replies, which the original
   never does. No migration: no build was installed outside the lab. Three review findings go with it, the serious one included (it removed panels
   the player should see).
2. **Lorebook scan without touching replies:** `spindle.registerWorldInfoInterceptor` votes off, for one turn, only entries that would wake because of
   hidden-block text and would not wake from the visible text. Unsure: leave the entry alone. "Tomas" in the lab is the test case.
3. **History:** strip inline blocks for every generation type (Impersonate and quiet too), and port upstream's `attachSecretFilter`.
4. **Failed saves** (`files.ts`): keep retrying and show the failure instead of dropping the save after five tries.
5. **Long chats on slow lines** (`client.ts`, `hello()`): acknowledge a hello, ignore repeats, send big snapshots in parts.
6. **Saves above 4 MiB** (`view-core.ts`): refuse visibly, never loop.
7. **In-chat UI:** hidden blocks must stay hidden in finished replies too, now that they stay inline; a one-turn `<World_Update>` starting with `[` stays
   visible; port the `attachDialogue` painting; audit against `host-buttons.js`, `host-character-state.js`, `host-dock.js`.
8. **Workspace:** Escape in the frame must not close the window; port the "open in another tab" lock; the dock-room message; the token popover's
   sizes; audit against `index.js` and `host-state.js`.
9. Audit the engine and preset code for any other difference the host does not force. List what is left, with the reason.
10. Run everything again, with the reviewer's repro scripts, then update README.md and ARCHITECTURE.md.

Left out by agreement so far: Dev mode, and filling Megumin Suite `[[tags]]` presets.
