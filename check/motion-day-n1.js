// The motion of the day and the week (SPEC 5: M3, M4, M10, M11, M12) and the review fixes in Today, WeekTest and Review
// (findings-wpm2), in the N1 app build, on the sample plan:
//   1. M3 and M4 (SPEC 6, WPM condition 3, Today's part): day 17 with its grammar, kanji and listening done; its reading
//      answered and finished -> on Today the reading row's 済 presses in (yk-m-press, no other row's), the 完了 card's
//      済 stamps once with six ink dots (yk-m-dot), Yaoki rises from behind the card and hops (yk-m-rise, yk-m-hop) with
//      ひと息; back to the path and in again: none of it plays again (fx is taken once), the cameo is there, still; ひと息
//      opens the games' pick in Round with now.from 'Today' (the hub when no game is open); M1 breathes the cameo's
//      Yaoki with &motion=1 only;
//   2. M10, M11 and the full card (conditions 5 and 7, design-5, design-6): week 3's test with the week otherwise done,
//      answered at 80% or more -> the はなまる ring draws (yk-m-leg) inside the frame, the area bars grow 80 ms apart
//      (yk-m-grow), the seven stamps of the full card press in turn (yk-m-press, 70 ms apart), and a tap on the result
//      ends them at once; a weak area of 漢字読み links to its game (苦手をゲームで: Round, daruma, おまかせ, from
//      WeekTest) when the game is open, and not otherwise;
//   3. M12 (condition 8): a mistake at step 2 answered right -> the third pip pops (yk-m-pip) and 卒業 lands in place
//      of "in a row"; design-3: a right answer pops the chosen option (yk-m-good), a wrong one shakes it (yk-m-shake);
//   4. reduced motion (condition 9) for 1, 2 and 3: 50 ms after each moment nothing runs and every element is at rest;
//   5. the review fixes: journey-1 (a review day's reading and listening on Today, counted and needed for the stamp;
//      the mixed review's 42 and an older plan's 51 questions through WeekTest's clock, progress and result), journey-4
//      (the notebook's line on Today, to the Notebook), journey-6 (the week's mistakes first, the intro says so),
//      journey-19 (a weak spot from two questions of a type or more), design-4 (the parts counted in the stamp note),
//      design-12 (the 完了 stamp only once), design-20 (a past day's label; the week's card on a test, empty or older
//      review day), a11y-13 (the steps' state and the next card in words), engine-13 (a review dated by ykdate), a11y-2
//      (underlines and the 漢字読み note for a screen reader), a11y-4 (one polite live region and what it says), a11y-10
//      (WeekTest's clock times app.prefs.time, 1.5, 2 or none; the 30 seconds warning once), a11y-6 (language marks),
//      design-16 (data-press; Review's chosen option pressed), design-21 (no text under 11 px), and CONTRACTS 6 (a
//      Review listening clip missing offline: the notice, Retry, the replies kept locked).
// Every state is inspected (OUT and SMALL fail; PAD is a warning) and the console stays clean. Screenshots:
// check/out/md-*.png. Prints MOTION DAY PASS.
// usage: YK_LEVEL=N1 bash run-app.sh motion-day-n1.js
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const { openBoard, inspect, out } = require('./rt-check.js');
const { course, clips } = require('./level.js');

const TODAY = '2026-11-18';
const N = course(TODAY);
const enc = (o) => encodeURIComponent(JSON.stringify(o));
const J = (x) => JSON.stringify(x);
let fails = 0;
let pads = 0;
const notes = [];
const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } return !!cond; };
const note = (msg) => { notes.push(msg); console.log('  note: ' + msg); };
const allLogs = [];

/* ---------- the plans ---------- */
const DEMO = N.demo();
const copy = (p) => JSON.parse(JSON.stringify(p));
const DONE = (x) => (x.t === 1 ? { t: 1 } : x.t === 2 ? { v: 1, r: 1, l: 1 } : { g: 3, k: 1, r: 1, l: 1 });
/* day 17 (week 3, day 4, 11 Oct) with all but its reading done */
const D17 = 17;
const p17 = copy(DEMO);
p17.days[D17].p = { g: 3, k: 1, l: 1 };
p17.open = D17;
/* week 3 with every day but its test done (day 20 is the test) */
const WT = 20;
const pWeek = copy(DEMO);
for (let i = 14; i < WT; i++) pWeek.days[i].p = DONE(pWeek.days[i]);
pWeek.open = WT;
/* the first review day (a reading and a listening again), and an older plan's review day without them */
const RV = DEMO.days.findIndex((x) => x.t === 2);
const pOld = copy(DEMO);
pOld.days[RV + 1].r = -1;
pOld.days[RV + 1].l = -1;
/* a re-planned plan, and its first empty day */
const replanned = N.replan(DEMO, { exam: DEMO.exam, pace: 45 });
const EMPTY = replanned.days.findIndex((x) => N.empty(x));

/* a question as the screens show it: options the bank could not fill are left out, the answer counted again */
const tidy = (q) => {
  const keep = q.options.map((o, k) => ({ o, k: k + 1 })).filter((x) => x.o != null && x.o !== '');
  return { src: q.src, answer: keep.findIndex((x) => x.k === q.answer) + 1, n: keep.length, type: q.type, review: !!q.review, labels: keep.map((x) => N.plain(x.o)) };
};
/* mistakes due on a day (made two days before) */
const dueMarks = (day) => {
  const T = Date.parse(N.add(day, -2) + 'T09:00:00Z');
  const lid = N.lessons[15].id;
  return [
    { src: 'k.' + DEMO.days[16].k[0] + '.0', wrong: 'さんぷ', at: T },
    { src: 'w.' + DEMO.days[16].w[0], wrong: 'いくぶん', at: T - 1000 },
    { src: 'g.' + lid + '.d0', wrong: 'とあれば', at: T - 2000 },
    { src: 'g.' + lid + '.s', wrong: '順番', at: T - 3000 },
    { src: 'g.' + lid + '.x2', wrong: '紹介された', at: T - 4000 },
    { src: 'r.' + lid, wrong: '回り道', at: T - 5000 },
    { src: 'l.' + lid, wrong: '手伝って', at: T - 6000 },
  ];
};

/* ---------- the page ---------- */
/* o: reduced (prefers-reduced-motion), motion (&motion=1: the idle loops), clock (Playwright's clock), prefs (app.prefs:
   given as &prefs=, and put into the Shell's app by the test when this build's Shell does not pass it yet) */
