# Architecture

A port of the SillyTavern extension Radiance Within to Lumiverse's Spindle extension system.

## The problem

Upstream runs in one browser page. It reads `getContext().chat` as a live array, saves to `localStorage`, and does both
synchronously. Lumiverse splits an extension into a backend process (prompt interceptors, chat data, storage) and a
frontend module (UI), joined by asynchronous messages.

## The answer: one core, three places

The upstream tracker code is synchronous but does not care where it runs. So the port builds the same **core** (upstream
trackers + a SillyTavern-shaped context + a localStorage-shaped store) in three places, each over its own in-memory copy:

| Where | Built by | Job |
|---|---|---|
| Backend | `src/backend` | The authority. Mirrors the chat, persists the store, writes the prompt in the interceptor |
| Frontend | `src/frontend/client.ts` | A view. Feeds the World State window, dock, Character State bar, drawer tab |
| Workspace frame | `src/workspace` | A view. Runs upstream's `ui/main.js` page nearly untouched |

The backend sends a snapshot and then changes. Views apply them and call upstream code synchronously. A view's write is
applied locally at once and sent to the backend with the revision it was based on; a stale one comes back as a conflict. What a chat without a save of its own runs on is the backend's text (`Snapshot.fresh`), which pages and the frame take over. It is forgotten when upstream's own cache would be: another chat or persona, the workspace opening (`rw:hello.opening`), a save of the chat's own, sharing switched on or off. `rw:updated` is upstream's `onUpdate`; only the workspace answers to it.

`src/shared/contract.ts` is the contract. Read it first.

## Rules

0. **The port behaves exactly like the original.** Where Lumiverse makes that impossible, CHANGES.md lists the difference and
   the reason. **No saved message is ever written to**: nothing in `src/` may call `spindle.chat.updateMessage` or anything like it.
1. **`upstream/` is never edited.** Import it as `#up/native-world.js`. Different behaviour comes from a different host object,
   a module of our own in place of an upstream one, or a build-time patch in `scripts/patches.ts` that must match exactly once.
2. The trackers run **only while a Radiance Within preset is in use**, as upstream.
3. Nothing may be lost: a reply that cannot be processed stays exactly as it was written. A store value that cannot be read is
   kept, never overwritten with defaults.
4. An interceptor error never breaks a generation: log it, and return the messages without the instruction. Their history is
   cleaned first, so secrets stay out of it even then.
5. The extension can be installed for several users at once (operator scope): backend state is per `userId`, and every
   `sendToFrontend` names its user.
6. No `eval`, `new Function`, `Buffer.from(x, 'base64')`, `fs`, `process.env` and the like in the backend bundle: Lumiverse's
   install scanner refuses them.

## Files and owners

