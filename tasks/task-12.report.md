# Task 12: beside Megumin Suite (D-25): both built, check.sh PASS, seven lab checks done, no defect of the port found
- Warning: fixed. Cause: `megumin: false` was passed. New `inchat/megumin.ts` `meguminPresent()` (upstream's), used by `world-panel.ts`; word patched in `scripts/patches.ts`.
- Hidden cards: fixed. Cause: not ported. `megumin.ts` `attachMegumin` adds upstream host.css's six rules, re-rooted at `.meg-blocks-inject`, while `context.presetActive`; wired in `index.ts`.
- Tests: three checks "Megumin" in `inchat/browser.ts` (chrome, firefox, webkit pass), one each in `inchat.test.ts`, `patches.test.ts`. No old test changed. Scope: UNCHANGED.
Assumed: "in use" is the backend's presetActive, kept while another chat loads. Megumin says nothing when switched, so the page is looked at once a second.
Lab (Megumin 11.5 from a copy, namespace with loopback only; its styles import a Google font, blocked there). Seen:
1. Default preset: card with tabs World State, NPC Inner Chatter, Notebook, nothing readable before a click; the same with its switch off.
2. Second reply, our preset: same prompt layout with and without Megumin, our instruction in place, no old blocks, no warning toast.
3. Every page closed: 5.1 s against 1.1 s without Megumin, instruction still there.  4. Streaming: "processing" never on the page.
5. Continue: two World_Update comments, the same with Megumin disabled.
6. Warning follows its switch in a chat without its cards (with cards it stays, see below); gone with the extension disabled. Card hidden in window, dock and phone layouts, back with another preset; choices visible and clickable; its button stays.
7. Chat begun on "Megumin Suite V11 Universal", then ours: Mira, Tomas and the place are taken over.
Upstream bugs: with Megumin switched off the warning stays while one of its cards is in the chat (host-buttons.js:147 counts cards; its off switch keeps drawing them).
Open (not from this task, seen with it switched off too): WebKit raises "ResizeObserver loop completed with undelivered notifications" when the dock is turned on in a running page.
Texts. CHANGES.md, section 1 "In the chat", two rows:
| With Megumin Suite installed too, its cards under replies are hidden while a Radiance Within preset is in use; of a card with choices only the choices show. With another preset they show as usual. | The original hides them always. With Megumin's own preset that would leave them nowhere to be read. |
| Megumin Suite's floating button stays. | The original hides it. It is the way to Megumin Suite's own off switch. |
CHANGES.md, section 5: "- Beside Megumin Suite the World State window warns that it is switched on too, as in the original."
CHANGES.md, section 4: "51 small text replacements in 19 files" and "32 in all but `host-state.js`".
README.md, step 5 replaced: "5. If you have **Megumin Suite**, disable that extension while you use this one, as the original asks. Its own off switch is not enough: it still draws its cards, which show with any other preset. While it is installed and enabled, a reply with no page open waits about four seconds longer."
docs/ARCHITECTURE.md, file table, the `src/frontend/inchat/*` row ends "..., drawer tab, and the warning and card rules beside Megumin Suite (`megumin.ts`: it only looks at Megumin's button and cards; nothing of it is called)".
Keepalive: one `park.sh until` wait on the helper's answer, ended DONE; the handback hook spoke alongside and was ignored. A first namespace command with `rm -rf` was refused by the harness; it was not needed and nothing was removed.
