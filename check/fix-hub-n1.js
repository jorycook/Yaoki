// The fixes of package fh after the play-tests (build/C3.md, fh-findings.md), each proved in the N1 app build: the
// games' engine (yk-games.js), the hub (Games.dc.html), the second eye (Eyes.dc.html) and the games' data and content.
// Each check names its finding; each failed on the merged app the play-testers had (de8f635 and 8cf2a2f).
//   Node, the engine and the data:
//     K1 p-hub-2, p-hi-2: a set round of 4 (and 飛び石's 3) at the top tier adds a ring and sets a best;
//     K1 p-ka-10: a round with a read shown as text, or a weak round, sets no record (no longest run either);
//     p-hub-8: a first round with nothing right first time keeps its record but is no new best;
//     K2 p-hi-3, p-hi-4, p-ka-1, p-hub-7: a set shown open is a set dealt, at that length, for every game, stage, set
//       and length on new plans and the sample plan; the first day of words deals 4 at every length; はんこ's unit of
//       one lesson is shown closed with a need line; a set's gate and needMore (fr's) read in C3's order, proved on a
//       stand-in game (and on 聞きかるた when its module gives a gate);
//     K6 p-hub-10: games.now.from and play()'s from accept only Games, Today and WeekTest;
//     p-hub-6, p-dk-13: a warm-up day done on another date is named by its place on the path; its line asks 8 in 10;
//     p-hub-14: the pick on day 1 says it is the earlier levels;
//     p-hub-3: 聞きかるた's weak spots, counted once across the stages that share them (weakKeys);
//     p-dk-1: the play-test's synonym pairs never share a round; p-dk-4: 埼玉's さきたま and the spoken っ decoys are
//       gone from the bank; p-dk-5, p-hi-11: no word question the games ask numbers its options, and 移り変わり's
//       explanation says what the car sentence wanted.
//   The browser (the hub, Round's way back, Eyes):
//     p-hub-3, p-dk-12: the 苦手 tile and the weak sheet count each weak spot once and say 練習する only when a game can
//       practise; p-hub-4: no note on and after the exam day, an earlier day called so; p-hub-8: no ベスト 0;
//     p-hub-12 (K3): no Japanese on the hub or Eyes without lang="ja" (the why line, the weak counts, the notes, the
//       need lines); p-hub-14: day 1's top card; p-hub-6: the top card of a day done early;
//     p-hi-3, p-hi-4, p-ka-1: the start sheet: a set that cannot be dealt is closed with its need line and はじめる off;
//       the length chips say what the round holds (飛び石 Unit 1: 3, 5, 6 "of 8"); karuta's first day of words starts at
//       8, its chips 4 "of 5", 4 "of 8", 4 "of 12";
//     p-hi-9, p-hub-11 (layout): a closed set's need is one run of text; '· n of 9' never breaks;
//     p-ka-13: the settings sheet says what しずか and 読み上げを待つ do;
//     p-a11y-3 (K7): each of the hub's three sheets takes focus as it opens (the weak sheet on its heading), keeps Tab
//       inside, closes on Escape and gives focus back to its opener, the hub behind it inert;
//     p-hub-9, p-a11y-4 (K7): after 合格した or 今回はだめだった focus is on 次の目標; p-hub-5 (K4): a second tap 120 ms
//       after 今回はだめだった does not open Goal;
//     p-hub-10 (K6): a round asked for from 'Settings' goes back to the hub.
//   Screenshots (check/out/fix-hub-n1-*.png): the hub on day 1 and day 2 of a new plan, a closed set's lines, the
//   chips of a short unit, each sheet with its focus, Eyes after each answer; the inspector clean on each.
// Prints FIX HUB PASS.
// usage: YK_LEVEL=N1 bash run-app.sh fix-hub-n1.js
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { chromium } = require('playwright');
const { openBoard } = require('./rt-check.js');
const H = require('./games-helpers.js');

const ROOT = path.join(__dirname, '..');
const PROJECT = path.join(ROOT, 'yaoki-n1', 'project');
const TODAY = '2026-11-18';
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } return !!cond; };
const note = (msg) => console.log(msg);
const J = (x) => JSON.stringify(x);

/* the scripts the N1 app loads before its screens (yaoki-app/build.mjs), less those that need a page */
function scriptList() {
  const src = fs.readFileSync(path.join(ROOT, 'yaoki-app', 'build.mjs'), 'utf8');
  const m = /scripts: \[([^\]]*)\]/.exec(src.slice(src.indexOf('  N1: {')));
  return m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean).filter((f) => !/^(sfx|strokes|yk-write|yk-motion|yk-yaoki)\.js$/.test(f));
}
function load(today) {
  const window = { __ykToday: today || TODAY };
  const box = { window, location: { search: '', hostname: 'example' }, URLSearchParams, console };
  vm.createContext(box);
  for (const f of scriptList()) vm.runInContext(fs.readFileSync(path.join(PROJECT, f), 'utf8'), box, { filename: f });
  return { window, N: window.ykN1, G: window.ykGames };
}
/* a plan made on 2026-11-18 for 4 July 2027 with its first `done` days done (a day's parts all done) */
function planDone(N, o) {
  const p = N.make(Object.assign({ start: TODAY, exam: '2027-07-04', pace: 60, set: TODAY }, o.make || {}));
  p.days.forEach((x, i) => { if (i < (o.done || 0)) x.p = x.t === 0 ? { g: 3, k: 1, r: 1, l: 1 } : x.t === 1 ? { t: 1 } : { v: 1 }; });
  return p;
}
const allRight = (G, R) => { for (let s = G.advance(R); s; s = G.advance(R)) G.mark(R, 'right'); };

const { window: W, N, G } = load();

