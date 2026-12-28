// The review fixes in Readiness, the Notebook, the Mock tab and MockRun (YK_LEVEL=N1 bash run-app.sh fix-progress-n1.js),
// each proved on the app build, on 14 Oct 2026 (the sample plan's day 20, week 3's test):
// journey-7  Readiness estimates the paper's three sections out of 60 from the week tests, mixed reviews and mini mocks
//            taken, against 19 in each and 100 in all, called an estimate, with how many questions each rests on (rough
//            under 10); the total and a judgement only once all three have one; each mock's score in the four areas
//            (plan.mocks[id].by, or worked out from the answers of the last run); MockRun's note says so
// engine-1   "every day done" and "late" pass over a week test or review day a new plan left behind (N.passed)
// engine-8   "met so far" of the earlier levels is the sum of N.reviewCount over the days done
// perf-5     the notebook draws its first 50 rows, and 50 more at each Show more (per area, and in the cleared group);
//            a filter tap rebuilds no question (N.item is asked once per entry while the notebook is open)
// perf-6     MockRun decodes the next one or two listening clips ahead, never the whole paper at once
// a11y-10    MockRun's section clock and each listening answer time follow app.prefs.time: 1.5 and 2 times (shown 1.5倍,
//            2倍), 0 no clock (section 1 counts up, an answer time waits for Next, nothing ends by time)
// a11y-4     MockRun keeps one polite live region from its first render, and says each question, the answer time with
//            its length, thirty seconds left (once), the hand-in and the result; never the clock each second
// a11y-2     the underlined word of a mock sentence and of a notebook row has hidden words where it starts and ends
//            (下線部：…（下線ここまで）) inside its lang="ja" run; a 漢字読み question has the hidden note; the answer in its
//            sentence is marked (正解：…（ここまで）)
// a11y-6     no Japanese text outside lang="ja", and no English name inside it, in every state of the four screens
// design-16  the flat 3D buttons (0 3px 0 shadow) carry data-press and sink 3 px onto their shadow while pressed
// design-21  no text under 11 px on the four screens (Readiness's week and mock chips were 10 px); MockRun's explanatory
//            lines at 13 px
// engine-11  a notebook entry g.<lesson> (no question part) leaves the Notebook, Readiness and the Mock tab whole
// Every state is checked by the inspector (OUT, SMALL, PAD, errors) and sweep-n1.js's CUT rule, with a screenshot in
// check/out/fix-progress-*.png. Where the shared files do not give their part yet (app.css's .yk-sr and
// [data-press]:active, the Shell's app.prefs) the test stands in for it as CONTRACTS.md words it, and says so.
const path = require('path');
const { chromium } = require('playwright');
const { openBoard, inspect, out } = require('./rt-check.js');
const { course } = require('./level.js');

const TODAY = '2026-10-14';
const N = course(TODAY);
const enc = (o) => encodeURIComponent(JSON.stringify(o));
const DEMO = N.demo();
const copy = (o) => JSON.parse(JSON.stringify(o));
const CSS_PRESS = '#yk-stage [data-press]:active { transform: translateY(3px) !important; box-shadow: none !important; }';
const CSS_SR = '.yk-sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }';

let browser;
let fails = 0;
const standIns = new Set();
const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } return !!cond; };
const note = (msg) => console.log('  ' + msg);
async function section(name, fn) {
  console.log(name);
  try { await fn(); } catch (e) { ok(false, name + ': ' + String(e).split('\n')[0]); }
}

/* a screen of the app in test mode, on TODAY's clock (o.clock false: the real clock); o.sound: with the sound scripts */
async function open(q, o = {}) {
  if (o.sound) delete process.env.NOSOUND; else process.env.NOSOUND = '1';
  const { page, logs } = await openBoard(browser, 'TShell.dc.html?ykdate=' + TODAY + '&' + q, '', async (pg) => {
    if (o.clock !== false) await pg.clock.install({ time: new Date(TODAY + 'T10:00:00') });
  });
  page.yk = { logs };
  page.setDefaultTimeout(6000);
  /* the page's clock stands still from here and moves only by runFor, so the clocks' arithmetic is exact */
  if (o.clock !== false) await page.clock.pauseAt(new Date(Date.parse(TODAY + 'T10:00:00') + 60000));
  const css = await page.evaluate(([press, sr]) => {
    const probe = document.createElement('div');
    probe.className = 'yk-sr';
    document.body.appendChild(probe);
    const hasSr = getComputedStyle(probe).position === 'absolute';
    probe.remove();
    let hasPress = false;
    for (const sh of document.styleSheets) {
      try { for (const r of sh.cssRules) if (String(r.selectorText || '').includes('[data-press]:active')) hasPress = true; } catch (e) { /* another origin */ }
    }
    const add = [];
    if (!hasSr) add.push(sr);
    if (!hasPress) add.push(press);
    if (add.length) { const st = document.createElement('style'); st.textContent = add.join('\n'); document.head.appendChild(st); }
    return { hasSr, hasPress };
  }, [CSS_PRESS, CSS_SR]);
  if (!css.hasSr) standIns.add('app.css has no .yk-sr rule yet: the contract\'s rule was added to the page (the screens hide the text inline as well)');
  if (!css.hasPress) standIns.add('app.css has no [data-press]:active rule yet: the contract\'s rule was added to the page');
  return page;
}
async function close(page) {
  const logs = page.yk.logs.filter((l) => !/Failed to load resource|Download the React DevTools/.test(l));
  ok(!logs.length, 'console errors: ' + JSON.stringify(logs.slice(0, 3)));
  await page.close();
}
/* MockRun mounted on its own with the props the Shell gives it and app.prefs set (CONTRACTS 1), as the Shell will once
   it passes app.prefs */
async function mountRun(page, prefs, app = {}) {
  await page.evaluate(([prefs, app]) => {
    const el = document.getElementById('yk-stage');
    window.preact.render(null, el);
    window.__saved = [];
    window.__went = [];
    window.YK.mount('MockRun', { go: (to) => window.__went.push(to), app: { plan: window.ykN1.demo(), prefs, mock: { id: 1 }, mistakes: [], ...app }, save: (p) => window.__saved.push(p), miss: () => {} }, el);
  }, [prefs, app]);
  await page.waitForTimeout(200);
}

/* the inspector and sweep-n1.js's CUT rule on the screen as it stands, the a11y-6 language check and the design-21 size
   check, and a screenshot to look at */
