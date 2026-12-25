# What Lumiverse 1.3.0 offers on the server side, held against the port

Read on the main checkout (before tasks 2 and 3 are merged), against Lumiverse 1.3.0 (`9786042`) and
`lumiverse-spindle-types` 0.6.88. "LV" is Lumiverse's source; its paths start at the source's root. "Run" means a small script over
Lumiverse's own modules or over `tests/engine/harness.ts`; "read" means from the code only. No lab or browser was used. The scripts are in
`/tmp/claude-1000/s/175805990614/scratchpad/options-server/` (`sanitize.ts`, `run2.ts`, `run3.ts`, `run4.ts`, `restart.ts`).

**In short:** 5 entries. Two are worth doing (OS-1, OS-2), one takes code away (OS-3), two are possible but have a price (OS-4, OS-5).
Three reasons in CHANGES.md are wrong (end of part 1).

Dropped or guessed host information that the reviews already have, not counted again:

| What the host says | Finding |
|---|---|
| `presets.getActive()`: `source`, `source_id` | C-1; `presetBound` of D-12 |
| `presets.getActive()`: `block_states` | C-6 |
| `spindle.macros.resolve` | A-3 |
| `dryRun` in the prompt interceptor's context | A-9 |
| `PRESET_PROFILE_CHANGED` (page only: LV `src/spindle/worker-host.ts:3069-3119` does not list it) | A-5, C-8 |
| `GENERATION_STARTED.targetMessageId` for the page | D-11 |

One addition to A-3: `macros.resolve` commits variables only if `commit` is not false **and** the extension has `chat_mutation`
(LV `worker-host.ts:5794`). The port has it, so leaving `commit` out does change the player's variables.

## 1. Worth using

### OS-1 · A regex of our own for "memory" keeps hidden blocks out of Lumiverse's chat memory
- **Matters:** medium, for players who have embeddings and "vectorize chat messages" on; nothing for the others.
- **Now:** nothing; listed in CHANGES.md ("Lumiverse's own memory ... read the stored replies with their hidden blocks, Notebook secrets
  too"). It is worse than the row says. Lumiverse takes the tags out and keeps the text (LV `src/utils/content-sanitizer.ts`,
  `sanitizeForVectorization`), so `truth: Zorblax did it` stands in the memory as plain text. From there it goes back into later story prompts as "Long-Term
  Memory". Neither `stripHistory` (`src/backend/prompt.ts:18`) nor upstream's secret filter (`:47`) can recognise it any more: it has no tag and is not history.
- **Host:** a regex script with the placement `memory` is applied before a message goes into the memory; the stored message is not touched
  (LV `src/services/chats.service.ts:4576-4582`, on a rebuild `:5043-5054`; Cortex `src/services/memory-cortex/index.ts:1628`).
  `spindle.regex_scripts.create(input: RegexScriptCreateDTO, userId?: string): Promise<RegexScriptDTO>` makes one that belongs to the extension
  (LV `src/spindle/worker-host-content-api.ts:2709`). `placement: ['memory']` is valid in the source (LV `src/services/regex-scripts.service.ts:99`) and in the
  docs; the published type leaves it out.
- **Gain:** the difference from the original goes away for the memory, and secrets stay secret there.
- **Price and risk:** a tenth permission, `regex_scripts`. The script shows in the player's regex list, attributed to us, and can be switched off or deleted
  there; somebody has to decide whether it comes back then. It has to be a plain pattern (macros are not filled in here), so an update that was cut off is not
  caught. What is in the memory already stays until Lumiverse rebuilds it. The original takes only the secret blocks out of such
  requests (`withoutSecretBlocks`), so those are the tags to use. It must have no other placement; then it does not act on prompts.
