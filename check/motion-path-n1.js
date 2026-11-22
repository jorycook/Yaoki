// Motion and fixes on the week path and the goal screen (SPEC 5, M1, M2 and M5 to M9; the review findings fixed in
// Goal.dc.html and Main.dc.html), in the N1 app build: YK_LEVEL=N1 bash run-app.sh motion-path-n1.js
//   M1  every static Yaoki (Main, Goal, Notebook, Readiness) breathes and blinks with &motion=1, and is still in test mode;
//   M2  Goal: Paint the first eye runs the brush, the pupil, the ink ring and the hop; they end with the pupil in, the line up;
//   M5-M7  a day stamped (Reading finished, then back through Today): the red line's new leg, the count's pulse, Yaoki's
//       hop and the day's stamp, once: another screen and back plays none of them again (design-12);
//   M7  a learner back after a gap: lying, Yaoki gets up with おかえり！, once;
//   M8  a week filled (week 3's test answered to its end): the path opens on that week, its stamps pulse in a wave and
//       Yaoki hops with 一週間 済！;
//   M9  the day's はなまる badges; the exam day (いってらっしゃい！, no button); from the day after, 結果は？ to Eyes; once
//       passed, both eyes and the next goal;
//   reduced motion for M2, a day stamped and a week filled: 50 ms on, nothing moves and each piece is at rest;
//   the findings: engine-1 (the red line passes a day N.passed gives), engine-2 (re-planning near the exam keeps it),
//   engine-4 (the re-plan card counts what the new plan holds), journey-14 (the default session), journey-16 (the
//   download line), journey-17 and design-18 (the behind strip), journey-19 and design-19 (the level label, the menu
//   chip), design-2 (every week's title fits), a11y-14 (the open day's card in reading order), a11y-15 (the warning
//   colour), a11y-6 (lang marks), design-21 (no text under 11 px), design-16 (data-press).
// Each look is checked by the inspector (OUT, SMALL; PAD as a warning) and kept as check/out/mp-<name>.png. The console
// stays clean. Prints MOTION PATH PASS.
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { chromium } = require('playwright');
const { openBoard, inspect, out } = require('./rt-check.js');

let fails = 0;
let pads = 0;
const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } return !!cond; };
const J = (x) => JSON.stringify(x);
const enc = (o) => encodeURIComponent(JSON.stringify(o));
const allLogs = [];

/* the bank and the plan engine in Node, for the plans put in the address (the sample plan reads no date) */
function engine() {
  const window = { __ykToday: '2026-10-14' };
  const box = { window, location: { search: '', hostname: 'example' }, URLSearchParams, console };
  vm.createContext(box);
  const P = path.join(__dirname, '..', 'yaoki-n1', 'project');
  for (const f of ['n1-content.js', 'n1.js']) vm.runInContext(fs.readFileSync(path.join(P, f), 'utf8'), box, { filename: f });
  return window.ykN1;
}
const N = engine();
const DONE = { g: 3, k: 1, r: 1, l: 1 };
const doneP = (x) => (x.t === 1 ? { t: 1 } : x.t === 2 ? { v: 1, r: 1, l: 1 } : { ...DONE });
/* the sample plan (days 0 to 16 done, day 17 open) with some days' progress set */
const demo = (patch = {}, open = 17) => {
  const p = JSON.parse(JSON.stringify(N.demo()));
  Object.keys(patch).forEach((i) => { p.days[i].p = patch[i]; });
  p.open = open;
  return p;
};

/* ---------- the page ---------- */
async function open(browser, q, o = {}) {
  const { page, logs } = await openBoard(browser, 'TShell.dc.html?' + q, '', async (pg) => {
    if (o.reduced) await pg.emulateMedia({ reducedMotion: 'reduce' });
  });
  allLogs.push([q.replace(/plan=[^&]+/, 'plan=…').slice(0, 90), logs]);
  return page;
}
const tap = async (page, sel, wait = 350) => { await page.locator(sel).first().click({ timeout: 5000 }); await page.waitForTimeout(wait); };
const text = (page) => page.evaluate(() => document.querySelector('#yk-stage').textContent.replace(/\s+/g, ' '));
const screenOf = (page) => page.evaluate(() => (window.ykShell ? window.ykShell.state().screen : ''));
const onScreen = (page, name) => page.waitForFunction((n) => window.ykShell && window.ykShell.state().screen === n, name, { timeout: 5000, polling: 10 });
/* until every finite animation has ended (endless idle loops left out) */
const settle = (page, ms = 5000) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity), null, { timeout: ms, polling: 30 }).catch(() => {});
/* the inspector on a look, and its screenshot (check/out/mp-<name>.png); settled first unless still is false */
async function look(page, name, still = true) {
  if (still) await settle(page);
  const info = await inspect(page);
  await page.screenshot({ path: path.join(out, 'mp-' + name + '.png') });
  ok(!info.errors.length && !info.issues.length && !info.unresolved, name + ': the inspector found ' + J({ e: info.errors, i: info.issues, u: info.unresolved }));
  if (info.pad.length) { pads += info.pad.length; console.log('  PAD WARNING ' + name + ' ' + J(info.pad)); }
  return info;
}

/* the path's pieces: the week shown, the red line and its new leg, the count, Yaoki, the stamp card's cells, the nodes,
   the bubble, and the finite animations still running */
