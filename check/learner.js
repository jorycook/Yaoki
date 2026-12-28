// A learner of the main app, for the tests of the built app: what the app saves of one, and a page opened on it.
// const { doneDays, save, KEY, opener } = require('./learner.js');
const KEY = 'yaoki.v1:/';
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

// opener(browser, base, logs) -> open(day, state, options) and the taps and looks at a page; console errors go to logs
const opener = (browser, base, logs) => {
  /* the app opened at nine in the morning of a day, on a save (or none: a new phone); query: straight on a screen, as
     'yktest&screen=Drill&level=N5&cur=n5u01d1'; phone: with a finger instead of a mouse */
  const open = async (day, state, { query, phone } = {}) => {
    const page = await (await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 } }, phone ? { hasTouch: true, isMobile: true } : {}))).newPage();
    page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text().slice(0, 200)); });
    page.on('pageerror', (e) => logs.push('pageerror: ' + String(e).slice(0, 200)));
    await page.addInitScript(([d, k, s]) => {
      window.__ykNow = Date.parse(d + 'T09:00:00');
      if (s && !sessionStorage.getItem('seeded')) { localStorage.setItem(k, JSON.stringify(s)); sessionStorage.setItem('seeded', '1'); }
    }, [day, KEY, state || null]);
    await page.goto(base + (query ? 'index.html?' + query : ''));
    await ready(page);
    return page;
  };
  const ready = async (page) => {
    await page.waitForSelector('#yk-stage > .sc-host', { timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(450);
  };
  /* closed, and opened again */
  const again = async (page) => { await page.reload(); await ready(page); };
  const text = async (page) => ((await page.locator('#yk-stage').textContent()) || '').replace(/\s+/g, ' ');
  const tap = async (page, sel, wait = 450) => { await page.locator(sel).first().click({ timeout: 6000 }); await page.waitForTimeout(wait); };
  const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), KEY);
  /* two quick taps at the middle of a button, as a thumb that taps twice: only the first may count. The page is held up
     for half a second after the first, as on a slow phone, so the second waits its turn while the first one's screen comes */
  const tapTwice = async (page, sel) => {
    const b = await page.locator(sel).first().boundingBox();
    const x = b.x + b.width / 2; const y = b.y + b.height / 2;
    await page.evaluate(() => addEventListener('click', () => { const t = performance.now(); while (performance.now() - t < 500); }, { once: true }));
    await Promise.all([page.mouse.click(x, y), new Promise((go) => setTimeout(go, 110)).then(() => page.mouse.click(x, y))]);
    await page.waitForTimeout(600);
  };
  return { open, again, text, tap, saved, tapTwice };
};
module.exports = { KEY, DEC, doneDays, save, opener };
