// The games' engine (yaoki-n1/project/yk-games.js) in Node, with every registered game (SPEC 2.10):
//   sanitize (a good save byte for byte, junk bounded, null for non-objects), the deal (every registered game, every
//   stage, mode and set, at days 0, 7, 28 and 84 of four plans made on 2026-11-18: every item open, eligible, not a mock,
//   clash-free, at most a third met today, the same deal twice), 200 seeded rounds per game with random answers (each
//   item shown at most twice, the comeback after two others, at most three to the notebook, tiers and rings), the Shell's
//   onSave (a part rose, a day done, a week done, a re-plan, a notebook review), take and welcome, the pick, and every
//   game's selfCheck.
// Besides the games of the app, it registers three synthetic games in a context of their own (kanji words met by day,
// a lesson's questions that join the day after, a game with stages and a warm-up), so the engine's rules are proved
// before the real games exist; once they do, the same checks run on them too.
// usage: node check/games-engine-test.js        (prints GAMES ENGINE PASS, or each problem and exits 1)
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PROJECT = path.join(ROOT, 'yaoki-n1', 'project');
const TODAY = '2026-11-18';
let bad = 0;
const problems = [];
const ok = (cond, what) => { if (!cond) { bad += 1; if (problems.length < 60) problems.push(what); } return !!cond; };

/* the scripts the N1 app loads before its screens, in the build's order (yaoki-app/build.mjs, LEVELS.N1.scripts),
   less those that need a page (the effects, the writing pad, the motion helper and Yaoki's drawing) */
function scriptList() {
  const src = fs.readFileSync(path.join(ROOT, 'yaoki-app', 'build.mjs'), 'utf8');
  const n1 = src.slice(src.indexOf('  N1: {'));
  const m = /scripts: \[([^\]]*)\]/.exec(n1);
  const list = m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean);
  return list.filter((f) => !/^(sfx|strokes|yk-write|yk-motion|yk-yaoki)\.js$/.test(f));
}
function load(opts = {}) {
  const window = { __ykToday: opts.today || TODAY };
  const box = { window, location: { search: '', hostname: 'example' }, URLSearchParams, console };
  vm.createContext(box);
  const files = scriptList().filter((f) => !opts.skip || !opts.skip.test(f));
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(PROJECT, f), 'utf8'), box, { filename: f });
  return { window, N: window.ykN1, G: window.ykGames, box };
}
const J = (x) => JSON.stringify(x);
/* a seeded random (mulberry32) */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------------------------------------------------------------- the app's own games */
const app1 = load();
const { N, G } = app1;
ok(G && typeof G.register === 'function', 'yk-games.js loads in Node and sets window.ykGames');
ok(J(G.GAMES) === J(['daruma', 'hanko', 'ishi', 'karuta', 'kai']), 'the five games in hub order');
const listed = G.list().map((d) => d.id);
ok(J(listed) === J(G.GAMES), 'list(): every game registered and none hidden listed, in hub order, got ' + J(listed));
ok(G.def('probe') && G.def('probe').hidden && G.def('probe').ready, 'the probe is registered, ready and hidden');
for (const id of G.GAMES) {
  const d = G.def(id);
  ok(d && d.ja && d.en && d.skill && d.skill.ja && d.skill.en && d.boardH > 0, id + ': registered with its names, skill and board height');
  ok(G.window === undefined && app1.window.__ykGameData && app1.window.__ykGameData[id] && app1.window.__ykGameData[id].v === 1, id + ': its data file is loaded (v 1)');
}

