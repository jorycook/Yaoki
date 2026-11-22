// The N1 plan engine (yaoki-n1/project/n1.js, window.ykN1) without a browser, loaded with the content bank as
// check/level.js loads it, on the dates each check needs. It checks what a plan always keeps (plans for every
// session and daily time, and plans made again: dates unbroken, a week test every 7th day, no item laid out twice,
// every item laid out when the time allows, what was learnt kept as a credit) and each review finding the engine
// fixes: engine-1 to engine-8 and engine-11, journey-1, journey-5, journey-6 and journey-15, content-5 (its n1.js
// part). Then that older plans and callers still work, and that the sample plan's days are as they were.
// Run: node check/engine-n1.js (a few seconds). It ends with ENGINE N1 PASS, or ENGINE N1 FAIL and the count.
'use strict';

process.env.YK_LEVEL = process.env.YK_LEVEL || 'N1';
const assert = require('node:assert/strict');
const { course } = require('./level.js');

/* one engine per date ("today" is window.__ykToday): plans are plain data, so they pass from one to the next */
const engines = {};
const at = (d) => engines[d] || (engines[d] = course(d));
const N = at('2026-11-18');
const KEYS = ['g', 'k', 'w', 'r', 'l'];
const POOL = N.reviewPool.length;
const OF = { g: N.lessons.length, k: N.kanji.length, w: N.words.length, r: N.readings.length, l: N.listenings.length };
const per = (plan) => plan.pace * 0.85;

let failures = 0;
function test(name, fn) {
  const t0 = Date.now();
  try {
    fn();
    console.log('ok   ' + name + ' (' + (Date.now() - t0) + ' ms)');
  } catch (err) {
    failures++;
    console.log('FAIL ' + name + '\n     ' + String(err && err.message || err).split('\n').join('\n     '));
  }
}
/* the engine's objects are made in its own context (other prototypes): compare plain copies */
const plainOf = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const same = (a, b, msg) => assert.deepEqual(plainOf(a), plainOf(b), msg);
const differ = (a, b, msg) => assert.notDeepEqual(plainOf(a), plainOf(b), msg);
const no = (issues, what) => assert.ok(!issues.length, what + ':\n' + issues.slice(0, 8).join('\n') + (issues.length > 8 ? '\n… ' + issues.length + ' in all' : ''));

/* ---------- what a plan always keeps ---------- */
/* the items done on a plan's days, and its credit: the sets progress() counts */
function learnt(plan) {
  const s = {};
  KEYS.forEach((key) => {
    s[key] = new Set((plan.past || {})[key] || []);
    plan.days.forEach((x) => {
      if (x.t !== 0) return;
      const p = x.p || {};
      const did = key === 'g' ? p.g >= 3 : key === 'r' ? p.r : key === 'l' ? p.l : p.k;
      if (!did) return;
      if (key === 'k' || key === 'w') (x[key] || []).forEach((i) => s[key].add(i));
      else if (x[key] >= 0) s[key].add(x[key]);
    });
  });
  return s;
}
/* dates unbroken from the start to the day before the exam, a week test on every 7th day, each item on one study day
   at most and never one the credit holds, everything somewhere when the plan says it covers everything; a review
   day's reading and listening taught before it */
function planIssues(E, plan, o = {}) {
  const out = [];
  const days = plan.days;
  days.forEach((x, i) => {
    if (x.d !== E.add(plan.start, i)) out.push(`day ${i} is dated ${x.d}, not the start + ${i}`);
    if ((i % 7 === 6) !== (x.t === 1)) out.push(`day ${i}: the week test is every 7th day (t ${x.t})`);
    if (!x.p || typeof x.p !== 'object') out.push(`day ${i} has no progress`);
  });
  if (!o.examPast && days.length && E.add(days[days.length - 1].d, 1) !== plan.exam) out.push(`the last day ${days[days.length - 1].d} is not the day before the exam ${plan.exam}`);
  const seen = { g: {}, k: {}, w: {}, r: {}, l: {} };
  days.forEach((x, i) => {
    if (x.t !== 0) return;
    const put = (key, it) => { if (seen[key][it] != null) out.push(`${key} ${it} is on days ${seen[key][it]} and ${i}`); seen[key][it] = i; };
    if (x.g >= 0) put('g', x.g);
    if (x.r >= 0) put('r', x.r);
    if (x.l >= 0) put('l', x.l);
    (x.k || []).forEach((k) => put('k', k));
    (x.w || []).forEach((w) => put('w', w));
  });
  const past = plan.past || {};
  KEYS.forEach((key) => (past[key] || []).forEach((it) => { if (seen[key][it] != null) out.push(`credit ${key} ${it} is also laid out, on day ${seen[key][it]}`); }));
  if (plan.cov && plan.cov.f >= 1) {
    KEYS.forEach((key) => {
      const credit = new Set(past[key] || []);
      const missing = [];
      for (let it = 0; it < OF[key]; it++) if (seen[key][it] == null && !credit.has(it)) missing.push(it);
      if (missing.length) out.push(`cov.f is 1, but ${missing.length} ${key} are nowhere (${missing.slice(0, 5).join(', ')})`);
    });
  }
  days.forEach((x, i) => {
    if (x.t !== 2) return;
    ['r', 'l'].forEach((key) => {
      if (!(x[key] >= 0)) return;
      if (!((seen[key][x[key]] != null && seen[key][x[key]] < i) || (past[key] || []).includes(x[key]))) out.push(`review day ${i} re-serves ${key} ${x[key]}, not taught before it`);
    });
  });
  return out;
}
/* every learning day within the minutes chosen (pace × 0.85), or within its lesson, reading and listening when they
   alone take more; a day may take one kanji and one word over its exact share (journey-15) */
function loadIssues(plan) {
  const C = N.COST;
  const out = [];
  plan.days.forEach((x, i) => {
    if (x.t !== 0 || N.empty(x)) return;
    const base = (x.g >= 0 ? C.g : 0) + (x.r >= 0 ? C.r : 0) + (x.l >= 0 ? C.l : 0);
    const m = base + x.k.length * C.k + x.w.length * C.w;
    if (m > Math.max(per(plan), base) + C.k + C.w) out.push(`day ${i} takes ${m} min (base ${base}, pace ${plan.pace})`);
  });
  return out;
}

const STARTS = ['2026-10-14', '2026-11-18', '2027-02-01', '2027-05-20'];
const PLANS = [];
STARTS.forEach((start) => at(start).sessions(start).forEach((s) => [30, 45, 60].forEach((pace) => PLANS.push(at(start).make({ start, exam: s.date, pace, set: start })))));

