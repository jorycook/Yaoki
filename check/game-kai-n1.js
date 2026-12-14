// 貝あわせ Shell match (yaoki-n1/project/game-kai.js) in the N1 app build (SPEC 3.5, 6 WP5):
//   0. in Node: the data (game-kai-data.js: the pairs and the never-together list) against the bank, and the game's
//      selfCheck (every field of every round one right shell);
//   1. a set round of unit 1 on the sample plan (50 pairs met), len 5, in real time: every field holds exactly one
//      right shell, the item's own, and no shell of a pair kept apart from it (state().board.field); the shells wear
//      the game's skin; a right shell's copy flies and the 言い換え then stands in the underline's place (the stamp);
//      お手つき: the shell tapped marked, the right one glowing, Yaoki's eyes closed, the question's why; the comeback
//      dealt anew; a double miss goes to the notebook as w.<id>.<n> with the shell tapped, a question N.item asks with
//      the same sentence; the result, and the records (cursor, run, best, weak spots);
//   2. a right comeback is 起; 3. the hint: the meaning under the sentence, said in the live region, the answer no
//      longer clean;
//   4. 10-character shells and the longest sentences (met through plan.past): the inspector clean when asked, with the
//      言い換え in place, and after お手つき;
//   5. reduced motion: nothing moving longer than 1 ms after any tap, Yaoki's face still changing;
//   6. a unit with too few pairs met says what it needs; 7. quitting keeps the weak spot and goes back to the games.
// The console stays clean throughout. Screenshots in check/out/game-kai-*.png. Prints GAME KAI PASS.
// usage: YK_LEVEL=N1 bash run-app.sh game-kai-n1.js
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
const { inspect, out } = require('./rt-check.js');

const TODAY = '2026-11-18';
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } return !!cond; };
const note = (msg) => console.log(msg);
const J = (x) => JSON.stringify(x);
const allLogs = [];
const watch = (logs, where) => allLogs.push([where, logs]);
/* a screenshot and the inspector at once, without waiting for the motion to settle: the 言い換え stands in its sentence
   only from the copy's landing (0.3 s) until the round moves on (0.8 s) */
async function snapNow(page, name) {
  const info = await inspect(page);
  await page.screenshot({ path: path.join(out, name + '.png') });
  return info;
}

