# Review B: the chat page

Read on the base commit (upstream 0.6.3, hand-written parts still 0.4.2). What tasks 1 to 3 are to add is left out. "Host" is
`~/.cache/radiance-within-lumiverse/lumiverse-source` (1.3.0). Scripts: `/tmp/claude-1000/s/175805990614/scratchpad/review-B/client.ts` (the real
client on a fake host) and `page.ts` (the test page in Chrome).

Kinds: 5 bugs, 4 closer to the original, 2 complexity.

## Findings

### B-1 A finished reply loses its Character State bar while the next one is written. Bug, medium
- Port: `src/frontend/inchat/character-bar.ts:25-28` (`writingIndex`), used at 108 and 116. Original: `host-character-state.js:73-80` (`writing`).
- The port takes the last reply in the chat for the one being written. For a `normal` generation that is wrong: Lumiverse stages an empty
  message, and `ChatMirror.publish` (`src/compat/messages.ts:177`, `isStaged`) leaves it out until its text is saved. So the chat still ends
  with the reply before it.
- Sequences:
  - Send with an empty message box. Lumiverse calls it "a nudge for a fresh reply" (host `InputArea.tsx:1939`), a `normal` generation.
  - A group, when the next member answers.
  - A swipe made in the background (long press or Ctrl on the arrow). Its reply still shows a finished version.
- The bar goes for the whole generation and comes back at its end, and the chat moves twice. The original asks which message is written to
  (`now.messageId === index`) and remembers finished ones.
- Evidence: the first case confirmed by running. The bars go from `--c-c-O` to `--c-c--` and back; the real mirror gives `[a, b]` with `c` staged, and
  `writingIndex` picks `b`. The group and the background swipe are read from code.
- The test "no bar while a reply is written" does not see it: it puts an empty reply into the page's chat, which the backend never sends.
- Direction: tell the page which message is written to. The backend has it (`Running.targetMessageId`); an optional field in `rw:generating` and in
  the snapshot would do. For a background swipe the backend has to keep `backgroundSwipe` too. This touches `src/shared` and review A's area.

### B-2 After a chat switch, the window, the dock and the menu go on showing the old chat until the new one has arrived. Bug, medium
- Port: `src/frontend/client.ts:159-169` (`moved` only asks for a snapshot), `src/frontend/index.ts:86-98`. Original: `index.js:376-383` (`changedOwner`), at once.
- Open World State or the dock in chat A, go to chat B. Until B's snapshot is there (a long chat on a slow line: seconds; no answer: until it comes),
  A's story stands over B. The World State button and Quick access still open A as well, and "Edit" opens the workspace of A: `workspaceScope()` is
  still A's, so a change made then is saved to A. The snapshot then closes it.
- Evidence: the client confirmed by running. The page is on `chat-2`, the core and `workspaceScope()` are still on `chat-1`, and no listener was told
  anything. What the window and the workspace do with that is read from code.
- Direction: the client knows of the move the moment `chat.active` changes. Let it say so, close the window, menu and workspace then, and show the
  dock empty and open nothing for the old scope until the snapshot is in.

### B-3 Taking the extension off the page puts covered secrets back on it. Bug, medium
- Port: `src/frontend/inchat/veil.ts:216-219` (the teardown calls `uncover`). Original: `ui/reply-veil.js:26-43, 70`: it deletes the text from the page, and `dispose` only stops.
- A reply that was cut off inside its hidden block, or with a comment after other text on its line, is covered. When the extension is switched off,
  or reloaded so that its page part is taken down first, the port writes the text back.
- Evidence: confirmed by running. "She smiles." becomes "She smiles. <!-- Tomas is the traitor." the moment `stop()` runs.
- Not all of it can be avoided: without its tag interceptors Lumiverse draws whole blocks outside comments again by itself.
- Direction: at teardown give back only `display` of the boxes, not the text. The boxes must be given back: `reconcileMessageHtml` reuses elements and
  does not know a style it did not set. The text comes right with the next drawing of that message, as in SillyTavern.

