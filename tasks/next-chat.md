# "Continue in a new chat" (0.6.4): design

Original: `upstream/next-chat.js`, wired in `upstream/index.js` (`nextChat`, `continueChat`), asked for by `ui/main.js`
(`openNextChat`, `startNextChat`) through `bridge.nextChat` and `bridge.continueChat`. LV is Lumiverse 1.3.0's source.

**Where.** Extensions have no call to create a chat. The page can: Lumiverse's own REST routes, same origin and signed in, as the
original uses SillyTavern's. `GET /api/v1/chats/:id/export` gives `{ chat, messages }`; `POST /api/v1/chats/import` with
`{ character_id, chat: { name, metadata }, messages }` makes a chat without a greeting and keeps swipes, dates and `extra`
(LV `src/routes/chats.routes.ts`, `/import` and `/:id/export`). Read both and the mount path before relying on this. The old chat is
only read. So the port's part is a new file, `src/frontend/next-chat.ts`, on the page; the workspace frame asks it through the window.

**Taken from upstream as it is:** `nextChatPlan` (null in groups, and without a reply), `startOf`, `nextName`, `movedPlaces`,
`normalizeState`, the sentences. Summaries: there is no Summaryception in Lumiverse, so `summaries` is 0 always, and the
Settings card about it never shows (`summary-rule.js` is not ported; the port's own regex script does that job for Lumiverse's memory).

**Steps, as the original's, with its refusals and sentences**
1. Plan and scope as upstream; refuse while something is being generated.
2. Export the chat. Find the start by the *id* of the message `startOf` names in our copy of the chat, not by its number: the two
   can differ (a reply that is just being made is left out of ours).
3. Metadata as a branch in Lumiverse takes it (LV `createChatBranchRows`), except what counts messages or names messages that
   stay behind: at least `wi_state` and `context_history_anchor_message_id` (map it when its message goes along, else drop it).
   Read what else LV keeps in chat metadata and say in the report what you decided for each key.
4. Name: `nextName` of the chat's name, with the names of this character's chats as taken.
5. Import. Only then is the new chat's id known, so the records cannot come first, as they do in the original. They are saved right
   after, under the key with the new chat's id, and only when the backend has confirmed that save is the new chat opened. When it
   fails: delete the new chat again and say the original's sentence. Never open a chat without its records.
6. Open it the way Lumiverse's own links do (route `/chat/:id`), without loading the page again. The workspace closes, and the notice
   "Your story goes on here. The old chat is still in your chat list." shows.

**To take care of**
- The backend must take the save for a chat that no page has open, and the new chat's first snapshot must have it: with "the same
  settings in all chats" on and off.
- The first request in the new chat has to tell the model the same as the next one in the old chat would have, system by system.
  Upstream has that test for itself (`upstream/dev/host-tests/next-chat.test.mjs`); do the same with our engine harness.
- Lumiverse can have long-term memory (vectorized) of the old chat; it does not come along. A line for CHANGES.md.
- `tests/engine/upstream-audit.test.ts` forbids writing to chats through `spindle`. That stays as it is.
- Texts: "SillyTavern did not answer" and "Your browser's storage is full" need Lumiverse's words, as the other patches do.

**Tests:** a unit test of each refusal and of a failed save (the new chat is gone, the old one unchanged byte for byte); the engine
test above; a browser check of the dialog; in the real Lumiverse (`tests/e2e/full.ts`): play, continue in a new chat, the new chat is
open with the last replies and no greeting, its World State shows the same, one more reply works, the old chat is unchanged.
