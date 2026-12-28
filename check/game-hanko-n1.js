// はんこ Stamp the gap (yaoki-n1/project/game-hanko.js, SPEC 3.2) in the N1 app build, on the sample plan (lessons of
// units 1 to 3 met by day 17, the words of units 1 and 2):
//   1. set u3, len 5: a drill shows its clue underlined and a gap; right: the gap holds the option, a paper lands on the
//      pile; wrong on a drill: the feedback holds that option's own why; a drill missed twice goes to the notebook as
//      g.<id>.d<n> with the option tapped; no ヒント button, however long an item waits;
//   2. a compare check (a weak round with g.<id>.c among the weak spots): three seals, its note for the option tapped;
//      missed twice, it stays on the weak list and never reaches the notebook;
//   3. a 用法 item (set u2): its title, what to do, the list layout, four sentences 350 px wide; right: 承認 lands on
//      that row; wrong: the faint 承認 is wiped away, the explanation fits;
//   4. set rv: only N2 and N3 items (no N4 course item in a round shown, nor in 50 deals);
//   5. the texts with the most to hold, asked, missed and stamped, the inspector clean each time and the explanation
//      after a miss fitting its area without scrolling: the gap questions with the longest sentence and answer (40
//      characters, a 9-character answer, a 10-character seal), and 用法's longest word and sentences (on a plan made in
//      April with every unit met); the same gap questions under reduced motion: the ink in the gap at once with its
//      はなまる, the pile grown, nothing left moving after a tap;
//   6. the console clean throughout.
// The rounds are chosen in Node with the same engine and bank the app loads (the scripts of LEVELS.N1 in build.mjs), and
// the first showing the app deals is checked against the Node deal. Screenshots: check/out/hanko-*.png.
// Prints GAME HANKO PASS.
// usage: YK_LEVEL=N1 bash run-app.sh game-hanko-n1.js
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
const { inspect } = require('./rt-check.js');

const TODAY = '2026-11-18';
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } return !!cond; };
const note = (msg) => console.log(msg);
const J = (x) => JSON.stringify(x);
const allLogs = [];
const watch = (logs, where) => allLogs.push([where, logs]);

/* the engine, the bank and the game in Node, as the app loads them */
function engine() {
  const window = { __ykToday: TODAY };
  const box = { window, location: { search: '', hostname: 'example' }, URLSearchParams, console };
  vm.createContext(box);
  const P = path.join(__dirname, '..', 'yaoki-n1', 'project');
  for (const f of ['n1-content.js', 'n1.js', 'audio/clips.js', 'yk-games.js', 'game-hanko-data.js', 'game-hanko.js']) vm.runInContext(fs.readFileSync(path.join(P, f), 'utf8'), box, { filename: f });
  return { N: window.ykN1, G: window.ykGames };
}
const E = engine();
const N = E.N;
const G = E.G;
const demo = () => { const p = N.demo(); p.open = 17; return p; };
const appOf = (games, mistakes) => ({ plan: demo(), mistakes: mistakes || [], games: G.sanitize(JSON.parse(JSON.stringify(games || {}))) });
/* the showings a round would deal, in order */
function predict(req, games) {
  const R = G.round('hanko', req, appOf(games), TODAY);
  return R ? R.items.map((s) => s.item) : null;
}
/* games with a rotation cursor for the set that makes want(items) true, or null */
function findCur(req, want) {
  const k = 'hanko.' + req.set;
  for (let c = 0; c < 400; c++) {
    const games = { cur: { [k]: c } };
    const items = predict(req, games);
    if (items && want(items)) return games;
  }
  return null;
}
const isDrill = (src) => /^g\.u\dl\d\.d\d$/.test(src);
const N4 = new Set(N.bank.review.items.filter((it) => it.level === 'N4').map((it) => it.id));
/* an item of the game by its name, as the game builds it */
const itemOf = (src) => G.def('hanko').items(G.ctx('hanko', {}, appOf({}), TODAY)).filter((x) => x.src === src)[0];
/* the bank's index of an option label */
const bankIndex = (item, label) => item.options.indexOf(label);
/* the text of the feedback area */
const fbText = (page) => page.evaluate(() => { const s = document.querySelector('[data-d="side"]'); return s ? s.textContent.replace(/\s+/g, ' ') : ''; });
/* tap option idx and read the gap and the board once Round has drawn the answer (the next task) */
const tapRead = (page, idx) => page.evaluate(async (k) => {
  /* an answer counts once the item has settled (Round's guard against a second press, C3 K4) */
  for (let n = 0; n < 200 && window.ykGame && !window.ykGame.state().ready; n++) await new Promise((r) => setTimeout(r, 5));
  document.querySelectorAll('[data-k="choice"]')[k].click();
  await new Promise((r) => setTimeout(r, 0));
  const gap = document.querySelector('[data-yk-gap]');
  const live = document.querySelector('[data-d="side"] [aria-live="polite"]');
  return { gap: gap ? gap.textContent.trim() : null, live: live ? live.textContent : '', state: window.ykGame ? window.ykGame.state() : null };
}, idx);
const wrongIdx = (s) => { for (let k = 0; k < s.options.length; k++) if (s.right.indexOf(k) < 0) return k; return -1; };
const noHanko = (page) => page.evaluate(() => document.querySelectorAll('[data-yk-hanko]').length);

