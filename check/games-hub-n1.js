// The games' hub (Games.dc.html), the second eye (Eyes.dc.html) and the canvas (App.dc.html, canvas.json and the
// TShell patch of setup-site.sh) in the N1 app build (SPEC 4 and 6, WPH):
//   1. the Games tab of Main, Mock, Notebook and Readiness opens the hub ([data-yk-hub]), with Games the current tab;
//   2. the sample plan (day 17, 2026-11-18): the top card shows ykGames.pick() (its game, its line and why); はじめる
//      opens Round with that request (ykGame.state()), and もどる on the result comes back to the hub, which then shows
//      the round's best; the warm-up as the pick (a day stamped yesterday) and a weak round as the pick;
//   3. a tile opens the start sheet: each mode, a set step, a length and (karuta) a stage change the request that
//      はじめる sends (read back from Round); a closed set shows its need and cannot start; 苦手 is off under 3 weak spots
//      and on with &games= holding 3; the weak sheet: a row a game, 苦手を練習, the notebook's row;
//   4. the settings sheet: each chip writes games.settings (the app's state at once, then the round's state().games);
//   5. a fresh plan and no plan: karuta and 貝あわせ show their needs, daruma, はんこ and 飛び石 are open (a game not
//      built yet: 準備中 · Coming soon, disabled);
//   6. today's spread note on day 17 (not done; it opens Today), not on day 16 (done);
//   7. Eyes (screen=Eyes, 2026-12-09): ask; 合格した writes games.eyes for the plan's exam, two pupils (the component's
//      state), the line, the acts; 次の目標 opens Goal; passed before: the end state at once; 今回はだめだった plays the
//      fall (__ykYaokiActs) and saves nothing; まだ opens Main; the hub's Yaoki has two eyes after a pass;
//   8. the inspector clean, with screenshots (check/out/games-hub-n1-*.png) of the hub on the sample plan, a fresh plan,
//      the start sheet, the settings sheet, the weak sheet, Eyes ask, pass (its end state), done and fail; reduced
//      motion (nothing moving after a tap, the end states drawn); the console clean throughout;
//   9. canvas.json holds the three boards in their row; App.dc.html loads the games and shows the three screens; the
//      TShell patch (bash setup-site.sh --tshell) gives a prototype whose state reads games and prefs from the address.
// The games not built yet (ready: false) are stood in for by the probe in parts 2 to 4 and 8 (a test-only stand-in: the
// probe's rules under the game's own id, names, stages and length scale; hanko's last two sets and all of kai kept
// closed, so closed sets and a closed game are seen too), so the hub's own behaviour is checked before the games are
// merged. A game that is ready plays itself: once the five are built the same checks run on them.
// Prints GAMES HUB PASS.
// usage: YK_LEVEL=N1 bash run-app.sh games-hub-n1.js
'use strict';
const fs = require('fs');
const os = require('os');
const vm = require('vm');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { openBoard, inspect, out } = require('./rt-check.js');
const H = require('./games-helpers.js');

const TODAY = '2026-11-18';
const AFTER = '2026-12-09';
const PROJECT = path.join(__dirname, '..', 'yaoki-n1', 'project');
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } return !!cond; };
const note = (msg) => console.log(msg);
const J = (x) => JSON.stringify(x);
const allLogs = [];

/* the bank, the plan engine and the games' engine in Node (a fresh plan; the TShell's own code) */
function load(search) {
  const window = { __ykToday: TODAY };
  const box = { window, location: { search: search || '', hostname: 'localhost' }, URLSearchParams, console };
  vm.createContext(box);
  for (const f of ['n1-content.js', 'n1.js', 'yk-games.js']) vm.runInContext(fs.readFileSync(path.join(PROJECT, f), 'utf8'), box, { filename: f });
  return box;
}

/* the stand-in: a game registered not ready gets the probe's rules (game-probe.js) under its own id, names, stages
   and length scale. Daruma has a warm-up deck (so the warm-up can be the pick); hanko's sets p7 and p8 and all of kai
   are met by nobody (closed); karuta has its three stages */
function standIn() {
  let real;
  Object.defineProperty(window, 'ykGames', {
    configurable: true,
    enumerable: true,
    get() { return real; },
    set(v) {
      real = v;
      if (!v || typeof v.register !== 'function' || v.__standIn) return;
      v.__standIn = true;
      const reg = v.register;
      v.register = function (def) {
        const p = v.def('probe');
        if (def && def.ready === false && def.id !== 'probe' && p) {
          const own = { id: def.id, ja: def.ja, en: def.en, skill: def.skill, boardH: p.boardH, stages: def.stages || null, hintAfter: def.hintAfter, icon: '', ready: true, hidden: false, standIn: true };
          if (def.lenScale) own.lenScale = def.lenScale;
          if (def.id === 'karuta' && !own.stages) own.stages = [{ id: 'word', ja: 'ことば', en: 'Words' }, { id: 'sent', ja: '文', en: 'Sentences' }, { id: 'reply', ja: '返事', en: 'Replies' }];
          if (def.id === 'daruma') own.warm = (ctx) => p.items(ctx).slice(0, 8);
          const closed = def.id === 'kai' ? () => true : def.id === 'hanko' ? (x) => x.set === 'p7' || x.set === 'p8' : null;
          if (closed) own.items = (ctx) => p.items(ctx).map((x) => (closed(x) ? Object.assign({}, x, { review: false, at: null }) : x));
          def = Object.assign({}, p, own);
        }
        return reg.call(v, def);
      };
    },
  });
}