let prefsPatched = false;
async function open(browser, q, o = {}) {
  const prep = async (page) => {
    if (o.reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
    if (o.clock) await page.clock.install();
    if (o.prefs) {
      await page.route('**/assets/screens.js', async (route) => {
        const res = await route.fetch();
        let body = await res.text();
        const line = (body.match(/const app = \{ g: s\.g[^;]*;/) || [''])[0];
        if (line && !/prefs/.test(line)) {
          prefsPatched = true;
          body = body.replace(line, line.replace(/ \};$/, ", prefs: (() => { try { return JSON.parse(new URLSearchParams(location.search).get('prefs')); } catch (e) { return null; } })() };"));
        }
        await route.fulfill({ response: res, body });
      });
    }
  };
  const url = 'TShell.dc.html?' + q + (o.motion ? '&motion=1' : '') + (o.prefs ? '&prefs=' + enc(o.prefs) : '');
  const { page, logs } = await openBoard(browser, url, '', prep);
  allLogs.push([q.slice(0, 40), logs]);
  return page;
}
/* the names of the animations on the elements a selector finds, and inside them */
const animsIn = (page, sel, running) => page.evaluate(([s, run]) => {
  const roots = [...document.querySelectorAll(s)];
  return document.getAnimations().filter((a) => {
    const t = a.effect && a.effect.target;
    return t && roots.some((r) => r === t || r.contains(t)) && (!run || a.playState === 'running');
  }).map((a) => a.animationName || 'web');
}, [sel, !!running]);
/* finite animations still running (the endless idle loops left out) */
const running = (page) => page.evaluate(() => document.getAnimations().filter((a) => {
  const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
  return a.playState === 'running' && t && t.iterations !== Infinity;
}).map((a) => a.animationName || 'web'));
const settle = (page, timeout = 4000) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity), null, { timeout, polling: 30 }).catch(() => {});
const text = (page) => page.evaluate(() => document.querySelector('#yk-stage').innerText.replace(/\s+/g, ' '));
/* a transform at rest: none, or the identity matrix an animation's last frame leaves */
const IDENTITY = /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/;
const has = async (page, s) => (await text(page)).includes(s);
const say = (page) => page.evaluate(() => { const r = document.querySelectorAll('#yk-stage [role="status"][aria-live="polite"]'); return r.length === 1 ? r[0].textContent : '<' + r.length + ' regions>'; });
const shell = (page) => page.evaluate(() => (window.ykShell ? JSON.parse(JSON.stringify(window.ykShell.state(), (k, v) => (k === 'fx' ? undefined : v))) : null));
/* text a learner sees under 11 px (design-21): ruby and visually hidden text left out */
const tiny = (page) => page.evaluate(() => [...document.querySelectorAll('#yk-stage *')].filter((el) => {
  if (el.closest('.yk-sr') || el.closest('rt') || el.closest('svg')) return false;
  if (![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && parseFloat(getComputedStyle(el).fontSize) < 10.95;
}).map((el) => el.textContent.trim().slice(0, 16) + ' ' + getComputedStyle(el).fontSize));
/* the inspector, and a screenshot: OUT and SMALL fail, PAD is counted */
async function look(page, name, wait = true) {
  if (wait) await settle(page);
  const info = await inspect(page);
  await page.screenshot({ path: path.join(out, 'md-' + name + '.png') });
  ok(!info.errors.length && !info.issues.length && !info.unresolved, name + ': the inspector found ' + J(info.errors.concat(info.issues)) + (info.unresolved ? ' and ' + info.unresolved + ' unresolved holes' : ''));
  if (info.pad.length) { pads += info.pad.length; console.log('  PAD WARNING ' + name + ': ' + info.pad.join('; ')); }
  const small = await tiny(page);
  ok(!small.length, name + ': text under 11 px (design-21): ' + J(small));
}
const click = async (page, sel, wait = 350) => { await page.locator(sel).first().click({ timeout: 5000 }); await page.waitForTimeout(wait); };
/* a WeekTest run, answered by index: wrong(n) gives a wrong option for question n */
async function runTest(page, qs, wrong = () => false, each) {
  await page.locator('button:has-text("はじめる"), button:has-text("もう一度")').first().click({ timeout: 5000 });
  for (let n = 0; n < qs.length; n++) {
    if (each) await each(n);
    const q = qs[n];
    await page.locator('button[aria-pressed]').nth((wrong(n) ? q.answer % q.n : q.answer - 1)).click({ timeout: 5000 });
    await page.locator(n === qs.length - 1 ? 'button:has-text("Finish")' : 'button:has-text("Next")').click({ timeout: 5000 });
  }
  await page.waitForFunction(() => document.querySelector('#yk-stage').innerText.includes('Correct answers'), null, { timeout: 5000 });
}

/* ---------- 1. Today: a part done, the day done (M3, M4), and once only ---------- */
async function todayMoments(browser, reduced) {
  const tag = reduced ? ' (reduced motion)' : '';
  console.log('Today: M3 and M4' + tag);
  const page = await open(browser, 'screen=Today&ykdate=' + TODAY + '&plan=' + enc(p17), { reduced });
  if (!reduced) {
    ok(await has(page, '3 of 4 done. Finish the last one to stamp day 4 on your card.'), 'today: the stamp note should count the parts done (design-4), got ' + J((await text(page)).slice(-140)));
    ok((await page.locator('a[aria-label^="Reading:"][aria-label$=", next"]').count()) === 1, 'today: the reading card should be named as the next one (a11y-13)');
  }
  const v = N.view(p17, D17);
  await click(page, 'a[aria-label^="Reading:"]', 700);
  await click(page, `button[aria-pressed] >> nth=${v.reading.item.answer - 1}`, 200);
  await click(page, 'button:has-text("Check")', 500);
  await page.locator('a:has-text("Next")').first().click({ timeout: 5000 });
  await page.waitForFunction(() => document.querySelector('#yk-stage').innerText.includes('完了'), null, { timeout: 5000 });
  if (reduced) {
    await page.waitForTimeout(50);
    ok(!(await running(page)).length, 'today' + tag + ': nothing should run 50 ms after the day is done, got ' + J(await running(page)));
    const rest = await page.evaluate(() => {
      const st = (el) => (el ? { o: getComputedStyle(el).opacity, s: getComputedStyle(el).scale, t: getComputedStyle(el).transform } : null);
      const row = [...document.querySelectorAll('a[aria-label^="Reading:"] div')].find((d) => d.textContent === '済');
      const yk = document.querySelector('svg[aria-label="Yaoki, glad the day is done"]');
      const dot = document.querySelector('svg[viewBox="-45 -45 90 90"] circle');
      return { row: st(row), rise: st(yk && yk.parentElement), dot: st(dot), go: st([...document.querySelectorAll('a')].find((a) => a.textContent.includes('ひと息'))) };
    });
    ok(rest.row && rest.row.o === '1' && /^(none|1)$/.test(rest.row.s), 'today' + tag + ': the reading 済 should be at rest, got ' + J(rest.row));
    ok(rest.rise && rest.rise.o === '1' && IDENTITY.test(rest.rise.t) && rest.go && rest.go.o === '1' && IDENTITY.test(rest.go.t), 'today' + tag + ': Yaoki and ひと息 should be there, got ' + J(rest));
    ok(rest.dot && rest.dot.o === '0', 'today' + tag + ': the ink dots should be gone, got ' + J(rest.dot));
    await look(page, 'today-done-reduced');
    await page.close();
    return;
  }
  await page.waitForTimeout(80);
  const press = await animsIn(page, 'a[aria-label^="Reading:"]');
  ok(press.includes('yk-m-press'), 'M3: the reading row\'s 済 should press in, got ' + J(press));
  const others = (await animsIn(page, 'a[aria-label^="Kanji and words:"]')).concat(await animsIn(page, 'a[aria-label^="Listening:"]'), await animsIn(page, 'a[aria-label^="Grammar:"]'));
  ok(!others.includes('yk-m-press'), 'M3: only the part just done presses in, got ' + J(others));
  const day = await page.evaluate(() => document.getAnimations().map((a) => a.animationName));
  ok(day.filter((n) => n === 'yk-m-dot').length === 6, 'M4: six ink dots should burst, got ' + J(day));
  ok(day.filter((n) => n === 'yk-m-rise').length === 2 && day.includes('yk-m-hop'), 'M4: Yaoki and ひと息 should rise, and Yaoki hop, got ' + J(day));
  ok(day.filter((n) => n === 'yk-stamp').length === 1, 'design-12: the 完了 card\'s 済 should stamp once now, got ' + J(day));
  await page.waitForTimeout(420);
  await page.screenshot({ path: path.join(out, 'md-today-done-moving.png') });
  await look(page, 'today-done');
  /* the cameo sits above the card, inside the frame, the link at least 44 px */
  const cam = await page.evaluate(() => {
    const a = [...document.querySelectorAll('a')].find((x) => x.textContent.includes('ひと息'));
    /* the card: the title's column, then the card that holds it */
    const title = [...document.querySelectorAll('#yk-stage div[lang="ja"]')].find((d) => /日目 完了！$/.test(d.textContent.trim()));
    const card = title && title.parentElement && title.parentElement.parentElement;
    return a && card ? { a: a.getBoundingClientRect().toJSON(), card: card.getBoundingClientRect().top } : null;
  });
  ok(cam && cam.a.bottom <= cam.card && cam.a.height >= 44, 'M4: ひと息 should sit above the 完了 card, got ' + J(cam));
  /* back to the path, and in again: nothing plays again (take once), and the cameo is there, still */
  await click(page, 'a:has-text("もどる")', 700);
  await click(page, 'a[aria-label^="Day 4 of week 3"]', 900);
  await page.waitForTimeout(120);
  const again = await page.evaluate(() => document.getAnimations().map((a) => a.animationName).filter((n) => n && n !== 'yk-in'));
  ok(!again.length, 'M3, M4: a later visit plays nothing again, got ' + J(again));
  ok((await page.locator('svg[aria-label="Yaoki, glad the day is done"]').count()) === 1 && (await page.locator('a:has-text("ひと息")').count()) === 1, 'M4: the cameo and ひと息 should stay on the done day');
  /* ひと息: the games' pick straight into Round; the hub when no game is open yet */
  const pick = await page.evaluate(() => { try { return window.ykGames.pick(window.ykShell.state(), window.ykN1.today()); } catch (e) { return 'error ' + e.message; } });
  await click(page, 'a:has-text("ひと息")', 900);
  const after = await shell(page);
  if (pick && pick.g) ok(after.screen === 'Round' && after.games && after.games.now && after.games.now.from === 'Today' && after.games.now.g === pick.g, 'M4: ひと息 should open the pick (' + pick.g + ') in Round from Today, got ' + J(after.games && after.games.now));
  else {
    ok(after.screen === 'Games', 'M4: with no game open, ひと息 should open the hub, got ' + after.screen);
    note('no game is open in this build: ひと息 opened the hub; Round is checked with a game the test picks (the probe)');
    await click(page, 'nav a[href="Main.dc.html"]', 800).catch(() => {});
    const st = await shell(page);
    if (st.screen === 'Main') {
      await click(page, 'a[aria-label^="Day 4 of week 3"]', 900);
      await page.evaluate(() => { window.ykGames.pick = () => ({ g: 'probe', mode: 'mix', set: '', day: '', stage: '' }); });
      await click(page, 'a:has-text("ひと息")', 900);
      const r = await shell(page);
      ok(r.screen === 'Round' && r.games && r.games.now && r.games.now.from === 'Today' && r.games.now.g === 'probe', 'M4: ひと息 should open Round with now.from Today, got ' + J(r.screen) + ' ' + J(r.games && r.games.now));
    } else ok(false, 'M4: could not get back to the path from the hub to try ひと息 again (screen ' + st.screen + ')');
  }
  await page.close();
}

/* ---------- 2. Today: the review fixes ---------- */
async function todayFixes(browser) {
  console.log('Today: the review fixes');
  /* M1: the cameo breathes and blinks with &motion=1, and is still in plain test mode */
  const done16 = copy(DEMO);
  done16.open = 16;
  let page = await open(browser, 'screen=Today&ykdate=' + TODAY + '&plan=' + enc(done16), { motion: true });
  const idle = await animsIn(page, 'svg[aria-label="Yaoki, glad the day is done"]');
  ok(idle.includes('yk-m-breathe') && idle.includes('yk-m-blink'), 'M1: the cameo\'s Yaoki should breathe and blink with &motion=1, got ' + J(idle));
  /* design-12: a done day opened afresh: the 完了 済 does not stamp */
  const stamp = await page.evaluate(() => document.getAnimations().map((a) => a.animationName).filter((n) => n === 'yk-stamp' || n === 'yk-m-dot' || n === 'yk-m-rise'));
  ok(!stamp.length, 'design-12: an old done day should not stamp again, got ' + J(stamp));
  await page.close();
  page = await open(browser, 'screen=Today&ykdate=' + TODAY + '&plan=' + enc(done16));
  ok(!(await animsIn(page, 'svg[aria-label="Yaoki, glad the day is done"]')).length, 'M1: in plain test mode (yk-still) the cameo is still');
  /* design-20: a day before today is labelled as such */
  ok(await has(page, '39日前の見開き 39 DAYS AGO'), 'design-20: day 16 seen on 18 Nov should be 39日前の見開き, got ' + J((await text(page)).slice(0, 80)));
  await page.close();
  page = await open(browser, 'screen=Today&ykdate=' + N.add(DEMO.days[16].d, 1) + '&plan=' + enc(done16));
  ok(await has(page, "昨日の見開き YESTERDAY'S SPREAD"), 'design-20: the day before should be 昨日の見開き');
  await page.close();
  page = await open(browser, 'screen=Today&ykdate=' + DEMO.days[16].d + '&plan=' + enc(done16));
  ok(await has(page, "今日の見開き TODAY'S SPREAD"), 'design-20: today should keep 今日の見開き');
  await page.close();

  /* a11y-13 and a11y-6: the steps' state in words, the current one marked, the grammar card named in English */
  const g1 = copy(DEMO);
  g1.days[D17].p = { g: 1, k: 1 };
  g1.open = D17;
  page = await open(browser, 'screen=Today&ykdate=' + TODAY + '&plan=' + enc(g1));
  const steps = await page.evaluate(() => [...document.querySelectorAll('#yk-stage div[aria-current]')].map((d) => ({ cur: d.getAttribute('aria-current'), text: d.textContent.replace(/\s+/g, ' ').trim() })));
  ok(steps.length === 3 && /Learn, done$/.test(steps[0].text) && steps[1].cur === 'step' && /Drill, now$/.test(steps[1].text) && /Exam-style, to do$/.test(steps[2].text), 'a11y-13: the steps should say done, now and to do, the current one aria-current="step", got ' + J(steps));
  const gname = await page.locator('a[aria-label^="Grammar:"]').getAttribute('aria-label');
  ok(gname === 'Grammar: 3 patterns. Open the teach page, next' && !/[\u3040-\u30ff\u4e00-\u9fff]/.test(gname), 'a11y-6, a11y-13: the grammar card should be named in English and as the next, got ' + J(gname));
  ok(await has(page, 'Work down from the top: the next card is outlined.'), 'a11y-13: the hint should say the order, not only the outline');
  ok(await has(page, '1 of 4 done. Finish the other three to stamp day 4 on your card.'), 'design-4: the stamp note should count the parts');
  ok((await page.locator('#yk-stage [data-press]').count()) >= 1, 'design-16: the 3D button should carry data-press');
  await look(page, 'today-steps');
  await page.close();
  const done17 = copy(DEMO);
  done17.days[D17].p = DONE(done17.days[D17]);
  done17.open = D17;
  page = await open(browser, 'screen=Today&ykdate=' + TODAY + '&plan=' + enc(done17));
  const stampLang = await page.evaluate(() => { const el = document.querySelector('[aria-label="Done"]'); const l = el && el.closest('[lang]'); return el ? (l ? l.getAttribute('lang') : 'none') : 'missing'; });
  ok(stampLang !== 'ja' && stampLang !== 'missing', 'a11y-6: the grammar card\'s 済 named "Done" should not sit inside lang="ja", got ' + stampLang);
  await page.close();

  /* journey-1: a review day's reading and listening, counted, and needed for the stamp */
  const rv = (p) => { const q = copy(DEMO); q.days[RV].p = p; q.open = RV; return q; };
  page = await open(browser, 'screen=Today&ykdate=' + TODAY + '&plan=' + enc(rv({})));
  const cards = await page.evaluate(() => [...document.querySelectorAll('#yk-stage a[aria-label]')].map((a) => a.getAttribute('aria-label').split(/[:,]/)[0]).filter((n) => n !== 'Back to the week path'));
  ok(J(cards) === J(['Mixed review', 'Reading', 'Listening', 'Notebook']), 'journey-1: a review day should show the mixed review, the reading, the listening and the notebook, got ' + J(cards));
  ok(await has(page, 'Mixed review · ' + N.testFor(DEMO, RV).length + ' questions') && N.testFor(DEMO, RV).length === 42, 'journey-1: the mixed review should hold 42 questions at 60 minutes');
  ok(await has(page, 'Finish all three parts to stamp day 1 on your card.') && await has(page, 'a reading and a listening item from earlier days'), 'journey-1: the hint and the stamp note should count the three parts, got ' + J((await text(page)).slice(0, 400)));
  ok((await page.locator('a[aria-label^="Reading:"][aria-label*="from an earlier day"]').count()) === 1 && await has(page, 'Reading again'), 'journey-1: the reading should be marked as coming back');
  await look(page, 'today-review');
  await page.close();
  page = await open(browser, 'screen=Today&ykdate=' + TODAY + '&plan=' + enc(rv({ v: 1 })));
  ok(!(await has(page, '完了')) && await has(page, '1 of 3 done'), 'journey-1: with only the mixed review done, the review day is not stamped');
  ok((await page.locator('a[aria-label^="Reading:"][aria-label$=", next"]').count()) === 1, 'journey-1: the reading should be next once the mixed review is done');
  await page.close();
  page = await open(browser, 'screen=Today&ykdate=' + TODAY + '&plan=' + enc(rv({ v: 1, r: 1, l: 1 })));
  ok(await has(page, '1日目 完了'), 'journey-1: with all three done, the review day is stamped');
  await look(page, 'today-review-done');
  await page.close();

  /* journey-4: the notebook's line, open, done and empty; never on a review day (its card) */
  const marks = dueMarks('2026-10-14');
  const nbLine = async (pg) => pg.evaluate(() => { const a = document.querySelector('#yk-stage a[href="Notebook.dc.html"][aria-label^="Notebook:"]'); return a ? { name: a.getAttribute('aria-label'), text: a.textContent.trim(), h: a.getBoundingClientRect().height } : null; });
  const p22 = copy(DEMO);
  p22.open = 22;
  page = await open(browser, 'screen=Today&ykdate=2026-10-14&plan=' + enc(p22) + '&m=' + enc(marks));
  let line = await nbLine(page);
  ok(line && /^7 due in your notebook · about \d+ min ›$/.test(line.text) && /^Notebook: 7 due, about \d+ minutes$/.test(line.name) && line.h >= 44, 'journey-4: a study day should show the notebook\'s line, got ' + J(line));
  await look(page, 'today-due-tight');
  await click(page, '#yk-stage a[href="Notebook.dc.html"][aria-label^="Notebook:"]', 800);
  ok((await shell(page)).screen === 'Notebook', 'journey-4: the line should open the notebook');
  await page.close();
  const d16 = copy(DEMO);
  d16.open = 16;
  page = await open(browser, 'screen=Today&ykdate=2026-10-14&plan=' + enc(d16) + '&m=' + enc(marks));
  line = await nbLine(page);
  ok(line && line.text === '7 due in your notebook ›' && line.h >= 44, 'journey-4: a done day should show the line in its 完了 card, got ' + J(line));
  await look(page, 'today-due-done');
  await page.close();
  const pe = copy(replanned);
  pe.open = EMPTY;
  page = await open(browser, 'screen=Today&ykdate=2026-10-14&plan=' + enc(pe) + '&m=' + enc(marks));
  line = await nbLine(page);
  ok(line && /^7 due in your notebook/.test(line.text), 'journey-4: an empty day should show the line, got ' + J(line));
  ok((await page.locator('[aria-label^="Week 3\'s stamp card"]').count()) === 1, 'design-20: an empty day should show its week\'s stamp card');
  await look(page, 'today-empty');
  await page.close();
  page = await open(browser, 'screen=Today&ykdate=2026-10-14&plan=' + enc(rv({})) + '&m=' + enc(marks));
  ok((await page.locator('a[aria-label="Notebook: 7 due today"]').count()) === 1 && !(await has(page, 'due in your notebook')), 'journey-4: a review day keeps its notebook card, with no line besides');
  await page.close();

  /* design-20: a test day and an older plan's review day show their week's card, with this day's slot */
  const p20 = copy(DEMO);
  p20.open = WT;
  page = await open(browser, 'screen=Today&ykdate=2026-10-14&plan=' + enc(p20));
  const wk = await page.locator('[aria-label^="Week 3\'s stamp card"]').getAttribute('aria-label').catch(() => '');
  ok(/3 of 7 days stamped\. This is day 7$/.test(wk || ''), 'design-20: the test day\'s week card should count the stamps and name its day, got ' + J(wk));
  await look(page, 'today-test');
  await page.close();
  const po = copy(pOld);
  po.open = RV + 1;
  page = await open(browser, 'screen=Today&ykdate=2026-10-14&plan=' + enc(po));
  ok((await page.locator('[aria-label^="Week 9\'s stamp card"]').count()) === 1 && (await page.locator('a[aria-label^="Reading:"]').count()) === 0, 'design-20: an older plan\'s review day shows its week\'s card');
  ok(await has(page, 'Finish the mixed review to stamp day 2'), 'journey-1: "the mixed review" when it is the day\'s one part');
  await look(page, 'today-review-old');
  await page.close();
}

/* ---------- 3. WeekTest: the result's moments (M10, M11, the full card) ---------- */
async function weekMoments(browser, reduced) {
  const tag = reduced ? ' (reduced motion)' : '';
  console.log('WeekTest: M10, M11 and the full card' + tag);
  const qs = N.testFor(pWeek, WT).map(tidy);
  /* one 漢字読み wrong of eight: 25 of 26, no weak spot */
  const k1 = qs.findIndex((q) => q.type === '漢字読み' && !q.review);
  const page = await open(browser, 'screen=WeekTest&ykdate=' + TODAY + '&plan=' + enc(pWeek), { reduced });
  await runTest(page, qs, (n) => n === k1);
  if (reduced) {
    await page.waitForTimeout(50);
    ok(!(await running(page)).length, 'WeekTest' + tag + ': nothing should run 50 ms after the result, got ' + J(await running(page)));
  } else {
    await page.waitForTimeout(60);
    const names = await page.evaluate(() => document.getAnimations().map((a) => a.animationName));
    ok(names.includes('yk-m-leg'), 'M10: the はなまる should draw round the stamp at 80% or more, got ' + J(names));
    ok(names.filter((n) => n === 'yk-m-grow').length === 3, 'M11: the three area bars should grow, got ' + J(names));
    ok(names.filter((n) => n === 'yk-m-press').length === 7, 'design-5: the full card\'s seven stamps should press in, got ' + J(names));
    const delays = await page.evaluate(() => document.getAnimations().filter((a) => a.animationName === 'yk-m-grow' || a.animationName === 'yk-m-press').map((a) => a.animationName + ' ' + Math.round(a.effect.getTiming().delay)));
    ok(J(delays.filter((d) => d.startsWith('yk-m-grow'))) === J(['yk-m-grow 200', 'yk-m-grow 280', 'yk-m-grow 360']), 'M11: the bars 80 ms apart from 200 ms, got ' + J(delays));
    ok(J(delays.filter((d) => d.startsWith('yk-m-press'))) === J([400, 470, 540, 610, 680, 750, 820].map((d) => 'yk-m-press ' + d)), 'design-5: the stamps 70 ms apart, got ' + J(delays));
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(out, 'md-week-result-moving.png') });
    /* a tap on the result ends the sequence at once (design-6) */
    await page.locator('text=By area').first().click();
    await page.waitForTimeout(50);
    ok(!(await running(page)).length, 'design-6: a tap on the result should end its moments, got ' + J(await running(page)));
  }
  const rest = await page.evaluate(() => {
    const ring = document.querySelector('svg[viewBox="-62 -62 124 124"] path');
    /* where the ring is drawn, on the screen: points along it, through the stamp's turn, and half its stroke */
    let box = null;
    if (ring) {
      const m = ring.getScreenCTM();
      const len = ring.getTotalLength();
      const pts = [];
      for (let k = 0; k < 240; k++) { const p = ring.getPointAtLength((len * k) / 240); pts.push({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f }); }
      box = { l: Math.min(...pts.map((p) => p.x)) - 1.5, r: Math.max(...pts.map((p) => p.x)) + 1.5, t: Math.min(...pts.map((p) => p.y)) - 1.5 };
    }
    const list = [...document.querySelectorAll('#yk-stage div')].find((d) => /overflow-y: auto/.test(d.getAttribute('style') || ''));
    const lb = list ? list.getBoundingClientRect() : null;
    const bars = document.getAnimations().filter((a) => a.animationName === 'yk-m-grow').map((a) => getComputedStyle(a.effect.target).transform);
    const cells = document.getAnimations().filter((a) => a.animationName === 'yk-m-press').map((a) => getComputedStyle(a.effect.target).opacity + '/' + getComputedStyle(a.effect.target).scale);
    return { off: ring ? getComputedStyle(ring).strokeDashoffset : null, ring: box, list: lb && { l: lb.left, r: lb.right, t: lb.top }, sx: list ? list.scrollWidth - list.clientWidth : -1, bars, cells };
  });
  ok(rest.off === '0px', 'M10' + tag + ': the ring should end drawn, got ' + J(rest.off));
  ok(rest.ring && rest.list && rest.ring.l >= rest.list.l && rest.ring.r <= rest.list.r && rest.ring.t >= rest.list.t && rest.sx === 0, 'M10' + tag + ': the ring should stay inside the result\'s scrolling box, with no sideways scroll, got ' + J(rest));
  ok(rest.bars.length === 3 && rest.bars.every((t) => IDENTITY.test(t)), 'M11' + tag + ': the bars should end full, got ' + J(rest.bars));
  ok(rest.cells.length === 7 && rest.cells.every((c) => /^1\/(none|1)$/.test(c)), 'design-5' + tag + ': the stamps should end pressed, got ' + J(rest.cells));
  ok(await has(page, 'スタンプカード完成！ Week 3: 7 of 7'), 'design-5' + tag + ': the full card\'s line is missing');
  /* the run filled its week, so Main opens on that full week for its celebration (M8): the button closes, it does not
     say "On to week 4" */
  const onward = (await page.locator('#yk-stage a[href="Main.dc.html"]').last().textContent()).replace(/\s+/g, ' ').trim();
  ok(/とじる/.test(onward) && !/On to week/.test(onward), 'M8' + tag + ': a run that fills its week should close (Main opens on that full week), got ' + J(onward));
  ok(!(await has(page, '苦手')), 'journey-19: one 漢字読み wrong of eight names no weak spot');
  ok((await say(page)) === '25 of 26 right.', 'a11y-4: the outcome should be said, got ' + J(await say(page)));
  if (!reduced) {
    const whyLang = await page.evaluate(() => [...document.querySelectorAll('#yk-stage span[lang="ja"]')].map((s) => s.textContent).filter((t) => /\bis read\b/.test(t)).length);
    const jaRuns = await page.evaluate(() => [...document.querySelectorAll('#yk-stage div')].filter((d) => /font-size: 13px; font-weight: 500; line-height: 1.45/.test(d.getAttribute('style') || '')).map((d) => [...d.querySelectorAll('span[lang="ja"]')].map((s) => s.textContent)));
    ok(whyLang === 0 && jaRuns.length >= 1 && jaRuns[0].length >= 1, 'a11y-6: the explanation\'s Japanese should be in runs of its own, got ' + J(jaRuns));
  }
  await look(page, 'week-result' + (reduced ? '-reduced' : ''), !reduced);
  await page.close();
}

