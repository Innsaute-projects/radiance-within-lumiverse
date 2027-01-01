# The port at the original's 0.7.0 (`406c1b9`)

Port version 0.14.0 (D-72), 1 January, made in a cloud session on the branch `claude/vigilant-bardeen-ki7fhc`: task 24, built by a task-owner.

**New for players:** see `CHANGELOG.md`: the Building Layout with rooms that the story describes, the ground around a building, and the rooms in "Continue in a new chat".

**What needed work:** little. The original's `native-rooms.js` stands in the core beside the other trackers; the workspace (`readRooms`) and the layout of the World State window read it (Contracts version 9). The focus stays on the plan's new view and zoom buttons in that window. The account of every part: `tasks/upstream-0.7.0.md`.

**What differs from the original:** nothing new that a player notices.

**Checks.** The full run (three browsers, real Lumiverse at the pinned commit) and `scripts/check-seams.sh` passed on `65b1a47`. Scope: 18 areas, all of the Building Layout: its instruction in the prompts (lines added only), its two saved fields, its page and its tab. One test was changed: the workspace page may be 3.2 MB instead of 2.9, for the original's new drawings; it has 3.17.

**Review** (the verifier, `tasks/task-24.verify.txt`): two concerns, neither a defect. A record's name that a reply repeats outside a comment stays in Lumiverse's memory; the original leaves the same in its own history, as the reader sees it. The page's size: above.

**Not tested:** a real phone; real Safari; how well a model describes rooms (the lab's model is fake).

**Where the steps failed you:** "by hand: index.js" again named the smallest part of the work, as with 0.6.23 to 0.6.25.