test('plans for every session and daily time keep their shape: ' + PLANS.length + ' plans', () => {
  PLANS.forEach((p) => {
    no(planIssues(N, p), `${p.start} → ${p.exam} at ${p.pace} min`);
    assert.ok(p.cov.f > 0 && p.cov.f <= 1, 'coverage between 0 and 1');
    KEYS.forEach((key) => assert.equal(p.cov[key], p.days.filter((x) => x.t === 0).reduce((n, x) => n + (key === 'k' || key === 'w' ? x[key].length : x[key] >= 0 ? 1 : 0), 0), `cov.${key} counts the study days' items (${p.start} → ${p.exam}, ${p.pace})`));
    const pv = N.preview({ start: p.start, exam: p.exam, pace: p.pace });
    assert.equal(pv.all, p.cov.f >= 1, 'preview().all says whether the plan covers everything');
    /* when the time allows: the study days less the reserve hold the course at this pace, and a lesson, a reading and
       a listening item a day */
    const S = p.days.filter((x) => x.t !== 1).length;
    const room = S - (S >= 20 ? Math.min(12, Math.round(S * 0.1)) : 0);
    const C = N.COST;
    const need = OF.g * C.g + OF.k * C.k + OF.w * C.w + OF.r * C.r + OF.l * C.l;
    if (room >= Math.max(Math.ceil(need / per(p)), OF.g, OF.r, OF.l)) assert.ok(p.cov.f >= 1, `${p.start} → ${p.exam} at ${p.pace}: the time allows, so everything is laid out`);
  });
});

/* ---------- engine-6: a day holds one lesson, reading and listening at most; enough days for each ---------- */
test('engine-6: a plan that covers everything lays out all 96 readings, 96 listening items and 48 lessons, at every pace', () => {
  PLANS.filter((p) => p.cov.f >= 1).forEach((p) => {
    ['g', 'r', 'l'].forEach((key) => assert.equal(new Set(p.days.filter((x) => x.t === 0 && x[key] >= 0).map((x) => x[key])).size, OF[key], `${p.exam} at ${p.pace}: every ${key} laid out`));
  });
  /* the 60-minute plans that used to stop at 91: July and December 2027 from 18 Nov 2026 */
  ['2027-07-04', '2027-12-05'].forEach((exam) => {
    const p = N.make({ start: '2026-11-18', exam, pace: 60 });
    assert.ok(p.cov.f >= 1 && p.cov.learn >= 96, exam + ' at 60 min: 96 learning days or more, got ' + p.cov.learn);
    ['r.u8l4.2', 'r.u8l5', 'r.u8l5.2', 'r.u8l6', 'r.u8l6.2'].forEach((src) => assert.ok(p.days.some((x) => x.t === 0 && x.r >= 0 && N.readings[x.r].src === src), src + ' is laid out'));
  });
});
test('engine-6: when the learning days are fewer than a stream\'s items, the plan says it is short and lays out the same share of each', () => {
  /* a 60-minute plan whose learning days (study days less the reserve) are 91 to 95: time for everything, days for 96
     items short */
  let found = null;
  for (let n = 0; n < 160 && !found; n++) {
    const start = N.add('2027-01-04', n);
    const E = at('2026-11-18');
    for (const s of E.sessions(start)) {
      const p = E.make({ start, exam: s.date, pace: 60, set: start });
      if (p.cov.learn >= 91 && p.cov.learn < 96) { found = p; break; }
    }
  }
  assert.ok(found, 'a 60-minute plan with 91 to 95 learning days');
  assert.ok(found.cov.f < 1 && Math.abs(found.cov.f - found.cov.learn / 96) < 1e-9, 'its coverage is the share the days fit: ' + found.cov.f);
  assert.equal(N.preview({ start: found.start, exam: found.exam, pace: 60 }).all, false, 'preview() says it is short');
  ['r', 'l'].forEach((key) => assert.equal(found.cov[key], found.cov.learn, key + ': one a learning day'));
  no(planIssues(N, found), 'its shape');
  /* a re-plan with only grammar left: one lesson a day, all of them when the days allow */
  const E = at('2026-11-18');
  let p = E.make({ start: '2026-11-18', exam: '2027-12-05', pace: 45 });
  const t = '2027-03-01';
  const left = new Set(N.lessons.map((_, i) => i).slice(8));
  p.days.forEach((x, i) => { if (x.d < t) p = E.mark(p, i, x.t === 1 ? { t: 1 } : x.t === 2 ? { v: 1, r: 1, l: 1 } : { g: left.has(x.g) ? 0 : 3, k: 1, r: 1, l: 1 }); });
  /* the lessons not done (40) move on; everything else is done, laid out before today */
  [45, 60].forEach((pace) => {
    const r = at(t).replan(p, { pace });
    const laid = new Set(r.days.filter((x) => x.d >= t && x.t === 0 && x.g >= 0).map((x) => x.g));
    assert.ok(r.cov.f >= 1, 'grammar only, at ' + pace + ' min: it covers everything');
    no(planIssues(N, r), 'grammar only, at ' + pace + ' min');
    assert.ok([...left].filter((g) => !laid.has(g) && !learnt(p).g.has(g)).length === 0, 'every lesson left is laid out at ' + pace + ' min');
  });
});

/* ---------- journey-15: the days come out about even ---------- */
test('journey-15: kanji and words follow the time each day has left, so lesson days and the others take about the same', () => {
  PLANS.forEach((p) => no(loadIssues(p), `${p.start} → ${p.exam} at ${p.pace} min`));
  /* the July plan at 45 and 60 minutes: lesson days and other days within a few minutes on average */
  [45, 60].forEach((pace) => {
    const p = N.make({ start: '2026-11-18', exam: '2027-07-04', pace });
    const C = N.COST;
    const m = (x) => (x.g >= 0 ? C.g : 0) + (x.r >= 0 ? C.r : 0) + (x.l >= 0 ? C.l : 0) + x.k.length * C.k + x.w.length * C.w;
    const learn = p.days.filter((x) => x.t === 0 && !N.empty(x));
    const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
    const g = avg(learn.filter((x) => x.g >= 0).map(m)), o = avg(learn.filter((x) => x.g < 0).map(m));
    assert.ok(Math.abs(g - o) < 3, `at ${pace} min, lesson days average ${g.toFixed(1)} and the others ${o.toFixed(1)}`);
    assert.ok(g <= per(p) + 1, `at ${pace} min, lesson days average ${g.toFixed(1)}, within the ${per(p)} minutes`);
  });
  /* the totals stay as the share of the time gives them */
  PLANS.forEach((p) => {
    assert.equal(p.cov.k, Math.min(OF.k, p.cov.f >= 1 ? OF.k : Math.round(OF.k * p.cov.f)), 'the kanji total');
    assert.equal(p.cov.w, Math.min(OF.w, p.cov.f >= 1 ? OF.w : Math.round(OF.w * p.cov.f)), 'the word total');
  });
});