/* ---------- 4. WeekTest: the game link, the weak spot, the mistakes first, the big tests, the clock ---------- */
async function weekFixes(browser) {
  console.log('WeekTest: the game link and the review fixes');
  const qs = N.testFor(pWeek, WT).map(tidy);
  /* M11's link: every 漢字読み wrong -> the weak area is 漢字読み, and its game is Daruma */
  let page = await open(browser, 'screen=WeekTest&ykdate=' + TODAY + '&plan=' + enc(pWeek));
  const ready = await page.evaluate(() => { const G = window.ykGames; try { return !!(G && G.open('daruma', window.ykShell.state(), window.ykN1.today())); } catch (e) { return false; } });
  await runTest(page, qs, (n) => qs[n].type === '漢字読み' && !qs[n].review);
  ok(await has(page, 'Weak spot: kanji readings, 0 of 8'), 'M11: the weak spot should be the kanji readings');
  const link = await page.locator('a:has-text("苦手をゲームで")').count();
  if (!ready) {
    ok(link === 0, 'M11: with Daruma not open, there should be no link to it');
    note('Daruma is not ready in this build: its link is hidden (checked), and checked below with the game opened by the test');
  } else ok(link === 1, 'M11: with Daruma open, the weak area should link to it');
  await look(page, 'week-weak');
  await page.close();
  page = await open(browser, 'screen=WeekTest&ykdate=' + TODAY + '&plan=' + enc(pWeek));
  await page.evaluate(() => { const G = window.ykGames; const real = G.open; G.open = (id, app, t) => id === 'daruma' || real(id, app, t); });
  await runTest(page, qs, (n) => qs[n].type === '漢字読み' && !qs[n].review);
  ok((await page.locator('a:has-text("苦手をゲームで")').count()) === 1, 'M11: the weak area should link to its game when the game is open');
  const lk = await page.evaluate(() => { const a = [...document.querySelectorAll('a')].find((x) => x.textContent.includes('苦手をゲームで')); const r = a.getBoundingClientRect(); return { h: r.height, w: r.width, img: !!a.closest('[role="img"]') }; });
  ok(lk.h >= 44 && lk.w >= 44 && !lk.img, 'M11: the link should be a 44 px target outside the area\'s picture, got ' + J(lk));
  await look(page, 'week-weak-link');
  await click(page, 'a:has-text("苦手をゲームで")', 900);
  const st = await shell(page);
  ok(st.screen === 'Round' && st.games && st.games.now && st.games.now.g === 'daruma' && st.games.now.mode === 'mix' && st.games.now.from === 'WeekTest', 'M11: the link should open Daruma in おまかせ from WeekTest, got ' + J(st.screen) + ' ' + J(st.games && st.games.now));
  await page.close();

  /* journey-19: one question of a type, wrong: no weak spot; two of a type both wrong: a weak spot */
  const one = qs.findIndex((q) => q.type === '言い換え類義' && !q.review);
  page = await open(browser, 'screen=WeekTest&ykdate=' + TODAY + '&plan=' + enc(pWeek));
  await runTest(page, qs, (n) => n === one);
  ok(one >= 0 && !(await has(page, 'Weak spot')), 'journey-19: one wrong of the one 言い換え類義 question should name no weak spot, got ' + J((await text(page)).slice(0, 300)));
  await page.close();
  const star = qs.map((q, n) => (q.type === '文の文法2' && !q.review ? n : -1)).filter((n) => n >= 0);
  page = await open(browser, 'screen=WeekTest&ykdate=' + TODAY + '&plan=' + enc(pWeek));
  await runTest(page, qs, (n) => star.includes(n));
  ok(star.length === 2 && await has(page, 'Weak spot: star sentences, 0 of 2'), 'journey-19: two of two ★ questions wrong should be a weak spot');
  await page.close();

  /* journey-6: a mistake of the week comes first in its part; the intro says so */
  const lid = N.lessons[pWeek.days[14].g].id;
  const missed = [{ src: 'g.' + lid + '.d0', wrong: 'x', at: Date.parse('2026-10-09T09:00:00Z') }];
  const withM = N.testFor(pWeek, WT, missed).map(tidy);
  const at = withM.findIndex((q) => q.src === missed[0].src);
  page = await open(browser, 'screen=WeekTest&ykdate=' + TODAY + '&plan=' + enc(pWeek) + '&m=' + enc(missed));
  ok(await has(page, 'Some come back, missed ones first.') && await has(page, 'then a few questions from N2 to N4'), 'journey-6: the intro should say some questions come back, missed ones first');
  ok(at === withM.findIndex((q) => q.type === '文の文法1' && !q.review) && at >= 0, 'journey-6: the engine should put the missed drill first in the grammar part, at ' + at);
  let shown = null;
  await runTest(page, withM, () => false, async (n) => { if (n === at) shown = (await page.locator('button[aria-pressed]').allTextContents()).map((t) => t.replace(/^\d/, '').trim()); });
  ok(J(shown) === J(withM[at].labels), 'journey-6: the screen should ask the missed drill first in its part, got ' + J(shown) + ' for ' + J(withM[at].labels));
  ok(await has(page, withM.length + ' / ' + withM.length) || (await text(page)).includes('/ ' + withM.length), 'journey-6: every answer right');
  await page.close();

  /* journey-1: the review day's 42 and an older plan's 51 questions through the clock, the progress and the result */
  for (const [p, i, n] of [[DEMO, RV, 42], [pOld, RV + 1, 51]]) {
    const q = copy(p);
    q.open = i;
    const list = N.testFor(q, i).map(tidy);
    page = await open(browser, 'screen=WeekTest&ykdate=' + TODAY + '&plan=' + enc(q));
    ok(list.length === n && await has(page, n + '問・約' + n + '分') && await has(page, n + ':00'), 'journey-1: the mixed review should hold ' + n + ' questions and ' + n + ':00, got ' + list.length + ' ' + J((await text(page)).slice(0, 160)));
    let first = null;
    await runTest(page, list, (k) => k % 7 === 3, async (k) => { if (k === 0) first = await text(page); });
    ok(first && first.includes('1 / ' + n) && /(\d+):\d\d/.test(first), 'journey-1: the progress should read 1 / ' + n);
    const right = list.filter((x, k) => k % 7 !== 3).length;
    /* what goes into the notebook: the misses on what the plan has taught (p-day-3: the sample plan has done only its
       first 17 days, and a miss on a later day's item stays out of it) */
    const isNew = N.unmet(q);
    const filed = list.filter((x, k) => k % 7 === 3 && !isNew(x.src)).length;
    const saved = filed === 1 ? '1 mistake went into your notebook' : filed ? filed + ' mistakes went into your notebook' : 'Nothing went into your notebook.';
    ok((await page.locator('h1').first().textContent()) === String(right) && await has(page, '/ ' + n) && await has(page, saved), 'journey-1: the result should hold all ' + n + ' questions, and say what went into the notebook (' + saved + ')');
    const kept = (await shell(page)).plan;
    ok(kept && kept.days[i].p && kept.days[i].p.v === 1 && kept.tests && kept.tests['r' + i] && kept.tests['r' + i].of === n, 'journey-1: the review should be saved on its day');
    await look(page, 'week-review-' + n);
    await page.close();
  }

  /* a11y-2, a11y-4, a11y-6, design-16 on the questions */
  page = await open(browser, 'screen=WeekTest&ykdate=' + TODAY + '&plan=' + enc(pWeek));
  ok((await page.locator('#yk-stage [role="status"][aria-live="polite"].yk-sr').count()) === 1 && (await say(page)) === '', 'a11y-4: one polite live region from the first render, empty on the intro');
  const iikae = qs.findIndex((q) => q.type === '言い換え類義' && !q.review);
  const kanji = qs.findIndex((q) => q.type === '漢字読み' && !q.review);
  let seen = {};
  await runTest(page, qs, () => false, async (n) => {
    if (n === 1) seen.say2 = await say(page);
    if (n === kanji) seen.note = await page.evaluate(() => [...document.querySelectorAll('.yk-sr')].map((e) => e.textContent).filter((t) => /kanji reading question/.test(t)).length);
    if (n === iikae) {
      seen.under = await page.evaluate(() => { const u = [...document.querySelectorAll('#yk-stage span')].find((s) => /border-bottom: 2px solid/.test(s.getAttribute('style') || '')); return u ? { text: u.textContent, ja: u.closest('[lang]').getAttribute('lang') } : null; });
      seen.blank = await page.evaluate(() => [...document.querySelectorAll('[aria-label="Blank"], [aria-label="Star blank"]')].every((b) => b.getAttribute('lang') === 'en'));
      seen.press = await page.locator('button[aria-pressed][data-press]').count();
      await look(page, 'week-q-iikae', false);
    }
  });
  ok(seen.say2 === 'Question 2 of 26', 'a11y-4: the next question should be said, got ' + J(seen.say2));
  ok(seen.note === 1, 'a11y-2: a 漢字読み question should carry its note for a screen reader');
  ok(seen.under && /^下線部：.+（下線ここまで）$/.test(seen.under.text) && seen.under.ja === 'ja', 'a11y-2: the underline should be marked in its Japanese run, got ' + J(seen.under));
  ok(seen.blank !== false, 'a11y-6: a blank named "Blank" should carry lang="en"');
  ok(seen.press === 4, 'design-16: the options should carry data-press, got ' + seen.press);
  await page.close();

  /* a11y-10: the clock times app.prefs.time; the 30 seconds warning once; no clock: it counts up and never ends */
  page = await open(browser, 'screen=WeekTest&ykdate=' + TODAY + '&plan=' + enc(pWeek), { prefs: { time: 1.5 }, clock: true });
  ok(await has(page, '26問・約39分') && await has(page, '1.5倍') && await has(page, '39:00') && await has(page, 'More time'), 'a11y-10: 1.5 times the time should show 1.5倍 and 39:00, got ' + J((await text(page)).slice(0, 400)));
  await look(page, 'week-intro-15', false);
  await page.locator('button:has-text("はじめる")').click();
  await page.waitForTimeout(400);
  const pill = await page.locator('[role="timer"]').textContent();
  ok(/^1\.5倍(39:00|38:5\d)$/.test(pill.trim()), 'a11y-10: the clock should start at 39:00 with 1.5倍, got ' + J(pill));
  await page.clock.fastForward('38:20');
  await page.clock.runFor(600);
  ok((await say(page)) === 'Question 1 of 26', 'a11y-4: no warning with 40 seconds left, got ' + J(await say(page)));
  await page.clock.fastForward(12000);
  await page.clock.runFor(600);
  ok((await say(page)) === '残り30秒 30 seconds left', 'a11y-4, a11y-10: half a minute left should be said once, got ' + J(await say(page)));
  await page.clock.runFor(2000);
  ok((await say(page)) === '残り30秒 30 seconds left', 'a11y-10: the warning is not said each second');
  await page.clock.fastForward(40000);
  await page.clock.runFor(600);
  ok(await has(page, 'Time ran out at 39:00（1.5倍） · no hints') && /^時間切れ Time is up\. 0 of 26 right\.$/.test(await say(page)), 'a11y-10: time up at 39:00 with its 1.5倍, said, got ' + J((await text(page)).slice(0, 200)) + ' ' + J(await say(page)));
  await page.close();
  page = await open(browser, 'screen=WeekTest&ykdate=' + TODAY + '&plan=' + enc(pWeek), { prefs: { time: 2 } });
  ok(await has(page, '26問・約52分') && await has(page, '2倍') && await has(page, '52:00'), 'a11y-10: double the time should show 2倍 and 52:00');
  await page.close();
  page = await open(browser, 'screen=WeekTest&ykdate=' + TODAY + '&plan=' + enc(pWeek), { prefs: { time: 0 }, clock: true });
  ok(await has(page, '26問・時間制限なし') && await has(page, 'なし') && await has(page, 'No clock: take the time you need. The test ends when you finish.'), 'a11y-10: no clock should say so on the intro, got ' + J((await text(page)).slice(0, 500)));
  await look(page, 'week-intro-noclock', false);
  await page.locator('button:has-text("はじめる")').click();
  await page.waitForTimeout(300);
  await page.clock.fastForward('30:05');
  await page.clock.runFor(600);
  const up = await page.locator('[role="timer"]').textContent();
  ok(/^経過30:0\d$/.test(up.trim()) && (await has(page, '1 / 26')) && !(await has(page, 'Time ran out')), 'a11y-10: with no clock it counts up and nothing ends, got ' + J(up));
  ok(/no time limit/.test(await page.locator('[role="timer"]').getAttribute('aria-label')), 'a11y-10: the clock\'s name should say there is no limit');
  await look(page, 'week-q-noclock', false);
  await page.close();
  if (prefsPatched) note('this build\'s Shell does not pass app.prefs yet (wpi): the test put &prefs= into the Shell\'s app itself');
}