async function shot(page, name) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity), null, { timeout: 3000 }).catch(() => {});
  const info = await inspect(page);
  await page.screenshot({ path: path.join(out, 'fix-progress-' + name + '.png') });
  const more = await page.evaluate(() => {
    const res = { cut: [], lang: [], small: [] };
    const JA = /[぀-ヿ㐀-鿿]/;
    const stage = document.querySelector('#yk-stage');
    for (const el of stage.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      /* sweep-n1.js: text its own box cuts off, unless it cuts on purpose (a clamp, an ellipsis) */
      if ((cs.overflowX === 'hidden' || cs.overflowY === 'hidden') && cs.webkitLineClamp === 'none' && cs.textOverflow !== 'ellipsis' && el.textContent.trim() && r.width && r.height && r.width < 389 && !el.closest('svg')) {
        if ((cs.overflowY === 'hidden' && el.scrollHeight > el.clientHeight + 1) || (cs.overflowX === 'hidden' && el.scrollWidth > el.clientWidth + 1)) res.cut.push('CUT ' + el.tagName.toLowerCase() + ' "' + el.textContent.trim().slice(0, 30) + '"');
      }
      /* a11y-6: an accessible name in one language inside a run marked as the other */
      const name = el.getAttribute('aria-label');
      if (name) {
        const lang = (el.closest('[lang]') || document.documentElement).getAttribute('lang');
        if (JA.test(name) && lang !== 'ja') res.lang.push('Japanese name outside lang=ja: "' + name.slice(0, 40) + '"');
        if (!JA.test(name) && /[A-Za-z]{2}/.test(name) && lang === 'ja') res.lang.push('English name inside lang=ja: "' + name.slice(0, 40) + '"');
      }
      /* design-21: text of its own under 11 px (furigana and the visually hidden words aside) */
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
      if (own && r.width > 1 && r.height > 1 && el.tagName !== 'RT' && parseFloat(cs.fontSize) < 11 && !el.closest('nav') && !el.closest('.yk-sr')) res.small.push(cs.fontSize + ' "' + el.textContent.trim().slice(0, 20) + '"');
    }
    /* a11y-6: Japanese text outside lang=ja, where it is not hidden from a screen reader or named by a label */
    const walk = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!JA.test(n.nodeValue)) continue;
      const el = n.parentElement;
      if (el.closest('[aria-hidden="true"], [role="img"], svg, [aria-label]')) continue;
      const lang = (el.closest('[lang]') || document.documentElement).getAttribute('lang');
      if (lang !== 'ja') res.lang.push('Japanese outside lang=ja: "' + n.nodeValue.trim().slice(0, 30) + '"');
    }
    return res;
  });
  const issues = info.issues.concat(more.cut);
  const bad = info.errors.length || issues.length || info.unresolved;
  console.log(`  ${name}: root=${info.rootH}` + (bad ? ' PROBLEMS ' + JSON.stringify({ e: info.errors, i: issues, u: info.unresolved }) : '') + (info.pad.length ? ' PAD ' + JSON.stringify(info.pad) : ''));
  ok(!bad, name + ': layout or runtime problems');
  ok(!info.pad.length, name + ': something runs into the bottom 34 px');
  ok(!more.lang.length, name + ': a11y-6, language: ' + JSON.stringify(more.lang.slice(0, 4)));
  ok(!more.small.length, name + ': design-21, text under 11 px: ' + JSON.stringify(more.small.slice(0, 4)));
}
const text = (page, sel) => page.locator(sel).first().evaluate((el) => el.textContent.replace(/\s+/g, ' ').trim());
const stageText = (page) => page.evaluate(() => document.querySelector('#yk-stage').textContent.replace(/\s+/g, ' '));
const live = (page) => page.evaluate(() => [...document.querySelectorAll('#yk-stage [role="status"][aria-live="polite"]')].map((e) => e.textContent.trim()));
/* the estimate card of Readiness: its total, chip, rows (score and basis) and verdict, as the page shows them */
const estimate = (page) => page.evaluate(() => {
  const card = [...document.querySelectorAll('#yk-stage div')].find((d) => d.firstElementChild && /^予想得点\s*Estimated score/.test(d.firstElementChild.textContent.trim()));
  if (!card) return null;
  const total = card.querySelector('[role="img"][aria-label^="Estimated total"]');
  const rows = [...card.querySelectorAll('[role="img"]')].filter((r) => r !== total).map((r) => ({ aria: r.getAttribute('aria-label'), text: r.textContent.replace(/\s+/g, ' ').trim() }));
  const chip = total ? [...total.querySelectorAll('div[lang="ja"]')].map((d) => d.textContent.trim()).filter(Boolean)[0] || '' : '';
  return { text: card.textContent.replace(/\s+/g, ' ').trim(), totalAria: total ? total.getAttribute('aria-label') : '', chip, rows };
});

/* the plans: the sample plan with two week tests and mini mock 1 taken (as screens-app.js's results state) */
const plan = (p, day) => '&plan=' + enc({ ...copy(p), open: day });
const results = copy(DEMO);
results.days[17].p = { g: 2, k: 1 };
results.tests = { 1: { score: 18, of: 22, at: '2026-09-30' }, 2: { score: 11, of: 22, at: '2026-10-07' } };
results.mocks = { 1: { score: 9, of: 12, at: '2026-10-09', by: { v: { score: 3, of: 4 }, g: { score: 2, of: 3 }, r: { score: 2, of: 2 }, l: { score: 2, of: 3 } }, a: {}, used: [480] } };
const testsOnly = copy(results);
delete testsOnly.mocks;
const low = copy(results);
low.mocks[1].by.l = { score: 0, of: 3 };
low.mocks[1].score = 7;
low.mocks[2] = { score: 5, of: 12, at: '2026-10-12', by: { v: { score: 2, of: 4 }, g: { score: 2, of: 3 }, r: { score: 1, of: 2 }, l: { score: 0, of: 3 } }, a: {}, used: [560] };
const mixedToo = copy(testsOnly);
mixedToo.tests.r40 = { score: 20, of: 26, at: '2026-10-01' };
const fresh = N.make({ start: TODAY, exam: N.sessions(TODAY)[0].date, pace: 45 });
/* mini mock 1 taken as the last run only (no plan result, no areas kept): its answers, as screens-app.js has them */
const lastRun = { id: 1, done: true, score: 9, of: 12, at: TODAY, a: { 1: 1, 2: 1, 3: 3, 4: 3, 5: 3, 6: 3, 7: 2, 8: 2, 9: 2, 10: 3, 11: 4, 12: 3 }, used: [520] };
const paper1 = N.mocks[0].sections.reduce((a, s) => a.concat(s.items), []);
const byLast = {};
['v', 'g', 'r', 'l'].forEach((k) => { const of = paper1.map((x, j) => ({ x, n: j + 1 })).filter((y) => y.x.area === k); byLast[k] = of.filter((y) => lastRun.a[y.n] === y.x.answer).length + '/' + of.length; });

