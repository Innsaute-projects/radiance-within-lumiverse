# Sourced by the other scripts: where this repo is, and the tools setup.sh made. The same places as lab/config.ts.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export RW_TOOLS="${RW_TOOLS:-${XDG_CACHE_HOME:-$HOME/.cache}/radiance-within-lumiverse}"
export PATH="$RW_TOOLS/bun/node_modules/.bin:$PATH"
CHECK_LOCK=/tmp/radiance-within-check.lock
need_setup() { [ -x "$RW_TOOLS/bun/node_modules/.bin/bun" ] && [ -d "$ROOT/node_modules/typescript" ] || { echo "Not set up: run scripts/setup.sh" >&2; exit 2; }; }
