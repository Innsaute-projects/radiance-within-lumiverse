#!/usr/bin/env bash
# Makes a checkout or a fresh worktree ready. Safe to run again; a few seconds once the shared tools exist.
# Shared by all worktrees, in ~/.cache/radiance-within-lumiverse: bun, playwright with its Firefox and WebKit, the Lumiverse source.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/env.sh"
# One bun for this repo and for Lumiverse in the lab. Another version prints the same code differently, so after changing
# it, rebuild dist/ and commit that on its own.
BUN_VERSION=1.5.0 PLAYWRIGHT_VERSION=1.66.1
# One commit, so that a check says the same tomorrow. scripts/newest-lumiverse.sh moves it.
LUMIVERSE_COMMIT="$(jq -r .commit "$ROOT/lab/lumiverse.json")"
mkdir -p "$RW_TOOLS"
exec 9>"$RW_TOOLS/setup.lock"; flock 9

package() { # folder, name, version
  [ "$(jq -r .version "$RW_TOOLS/$1/node_modules/$2/package.json" 2>/dev/null)" = "$3" ] && return
  mkdir -p "$RW_TOOLS/$1"; [ -f "$RW_TOOLS/$1/package.json" ] || echo '{"private":true}' > "$RW_TOOLS/$1/package.json"
  (cd "$RW_TOOLS/$1" && npm install --no-audit --no-fund --ignore-scripts --save-exact "$2@$3")
}
package bun bun "$BUN_VERSION"
# npm holds back install scripts; bun's own puts its binary in place. Harmless to run again, and needed after a change of version.
[ "$(bun --version 2>/dev/null)" = "$BUN_VERSION" ] || (cd "$RW_TOOLS/bun/node_modules/bun" && node install.js)
[ "$(bun --version)" = "$BUN_VERSION" ] || { echo "bun $BUN_VERSION did not install" >&2; exit 1; }
package playwright playwright "$PLAYWRIGHT_VERSION"
# For scripts/check.sh --browsers. What is there already is not fetched again.
export PLAYWRIGHT_BROWSERS_PATH="$RW_TOOLS/browsers"
node "$RW_TOOLS/playwright/node_modules/playwright/cli.js" install firefox webkit || echo "Firefox and WebKit are not there: check.sh --browsers will not work. The rest does." >&2

# A folder for each version: another checkout, or a lab that is running, may still use an older one.
source="$RW_TOOLS/lumiverse-${LUMIVERSE_COMMIT:0:8}"
if [ "$(git -C "$source" rev-parse HEAD 2>/dev/null)" != "$LUMIVERSE_COMMIT" ]; then
  rm -rf "$source"; git init -q "$source"
  git -C "$source" fetch -q --depth 1 https://github.com/prolix-oc/Lumiverse "$LUMIVERSE_COMMIT"
  git -C "$source" -c advice.detachedHead=false checkout -q FETCH_HEAD
fi
[ -x "${CHROME:-/usr/bin/google-chrome}" ] || { echo "Chrome is missing at ${CHROME:-/usr/bin/google-chrome}" >&2; exit 1; }
exec 9>&-

cd "$ROOT" && bun install --frozen-lockfile
echo "Ready: bun $(bun --version), playwright $PLAYWRIGHT_VERSION, Lumiverse ${LUMIVERSE_COMMIT:0:8}"
