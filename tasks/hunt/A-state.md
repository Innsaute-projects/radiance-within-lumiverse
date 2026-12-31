# Hunt A: how the tracked state follows every change

The port says and saves what the original does, in every story played, except for three small differences below. All three were seen with the
original's own `index.js` beside the port; SillyTavern's side of them was read in its source (`script.js`, `group-chats.js`, `chats.js`, release 1.20.2).

## Findings

### A-H1 · In a group, the instruction already counts the message the player has just sent
**How bad:** low to medium. Every first reply after a message of yours in a group. "2 messages ago" becomes "3 messages ago", "in the last message" becomes "1 message ago"
(abilities, seeds). Whatever else looks at the last messages sees one more too (read, not run): who is named nearby, and the writing reminder, which is left out after an out-of-character message.
**Where:** `src/backend/chat-session.ts`, `write()`, the condition `compat.host.groupId === null`.
**Repro:** `tasks/hunt/repro/A-H1.ts`
**Seen / expected:** group: `S1 … (1 message ago)`; original, and the port with one character: `(in the last message)`.
**Cause:** the comment there, and `docs/ARCHITECTURE.md`, say that SillyTavern has added the message by then in a group. It has not: `generateGroupWrapper` adds it only when no member is
going to answer. Otherwise the first member's own `Generate()` adds it, after `GENERATION_STARTED`. `group-chats.js` was looked at in 1.12.0, 1.13.0, 1.16.0, 1.18.0, 1.19.0 and 1.20.2.
**Fix idea:** drop the group condition. `justSent` is cleared after the first member's reply, so the second one sees the message, as there. Tried and taken back: 300 stories, the same on both sides.
The test "in a group the message just sent is seen" (`upstream-audit.test.ts`) holds the wrong belief and changes with it, as does the sentence in `docs/ARCHITECTURE.md`.

### A-H2 · A requested update waits, or is dropped, at other moments than in the original
**How bad:** low. Only for "Request update on next reply", which exists while Body State is on and the story may not change it.
- Another chat opened and this one opened again: the original forgets the request, the port still sends it with the next reply.
- The shown version of the last reply deleted: the same.
- A message hidden: the original keeps the request, the port drops it without a word.

