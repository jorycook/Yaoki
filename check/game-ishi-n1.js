// 飛び石 Stepping stones (yaoki-n1/project/game-ishi.js, SPEC 3.3) in the N1 app build:
//   0. the data: every N1 lesson's ★ and exam-style order question, the N2 and N3 course order questions, no N4, no mock;
//   1. set rv: the tiles laid in the right order and わたる: clean, Yaoki on the far bank; a tile taken back; the next
//      sentence with its last two swapped: a slip, the first two locked, tiles 3 and 4 back; then right: ok, not clean;
//      at real speed the crossing plays even when わたる comes right after the last tile, and the next sentence is up
//      within 0.85 s; Yaoki in the water after a wrong crossing (a screenshot);
//   2. an N1 ★ sentence (set u3): a first wrong crossing shows the bank's hint; a second wrong one the order and why;
//      on its comeback wrong twice again: the notebook gains g.<lesson>.s with the tile on ★ or 順番が違う;
//   3. ヒント after 10 s with no tap (sped up), not while the learner taps: one tile placed and locked, not clean;
//   4. the inspector clean on the review sentences with the longest tile and the longest sentence (asked, laid, a
//      slip, a miss); reduced motion (nothing moves, Yaoki in the water face only, then on the far bank); Quit; the
//      console clean throughout. Prints GAME ISHI PASS.
// Screenshots: check/out/game-ishi-n1-*.png.
// usage: YK_LEVEL=N1 bash run-app.sh game-ishi-n1.js
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { chromium } = require('playwright');
const H0 = require('./games-helpers.js');
/* Round counts a tap on an option only once the item is asked and settled (C3 K4: the second press of a double tap never
   answers what replaced the first; 350 ms at real speed, scaled in tests): every answer here waits for that first */
const settled = (page) => page.waitForFunction(() => window.ykGame && window.ykGame.state().ready, null, { timeout: 8000, polling: 10 }).catch(() => {});
const H = Object.assign({}, H0, {
  answer: async (page, right) => { await settled(page); return H0.answer(page, right); },
  playOut: async (page, pattern) => {
    let s = null;
    for (const c of pattern) {
      await H0.waitPhase(page, ['ask']);
      await settled(page);
      await H0.answer(page, c === 'r');
      s = c === 'r' ? await H0.waitPhase(page, ['ask', 'end', 'result']) : await H0.waitPhase(page, ['fb']).then(() => H0.gotIt(page));
    }
    return s;
  },
});

const TODAY = '2026-11-18';
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } return !!cond; };
const note = (msg) => console.log(msg);
const J = (x) => JSON.stringify(x);
const allLogs = [];
const watch = (logs, where) => allLogs.push([where, logs]);

/* the bank, the engine and the game in Node */
function load() {
  const window = { __ykToday: TODAY };
  const box = { window, location: { search: '', hostname: 'example' }, URLSearchParams, console };
  vm.createContext(box);
  const P = path.join(__dirname, '..', 'yaoki-n1', 'project');
  for (const f of ['n1-content.js', 'n1.js', 'yk-games.js', 'game-ishi-data.js', 'game-ishi.js']) vm.runInContext(fs.readFileSync(path.join(P, f), 'utf8'), box, { filename: f });
  return window;
}
const W = load();
const N = W.ykN1;
const DEF = W.ykGames.def('ishi');
const ITEMS = DEF.items(W.ykGames.ctx('ishi', {}, { plan: null }, TODAY));
const itemOf = (src) => ITEMS.find((x) => x.src === src);
/* the sample plan with unit 3's six lessons done (days 17 to 20), so its set deals */
function planU3() {
  const plan = N.demo();
  for (let i = 17; i <= 20; i++) { const x = plan.days[i]; x.p = x.t === 1 ? { t: 1 } : { g: 3, k: 1, r: 1, l: 1 }; }
  plan.open = 21;
  return plan;
}