- **Evidence:** run for the effect (`run3.ts`, Lumiverse's own functions): without the script the memory text holds the secret, with it
  only an empty comment is left, and the same script leaves a prompt alone. Read for the API call, the permission, and the way back into the prompt.

### OS-2 · Lumiverse says when only the extension has been restarted
- **Matters:** low to medium. This is the bug task 4 found (T4-1): after "restart" of the extension alone, an open page stays on the old story.
- **Now:** `src/frontend/client.ts:166-170` asks again on `CONNECTED`, `CHAT_SWITCHED` and `SETTINGS_UPDATED`; none of them reaches the page here.
- **Host, two ways:**
  - The page: `SPINDLE_EXTENSION_LOADED` with `{ extensionId, identifier, name }` goes to every socket once the backend is ready
    (LV `src/spindle/lifecycle.ts:109`), and `ctx.events.on` passes on any socket event (LV `frontend/src/lib/spindle/loader.ts:1579`). One line beside `CONNECTED`, for our
    own identifier. Like after a lost connection, `sender.restart()` belongs with it: parts on their way went to the old backend.
  - The backend: a new backend that subscribes to `CHAT_SWITCHED` is told each user's open chat again (LV `lifecycle.ts:95-101`,
    `worker-host.ts:3196`), and `spindle.sendToFrontend(payload, userId)` without a session reaches all pages of that user. An `rw:store` with `seq: 0`
    already makes a page ask for everything (`src/backend/user-session.ts:301`).
- **Choose** the page's way: it is shorter, and also covers a user whose open chat is not stored.
- **Risk:** small. An update fires the event as well, when the page's part is being replaced anyway.
- **Evidence:** run in the harness (`restart.ts`): as it is, the page stays at the old place; both ways it shows the new one. `CONNECTED` stood in for the
  loaded event. That the event arrives is read.

### OS-3 · The special handling of the reply being continued never does anything
- **Matters:** not to a player; it is code that can go.
- **Now:** for `continue` the port keeps one history message from being cleaned (`src/backend/prompt.ts:18-21`, `keep`; `src/backend/backend.ts:90-92`;
  `src/backend/chat-session.ts:159-162`, `last`) and puts the instruction before it (`prompt.ts:60`, `continued`).
- **Host:** Lumiverse takes that reply out of the history itself: moved behind the preset's last blocks and no longer marked as history
  (LV `src/services/prompt-assembly.service.ts:769-800`, `:4524`), so an interceptor sees it without `__isChatHistory` and without `sourceMessageId`
  (LV `src/spindle/worker-host.ts:3438-3455`). Both conditions ask for exactly these two.
- **Gain:** a parameter less in `stripHistory` and `storyPlace`, and `forHistory` returns only the tags. The comment above `storyPlace` says already what
  the host does. The rule for a prompt without any history (`prompt.ts:62-63`) stays, and so does the rule for the lorebook scan (`backend.ts:114`), which sees the reply as usual.
- **Risk:** small; it holds for 1.3.0, the lowest version the port allows. If a later version changed it, a continued reply would be cleaned. Whoever prefers the
  belt keeps the code and says so in a comment.
- **Evidence:** run (`run4.ts`: Lumiverse's `finalizeContinuePrompt`, then the port's functions, same result with and without).

### OS-4 · An entry kept asleep by a "not" key in a hidden block can be woken properly
- **Matters:** low: a lorebook with "not" keys, and such a key named only in a hidden block.
- **Now:** left out, listed in CHANGES.md. A-10 looked at `forced` and found it goes past the budget.
- **Host:** `additionalEntries?: readonly WorldInfoInterceptorEntryDTO[]` in the result of the scan interceptor adds candidates for this prompt only; they go
  through the normal activation (LV `src/spindle/world-info-interceptor.ts:332-344`, `:130`; capability `world-info-additional-entries-v1`, set in 1.3.0).
  So: leave the entry out and add a copy of it without its second keys. Priority, order, budget, chance and group then count as for the original.
- **Price and risk:** the copy has an id of its own, so counters (sticky, cooldown, delay) and meaning search do not carry over; only entries without them
  qualify. Lumiverse's list of active lore would name the copy, not the entry. A malformed or doubled copy does not skip the handler but **stops the reply**
  (`:399`). `world-info.ts` would have to learn the opposite question, "what sleeps only because of a hidden block".
