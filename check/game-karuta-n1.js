// 聞きかるた Listening karuta (yaoki-n1/project/game-karuta.js, SPEC 3.4) in the N1 app build. Every clip that starts is
// written down with all three of its arguments (AudioBufferSourceNode.prototype.start, wrapped by addInitScript):
//   1. ことば, set u2 (the sample plan has met no word of unit 3), five reads: the first read plays the word alone (offset
//      0, a duration of its cut), a card taken leaves and its place is filled, お手つき plays the same read again and is no
//      hint, a second wrong card is a miss (the feedback, the card left on the mat; a miss before the read again has come
//      cancels it), the ヒント (its meaning, the answer no longer clean), and the mat holds six cards of six readings, no
//      two read the same, at every read;
//   2. 文, set u1: every read plays the sentence (offset 80 ms before it, no duration), and no other card's spelling or
//      reading (or either without its last kana) is in the sentence read; もう一度 deals a new round on a new board;
//   3. 返事, set u1: three rows; a line missed on both its showings goes to the notebook as l.<id>, its wrong answer the
//      short reply tapped;
//   4. with NOSOUND=1, BADCLIPS=1 or HELDBACK=1 the read card shows the read as text within 4.5 s, the round plays to its
//      result, which says 音なし and gives no ring or best;
//   5. 読み上げを待つ (settings.wait): no clip starts until きく is tapped, and that tap is no hint;
//   6. the inspector clean at the intro, a read, a slip, a miss and the result; reduced motion (nothing moves for longer
//      than 1 ms after a tap, Yaoki still talks while a clip plays); quitting keeps the weak list and stops the sound;
//      the console clean throughout. Screenshots in check/out/karuta-*.png.
// Each round opens by its address at real speed and is tapped once on its board, as on a phone a round starts from the tap
// on はじめる that lets sound start (before any tap a read waits for きく), then runs with the motion 20 times quicker.
// Prints GAME KARUTA PASS.
// usage: YK_LEVEL=N1 bash run-app.sh game-karuta-n1.js   (and with NOSOUND=1, BADCLIPS=1 or HELDBACK=1)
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
const MODE = process.env.NOSOUND ? 'NOSOUND' : process.env.BADCLIPS ? 'BADCLIPS' : process.env.HELDBACK ? 'HELDBACK' : '';
const SOUND = !MODE;
const TAG = MODE ? MODE.toLowerCase() : 'sound';
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } return !!cond; };
const note = (msg) => console.log(msg);
const J = (x) => JSON.stringify(x);
const allLogs = [];
const watch = (logs, where) => allLogs.push([where, logs]);

/* the bank and karuta's data, in Node */
function load() {
  const window = { __ykToday: TODAY };
  const box = { window, location: { search: '', hostname: 'example' }, URLSearchParams, console };
  vm.createContext(box);
  const P = path.join(__dirname, '..', 'yaoki-n1', 'project');
  for (const f of ['n1-content.js', 'n1.js', 'audio/clips.js', 'game-karuta-data.js']) vm.runInContext(fs.readFileSync(path.join(P, f), 'utf8'), box, { filename: f });
  return window;
}
const W = load();
const N = W.ykN1;
const D = W.__ykGameData.karuta;
const WORDS = {};
N.words.forEach((x) => { const l = N.lessons[x.li]; WORDS['w.' + l.id + '.' + x.i] = N.wordAt(l, x.i); });
const hira = (s) => String(s).replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
/* a spelling without its last kana, when that leaves a kanji or two characters */
const stem = (s) => { const a = Array.from(String(s)); if (a.length < 2 || !/[\u3040-\u30ff]/.test(a[a.length - 1])) return ''; const r = a.slice(0, -1).join(''); return a.length - 1 >= 2 || /[\u4e00-\u9fff\u3005]/.test(r) ? r : ''; };
const formsOf = (v) => [v.w, v.r, hira(v.r), stem(v.w), stem(v.r), stem(hira(v.r))].filter(Boolean);

