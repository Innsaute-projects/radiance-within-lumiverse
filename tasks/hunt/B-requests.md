# Hunter B: what is sent

Real Lumiverse d59e1369 with the fake model, port 0.11.0. Lab `hunt-b` on 7890/7891. Every number below was measured there; what an earlier run
measured in another hunter's lab by mistake was thrown away and measured again.

"The core" is the port's own `createCore`, built anew in the script from what the page was last told. It shares its code with the port, so it finds what
is stale, doubled, misplaced or told of the wrong moment, but not a fault in the trackers themselves.

## Findings

### B-H1 · With a Context Size set, the request can be larger than it
**How bad:** the one that matters. Only for players who set Context Size in the preset (it is empty as shipped), and only while the history is cut. The
instruction is large: 26,000 to 28,000 characters in made-up chats, 41,000 to 43,000 in the user's (7,000 and 10,000 tokens at Lumiverse's estimate of
4 characters each). A model whose real limit that is refuses the request, or its server cuts off the beginning, which is our preset.
It is partly made up for: hidden blocks are counted by Lumiverse and taken out afterwards. In the user's chat that is about 1,900 characters a reply, so
some 20 replies with blocks in the history cancel it out. With fewer (a tight limit, short blocks) it is too large, with more it is too small.
**Where:** `src/backend/chat-session.ts`, `ChatSession.write`: the instruction is added and nothing is counted. Lumiverse cuts before the interceptor
(`prompt-assembly.service.ts`, `clipToContextBudget`) and not again after it (`generate.service.ts`, `runPromptPipeline`).
**Repro:** `tasks/hunt/repro/B-H1.ts [context size]`
**Seen / expected:** size 80,000 with 1,000 for the answer: about 83,200 tokens sent, 76,200 without the instruction. Size 70,000: 73,800. Expected: at most
79,000 and 69,000. When the whole chat fits (size 100,000) nothing is wrong.
**In the original:** SillyTavern counts what extensions put into the chat before it fills up with history. From knowledge of its code, not run or looked up here.
`CHANGES.md` has only the other half ("Old hidden blocks still count when Lumiverse decides how much history fits").
**Fix idea:** in the interceptor, when the preset has a Context Size: count what goes out (`spindle.tokens.countMessages`) and leave out the oldest
`__isChatHistory` messages until it fits. The size and the answer's length are in the preset (`parameters.samplerOverrides`). Otherwise a line in `CHANGES.md`.

### B-H2 · Lumiverse's "HTML tags" context filter breaks our clean-up of older replies
**How bad:** small. The filter is off unless the player switches it on (Prompt panel). Then every older reply (beyond its "keep depth", 3) is sent with an empty
comment at its end, `<!--` and `-->`, which a model may copy. Rarely worse: when a reply's Notebook block was never closed, the filter takes away
its opening tag, and the secret goes out in Impersonate too, where it is otherwise taken out.
**Where:** the filter (`utils/content-sanitizer.ts`, `stripHtmlFormattingTags`) runs before the interceptor. `strip` in `src/backend/prompt.ts` only looks at texts
that still have one of our closing tags, `withoutSecretBlocks` only at those with an opening one.
**Repro:** `tasks/hunt/repro/B-H2.ts`
**Seen / expected:** filter on: 4 replies with comment marks, secret in Impersonate. Filter off: 0 and no secret.
**Fix idea:** as in B-H4, or at least take an empty comment out of any history message.

### B-H3 · "Edit and send" can tell the model of what comes later in the chat
**How bad:** rare. All of this has to come together: Lumiverse's option to branch on "edit and send" is off, the edited message is directly followed by another message of
the player, and replies follow after that. The reply is then told the state at the end of the chat, with a history that ends at the edited message.
**Where:** `src/backend/chat-session.ts`, `ChatSession.prompt`: for such a generation Lumiverse names no target message, so `length` is the whole chat.
**Repro:** `tasks/hunt/repro/B-H3.ts`
**Seen / expected:** history ends after reply 1, instruction says Place 3; expected Place 1. In a branch, and with a reply directly after the edited message, it is right.
**Fix idea:** the interceptor's messages carry `sourceIndexInChat`: for `normal` without a target, end the story at the newest history message.

### B-H4 · A hidden block can stay in the history when the reply has an unclosed `<font>` tag
**How bad:** rare. The model has to write its block bare at the very end (no comment around it) and leave a color tag open whose text is not in quotes. Then
that one old block is sent with every later request. Nothing secret comes out that the story model does not know.
**Where:** Lumiverse closes open font tags in the history (`utils/format-healing.ts`, `closeUnterminatedFontTags`) and puts `</font>` behind the block; upstream's
filter takes a bare block only at the very end.
**Repro:** `tasks/hunt/repro/B-H4.ts`
**Seen / expected:** the whole `<World_Update>` is sent; upstream's filter on the stored text leaves none of it.
**Fix idea:** B-H2 and B-H4 have one cause: the text is changed before we see it. One way out for both, a guess and not tried: where the filter finds blocks in the *stored* text
(`sourceMessageId`), take those pieces out of the sent text too.

