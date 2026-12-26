# Moving the port to a newer original

For whoever does it, a person or an agent. The aim never changes: the port behaves exactly like the original, and what Lumiverse
makes different stands in `CHANGES.md`. Work on a branch or in a worktree. Pushing needs the owner's word.

**1. Look.** `scripts/setup.sh`, then `scripts/upstream.sh` lists the versions after ours. A version that changes files of
part 1 (below) is taken by itself; those that do not can go together with the one after them. Read the original's changelog entry of each.

**2. Put it in.** `scripts/upstream.sh <commit>`. It replaces `upstream/`, puts the number into the documents that name it, and
writes `tasks/upstream-<version>.md`. Commit this by itself, so that the rest of the work can be read as a change.

**3. See what breaks.** `scripts/check.sh`. Expected are:

| Fails | Means | Do |
|---|---|---|
| the build, "matched 0 times" | a patched text moved or changed | read the new text, mend the patch in `scripts/patches.ts` |
| `unit-patches`, "no page speaks of SillyTavern" | a new sentence names it | a patch, when a player of the port can see it; otherwise a line in the test's list that says why not |
| `unit-contracts` | the prompt, the saved fields or the presets changed | compare each line with the original's diff. Only what comes from there may be pinned: `scripts/bun.sh tests/contracts/contracts.ts --update` |
| anything else | the port relied on something that changed | find the cause; never weaken the test |

**4. Account for the report, part by part.** No test notices what is missing here. For every changed line write down in
`tasks/upstream-<version>.md` what became of it: *taken as it is*, *ported to <file>*, or *left out, because*.

- Part 1, the files written again by hand. Their counterparts: `index.js` in `src/core/`, `src/backend/` and `src/frontend/index.ts`,
  and what it hands to the workspace in `src/workspace/bridge.ts` and `src/frontend/workspace-window.ts`;
  `host-buttons.js` in `src/frontend/inchat/`; `host-character-state.js` in `character-bar.ts`; `host-dock.js` in `dock.ts`;
  `release-runtime.js` in `src/backend/preset.ts` and `user-session.ts`; `host.css` in the style sheets of `inchat/` and `megumin.ts`.
- Part 2, new files. One that a page or a tracker imports comes along by itself. One that only `index.js` imports needs a counterpart,
  and no test reads its sentences: look for SillyTavern and the browser's storage in them yourself. The original's own tests of it
  (`upstream/dev/host-tests`) show what the port's test has to show.
- Part 4, sentences. Also ones that speak of files, settings or places that Lumiverse does not have.
- Part 5, what the workspace asks of its host: every new member needs an answer in `src/workspace/bridge.ts`, or a reason why
  the page does well without it (a missing one must hide its button, not break it).
- Part 6, presets: they are converted by the build. A new preset file needs its name in the list the Preset page shows.

**5. Stop and ask the owner** when a new feature needs something Lumiverse does not offer, a new permission, a change to the
Contracts in `plan.md`, or a choice that players would notice. Small differences that Lumiverse forces go into `CHANGES.md`.

**6. Build what is missing**, each part with a test (a real feature gets a short written design first, as `tasks/next-chat.md`), and let somebody who did not write it review it.

**7. Check.** `scripts/check.sh --browsers --e2e` (about twelve minutes; a failing drawer tab alone is Lumiverse's, `docs/NEXT.md`,
item 1), `scripts/check-seams.sh`, and `scripts/check-scope.sh --label upstream-<version>`: every changed area has to be one the
original's changelog explains.

**8. Write it up.** `CHANGELOG.md` (what players notice), `CHANGES.md` (new differences; `scripts/bun.sh scripts/used.ts` counts its numbers and names the
files for its tables), a new version
in `package.json` and `spindle.json`, `docs/UPSTREAM-BUGS.md` (what the original has mended), `dist/` built and committed.
Move the tag `baseline`. Then report to the owner: what is new, what differs and why, what was not tested. The owner decides
about merging and pushing.
