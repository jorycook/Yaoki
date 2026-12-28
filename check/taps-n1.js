// Quick double taps in the N1 app: every button of a mini mock, from its briefing to its last script, and the buttons of
// the other screens whose place something else takes. Each is tapped once on one page, and twice on two others: a moment
// apart, and on a page that the first tap holds up, as it does a slow phone. The three must then show the same: the
// second tap has not rubbed out the answer, skipped a question, closed what the first one opened or pressed what came
// after it. Some are tapped at an edge, the second tap just past it, or with a miss between two taps. Two are tapped once
// and twice just after the mock has moved on by itself, the clock run out or the next question come: that must show what
// it shows untouched. Then what must still count: the button beside, tapped straight after, and the same button a moment
// later.
// The sound scripts come back empty, so the listening goes by its timing, which the check runs on.
// usage: YK_LEVEL=N1 bash run-app.sh taps-n1.js     (prints TAPS PASS, about a minute and a half)
//        ONLY=listening                             (the cases whose name has this in it)
const { chromium } = require('playwright');
const { openBoard } = require('./rt-check.js');
const { playOut, waitPhase } = require('./games-helpers.js');

const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const enc = (o) => encodeURIComponent(JSON.stringify(o));
const J = (x) => JSON.stringify(x);
const sleep = (ms) => new Promise((go) => setTimeout(go, ms));
const fail = [];
const logs = [];
const ok = (cond, what) => { if (!cond) { fail.push(what); console.log('  FAIL ' + what); } };

/* ---------- the screens, and how to get to each moment ---------- */
const AT = 'plan=demo&day=17&ykdate=2026-10-14';
const LESSON = 'plan=demo&day=17&ykdate=2026-10-11';
const MOCK = 'screen=MockRun&' + AT;
/* the run with no clock (the menu's time setting): each answer time waits for Next */
const UNTIMED = MOCK + '&prefs=' + enc({ time: 0 });
/* a phone whose sound has played before and does not start now: the listening stops after three seconds and asks */
const STUCK = MOCK + '&stuck=1';
/* a mini mock already taken: MockRun opens at its result */
const TAKEN = MOCK + '&mock=' + enc({ id: 1, a: { 1: 1, 2: 1, 3: 1, 10: 1 }, used: [300], done: true, score: 3, of: 12, at: '2026-10-14' });
const DUE = Date.parse('2026-10-10T09:00:00');
const MISSED = '&m=' + enc([0, 1, 2].map((n) => ({ src: 'w.u1l1.' + n, wrong: '誤り', at: DUE })));
const CLEARED = '&m=' + enc([0, 1, 2].map((n) => ({ src: 'w.u1l1.' + n, wrong: '誤り', at: DUE, step: 3, cleared: '2026-10-13' })));
const WEEK = 'screen=WeekTest&plan=demo&day=20&ykdate=2026-10-14';
const ROUND = 'screen=Round&plan=demo&day=17&ykdate=2026-11-18&games=' + enc({ now: { g: 'kai', mode: 'mix', set: '', day: '', stage: '', len: 5, from: 'Games' } });

const button = (words) => `#yk-stage button:has-text("${words}")`;
const link = (words) => `#yk-stage a:has-text("${words}")`;
const named = (name) => `#yk-stage [aria-label^="${name}"]`;
/* the answers of a question, in either section (the flag is a pressed button too) */
const answer = (n) => `#yk-stage button[aria-pressed]:not(:has-text("見直す")) >> nth=${n - 1}`;
const NEXT = button('つぎへ');
const PREV = button('まえへ');
const FLAG = button('見直す');
const CROSS = '#yk-stage button[aria-label="Quit the mock"]';
const SHEET = named('Open the answer sheet');
const SHADE = named('Close the answer sheet');
const KEEP = button('つづける');
const START = button('Start section 1');
const SUBMIT = button('提出する');
const ENDED = 'button:has-text("つぎへ"), #yk-stage button:has-text("結果へ")';
const KANJI = '#yk-stage [role="listitem"] button >> nth=0';
const TILE = '#yk-stage button[data-bank]';
const toBreak = [START, SHEET, SUBMIT];
const toListening = [...toBreak, button('Start section 2')];
/* the listening run on until the page says this */
const until = (words) => ({ until: words });
/* until the page says this by itself */
const says = (words) => ({ says: words });
/* the app put aside and taken up again: the listening waits on its sheet */
const aside = { aside: true };
/* every kanji written before: the kanji sheet's Next is open from the start */
const written = { written: true };
/* the section's clock run out, and the break come up by itself */
const timeUp = { timeUp: true };
/* every question answered, the last one too, and its おわる not yet tapped */
const answered = { answered: true };
/* a round played to its result */
const played = { played: true };
const nextQuestion = [until('then tap Next'), ENDED];

