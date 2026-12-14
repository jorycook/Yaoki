// The games' round screen (Round.dc.html) with the probe, a hidden test game, in the N1 app build (SPEC 2.10):
//   1. a round of the probe through every state: the intro, a right answer, a miss and わかった, the comeback 4th from it
//      and 起, an item missed twice (to the notebook), the result, the records written; もう一度 with the missed item gold
//      and a ring for a clean set round; the inspector clean in ask, fb and result;
//   2. Quit mid-round: the sheet, back to the hub, plays unchanged, the weak list kept;
//   3. reduced motion: a whole round with nothing moving longer than 1 ms after any tap, Yaoki's face changing on a miss;
//   4. html.yk-still in test mode (no idle loop), &motion=1 drops it (Yaoki breathes), nothing left running after Round;
//   5. the empty state (a weak round with no weak spots); 6. a game not built yet says 準備中; 6b. the ヒント button
//      (after the item has been up a while, unless the hints setting is never): its line, and the answer not clean;
//   7. saved progress keeps app.games (a reload, a screen change), and a save without games loads with games null;
//   8. the tab bar: five tabs on Main, Mock, Notebook and Readiness, Games opening the hub, and the Notebook tab's count
//      of mistakes due today (finding journey-4), in its name and on its icon, nothing when none are due.
// The console stays clean throughout. Prints ROUND PASS.
// usage: YK_LEVEL=N1 bash run-app.sh round-n1.js
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { chromium } = require('playwright');
const { openBoard, inspect, BASE } = require('./rt-check.js');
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

/* the bank and the sample plan, in Node, for the saved-progress check */
function bank() {
  const window = { __ykToday: TODAY };
  const box = { window, location: { search: '', hostname: 'example' }, URLSearchParams, console };
  vm.createContext(box);
  const P = path.join(__dirname, '..', 'yaoki-n1', 'project');
  for (const f of ['n1-content.js', 'n1.js', 'yk-games.js']) vm.runInContext(fs.readFileSync(path.join(P, f), 'utf8'), box, { filename: f });
  return window;
}

/* timings on a machine shared with other test runs: a measure over its limit is taken again, at most twice, in a
   fresh round, and the best counts (each try is printed) */
async function best(what, limit, first, again) {
  const tries = [first];
  while (tries[tries.length - 1] > limit && tries.length < 3) tries.push(await again());
  if (tries.length > 1) note('  ' + what + ': measured ' + tries.map((t) => Math.round(t) + ' ms').join(', then '));
  return Math.min(...tries.filter((t) => t >= 0));
}
/* a fresh round of the probe: ms from its first appearance to its first options live, and from a right answer to the
   next showing asked */
