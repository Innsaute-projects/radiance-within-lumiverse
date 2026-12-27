# The port at the original's 0.6.18 (`e51c217`)

Port version 0.8.0 (D-48), made in a cloud session.

**New for players:** see `CHANGELOG.md`. Body State notices under the reply, and the condition Poisoned.

**What needed work:** the notices in `src/frontend/inchat/character-bar.ts`, with the mark `is-last` in place of SillyTavern's `.last_mes`; their six pictures, which the build copies into `dist/assets` and Lumiverse serves; three patches to `host-character-state.css`. The account of every part is in `tasks/upstream-0.6.18.md`.

**Scope** (`tasks/scope/upstream-0.6.18.txt`): 22 areas, all of Body State: its page, its notices in the chat and what stands below them, the switch in the saved text, and two lines in each prompt.

**Checks:** the full run on `1a7f780` (three browsers, real Lumiverse) passed but for two tests, both wrong themselves and mended in `4c4db7f`:
- `sessions.test.ts`, "the view of the workspace says when a requested report can be shown", wanted one update and got two. The original's `receiptFor` hashes two messages one by one; when the second hash comes 8 ms late, its own code tells twice. Shown by delaying the hash; one redraw too many, nothing else.
- "the fixed presets can be downloaded" in WebKit wanted `_` for each space in a download's name. The WebKit build of this machine keeps the spaces, on a bare page too.

**Review** (`tasks/task-19.verify.txt`): 4 concerns, all mended.

**Not tested:** a real model's replies to the new instructions; a real phone; real Safari.

**Procedure:** Firefox and WebKit came from Microsoft's Playwright image (`mcr.microsoft.com/playwright:v1.66.1-noble`), as the cloud session does not reach Playwright's own download address.
