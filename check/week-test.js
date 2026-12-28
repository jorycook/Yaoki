// The week tests and the exam-style steps, and quick double taps. Every question can be read, answered and left with a
// finger: つぎへ is in view and every choice can be scrolled to, on each question of every week test and exam-style step
// of the five levels. A test counts once it is finished, however its answers are left, and can be taken again when its
// time ran out with the app put aside. The second tap of a double tap never presses what replaced the first.
// usage: bash run-app.sh week-test.js      (about a minute; SHOTS=1 keeps screenshots in check/out/week-*.png)
const path = require('path');
const { chromium } = require('playwright');
const { inspect, out } = require('./rt-check.js');
const { DEC, doneDays, save, opener } = require('./learner.js');

const BASE = 'http://localhost:' + (process.env.PORT || '8765') + '/';
let fails = 0;
const ok = (c, m) => { if (!c) { fails += 1; console.log('  FAIL: ' + m); } };
const J = JSON.stringify;
const NEXT = { ...DEC, exam: '2027-07-04' };
const TODAY = '2026-12-22';

(async () => {
  const browser = await chromium.launch();
  const logs = [];
  const { open, again, text, tap, saved, tapTwice } = opener(browser, BASE, logs);
  const look = async (page, name) => {
    await page.waitForTimeout(300);
    const r = await inspect(page);
    ok(!r.issues.length && !r.unresolved, name + ': ' + J(r.issues.slice(0, 4)) + ' unresolved ' + r.unresolved);
    if (process.env.SHOTS) await page.screenshot({ path: path.join(out, 'week-' + name + '.png') });
  };
  const part = (name, fn) => fn().catch((e) => { fails += 1; console.log('  CRASH ' + name + ': ' + String(e.message).slice(0, 300)); });
  /* the questions of a test or an exam-style step answered with its first choice each, up to the last one's button */
  const answerAll = (page, n) => page.evaluate(async (count) => {
    const stage = document.getElementById('yk-stage'); const wait = () => new Promise((go) => setTimeout(go, 20));
    for (let i = 0; i < count; i++) {
      stage.querySelector('button[aria-pressed]').click(); await wait();
      if (i < count - 1) { [...stage.querySelectorAll('button')].pop().click(); await wait(); }
    }
  }, n);
  const FINISH = 'button:has-text("おわる")';
  const N5 = (n, o) => save({ level: 'N5', plan: NEXT, ...doneDays(n, 'n5'), ...o });

  /* ---------- 1. every question of every week test and exam-style step ---------- */
  const every = (levels) => part('every question, ' + levels, async () => {
    const page = await open(TODAY);
    const r = await page.evaluate(async (lvs) => {
      const C = window.ykCourse; C.needSound = () => {};
      const stage = document.getElementById('yk-stage'); const wait = () => new Promise((go) => setTimeout(go, 0));
      const still = document.createElement('style'); still.textContent = '*{animation:none!important;transition:none!important}'; document.head.appendChild(still);
      const box = (e) => e.getBoundingClientRect();
      const shows = (e) => { const b = box(e); const at = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return b.top >= 0 && b.bottom <= 844 - 20 && !!at && (at === e || e.contains(at)); };
      const scroller = (e) => { for (let p = e.parentElement; p && p !== stage; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p; return null; };
      const bad = []; let n = 0; let long = 0; let cut = 0;
      for (const lv of lvs) {
        C.setLevel(lv);
        const sets = C.sessions().map((s) => (s.kind === 'test' ? { id: s.id, set: 'test', list: C.unit(s.unit).test } : { id: s.id, set: 'day', list: ((C.day(s.id) || {}).grammar || {}).exam || [] })).filter((s) => s.list.length);
        for (const { id, set, list } of sets) {
          C.setLevel(lv);
          const state = Object.assign(C.fresh(), { started: true, level: lv, plan: { start: '2026-12-01', exam: null, pace: 'steady' }, cur: id, set, screen: 'Exam' });
          window.preact.render(null, stage);
          window.YK.mount('Exam', { app: C.view(state), go() {}, save() {}, miss() {} }, stage);
          await wait(); await wait();
          for (let i = 0; i < list.length; i++) {
            n += 1;
            const say = (t) => bad.push(id + (set === 'day' ? ' exam-style' : '') + ', question ' + (i + 1) + ': ' + t);
            const all = [...stage.querySelectorAll('button')]; const next = all.pop(); const choices = all.filter((b) => b.hasAttribute('aria-pressed'));
            if (choices.length !== (list[i].options || list[i].tiles).length) say(choices.length + ' choices');
            if (!shows(next) || box(next).height < 44) say('its button is at ' + Math.round(box(next).top) + ' to ' + Math.round(box(next).bottom));
            choices.forEach((c, k) => { const b = box(c); const w = box(c.lastElementChild); if (w.top < b.top || w.bottom > b.bottom - 2 || w.right > b.right - 4) say('choice ' + (k + 1) + ' is larger than its box'); });
            /* a passage longer than its box ends in the middle of a line, so that it is seen to go on */
            const text = stage.querySelector('[data-yk-passage]');
            if (text && text.scrollHeight - text.clientHeight > 4) {
              const cs = getComputedStyle(text); const seen = ((text.clientHeight - parseFloat(cs.paddingTop)) / parseFloat(cs.lineHeight)) % 1; cut += 1;
              if (!(seen > 0.25 && seen < 0.7)) say('its passage goes on, and its box ends between two lines (' + seen.toFixed(2) + ')');
            }
            const list2 = scroller(choices[0]);
            if (list2 && list2.scrollTop) say('it does not start at its top');
            /* what is not in view can be scrolled to, and the screen says that there is more */
            const under = list2 ? box(choices[choices.length - 1]).bottom - box(list2).bottom : -99; if (under > 0) long += 1;
            const cue = /More below/.test(stage.textContent);
            /* the foot of the list, 32 px, says it; up to 12 px of the last choice's edge may lie under it */
            if (under > -20 && !cue) say('nothing says that more choices are below');
            if (under <= -32 && cue) say('says that there is more below, and there is not');
            if (list2) { list2.scrollTop = 9999; await wait(); }
            choices.slice(-2).forEach((c) => { if (!shows(c)) say('a choice stays out of reach, at ' + Math.round(box(c).top) + ' to ' + Math.round(box(c).bottom)); });
            choices[choices.length - 1].click(); await wait(); await wait();
            if (i < list.length - 1) { [...stage.querySelectorAll('button')].pop().click(); await wait(); await wait(); }
          }
        }
      }
      return { n, long, cut, bad };
    }, levels);
    ok(r.n > 200 && !r.bad.length, levels + ': ' + r.bad.length + ' faults in ' + r.n + ' questions, such as ' + J(r.bad.slice(0, 6)));
    ok(levels[0] === 'KANA' || (r.long > 20 && r.cut > 20), levels + ': the long questions were seen, got ' + r.long + ', ' + r.cut + ' with a passage longer than its box');
    await page.context().close();
  });

  await Promise.all([
    every(['KANA', 'N5', 'N4']), every(['N3']), every(['N2']),

    /* ---------- 2. the longest kind, with a finger ---------- */
    part('with a finger', async () => {
      const page = await open(TODAY, null, { query: 'yktest&screen=Exam&set=test&level=N4&cur=n4u01t', phone: true });
      const n = await page.evaluate(() => window.ykCourse.unit(1).test.length);
      await answerAll(page, n - 1);
      await page.evaluate(() => { [...document.querySelectorAll('#yk-stage button')].pop().click(); });
      await page.waitForTimeout(300);
      await look(page, 'long-question');
      const cdp = await page.context().newCDPSession(page);
      const last = page.locator('button[aria-pressed]').nth(3);
      const was = (await last.boundingBox()).y;
      const swipe = async (y, to) => {
        const touch = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: 195, y: at }] : [] });
        await touch('touchStart', y);
        for (let k = 1; k <= 12; k++) { await touch('touchMove', y + ((to - y) * k) / 12); await page.waitForTimeout(16); }
        await touch('touchEnd');
        await page.waitForTimeout(600);
      };
      /* from the passage, which scrolls to its own end first, then the question; and from the question */
      const text1 = page.locator('[data-yk-passage]');
      await swipe(440, 240);
      const end = await text1.evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop);
      await swipe(440, 240);
      const half = (await last.boundingBox()).y;
      ok(end < 2 && half < was - 60, 'a finger on the passage scrolls it to its end, then the question, from ' + Math.round(was) + ' to ' + Math.round(half));
      await swipe(640, 300);
      const b = await last.boundingBox();
      ok(b.y + b.height < 760, 'a finger on the question brings the last choice into view, at ' + Math.round(b.y));
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      await page.waitForTimeout(400);
      ok((await last.getAttribute('aria-pressed')) === 'true', 'and picks its last choice');
      await look(page, 'long-question-end');
      const f = await page.locator(FINISH).boundingBox();
      await page.touchscreen.tap(f.x + f.width / 2, f.y + f.height / 2);
      await page.waitForTimeout(500);
      ok((await text(page)).includes('Week test done'), 'and finishes the test, got: ' + (await text(page)).slice(0, 160));
      await page.context().close();
    }),

    /* in the mock too the question after a long one starts at its top, whatever the one before was scrolled to */
    part('the mock', async () => {
      const page = await open(TODAY, save({ ...doneDays(44), plan: NEXT }));
      await tap(page, 'nav a:has-text("Mock exam")', 600);
      await page.evaluate(() => { [...document.querySelectorAll('#yk-stage a, #yk-stage button')].filter((e) => /はじめる/.test(e.textContent))[1].click(); });
      await page.waitForTimeout(700);
      await tap(page, 'button:has-text("Start section 1")', 700);
      const r = await page.evaluate(async () => {
        const stage = document.getElementById('yk-stage'); const wait = () => new Promise((go) => setTimeout(go, 25));
        const low = []; let n = 0; let long = 0;
        for (;;) {
          const list = stage.querySelector('[data-paper-scroll]'); const next = [...stage.querySelectorAll('button')].pop();
          if (!list || !next) break;
          n += 1; if (list.scrollTop) low.push(n);
          if (list.scrollHeight - list.clientHeight > 60) long += 1;
          list.scrollTop = 9999; await wait();
          if (!/Next/.test(next.textContent)) break;
          next.click(); await wait();
        }
        return { n, long, low };
      });
      ok(r.n > 60 && r.long > 10 && !r.low.length, 'full mock 1, section 1: every question starts at its top, got ' + J(r));
      await page.context().close();
    }),

    /* ---------- 3. the time runs out ---------- */
    part('put aside', async () => {
      const page = await open(TODAY, N5(6));
      const later = (min) => page.evaluate((m) => { const real = Date.now; Date.now = () => real() + m * 60e3; }, min).then(() => page.waitForTimeout(500));
      const take = async () => { await tap(page, 'a[aria-label^="Day 7, week test"]', 700); await tap(page, 'a:has-text("Start")', 600); };
      await take();
      await tap(page, 'button[aria-pressed]', 100);
      await later(25);
      let t = await text(page);
      ok(t.includes('Time is up') && t.includes('The time ran out while the app was put aside. Tap Next to count this result, or the ✕ to take the test again later.') && !t.includes('saved to your notebook'), 'put aside past its time, the test asks, got: ' + t.slice(0, 200) + ' … ' + t.slice(-260));
      await look(page, 'put-aside');
      let s = await saved(page);
      ok(!s.tests.n5u01t && !s.mistakes.length, 'and nothing is kept of it yet, got ' + J([s.tests, s.mistakes.length]));
      await tap(page, 'a[aria-label="Leave the week test"]', 700);
      ok((await text(page)).includes('Today is the week test. Tap 試.'), 'the ✕ leaves it open, got: ' + (await text(page)).slice(0, 360));
      await take();
      t = await text(page);
      ok(/(20:00|19:5\d)/.test(t) && !t.includes('Time is up'), 'and it can be taken again from the start, got: ' + t.slice(0, 160));
      /* a tap on its way to the question's つぎへ as the answers come up in its place does not count them */
      await tap(page, 'button[aria-pressed]', 100);
      const at = await page.locator('#yk-stage button').last().boundingBox();
      await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 25 * 60e3; });
      await page.waitForFunction(() => /Time is up/.test(document.getElementById('yk-stage').textContent), null, { timeout: 5000 });
      await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
      await page.waitForTimeout(800);
      ok((await text(page)).includes('Time is up') && !(await saved(page)).tests.n5u01t, 'a tap already on its way leaves the answers up and the test open, got: ' + (await text(page)).slice(0, 160));
      await tap(page, 'a:has-text("Next")', 700);
      s = await saved(page);
      ok(s.tests.n5u01t && s.tests.n5u01t.score === 0 && s.tests.n5u01t.of === 24 && s.mistakes.length === 24 && /正解数 Correct answers0\/ 24/.test(await text(page)), 'つぎへ counts it, got ' + J([s.tests, s.mistakes.length]) + ' ' + (await text(page)).slice(0, 160));
      await page.context().close();
      // the time running out before the learner's eyes counts at once (an exam-style step: 2:30)
      const seen = await open(TODAY, N5(0, { done: { n5u01d1: { g: 2 } } }), {});
      await tap(seen, 'a[aria-label^="Day 1, today"]', 600);
      await tap(seen, 'a:has-text("Start exam-style")', 600);
      await seen.evaluate(async () => {
        const real = Date.now; let plus = 0; Date.now = () => real() + plus;
        const clock = () => (document.getElementById('yk-stage').textContent.match(/\d:\d\d/) || [''])[0];
        for (let k = 0; k < 60 && !/Time is up/.test(document.getElementById('yk-stage').textContent); k++) { const was = clock(); plus += 3000; for (let j = 0; j < 60 && clock() === was; j++) await new Promise((go) => setTimeout(go, 20)); }
      });
      t = await text(seen);
      s = await saved(seen);
      ok(t.includes('Time is up') && !t.includes('put aside') && s.done.n5u01d1.g === 3, 'the time running out on the screen counts at once, got ' + J(s.done) + ' ' + t.slice(0, 200));
      await seen.context().close();
    }),

    /* ---------- 4. the answers left by the ✕; a test taken early ---------- */
    part('left by the ✕', async () => {
      const page = await open(TODAY, N5(0, { done: { n5u01d1: { g: 2, k: 1, r: 1 } } }));
      await tap(page, 'a[aria-label^="Day 1, today"]', 600);
      await tap(page, 'a:has-text("Start exam-style")', 600);
      await answerAll(page, 3);
      await tap(page, FINISH, 400);
      ok((await saved(page)).done.n5u01d1.g === 3, 'an exam-style step counts as soon as it is finished, got ' + J((await saved(page)).done));
      await tap(page, 'a[aria-label="Leave the exam-style step"]', 700);
      ok((await page.locator('[aria-label="Lesson done"]').count()) === 3, 'left by the ✕, the day has its three parts done');
      await page.context().close();
      const kana = await open(TODAY, save({ level: 'KANA', plan: { start: TODAY, exam: null, pace: 'steady', minutes: 30 }, done: { kanau01d1: { g: 2 } } }));
      await tap(kana, 'a[aria-label^="Day 1, today"]', 600);
      await tap(kana, 'a:has-text("Start the check")', 600);
      await answerAll(kana, 5);
      await tap(kana, 'button:has-text("See the results")', 400);
      ok((await saved(kana)).done.kanau01d1.g === 3, 'the kana check counts as soon as its last answer is given, got ' + J((await saved(kana)).done));
      await tap(kana, 'a[aria-label="Close lesson"]', 700);
      ok((await kana.locator('[aria-label="Lesson done"]').count()) === 1, 'and left by the ✕ it is stamped');
      await kana.context().close();
      const early = await open(TODAY, N5(1));
      await tap(early, 'a[aria-label^="Day 7, week test"]', 700);
      await tap(early, 'a:has-text("Start")', 600);
      await answerAll(early, 24);
      await tap(early, FINISH, 400);
      await tap(early, 'a:has-text("Next")', 700);
      let t = await text(early);
      ok(t.includes('スタンプカード Week 1: 2 of 7') && !t.includes('スタンプカード完成') && !t.includes('On to week') && t.includes('もどる Back'), 'a week test taken early says how many days are stamped, and goes back, got: ' + t);
      await look(early, 'early');
      await tap(early, 'a:has-text("もどる")', 700);
      t = await text(early);
      ok(t.includes('第1週') && (await early.locator('a[aria-label^="Day 2, "]').count()) === 1 && (await early.locator('[role="img"][aria-label="Stamp card: 1 of 6 days stamped, day 2 is next, week test done"]').count()) === 1, 'to its own week, day 2 next, got: ' + t.slice(0, 260) + ' ' + J(await early.locator('[role="img"][aria-label^="Stamp card"]').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')))));
      await early.context().close();
    }),

    /* ---------- 5. double taps: what the first one brings up stays ---------- */
    part('double taps', async () => {
      const on = async (query, then) => { const page = await open(TODAY, null, { query: 'yktest&' + query }); await then(page); await page.context().close(); };
      const showing = async (page, what, want) => { const t = await text(page); ok(t.includes(want), what + ': a second tap leaves "' + want + '" up, got: ' + t.slice(0, 200)); };
      await Promise.all([
        on('screen=Exam&set=test&level=N5&cur=n5u01t', async (page) => { await answerAll(page, 24); await tapTwice(page, FINISH); await showing(page, 'おわる in a week test', 'Week test done'); }),
        on('screen=Exam&level=N5&cur=n5u01d1', async (page) => { await answerAll(page, 3); await tapTwice(page, FINISH); await showing(page, 'おわる in an exam-style step', 'あなたの答え'); }),
        on('screen=Drill&level=N5&cur=n5u01d1', async (page) => { await tap(page, 'button[aria-pressed]', 200); await tapTwice(page, 'button:has-text("こたえる")'); await showing(page, 'こたえる in the drill', '解説'); }),
        on('screen=Reading&level=N5&cur=n5u01d6', async (page) => { await tap(page, 'button[aria-pressed]', 200); await tapTwice(page, 'button:has-text("こたえる")'); await showing(page, 'こたえる in the reading', '解説'); }),
        on('screen=Teach&level=N5&cur=n5u01d1', async (page) => { const form = await page.evaluate(() => window.ykCourse.day('n5u01d1').grammar.points[1].form); await tapTwice(page, 'a:has-text("Next: ")'); ok((await page.locator('#yk-stage h1').first().innerText()).replace(/\s/g, '').includes(form.replace(/\s/g, '')), 'つぎへ in a lesson: a second tap does not pass the second form over, got ' + (await page.locator('#yk-stage h1').first().innerText())); }),
        // a button that says the same, and has been pressed, or leads somewhere else since: the first tap stands
        on('screen=MockRun&level=N5', async (page) => {
          await tap(page, 'button:has-text("Start section 1")', 600);
          const at = async () => ((await text(page)).match(/(\d+) \/ 9/) || [])[1];
          const marked = () => page.locator('button[aria-pressed="true"]:not(:has-text("見直す"))').count();
          await tapTwice(page, 'button[aria-pressed] >> nth=1');
          ok((await marked()) === 1, 'an answer of the mock tapped twice stays marked');
          await tapTwice(page, 'button:has-text("見直す")');
          ok((await page.locator('button:has-text("見直す")').getAttribute('aria-pressed')) === 'true', 'the flag tapped twice stays up');
          await tapTwice(page, 'button:has-text("つぎへ")');
          ok((await at()) === '2', 'つぎへ on the mock\'s paper tapped twice goes one question on, got ' + (await at()));
          await tap(page, 'button:has-text("つぎへ")');
          await tapTwice(page, 'button:has-text("まえへ")');
          ok((await at()) === '2', 'and まえへ one back, got ' + (await at()));
          await tap(page, 'button:has-text("まえへ")');
          ok((await at()) === '1' && (await marked()) === 1, 'the answer is still there');
          await tap(page, 'button[aria-pressed] >> nth=1');
          ok((await marked()) === 0, 'and a tap of its own, later, rubs it out');
        }),
        on('screen=Teach&level=N5&cur=n5u01d1', async (page) => {
          const n = await page.evaluate(() => { const x = window.ykCourse.day('n5u01d1').grammar.points[0].examples.map((e) => window.ykCourse.plain(e.ja).length); return x.indexOf(Math.max(...x)) + 1; });
          const play = 'button[aria-label="Play example ' + n + '"]';
          await tapTwice(page, play);
          ok((await page.locator(play).getAttribute('aria-pressed')) === 'true', 'an example tapped twice plays on');
          await tap(page, play, 100);
          ok((await page.locator(play).getAttribute('aria-pressed')) === 'false', 'and a tap of its own, later, stops it');
        }),
        // a tile placed on a second row moves the others down, and another one under the finger
        on('screen=Drill&level=N5&cur=n5u04d5', async (page) => {
          await page.evaluate(async () => {
            const stage = document.getElementById('yk-stage'); const wait = () => new Promise((go) => setTimeout(go, 20)); const C = window.ykCourse;
            const press = (re) => [...stage.querySelectorAll('a,button')].filter((b) => re.test(b.textContent)).pop().click();
            for (const it of C.day('n5u04d5').grammar.drill.slice(0, 5)) {
              if (it.kind === 'star') for (const t of it.tiles) { stage.querySelector('button[aria-label="' + C.plain(t) + '"]').click(); await wait(); } else stage.querySelector('button[aria-pressed]').click();
              await wait(); press(/こたえる/); await wait(); press(/つぎへ/); await wait();
            }
          });
          await page.waitForTimeout(400);
          await tapTwice(page, 'button[aria-label="たいです"]');
          const placed = await page.locator('button[aria-label$="Tap to take it back"]').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')));
          ok(placed.length === 1 && placed[0].includes('たいです'), 'a tile tapped twice is placed alone, got ' + J(placed));
        }),
      ]);
      // a card that falls is the same card: the finger that just missed it catches it with a second tap at the same place
      const falling = await open(TODAY, N5(4));
      await tap(falling, 'nav a:has-text("Games")');
      await tap(falling, 'a:has-text("キャッチ")', 700);
      await tap(falling, 'button:has-text("Start")', 1500);
      const card = falling.locator('#yk-stage button[aria-label]:has(span[lang="ja"])').last();
      const missed = await card.boundingBox();
      const [mx, my] = [missed.x + missed.width / 2, missed.y + missed.height + 14];
      const inks = () => falling.evaluate(() => [...document.querySelectorAll('#yk-stage button')].map((b) => getComputedStyle(b).borderTopColor).filter((c) => c === 'rgb(199, 54, 30)' || c === 'rgb(11, 122, 107)').length);
      await falling.mouse.click(mx, my); const none = await inks();
      await falling.waitForTimeout(280); await falling.mouse.click(mx, my); await falling.waitForTimeout(200);
      ok(!none && (await inks()) === 1, 'a card that has fallen under the finger is caught by the second tap, got ' + J([none, await inks()]));
      await falling.context().close();
      // the menu: opened by the level chip, it stays; closed, nothing under とじる is pressed
      for (const [what, state, day] of [['a finished week', N5(7, { cur: 'n5u01t' })], ['the exam over', save({ ...doneDays(4) })], ['the end of the kana course', save({ level: 'KANA', plan: { start: '2026-11-11', exam: null, pace: 'steady', minutes: 30 }, ...doneDays(28, 'kana') })], ['day 5', N5(4)]]) {
        const page = await open(day || TODAY, state);
        const before = await text(page); const was = J(await saved(page));
        await tapTwice(page, 'button[aria-label^="Level "]');
        ok((await text(page)).includes('メニュー'), what + ': the menu stays open after a double tap on the level');
        await tapTwice(page, '[role="dialog"] button:has-text("とじる")');
        ok((await text(page)) === before && J(await saved(page)) === was, what + ': a second tap on とじる presses nothing under it, got: ' + (await text(page)).slice(0, 200));
        await page.context().close();
      }
      // two buttons side by side, tapped quickly one after the other: both count, though the first tap changes the second
      // one's mark or name: a choice gone back to, a word read and gone back to, a week and then its game
      const pair = async (page, a, b, what, then) => {
        const [p, q] = await Promise.all([a, b].map((sel) => page.locator(sel).first().boundingBox()));
        const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
        const at = (r, to) => [clamp(to.x + to.width / 2, r.x + 8, r.x + r.width - 8), clamp(to.y + to.height / 2, r.y + 8, r.y + r.height - 8)];
        const from = at(p, q); const to = at(q, { x: from[0], y: from[1], width: 0, height: 0 });
        await page.waitForTimeout(400);
        await page.mouse.click(...from); await page.waitForTimeout(150); await page.mouse.click(...to); await page.waitForTimeout(500);
        ok(Math.abs(from[0] - to[0]) <= 40 && Math.abs(from[1] - to[1]) <= 40, what + ': the two are near enough for this check, got ' + J([from, to]));
        ok(await then(page), what + ': the second tap counts, got: ' + (await text(page)).slice(0, 240));
      };
      const on1 = (page, sel) => page.locator(sel).first().getAttribute('aria-pressed').then((v) => v === 'true');
      const goal = await open(TODAY, null, { query: 'yktest&screen=Goal' });
      await pair(goal, 'button[aria-pressed]:has-text("N3")', 'button[aria-pressed]:has-text("N2")', 'N3, then N2 again', (p) => on1(p, 'button[aria-pressed]:has-text("N2")'));
      await pair(goal, 'button[aria-pressed]:has-text("20分")', 'button[aria-pressed]:has-text("30分")', '20 minutes, then 30 again', (p) => on1(p, 'button[aria-pressed]:has-text("30分")'));
      await goal.context().close();
      const words = await open(TODAY, null, { query: 'yktest&screen=Scene&level=N5&cur=n5u01d1' });
      await pair(words, 'button[aria-pressed]:has-text("国")', 'button[aria-pressed]:has-text("名前")', 'a word, then the one before again', (p) => on1(p, 'button[aria-pressed]:has-text("名前")'));
      await words.context().close();
      const games = await open(TODAY, N5(16));
      await tap(games, 'nav a:has-text("Games")');
      await pair(games, 'button[aria-label="Week 1"]', 'a[aria-label^="漢字マッチ"]', 'a week, then its game', async (p) => (await text(p)).includes('はじめる') && !(await p.locator('button[aria-label="Week 1"]').count()));
      await games.context().close();
      // two different places, tapped quickly one after the other: both count; and so does the same one, a moment later
      const page = await open(TODAY, N5(4));
      const middle = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
      const [a, b] = [await middle('nav a:has-text("Notebook")'), await middle('nav a:has-text("Games")')];
      await page.mouse.click(...a); await page.waitForTimeout(60); await page.mouse.click(...b); await page.waitForTimeout(500);
      ok((await page.locator('nav a[aria-current="page"]').innerText()).includes('Games'), 'two tabs tapped quickly: the second one counts');
      const quick = await open(TODAY, null, { query: 'yktest&screen=Exam&level=N5&cur=n5u01d1' });
      const c = await quick.locator('button[aria-pressed]').nth(1).boundingBox();
      await quick.mouse.click(c.x + 60, c.y + c.height - 4); await quick.mouse.click(c.x + 60, c.y + c.height + 16);
      await quick.waitForTimeout(300);
      ok((await quick.locator('button[aria-pressed="true"]').count()) === 1 && (await quick.locator('button[aria-pressed]').nth(2).getAttribute('aria-pressed')) === 'true', 'two choices side by side tapped quickly: the second one counts');
      await quick.context().close();
      await page.context().close();
    }),
  ]);

  ok(!logs.length, 'console errors: ' + J(logs.slice(0, 5)));
  await browser.close();
  console.log(fails ? 'WEEK TEST FAIL (' + fails + ')' : 'WEEK TEST PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
