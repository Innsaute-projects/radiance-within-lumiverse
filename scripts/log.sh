#!/usr/bin/env bash
# Append one event to tasks/log.tsv (time, task, status, text). Copied into a project as scripts/log.sh.
#   scripts/log.sh <task number | orch> <status> "<one line of text>"
# status: launched | assumption | question | blocked | built | verify | done | parked | stopped | note
#   launched = started (or resumed); owners put their worktree path and branch in the text
#   built    = finished, self-checked and committed; waiting for the orchestrator's verify
#   verify   = the verifier's result line (NO CONCERNS / CONCERNS k), logged by the verifier only
#   done     = verified; logged by the orchestrator only
#   parked   = waiting on something registered with keepalive/park.sh, nothing else
#   stopped  = stopped or paused from outside (usage limit, user); work so far is on disk
#
# There is one log per project. From inside a git worktree it still writes to the MAIN checkout's
# tasks/log.tsv, so the orchestrator reads a single file and nothing has to be copied at merge time.
here="$(cd "$(dirname "$0")/.." && pwd)"
common="$(git -C "$here" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)"
if [ -n "$common" ] && [ "$(basename "$common")" = .git ]; then root="$(dirname "$common")"; else root="$here"; fi

task="$1"; status="$2"; shift 2 2>/dev/null
case "$status" in launched|assumption|question|blocked|built|verify|done|parked|stopped|note) ;; *)
  echo "usage: log.sh <task|orch> <launched|assumption|question|blocked|built|verify|done|parked|stopped|note> \"<text>\"" >&2; exit 2;; esac
mkdir -p "$root/tasks"
text="$(printf '%s' "$*" | tr '\t\n' '  ')"
printf '%s\t%s\t%s\t%s\n' "$(date '+%F %T')" "$task" "$status" "$text" >> "$root/tasks/log.tsv"