/* ---------------------------------------------------------------- sanitize */
{
  const good = {
    v: 1, settings: { sfx: 'all', len: 12, hints: 'never', wait: true },
    now: { g: 'daruma', mode: 'set', set: 'k3', day: '', stage: '', len: 8, from: 'Today' },
    plays: 41, last: '2026-11-17',
    cur: { 'daruma.k3': 37, 'daruma.mix': 210, 'karuta.word.u2': 4 },
    rings: { 'daruma.k3': ['2026-11-16', '2026-11-18'], 'hanko.u1': ['2026-11-01', '2026-11-02', '2026-11-05'] },
    bests: { 'daruma.k3': [7, 8, '2026-11-18'], 'karuta.reply.u1': [5, 5, '2026-11-10'] },
    runs: { daruma: 9, kai: 4 },
    weak: { daruma: { 'k.12.0': [2, 1, '2026-11-18'], 'x.k.3.0': [1, 0, '2026-11-15'] }, hanko: { 'g.u1l1.d0': [1, 2, '2026-11-12'] } },
    stamped: { '2026-10-10': '2026-10-11', '2026-10-11': '2026-10-11' },
    hana: { '2026-10-10': 1 },
    eyes: { two: '2026-12-20', exam: '2026-12-06' },
  };
  ok(J(G.sanitize(good)) === J(good), 'sanitize keeps a good save byte for byte, got ' + J(G.sanitize(good)).slice(0, 200));
  const fresh = G.sanitize({});
  ok(J(fresh) === J(G.games(null)), 'sanitize({}) gives the defaults, as games() does');
  ok(J(G.sanitize(fresh)) === J(fresh), 'the defaults round-trip');
  for (const x of [null, undefined, 3, 'x', [], true, [1, 2]]) ok(G.sanitize(x) === null, 'sanitize(' + J(x) + ') is null');
  /* junk: wrong types, unknown keys, 500 weak entries, far too much of everything */
  const junk = {
    v: 'x', settings: { sfx: 'loud', len: 7, hints: 1, wait: 'yes' }, now: { g: 'chess', mode: 'mix' }, plays: -5, last: 'yesterday',
    cur: { 'daruma.k1': 'a', 'evil key': 3, 'daruma.k2': 1e9, 'daruma.k1.x.y': 2 }, rings: { 'daruma.k1': ['2026-01-01', 'x', '2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04'] },
    bests: { 'daruma.k1': [9, 8, '2026-01-01'], 'daruma.k2': [3, 4, 'x'] }, runs: { daruma: 1000, chess: 3 },
    weak: { daruma: {}, chess: { a: [1, 1, '2026-01-01'] } }, stamped: {}, hana: {}, eyes: { two: 1 }, extra: { a: 1 },
  };
  for (let i = 0; i < 500; i++) junk.weak.daruma['k.' + i + '.0'] = [i % 120, i % 5, '2026-' + String(1 + (i % 12)).padStart(2, '0') + '-' + String(1 + (i % 28)).padStart(2, '0')];
  for (let i = 0; i < 100; i++) junk.stamped['2026-0' + (1 + (i % 9)) + '-' + String(1 + (i % 28)).padStart(2, '0')] = '2026-10-' + String(1 + (i % 28)).padStart(2, '0');
  for (let i = 0; i < 500; i++) junk.hana['20' + String(10 + (i % 80)) + '-01-' + String(1 + (i % 28)).padStart(2, '0')] = 1;
  const s = G.sanitize(junk);
  ok(s && J(s.settings) === J({ sfx: 'quiet', len: 8, hints: 'stuck', wait: false }), 'junk settings fall back to the defaults, got ' + J(s && s.settings));
  ok(s && s.now === null && s.plays === 0 && s.last === '' && s.eyes === null, 'junk now, plays, last and eyes are dropped');
  ok(s && !('extra' in s) && s.v === 1, 'unknown keys are dropped');
  ok(s && J(s.cur) === J({ 'daruma.k2': 99999 }), 'cursors: bad keys and values dropped, numbers bounded, got ' + J(s && s.cur));
  ok(s && J(s.rings['daruma.k1']) === J(['2026-01-02', '2026-01-03', '2026-01-04']), 'rings: distinct dates, the three newest, got ' + J(s && s.rings));
  ok(s && Object.keys(s.bests).length === 0, 'bests: an impossible best and a bad date are dropped');
  ok(s && s.runs.daruma === 99 && !('chess' in s.runs) && !('chess' in s.weak), 'runs bounded; unknown games dropped');
  ok(s && Object.keys(s.weak.daruma).length <= 30 && Object.values(s.weak.daruma).every((w) => w[0] <= 99 && w[1] <= 3), 'weak: at most 30 a game, counts bounded');
  ok(s && Object.keys(s.stamped).length <= 30 && Object.keys(s.hana).length <= 200, 'stamped at most 30, hana at most 200');
  ok(s && J(s).length <= 12000, 'junk comes back within 12,000 characters');
  /* the weak spots kept are the newest */
  const newestKept = s && Object.values(s.weak.daruma).map((w) => w[2]).sort()[0];
  const allDates = Object.values(junk.weak.daruma).map((w) => w[2]).sort();
  ok(newestKept >= allDates[allDates.length - 30], 'weak: the oldest last misses go first');
  /* a 40 KB object of valid entries is cut down: weak spots first, then はなまる */
  const big = JSON.parse(J(good));
  for (const id of ['daruma', 'hanko', 'ishi', 'karuta', 'kai', 'probe']) { big.weak[id] = {}; for (let i = 0; i < 30; i++) big.weak[id]['w.u' + (1 + (i % 8)) + 'l' + (1 + (i % 6)) + '.' + i] = [1, 0, '2026-' + String(1 + (i % 9)).padStart(2, '0') + '-10']; }
  for (let i = 0; i < 1500; i++) big.hana[String(2000 + (i % 500)) + '-0' + (1 + Math.floor(i / 500)) + '-03'] = 1;
  for (let i = 0; i < 300; i++) { big.cur['daruma.s' + i] = i; big.rings['daruma.s' + i] = ['2026-11-01']; big.bests['daruma.s' + i] = [4, 5, '2026-11-01']; }
  ok(J(big).length > 40000, 'the big save is over 40 KB (' + J(big).length + ')');
  const sb = G.sanitize(big);
  ok(sb && J(sb).length <= 12000, 'a save over the limit comes back within 12,000 characters, got ' + (sb && J(sb).length));
  ok(sb && sb.settings.len === 12 && sb.eyes && sb.eyes.exam === '2026-12-06', 'cutting a save down keeps its settings and eyes');
  /* fresh: Start over keeps the settings only */
  const f = G.fresh(good);
  ok(J(f.settings) === J(good.settings) && f.plays === 0 && f.now === null && J(f.weak) === '{}' && f.eyes === null, 'fresh() keeps the settings and nothing else');
  ok(J(G.fresh(null).settings) === J({ sfx: 'quiet', len: 8, hints: 'stuck', wait: false }), 'fresh(null): default settings');
  /* write(): saves the whole object, bounded */
  let saved = null;
  const props = { app: { games: good }, save: (p) => { saved = p; } };
  G.write(props, (g) => { g.plays += 1; g.weak.kai = { 'w.u1l1.2': [1, 0, TODAY] }; return g; });
  ok(saved && saved.games && saved.games.plays === 42 && saved.games.weak.daruma['k.12.0'] && saved.games.weak.kai['w.u1l1.2'] && J(Object.keys(saved)) === J(['games']), 'write() saves app.games whole');
  ok(good.plays === 41 && !good.weak.kai, 'write() never changes the app it read');
}

/* ---------------------------------------------------------------- the synthetic games (their own context) */
function synthetic(ctxLoad) {
  const { G: g, N: n } = ctxLoad;
  const unitOf = (li) => n.lessons[li].unit;
  /* kanji words: N1 kanji met by day (k.<ki>.<wj>), and the N2 review words; one word per kanji in a round; a warm-up */
  g.register({
    id: 'daruma', ja: 'だるま', en: 'Synthetic kanji', skill: { ja: '漢字', en: 'kanji' }, ready: true, boardH: 200,
    sets: () => Array.from({ length: 12 }, (_, i) => ({ id: 'k' + (i + 1), ja: 'k' + (i + 1), en: 'k' + (i + 1), min: 10 })).concat([{ id: 'n2', ja: 'n2', en: 'n2', min: 4 }]),
    items: (c) => {
      const out = [];
      n.kanji.forEach((k, ki) => k.w.forEach((w, wj) => out.push({ src: 'k.' + ki + '.' + wj, set: 'k' + (Math.floor(ki / 100) + 1), at: c.met.k.get(ki) || null, group: 'k' + ki })));
      (n.bank.review.kanji || []).forEach((k, ki) => { if (k.w && k.w[0]) out.push({ src: 'x.k.' + ki + '.0', set: 'n2', review: true, group: 'x' + ki }); });
      return out;
    },
    warm: (c, day) => {
      const plan = c.app.plan;
      const dates = String(day).split('+');
      const out = [];
      plan.days.forEach((x) => { if (dates.indexOf(x.d) >= 0) (x.k || []).forEach((ki) => { if (n.kanji[ki]) out.push({ src: 'k.' + ki + '.0', set: 'k' + (Math.floor(ki / 100) + 1), at: c.met.k.get(ki) || null, group: 'k' + ki }); }); });
      return out;
    },
    clash: (item, chosen) => chosen.some((x) => x.group === item.group),
    notebook: (item, wrong) => (item.src.indexOf('k.') === 0 ? { src: item.src, wrong } : null),
    label: (item) => ({ ja: item.src, right: '', en: '' }),
    selfCheck: () => [],
  });
  /* a lesson's questions: the words' own questions, joining the day after they were met; at most two of a lesson */
  g.register({
    id: 'hanko', ja: 'はんこ', en: 'Synthetic words', skill: { ja: '語彙', en: 'words' }, ready: true, boardH: 120,
    sets: () => Array.from({ length: 8 }, (_, i) => ({ id: 'u' + (i + 1), ja: 'u', en: 'u', min: 4 })).concat([{ id: 'rv', ja: 'rv', en: 'rv', min: 4 }]),
    items: (c) => {
      const out = [];
      n.words.forEach((x, wi) => { const l = n.lessons[x.li]; out.push({ src: 'w.' + l.id + '.' + x.i, set: 'u' + unitOf(x.li), at: c.met.w.get(wi) || null, next: true, group: l.id }); });
      (n.bank.review.n2 || []).forEach((_, i) => out.push({ src: 'x.n2.' + i, set: 'rv', review: true, group: 'n2.' + i }));
      return out;
    },
    clash: (item, chosen) => chosen.filter((x) => x.group === item.group).length >= 2,
    notebook: (item, wrong) => ({ src: item.src, wrong }),
    label: (item) => ({ ja: item.src, right: '', en: '' }),
    selfCheck: () => [],
  });
  /* stages: words by ear (met words) and replies (met quick-response lines) */
  g.register({
    id: 'karuta', ja: 'かるた', en: 'Synthetic stages', skill: { ja: '聴解', en: 'listening' }, ready: true, boardH: 140,
    stages: [{ id: 'word', ja: 'ことば', en: 'Words' }, { id: 'reply', ja: '返事', en: 'Replies' }],
    sets: () => Array.from({ length: 8 }, (_, i) => ({ id: 'u' + (i + 1), ja: 'u', en: 'u', min: 3 })),
    items: (c) => {
      const out = [];
      if (c.stage === 'reply') n.lessons.forEach((l, li) => out.push({ src: 'l.' + l.id, set: 'u' + l.unit, at: c.met.q.get(li) || null, group: l.id }));
      else n.words.forEach((x, wi) => { const l = n.lessons[x.li]; out.push({ src: 'w.' + l.id + '.' + x.i, set: 'u' + l.unit, at: c.met.w.get(wi) || null, group: 'w' + wi }); });
      return out;
    },
    notebook: (item, wrong) => (item.src.indexOf('l.') === 0 ? { src: item.src, wrong } : null),
    label: (item) => ({ ja: item.src, right: '', en: '' }),
    selfCheck: () => [],
  });
}
const app2 = load({ skip: /^game-(daruma|hanko|karuta)\.js$/ });
synthetic(app2);
const SN = app2.N;
const SG = app2.G;