**Where:** `ChatSession.onEdited` (tells `MESSAGE_EDITED` for hiding; SillyTavern's `hideChatMessageRange` tells nothing), `onSwiped` (`deleted` tells only `MESSAGE_SWIPE_DELETED`;
SillyTavern's `deleteSwipe` then swipes, which tells `MESSAGE_SWIPED` as well). Nothing in the backend tells `CHAT_CHANGED` when a page leaves a chat.
**Repro:** `tasks/hunt/repro/A-H2.ts`
**Fix idea:** compare only the text in `onEdited`; tell `MESSAGE_SWIPED` too when the version on show was deleted. The first case could stay, with a row in `CHANGES.md`: waiting is what the player asked for.

### A-H3 · A message sent without a reply counts as not there yet when the reply is asked for later
**How bad:** low. Lumiverse can queue a message (`handleQueueMessage` in its `InputArea.tsx`) and be asked for a reply afterwards with an empty send. The last queued message is then left out of the counts, by one.
**Where:** `ChatSession.justSent`: every message of the player counts as "just sent" until a generation ends, however long ago it was.
**Repro:** `tasks/hunt/repro/A-H3.ts`
**Seen / expected:** `(in the last message)`; the original with the message in the chat already: `(1 message ago)`.
**Fix idea:** Lumiverse does not say whether a generation came with a message. Perhaps not worth more than a row in `CHANGES.md`.

## The original's own
- **A first filling is not asked for again after its reply is gone.** Let a reply teach the first ability, save a change on a page that takes it in, delete the reply: the list is empty, and no reply is asked for
  "every ability Ari already has" any more. `ui/last-reply.js` takes the items back, not `abilities.filled`; Fame looks the same (`reputation.filled`). Seen with `lab/hunt/there-and-back.ts` in the port, over the original's code.
- **A new version with the very same words keeps the older version's name** until the page is loaded again: SillyTavern tells of the swipe while the old text still stands, and the readers keep what they read by text and number. The port names it rightly. No effect seen on a prompt.

## Lumiverse's own
None found.

## Checked and found right
**What the tool sees.** `lab/hunt/faults.ts` lays 34 faults over the source while it loads (no file is changed). The old `twin.ts` missed 34 of 37 in 40 stories each. The new one catches 29 of 34 in up to 300 stories each.
Two of the 37 were dropped because they change nothing that can be seen here, one because there the port is right and the original is not, and one was a badly written fault that I had to mend.
Of the five missed: "branch without other swipes" is caught by `by-hand.ts`. The other four are **not proven**:
- "stop not told": no story shows a difference; `by-hand.ts` does not either.
- "fresh text lost by any save": needs a second page, which the tool does not have.
- "fresh text kept after a save" and "sharing leaves old fresh texts": from reading, the text is worked out again anyway. 1,500 further stories for the second showed nothing.

**What it compares now**, after most actions: the instruction, every saved text (memory, page, disk), the settings a chat runs on, and what each tracker reads, of the original, the backend and the page. Changes on the pages
are made by the original's own page code (75 kinds) over each side's own bridge.

| Ran, with late versions of the tool (only its own false alarms were mended since) | Stories | Requests | Readings | New differences |
|---|---|---|---|---|
| all actions, short stories | 2,200 | 15,262 | 1,333,990 | 1, the tool's |
| the same, streamed | 400 | 2,848 | 243,661 | 1, a public fact (below) |
| 250 actions each | 14 | 1,503 | 183,515 | 2, the tool's |
| after the user's chat, streamed | 300 | 2,155 | 189,885 | none |

Covered: several chats, personas and renamed players with odd names, branches of branches at any message, groups of two, all three presets, an older one and a foreign one, a lorebook with a canon arc, status blocks, one set of settings on and off,
rivals answered both ways, requested updates, damaged saves and Start over, replies above and below 100,000 characters, long pauses, and saves, edits, hiding and another persona while a reply is written.
- `there-and-back.ts`: 13 ways to leave a state and return to it, 69 stories in the last run: the next instruction is the same, apart from the first filling above and the numbers of truths and seeds, which are never used twice.
  In earlier runs three stories differed after systems were taken in (the inventory's first filling, and one line of the World State's wording). I did not follow those up.
- `by-hand.ts`: 43 checks of values worked out by hand, all right.

**Differences I let pass** (the tool allows for them; each is a comment in `twin.ts`):
- After a Continue SillyTavern shows a reply's new date, Lumiverse keeps the old one. It reaches only the date noted in a family's history.
- With one set of settings, a removed block's tag can stand among the retired ones here and not there, until the original's page is loaded again. It only hides more.
- A branch still in the backend's memory takes its parent's records for another persona when that one is chosen, not when the branch is opened.
- Queueing a public World State fact fails at the first click and works at the second, as the backend has not counted the texts yet; and an edit while a reply is written drops such a fact in the original only.
  Neither can come up: since the port exists, no World State update can be requested, so there is no such fact.

## Not looked at
- No real Lumiverse was used. The findings rest on the make-believe one, read against the source of `d59e1369`.
- Two pages or devices at once; the history, the lorebook scan and the place of the instruction; "Continue in a new chat".
- Regenerate in a group (SillyTavern deletes and writes anew), several members answering one message in a row as one action, books that are on everywhere, a swipe of a reply that is not the last.
- Quest, rival, family and relationship editors that need a form; dialogue colors on the page.

One slip: I ran two test files with `bun test` directly, outside `check.sh` and its lock, and stopped it when I noticed. Nothing above rests on it.
