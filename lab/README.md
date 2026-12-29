# Lab

A real Lumiverse with a scripted fake model: one commit of its `staging` branch, which is what most people run (`lab/lumiverse.json`; `scripts/newest-lumiverse.sh` moves it to the newest). It listens on 127.0.0.1 only. Everything generated is under `~/.cache/radiance-within-lumiverse` (`RW_TOOLS`; the lab itself in `lab/`, or `LAB_HOME`), nothing in the repo.

```sh
scripts/setup.sh          # once: bun 1.5.0, playwright, the Lumiverse source
B=scripts/bun.sh          # the pinned bun
$B lab/lab.ts up          # first time: copy of Lumiverse, deps, frontend build. Then ~2 s
$B lab/lab.ts seed        # fake-model connection, Mira, persona Kai, world book keyed "Tomas", a chat
bun run build             # your extension
$B lab/lab.ts install     # [dir] [--fresh]: copy spindle.json + dist, import-local, grant, enable
$B lab/smoke.ts           # [--tab "<drawer tab title>"] [--expect-system <text>]; shots in ~/.cache/radiance-within-lumiverse/shots/lab
$B lab/lab.ts down        # reset: down + delete all lab data. status, uninstall <identifier>
```

Tests use `lab/api.ts` (`connectLab`, `send`, `regenerate`, `swipe`, `continue`, `stop`, `edit`, `branch`, `script`, `lastRequest`); run them with bun. Use `lab.newChat()` per test, one test at a time: the reply queue is shared. Logs: `~/.cache/radiance-within-lumiverse/lab/logs/` (extension `spindle.log` lines land in `lumiverse.log`). The owner account is in `~/.cache/radiance-within-lumiverse/lab/account.json`.

Fake model (port 7861): `POST /script {replies:[string | {text, reasoning, delayMs, chunkSize, cut:{at, mode:'length'|'drop'}, status}], replace}`, `GET /requests`; `DELETE` clears either. With an empty queue it answers with a story reply that carries hidden blocks.

`install` needs a built `dist/` with no npm runtime dependencies. It re-imports each time (so Lumiverse's safety scan runs) and keeps `spindle.storage`; `--fresh` drops it. User storage and message metadata survive either way; `reset` clears them.

`LAB_NAME=x LAB_PORT=7880 LAB_FAKE_PORT=7881` before any command gives a second lab beside the usual one, with its own data. `scripts/check.sh --e2e` uses three of them, fresh each time, on ports 7870 to 7875.

`tests/e2e/full.ts` needs the preset selected: `tests/inchat/real.ts <shots> 'the preset, from the drawer'` does that through the page.

`scripts/try.sh` starts a lab to look at the trackers by hand, with a model that repeats what you write: `lab/try/README.md`.

`lab/lore-fuzz.ts [rounds] [seed]` compares `src/backend/world-info.ts` with Lumiverse's own lorebook scan on made-up lorebooks; it needs the Lumiverse source, not a running lab. `lab/page.ts` opens the extension's client on the event socket without a browser. `lab/review/` holds the scripts of an independent review: `slow.ts <bytes per second> <messages> [seconds]` for a long chat on a slow line, `big.ts` for the largest workspace upstream allows, `disk.ts` for a full disk.
