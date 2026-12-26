// The states each screen of the app is opened in by the checks that open screens one by one: screens-app.js (every screen of the
// app build, in each state its plan can put it in), desk-shots.js (the same at desktop window sizes) and desk-phone.js (the phone's
// rendering compared with an earlier build). Each entry: [screen, address, name, taps before the look]. The N1 app's states are
// made from the course itself, on 14 Oct 2026.
// usage: const states = require('./screen-states.js')(LEVEL)        (LEVEL 'N2' for the main app, 'N1' for the N1 app)
module.exports = function screenStates(LEVEL) {
  const enc = (o) => encodeURIComponent(JSON.stringify(o));
  // the main app: each screen in the state a learner meets it in on day 1 of a new plan (u01d1: the N2 course starts at its unit 1), plus the later states
  // the click-throughs pass quickly (content-sweep.js takes every day of the course through its states)
  const day1 = (p) => '&done=' + enc({ u01d1: p });
  let SCREENS = [
    ['Goal', ''],
    ['Main', ''],
    ['Main', day1({ g: 3, k: 1, r: 1 }), 'day-done'],
    ['Today', day1({ g: 1 }), 'taught'],
    ['Today', day1({ g: 3, k: 1, r: 1 }), 'day-done'],
    /* the day's spread part way: grammar taught but its exam-style questions next; grammar done and the kanji next; and the
       whole of day 1 done, stamped, opened as the current day (cur=u01d1, as marking it done would move on to day 2) */
    ['Today', day1({ g: 2 }) + '&cur=u01d1', 'exam-next'],
    ['Today', day1({ g: 3, ks: 1 }) + '&cur=u01d1', 'kanji-next'],
    ['Today', day1({ g: 3, k: 1, r: 1 }) + '&cur=u01d1', 'all-done'],
    ['Teach', ''],
    ['Compare', ''],
    ['Drill', ''],
    ['Exam', ''],
    /* the week test, which the Exam screen runs */
    ['Exam', '&set=test&cur=u03t', 'week-test'],
    ['Scene', ''],
    ['Scene', day1({ ks: 1 }), 'write'],
    ['Scene', day1({ ks: 1, kw: 1 }), 'question'],
    ['Reading', ''],
    /* real reading days: N2 week 3's reading, and N3's longest passage with a five-line question */
    ['Reading', '&cur=u03d4', 'u03d4'],
    ['Reading', '&level=N3&cur=n3u03d6', 'n3u03d6'],
    ['Listening', ''],
    /* real listening days: printed choices (N2), the gist (N3) and N5's utterances (発話表現) */
    ['Listening', '&cur=u03d3', 'u03d3'],
    ['Listening', '&level=N3&cur=n3u01d5', 'n3u01d5'],
    ['Listening', '&level=N5&cur=n5u01d1', 'n5u01d1'],
    ['WeekTest', ''],
    /* the week test's results: a score with a weak spot, and every answer right */
    ['WeekTest', '&cur=u03t&tests=' + enc({ u03t: { id: 'u03t', score: 17, of: 24, used: 1120, areas: { vocab: { right: 7, of: 8 }, grammar: { right: 4, of: 10 }, reading: { right: 6, of: 6 } } } }), 'result'],
    ['WeekTest', '&cur=u03t&tests=' + enc({ u03t: { id: 'u03t', score: 24, of: 24, used: 905, areas: { vocab: { right: 8, of: 8 }, grammar: { right: 10, of: 10 }, reading: { right: 6, of: 6 } } } }), 'perfect'],
    ['Notebook', ''],
    ['Review', ''],
    /* a review session with mistakes due: from a mock, the drills, the week test and the reading */
    ['Review', '&m=' + enc([{"src": "mock1", "wrong": "やしなって", "step": 1, "due": "2025-11-01"}, {"src": "u03d4.d1", "wrong": "あまり", "step": 0, "due": "2025-11-01"}, {"src": "u03d1.d5", "wrong": "3", "step": 2, "due": "2025-11-01"}, {"src": "u03t.19", "wrong": "本を整理するため", "step": 0, "due": "2025-10-31"}, {"src": "u03d5.r1", "wrong": "レジュメを作る", "step": 1, "due": "2025-11-01"}, {"src": "mock5", "wrong": "駅に着いたら、とっくに連絡してください。", "step": 0, "due": "2025-11-01"}, {"src": "u03d1.r1", "wrong": "工事はいつ始まるんですか。", "step": 0, "due": "2025-11-01"}, {"src": "mock9", "wrong": "在宅勤務で、働く時間が長くなった。", "step": 2, "due": "2025-11-01"}]), 'due'],
    ['Mock', ''],
    ['MockRun', ''],
    /* the N3, N4 and N5 mini mocks, whose reading questions are the longest */
    ['MockRun', '&level=N3', 'n3'],
    ['MockRun', '&level=N4', 'n4'],
    ['MockRun', '&level=N5', 'n5'],
    ['Readiness', ''],
  ];
  /* the kana course (かな): its goal, week path and day 1 of week 1 with its three lessons, part-way and done */
  const kana = (p) => '&level=KANA&plan=' + enc({ start: '2026-11-11', exam: null, pace: 'steady' }) + '&cur=kanau01d1' + (p ? '&done=' + enc({ kanau01d1: p }) : '');
  SCREENS.push(
    ['Goal', '&level=KANA', 'kana'],
    ['Main', kana(), 'kana'],
    ['Today', kana({ g: 1 }), 'kana-taught'],
    ['Today', kana({ g: 3, kk: 1, k: 1, rs: 1, r: 1 }), 'kana-day-done'],
    ['Kana', kana(), 'learn'],
    ['Kana', kana({ g: 1 }), 'practice'],
    ['Kana', kana({ g: 2 }), 'check'],
    ['KanaWrite', kana(), ''],
    ['KanaWords', kana(), 'read'],
    ['KanaWords', kana({ rs: 1 }), 'quiz'],
    ['Notebook', kana(), 'kana'],
    /* the Games tab (あそぶ), with Yaoki Speaking and Yaoki Reader below its games, for an N2 learner and a kana learner */
    ['Extras', ''],
    ['Extras', kana(), 'kana'],
  );
  /* the N2 full mocks: the Mock tab with mock 1 open (the plan started in September, so its week 6 test is past) and with
     both taken, a full mock's briefing, and its result (as main's screens-app.js has them) */
  const fullPlan = '&level=N2&plan=' + enc({ start: '2026-09-01', exam: '2027-07-04', pace: 'fit' });
  const fullDone = { a: { 1: 1, 2: 2, 3: 3, 72: 1, 88: 2 }, used: [6300, null], timeUp: [true], done: true, at: '2026-11-10' };
  SCREENS.push(
    ['Mock', fullPlan, 'full-open'],
    ['Mock', fullPlan + '&full=' + enc({ 1: fullDone, 2: fullDone }), 'full-taken'],
    ['MockRun', fullPlan + '&run=1', 'full-briefing'],
    ['MockFull', fullPlan + '&run=1&full=' + enc({ 1: fullDone }), 'full-result'],
  );
  /* the games: each at its start (N2 week 1, day 1, opened from Today), the kana match, the games tab with a week's marks,
     and the Readiness tab from week tests only (no listening yet) and from a full mock (as main's screens-app.js has them) */
  const game = (kind, lv, extra) => '&game=' + enc({ kind, level: lv || 'N2', unit: 1, day: 1, from: 'Today', seed: 5 }) + (extra || '');
  SCREENS.push(
    ['GameMatch', game('match'), ''],
    ['GameCatch', game('catch'), ''],
    ['GameBuild', game('build'), ''],
    ['GameParts', game('parts'), ''],
    ['GameMatch', kana() + game('match', 'KANA'), 'kana'],
    ['GameBuild', kana() + game('build', 'KANA'), 'kana'],
    ['Extras', '&play=' + enc({ u01: { match: { h: 1, n: 2 }, catch: { h: 0, n: 1 } } }), 'marks'],
    ['Readiness', '&tests=' + enc({ u01t: { id: 'u01t', score: 18, of: 24, areas: { vocab: { right: 8, of: 10 }, grammar: { right: 6, of: 8 }, reading: { right: 4, of: 6 } } } }), 'week-tests'],
    ['Readiness', fullPlan + '&full=' + enc({ 1: fullDone }), 'full-mock'],
  );

  if (LEVEL === 'N1') {
    const { course } = require('./level.js');
    const TODAY = '2026-10-14';
    const N = course(TODAY);
    /* entries: [screen, address, name, taps before the look] */
    const at = (d) => '&ykdate=' + d;
    const plan = (p, open) => { const q = JSON.parse(JSON.stringify(p)); if (open != null) q.open = open; return '&plan=' + enc(q); };
    /* a copy of a plan with one of its days changed */
    const tweak = (p, day, f) => { const q = JSON.parse(JSON.stringify(p)); f(q.days[day]); return q; };
    const demo = (day) => '&plan=demo&day=' + day + at(TODAY);
    const DEMO = N.demo();
    /* the sample plan with every day done (a review day of a new plan holds a reading and a listening item besides its
       mixed review, journey-1: all three done); a plan made today for each session; one re-planned after three missed
       days */
    const allDone = JSON.parse(JSON.stringify(DEMO));
    allDone.days.forEach((x) => { x.p = x.t === 1 ? { t: 1 } : x.t === 2 ? { v: 1, r: 1, l: 1 } : { g: 3, k: 1, r: 1, l: 1 }; });
    const sessions = N.sessions(TODAY);
    const fresh45 = N.make({ start: TODAY, exam: sessions[0].date, pace: 45 });
    const fresh60 = N.make({ start: TODAY, exam: sessions[1].date, pace: 60 });
    const replanned = N.replan(DEMO, { exam: DEMO.exam, pace: 45 });
    const emptyDay = replanned.days.findIndex((x) => N.empty(x));
    /* a day of kanji and words only, and a plan whose first days hold no grammar at all */
    const kanjiDay = fresh60.days.findIndex((x) => x.t === 0 && x.g < 0 && x.k.length);
    const noGrammar = JSON.parse(JSON.stringify(fresh60));
    noGrammar.days.slice(0, 6).forEach((x) => { x.g = -1; x.r = -1; x.l = -1; });
    const wordsOnly = JSON.parse(JSON.stringify(fresh60));
    wordsOnly.days[0].k = [];
    /* the first days of a new plan that hold the banks' longer reading and listening, by kind */
    const bankDay = (key, kind) => fresh60.days.findIndex((x, i) => { const v = N.view(fresh60, i); return v[key] && v[key].kind === kind; });
    const RD = { mid: bankDay('reading', 'mid'), info: bankDay('reading', 'info'), pair: bankDay('reading', 'pair') };
    const LD = { task: bankDay('listening', 'task'), point: bankDay('listening', 'point'), gist: bankDay('listening', 'gist') };
    /* a day with all twenty of a lesson's words */
    const twenty = JSON.parse(JSON.stringify(fresh60));
    twenty.days[0].w = N.words.map((x, wi) => (x.li === N.lessons.length - 1 ? wi : -1)).filter((wi) => wi >= 0);
    const nothing = JSON.parse(JSON.stringify(fresh60));
    nothing.days.forEach((x) => { if (x.t !== 1) { x.g = -1; x.r = -1; x.l = -1; x.k = []; x.w = []; } });
    /* the sample plan part way through a day, with a week test and a mock taken */
    const midDay = JSON.parse(JSON.stringify(DEMO));
    midDay.days[17].p = { g: 2, k: 1 };
    midDay.tests = { 1: { score: 18, of: 22, at: '2026-09-30' }, 2: { score: 11, of: 22, at: '2026-10-07' } };
    midDay.mocks = { 1: { score: 9, of: 12, at: '2026-10-09', by: { v: { score: 3, of: 4 }, g: { score: 2, of: 3 }, r: { score: 2, of: 2 }, l: { score: 2, of: 3 } }, a: {}, used: [480] } };
    /* mistakes of every kind, due today and later, and one cleared */
    const T = Date.parse(N.add(TODAY, -2) + 'T09:00:00Z');
    const lid = N.lessons[15].id;
    const marks = [
      { src: 'k.' + DEMO.days[16].k[0] + '.0', wrong: 'さんぷ', at: T },
      { src: 'w.' + DEMO.days[16].w[0], wrong: 'いくぶん', at: T - 1000 },
      { src: 'g.' + lid + '.d0', wrong: 'とあれば', at: T - 2000 },
      { src: 'g.' + lid + '.s', wrong: '順番が違う', at: T - 3000 },
      { src: 'g.' + lid + '.x2', wrong: '紹介された', at: T - 4000, step: 1, next: N.add(TODAY, 2) },
      { src: 'r.' + lid, wrong: '回り道には必ず発見がある', at: T - 5000 },
      { src: 'l.' + lid, wrong: '手伝ってくれて助かった', at: T - 6000 },
      { src: 'm1.9', wrong: 'Bは教えるべきでないとする', at: T - 7000 },
      { src: 'm1.10', wrong: '会議室を予約し直す', at: T - 8000, step: 2, next: N.add(TODAY, 6) },
      { src: 'm2.12', wrong: '無解答', at: T - 9000 },
      { src: 'g.' + N.lessons[3].id + '.x0', wrong: 'ものを', at: T - 10000, step: 3, cleared: N.add(TODAY, -1) },
      /* a bank word by its name, the banks' longer reading and listening, and the review of the earlier levels */
      { src: 'w.' + lid + '.17', wrong: N.plain(N.wordQ(N.wordIndex(lid, 17)).options[N.wordQ(N.wordIndex(lid, 17)).answer % 4]), at: T - 11000 },
      { src: 'r.' + lid + '.2', wrong: N.item('r.' + lid + '.2').short[N.item('r.' + lid + '.2').answer % 4], at: T - 12000 },
      { src: 'l.' + lid + '.2', wrong: N.item('l.' + lid + '.2').short[N.item('l.' + lid + '.2').answer % 4], at: T - 13000 },
      { src: 'x.n2.0', wrong: N.item('x.n2.0').options[N.item('x.n2.0').answer % 4], at: T - 14000 },
      { src: 'x.u03d1.e3', wrong: N.item('x.u03d1.e3').options[N.item('x.u03d1.e3').answer % 4], at: T - 15000 },
      { src: 'x.n3u01t.8', wrong: N.item('x.n3u01t.8').options[N.item('x.n3u01t.8').answer % 4], at: T - 16000 },
      { src: 'x.k.0.0', wrong: N.item('x.k.0.0').options[N.item('x.k.0.0').answer % 4], at: T - 17000, step: 1, next: N.add(TODAY, 2) },
    ];
    /* the writing practice: a day's kanji written already (wrote), and its words of two kanji or more too (words), to
       reach the states past the writing by their buttons */
    const KANJI = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3005]/;
    const dayWords = (p, i) => N.view(p, i).wi.map((wi) => N.plain(N.word(wi).w)).filter((w) => [...w].filter((c) => KANJI.test(c)).length >= 2);
    const wrote = (p, i, words) => '&wrote=' + encodeURIComponent(N.view(p, i).kanji.filter(Boolean).map((k) => k.c).join('')) + (words ? '&words=' + enc(dayWords(p, i)) : '');
    const mockDone = { id: 1, done: true, score: 9, of: 12, at: TODAY, a: { 1: 1, 2: 1, 3: 3, 4: 3, 5: 3, 6: 3, 7: 2, 8: 2, 9: 2, 10: 3, 11: 4, 12: 3 }, used: [520] };
    /* the games (SPEC 6 WPT): a round is asked for in the address (games.now) and played by its own test state
       (window.ykGame.state(): its phase, the options and the right ones), with the motion 20 times quicker. A 聞きかるた
       round opened by its address waits for a tap before it reads (the page has had no user activation): its board is
       tapped first, and きく if the read still waits */
    const games = (g) => '&games=' + enc(g);
    const now = (g, more) => games({ now: Object.assign({ g, mode: 'mix', set: '', day: '', stage: '', len: 0, from: 'Games' }, more || {}) });
    const round = (page) => page.evaluate(() => (window.ykGame ? window.ykGame.state() : null));
    const step = (label, fn) => Object.assign(fn, { label });
    const phase = (want) => step('phase ' + want, (page) => page.waitForFunction((w) => !!window.ykGame && window.ykGame.state().phase === w, want, { timeout: 10000, polling: 40 }));
    const live = step('an option to tap', (page) => page.waitForFunction(() => !!document.querySelector('[data-k="choice"]:not([disabled])'), null, { timeout: 10000, polling: 40 }));
    /* until a tap on an option counts: Round takes none in an item's first 350 ms (17.5 ms here), after ヒント or つづける,
       nor as karuta's cards wake (C3 K4); state().ready says when it does */
    const ready = step('a tap that counts', (page) => page.waitForFunction(() => !!window.ykGame && window.ykGame.state().ready === true && !!document.querySelector('[data-k="choice"]:not([disabled])'), null, { timeout: 10000, polling: 20 }));
    const tapIn = step('the karuta board tapped', async (page) => {
      await page.locator('[data-d="main"]').first().click({ timeout: 4000 });
      await page.waitForTimeout(300);
      if (await page.evaluate(() => { const b = document.querySelector('[data-k="play"]'); return !!b && !b.disabled && !document.querySelector('[data-k="choice"]:not([disabled])'); })) await page.locator('[data-k="play"]').first().click({ timeout: 4000 });
    });
    const wrongPick = step('a wrong option', async (page) => {
      await ready(page);
      const s = await round(page);
      const k = await page.evaluate((r) => [...document.querySelectorAll('[data-k="choice"]')].findIndex((b, j) => !b.disabled && r.indexOf(j) < 0), s.right);
      await page.locator('[data-k="choice"]').nth(k).click({ timeout: 4000 });
    });
    const allRight = step('every showing right', async (page) => {
      for (let n = 0; n < 40; n++) {
        const s = await round(page);
        if (s.phase === 'result') return;
        if (s.phase !== 'ask') { await page.waitForTimeout(60); continue; }
        await ready(page);
        await page.locator('[data-k="choice"]').nth(s.right[0]).click({ timeout: 4000 });
        await page.waitForFunction((p) => { const x = window.ykGame.state(); return x.phase !== 'ask' || x.i !== p.i || x.shows !== p.shows; }, s, { timeout: 8000, polling: 40 });
      }
    });
    /* a week test (or mixed review) answered to its result in the page: the questions of one type wrong (a weak area,
       journey-19: two or more of the type, under three in four right), the rest right */
    const runTest = (wrongType) => step('the test answered', async (page) => {
      const qs = await page.evaluate(() => {
        const N = window.ykN1;
        const s = window.ykShell.state();
        return N.testFor(s.plan, s.plan.open, s.mistakes).map((q) => {
          const keep = q.options.map((o, k) => ({ o, k: k + 1 })).filter((x) => x.o != null && x.o !== '');
          return { answer: keep.findIndex((x) => x.k === q.answer) + 1, n: keep.length, type: q.type, review: !!q.review };
        });
      });
      await page.locator('button:has-text("Start the test"), button:has-text("Start the review")').first().click({ timeout: 5000 });
      for (let n = 0; n < qs.length; n++) {
        const q = qs[n];
        await page.locator('button[aria-pressed]').nth(q.type === wrongType && !q.review ? q.answer % q.n : q.answer - 1).click({ timeout: 5000 });
        await page.locator(n === qs.length - 1 ? 'button:has-text("Finish")' : 'button:has-text("Next")').first().click({ timeout: 5000 });
      }
      await page.waitForFunction(() => document.querySelector('#yk-stage').innerText.includes('Correct answers'), null, { timeout: 5000 });
    });
    /* the phone offline, so a clip not stored yet cannot be fetched (CONTRACTS 6) */
    const offline = step('offline', (page) => page.context().setOffline(true));
    const notice = step('the offline notice', (page) => page.waitForFunction(() => /This recording is not on the phone yet/.test(document.querySelector('#yk-stage').textContent), null, { timeout: 5000 }));
    const AFTER = '2026-12-09';
    const twoEyes = { eyes: { two: AFTER, exam: DEMO.exam } };
    /* はなまる on the three days of week 3 done (the kanji recalled a day later, in Daruma's warm-up) */
    const hana = { hana: { [DEMO.days[14].d]: 1, [DEMO.days[15].d]: 1, [DEMO.days[16].d]: 1 } };
    const lid15 = N.lessons[15].id;
    /* the sample plan with week 3's six study days done, its test open: a run fills the week */
    const week3 = JSON.parse(JSON.stringify(DEMO));
    for (let i = 17; i < 20; i++) week3.days[i].p = { g: 3, k: 1, r: 1, l: 1 };
    /* a moment that plays once as the screen opens (Yaoki's speech bubble): looked at while it is there, so the screen is
       not left to settle first */
    const moment = (ms) => Object.assign(step('a moment', (page) => page.waitForTimeout(ms)), { moving: true });
    SCREENS = [
      ['Goal', at(TODAY), 'first'],
      ['Goal', at(TODAY), 'first-sheet', ['button[aria-haspopup="dialog"]']],
      ['Goal', at(TODAY), 'first-short', ['button:has-text("30分")', 'button:has-text("Paint the first eye")']],
      ['Goal', demo(17), 'replan'],
      ['Goal', demo(17), 'replan-july', ['button[aria-haspopup="dialog"]', '[role=dialog] button[aria-pressed] >> nth=1', '[role=dialog] button:has-text("Confirm")']],
      ['Main', demo(17), 'demo'],
      ['Main', demo(17), 'open-early', ['button[aria-label="Next week"]', 'button[aria-label$="locked. Open early"] >> nth=0']],
      /* the week test on its day (14 Oct) while days 4 to 6 of its week are not done: its node asks first, saying so, and
         offers day 4 first (p-day-3) */
      ['Main', demo(17), 'test-days-left', ['a[aria-label="Day 7 of week 3, week test, open. Days 4 to 6 not done yet"]']],
      ['Main', demo(17), 'menu', ['button[aria-label^="Level N1"]']],
      ['Main', demo(17), 'menu-start-over', ['button[aria-label^="Level N1"]', 'button:has-text("Start over")']],
      ['Main', at(TODAY) + plan(fresh45, 0), 'fresh'],
      ['Main', at('2026-12-01') + plan(allDone), 'all-done'],
      ['Main', at('2026-12-06') + plan(DEMO), 'exam-day'],
      ['Main', at('2026-12-09') + plan(DEMO), 'exam-over'],
      ['Main', at(TODAY) + plan(replanned), 'replanned'],
      /* the menu at its tallest: the time row, the backups and the note a backup leaves */
      ['Main', demo(17), 'menu-backup', ['button[aria-label^="Level N1"]', 'button:has-text("Save a backup")']],
      /* back after three days: Yaoki gets up with おかえり！ (M7); the はなまる on the days of the week (M5); after the
         exam, both eyes painted (M9) */
      ['Main', demo(17) + games({ last: N.add(TODAY, -3) }), 'welcome', [moment(1000)]],
      ['Main', demo(17) + games(hana), 'hana'],
      ['Main', at(AFTER) + plan(DEMO) + games(twoEyes), 'both-eyes'],
      ['Today', demo(17), 'study'],
      ['Today', at(TODAY) + plan(midDay, 17), 'mid-day'],
      ['Today', demo(16), 'done'],
      /* mistakes due: on a day still open, and on a day done */
      ['Today', demo(17) + '&m=' + enc(marks), 'mistakes-due'],
      ['Today', demo(16) + '&m=' + enc(marks), 'done-mistakes-due'],
      ['Today', demo(20), 'week-test'],
      ['Today', at(TODAY) + plan(midDay, 13), 'week-test-done'],
      ['Today', demo(56), 'review-early'],
      ['Today', at('2026-11-20') + plan(DEMO, 57) + '&m=' + enc(marks), 'review-due'],
      ['Today', at(TODAY) + plan(replanned, emptyDay), 'empty'],
      ['Today', at(TODAY) + plan(fresh60, kanjiDay), 'kanji-day'],
      ['Today', at(TODAY) + plan(fresh60, RD.mid), 'bank-' + RD.mid],
      ['Today', at(TODAY) + plan(fresh60, RD.info), 'bank-' + RD.info],
      ['Today', at(TODAY) + plan(fresh60, RD.pair), 'bank-' + RD.pair],
      /* days the list above does not reach: one part and nothing to lead (the kanji day without its reading and listening), the
         grammar done and a row next, a done review day with mistakes due (two ways on), and the course's longest title */
      ['Today', at(TODAY) + plan(tweak(fresh60, kanjiDay, (x) => { x.r = -1; x.l = -1; }), kanjiDay), 'one-part'],
      ['Today', at(TODAY) + plan(tweak(fresh60, 1, (x) => { x.p = { g: 3 }; }), 1), 'grammar-done'],
      ['Today', at('2026-11-20') + plan(tweak(DEMO, 57, (x) => { x.p = { v: 1 }; }), 57) + '&m=' + enc(marks), 'review-done-due'],
      ['Today', at(TODAY) + plan(tweak(fresh60, 1, (x) => { x.g = 19; }), 1), 'long-title'],
      ['Teach', demo(17), 'demo'],
      ['Teach', demo(17), 'page-3', ['button:has-text("Next")', 'button:has-text("Next")']],
      ['Teach', at(TODAY) + plan(noGrammar, 2), 'none'],
      ['Teach', at(TODAY) + plan(fresh60, kanjiDay), 'earlier-lesson'],
      ['Compare', demo(17), 'demo'],
      ['Compare', at(TODAY) + plan(noGrammar, 2), 'none'],
      ['Drill', demo(17), 'demo'],
      ['Drill', at(TODAY) + plan(noGrammar, 2), 'none'],
      ['Star', demo(17), 'demo'],
      ['Star', at(TODAY) + plan(noGrammar, 2), 'none'],
      ['Exam', demo(17), 'demo'],
      ['Exam', at(TODAY) + plan(noGrammar, 2), 'none'],
      ['Scene', demo(17), 'kanji'],
      ['Scene', demo(17), 'kanji-sheet', ['[role=list] button >> nth=0']],
      /* a day of thirteen kanji (14 of the sample plan's 48 kanji days), whose grid is a row longer */
      ['Scene', demo(3), 'kanji13'],
      ['Scene', demo(17) + wrote(DEMO, 17), 'kanji-written'],
      ['Scene', demo(17) + wrote(DEMO, 17), 'kanji-sheet-written', ['[role=list] button >> nth=0']],
      ['Scene', demo(17) + wrote(DEMO, 17, true), 'words', ['button:has-text("Next: words")']],
      ['Scene', demo(17) + wrote(DEMO, 17), 'write-words', ['button:has-text("Next: words")', 'button:has-text("Next: write the words")']],
      ['Scene', demo(17) + wrote(DEMO, 17, true), 'quiz', ['button:has-text("Next: words")', 'button:has-text("Next: the quiz")']],
      ['Scene', at(TODAY) + plan(wordsOnly, 0), 'words-only'],
      ['Scene', at(TODAY) + plan(twenty, 0) + wrote(twenty, 0, true), 'twenty-words', ['button:has-text("Next: words")']],
      ['Scene', at(TODAY) + plan(fresh60, kanjiDay), 'kanji-day'],
      ['Scene', demo(20), 'none-test-day'],
      ['Reading', demo(17), 'demo'],
      ['Reading', demo(20), 'none'],
      ['Reading', at(TODAY) + plan(fresh60, RD.mid), 'mid'],
      ['Reading', at(TODAY) + plan(fresh60, RD.mid), 'mid-checked', ['button[aria-pressed] >> nth=0', 'button:has-text("Check")']],
      ['Reading', at(TODAY) + plan(fresh60, RD.info), 'info'],
      ['Reading', at(TODAY) + plan(fresh60, RD.info), 'info-checked', ['button[aria-pressed] >> nth=0', 'button:has-text("Check")']],
      ['Reading', at(TODAY) + plan(fresh60, RD.pair), 'pair'],
      ['Reading', at(TODAY) + plan(fresh60, RD.pair), 'pair-checked', ['button[aria-pressed] >> nth=0', 'button:has-text("Check")']],
      ['Listening', demo(17), 'demo'],
      ['Listening', demo(20), 'none'],
      ['Listening', at(TODAY) + plan(fresh60, LD.task), 'task'],
      ['Listening', at(TODAY) + plan(fresh60, LD.point), 'point'],
      ['Listening', at(TODAY) + plan(fresh60, LD.gist), 'gist'],
      /* days 4 to 6 not done: the intro's 未習 note (p-day-3) */
      ['WeekTest', demo(20), 'test'],
      ['WeekTest', at(TODAY) + plan(midDay, 13), 'test-again'],
      ['WeekTest', demo(56), 'review'],
      ['WeekTest', demo(62), 'mixed-test'],
      ['WeekTest', at(TODAY) + plan(nothing, 6), 'none'],
      /* the clock's setting (a11y-10): 1.5 times the time, and no clock */
      ['WeekTest', demo(20) + '&prefs=' + enc({ time: 1.5 }), 'time-1.5'],
      ['WeekTest', demo(20) + '&prefs=' + enc({ time: 1.5 }), 'time-1.5-q1', ['button:has-text("Start the test")']],
      ['WeekTest', demo(20) + '&prefs=' + enc({ time: 0 }), 'no-clock'],
      ['WeekTest', demo(20) + '&prefs=' + enc({ time: 0 }), 'no-clock-q1', ['button:has-text("Start the test")']],
      /* the kanji readings all wrong: a weak area, with its game's link (M11); the run fills week 3, and its button opens
         Main on the full week (M8) */
      ['WeekTest', at(TODAY) + plan(week3, 20), 'weak', [runTest('漢字読み')]],
      /* every answer right: the はなまる round the stamp (M10) */
      ['WeekTest', at(TODAY) + plan(week3, 20), 'all-right', [runTest('')]],
      ['WeekTest', at(TODAY) + plan(week3, 20), 'filled-then-Main', [runTest('漢字読み'), 'a[href="Main.dc.html"][data-press] >> nth=-1', moment(900)]],
      /* days 4 to 6 not done, the kanji readings all wrong: the misses on what is not taught yet marked 未習 and kept out
         of the notebook, the saved line saying both (p-day-3) */
      ['WeekTest', demo(20), 'days-left-result', [runTest('漢字読み')]],
      ['Notebook', demo(17), 'empty'],
      ['Notebook', demo(17) + '&m=' + enc(marks), 'entries'],
      ['Notebook', demo(17) + '&m=' + enc(marks), 'cleared-open', ['button[aria-expanded]:has-text("Cleared")']],
      ['Notebook', demo(17) + '&m=' + enc(marks) + '&rev=' + enc({ at: Date.parse(TODAY + 'T08:00:00Z'), right: 5, of: 7 }), 'reviewed'],
      ['Review', demo(17), 'none'],
      ['Review', demo(17) + '&m=' + enc(marks), 'first'],
      /* a listening clip not on the phone, offline: the notice and Retry (CONTRACTS 6) */
      ['Review', demo(17) + '&m=' + enc([{ src: 'l.' + lid15, wrong: '手伝ってくれて助かった', at: T }]), 'offline', [offline, 'button[aria-label^="Play"]', notice]],
      ['Mock', demo(17), 'demo'],
      ['Mock', demo(17) + '&mock=' + enc(mockDone), 'taken'],
      ['Mock', at(TODAY) + plan(midDay, 17) + '&mock=' + enc({ ...mockDone, id: 2, a: {}, score: 4 }), 'two-taken'],
      ['MockRun', demo(17), 'briefing'],
      ['MockRun', demo(17) + '&mock=' + enc(mockDone), 'result'],
      ['MockRun', demo(17) + '&mock=' + enc(mockDone), 'answers', ['button:has-text("Answers and reasons")']],
      ['Readiness', demo(17), 'demo'],
      ['Readiness', at(TODAY) + plan(midDay, 17) + '&m=' + enc(marks), 'results'],
      ['Readiness', at(TODAY) + plan(fresh45, 0), 'fresh'],
      ['Readiness', at('2026-12-09') + plan(allDone), 'exam-over'],
      /* the games' hub: the sample plan, a fresh plan (karuta and 貝あわせ not open yet), the start sheet at its tallest
         (karuta's stages, the modes, a set, the lengths) and the settings */
      ['Games', demo(17), 'demo'],
      ['Games', at(TODAY) + plan(fresh45, 0), 'fresh'],
      ['Games', demo(17), 'start-sheet', ['[data-yk-tile="karuta"]', '[data-yk-chip="mode-set"]']],
      ['Games', demo(17), 'settings', ['[data-yk-open="settings"]']],
      /* 飛び石 Unit 1 holds six sentences: its chips say 3, 5 and 6 "of 8" (p-hi-4); Unit 5 not open yet: closed, with its
         need line after the lock and はじめる off (p-hi-3, p-hi-9) */
      ['Games', demo(17), 'ishi-chips', ['[data-yk-tile="ishi"]', '[data-yk-chip="mode-set"]']],
      ['Games', demo(17), 'ishi-closed-set', ['[data-yk-tile="ishi"]', '[data-yk-chip="mode-set"]', '[data-yk-step="next"]', '[data-yk-step="next"]', '[data-yk-step="next"]', '[data-yk-step="next"]']],
      /* a round of each game at its first question; Daruma at a miss's feedback and at its result; karuta's replies */
      ['Round', demo(17) + now('daruma'), 'daruma-ask', [phase('ask')]],
      ['Round', demo(17) + now('daruma', { len: 5 }), 'daruma-fb', [phase('ask'), wrongPick, phase('fb')]],
      ['Round', demo(17) + now('daruma', { len: 5 }), 'daruma-result', [phase('ask'), allRight, phase('result')]],
      ['Round', demo(17) + now('hanko'), 'hanko-ask', [phase('ask')]],
      ['Round', demo(17) + now('ishi'), 'ishi-ask', [phase('ask')]],
      ['Round', demo(17) + now('karuta'), 'karuta-ask', [phase('ask'), tapIn, live]],
      ['Round', demo(17) + now('karuta', { stage: 'reply' }), 'karuta-reply', [phase('ask'), tapIn, live]],
      ['Round', demo(17) + now('kai'), 'kai-ask', [phase('ask')]],
      /* ✕ mid-round: the quit sheet, modal (C3 K7) */
      ['Round', demo(17) + now('daruma', { len: 5 }), 'quit-sheet', [phase('ask'), '[data-d="bar"] button[data-k="close"]']],
      /* the second eye, after the exam: asked; passed before (both eyes, the hanko); not this time (the fall) */
      ['Eyes', at(AFTER) + plan(DEMO), 'ask'],
      ['Eyes', at(AFTER) + plan(DEMO) + games(twoEyes), 'pass-done'],
      ['Eyes', at(AFTER) + plan(DEMO), 'fail', ['[data-yk-fail]']],
      /* passed: both eyes painted, the 合格 hanko, and what comes next (次の目標 Next goal, もどる Back) */
      ['Eyes', at(AFTER) + plan(DEMO), 'pass', ['[data-yk-pass]']],
    ];
  }
  return SCREENS;
};