/* ---------- journey-1: review days ---------- */
test('journey-1: a review day holds a reading and a listening item re-served the oldest first, and keeps to the minutes', () => {
  PLANS.forEach((p) => {
    const taught = { r: [], l: [] };
    let turn = 0;
    p.days.forEach((x, i) => {
      if (x.t === 0) { ['r', 'l'].forEach((key) => { if (x[key] >= 0) taught[key].push(x[key]); }); return; }
      if (x.t !== 2) return;
      ['r', 'l'].forEach((key) => {
        if (!taught[key].length) { assert.ok(!(x[key] >= 0), `review day ${i} with nothing taught before holds no ${key}`); return; }
        assert.equal(x[key], taught[key][turn % taught[key].length], `${p.exam} at ${p.pace}, review day ${i}: ${key} the oldest first, round again`);
      });
      turn++;
      /* as the screens read it: view(), the mixed review, the minutes */
      const v = N.view(p, i);
      assert.ok(v.kind === 'review' && v.reading && v.reading.again && v.reading.item && v.listening && v.listening.again && v.listening.item, `review day ${i}: view() gives its reading and listening, marked again`);
      if (turn <= 3 || turn % 25 === 0) {
        const qs = N.testFor(p, i);
        const want = Math.floor(per(p) - N.COST.r - N.COST.l);
        assert.equal(qs.length, want, `review day ${i} at ${p.pace} min: ${want} questions, a minute each, with its reading and listening within the time`);
        assert.equal(qs.filter((q) => q.review).length, 6, 'six of them of the earlier levels');
        const mins = N.minutes(p, i);
        assert.ok(mins.all <= per(p) + 0.5 && mins.r === N.COST.r && mins.l === N.COST.l && mins.v === want, 'minutes(): ' + JSON.stringify(mins));
      }
    });
  });
  /* done: the mixed review, the reading and the listening, as a study day's parts */
  const p = N.make({ start: '2026-11-18', exam: '2027-07-04', pace: 45 });
  const i = p.days.findIndex((x) => x.t === 2);
  assert.equal(N.done(N.mark(p, i, { v: 1 }).days[i]), false, 'a review day is not done with its mixed review alone');
  assert.equal(N.done(N.mark(p, i, { v: 1, r: 1 }).days[i]), false, 'nor without its listening');
  assert.equal(N.done(N.mark(p, i, { v: 1, r: 1, l: 1 }).days[i]), true, 'it is done with all three');
  /* the first review day of the learner's July plan at 45 minutes holds 29 questions, a reading and a listening item */
  assert.equal(i, 141, 'the first review day of the July plan at 45 min');
  assert.equal(N.testFor(p, i).length, 29, '29 questions');
  assert.equal(N.view(p, i).reading.src, 'r.u1l1', 'the oldest reading first');
});
test('journey-1: the review days of an older plan (no reading or listening) are done with the mixed review, sized to the minutes', () => {
  const p = N.make({ start: '2026-11-18', exam: '2027-07-04', pace: 45 });
  p.days.forEach((x) => { if (x.t === 2) { x.r = -1; x.l = -1; } });
  const i = p.days.findIndex((x) => x.t === 2);
  assert.equal(N.done(N.mark(p, i, { v: 1 }).days[i]), true, 'done with v');
  const v = N.view(p, i);
  assert.ok(!v.reading && !v.listening, 'no reading or listening');
  assert.equal(N.testFor(p, i).length, Math.floor(per(p)), 'the whole time for its mixed review');
  no(planIssues(N, p), 'its shape');
});
test('journey-1: a plan made again lays out the reading and listening of its new review days, and keeps those of its kept days', () => {
  let p = N.make({ start: '2026-11-18', exam: '2027-07-04', pace: 60 });
  const first = p.days.findIndex((x) => x.t === 2);
  p.days.forEach((x, i) => { if (i <= first + 2) p = N.mark(p, i, x.t === 1 ? { t: 1 } : x.t === 2 ? { v: 1, r: 1, l: 1 } : { g: 3, k: 1, r: 1, l: 1 }); });
  const t = p.days[first + 3].d;
  const r = at(t).replan(p, { pace: 45 });
  for (let i = first; i <= first + 2; i++) if (r.days[i].t === 2) same([r.days[i].r, r.days[i].l, N.done(r.days[i])], [p.days[i].r, p.days[i].l, true], 'kept review day ' + i);
  assert.ok(r.days.filter((x) => x.d >= t && x.t === 2).every((x) => x.r >= 0 && x.l >= 0), 'every new review day holds a reading and a listening item');
  no(planIssues(N, r), 'its shape');
});

/* ---------- engine-1: missed tests before a new plan ---------- */
test('engine-1: after Change the plan, a week test missed before it no longer holds the learner back, but still opens and stamps', () => {
  const E = at('2026-06-01');
  let p = E.make({ start: '2026-06-01', exam: '2026-12-06', pace: 45 });
  for (let i = 0; i < 5; i++) p = E.mark(p, i, { g: 3, k: 1, r: 1, l: 1 });
  const t = '2026-07-05';
  const r = at(t).replan(p, {});
  const cur = N.current(r);
  assert.equal(r.days[cur].d, t, 'the day to work on is today, not the week-1 test of 7 Jun; got ' + r.days[cur].d);
  [6, 13, 20, 27].forEach((i) => assert.ok(N.passed(r, i), 'the week test of day ' + i + ' is passed over'));
  assert.ok(!N.passed(r, cur) && !N.passed(r, 34 + 6), 'today and later tests are not passed over');
  const r2 = at(t).replan(r, { pace: 60 });
  assert.equal(r2.days[N.current(r2)].d, t, 'a second re-plan: still today');
  const taken = N.mark(r, 6, { t: 1 });
  assert.ok(!N.passed(taken, 6) && N.done(taken.days[6]), 'taken later, the test is done, not passed over');
  /* on the exam day itself, re-planned to the next session with the week tests never taken */
  const E2 = at('2026-12-06');
  let s = E2.make({ start: '2026-06-01', exam: '2026-12-06', pace: 45 });
  for (let i = 0; i < 100; i++) if (s.days[i].t !== 1) s = E2.mark(s, i, s.days[i].t === 2 ? { v: 1, r: 1, l: 1 } : { g: 3, k: 1, r: 1, l: 1 });
  const s2 = E2.replan(s, { exam: '2027-07-04' });
  assert.ok(s2.days[E2.current(s2)].d >= '2026-12-06', 'on the exam day, the new plan starts at today: ' + s2.days[E2.current(s2)].d);
  /* a plan never re-planned passes nothing over, whatever today is */
  const fresh = at('2026-12-01').make({ start: '2026-10-01', exam: '2026-12-06', pace: 45, set: '2026-10-01' });
  assert.ok(fresh.days.every((x, i) => !N.passed(fresh, i)), 'nothing before plan.set, nothing passed over');
  assert.equal(N.current(fresh), 0, 'the first day not done');
  assert.ok(!N.passed({ days: [{ d: '2026-01-01', t: 1, p: {} }] }, 0), 'a plan without set passes nothing over');
});