// ---------------------------------------------------------------- K1: which rounds count
{
  /* a set round of 4, all right: counted, a ring and a best (p-hub-2); 5 was the old least */
  const app = { plan: null, mistakes: [], games: G.sanitize({}) };
  const R = G.round('probe', { mode: 'set', set: 'p1', len: 4 }, app, TODAY);
  ok(R && R.items.length === 4, 'a set round asked at length 4 deals 4, got ' + (R && R.items.length));
  allRight(G, R);
  const f = G.finish(R, app, TODAY);
  ok(f.result.counted && f.result.ring && f.result.ring.added && J(f.games.rings['probe.p1']) === J([TODAY]) && f.result.best && f.result.best.isNew && J(f.games.bests['probe.p1']) === J([4, 4, TODAY]), 'p-hub-2: a 4-item set round at たいへんよくできました adds a ring and sets a best, got ' + J({ counted: f.result.counted, ring: f.result.ring, best: f.result.best }));
  ok(f.result.newRun && f.games.runs.probe === 4, 'a counted round of 4 sets the longest run, got ' + J(f.games.runs));
  /* 飛び石 at its shortest length: three sentences, counted (p-hi-2) */
  const demo = { plan: N.demo(), mistakes: [], games: G.sanitize({}) };
  const RI = G.round('ishi', { mode: 'set', set: 'u1', len: 5 }, demo, TODAY);
  ok(RI && RI.items.length === 3, '飛び石 Unit 1 at the length 5: 3 sentences, got ' + (RI && RI.items.length));
  if (RI) {
    allRight(G, RI);
    const fi = G.finish(RI, demo, TODAY);
    ok(fi.result.counted && fi.result.ring.added && fi.result.best && fi.result.best.isNew, 'p-hi-2: 飛び石\'s shortest round at the top tier adds a ring and a best, got ' + J({ counted: fi.result.counted, ring: fi.result.ring, best: fi.result.best }));
  }
  /* a read shown as text: no ring, no best and no longest run (p-ka-10) */
  const R2 = G.round('probe', { mode: 'set', set: 'p1', len: 5 }, app, TODAY);
  for (let s = G.advance(R2), k = 0; s; s = G.advance(R2), k++) { if (!k) G.mark(R2, 'nosound'); G.mark(R2, 'right'); }
  const f2 = G.finish(R2, app, TODAY);
  ok(!f2.result.counted && !f2.result.newRun && !f2.games.runs.probe && !f2.games.rings['probe.p1'] && !f2.games.bests['probe.p1'], 'p-ka-10: a round with a read shown as text sets no record, not the longest run, got ' + J({ counted: f2.result.counted, newRun: f2.result.newRun, runs: f2.games.runs }));
  /* a weak round: no record either */
  const keys = G.def('probe').items(G.ctx('probe', {}, app, TODAY)).slice(0, 4).map((x) => x.key);
  const gw = G.sanitize({ weak: { probe: { [keys[0]]: [1, 0, '2026-11-01'], [keys[1]]: [1, 0, '2026-11-02'], [keys[2]]: [1, 0, '2026-11-03'], [keys[3]]: [1, 0, '2026-11-04'] } } });
  const RW = G.round('probe', { mode: 'weak' }, { plan: null, games: gw }, TODAY);
  allRight(G, RW);
  const fw = G.finish(RW, { plan: null, games: gw }, TODAY);
  ok(!fw.result.counted && !fw.result.newRun && !fw.games.runs.probe, 'a weak round sets no record, got ' + J({ counted: fw.result.counted, runs: fw.games.runs }));
}

// ---------------------------------------------------------------- p-hub-8: a best of 0
{
  const app = { plan: null, mistakes: [], games: G.sanitize({}) };
  const R = G.round('probe', { mode: 'mix', len: 8 }, app, TODAY);
  for (let s = G.advance(R); s; s = G.advance(R)) G.mark(R, 'miss', { wrong: 'x' });
  const f = G.finish(R, app, TODAY);
  ok(f.result.clean === 0 && f.result.best && !f.result.best.isNew && J(f.games.bests['probe.mix']) === J([0, R.items.length, TODAY]), 'p-hub-8: a first round with nothing right first time keeps its record but is no new best, got ' + J(f.result.best));
}