/* where on a button: near its left end, its upper or lower edge */
const left = (b) => [b.x + 4, b.y + b.height / 2];
const high = (b) => [b.x + b.width / 2, b.y + 4];
const low = (b) => [b.x + b.width / 2, b.y + b.height - 4];
/* name, address, the taps that lead there, the button, and how it is tapped when not twice at its middle. at: where, a
   place or one of the three above; then: how far from the first tap the next ones land; slip: the button beside it that
   the second tap slips onto, by less than the 18 px from which it counts there; short: or stops so far short of it, in
   the gap, where the browser moves the tap onto that button, further than the finger went; wait: how soon after the
   page got there by itself, and gap: the time from the first tap to the last then */
const CASES = [
  ['mock briefing: Start', MOCK, [], START],
  ['mock briefing: the back arrow', MOCK, [], named('Back to the mock exam tab')],
  ['mock paper: an answer', MOCK, [START], answer(2)],
  ['mock paper: the marked answer, rubbed out once', MOCK, [START, answer(2)], answer(2)],
  ['mock paper: the flag', MOCK, [START], FLAG],
  ['mock paper: the flag, taken down once', MOCK, [START, FLAG], FLAG],
  ['mock paper: Next', MOCK, [START], NEXT],
  ['mock paper: Previous', MOCK, [START, NEXT, NEXT, NEXT], PREV],
  ['mock paper: the last Next, to the answer sheet', MOCK, [START, SHEET, named('Question 9,')], button('解答用紙へ')],
  ['mock paper: an answer, slipping onto the next', MOCK, [START], answer(2), { slip: answer(3) }],
  ['mock paper: an answer, slipping into the gap before the next', MOCK, [START], answer(2), { slip: answer(3), short: 3 }],
  ['mock paper: the last answer, slipping onto the flag', MOCK, [START], answer(4), { slip: FLAG }],
  ['mock paper: an answer, a miss beside it, the answer', MOCK, [START], answer(2), { at: left, then: [[-18, 2], [3, 3]] }],
  ['mock paper: Next, a miss above it, Next', MOCK, [START], NEXT, { at: high, then: [[5, -25], [-4, 8]] }],
  ['mock paper: Next, then Previous beside it, just woken', MOCK, [START], NEXT, { at: left, then: [[-22, 0]] }],
  ['mock paper: the clock runs out under it', MOCK, [START, NEXT, timeUp], button('Start section 2'), { wait: 420, gap: 280 }],
  ['mock paper: the cross', MOCK, [START], CROSS],
  ['mock paper: the answer sheet', MOCK, [START], SHEET],
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ['mock answer sheet: row ' + n, MOCK, [START, SHEET], named(`Question ${n},`)]),
  ['mock answer sheet: Back, over Previous', MOCK, [START, NEXT, NEXT, SHEET], button('もどる')],
  ['mock answer sheet: closed over the cross', MOCK, [START, SHEET], SHADE, { at: [28, 72] }],
  ['mock answer sheet: closed over its own button', MOCK, [START, SHEET], SHADE, { at: [345, 72] }],
  ['mock answer sheet: closed over the question', MOCK, [START, SHEET], SHADE, { at: [195, 170] }],
  ['mock answer sheet: Submit', MOCK, [START, SHEET], SUBMIT],
  ['mock quit sheet: Continue', MOCK, [START, CROSS], KEEP],
  ['mock quit sheet: closed over the cross', MOCK, [START, CROSS], CROSS, { at: [28, 72] }],
  ['mock quit sheet: Quit', MOCK, [START, CROSS], link('中止する')],
  ['mock break: the test sound', MOCK, toBreak, named('Play the test sound')],
  ['mock break: the cross', MOCK, toBreak, CROSS],
  ['mock break: Start section 2', MOCK, toBreak, button('Start section 2')],
  ['mock listening: a printed answer', MOCK, toListening, answer(2)],
  ['mock listening: a printed answer, in the answer time', MOCK, [...toListening, until('Answer now')], answer(3)],
  ['mock listening: a printed answer, as the question comes up', MOCK, [...toListening, until('2 / 3')], answer(2), { wait: 420, gap: 280 }],
  ['mock listening: the cross', MOCK, toListening, CROSS],
  ['mock listening: Continue on the quit sheet', MOCK, [...toListening, CROSS], KEEP],
  ['mock listening: Continue after a pause', MOCK, [...toListening, aside], KEEP],
  ['mock listening: Quit after a pause', MOCK, [...toListening, aside], link('中止する')],
  ['mock listening, no sound comes: Try again', STUCK, [...toListening, says('音声を再生できません')], button('もう一度試す')],
  ['mock listening, no sound comes: Continue without sound', STUCK, [...toListening, says('音声を再生できません')], button('音声なしで続ける')],
  ['mock listening, no clock: Next question', UNTIMED, [...toListening, until('then tap Next')], ENDED],
  ['mock listening, no clock: a spoken answer', UNTIMED, [...toListening, ...nextQuestion], answer(2)],
  ['mock listening, no clock: a spoken answer, slipping onto the next', UNTIMED, [...toListening, ...nextQuestion], answer(1), { slip: answer(2) }],
  ['mock listening, no clock: See the result', UNTIMED, [...toListening, ...nextQuestion, ...nextQuestion, until('then tap Next')], ENDED],
  ['mock result: Answers and reasons', TAKEN, [], button('解答と解説')],
  ['mock result: Close', TAKEN, [], link('とじる')],
  ['mock result: the back arrow', TAKEN, [], named('Back to the mock exam tab')],
  ['mock answers: the back arrow', TAKEN, [button('解答と解説')], named('Back to the result')],
  ['mock answers: another area', TAKEN, [button('解答と解説')], '#yk-stage [role="tab"] >> nth=1'],
  ['mock answers: Show the script', TAKEN, [button('解答と解説'), '#yk-stage [role="tab"] >> nth=3'], button('Show the script')],
  ['mock answers: Hide the script', TAKEN, [button('解答と解説'), '#yk-stage [role="tab"] >> nth=3', button('Show the script')], button('Hide the script')],
  ['mock tab: another mock', 'screen=Mock&' + AT, [], named('Mini mock 2,')],
  ['drill: Check', 'screen=Drill&' + LESSON, [answer(1)], button('こたえる')],
  ['reading: Check', 'screen=Reading&' + AT, [answer(1)], button('こたえる')],
  ['review: Check', 'screen=Review&' + AT + MISSED, [answer(1)], button('こたえる')],
  ['grammar: the next pattern', 'screen=Teach&' + LESSON, [], button('Next: ')],
  ['grammar: the next pattern, then the arrow back beside it', 'screen=Teach&' + LESSON, [button('Next: ')], button('Next: '), { at: left, then: [[-22, 0]] }],
  ['grammar: an example played', 'screen=Teach&' + LESSON, [], named('Play example 1')],
  ['★ question: Check', 'screen=Star&' + LESSON, Array(4).fill(TILE), button('こたえる')],
  ['★ question: the last tile, then Check under it, just woken', 'screen=Star&' + LESSON, Array(3).fill(TILE), TILE, { at: low, then: [[0, 30]] }],
  ['exam-style step: the last answer in', 'screen=Exam&' + LESSON, [answered], button('おわる')],
  ['kanji sheet: the next kanji', 'screen=Today&plan=demo&day=16&ykdate=2026-10-14', [written, link('Kanji and words'), KANJI, button('Next kanji')], button('Next kanji')],
  ['week test: Start', WEEK, [], button('Start the test')],
  ['week test: the cross', WEEK, [button('Start the test')], named('Quit the test')],
  ['week test: the last answer in', WEEK, [button('Start the test'), answered], button('おわる')],
  ['notebook: the cleared ones', 'screen=Notebook&' + AT + CLEARED, [], button('卒業')],
  ['game result: This round', ROUND, [played], button('このラウンド')],
  ['goal: the first eye', 'screen=Goal&ykdate=2026-10-14', [], button('片目を入れる')],
  ['goal: another exam date, over Update the plan', 'screen=Main&' + AT, [link('Change the plan'), button('2026年12月6日'), button('2027年7月4日')], button('決定')],
];

