// The play-test fixes (C3, package fs) in the N1 app's own screens, its plan engine and its shell, proved against the
// app build:   YK_LEVEL=N1 bash run-app.sh fix-screens-n1.js      (ONLY=day1,k4 runs only the sections named)
//
// p-day-1   a plan naming a lesson, kanji or word the bank does not have: read without it (a save, the address, a
//           backup, whose summary says what is left out); a plan whose days cannot be read: a backup refused, a save
//           opens the goal screen with the notebook kept; view() and weekTheme() tolerate it; the N1 chip opens the menu
//           even when the week path's logic fails
// K4        (p-hub-5, p-day-5) a quick second tap at the place of a tap that changed the screen or loaded a backup is
//           stopped; a tap elsewhere goes through
// p-hub-15  Start over says the time and game settings stay
// p-a11y-7  the menu's credits are 11 px; the menu at its tallest stays inside the frame
// K6        (p-hub-1) back from 苦手をゲームで, the week test opens on its result, at rest; any other way out drops it
// p-day-2   the kanji and words lesson is saved done (k 1) at its last answer, and on opening on its score
// p-day-3   a week test while study days of its week are not taught: the 試 node asks first and offers the first day,
//           the intro says it, a miss on what was not taught stays out of the notebook (engine: weekLeft, unmet)
// p-day-4   Review keeps each answer as it is checked
// p-day-6   Goal's warning names what falls short, and the daily time that covers it all
// p-day-7   Change the plan moves a lesson part-way with its place in the drills (gn, gd)
// p-day-8   a review day's mixed review with its reading and listening still to do says so, and leads back to the day
// p-day-9   the mock's section title is whole with 1.5倍 and 2倍, the mark in the band's sub line
// p-day-10  a review day's Today line says what the mixed review holds
// p-day-11  Today's kanji card says "without handwriting" when the lesson went on without it
// K3        (p-a11y-1) WeekTest's, Review's and Write's live lines, and Review's reply notes: Japanese in lang="ja"
// K7        (p-a11y-4) Goal: focus to Start after the first eye, which is said; Star: focus to the next tile, Check, the
//           way on
// p-a11y-9  a card name ending in a question mark gets no full stop before Done
// p-ka-8    Listening and Review: a recording that does not play says so under the player, until a play is heard
// p-ka-9    Review's stand-in time for a lesson's quick listening item follows its line and replies
// (p-a11y-5, the whole design shrinking on a 390 x 700 screen, is the review's a11y-8, left for the rewrite of fit())
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { openBoard, inspect, site, out, BASE } = require('./rt-check.js');
const { course } = require('./level.js');

const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const enc = (o) => encodeURIComponent(JSON.stringify(o));
const J = (o) => JSON.stringify(o);
const copy = (o) => JSON.parse(JSON.stringify(o));
let browser;
let fontsCss;
let fails = 0;
let checks = 0;
const ok = (cond, msg) => { checks += 1; if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } return !!cond; };
const note = (msg) => console.log('  note: ' + msg);
async function section(key, name, fn) {
  if (ONLY && !ONLY.includes(key)) return;
  console.log(key + ': ' + name);
  try { await fn(); } catch (e) { ok(false, key + ': ' + String(e).split('\n')[0]); }
}

/* a screen of the app in test mode (index.html?yktest&…); o.prep(page) runs before it loads */
async function open(q, o = {}) {
  const { page, logs } = await openBoard(browser, 'TShell.dc.html?' + q, fontsCss, async (pg) => {
    if (o.clock) await pg.clock.install({ time: new Date(o.clock) });
    if (o.mute) await pg.route('**/sound*.js', (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
    if (o.held) await pg.addInitScript(heldBack);
    if (o.prep) await o.prep(pg);
  });
  page.yk = { logs };
  page.setDefaultTimeout(6000);
  return page;
}
/* the browser has audio but never lets it start: the context stays suspended (rt-check.js's HELDBACK) */
function heldBack() {
  class Held {
    constructor() { this.state = 'suspended'; this.destination = {}; this.currentTime = 0; }
    resume() { return Promise.resolve(); }
    decodeAudioData(buf, okf) { const b = { duration: 1, length: 1, numberOfChannels: 1 }; if (okf) okf(b); return Promise.resolve(b); }
    createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null, onended: null }; }
    createGain() { return { connect() {}, gain: { value: 1, setValueAtTime() {} } }; }
  }
  window.AudioContext = Held;
  window.webkitAudioContext = Held;
}
async function close(page, allow) {
  const logs = page.yk.logs.filter((l) => !/Failed to load resource|status of 404/.test(l) && !(allow && allow.test(l)));
  ok(!logs.length, 'console errors: ' + J(logs.slice(0, 4)));
  await page.close();
}
const state = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.ykShell.state(), (k, v) => (typeof v === 'function' ? undefined : v))));
const stage = async (page) => ((await page.locator('#yk-stage').textContent()) || '').replace(/\s+/g, ' ');
const live = async (page) => ((await page.locator('#yk-stage [role=status][aria-live=polite]').first().textContent()) || '').replace(/\s+/g, ' ').trim();
const click = async (page, sel, wait = 400) => { await page.locator(sel).first().click({ timeout: 5000 }); await page.waitForTimeout(wait); };
/* Japanese text under sel whose nearest lang is not ja: what an English voice would read (K3) */
const jaOutside = (page, sel) => page.evaluate((sel) => {
  const JA = /[぀-ヿ㐀-鿿]/;
  const bad = [];
  for (const root of document.querySelectorAll(sel)) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!JA.test(n.nodeValue)) continue;
      const l = n.parentElement.closest('[lang]');
      if (!l || l.getAttribute('lang') !== 'ja') bad.push(n.nodeValue.trim().slice(0, 30));
    }
  }
  return bad;
}, sel);
/* the inspector (rt-check.js) on the screen as it stands, and a screenshot to look at */
async function shot(page, name) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity), null, { timeout: 3000 }).catch(() => {});
  const info = await inspect(page);
  await page.screenshot({ path: path.join(out, 'fix-screens-' + name + '.png') });
  const bad = info.errors.length || info.issues.length || info.unresolved;
  console.log(`  shot ${name}: root=${info.rootH}` + (bad ? ' PROBLEMS ' + J({ e: info.errors, i: info.issues, u: info.unresolved }) : '') + (info.pad.length ? ' PAD ' + J(info.pad) : ''));
  ok(!bad, name + ': layout or runtime problems');
  ok(!info.pad.length, name + ': something runs into the bottom 34 px');
}
/* a tidy question, as WeekTest and Review show it (an empty option left out) */
const tidy = (q) => {
  const keep = q.options.map((o, k) => ({ o, k: k + 1 })).filter((x) => x.o != null && x.o !== '');
  return { ...q, options: keep.map((x) => x.o), answer: keep.findIndex((x) => x.k === q.answer) + 1 };
};
/* answer the week test or a mixed review in the page: pick(q, n) gives the option (1 to 4) for question n */
async function answerAll(page, qs, pick) {
  for (let n = 0; n < qs.length; n++) {
    await page.locator('#yk-stage button[aria-pressed]').nth(pick(qs[n], n) - 1).click();
    await page.locator('#yk-stage button:has-text("' + (n === qs.length - 1 ? 'Finish' : 'Next') + '")').click();
  }
  await page.waitForTimeout(400);
}
const wrong = (q) => (q.answer % q.options.length) + 1;