(async () => {
  const browser = await chromium.launch();

  // ---------- 1. set u3: a drill, right, wrong, missed twice ----------
  {
    const req = { mode: 'set', set: 'u3', len: 5 };
    const games = findCur(req, (items) => items.filter((x) => isDrill(x.src)).length >= 2);
    ok(!!games, 'set u3: a round with two drills can be dealt');
    const plan = predict(req, games);
    const { page, logs } = await H.openRound(browser, Object.assign({ g: 'hanko', games }, req));
    watch(logs, 'set u3');
    let s = await H.waitPhase(page, 'ask');
    ok(s.src === plan[0].src, 'the app deals the round the engine deals in Node: first ' + s.src + ', expected ' + plan[0].src);
    let info = await H.snap(page, 'hanko-u3-ask');
    ok(H.clean(info), 'set u3, asked: ' + J(info.issues.concat(info.errors)));
    let rightDrill = '';
    let missDrill = '';
    let missWrong = '';
    let hintChecked = false;
    for (let step = 0; step < 12; step++) {
      s = await H.state(page);
      if (s.phase === 'end' || s.phase === 'result') break;
      const item = itemOf(s.src);
      if (!hintChecked) {
        /* no hint: the timer would offer one after 400 ms at this speed */
        await page.waitForTimeout(700);
        ok(await page.locator('button:has-text("ヒント")').count() === 0, 'no ヒント button after the item has waited');
        hintChecked = true;
      }
      if (isDrill(s.src) && !rightDrill) {
        rightDrill = s.src;
        ok(await page.locator('[data-yk-under]').count() >= 1, s.src + ': its clue is underlined');
        ok(await page.locator('[data-yk-gap]').count() === 1 && (await page.locator('[data-yk-gap]').textContent()).trim() === '', s.src + ': one gap, empty');
        ok(s.options.length === 4 && J([...s.options].sort()) === J([...item.options].sort()), s.src + ': its four options, got ' + J(s.options));
        const label = s.options[s.right[0]];
        const papers = s.board.papers;
        const r = await tapRead(page, s.right[0]);
        ok(r.gap === label, s.src + ': right, the gap holds ' + label + ', got ' + r.gap);
        const whole = N.plain(item.ja).replace('（　　）', label);
        ok(r.live.includes(whole), s.src + ': the live line reads the stamped sentence whole: ' + whole + ', got ' + r.live.slice(0, 160));
        ok(r.state.board.papers === papers + 1, s.src + ': a paper on the pile');
        s = await H.waitPhase(page, ['ask', 'end', 'result']);
        continue;
      }
      if (isDrill(s.src) && s.shows === 1 && !missDrill) {
        missDrill = s.src;
        const k = wrongIdx(s);
        missWrong = s.options[k];
        await page.locator('[data-k="choice"]').nth(k).click();
        await H.waitPhase(page, 'fb');
        const why = item.why[bankIndex(item, missWrong)];
        const fb = await fbText(page);
        ok(fb.includes('ちがいます') && fb.includes(why), s.src + ': the feedback holds the option tapped (' + missWrong + ') in its own words: ' + why + ', got ' + fb.slice(0, 200));
        /* the right one's why follows its form, in lower case after the colon (p-hi-10) */
        const rw = item.why[item.answer - 1];
        ok(fb.includes(rw) || fb.includes(rw.charAt(0).toLowerCase() + rw.slice(1)), s.src + ': and the right one\'s');
        info = await H.snap(page, 'hanko-u3-fb');
        ok(H.clean(info), 'set u3, missed: ' + J(info.issues.concat(info.errors)));
        ok(await page.locator('[data-yk-gap]').textContent().then((t) => t.trim()) === '', s.src + ': missed, the gap stays empty (the ink wiped)');
        await H.gotIt(page);
        continue;
      }
      if (s.src === missDrill && s.shows === 2) {
        await page.locator('[data-k="choice"]').nth(wrongIdx(s)).click();
        missWrong = s.options[wrongIdx(s)];
        await H.waitPhase(page, 'fb');
        await H.gotIt(page);
        continue;
      }
      await H.answer(page, true);
      await H.waitPhase(page, ['ask', 'end', 'result']);
    }
    s = await H.waitPhase(page, 'result', 8000);
    ok(!!rightDrill && !!missDrill, 'set u3: a drill answered right (' + rightDrill + ') and one missed twice (' + missDrill + ')');
    const sh = await H.shell(page);
    const entry = (sh.mistakes || []).filter((m) => m.src === missDrill)[0];
    ok(!!entry && entry.wrong === missWrong, 'the drill missed twice is in the notebook as ' + missDrill + ' with the option tapped, got ' + J(sh.mistakes));
    ok(!!N.item(missDrill) && N.item(missDrill).options.indexOf(missWrong) >= 0, 'the notebook asks it with the option tapped among its own');
    info = await H.snap(page, 'hanko-u3-result');
    ok(H.clean(info), 'set u3, the result: ' + J(info.issues.concat(info.errors)));
    await page.close();
    note('set u3: ' + rightDrill + ' right, ' + missDrill + ' missed twice');
  }

  // ---------- 2. a compare check, in a weak round ----------
  {
    const cmp = 'g.u1l2.c';
    const games = { weak: { hanko: { [cmp]: [1, 0, '2026-11-10'], 'g.u1l1.d0': [1, 0, '2026-11-11'], 'w.u1l1.0': [1, 0, '2026-11-12'] } } };
    const items = predict({ mode: 'weak' }, games);
    ok(items && items.some((x) => x.src === cmp), 'a weak round holds the compare check, got ' + J(items && items.map((x) => x.src)));
    const { page, logs } = await H.openRound(browser, { g: 'hanko', mode: 'weak', games });
    watch(logs, 'compare');
    const item = itemOf(cmp);
    let seen = 0;
    for (let step = 0; step < 8; step++) {
      const s = await H.waitPhase(page, ['ask', 'end', 'result']);
      if (s.phase !== 'ask') break;
      if (s.src === cmp) {
        seen += 1;
        ok(s.options.length === 3 && await page.locator('[data-k="choice"]').count() === 3, 'the compare check: three seals, got ' + J(s.options));
        ok(J([...s.options].sort()) === J([...item.options].sort()), 'the compare check: the lesson\'s three patterns');
        ok((await page.locator('[data-d="head"]').textContent()).includes('使い分け'), 'the compare check: its kicker 使い分け');
        const k = wrongIdx(s);
        const picked = s.options[k];
        if (seen === 1) {
          const info = await H.snap(page, 'hanko-compare-ask');
          ok(H.clean(info), 'the compare check, asked: ' + J(info.issues.concat(info.errors)));
        }
        await page.locator('[data-k="choice"]').nth(k).click();
        await H.waitPhase(page, 'fb');
        const note0 = item.notes[bankIndex(item, picked)].replace(/^\S+！\s*/, '');
        const fb = await fbText(page);
        ok(fb.includes(note0) && !fb.includes('おしい！'), 'the compare check: the note of the option tapped, without おしい！: ' + note0 + ', got ' + fb.slice(0, 200));
        if (seen === 1) {
          const info = await H.snap(page, 'hanko-compare-fb');
          ok(H.clean(info), 'the compare check, missed: ' + J(info.issues.concat(info.errors)));
        }
        await H.gotIt(page);
      } else {
        await H.answer(page, true);
        await H.waitPhase(page, ['ask', 'end', 'result']);
      }
    }
    await H.waitPhase(page, 'result', 8000);
    ok(seen === 2, 'the compare check came back once, shown ' + seen + ' times');
    const s = await H.state(page);
    const sh = await H.shell(page);
    ok(s.mistakes.indexOf(cmp) < 0 && !(sh.mistakes || []).some((m) => m.src === cmp), 'a compare check missed twice never reaches the notebook, got ' + J(s.mistakes));
    ok(sh.games && sh.games.weak && sh.games.weak.hanko && sh.games.weak.hanko[cmp], 'it stays on the weak list, got ' + J(sh.games && sh.games.weak));
    await page.close();
    note('compare check: checked');
  }

  // ---------- 3. a 用法 item: the list, 承認 ----------
  {
    const req = { mode: 'set', set: 'u2', len: 5 };
    const games = findCur(req, (items) => items.filter((x) => x.kind === 'use').length >= 2);
    ok(!!games, 'set u2: a round with two 用法 items can be dealt');
    const { page, logs } = await H.openRound(browser, Object.assign({ g: 'hanko', games }, req));
    watch(logs, 'use');
    let uses = 0;
    for (let step = 0; step < 10; step++) {
      const s = await H.waitPhase(page, ['ask', 'end', 'result']);
      if (s.phase !== 'ask') break;
      if (s.kind !== 'use') { await H.answer(page, true); await H.waitPhase(page, ['ask', 'end', 'result']); continue; }
      uses += 1;
      const item = itemOf(s.src);
      const rows = await page.locator('[data-k="choice"]').evaluateAll((bs) => bs.map((b) => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left) }; }));
      ok(rows.length === 4 && rows.every((r) => r.w >= 346 && r.h >= 56 && r.x <= 21), s.src + ': the list layout, four sentences the width of the screen, got ' + J(rows));
      const head = await page.locator('[data-d="head"]').textContent();
      ok(head.includes('「' + item.w + '」' + (Array.from(item.w).length <= 6 ? 'の使い方' : '')) && head.includes('Stamp the one that uses it rightly'), s.src + ': 「' + item.w + '」の使い方 (a long word alone) and what to do, got ' + head);
      /* the question card, which takes the focus, tells a screen reader what to do (C3 K4) */
      const live = await page.evaluate(() => document.querySelector('[data-yk-say="card"]').textContent);
      ok(live.includes(item.w + ': which sentence uses it rightly?'), s.src + ': the screen reader is told what to do');
      if (uses === 1) {
        let info = await H.snap(page, 'hanko-use-ask');
        ok(H.clean(info), '用法, asked: ' + J(info.issues.concat(info.errors)));
        const idx = s.right[0];
        await page.locator('[data-k="choice"]').nth(idx).click();
        await page.waitForFunction(() => document.querySelector('[data-yk-approve="1"]'), null, { timeout: 3000 }).catch(() => {});
        const hit = await page.evaluate((k) => {
          const st = document.querySelector('[data-yk-approve="1"]');
          const row = document.querySelectorAll('[data-k="choice"]')[k];
          if (!st || !row) return null;
          const a = st.getBoundingClientRect();
          const b = row.getBoundingClientRect();
          return { inside: a.left >= b.left && a.right <= b.right && a.top + a.height / 2 >= b.top && a.top + a.height / 2 <= b.bottom, text: st.textContent };
        }, idx);
        ok(hit && hit.inside && hit.text === '承認', s.src + ': right, 承認 lands on that row, got ' + J(hit));
        await H.waitPhase(page, ['ask', 'end', 'result']);
      } else {
        const k = wrongIdx(s);
        await page.locator('[data-k="choice"]').nth(k).click();
        await H.waitPhase(page, 'fb');
        const fb = await fbText(page);
        ok(fb.includes(String(item.why)), s.src + ': missed, its why');
        await page.waitForTimeout(150);
        const info = await H.snap(page, 'hanko-use-fb');
        ok(H.clean(info), '用法, missed: ' + J(info.issues.concat(info.errors)));
        const fit = await page.evaluate(() => { const sd = document.querySelector('[data-d="side"]'); return sd.scrollHeight - sd.clientHeight; });
        ok(fit <= 1, s.src + ': missed, the explanation fits its area without scrolling, ' + fit + ' px over');
        ok(await page.locator('[data-yk-approve]').count() === 0, s.src + ': the faint 承認 is wiped away');
        await H.gotIt(page);
      }
      if (uses >= 2) break;
    }
    ok(uses >= 2, 'set u2: two 用法 items shown, got ' + uses);
    await page.close();
    note('用法: checked');
  }

  // ---------- 4. set rv: N2 and N3 only ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'hanko', mode: 'set', set: 'rv', len: 12 });
    watch(logs, 'rv');
    const shown = [];
    for (let step = 0; step < 14; step++) {
      const s = await H.waitPhase(page, ['ask', 'end', 'result']);
      if (s.phase !== 'ask') break;
      shown.push(s.src);
      if (step === 0) {
        ok((await page.locator('[data-d="head"]').textContent()).includes('復習 N'), 'a review item says where it comes from (復習 N2 or N3)');
        const info = await H.snap(page, 'hanko-rv-ask');
        ok(H.clean(info), 'set rv, asked: ' + J(info.issues.concat(info.errors)));
      }
      await H.answer(page, true);
    }
    ok(shown.length === 12 && shown.every((src) => /^x\./.test(src) && !N4.has(src)), 'set rv: twelve review items, none of N4, got ' + J(shown));
    const dealt = await page.evaluate(() => {
      const G2 = window.ykGames;
      const app = window.ykGame.owner.app();
      const out = [];
      for (let k = 0; k < 50; k++) {
        const games = G2.sanitize(Object.assign({}, app.games || {}, { plays: k, cur: { 'hanko.rv': k * 7 } }));
        const d = G2.deal('hanko', { mode: 'set', set: 'rv', len: 12 }, Object.assign({}, app, { games }), G2.today());
        if (d) d.items.forEach((e) => out.push(e.item.src));
      }
      return out;
    });
    ok(dealt.length === 600 && dealt.every((src) => /^x\./.test(src) && !N4.has(src)), 'set rv: 50 deals, no N4 item, got ' + dealt.length + ' items, ' + dealt.filter((src) => N4.has(src)).length + ' of N4');
    await page.close();
    note('set rv: checked (' + new Set(dealt).size + ' items in 50 deals)');
  }

  // ---------- 5. the longest texts, asked, stamped and missed; reduced motion ----------
  /* the gap questions with the most to hold (a 40-character sentence, a 9-character answer, a 10-character seal), on
     the sample plan; then 用法's longest word and longest sentences, on a plan made in April with every day before
     today done (every unit met) */
  const L = (s) => Array.from(String(s)).length;
  const gapAll = G.def('hanko').items(G.ctx('hanko', {}, appOf({}), TODAY)).filter((x) => x.kind !== 'use');
  const byRoom = (a, b) => (L(N.plain(b.ja)) + L(b.options[b.answer - 1])) - (L(N.plain(a.ja)) + L(a.options[a.answer - 1])) || (a.src < b.src ? -1 : 1);
  const openNow = (x) => x.review || ['u1', 'u2', 'u3'].indexOf(x.set) >= 0;
  const longGap = gapAll.filter(openNow).sort(byRoom).slice(0, 3)
    .concat(gapAll.filter((x) => openNow(x) && L(N.plain(x.ja)) === 40 && !x.review).slice(0, 1))
    .concat(gapAll.filter((x) => openNow(x) && Math.max(...x.options.map(L)) === 10).slice(0, 1));
  const full = N.make({ start: '2026-04-01', exam: '2026-12-06', pace: 45 });
  full.days.forEach((x) => { if (x.d < TODAY) x.p = x.t === 1 ? { t: 1 } : x.t === 2 ? { v: 1 } : { g: 3, k: 1, r: 1, l: 1 }; });
  const fullCtx = G.ctx('hanko', {}, { plan: full, mistakes: [], games: null }, TODAY);
  const useAll = G.def('hanko').items(fullCtx).filter((x) => x.kind === 'use' && fullCtx.open(x));
  const longUse = useAll.slice().sort((a, b) => L(b.w) - L(a.w) || (a.src < b.src ? -1 : 1)).slice(0, 1)
    .concat(useAll.slice().sort((a, b) => Math.max(...b.options.map(L)) - Math.max(...a.options.map(L)) || (a.src < b.src ? -1 : 1)).slice(0, 2));
  const runs = [
    { tag: 'hanko-long', list: longGap, plan: 'demo', reduced: false },
    { tag: 'hanko-reduced', list: longGap, plan: 'demo', reduced: true },
    { tag: 'hanko-longuse', list: longUse, plan: full, reduced: false },
  ];
  for (const run of runs) {
    const weak = {};
    run.list.forEach((x, k) => { weak[x.src] = [1, 0, '2026-11-0' + (k + 1)]; });
    const { page, logs } = await H.openRound(browser, { g: 'hanko', mode: 'weak', games: { weak: { hanko: weak } }, plan: run.plan, open: run.plan === 'demo' ? 17 : null, reduced: run.reduced, fast: run.reduced ? 0 : 20 });
    watch(logs, run.tag);
    const tag = run.tag;
    let n = 0;
    const seen = new Set();
    for (let step = 0; step < 12; step++) {
      const s = await H.waitPhase(page, ['ask', 'end', 'result']);
      if (s.phase !== 'ask') break;
      seen.add(s.src);
      const item = itemOf(s.src);
      if (s.shows === 1) {
        const info = await H.snap(page, tag + '-ask-' + n);
        ok(H.clean(info), tag + ', asked (' + s.src + '): ' + J(info.issues.concat(info.errors)));
      }
      if (s.shows === 1 && item.kind === 'use') {
        /* the title takes one line, a long word's too (it drops の使い方) */
        const lines = await page.evaluate(() => {
          const t = [...document.querySelectorAll('[data-d="head"] div')].filter((d) => getComputedStyle(d).fontSize === '26px')[0];
          if (!t) return null;
          const all = document.createRange();
          all.selectNodeContents(t);
          return { text: t.textContent, lines: new Set([...all.getClientRects()].map((x) => Math.round(x.top))).size };
        });
        ok(lines && lines.lines === 1, tag + ' ' + s.src + ': the title on one line, got ' + J(lines));
      }
      if (s.shows === 1 && n === 0) {
        /* missed first, then right on its comeback */
        await page.locator('[data-k="choice"]').nth(wrongIdx(s)).click();
        await H.waitPhase(page, 'fb');
        if (run.reduced) ok(await H.noLongAnimations(page), tag + ': nothing moving after a miss');
        const info = await H.snap(page, tag + '-fb');
        ok(H.clean(info), tag + ', missed (' + s.src + '): ' + J(info.issues.concat(info.errors)));
        const fit = await page.evaluate(() => { const sd = document.querySelector('[data-d="side"]'); return sd.scrollHeight - sd.clientHeight; });
        ok(fit <= 1, tag + ', missed (' + s.src + '): the explanation fits its area without scrolling, ' + fit + ' px over');
        ok(await noHanko(page) === 0, tag + ': the smudge is gone once it has been wiped');
        await H.gotIt(page);
        n += 1;
        continue;
      }
      const label = s.options[s.right[0]];
      const papers = s.board.papers;
      const r = await tapRead(page, s.right[0]);
      if (item.kind !== 'use') ok(r.gap === label, tag + ' ' + s.src + ': the gap holds ' + label + ', got ' + r.gap);
      ok(r.state.board.papers === papers + 1, tag + ' ' + s.src + ': a paper on the pile');
      /* at test speed the stamp's hold is 40 ms: when the next paper is already sliding in, inspect it in place */
      if ((await H.state(page)).phase !== 'busy') await H.settle(page);
      const info = await inspect(page);
      /* the old paper lies beside the screen, all of it left of the edge, a moment longer than it slides */
      info.issues = info.issues.filter((x) => !/^OUT .* r=-\d/.test(x));
      ok(H.clean(info), tag + ', stamped (' + s.src + '): ' + J(info.issues.concat(info.errors)));
      if (run.reduced) {
        ok(await H.noLongAnimations(page), tag + ': nothing moving after a right answer');
        ok(await page.evaluate(() => { const g = document.querySelector('[data-yk-gap]'); return !!g && getComputedStyle(g).opacity === '1'; }), tag + ': the ink is in the gap at once');
        if (s.shows === 1) ok(await page.evaluate(() => document.querySelectorAll('[data-yk-hanamaru]').length === 1), tag + ': a clean answer\'s はなまる, drawn at once');
      }
      if (n === 1) await page.screenshot({ path: path.join(H.out, tag + '-stamped.png') });
      n += 1;
      await H.waitPhase(page, ['ask', 'end', 'result']);
    }
    ok(run.list.every((x) => seen.has(x.src)), tag + ': every item shown, got ' + J([...seen]));
    await H.waitPhase(page, 'result', 8000);
    const info = await H.snap(page, tag + '-result');
    ok(H.clean(info), tag + ', the result: ' + J(info.issues.concat(info.errors)));
    await page.close();
    note(tag + ': ' + run.list.map((x) => x.src).join(', '));
  }

  for (const [where, logs] of allLogs) ok(!logs.length, 'console problems (' + where + '): ' + J(logs.slice(0, 4)));
  await browser.close();
  console.log(fails ? 'GAME HANKO: ' + fails + ' problem(s)' : 'GAME HANKO PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
