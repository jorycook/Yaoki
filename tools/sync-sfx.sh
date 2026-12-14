#!/bin/bash
# The games' sound effects are Yaoki Typing's, byte for byte: docs/typing/sfx.js is copied to the N1 app's
# yaoki-n1/project/sfx.js, which the app installs and keeps for offline use (it cannot load ../typing/sfx.js: the N1
# app's offline worker would not store it). Run after changing Typing's effects. Never edit the copy.
# --check only says whether the two are the same, for the release checks (check/release-checks.sh is to run it).
HERE="$(cd "$(dirname "$0")" && pwd)"
FROM="$HERE/../docs/typing/sfx.js"
TO="$HERE/../yaoki-n1/project/sfx.js"
if [ "$1" = "--check" ]; then
  if cmp -s "$FROM" "$TO"; then echo "SYNC-SFX PASS: the N1 games' effects are Yaoki Typing's sfx.js"; exit 0; fi
  echo "SYNC-SFX FAIL: yaoki-n1/project/sfx.js differs from docs/typing/sfx.js (run tools/sync-sfx.sh)"
  exit 1
fi
cp "$FROM" "$TO"
echo "sync-sfx: copied docs/typing/sfx.js to yaoki-n1/project/sfx.js"