### B-H5 · In a group, the prompt preview for one member is written for the member who spoke last
**How bad:** small, only the preview; the request itself is right. `{{char}}` in a custom block names the wrong member. By reading, not run: the card's lorebooks for
Planted Seeds follow the same choice.
**Where:** `ChatSession.prompt`: `speaker` falls back to the last one, as Lumiverse does not tell an interceptor whom a preview is for.
**Repro:** `tasks/hunt/repro/B-H5.ts`
**Seen / expected:** preview for Mira speaks of Bram; the real request speaks of Mira.
**Fix idea:** a line in `CHANGES.md` beside the known one about a group in which nobody has spoken.

## The original's own

- **A reply that names one of the tags in its prose loses its updates.** `ui/reply-blocks.js`, `locateHiddenBlocks`: with `She wrote <World_Update> on the wall.` before the
  real block, or `<think>I will write <World_Update> soon.</think>`, the search pairs the first tag with the end of the real block and finds nothing. To see it: call it with
  such a text, it gives null. The history is still cleaned. Run on the function, not in SillyTavern.
- **A block that was never closed stays in the history of story requests** (`history-filter.js`, `stripHiddenHistory`), a Notebook one too. Impersonate takes the secret out. Run.
- **A reply above 100,000 characters keeps its blocks** (`MAX_TEXT`). Run.

## Lumiverse's own

- **A lorebook entry "at depth 4" does not stand 4 messages up in the chat but 4 messages before the end of the whole request**
  (`prompt-assembly.service.ts`, "Position 4 (depth-based)": `result.length - depthEntry.depth`). Our presets have five blocks after the chat, so entries at depth 1 and 4 land between
  those blocks, behind our instruction. In SillyTavern they stand in the chat. Worth telling players or Lumiverse. Run.
- **An open `{{` in a stored message cuts off the rest of it in the request** (macros in the history). Run: `Odd 14 {{ and on.` is sent as `Odd 14 `.
- **Prompt post-processing "merge", "semi" and "strict" drop a picture** when its message is merged with a neighbour (`generate.service.ts`, `applyPostProcessing` keeps text only). Read, not run.

## Checked and found right

Scripts in `lab/hunt/b-*.ts`. Each request was checked whole: the instruction there once, word for word what the core says for that moment, in its role, right after the last
message; no hidden block or secret elsewhere; every section of the preset once and in order (upstream's own check).

- **`b-kinds.ts`, 704 checks for each of the three presets, none failed.** First reply, normal, swipe, regenerate, Continue, the Regenerate button (Lumiverse deletes and asks anew), an
  empty send, Impersonate (draft, draft with words, kept, one-liner), preview, a swipe of an earlier reply by its id, a branch. With a spell, a rival, a bounty, a
  secret, a seed, a wound and a custom block. The page itself offers a new swipe only on the last reply; by the API Lumiverse leaves the later messages in the history.
- **The user's chat, `b-real.ts`: 36 requests, 3,648 checks, none failed.** All 27 messages, 11 replies turned to another swipe and back, then a wound, spell, rival, bounty, fame, secret, seed
  and custom block played after it, and 9 branches. Each history message was compared with what upstream's filter leaves of the stored one.
- **`b-group.ts`, 306 checks, none failed:** three members, two in a row, swipe, regenerate, Continue, Impersonate. Each is told for the member whose turn it is.
- **`b-settings.ts`, 22 settings:** "Use system prompt" off (the instruction goes as `user`), squashing, both kinds of names, prefill, Continue prefill, "Start reply with", reasoning not kept, author's note at
  depth 0 and 1, a wish with Regenerate in both places, message limit, all four post-processings, "one user message". Only the HTML filter (B-H2) was wrong. Of its 7 failed checks 5 are the script's: merged text is
  not equal to the instruction alone; the checks made for those modes passed. One is a context size of 24,000, below the preset itself (about 54,000 tokens): Lumiverse then drops the whole
  history, the player's message too, and the instruction stands last.
- **`b-lore.ts`, 22 checks:** entries at every place and depth and in every role, entries that only hidden blocks name stay asleep (plain, at a depth, whole word, regex), a preset block at depth 0
  and one appended to the last reply, two prompt regexes, macros in custom blocks (also unknown ones and an open `{{`).
- **`b-odd.ts`, 26 odd messages:** unclosed, doubled, in a code fence, CRLF, in the middle, bare, in an envelope, small letters, with macros, only a block, thinking, very long, hidden, a system
  note, pictures with and without text, an empty message with a picture. 5 checks failed: two are the unclosed blocks above, two are Lumiverse's changes to the text (a closed font tag, the open `{{`), one is a picture without words that the script took for empty.
- **`b-choice.ts`, 134 checks, none failed:** a profile's switches, another preset bound to the chat (no instruction; Impersonate without the secret), back on ours, two chats at once, a picture sent last.
- **`b-edit-send.ts`:** edit and send in a branch and in place; only B-H3 failed.

## Not looked at

- **A real second extension** that adds or rewrites messages. By reading: marks survive only where it keeps `sourceMessageId`.
- Council, Lumiverse's memory and cortex summaries in the history, multiplayer, temporary chats, tool calls, web search.
- The profile checked was one bound to a chat, not to a character, persona or connection. The settings, odd messages and lorebooks were run with the default preset only.
- `match` settings of the lorebook scan beyond `lab/lore-fuzz.ts`, which I did not run.
- Real tokenizers and real providers: tokens are Lumiverse's rough estimate, as the fake model has none.
- Whether the texts the trackers write are right for a given story: see "The core" above.

For the lab: `openPage().open()` in `lab/page.ts` no longer moves to another chat (the client listens to `chat.active` now); `b-lib.ts` opens a new page instead.
