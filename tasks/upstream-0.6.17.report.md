# The port at the original's 0.6.17 (`976a8d9`)

Port version 0.7.0 (D-47).

**New for players:** see `CHANGELOG.md`. Only Fame & Infamy changed.

**What needed work:** nothing in `src/`. The account of every part is in `tasks/upstream-0.6.17.md`. New is a test that plays joined groups through the port.

**Scope** (`tasks/scope/upstream-0.6.17.txt`): 8 areas, the same four lines of the Fame instruction in every prompt.

**Checks:** the full run on `cfeb261` passed (three browsers, real Lumiverse), and the seams. After it only a test and documents changed; `check.sh` passed on `2a6e85f`. A screenshot of the chat page timed out once in a first quick run and in none of the two after it.

**Review** (`tasks/task-18.verify.txt`): 2 small concerns, then 1 more about a sentence of `CHANGELOG.md`; all mended.

**Still in the original, so also here:** what does not fit on a phone and Quick access closing there (its issue 6). Its pull request 5 (Bonds) is open, so our own fix stays.

**Not tested:** a real model's replies to the new instructions; a real phone; real Safari.

**Procedure:** the count of script files in `CHANGES.md` had been forgotten at 0.6.0; put right now.