// ---------------------------------------------------------------- K2: a set shown open can be played
{
  /* open means dealt, at that length: every game, stage, set and length, on new plans and the sample plan */
  const cases = [];
  for (const [label, plan, t] of [
    ['day 1', planDone(N, { done: 0 }), '2026-11-18'],
    ['day 2', planDone(N, { done: 1 }), '2026-11-19'],
    ['day 3', planDone(N, { done: 2 }), '2026-11-20'],
    ['day 8', planDone(N, { done: 7 }), '2026-11-25'],
    ['30 min, day 2', planDone(N, { done: 1, make: { pace: 30 } }), '2026-11-19'],
    ['the sample plan', N.demo(), TODAY],
  ]) cases.push([label, { plan, mistakes: [], games: G.sanitize({}) }, t]);
  let n = 0;
  let bad = 0;
  for (const [label, app, t] of cases) for (const id of G.GAMES) {
    const d = G.def(id);
    for (const st of d.stages ? d.stages.map((s) => s.id) : ['']) for (const L of [5, 8, 12]) {
      for (const s of G.sets(id, app, t, st, L)) {
        const dl = G.deal(id, { mode: 'set', set: s.id, stage: st, len: L }, app, t);
        n += 1;
        /* open is a round dealt, of the size shown; a set with its items met (its own min, which a game may set above
           what one length needs: 飛び石's seven sentences) is open exactly when it deals; a closed one says why */
        const wrong = (s.open && !(dl && s.size === dl.items.length)) || (s.n >= s.min && s.open !== !!dl) || (!s.open && !(s.need && s.need.ja && s.need.en));
        if (wrong) { bad += 1; if (bad <= 5) ok(false, 'K2: ' + label + ' ' + id + (st ? '.' + st : '') + ' set ' + s.id + ' at ' + L + ': open ' + s.open + ' (' + s.n + ' of ' + s.min + ') but the deal gives ' + (dl ? dl.items.length : 'none') + ', need ' + J(s.need)); }
      }
    }
  }
  ok(n > 1000 && !bad, 'K2: ' + n + ' sets, each shown open only when the engine deals it at that length, with a need line when not (' + bad + ' wrong)');

  /* p-ka-1: the first day of words deals 4 at every length (today's fill a round that has nothing older) */
  const p = N.make({ start: TODAY, exam: '2027-07-04', pace: 30, set: TODAY });
  p.days[0].p = { g: 3, r: 1, l: 1 };
  p.days[1].p = { k: 1 };
  const a1 = { plan: p, mistakes: [], games: null };
  const got = [];
  for (const st of ['word', 'sent']) for (const L of [5, 8, 12]) {
    const m = G.deal('karuta', { mode: 'mix', stage: st, len: L }, a1, '2026-11-19');
    const s = G.deal('karuta', { mode: 'set', set: 'u1', stage: st, len: L }, a1, '2026-11-19');
    got.push(st + L + ':' + (m ? m.items.length : 0) + '/' + (s ? s.items.length : 0));
  }
  const dk = [5, 8, 12].map((L) => { const d = G.deal('daruma', { mode: 'set', set: 'k1', len: L }, a1, '2026-11-19'); return d ? d.items.length : 0; });
  ok(got.every((x) => /:4\/4$/.test(x)) && J(dk) === J([4, 4, 4]), 'p-ka-1: the first day of words deals 4 at 5, 8 and 12 (karuta mix and Unit 1, daruma 漢字 1〜100), got ' + J(got) + ' ' + J(dk));
  const k8 = G.sets('karuta', a1, '2026-11-19', 'word', 8)[0];
  ok(k8.open && k8.size === 4, 'p-ka-1: karuta\'s Unit 1 is open at the default length 8, got ' + J(k8));

  /* p-hi-3: はんこ's Unit 1 on day 2 of a new plan, one lesson met (two questions a lesson at most): closed, with a need
     line (fr's needMore when the module gives one, else あと少し) */
  const a2 = { plan: planDone(N, { done: 1 }), mistakes: [], games: null };
  const u1 = G.sets('hanko', a2, '2026-11-19')[0];
  const more = (G.def('hanko').sets(G.ctx('hanko', {}, a2, '2026-11-19'))[0] || {}).needMore;
  ok(u1.id === 'u1' && u1.n >= 4 && !u1.open && u1.need && (more ? u1.need.ja === more.ja && u1.need.kind === 'step' : u1.need.ja === 'あと少し' && u1.need.kind === 'little'), 'p-hi-3: はんこ Unit 1 on day 2 is closed with its need line, got ' + J(u1));

  /* p-hi-4: 飛び石 Unit 1 on the sample plan holds 3, 5 and 6 at the lengths 5, 8 and 12 */
  const demo = { plan: N.demo(), mistakes: [], games: null };
  const iz = [5, 8, 12].map((L) => G.sets('ishi', demo, TODAY, '', L)[0].size);
  ok(J(iz) === J([3, 5, 6]), 'p-hi-4: 飛び石 Unit 1 says what each length deals: 3, 5, 6, got ' + J(iz));

  /* a set's gate and needMore, in C3's order, on a stand-in game (the probe's slot, in a context of its own) */
  const S = load();
  const base = S.G.def('probe');
  let gate = 0;
  let more2 = null;
  let zero = false;
  const at = '2026-11-10';
  S.G.register(Object.assign({}, base, {
    id: 'probe', hidden: true, ready: true,
    sets: () => [{ id: 'a', ja: 'A', en: 'A', min: 6, gate, needMore: more2 }, { id: 'b', ja: 'B', en: 'B', min: 4 }],
    need: (k) => ({ ja: 'あと' + k + '語で開きます', en: k + ' more words to meet' }),
    /* set a: eight items met (none while zero: a module that keeps every item closed behind its gate), all of one
       group, two at most a round (clash), so no round of it reaches 4; set b: six review items */
    items: (ctx) => base.items(ctx).slice(0, 14).map((x, i) => Object.assign({}, x, i < 8 ? { set: 'a', review: false, at: zero ? null : at, group: 'g' } : { set: 'b', group: 'h' + i })),
    clash: (x, chosen) => chosen.filter((c) => c.group === x.group).length >= 2,
  }));
  const sa = () => S.G.sets('probe', { plan: null, games: null }, TODAY, '', 8)[0];
  const mixHasA = () => { const d = S.G.deal('probe', { mode: 'mix', len: 8 }, { plan: null, games: null }, TODAY); return !!d && d.items.some((e) => e.item.set === 'a'); };
  gate = 1;
  let x = sa();
  ok(!x.open && x.need.n === 1 && x.need.kind === 'gate' && x.need.ja === 'あと1語で開きます' && !S.G.deal('probe', { mode: 'set', set: 'a', len: 8 }, { plan: null, games: null }, TODAY) && !mixHasA(), 'K2 gate: a set behind its gate is closed, its need the gate, and no round takes its items, got ' + J(x));
  gate = 3; zero = true;
  x = sa();
  ok(!x.open && x.n === 0 && x.need.n === 3, 'K2 gate (p-hub-7): a game that keeps every item closed behind its gate shows the gate as its count (3, not 6), got ' + J(x));
  gate = 0; zero = false;
  x = sa();
  ok(!x.open && x.n === 8 && x.need.kind === 'little' && x.need.ja === 'あと少し' && x.need.en === 'A little more to meet first', 'K2: met but no round dealt (the clash keeps it under 4), no needMore: あと少し, got ' + J(x));
  more2 = { ja: 'あと1課で開きます', en: '1 more lesson to meet' };
  x = sa();
  ok(!x.open && x.need.kind === 'step' && x.need.ja === more2.ja && x.need.en === more2.en, 'K2: needMore from the game\'s sets(), got ' + J(x));

  /* p-hub-7 on the real 聞きかるた: a day 1 of 5 words with five readings. Its need moves with the words met once the
     module gives a gate (fr's part of K2) */
  const k1 = { plan: planDone(N, { done: 1 }), mistakes: [], games: null };
  const kset = G.def('karuta').sets(G.ctx('karuta', { stage: 'word' }, k1, '2026-11-19'))[0] || {};
  const ks = G.sets('karuta', k1, '2026-11-19', 'word')[0];
  if (typeof kset.gate === 'number') ok(!ks.open && ks.need && ks.need.n === Math.max(kset.gate, 1) && ks.need.n < 6, 'p-hub-7: 聞きかるた\'s need on day 2 counts what is still to meet (its gate ' + kset.gate + '), got ' + J(ks.need));
  else note('p-hub-7: 聞きかるた gives no gate yet (fr\'s part of K2); the engine\'s handling is proved on the stand-in above. Its need now: ' + J(ks.need));
}

