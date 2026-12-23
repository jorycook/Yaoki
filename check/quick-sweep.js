// Every page of every study day from N5 to N2, quickly: the layout inspector on the teach pages, every option of the
// comparison, of each drill question, of the reading or the listening and of the scene's question, every word card, every
// writing pad, the results of the exam-style steps and the week tests (all wrong and all right, from their top and at
// their end), the week test's own page, and the notebook and its review with every question of the course. About 24,000
// pages. content-sweep.js goes through the app as a learner does, a page load for each state, and takes hours for a level;
// here each screen is shown on its own in one page per level, with the app's timers 40 times quicker.
// usage: bash run-app.sh quick-sweep.js     (about six minutes for the four levels at once; LEVEL=N5 or LEVEL=N5,N4 for
// some, PARTS=drill,skill for some of the parts below; pictures of the first pages with a problem in check/out/quick-*.png)
const path = require('path');
const { chromium } = require('playwright');
const { inspect, out } = require('./rt-check.js');

const BASE = 'http://localhost:' + (process.env.PORT || '8765') + '/';
const LEVELS = (process.env.LEVEL || 'N5,N4,N3,N2').split(',');
const ALL = ['teach', 'compare', 'drill', 'exam', 'scene', 'write', 'skill', 'test', 'review', 'notebook'];
const PARTS = process.env.PARTS ? process.env.PARTS.split(',') : ALL;

