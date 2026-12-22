// The main app's exam date: a new goal is offered the coming July and December exams, never a past one; once a plan's
// exam has passed the week path asks for the next, and the menu changes the plan at any time, with everything done kept
// and only what is left laid out again; what the goal screen says of a plan is what the plan holds; a goal screen can be
// left without making a plan; a finished week leads on; and nothing on the week path covers another, in any week.
// usage: bash run-app.sh exam-date-test.js      (about half a minute; SHOTS=1 keeps screenshots in check/out/exam-*.png)
const path = require('path');
const { chromium } = require('playwright');
const { inspect, out } = require('./rt-check.js');
const { exams } = require('./exam-dates.js');
const { DEC, doneDays, save, opener } = require('./learner.js');

const BASE = 'http://localhost:' + (process.env.PORT || '8765') + '/';
let fails = 0;
const ok = (c, m) => { if (!c) { fails += 1; console.log('  FAIL: ' + m); } };
const J = JSON.stringify;

(async () => {
  const browser = await chromium.launch();
  const logs = [];
  const { open, again, text, tap, saved, tapTwice } = opener(browser, BASE, logs);
  const look = async (page, name) => {
    await page.waitForTimeout(300);
    const r = await inspect(page);
    ok(!r.issues.length && !r.unresolved, name + ': ' + J(r.issues.slice(0, 4)) + ' unresolved ' + r.unresolved);
    if (process.env.SHOTS) await page.screenshot({ path: path.join(out, 'exam-' + name + '.png') });
  };
  const dates = (page) => page.locator('[role="dialog"] button[aria-pressed]').evaluateAll((all) => all.map((b) => ({ t: b.textContent.replace(/\s+/g, ' ').trim(), on: b.getAttribute('aria-pressed') === 'true', off: b.disabled })));
  const ja = (d) => { const x = new Date(d + 'T00:00:00Z'); return x.getUTCFullYear() + '年' + (x.getUTCMonth() + 1) + '月' + x.getUTCDate() + '日（日）'; };
  const menuTo = async (page, from, sel) => { await tap(page, 'button[aria-label^="Level ' + from + '"]'); await tap(page, sel, 700); };
  const part = (name, fn) => fn().catch((e) => { fails += 1; console.log('  CRASH ' + name + ': ' + String(e.message).slice(0, 300)); });

  await Promise.all([
    // ---------- 1. a new goal on 22 Dec 2026, two weeks after an exam ----------
    part('new goal', async () => {
      const page = await open('2026-12-22');
      let t = await text(page);
      ok(t.includes('2027年7月4日（日）') && t.includes('あと194日') && !t.includes('2026年'), 'new goal: the next exam is offered, 4 July 2027 (194 days), got: ' + t.slice(0, 420));
      ok(t.includes('One session a day, 84 in all: the last on 15 March, 111 days before the exam.'), 'new goal: a day each for the 84 sessions, got: ' + t.slice(t.indexOf('ユニット'), t.indexOf('ユニット') + 260));
      ok(t.includes('1日の勉強時間') && !(await page.locator('button[aria-label^="Back"]').count()), 'new goal: the study time is asked, and there is no way back to nowhere');
      await look(page, 'goal');
      await tapTwice(page, 'button[aria-haspopup="dialog"]');
      const d = await dates(page);
      ok(d.length === 3 && exams('2026-12-22').every((x, i) => d[i].t.includes(ja(x)) && !d[i].off) && d[0].on && !d[1].on, 'the sheet: the three coming exams, each can be picked, got ' + J(d));
      ok(d.every((x) => x.t.includes('予定') && x.t.includes('Expected')), 'the sheet: a date not announced yet says so');
      await look(page, 'sheet');
      await tap(page, '[role="dialog"] button:has-text("2027年12月5日")');
      await tapTwice(page, 'button:has-text("決定")');
      ok((await text(page)).includes('あと348日'), 'December picked: the goal says 348 days');
      ok((await page.locator('button:has-text("Paint the first eye")').count()) === 1, 'a second tap on 決定 does not paint the eye under it');
      await tap(page, 'button[aria-pressed]:has-text("N5")');
      ok((await text(page)).includes('2027年12月5日'), 'a date picked by hand stays when the level changes');
      await tap(page, 'button[aria-pressed]:has-text("N2")');
      await tapTwice(page, 'button:has-text("Paint the first eye")');
      ok((await page.locator('a:has-text("はじめる")').count()) === 1 && (await saved(page)) === null, 'a second tap on the eye does not start the plan under it');
      await page.waitForTimeout(400);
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
      // a plan's own exam 10 days away, moved to December by mistake: it can be put back
      const put = await open('2027-06-24', save({ ...doneDays(60), plan: { start: '2027-03-01', exam: '2027-07-04', pace: 'fit', minutes: 30 } }));
      for (const to of ['2027年12月5日', '2027年7月4日']) {
        await menuTo(put, 'N2', 'button:has-text("Change the plan")');
        await tap(put, 'button[aria-haspopup="dialog"]');
        await tap(put, '[role="dialog"] button:has-text("' + to + '")');
        await tap(put, 'button:has-text("決定")');
        await tap(put, 'a:has-text("Update the plan")', 700);
      }
      ok((await saved(put)).plan.exam === '2027-07-04' && (await text(put)).includes('あと10日'), 'an exam date changed by mistake can be set again in its last two weeks, got ' + J((await saved(put)).plan));
      await put.context().close();
      // back after a long break, ten days before the next exam: it is offered, and first only when there is time for what is left
      for (const [n, first] of [[84, '2027年12月5日'], [30, '2028年7月2日']]) {
        const back = await open('2027-11-25', save({ ...doneDays(n), plan: { start: '2027-03-01', exam: '2027-07-04', pace: 'fit', minutes: 30 } }));
        await tap(back, 'button:has-text("Next exam")', 700);
        await tap(back, 'button[aria-haspopup="dialog"]');
        d = await dates(back);
        ok(J(d.map((x) => x.t.slice(0, x.t.indexOf('（')))) === J(['2027年12月5日', '2028年7月2日', '2028年12月3日']) && d.find((x) => x.on).t.includes(first), n + ' days done and ten days to the next exam: it can be picked, and ' + first + ' comes first, got ' + J(d));
        await back.context().close();
      }
    }),

    // ---------- 3. the exam has passed: the next one, and nothing lost ----------
    part('the exam has passed', async () => {
      const before = save({ ...doneDays(30), mistakes: [{ src: 'u03d4.d1', wrong: 'x', at: 1, step: 1, due: '2026-12-20', cleared: false, last: '' }], plans: { N5: { start: '2026-09-01', exam: '2026-12-06', pace: 'fit', minutes: 30 } } });
      const page = await open('2026-12-22', before);
      let t = await text(page);
      ok(t.includes('試験後') && t.includes('試験 · 12月6日（日）') && t.includes('試験おつかれさま') && t.includes('Next exam') && t.includes('Day 3 is still open: tap 3.'), 'the week path asks for the next exam, and says which day is open, got: ' + t.slice(0, 420));
      await look(page, 'path-over');
      await tap(page, 'nav a:has-text("Mock exam")', 600);
      t = await text(page);
      ok(t.includes('試験後') && !t.includes('あと0日'), 'the mock tab says the exam is over, not that 0 days are left');
      const mocks = () => page.evaluate(() => { const v = JSON.parse(localStorage.getItem('yaoki.v1:/')); return [1, 2].map((n) => window.ykCourse.fullOpen(v, n, window.ykCourse.now()).open); });
      ok(J(await mocks()) === '[true,true]', 'both full mocks are open by now');
      const mocksWere = t.replace(/試験後|あと\d+日/g, '');
      await tap(page, 'nav a:has-text("Path")', 600);
      await tap(page, 'button:has-text("Next exam")', 700);
      t = await text(page);
      ok(t.includes('プランを変える') && t.includes('30 of 84 days stamped') && t.includes('2027年7月4日') && t.includes('One session a day for the 54 left: the last on 13 February, 141 days before the exam.'), 'the plan is changed, not made again, got: ' + t.slice(0, 420));
      ok(!(await page.locator('button:has-text("Paint the first eye"), button[aria-pressed]:has-text("N5"), [data-yk-restore]').count()), 'no first eye, no other level and no backup link here');
      ok(!t.includes('1日の勉強時間'), 'the daily time, which does not shape the plan, is not asked again');
      await look(page, 'replan');
      await tap(page, 'button[aria-label="Back to the week path, keeping the plan"]', 600);
      ok(J((await saved(page)).plan) === J(DEC), 'back keeps the plan as it was');
      await tap(page, 'button:has-text("Next exam")', 700);
      // a second tap on 決定 must not press the button that updates the plan, which is right under it
      await tap(page, 'button[aria-haspopup="dialog"]');
      await tapTwice(page, 'button:has-text("決定")');
      ok((await text(page)).includes('プランを変える') && J((await saved(page)).plan) === J(DEC), 'a second tap on 決定 does not update the plan');
      await tap(page, 'a:has-text("Update the plan")', 700);
      t = await text(page);
      ok(t.includes('あと194日') && t.includes('今日 TODAY') && t.includes('第5週') && !t.includes('試験おつかれさま'), 'the path goes on from the same day, today, got: ' + t.slice(0, 260));
      await look(page, 'path-next');
      const s = await saved(page);
      ok(s.plan.start === '2026-12-22' && s.plan.exam === '2027-07-04' && s.plan.pace === 'fit' && s.plan.minutes === 45 && s.plan.from === 'u05d3', 'the new plan takes over at the first day not done, got ' + J(s.plan));
      ['done', 'tests', 'mistakes', 'wrote', 'plans', 'level'].forEach((k) => ok(J(s[k]) === J(before[k]), 'kept as it was: ' + k + ', got ' + J(s[k]).slice(0, 160)));
      await again(page);
      ok((await saved(page)).plan.from === 'u05d3' && (await text(page)).includes('今日 TODAY'), 'the plan is the same after closing and opening the app');
      const st = await page.evaluate(() => { const C = window.ykCourse; const v = JSON.parse(localStorage.getItem('yaoki.v1:/')); const x = C.status(v, C.now()); return { due: x.dueToday, per: x.perDay, next: x.next.id, stamps: x.stamps, last: x.plan[83].date, first: x.plan[30].date }; });
      ok(J(st) === J({ due: 1, per: 1, next: 'u05d3', stamps: 30, last: '2027-02-13', first: '2026-12-22' }), 'one session is due today and one follows each day, got ' + J(st));
      ok(J(await mocks()) === '[true,true]', 'the full mocks that were open stay open, got ' + J([await mocks(), s.plan.opened]));
      await tap(page, 'nav a:has-text("Mock exam")', 600);
      ok((await text(page)).replace(/試験後|あと\d+日/g, '') === mocksWere, 'and the mock tab shows them as before, got: ' + (await text(page)).slice(0, 300));
      await tap(page, 'nav a:has-text("Path")', 600);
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
      ok((await page.locator('[role="dialog"] button[aria-label="N4"]').count()) === 1, 'the menu has the levels');
      await tap(page, 'button:has-text("Change the plan")', 700);
      let t = await text(page);
      ok(t.includes('2026年12月6日（日）') && t.includes('あと8日') && t.includes('Sunday 6 December 2026') && !t.includes('予定'), 'the plan’s own exam stays, 8 days away, got: ' + t.slice(0, 330));
      ok(t.includes('24 sessions left, in 4 days: up to 6 a day. The last 4 days are kept for mock exams.'), 'and the note is honest about it, got: ' + t.slice(t.indexOf('ユニット'), t.indexOf('ユニット') + 260));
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
      ok(t.includes('目標を決めよう') && J((await old.evaluate(() => window.ykApp.start().done))) === J({ u03d4: { g: 2, k: 1, r: 0 } }), 'a save from the first version, which had no plan, opens on the goal screen with its work kept, got: ' + t.slice(0, 160));
      await old.context().close();
      // up to 0.14 the app made plans of its own: one for the kana course with an exam, or one begun after its exam
      const kana = await open('2026-12-22', save({ level: 'KANA', plan: { start: '2026-12-10', exam: '2026-12-06', pace: 'fit', minutes: 30 }, plans: { KANA: { start: '2026-12-10', exam: '2026-12-06', pace: 'fit', minutes: 30 } }, ...doneDays(11, 'kana') }));
      t = await text(kana);
      ok(t.includes('今日 TODAY') && !t.includes('試験') && !t.includes('Next exam'), 'a kana plan saved with an exam is read without it, got: ' + t.slice(0, 260));
      await tap(kana, 'a[aria-label$="today. Open the day"]', 600);
      const k = await saved(kana);
      ok(J(k.plan) === J({ start: '2026-12-10', exam: null, pace: 'steady', minutes: 30 }) && J(k.plans.KANA) === J(k.plan), 'and kept without it, got ' + J([k.plan, k.plans]));
      await kana.context().close();
      const late = await open('2026-12-22', save({ level: 'N5', plan: { start: '2026-12-10', exam: '2026-12-06', pace: 'fit', minutes: 30 }, ...doneDays(6, 'n5') }));
      t = await text(late);
      ok(t.includes('試験日を決めよう') && !t.includes('おつかれさま') && t.includes('The week test is still open: tap 試.') && t.includes('週テスト'), 'a plan begun after its exam asks for a date, and does not say the exam was sat, got: ' + t.slice(0, 420));
      await late.context().close();
      const N = { ...DEC, exam: '2027-07-04' };
      for (const [what, plan] of [['from <b>', { ...N, from: '<b>' }], ['from u99d1', { ...N, from: 'u99d1' }], ['from 7', { ...N, from: 7 }], ['ahead and opened', { ...N, from: 'u01d4', ahead: ['<b>', 3, 'u99d1', null], opened: ['x', 9, 1] }], ['ahead, opened not lists', { ...N, ahead: 'u02d1', opened: 2 }]]) {
        const bad = await open('2026-12-22', save({ plan, ...doneDays(3) }));
        t = await text(bad);
        const p = await bad.evaluate(() => window.ykApp.start().plan);
        ok(t.includes('あと194日') && t.includes('第1週') && !J(p).includes('<b>') && (!p.opened || J(p.opened) === '[1]'), 'a plan with damaged parts (' + what + ') still opens, got: ' + J(p) + ' ' + t.slice(0, 160));
        await bad.context().close();
      }
    }),

    // ---------- 5b. done today, and weeks done out of order ----------
    part('what is left', async () => {
      const day = await open('2026-12-22', save({ ...doneDays(3), plan: { start: '2026-12-20', exam: '2027-07-04', pace: 'fit', minutes: 30 } }));
      await menuTo(day, 'N2', 'button:has-text("Change the plan")');
      await tap(day, 'a:has-text("Update the plan")', 700);
      let s = await saved(day);
      ok(s.plan.start === '2026-12-23' && s.plan.from === 'u01d4' && (await text(day)).includes('次 NEXT'), 'with today’s session done, a changed plan goes on tomorrow, got ' + J(s.plan));
      await day.context().close();
      const { done, tests } = doneDays(21);
      Object.keys(done).filter((k) => k.startsWith('u02')).forEach((k) => delete done[k]); delete tests.u02t;
      const odd = await open('2026-12-22', save({ done, tests }));
      await tap(odd, 'button:has-text("Next exam")', 700);
      ok((await text(odd)).includes('One session a day for the 70 left'), 'week 3 done before week 2: 70 are left, got: ' + (await text(odd)).slice(0, 420));
      await tap(odd, 'a:has-text("Update the plan")', 700);
      s = await saved(odd);
      const left = await odd.evaluate(() => { const C = window.ykCourse; const v = JSON.parse(localStorage.getItem('yaoki.v1:/')); const x = C.status(v, C.now()); const l = x.plan.filter((p) => !C.complete(v, p)); return { per: x.perDay, gaps: l.filter((p, i) => i && C.daysBetween(l[i - 1].date, p.date) !== 1).length, first: l[0].date, n: l.length, order: x.plan.every((p, i) => !i || p.date >= x.plan[i - 1].date) }; });
      ok(s.plan.from === 'u02d1' && s.plan.ahead.length === 7 && J(left) === J({ per: 1, gaps: 0, first: '2026-12-22', n: 70, order: true }), 'and the week done already leaves no gap, got ' + J([s.plan, left]));
      await again(odd);
      const read = await odd.evaluate(() => window.ykApp.start().plan);
      ok(['start', 'exam', 'pace', 'from', 'ahead', 'opened'].every((k) => J(read[k]) === J(s.plan[k])), 'nor once the app is closed and opened, got ' + J(read));
      await odd.context().close();
    }),

    // ---------- 5c. a goal screen looked at and left: no plan is made, and the learner's own level is a tap away ----------
    part('a goal screen left', async () => {
      const mine = save({ ...doneDays(30), plan: { ...DEC, exam: '2027-07-04' } });
      const page = await open('2026-12-22', mine);
      await menuTo(page, 'N2', '[role="dialog"] button[aria-label="N5"]');
      ok((await page.locator('button[aria-label="Back to N2"]').count()) === 1 && (await text(page)).includes('目標を決めよう'), 'N5’s goal screen has a way back to N2');
      await look(page, 'goal-back');
      await tap(page, '[data-yk-restore]');
      const t = await text(page);
      ok(t.includes('メニュー') && t.includes('Save a backup') && !(await page.locator('[role="dialog"] button[aria-label="N4"]').count()) && !t.includes('Change the plan'), 'the menu opened from a goal screen has the backups but no levels of its own, got: ' + t.slice(0, 200));
      await look(page, 'menu-goal');
      await tap(page, '[role="dialog"] button:has-text("Close")');
      await again(page);
      let s = await saved(page);
      ok((await text(page)).includes('目標を決めよう') && (await page.locator('button[aria-pressed="true"]:has-text("N5")').count()) === 1 && s.level === 'N5' && s.plan === null, 'closed and opened there, the app is on N5’s goal screen and has made no plan, got ' + J([s.level, s.plan]));
      // a backup made there opens there; loaded from another goal screen, it takes the screen with it
      const backup = { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(J({ yaoki: 'backup', app: 'main', name: 'Yaoki', build: 'x', saved: '2026-12-20T10:00:00.000Z', state: { ...mine, level: 'N4', plan: null, plans: { N2: mine.plan } } })) };
      await tap(page, '[data-yk-restore]');
      const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#yk-stage button:has-text("Load a backup")').last().click()]);
      await fc.setFiles(backup);
      await page.waitForTimeout(900);
      await tap(page, '#yk-stage button:has-text("Load the backup")', 900);
      s = await saved(page);
      ok((await text(page)).includes('目標を決めよう') && (await page.locator('button[aria-pressed="true"]:has-text("N4")').count()) === 1 && s.level === 'N4' && s.plan === null, 'a backup made on a goal screen opens on it, at its level, got ' + J([s.level, s.plan]) + ' ' + (await text(page)).slice(0, 200));
      // the button of a level that has a plan goes back to that plan, and never makes it a new one
      await tap(page, 'button[aria-pressed]:has-text("N2")', 700);
      s = await saved(page);
      ok((await text(page)).includes('第5週') && s.level === 'N2' && J(s.plan) === J(mine.plan), 'picking N2 there goes back to N2’s own plan, got ' + J([s.level, s.plan]));
      await menuTo(page, 'N2', '[role="dialog"] button:has-text("かな")');
      await tap(page, 'button[aria-label="Back to N2"]', 700);
      s = await saved(page);
      ok((await text(page)).includes('第5週') && s.level === 'N2' && J(s.plan) === J(mine.plan) && J(s.done) === J(mine.done) && !s.plans.KANA && !s.plans.N5 && !s.plans.N4, 'and so does the arrow, and none of the levels looked at has a plan, got ' + J([s.level, s.plan, s.plans]));
      await page.context().close();
    }),

    // the arrow of a level's goal screen leads back to the level left last, also when other levels have plans too
    part('the level left last', async () => {
      const far = { ...DEC, exam: '2027-07-04' };
      const page = await open('2026-12-22', save({ plan: far, plans: { N5: far, N3: { ...far, minutes: 20 } } }));
      for (const [from, to] of [['N2', 'N5'], ['N5', 'N3'], ['N3', 'N2']]) {
        await menuTo(page, from, '[role="dialog"] button[aria-label="' + to + '"]');
        await menuTo(page, to, '[role="dialog"] button[aria-label="N4"]');
        ok((await page.locator('button[aria-label="Back to ' + to + '"]').count()) === 1, 'N4’s goal screen, come to from ' + to + ', leads back to ' + to + ', got ' + J(await page.locator('button[aria-label^="Back"]').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')))));
        await tap(page, 'button[aria-label="Back to ' + to + '"]', 700);
      }
      const s = await saved(page);
      ok(s.level === 'N2' && !s.plans.N4 && s.plans.N3.minutes === 20, 'and every plan is where it was, got ' + J([s.level, s.plan, s.plans]));
      await page.context().close();
    }),

    // ---------- 5c2. the app kept open underneath and taken up on another day; and everything erased ----------
    part('taken up again', async () => {
      const page = await open('2027-06-30', save({ ...doneDays(5), plan: { start: '2027-06-26', exam: '2027-07-04', pace: 'steady', minutes: 30 } }));
      ok((await text(page)).includes('あと4日') && (await text(page)).includes('次 NEXT'), 'four days before the exam, today’s session done, got: ' + (await text(page)).slice(0, 200));
      const back = async (day, event) => {
        await page.evaluate(([d, e]) => { window.__ykNow = Date.parse(d + 'T07:30:00'); (e === 'pageshow' ? window : document).dispatchEvent(new Event(e)); }, [day, event]);
        await page.waitForTimeout(300);
        return text(page);
      };
      let t = await back('2027-07-01', 'visibilitychange');
      ok(t.includes('あと3日') && t.includes('今日 TODAY'), 'taken up the next morning, the path says that day’s things, got: ' + t.slice(0, 200));
      t = await back('2027-07-06', 'pageshow');
      ok(t.includes('試験後') && t.includes('Next exam'), 'and after the exam it asks for the next one, got: ' + t.slice(0, 200));
      await page.context().close();
    }),
    part('start over', async () => {
      const over = async (page) => { await tap(page, 'button:has-text("Start over")', 1600); await tap(page, 'button:has-text("Start over")', 700); };
      const page = await open('2026-12-22', save({ ...doneDays(44), plan: { ...DEC, exam: '2027-07-04' }, full: { 1: { a: { 1: 1 }, done: true, at: Date.parse('2026-11-20') } }, run: 1 }));
      await tap(page, 'button[aria-label^="Level N2"]');
      await tap(page, 'button:has-text("Start over")', 1600);
      ok((await text(page)).includes('1 full mock result'), 'Start over says it erases the full mock’s result');
      await tap(page, 'button:has-text("Start over")', 700);
      const s = (await saved(page)) || {};
      ok((await text(page)).includes('目標を決めよう') && J(s.full || {}) === '{}' && (s.run || 'mini') === 'mini' && J(s.done || {}) === '{}', 'and erases it, got ' + J([s.full, s.run, s.done]));
      // from a goal screen with its first eye painted: a new screen, both eyes blank, the level not picked
      await tap(page, 'button[aria-pressed]:has-text("N4")');
      await tap(page, 'button:has-text("Paint the first eye")', 700);
      ok((await text(page)).includes('One eye in'), 'the first eye is painted');
      await tap(page, '[data-yk-restore]');
      await over(page);
      const t = await text(page);
      ok(!t.includes('One eye in') && (await page.locator('button:has-text("Paint the first eye")').count()) === 1 && (await page.locator('button[aria-pressed="true"]:has-text("N2")').count()) === 1, 'Start over on a painted goal screen begins it again, got: ' + t.slice(0, 260));
      await page.context().close();
    }),

    // ---------- 5d. a finished week leads on, whichever way its test is left ----------
    part('a finished week', async () => {
      const page = await open('2026-12-22', save({ level: 'KANA', plan: { start: '2026-12-16', exam: null, pace: 'steady', minutes: 30 }, ...doneDays(6, 'kana') }));
      await tap(page, 'a[aria-label^="Day 7, week test"]', 700);
      await tap(page, 'a:has-text("Start")', 600);
      const answers = await page.evaluate(() => window.ykCourse.unit(1).test.map((q) => [q.answer, q.options.length]));
      for (let i = 0; i < answers.length; i++) {
        await page.locator('button[aria-pressed]').nth(i ? answers[i][0] - 1 : answers[i][0] % answers[i][1]).click();
        await page.waitForTimeout(40);
        await page.locator(i === answers.length - 1 ? 'button:has-text("Finish")' : 'button:has-text("Next")').first().click();
        await page.waitForTimeout(40);
      }
      await page.waitForTimeout(500);
      const s = await saved(page);
      ok((await text(page)).includes('Week test done') && s.tests.kanau01t && s.tests.kanau01t.score === answers.length - 1 && s.tests.kanau01t.of === answers.length && s.cur === 'kanau01t', 'the week test counts as soon as it is finished, with its answers on screen, got ' + J(s.tests));
      const onto = async (how) => {
        const t = await text(page);
        ok(t.includes('第1週 · 済 DONE') && t.includes('All seven days are stamped.') && t.includes('On to week 2'), how + ': the finished week leads on, got: ' + t.slice(0, 360));
      };
      // the answers left by the ✕; then the app closed and opened again
      await tap(page, 'a[aria-label="Leave the week test"]', 700);
      await onto('the answers left by the ✕');
      await again(page);
      await onto('the app closed and opened');
      // the notebook, by the result's own button, and the path from there
      await tap(page, 'a[aria-label^="Day 7, week test"]', 700);
      await tap(page, 'a:has-text("Review mistakes")', 700);
      await tap(page, 'nav a:has-text("Path")', 700);
      await onto('Review mistakes, then the path');
      await look(page, 'week-done');
      await tap(page, 'button:has-text("On to week 2")', 600);
      const t = await text(page);
      ok(t.includes('第2週') && (await page.locator('a[aria-label="Day 1, today. Open the day"]').count()) === 1, 'On to week 2 shows week 2, its first day next, got: ' + t.slice(0, 260));
      ok(J((await saved(page)).tests) === J(s.tests), 'and the result is the same as when it was finished');
      await page.context().close();
    }),

    // ---------- 5e. the games once every day is done ----------
    part('the games', async () => {
      const page = await open('2026-12-22', save({ ...doneDays(84), plan: { ...DEC, exam: '2027-07-04', from: 'u12t' } }));
      await tap(page, 'nav a:has-text("Games")', 700);
      const row = await page.evaluate(() => { const all = [...document.querySelectorAll('[role="group"][aria-label="Week"] button')]; const on = all.find((b) => b.getAttribute('aria-pressed') === 'true'); const r = on && on.getBoundingClientRect(); return { n: all.length, on: on && on.textContent.trim(), seen: !!r && r.left >= 0 && r.right <= 390 }; });
      ok(J(row) === J({ n: 12, on: '第12週', seen: true }), 'every day done: the games have all 12 weeks, the last picked and in view, got ' + J(row));
      await page.context().close();
    }),

    // ---------- 6. the calendar and the plan, day by day, for three years ----------
    part('the calendar', async () => {
      const page = await open('2026-12-22');
      const days = Array.from({ length: 1100 }, (_, i) => new Date(Date.parse('2026-10-01') + i * 864e5).toISOString().slice(0, 10));
      const got = await page.evaluate((ds) => ds.map((d) => window.ykCourse.examDates(d).map((x) => x.date)), days);
      const wrong = days.filter((d, i) => J(got[i]) !== J(exams(d)));
      ok(!wrong.length, 'the coming exams on each day of three years, wrong on ' + wrong.slice(0, 5));
      // a plan being changed: any exam still to come, its own always among them
      const own = ['2026-12-06', '2027-07-04', '2027-12-05', '2028-12-03', '2027-03-14'];
      const kept = await page.evaluate(([ds, ks]) => ks.map((k) => ds.map((d) => window.ykCourse.examDates(d, k).map((x) => x.date))), [days, own]);
      const off = [];
      own.forEach((k, a) => days.forEach((d, i) => {
        const want = exams(d, 3, 1);
        if (k > d && !want.includes(k)) { want[2] = k; want.sort(); }
        if (J(kept[a][i]) !== J(want)) off.push([k, d, kept[a][i]]);
      }));
      ok(!off.length, 'the exams a plan being changed can aim at, wrong: ' + J(off.slice(0, 3)));
      const bad = await page.evaluate((ds) => {
        const C = window.ykCourse; const res = [];
        ['N5', 'N4', 'N3', 'N2'].forEach((lv) => C.withLevel(lv, () => {
          const all = C.sessions();
          ds.forEach((d) => C.examDates(d).forEach((x) => [0, 1, 20, all.length - 1].forEach((n) => ['fit', 'steady'].forEach((pace) => [false, true].forEach((early) => {
            const ahead = early ? all.slice(n + 3, n + 9).map((s) => s.id) : [];
            const p = C.plan(Object.assign({ start: d, exam: x.date, pace }, n ? { from: all[n].id } : {}, ahead.length ? { ahead } : {}));
            const laid = p.slice(n).filter((s) => !ahead.includes(s.id));
            const order = p.every((s, i) => !i || s.date >= p[i - 1].date);
            const gap = laid.some((s, i) => i && C.daysBetween(laid[i - 1].date, s.date) > 1);
            if (p.length !== all.length || !order || gap || laid[0].date !== d || (n && p[n - 1].date >= d) || (pace === 'fit' && C.daysBetween(laid[laid.length - 1].date, x.date) < 7)) res.push([lv, d, x.date, n, pace, early]);
          })))));
        }));
        return res;
      }, days.filter((_, i) => i % 9 === 0));
      ok(!bad.length, 'a plan starts today, runs in order with no day left out, and leaves the last week free, wrong: ' + J(bad.slice(0, 3)));
      // the same sessions left, one day fewer to the exam: never fewer a day, and always some days for the mock exams
      const easier = await page.evaluate(() => {
        const C = window.ykCourse; const res = []; const exam = '2027-07-04';
        C.withLevel('N2', () => {
          const all = C.sessions();
          [2, 5, 24, 54, 84].forEach((n) => {
            let was = 0;
            for (let left = 130; left >= 1; left--) {
              const start = C.addDays(exam, -left);
              const laid = C.plan({ start, exam, pace: 'fit', from: all[all.length - n].id }).slice(-n);
              const on = {}; laid.forEach((s) => { on[s.date] = (on[s.date] || 0) + 1; });
              const most = Math.max(...Object.values(on));
              const free = C.daysBetween(laid[n - 1].date, exam);
              if (most < was || free < (left >= 14 ? 7 : Math.floor(left / 2)) || laid[n - 1].date >= exam) res.push([n, left, was, most, free]);
              was = most;
            }
          });
        });
        return res;
      });
      ok(!easier.length, 'a plan made a day later never asks for less, nor uses up the days for mock exams, wrong ([left, days, before, now, free]): ' + J(easier.slice(0, 4)));
      await page.context().close();
    }),

    // ---------- 6b. what the goal screen says of a plan is what the plan holds ----------
    part('the note', async () => {
      const page = await open('2026-12-22');
      const r = await page.evaluate(async () => {
        const C = window.ykCourse; C.needSound = () => {};
        const stage = document.getElementById('yk-stage'); preact.render(null, stage);
        const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        const say = (d) => Number(d.slice(8)) + ' ' + MONTHS[d.slice(5, 7) - 1];
        const wait = () => new Promise((go) => setTimeout(go, 0));
        const kinds = {}; const bad = [];
        const button = (t) => [...stage.querySelectorAll('a, button')].find((e) => e.textContent.includes(t));
        /* the note on screen against the plan the button saves */
        const check = (what, state, patch) => {
          const note = ([...stage.querySelectorAll('div')].filter((e) => /^(One session|Each unit|\d+ sessions|Every session)/.test(e.textContent)).pop() || {}).textContent || '(none)';
          C.setLevel(patch.level);
          const laid = C.plan(patch.plan).filter((s) => !C.complete(state, s));
          const on = {}; laid.forEach((s) => { on[s.date] = (on[s.date] || 0) + 1; });
          const most = Math.max(0, ...Object.values(on));
          const last = laid.length ? laid[laid.length - 1].date : null; const exam = patch.plan.exam;
          const before = laid.filter((s) => s.date < exam);
          let m; let right = false; let kind = '?';
          if (/^Every session is done\./.test(note)) { kind = 'all done'; right = !laid.length; }
          else if (/^One session left, /.test(note)) { kind = 'one left'; right = laid.length === 1; }
          else if ((m = note.match(/^(?:One session a day for the (\d+) left|Each unit: 6 study days, then a timed week test\. One session a day, (\d+) in all): the last on (\d+ \w+), (?:(\d+) days|the day) before the exam\.$/))) { kind = m[1] ? 'a day each, left' : 'a day each, all'; right = +(m[1] || m[2]) === laid.length && most === 1 && m[3] === say(last) && +(m[4] || 1) === C.daysBetween(last, exam) && !!m[1] === C.sessions().some((s) => C.complete(state, s)); }
          else if ((m = note.match(/^(\d+) sessions(?: left)?, all (today|tomorrow)\.(?: The last day is kept for mock exams\.)?$/))) { kind = 'all in a day'; right = +m[1] === laid.length && most === laid.length && last === C.addDays(C.today(C.now()), m[2] === 'today' ? 0 : 1) && /kept/.test(note) === (C.daysBetween(last, exam) === 2); }
          else if ((m = note.match(/^(\d+) sessions(?: left,)? in (\d+) days: (?:up to (\d+) a day|some days have two)\.(?: The last (?:(\d+) days are|(week) is|(day) is) kept for mock exams\.)?$/))) { kind = m[3] ? 'up to so many' : 'some have two'; right = +m[1] === laid.length && +m[2] === C.daysBetween(patch.plan.start, last) + 1 && +(m[3] || 2) === most && (m[5] ? 7 : m[6] ? 1 : +(m[4] || 0)) === C.daysBetween(last, exam) - 1; }
          else if ((m = note.match(/^One session a day\. By the exam you reach unit (\d+) of (\d+); the rest carries on afterwards\.$/))) { kind = 'as far as unit'; right = last >= exam && +m[1] === (before.length ? before[before.length - 1].unit : laid[0].unit) && +m[2] === C.units().length && most === 1; }
          kinds[kind] = (kinds[kind] || 0) + 1;
          if (!right) bad.push(what + ': "' + note + '" for ' + JSON.stringify(patch.plan) + ', ' + laid.length + ' left, most ' + most + ', last ' + last);
        };
        /* a plan changed, at every level, with more or less done and more or less time */
        const today = '2027-03-10';
        window.__ykNow = Date.parse(today + 'T09:00:00');
        for (const lv of ['N5', 'N4', 'N3', 'N2']) {
          C.setLevel(lv); const all = C.sessions();
          for (const did of [0, 1, 13, 30, all.length - 1, all.length]) for (const left of [1, 2, 3, 5, 8, 13, 14, 15, 20, 27, 40, 61, 100, 194]) for (const pace of ['fit', 'steady']) for (const ahead of [0, 1]) {
            const done = {}; const tests = {};
            all.slice(0, did).forEach((s) => { if (s.kind === 'test') tests[s.id] = { score: 9, of: 12 }; else done[s.id] = { g: 3, k: 1, r: 1 }; });
            const exam = C.addDays(today, left);
            const state = Object.assign(C.fresh(), { started: true, level: lv, plan: { start: C.addDays(today, ahead - did), exam, pace, minutes: 30 }, done, tests });
            const next = (C.setLevel(lv), C.status(state, C.now())).next;
            let patch = null;
            window.YK.mount('Goal', { app: C.view(state), go() {}, save(p) { patch = p; }, menu() {}, switchLevel() {}, guard() {} }, stage);
            button('Update the plan').click();
            const what = [lv, did + ' done', left + ' days', pace, ahead ? 'done today' : 'due today'].join(', ');
            check(what, state, patch);
            const start = next && next.date > today && left > 1 ? C.addDays(today, 1) : today;
            if (patch.plan.start !== start || patch.plan.exam !== exam || patch.plan.pace !== pace) bad.push(what + ': the plan is ' + JSON.stringify(patch.plan) + ', wanted from ' + start + ' to ' + exam);
            window.preact.render(null, stage);
          }
        }
        /* a first goal, on a day of each fortnight for a year and a half */
        for (let k = 0; k < 40; k++) for (const lv of ['N5', 'N2']) {
          const d = C.addDays('2026-12-22', k * 14 + (k % 5)); window.__ykNow = Date.parse(d + 'T09:00:00');
          const state = C.fresh(); let patch = null;
          window.YK.mount('Goal', { app: C.view(state), go() {}, save(p) { patch = p; }, menu() {}, switchLevel() {}, guard() {} }, stage);
          button(lv).click(); await wait();
          button('Paint the first eye').click(); await wait();
          button('はじめる').click();
          check('first goal, ' + lv + ' on ' + d, state, patch);
          window.preact.render(null, stage);
        }
        return { kinds, bad };
      });
      ok(!r.bad.length, 'the note says what the plan holds; ' + r.bad.length + ' wrong, such as ' + J(r.bad.slice(0, 4)));
      ok(['all done', 'one left', 'a day each, left', 'a day each, all', 'up to so many', 'some have two', 'all in a day', 'as far as unit'].every((k) => r.kinds[k] > 0), 'every kind of note was seen, got ' + J(r.kinds));
      await page.context().close();
    }),

    // ---------- 7. the week path in every week of every level, on each day of it: nothing covers another ----------
    part('every week', async () => {
      const page = await open('2026-12-22');
      const r = await page.evaluate(() => {
        const C = window.ykCourse; C.needSound = () => {};
        const stage = document.getElementById('yk-stage'); preact.render(null, stage);
        const still = document.createElement('style'); still.textContent = '*{animation:none!important;transition:none!important}'; document.head.appendChild(still);
        const box = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
        const words = (e) => { const x = document.createRange(); x.selectNodeContents(e); return box(x); };
        const meet = (a, b) => a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1;
        /* of nine places on a button, how many a tap would find it at */
        const free = (e) => { const b = e.getBoundingClientRect(); let n = 0; [0.15, 0.5, 0.85].forEach((x) => [0.15, 0.5, 0.85].forEach((y) => { const t = document.elementFromPoint(b.left + b.width * x, b.top + b.height * y); if (t && (t === e || e.contains(t))) n += 1; })); return n; };
        const bad = []; let n = 0;
        for (const lv of ['KANA', 'N5', 'N4', 'N3', 'N2']) {
          C.setLevel(lv); const all = C.sessions(); const weeks = C.units().length;
          for (let w = 1; w <= weeks; w++) for (let d = 0; d <= 7; d++) for (const when of ['before the exam', 'after it']) {
            if (lv === 'KANA' && when === 'after it') continue;
            C.setLevel(lv);
            const did = (w - 1) * 7 + d; const done = {}; const tests = {};
            all.slice(0, did).forEach((s) => { if (s.kind === 'test') tests[s.id] = { score: 9, of: 12 }; else done[s.id] = { g: 3, k: 1, r: 1 }; });
            /* all seven days done: the learner is still on the week test; the last week is the end of the course */
            const cur = d === 7 && w < weeks ? all[did - 1].id : null;
            const state = Object.assign(C.fresh(), { started: true, level: lv, plan: { start: '2026-10-11', exam: lv === 'KANA' ? null : when === 'after it' ? '2026-12-06' : '2027-07-04', pace: lv === 'KANA' ? 'steady' : 'fit' }, done, tests, cur });
            window.YK.mount('Main', { app: C.view(state), go() {}, save() {}, menu() {}, switchLevel() {} }, stage);
            n += 1;
            const say = (t) => bad.push(lv + ' week ' + w + ', ' + d + ' days done, ' + when + ': ' + t);
            const nav = document.querySelector('nav[aria-label="Main"]'); const foot = box(nav).t;
            if ([...nav.querySelectorAll('a')].some((a) => free(a) < 9)) say('a tab is covered');
            const card = [...stage.querySelectorAll('div')].find((e) => e.style.width === '224px' && e.style.position === 'absolute');
            const c = card && box(card);
            if (!card) { say('no card'); continue; }
            const head = box(stage.querySelector('[role="img"][aria-label^="Stamp card"]').parentElement).b;
            if (c.b > foot || c.t < head) say('the card is over the tab bar or the week’s own card');
            [...card.querySelectorAll('a, button')].concat(card.firstElementChild).forEach((e) => { if (e.scrollWidth > e.clientWidth + 1) say('cut off in the card: ' + e.textContent.trim()); });
            const spots = [...stage.querySelectorAll('a[aria-label^="Day "], div[role="img"][aria-label^="Day "]')];
            if (spots.length !== 7) say(spots.length + ' days on the path');
            spots.forEach((e) => {
              const f = free(e); const name = e.getAttribute('aria-label');
              if (f < (e.tagName !== 'A' ? 5 : /today/.test(name) ? 6 : 8)) say(name + ' is covered (' + f + ' of 9)');
              if (box(e).b > foot) say(name + ' is under the tab bar');
            });
            const names = [...stage.querySelectorAll('div')].filter((e) => e.style.position === 'absolute' && e.style.maxWidth);
            names.forEach((e, i) => {
              const b = words(e); const t = e.textContent.trim();
              if (meet(b, c)) say('under the card: ' + t);
              if (b.r > 390) say('off the screen: ' + t);
              names.slice(i + 1).forEach((f) => { if (meet(b, words(f))) say('two names meet: ' + t + ' / ' + f.textContent.trim()); });
              spots.forEach((f) => { if (meet(b, box(f))) say('on a day: ' + t + ' / ' + f.getAttribute('aria-label')); });
            });
            /* and it says the right thing */
            const text = card.textContent.replace(/\s+/g, ' ');
            const want = d === 7 && w < weeks ? 'On to week ' + (w + 1) : when === 'after it' ? 'Next exam' : d < 6 ? 'はじめる' : d === 6 ? (C.plan(state.plan)[did].date <= '2026-12-22' ? 'Today is the week test. Tap 試.' : 'The week test is next. Tap 試.') : lv === 'KANA' ? 'On to N5' : 'Every session is done.';
            if (!text.includes(want)) say('the card should say "' + want + '", got "' + text + '"');
            if (when === 'after it' && d < 7 && !text.includes(d === 6 ? 'The week test is still open: tap 試.' : 'Day ' + (d + 1) + ' is still open: tap ' + (d + 1) + '.')) say('the card should say which day is open, got "' + text + '"');
          }
        }
        return { n, bad };
      });
      ok(r.n === 4 * 8 + 42 * 16, 'every week of the five levels was looked at, ' + r.n + ' paths');
      ok(!r.bad.length, 'the week path, every week: ' + r.bad.length + ' of ' + r.n + ' wrong, such as ' + J(r.bad.slice(0, 6)));
      await page.context().close();
    }),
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