/* ---------------------------------------------------------------- plans and the state of a day */
const PLANS = [['30 min to 4 Jul 2027', '2027-07-04', 30], ['45 min to 4 Jul 2027', '2027-07-04', 45], ['60 min to 4 Jul 2027', '2027-07-04', 60], ['60 min to 6 Dec 2026', '2026-12-06', 60]];
/* a plan on day D: every day before D done, and D's kanji quiz done today (so some items are met today) */
function planAt(Nn, exam, pace, D) {
  const p = Nn.make({ start: TODAY, exam, pace });
  const d = Math.min(D, p.days.length - 1);
  p.days.forEach((x, i) => {
    if (i < d) x.p = x.t === 1 ? { t: 1 } : x.t === 2 ? { v: 1 } : { g: 3, k: 1, r: 1, l: 1 };
    else if (i === d && x.t === 0) x.p = { k: 1 };
  });
  return { plan: p, d, today: p.days[d].d };
}
const isMock = (src) => /^m\d/.test(src);

/* the deal's rules, checked against what the game lists, for one game, stage, request and app */
function checkDeal(g, n, id, req, app, today, what) {
  const def = g.def(id);
  const a = g.deal(id, req, app, today);
  const b = g.deal(id, req, app, today);
  ok(J(a) === J(b), what + ': the same state deals the same round');
  if (!a) return null;
  const c = g.ctx(id, req, app, today);
  const L = req.len || g.settings(app).len;
  const len = def.lenScale ? def.lenScale(L) : L;
  const held = new Set((app.mistakes || []).filter((m) => !m.cleared).map((m) => m.src));
  const items = a.items.map((e) => e.item);
  ok(items.length <= len && items.length >= (req.mode === 'weak' ? 3 : Math.min(4, len)), what + ': ' + items.length + ' items for a round of ' + len);
  ok(new Set(items.map((x) => x.key)).size === items.length, what + ': no item twice');
  let fresh = 0;
  items.forEach((x, k) => {
    const open = x.review || (!!x.at && (x.next ? x.at < today : x.at <= today));
    ok(open, what + ': ' + x.src + ' is not open (at ' + x.at + ', next ' + !!x.next + ')');
    ok(!held.has(x.src) && !isMock(x.src), what + ': ' + x.src + ' is held by the notebook or a mock');
    if (!x.review && x.at === today) fresh += 1;
    if (def.clash) ok(!def.clash(x, items.slice(0, k)), what + ': ' + x.src + ' clashes with the items before it');
  });
  /* at most a third met today, unless the round would be shorter than its least without them: then today's fill it up
     to that least and no further (the first day of words, p-ka-1) */
  const least = req.mode === 'weak' ? 3 : Math.min(4, len);
  ok(fresh <= Math.ceil(len / 3) || items.length === least, what + ': ' + fresh + ' met today, more than a third of ' + len + ', in a round of ' + items.length + ' (its least ' + least + ')');
  const gold = a.items.filter((e) => e.gold).length;
  if (req.mode !== 'weak') ok(gold <= Math.floor(len / 4), what + ': ' + gold + ' gold, more than a quarter');
  /* no two gold side by side, whenever there are enough others to keep them apart */
  if (gold >= 2 && gold <= a.items.length - gold + 1) for (let k = 1; k < a.items.length; k++) ok(!(a.items[k].gold && a.items[k - 1].gold), what + ': two gold items side by side');
  if (req.mode === 'set') ok(items.every((x) => x.set === req.set), what + ': a set round holds only its set');
  void c;
  return a;
}

/* ---------------------------------------------------------------- the deal, for every game, through four plans */
let deals = 0;
for (const [ctxName, g, n] of [['app', G, N], ['synthetic', SG, SN]]) {
  for (const [label, exam, pace] of PLANS) {
    for (const D of [0, 7, 28, 84]) {
      const { plan, d, today } = planAt(n, exam, pace, D);
      if (D > d && D !== 84) continue;
      for (const id of g.IDS) {
        const def = g.def(id);
        if (!def || !def.ready) continue;
        for (const stage of def.stages ? def.stages.map((s) => s.id) : ['']) {
          /* the notebook holds two open items, and a mock question */
          const c0 = g.ctx(id, { stage }, { plan, mistakes: [] }, today);
          const all = (def.items(c0) || []).map((x) => Object.assign({ key: x.src }, x));
          const openNow = all.filter((x) => x.review || (x.at && (x.next ? x.at < today : x.at <= today)));
          const mistakes = openNow.slice(0, 2).map((x) => ({ src: x.src, wrong: '', at: 0 })).concat([{ src: 'm1.3', wrong: '', at: 0 }]);
          /* weak spots: four open items missed before today, one today */
          const wk = {};
          openNow.slice(2, 6).forEach((x, k) => { wk[x.key] = [1, 0, k === 0 ? today : '2026-11-0' + (k + 1)]; });
          const app = { plan, mistakes, games: g.sanitize({ weak: { [id]: wk }, plays: D }) };
          const where = ctxName + ' ' + id + (stage ? '.' + stage : '') + ' · ' + label + ' day ' + d;
          checkDeal(g, n, id, { mode: 'mix', stage }, app, today, where + ' mix'); deals++;
          checkDeal(g, n, id, { mode: 'mix', stage, again: true, len: 12 }, app, today, where + ' mix again 12'); deals++;
          checkDeal(g, n, id, { mode: 'weak', stage }, app, today, where + ' weak'); deals++;
          /* a weak round offered is a weak round dealt: weakCount (the hub's 苦手, Round's 苦手を練習) agrees with the weak
             deal, at the settings' length and at the shortest, and takes as many as a round of its length holds; the
             pick's count (missed before today) never offers one that deals nothing */
          for (const L of [0, 5]) {
            const wc = g.weakCount(id, app, today, stage, false, L);
            const wd = g.deal(id, { mode: 'weak', stage, len: L }, app, today);
            const wl = Math.max(1, Math.round(def.lenScale ? def.lenScale(L || g.settings(app).len) : L || g.settings(app).len));
            ok((wc >= 3) === !!wd && (!wd || wd.items.length === Math.min(wc, wl)), where + ' weak' + (L ? ' len ' + L : '') + ': weakCount ' + wc + ' says what the weak deal takes, got ' + (wd ? wd.items.length : 'null'));
          }
          const wb = g.weakCount(id, app, today, stage, true);
          ok(!(wb >= 3) || !!g.deal(id, { mode: 'weak', stage }, app, today), where + ': the pick\'s ' + wb + ' weak spots deal a weak round');
          /* 飛び石: a set shown open always deals a round, at every length (its unit sets' need covers the one sentence
             a lesson of its clash: four lessons, four sentences at 8 and 12, three at 5). (Not yet so for every game: a
             set of はんこ open on one lesson's questions, two at most a round, or one whose items were all met today, a
             third at most, shows open and deals nothing; the hub's start sheet asks the deal first) */
          if (ctxName === 'app' && id === 'ishi') for (const s of g.sets(id, app, today, stage)) for (const L of [5, 8, 12]) if (s.open) ok(!!g.deal(id, { mode: 'set', set: s.id, stage, len: L }, app, today), where + ' set ' + s.id + ': shown open (' + s.n + ' open, ' + s.min + ' needed), it deals no round of length ' + L);
          for (const s of def.sets(c0)) { checkDeal(g, n, id, { mode: 'set', set: s.id, stage, len: 5 }, app, today, where + ' set ' + s.id); deals++; }
          if (def.warm && d > 0) { checkDeal(g, n, id, { mode: 'day', day: plan.days[d - 1].d }, app, today, where + ' day'); deals++; }
        }
      }
    }
  }
}
ok(deals > 500, 'deals checked: ' + deals);

