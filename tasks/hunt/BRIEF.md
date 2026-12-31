# Brief for the bug hunt (D-65)

The question: does the model always get what it should, and does what it gets follow every change? Pages and looks are not part of it.
You find and prove. You fix nothing: no edit in `src/`, `upstream/`, `dist/`, existing tests or `lab/` outside `lab/hunt/`.

## Read first
`CLAUDE.md`; `docs/ARCHITECTURE.md`; `CHANGES.md`, above all "What the model is sent"; `docs/UPSTREAM-BUGS.md`; `src/backend/`, `src/compat/`, `src/core/core.ts`. In `tasks/review-A.md`,
"Checked and found right" says what a review on 26 December covered; the port was at the original's 0.6.3 then and is at 0.6.23 now, so it is a hint where to look, not proof.

## What counts
- **A bug:** the port does something else than the original would, and `CHANGES.md` does not say so; or something is lost, stale, doubled, told to the wrong chat or user, or leaks (a secret of the Notebook or Planted Seeds in a request that should not have it).
- **Not a bug:** everything `CHANGES.md` lists. Also known: two arc entries with equally long matching keys can resolve to another arc than in SillyTavern; a preview in a group in which nobody has spoken reads no card's book.
- **The original's own bug:** `upstream/` alone does it too. Goes under its own heading, short: where, how to see it. No long search.
- **Lumiverse's own bug:** the same, under a heading of its own, with the file in its source (`~/.cache/radiance-within-lumiverse/lumiverse-d59e1369`).

## Proof
A suspicion from reading is not a finding. Run it: in the make-believe host (`tests/engine/harness.ts`, `fake-spindle.ts`) or in a lab. The make-believe host can be wrong itself:
what only shows there is checked against Lumiverse's source or in a lab. Before you write a finding down, try once to prove yourself wrong: is it in `CHANGES.md`, would the original do the same, is it your script?
Repros go in `tasks/hunt/repro/<ID>.ts`, run with `scripts/bun.sh`, exit 1 while the bug is there and say in one line what they saw. They use made-up stories only.

## The user's chat
`~/.cache/radiance-within-lumiverse/hunt/real-chat/chat.json`: 27 messages, 11 with several swipes. It is private and this repository is public.
No text, name or detail of it goes into any file of the repository, a commit, a report or an answer; say "message 6, swipe 1". Do not print its story; print lengths, counts and which lines differ by their kind.
`lab/hunt/import-chat.ts` puts it into a lab. It has no wound, spell or rival yet: play such replies after it.
It is deleted when the hunt is over (user): make no copies outside your lab, reset your lab when you are done (`lab.ts down`, `reset`), and name any other place where its text ended up.

## Labs
Real Lumiverse, fake model: `lab/README.md`. Use only your own `LAB_NAME` and ports, given in your prompt, on every command. Set the lab up with `lab.ts up`, `seed`, `install`; stop it with `down` when you are done.
Never touch the user's own Lumiverse or any other server, never kill a process you did not start, and no paid model calls. `scripts/check.sh` is not yours to run.
Keep each script to about a minute; run independent parts side by side, at most three processes. Wait with events or `scripts/wait-ready.sh`, never with a long `sleep`.

## Helpers
You may start helper agents wherever they save you work (user). Pass on the rules above that touch them, and check what they report yourself before it becomes a finding.

## Report: `tasks/hunt/<your area>.md`, written as you go
One entry per finding, most serious first:
`### <ID> · <what goes wrong, in plain words>` then **How bad** (who notices, how often), **Where** (file and function), **Repro**, **Seen / expected**, **Cause** (only if known; say when it is a guess), **Fix idea** (one or two lines).
Then `## The original's own`, `## Lumiverse's own`, `## Checked and found right` (what you ran, with numbers) and `## Not looked at`. An empty list of findings is a fine result if the last two are honest.
Commit your report and repros on your branch (`git add tasks/hunt lab/hunt`), nothing else. Answer with at most 15 lines: the findings by ID with one line each, and what you did not get to.