/* ---------- engine-2: sessions near the exam ---------- */
test('engine-2: sessions(from, keep) keeps the plan\'s exam while it is ahead, and the list as it was otherwise', () => {
  const s0 = N.sessions('2026-10-14');
  same(s0.map((x) => x.date), ['2026-12-06', '2027-07-04', '2027-12-05'], 'from 14 Oct 2026, as before');
  same(N.sessions('2026-11-22', '2026-12-06').map((x) => x.date), ['2026-12-06', '2027-07-04', '2027-12-05'], '14 days before: listed anyway');
  ['2026-11-23', '2026-11-25', '2026-12-05'].forEach((d) => {
    const ss = N.sessions(d, '2026-12-06');
    same(ss.map((x) => x.date), ['2026-12-06', '2027-07-04', '2027-12-05'], d + ': the plan\'s exam first, three in all');
    assert.ok(ss[0].kept && ss[0].ja === '2026年12月' && ss[0].en === 'December 2026' && ss[0].announced, d + ': marked kept, named as the others');
    same(N.sessions(d).map((x) => x.date), ['2027-07-04', '2027-12-05', '2028-07-02'], d + ': a new goal still needs two weeks');
  });
  same(N.sessions('2026-12-06', '2026-12-06').map((x) => x.date), ['2027-07-04', '2027-12-05', '2028-07-02'], 'on the exam day itself the next goal moves on');
  same(N.sessions('2026-12-07', '2026-12-06').map((x) => x.date), ['2027-07-04', '2027-12-05', '2028-07-02'], 'after it too');
  same(N.sessions('2026-11-25', 'not a date').map((x) => x.date), N.sessions('2026-11-25').map((x) => x.date), 'a keep that is not a date is left alone');
  /* Goal's re-plan near the exam keeps the exam */
  const E = at('2026-11-25');
  const plan = E.make({ start: '2026-10-01', exam: '2026-12-06', pace: 30, set: '2026-10-01' });
  const ss = E.sessions(undefined, plan.exam);
  assert.equal(E.replan(plan, { exam: ss[0].date, pace: 60 }).exam, '2026-12-06', 'the re-plan keeps 6 December');
});

/* ---------- engine-3: the course reviewed after the exam ---------- */
test('engine-3: a new calendar after the exam reviews the N1 course it credits', () => {
  const E = at('2026-06-01');
  let p = E.make({ start: '2026-06-01', exam: '2026-12-06', pace: 45 });
  p.days.forEach((x, i) => { p = E.mark(p, i, x.t === 1 ? { t: 1 } : x.t === 2 ? { v: 1, r: 1, l: 1 } : { g: 3, k: 1, r: 1, l: 1 }); });
  const E2 = at('2026-12-07');
  const r = E2.replan(p, { exam: '2027-07-04' });
  assert.ok(r.past && r.past.g.length === OF.g && r.past.k.length === OF.k, 'the whole course is a credit');
  [0, 6, 50, 100, r.days.length - 2].forEach((i) => {
    const qs = E2.testFor(r, i);
    const n1 = qs.filter((q) => !q.review).length;
    assert.ok(n1 >= 10, `day ${i}: ${n1} questions from the N1 course, of ${qs.length}`);
  });
  assert.ok(r.days.filter((x) => x.t === 2).every((x) => x.r >= 0 && x.l >= 0), 'its review days re-serve the credited reading and listening');
  /* half done: the credited lessons come back in the review days */
  const H = at('2026-06-01');
  let h = H.make({ start: '2026-06-01', exam: '2026-12-06', pace: 45 });
  for (let i = 0; i < 60; i++) h = H.mark(h, i, h.days[i].t === 1 ? { t: 1 } : { g: 3, k: 1, r: 1, l: 1 });
  const h2 = E2.replan(h, { exam: '2027-07-04' });
  const asked = new Set();
  h2.days.forEach((x, i) => { if (x.t === 2) E2.testFor(h2, i).forEach((q) => { if (/^g\./.test(q.src)) asked.add(q.src.split('.')[1]); }); });
  const credited = h2.past.g.map((li) => N.lessons[li].id);
  assert.ok(credited.length > 10 && credited.every((id) => asked.has(id)), `every credited lesson comes back: ${credited.filter((id) => asked.has(id)).length} of ${credited.length}`);
});

/* ---------- engine-4: today under way ---------- */
test('engine-4: Change the plan in the middle of today\'s lesson keeps it on today, at the step reached', () => {
  const E = at('2026-11-18');
  let p = E.make({ start: '2026-11-18', exam: '2027-07-04', pace: 45 });
  p = E.mark(p, 0, { g: 3, k: 1, r: 1, l: 1 });
  p = E.mark(p, 1, { g: 3, k: 1, r: 1, l: 1 });
  const t = '2026-11-20';
  const i = 2;
  const before = JSON.parse(JSON.stringify(p.days[i]));
  assert.ok(before.g >= 0 && before.k.length, 'day 2 holds a lesson and kanji');
  p = E.mark(p, i, { g: 2, l: 1 });
  [60, 45].forEach((pace) => {
    const r = at(t).replan(p, { pace });
    const y = r.days[i];
    same([y.g, y.k, y.w, y.r, y.l, y.p], [before.g, before.k, before.w, before.r, before.l, { g: 2, l: 1 }], 'today stays whole, at ' + pace + ' min');
    assert.ok(!N.done(y) && !N.empty(y) && N.current(r) === i, 'today is still the day to work on');
    no(planIssues(N, r), 'nothing of today laid out again, at ' + pace + ' min');
    assert.equal(N.view(r, i).title, N.titleOf(before.g), 'its title is still the lesson');
  });
  /* a lesson started on an earlier day goes on with its steps to the day it now falls on */
  let q = E.make({ start: '2026-11-18', exam: '2027-07-04', pace: 45 });
  const li = q.days.findIndex((x, j) => j > 0 && x.t === 0 && x.g >= 0);
  for (let j = 0; j < li; j++) if (q.days[j].t === 0) q = E.mark(q, j, { g: 3, k: 1, r: 1, l: 1 });
  q = E.mark(q, li, { g: 2 });
  const g = q.days[li].g;
  const r2 = at(N.add('2026-11-18', li + 2)).replan(q, {});
  const lands = r2.days.findIndex((x) => x.t === 0 && x.g === g);
  assert.ok(lands > li && r2.days[lands].p.g === 2, `the lesson moves on with p.g 2: day ${lands}, ${JSON.stringify(lands >= 0 && r2.days[lands].p)}`);
  assert.ok(r2.days[li].g < 0 && r2.days[li].p.g == null, 'the day it left keeps no lesson and no steps');
  no(planIssues(N, r2), 'its shape');
  /* and one opened early */
  let e = E.make({ start: '2026-11-18', exam: '2027-07-04', pace: 45 });
  const ei = e.days.findIndex((x, j) => j > 3 && x.t === 0 && x.g >= 0);
  e = E.mark(e, ei, { g: 1, r: 1 });
  const eg = e.days[ei].g;
  const r3 = E.replan(e, { pace: 30 });
  const elands = r3.days.findIndex((x) => x.t === 0 && x.g === eg);
  assert.ok(elands >= 0 && r3.days[elands].p.g === 1 && r3.days[ei].r === e.days[ei].r, 'a day opened early keeps its reading; its lesson moves on with p.g 1');
  /* one opened early with only its teach pages read keeps nothing: it takes new work, and its lesson keeps the step */
  let o = E.make({ start: '2026-11-18', exam: '2027-07-04', pace: 45 });
  const oi = o.days.findIndex((x, j) => j > 3 && x.t === 0 && x.g >= 0);
  o = E.mark(o, oi, { g: 1 });
  const o1 = E.replan(o, { pace: 45 });
  assert.ok(!N.empty(o1.days[oi]), 'the day opened early is not left with nothing on it: ' + JSON.stringify(o1.days[oi]));
  const ol = o1.days.findIndex((x) => x.t === 0 && x.g === o.days[oi].g);
  assert.ok(ol >= 0 && o1.days[ol].p.g === 1, 'its lesson keeps its teach pages read: day ' + ol);
  no(planIssues(N, o1), 'its shape');
  /* a lesson part-way on the day before the week test, re-planned on the test day: it goes on tomorrow with its steps.
     Made again the same day, the plan is the same: the day it came to is not taken for a day opened early and emptied */
  let w = E.make({ start: '2026-11-18', exam: '2027-07-04', pace: 45 });
  const wl = [5, 4, 3, 2, 1, 0].find((j) => w.days[j].g >= 0);
  for (let j = 0; j < 6; j++) w = E.mark(w, j, j === wl ? { g: 2, k: 1, r: 1, l: 1 } : { g: 3, k: 1, r: 1, l: 1 });
  const T = at(w.days[6].d);
  const w1 = T.replan(w, {});
  assert.ok(w1.days[7].g === w.days[wl].g && w1.days[7].p.g === 2, 'the lesson goes on the next day with its steps: ' + JSON.stringify(w1.days[7]));
  const w2 = T.replan(w1, {});
  same(w2.days, w1.days, 'made again the same day: the same days');
  const w3 = T.replan(w2, { pace: 60 });
  assert.ok(w3.days.every((x) => !(x.d >= w.days[6].d && x.t === 0 && N.empty(x))), 'and at another pace, no day ahead with nothing on it');
  assert.ok(w3.days.some((x) => x.t === 0 && x.g === w.days[wl].g && x.p.g === 2), 'the lesson still has its steps');
});
/* the kanji and words lesson part-way (Scene keeps its place in p: ks the furthest step, kq the quiz part-way, kn on
   without handwriting) counts as started, so Change the plan keeps today whole and the place is not lost */
