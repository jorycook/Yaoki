// Checks that belong to the installable app only: saved progress, the menu, the Add to Home Screen page,
// fitting the design to different phones, working offline and picking up a new build.
// usage: bash run-app.sh app-test.js      (expects the test build of the app served on localhost:$PORT, 8765 by default,
// from yaoki-app/$YK_TESTDIR, dist-test by default; YK_LEVEL=N1 for the N1 app)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium, devices } = require('playwright');
// the level the app was built for (YK_LEVEL=N1 for the N1 app): its name, its menu chip and a few words of its lessons
const LV = require('./level.js');
const { firstFor, today } = require('./exam-dates.js');

const BASE = 'http://localhost:' + (process.env.PORT || '8765') + '/';
const out = path.join(__dirname, 'out');
const APPDIR = path.join(__dirname, '..', 'yaoki-app');
const TESTNAME = process.env.YK_TESTDIR || 'dist-test';
const TESTDIR = path.join(APPDIR, TESTNAME);
// saved progress is kept under the folder the app is served from
const KEY = 'yaoki.v1:/';
// the N1 app also has the games' hub, a round and the second eye
const SCREENS = ['Goal', 'Main', 'Today', 'Teach', 'Compare', 'Drill', 'Star', 'Exam', 'Scene', 'Reading', 'WeekTest', 'Notebook', 'Review', 'Mock', 'MockRun', 'Readiness', 'Listening'].concat(LV.LEVEL === 'N1' ? ['Games', 'Round', 'Eyes'] : []);
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } };
const note = (msg) => console.log(msg);
const rebuild = (env) => execFileSync('node', ['build.mjs'], { cwd: APPDIR, env: { ...process.env, NODE_PATH: '/opt/npm-tools/node_modules', YK_OUT: TESTNAME, ...env }, stdio: 'ignore' });

async function ready(page) {
  await page.waitForSelector('#yk-stage > .sc-host', { timeout: 10000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
}
const text = async (page) => ((await page.locator('#yk-stage').textContent()) || '').replace(/\s+/g, ' ');
const click = async (page, sel, wait = 450) => { await page.locator(sel).first().click({ timeout: 5000 }); await page.waitForTimeout(wait); };
const saved = async (page) => JSON.parse((await page.evaluate((k) => localStorage.getItem(k), KEY)) || 'null');
// the teach pages, then on to the comparison: the main app's first day teaches two patterns, a page each, and its
// second page leads to the comparison; an N1 lesson has three teach pages, one per pattern
const throughTeach = async (page) => {
  if (LV.LEVEL !== 'N1') {
    await click(page, 'a:has-text("Next: ' + LV.teachNext + '")', 600);
    await click(page, 'a:has-text("Compare")', 700);
    return;
  }
  for (let n = 0; n < 3 && !(await page.locator('a:has-text("Next")').count()); n++) await click(page, 'button:has-text("Next")', 600);
  await click(page, 'a:has-text("Next")', 700);
};
const watch = (page, logs) => {
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 200)); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + String(e).slice(0, 200)));
};
// where the design sits on the screen, and the highest thing in it that a learner can see
const placed = (page) => page.evaluate(() => {
  const stage = document.querySelector('#yk-stage');
  const b = stage.getBoundingClientRect();
  const nav = stage.querySelector('nav');
  let top = Infinity;
  let what = '';
  const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.nodeValue.trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) if (r.width && r.height && r.top < top) { top = r.top; what = n.nodeValue.trim().slice(0, 20); }
  }
  for (const el of stage.querySelectorAll('button, a, svg')) {
    const r = el.getBoundingClientRect();
    if (r.width && r.height && r.top < top) { top = r.top; what = el.tagName.toLowerCase() + ' ' + (el.getAttribute('aria-label') || ''); }
  }
  const cls = document.documentElement.classList;
  // the website around the design (index.html, site/site.js): in a browser window from 700 by 560 the design is laid out for a desktop,
  // fluid in a pane beside the app's sidebar; otherwise none of that is laid out at all
  const rect = (el) => el && getComputedStyle(el).display !== 'none' ? ((r) => ({ x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom }))(el.getBoundingClientRect()) : null;
  // the pane's inside (on the desktop it has a border on either side)
  const viewEl = document.querySelector('#yk-view');
  const vr = viewEl.getBoundingClientRect();
  const view = { x: vr.x + viewEl.clientLeft, y: vr.y + viewEl.clientTop, width: viewEl.clientWidth, height: viewEl.clientHeight };
  const paneNav = stage.querySelector('nav[aria-label="Main"]');
  return { x: b.x, y: b.y, w: b.width, h: b.height, bottom: b.bottom, navBottom: nav ? nav.getBoundingClientRect().bottom : null, top, what, boxed: cls.contains('yk-boxed'), sideways: cls.contains('yk-sideways'),
    desk: cls.contains('yk-desk'), view: { x: view.x, y: view.y, w: view.width, h: view.height }, bar: rect(document.querySelector('.site-bar')), side: rect(document.querySelector('.app-side')), rail: rect(document.querySelector('.app-rail')),
    barDisplay: getComputedStyle(document.querySelector('.site-bar')).display, nav: [...document.querySelectorAll('.site-nav a')].map((a) => a.textContent).join('|'),
    current: (document.querySelector('.site-nav [aria-current="page"]') || {}).textContent || '', cards: document.querySelectorAll('.home-cards .app-card').length,
    paneNav: paneNav ? getComputedStyle(paneNav).display : null, sideCurrent: (document.querySelector('.app-nav [data-tab][aria-current="page"] span') || {}).textContent || '',
    sideOff: [...document.querySelectorAll('.app-nav [data-tab][aria-disabled="true"] span')].map((s) => s.textContent).join('|'),
    rootW: document.querySelector('#yk-stage .yk-screen [data-yk]') ? document.querySelector('#yk-stage .yk-screen [data-yk]').getBoundingClientRect().width : null,
    footShown: !!(document.querySelector('.site-legal a') && document.querySelector('.site-legal a').getClientRects().length),
    lastBottom: Math.max(...[...document.querySelectorAll('#yk-stage .yk-screen [data-yk] > *')].map((e) => e.getBoundingClientRect().bottom)),
    scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight };
});

