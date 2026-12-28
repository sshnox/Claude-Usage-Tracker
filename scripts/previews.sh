#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
browser="${CHROME_BIN:-google-chrome}"
profile=$(mktemp -d)
trap 'rm -rf "$profile"' EXIT
mkdir -p dist/previews
for mode in free paid narrow; do
  page="file://$PWD/docs/preview.html?$mode"
  "$browser" --headless --disable-gpu --no-first-run --user-data-dir="$profile" \
    --window-size=1280,800 --virtual-time-budget=2400 --dump-dom \
    "$page" > "$profile/$mode.html"
  "$browser" --headless --disable-gpu --no-first-run --user-data-dir="$profile" \
    --window-size=1280,800 --virtual-time-budget=2400 \
    --screenshot="$PWD/dist/previews/$mode.png" "$page"
  grep -q 'data-preview="passed"' "$profile/$mode.html"
  test -s "dist/previews/$mode.png"
done
