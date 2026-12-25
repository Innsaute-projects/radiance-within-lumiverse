# What Lumiverse 1.3.0 offers an extension's page, held against the port

Read on `ede4f06` (main) and Lumiverse `9786042`. "LV" is `lumiverse-source/frontend/src/`, "spindle/" is `LV lib/spindle/`, "types" is
`lumiverse-spindle-types` 0.6.88 `dist/dom.d.ts`. No lab and no browser was run. "Ran" names the one thing that was; all else is read.
Known findings are only named by id (B-, C-, T4-1 = "Bug of the port" in task 4's report).

## 1. Worth using

### OP-1 The page can hear that the extension's backend started again (mends T4-1)
- **Port:** `src/frontend/client.ts:157-162` asks anew on `CONNECTED`, `CHAT_SWITCHED`, `SETTINGS_UPDATED`. After a restart of the extension alone none of
  them comes, and the open page stays stale.
- **Host:** `ctx.events.on('SPINDLE_EXTENSION_LOADED', (p: { extensionId: string; identifier: string; name: string }) => void)`. Sent to every page once the new
  worker is up (`src/spindle/lifecycle.ts:109`; sent without a user, so on the "system" topic, `src/ws/bus.ts:502-527`). `ctx.events.on` passes any
  event name through (spindle/loader.ts:1567). Compare `extensionId` with `ctx.host.extensionInstallationId`.
- **Gain:** bars and numbers go on after a restart, without a reload. One line: the same handler as for `CONNECTED`, with `sender.restart()`.
- **Risk:** low. The types list the event as `EXTENSION_LOADED`; the name on the wire has `SPINDLE_` in front. Read.

### OP-2 The page knows at once which preset and persona it will generate with
- **Port:** the page waits until Lumiverse has saved the choice and says `SETTINGS_UPDATED` (`client.ts:19, 160`), then the backend reads the saved setting
  (`user-session.ts`, `presetOf`, `persona`). For the preset that is 1.5 s later (C-1). So `index.ts:23, 53-57` and `workspace-window.ts:25, 178-187` poll.
- **Host:** `ctx.state.get<string | null>('loom.activePresetId')` and `'persona.activeId'`, also with `subscribe(id, handler)`; free, synchronous, told at the
  moment of the choice (spindle/state-selectors.ts:251, 258). They are the very values that the page puts into its generation requests as `preset_id` and `persona_id`
  (LV `components/chat/InputArea.tsx:1834-1841`, `store/slices/presets.ts:24-30`).
- **How:** say both ids in `rw:hello`, and in a small message when they change. The backend keeps `presets.getActive(chatId)` when its `source` is `chat`, `persona`,
  `character` or `connection`, and otherwise takes the page's preset. `contextOf` has the `choice` parameter for the ids already, but `presetId` in it
  goes past the bindings, so it cannot be used as it is.
- **Gain:** "turn on" shows its result at once, and the wait, its limits and C-1's false message are no longer needed for the normal case. A changed persona or
  preset need not send the whole chat again. `connections.active` in the same way covers the connection part of C-8.
- **Also:** task 3 (round 2) already uses `loom.activePresetId` to tell a binding from a slow save. Lumiverse's page puts a bound preset back by itself
  (LV `hooks/useBoundPresetSelection.ts`), so the id flips back within one request.
- **Risk:** medium: a contract change. Before the settings have loaded the ids are not final: wait for `ctx.settings.core.isReady()` (spindle/loader.ts, `isReady`), and
  until then let the backend decide as now. `persona.activeId` still changes a moment after a chat opened, when Lumiverse applies that chat's own persona. Read.

### OP-3 Missing permissions, live and without asking the backend
- **Port:** `inchat/drawer.ts:75-79` asks the backend (`missingPermissions`) when the tab is opened, or when the chat or context changes. A permission given or taken in
  Lumiverse's own settings while the tab is open does not show until then. `drawer.ts:98` drops what `request()` returns.
- **Host:** `ctx.permissions.getGranted(): Promise<string[]>` and `request(...): Promise<string[]>` (the new list; spindle/loader.ts:2049, 2055), `ctx.manifest.permissions`, and
  `ctx.events.on('SPINDLE_PERMISSION_CHANGED', (p: { extensionId; permission; granted; allGranted: string[] }) => void)` (`src/spindle/lifecycle.ts:165`).
- **Gain:** the list is always right, also while the backend does not answer. `missingPermissions` can leave `BackendCalls`, the backend and the stand-ins.
- **Risk:** low; `BackendCalls` is contract. Read.

### OP-4 The whole chat is loaded twice after a reconnect on a slow line
- **Port:** `client.ts:158` asks on every `CONNECTED`, and drops the payload.
- **Host:** its socket client says `CONNECTED` twice for each connection: with `{}` when the socket opens (LV `ws/client.ts:153`), and with `{ userId, role, extensionCommands }` once
  the server has signed it in (`src/ws/handler.ts:246`). What is sent in between is queued by the server, not lost (`src/ws/receive-queue.ts`). The host itself waits for the
  second one: `if (!connection.userId) return` (spindle/loader.ts, `sendToBackend`).
- **Ran:** the real client with both events (`/tmp/claude-1000/s/175805990614/scratchpad/options-page/connected.ts`). 10 ms apart: one question. 80 ms or 300 ms apart: two, under different
  ids, so the backend answers both; the second snapshot replaces the first if that one still waits.
- **Gain:** half the traffic when a phone wakes up over a slow line. One condition: do nothing without `payload.userId`. Same family as B-5.
- **Risk:** low. The first question is then one round trip later; the one at page load does not depend on the event.

### OP-5 The stored text of a message is there to read, without React's internals
- **Port:** `inchat/drawn-from.ts` reads React's private record of the element. Without it, `veil.ts:125-128` falls back on what the backend last said, which is late by a round trip.
- **Host:** `ctx.messages.getContent(id: string): string | null` and `getRecent(limit: number): Message[]` (at most 200, with `is_user`, `swipe_id`, `swipes`) read the page's own store;
  free, synchronous (spindle/frontend-domain-api.ts:79-80, 534-545). Whether a reply is being written stands on the element: `data-message-streaming` on `MessageContent`
  (LV `components/chat/MessageContent.tsx:2539-2546`).
- **How:** at least use them as the fallback, in place of the backend's copy. For finished messages they could be the first choice. While a reply streams they cannot:
  its text is in a separate buffer, so there the React record stays.
- **Gain:** if a React update breaks `drawn-from.ts`, finished replies stay veiled at once instead of a moment later. That is the likeliest way for a secret to flash.
- **Risk:** low as a fallback. The stored text still has `<think>` parts that the drawn one lacks. The types do not know these two; they declare `get`, `list`, `update` and `delete` on
  `ctx.messages`, which 1.3.0 does not have. Read.

### OP-6 The World State window in a place of its own instead of a floating widget
- **Port:** `inchat/world-window.ts` uses `ctx.ui.createFloatWidget` (permission `ui_panels`) and `showModal` when that is refused.
- **Host:** `ctx.dom.inject(document.body, '<div></div>')`: no permission, stays through every redraw, taken away with the extension (spindle/dom-helper.ts:60-132; the docs' own
  example injects into the body, `examples/character-gallery.md:152`). The same idea as C-10 for the workspace.
- **Gain, closer to the original:** no 12 pixels at the edges (`FLOAT_WIDGET_VIEWPORT_PADDING`, LV `components/spindle/spindle-float-widget-layout.ts:3`), no "Hide widget / Reset position" menu on a
  right click, the browser's own resize corner, one permission less, no second form as a pop-up. `popUp`, the grip and most of `place.ts` could go; the header's drag (about
  20 lines, `upstream/host-buttons.js:321-343`) would have to come in.
- **Risk:** medium, more work than the others. The place in the stack is ours to choose: above the chat, below the drawer (z-index 9991-9992; widgets have 9980). `position: fixed` in the
  zoomed body, and touch on an installed iPhone, need a real try. Tests of the window change. Read. If it is not done, correct the reason in `CHANGES.md` (see the end).

### OP-7 The host's resize controller for the window's corner (only if OP-6 is not done)
- **Port:** `world-window.ts:118-137`, by hand.
- **Host:** `ctx.ui.geometry.createResizeController(el: HTMLElement, opts: { handles?: ('se' | ...)[]; bounds?: { minWidth; minHeight; maxWidth?; maxHeight? }; snap?; onChange?(rect); onCommit?(rect) }): () => void`
  (spindle/frontend-context.ts:57, 110-137). It handles UI scale and pointer capture; a child with `data-resize-handle="se"` is the handle.
- **Gain:** about 15 lines, nothing a player sees. **Risk:** low, but the types describe another function: `(element, listener) => { destroy() }`. Read.

## 2. Looked at, no better way

| Workaround | Why it stays |
|---|---|
| `chat-list.ts`: MutationObserver on the list and on the page | Decorators and mounts are filled in the next frame (spindle/dom-decorator-service.ts:636), after the paint. Only an observer runs before it. No event says "row drawn" |
| `chat-list.ts:49`: the event `lumiverse:message-content-layout` | Nothing public says when an island (shadow root) was drawn |
| `veil.ts`: taking text out of the drawn message | Tag interceptors know whole tags only, no comments and no blocks without an end. `ctx.display.registerResolver` runs only for chats whose character carries our `display_owner` mark. A server-side `registerMessageContentProcessor` with origin `render` could cut everything before it is drawn, but it switches off the fast path for streamed text in all chats (`src/routes/chats.routes.ts:155-158`): each piece would wait for the server. It is also a hook on writes, which must then be left alone with care |
| `veil.ts:102-110`: filling the anchor, hiding "is processing" | `displaySlot` is the documented way; the note has no switch |
| `character-bar.ts`: `replayed`, `inPlace`, `waiting` | They come with `dom.inject`. The other way is B-8. For B-8: the call is `ctx.ui.registerDomDecorator({ mount: 'message_footer', render(root, { scope }) })`, not `ctx.registerDomDecorator` as typed; `scope` holds the message id; the root is made anew each time the row comes back |
| `character-bar.ts:198-252`: keeping the chat's place | No scroll API. `lumiverse:chat-scroll-bottom` exists on the window, as private as the event used now |
| `character-bar.ts:203`: finding the scroll area by its style | `[data-chat-scroll="true"]` would be shorter, but is one more private name |
| Which reply is being written | `GENERATION_STARTED` reaches the page too, with `targetMessageId`, `targetSwipeId`, `backgroundSwipe`, `generationType`. The backend's field (D-11) is still right: it is in order with the messages, and a page that opens during a reply gets it |
| `dialogue.ts:29`: `[class*="proseDialogue"]` | A quotation has no other mark |
| `dock-room.ts`: measuring the column | `ctx.state` has `ui.layout`, but it looks for the plain classes `.body` and `.chatColumn` (spindle/state-selectors.ts:81-83), which the build renames, so widths and heights should be 0 (read) |
| `dock-room.ts:39-47`: drawer side and "open" by measuring | `drawerSettings` is not among the readable settings. `ui.drawer.open` is not the same question: a pinned drawer stands beside the chat |
| `dock-room.ts:27`: the two handles | No name of their own. `setting:portraitPanelSide` gives the portrait's side, not its width |
| Dock as own element, not `requestDockPanel` | A dock panel takes a screen edge and its room; the original moves nothing |
| `world-window.ts:71`, two frames before the focus | The host puts the root in later and does not say when (goes with OP-6) |
| `world-frame.ts:3`: the shadow host scrolls | `touchScrollMode: 'native'` would allow a scroller inside, but switches the host's overscroll guard off |
| `buttons.ts:142`: 60 ms before the menu | No signal when the Extras menu has closed |
| `buttons.ts`: own Quick access menu | `ctx.ui.showContextMenu` has no icons, heading or note |
| `client.ts`: asking again, parts, 30 s for a save | `sendToBackend` returns nothing and drops what is sent on a closed socket. `__ws_close` can be heard with `ctx.events.on`, but is the host's private name |
| `client.ts:22`: brightness by measuring | The original measures too. For the moment to look again: `data-theme-mode` (B-4), or public `ctx.state.subscribe('setting:theme')`, which misses the system's dark mode and theme overlays |
| Toasts through the backend | `ctx` has none |
| `workspace-window.ts:286`: `lumiverseNativeDownloads` | `ctx.files.download(id)` serves only files that the backend staged first |
| `workspace-window.ts`: `createSandboxFrame` with everything in one file | The frame's policy forbids all loading (`default-src 'none'`); there is no option for it |
| `local.ts`: `localStorage` | The original does the same. `ctx.settings` is per account, not per screen |

**Received and dropped:** the answer of `permissions.request` (OP-3), `CONNECTED.userId` (OP-4), `targetSwipeId` and `backgroundSwipe` of `GENERATION_STARTED` (B-1). Nothing else of use.

## 3. Private things the port leans on

Riskiest first. "Name" = generated class names; Vite keeps the plain name inside them only by its default setting.

| What | Where | If it changes |
|---|---|---|
| React's record `__reactFiber$…`, `memoizedProps.content/isUser/isStreaming`, `alternate`, `stateNode.current` | `drawn-from.ts` | The veil works from the backend's copy: hidden text can flash when a chat opens or after a swipe, and while streaming only comments are found. OP-5 softens it |
| `[data-component="MessageContent"]`, one per message, the text inside | `veil.ts:132`, `dialogue.ts:18, 29` | No veil for comments and open blocks, no dialogue colors; silent. The name is in the theme docs' style, not promised |
| Order of work: tags out first, then Markdown; `<!--` rules; text nodes changed in place survive | `veil.ts:5-11` | Hidden text shows, or story text goes |
| Event `lumiverse:collapsible-toggle-layout` | `character-bar.ts:202` | The chat jumps to its end when a bar is opened |
| Event `lumiverse:message-content-layout` | `chat-list.ts:49` | Text in islands is not veiled |
| `[data-lumiverse-html-island]` with an open shadow root | `veil.ts:187` | The same |
| `.spindle-message-tag-pending` with `data-spindle-extension-id` | `veil.ts:109, 182` | "Radiance Within is processing…" shows in each reply, and a readable block is not filled while it streams |
| Name `proseDialogue` | `dialogue.ts:29` | No dialogue colors |
| Names `_portraitTab_`, `_drawerTab_` | `dock-room.ts:27, 31` | The dock lies over the two handles |
| `[data-lumiverse-surface]`: `chat-body`, `chat-column`, `chat-column-inner`, `viewport-drawer` | `dock-room.ts:15-17`, `drawer.ts:85` | No dock at all; the Quick access menu throws (`buttons.ts:116`, `view!`). The host's own parts and its suite use them, so they are fairly safe |
| `.body` around the mount `chat_sidebar_right` is `position: relative`, the mount itself is not | `layer.ts:19-21` | Dock and menu stand in the wrong place |
| Name `_actionBtnActive_` in `[data-component="InputArea"]` | `buttons.ts:139` | On a phone the focus does not go back to the Extras button |
| `[data-component="InputArea"]` | `buttons.ts:117`, `world-frame.ts:94` | Menu at the wrong height on a phone; a click in the dock ends typing |
| `data-spindle-float-resize-handle` | `world-window.ts:92` | Pulling the corner also moves the window (the port stops the event too, so probably not) |
| Widgets drag on `pointerdown` that reaches them; 12 px; phones at 600 px | `world-frame.ts:83`, `place.ts:13-15` | Text in the window cannot be selected; small jumps. The host also calls every touch device a phone (LV `lib/mobile.ts`), the port only narrow ones |
| Rows are direct children of one element; row and bubble both carry the id, row first | `chat-list.ts:23-26, 55-61` | Nothing in the chat is followed |
| `showModal`'s layers (the dialog covers them) | `workspace-window.ts:58` | Goes with C-10 |
| `window.lumiverseNativeDownloads.saveBlob` | `workspace-window.ts:286` | No export in the Android app |
| `--lumiverse-ui-scale` and other theme variables | `workspace-window.ts:34`, `*.css` | Sizes and colors; fallbacks are there. The variable list is public (`ctx.theme.catalog.listVariables`) |
| `SETTINGS_UPDATED` with `key` or `keys`, and the names of the settings | `client.ts:19, 160` | A changed preset or persona is not noticed. OP-2 replaces it |

## 4. Inventory

U = used, N = not used, X = not relevant for the port. Free unless a permission is named.

**`ctx`, by group** (spindle/loader.ts:1500-2300, spindle/frontend-context.ts:140-215)

| Member | | Notes |
|---|---|---|
| `host.capabilities`, `extensionInstallationId`; `lumiverseVersion` | U; N | |
| `host.surfaces.list / subscribe / invoke / registerDeepLinkTarget` | U (`switch_preset`) | Kinds: drawer_tab, settings_tab, command, route, modal, input_bar_action, ext_command, entity_action. Permission per action: `presets` (switch_preset), `personas`, `chats`, `generation`, `characters`, `world_books`, `app_manipulation` |
| `getActiveChat()` → `{ chatId, characterId }` | U | |
| `state.get / subscribe / list` | U (`chat.active`, `ui.drawer`) | Keys below; values are copies |
| `settings.get / set / remove / watch` (own, `module:key`, 2 MB), `settings.core.get / watch / list / isReady` | N | `isReady`: OP-2 |
| `events.on(name, handler(payload, metadata))`, `events.emit` | U, N | `emit` stays in the page as `spindle:<name>`; `open-settings { view }` is acted on |
| `sendToBackend`, `onBackendMessage`; `ready`, `deferReady`, `processes.register`, `frontendSessionId` | U; N | While `setup` runs without a socket, up to 100 messages wait 10 s; later ones are dropped |
| `dom.inject / uninject / addStyle / createSandboxFrame / getMessageId / listMessageElements / cleanup` | U | `inject` cleans the HTML (no iframe, form). `addStyle(css, { scope: 'root' })` is not typed |
| `dom.findMessageElement / createElement / query / queryAll` | N | |
| `messages.registerTagInterceptor({ tagName, attrs?, removeFromMessage?, displaySlot? }, handler)` | U | Backend declares `message_tag_interceptor`, so chats wait for it |
| `messages.renderWidget / removeWidget` | N | A sandboxed frame under a message |
| `messages.getLatestMessageId / getMessageIdAtIndex / listMessageIds` | N | |
| `messages.getContent / getRecent` | N | OP-5; not typed |
| `chats.listForCharacter / getMessages / listRecent / listRecentGrouped`; `update / delete / updateMessage` (`chats`) | X | Typed `list`, `get`, `getActive` are missing. `updateMessage` must never be used here |
| `characters.get`, `worldBooks.list / entries`, `tokens.*`, `connections.*` | X | The backend reads these. Other typed `worldBooks` members are missing |
| `permissions.getGranted / request` | N, U | OP-3 |
| `assets.url`; `assets.loadModule` | U; N | |
| `ui.mount(point)` | U | See mounts |
| `ui.registerDrawerTab` → `root, setTitle, setShortName, setBadge, activate, destroy, onActivate` | U | 8 per extension; also in the command palette |
| `ui.registerInputBarAction` → `setLabel, setSubtitle, setEnabled, onClick, destroy` | U | 8 per extension |
| `ui.createFloatWidget` (`ui_panels`) | U | 4 per extension. Not typed: `resizable, bounds, aspectLock, persistGeometry, mobileClamp, onGeometryCommit` |
| `ui.showModal` → `root, dismiss, setTitle, onDismiss` | U | 2 at once; z-index 10003 |
| `ui.showConfirm`, `ui.showContextMenu` | N | |
| `ui.requestDockPanel` (`ui_panels`), `ui.mountApp` (`app_manipulation`) | N | See part 2 |
| `ui.registerSettingsTab`, `registerCharacterEditorTab`, `characterEditor` (`characters`), `registerConnectionEditorTab`, `connectionEditor` (`generation`), `registerPresetEditorTab / ToolbarItem`, `presetEditor` (`presets`) | X | |
| `ui.requestTabLocation`, `getTabLocation`, `getBuiltInTabTitle / Root`, `containers.*` | X | |
| `ui.events`: keyboard, drawer, settings, modal (`get…State`, `on…Change`), `bindActionHandlers` | N | Drawer: same as the state key. Modal is not typed |
| `ui.geometry.layoutViewportSize`; `getUiScale / toLayoutPx / layoutElementRect / createResizeController` | U; N | OP-7 |
| `ui.registerDomDecorator` | N | B-8 |
| `ui.registerComponentOverride({ host, mode, component })` | N | 11 host parts, among them BubbleMessage and InputArea. Wants a React component, and React is not handed out |
| `ui.registerCssComponent`, `registerHostIntentHandler('image-preview')` | X | |
| `registerMessageAction` | – | Typed only; not in 1.3.0 |
| `display.registerResolver / invalidate / setExpression` | X | Only chats with our mark |
| `components.mount…` (inputs, selects, …) | X | The original's look is its own |
| `composer.getState / onChange / setText / insertText / focus`; `send` (`generation`) | N | |
| `files.download`, `uploads.pickFile` | N | The workspace has its own file input |
| `theme.*` (assets, packs, catalog, editor; changes and `inspect` need `app_manipulation`) | X | Reads no brightness |
| `client.getInfo()`, `locale.get / subscribe`, `uuid.v4 / v7`, `onTeardown`, `manifest` | N | `setup` returns its teardown |
| `stt`, `tts`, `systemAudio` (`media`, `system_audio`) | X | |

There is no toast, no scroll call and no way to register a keyboard shortcut on the page. Keys: stop the event in your own root.

**State keys:** `chat.active` { chatId, characterId, avatarImageId } U · `ui.drawer` { open, tabId } U · `loom.activePresetId`, `persona.activeId`, `connections.active` { activeProfileId, provider, model } N (OP-2) ·
`ui.activeModal`, `ui.settings`, `ui.layout`, `chat.messageCount`, `connections.profiles`, `worldInfo.activated` N · `characters.favorites / browser / editingId` (the last needs `characters`), `worldInfo.selectedEntryId` X ·
`setting:<key>` for theme, chatWidthMode, chatContentMaxWidth, portraitPanelSide, portraitDockSettings, quickToolbarSettings and nine others N (spindle/core-setting-keys.ts:44-60).

**Events:** the page hears every event of `src/ws/events.ts` that the server sends to this user or to all, also those not in the types. Payloads: `LV types/ws-events.ts`.

| Event | Payload | |
|---|---|---|
| CONNECTED | `{}`, then `{ userId, role, extensionCommands }` | U, OP-4 |
| CHAT_SWITCHED | `{ chatId }`, for the account, not this page | U (B-5) |
| SETTINGS_UPDATED | `{ key, value }` or `{ keys }` | U |
| PRESET_PROFILE_CHANGED | `{ key, binding }` or `{ key, promptVariables }` | N (C-8) |
| SPINDLE_EXTENSION_LOADED / UNLOADED | `{ extensionId, identifier, name }` | N, OP-1 |
| SPINDLE_PERMISSION_CHANGED | `{ extensionId, permission, granted, allGranted }` | N, OP-3 |
| GENERATION_STARTED, GENERATION_IN_PROGRESS | `{ generationId, chatId, targetMessageId?, targetSwipeId?, backgroundSwipe?, generationType?, characterId?, … }` | N, by the backend |
| GENERATION_ENDED / STOPPED / PHASE_CHANGED / METRICS_READY | `{ generationId, chatId, messageId?, content?, error?, generationType?, … }` | N, by the backend |
| STREAM_TOKEN_RECEIVED | `{ generationId, chatId, token, type?, offset? }` | N |
| MESSAGE_SENT (`inserted?`) / EDITED / DELETED (`messageId`) / SWIPED (`action, swipeId, previousSwipeId?`) | `{ chatId, message }` | N, by the backend |
| CHAT_CHANGED (`chat?, changedFields?`), CHAT_FORKED, CHAT_DELETED, PERSONA_CHANGED, PRESET_CHANGED / DELETED, CHARACTER_EDITED / DELETED | ids and the entity | N, by the backend |
| USER_LOGGED_OUT | `{ userId, reason }`, local | N; teardown follows |
| All others (images, councils, world books, MCP, rooms, operator, …) | | X |

**Mounts** (spindle/mount-points.ts; places in spindle/dom-decorator-service.ts:134-194). `ctx.ui.mount` fills the first one found and puts its root back by an observer, so the element and its
listeners last through redraws and chat changes. For one per message use `registerDomDecorator` (rebuilt each time) or `dom.inject` (the same element comes back a moment later; dropped when the message
or chat goes). U: `chat_input_tools_left`, `chat_sidebar_right`. N: `chat_header_*`, `chat_top_dock`, `chat_bottom_dock`, `chat_surface_side`, `chat_sidebar_left`, `chat_stream_before / after`,
`chat_empty_state`, `chat_composer_above / below`, `chat_input_tools_right`, `chat_actions`, `chat_toolbar`, `message_header / body_before / body_after / footer / actions / edit_actions / context_menu / swipe_indicators`.
X: landing, sidebar, drawer, editor, world book, loom, regex, settings, modal and palette mounts.

**Sandbox frame** (spindle/sandbox-frame.ts): `sandbox="allow-scripts"`, no origin; `default-src 'none'`, inline script and style, images, fonts and media only as `data:` or `blob:`; no network without
`cors_proxy`, no `eval` without `unsafe_eval`; height at most 4000 px when it sizes itself (the port does not). Messages: anything `postMessage` can copy; errors in handlers are swallowed inside. All used as intended.

**Theme:** CSS variables pass into shadow roots (U); mode as `data-theme-mode` on the root element (private, N); `setting:theme` holds `mode`, accent and so on (N).

## Reasons in CHANGES.md that do not hold

- **"Changing the persona … Lumiverse keeps one selected persona for the account."** Only half. The choice is stored on the chat (`metadata.active_persona_id`, LV `lib/personaSelection.ts:23-60`) and put into the account's
  setting, which the other open tabs then load. So it changes in all of them, but a chat that is opened again gets its own persona back (LV `components/chat/ChatView.tsx:870-917`).
- **The window's 12 pixels, and the pop-up without `ui_panels`: "It is one of Lumiverse's floating widgets."** True, but the port's choice, not a limit: OP-6.
- **"An extension has no browser storage it can rely on."** The page part has `localStorage` like any page, and `inchat/local.ts` uses it. The real reason: the server writes the prompt, so it needs the stories.
- **"A hidden update block quoted as code is hidden too" and "a hidden comment … that never ends hides everything after it".** True for what the page can do. A render hook on the server could avoid both, at the price in part 2; so "we chose not to".
- Already known: the bar's reason (B-8), the darker page (C-10). Not checked again: what the model is sent, multiplayer guests.