const pieces = (page) => page.evaluate(() => {
  const st = document.querySelector('#yk-stage');
  const names = (el) => (el ? el.getAnimations().map((a) => a.animationName) : []);
  const cs = (el) => (el ? getComputedStyle(el) : {});
  const svg = st.querySelector('svg[width="390"]');
  const lines = svg ? [...svg.querySelectorAll('polyline')] : [];
  const pts = (el) => (el && (el.getAttribute('points') || '').trim() ? el.getAttribute('points').trim().split(/\s+/).map((p) => p.split(',').map(Number)) : []);
  const yk = st.querySelector('svg[aria-label^="Yaoki"]');
  const g = yk && yk.querySelector(':scope > g');
  const chip = st.querySelector('[role="img"][aria-label$="stamped"]');
  const count = chip && chip.lastElementChild;
  const card = st.querySelector('[role="img"][aria-label^="Stamp card"]');
  const bubble = [...st.querySelectorAll('[aria-hidden="true"]')].find((el) => /おかえり|一週間/.test(el.textContent));
  const box = svg ? svg.getBoundingClientRect() : { left: 0, top: 0 };
  const nodes = [...st.querySelectorAll('[aria-label^="Day "]')].map((n) => {
    const r = n.getBoundingClientRect();
    return { aria: n.getAttribute('aria-label'), an: names(n), hana: !!n.querySelector('svg'), x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top };
  });
  return {
    week: +((st.textContent.match(/Week (\d+) of/) || [])[1] || 0),
    red: pts(lines[1]), leg: pts(lines[2]), legAn: names(lines[2]), legOff: cs(lines[2]).strokeDashoffset,
    count: count ? count.textContent.trim() : '', countAn: names(count), countScale: cs(count).scale,
    yk: yk ? { label: yk.getAttribute('aria-label'), an: names(g).concat(cs(g).animationName === 'none' ? [] : [cs(g).animationName]), tf: cs(g).transform, left: cs(yk.querySelector('circle[cx="39"][r="4"]')).opacity, mouth: (yk.querySelector('path[stroke-width="2.5"]') || { getAttribute: () => '' }).getAttribute('d') } : null,
    cells: card ? [...card.children].map((c) => ({ t: c.textContent.trim(), an: names(c), scale: cs(c).scale, hana: !!c.querySelector('svg') })) : [],
    nodes,
    bubble: bubble ? { t: bubble.textContent.trim(), an: names(bubble).concat(cs(bubble).animationName === 'none' ? [] : [cs(bubble).animationName]), op: cs(bubble).opacity, r: bubble.getBoundingClientRect().toJSON() } : null,
    running: document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().iterations !== Infinity).map((a) => a.animationName || 'web animation'),
  };
});
/* a transform at rest: none, or the identity a keyframe's none leaves as the computed value */
const rest = (tf) => tf === 'none' || tf === 'matrix(1, 0, 0, 1, 0, 0)';
const near = (a, b) => !!a && !!b && Math.abs(a[0] - b.x) <= 1.5 && Math.abs(a[1] - b.y) <= 1.5;
const uniq = (list) => [...new Set(list)];

/* ---------- M1: every static Yaoki breathes and blinks ---------- */
async function m1(browser) {
  console.log('M1: the static Yaoki breathe and blink with &motion=1, and are still in test mode');
  const where = [
    ['Main', 'screen=Main&plan=demo&day=17&ykdate=2026-10-14'],
    ['Goal', 'screen=Goal&ykdate=2026-11-18'],
    ['Goal, re-plan', 'screen=Goal&plan=demo&day=17&ykdate=2026-10-14'],
    ['Notebook', 'screen=Notebook&plan=demo&day=17&ykdate=2026-10-14'],
    ['Readiness', 'screen=Readiness&plan=demo&day=17&ykdate=2026-10-14'],
    ['Today', 'screen=Today&plan=demo&day=17&ykdate=2026-10-14'],
  ];
  for (const [name, q] of where) {
    for (const motion of [true, false]) {
      const page = await open(browser, q + (motion ? '&motion=1' : ''));
      const ys = await page.evaluate(() => [...document.querySelectorAll('#yk-stage svg[aria-label^="Yaoki"]:not([data-yk-live])')].map((svg) => {
        const inf = (el, n) => el.getAnimations().some((a) => a.animationName === n && a.effect.getComputedTiming().iterations === Infinity);
        const circles = [...svg.querySelectorAll('circle')];
        return { breathe: inf(svg, 'yk-m-breathe'), blink: circles.filter((c) => inf(c, 'yk-m-blink')).length, circles: circles.length, still: document.documentElement.classList.contains('yk-still') };
      }));
      if (name === 'Today' && !ys.length) { if (motion) console.log('  (Today draws no static Yaoki of its own)'); await page.close(); continue; }
      ok(ys.length > 0, name + ': a static Yaoki was expected');
      if (motion) ys.forEach((y, k) => ok(!y.still && y.breathe && y.circles > 0 && y.blink === y.circles, `${name}: Yaoki ${k + 1} should breathe, and every eye blink, with &motion=1; got ${J(y)}`));
      else ys.forEach((y, k) => ok(y.still && !y.breathe && !y.blink, `${name}: Yaoki ${k + 1} should be still in test mode (yk-still); got ${J(y)}`));
      await page.close();
    }
  }
}

