// The review fixes of the N1 Reading and Listening screens, proved against the app build:
//   YK_LEVEL=N1 bash run-app.sh fix-skills-n1.js        (NOSOUND=1: the checks that need sound to come out are skipped)
//
// design-17  past its budget the reading clock turns yellow with +0:08, pulses once and says so once; the answer sheet
//            gives the time; the budget follows app.prefs.time (1.5 and 2 times; 0, no budget), CONTRACTS 1
// journey-18 the listening sheet's saved line is the flat line of every other screen, below the explanation
// perf-1     offline, a clip that is not on the phone: the notice with Retry instead of the silent stand-in, the replies
//            locked, nothing counted; back online, Retry plays it. Online, a clip that fails keeps the stand-in (CONTRACTS 6)
// engine-9   unlock() before has(); after a clip that cannot be decoded, the next one still plays
// a11y-4     one polite live region from the first render: the replies opening, the answer time, the verdict, the budget
// a11y-11    .yk-sel on the passage, the explanations and the script: a word there can be selected, a button cannot
// a11y-6     Japanese in the explanations is in lang="ja"; no English name inside lang="ja"
// design-3   the chosen answer pops when right and shakes when wrong; the right answer does not move (CONTRACTS 3)
// design-16  data-press on the 3D buttons only; pressed, they sink 3px and lose their shadow (CONTRACTS 2)
// review days (CONTRACTS 8a): every kind of item on a review day of a new plan, marked もう一度 · Again, saved to that
//            day, and the day done once its mixed review, its reading and its listening are
//
// What the shared files give (app.css's .yk-sel and [data-press] rules, sound.js's failed() and retry(), the Shell's
// app.prefs) is used when the build has it. When it does not yet, the test stands in for it as CONTRACTS.md words it,
// and says so on a "stand-in" line, so the screens' side is proved either way.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { openBoard, inspect, site, out } = require('./rt-check.js');
const { clips, course } = require('./level.js');

const SOUND = !process.env.NOSOUND;
const DATE = '2026-11-18';
const enc = (o) => encodeURIComponent(JSON.stringify(o));
const mmss = (sec) => Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
const secs = (t) => { const m = String(t).match(/(\d+):(\d\d)/); return m ? +m[1] * 60 + +m[2] : -1; };
const N = course(DATE);

/* the contract's app.css rules (CONTRACTS 2), added to a page whose build does not have them yet */
const CSS_SEL = '.yk-sel{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}';
const CSS_PRESS = '#yk-stage [data-press]:active{transform:translateY(3px)!important;box-shadow:none!important}';

/* the contract's sound.js calls (CONTRACTS 6): failed(key) is true once the clip's file could not be fetched, retry(key)
   forgets that. Only put on a ykSound that does not have them */
