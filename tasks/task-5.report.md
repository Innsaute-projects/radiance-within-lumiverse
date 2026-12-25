# Task 5: Firefox and WebKit
Approach: `launch()` in `lab/config.ts` picks the browser by `BROWSER`; both browser files use it. Every check ran in Firefox 162 and WebKit 27.2 (Playwright's builds, headless, Linux). Each failure was reproduced on a bare page or measured before it was given a cause.
**Result: no bug of the port and none of the original found in either browser.** WebKit needed nothing from root. It is not Safari: an iPhone or a Mac was not tested.

Built
- `scripts/setup.sh`: Playwright's Firefox and WebKit into `$RW_TOOLS/browsers`.
- `scripts/check.sh --browsers`: both browser files in all three, one browser after the other; also with `--e2e` or paths. About 6 minutes with everything else.
- `scripts/check.sh --e2e`: `groups.ts`, then `two-users.ts`, in one fresh lab. Never more than three labs: the fourth job takes the first lab that is free, so the ports stay 7870 to 7875. This job may take 25 minutes; it took 4.4.
- A PASS shows `known:`, `exception:` and the drawer's `note` lines.

Exceptions, WebKit only, each printed
1. Pages are compared without their spaces: its `innerText` drops the space where a line wraps before an inline box (seen on a bare page).
2. Download names have `_` for a space (bare page).
3. In the chat page's checks a pause also waits for the next frame: under load one came after 362 and 723 ms, and the bar was right straight after it.
Look, by a helper and me on screenshots: one difference that is not a font or a hover. `backdrop-filter` is not painted in the Firefox and WebKit test builds, also on a bare page, so chat text shines faintly through the Quick access menu. The rule is upstream's; a normal Firefox or Safari was not looked at.

Tests changed (what Chrome is expected to do is the same)
- `tests/workspace/browser.ts`, "another preset is chosen elsewhere": a race of the test. Its make-believe Lumiverse confirmed the restored preset up to 150 ms late, after "Default" was chosen. Seen in WebKit and Firefox.
- `groups.ts`, `two-users.ts` (task 4's; main allowed it): one second try at the drawer tab, with a `note` (D-9; `real.ts` stays without). In "Lumiverse restarts under both", our extension's "Runtime exited (… SIGTERM)" does not count from the moment the script stops Lumiverse until 12 s after it is back.

Checks: `check.sh --browsers` PASS (22 groups, final code). `--e2e`: all four groups passed (groups and two-users 24 checks, T4-1 `known:` twice, no second try at the drawer needed), in a `--browsers --e2e` run whose only failure was the test race above. Only that check's one line changed since, so `--e2e` was not run again.
Scope: `check-scope --base b0d1b2d` UNCHANGED (nothing in `src/`). Against the tag `baseline` it shows batch 1's areas, since the tag stands before that merge.
Assumption: a wrong `BROWSER` fails only when a browser is started, since other programs use that name too.
For main: `docs/NEXT.md` items 1 and 2, `README.md` (`--browsers`), `lab/README.md` (what `--e2e` plays) are not updated. `--browsers --e2e` takes longer than the 10 minutes a foreground command may run.

## Keepalive:
Four waits; no id or log lost, no TICK seen.
- FAILED came twice, rightly (check.sh had ended with FAIL).
- **Two waits at once are unclear.** I had a `run` and an `until` open and parked on the `run`. Its end woke me; the `until`, whose answer I had already read, then woke me out of my next park, on another id. Harmless, but the skill does not say that a park wakes for any open wait, nor how to drop one.
- The `[handback-send-enforce]` line came with 3 of 4 wakes, as known; I carried on.