// ---------------------------------------------------------------- K6: where a round goes back to
{
  const s1 = G.sanitize({ now: { g: 'daruma', mode: 'mix', from: 'Settings' } });
  const s2 = G.sanitize({ now: { g: 'daruma', mode: 'mix', from: 'WeekTest' } });
  const s3 = G.sanitize({ now: { g: 'daruma', mode: 'mix', from: 'Today' } });
  let saved = null;
  const props = { app: { plan: null, games: null }, save: (p) => { saved = p.games; }, go: () => {} };
  G.play(props, { g: 'daruma', mode: 'mix' }, 'Foo');
  ok(s1.now.from === 'Games' && s2.now.from === 'WeekTest' && s3.now.from === 'Today' && saved && saved.now.from === 'Games', 'p-hub-10: from is Games, Today or WeekTest, anything else the hub, got ' + J([s1.now.from, s2.now.from, s3.now.from, saved && saved.now.from]));
}

// ---------------------------------------------------------------- p-hub-6, p-dk-13, p-hub-14: the pick's lines
{
  const ahead = N.make({ start: '2026-11-22', exam: '2027-07-04', pace: 60 });
  ahead.days.forEach((x, i) => { if (i < 5) x.p = x.t === 0 ? { g: 3, k: 1, r: 1, l: 1 } : x.t === 1 ? { t: 1 } : { v: 1 }; });
  const ga = G.sanitize({ stamped: { [ahead.days[3].d]: '2026-11-24', [ahead.days[4].d]: '2026-11-24' } });
  const pk = G.pick({ plan: ahead, mistakes: [], games: ga }, '2026-11-25');
  ok(pk && pk.mode === 'day' && pk.why.ja === '第1週・5日目の漢字' && /^The kanji of week 1, day 5, a day later\. /.test(pk.why.en), 'p-hub-6: the days of 25 and 26 Nov done on 24 Nov: on 25 Nov the warm-up is named by its place, a day later, got ' + J(pk && pk.why));
  ok(pk && /Get 8 in 10 right first time and its 済 gets a はなまる\.$/.test(pk.why.en) && !/Clean/.test(pk.why.en), 'p-dk-13: the warm-up\'s line asks 8 in 10, not "clean", got ' + J(pk && pk.why.en));
  const day1 = G.pick({ plan: planDone(N, { done: 0 }), mistakes: [], games: null }, TODAY);
  ok(day1 && day1.mode === 'mix' && day1.early && day1.why.en === 'The earlier levels, to warm up while your lessons begin', 'p-hub-14: day 1\'s pick says it is the earlier levels, got ' + J(day1));
  const later = G.pick({ plan: N.demo(), mistakes: [], games: G.sanitize({ hana: {} }) }, TODAY);
  ok(later && later.mode === 'mix' && !later.early && later.why.en === 'A spaced mix of what you have met', 'a mix of what was met keeps its line, got ' + J(later && later.why));
}

// ---------------------------------------------------------------- p-hub-3: karuta's weak spots once
const KW = { 'w.u1l1.15': [1, 0, '2026-11-10'], 'w.u1l1.18': [1, 0, '2026-11-11'] };
{
  const app = { plan: N.demo(), mistakes: [], games: G.sanitize({ weak: { karuta: KW } }) };
  const w = G.weakKeys('karuta', app, TODAY, 'word');
  const s = G.weakKeys('karuta', app, TODAY, 'sent');
  ok(w.length === 2 && J(w.slice().sort()) === J(s.slice().sort()), 'p-hub-3: ことば and 文 take the same two weak spots (one set of keys), got ' + J([w, s]));
}

// ---------------------------------------------------------------- the data and the content
{
  const D = W.__ykGameData.kai;
  const byWord = {};
  D.pairs.forEach((k) => { const q = N.item(k); if (q) byWord[q.word] = k; });
  const apart = new Set(D.apart.map((p) => p.slice().sort().join('|')));
  /* the play-test's pairs, then those of the review's own reading (彼は知らん顔をしてばかりだった, 判定は適切だった …) */
  const need = [['早急', '間髪を入れず'], ['早急', '迅速'], ['間髪を入れず', '迅速'], ['判然としない', 'うやむや'], ['果敢', 'いっそ'], ['得体の知れない', 'うさんくさい'], ['揉み消す', '隠蔽'], ['寝食を忘れる', 'ひたすら'], ['無意識', 'おのずと'], ['日増しに', 'じわじわ'], ['格段に', '群を抜く'],
    ['そっぽを向く', 'とぼける'], ['行き詰まる', '停滞'], ['妥当', '公正'], ['相次ぐ', '再三'], ['相次ぐ', 'ひっきりなし'], ['奮起', '意気込む']];
  const left = need.filter(([a, b]) => !(byWord[a] && byWord[b] && apart.has([byWord[a], byWord[b]].sort().join('|'))));
  ok(!left.length && D.apart.length >= 347, 'p-dk-1: the play-test\'s synonym pairs never share a round (' + D.apart.length + ' never together), left: ' + J(left));
  /* 早急's field can no longer hold すぐさま: no deal on any plan puts 間髪を入れず beside 早急 */
  const dk = W.__ykGameData.daruma;
  const kb = W.__ykN1.kanji;
  const sai = kb[177] && kb[177].w[0];
  ok(sai && sai.w === '埼玉' && sai.x.indexOf('さきたま') < 0, 'p-dk-4: 埼玉\'s wrong readings hold no さきたま, got ' + J(sai && sai.x));
  const spoken = { '奪三振': 'だっさんしん', '吸血鬼': 'きゅうけっき', '錬金術師': 'れんきんじゅっし', '前立腺': 'ぜんりっせん' };
  const still = [];
  kb.forEach((k) => (k.w || []).forEach((w) => { if (spoken[w.w] && w.x.indexOf(spoken[w.w]) >= 0) still.push(w.w); }));
  const rv = (W.__ykN1.review.kanji || []);
  rv.forEach((k) => (k.w || []).forEach((w) => { if ((w.w === '警察署' && w.x.indexOf('けいさっしょ') >= 0) || (w.w === '靴下' && w.x.indexOf('くっした') >= 0)) still.push(w.w); }));
  ok(!still.length && !!dk, 'p-dk-4: the spoken っ forms are no wrong reading (奪三振, 吸血鬼, 錬金術師, 前立腺, 警察署, 靴下), still: ' + J(still));
  /* no word question the games ask numbers its options (貝あわせ's six shells and はんこ's shuffled sentences number
     nothing) */
  const numbered = [];
  W.__ykN1.lessons.forEach((l) => ['vocab', 'vocab2'].forEach((part) => (Array.isArray(l[part]) ? l[part] : []).forEach((w) => { if (w && w.q && /\b[Oo]ptions? [1-4]\b/.test(String(w.q.why || ''))) numbered.push(w.w); })));
  const q1 = N.item(byWord['寸暇を惜しんで'] || 'w.u3l1.17');
  ok(!numbered.length && q1 && /時間を無駄にして is the opposite/.test(q1.why), 'p-dk-5: no word question names an option by its number, got ' + J(numbered.slice(0, 5)));
  let mv = null;
  W.__ykN1.lessons.forEach((l) => ['vocab', 'vocab2'].forEach((part) => (Array.isArray(l[part]) ? l[part] : []).forEach((w) => { if (w && w.w === '移り変わり' && w.q) mv = w.q.why; })));
  ok(mv && /速い車/.test(mv) && !/a car is fast/.test(mv), 'p-hi-11: 移り変わり\'s explanation says what the car sentence wanted, got ' + J(mv));
}