/* what runs in the page: each function brings a state up and answers '' or what went wrong on the way to it */
const inPage = (level) => {
  const C = window.ykCourse;
  C.needSound = () => {};
  C.setLevel(level);
  const stage = document.getElementById('yk-stage');
  const none = () => {};
  const wait = () => new Promise((go) => requestAnimationFrame(() => setTimeout(go, 0)));
  const settle = async () => { await wait(); await wait(); };
  /* a learner of this level on the day named */
  const view = (id, more) => {
    C.setLevel(level);
    return C.view({ ...C.fresh(), started: true, level, plan: { start: '2026-12-01', exam: null, pace: 'steady' }, cur: id, screen: 'Today', ...more });
  };
  const show = async (name, app, save) => {
    window.preact.render(null, stage);
    window.YK.mount(name, { app, go: none, save: save || none, miss: none, reviewed: none, menu: none }, stage);
    await settle();
  };
  const buttons = () => [...stage.querySelectorAll('button')];
  const choices = () => stage.querySelectorAll('button[aria-pressed]');
  const press = async (words) => {
    const on = [...stage.querySelectorAll('a,button')].filter((e) => words.test(e.textContent) && !e.disabled).pop();
    if (!on) return 'no button ' + words;
    on.click();
    await settle();
    return '';
  };
  const pick = async (k) => {
    const on = choices()[k];
    if (!on || on.disabled) return 'no choice ' + (k + 1);
    on.click();
    await settle();
    return '';
  };
  const everyItem = () => C.sessions().flatMap((s) => {
    if (s.kind === 'test') return C.unit(s.unit).test;
    const d = C.day(s.id);
    return [...d.grammar.drill, ...d.grammar.exam, d.scene.check, d.skill.item];
  });
  /* the longest wrong answer a question can leave in the notebook */
  const longestWrong = (it) => {
    const all = it.kind === 'star' ? it.tiles.filter((_, k) => k !== it.star) : it.options.map((o, k) => (it.short && it.short[k]) || C.plain(o)).filter((_, k) => k + 1 !== it.answer);
    return all.sort((a, b) => b.length - a.length)[0];
  };
  let result = null;

  window.__quick = {
    teach: async (id, tp) => { await show('Teach', view(id, { tp })); return ''; },
    compare: async (id, k) => { await show('Compare', view(id)); return pick(k); },
    /* one question of the drill on its own; a star question with its tiles in order (k 0) and backwards (k 1) */
    drill: async (id, i, k) => {
      const app = view(id);
      const it = app.day.grammar.drill[i];
      await show('Drill', { ...app, day: { ...app.day, grammar: { ...app.day.grammar, drill: [it] } } });
      if (it.kind === 'star') {
        const names = (k ? it.tiles.slice().reverse() : it.tiles).map((t) => C.plain(t));
        for (const t of names) { const on = buttons().find((b) => b.getAttribute('aria-label') === t); if (!on) return 'no tile ' + t; on.click(); await wait(); }
      } else { const say = await pick(k); if (say) return say; }
      return (await press(/こたえる/)) || (/つぎへ|おわる/.test(stage.textContent) ? '' : 'no way on');
    },
    /* the reading or the listening: as it comes (k -1), and each choice answered */
    skill: async (id, k) => {
      const app = view(id);
      const reading = app.day.skill.kind === 'reading';
      await show(reading ? 'Reading' : 'Listening', app);
      if (k < 0) return '';
      if (!reading) {
        /* without sound it plays for a stand-in time, read off the time of day: put the clock on past its end */
        const now = Date.now;
        stage.querySelector('button[aria-label="Play audio"]').click();
        Date.now = () => now() + 10000;
        for (let n = 0; n < 1500 && (!choices().length || choices()[0].disabled); n++) await wait();
        Date.now = now;
      }
      const say = await pick(k);
      if (say) return say;
      if (reading) return press(/こたえる/);
      for (let n = 0; n < 12; n++) await wait();
      return '';
    },
    scene: async (id) => { await show('Scene', view(id)); return ''; },
    word: pick,
    /* the scene's question: as it comes (k -1), and each choice */
    question: async (id, k) => {
      await show('Scene', view(id, { done: { [id]: { ks: 1, kw: 1 } } }));
      if (k < 0) return '';
      const on = buttons().find((b) => b.textContent.trim().startsWith(k + 1 + ' '));
      if (!on) return 'no choice ' + (k + 1);
      on.click();
      await settle();
      return '';
    },
    write: async (id) => { await show('Scene', view(id, { done: { [id]: { ks: 1 } } })); return ''; },
    /* a pad writes itself (__ykWriteAuto); its つぎへ comes once it is written */
    written: async () => {
      for (let n = 0; n < 900; n++) { if (buttons().some((b) => /^つぎへ/.test(b.textContent.trim()) && !b.disabled)) return ''; await wait(); }
      return 'the pad was never written';
    },
    /* on from a pad: true after the last one */
    turn: async () => { const last = /Next: the exam question/.test(stage.textContent); await press(/^つぎへ/); return last; },
    /* an exam-style step (set 'day') or a week test (set 'test') taken to its result, all right or all wrong */
    exam: async (id, set, right) => {
      result = null;
      const app = view(id, { set });
      const list = set === 'test' ? C.unit(app.session.unit).test : app.day.grammar.exam;
      await show('Exam', app, (x) => { if (x && x.result) result = x.result; });
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        const n = it.kind === 'star' ? it.bank.indexOf(it.star) + 1 : it.answer;
        const say = (await pick((right ? n : n === 1 ? 2 : 1) - 1)) || (await press(i === list.length - 1 ? /おわる/ : /つぎへ/));
        if (say) return 'question ' + (i + 1) + ': ' + say;
      }
      return /あなたの答え|本番 おわり|Week test done/.test(stage.textContent) ? '' : 'no result page';
    },
    week: async (id) => { if (!result) return 'the result was not saved'; await show('WeekTest', view(id, { tests: { [result.id]: result } })); return ''; },
    end: async () => { [...stage.querySelectorAll('*')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY)).forEach((e) => { e.scrollTop = 1e5; }); await wait(); return ''; },
    /* the review of one question of the course, asked, then answered with its first choice */
    review: async (n) => {
      const it = everyItem()[n];
      await show('Review', { ...view(C.sessions()[0].id), mistakes: [{ src: it.id, wrong: longestWrong(it), at: C.now(), step: 0, due: C.today(C.now()) }] });
      return choices().length ? '' : 'no choices';
    },
    notebook: async (from) => {
      const today = C.today(C.now());
      const mistakes = everyItem().slice(from, from + 100).map((it, k) => ({ src: it.id, wrong: longestWrong(it), at: C.now() - k * 1000, step: k % 3, due: k % 2 ? today : C.addDays(today, 3) }));
      await show('Notebook', view(C.sessions()[0].id, { mistakes }));
      return '';
    },
    pick,
  };
  return {
    items: everyItem().map((it) => it.id),
    days: C.sessions().filter((s) => s.kind !== 'test').map((s) => {
      const d = C.day(s.id);
      return { id: s.id, teach: d.grammar.points.length, compare: d.grammar.compare.check.options.length, drill: d.grammar.drill.map((it) => (it.kind === 'star' ? 2 : it.options.length)), words: d.scene.words.length, question: d.scene.check.options.length, skill: d.skill.item.options.length };
    }),
    tests: C.sessions().filter((s) => s.kind === 'test').map((s) => s.id),
  };
};

