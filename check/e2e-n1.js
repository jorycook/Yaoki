// Full click-through of the N1 course in the app (YK_LEVEL=N1 bash run-app.sh e2e-n1.js), on 14 Oct 2026:
// the menu opened from the goal screen (a backup can be loaded before a plan is made), a plan made there (a session
// and a pace), the week path, a double tap on its はじめる (the second tap stopped), the first day's cards, and every
// part of that day (teach, compare, drill, ★, exam-style, kanji and words with the two review questions of the earlier
// levels, saved done at the quiz's last answer, reading, listening) until the day is stamped; then the second day
// opened early for its longer reading and listening (the bank's kinds), the week test opened early from the path while
// days 2 to 6 are not done (the sheet and the intro say so, 未習), with its 復習 section and the day's mistakes first,
// its misses on what is not taught yet kept out of the notebook; the notebook, and a new plan from the menu; then, on
// a page of its own, a week test that fills its week, and the path it closes to. The answers come from the content
// bank (window.ykN1), so the check follows the course as it is written.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { openBoard, inspect, site, out } = require('./rt-check.js');
const { clips } = require('./level.js');

const TODAY = '2026-10-14';

(async () => {
  const fontsCss = fs.readFileSync(path.join(site, 'fonts.css'), 'utf8');
  const browser = await chromium.launch();
  // the page's own clock stands on that day too, so a mistake made now is made on it
  // the writing pads write themselves (window.__ykWriteAuto): writing with a finger has checks of its own (write-flow-n1.js)
  const { page, logs } = await openBoard(browser, 'App.dc.html?ykdate=' + TODAY, fontsCss, async (pg) => {
    await pg.addInitScript(() => { window.__ykWriteAuto = true; window.__ykWriteFast = true; });
    await pg.clock.install({ time: new Date(TODAY + 'T10:00:00') });
  });
  const startUrl = page.url();
  let fails = 0;
  let pads = 0;
  const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } };
  const click = async (sel, wait = 450) => { await page.locator(sel).first().click({ timeout: 5000 }); await page.waitForTimeout(wait); };
  const h1 = async () => ((await page.locator('h1').first().textContent()) || '').replace(/\s+/g, ' ').trim();
  const body = async () => ((await page.locator('#yk-stage').textContent()) || '').replace(/\s+/g, ' ');
  const has = async (text) => (await body()).includes(text);
  // SOUND: the clips really play (default). With NOSOUND=1, HELDBACK=1 or BADCLIPS=1 the screens must fall back to their silent stand-in.
  const SOUND = !process.env.NOSOUND && !process.env.HELDBACK && !process.env.BADCLIPS;
  /* a recording that is there but does not play (held back by the browser, or one that cannot be decoded) is said
     under the player until a play is heard (p-ka-8); with sound it plays, and without the sound scripts no recording
     is known to the screen, so there is nothing to say */
  const UNHEARD = !!(process.env.HELDBACK || process.env.BADCLIPS);
  const unheardLine = async () => ((await page.locator('[data-yk-unheard]').count()) ? ((await page.locator('[data-yk-unheard]').first().textContent()) || '').replace(/\s+/g, ' ').trim() : '');
  const played = async () => (await page.evaluate(() => window.__audio)).filter((a) => a.ev === 'start').map((a) => a.d);
  const near = (list, ms) => list.some((d) => Math.abs(d - ms) < 120);
  // the n-th option (1 to 4) of the question on screen: the buttons that hold an answer are the pressable ones
  const pick = (n, wait = 300) => click(`button[aria-pressed] >> nth=${n - 1}`, wait);
  // a wrong option for a question with this answer
  const other = (answer, of = 4) => (answer % of) + 1;
  // a button whose words (furigana left out) are these
  const tapText = async (text, sel = 'button', wait = 300) => {
    const found = await page.evaluate(([text, sel]) => {
      document.querySelectorAll('[data-yk-tap]').forEach((e) => e.removeAttribute('data-yk-tap'));
      const words = (el) => { const c = el.cloneNode(true); c.querySelectorAll('rt').forEach((r) => r.remove()); return c.textContent.replace(/\s+/g, ''); };
      const b = [...document.querySelectorAll(sel)].find((el) => words(el) === text.replace(/\s+/g, ''));
      if (b) b.setAttribute('data-yk-tap', '1');
      return !!b;
    }, [text, sel]);
    ok(found, 'no button "' + text + '" to tap');
    if (found) await click('[data-yk-tap="1"]', wait);
  };
  /* what is saved of a day of the plan the app holds */
  const dayPart = (i) => page.evaluate((k) => { const s = window.ykShell.state(); return (s.plan && s.plan.days[k] && s.plan.days[k].p) || {}; }, i);
  const at = async (name, expectH1) => {
    const t = await page.locator('h1').count() ? await h1() : '(no h1)';
    const info = await inspect(page);
    await page.screenshot({ path: path.join(out, 'e2e-n1-' + name + '.png') });
    const bad = info.errors.length || info.issues.length || info.unresolved;
    console.log(`${name}: h1="${t}" root=${info.rootH}` + (bad ? ' PROBLEMS ' + JSON.stringify({ e: info.errors, i: info.issues, u: info.unresolved }) : '') + (info.pad.length ? ' PAD WARNING ' + JSON.stringify(info.pad) : ''));
    pads += info.pad.length;
    if (expectH1) ok(t.includes(expectH1), `${name}: expected h1 to include "${expectH1}", got "${t}"`);
    ok(!bad, name + ': layout or runtime problems');
    ok(page.url() === startUrl, name + ': the frame navigated away to ' + page.url());
  };

  // ---------- the goal: the July 2027 session, 60 minutes a day ----------
  await at('01-goal', '目標を決めよう');
  ok((await page.locator('button:has-text("N2")').count()) === 0, 'goal: N5 to N2 belong to their own app and should not be offered');
  ok(await has('N5〜N2は別のアプリです'), 'goal: the note about the other app is missing');
  const sessions = await page.evaluate(() => window.ykN1.sessions());
  ok(sessions.length === 3 && sessions[0].date === '2026-12-06', 'goal: three sessions from December 2026 expected, got ' + JSON.stringify(sessions.map((s) => s.date)));
  /* a first goal starts on the first session that leaves time for the whole course (journey-14): July 2027, 263 days
     away, not December 2026's 53 */
  ok(await has('2027年7月4日') && await has('あと263日') && !(await has('あと53日')), 'goal: the July 2027 session, the first that covers the course, should be chosen at first, 263 days away');
  /* a learner on a new phone loads a backup before making a plan: 復元 Load a backup opens the menu, which holds the
     backups; とじる Close goes back to the goal as it was */
  const restore = page.locator('button[data-yk-restore]');
  ok((await restore.count()) === 1 && ((await restore.first().textContent()) || '').replace(/\s+/g, ' ').trim() === '復元 Load a backup', 'goal: the 復元 Load a backup link should be there before a plan is made');
  await click('button[data-yk-restore]', 500);
  await at('01b-goal-menu');
  ok((await page.locator('[role=dialog][aria-label="Menu"]').count()) === 1 && (await page.locator('[role=dialog][aria-label="Menu"] button:has-text("Load a backup")').count()) === 1, 'goal: 復元 should open the menu, with Load a backup in it');
  ok((await page.locator('[role=dialog][aria-label="Menu"] button:has-text("Change the plan")').count()) === 0, 'goal: with no plan yet the menu should offer no Change the plan');
  await click('[role=dialog][aria-label="Menu"] button:has-text("Close")', 500);
  ok((await page.locator('[role=dialog][aria-label="Menu"]').count()) === 0 && await has('あと263日') && (await page.evaluate(() => !window.ykShell.state().plan)), 'goal: とじる Close should go back to the goal as it was, no plan made');
  await click('button[aria-haspopup="dialog"]', 500);
  await at('02-goal-sessions');
  ok((await page.locator('[role=dialog] button[aria-pressed]').count()) === 3, 'goal: the sheet should offer three sessions');
  await click('[role=dialog] button[aria-pressed] >> nth=1', 300);
  await click('[role=dialog] button:has-text("Confirm")', 500);
  ok(await has('2027年7月4日'), 'goal: the July 2027 session should be chosen');
  await click('button:has-text("30分")', 300);
  const card30 = await body();
  await click('button:has-text("60分")', 300);
  const card60 = await body();
  ok(card30 !== card60, 'goal: the plan card should change with the daily time');
  ok(card60.includes('Everything is taught by week'), 'goal: at 60 minutes to July everything should be taught, got ' + card60.slice(card60.indexOf('プラン'), card60.indexOf('プラン') + 160));
  await click('button:has-text("Paint the first eye")');
  await at('03-goal-painted', '目標を決めよう');
  ok(await has('One eye in'), 'goal: the painted line is missing');
  await click('a:has-text("Start")', 700);

  // the plan the app has just made, worked out again from the same choices
  const EXAM = sessions[1].date;
  const day = await page.evaluate(([today, exam]) => {
    const N = window.ykN1;
    const plan = N.make({ start: today, exam, pace: 60 });
    const v = N.view(plan, 0);
    const l = v.grammar;
    /* the quiz of the kanji and words step, as Scene builds it: the kanji readings, the words, then two questions of
       the earlier levels (q.review, with their level) */
    const tidy = (q) => {
      if (!q || !Array.isArray(q.options)) return null;
      const keep = q.options.map((o, k) => ({ o, k: k + 1 })).filter((x) => x.o != null && x.o !== '');
      const answer = keep.findIndex((x) => x.k === q.answer) + 1;
      return answer > 0 && keep.length >= 2 ? { src: q.src, answer, n: keep.length, review: !!q.review, level: q.level || '', type: q.type, wrong: N.plain(keep[answer % keep.length].o) } : null;
    };
    const quiz = N.kanjiQuiz(plan, 0, 8).concat(v.wi.map((wi) => N.wordQ(wi)), N.dayReview(plan, 0, 2)).map(tidy).filter(Boolean);
    const week = N.testFor(plan, 6).map(tidy).filter(Boolean);
    /* the first day of the week whose reading and listening are both the bank's longer kinds */
    let bi = -1;
    for (let j = 1; j < 6 && bi < 0; j++) { const b = N.view(plan, j); if (b.reading && b.reading.kind !== 'short' && b.listening && b.listening.kind !== 'quick') bi = j; }
    const bv = bi >= 0 ? N.view(plan, bi) : null;
    const br = bv && bv.reading.item, bl = bv && bv.listening.item;
    /* a bank listening item's parts: their clips, and the stand-in time each would take without sound */
    const parts = bl ? bl.audio.map((a, k) => ({ key: bv.listening.clips[k], ms: 600 + 150 * a.lines.reduce((n, l) => n + N.plain(l[1]).length, 0) })) : [];
    const bank = bv ? {
      i: bi, dow: bv.dow, rkind: bv.reading.kind, rsrc: bv.reading.src, rtype: br.type, rask: N.plain(br.ask), ranswer: br.answer, rparas: Array.isArray(br.passage) ? br.passage.length : 0,
      rshort: (br.short || [])[br.answer % 4], lkind: bv.listening.kind, lsrc: bv.listening.src, ltype: bl.type, lask: N.plain(bl.ask), lanswer: bl.answer, wait: bl.wait,
      lfirst: N.plain(bl.audio[0].lines[0][1]).slice(0, 12), parts,
    } : null;
    const at = N.words[v.wi[0]];
    const t = l.listening;
    const chars = N.plain(t.line).length + t.replies.slice(0, 3).reduce((a, x) => a + N.plain(x).length + 3, 0);
    return {
      weeks: Math.ceil(plan.days.length / 7), kinds: plan.days.slice(0, 7).map((x) => x.t), title: N.titleOf(v.gi), unit: v.unit.ja, id: l.id,
      pats: l.grammar.patterns.map((p) => p.p), check: l.grammar.compare.check.answer,
      drills: l.grammar.drills.map((d) => ({ answer: d.answer, wrong: N.plain(d.options[d.answer % 4]), line: N.plain(d.ja) })),
      star: l.grammar.star.tiles.map((x) => N.plain(x)),
      exam: [0, 1, 2].map((n) => { const q = N.grammarQ(v.gi, 'x' + n); return { answer: q.answer, src: q.src, line: N.plain(q.ja || q.pre) }; }),
      K: v.kanji.length, W: v.words.length, kanji: v.kanji.map((k) => k.c), word: at ? 'w.' + N.lessons[at.li].id + '.' + at.i : '',
      /* the words of two kanji or more, written one kanji at a time after the words */
      compounds: v.wi.map((wi) => N.plain(N.word(wi).w)).filter((w) => [...w].filter((c) => /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3005]/.test(c)).length >= 2),
      quiz, week, reading: l.reading.answer, readingAsk: N.plain(l.reading.ask), short: (l.reading.short || [])[l.reading.answer % 4],
      listening: t.answer, standIn: 150 * chars + 600 + 1000 * 3, bank,
    };
  }, [TODAY, EXAM]);
  ok(day.kinds.join('') === '0000001', 'plan: the first week should be six study days and a week test, got ' + day.kinds.join(''));
  ok(day.K > 0 && day.W > 0 && day.quiz.length > 0 && day.week.length >= 6, 'plan: the first day should hold kanji, words and a quiz, and the week a test: ' + JSON.stringify({ K: day.K, W: day.W, q: day.quiz.length, w: day.week.length }));
  const quizReview = day.quiz.filter((q) => q.review);
  ok(quizReview.length === 2 && day.quiz.slice(-2).every((q) => q.review), 'plan: the day quiz should end with two review questions of the earlier levels, got ' + JSON.stringify(quizReview));
  const weekReview = day.week.filter((q) => q.review);
  ok(weekReview.length === 4 && day.week.slice(-4).every((q) => q.review), 'plan: the week test should end with four review questions (復習), got ' + JSON.stringify(weekReview));
  ok(!!day.bank && day.bank.i === 1, 'plan: the second day should hold the bank\'s longer reading and listening, got ' + JSON.stringify(day.bank && { i: day.bank.i }));

  // ---------- the week path: the first day is today ----------
  await at('04-main');
  ok(await has(day.unit), 'main: the week banner should name the first unit, ' + day.unit);
  ok(await has('Week 1 of ' + day.weeks), 'main: expected week 1 of ' + day.weeks);
  ok(await has('あと263日'), 'main: the days to the exam are missing');
  ok((await page.locator('[aria-label="0 days stamped"]').count()) === 1, 'main: nothing should be stamped yet');
  ok(await has('今日') && await has('TODAY'), 'main: the callout should mark the first day as today');
  /* a quick double tap on はじめる: the first opens the day, and the second, which lands where the day's own はじめる
     (Start with the teach page) now is, is stopped by the Shell (K4), so the day's cards stay in view */
  const startBox = await page.locator('a:has-text("はじめる")').first().boundingBox();
  await page.mouse.click(startBox.x + startBox.width / 2, startBox.y + startBox.height / 2);
  await page.waitForTimeout(120);
  await page.mouse.click(startBox.x + startBox.width / 2, startBox.y + startBox.height / 2);
  await page.waitForTimeout(700);
  ok((await page.locator('a:has-text("Start with the teach page")').count()) === 1 && await has('Finish all four parts to stamp day 1'), 'main: a double tap on はじめる should open the day and stop the second tap there (K4), not open the teach page');

  // ---------- today: the four cards ----------
  await at('05-today-fresh', day.pats[0]);
  ok((await h1()).replace(/\s/g, '') === day.title.replace(/\s/g, ''), 'today: the title should be the lesson, ' + day.title);
  ok(await has('第1週 · 1日目'), 'today: the day is not named');
  ok((await page.locator('a[aria-label^="Grammar:"]').count()) === 1, 'today: the grammar card is missing');
  ok((await page.locator('a[aria-label^="Kanji and words:"]').count()) === 1, 'today: the kanji and words card is missing');
  ok((await page.locator('a[aria-label^="Reading:"]').count()) === 1, 'today: the reading card is missing');
  ok((await page.locator('a[aria-label^="Listening:"]').count()) === 1, 'today: the listening card is missing');
  ok(await has('Finish all four parts to stamp day 1'), 'today: the stamp note is missing');
  await click('a:has-text("Start with the teach page")', 700);

  // ---------- teach: three pages ----------
  await at('06-teach-1', day.pats[0]);
  ok((await page.locator('button[aria-label="Play example 2"]').count()) === 1, 'teach: two examples expected');
  await click('button[aria-label="Play example 2"]', 500);
  const key = 'g.' + day.id + '.0.1';
  if (SOUND) {
    await page.waitForTimeout(400);
    ok(near(await played(), clips[key]), `teach: example 2 (${key}, ${clips[key]} ms) should have played, got ` + JSON.stringify(await played()));
  }
  ok((await page.locator('button[aria-label="Play example 2"][aria-pressed="true"]').count()) === 1, 'teach: the example button should be lit while it plays');
  await click('button:has-text("Next")', 600);
  await at('07-teach-2', day.pats[1]);
  await click('button[aria-label^="Back to"]', 500);
  ok((await h1()).includes(day.pats[0]), 'teach: the back button should return to page 1');
  await click('button:has-text("Next")', 500);
  await click('button:has-text("Next")', 600);
  await at('08-teach-3', day.pats[2]);
  await click('a:has-text("Next: compare the three")', 700);

  // ---------- compare: the quick check ----------
  await at('09-compare', 'どれを使う');
  ok((await page.locator('button[aria-pressed]').count()) === 3, 'compare: three options expected');
  await pick(day.check, 500);
  ok(await has('せいかい'), 'compare: the right answer should be explained');
  await at('10-compare-checked');
  await click('a:has-text("Start the drill")', 700);

  // ---------- drill: three questions, the first answered wrong ----------
  await at('11-drill-1');
  ok(await has('1 / 3'), 'drill: the count should start at 1 / 3');
  ok((await page.locator('button[disabled]').count()) === 1, 'drill: Check should start disabled');
  await pick(other(day.drills[0].answer));
  await click('button:has-text("Check")', 600);
  await at('12-drill-1-wrong');
  ok(await has('Saved to your mistake notebook'), 'drill: the saved line is missing');
  ok(await has('your pick'), 'drill: the explanation should mark the pick');
  await click('button:has-text("Next drill")', 500);
  ok(await has('2 / 3'), 'drill: question 2 expected');
  await pick(day.drills[1].answer);
  await click('button:has-text("Check")', 600);
  ok(await has('せいかい'), 'drill: question 2 should be right');
  await click('button:has-text("Next drill")', 500);
  await pick(day.drills[2].answer);
  await click('button:has-text("Check")', 600);
  await at('13-drill-3-right');
  await click('a:has-text("Next: the ★ question")', 700);

  // ---------- the ★ question: the tiles in order ----------
  await at('14-star', '★に入るのはどれ');
  ok((await page.locator('button[disabled]').count()) === 1, 'star: Check should start disabled');
  await click('button:has-text("Show a hint")', 300);
  for (const tile of day.star) await tapText(tile, 'button:not([aria-label])', 250);
  await click('button:has-text("Check")', 600);
  await at('15-star-right', '★に入るのはどれ');
  ok(await has('せいかい'), 'star: the right order should be marked correct');
  await click('a:has-text("Back to today")', 700);
  await at('16-today-exam-open', day.pats[0]);
  ok(await has('Start exam-style'), 'today: after the drill and ★ the next step is exam-style');
  ok((await page.locator('a[aria-label^="Grammar:"][aria-label$="Done"]').count()) === 0, 'today: grammar is not done before the exam-style step');

  // ---------- exam-style: three questions on a clock, the second wrong ----------
  await click('a:has-text("Start exam-style")', 700);
  await at('17-exam-1');
  ok(await has('EXAM-STYLE'), 'exam: strip missing');
  ok((await page.locator('button[disabled]').count()) === 1, 'exam: Next should start disabled');
  const clock0 = await page.locator('[role=timer]').first().textContent();
  await page.waitForTimeout(1300);
  const clock1 = await page.locator('[role=timer]').first().textContent();
  ok(clock0 !== clock1, `exam: the clock should count down (${clock0} -> ${clock1})`);
  await pick(day.exam[0].answer);
  await click('button:has-text("Next")', 500);
  await pick(other(day.exam[1].answer));
  await click('button:has-text("Next")', 500);
  await at('18-exam-3');
  await pick(day.exam[2].answer);
  await click('button:has-text("Finish")', 700);
  await at('19-exam-result', '2');
  ok(await has('1 mistake saved to your notebook'), 'exam: the saved line is missing');
  ok(await has('あなたの答え'), 'exam: the wrong answer should be shown');
  await click('a:has-text("Next")', 700);
  await at('20-today-grammar-done', day.pats[0]);
  ok((await page.locator('a[aria-label^="Grammar:"][aria-label$="Done"]').count()) === 1, 'today: grammar should be done');

  // ---------- kanji and words: each kanji written three times in its sheet (the pads write themselves here), the words,
  // the words written one kanji at a time, the quiz with two slips (the first, and the last review question) ----------
  await click('a[aria-label^="Kanji and words:"]', 700);
  await at('21-scene-kanji');
  ok(await has(day.K + ' kanji') && await has('0 of ' + day.K + ' written'), 'scene: the kanji count is missing');
  ok((await page.locator('[role=list] button').count()) === day.K, 'scene: one tile per kanji expected');
  ok(await has('Write all ' + day.K + ' first') || (day.K === 1 && await has('Write it first')), 'scene: Next should wait until the kanji are written');
  await click('[role=list] button >> nth=0', 500);
  await at('22-scene-kanji-sheet');
  ok((await page.locator('[role=dialog][aria-label="Kanji ' + day.kanji[0] + '"]').count()) === 1, 'scene: the sheet should show the first kanji');
  for (let n = 0; n < day.K; n++) {
    await page.waitForFunction(() => document.body.textContent.includes('Written three times.'), null, { timeout: 8000 });
    await click(n < day.K - 1 ? '[role=dialog] button:has-text("Next kanji")' : '[role=dialog] button:has-text("Close")', 400);
    if (n === 0 && day.K > 1) ok((await page.locator('[role=dialog][aria-label="Kanji ' + day.kanji[1] + '"]').count()) === 1, 'scene: Next kanji should show the second');
  }
  ok(await has(day.K + ' of ' + day.K + ' written'), 'scene: every kanji should count as written');
  await click('button:has-text("Next: words")', 600);
  await at('23-scene-words');
  ok(await has(day.W === 1 ? '1 word' : day.W + ' words'), 'scene: the word count is missing');
  await click('[role=list] button[aria-pressed] >> nth=0', 500);
  if (SOUND) {
    await page.waitForTimeout(400);
    ok(near(await played(), clips[day.word]), `scene: the first word (${day.word}, ${clips[day.word]} ms) should have played, got ` + JSON.stringify(await played()));
  }
  if (day.compounds.length) {
    await click('button:has-text("Next: write the words")', 600);
    await at('23b-scene-write-words');
    for (let n = 0; n < day.compounds.length; n++) {
      await page.waitForFunction((w) => document.body.textContent.includes(w + ' is written.'), day.compounds[n], { timeout: 8000 });
      await click(n < day.compounds.length - 1 ? 'button:has-text("Next word")' : 'button:has-text("Next: the quiz")', 400);
    }
  } else await click('button:has-text("Next: the quiz")', 600);
  await at('24-scene-quiz');
  ok(await has('1 / ' + day.quiz.length), 'scene: the quiz count should start at 1 / ' + day.quiz.length);
  const lastQ = day.quiz.length - 1;
  for (let n = 0; n < day.quiz.length; n++) {
    const q = day.quiz[n];
    ok(await has((n + 1) + ' / ' + day.quiz.length), `scene: question ${n + 1} of ${day.quiz.length} expected`);
    /* a review question of the earlier levels says where it comes from */
    if (q.review) {
      ok(await has('復習 ' + q.level), `scene: review question ${n + 1} (${q.src}) should be marked 復習 ${q.level}`);
      if (n === lastQ - 1) await at('24b-scene-quiz-review');
    } else ok(!(await has('復習 N')), `scene: question ${n + 1} (${q.src}) is not a review question`);
    await pick(n === 0 || n === lastQ ? other(q.answer, q.n) : q.answer, 250);
    /* the lesson is saved done at its last answer (k 1, the answers kept part-way let go), before its score is seen */
    if (n === lastQ) ok(!((await dayPart(0)).k >= 1), 'scene: the lesson should not be done before its last answer, got ' + JSON.stringify(await dayPart(0)));
    await click('button:has-text("Check")', 400);
    if (n === lastQ) { const p = await dayPart(0); ok(p.k === 1 && p.kq == null, 'scene: the lesson should be saved done at its last answer (k 1, kq let go), got ' + JSON.stringify(p)); }
    if (n === 0 || n === lastQ) {
      await at(n === 0 ? '25-scene-quiz-wrong' : '25b-scene-quiz-review-wrong');
      ok(await has('Saved to your mistake notebook'), 'scene: a wrong answer should be saved');
    }
    await click(n === lastQ ? 'button:has-text("See your score")' : 'button:has-text("Next question")', 400);
  }
  await at('26-scene-score');
  ok(await has('Quiz done') && (await page.locator(`[role=img][aria-label="${day.quiz.length - 2} of ${day.quiz.length} right first time"]`).count()) === 1, 'scene: the score should be all but two');
  ok(await has('To look at again'), 'scene: the missed word should be listed');
  ok(await has('and 2 review questions from N2 to N4'), 'scene: the score should count the two review questions');
  ok(await has(day.quiz[lastQ].level + ' review'), 'scene: the missed review question should be listed with its level');
  await click('a:has-text("Done")', 700);
  await at('27-today-two-done', day.pats[0]);
  ok((await page.locator('a[aria-label^="Kanji and words:"][aria-label$="Done"]').count()) === 1, 'today: kanji and words should be done');

  // ---------- reading: answered wrong ----------
  await click('a[aria-label^="Reading:"]', 700);
  await at('28-reading', day.readingAsk);
  ok((await page.locator('button[disabled]').count()) === 1, 'reading: Check should start disabled');
  await pick(other(day.reading));
  await click('button:has-text("Check")', 600);
  await at('29-reading-wrong');
  ok(await has('Why each option') && await has('your pick'), 'reading: the explanation should cover each option');
  ok(await has('Saved to your mistake notebook'), 'reading: the saved line is missing');
  await click('a:has-text("Next")', 700);

  // ---------- listening: the clip, then the right reply ----------
  await click('a[aria-label^="Listening:"]', 700);
  await at('30-listening', 'いちばんいい返事は');
  ok(await has('Listen first'), 'listening: the replies should wait for the audio');
  const lkey = 'l.' + day.id;
  // the slower take starts first; a tap on the play button then starts the item again at full speed
  await click('button[aria-label^="Play slowly"]', 900);
  if (SOUND) ok(near(await played(), clips[lkey + '.slow']), `listening: the slow take (${lkey}.slow, ${clips[lkey + '.slow']} ms) should have started, got ` + JSON.stringify(await played()));
  const t0 = Date.now();
  await click('button[aria-label="Play audio"]', 300);
  await page.waitForFunction(() => [...document.querySelectorAll('button[aria-label^="Reply"]')].filter((b) => b.getAttribute('aria-disabled') !== 'true').length === 3, null, { timeout: 60000 });
  const took = Date.now() - t0;
  console.log('   listening clip took ' + took + ' ms' + (SOUND ? ` (clip ${clips[lkey]} ms)` : ` (stand-in ${day.standIn} ms)`));
  if (SOUND) ok(near(await played(), clips[lkey]) && took > clips[lkey] - 490 && took < clips[lkey] + 2500, 'listening: the clip should have played in full');
  else ok(took > day.standIn - 1500 && took < day.standIn + 2500, `listening: without sound the stand-in should take about ${day.standIn} ms, took ${took}`);
  ok((await unheardLine()) === (UNHEARD ? '音声が出ませんでした · The recording did not play. Tap Replay to try again.' : ''), `listening: the line that the recording did not play should ${UNHEARD ? '' : 'not '}be under the player, got "${await unheardLine()}"`);
  await pick(day.listening, 600);
  await at('31-listening-right', 'いちばんいい返事は');
  ok(await has('せいかい') && await has('Script'), 'listening: the script should open on a right answer');
  await click('a:has-text("Next")', 800);

  // ---------- the day is stamped ----------
  await at('32-today-all-done', day.pats[0]);
  ok(await has('1日目 完了'), 'today: the day-done banner is missing');
  ok(await has('Day 1 is stamped on your card'), 'today: the stamp line is missing');
  await click('a:has-text("もどる")', 900);
  await at('33-main-day-done');
  ok((await page.locator('[aria-label="1 day stamped"]').count()) === 1, 'main: one day should be stamped');
  ok((await page.locator('a[aria-label="Day 1 of week 1, done. Open it again"]').count()) === 1, 'main: day 1 should be stamped on the path');
  ok(await has('Opens tomorrow'), 'main: day 2 is tomorrow and should ask before it opens');

  // ---------- day 2, opened early: the bank's longer reading (answered wrong) and listening (answered right) ----------
  const B = day.bank || {};
  const RK = { mid: 'mid passage', info: 'information', pair: 'two texts' };
  const LE = { task: 'Task', point: 'Key point', gist: 'Main idea' };
  /* day 2 is the day to work on: its callout asks before it opens early */
  ok((await page.locator(`[aria-label="Day ${B.dow} of week 1, ahead of plan. Open early"]`).count()) === 1, 'main: day ' + B.dow + ' should be highlighted, ahead of plan');
  await click('button:has-text("Open early")', 500);
  ok((await page.locator(`[role=dialog][aria-label="Open day ${B.dow} early?"]`).count()) === 1, 'main: the open-early sheet for day ' + B.dow + ' is missing');
  await click('[role=dialog] a:has-text("Open")', 800);
  await at('33b-today-bank');
  ok(await has('第1週 · ' + B.dow + '日目'), 'today: day ' + B.dow + ' should be open');
  ok((await page.locator(`a[aria-label^="Reading: ${RK[B.rkind]}, "]`).count()) === 1 && await has('Reading · ' + RK[B.rkind]) && await has(B.rtype), `today: the reading card should name its kind (${RK[B.rkind]}, ${B.rtype})`);
  ok((await page.locator(`a[aria-label="Listening: ${LE[B.lkind].toLowerCase()}"]`).count()) === 1 && await has(B.ltype) && await has(LE[B.lkind]), `today: the listening card should name its kind (${B.ltype}, ${LE[B.lkind]})`);
  await click('a[aria-label^="Reading:"]', 700);
  await at('33c-reading-bank', B.rask);
  ok(await has(B.rtype), 'reading (bank): the tag should give the paper\'s name, ' + B.rtype);
  ok(await has('/ ' + ({ mid: '3:00', info: '2:30', pair: '3:00' })[B.rkind]), 'reading (bank): the clock should allow the longer item its time');
  if (B.rkind === 'mid') ok((await page.locator('[data-yk-passage] div[style*="text-indent: 1em"]').count()) === B.rparas, `reading (bank): the passage should be ${B.rparas} paragraphs`);
  ok((await page.locator('button[disabled]').count()) === 1, 'reading (bank): Check should start disabled');
  await pick(other(B.ranswer));
  await click('button:has-text("Check")', 600);
  await at('33d-reading-bank-wrong');
  ok(await has('Why each option') && await has('your pick') && await has('STRATEGY'), 'reading (bank): the explanation should cover each option and the strategy');
  ok(await has('Saved to your mistake notebook'), 'reading (bank): the saved line is missing');
  ok((await page.locator('[data-yk-mark="1"]').count()) > 0, 'reading (bank): the signposts should light up once checked');
  await click('a:has-text("Next")', 700);
  await click('a[aria-label^="Listening:"]', 700);
  await at('33e-listening-bank', B.lask);
  ok(await has(B.ltype) && await has('Listen first, then choose 1 to 4'), 'listening (bank): the type and the wait line are missing');
  ok((await page.locator('button[aria-label^="Option "][aria-disabled="true"]').count()) === 4, 'listening (bank): the four options should wait for the audio');
  ok((await page.locator('button[aria-label^="Play slowly"]').count()) === 0, 'listening (bank): the slow take belongs to the quick-response item only');
  const lt0 = Date.now();
  const before2 = (await played()).length;
  await click('button[aria-label^="Play the audio"]', 300);
  await page.waitForFunction(() => [...document.querySelectorAll('button[aria-label^="Option "]')].filter((b) => b.getAttribute('aria-disabled') !== 'true').length === 4, null, { timeout: 120000 });
  const ltook = Date.now() - lt0;
  const clipSum = B.parts.reduce((a, c) => a + (clips[c.key] || 0), 0) + 400 * (B.parts.length - 1);
  const standSum = B.parts.reduce((a, c) => a + c.ms, 0) + 400 * (B.parts.length - 1);
  /* a clip that plays, one held back by the browser, or one that cannot be decoded (which no longer silences the
     others: CONTRACTS 6, engine-9) runs for its own length; only without the sound scripts do the stand-in times run */
  const expect2 = process.env.NOSOUND ? standSum : clipSum;
  console.log(`   bank listening (${B.parts.map((c) => c.key).join(', ')}) took ${ltook} ms (expected about ${expect2} ms)`);
  ok(B.parts.every((c) => clips[c.key] > 0), 'listening (bank): every part should have its clip: ' + JSON.stringify(B.parts.map((c) => [c.key, clips[c.key]])));
  if (SOUND) {
    const got = (await played()).slice(before2);
    ok(got.length === B.parts.length && B.parts.every((c, k) => Math.abs(got[k] - clips[c.key]) < 120), 'listening (bank): each part should have played in turn, got ' + JSON.stringify(got));
  }
  ok(ltook > expect2 - 1500 && ltook < expect2 + 3000, `listening (bank): the audio should take about ${expect2} ms, took ${ltook}`);
  ok((await unheardLine()) === (UNHEARD ? '音声が出ませんでした · The recording did not play. Tap Replay to try again.' : ''), `listening (bank): the line that the recording did not play should ${UNHEARD ? '' : 'not '}be under the player, got "${await unheardLine()}"`);
  ok(await has('解答 '), 'listening (bank): the answer time should count down once the audio is over');
  await pick(B.lanswer, 600);
  await at('33f-listening-bank-right', B.lask);
  ok(await has('せいかい') && await has('Script') && await has(B.lfirst), 'listening (bank): the script should open on a right answer');
  await click('a:has-text("Next")', 800);
  await at('33g-today-bank-two-done');
  ok((await page.locator('a[aria-label^="Reading:"][aria-label$="Done"]').count()) === 1 && (await page.locator('a[aria-label^="Listening:"][aria-label$="Done"]').count()) === 1, 'today: the bank reading and listening should be done');
  ok(!(await has(B.dow + '日目 完了')), 'today: day ' + B.dow + ' still has its other parts to do');
  await click('a[aria-label="Back to the week path"]', 900);
  await at('33h-main-day2-started');
  ok((await page.locator('[aria-label="1 day stamped"]').count()) === 1, 'main: day ' + B.dow + ' is not done, so one day stays stamped');

  // ---------- the week test, opened early from the path, while days 2 to 6 are not done (p-day-3) ----------
  await click('button[aria-label="Day 7 of week 1, week test, locked. Open early"]', 500);
  await at('34-main-open-early');
  ok((await page.locator('[role=dialog][aria-label="Open day 7 early?"]').count()) === 1, 'main: the open-early sheet is missing');
  /* the sheet says which days are not done and what that means for the test, and offers day 2 (opened already) first */
  const testDate = await page.evaluate(() => window.ykN1.fmt.en(window.ykShell.state().plan.days[6].d));
  const sheetNote = 'It is planned for ' + testDate + '. The rest of your plan stays as it is. Days 2 to 6 are not done yet: what they teach is in this test. Mistakes on it stay out of your notebook.';
  const sheetText = ((await page.locator('[role=dialog][aria-label="Open day 7 early?"]').textContent()) || '').replace(/\s+/g, ' ');
  ok(sheetText.includes(sheetNote), 'main: the open-early sheet should say "' + sheetNote + '", got "' + sheetText.slice(0, 260) + '"');
  const first = page.locator('[role=dialog] a[data-yk-first]');
  ok((await first.count()) === 1 && ((await first.first().textContent()) || '').replace(/\s+/g, ' ').trim() === '2日目へ Day 2 first', 'main: the sheet should offer 2日目へ Day 2 first, the day opened');
  await click('[role=dialog] a:has-text("Open")', 800);
  await at('35-weektest-intro');
  /* the test as the app builds it now, with the learner's mistakes (journey-6): what was missed of the week comes
     first in its part (the kanji missed in the quiz, with the word missed; the drill and the exam-style question
     missed), and the test is as long as without them, with the same 復習 section. fresh: on what the plan has not
     taught yet (N.unmet, the plan as it stands at the test), whose misses stay out of the notebook */
  const wk = await page.evaluate(() => {
    const N = window.ykN1;
    const s = window.ykShell.state();
    const unmet = N.unmet(s.plan);
    const tidy = (q) => {
      if (!q || !Array.isArray(q.options)) return null;
      const keep = q.options.map((o, k) => ({ o, k: k + 1 })).filter((x) => x.o != null && x.o !== '');
      const answer = keep.findIndex((x) => x.k === q.answer) + 1;
      return answer > 0 && keep.length >= 2 ? { src: q.src, answer, n: keep.length, review: !!q.review, level: q.level || '', type: q.type, wrong: N.plain(keep[answer % keep.length].o), fresh: !!unmet(q.src) } : null;
    };
    return { left: N.weekLeft(s.plan, 1), qs: N.testFor(s.plan, 6, s.mistakes).map(tidy).filter(Boolean) };
  });
  const week = wk.qs;
  const srcs = (list) => list.map((q) => q.src).join(' ');
  ok(week.length === day.week.length && srcs(week.slice(-4)) === srcs(day.week.slice(-4)), 'week test: the mistakes should change the order only, not the length or the 復習 section, got ' + srcs(week));
  const g0 = week.findIndex((q) => /^g\./.test(q.src));
  ok(week[0].src === day.quiz[0].src && g0 >= 0 && week[g0].src === 'g.' + day.id + '.d0' && week[g0 + 1].src === 'g.' + day.id + '.x1', `week test: the kanji missed in the quiz (${day.quiz[0].src}), then in the grammar part the drill and the exam-style question missed (d0, x1) should come first, got ` + srcs(week));
  /* day 1 is taught, so what it missed is not fresh; days 2 to 6 are not (day 2's reading and listening only), and
     the review of the earlier levels never is */
  const fresh = week.filter((q) => q.fresh).length;
  ok(JSON.stringify(wk.left) === '[1,2,3,4,5]' && fresh >= 2 && !week[0].fresh && !week[g0].fresh && !week[g0 + 1].fresh && week.every((q) => !(q.review && q.fresh)), 'week test: days 2 to 6 should be not done yet, with questions on what they teach and none on day 1 or the 復習, got ' + JSON.stringify({ left: wk.left, fresh: week.filter((q) => q.fresh).map((q) => q.src) }));
  ok(await has('第1週 · 週テスト') && await has(week.length + '問'), 'week test: the intro should name the week and its ' + week.length + ' questions');
  /* its third section: the review of the earlier levels, four questions, counted by level */
  const byLevel = ['N2', 'N3', 'N4'].map((L) => [L, weekReview.filter((q) => q.level === L).length]).filter((x) => x[1]).map((x) => x[1] + ' from ' + x[0]).join(', ');
  ok(await has('復習') && await has(byLevel) && await has('then a few questions from N2 to N4'), 'week test: the intro should list the 復習 section (' + byLevel + ')');
  /* the 未習 note: which days are not done, how many questions are on what they teach, and where the mistakes go; with
     it the intro's line is the shorter one and the rule that every mistake goes to the notebook is left out (the
     whole line, missed ones first, is checked on the full week below) */
  const leftNote = '未習 Days 2 to 6 are not done yet: ' + fresh + ' of these ' + week.length + ' questions are on what they teach. Mistakes on those stay out of your notebook; the others go in, each with its explanation.';
  ok((await page.locator('[data-yk-left]').count()) === 1 && await has(leftNote), 'week test: the intro should carry the 未習 note "' + leftNote + '"');
  ok(await has("Week 1's kanji, words and grammar, then a few questions from N2 to N4.") && !(await has('Some come back, missed ones first.')) && !(await has('Mistakes go to your notebook, each with its explanation.')), 'week test: beside the 未習 note the intro should have the shorter line and no rule that every mistake goes to the notebook');
  await click('button:has-text("Start the test")', 600);
  await at('36-weektest-q1');
  ok(await has('1 / ' + week.length), 'week test: the count should start at 1 / ' + week.length);
  /* every fifth question wrong, and the first review question */
  const firstReview = week.findIndex((q) => q.review);
  const slip = (n) => n % 5 === 1 || n === firstReview;
  for (let n = 0; n < week.length; n++) {
    const q = week[n];
    if (q.review) {
      ok(await has('復習 ' + q.level), `week test: question ${n + 1} (${q.src}) should be marked 復習 ${q.level}`);
      if (n === firstReview) await at('36b-weektest-review');
    }
    await pick(slip(n) ? other(q.answer, q.n) : q.answer, 200);
    await click(n === week.length - 1 ? 'button:has-text("Finish")' : 'button:has-text("Next")', 300);
  }
  const missed = week.filter((q, n) => slip(n));
  const slips = missed.length;
  await page.waitForTimeout(500);
  await at('37-weektest-result');
  ok((await h1()) === String(week.length - slips), `week test: expected ${week.length - slips} right, got ${await h1()}`);
  ok(await has('Week 1: 2 of 7'), 'week test: the stamp card should show two days of week 1');
  /* the saved line counts only the misses on what was taught; the rest stay out of the notebook (p-day-3) */
  const filed = missed.filter((q) => !q.fresh).length;
  ok(filed >= 2 && slips - filed >= 2, 'week test: the slips should fall on what was taught and on what was not, got ' + JSON.stringify(missed.map((q) => q.src + (q.fresh ? ' (fresh)' : ''))));
  const savedLine = filed + ' mistakes went into your notebook, each with its explanation. The ' + (slips - filed) + ' on what is not taught yet stay out of it.';
  const resultText = await body();
  ok(resultText.includes(savedLine), 'week test: the saved line should be "' + savedLine + '", got "' + resultText.slice(Math.max(0, resultText.indexOf('went into') - 20), resultText.indexOf('went into') + 120) + '"');
  /* each miss listed by its place and type (and level), 未習 on what is not taught yet */
  const titles = await page.evaluate(() => [...document.querySelectorAll('#yk-stage svg[aria-label="Wrong"]')].map((x) => ((x.nextElementSibling && x.nextElementSibling.textContent) || '').replace(/\s+/g, ' ').trim()));
  const wantTitles = week.map((q, n) => (slip(n) ? (n + 1) + ' · ' + q.type + (q.review ? ' · ' + q.level : '') + (q.fresh ? ' · 未習' : '') : '')).filter(Boolean);
  ok(JSON.stringify(titles) === JSON.stringify(wantTitles), 'week test: the misses should be listed ' + JSON.stringify(wantTitles) + ', got ' + JSON.stringify(titles));
  /* in the notebook: every miss on what was taught, none on what was not */
  const kept = await page.evaluate(() => (window.ykShell.state().mistakes || []).map((m) => m && m.src));
  ok(missed.every((q) => (kept.indexOf(q.src) >= 0) === !q.fresh), 'week test: the notebook should hold the misses on what was taught and none on what was not, got ' + JSON.stringify(missed.map((q) => [q.src, q.fresh, kept.indexOf(q.src) >= 0])));
  const revRight = week.filter((q, n) => q.review && !slip(n)).length;
  ok((await page.locator(`[aria-label^="Review of the earlier levels: ${revRight} of 4"]`).count()) === 1, `week test: the result should score the 復習 section ${revRight} of 4`);
  ok(await has((firstReview + 1) + ' · ' + week[firstReview].type + ' · ' + week[firstReview].level), 'week test: the missed review question should be listed with its level');
  /* the week is not full (day 2 is part done): the result closes back to the path */
  const closeBtn = ((await page.locator('a[href="Main.dc.html"][data-press]').last().textContent()) || '').replace(/\s+/g, ' ').trim();
  ok(closeBtn === 'とじる Close', 'week test: with the week not full, the onward button should say とじる Close, got "' + closeBtn + '"');
  await click('a:has-text("Close")', 800);
  await at('38-main-after-test');
  ok((await page.locator('[aria-label="2 days stamped"]').count()) === 1, 'main: two days should be stamped');
  ok((await page.locator('a[aria-label="Day 7 of week 1, week test, done. Open it again"]').count()) === 1, 'main: the week test should be stamped');

  // ---------- the notebook holds the day's mistakes ----------
  await click('nav a:has-text("Notebook")', 700);
  await at('39-notebook', '間違いノート');
  const nb = await body();
  ok(nb.includes(day.drills[0].wrong), 'notebook: the drill mistake is missing');
  ok(nb.includes('文の文法1'), 'notebook: the exam-style mistake is missing');
  ok(nb.includes('読解') && (!day.short || nb.includes(day.short)), 'notebook: the reading mistake is missing');
  ok(nb.includes(B.rtype) && (!B.rshort || nb.includes(B.rshort)), 'notebook: the bank reading mistake (' + B.rsrc + ') is missing');
  const qr = day.quiz[day.quiz.length - 1], wr = week[firstReview];
  ok(nb.includes('復習 ' + qr.level) && nb.includes('復習 ' + wr.level), 'notebook: the review mistakes should be marked with their level');
  /* (a long answer is cut to fit its row: its start is kept) */
  ok(nb.includes(qr.wrong.slice(0, 6)) && nb.includes(wr.wrong.slice(0, 6)), 'notebook: the review mistakes should keep the wrong answers given (' + qr.wrong + ', ' + wr.wrong + ')');
  ok(nb.includes('back tomorrow') && nb.includes('all caught up'), 'notebook: new mistakes should come back tomorrow, none due today');

  // ---------- readiness counts the day ----------
  await click('nav a:has-text("Readiness")', 700);
  await at('40-readiness');
  ok(await has('Readiness · N1'), 'readiness: heading missing');

  // ---------- a new plan from the menu: December 2027, 30 minutes a day ----------
  await click('nav a:has-text("Path")', 700);
  await click('button[aria-label="Level N1, open the menu"]', 500);
  await at('41-menu');
  await click('button:has-text("Change the plan")', 700);
  await at('42-replan', 'プランを変える');
  ok(await has('Done so far: 1 of 48 lessons and ' + day.K + ' of 1,113 kanji'), 'replan: the card should count what is done');
  await click('button[aria-haspopup="dialog"]', 500);
  await click('[role=dialog] button[aria-pressed] >> nth=2', 300);
  await click('[role=dialog] button:has-text("Confirm")', 500);
  await click('button:has-text("30分")', 400);
  await at('43-replan-chosen', 'プランを変える');
  ok(await has('2027年12月5日'), 'replan: the December 2027 session should be chosen');
  await click('a:has-text("Update the plan")', 800);
  await at('44-main-replanned');
  const weeks2 = await page.evaluate((exam) => Math.ceil(window.ykN1.diff(window.ykN1.today(), exam) / 7), sessions[2].date);
  ok(await has('Week 1 of ' + weeks2), 'replan: the path should now run to December 2027, week 1 of ' + weeks2);
  /* day 2, opened early, keeps only what was done on it (its reading and listening): the new plan moves the rest on,
     so it is complete and stamped with day 1 and the week test */
  ok((await page.locator('[aria-label="3 days stamped"]').count()) === 1, 'replan: the days done should keep their stamps, and day ' + B.dow + ' keep only its reading and listening');
  ok((await page.locator(`a[aria-label="Day ${B.dow} of week 1, done. Open it again"]`).count()) === 1, 'replan: day ' + B.dow + ' should be stamped with what was done on it');
  ok((await page.locator('a[aria-label="Day 1 of week 1, done. Open it again"]').count()) === 1, 'replan: day 1 should stay stamped');
  await click('button[aria-label="Level N1, open the menu"]', 500);
  await click('button:has-text("Change the plan")', 700);
  ok(await has('Each week: 6 study days') && await has('2027年12月5日') && (await page.locator('button[aria-pressed="true"]:has-text("30分")').count()) === 1, 'replan: the goal screen should open on the plan as it now is');
  await click('button[aria-label^="Back to the week path"]', 700);
  await at('45-main-kept');
  ok(await has('Week 1 of ' + weeks2), 'replan: going back should keep the plan');
  const clipsPlayed = await played();

  // ---------- a week test that fills its week, on a page of its own: the six study days of week 1 done, every answer
  // right. Main then opens on that full week for its celebration (M8), so the result's button says とじる Close, not
  // "On to week 2" ----------
  const full = await page.evaluate(([today, exam]) => {
    const N = window.ykN1;
    const plan = N.make({ start: today, exam, pace: 60 });
    plan.days.slice(0, 6).forEach((x) => { x.p = { g: 3, k: 1, r: 1, l: 1 }; });
    plan.open = 6;
    const answers = N.testFor(plan, 6, []).map((q) => {
      const keep = q.options.map((o, k) => ({ o, k: k + 1 })).filter((x) => x.o != null && x.o !== '');
      return keep.findIndex((x) => x.k === q.answer) + 1;
    });
    return { plan, answers, six: plan.days.slice(0, 6).every((x) => N.done(x)), weeks: Math.ceil(plan.days.length / 7) };
  }, [TODAY, EXAM]);
  ok(full.six && full.answers.length >= 6 && full.answers.every((a) => a > 0), 'full week: the plan should have its six study days done and a week test to answer');
  const enc = (o) => encodeURIComponent(JSON.stringify(o));
  const { page: wp, logs: wlogs } = await openBoard(browser, 'TShell.dc.html?screen=WeekTest&ykdate=' + TODAY + '&plan=' + enc(full.plan), fontsCss, (pg) => pg.clock.install({ time: new Date(TODAY + 'T10:00:00') }));
  const wtap = async (sel, wait = 300) => { await wp.locator(sel).first().click({ timeout: 5000 }); await wp.waitForTimeout(wait); };
  const wtext = async () => ((await wp.locator('#yk-stage').textContent()) || '').replace(/\s+/g, ' ');
  const wat = async (name) => {
    /* once the stamps have been pressed in */
    await wp.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity), null, { timeout: 4000 }).catch(() => {});
    const info = await inspect(wp);
    await wp.screenshot({ path: path.join(out, 'e2e-n1-' + name + '.png') });
    const bad = info.errors.length || info.issues.length || info.unresolved;
    console.log(`${name}: root=${info.rootH}` + (bad ? ' PROBLEMS ' + JSON.stringify({ e: info.errors, i: info.issues, u: info.unresolved }) : '') + (info.pad.length ? ' PAD WARNING ' + JSON.stringify(info.pad) : ''));
    pads += info.pad.length;
    ok(!bad, name + ': layout or runtime problems');
  };
  /* every study day of the week done: no 未習 note, the intro's whole line (what was missed comes back first,
     journey-6) and the rule that mistakes go to the notebook */
  await wat('45b-weektest-full-intro');
  const wintro = await wtext();
  ok((await wp.locator('[data-yk-left]').count()) === 0 && wintro.includes("Week 1's kanji, words and grammar as the exam asks them, then a few questions from N2 to N4. Some come back, missed ones first.") && wintro.includes('Mistakes go to your notebook, each with its explanation.'), 'full week: the intro should say the missed questions come back first and that mistakes go to the notebook, with no 未習 note');
  await wtap('button:has-text("Start the test")', 600);
  for (let n = 0; n < full.answers.length; n++) {
    await wtap(`button[aria-pressed] >> nth=${full.answers[n] - 1}`, 200);
    await wtap(n === full.answers.length - 1 ? 'button:has-text("Finish")' : 'button:has-text("Next")', 300);
  }
  await wp.waitForTimeout(500);
  await wat('46-weektest-full');
  ok(((await wp.locator('h1').first().textContent()) || '').trim() === String(full.answers.length), 'full week: every answer should be right, ' + full.answers.length);
  ok((await wtext()).includes('Week 1: 7 of 7'), 'full week: the stamp card should show all seven days of week 1');
  const onward = ((await wp.locator('a[href="Main.dc.html"][data-press]').last().textContent()) || '').replace(/\s+/g, ' ').trim();
  ok(onward === 'とじる Close' && !(await wtext()).includes('On to week'), 'full week: the onward button should say とじる Close (Main opens on the full week), got "' + onward + '"');
  await wtap('a[href="Main.dc.html"][data-press] >> nth=-1', 900);
  await wat('47-main-week-full');
  ok((await wtext()).includes('Week 1 of ' + full.weeks) && (await wp.locator('[aria-label="7 days stamped"]').count()) === 1, 'full week: Main should open on week 1, its seven days stamped');
  ok((await wtext()).includes('一週間 済！'), 'full week: Yaoki should say 一週間 済！ for the week filled');
  await wp.close();

  const noisy = logs.concat(wlogs).filter((l) => !/Download the React DevTools/.test(l));
  console.log('clips started (ms): ' + JSON.stringify(clipsPlayed));
  if (!SOUND) ok(clipsPlayed.length === 0, 'no clip should start when sound is off');
  console.log('console problems: ' + JSON.stringify(noisy.slice(0, 10)));
  if (pads) console.log(`PAD WARNINGS: ${pads} (content in the bottom 34 px)`);
  console.log((SOUND ? 'with sound: ' : 'silent fallback: ') + (fails === 0 && noisy.length === 0 ? 'E2E PASS' : `E2E FAIL (${fails} failed checks, ${noisy.length} console problems)`));
  await browser.close();
})().catch((e) => { console.error('E2E CRASH', e); process.exit(1); });
