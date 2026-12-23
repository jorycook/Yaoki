// The parts the two apps share (the shell, the page's script and styles, the offline worker, the build) and the N1 sound
// player, each change of the infrastructure package proved in the apps as built, for both apps where both have it:
//  - Start over names what it erases, counted, in each app's own words, and its button wakes only after a moment;
//    Save a backup and Load a backup (a JSON file of what is saved, read back through the same checks as a save, a
//    damaged part dropped, another app's backup or any other file refused), by download and by the share sheet;
//  - the N1 app's settings (app.prefs.time): the menu row, saved, checked when read, kept by Start over and Change the plan;
//  - an N1 save that has started but has no plan (or a plan without a single day) opens the goal screen and keeps the
//    notebook and the writing;
//  - with ?ykdate= (tests only) a mistake is dated on the test's day;
//  - a move between two tab screens has no entrance animation, a move deeper keeps it; reduced motion shortens every CSS
//    animation and transition that runs; the screens' classes yk-sr, yk-sel and data-press, and the touchstart listener;
//  - the N1 sound player: a clip that will not decode no longer silences the others once unlock() is called, failed() and
//    retry(), and only a few decoded clips are kept;
//  - the offline worker: a first visit fetches no file the page has just loaded, a new build fetches only the files that
//    changed; the N1 app's clips come five at a time; the menu counts the clips stored and says "stored" only once the
//    app's own worker is in, and at its tallest stays below the status bar's strip; the N1 address without its final
//    slash opens the N1 app, online and offline;
//  - the build warns when two screens declare a @keyframes of the same name that moves differently.
// usage: node infra-n1.js   (about four minutes. Builds both apps, as run-app.sh does, so the build's needs apply: fontTools
// for python3, NODE_PATH reaching sharp; into yaoki-app/$YK_TESTDIR, dist-test-infra by default, laid out as docs/ is, the
// N1 app in its n1/ folder; serves them itself as GitHub Pages does, at /Yaoki/ on INFRA_PORT, 9525 by default; removes
// the builds afterwards unless INFRA_KEEP=1; INFRA_NOBUILD=1 uses the builds already there; INFRA_ONLY=offline,sound
// runs those steps only)
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { execFileSync, spawnSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const APPDIR = path.join(ROOT, 'yaoki-app');
const TESTNAME = process.env.YK_TESTDIR || 'dist-test-infra';
const DIR = path.join(APPDIR, TESTNAME);
const PORT = +(process.env.INFRA_PORT || 9525);
const BASE = 'http://localhost:' + PORT;
const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), 'yk-infra-'));
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } return !!cond; };
const note = (msg) => console.log(msg);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- building ---------- */
const buildEnv = (extra) => ({ ...process.env, NODE_PATH: process.env.NODE_PATH || '/opt/npm-tools/node_modules', YK_BUILD_DATE: 'infra test', ...extra });
function build(level, out, extra = {}) {
  const r = spawnSync('node', ['build.mjs'], { cwd: APPDIR, env: buildEnv({ YK_LEVEL: level, YK_OUT: out, ...extra }), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error('build ' + level + ' failed: ' + (r.stderr || '').slice(-800));
  return r.stderr || '';
}
/* both apps as docs/ holds them: the main app, and the N1 app in its n1/ folder (the main app's build empties its folder first) */
function buildBoth(extra = {}) {
  const warnMain = build('N2', TESTNAME, extra);
  const warnN1 = build('N1', TESTNAME + '/n1', extra);
  for (const f of ['assets/screens.js', 'n1/assets/screens.js', 'sw.js', 'n1/sw.js']) execFileSync('node', ['--check', path.join(DIR, f)]);
  return { warnMain, warnN1 };
}
const swOf = (dir) => fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
const listOf = (dir, name) => JSON.parse(swOf(dir).match(new RegExp('const ' + name + ' = ([\\[{][\\s\\S]*?[\\]}]);'))[1]);
const versionOf = (dir) => swOf(dir).match(/const VERSION = '([0-9a-f]+)'/)[1];

/* ---------- a host like GitHub Pages: /Yaoki/ is the build folder, folders without their final slash are redirected,
   files can be kept by the browser for ten minutes; every request is logged, and the host can be slowed or cut off ---------- */
const TYPES = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain', '.mp3': 'audio/mpeg' };
const host = { log: [], down: false, delay: null, inflight: 0, most: 0 };
const server = http.createServer((req, res) => {
  if (host.down) { req.socket.destroy(); return; }
  const [p, q = ''] = req.url.split('?');
  const url = decodeURIComponent(p);
  host.log.push({ path: url, q });
  if (!url.startsWith('/Yaoki/')) { res.writeHead(404); res.end(); return; }
  let f = path.join(DIR, url.slice('/Yaoki/'.length));
  if (!f.startsWith(DIR)) { res.writeHead(404); res.end(); return; }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) {
    if (!url.endsWith('/')) { res.writeHead(301, { location: url + '/' + (q ? '?' + q : '') }); res.end(); return; }
    f = path.join(f, 'index.html');
  }
  if (!fs.existsSync(f)) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); return; }
  const stat = fs.statSync(f);
  const etag = '"' + stat.size.toString(16) + '-' + Math.floor(stat.mtimeMs).toString(16) + '"';
  const headers = { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600', etag, 'last-modified': stat.mtime.toUTCString() };
  const mp3 = /\.mp3$/.test(url);
  if (mp3) { host.inflight += 1; host.most = Math.max(host.most, host.inflight); res.on('close', () => { host.inflight -= 1; }); }
  const send = () => {
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return; }
    res.writeHead(200, headers);
    res.end(fs.readFileSync(f));
  };
  const wait = host.delay ? host.delay(url, q) : 0;
  if (wait) setTimeout(send, wait); else send();
});