// ---------------------------------------------------------------- the browser
/* the address of a screen in test mode */
function url(o) {
  let q = 'screen=' + (o.screen || 'Games');
  const plan = o.plan === undefined ? 'demo' : o.plan;
  if (plan === 'demo') q += '&plan=demo&day=' + (o.open == null ? 17 : o.open);
  else if (plan) q += '&plan=' + H.enc(plan) + (o.open != null ? '&day=' + o.open : '');
  q += '&ykdate=' + (o.date || TODAY);
  if (o.games) q += '&games=' + H.enc(o.games);
  return 'TShell.dc.html?' + q;
}
const allLogs = [];
async function open(browser, o = {}) {
  const prep = async (page) => { await page.addInitScript((f) => { window.__ykGamesFast = f; }, o.fast == null ? 20 : o.fast); };
  const r = await openBoard(browser, url(o), '', prep, { touch: !!o.touch });
  allLogs.push([o.name || url(o).slice(0, 80), r.logs]);
  await r.page.waitForSelector(o.screen && o.screen !== 'Games' ? '#yk-stage' : '[data-yk-hub]', { timeout: 8000 });
  await r.page.waitForTimeout(150);
  return r.page;
}
const hub = (page) => page.evaluate(() => (window.ykHub ? window.ykHub.state() : null));
const text = async (page, sel) => ((await page.locator(sel).first().textContent()) || '').replace(/\s+/g, ' ').trim();
const focused = (page) => page.evaluate(() => { const a = document.activeElement; return a ? (a.getAttribute('data-yk-chip') || a.getAttribute('data-yk-tile') || a.getAttribute('data-yk-open') || a.getAttribute('data-yk-next') && 'next' || a.getAttribute('data-k') || a.getAttribute('aria-label') || a.tagName) + '|' + (a.closest('[data-yk-over]') ? a.closest('[data-yk-over]').getAttribute('data-yk-over') : '') : ''; });
async function look(page, name, what) {
  const info = await H.snap(page, 'fix-hub-n1-' + name);
  ok(H.clean(info), what + ': the inspector: ' + J(info.issues.concat(info.errors)));
  if (info.pad.length) note('PAD WARNING (' + what + ') ' + J(info.pad));
  return info;
}
/* the visible Japanese of the page that no lang="ja" covers (a11y-6, K3) */
const noLang = (page) => page.evaluate(() => {
  const JA = /[぀-ヿ㐀-鿿]/;
  const out = [];
  const walk = document.createTreeWalker(document.querySelector('#yk-stage') || document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = n.nodeValue.trim();
    if (!t || !JA.test(t)) continue;
    const el = n.parentElement;
    if (!el || el.closest('[aria-hidden="true"]') || !el.getClientRects().length) continue;
    const l = el.closest('[lang]');
    if (!l || l.getAttribute('lang') !== 'ja') out.push(t.slice(0, 60));
  }
  return out;
});