async function measure(browser) {
  const { page } = await H.openRound(browser, {
    g: 'probe', mode: 'set', set: 'p1', len: 5,
    prep: (p) => p.addInitScript(() => {
      const tick = () => {
        const g = window.ykGame;
        if (g) {
          if (!window.__roundAt) window.__roundAt = performance.now();
          if (g.state().phase === 'ask' && document.querySelector('[data-k="choice"]:not([disabled])')) { window.__askAt = performance.now(); return; }
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }),
  });
  const s = await H.waitPhase(page, 'ask');
  const intro = await page.evaluate(() => window.__askAt - window.__roundAt);
  await page.evaluate(() => window.ykGames.sound.wake(window.ykGame.owner.app()));
  const next = await nextTook(page, s.right[0]);
  await page.close();
  return { intro, next };
}
/* tap option idx and wait for the next showing to be asked: the ms it took, or -1 */
function nextTook(page, idx) {
  return page.evaluate(async (k) => {
    /* an answer counts once the item has settled (Round's guard against a second press, C3 K4): wait for it first */
    for (let n = 0; n < 200 && !window.ykGame.state().ready; n++) await new Promise((r) => setTimeout(r, 5));
    const s0 = window.ykGame.state().i;
    const t0 = performance.now();
    document.querySelectorAll('[data-k="choice"]')[k].click();
    while (performance.now() - t0 < 3000) {
      await new Promise((r) => requestAnimationFrame(r));
      const st = window.ykGame.state();
      if (st.i > s0 && st.phase === 'ask') return performance.now() - t0;
    }
    return -1;
  }, idx);
}

(async () => {
  const browser = await chromium.launch();
  const W = bank();

  // ---------- 1. a round of the probe through every state ----------
  {
    const { page, logs } = await H.openRound(browser, {
      g: 'probe', mode: 'set', set: 'p1', len: 5,
      /* when the round appears, and when its first options can be tapped */
      prep: (p) => p.addInitScript(() => {
        const tick = () => {
          const g = window.ykGame;
          if (g) {
            if (!window.__roundAt) window.__roundAt = performance.now();
            if (g.state().phase === 'ask' && document.querySelector('[data-k="choice"]:not([disabled])')) { window.__askAt = performance.now(); return; }
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    });
    watch(logs, 'round');
    let s = await H.waitPhase(page, 'ask');
    const intro = await best('the intro', 299, await page.evaluate(() => window.__askAt - window.__roundAt), async () => (await measure(browser)).intro);
    ok(intro >= 0 && intro < 300, 'the intro ends and the first options enable within 300 ms (fast), took ' + Math.round(intro));
    ok(s.id === 'probe' && s.mode === 'set' && s.set === 'p1' && s.of === 5 && s.i === 1 && s.options.length === 4 && s.right.length === 1, 'a round of five, the first showing up, got ' + J({ of: s.of, i: s.i, options: s.options }));
    let info = await H.snap(page, 'round-n1-ask');
    ok(H.clean(info), 'the round in ask: ' + J(info.issues.concat(info.errors)));
    if (info.pad.length) note('PAD WARNING ' + J(info.pad));
    ok(await page.locator('[data-yk-game="probe"]').count() === 1 && await page.locator('[data-d="bar"] button[aria-label="Quit the round"]').count() === 1, 'the root carries data-yk-game; the HUD has its quit button');
    ok(await page.evaluate(() => document.activeElement && document.activeElement.matches('[data-d="head"]')), 'focus is on the question card, which says the item (a second press of the key that answered lands there, not on an answer: C3 K4)');
    // a right answer: clean 1, the next item within 100 ms. In the app the round opens from a tap (the hub's はじめる),
    // which wakes both sound outputs (ykGames.play); opened by its address it has not had one, so it is done here first
    await page.evaluate(() => window.ykGames.sound.wake(window.ykGame.owner.app()));
    const right0 = s.right[0];
    const took0 = await nextTook(page, right0);
    s = await H.state(page);
    const took = await best('the next item', 99, took0 < 0 ? 9999 : took0, async () => (await measure(browser)).next);
    ok(s.clean === 1 && s.run === 1, 'a right answer: clean 1, got ' + J({ clean: s.clean, run: s.run }));
    ok(took >= 0 && took < 100, 'the next item within 100 ms (fast), took ' + Math.round(took));
    // what the game and its board were given: onShow once per showing asked (ctx.R in it), the option tapped, a flight
    ok(s.board && s.board.asked === s.i && s.board.at === s.i - 1 && s.board.begun === s.i, 'onShow once per showing asked, with ctx.R; ctx.keep across the round, got ' + J(s.board));
    ok(s.board && s.board.pick === right0 && s.board.flew === 1, 'the board was told the option tapped, and flew its reading to the pile, got ' + J(s.board));
    // a wrong one: fb, わかった focused, "Not this one" in the live region
    const missed = s.src;
    const i0 = s.i;
    await H.answer(page, false);
    s = await H.waitPhase(page, 'fb');
    await page.waitForFunction(() => document.activeElement && document.activeElement.matches('[data-yk-got]'), null, { timeout: 2000 }).catch(() => {});
    ok(await page.evaluate(() => document.activeElement && document.activeElement.matches('[data-yk-got]')), 'after a miss the focus moves to わかった');
    const live = (await page.locator('[aria-live]').allTextContents()).join(' ');
    ok(/Not this one/.test(live) && /It comes back after two more\./.test(live), 'the live region says Not this one and when it comes back, got ' + J(live));
    ok(s.falls === 1 && s.options.length === 4, 'a miss counts a fall');
    const marks = await page.evaluate(() => [...document.querySelectorAll('[data-k="choice"]')].map((b) => (b.hasAttribute('aria-label') ? '(aria-label) ' : '') + b.textContent));
    ok(marks.some((m) => /, the right reading$/.test(m)) && marks.some((m) => /, not this one$/.test(m)), 'the right reading glows and the wrong one is marked, in words too: ' + J(marks));
    info = await H.snap(page, 'round-n1-fb');
    ok(H.clean(info), 'the round in fb: ' + J(info.issues.concat(info.errors)));
    await H.gotIt(page);
    await H.playOut(page, 'rr');
    s = await H.waitPhase(page, 'ask');
    ok(s.i === i0 + 3 && s.src === missed && s.shows === 2, 'after わかった the missed item comes back as the 4th showing from it, got ' + J({ i: s.i, src: s.src, shows: s.shows, missed }));
    await H.answer(page, true);
    s = await H.waitPhase(page, ['ask', 'end', 'result']);
    ok(s.kiai === 1, 'right on the comeback: 起 (kiai 1), got ' + s.kiai);
    // another item missed twice: it leaves the round, and goes to the notebook
    let twice = null;
    for (let n = 0; n < 12; n++) {
      s = await H.waitPhase(page, ['ask', 'result']);
      if (s.phase === 'result') break;
      if (!twice) twice = s.src;
      if (s.src === twice) { await H.answer(page, false); await H.waitPhase(page, 'fb'); await H.gotIt(page); } else { await H.answer(page, true); await H.waitPhase(page, ['ask', 'end', 'result']); }
    }
    s = await H.waitPhase(page, 'result');
    ok(await page.locator('[role="dialog"][aria-label^="Result"]').count() === 1, 'the result sheet shows');
    ok(s.mistakes.length === 1 && s.mistakes[0] === twice, 'the item missed twice went to the notebook (props.miss once), got ' + J(s.mistakes) + ' for ' + twice);
    const g1 = s.games || {};
    ok(g1.plays === 1, 'games.plays is 1, got ' + g1.plays);
    ok(g1.weak && g1.weak.probe && g1.weak.probe[missed] && g1.weak.probe[twice] && g1.weak.probe[twice][0] === 2, 'the weak list holds both missed items, got ' + J(g1.weak));
    ok(s.result && s.result.tier === 1 && s.result.clean === 3 && !(g1.rings || {})['probe.p1'], '3 of 5 clean: よくできました and no ring, got ' + J(s.result && { tier: s.result.tier, clean: s.result.clean }));
    const sheet = (await page.locator('[role="dialog"]').textContent()).replace(/\s+/g, ' ');
    ok(/3 \/ 5/.test(sheet) && /ノートへ/.test(sheet) && /よく/.test(sheet), 'the sheet: the score, the notebook line, the hanko: ' + sheet.slice(0, 200));
    await page.waitForTimeout(900);
    info = await H.snap(page, 'round-n1-result');
    ok(H.clean(info), 'the round in result: ' + J(info.issues.concat(info.errors)));
    // the round's list opens
    await page.locator('[role="dialog"] button[aria-expanded]').click();
    await page.waitForTimeout(150);
    ok(await page.locator('[role="dialog"] button[aria-expanded="true"]').count() === 1 && (await page.locator('[role="dialog"]').textContent()).includes(s.result.list[0].ja), 'このラウンド opens the list, misses first');
    // もう一度: the missed item comes back gold, the one in the notebook does not; all right: the top tier and a ring
    await page.locator('[role="dialog"] button:has-text("Again")').click();
    const seen = [];
    for (let n = 0; n < 12; n++) {
      s = await H.waitPhase(page, ['ask', 'result']);
      if (s.phase === 'result') break;
      seen.push({ src: s.src, gold: s.gold });
      await H.answer(page, true);
      await H.waitPhase(page, ['ask', 'end', 'result']);
    }
    s = await H.waitPhase(page, 'result');
    ok(seen.some((x) => x.src === missed && x.gold) && !seen.some((x) => x.src === twice), 'もう一度 deals the missed item gold, and not the one in the notebook, got ' + J(seen));
    const g2 = s.games || {};
    ok(s.result.tier === 0 && J((g2.rings || {})['probe.p1']) === J([TODAY]) && g2.plays === 2, 'a clean 5-item set round: たいへんよくできました and a ring, got ' + J({ tier: s.result.tier, rings: g2.rings, plays: g2.plays }));
    ok(s.result.stars === 1 && s.result.best && s.result.best.isNew, 'the gold item right: a star; a new best');
    await page.waitForTimeout(1600);
    info = await H.snap(page, 'round-n1-result-top');
    ok(H.clean(info), 'the top tier result: ' + J(info.issues.concat(info.errors)));
    // もどる: back where the round came from
    await page.locator('[role="dialog"] ~ a:has-text("Back"), [role="dialog"] a:has-text("Back")').first().click();
    await page.waitForTimeout(400);
    ok(await page.locator('[data-yk-hub]').count() === 1 && !(await page.evaluate(() => !!window.ykGame)), 'もどる returns to the hub, and the test hook goes with the round');
    await page.close();
    note('a round of the probe: checked');
  }

  // ---------- 2. Quit mid-round ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'probe', mode: 'set', set: 'p2', len: 5 });
    watch(logs, 'quit');
    let s = await H.waitPhase(page, 'ask');
    const missed = s.src;
    await H.answer(page, false);
    await H.waitPhase(page, 'fb');
    await H.gotIt(page);
    await page.locator('button[aria-label="Quit the round"]').click();
    await page.waitForTimeout(250);
    ok(await page.locator('[role="dialog"][aria-label="Quit the round?"]').count() === 1, 'the quit sheet opens');
    let info = await H.snap(page, 'round-n1-quit');
    ok(H.clean(info), 'the quit sheet: ' + J(info.issues.concat(info.errors)));
    await page.locator('[role="dialog"] button:has-text("Continue")').click();
    await page.waitForTimeout(150);
    ok(await page.locator('[role="dialog"]').count() === 0 && (await H.state(page)).phase === 'ask', 'つづける goes back to the round');
    await page.locator('button[aria-label="Quit the round"]').click();
    await page.waitForTimeout(200);
    await page.locator('[role="dialog"] a:has-text("Quit")').click();
    await page.waitForTimeout(400);
    ok(await page.locator('[data-yk-hub]').count() === 1, 'やめる returns to the hub');
    const sh = await H.shell(page);
    const g = (sh && sh.games) || {};
    ok(g.plays === 0 && g.weak && g.weak.probe && g.weak.probe[missed], 'Quit: plays unchanged, the weak list kept, got ' + J({ plays: g.plays, weak: g.weak }));
    info = await H.snap(page, 'round-n1-hub-stub');
    ok(H.clean(info), 'the hub (stub): ' + J(info.issues.concat(info.errors)));
    await page.close();
    note('quit: checked');
  }

  // ---------- 3. reduced motion: nothing moves for longer than 1 ms ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'probe', mode: 'set', set: 'p3', len: 5, reduced: true, fast: 0 });
    watch(logs, 'reduced');
    await H.waitPhase(page, 'ask');
    ok(await page.evaluate(() => !window.ykGame.owner.motion.busy()), 'reduced motion: once the first item is asked nothing counts as moving (the intro\'s bound is a timer, cleared), so a quick answer is not snapped');
    let faces = [];
    let n = 0;
    for (let k = 0; k < 14; k++) {
      const s = await H.waitPhase(page, ['ask', 'fb', 'result']);
      if (s.phase === 'result') break;
      if (s.phase === 'fb') { await H.gotIt(page); await page.waitForTimeout(60); ok(await H.noLongAnimations(page), 'reduced motion: after わかった nothing moves, got ' + J(await H.longAnimations(page))); continue; }
      const right = n++ !== 1;
      await H.answer(page, right);
      await page.waitForTimeout(60);
      ok(await H.noLongAnimations(page), 'reduced motion: after a tap nothing moves for longer than 1 ms, got ' + J(await H.longAnimations(page)));
      if (!right) {
        faces.push((await H.state(page)).yaoki);
        await page.waitForTimeout(700);
        faces.push((await H.state(page)).yaoki);
      }
    }
    const s = await H.waitPhase(page, 'result');
    ok(s.phase === 'result', 'reduced motion: the round plays to its result');
    ok(faces.length === 2 && faces.every((f) => f === 'dizzy' || f === 'firm'), 'reduced motion: Yaoki\'s face changes on a miss (dizzy, then firm), got ' + J(faces));
    await page.waitForTimeout(60);
    ok(await H.noLongAnimations(page), 'reduced motion: the result arrives at rest, got ' + J(await H.longAnimations(page)));
    const info = await H.snap(page, 'round-n1-reduced-result');
    ok(H.clean(info), 'reduced motion, the result: ' + J(info.issues.concat(info.errors)));
    await page.close();
    note('reduced motion: checked');
  }

  // ---------- 4. html.yk-still, and &motion=1 ----------
  {
    const endless = (page) => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.getComputedTiming().iterations === Infinity).length);
    const a = await H.openRound(browser, { g: 'probe', mode: 'mix' });
    watch(a.logs, 'still');
    await H.waitPhase(a.page, 'ask');
    ok(await a.page.evaluate(() => document.documentElement.classList.contains('yk-still') && document.documentElement.classList.contains('yk-test')), 'test mode sets html.yk-test and html.yk-still');
    ok(await endless(a.page) === 0, 'under yk-still no idle loop runs');
    await a.page.close();
    const b = await H.openRound(browser, { g: 'probe', mode: 'mix', motion: true });
    watch(b.logs, 'motion');
    await H.waitPhase(b.page, 'ask');
    ok(await b.page.evaluate(() => !document.documentElement.classList.contains('yk-still')), '&motion=1 drops yk-still');
    ok(await endless(b.page) >= 2, 'with motion on, the probe\'s Yaoki breathes and blinks (endless animations), got ' + await endless(b.page));
    await b.page.locator('button[aria-label="Quit the round"]').click();
    await b.page.waitForTimeout(200);
    await b.page.locator('[role="dialog"] a:has-text("Quit")').click();
    await b.page.waitForTimeout(300);
    const left = await b.page.evaluate(() => (window.__ykAnims || []).filter((an) => an.playState === 'running' && !(an.effect && an.effect.target && an.effect.target.isConnected && an.effect.target.closest('[data-yk-hub]'))).map((an) => (an.effect && an.effect.target ? an.effect.target.getAttribute('class') || an.effect.target.tagName : '?')));
    ok(await b.page.locator('[data-yk-hub]').count() === 1 && left.length === 0, 'none of the round\'s animations is left running 300 ms after it, got ' + J(left));
    await b.page.close();
    note('still and motion: checked');
  }

  // ---------- 5. the empty state; 6. a game not built yet ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'probe', mode: 'weak' });
    watch(logs, 'empty');
    const s = await H.waitPhase(page, 'empty');
    const text = (await page.locator('#yk-stage').textContent()).replace(/\s+/g, ' ');
    ok(s.phase === 'empty' && /まだ遊べません/.test(text) && /Not enough met yet/.test(text) && await page.locator('a:has-text("Back")').count() === 1, 'a weak round with no weak spots: まだ遊べません and Back');
    const info = await H.snap(page, 'round-n1-empty');
    ok(H.clean(info), 'the empty state: ' + J(info.issues.concat(info.errors)));
    await page.locator('a:has-text("Back")').click();
    await page.waitForTimeout(300);
    ok(await page.locator('[data-yk-hub]').count() === 1, 'Back from the empty state opens the hub');
    await page.close();
    const stubs = [];
    for (const id of ['daruma', 'hanko', 'ishi', 'karuta', 'kai']) {
      const r = await H.openRound(browser, { g: id, mode: 'mix' });
      watch(r.logs, 'soon ' + id);
      const ready = await r.page.evaluate((g) => window.ykGames.def(g).ready, id);
      if (!ready) {
        stubs.push(id);
        const st = await H.waitPhase(r.page, 'soon');
        const t = (await r.page.locator('#yk-stage').textContent()).replace(/\s+/g, ' ');
        ok(st.phase === 'soon' && /準備中/.test(t) && /Coming soon/.test(t), id + ' (not built yet) says 準備中 · Coming soon');
        if (stubs.length === 1) { const info2 = await H.snap(r.page, 'round-n1-soon'); ok(H.clean(info2), 'the soon state: ' + J(info2.issues.concat(info2.errors))); }
      }
      await r.page.close();
    }
    note('empty and soon: checked' + (stubs.length ? ' (not built yet: ' + stubs.join(', ') + ')' : ' (every game is built: the soon step is skipped)'));
  }

  // ---------- 6b. the hint: offered once the item has been up a while (8 s, a twentieth of it here), never when off ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'probe', mode: 'set', set: 'p5', len: 5 });
    watch(logs, 'hint');
    await H.waitPhase(page, 'ask');
    const hintBtn = page.locator('[data-d="side"] button:has-text("Hint")');
    await hintBtn.waitFor({ timeout: 3000 }).catch(() => {});
    ok(await hintBtn.count() === 1, 'the ヒント button shows once the item has been up a while');
    await hintBtn.click();
    await page.waitForTimeout(100);
    const live = (await page.locator('[aria-live]').allTextContents()).join(' ');
    ok(/ヒント/.test(live) && /Its meaning/.test(live) && await hintBtn.count() === 0, 'ヒント: its line in the live region, the button gone, got ' + J(live));
    const info = await H.snap(page, 'round-n1-hint');
    ok(H.clean(info), 'the hint: ' + J(info.issues.concat(info.errors)));
    await H.answer(page, true);
    const s = await H.waitPhase(page, ['ask', 'end', 'result']);
    ok(s.clean === 0 && s.run === 0, 'right after a hint: not clean, the run starts again, got ' + J({ clean: s.clean, run: s.run }));
    await page.close();
    const off = await H.openRound(browser, { g: 'probe', mode: 'set', set: 'p5', len: 5, games: { settings: { sfx: 'quiet', len: 8, hints: 'never', wait: false } } });
    watch(off.logs, 'hint never');
    await H.waitPhase(off.page, 'ask');
    await off.page.waitForTimeout(900);
    ok(await off.page.locator('[data-d="side"] button:has-text("Hint")').count() === 0, 'hints set to never: no ヒント button');
    await off.page.close();
    note('the hint: checked');
  }

  // ---------- 7. saved progress keeps app.games ----------
  {
    const plan = W.ykN1.demo();
    const games = W.ykGames.sanitize({ settings: { sfx: 'all', len: 12, hints: 'never', wait: true }, plays: 7, last: '2026-11-16', cur: { 'probe.p1': 12 }, rings: { 'probe.p1': ['2026-11-15'] }, bests: { 'probe.p1': [4, 5, '2026-11-15'] }, runs: { probe: 4 }, weak: { probe: { 'x.k.0.0': [1, 0, '2026-11-15'] } }, stamped: { '2026-10-10': '2026-10-11' }, hana: { '2026-10-09': 1 } });
    const saveWith = { started: true, g: 0, k: 0, r: 0, mistakes: [], rev: null, mock: null, wrote: '', wroteWords: [], games, plan };
    const saveOld = { started: true, g: 0, k: 0, r: 0, mistakes: [], rev: null, mock: null, wrote: '', wroteWords: [], plan };
    for (const [label, seed] of [['with games', saveWith], ['from before the games', saveOld]]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const logs = [];
      page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 200)); });
      page.on('pageerror', (e) => logs.push('pageerror: ' + String(e).slice(0, 200)));
      watch(logs, 'saved ' + label);
      await page.addInitScript((s) => { if (!sessionStorage.getItem('yk-seeded')) { localStorage.setItem('yaoki.v1:/', s); sessionStorage.setItem('yk-seeded', '1'); } }, J(seed));
      const saved = async () => JSON.parse((await page.evaluate(() => localStorage.getItem('yaoki.v1:/'))) || 'null');
      const ready = async () => { await page.waitForSelector('#yk-stage > .sc-host', { timeout: 10000 }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400); };
      await page.goto(BASE + '?ykdate=' + TODAY);
      await ready();
      await page.locator('nav a:has-text("Notebook")').first().click();
      await page.waitForTimeout(500);
      let s1 = await saved();
      if (seed.games) ok(s1 && J(s1.games) === J(games), label + ': after a screen change the stored games are the same, got ' + J(s1 && s1.games).slice(0, 160));
      else ok(s1 && 'games' in s1 && s1.games === null, label + ': a save without games loads with games null, got ' + J(s1 && s1.games));
      await page.reload();
      await ready();
      await page.locator('nav a:has-text("Readiness")').first().click();
      await page.waitForTimeout(500);
      s1 = await saved();
      if (seed.games) ok(s1 && J(s1.games) === J(games), label + ': after a reload and a screen change the stored games are the same');
      else ok(s1 && s1.games === null, label + ': still null after a reload');
      await ctx.close();
    }
    note('saved progress: checked');
  }

  // ---------- 8. the tab bar: five tabs, Games, and the Notebook tab's count of what is due ----------
  {
    const at = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), 12);
    const due = [
      { src: 'k.0.0', wrong: 'しめ', at: at('2026-11-16') },
      { src: 'w.u1l1.0', wrong: 'x', at: at('2026-11-10'), step: 1, last: '2026-11-15', next: '2026-11-18' },
      { src: 'x.n2.0', wrong: 'x', at: at('2026-11-12') },
      { src: 'g.u1l1.d0', wrong: 'x', at: at('2026-11-10'), step: 1, last: '2026-11-17', next: '2026-11-20' },
      { src: 'g.u1l1.d1', wrong: 'x', at: at('2026-11-01'), step: 3, cleared: '2026-11-15' },
      { src: 'zz.nothing', wrong: 'x', at: at('2026-11-01') },
    ];
    for (const screen of ['Main', 'Mock', 'Notebook', 'Readiness']) {
      for (const [label, m] of [['3 due', due], ['none due', due.slice(3)]]) {
        const { page, logs } = await openBoard(browser, 'TShell.dc.html?screen=' + screen + '&plan=demo&day=17&ykdate=' + TODAY + '&m=' + H.enc(m), '');
        watch(logs, screen + ' ' + label);
        const tabs = await page.locator('nav[aria-label="Main"] a').evaluateAll((as) => as.map((a) => ({ href: a.getAttribute('href'), name: a.getAttribute('aria-label') || a.textContent.trim(), current: a.getAttribute('aria-current'), w: Math.round(a.getBoundingClientRect().width), badge: (a.querySelector('span[aria-hidden="true"]') || {}).textContent || '' })));
        ok(tabs.length === 5 && tabs[4].href === 'Games.dc.html' && tabs[4].name === 'Games', screen + ': five tabs, the last Games, got ' + J(tabs.map((t) => t.href)));
        ok(tabs.every((t) => t.w >= 74 && t.w <= 76), screen + ': tabs 74.8 px wide, got ' + J(tabs.map((t) => t.w)));
        const nb = tabs[1];
        if (label === '3 due') ok(nb.name === 'Notebook, 3 due' && nb.badge === '3', screen + ': the Notebook tab says 3 due, in its name and on its icon, got ' + J(nb));
        else ok(nb.name === 'Notebook' && nb.badge === '', screen + ': with nothing due the Notebook tab has no count, got ' + J(nb));
        if (screen === 'Notebook' && label === '3 due') {
          const big = (await page.locator('#yk-stage').textContent()).replace(/\s+/g, ' ');
          ok(/今日の復習 ?Due today ?3(?!\d)/.test(big), 'Notebook: the tab\'s count is the screen\'s own due count, got ' + big.slice(0, 80));
        }
        const info = await inspect(page);
        ok(!info.errors.length && !info.issues.length, screen + ' ' + label + ': the inspector: ' + J(info.issues.concat(info.errors)));
        if (label === '3 due') await page.screenshot({ path: path.join(H.out, 'round-n1-tabs-' + screen + '.png') });
        if (screen === 'Main' && label === '3 due') {
          await page.locator('nav[aria-label="Main"] a[href="Games.dc.html"]').click();
          await page.waitForTimeout(400);
          ok(await page.locator('[data-yk-hub]').count() === 1 && await page.locator('[data-yk-hub] nav a[aria-current="page"][href="Games.dc.html"]').count() === 1, 'the Games tab opens the hub, with Games the current tab');
          const hubNb = await page.locator('[data-yk-hub] nav a[href="Notebook.dc.html"]').getAttribute('aria-label');
          ok(hubNb === 'Notebook, 3 due', 'the hub\'s tab bar counts what is due too, got ' + hubNb);
        }
        await page.close();
      }
    }
    note('tab bars: checked');
  }

  // ---------- 9. every prompt kind and layout a game can ask for, opened from the hub, with a game's own skin ----------
  // A test game is registered in the page under kai's id (over the real game) and opened the way a learner opens a
  // game: its tile on the hub, the start sheet's はじめる (ykGames.play), into Round. (Not the top card: with the real
  // games ready it picks one of them, the warm-up, weak spots or the open games in turn.) It shows one showing of each
  // kind in turn, by its place in the round (ctx.R.pos): a word (grid2), a sentence with an underline and a gap (grid2,
  // three options), a sentence with slots and the ★ (tiles, わたる), a doc (list), a read (rows3, きく; its read starts
  // in onShow through ctx.sh), six options (grid6). Each is checked by the inspector and photographed.
  {
    const { page, logs } = await openBoard(browser, 'TShell.dc.html?screen=Main&plan=demo&day=17&ykdate=' + TODAY, '', (p) => p.addInitScript(() => { window.__ykGamesFast = 20; }));
    watch(logs, 'views');
    await page.evaluate(() => {
      const G = window.ykGames;
      const probe = G.def('probe');
      const KINDS = ['word', 'gap', 'tiles', 'doc', 'read', 'grid6'];
      const pickOf = (st, k) => st.order.indexOf(k);
      G.register({
        id: 'kai', ja: '見本', en: 'Every view', skill: { ja: 'テスト', en: 'a test' }, ready: true, boardH: 120,
        skin: { option: { bg: '#FFF8EC', border: '2px solid #C7361E', ring: 'inset 0 0 0 3px #FFF8EC, inset 0 0 0 4px #C7361E', ink: '#C7361E', weight: 800 }, card: { bg: '#FFFDF6', radius: '6px' } },
        sets: (c) => probe.sets(c),
        items: (c) => probe.items(c),
        clash: (x, chosen) => chosen.some((y) => y.group === x.group),
        begin: (item, ctx) => {
          const kind = KINDS[Math.max(0, ctx.R.pos) % 6];
          const n = kind === 'gap' || kind === 'read' ? 3 : 4;
          return { kind, outcome: '', picked: -1, placed: [], tries: 0, read: kind === 'read' ? 'wait' : '', order: ctx.N.order(n, item.src + ':' + kind) };
        },
        onShow: (item, st, ctx) => {
          if (st.kind !== 'read') return null;
          ctx.sh.later(() => ctx.sh.set((s) => Object.assign({}, s, { read: 'play' })), 300);
          ctx.sh.later(() => ctx.sh.set((s) => Object.assign({}, s, { read: 'done' })), 700);
          return null;
        },
        view: (item, st) => {
          const done = st.outcome === 'right';
          const opts = item.opts.slice(0, st.order.length);
          const lab = (k) => (st.kind === 'doc' ? 'この言葉は「' + opts[k] + '」と読みます。そう読むのが正しい使い方です。' : opts[k]);
          let options = st.order.map((k, i) => ({ label: lab(k), state: done && i === st.picked ? 'right' : 'idle', aria: lab(k) }));
          if (st.kind === 'tiles') options = st.order.map((k, i) => { const at = st.placed.indexOf(i); return { label: opts[k], state: at >= 0 ? 'placed' : 'idle', badge: at >= 0 ? String(at + 1) : '', aria: opts[k] + (at >= 0 ? ', placed ' + (at + 1) : '') }; });
          if (st.kind === 'read' && st.read === 'wait') options = options.map((o) => Object.assign(o, { state: 'off' }));
          if (st.kind === 'grid6') options = options.concat([{ label: 'ひとつめのかな', state: 'idle' }, { label: 'ふたつ', state: 'idle' }]);
          const prompt = st.kind === 'gap' ? { kind: 'sentence', segs: [{ t: '「' }, { t: item.w, u: true }, { t: '」は' }, { gap: { label: done ? item.r : '' } }, { t: 'と読む。ほかの読み方はしない。' }], sub: '' }
            : st.kind === 'tiles' ? { kind: 'sentence', size: 18, lh: 40, segs: [{ t: '読み方：' }].concat([0, 1, 2, 3].map((n) => ({ slot: { n: n + 1, star: n === 2, label: st.placed[n] != null ? opts[st.order[st.placed[n]]] : '' } }))).concat([{ t: 'の順。' }]) }
            : st.kind === 'doc' ? { kind: 'doc', title: '「' + item.w + '」の読み方', lead: 'Choose the sentence that reads it rightly' }
            : st.kind === 'read' ? { kind: 'read', state: st.read, who: '女', text: item.w, reading: item.r, en: item.en }
            : { kind: 'word', text: item.w, sub: done ? item.r : '' };
          const layout = { word: 'grid2', gap: 'grid2', tiles: 'tiles', doc: 'list', read: 'rows3', grid6: 'grid6' }[st.kind];
          return {
            kicker: { ja: '見本 ' + st.kind, en: 'Every view' }, prompt, layout, options,
            action: st.kind === 'tiles' ? { ja: 'わたる', en: 'Cross', enabled: st.placed.length === 4 } : null,
            play: st.kind === 'read' ? { on: st.read === 'play', aria: 'Play the read again', enabled: st.read !== 'wait' } : null,
            hintable: false, hinted: false,
            feedback: done ? { tone: 'right', ja: 'せいかい', en: 'Right', why: item.w + ' is read ' + item.r + '.' } : null,
            done,
          };
        },
        tap: (item, st, i) => {
          if (st.kind === 'tiles') {
            const at = st.placed.indexOf(i);
            const placed = at >= 0 ? st.placed.filter((x) => x !== i) : st.placed.concat([i]);
            return { st: Object.assign({}, st, { placed }), outcome: '', events: [{ name: at >= 0 ? 'unplace' : 'place', data: { i } }] };
          }
          const right = st.order[i] === 0;
          return { st: Object.assign({}, st, { picked: i, outcome: right ? 'right' : 'miss' }), outcome: right ? 'right' : 'miss', wrong: right ? '' : item.opts[st.order[i]] };
        },
        act: (item, st) => {
          const right = st.placed.every((p, n) => st.order[p] === n);
          return { st: Object.assign({}, st, { outcome: right ? 'right' : 'miss' }), outcome: right ? 'right' : st.tries ? 'miss' : 'slip' };
        },
        play: (item, st) => ({ st, hint: true }),
        answer: (item, st) => (st.kind === 'tiles' ? [0, 1, 2, 3].map((n) => pickOf(st, n)) : [pickOf(st, 0)]),
        notebook: () => null,
        label: (item) => ({ ja: item.w, right: item.r, en: item.en }),
        sr: (item, st) => st.kind + ': ' + item.en,
        board: probe.board,
      });
    });
    // the hub lists it once it is drawn again: to the path and back
    await page.locator('nav[aria-label="Main"] a[href="Games.dc.html"]').click();
    await page.waitForTimeout(300);
    await page.locator('nav[aria-label="Main"] a[href="Main.dc.html"]').click();
    await page.waitForTimeout(300);
    await page.locator('nav[aria-label="Main"] a[href="Games.dc.html"]').click();
    await page.waitForTimeout(300);
    const tile = page.locator('[data-yk-hub] button[data-yk-tile="kai"]');
    ok(await tile.count() === 1 && !(await tile.isDisabled()) && /Every view/.test(await tile.getAttribute('aria-label')), 'the hub lists the test game, open');
    await tile.click();
    await page.waitForTimeout(300);
    const start = page.locator('[data-yk-sheet="start"] a[aria-label^="Start Every view"]');
    ok(await start.count() === 1, 'its start sheet offers はじめる');
    await start.click();
    let s = await H.waitPhase(page, ['ask', 'empty', 'soon']);
    ok(s.id === 'kai' && s.mode === 'mix' && s.of === 8 && s.phase === 'ask', 'はじめる opens Round with the game asked for (games.now), got ' + J({ id: s.id, mode: s.mode, of: s.of, phase: s.phase }));
    const seenKinds = [];
    for (let n = 0; n < 8 && s.phase === 'ask'; n++) {
      const kind = await page.evaluate(() => window.ykGame.owner.state.st.kind);
      seenKinds.push(kind);
      if (kind === 'read') {
        ok(await page.locator('[data-k="choice"][disabled]').count() === 3 && await page.locator('[data-yk-wave]').count() === 1, 'read: the replies are off and the wave shows while the read has not started');
        await page.waitForFunction(() => window.ykGame.owner.state.st.read === 'done', null, { timeout: 4000 });
        ok(await page.locator('[data-k="play"]:not([disabled])').count() === 1 && await page.locator('[data-k="choice"]:not([disabled])').count() === 3, 'read: onShow started the read (ctx.sh.later, ctx.sh.set); then the replies and きく are live');
      }
      if (n < 6) {
        const info = await H.snap(page, 'round-n1-view-' + kind);
        ok(H.clean(info), 'view ' + kind + ': the inspector: ' + J(info.issues.concat(info.errors)));
        if (info.pad.length) note('PAD WARNING (view ' + kind + ') ' + J(info.pad));
        const look = await page.evaluate(() => {
          const b = document.querySelector('[data-k="choice"]');
          const c = document.querySelector('[data-d="head"]');
          const cs = getComputedStyle(b);
          return { bg: cs.backgroundColor, ink: cs.color, ring: cs.boxShadow, card: getComputedStyle(c).borderTopLeftRadius, cardBg: getComputedStyle(c).backgroundColor };
        });
        ok(look.bg === 'rgb(255, 248, 236)' && look.ink === 'rgb(199, 54, 30)' && /inset/.test(look.ring) && look.card === '6px' && look.cardBg === 'rgb(255, 253, 246)', 'view ' + kind + ': the game\'s skin on its options and card, got ' + J(look));
      }
      const count = await page.locator('[data-k="choice"]').count();
      const want = { word: 4, gap: 3, tiles: 4, doc: 4, read: 3, grid6: 6 }[kind];
      ok(count === want, 'view ' + kind + ': ' + want + ' options, got ' + count);
      if (kind === 'gap') ok(await page.locator('[data-yk-gap]').count() === 1 && await page.locator('[data-yk-under]').count() === 1, 'gap: the gap and the underline are drawn');
      if (kind === 'doc') { const w = await page.locator('[data-k="choice"]').first().evaluate((b) => Math.round(b.getBoundingClientRect().width / (b.closest('#yk-stage').getBoundingClientRect().width / 390))); ok(w === 350, 'doc: list rows 350 wide, got ' + w); }
      if (kind === 'tiles') {
        ok(await page.locator('[data-yk-slot]').count() === 4 && await page.locator('button[data-k="go"][disabled]').count() === 1, 'tiles: four slots, わたる off until all four are placed');
        const sNow = await H.state(page);
        for (const k of sNow.right) await page.locator('[data-k="choice"]').nth(k).click();
        await page.waitForTimeout(80);
        const pressed = await page.locator('[data-k="choice"]').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-pressed')));
        ok(pressed.every((x) => x === 'true') && (await page.locator('[data-yk-slot="3"]').textContent()).trim() !== '', 'tiles: placed tiles pressed, their labels in the slots, got ' + J(pressed));
        const info2 = await H.snap(page, 'round-n1-view-tiles-placed');
        ok(H.clean(info2), 'tiles placed: the inspector: ' + J(info2.issues.concat(info2.errors)));
        await page.locator('button[data-k="go"]:not([disabled])').click();
      } else await H.answer(page, true);
      s = await H.waitPhase(page, ['ask', 'end', 'result']);
    }
    ok(J(seenKinds.slice(0, 6)) === J(['word', 'gap', 'tiles', 'doc', 'read', 'grid6']), 'every kind shown, got ' + J(seenKinds));
    s = await H.waitPhase(page, 'result');
    ok(s.result && s.result.clean === 8, 'the views round plays to its result, got ' + J(s.result && s.result.clean));
    await page.waitForTimeout(900);
    const info = await H.snap(page, 'round-n1-view-result');
    ok(H.clean(info), 'the views round, its result: ' + J(info.issues.concat(info.errors)));
    const card = await page.locator('[data-d="head"]').textContent();
    ok(/見本/.test(card), 'under the result sheet the card keeps the last item, got ' + J(card.replace(/\s+/g, ' ').slice(0, 60)));
    await page.close();
    note('every view: checked');
  }

  // ---------- the console, throughout ----------
  for (const [where, logs] of allLogs) ok(!logs.length, 'console problems (' + where + '): ' + J(logs.slice(0, 4)));
  await browser.close();
  console.log(fails ? 'ROUND: ' + fails + ' problem(s)' : 'ROUND PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
