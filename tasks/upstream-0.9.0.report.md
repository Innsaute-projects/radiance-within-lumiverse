# The port at the original's 0.9.0 (`0c4da29`), with its 0.8.0 and 0.8.1

Port version 0.16.0 (D-72), 1 January, cloud session, pushed to `main` (D-73): task 26, built by a task-owner. Built as `393d1fa`; after it came only tests and notes.

**New for players:** see `CHANGELOG.md`: phones and tablets, the story's own date and time, the chat above every record, the Family Tree.

**What needed work:** the phone rules of 0.9.0. The original lays its windows over SillyTavern's page; here Lumiverse's widget, its pop-up and the workspace's dialog fill the screen, by the original's sizes (`FULL_SCREEN`), and the back gesture closes them. One new patch takes out the rule of `host.css` that would break the window inside the widget. 0.8.0 and 0.8.1 run as the original's own code. The account of every part: `tasks/upstream-0.9.0.md`.

**What differs from the original:** opened from Lumiverse's drawer on a phone, World State is a pop-up (`CHANGES.md`). For the owner to look at: the full-screen World State in a small window on a computer, the original's rule (`docs/NEXT.md`, 6).

**Checks.** The full run on `393d1fa` (three browsers, real Lumiverse at the pinned commit) passed but for two checks, both faults of the tests: Firefox measures a button of 40 pixels as 39.9999993, and a save was read before the frame's message had arrived (WebKit, on a busy machine; alone it passed 6 of 6). Mended in `8239c25`; then everything passed in the three browsers. The real Lumiverse was not run again, as nothing but tests and notes had changed; it and `scripts/check-seams.sh` passed on `393d1fa`. Scope: 32 areas, all explained by the original's changelog. One limit was raised: the workspace page may be 3.4 MB (it has 3.22).

**Review** (the verifier on Opus, `tasks/task-26.verify.txt`): four faults of the port on phones, all mended with a check each: a hidden window that swallowed the back gesture, none at a large UI scale, the drawer's pop-up that did not follow a turned phone, Quick access above the screen's edge. What is left of the second is the original's own (`docs/UPSTREAM-BUGS.md`, 13).

**Bugs of the original found in the three rounds:** `docs/UPSTREAM-BUGS.md`, 11 to 13.

**Not tested:** a real phone, above all its back gesture; real Safari; how well a model follows the new lines.

**Where the steps failed you:** nowhere. That a full run can fail for the tests alone is worth a look at the numbers before a second try: one of the two failed every time.