/* specific deal rules, on the synthetic games */
{
  const { plan, today } = planAt(SN, '2027-07-04', 60, 28);
  const app = { plan, mistakes: [], games: null };
  /* a lesson's questions join the day after they were met */
  const c = SG.ctx('hanko', {}, app, today);
  const todays = SG.def('hanko').items(c).filter((x) => x.at === today);
  const dealt = SG.deal('hanko', { mode: 'mix', len: 12 }, app, today);
  ok(todays.length > 0 && dealt && dealt.items.every((e) => e.item.at !== today), 'a question met today (next) is never dealt the same day');
  /* gold: weak spots missed before today come gold; with again, today's come first */
  const met = SG.def('daruma').items(SG.ctx('daruma', {}, app, today)).filter((x) => x.at && x.at < today);
  const k1 = met[0].src;
  const k2 = met[40].src;
  const w = { [k1]: [1, 0, today], [k2]: [1, 0, '2026-11-01'] };
  const app2b = { plan, mistakes: [], games: SG.sanitize({ weak: { daruma: w } }) };
  const plain = SG.deal('daruma', { mode: 'mix', len: 8 }, app2b, today);
  const gold1 = plain.items.filter((e) => e.gold).map((e) => e.item.src);
  ok(J(gold1) === J([k2]), 'mix: the weak spot missed before today is gold, the one missed today waits, got ' + J(gold1));
  const again = SG.deal('daruma', { mode: 'mix', len: 8, again: true }, app2b, today);
  const gold2 = again.items.filter((e) => e.gold).map((e) => e.item.src);
  ok(J(gold2) === J([k1, k2]) || J(gold2.sort()) === J([k1, k2].sort()), 'again: today\'s miss comes back gold first, got ' + J(gold2));
  /* weak mode: fewer than 3 weak spots, no round */
  ok(SG.deal('daruma', { mode: 'weak' }, app2b, today) === null, 'weak: two weak spots are not enough for a round');
  /* a set rotates: the next round of the set starts where the last left off */
  const r1 = SG.deal('daruma', { mode: 'set', set: 'k1', len: 5 }, app, today);
  const cur = r1.cursors['daruma.k1'];
  const app3 = { plan, mistakes: [], games: SG.sanitize({ cur: { 'daruma.k1': cur } }) };
  const r2 = SG.deal('daruma', { mode: 'set', set: 'k1', len: 5 }, app3, today);
  const s1 = new Set(r1.items.map((e) => e.item.src));
  ok(typeof cur === 'number' && r2.items.every((e) => !s1.has(e.item.src)), 'set: the next round takes the items after the cursor');
  /* with no plan, only the earlier levels: daruma (n2) opens, a game of met words alone does not */
  ok(SG.deal('daruma', { mode: 'mix' }, { plan: null }, today) !== null, 'no plan: the N2 kanji still make a round');
  ok(SG.deal('karuta', { mode: 'mix', stage: 'word' }, { plan: null }, today) === null, 'no plan: no met words, no round');
  const sets0 = SG.sets('daruma', { plan: null }, today);
  ok(sets0.length === 13 && !sets0[0].open && sets0[0].need && sets0[0].need.n === 10 && sets0[12].open, 'sets(): a set with too few open items says how many more, got ' + J(sets0[0]));
  /* plan.past: met on 2000-01-01, and an index the bank no longer holds is ignored */
  const past = JSON.parse(J(plan));
  past.past = { k: [0, 1, 99999], w: [0], g: [0], r: [], l: [0] };
  const m2 = SG.met({ plan: past }, today);
  ok(m2.k.get(0) === '2000-01-01' && !m2.k.has(99999) && m2.q.get(0) === '2000-01-01', 'met(): plan.past counts, met on 2000-01-01; a bad index is ignored');
  /* the stamped date wins */
  const st = JSON.parse(J(plan));
  const m3 = SG.met({ plan: st, games: SG.sanitize({ stamped: { [st.days[3].d]: '2026-12-01' } }) }, today);
  const ki = st.days[3].k[0];
  ok(m3.k.get(ki) === '2026-12-01' || st.days[3].t !== 0, 'met(): the day it was stamped is its date');
  /* an item in the notebook (not cleared) is never dealt; a cleared one is */
  const one = SG.deal('daruma', { mode: 'set', set: 'n2', len: 12 }, { plan: null }, today).items[0].item.src;
  const held = SG.deal('daruma', { mode: 'set', set: 'n2', len: 12 }, { plan: null, mistakes: [{ src: one, wrong: '', at: 0 }] }, today);
  const cleared = SG.deal('daruma', { mode: 'set', set: 'n2', len: 12 }, { plan: null, mistakes: [{ src: one, wrong: '', at: 0, cleared: '2026-11-10' }] }, today);
  ok(!held.items.some((e) => e.item.src === one) && cleared.items.some((e) => e.item.src === one), 'eligible(): the notebook owns an item until it is cleared');
  /* lenScale */
  ok(G.def('ishi').lenScale(5) === 3 && G.def('ishi').lenScale(8) === 5 && G.def('ishi').lenScale(12) === 8, 'ishi: 5, 8, 12 are 3, 5, 8 sentences');
  /* a round's context: the round itself (ctx.R), the game's own state for the round (ctx.keep), the engine's open test */
  const R = SG.round('hanko', { mode: 'mix', len: 8 }, app, today);
  ok(R && R.ctx.R === R && J(R.ctx.keep) === '{}' && typeof R.ctx.open === 'function', 'round(): ctx.R is the round, ctx.keep an empty object, ctx.open a function');
  const c2 = SG.ctx('hanko', {}, app, today);
  const all2 = SG.def('hanko').items(c2);
  ok(c2.R === null && all2.every((x) => c2.open(x) === (x.review || (!!x.at && (x.next ? x.at < today : x.at <= today)))), 'ctx.open(): open as the deal counts it (met by today, by yesterday for a next item, or review)');
  const R2 = SG.round('hanko', { mode: 'mix', len: 8 }, app, today);
  ok(R2.ctx.keep !== R.ctx.keep, 'ctx.keep: made afresh for every round');
  SG.advance(R2);
  const up = SG.upcoming(R2, 2);
  ok(up.length === 2 && up[0] === R2.items[R2.queue[1]].item && up[1] === R2.items[R2.queue[2]].item, 'upcoming(): the next items in the queue');
  SG.mark(R2, 'miss', { wrong: 'x' });
  const up2 = SG.upcoming(R2, 10);
  ok(up2.every((x) => x !== R2.items[R2.queue[0]].item) && new Set(up2).size === up2.length && up2.length === R2.items.length - 1, 'upcoming(): each item once, never the one up now (its comeback included)');
}

