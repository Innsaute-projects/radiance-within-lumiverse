# Task 4: groups and two accounts in a real Lumiverse
Approach: two scripts like `tests/e2e/full.ts`, on the real page with the fake model. Groups: turns, swipes, Regenerate and Continue go through Lumiverse's own buttons; every check reads the page and the prompt. Two accounts: every text of one says ALDER, of the other BIRCH; all raw socket messages (each page's, and a listening socket's) are searched after each check for the other's word and ids.

Built: `tests/e2e/groups.ts` (14 checks) and `tests/e2e/two-users.ts` (10 checks). Both select the preset themselves and need only a seeded lab with the extension installed. `two-users.ts` makes a second account per run and restarts the lab's Lumiverse; it takes about 5 minutes.

Checks: both scripts one after the other on a freshly reset lab: `groups.ts` All passed, `two-users.ts` All passed with 1 known. `scripts/check.sh`: PASS. No existing test changed.
Scope: `check-scope` UNCHANGED; only the two new files, nothing in `src/`.

## Bug of the port (reported, not fixed)
**An open page goes stale when only the extension restarts.** Marked `known:` in `two-users.ts`.
- Steps: open a chat with the preset, get a reply. Extensions, restart Radiance Within (`POST /spindle/:id/restart`), leave the page open. Get another reply.
- What happens: the prompt and the saved data are right, but the page gets no bar for that reply, and the bars keep the old numbers. Watched for 30 s and two replies. A reload mends it; by the code so do another chat, another persona or preset, or a save.
- The original: runs in the page, so it cannot happen there.
- Likely place: `src/frontend/client.ts`. It says `rw:hello` on `CONNECTED`, `CHAT_SWITCHED` and `SETTINGS_UPDATED`; the socket stays open here, and the new backend knows no pages, so it sends nothing. The backend could tell all pages that it started (`src/backend/backend.ts`). No task owns `client.ts`.
- Not affected: a restart of all of Lumiverse (tested). By Lumiverse's code an update reloads the extension's page part, so it should not be either; not tested.

## Found nothing wrong
Groups, and two accounts: nothing of one reached the other. That includes asking for the other's chat id and writing to its key.

Limit of Lumiverse: an extension may raise 5 toasts per 10 s for all accounts together (`worker-host-interaction-api.ts`), so a busy account can cost another one a toast. Read in the code, not tested.
Upstream bugs: none found.
Not covered: a requested Body State update is checked up to the prompt, not its receipt; muting, and turning a solo chat into a group.
Assumptions: "somebody's turn chosen by hand" is the member bar; two mentions in one message are tested too. The branch, the lorebook and some turns go through the API, not the page.
For the orchestrator: `check.sh --e2e` does not run these two; they can share one lab, groups first.
Look of the pages: a helper went through 17 screenshots and found nothing wrong with the port's parts.

## Keepalive:
Three waits, each woken once and 4 to 8 s after the job ended; no id or log lost, no TICK seen (the longest wait was 9 minutes).
- `until` 6b2ea61933187173, 22:51:29 to 22:55:56; `run` 6b2eab9c17aa2c2c, 23:15:00 to 23:21:13; `run` 6b2ead2c479b54d5, 23:21:40 to 23:31:05.
- **Contradicting wake:** the one of 6b2eab9c17aa2c2c came with a line of another hook in front: `[handback-send-enforce] Your report has not been delivered. Call SubagentHandback(...) now; the call ends your run`. KEEPALIVE DONE in the same message said to go on. I went on; an agent that obeys the first line stops halfway. The skill mentions this only for TICK, not for DONE.
- Small: the first job had been moved to the background by Claude Code itself, which also tells when it ends, so I heard of that end twice.

## Round 2 (after the review)
1. Two members named in one message: exactly two bars, on those two replies. The older is closed; the newest holds both people, their moods, numbers and the reason.
2. What one deletes: the same search finds that account's edits and character id in its files before the delete, and nothing after. The other account's list of files stays the same.
3. New helper `shows` in `groups.ts` compares the newest bar, the World State window, the World State and Bonds pages and the next prompt. It runs after a swipe, the swipe back, Regenerate, Continue, a member coming in, one leaving, and the next reply. The window stands open during each change. The next prompt is Lumiverse's preview of it; the prompts really sent are still checked at each turn.
4. The known bug counts only in the reported state: the new reply is on the page without a bar, an open bar from before is there, and the older bars are unchanged. Each account's page is judged by itself before the reload. Anything else fails, also when the bug is fixed.
No further bug of the port found. On a freshly reset lab `groups.ts` All passed (14) and `two-users.ts` All passed (10; the one known bug, now said for each account). `scripts/check.sh`: PASS. `check-scope` was not run again: only the two test files changed.
Keepalive: two more `run` waits, both woken once within 7 s: 6b2eb2b62a686316 (23:45:18 to 23:50:00, rightly FAILED: my script had failed) and 6b2eb5ba66a44dd0 (23:58:10 to 00:13:16, no TICK in 15 minutes). Both wakes had the `[handback-send-enforce]` line in front again, so it came with 3 of 5 wakes; I carried on each time.
