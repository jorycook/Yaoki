// The main app's exam date: a new goal is offered the coming July and December exams, never a past one; once a plan's
// exam has passed the week path asks for the next, and the menu changes the plan at any time, with everything done kept
// and only what is left laid out again; and the week path's card never covers the week test or the tab bar.
// usage: bash run-app.sh exam-date-test.js      (about half a minute; SHOTS=1 keeps screenshots in check/out/exam-*.png)
const path = require('path');
const { chromium } = require('playwright');
const { inspect, out } = require('./rt-check.js');
const { exams } = require('./exam-dates.js');

const BASE = 'http://localhost:' + (process.env.PORT || '8765') + '/';
const KEY = 'yaoki.v1:/';
let fails = 0;
const ok = (c, m) => { if (!c) { fails += 1; console.log('  FAIL: ' + m); } };
const J = JSON.stringify;
const DEC = { start: '2026-10-11', exam: '2026-12-06', pace: 'fit', minutes: 45 };
/* the first n days of a level done, as the app saves them (lv: '' for N2, 'n5' …) */
const doneDays = (n, lv = '') => {
  const done = {}; const tests = {};
  for (let k = 0; k < n; k++) {
    const u = lv + 'u' + String(Math.floor(k / 7) + 1).padStart(2, '0');
    if (k % 7 < 6) done[u + 'd' + (k % 7 + 1)] = { g: 3, k: 1, r: 1 }; else tests[u + 't'] = { id: u + 't', score: 9, of: 12 };
  }
  return { done, tests };
};
const save = (o) => Object.assign({ v: 2, started: true, level: 'N2', plans: {}, mocks: {}, plan: DEC, cur: null, done: {}, tests: {}, mistakes: [], mock: null, full: {}, run: 'mini', wrote: '亜', wroteWords: [], play: {}, fx: true }, o);