/* ---------- the pages ---------- */
const APPS = {
  main: { key: 'main', dir: () => DIR, at: '/Yaoki/', kind: 'main', build: /^Yaoki prototype/, store: 'yaoki:/Yaoki/:', saveKey: 'yaoki.v1:/Yaoki/' },
  n1: { key: 'n1', dir: () => path.join(DIR, 'n1'), at: '/Yaoki/n1/', kind: 'n1', build: /^Yaoki N1 prototype/, store: 'yaoki:/Yaoki/n1/:', saveKey: 'yaoki.v1:/Yaoki/n1/' },
};
/* the week path's chip that opens the menu (named for its level today; for the menu, perhaps, later) */
const MENU = 'button[aria-label^="Level "], button[aria-label^="Menu"], button[aria-label*=" menu"]';
const text = async (page) => ((await page.locator('#yk-stage').textContent()) || '').replace(/\s+/g, ' ');
const click = async (page, sel, wait = 400) => { await page.locator(sel).first().click({ timeout: 6000 }); await page.waitForTimeout(wait); };
const ready = async (page) => { await page.waitForSelector('#yk-stage > .sc-host', { timeout: 20000 }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(300); };
const screenIs = (page, name) => page.evaluate((n) => !!document.querySelector('#yk-stage [data-sc-name="' + n + '"]'), name);
const logs = [];
async function open(ctx, url) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => logs.push('pageerror: ' + String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) logs.push('console: ' + m.text().slice(0, 200)); });
  await page.goto(BASE + url);
  await ready(page);
  return page;
}
/* a test start state (yktest, localhost only): nothing is saved, the address sets the state */
const testUrl = (app, q) => app.at + 'index.html?yktest&' + q;
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const later = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dayName = (d) => { const p = d.split('-'); return +p[2] + ' ' + MONTHS[+p[1] - 1] + ' ' + p[0]; };
/* a saved state, as each app keeps it: the N1 app's with a plan whose first day is done, the main app's with its first N2 day done */
async function savedState(page, app, extra = {}) {
  if (app.kind === 'n1') {
    return page.evaluate((x) => {
      const N = window.ykN1;
      let plan = N.make({ start: N.today(), exam: N.sessions()[0].date, pace: 30 });
      plan = N.mark(plan, 0, { g: 3, k: 1, r: 1, l: 1 });
      return Object.assign({ started: true, g: 0, k: 0, r: 0, mistakes: [{ src: 'w.u1l1.0', wrong: '誤り', at: Date.now() }], rev: null, mock: null, wrote: '日本', wroteWords: ['日本'], games: null, prefs: { time: 1.5 }, plan }, x);
    }, extra);
  }
  return Object.assign({ v: 2, started: true, level: 'N2', plans: {}, mocks: {}, plan: { start: today(), exam: later(40), pace: 'fit', minutes: 30 }, cur: null, done: { u01d1: { g: 3, k: 1, r: 1 } }, tests: {}, mistakes: [{ src: 'u01d1.d1', wrong: 'x', at: Date.now(), step: 0, due: today() }], mock: null, full: {}, run: 'mini', wrote: '日本', wroteWords: [] }, extra);
}
/* put a saved state into an app (real mode: what the app saves on the device) and reopen it */
async function seed(page, app, state) {
  await page.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), [app.saveKey, state]);
  await page.reload();
  await ready(page);
}
const stored = (page, app) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), app.saveKey);

