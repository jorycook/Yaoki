// Today, the page of a study day, for every day of every level (かな, N5 to N2): not begun, part-way and done, before and
// after the day's game. A long title, a long scene title and the finished day's card with its two buttons must all fit above
// the strip at the bottom that a phone keeps for its own bar (the last 34 px of 844): nothing on this page scrolls.
// usage: bash run-app.sh today-pages.js      (about ten seconds; SHOTS=1 keeps the tallest pages in check/out/today-*.png)
const path = require('path');
const { chromium } = require('playwright');
const BASE = 'http://localhost:' + (process.env.PORT || 8765) + '/';
const FOOT = 810;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const logs = [];
  page.on('pageerror', (e) => logs.push('pageerror: ' + String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text().slice(0, 200)); });
  await page.goto(BASE + 'index.html?yktest&screen=Goal');
  await page.waitForSelector('#yk-stage > .sc-host');
  await page.evaluate(() => document.fonts.ready);
  /* a page is measured where it comes to rest */
  await page.addStyleTag({ content: '*{animation:none !important;transition:none !important}' });
  await page.evaluate(() => {
    const stage = document.getElementById('yk-stage');
    window.__today = (level, id, prog, play) => {
      const C = window.ykCourse;
      C.setLevel(level);
      const st = Object.assign(C.fresh(), { started: true, level, plan: { start: '2026-12-01', exam: null, pace: 'steady' }, cur: id, screen: 'Today', done: prog ? { [id]: prog } : {}, play: play || {} });
      preact.render(null, stage);
      window.YK.mount('Today', { app: C.view(st), go() {}, save() {}, miss() {} }, stage);
    };
  });
  const rows = await page.evaluate(async () => {
    const C = window.ykCourse; const G = window.ykGame; const stage = document.getElementById('yk-stage');
    const drawn = () => new Promise((go) => setTimeout(go, 0));
    const out = [];
    for (const level of ['KANA', 'N5', 'N4', 'N3', 'N2']) {
      C.setLevel(level);
      for (const s of C.sessions().filter((x) => x.kind !== 'test')) {
        const all = { g: 3, k: 1, r: 1 };
        for (const [state, prog, play] of [['not begun', null], ['drilling', { g: 1 }], ['to the exam-style step', { g: 2 }], ['words next', { g: 3 }], ['listening or reading next', { g: 3, k: 1 }], ['done', all], ['done, its game played', all, { [G.dayKey(level, s.unit, s.day)]: { h: 1, n: 1 } }]]) {
          window.__today(level, s.id, prog, play);
          await drawn(); await drawn();
          const frame = stage.querySelector('.sc-host > div');
          const boxes = [...frame.children].map((e) => e.getBoundingClientRect()).filter((b) => b.height);
          const over = boxes.some((b, k) => k && b.top < boxes[k - 1].bottom - 0.5);
          out.push({ level, id: s.id, state, prog, low: Math.round(Math.max(...boxes.map((b) => b.bottom))), over, title: (C.day(s.id) || {}).title });
        }
      }
    }
    return out;
  });
  const days = new Set(rows.map((r) => r.id)).size;
  const bad = rows.filter((r) => r.low > FOOT || r.over);
  bad.slice(0, 20).forEach((r) => console.log(`  FAIL: ${r.id}, ${r.state}: ${r.over ? 'its cards lie over each other, ' : ''}it ends at ${r.low} of ${FOOT} px (${r.title})`));
  if (days < 276 || rows.length !== days * 7) { console.log('  FAIL: only ' + days + ' days, ' + rows.length + ' pages looked at'); bad.push(0); }
  logs.slice(0, 5).forEach((l) => { console.log('  FAIL: ' + l); bad.push(0); });
  if (process.env.SHOTS) for (const [i, r] of rows.filter((x) => x.state === 'done' || x.state === 'not begun').sort((a, b) => b.title.length - a.title.length).slice(0, 4).entries()) {
    await page.evaluate(([level, id, prog]) => window.__today(level, id, prog), [r.level, r.id, r.prog]);
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(__dirname, 'out', 'today-' + i + '.png') });
  }
  await browser.close();
  console.log(`${days} days, ${rows.length} pages`);
  console.log(bad.length ? `TODAY PAGES FAIL (${bad.length})` : 'TODAY PAGES PASS');
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error('CRASH', e.message.slice(0, 400)); process.exit(2); });
