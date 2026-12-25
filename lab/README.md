# Lab

A real Lumiverse 1.3.0 with a scripted fake model, on 127.0.0.1 only. Everything generated is under `/home/claude/lab` (`LAB_HOME`), nothing in the repo.

```sh
B=/home/claude/lab/bun/node_modules/.bin/bun   # any recent bun will run these scripts
$B lab/lab.ts up          # first time: bun 1.5.0 from npm, copy of Lumiverse, deps, frontend build. Then ~2 s
$B lab/lab.ts seed        # fake-model connection, Mira, persona Kai, world book keyed "Tomas", a chat
bun run build             # your extension
$B lab/lab.ts install     # [dir] [--fresh]: copy spindle.json + dist, import-local, grant, enable
$B lab/smoke.ts           # [--tab "<drawer tab title>"] [--expect-system <text>]; shots in /home/claude/shots/lab
$B lab/lab.ts down        # reset: down + delete all lab data. status, uninstall <identifier>
```

Tests use `lab/api.ts` (`connectLab`, `send`, `regenerate`, `swipe`, `continue`, `stop`, `edit`, `branch`, `script`, `lastRequest`); run them with bun. Use `lab.newChat()` per test, one test at a time: the reply queue is shared. Logs: `/home/claude/lab/logs/` (extension `spindle.log` lines land in `lumiverse.log`). The owner account is in `/home/claude/lab/account.json`.

Fake model (port 7861): `POST /script {replies:[string | {text, reasoning, delayMs, chunkSize, cut:{at, mode:'length'|'drop'}, status}], replace}`, `GET /requests`; `DELETE` clears either. With an empty queue it answers with a story reply that carries hidden blocks.

`install` needs a built `dist/` with no npm runtime dependencies. It re-imports each time (so Lumiverse's safety scan runs) and keeps `spindle.storage`; `--fresh` drops it. User storage and message metadata survive either way; `reset` clears them.

`lab/lore-fuzz.ts [rounds] [seed]` compares `src/backend/world-info.ts` with Lumiverse's own lorebook scan on made-up lorebooks; it needs the Lumiverse source, not a running lab. `lab/page.ts` opens the extension's client on the event socket without a browser. `lab/review/` holds the scripts of an independent review: `slow.ts <bytes per second> <messages> [seconds]` for a long chat on a slow line, `big.ts` for the largest workspace upstream allows, `disk.ts` for a full disk.
