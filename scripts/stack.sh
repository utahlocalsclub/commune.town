#!/usr/bin/env bash
# macOS and Linux entry for the Commune.town stack.
# Windows uses scripts/stack.ps1. Both call scripts/stack.mjs.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 20 or newer is required." >&2
  exit 1
fi
exec node "$ROOT/scripts/stack.mjs" "$@"
