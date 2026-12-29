#!/usr/bin/env bash
# The behaviour gate. PASS means nothing is broken.
#   scripts/check.sh                 everything but the real Lumiverse
#   scripts/check.sh --e2e           that too: installs this checkout's dist/ into fresh labs and plays through it
#   scripts/check.sh --browsers      the browser tests in Playwright's Firefox and WebKit too; also with --e2e or with paths
#   scripts/check.sh <path...>       only these: test files or folders, or a browser file (tests/inchat/browser.ts)
# Prints failures, what is `known:`, an `exception:` of one browser or a second try at the drawer, and a last line PASS or FAIL. Full output: .check/<group>.log in this checkout.
# New tests are picked up by themselves: tests/**/*.test.ts, and tests/*/browser.ts for a real Chrome.
. "$(dirname "${BASH_SOURCE[0]}")/env.sh"; need_setup
cd "$ROOT" || exit 2
e2e= browsers=
while :; do case "${1:-}" in --e2e) e2e=1;; --browsers) browsers=1;; *) break;; esac; shift; done
[ -z "$browsers" ] || [ -d "$RW_TOOLS/browsers" ] || { echo "No Firefox and WebKit yet: run scripts/setup.sh" >&2; exit 2; }
for path in "$@"; do [ -e "$path" ] || { echo "No such test: $path" >&2; exit 2; }; done
# One check at a time on this machine; the others wait here.
exec 9>"$CHECK_LOCK"; flock -n 9 || { echo "Waiting for another check to finish..."; flock 9; }

out=.check; rm -rf "$out"; mkdir -p "$out"
names=() pids=() limit=600
# 9>&-: nothing a group leaves running may hold the lock.
group() { local name=$1; shift; { local s=$SECONDS; timeout $limit "$@" >"$out/$name.log" 2>&1; echo "$? $((SECONDS - s))" >"$out/$name.exit"; } 9>&- & names+=("$name"); pids+=($!); }
# Each test file in a process of its own: they do not depend on each other. Three at a time, since some hold the code to a
# time limit and six at once broke it. transport.test.ts goes first: it mostly waits, as long as all the others take together.
units() {
  local file ended; local -A busy=()
  while read -r file; do
    if [ ${#busy[@]} = 3 ]; then wait -n -p ended "${!busy[@]}"; unset "busy[$ended]"; fi
    group "unit-$(basename "$file" .test.ts)" bun test "$file"; busy[${pids[-1]}]=1
  done < <(for path in "$@"; do if [ -d "$path" ]; then find "$path" -name '*.test.ts'; else echo "$path"; fi; done | sort -u | awk '/transport/{print; next} {rest = rest $0 "\n"} END {printf "%s", rest}')
}
browser() { # File, browser. In parts where the file can: its checks do not depend on each other.
  local name parts=3 i; [ "$2 $1" = "chrome tests/workspace/browser.ts" ] && parts=5
  name="$([ "$2" = chrome ] && echo browser || echo "$2")-$(basename "$(dirname "$1")")"
  if grep -q 'scope/shard' "$1"; then for ((i = 1; i <= parts; i++)); do group "$name-$i" env BROWSER="$2" SHARD=$i/$parts bun "$1" "$out/shots/$name"; done
  else group "$name" env BROWSER="$2" bun "$1" "$out/shots/$name"; fi
}
if [ $# -gt 0 ]; then
  tests=() files=()
  for path in "$@"; do case "$path" in */browser.ts) files+=("$path");; tests/e2e/*) [ -n "$e2e" ] || { echo "$path needs a real Lumiverse: --e2e" >&2; exit 2; };; # runs below, with all of them
     *) tests+=("./${path#./}");; esac; done
  [ ${#tests[@]} -gt 0 ] && units "${tests[@]}"
else
  files=(tests/*/browser.ts)
  group typecheck bun run typecheck
  group build bun run build
  group upstream bash -c 'cd upstream/dev && npm test'
  units ./tests
  # Some of these hold the code to a time limit, so the browsers wait until they are through.
  wait "${pids[@]}"
fi
# One browser after the other: all at once they only slow each other down.
for kind in chrome ${browsers:+firefox webkit}; do
  for file in "${files[@]}"; do browser "$file" "$kind"; done
  wait "${pids[@]}"
done
if [ -n "$e2e" ]; then
  # Three labs side by side (more only slow each other down, until checks fail for it), each with fresh data: a lab has one queue of replies, so its tests cannot overlap.
  # What comes fourth gets the first lab that is free again. CHECK_LABS=2 leaves room for one of your own (scripts/try.sh).
  cat >"$out/in-lab.sh" <<'LAB'
export LAB_NAME=check-$1 LAB_PORT=$((7870 + 2 * $1)) LAB_FAKE_PORT=$((7871 + 2 * $1)); shift
trap 'bun lab/lab.ts down' EXIT
bun lab/lab.ts reset && bun lab/lab.ts up && bun lab/lab.ts seed && bun lab/lab.ts install && bash -c "$1"
LAB
  if ! bun lab/lab.ts prepare >"$out/lab.log" 2>&1 9>&-; then echo "1 0" >"$out/lab.exit"; names+=(lab)
  else
    from=${#pids[@]}
    declare -A labs=()
    in_lab() { # name, command
      local lab=${#labs[@]} ended
      if [ "$lab" = "${CHECK_LABS:-3}" ]; then wait -n -p ended "${!labs[@]}"; lab=${labs[$ended]}; unset "labs[$ended]"; fi
      group "$1" bash "$out/in-lab.sh" "$lab" "$2"; labs[${pids[-1]}]=$lab
    }
    # Only the page can select the preset, and full.ts needs it selected. When the drawer tab does not open (docs/NEXT.md, item 1),
    # and only then, this tries again, or nothing of full.ts would run.
    in_lab e2e-full "preset() { bun tests/inchat/real.ts $out/shots/e2e-full 'the preset, from the drawer'; }
      first=\$(preset 2>&1) || { grep -A2 '^waitFor: Timeout' <<<\"\$first\" | grep -qF '.tab [data-do=\"world\"]' && echo 'note  the drawer tab did not open at the first try' && preset; } || { echo \"\$first\"; exit 1; }
      bun tests/e2e/full.ts $out/shots/e2e-full"
    # One after the other in one lab: two-users.ts restarts it. Both run, whatever the first one finds. About ten minutes.
    limit=1500 in_lab e2e-groups "bun tests/e2e/groups.ts $out/shots/e2e-groups; groups=\$?; bun tests/e2e/two-users.ts $out/shots/e2e-two-users && exit \$groups"
    for i in 1 2; do in_lab e2e-inchat-$i "SHARD=$i/2 bun tests/inchat/real.ts $out/shots/e2e-inchat"; done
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
for name in "${names[@]}"; do grep -E '^(known|exception): |^note  the drawer tab did not open' "$out/$name.log"; done | sort -u
[ $# -eq 0 ] && ! git diff --quiet HEAD -- dist && echo "note: the build changed dist/ (leave it out of task commits; the orchestrator commits it after a merge)"
[ $failed = 0 ] && echo PASS || echo FAIL
exit $failed
