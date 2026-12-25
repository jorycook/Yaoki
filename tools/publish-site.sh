#!/bin/bash
# Puts the website together in site-dist/ (never committed here): the home page and the shared look from yaoki-site/, the Study
# app in study/, the N1 course in n1/, and the reader, the typing page and the speaking page. Those three are source in docs/, as
# the phone app's site serves them; the files the website has its own version of are in yaoki-site/pages/ and go on top.
# Nothing in docs/ is touched: docs/ is the phone app's site, at the address its saved progress and Home Screen icons belong to.
# Both apps are built for the website first:
#   cd yaoki-app && YK_FOR=site YK_OUT=dist-site node build.mjs && YK_FOR=site YK_LEVEL=N1 YK_OUT=dist-n1-site node build.mjs
# The website is published by copying site-dist/ over docs/ in the Yaoki-desktop repository.
# usage: bash tools/publish-site.sh [folder]   (default site-dist)
set -e
HERE="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$HERE/site-dist}"
APP="$HERE/yaoki-app"
[ "$(cd "$(dirname "$OUT")" && pwd)/$(basename "$OUT")" != "$HERE/docs" ] || { echo "docs/ is the phone app's site: name another folder"; exit 1; }
for d in dist-site dist-n1-site; do
  [ -f "$APP/$d/index.html" ] || { echo "yaoki-app/$d is not built (see the top of this script)"; exit 1; }
  grep -q 'data-app="site"' "$APP/$d/index.html" || { echo "yaoki-app/$d was not built with YK_FOR=site"; exit 1; }
done
# only a folder this script made is replaced
if [ -e "$OUT" ] && [ ! -f "$OUT/.yaoki-site" ] && [ -n "$(ls -A "$OUT")" ]; then echo "$OUT holds something else: empty it or name another folder"; exit 1; fi
rm -rf "$OUT"
mkdir -p "$OUT/site"
: > "$OUT/.yaoki-site"
: > "$OUT/.nojekyll"
cp "$HERE/yaoki-site/site.css" "$HERE/yaoki-site/site.js" "$OUT/site/"
cp "$HERE/yaoki-site/index.html" "$OUT/index.html"
for p in reader typing speaking; do cp -a "$HERE/docs/$p" "$OUT/$p"; cp -a "$HERE/yaoki-site/pages/$p/." "$OUT/$p/"; done
cp -a "$APP/dist-site" "$OUT/study"
cp -a "$APP/dist-n1-site" "$OUT/n1"
# the licence texts come with Windows line endings from the typeface's licence file; the repository keeps them as plain lines
sed -i 's/\r$//' "$OUT/study/licenses.txt" "$OUT/n1/licenses.txt"
echo "website in $OUT: $(tail -n 1 "$OUT/study/assets/build.js" | cut -d'"' -f2) and $(tail -n 1 "$OUT/n1/assets/build.js" | cut -d'"' -f2)"