/* ---------- 1. Start over: what it erases, counted, and a button that wakes after a moment ---------- */
async function startOver(browser) {
  for (const app of [APPS.n1, APPS.main]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const q = app.kind === 'n1'
      ? 'screen=Main&plan=demo&day=17&ykdate=2026-11-18&prefs=' + encodeURIComponent('{"time":2}') + '&wrote=' + encodeURIComponent('日本語') + '&words=' + encodeURIComponent('["日本"]') + '&m=' + encodeURIComponent('[{"src":"w.u1l1.0","wrong":"x","at":1},{"src":"w.u1l1.1","wrong":"y","at":1}]') + '&mock=' + encodeURIComponent('{"id":1,"done":true,"score":9,"of":12}') + '&games=' + encodeURIComponent('{"v":1,"plays":3}')
      : 'screen=Main&done=' + encodeURIComponent('{"u01d1":{"g":3,"k":1,"r":1},"u01d2":{"g":3,"k":1,"r":1},"u01d3":{"g":1}}') + '&tests=' + encodeURIComponent('{"u01t":{"score":5,"of":6}}') + '&m=' + encodeURIComponent('[{"src":"u01d1.d1","wrong":"x"}]') + '&wrote=' + encodeURIComponent('日本') + '&full=' + encodeURIComponent('{"1":{"a":{"1":1},"done":true}}');
    const page = await open(ctx, testUrl(app, q));
    await click(page, MENU, 450);
    await click(page, 'button:has-text("Start over")', 120);
    const t = await text(page);
    const want = app.kind === 'n1'
      ? ['最初からやり直しますか', 'This erases your progress on this phone, and it cannot be undone', 'your plan for the exam on 6 December 2026, with 17 days stamped and 1 mini mock', '2 mistakes in the notebook', '3 kanji and 1 word written by hand', 'the games\' records', 'Your time and game settings stay']
      : ['最初からやり直しますか', 'This erases your progress on this phone, at every level', 'your N2 plan, with 2 days done and 1 week test', '1 full mock result', '1 mistake in the notebook', '2 kanji written by hand'];
    for (const w of want) ok(t.includes(w), `${app.key}: Start over should say "${w}", got: ` + t.slice(t.indexOf('最初から'), t.indexOf('最初から') + 400));
    ok(!/today's lessons/.test(t), `${app.key}: Start over should no longer speak of "today's lessons"`);
    const btn = page.locator('button:has-text("Start over")').first();
    ok(await btn.isDisabled(), `${app.key}: the Start over button should be asleep as it appears`);
    await page.waitForTimeout(1500);
    ok(!(await btn.isDisabled()), `${app.key}: the Start over button should wake after a moment`);
    await page.screenshot({ path: path.join(SCRATCH, 'start-over-' + app.key + '.png') });
    await btn.click();
    await page.waitForTimeout(500);
    ok(await screenIs(page, 'Goal'), `${app.key}: Start over should open the goal screen`);
    if (app.kind === 'n1') {
      const s = await page.evaluate(() => window.ykShell.state());
      ok(s.prefs && s.prefs.time === 2 && !s.plan && !s.mistakes.length && !s.wrote, 'n1: Start over should erase the progress and keep the time setting, got ' + JSON.stringify({ prefs: s.prefs, plan: !!s.plan, m: s.mistakes.length, wrote: s.wrote }));
    }
    await ctx.close();
  }
  note('Start over: checked');
}

/* ---------- 2. backups: saved, refused, sanitised, loaded; by download and by the share sheet ---------- */
async function backups(browser) {
  const files = {};
  for (const app of [APPS.n1, APPS.main]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    const page = await open(ctx, app.at);
    const first = await savedState(page, app);
    await seed(page, app, first);
    ok(await screenIs(page, 'Main'), `${app.key}: a saved plan should open on the week path`);
    // save
    await click(page, MENU, 450);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), click(page, 'button:has-text("Save a backup")', 300)]);
    const file = path.join(SCRATCH, app.key + '-backup.json');
    await dl.saveAs(file);
    files[app.key] = file;
    const b = JSON.parse(fs.readFileSync(file, 'utf8'));
    ok(new RegExp('^yaoki-' + (app.kind === 'n1' ? 'n1-' : '') + 'backup-\\d{4}-\\d\\d-\\d\\d\\.json$').test(dl.suggestedFilename()), `${app.key}: the backup's file name, got ` + dl.suggestedFilename());
    ok(b.yaoki === 'backup' && b.app === app.kind && b.state && b.state.started === true, `${app.key}: the backup should be this app's saved state, got ` + JSON.stringify(b).slice(0, 160));
    ok(JSON.stringify(b.state) === JSON.stringify(await stored(page, app)), `${app.key}: the backup should hold exactly what is saved`);
    ok((await text(page)).includes('Backup saved to your downloads: ' + dl.suggestedFilename()), `${app.key}: the menu should say where the backup went`);
    // Start over, then another plan on this "new phone", then the backup back
    await click(page, 'button:has-text("Start over")', 1500);
    await click(page, 'button:has-text("Start over")', 500);
    ok((await stored(page, app) || {}).started !== true, `${app.key}: Start over should leave nothing started`);
    if (app.kind === 'n1') ok(((await stored(page, app)) || {}).prefs && (await stored(page, app)).prefs.time === 1.5, 'n1: Start over should keep the time setting in what is saved');
    const other = app.kind === 'n1' ? await savedState(page, app, { mistakes: [], wrote: '', wroteWords: [], prefs: { time: 1 }, plan: undefined }) : await savedState(page, app, { done: {}, mistakes: [], wrote: '' });
    if (app.kind === 'n1') other.plan = await page.evaluate(() => { const N = window.ykN1; return N.make({ start: N.today(), exam: N.sessions()[1].date, pace: 45 }); });
    await seed(page, app, other);
    const pick = async (f) => {
      await click(page, MENU, 450);
      const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 6000 }), click(page, 'button:has-text("Load a backup")', 100)]);
      await fc.setFiles(f);
      await page.waitForTimeout(600);
    };
    await pick(file);
    let t = await text(page);
    ok(t.includes('バックアップを読み込みますか') && t.includes('made on ') && t.includes('It replaces the progress on this phone'), `${app.key}: loading should ask first, with the backup's day, got ` + t.slice(0, 200));
    const holds = app.kind === 'n1' ? ['with 1 day stamped', '1 mistake in the notebook', '2 kanji and 1 word written by hand'] : ['your N2 plan, with 1 day done', '1 mistake in the notebook', '2 kanji written by hand'];
    for (const w of holds) ok(t.includes(w), `${app.key}: the load question should say what the backup holds: "${w}"`);
    const load = page.locator('button:has-text("Load the backup")').first();
    ok(await load.isDisabled(), `${app.key}: the Load button should be asleep as it appears`);
    await page.screenshot({ path: path.join(SCRATCH, 'load-ask-' + app.key + '.png') });
    await load.click({ timeout: 4000 });
    await page.waitForTimeout(600);
    ok(await screenIs(page, 'Main'), `${app.key}: a loaded backup with a plan should open on the week path`);
    const back = await stored(page, app);
    ok(JSON.stringify(back) === JSON.stringify(b.state), `${app.key}: after loading, what is saved should be the backup's state, got ` + JSON.stringify(back).slice(0, 200));
    // other files are refused, and say why
    const junk = path.join(SCRATCH, 'junk.json');
    fs.writeFileSync(junk, '{"hello": "world"}');
    await pick(junk);
    ok((await text(page)).includes(app.kind === 'n1' ? 'That file is not a backup of Yaoki N1.' : 'That file is not a backup of Yaoki.'), `${app.key}: a file that is not a backup should be refused`);
    await click(page, 'button:has-text("Close")', 300);
    ok(JSON.stringify(await stored(page, app)) === JSON.stringify(b.state), `${app.key}: a refused file should change nothing`);
    await ctx.close();
  }
  // each app refuses the other's backup; a damaged backup brings in only what passes the checks a save goes through
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    for (const [app, foreign, says] of [[APPS.n1, files.main, 'That backup is from Yaoki (N5 to N2), not from Yaoki N1.'], [APPS.main, files.n1, 'That backup is from Yaoki N1, not from this app (N5 to N2).']]) {
      const page = await open(ctx, app.at);
      await seed(page, app, await savedState(page, app));
      await click(page, MENU, 450);
      const [fc] = await Promise.all([page.waitForEvent('filechooser'), click(page, 'button:has-text("Load a backup")', 100)]);
      await fc.setFiles(foreign);
      await page.waitForTimeout(500);
      ok((await text(page)).includes(says), `${app.key}: the other app's backup should be refused: "${says}"`);
      await page.close();
    }
    const page = await open(ctx, APPS.n1.at);
    const good = await savedState(page, APPS.n1);
    const damaged = { yaoki: 'backup', app: 'n1', saved: new Date().toISOString(), state: { ...good, mistakes: [{ src: 5 }, null, { src: 'w.u1l1.1', wrong: 'y', at: 1 }], wrote: 'abc日本日!', wroteWords: [1, '日本', '日本', 'x'.repeat(40)], prefs: { time: 7 }, games: 'not records', mock: { id: 1, done: false }, g: 9 } };
    const f = path.join(SCRATCH, 'damaged.json');
    fs.writeFileSync(f, JSON.stringify(damaged));
    const read = await page.evaluate((t) => window.ykApp.readBackup(t), JSON.stringify(damaged));
    ok(read.ok && read.state.mistakes.length === 1 && read.state.mistakes[0].src === 'w.u1l1.1' && read.state.wrote === '日本' && JSON.stringify(read.state.wroteWords) === '["日本"]' && read.state.prefs.time === 1 && read.state.games === null && read.state.mock === null && read.state.g === 0,
      'n1: a damaged backup should come through the same checks as a save, got ' + JSON.stringify(read.state && { m: read.state.mistakes, wrote: read.state.wrote, words: read.state.wroteWords, prefs: read.state.prefs, games: read.state.games, mock: read.state.mock, g: read.state.g }));
    // a backup that has started but holds no plan opens the goal screen, as such a save does
    const noPlan = await page.evaluate((t) => window.ykApp.readBackup(t), JSON.stringify({ yaoki: 'backup', app: 'n1', state: { started: true, mistakes: [{ src: 'w.u1l1.0' }] } }));
    ok(noPlan.ok && noPlan.state.started === false && noPlan.state.screen === 'Goal' && noPlan.state.mistakes.length === 1, 'n1: a backup started without a plan should open the goal screen with its notebook, got ' + JSON.stringify(noPlan.state).slice(0, 160));
    const noDays = await page.evaluate((t) => window.ykApp.readBackup(t), JSON.stringify({ yaoki: 'backup', app: 'n1', state: { started: true, plan: { days: [] } } }));
    ok(noDays.ok && noDays.state.started === false && noDays.state.plan === null && noDays.state.screen === 'Goal', 'n1: a backup whose plan has no days should bring no plan, got ' + JSON.stringify(noDays.state).slice(0, 160));
    const mainRead = await page.evaluate(() => [window.ykApp.readBackup('not json'), window.ykApp.readBackup('[1,2]'), window.ykApp.readBackup('{"yaoki":"backup","app":"n1","state":[1]}')]);
    ok(mainRead.every((r) => !r.ok && r.why === 'not-backup'), 'n1: text that is not a backup should be refused, got ' + JSON.stringify(mainRead));
    await ctx.close();
  }
  // on an iPhone the backup goes through the share sheet (Save to Files), not a download
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => {
      window.__shared = [];
      navigator.canShare = (d) => !!(d && d.files && d.files.length);
      navigator.share = async (d) => { for (const f of d.files) window.__shared.push({ name: f.name, type: f.type, text: await f.text() }); };
    });
    const page = await open(ctx, testUrl(APPS.n1, 'screen=Main&plan=demo&day=17&ykdate=2026-11-18'));
    await click(page, MENU, 450);
    await click(page, 'button:has-text("Save a backup")', 600);
    const shared = await page.evaluate(() => window.__shared);
    ok(shared.length === 1 && /^yaoki-n1-backup-.*\.json$/.test(shared[0].name) && JSON.parse(shared[0].text).app === 'n1' && JSON.parse(shared[0].text).state.plan.days.length > 0, 'n1 on an iPhone: the backup should go to the share sheet, got ' + JSON.stringify(shared.map((s) => s.name)));
    ok((await text(page)).includes('Backup made: yaoki-n1-backup-'), 'n1 on an iPhone: the menu should say the backup was made');
    await ctx.close();
  }
  note('backups: checked');
}

