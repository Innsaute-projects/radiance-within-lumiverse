#!/usr/bin/env bash
# The original, beside the copy in upstream/. Changes nothing outside this checkout, and never edits the original's text.
#
#   scripts/upstream.sh                 which versions came after ours, which of them change what is written by hand,
#                                       and what their changelog says
#   scripts/upstream.sh <commit>        puts that version into upstream/ and its number into the documents, and writes
#                                       tasks/upstream-<version>.md: what a person or an agent has to account for
# The whole procedure is in docs/UPDATING.md.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/env.sh"
cd "$ROOT"
URL=https://github.com/stalinjozef346-cmyk/RadianceWithin original="$RW_TOOLS/original"
# Files the port replaces, or uses only in part (CHANGES.md, section 3): no test and no patch notices what is new in them.
BY_HAND=(index.js host-buttons.js host-character-state.js host-dock.js release-runtime.js next-chat.js native-active-lore.js ui/reply-veil.js host.css)
# Where an updated version stands in words. The other documents tell history.
NAMED=(UPSTREAM.md README.md CHANGES.md NOTICE.md CLAUDE.md)

mkdir -p "$RW_TOOLS"
if [ -d "$original" ]; then git -C "$original" fetch -q --tags origin; else git clone -q "$URL" "$original"; fi
og() { git -C "$original" "$@"; }
head="$(og rev-parse origin/HEAD)"
ours="$(grep -oE '\b[0-9a-f]{40}\b' UPSTREAM.md | head -1)"
version_at() { og show "$1:manifest.json" | jq -r .version; }

if [ $# -eq 0 ]; then
  echo "Ours: $(version_at "$ours") (${ours:0:7})"
  [ "$ours" != "$head" ] || { echo "Nothing newer."; exit 0; }
  for commit in $(og rev-list --reverse "$ours..$head"); do
    og log -1 --format='%h %ad %s' --date=short "$commit"
    files="$(og diff --name-only "$commit^" "$commit" -- "${BY_HAND[@]}" | paste -sd' ')"; echo "    by hand: ${files:-nothing}"
  done
  echo; echo "Its changelog since ours:"; og diff -U0 "$ours" "$head" -- CHANGELOG.md | sed -n 's/^+\([^+]\)/\1/p; s/^+$//p'
  exit 0
fi

new="$(og rev-parse --verify "$1^{commit}")"
og merge-base --is-ancestor "$ours" "$new" || { echo "$1 does not come after ours (${ours:0:7})" >&2; exit 1; }
[ -z "$(git status --porcelain -- upstream "${NAMED[@]}")" ] || { echo "upstream/ or a document that names the version has uncommitted changes" >&2; exit 1; }
old_version="$(version_at "$ours")" version="$(version_at "$new")" date="$(og log -1 --format=%ad --date=short "$new")"
old_date="$(og log -1 --format=%ad --date=short "$ours")"

git rm -rq --cached upstream; rm -rf upstream; mkdir upstream
og archive "$new" | tar x -C upstream
rm -f upstream/.gitattributes upstream/.gitignore
git add -f upstream
for file in "${NAMED[@]}"; do
  sed -i "s/$ours/$new/g; s/${ours:0:7}/${new:0:7}/g; s/\b${old_version//./\\.}\b/$version/g" "$file"
done
sed -i "s/(version $version, $old_date)/(version $version, $date)/" UPSTREAM.md

report="tasks/upstream-$version.md"
changed() { local filter="$1"; shift; og diff --name-only --no-renames --diff-filter="$filter" "$ours" "$new" -- . "$@"; }
{
  echo "# From $old_version to $version (${ours:0:7} to ${new:0:7})"; echo
  echo "Written by scripts/upstream.sh. Account for every part below; the steps are in docs/UPDATING.md."; echo
  echo "## 1. Rewritten by hand: every changed line"; echo '```diff'
  og diff "$ours" "$new" -- "${BY_HAND[@]}"; echo '```'
  echo "## 2. New files: does the port need them?"; changed A ':!dev' | sed 's/^/- /'
  echo "## 3. Files that are gone"; changed D ':!dev' | sed 's/^/- /'
  echo "## 4. New lines that name SillyTavern, or the browser as the place of saves"; echo '```'
  og diff -U0 "$ours" "$new" -- '*.js' '*.html' ':!dev' | awk '/^\+\+\+/ { file = substr($2, 3) } /^\+[^+]/ && /SillyTavern|[Bb]rowser|Prompt Manager/ { print file ": " substr($0, 2, 300) }'; echo '```'
  echo "## 4b. Every other new sentence a player may see: files, settings or places that Lumiverse does not have?"; echo '```'
  og diff -U0 "$ours" "$new" -- 'ui/*.js' '*.html' 'host*.js' | awk '/^\+\+\+/ { file = substr($2, 3) } /^\+[^+]/ && !/^\+ *(\/\/|\*|import)/ && /[A-Z][a-z]+( [A-Za-z’,-]+){3,}/ { print file ": " substr($0, 2, 300) }'; echo '```'
  echo "## 5. What the workspace asks of its host (host-state.js, ui/main.js)"; echo '```diff'
  og diff "$ours" "$new" -- host-state.js; echo '```'
  echo "## 6. Presets"; og diff --name-only "$ours" "$new" -- release | sed 's/^/- /'
  echo "## 7. All other changed files: by file"; echo '```'; og diff --stat=120 "$ours" "$new" -- . ':!dev'; echo '```'
} > "$report"
echo "upstream/ is $version now. To account for: $report"
