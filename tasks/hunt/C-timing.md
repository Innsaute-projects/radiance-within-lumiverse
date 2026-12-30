# Hunter C: timing and order in a real Lumiverse

Port 0.11.0 at `0d659f0`, Lumiverse `d59e1369`, 30 December 2026. Everything ran in the lab `hunt-c` with made-up stories. The user's chat was not used: long chats were made up and imported.

How it was judged: `expected()` in `lab/hunt/c-kit.ts` works out the instruction with the original's trackers from nothing but the stored messages and the saves on the disk, without the backend's sessions, events or queues. It has to be the same, character for character, as what the fake model received. The history is compared with what the original's filter makes of the stored replies. The oracle shares `toStMessage` and `core.ts` with the port, so a fault in those two would not show here.

## Findings

### C-H1 · Right after another persona is chosen, the old text of that persona's own blocks goes to the model with the history
- **How bad:** small. Only with custom blocks that the workspace of the persona chosen before does not have, and only for the first message, when it is sent within about 0.3 s. The model reads old values of the block beside the current ones. Nobody sees it on the page.
- **Where:** `src/backend/backend.ts`, `intercept`: `chat.forHistory()` is asked for the tags before `chat.prompt()` has read who the generation is for. `scanLore` asks the same way, so by reading (not run) such old text can wake a lorebook entry too.
- **Repro:** `tasks/hunt/repro/C-H1.ts` (make-believe host, exit 1). In a lab: `lab/hunt/c/persona.ts`.
- **Seen / expected:** in the lab, 5 of 5 prompts sent 0 to 200 ms after the choice still had `<Weather_Diary>` in the history, 0 of 3 sent 300 to 600 ms after it. The instruction itself was always the right persona's. The original takes the tags from the open workspace at that moment (`index.js`, `attachHistoryFilter`), so none is ever left.
- **Cause:** the backend hears of the choice from the page, and `refreshSoon` waits 300 ms before it reads again. The generation names its persona, but `forHistory` does not get that.
- **Fix idea:** read the chat with the generation's own choice first (what `prompt()` does with `refresh(choice)`), and take the tags after that, for every kind of request.

### C-H2 · "Edit and send" in place on an older message can give the model an instruction from the story's end
- **How bad:** small, rare. It needs Lumiverse's setting "branch on edit and send" switched off (it is on by default) and an edited message that is followed by another message of the player, as after a reply that failed. Then the model reads the story only up to the edited message, and beside it a state that comes from replies it does not see.
- **Where:** `src/backend/chat-session.ts`, `prompt()`: without a target message, `length` is the whole chat.
- **Repro:** `tasks/hunt/repro/C-H2.ts` (lab, exit 1). `lab/hunt/c/editsend.ts` shows all four cases.
- **Seen / expected:** 4 of 4: the history ends with the edited message, the instruction says the story is at the place of the last reply. Expected: the state up to the edited message, as in the three other cases (a reply follows it; or in a branch), which are right. SillyTavern has no such button, so there is nothing to compare with directly; the rule "the story is told up to the reply being written" is the port's own (`docs/ARCHITECTURE.md`).
- **Cause:** Lumiverse announces this generation as `normal` without a `targetMessageId` and cuts the history itself.
- **Fix idea:** end the chat at the last history message of the request (`sourceMessageId`), which the interceptor is given.

## The original's own
- A reply cut off inside a hidden block (token limit, lost connection) has no closing tag, so its half block stays in the history of later prompts: `history-filter.js`, `stripHiddenHistory`, asks for a closing tag first. The port does the same. To see it: a reply that ends in `<!-- <World_Update> Loc: The`, then any message. By reading, and seen in the port.

## Lumiverse's own
- **C-L1 · Stopping or replacing a reply at the wrong moment ends the whole server.** The moment is the few milliseconds between the finished prompt and the request to the model. `src/services/generate.service.ts`, `raceWithSignal`: with a signal that is already aborted it returns a rejection of its own and leaves the promise it was given (`iter.next()`) without anybody to catch it; there is no handler for unhandled rejections, so the process exits with "AbortError: The operation was aborted". The place is worked out from the code and the timing, the crash itself is certain. `tasks/hunt/repro/C-L1.ts` aims at that moment: the server was gone in 3 of 5 runs, after 1, 5 and 20 stops, once of these with the extension switched off; the 2 other runs survived 1500 stops each. Three more fuzz runs, not counted below, ended the same way without aiming. Every reply being written for any user is lost; what is saved stays.
- **C-L2 · Two restarts of an extension at the same instant leave two of it running,** until Lumiverse is started again. `src/spindle/lifecycle.ts`, `stopExtension`: the second stop, which waits for the old one, then takes the first restart's new process off the list without ending it (the cause is a reading, the effect is run). Ours then puts its whole instruction into every prompt twice. `tasks/hunt/repro/C-L2.ts`: at the first pair 0 ms apart; never in 8 pairs each at 5, 30 and 100 ms, nor in 8 single restarts.
- **A prompt that is being written while the extension stops goes out without the instruction and with the hidden blocks in its history,** the Notebook's too. 2 of 14 restarts during a reply (those within 25 ms of the send). Lumiverse takes the interceptor away and goes on. It can make a failing interceptor stop the reply instead (`required` in `registerInterceptor`); whether that also covers a restart was not tried.

## Checked and found right