/* ---------- 3. the N1 app's settings (app.prefs) ---------- */
async function prefs(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const app = APPS.n1;
  for (const [given, want] of [['{"time":2}', 2], ['{"time":1.5}', 1.5], ['{"time":0}', 0], ['{"time":3}', 1], ['{"time":"2"}', 1], ['', 1]]) {
    const page = await open(ctx, testUrl(app, 'screen=Main&plan=demo&day=17&ykdate=2026-11-18' + (given ? '&prefs=' + encodeURIComponent(given) : '')));
    const got = await page.evaluate(() => ({ state: window.ykShell.state().prefs, app: window.ykShell.app().prefs }));
    ok(got.state.time === want && got.app.time === want, `n1: &prefs=${given || '(none)'} should give the screens time ${want}, got ` + JSON.stringify(got));
    await page.close();
  }
  // the menu's row: four choices, the one in force pressed; a choice is the screens' at once
  let page = await open(ctx, testUrl(app, 'screen=Main&plan=demo&day=17&ykdate=2026-11-18'));
  await click(page, MENU, 450);
  const row = page.locator('[role="group"][aria-label^="Time"] button');
  ok((await row.count()) === 4 && (await row.allTextContents()).join('|').replace(/\s+/g, '') === 'ふつうNormal|1.5倍More|2倍Double|なしNoclock', 'n1: the menu should have the time row (Normal, More, Double, No clock), got ' + (await row.allTextContents()).join('|'));
  ok((await page.locator('[role="group"][aria-label^="Time"] button[aria-pressed="true"]').textContent()).includes('Normal'), 'n1: Normal should be chosen at first');
  await click(page, '[role="group"][aria-label^="Time"] button:has-text("No clock")', 200);
  ok((await page.evaluate(() => window.ykShell.app().prefs.time)) === 0 && (await page.locator('[role="group"][aria-label^="Time"] button[aria-pressed="true"]').textContent()).includes('No clock'), 'n1: choosing No clock should give the screens time 0');
  // Change the plan keeps it
  await click(page, '[role="dialog"] button:has-text("Change the plan")', 500);
  ok((await page.evaluate(() => window.ykShell.state().prefs.time)) === 0, 'n1: Change the plan should keep the time setting');
  await page.close();
  // saved with the progress, read back, checked when read
  page = await open(ctx, app.at);
  await seed(page, app, await savedState(page, app, { prefs: { time: 9 } }));
  await click(page, MENU, 450);
  ok((await page.locator('[role="group"][aria-label^="Time"] button[aria-pressed="true"]').textContent()).includes('Normal'), 'n1: a saved time that is not one of the four should read as Normal');
  await click(page, '[role="group"][aria-label^="Time"] button:has-text("Double")', 200);
  ok(((await stored(page, app)) || {}).prefs.time === 2, 'n1: the time setting should be saved with the progress');
  await page.reload();
  await ready(page);
  await click(page, MENU, 450);
  ok((await page.locator('[role="group"][aria-label^="Time"] button[aria-pressed="true"]').textContent()).includes('Double'), 'n1: the saved time setting should come back when the app opens');
  await ctx.close();
  note('settings: checked');
}

/* ---------- 4. a save started without a plan; a mistake dated on the test's day ---------- */
async function saves(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const app = APPS.n1;
  let page = await open(ctx, app.at);
  await seed(page, app, { started: true, g: 1, k: 0, r: 0, mistakes: [{ src: 'w.u1l1.0', wrong: 'x', at: 1 }], wrote: '日本', wroteWords: ['日本'], mock: { id: 1, done: true, score: 3, of: 12, at: '2026-11-01' } });
  ok(await screenIs(page, 'Goal'), 'n1: a save that has started but has no plan should open the goal screen, not the sample plan');
  await click(page, 'button:has-text("Paint the first eye")', 400);
  await click(page, 'a:has-text("Start")', 800);
  const s = await stored(page, app);
  ok(s && s.started && s.plan && s.mistakes.length === 1 && s.wrote === '日本' && JSON.stringify(s.wroteWords) === '["日本"]' && s.mock && s.mock.done, 'n1: the plan made then should keep the notebook, the writing and the mock result, got ' + JSON.stringify(s && { started: s.started, plan: !!s.plan, m: s.mistakes, wrote: s.wrote, words: s.wroteWords, mock: !!s.mock }));
  // a plan without a single day is no plan: the goal screen as on a first visit (it took such a plan for one to change,
  // and stopped with a script error)
  const errs = logs.length;
  await seed(page, app, { started: true, mistakes: [{ src: 'w.u1l1.0', wrong: 'x', at: 1 }], plan: { v: 1, start: today(), exam: later(200), pace: 30, days: [], tests: {}, mocks: {} } });
  ok(await screenIs(page, 'Goal') && (await page.locator('button:has-text("Paint the first eye")').count()) === 1 && logs.length === errs && !(await text(page)).includes('renderVals'),
    'n1: a save whose plan has no days should open the goal screen as on a first visit, got ' + (await text(page)).slice(0, 120) + ' ' + JSON.stringify(logs.slice(errs)));
  await page.close();
  // a test that sets the day (?ykdate=) dates a mistake on that day, so it comes back the test's tomorrow
  page = await open(ctx, testUrl(app, 'screen=Drill&plan=demo&day=16&ykdate=2026-10-14'));
  const answer = await page.evaluate(() => { const N = window.ykN1; const p = window.ykShell.state().plan; const id = N.lessons[p.days[p.open].g].id; const q = N.item('g.' + id + '.d0'); return q ? q.answer : 1; });
  await click(page, `#yk-stage button[aria-pressed] >> nth=${answer === 1 ? 1 : 0}`, 200);
  await click(page, 'button:has-text("Check")', 400);
  const m = await page.evaluate(() => { const x = window.ykShell.state().mistakes[0]; return x ? { src: x.src, day: window.ykN1.localDay(x.at), at: x.at } : null; });
  ok(m && m.day === '2026-10-14', 'n1: with ?ykdate=2026-10-14 a mistake should be dated that day, got ' + JSON.stringify(m));
  await ctx.close();
  note('saves and dates: checked');
}