(async () => {
  const browser = await chromium.launch();
  const logs = [];
  const open = async (day, state, query = '') => {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text().slice(0, 200)); });
    page.on('pageerror', (e) => logs.push('pageerror: ' + String(e).slice(0, 200)));
    await page.addInitScript(([d, k, s]) => {
      window.__ykNow = Date.parse(d + 'T09:00:00');
      if (s && !sessionStorage.getItem('seeded')) { localStorage.setItem(k, JSON.stringify(s)); sessionStorage.setItem('seeded', '1'); }
    }, [day, KEY, state || null]);
    await page.goto(BASE + query);
    await page.waitForSelector('#yk-stage > .sc-host', { timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(450);
    return page;
  };
  const text = async (page) => ((await page.locator('#yk-stage').textContent()) || '').replace(/\s+/g, ' ');
  const tap = async (page, sel, wait = 450) => { await page.locator(sel).first().click({ timeout: 6000 }); await page.waitForTimeout(wait); };
  const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), KEY);
  const look = async (page, name) => {
    await page.waitForTimeout(300);
    const r = await inspect(page);
    ok(!r.issues.length && !r.unresolved, name + ': ' + J(r.issues.slice(0, 4)) + ' unresolved ' + r.unresolved);
    if (process.env.SHOTS) await page.screenshot({ path: path.join(out, 'exam-' + name + '.png') });
  };
  const dates = (page) => page.locator('[role="dialog"] button[aria-pressed]').evaluateAll((all) => all.map((b) => ({ t: b.textContent.replace(/\s+/g, ' ').trim(), on: b.getAttribute('aria-pressed') === 'true', off: b.disabled })));
  const ja = (d) => { const x = new Date(d + 'T00:00:00Z'); return x.getUTCFullYear() + '年' + (x.getUTCMonth() + 1) + '月' + x.getUTCDate() + '日（日）'; };
  const part = (name, fn) => fn().catch((e) => { fails += 1; console.log('  CRASH ' + name + ': ' + String(e.message).slice(0, 300)); });

  await Promise.all([
    // ---------- 1. a new goal on 22 Dec 2026, two weeks after an exam ----------
    part('new goal', async () => {
      const page = await open('2026-12-22');
      let t = await text(page);
      ok(t.includes('2027年7月4日（日）') && t.includes('あと194日') && !t.includes('2026年'), 'new goal: the next exam is offered, 4 July 2027 (194 days), got: ' + t.slice(0, 420));
      ok(t.includes('One session a day, 84 in all'), 'new goal: a day each for the 84 sessions');
      await look(page, 'goal');
      await tap(page, 'button[aria-haspopup="dialog"]');
      const d = await dates(page);
      ok(d.length === 3 && exams('2026-12-22').every((x, i) => d[i].t.includes(ja(x)) && !d[i].off) && d[0].on && !d[1].on, 'the sheet: the three coming exams, each can be picked, got ' + J(d));
      ok(d.every((x) => x.t.includes('予定') && x.t.includes('Expected')), 'the sheet: a date not announced yet says so');
      await look(page, 'sheet');
      await tap(page, '[role="dialog"] button:has-text("2027年12月5日")');
      await tap(page, 'button:has-text("決定")');
      ok((await text(page)).includes('あと348日'), 'December picked: the goal says 348 days');
      await tap(page, 'button[aria-pressed]:has-text("N5")');
      ok((await text(page)).includes('2027年12月5日'), 'a date picked by hand stays when the level changes');
      await tap(page, 'button[aria-pressed]:has-text("N2")');
      await tap(page, 'button:has-text("Paint the first eye")', 900);
      await tap(page, 'a:has-text("はじめる")', 700);
      t = await text(page);
      ok(t.includes('あと348日') && t.includes('今日 TODAY') && !t.includes('試験後') && !/a day/.test(t), 'the week path counts down to it, a session a day, got: ' + t.slice(0, 200));
      const s = await saved(page);
      ok(J(s.plan) === J({ start: '2026-12-22', exam: '2027-12-05', pace: 'fit', minutes: 30 }), 'the plan saved, got ' + J(s.plan));
      await page.context().close();
    }),

    // ---------- 2. near an exam ----------
    part('near an exam', async () => {
      const page = await open('2027-06-10');
      let t = await text(page);
      ok(t.includes('2027年12月5日'), 'N2 on 10 June 2027: 84 sessions do not fit before July at two a day, so December is offered first, got: ' + t.slice(0, 260));
      await tap(page, 'button[aria-pressed]:has-text("N5")');
      await tap(page, 'button[aria-haspopup="dialog"]');
      let d = await dates(page);
      ok(d[0].t.includes('2027年7月4日') && !d[0].off, 'July can still be picked');
      await tap(page, '[role="dialog"] button:has-text("2027年7月4日")');
      await tap(page, 'button:has-text("決定")');
      await tap(page, 'button[aria-pressed]:has-text("N2")');
      t = await text(page);
      ok(t.includes('84 sessions in 17 days: up to 5 a day.'), 'July for N2: the note says what it takes, got: ' + t.slice(t.indexOf('ユニット'), t.indexOf('ユニット') + 260));
      await look(page, 'goal-short');
      await page.context().close();
      const late = await open('2027-06-21');
      await tap(late, 'button[aria-haspopup="dialog"]');
      d = await dates(late);
      ok(!d.some((x) => x.t.includes('2027年7月')) && d[0].t.includes('2027年12月5日'), 'an exam 13 days away is not offered as a new goal, got ' + J(d.map((x) => x.t)));
      await late.context().close();
    }),

    // ---------- 3. the exam has passed: the next one, and nothing lost ----------
    part('the exam has passed', async () => {
      const before = save({ ...doneDays(30), mistakes: [{ src: 'u03d4.d1', wrong: 'x', at: 1, step: 1, due: '2026-12-20', cleared: false, last: '' }], plans: { N5: { start: '2026-09-01', exam: '2026-12-06', pace: 'fit', minutes: 30 } } });
      const page = await open('2026-12-22', before);
      let t = await text(page);
      ok(t.includes('試験後') && t.includes('試験 · 12月6日（日）') && t.includes('試験おつかれさま') && t.includes('Next exam'), 'the week path asks for the next exam, got: ' + t.slice(0, 420));
      await look(page, 'path-over');
      await tap(page, 'nav a:has-text("Mock exam")', 600);
      t = await text(page);
      ok(t.includes('試験後') && !t.includes('あと0日'), 'the mock tab says the exam is over, not that 0 days are left');
      await tap(page, 'nav a:has-text("Path")', 600);
      await tap(page, 'button:has-text("Next exam")', 700);
      t = await text(page);
      ok(t.includes('プランを変える') && t.includes('30 of 84 days stamped') && t.includes('2027年7月4日') && t.includes('One session a day for the 54 left'), 'the plan is changed, not made again, got: ' + t.slice(0, 420));
      ok(!(await page.locator('button:has-text("Paint the first eye"), button[aria-pressed]:has-text("N5"), [data-yk-restore]').count()), 'no first eye, no other level and no backup link here');
      ok((await page.locator('button[aria-pressed="true"]:has-text("45分")').count()) === 1, 'the daily time is the plan’s own');
      await look(page, 'replan');
      await tap(page, 'button[aria-label="Back to the week path, keeping the plan"]', 600);
      ok(J((await saved(page)).plan) === J(DEC), 'back keeps the plan as it was');
      await tap(page, 'button:has-text("Next exam")', 700);
      await tap(page, 'a:has-text("Update the plan")', 700);
      t = await text(page);
      ok(t.includes('あと194日') && t.includes('今日 TODAY') && t.includes('第5週') && !t.includes('試験おつかれさま'), 'the path goes on from the same day, today, got: ' + t.slice(0, 260));
      await look(page, 'path-next');
      const s = await saved(page);
      ok(s.plan.start === '2026-12-22' && s.plan.exam === '2027-07-04' && s.plan.pace === 'fit' && s.plan.minutes === 45 && s.plan.from === 'u05d3', 'the new plan takes over at the first day not done, got ' + J(s.plan));
      ['done', 'tests', 'mistakes', 'wrote', 'plans', 'level'].forEach((k) => ok(J(s[k]) === J(before[k]), 'kept as it was: ' + k + ', got ' + J(s[k]).slice(0, 160)));
      await page.reload();
      await page.waitForSelector('#yk-stage > .sc-host');
      await page.waitForTimeout(500);
      ok((await saved(page)).plan.from === 'u05d3' && (await text(page)).includes('今日 TODAY'), 'the plan is the same after closing and opening the app');
      const st = await page.evaluate(() => { const C = window.ykCourse; const v = JSON.parse(localStorage.getItem('yaoki.v1:/')); const x = C.status(v, C.now()); return { due: x.dueToday, per: x.perDay, next: x.next.id, stamps: x.stamps, last: x.plan[83].date, first: x.plan[30].date }; });
      ok(J(st) === J({ due: 1, per: 1, next: 'u05d3', stamps: 30, last: '2027-02-13', first: '2026-12-22' }), 'one session is due today and one follows each day, got ' + J(st));
      // another level whose exam has passed asks too, with its own plan
      await tap(page, 'button[aria-label^="Level N2"]');
      await tap(page, 'button[aria-label="N5"]', 700);
      ok((await text(page)).includes('試験おつかれさま'), 'N5, whose exam has passed as well, asks on its own path');
      ok((await saved(page)).plans.N2.exam === '2027-07-04', 'and N2 keeps its new plan');
      await page.context().close();
    }),

    // ---------- 4. the menu changes a plan before its exam ----------
    part('the menu', async () => {
      const page = await open('2026-11-28', save({ ...doneDays(60) }));
      await tap(page, 'button[aria-label^="Level N2"]');
      await look(page, 'menu');
      await tap(page, 'button:has-text("Change the plan")', 700);
      let t = await text(page);
      ok(t.includes('2026年12月6日（日）') && t.includes('あと8日') && t.includes('Sunday 6 December 2026') && !t.includes('予定'), 'the plan’s own exam stays, 8 days away, got: ' + t.slice(0, 330));
      ok(t.includes('24 sessions left, in 1 day: up to 24 a day.'), 'and the note is honest about it, got: ' + t.slice(t.indexOf('ユニット'), t.indexOf('ユニット') + 260));
      await tap(page, 'button[aria-pressed]:has-text("One a day")');
      await tap(page, 'button[aria-haspopup="dialog"]');
      const d = await dates(page);
      ok(d.length === 3 && d[0].on && d[0].t.includes('2026年12月6日') && d[1].t.includes('2027年7月4日') && d[2].t.includes('2027年12月5日'), 'the sheet: its own date, then the two after it, got ' + J(d.map((x) => x.t)));
      await tap(page, '[role="dialog"] button:has-text("2027年7月4日")');
      await tap(page, 'button:has-text("決定")');
      await tap(page, 'a:has-text("Update the plan")', 700);
      const s = await saved(page);
      ok(s.plan.exam === '2027-07-04' && s.plan.from === 'u09d5' && s.plan.pace === 'steady' && Object.keys(s.done).length === 52, 'the change is saved and the days stay, got ' + J(s.plan) + ' ' + Object.keys(s.done).length);
      await page.context().close();
      const kana = await open('2026-12-22', save({ level: 'KANA', plan: { start: '2026-12-01', exam: null, pace: 'steady', minutes: 30 }, ...doneDays(9, 'kana') }));
      await tap(kana, 'button[aria-label^="Level かな"]');
      t = await text(kana);
      ok(t.includes('メニュー') && !t.includes('Change the plan'), 'the kana course, which has no exam, offers no exam date');
      await kana.context().close();
    }),

    // ---------- 5. every day done; saves that are old or damaged ----------
    part('old saves', async () => {
      const all = await open('2026-12-22', save({ ...doneDays(84) }));
      await tap(all, 'button:has-text("Next exam")', 700);
      ok((await text(all)).includes('Every session is done.'), 'every day done: the goal says so');
      await tap(all, 'a:has-text("Update the plan")', 700);
      let t = await text(all);
      ok(t.includes('あと194日') && t.includes('済 DONE') && (await saved(all)).plan.from === 'u12t', 'and the path stays done, got: ' + t.slice(0, 160));
      await all.context().close();
      const old = await open('2026-12-22', { started: true, g: 2, k: 1, r: 0 });
      t = await text(old);
      ok(t.includes('あと194日') && !t.includes('試験後'), 'a save from the first version, with no plan, gets a coming exam, got: ' + t.slice(0, 160));
      await old.context().close();
      for (const from of ['<b>', 'u99d1', 7]) {
        const bad = await open('2026-12-22', save({ plan: { ...DEC, exam: '2027-07-04', from }, ...doneDays(3) }));
        t = await text(bad);
        ok(t.includes('あと194日') && t.includes('第1週'), 'a plan with a damaged start (' + J(from) + ') still opens, got: ' + t.slice(0, 160));
        await bad.context().close();
      }
    }),

    // ---------- 6. the calendar and the plan, day by day, for three years ----------
    part('the calendar', async () => {
      const page = await open('2026-12-22');
      const days = Array.from({ length: 1100 }, (_, i) => new Date(Date.parse('2026-10-01') + i * 864e5).toISOString().slice(0, 10));
      const got = await page.evaluate((ds) => ds.map((d) => window.ykCourse.examDates(d).map((x) => x.date)), days);
      const wrong = days.filter((d, i) => J(got[i]) !== J(exams(d)));
      ok(!wrong.length, 'the coming exams on each day of three years, wrong on ' + wrong.slice(0, 5));
      const bad = await page.evaluate((ds) => {
        const C = window.ykCourse; const res = [];
        ['N5', 'N4', 'N3', 'N2'].forEach((lv) => C.withLevel(lv, () => {
          const all = C.sessions();
          ds.forEach((d) => C.examDates(d).forEach((x) => [0, 1, 20, all.length - 1].forEach((n) => ['fit', 'steady'].forEach((pace) => {
            const p = C.plan(Object.assign({ start: d, exam: x.date, pace }, n ? { from: all[n].id } : {}));
            const laid = p.slice(n);
            const order = p.every((s, i) => !i || s.date >= p[i - 1].date);
            if (p.length !== all.length || !order || laid[0].date !== d || (n && p[n - 1].date >= d) || (pace === 'fit' && C.daysBetween(laid[laid.length - 1].date, x.date) < 7)) res.push([lv, d, x.date, n, pace]);
          }))));
        }));
        return res;
      }, days.filter((_, i) => i % 9 === 0));
      ok(!bad.length, 'a plan starts today, runs in order and leaves the last week free, wrong: ' + J(bad.slice(0, 3)));
      await page.context().close();
    }),

    // ---------- 7. the week path's card on every day of a week ----------
    ...[['before the exam', '2026-11-20', ''], ['after it', '2026-12-22', '']].map(([when, day]) => part('the card, ' + when, async () => {
      for (let n = 0; n <= 7; n++) {
        const { done, tests } = doneDays(28 + n);
        const q = 'index.html?yktest&screen=Main&level=N2&now=' + Date.parse(day + 'T09:00:00') + '&plan=' + encodeURIComponent(J(DEC)) + '&done=' + encodeURIComponent(J(done)) + '&tests=' + encodeURIComponent(J(tests));
        const page = await open(day, null, q);
        const r = await page.evaluate(() => {
          const box = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
          const button = document.querySelector('a[aria-label^="Day 7, week test"]');
          const b = box(button); const mid = document.elementFromPoint((b.l + b.r) / 2, (b.t + b.b) / 2);
          const now = document.querySelector('a[aria-label$="today. Open the day"]'); const nb = now && box(now);
          const nowMid = now && document.elementFromPoint((nb.l + nb.r) / 2, (nb.t + nb.b) / 2);
          const card = [...document.querySelectorAll('#yk-stage div')].find((e) => e.style.width === '224px' && e.style.position === 'absolute');
          const c = card && box(card); const nav = box(document.querySelector('nav[aria-label="Main"]'));
          const labels = card ? [...card.parentElement.querySelectorAll('div')].filter((e) => e.style.position === 'absolute' && e.style.maxWidth && !card.contains(e)).map(box).filter((x) => x.l < c.r && x.r > c.l && x.t < c.b - 1 && x.b > c.t + 1).length : 0;
          return { test: !!(mid && mid.closest('a') === button), now: !now || !!(nowMid && nowMid.closest('a') === now), foot: !c || c.b <= nav.t, head: !c || c.t >= 270, labels };
        });
        ok(r.test && r.now && r.foot && r.head && !r.labels, 'the card, ' + when + ', ' + n + ' days of the week done: 試 and today can be tapped, the tab bar and the labels are clear, got ' + J(r));
        if (n === 6 && when === 'before the exam') ok((await text(page)).includes('7日目 · 次 NEXT') && !(await text(page)).includes('7日目 · 済 DONE'), 'the week test is next, not done');
        await page.context().close();
      }
    })),
    part('the end of the kana course', async () => {
      const page = await open('2026-12-22', save({ level: 'KANA', plan: { start: '2026-11-11', exam: null, pace: 'steady', minutes: 30 }, ...doneDays(28, 'kana') }));
      const b = await page.locator('button:has-text("On to N5")').boundingBox();
      const nav = await page.locator('nav[aria-label="Main"]').boundingBox();
      ok(b && b.y + b.height < nav.y, 'かな 完了: the button on to N5 is above the tab bar, got ' + J(b));
      await look(page, 'kana-done');
      await tap(page, 'button:has-text("On to N5")', 700);
      ok((await text(page)).includes('目標を決めよう') && (await text(page)).includes('2027年7月4日'), 'and N5’s goal has a coming exam');
      await page.context().close();
    }),
  ]);

  ok(!logs.length, 'console errors: ' + J(logs.slice(0, 5)));
  await browser.close();
  console.log(fails ? 'EXAM DATE FAIL (' + fails + ')' : 'EXAM DATE PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