/* ---------- 5. Review: the pips and 卒業 (M12), the feedback, the fixes ---------- */
async function reviewMoments(browser, reduced) {
  const tag = reduced ? ' (reduced motion)' : '';
  console.log('Review: M12 and the answer feedback' + tag);
  const lid = N.lessons[15].id;
  /* one mistake at step 2, due today: a right answer clears it */
  const m = [{ src: 'g.' + lid + '.d0', wrong: 'とあれば', at: Date.parse('2026-11-01T09:00:00Z'), step: 2, next: TODAY }];
  const q = tidy(N.item(m[0].src));
  const page = await open(browser, 'screen=Review&plan=demo&day=17&ykdate=' + TODAY + '&m=' + enc(m), { reduced });
  ok((await page.locator('#yk-stage [role="status"][aria-live="polite"]').count()) === 1, 'a11y-4: Review should keep one live region from the first render');
  await click(page, `button[aria-pressed] >> nth=${q.answer - 1}`, 200);
  const picked = await page.evaluate(() => { const b = document.querySelector('button[aria-pressed="true"]'); return b ? getComputedStyle(b).transform : null; });
  ok(picked === 'matrix(1, 0, 0, 1, 0, 3)', 'design-16: the chosen option should sit pressed, as on the other question screens, got ' + J(picked));
  await page.locator('button:has-text("Check")').click();
  if (reduced) {
    await page.waitForTimeout(50);
    ok(!(await running(page)).length, 'Review' + tag + ': nothing should run 50 ms after Check, got ' + J(await running(page)));
  } else {
    await page.waitForTimeout(40);
    const names = await page.evaluate(() => document.getAnimations().map((a) => a.animationName).filter(Boolean));
    ok(names.includes('yk-m-pip') && names.includes('yk-m-good') && names.includes('yk-stamp'), 'M12, design-3: the pip should pop, the option pop and 卒業 land, got ' + J(names));
  }
  await page.waitForTimeout(reduced ? 0 : 700);
  const rest = await page.evaluate(() => {
    const box = document.querySelector('[role="img"][aria-label*="right in a row"]');
    const pips = box ? [...box.querySelectorAll('div')].map((d) => getComputedStyle(d).scale + ' ' + getComputedStyle(d).backgroundColor) : [];
    const grad = [...document.querySelectorAll('#yk-stage div')].find((d) => d.textContent === '卒業' && /rotate\(-6deg\)/.test(d.getAttribute('style') || ''));
    return { pips, grad: grad ? getComputedStyle(grad).opacity : null, row: [...document.querySelectorAll('#yk-stage div')].some((d) => d.textContent === 'in a row') };
  });
  ok(rest.pips.length === 3 && rest.pips.every((p) => /^(none|1) rgb\(11, 122, 107\)$/.test(p)), 'M12' + tag + ': three filled pips at rest, got ' + J(rest.pips));
  ok(rest.grad === '1' && !rest.row, 'M12' + tag + ': 卒業 should stand in place of "in a row", got ' + J(rest));
  ok((await say(page)) === 'せいかい Correct', 'a11y-4: the verdict should be said, got ' + J(await say(page)));
  await look(page, 'review-grad' + (reduced ? '-reduced' : ''), !reduced);
  await page.close();
}