| What | How often | Wrong |
|---|---|---|
| **Fuzz** (`lab/hunt/c/fuzz.ts`): 3 to 5 chats at once, one to five of send, regenerate, swipe, continue, background swipe, stop, edit, hide, delete, swipe back and forth, delete a swipe, save on the page, a message without a reply, extension restart, at random moments, with replies that fail, break or are cut; then one reply in peace | 1998 prompts in 14 runs, up to 300 messages long | 0 |
| The next message sent the moment `GENERATION_ENDED`, or already `MESSAGE_EDITED`, is out (`quick.ts`) | 25 + 25 | 0 |
| A reply cut by the token limit or broken at nine places, five of them inside the block, for send, swipe and continue | 54 | 0 |
| Stop at 12 moments from 0 to 440 ms, for send, swipe, continue, regenerate | 48 | 0 |
| A save on the page in the same moment as the send, small and 0.9 MB (`pages.ts`) | 32 | 0 |
| A save 0 to 30 ms after the send: always the new value whole, never a mixture; the next prompt has it | 16 | 0 |
| Two pages saving at once: one is refused and told, both show the same, the next prompt is right | 16 | 0 |
| A page that was offline, with and without a change elsewhere meanwhile | 6 | 0 |
| "The same settings in every chat" switched during two replies | 16 | 0 |
| Preset selected, bound, unbound, renamed; persona and lorebook entry changed; right before the send and at the same moment (`choices.ts`) | 5 each way | 0 |
| Extension restarted during a reply, switched off while replies come and are edited, restarted right after a save (`restart.ts`) | 14, 5, 40 | 0 |
| Lumiverse killed or stopped 0 to 490 ms into a reply; 7 times it left an empty reply behind, which changes nothing (`crash.ts`) | 16 | 0 |
| Branch during a reply (`branches.ts`) | 8 | 0 |
| Two users replying and saving at the same moments (`users.ts`): nothing of the other's in 50 prompts or 319 page messages | 50 | 0 |

Fuzz runs that are not in the table: two in which overlapping restarts doubled the instruction (28 of 232 prompts, every one shown was the doubling; that is C-L2; both seeds were clean once restarts took turns), one with a gap of the oracle (a chat never saved, see below; the seed was clean once every chat was played first), and three that Lumiverse's crash ended (C-L1). Restarts were part of 6 of the 14 runs; the first three runs saved a value that no tracker reads.

Limits that were measured and are no findings:
- A save is called "saved" when the backend has it in memory (`docs/ARCHITECTURE.md`). A hard kill of Lumiverse 2.5 to 6.5 ms after the save lost it in 3 of 16 tries; none later than that, and none by a restart of the extension.
- A branch takes over its parent's records within about 20 ms. A parent changed or deleted sooner gives it the later records or none (8 of 8 at 0 ms, 0 of 45 from 20 ms on). No person is that fast.
- A chat that was never saved goes by the settings it was opened with, also when another chat has changed them since. `CHANGES.md` says so.
- The port hides a player's message from the trackers when no reply followed it, also when it was sent long before the reply is asked for. SillyTavern would have shown it to them by then. It changed none of 10 instructions.

### Changes that come with no event to the extension
Lumiverse tells its page, but not the backend, about: the selected persona, preset and connection (of the settings only `activeChatId` is passed on) and all preset bindings (`PRESET_PROFILE_CHANGED`). An imported chat has none either. Prompts read all of them anew, apart from the tags in C-H1; `choices.ts` found no old value.

### The make-believe host against the real one
`lab/hunt/c/events.ts` plays 24 cases in the lab and 22 of them in `fake-spindle.ts`. Kinds, order and payloads of the message and generation events agree, but for these:
1. **`CHAT_CHANGED` is missing.** The real host sends one to three with every generation, one with moving between swipes, and one can come with deleting a message. So a second reading of the chat runs in the middle of most real replies, and in no test. The fuzz had it all the time: no harm.
2. **A send that fails with nothing:** the real host deletes the empty reply (`MESSAGE_DELETED`) and ends without a `messageId`; the make-believe one edits it to an empty text and names it. The port copes (in the fuzz and `quick.ts`).
3. **Edit and send** does not exist there. It announces `normal` without `targetMessageId`, and the reply comes as a finished `MESSAGE_SENT`. That is C-H2.
4. A replaced reply that already had text is kept in the real host. The make-believe one can only replace it before its text is there, and then deletes it.

Two things in `lab/page.ts` (not changed, it is not ours to edit): its page has no `ctx.host`, so it throws when the extension starts again and never asks anew, and `open()` no longer reaches the client, which now listens to `ctx.state`. `lab/hunt/c/page.ts` has both.

## Not looked at
- Prompts written in the middle of a storm were not compared one by one, only the first one in peace after it. Single races are covered by `quick.ts`, `pages.ts` and `choices.ts`.
- "Continue in a new chat" while something is under way: only read, with its tests in `tests/engine/next-chat.test.ts`; not played in the lab.
- Groups; a real update of the extension from its repository (a restart was used for it); a changed connection, and presets bound to a persona, a card or a connection; a slow line; a stop while the Council or an embedding runs; multiplayer.
- One-turn requests (`requestStoryUpdate`, `queuePublicContext`) across races.
- The lorebook scan's result was not compared in the fuzz.
- The user's own chat.

One disturbance: from 18:37 to 18:39 another hunter's script ran in this lab, because I had overwritten its settings file in the shared scratch folder. Everything from that time was thrown away and the lab was reset before the runs above.