/* ---------- a page ---------- */
let browser;
const open = async (query) => {
  const { page, logs: said } = await openBoard(browser, 'TShell.dc.html?' + query, '', async (p) => {
    await p.route('**/sound*.js', (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
    /* a round's own motion 20 times quicker, as its checks run it */
    if (query === ROUND) await p.addInitScript(() => { window.__ykGamesFast = 20; });
    if (query === STUCK) {
      await p.addInitScript(() => {
        const sound = { has: () => true, unlock: () => true, worked: () => true, on: () => false, at: () => -1, over: () => -1, ms: () => 4000 };
        window.ykSound = new Proxy(sound, { get: (s, k) => (k in s ? s[k] : () => undefined) });
      });
    }
    await p.addInitScript(() => {
      /* when each finger lifted */
      window.__lifts = [];
      window.addEventListener('pointerup', (e) => window.__lifts.push(e.timeStamp), true);
      /* the listening without sound goes 100 ms a tick: its timer can be run on at once */
      const every = window.setInterval; const stop = window.clearInterval; const ticks = new Map();
      window.setInterval = (f, ms, ...rest) => { const id = every(f, ms, ...rest); if (ms === 100) ticks.set(id, f); return id; };
      window.clearInterval = (id) => { ticks.delete(id); stop(id); };
      window.__runOn = async (words) => {
        for (let i = 0; i < 1200; i++) {
          if (document.getElementById('yk-stage').textContent.includes(words)) return true;
          for (let k = 0; k < 5; k++) [...ticks.values()].forEach((f) => f());
          await new Promise((go) => setTimeout(go, 0));
        }
        return false;
      };
    });
  }, { touch: true });
  page.said = said;
  return page;
};
const box = (page, sel) => page.locator(sel).first().boundingBox({ timeout: 5000 });
const middle = (b) => [b.x + b.width / 2, b.y + b.height / 2];
/* two taps on buttons beside each other, each so far inside the edge they share (the second may be told another way in) */
const across = async (page, a, b, inside, there = inside) => {
  const [p, q] = [await box(page, a), await box(page, b)];
  const into = (r, by, x, y) => [Math.max(r.x + by, Math.min(r.x + r.width - by, x)), Math.max(r.y + by, Math.min(r.y + r.height - by, y))];
  const from = into(p, inside, ...middle(q));
  return [from, into(q, there, ...from)];
};
const place = async (page, sel) => middle(await box(page, sel));
const go = async (page, step, rest = 420) => {
  if (step.until) ok(await page.evaluate((w) => window.__runOn(w), step.until), 'the listening never came to "' + step.until + '"');
  else if (step.says) await page.waitForFunction((w) => document.getElementById('yk-stage').textContent.includes(w), step.says, { timeout: 10000 });
  else if (step.timeUp) {
    /* an hour on, all at once: the section's next tick finds its time gone */
    await page.evaluate(() => { const now = Date.now.bind(Date); Date.now = () => now() + 3600000; });
    await page.waitForFunction(() => document.getElementById('yk-stage').textContent.includes('Start section 2'), null, { polling: 10, timeout: 5000 });
  } else if (step.written) await page.evaluate(() => { window.ykShell.state().wrote = window.ykN1.kanji.map((k) => k.c).join(''); });
  else if (step.aside) {
    await page.evaluate(() => {
      for (const now of ['hidden', 'visible']) { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => now }); document.dispatchEvent(new Event('visibilitychange')); }
    });
  } else if (step.answered) {
    await page.evaluate(async () => {
      const stage = document.getElementById('yk-stage');
      const wait = () => new Promise((go) => setTimeout(go, 30));
      for (let i = 0; i < 60; i++) {
        stage.querySelector('button[aria-pressed]').click(); await wait();
        const on = [...stage.querySelectorAll('button')].find((b) => /つぎへ|おわる/.test(b.textContent));
        if (/おわる/.test(on.textContent)) return;
        on.click(); await wait();
      }
    });
  } else if (step.played) {
    await playOut(page, 'r'.repeat((await waitPhase(page, 'ask', 15000)).of));
    await waitPhase(page, 'result', 15000);
  } else await page.locator(step).first().click({ timeout: 5000 });
  await page.waitForTimeout(rest);
};
/* what the page shows and keeps: its words, its buttons and how each stands, the place in the day, the notebook */
const shows = (page) => page.evaluate(() => {
  const stage = document.getElementById('yk-stage');
  const all = [...stage.querySelectorAll('button,a,[role="button"]')].filter((b) => b.getBoundingClientRect().width > 4);
  const s = window.ykShell.state();
  return JSON.stringify([
    s.screen, stage.innerText, all.map((b) => [b.getAttribute('aria-label'), b.innerText, b.getAttribute('aria-pressed'), b.getAttribute('aria-expanded'), b.getAttribute('aria-selected'), b.disabled]),
    s.menu, s.mistakes, s.mock, s.plan && s.plan.days && [s.plan.open, s.plan.d, s.plan.days.map((x) => [x.d, x.p])],
  ]).replace(/\\n|\s+/g, ' ').replace(/\d+:\d\d/g, '0:00').replace(/"at":\d+/g, '"at":0').replace(/"used":\[[\d,]*\]/g, '"used":[]');
});
/* where what it shows parts from what it should */
const parting = (should, does) => { let i = 0; while (i < should.length && should[i] === does[i]) i++; const from = Math.max(0, i - 30); return 'shows "' + does.slice(from, i + 60) + '", should show "' + should.slice(from, i + 60) + '"'; };