test('engine-4: Change the plan in the middle of today\'s kanji lesson keeps today and its place (ks, kq, kn)', () => {
  const E = at('2026-11-18');
  let p = E.make({ start: '2026-11-18', exam: '2027-07-04', pace: 45 });
  p = E.mark(p, 0, { g: 3, k: 1, r: 1, l: 1 });
  p = E.mark(p, 1, { g: 3, k: 1, r: 1, l: 1 });
  const t = '2026-11-20';
  const i = 2;
  const before = JSON.parse(JSON.stringify(p.days[i]));
  assert.ok(before.k.length && before.w.length, 'day 2 holds kanji and words');
  const places = [{ ks: 2 }, { ks: 3, kn: 1 }, { ks: 4, kq: { z: 'q', m: [true, false] } }];
  places.forEach((place) => {
    const q = E.mark(p, i, place);
    assert.ok(N.started(q.days[i]), 'counted as started: ' + JSON.stringify(place));
    [60, 30].forEach((pace) => {
      const r = at(t).replan(q, { pace });
      const y = r.days[i];
      same([y.g, y.k, y.w, y.r, y.l, y.p], [before.g, before.k, before.w, before.r, before.l, place], 'today stays whole with its place ' + JSON.stringify(place) + ', at ' + pace + ' min');
      no(planIssues(N, r), 'nothing of today laid out again, ' + JSON.stringify(place) + ' at ' + pace + ' min');
    });
  });
  assert.ok(!N.started(E.mark(p, i, { ks: 1 }).days[i]) && !N.started(E.mark(p, i, { kq: { z: 'q', m: [] } }).days[i]), 'the kanji step alone, or a quiz with no answer kept, is not a start');
});

/* ---------- engine-5: an earlier exam after working ahead ---------- */
test('engine-5: days done early past a new, earlier exam keep what was learnt on them', () => {
  const E = at('2027-01-01');
  let p = E.make({ start: '2027-01-01', exam: '2027-12-05', pace: 30 });
  for (let i = 0; i <= 250; i++) p = E.mark(p, i, p.days[i].t === 1 ? { t: 1 } : p.days[i].t === 2 ? { v: 1, r: 1, l: 1 } : { g: 3, k: 1, r: 1, l: 1 });
  const before = N.progress(p);
  const r = at('2027-03-01').replan(p, { exam: '2027-07-04' });
  same(N.progress(r), before, 'progress is kept');
  assert.ok(r.past && r.past.g.length > 0, 'the dropped days\' work is a credit');
  no(planIssues(N, r), 'its shape');
  /* one day opened early past the new exam */
  let q = E.make({ start: '2027-01-01', exam: '2027-12-05', pace: 30 });
  const d = q.days.findIndex((x) => x.d >= '2027-07-20' && x.t === 0 && x.k.length);
  q = E.mark(q, d, { g: 3, k: 1, r: 1, l: 1 });
  const b2 = N.progress(q);
  const r2 = at('2027-03-01').replan(q, { exam: '2027-07-04' });
  same(N.progress(r2), b2, 'a single day: progress kept');
  const x = q.days[d];
  assert.ok(x.k.every((k) => r2.past.k.includes(k)) && x.w.every((w) => r2.past.w.includes(w)), 'its kanji and words are credited');
  /* an earlier credit is kept with the new one */
  let c = E.make({ start: '2027-01-01', exam: '2027-12-05', pace: 30 });
  c.past = { g: [47], k: [1112], w: [], r: [], l: [] };
  c = E.mark(c, d, { k: 1 });
  const r3 = at('2027-03-01').replan(c, { exam: '2027-07-04' });
  assert.ok(r3.past.g.includes(47) && r3.past.k.includes(1112) && x.k.every((k) => r3.past.k.includes(k)), 'the credits merge');
});

/* ---------- re-plans keep what was learnt ---------- */
test('a plan made again (missed days, days ahead, other times and dates) keeps its shape and every credit', () => {
  const cases = [];
  ['2027-07-04', '2027-12-05'].forEach((exam) => [30, 60].forEach((pace) => {
    const E = at('2026-11-18');
    let p = E.make({ start: '2026-11-18', exam, pace });
    /* 20 days: most done, some half done, a missed week test, a day opened early */
    for (let i = 0; i < 20; i++) {
      const x = p.days[i];
      if (x.t === 1) { if (i !== 13) p = E.mark(p, i, { t: 1 }); continue; }
      p = E.mark(p, i, i % 5 === 3 ? { g: 1, r: 1 } : i % 7 === 4 ? { k: 1 } : { g: 3, k: 1, r: 1, l: 1 });
    }
    p = E.mark(p, 30, { l: 1, k: 1 });
    [['2026-12-12', {}], ['2026-12-12', { pace: 45 }], ['2027-01-20', { exam: '2027-12-05', pace: 45 }], ['2027-01-20', { pace: 30 }]].forEach(([t, o]) => cases.push({ p, t, o, name: `${exam} at ${pace}, re-planned ${t} ${JSON.stringify(o)}` }));
  }));
  cases.forEach(({ p, t, o, name }) => {
    const r = at(t).replan(p, o);
    no(planIssues(N, r), name);
    const a = learnt(p), b = learnt(r);
    KEYS.forEach((key) => a[key].forEach((it) => assert.ok(b[key].has(it), `${name}: ${key} ${it} learnt before is still learnt`)));
    assert.ok(N.current(r) >= 0 && (N.done(r.days[N.current(r)]) === false || N.current(r) === r.days.length - 1), name + ': a day to work on');
    assert.ok(r.days.every((x, i) => x.d >= t || N.done(x) || N.empty(x) || N.passed(r, i)), name + ': nothing before today still holds the learner back');
    const r2 = at(t).replan(r, o);
    no(planIssues(N, r2), name + ', made again');
    same(learnt(r2), learnt(r), name + ': the same credit made again');
    /* a study day from today on always holds something: a lesson part-way that moved on with its steps does not make
       the day it came to look opened early, to be emptied when the plan is made again */
    [r, r2].forEach((x, n) => no(x.days.map((y, i) => (y.d >= t && y.t === 0 && N.empty(y) ? `day ${i} (${y.d}) has nothing on it` : '')).filter(Boolean), name + (n ? ', made again' : '')));
  });
});