| Path | What |
|---|---|
| `src/shared/contract.ts` | Types that cross a boundary |
| `src/shared/parts.ts` | Long messages between page and backend, in parts |
| `src/compat/messages.ts` | Lumiverse message → SillyTavern-shaped message |
| `src/compat/context.ts` | The SillyTavern-shaped context: event source, extension prompt slots, settings |
| `src/compat/store.ts` | `SyncStore` in memory, with revisions |
| `src/core/core.ts` | `createCore`: upstream's trackers and the settings logic of upstream `index.js` |
| `src/core/view-core.ts` | `createViewCore(snapshot, options)`: a core fed by backend messages |
| `src/backend/*` | Sessions, chat mirror, persistence, interceptor, calls |
| `src/backend/world-info.ts` | Which lorebook entries only hidden blocks would wake |
| `src/backend/memory-script.ts` | The regex script that keeps hidden blocks out of Lumiverse's memory |
| `src/backend/preset.ts` | Installing, finding and checking the preset |
| `src/frontend/client.ts` | `createClient(ctx)`: the frontend's side of the protocol |
| `src/frontend/index.ts` | `setup(ctx)` |
| `src/frontend/inchat/*` | World State window, dock, Character State bar, streaming veil, drawer tab, and the warning and card rules beside Megumin Suite (`megumin.ts`: it only looks at Megumin's button and cards; nothing of it is called) |
| `src/frontend/workspace-window.ts` | `openWorkspace(ctx, client, page?)`: hosts the workspace frame |
| `src/frontend/next-chat.ts` | "Continue in a new chat", on the chat page: the frame asks the window (`continueChat`), the records go through the backend's `saveRecords` |
| `src/workspace/*` | What runs inside the frame |
| `scripts/build.ts`, `scripts/patches.ts` | The build |
| `lab/` | A real Lumiverse with a fake model, for end-to-end tests |

## Prompt injection

Upstream's sixteen systems all go through `native-story-slot.js`: on `GENERATION_STARTED` each writes its instruction with
`setExtensionPrompt(name, text, 1 /* in chat */, 0 /* depth */, false, 0 /* system */, filter)`, and
`CHAT_COMPLETION_SETTINGS_READY` or `GENERATION_STOPPED` takes them away.

The backend's interceptor drives exactly that. For a story generation (`normal`, `swipe`, `regenerate`, `continue`) it brings the
chat mirror up to date, emits `GENERATION_STARTED` on the compat event source and awaits every listener, collects the filled
slots (awaiting each `filter`), puts them in, and emits the prompt-ready and settings-ready events.

SillyTavern joins all slots of one depth and role into **one** message, in the order of their sorted names, separated by a newline.
The port does the same: one system message right after the last chat-history message (`__isChatHistory`), before the preset's
post-history blocks. On `continue` Lumiverse has moved the
reply being continued behind those blocks and no longer counts it as history, so the instruction stands before it.

Macros in the instruction are filled as SillyTavern fills them, over the whole text and before the secret filter: first the names
and last messages, which the port knows better (compat `substituteParams`), then the rest by Lumiverse's `macros.resolve`, with open
`{{` escaped. With "Use system prompt" off Lumiverse has turned its system messages into user ones already; the instruction is
turned after upstream's listeners have seen it (`sentAs`).

The chat a prompt is written from is not always the stored one. While Lumiverse generates, it has already staged an empty
assistant message (`normal`) or an empty swipe (`swipe`, `regenerate`). `GENERATION_STARTED` names it (`targetMessageId`); the interceptor's
context does not, although its type has `excludeMessageId`. Upstream expects: for `normal`, the
chat without it; for `swipe`/`regenerate`, the chat ending with the reply being replaced, which its code then skips.

SillyTavern announces a reply *before* it adds the message the player just sent, so upstream's trackers write their
instruction without having seen it. `ChatSession.write` hides that message while `GENERATION_STARTED` runs. In a group that goes for the
first member who answers; the others find it there (`group-chats.js`, `generateGroupWrapper`).

"Edit and send" without a branch is a `normal` generation that names no message, and its history ends with the edited one. The story is
then told up to there (`ChatSession.lengthTold`).

Every other request the host shows an interceptor (Impersonate; quiet and raw generations never get there) receives no events and no
instruction. Its history is cleaned, and upstream's `attachSecretFilter` runs over it (`hideSecrets`).

After each story request upstream's `inspectMessages` checks that the preset's sections are all in it, as Lumiverse sends them:
trimmed, with the switches of a profile (`blockStates`) over the preset's and in the role system messages go with. `releaseStatus`
tells the result. The switches are asked for before the request is built, and the reply does not wait for them: the check is made
when the answer comes.

## Hidden blocks

The story model reports changes in hidden blocks at the end of each reply (`<!-- <World_Update>…</World_Update> -->`). They stay in the
stored reply, and `mes` is simply the stored text of the active swipe. Four places leave them out:

- **The page**: `src/frontend/inchat/veil.ts`.
- **The history of a prompt**: `stripHistory` in `src/backend/prompt.ts`, upstream's own filter message by message, for every generation
  type. The reply being continued keeps its text: Lumiverse no longer counts it as history. A reply that Lumiverse changed on its way (its
  context filters, an open font tag it closed) is cleaned by its stored text: what the filter takes out there is taken out of the sent one.
- **The lorebook scan**: `src/backend/world-info.ts`. Upstream's filter runs before SillyTavern's scan. Lumiverse scans before the prompt
  interceptor, but `registerWorldInfoInterceptor` lets an extension vote entries off for one prompt. So the scan is worked out twice, with
  the messages as they are and as upstream's filter leaves them, and only the difference is voted off. The host keeps some settings to
  itself; whatever is unknown makes an entry count as awake in the second reading, so nothing that visible text wakes is ever voted off.
  Constant, sticky and vectorized entries, and those that cannot be looked up, are left alone. `lab/lore-fuzz.ts` compares this with the
  host's own code on made-up lorebooks; run it after any change there and for every new Lumiverse version.
- **Lumiverse's memory**: a regex script in its `memory` placement (`src/backend/memory-script.ts`), made once for each account;
  `settings.memoryScript` says which row is ours and what was written into it. No other placement is touched.

## Page and backend: slow lines and failed saves

- **Parts.** Lumiverse drops a message above 4 MiB and closes a socket with more than 8 MiB waiting. `src/shared/parts.ts` cuts anything
  above 128 K characters into parts and keeps at most three on the way; each is answered. Order is kept, and a new snapshot takes the place
  of an old one still on its way. Only `client.ts` and `user-session.ts` see parts: everything else gets whole messages.
- **Asking.** Two questions. `rw:hello` asks for a whole snapshot, only when the page may have lost its view (a new connection, a
  restarted extension, a gap in `seq`) or needs another chat; `RadianceClient.core` is null from a change of chat until that snapshot is
  in. It carries an `ask` id, which its snapshot repeats, and is confirmed at once; said again under the same id it is not answered twice.
  `rw:context-changed` says that the persona, preset, connection or a binding may be another one, and is answered only by what differs.
- **Who holds a write.** The page holds every write that is not confirmed, the workspace frame's too: `client.send` takes them into the
  page's copy (`ViewCore.take`) and sends them under the page's `clientId`; after a reconnect they go again, texts first, then settings.
  The frame's copy is a copy of the page's. The window closes once nothing is waiting, or after 1 s; a later refusal is said by the page
  (`RadianceClient.onRefused`).
- **Settings.** No revisions: of two choices of a key the newer one counts, by when it was made. `rw:settings-patch` says how long ago
  each key was changed (`ages`, as two devices' clocks differ), and the backend leaves out another client's change that is older than the
  last one it took; a client's own changes count in the order it says them. In the user's extension storage: the settings in
  `settings.json`, the time of each key in a record of its own (`radiance-within:port-settings-times`, a file under `other/`) that goes to
  no page. The sender's copy of `rw:settings` names the patch it answers (`answers`); until then, or until a snapshot shows the value, the
  page keeps its own on top.
- **Saves.** `rw:store` with an `origin` means the backend has the text in memory. If writing it to disk fails, every page that shows the
  chat gets `rw:store-failed`, `files.ts` goes on trying for as long as the backend lives, and a `rw:store` with `saved` ends it. The client
  also calls a save failed when nothing answers for 30 seconds. `Snapshot.unsaved` tells a page that opens later.
- **Too long.** `storage.setItem` of a view throws above `MAX_VALUE`, as a full localStorage does, and nothing is sent.

## Scope keys and identity

Upstream keeps one workspace per account, character or group, chat and persona. The keys stay in upstream's format
(`host-state.js`), with Lumiverse ids in them: user id, character id or group id, chat id, persona id (`none` without one).
Lumiverse chat ids never change, so upstream's code for moving workspaces after renames is not ported. A deleted chat's
workspaces are deleted. A deleted character's chats go first, each named by itself, so theirs go too.

A reply update's identity (`replyKey` in `ui/reply-blocks.js`) hashes the reply's dates and the update's text. `send_date` and `gen_started` are
therefore built only from `swipe_dates[swipe_id]`, which Lumiverse keeps through edits, Continue and branches.

## Left out

- Dev mode's imported engines and the Live frame, and filling Megumin Suite's `[[tags]]` presets (agreed with the owner).
- Moving saved workspaces over from SillyTavern.
