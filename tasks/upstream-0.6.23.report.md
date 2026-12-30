# The port at the original's 0.6.23 (`371a62e`)

Port version 0.11.0 (D-60), 30 December, merged into `main` the same day (D-61). It takes 0.6.21, 0.6.22 and 0.6.23 at once.

**New for players:** see `CHANGELOG.md`: blood, Stamina and Mana by a scale, notices only for what is new, canon events from the lorebook, seeds that can be opened and edited.

**What needed work:** the canon events. The original asks SillyTavern for the lorebooks and gives no events, without a word, where nobody answers. The backend answers now (`src/backend/lore.ts`), and forgets a book when Lumiverse says that it was changed. Three patches for the Preset page. The account of every part is in `tasks/upstream-0.6.23.md`.

**What differs:** the lists of your own presets and writing styles are Dev mode's and left out. The beating wound (D-58) is set aside on the branch `beating-wound`.

**Checks** on `b622472`: the full run passed (three browsers, real Lumiverse at the pinned commit). After it a permission's reason in the drawer and records were changed, and the full run passed again on `5a218ae`.

**Review** (the verifier): four concerns. Three were texts, mended. The fourth, that reading very large lorebooks might take longer than the 30 seconds Lumiverse gives, was measured in a real Lumiverse: 24 books with 48,000 entries cost 0.4 s in a chat's first reply and nothing after it; 5 books with 5,000 entries cost nothing that shows.

**Open:** two arc entries with equally long matching keys can resolve to another arc than in SillyTavern, as Lumiverse lists entries in another order. A preview in a group in which nobody has spoken reads no card's book.

**Not tested:** a real phone; real Safari; how well a model follows the canon list.

**Where the steps failed:** `scripts/upstream.sh` said "by hand: nothing" for all three versions, though `native-arc-lore.js` was new and needed the host. Part 2 of the report (new files) is where it shows; read what a new `native-*.js` asks of its host, also when a tracker imports it. The pinned contracts are in the same commit as the work, not in one of their own.