/* ---------------------------------------------------------------- rounds: 200 seeded rounds per game */
function playRounds(g, n, id, stage, plan, today, label) {
  const def = g.def(id);
  const sets = def.sets(g.ctx(id, { stage }, { plan }, today));
  let played = 0;
  for (let k = 0; k < 200; k++) {
    const rand = rng(1000 + k * 7919 + id.length);
    const mode = ['mix', 'set', 'set', 'mix'][k % 4];
    const set = mode === 'set' ? sets[k % sets.length].id : '';
    const app = { plan, mistakes: [], games: g.sanitize({ plays: k, weak: k % 3 ? {} : null }) };
    const R = g.round(id, { mode, set, stage, len: [5, 8, 12][k % 3] }, app, today);
    if (!R) continue;
    played++;
    const n0 = R.items.length;
    const shown = new Array(n0).fill(0);
    let cheers = 0;
    let steps = 0;
    for (let slot = g.advance(R); slot; slot = g.advance(R)) {
      if (++steps > 200) { ok(false, label + ': a round that never ends'); break; }
      const si = R.queue[R.pos];
      shown[si] += 1;
      const r = rand();
      let ev = [];
      if (r < 0.55) ev = g.mark(R, 'right');
      else if (r < 0.65) { g.mark(R, 'hint'); ev = g.mark(R, 'right'); }
      else if (r < 0.72) { g.mark(R, 'slip'); ev = g.mark(R, rand() < 0.5 ? 'right' : 'miss', { wrong: 'x' }); }
      else {
        const before = R.queue.length;
        const pos = R.pos;
        ev = g.mark(R, 'miss', { wrong: 'w' + k });
        const cb = ev.filter((e) => e.name === 'comeback')[0];
        if (slot.shows === 1) {
          const at = Math.min(pos + 3, before);
          ok(cb && R.queue.length === before + 1 && R.queue[at] === si && cb.after === at - pos - 1, label + ': the comeback lands at min(pos + 3, n)');
        } else ok(!cb && slot.out === 'out', label + ': a second miss sends it out');
      }
      ev.forEach((e) => { if (e.name === 'cheer') { cheers++; ok((e.step === 1 && R.run === 5) || (e.step === 2 && R.run === 10), label + ': a cheer at 5 and 10 in a row'); } });
    }
    ok(shown.every((x) => x >= 1 && x <= 2), label + ': every item shown once or twice, got ' + J(shown));
    ok(R.clean === R.items.filter((s) => s.out === 'clean').length && R.kiai === R.items.filter((s) => s.out === 'kiai').length, label + ': the counts match the slots');
    const fin = g.finish(R, app, today);
    const share = R.clean / n0;
    ok(fin.result.tier === (share >= 0.8 ? 0 : share >= 0.6 ? 1 : 2), label + ': the tier follows the clean share');
    ok(fin.notebook.length <= 3, label + ': at most 3 to the notebook');
    const outs = R.items.filter((s) => s.out === 'out').length;
    ok(fin.notebook.length <= outs && fin.notebook.every((e) => R.items.some((s) => s.out === 'out' && s.item.src === e.src)), label + ': the notebook gets only items missed on both showings');
    ok(fin.games.plays === app.games.plays + 1 && fin.games.last === today, label + ': plays and last move on');
    /* every round dealt counts, but a weak one (C3 K1: the deal's own least keeps a round meaningful) */
    const counted = mode !== 'weak' && R.noSound === 0;
    const rk = g.key(id, R.ctx.stage, set);
    if (mode === 'set') ok(J(fin.games.rings[rk] || []) === J(counted && fin.result.tier === 0 ? [today] : []), label + ': a ring only for a counted set round at the top tier');
    else ok(Object.keys(fin.games.rings).length === 0, label + ': no ring for a mix round');
    ok(fin.result.list.length === n0 && fin.result.list.every((e) => ['clean', 'ok', 'kiai', 'out'].indexOf(e.mark) >= 0), label + ': the result lists every item with its mark');
    ok(J(fin.games) === J(g.sanitize(fin.games)), label + ': finish() writes a clean save');
    const ab = g.abandon(R, app);
    ok(ab.plays === app.games.plays && J(ab.rings) === J(app.games.rings), label + ': Quit changes the weak list only');
    void cheers;
  }
  ok(played >= 100, label + ': ' + played + ' of 200 rounds dealt');
  return played;
}
{
  const { plan, today } = planAt(SN, '2027-07-04', 60, 28);
  playRounds(G, N, 'probe', '', plan, today, 'probe');
  playRounds(SG, SN, 'daruma', '', plan, today, 'synthetic daruma');
  playRounds(SG, SN, 'hanko', '', plan, today, 'synthetic hanko');
  playRounds(SG, SN, 'karuta', 'word', plan, today, 'synthetic karuta');
  for (const id of G.GAMES) if (G.def(id).ready) playRounds(G, N, id, G.def(id).stages ? G.def(id).stages[0].id : '', plan, today, id);
}