/* ---------- engine-7: the day quiz asks every kanji ---------- */
test('engine-7: the day quiz (kanjiQuiz(plan, i, 8), as Scene calls it) asks every kanji of the day, once', () => {
  PLANS.filter((p) => p.start === '2026-11-18').forEach((p) => {
    p.days.forEach((x, i) => {
      if (x.t !== 0 || !x.k.length) return;
      const qs = N.kanjiQuiz(p, i, 8);
      same(qs.map((q) => +q.src.split('.')[1]), x.k, `${p.exam} at ${p.pace}, day ${i}: one question for each kanji, in order`);
      qs.forEach((q) => { const ki = +q.src.split('.')[1]; assert.equal(+q.src.split('.')[2], N.bestWord(N.kanji[ki], 0), 'the word with the most wrong readings of its own'); });
    });
  });
  assert.equal(N.kanjiQuiz(N.make({ start: '2026-11-18', exam: '2027-12-05', pace: 60 }), 0, 8).length, N.make({ start: '2026-11-18', exam: '2027-12-05', pace: 60 }).days[0].k.length, 'day 0 at 60 minutes: every kanji');
  /* Scene's stand-in plan (only days) for a day whose kanji the bank no longer holds all of */
  const p = N.make({ start: '2026-11-18', exam: '2027-07-04', pace: 45 });
  const stub = { days: p.days.map((x, i) => (i === 3 ? { ...x, k: x.k.concat([99999]) } : x)) };
  assert.equal(N.kanjiQuiz(stub, 3, 8).length, p.days[3].k.length, 'a kanji the bank does not hold is left out');
});

/* ---------- engine-8: the review of the earlier levels ---------- */
test('engine-8: the earlier levels\' questions come once each before any comes back, as each day asks them', () => {
  PLANS.filter((p) => p.start === '2026-11-18' || p.start === '2027-02-01').forEach((p) => {
    const seen = new Map();
    let asked = 0;
    let place = 0;
    p.days.forEach((x, i) => {
      assert.equal(N.reviewAt(p, i), place, `${p.exam} at ${p.pace}, day ${i}: it starts where the days before it ended`);
      let qs = [];
      if (x.t === 0) qs = x.k.length || x.w.length ? N.dayReview(p, i, 2) : [];
      else qs = N.testFor(p, i).filter((q) => q.review);
      assert.equal(qs.length, N.reviewCount(p, i), `day ${i}: reviewCount is what the day asks`);
      place += qs.length;
      qs.forEach((q) => {
        if (asked < POOL) assert.ok(!seen.has(q.src), `${p.exam} at ${p.pace}: ${q.src} comes back on day ${i} after day ${seen.get(q.src)}, with ${asked} of ${POOL} asked`);
        seen.set(q.src, i);
        asked++;
      });
    });
  });
  /* the reviewer's case: day 0's quiz, the week-1 test and day 12's quiz share nothing */
  const p = N.make({ start: '2026-11-18', exam: '2027-07-04', pace: 45 });
  const a = N.dayReview(p, 6, 4).map((q) => q.src), b = N.dayReview(p, 12, 2).map((q) => q.src), c = N.dayReview(p, 0, 2).map((q) => q.src);
  assert.ok(![...a, ...c].some((s) => b.includes(s)) && !a.some((s) => c.includes(s)), 'no shared question');
});

/* ---------- engine-11 ---------- */
test('engine-11: a notebook name g.<lesson> with no question part is no question, and nothing throws', () => {
  ['g.u1l1', 'g.u1l1.', 'g.u1l1.q9', 'g.u1l1.x3', 'g.u1l1.d', 'g.zz.x0', 'g', ''].forEach((src) => assert.equal(N.item(src), null, src + ' gives null'));
  assert.equal(N.grammarQ(0, undefined), null, 'grammarQ without a question part');
  assert.equal(N.grammarQ(0, 7), null, 'grammarQ with a number');
  ['d0', 'd1', 'd2', 'x0', 'x1', 'x2', 's'].forEach((w) => assert.ok(N.item('g.u1l1.' + w), 'g.u1l1.' + w + ' is a question'));
});

