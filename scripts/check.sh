#!/usr/bin/env bash
# The behaviour gate. PASS means nothing is broken.
#   scripts/check.sh                 everything but the real Lumiverse
#   scripts/check.sh --e2e           that too: installs this checkout's dist/ into fresh labs and plays through it
#   scripts/check.sh <path...>       only these: test files or folders, or a browser file (tests/inchat/browser.ts)
# Prints failures and a last line PASS or FAIL. Full output: .check/<group>.log in this checkout.
# New tests are picked up by themselves: tests/**/*.test.ts, and tests/*/browser.ts for a real Chrome.
. "$(dirname "${BASH_SOURCE[0]}")/env.sh"; need_setup
cd "$ROOT" || exit 2
e2e=; [ "${1:-}" = --e2e ] && { e2e=1; shift; }
for path in "$@"; do [ -e "$path" ] || { echo "No such test: $path" >&2; exit 2; }; done
# One check at a time on this machine; the others wait here.
exec 9>"$CHECK_LOCK"; flock -n 9 || { echo "Waiting for another check to finish..."; flock 9; }

out=.check; rm -rf "$out"; mkdir -p "$out"
names=() pids=()
# 9>&-: nothing a group leaves running may hold the lock.
group() { local name=$1; shift; { local s=$SECONDS; timeout 600 "$@" >"$out/$name.log" 2>&1; echo "$? $((SECONDS - s))" >"$out/$name.exit"; } 9>&- & names+=("$name"); pids+=($!); }
browser() { # In thirds where the file can: its checks do not depend on each other.
  local name; name="browser-$(basename "$(dirname "$1")")"
  if grep -q 'scope/shard' "$1"; then for i in 1 2 3; do group "$name-$i" env SHARD=$i/3 bun "$1" "$out/shots/$name"; done
  else group "$name" bun "$1" "$out/shots/$name"; fi
}
if [ $# -gt 0 ]; then
  tests=()
  for path in "$@"; do case "$path" in */browser.ts) browser "$path";; *) tests+=("./${path#./}");; esac; done
  [ ${#tests[@]} -gt 0 ] && group unit bun test "${tests[@]}"
else
  group typecheck bun run typecheck
  group build bun run build
  group unit bun test ./tests
  group upstream bash -c 'cd upstream/dev && npm test'
  # Some of these hold the code to a time limit, so the browsers wait until they are through.
  wait "${pids[@]}"
  for file in tests/*/browser.ts; do browser "$file"; done
fi
wait "${pids[@]}"
if [ -n "$e2e" ]; then
  # Three labs side by side (more only slow each other down, until checks fail for it), each with fresh data: a lab has one queue of replies, so its tests cannot overlap.
  cat >"$out/in-lab.sh" <<'LAB'
export LAB_NAME=check-$1 LAB_PORT=$((7870 + 2 * $1)) LAB_FAKE_PORT=$((7871 + 2 * $1)); shift
trap 'bun lab/lab.ts down' EXIT
bun lab/lab.ts reset && bun lab/lab.ts up && bun lab/lab.ts seed && bun lab/lab.ts install && bash -c "$1"
LAB
  if ! bun lab/lab.ts prepare >"$out/lab.log" 2>&1 9>&-; then echo "1 0" >"$out/lab.exit"; names+=(lab)
  else
    from=${#pids[@]}
    # Only the page can select the preset, and full.ts needs it selected.
    group e2e-full bash "$out/in-lab.sh" 0 "bun tests/inchat/real.ts $out/shots/e2e-full 'the preset, from the drawer' && bun tests/e2e/full.ts $out/shots/e2e-full"
    for i in 1 2; do group e2e-inchat-$i bash "$out/in-lab.sh" $i "SHARD=$i/2 bun tests/inchat/real.ts $out/shots/e2e-inchat"; done
    wait "${pids[@]:$from}"
  fi
fi

failed=0
for name in "${names[@]}"; do
  read -r code took <"$out/$name.exit"
  if [ "$code" = 0 ]; then summary+="$name ${took}s  "; continue; fi
  failed=1; echo "== $name failed (exit $code), $ROOT/$out/$name.log"
  # The failures themselves in each runner's words, or the end of the log when it has none of them.
  grep -E -A12 '^FAIL |^\(fail\)|^not ok|^error:|error TS[0-9]+' "$out/$name.log" | head -60 | cut -c1-400 | grep . || tail -n 25 "$out/$name.log" | cut -c1-400
  # Said, not forgiven: it still fails, and any other failure beside it counts.
  [[ $name == e2e-inchat* ]] && grep -A2 '^waitFor: Timeout' "$out/$name.log" | grep -qF '.tab [data-do="world"]' && echo "known: the tab not opening is Lumiverse's bug (docs/NEXT.md, item 1). If nothing else failed, run it again."
done
echo "passed: ${summary:-none}"
[ $# -eq 0 ] && ! git diff --quiet HEAD -- dist && echo "note: the build changed dist/ (leave it out of task commits; the orchestrator commits it after a merge)"
[ $failed = 0 ] && echo PASS || echo FAIL
exit $failed