/* ---------------------------------------------------------------- 0. in Node */
const P = path.join(__dirname, '..', 'yaoki-n1', 'project');
const window = { __ykToday: TODAY };
const box = { window, location: { search: '', hostname: 'example' }, URLSearchParams, console };
vm.createContext(box);
for (const f of ['n1-content.js', 'n1.js', 'yk-games.js', 'game-kai-data.js', 'game-kai.js']) vm.runInContext(fs.readFileSync(path.join(P, f), 'utf8'), box, { filename: f });
const N = window.ykN1;
const G = window.ykGames;
const D = window.__ykGameData.kai;
const def = G.def('kai');
ok(def && def.ready && !def.hidden && def.boardH === 120 && def.skill.ja === '言い換え', 'kai is registered, ready, listed, its board 120 high');
ok(D && D.v === 1 && Array.isArray(D.pairs) && D.pairs.length >= 300 && Array.isArray(D.apart) && D.apart.length >= 100, 'the data: ' + (D && D.pairs.length) + ' pairs, ' + (D && D.apart.length) + ' never together');
const apart = new Set(D.apart.map((p) => p[0] + '|' + p[1]).concat(D.apart.map((p) => p[1] + '|' + p[0])));
const sample = { plan: N.demo(), mistakes: [] };
{
  const c = G.ctx('kai', {}, sample, TODAY);
  const t0 = Date.now();
  const res = def.selfCheck(c);
  ok(Array.isArray(res) && res.length === 0, 'selfCheck: ' + J((res || []).slice(0, 5)));
  note('selfCheck: ' + (res || []).length + ' problems in ' + (Date.now() - t0) + ' ms');
  const items = def.items(c);
  ok(items.length === D.pairs.length && items.every((x) => /^w\.u[1-8]l\d\.\d+$/.test(x.src) && x.set === x.src.slice(2, 4) && x.next === true), 'every pair an item of its unit, joining the day after it is met');
  const open = items.filter((x) => c.open(x));
  const sets = G.sets('kai', sample, TODAY);
  note('the sample plan: ' + open.length + ' pairs met; sets ' + sets.map((s) => s.id + ' ' + s.n + (s.open ? '' : ' (' + s.need.ja + ')')).join(', '));
  ok(sets.length === 8 && sets[0].open && sets[0].n >= 6 && !sets[2].open && sets[2].need && sets[2].need.ja === 'あと6組で開きます' && sets[2].need.en === '6 more word pairs to meet' && sets[0].ja === '時間・時点' && sets[0].en === 'Unit 1: Time and timing', 'sets: u1 open (named by its topic), u3 needs six more word pairs (the one need pattern, C3 K2), got ' + J(sets[2]));
  /* the notebook asks each pair as the game does: the same sentence, the same four shells */
  ok(items.every((x) => { const q = N.item(x.src); return q && q.ja === x.before + '【' + x.under + '】' + x.after && q.right === x.right && x.decoys.every((d) => q.options.indexOf(d) >= 0); }), 'N.item rebuilds every pair\'s own question');
}
/* the item of a src, and the pair a shell belongs to, as the test reads them */
const itemOf = (src) => def.items(G.ctx('kai', {}, sample, TODAY)).find((x) => x.src === src);
/* a field as the board reports it: exactly one right shell, the item's right option; no shell of a pair kept apart */
function checkField(s, where) {
  const x = itemOf(s.src);
  const f = (s.board && s.board.field) || [];
  const right = f.filter((e) => e.right);
  ok(x && f.length >= 4 && f.length <= 6, where + ': a field of 4 to 6 shells, got ' + f.length);
  ok(right.length === 1 && x && right[0].label === x.right && right[0].src === x.src, where + ': exactly one right shell, ' + (x && x.right) + ', got ' + J(right));
  ok(J(f.map((e) => e.label)) === J(s.options) && s.right.length === 1 && f[s.right[0]].right, where + ': the shells shown are the field, the right one known');
  ok(new Set(f.map((e) => e.label)).size === f.length, where + ': no shell twice');
  const others = f.filter((e) => e.src !== s.src);
  ok(others.every((e) => !apart.has(s.src + '|' + e.src) && e.label !== (x && x.w) && e.label !== (x && x.under)), where + ': a shell of a pair kept apart, or the word itself: ' + J(others));
  ok(others.every((e) => { const o = itemOf(e.src); return o && o.right === e.label; }), where + ': the other shells are other pairs\' right options');
  ok(f.filter((e) => e.src === s.src && !e.right).length === 3 && x && f.filter((e) => e.src === s.src && !e.right).every((e) => x.decoys.indexOf(e.label) >= 0), where + ': the item\'s three decoys');
  return f;
}