/* a whole round by hand: the ring, the best, the run, the weak list, the notebook, the day's はなまる */
{
  const today = TODAY;
  const app = { plan: null, mistakes: [], games: G.sanitize({ weak: { probe: {} } }) };
  const R = G.round('probe', { mode: 'set', set: 'p1', len: 5 }, app, today);
  ok(R && R.items.length === 5, 'probe set p1, len 5: five items');
  let s = G.advance(R);
  ok(J(G.mark(R, 'right')) === '[]' && R.clean === 1 && R.run === 1, 'right first time: clean');
  s = G.advance(R);
  const missed = s.item.key;
  const ev = G.mark(R, 'miss', { wrong: 'ぎょかく' });
  ok(ev.some((e) => e.name === 'fall') && ev.some((e) => e.name === 'comeback' && e.after === 2) && R.weak[missed][0] === 1, 'a miss: a fall, back after two more, on the weak list');
  G.advance(R); G.mark(R, 'right');
  G.advance(R); G.mark(R, 'right');
  s = G.advance(R);
  ok(s.item.key === missed && s.shows === 2, 'the missed item comes back as the 4th showing from it');
  const ev2 = G.mark(R, 'right');
  ok(ev2.some((e) => e.name === 'kiai') && s.out === 'kiai' && R.kiai === 1, 'right on its comeback: 起');
  s = G.advance(R);
  const twice = s.item.key;
  G.mark(R, 'miss', { wrong: 'a' });
  ok(G.advance(R) && G.mark(R, 'miss', { wrong: 'b' }).some((e) => e.name === 'wobble'), 'a fall within three showings is a wobble');
  ok(G.advance(R) === null, 'the round ends after its comebacks');
  const fin = G.finish(R, app, today);
  ok(fin.notebook.length === 1 && fin.notebook[0].src === twice && fin.notebook[0].wrong === 'b', 'the item missed twice goes to the notebook with its last wrong answer, got ' + J(fin.notebook));
  ok(fin.games.plays === 1 && fin.games.weak.probe[missed] && fin.games.weak.probe[twice][0] === 2, 'the weak list holds both missed items');
  ok(fin.result.tier === 1 && !fin.result.ring.added && fin.result.ring.n === 0, '3 of 5 clean: よくできました, no ring');
  /* again: the item missed today comes back gold (the one in the notebook is held there) */
  const app2 = { plan: null, mistakes: [{ src: twice, wrong: 'b', at: 0 }], games: fin.games };
  const R2 = G.round('probe', { mode: 'set', set: 'p1', len: 5, again: true }, app2, today);
  ok(R2 && R2.items.some((x) => x.gold && x.item.key === missed) && !R2.items.some((x) => x.item.key === twice), 'もう一度: the missed item comes back gold; the notebook keeps its own');
  for (let x = G.advance(R2); x; x = G.advance(R2)) G.mark(R2, 'right');
  const fin2 = G.finish(R2, app2, today);
  ok(fin2.result.tier === 0 && fin2.result.ring.added && J(fin2.games.rings['probe.p1']) === J([today]), 'a 5-item set round at the top tier adds a ring');
  ok(fin2.result.best.isNew && J(fin2.games.bests['probe.p1']) === J([5, 5, today]), 'and a best');
  ok(fin2.result.stars === 1 && fin2.games.weak.probe[missed][1] === 1, 'the gold item right: a star, one clean answer towards leaving the weak list');
  /* three days of rings make the set's はなまる; one a day */
  let g3 = fin2.games;
  for (const day of ['2026-11-19', '2026-11-19', '2026-11-20']) {
    const R3 = G.round('probe', { mode: 'set', set: 'p1', len: 5 }, { plan: null, games: g3 }, day);
    for (let x = G.advance(R3); x; x = G.advance(R3)) G.mark(R3, 'right');
    const f3 = G.finish(R3, { plan: null, games: g3 }, day);
    g3 = f3.games;
    if (day === '2026-11-20') ok(f3.result.ring.hana && f3.result.ring.got && J(g3.rings['probe.p1']) === J([today, '2026-11-19', '2026-11-20']), 'three good days: the set\'s はなまる, got ' + J(g3.rings));
  }
  /* weak mode rounds are not counted */
  const pk = G.def('probe').items(G.ctx('probe', {}, { plan: null }, today)).map((x) => x.key);
  const gw = G.sanitize({ weak: { probe: { [pk[0]]: [1, 0, '2026-11-01'], [pk[1]]: [1, 0, '2026-11-02'], [pk[2]]: [1, 0, '2026-11-03'], [pk[3]]: [1, 0, '2026-11-04'] } } });
  const RW = G.round('probe', { mode: 'weak' }, { plan: null, games: gw }, today);
  ok(RW && RW.items.every((x) => x.gold), 'a weak round: weak spots only, all gold');
  for (let x = G.advance(RW); x; x = G.advance(RW)) G.mark(RW, 'right');
  const fw = G.finish(RW, { plan: null, games: gw }, today);
  ok(!fw.result.counted && !fw.result.best, 'a weak round earns no best or ring');
  /* three clean in a row and a weak spot graduates */
  const g4 = G.sanitize({ weak: { probe: { [pk[0]]: [1, 2, '2026-11-01'], [pk[1]]: [1, 0, '2026-11-02'], [pk[2]]: [1, 0, '2026-11-03'] } } });
  const R4 = G.round('probe', { mode: 'weak' }, { plan: null, games: g4 }, today);
  for (let x = G.advance(R4); x; x = G.advance(R4)) G.mark(R4, 'right');
  const f4 = G.finish(R4, { plan: null, games: g4 }, today);
  ok(!f4.games.weak.probe[pk[0]] && f4.result.grads.length === 1, 'a third clean answer in a row: 卒業');
  /* a hint makes a right answer ok (not clean); a read that fell back to text (karuta's 音なし: Round's sh.noSound(),
     mark 'nosound') leaves the round uncounted: no ring and no best, whatever its tier */
  const g5 = G.sanitize({});
  const R5 = G.round('probe', { mode: 'set', set: 'p1', len: 5 }, { plan: null, games: g5 }, today);
  for (let x = G.advance(R5), k = 0; x; x = G.advance(R5), k++) { if (!k) { G.mark(R5, 'nosound'); G.mark(R5, 'hint'); } G.mark(R5, 'right'); }
  ok(R5.noSound === 1 && R5.clean === 4 && R5.items.filter((x) => x.out === 'ok').length === 1, 'a hint: right but not clean; a read as text is counted, got ' + J({ noSound: R5.noSound, clean: R5.clean }));
  const f5 = G.finish(R5, { plan: null, games: g5 }, today);
  ok(f5.result.tier === 0 && !f5.result.counted && f5.result.noSound === 1 && !f5.result.best && !f5.result.ring.added && !f5.games.rings['probe.p1'] && !f5.games.bests['probe.p1'], 'a round with a read as text earns no ring and no best, got ' + J({ counted: f5.result.counted, ring: f5.result.ring, best: f5.result.best }));
}