/* ---------- 5. motion: tab moves, deeper moves, reduced motion ---------- */
async function motion(browser) {
  const rec = () => {
    window.__motion = [];
    const add = (kind) => (e) => {
      const t = e.target;
      const cs = getComputedStyle(t, e.pseudoElement || null);
      window.__motion.push({ kind, name: kind === 'a' ? e.animationName : e.propertyName, d: kind === 'a' ? cs.animationDuration : cs.transitionDuration, n: kind === 'a' ? cs.animationIterationCount : '1', stage: !!(t.closest && t.closest('#yk-stage')) });
    };
    document.addEventListener('animationstart', add('a'), true);
    document.addEventListener('transitionrun', add('t'), true);
  };
  const ms = (list) => list.split(',').map((x) => { x = x.trim(); return x.endsWith('ms') ? parseFloat(x) : parseFloat(x) * 1000; });
  for (const app of [APPS.n1, APPS.main]) {
    const q = app.kind === 'n1' ? 'screen=Main&plan=demo&day=17&ykdate=2026-11-18&motion=1' : 'screen=Main&motion=1';
    // tab to tab: no entrance; deeper: the screen's entrance, yk-in (the main app's screens slide in the way the
    // learner goes, so deeper there is yk-fwd: course.js, C.enter)
    let ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    let page = await open(ctx, testUrl(app, q));
    const entrance = () => page.evaluate(() => {
      const w = document.querySelector('#yk-stage > .sc-host > div > div[style*="animation"]');
      return { tab: document.getElementById('yk-stage').classList.contains('yk-tab'), anim: w ? getComputedStyle(w).animationName : '?', running: w ? w.getAnimations().length : -1 };
    });
    await click(page, 'nav a[href="Notebook.dc.html"]', 60);
    let e = await entrance();
    ok(e.tab && e.anim === 'none' && e.running === 0, `${app.key}: Main to Notebook (two tabs) should have no entrance, got ` + JSON.stringify(e));
    await page.waitForTimeout(300);
    await click(page, 'nav a[href="Main.dc.html"]', 60);
    e = await entrance();
    ok(e.tab && e.anim === 'none', `${app.key}: Notebook back to Main should have no entrance either, got ` + JSON.stringify(e));
    await page.waitForTimeout(300);
    await click(page, 'a:has-text("はじめる"), a:has-text("つづける")', 60);
    e = await entrance();
    const deeper = app.kind === 'n1' ? 'yk-in' : 'yk-fwd';
    ok(!e.tab && e.anim === deeper && e.running === 1, `${app.key}: Main into a day (deeper) should keep its entrance (${deeper}), got ` + JSON.stringify(e));
    await ctx.close();
    // reduced motion: every CSS animation and transition that runs is cut to 1 ms, once; the control run shows real ones
    for (const reduce of [false, true]) {
      ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: reduce ? 'reduce' : 'no-preference' });
      await ctx.addInitScript(rec);
      page = await open(ctx, testUrl(app, q));
      await page.waitForTimeout(400);
      await click(page, MENU, 400);
      await click(page, 'button[aria-label="Play the test sound"]', 400);
      await click(page, 'button:has-text("Close")', 300);
      await click(page, 'nav a[href="Notebook.dc.html"]', 300);
      await click(page, 'nav a[href="Main.dc.html"]', 300);
      await click(page, 'a:has-text("はじめる"), a:has-text("つづける")', 500);
      const seen = await page.evaluate(() => window.__motion);
      const names = [...new Set(seen.map((x) => x.kind + ':' + x.name))];
      if (!reduce) ok(seen.some((x) => Math.max(...ms(x.d)) > 100), `${app.key}: without reduced motion the screens should animate (control), got ` + names.join(' '));
      else {
        const long = seen.filter((x) => Math.max(...ms(x.d)) > 1 || (x.kind === 'a' && x.n !== '1'));
        ok(seen.length >= 3 && !long.length, `${app.key}: under reduced motion every CSS animation and transition should last 1 ms, once (${names.join(' ')}), too long: ` + JSON.stringify(long.slice(0, 4)));
        ok(seen.every((x) => x.stage), `${app.key}: every animation should be inside the stage, which the rule covers`);
      }
      await ctx.close();
    }
  }
  note('motion: checked');
}

/* ---------- 6. the screens' classes, and the touchstart listener ---------- */
async function classes(browser) {
  for (const app of [APPS.n1, APPS.main]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(() => {
      window.__touch = [];
      const add = EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener = function (type, fn, opts) { if (this === document && type === 'touchstart') window.__touch.push(opts); return add.call(this, type, fn, opts); };
    });
    const page = await open(ctx, testUrl(app, app.kind === 'n1' ? 'screen=Main&plan=demo&day=17&ykdate=2026-11-18' : 'screen=Main'));
    const touch = await page.evaluate(() => window.__touch);
    ok(touch.some((o) => o && o.passive === true), `${app.key}: the page should listen for touchstart (passive), so an iPhone shows :active, got ` + JSON.stringify(touch));
    await page.evaluate(() => {
      const box = document.createElement('div');
      box.id = 'infra-box';
      box.innerHTML = '<span class="yk-sr" id="i-sr">hidden words</span><p class="yk-sel" id="i-sel" lang="ja">選べる文です。</p><p id="i-plain">plain</p><button data-press id="i-press" style="position: absolute; left: 100px; top: 380px; width: 160px; height: 56px; z-index: 50; border-radius: 16px; border: 2px solid #1B2440; box-shadow: 0 3px 0 #1B2440; background: #FFFFFF">Press</button>';
      document.getElementById('yk-stage').appendChild(box);
    });
    const look = await page.evaluate(() => {
      const cs = (id) => getComputedStyle(document.getElementById(id));
      const sr = cs('i-sr');
      return { sr: [sr.position, sr.width, sr.height, sr.overflow, sr.clip, sr.whiteSpace], sel: cs('i-sel').userSelect || cs('i-sel').webkitUserSelect, plain: cs('i-plain').userSelect || cs('i-plain').webkitUserSelect, callout: cs('i-sel').webkitTouchCallout };
    });
    ok(JSON.stringify(look.sr) === JSON.stringify(['absolute', '1px', '1px', 'hidden', 'rect(0px, 0px, 0px, 0px)', 'nowrap']), `${app.key}: .yk-sr should hide text from sight only, got ` + JSON.stringify(look.sr));
    ok(look.sel === 'text' && look.plain === 'none', `${app.key}: .yk-sel text should be selectable (the rest not), got ` + JSON.stringify(look));
    const b = await page.locator('#i-press').boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    const pressed = await page.evaluate(() => { const cs = getComputedStyle(document.getElementById('i-press')); return { t: cs.transform, s: cs.boxShadow }; });
    await page.mouse.up();
    const up = await page.evaluate(() => getComputedStyle(document.getElementById('i-press')).boxShadow);
    ok(pressed.t === 'matrix(1, 0, 0, 1, 0, 3)' && pressed.s === 'none' && up !== 'none', `${app.key}: a data-press button should sink 3 px onto its shadow while pressed, got ` + JSON.stringify({ pressed, up }));
    await ctx.close();
  }
  note('classes: checked');
}

