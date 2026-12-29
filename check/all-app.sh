#!/bin/bash
# The test matrix against the installable app build. usage: bash all-app.sh     YK_LEVEL=N1 bash all-app.sh
# Without YK_LEVEL it builds and tests the main app (N5 to N2). With YK_LEVEL=N1 the N1 app is built and tested: its own
# click-throughs (the *-n1.js scripts), the games, the motion, the review's and the play-tests' fixes, and the shared checks.
# PORT and YK_TESTDIR (see run-app.sh) let two matrices run at once, each with its own server and build folder; the N1
# matrix's infrastructure check serves its own builds on INFRA_PORT (PORT + 2 by default) from YK_TESTDIR-infra.
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE"
export YK_LEVEL="${YK_LEVEL:-N2}"
export PORT="${PORT:-8765}"
F='FAIL|PASS|PROBLEMS|problem\(s\)|console problems: \[.+\]|STEP FAILED|Error|took|BUILD FAILED|WARNING'
run() {
  local label="$1"; shift
  pkill -f "[h]ttp.server $PORT" 2>/dev/null; sleep 0.5
  echo "=== app ($YK_LEVEL): $label"
  env "$@" 2>&1 | grep -E "$F" | cut -c1-400
}
if [ "$YK_LEVEL" = "N1" ]; then
# the N1 click-throughs and sweep go through the whole course, so they take longer
run "main flow, sound"            timeout 420 bash run-app.sh e2e-n1.js
run "mock, sound"                 timeout 480 bash run-app.sh e2e-mock-n1.js
run "main flow, held back"        HELDBACK=1 timeout 420 bash run-app.sh e2e-n1.js
run "mock, held back"             HELDBACK=1 timeout 300 bash run-app.sh e2e-mock-n1.js
run "main flow, bad clips"        BADCLIPS=1 timeout 420 bash run-app.sh e2e-n1.js
run "mock, bad clips"             BADCLIPS=1 timeout 300 bash run-app.sh e2e-mock-n1.js
run "main flow, no scripts"       NOSOUND=1 timeout 420 bash run-app.sh e2e-n1.js
run "mock, no scripts"            NOSOUND=1 timeout 300 bash run-app.sh e2e-mock-n1.js
run "interruptions, sound"        timeout 300 bash run-app.sh pause-test.js
run "interruptions, full run"     FULL=1 timeout 480 bash run-app.sh pause-test.js
run "interruptions, held back"    HELDBACK=1 timeout 300 bash run-app.sh pause-test.js
run "interruptions, no scripts"   NOSOUND=1 timeout 300 bash run-app.sh pause-test.js
run "notebook entries"            timeout 720 bash run-app.sh nb-check-n1.js
run "answer-state sweep"          NOSOUND=1 timeout 1500 bash run-app.sh sweep-n1.js
run "every screen"                timeout 600 bash run-app.sh screens-app.js
run "app checks"                  timeout 600 bash run-app.sh app-test.js
run "writing with a finger"       timeout 900 bash run-app.sh write-flow-n1.js
# the games (あそぶ): the engine and the round screen, each game, karuta in its four sound modes, the hub and the second eye
run "games: engine"               timeout 300 node games-engine-test.js
run "games: round"                timeout 300 bash run-app.sh round-n1.js
run "games: daruma"               timeout 300 bash run-app.sh game-daruma-n1.js
run "games: hanko"                timeout 300 bash run-app.sh game-hanko-n1.js
run "games: ishi"                 timeout 300 bash run-app.sh game-ishi-n1.js
run "games: karuta, sound"        timeout 300 bash run-app.sh game-karuta-n1.js
run "games: karuta, no scripts"   NOSOUND=1 timeout 300 bash run-app.sh game-karuta-n1.js
run "games: karuta, bad clips"    BADCLIPS=1 timeout 300 bash run-app.sh game-karuta-n1.js
run "games: karuta, held back"    HELDBACK=1 timeout 300 bash run-app.sh game-karuta-n1.js
run "games: kai"                  timeout 300 bash run-app.sh game-kai-n1.js
run "games: hub and second eye"   timeout 300 bash run-app.sh games-hub-n1.js
# the motion across the screens: Today, the week test's result and Review; the week path and the goal
run "motion: the day"             timeout 600 bash run-app.sh motion-day-n1.js
run "motion: the path"            timeout 600 bash run-app.sh motion-path-n1.js
# the review's fixes, each package's own proof: the plan engine, the grammar screens, the kanji and words lesson,
# reading and listening, Readiness, the notebook and the mocks
run "plan engine"                 timeout 300 node engine-n1.js
run "fixes: grammar"              timeout 600 bash run-app.sh fix-grammar-n1.js
run "fixes: kanji and words"      timeout 600 bash run-app.sh fix-scene-n1.js
run "fixes: reading, listening"   timeout 600 bash run-app.sh fix-skills-n1.js
run "fixes: progress, mocks"      timeout 600 bash run-app.sh fix-progress-n1.js
# every button of a mini mock, and those of the other screens whose place something else takes, tapped twice
run "double taps"                 timeout 300 bash run-app.sh taps-n1.js
# the play-test fixes (C3), each package's own proof: Round and the five games (about a minute and a half); the games'
# engine, the hub, the second eye and the games' content (about a minute); the app's own screens, the plan engine and
# the shell (about two and a half minutes, 136 checks)
run "fixes: round and games"      timeout 600 bash run-app.sh fix-round-n1.js
run "fixes: hub and engine"       timeout 600 bash run-app.sh fix-hub-n1.js
run "fixes: screens and shell"    timeout 900 bash run-app.sh fix-screens-n1.js
# the shared shell, page, offline worker and build, and the N1 sound player: it builds both apps itself, laid out as
# docs/ is, so it has a build folder and a port of its own
run "infrastructure, both apps"   INFRA_PORT="${INFRA_PORT:-$((PORT + 2))}" YK_TESTDIR="${YK_TESTDIR:-dist-test}-infra" timeout 1500 node infra-n1.js
else
run "writing with a finger"       timeout 900 bash run-app.sh write-flow.js
run "kana course"                 timeout 900 bash run-app.sh kana-flow.js
run "every kana day"              NOSOUND=1 timeout 3000 bash run-app.sh kana-sweep.js
run "every kana sound"            timeout 3000 bash run-app.sh kana-sound.js
run "extras"                      timeout 600 bash run-app.sh extras-test.js
run "day flow, sound"              timeout 300 bash run-app.sh flow-test.js
run "mock, sound"                 timeout 480 bash run-app.sh e2e-mock.js
run "mock, held back"             HELDBACK=1 timeout 300 bash run-app.sh e2e-mock.js
run "mock, bad clips"             BADCLIPS=1 timeout 300 bash run-app.sh e2e-mock.js
run "day flow, no scripts"         NOSOUND=1 timeout 300 bash run-app.sh flow-test.js
run "mock, no scripts"            NOSOUND=1 timeout 300 bash run-app.sh e2e-mock.js
run "interruptions, sound"        timeout 300 bash run-app.sh pause-test.js
run "interruptions, full run"     FULL=1 timeout 480 bash run-app.sh pause-test.js
run "interruptions, held back"    HELDBACK=1 timeout 300 bash run-app.sh pause-test.js
run "interruptions, no scripts"   NOSOUND=1 timeout 300 bash run-app.sh pause-test.js
# the whole of N2 outlives one run's timeout too (well over an hour and a half; a unit of 540 screens or so takes
# about half an hour on a busy machine): a unit at a time, every day still swept, then the notebook and its review
# with every item of the course, the unit tests' and the full mocks' included
for u in 01 02 03 04 05 06 07 08 09 10 11 12; do
  run "content sweep, N2 unit $u" DAYS="$(printf 'u%sd1,u%sd2,u%sd3,u%sd4,u%sd5,u%sd6' $u $u $u $u $u $u)" timeout 3600 bash run-app.sh content-sweep.js