(async () => {
  browser = await chromium.launch();

  // ---------- journey-7: the estimate, and each mock's areas ----------
  await section('journey-7: Readiness estimates the three sections against the pass marks', async () => {
    let page = await open('screen=Readiness' + plan(fresh, 0));
    ok(/^合格判定/.test(await text(page, 'h1')), 'readiness: the screen keeps its title 合格判定');
    let e = await estimate(page);
    ok(e && /an estimate/.test(e.text) && e.text.includes('To pass N1 you need 100 of 180 in all, and at least 19 of 60 in each of its three sections.'), 'fresh: the card should give the pass marks, called an estimate: ' + (e && e.text));
    ok(e && !e.totalAria, 'fresh: no total before anything is taken');
    await shot(page, 'r-fresh');
    await close(page);

    page = await open('screen=Readiness' + plan(testsOnly, 17));
    e = await estimate(page);
    ok(e && e.rows.length === 3, 'tests only: three sections expected, got ' + (e && e.rows.length));
    ok(e && /^Vocabulary and grammar: about 40 of 60, from 44 questions in 2 week tests\./.test(e.rows[0].aria), 'tests only: 言語知識 should be 29 of 44 × 60 = 40 from the two week tests: ' + (e && e.rows[0].aria));
    ok(e && e.rows[1].text.includes('—') && /no estimate yet/.test(e.rows[1].aria) && /mini mocks only/.test(e.rows[1].text), 'tests only: reading has no estimate, and says it comes from the mini mocks: ' + (e && e.rows[1].text));
    ok(e && e.totalAria === 'Estimated total: not yet, it needs all three sections.' && !e.chip, 'tests only: no total and no judgement: ' + (e && e.totalAria));
    ok(e && e.text.includes('The total needs all three sections: reading and listening come from the mini mocks, so take one.'), 'tests only: the verdict should send the learner to a mini mock: ' + (e && e.text));
    await shot(page, 'r-tests-only');
    await close(page);

    page = await open('screen=Readiness' + plan(mixedToo, 17));
    e = await estimate(page);
    ok(e && /about 42 of 60, from 70 questions in 2 week tests and 1 mixed review/.test(e.rows[0].aria), 'mixed review: 49 of 70 × 60 = 42 expected with the mixed review counted: ' + (e && e.rows[0].aria));
    await close(page);

    page = await open('screen=Readiness' + plan(results, 17));
    e = await estimate(page);
    ok(e && /about 40 of 60, from 51 questions in 2 week tests and 1 mini mock/.test(e.rows[0].aria), 'results: 言語知識 34 of 51 × 60 = 40: ' + (e && e.rows[0].aria));
    ok(e && /^Reading: about 60 of 60, from 2 questions in 1 mini mock, rough: few questions yet\./.test(e.rows[1].aria) && e.rows[1].text.includes('rough: few questions yet'), 'results: reading 2 of 2 → 60, called rough: ' + (e && e.rows[1].aria));
    ok(e && /^Listening: about 40 of 60, from 3 questions in 1 mini mock, rough/.test(e.rows[2].aria), 'results: listening 2 of 3 → 40: ' + (e && e.rows[2].aria));
    ok(e && e.totalAria === 'Estimated total: 140 of 180. The pass mark is 100.' && e.chip === '合格圏', 'results: total 140, 合格圏: ' + (e && e.totalAria + ' ' + e.chip));
    ok(e && e.text.includes('On these results you clear both marks: 100 in all and 19 in each section. Reading and listening rest on few questions so far: more mini mocks make it surer.'), 'results: the verdict, and that reading and listening rest on few questions: ' + (e && e.text));
    ok(e && e.text.includes('An estimate, not a score'), 'results: the card says it is an estimate');
    await shot(page, 'r-results');
    /* each mock's areas, in the mini mocks part of the tests card */
    /* one row a mock, in one table named for a screen reader */
    const table = await page.locator('#yk-stage [role="img"][aria-label^="Mini mock 1:"]').first().evaluate((el) => ({ aria: el.getAttribute('aria-label'), text: el.textContent.replace(/\s+/g, ' ').trim() }));
    ok(table.aria === 'Mini mock 1: 9 of 12; vocabulary 3 of 4, grammar 2 of 3, reading 2 of 2, listening 2 of 3', 'results: the mock\'s areas should be named: ' + table.aria);
    ok(table.text.replace(/ /g, '') === '模試文字・語彙文法読解聴解計13/42/32/22/39/12', 'results: the mock row should show its four areas and its total: ' + table.text);
    await page.locator('#yk-stage [role="img"][aria-label^="Mini mock 1:"]').first().scrollIntoViewIfNeeded();
    await shot(page, 'r-results-mocks');
    await close(page);

    page = await open('screen=Readiness' + plan(low, 17));
    e = await estimate(page);
    ok(e && e.chip === '基準点未満' && /^Listening: about 0 of 60/.test(e.rows[2].aria), 'under 19: listening 0 of 6 is under the section mark: ' + (e && e.chip + ' ' + e.rows[2].aria));
    ok(e && e.totalAria === 'Estimated total: 84 of 180. The pass mark is 100.', 'under 19: 39 + 45 + 0 = 84: ' + (e && e.totalAria));
    ok(e && e.text.includes('聴解 is under 19 on these results: a section under 19 fails the paper, whatever the total. The total is 16 short of 100 as well.'), 'under 19: the verdict names the section: ' + (e && e.text));
    await shot(page, 'r-under');
    const both = await page.locator('#yk-stage [role="img"][aria-label^="Mini mock 1:"]').first().evaluate((el) => ({ aria: el.getAttribute('aria-label'), text: el.textContent.replace(/\s+/g, '') }));
    ok(both.aria.includes('. Mini mock 2: 5 of 12; vocabulary 2 of 4, grammar 2 of 3, reading 1 of 2, listening 0 of 3') && both.text.endsWith('22/42/31/20/35/12'), 'under 19: mock 2 gets its own row: ' + JSON.stringify(both));
    await page.locator('#yk-stage [role="img"][aria-label^="Mini mock 1:"]').first().scrollIntoViewIfNeeded();
    await shot(page, 'r-under-mocks');
    await close(page);

    /* a mock kept only as the last run, with no areas: worked out from its answers */
    page = await open('screen=Readiness&plan=demo&day=17&mock=' + enc(lastRun));
    const row = await text(page, '#yk-stage [role="img"][aria-label^="Mini mock 1:"]');
    ok(row.replace(/ /g, '').endsWith(['1', byLast.v, byLast.g, byLast.r, byLast.l, '9/12'].join('')), 'last run: its areas worked out from its answers (' + JSON.stringify(byLast) + '): ' + row);
    e = await estimate(page);
    ok(e && e.rows.every((r) => /about \d+ of 60/.test(r.aria)), 'last run: every section has an estimate from it');
    await close(page);

    /* MockRun's note now says what Readiness does with the areas */
    page = await open('screen=MockRun&plan=demo&day=17&mock=' + enc(lastRun));
    ok((await stageText(page)).includes('Your score in each area goes to the Readiness tab, which estimates the paper\'s three scores out of 60 against its pass marks.'), 'MockRun: the result note should point to the estimate');
    await shot(page, 'mr-result');
    await close(page);
  });

  // ---------- engine-1: Readiness passes over a test a new plan left behind ----------
  await section('engine-1: every day done and late pass over N.passed days', async () => {
    const all = copy(DEMO);
    all.set = TODAY;
    /* (a review day holds a reading and a listening too) */
    all.days.forEach((x, i) => { x.p = i === 13 ? {} : x.t === 1 ? { t: 1 } : x.t === 2 ? { v: 1, r: 1, l: 1 } : { g: 3, k: 1, r: 1, l: 1 }; });
    ok(N.passed(all, 13) && all.days.every((x, i) => i === 13 || N.done(x) || N.empty(x)), 'engine-1: every day done but the week 2 test, which is passed over');
    let page = await open('screen=Readiness' + plan(all, 20));
    ok((await stageText(page)).includes('Every day done'), 'engine-1: every day done but a test left behind: "Every day done" expected');
    await shot(page, 'r-passed-all');
    await close(page);
    const late = copy(DEMO);
    late.set = TODAY;
    late.days.forEach((x, i) => { x.p = i === 13 || i >= 20 ? {} : x.t === 1 ? { t: 1 } : { g: 3, k: 1, r: 1, l: 1 }; });
    ok(N.passed(late, 13) && N.current(late) === 20, 'engine-1: in the late plan, the week 2 test is passed over and today is the day to work on');
    page = await open('screen=Readiness' + plan(late, 20));
    const t = await stageText(page);
    ok(t.includes('On schedule') && !/behind/.test(t), 'engine-1: a missed test before the plan was changed is not "behind": ' + (t.match(/\d+ days? behind|On schedule|Today done/) || [''])[0]);
    await close(page);
  });

  // ---------- engine-8: the earlier levels met so far ----------
  await section('engine-8: met so far is the sum of N.reviewCount over the days done', async () => {
    const want = (p) => Math.min(N.reviewPool.length, p.days.reduce((n, x, i) => { const q = x.p || {}; return n + ((x.t === 0 ? q.k >= 1 : x.t === 1 ? q.t >= 1 : q.v >= 1) ? N.reviewCount(p, i) : 0); }, 0));
    const done = copy(DEMO);
    done.days.forEach((x, i) => { if (i < 40) x.p = x.t === 1 ? { t: 1 } : x.t === 2 ? { v: 1 } : { g: 3, k: 1, r: 1, l: 1 }; });
    /* a plan saved against a larger bank: a day done whose kanji the bank no longer holds asked no review question (the
       engine counts none; the old rule of the screen counted two) */
    const stale = copy(results);
    stale.days[16].k = [99999];
    stale.days[16].w = [];
    ok(N.reviewCount(stale, 16) === 0, 'engine-8: the engine counts no review on a day of a kanji the bank does not hold');
    for (const [p, name] of [[results, 'sample plan'], [done, 'forty days done'], [stale, 'a kanji the bank no longer holds']]) {
      const page = await open('screen=Readiness' + plan(p, 17));
      const n = want(p);
      const shown = await page.locator('#yk-stage [role="img"][aria-label^="Review of the earlier levels"]').first().getAttribute('aria-label');
      ok(shown.startsWith('Review of the earlier levels: ' + n.toLocaleString('en-GB') + ' of 1,903 questions met.'), `engine-8 (${name}): ${n} met expected: ${shown}`);
      await close(page);
    }
  });

  // ---------- perf-5: the notebook's rows, fifty at a time ----------
  await section('perf-5: the notebook draws 50 rows and Show more; N.item once per entry', async () => {
    const at = Date.parse(N.add(TODAY, -2) + 'T09:00:00Z');
    const m = N.reviewPool.slice(0, 130).map((src, j) => ({ src, wrong: '—', at: at - j * 1000 }));
    const page = await open('screen=Notebook&plan=demo&day=17&m=' + enc(m));
    const rows = () => page.locator('#yk-stage div[lang="ja"][style*="font-size: 15px"][style*="nowrap"]').count();
    ok((await rows()) === 50, 'perf-5: 50 rows at first, got ' + (await rows()));
    ok((await text(page, '#yk-stage button:has-text("Show")')) === 'もっと見る Show 50 more of 80', 'perf-5: the button should offer 50 more of 80: ' + (await text(page, '#yk-stage button:has-text("Show")')));
    await page.evaluate(() => { const N1 = window.ykN1; const item = N1.item; window.__items = 0; N1.item = function (src) { window.__items++; return item.call(this, src); }; });
    await page.locator('#yk-stage button:has-text("Show 50 more")').click();
    /* the page's clock stands still, and two taps at one moment are a double tap (Shell.dc.html, K4): the next one comes later */
    await page.clock.runFor(400);
    await page.waitForTimeout(200);
    ok((await rows()) === 100, 'perf-5: 100 rows after Show more, got ' + (await rows()));
    await page.locator('#yk-stage button:has-text("Show 30 more")').click();
    await page.waitForTimeout(200);
    ok((await rows()) === 130 && (await page.locator('#yk-stage button:has-text("Show")').count()) === 0, 'perf-5: every row and no button after the last Show more');
    const tabs = page.locator('#yk-stage [role="tab"]');
    await tabs.nth(2).click();
    await page.waitForTimeout(200);
    await tabs.nth(0).click();
    await page.waitForTimeout(200);
    ok((await rows()) === 50, 'perf-5: a filter tap starts again at 50 rows, got ' + (await rows()));
    ok((await page.evaluate(() => window.__items)) === 0, 'perf-5: Show more and filter taps should rebuild no question, N.item was asked ' + (await page.evaluate(() => window.__items)) + ' times');
    await shot(page, 'n-long');
    await page.evaluate(() => { const el = [...document.querySelectorAll('#yk-stage *')].find((e) => getComputedStyle(e).overflowY === 'auto'); el.scrollTop = el.scrollHeight; });
    await shot(page, 'n-long-end');
    await close(page);
    /* a thousand mistakes (too many for the test server's address line: the notebook is mounted with them, as the
       Shell mounts it): still 50 rows, and a page the size of fifty */
    const big = N.reviewPool.slice(0, 1000).map((src, j) => ({ src, wrong: '—', at: at - j * 1000 }));
    const p2 = await open('screen=Notebook&plan=demo&day=17', { clock: false });
    const took = await p2.evaluate((big) => {
      const el = document.getElementById('yk-stage');
      window.preact.render(null, el);
      const t = performance.now();
      window.YK.mount('Notebook', { go: () => {}, app: { plan: window.ykN1.demo(), mistakes: big }, save: () => {}, miss: () => {} }, el);
      return Math.round(performance.now() - t);
    }, big);
    await p2.waitForTimeout(300);
    const count = await p2.evaluate(() => document.querySelectorAll('#yk-stage *').length);
    ok((await p2.locator('#yk-stage div[lang="ja"][style*="font-size: 15px"][style*="nowrap"]').count()) === 50 && count < 2500, 'perf-5: 1,000 mistakes should draw 50 rows, ' + count + ' elements');
    ok((await text(p2, '#yk-stage button:has-text("Show")')) === 'もっと見る Show 50 more of 950', 'perf-5: 950 more to show');
    const tap = await p2.evaluate(async () => {
      const t = performance.now();
      document.querySelectorAll('#yk-stage [role="tab"]')[2].click();
      await new Promise((r) => setTimeout(r, 0));
      return Math.round(performance.now() - t);
    });
    note('1,000 mistakes: the notebook mounted in ' + took + ' ms with ' + count + ' elements; a filter tap took ' + tap + ' ms');
    await close(p2);
    /* the cleared group: drawn only when unfolded, 50 at a time */
    const cleared = N.reviewPool.slice(0, 60).map((src, j) => ({ src, wrong: '—', at: at - j * 1000, step: 3, cleared: N.add(TODAY, -1) }));
    const p3 = await open('screen=Notebook&plan=demo&day=17&m=' + enc(cleared));
    const crows = () => p3.locator('#yk-stage div[lang="ja"][style*="font-size: 14px"][style*="nowrap"]').count();
    ok((await crows()) === 0, 'perf-5: the folded cleared group draws no row');
    await p3.locator('#yk-stage button[aria-expanded]:has-text("Cleared")').click();
    await p3.waitForTimeout(200);
    ok((await crows()) === 50 && (await p3.locator('#yk-stage button:has-text("Show 10 more")').count()) === 1, 'perf-5: the cleared group unfolds with 50 rows and Show 10 more, got ' + (await crows()));
    await p3.locator('#yk-stage button:has-text("Show 10 more")').click();
    await p3.waitForTimeout(200);
    ok((await crows()) === 60, 'perf-5: all 60 cleared rows after Show more');
    await shot(p3, 'n-cleared');
    await close(p3);
  });

  // ---------- engine-11: a notebook entry with no question part ----------
  await section('engine-11: g.<lesson> leaves the Notebook, Readiness and the Mock tab whole', async () => {
    const at = Date.parse(N.add(TODAY, -2) + 'T09:00:00Z');
    const lid = N.lessons[15].id;
    const m = [{ src: 'g.u1l1', wrong: '—', at }, { src: 'g.' + lid + '.d0', wrong: 'とあれば', at: at - 1000 }, { src: 'g.' + lid, wrong: '—', at: at - 2000 }];
    for (const screen of ['Notebook', 'Readiness', 'Mock']) {
      const page = await open('screen=' + screen + '&plan=demo&day=17&m=' + enc(m));
      const errs = await page.evaluate(() => [...document.querySelectorAll('.sc-logic-error')].map((e) => e.textContent));
      ok(!errs.length, `engine-11: ${screen} should not break: ${JSON.stringify(errs)}`);
      const badge = await page.locator('#yk-stage nav a[href="Notebook.dc.html"]').first().getAttribute('aria-label');
      ok(badge === 'Notebook, 1 due', `engine-11: ${screen}'s tab should count the one entry the bank can rebuild: ${badge}`);
      if (screen === 'Notebook') { ok((await text(page, '#yk-stage div[style*="font-size: 44px"]')) === '1', 'engine-11: the notebook shows the one entry it can rebuild'); await shot(page, 'n-stale'); }
      if (screen === 'Readiness') ok((await stageText(page)).includes('1 due today'), 'engine-11: Readiness counts the one due');
      await close(page);
    }
  });

  // ---------- a11y-2: underlines for a screen reader ----------
  await section('a11y-2: the underlined word, the kanji reading note, the answer in its sentence', async () => {
    let page = await open('screen=MockRun&plan=demo&day=17');
    await page.locator('#yk-stage button:has-text("Start section 1")').click();
    await page.clock.runFor(500);
    const q1 = await page.evaluate(() => {
      const box = [...document.querySelectorAll('#yk-stage div[lang="ja"]')].find((d) => d.style.fontSize === '18px');
      const hidden = [...box.querySelectorAll('.yk-sr')].map((s) => { const r = s.getBoundingClientRect(); return { t: s.textContent, w: r.width, h: r.height }; });
      const prev = box.previousElementSibling;
      return { text: box.textContent.replace(/\s+/g, ''), hidden, note: prev && prev.classList.contains('yk-sr') ? prev.textContent : '' };
    });
    ok(q1.text.includes('下線部：拒んだ（下線ここまで）'), 'a11y-2: question 1 should say where its underline starts and ends: ' + q1.text);
    ok(q1.hidden.length === 2 && q1.hidden.every((h) => h.w <= 1 && h.h <= 1), 'a11y-2: the words are visually hidden: ' + JSON.stringify(q1.hidden));
    ok(q1.note === 'A kanji reading question: a screen reader will say the reading.', 'a11y-2: a 漢字読み question has the hidden note before it: ' + q1.note);
    await page.locator('#yk-stage button:has-text("Next")').first().click();
    await page.clock.runFor(400);
    await page.locator('#yk-stage button:has-text("Next")').first().click();
    await page.clock.runFor(400);
    const q3 = await page.evaluate(() => [...document.querySelectorAll('#yk-stage div[lang="ja"]')].find((d) => d.style.fontSize === '18px').textContent.replace(/\s+/g, ''));
    ok(q3.includes('下線部：ことごとく（下線ここまで）') && !(await page.locator('#yk-stage .yk-sr:has-text("A kanji reading question")').count()), 'a11y-2: question 3 (言い換え類義) is marked, with no kanji note: ' + q3);
    await shot(page, 'mr-q3');
    await close(page);
    /* the answer in its sentence, in the answers */
    page = await open('screen=MockRun&plan=demo&day=17&mock=' + enc(lastRun));
    await page.locator('#yk-stage button:has-text("Answers and reasons")').click();
    await page.clock.runFor(400);
    const ans = await page.evaluate(() => [...document.querySelectorAll('#yk-stage div[lang="ja"]')].filter((d) => d.style.fontSize === '14px' && d.style.fontFamily.includes('Klee')).map((d) => d.textContent.replace(/\s+/g, '')));
    ok(ans[0] && ans[0].includes('正解：拒んだ（こばんだ）（ここまで）'), 'a11y-2: the answer in its sentence should be marked: ' + ans[0]);
    const why = await page.evaluate(() => [...document.querySelectorAll('#yk-stage div')].find((d) => d.style.fontSize === '13px' && d.style.wordBreak === 'keep-all'));
    ok(why !== undefined, 'a11y-6: the reasons keep a Japanese word whole (word-break: keep-all)');
    ok(await page.evaluate(() => [...document.querySelectorAll('#yk-stage span[lang="ja"]')].some((sp) => sp.textContent === '拒む' && sp.parentElement.style.wordBreak === 'keep-all')), 'a11y-6: Japanese quoted in a reason is drawn in lang="ja"');
    await shot(page, 'mr-answers');
    await close(page);
    /* a notebook row with an underlined word */
    const at = Date.parse(N.add(TODAY, -2) + 'T09:00:00Z');
    const iikae = N.words.map((w, wi) => wi).find((wi) => { const q = N.wordQ(wi); return q && q.type === '言い換え類義'; });
    const wsrc = 'w.' + N.lessons[N.words[iikae].li].id + '.' + N.words[iikae].i;
    page = await open('screen=Notebook&plan=demo&day=17&m=' + enc([{ src: wsrc, wrong: '—', at }, { src: 'm1.1', wrong: 'はばんだ', at: at - 1000 }]));
    const lines = await page.evaluate(() => [...document.querySelectorAll('#yk-stage div[lang="ja"]')].filter((d) => d.style.fontSize === '15px' && d.style.whiteSpace === 'nowrap').map((d) => ({ t: d.textContent, a: [...d.querySelectorAll('.yk-sr')].filter((s) => s.textContent === '下線部：').length, z: [...d.querySelectorAll('.yk-sr')].filter((s) => s.textContent === '（下線ここまで）').length })));
    ok(lines.length === 2 && lines.every((l) => l.a === 1 && l.z === 1 && /下線部：[^（]+（下線ここまで）/.test(l.t)), 'a11y-2: each notebook row says once where its underline starts and ends: ' + JSON.stringify(lines));
    await shot(page, 'n-underline');
    await close(page);
  });

  // ---------- a11y-10 and a11y-4: the clock setting, and what is said ----------
  await section('a11y-10 and a11y-4: MockRun follows app.prefs.time and says what changes', async () => {
    /* through the Shell, when it passes app.prefs (wpi) */
    let page = await open('screen=MockRun&plan=demo&day=17&prefs=' + enc({ time: 1.5 }));
    const viaShell = await page.evaluate(() => !!(window.ykShell && (window.ykShell.state() || {}).prefs));
    if (viaShell) ok((await stageText(page)).includes('15分・1.5倍'), 'a11y-10: with &prefs={"time":1.5} the briefing should give 15分・1.5倍');
    else standIns.add('the Shell does not pass app.prefs yet: the clock setting was checked with MockRun mounted on its own, app.prefs in its props');
    await close(page);

    /* the setting as it is: one live region from the first render, the clock counting down, thirty seconds said once */
    page = await open('screen=MockRun&plan=demo&day=17');
    const region = await page.$('#yk-stage [role="status"][aria-live="polite"]');
    ok((await live(page)).length === 1 && (await region.evaluate((el) => el.classList.contains('yk-sr'))), 'a11y-4: one polite live region (.yk-sr) from the first render');
    ok((await stageText(page)).includes('10分') && !(await stageText(page)).includes('倍'), 'a11y-10: time 1 keeps the paper\'s 10 minutes, with no factor');
    await page.locator('#yk-stage button:has-text("Start section 1")').click();
    await page.clock.runFor(300);
    ok((await live(page))[0] === 'Section 1, question 1 of 9. 10 minutes on the clock.', 'a11y-4: the start of section 1 is said: ' + (await live(page))[0]);
    /* (a tap within 350 ms of the start is taken as the start's second tap, and ignored) */
    await page.clock.runFor(100);
    await page.locator('#yk-stage button:has-text("Next")').first().click();
    await page.clock.runFor(300);
    ok((await live(page))[0] === 'Question 2 of 9.', 'a11y-4: the next question is said: ' + (await live(page))[0]);
    await page.clock.runFor((600 - 33) * 1000);
    ok((await live(page))[0] === 'Question 2 of 9.', 'a11y-4: the clock is never said each second: ' + (await live(page))[0]);
    await page.clock.runFor(4000);
    ok((await live(page))[0] === '30 seconds left in this section.', 'a11y-4: thirty seconds left is said: ' + (await live(page))[0]);
    await page.clock.runFor(5000);
    ok((await live(page))[0] === '30 seconds left in this section.' && (await text(page, '#yk-stage [role="timer"]')) === '0:24', 'a11y-4: and said once, the clock going on: ' + (await text(page, '#yk-stage [role="timer"]')));
    await page.clock.runFor(30000);
    ok((await stageText(page)).includes('Time ran out') && (await live(page))[0] === 'Time is up: your answers were handed in. Break: 1 minute.', 'a11y-10: time 1 still ends section 1 by time, and says so: ' + (await live(page))[0]);
    ok(await region.evaluate((el) => el.isConnected), 'a11y-4: the live region is the same element all the way');
    await page.locator('#yk-stage button:has-text("Start section 2")').click();
    await page.clock.runFor(300);
    ok((await live(page))[0] === 'Listening. Question 1 of 3. The audio plays once.', 'a11y-4: the listening and its first question are said: ' + (await live(page))[0]);
    await page.clock.runFor(8000);
    ok((await live(page))[0] === 'Answer now: 6 seconds.', 'a11y-4: the answer time is said with its length (6 s without sound): ' + (await live(page))[0]);
    await shot(page, 'mr-t1-answer');
    await close(page);

    /* 1.5 and 2 times: the section clock, the answer time, the factor beside each time */
    for (const [time, sec, ans, factor, words] of [[1.5, 900, 9, '1.5倍', 'one and a half times'], [2, 1200, 12, '2倍', 'twice']]) {
      page = await open('screen=MockRun&plan=demo&day=17');
      await mountRun(page, { time });
      const t0 = await stageText(page);
      ok(t0.includes(sec / 60 + '分・' + factor) && t0.includes('with ' + words + ' the paper\'s time, as set in the menu') && t0.includes('Each answer time is ' + words + ' as long.'), `a11y-10 (${time}): the briefing gives ${sec / 60}分・${factor} and says so`);
      if (time === 1.5) await shot(page, 'mr-t15-brief');
      await page.locator('#yk-stage button:has-text("Start section 1")').click();
      await page.clock.runFor(1100);
      const clock = await text(page, '#yk-stage [role="timer"]');
      const label = await page.locator('#yk-stage [role="timer"]').first().getAttribute('aria-label');
      /* the factor sits in the band's sub line, after the section's place, so the section's title keeps its room (p-day-9) */
      const bandSub = await page.evaluate(() => { const t = [...document.querySelectorAll('#yk-stage div[lang="ja"]')].find((d) => /言語知識/.test(d.textContent)); return t && t.nextElementSibling ? t.nextElementSibling.textContent.replace(/\s+/g, ' ').trim() : ''; });
      ok(clock === Math.floor((sec - 1) / 60) + ':59' && bandSub === 'Section 1 of 2 · ' + factor && label.includes('with ' + words + ' the paper\'s time'), `a11y-10 (${time}): the clock runs from ${sec / 60}:00 with ${factor} beside it in the band: ${clock} / ${bandSub} / ${label}`);
      ok((await live(page))[0] === `Section 1, question 1 of 9. ${sec / 60} minutes on the clock.`, `a11y-4 (${time}): the start says the time: ` + (await live(page))[0]);
      if (time === 1.5) await shot(page, 'mr-t15-q1');
      await page.clock.runFor((sec - 2) * 1000);
      ok((await page.locator('#yk-stage [role="timer"]').count()) === 1, `a11y-10 (${time}): still in section 1 a second before its time`);
      await page.clock.runFor(2000);
      ok((await stageText(page)).includes('Time ran out'), `a11y-10 (${time}): section 1 ends at ${sec} s`);
      await page.locator('#yk-stage button:has-text("Start section 2")').click();
      await page.clock.runFor(8000);
      ok((await live(page))[0] === `Answer now: ${ans} seconds.`, `a11y-10 (${time}): the answer time is ${time} times as long: ` + (await live(page))[0]);
      ok((await stageText(page)).includes('解答時間 Answer now') && (await stageText(page)).includes(factor), `a11y-10 (${time}): the answer time shows ${factor}`);
      if (time === 2) await shot(page, 'mr-t2-answer');
      await page.clock.runFor(ans * 1000 - 600);
      ok((await live(page))[0] === `Answer now: ${ans} seconds.`, `a11y-10 (${time}): the answer time lasts ${ans} s`);
      await page.clock.runFor(1000);
      ok((await live(page))[0] === 'Question 2 of 3.', `a11y-10 (${time}): then the next question: ` + (await live(page))[0]);
      await page.clock.runFor(90000);
      const res = await stageText(page);
      ok(res.includes(Math.floor(sec / 60) + ':00 of ' + Math.floor(sec / 60) + ':00 · ' + factor), `a11y-10 (${time}): the result gives the time used of ${sec / 60}:00 with ${factor}`);
      if (time === 1.5) await shot(page, 'mr-t15-result');
      await close(page);
    }

    /* no clock: section 1 counts up and never ends by time; each answer time waits for Next */
    page = await open('screen=MockRun&plan=demo&day=17');
    await mountRun(page, { time: 0 });
    const t0 = await stageText(page);
    ok(t0.includes('時間制限なし') && t0.includes('Section 1 has no time limit') && t0.includes('After each question, answer and tap Next.'), 'a11y-10 (0): the briefing says there is no time limit');
    await page.locator('#yk-stage button:has-text("Start section 1")').click();
    await page.clock.runFor(300);
    ok((await live(page))[0] === 'Section 1, question 1 of 9. No time limit.', 'a11y-4 (0): the start says there is no time limit: ' + (await live(page))[0]);
    await page.clock.runFor(5000);
    ok((await text(page, '#yk-stage [role="timer"]')) === '0:05', 'a11y-10 (0): the clock counts up: ' + (await text(page, '#yk-stage [role="timer"]')));
    await shot(page, 'mr-t0-q1');
    await page.clock.runFor(20 * 60 * 1000);
    const lbl = await page.locator('#yk-stage [role="timer"]').first().getAttribute('aria-label');
    ok((await text(page, '#yk-stage [role="timer"]')) === '20:05' && lbl === 'Time so far in this section: 20:05, no time limit', 'a11y-10 (0): twenty minutes on, still section 1, nothing said each second: ' + lbl);
    ok(!/seconds left/.test((await live(page))[0]), 'a11y-10 (0): no thirty-seconds warning without a clock');
    await page.locator('#yk-stage button[aria-label="Open the answer sheet"]').click();
    await page.clock.runFor(400);
    await page.locator('#yk-stage button:has-text("Submit")').click();
    await page.clock.runFor(400);
    ok(!(await stageText(page)).includes('Time ran out') && (await live(page))[0] === 'Section 1 handed in. Break: 1 minute.', 'a11y-10 (0): handed in by the learner: ' + (await live(page))[0]);
    await page.locator('#yk-stage button:has-text("Start section 2")').click();
    await page.clock.runFor(8000);
    ok((await live(page))[0] === 'Answer now, then tap Next.', 'a11y-4 (0): the open answer time is said: ' + (await live(page))[0]);
    await page.clock.runFor(120000);
    ok((await page.locator('#yk-stage button:has-text("Next question")').count()) === 1 && (await text(page, '#yk-stage div[style*="tabular-nums"]:not([role])')) === '2:00', 'a11y-10 (0): two minutes on, the answer time still waits, its clock counting up');
    await shot(page, 'mr-t0-answer');
    await page.locator('#yk-stage button:has-text("Next question")').click();
    await page.clock.runFor(400);
    ok((await live(page))[0] === 'Question 2 of 3.', 'a11y-10 (0): Next goes on to question 2: ' + (await live(page))[0]);
    await page.clock.runFor(9000);
    ok((await live(page))[0] === 'Choose 1, 2, 3 or 4 now, then tap Next.', 'a11y-4 (0): 概要理解\'s four spoken choices: ' + (await live(page))[0]);
    await page.locator('#yk-stage button:has-text("Next question")').click();
    await page.clock.runFor(6000);
    ok((await live(page))[0] === 'Choose 1, 2 or 3 now, then tap Next.', 'a11y-4 (0): 即時応答\'s three replies: ' + (await live(page))[0]);
    ok((await page.locator('#yk-stage button:has-text("See the result")').count()) === 1, 'a11y-10 (0): the last answer time goes on to the result');
    await shot(page, 'mr-t0-last');
    await page.locator('#yk-stage button:has-text("See the result")').click();
    await page.clock.runFor(400);
    ok((await stageText(page)).includes('20:05, no time limit') && (await live(page))[0] === 'Result: 0 of 12 correct.', 'a11y-10 (0): the result gives the time taken with no time limit: ' + (await live(page))[0]);
    const saved = await page.evaluate(() => window.__saved);
    ok(saved.length === 1 && saved[0].plan && saved[0].plan.mocks[1].used[0] === 1205, 'a11y-10 (0): the run is saved with the time it took: ' + JSON.stringify(saved.map((s) => s.plan && s.plan.mocks[1].used)));
    await close(page);
  });

  // ---------- perf-6: the listening clips decoded a part or two ahead ----------
  await section('perf-6: MockRun decodes the next one or two clips, not the paper', async () => {
    const page = await open('screen=MockRun&plan=demo&day=17', { sound: true, clock: false });
    const clips = await page.evaluate(() => {
      const snd = window.ykSound;
      if (!snd) return null;
      window.__ready = [];
      const ready = snd.ready;
      snd.ready = function (keys) { window.__ready.push(keys.slice()); return ready.call(this, keys); };
      return true;
    });
    if (!ok(clips, 'perf-6: the sound player should be there')) { await close(page); return; }
    const L = ['m10_q', 'm10_talk', 'm10_q2', 'm11_talk', 'm11_q', 'm12_line', 'm12_replies'];
    await page.locator('#yk-stage button:has-text("Start section 1")').click();
    await page.waitForTimeout(300);
    let calls = await page.evaluate(() => window.__ready);
    ok(calls.length === 1 && JSON.stringify(calls[0]) === JSON.stringify(L.slice(0, 2)), 'perf-6: section 1 decodes only the first two listening clips: ' + JSON.stringify(calls));
    await page.locator('#yk-stage button[aria-label="Open the answer sheet"]').click();
    await page.waitForTimeout(500);
    await page.locator('#yk-stage button:has-text("Submit")').click();
    await page.waitForTimeout(500);
    await page.locator('#yk-stage button:has-text("Start section 2")').click();
    await page.waitForFunction(() => window.__ready.some((k) => k[0] === 'm10_q2'), null, { timeout: 20000 }).catch(() => {});
    calls = await page.evaluate(() => window.__ready);
    const sizes = calls.map((k) => k.length);
    ok(calls.every((k) => k.length <= 2), 'perf-6: never more than two clips at a time: ' + JSON.stringify(calls));
    ok(!calls.some((k) => k.some((c) => /^m12/.test(c))), 'perf-6: question 3\'s clips are not decoded while question 1 plays: ' + JSON.stringify(calls));
    ok(calls.some((k) => JSON.stringify(k) === JSON.stringify(['m10_talk', 'm10_q2'])) && calls.some((k) => JSON.stringify(k) === JSON.stringify(['m10_q2', 'm11_talk'])), 'perf-6: each part decodes the next two as it starts: ' + JSON.stringify(calls));
    note('ready() calls up to question 1\'s talk: ' + JSON.stringify(calls) + ' (sizes ' + sizes.join(', ') + ')');
    await close(page);
  });

  // ---------- design-16: the pressed look ----------
  await section('design-16: data-press on the flat 3D buttons, sinking 3 px while pressed', async () => {
    const pressed = async (page, sel) => {
      const el = page.locator(sel).first();
      const box = await el.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      const st = await el.evaluate((e) => ({ t: getComputedStyle(e).transform, s: getComputedStyle(e).boxShadow, press: e.hasAttribute('data-press'), inline: e.getAttribute('style') }));
      await page.mouse.move(2, 2);
      await page.mouse.up();
      return st;
    };
    const check = async (page, sel, name) => {
      const st = await pressed(page, sel);
      ok(st.press && /box-shadow: [^;]*0px 3px 0px|box-shadow: 0 3px 0/.test(st.inline) && !/rotate/.test(st.inline), name + ': data-press on a button with the flat 3px shadow');
      ok(/matrix\(1, 0, 0, 1, 0, 3\)/.test(st.t) && st.s === 'none', name + ': pressed, it sinks 3 px onto its shadow: ' + st.t + ' / ' + st.s);
    };
    let page = await open('screen=Readiness&plan=demo&day=17');
    await page.locator('#yk-stage a[href="Mock.dc.html"][data-press]').first().scrollIntoViewIfNeeded();
    await check(page, '#yk-stage a[href="Notebook.dc.html"][data-press]', 'Readiness Notebook');
    await check(page, '#yk-stage a[href="Mock.dc.html"][data-press]', 'Readiness Mock exam');
    await close(page);
    page = await open('screen=Mock&plan=demo&day=17&mock=' + enc(lastRun));
    await check(page, '#yk-stage a:has-text("Result")', 'Mock Result');
    await check(page, '#yk-stage a:has-text("Again")', 'Mock Again');
    await close(page);
    page = await open('screen=Mock&plan=demo&day=17');
    await check(page, '#yk-stage a:has-text("Start")', 'Mock Start');
    await shot(page, 'm-tab');
    await close(page);
    const at = Date.parse(N.add(TODAY, -2) + 'T09:00:00Z');
    page = await open('screen=Notebook&plan=demo&day=17&m=' + enc([{ src: 'm1.1', wrong: 'はばんだ', at }]));
    await check(page, '#yk-stage a[href="Review.dc.html"]', 'Notebook Review');
    await close(page);
    page = await open('screen=Notebook&plan=demo&day=17');
    await check(page, '#yk-stage a[href="Today.dc.html"]', 'Notebook Today\'s study');
    await shot(page, 'n-empty');
    await close(page);
    page = await open('screen=MockRun&plan=demo&day=17');
    await page.locator('#yk-stage button:has-text("Start section 1")').click();
    await page.clock.runFor(400);
    await check(page, '#yk-stage button[aria-pressed="false"][data-press]', 'MockRun option');
    await close(page);
  });

  // ---------- a11y-6 and design-21 in the other states, and the names that were mixed ----------
  await section('a11y-6 and design-21: the other states of the four screens', async () => {
    let page = await open('screen=Mock&plan=demo&day=17&mock=' + enc(lastRun));
    ok((await page.locator('#yk-stage h1 span[lang="ja"]:text-is("模擬試験")').count()) === 1, 'a11y-6: the Mock tab\'s title is in lang="ja"');
    const closed = await page.locator('#yk-stage button[aria-expanded="false"]').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')));
    ok(closed.length === 3 && closed[0] === 'Mini mock 2, best after week 4 · 22 Oct, best in 8 days', 'a11y-6: the closed cards are named in English, the date too: ' + JSON.stringify(closed));
    ok((await page.locator('#yk-stage [role="img"][aria-label="Vocabulary 3 of 4, grammar 2 of 3, reading 2 of 2, listening 2 of 3"]').count()) === 1, 'a11y-6: the last result\'s areas are named in English');
    ok((await stageText(page)).includes('Best after week 2 · 8 Oct') && !(await stageText(page)).includes('10月8日'), 'a11y-6: the English line gives the date in English');
    await shot(page, 'm-taken');
    await close(page);
    page = await open('screen=MockRun&plan=demo&day=17');
    await shot(page, 'mr-brief');
    await page.locator('#yk-stage button:has-text("Start section 1")').click();
    await page.clock.runFor(400);
    await shot(page, 'mr-q1');
    await page.locator('#yk-stage button[aria-label="Open the answer sheet"]').click();
    await page.clock.runFor(400);
    const sheet = await page.locator('#yk-stage [role="dialog"] button[aria-label^="Question"]').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')));
    ok(sheet.length === 9 && sheet[0] === 'Question 1, not answered', 'a11y-6: the answer sheet\'s rows are named in English: ' + sheet[0]);
    await shot(page, 'mr-sheet');
    await page.locator('#yk-stage button:has-text("Submit")').click();
    await page.clock.runFor(400);
    await shot(page, 'mr-break');
    await page.locator('#yk-stage button:has-text("Start section 2")').click();
    await page.clock.runFor(1000);
    await shot(page, 'mr-listening');
    await page.locator('#yk-stage button[aria-label="Quit the mock"]').click();
    await page.clock.runFor(400);
    await shot(page, 'mr-quit');
    await close(page);
    page = await open('screen=Readiness&plan=demo&day=17');
    const chips = await page.evaluate(() => [...document.querySelectorAll('#yk-stage div')].filter((d) => /^Wk \d+$/.test(d.textContent.trim())).map((d) => getComputedStyle(d).fontSize));
    ok(chips.length && chips.every((f) => f === '11px'), 'design-21: the week chips\' labels are 11 px: ' + JSON.stringify(chips));
    await shot(page, 'r-demo');
    await close(page);
  });

  await browser.close();
  for (const s of standIns) console.log('stand-in: ' + s);
  console.log(fails ? `FIX PROGRESS FAIL (${fails})` : 'FIX PROGRESS PASS');
  process.exit(fails ? 1 : 0);
})().catch(async (e) => {
  console.log('FIX PROGRESS FAIL: ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' '));
  if (browser) await browser.close();
  process.exit(1);
});