- **Advice:** correct the reason in CHANGES.md; build it only if the user wants the row gone.
- **Evidence:** run (`run2.ts`, the host's chain and scan): with a budget for one entry, `forced` pushes out the more important entry; the
  copy gives exactly what the clean chat gives.

### OS-5 · Old hidden blocks could be taken out before the history is cut
- **Matters:** low to medium: a chat longer than the context loses its oldest messages a little earlier. Listed in CHANGES.md.
- **Host:** regex scripts with target `prompt` run right before the cut (LV `src/services/prompt-assembly.service.ts:4481-4491`). Review A knew this and said it would have to be
  written into the player's own list. That is half true: `spindle.regex_scripts.create` makes a row that belongs to the extension, but the player sees it there.
- **Price and risk:** the original cleans only while its preset is in use. A script of an extension runs with **every** preset, also when it is linked to one
  (LV `src/services/regex-scripts.service.ts:1387`, `:1338`), so the port would have to switch it on and off itself, for the whole account. The pattern may only match what upstream's
  filter would take as well, which knows more cases (misnamed tags, panels a card draws itself).
- **Advice:** not now. If OS-1 is taken, the permission is there, and this can be thought about again.
- **Evidence:** read.

### CHANGES.md: reasons that are wrong

1. **"Lumiverse's own memory, summaries, Council and vector search ... do not pass through anything an extension can change."** Not true for the memory (OS-1). True for the
   summary (LV `src/services/summarization-prompts.service.ts:134`), Council (LV `src/services/council/council-execution.service.ts:1249-1254`) and the meaning search of lorebooks
   (LV `prompt-assembly.service.ts:5345`). "With their hidden blocks" is not exact either: the memory and the search get the text without the tags, and what Memory Cortex
   picks out of a chat (people, relations, facts) is already free of them, because Lumiverse drops everything in tags there. Run, `sanitize.ts`, all 18 tags.
2. **"An extension can take an entry out of a scan, not put one in."** It can do both (A-10, OS-4).
3. **"It cuts the history before an extension sees the prompt."** True for interceptors, but a regex script of the extension comes earlier (OS-5). Better: "...only a
   regex script could, and that would act with every preset."

Checked and still right: vector search finding an entry by a hidden block (run); "force case" and "whole words" not told; delay and cooldown of entries left out; groups
without an id; one selected persona per account; ids that never change.

## 2. Looked at, no better way

| Place | What it does | Why it stays |
|---|---|---|
| `world-info.ts`, all of it | Works out by itself what a scan would wake | No call scans a text that is not stored: `world_books.getActivated`, `resolveForChat` and `spindle.assemble` all take a chat id. `captured` scans the same raw messages again. A scan interceptor cannot change the messages. |
| `world-info.ts:105` | Knows about `wi-exclude` | Lumiverse's own way to hide text from the scan, but it must stand in the message: we would have to change a reply or the preset's words. |
| `world-info.ts:7-12` | Counts as awake when unknown | The context has only `globalScanDepth` and `maxRecursionPasses`. The page's `ctx.settings.core` does not list `worldInfoSettings` either. |
| `backend.ts:112` | Asks `getActive()` for the scan | The scan's context names no preset, and neither does a context handler's. Right after a preset was switched it can still be the old one (Lumiverse saves it 1.5 s later). |
| `backend.ts:114` | Takes the last message for the one continued | `GENERATION_STARTED` has no `targetMessageId` for `continue` (LV `generate.service.ts:1977-1996`). |
| `backend.ts:115-125` | Reads `wi_state` and looks entries up one by one | The entry's `uid` and `vectorized` are only in `entries.get` and `entries.list`. `spindle.batch` only writes. |
| `backend.ts:131` | Registers the scan for good | `registerWorldInfoInterceptor` returns nothing, so it cannot be taken back. While any extension has one, Lumiverse builds every prompt in its main process instead of a worker (LV `prompt-assembly-worker-client.ts:29`). |
| `backend.ts:67-74` | Subscribes again after a permission is granted | A refused subscription is not kept (LV `worker-host.ts:3156-3166`). |
| `chat-session.ts:52`, `:207` | Guesses which message was just sent | No event and no context says which message started a reply. `authored` in `MESSAGE_SENT` is only set for messages of the runtime API. |
| `chat-session.ts:99-105` | Reads the whole chat before each prompt | `tail` and `limit` exist, but some changes come only as `CHAT_CHANGED` without content, and events are passed on with a delay. One read is one database query. |
| `chat-session.ts:88-94` | Waits 300 ms, then reads again | The host cuts `CHAT_CHANGED` down to the chat id, although the types promise `changedFields` (LV `worker-host.ts:3134-3137`). |
| `chat-session.ts:148-150` | Tells a finished swipe from an edited one by whether a reply runs | `MESSAGE_SWIPED` says `updated` for both. |
| `chat-session.ts:228-229` | Looks for the reply when it is not named | `GENERATION_STOPPED` has no message id. A-13 shortens it. |
| `chat-session.ts:23-36` | Its own type for the context | The published one promises `isDryRun`, `characterId`, `excludeMessageId`, `generationId` and more; 1.3.0 sends none of them. |
| `chat-session.ts:178` | Speaker from `GENERATION_STARTED` | The context has no character. |
| `messages.ts:93-96` | Knows a staged reply by its emptiness | `targetMessageId` names it, but the message comes first, and after a restart nobody says it again. Wrong only for a last reply a person emptied, which has nothing to track. |
| `messages.ts:39` | Role from `extra.spindle_role` | `getMessages` gives `role`, events do not. It is the same rule (LV `src/utils/message-role.ts`). |
| `messages.ts:49` | Hidden from two places | The same: events only have `extra.hidden`. |
| `user-session.ts:173-178` | Persona: named, selected, default | Same order as the host (LV `personas.service.ts:189`). The context gives the named or selected one, not the default. |
| `user-session.ts:181` | `alternate_character_name` | The host's own rule (LV `src/types/character.ts:93`); no call returns the name in use alone. |
| `user-session.ts:133-141` | Remembers presets | `PRESET_CHANGED` and `PRESET_DELETED` empty it. The event even brings the preset, but one read is as cheap. |
| `user-session.ts:219-222` | Lets go of chats after a time | A backend is not told which page shows what, except by our own page and `FRONTEND_SESSION_CLOSED`, both used. |
| `user-session.ts:438` | Missing permissions by `has()` | That is the call for it. |
| `preset.ts:28-134` | Copy of Lumiverse's preset import | The import is in the page's code; `presets.create` stores what it is given. |
| `preset.ts:7`, `:210` | Leaves selecting to the page | No backend call selects a preset. |
| `preset.ts:201-208` | Reads all presets to find ours | `presets.list` has no search. |
| `preset.ts:263-276` | One install at a time | Nothing in the host stops two presets of one name. |
| `lore.ts` | Collects a chat's books itself | Upstream's rule for what applies now differs from Lumiverse's scan. `getActivated` would give Lumiverse's answer, and `entries` with `book_source` are only there while a prompt is built. |
| `files.ts:131-132` | Writes a second file and renames it | `userStorage.write` empties the file first (LV `src/spindle/storage-path.ts:55-63`); `move` is a rename. |
| `files.ts:118-151` | Saves at once and tries again | At shutdown the worker answers and exits in the same step; no handler of the extension is called (LV `worker-runtime.ts:5377-5391`). |
| `shared/parts.ts` | Cuts long messages | 4 MiB per message to the backend and 8 MiB waiting are real (LV `src/ws/transport.ts`). `spindle.uploads` avoids it only from page to backend, over a second path with its own order. |
| `runtimeState` | Not used | `runtimeState.read` gives chat, persona, messages and lore in one step with a revision, but no swipe number and no swipe dates, on which `send_date` rests. |

## 3. Inventory

"used", "not used" (could concern us; see above), "–" (not relevant to this port). "P:" is the permission. No P means free.
A user id is needed in every call of an extension installed for all users.

### Hooks into a generation, in the order they run

| Hook | Gets | May return | Limits, P | Port |
|---|---|---|---|---|
| `registerContextHandler(h, priority?, {timeoutMs?, required?})` | `chatId, connectionId, personaId, generationType, dryRun, userId, frontendSessionId`; a signal | the context, `cancelGeneration: true` | 10 s, 1-120 s; P: `context_handler` | not used, nothing in it helps |
| `registerWorldInfoInterceptor(h, priority?)` | `purpose, chatId, characterId, userId, entries, messages, chatTurn, chatMetadata, activationSettings` | `disabled, enabled, forced, mutated (content, selectionContent, placement, outputOrder), captured, additionalEntries, activationOverrides.disableRecursion` | 10 s, fixed; P: `generation` | used: `disabled`; OS-4 |
| `registerMacroInterceptor(h, priority?, {handlesOwnedSources?})` | `template, env, commit, phase, sourceHint, sourceOwner, assemblyId, userId` | text, or `{text, touchedVars, volatile}` | 10 s; P: `macro_interceptor` | – |
| `registerMacro`, `updateMacroValue`, `unregisterMacro` | the macro's arguments and context, `commit` | text | 5 s | – |
| Regex scripts, target `prompt` (`regex_scripts`), `promptRegex.setOwnedChats` | – | – | P: `regex_scripts` | not used, OS-5 |
| `registerInterceptor(h, priority?, {match?, required?})` | messages (`role, content, name, __isChatHistory, __isWorldInfoEntry, sourceMessageId, sourceIndexInChat`); context `frontendSessionId, chatId, connectionId, personaId, generationType, dryRun, userId, presetId, presetMetadata, activatedWorldInfo, capturedWorldInfo, signal` | messages, or `{messages, breakdown, parameters}` | `interceptorTimeoutMs`, else the player's setting, else 10 s, all 1-300 s; P: `interceptor`; `parameters` also P: `generation_parameters` | used. Not read: `connectionId, frontendSessionId, activatedWorldInfo, sourceIndexInChat`, none needed |
| `registerTool`, `TOOL_INVOCATION` | name, arguments, council member | text | P: `tools` | – |
| `registerMessageContentProcessor` | a message about to be stored | another text | 10 s; P: `chat_mutation` | – and forbidden: it changes saved messages |
| Regex scripts, targets `response` and `display`, placement `memory` | – | – | P: `regex_scripts` | not used, OS-1 (`memory`) |

`message tags`: `frontendCapabilities.declare('message_tag_interceptor')`: used.

### Events a backend may subscribe to (LV `worker-host.ts:3069-3119`)

Everything else is refused with a line in the log.

| Event | Payload in the source | P | Port |
|---|---|---|---|
| `MESSAGE_SENT` | `chatId, message, inserted?, authored?` | `chats` | used |
| `MESSAGE_EDITED` | `chatId, message` | `chats` | used |
| `MESSAGE_DELETED` | `chatId, messageId` | `chats` | used |
| `MESSAGE_SWIPED` | `chatId, message, action, swipeId, previousSwipeId?` | `chats` | used |
| `SWIPE_EDITED` | `chatId, message, previousSwipeId` | `chats` | not needed, `MESSAGE_EDITED` comes with it |
| `CHAT_CHANGED` | only `chatId` | – | used |
| `CHAT_SWITCHED` | `chatId` or null; said again to a new backend | – | not used, OS-2 |
| `CHAT_CREATED` | `id, chat` | `chats` | – |
| `CHAT_DELETED` | `id` | `chats` | used |
| `CHAT_FORKED` | `sourceChatId, forkedChatId, chat, branchId, forkedAtMessageId, forkedAtMessageIndex, messageIdMap` | `chats` | used: `forkedChatId`; the rest is in the chat's metadata |
| `GENERATION_STARTED` | `generationId, chatId, model, targetMessageId?, targetSwipeId?, backgroundSwipe, characterId, characterName, generationType, frontendSessionId` | `generation` | used; the swipe fields are not needed, only a normal reply answers a request |
| `GENERATION_IN_PROGRESS` | as above without type, with `contextClipStats` | `generation` | – |
| `STREAM_TOKEN_RECEIVED` | `generationId, chatId, token, seq, type?` | `generation` | – the page does it |
| `GENERATION_ENDED` | `generationId, chatId, messageId?, content, usage, error?, finish_reason?, generationType, frontendSessionId, impersonateDraft?` | `generation` | used |
| `GENERATION_STOPPED` | `generationId, chatId, content` | `generation` | used |
| `CHARACTER_EDITED` / `_DELETED` | `id, character` / `id` | `characters` | used; `_DELETED` can go (A-11) |
| `CHARACTER_CREATED`, `_LIBRARY_CHANGED`, `_AVATAR_CHANGED`, `EXPRESSION_CHANGED` | – | `characters` | – |
| `PERSONA_CHANGED` | `id, persona`, or `id, deleted`; for edits, not for selecting another | `personas` | used; selecting comes from the page |
| `PRESET_CHANGED` / `_DELETED` | `id, preset` / `id` | `presets` | used |
| `SETTINGS_UPDATED` | only for `activeChatId` | – | – |
| `WORLD_BOOK_CHANGED`, `_DELETED`, `_LIBRARY_CHANGED`, `WORLD_BOOK_ENTRY_CHANGED`, `_DELETED` | ids, book or entry | `world_books` | – lore is read when asked for, as upstream |
| `WORLD_INFO_ACTIVATED` | `chatId, entries, stats` | `world_books` | – |
| `CONNECTION_PROFILE_LOADED` | `id, profile` | `generation` | – |
| `IMAGE_*`, `REGEX_SCRIPT_*`, `SPINDLE_THEME_OVERRIDES`, `SPINDLE_CHAT_STYLE_MODE`, `USER_LOGGED_OUT`, `SPINDLE_RUNTIME_STATS`, `SPINDLE_EXTENSION_*` (own only) | – | `images`, `regex_scripts`, `app_manipulation`, none | – |
| `CHARACTER_DUPLICATED`, `MAIN_API_CHANGED`, `CHARACTER_MESSAGE_RENDERED`, `USER_MESSAGE_RENDERED` | allowed, but I found no place on the server that sends them | | – |
| `FRONTEND_SESSION_CLOSED` | `frontendSessionId` | – | used |
| `PERMISSION_CHANGED` / `permissions.onChanged` | `extensionId, permission, granted, allGranted` | – | used |

### The `spindle` object

| Namespace | Methods | P, limits | Port |
|---|---|---|---|
| `chat` | `getMessages(chatId, {limit, offset, tail, light, includeExtra, ownMetadataOnly})`: `id, chat_id, index_in_chat, is_user, name, role, content, send_date, extra, hidden, metadata, swipe_id, swipes, swipe_dates, parent_message_id, branch_id, created_at` | `chat_mutation` (also for reading); 1-1000 per page | used |
| | `appendMessage, updateMessage, deleteMessage, setMessageHidden(s), isMessageHidden, setSwipeVariables, setStyleMode` | `chat_mutation`, `chats`, `app_manipulation` | – never writes |
| `chats` | `get`: `id, character_id, name, metadata, variable_revision?, created_at, updated_at` | `chats` | used |
| | `list, getActive, update, compareAndSetMetadata, delete, getMemories` | `chats` | – |
| `characters` | `get, list({limit, offset, search, includeSystem})` | `characters`; 200 per page | used |
| | `create, update, delete, setAvatar, getGallery, addToGallery` | | – |
| `personas` | `get, getActive, getDefault` | `personas` | used |
| | `list, create, update, delete, switchActive, getWorldBook` | | – |
| `presets` | `get, list, getActive, create, update` (needs `expected_cache_revision`) | `presets`; 200 per page | used; dropped fields: C-1, C-6 |
| | `delete, blocks.*, categories.list` | | – |
| `world_books` | `get, getGlobal, entries.list, entries.get` | `world_books`; 200 per page | used |
| | `list, create, update, delete, entries.create/update/delete, getActivated, setGlobal, activateGlobal, deactivateGlobal`; `resolveForChat` (needs five permissions) | | – |
| `regex_scripts` | `list, get, create, update, delete, getActive, prepareActivationPatterns` | `regex_scripts`; others' scripts also `regex_scripts_unrestricted` | not used, OS-1, OS-5 |
| `userStorage` | `read, write, delete, list, exists, move`; also `readBinary, writeBinary, mkdir, stat, getJson, setJson` | no size limit found | used (the first six) |
| `storage` | the same for the whole extension | | – stories belong to a user |
| `ephemeral` | the same with an expiry, `requestBlock, getPoolStatus` | `ephemeral_storage`; 50 MB, 250 files | – |
| `enclave` | `put, get, delete, has, list` | 64 KB each | – |
| `files`, `archives`, `uploads` | staged files, ZIP, uploads from a page | `files.fetch`: `cors_proxy`; pieces of 1 and 16 MiB, 1 GiB | – see `parts.ts` above |
| `variables` | `local, global, chat`: `get, set, delete, list, has` | | – |
| `macros` | `resolve(template, {chatId, characterId, userId, commit})`: `text, diagnostics` | context by `chats`, `characters`, `personas` | not used, A-3 |
| `sendToFrontend`, `onFrontendMessage` | with `frontendSessionId` | 4 MiB in, 8 MiB waiting out | used |
| `toast` | `success, warning, error, info` | 5 in 10 s for the extension, all users together, the rest is dropped | used |
| `permissions` | `has, onChanged`; also `getGranted, onDenied` | | used (the first two) |
| `log`, `manifest`, `frontendCapabilities` | | | used |
| `host`, `contracts`, `version` | versions and capabilities | | – `minimum_lumiverse_version` does it |
| `runtimeState` | `read, write` | five permissions to read | – see part 2 |
| `assemble`, `generate.dryRun`, `generate.getBreakdown` | build a prompt without sending it; the saved one | `generation`; `assemble`: 256 blocks, 1 MB | – `getBreakdown` could check a sent prompt later, the interceptor sees it at once |
| `generate.*` (`raw, quiet, batch` and streams, `observe, beginMessage, finishMessage, abortMessage`) | | `generation` | – calls no model |
| `connections, decisions, embeddings, webSearch, imageGen, cors, mcp` | | their own; `cors`: 30 s, 25 MB | – |
| `memories, databanks, council, dlc, global_addons, images, media` | | `memories`, `databanks`, `images`, `media`, none | – |
| `modal, prompt, textEditor, commands, ui, theme, push, liveActivities` | | mostly none; 2 modals, 20 commands | – the page does it |
| `rpcPool` | values shared between extensions | 10 s | – |
| `backendProcesses, frontendProcesses, nativeRunners, desktop, oauth, events, users, tokens, uuid, providers` | | 16 processes; the rest their own | – |

### `spindle.json`

Used: `version, name, identifier, author, github, homepage, description, permissions, entry_backend, entry_frontend, frontend_assets_dir, interceptorTimeoutMs (30 s), minimum_lumiverse_version`.
Not relevant: `requested_capabilities` (`dynamic_code_execution`, `base64_decode`), `native_runners, entry_frontend_widget, storage_seed_files`.
All nine permissions are used: `chats` and `chat_mutation` to read, `generation` for events and the scan, `interceptor`, `presets`, `characters`, `personas`, `world_books`, and `ui_panels` on the page.

### Where source, docs and types disagree

- The interceptor's context: `InterceptorContextDTO` promises about ten fields that 1.3.0 does not send (`generationId, isDryRun, characterId, excludeMessageId, rejectedSwipe, personaAddonStates, mainDispatch`, deadlines).
  It sends `dryRun` and `connectionId` instead, which the type lacks. `match.isDryRun` never matches (A-9).
- `finalResponse` and `deferredGuidance` of an interceptor are in the types and sent by the worker, but the host drops them (LV `worker-host.ts:2099-2103`).
- `CHAT_CHANGED`: the types promise `chat` and `changedFields`; only `chatId` comes.
- `PRESET_CHANGED` (docs `presetId`, source `id, preset`), `CONNECTION_PROFILE_LOADED` (docs `connectionId`, source `id, profile`), `WORLD_INFO_ACTIVATED` (docs without `chatId`).
- `CHAT_CREATED, CHAT_DELETED, CHAT_FORKED, PRESET_DELETED, GENERATION_IN_PROGRESS, FRONTEND_SESSION_CLOSED` and the world book events are allowed but missing on the docs' event page. "Subscribe to any Lumiverse event" (docs, permissions) is wrong.
- Regex: the placement `memory` and several targets at once are in the source, not in the types.
- `spindle.batch`, `spindle.entityExtensions` and `uploads.readChunk` exist in the runtime but not in the types.
- `capabilities.md` names `ephemeralStorage`, `corsProxy` and `secureEnclave`; they are called `ephemeral`, `cors` and `enclave`.
