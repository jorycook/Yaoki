#!/bin/bash
# The checks run before a release while content is still growing: each prints its verdict line.
# Whole-level sweeps are run separately, a few units at a time: LEVEL=N4 bash sweep-chunks.sh <logdir> "1 2" "3 4" …
cd "$(dirname "$0")"
F='FAIL|PASS|PROBLEMS|problem\(s\)|CRASH|BUILD FAILED|misread:'
run() { local label="$1"; shift; echo "=== $label"; env "$@" 2>&1 | grep -E "$F" | cut -c1-300; }
run "app: interruptions 1"   timeout 300 bash run-app.sh pause-test.js
run "app: interruptions 2"   timeout 300 bash run-app.sh pause-test.js
run "app: day flow"          timeout 300 bash run-app.sh flow-test.js
run "app: level switch"      timeout 400 bash run-app.sh level-test.js
run "app: exam dates"        timeout 300 bash run-app.sh exam-date-test.js
run "app: week tests"        timeout 300 bash run-app.sh week-test.js
run "app: every Today page"  timeout 300 bash run-app.sh today-pages.js
run "app: every page, N5 to N2" timeout 1200 bash run-app.sh quick-sweep.js
run "app: N5 mini mock"      timeout 400 bash run-app.sh n5-mock.js
run "app: N4 mini mock"      timeout 400 bash run-app.sh n4-mock.js
run "app: N3 mini mock"      timeout 400 bash run-app.sh n3-mock.js
run "canvas: N2 mini mock"   timeout 480 bash run.sh e2e-mock.js
run "app: app checks"        timeout 600 bash run-app.sh app-test.js
run "canvas: every board"    timeout 300 bash run.sh rt-check.js
run "canvas: N5 day 1 of each unit" DAYS=n5u01d1,n5u02d1,n5u03d1,n5u04d1,n5u05d1,n5u06d1,n5u07d1,n5u08d1 LEVEL=N5 NOSOUND=1 timeout 3600 bash run.sh content-sweep.js
run "app: N5 day 1 of each unit" DAYS=n5u01d1,n5u02d1,n5u03d1,n5u04d1,n5u05d1,n5u06d1,n5u07d1,n5u08d1 LEVEL=N5 NOSOUND=1 timeout 3600 bash run-app.sh content-sweep.js
run "app: N4 day 1 of each unit" DAYS=n4u01d1,n4u02d1,n4u03d1,n4u04d1,n4u05d1,n4u06d1,n4u07d1,n4u08d1,n4u09d1,n4u10d1 LEVEL=N4 NOSOUND=1 timeout 3600 bash run-app.sh content-sweep.js
run "app: N3 day 1 of each unit" DAYS=n3u01d1,n3u02d1,n3u03d1,n3u04d1,n3u05d1,n3u06d1,n3u07d1,n3u08d1,n3u09d1,n3u10d1,n3u11d1,n3u12d1 LEVEL=N3 NOSOUND=1 timeout 3600 bash run-app.sh content-sweep.js
run "app: N2 every day"      NOSOUND=1 timeout 3000 bash run-app.sh content-sweep.js
run "app: offline sound by level" timeout 300 node offline-sound.js
# the writing practice: the stroke matching on every kanji of both apps, the panel and engine the same in both, and the
# writing done with a finger end to end (N5 week 1 day 1 in the main app, a day of the sample plan in the N1 app)
run "writing: every kanji"       timeout 600 node write-engine-test.js
run "writing: shared panel"      bash ../tools/sync-write.sh --check
run "writing: strokes for every scene kanji" python3 ../tools/make-strokes.py --check
run "app: writing with a finger" timeout 900 bash run-app.sh write-flow.js
run "canvas: writing with a finger" timeout 900 bash run.sh write-flow.js
run "N1 app: writing with a finger" YK_LEVEL=N1 timeout 900 bash run-app.sh write-flow-n1.js
# the kana course (かな): day 1 end to end with a finger, a sentence day, a week test and the way on to N5, in both
# runtimes; every kana day and week test swept for layout; its clips all packed and said as their romaji
run "app: kana course"           timeout 900 bash run-app.sh kana-flow.js
run "canvas: kana course"        timeout 900 bash run.sh kana-flow.js
run "app: every kana day"        NOSOUND=1 timeout 3000 bash run-app.sh kana-sweep.js
run "app: every kana sound"      timeout 3000 bash run-app.sh kana-sound.js
# the extras (おまけ): Yaoki Speaking and Yaoki Reader opened from the app, with the place, the way back, and offline
run "app: extras"                timeout 600 bash run-app.sh extras-test.js
run "kana: content from its tables" node ../tools/make-kana.mjs --check
run "kana: clips"                python3 ../tools/kana_clips.py --pack-only
# the N1 games (あそぶ): Yaoki Typing's effects copied unchanged, the games' data files what their generators make from
# this bank, and the cut points karuta plays the clips by what the clips measure now
run "games: shared effects"       bash ../tools/sync-sfx.sh --check
run "games: data from the bank"   node ../yaoki-n1/tools/make-games.mjs --check
run "games: clip cuts"            node ../yaoki-n1/tools/clip-cuts.mjs --check
# the N1 clips' texts read for a number the voice would misread (make-sound.py --check makes nothing). It needs the
# voice's Python (misaki; see the README, The N1 app): YK_VOICE_PY names it, python3 by default; without misaki it is
# not run, and says so
VPY="${YK_VOICE_PY:-python3}"
if "$VPY" -c 'import misaki' 2>/dev/null; then
  run "N1 app: sound check"      bash -c 'cd ../yaoki-n1 && if "$0" make-sound.py --check; then echo "SOUND CHECK PASS"; else echo "SOUND CHECK FAIL"; fi' "$VPY"
else
  echo "=== N1 app: sound check: not run, $VPY has no misaki (YK_VOICE_PY=<the voice's python> bash release-checks.sh)"
fi
echo "=== preview"; NODE_PATH=/opt/npm-tools/node_modules node preview-test.js 2>&1 | tail -3
echo "##### release checks done"