/* ---------- 7. the N1 sound player ---------- */
async function sound(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => {
    window.__decodes = 0;
    window.__starts = [];
    const P = window.AudioContext && window.AudioContext.prototype;
    if (!P) return;
    const dec = P.decodeAudioData;
    P.decodeAudioData = function (...a) { window.__decodes += 1; return dec.apply(this, a); };
    const S = window.AudioBufferSourceNode.prototype;
    const start = S.start;
    S.start = function (...a) { window.__starts.push(this.buffer ? Math.round(this.buffer.duration * 1000) : 0); return start.apply(this, a); };
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => logs.push('pageerror: ' + String(e).slice(0, 200)));
  const keys = [];
  await page.route('**/assets/audio/*.mp3', async (r) => {
    const f = decodeURIComponent(r.request().url().split('/').pop().split('?')[0]);
    if (keys.bad && f === keys.bad) return r.fulfill({ contentType: 'audio/mpeg', body: Buffer.from('A'.repeat(4000)) });
    if (keys.gone && f === keys.gone) return r.abort('internetdisconnected');
    return r.continue();
  });
  await page.goto(BASE + testUrl(APPS.n1, 'screen=Main&plan=demo&day=17&ykdate=2026-11-18'));
  await ready(page);
  const clips = await page.evaluate(() => Object.keys(window.__ykClips).filter((k) => window.__ykClips[k].u && /^w\./.test(k)).slice(0, 12).map((k) => [k, window.__ykClips[k].u.split('/').pop()]));
  keys.bad = clips[0][1];
  keys.gone = clips[1][1];
  const play = (k, wait = 700) => page.evaluate(async ([key, w]) => { const s = window.ykSound; const r = s.play(key); await new Promise((ok) => setTimeout(ok, w)); return r; }, [k, wait]);
  // a clip that will not decode: it is marked failed and the output with it; unlock() (inside the next tap) makes a new
  // output, and the next clip plays (before, has() stayed false for every clip until the app went to the background)
  await page.evaluate(() => window.ykSound.unlock());
  await play(clips[0][0]);
  const after = await page.evaluate((k) => ({ failed: window.ykSound.failed(k[0]), other: window.ykSound.has(k[1]) }), [clips[0][0], clips[2][0]]);
  ok(after.failed, 'n1 sound: a clip that cannot be decoded should be failed()');
  const starts = await page.evaluate(() => window.__starts.length);
  const renewed = await page.evaluate((k) => { const s = window.ykSound; s.unlock(); return s.has(k); }, clips[2][0]);
  ok(renewed, 'n1 sound: after unlock(), the other clips should be offered again, got has() ' + renewed + ' (before unlock: ' + after.other + ')');
  await play(clips[2][0]);
  ok((await page.evaluate(() => window.__starts.length)) === starts + 1, 'n1 sound: the next clip should play once unlock() replaced the failed output');
  // a clip that cannot be fetched (offline, never stored) is failed() too; retry() clears it and plays it again
  await play(clips[1][0], 500);
  ok(await page.evaluate((k) => window.ykSound.failed(k), clips[1][0]), 'n1 sound: a clip that could not be fetched should be failed()');
  keys.gone = null;
  const retried = await page.evaluate(async (k) => { const s = window.ykSound; s.retry(k); const was = s.failed(k); s.unlock(); s.play(k); await new Promise((ok) => setTimeout(ok, 700)); return { was, now: s.failed(k) }; }, clips[1][0]);
  ok(!retried.was && !retried.now && (await page.evaluate(() => window.__starts.length)) === starts + 2, 'n1 sound: retry() should clear the failure and the clip should then play, got ' + JSON.stringify(retried));
  // only a few decoded clips are kept: of ten played, the last ones are decoded once, the first again when played again
  await page.evaluate(() => window.ykSound.stop());
  for (const [k] of clips.slice(2, 12)) await play(k, 350);
  const d0 = await page.evaluate(() => window.__decodes);
  await play(clips[11][0], 350);
  const d1 = await page.evaluate(() => window.__decodes);
  await play(clips[2][0], 350);
  const d2 = await page.evaluate(() => window.__decodes);
  ok(d1 === d0 && d2 === d0 + 1, `n1 sound: the clip played last should stay decoded and the one played ten clips ago should be let go (decodes ${d0}, ${d1}, ${d2})`);
  // ready() decodes only as many as are kept
  const r0 = await page.evaluate(() => window.__decodes);
  await page.evaluate((ks) => window.ykSound.ready(ks), clips.slice(0, 12).map((c) => c[0]).filter((k, i) => i > 1));
  await page.waitForTimeout(800);
  const r1 = await page.evaluate(() => window.__decodes);
  ok(r1 - r0 <= 7, 'n1 sound: ready() should decode at most seven clips ahead, decoded ' + (r1 - r0));
  await ctx.close();
  note('sound: checked');
}

