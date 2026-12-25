#!/usr/bin/env bash
# The pinned bun, from anywhere:  scripts/bun.sh lab/lab.ts up
. "$(dirname "${BASH_SOURCE[0]}")/env.sh"; need_setup
exec bun "$@"
