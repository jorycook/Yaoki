// The fixes to Round and the five game modules after the play-tests (C3, package fr), each proved in the N1 app build:
//   A. the question card (p-a11y-2, p-a11y-6, p-dk-9, p-a11y-8): focus goes to the card, which says the place in the
//      round and the prompt once, in its languages (K3); ヒント is announced when its button shows and never when it does
//      not (はんこ; 聞きかるた before its read), said once when used, and the focus goes on to an option (p-dk-8,
//      p-a11y-4); the effects button is not a speaker (p-ka-12);
//   B. a second press never answers the next item (K4: p-a11y-2, p-hub-5, p-dk-2): two Enters after an answer and after
//      わかった (whose focus goes straight to the next card), a tap as an item appears, 貝あわせ's quick tap during the
//      slide-in keeping its hold, and a double tap on つづける pressing nothing under it;
//   C. languages (K3: p-a11y-1, p-dk-10, p-ka-5): in each game after a miss, no Japanese read in English and no English
//      in Japanese, option names from their own text with the state in English words, no aria-label;
//   D. the quit sheet is modal (K7: p-a11y-3, p-a11y-4): focus in, Tab kept, the round behind inert and deaf to taps,
//      Escape and つづける give the focus back to ✕; Back falls back to the hub (K6: p-hub-10);
//   E. the result sheet (p-dk-6, p-hi-7, p-dk-7, p-hub-8, p-hub-13, p-dk-14, K1): two-digit scores fit, このラウンド opens
//      in view, Tab stays in the sheet, no best of 0, the buttons' labels each on their own lines, no 苦手を練習 after a
//      weak round, the no-sound line;
//   F. 飛び石 (p-hi-1, p-hi-8, p-hi-9): the hint said once, the line after a slip is the sentence as it now stands, a
//      long explanation keeps its comeback line in view with わたる gone and a fade when it scrolls; Right as the verdict;
//   G. leaving mid-round keeps the weak spots (K5: p-ka-6, p-dk-11, p-hi-6);
//   H. 聞きかるた (p-ka-2, p-ka-3, p-ka-4, p-ka-7, p-ka-11, p-ka-14): effects after a quick take, a failed clip as text
//      at once (offline: not on the phone yet), focus on きく, a read held under the quit sheet and one cut off free
//      again, muted cards, a replay that says it costs the hint;
//   N. in Node: one need pattern and set names (K2: p-hub-11, p-hi-9), the gate and needMore (p-hub-7, p-hi-3), はんこ's
//      whys (p-hi-5, p-hi-10), 飛び石's (p-hi-1), Daruma's sizes (p-dk-15) and its notebook line (p-dk-3).
// The console stays clean throughout. Prints FIX ROUND PASS.
// usage: YK_LEVEL=N1 bash run-app.sh fix-round-n1.js
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { chromium } = require('playwright');
const H = require('./games-helpers.js');

const TODAY = '2026-11-18';
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } return !!cond; };
const note = (msg) => console.log(msg);
const J = (x) => JSON.stringify(x);
const allLogs = [];
const watch = (logs, where) => allLogs.push([where, logs]);
const P = path.join(__dirname, '..', 'yaoki-n1', 'project');

/* the bank, the engine and the five games, in Node */
function load() {
  const window = { __ykToday: TODAY };
  const box = { window, location: { search: '', hostname: 'example' }, URLSearchParams, console };
  vm.createContext(box);
  const files = ['n1-content.js', 'n1.js', 'audio/clips.js', 'yk-games.js'];
  for (const g of ['daruma', 'hanko', 'ishi', 'karuta', 'kai']) files.push('game-' + g + '-data.js', 'game-' + g + '.js');
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(P, f), 'utf8'), box, { filename: f });
  return window;
}

/* the round takes a tap now (asked, settled, no sheet) */
const ready = (page, timeout = 6000) => page.waitForFunction(() => window.ykGame && window.ykGame.state().ready, null, { timeout, polling: 10 });
const focusOf = (page) => page.evaluate(() => {
  const a = document.activeElement;
  if (!a || a === document.body) return 'BODY';
  if (a.matches('[data-d="head"]')) return 'card';
  if (a.matches('[data-yk-got]')) return 'got';
  if (a.matches('[data-k="choice"]')) return 'choice:' + [...document.querySelectorAll('[data-k="choice"]')].indexOf(a);
  if (a.matches('[data-k="play"]')) return 'play';
  if (a.matches('[data-yk-hint]')) return 'hint';
  if (a.closest('[data-yk-sheet="quit"]')) return 'quit:' + (a.getAttribute('data-k') || a.tagName);
  if (a.closest('[data-yk-sheet="result"]')) return 'result:' + (a.getAttribute('data-k') || a.getAttribute('data-yk-list') && 'list' || a.tagName);
  if (a.matches('[data-d="bar"] [data-k="close"]')) return 'x';
  return a.tagName + ':' + (a.getAttribute('aria-label') || a.textContent.slice(0, 12));
});
/* every text a screen reader meets in the round (aria-hidden parts left out), with the language it is read in: Japanese
   read in English, or English words read in Japanese, are reported (K3) */
const langIssues = (page) => page.evaluate(() => {
  const root = document.querySelector('[data-yk-game]');
  const out = [];
  const JA = /[぀-ヿ㐀-鿿]/;
  const walk = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 1) { if (c.getAttribute('aria-hidden') === 'true' || c.tagName === 'svg' || c.tagName === 'STYLE') continue; walk(c); continue; }
      if (c.nodeType !== 3 || !c.textContent.trim()) continue;
      const el = c.parentElement.closest('[lang]');
      const lang = el ? el.getAttribute('lang') : 'en';
      const t = c.textContent;
      if (JA.test(t) && lang !== 'ja') out.push('ja in ' + lang + ': ' + t.slice(0, 40));
      if (/[A-Za-z]{2,}/.test(t) && lang === 'ja' && !/^[A-Z0-9]{1,3}$/.test(t.trim())) out.push('en in ja: ' + t.slice(0, 40));
    }
  };
  if (root) walk(root);
  document.querySelectorAll('[data-yk-game] [aria-label]').forEach((e) => { if (JA.test(e.getAttribute('aria-label')) && !(e.closest('[lang]') || {}).lang) out.push('ja in an aria-label: ' + e.getAttribute('aria-label').slice(0, 40)); });
  return out;
});
const sayOf = (page, which) => page.evaluate((w) => { const e = document.querySelector('[data-yk-say="' + w + '"]'); return e ? e.textContent : null; }, which);
const press = (page, key) => page.keyboard.press(key);

