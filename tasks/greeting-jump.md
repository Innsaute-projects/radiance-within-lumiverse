# Done: Lumiverse's jump while scrolling back, mended, and a copy for the user to try

Asked for by the user on 28 December. **Both parts are done, and the pull request is merged into Lumiverse's `staging` since 30 December: https://github.com/prolix-oc/Lumiverse/pull/602.** Below "What is known" stands the brief as it was.

## Where it stands

- **Fix:** in `~/lumiverse-contrib`, branch `fix/greeting-button-scroll-jump` from `staging` `327fe94c`, one commit (`9e2305cd`), pushed to the fork (D-53). The worktree is gone; for changes a reviewer asks for, make one from the branch. Text: `~/lumiverse-pr/greeting-jump-body.md`
  (complete). Frontend tests 4444 pass, type check and lint pass. Measured: 5 jumps in 5 crossings before, 0 after.
- **On the user's phone (USB debugging, 28 December):** they could not see the jump in the unfixed copy either. Measured there with real swipes: unfixed 10 jumps of about 37px counted in 12 crossings,
  fixed 0 in 6. It does not come the first time after the chat is opened (row 0 is not measured yet), and a fast flick hides it. Scripts: `~/lumiverse-pr/greeting-jump/phone.sh`, `phone.mjs`; log `phone.log`.
- **Trap:** Lumiverse has a built `frontend/dist` in its repository, so `lab.ts prepare` does not build a copy of a branch. Run `bun run build` in the copy's `frontend/`, or it runs the old code.
- **Review (Opus):** nothing that should stop it. Left as they are: the jump can still come when the character is not in the store at all (rare: opening the chat loads it), and a character
  deleted while its chat is open can come back into lists for a moment (the message box's own loader can do the same).
- **The copies for the user are deleted** and Tailscale's `serve` is off. How it was done: Tailscale on Windows reaches a port of WSL at `http://127.0.0.1:<port>`, so
  `tailscale.exe serve --bg --https=8443 http://127.0.0.1:7896` is enough, with that address in `LAB_ORIGINS` for `lab/lab.ts`. Two copies share one sign-in cookie, as a cookie knows no port.
- **Video:** `~/lumiverse-pr/greeting-jump/greeting-jump.mp4`. Brave blocks screen recording in a private tab (all black): record in a normal one, and cut off the status and address bars.

## What is known

- The fault is Lumiverse's (`docs/UPSTREAM-BUGS.md`, its item 7). Seen in the user's recording: three drops of 44 pixels, each when message #10 comes into
  view. The user's first message has the button "Greetings 4".
- `frontend/src/components/chat/GreetingNav.tsx` keeps its character in a `useState(null)` and sets it in an effect: from the store's `characters` when it is
  there, otherwise by `charactersApi.get`. So each time the row is mounted the button is missing at first, and the row grows when it comes.
- On a touch screen Lumiverse keeps 10 rows above the view (18 near the chat's end and for a moment after some events). So row 0 is mounted when row 10 comes into view.
  A row that was measured before and grows while the reader scrolls up is not made up for (`messageListScrollAdjust.ts`).
- Lab: 5 crossings, 5 jumps of about 36 pixels on Lumiverse 1.3.0, the same 5 without the extension. `staging` (`327fe94c`) has the same `GreetingNav`.

## Part 1: the fix

- In `~/lumiverse-contrib` (its `origin` is Lumiverse, `fork` the user's), a new branch from a freshly fetched `origin/staging`. The checkout stands on
  `fix/stable-extension-tab-icons` (its pull request is open): leave that branch as it is, use a worktree. Read `~/lumiverse-pr/CLAUDE.md` first.
- Direction: the character is known at the first drawing when it was known before. The store's copy can be read while drawing, not in an effect; one that
  was fetched has to outlast the row. Look first how other parts of Lumiverse keep a fetched character. An edited character must still show its new greetings.
- Tests: `GreetingNav.test.tsx` is there already. The new one fails without the fix.
- Measure with `~/lumiverse-pr/greeting-jump/jump.probe.ts` before and after (copy it to `tests/inchat/` of this repository, never commit it there; `alt.probe.ts` gives the lab's
  character two more greetings). Use: `COUNT=30 GREETING=bar bun tests/inchat/jump.probe.ts <label>`, then `JUMP_CHAT=<id>` for the same chat again. It needs a
  chat of 30 messages: near the end of a shorter one row 0 never leaves.
- The text of the pull request goes to `~/lumiverse-pr/greeting-jump-body.md`. **The user posts it**; pushing the branch to the fork needs their word too.

## Part 2: the copy to try

- Lumiverse with the fix, and this extension from `main` (0.9.2), for the user's phone over Tailscale. The user asked for this hosting; only inside their own tailnet
  (`tailscale serve`, never `funnel`).
- The lab can run it: `LAB_LUMIVERSE_SOURCE=<the worktree>` with a `LAB_HOME`, `LAB_NAME` and ports of its own, so that the usual lab stays 1.3.0.
  Best is the user's comparison side by side: the same chat on a copy without the fix, on a second port.
- Tailscale is only on the Windows side: `/mnt/c/Program Files/Tailscale/tailscale.exe`. It has to reach the port inside WSL. Not tried yet.
- Lumiverse refuses pages from an address it does not know: the tailnet address belongs in `TRUSTED_ORIGINS` (`lab/lab.ts` sets only its own address).
- What is in it: made-up data and an account of its own, never the user's chats. A chat of 30 messages whose first one has the button "Greetings".
- Tell the user the address, the account, where to scroll, and how it is switched off. It stays up until they say so; then `serve` is reset, the labs go
  down and the worktree goes.