function soundStandIn() {
  const bad = new Set();
  const fetch0 = window.fetch;
  window.fetch = function (input) {
    const url = String((input && input.url) || input);
    const p = fetch0.apply(this, arguments);
    const m = url.match(/\/(audio\/[^?#]+\.mp3)/);
    if (m) p.then((r) => { if (!r.ok) bad.add(m[1]); }, () => bad.add(m[1]));
    return p;
  };
  const file = (key) => { const c = (window.__ykClips || {})[key]; return c && c.u ? String(c.u).replace(/[?#].*$/, '') : ''; };
  let snd;
  Object.defineProperty(window, 'ykSound', {
    configurable: true,
    get() { return snd; },
    set(v) {
      snd = v;
      if (v && typeof v.failed !== 'function') {
        window.__ykSoundStandIn = true;
        v.failed = (key) => bad.has(file(key));
        v.retry = (key) => { bad.delete(file(key)); };
      }
    },
  });
}

let browser;
let fontsCss;
let fails = 0;
const standIns = new Set();
const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } return !!cond; };
const note = (msg) => console.log('  note: ' + msg);
/* each part runs on its own: one that throws (an element that never came) is a failure, and the others still run */
async function section(name, fn) {
  try { await fn(); } catch (e) { ok(false, name + ': ' + String(e).split('\n')[0]); }
}

/* a screen of the app in test mode. o.clock: the page's clock, moved on by hand (page.clock); o.mute: no sound scripts */
async function open(q, o = {}) {
  const { page, logs } = await openBoard(browser, 'TShell.dc.html?' + q, fontsCss, async (pg) => {
    await pg.addInitScript(soundStandIn);
    if (o.clock) await pg.clock.install({ time: new Date(o.clock) });
    if (o.mute) await pg.route('**/sound*.js', (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
    if (o.prep) await o.prep(pg);
  });
  page.yk = { logs };
  page.setDefaultTimeout(6000);
  const css = await page.evaluate(([sel, press]) => {
    const probe = document.createElement('div');
    probe.className = 'yk-sel';
    document.body.appendChild(probe);
    const hasSel = getComputedStyle(probe).userSelect === 'text';
    probe.remove();
    let hasPress = false;
    for (const sh of document.styleSheets) {
      try { for (const r of sh.cssRules) if (String(r.selectorText || '').includes('[data-press]:active')) hasPress = true; } catch (e) { /* another origin */ }
    }
    const add = [];
    if (!hasSel) add.push(sel);
    if (!hasPress) add.push(press);
    if (add.length) { const st = document.createElement('style'); st.textContent = add.join('\n'); document.head.appendChild(st); }
    return { hasSel, hasPress };
  }, [CSS_SEL, CSS_PRESS]);
  if (!css.hasSel) standIns.add('app.css has no .yk-sel rule yet: the contract\'s rule was added to the page');
  if (!css.hasPress) standIns.add('app.css has no [data-press]:active rule yet: the contract\'s rule was added to the page');
  return page;
}
async function close(page) {
  if (await page.evaluate(() => !!window.__ykSoundStandIn)) standIns.add('sound.js has no failed()/retry() yet: they were stood in for from the page\'s fetches');
  const logs = page.yk.logs.filter((l) => !/Failed to load resource|net::ERR_INTERNET_DISCONNECTED|status of 404/.test(l));
  ok(!logs.length, 'console errors: ' + JSON.stringify(logs.slice(0, 4)));
  await page.close();
}

/* the inspector (rt-check.js) on the screen as it stands, and a screenshot to look at */
async function shot(page, name) {
  const info = await inspect(page);
  await page.screenshot({ path: path.join(out, 'fix-skills-' + name + '.png') });
  /* text its own box cuts off (sweep-n1.js's rule): a box that hides what overflows it and holds more than it shows,
     unless it cuts on purpose (a line clamp or an ellipsis, as the hidden live region does) */
  const cut = await page.evaluate(() => [...document.querySelectorAll('#yk-stage *')].filter((el) => {
    const cs = getComputedStyle(el);
    if (cs.overflowX !== 'hidden' && cs.overflowY !== 'hidden') return false;
    if (cs.webkitLineClamp !== 'none' || cs.textOverflow === 'ellipsis' || !el.textContent.trim()) return false;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.width >= 389 || el.closest('svg')) return false;
    return (cs.overflowY === 'hidden' && el.scrollHeight > el.clientHeight + 1) || (cs.overflowX === 'hidden' && el.scrollWidth > el.clientWidth + 1);
  }).map((el) => 'CUT ' + el.tagName.toLowerCase() + ' "' + el.textContent.trim().slice(0, 30) + '"'));
  info.issues.push(...cut);
  const bad = info.errors.length || info.issues.length || info.unresolved;
  console.log(`${name}: root=${info.rootH}` + (bad ? ' PROBLEMS ' + JSON.stringify({ e: info.errors, i: info.issues, u: info.unresolved }) : '') + (info.pad.length ? ' PAD ' + JSON.stringify(info.pad) : ''));
  ok(!bad, name + ': layout or runtime problems');
  ok(!info.pad.length, name + ': something runs into the bottom 34 px');
}

const stage = async (page) => ((await page.locator('#yk-stage').textContent()) || '').replace(/\s+/g, ' ');
const say = async (page) => {
  const r = page.locator('#yk-stage [role=status][aria-live=polite]');
  return (await r.count()) ? ((await r.first().textContent()) || '').replace(/\s+/g, ' ').trim() : '(no live region)';
};
const shell = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.ykShell.state(), (k, v) => (k === 'fx' ? undefined : v))));
const click = async (page, sel, wait = 350) => {
  try { await page.locator(sel).first().click({ timeout: 5000 }); } catch (e) { ok(false, 'could not tap ' + sel); }
  await page.waitForTimeout(wait);
};
const starts = async (page) => (await page.evaluate(() => window.__audio || [])).filter((a) => a.ev === 'start');
const near = (list, ms) => list.some((a) => Math.abs(a.d - ms) < 120);
/* the answers that can be chosen now */
const live = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((b) => b.getAttribute('aria-disabled') !== 'true').length, sel);

/* the live region: one, hidden, there from the first render (a11y-4, CONTRACTS 4) */
async function region(page, where) {
  const r = await page.evaluate(() => {
    const all = [...document.querySelectorAll('#yk-stage [role=status]')];
    const el = all[0];
    if (!el) return { n: 0 };
    const b = el.getBoundingClientRect();
    el.setAttribute('data-yk-first', '1');
    return { n: all.length, live: el.getAttribute('aria-live'), sr: el.classList.contains('yk-sr'), w: b.width, h: b.height, text: el.textContent.trim() };
  });
  ok(r.n === 1 && r.live === 'polite' && r.sr, `${where}: one polite live region (.yk-sr) expected from the first render, got ` + JSON.stringify(r));
  ok(r.w <= 1 && r.h <= 1, `${where}: the live region should be hidden (1 x 1), got ${r.w} x ${r.h}`);
  ok(r.text === '', `${where}: the live region should start empty, got "${r.text}"`);
}
/* the region a test marked at the first render is still the one that speaks */
const sameRegion = (page) => page.evaluate(() => !!document.querySelector('#yk-stage [role=status][data-yk-first="1"]'));

/* Japanese outside lang="ja", or an English name inside it (a11y-6). Names that mix the two are listed apart */
function langCheck(page) {
  return page.evaluate(() => {
    const KK = new RegExp('[' + String.fromCharCode(0x3040) + '-' + String.fromCharCode(0x30ff) + String.fromCharCode(0x3400) + '-' + String.fromCharCode(0x9fff) + ']');
    const root = document.querySelector('#yk-stage');
    const bad = [];
    const mixed = [];
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!KK.test(n.nodeValue)) continue;
      const l = n.parentElement.closest('[lang]');
      if (!l || l.getAttribute('lang') !== 'ja') bad.push('Japanese outside lang=ja: "' + n.nodeValue.trim().slice(0, 30) + '"');
    }
    for (const el of root.querySelectorAll('[aria-label]')) {
      const name = el.getAttribute('aria-label');
      const l = el.closest('[lang]');
      const ja = l && l.getAttribute('lang') === 'ja';
      if (ja && !KK.test(name)) bad.push('English name inside lang=ja: "' + name + '"');
      if (!ja && KK.test(name)) mixed.push(name.slice(0, 40));
    }
    return { bad, mixed };
  });
}