async function reviewFixes(browser) {
  console.log('Review: the review fixes');
  const lid = N.lessons[15].id;
  /* a wrong answer: the chosen option shakes, the right one is shown at once; the verdict and the next question said */
  const T = Date.parse('2026-11-15T09:00:00Z');
  const k0 = 'x.k.0.0';
  const marks = [{ src: 'g.' + lid + '.d1', wrong: 'x', at: T }, { src: k0, wrong: 'x', at: T - 1000 }];
  const q1 = tidy(N.item(marks[0].src));
  let page = await open(browser, 'screen=Review&plan=demo&day=17&ykdate=' + TODAY + '&m=' + enc(marks));
  await click(page, `button[aria-pressed] >> nth=${q1.answer % q1.n}`, 150);
  await page.locator('button:has-text("Check")').click();
  await page.waitForTimeout(40);
  const sh = await page.evaluate(() => document.getAnimations().filter((a) => /^yk-m-(good|shake)$/.test(a.animationName)).map((a) => a.animationName + ' ' + (a.effect.target.getAttribute('aria-pressed'))));
  ok(J(sh) === J(['yk-m-shake true']), 'design-3: a wrong answer should shake the chosen option only, got ' + J(sh));
  const cut = (t) => ([...t].length > 10 ? [...t].slice(0, 9).join('') + '…' : t);
  ok((await say(page)) === 'ちがいます · 正解は ' + q1.answer + '. ' + cut(q1.labels[q1.answer - 1]), 'a11y-4: the verdict should name the right answer, got ' + J(await say(page)));
  const lang = await page.evaluate(() => ({ svg: [...document.querySelectorAll('svg[aria-label="Correct answer"], svg[aria-label="Your answer, wrong"]')].map((s) => s.getAttribute('lang')), why: [...document.querySelectorAll('[data-rv-panel] span[lang="ja"]')].length }));
  ok(lang.svg.length === 2 && lang.svg.every((l) => l === 'en'), 'a11y-6: the marks named in English should carry lang="en", got ' + J(lang.svg));
  await look(page, 'review-wrong');
  await click(page, 'button:has-text("Next")', 400);
  ok((await say(page)) === 'Question 2 of 2', 'a11y-4: the next question should be said, got ' + J(await say(page)));
  ok((await page.evaluate(() => [...document.querySelectorAll('.yk-sr')].some((e) => /kanji reading question/.test(e.textContent)))), 'a11y-2: Review\'s 漢字読み should carry its note');
  const k = tidy(N.item(k0));
  await click(page, `button[aria-pressed] >> nth=${k.answer - 1}`, 150);
  await click(page, 'button:has-text("Check")', 300);
  ok((await say(page)) === 'せいかい Correct', 'a11y-4: a right answer is said as such');
  await click(page, 'button:has-text("Finish")', 500);
  ok((await say(page)) === 'Review done: 1 of 2 right.', 'a11y-4: the outcome should be said, got ' + J(await say(page)));
  const rev = (await shell(page)).rev;
  ok(rev && N.localDay(rev.at) === TODAY, 'engine-13: the review should be dated by ykdate (' + TODAY + '), got ' + (rev && N.localDay(rev.at)));
  await page.close();

  /* a11y-2: an underlined word in a sentence (a review question of an earlier level, 【】) */
  const pool = (N.reviewPool || []).filter((x) => typeof x === 'string');
  const usrc = pool.find((s) => { const it = N.item(s); return it && /【/.test(it.ja || '') && it.type !== '漢字読み'; });
  if (usrc) {
    page = await open(browser, 'screen=Review&plan=demo&day=17&ykdate=' + TODAY + '&m=' + enc([{ src: usrc, wrong: 'x', at: T }]));
    const u = await page.evaluate(() => { const s = [...document.querySelectorAll('#yk-stage span')].find((x) => /border-bottom: 2px solid/.test(x.getAttribute('style') || '') && x.querySelector('.yk-sr')); return s ? s.textContent : null; });
    ok(u && /^下線部：.+（下線ここまで）$/.test(u), 'a11y-2: Review\'s underline should be marked for a screen reader (' + usrc + '), got ' + J(u));
    await page.close();
  } else ok(false, 'a11y-2: no underlined review question found in the pool to try Review with');

  /* CONTRACTS 6: a listening clip missing while offline: the notice, Retry, the replies locked; online it plays */
  const lkey = 'l.u3l2';
  const lm = [{ src: lkey, wrong: 'x', at: T }];
  page = await open(browser, 'screen=Review&plan=demo&day=17&ykdate=' + TODAY + '&m=' + enc(lm));
  await page.evaluate(() => {
    const s = window.ykSound;
    window.__ykFailed = new Set();
    window.__ykRetried = [];
    s.failed = (key) => window.__ykFailed.has(key);
    s.retry = (key) => { window.__ykFailed.delete(key); window.__ykRetried.push(key); };
    const play = s.play;
    s.play = function (key, ...rest) { if (!navigator.onLine) setTimeout(() => window.__ykFailed.add(key), 30); return play.call(this, key, ...rest); };
  });
  await page.context().setOffline(true);
  await click(page, 'button[aria-label^="Play"]', 500);
  const lostState = async () => page.evaluate(() => ({
    notice: document.querySelector('#yk-stage').innerText.includes('音声を再生できません · This recording is not on the phone yet. Connect to the internet to hear it.'),
    retry: [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Retry')),
    locked: [...document.querySelectorAll('button[aria-label^="Reply"]')].every((b) => b.getAttribute('aria-disabled') === 'true'),
    standIn: document.querySelector('#yk-stage').innerText.includes('音声準備中'),
  }));
  let ls = await lostState();
  ok(ls.notice && ls.retry && ls.locked && !ls.standIn, 'CONTRACTS 6: offline, a failed clip should show the notice with Retry and keep the replies locked, got ' + J(ls));
  ok(/^音声を再生できません/.test(await say(page)), 'a11y-4: the missing recording should be said');
  await look(page, 'review-offline', false);
  await click(page, 'button:has-text("Retry")', 500);
  ls = await lostState();
  ok((await page.evaluate(() => window.__ykRetried)).includes(lkey) && ls.notice && ls.locked, 'CONTRACTS 6: Retry should try the clip again (and say so again while offline), got ' + J(ls));
  await page.context().setOffline(false);
  await click(page, 'button:has-text("Retry")', 300);
  ls = await lostState();
  ok(!ls.notice, 'CONTRACTS 6: online again, Retry plays the clip, got ' + J(ls));
  await page.waitForFunction(() => [...document.querySelectorAll('button[aria-label^="Reply"]')].some((b) => b.getAttribute('aria-disabled') !== 'true'), null, { timeout: (clips[lkey] || 15000) + 8000 }).catch(() => {});
  ok((await say(page)) === 'Choose 1, 2 or 3 now', 'a11y-4: the replies opening should be said, got ' + J(await say(page)));
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  await todayMoments(browser, false);
  await todayMoments(browser, true);
  await todayFixes(browser);
  await weekMoments(browser, false);
  await weekMoments(browser, true);
  await weekFixes(browser);
  await reviewMoments(browser, false);
  await reviewMoments(browser, true);
  await reviewFixes(browser);
  await browser.close();
  /* (the offline check's clip cannot load, by design) */
  for (const [where, logs] of allLogs) { const bad = logs.filter((l) => !/ERR_INTERNET_DISCONNECTED/.test(l)); ok(!bad.length, 'console (' + where + '): ' + J(bad.slice(0, 3))); }
  if (pads) console.log(pads + ' PAD WARNING(S)');
  if (notes.length) console.log('Notes:\n  ' + notes.join('\n  '));
  console.log(fails ? 'MOTION DAY FAIL (' + fails + ')' : 'MOTION DAY PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
