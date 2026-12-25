/* Yaoki course engine.
 * The lessons themselves are data (course-n2.js, generated from content/n2/*.json by tools/build-course.mjs).
 * This file is what every screen uses to read them: the list of study sessions, the plan that lays them out
 * on the calendar up to the exam, the learner's progress, the mistake notebook's review spacing, and the
 * small text markup the content is written in. It works the same on the design canvas and in the app. */
(function () {
  var C = window.ykCourse = window.ykCourse || {};
  var DAY = 86400000;
  var STEPS = [1, 3, 7];            /* a mistake comes back after 1 day, then 3, then 7; the next right answer clears it */
  var DAYS_PER_UNIT = 7;            /* 5 study days, まとめ, week test */

  /* ---------- levels ----------
     Each level's lessons are their own data file (course-kana.js, course-n5.js, course-n2.js …), all loaded side by side.
     One level is current at a time: the learner's (state.level, N2 for saves made before there were several).
     Session ids carry the level, except N2's, which keep the names they had before (u03d4, u03t).
     KANA, shown as かな, is the level before N5: four weeks of hiragana and katakana, read and written. Its days hold
     kana lessons instead of grammar, a scene and a skill (Kana, KanaWrite and KanaWords play them), and it has no exam:
     its plan is one session a day, and it has no mini mock and no readiness check. */
  var ORDER = ['KANA', 'N5', 'N4', 'N3', 'N2'];
  var LEVEL = 'N2';
  function all() {
    var c = window.__ykCourses || {};
    if (!c.N2 && window.__ykCourseData) c = Object.assign({ N2: window.__ykCourseData }, c);
    return c;
  }
  function dataOf(lv) { return all()[lv] || { units: [], items: {} }; }
  function data() { return dataOf(LEVEL); }
  function prefix(lv) { return lv === 'N2' ? '' : lv.toLowerCase(); }
  C.level = function () { return LEVEL; };
  /* the level as the learner sees it: かな for KANA, the others as they are */
  C.levelName = function (lv) { lv = lv || LEVEL; return lv === 'KANA' ? 'かな' : lv; };
  C.isKana = function (lv) { return (lv || LEVEL) === 'KANA'; };
  /* does a study day of any level hold lessons yet (grammar, or a kana day's) */
  function written(day) { return !!(day && (day.grammar || day.kana)); }
  C.written = written;
  C.setLevel = function (lv) { if (lv && all()[lv]) LEVEL = lv; else if (!lv) LEVEL = 'N2'; return LEVEL; };
  /* the kanji of the levels under the current one: a learner on this level is taken to write them already, so the
     writing practice asks only for the level's own (and for none the learner has written in the app before) */
  C.below = function () { return dataOf(LEVEL).below || ''; };
  /* run fn with another level current, for screens that compare levels (the goal screen) */
  C.withLevel = function (lv, fn) { var was = LEVEL; C.setLevel(lv); try { return fn(); } finally { LEVEL = was; } };
  /* the levels of this app, in course order, and whether any of their days are written */
  C.levels = function () {
    return ORDER.map(function (lv) {
      var d = all()[lv];
      var ready = 0;
      if (d) d.units.forEach(function (u) { (u.days || []).forEach(function (x) { if (written(x)) ready++; }); });
      return { level: lv, ready: ready > 0, days: ready, units: d ? d.units.length : 0 };
    });
  };
  /* the level a session or item id belongs to */
  C.levelOf = function (id) { if (/^kana/.test(id || '')) return 'KANA'; var m = /^n(\d)/.exec(id || ''); return m ? 'N' + m[1] : 'N2'; };

  /* ---------- text markup ----------
     {ばかりに}        highlighted (the pattern being taught)
     [油断|ゆだん]      ruby: base text with its reading above
     _補って_          underlined (the word a question asks about)
     ^大事な試験^       a clue: plain until the answer is shown, then marked (clue:'line' underlines it, clue:'mark' highlights it)
     Options: ruby:false drops readings (exam conditions), hl:false shows highlights as plain text. */
  C.rich = function (src, opt) {
    opt = opt || {};
    var out = [];
    var hl = false;
    var line = false;
    var clue = false;
    var buf = '';
    function seg(t, r) {
      if (!t) return;
      var on = (hl && opt.hl !== false) || (clue && opt.clue === 'mark');
      out.push({
        t: t,
        r: r || '',
        ruby: !!r,
        plain: !r,
        bg: on ? '#FFE9B0' : 'transparent',
        pad: on ? '0 3px' : '0',
        ws: on ? 'nowrap' : 'normal',
        line: line ? '2px solid #1B2440' : clue && opt.clue === 'line' ? '3px solid #F2B43A' : 'none'
      });
    }
    function flush() { seg(buf); buf = ''; }
    var s = String(src == null ? '' : src);
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (ch === '{' || ch === '}') { flush(); hl = ch === '{'; continue; }
      if (ch === '_') { flush(); line = !line; continue; }
      if (ch === '^') { flush(); clue = !clue; continue; }
      if (ch === '[') {
        var end = s.indexOf(']', i);
        var bar = s.indexOf('|', i);
        if (end > i && bar > i && bar < end) {
          flush();
          var base = s.slice(i + 1, bar);
          var reading = s.slice(bar + 1, end);
          if (opt.ruby === false) seg(base);
          else seg(base, reading);
          i = end;
          continue;
        }
      }
      buf += ch;
    }
    flush();
    return out;
  };
  /* the same text with all markup removed, for labels, the notebook and screen readers */
  C.plain = function (src) {
    return String(src == null ? '' : src).replace(/\[([^|\]]*)\|[^\]]*\]/g, '$1').replace(/[{}_^]/g, '');
  };
  /* the notes around the Japanese (the reasons for each option, a comparison's intro, tags and labels, a watch-out note)
     are English with readings in them, [泊|と]まる, and no other markup: any other mark in them is text as written (the
     kana course says へ is "a roof, like ^"). Segments as C.rich makes them, readings only; ruby:false drops the readings */
  C.ruby = function (src, opt) {
    var out = [];
    String(src == null ? '' : src).split(/(\[[^|\]]*\|[^\]]*\])/).forEach(function (part) {
      var m = /^\[([^|\]]*)\|([^\]]*)\]$/.exec(part);
      var r = m && (!opt || opt.ruby !== false) ? m[2] : '';
      var t = m ? m[1] : part;
      if (t) out.push({ t: t, r: r, ruby: !!r, plain: !r });
    });
    return out;
  };

  /* ---------- the course ---------- */
  C.units = function () { return data().units || []; };
  C.unit = function (n) {
    var us = C.units();
    for (var i = 0; i < us.length; i++) if (us[i].n === n) return us[i];
    return null;
  };
  /* every study session in order: for each unit, days 1 to 6 and then its week test */
  C.sessions = function () {
    var list = [];
    C.units().forEach(function (u) {
      for (var d = 1; d <= 6; d++) {
        var day = (u.days || [])[d - 1] || null;
        list.push({ id: sid(u.n, d), unit: u.n, day: d, kind: d === 6 ? 'matome' : 'study', ready: written(day), title: day ? day.title : '' });
      }
      list.push({ id: sid(u.n, 't'), unit: u.n, day: 7, kind: 'test', ready: !!(u.test && u.test.length), title: '週テスト' });
    });
    return list;
  };
  function sid(u, d) { return prefix(LEVEL) + 'u' + (u < 10 ? '0' : '') + u + (d === 't' ? 't' : 'd' + d); }
  C.sid = sid;
  C.session = function (id) {
    var all = C.sessions();
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  };
  /* a session id's unit and day (u03d4: unit 3, day 4; n5u01t: unit 1, its week test, day 7) */
  C.parts = function (id) {
    var m = /^(?:n\d|kana)?u(\d+)(?:d(\d)|(t))$/.exec(id || '');
    return m ? { unit: +m[1], day: m[3] ? 7 : +m[2] } : null;
  };
  C.day = function (id) {
    var m = /^(?:n\d|kana)?u(\d+)d(\d)$/.exec(id || '');
    if (!m) return null;
    var us = dataOf(C.levelOf(id)).units || [];
    var u = null;
    for (var i = 0; i < us.length; i++) if (us[i].n === +m[1]) u = us[i];
    return u && u.days ? u.days[+m[2] - 1] || null : null;
  };
  /* any question by its id, at any level: lesson items, week test items, the mini mock's and the full mocks' */
  C.item = function (id) {
    var c = all();
    var own = (dataOf(C.levelOf(id)).items || {})[id];
    if (own) return own;
    for (var k in c) if (c[k].items && c[k].items[id]) return c[k].items[id];
    return null;
  };

  /* ---------- the full mocks ----------
     N2 has two whole papers at real length (content/n2/mock1.json, mock2.json; their questions are f1.1 … f2.101).
     Mock 1 opens halfway through the course (once the week test of the middle unit is done, or on the day the plan puts
     it), mock 2 at its end. One that was open when the plan was changed stays open (plan.opened, the goal screen).
     A result: state.full[n] = { a: answers, used, timeUp, done, at }. */
  C.fulls = function () { return data().fulls || []; };
  C.full = function (n) {
    var f = null;
    C.fulls().forEach(function (x) { if (x.n === n) f = x; });
    return f ? { n: f.n, title: f.title, en: f.en, items: f.items.map(C.item) } : null;
  };
  /* the week test that opens a full mock, and whether it is open: { open, unit, date (the test's day in the plan), days (until it) } */
  C.fullOpen = function (state, n, now) {
    var us = C.units();
    var unit = n === 1 ? Math.ceil(us.length / 2) : us.length;
    var id = sid(unit, 't');
    var plan = C.plan((state && state.plan) || {});
    var date = null;
    plan.forEach(function (p) { if (p.id === id) date = p.date; });
    var today = C.today(now);
    var done = C.complete(state || {}, C.session(id));
    var before = ((state && state.plan) || {}).opened || [];
    return { open: done || before.indexOf(n) >= 0 || (date != null && date <= today), unit: unit, date: date, days: date ? Math.max(0, C.daysBetween(today, date)) : null };
  };
  /* the three scores out of 60 the paper reports, as the share of right answers in each scoring section (vocabulary and
     grammar together), the total out of 180, and whether it passes: 90 in all and at least 19 in every section */
  C.fullScore = function (n, answers) {
    var f = C.full(n);
    if (!f) return null;
    var a = answers || {};
    var sec = { lang: [0, 0], read: [0, 0], listen: [0, 0] };
    f.items.forEach(function (it, k) {
      var key = C.area(it.type).key === 'listening' ? 'listen' : /読解/.test(it.type) ? 'read' : 'lang';
      sec[key][1] += 1;
      if (a[k + 1] === it.answer) sec[key][0] += 1;
    });
    var s = function (x) { return x[1] ? Math.round((x[0] / x[1]) * 60) : 0; };
    var out = { lang: s(sec.lang), read: s(sec.read), listen: s(sec.listen), right: sec.lang[0] + sec.read[0] + sec.listen[0], of: f.items.length };
    out.total = out.lang + out.read + out.listen;
    out.pass = out.total >= 90 && out.lang >= 19 && out.read >= 19 && out.listen >= 19;
    return out;
  };

  /* ---------- readiness (N2) ----------
     An estimate of the three scores out of 60 the paper reports, from what the learner has done: the latest full mock
     when there is one (the whole paper in the real format), else the week tests (each saves its right answers by exam
     area) and the mini mock together. A section with nothing to go on yet is null. Pass: 90 in all and 19 in each. */
  C.readiness = function (v) {
    v = v || {};
    var best = null;
    Object.keys(v.full || {}).forEach(function (n) {
      var r = v.full[n];
      if (r && r.done && r.a && (!best || (r.at || '') >= (best.r.at || ''))) best = { n: +n, r: r };
    });
    if (best && C.fullScore) {
      var f = C.fullScore(best.n, best.r.a);
      if (f) return { lang: f.lang, read: f.read, listen: f.listen, total: f.total, pass: f.pass, whole: true, from: 'full', mock: best.n, tests: 0, mini: false };
    }
    var sec = { lang: [0, 0], read: [0, 0], listen: [0, 0] };
    var key = function (area) { return area === 'listening' ? 'listen' : area === 'reading' ? 'read' : area === 'vocab' || area === 'grammar' ? 'lang' : null; };
    var tests = 0;
    Object.keys(v.tests || {}).forEach(function (id) {
      var t = v.tests[id];
      if (C.levelOf(id) !== 'N2' || !t || !t.areas) return;
      tests += 1;
      Object.keys(t.areas).forEach(function (a) { var k = key(a); if (k && t.areas[a]) { sec[k][0] += +t.areas[a].right || 0; sec[k][1] += +t.areas[a].of || 0; } });
    });
    var mini = v.level === 'N2' && v.mock && v.mock.done && v.mock.a ? v.mock : null;
    if (mini) for (var n = 1; n <= 12; n++) {
      var it = C.item('mock' + n);
      var k = it ? key(C.area(it.type).key) : null;
      if (!k) continue;
      sec[k][1] += 1;
      if (mini.a[n] === it.answer) sec[k][0] += 1;
    }
    var of60 = function (x) { return x[1] ? Math.round((x[0] / x[1]) * 60) : null; };
    var out = { lang: of60(sec.lang), read: of60(sec.read), listen: of60(sec.listen), tests: tests, mini: !!mini, from: tests || mini ? 'work' : 'none', whole: false };
    out.whole = out.lang != null && out.read != null && out.listen != null;
    out.total = out.whole ? out.lang + out.read + out.listen : null;
    out.pass = out.whole && out.total >= 90 && out.lang >= 19 && out.read >= 19 && out.listen >= 19;
    return out;
  };

  /* ---------- progress ----------
     done[sessionId] = { g: grammar step 0-3 (teach read, drill done, exam-style done), k: scene 0/1, r: reading or listening 0/1 }
     a week test is done when tests[unitId] holds its result */
  C.complete = function (state, s) {
    if (!s) return false;
    if (s.kind === 'test') return !!(state.tests && state.tests[s.id]);
    var p = (state.done || {})[s.id] || {};
    return p.g >= 3 && p.k >= 1 && p.r >= 1;
  };

  /* ---------- the plan ----------
     settings: { start: 'YYYY-MM-DD', exam: 'YYYY-MM-DD', pace: 'fit' | 'steady' }
     fit:    every session fits before the exam, with the last week kept for mock exams; days double up when time is short
     steady: one session a day, whatever the date of the exam
     A plan changed part-way, or made for a next exam, lays out only what is left (C.planFrom):
     from:   the session it takes over from on its start date; the ones before it are done and stay done
     ahead:  the later sessions done already (a week test taken early, a week done out of order): they take no day
     opened: the full mocks that were open already (C.fullOpen) */
  function dayNo(iso) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso || '');
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY);
  }
  function iso(n) {
    var d = new Date(n * DAY);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  C.today = function (now) {
    var d = now ? new Date(now) : new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  };
  C.daysBetween = function (a, b) { var x = dayNo(a), y = dayNo(b); return x == null || y == null ? 0 : y - x; };
  C.addDays = function (a, n) { var x = dayNo(a); return x == null ? a : iso(x + n); };
  /* the coming exams a plan can aim at: the JLPT is held on the first Sunday of July and of December. A new goal needs two
     weeks to prepare, so it is not offered an exam less than 14 days away. A plan that is being changed (keep: its own
     exam date) may aim at any exam still to come, so a date changed by mistake can be set again, and its own is always
     among them while it is ahead. Three of them, as [{ date, announced }]; a date the organisers have not announced yet
     is the expected one (add it below once they have). The N1 app works out the same dates (n1.js, N.sessions) */
  var ANNOUNCED = { '2026-12-06': true };
  var WD_JA = '日月火水木金土';
  var WD_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MON_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  C.examDates = function (from, keep) {
    var t = dayNo(from) == null ? C.today(C.now()) : from;
    var changing = dayNo(keep) != null;
    var out = [];
    for (var y = +t.slice(0, 4); out.length < 3; y++) {
      [6, 11].forEach(function (m) {
        var first = Date.UTC(y, m, 1) / DAY;
        var d = iso(first + ((7 - new Date(first * DAY).getUTCDay()) % 7));
        if (C.daysBetween(t, d) >= (changing ? 1 : 14) && out.length < 3) out.push(d);
      });
    }
    if (changing && C.daysBetween(t, keep) > 0 && out.indexOf(keep) < 0) { out[2] = keep; out.sort(); }
    return out.map(function (d) { return { date: d, announced: !!ANNOUNCED[d] }; });
  };
  /* 2027-07-04 as 2027年7月4日（日） and Sunday 4 July 2027 */
  C.dateName = function (d) {
    var k = dayNo(d);
    if (k == null) return { ja: '', en: '' };
    var x = new Date(k * DAY);
    return { ja: x.getUTCFullYear() + '年' + (x.getUTCMonth() + 1) + '月' + x.getUTCDate() + '日（' + WD_JA[x.getUTCDay()] + '）', en: WD_EN[x.getUTCDay()] + ' ' + x.getUTCDate() + ' ' + MON_EN[x.getUTCMonth()] + ' ' + x.getUTCFullYear() };
  };
  /* what a plan made now lays out, as its settings from and ahead (above): from, the first session not done yet, left out
     when that is the level's first (the last one when every session is done); ahead, the done ones after it, if any */
  C.planFrom = function (state) {
    var all = C.sessions();
    var at = 0;
    while (at < all.length - 1 && C.complete(state, all[at])) at++;
    var out = {};
    if (at > 0) out.from = all[at].id;
    var ahead = all.slice(at + 1).filter(function (s) { return C.complete(state, s); }).map(function (s) { return s.id; });
    if (ahead.length) out.ahead = ahead;
    return out;
  };
  /* a plan's settings read against the level's sessions: skip, the place of the session it takes over from (0 when it runs
     from the first); early, the ones after it that take no day; n, how many it lays out */
  function laidOut(settings, all) {
    var x = settings || {};
    var skip = 0;
    if (x.from) for (var i = 0; i < all.length; i++) if (all[i].id === x.from) skip = i;
    var early = {};
    var n = all.length - skip;
    all.slice(skip + 1).forEach(function (s) { if (x.ahead && x.ahead.indexOf(s.id) >= 0) { early[s.id] = true; n -= 1; } });
    return { skip: skip, early: early, n: n };
  }
  /* the days a plan has for its sessions: the last week before the exam is kept for mock exams, or half of the days left
     when there are fewer than fourteen (so a plan changed late never asks for more than one changed a day later) */
  C.studyDays = function (from, exam) {
    var left = C.daysBetween(from, exam);
    return left >= 14 ? left - 7 : Math.max(1, Math.ceil(left / 2));
  };
  C.plan = function (settings) {
    var all = C.sessions();
    var lay = laidOut(settings, all);
    var start = dayNo(settings && settings.start) || dayNo(C.today());
    var exam = dayNo(settings && settings.exam);
    var room = exam != null ? C.studyDays(iso(start), iso(exam)) : lay.n;
    var squeeze = settings && settings.pace !== 'steady' && room < lay.n;
    var k = -1;
    return all.map(function (s, i) {
      if (i < lay.skip) return Object.assign({}, s, { date: iso(start + i - lay.skip) });
      /* a session done ahead of the others shares the day of the one before it */
      if (!lay.early[s.id]) k += 1;
      return Object.assign({}, s, { date: iso(squeeze ? start + Math.floor((k * room) / lay.n) : start + k) });
    });
  };
  /* how the plan stands today: the session to do next, how far ahead or behind, how many days are left */
  C.status = function (state, now) {
    var plan = C.plan(state.plan || {});
    var today = C.today(now);
    var next = null;
    for (var i = 0; i < plan.length; i++) {
      if (plan[i].ready && !C.complete(state, plan[i])) { next = plan[i]; break; }
    }
    var dueToday = plan.filter(function (s) { return s.date <= today && s.ready && !C.complete(state, s); }).length;
    var perDay = 1;
    var lay = laidOut(state.plan, plan);
    var laid = plan.slice(lay.skip).filter(function (s) { return !lay.early[s.id]; });
    if (laid.length > 1) {
      var span = C.daysBetween(laid[0].date, laid[laid.length - 1].date) + 1;
      perDay = Math.max(1, Math.round(laid.length / Math.max(1, span)));
    }
    var left = state.plan && state.plan.exam ? C.daysBetween(today, state.plan.exam) : null;
    var stamps = plan.filter(function (s) { return C.complete(state, s); }).length;
    return { plan: plan, next: next, dueToday: dueToday, perDay: perDay, daysLeft: left, stamps: stamps, today: today };
  };
  /* can the whole course (or what is left of it) be done one session a day before the exam? */
  C.fits = function (settings) {
    if (!settings || !settings.exam) return true;
    return C.studyDays(settings.start || C.today(), settings.exam) >= laidOut(settings, C.sessions()).n;
  };

  /* ---------- the mistake notebook ----------
     an entry: { src: item id, wrong: what was chosen, at: when, step: 0-2 (how many right in a row), due: 'YYYY-MM-DD' } */
  C.miss = function (list, m, now) {
    var today = C.today(now);
    var entry = { src: m.src, wrong: m.wrong, at: now || Date.now(), step: 0, due: C.addDays(today, STEPS[0]) };
    return [entry].concat((list || []).filter(function (x) { return x.src !== m.src; }));
  };
  C.due = function (list, now) {
    var today = C.today(now);
    return (list || []).filter(function (x) { return !x.cleared && (x.due || '') <= today; });
  };
  /* the answer in a review: right moves it a step on (the third right in a row clears it), wrong sends it back to 1 day */
  C.reviewed = function (list, src, right, now) {
    var today = C.today(now);
    return (list || []).map(function (x) {
      if (x.src !== src) return x;
      if (!right) return Object.assign({}, x, { step: 0, due: C.addDays(today, STEPS[0]), at: now || Date.now(), last: 'wrong' });
      var step = (x.step || 0) + 1;
      if (step >= 3) return Object.assign({}, x, { step: 3, cleared: true, at: now || Date.now(), last: 'right' });
      return Object.assign({}, x, { step: step, due: C.addDays(today, STEPS[step]), at: now || Date.now(), last: 'right' });
    });
  };

  /* ---------- the app's one memory ----------
     The prototype frame on the canvas and the installed app both keep this state and hand the same props to
     the screens: app (what to show), go (change screen), save (record progress), miss (a wrong answer). */
  C.now = function () { return window.__ykNow || Date.now(); };
  C.fresh = function () {
    return { screen: 'Goal', started: false, level: null, plans: {}, mocks: {}, plan: null, cur: null, done: {}, tests: {}, mistakes: [], tp: 0, set: 'day', mock: null, full: {}, run: 'mini', wrote: '', wroteWords: [], play: {}, game: null, fx: true, stamped: null };
  };
  /* ---------- writing practice ----------
     wrote: every kanji or kana the learner has written three times, as one string; wroteWords: every word written out kanji by
     kanji. Both are kept for all levels at once (a kanji written at N5 is not new at N4), and only ever grow. */
  C.addWrote = function (had, add) {
    var out = String(had || '');
    Array.from(String(add || '')).forEach(function (c) { if (out.indexOf(c) < 0) out += c; });
    return out;
  };
  C.addWords = function (had, add) {
    var out = Array.isArray(had) ? had.slice() : [];
    (Array.isArray(add) ? add : [add]).forEach(function (w) { if (typeof w === 'string' && w && out.indexOf(w) < 0) out.push(w); });
    return out;
  };
  /* the session a screen works on: the one picked on the week path, else the next one due, else (every one done) the last,
     so the week path and the games stay at the end of the course */
  C.current = function (state, status) {
    var s = state.cur ? C.session(state.cur) : null;
    if (s && s.ready) return s.id;
    if (status.next) return status.next.id;
    var all = C.sessions().filter(function (x) { return x.ready; });
    return all.length ? all[all.length - 1].id : null;
  };
  /* ---------- sound by unit ----------
     Each level has one clip file per unit (sound-course-n5-u03.js), fetched next to course.js when a
     unit is first in use, so the phone never holds every unit's sound at once. Unit 0 is the level's
     mini mock; N2's mini mock clips are in sound-mock.js, which loads with the page. */
  var soundAsked = {};
  C.soundFile = function (lv, unit) { return lv === 'N2' && !unit ? '' : 'sound-course-' + lv.toLowerCase() + '-u' + pad(unit) + '.js'; };
  /* a full mock's listening section is a file of its own (sound-course-n2-m1.js), fetched once the mock is open */
  C.fullSoundFile = function (n) { return 'sound-course-n2-m' + n + '.js'; };
  C.needFullSound = function (n) { load(C.fullSoundFile(n)); };
  C.needSound = function (lv, unit) { load(C.soundFile(lv, unit)); };
  function load(f) {
    if (!f || soundAsked[f] || typeof document === 'undefined') return;
    soundAsked[f] = true;
    var base = '';
    var tags = document.getElementsByTagName('script');
    for (var i = 0; i < tags.length; i++) { var src = tags[i].getAttribute('src') || ''; if (/(^|\/)course\.js$/.test(src)) base = src.replace(/course\.js$/, ''); }
    var el = document.createElement('script');
    el.async = true;
    el.src = base + f;
    (document.head || document.body || document.documentElement).appendChild(el);
  }
  function unitOfId(id) { var m = /^(?:n\d|kana)?u(\d+)/.exec(id || ''); return m ? +m[1] : 0; }
  C.view = function (state) {
    C.setLevel(state.level || 'N2');
    var status = C.status(state, C.now());
    var sid = C.current(state, status);
    var session = null;
    status.plan.forEach(function (p) { if (p.id === sid) session = p; });
    var unitN = session ? session.unit : C.units().length ? C.units()[0].n : 1;
    /* this unit's sound, and that of the units the notebook will ask about; nothing before the learner has started
       or chosen a level (the goal screen shows N2 by default, and its sound is fetched only once it is chosen) */
    if (state.started || state.level) {
      C.needSound(LEVEL, unitN);
      /* the level's mini mock sound (unit 0) is small; fetch it with the first unit (the kana level has no mini mock) */
      if (LEVEL !== 'KANA') C.needSound(LEVEL, 0);
      (state.mistakes || []).forEach(function (m) { if (C.levelOf(m.src) === LEVEL && unitOfId(m.src)) C.needSound(LEVEL, unitOfId(m.src)); });
    }
    return {
      status: status,
      plan: state.plan,
      sid: sid,
      session: session,
      unit: C.unit(unitN),
      day: C.day(sid),
      prog: (state.done || {})[sid] || {},
      done: state.done || {},
      tests: state.tests || {},
      tp: state.tp || 0,
      set: state.set || 'day',
      /* the notebook shows this level's mistakes; the others wait for a return to their level */
      mistakes: (state.mistakes || []).filter(function (m) { return C.levelOf(m.src) === LEVEL || (LEVEL === 'N2' && /^(mock|listening)/.test(m.src)); }),
      mock: state.mock || null,
      /* the full mocks' results (N2 only), and the mock the run screen is on: 'mini', or a full mock's number */
      full: state.full || {},
      run: state.run || 'mini',
      wrote: state.wrote || '',
      wroteWords: state.wroteWords || [],
      /* the games (yk-game.js): the round to play ({ kind, level, unit, day, from }), the record of rounds played, and
         whether the games make sounds; stamped: the session stamped last ({ id, at }), for the week path to stamp it in */
      game: state.game || null,
      play: state.play || {},
      fx: state.fx !== false,
      stamped: state.stamped || null,
      level: LEVEL,
      levelName: C.levelName(LEVEL),
      kana: LEVEL === 'KANA',
      levels: C.levels(),
      /* the other levels that have a plan of their own, the one left last at the end (the goal screen's way back) */
      planned: Object.keys(state.plans || {}).filter(function (lv) { return lv !== LEVEL && state.plans[lv]; })
    };
  };
  /* how a screen comes in: deeper into a day or a game slides in from the right (fwd), back out from the left (back),
     between the tabs it fades (swap). Depth: the tabs and the goal 0, a day, a week test, a mock's result 1, a lesson, a
     game or a mock run 2 */
  var DEPTH = { Goal: 0, Main: 0, Notebook: 0, Mock: 0, Readiness: 0, Extras: 0, Today: 1, WeekTest: 1, MockFull: 1, Review: 1 };
  C.enter = function (from, to) {
    var a = from in DEPTH ? DEPTH[from] : 2;
    var b = to in DEPTH ? DEPTH[to] : 2;
    return b > a ? 'fwd' : b < a ? 'back' : 'swap';
  };
  /* the plans kept for a return, with the one of the level being left put last (C.view, planned) */
  function aside(st) {
    var was = st.level || 'N2';
    var plans = Object.assign({}, st.plans || {});
    delete plans[was];
    plans[was] = st.plan;
    return plans;
  }
  C.handlers = function (get, set) {
    return {
      go: function (to) { set(function (st) { return { screen: to, started: st.started || to !== 'Goal', enter: C.enter(st.screen, to) }; }); },
      /* change level: this level's plan is put aside and the other level's comes back (or its goal screen, the first time) */
      level: function (lv) {
        set(function (st) {
          var was = st.level || 'N2';
          if (lv === was) return { screen: st.plan ? 'Main' : 'Goal' };
          var plans = aside(st);
          var back = plans[lv] || null;
          /* each level has its own mini mock result too */
          var mocks = Object.assign({}, st.mocks || {});
          mocks[was] = st.mock || null;
          return { level: lv, plans: plans, plan: back, mocks: mocks, mock: mocks[lv] || null, cur: null, tp: 0, screen: back ? 'Main' : 'Goal' };
        });
      },
      save: function (patch) {
        set(function (st) {
          C.setLevel(st.level || 'N2');
          var out = {};
          Object.keys(patch).forEach(function (k) { if (k !== 'prog' && k !== 'result' && k !== 'wrote' && k !== 'wroteWords') out[k] = patch[k]; });
          /* kanji and words written are added to what is kept, never put in its place */
          if (patch.wrote) out.wrote = C.addWrote(st.wrote, patch.wrote);
          if (patch.wroteWords) out.wroteWords = C.addWords(st.wroteWords, patch.wroteWords);
          /* the goal screen can set a new level: the old level's plan is kept for a return */
          if (patch.level && patch.level !== (st.level || 'N2')) {
            out.plans = aside(st);
            var mocks = Object.assign({}, st.mocks || {});
            mocks[st.level || 'N2'] = st.mock || null;
            out.mocks = mocks;
            if (!('mock' in patch)) out.mock = mocks[patch.level] || null;
            C.setLevel(patch.level);
          }
          var sid = patch.prog ? C.current(st, C.status(st, C.now())) : null;
          if (patch.prog && sid) {
            var done = Object.assign({}, st.done || {});
            var had = done[sid] || {};
            var next = Object.assign({}, had);
            /* steps only ever move forward: going back over a lesson never undoes it */
            Object.keys(patch.prog).forEach(function (k) { next[k] = Math.max(had[k] || 0, patch.prog[k]); });
            done[sid] = next;
            out.done = done;
            /* the day just stamped: the week path stamps it in when it next shows */
            var ses = C.session(sid);
            if (ses && !C.complete(st, ses) && C.complete(Object.assign({}, st, { done: done }), ses)) out.stamped = { id: sid, at: C.now() };
          }
          if (patch.result) {
            var tests = Object.assign({}, st.tests || {});
            if (!tests[patch.result.id]) out.stamped = { id: patch.result.id, at: C.now() };
            tests[patch.result.id] = patch.result;
            out.tests = tests;
          }
          return out;
        });
      },
      miss: function (m) { set(function (st) { return { mistakes: C.miss(st.mistakes, m, C.now()) }; }); },
      reviewed: function (src, right) { set(function (st) { return { mistakes: C.reviewed(st.mistakes, src, right, C.now()) }; }); }
    };
  };

  C.STEPS = STEPS;
  C.DAYS_PER_UNIT = DAYS_PER_UNIT;

  /* the colours of an item's tag, by exam area (the kana level's own: かな and ことば) */
  C.area = function (type) {
    var t = type || '';
    if (/かな/.test(t)) return { key: 'kana', ja: 'かな', en: 'Kana', tagBg: '#FDEBE6', tagColor: '#C7361E' };
    if (/ことば|ぶん/.test(t)) return { key: 'words', ja: 'ことば', en: 'Words', tagBg: '#E0F3EF', tagColor: '#0B7A6B' };
    if (/漢字|表記|語形成|文脈|言い換え|用法|語彙/.test(t)) return { key: 'vocab', ja: '文字・語彙', en: 'Kanji, vocabulary', tagBg: '#FDEBE6', tagColor: '#C7361E' };
    if (/文法/.test(t)) return { key: 'grammar', ja: '文法', en: 'Grammar', tagBg: '#E8ECFB', tagColor: '#2F4FD0' };
    /* 統合理解 alone is the listening section's; the reading section's is 読解・統合理解 */
    if (/課題|ポイント|概要|即時|発話|聴|^統合理解$/.test(t)) return { key: 'listening', ja: '聴解', en: 'Listening', tagBg: '#E0F3EF', tagColor: '#0B7A6B' };
    return { key: 'reading', ja: '読解', en: 'Reading', tagBg: '#FFF4D6', tagColor: '#1B2440' };
  };
})();
