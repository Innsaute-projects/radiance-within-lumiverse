# The port at the original's 0.6.20 (`cccee15`)

Port version 0.10.0 (D-56), 28 December.

**New for players:** see `CHANGELOG.md`: the right note for a wound. The look of the notices is the one the port had since 0.9.3; the original merged it as its pull request 7.

**What needed work:** our own style sheet, pictures and three patches are gone. One patch turns the original's `#chat .last_mes` into what the shadow root has, and a test in `tests/workspace/build.test.ts` fails if such a rule is left over. The account of every part is in `tasks/upstream-0.6.20.md`.

**Scope** (`tasks/scope/upstream-0.6.20.txt`): 2 areas, both the Body State page. No pinned prompt or saved field changed.

**Checks** on `ddca744`: the full run passed (three browsers, real Lumiverse), and the seams. After it only records changed.

**Review** (the verifier): three small concerns, all about the records, all mended.

**Not tested:** a real phone; real Safari.