(async () => {
  fontsCss = fs.readFileSync(path.join(site, 'fonts.css'), 'utf8');
  browser = await chromium.launch();

  // ---------- p-day-1: a plan this bank cannot read ----------
  await section('day1', 'p-day-1: a plan naming a lesson, kanji or word the bank does not have', async () => {
    const N = course('2026-11-28');
    /* the engine: view() and weekTheme() leave out what the bank does not have, and never throw */
    const p = N.make({ start: '2026-11-22', exam: '2027-07-04', pace: 30, set: '2026-11-22' });
    const bad = copy(p);
    bad.days[0].g = 999;
    bad.days[1].k = bad.days[1].k.concat([99999]);
    bad.days[1].w = [999999].concat(bad.days[1].w);
    let theme = null, v0 = null, v1 = null;
    try { theme = N.weekTheme(bad, 1); v0 = N.view(bad, 0); v1 = N.view(bad, 1); } catch (e) { ok(false, 'p-day-1: the engine threw on a lesson the bank does not have: ' + e.message); }
    ok(theme && typeof theme.ja === 'string', 'p-day-1: weekTheme() gives a theme for a week naming lesson 999: ' + J(theme));
    ok(v0 && v0.grammar === null && v0.gi === -1, 'p-day-1: view() leaves out lesson 999');
    ok(v1 && v1.kanji.every(Boolean) && v1.kanji.length === p.days[1].k.length && v1.ki.length === v1.kanji.length && v1.words.every(Boolean) && v1.wi.length === v1.words.length, 'p-day-1: view() leaves out kanji 99999 and word 999999, its lists in step');

    /* the address (the same clean() as a save and a backup): the plan is read without what the bank does not have */
    let page = await open('screen=Main&ykdate=2026-11-28&plan=' + enc(bad));
    let st = await state(page);
    ok(st.plan.days[0].g === -1 && !st.plan.days[1].k.includes(99999) && !st.plan.days[1].w.includes(999999) && st.plan.days[1].k.length === p.days[1].k.length, 'p-day-1: clean() drops lesson 999, kanji 99999 and word 999999: ' + J({ g: st.plan.days[0].g, k: st.plan.days[1].k.slice(-2) }));
    ok(!(await page.locator('.sc-logic-error').count()), 'p-day-1: the week path shows no error');
    ok((await page.locator('#yk-stage nav a').count()) === 5 && /第1週/.test(await stage(page)), 'p-day-1: the week path is drawn, its tab bar and week card');
    await shot(page, 'day1-main-cleaned');
    await close(page);

    /* a backup naming lesson 999, loaded from the menu: its summary says what is left out; the path works after it */
    const save = (plan) => ({ yaoki: 'backup', app: 'n1', name: 'Yaoki N1', build: 'test', saved: '2026-11-27T10:00:00.000Z', state: { started: true, g: 0, k: 0, r: 0, mistakes: [{ src: 'k.3.0', wrong: 'x', at: Date.parse('2026-11-26T09:00:00Z') }], rev: null, mock: null, plan, wrote: '', wroteWords: [], games: null, prefs: { time: 1 } } });
    const good = copy(p);
    good.days[0].p = { g: 3, k: 1, r: 1, l: 1 };
    good.days[1].p = { g: 3, k: 1, r: 1, l: 1 };
    const b999 = copy(good);
    b999.days[0].g = 999;
    page = await open('screen=Main&ykdate=2026-11-28&plan=' + enc(good));
    const loadFile = async (obj) => {
      await click(page, '#yk-stage button[aria-label="Level N1, open the menu"]', 400);
      const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#yk-stage button:has-text("Load a backup")').click()]);
      await fc.setFiles({ name: 'yaoki-n1-backup.json', mimeType: 'application/json', buffer: Buffer.from(typeof obj === 'string' ? obj : J(obj)) });
      await page.waitForTimeout(500);
    };
    await loadFile(save(b999));
    const ask = await stage(page);
    ok(ask.includes('left out: 1 lesson that this version of the app does not have'), 'p-day-1: the backup\'s summary says the lesson it cannot read is left out: ' + ask.slice(ask.indexOf('It holds'), ask.indexOf('It holds') + 200));
    await shot(page, 'day1-load-ask');
    await page.waitForTimeout(1300);
    await click(page, '#yk-stage button:has-text("Load the backup")', 700);
    st = await state(page);
    ok(st.screen === 'Main' && st.plan.days[0].g === -1 && !(await page.locator('.sc-logic-error').count()), 'p-day-1: after Load the week path shows, lesson 999 left out: ' + J({ screen: st.screen, g: st.plan.days[0].g }));
    await shot(page, 'day1-main-after-load');
    /* a backup whose plan has a day that cannot be read is refused, and says why */
    const broken = copy(good);
    broken.days[3] = { d: 'nonsense' };
    await loadFile(save(broken));
    ok((await stage(page)).includes('That backup is damaged: its plan cannot be read, so nothing was loaded.'), 'p-day-1: a backup with a day that cannot be read is refused with a note');
    st = await state(page);
    ok(st.plan && st.plan.days[0].g === -1 && st.loadAsk === null, 'p-day-1: the refused backup replaces nothing');
    await close(page);

    /* the N1 chip opens the menu even when the week path's logic fails (here made to fail on purpose) */
    page = await open('screen=Main&plan=demo&day=17&ykdate=2026-10-11', {
      prep: (pg) => pg.addInitScript(() => {
        let n1;
        Object.defineProperty(window, 'ykN1', { configurable: true, get() { return n1; }, set(v) { n1 = v; if (v) v.weekTheme = () => { throw new Error('a test makes the week path fail'); }; } });
      }),
    });
    ok((await page.locator('.sc-logic-error').count()) === 1, 'p-day-1: the week path fails, as the test makes it');
    await click(page, '#yk-stage button[aria-label="Level N1, open the menu"]', 500);
    ok((await page.locator('#yk-stage [role=dialog][aria-label="Menu"]').count()) === 1, 'p-day-1: the N1 chip still opens the menu (Start over, Load a backup)');
    await close(page, /a test makes the week path fail|renderVals|viewBox/);

    /* a save on the device (no test mode): lesson 999 is left out; a plan whose days cannot be read opens the goal
       screen, the notebook kept */
    const real = async (saved) => {
      const pg = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const errs = [];
      pg.on('pageerror', (e) => errs.push(String(e)));
      await pg.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: fontsCss }));
      await pg.addInitScript((s) => { localStorage.setItem('yaoki.v1:/', s); }, J(saved));
      await pg.goto(BASE + 'index.html?browser&ykdate=2026-11-28');
      await pg.waitForSelector('#yk-stage > .sc-host', { timeout: 10000 });
      await pg.waitForTimeout(700);
      const text = ((await pg.locator('#yk-stage').textContent()) || '').replace(/\s+/g, ' ');
      const errors = await pg.locator('.sc-logic-error').count();
      await pg.close();
      return { text, errors, errs };
    };
    let r = await real(save(b999).state);
    ok(!r.errors && !r.errs.length && /あと\d+日/.test(r.text), 'p-day-1: a saved plan naming lesson 999 opens the week path without an error: ' + J({ errors: r.errors, errs: r.errs.slice(0, 2) }));
    r = await real(save(broken).state);
    ok(!r.errors && r.text.includes('目標を決めよう'), 'p-day-1: a saved plan whose days cannot be read opens the goal screen: ' + r.text.slice(0, 80));
  });

  // ---------- K4: a quick second tap ----------
  await section('k4', 'K4 (p-hub-5, p-day-5): a second tap never lands on what replaced the first', async () => {
    const N = course('2026-10-11');
    /* a double tap on the callout's button: the second tap would land on a card of Today */
    let page = await open('screen=Main&plan=demo&day=17&ykdate=2026-10-11');
    const box = await page.locator('#yk-stage a:has-text("Continue"), #yk-stage a:has-text("Start")').first().boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.click(x, y);
    await page.waitForTimeout(40);
    const under = await page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); const a = el && el.closest('a,button'); return a ? (a.getAttribute('aria-label') || a.textContent).trim().slice(0, 60) : ''; }, [x, y]);
    await page.waitForTimeout(80);
    await page.mouse.click(x, y);
    await page.waitForTimeout(500);
    let st = await state(page);
    ok(st.screen === 'Today', `K4: a double tap on the callout opens Today and stays there (under the second tap: "${under}"), got ${st.screen}`);
    ok(!!under, 'K4: the second tap had something to open there (the proof is not empty)');
    await close(page);

    page = await open('screen=Main&plan=demo&day=17&ykdate=2026-10-11');
    await page.locator('#yk-stage a:has-text("Continue"), #yk-stage a:has-text("Start")').first().click();
    await page.waitForTimeout(60);
    await page.locator('#yk-stage a[aria-label="Back to the week path"]').first().click({ timeout: 3000 });
    await page.waitForTimeout(400);
    st = await state(page);
    ok(st.screen === 'Main', 'K4: a quick tap elsewhere (Today\'s close, at the top) goes through: ' + st.screen);
    await close(page);

    /* p-day-5: a double tap on Load the backup: the second tap would land on the restored path */
    const plan = N.demo();
    page = await open('screen=Main&plan=demo&day=17&ykdate=2026-10-11');
    await click(page, '#yk-stage button[aria-label="Level N1, open the menu"]', 400);
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#yk-stage button:has-text("Load a backup")').click()]);
    await fc.setFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(J({ yaoki: 'backup', app: 'n1', saved: '2026-10-10T10:00:00.000Z', state: { started: true, mistakes: [], plan: Object.assign(copy(plan), { open: null }) } })) });
    await page.waitForTimeout(1500);
    const lb = await page.locator('#yk-stage button:has-text("Load the backup")').boundingBox();
    const lx = lb.x + lb.width / 2, ly = lb.y + lb.height / 2;
    await page.mouse.click(lx, ly);
    await page.waitForTimeout(40);
    const under2 = await page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); const a = el && el.closest('a,button'); return a ? (a.getAttribute('aria-label') || a.textContent).trim().slice(0, 60) : ''; }, [lx, ly]);
    await page.waitForTimeout(100);
    await page.mouse.click(lx, ly);
    await page.waitForTimeout(500);
    st = await state(page);
    ok(st.screen === 'Main' && !st.menu, `K4: a double tap on Load the backup opens the restored path and stays there (under the second tap: "${under2}"), got ${st.screen}`);
    note('under the second tap of each double tap: "' + under + '", "' + under2 + '"');
    await close(page);
  });

  // ---------- p-hub-15 and p-a11y-7: the menu ----------
  await section('menu', 'p-hub-15, p-a11y-7: Start over\'s note; the credits at 11 px; the menu at its tallest', async () => {
    const page = await open('screen=Main&plan=demo&day=17&ykdate=2026-10-11');
    await click(page, '#yk-stage button[aria-label="Level N1, open the menu"]', 500);
    const px = await page.evaluate(() => { const el = [...document.querySelectorAll('#yk-stage [role=dialog] div')].find((d) => d.textContent.includes('Typefaces:') && !d.querySelector('div')); return el ? getComputedStyle(el).fontSize : ''; });
    ok(px === '11px', 'p-a11y-7: the version and credits line is 11px: ' + px);
    /* at its tallest: a note under the backup buttons too */
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#yk-stage button:has-text("Load a backup")').click()]);
    await fc.setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('not json') });
    await page.waitForTimeout(400);
    await page.locator('#yk-stage .yk-sheet').evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await page.waitForTimeout(200);
    await shot(page, 'menu-tallest');
    await click(page, '#yk-stage button:has-text("Start over")', 400);
    ok((await stage(page)).includes('Your time and game settings stay.'), 'p-hub-15: Start over says the time and game settings stay');
    await close(page);
  });

  // ---------- K6: back from the game to the week test's result ----------
  await section('k6', 'K6 (p-hub-1): back from 苦手をゲームで, the week test opens on its result', async () => {
    const N = course('2026-10-14');
    const plan = N.demo();
    plan.open = 20;
    const qs = N.testFor(plan, 20, []).map(tidy);
    let page = await open('screen=WeekTest&plan=demo&day=20&ykdate=2026-10-14&m=[]');
    await click(page, '#yk-stage button:has-text("Start the test")', 400);
    /* the week's kanji readings wrong, the rest right: kanji readings are the weak spot */
    await answerAll(page, qs, (q) => (q.type === '漢字読み' && !q.review ? wrong(q) : q.answer));
    const score = qs.filter((q) => !(q.type === '漢字読み' && !q.review)).length;
    const before = await stage(page);
    ok(before.includes('Weak spot: kanji readings'), 'K6: the result names kanji readings as the weak spot');
    const link = page.locator('#yk-stage a:has-text("Practise in a game")');
    ok((await link.count()) === 1, 'K6: the result offers 苦手をゲームで');
    if (await link.count()) {
      await link.click();
      await page.waitForTimeout(700);
      let st = await state(page);
      ok(st.screen === 'Round' && st.games && st.games.now && st.games.now.from === 'WeekTest', 'K6: the link opens a round that goes back to the week test: ' + J(st.games && st.games.now));
      /* out of the round: its ✕ (Back to the week test) asks first, then やめる leaves for the screen it came from */
      await click(page, '#yk-stage [data-k="close"]', 400);
      if (await page.locator('#yk-stage [role=dialog] [data-k="go"]').count()) await click(page, '#yk-stage [role=dialog] [data-k="go"]', 700);
      st = await state(page);
      const back = await stage(page);
      ok(st.screen === 'WeekTest' && back.includes(String(score)) && back.includes('Weak spot: kanji readings') && !back.includes('Take it again'), 'K6: back from the round, the week test opens on its result (' + score + ' right), not its intro: ' + back.slice(0, 90));
      const moving = await page.evaluate(() => document.querySelector('#yk-stage > .sc-host').getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && a.effect.getTiming().iterations !== Infinity && !(a.animationName || '').startsWith('yk-in')).map((a) => a.animationName));
      ok(!moving.filter((n) => /yk-stamp|yk-m-grow|yk-m-press|yk-m-leg/.test(n)).length, 'K6: the result shows at rest, its moments not played again: ' + J(moving));
      await shot(page, 'k6-back-on-result');
      /* any other way out drops it: Close, then the 試 node again opens the intro */
      await click(page, '#yk-stage a[aria-label="Close"]', 600);
      await click(page, '#yk-stage a[aria-label^="Day 7 of week 3"]', 700);
      const again = await stage(page);
      ok(again.includes('Take it again') && !again.includes('Weak spot'), 'K6: after Close, the week test opens on its intro again: ' + again.slice(0, 80));
    }
    await close(page);
  });

  // ---------- p-day-2: the kanji and words lesson saved done at its last answer ----------
  await section('day2', 'p-day-2: the kanji and words quiz is saved done (k 1) at its last answer', async () => {
    const N = course('2026-10-11');
    const plan = N.demo();
    plan.days[17].p = { ks: 4, kn: 1 };
    const qn = N.kanjiQuiz(plan, 17, 8).length + plan.days[17].w.length + N.reviewCount(plan, 17);
    let page = await open('screen=Scene&ykdate=2026-10-11&day=17&plan=' + enc(plan));
    let n = 0;
    for (; n < 80; n++) {
      if (!(await page.locator('#yk-stage button:has-text("Check")').count())) break;
      await page.locator('#yk-stage button[aria-pressed]').first().click();
      await page.locator('#yk-stage button:has-text("Check")').click();
      await page.waitForTimeout(60);
      const last = (await page.locator('#yk-stage button:has-text("See your score")').count()) > 0;
      if (last) {
        const st = await state(page);
        const p = st.plan.days[17].p;
        ok(p.k === 1 && p.kq === null, 'p-day-2: at the last answer, before the score, the day is saved k 1 with kq let go: ' + J(p));
        break;
      }
      await page.locator('#yk-stage button:has-text("Next question")').click();
    }
    note('answered ' + (n + 1) + ' questions (the quiz has about ' + qn + ')');
    await close(page);
    /* an older save that kept every answer (kq full) but no k: opening on the score saves k 1. The quiz's own name
       (Scene's sig) is read from a first answer the screen keeps itself */
    page = await open('screen=Scene&ykdate=2026-10-11&day=17&plan=' + enc(plan));
    await page.locator('#yk-stage button[aria-pressed]').first().click();
    await page.locator('#yk-stage button:has-text("Check")').click();
    await page.waitForTimeout(100);
    const kq = (await state(page)).plan.days[17].p.kq;
    await close(page);
    if (ok(kq && kq.z, 'p-day-2: the quiz keeps its first answer part-way: ' + J(kq))) {
      const full = copy(plan);
      full.days[17].p = { ks: 4, kn: 1, kq: { z: kq.z, m: new Array(80).fill(true) } };
      page = await open('screen=Scene&ykdate=2026-10-11&day=17&plan=' + enc(full));
      const st = await state(page);
      ok((await stage(page)).includes('Done') && st.plan.days[17].p.k === 1, 'p-day-2: a quiz that opens on its score is saved done: ' + J(st.plan.days[17].p));
      await close(page);
    }
  });

  // ---------- p-day-3: a week test before its week is taught ----------
  await section('day3', 'p-day-3: the week test while study days of its week are not done', async () => {
    const N = course('2026-11-28');
    const plan = N.make({ start: '2026-11-22', exam: '2027-07-04', pace: 30, set: '2026-11-22' });
    plan.days[0].p = { g: 3, k: 1, r: 1, l: 1 };
    plan.days[1].p = { g: 3, k: 1, r: 1, l: 1 };
    /* the engine */
    ok(J(N.weekLeft(plan, 1)) === J([2, 3, 4, 5]), 'p-day-3: weekLeft names days 3 to 6 (places 2 to 5): ' + J(N.weekLeft(plan, 1)));
    const isNew = N.unmet(plan);
    const qs = N.testFor(plan, 6, []).map(tidy);
    const fresh = qs.filter((q) => isNew(q.src));
    ok(fresh.length > 0 && fresh.every((q) => /^[kwg]\./.test(q.src)) && !qs.some((q) => q.review && isNew(q.src)), `p-day-3: unmet() finds the ${fresh.length} questions on days 3 to 6, none of the review`);
    ok(!isNew('k.' + plan.days[1].k[0] + '.0') && isNew('k.' + plan.days[2].k[0] + '.0'), 'p-day-3: a kanji of day 2 (done) is taught, one of day 3 is not');
    /* the 試 node asks first, says which days, and offers day 3 */
    let page = await open('screen=Main&ykdate=2026-11-28&plan=' + enc(plan));
    const node = page.locator('#yk-stage a[aria-label^="Day 7 of week 1"]');
    ok(((await node.getAttribute('aria-label')) || '').includes('Days 3 to 6 not done yet'), 'p-day-3: the 試 node\'s name says days 3 to 6 are not done: ' + (await node.getAttribute('aria-label')));
    await node.click();
    await page.waitForTimeout(400);
    const sheet = await stage(page);
    ok((await state(page)).screen === 'Main' && sheet.includes('週テストの前に') && sheet.includes('Days 3 to 6 are not done yet: what they teach is in this test.'), 'p-day-3: the node asks first: ' + sheet.slice(sheet.indexOf('週テストの前に'), sheet.indexOf('週テストの前に') + 160));
    ok((await page.locator('#yk-stage [data-yk-first]').count()) === 1, 'p-day-3: the sheet offers day 3 first');
    await shot(page, 'day3-ask');
    await click(page, '#yk-stage [data-yk-first]', 600);
    let st = await state(page);
    ok(st.screen === 'Today' && st.plan.open === 2, 'p-day-3: Day 3 first opens day 3 on Today: ' + J({ screen: st.screen, open: st.plan.open }));
    await close(page);
    /* Take it: the intro says it; a miss on what was not taught stays out of the notebook */
    page = await open('screen=Main&ykdate=2026-11-28&m=[]&plan=' + enc(plan));
    await click(page, '#yk-stage a[aria-label^="Day 7 of week 1"]', 400);
    await click(page, '#yk-stage [role=dialog] a:has-text("Take it")', 600);
    const intro = await stage(page);
    ok(intro.includes('Days 3 to 6 are not done yet: ' + fresh.length + ' of these ' + qs.length + ' questions are on what they teach. Mistakes on those stay out of your notebook'), 'p-day-3: the intro says it: ' + (intro.match(/未習[^.]*\.[^.]*\./) || [''])[0]);
    await shot(page, 'day3-intro');
    await click(page, '#yk-stage button:has-text("Start the test")', 400);
    await answerAll(page, qs, wrong);
    st = await state(page);
    const filed = st.mistakes.map((m) => m.src).sort();
    const want = qs.filter((q) => !isNew(q.src)).map((q) => q.src).sort();
    ok(J(filed) === J(want), `p-day-3: only the ${want.length} misses on what was taught go into the notebook, not the ${fresh.length} on days 3 to 6: ` + J({ filed: filed.length, want: want.length }));
    const res = await stage(page);
    ok(res.includes('on what is not taught yet stay out of it') && res.includes('未習'), 'p-day-3: the result says so, and marks those rows 未習');
    await shot(page, 'day3-result');
    await close(page);
    /* taken before, days still not done: the intro holds both notes inside the frame */
    const again = copy(plan);
    again.tests = { 1: { score: 10, of: qs.length, at: '2026-11-27' } };
    again.open = 6;
    page = await open('screen=WeekTest&ykdate=2026-11-28&m=[]&plan=' + enc(again));
    const t2 = await stage(page);
    ok(t2.includes('Take it again') && t2.includes('未習'), 'p-day-3: an intro with the last run and the note on days not done');
    await shot(page, 'day3-intro-again');
    await close(page);
  });

  // ---------- p-day-4: Review keeps each answer as it is checked ----------
  await section('day4', 'p-day-4: Review keeps each answer as it is checked', async () => {
    const N = course('2026-11-23');
    const at = Date.parse('2026-11-22T09:00:00Z');
    const m = ['w.u1l1.0', 'g.u1l1.d0', 'g.u1l1.x1', 'g.u1l1.x2'].map((src) => ({ src, wrong: '—', at }));
    const page = await open('screen=Review&plan=demo&day=17&ykdate=2026-11-23&m=' + enc(m));
    const first = tidy(N.item(m[0].src));
    await page.locator('#yk-stage button[aria-pressed]').nth(first.answer - 1).click();
    await click(page, '#yk-stage button:has-text("Check")', 300);
    const st = await state(page);
    const e = st.mistakes.find((x) => x.src === m[0].src);
    ok(e && e.step === 1 && st.rev && st.rev.of === 1 && st.rev.right === 1, 'p-day-4: the first answer is kept at once (its step, the review so far): ' + J({ e, rev: st.rev }));
    /* K3: the verdict in lang="ja" */
    ok(!(await jaOutside(page, '#yk-stage [role=status][aria-live=polite]')).length && (await live(page)).includes('せいかい'), 'K3: Review\'s verdict is said with its Japanese in lang="ja": ' + J(await jaOutside(page, '#yk-stage [role=status][aria-live=polite]')));
    await click(page, '#yk-stage button:has-text("Next")', 300);
    const second = tidy(N.item(m[1].src));
    await page.locator('#yk-stage button[aria-pressed]').nth(wrong(second) - 1).click();
    await click(page, '#yk-stage button:has-text("Check")', 300);
    const st2 = await state(page);
    ok(st2.rev.of === 2 && st2.rev.right === 1 && st2.mistakes.find((x) => x.src === m[1].src).step === 0, 'p-day-4: the second answer too: ' + J(st2.rev));
    ok(!(await jaOutside(page, '#yk-stage [role=status][aria-live=polite]')).length, 'K3: a wrong verdict too');
    await close(page);
  });

  // ---------- p-day-6: Goal's warning ----------
  await section('day6', 'p-day-6: Goal\'s warning names what falls short', async () => {
    const page = await open('screen=Goal&ykdate=2026-11-22');
    await page.locator('#yk-stage button:has-text("30分")').click();
    await page.waitForTimeout(300);
    const t = await stage(page);
    const line = (t.match(/At 30 minutes a day this plan covers[^]*?(?=Each week)/) || [''])[0];
    note(line || t.slice(0, 200));
    if (/covers 48 of 48 lessons/.test(line)) {
      ok(!line.includes('for all 48 lessons') && line.includes('all 1,113 kanji'), 'p-day-6: with every lesson covered, the way out names the kanji: ' + line);
      ok(line.includes('At 45 minutes a day it all fits'), 'p-day-6: it offers the daily time that covers it all: ' + line);
    } else ok(!!line, 'p-day-6: the warning shows at 30 minutes for this session: ' + t.slice(0, 120));
    await shot(page, 'day6-goal-30');
    await close(page);
  });

  // ---------- p-day-7: a lesson moved part-way keeps its place in the drills ----------
  await section('day7', 'p-day-7: Change the plan moves a lesson with its gn and gd', async () => {
    const N = course('2026-11-28');
    const plan = N.make({ start: '2026-11-22', exam: '2027-07-04', pace: 30, set: '2026-11-22' });
    plan.days[0].p = { g: 3, k: 1, r: 1, l: 1 };
    plan.days[1].p = { g: 3, k: 1, r: 1, l: 1 };
    plan.days[3].p = { g: 1, gn: 1, gd: '3' };
    const li = plan.days[3].g;
    const r = N.replan(plan, { exam: '2028-07-02', pace: 30 });
    const to = r.days.findIndex((x) => x.t === 0 && x.g === li);
    const p = to >= 0 ? r.days[to].p : null;
    ok(p && p.g === 1 && p.gn === 1 && p.gd === '3', 'p-day-7: the lesson lands with g 1, gn 1, gd "3": ' + J({ to, d: to >= 0 ? r.days[to].d : '', p }));
    ok(!('gn' in (r.days[3].p || {})) && !('gd' in (r.days[3].p || {})), 'p-day-7: nothing of its place is left behind: ' + J(r.days[3].p));
    /* the drill opens at 2 / 3 on the day it moved to (the plan is handed to the screen: it is too long for an address) */
    r.open = to;
    const page = await open('screen=Main&plan=demo&day=17&ykdate=2026-11-28');
    await page.evaluate((plan) => {
      const el = document.getElementById('yk-stage');
      window.preact.render(null, el);
      window.YK.mount('Drill', { go: () => {}, app: { plan, mistakes: [], prefs: { time: 1 } }, save: () => {}, miss: () => {} }, el);
    }, r);
    await page.waitForTimeout(300);
    const t = await stage(page);
    ok(/2\s*\/\s*3/.test(t), 'p-day-7: the moved lesson\'s drill opens at 2 / 3: ' + (t.match(/\d\s*\/\s*3/) || [''])[0]);
    await close(page);
  });

  // ---------- p-day-8, p-day-10: a review day ----------
  await section('day8', 'p-day-8, p-day-10: a review day with its reading and listening still to do', async () => {
    const N = course('2026-11-19');
    const plan = N.demo();
    const i = plan.days.findIndex((x) => x.t === 2);
    ok(i === 56, 'the sample plan\'s first review day is place 56: ' + i);
    let page = await open('screen=Today&plan=demo&day=56&ykdate=2026-11-19');
    const hint = await stage(page);
    ok(hint.includes('No new lessons on this day: a mixed review of what you have learned, with a few questions from N2 to N4, then a reading and a listening item from earlier days and your notebook.'), 'p-day-10: Today says what the mixed review holds: ' + (hint.match(/No new lessons[^]*?notebook\./) || [''])[0]);
    await close(page);
    plan.open = 56;
    const qs = N.testFor(plan, 56).map(tidy);
    page = await open('screen=WeekTest&plan=demo&day=56&ykdate=2026-11-19&m=[]');
    await click(page, '#yk-stage button:has-text("Start the review")', 400);
    await answerAll(page, qs, (q) => q.answer);
    const res = await stage(page);
    ok(res.includes('あと少し') && res.includes('The reading and the listening are left to stamp day 1.') && !res.includes('Week 9:'), 'p-day-8: the card says what is left to stamp the day: ' + (res.match(/あと少し[^.]*\./) || [''])[0]);
    ok(!(await page.evaluate(() => [...document.querySelectorAll('#yk-stage div[aria-hidden="true"]')].some((d) => d.textContent.trim() === '済'))), 'p-day-8: no 済 on the card while the day is not stamped');
    ok(res.includes('Back to today'), 'p-day-8: the way on is back to today');
    await shot(page, 'day8-review-result');
    await click(page, '#yk-stage a:has-text("Back to today")', 600);
    ok((await state(page)).screen === 'Today', 'p-day-8: Back to today opens Today');
    await close(page);
  });

  // ---------- p-day-9: the mock's section title ----------
  await section('day9', 'p-day-9: the mock\'s section title is whole with 1.5倍 and 2倍', async () => {
    for (const time of [1, 1.5, 2, 0]) {
      const page = await open('screen=Main&plan=demo&day=17&ykdate=2026-10-11');
      await page.evaluate((time) => {
        const el = document.getElementById('yk-stage');
        window.preact.render(null, el);
        window.YK.mount('MockRun', { go: () => {}, app: { plan: window.ykN1.demo(), prefs: { time }, mock: { id: 1 }, mistakes: [] }, save: () => {}, miss: () => {} }, el);
      }, time);
      await page.waitForTimeout(300);
      await click(page, '#yk-stage button:has-text("Start section 1")', 500);
      const band = await page.evaluate(() => {
        const t = [...document.querySelectorAll('#yk-stage div[lang="ja"]')].find((d) => /言語知識/.test(d.textContent));
        const sub = t && t.nextElementSibling;
        return t ? { cw: t.clientWidth, sw: t.scrollWidth, text: t.textContent, sub: sub ? sub.textContent : '' } : null;
      });
      ok(band && band.sw <= band.cw, `p-day-9 (${time}): the title "${band && band.text}" is whole: ${band && band.cw}/${band && band.sw}`);
      const mark = { 1.5: '1.5倍', 2: '2倍' }[time];
      if (mark) ok(band && band.sub.includes(mark), `p-day-9 (${time}): the band's sub line carries ${mark}: ${band && band.sub}`);
      if (time === 1.5) await shot(page, 'day9-mock-15');
      await close(page);
    }
  });

  // ---------- p-day-11, p-a11y-9: Today's card names ----------
  await section('today', 'p-day-11, p-a11y-9: Today\'s card names', async () => {
    const N = course('2026-10-11');
    const plan = N.demo();
    plan.days[17].p = { kn: 1, ks: 4, k: 1 };
    let page = await open('screen=Today&ykdate=2026-10-11&day=17&plan=' + enc(plan));
    const card = await page.locator('#yk-stage a[aria-label^="Kanji and words"]').getAttribute('aria-label');
    ok(card.includes('without handwriting') && !card.includes('written by hand') && (await stage(page)).includes('without handwriting'), 'p-day-11: the kanji card says without handwriting: ' + card);
    await close(page);
    page = await open('screen=Today&plan=demo&day=16&ykdate=2026-10-14');
    const r = await page.locator('#yk-stage a[aria-label^="Reading"]').getAttribute('aria-label');
    ok(/[?？] Done$/.test(r) && !/\?\. Done/.test(r), 'p-a11y-9: the reading card\'s name ends "? Done": ' + r);
    await close(page);
  });

  // ---------- K3: WeekTest's live line ----------
  await section('k3', 'K3 (p-a11y-1): WeekTest\'s and the writing pad\'s lines mark their Japanese', async () => {
    const t0 = '2026-10-14T09:00:00';
    const N = course('2026-10-14');
    const total = N.testFor(Object.assign(N.demo(), { open: 20 }), 20, []).length;
    let page = await open('screen=WeekTest&plan=demo&day=20&ykdate=2026-10-14&m=[]', { clock: t0 });
    await click(page, '#yk-stage button:has-text("Start the test")', 300);
    await page.clock.runFor((total * 60 - 29) * 1000);
    await page.waitForTimeout(100);
    ok((await live(page)).includes('残り30秒') && !(await jaOutside(page, '#yk-stage [role=status][aria-live=polite]')).length, 'K3: 残り30秒 is said in lang="ja": ' + (await live(page)));
    await page.clock.runFor(31000);
    await page.waitForTimeout(200);
    ok((await live(page)).includes('時間切れ') && !(await jaOutside(page, '#yk-stage [role=status][aria-live=polite]')).length, 'K3: 時間切れ is said in lang="ja": ' + (await live(page)));
    await close(page);
    /* the writing pad's line, in the kanji sheet */
    page = await open('screen=Scene&plan=demo&day=17&ykdate=2026-10-11');
    await click(page, '#yk-stage [role=list] button >> nth=0', 700);
    const line = await page.locator('#yk-stage [role=dialog] [aria-live=polite]').first().textContent();
    ok(/[぀-鿿]/.test(line) && !(await jaOutside(page, '#yk-stage [role=dialog] [aria-live=polite]')).length, 'K3: the writing pad\'s line marks its Japanese: ' + line.trim());
    await close(page);
  });

  // ---------- K7: Goal and Star hand focus on ----------
  await section('k7', 'K7 (p-a11y-4): Goal and Star hand focus on; the first eye is said', async () => {
    let page = await open('screen=Goal&ykdate=2026-11-22');
    const region = await page.locator('#yk-stage [role=status]').count();
    ok(region >= 1, 'K7: Goal has a live region from its first render');
    await page.locator('#yk-stage button:has-text("Paint the first eye")').focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    const f = await page.evaluate(() => { const a = document.activeElement; return a ? a.tagName + ' ' + (a.textContent || '').trim() : ''; });
    ok(/^A .*Start/.test(f), 'K7: after the first eye, focus is on Start: ' + f);
    const said = await page.evaluate(() => [...document.querySelectorAll('#yk-stage [role=status]')].map((d) => d.textContent.trim()).join(' | '));
    ok(said.includes('片目が入りました。') && said.includes('One eye in. One to go.'), 'K7: the first eye is said: ' + said);
    await close(page);

    page = await open('screen=Star&plan=demo&day=17&ykdate=2026-10-11');
    const seen = [];
    for (let n = 0; n < 4; n++) {
      if (n === 0) await page.locator('#yk-stage button[data-bank]').first().focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(300);
      seen.push(await page.evaluate(() => { const a = document.activeElement; return a ? (a.getAttribute('data-bank') != null ? 'tile' : a.getAttribute('data-yk-check') ? 'check' : a.tagName) : ''; }));
    }
    ok(J(seen) === J(['tile', 'tile', 'tile', 'check']), 'K7: each tile placed hands focus to the next, then to Check: ' + J(seen));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    const done = await page.evaluate(() => { const a = document.activeElement; return a ? !!a.getAttribute('data-yk-done') : false; });
    ok(done, 'K7: after Check, focus is on the way on');
    await close(page);
  });

  // ---------- p-ka-8, p-ka-9: a recording that does not play ----------
  await section('sound', 'p-ka-8, p-ka-9: a recording that does not play; Review\'s stand-in time', async () => {
    /* Listening, the sound held back: the notice under the player */
    let page = await open('screen=Listening&plan=demo&day=0&ykdate=2026-09-24', { held: true });
    await click(page, '#yk-stage button[aria-label^="Play"]', 2200);
    ok((await page.locator('#yk-stage [data-yk-unheard]').count()) === 1, 'p-ka-8: Listening says the recording did not play');
    await shot(page, 'sound-listening-unheard');
    await close(page);
    /* with sound: no notice */
    page = await open('screen=Listening&plan=demo&day=0&ykdate=2026-09-24');
    await click(page, '#yk-stage button[aria-label^="Play"]', 2200);
    const heard = await page.evaluate(() => !!(window.ykSound && window.ykSound.on()));
    if (heard) ok((await page.locator('#yk-stage [data-yk-unheard]').count()) === 0, 'p-ka-8: a play that is heard shows no notice');
    else note('this browser plays no sound: the heard case is not checked');
    await close(page);
    /* Review, a lesson's quick listening item, the sound held back: the notice */
    const at = Date.parse('2026-11-22T09:00:00Z');
    page = await open('screen=Review&plan=demo&day=17&ykdate=2026-11-23&m=' + enc([{ src: 'l.u1l1', wrong: '1', at }]), { held: true });
    await click(page, '#yk-stage button[aria-label^="Play"]', 2200);
    ok((await page.locator('#yk-stage [data-yk-unheard]').count()) === 1, 'p-ka-8: Review says the recording did not play');
    await close(page);
    /* p-ka-9: with no sound at all, the stand-in for l.u1l1 runs for its line and replies (about 15 s), not 0.6 s */
    const N = course('2026-11-23');
    const q = N.item('l.u1l1');
    const chars = N.plain(q.ja).length + q.replies.slice(0, 3).reduce((a, x) => a + N.plain(x).length + 3, 0);
    const want = 150 * chars + 600 + 1000 * Math.min(3, q.replies.length);
    page = await open('screen=Review&plan=demo&day=17&ykdate=2026-11-23&m=' + enc([{ src: 'l.u1l1', wrong: '1', at }]), { mute: true, clock: '2026-11-23T10:00:00' });
    await page.locator('#yk-stage button[aria-label^="Play"]').click();
    await page.clock.runFor(2000);
    ok((await page.locator('#yk-stage button[aria-disabled="true"]').count()) >= 3, 'p-ka-9: after 2 s the replies are still locked (the stand-in is not 0.6 s)');
    await page.clock.runFor(want);
    await page.waitForTimeout(100);
    ok((await page.locator('#yk-stage button[aria-disabled="false"]').count()) >= 3, `p-ka-9: after the stand-in (${want} ms) the replies open`);
    /* K3: the replies' notes, once checked, mark their Japanese */
    await page.locator('#yk-stage button[aria-pressed]').first().click();
    await click(page, '#yk-stage button:has-text("Check")', 300);
    const notes = await jaOutside(page, '#yk-stage [data-rv-panel]');
    ok(!notes.length, 'K3: Review\'s reply notes mark their Japanese: ' + J(notes));
    await close(page);
  });

  await browser.close();
  console.log(fails ? `FIX SCREENS FAIL: ${fails} of ${checks} checks failed` : `FIX SCREENS PASS: ${checks} checks`);
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error(e); try { await browser.close(); } catch (x) { /* gone */ } process.exit(1); });
