# The port at the original's 0.6.8 (`6d8aa3e`, with 0.6.7 in it)

Port version 0.5.0. Taken one version after the other, as `docs/UPDATING.md` says; step 8 was done once, for both together.

**New for players:** see `CHANGELOG.md`.

**What needed work**
- 0.6.7: the notice of a new title in `src/frontend/inchat/character-bar.ts`, in one part with the Character State bar.
- 0.6.8: where the focus goes after "Use the Radiance Within preset" (`buttons.ts`), and the pinned instructions.
- One difference less in `CHANGES.md`: the Character State tab during Regenerate is now the same in both.
- No patch had to be mended, no new permission, no new saved field.

**Scope** (`tasks/scope/upstream-0.6.8.txt`): 12 areas, all the original's: eight prompts (the new instructions), World State ("Conditions" instead of "Your condition") and Bonds (one hint is a line longer).

**Still in the original, so also here:** Quick access may close at once on a phone with the keyboard open.

**Not tested:** a reply of a real model to the new instructions; a real phone; real Safari.

**Procedure:** nothing failed. `check-scope.sh --base main` compares with the commit before step 2.