/* ---------- 8. the offline worker, both apps, and the menu's offline lines ---------- */
async function offline(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => {
    window.__persist = 0;
    if (navigator.storage) navigator.storage.persist = () => { window.__persist += 1; return Promise.resolve(false); };
  });
  const controlled = (page, app) => page.waitForFunction((at) => { const c = navigator.serviceWorker.controller; return !!c && new URL(c.scriptURL).pathname === at + 'sw.js'; }, app.at, { timeout: 60000 });
  const requests = (from, at) => host.log.slice(from).filter((r) => r.path.startsWith(at) && !r.path.slice(at.length).includes('n1/'));
  // the main app's first visit
  let mark = host.log.length;
  const main = await open(ctx, APPS.main.at + '?sw');
  await controlled(main, APPS.main);
  await main.waitForTimeout(800);
  const firstVisit = (app, from) => {
    const files = listOf(app.dir(), 'FILES').map((f) => app.at + f.slice(2));
    const got = requests(from, app.at);
    const twice = files.filter((p) => p !== app.at && got.filter((r) => r.path === p).length > 1);
    const store = files.length;
    return { twice, store, asked: got.filter((r) => /(^|&)v=/.test(r.q)).length };
  };
  let fv = firstVisit(APPS.main, mark);
  ok(!fv.twice.length, 'main: on a first visit the worker should not fetch again a file the page has just loaded, fetched twice: ' + fv.twice.slice(0, 5).join(' '));
  ok((await main.evaluate((p) => caches.keys().then((k) => k.filter((x) => x.startsWith(p))), APPS.main.store)).length === 1, 'main: one store');
  const mainStore = await main.evaluate(async (p) => { const k = (await caches.keys()).find((x) => x.startsWith(p)); return (await (await caches.open(k)).keys()).length; }, APPS.main.store);
  ok(mainStore === fv.store, `main: the store should hold all ${fv.store} files, got ${mainStore}`);
  note(`main first visit: ${fv.asked} of ${fv.store} files fetched by the worker, the rest kept from the page`);
  // the N1 address without its final slash, before the N1 app's worker exists: the host's redirect, then the N1 app
  let page = await ctx.newPage();
  await page.goto(BASE + '/Yaoki/n1');
  await ready(page);
  ok(new URL(page.url()).pathname === '/Yaoki/n1/' && APPS.n1.build.test(await page.evaluate(() => window.__ykBuild)), 'main worker in charge: /Yaoki/n1 should open the N1 app at /Yaoki/n1/, got ' + page.url() + ' ' + (await page.evaluate(() => window.__ykBuild)));
  await page.goto(BASE + '/Yaoki/anything-here');
  await ready(page);
  ok(APPS.main.build.test(await page.evaluate(() => window.__ykBuild)), 'an unknown name in the main app\'s folder should still open the main app');
  await page.close();
  // the N1 app's first visit, held by the main app's worker until its own is in (its install held back a moment):
  // meanwhile the menu must not say the app is stored
  mark = host.log.length;
  host.delay = (url, q) => (url.startsWith('/Yaoki/n1/') && /(^|&)v=/.test(q) ? 2500 : 0);
  const n1 = await ctx.newPage();
  n1.on('pageerror', (e) => logs.push('pageerror: ' + String(e).slice(0, 200)));
  await n1.goto(BASE + APPS.n1.at + '?sw');
  await ready(n1);
  const early = await n1.evaluate(() => ({ by: navigator.serviceWorker.controller && new URL(navigator.serviceWorker.controller.scriptURL).pathname, offline: window.ykApp.offline() }));
  ok(early.by === '/Yaoki/sw.js' && early.offline === 'no', 'n1 first visit: while the main app\'s worker holds the page, the app is not stored yet, got ' + JSON.stringify(early));
  host.delay = null;
  await controlled(n1, APPS.n1);
  await n1.waitForFunction(() => window.ykApp && window.ykApp.offline() === 'yes', null, { timeout: 20000 }).catch(() => {});
  await n1.waitForTimeout(1500);
  await ready(n1);
  ok((await n1.evaluate(() => window.ykApp.offline())) === 'yes', 'n1: once its own worker is in, the app is stored');
  fv = firstVisit(APPS.n1, mark);
  ok(!fv.twice.length, 'n1: on a first visit the worker should not fetch again a file the page has just loaded, fetched twice: ' + fv.twice.slice(0, 5).join(' '));
  note(`n1 first visit: ${fv.asked} of ${fv.store} files fetched by the worker, the rest kept from the page`);
  // a plan: persist() is asked once, and the clips come five at a time; the menu counts them
  ok((await n1.evaluate(() => window.__persist)) === 0, 'n1: no plan, no persist()');
  const clipsAll = Object.keys(listOf(APPS.n1.dir(), 'LAZY')).length;
  host.most = 0;
  host.delay = (url) => (/\.mp3$/.test(url) ? 250 : 0);
  await seed(n1, APPS.n1, await savedState(n1, APPS.n1));
  await click(n1, MENU, 600);
  const persisted = await n1.evaluate(() => window.__persist);
  ok(persisted === 1, 'n1: with a plan, navigator.storage.persist() should be asked once, got ' + persisted);
  await n1.waitForTimeout(2500);
  const most = host.most;
  host.delay = null;
  ok(most >= 4 && most <= 6, 'n1: the worker should fetch the clips four to six at a time, at most ' + most + ' were in flight');
  let t = await text(n1);
  ok(t.includes('The app is stored for offline use.') && /Sound for offline use: [\d,]+ of 1,493 clips\./.test(t), 'n1: the menu should count the clips stored, got ' + (t.match(/Your progress[^.]*\.[^.]*\.[^.]*\./) || [t.slice(0, 120)])[0]);
  const counted = await n1.evaluate(() => window.ykApp.soundStored());
  const inStore = await n1.evaluate(async (p) => { let n = 0; for (const k of await caches.keys()) if (k.startsWith(p)) n += (await (await caches.open(k)).keys()).filter((r) => /\.mp3\?h=/.test(r.url)).length; return n; }, APPS.n1.store);
  ok(counted && counted.of === clipsAll && Math.abs(counted.have - inStore) <= 10, `n1: the count should be the clips in the store (${inStore} of ${clipsAll}), got ` + JSON.stringify(counted));
  for (let i = 0; i < 120 && ((await n1.evaluate(() => window.ykApp.soundStored())) || {}).have < clipsAll; i++) await n1.waitForTimeout(500);
  await n1.waitForTimeout(3500);
  t = await text(n1);
  ok(t.includes('Sound for offline use: all 1,493 clips.'), 'n1: with every clip stored the menu should say so, got ' + (t.match(/Sound for offline use:[^.]*\./) || ['nothing'])[0]);
  await n1.screenshot({ path: path.join(SCRATCH, 'menu-n1-offline.png') });
  // the menu at its tallest (a plan, the clip count, the sound check's note, a backup's note): the sheet stops below the
  // status bar's strip (the design's top 50 px, cut off in a browser) and scrolls, with its rows whole and Close in view
  await click(n1, 'button[aria-label="Play the test sound"]', 4200);
  await click(n1, 'button:has-text("Save a backup")', 500);
  const sheet = await n1.evaluate(() => {
    const st = document.getElementById('yk-stage').getBoundingClientRect();
    const k = st.height / 844;
    const d = document.querySelector('[role="dialog"]');
    const r = d.getBoundingClientRect();
    const close = [...d.querySelectorAll('button')].find((b) => /Close/.test(b.textContent)).getBoundingClientRect();
    const squeezed = [...d.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < 43.5).map((b) => b.textContent.trim());
    return { top: Math.round((r.top - st.top) / k), bottom: Math.round((r.bottom - st.top) / k), close: Math.round((close.bottom - st.top) / k), scrolls: d.scrollHeight > d.clientHeight + 1, squeezed };
  });
  ok(sheet.top >= 50 && sheet.close <= sheet.bottom && !sheet.squeezed.length, 'n1: the menu at its tallest should stay below the top 50 px with Close in view and no button squeezed, got ' + JSON.stringify(sheet));
  await n1.screenshot({ path: path.join(SCRATCH, 'menu-n1-tallest.png') });
  await click(n1, 'button:has-text("Close")', 300);
  ok((await main.evaluate(() => window.__persist)) === 0, 'main: persist() is the N1 app\'s only');
  // offline: the N1 address without its slash still opens the N1 app (the main app's worker knows its store), an unknown name the main app
  host.down = true;
  page = await ctx.newPage();
  await page.goto(BASE + '/Yaoki/n1');
  await ready(page);
  ok(new URL(page.url()).pathname === '/Yaoki/n1/' && APPS.n1.build.test(await page.evaluate(() => window.__ykBuild)), 'offline: /Yaoki/n1 should open the N1 app from its own store, got ' + page.url());
  await page.goto(BASE + '/Yaoki/anything-here');
  await ready(page);
  ok(APPS.main.build.test(await page.evaluate(() => window.__ykBuild)), 'offline: an unknown name should open the main app');
  await page.close();
  host.down = false;
  // a new build with only its date changed: each app's new worker fetches the files that changed, and nothing else
  const was = { main: versionOf(APPS.main.dir()), n1: versionOf(APPS.n1.dir()) };
  const oldFiles = { main: listOf(APPS.main.dir(), 'SUMS'), n1: listOf(APPS.n1.dir(), 'SUMS') };
  buildBoth({ YK_BUILD_DATE: 'infra test, the next build' });
  mark = host.log.length;
  for (const [p, app] of [[main, APPS.main], [n1, APPS.n1]]) {
    await p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    const now = versionOf(app.dir());
    /* the new worker first copies over every clip that did not change: about a second here, more on a busy machine. It is
       in once it is the active one and the old build's store is gone (asked with evaluate, again and again: waitForFunction
       takes a promise for a yes and returns at once) */
    const over = () => p.evaluate(async ([pre, v, old]) => {
      const keys = await caches.keys();
      const r = await navigator.serviceWorker.getRegistration();
      return keys.includes(pre + v) && !keys.includes(pre + old) && !!r.active && r.active.state === 'activated' && !r.installing && !r.waiting;
    }, [app.store, now, was[app.key]]);
    let tookOver = false;
    for (const end = Date.now() + 120000; !tookOver && Date.now() < end;) { tookOver = await over(); if (!tookOver) await p.waitForTimeout(200); }
    ok(tookOver, app.key + ': the new build\'s worker should take over');
    await p.waitForTimeout(800);
    const sums = listOf(app.dir(), 'SUMS');
    const changed = Object.keys(sums).filter((f) => sums[f] !== oldFiles[app.key][f]).map((f) => app.at + f.slice(2));
    const fetched = [...new Set(requests(mark, app.at).filter((r) => r.path !== app.at + 'sw.js').map((r) => r.path))];
    const extra = fetched.filter((x) => !changed.includes(x));
    ok(was[app.key] !== now && changed.length >= 1 && !extra.length && changed.every((c) => fetched.includes(c)), `${app.key}: an update should fetch only the ${changed.length} changed file(s) (${changed.join(' ')}), fetched ` + fetched.join(' '));
    const kept = await p.evaluate(async ([pre, v]) => (await (await caches.open(pre + v)).keys()).length, [app.store, now]);
    ok(kept === Object.keys(sums).length + (app.kind === 'n1' ? clipsAll : 0), `${app.key}: the new store should hold every file${app.kind === 'n1' ? ' and every clip' : ''}, got ${kept}`);
    note(`${app.key} update: fetched ${fetched.length} file(s): ${fetched.join(' ')}`);
  }
  await ctx.close();
  note('offline worker: checked');
}