(async () => {
  const W = load();
  const G = W.ykGames;
  const N = W.ykN1;
  const browser = await chromium.launch();

  // ---------- N. in Node ----------
  {
    const app = { plan: N.demo(), mistakes: [], games: null };
    const want = { daruma: ['語', 'word'], hanko: ['問', 'question'], ishi: ['文', 'sentence'], kai: ['組', 'word pair'], karuta: ['語', 'word'] };
    for (const id of Object.keys(want)) {
      const def = G.def(id);
      const [c, w] = want[id];
      const one = def.need(1, {});
      const four = def.need(4, {});
      ok(one.ja === 'あと1' + c + 'で開きます' && one.en === '1 more ' + w + ' to meet' && four.ja === 'あと4' + c + 'で開きます' && four.en === '4 more ' + w + 's to meet', id + ': the need line follows the one pattern (K2, p-hub-11), got ' + J([one, four]));
    }
    const rl = G.def('karuta').need(2, { lines: true });
    ok(rl.ja === 'あと2問で開きます' && rl.en === '2 more questions to meet', 'karuta replies: 問 and questions, the same unit in both languages, got ' + J(rl));
    /* set names: a unit by its topic (the number in the English line), the earlier levels as 復習 */
    const u1 = N.units[0];
    for (const id of ['hanko', 'ishi', 'kai', 'karuta']) {
      const c = G.ctx(id, { stage: id === 'karuta' ? 'word' : '' }, app, TODAY);
      const s = G.def(id).sets(c);
      ok(s[0].id === 'u1' && s[0].ja === u1.ja && s[0].en === 'Unit 1: ' + u1.en, id + ': unit sets are named by their topic, got ' + J(s[0]));
      const rv = s.filter((x) => x.id === 'rv')[0];
      if (rv) ok(rv.ja === '復習 N2・N3' && rv.en === 'Review: N2 and N3', id + ': the review set, got ' + J(rv));
      if (id !== 'karuta') ok(s.filter((x) => x.id !== 'rv').every((x) => x.needMore && /^あと1.で開きます$/.test(x.needMore.ja) && / to meet$/.test(x.needMore.en)), id + ': each unit says what one more step brings (needMore)');
    }
    const dk = G.def('daruma').sets(G.ctx('daruma', {}, app, TODAY));
    ok(dk[0].ja === '漢字 1〜100' && dk[dk.length - 1].ja === '復習 N2漢字' && dk[dk.length - 1].en === 'Review: N2 kanji', 'daruma: its kanji sets and 復習 N2漢字, got ' + J([dk[0], dk[dk.length - 1]]));
    /* the gate: 聞きかるた's six readings counted down as words are met (p-hub-7) */
    const fresh = { plan: { days: [], past: { w: [], k: [], g: [], l: [] } }, mistakes: [] };
    const k0 = G.def('karuta').sets(G.ctx('karuta', { stage: 'word' }, fresh, TODAY));
    const B = N.words;
    const seen = {};
    const five = [];
    for (let wi = 0; wi < B.length && five.length < 5; wi++) { const v = N.wordAt(N.lessons[B[wi].li], B[wi].i); const h = G.hira(v && v.r); if (h && !seen[h]) { seen[h] = 1; five.push(wi); } }
    const k5 = G.def('karuta').sets(G.ctx('karuta', { stage: 'word' }, { plan: { days: [], past: { w: five, k: [], g: [], l: [] } }, mistakes: [] }, TODAY));
    const kr = G.def('karuta').sets(G.ctx('karuta', { stage: 'reply' }, fresh, TODAY));
    ok(k0[0].gate === 6 && k5[0].gate === 1 && k5.every((x) => x.gate === 1) && !kr[0].gate, 'karuta: the gate of six readings counts down (6, then 1 with five met), none for replies, got ' + J([k0[0].gate, k5[0].gate, kr[0].gate]));
    /* 聞きかるた: a read shown as text (its clip failed, or offline) is free to try again: the text already says what the
       clip would, and きく's name then promises no more (p-ka-14) */
    const kc = G.ctx('karuta', { stage: 'word' }, app, TODAY);
    const kit = G.def('karuta').items(kc)[0];
    const kp = G.def('karuta').play(kit, { text: true, nosound: true, reads: 1, playing: false, owed: false, outcome: '' }, Object.assign({}, kc, { sh: null }));
    ok(kp && kp.hint === false, 'karuta: trying a read shown as text again is no hint, got ' + J(kp));
    /* はんこ: the right answer's line short for a course sentence (p-hi-5); lower case after a named form (p-hi-10) */
    const hc = G.ctx('hanko', { mode: 'mix' }, app, TODAY);
    const hitems = G.def('hanko').items(hc);
    const course = hitems.filter((x) => x.from === 'course')[0];
    const cv = G.def('hanko').view(course, { picked: 0, outcome: 'right', order: [0, 1, 2, 3] }, hc);
    ok(cv.feedback && cv.feedback.why === '', 'hanko: a course sentence answered right shows no long why (p-hi-5), got ' + J(cv.feedback));
    const mv = G.def('hanko').view(course, { picked: 0, outcome: 'miss', order: [course.answer % 4, 1, 2, 3] }, hc);
    ok(mv.feedback && mv.feedback.why.length > 100, 'hanko: the whole why is kept for a miss');
    let caps = 0;
    let lowered = 0;
    hitems.forEach((x) => {
      if (x.from !== 'drill' && x.from !== 'compare') return;
      const k = x.answer - 1;
      const v = G.def('hanko').view(x, { picked: 0, outcome: 'right', order: [k].concat([0, 1, 2, 3].filter((i) => i !== k && i < x.options.length)) }, hc);
      const why = v.feedback.why;
      const right = x.options[k];
      if (why.indexOf(right + ': ') === 0) { const c = why.charAt(right.length + 2); if (/[A-Z]/.test(c) && !/^I\b/.test(why.slice(right.length + 2))) caps += 1; else lowered += 1; }
    });
    ok(caps === 0 && lowered > 10, 'hanko: no capital after "form: " (p-hi-10), got ' + caps + ' capitals, ' + lowered + ' lower');
    /* 飛び石: the miss's why without the order the slots show (p-hi-1) */
    const ic = G.ctx('ishi', { mode: 'mix' }, app, TODAY);
    const iit = G.def('ishi').items(ic);
    let lead = 0;
    iit.forEach((x) => { const v = G.def('ishi').view(x, Object.assign(G.def('ishi').begin(x, ic, null), { outcome: 'miss', slots: [0, 1, 2, 3], locked: 4 }), ic); if (v.feedback.why.indexOf(x.tiles.join(', ') + '. ') === 0) lead += 1; });
    ok(lead === 0, '飛び石: no miss explanation opens with the tile order, got ' + lead);
    const rv1 = G.def('ishi').view(iit[0], Object.assign(G.def('ishi').begin(iit[0], ic, null), { outcome: 'right', locked: 4 }), ic);
    ok(/^Right · ★ /.test(rv1.feedback.en), '飛び石: the verdict says Right, as the other games (p-hi-9), got ' + J(rv1.feedback.en));
    /* Daruma: one size for all four readings, never under 16 px (p-dk-15); the comeback line says where the word goes (p-dk-3) */
    const dc = G.ctx('daruma', { mode: 'mix' }, Object.assign({}, app, { plan: Object.assign({}, app.plan, { past: { k: N.kanji.map((x, i) => i), w: [], g: [], l: [] } }) }), TODAY);
    const dit = G.def('daruma').items(dc).filter((x) => x.src === 'k.964.2' || x.src === 'k.524.1');
    ok(dit.length === 2, 'daruma: the long readings to look at are dealt, got ' + dit.length);
    dit.forEach((x) => {
      const v = G.def('daruma').view(x, G.def('daruma').begin(x, dc, null), dc);
      const sizes = v.options.map((o) => o.size);
      ok(new Set(sizes).size === 1 && sizes[0] >= 16, 'daruma ' + x.src + ': one size for its readings, 16 px at least, got ' + J(sizes));
    });
    const nbw = G.def('daruma').items(dc).filter((x) => x.nb === 1)[0];
    const st2 = Object.assign(G.def('daruma').begin(nbw, dc, { shows: 2 }), { picked: 0, outcome: 'miss', shows: 2 });
    st2.picked = st2.order.indexOf(1);
    ok(/Missed twice, so it goes to your notebook\.$/.test(G.def('daruma').view(nbw, st2, dc).feedback.why), 'daruma: a word the notebook asks, missed twice, is said to go to the notebook (p-dk-3)');
    note('node: checked');
  }

  // ---------- A. the question card, ヒント, the effects button ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'daruma', mode: 'set', set: 'k1', len: 5 });
    watch(logs, 'card');
    let s = await H.waitPhase(page, 'ask');
    await ready(page);
    ok(await focusOf(page) === 'card', 'ask: the focus is on the question card, not on an answer (p-a11y-2), got ' + await focusOf(page));
    const card = await page.evaluate(() => document.querySelector('[data-d="head"]').textContent);
    ok(card.indexOf('Question 1 of 5.') >= 0, 'the card tells a screen reader the place in the round (p-a11y-6), got ' + J(card.slice(0, 60)));
    const prompt = await sayOf(page, 'card');
    const live0 = await sayOf(page, 'live');
    ok(prompt && /^読み方を選んでください。A word meaning/.test(prompt) && live0.indexOf(prompt) < 0, 'the prompt is in the reading order once (p-dk-9), got ' + J({ prompt: prompt && prompt.slice(0, 30), live: live0 }));
    const ja = await page.evaluate(() => [...document.querySelectorAll('[data-yk-say="card"] [lang="ja"]')].map((e) => e.textContent));
    ok(ja[0] === '読み方を選んでください。' && ja.length >= 2, 'the prompt\'s Japanese runs carry lang="ja" (p-dk-10), got ' + J(ja));
    ok(await page.evaluate(() => [...document.querySelectorAll('[data-k="choice"]')].every((b) => !b.hasAttribute('aria-label'))), 'the options are named by their own text (no aria-label)');
    const icon = await page.evaluate(() => { const b = document.querySelector('button[aria-label="Effects on/off"]'); return { circles: b.querySelectorAll('circle').length, paths: b.querySelectorAll('path').length }; });
    ok(icon.circles === 2, 'the effects button draws notes, not a speaker (p-ka-12), got ' + J(icon));
    // the hint offered is said (8 s, 0.4 s here)
    await page.waitForSelector('[data-yk-hint]', { timeout: 4000 });
    ok(/A hint is ready/.test(await sayOf(page, 'live')), 'the live line says a hint is ready when ヒント appears (p-a11y-6), got ' + J(await sayOf(page, 'live')));
    ok((await langIssues(page)).length === 0, 'ask: no text read in the wrong language: ' + J(await langIssues(page)));
    // ヒント by keyboard (at real speed from here, so the guard has its real length): said once, the focus on to the
    // first option, and an Enter at once answers nothing
    await page.evaluate(() => { window.__ykGamesFast = 1; });
    await page.locator('[data-yk-hint]').focus();
    await press(page, 'Enter');
    await page.waitForTimeout(30);
    ok((await focusOf(page)).indexOf('choice:') === 0, 'after ヒント the focus goes on to an option, not the page (p-dk-8), got ' + await focusOf(page));
    const hintLive = await page.evaluate(() => { const r = document.querySelector('[data-d="side"] [aria-live]'); return { all: r.textContent, hidden: document.querySelector('[data-yk-say="live"]').textContent }; });
    ok(hintLive.hidden === '' && (hintLive.all.match(/It means/g) || []).length === 1, 'the hint is said once: the visible line, no hidden copy (p-dk-9, p-a11y-8), got ' + J(hintLive));
    const i0 = (await H.state(page)).i;
    await press(page, 'Enter');
    await page.waitForTimeout(5);
    s = await H.state(page);
    ok(s.phase === 'ask' && s.i === i0 && s.falls === 0 && s.clean === 0, 'an Enter right after ヒント (a double press) answers nothing, got ' + J({ phase: s.phase, i: s.i, falls: s.falls }));
    await page.evaluate(() => { window.__ykGamesFast = 20; });
    await page.close();
    note('card: checked');
  }
  {
    /* はんこ offers no ヒント: past the hint's time nothing says one is ready (the live line follows the button, p-a11y-6) */
    const { page, logs } = await H.openRound(browser, { g: 'hanko', mode: 'set', set: 'u3', len: 5 });
    watch(logs, 'hanko hint');
    await H.waitPhase(page, 'ask');
    await ready(page);
    await page.waitForTimeout(900);
    ok(!(await page.$('[data-yk-hint]')) && !/hint is ready/.test(await sayOf(page, 'live')), 'はんこ: no ヒント, and nothing says a hint is ready (p-a11y-6), got ' + J(await sayOf(page, 'live')));
    await page.close();
  }

  // ---------- B. a second press never answers the next item (real speed) ----------
  for (const g of ['daruma', 'hanko']) {
    const { page, logs } = await H.openRound(browser, { g, mode: 'set', set: g === 'daruma' ? 'k1' : 'rv', len: 8, fast: 1 });
    watch(logs, 'double ' + g);
    let s = await H.waitPhase(page, 'ask', 8000);
    await ready(page);
    // the right option by keyboard, then Enter again 0.3 s and 0.9 s later
    await page.locator('[data-k="choice"]').nth(s.right[0]).focus();
    await press(page, 'Enter');
    await page.waitForTimeout(300);
    await press(page, 'Enter');
    await page.waitForTimeout(600);
    await press(page, 'Enter');
    await page.waitForTimeout(150);
    s = await H.state(page);
    ok(s.i === 2 && s.clean === 1 && s.falls === 0 && s.phase === 'ask', g + ': two more Enters after a right answer (at 0.3 s and 0.9 s) leave the next item unanswered (p-a11y-2), got ' + J({ i: s.i, clean: s.clean, falls: s.falls, phase: s.phase }));
    ok(await focusOf(page) === 'card', g + ': the next item\'s focus is its card, got ' + await focusOf(page));
    // a miss, わかった by keyboard, Enter again 0.3 s later
    await ready(page);
    const wrong = s.options.findIndex((o, k) => s.right.indexOf(k) < 0);
    await page.locator('[data-k="choice"]').nth(wrong).focus();
    await press(page, 'Enter');
    await H.waitPhase(page, 'fb');
    ok((await focusOf(page)).indexOf('choice:') === 0 || await focusOf(page) === 'got', g + ': after a miss the focus stays on the option until わかった takes it, never the page, got ' + await focusOf(page));
    await page.waitForFunction(() => document.activeElement && document.activeElement.matches('[data-yk-got]'), null, { timeout: 3000 }).catch(() => {});
    /* every place the focus goes from here on: after わかった it goes straight to the next card, never first to an option
       (a screen reader would start to read it) */
    await page.evaluate(() => { window.__fi = []; if (!window.__fiOn) { window.__fiOn = 1; document.addEventListener('focusin', (e) => window.__fi.push(e.target.matches('[data-k="choice"]') ? 'choice' : e.target.matches('[data-d="head"]') ? 'card' : e.target.matches('[data-yk-got]') ? 'got' : e.target.tagName), true); } });
    await press(page, 'Enter');
    await page.waitForTimeout(300);
    await press(page, 'Enter');
    await page.waitForTimeout(150);
    s = await H.waitPhase(page, 'ask', 4000);
    await page.waitForTimeout(100);
    s = await H.state(page);
    ok(s.i === 3 && s.falls === 1 && s.phase === 'ask', g + ': an Enter 0.3 s after わかった answers nothing (p-a11y-2), got ' + J({ i: s.i, falls: s.falls, phase: s.phase }));
    const moves = await page.evaluate(() => window.__fi.slice());
    ok(moves.length > 0 && moves.indexOf('choice') < 0 && moves[moves.length - 1] === 'card', g + ': after わかった the focus goes straight to the next card, never stopping on an option, got ' + J(moves));
    // a tap the moment the next item shows is not an answer; one a moment later is
    await ready(page);
    const before = await page.evaluate(async (k) => {
      const s0 = window.ykGame.state();
      document.querySelectorAll('[data-k="choice"]')[k].click();
      while (window.ykGame.state().i === s0.i) await new Promise((r) => setTimeout(r, 4));
      while (window.ykGame.state().phase !== 'ask') await new Promise((r) => setTimeout(r, 4));
      const s1 = window.ykGame.state();
      document.querySelectorAll('[data-k="choice"]')[s1.right[0]].click();
      await new Promise((r) => setTimeout(r, 30));
      return { i: s1.i, after: window.ykGame.state() };
    }, (await H.state(page)).right[0]);
    ok(before.after.i === before.i && before.after.phase === 'ask' && before.after.clean === s.clean + 1, g + ': a tap as the next item appears does not answer it (C3 K4), got ' + J({ i: before.i, now: before.after.i, phase: before.after.phase }));
    await ready(page);
    await page.locator('[data-k="choice"]').nth((await H.state(page)).right[0]).click();
    s = await H.waitPhase(page, ['busy', 'ask']);
    ok(s.clean === before.after.clean + 1, g + ': once settled, a tap answers, got ' + J({ clean: s.clean }));
    await page.close();
  }
  {
    /* 貝あわせ: the right shell tapped during the slide-in keeps its 0.8 s hold; a double tap's second tap answers nothing */
    const { page, logs } = await H.openRound(browser, { g: 'kai', mode: 'set', set: 'u1', len: 5, fast: 1 });
    watch(logs, 'kai slide-in');
    let s = await H.waitPhase(page, 'ask', 8000);
    await ready(page);
    await page.locator('[data-k="choice"]').nth(s.right[0]).click();
    s = await H.waitPhase(page, 'ask', 8000);
    const r1 = await page.evaluate(async () => {
      const s0 = window.ykGame.state();
      while (!window.ykGame.state().ready) await new Promise((r) => setTimeout(r, 4));
      await new Promise((r) => setTimeout(r, 20));
      const k = window.ykGame.state().right[0];
      const busy0 = window.ykGame.owner.motion.busy();
      const anims = document.getAnimations().filter((a) => a.playState === 'running').length;
      const t0 = performance.now();
      document.querySelectorAll('[data-k="choice"]')[k].click();
      while (window.ykGame.state().phase === 'busy' && performance.now() - t0 < 2000) await new Promise((r) => setTimeout(r, 5));
      return { i: s0.i, held: Math.round(performance.now() - t0), roundBusy: busy0, sliding: anims };
    });
    ok(r1.held >= 650, '貝あわせ: a right shell tapped while the next read slides in keeps its hold (p-dk-2), held ' + r1.held + ' ms, ' + J(r1));
    note('  貝あわせ: a right shell tapped as the shells slide in: held ' + r1.held + ' ms (' + r1.sliding + ' animations running at the tap)');
    await ready(page);
    s = await H.state(page);
    const r2 = await page.evaluate(async (k) => {
      const s0 = window.ykGame.state();
      const b = document.querySelectorAll('[data-k="choice"]');
      b[k].click();
      await new Promise((r) => setTimeout(r, 120));
      const at = document.querySelectorAll('[data-k="choice"]')[k];
      at.click();
      /* the second press (a click with no place, as a key gives: a finger's second tap is stopped by the Shell) ends the
         hold: the next read is asked, and stays unanswered */
      const t1 = performance.now();
      while (window.ykGame.state().phase === 'busy' && performance.now() - t1 < 1000) await new Promise((r) => setTimeout(r, 5));
      await new Promise((r) => setTimeout(r, 60));
      return { from: s0.i, now: window.ykGame.state(), ended: Math.round(performance.now() - t1) };
    }, s.right[0]);
    ok(r2.now.falls === 0 && r2.now.i === r2.from + 1 && r2.now.phase === 'ask', '貝あわせ: a quick second press only ends the motion, never answers the next read (p-dk-2), got ' + J({ from: r2.from, i: r2.now.i, falls: r2.now.falls, phase: r2.now.phase }));
    await page.close();
    note('double press: checked');
  }

  // ---------- C. languages in every game after a miss ----------
  for (const [g, set] of [['daruma', 'k1'], ['hanko', 'u1'], ['kai', 'u1'], ['karuta', 'u2'], ['ishi', 'rv']]) {
    const { page, logs } = await H.openRound(browser, { g, mode: 'set', set, len: 5, nosound: g === 'karuta' });
    watch(logs, 'lang ' + g);
    let s = await H.waitPhase(page, 'ask');
    if (g === 'karuta') await page.waitForFunction(() => document.querySelector('[data-k="choice"]:not([disabled])'), null, { timeout: 8000 });
    await ready(page);
    ok((await langIssues(page)).length === 0, g + ' ask: every run in its own language: ' + J(await langIssues(page)));
    if (g === 'ishi') {
      for (let pass = 0; pass < 2; pass++) {
        await ready(page);
        s = await H.state(page);
        for (const k of [s.right[1], s.right[0], s.right[2], s.right[3]]) { const b = page.locator('[data-k="choice"]').nth(k); if (!(await b.isDisabled())) await b.click(); }
        await page.locator('button[data-k="go"]:not([data-yk-got])').click();
        await page.waitForTimeout(150);
      }
    } else {
      for (let t = 0; t < 2; t++) {
        s = await H.state(page);
        if (s.phase !== 'ask') break;
        await ready(page);
        const k = await page.evaluate((r) => [...document.querySelectorAll('[data-k="choice"]')].findIndex((b, i) => !b.disabled && r.indexOf(i) < 0), s.right);
        await page.locator('[data-k="choice"]').nth(k).click();
        await page.waitForTimeout(120);
      }
    }
    s = await H.waitPhase(page, 'fb');
    await page.waitForTimeout(350);
    const issues = await langIssues(page);
    ok(issues.length === 0, g + ' fb: the feedback, the sub line and the option names each in their own language (K3: p-a11y-1, p-ka-5): ' + J(issues));
    const names = await page.evaluate(() => [...document.querySelectorAll('[data-k="choice"]')].map((b) => ({ aria: b.getAttribute('aria-label'), say: (b.querySelector('[data-yk-say="option"]') || {}).textContent || '', lang: (b.querySelector('[data-yk-say="option"]') || { getAttribute: () => '' }).getAttribute('lang') })));
    ok(names.every((n) => n.aria === null) && names.some((n) => (g === 'ishi' ? /goes \d/ : /not this one/).test(n.say)) && names.filter((n) => n.say).every((n) => n.lang === 'en'), g + ': an option\'s state is English words in lang="en" inside it, no aria-label, got ' + J(names));
    if (g === 'karuta') ok(names.some((n) => /the card read/.test(n.say)), 'karuta: the card read glows, named so');
    await page.close();
  }
  {
    /* 返事: the right reply is named the reply that fits (p-a11y-1) */
    const { page, logs } = await H.openRound(browser, { g: 'karuta', mode: 'set', set: 'u1', stage: 'reply', len: 5, nosound: true });
    watch(logs, 'lang reply');
    let s = await H.waitPhase(page, 'ask');
    for (let t = 0; t < 2; t++) {
      await page.waitForFunction(() => document.querySelector('[data-k="choice"]:not([disabled])'), null, { timeout: 8000 });
      await ready(page);
      s = await H.state(page);
      if (s.phase !== 'ask') break;
      const k = await page.evaluate((r) => [...document.querySelectorAll('[data-k="choice"]')].findIndex((b, i) => !b.disabled && r.indexOf(i) < 0), s.right);
      await page.locator('[data-k="choice"]').nth(k).click();
      await page.waitForTimeout(150);
    }
    await H.waitPhase(page, 'fb');
    const says = await page.evaluate(() => [...document.querySelectorAll('[data-yk-say="option"]')].map((e) => e.textContent));
    ok(says.some((t) => /the reply that fits/.test(t)) && !says.some((t) => /the card read/.test(t)), 'karuta 返事: the right reply is named "the reply that fits", got ' + J(says));
    ok((await langIssues(page)).length === 0, 'karuta 返事 fb: languages: ' + J(await langIssues(page)));
    await page.close();
    note('languages: checked');
  }

  // ---------- D. the quit sheet; Back to the hub ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'daruma', mode: 'set', set: 'k1', len: 5, games: { now: { from: 'Settings' } } });
    watch(logs, 'quit');
    let s = await H.waitPhase(page, 'ask');
    await ready(page);
    await page.locator('[data-d="bar"] [data-k="close"]').focus();
    await press(page, 'Enter');
    await page.waitForTimeout(60);
    ok(await focusOf(page) === 'quit:close', 'the quit sheet takes the focus: つづける (p-a11y-3), got ' + await focusOf(page));
    const ring = [];
    for (let k = 0; k < 4; k++) { await press(page, 'Tab'); ring.push(await focusOf(page)); }
    await press(page, 'Shift+Tab');
    ring.push(await focusOf(page));
    ok(ring.every((f) => f.indexOf('quit:') === 0), 'Tab and Shift+Tab stay in the quit sheet, got ' + J(ring));
    const behind = await page.evaluate(() => ({ inert: [...document.querySelectorAll('[data-d="tiles"], [data-d="head"], [data-d="bar"], [data-d="side"]')].every((e) => e.inert), scrim: document.querySelector('button[aria-label="Continue the round"]').tabIndex }));
    ok(behind.inert && behind.scrim === -1, 'the round behind the sheet is inert, the scrim out of the Tab order, got ' + J(behind));
    // an answer behind the sheet (a script click: inert stops a tap and the keyboard) changes nothing
    await page.evaluate(() => document.querySelectorAll('[data-k="choice"]')[window.ykGame.state().right[0]].click());
    await page.waitForTimeout(80);
    s = await H.state(page);
    ok(s.i === 1 && s.clean === 0 && s.quit, 'nothing is answered behind the quit sheet, got ' + J({ i: s.i, clean: s.clean, quit: s.quit }));
    await press(page, 'Escape');
    await page.waitForTimeout(60);
    s = await H.state(page);
    ok(!s.quit && await focusOf(page) === 'x', 'Escape closes the quit sheet and gives the focus back to ✕ (p-a11y-4), got ' + J({ quit: s.quit, focus: await focusOf(page) }));
    await page.locator('[data-d="bar"] [data-k="close"]').click();
    await page.locator('[data-yk-sheet="quit"] [data-k="close"]').click();
    await page.waitForTimeout(60);
    ok(await focusOf(page) === 'x', 'つづける gives the focus back to ✕, got ' + await focusOf(page));
    // games.now.from names no screen: Quit goes to the hub (p-hub-10, K6)
    await page.locator('[data-d="bar"] [data-k="close"]').click();
    await page.locator('[data-yk-sheet="quit"] a[data-k="go"]').click();
    await page.waitForTimeout(300);
    const sh = await H.shell(page);
    ok(sh && sh.screen === 'Games', 'Quit with a from that names no screen opens the hub, got ' + J(sh && sh.screen));
    await page.close();
  }
  {
    /* a double tap on つづける after a miss: its second tap lands where わかった is (both at the foot of the screen) and
       presses nothing (C3 K4); at real speed, so the guard has its real length */
    const { page, logs } = await H.openRound(browser, { g: 'daruma', mode: 'set', set: 'k1', len: 5, fast: 1 });
    watch(logs, 'double つづける');
    await H.waitPhase(page, 'ask', 8000);
    await ready(page);
    await H.answer(page, false);
    await H.waitPhase(page, 'fb');
    await page.waitForFunction(() => document.querySelector('[data-yk-got]:not([disabled])'), null, { timeout: 3000 });
    await page.locator('[data-d="bar"] [data-k="close"]').click();
    await page.waitForTimeout(400);
    const b = await page.locator('[data-yk-sheet="quit"] [data-k="close"]').boundingBox();
    const gb = await page.locator('[data-yk-got]').boundingBox();
    const x = b.x + 30;
    const y = b.y + b.height / 2;
    const under = !!gb && x >= gb.x && x <= gb.x + gb.width && y >= gb.y && y <= gb.y + gb.height;
    await page.mouse.click(x, y);
    await page.waitForTimeout(120);
    await page.mouse.click(x, y);
    await page.waitForTimeout(100);
    const s = await H.state(page);
    ok(under && s.phase === 'fb' && !s.quit, 'a double tap on つづける after a miss presses nothing under it (わかった: C3 K4), got ' + J({ under, phase: s.phase, quit: s.quit }));
    await page.close();
    note('quit sheet: checked');
  }

  // ---------- E. the result sheet ----------
  {
    /* a round of twelve, all right first time: 12 / 12 beside the hanko; このラウンド in view; Tab in the sheet */
    const { page, logs } = await H.openRound(browser, { g: 'daruma', mode: 'set', set: 'k1', len: 12 });
    watch(logs, 'result 12');
    let s = await H.playOut(page, 'r'.repeat(12));
    s = await H.waitPhase(page, 'result');
    await page.waitForTimeout(400);
    const score = await page.evaluate(() => { const d = [...document.querySelectorAll('[data-yk-sheet="result"] div')].find((e) => /^\d+ \/ \d+$/.test(e.textContent.trim())); return d ? { text: d.textContent, sw: d.scrollWidth, cw: d.clientWidth, size: getComputedStyle(d).fontSize } : null; });
    ok(score && score.text === '12 / 12' && score.sw <= score.cw + 1, 'a two-digit score fits its column beside the hanko (p-dk-7), got ' + J(score));
    ok(await focusOf(page) === 'result:go', 'the result takes the focus (もう一度), got ' + await focusOf(page));
    const ring = [];
    for (let k = 0; k < 5; k++) { await press(page, 'Tab'); ring.push(await focusOf(page)); }
    ok(ring.every((f) => f.indexOf('result:') === 0), 'Tab stays in the result sheet (p-a11y-3), got ' + J(ring));
    const box = await page.evaluate(() => { const r = document.querySelector('[data-yk-sheet="result"] [data-d="list"]').getBoundingClientRect(); const b = document.querySelector('[data-yk-list]').getBoundingClientRect(); return { r: [r.top, r.bottom], b: [b.top, b.bottom] }; });
    ok(box.b[0] >= box.r[0] && box.b[1] <= box.r[1] + 0.5, 'このラウンド is wholly in view before it is opened (p-dk-6), got ' + J(box));
    await page.locator('[data-yk-list]').click();
    await page.waitForTimeout(120);
    const open = await page.evaluate(() => {
      const region = document.querySelector('[data-yk-sheet="result"] [data-d="list"]').getBoundingClientRect();
      const b = document.querySelector('[data-yk-list]').getBoundingClientRect();
      const rows = [...document.querySelectorAll('[data-yk-sheet="result"] [data-d="list"] [data-yk-list] + div > div')].map((e) => e.getBoundingClientRect());
      const seen = rows.filter((x) => x.top >= region.top && x.bottom <= region.bottom).length;
      return { region: [Math.round(region.top), Math.round(region.bottom)], button: [Math.round(b.top), Math.round(b.bottom)], rows: rows.length, seen };
    });
    ok(open.button[0] - open.region[0] <= 8 && open.rows === 12 && open.seen >= 3, 'このラウンド opens with its list in view: the button at the top of the sheet, rows under it (p-dk-6, p-hi-7), got ' + J(open));
    await page.screenshot({ path: path.join(H.out, 'fix-round-result-12.png') });
    ok(/自己ベスト/.test(await page.locator('[data-yk-sheet="result"]').textContent()), 'a first set round with every item right is a new best');
    await page.close();
  }
  {
    /* nothing right first time: no best of 0 (p-hub-8); three weak spots: 苦手を練習, its label on two lines that read whole (p-hub-13) */
    const { page, logs } = await H.openRound(browser, { g: 'daruma', mode: 'mix', len: 5 });
    watch(logs, 'result zero');
    /* each item missed at its first showing and right on its comeback: nothing right first time, five weak spots, none
       to the notebook */
    let s = await H.state(page);
    for (let n = 0; n < 14; n++) {
      s = await H.waitPhase(page, ['ask', 'result']);
      if (s.phase === 'result') break;
      await ready(page);
      s = await H.playOut(page, s.shows >= 2 ? 'r' : 'w');
    }
    s = await H.waitPhase(page, 'result');
    await page.waitForTimeout(400);
    const text = await page.locator('[data-yk-sheet="result"]').textContent();
    ok(s.result.clean === 0 && !/自己ベスト/.test(text), 'a round with nothing right first time is no new best (p-hub-8), got ' + J({ clean: s.result.clean, best: s.result.best }));
    const btns = await page.evaluate(() => [...document.querySelectorAll('[data-yk-sheet="result"] [data-d="act"] button')].map((b) => ({ text: b.textContent, spans: [...b.querySelectorAll('span')].map((x) => x.getClientRects().length) })));
    ok(btns.length === 2 && btns[1].text.indexOf('苦手を練習') === 0 && btns.every((b) => b.spans.every((n) => n === 1)), 'もう一度 and 苦手を練習: each label whole on its own line, none broken (p-hub-13), got ' + J(btns));
    await page.screenshot({ path: path.join(H.out, 'fix-round-result-zero.png') });
    // 苦手を練習: a weak round; its result offers もう一度 alone (p-dk-14)
    await page.locator('[data-yk-sheet="result"] [data-d="act"] button').nth(1).click({ timeout: 4000 });
    s = await H.waitPhase(page, 'ask');
    ok(s.mode === 'weak', '苦手を練習 starts a weak round, got ' + s.mode);
    await H.playOut(page, 'r'.repeat(s.of));
    s = await H.waitPhase(page, 'result');
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => [...document.querySelectorAll('[data-yk-sheet="result"] [data-d="act"] button')].map((b) => b.textContent));
    ok(after.length === 1 && /もう一度/.test(after[0]), 'a weak round\'s result offers もう一度 alone, not a second way to the same round (p-dk-14), got ' + J(after));
    await page.close();
    note('result: checked');
  }

  // ---------- F. 飛び石 ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'ishi', mode: 'set', set: 'rv', len: 5 });
    watch(logs, 'ishi');
    let s = await H.waitPhase(page, 'ask');
    // the hint (10 s, 0.5 s here): said once
    await page.waitForSelector('[data-yk-hint]', { timeout: 5000 });
    await page.locator('[data-yk-hint]').click();
    await page.waitForTimeout(80);
    const h = await page.evaluate(() => ({ hidden: document.querySelector('[data-yk-say="live"]').textContent, all: document.querySelector('[data-d="side"] [aria-live]').textContent }));
    ok(h.hidden === '' && (h.all.match(/is placed for you/g) || []).length === 1, '飛び石: the hint is said once (p-hi-8), got ' + J(h));
    // a slip: the live line is the sentence as it now stands, never the order as crossed
    await ready(page);
    s = await H.state(page);
    const r = s.right;
    /* the hint laid the first tile; the second right, the last two crossed */
    for (const k of [r[1], r[3], r[2]]) await page.locator('[data-k="choice"]').nth(k).click();
    const crossed = await sayOf(page, 'live');
    await page.locator('button[data-k="go"]:not([data-yk-got])').click();
    await page.waitForFunction(() => { const o = window.ykGame.owner.state.st; return o && o.note === 'slip'; }, null, { timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(60);
    const slip = await page.evaluate(() => ({ live: document.querySelector('[data-yk-say="live"]').textContent, card: document.querySelector('[data-yk-say="card"]').textContent }));
    const now = slip.live || slip.card;
    const o = s.options;
    ok(slip.live !== crossed && now.indexOf(o[r[0]]) >= 0 && now.indexOf(o[r[1]]) >= 0 && now.indexOf(o[r[2]]) < 0 && now.indexOf(o[r[3]]) < 0, '飛び石: after a slip the line holds the sentence as it now stands (its right beginning, the gaps), never the order as crossed (p-hi-8), got ' + J({ src: s.src, crossed, slip, tiles: [o[r[0]], o[r[1]], o[r[2]], o[r[3]]] }));
    ok(!(slip.live && slip.card), '飛び石: the sentence is in the reading order once (the card\'s copy goes while the live line holds it)');
    await page.close();
  }
  {
    /* a long sentence missed twice: わたる gone, its comeback line in view, a fade while the explanation scrolls (p-hi-1) */
    const weak = {};
    for (const k of ['x.n3u12d6.e3', 'x.n3u07t.17', 'x.u08t.18', 'x.u12d1.e3']) weak[k] = [1, 0, '2026-11-17'];
    const { page, logs } = await H.openRound(browser, { g: 'ishi', mode: 'weak', len: 5, games: { weak: { ishi: weak } } });
    watch(logs, 'ishi long');
    let s = await H.waitPhase(page, 'ask');
    ok(s.mode === 'weak' && Object.keys(weak).indexOf(s.src) >= 0, '飛び石: a weak round of the long sentences, got ' + J({ mode: s.mode, src: s.src }));
    for (let pass = 0; pass < 2; pass++) {
      await ready(page);
      s = await H.state(page);
      for (const k of [s.right[3], s.right[2], s.right[1], s.right[0]]) { const b = page.locator('[data-k="choice"]').nth(k); if (!(await b.isDisabled())) await b.click(); }
      await page.locator('button[data-k="go"]:not([data-yk-got])').click();
      await page.waitForTimeout(120);
    }
    s = await H.waitPhase(page, 'fb');
    await page.waitForTimeout(400);
    const fit = await page.evaluate(() => {
      const side = document.querySelector('[data-d="side"]');
      const r = side.getBoundingClientRect();
      const more = [...side.querySelectorAll('div')].find((d) => /^It comes back/.test(d.textContent));
      const m = more ? more.getBoundingClientRect() : null;
      return { go: !!document.querySelector('button[data-k="go"]:not([data-yk-got])'), side: [Math.round(r.top), Math.round(r.bottom)], more: m && [Math.round(m.top), Math.round(m.bottom)], scroll: side.scrollHeight > side.clientHeight, fade: side.getAttribute('data-yk-more') };
    });
    ok(!fit.go && fit.more && fit.more[1] <= fit.side[1] && fit.more[0] >= fit.side[0], '飛び石: after a miss わたる is gone and "It comes back" is in view (p-hi-1), got ' + J(fit));
    ok(!fit.scroll || fit.fade === '1', '飛び石: an explanation that scrolls shows a fade at its foot, got ' + J(fit));
    await page.screenshot({ path: path.join(H.out, 'fix-round-ishi-long.png') });
    await page.close();
    note('ishi: checked');
  }

  // ---------- G. leaving mid-round keeps the weak spots ----------
  {
    const { page, logs } = await H.openRound(browser, { g: 'daruma', mode: 'set', set: 'k1', len: 5 });
    watch(logs, 'hidden');
    let s = await H.waitPhase(page, 'ask');
    await ready(page);
    const missed = s.key;
    await H.answer(page, false);
    await H.waitPhase(page, 'fb');
    const before = await H.shell(page);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pagehide'));
    });
    await page.waitForTimeout(100);
    const after = await H.shell(page);
    const w = after && after.games && after.games.weak && after.games.weak.daruma;
    ok(!((before.games || {}).weak || {}).daruma && w && w[missed] && after.games.plays === 0, 'the page put aside mid-round keeps the miss on the weak list, as Quit does (K5: p-ka-6, p-dk-11, p-hi-6), got ' + J({ weak: w, plays: after && after.games && after.games.plays }));
    await page.close();
    note('leaving: checked');
  }

  // ---------- H. 聞きかるた ----------
  {
    /* 読み上げを待つ, past the hint's time (10 s, 0.5 s here) with the read still waiting for きく: no ヒント is offered
       before the read is heard, so nothing may say one is ready (p-a11y-6) */
    const { page, logs } = await H.openRound(browser, { g: 'karuta', mode: 'set', set: 'u2', stage: 'word', len: 5, games: { settings: { sfx: 'all', len: 5, hints: 'stuck', wait: true } } });
    watch(logs, 'karuta hint');
    await H.waitPhase(page, 'ask', 9000);
    await page.waitForFunction(() => document.querySelector('[data-k="play"]:not([disabled])'), null, { timeout: 6000 });
    await page.waitForTimeout(900);
    const said = await sayOf(page, 'live');
    ok(!(await page.$('[data-yk-hint]')) && !/hint is ready/.test(said) && /^Question 1 of \d+\./.test(said), '聞きかるた: while the read waits for きく the live line keeps the question and says no hint is ready (none is offered yet), got ' + J(said));
    ok(await sayOf(page, 'card') === '', '聞きかるた: the question is in the reading order once (the live line holds it, the card does not: p-dk-9), got ' + J(await sayOf(page, 'card')));
    await page.close();
  }
  {
    /* 読み上げを待つ: the focus on きく; the cards muted while they cannot be taken; a replay says it costs the hint */
    const tapLog = (p) => p.addInitScript(() => {
      window.__fx = [];
      const hook = () => { const S = window.ykGames && window.ykGames.sound; if (!S || S.__w) return; const fx = S.fx; S.fx = (n, o) => { const r = fx(n, o); window.__fx.push(n + ':' + (r ? 'played' : 'refused') + (S.busy() ? ':busy' : '')); return r; }; S.__w = 1; };
      document.addEventListener('DOMContentLoaded', hook);
      setInterval(hook, 50);
    });
    const { page, logs } = await H.openRound(browser, { g: 'karuta', mode: 'set', set: 'u2', stage: 'word', len: 5, fast: 0, games: { settings: { sfx: 'all', len: 5, hints: 'stuck', wait: true } }, prep: tapLog });
    watch(logs, 'karuta wait');
    let s = await H.waitPhase(page, 'ask', 9000);
    await page.locator('[data-d="main"]').first().click();
    await page.evaluate(() => { window.__ykGamesFast = 20; });
    await page.waitForFunction(() => document.querySelector('[data-k="play"]:not([disabled])'), null, { timeout: 6000 });
    await page.waitForTimeout(100);
    ok(await page.evaluate(() => !document.querySelector('[data-k="choice"]:not([disabled])')), 'with 読み上げを待つ the read waits for きく');
    const dim = await page.evaluate(() => [...document.querySelectorAll('[data-k="choice"]')].map((b) => +getComputedStyle(b).opacity));
    ok(dim.every((o) => o < 0.9), '聞きかるた: cards that cannot be taken yet look muted (p-ka-11), got ' + J(dim));
    // きく; the first card taken; the next read waits for きく, which has the focus
    await page.locator('[data-k="play"]').click();
    await page.waitForFunction(() => document.querySelector('[data-k="choice"]:not([disabled])'), null, { timeout: 9000 });
    await ready(page);
    s = await H.state(page);
    await page.locator('[data-k="choice"]').nth(s.right[0]).click();
    await page.waitForFunction(() => window.ykGame.state().phase === 'ask' && window.ykGame.state().i === 2 && document.querySelector('[data-k="play"]:not([disabled])'), null, { timeout: 6000 });
    await page.waitForTimeout(80);
    ok(await focusOf(page) === 'play', 'with 読み上げを待つ the focus is on きく as the next read waits (p-ka-4), got ' + await focusOf(page));
    ok(/^Question 2 of \d+\. Tap Play the card/.test(await sayOf(page, 'live')), 'and the live line says the question, got ' + J(await sayOf(page, 'live')));
    // きく, the read heard, the cards live; the button now says what a replay costs
    await page.locator('[data-k="play"]').click();
    await page.waitForFunction(() => document.querySelector('[data-k="choice"]:not([disabled])') && document.querySelector('[data-k="play"]:not([disabled])'), null, { timeout: 9000 });
    const name = await page.locator('[data-k="play"]').getAttribute('aria-label');
    ok(/counts as a hint/.test(name), '聞きかるた: きく says a replay counts as a hint before it is tapped (p-ka-14), got ' + J(name));
    await page.locator('[data-k="play"]').click();
    await page.waitForTimeout(200);
    const fbt = await page.evaluate(() => document.querySelector('[data-d="side"] [aria-live]').textContent);
    ok(/Heard again: counts as a hint/.test(fbt), '聞きかるた: after a replay the feedback says it counts as a hint, got ' + J(fbt));
    // a quick take while the replay plays: its effect is not refused as busy (the clip stopped by the take ends the guard: p-ka-2)
    await page.waitForFunction(() => window.ykSound && window.ykSound.at() >= 0 && window.ykGames.sound.busy(), null, { timeout: 4000 }).catch(() => {});
    const busy0 = await page.evaluate(() => window.ykGames.sound.busy());
    await page.evaluate(() => { window.__fx = []; });
    s = await H.state(page);
    await page.locator('[data-k="choice"]').nth(s.right[0]).click();
    await page.waitForTimeout(60);
    const fx = await page.evaluate(() => window.__fx.slice());
    ok(busy0 && fx.some((f) => /^clear:/.test(f)) && !fx.some((f) => /:busy$/.test(f)), '聞きかるた: a card taken while the read plays still gets its effect, never refused as busy (p-ka-2), got ' + J({ busy0, fx }));
    await page.close();
  }
  {
    /* the quit sheet over a read: nothing plays under it, and after つづける the read is free (p-ka-7) */
    const logStarts = (p) => p.addInitScript(() => {
      window.__starts = [];
      /* the reads only: a decoded clip (the effects play noise made in the page) */
      const B = window.BaseAudioContext || window.AudioContext;
      if (B && B.prototype.createBuffer) { const make = B.prototype.createBuffer; B.prototype.createBuffer = function (...a) { const b = make.apply(this, a); try { b.__made = true; } catch (e) {} return b; }; }
      const Pr = window.AudioBufferSourceNode && window.AudioBufferSourceNode.prototype;
      if (!Pr) return;
      const start = Pr.start;
      Pr.start = function (...a) { if (!(this.buffer && this.buffer.__made)) window.__starts.push(Math.round(performance.now())); return start.apply(this, a); };
    });
    const { page, logs } = await H.openRound(browser, { g: 'karuta', mode: 'set', set: 'u2', stage: 'word', len: 5, fast: 0, prep: logStarts });
    watch(logs, 'karuta hold');
    await H.waitPhase(page, 'ask', 9000);
    await page.locator('[data-d="main"]').first().click();
    await page.evaluate(() => { window.__ykGamesFast = 20; });
    const owed = await page.evaluate(() => { const b = document.querySelector('[data-k="play"]'); return !!(b && !b.disabled); });
    if (owed) await page.locator('[data-k="play"]').click();
    let s = await page.waitForFunction(() => document.querySelector('[data-k="choice"]:not([disabled])'), null, { timeout: 9000 }).then(() => H.state(page));
    await page.locator('[data-k="choice"]').nth(s.right[0]).click();
    await page.locator('[data-d="bar"] [data-k="close"]').click();
    const n0 = await page.evaluate(() => window.__starts.length);
    await page.waitForFunction(() => window.ykGame.state().phase === 'ask', null, { timeout: 6000 });
    await page.waitForTimeout(1500);
    const under = await page.evaluate((n) => ({ starts: window.__starts.length - n, quit: window.ykGame.state().quit }), n0);
    ok(under.quit && under.starts === 0, '聞きかるた: no read plays under the quit sheet (p-ka-7), got ' + J(under));
    await page.locator('[data-yk-sheet="quit"] [data-k="close"]').click();
    await page.waitForFunction(() => document.querySelector('[data-k="choice"]:not([disabled])'), null, { timeout: 9000 });
    const st = await page.evaluate(() => { const R = window.ykGame.owner.R; return window.ykGames.current(R).hinted; });
    ok(!st, '聞きかるた: the read held by the quit sheet comes after つづける, and costs no hint (p-ka-7)');
    // a read cut off by the phone (sound.js stops it when the app is put aside): free again, and said
    s = await H.state(page);
    await page.locator('[data-k="choice"]').nth(s.right[0]).click();
    await page.waitForFunction(() => window.ykGame.state().phase === 'ask' && window.ykSound && window.ykSound.at() >= 0 && window.ykGame.owner.state.st && window.ykGame.owner.state.st.sounding, null, { timeout: 9000 }).catch(() => {});
    await page.evaluate(() => window.ykSound.stop());
    await page.waitForFunction(() => { const b = document.querySelector('[data-k="play"]'); return b && !b.disabled; }, null, { timeout: 3000 }).catch(() => {});
    const cut = await page.evaluate(() => ({ owed: window.ykGame.owner.state.st.owed, name: (document.querySelector('[data-k="play"]') || {}).getAttribute && document.querySelector('[data-k="play"]').getAttribute('aria-label'), fb: document.querySelector('[data-d="side"] [aria-live]').textContent }));
    ok(cut.owed && !/counts as a hint/.test(cut.name || '') && /cut off/.test(cut.fb), '聞きかるた: a read cut off is owed again, きく free, and the feedback says so (p-ka-7), got ' + J(cut));
    await page.close();
  }
  {
    /* offline, a clip never stored: the read goes to text at once, saying the recording is not on the phone (p-ka-3) */
    const { page, logs } = await H.openRound(browser, { g: 'karuta', mode: 'set', set: 'u1', stage: 'word', len: 5, fast: 0, prep: (p) => p.route('**/*.{m4a,mp3,aac,ogg,opus}', (r) => r.abort()) });
    watch(logs, 'karuta offline');
    await H.waitPhase(page, 'ask', 9000);
    await page.locator('[data-d="main"]').first().click();
    await page.context().setOffline(true);
    await page.evaluate(() => { window.__ykGamesFast = 20; });
    const owed = await page.evaluate(() => { const b = document.querySelector('[data-k="play"]'); return !!(b && !b.disabled); });
    const t0 = Date.now();
    if (owed) await page.locator('[data-k="play"]').click();
    await page.waitForFunction(() => document.querySelector('[data-k="choice"]:not([disabled])'), null, { timeout: 9000 });
    const took = Date.now() - t0;
    const fb = await page.evaluate(() => document.querySelector('[data-d="side"] [aria-live]').textContent);
    ok(took < 2500 && /音声を再生できません/.test(fb) && /not on the phone yet/.test(fb), '聞きかるた: offline, a clip not stored is shown as text at once, saying why (p-ka-3), took ' + took + ' ms, got ' + J(fb));
    await page.context().setOffline(false);
    await page.close();
    /* the clips the test keeps from loading are logged by the browser as failed loads: expected here */
    for (let k = logs.length - 1; k >= 0; k--) if (/Failed to load resource/.test(logs[k])) logs.splice(k, 1);
    note('karuta: checked');
  }

  /* the K1 line: a round read as text sets no ring, best or record, and says so (karuta NOSOUND) */
  {
    const { page, logs } = await H.openRound(browser, { g: 'karuta', mode: 'set', set: 'u2', stage: 'word', len: 5, nosound: true });
    watch(logs, 'karuta nosound');
    let s;
    for (let n = 0; n < 20; n++) {
      s = await H.waitPhase(page, ['ask', 'result'], 9000);
      if (s.phase === 'result') break;
      await page.waitForFunction(() => document.querySelector('[data-k="choice"]:not([disabled])'), null, { timeout: 9000 });
      await ready(page);
      s = await H.state(page);
      await page.locator('[data-k="choice"]').nth(s.right[0]).click();
      await H.waitPhase(page, ['ask', 'end', 'result'], 9000);
    }
    s = await H.waitPhase(page, 'result', 9000);
    await page.waitForTimeout(300);
    const text = await page.locator('[data-yk-sheet="result"]').textContent();
    ok(/音なし \d+ · read as text, so no ring, best or record this time/.test(text), 'a round read as text says it sets no ring, best or record (K1, p-ka-10), got ' + J(text.slice(0, 200)));
    await page.close();
  }

  for (const [where, logs] of allLogs) ok(logs.length === 0, where + ': the console stays clean, got ' + J(logs.slice(0, 3)));
  await browser.close();
  console.log(fails ? 'FIX ROUND FAIL (' + fails + ')' : 'FIX ROUND PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); console.log('FIX ROUND FAIL (error)'); process.exit(1); });
