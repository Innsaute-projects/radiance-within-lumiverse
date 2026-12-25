#!/usr/bin/env bash
# Where tasks meet: one test for each contract that crosses a task boundary, in tests/seams/*.seam.ts, written from
# plan.md's Contracts alone. The orchestrator runs it at each merge. Not part of check.sh.
. "$(dirname "${BASH_SOURCE[0]}")/env.sh"; need_setup
cd "$ROOT" || exit 2
shopt -s nullglob; files=(./tests/seams/*.seam.ts)
[ ${#files[@]} -gt 0 ] || { echo "No seam checks yet (tests/seams/*.seam.ts)"; echo PASS; exit 0; }
exec 9>"$CHECK_LOCK"; flock 9
mkdir -p .check
if timeout 600 bun test "${files[@]}" >.check/seams.log 2>&1 9>&-; then echo PASS; else grep -E -B25 '^\(fail\)' .check/seams.log | cut -c1-400; echo "Full output: $ROOT/.check/seams.log"; echo FAIL; exit 1; fi
