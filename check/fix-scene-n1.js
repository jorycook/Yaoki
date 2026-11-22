// The review's fixes in the N1 kanji and words lesson (Scene.dc.html) and the writing panel (Write.dc.html, yk-write.js),
// on day 17 of the sample plan (12 kanji, 11 words, seven of them written out), in the app build:
//   design-1, journey-13  the place kept in the day's progress (p.ks, p.kq, p.kn) and the lesson opened there again: the
//                         words being written, the quiz on its next question with the answers kept, the score; answers
//                         kept for a quiz that is no longer the same dropped; a finished lesson from the start
//   journey-9             I know it: one clean pass from memory counts as the three; a miss, or the hint, falls back to
//                         trace, faint and memory
//   a11y-1                on without handwriting, from the kanji step and from writing the words: the words and the quiz
//                         open, and nothing counts as written
//   engine-7              the quiz asks every kanji of the day
//   journey-19            no reading printed beside a word with no kanji
//   design-3              the answer's motion (CONTRACTS 3), and the gap filled with the answer once checked
//   design-11             the words played with ykSound.tap
//   a11y-2, a11y-4, a11y-6  the underline and the reading question said; the live region; names in their own language
//   design-16, design-21  the pressed look (data-press) and the chosen option pressed in; the 済 at 11 px
//   a11y-12               less motion: the stroke order waits to be asked for, and a stroke goes in at once
// usage: YK_LEVEL=N1 bash run-app.sh fix-scene-n1.js        (prints FIX SCENE PASS)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { openBoard, inspect, site, out } = require('./rt-check.js');
const { strokeOn } = require('./write-helpers.js');

const DAY = 17;
const TODAY = '2026-10-14';
const JA = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/;
const fail = [];
const ok = (cond, what) => { if (!cond) { fail.push(what); console.log('  FAIL ' + what); } };
/* a wrong option for a question */
const other = (q) => (q.answer % q.n) + 1;
const enc = (x) => encodeURIComponent(typeof x === 'string' ? x : JSON.stringify(x));

