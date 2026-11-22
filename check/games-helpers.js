// Playwright helpers for the games' checks (round-n1.js, each game's game-<id>-n1.js, the hub's and the motion's),
// against the app build (YK_APP=1, run through run-app.sh). Every game test opens a round the same way:
//
//   const { page, logs } = await openRound(browser, { g: 'daruma', mode: 'set', set: 'k1', len: 5 });
//
// opts: g, mode, set, stage, len, day (the warm-up's plan date, or two joined with '+'), from;
//       plan ('demo', the sample plan; an object; or null for no plan), open (the day open on the plan, 17),
//       date (ykdate, '2026-11-18'), games (app.games; now is filled in from the request), mistakes (the notebook),
//       screen ('Round'), fast (window.__ykGamesFast, 20; 0 for real time), motion (keep the idle loops: &motion=1),
//       reduced (prefers-reduced-motion: reduce), nosound (the sound scripts come back empty), touch, prep(page).
// The round's test hook (Round.dc.html, testState) is read with state(page):
//   { id, mode, set, stage, phase, i, of, src, key, kind, gold, shows, options, right, board, clean, run, falls, kiai,
//     stars, mistakes, games, yaoki, sound, result, ready, quit }
// phase: soon | empty | intro | ask | busy | fb | back | end | result. ready: a tap on an option counts now (asked and
// settled, no sheet over it); answer() and playOut() wait for it (with an option awake) before they tap.
// snap(page, name) waits for the screen to settle (settle(page)), then screenshots it and runs the inspector.
'use strict';
const path = require('path');
const { openBoard, inspect, out } = require('./rt-check.js');

const enc = (o) => encodeURIComponent(JSON.stringify(o));

/* the address of a screen in test mode, with a round asked for in games.now */
function roundUrl(o) {
  const games = JSON.parse(JSON.stringify(o.games || {}));
  games.now = Object.assign({ g: o.g || 'probe', mode: o.mode || 'mix', set: o.set || '', day: o.day || '', stage: o.stage || '', len: o.len || 0, from: o.from || 'Games' }, games.now || {});
  const plan = o.plan === undefined ? 'demo' : o.plan;
  let q = 'screen=' + (o.screen || 'Round');
  if (plan === 'demo') q += '&plan=demo&day=' + (o.open == null ? 17 : o.open);
  else if (plan) q += '&plan=' + enc(plan) + (o.open != null ? '&day=' + o.open : '');
  q += '&ykdate=' + (o.date || '2026-11-18') + '&games=' + enc(games);
  if (o.mistakes) q += '&m=' + enc(o.mistakes);
  if (o.motion) q += '&motion=1';
  return 'TShell.dc.html?' + q;
}