/* the explanation's runs: every Japanese run of the why texts sits in lang="ja", and the text reads as before */
async function selectable(page, where, boxSel, buttonSel) {
  const r = await page.evaluate(([boxSel, buttonSel]) => {
    const box = document.querySelector(boxSel);
    const btn = document.querySelector(buttonSel);
    return {
      cls: !!box && box.classList.contains('yk-sel'),
      box: box ? getComputedStyle(box).userSelect : '',
      callout: box ? getComputedStyle(box).webkitTouchCallout || '' : '',
      btn: btn ? getComputedStyle(btn).userSelect : '',
      inButtons: [...document.querySelectorAll('#yk-stage .yk-sel button, #yk-stage .yk-sel a, #yk-stage button.yk-sel, #yk-stage a.yk-sel')].length,
    };
  }, [boxSel, buttonSel]);
  ok(r.cls && r.box === 'text', `${where}: ${boxSel} should carry .yk-sel and be selectable, got ` + JSON.stringify(r));
  ok(r.btn === 'none', `${where}: a button should stay unselectable, got ${r.btn}`);
  ok(r.inButtons === 0, `${where}: .yk-sel must not hold or be a button or link`);
  /* a double tap on a word selects it; on a button it selects nothing */
  const pick = async (sel, dx, dy) => {
    await page.evaluate(() => window.getSelection().removeAllRanges());
    const b = (await page.locator(sel).count()) ? await page.locator(sel).first().boundingBox() : null;
    if (!b) return '(missing)';
    await page.mouse.dblclick(b.x + dx, b.y + dy);
    await page.waitForTimeout(150);
    return page.evaluate(() => window.getSelection().toString());
  };
  const word = await pick(boxSel, 60, 40);
  ok(word !== '(missing)' && word.trim().length > 0, `${where}: a double tap in ${boxSel} should select a word`);
  const none = await pick(buttonSel, 20, 20);
  ok(none.trim().length === 0, `${where}: a double tap on a button should select nothing, got "${none}"`);
  await page.evaluate(() => window.getSelection().removeAllRanges());
}

/* the pressed look of a 3D button: 3px down and no shadow while held (design-16) */
async function pressed(page, where, sel) {
  const el = page.locator(sel).first();
  const b = (await page.locator(sel).count()) ? await el.boundingBox() : null;
  if (!ok(b, `${where}: ${sel} is missing`)) return;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(80);
  const st = await el.evaluate((e) => ({ t: getComputedStyle(e).transform, s: getComputedStyle(e).boxShadow }));
  await page.mouse.move(2, 2);
  await page.mouse.up();
  ok(/matrix\(1, 0, 0, 1, 0, 3\)/.test(st.t) && st.s === 'none', `${where}: ${sel} held should sink 3px with no shadow, got ` + JSON.stringify(st));
}

/* the animation a chosen answer runs (design-3) */
const anim = async (page, sel) => ((await page.locator(sel).count()) ? page.locator(sel).first().evaluate((e) => getComputedStyle(e).animationName) : '(missing)');

/* without sound the stand-in runs on the page's clock: move it on until the answers open */
async function hear(page, sel, n) {
  for (let k = 0; k < 80; k++) {
    if ((await live(page, sel)) >= n) return true;
    await page.clock.fastForward(1500);
    await page.waitForTimeout(40);
  }
  return false;
}