/* ---------- M2: Goal, the first eye painted ---------- */
const eyeParts = (page) => page.evaluate(() => {
  const svg = document.querySelector('#yk-stage svg[aria-label^="Yaoki"]');
  const cs = (el) => getComputedStyle(el);
  const names = (el) => el.getAnimations().map((a) => a.animationName);
  const pupil = svg.querySelector('circle[cx="61"][r="4"][fill="#1B2440"]').parentElement;
  const ring = svg.querySelector('circle[cx="61"][r="4"][fill="none"]');
  const brush = svg.querySelector('path[stroke="#C98B4F"]').parentElement;
  const hop = svg.querySelector(':scope > g');
  const line = [...document.querySelectorAll('#yk-stage div')].find((d) => d.textContent.includes('片目が入りました') && !d.querySelector('div'));
  return {
    label: svg.getAttribute('aria-label'), overflow: cs(svg).overflow,
    pupil: { op: cs(pupil).opacity, tf: cs(pupil).transform, an: names(pupil) },
    ring: { op: cs(ring).opacity, an: names(ring) },
    brush: { op: cs(brush).opacity, an: names(brush) },
    hop: { tf: cs(hop).transform, an: names(hop) },
    line: line ? { op: cs(line).opacity, tf: cs(line).transform, an: names(line) } : null,
    running: document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().iterations !== Infinity).map((a) => a.animationName),
  };
});
async function m2(browser, reduced) {
  console.log(reduced ? 'M2 under reduced motion: the eye and the line simply appear' : 'M2: Paint the first eye');
  const page = await open(browser, 'screen=Goal&ykdate=2026-11-18', { reduced });
  const before = await eyeParts(page);
  ok(before.label === 'Yaoki, a daruma with both eyes still blank' && before.pupil.op === '0' && !before.line, 'before the tap both eyes are blank: ' + J(before));
  await page.locator('button:has-text("Paint the first eye")').first().click({ timeout: 5000 });
  await page.waitForTimeout(50);
  const s0 = await eyeParts(page);
  if (!reduced) {
    ok(s0.brush.an.includes('yk-m-brush') && s0.pupil.an.includes('yk-m-eye') && s0.ring.an.includes('yk-m-ring') && s0.hop.an.includes('yk-m-hop') && !!s0.line && s0.line.an.includes('yk-up'),
      'the brush (yk-m-brush), the pupil (yk-m-eye), the ring (yk-m-ring), the hop (yk-m-hop) and the line (yk-up) should play: ' + J(s0));
    ok(['yk-m-brush', 'yk-m-eye', 'yk-m-ring', 'yk-m-hop', 'yk-up'].every((n) => s0.running.includes(n)), 'the paint should be under way, got ' + J(s0.running));
    ok(s0.overflow === 'visible', 'the drawing lets the brush come in from outside its box (overflow visible)');
    await settle(page);
  } else {
    ok(!s0.running.length, '50 ms after the tap nothing should move, got ' + J(s0.running));
  }
  const s1 = await eyeParts(page);
  ok(s1.pupil.op === '1' && rest(s1.pupil.tf), 'the pupil should end painted in, at rest: ' + J(s1.pupil));
  ok(s1.ring.op === '0' && s1.brush.op === '0', 'the ink ring and the brush should end out of sight: ' + J({ ring: s1.ring, brush: s1.brush }));
  ok(rest(s1.hop.tf), 'Yaoki should end at rest, got ' + s1.hop.tf);
  ok(!!s1.line && s1.line.op === '1' && rest(s1.line.tf), 'the line 片目が入りました should be up: ' + J(s1.line));
  ok(s1.label === 'Yaoki, a daruma with one eye painted', 'his label should say one eye painted, got ' + s1.label);
  if (!reduced) await look(page, 'goal-painted');
  await page.close();
}

/* ---------- M5 to M7: a day stamped, through Reading and Today ---------- */
async function dayStamped(browser, reduced) {
  console.log(reduced ? 'A day stamped under reduced motion: the leg drawn, nothing moving' : 'M5 to M7: a day stamped (day 17 of the sample plan, its reading the last part)');
  const p = demo({ 17: { g: 3, k: 1, l: 1 } }, 17);
  const page = await open(browser, 'screen=Reading&ykdate=2026-10-11&plan=' + enc(p), { reduced });
  await tap(page, 'button[aria-pressed] >> nth=0', 200);
  await tap(page, 'button:has-text("Check")', 300);
  await tap(page, 'a:has-text("Next")', 500);
  ok((await screenOf(page)) === 'Today', 'Next should lead to Today');
  await page.locator('a[aria-label="Back to the week path"]').first().click({ timeout: 5000 });
  await onScreen(page, 'Main');
  await page.waitForTimeout(50);
  const s = await pieces(page);
  /* day 17 is day 4 of week 3: the leg runs from its node to day 5's, the red line up to day 4 */
  const n4 = s.nodes.find((n) => n.aria.startsWith('Day 4 of week 3'));
  const n5 = s.nodes.find((n) => n.aria.startsWith('Day 5 of week 3'));
  ok(s.week === 3 && !!n4 && !!n5, 'the path should show week 3 with days 4 and 5, got ' + J({ week: s.week, nodes: s.nodes.map((n) => n.aria) }));
  ok(s.leg.length === 2 && near(s.leg[0], n4) && near(s.leg[1], n5), 'the new leg should run from day 4 (just stamped) to day 5, got ' + J({ leg: s.leg, n4, n5 }));
  ok(s.red.length === 4 && near(s.red[3], n4), 'the red line should run to day 4, the leg on from there, got ' + J(s.red));
  if (!reduced) {
    ok(s.legAn.includes('yk-m-leg'), 'the leg should draw (yk-m-leg), got ' + J(s.legAn));
    ok(s.countAn.includes('yk-m-pulse') && s.count === '18', 'the count (18) should pulse (yk-m-pulse), got ' + J({ c: s.count, an: s.countAn }));
    ok(s.yk && s.yk.an.includes('yk-m-hop'), 'Yaoki should hop (yk-m-hop), got ' + J(s.yk));
    ok(n4.an.includes('yk-stamp') && s.cells[3] && s.cells[3].an.includes('yk-stamp'), 'the day just stamped should press its 済 on the path and the card (yk-stamp)');
    ok(s.cells.filter((c, j) => j !== 3 && c.an.length).length === 0, 'no other cell should move: ' + J(s.cells.map((c) => c.an)));
    await look(page, 'day-stamped');
  } else {
    ok(!s.running.length, '50 ms after the path opens nothing should move, got ' + J(s.running));
  }
  const r = await pieces(page);
  ok(r.legOff === '0px' || r.legOff === '0', 'the leg should end drawn (dash offset 0), got ' + r.legOff);
  ok(r.yk && rest(r.yk.tf) && (r.countScale === '1' || r.countScale === 'none'), 'Yaoki and the count should end at rest: ' + J({ tf: r.yk && r.yk.tf, scale: r.countScale }));
  ok(r.yk && r.yk.mouth === 'M41 54c5 5 13 5 18 0', 'Yaoki should smile after work today, got ' + (r.yk && r.yk.mouth));
  if (!reduced) {
    /* once: the Notebook and back plays none of it again, and the line now simply runs to day 5 */
    await tap(page, 'nav a:has-text("Notebook")', 500);
    await tap(page, 'nav a:has-text("Path")', 120);
    const t = await pieces(page);
    ok(!t.leg.length && !t.legAn.length && !t.countAn.length && t.yk && !t.yk.an.length, 'after another screen the leg, the pulse and the hop should not play again: ' + J({ leg: t.leg, legAn: t.legAn, c: t.countAn, yk: t.yk && t.yk.an }));
    ok(t.nodes.every((n) => !n.an.includes('yk-stamp')) && t.cells.every((c) => !c.an.includes('yk-stamp')), 'after another screen the stamp should not press again (design-12)');
    ok(t.red.length === 5, 'the red line should now run to day 5, got ' + t.red.length + ' points');
  }
  await page.close();
}