/* untouched (gap null), once (0), and twice or more: gap ms from the first tap to the last; hold: how long the first tap
   keeps the page busy. On a computer too busy to send them in time (the rule looks at 350 ms) it is all done again, twice
   at most */
const tapped = async (query, way, sel, how, gap, hold, tries = 2) => {
  let { at = middle, then = [[0, 0]], slip, short, wait } = how;
  const page = await open(query);
  for (const [i, step] of way.entries()) await go(page, step, wait && i === way.length - 1 ? wait : 420);
  let [x, y] = Array.isArray(at) ? at : at(await box(page, sel));
  if (slip) {
    const [from, to] = await across(page, sel, slip, short ? 6 : 3, short ? -short : 3);
    [x, y] = from;
    then = [[to[0] - x, to[1] - y]];
    ok(Math.hypot(...then[0]) < 18, 'a slip is less than 18 px, got ' + J([from, to]));
  }
  if (hold) await page.evaluate((ms) => addEventListener('click', () => { const t = performance.now(); while (performance.now() - t < ms); }, { once: true }), hold);
  const before = await page.evaluate(() => window.__lifts.length);
  const taps = gap === null ? [] : [page.touchscreen.tap(x, y)];
  for (const [dx, dy] of gap ? then : []) { await sleep(gap / then.length); taps.push(page.touchscreen.tap(x + dx, y + dy)); }
  await Promise.all(taps);
  const took = await page.evaluate((n) => window.__lifts[window.__lifts.length - 1] - window.__lifts[n], before);
  if (took > 340 && tries) { await page.context().close(); return tapped(query, way, sel, how, gap, hold, tries - 1); }
  ok(!(took > 340), 'the taps came too slowly to be a double tap: ' + Math.round(took) + ' ms');
  /* until it stands still: a result counts its score up */
  await page.waitForTimeout(800);
  let now = await shows(page);
  for (let k = 0; k < 12; k++) { await page.waitForTimeout(250); const next = await shows(page); if (next === now) break; now = next; }
  logs.push(...page.said.map((l) => query.slice(0, 40) + ': ' + l));
  await page.context().close();
  return now;
};

