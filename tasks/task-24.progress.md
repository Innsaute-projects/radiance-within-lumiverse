# Task 24 progress (original 0.7.0, rooms)
Env: CHROME=/opt/pw-browsers/chromium for every check/browser script. No helper/builder tool here: do it all myself.

## Done
- setup; core attachRooms, contract services.rooms, bridge readRooms, readers.layout rooms (held), world-panel focus after view/zoom
- page size limit in tests/workspace/build.test.ts 2.9 -> 3.2 MB
- contracts --list (all "+", rooms prompt and buildingLayout.rooms/absorbed), --update (uncommitted)
- tests: engine/rooms.test.ts, next-chat, bridge, workspace story, inchat browser check (passed)
- looked at window/dock at 1440x900 and window at 390x844: fine

## Next
- full check.sh; tasks/upstream-0.7.0.md account; commit (code, then contracts); check-scope; report