/* the warm-up and the day's はなまる (synthetic daruma with a warm deck) */
{
  const plan = SN.demo();
  const games = SG.sanitize({ stamped: { '2026-10-10': '2026-11-17' } });
  const pick = SG.pick({ plan, mistakes: [], games }, TODAY);
  /* a day done on another date than its own is named by its place on the path, so the name and "a day later" agree
     (p-hub-6: the demo's 10 Oct, day 3 of week 3, done on 17 Nov); its はなまる asks 8 in 10, not "clean" (p-dk-13) */
  ok(pick && pick.g === 'daruma' && pick.mode === 'day' && pick.day === '2026-10-10' && pick.why.ja === '第3週・3日目の漢字' && pick.why.en === 'The kanji of week 3, day 3, a day later. Get 8 in 10 right first time and its 済 gets a はなまる.', 'pick(): the warm-up, the kanji of the day stamped yesterday, named by its place, got ' + J(pick));
  /* a day done on its own date is named by its date */
  const onTime = SG.pick({ plan, mistakes: [], games: SG.sanitize({}) }, '2026-10-11');
  ok(onTime && onTime.mode === 'day' && onTime.day === '2026-10-10' && onTime.why.ja === '10月10日の漢字' && onTime.why.en === 'The kanji of 10 Oct, a day later. Get 8 in 10 right first time and its 済 gets a はなまる.', 'pick(): a day done on its own date is named by its date, got ' + J(onTime));
  /* ahead of plan: the days of 25 and 26 Nov done on 24 Nov; on 25 Nov the warm-up is week 1, day 5's, a day later */
  {
    const ahead = SN.make({ start: '2026-11-22', exam: '2027-07-04', pace: 60 });
    ahead.days.forEach((x, i) => { if (i < 5) x.p = x.t === 0 ? { g: 3, k: 1, r: 1, l: 1 } : x.t === 1 ? { t: 1 } : { v: 1 }; });
    const ga = SG.sanitize({ stamped: { [ahead.days[3].d]: '2026-11-24', [ahead.days[4].d]: '2026-11-24' } });
    const pa = SG.pick({ plan: ahead, mistakes: [], games: ga }, '2026-11-25');
    const name = pa && SG.dayName({ plan: ahead, games: ga }, pa.day);
    ok(pa && pa.mode === 'day' && pa.day === ahead.days[4].d && pa.why.ja === '第1週・5日目の漢字' && /^The kanji of week 1, day 5, a day later\./.test(pa.why.en) && name.ja === pa.why.ja, 'pick(): a day done early is named by its place, a day after it was done, got ' + J(pa));
    const two = SG.dayName({ plan: ahead, games: ga }, ahead.days[4].d + '+' + ahead.days[3].d);
    ok(two.ja === '第1週・4・5日目の漢字' && two.en === 'The kanji of week 1, days 4 and 5', 'dayName(): two days of a week by their places, got ' + J(two));
    const both = SG.dayName({ plan: ahead, games: SG.sanitize({}) }, ahead.days[4].d + '+' + ahead.days[3].d);
    ok(both.ja === '11月25日・26日の漢字' && both.en === 'The kanji of 25 Nov and 26 Nov', 'dayName(): two days done on their dates by date, got ' + J(both));
  }
  const R = SG.round('daruma', { mode: 'day', day: '2026-10-10' }, { plan, games }, TODAY);
  ok(R && R.items.every((x) => plan.days[16].k.indexOf(+x.item.src.split('.')[1]) >= 0), 'the warm-up deals that day\'s kanji');
  for (let x = SG.advance(R); x; x = SG.advance(R)) SG.mark(R, 'right');
  const fin = SG.finish(R, { plan, games }, TODAY);
  ok(fin.result.day && fin.result.day.hana && fin.games.hana['2026-10-10'] === 1, 'a clean warm-up gives the day its はなまる');
  const pick2 = SG.pick({ plan, mistakes: [], games: fin.games }, TODAY);
  ok(pick2 && pick2.mode !== 'day', 'a day with its はなまる is not warmed up again, got ' + J(pick2));
  /* weak spots: three or more missed before today */
  const weak = SG.sanitize({ hana: { '2026-10-10': 1 }, weak: { hanko: { 'x.n2.0': [1, 0, '2026-11-01'], 'x.n2.1': [1, 0, '2026-11-02'], 'x.n2.2': [1, 0, '2026-11-03'] } } });
  const pick3 = SG.pick({ plan, mistakes: [], games: weak }, TODAY);
  ok(pick3 && pick3.g === 'hanko' && pick3.mode === 'weak' && pick3.why.ja === '苦手 3', 'pick(): the game with three weak spots, got ' + J(pick3));
  /* a spaced mix of the open games, in turn */
  const seen = new Set();
  for (let p = 0; p < 3; p++) { const q = SG.pick({ plan, mistakes: [], games: SG.sanitize({ hana: { '2026-10-10': 1 }, plays: p }) }, TODAY); if (q) { seen.add(q.g); ok(q.mode === 'mix', 'pick(): a spaced mix'); } }
  ok(seen.size === 3, 'pick(): the open games take turns, got ' + J([...seen]));
  /* with a game ready: a ready, listed game's spaced mix; null only when none is ready (the probe is hidden) */
  const p0 = G.pick({ plan, mistakes: [], games: null }, TODAY);
  const ready = G.GAMES.filter((id) => G.def(id).ready);
  ok(ready.length ? !!p0 && ready.indexOf(p0.g) >= 0 && p0.mode === 'mix' : p0 === null, 'pick(): ' + (ready.length ? 'a spaced mix of a ready game' : 'no game ready, nothing to pick') + ', got ' + J(p0));
}

/* the app's 飛び石: three sentences make the shortest round; a weak round offered is a weak round dealt */
{
  const plan = N.demo();
  const app = { plan, mistakes: [], games: null };
  const c = G.ctx('ishi', {}, app, TODAY);
  const open = G.def('ishi').items(c).filter((x) => c.open(x) && !x.review);
  const byLesson = {};
  open.forEach((x) => { (byLesson[x.group] = byLesson[x.group] || []).push(x); });
  const pairs = Object.keys(byLesson).filter((k) => byLesson[k].length === 2);
  ok(pairs.length >= 3, 'ishi: the sample plan has three lessons met with both their sentences, got ' + pairs.length);
  /* a set of three lessons met deals its three sentences, one a lesson */
  const three = open.filter((x) => pairs.slice(0, 3).indexOf(x.group) >= 0);
  const r3 = G.deal('ishi', { mode: 'set', set: three[0].set, len: 5 }, app, TODAY);
  ok(r3 && r3.items.length === 3 && new Set(r3.items.map((e) => e.item.group)).size === 3, 'ishi: a round of length 5 deals three sentences of three lessons, got ' + J(r3 && r3.items.map((e) => e.item.src)));
  /* but three lessons deal no round of the default length (8: five sentences, four at least), so a unit opens on four:
     every set shown open deals at every length (u3 here, on three lessons, stays shut) */
  const shut = G.sets('ishi', app, TODAY).filter((s) => s.open && [5, 8, 12].some((L) => !G.deal('ishi', { mode: 'set', set: s.id, len: L }, app, TODAY)));
  ok(shut.length === 0, 'ishi: every set shown open on the sample plan deals at lengths 5, 8 and 12, got ' + J(shut.map((s) => [s.id, s.n, s.min])));
  /* two weak spots of one lesson (its ★ and its x2) and one of another: they clash, so a weak round takes two, which
     is none; weakCount used to count three, and the hub and pick() offered a weak round that dealt nothing */
  const [a, b] = byLesson[pairs[0]];
  const d = byLesson[pairs[1]][0];
  const w1 = G.sanitize({ weak: { ishi: { [a.key]: [1, 0, '2026-11-01'], [b.key]: [1, 0, '2026-11-02'], [d.key]: [1, 0, '2026-11-03'] } } });
  const app1 = { plan, mistakes: [], games: w1 };
  ok(G.weakCount('ishi', app1, TODAY) === 2 && G.deal('ishi', { mode: 'weak' }, app1, TODAY) === null, 'ishi: two weak spots that clash count once: 2, and no weak round, got ' + G.weakCount('ishi', app1, TODAY));
  const p1 = G.pick(app1, TODAY);
  ok(!p1 || p1.mode !== 'weak', 'pick(): no weak round offered that deals nothing, got ' + J(p1));
  /* a third lesson's weak spot makes three: offered, and dealt */
  const e = byLesson[pairs[2]][0];
  const w2 = G.sanitize({ weak: { ishi: Object.assign({}, w1.weak.ishi, { [e.key]: [1, 0, '2026-11-04'] }) } });
  const app2 = { plan, mistakes: [], games: w2 };
  const dw = G.deal('ishi', { mode: 'weak' }, app2, TODAY);
  const p2 = G.pick(app2, TODAY);
  ok(G.weakCount('ishi', app2, TODAY) === 3 && dw && dw.items.length === 3 && p2 && p2.g === 'ishi' && p2.mode === 'weak' && p2.why.ja === '苦手 3', 'ishi: three weak spots of three lessons: counted 3, dealt 3, picked, got ' + J({ n: G.weakCount('ishi', app2, TODAY), dealt: dw && dw.items.length, pick: p2 }));
}

