#!/usr/bin/env bash
# Where behaviour differs from the baseline. Tells, never judges: always exits 0.
#   scripts/check-scope.sh --label <name> [--base <git ref, default: the tag "baseline">]
# Plays the same story and opens the same screens (tests/scope) in both source trees. Writes tasks/scope/<name>.txt:
# one line for each changed area with the path of its diff, then UNCHANGED or CHANGED n areas.
. "$(dirname "${BASH_SOURCE[0]}")/env.sh"; need_setup
cd "$ROOT" || exit 0
label= base=baseline
while [ $# -gt 0 ]; do case "$1" in --label) label=$2; shift 2;; --base) base=$2; shift 2;; *) label=; break;; esac; done
[[ "$label" =~ ^[A-Za-z0-9._-]+$ ]] || { echo "usage: check-scope.sh --label <name> [--base <ref>]" >&2; exit 0; }
commit=$(git rev-parse --verify -q "$base^{commit}") || { echo "No such baseline: $base" >&2; exit 0; }
exec 9>"$CHECK_LOCK"; flock -n 9 || { echo "Waiting for another check to finish..."; flock 9; }

work="$ROOT/.check/scope"; rm -rf "$work"; mkdir -p "$work/tree" tasks/scope
git archive "$commit" | tar -x -C "$work/tree"
(cd "$work/tree" && bun install --frozen-lockfile) >"$work/install.log" 2>&1 9>&-
# The baseline's source under today's probe, so that only the source can differ. If today's harness does not fit
# the old source, the old tree's own harness is used with today's probe.
cp -r "$work/tree/tests" "$work/own-tests"
overlay() { rm -rf "$work/tree/tests" "$work/tree/lab"; cp -r tests lab "$work/tree/"; }
overlay
probe() { (cd "$1" && timeout 170 bun tests/scope/probe.ts "$2") >"$2.log" 2>&1 9>&-; }
probe "$ROOT" "$work/now" & probe "$work/tree" "$work/base" & wait
if ! ls "$work/base/areas" 2>/dev/null | grep -q '^prompt' ; then
  for part in engine inchat workspace; do [ -d "$work/own-tests/$part" ] && rm -rf "$work/tree/tests/$part" && cp -r "$work/own-tests/$part" "$work/tree/tests/"; done
  rm -rf "$work/base"; probe "$work/tree" "$work/base"
fi

report="tasks/scope/$label.txt"; diffs="tasks/scope/$label"; rm -rf "$diffs"; mkdir -p "$diffs"
{ echo "# $label: $(git rev-parse --short HEAD)$(git diff --quiet HEAD -- src upstream scripts || echo ' and uncommitted changes') against $base ($(git rev-parse --short "$commit"))"
  # Not counted: a file can change without the behaviour changing.
  git diff --stat=120 "$commit" -- src scripts/build.ts scripts/build-workspace.ts scripts/patches.ts upstream lab package.json spindle.json | sed '$d; s/^/# source /'
  count=0
  for name in $(ls "$work/now/areas" "$work/base/areas" 2>/dev/null | grep '\.txt$' | sort -u); do
    old="$work/base/areas/$name" new="$work/now/areas/$name"; [ -f "$old" ] || old=/dev/null; [ -f "$new" ] || new=/dev/null
    cmp -s "$old" "$new" && continue
    diff -U2 --label baseline --label now "$old" "$new" >"$diffs/${name%.txt}.diff"; count=$((count + 1))
    echo "${name%.txt}: $(tail -n +3 "$diffs/${name%.txt}.diff" | grep -c '^+') lines came, $(tail -n +3 "$diffs/${name%.txt}.diff" | grep -c '^-') went   $diffs/${name%.txt}.diff"
  done
  for side in now base; do [ -d "$work/$side/areas" ] || { echo "PROBE FAILED ($side): $work/$side.log"; count=$((count + 1)); }; done
  [ $count = 0 ] && echo UNCHANGED || echo "CHANGED $count areas"
} >"$report"
rmdir "$diffs" 2>/dev/null
rm -rf "$work/tree" "$work/own-tests"
grep -v '^# source' "$report"; echo "Report: $report; screenshots: .check/scope/{base,now}/shots"
