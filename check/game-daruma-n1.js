// だるま落とし Daruma drop (yaoki-n1/project/game-daruma.js) in the N1 app build, on the sample plan, day 17, 2026-11-18
// (SPEC 3.1, "The test"):
//   1. Node: game-daruma-data.js is what make-daruma.mjs makes from this bank, with the counts of this bank; every
//      decoy kept passes the rules again (with the reader's JMdict list: no reading the dictionary gives the spelling,
//      well-formed kana, no loanword or misplaced reading); no fixture decoy in any word's options; the legitimate sound
//      changes kept; nb as the notebook asks; the module's own selfCheck, and its fixture the generator's;
//   2. set k1, five drums: a right answer (clean 1, a chip, four drums), a miss (fb, わかった focused, the right option
//      glowing, Yaoki off the stack), the drum back third from the bottom and the word back after two others, right on
//      it (起 and its chip), another word missed twice (out of the stack, a grey chip; the result's notebook line and the
//      notebook name it when the notebook asks it the same way); the cheer at five in a row;
//   3. the hint, after 8 s at real speed: the meaning in the sub line, never the reading; right after it, not clean;
//   4. the warm-up of the sample plan's day 16 (10 Oct, stamped yesterday): one word of each of its kanji, every one
//      right, the day's はなまる in the result and in app.games;
//   5. the inspector clean in intro, ask, fb, the comeback and result, and in a round of twelve; reduced motion: nothing
//      moving after any tap, Yaoki's face alone changing on a miss; quitting; the console clean throughout.
// Screenshots: check/out/game-daruma-*.png. Prints GAME DARUMA PASS.
// usage: YK_LEVEL=N1 bash run-app.sh game-daruma-n1.js
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const { inspect } = require('./rt-check.js');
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

const ROOT = path.join(__dirname, '..');
const PROJECT = path.join(ROOT, 'yaoki-n1', 'project');
const TODAY = '2026-11-18';
/* the counts of the bank they were taken on (SPEC 3.1's 1,085 / 600 / 777 / 455 were on the bank before Stage A, whose
   kanji data gave far fewer words three wrong readings of their own); a new bank: check them, then put them here */
const COUNTS = { bank: 'bc5ddfb63196', n1: [2741, 16], n2: [2092, 14] };
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } return !!cond; };
const note = (msg) => console.log(msg);
const J = (x) => JSON.stringify(x);
const ready = settled;
const allLogs = [];
const watch = (logs, where) => allLogs.push([where, logs]);
const imp = (f) => import(pathToFileURL(path.join(ROOT, f)).href);
const kanjiOf = (src) => +src.split('.')[src.startsWith('x.') ? 2 : 1];
const problems = (info) => J(info.issues.concat(info.errors)) + (info.unresolved ? ' unresolved' : '');
const pad = (info, where) => { if (info.pad.length) note('PAD WARNING (' + where + ') ' + J(info.pad)); };

/* the app's scripts in Node, as the engine test loads them: the bank, the plan, the engine and the game */
function load() {
  const window = { __ykToday: TODAY };
  const box = { window, location: { search: '', hostname: 'example' }, URLSearchParams, console };
  vm.createContext(box);
  for (const f of ['n1-content.js', 'n1.js', 'audio/clips.js', 'yk-games.js', 'game-daruma-data.js', 'game-daruma.js']) vm.runInContext(fs.readFileSync(path.join(PROJECT, f), 'utf8'), box, { filename: f });
  return window;
}

