# The port at the original's 0.6.19 (`130a4a8`)

Port version 0.9.0 (D-48), made in a cloud session, right after 0.8.0.

**New for players:** see `CHANGELOG.md`. What did not fit on a phone, reported by us as the original's issue 6 and pull request 5.

**What needed work:** Quick access in `src/frontend/inchat/buttons.ts` stays open when only the height changes. Our own fix for the trackers of Bonds is gone from `src/workspace/frame.css`, and its row from `CHANGES.md`: the original has it now. The account of every part is in `tasks/upstream-0.6.19.md`.

**Scope** (`tasks/scope/upstream-0.6.19.txt`): 9 areas, eight of them pages on a phone; on a computer only NPC Relationships. No prompt and no saved text changed. The comparison does not cover what did change on the chat page: Quick access, and three stylesheets of the World State window and the bars.

**Checks:** the full run on `f583dbe` passed, all 49 groups (three browsers, real Lumiverse), and the seams. After it only records changed. New: all 17 pages at 390 pixels are compared with the original's, and Quick access is played through a change of height, in a real Lumiverse too.

**Review** (`tasks/task-20.verify.txt`): 3 small concerns, then 1 more in the mend of the first; all mended, and a last round with none. No new difference that a player notices.

**Not tested:** a real phone; real Safari. On an iPhone Lumiverse lifts the message box without the `resize` that Quick access follows, so the menu may hang above the box once the keyboard is gone. By reading only; it was so before.

**Procedure:** a test is run by its full name when only it is meant. A filter that missed it had called a broken test good; the review found it.