/* ---------- journey-5, content-5: the kanji reading questions' wrong options ---------- */
const KANJI = /[㐀-䶿一-鿿豈-﫿々〆ヶ]/g;
const shape = (s) => String(s).replace(KANJI, 'K');
const tail = (s) => { const sh = shape(s); return sh.slice(sh.lastIndexOf('K') + 1); };
test('journey-5, content-5: a reading question borrows only readings of its own shape, and always has three options at least', () => {
  const banks = [['N1', N.kanji, 'k.'], ['N2', N.bank.review.kanji, 'x.k.']];
  /* every reading of both banks, with the spellings that have it */
  const words = {};
  const all = [];
  banks.forEach(([, KB]) => KB.forEach((k) => k.w.forEach((w) => { (words[w.r] || (words[w.r] = [])).push(w.w); all.push(w); })));
  banks.forEach(([name, KB, pre]) => {
    let three = 0, off = 0, give4 = 0;
    KB.forEach((k, ki) => k.w.forEach((w, wj) => {
      const q = N.item(pre + ki + '.' + wj);
      assert.ok(q && q.options.length >= 3 && q.options.length <= 4, `${name} ${w.w}: three or four options, got ${q && q.options.length}`);
      assert.equal(new Set(q.options).size, q.options.length, `${name} ${w.w}: distinct options`);
      assert.equal(q.options[q.answer - 1], w.r, `${name} ${w.w}: the answer is its reading`);
      const own = new Set(w.x);
      /* not its own, not one of its kanji's own readings that the okurigana proves wrong: borrowed */
      const borrowed = q.options.filter((o) => o !== w.r && !own.has(o) && !(k.kun || []).some((r) => r.includes('.') && r.replace('.', '') === o));
      const offShape = borrowed.filter((o) => !(words[o] || []).some((s) => s !== w.w && (shape(s) === shape(w.w) || tail(s) === tail(w.w))));
      if (q.options.length === 3) three++;
      if (q.options.length === 4) assert.equal(offShape.length, 0, `${name} ${w.w} ${w.r} [${q.options.join(' ')}]: a four-option question borrows only its own shape or okurigana`);
      else if (offShape.length) {
        /* the last resort only once nothing of its shape or okurigana is left to borrow */
        const left = all.filter((o) => o.w !== w.w && !o.w.includes(k.c) && /^[ぁ-ゟー]+$/.test(o.r) && !q.options.includes(o.r) && (shape(o.w) === shape(w.w) || tail(o.w) === tail(w.w)));
        assert.equal(left.length, 0, `${name} ${w.w} [${q.options.join(' ')}]: borrows beyond its shape while ${left.map((o) => o.w).slice(0, 4).join(' ')} were left`);
      }
      off += offShape.length;
      const t = tail(w.w);
      if (t && q.options.length === 4 && q.options.filter((o) => o.endsWith(t)).length === 1) give4++;
      /* the notebook's question is the quiz's, in another order */
      const quiz = N.readingQ(ki, wj, 'd7', pre === 'k.' ? undefined : KB);
      same([...quiz.options].sort(), [...q.options].sort(), `${name} ${w.w}: the same options with any salt`);
    }));
    assert.equal(give4, 0, `${name}: in a four-option question the okurigana never gives the answer away`);
    console.log(`     ${name}: ${KB.reduce((n, k) => n + k.w.length, 0)} words, ${three} with three options, ${off} wrong options from the last resort`);
  });
  /* the reviewers' examples: a noun's wrong options are never borrowed from a word with okurigana (ふまえる for
     隊員), and 呼ぶ's all end in ぶ */
  const find = (spelling) => { for (let ki = 0; ki < N.kanji.length; ki++) { const wj = N.kanji[ki].w.findIndex((w) => w.w === spelling); if (wj >= 0) return { q: N.item('k.' + ki + '.' + wj), w: N.kanji[ki].w[wj] }; } return null; };
  const seen = [];
  ['隊員', '刑', '猿', '嫁', '津波', '浜', '氏名', '委員', '難民', '笑い', '呼ぶ'].forEach((s) => {
    const f = find(s);
    if (!f) return;
    const { q, w } = f;
    seen.push(s + ' [' + q.options.join(' ') + ']');
    q.options.forEach((o) => {
      if (o === w.r || w.x.includes(o)) return;
      assert.ok((words[o] || []).some((sp) => tail(sp) === tail(w.w)), `${s} [${q.options.join(' ')}]: ${o} is borrowed from a word that ends as ${s} does`);
    });
    if (tail(w.w)) assert.ok(q.options.every((o) => o.endsWith(tail(w.w))), `${s}: every option ends in ${tail(w.w)}: ${q.options.join(' ')}`);
  });
  console.log('     ' + seen.join(', '));
});
test('content-5: the week test and the mixed review ask each kanji\'s word with the most wrong readings of its own', () => {
  const most = (k) => Math.max(...k.w.map((w) => Math.min(3, new Set(w.x.filter((r) => r && r !== w.r)).size)));
  const ownN = (k, wj) => Math.min(3, new Set(k.w[wj].x.filter((r) => r && r !== k.w[wj].r)).size);
  const p = N.make({ start: '2026-11-18', exam: '2027-07-04', pace: 45 });
  let n = 0;
  p.days.forEach((x, i) => {
    if (x.t === 0 || (x.t === 2 && i % 9)) return;
    N.testFor(p, i).forEach((q) => {
      if (q.review || !/^k\./.test(q.src)) return;
      const [, ki, wj] = q.src.split('.').map(Number);
      assert.equal(ownN(N.kanji[ki], wj), most(N.kanji[ki]), `day ${i}: ${q.src} asks a word with ${most(N.kanji[ki])} of its own`);
      n++;
    });
  });
  assert.ok(n > 300, 'kanji questions checked: ' + n);
  /* the week test asks another word than the day quiz when two have as many */
  let other = 0, could = 0;
  p.days.forEach((x, i) => {
    if (x.t !== 1 || N.weekMixed(p, Math.floor(i / 7) + 1)) return;
    N.testFor(p, i).filter((q) => /^k\./.test(q.src)).forEach((q) => {
      const ki = +q.src.split('.')[1];
      const k = N.kanji[ki];
      if (k.w.filter((w, j) => ownN(k, j) === most(k)).length > 1) { could++; if (+q.src.split('.')[2] !== N.bestWord(k, 0)) other++; }
    });
  });
  assert.equal(other, could, 'a tie gives another word than the day quiz\'s');
});

/* ---------- journey-6: week tests ---------- */
test('journey-6: a week test\'s options are in an order of its own, the answer kept; the same test gives the same order', () => {
  const p = N.make({ start: '2026-11-18', exam: '2027-07-04', pace: 45 });
  let n = 0, kept = 0;
  for (let wk = 1; wk <= 20; wk++) {
    const i = wk * 7 - 1;
    const qs = N.testFor(p, i);
    same(N.testFor(p, i), qs, 'week ' + wk + ': the same every time');
    qs.forEach((q) => {
      const c = N.item(q.src);
      assert.ok(c, q.src + ' rebuilds');
      assert.equal(q.options[q.answer - 1], c.options[c.answer - 1], `week ${wk}, ${q.src}: the right option is the right one`);
      same([...q.options].sort(), [...c.options].sort(), `${q.src}: the same options`);
      if (q.order) differ(q.options, q.tiles, `${q.src}: tiles never in the sentence's order`);
      if (!q.review) { n++; if (JSON.stringify(q.options) === JSON.stringify(c.options)) kept++; }
    });
  }
  assert.ok(kept / n < 0.15, `few questions keep the order the week met them in: ${kept} of ${n}`);
  /* a mixed review too */
  const r = p.days.findIndex((x) => x.t === 2);
  const qs = N.testFor(p, r);
  assert.ok(qs.every((q) => { const c = N.item(q.src); return q.options[q.answer - 1] === c.options[c.answer - 1]; }), 'a mixed review keeps each answer');
});
test('journey-6: with the learner\'s mistakes, the week\'s missed items come first in their part, and the test is as long', () => {
  const p = N.make({ start: '2026-11-18', exam: '2027-07-04', pace: 45 });
  const wk = 2, i = 13;
  const days = p.days.slice(7, 13).filter((x) => x.t === 0);
  const kd = days.find((x) => x.k.length > 3);
  const mk = kd.k[kd.k.length - 1];
  const wd = days.filter((x) => x.w.length).pop();
  const mw = wd.w[wd.w.length - 1];
  const lesson = days.filter((x) => x.g >= 0).pop().g;
  const wsrc = 'w.' + N.lessons[N.words[mw].li].id + '.' + N.words[mw].i;
  const mistakes = [
    { src: 'k.' + mk + '.0', wrong: 'x', at: 1 },
    { src: wsrc, wrong: 'y', at: 2 },
    { src: 'g.' + N.lessons[lesson].id + '.d1', wrong: 'z', at: 3 },
    { src: 'g.' + N.lessons[lesson].id + '.x2', wrong: 'z', at: 4 },
    { src: 'k.0.0', wrong: 'not this week', at: 5 },
    { src: 'w.' + N.lessons[N.words[mw].li].id + '.0', wrong: 'cleared', at: 6, cleared: '2026-11-30' },
  ];
  const plain = N.testFor(p, i);
  const qs = N.testFor(p, i, mistakes);
  assert.equal(qs.length, plain.length, 'as long as without mistakes');
  assert.equal(N.weekTest(p, wk, mistakes).length, N.weekTest(p, wk).length, 'weekTest too');
  const part = (pre) => qs.filter((q) => !q.review && q.src.startsWith(pre));
  assert.equal(part('k.')[0].src, 'k.' + mk + '.0', 'the missed kanji first, with the word missed');
  assert.equal(part('w.')[0].src, wsrc, 'the missed word first');
  same(part('g.').slice(0, 2).map((q) => q.src).sort(), ['g.' + N.lessons[lesson].id + '.d1', 'g.' + N.lessons[lesson].id + '.x2'].sort(), 'the missed drill and exam-style question first');
  assert.ok(!qs.some((q) => q.src === 'k.0.0'), 'a mistake of another week is not added');
  assert.ok(qs.slice(-4).every((q) => q.review), 'the four of the earlier levels last');
  /* weekMixed says what testFor does, and what the screens work out from weekTest's length */
  PLANS.filter((x) => x.start === '2026-11-18').forEach((pl) => {
    for (let w = 1; w <= Math.ceil(pl.days.length / 7); w++) {
      const mixed = N.weekTest(pl, w).length < 6;
      assert.equal(N.weekMixed(pl, w), mixed, `${pl.exam} at ${pl.pace}, week ${w}`);
      if (pl.days[w * 7 - 1]) assert.equal(N.testFor(pl, w * 7 - 1).filter((q) => q.review).length, mixed ? 6 : 4, `week ${w}: four or six of the earlier levels`);
    }
  });
});