/* ---------- M7: a welcome back ---------- */
async function welcome(browser, reduced) {
  console.log(reduced ? 'A welcome back under reduced motion: the bubble only' : 'M7: a welcome back after a gap (last seen 2026-11-10, today 2026-11-18)');
  const page = await open(browser, 'screen=Main&plan=demo&day=17&ykdate=2026-11-18&games=' + enc({ last: '2026-11-10' }), { reduced });
  let s = await pieces(page);
  if (!reduced) {
    ok(s.yk && s.yk.an.includes('yk-m-getup'), 'Yaoki should get up (yk-m-getup), got ' + J(s.yk));
    ok(!!s.bubble && s.bubble.t === 'おかえり！' && s.bubble.an.includes('yk-m-bubble'), 'the bubble おかえり！ should show (yk-m-bubble), got ' + J(s.bubble));
    await page.waitForTimeout(900);
    await look(page, 'welcome-bubble', false);
    await settle(page);
  } else {
    ok(!s.running.length && s.yk && rest(s.yk.tf), '50 ms on nothing should move and Yaoki stand: ' + J({ r: s.running, tf: s.yk && s.yk.tf }));
    ok(!!s.bubble && s.bubble.op === '1' && !s.bubble.an.length, 'the bubble おかえり！ should show still, got ' + J(s.bubble));
    await page.waitForTimeout(3300);
    s = await pieces(page);
    ok(!s.bubble, 'the bubble should go when its time is over');
  }
  await tap(page, 'nav a:has-text("Notebook")', 500);
  await tap(page, 'nav a:has-text("Path")', 120);
  s = await pieces(page);
  ok(s.yk && !s.yk.an.length && !s.bubble, 'after another screen the welcome should not play again: ' + J({ yk: s.yk, b: s.bubble }));
  await page.close();
}

/* where the bubble sits: inside the card and the frame, clear of the title, the arrows and Yaoki's face */
const bubbleFits = (page) => page.evaluate(() => {
  const st = document.querySelector('#yk-stage');
  const b = [...st.querySelectorAll('[aria-hidden="true"]')].find((el) => /おかえり|一週間/.test(el.textContent));
  if (!b) return 'no bubble';
  const r = b.getBoundingClientRect();
  const week = st.querySelector('[role="img"][aria-label^="Stamp card"]').parentElement;
  const card = week.getBoundingClientRect();
  const hit = (q) => { const x = q.getBoundingClientRect(); return !(x.right <= r.left || x.left >= r.right || x.bottom <= r.top || x.top >= r.bottom); };
  /* the card's first row: the title column, the arrows and Yaoki */
  const title = week.firstElementChild.firstElementChild;
  const bad = [];
  if (r.left < card.left || r.right > card.right || r.left < 0 || r.right > 390 || r.top < 0) bad.push('outside the card or the frame ' + JSON.stringify(r.toJSON()));
  st.querySelectorAll('button[aria-label$="week"]').forEach((x) => { if (hit(x)) bad.push('over ' + x.getAttribute('aria-label')); });
  if (title && hit(title)) bad.push('over the title');
  if (b.scrollWidth > b.clientWidth + 1) bad.push('its words cut');
  return bad.join('; ');
});

/* ---------- M8: a week filled ---------- */
async function weekFilled(browser) {
  console.log('M8: a week filled (the week 3 test answered to its end)');
  const p = demo({ 17: DONE, 18: DONE, 19: DONE }, 20);
  const page = await open(browser, 'screen=WeekTest&ykdate=2026-10-14&plan=' + enc(p));
  await tap(page, 'button:has-text("Start the test")', 400);
  let n = 0;
  for (; n < 80; n++) {
    await page.locator('button[aria-pressed] >> nth=0').first().click({ timeout: 5000 });
    await page.waitForTimeout(60);
    const fin = await page.locator('button:has-text("Finish")').count();
    await page.locator(fin ? 'button:has-text("Finish")' : 'button:has-text("Next")').first().click({ timeout: 5000 });
    await page.waitForTimeout(120);
    if (fin) break;
  }
  await page.waitForTimeout(500);
  ok((await text(page)).includes('Week 3: 7 of 7'), 'the result should show the full week 3 card after ' + (n + 1) + ' questions');
  await page.locator('a[href="Main.dc.html"]').last().click({ timeout: 5000 });
  await onScreen(page, 'Main');
  await page.waitForTimeout(50);
  const s = await pieces(page);
  ok(s.week === 3, 'the path should open on the week just filled, week 3, got ' + s.week);
  ok(s.cells.length === 7 && s.cells.every((c) => c.t === '済'), 'the card should hold seven 済: ' + J(s.cells.map((c) => c.t)));
  ok(s.cells.slice(0, 6).every((c) => c.an.includes('yk-m-pulse')) && s.cells[6].an.includes('yk-stamp'), 'six stamps should pulse in a wave (yk-m-pulse) and the test day press its 済 (yk-stamp): ' + J(s.cells.map((c) => c.an)));
  ok(!!s.bubble && s.bubble.t === '一週間 済！' && s.bubble.an.includes('yk-m-bubble'), 'Yaoki should say 一週間 済！ (yk-m-bubble), got ' + J(s.bubble));
  ok(s.yk && s.yk.an.includes('yk-m-hop'), 'Yaoki should hop, got ' + J(s.yk));
  const fit = await bubbleFits(page);
  ok(!fit, 'the bubble 一週間 済！ should fit (design-2 kept it room): ' + fit);
  await page.waitForTimeout(700);
  await look(page, 'week-filled', false);
  await settle(page);
  const r = await pieces(page);
  ok(r.cells.every((c) => c.scale === '1' || c.scale === 'none'), 'the stamps should end at rest: ' + J(r.cells.map((c) => c.scale)));
  /* once: a week browsed, or another screen, ends it; the path then opens on the day to work on */
  await tap(page, 'nav a:has-text("Notebook")', 500);
  await tap(page, 'nav a:has-text("Path")', 120);
  const t = await pieces(page);
  ok(t.week === 4 && t.cells.every((c) => !c.an.length) && !t.bubble, 'after another screen the path should open on week 4, the wave over: ' + J({ w: t.week, b: t.bubble }));
  await page.close();
}
/* the same moment under reduced motion: here the week is filled by day 19's reading (the test taken already) */
async function weekFilledStill(browser) {
  console.log('A week filled under reduced motion: the bubble only');
  const p = demo({ 17: DONE, 18: DONE, 19: { g: 3, k: 1, l: 1 }, 20: { t: 1 } }, 19);
  const page = await open(browser, 'screen=Reading&ykdate=2026-10-14&plan=' + enc(p), { reduced: true });
  await tap(page, 'button[aria-pressed] >> nth=0', 200);
  await tap(page, 'button:has-text("Check")', 300);
  await tap(page, 'a:has-text("Next")', 500);
  await page.locator('a[aria-label="Back to the week path"]').first().click({ timeout: 5000 });
  await onScreen(page, 'Main');
  await page.waitForTimeout(50);
  const s = await pieces(page);
  ok(s.week === 3 && s.cells.every((c) => c.t === '済'), 'the path should open on the full week 3, got ' + J({ w: s.week, c: s.cells.map((c) => c.t) }));
  ok(!s.running.length, '50 ms on nothing should move, got ' + J(s.running));
  ok(s.cells.every((c) => c.scale === '1' || c.scale === 'none') && s.yk && rest(s.yk.tf), 'the stamps and Yaoki should be at rest: ' + J({ c: s.cells.map((c) => c.scale), tf: s.yk && s.yk.tf }));
  ok(!!s.bubble && s.bubble.t === '一週間 済！' && s.bubble.op === '1' && !s.bubble.an.length, 'the bubble 一週間 済！ should show still, got ' + J(s.bubble));
  await page.close();
}

