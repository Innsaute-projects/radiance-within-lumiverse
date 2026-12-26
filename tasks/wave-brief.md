# Wave brief (read fully before starting)

You fix one group of approved findings. Your task entry in `plan.md` names the group, its files and what you share. Your agent rules still apply; this adds what is different in a fix wave.

## Read first
1. Your task entry in `plan.md` and the Contracts (version 4).
2. Your group's design in `tasks/bugs/`, in full. It was written before the wave on slightly older code: line numbers have moved, and earlier waves changed some functions. Where the design and the code no longer fit, keep its intent and say so in the report.
3. `decisions.md`: a decision there overrides a design.
4. The repro of each finding in `tasks/bugs/repro/`.

## Fixing
- Behave exactly like the original (`upstream/`, never edited). Fix each finding at its cause, and everywhere inside your files where the same cause shows up. A fix that needs a file outside your Owns is a question.
- Per finding: its repro passes after the fix. Move it (`git mv`) into the folder your done-check names, fix the imports, and join it to a test file of the same subject where one exists. The other tests the design lists are part of the fix.
- Keep tests small: the fewest steps that show the defect. A test that asserts the old, wrong behaviour of one of your findings is updated in the same change and listed in your report.
- `tests/engine/fake-spindle.ts` behaves like Lumiverse 1.3.0 for chat switches (`chat.active` twice, then the events of the save), reconnects (`{}`, then with `userId`), a restarted extension, `macros.resolve`, `regex_scripts`, profile switches (`blockStates`) and deleted characters. Use those instead of a stand-in of your own in a test.
- The optional fields of contract version 4 are in `src/shared/contract.ts` already; `rw:updated` and the new members of `ViewCore` and `RadianceClient` come with the task that builds them.

## Ask before being creative
Decide ordinary details yourself. Stop and ask about a finding when its fix would go beyond the design or a decision, touch a file outside your Owns, need a frozen item changed, or when the entry turns out to be wrong. Leave it unfixed and carry on with the rest while you wait.

## Checks
- `scripts/check.sh` takes about a minute and a half; with paths, seconds. `--browsers` and `--e2e` take many minutes: only where your done-check says so, and through `park.sh run`.
- The laptop has 8 GB for everything. One heavy run at a time.

## Commit and report
- No `Claude-Session:` line or any other session link in a commit message. `Co-Authored-By` is fine.
- Your usual report, with this at the top, per finding: fixed / question / not a bug, the cause in one line, the files and functions changed, the test that proves it. Then the texts for `CHANGES.md`, `README.md` and `docs/ARCHITECTURE.md`, word for word, and a section `Keepalive:` that says how waiting worked, if you waited.