### B-4 A theme changed from dark to light (or back) does not reach the dialogue colors. Bug, low
- Port: `client.ts:135-139`: the page's brightness is looked at only when a snapshot arrives. Original: `native-dialogue.js:159-169, 191` (`lightPage`), for every prompt.
- Change Lumiverse's theme in an open chat with Dialogue Colors on: new speakers go on getting colors for the old background, until a snapshot
  happens to come (another chat, persona or preset, a new connection).
- Evidence: read from code. `theme` is not in `WATCHED`.
- Direction: look again when the theme changes. Lumiverse sets `data-theme-mode` on the root element (host `useThemeApplicator.ts:630`) and may fade
  the colors, so measure after that.

### B-5 Every chat switch loads the chat twice, and a switch on one device reloads it on all others. Bug (traffic), low; medium on a slow line. Also simpler
- Port: `client.ts:19` (`activeChatId` in `WATCHED`), 162 (`CHAT_SWITCHED`), 164. No counterpart in the original.
- Lumiverse saves `activeChatId` for the account and sends `SETTINGS_UPDATED` and `CHAT_SWITCHED` to every page of it (host `settings.service.ts:163-164`).
  The page that switched has asked already, because of `chat.active`, and asks again. The second snapshot takes the place of the first, also when that
  is half sent (`user-session.ts`, `evenNow`). A phone that stays in its own chat gets all of that chat again whenever the desktop opens another.
- Evidence: confirmed by running with the host's events. One switch gives `hello chat-2` twice; another device's switch gives a `hello` for the chat that was open anyway.
- Direction: drop `activeChatId` and the `CHAT_SWITCHED` handler. Safe on 1.3.0, the minimum version: `chat.active` needs no permission, tells every
  change on this page, and the hello names its chat, so the backend never reads that setting. Persona and preset stay watched. Lumiverse does not
  enforce the minimum version, so keep the handler only where `ctx.state` is missing, if older hosts matter.

### B-6 The last reply's bar stays open under it while your next reply is written. Closer to the original, low
- Port: `character-bar.ts:93-100`. Original: `host-character-state.js:88-95`.
- In the original the new message is in the chat from its first words, so the bar before it closes then. In the port it closes only when the new reply
  is finished, together with the new bar opening: one large jump at the moment you read the end.
- Evidence: the port confirmed by running (`--c-c-O-` during the whole generation); the original read from code. Not in CHANGES.md.
- Direction: comes with B-1. Once the page knows the message being written, that one counts as the newest.

### B-7 The World State window changes during a reply also when there is no dock. Closer to the original, low
- Port: `src/frontend/inchat/readers.ts:26-55`, `world-frame.ts:99-108`. Original: `host-buttons.js:534-537` (`later`), 805-809 (`replyStarting` returns when the dock is off).
- With "Open in the Background" off, the original's open window keeps saying "Live" and is not redrawn until the reply is finished. The port says
  "Reply in progress" and draws what the reply was told, so on a swipe the changes of the replaced reply go from the window meanwhile.
- Evidence: the label confirmed by running; the original read from code. Not in CHANGES.md.
- Direction: hold only with the dock on, or list it. The port's way is arguably clearer, so this is the user's choice.

### B-8 The Character State bar could stand inside the reply's card. Closer to the original, low
- Port: `character-bar.ts:139-157`. Original: `host-character-state.js:111` (`.mes_block`). CHANGES.md: "Lumiverse's cards take swipes and touches for themselves."
- That reason is weaker than it reads. The card listens with ordinary bubbling listeners (host `useSwipeGesture.ts`), and Lumiverse's own swipe button
  in the card simply stops `touchstart` (`SwipeControls.tsx`). The bar can do the same for touch and pointer events.
- The place exists in both chat styles: the mount `message_footer` (`BubbleMessageDefault.tsx:519`). `ctx.ui.mount` fills only the first one, but
  `ctx.ui.registerDomDecorator({ mount: 'message_footer', render })` is called for each message and again when a row comes back
  (`dom-decorator-service.ts`, `loader.ts:1699`). `replayed`, `inPlace` and `waiting` would then no longer be needed.
- Against it: the published type describes other options (`target`, `decorate`) and I found no page of the developer docs that covers it, so it can
  change without notice. `dom.inject` into the card is no substitute: it finds its place again by counting children, and the card's children vary.