/* ---------- M9: the day's はなまる, the exam day and after, the second eye ---------- */
async function m9(browser) {
  console.log('M9: the day\'s はなまる, the exam day, the result and the second eye');
  let page = await open(browser, 'screen=Main&plan=demo&day=17&ykdate=2026-10-14&games=' + enc({ hana: { '2026-10-10': 1 } }));
  let s = await pieces(page);
  const d3 = s.nodes.find((n) => n.aria.startsWith('Day 3 of week 3'));
  /* its name says so in English, as the hub names a はなまる (hanamaru): no Japanese inside an English name (K3) */
  ok(!!d3 && d3.hana && /hanamaru/.test(d3.aria) && /, done/.test(d3.aria), 'day 16 (day 3 of week 3) should show its はなまる and say so: ' + J(d3));
  ok(s.nodes.filter((n) => n.hana).length === 1 && s.cells[2] && s.cells[2].hana && s.cells.filter((c) => c.hana).length === 1 && s.cells[2].t === '済', 'only day 16 has the badge, on the path and the card, beside its 済: ' + J(s.cells));
  await look(page, 'hanamaru');
  await page.close();

  page = await open(browser, 'screen=Main&plan=demo&day=17&ykdate=2026-12-06');
  let call = await page.evaluate(() => { const ti = [...document.querySelectorAll('#yk-stage div')].find((d) => d.textContent.trim() === 'いってらっしゃい！'); const c = ti && ti.parentElement; return c ? { t: c.textContent.replace(/\s+/g, ' ').trim(), links: c.querySelectorAll('a, button').length } : null; });
  ok(!!call && /EXAM DAY/.test(call.t) && /Good luck today\./.test(call.t) && call.links === 0 && !/おつかれ|Next goal/.test(await text(page)), 'the exam day: いってらっしゃい！ Good luck today., with no button: ' + J(call));
  await look(page, 'exam-day');
  await page.close();

  page = await open(browser, 'screen=Main&plan=demo&day=17&ykdate=2026-12-07');
  call = await page.evaluate(() => {
    /* the lines a text takes (a clamp hides those past its count) */
    const lines = (el) => { const rg = document.createRange(); rg.selectNodeContents(el); let n = 0; let last = -1e9; [...rg.getClientRects()].filter((q) => q.width > 0).map((q) => q.top).sort((a, b) => a - b).forEach((t) => { if (t - last > 8) { n += 1; last = t; } }); return n; };
    const ti = [...document.querySelectorAll('#yk-stage div')].find((d) => d.textContent.trim() === '試験おつかれさま');
    const c = ti && ti.parentElement;
    if (!c) return null;
    const sub = [...c.querySelectorAll('div')].find((d) => d.textContent.trim() === 'Had your result? Paint the second eye.');
    return { t: c.textContent.replace(/\s+/g, ' ').trim(), cut: sub ? lines(sub) > +getComputedStyle(sub).webkitLineClamp : 'missing', link: c.querySelector('a') ? c.querySelector('a').textContent.replace(/\s+/g, ' ').trim() : '' };
  });
  ok(!!call && call.cut === false && /結果は？/.test(call.link) && /Your result/.test(call.link), 'the day after: 試験おつかれさま, the line whole, 結果は？ Your result: ' + J(call));
  await look(page, 'exam-after');
  await tap(page, 'a:has-text("結果は？")', 500);
  ok((await screenOf(page)) === 'Eyes', '結果は？ should open the second eye (Eyes), got ' + (await screenOf(page)));
  await page.close();

  page = await open(browser, 'screen=Main&plan=demo&day=17&ykdate=2026-12-20&games=' + enc({ eyes: { two: '2026-12-20', exam: '2026-12-06' } }));
  s = await pieces(page);
  ok((await text(page)).includes('両目が入りました') && (await text(page)).includes('Both eyes are painted.'), 'once passed: 両目が入りました');
  ok(s.yk && s.yk.left === '1' && s.yk.label === 'Yaoki, a daruma with both eyes painted', 'once passed Yaoki has his second eye: ' + J(s.yk));
  await look(page, 'both-eyes');
  await tap(page, 'a:has-text("Next goal")', 500);
  ok((await screenOf(page)) === 'Goal' && (await text(page)).includes('プランを変える'), 'Next goal should open the goal screen to re-plan');
  await page.close();
  /* a later plan for another exam shows one eye again */
  page = await open(browser, 'screen=Main&plan=demo&day=17&ykdate=2026-10-14&games=' + enc({ eyes: { two: '2026-07-20', exam: '2026-07-05' } }));
  s = await pieces(page);
  ok(s.yk && s.yk.left === '0' && /one eye/.test(s.yk.label), 'eyes kept for another exam leave this plan\'s Yaoki with one eye: ' + J(s.yk));
  await page.close();
}