(async () => {
  const css = fs.readFileSync(path.join(site, 'fonts.css'), 'utf8');
  const b = await chromium.launch();
  const logs = [];

  /* a page of the app: auto, the pads write themselves; touch, a finger; still, the phone asks for less motion */
  const open = async (query, o = {}) => {
    const prep = async (p) => {
      if (o.still) await p.emulateMedia({ reducedMotion: 'reduce' });
      await p.addInitScript((auto) => { window.__ykWriteFast = true; if (auto) window.__ykWriteAuto = true; }, !!o.auto);
    };
    const r = await openBoard(b, `TShell.dc.html?${query}&ykdate=${TODAY}`, css, prep, { touch: !!o.touch });
    const page = r.page;
    page.logs = r.logs;
    page.cdp = o.touch ? await page.context().newCDPSession(page) : null;
    return page;
  };
  const text = async (page) => ((await page.locator('#yk-stage').innerText()) || '').replace(/\s+/g, ' ');
  const has = async (page, s) => (await text(page)).includes(s);
  const click = async (page, sel, wait = 400) => { await page.locator(sel).first().click({ timeout: 5000 }); await page.waitForTimeout(wait); };
  const state = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.ykShell.state(), (k, v) => (k === 'fx' ? undefined : v))));
  const prog = async (page) => ((await state(page)).plan.days[DAY].p || {});
  const bar = (page) => page.locator('[role=group] button').evaluateAll((bs) => bs.map((x) => x.getAttribute('aria-label')));
  const say = (page) => page.evaluate(() => (document.querySelector('[role=status][aria-live]') || {}).textContent || '').then((t) => t.replace(/\s+/g, ' ').trim());
  /* text its own box cuts off, as sweep-n1.js looks for it (a box that cuts on purpose, with an ellipsis or a clamp, left out) */
  const cut = (page) => page.evaluate(() => {
    const res = [];
    for (const el of document.querySelectorAll('#yk-stage *')) {
      const cs = getComputedStyle(el);
      if (cs.overflowX !== 'hidden' && cs.overflowY !== 'hidden') continue;
      if (cs.webkitLineClamp !== 'none' || cs.textOverflow === 'ellipsis' || !el.textContent.trim()) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.width >= 389 || el.closest('svg')) continue;
      if ((cs.overflowY === 'hidden' && el.scrollHeight > el.clientHeight + 1) || (cs.overflowX === 'hidden' && el.scrollWidth > el.clientWidth + 1)) res.push(`CUT ${el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 30)}"`);
    }
    return res;
  });
  const shot = async (page, name) => {
    const info = await inspect(page);
    const c = await cut(page);
    await page.screenshot({ path: path.join(out, 'fix-scene-' + name + '.png') });
    ok(!info.errors.length && !info.issues.length && !info.unresolved && !c.length, `${name}: layout or runtime problems ` + JSON.stringify({ e: info.errors, i: info.issues, u: info.unresolved, c }));
    for (const s of info.pad) console.log(`  PAD WARNING ${name}: ${s}`);
  };
  const pad = (page) => page.evaluate(() => {
    const svg = document.querySelector('[data-yk-pad] svg');
    return svg ? { c: svg.getAttribute('data-char'), mode: svg.getAttribute('data-mode'), at: +svg.getAttribute('data-at'), n: +svg.getAttribute('data-n'), done: svg.getAttribute('data-done') === '1' } : null;
  });
  const padLine = (page) => page.evaluate(() => ((document.querySelector('[data-yk-write] [aria-live]') || {}).textContent || '').replace(/\s+/g, ' ').trim());
  /* the strokes of the kanji on the pad, from where it stands to its last, then a moment for the panel to move on */
  const writePass = async (page) => {
    const p = await pad(page);
    for (let i = p.at; i < p.n; i++) { await strokeOn(page, page.cdp, '[data-yk-pad]', p.c, i); await page.waitForTimeout(40); }
    await page.waitForTimeout(350);
  };
  const closeLesson = async (page) => { await click(page, 'a[aria-label="Close lesson"]', 600); ok(await page.locator('a[aria-label^="Kanji and words:"]').count() === 1, 'closing the lesson goes back to today'); };
  const openLesson = async (page) => { await click(page, 'a[aria-label^="Kanji and words:"]', 700); };

  /* the day as the course has it, and its quiz as the lesson builds it */
  const pg0 = await open(`screen=Today&plan=demo&day=${DAY}`);
  const day = await pg0.evaluate((d) => {
    const N = window.ykN1;
    const W = window.ykWrite;
    const KANJI = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3005]/;
    const plan = N.demo();
    const v = N.view(plan, d);
    const tidy = (q) => {
      if (!q || !Array.isArray(q.options)) return null;
      const keep = q.options.map((o, k) => ({ o, k: k + 1 })).filter((x) => x.o != null && x.o !== '');
      const answer = keep.findIndex((x) => x.k === q.answer) + 1;
      return answer > 0 && keep.length >= 2 ? { ...q, options: keep.map((x) => x.o), answer } : null;
    };
    const quiz = N.kanjiQuiz(plan, d, 8).concat(v.wi.map((wi) => N.wordQ(wi)), N.dayReview(plan, d, 2)).map(tidy).filter(Boolean);
    const words = v.wi.map((wi) => N.word(wi));
    return {
      kanji: v.kanji.filter(Boolean).map((k) => k.c),
      kanjiQs: N.kanjiQuiz(plan, d, 8).length,
      dayK: plan.days[d].k.length,
      kana: words.filter((w) => !KANJI.test(N.plain(w.w))).map((w) => N.plain(w.w)),
      compounds: words.map((w) => N.plain(w.w)).filter((w) => [...w].filter((c) => KANJI.test(c) && W.has(c)).length >= 2),
      quiz: quiz.map((q) => ({ src: q.src, type: q.type, answer: q.answer, n: q.options.length, blank: /（　　）/.test(q.ja || ''), under: /【/.test(q.ja || ''), big: (q.type === '漢字読み' && !!q.word) || !!q.usage || (!q.ja && !q.order), right: N.plain(q.options[q.answer - 1]) })),
    };
  }, DAY);
  await pg0.close();
  const Q = day.quiz.length;
  const K = day.kanji.length;
  console.log(`N1 sample plan, day ${DAY}: ${K} kanji, ${day.compounds.length} words to write, ${Q} questions; kana words: ${day.kana.join(' ')}`);

  // ---------- engine-7: every kanji of the day is asked ----------
  ok(day.kanjiQs === day.dayK && day.quiz.filter((q) => q.type === '漢字読み' && q.src.startsWith('k.')).length === K, `engine-7: the quiz should ask all ${K} kanji (asks ${day.kanjiQs})`);

  // ---------- A. the place kept, with the pads writing themselves ----------
  console.log('A. the place kept (design-1, journey-13)');
  const A = await open(`screen=Today&plan=demo&day=${DAY}&wrote=${enc(day.kanji.join(''))}`, { auto: true });
  await openLesson(A);
  ok(await A.locator('[role=status][aria-live=polite]').count() === 1, 'a11y-4: the live region is there from the first render');
  ok(await has(A, `${K} of ${K} written.`), 'A: the kanji are written already');
  await click(A, 'button:has-text("Next: words")', 500);
  ok((await prog(A)).ks === 2, 'A: the words step is kept as reached (ks 2), got ' + JSON.stringify(await prog(A)));

  // journey-19: a word in kana alone has no reading beside it
  const heads = await A.locator('[role=listitem]').evaluateAll((li) => li.map((x) => [...x.querySelectorAll('div[lang=ja]')].slice(0, 2).map((d) => d.textContent.trim())));
  ok(heads.length === 11 && heads.every((h) => h[0] !== h[1]), 'journey-19: no word should print its own kana again as its reading: ' + JSON.stringify(heads.filter((h) => h[0] === h[1])));
  for (const w of day.kana) ok(heads.some((h) => h[0] === w), `journey-19: the kana word ${w} should be listed`);
  // a11y-6: the play buttons are named by their content, the word in Japanese
  const plays = await A.locator('[role=list] button[aria-pressed]').evaluateAll((bs) => bs.map((x) => ({ label: x.getAttribute('aria-label'), ja: (x.querySelector('.yk-sr [lang=ja]') || {}).textContent || '', name: (x.querySelector('.yk-sr') || {}).textContent || '' })));
  ok(plays.length === 11 && plays.every((p) => !p.label && JA.test(p.ja) && /^Play .+ and its example$/.test(p.name)), 'a11y-6: each play button named "Play <word> and its example", the word marked Japanese: ' + JSON.stringify(plays[0]));
  // design-11: a word is played with tap()
  await A.evaluate(() => { const s = window.ykSound; window.__taps = []; const t = s.tap; s.tap = function (k, ...r) { window.__taps.push(k); return t.call(this, k, ...r); }; });
  await click(A, '[role=list] button[aria-pressed] >> nth=0', 300);
  const taps = await A.evaluate(() => window.__taps);
  ok(taps.length === 1 && /^w\./.test(taps[0]), 'design-11: the word should be played with ykSound.tap, got ' + JSON.stringify(taps));
  await shot(A, 'a-words');

  // the words written: the first one writes itself, then the lesson is closed
  await click(A, 'button:has-text("Next: write the words")', 600);
  await A.waitForFunction((w) => document.body.textContent.includes(w + ' is written.'), day.compounds[0], { timeout: 8000 });
  ok((await prog(A)).ks === 3, 'A: writing the words is kept as reached (ks 3)');
  await closeLesson(A);
  await openLesson(A);
  ok(await has(A, '書く WRITE') && await has(A, `1 / ${day.compounds.length - 1}`), `A: opened again, the lesson is back on writing the words, the ${day.compounds.length - 1} left (${(await text(A)).slice(0, 80)})`);
  let steps = await bar(A);
  ok(steps.length === 4 && steps.slice(0, 3).every((s) => !/not yet open/.test(s)) && /not yet open/.test(steps[3]), 'A: the steps reached are open, the quiz not yet: ' + JSON.stringify(steps));
  for (let n = 0; n < day.compounds.length - 1; n++) {
    await A.waitForFunction(() => /is written\./.test(document.body.textContent), null, { timeout: 8000 });
    await click(A, n < day.compounds.length - 2 ? 'button:has-text("Next word")' : 'button:has-text("Next: the quiz")', 400);
  }
  ok(await has(A, `1 / ${Q}`), `A: the quiz starts at 1 / ${Q}`);
  ok((await prog(A)).ks === 4, 'A: the quiz is kept as reached (ks 4)');
  ok(await say(A) === `Question 1 of ${Q}`, 'a11y-4: the quiz opening is said, got ' + JSON.stringify(await say(A)));

  // six answers: wrong, right, right, wrong, right, right
  const plan6 = [false, true, true, false, true, true];
  for (let n = 0; n < 6; n++) {
    const q = day.quiz[n];
    const want = plan6[n] ? q.answer : other(q);
    await click(A, `button[aria-pressed] >> nth=${want - 1}`, 250);
    if (n === 0) {
      // design-16: the chosen option sits pressed in, without the 3D press marker; the others keep it
      const look = await A.locator('button[aria-pressed]').evaluateAll((bs) => bs.map((x) => ({ on: x.getAttribute('aria-pressed'), press: x.hasAttribute('data-press'), t: getComputedStyle(x).transform })));
      ok(look.filter((l) => l.on === 'true').every((l) => !l.press && l.t === 'matrix(1, 0, 0, 1, 0, 3)') && look.filter((l) => l.on !== 'true').every((l) => l.press && l.t === 'none'), 'design-16: the chosen option pressed in 3 px, the others pressable: ' + JSON.stringify(look));
      ok(await A.locator('button:has-text("Check")[data-press]').count() === 1, 'design-16: Check is pressable once an option is chosen');
      // a11y-2: a reading question shown as its word says what a screen reader does with it
      ok(q.big && (await A.locator('.yk-sr').allTextContents()).some((t) => /A kanji reading question: a screen reader will say the reading\./.test(t)), 'a11y-2: the kanji reading question has its hidden note');
    }
    await click(A, 'button:has-text("Check")', 450);
    const anim = await A.locator('button[aria-pressed]').evaluateAll((bs) => bs.map((x) => ({ on: x.getAttribute('aria-pressed'), a: getComputedStyle(x).animationName })));
    const chosen = anim[want - 1];
    const right = anim[q.answer - 1];
    ok(chosen.a === (plan6[n] ? 'yk-m-good' : 'yk-m-shake') && (plan6[n] || right.a === 'none'), `design-3: question ${n + 1} (${plan6[n] ? 'right' : 'wrong'}): chosen ${chosen.a}, right one ${right.a}`);
    const s = await say(A);
    ok(plan6[n] ? s === 'せいかい Correct' : s.startsWith('ちがいます · 正解は ' + q.answer), `a11y-4: the verdict of question ${n + 1} is said, got ${JSON.stringify(s)}`);
    if (n === 0) await shot(A, 'a-quiz-wrong');
    await click(A, 'button:has-text("Next question")', 350);
    ok(await say(A) === `Question ${n + 2} of ${Q}`, `a11y-4: question ${n + 2} is said`);
  }
  let p = await prog(A);
  ok(p.kq && typeof p.kq.z === 'string' && JSON.stringify(p.kq.m) === JSON.stringify(plan6), 'A: the six answers are kept with their quiz (kq), got ' + JSON.stringify(p.kq));
  await closeLesson(A);
  await openLesson(A);
  ok(await has(A, '確認 QUIZ') && await has(A, `7 / ${Q}`), `A: opened again, the quiz goes on at 7 / ${Q} (${(await text(A)).slice(0, 60)})`);
  steps = await bar(A);
  ok(steps.every((s) => !/not yet open/.test(s)), 'A: every step reached stays open: ' + JSON.stringify(steps));
  await shot(A, 'a-quiz-resumed');

  // the rest of the quiz, every answer right: the gap filled once checked, the underline said
  let sawGap = false;
  let sawUnder = false;
  for (let n = 6; n < Q; n++) {
    const q = day.quiz[n];
    ok(await has(A, `${n + 1} / ${Q}`), `A: question ${n + 1} of ${Q}`);
    if (q.under && !sawUnder) {
      const sr = await A.locator('[lang=ja] .yk-sr').allTextContents();
      ok(sr.includes('下線部：') && sr.includes('（下線ここまで）'), `a11y-2: the underlined part of question ${n + 1} (${q.src}) is said: ` + JSON.stringify(sr));
      await shot(A, 'a-quiz-underline');
      sawUnder = true;
    }
    await click(A, `button[aria-pressed] >> nth=${q.answer - 1}`, 200);
    await click(A, 'button:has-text("Check")', 400);
    if (q.blank && !sawGap) {
      const gap = await A.evaluate((right) => {
        const box = [...document.querySelectorAll('div[lang=ja]')].find((d) => d.querySelector('ruby, span') && d.style.lineHeight === '1.9');
        const mark = box && [...box.querySelectorAll('span')].find((s) => getComputedStyle(s).backgroundColor === 'rgb(255, 233, 176)');
        return { blank: box ? box.textContent.includes('（　　）') : null, mark: mark ? mark.textContent : null, right };
      }, q.right);
      ok(gap.blank === false && gap.mark === q.right, `design-3: once checked, the gap of question ${n + 1} (${q.src}) holds the answer, marked: ` + JSON.stringify(gap));
      await shot(A, 'a-quiz-gap');
      sawGap = true;
    }
    // a11y-6: Japanese quoted in the explanation is marked as Japanese, the English as English
    if (n === 6) {
      const runs = await A.locator('[data-sc-why] span[lang]').evaluateAll((ss) => ss.map((x) => [x.getAttribute('lang'), x.textContent]));
      ok(runs.length > 1 && runs.every(([l, t]) => (l === 'ja') === JA.test(t)), 'a11y-6: the explanation in runs of its two languages: ' + JSON.stringify(runs.slice(0, 4)));
    }
    await click(A, n === Q - 1 ? 'button:has-text("See your score")' : 'button:has-text("Next question")', 350);
  }
  ok(sawGap && sawUnder, `the quiz should hold a question with a gap (${sawGap}) and one with an underline (${sawUnder})`);
  const score = Q - plan6.filter((r) => !r).length;
  ok(await A.locator(`[role=img][aria-label="${score} of ${Q} right first time"]`).count() === 1, `A: the score counts the answers kept: ${score} of ${Q}`);
  ok(await say(A) === `Quiz done: ${score} of ${Q} right first time.`, 'a11y-4: the score is said');
  await shot(A, 'a-score');
  // closed on the score and opened again: the score again, then Done
  await closeLesson(A);
  ok(!((await prog(A)).k >= 1), 'A: closing on the score does not finish the lesson');
  await openLesson(A);
  ok(await has(A, 'Quiz done') && await A.locator(`[role=img][aria-label="${score} of ${Q} right first time"]`).count() === 1, 'A: opened again with every question answered, the score is up');
  await click(A, 'a:has-text("Done")', 700);
  p = await prog(A);
  ok(p.k === 1 && p.kq === null, 'A: Done finishes the lesson and lets the kept quiz go: ' + JSON.stringify(p));
  // a finished lesson opens from the start, every step open
  await openLesson(A);
  steps = await bar(A);
  ok(await has(A, '漢字 KANJI') && steps.every((s) => !/not yet open/.test(s)), 'A: a finished lesson opens from the start with every step open: ' + JSON.stringify(steps));
  logs.push(...A.logs);
  await A.close();

  // ---------- B. on without handwriting from writing the words, and answers for another quiz dropped ----------
  console.log('B. on without handwriting from the words written (a11y-1), a changed quiz (design-1)');
  const B = await open(`screen=Today&plan=demo&day=${DAY}&wrote=${enc(day.kanji.join(''))}`);
  await openLesson(B);
  await click(B, 'button:has-text("Next: words")', 500);
  await click(B, 'button:has-text("Next: write the words")', 600);
  ok(await has(B, 'Write the word first') && await B.locator('button:has-text("Continue without handwriting")').count() === 1, 'a11y-1: writing the words offers to go on without handwriting');
  await shot(B, 'b-write-words');
  await click(B, 'button:has-text("Continue without handwriting")', 500);
  ok(await has(B, '確認 QUIZ') && await has(B, `1 / ${Q}`), 'a11y-1: on without handwriting, the quiz opens');
  steps = await bar(B);
  ok(steps.length === 3 && !steps.some((s) => /Writing the words/.test(s)), 'a11y-1: writing the words leaves the steps: ' + JSON.stringify(steps));
  let st = await state(B);
  ok(!st.wroteWords.length && st.plan.days[DAY].p.kn === 1 && st.plan.days[DAY].p.ks === 4, 'a11y-1: no word counts as written, kn 1 and ks 4 kept: ' + JSON.stringify({ w: st.wroteWords, p: st.plan.days[DAY].p }));
  for (let n = 0; n < 2; n++) { await click(B, `button[aria-pressed] >> nth=${day.quiz[n].answer - 1}`, 200); await click(B, 'button:has-text("Check")', 350); await click(B, 'button:has-text("Next question")', 350); }
  await closeLesson(B);
  ok(JSON.stringify((await prog(B)).kq.m) === '[true,true]', 'B: two answers kept');
  // the quiz changes under the kept answers (a new plan, another bank): they are dropped
  await B.evaluate((d) => { window.ykShell.state().plan.days[d].p.kq.z = '25.stale'; }, DAY);
  await openLesson(B);
  ok(await has(B, '確認 QUIZ') && await has(B, `1 / ${Q}`), 'design-1: answers kept for another quiz are dropped: the quiz starts again at 1 / ' + Q);
  steps = await bar(B);
  ok(steps.length === 3, 'a11y-1: opened again, the lesson still goes on without handwriting (3 steps)');
  logs.push(...B.logs);
  await B.close();

  // ---------- C. on without handwriting from the kanji step ----------
  console.log('C. on without handwriting from the kanji (a11y-1)');
  const C = await open(`screen=Today&plan=demo&day=${DAY}`);
  await openLesson(C);
  ok(await has(C, `Write all ${K} first`) && await C.locator('button:has-text("Continue without handwriting")').count() === 1, 'a11y-1: the kanji step offers to go on without handwriting');
  // design-16 and a11y-6 on the kanji grid
  const tiles = await C.locator('[role=list] button').evaluateAll((bs) => bs.map((x) => {
    const ids = (x.getAttribute('aria-labelledby') || '').split(' ').filter(Boolean).map((id) => document.getElementById(id));
    return { press: x.hasAttribute('data-press'), ids: ids.length, ja: ids[0] ? [ids[0].getAttribute('lang'), ids[0].textContent] : null, en: ids[1] ? ids[1].textContent : null, label: x.getAttribute('aria-label') };
  }));
  ok(tiles.length === K && tiles.every((t) => t.press), 'design-16: each kanji tile not yet opened is pressable');
  ok(tiles.every((t, n) => t.ids === 2 && t.ja[0] === 'ja' && t.ja[1].startsWith(day.kanji[n] + '（') && t.en && !JA.test(t.en) && t.label.startsWith(day.kanji[n] + ':')), 'a11y-6: each kanji tile is named by its kanji and readings in Japanese, then its meaning in English: ' + JSON.stringify(tiles[0]));
  ok(await C.locator(`button:has-text("Write all ${K} first")[data-press]`).count() === 0, 'design-16: a shut Next is not pressable');
  await click(C, 'button:has-text("Continue without handwriting")', 500);
  ok(await has(C, '語彙 WORDS'), 'a11y-1: on without handwriting, the words open');
  steps = await bar(C);
  ok(steps.length === 3 && !steps.some((s) => /Writing the words/.test(s)), 'a11y-1: without handwriting, the words are not written out: ' + JSON.stringify(steps));
  ok(await C.locator('button:has-text("Next: the quiz")').count() === 1, 'a11y-1: from the words straight on to the quiz');
  await shot(C, 'c-words');
  // back to the kanji: on is open, and so is each sheet's next kanji
  await click(C, '[role=group] button >> nth=0', 400);
  ok(await has(C, 'つぎへ Next: words') && await C.locator('button:has-text("Continue without handwriting")').count() === 0, 'a11y-1: back on the kanji, Next is open');
  await click(C, '[role=list] button >> nth=0', 600);
  ok(await C.locator('[role=dialog] button[aria-disabled="false"]:has-text("Next kanji")').count() === 1, 'a11y-1: in the sheet, the next kanji opens without writing');
  await click(C, '[role=dialog] button[aria-label="Close"]', 400);
  st = await state(C);
  ok(st.wrote === '' && st.plan.days[DAY].p.kn === 1, 'a11y-1: no kanji counts as written, kn 1 kept: ' + JSON.stringify({ wrote: st.wrote, p: st.plan.days[DAY].p }));
  // journey-9: a kanji whose reading was missed in the quiz is written the full three times (no I know it)
  await click(C, 'button:has-text("Next: words")', 500);
  await click(C, 'button:has-text("Next: the quiz")', 500);
  await click(C, `button[aria-pressed] >> nth=${other(day.quiz[0]) - 1}`, 250);
  await click(C, 'button:has-text("Check")', 400);
  await click(C, '[role=group] button >> nth=0', 400);
  await click(C, '[role=list] button >> nth=0', 600);
  ok(await C.locator('[role=dialog] button:has-text("I know it")').count() === 0, `journey-9: ${day.kanji[0]}, missed in the quiz, is not offered I know it`);
  await click(C, '[role=dialog] button[aria-label="Close"]', 400);
  await click(C, '[role=list] button >> nth=1', 600);
  ok(await C.locator('[role=dialog] button:has-text("I know it")').count() === 1, `journey-9: ${day.kanji[1]}, not missed, is offered I know it`);
  await click(C, '[role=dialog] button[aria-label="Close"]', 400);
  logs.push(...C.logs);
  await C.close();

  // ---------- D. I know it, with a finger ----------
  console.log('D. I know it: write it from memory (journey-9)');
  const D = await open(`screen=Scene&plan=demo&day=${DAY}`, { touch: true });
  const at = (c) => day.kanji.indexOf(c);
  // a clean pass from memory counts as the three
  await click(D, `[role=list] button >> nth=${at('至')}`, 600);
  ok(await D.locator('[role=dialog] button:has-text("I know it")').count() === 1, 'journey-9: the sheet offers I know it');
  await shot(D, 'd-sheet');
  await click(D, '[role=dialog] button:has-text("I know it")', 400);
  let pd = await pad(D);
  ok(pd.c === '至' && pd.mode === 'memory', 'journey-9: I know it puts the pad on memory: ' + JSON.stringify(pd));
  ok(/From memory, once: a clean pass counts as all three/.test(await padLine(D)), 'journey-9: the line under the pad says so: ' + await padLine(D));
  ok(await D.locator('[role=dialog] button:has-text("I know it")').count() === 0, 'journey-9: the offer goes once taken');
  const reps = await D.locator('[aria-label="Write it three times"] [role=listitem]').evaluateAll((li) => li.map((x) => x.getAttribute('aria-label')));
  ok(/not needed/.test(reps[0]) && /not needed/.test(reps[1]) && /now/.test(reps[2]), 'journey-9: the first two times are not needed if the pass is clean: ' + JSON.stringify(reps));
  await shot(D, 'd-known');
  await writePass(D);
  await D.waitForFunction(() => /counts as all three\./.test((document.querySelector('[data-yk-write] [aria-live]') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
  ok(/A clean pass from memory: that counts as all three\./.test(await padLine(D)), 'journey-9: a clean pass from memory counts as all three: ' + await padLine(D));
  const reps2 = await D.locator('[aria-label="Write it three times"] [role=listitem]').evaluateAll((li) => li.map((x) => x.getAttribute('aria-label')));
  ok(reps2.every((r) => /done/.test(r)), 'journey-9: all three are ticked: ' + JSON.stringify(reps2));
  ok(await D.locator('[role=dialog] button[aria-disabled="false"]:has-text("Next kanji")').count() === 1, 'journey-9: the next kanji opens');
  ok((await state(D)).wrote === '至', 'journey-9: 至 counts as written (app.wrote)');
  await shot(D, 'd-known-done');
  // a miss falls back to trace, faint and memory
  await click(D, '[role=dialog] button:has-text("Next kanji")', 600);
  ok((await pad(D)).c === '宗', 'D: the next kanji is 宗');
  await click(D, '[role=dialog] button:has-text("I know it")', 400);
  await strokeOn(D, D.cdp, '[data-yk-pad]', '宗', 0, 'scribble');
  await D.waitForTimeout(400);
  pd = await pad(D);
  ok(pd.mode === 'trace' && pd.at === 0, 'journey-9: a miss from memory falls back to tracing: ' + JSON.stringify(pd));
  ok(/Not from memory this time: trace it, then faint, then from memory\./.test(await padLine(D)), 'journey-9: the line says so: ' + await padLine(D));
  ok(await D.locator('[role=dialog] button:has-text("I know it")').count() === 0, 'journey-9: no second offer after a fall back');
  await shot(D, 'd-fell');
  const modes = [];
  for (let rep = 0; rep < 3; rep++) { modes.push((await pad(D)).mode); await writePass(D); }
  ok(modes.join(',') === 'trace,faint,memory' && /Written three times\./.test(await padLine(D)), 'journey-9: after the fall back, the three times: ' + modes.join(',') + ' / ' + await padLine(D));
  ok((await state(D)).wrote === '至宗', 'journey-9: 宗 counts as written once written three times');
  // the hint during a pass from memory falls back too
  await click(D, '[role=dialog] button:has-text("Next kanji")', 600);
  ok((await pad(D)).c === '促', 'D: the next kanji is 促');
  await click(D, '[role=dialog] button:has-text("I know it")', 400);
  await click(D, '[role=dialog] button[aria-label="Show the next stroke"]', 400);
  ok((await pad(D)).mode === 'trace', 'journey-9: the hint during a pass from memory falls back to tracing');
  await click(D, '[role=dialog] button[aria-label="Close"]', 400);
  // design-21: the 済 of a written kanji is 11 px at least
  const marks = await D.locator('[role=list] button span[aria-hidden=true]').evaluateAll((ss) => ss.filter((x) => x.textContent === '済').map((x) => parseFloat(getComputedStyle(x).fontSize)));
  ok(marks.length === 2 && marks.every((f) => f >= 11), 'design-21: the 済 marks at 11 px at least: ' + JSON.stringify(marks));
  ok(await has(D, `2 of ${K} written.`), 'D: two kanji written');
  await shot(D, 'd-grid');
  logs.push(...D.logs);
  await D.close();

  // ---------- E. less motion ----------
  console.log('E. less motion (a11y-12)');
  const E = await open(`screen=Scene&plan=demo&day=${DAY}`, { touch: true, still: true });
  ok(await E.evaluate(() => window.ykWrite.still()), 'a11y-12: the pad knows less motion is asked for');
  await click(E, '[role=list] button >> nth=0', 800);
  ok(await E.locator('[role=dialog] button[aria-label="Play the stroke order"][aria-pressed="false"]').count() === 1, 'a11y-12: the stroke order does not play by itself');
  ok(/Trace it, starting at the red dot/.test(await padLine(E)), 'a11y-12: the pad waits for the first stroke: ' + await padLine(E));
  await strokeOn(E, E.cdp, '[data-yk-pad]', day.kanji[0], 0);
  const drawn = await E.evaluate(() => [...document.querySelectorAll('[data-yk-pad] svg path')].filter((x) => x.getAttribute('stroke') === '#1B2440').map((x) => x.getAttribute('stroke-dasharray')));
  ok((await pad(E)).at === 1 && drawn.length >= 1 && drawn.every((d) => d === null), 'a11y-12: the stroke that went in is drawn at once: ' + JSON.stringify(drawn));
  await click(E, '[role=dialog] button[aria-label="Play the stroke order"]', 200);
  ok(await E.locator('[role=dialog] button[aria-label="Play the stroke order"][aria-pressed="true"]').count() === 1, 'a11y-12: the stroke order plays when asked');
  logs.push(...E.logs);
  await E.close();
  // with motion, the stroke order still plays by itself
  const F = await open(`screen=Scene&plan=demo&day=${DAY}`, { touch: true });
  await click(F, '[role=list] button >> nth=0', 300);
  ok(await F.locator('[role=dialog] button[aria-label="Play the stroke order"][aria-pressed="true"]').count() === 1, 'with motion, the stroke order plays by itself as before');
  logs.push(...F.logs);
  await F.close();

  await b.close();
  for (const l of logs) console.log('  console: ' + l);
  ok(!logs.length, 'no console problems');
  console.log(fail.length ? `FIX SCENE FAIL (${fail.length})` : 'FIX SCENE PASS');
  process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); console.log('FIX SCENE FAIL'); process.exit(1); });
