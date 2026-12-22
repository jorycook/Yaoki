/* Yaoki N1: the study plan, and what the screens show from the content bank.
 * n1-content.js (made by tools/build-content.mjs from content/) holds the bank: the grammar units and their 48
 * lessons (3 patterns, 5 words, a reading item and a listening item each), the 1,113 kanji, the mini mocks.
 * This file turns the learner's exam date and daily minutes into a plan of days, keeps each day's progress,
 * and builds the questions of the kanji quiz, the week tests and the notebook from the bank. Every screen of
 * the N1 app reads the plan through it; the plan itself lives in the app's saved state (app.plan). */
(function () {
  'use strict';
  var B = window.__ykN1 || { units: [], lessons: [], kanji: [], mocks: [] };

  /* ---------- dates: ISO strings (2026-12-06), counted in whole days ---------- */
  var DAY = 86400000;
  function iso(t) { return new Date(t).toISOString().slice(0, 10); }
  /* the device's own date at a moment (a timestamp from Date.now()), as today() counts days */
  function localDay(t) { var n = new Date(t); return iso(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())); }
  function ms(d) { var p = d.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function add(d, n) { return iso(ms(d) + n * DAY); }
  function diff(a, b) { return Math.round((ms(b) - ms(a)) / DAY); }
  /* today on this device; a test (on a developer's machine) can set it with ?ykdate=2026-10-14 */
  function today() {
    if (window.__ykToday) return window.__ykToday;
    try {
      var q = new URLSearchParams(location.search).get('ykdate');
      if (q && /^\d{4}-\d\d-\d\d$/.test(q) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return q;
    } catch (e) { /* no address to read */ }
    var n = new Date();
    return iso(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
  }
  var WD_JA = '日月火水木金土';
  var WD_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MON_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function parts(d) { var t = new Date(ms(d)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), w: t.getUTCDay() }; }
  var fmt = {
    ja: function (d) { var p = parts(d); return p.y + '年' + p.m + '月' + p.d + '日（' + WD_JA[p.w] + '）'; },
    md: function (d) { var p = parts(d); return p.m + '月' + p.d + '日（' + WD_JA[p.w] + '）'; },
    en: function (d) { var p = parts(d); return WD_EN[p.w] + ' ' + p.d + ' ' + MON_EN[p.m - 1] + ' ' + p.y; },
    short: function (d) { var p = parts(d); return p.d + ' ' + MON_EN[p.m - 1].slice(0, 3); },
  };

  /* the JLPT is held on the first Sunday of July and of December; the coming sessions a plan can aim at.
     Only the date of the next December session is announced as this app is made.
     keep (optional): a plan's own exam date, kept while it is still ahead (engine-2). A new goal needs two weeks to
     prepare, so a session less than 14 days away is left out; but re-planning near the exam must not move the exam
     on, so when keep is ahead (not the exam day itself, when the next goal moves on) and left out, it comes first,
     marked kept: true, and the list stays at three */
  var ANNOUNCED = { '2026-12-06': true };
  function firstSunday(y, m) { var t = Date.UTC(y, m - 1, 1); var w = new Date(t).getUTCDay(); return iso(t + ((7 - w) % 7) * DAY); }
  function sessions(from, keep) {
    from = from || today();
    var y = +from.slice(0, 4);
    var out = [];
    for (var yy = y; yy <= y + 2 && out.length < 3; yy++) {
      [7, 12].forEach(function (m) {
        var d = firstSunday(yy, m);
        /* at least two weeks to prepare */
        if (diff(from, d) >= 14 && out.length < 3) out.push({ date: d, announced: !!ANNOUNCED[d], ja: yy + '年' + m + '月', en: MON_EN[m - 1] + ' ' + yy });
      });
    }
    if (typeof keep === 'string' && /^\d{4}-\d\d-\d\d$/.test(keep) && diff(from, keep) > 0 && !out.some(function (x) { return x.date === keep; })) {
      var kp = parts(keep);
      out.unshift({ date: keep, announced: !!ANNOUNCED[keep], ja: kp.y + '年' + kp.m + '月', en: MON_EN[kp.m - 1] + ' ' + kp.y, kept: true });
      if (out.length > 3) out.pop();
    }
    return out;
  }

  /* ---------- the bank, in teaching order ---------- */
  var LESSONS = B.lessons;
  /* every lesson's words in lesson order: its five, then the fifteen of its word bank (vocab2), numbered on from 5.
     A word's name is w.<lesson id>.<n> */
  var WORDS = [];
  LESSONS.forEach(function (l, li) { (l.vocab || []).concat(l.vocab2 || []).forEach(function (_, n) { WORDS.push({ li: li, i: n }); }); });
  function lessonIndex(id) { for (var i = 0; i < LESSONS.length; i++) if (LESSONS[i].id === id) return i; return -1; }
  function wordAt(l, n) { return n < (l.vocab || []).length ? l.vocab[n] : (l.vocab2 || [])[n - (l.vocab || []).length] || null; }
  function word(wi) { var x = WORDS[wi]; return x ? wordAt(LESSONS[x.li], x.i) : null; }
  function wordIndex(id, n) { var li = lessonIndex(id); for (var i = 0; i < WORDS.length; i++) if (WORDS[i].li === li && WORDS[i].i === n) return i; return -1; }
  /* the reading and listening banks: each lesson's short item, then its longer one (reading2, listening2) when written.
     An entry names its lesson, its kind and its src (r.<lesson id>, r.<lesson id>.2; l.<lesson id>, l.<lesson id>.2) */
  var READINGS = [], LISTENINGS = [];
  LESSONS.forEach(function (l, li) {
    READINGS.push({ li: li, id: l.id, kind: 'short', src: 'r.' + l.id, item: l.reading });
    if (l.reading2) READINGS.push({ li: li, id: l.id, kind: l.reading2.kind, src: 'r.' + l.id + '.2', item: l.reading2 });
    LISTENINGS.push({ li: li, id: l.id, kind: 'quick', src: 'l.' + l.id, item: l.listening, clips: ['l.' + l.id], slow: 'l.' + l.id + '.slow' });
    if (l.listening2) LISTENINGS.push({ li: li, id: l.id, kind: l.listening2.kind, src: 'l.' + l.id + '.2', item: l.listening2, clips: (l.listening2.audio || []).map(function (a) { return 'l.' + l.id + '.' + a.part; }) });
  });
  /* (reading / listening: the lesson's own short item, as the screens first read it; null for a bank item) */
  function reading(ri) { var e = READINGS[ri]; return e ? Object.assign({ lesson: LESSONS[e.li], reading: e.kind === 'short' ? e.item : null }, e) : null; }
  function listening(li) { var e = LISTENINGS[li]; return e ? Object.assign({ lesson: LESSONS[e.li], listening: e.kind === 'quick' ? e.item : null }, e) : null; }
  function bankIndex(list, src) { for (var i = 0; i < list.length; i++) if (list[i].src === src) return i; return -1; }

  /* ---------- the review of the earlier levels ----------
     B.review: the N2 grammar (n2), the N2 to N4 course questions (items) and the N2 kanji (kanji). Not laid out as a
     stream: the day quizzes, the week tests and the review days draw a few each, in a fixed shuffled order per plan */
  var RV = B.review || { n2: [], items: [], kanji: [] };
  var POOL = [];
  (RV.n2 || []).forEach(function (_, i) { POOL.push('x.n2.' + i); });
  (RV.items || []).forEach(function (it) { POOL.push(it.id); });
  (RV.kanji || []).forEach(function (k, ki) { if (k.w && k.w.length) POOL.push('x.k.' + ki + '.0'); });
  function unitOf(li) { var l = LESSONS[li]; return l ? B.units[l.unit - 1] : null; }

  /* ---------- the plan ----------
     From the first study day to the day before the exam, in weeks of 7 days: 6 study days, then a week test.
     Content comes in five streams, each in its own order: grammar lessons, kanji, words, reading, listening.
     Once everything is taught, the study days left are review days: a mixed review sized to the day, and a reading and
     a listening item taught before (revisit). A day's share is set by the daily minutes, with these estimates of what
     each item takes (minutes()) */
  var COST = { g: 25, k: 1, w: 1.5, r: 6, l: 3 };
  /* the rest of the daily time goes to the notebook's review */
  var USE = 0.85;
  /* a test question takes a minute, as WeekTest's clock allows (60 s each) (Q_MIN); a mixed review asks MIX_MIN at
     least */
  var Q_MIN = 1;
  var MIX_MIN = 12;
  /* the questions of the earlier levels a day asks: two in a study day's quiz, four in a week test, six in a mixed
     review (a review day, or the test of a week with nothing new) */
  var RVN = { day: 2, week: 4, mix: 6 };
  function streamSizes() { return { g: LESSONS.length, k: B.kanji.length, w: WORDS.length, r: READINGS.length, l: LISTENINGS.length }; }
  function total(n) { return n.g * COST.g + n.k * COST.k + n.w * COST.w + n.r * COST.r + n.l * COST.l; }

  /* the calendar of a plan: each date and whether it is a study day or a week test */
  function calendar(start, exam) {
    var out = [];
    var n = diff(start, exam);
    for (var i = 0; i < n; i++) out.push({ d: add(start, i), t: i % 7 === 6 ? 1 : 0, wk: Math.floor(i / 7) + 1 });
    return out;
  }

  /* lay out what is left of each stream over the study days given. Returns the coverage and the days filled in.
     left: { g: [lesson indices], k: [kanji indices], w: [word indices], r: [...], l: [...] } in teaching order */
  function fill(days, left, pace) {
    var study = days.filter(function (x) { return x.t === 0; });
    var S = study.length;
    var need = left.g.length * COST.g + left.k.length * COST.k + left.w.length * COST.w + left.r.length * COST.r + left.l.length * COST.l;
    var per = pace * USE;
    /* the days the content needs at this pace; a tenth of the plan (up to 12 days) is kept for review before the
       exam when the plan is long enough */
    var reserve = S >= 20 ? Math.min(12, Math.round(S * 0.1)) : 0;
    /* a day holds one lesson, one reading and one listening item at most, so there are at least as many learning days
       as the longest of those streams has items: none is left out while the plan says it covers everything (engine-6) */
    var longest = Math.max(left.g.length, left.r.length, left.l.length);
    /* with nothing left to teach, every study day is a review day */
    var learn = need <= 0 ? 0 : Math.max(1, Math.min(S - reserve, Math.max(Math.ceil(need / per), longest)));
    if (S === 0) learn = 0;
    /* what fits: everything, or the same share of every stream when time is short; and when the learning days are
       fewer than a stream's items, the share that stream fits (so preview().all and the screens say the plan is short) */
    var f = need <= 0 ? 1 : learn ? Math.min(1, (learn * per) / Math.max(1, need)) : 0;
    if (learn && longest > learn) f = Math.min(f, learn / longest);
    var take = function (arr, cap) { return arr.slice(0, Math.min(cap, f >= 1 ? arr.length : Math.round(arr.length * f))); };
    var g = take(left.g, learn), r = take(left.r, learn), l = take(left.l, learn), k = take(left.k, 1e9), w = take(left.w, 1e9);
    study.forEach(function (x, j) {
      x.g = -1; x.r = -1; x.l = -1; x.k = []; x.w = [];
      x.t = j < learn ? 0 : 2;
    });
    var spread = function (items, key, shift) {
      items.forEach(function (it, j) { var at = Math.min(learn - 1, Math.floor(((j + shift) * learn) / items.length)); study[at][key] = it; });
    };
    if (learn) {
      spread(g, 'g', 0);
      /* reading and listening fall between the grammar days when there are fewer of them than days */
      spread(r, 'r', g.length < learn ? 0.5 : 0);
      spread(l, 'l', g.length < learn ? 0.25 : 0);
      share(study.slice(0, learn), k, w);
    }
    return { learn: learn, f: f, g: g.length, k: k.length, w: w.length, r: r.length, l: l.length };
  }

  /* the minutes each day gets on top of its base so that the days come out level, as water fills a vessel: the level L
     where the days below it, filled up to it, take T in all. Returns max(0, L - base) for each day */
  function level(base, T) {
    if (!(T > 0) || !base.length) return base.map(function () { return 0; });
    var b = base.slice().sort(function (x, y) { return x - y; });
    var sum = 0, L = 0;
    for (var n = 1; n <= b.length; n++) {
      sum += b[n - 1];
      L = (T + sum) / n;
      if (n === b.length || L <= b[n]) break;
    }
    return base.map(function (x) { return Math.max(0, L - x); });
  }
  /* the kanji and words of the learning days, in teaching order, by the time each day has left after its lesson,
     reading and listening (journey-15): a lesson day takes fewer, the others more, so the days come out about even.
     The totals are the same as in equal ranges, which is what this gives when every day's base is the same */
  function share(days, k, w) {
    var base = days.map(function (x) { return (x.g >= 0 ? COST.g : 0) + (x.r >= 0 ? COST.r : 0) + (x.l >= 0 ? COST.l : 0); });
    var room = level(base, k.length * COST.k + w.length * COST.w);
    var sum = 0, at = [0];
    room.forEach(function (m) { sum += m; at.push(sum); });
    var cut = function (items, j) {
      if (j >= days.length) return items.length;
      return sum > 0 ? Math.floor((at[j] / sum) * items.length + 1e-9) : Math.floor((j * items.length) / days.length);
    };
    days.forEach(function (x, j) {
      x.k = k.slice(cut(k, j), cut(k, j + 1));
      x.w = w.slice(cut(w, j), cut(w, j + 1));
    });
  }

  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }

  /* the reading and listening of the review days (journey-1). A review day holds, besides its mixed review, one reading
     and one listening item already taught, as a study day holds its parts (x.r, x.l: bank indices), so view(), done(),
     Reading and Listening read them as they read a study day's. Each is re-served the oldest first, and round again
     when all have come back: what an earlier calendar taught (past), then the study days' items in date order, only
     those before the review day. only(x): the days to fill (a re-plan leaves the days it keeps as they are); without
     it, every review day */
  function revisit(days, past, only) {
    ['r', 'l'].forEach(function (key) {
      var bank = key === 'r' ? READINGS : LISTENINGS;
      var list = [];
      ((past || {})[key] || []).forEach(function (n) { if (bank[n] && list.indexOf(n) < 0) list.push(n); });
      var turn = 0;
      days.forEach(function (x) {
        if (x.t === 0) { if (x[key] >= 0 && bank[x[key]] && list.indexOf(x[key]) < 0) list.push(x[key]); return; }
        if (x.t !== 2) return;
        if (!only || only(x)) x[key] = list.length ? list[turn % list.length] : -1;
        turn++;
      });
    });
  }

  /* a new plan: from start (the first study day) to the day before the exam, at pace minutes a day */
  function make(o) {
    var days = calendar(o.start, o.exam);
    var n = streamSizes();
    var cov = fill(days, { g: range(n.g), k: range(n.k), w: range(n.w), r: range(n.r), l: range(n.l) }, o.pace);
    days.forEach(function (x) { x.p = {}; });
    revisit(days, null);
    return { v: 1, start: o.start, exam: o.exam, pace: o.pace, set: o.set || today(), days: days, cov: cov, of: n, open: null, tests: {}, mocks: {} };
  }

  /* a study day with nothing on it: a missed day whose work a new plan moved on */
  function empty(x) { return !!x && x.t === 0 && x.g < 0 && x.r < 0 && x.l < 0 && !(x.k || []).length && !(x.w || []).length; }
  /* what a day's part counts as done: grammar at 3 (learn, drill, exam-style), the others at 1. An empty day is never done.
     A review day is done with its mixed review (v), and its reading (r) and listening (l) when it holds them
     (journey-1; a review day of a plan made before review days held them has neither, and needs only v) */
  function done(x) {
    if (!x || empty(x)) return false;
    if (x.t === 1) return !!(x.p && x.p.t);
    if (x.t === 2) { var q = x.p || {}; return !!q.v && (!(x.r >= 0) || x.r >= READINGS.length || q.r >= 1) && (!(x.l >= 0) || x.l >= LISTENINGS.length || q.l >= 1); }
    var p = x.p || {};
    /* a part whose bank entry is gone (a plan saved against another bank) is not required */
    return (x.g < 0 || x.g >= LESSONS.length || p.g >= 3) && (!x.k.length && !x.w.length || p.k >= 1) && (x.r < 0 || x.r >= READINGS.length || p.r >= 1) && (x.l < 0 || x.l >= LISTENINGS.length || p.l >= 1);
  }
  /* a part begun: a lesson's steps, a part done, or the kanji and words lesson past its first step (Scene's p.ks, the
     furthest step reached: 2 the words) or with its quiz part-way (p.kq), so a re-plan keeps its place (ks, kq, kn) */
  function started(x) { var p = x && x.p; return !!(p && (p.g || p.k || p.r || p.l || p.t || p.v || p.ks >= 2 || (p.kq && Array.isArray(p.kq.m) && p.kq.m.length))); }

  /* a kept day not finished gives back what was not done, to be laid out again. A lesson started on it (p.g 1 or 2)
     goes with its steps: carry gets { g, pg }, and the steps move to the day the lesson lands on (engine-4), with its
     place in the drills (Drill's gn and gd), so its drills open where they were left (p-day-7) */
  function giveBack(x, carry) {
    var p = x.p || (x.p = {});
    if (!(p.g >= 3)) {
      if (x.g >= 0 && p.g >= 1) {
        if (carry) carry.push({ g: x.g, pg: p.g, gn: p.gn, gd: p.gd });
        delete p.g; delete p.gn; delete p.gd;
      }
      x.g = -1;
    }
    if (!p.r) x.r = -1;
    if (!p.l) x.l = -1;
    if (!p.k) { x.k = []; x.w = []; }
  }

  /* a new exam date or daily time: the days before today stay as they are (and today, if it is under way); from
     there on, what is not done yet is laid out again over the days left. A day's place in the list is its date, so
     the days stay unbroken; when the old plan ended before today (its exam has passed), a new calendar starts today.
     - Today under way (a part started) stays whole, its unfinished parts too, so a lesson half done is finished today
       (engine-4). A day before today, or one opened early, gives back what is not done; a lesson started on it takes
       its steps (p.g) to the day it now falls on. A day ahead with nothing finished on it (a lesson part-way, or the
       steps a lesson brought with it) keeps nothing and takes new work, so no day ahead is left with nothing on it.
     - Days past a new, earlier exam leave the plan; what was done on them is kept as a credit in plan.past, as a new
       calendar keeps what the old one taught, so progress() still counts it (engine-5).
     - The review days laid out now re-serve reading and listening (journey-1); the days kept keep theirs.
     A test or review day before today that was not done is passed over (passed(), engine-1). */
  function replan(plan, o) {
    var t = today();
    var exam = o.exam || plan.exam;
    var pace = o.pace || plan.pace;
    var n = streamSizes();
    /* what has been done anywhere in the old plan, early days included, is not taught again */
    var doneSet = function (key) {
      var s = {};
      ((plan.past || {})[key] || []).forEach(function (i) { s[i] = 1; });
      plan.days.forEach(function (x) {
        if (x.t !== 0) return;
        var p = x.p || {};
        var did = key === 'g' ? p.g >= 3 : key === 'r' ? p.r : key === 'l' ? p.l : p.k;
        if (!did) return;
        if (key === 'k' || key === 'w') (x[key] || []).forEach(function (i) { s[i] = 1; });
        else if (x[key] >= 0) s[x[key]] = 1;
      });
      return s;
    };
    var left = {};
    ['g', 'k', 'w', 'r', 'l'].forEach(function (key) { var s = doneSet(key); left[key] = range(n[key]).filter(function (i) { return !s[i]; }); });
    var last = plan.days.length ? plan.days[plan.days.length - 1].d : plan.start;
    var fresh = add(last, 1) < t;
    var keep = fresh ? [] : JSON.parse(JSON.stringify(plan.days.filter(function (x) { return x.d < t || (x.d === t && started(x)); })));
    /* lessons given back part-way, with their steps */
    var carry = [];
    /* the days kept but not finished give back what was not done; today under way keeps all of its parts, and they
       are taken out of what is left, so they are not laid out twice */
    keep.forEach(function (x) {
      if (x.t !== 0) return;
      if (x.d !== t) { giveBack(x, carry); return; }
      var drop = function (key, items) { var s = {}; items.forEach(function (i) { s[i] = 1; }); left[key] = left[key].filter(function (i) { return !s[i]; }); };
      ['g', 'r', 'l'].forEach(function (key) { if (x[key] >= 0) drop(key, [x[key]]); });
      drop('k', x.k || []);
      drop('w', x.w || []);
    });
    var start = fresh || !plan.days.length ? t : plan.start;
    var from = keep.length ? add(keep[keep.length - 1].d, 1) : start;
    var rest = calendar(start, exam).filter(function (x) { return x.d >= from; });
    /* a day ahead of today already worked on (opened early) stays as it is, with only what was done on it (one with
       nothing finished on it is laid out again); the others take what is left */
    var early = {};
    if (!fresh) plan.days.forEach(function (x) { if (x.d >= from && started(x)) early[x.d] = x; });
    var free = [];
    rest = rest.map(function (x) {
      var e = early[x.d];
      if (!e || e.t !== x.t) { free.push(x); return x; }
      var k = JSON.parse(JSON.stringify(e));
      if (k.t === 0) giveBack(k, carry);
      /* nothing finished on it (only a lesson part-way, which goes on with its steps, or steps a lesson brought with it
         to this day): it keeps nothing, so it takes new work like any day ahead, rather than stay on the path as a day
         with nothing on it */
      if (empty(k)) { free.push(x); return x; }
      k.kept = 1;
      return k;
    });
    var cov = fill(free, left, pace);
    free.forEach(function (x) { x.p = {}; x.laid = 1; });
    /* a lesson given back part-way keeps its steps on the day it now falls on, and its place in the drills */
    carry.forEach(function (c) {
      free.forEach(function (x) {
        if (x.t !== 0 || x.g !== c.g) return;
        x.p.g = Math.max(x.p.g || 0, c.pg);
        if (c.gn != null) x.p.gn = c.gn;
        if (c.gd != null) x.p.gd = c.gd;
      });
    });
    rest.forEach(function (x) { delete x.kept; });
    var days = keep.concat(rest);
    var sum = function (key) { var c = 0; days.forEach(function (x) { if (x.t === 0) c += key === 'k' || key === 'w' ? x[key].length : x[key] >= 0 ? 1 : 0; }); return c; };
    cov = { learn: cov.learn, f: cov.f, g: sum('g'), k: sum('k'), w: sum('w'), r: sum('r'), l: sum('l') };
    var out = JSON.parse(JSON.stringify(plan));
    out.exam = exam; out.pace = pace; out.start = start; out.cov = cov; out.set = t;
    /* a new calendar has new week numbers: the old week tests do not belong to it. What was learnt in the old
       calendar is kept as a credit, so it is not taught again and still counts as learnt */
    if (fresh) {
      var past = {};
      ['g', 'k', 'w', 'r', 'l'].forEach(function (key) { var d0 = doneSet(key); past[key] = Object.keys(d0).map(Number).sort(function (a, b) { return a - b; }); });
      out.past = past;
      out.tests = {};
      out.open = null;
    } else {
      /* the days past a new, earlier exam (and not kept) leave the plan: what was done on them joins the credit */
      var cut = exam > from ? exam : from;
      var gone = { g: [], k: [], w: [], r: [], l: [] };
      var any = false;
      plan.days.forEach(function (x) {
        if (x.d < cut || x.t !== 0) return;
        var p = x.p || {};
        var put = function (key, i) { if (i >= 0) { gone[key].push(i); any = true; } };
        if (p.g >= 3) put('g', x.g);
        if (p.r) put('r', x.r);
        if (p.l) put('l', x.l);
        if (p.k) { (x.k || []).forEach(function (i) { put('k', i); }); (x.w || []).forEach(function (i) { put('w', i); }); }
      });
      if (any) {
        var credit = out.past || {};
        ['g', 'k', 'w', 'r', 'l'].forEach(function (key) {
          var s = {};
          (credit[key] || []).concat(gone[key]).forEach(function (i) { s[i] = 1; });
          credit[key] = Object.keys(s).map(Number).sort(function (a, b) { return a - b; });
        });
        out.past = credit;
      }
    }
    /* the review days laid out now re-serve reading and listening; the days kept keep what they hold */
    revisit(days, out.past, function (x) { return !!x.laid; });
    days.forEach(function (x) { delete x.laid; });
    out.days = days;
    if (out.open != null && !days[out.open]) out.open = null;
    return out;
  }

  /* what the goal screen shows before the plan is made: its length and how much of the content it covers */
  function preview(o) {
    var p = make(o);
    var study = p.days.filter(function (x) { return x.t !== 1; }).length;
    var lastLearn = -1;
    p.days.forEach(function (x, i) { if (x.t === 0 && (x.g >= 0 || x.k.length || x.w.length || x.r >= 0 || x.l >= 0)) lastLearn = i; });
    return {
      weeks: Math.ceil(p.days.length / 7),
      days: p.days.length,
      study: study,
      cov: p.cov,
      of: p.of,
      all: p.cov.f >= 1,
      /* the week by which every lesson has been met; after it, review until the exam */
      doneWeek: lastLearn >= 0 ? Math.floor(lastLearn / 7) + 1 : 0,
      perDay: { k: Math.round(p.cov.k / Math.max(1, p.cov.learn)), w: Math.round((p.cov.w / Math.max(1, p.cov.learn)) * 10) / 10 },
    };
  }

  /* a test or review day dated before the plan was last made or changed (plan.set) and not done: a day a new plan
     passed over (engine-1). Change the plan lays out again what is not done of the study days before today, but a
     week test or review missed then cannot move; it no longer holds the learner back. current() goes past it, and
     Main's red line and "days behind" and Readiness's "late" should too; it still opens from the path, and is
     stamped if it is done later */
  function passed(plan, i) {
    var x = plan && plan.days && plan.days[i];
    return !!x && (x.t === 1 || x.t === 2) && typeof plan.set === 'string' && x.d < plan.set && !done(x);
  }
  /* the day to work on: the first one not done (empty days and days passed over are passed over), or the last day */
  function current(plan) {
    for (var i = 0; i < plan.days.length; i++) if (!done(plan.days[i]) && !empty(plan.days[i]) && !passed(plan, i)) return i;
    return plan.days.length - 1;
  }
  /* a copy of the plan with a day's progress raised (never lowered) */
  function mark(plan, i, patch) {
    var out = JSON.parse(JSON.stringify(plan));
    var p = out.days[i].p || (out.days[i].p = {});
    Object.keys(patch).forEach(function (k) { p[k] = typeof patch[k] === 'number' ? Math.max(p[k] || 0, patch[k]) : patch[k]; });
    return out;
  }
  function withOpen(plan, i) { var out = JSON.parse(JSON.stringify(plan)); out.open = i; return out; }
  /* the day the lesson screens show: the one opened on the path, or else the day to work on */
  function openDay(plan) { return plan && plan.open != null && plan.days[plan.open] ? plan.open : current(plan); }
  /* the day whose grammar lesson the lesson screens show for day i: i itself, or the nearest earlier day with one; -1 if none */
  function lessonDay(plan, i) { for (var j = i; j >= 0; j--) if (plan.days[j] && plan.days[j].t === 0 && plan.days[j].g >= 0) return j; return -1; }
  /* where today's date falls in the plan: -1 before its first day, the last day once the exam is near */
  function todayIndex(plan, t) { var n = diff(plan.days[0].d, t || today()); return n < 0 ? -1 : Math.min(n, plan.days.length - 1); }
  /* the days stamped done */
  function stamps(plan) { return plan.days.filter(done).length; }
  /* what has been learnt so far, stream by stream, the credit of an earlier calendar included:
     { g, k, w, r, l } counts (grammar lessons with all three steps, kanji and words with their quiz, reading, listening) */
  function progress(plan) {
    var out = {};
    ['g', 'k', 'w', 'r', 'l'].forEach(function (key) {
      var s = {};
      ((plan.past || {})[key] || []).forEach(function (i) { s[i] = 1; });
      plan.days.forEach(function (x) {
        if (x.t !== 0) return;
        var p = x.p || {};
        var did = key === 'g' ? p.g >= 3 : key === 'r' ? p.r : key === 'l' ? p.l : p.k;
        if (!did) return;
        if (key === 'k' || key === 'w') (x[key] || []).forEach(function (i) { s[i] = 1; });
        else if (x[key] >= 0) s[x[key]] = 1;
      });
      out[key] = Object.keys(s).length;
    });
    return out;
  }
  /* a copy of the plan with a result kept: kind "tests" (by week) or "mocks" (by mock id) */
  function result(plan, kind, id, r) { var out = JSON.parse(JSON.stringify(plan)); (out[kind] || (out[kind] = {}))[id] = r; return out; }

  /* ---------- a day, as the screens show it ---------- */
  function titleOf(li) { var l = LESSONS[li]; return l ? l.grammar.patterns.map(function (p) { return p.p; }).join('・') : ''; }
  function view(plan, i) {
    var x = plan.days[i];
    if (!x) return null;
    var wk = Math.floor(i / 7) + 1;
    var dow = (i % 7) + 1;
    var p = x.p || {};
    /* a lesson, kanji or word this bank does not have (a plan saved against another bank; yk-app.js drops them when it
       reads a plan) is left out here too, so no screen looks up one that is not there (p-day-1) */
    var lesson = x.g >= 0 && LESSONS[x.g] ? LESSONS[x.g] : null;
    var ki = (x.k || []).filter(function (k) { return !!B.kanji[k]; });
    var wi = (x.w || []).filter(function (w) { return !!word(w); });
    var v = {
      i: i, d: x.d, wk: wk, dow: dow, kind: ['study', 'test', 'review'][x.t], p: p, empty: empty(x),
      date: fmt.md(x.d), done: done(x), started: started(x),
      grammar: lesson, gi: lesson ? x.g : -1,
      kanji: ki.map(function (k) { return B.kanji[k]; }), ki: ki,
      words: wi.map(word), wi: wi,
      reading: x.r >= 0 ? reading(x.r) : null, ri: x.r,
      listening: x.l >= 0 ? listening(x.l) : null, li: x.l,
    };
    v.title = x.t === 1 ? '週テスト' : x.t === 2 ? '復習' : v.grammar ? titleOf(x.g) : v.kanji.length ? '漢字 ' + v.kanji.length + (v.words.length ? '・語彙 ' + v.words.length : '') : v.words.length ? '語彙 ' + v.words.length : v.reading ? '読解' : v.listening ? '聴解' : '予定なし';
    v.unit = v.grammar ? B.units[v.grammar.unit - 1] : null;
    /* a review day's reading and listening come back from earlier (journey-1): again: true */
    if (x.t === 2) { if (v.reading) v.reading.again = true; if (v.listening) v.listening.again = true; }
    return v;
  }
  /* the theme of a week: the grammar unit most of its lessons come from (a lesson the bank does not have counts for
     none, p-day-1) */
  function weekTheme(plan, wk) {
    var count = {};
    var best = null;
    for (var i = (wk - 1) * 7; i < Math.min(plan.days.length, wk * 7); i++) {
      var x = plan.days[i];
      if (x && x.t === 0 && x.g >= 0 && LESSONS[x.g] && B.units[LESSONS[x.g].unit - 1]) { var u = LESSONS[x.g].unit; count[u] = (count[u] || 0) + 1; if (!best || count[u] > count[best]) best = u; }
    }
    if (best) return B.units[best - 1];
    var anyReview = false;
    for (var j = (wk - 1) * 7; j < Math.min(plan.days.length, wk * 7); j++) if (plan.days[j] && plan.days[j].t === 2) anyReview = true;
    return anyReview ? { ja: '総復習', en: 'Review before the exam' } : { ja: '漢字・語彙', en: 'Kanji and words' };
  }

  /* ---------- Japanese text with markup: 【mark】 and 漢字《よみ》 ---------- */
  function segs(text) {
    var out = [];
    var on = false;
    String(text || '').split(/(【|】)/).forEach(function (chunk) {
      if (chunk === '【') { on = true; return; }
      if (chunk === '】') { on = false; return; }
      var re = /([一-鿿々〆ヶ]+)《([^》]+)》/g;
      var at = 0, m;
      while ((m = re.exec(chunk))) {
        if (m.index > at) out.push({ t: chunk.slice(at, m.index), r: '', mark: on });
        out.push({ t: m[1], r: m[2], mark: on });
        at = m.index + m[0].length;
      }
      if (at < chunk.length) out.push({ t: chunk.slice(at), r: '', mark: on });
    });
    return out.map(function (s) { return { t: s.t, r: s.r, mark: s.mark, plain: !s.r, ruby: !!s.r, hl: s.mark ? '#FFE9B0' : 'transparent', pad: s.mark ? '0 3px' : '0' }; });
  }
  function plain(text) { return String(text || '').replace(/《[^》]*》/g, '').replace(/[【】]/g, ''); }
  /* a sentence with its blank as a gap the screens draw: [{t}, {blank: true}, {t}] */
  function blanks(text) {
    return plain(text).split('（　　）').reduce(function (acc, t, i) { if (i) acc.push({ blank: true, text: false, t: '' }); if (t) acc.push({ text: true, blank: false, t: t }); return acc; }, []);
  }

  /* a fixed shuffle: the same order every time for the same key, so options and tiles never jump about.
     tiles: never the answer order itself, which would give a sentence-order question away */
  function order(n, key, tiles) {
    /* FNV-1a over the key, then a xorshift: the high bits are well mixed */
    var h = 2166136261;
    for (var c = 0; c < key.length; c++) { h ^= key.charCodeAt(c); h = Math.imul(h, 16777619) >>> 0; }
    var a = range(n);
    for (var i = n - 1; i > 0; i--) {
      h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0;
      var j = h % (i + 1);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    /* never the answer order itself */
    if (tiles && a.every(function (v, k) { return v === k; })) a.push(a.shift());
    return a;
  }

  /* ---------- questions ---------- */
  /* a word's own wrong readings: its x (made by tools/make-kanji.py), without its reading and repeats */
  function own(w) { var out = []; ((w && w.x) || []).forEach(function (r) { if (r && r !== w.r && out.indexOf(r) < 0) out.push(r); }); return out; }
  /* the word of a kanji that its reading question asks: the one with the most wrong readings of its own (three at most
     count), so its options are its own near misses (journey-5, content-5). n picks among the words that have as many:
     0 the first (the day quiz), 1 the next if there is one (the week test, so it asks another word than the day quiz
     when it can), any other number in turn (the mixed reviews) */
  function bestWord(k, n) {
    var most = -1, tied = [];
    ((k && k.w) || []).forEach(function (w, j) { var c = Math.min(3, own(w).length); if (c > most) { most = c; tied = [j]; } else if (c === most) tied.push(j); });
    return tied.length ? tied[(n || 0) % tied.length] : 0;
  }
  /* a word's shape: each kanji as K, its kana as they are (隊員 KK, 呼ぶ Kぶ, 犬猿の仲 KKのK); its tail: the kana after
     its last kanji, its okurigana (ぶ; none for 隊員) */
  var KANJI_RE = /[㐀-䶿一-鿿豈-﫿々〆ヶ]/g;
  function shapeOf(s) { return String(s || '').replace(KANJI_RE, 'K'); }
  function tailOf(s) { var sh = shapeOf(s); return sh.slice(sh.lastIndexOf('K') + 1); }
  /* a verb or adjective of one kanji read with another kun reading of its kanji whose okurigana is longer and ends as
     the word's does (煮る: に.える gives にえる, which would be written 煮える): a near miss of its own that the
     okurigana proves wrong. Nothing for a noun, where the kanji's other readings are often right too (数 すう, 面 めん,
     which only the dictionary can tell), nor for a word of two kanji or more */
  function kanjiReadings(k, word) {
    var sh = shapeOf(word);
    var at = sh.indexOf('K');
    if (!k || at < 0 || sh.indexOf('K', at + 1) >= 0) return [];
    var pre = word.slice(0, at), post = word.slice(at + 1);
    if (!/^[ぁ-ゟ]+$/.test(post) || post === 'する') return [];
    var out = [];
    (k.kun || []).forEach(function (r) {
      var dot = r.indexOf('.');
      if (r.indexOf('-') >= 0 || dot <= 0) return;
      var oku = r.slice(dot + 1);
      if (oku.length > post.length && oku.slice(-post.length) === post) out.push(pre + r.replace('.', ''));
    });
    return out;
  }
  /* the words of both kanji banks (the N1 kanji and the N2 review kanji) by shape and by tail, made once: what
     readingQ may borrow from. Only readings written in hiragana */
  var SHAPES = null;
  function shapeIndex() {
    if (SHAPES) return SHAPES;
    var by = Object.create(null), tail = Object.create(null), all = [];
    [B.kanji, RV.kanji || []].forEach(function (KB) {
      KB.forEach(function (k, ki) {
        ((k && k.w) || []).forEach(function (w) {
          if (!w || !/^[ぁ-ゟー]+$/.test(w.r || '')) return;
          var e = { r: w.r, w: w.w, bank: KB, ki: ki };
          (by[shapeOf(w.w)] || (by[shapeOf(w.w)] = [])).push(e);
          (tail[tailOf(w.w)] || (tail[tailOf(w.w)] = [])).push(e);
          all.push(e);
        });
      });
    });
    SHAPES = { by: by, tail: tail, all: all };
    return SHAPES;
  }
  /* FNV-1a over a key: where a word starts looking in a list, the same every time */
  function hash(key) { var h = 2166136261; for (var c = 0; c < key.length; c++) { h ^= key.charCodeAt(c); h = Math.imul(h, 16777619) >>> 0; } return h; }
  /* a reading question for a kanji word: its reading and three wrong ones (journey-5, content-5; CONTENT 5.1).
     - Its own wrong readings first (x).
     - When the dictionary data gives fewer than three: for a verb or adjective of one kanji, its kanji's other kun
       readings that its okurigana proves wrong (kanjiReadings).
     - Then, as a last resort, readings of other words (of either bank) of the same shape (the same kana in the same
       places: never a verb's or an adjective's reading for a noun), else of the same okurigana, of about the same
       length (a kana more or fewer), then of any length.
     - Only when that leaves fewer than two: a second one from words that end in the same kana (or, for want of any,
       of about its length), so a question has three options at least. Rather than borrow another shape for a third,
       it has three.
     A word of the kanji itself, or one spelt the same, is never borrowed from. What it borrows does not depend on salt,
     which only orders the options, so the notebook asks the same question */
  function readingQ(ki, wj, salt, bank) {
    var KB = bank || B.kanji;
    var k = KB[ki];
    var w = k && k.w && k.w[wj];
    if (!w) return null;
    var wrong = own(w).slice(0, 3);
    var put = function (r, upto) { if (wrong.length < (upto || 3) && r && r !== w.r && wrong.indexOf(r) < 0) wrong.push(r); };
    if (wrong.length < 3) kanjiReadings(k, w.w).forEach(function (r) { put(r); });
    if (wrong.length < 3) {
      var S = shapeIndex();
      var len = String(w.r).length;
      var t = tailOf(w.w);
      var last = String(w.r).slice(-1);
      var from = function (list, near, upto, ok) {
        if (!list || !list.length || wrong.length >= upto) return;
        var start = hash(w.w) % list.length;
        for (var s = 0; s < list.length && wrong.length < upto; s++) {
          var e = list[(start + s) % list.length];
          if ((e.bank === KB && e.ki === ki) || e.w === w.w || e.w.indexOf(k.c) >= 0) continue;
          if (near && Math.abs(e.r.length - len) > 1) continue;
          if (!ok || ok(e)) put(e.r, upto);
        }
      };
      from(S.by[shapeOf(w.w)], true, 3);
      from(S.tail[t], true, 3);
      from(S.tail[t], false, 3);
      /* the last resort, for a second wrong reading only */
      from(S.all, true, 2, function (e) { return !!tailOf(e.w) === !!t && e.r.slice(-1) === last; });
      from(S.all, true, 2);
    }
    var opts = [w.r].concat(wrong);
    var ord = order(opts.length, w.w + (salt || ''));
    return { src: (bank ? 'x.k.' : 'k.') + ki + '.' + wj, type: '漢字読み', word: w.w, options: ord.map(function (n) { return opts[n]; }), answer: ord.indexOf(0) + 1, en: w.en, kanji: k.c, why: w.w + ' is read ' + w.r + ': ' + w.en + '.' };
  }
  /* the kanji quiz of a day: a reading question for every kanji of the day (engine-7), each with its word with the most
     wrong readings of its own. max, from when the quiz asked eight at most, is kept for older callers but no longer cuts
     the quiz short: a kanji the quiz skipped would count as learnt without ever being asked */
  function kanjiQuiz(plan, i, max) {
    var x = plan && plan.days && plan.days[i];
    var qs = [];
    ((x && x.k) || []).forEach(function (k) {
      if (!B.kanji[k]) return;
      var q = readingQ(k, bestWord(B.kanji[k], 0), 'd' + i);
      if (q) qs.push(q);
    });
    return qs;
  }
  /* a word's own question, in the shape the quiz and the notebook use */
  function wordQ(wi) {
    var x = WORDS[wi];
    if (!x) return null;
    var v = wordAt(LESSONS[x.li], x.i);
    if (!v) return null;
    var q = v.q;
    return { src: 'w.' + LESSONS[x.li].id + '.' + x.i, type: q.type, ja: q.ja || '', word: v.w, options: q.options, answer: q.answer, why: q.why, usage: q.type === '用法' };
  }
  /* a grammar question of a lesson: drill n (d0 to d2) or exam-style n (x0 to x2). Anything else (a notebook entry
     g.<lesson> with no question part, from a damaged or foreign save) is no question: null (engine-11) */
  function grammarQ(li, which) {
    var l = LESSONS[li];
    if (!l || typeof which !== 'string' || !/^(d[0-2]|x[0-2]|s)$/.test(which)) return null;
    var kind = which[0];
    var n = +which.slice(1);
    /* d0 to d2: the drills; x0 to x2: the exam-style questions; s: the ★ question */
    var q = kind === 'd' ? l.grammar.drills[n] : kind === 's' ? Object.assign({ kind: 'order' }, l.grammar.star) : l.grammar.exam[n];
    if (!q) return null;
    var src = 'g.' + l.id + '.' + which;
    if (q.kind === 'order') {
      var ord = order(4, src, true);
      return { src: src, type: '文の文法2', order: true, pre: q.pre, post: q.post, star: q.star, options: ord.map(function (t) { return q.tiles[t]; }), answer: ord.indexOf(q.star) + 1, tiles: q.tiles, why: q.why };
    }
    return { src: src, type: '文の文法1', ja: plain(q.ja), options: q.options, answer: q.answer, why: Array.isArray(q.why) ? q.why[q.answer - 1] : q.why };
  }

  /* a review question of the earlier levels by its name: x.n2.<i> (an N2 pattern's question), x.<course item id>
     (a converted N2 to N4 course question) or x.k.<kanji>.<word> (an N2 kanji reading). Marked review: true, with
     its level, so a quiz can show where it comes from */
  function reviewQ(src) {
    var s = String(src || '').split('.');
    if (s[0] !== 'x') return null;
    var q = null;
    if (s[1] === 'n2') {
      var p = (RV.n2 || [])[+s[2]];
      if (p) q = { src: src, type: '文の文法1', level: 'N2', ja: plain(p.q.ja), options: p.q.options, answer: p.q.answer, why: p.q.why, p: p.p, en: p.en };
    } else if (s[1] === 'k') {
      q = readingQ(+s[2], +s[3], '', RV.kanji);
      if (q) q.level = 'N2';
    } else {
      var it = null;
      (RV.items || []).forEach(function (x) { if (x.id === src) it = x; });
      if (it) {
        if (it.kind === 'order') {
          var ord = order(4, src, true);
          q = { src: src, type: it.type, level: it.level, order: true, pre: it.pre, post: it.post, star: it.star, options: ord.map(function (t) { return it.tiles[t]; }), answer: ord.indexOf(it.star) + 1, tiles: it.tiles, why: it.why };
        } else if (it.kind === 'usage') q = { src: src, type: it.type, level: it.level, word: it.word, usage: true, options: it.options, short: it.short, answer: it.answer, why: it.why };
        else q = { src: src, type: it.type, level: it.level, ja: it.ja, options: it.options, short: it.short, answer: it.answer, why: it.why };
      }
    }
    if (q) q.review = true;
    return q;
  }
  /* the pool's shuffled order for a plan (by its start), worked out once and kept for the next call */
  var POOL_ORDER = { key: null, o: null };
  function poolOrder(plan) {
    var key = 'x' + (plan && plan.start || '');
    if (POOL_ORDER.key !== key) POOL_ORDER = { key: key, o: order(POOL.length, key) };
    return POOL_ORDER.o;
  }
  /* how many questions of the earlier levels day i asks (RVN): two in a study day's quiz, when it has kanji or words
     (Scene adds them only then); four in a week test; six in a mixed review (a review day, or the test of a week with
     nothing new, weekMixed) */
  function reviewCount(plan, i) {
    var x = plan && plan.days && plan.days[i];
    if (!x) return 0;
    if (x.t === 0) return (x.w || []).length || (x.k || []).some(function (k) { return B.kanji[k] && (B.kanji[k].w || []).length; }) ? RVN.day : 0;
    if (x.t === 1) return weekMixed(plan, Math.floor(i / 7) + 1) ? RVN.mix : RVN.week;
    return RVN.mix;
  }
  /* where day i's questions of the earlier levels start in the plan's shuffled pool: after all those the days before it
     ask (engine-8). The places of different days never overlap, so every question comes once before any comes back */
  function reviewAt(plan, i) {
    var at = 0;
    var n = Math.min(i, ((plan && plan.days) || []).length);
    for (var j = 0; j < n; j++) at += reviewCount(plan, j);
    return at;
  }
  /* n review questions for day i: the pool in a fixed shuffled order for the plan, taken in turn from reviewAt(plan, i),
     so a learner meets every earlier-level question once before any comes back. n is the day's reviewCount for the
     screens' own calls (Scene 2, the week test 4, a mixed review 6) */
  function dayReview(plan, i, n) {
    if (!POOL.length || !n) return [];
    var o = poolOrder(plan);
    var at = reviewAt(plan, i);
    var out = [];
    for (var k = 0; k < n && k < POOL.length; k++) { var q = reviewQ(POOL[o[(at + k) % POOL.length]]); if (q) out.push(q); }
    return out;
  }

  /* a question with its options in another fixed order, for one test (journey-6): key names the test, so the same
     question in another test, in the day quiz or in the notebook (N.item) has its answer elsewhere. The answer and
     short follow the options; a sentence-order question shows its tiles again in an order that is never the
     sentence's own */
  function reorder(q, key) {
    if (!q || !Array.isArray(q.options) || q.options.length < 2) return q;
    var n = q.options.length;
    var out = Object.assign({}, q);
    if (q.order && Array.isArray(q.tiles) && q.tiles.length === n && q.star >= 0) {
      var ot = order(n, key + ':' + q.src, true);
      out.options = ot.map(function (t) { return q.tiles[t]; });
      out.answer = ot.indexOf(q.star) + 1;
      return out;
    }
    var o = order(n, key + ':' + q.src);
    out.options = o.map(function (k) { return q.options[k]; });
    out.answer = o.indexOf(q.answer - 1) + 1;
    if (Array.isArray(q.short) && q.short.length === n) out.short = o.map(function (k) { return q.short[k]; });
    return out;
  }
  /* what a list of mistakes (app.mistakes: { src, cleared? }) names and has not cleared: kanji (with the word asked),
     words and grammar questions, by their places in the bank */
  function missedOf(mistakes) {
    var m = { k: {}, w: {}, g: {} };
    (Array.isArray(mistakes) ? mistakes : []).forEach(function (x) {
      if (!x || typeof x.src !== 'string' || x.cleared) return;
      var s = x.src.split('.');
      if (s[0] === 'k' && s.length === 3) { if (m.k[+s[1]] == null) m.k[+s[1]] = +s[2]; }
      else if (s[0] === 'w') { var wi = s.length > 2 ? wordIndex(s[1], +s[2]) : +s[1]; if (wi >= 0) m.w[wi] = 1; }
      else if (s[0] === 'g' && s.length === 3) { var li = lessonIndex(s[1]); if (li >= 0) m.g[li + '.' + s[2]] = 1; }
    });
    return m;
  }
  /* n items of a list: those missed first, in order, then the rest spread evenly over the list, as the week test has
     always taken them (with nothing missed, the same items as before) */
  function pickSpread(arr, n, missed) {
    var out = arr.filter(missed).slice(0, n);
    var rest = arr.filter(function (x) { return !missed(x); });
    var want = Math.min(n, arr.length);
    var step = Math.max(1, Math.floor(rest.length / Math.max(1, want - out.length)));
    for (var a = 0; a < rest.length && out.length < want; a += step) out.push(rest[a]);
    return out;
  }
  /* what a week's study days teach that its test can ask: kanji with words, words with a question, lessons */
  function weekItems(plan, wk) {
    var from = (wk - 1) * 7;
    var ks = [], ws = [], gs = [];
    for (var i = from; i < Math.min(plan.days.length, from + 7); i++) {
      var x = plan.days[i];
      if (!x || x.t !== 0) continue;
      (x.k || []).forEach(function (k) { if (B.kanji[k] && (B.kanji[k].w || []).length) ks.push(k); });
      (x.w || []).forEach(function (w) { var v = word(w); if (v && v.q) ws.push(w); });
      if (x.g >= 0 && LESSONS[x.g]) gs.push(x.g);
    }
    return { ks: ks, ws: ws, gs: gs };
  }
  function hasQ(li, which) { var l = LESSONS[li]; var g = l && l.grammar; return !!g && (which === 's' ? !!g.star : !!(which[0] === 'd' ? g.drills || [] : g.exam || [])[+which.slice(1)]); }
  /* the number of a week test's own questions (its review of the earlier levels left out): eight kanji, six words and
     eight grammar questions at most */
  function weekOwn(plan, wk) {
    var w = weekItems(plan, wk);
    var nx = 0;
    w.gs.forEach(function (li) { ['x0', 'x1', 'x2'].forEach(function (wh) { if (hasQ(li, wh)) nx++; }); });
    return Math.min(8, w.ks.length) + Math.min(6, w.ws.length) + Math.min(8, nx);
  }
  /* a week with (almost) nothing new: its test is a mixed review. The same as weekTest(plan, wk).length < 6 */
  function weekMixed(plan, wk) { return weekOwn(plan, wk) + Math.min(RVN.week, POOL.length) < 6; }

  /* not taught yet (p-day-3): a study day's kanji and words until its kanji and words lesson is done or has reached its
     quiz (every kanji and word shown: Scene's furthest step, ks 4), its lesson until the teaching pages are read (g 1).
     The week test asks the week's kanji, words and lessons whether or not their days are done */
  function unmetK(p) { return !(p.k >= 1 || p.ks >= 4); }
  function unmetG(p) { return !(p.g >= 1); }
  /* the study days of week wk whose kanji, words or lesson are not taught yet (empty days left out): a week test taken
     before them asks about what they have not taught. Their places in the plan, in order */
  function weekLeft(plan, wk) {
    var out = [];
    var days = (plan && plan.days) || [];
    for (var i = (wk - 1) * 7; i < Math.min(days.length, wk * 7); i++) {
      var x = days[i];
      if (!x || x.t !== 0 || empty(x)) continue;
      var p = x.p || {};
      var kw = ((x.k || []).length || (x.w || []).length) && unmetK(p);
      if (kw || (x.g >= 0 && LESSONS[x.g] && unmetG(p))) out.push(i);
    }
    return out;
  }
  /* a test of a question's name (src): true when it asks about a kanji, a word or a lesson the plan lays out on a study
     day where it is not taught yet. A test's miss on one is not a mistake to keep in the notebook (p-day-3) */
  function unmet(plan) {
    var k = {}, w = {}, g = {};
    ((plan && plan.days) || []).forEach(function (x) {
      if (!x || x.t !== 0) return;
      var p = x.p || {};
      if (unmetK(p)) { (x.k || []).forEach(function (i) { k[i] = 1; }); (x.w || []).forEach(function (i) { w[i] = 1; }); }
      if (x.g >= 0 && unmetG(p)) g[x.g] = 1;
    });
    return function (src) {
      var s = String(src || '').split('.');
      if (s[0] === 'k' && s.length === 3) return !!k[+s[1]];
      if (s[0] === 'w' && s.length >= 2) { var wi = s.length > 2 ? wordIndex(s[1], +s[2]) : +s[1]; return wi >= 0 && !!w[wi]; }
      if (s[0] === 'g' && s.length === 3) { var li = lessonIndex(s[1]); return li >= 0 && !!g[li]; }
      return false;
    };
  }

  /* the week test: the week's kanji words, its words' questions, its grammar exam-style questions and four review
     questions of the earlier levels, in that order (文字・語彙, 文法, 復習), about twenty-six in all.
     mistakes (optional, app.mistakes; journey-6): what the learner missed of the week comes first in its part: a missed
     kanji with the word missed, a missed word, a missed drill, ★ or exam-style question of the week's lessons (in the
     place of an exam-style one, so the test is as long either way). A kanji asks the word with the most wrong readings
     of its own, another than the day quiz's when two have as many. Every question's options are in an order of this
     test's own (reorder, 'w' + the week), so a question met in the week does not keep its answer in the same place */
  function weekTest(plan, wk, mistakes) {
    var from = (wk - 1) * 7;
    var w = weekItems(plan, wk);
    var miss = missedOf(mistakes);
    var qs = [];
    pickSpread(w.ks, 8, function (k) { return miss.k[k] != null; }).forEach(function (k) {
      var kk = B.kanji[k];
      qs.push(readingQ(k, miss.k[k] != null && kk.w[miss.k[k]] ? miss.k[k] : bestWord(kk, 1), ''));
    });
    pickSpread(w.ws, 6, function (wi) { return !!miss.w[wi]; }).forEach(function (wi) { qs.push(wordQ(wi)); });
    var gm = [], gx = [];
    w.gs.forEach(function (li) {
      ['d0', 'd1', 'd2', 's', 'x0', 'x1', 'x2'].forEach(function (wh) { if (miss.g[li + '.' + wh] && hasQ(li, wh)) gm.push([li, wh]); });
      ['x0', 'x1', 'x2'].forEach(function (wh) { if (!miss.g[li + '.' + wh] && hasQ(li, wh)) gx.push([li, wh]); });
    });
    var nx = 0;
    w.gs.forEach(function (li) { ['x0', 'x1', 'x2'].forEach(function (wh) { if (hasQ(li, wh)) nx++; }); });
    gm.concat(gx).slice(0, Math.min(8, nx)).forEach(function (g) { qs.push(grammarQ(g[0], g[1])); });
    return qs.filter(Boolean).concat(dayReview(plan, from + 6, RVN.week)).map(function (q) { return reorder(q, 'w' + wk); });
  }

  /* how many questions a mixed review asks (journey-1): a question a minute (Q_MIN, WeekTest's clock) of the day's time,
     plan.pace × USE, less the day's reading and listening (COST), so the day keeps to the minutes chosen; MIX_MIN at
     least. Six are of the earlier levels (RVN.mix); the rest kanji, words and grammar as 6 : 4 : 6, a short pool's
     share going to the others. nk, nw, ng: what each pool holds. { k, w, g, rv, all } */
  function mixSize(plan, i, nk, nw, ng) {
    var x = (plan && plan.days && plan.days[i]) || {};
    var pace = +plan.pace > 0 ? +plan.pace : 45;
    var mins = pace * USE - (x.r >= 0 && READINGS[x.r] ? COST.r : 0) - (x.l >= 0 && LISTENINGS[x.l] ? COST.l : 0);
    var n = Math.max(MIX_MIN, Math.floor(mins / Q_MIN + 1e-9)) - RVN.mix;
    var k = Math.round((n * 6) / 16), g = Math.round((n * 6) / 16);
    var cap = [nk == null ? 1e9 : nk, nw == null ? 1e9 : nw, ng == null ? 1e9 : ng];
    var got = [k, n - k - g, g].map(function (v, j) { return Math.min(v, cap[j]); });
    for (var spare = n - got[0] - got[1] - got[2], moved = true; spare > 0 && moved;) {
      moved = false;
      for (var j = 0; j < 3 && spare > 0; j++) if (got[j] < cap[j]) { got[j]++; spare--; moved = true; }
    }
    return { k: got[0], w: got[1], g: got[2], rv: RVN.mix, all: got[0] + got[1] + got[2] + RVN.mix };
  }
  /* a mixed review before the exam (a review day, or a week test of a week with nothing new): kanji, words and
     grammar from everything learned before day i, the earlier calendar's credit (plan.past) included (engine-3), a
     different pick for each day; then six questions of the earlier levels. As many as mixSize gives (journey-1). A
     kanji asks its word with the most wrong readings of its own; every question's options are in an order of this
     review's own ('v' + the day) */
  function reviewQuiz(plan, i) {
    var ks = [], ws = [], gs = [], seen = {};
    var addK = function (k) { if (B.kanji[k] && (B.kanji[k].w || []).length && !seen['k' + k]) { seen['k' + k] = 1; ks.push(k); } };
    var addW = function (w) { var v = word(w); if (v && v.q && !seen['w' + w]) { seen['w' + w] = 1; ws.push(w); } };
    var addG = function (g) { if (g >= 0 && LESSONS[g] && !seen['g' + g]) { seen['g' + g] = 1; gs.push(g); } };
    var past = plan.past || {};
    (past.k || []).forEach(addK);
    (past.w || []).forEach(addW);
    (past.g || []).forEach(addG);
    var learnt = function (upto) {
      for (var j = 0; j < upto; j++) {
        var x = plan.days[j];
        if (!x || x.t !== 0) continue;
        (x.k || []).forEach(addK);
        (x.w || []).forEach(addW);
        addG(x.g);
      }
    };
    learnt(i);
    /* nothing learnt yet: what the whole plan teaches */
    if (!(ks.length || ws.length || gs.length)) learnt(plan.days.length);
    var size = mixSize(plan, i, ks.length, ws.length, gs.length);
    var pick = function (arr, n, salt) { var o = order(arr.length, 'v' + i + salt); return o.slice(0, n).map(function (k) { return arr[k]; }); };
    var qs = [];
    pick(ks, size.k, 'k').forEach(function (k, n) { qs.push(readingQ(k, bestWord(B.kanji[k], i + n), '')); });
    pick(ws, size.w, 'w').forEach(function (w) { qs.push(wordQ(w)); });
    pick(gs, size.g, 'g').forEach(function (li, n) { qs.push(grammarQ(li, ['x0', 'x1', 'x2', 'd0', 'd1', 'd2'][(n + i) % 6])); });
    /* and the earlier levels: six questions */
    return qs.filter(Boolean).concat(dayReview(plan, i, RVN.mix)).map(function (q) { return reorder(q, 'v' + i); });
  }
  /* the questions of a test day (its week's test) or a review day (a mixed review). mistakes (optional, app.mistakes):
     the week test puts the week's missed items first (journey-6) */
  function testFor(plan, i, mistakes) {
    var x = plan.days[i];
    if (!x) return [];
    if (x.t === 1) { var wk = Math.floor(i / 7) + 1; if (!weekMixed(plan, wk)) return weekTest(plan, wk, mistakes); }
    return reviewQuiz(plan, i);
  }
  /* about how long a day takes, by the plan's estimates (COST, and a question a minute for a test or a mixed review):
     { g, k, r, l, v, all } in whole minutes, k with the day's words. For "about N min" on Today (journey-15) */
  function minutes(plan, i) {
    var x = plan && plan.days && plan.days[i];
    if (!x) return null;
    var m = { g: 0, k: 0, r: 0, l: 0, v: 0 };
    if (x.t === 0) { m.g = x.g >= 0 && LESSONS[x.g] ? COST.g : 0; m.k = (x.k || []).length * COST.k + (x.w || []).length * COST.w; }
    if (x.r >= 0 && READINGS[x.r]) m.r = COST.r;
    if (x.l >= 0 && LISTENINGS[x.l]) m.l = COST.l;
    if (x.t !== 0) m.v = testFor(plan, i).length * Q_MIN;
    Object.keys(m).forEach(function (key) { m[key] = Math.round(m[key]); });
    m.all = m.g + m.k + m.r + m.l + m.v;
    return m;
  }

  /* a mock's question n (its place in the whole paper, from 1), in the shape the notebook uses. Kinds (MOCKS.md):
     sentence (a sentence with its blank or underline), usage (a word and four sentences), passage and pair (texts
     and a question), task, gist and quick (listening, with the mock's clips) */
  function mockQ(id, n) {
    var m = null;
    (B.mocks || []).forEach(function (x) { if (x.id === id) m = x; });
    if (!m) return null;
    var all = [];
    m.sections.forEach(function (sec) { all = all.concat(sec.items); });
    var it = all[n - 1];
    if (!it) return null;
    var q = { type: it.type, area: it.area, kind: it.kind, options: it.options.map(plain), short: it.short, answer: it.answer, why: it.why, mock: id, n: n };
    if (it.kind === 'sentence') q.ja = plain(it.ja);
    else if (it.kind === 'usage') { q.word = it.word; q.usage = true; }
    else if (it.kind === 'passage' || it.kind === 'pair') { q.ja = it.ask; q.texts = it.passage || it.texts; }
    else {
      q.ja = it.ask;
      q.listen = true;
      q.clips = (it.audio || []).map(function (a) { return a.clip || 'm' + id + '.' + n + '.' + a.part; });
      q.clip = q.clips[0];
    }
    return q;
  }

  /* ---------- notebook entries ----------
     src names what was missed: k.<kanji>.<word>, w.<word>, g.<lesson>.<d0|x0…>, r.<lesson>, l.<lesson>, m<mock>.<item> */
  var TAG = { '漢字読み': 'v', '表記': 'v', '語形成': 'v', '文脈規定': 'v', '言い換え類義': 'v', '用法': 'v', '文の文法1': 'g', '文の文法2': 'g', '読解': 'r', '即時応答': 'l', '課題理解': 'l', 'ポイント理解': 'l', '概要理解': 'l' };
  function item(src) {
    var s = String(src || '').split('.');
    var q = null;
    if (s[0] === 'k') q = readingQ(+s[1], +s[2], '');
    else if (s[0] === 'x') q = reviewQ(src);
    else if (s[0] === 'w') q = wordQ(s.length > 2 ? wordIndex(s[1], +s[2]) : +s[1]);
    else if (s[0] === 'g') q = grammarQ(lessonIndex(s[1]), s[2]);
    else if (s[0] === 'r') {
      var re = READINGS[bankIndex(READINGS, src)];
      if (re) { var r = re.item; q = { src: src, type: re.kind === 'short' ? '読解' : r.type, kind: re.kind, ja: r.ask, options: r.options, short: r.short, answer: r.answer, why: r.why, passage: r.passage, texts: r.texts, lead: r.lead }; }
    } else if (/^m\d+$/.test(s[0])) {
      q = mockQ(+s[0].slice(1), +s[1]);
      if (q) q.src = src;
    } else if (s[0] === 'l') {
      var le = LISTENINGS[bankIndex(LISTENINGS, src)];
      if (le && le.kind === 'quick') { var t = le.item; q = { src: src, type: '即時応答', kind: 'quick', ja: t.who + '：' + t.line, options: ['1', '2', '3'], replies: t.replies, notes: t.notes, short: t.short, answer: t.answer, clip: le.clips[0], clips: le.clips, listen: true }; }
      else if (le) { var t2 = le.item; q = { src: src, type: t2.type, kind: le.kind, ja: t2.ask, options: t2.options, short: t2.short, answer: t2.answer, why: t2.why, clips: le.clips, clip: le.clips[0], listen: true }; }
    }
    if (!q) return null;
    q.area = q.area || TAG[q.type] || (q.kind && /mid|info|pair|short/.test(q.kind) ? 'r' : 'g');
    /* the line the notebook shows */
    q.line = q.word && q.type === '漢字読み' ? q.word : q.order ? q.pre + ' ＿ ＿ ★ ＿ ' + q.post : q.usage ? q.word : q.ja;
    q.right = q.short ? q.short[q.answer - 1] : q.options[q.answer - 1];
    return q;
  }

  /* spaced review: a mistake comes back after 1, 3 and 7 days, and leaves the notebook after three right answers in a row */
  var STEPS = [1, 3, 7];
  function due(m, t) {
    if (!m || m.cleared) return false;
    var at = m.next || (m.at ? add(localDay(m.at), 1) : today());
    return at <= (t || today());
  }
  function reviewed(m, right, t) {
    var step = right ? (m.step || 0) + 1 : 0;
    var out = Object.assign({}, m, { step: step, last: t || today() });
    if (step >= 3) out.cleared = t || today();
    else out.next = add(t || today(), STEPS[step]);
    return out;
  }

  window.ykN1 = {
    bank: B,
    lessons: LESSONS,
    units: B.units,
    kanji: B.kanji,
    mocks: B.mocks || [],
    words: WORDS,
    word: word,
    wordAt: wordAt,
    wordIndex: wordIndex,
    readings: READINGS,
    listenings: LISTENINGS,
    reading: reading,
    listening: listening,
    reviewQ: reviewQ,
    dayReview: dayReview,
    reviewPool: POOL,
    unitOf: unitOf,
    lessonIndex: lessonIndex,
    titleOf: titleOf,
    today: today,
    add: add,
    diff: diff,
    fmt: fmt,
    sessions: sessions,
    COST: COST,
    make: make,
    replan: replan,
    preview: preview,
    current: current,
    passed: passed,
    done: done,
    empty: empty,
    started: started,
    progress: progress,
    mark: mark,
    withOpen: withOpen,
    openDay: openDay,
    lessonDay: lessonDay,
    todayIndex: todayIndex,
    stamps: stamps,
    result: result,
    view: view,
    weekTheme: weekTheme,
    segs: segs,
    plain: plain,
    blanks: blanks,
    order: order,
    readingQ: readingQ,
    kanjiQuiz: kanjiQuiz,
    wordQ: wordQ,
    grammarQ: grammarQ,
    weekTest: weekTest,
    weekMixed: weekMixed,
    weekLeft: weekLeft,
    unmet: unmet,
    reviewQuiz: reviewQuiz,
    testFor: testFor,
    reviewAt: reviewAt,
    reviewCount: reviewCount,
    bestWord: bestWord,
    minutes: minutes,
    item: item,
    mockQ: mockQ,
    localDay: localDay,
    due: due,
    reviewed: reviewed,
    /* the plan a screen shows when it stands alone on the design canvas: week 3, day 4, teaching unit 3 lesson 4.
       Its study days keep the kanji and words they were first drawn with, which the canvas boards and the tests read
       (184 kanji and 158 words met by day 17): the share the time allows, in equal ranges over the learning days (every
       one of its study days holds a lesson, so equal ranges are what the time-balanced layout gives too). Its review
       days hold a reading and a listening item again, as a new plan's do */
    demo: function () {
      var p = make({ start: '2026-09-24', exam: '2026-12-06', pace: 60, set: '2026-09-23' });
      var study = p.days.filter(function (x) { return x.t !== 1; });
      var n = streamSizes();
      var per = p.pace * USE;
      var learn = Math.min(study.length - Math.min(12, Math.round(study.length * 0.1)), Math.ceil(total(n) / per));
      var f = Math.min(1, (learn * per) / total(n));
      var K = range(Math.round(n.k * f)), W = range(Math.round(n.w * f));
      study.forEach(function (x, j) {
        x.k = j < learn ? K.slice(Math.floor((j * K.length) / learn), Math.floor(((j + 1) * K.length) / learn)) : [];
        x.w = j < learn ? W.slice(Math.floor((j * W.length) / learn), Math.floor(((j + 1) * W.length) / learn)) : [];
      });
      var s = 0;
      p.days.forEach(function (x) {
        if (x.t === 1) return;
        if (s < LESSONS.length) { x.t = 0; x.g = s; x.r = bankIndex(READINGS, 'r.' + LESSONS[s].id); x.l = bankIndex(LISTENINGS, 'l.' + LESSONS[s].id); } else { x.t = 2; x.g = -1; x.r = -1; x.l = -1; x.k = []; x.w = []; }
        s++;
      });
      revisit(p.days, null);
      for (var i = 0; i < 17; i++) p.days[i].p = p.days[i].t === 1 ? { t: 1 } : { g: 3, k: 1, r: 1, l: 1 };
      var sum = function (key) { var c = 0; p.days.forEach(function (x) { if (x.t === 0) c += key === 'k' || key === 'w' ? x[key].length : x[key] >= 0 ? 1 : 0; }); return c; };
      p.cov = { learn: p.days.filter(function (x) { return x.t === 0; }).length, f: 1, g: sum('g'), k: sum('k'), w: sum('w'), r: sum('r'), l: sum('l') };
      p.open = 17;
      return p;
    },
  };
})();