/* ---------- 9. the build's warning about @keyframes that differ ---------- */
function keyframesWarning(warnN1, warnMain) {
  ok(!/WARNING: @keyframes/.test(warnN1), 'n1: the N1 build should declare every @keyframes alike, got ' + (warnN1.match(/WARNING: @keyframes[^\n]*/) || [''])[0]);
  const main = (warnMain.match(/WARNING: @keyframes[^\n]*/g) || []);
  if (main.length) note('main build warns (screens of the main app): ' + main.map((w) => w.slice(0, 90)).join(' | '));
  // a copy of the N1 screens where one screen's yk-fade moves differently, another's is the same with other spacing
  const proj = path.join(SCRATCH, 'project');
  fs.mkdirSync(proj);
  const src = path.join(ROOT, 'yaoki-n1', 'project');
  for (const f of fs.readdirSync(src)) if (f !== 'Games.dc.html' && f !== 'Readiness.dc.html') fs.symlinkSync(path.join(src, f), path.join(proj, f));
  const add = (f, rule) => {
    const was = fs.readFileSync(path.join(src, f), 'utf8');
    const now = was.replace(/(<helmet>[\s\S]*?<style>)/, (m) => m + '\n' + rule);
    if (now === was) throw new Error(f + ' has no helmet style to add a rule to');
    fs.writeFileSync(path.join(proj, f), now);
  };
  add('Games.dc.html', '@keyframes yk-fade{from{opacity:.4}to{opacity:1}}');
  add('Readiness.dc.html', '@keyframes yk-up{from{opacity: 0; transform: translateY(28px)}to{opacity: 1; transform: none}}');
  const warn = build('N1', TESTNAME + '-keyframes', { YK_PROJECT: proj });
  fs.rmSync(path.join(APPDIR, TESTNAME + '-keyframes'), { recursive: true, force: true });
  fs.rmSync(path.join(APPDIR, TESTNAME + '-keyframes-preview'), { recursive: true, force: true });
  ok(/WARNING: @keyframes yk-fade is declared differently in \w+\.dc\.html and Games\.dc\.html/.test(warn), 'the build should warn about two yk-fade that differ, got ' + (warn.match(/WARNING[^\n]*/g) || ['no warning']).join(' | '));
  ok(!/@keyframes yk-up/.test(warn), 'the build should not warn about the same yk-up written with other spacing');
  note('keyframes warning: checked');
}

/* ---------- the run ---------- */
(async () => {
  let warns = { warnMain: '', warnN1: '' };
  if (!process.env.INFRA_NOBUILD || !fs.existsSync(path.join(DIR, 'n1', 'sw.js'))) { warns = buildBoth(); note('built both apps into ' + TESTNAME); }
  // the worker's list: a hash for every file it installs, the page's own address as index.html
  for (const app of [APPS.main, APPS.n1]) {
    const files = listOf(app.dir(), 'FILES');
    const sums = listOf(app.dir(), 'SUMS');
    const wrong = files.filter((f) => sums[f] !== crypto.createHash('sha256').update(fs.readFileSync(path.join(app.dir(), f === './' ? 'index.html' : f))).digest('hex').slice(0, 10));
    ok(files.length > 20 && Object.keys(sums).length === files.length && !wrong.length, `${app.key}: sw.js should give every installed file its content hash, wrong: ` + wrong.slice(0, 3).join(' '));
  }
  await new Promise((r) => server.listen(PORT, r));
  const browser = await chromium.launch();
  const steps = [['Start over', () => startOver(browser)], ['backups', () => backups(browser)], ['settings', () => prefs(browser)], ['saves', () => saves(browser)], ['motion', () => motion(browser)], ['classes', () => classes(browser)], ['sound', () => sound(browser)], ['offline', () => offline(browser)], ['keyframes', () => keyframesWarning(warns.warnN1, warns.warnMain)]];
  const only = (process.env.INFRA_ONLY || '').split(',').filter(Boolean);
  for (const [name, run] of steps) {
    if (only.length && !only.includes(name)) continue;
    try { await run(); } catch (e) { fails += 1; console.log('  CRASH in ' + name + ': ' + String(e.stack || e).split('\n').slice(0, 3).join(' / ')); }
  }
  await browser.close();
  server.close();
  ok(!logs.length, 'script errors: ' + JSON.stringify(logs.slice(0, 5)));
  if (!process.env.INFRA_KEEP) {
    fs.rmSync(DIR, { recursive: true, force: true });
    fs.rmSync(DIR + '-preview', { recursive: true, force: true });
    fs.rmSync(SCRATCH, { recursive: true, force: true });
  } else note('kept: ' + DIR + ' and screenshots in ' + SCRATCH);
  console.log(fails ? `INFRA FAIL (${fails})` : 'INFRA PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); server.close(); console.log('INFRA FAIL'); process.exit(1); });