/* every clip start, with when, offset and duration as given */
const logStarts = (page) => page.addInitScript(() => {
  window.__starts = [];
  /* only the reads are counted: a decoded clip. The effects (sfx.js) play noise made in the page (createBuffer), and since
     a card taken ends the clip's guard (p-ka-2) they sound right after a take or a miss */
  const B = window.BaseAudioContext || window.AudioContext;
  if (B && B.prototype.createBuffer) { const make = B.prototype.createBuffer; B.prototype.createBuffer = function (...a) { const b = make.apply(this, a); try { b.__made = true; } catch (e) {} return b; }; }
  const P = window.AudioBufferSourceNode && window.AudioBufferSourceNode.prototype;
  if (!P) return;
  const start = P.start;
  P.start = function (...a) { if (!(this.buffer && this.buffer.__made)) window.__starts.push({ n: a.length, when: a[0], offset: a[1], duration: a[2], t: Math.round(performance.now()) }); return start.apply(this, a); };
});
const starts = (page) => page.evaluate(() => window.__starts || []);
/* the round's own record of the item up now (Round's test hook owner) */
const slotNow = (page) => page.evaluate(() => { const R = window.ykGame.owner.R; const s = window.ykGames.current(R); return s ? { hinted: s.hinted, slipped: s.slipped, shows: s.shows, out: s.out } : null; });

/* the mat as the board has it: six cards of six readings, no apart pair, the card read among them */
function matOk(s, where) {
  const mat = s && s.board && s.board.mat;
  if (!ok(Array.isArray(mat) && mat.length === 6, where + ': a mat of six places, got ' + J(mat))) return;
  const cards = mat.filter(Boolean);
  ok(cards.length === 6, where + ': six cards on the mat, got ' + cards.length);
  const rs = cards.map((c) => c.r);
  ok(new Set(rs).size === rs.length, where + ': six different readings, got ' + J(rs));
  for (const [a, b] of D.apart) ok(!(cards.some((c) => c.key === a) && cards.some((c) => c.key === b)), where + ': ' + a + ' and ' + b + ' (read the same) on one mat');
  ok(cards.some((c) => c.key === s.key), where + ': the card read (' + s.key + ') is on the mat');
  ok(J(cards.map((c) => c.w)) === J(s.options.filter(Boolean)), where + ': the options are the mat\'s cards, got ' + J(s.options));
}
/* the read is live: a card can be taken (with sound once the clip is heard; without, once the text shows) */
async function live(page, timeout = 9000) {
  await page.waitForFunction(() => window.ykGame && window.ykGame.state().phase === 'ask' && document.querySelector('[data-k="choice"]:not([disabled])'), null, { timeout, polling: 20 });
  return H.state(page);
}
const tap = (page, i) => page.locator('[data-k="choice"]').nth(i).click({ timeout: 4000 });
/* a wrong card that can still be taken */
async function wrongOf(page, s) {
  for (let k = 0; k < s.options.length; k++) {
    if (s.right.indexOf(k) >= 0 || !s.options[k]) continue;
    if (!(await page.locator('[data-k="choice"]').nth(k).isDisabled())) return k;
  }
  return -1;
}
/* the rest of the round taken right (each mat checked by check(s)), to its result */
async function playRight(page, check) {
  for (let n = 0; n < 30; n++) {
    let s = await H.state(page);
    if (!s || s.phase === 'result') return s;
    if (s.phase === 'fb') { await H.gotIt(page); continue; }
    if (s.phase !== 'ask') { await page.waitForTimeout(40); continue; }
    s = await live(page);
    if (check) check(s);
    await tap(page, s.right[0]);
    await H.waitPhase(page, ['ask', 'end', 'result'], 9000);
  }
  return H.waitPhase(page, ['result'], 9000);
}
/* a round opened as a phone opens it: at real speed, tapped once on its board (on a phone the round starts from the tap
   on はじめる, which lets sound start; a tap on the board leaves the round alone), then fast (motion 20 times quicker).
   A read that came due before the tap waits for きく, as it does before any tap: it is played by きく */
async function open(browser, opts, fast = 20, keepOwed = false) {
  const r = await H.openRound(browser, Object.assign({}, opts, { fast: 0, prep: logStarts }));
  await tapIn(r.page, fast, keepOwed);
  return r;
}
async function tapIn(page, fast = 20, keepOwed = false) {
  await page.locator('[data-d="main"]').first().click({ timeout: 4000 });
  await page.evaluate((f) => { window.__ykGamesFast = f; }, fast);
  await page.waitForTimeout(80);
  if (keepOwed) return;
  const owed = await page.evaluate(() => { const b = document.querySelector('[data-k="play"]'); return !!(b && !b.disabled && window.ykGame && window.ykGame.state().phase === 'ask' && !(window.__starts || []).length && !document.querySelector('[data-k="choice"]:not([disabled])')); });
  if (owed) { note('  (a read came due before the tap: it waited for きく, which is tapped)'); await page.locator('[data-k="play"]').click(); }
}
const snapClean = async (page, name, where) => { const info = await H.snap(page, name); ok(H.clean(info), where + ': the inspector: ' + J(info.issues.concat(info.errors))); return info; };