(async () => {
  const browser = await chromium.launch();

  // ---------- 1. progress is saved and comes back ----------
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const logs = [];
    watch(page, logs);
    await page.addInitScript(() => {
      window.__audio = [];
      const P = window.AudioBufferSourceNode && window.AudioBufferSourceNode.prototype;
      if (P) { const start = P.start; P.start = function (...a) { window.__audio.push(this.buffer ? Math.round(this.buffer.duration * 1000) : 0); return start.apply(this, a); }; }
      window.__locks = [];
      if (navigator.wakeLock && navigator.wakeLock.request) {
        const req = navigator.wakeLock.request.bind(navigator.wakeLock);
        navigator.wakeLock.request = (t) => { window.__locks.push(t); return req(t); };
      }
    });
    await page.goto(BASE);
    await ready(page);
    ok((await text(page)).includes('目標を決めよう'), 'first visit should open on the goal screen');
    ok((await saved(page)) === null, 'nothing should be saved before the first tap');
    ok((await page.evaluate(() => Object.keys(localStorage))).length === 0, 'nothing at all should be left in storage before the first tap, got ' + JSON.stringify(await page.evaluate(() => Object.keys(localStorage))));
    await click(page, 'button:has-text("Paint the first eye")');
    await click(page, 'a:has-text("Start")', 700);
    ok((await text(page)).includes(LV.weekTheme), 'Start should lead to the week path');
    await click(page, 'a:has-text("はじめる")', 700);
    await click(page, 'a:has-text("Start with the teach page")', 700);
    await throughTeach(page);
    await click(page, 'a:has-text("Start the drill")', 700);
    await click(page, 'button:has-text("' + LV.drillWrong + '")');
    await click(page, 'button:has-text("Check")', 600);
    ok((await text(page)).includes('Saved to your mistake notebook'), 'the drill should record the mistake');
    const s1 = await saved(page);
    // the main app also keeps its plan and the day's progress (the first drill done); the N1 app keeps its plan of days
    const kept = LV.LEVEL === 'N1' ? !!(s1 && s1.plan && Array.isArray(s1.plan.days)) : !!(s1 && s1.plan && s1.plan.exam === firstFor(today(), 84) && s1.done[LV.drillSrc.split('.')[0]] && s1.done[LV.drillSrc.split('.')[0]].g === 1);
    ok(s1 && s1.started === true && kept && s1.mistakes.length === 1 && s1.mistakes[0].src === LV.drillSrc, 'saved state should hold the goal and one mistake, got ' + JSON.stringify(s1).slice(0, 200));
    await page.reload();
    await ready(page);
    ok((await text(page)).includes(LV.weekTheme) && !(await text(page)).includes('目標を決めよう'), 'after closing and reopening, the app should open on the week path');
    await click(page, 'nav a:has-text("Notebook")', 600);
    ok((await text(page)).includes(LV.drillLine) && (await text(page)).includes(LV.drillWrong), 'the saved mistake should be in the notebook after reopening');
    await page.screenshot({ path: path.join(out, 'app-notebook-restored.png') });
    // the writing practice's memory: every character the pad can write (the kana course's kana, the kanji, and the N1
    // bank's kanji beyond the first plane) is still written once the app is opened again, so none is asked for twice
    const writable = await page.evaluate(() => Object.keys(window.__ykStrokes).join(''));
    await page.evaluate(([k, w]) => { const s = JSON.parse(localStorage.getItem(k)); s.wrote = w; localStorage.setItem(k, JSON.stringify(s)); }, [KEY, writable]);
    await page.reload();
    await ready(page);
    await click(page, 'nav a:has-text("Notebook")', 600);
    const back = ((await saved(page)) || {}).wrote || '';
    ok([...writable].length > 100 && back === writable, `every character written should be kept when the app is opened again (${[...writable].length} written), lost: ${JSON.stringify([...writable].filter((c) => !back.includes(c)).join('').slice(0, 40))}`);

    // ---------- 1b. the N1 app's games' records (app.games, SPEC 2.2): written whole at a settings change, back after
    // reopening, and read back through the games' own checks (ykGames.sanitize) ----------
    if (LV.LEVEL === 'N1') {
      const pressed = (key) => page.locator('[data-yk-chip="' + key + '"]').first().getAttribute('aria-pressed');
      await click(page, 'nav a:has-text("Games")', 700);
      await click(page, '[data-yk-open="settings"]', 400);
      await click(page, '[data-yk-chip="len-12"]', 300);
      await click(page, '[data-yk-chip="hints-never"]', 300);
      const g1 = (await saved(page)).games;
      ok(g1 && g1.v === 1 && g1.settings && g1.settings.len === 12 && g1.settings.hints === 'never' && g1.settings.sfx === 'quiet' && g1.settings.wait === false, 'games: a settings change should be saved at once, got ' + JSON.stringify(g1));
      await page.reload();
      await ready(page);
      await click(page, 'nav a:has-text("Games")', 700);
      await click(page, '[data-yk-open="settings"]', 400);
      ok((await pressed('len-12')) === 'true' && (await pressed('hints-never')) === 'true' && (await pressed('len-8')) === 'false', 'games: after reopening, the settings should be as they were saved');
      ok(JSON.stringify((await saved(page)).games) === JSON.stringify(g1), 'games: reopening should keep the record as it was saved, got ' + JSON.stringify((await saved(page)).games));
      /* a save with a key the app does not know, values outside their sets, a request for a game there is not, a bad date,
         a cursor of no game and a second eye with no date: each is dropped or set back to its default on load, the rest kept */
      await page.evaluate((k) => {
        const s = JSON.parse(localStorage.getItem(k));
        s.games = { v: 1, settings: { sfx: 'loud', len: 7, hints: 'never', wait: true }, now: { g: 'chess', mode: 'mix', set: '', day: '', stage: '', len: 8, from: 'Games' }, plays: 12, last: 'yesterday', cur: { 'daruma.k3': 37, 'chess.k1': 2 }, junk: { a: 1 }, eyes: { two: 'soon', exam: '2027-07-04' } };
        localStorage.setItem(k, JSON.stringify(s));
      }, KEY);
      await page.reload();
      await ready(page);
      await click(page, 'nav a:has-text("Games")', 700);
      const g2 = (await saved(page)).games;
      ok(g2 && !('junk' in g2) && g2.settings.sfx === 'quiet' && g2.settings.len === 8 && g2.settings.hints === 'never' && g2.settings.wait === true && g2.now === null && g2.plays === 12 && g2.last === '' && JSON.stringify(g2.cur) === '{"daruma.k3":37}' && g2.eyes === null, 'games: a save should be read back through the games\' checks, got ' + JSON.stringify(g2));
      await click(page, '[data-yk-open="settings"]', 400);
      ok((await pressed('sfx-quiet')) === 'true' && (await pressed('len-8')) === 'true' && (await pressed('hints-never')) === 'true' && (await pressed('wait-true')) === 'true', 'games: the hub should show the settings as checked on load');
      await page.screenshot({ path: path.join(out, 'app-games-settings-restored.png') });
      await click(page, '[data-yk-sheet="settings"] button[data-k="close"]', 300);
    }

    // ---------- 2. the menu ----------
    await click(page, 'nav a:has-text("Path")', 600);
    await click(page, 'button[aria-label^="Level ' + LV.LEVEL + '"]', 500);
    ok((await text(page)).includes('メニュー') && (await text(page)).includes('Sound check'), 'the level chip should open the menu');
    ok((await text(page)).includes('saved on this device only'), 'the menu should say where progress is kept');
    ok(!(await text(page)).includes('offline'), 'with no offline copy asked for, the menu should not talk about offline use');
    await page.screenshot({ path: path.join(out, 'app-menu.png') });
    await click(page, 'button[aria-label="Play the test sound"]', 400);
    ok((await page.evaluate(() => window.__audio)).some((d) => Math.abs(d - 3540) < 120), 'the menu sound check should play the test clip, got ' + JSON.stringify(await page.evaluate(() => window.__audio)));
    await page.waitForTimeout(3900);
    ok((await text(page)).includes('check the silent switch'), 'after the test sound the note should say what to check');
    await click(page, 'button:has-text("Start over")', 400);
    ok((await text(page)).includes('最初からやり直しますか'), 'Start over should ask first');
    await page.screenshot({ path: path.join(out, 'app-menu-confirm.png') });
    await click(page, 'button:has-text("Cancel")', 300);
    ok((await text(page)).includes('Sound check'), 'Cancel should return to the menu');
    await click(page, 'button:has-text("Start over")', 300);
    await click(page, 'button:has-text("Start over")', 600);
    ok((await text(page)).includes('目標を決めよう') && !(await text(page)).includes('メニュー'), 'Start over should return to the goal screen');
    await page.reload();
    await ready(page);
    ok((await text(page)).includes('目標を決めよう'), 'after Start over, reopening should show the goal screen');
    const after = await saved(page);
    ok(!after || after.started === false, 'Start over should leave no started state saved, got ' + JSON.stringify(after));

    // ---------- 3. the screen stays awake in the mock ----------
    await click(page, 'button:has-text("Paint the first eye")');
    await click(page, 'a:has-text("Start")', 700);
    await click(page, 'nav a:has-text("Mock exam")', 600);
    ok((await page.evaluate(() => window.__locks.length)) === 0, 'no wake lock outside listening screens');
    await click(page, 'a:has-text("Start")', 600);
    ok((await page.evaluate(() => window.__locks.length)) >= 1, 'the mock should ask to keep the screen awake');
    const tint = () => page.evaluate(() => document.querySelector('meta[name="theme-color"]').getAttribute('content'));
    ok((await tint()) === '#1B2440', 'in the mock the status-bar strip should take the ink of the band, got ' + (await tint()));
    await click(page, 'a[aria-label="Back to the mock exam tab"]', 600);
    ok((await tint()) === '#F4F5F9', 'outside the mock the status-bar strip should be the ground colour, got ' + (await tint()));
    ok(page.url() === BASE, 'the app should never leave its address, at ' + page.url());
    ok(logs.length === 0, 'console problems: ' + JSON.stringify(logs.slice(0, 5)));
    await ctx.close();
    note('saved progress, menu, wake lock: checked');
  }

  // ---------- 4. the Add to Home Screen page on an iPhone ----------
  {
    const ctx = await browser.newContext({ ...devices['iPhone 14'] });
    const page = await ctx.newPage();
    const logs = [];
    watch(page, logs);
    await page.goto(BASE);
    await ready(page);
    const t = await text(page);
    ok(t.includes('Add ' + LV.appName + ' to your Home Screen') && t.includes('Tap Share'), 'Safari on an iPhone should get the Add to Home Screen page');
    ok(t.includes('on this iPhone'), 'the install page should name the device');
    const box = await page.evaluate(() => { const r = document.querySelector('#yk-stage').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight, sh: document.querySelector('#yk-stage > .sc-host > div').scrollHeight, ch: document.querySelector('#yk-stage > .sc-host > div').clientHeight }; });
    ok(box.w === box.vw && Math.abs(box.h - box.vh) <= 1, 'the install page should fill the browser, got ' + JSON.stringify(box));
    ok(box.sh <= box.ch + 1, 'the install page should fit without scrolling on an iPhone 14 in Safari, got ' + JSON.stringify(box));
    await page.screenshot({ path: path.join(out, 'app-install-iphone14.png') });
    await click(page, 'button:has-text("Continue in the browser")', 600);
    ok((await text(page)).includes('目標を決めよう'), 'Continue in the browser should open the app');
    await page.screenshot({ path: path.join(out, 'app-browser-iphone14.png') });
    await page.reload();
    await ready(page);
    ok((await text(page)).includes('目標を決めよう'), 'the install page should not come back in the same visit');
    ok(logs.length === 0, 'console problems on iPhone: ' + JSON.stringify(logs.slice(0, 5)));
    await ctx.close();

    // from the Home Screen icon there is no install page
    const ctx2 = await browser.newContext({ ...devices['iPhone 14'], viewport: { width: 390, height: 844 } });
    const page2 = await ctx2.newPage();
    await page2.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { get: () => true }); });
    await page2.goto(BASE);
    await ready(page2);
    ok((await text(page2)).includes('目標を決めよう'), 'opened from the Home Screen, the app should start at once');
    await page2.screenshot({ path: path.join(out, 'app-standalone-iphone14.png') });
    await ctx2.close();

    // a short phone: the install page scrolls instead of squeezing
    const ctx3 = await browser.newContext({ ...devices['iPhone SE'] });
    const page3 = await ctx3.newPage();
    await page3.goto(BASE);
    await ready(page3);
    await page3.screenshot({ path: path.join(out, 'app-install-se.png') });
    ok((await text(page3)).includes('Continue in the browser'), 'install page on a short phone');
    await ctx3.close();

    // an iPad says iPad
    const ctx4 = await browser.newContext({ ...devices['iPad (gen 7)'] });
    const page4 = await ctx4.newPage();
    await page4.goto(BASE);
    await ready(page4);
    ok((await text(page4)).includes('on this iPad'), 'the install page on an iPad should say iPad');
    await ctx4.close();
    note('Add to Home Screen page: checked');
  }

  // ---------- 5. the design fills every recent iPhone ----------
  {
    const phone = (w, h) => browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const sizes = [['iPhone 13 mini', 375, 812], ['iPhone 14', 390, 844], ['iPhone 15/16', 393, 852], ['iPhone 16 Pro', 402, 874], ['iPhone 11', 414, 896], ['iPhone 14 Plus', 428, 926], ['iPhone 15 Pro Max', 430, 932], ['iPhone 16 Pro Max', 440, 956]];
    for (const [name, w, h] of sizes) {
      const ctx = await phone(w, h);
      const page = await ctx.newPage();
      await page.goto(BASE + '?yktest&screen=Main');
      await ready(page);
      const r = await placed(page);
      ok(Math.abs(r.x) < 0.5 && Math.abs(r.y) < 0.5 && Math.abs(r.w - w) < 0.5 && Math.abs(r.h - h) < 0.5, `${name} ${w}x${h}: the design should fill the screen exactly, got ${JSON.stringify(r)}`);
      ok(Math.abs(r.navBottom - h) < 0.6, `${name}: the tab bar should end at the bottom edge, got ${r.navBottom}`);
      ok(!r.desk && r.barDisplay === 'none', `${name}: no website chrome on a phone`);
      if (w === 402 || w === 440 || w === 375) await page.screenshot({ path: path.join(out, `app-fit-${w}x${h}.png`) });
      await ctx.close();
    }

    // when the system keeps a strip for the status bar, the design gives up its own empty top zone instead of shrinking
    const strips = [['iPhone 13 mini', 375, 812, 50], ['iPhone 14', 390, 844, 47], ['iPhone 15/16', 393, 852, 59], ['iPhone 16 Pro', 402, 874, 62], ['iPhone Air', 420, 912, 68], ['iPhone 14 Plus', 428, 926, 47], ['iPhone 15 Pro Max', 430, 932, 59], ['iPhone 16 Pro Max', 440, 956, 62]];
    for (const [name, w, full, bar] of strips) {
      const h = full - bar;
      const ctx = await phone(w, h);
      const page = await ctx.newPage();
      await page.goto(BASE + '?yktest&screen=Main');
      await ready(page);
      const r = await placed(page);
      const squeeze = (r.h / 844) / (r.w / 390);
      ok(Math.abs(r.x) < 0.5 && Math.abs(r.w - w) < 0.5, `${name} under a ${bar} px status bar: the design should keep the full width, got ${JSON.stringify(r)}`);
      ok(Math.abs(r.bottom - h) < 0.6 && Math.abs(r.navBottom - h) < 0.6, `${name} under a status bar: the tab bar should end at the bottom edge, got ${JSON.stringify(r)}`);
      ok(r.y < 0 && r.y >= -42 * (w / 390) - 0.5, `${name} under a status bar: only the empty top zone may be left out, got y=${r.y}`);
      ok(squeeze > 0.9695 && squeeze < 1.0005, `${name} under a status bar: proportions should stay within 3%, got ${squeeze.toFixed(4)}`);
      ok(r.top >= 0, `${name} under a status bar: nothing a learner sees may be cut off at the top, "${r.what}" is at ${r.top}`);
      ok(!r.boxed && !r.sideways && !r.desk, `${name} under a status bar: no frame, no sideways note, no website chrome`);
      if (w === 393 || w === 375 || w === 420) await page.screenshot({ path: path.join(out, `app-strip-${w}x${h}.png`) });
      await ctx.close();
    }
    // every screen keeps its content clear of the top edge at the tightest of those sizes
    {
      const ctx = await phone(393, 793);
      const page = await ctx.newPage();
      for (const name of SCREENS) {
        await page.goto(BASE + '?yktest&screen=' + name);
        await ready(page);
        const r = await placed(page);
        ok(r.top >= 0, `${name} at 393x793: "${r.what}" is cut off at the top (${r.top.toFixed(1)})`);
        ok(Math.abs(r.bottom - 793) < 0.6, `${name} at 393x793: the design should end at the bottom edge, got ${r.bottom}`);
      }
      await ctx.close();
    }

    // much shorter screens (an older phone, Safari with its bars): the empty top zone is left out and the rest is as large as the height allows
    for (const [name, w, h] of [['iPhone SE from the Home Screen', 375, 647], ['iPhone SE in Safari', 375, 553], ['Safari tab on iPhone 14', 390, 664], ['a small old phone', 320, 548]]) {
      const ctx = await phone(w, h);
      const page = await ctx.newPage();
      await page.goto(BASE + '?yktest&screen=Main');
      await ready(page);
      const r = await placed(page);
      const k = r.w / 390;
      ok(Math.abs(r.w / r.h - 390 / 844) < 0.002, `${name}: proportions should be kept, got ${JSON.stringify(r)}`);
      ok(Math.abs(k - h / 802) < 0.002, `${name}: the design without its top zone should be as tall as the screen, scale ${k.toFixed(4)} against ${(h / 802).toFixed(4)}`);
      ok(Math.abs(r.bottom - h) < 0.6 && Math.abs(r.navBottom - h) < 0.6 && Math.abs(r.y + 42 * k) < 0.6, `${name}: only the empty top zone may be left out, and the tab bar should end at the bottom edge, got ${JSON.stringify(r)}`);
      ok(r.x >= -0.5 && Math.abs((r.x * 2 + r.w) - w) < 1, `${name}: the design should be centred sideways, got ${JSON.stringify(r)}`);
      ok(r.top >= 0, `${name}: nothing a learner sees may be cut off at the top, "${r.what}" is at ${r.top}`);
      ok(!r.boxed && !r.sideways && !r.desk, `${name}: no frame, no sideways note, no website chrome`);
      if (w === 375 && h === 647) await page.screenshot({ path: path.join(out, `app-fit-${w}x${h}.png`) });
      await page.locator('nav a:has-text("Notebook")').first().tap({ timeout: 4000 });
      await page.waitForTimeout(500);
      ok((await text(page)).includes('間違いノート'), `${name}: a tap on the tab bar should work at this size`);
      await ctx.close();
    }

    // wide windows: from 700 by 560 the page is a page of the Yaoki website and the design is laid out for a desktop: fluid in a
    // pane under the site header, as wide and as tall as the window leaves; from 1000 px wide the app's sidebar replaces the tab
    // bar inside the pane, and from a pane of 880 px each screen has its landscape layout. A window too wide for a phone but
    // smaller than that keeps the plain grey frame with the design centred
    for (const [name, w, h] of [['laptop', 1280, 800], ['wide window', 844, 390], ['tablet upright', 810, 1080], ['narrow laptop window', 640, 800], ['short window', 1024, 600], ['wide desktop', 1600, 1000], ['laptop with a browser', 1366, 657], ['full HD', 1920, 1080], ['small window', 960, 600], ['1080p laptop at 150 %', 1280, 600], ['the same with a bookmarks bar', 1280, 578]]) {
      const desk = w >= 700 && h >= 560;
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(BASE + '?yktest&screen=Main');
      await ready(page);
      const r = await placed(page);
      ok(!r.sideways, `${name}: no sideways note without a touch screen`);
      ok(r.scrollW <= w && r.scrollH <= h, `${name}: the page itself should not scroll, got ${r.scrollW}x${r.scrollH}`);
      if (!desk) {
        ok(Math.abs(r.w / r.h - 390 / 844) < 0.002, `${name}: proportions should be kept, got ${JSON.stringify(r)}`);
        ok(r.boxed, `${name}: phone frame expected`);
        ok(!r.desk && r.barDisplay === 'none', `${name}: no website chrome in a window this size`);
        ok(r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= w + 0.5 && r.y + r.h <= h + 0.5, `${name}: the design should be inside the window, got ${JSON.stringify(r)}`);
        ok(Math.abs((r.x * 2 + r.w) - w) < 1 && Math.abs((r.y * 2 + r.h) - h) < 1, `${name}: the design should be centred, got ${JSON.stringify(r)}`);
      } else {
        ok(r.desk && !r.boxed && r.bar, `${name}: the desktop layout with the site header expected, got ${JSON.stringify(r)}`);
        ok(r.nav === 'Home|Study|Reader|Typing' && r.current === LV.navName, `${name}: the nav should list the four pages and mark this one, got ${r.nav} / ${r.current}`);
        ok(Math.abs(r.x - r.view.x) < 1 && Math.abs(r.w - r.view.w) < 1 && Math.abs(r.y - r.view.y) < 1, `${name}: the design should fill its pane, got ${JSON.stringify(r)}`);
        // the pane takes all the width the sidebar leaves; from a pane of 880 px the screen has its landscape layout, at most 1240 px
        // wide in the middle of it (src/desk/_base.css)
        const paneW = w - (w >= 1000 ? 240 : 0);
        ok(Math.abs(r.view.w - paneW) < 2, `${name}: the pane should take the width beside the sidebar, ${paneW} px, got ${r.view.w}`);
        const rootWant = paneW >= 880 ? Math.min(paneW, 1240) : paneW;
        ok(Math.abs(r.rootW - rootWant) < 2, `${name}: the screen should be laid out ${rootWant} px wide, not at the phone's 390 px, got ${r.rootW}`);
        ok(r.bar.bottom <= r.y + 0.5, `${name}: the header should sit above the pane, got ${JSON.stringify(r.bar)} against y=${r.y}`);
        // a landscape layout (a pane of 880 px or more) fits the window down to a pane of 520 px; the single column keeps the 792 px
        // it was drawn for
        const floor = paneW >= 880 ? 520 : 792;
        ok(Math.abs(r.h - Math.max(floor, h - r.bar.bottom)) < 1, `${name}: the pane should be as tall as the window under the header (never under ${floor}), got ${r.h}`);
        ok(r.lastBottom <= r.y + r.h + 0.5, `${name}: the whole screen should fit its pane, got its last part at ${r.lastBottom} against the pane's ${r.y + r.h}`);
        ok(r.footShown, `${name}: the site's footer should be on the page (in the sidebar, or under the pane without one)`);
        if (w >= 1000) {
          ok(r.side && r.side.x < r.x && r.paneNav === 'none', `${name}: the sidebar should replace the tab bar inside the pane, got side=${JSON.stringify(r.side)} paneNav=${r.paneNav}`);
          ok(r.sideCurrent === 'Path' && !r.sideOff.includes('Notebook'), `${name}: the sidebar should mark Path and offer the notebook, got "${r.sideCurrent}" / off: ${r.sideOff}`);
        } else ok(!r.side && r.paneNav === 'grid', `${name}: no sidebar; the tab bar stays inside the pane, got side=${JSON.stringify(r.side)} paneNav=${r.paneNav}`);
        ok(!r.rail && r.cards === 0, `${name}: the app page has no rail of cards: the pane takes the width, got ${JSON.stringify(r.rail)} / ${r.cards} cards`);
      }
      if (name === 'laptop' || name === 'wide desktop') await page.screenshot({ path: path.join(out, `app-fit-${w}x${h}.png`) });
      // the notebook opens from the tab bar, or from the sidebar where that stands in for it
      if (desk && w >= 1000) await page.locator('.app-nav [data-tab="Notebook"]').click({ timeout: 4000 });
      else await page.locator('#yk-stage nav a:has-text("Notebook")').first().click({ timeout: 4000 });
      await page.waitForTimeout(500);
      ok((await text(page)).includes('間違いノート'), `${name}: a click on the tab bar should work at this size`);
      if (desk && w >= 1000) {
        const after = await placed(page);
        ok(after.sideCurrent === 'Notebook', `${name}: the sidebar should follow the pane, got "${after.sideCurrent}"`);
        // in a lesson the sidebar waits, as the tab bar does on the phone; the Menu item still opens the app's menu
        await page.goto(BASE + '?yktest&screen=Drill');
        await ready(page);
        const inLesson = await placed(page);
        /* the tab bar's places: Path, Notebook, Mock exam, Readiness, and in the main app Extras */
        const places = LV.LEVEL === 'N1' ? 4 : 5;
        ok(inLesson.sideOff.split('|').length === places && inLesson.sideCurrent === '', `${name}: in a lesson the sidebar's ${places} places should wait, got off: ${inLesson.sideOff}`);
        await page.locator('.app-nav [data-app-menu]').click({ timeout: 4000 });
        await page.waitForTimeout(400);
        ok((await text(page)).includes('メニュー'), `${name}: the sidebar's Menu should open the app's menu`);
        const sheet = await page.evaluate(() => { const s = document.querySelector('.yk-sheet'); const r = s.getBoundingClientRect(); const p = document.querySelector('#yk-view').getBoundingClientRect(); return { centred: Math.abs((r.x + r.width / 2) - (p.x + p.width / 2)) < 2 && r.bottom < p.bottom - 20, w: r.width }; });
        ok(sheet.centred && sheet.w <= 460, `${name}: on a desktop the menu is a dialog in the middle of the pane, got ${JSON.stringify(sheet)}`);
        const focus = await page.evaluate(() => ({ inSheet: !!document.activeElement.closest('.yk-sheet'), inert: !!document.querySelector('.yk-screen[inert]') && !!document.querySelector('.app-side[inert]') }));
        ok(focus.inSheet && focus.inert, `${name}: the menu dialog should take the focus and make the rest of the page wait, got ${JSON.stringify(focus)}`);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
        ok(!(await text(page)).includes('メニュー'), `${name}: Escape should close the menu on a desktop`);
        const back = await page.evaluate(() => ({ opener: !!document.activeElement.closest('[data-app-menu]'), inert: !!document.querySelector('[inert]') }));
        ok(back.opener && !back.inert, `${name}: closing the menu should give the focus back to the Menu item and wake the page, got ${JSON.stringify(back)}`);
      }
      // the website gives way to the plain app when the window shrinks to a phone's size
      if (name === 'laptop') {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForTimeout(500);
        const p = await placed(page);
        ok(!p.desk && p.barDisplay === 'none' && Math.abs(p.y) < 0.5 && Math.abs(p.w - 390) < 0.5, `laptop window shrunk to a phone: the design should fill the screen with no chrome, got ${JSON.stringify(p)}`);
      }
      await ctx.close();
    }

    // a phone held sideways gets a note, and the app comes back when it is turned upright
    {
      const phoneCtx = (w, h) => browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
      const ctx = await phoneCtx(844, 390);
      const page = await ctx.newPage();
      await page.goto(BASE + '?yktest&screen=Main');
      await ready(page);
      const side = await page.evaluate(() => ({ cls: document.documentElement.classList.contains('yk-sideways'), card: getComputedStyle(document.querySelector('#yk-sideways')).display, text: document.querySelector('#yk-sideways').textContent, view: getComputedStyle(document.querySelector('#yk-view')).visibility }));
      ok(side.cls && side.card === 'flex' && side.view === 'hidden' && side.text.includes('Turn the phone upright'), 'a phone held sideways should show the note, got ' + JSON.stringify(side));
      await page.screenshot({ path: path.join(out, 'app-sideways.png') });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(500);
      const up = await placed(page);
      ok(!up.sideways && Math.abs(up.w - 390) < 0.5 && Math.abs(up.h - 844) < 0.5 && Math.abs(up.y) < 0.5, 'turned upright again, the app should fill the screen, got ' + JSON.stringify(up));
      ok((await page.evaluate(() => getComputedStyle(document.querySelector('#yk-sideways')).display)) === 'none', 'turned upright again, the note should go');
      await ctx.close();
    }

    // a phone with Reduce Motion on: the website's own stillness rule must not reach the design's animations, nor its focus ring
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: 'reduce', colorScheme: 'dark' });
      const page = await ctx.newPage();
      await page.goto(BASE + '?yktest&screen=Main');
      await ready(page);
      const m = await page.evaluate(() => {
        const inner = [...document.querySelectorAll('#yk-stage *')];
        const animated = inner.filter((e) => /yk-in/.test(e.style.animation || ''));
        const btn = document.querySelector('#yk-stage nav a, #yk-stage button');
        btn.focus();
        return { animated: animated.length, durations: [...new Set(animated.map((e) => getComputedStyle(e).animationDuration))], outline: getComputedStyle(btn).outlineWidth, offset: getComputedStyle(btn).outlineOffset };
      });
      ok(m.animated > 0 && m.durations.join() === '0.22s', `with Reduce Motion on, the design keeps its own animations (nothing of the website reaches it), got ${JSON.stringify(m)}`);
      ok(m.outline !== '3px' || m.offset !== '2px', `with the website's stylesheet loaded, the design keeps its own focus ring, got ${JSON.stringify(m)}`);
      await ctx.close();
    }
    note('screen sizes: checked');
  }

  // ---------- 6. offline, and picking up a new build ----------
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const logs = [];
    watch(page, logs);
    await page.goto(BASE + '?sw');
    await ready(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
    const stored = await page.evaluate(async () => { const keys = await caches.keys(); const c = await caches.open(keys[0]); return { keys, urls: (await c.keys()).map((r) => r.url) }; });
    const sw = fs.readFileSync(path.join(TESTDIR, 'sw.js'), 'utf8');
    const listed = JSON.parse(sw.match(/const FILES = (\[[\s\S]*?\]);/)[1]).length;
    const version = sw.match(/const VERSION = '([0-9a-f]+)'/)[1];
    ok(stored.keys.length === 1 && stored.keys[0] === 'yaoki:/:' + version, 'the offline copy should be one store named after the folder and the version, got ' + JSON.stringify(stored.keys));
    ok(stored.urls.length === listed, `the offline copy should hold all ${listed} files, got ${stored.urls.length}`);
    ok(stored.urls.every((u) => u.includes('v=' + version)), 'every stored file should have been asked for under this version, got ' + JSON.stringify(stored.urls.filter((u) => !u.includes('v=' + version)).slice(0, 3)));
    // the sound stored when used, not at install (the main app's unit sound, the N1 course's clips)
    const lazy = Object.keys(JSON.parse(sw.match(/const LAZY = (\{[\s\S]*?\});/)[1]));
    const clipsStored = () => page.evaluate(async () => { let n = 0; for (const k of await caches.keys()) n += (await (await caches.open(k)).keys()).filter((r) => /\/assets\/audio\/[^/]+\.mp3\?h=/.test(r.url)).length; return n; });
    if (LV.LEVEL === 'N1') ok(lazy.length > 600 && !stored.urls.some((u) => /\.mp3/.test(u)), `the install should hold none of the ${lazy.length} clips, got ${stored.urls.filter((u) => /\.mp3/.test(u)).length}`);
    const v1 = await page.evaluate(() => window.__ykBuild);
    // an address in the app's own folder opens the app; one in a folder below it is left to whatever lives there
    {
      const other = await ctx.newPage();
      const inside = await other.goto(BASE + 'anything-here');
      ok(inside.status() === 200 && (await other.locator('#yk-stage').count()) === 1, 'an unknown address in the app folder should open the app, got ' + inside.status());
      const below = await other.goto(BASE + 'n1/');
      ok(below.status() === 404, 'an address in a folder below the app should not be answered with the app page, got ' + below.status());
      await other.close();
    }
    await click(page, 'button:has-text("Paint the first eye")');
    await click(page, 'a:has-text("Start")', 700);
    if (LV.LEVEL === 'N1') {
      // with a plan made, the app asks its offline worker for all the course's clips, in the background
      for (let i = 0; i < 120 && (await clipsStored()) < lazy.length; i++) await page.waitForTimeout(500);
      ok((await clipsStored()) === lazy.length, `once there is a plan, all ${lazy.length} clips should be stored for offline use, got ${await clipsStored()}`);
    }
    await click(page, 'button[aria-label^="Level ' + LV.LEVEL + '"]', 500);
    ok((await text(page)).includes('The app is stored for offline use.'), 'once the offline copy is in, the menu should say so');
    await click(page, 'button:has-text("Close")', 400);
    await ctx.setOffline(true);
    await page.reload();
    await ready(page);
    ok((await text(page)).includes(LV.weekTheme), 'offline, the app should still open (on the week path, since the goal was set)');
    // a typeface is fetched the first time a screen uses it: ask for all five cuts while offline
    const fontsOk = await page.evaluate(async () => {
      const wants = ["500 16px 'M PLUS Rounded 1c'", "700 16px 'M PLUS Rounded 1c'", "800 16px 'M PLUS Rounded 1c'", "400 16px 'Klee One'", "600 16px 'Klee One'"];
      const got = [];
      for (const w of wants) { try { const faces = await document.fonts.load(w, '原因と理由'); got.push(faces.length === 1 && faces[0].status === 'loaded'); } catch (e) { got.push(false); } }
      return got;
    });
    ok(fontsOk.every(Boolean), 'offline, all five font files should load from the stored copy, got ' + JSON.stringify(fontsOk));
    await click(page, 'a:has-text("はじめる")', 700);
    await click(page, 'a:has-text("Start with the teach page")', 700);
    const played = await page.evaluate(async (key) => { const s = window.ykSound; s.unlock(); const okPlay = s.play(key); await new Promise((r) => setTimeout(r, 900)); return okPlay && s.on(); }, LV.teachClip);
    ok(played, 'offline, a clip should still play');
    await page.screenshot({ path: path.join(out, 'app-offline-teach.png') });
    ok(logs.filter((l) => !/Failed to load resource/.test(l)).length === 0, 'console problems offline: ' + JSON.stringify(logs.slice(0, 5)));
    await ctx.setOffline(false);

    // a new build: the stored copy is replaced and the app restarts into it at a quiet moment
    rebuild({ YK_APP_VERSION: '0.1-test-update', YK_BUILD_DATE: 'update test' });
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await page.waitForTimeout(2500);
    // still on the teach page: no restart in the middle of a lesson
    ok((await page.evaluate(() => window.__ykBuild)) === v1, 'a new build should not restart the app in the middle of a lesson');
    ok((await text(page)).includes(LV.teachTitle), 'the lesson should still be up while the new build waits');
    await click(page, 'a[aria-label="Close lesson"]', 600);
    await click(page, 'a[aria-label="Back to the week path"]', 600);
    await page.waitForFunction((old) => window.__ykBuild && window.__ykBuild !== old, v1, { timeout: 15000 }).catch(() => {});
    await ready(page);
    const v2 = await page.evaluate(() => window.__ykBuild);
    ok(v2 !== v1 && /0\.1-test-update/.test(v2), `back on the week path the app should restart into the new build, was "${v1}", now "${v2}"`);
    ok((await text(page)).includes(LV.weekTheme), 'after the restart the app should be on the week path with progress kept');
    const caches2 = await page.evaluate(() => caches.keys());
    ok(caches2.length === 1 && caches2[0] !== stored.keys[0], 'the old stored copy should be removed, got ' + JSON.stringify(caches2));
    // unchanged clips are carried over into the new build's store, not fetched again
    if (LV.LEVEL === 'N1') ok((await clipsStored()) === lazy.length, `the new build's store should keep all ${lazy.length} clips, got ${await clipsStored()}`);

    // a newer build found just as the app opens, before anything is tapped, is switched to at once
    rebuild({ YK_APP_VERSION: '0.1-test-update-2', YK_BUILD_DATE: 'update test' });
    await page.reload();
    await page.waitForFunction((old) => window.__ykBuild && window.__ykBuild !== old, v2, { timeout: 15000 }).catch(() => {});
    await ready(page);
    const v3 = await page.evaluate(() => window.__ykBuild);
    ok(/0\.1-test-update-2/.test(v3), `opened with a newer build waiting, the app should switch to it before the first tap, was "${v2}", now "${v3}"`);
    ok((await text(page)).includes(LV.weekTheme), 'after that switch the app should still be on the week path');

    // another app kept in a different folder of the same site must not lose its store when this one updates
    await page.evaluate(() => caches.open('yaoki:/n1/:abc').then((c) => c.put('/n1/x', new Response('x'))));
    rebuild({ YK_APP_VERSION: '0.1-test-update-3', YK_BUILD_DATE: 'update test' });
    if (LV.LEVEL === 'N1') await page.reload();
    else {
      // the main app: found while its menu is open on the week path, the new build waits, so the next tap does what it
      // says (Change the plan opens the goal screen); the return to the week path switches to it, with the plan as it was
      const planWas = JSON.stringify((await saved(page)).plan);
      await click(page, 'button[aria-label^="Level "]', 400);
      await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
      await page.waitForTimeout(2500);
      await click(page, 'button:has-text("Change the plan")', 1500);
      ok((await text(page)).includes('プランを変える') && (await page.evaluate(() => window.__ykBuild)) === v3, 'with a new build waiting, Change the plan should open at the first tap, got "' + (await text(page)).slice(0, 80) + '" in ' + (await page.evaluate(() => window.__ykBuild)));
      await click(page, 'button[aria-label^="Back to the week path"]', 300);
      ok(JSON.stringify((await saved(page)).plan) === planWas, 'left without a change, the plan should be as it was');
    }
    await page.waitForFunction((old) => window.__ykBuild && window.__ykBuild !== old, v3, { timeout: 15000 }).catch(() => {});
    await ready(page);
    ok(/0\.1-test-update-3/.test(await page.evaluate(() => window.__ykBuild)), 'the app should have switched to the third new build, got ' + (await page.evaluate(() => window.__ykBuild)));
    const caches3 = await page.evaluate(() => caches.keys());
    ok(caches3.includes('yaoki:/n1/:abc') && caches3.filter((k) => k.startsWith('yaoki:/:')).length === 1, 'an update should replace only its own store, got ' + JSON.stringify(caches3));
    ok(logs.filter((l) => !/Failed to load resource/.test(l)).length === 0, 'console problems during updates: ' + JSON.stringify(logs.slice(0, 5)));
    await ctx.close();
    // put the normal test build back
    rebuild({ YK_BUILD_DATE: 'test build' });
    note('offline and update: checked');
  }

  await browser.close();
  console.log(fails ? `APP TEST: ${fails} problem(s)` : 'APP TEST PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
