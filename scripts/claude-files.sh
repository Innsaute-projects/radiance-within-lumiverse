#!/usr/bin/env bash
# The agents and skills this project is worked on with, so that a cloud session has them too. The originals are in ~/.claude on
# the owner's machine and are changed there; this repository holds a copy, with the paths made its own.
#   scripts/claude-files.sh            copies them into .claude/
#   scripts/claude-files.sh --check    says whether the copy is behind; changes nothing
# The repository is public: look at `git diff` for private things before committing.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
agents=(builder helper task-owner verifier) skills=(dispatch wave bugfix ticket keepalive) from="${CLAUDE_HOME:-$HOME/.claude}"
[ -d "$from/skills/dispatch" ] || { echo "No originals in $from: this copy is all there is here." >&2; exit 2; }
new="$(mktemp -d)"; trap 'rm -rf "$new"' EXIT
mkdir -p "$new/agents" "$new/skills"
for name in "${agents[@]}"; do cp "$from/agents/$name.md" "$new/agents/"; done
for name in "${skills[@]}"; do cp -r "$from/skills/$name" "$new/skills/"; done
grep -rlF '~/.claude/skills/' "$new" | xargs -r sed -i 's|~/\.claude/skills/|.claude/skills/|g'
if [ "${1:-}" = --check ]; then
  for part in agents skills; do diff -r "$new/$part" ".claude/$part" || behind=1; done
  [ -z "${behind:-}" ] && echo "Up to date." || { echo "Behind: run scripts/claude-files.sh"; exit 1; }
else
  rm -rf .claude/agents .claude/skills; cp -r "$new/agents" "$new/skills" .claude/
  echo "Copied: ${agents[*]}; ${skills[*]}"
fi