/* ---------- the review findings ---------- */
async function findings(browser) {
  console.log('Findings: the goal screen');
  /* journey-14: the default session, chosen once; journey-16: the download line; journey-19, design-19: the level label */
  let page = await open(browser, 'screen=Goal&ykdate=2026-11-18');
  let t = await text(page);
  ok(t.includes('2027年7月4日'), 'journey-14: the first goal should preselect the first session that covers the course (July 2027)');
  for (const pace of ['30分', '60分', '45分']) {
    await tap(page, `button:has-text("${pace}")`, 250);
    ok((await text(page)).includes('2027年7月4日'), 'journey-14: the date should stay as chosen when the pace changes (' + pace + ')');
  }
  ok(/52 MB/.test(t) && /Wi-Fi/.test(t), 'journey-16: the first goal should say the sound (about 52 MB) downloads in the background, best on Wi-Fi');
  const level = await page.evaluate(() => ({ buttons: [...document.querySelectorAll('#yk-stage button')].filter((b) => b.textContent.trim() === 'N1').length, label: [...document.querySelectorAll('#yk-stage div')].some((d) => d.textContent.trim() === 'N1') }));
  ok(level.buttons === 0 && level.label && t.includes('N5〜N2は別のアプリです。'), 'journey-19, design-19: the level is a label, not a button, and the note stays: ' + J(level));
  await look(page, 'goal-first');
  await langCheck(page, 'goal, first');
  await small(page, 'goal, first');
  await presses(page, 'goal, first', ['button:has-text("Paint the first eye")']);
  await tap(page, 'button[aria-haspopup="dialog"]', 400);
  await presses(page, 'goal, the sheet', ['[role=dialog] button:has-text("Confirm")']);
  await tap(page, '[role=dialog] button[aria-pressed] >> nth=0', 200);
  await tap(page, '[role=dialog] button:has-text("Confirm")', 400);
  t = await text(page);
  ok(t.includes('2026年12月6日') && t.includes('Choose July 2027 for all 48 lessons.'), 'journey-14: a date too close for the course names the way out, Choose July 2027 for all 48 lessons');
  /* a11y-15: the warning and the days-left pill pass AA on their tints */
  const pairs = await page.evaluate(() => {
    const bg = (el) => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c; } return 'rgb(255, 255, 255)'; };
    const warn = [...document.querySelectorAll('#yk-stage div')].find((d) => d.textContent.startsWith('At ') && !d.querySelector('div'));
    const pill = [...document.querySelectorAll('#yk-stage div')].find((d) => /^あと\d+日$/.test(d.textContent.trim()));
    return [warn ? [getComputedStyle(warn).color, bg(warn)] : null, pill ? [getComputedStyle(pill).color, bg(pill)] : null];
  });
  ok(pairs.every(Boolean), 'a11y-15: the warning and the pill should be there');
  pairs.filter(Boolean).forEach(([fg, bgc]) => ok(contrast(fg, bgc) >= 4.5, `a11y-15: ${fg} on ${bgc} is ${contrast(fg, bgc).toFixed(2)}:1, under 4.5`));
  await look(page, 'goal-december');
  await tap(page, 'button:has-text("Paint the first eye")', 200);
  await presses(page, 'goal, painted', ['a:has-text("Start")']);
  await page.close();

  /* engine-2: re-planning 11 days before the exam keeps the exam, in the constructor and as the pace changes */
  page = await open(browser, 'screen=Goal&plan=demo&day=17&ykdate=2026-11-25');
  t = await text(page);
  ok(t.includes('2026年12月6日') && t.includes('あと11日'), 'engine-2: re-planning 11 days before the exam should keep it');
  await tap(page, 'button:has-text("30分")', 300);
  ok((await text(page)).includes('2026年12月6日'), 'engine-2: the exam should stay after a pace tap');
  await tap(page, 'button[aria-haspopup="dialog"]', 400);
  const first = await page.evaluate(() => { const b = document.querySelector('[role=dialog] button[aria-pressed]'); return b ? b.textContent.replace(/\s+/g, ' ') + ' ' + b.getAttribute('aria-pressed') : ''; });
  ok(/2026年12月6日/.test(first) && /true$/.test(first), 'engine-2: the sheet should list the plan\'s exam first, chosen: ' + first);
  await tap(page, '[role=dialog] button:has-text("Confirm")', 400);
  await langCheck(page, 'goal, re-plan near the exam');
  await tap(page, 'a:has-text("Update the plan")', 600);
  const kept = await page.evaluate(() => { const s = window.ykShell.state(); return { screen: s.screen, exam: s.plan && s.plan.exam, pace: s.plan && s.plan.pace }; });
  ok(kept.screen === 'Main' && kept.exam === '2026-12-06' && kept.pace === 30, 'engine-2: Update the plan should keep the exam, at 30 minutes: ' + J(kept));
  await page.close();

  /* engine-4: the re-plan card counts, from today on, only what is not done: with today's lesson half done (p.g 2) the
     figures are all the new plan holds once every day of it is done */
  page = await open(browser, 'screen=Goal&ykdate=2026-10-11&plan=' + enc(demo({ 17: { g: 2 } }, 17)));
  await tap(page, 'button:has-text("30分")', 300);
  const want = await page.evaluate(() => {
    const N1 = window.ykN1;
    const plan = window.ykShell.state().plan;
    const r = N1.replan(plan, { exam: plan.exam, pace: 30 });
    r.days.forEach((x) => { x.p = x.t === 1 ? { t: 1 } : x.t === 2 ? { v: 1, r: 1, l: 1 } : { g: 3, k: 1, r: 1, l: 1 }; });
    const pr = N1.progress(r);
    return { g: pr.g, k: String(pr.k).replace(/\B(?=(\d{3})+(?!\d))/g, ','), f: r.cov ? r.cov.f : 1 };
  });
  t = await text(page);
  ok(want.f < 1 && t.includes('covers ' + want.g + ' of 48 lessons and ' + want.k + ' of 1,113 kanji in all'), 'engine-4: the card should count ' + want.g + ' lessons and ' + want.k + ' kanji in all (today\'s half-done lesson included), got: ' + (t.match(/At 30 minutes[^.]*\./) || [''])[0]);
  await page.close();

  console.log('Findings: the week path');
  /* journey-17, design-18: the behind strip has room and opens the plan in one tap; the card says the missed days move on */
  page = await open(browser, 'screen=Main&plan=demo&day=17&ykdate=2026-10-17');
  const strip = await page.evaluate(() => {
    const a = [...document.querySelectorAll('#yk-stage a')].find((x) => x.textContent.trim() === 'Change the plan');
    if (!a) return null;
    const r = a.getBoundingClientRect();
    const pill = a.parentElement.getBoundingClientRect();
    const card = document.querySelector('#yk-stage [role="img"][aria-label^="Stamp card"]').parentElement.getBoundingClientRect();
    return { w: r.width, h: r.height, top: r.top, pill: pill.height, cardBottom: card.bottom, behind: (a.parentElement.textContent.match(/(\d+) days behind/) || [])[1] };
  });
  ok(!!strip && strip.pill === 36 && strip.w >= 44 && strip.h >= 44 && strip.top >= strip.cardBottom, 'design-18: the pill should be 36 px, its link 44 x 44 at least and clear of the week card: ' + J(strip));
  await look(page, 'behind');
  await tap(page, 'a:has-text("Change the plan")', 500);
  t = await text(page);
  ok((await screenOf(page)) === 'Goal' && t.includes('プランを変える'), 'journey-17: Change the plan on the strip should open the plan itself, in one tap');
  ok(!!strip && t.includes('The ' + strip.behind + ' missed days move on: nothing is lost.'), 'journey-17: the re-plan card should say the ' + (strip && strip.behind) + ' missed days move on');
  ok(!/52 MB/.test(t), 'journey-16: the download line belongs to the first goal only');
  await look(page, 'goal-replan-behind');
  await langCheck(page, 'goal, re-plan');
  await small(page, 'goal, re-plan');
  await presses(page, 'goal, re-plan', ['a:has-text("Update the plan")']);
  await page.close();

  /* journey-19, design-19: the chip is named for the menu it opens; a11y-14, a11y-6, design-21, design-16 on the path */
  page = await open(browser, 'screen=Main&plan=demo&day=17&ykdate=2026-10-14');
  const order = await page.evaluate(() => {
    const region = document.querySelector('#yk-stage svg[width="390"]').parentElement;
    return [...region.querySelectorAll('a, button')].map((el) => el.getAttribute('aria-label') || el.textContent.replace(/\s+/g, ' ').trim());
  });
  const k = order.findIndex((x) => /^Day 4 of week 3/.test(x));
  ok(k >= 0 && /はじめる|つづける/.test(order[k + 1] || '') && /^Day 5 of week 3/.test(order[k + 2] || ''), 'a11y-14: the open day\'s card should come right after its node, before day 5: ' + J(order));
  await langCheck(page, 'path');
  await small(page, 'path');
  await presses(page, 'path', ['a[aria-label^="Day 4 of week 3"]', 'a:has-text("はじめる")', 'a[aria-label^="Day 7 of week 3"]']);
  await tap(page, 'button[aria-label="Level N1, open the menu"]', 400);
  ok((await page.locator('[role="dialog"][aria-label="Menu"]').count()) === 1, 'journey-19: the chip, named for the menu, should open it');
  await page.close();
  /* the open-early sheet's Open */
  page = await open(browser, 'screen=Main&plan=demo&day=17&ykdate=2026-10-11');
  await tap(page, 'button[aria-label$="locked. Open early"] >> nth=0', 400);
  await presses(page, 'path, open-early sheet', ['[role=dialog] a:has-text("Open")']);
  await page.close();

  /* engine-1: a review day missed before the plan was changed (N.passed) no longer stops the red line */
  const p1 = JSON.parse(JSON.stringify(N.demo()));
  p1.days.forEach((x, i) => { if (i < 57) x.p = doneP(x); });
  p1.set = p1.days[58].d;
  p1.open = null;
  ok(N.passed(p1, 57) && N.current(p1) === 58, 'engine-1 set-up: day 57 is passed over and day 58 is the day to work on');
  page = await open(browser, 'screen=Main&ykdate=' + p1.days[58].d + '&plan=' + enc(p1));
  const s = await pieces(page);
  const d3 = s.nodes.find((n) => /^Day 3 of week 9/.test(n.aria));
  ok(s.week === 9 && s.red.length === 3 && near(s.red[2], d3), 'engine-1: the red line should run past day 2 (passed over) to day 3, the day to work on, got ' + J({ w: s.week, red: s.red, d3 }));
  ok(!(await text(page)).includes('days behind'), 'engine-1: a day passed over is not behind');
  /* the review day's call-out names its reading and listening too, its line whole */
  const sub = await page.evaluate(() => {
    const lines = (el) => { const rg = document.createRange(); rg.selectNodeContents(el); let n = 0; let last = -1e9; [...rg.getClientRects()].filter((q) => q.width > 0).map((q) => q.top).sort((a, b) => a - b).forEach((t) => { if (t - last > 8) { n += 1; last = t; } }); return n; };
    const el = [...document.querySelectorAll('#yk-stage div')].find((d) => /^\d+問 · /.test(d.textContent.trim()) && !d.querySelector('div'));
    return el ? { t: el.textContent.trim(), lines: lines(el), clamp: +getComputedStyle(el).webkitLineClamp } : null;
  });
  ok(!!sub && /読解/.test(sub.t) && /聴解/.test(sub.t) && sub.lines <= sub.clamp, 'a review day\'s call-out should name its reading and listening, whole: ' + J(sub));
  await look(page, 'passed-over');
  await page.close();

  /* design-2: every week's title and English line fit; the welcome bubble fits too */
  page = await open(browser, 'screen=Main&plan=demo&day=17&ykdate=2026-11-18&games=' + enc({ last: '2026-11-10' }));
  const fit = await bubbleFits(page);
  ok(!fit, 'design-2: the bubble おかえり！ should fit: ' + fit);
  for (let i = 0; i < 2; i++) await tap(page, 'button[aria-label="Previous week"]', 150);
  const seen = [];
  for (let wk = 1; wk <= 11; wk++) {
    const head = await page.evaluate(() => {
      const col = document.querySelector('#yk-stage [role="img"][aria-label^="Stamp card"]').parentElement.firstElementChild.firstElementChild;
      const [, title, en] = col.children;
      /* a one-line clamp cuts the text when it would take a second line */
      const lines = (el) => { const rg = document.createRange(); rg.selectNodeContents(el); let n = 0; let last = -1e9; [...rg.getClientRects()].filter((q) => q.width > 0).map((q) => q.top).sort((a, b) => a - b).forEach((t) => { if (t - last > 8) { n += 1; last = t; } }); return n; };
      return { title: title.textContent.trim(), px: getComputedStyle(title).fontSize, en: en.textContent.trim(), cutT: lines(title) > 1, cutE: lines(en) > 1, h: col.getBoundingClientRect().height };
    });
    seen.push(head.title);
    ok(!head.cutT && !head.cutE, `design-2: week ${wk}'s title and English should fit: ${J(head)}`);
    if (wk === 2 || wk === 8) await look(page, 'week-' + wk);
    if (wk < 11) await tap(page, 'button[aria-label="Next week"]', 150);
  }
  ok(uniq(seen).length >= 9, 'design-2: the weeks should show the eight units and the review, got ' + J(uniq(seen)));
  await page.close();

  /* design-12: a day finished earlier (the open day, done) does not press its stamp again on a visit */
  page = await open(browser, 'screen=Main&plan=demo&day=16&ykdate=2026-10-14');
  const again = await page.evaluate(() => document.getAnimations().map((a) => a.animationName).filter((n) => n === 'yk-stamp'));
  ok(!again.length, 'design-12: a visit should press no stamp, got ' + J(again));
  await page.close();
}