(async () => {
  // ---------- 1. Node: the data, the rules, the module's own proof ----------
  const lib = await imp('yaoki-n1/tools/games-lib.mjs');
  const mk = await imp('yaoki-n1/tools/games/make-daruma.mjs');
  const { B, N } = lib.loadBank(TODAY);
  const made = mk.build(B, N, lib);
  const data = lib.readData('daruma');
  ok(data && data.v === 1 && data.bank === lib.hashes().bank, 'game-daruma-data.js was made from this n1-content.js');
  ok(data && J(data.n1) === J(made.data.n1) && J(data.n2) === J(made.data.n2), 'game-daruma-data.js is what make-daruma.mjs makes from this bank (run node yaoki-n1/tools/make-games.mjs daruma)');
  const c = made.counts;
  note('counts on this bank: N1 ' + c.n1[4] + ' four-option and ' + c.n1[3] + ' three-option (' + c.n1.out + ' out); N2 ' + c.n2[4] + ' and ' + c.n2[3] + ' (' + c.n2.out + ' out). SPEC 3.1: 1,085 / 600 / 777 / 455, on the bank before Stage A');
  if (data && data.bank === COUNTS.bank) ok(c.n1[4] === COUNTS.n1[0] && c.n1[3] === COUNTS.n1[1] && c.n2[4] === COUNTS.n2[0] && c.n2[3] === COUNTS.n2[1], 'the counts are exactly ' + J(COUNTS) + ', got ' + J(c));
  else ok(false, 'the bank changed (' + (data && data.bank) + '): check the counts ' + J(c) + ' and put them in COUNTS');
  /* every word dealt: the word stays by the rules, its options are distinct, every decoy kept passes the rules again */
  const R = mk.rules(B, lib);
  const fixture = new Set(mk.FIXTURE.map(([w, d]) => w + '\t' + d));
  const bySrc = {};
  let rows = 0;
  let nb = 0;
  for (const [list, pre, key] of [[B.kanji, 'k.', 'n1'], [B.review.kanji, 'x.k.', 'n2']]) {
    for (const [ki, wj, xs, n] of (data && data[key]) || []) {
      const w = list[ki].w[wj];
      const src = pre + ki + '.' + wj;
      const opts = [w.r].concat(xs.map((j) => w.x[j]));
      bySrc[src] = { w: w.w, r: w.r, en: w.en, nb: n, opts };
      rows += 1;
      nb += n;
      const why = R.word(w);
      if (!ok(!why, src + ' ' + w.w + ': the word is out by the rules (' + why + ')')) continue;
      ok(/^[ぁ-ゖ]+$/.test(w.r) && (xs.length === 2 || xs.length === 3) && new Set(opts.map(lib.kata2hira)).size === opts.length, src + ': three or four distinct options, the reading hiragana');
      xs.forEach((j) => {
        const d = w.x[j];
        const no = R.decoy(w, d);
        ok(!no, src + ' ' + w.w + ' ' + d + ': kept, but the rules drop it (' + no + ')');
        ok(!lib.readingsOf(w.w).has(lib.kata2hira(d)), src + ' ' + w.w + ' ' + d + ': a reading JMdict gives the spelling');
        ok(!fixture.has(w.w + '\t' + d), src + ' ' + w.w + ' ' + d + ': a fixture decoy is dealt');
      });
      const q = N.item(src);
      const same = !!q && q.options.length === opts.length && q.options.every((o) => opts.includes(o));
      ok((same ? 1 : 0) === n, src + ': nb ' + n + ', but the notebook asks it ' + (same ? 'the same way' : 'another way'));
    }
  }
  ok(rows === c.n1[4] + c.n1[3] + c.n2[4] + c.n2[3], 'every word counted is in the data');
  note('the data: ' + rows + ' words, ' + nb + ' asked as the notebook asks them');
  /* the fixture's decoys still in the bank are only in words the rules leave out (a reading with katakana) */
  const left = [];
  for (const [list, pre] of [[B.kanji, 'k.'], [B.review.kanji, 'x.k.']]) list.forEach((k, ki) => (k.w || []).forEach((w, wj) => (w.x || []).forEach((d) => { if (fixture.has(w.w + '\t' + d)) left.push(pre + ki + '.' + wj + ' ' + w.w + ' ' + d + ' (' + (R.word(w) || 'stays') + ')'); })));
  ok(left.every((x) => !/\(stays\)$/.test(x)), 'a fixture decoy is in a word that stays: ' + J(left));
  note('fixture decoys still in the bank, never dealt: ' + (left.join(', ') || 'none'));
  /* the misplaced rule keeps the legitimate sound changes; its own example and the others' still drop */
  ok(mk.KEEP.every(([w, d]) => !R.misplaced(w, { 指示: 'しじ', 夫婦: 'ふうふ', 侍従: 'じじゅう' }[w], d)), 'the legitimate sound changes are kept (指示 じじ, 夫婦 ふうぶ, 侍従 じしゅう)');
  ok(R.decoy({ w: '根拠', r: 'こんきょ' }, 'きょんきょ') === 'misplaced' && R.decoy({ w: '国内', r: 'こくない' }, 'こくだい') === 'jmdict' && R.decoy({ w: '象徴', r: 'しょうちょう' }, 'しょうちょうょう') === 'malformed', 'the rules drop 根拠 きょんきょ (misplaced), 国内 こくだい (JMdict), 象徴 しょうちょうょう (malformed)');
  /* the module in Node: its selfCheck on the sample plan, and the fixture it guards */
  const W = load();
  const G = W.ykGames;
  const def = G.def('daruma');
  const demo = W.ykN1.demo();
  ok(def && def.ready && !def.hidden && def.boardH === 264, 'daruma is registered, ready and listed');
  const self = def.selfCheck(G.ctx('daruma', {}, { plan: demo, mistakes: [] }, TODAY));
  ok(Array.isArray(self) && self.length === 0, 'the module\'s selfCheck: ' + J(self.slice(0, 5)));
  ok(J(def.fixture) === J(mk.FIXTURE.map(([w, d]) => [w, d])), 'the module guards the generator\'s fixture');
  /* the sets: twelve of a hundred kanji (ten met words open one) and the N2 kanji; on the sample plan k1 and k2 */
  const sets = G.sets('daruma', { plan: demo, mistakes: [] }, TODAY);
  ok(sets.length === 13 && sets[0].ja === '漢字 1〜100' && sets[11].ja === '漢字 1101〜1113' && sets[12].id === 'n2' && sets[0].open && sets[1].open && !sets[2].open && sets[2].need && sets[2].need.ja === 'あと10語で開きます' && sets[12].open, 'the sets, got ' + J(sets.map((s) => s.id + ':' + s.n + (s.open ? '' : '(' + (s.need && s.need.ja) + ')'))));
  /* the warm-up deck of 10 Oct: one word of each kanji of that day, those the day's quiz did not ask where it can */
  const k16 = demo.days[16].k;
  const asked = new Set(W.ykN1.kanjiQuiz(demo, 16, 8).map((q) => q.src));
  const deck = def.warm(G.ctx('daruma', { mode: 'day', len: 12 }, { plan: demo, mistakes: [] }, TODAY), '2026-10-10');
  ok(deck.length === k16.length && deck.every((x) => k16.includes(kanjiOf(x.src))) && new Set(deck.map((x) => kanjiOf(x.src))).size === deck.length, 'the warm-up deck: one word of each of the day\'s ' + k16.length + ' kanji, got ' + deck.length);
  const others = deck.filter((x) => !asked.has(x.src)).length;
  const could = k16.filter((ki) => (B.kanji[ki].w || []).some((w, wj) => bySrc['k.' + ki + '.' + wj] && !asked.has('k.' + ki + '.' + wj))).length;
  ok(others === could, 'the warm-up takes a word the day\'s quiz did not ask for every kanji that has one: ' + others + ' of ' + could);
  /* the notebook: only a word it asks the same way, with the wrong reading tapped */
  const nbYes = Object.keys(bySrc).find((s) => bySrc[s].nb === 1);
  const nbNo = Object.keys(bySrc).find((s) => bySrc[s].nb === 0);
  const itemOf = (src) => def.items(G.ctx('daruma', { mode: 'mix' }, { plan: demo, mistakes: [] }, TODAY)).concat(def.items(G.ctx('daruma', { mode: 'set', set: 'n2' }, { plan: demo, mistakes: [] }, TODAY))).find((x) => x.src === src);
  const yes = itemOf(nbYes);
  const e1 = yes && def.notebook(yes, bySrc[nbYes].opts[1]);
  ok(e1 && e1.src === nbYes && W.ykN1.item(e1.src).options.includes(e1.wrong), 'notebook(): a word the notebook asks the same way goes to it with the reading tapped');
  const no = nbNo && itemOf(nbNo);
  ok(!nbNo || !no || def.notebook(no, bySrc[nbNo].opts[1]) === null, 'notebook(): a word the notebook asks another way stays on the weak list');
  const sr = def.sr(yes, {}, G.ctx('daruma', {}, { plan: demo }, TODAY));
  ok(sr.startsWith('読み方を選んでください。A word meaning ‘' + bySrc[nbYes].en + '’: kanji ') && !sr.includes(bySrc[nbYes].w) && !sr.includes(bySrc[nbYes].r), 'sr(): the meaning and each kanji\'s own, never the word or its reading, got ' + J(sr));
  note('node: checked');

  const browser = await chromium.launch();

  // ---------- 2. set k1, five drums: right, a miss and its comeback, a word missed twice ----------
  {
    /* at half speed, so the intro is caught as it plays */
    const { page, logs } = await H.openRound(browser, { g: 'daruma', mode: 'set', set: 'k1', len: 5, fast: 0.5 });
    watch(logs, 'k1');
    let s = await H.state(page);
    const iIntro = await inspect(page);
    await page.screenshot({ path: path.join(H.out, 'game-daruma-intro.png') });
    ok(s && s.phase === 'intro', 'the round opens on its intro, got ' + (s && s.phase));
    ok(H.clean(iIntro), 'intro: ' + problems(iIntro));
    pad(iIntro, 'intro');
    s = await H.waitPhase(page, 'ask', 8000);
    await page.evaluate(() => { window.__ykGamesFast = 20; });
    ok(s.id === 'daruma' && s.of === 5 && s.board && s.board.drums === 5 && J(s.board.order) === J([s.src].concat(s.board.order.slice(1))) && s.options.length >= 3 && s.right.length === 1, 'set k1, five drums, the word asked at the bottom, got ' + J({ of: s.of, board: s.board, options: s.options }));
    ok(bySrc[s.src] && s.options.includes(bySrc[s.src].r) && s.options.length === bySrc[s.src].opts.length && s.options[s.right[0]] === bySrc[s.src].r, 'the options are the reading and its kept decoys, got ' + J(s.options));
    let info = await H.snap(page, 'game-daruma-ask');
    ok(H.clean(info), 'ask: ' + problems(info));
    pad(info, 'ask');
    ok(await page.evaluate(() => document.activeElement && document.activeElement.matches('[data-d="head"]')), 'focus is on the question card, which says the item (a second press of the key that answered lands there, not on an answer: C3 K4)');
    await page.evaluate(() => window.ykGames.sound.wake(window.ykGame.owner.app()));
    /* right: clean 1, a 済 chip in the tray, four drums */
    await H.answer(page, true);
    s = await H.waitPhase(page, 'ask');
    ok(s.clean === 1 && s.board.chips === 1 && s.board.drums === 4 && s.board.marks[0] === 'clean', 'a right answer: clean 1, a chip, four drums, got ' + J({ clean: s.clean, board: s.board }));
    /* a miss: fb, わかった focused, the right option glowing, Yaoki off the stack */
    const missed = s.src;
    const iMiss = s.i;
    const rightIdx = s.right[0];
    await H.answer(page, false);
    s = await H.waitPhase(page, 'fb');
    await page.waitForFunction(() => document.activeElement && document.activeElement.matches('[data-yk-got]'), null, { timeout: 2000 }).catch(() => {});
    ok(await page.evaluate(() => document.activeElement && document.activeElement.matches('[data-yk-got]')), 'after a miss the focus moves to わかった');
    /* an option is named by its own text: the reading, then its state in English words (C3 K3), no aria-label */
    const glow = await page.locator('[data-k="choice"]').nth(rightIdx).evaluate((b) => (b.hasAttribute('aria-label') ? '(aria-label) ' : '') + b.textContent);
    ok(glow === bySrc[missed].r + ', the right reading', 'the right option glows, named the right reading, got ' + J(glow));
    const live = (await page.locator('[aria-live]').allTextContents()).join(' ');
    ok(/Not this one/.test(live) && live.includes(bySrc[missed].w + ' is read ' + bySrc[missed].r + ': ') && /It comes back after two more\./.test(live), 'the feedback: Not this one, how it is read and what it means, when it comes back, got ' + J(live));
    ok(s.board.off && s.falls === 1, 'Yaoki falls off the stack, got ' + J({ board: s.board, falls: s.falls }));
    info = await H.snap(page, 'game-daruma-fb');
    ok(H.clean(info), 'fb: ' + problems(info));
    pad(info, 'fb');
    /* わかった: the drum third from the bottom, Yaoki back on top; the word back after two others, as the 4th showing
       from where it was missed */
    s = await H.gotIt(page);
    ok(s.board.order[2] === missed && !s.board.off && s.board.drums === 4, 'after わかった the drum is third from the bottom and Yaoki back on top, got ' + J(s.board));
    for (let k = 0; k < 2; k++) { await H.answer(page, true); s = await H.waitPhase(page, 'ask'); }
    ok(s.src === missed && s.shows === 2 && s.i === iMiss + 3 && s.board.order[0] === missed, 'the word comes back after two others (showing ' + (iMiss + 3) + '), got ' + J({ src: s.src, i: s.i, shows: s.shows }));
    info = await H.snap(page, 'game-daruma-comeback');
    ok(H.clean(info), 'the comeback: ' + problems(info));
    await H.answer(page, true);
    s = await H.waitPhase(page, 'ask');
    ok(s.kiai === 1 && s.board.marks.includes('kiai') && s.board.chips === 4, 'right on its comeback: 起 and its chip, got ' + J({ kiai: s.kiai, board: s.board }));
    /* the last word missed twice: back next, then out of the stack, a grey chip */
    const twice = s.src;
    await H.answer(page, false);
    await H.waitPhase(page, 'fb');
    s = await H.gotIt(page);
    ok(s.src === twice && s.shows === 2, 'the last word missed comes back next, got ' + J({ src: s.src, shows: s.shows }));
    await H.answer(page, false);
    s = await H.waitPhase(page, 'fb');
    await page.waitForTimeout(100);
    s = await H.state(page);
    ok(s.board.drums === 0 && s.board.marks[s.board.marks.length - 1] === 'out' && !s.board.off, 'missed twice: out of the stack, a grey chip, Yaoki only wobbling, got ' + J(s.board));
    const live2 = (await page.locator('[aria-live]').allTextContents()).join(' ');
    /* where the word goes: to the notebook when the notebook asks it the same way (nb), else a later round (p-dk-3) */
    const goes = bySrc[twice].nb === 1 ? /Missed twice, so it goes to your notebook\./ : /Missed twice, so it will come back in a later round\./;
    ok(goes.test(live2) && !/It comes back after/.test(live2), 'missed twice: the line says where the word goes (nb ' + bySrc[twice].nb + '), got ' + J(live2));
    await page.locator('[data-yk-got]:not([disabled])').click();
    s = await H.waitPhase(page, 'result', 6000);
    const sheet = await page.locator('[role="dialog"]').innerText();
    const nbTwice = bySrc[twice].nb === 1;
    ok(nbTwice === sheet.includes('ノートへ ' + bySrc[twice].w) && nbTwice === s.mistakes.includes(twice), 'the result\'s notebook line and the notebook name the word missed twice ' + (nbTwice ? '(the notebook asks it the same way)' : '(only on the weak list)') + ', got ' + J({ mistakes: s.mistakes }));
    ok(s.result && s.result.clean === 3 && s.result.kiai === 1 && /結果 RESULT · だるま落とし · 漢字 1〜100/.test(sheet.replace(/\s+/g, ' ')), 'the result: 3 of 5 right first time, 起 1, the set named, got ' + J({ clean: s.result && s.result.clean }));
    info = await H.snap(page, 'game-daruma-result');
    ok(H.clean(info), 'result: ' + problems(info));
    pad(info, 'result');
    await page.close();
    note('set k1: checked');
  }

  // ---------- 3. the hint, after 8 s at real speed ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'daruma', mode: 'set', set: 'k2', len: 5, fast: 0 });
    watch(logs, 'hint');
    let s = await H.waitPhase(page, 'ask', 8000);
    const word = bySrc[s.src];
    const hintBtn = page.locator('[data-d="side"] button:has-text("Hint")');
    await page.waitForTimeout(7000);
    ok(await hintBtn.count() === 0, 'no ヒント before 8 s');
    await hintBtn.waitFor({ timeout: 3000 }).catch(() => {});
    ok(await hintBtn.count() === 1, 'the ヒント button shows after 8 s');
    await hintBtn.click();
    await page.waitForTimeout(150);
    const head = await page.locator('[data-d="head"]').innerText();
    ok(head.includes(word.en) && !head.includes(word.r), 'ヒント: the meaning in the sub line, not the reading, got ' + J(head));
    const info = await H.snap(page, 'game-daruma-hint');
    ok(H.clean(info), 'the hint: ' + problems(info));
    await ready(page);
    await H.answer(page, true);
    s = await H.waitPhase(page, ['ask', 'end', 'result']);
    ok(s.clean === 0 && s.run === 0 && s.board.marks[0] === 'ok', 'right after the hint: not clean, a plain 済 chip, got ' + J({ clean: s.clean, marks: s.board.marks }));
    /* a quick answer, the moment the next word is asked (its ring still pulsing): the mallet's strike still plays out
       (the board's decorations are not Round's to snap), so its カーン！ comes after the swing and the hit-stop */
    await page.evaluate(() => window.ykGames.sound.wake(window.ykGame.owner.app()));
    const quick = await page.evaluate(async (k) => {
      /* as soon as an answer counts (Round ignores a press in an item's first moments, C3 K4) */
      for (let n = 0; n < 200 && !window.ykGame.state().ready; n++) await new Promise((r) => setTimeout(r, 5));
      const t0 = performance.now();
      document.querySelectorAll('[data-k="choice"]')[k].click();
      let at = -1;
      while (performance.now() - t0 < 1500 && at < 0) {
        await new Promise((r) => requestAnimationFrame(r));
        if ([...document.querySelectorAll('div[aria-hidden="true"][lang="ja"]')].some((d) => /カーン！/.test(d.textContent))) at = performance.now() - t0;
      }
      return at;
    }, s.right[0]);
    ok(s.phase === 'ask' && quick >= 150, 'a quick answer still gets the strike: カーン！ ' + Math.round(quick) + ' ms after the tap (at least 150)');
    await page.close();
    note('the hint and a quick answer: checked');
  }

  // ---------- 4. the warm-up of 10 Oct, stamped yesterday: every word right, the day's はなまる ----------
  {
    const games = { stamped: { '2026-10-10': '2026-11-17' } };
    const { page, logs } = await H.openRound(browser, { g: 'daruma', mode: 'day', day: '2026-10-10', games, prep: (p) => p.addInitScript(() => { window.__ykYaokiActs = []; }) });
    watch(logs, 'warm-up');
    let s = await H.waitPhase(page, 'ask', 8000);
    const k16 = demo.days[16].k;
    const seen = [];
    let cheers = 0;
    while (s.phase === 'ask') {
      seen.push(s.src);
      await H.answer(page, true);
      s = await H.waitPhase(page, ['ask', 'result'], 8000);
      if (seen.length === 5) cheers = await page.evaluate(() => (window.__ykYaokiActs || []).filter((a) => a.act === 'cheer').length);
    }
    ok(seen.length === 8 && seen.every((x) => k16.includes(kanjiOf(x))) && new Set(seen.map(kanjiOf)).size === 8, 'the warm-up deals the day\'s kanji, a word each, got ' + J(seen));
    ok(cheers === 1, 'five in a row: Yaoki cheers, got ' + cheers);
    const sheet = (await page.locator('[role="dialog"]').innerText()).replace(/\s+/g, ' ');
    // the day planned for 10 Oct was stamped on 17 Nov, so it is named by its place on the path, as the hub names it (p-hub-6)
    ok(sheet.includes('第3週・3日目に はなまる！') && s.result && s.result.tier === 0 && s.result.day && s.result.day.hana, 'the result says the day\'s はなまる, got ' + J(s.result && s.result.day));
    ok(s.games && s.games.hana && s.games.hana['2026-10-10'] === 1, 'app.games.hana[2026-10-10] is 1, got ' + J(s.games && s.games.hana));
    const info = await H.snap(page, 'game-daruma-warm');
    ok(H.clean(info), 'the warm-up result: ' + problems(info));
    await page.close();
    note('the warm-up: checked');
  }

  // ---------- 5. reduced motion; a round of twelve; quitting ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'daruma', mode: 'set', set: 'k1', len: 5, reduced: true, fast: 0 });
    watch(logs, 'reduced');
    let s = await H.waitPhase(page, 'ask', 8000);
    ok(s.board.drums === 5, 'reduced motion: the drums are simply there');
    const faces = [];
    let n = 0;
    for (let k = 0; k < 14; k++) {
      s = await H.waitPhase(page, ['ask', 'fb', 'result']);
      if (s.phase === 'result') break;
      if (s.phase === 'fb') {
        await H.gotIt(page);
        await page.waitForTimeout(60);
        ok(await H.noLongAnimations(page), 'reduced motion: after わかった nothing moves, got ' + J(await H.longAnimations(page)));
        continue;
      }
      const right = n++ !== 1;
      const before = s.board;
      await ready(page);
      await H.answer(page, right);
      await page.waitForTimeout(60);
      ok(await H.noLongAnimations(page), 'reduced motion: after a tap nothing moves for longer than 1 ms, got ' + J(await H.longAnimations(page)));
      if (right) {
        const after = (await H.state(page)).board;
        ok(after.drums === before.drums - 1 && after.chips === before.chips + 1, 'reduced motion: the drum gone and its chip in the tray at once');
      } else {
        const st = await H.state(page);
        faces.push(st.yaoki);
        ok(!st.board.off, 'reduced motion: Yaoki stays on the stack');
        const info = await H.snap(page, 'game-daruma-reduced-fb');
        ok(H.clean(info), 'reduced motion, fb: ' + problems(info));
        await page.waitForTimeout(700);
        faces.push((await H.state(page)).yaoki);
      }
    }
    s = await H.waitPhase(page, 'result');
    ok(faces.length === 2 && faces.every((f) => f === 'dizzy' || f === 'firm'), 'reduced motion: Yaoki\'s face changes on a miss (dizzy, then firm), got ' + J(faces));
    await page.waitForTimeout(60);
    ok(await H.noLongAnimations(page), 'reduced motion: the result arrives at rest, got ' + J(await H.longAnimations(page)));
    await page.close();
    note('reduced motion: checked');
  }
  {
    const { page, logs } = await H.openRound(browser, { g: 'daruma', mode: 'mix', len: 12 });
    watch(logs, 'twelve');
    const s = await H.waitPhase(page, 'ask', 8000);
    ok(s.of === 12 && s.board.drums === 12, 'a round of twelve: twelve drums, got ' + J(s.board && s.board.drums));
    const info = await H.snap(page, 'game-daruma-twelve');
    ok(H.clean(info), 'a round of twelve: ' + problems(info));
    pad(info, 'twelve');
    /* quitting: the sheet, back to the games, nothing but the weak list kept */
    await page.locator('button[aria-label="Quit the round"]').click();
    await page.locator('[role="dialog"][aria-label="Quit the round?"]').waitFor({ timeout: 2000 });
    const q = await H.snap(page, 'game-daruma-quit');
    ok(H.clean(q), 'the quit sheet: ' + problems(q));
    await page.locator('[role="dialog"] a:has-text("Quit")').click();
    await page.waitForTimeout(400);
    const sh = await H.shell(page);
    ok(await page.locator('[data-yk-hub]').count() === 1 && sh && sh.games && sh.games.plays === 0, 'quitting goes back to the games and counts no round, got ' + J(sh && sh.games && { plays: sh.games.plays }));
    await page.close();
    note('twelve and quitting: checked');
  }

  // ---------- the console, throughout ----------
  for (const [where, logs] of allLogs) ok(!logs.length, 'console problems (' + where + '): ' + J(logs.slice(0, 4)));
  await browser.close();
  console.log(fails ? 'GAME DARUMA: ' + fails + ' problem(s)' : 'GAME DARUMA PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