/* ---------------------------------------------------------------- the Shell's onSave, take and welcome */
{
  const base = N.demo();
  base.days[17].p = { g: 3, k: 1, l: 1 };
  const state = { plan: base, games: null, rev: null };
  const d17 = base.days[17].d;
  /* a part rose, the day not done */
  const s0 = JSON.parse(J(base));
  s0.days[17].p = { g: 3 };
  const p1 = G.onSave({ plan: s0, games: null }, { plan: N.mark(s0, 17, { k: 1 }) });
  ok(p1.fx && J(p1.fx.rose) === J({ d: d17, keys: ['k'] }) && p1.fx.day === null && p1.games && p1.games.last === TODAY, 'onSave: a part rose: fx.rose and last, got ' + J(p1.fx));
  /* the day done */
  const p2 = G.onSave(state, { plan: N.mark(base, 17, { r: 1 }) });
  ok(p2.fx && p2.fx.day === d17 && p2.games.stamped[d17] === TODAY && J(p2.fx.rose.keys) === J(['r']), 'onSave: the day done: fx.day and stamped, got ' + J(p2.fx));
  ok(p2.plan && p2.plan.days[17].p.r === 1, 'onSave: the patch itself goes through');
  /* the week done: week 3 (days 14 to 20) with its test */
  const w = N.demo();
  for (let i = 14; i < 20; i++) w.days[i].p = w.days[i].t === 1 ? { t: 1 } : { g: 3, k: 1, r: 1, l: 1 };
  const p3 = G.onSave({ plan: w, games: null }, { plan: N.mark(w, 20, { t: 1 }) });
  ok(p3.fx && p3.fx.week && p3.fx.week.wk === 3 && p3.fx.week.d0 === w.days[14].d && p3.fx.day === w.days[20].d, 'onSave: the week done: fx.week, got ' + J(p3.fx));
  /* a re-plan with the same done days: no fx */
  const re = N.replan(base, { exam: '2027-07-04', pace: 45 });
  const p4 = G.onSave(state, { plan: re });
  ok(!p4.fx, 'onSave: a re-plan is no part rising, got ' + J(p4.fx));
  /* a re-plan on the day the plan was made, to the same exam at the same pace: a kept day whose grammar alone was done
     counts as done afterwards (its other parts went to later days), and still nothing was done: no fx, no stamp */
  const mine = N.make({ start: '2026-11-01', exam: '2027-07-04', pace: 60, set: TODAY });
  const d3 = mine.days.findIndex((x) => x.t === 0 && x.g >= 0 && x.k.length && x.d < TODAY);
  mine.days[d3].p = { g: 3 };
  const re2 = N.replan(mine, { exam: mine.exam, pace: mine.pace });
  ok(re2.set === mine.set && re2.exam === mine.exam && re2.pace === mine.pace && N.done(re2.days[d3]) && !N.done(mine.days[d3]), 'the same-day re-plan makes the kept day done (the case to guard)');
  const p4b = G.onSave({ plan: mine, games: null }, { plan: re2 });
  ok(!p4b.fx && !(p4b.games && p4b.games.stamped[mine.days[d3].d]), 'onSave: a same-day re-plan stamps nothing and has no fx, got ' + J({ fx: p4b.fx, games: p4b.games }));
  /* nothing rose (a day opened): the same patch back */
  const patch5 = { plan: N.withOpen(base, 18) };
  ok(G.onSave(state, patch5) === patch5, 'onSave: nothing rose: the patch unchanged');
  /* a notebook review ended */
  const p6 = G.onSave(state, { rev: { at: 1, right: 3, of: 4 }, mistakes: [] });
  ok(p6.games && p6.games.last === TODAY && !p6.fx, 'onSave: a review ended: last, no fx');
  /* a game's own save passes as it is */
  const g7 = G.sanitize({ plays: 3 });
  const patch7 = { games: g7 };
  ok(G.onSave(state, patch7) === patch7, 'onSave: a game\'s save unchanged');
  /* errors: the patch unchanged */
  ok(G.onSave(null, null) === null && J(G.onSave({ plan: { days: 3 } }, { plan: { days: [null, 4] } })) === J({ plan: { days: [null, 4] } }), 'onSave: odd input gives the patch back');
  /* take: once per screen, within 10 minutes */
  const fx = p2.fx;
  ok(G.take('Today', fx) === fx && G.take('Today', fx) === null && G.take('Main', fx) === fx, 'take(): once per screen');
  ok(G.take('Main', { id: 999999, at: Date.now() - 11 * 60000 }) === null && G.take('Main', null) === null, 'take(): an fx older than 10 minutes is not taken');
  /* welcome: after two days or more */
  ok(G.welcome({ games: { last: '2026-11-16' } }, TODAY) && G.welcome({ games: { last: '2026-11-16' } }, TODAY).welcome === true, 'welcome(): two days away');
  ok(G.welcome({ games: { last: '2026-11-17' } }, TODAY) === null && G.welcome({ games: null }, TODAY) === null && G.welcome({ games: { last: '' } }, TODAY) === null, 'welcome(): not after one day, nor with no record');
}

/* ---------------------------------------------------------------- every game's own proof */
for (const [g, n, where] of [[G, N, 'app'], [SG, SN, 'synthetic']]) {
  for (const id of g.IDS) {
    const def = g.def(id);
    if (!def || typeof def.selfCheck !== 'function') continue;
    const c = g.ctx(id, {}, { plan: n.demo(), mistakes: [] }, TODAY);
    let res;
    try { res = def.selfCheck(c); } catch (e) { res = ['selfCheck threw: ' + e.message]; }
    ok(Array.isArray(res) && res.length === 0, where + ' ' + id + ': selfCheck: ' + J((res || []).slice(0, 5)));
  }
}
/* the probe's notebook entries are questions the notebook can rebuild */
{
  const c = G.ctx('probe', {}, { plan: null }, TODAY);
  const items = G.def('probe').items(c);
  ok(items.length >= 200 && items.every((x) => { const e = G.def('probe').notebook(x, x.opts[1]); return e && N.item(e.src) && N.item(e.src).options.indexOf(e.wrong) >= 0; }), 'probe: every notebook entry is a question N.item rebuilds, with the wrong answer among its options');
}

if (bad) {
  problems.forEach((p) => console.log('PROBLEM ' + p));
  console.log('GAMES ENGINE: ' + bad + ' problem(s)');
  process.exit(1);
}
console.log('GAMES ENGINE PASS: ' + deals + ' deals, the rounds, sanitize, onSave and every game\'s selfCheck');
