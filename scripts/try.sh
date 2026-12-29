#!/usr/bin/env bash
# A Lumiverse to look at the trackers by hand, with a model that repeats what you write (lab/try/README.md).
#   scripts/try.sh         starts it, with this checkout's dist/ in it, and says where it is
#   scripts/try.sh new     the same, with a fresh chat
#   scripts/try.sh down    stops it; the chats stay for the next time
#   scripts/try.sh reset   stops it and deletes its chats
. "$(dirname "${BASH_SOURCE[0]}")/env.sh"; need_setup
set -e; cd "$ROOT"
export LAB_NAME=try LAB_PORT="${LAB_PORT:-7880}" LAB_FAKE_PORT="${LAB_FAKE_PORT:-7881}" LAB_PASSWORD=radiance
case "${1:-up}" in
  up|new) bun lab/lab.ts up; bun lab/lab.ts seed >/dev/null; bun lab/lab.ts install; bun lab/try/setup.ts "$@";;
  down|reset) bun lab/lab.ts "$1"; echo "Stopped.";;
  *) echo "scripts/try.sh [up | new | down | reset]" >&2; exit 2;;
esac