(async () => {
  const browser = await chromium.launch();
  note('karuta, ' + (MODE || 'with sound'));

  // ---------- 1. ことば ----------
  {
    const { page, logs } = await open(browser, { g: 'karuta', mode: 'set', set: 'u2', stage: 'word', len: 5 });
    watch(logs, 'word');
    let s = await H.waitPhase(page, ['ask'], 8000);
    ok(s.id === 'karuta' && s.stage === 'word' && s.set === 'u2' && s.of === 5, 'word: a round of five reads of unit 2, got ' + J({ stage: s.stage, set: s.set, of: s.of }));
    matOk(s, 'word, read 1');
    const asked = Date.now();
    s = await live(page);
    const lag = Date.now() - asked;
    if (SOUND) {
      const st = await starts(page);
      const cut = D.cut[s.src][0];
      ok(st.length === 1 && st[0].n === 3 && st[0].offset === 0 && Math.abs(st[0].duration - cut / 1000) <= 0.01, 'word: the first read plays the word alone (offset 0, duration ' + cut / 1000 + '), got ' + J(st));
      ok(s.sound === 'clip', 'word: the read card plays, got ' + s.sound);
      await snapClean(page, 'karuta-word-read', 'word, a read');
    } else {
      ok(s.sound === 'text' && lag <= 4500, 'word: without sound the read is shown as text within 4.5 s, got ' + s.sound + ' after ' + lag + ' ms');
      ok(await page.locator('text=No sound: shown as text').count() === 1, 'word: the no-sound line shows');
      await snapClean(page, 'karuta-word-text-' + TAG, 'word, the read as text');
    }
    /* taken right: the card leaves the mat, its place gets a new card */
    const taken = s.key;
    const place = s.right[0];
    await tap(page, place);
    s = await H.waitPhase(page, ['ask'], 9000);
    ok(s.clean === 1, 'word: one clean, got ' + s.clean);
    ok(!s.board.mat.some((c) => c && c.key === taken), 'word: the card taken has left the mat');
    ok(s.board.mat[place] && s.board.mat[place].key !== taken, 'word: its place has a new card');
    ok(s.board.pile === 1, 'word: the card is on the pile, got ' + s.board.pile);
    matOk(s, 'word, read 2');
    /* お手つき: the same read again by itself, no hint */
    s = await live(page);
    const before = (await starts(page)).length;
    let w = await wrongOf(page, s);
    await tap(page, w);
    if (SOUND) {
      await page.waitForFunction((n) => (window.__starts || []).length > n, before, { timeout: 6000 }).catch(() => {});
      const st = await starts(page);
      const last = st[st.length - 1];
      ok(st.length === before + 1 && last.offset === 0 && Math.abs(last.duration - D.cut[s.src][0] / 1000) <= 0.01, 'word: お手つき plays the same read again, got ' + J(st.slice(before)));
    }
    let rec = await slotNow(page);
    ok(rec && rec.slipped && !rec.hinted, 'word: お手つき is a slip, and the read again no hint, got ' + J(rec));
    ok(await page.locator('text=おてつき！').count() >= 1, 'word: おてつき！ shows');
    await page.waitForTimeout(120);
    await snapClean(page, 'karuta-word-slip-' + TAG, 'word, お手つき');
    /* a second wrong card: a miss */
    s = await live(page);
    w = await wrongOf(page, s);
    const missed = s.key;
    await tap(page, w);
    s = await H.waitPhase(page, ['fb'], 6000);
    ok(s.phase === 'fb' && s.falls === 1, 'word: a second wrong card is a miss, got ' + J({ phase: s.phase, falls: s.falls }));
    ok(await page.locator('text=It comes back after').count() === 1, 'word: the miss says the read comes back');
    ok(s.board.mat.some((c) => c && c.key === missed), 'word: the card missed stays on the mat');
    await page.waitForTimeout(SOUND ? 300 : 100);
    await snapClean(page, 'karuta-word-miss-' + TAG, 'word, a miss');
    await H.gotIt(page);
    /* the hint: after a while with no answer, ヒント gives the meaning, and the answer is no longer clean */
    s = await live(page);
    await page.waitForSelector('button:has-text("ヒント")', { timeout: 6000 }).catch(() => {});
    const hb = page.locator('button:has-text("ヒント")');
    if (ok(await hb.count() === 1, 'word: the ヒント button comes')) {
      await hb.click();
      await page.waitForTimeout(80);
      ok(await page.locator('[data-d="side"] [aria-live] >> text=Its meaning').count() >= 1 && await page.locator('[data-d="side"] [aria-live] >> text=' + WORDS[s.src].en).count() >= 1, 'word: the hint gives the word\'s meaning');
      rec = await slotNow(page);
      ok(rec && rec.hinted, 'word: the hint is counted');
      await snapClean(page, 'karuta-word-hint', 'word, the hint');
      const c0 = s.clean;
      await tap(page, s.right[0]);
      s = await H.waitPhase(page, ['ask', 'end', 'result'], 9000);
      ok(s.clean === c0, 'word: a hinted answer is not clean');
    }
    s = await playRight(page, (x) => matOk(x, 'word, read ' + x.i));
    ok(s.phase === 'result' && s.result && s.result.of === 5, 'word: the round ends with its result, got ' + J(s.result && { of: s.result.of, clean: s.result.clean }));
    if (SOUND) ok(!s.result.noSound && s.result.counted, 'word: with sound the round counts, got ' + J({ noSound: s.result.noSound, counted: s.result.counted }));
    else {
      ok(s.result.noSound >= 5 && !s.result.counted && s.result.ring && !s.result.ring.added && !s.result.best, 'word: a round read as text earns no ring or best, got ' + J({ noSound: s.result.noSound, counted: s.result.counted, ring: s.result.ring, best: s.result.best }));
      ok(await page.locator('text=音なし').count() === 1, 'word: the result says 音なし');
    }
    await page.waitForTimeout(700);
    await snapClean(page, 'karuta-word-result-' + TAG, 'word, the result');
    await page.close();
  }

  // ---------- 1b. a miss straight after お手つき: the read that was coming again is not played over the feedback ----------
  if (SOUND) {
    const { page, logs } = await open(browser, { g: 'karuta', mode: 'set', set: 'u2', stage: 'word', len: 5 }, 1);
    watch(logs, 'quick miss');
    let s = await live(page);
    await tap(page, await wrongOf(page, s));
    await page.waitForTimeout(400);
    s = await H.state(page);
    const n = (await starts(page)).length;
    await tap(page, await wrongOf(page, s));
    await H.waitPhase(page, ['fb'], 4000);
    await page.waitForTimeout(1000);
    ok((await starts(page)).length === n, 'word: a miss 0.4 s after お手つき cancels the read again that was coming, got ' + J((await starts(page)).slice(n)));
    await page.close();
  }

  // ---------- 2. 文 ----------
  {
    const { page, logs } = await open(browser, { g: 'karuta', mode: 'set', set: 'u1', stage: 'sent', len: 5 });
    watch(logs, 'sent');
    let s = await H.waitPhase(page, ['ask'], 8000);
    let reads = 0;
    const seen = [];
    for (let n = 0; n < 12; n++) {
      s = await H.state(page);
      if (!s || s.phase === 'result') break;
      if (s.phase !== 'ask') { await page.waitForTimeout(40); continue; }
      s = await live(page);
      matOk(s, 'sent, read ' + s.i);
      /* no other card's forms in the sentence read */
      const S = N.plain(WORDS[s.src].ex.ja);
      for (const c of s.board.mat) if (c && c.key !== s.key) { const f = formsOf(WORDS[c.key]).find((x) => S.indexOf(x) >= 0); ok(!f, 'sent: ' + c.w + ' (' + f + ') is in the sentence read: ' + S); }
      if (SOUND) {
        const st = await starts(page);
        const last = st[st.length - 1];
        ok(last && last.n === 2 && Math.abs(last.offset - D.cut[s.src][1] / 1000) <= 0.01, 'sent: the read plays the sentence (from ' + D.cut[s.src][1] / 1000 + ', to its end), got ' + J(last));
      } else ok(s.sound === 'text', 'sent: without sound the read is text');
      if (!reads) await snapClean(page, 'karuta-sent-read-' + TAG, 'sent, a read');
      seen.push(s.src);
      reads += 1;
      await tap(page, s.right[0]);
      s = await H.waitPhase(page, ['ask', 'end', 'result'], 9000);
      if (reads === 1) { await page.waitForTimeout(40); }
    }
    s = await H.waitPhase(page, ['result'], 9000);
    ok(reads === 5 && s.result.clean === 5, 'sent: five reads, all taken, got ' + J({ reads, clean: s.result && s.result.clean }));
    /* もう一度: a new round, a new mat on a new board */
    await page.locator('button:has-text("もう一度")').click();
    s = await live(page);
    matOk(s, 'sent, again');
    ok(s.i === 1 && s.board.pile === 0 && s.board.taken === 0, 'sent: もう一度 starts a new round on a new board, got ' + J({ i: s.i, pile: s.board.pile }));
    await tap(page, s.right[0]);
    s = await H.waitPhase(page, ['ask', 'end', 'result'], 9000);
    ok(s.clean === 1 && s.board.pile === 1, 'sent: the new round takes its first card');
    await page.close();
  }

  // ---------- 3. 返事 ----------
  {
    const { page, logs } = await open(browser, { g: 'karuta', mode: 'set', set: 'u1', stage: 'reply', len: 5 });
    watch(logs, 'reply');
    let s = await H.waitPhase(page, ['ask'], 8000);
    ok(s.options.length === 3 && s.board && s.board.mat === null, 'reply: three rows, got ' + J(s.options));
    s = await live(page);
    if (SOUND) {
      const st = await starts(page);
      ok(st.length === 1 && st[0].n === 3 && st[0].offset === 0 && Math.abs(st[0].duration - D.quick[s.src] / 1000) <= 0.01, 'reply: the read plays the line alone (to ' + D.quick[s.src] / 1000 + '), got ' + J(st));
      await page.waitForTimeout(400);
      await snapClean(page, 'karuta-reply-read', 'reply, a read');
    } else {
      ok(s.sound === 'text', 'reply: without sound the line is text');
      await snapClean(page, 'karuta-reply-text-' + TAG, 'reply, the line as text');
    }
    /* the first line missed on both its showings */
    const line = s.src;
    let wrong = '';
    const miss = async () => {
      let x = await live(page);
      await tap(page, await wrongOf(page, x));
      x = await live(page);
      const k = await wrongOf(page, x);
      wrong = x.options[k];
      await tap(page, k);
      return H.waitPhase(page, ['fb'], 6000);
    };
    s = await miss();
    await page.waitForTimeout(SOUND ? 300 : 100);
    await snapClean(page, 'karuta-reply-miss-' + TAG, 'reply, a miss');
    await H.gotIt(page);
    for (let n = 0; n < 12; n++) {
      s = await H.state(page);
      if (!s || s.phase === 'result') break;
      if (s.phase === 'fb') { await H.gotIt(page); continue; }
      if (s.phase !== 'ask') { await page.waitForTimeout(40); continue; }
      s = await live(page);
      ok(s.options.length === 3, 'reply: three rows at every read');
      if (s.src === line) { s = await miss(); await H.gotIt(page); continue; }
      await tap(page, s.right[0]);
      await H.waitPhase(page, ['ask', 'end', 'result'], 9000);
    }
    s = await H.waitPhase(page, ['result'], 9000);
    const app = await H.shell(page);
    const m = app && (app.mistakes || []).find((x) => x.src === line);
    ok(m && m.wrong === wrong, 'reply: the line missed twice is in the notebook as ' + line + ' with the short reply tapped (' + wrong + '), got ' + J(app && app.mistakes));
    ok(await page.locator('text=now in the notebook').count() === 1, 'reply: the result says it went to the notebook');
    await page.waitForTimeout(700);
    await snapClean(page, 'karuta-reply-result-' + TAG, 'reply, the result');
    await page.close();
  }

  // ---------- 5. 読み上げを待つ ----------
  {
    const { page, logs } = await open(browser, { g: 'karuta', mode: 'set', set: 'u2', stage: 'word', len: 5, games: { settings: { wait: true } } }, 20, true);
    watch(logs, 'wait');
    let s = await H.waitPhase(page, ['ask'], 8000);
    await page.waitForTimeout(1500);
    s = await H.state(page);
    const play = page.locator('[data-k="play"]');
    if (MODE === 'NOSOUND') ok(s.sound === 'text', 'wait: with no sound at all the read goes on as text, got ' + s.sound);
    else {
      ok((await starts(page)).length === 0 && !(await play.isDisabled()), 'wait: no clip starts until きく is tapped, and きく is ready');
      await snapClean(page, 'karuta-wait-' + TAG, 'wait, before きく');
      await play.click();
      s = await live(page);
      if (SOUND) ok((await starts(page)).length === 1, 'wait: きく starts the read');
      else ok(s.sound === 'text', 'wait: きく without sound shows the read as text');
      const rec = await slotNow(page);
      ok(rec && !rec.hinted, 'wait: the read waited for is no hint');
    }
    await page.close();
  }

  // ---------- 6. reduced motion, the intro, quitting ----------
  if (SOUND) {
    const { page, logs } = await open(browser, { g: 'karuta', mode: 'set', set: 'u1', stage: 'word', len: 5, reduced: true }, 1);
    watch(logs, 'reduced');
    let s = await H.waitPhase(page, ['ask'], 8000);
    const faces = new Set();
    for (let n = 0; n < 14; n++) {
      s = await H.state(page);
      if (!s || s.phase === 'result') break;
      if (s.phase === 'fb') { await H.gotIt(page); await page.waitForTimeout(60); ok(await H.noLongAnimations(page), 'reduced: after わかった nothing moves, got ' + J(await H.longAnimations(page))); continue; }
      if (s.phase !== 'ask') { await page.waitForTimeout(40); continue; }
      s = await live(page);
      faces.add(s.yaoki);
      await tap(page, n === 1 ? await wrongOf(page, s) : s.right[0]);
      await page.waitForTimeout(60);
      ok(await H.noLongAnimations(page), 'reduced: after a tap nothing moves for longer than 1 ms, got ' + J(await H.longAnimations(page)));
      await H.waitPhase(page, ['ask', 'fb', 'end', 'result'], 9000);
    }
    s = await H.waitPhase(page, ['result'], 9000);
    ok(faces.has('talk'), 'reduced: Yaoki talks while a clip plays, got ' + J([...faces]));
    await snapClean(page, 'karuta-reduced-result', 'reduced, the result');
    await page.close();
  }
  {
    /* the intro, mid-flight (real time); then a slip and Quit */
    const { page, logs } = await H.openRound(browser, { g: 'karuta', mode: 'set', set: 'u2', stage: 'word', len: 5, fast: 0, prep: logStarts });
    watch(logs, 'quit');
    await page.waitForFunction(() => window.ykGame && window.ykGame.state().board && window.ykGame.state().board.flown >= 3, null, { timeout: 8000, polling: 10 }).catch(() => {});
    await page.screenshot({ path: path.join(H.out, 'karuta-intro.png') });
    await tapIn(page, 1);
    let s = await live(page);
    ok(s.board.flown === 6, 'intro: the six cards fly from the deck, got ' + s.board.flown);
    await tap(page, await wrongOf(page, s));
    await page.waitForTimeout(200);
    s = await H.state(page);
    const key = s.key;
    await page.locator('[data-k="close"]').first().click();
    await page.locator('a:has-text("やめる")').click();
    await page.waitForFunction(() => !window.ykGame, null, { timeout: 5000 }).catch(() => {});
    const app = await H.shell(page);
    ok(app && app.games && app.games.weak && app.games.weak.karuta && app.games.weak.karuta[key], 'quit: the slip is on the weak list, got ' + J(app && app.games && app.games.weak));
    ok(app && app.games && !app.games.plays, 'quit: the round does not count as played');
    ok(await page.evaluate(() => !window.ykSound || window.ykSound.at() < 0), 'quit: no clip plays on');
    await page.close();
  }

  // ---------- the console, throughout ----------
  for (const [where, logs] of allLogs) ok(!logs.length, 'console problems (' + where + '): ' + J(logs.slice(0, 4)));
  await browser.close();
  console.log(fails ? 'GAME KARUTA: ' + fails + ' problem(s)' + (MODE ? ' (' + MODE + ')' : '') : 'GAME KARUTA PASS' + (MODE ? ' (' + MODE + ')' : ''));
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
