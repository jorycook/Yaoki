/* Yaoki app
 * Everything the installed app needs around the screens: fitting the 390 by 844 design to the phone,
 * saved progress, the first-visit page that explains Add to Home Screen, and the iPhone's audio and
 * screen-lock quirks. The screens themselves are the design canvas's files (see yk-runtime.js). */
(function () {
  'use strict';
  var W = 390;
  var H = 844;
  var TOP = 50;   /* the design keeps its top 50 px empty for the status bar */
  var GAP = 8;    /* what is left of that zone when the system draws the status bar itself */
  var query = new URLSearchParams(location.search);
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  /* test hooks, on a developer's machine only: the start state comes from the address, and nothing is saved */
  var TEST = LOCAL && query.has('yktest');
  /* a link from the site's home page may name a place to open (?open=Notebook: the tab bar's places) and a level to study
     (?level=N4). They are taken once, and the address is cleaned so a reload does not take them again */
  var wants = { open: /^(Main|Notebook|Mock|Readiness|Extras)$/.test(query.get('open') || '') ? query.get('open') : '', level: /^(N[2-5]|KANA)$/.test(query.get('level') || '') ? query.get('level') : '' };
  if ((wants.open || wants.level) && !TEST && window.history && history.replaceState) {
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
  }
  var view = document.getElementById('yk-view');
  var stage = document.getElementById('yk-stage');
  var root = document.documentElement;
  /* #if N1 */
  /* in a test, yk-test turns on the games' test hook (window.ykGame), and yk-still keeps every endless idle loop off
     (Yaoki breathing and blinking), so screenshots repeat; &motion=1 keeps the loops for a test that checks them */
  if (TEST) { root.classList.add('yk-test'); if (!query.has('motion')) root.classList.add('yk-still'); }
  /* #end */
  /* "artifact": the same app shown as a page inside Claude, where nothing can be installed or stored for offline use */
  var HOSTED = window.__ykHost === 'artifact';
  if (HOSTED) root.classList.add('yk-hosted');
  /* installed: opened from the Home Screen, or in the app window a desktop browser gives an installed page. A desktop browser can
     move the open tab into that window without reloading it, so this is asked each time, and the change is listened for (below) */
  var modeQuery = window.matchMedia ? window.matchMedia('(display-mode: standalone)') : null;
  function isStandalone() { return navigator.standalone === true || !!(modeQuery && modeQuery.matches); }
  var standalone = isStandalone();
  /* the website: in a browser window of at least 700 by 560 the page is a page of the Yaoki site and the design is laid out
     for a desktop, fluid in a pane beside the app's sidebar (see index.html and app.css). The same rule is in site/site.js,
     which applies it before the first paint; from then on fit() owns it. Never when installed, nor as the preview inside Claude */
  /* a build for the phone app's own address is never a page of the website (build.mjs, YK_FOR) */
  var SITE_PAGE = '%YK_FOR%' === 'site';
  function wantDesk() { return SITE_PAGE && !isStandalone() && !HOSTED && window.innerWidth >= 700 && window.innerHeight >= 560; }
  var fluid = false;
  /* saved data is kept per copy of the app: two copies under one web address must not share or delete each other's */
  var HOME = location.pathname.replace(/[^/]*$/, '');
  var KEY = 'yaoki.v1:' + HOME;
  /* this copy's offline store is named after its folder too (sw.js): 'yaoki:<folder>:<version>' */
  var STORE = 'yaoki:' + HOME + ':';
  /* is this offline worker this copy's own (sw.js in this folder), not the main app's in the folder above? */
  function own(w) {
    try { return !!w && w.scriptURL.split('?')[0] === new URL('sw.js', location.href).href; } catch (e) { return false; }
  }

  /* the first screen appears once its typeface is in (so the text does not jump), or after a moment at the latest */
  var shown = false;
  function reveal() { if (!shown) { shown = true; root.classList.add('yk-ready'); } }
  setTimeout(reveal, 900);

  /* ---------- saved progress ---------- */
  var canSave = false;
  try {
    localStorage.setItem(KEY + '.probe', '1');
    localStorage.removeItem(KEY + '.probe');
    canSave = true;
  } catch (e) { canSave = false; }
  var lastSaved = '';

  /* the writing practice's memory: the characters written three times (one string of them) and the words written out.
     Whatever the pad can have written is kept, each character once: the kana of the kana course (with the long mark),
     the kanji (with the repeat mark), and the kanji beyond the first plane, read whole (the N1 bank teaches one) */
  var WRITTEN = /^[\u{3041}-\u{3096}\u{30a1}-\u{30fa}\u{30fc}\u{3005}\u{3400}-\u{4dbf}\u{4e00}-\u{9fff}\u{f900}-\u{faff}\u{20000}-\u{2fa1f}\u{30000}-\u{323af}]$/u;
  function wroteOk(x) {
    return typeof x === 'string' ? Array.from(x).filter(function (c, i, all) { return WRITTEN.test(c) && all.indexOf(c) === i; }).join('') : '';
  }
  function wordsOk(x) {
    return Array.isArray(x) ? x.filter(function (w, i, all) { return typeof w === 'string' && w && w.length <= 16 && all.indexOf(w) === i; }) : [];
  }
  function load() {
    if (!canSave) return null;
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      return s && typeof s === 'object' ? s : null;
    } catch (e) { return null; }
  }
  /* #if N1 */
  /* the N1 app's memory: which screen is up, whether the goal has been set, the study plan (made on the goal screen
     by n1.js; it keeps each day's progress), the mistakes made, the outcome of the notebook review and the last mini mock */
  function whole(n, max) {
    n = Number(n);
    return n >= 0 && n <= max && Math.floor(n) === n ? n : 0;
  }
  /* the learner's settings (app.prefs). time: the clock of the timed steps (Exam, the week test, the mini mock's sections
     and answer windows, the reading budget) as it is (1), with more time (1.5 or 2), or none at all (0: untimed) */
  var TIMES = [1, 1.5, 2, 0];
  function prefsOk(x) {
    var t = x && typeof x === 'object' ? x.time : 1;
    return { time: TIMES.indexOf(t) >= 0 ? t : 1 };
  }
  function blank() {
    return { screen: 'Goal', started: false, g: 0, k: 0, r: 0, mistakes: [], rev: null, mock: null, plan: null, wrote: '', wroteWords: [], games: null, prefs: { time: 1 } };
  }
  /* what was saved on this device, or read from a backup, put into the state s part by part, each part checked; lost
     (optional) counts what the plan held that this copy cannot read (planOk) */
  function clean(from, s, lost) {
    s.started = !!from.started;
    s.g = whole(from.g, 3);
    s.k = whole(from.k, 1);
    s.r = whole(from.r, 1);
    s.mistakes = Array.isArray(from.mistakes) ? from.mistakes.filter(function (m) { return m && typeof m.src === 'string'; }) : [];
    s.rev = from.rev && typeof from.rev === 'object' ? from.rev : null;
    s.mock = from.mock && typeof from.mock === 'object' && from.mock.done ? from.mock : null;
    s.plan = planOk(from.plan, lost);
    s.wrote = wroteOk(from.wrote);
    s.wroteWords = wordsOk(from.wroteWords);
    s.games = gamesOk(from.games);
    s.prefs = prefsOk(from.prefs);
    return s;
  }
  /* the study plan, read against the bank of this copy (n1.js), so no screen meets a lesson, kanji or word this copy
     does not have (p-day-1): a save or a backup made where the bank was larger can name one. A plan whose days cannot
     be read at all (a day with no date, or of no known kind: 0 study, 1 week test, 2 review) is no plan (null: the
     goal screen opens, the notebook and the rest kept, as settle() has it). A part of a day the bank does not have is
     left out, as n1.js done() already does not ask for it; lost, when given, counts what was left out by kind
     (g lessons, k kanji, w words, r readings, l listening items) and is told whether the plan was refused (plan) */
  function planOk(p, lost) {
    lost = lost || {};
    if (!p || typeof p !== 'object' || Array.isArray(p) || !Array.isArray(p.days)) return null;
    var N = window.ykN1;
    var size = N && N.lessons ? { g: N.lessons.length, k: N.kanji.length, w: N.words.length, r: N.readings.length, l: N.listenings.length } : null;
    var drop = function (key) { lost[key] = (lost[key] || 0) + 1; };
    /* an index of the bank, or -1 for none: one out of range is left out */
    var one = function (v, key) {
      if (v === -1 || v == null) return -1;
      if (typeof v === 'number' && Math.floor(v) === v && v >= 0 && (!size || v < size[key])) return v;
      drop(key);
      return -1;
    };
    var many = function (list, key) {
      return (Array.isArray(list) ? list : []).filter(function (v) {
        var ok = typeof v === 'number' && Math.floor(v) === v && v >= 0 && (!size || v < size[key]);
        if (!ok) drop(key);
        return ok;
      });
    };
    var ok = true;
    var days = p.days.map(function (x) {
      if (!x || typeof x !== 'object' || Array.isArray(x) || !dateOk(x.d) || [0, 1, 2].indexOf(x.t) < 0) { ok = false; return x; }
      var y = Object.assign({}, x);
      y.p = x.p && typeof x.p === 'object' && !Array.isArray(x.p) ? x.p : {};
      /* a study or review day has all five parts; a week test day only what it was given */
      ['g', 'r', 'l'].forEach(function (key) { if (y.t !== 1 || key in x) y[key] = one(x[key], key); });
      ['k', 'w'].forEach(function (key) { if (y.t !== 1 || key in x) y[key] = many(x[key], key); });
      return y;
    });
    if (!ok) { lost.plan = true; return null; }
    var out = Object.assign({}, p, { days: days });
    var open = p.open;
    if (open != null && !(typeof open === 'number' && Math.floor(open) === open && open >= 0 && open < days.length)) out.open = null;
    ['tests', 'mocks'].forEach(function (key) { if (key in p && (!p[key] || typeof p[key] !== 'object' || Array.isArray(p[key]))) out[key] = {}; });
    /* the credit an earlier calendar left (plan.past): bank indices, as a day's are */
    if (p.past && typeof p.past === 'object' && !Array.isArray(p.past)) {
      out.past = {};
      ['g', 'k', 'w', 'r', 'l'].forEach(function (key) { if (key in p.past) out.past[key] = many(p.past[key], key); });
    } else if ('past' in p) delete out.past;
    return out;
  }
  /* a goal set but no plan to go with it (an older or damaged save): the goal screen again, as on a first visit, with the
     notebook, the writing and the mock result kept, rather than the canvas's sample plan shown as the learner's own.
     A plan without a single day is no plan: the goal screen would take it for one to change, and cannot */
  function settle(s) {
    if (s.plan && !s.plan.days.length) s.plan = null;
    if (s.started && !s.plan) { s.started = false; s.screen = 'Goal'; }
    return s;
  }
  function start() {
    var s = blank();
    var from = null;
    if (TEST) {
      var json = function (name, fallback) { try { return JSON.parse(query.get(name) || 'null') || fallback; } catch (e) { return fallback; } };
      from = { started: true, g: query.get('g'), k: query.get('k'), r: query.get('r'), mistakes: json('m', []), rev: json('rev', null), mock: json('mock', null), plan: query.get('plan') === 'demo' ? (window.ykN1 ? window.ykN1.demo() : null) : json('plan', null), wrote: query.get('wrote') || '', wroteWords: json('words', []), games: json('games', null), prefs: json('prefs', null) };
      /* day=n: open that day of the plan (plan=demo is the canvas's sample plan) */
      if (from.plan && query.has('day')) from.plan.open = +query.get('day');
      s.screen = query.get('screen') || 'Goal';
      from.started = s.screen !== 'Goal';
    } else {
      from = load();
      if (from && from.started) s.screen = 'Main';
    }
    if (from) clean(from, s);
    /* a test opens any screen as it is asked, plan or none */
    if (!TEST) settle(s);
    if (!window.YK.has(s.screen)) s.screen = s.started ? 'Main' : 'Goal';
    return s;
  }
  /* a backup's state, read through the same checks as a save; it opens on the week path, or the goal screen. lost: as
     clean() has it */
  function fromBackup(x, lost) {
    var s = settle(clean(x, blank(), lost));
    s.screen = s.started ? 'Main' : 'Goal';
    return s;
  }
  /* the games' records (app.games): checked and bounded by the games' engine (ykGames.sanitize, yk-games.js); without the
     engine a save is kept as it is rather than lost */
  function gamesOk(x) {
    if (window.ykGames && window.ykGames.sanitize) return window.ykGames.sanitize(x);
    return x && typeof x === 'object' && !Array.isArray(x) && JSON.stringify(x).length <= 16384 ? x : null;
  }
  /* what is saved: the state's own parts, never the screen or the menu's */
  function kept(s) {
    /* a second attempt at the mini mock that is still open is not a result yet */
    var keep = { started: !!s.started, g: s.g, k: s.k, r: s.r, mistakes: s.mistakes, rev: s.rev, mock: s.mock && s.mock.again ? Object.assign({}, s.mock, { again: false }) : s.mock, wrote: s.wrote || '', wroteWords: s.wroteWords || [], games: s.games || null, prefs: prefsOk(s.prefs) };
    if (s.plan) keep.plan = s.plan;
    return keep;
  }
  function remember(s) {
    if (TEST || !canSave) return;
    var text = JSON.stringify(kept(s));
    keepCourseSound(s);
    if (text === lastSaved) return;
    try { localStorage.setItem(KEY, text); lastSaved = text; } catch (e) { canSave = false; }
  }
  /* the offline copy stores each clip of the course the first time it is played, and all of them, in the background,
     once the learner has a plan (see sw.js). Only this app's own worker is asked: on a first visit the page can be held
     by the worker of the main app in the folder above (its scope holds this folder), which does not keep these clips,
     so the request waits until this app's worker is in charge, and is made as soon as it takes over.
     With a plan made, the browser is also asked, once, to keep this app's storage (the progress and the stored sound)
     when the phone runs short of space, rather than clear it as it may clear a site's that was only visited */
  var soundAsked = false;
  var planned = false;
  var persistAsked = false;
  function keepCourseSound(s) {
    if (s) planned = !!s.plan;
    if (!planned) return;
    if (!persistAsked) {
      persistAsked = true;
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) {}
    }
    if (soundAsked) return;
    try {
      var sw = navigator.serviceWorker && navigator.serviceWorker.controller;
      if (own(sw)) { sw.postMessage({ keepLevel: 'n1' }); soundAsked = true; }
    } catch (e) {}
  }
  try { if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('controllerchange', function () { keepCourseSound(null); }); } catch (e) {}
  /* how much of the course's sound is stored for offline use: the clips audio/clips.js lists as files, counted in this
     copy's own store (the worker names it after the folder, sw.js), against all of them. null where nothing is stored */
  function soundStored() {
    var list = window.__ykClips || {};
    var want = {};
    var of = 0;
    try {
      var base = new URL('assets/', location.href);
      Object.keys(list).forEach(function (k) { var c = list[k]; if (c && c.u) { var p = new URL(c.u, base).pathname; if (!want[p]) { want[p] = true; of += 1; } } });
    } catch (e) { return Promise.resolve(null); }
    if (!of || offline === 'never' || !window.caches) return Promise.resolve(null);
    var have = {};
    return caches.keys().then(function (names) {
      return Promise.all(names.filter(function (n) { return n.indexOf(STORE) === 0; }).map(function (n) {
        return caches.open(n).then(function (c) { return c.keys(); }).then(function (reqs) {
          reqs.forEach(function (r) { var p = new URL(r.url).pathname; if (want[p]) have[p] = true; });
        });
      }));
    }).then(function () { return { have: Object.keys(have).length, of: of }; }, function () { return null; });
  }
  /* what a state holds, in a few lines (Start over says what it erases, Load a backup what it brings back) */
  function summary(s) {
    var N = window.ykN1;
    var out = [];
    var plan = s.plan && Array.isArray(s.plan.days) ? s.plan : null;
    if (plan) {
      var stamped = 0;
      plan.days.forEach(function (x) { try { if (N && N.done(x)) stamped += 1; } catch (e) { /* a day the bank cannot read */ } });
      var keys = Object.keys(plan.tests && typeof plan.tests === 'object' ? plan.tests : {});
      var tests = keys.filter(function (k) { return k.charAt(0) !== 'r'; }).length;
      var mocks = Object.keys(plan.mocks && typeof plan.mocks === 'object' ? plan.mocks : {}).length || (s.mock ? 1 : 0);
      var done = and([count(stamped, 'day stamped', 'days stamped'), count(tests, 'week test', 'week tests'), count(keys.length - tests, 'mixed review', 'mixed reviews'), count(mocks, 'mini mock', 'mini mocks')]);
      out.push('your plan' + (dateOk(plan.exam) ? ' for the exam on ' + dayName(plan.exam) : '') + (done ? ', with ' + done : ', with nothing done on it yet'));
    } else if (s.mock) out.push('your mini mock result');
    if ((s.mistakes || []).length) out.push(count(s.mistakes.length, 'mistake', 'mistakes') + ' in the notebook');
    var writing = and([count(Array.from(s.wrote || '').length, 'kanji', 'kanji'), count((s.wroteWords || []).length, 'word', 'words')]);
    if (writing) out.push(writing + ' written by hand');
    var g = s.games;
    if (g && typeof g === 'object' && (g.plays > 0 || Object.keys(g.bests || {}).length || Object.keys(g.hana || {}).length || g.eyes)) out.push('the games\' records');
    return out;
  }
  /* the moment a mistake is dated by: now, except in a test that sets the day (window.__ykToday, or ?ykdate= on a
     developer's machine, as n1.js today() reads them): then the same time of day on that day, so a test session's
     notebook keeps to the test's calendar (a miss comes back for review the test's tomorrow, not the real one's) */
  function now() {
    var t = Date.now();
    var N = window.ykN1;
    if (!N || !N.today || !(window.__ykToday || query.has('ykdate'))) return t;
    var day = N.today();
    if (!dateOk(day)) return t;
    var d = new Date(t);
    var p = day.split('-');
    d.setFullYear(+p[0], +p[1] - 1, +p[2]);
    return d.getTime();
  }
  /* #else */
  var C = window.ykCourse;
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : null; }
  /* a mistake from version 0.1, saved under the name of the screen it came from */
  var OLD = { drill: 'u03d4.d1', star: 'u03d4.d2', exam1: 'u03d4.e1', exam2: 'u03d4.e2', exam3: 'u03d4.e3', scene: 'u03d4.k1', reading: 'u03d4.r1' };
  function start() {
    var s = C.fresh();
    var from = null;
    if (TEST) {
      var json = function (name, fallback) { try { return JSON.parse(query.get(name) || 'null') || fallback; } catch (e) { return fallback; } };
      s.screen = query.get('screen') || 'Goal';
      from = { started: s.screen !== 'Goal', plan: json('plan', null), done: json('done', {}), tests: json('tests', {}), mistakes: json('m', []), mock: json('mock', null), full: json('full', {}), run: query.get('run'), level: query.get('level'), plans: json('plans', {}), cur: query.get('cur'), tp: +(query.get('tp') || 0), set: query.get('set') || 'day', wrote: query.get('wrote') || '', wroteWords: json('words', []), play: json('play', {}), game: json('game', null), fx: query.get('fx') !== '0' };
      if (query.get('seed')) window.__ykSeed = +query.get('seed');
      if (query.get('now')) window.__ykNow = +query.get('now');
      if (from.started && !from.plan) from.plan = { start: C.today(C.now()), exam: C.examDates()[0].date, pace: 'fit' };
    } else {
      from = load();
      if (from && from.started) s.screen = 'Main';
    }
    if (from) clean(from, s);
    /* a level with no plan yet (its goal screen was left without setting one) opens on its goal screen again: the app
       never makes a plan of its own */
    if (s.started && !s.plan) s.screen = 'Goal';
    if (!window.YK.has(s.screen)) s.screen = s.started ? 'Main' : 'Goal';
    return s;
  }
  /* a backup's state, read through the same checks as a save; it opens on the week path, or the goal screen */
  function fromBackup(x) {
    var s = clean(x, C.fresh());
    s.screen = s.started && s.plan ? 'Main' : 'Goal';
    return s;
  }
  /* what was saved on this device, or read from a backup, put into the state s part by part, each part checked */
  function clean(from, s) {
    s.started = !!from.started;
    /* a plan has its start, and its exam date unless it has none. The kana level never has one (one session a day): up to
       0.14 the app could give it one, by making a plan itself when its goal screen was left */
    var isSession = function (id) { return typeof id === 'string' && /^(n\d|kana)?u\d\d(d\d|t)$/.test(id); };
    var planOk = function (p, lv) {
      p = obj(p);
      if (!p || !dateOk(p.start) || !(dateOk(p.exam) || p.exam == null)) return null;
      var exam = lv === 'KANA' ? null : p.exam || null;
      var plan = { start: p.start, exam: exam, pace: p.pace === 'steady' || !exam ? 'steady' : 'fit', minutes: p.minutes || 30 };
      /* a plan changed part-way: the session it takes over from, those done ahead of it, and the full mocks that were open
         (course.js, C.plan) */
      if (isSession(p.from)) plan.from = p.from;
      if (Array.isArray(p.ahead) && p.ahead.some(isSession)) plan.ahead = p.ahead.filter(isSession);
      if (Array.isArray(p.opened)) { var opened = [1, 2].filter(function (n) { return p.opened.indexOf(n) >= 0; }); if (opened.length) plan.opened = opened; }
      return plan;
    };
    /* the level the learner is on (saves from before there were several levels are N2), and the plans of the others */
    var levels = {};
    C.levels().forEach(function (x) { levels[x.level] = x.ready; });
    s.level = typeof from.level === 'string' && levels[from.level] ? from.level : s.started ? 'N2' : null;
    s.plan = planOk(from.plan, s.level);
    s.plans = {};
    Object.keys(obj(from.plans) || {}).forEach(function (k) { var p = levels[k] && planOk(from.plans[k], k); if (p) s.plans[k] = p; });
    C.setLevel(s.level || 'N2');
    s.done = obj(from.done) || {};
    s.tests = obj(from.tests) || {};
    s.mistakes = (Array.isArray(from.mistakes) ? from.mistakes : []).map(function (m) {
      if (!m || typeof m.src !== 'string') return null;
      var src = OLD[m.src] || m.src;
      if (!C.item(src)) return null;
      return { src: src, wrong: String(m.wrong || ''), at: +m.at || C.now(), step: +m.step || 0, due: dateOk(m.due) ? m.due : C.today(C.now()), cleared: !!m.cleared, last: m.last || '' };
    }).filter(Boolean);
    s.mock = obj(from.mock) && from.mock.done ? from.mock : null;
    s.mocks = {};
    Object.keys(obj(from.mocks) || {}).forEach(function (k) { var m = from.mocks[k]; if (levels[k] && obj(m) && m.done) s.mocks[k] = m; });
    /* the full mocks' results (N2), by number, and the mock the run screen was last on */
    s.full = {};
    Object.keys(obj(from.full) || {}).forEach(function (k) { var r = from.full[k]; if (/^[12]$/.test(k) && obj(r) && r.done && obj(r.a)) s.full[k] = { a: r.a, used: Array.isArray(r.used) ? r.used : [null], timeUp: Array.isArray(r.timeUp) ? r.timeUp : [], done: true, at: dateOk(r.at) ? r.at : '' }; });
    s.run = from.run === 1 || from.run === '1' ? 1 : from.run === 2 || from.run === '2' ? 2 : 'mini';
    if (typeof from.cur === 'string' && C.session(from.cur)) s.cur = from.cur;
    s.tp = from.tp === 1 ? 1 : 0;
    s.set = from.set === 'test' ? 'test' : 'day';
    s.wrote = wroteOk(from.wrote);
    s.wroteWords = wordsOk(from.wroteWords);
    /* the games: the record of rounds played (each week's marks, each day's game), whether they make sounds, and in
       test mode the round to open */
    s.play = playOk(from.play);
    s.fx = from.fx !== false;
    var g = obj(from.game);
    if (g && /^(match|catch|build|parts)$/.test(g.kind) && levels[g.level] && +g.unit > 0) s.game = { kind: g.kind, level: g.level, unit: +g.unit, day: +g.day || 0, from: g.from === 'Today' ? 'Today' : 'Extras', seed: +g.seed || 0 };
    /* version 0.1 kept one sample day as g, k, r and had no plan: it opens on the goal screen */
    if (from.g != null && !obj(from.done)) s.done = { u03d4: { g: +from.g || 0, k: +from.k || 0, r: +from.r || 0 } };
    return s;
  }
  /* what is saved: the state's own parts, never the screen or the menu's */
  function kept(s) {
    /* a second attempt at the mini mock that is still open is not a result yet */
    return { v: 2, started: !!s.started, level: s.level || null, plans: s.plans || {}, mocks: s.mocks || {}, plan: s.plan, cur: s.cur, done: s.done, tests: s.tests, mistakes: s.mistakes, mock: s.mock && s.mock.again ? Object.assign({}, s.mock, { again: false }) : s.mock, full: fullKept(s.full), run: s.run || 'mini', wrote: s.wrote || '', wroteWords: s.wroteWords || [], play: s.play || {}, fx: s.fx !== false };
  }
  function remember(s) {
    if (TEST || !canSave) return;
    var text = JSON.stringify(kept(s));
    keepLevelSound(s.level);
    if (text === lastSaved) return;
    try { localStorage.setItem(KEY, text); lastSaved = text; } catch (e) { canSave = false; }
  }
  /* what a state holds, in a few lines (Start over says what it erases, Load a backup what it brings back): every
     level's plan and the days done in it (a day is done with its three parts, a week test with its result, as
     course.js counts them), the mocks, the notebook, the writing and the games' marks */
  var LEVEL_ORDER = ['KANA', 'N5', 'N4', 'N3', 'N2'];
  function summary(s) {
    var out = [];
    var has = {};
    if (s.plan) has[s.level || 'N2'] = true;
    Object.keys(obj(s.plans) || {}).forEach(function (k) { if (s.plans[k]) has[k] = true; });
    var levels = LEVEL_ORDER.filter(function (k) { return has[k]; }).map(function (k) { return C.levelName(k); });
    var done = obj(s.done) || {};
    var days = Object.keys(done).filter(function (k) { var p = obj(done[k]) || {}; return p.g >= 3 && p.k >= 1 && p.r >= 1; }).length;
    var tests = Object.keys(obj(s.tests) || {}).length;
    var did = and([count(days, 'day done', 'days done'), count(tests, 'week test', 'week tests')]);
    if (levels.length) out.push((levels.length > 1 ? 'your plans for ' + and(levels) : 'your ' + levels[0] + ' plan') + (did ? ', with ' + did : ', with nothing done yet'));
    else if (did) out.push(did);
    var minis = {};
    if (s.mock) minis[s.level || 'N2'] = true;
    Object.keys(obj(s.mocks) || {}).forEach(function (k) { if (s.mocks[k] && s.mocks[k].done) minis[k] = true; });
    var mocks = and([count(Object.keys(minis).length, 'mini mock result', 'mini mock results'), count(Object.keys(obj(s.full) || {}).length, 'full mock result', 'full mock results')]);
    if (mocks) out.push(mocks);
    if ((s.mistakes || []).length) out.push(count(s.mistakes.length, 'mistake', 'mistakes') + ' in the notebook');
    var writing = and([count(Array.from(s.wrote || '').length, 'kanji', 'kanji'), count((s.wroteWords || []).length, 'word', 'words')]);
    if (writing) out.push(writing + ' written by hand');
    if (Object.keys(obj(s.play) || {}).length) out.push('the games\' marks');
    return out;
  }
  /* the games' record: { u03: { match: { h, n, at } … }, u03d4: { k, h, at } … }, by week and by day of each level */
  function playOk(p) {
    var out = {};
    Object.keys(obj(p) || {}).forEach(function (k) {
      var v = obj(p[k]);
      if (!v || !/^(n\d|kana)?u\d\d(d\d)?$/.test(k)) return;
      if (/d\d$/.test(k)) { if (/^(match|catch|build|parts)$/.test(v.k)) out[k] = { k: v.k, h: v.h ? 1 : 0, at: dateOk(v.at) ? v.at : '' }; return; }
      var w = {};
      ['match', 'catch', 'build', 'parts'].forEach(function (g) { var x = obj(v[g]); if (x) w[g] = { h: x.h ? 1 : 0, n: Math.max(1, +x.n || 1), at: dateOk(x.at) ? x.at : '' }; });
      out[k] = w;
    });
    return out;
  }
  /* a full mock taken again and not handed in yet keeps its last result */
  function fullKept(full) {
    var out = {};
    Object.keys(full || {}).forEach(function (k) { var r = full[k]; if (r && r.done) out[k] = r.again ? Object.assign({}, r, { again: false }) : r; });
    return out;
  }
  /* the offline copy stores each level's sound only once that level is chosen (see sw.js) */
  var soundAsked = '';
  function keepLevelSound(level) {
    var lv = String(level || '').toLowerCase();
    if (!/^(n[2345]|kana)$/.test(lv) || lv === soundAsked) return;
    try {
      var sw = navigator.serviceWorker && navigator.serviceWorker.controller;
      if (sw) { sw.postMessage({ keepLevel: lv }); soundAsked = lv; }
    } catch (e) {}
  }
  /* #end */
  function forget() {
    lastSaved = '';
    try { localStorage.removeItem(KEY); } catch (e) {}
  }
  function dateOk(d) { return typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d); }
  /* "141 days stamped", "1 mistake"; nothing for none */
  function count(n, one, many) { return n > 0 ? n.toLocaleString('en-GB') + ' ' + (n === 1 ? one : many) : ''; }
  /* "a, b and c", leaving out the empty ones */
  function and(list) {
    var xs = list.filter(Boolean);
    return xs.length > 1 ? xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1] : xs.join('');
  }
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  /* "6 December 2026" */
  function dayName(d) { var p = d.split('-'); return +p[2] + ' ' + MONTHS[+p[1] - 1] + ' ' + p[0]; }
  function localDate(t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

  /* ---------- a backup of the progress ----------
     The menu's Save a backup puts what this copy keeps on the device into a file: on an iPhone or iPad through the share
     sheet (Save to Files, AirDrop, Mail), elsewhere as a download. Load a backup reads such a file back through the same
     checks as a save (clean() above), so a damaged or foreign file can bring in nothing a save could not, and a backup
     of the other app is refused: the two apps keep different things. */
  /* #if N1 */
  var KIND = 'n1';
  /* #else */
  var KIND = 'main';
  /* #end */
  var FILE = KIND === 'n1' ? 'yaoki-n1-backup-' : 'yaoki-backup-';
  function saveBackup(s) {
    var name = FILE + localDate(Date.now()) + '.json';
    var text = JSON.stringify({ yaoki: 'backup', app: KIND, name: '%APP_NAME%', build: window.ykApp.version, saved: new Date().toISOString(), state: kept(s) });
    var blob = new Blob([text], { type: 'application/json' });
    var download = function () {
      try {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 4000);
        return { how: 'downloaded', name: name };
      } catch (e) { return { how: 'failed', name: name }; }
    };
    /* a phone: an app on the Home Screen has nowhere to put a download, the share sheet has Save to Files.
       share() must start inside the tap, so nothing waits before it */
    var file = null;
    try {
      if ((iPhone || iPad) && navigator.share && navigator.canShare) {
        /* the same file as plain text where a share sheet takes no JSON */
        file = [new File([blob], name, { type: 'application/json' }), new File([text], name, { type: 'text/plain' })].filter(function (f) { return navigator.canShare({ files: [f] }); })[0] || null;
      }
    } catch (e) { file = null; }
    if (file) {
      return navigator.share({ files: [file] }).then(function () { return { how: 'shared', name: name }; }, function (e) {
        return e && e.name === 'AbortError' ? { how: 'cancelled', name: name } : download();
      });
    }
    return Promise.resolve(download());
  }
  /* a backup file's text: { ok, state, saved } with the state ready to use and the day it was made ("22 November 2026"),
     or { ok: false, why } */
  function readBackup(text) {
    var b = null;
    try { b = JSON.parse(text); } catch (e) { b = null; }
    if (!b || typeof b !== 'object' || b.yaoki !== 'backup' || !b.state || typeof b.state !== 'object' || Array.isArray(b.state)) return { ok: false, why: 'not-backup' };
    if (b.app !== KIND) return { ok: false, why: 'other-app' };
    var s = null;
    var lost = {};
    try { s = fromBackup(b.state, lost); } catch (e) { s = null; }
    if (!s) return { ok: false, why: 'not-backup' };
    /* a plan this copy cannot read at all is refused, not loaded without it: that would put no plan in place of the one
       on this phone (p-day-1). What the plan names that this copy does not have is left out, and the backup says so */
    if (lost.plan) return { ok: false, why: 'damaged' };
    return { ok: true, state: s, saved: typeof b.saved === 'string' && !isNaN(Date.parse(b.saved)) ? dayName(localDate(Date.parse(b.saved))) : '', lost: lostLine(lost) };
  }
  /* what a backup's plan named that this copy does not have, left out, as a line of what it holds (none: no line) */
  function lostLine(lost) {
    var what = and([count(lost.g || 0, 'lesson', 'lessons'), count(lost.k || 0, 'kanji', 'kanji'), count(lost.w || 0, 'word', 'words'), count(lost.r || 0, 'reading', 'readings'), count(lost.l || 0, 'listening item', 'listening items')]);
    return what ? ['left out: ' + what + ' that this version of the app does not have'] : [];
  }
  /* the file picker; done(readBackup's answer) once a file is read. Nothing happens when the learner picks none */
  function pickBackup(done) {
    var old = document.getElementById('yk-backup-file');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var input = document.createElement('input');
    input.type = 'file';
    input.id = 'yk-backup-file';
    input.setAttribute('aria-hidden', 'true');
    input.tabIndex = -1;
    input.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
    var gone = function () { if (input.parentNode) input.parentNode.removeChild(input); };
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      gone();
      if (!f) return;
      /* a backup is tens of kilobytes; anything far larger is something else */
      if (f.size > 4000000) { done({ ok: false, why: 'not-backup' }); return; }
      var r = new FileReader();
      r.onload = function () { done(readBackup(String(r.result || ''))); };
      r.onerror = function () { done({ ok: false, why: 'unread' }); };
      r.readAsText(f);
    });
    input.addEventListener('cancel', gone);
    document.body.appendChild(input);
    input.click();
  }

  /* ---------- fit the design to the screen ---------- */
  function fit() {
    var desk = wantDesk();
    root.classList.toggle('yk-desk', desk);
    if (desk) {
      /* the website: the screens are laid out fluid in the pane (app.css), nothing is scaled */
      stage.style.transform = 'none';
      stage.style.width = '100%';
      stage.style.height = '100%';
      root.classList.remove('yk-boxed');
      root.classList.remove('yk-sideways');
      syncSide();
      return;
    }
    stage.style.width = '';
    if (sheetOpen) { sheetOpen = null; setInert(false); }
    if (footBox && sideBox && footBox.parentNode !== sideBox) sideBox.appendChild(footBox);
    var vw = view.clientWidth;
    var vh = Math.min(view.clientHeight, window.innerHeight || view.clientHeight);
    if (!vw || !vh) return;
    var s = vw / W;
    var need = H * s;   /* the height the whole design takes at full width */
    var sx = s;
    var sy = s;
    var tx = 0;
    var ty = 0;
    var boxed = false;
    if (fluid) {
      /* the Add to Home Screen page: full width, as tall as the browser leaves */
      sx = sy = Math.min(s, 1.25);
      stage.style.height = Math.round(vh / sx) + 'px';
      tx = (vw - W * sx) / 2;
    } else {
      stage.style.height = H + 'px';
      if (Math.abs(vh / need - 1) <= 0.02) {
        /* phones with a notch are all within half a percent of the design's shape: stretch to fill exactly */
        sy = vh / H;
      } else if (need > vh && (need - vh) / s <= TOP - GAP + 0.03 * H) {
        /* the screen is shorter by about a status bar, because the system keeps that strip for itself:
           leave out the design's own empty top zone instead of shrinking everything.
           When the strip is taller than the zone, the rest is taken up by a squeeze of at most 3%. */
        var crop = Math.min(TOP - GAP, (need - vh) / s);
        sy = vh / (H - crop);
        ty = -crop * sy;
      } else if (need > vh && vw <= 520) {
        /* a much shorter screen (an older phone, a browser with its bars): the design cannot keep the full width.
           Its empty top zone is left out here too, and the rest is as large as the height allows, centred */
        sx = sy = vh / (H - (TOP - GAP));
        tx = (vw - W * sx) / 2;
        ty = -(TOP - GAP) * sy;
      } else {
        /* any other shape (a tablet, a laptop window, a very tall screen): the whole design, in proportion, centred */
        sx = sy = Math.min(s, vh / H);
        tx = (vw - W * sx) / 2;
        ty = (vh - H * sy) / 2;
        boxed = true;
      }
    }
    stage.style.transform = 'translate(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px) scale(' + sx.toFixed(5) + ',' + sy.toFixed(5) + ')';
    root.classList.toggle('yk-boxed', boxed && vw > 520);
    /* a phone held sideways: the design is upright only, so say so instead of showing it tiny */
    var sideways = !fluid && boxed && vw > vh && vh < 560 && window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    root.classList.toggle('yk-sideways', !!sideways);
  }
  /* ---------- the desktop's sidebar ---------- */
  /* The sidebar (index.html) is a mirror of the tab bar inside the pane: the same places, with the labels, the one that is
     current and the ones that are not open yet read off the pane's own tab bar, and a click on a sidebar item clicks the pane's
     one, so the screens' own handlers run. A place the tab bar gains that index.html does not list gets an item made from the
     tab itself (mirrorTabs). On a screen without the tab bar (a lesson, a mock, the goal) the items wait, as they do
     on the phone, and the note under them says how to come back. The Menu item opens the app's menu (Shell.dc.html) */
  var sideNav = document.querySelector('[data-app-nav]');
  var sideNote = document.querySelector('[data-app-note]');
  var sideItems = sideNav ? Array.prototype.slice.call(sideNav.querySelectorAll('[data-tab]')) : [];
  var menuItem = sideNav ? sideNav.querySelector('[data-app-menu]') : null;
  var sideBox = document.querySelector('.app-side');
  var mainBox = document.querySelector('.app-main');
  var footBox = document.querySelector('.app-side .site-foot');
  /* what the note under the sidebar's places says on a screen without the tab bar */
  var NOTES = { Install: 'Choose Continue in the browser, below, to use these.', Goal: 'Set your goal first: these open once the plan is made.' };
  var NOTE = 'Close what is open (at its top) to use these.';
  function screenRoot() { return stage.querySelector('.yk-screen [data-yk]') || stage.querySelector('.sc-host > [data-yk]:not([data-yk="Shell"])'); }
  function paneTab(name) {
    var tabs = stage.querySelector('nav[aria-label="Main"]');
    return tabs ? tabs.querySelector('a[href="' + name + '.dc.html"]') : null;
  }
  /* a place the tab bar has and the sidebar was not written with (a tab the app gains later) gets an item of its own, with the
     tab's own icon and label, where the tab bar has it: after the item of the tab before it */
  /* a copied icon gets ids of its own: the copy comes first in the page, so a gradient, clip or mask the tab's icon names by its id
     (url(#…), href="#…") would otherwise be looked up in the copy, which is hidden whenever the sidebar is, and the tab's own icon
     would lose it */
  function ownIds(icon) {
    var all = [icon].concat(Array.prototype.slice.call(icon.querySelectorAll('*')));
    all.forEach(function (el) {
      if (!el.id) return;
      var o = el.id, n = o + '-yk-side';
      el.id = n;
      all.forEach(function (x) {
        Array.prototype.forEach.call(x.attributes, function (a) {
          var v = a.value;
          var w = v === '#' + o ? '#' + n : [['url(#', ')'], ['url("#', '")'], ["url('#", "')"]].reduce(function (t, q) { return t.split(q[0] + o + q[1]).join(q[0] + n + q[1]); }, v);
          if (w !== v) a.value = w;
        });
      });
    });
  }
  function mirrorTabs(tabs) {
    var prev = null;
    /* the items as the page has them now */
    sideItems = Array.prototype.slice.call(sideNav.querySelectorAll('[data-tab]'));
    Array.prototype.forEach.call(tabs.querySelectorAll('a[href$=".dc.html"]'), function (src) {
      var name = src.getAttribute('href').replace(/\.dc\.html$/, '');
      var item = null;
      for (var i = 0; i < sideItems.length; i++) if (sideItems[i].getAttribute('data-tab') === name) item = sideItems[i];
      if (!item) {
        item = document.createElement('button');
        item.type = 'button';
        item.setAttribute('data-tab', name);
        var icon = src.querySelector('svg');
        if (icon) {
          icon = icon.cloneNode(true);
          ['width', 'height', 'style', 'class'].forEach(function (k) { icon.removeAttribute(k); });
          icon.setAttribute('aria-hidden', 'true');
          ownIds(icon);
          item.appendChild(icon);
        }
        var label = document.createElement('span');
        label.textContent = (src.textContent || '').trim() || name;
        item.appendChild(label);
        sideNav.insertBefore(item, prev ? prev.nextSibling : sideNav.firstChild);
        sideItems.push(item);
      }
      prev = item;
    });
  }
  /* the tab bar's labels change by their text alone at times (a count on a tab): the stage's observer below watches the screens'
     structure only, so the tab bar shown is watched for its text, and only a real change of it asks for a sync */
  var watchedBar = null;
  var barWatch = window.MutationObserver ? new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) if (list[i].oldValue !== list[i].target.data) { askSync(); return; }
  }) : null;
  var syncPending = false;
  function syncSide() {
    syncPending = false;
    holdBack();
    /* the place a link asked for opens as soon as the tab bar offers it (its own guards apply: a place not open yet is left) */
    if (wants.open) {
      var tabs = stage.querySelector('nav[aria-label="Main"]');
      if (tabs) {
        var want = paneTab(wants.open);
        wants.open = '';
        if (want && want.getAttribute('aria-disabled') !== 'true' && want.getAttribute('aria-current') !== 'page') want.click();
      }
    }
    if (!sideNav || !root.classList.contains('yk-desk')) return;
    var bar = stage.querySelector('nav[aria-label="Main"]');
    if (bar) mirrorTabs(bar);
    if (barWatch && bar !== watchedBar) { barWatch.disconnect(); watchedBar = bar; if (bar) barWatch.observe(bar, { subtree: true, characterData: true, characterDataOldValue: true }); }
    var any = false;
    sideItems.forEach(function (a) {
      var src = paneTab(a.getAttribute('data-tab'));
      var off = !src || src.getAttribute('aria-disabled') === 'true';
      if (src) {
        any = true;
        var label = (src.textContent || '').trim();
        var span = a.querySelector('span');
        if (label && span && span.textContent !== label) span.textContent = label;
      }
      a.setAttribute('aria-disabled', off ? 'true' : 'false');
      a.disabled = off;
      if (src && src.getAttribute('aria-current') === 'page') a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var root0 = screenRoot();
    var name = root0 ? root0.getAttribute('data-yk') : '';
    if (sideNote) { sideNote.hidden = any; sideNote.textContent = NOTES[name] || NOTE; }
    /* the Menu item works once the app's shell is up (not on the Add to Home Screen page) */
    if (menuItem) { var canMenu = !!(window.ykApp && window.ykApp.openMenu); menuItem.disabled = !canMenu; menuItem.setAttribute('aria-disabled', canMenu ? 'false' : 'true'); }
    /* under 1000 px there is no sidebar: the site's footer sits under the pane instead */
    if (footBox && mainBox && sideBox) {
      var wide = window.innerWidth >= 1000;
      if (wide && footBox.parentNode !== sideBox) sideBox.appendChild(footBox);
      else if (!wide && footBox.parentNode !== mainBox) mainBox.appendChild(footBox);
    }
    /* the column can be scrolled from the keyboard when it overflows */
    if (mainBox) mainBox.tabIndex = mainBox.scrollHeight > mainBox.clientHeight + 1 ? 0 : -1;
    watchSheet();
  }
  /* the app's menu is a dialog here: focus goes into it when it opens, the rest of the page waits (inert) while it is open,
     and focus goes back to what opened it when it closes */
  var sheetOpen = null;
  var opener = null;
  function setInert(on) {
    var screen = stage.querySelector('.yk-screen');
    [screen, sideBox, document.querySelector('.site-bar'), footBox].forEach(function (el) { if (el) { if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert'); } });
  }
  function watchSheet() {
    var sheet = stage.querySelector('.yk-sheet');
    if (sheet && sheet !== sheetOpen) {
      sheetOpen = sheet;
      opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
      setInert(true);
      sheet.tabIndex = -1;
      try { sheet.focus({ preventScroll: true }); } catch (e) { sheet.focus(); }
    } else if (!sheet && sheetOpen) {
      sheetOpen = null;
      setInert(false);
      if (opener && document.contains(opener) && !opener.disabled) { try { opener.focus({ preventScroll: true }); } catch (e) {} if (byPointer) clicked = opener; }
      opener = null;
    }
    watchDialog();
  }
  /* a screen's own dialogs ([role="dialog"][aria-modal="true"]: the mock's answer sheet, a quit or open-early question) are
     dialogs here too: focus goes into one when it opens and stays in it (Tab cycles inside), the keys act in it only, Escape
     closes it through its close control (data-k="close" or data-d="close", else a button named Close), and focus goes back when
     it closes */
  var dlgOpen = null;
  var dlgOpener = null;
  function openDialog() {
    var all = stage.querySelectorAll('.yk-screen [role="dialog"][aria-modal="true"]');
    for (var i = all.length - 1; i >= 0; i--) if (usable(all[i])) return all[i];
    return null;
  }
  function dialogClose(dlg) {
    var box = dlg.parentNode || dlg;
    var c = box.querySelectorAll('[data-k="close"], [data-d="close"]');
    for (var i = 0; i < c.length; i++) if (usable(c[i])) return c[i];
    c = box.querySelectorAll('button[aria-label^="Close"]');
    for (var j = 0; j < c.length; j++) if (usable(c[j])) return c[j];
    return null;
  }
  function focusables(dlg) {
    return Array.prototype.filter.call(dlg.querySelectorAll('button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'), usable);
  }
  function watchDialog() {
    var dlg = openDialog();
    if (dlg && dlg !== dlgOpen) {
      if (!dlgOpen) dlgOpener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
      dlgOpen = dlg;
      if (!dlg.hasAttribute('tabindex')) dlg.tabIndex = -1;
      if (!dlg.contains(document.activeElement)) { try { dlg.focus({ preventScroll: true }); } catch (e) { dlg.focus(); } }
    } else if (!dlg && dlgOpen) {
      dlgOpen = null;
      if (dlgOpener && document.contains(dlgOpener) && !dlgOpener.disabled && usable(dlgOpener)) { try { dlgOpener.focus({ preventScroll: true }); } catch (e) {} if (byPointer) clicked = dlgOpener; }
      dlgOpener = null;
    }
  }
  function askSync() {
    if (syncPending) return;
    syncPending = true;
    (window.requestAnimationFrame || setTimeout)(syncSide);
  }
  if (sideNav) {
    sideNav.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('[data-tab]') : null;
      if (!a) return;
      e.preventDefault();
      var src = paneTab(a.getAttribute('data-tab'));
      if (src && src.getAttribute('aria-disabled') !== 'true') src.click();
    });
    if (menuItem) menuItem.addEventListener('click', function () { if (window.ykApp && window.ykApp.openMenu) window.ykApp.openMenu(); });
    if (window.MutationObserver) new MutationObserver(askSync).observe(stage, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current', 'aria-disabled'] });
    window.addEventListener('resize', askSync);
  }
  /* on a desktop, Escape closes the app's menu, as a dialog closes */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !root.classList.contains('yk-desk')) return;
    var close = stage.querySelector('.yk-scrim-close');
    if (!close) { var dlg = openDialog(); close = dlg && dialogClose(dlg); }
    /* else a panel the screen docks beside its content (not a modal dialog) that marks its close: data-k="close" */
    if (!close && !openDialog()) close = marked('close')[0] || null;
    if (close) { e.preventDefault(); close.click(); }
  });
  /* Tab stays in an open dialog of a screen */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab' || !root.classList.contains('yk-desk') || stage.querySelector('.yk-sheet')) return;
    var dlg = openDialog();
    if (!dlg) return;
    var f = focusables(dlg);
    if (!f.length) { e.preventDefault(); return; }
    var at = f.indexOf(document.activeElement);
    if (e.shiftKey ? at <= 0 : at === f.length - 1 || at < 0) {
      e.preventDefault();
      var to = e.shiftKey ? f[f.length - 1] : f[0];
      try { to.focus({ preventScroll: true }); } catch (x) { to.focus(); }
    }
  });

  /* ---------- the keyboard on a desktop ---------- */
  /* The screens mark what the keyboard may do (src/desk/README.md): data-k="choice" on each answer, in order, which the keys 1 to 9
     pick; data-k="go" on the main action (Check, Next, Start), which Enter takes; data-k="play" on a sound to play, which Space
     plays. Only on the desktop layout, never with a modifier key, never while typing in a field, and not while the menu dialog is
     open; while a screen's dialog is open, in that dialog only. Enter on a control reached with the keyboard does what that control
     does; on an answer just picked, or on a control a click left the focus on, it goes on (the main action's key). */
  function usable(el) {
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  }
  function marked(k) { return Array.prototype.filter.call((openDialog() || stage).querySelectorAll('[data-k="' + k + '"]'), usable); }
  /* the control a mouse or a finger last pressed: it keeps the focus after the click, but was not chosen with the keyboard (Tab
     clears it) */
  var clicked = null;
  /* whether the last thing the learner did was with the mouse or a finger (then a dialog that closes gives the focus back to its
     opener as the mouse's, so Enter still takes the main action) or with the keyboard */
  var byPointer = false;
  document.addEventListener('pointerdown', function (e) { byPointer = true; clicked = e.target && e.target.closest ? e.target.closest('button, a[href], [tabindex], summary, [role="button"]') : null; }, true);
  document.addEventListener('keydown', function (e) { if (!/^(Shift|Control|Alt|Meta)$/.test(e.key)) byPointer = false; if (e.key === 'Tab') clicked = null; }, true);
  document.addEventListener('keydown', function (e) {
    if (!root.classList.contains('yk-desk') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    if (stage.querySelector('.yk-sheet')) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    /* focus on the page itself, the pane or something in it that is not a control counts as no focus; so does a control the mouse
       left the focus on (a click focuses a button, but the learner did not choose it with the keyboard: Enter is the main action's) */
    var idle = !t || t === document.body || t === document.documentElement || t === mainBox || t === dlgOpen || t === clicked || !(t.matches && t.matches('button, a[href], [tabindex], summary, [role="button"]'));
    var onChoice = !!(t && t.getAttribute && t.getAttribute('data-k') === 'choice');
    if (/^[1-9]$/.test(e.key) && !e.shiftKey) {
      var c = marked('choice')[+e.key - 1];
      if (c) { e.preventDefault(); c.click(); }
      return;
    }
    if (e.key === 'Enter' && (idle || onChoice)) {
      /* the main action; on a screen without one, its way on (data-k="on": the week test's next week when every answer was right) */
      var go = marked('go');
      if (!go.length) go = marked('on');
      if (go.length) {
        e.preventDefault();
        /* the answer gives up the focus as the screen goes on: the next question may reuse its button, and Space would press it */
        if (onChoice && t.blur) t.blur();
        go[go.length - 1].click();
      }
      return;
    }
    if (e.key === ' ' && (idle || onChoice)) {
      var play = marked('play')[0];
      if (play) { e.preventDefault(); play.click(); }
    }
  });

  window.addEventListener('resize', fit);
  if (modeQuery) { if (modeQuery.addEventListener) modeQuery.addEventListener('change', fit); else if (modeQuery.addListener) modeQuery.addListener(fit); }
  window.addEventListener('orientationchange', function () { setTimeout(fit, 60); setTimeout(fit, 400); });
  window.addEventListener('pageshow', fit);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);
  if (window.ResizeObserver) new ResizeObserver(fit).observe(view);
  /* an iPhone can report the height of the screen late when the app opens from the Home Screen */
  setTimeout(fit, 120);
  setTimeout(fit, 600);

  /* ---------- iPhone audio and screen lock ---------- */
  /* Sound made with Web Audio is treated as a ring tone unless the page says it is playback:
     without this the silent switch mutes the listening questions. */
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}

  /* keep the screen awake where the learner listens without touching it */
  var AWAKE = { MockRun: 1, Listening: 1, Review: 1 };
  var wantAwake = false;
  var lock = null;
  var asking = false;
  function syncLock() {
    if (!navigator.wakeLock || !navigator.wakeLock.request) return;
    if (wantAwake && !lock && !asking && document.visibilityState === 'visible') {
      asking = true;
      navigator.wakeLock.request('screen').then(function (l) {
        asking = false;
        lock = l;
        l.addEventListener('release', function () { if (lock === l) lock = null; });
        if (!wantAwake) syncLock();
      }).catch(function () { asking = false; });
    } else if (!wantAwake && lock) {
      var old = lock;
      lock = null;
      old.release().catch(function () {});
    }
  }
  document.addEventListener('visibilitychange', syncLock);

  /* ---------- a newer copy of the app ---------- */
  var screenNow = '';
  var updateReady = false;
  var restarting = false;
  var touched = false;
  document.addEventListener('pointerdown', function () { touched = true; }, true);
  document.addEventListener('keydown', function () { touched = true; }, true);
  /* an iPhone shows a button's pressed look (:active, app.css data-press) only where something listens for touchstart */
  document.addEventListener('touchstart', function () {}, { passive: true });
  /* Switch to a newer stored copy at a quiet moment only: just after opening, on the week path or the goal screen,
     before anything was tapped; later at the next return to the week path (never on arriving at the goal screen, where
     it would swallow the tap that opened it), and not at all if progress could not be saved across the restart. */
  function restartIfUpdated(justOpened) {
    if (!updateReady || restarting) return;
    if (screenNow !== 'Main' && screenNow !== '' && !(justOpened && screenNow === 'Goal')) return;
    if (justOpened ? touched : !canSave) return;
    restarting = true;
    location.reload();
  }
  /* the strip the system draws for its status bar takes the page's theme colour: ink above the mock's ink band */
  var theme = document.querySelector('meta[name="theme-color"]');
  function onScreen(name) {
    var arrived = name !== screenNow;
    screenNow = name;
    if (arrived) arrive(name);
    wantAwake = !!AWAKE[name];
    syncLock();
    if (theme && arrived) theme.setAttribute('content', name === 'MockRun' ? '#1B2440' : '#F4F5F9');
    if (arrived) restartIfUpdated(false);
  }

  /* ---------- the browser's tab and its Back button ----------
     The website's tab names the screen the learner is on. The browser's Back button goes back as the app's own controls do: it
     closes the app's menu, a screen's dialog or a panel docked beside it (as Escape does), else it presses the screen's own close
     or back button (Close lesson, Back to the week path, Leave the review, Quit the mock: a mock or a test asks first, as its
     button does), else it goes back to the place the sidebar left (Path after Notebook). While there is such a way back the app
     keeps one entry of its own on top of the page's history for Back to take, and takes it again if a way back is still there;
     with none, Back leaves the app as on any page. Off in the checks' test mode (yktest), unless the address asks (ykback). */
  var TITLES = { Goal: 'Your goal', Main: 'Path', Today: 'Today', Teach: 'Lesson', Compare: 'Compare', Drill: 'Drill', Star: 'Drill', Exam: 'Exam practice', Scene: 'Kanji', Reading: 'Reading', Listening: 'Listening', WeekTest: 'Week test', Notebook: 'Notebook', Review: 'Review', Mock: 'Mock exam', MockRun: 'Mock exam', MockFull: 'Mock exam', Readiness: 'Readiness', Kana: 'Kana', KanaWrite: 'Writing', KanaWords: 'Words', Extras: 'Games', GameMatch: 'Kanji match', GameCatch: 'Listening catch', GameBuild: 'Sentence builder', GameParts: 'Kanji parts', Install: 'Add to Home Screen' };
  var baseTitle = document.title;
  var BACK = !!(window.history && history.pushState) && (!TEST || query.has('ykback'));
  var held = false;
  var dropping = 0;
  var backing = false;
  var curTab = '';
  var prevTab = '';
  /* an entry of ours left from before a reload is the page's own entry now (the one under it cannot be taken back safely) */
  try { if (BACK && history.state && history.state.yk) history.replaceState(null, ''); } catch (e) {}
  function tabsShown() { return !!stage.querySelector('nav[aria-label="Main"]'); }
  function exitOf(box) {
    var b = box ? box.querySelectorAll('button[aria-label], a[aria-label]') : [];
    for (var i = 0; i < b.length; i++) if (/^(Close|Back|Leave|Quit)\b/.test(b[i].getAttribute('aria-label') || '') && usable(b[i])) return b[i];
    return null;
  }
  function wayBack() {
    var menu = stage.querySelector('.yk-scrim-close');
    if (menu) return menu;
    var dlg = openDialog();
    if (dlg) return dialogClose(dlg);
    var docked = marked('close')[0];
    if (docked) return docked;
    var own = exitOf(screenRoot());
    if (own) return own;
    if (prevTab && prevTab !== curTab && tabsShown()) {
      var t = paneTab(prevTab);
      if (t && t.getAttribute('aria-disabled') !== 'true') return t;
    }
    return null;
  }
  function holdBack() {
    /* not while the app restarts into a newer copy: going back in the history would cancel the reload */
    if (!BACK || restarting) return;
    var want = !!wayBack();
    if (want && !held) {
      try { history.pushState({ yk: 1 }, ''); held = true; } catch (e) {}
    } else if (!want && held) {
      held = false;
      dropping++;
      try { history.back(); } catch (e) { dropping--; }
    }
  }
  function arrive(name) {
    var t = TITLES[name];
    /* a place of the tab bar not named above (a tab the app gains later) is called what its tab says */
    if (!t && tabsShown()) {
      var here = stage.querySelector('nav[aria-label="Main"] a[aria-current="page"]');
      if (here && here.getAttribute('href') === name + '.dc.html') t = (here.textContent || '').trim();
    }
    document.title = t ? t + ' · ' + baseTitle : baseTitle;
    if (tabsShown()) {
      if (curTab && curTab !== name && !backing) prevTab = curTab;
      curTab = name;
    }
    backing = false;
    setTimeout(holdBack, 0);
  }
  window.addEventListener('popstate', function (e) {
    if (!BACK || restarting) return;
    if (dropping > 0) { dropping--; return; }
    /* Forward, onto our own entry: it is ours again (and dropped if there is no way back now) */
    if (e.state && e.state.yk) { held = true; holdBack(); return; }
    held = false;
    var b = wayBack();
    if (b) {
      if (prevTab && b === paneTab(prevTab)) { backing = true; prevTab = ''; }
      b.click();
    }
    setTimeout(holdBack, 60);
  });

  /* a link to another screen file means nothing here: if a screen did not handle the tap, swallow it */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (a && !e.defaultPrevented && /\.dc\.html?([?#].*)?$/.test(a.getAttribute('href') || '')) e.preventDefault();
  });
  /* no pinch zoom, no double-tap zoom: the design already fills the screen (on the desktop the page around it may still be selected) */
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  view.addEventListener('dblclick', function (e) { e.preventDefault(); });

  /* ---------- which page to open ---------- */
  var ua = navigator.userAgent || '';
  var iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var iPhone = /iPhone|iPod/.test(ua);
  var skipInstall = TEST || HOSTED || (LOCAL && query.has('browser'));
  try { if (sessionStorage.getItem(KEY + '.browser')) skipInstall = true; } catch (e) {}
  var wantInstall = ((iPhone || iPad) && !standalone && !skipInstall) || (LOCAL && query.has('install'));

  function show(name) {
    fluid = name === 'Install';
    root.classList.toggle('yk-fluid', fluid);
    preact.render(null, stage);
    fit();
    window.YK.mount(name, {}, stage);
  }

  /* whether this copy can be kept for offline use is only known once the browser has been asked (further down) */
  var offline = 'never';
  window.ykApp = {
    version: (window.__ykBuild || 'development build'),
    standalone: standalone,
    hosted: HOSTED,
    device: iPad ? 'iPad' : iPhone ? 'iPhone' : 'device',
    start: start,
    remember: remember,
    forget: forget,
    saving: function () { return canSave && !TEST; },
    /* 'yes' once every file of the app is stored on the device (by this copy's own worker), 'no' until then, 'never'
       where that cannot happen */
    offline: function () { return offline; },
    wants: wants,
    onScreen: onScreen,
    useBrowser: function () {
      try { sessionStorage.setItem(KEY + '.browser', '1'); } catch (e) {}
      show('Shell');
    },
    /* the menu: what a state holds (summary), a backup made (saveBackup: a promise of { how: shared | downloaded |
       cancelled | failed, name }) and read back (pickBackup(done), readBackup(text): { ok, state, saved } or { ok: false,
       why: not-backup | other-app | unread }) */
    summary: summary,
    saveBackup: saveBackup,
    pickBackup: pickBackup,
    readBackup: readBackup,
    /* #if N1 */
    /* the course's sound stored for offline use: a promise of { have, of } clips, or null */
    soundStored: soundStored,
    /* the moment a mistake is dated by (a test's own day under ?ykdate=) */
    now: now,
    /* #end */
  };

  try {
    show(wantInstall ? 'Install' : 'Shell');
  } catch (e) {
    console.error('[yaoki] could not start', e);
    stage.textContent = 'Yaoki could not start. Close the app and open it again.';
    reveal();
  }
  try {
    document.fonts.load("800 16px 'M PLUS Rounded 1c'", '目標').then(function () { return document.fonts.load("500 16px 'M PLUS Rounded 1c'", 'Yaoki'); }).then(reveal, reveal);
  } catch (e) { reveal(); }

  /* ---------- offline copy ---------- */
  if ('serviceWorker' in navigator && !TEST && !HOSTED && (location.protocol === 'https:' || (LOCAL && query.has('sw')))) {
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      /* the very first install is not an update */
      if (hadController) {
        updateReady = true;
        if (performance.now() < 5000) restartIfUpdated(true);
      }
      hadController = true;
      if (own(navigator.serviceWorker.controller)) offline = 'yes';
    });
    offline = 'no';
    /* stored once this copy's own worker is running: a worker is running only once all the app's files are in its store.
       On a first visit the N1 app can be held by the main app's worker in the folder above, which stores none of them */
    navigator.serviceWorker.ready.then(function (reg) { if (own(reg.active) || own(navigator.serviceWorker.controller)) offline = 'yes'; }).catch(function () {});
    var register = function () {
      navigator.serviceWorker.register('./sw.js').then(function (reg) {
        /* look for a newer copy each time the app comes back to the front */
        document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') reg.update().catch(function () {}); });
      }).catch(function () {
        /* the browser refused (private browsing, for one): say nothing about offline use rather than promise it */
        if (offline === 'no') offline = 'never';
      });
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register);
  }
})();