(async () => {
  /* nothing here moves, so there is no need to wait for a screen's 60 frames a second */
  const browser = await chromium.launch({ args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
  let problems = 0;
  const counts = {};
  await Promise.all(LEVELS.map(async (level) => {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    const logs = [];
    page.on('pageerror', (e) => logs.push(String(e).slice(0, 200)));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) logs.push(m.text().slice(0, 200)); });
    /* no sound: the listening runs on its stand-in time */
    await page.route('**/sound*.js', (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
    await page.addInitScript(() => {
      window.__ykWriteAuto = true; window.__ykWriteFast = true;
      const later = window.setTimeout; const every = window.setInterval;
      window.setTimeout = (f, ms, ...a) => later(f, (ms || 0) / 40, ...a);
      /* the clocks of the listening and the tests look at the time of day more often, and are not hurried */
      window.setInterval = (f, ms, ...a) => every(f, Math.max(4, (ms || 0) / 40), ...a);
    });
    await page.goto(BASE + 'index.html?yktest&screen=Goal');
    await page.waitForSelector('#yk-stage > .sc-host');
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({ content: '*{animation:none!important;transition:none!important}' });
    const { items, days, tests } = await page.evaluate(inPage, level);
    counts[level] = 0;
    const run = (what, ...args) => page.evaluate(([w, a]) => window.__quick[w](...a), [what, args]);
    const look = async (label, say) => {
      const r = await inspect(page);
      counts[level] += 1;
      if (!say && !r.errors.length && !r.issues.length && !r.unresolved && !logs.length) return;
      problems += 1;
      console.log(`PROBLEMS ${label}: ` + [say, ...r.errors, ...r.issues.slice(0, 3), r.unresolved ? r.unresolved + ' unresolved' : '', ...logs.slice(0, 2)].filter(Boolean).join(' | '));
      if (problems <= 12) await page.screenshot({ path: path.join(out, 'quick-' + label.replace(/[^a-z0-9]+/gi, '-') + '.png') });
      logs.length = 0;
    };
    const on = (part) => PARTS.includes(part);
    /* a result, and what is at the end of its list */
    const both = async (label, say) => { await look(label, say); await run('end'); await look(label + ', its end'); };

    for (const d of days) {
      if (on('teach')) for (let k = 0; k < d.teach; k++) await look(`${d.id} teach page ${k + 1}`, await run('teach', d.id, k));
      if (on('compare')) for (let k = 0; k < d.compare; k++) await look(`${d.id} comparison, choice ${k + 1}`, await run('compare', d.id, k));
      if (on('drill')) for (let i = 0; i < d.drill.length; i++) for (let k = 0; k < d.drill[i]; k++) await look(`${d.id} drill ${i + 1}, answer ${k + 1}`, await run('drill', d.id, i, k));
      if (on('exam')) for (const right of [false, true]) await both(`${d.id} exam-style result, all ${right ? 'right' : 'wrong'}`, await run('exam', d.id, 'day', right));
      if (on('scene')) {
        await look(`${d.id} scene`, await run('scene', d.id));
        for (let k = 0; k < d.words; k++) await look(`${d.id} scene, word ${k + 1}`, await run('word', k));
        for (let k = -1; k < d.question; k++) await look(`${d.id} scene's question${k < 0 ? '' : ', choice ' + (k + 1)}`, await run('question', d.id, k));
      }
      if (on('write')) {
        await run('write', d.id);
        for (let n = 1; n < 60; n++) { const say = await run('written'); await look(`${d.id} writing ${n}`, say); if (say || (await run('turn'))) break; }
      }
      if (on('skill')) for (let k = -1; k < d.skill; k++) await look(`${d.id} reading or listening${k < 0 ? '' : ', choice ' + (k + 1)}`, await run('skill', d.id, k));
    }
    if (on('test')) for (const id of tests) for (const right of [false, true]) {
      await both(`${id} result, all ${right ? 'right' : 'wrong'}`, await run('exam', id, 'test', right));
      await both(`${id} its own page after that`, await run('week', id));
    }
    if (on('review')) for (let n = 0; n < items.length; n++) {
      await look(`review of ${items[n]}, asked`, await run('review', n));
      await look(`review of ${items[n]}, answered`, await run('pick', 0));
    }
    if (on('notebook')) for (let n = 0; n < items.length; n += 100) await look(`${level} notebook from question ${n + 1}`, await run('notebook', n));
    console.log(`${level}: ${days.length} days and ${tests.length} week tests, ${counts[level]} pages looked at`);
  }));
  await browser.close();
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  console.log(problems || !total ? `QUICK SWEEP FAIL (${problems} of ${total} pages)` : `QUICK SWEEP PASS (${total} pages)`);
  process.exit(problems || !total ? 1 : 0);
})().catch((e) => { console.error(e); console.log('QUICK SWEEP FAIL'); process.exit(1); });
