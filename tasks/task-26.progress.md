# Task 26 progress (the original's 0.8.0, 0.8.1, 0.9.0)

Env: `export CHROME=/opt/pw-browsers/chromium` before any check or browser script. Do not commit dist/.

## Plan
1. Port host-buttons.js / host.css rules for phones (place.ts, world-window.ts, world-frame.ts, buttons.ts, workspace-window.ts, patches.ts, inchat.css). DONE (typecheck and build pass)
2. Tests: engine (monthly family question, visible scene, world.savedAt, ROLEPLAY FIRST), inchat browser checks at phone sizes, patches test.
3. Look at the pages and the window at 320/360/390/412 upright and on its side, and a tablet (screenshots).
4. Contracts: list, pin in a commit of their own.
5. Account for tasks/upstream-0.9.0.md parts 1-7; report; check-scope --label task-26 --base 12fdf24; full check.

## Findings so far
- family.read().asks: upstream's frame gets readFamily through JSON (host-state.js), so the function never reaches the page there either. Upstream bug: "What the AI receives" of Family Tree leaves out `near`/`growth`. Same here, do as original.
- missingRules (ROLEPLAY FIRST) is used by native-language.js, which the core imports: comes along.
- Workspace window: a <dialog> opened with showModal, as upstream's; the browser's back gesture closes it. Lumiverse has no popstate/CloseWatcher of its own.
- `mes` is Lumiverse's stored content (compat/messages.ts), the whole reply.