(async () => {
  browser = await chromium.launch();
  const list = CASES.filter((c) => !ONLY || ONLY.test(c[0]));
  let bad = 0;
  const work = async () => {
    for (let c = list.shift(); c; c = list.shift()) {
      const [name, query, way, sel, how = {}] = c;
      try {
        const ways = how.wait ? [[null, 0], [0, 0, 'once'], [how.gap, 0, 'twice']] : [[0, 0], [150, 0, 'twice'], [110, 500, 'twice on a slow phone']];
        const [should, ...does] = await Promise.all(ways.map(([gap, hold]) => tapped(query, way, sel, how, gap, hold)));
        if (does.some((x) => x !== should)) bad += 1;
        does.forEach((x, i) => ok(x === should, name + ', tapped ' + ways[i + 1][2] + ': ' + parting(should, x)));
      } catch (e) { bad += 1; ok(false, name + ': ' + String((e && e.message) || e).split('\n').slice(0, 3).join(' ')); }
    }
  };
  /* what must still count */
  const counts = async () => {
    if (ONLY) return;
    const page = await open(MOCK);
    await go(page, START);
    const marked = () => page.locator('#yk-stage button[aria-pressed="true"]:not(:has-text("見直す"))').evaluateAll((all) => all.map((b) => b.innerText.replace(/\s+/g, ' ').trim()[0]).join());
    const flagged = () => page.locator(FLAG).getAttribute('aria-pressed');
    const question = async () => ((await page.locator('#yk-stage').innerText()).match(/(\d+) \/ 9/) || [])[1];
    const taps = async (p, q, gap) => { await page.touchscreen.tap(...p); await page.waitForTimeout(gap); await page.touchscreen.tap(...q); await page.waitForTimeout(450); };
    const two = async (a, b, gap) => taps(await place(page, a), await place(page, b), gap);
    /* one beside the other: each tapped near the edge they share, close enough for the rule to look at the second tap, and
       too far apart for a slip */
    const beside = async (a, b) => {
      const [from, to] = await across(page, a, b, 9);
      ok(Math.abs(from[0] - to[0]) <= 40 && Math.abs(from[1] - to[1]) <= 40 && Math.hypot(from[0] - to[0], from[1] - to[1]) >= 20, 'the two taps are as far apart as this check needs, got ' + J([from, to]));
      await taps(from, to, 180);
    };
    await beside(answer(2), answer(3));
    ok((await marked()) === '3', 'a change of mind to the answer beside counts at once, got ' + (await marked()));
    await beside(answer(3), answer(2));
    ok((await marked()) === '2', 'and back to the first, got ' + (await marked()));
    /* the first tap took the mark from the answer the second one falls on: a mark is not enough to stop it, words are */
    await beside(answer(3), answer(2));
    ok((await marked()) === '2', 'and once more, back to the answer that was marked, got ' + (await marked()));
    await two(answer(2), answer(2), 480);
    ok((await marked()) === '2', 'the same answer tapped again a moment later is rubbed out, and marked again, got ' + (await marked()));
    await go(page, answer(2));
    ok((await marked()) === '', 'one tap of its own rubs it out, got ' + (await marked()));
    await beside(answer(4), FLAG);
    ok((await marked()) === '4' && (await flagged()) === 'true', 'an answer and then the flag under it both count, got ' + J([await marked(), await flagged()]));
    /* a tap that missed is no first tap: the button just beside it counts (nearer to it, the browser itself gives the
       miss to the button) */
    const b = await box(page, answer(2));
    await taps([b.x - 14, b.y + b.height / 2], [b.x + 2, b.y + b.height / 2], 180);
    ok((await marked()) === '2', 'a miss, and at once the answer just beside it, got ' + (await marked()));
    await two(answer(1), NEXT, 180);
    ok((await question()) === '2', 'an answer and then Next both count, got question ' + (await question()));
    await two(NEXT, NEXT, 480);
    ok((await question()) === '4', 'Next tapped again a moment later goes on again, got question ' + (await question()));
    await two(PREV, NEXT, 180);
    ok((await question()) === '4', 'Previous and then Next go back and on, got question ' + (await question()));
    /* a screen reader is told where they lead, and each language is still marked */
    const names = await page.locator(`${PREV}, ${NEXT}`).evaluateAll((all) => all.map((b) => [b.textContent.replace(/\s+/g, ' '), [...b.querySelectorAll('[lang="ja"]')].map((s) => s.textContent).join()]));
    ok(J(names) === J([['まえへ Previous: question 3', 'まえへ'], ['つぎへ Next: question 5', 'つぎへ']]), 'Previous and Next name their questions, got ' + J(names));
    logs.push(...page.said);
    await page.context().close();
  };
  const count = list.length;
  await Promise.all([counts(), work(), work(), work(), work()]);

  await browser.close();
  logs.forEach((l) => console.log('  console: ' + l));
  ok(!logs.length, 'no console problems');
  console.log(`${count} buttons, ${bad} that a double tap changed`);
  console.log(fail.length ? `TAPS FAIL (${fail.length})` : 'TAPS PASS');
  process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); console.log('TAPS FAIL'); process.exit(1); });