- Evidence: read from code, not tried.
- Direction: leave it where it is unless the user cares about the look; then try the decorator. Either way correct the reason in CHANGES.md: the
  row outside the card is the place that Lumiverse's documented API keeps reliably.

### B-9 Push notifications are missing in CHANGES.md. Closer to the original (documentation), low
- Host `push.service.ts:518`: the notification for a finished reply shows the first 120 characters of its raw text. So a very short reply can show
  hidden lines on a lock screen. Same cause as the row about the message browser and the chat list; no API changes it.
- Evidence: read from code. Direction: add it to that row.

### B-10 The core's own dialogue painter never paints. Complexity, low
- `src/core/view-core.ts:10-13, 50, 156` and `src/core/core.ts:47-50, 219`. Nobody passes `document`: neither `client.ts:129` nor `workspace/boot.ts:107`. So
  `attachDialogue` in the core always gets `noPage`, and `dialogue.refresh()` after messages (156) does nothing. The page paints with a second
  `attachDialogue` in `inchat/dialogue.ts`.
- What can go: `ViewOptions`, `CoreOptions.document`, the call in line 156 and `dialogue` in the core's `refresh()`. Safe because without a page there is nothing
  to paint and `inspect()` of that one is not used. The service itself stays: the workspace asks it for `currentSpeaker()` (`bridge.ts:92`).
- Evidence: read from code (searched all callers in `src/` and `tests/`). In A's area.

### B-11 Two leftovers. Complexity, trivial
- `inchat/drawer.css:16`: `.hint`; nothing has that class.
- `index.ts:87-97`: the comparison of owners also runs for `'context'`. It can never differ there: `view-core.ts:99, 151` says `'chat'` whenever the scope changed. `'chat'` alone is enough.
- Evidence: read from code.

## Bugs in the original

- **"Use the Radiance Within preset" in the World State window takes the focus out of it.** `host-buttons.js:781-788`: `turnOn` always focuses the Quick
  access button. To reproduce: select another preset, open World State, press the button in its note, then press Escape: the window stays open.
  Read from code. The port does not do this.
- **Quick access may close at once on a phone whose keyboard is open.** `host-buttons.js:779, 798`: opening moves the focus to the menu, the keyboard goes,
  and the `resize` that follows closes the menu. To reproduce: Android, tap into the message box, then Quick access. Read from code, not tried
  on a phone. The port has the same code (`buttons.ts:151`), so it is worth a look when the user tries a real phone.

## Checked and found right

Read from code, not run.

- **First paint**: the backend declares `message_tag_interceptor`, so Lumiverse holds a chat back until the interceptors are there (for 5 seconds at most).
  Interceptors and the list's listener are set in one go in `setup`.
- **While a reply streams in**: the observers run before the page is painted; text drawn late by React, HTML islands in shadow roots, rows that come back, and a
  list that is replaced all lead to `cover`. Text is only put back within the same step that covers it again.
- **Swipe and the held window**: Lumiverse stages the empty swipe before it announces the generation, so `hold()` reads the story without the replaced reply, as the original does.
- **Order of `rw:generating`** between the core and `readers.ts`: right also from Impersonate to a story reply and back.
- **Bars** through scrolling, edit, delete, a persona change and a deleted reply that comes back; kept states; focus after a redraw.
- **Escape and other keys**: the window and the menu stop them before Lumiverse's listener on the document, so closing does not stop a reply. Arrow keys in the bar swipe, as in the original.
- **The panel** (`world-panel.ts`): clicks, folds, open cards, tabs, focus and scroll match `drawNative` and `buildWindow`.
- **CHANGES.md, "In the chat"**: the other rows hold. "Full" is Lumiverse's usual width; a comment left open at a line's start is Lumiverse's Markdown; the 12 pixels and the
  phone's full screen come from the floating widget, and only a window confined to the chat view could do without it.
- **Branches for older hosts** (`place.ts`, `use-preset.ts`, `dock.ts`): cheap, and I found nothing in Lumiverse that enforces the minimum version. Not worth removing.

Not looked at: a real phone, Firefox and WebKit, the look in the light theme, two real browser tabs.