done
run "content sweep, N2 notebook"  SKIPDAYS=1 timeout 3600 bash run-app.sh content-sweep.js
# the whole of N5 outlives one run's timeout (about an hour and a half): a unit at a time, every day still swept
for u in 1 2 3 4 5 6 7 8; do
  run "content sweep, N5 unit $u" LEVEL=N5 DAYS="$(printf 'n5u%02dd1,n5u%02dd2,n5u%02dd3,n5u%02dd4,n5u%02dd5,n5u%02dd6' $u $u $u $u $u $u)" timeout 2400 bash run-app.sh content-sweep.js
done
run "level switch"               timeout 400 bash run-app.sh level-test.js
run "exam dates"                 timeout 300 bash run-app.sh exam-date-test.js
run "week tests"                 timeout 300 bash run-app.sh week-test.js
run "every Today page"           timeout 300 bash run-app.sh today-pages.js
run "N5 mini mock, sound"        timeout 400 bash run-app.sh n5-mock.js
run "N4 mini mock"                timeout 400 bash run-app.sh n4-mock.js
run "N3 mini mock"                timeout 400 bash run-app.sh n3-mock.js
run "N5 mini mock, no sound"     NOSOUND=1 timeout 400 bash run-app.sh n5-mock.js
fi
pkill -f "[h]ttp.server $PORT" 2>/dev/null; sleep 0.5
echo "=== app ($YK_LEVEL): mock time-up"
FAST_MOCK=1 bash run-app.sh step.js 'TShell?screen=MockRun' '[{"click":"button:has-text(\"Start\")","after":800},{"wait":3600},{"text":"[lang=ja]:has-text(\"時間切れ\")"},{"shot":"app-fm-timeup"}]' 2>&1 | cut -c1-300
sleep 0.5
echo "=== app ($YK_LEVEL): exam-style time-up"
FAST_EXAM=1 bash run-app.sh step.js 'TShell?screen=Exam' '[{"wait":5200},{"text":"div:has-text(\"Time is up\") >> nth=-1"},{"shot":"app-fe-timeup"}]' 2>&1 | cut -c1-300
echo "=== done"