(async () => {
  const browser = await chromium.launch();

  // ---------- day 1 and day 2 of a new plan: the hub, its top card, a closed tile ----------
  {
    const p0 = planDone(N, { done: 0 });
    const page = await open(browser, { name: 'day 1', plan: p0, open: 0, date: TODAY });
    ok((await text(page, '[data-yk-why]')) === 'The earlier levels, to warm up while your lessons begin', 'p-hub-14: day 1\'s top card says the earlier levels, got ' + J(await text(page, '[data-yk-why]')));
    ok(J(await noLang(page)) === '[]', 'p-hub-12: the hub on day 1: no Japanese without lang="ja", got ' + J(await noLang(page)));
    await look(page, 'day1', 'the hub on day 1 of a new plan');
    await page.close();
    const p1 = planDone(N, { done: 1 });
    const page2 = await open(browser, { name: 'day 2', plan: p1, open: 1, date: '2026-11-19' });
    const tiles = (await hub(page2)).tiles;
    const ka = tiles.find((t) => t.id === 'karuta');
    note('day 2: tiles ' + J(tiles.map((t) => t.id + ':' + t.state + (t.need ? ' ' + t.status : ''))));
    await look(page2, 'day2', 'the hub on day 2 of a new plan');
    /* p-hi-3: はんこ → セット on day 2: Unit 1 is closed with its need line, はじめる off */
    await page2.locator('[data-yk-tile="hanko"]').click();
    await page2.waitForTimeout(250);
    await page2.locator('[data-yk-chip="mode-set"]').click();
    await page2.waitForTimeout(200);
    /* the sheet opens on the first set it can deal (復習); Unit 1 is the first of the stepper */
    for (let k = 0; k < 9 && !(await page2.locator('[data-yk-step="prev"]').isDisabled()); k++) { await page2.locator('[data-yk-step="prev"]').click(); await page2.waitForTimeout(120); }
    const st = await hub(page2);
    const needLine = await page2.locator('[data-yk-need="u1"]').count() ? await text(page2, '[data-yk-need="u1"]') : '';
    ok(st.req && st.req.set === 'u1' && !st.can && needLine.length > 0 && (await page2.locator('[data-yk-set="u1"] [role="img"]').count()) === 0, 'p-hi-3: はんこ Unit 1 on day 2 shows its need, not its rings, and はじめる is off, got ' + J({ can: st.can, need: needLine }));
    ok(J(await noLang(page2)) === '[]', 'p-hub-12: the start sheet with a need line: no Japanese without lang="ja", got ' + J(await noLang(page2)));
    await look(page2, 'day2-hanko-u1', 'はんこ Unit 1 closed on day 2');
    await page2.close();
    void ka;
  }

  // ---------- p-ka-1: karuta's first day of words starts at the default length ----------
  {
    const p = N.make({ start: TODAY, exam: '2027-07-04', pace: 30, set: TODAY });
    p.days[0].p = { g: 3, r: 1, l: 1 };
    p.days[1].p = { k: 1 };
    const page = await open(browser, { name: 'karuta day 1', plan: p, open: 1, date: '2026-11-19' });
    await page.locator('[data-yk-tile="karuta"]').click();
    await page.waitForTimeout(250);
    let st = await hub(page);
    ok(st.sheet === 'start' && st.can && st.size === 4 && st.req.len === 8, 'p-ka-1: karuta\'s start sheet on the first day of words can start at 8 (a round of 4), got ' + J({ can: st.can, size: st.size, req: st.req }));
    ok(J(st.chips.map((c) => c.label + (c.off ? '(off)' : ''))) === J(['4', '4', '4']), 'p-ka-1: each length says the 4 it would deal, got ' + J(st.chips));
    /* three chips of 4 are still told apart: each says its length under the count */
    ok(J(st.chips.map((c) => c.sub)) === J(['of 5', 'of 8', 'of 12']), 'p-ka-1: under each 4, "of" its length, got ' + J(st.chips.map((c) => c.sub)));
    await page.locator('[data-yk-chip="mode-set"]').click();
    await page.waitForTimeout(150);
    st = await hub(page);
    ok(st.can && st.size === 4, 'p-ka-1: Unit 1 starts too, got ' + J({ can: st.can, size: st.size }));
    await page.close();
  }

  // ---------- p-hi-4, p-hi-9: the length chips, a closed set's lines ----------
  {
    const page = await open(browser, { name: 'ishi sheet' });
    await page.locator('[data-yk-tile="ishi"]').click();
    await page.waitForTimeout(250);
    await page.locator('[data-yk-chip="mode-set"]').click();
    await page.waitForTimeout(150);
    let st = await hub(page);
    ok(st.req.set === 'u1' && J(st.chips.map((c) => c.label)) === J(['3', '5', '6']) && J(st.chips.map((c) => c.sub)) === J(['', '', 'of 8']) && st.chips[2].aria === '6 a round (8 where there are enough)', 'p-hi-4: 飛び石 Unit 1\'s chips say 3, 5 and 6, the last named for what it is, got ' + J(st.chips));
    await look(page, 'ishi-u1-chips', '飛び石 Unit 1, its chips');
    for (let k = 0; k < 4; k++) { await page.locator('[data-yk-step="next"]').click(); await page.waitForTimeout(120); }
    st = await hub(page);
    const line = page.locator('[data-yk-need="' + st.req.set + '"]');
    /* the need: the lock, then one box holding the Japanese and the English, which wrap together as one line of text */
    const box = await line.evaluate((el) => { const t = el.children[1]; return { kids: el.children.length, both: !!t && t.querySelectorAll(':scope > span').length === 2 && !!t.querySelector('span[lang="ja"]') }; }).catch(() => null);
    const pos = await page.locator('[data-yk-set] span[style*="nowrap"]').first().evaluate((el) => ({ ws: getComputedStyle(el).whiteSpace, lines: new Set(Array.prototype.map.call(el.getClientRects(), (r) => Math.round(r.top))).size })).catch(() => null);
    ok(st.req.set === 'u5' && !st.can && box && box.kids === 2 && box.both && pos && pos.ws === 'nowrap' && pos.lines === 1, 'p-hi-9: a closed set\'s need is one run of text after its lock, and its place in the sets never breaks, got ' + J({ set: st.req.set, box, pos }));
    ok(st.chips.every((c) => !c.off), 'a set that deals at no length leaves the length chips as they are, got ' + J(st.chips));
    await look(page, 'ishi-u5-closed', '飛び石 Unit 5, closed');
    /* K7: Enter on › to the last set turns it off; focus goes to ‹, never to the page */
    await page.locator('[data-yk-step="next"]').focus();
    for (let k = 0; k < 8 && !(await page.locator('[data-yk-step="next"]').isDisabled()); k++) { await page.keyboard.press('Enter'); await page.waitForTimeout(120); }
    const fz = await page.evaluate(() => { const a = document.activeElement; return { step: a && a.getAttribute('data-yk-step'), last: document.querySelector('[data-yk-step="next"]').disabled }; });
    ok(fz.last && fz.step === 'prev', 'K7: › pressed to the last set hands focus to ‹, got ' + J(fz));
    await page.close();
  }

  // ---------- p-hub-3, p-dk-12: the 苦手 tile and the weak sheet ----------
  {
    const page = await open(browser, { name: 'karuta weak', games: { weak: { karuta: KW } } });
    let st = await hub(page);
    ok(st.weak && st.weak.tile === '2 · practise from 3' && !st.weak.can, 'p-hub-3, p-dk-12: two karuta words missed: the tile says 2 and practise from 3, got ' + J(st.weak && st.weak.tile));
    const row = st.weak.rows.find((r) => r.id === 'karuta');
    ok(row && row.count === '2 weak spots · practise from 3' && row.off, 'p-hub-3: the karuta row counts each word once, got ' + J(row));
    await page.close();
    const page2 = await open(browser, { name: 'daruma kai weak', games: { weak: { daruma: { 'k.0.0': [1, 0, '2026-11-10'], 'k.1.0': [1, 0, '2026-11-11'] }, kai: { 'w.u1l1.2': [1, 0, '2026-11-12'] } } } });
    st = await hub(page2);
    ok(st.weak.tile === '3 · practise from 3' && !st.weak.can && (await page2.locator('[data-yk-status="weak"]').evaluate((el) => getComputedStyle(el).color)) === 'rgb(90, 99, 130)', 'p-dk-12: 2 in Daruma and 1 in 貝あわせ: no 練習する, in grey, got ' + J(st.weak.tile));
    const wAria = await page2.locator('[data-yk-tile="weak"]').getAttribute('aria-label');
    ok(wAria === 'Weak spots: 3 from your rounds; you can practise them once one game has 3. Opens the list', 'p-dk-12: the tile\'s name says when practice opens, got ' + J(wAria));
    await page2.close();
    const KW3 = Object.assign({ 'w.u1l1.12': [1, 0, '2026-11-12'] }, KW);
    const page3 = await open(browser, { name: 'karuta weak 3', games: { weak: { karuta: KW3 } } });
    st = await hub(page3);
    const r3 = st.weak.rows.find((r) => r.id === 'karuta');
    ok(st.weak.tile === '3 · 練習する · Practise' && st.weak.can && r3 && r3.count === '3 weak spots · Practise deals ことば' && !r3.off, 'p-hub-3: three words: 3, and which stage Practise deals, got ' + J([st.weak.tile, r3]));
    await page3.locator('[data-yk-tile="weak"]').click();
    await page3.waitForTimeout(300);
    ok(J(await noLang(page3)) === '[]', 'p-hub-12: the weak sheet\'s counts carry lang="ja" on ことば, got ' + J(await noLang(page3)));
    await page3.close();
  }

  // ---------- p-hub-4: the note on and after the exam day ----------
  {
    const p = planDone(N, { done: 150 });
    for (const [date, want] of [['2027-07-04', 0], ['2027-07-10', 0], ['2027-06-01', 1]]) {
      const page = await open(browser, { name: 'behind ' + date, plan: p, open: 150, date });
      const n = await page.locator('[data-yk-spread]').count();
      const kind = n ? await page.locator('[data-yk-spread]').getAttribute('data-yk-spread') : '';
      ok(n === want && (!n || (kind === 'past' && (await text(page, '[data-yk-spread]')).indexOf('前の見開きがまだです') === 0)), 'p-hub-4: ' + date + ': ' + (want ? 'an earlier day first' : 'no note on or after the exam day') + ', got ' + J({ n, kind }));
      await page.close();
    }
  }

  // ---------- p-hub-6, p-hub-12: the top card of a day done early ----------
  {
    const ahead = N.make({ start: '2026-11-22', exam: '2027-07-04', pace: 60 });
    ahead.days.forEach((x, i) => { if (i < 5) x.p = x.t === 0 ? { g: 3, k: 1, r: 1, l: 1 } : x.t === 1 ? { t: 1 } : { v: 1 }; });
    const page = await open(browser, { name: 'ahead', plan: ahead, open: 5, date: '2026-11-25', games: { stamped: { [ahead.days[3].d]: '2026-11-24', [ahead.days[4].d]: '2026-11-24' } } });
    const title = await text(page, '[data-yk-title]');
    const why = await text(page, '[data-yk-why]');
    const ja = await page.locator('[data-yk-why] span[lang="ja"]').allTextContents();
    ok(title === 'だるま落とし · 第1週・5日目の漢字' && /^The kanji of week 1, day 5, a day later\./.test(why) && J(ja) === J(['済', 'はなまる']), 'p-hub-6, p-hub-12: the warm-up of a day done early, by its place, its 済 and はなまる in lang="ja", got ' + J({ title, why, ja }));
    ok((await page.locator('[data-yk-top] a[data-k="go"]').getAttribute('aria-label')) === 'Start Daruma drop, the kanji of week 1, day 5', 'p-hub-6: はじめる is named for the day as the card names it');
    await look(page, 'ahead', 'the warm-up of a day done early');
    await page.close();
  }

  // ---------- p-hub-8: no best of 0 ----------
  {
    const page = await open(browser, { name: 'best 0', games: { bests: { 'daruma.mix': [0, 8, '2026-11-17'], 'daruma.k1': [0, 5, '2026-11-17'] }, now: { g: 'daruma', mode: 'set', set: 'k1', day: '', stage: '', len: 8, from: 'Games' } } });
    const t = (await hub(page)).tiles.find((x) => x.id === 'daruma');
    ok(t && t.status.indexOf('ベスト') < 0, 'p-hub-8: the Daruma tile shows no ベスト 0/8, got ' + J(t && t.status));
    await page.locator('[data-yk-tile="daruma"]').click();
    await page.waitForTimeout(250);
    const set = (await text(page, '[data-yk-set]'));
    ok((await hub(page)).req.set === 'k1' && set.indexOf('ベスト') < 0, 'p-hub-8: the set\'s line shows no ベスト 0/5, got ' + J(set));
    await page.close();
  }

  // ---------- p-ka-13: the settings sheet's notes ----------
  {
    const page = await open(browser, { name: 'settings' });
    await page.locator('[data-yk-open="settings"]').click();
    await page.waitForTimeout(300);
    const sfx = await text(page, '[data-yk-note="sfx"]');
    const wait = await text(page, '[data-yk-note="wait"]');
    ok(/Quiet plays every effect but the key clicks and swishes/.test(sfx) && /each read waits until you tap play, so VoiceOver never talks over it/.test(wait), 'p-ka-13: the settings sheet says what しずか and 読み上げを待つ do, got ' + J([sfx, wait]));
    ok(J(await noLang(page)) === '[]', 'p-hub-12: the settings sheet: no Japanese without lang="ja", got ' + J(await noLang(page)));
    await page.close();
  }

  // ---------- p-a11y-3 (K7): each sheet is modal for a keyboard ----------
  {
    const page = await open(browser, { name: 'keyboard' });
    for (const [opener, sheet] of [['[data-yk-tile="daruma"]', 'start'], ['[data-yk-open="settings"]', 'settings'], ['[data-yk-tile="weak"]', 'weak']]) {
      await page.locator(opener).focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(350);
      const f0 = await focused(page);
      ok(f0.endsWith('|' + sheet) && !/\|$/.test(f0), sheet + ' sheet: focus goes into it as it opens, got ' + J(f0));
      /* the weak sheet is a list to read: it opens on its heading, not on the notebook at its foot (nothing to practise) */
      if (sheet === 'weak') ok(f0 === 'H2|weak', 'weak sheet: it opens on its heading, got ' + J(f0));
      const under = await page.evaluate(() => ['[data-d="head"]', '[data-d="list"]', 'nav[aria-label="Main"]'].map((s) => document.querySelector('[data-yk-hub] ' + s).inert));
      ok(under.every(Boolean), sheet + ' sheet: the hub behind it is inert, got ' + J(under));
      let out = 0;
      for (let k = 0; k < 24; k++) { await page.keyboard.press('Tab'); if (!(await focused(page)).endsWith('|' + sheet)) out += 1; }
      for (let k = 0; k < 6; k++) { await page.keyboard.press('Shift+Tab'); if (!(await focused(page)).endsWith('|' + sheet)) out += 1; }
      ok(out === 0, sheet + ' sheet: Tab and Shift+Tab stay inside it, ' + out + ' presses left it');
      if (sheet === 'start') await look(page, 'sheet-focus-' + sheet, 'the start sheet with its focus');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      const st = await hub(page);
      const back = await page.evaluate((sel) => document.activeElement === document.querySelector(sel), opener);
      ok(st.sheet === '' && back, sheet + ' sheet: Escape closes it and focus goes back to its opener, got ' + J({ sheet: st.sheet, back, focus: await focused(page) }));
    }
    /* closing with a tap gives focus back too */
    await page.locator('[data-yk-open="settings"]').click();
    await page.waitForTimeout(300);
    await page.locator('[data-yk-sheet="settings"] button[data-k="close"]').click();
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => document.activeElement === document.querySelector('[data-yk-open="settings"]')), 'settings sheet: とじる gives focus back to ⚙');
    await page.close();
  }

  // ---------- p-hub-10 (K6): a round asked for from a screen that is not a way back ----------
  {
    const page = await open(browser, { name: 'from Settings', screen: 'Round', games: { now: { g: 'daruma', mode: 'mix', set: '', day: '', stage: '', len: 5, from: 'Settings' } } });
    await H.waitPhase(page, ['ask', 'empty'], 8000);
    const now = await page.evaluate(() => window.ykShell.state().games.now);
    ok(now && now.from === 'Games', 'p-hub-10: games.now.from "Settings" is read as the hub, got ' + J(now && now.from));
    await page.locator('[aria-label="Quit the round"]').click();
    await page.waitForTimeout(200);
    await page.locator('[role="dialog"][aria-label="Quit the round?"] a[data-k="go"]').click();
    await page.waitForTimeout(600);
    ok(await page.evaluate(() => window.ykShell.state().screen) === 'Games' && (await page.locator('[data-yk-hub]').count()) === 1, 'p-hub-10: Quit goes back to the hub');
    await page.close();
  }

  // ---------- Eyes: focus after the answer (p-hub-9), a second tap (p-hub-5), lang (p-hub-12) ----------
  {
    for (const which of ['pass', 'fail']) {
      const page = await open(browser, { name: 'eyes ' + which, screen: 'Eyes', date: '2026-12-09' });
      await page.waitForSelector('[data-yk-eyes]', { timeout: 6000 });
      ok(J(await noLang(page)) === '[]', 'p-hub-12: Eyes asking: no Japanese without lang="ja", got ' + J(await noLang(page)));
      await page.locator(which === 'pass' ? '[data-yk-pass]' : '[data-yk-fail]').focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(400);
      const f = await page.evaluate(() => (document.activeElement && document.activeElement.getAttribute('data-yk-next')) || (document.activeElement && document.activeElement.tagName));
      ok(f === '1', 'p-hub-9: after ' + which + ' by Enter, focus is on 次の目標, got ' + J(f));
      await page.waitForTimeout(which === 'pass' ? 800 : 300);
      ok(J(await noLang(page)) === '[]', 'p-hub-12: Eyes after ' + which + ': no Japanese without lang="ja", got ' + J(await noLang(page)));
      await look(page, 'eyes-' + which, 'Eyes after ' + which);
      await page.close();
    }
    /* two touch taps 120 ms apart on 今回はだめだった: the second lands on 次の目標 and is not taken */
    const page = await open(browser, { name: 'eyes double', screen: 'Eyes', date: '2026-12-09', touch: true });
    await page.waitForSelector('[data-yk-fail]', { timeout: 6000 });
    const b = await page.locator('[data-yk-fail]').boundingBox();
    const x = b.x + b.width / 2;
    const y = b.y + b.height / 2;
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(120);
    const under = await page.evaluate(([px, py]) => { const el = document.elementFromPoint(px, py); return el && el.closest('[data-yk-next]') ? 'next' : el ? el.tagName : ''; }, [x, y]);
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(500);
    const sc = await page.evaluate(() => window.ykShell.state().screen);
    const ph = await page.evaluate(() => (window.ykEyes ? window.ykEyes.state().phase : ''));
    ok(under === 'next' && sc === 'Eyes' && ph === 'fail', 'p-hub-5: a second tap 120 ms after 今回はだめだった, on 次の目標 now under it, does not open Goal, got ' + J({ under, screen: sc, phase: ph }));
    /* and once settled, 次の目標 opens Goal */
    await page.waitForTimeout(300);
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(500);
    ok(await page.evaluate(() => window.ykShell.state().screen) === 'Goal', '次の目標 opens Goal once the buttons have settled');
    await page.close();
  }

  await browser.close();
  const logs = allLogs.filter(([, l]) => l.length);
  ok(!logs.length, 'the console is clean, got ' + J(logs.slice(0, 3)));
  console.log(fails ? 'FIX HUB: ' + fails + ' problem(s)' : 'FIX HUB PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