/* the address of a screen in test mode */
function url(o) {
  let q = 'screen=' + (o.screen || 'Games');
  const plan = o.plan === undefined ? 'demo' : o.plan;
  if (plan === 'demo') q += '&plan=demo&day=' + (o.open == null ? 17 : o.open);
  else if (plan) q += '&plan=' + H.enc(plan) + (o.open != null ? '&day=' + o.open : '');
  q += '&ykdate=' + (o.date || TODAY);
  if (o.games) q += '&games=' + H.enc(o.games);
  if (o.mistakes) q += '&m=' + H.enc(o.mistakes);
  return 'TShell.dc.html?' + q;
}
async function open(browser, o = {}) {
  const prep = async (page) => {
    await page.addInitScript((f) => { window.__ykGamesFast = f; }, o.fast == null ? 20 : o.fast);
    if (o.stand !== false) await page.addInitScript(standIn);
    if (o.reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
  };
  const r = await openBoard(browser, url(o), '', prep);
  allLogs.push([o.name || url(o).slice(0, 80), r.logs]);
  await r.page.waitForSelector(o.screen && o.screen !== 'Games' ? '#yk-stage' : '[data-yk-hub]', { timeout: 6000 });
  return r.page;
}
const hub = (page) => page.evaluate(() => (window.ykHub ? window.ykHub.state() : null));
const eyes = (page) => page.evaluate(() => (window.ykEyes ? window.ykEyes.state() : null));
const screen = (page) => page.evaluate(() => (window.ykShell ? window.ykShell.state().screen : ''));
const acts = (page) => page.evaluate(() => (window.__ykYaokiActs || []).map((a) => a.act));
const text = async (page, sel) => ((await page.locator(sel).first().textContent()) || '').replace(/\s+/g, ' ').trim();
async function tap(page, sel, after = 80) { await page.locator(sel).first().click({ timeout: 4000 }); await page.waitForTimeout(after); }
/* ykGames.pick() for the app as it stands, worked out in the page */
const pickNow = (page) => page.evaluate(() => { const G = window.ykGames; return G.pick(window.ykShell.state(), G.today()); });
/* a screenshot after the screen settles, and the inspector: clean or a failure */
async function look(page, name, what) {
  const info = await H.snap(page, 'games-hub-n1-' + name);
  ok(H.clean(info), what + ': the inspector: ' + J(info.issues.concat(info.errors)));
  if (info.pad.length) note('PAD WARNING (' + what + ') ' + J(info.pad));
  return info;
}
/* はじめる (or another way into Round): the round as it opens */
async function into(page, sel) {
  await tap(page, sel, 0);
  return H.waitPhase(page, ['ask', 'empty', 'soon'], 8000);
}
/* × and やめる: back to the hub */
async function quit(page) {
  await tap(page, '[aria-label="Quit the round"]', 120);
  await tap(page, '[role="dialog"][aria-label="Quit the round?"] a[data-k="go"]', 0);
  await page.waitForSelector('[data-yk-hub]', { timeout: 6000 });
  await page.waitForTimeout(120);
}
const SCRIM = '[data-yk-hub] > div > button[aria-label="Close"]';
async function sheetOpen(page, name) { return (await page.locator('[data-yk-sheet="' + name + '"]').count()) === 1; }
async function pressed(page, key) { return page.locator('[data-yk-chip="' + key + '"]').getAttribute('aria-pressed'); }
async function off(page, sel) { return page.locator(sel).first().evaluate((b) => b.disabled); }

(async () => {
  const browser = await chromium.launch();
  const box = load('');
  const N = box.window.ykN1;
  const DEMO = N.demo();
  const exam = DEMO.exam;
  const d16 = DEMO.days[16].d;

  // ---------- 1. the Games tab of the four screens opens the hub ----------
  {
    const page = await open(browser, { screen: 'Main', name: 'tabs', stand: false });
    for (const from of ['Main', 'Mock', 'Notebook', 'Readiness']) {
      if (from !== 'Main') { await tap(page, '[data-yk-hub] nav a[href="' + from + '.dc.html"]', 250); }
      ok(await screen(page) === from, 'the hub\'s tab bar opens ' + from + ', got ' + (await screen(page)));
      await tap(page, 'nav[aria-label="Main"] a[href="Games.dc.html"]', 250);
      ok(await page.locator('[data-yk-hub]').count() === 1 && await page.locator('[data-yk-hub] nav a[aria-current="page"][href="Games.dc.html"]').count() === 1, from + ': the Games tab opens the hub, with Games the current tab');
    }
    /* the hub as it ships in this build: a game not built yet says 準備中 and cannot be tapped */
    const h = await hub(page);
    const ready = await page.evaluate(() => window.ykGames.list().map((d) => [d.id, d.ready]));
    for (const [id, r] of ready) {
      const t = h.tiles.find((x) => x.id === id);
      if (!r) ok(t && t.state === 'soon' && t.off && t.status === '準備中 · Coming soon' && await off(page, '[data-yk-tile="' + id + '"]'), id + ' (not built yet): 準備中 · Coming soon, disabled, got ' + J(t));
    }
    if (!ready.some((x) => x[1])) ok(await page.locator('[data-yk-top] a[data-k="go"]').count() === 0 && await text(page, '[data-yk-title]') === 'ゲームは準備中です', 'no game ready: the top card says so, with no はじめる');
    await look(page, 'tabs', 'the hub as built');
    await page.close();
    note('tabs: checked');
  }

  // ---------- 2. the sample plan: the top card is the pick, and it plays ----------
  {
    const page = await open(browser, { name: 'sample' });
    const pick = await pickNow(page);
    const h = await hub(page);
    ok(pick && J(h.pick) === J(pick), 'the hub\'s pick is ykGames.pick(), got ' + J(h.pick) + ' and ' + J(pick));
    if (pick) {
      const def = await page.evaluate((g) => { const d = window.ykGames.def(g); return { ja: d.ja, en: d.en }; }, pick.g);
      ok(await text(page, '[data-yk-title]') === def.ja + ' · ' + pick.why.ja, 'the top card names the game and the pick, got ' + J(await text(page, '[data-yk-title]')));
      ok(await text(page, '[data-yk-why]') === pick.why.en, 'the top card says why, got ' + J(await text(page, '[data-yk-why]')));
      ok((await page.locator('[data-yk-top] a[data-k="go"]').getAttribute('aria-label')).startsWith('Start ' + def.en), 'はじめる is named for the game');
      await look(page, 'sample', 'the hub on the sample plan');
      const s = await into(page, '[data-yk-top] a[data-k="go"]');
      ok(s.id === pick.g && s.mode === pick.mode && s.set === (pick.set || '') && s.phase === 'ask', 'はじめる opens Round with the pick, got ' + J({ id: s.id, mode: s.mode, set: s.set, phase: s.phase }));
      ok(s.games && s.games.now && s.games.now.from === 'Games' && s.games.now.g === pick.g, 'the request is kept as games.now, from the hub, got ' + J(s.games && s.games.now));
      const end = await H.playOut(page, 'r'.repeat(s.of));
      const r = end && end.phase === 'result' ? end : await H.waitPhase(page, 'result');
      ok(r.result && r.result.clean === s.of, 'the round plays to its result, got ' + J(r.result && { clean: r.result.clean, of: r.result.of }));
      await page.waitForTimeout(300);
      await tap(page, '[role="dialog"][data-d="card"] a[data-k="close"]', 0);
      await page.waitForSelector('[data-yk-hub]', { timeout: 6000 });
      await page.waitForTimeout(150);
      ok(await page.locator('[data-yk-hub]').count() === 1 && !(await page.evaluate(() => !!window.ykGame)), 'もどる on the result comes back to the hub');
      const t = (await hub(page)).tiles.find((x) => x.id === pick.g);
      if (pick.mode === 'mix') ok(t && t.status.indexOf('ベスト ' + s.of + '/' + s.of) >= 0, 'the tile then shows the mix\'s best, got ' + J(t && t.status));
      const next = await pickNow(page);
      ok(J((await hub(page)).pick) === J(next), 'after a round the top card follows the pick again, got ' + J((await hub(page)).pick));
    }
    await page.close();

    /* the warm-up: day 16 stamped yesterday, its kanji a day later */
    const warmPage = await open(browser, { name: 'warm-up', games: { stamped: { [d16]: '2026-11-17' } } });
    const wp = await pickNow(warmPage);
    ok(wp && wp.g === 'daruma' && wp.mode === 'day' && wp.day === d16, 'a day stamped yesterday makes the warm-up the pick, got ' + J(wp));
    if (wp) {
      ok(await text(warmPage, '[data-yk-title]') === 'だるま落とし · ' + wp.why.ja && await text(warmPage, '[data-yk-why]') === wp.why.en, 'the warm-up on the top card, got ' + J(await text(warmPage, '[data-yk-title]')));
      /* day 16 (week 3, day 3) was done on another date than its own, so it is named by its place (p-hub-6) */
      ok(wp.why.ja === '第3週・3日目の漢字' && (await warmPage.locator('[data-yk-top] a[data-k="go"]').getAttribute('aria-label')) === 'Start Daruma drop, the kanji of week 3, day 3', 'the warm-up\'s はじめる is named for its day, by its place on the path, got ' + J(await warmPage.locator('[data-yk-top] a[data-k="go"]').getAttribute('aria-label')));
      await look(warmPage, 'warm-up', 'the warm-up on the top card');
      const s = await into(warmPage, '[data-yk-top] a[data-k="go"]');
      ok(s.id === 'daruma' && s.mode === 'day', 'the warm-up opens Round in its mode, got ' + J({ id: s.id, mode: s.mode }));
    }
    await warmPage.close();
    note('the sample plan: checked');
  }

  // ---------- 3. the start sheet, the weak spots and the weak sheet ----------
  {
    const page = await open(browser, { name: 'start sheet' });
    const ids = await page.evaluate(() => window.ykGames.list().filter((d) => d.ready).map((d) => d.id));
    /* a tile opens the start sheet; with nothing weak, 苦手 is off */
    for (const id of ids) {
      const t = (await hub(page)).tiles.find((x) => x.id === id);
      if (!t || t.off) continue;
      await tap(page, '[data-yk-tile="' + id + '"]', 300);
      ok(await sheetOpen(page, 'start') && (await hub(page)).game === id, id + ': the tile opens the start sheet');
      ok(await off(page, '[data-yk-chip="mode-weak"]'), id + ': 苦手 is off with no weak spots');
      ok(await page.locator('[data-yk-sheet="start"] [role="group"]').count() >= 2, id + ': the sheet has its mode and length rows');
      await tap(page, SCRIM, 200);
      ok(!(await sheetOpen(page, 'start')), id + ': the scrim closes the sheet');
    }
    /* the mix as it opens, then a set, a step and a length: the request はじめる sends */
    const pickGame = await page.evaluate(() => {
      const H2 = window.ykHub.owner;
      const m = H2.memo.val;
      const two = Object.keys(m.per).find((id) => m.per[id].ready && m.per[id].open && !m.per[id].stages && m.per[id].st[''].sets.filter((s) => s.open).length >= 2);
      return two || '';
    });
    ok(!!pickGame, 'a game with two open sets to step through');
    if (pickGame) {
      await tap(page, '[data-yk-tile="' + pickGame + '"]', 300);
      ok(await pressed(page, 'mode-mix') === 'true' && await pressed(page, 'len-8') === 'true', pickGame + ': the sheet opens on おまかせ and the length setting');
      let req = (await hub(page)).req;
      ok(req && req.mode === 'mix' && req.len === 8, pickGame + ': the request is a mix of 8, got ' + J(req));
      let s = await into(page, '[data-yk-sheet="start"] a[data-k="go"]');
      ok(s.id === pickGame && s.mode === 'mix' && s.phase === 'ask', pickGame + ': はじめる opens the mix, got ' + J({ id: s.id, mode: s.mode, of: s.of }));
      await quit(page);
      await tap(page, '[data-yk-tile="' + pickGame + '"]', 300);
      await tap(page, '[data-yk-chip="mode-set"]', 120);
      ok(await page.locator('[data-yk-set]').count() === 1, pickGame + ': セット shows the stepper');
      const first = await page.locator('[data-yk-set]').getAttribute('data-yk-set');
      ok(await off(page, '[data-yk-step="prev"]') === (await page.evaluate((g) => window.ykHub.owner.memo.val.per[g].st[''].sets[0].id, pickGame) === first), pickGame + ': ‹ is off on the first set only');
      /* step on to the next open set */
      let at = first;
      for (let k = 0; k < 12; k++) {
        if (await off(page, '[data-yk-step="next"]')) break;
        await tap(page, '[data-yk-step="next"]', 60);
        at = await page.locator('[data-yk-set]').getAttribute('data-yk-set');
        if ((await hub(page)).can) break;
      }
      ok(at !== first, pickGame + ': › steps to another set, got ' + at);
      await tap(page, '[data-yk-chip="len-5"]', 150);
      ok(await pressed(page, 'len-5') === 'true' && await page.evaluate(() => window.ykShell.state().games.settings.len) === 5, pickGame + ': the length chip writes settings.len at once');
      req = (await hub(page)).req;
      ok(req && req.mode === 'set' && req.set === at && req.len === 5, pickGame + ': the request is the set stepped to, 5 long, got ' + J(req));
      await look(page, 'start-sheet', 'the start sheet, a set');
      s = await into(page, '[data-yk-sheet="start"] a[data-k="go"]');
      ok(s.id === pickGame && s.mode === 'set' && s.set === at && s.of === 5, pickGame + ': はじめる opens that set, 5 long, got ' + J({ id: s.id, mode: s.mode, set: s.set, of: s.of }));
      await quit(page);
      /* the sheet opens again on the set asked for last */
      await tap(page, '[data-yk-tile="' + pickGame + '"]', 300);
      await tap(page, '[data-yk-chip="mode-set"]', 120);
      ok(await page.locator('[data-yk-set]').getAttribute('data-yk-set') === at, pickGame + ': the stepper opens on the set played last');
      await tap(page, SCRIM, 200);
    }
    /* a closed set: its need, and はじめる off */
    const closedSet = await page.evaluate(() => {
      const m = window.ykHub.owner.memo.val;
      for (const id of Object.keys(m.per)) {
        const p = m.per[id];
        if (!p.ready || !p.open || p.stages) continue;
        const k = p.st[''].sets.findIndex((s) => !s.open);
        if (k > 0) return { id, k, need: p.st[''].sets[k].need };
      }
      return null;
    });
    if (closedSet) {
      await tap(page, '[data-yk-tile="' + closedSet.id + '"]', 300);
      await tap(page, '[data-yk-chip="mode-set"]', 120);
      for (let k = 0; k < 20 && (await hub(page)).req.set !== (await page.evaluate((c) => window.ykHub.owner.memo.val.per[c.id].st[''].sets[c.k].id, closedSet)); k++) await tap(page, '[data-yk-step="next"]', 40);
      const msg = await text(page, '[data-yk-set]');
      ok(msg.indexOf(closedSet.need.ja) >= 0 && msg.indexOf(closedSet.need.en) >= 0, closedSet.id + ': a closed set shows its need, got ' + J(msg));
      ok(await page.locator('[data-yk-sheet="start"] button[data-k="go"][disabled]').count() === 1 && !(await hub(page)).can, closedSet.id + ': はじめる is off on a closed set');
      await look(page, 'start-closed', 'the start sheet, a closed set');
      await tap(page, SCRIM, 200);
    } else note('  (no game with a closed set after an open one here: that look is left out)');
    /* karuta: the stage chips */
    if (ids.indexOf('karuta') >= 0 && !(await hub(page)).tiles.find((x) => x.id === 'karuta').off) {
      await tap(page, '[data-yk-tile="karuta"]', 300);
      ok(await page.locator('[data-yk-chip^="stage-"]').count() === 3, 'karuta: three stage chips');
      await tap(page, '[data-yk-chip="stage-sent"]', 120);
      const req = (await hub(page)).req;
      ok(req && req.stage === 'sent' && await pressed(page, 'stage-sent') === 'true', 'karuta: a stage chip changes the request, got ' + J(req));
      await look(page, 'start-karuta', 'the start sheet, karuta\'s stages');
      if ((await hub(page)).can) {
        const s = await into(page, '[data-yk-sheet="start"] a[data-k="go"]');
        ok(s.id === 'karuta' && s.stage === 'sent', 'karuta: はじめる opens the stage asked for, got ' + J({ id: s.id, stage: s.stage }));
        await quit(page);
      } else note('  (karuta\'s 文 stage cannot deal on this plan: its round is not opened)');
    }
    /* a game that scales the length (ishi): the chips say 3 / 5 / 8 and 12 deals 8 */
    const scaled = await page.evaluate(() => { const d = window.ykGames.def('ishi'); return d && d.ready && d.lenScale ? [5, 8, 12].map((L) => d.lenScale(L)) : null; });
    if (scaled && !(await hub(page)).tiles.find((x) => x.id === 'ishi').off) {
      await tap(page, '[data-yk-tile="ishi"]', 300);
      const labels = await page.locator('[data-yk-chip^="len-"]').allTextContents();
      ok(J(labels.map((x) => x.trim())) === J(scaled.map(String)), 'ishi: the length chips are scaled, got ' + J(labels));
      await tap(page, '[data-yk-chip="len-12"]', 150);
      const s = await into(page, '[data-yk-sheet="start"] a[data-k="go"]');
      ok(s.id === 'ishi' && s.of === scaled[2], 'ishi: 12 deals ' + scaled[2] + ', got ' + s.of);
      await quit(page);
    }
    /* the weak spots of two games, in the page's own keys: three for one (苦手 on), two for another (off) */
    const weak = await page.evaluate((today) => {
      const G = window.ykGames;
      const app = window.ykShell.state();
      const out = {};
      const games = window.ykGames.list().filter((d) => d.ready).map((d) => d.id);
      games.slice(0, 2).forEach((id, n) => {
        const c = G.ctx(id, {}, app, today);
        /* items of different groups, which no game's clash keeps apart (two words of one kanji, two of one lesson) */
        const seen = {};
        const keys = G.def(id).items(c).filter(c.open).filter((x) => { const k = x.group || x.key; if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, n ? 2 : 3).map((x) => x.key);
        out[id] = {};
        keys.forEach((k) => { out[id][k] = [1, 0, '2026-11-17']; });
      });
      return out;
    }, TODAY);
    await page.close();
    const [w3, w2] = Object.keys(weak);
    ok(w3 && Object.keys(weak[w3]).length === 3 && w2 && Object.keys(weak[w2]).length === 2, 'weak spots made for two games, got ' + J(weak));
    if (w3 && w2) {
      const wpage = await open(browser, { name: 'weak', games: { weak } });
      const pick = await pickNow(wpage);
      ok(pick && pick.g === w3 && pick.mode === 'weak' && J((await hub(wpage)).pick) === J(pick), 'three weak spots make the weak round the pick, got ' + J(pick));
      ok((await text(wpage, '[data-yk-title]')).indexOf('苦手 3') >= 0, 'the top card says 苦手 3, got ' + J(await text(wpage, '[data-yk-title]')));
      await tap(wpage, '[data-yk-tile="' + w2 + '"]', 300);
      ok(await off(wpage, '[data-yk-chip="mode-weak"]') && (await text(wpage, '[data-yk-chip="mode-weak"]')).indexOf('苦手 2') >= 0, w2 + ': 苦手 2 is off (under 3)');
      await tap(wpage, SCRIM, 200);
      await tap(wpage, '[data-yk-tile="' + w3 + '"]', 300);
      ok(!(await off(wpage, '[data-yk-chip="mode-weak"]')) && (await text(wpage, '[data-yk-chip="mode-weak"]')).indexOf('苦手 3') >= 0, w3 + ': 苦手 3 is on');
      await tap(wpage, '[data-yk-chip="mode-weak"]', 120);
      ok((await hub(wpage)).req.mode === 'weak', w3 + ': 苦手 changes the request');
      let s = await into(wpage, '[data-yk-sheet="start"] a[data-k="go"]');
      ok(s.id === w3 && s.mode === 'weak' && s.of === 3 && s.gold, w3 + ': はじめる opens its three weak spots, got ' + J({ id: s.id, mode: s.mode, of: s.of, gold: s.gold }));
      await quit(wpage);
      /* the 苦手 tile and the weak sheet */
      ok((await text(wpage, '[data-yk-status="weak"]')).indexOf('5 · 練習する') >= 0, 'the 苦手 tile counts 5, got ' + J(await text(wpage, '[data-yk-status="weak"]')));
      await tap(wpage, '[data-yk-tile="weak"]', 300);
      ok(await sheetOpen(wpage, 'weak'), 'the 苦手 tile opens the weak sheet');
      ok(await wpage.locator('[data-yk-weak]').count() === (await wpage.evaluate(() => window.ykGames.list().filter((d) => d.ready).length)), 'a row for each game that is ready');
      ok((await text(wpage, '[data-yk-count="' + w3 + '"]')).indexOf('3 weak spots') === 0 && !(await off(wpage, '[data-yk-practise="' + w3 + '"]')), w3 + ': 3 weak spots, Practise on');
      ok((await text(wpage, '[data-yk-count="' + w2 + '"]')).indexOf('2 weak spots') === 0 && await off(wpage, '[data-yk-practise="' + w2 + '"]'), w2 + ': 2 weak spots, Practise off');
      ok(await wpage.locator('[data-yk-notebook]').count() === 1 && (await text(wpage, '[data-yk-notebook]')).indexOf('Your notebook keeps its own mistakes') >= 0, 'the last row leads to the notebook');
      await look(wpage, 'weak-sheet', 'the weak sheet');
      s = await into(wpage, '[data-yk-practise="' + w3 + '"]');
      ok(s.id === w3 && s.mode === 'weak', 'Practise opens the weak round, got ' + J({ id: s.id, mode: s.mode }));
      await quit(wpage);
      await tap(wpage, '[data-yk-tile="weak"]', 300);
      await tap(wpage, '[data-yk-notebook]', 250);
      ok(await screen(wpage) === 'Notebook', 'the notebook row opens the notebook, got ' + (await screen(wpage)));
      await wpage.close();
    }
    note('the start sheet and the weak spots: checked');
  }

  // ---------- 4. the settings sheet: each chip writes games.settings ----------
  {
    const page = await open(browser, { name: 'settings' });
    await tap(page, '[data-yk-open="settings"]', 300);
    ok(await sheetOpen(page, 'settings'), '⚙ opens the settings sheet');
    const want = { sfx: 'all', len: 12, hints: 'never', wait: true };
    for (const [k, v] of Object.entries(want)) {
      await tap(page, '[data-yk-chip="' + k + '-' + v + '"]', 120);
      const got = await page.evaluate(() => window.ykShell.state().games && window.ykShell.state().games.settings);
      ok(got && got[k] === v && await pressed(page, k + '-' + v) === 'true', 'settings: ' + k + ' ' + v + ' is written at once, got ' + J(got));
    }
    await look(page, 'settings', 'the settings sheet');
    await tap(page, '[data-yk-sheet="settings"] button[data-k="close"]', 200);
    ok(!(await sheetOpen(page, 'settings')), 'とじる closes the settings sheet');
    ok((await text(page, '[data-yk-top] a[data-k="go"]')).indexOf('about two minutes') >= 0, 'the top card reads the length (12: about two minutes)');
    const s = await into(page, '[data-yk-top] a[data-k="go"]');
    ok(J(s.games && s.games.settings) === J(want), 'the round reads the settings back, got ' + J(s.games && s.games.settings));
    const scale = await page.evaluate((g) => { const d = window.ykGames.def(g); return d.lenScale ? d.lenScale(12) : 12; }, s.id);
    ok(s.of === scale, 'the round is as long as the setting, got ' + s.of);
    await quit(page);
    await tap(page, '[data-yk-open="settings"]', 300);
    await tap(page, '[data-yk-chip="sfx-off"]', 120);
    ok(await page.evaluate(() => window.ykShell.state().games.settings.sfx) === 'off', 'settings: なし writes sfx off');
    await page.close();
    note('settings: checked');
  }

  // ---------- 5. a fresh plan and no plan: what is open ----------
  {
    const sessions = N.sessions(TODAY);
    const fresh = N.make({ start: TODAY, exam: sessions[0].date, pace: 45 });
    for (const [name, plan] of [['fresh', fresh], ['no-plan', null]]) {
      const page = await open(browser, { name, plan, stand: false });
      const h = await hub(page);
      const defs = await page.evaluate(() => window.ykGames.list().map((d) => ({ id: d.id, ready: d.ready })));
      for (const d of defs) {
        const t = h.tiles.find((x) => x.id === d.id);
        const disabled = await off(page, '[data-yk-tile="' + d.id + '"]');
        if (!d.ready) ok(t.state === 'soon' && disabled, name + ': ' + d.id + ' (not built yet) says 準備中, got ' + J(t));
        else if (d.id === 'karuta' || d.id === 'kai') ok(t.state === 'need' && disabled && t.need > 0 && t.status.length > 0, name + ': ' + d.id + ' shows its need, got ' + J(t));
        else ok(t.state === 'open' && !disabled, name + ': ' + d.id + ' is open, got ' + J(t));
      }
      ok(await page.locator('[data-yk-spread]').count() === (plan ? 1 : 0), name + ': the spread note ' + (plan ? 'shows (day 1 not done)' : 'is not there without a plan'));
      await look(page, name, 'the hub, ' + name);
      await page.close();
    }
    /* the stand-in's closed game: its need on the tile, disabled */
    const page = await open(browser, { name: 'closed game' });
    const kai = await page.evaluate(() => window.ykGames.def('kai').standIn);
    if (kai) {
      const t = (await hub(page)).tiles.find((x) => x.id === 'kai');
      ok(t.state === 'need' && t.off && /あと4/.test(t.status) && await off(page, '[data-yk-tile="kai"]') && await page.locator('[data-yk-tile="kai"] svg rect').count() === 1, 'a closed game shows its need and a lock, disabled, got ' + J(t));
    }
    await page.close();
    note('fresh plan and no plan: checked');
  }

  // ---------- 6. today's spread first ----------
  {
    const page = await open(browser, { name: 'spread' });
    ok(await page.locator('[data-yk-spread]').count() === 1, 'day 17 (not done): the spread note shows');
    await tap(page, '[data-yk-spread]', 250);
    ok(await screen(page) === 'Today', 'the note opens Today, got ' + (await screen(page)));
    await page.close();
    const p16 = await open(browser, { name: 'spread 16', open: 16 });
    ok(await p16.locator('[data-yk-spread]').count() === 0, 'day 16 (done): no note');
    await p16.close();
    note('the spread note: checked');
  }

  // ---------- 7. the second eye ----------
  {
    let page = await open(browser, { screen: 'Eyes', date: AFTER, name: 'eyes ask' });
    await page.waitForSelector('[data-yk-eyes]');
    let e = await eyes(page);
    ok(e && e.phase === 'ask' && e.yaoki.eyes === 1 && /one eye/.test(e.label) && !e.line, 'Eyes asks, Yaoki with one eye, got ' + J(e));
    ok(await page.locator('[data-yk-pass]').count() === 1 && await page.locator('[data-yk-fail]').count() === 1 && await page.locator('[data-yk-wait]').count() === 1, 'three answers');
    await look(page, 'eyes-ask', 'Eyes, ask');
    await tap(page, '[data-yk-pass]', 30);
    const g = await page.evaluate(() => window.ykShell.state().games);
    ok(g && g.eyes && g.eyes.exam === exam && g.eyes.two === AFTER, '合格した writes games.eyes for the plan\'s exam at once, got ' + J(g && g.eyes));
    e = await eyes(page);
    ok(e.phase === 'pass' && e.yaoki.eyes === 2 && /both eyes/.test(e.label) && /両目が入りました/.test(e.line), '合格した: two pupils, his label and the line, got ' + J(e));
    ok(await page.locator('[data-yk-line]').getAttribute('role') === 'status' && (await text(page, '[data-yk-line]')).indexOf('両目が入りました！') >= 0, 'the line is in the live region');
    ok(await page.locator('[data-yk-next]').count() === 1 && await page.locator('[data-yk-back]').count() === 1 && await page.locator('[data-yk-pass]').count() === 0, 'the buttons become 次の目標 and もどる at once');
    await page.waitForTimeout(400);
    await H.settle(page, 4000);
    const a = await acts(page);
    ok(a.indexOf('paint') >= 0 && a.filter((x) => x === 'hop').length >= 2, 'Yaoki paints his eye and hops twice, got ' + J(a));
    ok(await page.locator('[data-yk-hanko]').count() === 1, 'the 合格 hanko is stamped');
    await look(page, 'eyes-pass', 'Eyes, passed');
    await tap(page, '[data-yk-next]', 250);
    ok(await screen(page) === 'Goal', '次の目標 opens Goal, got ' + (await screen(page)));
    await page.close();
    /* passed before: the end state at once */
    page = await open(browser, { screen: 'Eyes', date: AFTER, name: 'eyes done', games: { eyes: { two: AFTER, exam } } });
    await page.waitForSelector('[data-yk-eyes]');
    e = await eyes(page);
    ok(e.phase === 'done' && e.yaoki.eyes === 2 && await page.locator('[data-yk-hanko]').count() === 1 && /両目が入りました/.test(await text(page, '[data-yk-line]')), 'passed before: both eyes, the hanko and the line at once, got ' + J(e));
    ok(await H.noLongAnimations(page), 'passed before: nothing replays, got ' + J(await H.longAnimations(page)));
    ok((await acts(page)).length === 0, 'passed before: no act');
    await look(page, 'eyes-done', 'Eyes, passed before');
    await tap(page, '[data-yk-back]', 250);
    ok(await screen(page) === 'Main', 'もどる opens Main');
    await page.close();
    /* a pass for another exam: asked again */
    page = await open(browser, { screen: 'Eyes', date: AFTER, name: 'eyes other', games: { eyes: { two: '2026-08-28', exam: '2026-07-05' } } });
    await page.waitForSelector('[data-yk-eyes]');
    e = await eyes(page);
    ok(e.phase === 'ask' && e.yaoki.eyes === 1, 'a pass for another exam date: asked again with one eye, got ' + J(e));
    await page.close();
    /* not this time: the fall, nothing saved */
    page = await open(browser, { screen: 'Eyes', date: AFTER, name: 'eyes fail' });
    await page.waitForSelector('[data-yk-eyes]');
    const before = await page.evaluate(() => JSON.stringify(window.ykShell.state().games));
    await tap(page, '[data-yk-fail]', 30);
    e = await eyes(page);
    ok(e.phase === 'fail' && e.yaoki.eyes === 1 && /七転び八起き/.test(e.line), '今回はだめだった: the line, one eye, got ' + J(e));
    ok((await acts(page)).indexOf('fall') >= 0, 'Yaoki falls and gets up (act fall), got ' + J(await acts(page)));
    await page.waitForTimeout(300);
    await H.settle(page, 4000);
    ok(await page.evaluate(() => JSON.stringify(window.ykShell.state().games)) === before, 'nothing is saved');
    await look(page, 'eyes-fail', 'Eyes, not this time');
    await tap(page, '[data-yk-back]', 250);
    ok(await screen(page) === 'Main', 'もどる opens Main after the fall');
    await page.close();
    /* not yet */
    page = await open(browser, { screen: 'Eyes', date: AFTER, name: 'eyes wait' });
    await page.waitForSelector('[data-yk-eyes]');
    await tap(page, '[data-yk-wait]', 250);
    ok(await screen(page) === 'Main', 'まだ opens Main');
    await page.close();
    /* the hub's Yaoki after a pass for this plan's exam */
    page = await open(browser, { name: 'hub two eyes', games: { eyes: { two: AFTER, exam } } });
    ok((await hub(page)).eyes === 2 && await page.locator('[data-yk-top] svg[data-yk-live][aria-label*="both eyes"]').count() === 1, 'the hub\'s Yaoki has both eyes painted for this plan');
    await page.close();
    note('the second eye: checked');
  }

  // ---------- 8. reduced motion ----------
  {
    let page = await open(browser, { screen: 'Eyes', date: AFTER, name: 'eyes reduced', reduced: true, fast: 0 });
    await page.waitForSelector('[data-yk-eyes]');
    await page.waitForTimeout(300);
    await tap(page, '[data-yk-pass]', 250);
    ok(await H.noLongAnimations(page), 'reduced motion: nothing moves after 合格した, got ' + J(await H.longAnimations(page)));
    const e = await eyes(page);
    ok(e.yaoki.eyes === 2 && await page.locator('[data-yk-hanko]').count() === 1, 'reduced motion: the eye and the hanko simply appear');
    const op = await page.locator('[data-yk-line]').evaluate((el) => getComputedStyle(el).opacity);
    ok(op === '1', 'reduced motion: the line is there, got opacity ' + op);
    await look(page, 'eyes-reduced', 'Eyes, reduced motion');
    await page.close();
    page = await open(browser, { name: 'hub reduced', reduced: true, fast: 0 });
    await page.waitForTimeout(300);
    await tap(page, '[data-yk-open="settings"]', 120);
    ok(await H.noLongAnimations(page), 'reduced motion: the sheet comes up without moving, got ' + J(await H.longAnimations(page)));
    await look(page, 'hub-reduced', 'the hub, reduced motion');
    await page.close();
    note('reduced motion: checked');
  }

  // ---------- 9. the canvas ----------
  {
    const canvas = JSON.parse(fs.readFileSync(path.join(PROJECT, 'canvas.json'), 'utf8'));
    const want = { 'Games.dc.html': [0, 'G1 · Games hub'], 'Round.dc.html': [470, 'G2 · A round (Daruma drop)'], 'Eyes.dc.html': [940, 'G3 · The second eye'] };
    for (const [f, [x, title]] of Object.entries(want)) {
      const b = canvas.boards[f];
      ok(b && b.x === x && b.y === 6420 && b.w === 390 && b.h === 844 && b.radius === 44 && b.is_interactive === true && b.title === title, 'canvas.json: ' + f + ' in the games row, got ' + J(b));
      ok(canvas.order.indexOf(f) >= 0, 'canvas.json: ' + f + ' in the order');
    }
    ok(Object.values(canvas.notes).some((n) => n.y === 6120 && n.text === 'Games' && n.kind === 'title1'), 'canvas.json: the row\'s title');
    const app = fs.readFileSync(path.join(PROJECT, 'App.dc.html'), 'utf8');
    const head = app.split('</head>')[0];
    const scripts = ['sfx.js', 'yk-motion.js', 'yk-yaoki.js', 'yk-games.js', 'game-probe.js'].concat(...['daruma', 'hanko', 'ishi', 'karuta', 'kai'].map((g) => ['game-' + g + '-data.js', 'game-' + g + '.js']));
    const at = scripts.map((f) => head.indexOf('<script src="./' + f + '"></script>'));
    ok(at.every((i) => i > 0) && at.every((i, k) => !k || i > at[k - 1]), 'App.dc.html loads the games\' scripts in order, got ' + J(at));
    for (const n of ['Games', 'Round', 'Eyes']) ok(app.indexOf('<sc-if value="{{ at.' + n + ' }}" hint-placeholder-val="{{ false }}"><div style="animation: yk-in 220ms ease-out"><dc-import name="' + n + '" go="{{ go }}" app="{{ app }}" save="{{ save }}" miss="{{ miss }}" hint-size="390px,844px"></dc-import></div></sc-if>') > 0, 'App.dc.html shows ' + n);
    /* the TShell patch alone, and the prototype it gives, run in Node */
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yk-tshell-'));
    const tsh = path.join(dir, 'TShell.dc.html');
    const said = execFileSync('bash', [path.join(__dirname, 'setup-site.sh'), '--tshell', path.join(PROJECT, 'App.dc.html'), tsh], { encoding: 'utf8', env: Object.assign({}, process.env, { YK_LEVEL: 'N1' }) });
    const t = fs.readFileSync(tsh, 'utf8');
    ok(!/WARNING/.test(said) && t.indexOf("games: JSON.parse(q.get('games') || 'null')") > 0 && t.indexOf("prefs: JSON.parse(q.get('prefs') || 'null') || { time: 1 }") > 0, 'setup-site.sh: the TShell\'s state line reads games and prefs from the address');
    const gIn = { settings: { sfx: 'all', len: 5, hints: 'stuck', wait: false }, eyes: { two: AFTER, exam } };
    const code = t.match(/<script type="text\/x-dc" data-dc-script[^>]*>([\s\S]*?)<\/script>/)[1];
    /* the prototype's logic with a stand-in for the canvas's DCLogic, at an address */
    const tshell = (search) => {
      const b = load(search);
      vm.runInContext('class DCLogic { constructor(p) { this.props = p || {}; this.state = {}; } setState(x) { const add = typeof x === "function" ? x(this.state) : x; this.state = Object.assign({}, this.state, add); } }\n' + code + '\n;this.__C = Component;', b);
      return { vbox: b, c: new b.__C({}) };
    };
    const { vbox, c } = tshell('?screen=Games&plan=demo&day=17&games=' + H.enc(gIn) + '&prefs=' + H.enc({ time: 1.5 }));
    let v = c.renderVals();
    ok(c.state.screen === 'Games' && v.at.Games === true && v.at.Round === false && v.at.Eyes === false, 'TShell: screen=Games shows the hub');
    ok(J(v.app.games) === J(gIn) && v.app.prefs && v.app.prefs.time === 1.5 && c.state.plan.open === 17, 'TShell: games and prefs from the address reach the screens, got ' + J({ games: v.app.games, prefs: v.app.prefs }));
    const plain = tshell('?screen=Main&plan=demo').c;
    ok(plain.state.games === null && plain.state.prefs && plain.state.prefs.time === 1, 'TShell: with neither in the address, games null and prefs { time: 1 }, got ' + J({ games: plain.state.games, prefs: plain.state.prefs }));
    /* the prototype saves through the games' engine, as the app's Shell does: a day done is stamped, with its fx */
    const plan = c.state.plan;
    const doneDay = vbox.window.ykN1.mark(plan, 17, { g: 3, k: 1, r: 1, l: 1 });
    v.save({ plan: doneDay });
    v = c.renderVals();
    ok(v.app.games && v.app.games.stamped && v.app.games.stamped[plan.days[17].d] === TODAY && v.app.fx && v.app.fx.day === plan.days[17].d, 'the prototype\'s save goes through ykGames.onSave (stamped, fx), got ' + J(v.app.games && v.app.games.stamped));
    fs.rmSync(dir, { recursive: true, force: true });
    note('the canvas: checked');
  }

  // ---------- the console, throughout ----------
  for (const [where, logs] of allLogs) ok(!logs.length, 'console problems (' + where + '): ' + J(logs.slice(0, 4)));
  await browser.close();
  console.log(fails ? 'GAMES HUB: ' + fails + ' problem(s)' : 'GAMES HUB PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