/* ---------- older plans and callers ---------- */
test('older callers: every export is still there, and the calls the screens make still give what they gave', () => {
  const names = ['bank', 'lessons', 'units', 'kanji', 'mocks', 'words', 'word', 'wordAt', 'wordIndex', 'readings', 'listenings', 'reading', 'listening', 'reviewQ', 'dayReview', 'reviewPool', 'unitOf', 'lessonIndex', 'titleOf', 'today', 'add', 'diff', 'fmt', 'sessions', 'COST', 'make', 'replan', 'preview', 'current', 'done', 'empty', 'started', 'progress', 'mark', 'withOpen', 'openDay', 'lessonDay', 'todayIndex', 'stamps', 'result', 'view', 'weekTheme', 'segs', 'plain', 'blanks', 'order', 'readingQ', 'kanjiQuiz', 'wordQ', 'grammarQ', 'weekTest', 'reviewQuiz', 'testFor', 'item', 'mockQ', 'localDay', 'due', 'reviewed', 'demo'];
  names.forEach((k) => assert.ok(N[k] !== undefined, 'N.' + k));
  ['passed', 'weekMixed', 'reviewAt', 'reviewCount', 'bestWord', 'minutes'].forEach((k) => assert.equal(typeof N[k], 'function', 'new: N.' + k));
  /* what e2e-n1.js expects of a plan made on 14 Oct 2026 for July 2027 at 60 minutes */
  const E = at('2026-10-14');
  assert.equal(E.sessions().length, 3, 'three sessions');
  const p = E.make({ start: '2026-10-14', exam: '2027-07-04', pace: 60 });
  assert.equal(p.days.slice(0, 7).map((x) => x.t).join(''), '0000001', 'six study days and a week test');
  const v = E.view(p, 0);
  assert.ok(v.kanji.length && v.words.length && v.grammar && v.reading && v.listening, 'the first day holds a lesson, kanji, words, reading and listening');
  const b = E.view(p, 1);
  assert.ok(b.reading.kind !== 'short' && b.listening.kind !== 'quick', 'the second day holds the longer reading and listening');
  assert.ok(E.preview({ start: '2026-10-14', exam: '2027-07-04', pace: 60 }).all, 'everything is taught at 60 minutes');
  const week = E.testFor(p, 6);
  assert.ok(week.length >= 6 && week.slice(-4).every((q) => q.review) && week.filter((q) => q.review).length === 4, 'the week test ends with four review questions');
  const quiz = E.kanjiQuiz(p, 0, 8).concat(v.wi.map((wi) => E.wordQ(wi)), E.dayReview(p, 0, 2));
  assert.ok(quiz.slice(-2).every((q) => q.review), 'the day quiz ends with two review questions');
  /* deterministic: the same plan and questions every time */
  same(E.make({ start: '2026-10-14', exam: '2027-07-04', pace: 60 }), p, 'make()');
  same(E.testFor(p, 13), E.testFor(p, 13), 'testFor()');
});
test('older plans: a plan laid out before these fixes still reads, works and re-plans', () => {
  /* a plan as the earlier engine kept it: kanji and words in equal ranges, review days with nothing but the review */
  const E = at('2026-12-01');
  const p = E.make({ start: '2026-11-18', exam: '2027-07-04', pace: 45, set: '2026-11-18' });
  const learnDays = p.days.filter((x) => x.t === 0);
  const K = learnDays.reduce((n, x) => n + x.k.length, 0), W = learnDays.reduce((n, x) => n + x.w.length, 0);
  learnDays.forEach((x, j) => { x.k = [...Array(K).keys()].slice(Math.floor((j * K) / learnDays.length), Math.floor(((j + 1) * K) / learnDays.length)); x.w = [...Array(W).keys()].slice(Math.floor((j * W) / learnDays.length), Math.floor(((j + 1) * W) / learnDays.length)); });
  p.days.forEach((x) => { if (x.t === 2) { x.r = -1; x.l = -1; } });
  let q = p;
  for (let i = 0; i < 10; i++) q = E.mark(q, i, q.days[i].t === 1 ? { t: 1 } : { g: 3, k: 1, r: 1, l: 1 });
  q.days.forEach((x, i) => { E.view(q, i); });
  assert.equal(E.current(q), 10, 'the day to work on');
  assert.ok(E.testFor(q, 13).length > 6 && E.kanjiQuiz(q, 11, 8).length === q.days[11].k.length, 'its tests and quizzes');
  const r = E.replan(q, { pace: 60 });
  no(planIssues(N, r), 'made again');
  same(learnt(r), learnt(q), 'its credit');
  for (let i = 0; i < 10; i++) same(r.days[i], q.days[i], 'kept day ' + i + ' as it was');
});
test('the sample plan: its days as they were drawn, its review days with a reading and a listening item', () => {
  const d = at('2026-10-14').demo();
  const s = JSON.stringify({ start: d.start, exam: d.exam, pace: d.pace, set: d.set, open: d.open, cov: d.cov, days: d.days.filter((x) => x.t !== 2) });
  let h = 2166136261;
  for (let c = 0; c < s.length; c++) { h ^= s.charCodeAt(c); h = Math.imul(h, 16777619) >>> 0; }
  assert.equal(h.toString(16) + ' ' + s.length, '2db665ca 8506', 'its study and test days, unchanged');
  same(N.progress(d), { g: 15, k: 184, w: 158, r: 15, l: 15 }, 'by day 17: 15 lessons, 184 kanji, 158 words');
  const rv = d.days.filter((x) => x.t === 2);
  assert.ok(rv.length === 15 && rv.every((x) => x.r >= 0 && x.l >= 0), 'its 15 review days hold a reading and a listening item');
  assert.equal(N.view(d, 56).reading.src, 'r.u1l1', 'the first review day re-serves the first reading');
  assert.equal(N.testFor(d, 56).length, Math.floor(60 * 0.85 - 9), 'its mixed review fits the 60 minutes');
});

if (failures) {
  console.log(`\nENGINE N1 FAIL (${failures} failed)`);
  process.exit(1);
}
console.log('\nENGINE N1 PASS');