async function openRound(browser, opts = {}) {
  const o = Object.assign({ fast: 20 }, opts);
  const prep = async (page) => {
    /* every Web Animation made on the page, so a test can tell one left running after its screen went */
    await page.addInitScript(() => {
      window.__ykAnims = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...a) { const an = animate.apply(this, a); window.__ykAnims.push(an); return an; };
    });
    if (o.fast) await page.addInitScript((f) => { window.__ykGamesFast = f; }, o.fast);
    if (o.reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
    if (o.nosound) await page.route('**/sound*.js', (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
    if (o.prep) await o.prep(page);
  };
  return openBoard(browser, roundUrl(o), '', prep, { touch: !!o.touch });
}

/* where the round is (null when no round is on screen) */
const state = (page) => page.evaluate(() => (window.ykGame ? window.ykGame.state() : null));
/* the Shell's state in test mode (app.games and the notebook after a round has gone) */
const shell = (page) => page.evaluate(() => (window.ykShell ? JSON.parse(JSON.stringify(window.ykShell.state(), (k, v) => (k === 'fx' ? undefined : v))) : null));

/* wait until the round is in one of the phases (a string or a list); returns its state */
async function waitPhase(page, phases, timeout = 6000) {
  const want = [].concat(phases);
  await page.waitForFunction((w) => window.ykGame && w.indexOf(window.ykGame.state().phase) >= 0, want, { timeout, polling: 20 });
  return state(page);
}
/* until a tap on an option counts: state().ready (the item asked and settled, no sheet over it) and an option awake.
   Round lets no tap, Enter or Space answer in an item's first 350 ms (17.5 ms at __ykGamesFast 20), after ヒント, after
   つづける, nor as 聞きかるた's cards wake once the read is heard (C3 K4), so a tap sent sooner would be dropped */
async function ready(page, timeout = 8000) {
  try {
    await page.waitForFunction(() => !!window.ykGame && window.ykGame.state().ready === true && !!document.querySelector('[data-k="choice"]:not([disabled])'), null, { timeout, polling: 10 });
  } catch (e) {
    const s = await state(page);
    throw new Error('the round did not settle for an answer: ' + JSON.stringify(s && { phase: s.phase, ready: s.ready, quit: s.quit, i: s.i }));
  }
  return state(page);
}
/* tap a right option (by state().right) or a wrong one, once a tap counts */
async function answer(page, right) {
  const s = await ready(page);
  if (!s || !s.right || !s.right.length) throw new Error('no right option known: ' + JSON.stringify(s && { phase: s.phase, right: s.right }));
  let idx = s.right[0];
  if (!right) { idx = -1; for (let k = 0; k < s.options.length; k++) if (s.right.indexOf(k) < 0) { idx = k; break; } }
  await page.locator('[data-k="choice"]').nth(idx).click({ timeout: 4000 });
  return idx;
}
/* わかった, once it is enabled, and on to the next showing (or the end) */
async function gotIt(page) {
  await page.locator('[data-yk-got]:not([disabled])').click({ timeout: 4000 });
  return waitPhase(page, ['ask', 'end', 'result']);
}
/* play showings by a pattern, one letter each: r right, w wrong (then わかった); returns the state after the last. Each
   answer waits until a tap counts (ready), and a right one until the round has moved past its showing (the next one
   asked, or the end), so the next letter never lands on the showing just answered */
async function playOut(page, pattern) {
  let s = null;
  for (const c of pattern) {
    await waitPhase(page, ['ask']);
    const at = await ready(page);
    await answer(page, c === 'r');
    if (c === 'r') {
      await page.waitForFunction((i) => { const x = window.ykGame && window.ykGame.state(); return !!x && (x.phase === 'end' || x.phase === 'result' || (x.phase === 'ask' && x.i !== i)); }, at.i, { timeout: 6000, polling: 20 });
      s = await state(page);
    } else s = await waitPhase(page, ['fb']).then(() => gotIt(page));
  }
  return s;
}
/* animations still running and longer than 1 ms (endless idle loops left out): [] when nothing moves */
const longAnimations = (page) => page.evaluate(() => document.getAnimations().filter((a) => {
  const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
  return a.playState === 'running' && t && t.iterations !== Infinity && (t.duration > 1 || t.delay > 1);
}).map((a) => (a.animationName || (a.effect && a.effect.target && a.effect.target.tagName) || 'anim') + ' ' + Math.round(a.effect.getComputedTiming().duration) + 'ms'));
async function noLongAnimations(page) { return (await longAnimations(page)).length === 0; }
/* until every finite animation has ended (the screen's own yk-in entrance is CSS, not sped up by __ykGamesFast), at
   most 3 s, as screens-app.js and sweep-n1.js wait before a screenshot; endless idle loops are left out */
const settle = (page, timeout = 3000) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity), null, { timeout, polling: 20 }).catch(() => {});
/* a screenshot (check/out/<name>.png) and the inspector's findings (errors, issues: OUT and SMALL, pad, unresolved),
   once the screen has settled */
async function snap(page, name) {
  await settle(page);
  const info = await inspect(page);
  await page.screenshot({ path: path.join(out, name + '.png') });
  return info;
}
const clean = (info) => !info.errors.length && !info.issues.length && !info.unresolved;

module.exports = { openRound, roundUrl, state, shell, waitPhase, ready, answer, gotIt, playOut, longAnimations, noLongAnimations, settle, snap, clean, enc, out };