(async () => {
  fontsCss = fs.readFileSync(path.join(site, 'fonts.css'), 'utf8');
  browser = await chromium.launch();
  const demo = N.demo();
  const d17 = N.view(demo, 17);
  const R17 = d17.reading.item;
  const L17 = d17.listening.item;
  const KEY17 = d17.listening.clips[0];

  // ---------- Reading: the clock past its budget, the verdict said, the answer moving, selection and the press ----------
  await section('reading: the clock, the verdict, the answer, selection, the press', async () => {
    const page = await open('screen=Reading&plan=demo&day=17&ykdate=' + DATE, { clock: DATE + 'T10:00:00' });
    await region(page, 'reading');
    const chip = page.locator('#yk-stage [role=img][aria-label^="Time "]');
    const look = () => chip.evaluate((el) => ({ t: el.textContent.replace(/\s+/g, ' ').trim(), bg: getComputedStyle(el).backgroundColor, ring: getComputedStyle(el).borderTopColor, anim: getComputedStyle(el).animationName, aria: el.getAttribute('aria-label'), w: Math.round(el.getBoundingClientRect().width) }));
    const at0 = await look();
    ok(at0.t === '0:00 / 1:30' && at0.bg === 'rgb(255, 255, 255)' && at0.anim === 'none', 'reading: the clock should start at 0:00 / 1:30 in white, got ' + JSON.stringify(at0));
    await shot(page, 'r-start');
    /* the page's clock runs on by itself too, so the seconds are read from the clock shown */
    await page.clock.fastForward(87000);
    await page.waitForTimeout(250);
    const at87 = await look();
    ok(secs(at87.t) >= 87 && secs(at87.t) <= 90 && at87.t.endsWith(' / 1:30') && at87.bg === 'rgb(255, 255, 255)', 'reading: up to 1:30 the clock is within its budget, got ' + JSON.stringify(at87));
    ok((await say(page)) === '', 'reading: nothing is said while within the budget');
    await page.clock.fastForward((98 - secs(at87.t)) * 1000);
    await page.waitForTimeout(250);
    const at98 = await look();
    const t98 = secs(at98.t);
    ok(t98 >= 98 && t98 <= 100 && at98.t === mmss(t98) + ' +' + mmss(t98 - 90), 'reading: past the budget the clock should read like 1:38 +0:08, got ' + at98.t);
    ok(at98.bg === 'rgb(255, 244, 214)' && at98.ring === 'rgb(242, 180, 58)', 'reading: past the budget the chip should turn yellow (#FFF4D6, #F2B43A ring), got ' + JSON.stringify(at98));
    ok(at98.anim === 'yk-pop', 'reading: the chip should pulse once as it passes the budget, got ' + at98.anim);
    ok(at98.w <= at0.w + 2, `reading: the chip should not grow past the budget (${at0.w} then ${at98.w} px)`);
    ok(at98.aria === `Time ${mmss(t98)}, ${mmss(t98 - 90)} over 1:30`, 'reading: the chip\'s name should give the time over, got ' + at98.aria);
    ok((await say(page)) === '1:30 is up, the time the exam allows.', 'reading: the budget passing should be said once, got ' + (await say(page)));
    await shot(page, 'r-over');
    await page.clock.fastForward(5000);
    await page.waitForTimeout(250);
    const later = await look();
    ok(secs(later.t) >= t98 + 5 && later.t.includes(' +') && (await say(page)) === '1:30 is up, the time the exam allows.', 'reading: the clock goes on counting over, and nothing more is said, got ' + later.t);
    // a11y-11: the passage can be selected, a button cannot
    await selectable(page, 'reading', '[data-yk-passage]', 'button[aria-pressed]');
    // a11y-6 before the answer
    const lang0 = await langCheck(page);
    ok(!lang0.bad.length && !lang0.mixed.length, 'reading: language marks: ' + JSON.stringify(lang0));
    // design-16: every option and Check are 3D buttons that sink when held
    ok((await page.locator('#yk-stage button[aria-pressed][data-press]').count()) === 4, 'reading: each option should carry data-press');
    ok((await page.locator('#yk-stage button:has-text("Check")[data-press]').count()) === 1, 'reading: Check should carry data-press');
    await pressed(page, 'reading', '#yk-stage button[aria-pressed] >> nth=1');
    // a wrong answer: the chosen row shakes, the right one stands still, the verdict and the time are given
    const wrongN = (R17.answer % 4) + 1;
    await click(page, `#yk-stage button[aria-pressed] >> nth=${wrongN - 1}`, 200);
    await pressed(page, 'reading', '#yk-stage button:has-text("Check")');
    await click(page, '#yk-stage button:has-text("Check")', 900);
    const tc = secs((await look()).t);
    const rows = '#yk-stage .yk-sel > div[style*="animation"]';
    ok((await page.locator(rows).count()) === 4, 'reading: the sheet should explain the four options');
    ok((await anim(page, `${rows} >> nth=${wrongN - 1}`)) === 'yk-m-shake', 'reading: the chosen wrong option\'s row should shake');
    ok((await anim(page, `${rows} >> nth=${R17.answer - 1}`)) === 'none', 'reading: the right option\'s row should not move');
    ok((await say(page)) === `ちがいます · 正解は ${R17.answer}. ${N.plain(R17.options[R17.answer - 1])}`, 'reading: the verdict should be said, got ' + (await say(page)));
    ok(await sameRegion(page), 'reading: the live region should be the one there from the first render');
    ok((await stage(page)).includes(`You took ${mmss(tc)}, ${mmss(tc - 90)} over the exam's 1:30.`), `reading: the sheet should give the time over the budget (${mmss(tc)})`);
    ok((await stage(page)).includes('Saved to your mistake notebook. Back tomorrow.'), 'reading: the saved line is missing');
    ok((await page.locator('#yk-stage a:has-text("Next")[data-press]').count()) === 1, 'reading: Next should carry data-press');
    await selectable(page, 'reading (checked)', '#yk-stage .yk-sel[style*="overflow-y: auto"]', '#yk-stage h1');
    const lang1 = await langCheck(page);
    ok(!lang1.bad.length && !lang1.mixed.length, 'reading (checked): language marks: ' + JSON.stringify(lang1));
    const ja = await page.locator('#yk-stage .yk-sel span[lang="ja"]').count();
    ok(ja >= 3, `reading (checked): the Japanese quoted in the explanations should be in lang="ja" (${ja} runs)`);
    const st = await shell(page);
    ok(st.plan.days[17].p.r === 1 && st.mistakes.some((m) => m.src === d17.reading.src), 'reading: the reading should be done and the mistake saved');
    await shot(page, 'r-wrong');
    await close(page);
  });
  await section('reading: a right answer', async () => {
    // a right answer: the chosen row pops, the time is within the budget
    const page = await open('screen=Reading&plan=demo&day=17&ykdate=' + DATE, { clock: DATE + 'T10:00:00' });
    await page.clock.fastForward(64000);
    await page.waitForTimeout(200);
    await click(page, `#yk-stage button[aria-pressed] >> nth=${R17.answer - 1}`, 200);
    await click(page, '#yk-stage button:has-text("Check")', 900);
    ok((await anim(page, `#yk-stage .yk-sel > div[style*="animation"] >> nth=${R17.answer - 1}`)) === 'yk-m-good', 'reading: the chosen right option\'s row should pop');
    ok((await say(page)) === 'せいかい Correct', 'reading: a right answer should be said, got ' + (await say(page)));
    ok(/You took 1:0\d, within the exam's 1:30\./.test(await stage(page)), 'reading: the sheet should say the time was within the budget');
    ok(!(await stage(page)).includes('Saved to your mistake notebook'), 'reading: nothing is saved on a right answer');
    await shot(page, 'r-right');
    await close(page);
  });

  // ---------- Reading: the clock setting, app.prefs.time (CONTRACTS 1) ----------
  await section('reading: the clock setting', async () => {
    const page = await open('screen=Reading&plan=demo&day=17&ykdate=' + DATE + '&prefs=' + enc({ time: 2 }), { clock: DATE + 'T10:00:00' });
    const viaShell = (await page.evaluate(() => (window.ykShell.state() || {}).prefs)) !== undefined;
    const chipText = () => page.locator('#yk-stage [role=img][aria-label^="Time "]').evaluate((el) => el.textContent.replace(/\s+/g, ' ').trim());
    if (viaShell) ok((await chipText()) === '0:00 / 3:00 2倍', 'reading: with &prefs={"time":2} the Shell\'s app.prefs should give 3:00 and 2倍, got ' + (await chipText()));
    else standIns.add('the Shell does not pass app.prefs yet: the clock setting was checked with Reading mounted on its own, app.prefs in its props');
    /* the screen on its own, with the props the Shell gives it and app.prefs set */
    const mount = (prefs, make, day) => page.evaluate(([prefs, make, day]) => {
      const N1 = window.ykN1;
      const plan = make ? N1.make(make) : N1.demo();
      plan.open = day;
      window.__saved = [];
      const el = document.getElementById('yk-stage');
      window.preact.render(null, el);
      window.YK.mount('Reading', { go: () => {}, app: { plan, prefs, mistakes: [] }, save: (p) => window.__saved.push(p), miss: () => {} }, el);
    }, [prefs, make, day]);
    const PLAN2 = { start: DATE, exam: '2027-12-05', pace: 30, set: DATE };
    /* time: the setting; budget: the seconds it gives (0, none); factor: as the chip shows it */
    const cases = [
      { prefs: { time: 1.5 }, make: null, day: 17, kind: 'short', budget: 135, factor: '1.5倍' },
      { prefs: { time: 2 }, make: PLAN2, day: 213, kind: 'mid', budget: 360, factor: '2倍' },
      { prefs: { time: 1 }, make: PLAN2, day: 215, kind: 'info', budget: 150, factor: '' },
      { prefs: { time: 1 }, make: PLAN2, day: 225, kind: 'pair', budget: 180, factor: '' },
      { prefs: { time: 0 }, make: null, day: 17, kind: 'short', budget: 0, factor: '' },
      { prefs: { time: 'fast' }, make: null, day: 17, kind: 'short', budget: 90, factor: '' },
    ];
    for (const c of cases) {
      const tag = `reading (time ${JSON.stringify(c.prefs.time)}, ${c.kind})`;
      const f = c.factor ? ' ' + c.factor : '';
      const tf = c.factor ? +c.factor.replace('倍', '') : 1;
      await mount(c.prefs, c.make, c.day);
      await page.waitForTimeout(300);
      const t0 = await chipText();
      ok(t0 === (c.budget ? '0:00 / ' + mmss(c.budget) + f : '0:00'), `${tag}: the clock should start at 0:00${c.budget ? ' / ' + mmss(c.budget) + f : ', with no budget'}, got "${t0}"`);
      if (c.prefs.time === 1.5) await shot(page, 'r-time-1.5');
      await page.clock.fastForward((c.budget ? c.budget + 1 : 700) * 1000);
      await page.waitForTimeout(250);
      const st = await page.locator('#yk-stage [role=img][aria-label^="Time "]').evaluate((el) => ({ t: el.textContent.replace(/\s+/g, ' ').trim(), bg: getComputedStyle(el).backgroundColor, aria: el.getAttribute('aria-label') }));
      const t = secs(st.t);
      const over = c.budget ? mmss(t) + ' +' + mmss(t - c.budget) + f : '9:59';
      ok(st.t === over && (!c.budget || (t > c.budget && t <= c.budget + 3)), `${tag}: past the budget the clock should read like "${over}", got "${st.t}"`);
      ok(st.bg === (c.budget ? 'rgb(255, 244, 214)' : 'rgb(255, 255, 255)'), `${tag}: the chip should be ${c.budget ? 'yellow past the budget' : 'white with no budget'}, got ${st.bg}`);
      const aria = 'Time ' + mmss(t) + (c.budget ? ', ' + mmss(t - c.budget) + ' over ' + mmss(c.budget) : '') + (c.factor ? `, at ${tf} times the exam's time` : '');
      ok(st.aria === aria, `${tag}: the chip's name should be "${aria}", got "${st.aria}"`);
      if (c.prefs.time === 2) await shot(page, 'r-time-2-mid-over');
      const item = N.view(c.make ? N.make(c.make) : demo, c.day).reading.item;
      await click(page, `#yk-stage button[aria-pressed] >> nth=${item.answer - 1}`, 200);
      await click(page, '#yk-stage button:has-text("Check")', 900);
      const tc = secs(await chipText());
      const line = await page.evaluate(() => {
        const svgs = [...document.querySelectorAll('#yk-stage svg circle[r="8"]')].map((el) => el.closest('div'));
        const row = svgs.find((d) => d && /You took/.test(d.textContent));
        return row ? { t: row.textContent.replace(/\s+/g, ' ').trim(), ja: [...row.querySelectorAll('[lang="ja"]')].map((x) => x.textContent) } : null;
      });
      const sheet = !c.budget ? `You took ${mmss(tc)}.` : `You took ${mmss(tc)}, ${mmss(tc - c.budget)} over ` + (c.factor ? `your ${mmss(c.budget)} (${c.factor}).` : `the exam's ${mmss(c.budget)}.`);
      ok(line && line.t === sheet, `${tag}: the sheet's time line should read "${sheet}", got ` + JSON.stringify(line));
      if (c.factor) ok(line && line.ja.join() === c.factor, `${tag}: the factor in the sheet should be in lang="ja"`);
      if (c.kind === 'pair' || c.kind === 'info') await shot(page, 'r-' + c.kind + '-checked');
    }
    await close(page);
  });

  // ---------- Listening, a quick-response item: the replies opening said, the answer moving, the saved line ----------
  await section('listening: a wrong reply', async () => {
    const page = await open('screen=Listening&plan=demo&day=17&ykdate=' + DATE, { clock: DATE + 'T10:00:00', mute: true });
    await region(page, 'listening');
    ok((await page.locator('#yk-stage button[aria-label^="Reply"][data-press]').count()) === 0, 'listening: replies that cannot be chosen yet should not look pressable');
    ok((await page.locator('#yk-stage button[aria-label="Play audio"][data-press]').count()) === 1, 'listening: the play button should carry data-press');
    ok((await page.locator('#yk-stage button:has-text("Replay")[data-press]').count()) === 0 && (await page.locator('#yk-stage button[aria-label^="Play slowly"][data-press]').count()) === 0, 'listening: the flat Replay and slow buttons should not carry data-press');
    ok(!(await stage(page)).includes('もう一度 · Again'), 'listening: a study day\'s item is not marked Again');
    await pressed(page, 'listening', '#yk-stage button[aria-label="Play audio"]');
    await page.evaluate(() => window.getSelection().removeAllRanges());
    ok((await say(page)) === '', 'listening: nothing is said before the play');
    await click(page, '#yk-stage button[aria-label="Play audio"]', 200);
    ok(await hear(page, '#yk-stage button[aria-label^="Reply"]', 3), 'listening: the replies should open after the stand-in');
    ok((await say(page)) === 'Choose 1, 2 or 3 now.', 'listening: the replies opening should be said, got ' + (await say(page)));
    ok((await page.locator('#yk-stage button[aria-label^="Reply"][data-press]').count()) === 3, 'listening: the open replies should carry data-press');
    await pressed(page, 'listening', '#yk-stage button[aria-label^="Reply"] >> nth=0');
    await shot(page, 'l-open');
    const wrongN = (L17.answer % 3) + 1;
    await click(page, `#yk-stage button[aria-label^="Reply"] >> nth=${wrongN - 1}`, 700);
    ok((await anim(page, `#yk-stage button[aria-label^="Reply ${wrongN}"]`)) === 'yk-m-shake', 'listening: the chosen wrong reply should shake');
    ok((await anim(page, `#yk-stage button[aria-label^="Reply ${L17.answer}"]`)) === 'none', 'listening: the right reply should not move');
    ok((await page.locator('#yk-stage button[aria-label^="Reply"][data-press]').count()) === 0, 'listening: answered replies should not carry data-press');
    ok((await say(page)) === `ちがいます · 正解は ${L17.answer}. ${N.plain(L17.replies[L17.answer - 1])}`, 'listening: the verdict should be said, got ' + (await say(page)));
    ok(await sameRegion(page), 'listening: the live region should be the one there from the first render');
    // journey-18: the flat saved line, below the explanation, and no bordered chip
    const saved = await page.evaluate(() => {
      const st = document.querySelector('#yk-stage');
      const line = [...st.querySelectorAll('div')].find((d) => d.textContent.trim() === 'Saved to your mistake notebook. Back tomorrow.');
      const box = st.querySelector('.yk-sel[style*="overflow-y: auto"]');
      const next = [...st.querySelectorAll('a')].find((a) => /Next/.test(a.textContent));
      if (!line || !box || !next) return { line: !!line, box: !!box, next: !!next };
      const cs = getComputedStyle(line);
      return { line: true, below: line.getBoundingClientRect().top >= box.getBoundingClientRect().bottom, above: line.getBoundingClientRect().bottom <= next.getBoundingClientRect().top, border: cs.borderTopWidth, bg: cs.backgroundColor, size: cs.fontSize, weight: cs.fontWeight };
    });
    ok(saved.line && saved.below && saved.above && saved.border === '0px' && saved.bg === 'rgba(0, 0, 0, 0)' && saved.size === '12px' && saved.weight === '700', 'listening: the saved line should be the flat 12px line below the explanation, got ' + JSON.stringify(saved));
    ok(!(await stage(page)).includes('ノートに保存'), 'listening: the bordered ノートに保存 chip should be gone');
    await selectable(page, 'listening (answered)', '#yk-stage .yk-sel[style*="overflow-y: auto"]', 'button[aria-label^="Reply"]');
    const lang = await langCheck(page);
    ok(!lang.bad.length && !lang.mixed.length, 'listening (answered): language marks: ' + JSON.stringify(lang));
    ok((await page.locator('#yk-stage .yk-sel span[lang="ja"]').count()) >= 2, 'listening (answered): the Japanese quoted in the notes should be in lang="ja"');
    const st = await shell(page);
    ok(st.plan.days[17].p.l === 1 && st.mistakes.some((m) => m.src === d17.listening.src), 'listening: the listening should be done and the mistake saved');
    await shot(page, 'l-wrong');
    await close(page);
  });
  await section('listening: a right reply', async () => {
    const page = await open('screen=Listening&plan=demo&day=17&ykdate=' + DATE, { clock: DATE + 'T10:00:00', mute: true });
    await click(page, '#yk-stage button[aria-label="Play audio"]', 200);
    await hear(page, '#yk-stage button[aria-label^="Reply"]', 3);
    await click(page, `#yk-stage button[aria-label^="Reply"] >> nth=${L17.answer - 1}`, 700);
    ok((await anim(page, `#yk-stage button[aria-label^="Reply ${L17.answer}"]`)) === 'yk-m-good', 'listening: the chosen right reply should pop');
    ok((await say(page)) === 'せいかい Correct', 'listening: a right answer should be said, got ' + (await say(page)));
    ok(!(await stage(page)).includes('Saved to your mistake notebook'), 'listening: nothing is saved on a right answer');
    await shot(page, 'l-right');
    await close(page);
  });

  // ---------- perf-1 and engine-9: a clip not on the phone, offline; a clip that cannot be decoded ----------
  if (!SOUND) note('NOSOUND: the offline notice and the decode checks need the sound scripts, skipped');
  else {
    await section('perf-1: offline, Retry', async () => {
      const page = await open('screen=Listening&plan=demo&day=17&ykdate=' + DATE);
      const before = await shell(page);
      /* engine-9: the screen opens the output inside the tap before it asks which clips can play */
      await page.evaluate(() => {
        const s = window.ykSound;
        window.__calls = [];
        for (const k of ['unlock', 'has']) { const f = s[k]; s[k] = function () { window.__calls.push(k); return f.apply(this, arguments); }; }
      });
      await page.context().setOffline(true);
      await click(page, '#yk-stage button[aria-label="Play audio"]', 100);
      const calls = await page.evaluate(() => window.__calls.slice(0, 3));
      ok(calls[0] === 'unlock', 'engine-9: unlock() should come before has(), got ' + JSON.stringify(calls));
      await page.waitForFunction(() => /This recording is not on the phone yet/.test(document.querySelector('#yk-stage').textContent), null, { timeout: 4000 }).catch(() => {});
      const t = await stage(page);
      ok(t.includes('音声を再生できません · This recording is not on the phone yet. Connect to the internet to hear it.'), 'perf-1: offline, the notice should say the recording is not on the phone');
      const retry = page.locator('#yk-stage button:has-text("Retry")');
      const rb = await retry.boundingBox().catch(() => null);
      ok(rb && rb.width >= 44 && rb.height >= 44, 'perf-1: a Retry button of at least 44 x 44 expected, got ' + JSON.stringify(rb));
      ok((await page.locator('#yk-stage button:has-text("Retry")[data-press]').count()) === 1, 'perf-1: Retry is a 3D button with data-press');
      ok((await say(page)).startsWith('音声を再生できません'), 'perf-1: the notice should be said, got ' + (await say(page)));
      await shot(page, 'l-offline');
      await page.waitForTimeout(3000);
      ok((await live(page, '#yk-stage button[aria-label^="Reply"]')) === 0, 'perf-1: the replies should stay locked, with no silent stand-in running');
      ok((await page.locator('#yk-stage button[aria-label="Play audio"]').evaluate((b) => getComputedStyle(b).backgroundColor)) === 'rgb(47, 79, 208)', 'perf-1: the play button should not look as if it plays');
      /* a tap on Play while still offline brings the notice straight back; so does Retry */
      await click(page, '#yk-stage button[aria-label="Play audio"]', 600);
      ok((await stage(page)).includes('This recording is not on the phone yet'), 'perf-1: Play again offline should show the notice again');
      await click(page, '#yk-stage button:has-text("Retry")', 1200);
      ok((await stage(page)).includes('This recording is not on the phone yet') && (await live(page, '#yk-stage button[aria-label^="Reply"]')) === 0, 'perf-1: Retry offline should try, fail and show the notice again');
      ok(!(await starts(page)).length, 'perf-1: nothing should have played offline');
      const mid = await shell(page);
      ok(!(mid.plan.days[17].p || {}).l && mid.mistakes.length === before.mistakes.length, 'perf-1: the attempt should not count');
      /* back online, Retry plays the clip, and the replies open after it */
      await page.context().setOffline(false);
      const t0 = Date.now();
      await click(page, '#yk-stage button:has-text("Retry")', 300);
      ok(!(await stage(page)).includes('This recording is not on the phone yet'), 'perf-1: Retry online should clear the notice');
      await page.waitForFunction(() => [...document.querySelectorAll('#yk-stage button[aria-label^="Reply"]')].filter((b) => b.getAttribute('aria-disabled') !== 'true').length === 3, null, { timeout: clips[KEY17] + 8000 }).catch(() => {});
      const took = Date.now() - t0;
      ok(near(await starts(page), clips[KEY17]), `perf-1: back online, Retry should play ${KEY17} (${clips[KEY17]} ms), got ` + JSON.stringify((await starts(page)).map((a) => a.d)));
      ok(took > clips[KEY17] - 600 && took < clips[KEY17] + 4000, `perf-1: the replies should open after the clip (${clips[KEY17]} ms), took ${took}`);
      await click(page, `#yk-stage button[aria-label^="Reply"] >> nth=${L17.answer - 1}`, 500);
      ok((await shell(page)).plan.days[17].p.l === 1, 'perf-1: the answer given online should count');
      await close(page);
    });
    await section('perf-1: a longer item partly stored', async () => {
      /* a longer item with its first part already on the phone and the rest not: the notice still comes, at once */
      const plan = N.make({ start: DATE, exam: '2027-12-05', pace: 30, set: DATE });
      plan.days.forEach((x) => { if (x.t === 0) { x.k = []; x.w = []; } });
      const e = N.view(plan, 213).listening;
      const page = await open('screen=Listening&ykdate=2027-06-19&day=213&plan=' + enc(plan));
      await page.evaluate((k) => window.ykSound.ready([k]), e.clips[0]);
      await page.waitForTimeout(1500);
      await page.context().setOffline(true);
      await click(page, '#yk-stage button[aria-label^="Play the audio"]', 100);
      await page.waitForFunction(() => /This recording is not on the phone yet/.test(document.querySelector('#yk-stage').textContent), null, { timeout: 4000 }).catch(() => {});
      ok((await stage(page)).includes('This recording is not on the phone yet'), `perf-1: offline, ${e.src} with ${e.clips.slice(1).join(' and ')} not stored should show the notice`);
      ok((await live(page, '#yk-stage button[aria-label^="Option "]')) === 0, 'perf-1: the four options should stay locked');
      await shot(page, 'l-offline-bank');
      await page.context().setOffline(false);
      await close(page);
    });
    await section('perf-1: online, the stand-in', async () => {
      /* online, a clip that cannot be fetched keeps the stand-in, with no notice */
      const page = await open('screen=Listening&plan=demo&day=17&ykdate=' + DATE, { prep: (pg) => pg.route('**/audio/' + KEY17 + '.mp3*', (r) => r.fulfill({ status: 404, body: '' })) });
      const t0 = Date.now();
      await click(page, '#yk-stage button[aria-label="Play audio"]', 300);
      let seen = false;
      for (let k = 0; k < 120 && (await live(page, '#yk-stage button[aria-label^="Reply"]')) < 3; k++) {
        if ((await stage(page)).includes('not on the phone')) seen = true;
        await page.waitForTimeout(200);
      }
      const took = Date.now() - t0;
      ok(!seen, 'perf-1: online, a clip that fails should not bring the offline notice');
      ok((await live(page, '#yk-stage button[aria-label^="Reply"]')) === 3 && took > clips[KEY17] - 1500 && took < clips[KEY17] + 4000, `perf-1: online, the stand-in should run as before (about ${clips[KEY17]} ms), took ${took}`);
      await close(page);
    });
    await section('engine-9: after a clip that cannot be decoded', async () => {
      /* engine-9: a clip that cannot be decoded does not silence the next */
      const page = await open('screen=Listening&plan=demo&day=17&ykdate=' + DATE, { prep: (pg) => pg.route('**/audio/' + KEY17 + '.mp3*', (r) => r.fulfill({ contentType: 'audio/mpeg', body: Buffer.from('A'.repeat(4000)) })) });
      await click(page, '#yk-stage button[aria-label="Play audio"]', 2000);
      ok(!(await starts(page)).length, 'engine-9: the clip that cannot be decoded should not start');
      await click(page, '#yk-stage button[aria-label^="Play slowly"]', 2500);
      ok(near(await starts(page), clips[KEY17 + '.slow']), `engine-9: after it, the slow take (${clips[KEY17 + '.slow']} ms) should still play, got ` + JSON.stringify((await starts(page)).map((a) => a.d)));
      await close(page);
    });
  }

  // ---------- review days: every kind of reading and listening item, served again (CONTRACTS 8a) ----------
  await section('review days', async () => {
    const plan = N.make({ start: DATE, exam: '2027-12-05', pace: 30, set: DATE });
    /* the study days' kanji and words are left out, to keep the address short; the review days are as made */
    plan.days.forEach((x) => { if (x.t === 0) { x.k = []; x.w = []; } });
    const kinds = { 212: ['short', 'quick'], 213: ['mid', 'task'], 215: ['info', 'point'], 218: [null, 'gist'], 225: ['pair', null] };
    for (const i of Object.keys(kinds).map(Number)) {
      const v = N.view(plan, i);
      ok(v.kind === 'review' && v.reading && v.listening && v.reading.again && v.listening.again, `review day ${i}: a review day with a reading and a listening item served again expected`);
      const [rk, lk] = kinds[i];
      if (rk) {
        ok(v.reading.kind === rk, `review day ${i}: a ${rk} reading expected, got ${v.reading.kind}`);
        const page = await open(`screen=Reading&ykdate=${v.d}&day=${i}&plan=` + enc(plan));
        const h1 = ((await page.locator('#yk-stage h1').first().textContent()) || '').trim();
        ok(h1 === N.plain(v.reading.item.ask), `review day ${i} (${rk}): the reading should ask "${N.plain(v.reading.item.ask)}", got "${h1}"`);
        ok((await stage(page)).includes('もう一度 · Again'), `review day ${i} (${rk}): the reading should be marked もう一度 · Again`);
        if (rk === 'pair') ok((await page.locator('#yk-stage [data-yk-passage] span[lang="en"][aria-label^="Text "]').count()) === 2, 'review day: the pair\'s A and B labels should be named in English');
        await shot(page, `rv-${i}-${rk}`);
        await click(page, `#yk-stage button[aria-pressed] >> nth=${(v.reading.item.answer % 4)}`, 200);
        await click(page, '#yk-stage button:has-text("Check")', 900);
        await shot(page, `rv-${i}-${rk}-wrong`);
        const lang = await langCheck(page);
        ok(!lang.bad.length && !lang.mixed.length, `review day ${i} (${rk}): language marks: ` + JSON.stringify(lang));
        ok((await shell(page)).plan.days[i].p.r === 1, `review day ${i} (${rk}): the reading should be saved to the review day`);
        await close(page);
      }
      if (lk) {
        ok(v.listening.kind === lk, `review day ${i}: a ${lk} listening item expected, got ${v.listening.kind}`);
        const page = await open(`screen=Listening&ykdate=${v.d}&day=${i}&plan=` + enc(plan), { clock: v.d + 'T10:00:00', mute: true });
        const h1 = ((await page.locator('#yk-stage h1').first().textContent()) || '').trim();
        ok(h1 === (lk === 'quick' ? 'いちばんいい返事は？' : N.plain(v.listening.item.ask)), `review day ${i} (${lk}): the listening should ask its question, got "${h1}"`);
        ok((await stage(page)).includes('もう一度 · Again'), `review day ${i} (${lk}): the listening should be marked もう一度 · Again`);
        await shot(page, `rv-${i}-${lk}`);
        const sel = lk === 'quick' ? '#yk-stage button[aria-label^="Reply"]' : '#yk-stage button[aria-label^="Option "]';
        const n = lk === 'quick' ? 3 : 4;
        await click(page, lk === 'quick' ? '#yk-stage button[aria-label="Play audio"]' : '#yk-stage button[aria-label^="Play the audio"]', 200);
        ok(await hear(page, sel, n), `review day ${i} (${lk}): the answers should open after the audio`);
        if (lk !== 'quick') ok((await say(page)) === `Answer now: ${Math.max(4, Math.min(15, +v.listening.item.wait || 8))} seconds. Choose 1 to 4.`, `review day ${i} (${lk}): the answer time should be said, got ` + (await say(page)));
        await shot(page, `rv-${i}-${lk}-open`);
        await click(page, `${sel} >> nth=${v.listening.item.answer % n}`, 700);
        await shot(page, `rv-${i}-${lk}-wrong`);
        ok((await stage(page)).includes('Saved to your mistake notebook. Back tomorrow.'), `review day ${i} (${lk}): the saved line is missing`);
        const lang = await langCheck(page);
        ok(!lang.bad.length, `review day ${i} (${lk}): language marks: ` + JSON.stringify(lang.bad));
        if (lang.mixed.length) note(`review day ${i} (${lk}): names that mix English and Japanese (the options' aria-label, kept for the click-throughs): ${lang.mixed.length}`);
        ok((await shell(page)).plan.days[i].p.l === 1, `review day ${i} (${lk}): the listening should be saved to the review day`);
        await close(page);
      }
    }
    /* the day is done once its mixed review, its reading and its listening are */
    const day = 212;
    plan.days[day].p = { v: 1 };
    const done = (pl) => N.done(pl.days[day]);
    ok(!done(plan), 'review day 212: with only the mixed review done, the day should not be done');
    const v = N.view(plan, day);
    let page = await open(`screen=Reading&ykdate=${v.d}&day=${day}&plan=` + enc(plan));
    await click(page, `#yk-stage button[aria-pressed] >> nth=${v.reading.item.answer - 1}`, 200);
    await click(page, '#yk-stage button:has-text("Check")', 900);
    await click(page, '#yk-stage a:has-text("Next")', 900);
    const after1 = (await shell(page)).plan;
    ok(after1.days[day].p.r === 1 && !done(after1), 'review day 212: with the reading done too, the day still waits for its listening');
    await close(page);
    page = await open(`screen=Listening&ykdate=${v.d}&day=${day}&plan=` + enc(after1), { clock: v.d + 'T10:00:00', mute: true });
    await click(page, '#yk-stage button[aria-label="Play audio"]', 200);
    await hear(page, '#yk-stage button[aria-label^="Reply"]', 3);
    await click(page, `#yk-stage button[aria-label^="Reply"] >> nth=${v.listening.item.answer - 1}`, 700);
    await click(page, '#yk-stage a:has-text("Next")', 900);
    const after2 = (await shell(page)).plan;
    ok(after2.days[day].p.l === 1 && done(after2), 'review day 212: with the mixed review, the reading and the listening done, the day should be done (stamped)');
    ok(await page.evaluate((d) => window.ykN1.done(window.ykShell.state().plan.days[d]), day), 'review day 212: the app should count the day done');
    await close(page);
  });

  for (const s of standIns) console.log('stand-in: ' + s);
  await browser.close();
  console.log(fails ? `FIX SKILLS FAIL (${fails})` : 'FIX SKILLS PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
