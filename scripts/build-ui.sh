#!/usr/bin/env bash
# Build the UI from ./ui and (optionally) refresh ./dist.
#
#   ./scripts/build-ui.sh              # build + copy dist without source maps
#   ./scripts/build-ui.sh --keep-maps  # build + copy dist as-is
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UI_DIR="$ROOT/ui"
KEEP_MAPS=0
[[ "${1:-}" == "--keep-maps" ]] && KEEP_MAPS=1

command -v node >/dev/null || { echo "node is required (>= 20)" >&2; exit 1; }

# Node 25 no longer ships corepack; fall back to npx so a fresh machine builds.
if command -v pnpm >/dev/null; then
    PNPM=(pnpm)
elif command -v npx >/dev/null; then
    PNPM=(npx --yes pnpm@10.17.1)
else
    echo "pnpm 10.17.1 is required (npm i -g pnpm@10.17.1)" >&2
    exit 1
fi

cd "$UI_DIR"
"${PNPM[@]}" install --frozen-lockfile
"${PNPM[@]}" run build

mkdir -p "$ROOT/dist"
if [[ "$KEEP_MAPS" == "1" ]]; then
    rsync -a --delete "$UI_DIR/dist/" "$ROOT/dist/"
else
    rsync -a --delete --exclude '*.map' "$UI_DIR/dist/" "$ROOT/dist/"
fi
echo "built $(du -sh "$ROOT/dist" | cut -f1) into $ROOT/dist"
