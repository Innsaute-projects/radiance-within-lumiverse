# Moving the port to a newer original

For whoever does it, a person or an agent. The aim never changes: the port behaves exactly like the original, and what Lumiverse
makes different stands in `CHANGES.md`. Work on a branch or in a worktree; merging into `main` and pushing need the owner's word.
These steps go before the general rules in `CLAUDE.md` where the two differ (pinned contracts, `dist/`).

**1. Look.** `scripts/setup.sh`, then `scripts/upstream.sh`. It lists the versions after ours, what each changes in the files written
by hand, and the changelog. A version that changes those files is taken by itself; those that do not go together with the one after
them. Do steps 2 to 8 for each, one after the other.

**2. Put it in.** `scripts/upstream.sh <commit>`. It replaces `upstream/`, puts the number into the documents that name it (`CLAUDE.md`
too), and writes `tasks/upstream-<version>.md`. Commit this by itself, so that the rest of the work can be read as a change.

**3. See what breaks.** `scripts/check.sh`. Expected are:

| Fails | Means | Do |
|---|---|---|
| the build, "matched 0 times" | a patched text moved or changed | read the new text, mend the patch in `scripts/patches.ts` |
| `unit-patches`, "no page speaks of SillyTavern" | a new sentence names it | a patch, when a player of the port can see it; otherwise a line in the test's list that says why not |
| `unit-contracts` | the prompt, the saved fields or the presets changed | see below |
| anything else | the port relied on something that changed | find the cause; never weaken the test |

Contracts: `scripts/bun.sh tests/contracts/contracts.ts --list` shows every difference. Find each in the original's diff. What comes
from there needs no approval line: pin it with `--update` and commit that by itself. What does not is a fault of the port.

Every check builds `dist/`. Leave it out of all commits (`git add -A -- . ':!dist'`) until step 8.

**4. Account for the report, part by part.** No test notices what is missing here. For parts 1 to 6 write down in
`tasks/upstream-<version>.md`, for every changed line, what became of it: *taken as it is*, *ported to <file>*, or *left out,
because*. Part 7 is the original's own code, which runs as it is: one line for each file is enough.

- Part 1, the files written again by hand. Their counterparts: `index.js` in `src/core/`, `src/backend/` and `src/frontend/index.ts`,
  and what it hands to the workspace in `src/workspace/bridge.ts` and `src/frontend/workspace-window.ts`;
  `host-buttons.js` in `src/frontend/inchat/`; `host-character-state.js` in `character-bar.ts`; `host-dock.js` in `dock.ts`;
  `ui/reply-veil.js` in `veil.ts`; `native-active-lore.js` in `src/backend/lore.ts`; `next-chat.js` in `src/frontend/next-chat.ts`;
  `release-runtime.js` in `src/backend/preset.ts` and `user-session.ts`; `host.css` in the style sheets of `inchat/` and `megumin.ts`.
- Part 2, new files. One that a page or a tracker imports comes along by itself. But read what it asks of
  its host (`getContext`, `importWorldInfo`): what nobody answers fails without a word (0.6.23, `native-arc-lore.js`). One that only `index.js` imports needs a counterpart,
  and no test reads its sentences: look for SillyTavern and the browser's storage in them yourself. The original's own tests of it
  (`upstream/dev/host-tests`) show what the port's test has to show.
- Parts 4 and 4b, sentences. Also ones that speak of files, settings or places that Lumiverse does not have.
- Part 5, what the workspace asks of its host: every new member, and every new *argument* of an old one, needs an answer in
  `src/workspace/bridge.ts`, or a reason why the page does well without it (a missing one must hide its button, not break it).
- Part 6, presets: they are converted by the build. A new preset file needs its name in the list the Preset page shows.

**5. Stop and ask the owner** when a new feature needs something Lumiverse does not offer, a new permission, a change to the
Contracts in `plan.md`, or a choice that players would notice. Small differences that Lumiverse forces go into `CHANGES.md`.

**6. Build what is missing**, each part with a test. A real feature gets a short written design first, as `tasks/next-chat.md`.

**7. Write it up.** `CHANGELOG.md` (what players notice), `CHANGES.md` (new differences; `scripts/bun.sh scripts/used.ts` counts its
numbers and names the files for its tables), `docs/UPSTREAM-BUGS.md` and `tasks/outside-bugs.md` (what the original has mended).
A new version in `package.json` and `spindle.json`: the middle number goes up by one (0.3.0 to 0.4.0); a repair of the port alone
raises the last one. Then `scripts/bun.sh run build`, and commit with `dist/`.

**8. Check that commit.**

- `scripts/check.sh --browsers --e2e`: twelve minutes or more, and it waits while another check runs, so start it in the background.
  A failing drawer tab alone is Lumiverse's (`docs/NEXT.md`, item 1). `scripts/check-seams.sh`.
- `scripts/check-scope.sh --label upstream-<version> --base <the commit before step 2>`. Every changed area has to be one the
  original's changelog explains. Commit `tasks/scope/`.
- Somebody who did not do the work reviews it: what is missing from step 4, and whether each line there is true.
- Anything mended after this: build, commit and check again.

**9. Report to the owner**, in `tasks/upstream-<version>.report.md` and in short: what is new, what differs and why, what is open,
what was not tested, and where these steps failed you. The owner decides about merging and pushing. After the merge the tag
`baseline` moves to the checked commit, and `HANDOFF.md` is brought up to date.
