#!/usr/bin/env bash
# Moves the lab to the newest commit of Lumiverse's `staging`, which is what most people run:  scripts/newest-lumiverse.sh [branch]
# Only writes lab/lumiverse.json and fetches that version. Then scripts/check.sh --browsers --e2e says whether the port still fits it.
. "$(dirname "${BASH_SOURCE[0]}")/env.sh"; need_setup
set -e; cd "$ROOT"
branch="${1:-staging}" was="$(jq -r .commit lab/lumiverse.json)"
commit="$(git ls-remote https://github.com/prolix-oc/Lumiverse "refs/heads/$branch" | cut -f1)"
[ -n "$commit" ] || { echo "Lumiverse has no branch $branch" >&2; exit 1; }
[ "$commit" != "$was" ] || { echo "The lab has the newest $branch already (${was:0:8})."; exit 0; }
put() { jq -n --arg commit "$1" --arg branch "$branch" --arg date "$2" '{commit: $commit, branch: $branch, date: $date}' > lab/lumiverse.json; }
put "$commit" ""; scripts/setup.sh | tail -1
put "$commit" "$(git -C "$RW_TOOLS/lumiverse-${commit:0:8}" log -1 --format=%cs)"
echo "From ${was:0:8} to ${commit:0:8}: https://github.com/prolix-oc/Lumiverse/compare/${was:0:8}...${commit:0:8}"
