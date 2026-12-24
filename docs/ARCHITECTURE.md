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
applied locally at once and sent to the backend with the revision it was based on; a stale one comes back as a conflict.

`src/shared/contract.ts` is the contract. Read it first.

## Rules

1. **`upstream/` is never edited.** Import it as `#up/native-world.js`. Different behaviour comes from a different host object,
   a module of our own in place of an upstream one, or a build-time patch in `scripts/patches.ts` that must match exactly once.
2. The trackers run **only while a Radiance Within preset is in use**, as upstream.
3. Nothing may be lost: a reply that cannot be processed stays exactly as it was written. A store value that cannot be read is
   kept, never overwritten with defaults.
4. An interceptor error never breaks a generation: log it, return the messages as they came.
5. The extension can be installed for several users at once (operator scope): backend state is per `userId`, and every
   `sendToFrontend` names its user.
6. No `eval`, `new Function`, `Buffer.from(x, 'base64')`, `fs`, `process.env` and the like in the backend bundle: Lumiverse's
   install scanner refuses them.

## Files and owners

| Path | What |
|---|---|
| `src/shared/contract.ts` | Types that cross a boundary |
| `src/compat/messages.ts` | Lumiverse message → SillyTavern-shaped message |
| `src/compat/context.ts` | The SillyTavern-shaped context: event source, extension prompt slots, settings |
| `src/compat/store.ts` | `SyncStore` in memory, with revisions |
| `src/core/core.ts` | `createCore`: upstream's trackers and the settings logic of upstream `index.js` |
| `src/core/view-core.ts` | `createViewCore(snapshot, options)`: a core fed by backend messages |
| `src/core/vault.ts` | Splitting hidden blocks from a reply, and joining them again |
| `src/backend/*` | Sessions, chat mirror, persistence, interceptor, calls |
| `src/backend/preset.ts` | Installing, finding and checking the preset |
| `src/frontend/client.ts` | `createClient(ctx)`: the frontend's side of the protocol |
| `src/frontend/index.ts` | `setup(ctx)` |
| `src/frontend/inchat/*` | World State window, dock, Character State bar, streaming veil, drawer tab |
| `src/frontend/workspace-window.ts` | `openWorkspace(ctx, client, page?)`: hosts the workspace frame |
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
post-history blocks. On `continue`, where the last history message is the reply being continued, it goes before that message.

The chat a prompt is written from is not always the stored one. While Lumiverse generates, it has already staged an empty
assistant message (`normal`) or an empty swipe (`swipe`, `regenerate`), named by `context.excludeMessageId`. Upstream expects: for `normal`, the
chat without it; for `swipe`/`regenerate`, the chat ending with the reply being replaced, which its code then skips.

## The vault

The story model reports changes in hidden blocks at the end of each reply (`<!-- <World_Update>…</World_Update> -->`). In
SillyTavern they stay in the reply, and a filter strips them from the history before the lorebook scan. In Lumiverse the
interceptor runs **after** the lorebook scan, and the long-term memory index drops tags but keeps their text, so blocks left in the
reply would wake lorebook entries for people off screen and leak Notebook secrets into memory.

So once a reply is complete the backend moves its hidden blocks into this extension's own metadata on that message
(`updateMessage(..., { ownMetadata })`), keyed by the swipe's own date so that deleting another swipe never mixes them up, and
stores the reply without them. `src/compat/messages.ts` joins them again when it builds `mes`, so the trackers read the reply as it was
written. Requirements:

- Joining what was split must parse the same in every upstream tracker as the original did.
- If anything is unusual (two swipes with one date, the message changed meanwhile, no permission, an old host), the reply is left alone. Replies
  with blocks inside, such as imported SillyTavern chats, are read just as well; the interceptor strips those from the history.
- A Continue adds its blocks to the ones already kept for that swipe.
- `settings.vault === false` switches it off.

## Scope keys and identity

Upstream keeps one workspace per account, character or group, chat and persona. The keys stay in upstream's format
(`host-state.js`), with Lumiverse ids in them: user id, character id or group id, chat id, persona id (`none` without one).
Lumiverse chat ids never change, so upstream's code for moving workspaces after renames is not ported. A deleted chat's or character's
workspaces are deleted.

A reply update's identity (`replyKey` in `ui/reply-blocks.js`) hashes the reply's dates and the update's text. `send_date` and `gen_started` are
therefore built only from `swipe_dates[swipe_id]`, which Lumiverse keeps through edits, Continue and branches.

## Left out

- Dev mode's imported engines and the Live frame, and filling Megumin Suite's `[[tags]]` presets.
- Moving saved workspaces over from SillyTavern.