(async () => {
  const browser = await chromium.launch();

  // ---------- 1. a set round of unit 1, in real time ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'kai', mode: 'set', set: 'u1', len: 5, fast: 1 });
    watch(logs, 'set u1');
    let s = await H.waitPhase(page, 'ask', 8000);
    ok(s.id === 'kai' && s.of === 5 && s.board && s.board.lid === 'open', 'a round of five, the lid set aside, got ' + J({ of: s.of, lid: s.board && s.board.lid }));
    checkField(s, 'first read');
    await page.waitForTimeout(700);
    let info = await H.snap(page, 'game-kai-ask');
    ok(H.clean(info), 'ask: the inspector: ' + J(info.issues.concat(info.errors)));
    /* the shells' skin: cream, a half-shell's corners, a pink line inside */
    const look = await page.locator('[data-k="choice"]').first().evaluate((b) => { const cs = getComputedStyle(b); return { bg: cs.backgroundColor, tl: cs.borderTopLeftRadius, bl: cs.borderBottomLeftRadius, ring: cs.boxShadow }; });
    ok(look.bg === 'rgb(255, 251, 240)' && look.tl === '28px' && look.bl === '14px' && /inset/.test(look.ring), 'the shells wear the game\'s skin, got ' + J(look));
    ok(await page.locator('[data-yk-under]').count() === 1 && (await page.locator('[data-yk-under]').textContent()) === itemOf(s.src).under, 'the read card underlines the word');
    const sr = await page.evaluate(() => document.querySelector('[data-yk-say="card"]').textContent);
    ok(sr === '下線部：' + itemOf(s.src).under + '。' + itemOf(s.src).before + itemOf(s.src).under + itemOf(s.src).after + ' Which can stand in its place?', 'the screen reader\'s sentence, got ' + J(sr));
    /* right: the copy flies, then the 言い換え stands in the underline's place, in stamp red */
    const first = s;
    await page.locator('[data-k="choice"]').nth(s.right[0]).click();
    /* read at once, in the page: the stamp lasts half a second */
    const got = await page.waitForFunction(() => {
      const gap = document.querySelector('[data-yk-gap]');
      return gap ? { text: gap.textContent.trim(), ink: getComputedStyle(gap).color, under: document.querySelectorAll('[data-yk-under]').length } : null;
    }, null, { timeout: 1500, polling: 10 }).then((h) => h.jsonValue()).catch(() => null);
    ok(got && got.text === itemOf(first.src).right && got.under === 0, 'right: the 言い換え takes the underline\'s place, got ' + J(got));
    ok(got && got.ink === 'rgb(199, 54, 30)', 'right: the 言い換え in stamp red, got ' + J(got && got.ink));
    info = await snapNow(page, 'game-kai-stamp');
    ok(H.clean(info), 'the 言い換え in its sentence: the inspector: ' + J(info.issues.concat(info.errors)));
    s = await H.waitPhase(page, ['ask'], 4000);
    ok(s.board.clams === 1 && s.board.stamp === '', 'right: one clam in the 貝桶, got ' + J(s.board.clams));
    const yActs = await page.evaluate(() => (window.__ykYaokiActs || []).map((a) => a.act));
    ok(yActs.indexOf('nod') >= 0, 'right: Yaoki nods, got ' + J(yActs));
    checkField(s, 'second read');
    /* お手つき */
    const missed = s.src;
    const wrong1 = await H.answer(page, false);
    s = await H.waitPhase(page, 'fb');
    const wrongLabel = s.options[wrong1];
    const fb = (await page.locator('[data-d="side"]').textContent()).replace(/\s+/g, ' ');
    ok(/お手つき/.test(fb) && fb.indexOf(itemOf(missed).why.slice(0, 40)) >= 0 && /comes back after two more/.test(fb), 'お手つき: the feedback and the question\'s why, got ' + J(fb.slice(0, 160)));
    const states = await page.locator('[data-k="choice"]').evaluateAll((bs) => bs.map((b) => (b.hasAttribute('aria-label') ? '(aria-label) ' : '') + b.textContent));
    ok(/not this one$/.test(states[wrong1]) && /the shell that fits$/.test(states[s.right[0]]), 'お手つき: the shell tapped marked, the right one glowing, got ' + J(states));
    ok(s.yaoki === 'closed', 'お手つき: Yaoki covers his eyes, got ' + s.yaoki);
    await page.waitForTimeout(450);
    info = await H.snap(page, 'game-kai-otetsuki');
    ok(H.clean(info), 'お手つき: the inspector: ' + J(info.issues.concat(info.errors)));
    const order1 = s.options.slice();
    s = await H.gotIt(page);
    /* two more, then the comeback, dealt anew, and missed again */
    s = await H.playOut(page, 'rr');
    ok(s.src === missed && s.shows === 2, 'the お手つき comes back after two others, got ' + J({ src: s.src, shows: s.shows }));
    checkField(s, 'the comeback');
    ok(J(s.options) !== J(order1), 'the comeback\'s shells are dealt anew');
    const wrong2 = await H.answer(page, false);
    const wrongLabel2 = (await H.state(page)).options[wrong2];
    s = await H.waitPhase(page, 'fb');
    s = await H.gotIt(page);
    while (s.phase === 'ask') { await H.answer(page, true); s = await H.waitPhase(page, ['ask', 'result'], 6000); }
    s = await H.waitPhase(page, 'result', 6000);
    await page.waitForTimeout(900);
    info = await H.snap(page, 'game-kai-result');
    ok(H.clean(info), 'result: the inspector: ' + J(info.issues.concat(info.errors)));
    ok(s.board.lid === 'closed', 'the end: the 貝桶 closed');
    const sh = await H.shell(page);
    const m = ((sh && sh.mistakes) || []).filter((x) => x.src === missed)[0];
    ok(m && m.wrong === wrongLabel2 && N.item(missed) && N.item(missed).type === '言い換え類義', 'a double miss: the notebook has ' + missed + ' with the shell tapped, got ' + J(m));
    ok(s.result && s.result.notebook.length === 1 && s.result.notebook[0].ja === itemOf(missed).w, 'the result names the word sent to the notebook, got ' + J(s.result && s.result.notebook));
    void wrongLabel;
    const g = sh && sh.games;
    ok(g && typeof g.cur['kai.u1'] === 'number' && g.plays === 1 && g.bests['kai.u1'] && g.runs.kai >= 2 && g.weak.kai && g.weak.kai[missed], 'the records: the set\'s cursor and best, the run, the weak spot, got ' + J(g && { cur: g.cur, bests: g.bests, runs: g.runs, weak: g.weak }));
    await page.close();
    note('set u1: played');
  }

  // ---------- 2. a right comeback is 起; 3. the hint ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'kai', mode: 'set', set: 'u1', len: 5, fast: 20 });
    watch(logs, 'comeback and hint');
    await H.waitPhase(page, 'ask', 8000);
    let s = await H.playOut(page, 'wrr');
    ok(s.shows === 2, 'the comeback is up');
    s = await H.playOut(page, 'r');
    ok(s.kiai === 1, 'a right comeback is 起, got ' + s.kiai);
    /* the hint: after 8 s (0.4 s here), the meaning under the sentence and in the live region */
    await page.locator('button:has-text("Hint")').waitFor({ timeout: 4000 });
    const hintFrom = await H.state(page);
    const x = itemOf(hintFrom.src);
    const heightBefore = await page.locator('[data-d="head"]').evaluate((e) => e.getBoundingClientRect().height);
    await page.locator('button:has-text("Hint")').click();
    await page.waitForTimeout(250);
    const head = (await page.locator('[data-d="head"]').textContent()).replace(/\s+/g, ' ');
    const live = await page.evaluate(() => Array.from(document.querySelectorAll('[aria-live] div')).map((d) => d.textContent).join(' '));
    const heightAfter = await page.locator('[data-d="head"]').evaluate((e) => e.getBoundingClientRect().height);
    ok(head.indexOf(x.w + ': ' + x.en) >= 0 && live.indexOf(x.en) >= 0, 'the hint: the meaning under the sentence and in the live region, got ' + J({ head: head.slice(-60), live }));
    ok(heightAfter === heightBefore, 'the hint: the card keeps its height, so the shells stay put');
    const info = await H.snap(page, 'game-kai-hint');
    ok(H.clean(info), 'the hint: the inspector: ' + J(info.issues.concat(info.errors)));
    const clean0 = (await H.state(page)).clean;
    await H.answer(page, true);
    s = await H.waitPhase(page, ['ask', 'result']);
    ok(s.clean === clean0, 'a hinted answer is not right first time');
    await page.close();
    note('comeback and hint: played');
  }

  // ---------- 4. 10-character shells, the longest sentences ----------
  {
    const wanted = ['w.u2l6.4', 'w.u3l1.4', 'w.u3l4.4', 'w.u3l5.4', 'w.u3l6.13', 'w.u5l5.3', 'w.u6l3.15', 'w.u7l5.18', 'w.u8l6.4', 'w.u4l1.3', 'w.u2l4.4', 'w.u3l1.3'];
    const plan = N.make({ start: TODAY, exam: '2027-07-04', pace: 30 });
    plan.past = { w: wanted.map((src) => itemOf(src)).filter(Boolean).map((x) => x.wi) };
    ok(plan.past.w.length === wanted.length, 'the long pairs are all pairs of the game');
    const { page, logs } = await H.openRound(browser, { g: 'kai', mode: 'mix', len: 12, plan, open: 0, fast: 1 });
    watch(logs, 'long shells');
    let s = await H.waitPhase(page, 'ask', 8000);
    let ten = 0;
    let longest = 0;
    let k = 0;
    while (s.phase === 'ask') {
      checkField(s, 'long ' + s.src);
      const x = itemOf(s.src);
      ten += s.options.some((o) => [...o].length === 10) ? 1 : 0;
      longest = Math.max(longest, (x.before + x.under + x.after).length);
      await page.waitForTimeout(500);
      let info = await H.snap(page, 'game-kai-long-' + k);
      ok(H.clean(info), 'long ' + s.src + ' asked: the inspector: ' + J(info.issues.concat(info.errors)));
      if (k % 3 === 2) {
        await H.answer(page, false);
        await H.waitPhase(page, 'fb');
        await page.waitForTimeout(450);
        info = await H.snap(page, 'game-kai-long-' + k + '-fb');
        ok(H.clean(info), 'long ' + s.src + ' お手つき: the inspector: ' + J(info.issues.concat(info.errors)));
        s = await H.gotIt(page);
      } else {
        await page.locator('[data-k="choice"]').nth(s.right[0]).click();
        await page.waitForSelector('[data-yk-gap]', { timeout: 800 }).catch(() => null);
        info = await snapNow(page, 'game-kai-long-' + k + '-stamp');
        ok(H.clean(info), 'long ' + s.src + ' with its 言い換え in place: the inspector: ' + J(info.issues.concat(info.errors)));
        s = await H.waitPhase(page, ['ask', 'result'], 6000);
      }
      k += 1;
    }
    ok(ten >= 3 && longest >= 30, 'fields with a 10-character shell: ' + ten + ', the longest sentence ' + longest + ' characters');
    await page.close();
    note('long shells: ' + k + ' showings, ' + ten + ' with a 10-character shell');
  }

  // ---------- 5. reduced motion ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'kai', mode: 'set', set: 'u1', len: 5, fast: 1, reduced: true });
    watch(logs, 'reduced');
    let s = await H.waitPhase(page, 'ask', 8000);
    let still = true;
    let k = 0;
    while (s.phase === 'ask' || s.phase === 'fb') {
      if (s.phase === 'ask') await H.answer(page, k !== 1);
      else await page.locator('[data-yk-got]:not([disabled])').click({ timeout: 4000 });
      await page.waitForTimeout(50);
      if (!(await H.noLongAnimations(page))) { still = false; note('  moving: ' + J(await H.longAnimations(page))); }
      if (k === 1) { const s1 = await H.state(page); ok(s1.phase === 'fb' && s1.yaoki === 'closed', 'reduced: Yaoki still covers his eyes, got ' + s1.yaoki); }
      s = await H.waitPhase(page, ['ask', 'fb', 'result'], 6000);
      k += 1;
    }
    ok(still, 'reduced motion: nothing moving longer than 1 ms after any tap');
    ok(s.board.clams >= 4 && s.board.lid === 'closed', 'reduced motion: the clams counted, the lid closed, got ' + J(s.board));
    await page.waitForTimeout(100);
    const info = await H.snap(page, 'game-kai-reduced-result');
    ok(H.clean(info), 'reduced motion, the result: the inspector: ' + J(info.issues.concat(info.errors)));
    await page.close();
    note('reduced motion: played');
  }

  // ---------- 6. a unit with too few pairs met; 7. quitting ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'kai', mode: 'set', set: 'u3', len: 8 });
    watch(logs, 'empty');
    const s = await H.waitPhase(page, 'empty', 6000);
    const text = (await page.locator('[data-d="main"]').textContent()).replace(/\s+/g, ' ');
    ok(s.phase === 'empty' && /あと6組で開きます/.test(text) && /6 more word pairs to meet/.test(text), 'unit 3 on the sample plan: not open, six more word pairs, got ' + J(text.slice(0, 120)));
    await page.close();
  }
  {
    const { page, logs } = await H.openRound(browser, { g: 'kai', mode: 'mix', len: 8, fast: 20 });
    watch(logs, 'quit');
    await H.waitPhase(page, 'ask', 8000);
    const missed = (await H.state(page)).src;
    await H.playOut(page, 'w');
    await page.locator('[aria-label="Quit the round"]').click();
    await page.locator('[role="dialog"] a:has-text("Quit")').click();
    await page.waitForTimeout(600);
    const sh = await H.shell(page);
    ok(sh && sh.screen === 'Games' && sh.games && sh.games.weak.kai && sh.games.weak.kai[missed] && sh.games.plays === 0, 'quit: back to the games, the weak spot kept, no round counted, got ' + J(sh && { screen: sh.screen, weak: sh.games && sh.games.weak }));
    ok(await page.evaluate(() => !window.ykGame), 'quit: the round has gone');
    await page.close();
  }

  // ---------- the console, throughout ----------
  for (const [where, logs] of allLogs) ok(!logs.length, 'console problems (' + where + '): ' + J(logs.slice(0, 4)));
  await browser.close();
  console.log(fails ? 'GAME KAI: ' + fails + ' problem(s)' : 'GAME KAI PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