/* the round's own state for a showing (Round's component, test mode only) */
const st = (page) => page.evaluate(() => window.ykGame.owner.state.st);
const tile = (page, i) => page.locator('[data-k="choice"]').nth(i).click({ timeout: 4000 });
const cross = (page) => page.locator('button[data-k="go"]:not([data-yk-got])').click({ timeout: 4000 });
async function lay(page, order) { await settled(page); for (const k of order) await tile(page, k); }
const liveText = async (page) => (await page.locator('[aria-live]').allTextContents()).join(' ').replace(/\s+/g, ' ');
async function shot(page, name, where) {
  const info = await H.snap(page, 'game-ishi-n1-' + name);
  ok(H.clean(info), (where || name) + ': the inspector: ' + J(info.issues.concat(info.errors)));
  if (info.pad.length) note('PAD WARNING (' + name + ') ' + J(info.pad));
  return info;
}
/* the rest of a round, every sentence right */
async function playRight(page) {
  for (let n = 0; n < 20; n++) {
    const s = await H.waitPhase(page, ['ask', 'result']);
    if (s.phase === 'result') return s;
    await lay(page, s.right);
    await cross(page);
    await H.waitPhase(page, ['ask', 'end', 'result']);
  }
  return H.waitPhase(page, 'result');
}