/* a11y-6: Japanese only inside lang="ja", and no English name inside it */
async function langCheck(page, where) {
  const bad = await page.evaluate(() => {
    const root = document.querySelector('#yk-stage');
    const JA = /[　-ヿ㐀-鿿！-｠]/;
    const langOf = (el) => (el.closest('[lang]') || document.documentElement).getAttribute('lang');
    const res = [];
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const t = n.nodeValue.trim();
      if (t && JA.test(t) && !n.parentElement.closest('[aria-hidden="true"]') && langOf(n.parentElement) !== 'ja') res.push('Japanese outside lang=ja: ' + t.slice(0, 24));
    }
    root.querySelectorAll('[aria-label]').forEach((el) => { const l = el.getAttribute('aria-label'); if (/^[A-Za-z]/.test(l) && langOf(el) === 'ja') res.push('English name inside lang=ja: ' + l.slice(0, 40)); });
    return res;
  });
  ok(!bad.length, 'a11y-6, ' + where + ': ' + J(bad));
  return bad.length;
}
/* design-21: no text under 11 px */
async function small(page, where) {
  const bad = await page.evaluate(() => [...document.querySelectorAll('#yk-stage *')].filter((el) => el.tagName !== 'RT' && [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim()) && parseFloat(getComputedStyle(el).fontSize) < 11).map((el) => el.textContent.trim().slice(0, 16) + ' ' + getComputedStyle(el).fontSize));
  ok(!bad.length, 'design-21, ' + where + ': text under 11 px ' + J(bad));
}
/* design-16: the 3D buttons carry data-press, and only buttons with a flat shadow and no rotation do */
async function presses(page, where, sels) {
  for (const sel of sels) ok((await page.locator(sel).first().getAttribute('data-press', { timeout: 3000 }).catch(() => null)) !== null, 'design-16, ' + where + ': ' + sel + ' should carry data-press');
  const bad = await page.evaluate(() => [...document.querySelectorAll('#yk-stage [data-press]')].filter((el) => { const cs = getComputedStyle(el); return cs.boxShadow === 'none' || /rotate/.test(el.style.transform || ''); }).map((el) => el.textContent.trim().slice(0, 20)));
  ok(!bad.length, 'design-16, ' + where + ': data-press on a button with no shadow or a rotation: ' + J(bad));
}
/* WCAG contrast of two computed colours */
function contrast(a, b) {
  const lum = (c) => {
    const [r, g, bl] = String(c).match(/\d+(\.\d+)?/g).slice(0, 3).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

(async () => {
  const browser = await chromium.launch();
  const parts = [
    ['M1', () => m1(browser)],
    ['M2', () => m2(browser, false)],
    ['M2 reduced', () => m2(browser, true)],
    ['M5-M7', () => dayStamped(browser, false)],
    ['M5-M7 reduced', () => dayStamped(browser, true)],
    ['M7 welcome', () => welcome(browser, false)],
    ['M7 welcome reduced', () => welcome(browser, true)],
    ['M8', () => weekFilled(browser)],
    ['M8 reduced', () => weekFilledStill(browser)],
    ['M9', () => m9(browser)],
    ['findings', () => findings(browser)],
  ];
  for (const [name, run] of parts) {
    try { await run(); } catch (e) { ok(false, name + ' crashed: ' + String(e).split('\n')[0]); }
  }
  const noisy = [];
  allLogs.forEach(([where, logs]) => logs.filter((l) => !/Download the React DevTools/.test(l)).forEach((l) => noisy.push(where + ': ' + l)));
  ok(!noisy.length, 'the console should stay clean: ' + J(noisy.slice(0, 6)));
  if (pads) console.log(`PAD WARNINGS: ${pads} (content in the bottom 34 px)`);
  console.log(fails ? `MOTION PATH FAIL (${fails} failed checks)` : 'MOTION PATH PASS');
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('MOTION PATH CRASH', e); process.exit(1); });