(async () => {
  const browser = await chromium.launch();

  // ---------- 0. the data ----------
  {
    const d = W.__ykGameData.ishi;
    const n2 = d.rv.filter((s) => (itemOf(s) || {}).level === 'N2').length;
    const n3 = d.rv.filter((s) => (itemOf(s) || {}).level === 'N3').length;
    note('data: N1 ' + d.n1.length + ', N2 ' + n2 + ', N3 ' + n3);
    ok(d.n1.length === 96 && n2 === 108 && n3 === 108 && ITEMS.length === 312, 'the data holds 96 N1, 108 N2 and 108 N3 sentences, got ' + J([d.n1.length, n2, n3, ITEMS.length]));
    ok(d.n1.every((s) => /^g\.u\dl\d\.(s|x2)$/.test(s)) && d.rv.every((s) => /^x\./.test(s) && !/^x\.n4/.test(s)), 'the N1 ★ and exam order questions, and course questions of N2 and N3 only');
    const bad = DEF.selfCheck(W.ykGames.ctx('ishi', {}, { plan: N.demo() }, TODAY));
    ok(bad.length === 0, 'selfCheck: ' + J(bad.slice(0, 4)));
    const sets = W.ykGames.sets('ishi', { plan: N.demo() }, TODAY);
    ok(sets.length === 9 && sets[8].id === 'rv' && sets[8].open && sets[0].open && !sets[2].open && sets[2].n === 6 && sets[2].need && sets[2].need.n === 1 && !sets[3].open && sets[3].need && sets[3].need.n === 7, 'sets: units u1 to u8 and rv; on the sample plan u1 open, u3 (three lessons met, six sentences) one short of seven, u4 seven short, got ' + J(sets.map((x) => [x.id, x.n, x.open])));
    /* three lessons (u3) deal the shortest round, three sentences, one a lesson, but not the default length's (five need
       four lessons at least), so a unit opens at seven sentences, four lessons: every set shown open deals at every length */
    const app0 = { plan: N.demo(), mistakes: [], games: null };
    const u3 = W.ykGames.deal('ishi', { mode: 'set', set: 'u3', len: 5 }, app0, TODAY);
    ok(u3 && u3.items.length === 3 && new Set(u3.items.map((e) => e.item.group)).size === 3 && W.ykGames.deal('ishi', { mode: 'set', set: 'u3', len: 8 }, app0, TODAY) === null, 'u3 on three lessons: three sentences at length 5, none at 8, got ' + J(u3 && u3.items.map((e) => e.item.src)));
    const shut = sets.filter((x) => x.open && [5, 8, 12].some((L) => !W.ykGames.deal('ishi', { mode: 'set', set: x.id, len: L }, app0, TODAY)));
    ok(shut.length === 0, 'every set shown open deals a round at lengths 5, 8 and 12, got ' + J(shut.map((x) => x.id)));
  }

  // ---------- 1. set rv: right, a tile taken back, a slip, right after it ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'ishi', mode: 'set', set: 'rv', len: 5 });
    watch(logs, 'rv round');
    let s = await H.waitPhase(page, 'ask');
    ok(s.id === 'ishi' && s.of === 3 && s.options.length === 4 && s.right.length === 4, 'a round of three sentences (length 5), four tiles, got ' + J({ of: s.of, options: s.options, right: s.right }));
    ok(J(s.right) !== J([0, 1, 2, 3]), 'the tiles are not shown in the answer order');
    ok(await page.locator('[data-yk-slot]').count() === 4 && await page.locator('button[data-k="go"][disabled]').count() === 1, 'four slots; わたる off until all four are laid');
    const it = itemOf(s.src);
    ok(await page.locator('[data-yk-slot="' + (it.star + 1) + '"]').textContent().then((t) => t.includes('★')), 'the ★ slot is marked');
    ok((await page.locator('[data-yk-say="card"]').textContent()).includes('Put the four in order'), 'the question card gives a screen reader the sentence with its gaps');
    await shot(page, 'ask', 'rv: asked');
    // a tile laid, then taken back
    await tile(page, s.right[1]);
    let x = await st(page);
    ok(x.slots[0] === s.right[1] && (await page.locator('[data-k="choice"]').nth(s.right[1]).textContent()).includes(', placed 1st'), 'a tap lays a tile in the first gap, named "placed 1st"');
    const laid = await page.locator('[data-k="choice"]').nth(s.right[1]).evaluate((b) => ({ off: b.disabled, pressed: b.getAttribute('aria-pressed'), op: getComputedStyle(b).opacity }));
    ok(!laid.off && laid.pressed === 'true' && +laid.op < 0.6, 'a laid tile is drawn placed (faded, pressed) and stays live, got ' + J(laid));
    ok((await liveText(page)).includes(it.tiles[1]), 'the live region reads the sentence so far');
    await tile(page, s.right[1]);
    x = await st(page);
    s = await H.state(page);
    ok(x.slots.every((o) => o === -1) && s.board.unplaced === 1, 'a tap on a laid tile takes it back, its stone sinks, got ' + J({ slots: x.slots, board: s.board }));
    await lay(page, s.right.slice(0, 2));
    ok((await page.locator('button[data-k="go"]').first().textContent()).includes('2 of 4'), 'わたる counts the tiles laid');
    await shot(page, 'laid-two', 'rv: two laid');
    await lay(page, s.right.slice(2));
    await shot(page, 'laid-four', 'rv: four laid');
    await cross(page);
    s = await H.waitPhase(page, ['ask', 'result']);
    ok(s.clean === 1 && s.run === 1 && s.board.trail[0] === 'far', 'the right order: clean, Yaoki crossed to the far bank, got ' + J({ clean: s.clean, trail: s.board.trail }));
    // the next: the last two swapped
    const r = s.right;
    const second = s.src;
    await lay(page, [r[0], r[1], r[3], r[2]]);
    await cross(page);
    /* the slip's end: the two right stones up and Yaoki sunk at the third (read from the board, not after a fixed time) */
    await page.waitForFunction(() => { const b = window.ykGame && window.ykGame.state().board; return !!(b && b.stones && b.stones.join() === '1,1,0,0' && b.trail && b.trail[1] === 'sank3'); }, null, { timeout: 4000, polling: 20 }).catch(() => {});
    x = await st(page);
    s = await H.state(page);
    ok(s.phase === 'ask' && x.locked === 2 && x.slots[0] === r[0] && x.slots[1] === r[1] && x.slots[2] === -1 && x.slots[3] === -1, 'a first wrong crossing: the first two locked, tiles 3 and 4 back, got ' + J(x));
    const labels = await page.locator('[data-k="choice"]').evaluateAll((bs) => bs.map((b) => ({ off: b.disabled, pressed: b.getAttribute('aria-pressed'), aria: b.getAttribute('aria-label') })));
    ok(labels[r[0]].off && labels[r[0]].pressed === 'true' && labels[r[1]].off && !labels[r[2]].off && !labels[r[3]].off, 'the locked tiles are pressed and off, the others back: ' + J(labels));
    ok(J(s.board.stones) === J([1, 1, 0, 0]) && s.board.trail[1] === 'sank3', 'the board: the two right stones up, Yaoki sank at the third, got ' + J(s.board));
    ok(/The first two are right/.test(await liveText(page)), 'the feedback says the first two are right');
    ok(await page.evaluate(() => !!document.activeElement && document.activeElement.matches('[data-k="choice"]') && !document.activeElement.disabled), 'the focus goes from わたる (now off) to the first tile free again');
    await page.waitForTimeout(200);
    await shot(page, 'slip', 'rv: a slip');
    await lay(page, [r[2], r[3]]);
    await cross(page);
    s = await H.waitPhase(page, ['ask', 'result']);
    ok(s.clean === 1 && s.board.trail[2] === 'far', 'right after the slip: crossed, not clean, got ' + J({ clean: s.clean, trail: s.board.trail }));
    s = await playRight(page);
    const mark = (s.result.list.find((e) => e.src === second) || {}).mark;
    ok(s.result.clean === 2 && s.result.of === 3 && mark === 'ok', 'the result: 2 of 3 clean, the slipped one ok, got ' + J({ clean: s.result.clean, of: s.result.of, mark }));
    ok(s.board.at === 'far', 'at the end Yaoki is on the far bank');
    await page.waitForTimeout(900);
    await shot(page, 'result', 'rv: the result');
    await page.close();
    note('set rv: checked');
  }

  // ---------- 1b. real speed: the crossing plays at once after the last tile; the next within 0.85 s; in the water ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'ishi', mode: 'set', set: 'rv', len: 5, fast: 1 });
    watch(logs, 'real speed');
    let s = await H.waitPhase(page, 'ask', 8000);
    await page.waitForTimeout(300);
    await settled(page);
    const r = s.right;
    const i0 = s.i;
    /* the last tile and わたる in one go, while its stone is still rising: the crossing must still play */
    const mid = await page.evaluate(async (order) => {
      const bs = document.querySelectorAll('[data-k="choice"]');
      for (const k of order) { bs[k].click(); await new Promise((res) => setTimeout(res, 40)); }
      await new Promise((res) => requestAnimationFrame(() => res()));
      const t0 = performance.now();
      document.querySelector('button[data-k="go"]:not([data-yk-got])').click();
      await new Promise((res) => setTimeout(res, 300));
      const at300 = window.ykGame.state().board.at;
      let asked = -1;
      while (performance.now() - t0 < 3000) {
        await new Promise((res) => requestAnimationFrame(res));
        const g = window.ykGame.state();
        if (g.phase === 'ask' && g.i > 1) { asked = performance.now() - t0; break; }
      }
      return { at300, asked };
    }, r);
    ok(/^s[1-4]$/.test(mid.at300), 'at real speed, 300 ms after わたる Yaoki is still on the stones (the crossing was not cut short), got ' + mid.at300);
    ok(mid.asked > 300 && mid.asked < 850, 'the next sentence is up within 0.85 s of わたる, took ' + Math.round(mid.asked));
    s = await H.waitPhase(page, 'ask', 8000);
    ok(s.i === i0 + 1, 'on to the second sentence');
    await page.waitForTimeout(300);
    await settled(page);
    const r2 = s.right;
    await lay(page, [r2[1], r2[0], r2[2], r2[3]]);
    await page.waitForTimeout(300);
    await cross(page);
    await page.waitForTimeout(950);
    s = await H.state(page);
    ok(s.board.at === 'water', 'a wrong first stone: Yaoki in the water, got ' + s.board.at);
    await page.screenshot({ path: path.join(H.out, 'game-ishi-n1-in-water.png') });
    await page.waitForTimeout(1200);
    s = await H.state(page);
    ok(s.board.at === 'near' && s.board.drip, 'he climbs back onto the bank, dripping, got ' + J(s.board));
    await page.close();
    note('real speed: checked');
  }

  // ---------- 2. an N1 ★ sentence: the hint, the miss, the comeback, the notebook ----------
  {
    const plan = planU3();
    const app = { plan, mistakes: [], games: null };
    const dealt = W.ykGames.deal('ishi', { mode: 'set', set: 'u3', len: 8 }, app, TODAY);
    const star = dealt && dealt.items.map((e) => e.item).find((x) => /\.s$/.test(x.src));
    ok(!!star, 'set u3 deals a ★ sentence, got ' + J(dealt && dealt.items.map((e) => e.item.src)));
    const { page, logs } = await H.openRound(browser, { g: 'ishi', mode: 'set', set: 'u3', len: 8, plan, open: 21 });
    watch(logs, 'u3 round');
    let s = await H.waitPhase(page, 'ask');
    for (let n = 0; n < 6 && s.src !== star.src; n++) {
      await lay(page, s.right);
      await cross(page);
      s = await H.waitPhase(page, 'ask');
    }
    ok(s.src === star.src, 'the ★ sentence comes up: ' + star.src);
    const item = itemOf(star.src);
    const expectWrong = item.star <= 1 ? item.tiles[item.star === 0 ? 1 : 0] : '順番が違う';
    const wrongOrder = (rr) => [rr[1], rr[0], rr[2], rr[3]];
    await lay(page, wrongOrder(s.right));
    await cross(page);
    await page.waitForTimeout(200);
    ok((await liveText(page)).includes(item.hint), 'a first wrong crossing shows the bank\'s hint: ' + J(item.hint));
    await shot(page, 'slip-star', 'u3: the hint');
    await lay(page, wrongOrder(s.right));
    await cross(page);
    s = await H.waitPhase(page, 'fb');
    const fb = await liveText(page);
    ok(/ちがいます/.test(fb) && fb.includes(item.why.slice(0, 30)) && /It comes back after/.test(fb), 'a second wrong crossing: the order shown, its why, it comes back, got ' + J(fb.slice(0, 160)));
    const slots = await page.locator('[data-yk-slot]').allTextContents();
    ok(J(slots.map((t) => t.replace('★', '').trim())) === J(item.tiles), 'the slots show the right order, got ' + J(slots));
    await page.waitForTimeout(400);
    await shot(page, 'miss', 'u3: the miss');
    await H.gotIt(page);
    for (let n = 0; n < 6; n++) {
      s = await H.waitPhase(page, ['ask', 'result']);
      if (s.phase === 'result' || s.src === star.src) break;
      await lay(page, s.right);
      await cross(page);
    }
    ok(s.src === star.src && s.shows === 2, 'the ★ sentence comes back, got ' + J({ src: s.src, shows: s.shows }));
    await shot(page, 'comeback', 'u3: the comeback');
    await lay(page, wrongOrder(s.right));
    await cross(page);
    await page.waitForTimeout(150);
    await lay(page, wrongOrder(s.right));
    await cross(page);
    await H.waitPhase(page, 'fb');
    await H.gotIt(page);
    s = await playRight(page);
    const shell = await H.shell(page);
    const entry = (shell.mistakes || []).find((m) => m.src === star.src);
    ok(entry && entry.wrong === expectWrong, 'missed twice on both showings: the notebook gains ' + star.src + ' with ' + J(expectWrong) + ', got ' + J(shell.mistakes));
    ok(s.result.notebook.length === 1 && s.falls === 2, 'the result names it for the notebook; two misses, got ' + J({ nb: s.result.notebook, falls: s.falls }));
    const q = N.item(star.src);
    ok(q && q.order && J(q.tiles) === J(item.tiles), 'the notebook asks the same question (N.item)');
    await page.close();
    note('an N1 ★ sentence: checked');
  }

  // ---------- 3. ヒント: after 10 s with no tap, not while the learner taps ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'ishi', mode: 'set', set: 'rv', len: 5 });
    watch(logs, 'hint');
    const s = await H.waitPhase(page, 'ask');
    const hintBtn = page.locator('button:has-text("ヒント")');
    await hintBtn.waitFor({ timeout: 4000 });
    await tile(page, s.right[2]);
    ok(await hintBtn.count() === 0, 'a tap puts ヒント away');
    await hintBtn.waitFor({ timeout: 4000 });
    ok(true, 'ヒント comes back after a while with no tap');
    await hintBtn.click();
    await page.waitForTimeout(150);
    const x = await st(page);
    const g = await H.state(page);
    ok(x.locked === 1 && x.slots[0] === s.right[0] && x.hinted && x.slots.indexOf(s.right[2]) === -1, 'ヒント lays the first tile in the first gap and locks it (the tile there goes back), got ' + J(x));
    ok(await page.locator('[data-k="choice"]').nth(s.right[0]).isDisabled() && g.board.stones[0] === 1 && g.board.hints === 1, 'the hinted tile is locked, its stone up');
    ok(/The first tile is placed for you/.test(await liveText(page)), 'the feedback says so');
    await shot(page, 'hint', 'the hint');
    await lay(page, s.right.slice(1));
    await cross(page);
    const after = await H.waitPhase(page, ['ask', 'fb', 'result']);
    ok(after.clean === 0, 'a hinted sentence is not clean, got clean ' + after.clean);
    // Quit
    await page.locator('button[aria-label="Quit the round"]').click();
    await page.waitForTimeout(300);
    await shot(page, 'quit', 'the quit sheet');
    await page.locator('[role="dialog"] a:has-text("Quit")').click();
    await page.waitForTimeout(400);
    ok(!(await page.evaluate(() => !!window.ykGame)), 'Quit leaves the round');
    await page.close();
    note('the hint and quit: checked');
  }

  // ---------- 4. the longest review sentences, reduced motion ----------
  {
    const rv = ITEMS.filter((x) => x.review);
    const longTile = rv.slice().sort((a, b) => Math.max(...b.tiles.map((t) => [...t].length)) - Math.max(...a.tiles.map((t) => [...t].length)))[0];
    const longest = rv.slice().sort((a, b) => [...(b.pre + b.tiles.join('') + b.post)].length - [...(a.pre + a.tiles.join('') + a.post)].length)[0];
    const third = rv.find((x) => x.src !== longTile.src && x.src !== longest.src);
    note('the longest tile: ' + longTile.src + ' ' + J(longTile.tiles) + '; the longest sentence: ' + longest.src + ' (' + [...(longest.pre + longest.tiles.join('') + longest.post)].length + ' characters)');
    const weak = { [longTile.src]: [1, 0, '2026-11-10'], [longest.src]: [1, 0, '2026-11-11'], [third.src]: [1, 0, '2026-11-12'] };
    const { page, logs } = await H.openRound(browser, { g: 'ishi', mode: 'weak', games: { weak: { ishi: weak } } });
    watch(logs, 'longest');
    const seen = [];
    for (let n = 0; n < 8; n++) {
      const s = await H.waitPhase(page, ['ask', 'result']);
      if (s.phase === 'result') break;
      if (seen.indexOf(s.src) >= 0) { await lay(page, s.right); await cross(page); await H.waitPhase(page, ['ask', 'end', 'result']); continue; }
      seen.push(s.src);
      const tag = s.src === longTile.src ? 'long-tile' : s.src === longest.src ? 'long-sentence' : 'third';
      await shot(page, tag + '-ask', tag + ': asked');
      await lay(page, [s.right[1], s.right[0], s.right[2], s.right[3]]);
      await shot(page, tag + '-laid', tag + ': four laid');
      await cross(page);
      await page.waitForTimeout(150);
      await shot(page, tag + '-slip', tag + ': a slip');
      await lay(page, [s.right[1], s.right[0], s.right[2], s.right[3]]);
      await cross(page);
      await H.waitPhase(page, 'fb');
      await page.waitForTimeout(300);
      await shot(page, tag + '-miss', tag + ': a miss');
      await H.gotIt(page);
    }
    ok(seen.indexOf(longTile.src) >= 0 && seen.indexOf(longest.src) >= 0, 'both long sentences were shown, got ' + J(seen));
    await page.close();
  }
  {
    const { page, logs } = await H.openRound(browser, { g: 'ishi', mode: 'set', set: 'rv', len: 5, reduced: true });
    watch(logs, 'reduced');
    let s = await H.waitPhase(page, 'ask');
    await lay(page, s.right);
    await cross(page);
    s = await H.waitPhase(page, 'ask');
    ok(await H.noLongAnimations(page), 'reduced motion: nothing moves after a right crossing, got ' + J(await H.longAnimations(page)));
    const r = s.right;
    await lay(page, [r[0], r[2], r[1], r[3]]);
    await cross(page);
    await page.waitForTimeout(80);
    s = await H.state(page);
    ok(s.board.at === 'water' && J(s.board.stones) === J([1, 0, 0, 0]) && await H.noLongAnimations(page), 'reduced motion, a slip: Yaoki in the water (his face only), the first stone up, nothing moving, got ' + J(s.board));
    await shot(page, 'reduced-slip', 'reduced: a slip');
    await lay(page, [r[2], r[1], r[3]]);
    await cross(page);
    s = await H.waitPhase(page, 'fb');
    ok(s.board.at === 'far' && J(s.board.stones) === J([1, 1, 1, 1]) && await H.noLongAnimations(page), 'reduced motion, a miss: the stones up, Yaoki on the far bank at once, got ' + J(s.board));
    await shot(page, 'reduced-miss', 'reduced: a miss');
    await page.close();
    note('the longest sentences and reduced motion: checked');
  }

  // ---------- the console, throughout ----------
  for (const [where, logs] of allLogs) ok(!logs.length, 'console problems (' + where + '): ' + J(logs.slice(0, 4)));
  await browser.close();
  console.log(fails ? 'GAME ISHI: ' + fails + ' problem(s)' : 'GAME ISHI PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
