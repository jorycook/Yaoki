// The review fixes in the grammar screens (Teach, Compare, Drill, Star, Exam) in the N1 app build, each proved:
//   1. journey-3: the ★ question is graded on the ★ tile. The right ★ tile with the order around it off is せいかい, with a
//      line saying what comes first, and nothing goes to the notebook; a wrong ★ tile goes to the notebook under its name.
//   2. journey-13: the drills keep their place in the day's progress (p.gn: the drill on screen; p.gd: the options picked,
//      a digit each). Leaving and coming back opens where the learner was: the sheet of a drill answered, the next drill
//      once it is up, the last sheet before the ★; a plan with the place in it opens there (a reload); after the ★ (g 2)
//      the drills open afresh.
//   3. content-8: Compare's quick-check buttons size to their labels and hold up to 8 characters (u2l2) inside the row.
//   4. design-3: the answer feedback (CONTRACTS 3) in Drill, Compare and Star: the chosen option pops (right) or shakes
//      (wrong), the right one shown at once, the gap filled with the right option once checked (both gaps of a pair),
//      and Star's tiles glide to their place and back (none with reduced motion).
//   5. design-6: Exam's result counts its score up (slowed here), the score itself in the heading's name from the start, a
//      tap finishes it and it lands with a pop; with reduced motion it is there at once.
//   6. design-11: Teach plays its examples with ykSound.tap.
//   7. a11y-10: Exam's clock is 150 s times app.prefs.time (1.5: 3:45 with 1.5倍, 2: 5:00 with 2倍); 0 counts the time
//      used (経過) and never ends the step; the time-up still comes with a clock, and a warning is announced once at 30 s.
//   8. a11y-4: one live region (role=status) in each question screen from its first render, saying the verdict, "Drill 2
//      of 3", "Question 2 of 3", the 30-second warning, the hint, the note and the result.
//   9. a11y-2: Drill's underlined clue has 下線部： and （下線ここまで） around it, inside its lang="ja" run, once checked.
//  10. a11y-6: in every state shown, no Japanese outside a lang="ja" run and no English name inside one.
//  11. design-16: data-press on the 3D buttons; Drill's chosen option pressed in (translateY(3px)) as Exam's is.
//  12. design-21: no text under 11 px in the five screens; the explanatory lines at 13 px.
// The inspector is clean in every state (screenshots in check/out/fg-*.png) and the console stays clean. Before the
// shared shell passes app.prefs (wpi), a shim gives the Exam screen the &prefs= of its address.
// usage: YK_LEVEL=N1 bash run-app.sh fix-grammar-n1.js      Prints FIX GRAMMAR PASS.
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const { openBoard, inspect, out } = require('./rt-check.js');
const { course } = require('./level.js');

const TODAY = '2026-11-18';
const N = course(TODAY);
const enc = (o) => encodeURIComponent(JSON.stringify(o));
const other = (answer, of = 4) => (answer % of) + 1;
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails += 1; console.log('  FAIL: ' + msg); } return !!cond; };
const J = (x) => JSON.stringify(x);

/* the sample plan (day 17 open, lesson u3l4), with the lesson's first step done, and with another lesson on that day */
const DAY = 17;
const demo = N.demo();
const copy = (p) => JSON.parse(JSON.stringify(p));
const withP = (p, prog) => { const q = copy(p); q.days[DAY].p = prog; q.open = DAY; return q; };
const withLesson = (id) => { const q = copy(demo); q.days[DAY].g = N.lessons.findIndex((l) => l.id === id); q.days[DAY].p = {}; q.open = DAY; return q; };
const LI = demo.days[DAY].g;
const L = N.lessons[LI];
const url = (screen, plan, extra = '') => `TShell.dc.html?screen=${screen}&ykdate=${TODAY}&plan=${enc(plan)}${extra}`;

/* the app's state in a test (Shell: window.ykShell), the screen's live region, its text */
const state = (page) => page.evaluate(() => (window.ykShell ? JSON.parse(JSON.stringify(window.ykShell.state())) : null));
const dayP = async (page) => { const s = await state(page); return (s && s.plan && s.plan.days[DAY].p) || {}; };
const live = (page, screen) => page.evaluate((sc) => {
  const all = document.querySelectorAll('[data-sc-name="' + sc + '"] [role="status"][aria-live="polite"]');
  return all.length === 1 ? all[0].textContent.replace(/\s+/g, ' ').trim() : 'regions: ' + all.length;
}, screen);
const text = (page, screen) => page.evaluate((sc) => { const h = document.querySelector('[data-sc-name="' + sc + '"]'); return h ? h.innerText.replace(/\s+/g, ' ') : ''; }, screen);
const anim = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.style.animationName || (e.style.animation || '').split(' ')[0] : 'missing'; }, sel);

/* a11y-6, design-21 and the inspector, for the screen on show */
const audit = (page, screen) => page.evaluate((sc) => {
  const host = document.querySelector('[data-sc-name="' + sc + '"]');
  const res = { ja: [], en: [], small: [] };
  if (!host) { res.ja.push('no screen ' + sc); return res; }
  const JA = /[぀-ヿ㐀-䶿一-鿿]/;
  const langOf = (el) => { const l = el.closest('[lang]'); return l ? l.getAttribute('lang') : 'en'; };
  const walk = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = n.nodeValue.trim();
    const el = n.parentElement;
    if (!t || el.closest('svg, [aria-hidden="true"]')) continue;
    if (JA.test(t) && langOf(el) !== 'ja') res.ja.push(t.slice(0, 24));
    if (!el.closest('rt, .yk-sr') && parseFloat(getComputedStyle(el).fontSize) < 11) res.small.push(t.slice(0, 16) + ' ' + getComputedStyle(el).fontSize);
  }
  for (const el of host.querySelectorAll('[aria-label]')) {
    const a = el.getAttribute('aria-label');
    if (JA.test(a) && langOf(el) !== 'ja') res.ja.push('name: ' + a.slice(0, 24));
    if (!JA.test(a) && /[A-Za-z]/.test(a) && langOf(el) === 'ja') res.en.push('name: ' + a.slice(0, 24));
  }
  return res;
}, screen);
const look = async (page, logs, screen, name) => {
  const info = await inspect(page);
  await page.screenshot({ path: path.join(out, 'fg-' + name + '.png') });
  ok(!info.errors.length && !info.issues.length && !info.unresolved, name + ': inspector ' + J({ e: info.errors, i: info.issues, u: info.unresolved }));
  if (info.pad.length) console.log('  PAD WARNING ' + name + ' ' + J(info.pad));
  const a = await audit(page, screen);
  ok(!a.ja.length, name + ': Japanese outside lang="ja" ' + J(a.ja));
  ok(!a.en.length, name + ': English names inside lang="ja" ' + J(a.en));
  ok(!a.small.length, name + ': text under 11px ' + J(a.small));
  ok(!logs.length, name + ': console ' + J(logs.splice(0)));
};
const click = async (page, sel, wait = 400) => { await page.locator(sel).first().click({ timeout: 5000 }); await page.waitForTimeout(wait); };

/* the time setting, given to the Exam screen when the shell does not pass app.prefs yet (before wpi is merged) */
const prefsShim = (prefs) => (page) => page.addInitScript((P) => {
  let real;
  Object.defineProperty(window, 'YK', {
    configurable: true,
    get() { return real; },
    set(v) {
      const define = v.define;
      v.define = function (name, src, make) {
        if (name !== 'Exam') return define.call(this, name, src, make);
        return define.call(this, name, src, (DCLogic) => {
          const Logic = make(DCLogic);
          return class extends Logic {
            get props() { return this.__p; }
            set props(p) { this.__p = p && p.app && !p.app.prefs ? Object.assign({}, p, { app: Object.assign({}, p.app, { prefs: P }) }) : p; }
          };
        });
      };
      real = v;
    },
  });
}, prefs);

(async () => {
  const browser = await chromium.launch();
  const REDUCE = (page) => page.emulateMedia({ reducedMotion: 'reduce' });

  // ---------- 1. Star: graded on the ★ tile (journey-3), the glide (design-3), names and announcements ----------
  {
    const st = L.grammar.star;
    const S = st.star;
    /* the order with the ★ tile in place and two others swapped, and one with another tile on the ★ */
    const others = [0, 1, 2, 3].filter((k) => k !== S);
    const offOrder = [0, 1, 2, 3];
    [offOrder[others[0]], offOrder[others[1]]] = [offOrder[others[1]], offOrder[others[0]]];
    const wrongOrder = [0, 1, 2, 3];
    [wrongOrder[S], wrongOrder[others[0]]] = [wrongOrder[others[0]], wrongOrder[S]];
    const plain = st.tiles.map((t) => N.plain(t));
    const k0 = offOrder.findIndex((t, k) => t !== k);
    const line = 'The ★ is right. The order around it: ' + plain[k0] + ' comes before ' + plain[offOrder[k0]] + '.';

    const { page, logs } = await openBoard(browser, url('Star', demo), '');
    ok((await live(page, 'Star')) === '', 'star: one live region, empty, from the first render, got ' + (await live(page, 'Star')));
    ok((await page.locator('[role="img"][aria-label="Empty star slot"][lang="en"]').count()) === 1, 'star: the empty ★ slot is named in English, marked lang="en"');
    ok((await page.locator('button[data-bank][data-press]').count()) === 4, 'star: the bank tiles have data-press');
    await click(page, 'button:has-text("Show a hint")', 300);
    ok((await live(page, 'Star')).includes('Hint: ' + st.hint.slice(0, 20)), 'star: the hint is read out by the live region, got ' + (await live(page, 'Star')));
    /* placed tiles glide: a transform animation runs on the slot just filled */
    await page.locator('button[data-bank="' + offOrder[0] + '"]').click();
    const glide = await page.evaluate(() => { const b = document.querySelector('[data-slot="0"]'); return b ? b.getAnimations().filter((a) => a.playState === 'running').map((a) => a.effect.getKeyframes().map((f) => f.transform).join(' > ')) : null; });
    ok(glide && glide.length === 1 && /translate/.test(glide[0]), 'star: a placed tile should glide into its blank, got ' + J(glide));
    await page.waitForTimeout(300);
    /* and glides back to the bank when taken back */
    await page.locator('[data-slot="0"]').click();
    const back = await page.evaluate((t) => { const b = document.querySelector('[data-bank="' + t + '"]'); return b ? b.getAnimations().filter((a) => a.playState === 'running').length : -1; }, offOrder[0]);
    ok(back === 1, 'star: a tile taken back should glide to the bank, got ' + back);
    await page.waitForTimeout(300);
    for (const t of offOrder) { await page.locator('button[data-bank="' + t + '"]').click(); await page.waitForTimeout(250); }
    ok((await page.locator('role=button[name="On the star: ' + plain[S] + ' · tap to take it back"]').count()) === 1, 'star: the ★ slot is named from its words, with the English hidden around them');
    ok((await page.locator('button[data-slot][aria-label]').count()) === 0, 'star: no slot has a mixed-language aria-label');
    await look(page, logs, 'Star', 'star-full');
    await click(page, 'button:has-text("Check")', 650);
    const t1 = await text(page, 'Star');
    ok(t1.includes('せいかい') && t1.includes(line), 'star: the right ★ tile with the order off should be せいかい with "' + line + '", got ' + t1.slice(-400));
    ok(!t1.includes('Saved to your mistake notebook'), 'star: nothing should be saved when only the order was off');
    const s1 = await state(page);
    ok(!s1.mistakes.some((m) => m.src === 'g.' + L.id + '.s'), 'star: no notebook entry when the ★ tile is right, got ' + J(s1.mistakes));
    ok(s1.plan.days[DAY].p.g === 2, 'star: the ★ question saves g 2');
    ok((await live(page, 'Star')) === 'せいかい · Correct. ' + line, 'star: the verdict is announced, got ' + (await live(page, 'Star')));
    ok((await anim(page, '[data-slot="' + S + '"]')) === 'yk-m-good', 'star: the ★ tile pops when right');
    ok((await page.locator('role=button[name="On the star: ' + plain[S] + ' · right place"]').count()) === 1, 'star: the ★ slot says it is in the right place');
    await look(page, logs, 'Star', 'star-orderoff');
    await page.close();

    const w = await openBoard(browser, url('Star', demo), '');
    for (const t of wrongOrder) { await w.page.locator('button[data-bank="' + t + '"]').click(); await w.page.waitForTimeout(250); }
    await click(w.page, 'button:has-text("Check")', 650);
    const t2 = await text(w.page, 'Star');
    ok(t2.includes('おしい') && t2.includes('Saved to your mistake notebook'), 'star: a wrong ★ tile is おしい and saved');
    const s2 = await state(w.page);
    const m = s2.mistakes.find((x) => x.src === 'g.' + L.id + '.s');
    ok(m && m.wrong === plain[wrongOrder[S]], 'star: the notebook names the tile put on the ★, got ' + J(m));
    ok((await anim(w.page, '[data-slot="' + S + '"]')) === 'yk-m-shake', 'star: the ★ tile shakes when wrong');
    ok((await live(w.page, 'Star')).startsWith('おしい · Not quite. 正解 ★ ' + plain[S]), 'star: the wrong verdict is announced');
    await look(w.page, w.logs, 'Star', 'star-wrong');
    await w.page.close();

    const r = await openBoard(browser, url('Star', demo), '', REDUCE);
    await r.page.locator('button[data-bank="0"]').click();
    const still = await r.page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && !(a instanceof CSSAnimation)).length);
    ok(still === 0, 'star: no glide with reduced motion, got ' + still);
    await r.page.close();
  }

  // ---------- 2. Drill: the place kept (journey-13), the feedback and the gap (design-3), the underline (a11y-2) ----------
  {
    const ds = L.grammar.drills;
    const right = (n) => N.plain(ds[n].options[ds[n].answer - 1]);
    const start = withP(demo, { g: 1 });
    const { page, logs } = await openBoard(browser, url('Drill', start), '');
    ok((await text(page, 'Drill')).includes('1 / 3'), 'drill: opens on drill 1');
    ok((await live(page, 'Drill')) === '', 'drill: one live region, empty, from the first render');
    ok((await page.locator('button[disabled][data-press]').count()) === 1, 'drill: Check starts disabled, with data-press');
    ok((await page.locator('button[aria-pressed][data-press]').count()) === 4, 'drill: the options have data-press');
    const wrong1 = other(ds[0].answer);
    await click(page, 'button[aria-pressed] >> nth=' + (wrong1 - 1), 250);
    const sel = await page.evaluate((n) => { const b = document.querySelectorAll('button[aria-pressed]')[n]; return { t: b.style.transform, press: b.hasAttribute('data-press') }; }, wrong1 - 1);
    ok(sel.t === 'translateY(3px)' && !sel.press, 'drill: the chosen option is pressed in, as Exam\'s is, got ' + J(sel));
    await look(page, logs, 'Drill', 'drill-picked');
    await click(page, 'button:has-text("Check")', 700);
    ok((await anim(page, 'button[aria-pressed="true"]')) === 'yk-m-shake', 'drill: a wrong answer shakes');
    const gap = await page.evaluate(() => [...document.querySelectorAll('[data-sc-name="Drill"] [lang="ja"] span')].filter((s) => s.style.background.includes('255, 233, 176')).map((s) => s.textContent));
    ok(gap.length === 1 && gap[0] === right(0), 'drill: the gap holds the right option, marked, got ' + J(gap));
    const under = await page.evaluate(() => [...document.querySelectorAll('[data-sc-name="Drill"] .yk-sr')].filter((s) => s.closest('[lang="ja"]')).map((s) => s.textContent));
    ok(under[0] === '下線部：' && under[under.length - 1] === '（下線ここまで）', 'drill: the underline is told around it inside the lang="ja" run, got ' + J(under));
    ok((await live(page, 'Drill')) === 'おしい · Not quite. 正解は ' + ds[0].answer + ' ' + right(0) + '. Saved to your mistake notebook.', 'drill: the verdict is announced, got ' + (await live(page, 'Drill')));
    let p = await dayP(page);
    ok(p.gd === String(wrong1) && !(p.gn > 0), 'drill: the answer is kept in the day (gd), got ' + J(p));
    await look(page, logs, 'Drill', 'drill-wrong');
    /* leave and come back through Today: the sheet of the drill answered */
    await click(page, 'a[aria-label="Close lesson"]', 600);
    await click(page, 'a:has-text("Continue the drill")', 700);
    let t = await text(page, 'Drill');
    ok(t.includes('1 / 3') && t.includes('おしい') && t.includes('your pick'), 'drill: back in, the answered drill and its sheet, got ' + t.slice(0, 200));
    ok((await anim(page, 'button[aria-pressed="true"]')) === 'none', 'drill: the feedback does not play again on the way back in');
    ok((await live(page, 'Drill')) === '', 'drill: nothing is announced on the way back in');
    await look(page, logs, 'Drill', 'drill-resumed');
    await click(page, 'button:has-text("Next drill")', 500);
    ok((await live(page, 'Drill')) === 'Drill 2 of 3.', 'drill: the next drill is announced');
    p = await dayP(page);
    ok(p.gn === 1, 'drill: the drill on screen is kept (gn), got ' + J(p));
    await click(page, 'a[aria-label="Close lesson"]', 600);
    await click(page, 'a:has-text("Continue the drill")', 700);
    t = await text(page, 'Drill');
    ok(t.includes('2 / 3') && (await page.locator('button[disabled]').count()) === 1, 'drill: back in, drill 2 unanswered, got ' + t.slice(0, 120));
    await click(page, 'button[aria-pressed] >> nth=' + (ds[1].answer - 1), 250);
    await click(page, 'button:has-text("Check")', 700);
    ok((await anim(page, 'button[aria-pressed="true"]')) === 'yk-m-good', 'drill: a right answer pops');
    ok((await live(page, 'Drill')) === 'せいかい · Correct.', 'drill: the right verdict is announced');
    await look(page, logs, 'Drill', 'drill-right');
    await click(page, 'button:has-text("Next drill")', 500);
    await click(page, 'button[aria-pressed] >> nth=' + (ds[2].answer - 1), 250);
    await click(page, 'button:has-text("Check")', 700);
    await click(page, 'a[aria-label="Close lesson"]', 600);
    await click(page, 'a:has-text("Continue the drill")', 700);
    t = await text(page, 'Drill');
    ok(t.includes('3 / 3') && t.includes('Next: the ★ question'), 'drill: back in after the three, the last sheet and the way to the ★, got ' + t.slice(0, 160));
    p = await dayP(page);
    ok(p.gn === 2 && p.gd === String(wrong1) + ds[1].answer + ds[2].answer && p.g === 1, 'drill: the place after the three drills, got ' + J(p));
    const kept = (await state(page)).plan;
    await page.close();

    /* the place in a plan as saved (a reload) opens there; once g is 2 the drills open afresh */
    const re = await openBoard(browser, url('Drill', kept), '');
    t = await text(re.page, 'Drill');
    ok(t.includes('3 / 3') && t.includes('Next: the ★ question') && t.includes('せいかい'), 'drill: a saved place opens there, got ' + t.slice(0, 160));
    await re.page.close();
    const fresh = await openBoard(browser, url('Drill', withP(demo, { g: 2, gn: 2, gd: '111' })), '');
    t = await text(fresh.page, 'Drill');
    ok(t.includes('1 / 3') && (await fresh.page.locator('button[disabled]').count()) === 1, 'drill: after the ★ the drills open afresh, got ' + t.slice(0, 120));
    await click(fresh.page, 'button[aria-pressed] >> nth=0', 250);
    await click(fresh.page, 'button:has-text("Check")', 600);
    const pf = await dayP(fresh.page);
    ok(pf.gd === '111' && pf.gn === 2, 'drill: nothing more is kept once g is 2, got ' + J(pf));
    await fresh.page.close();
  }

  // ---------- 3. Compare: labels of 8 characters (content-8), the feedback and the gap (design-3), announcements ----------
  for (const id of ['u2l2', 'u6l5', L.id]) {
    const lesson = N.lessons.find((l) => l.id === id);
    const c = lesson.grammar.compare.check;
    const { page, logs } = await openBoard(browser, url('Compare', withLesson(id)), '');
    const fit = await page.evaluate(() => {
      const bs = [...document.querySelectorAll('[data-sc-name="Compare"] button[aria-pressed]')];
      const row = bs[0].parentElement.getBoundingClientRect();
      return bs.map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent, cut: b.scrollWidth > b.clientWidth + 1, inside: r.left >= row.left - 0.5 && r.right <= row.right + 0.5, size: getComputedStyle(b).fontSize, press: b.hasAttribute('data-press') }; });
    });
    ok(fit.length === c.options.length && fit.every((b) => !b.cut && b.inside && parseFloat(b.size) >= 13 && b.press), 'compare ' + id + ': each option whole, inside the row, 13px or more, with data-press, got ' + J(fit));
    ok((await live(page, 'Compare')) === '', 'compare ' + id + ': one live region, empty, from the first render');
    await look(page, logs, 'Compare', 'compare-' + id);
    const wrong = c.answer % c.options.length;
    await click(page, '[data-sc-name="Compare"] button[aria-pressed] >> nth=' + wrong, 500);
    ok((await anim(page, 'button[aria-pressed="true"]')) === 'yk-m-shake', 'compare ' + id + ': a wrong pick shakes');
    /* the quick check's sentence: the lang="ja" block holding the words before its first gap */
    const lead = N.blanks(c.ja).find((g) => g.text).t;
    const gaps = await page.evaluate((lead) => {
      const box = [...document.querySelectorAll('[data-sc-name="Compare"] div[lang="ja"]')].find((d) => d.textContent.includes(lead) && !d.querySelector('div'));
      return box ? [...box.querySelectorAll('span')].filter((s) => s.style.background.includes('255, 233, 176')).map((s) => s.textContent) : ['no sentence'];
    }, lead);
    const blanks = (c.ja.match(/（　　）/g) || []).length;
    ok(gaps.filter((g) => g === N.plain(c.options[c.answer - 1])).length === blanks, 'compare ' + id + ': every gap holds the right option once answered, got ' + J(gaps));
    ok((await live(page, 'Compare')) === c.notes[wrong].replace(/\s+/g, ' ').trim(), 'compare ' + id + ': the note is announced, got ' + (await live(page, 'Compare')));
    await look(page, logs, 'Compare', 'compare-' + id + '-wrong');
    await click(page, '[data-sc-name="Compare"] button[aria-pressed] >> nth=' + (c.answer - 1), 500);
    ok((await anim(page, 'button[aria-pressed="true"]')) === 'yk-m-good', 'compare ' + id + ': the right pick pops');
    await page.close();
  }

  // ---------- 4. Exam: the clock times the setting (a11y-10), announcements (a11y-4), the result's moment (design-6) ----------
  const answers = [0, 1, 2].map((n) => N.grammarQ(LI, 'x' + n).answer);
  const clockOf = (page) => page.evaluate(() => { const t = document.querySelector('[data-sc-name="Exam"] [role="timer"]'); return t ? { text: t.textContent.replace(/\s+/g, ''), name: t.getAttribute('aria-label') } : null; });
  const secs = (s) => { const m = /(\d+):(\d\d)/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : -1; };
  for (const [time, budget, pre, tag] of [[null, 150, '', ''], [1.5, 225, '', '1.5倍'], [2, 300, '', '2倍'], [0, 0, '経過', '']]) {
    const prefs = time === null ? '' : '&prefs=' + enc({ time });
    const prep = async (page) => { if (time !== null) await prefsShim({ time })(page); await page.clock.install({ time: new Date(TODAY + 'T09:00:00') }); };
    const { page, logs } = await openBoard(browser, url('Exam', demo, prefs), '', prep);
    /* the clock as it opens, a second of slack for the time the page took to settle */
    const c0 = await clockOf(page);
    const s0 = secs(c0 && c0.text);
    ok(c0 && c0.text.startsWith(pre) && c0.text.endsWith(tag) && Math.abs(s0 - budget) <= 2, 'exam time ' + time + ': the clock should open at ' + budget + ' s' + (pre || tag ? ' with ' + (pre || tag) : '') + ', got ' + J(c0));
    ok((await live(page, 'Exam')) === '', 'exam: one live region, empty, from the first render');
    await look(page, logs, 'Exam', 'exam-time-' + time);
    if (time === 0) {
      await page.clock.fastForward(600000);
      await page.waitForTimeout(300);
      const c1 = await clockOf(page);
      ok(/^経過10:0\d$/.test(c1.text) && /used, no time limit/.test(c1.name) && (await text(page, 'Exam')).includes('EXAM-STYLE') && !(await text(page, 'Exam')).includes('Time is up'), 'exam no clock: it counts the time used and never ends the step, got ' + J(c1));
      for (let n = 0; n < 3; n++) { await click(page, 'button[aria-pressed] >> nth=' + (answers[n] - 1), 200); await click(page, n < 2 ? 'button:has-text("Next")' : 'button:has-text("Finish")', 400); }
      ok(/10:0\d · no clock/.test(await text(page, 'Exam')), 'exam no clock: the result says the time used');
      await look(page, logs, 'Exam', 'exam-result-noclock');
    } else if (time === 1.5) {
      await click(page, 'button[aria-pressed] >> nth=' + (answers[0] - 1), 200);
      await click(page, 'button:has-text("Next")', 400);
      ok((await live(page, 'Exam')) === 'Question 2 of 3.', 'exam: the next question is announced, got ' + (await live(page, 'Exam')));
      /* a second at a time from 35 s left: the warning comes once, at 30 */
      await page.clock.fastForward((budget - 35) * 1000);
      let warned = '';
      for (let k = 0; k < 12 && !warned.startsWith('残り'); k++) { await page.clock.fastForward(1000); await page.waitForTimeout(60); warned = await live(page, 'Exam'); }
      ok(warned === '残り30秒 · 30 seconds left.', 'exam: a warning at 30 seconds left, got ' + warned);
      await page.clock.fastForward(5000);
      await page.waitForTimeout(300);
      ok((await live(page, 'Exam')) === warned, 'exam: the warning is not repeated each second');
      await page.clock.fastForward(30000);
      await page.waitForTimeout(500);
      const t = await text(page, 'Exam');
      ok(t.includes('Time is up') && t.includes('3:45 of 3:45 · 1.5倍'), 'exam 1.5: the time-up comes after 3:45, got ' + t.slice(0, 200));
      ok((await live(page, 'Exam')) === '時間切れ · Time is up. 1 of 3 right.', 'exam: the time-up and the score are announced, got ' + (await live(page, 'Exam')));
      await look(page, logs, 'Exam', 'exam-timeup-1.5');
    }
    await page.close();
  }
  {
    /* the count, slowed down (a step every 1.6 s): 0 at first, the score in the heading's name from the start, a tap finishes it */
    const slow = (page) => page.addInitScript(() => { window.__ykGamesFast = 0.1; });
    const { page, logs } = await openBoard(browser, url('Exam', demo), '', slow);
    for (let n = 0; n < 3; n++) { await click(page, 'button[aria-pressed] >> nth=' + (answers[n] - 1), 200); await click(page, n < 2 ? 'button:has-text("Next")' : 'button:has-text("Finish")', 150); }
    const h = () => page.evaluate(() => { const e = document.querySelector('[data-sc-name="Exam"] h1'); return { t: e.textContent.trim(), name: e.getAttribute('aria-label'), anim: e.style.animationName || e.style.animation.split(' ')[0] }; });
    const h0 = await h();
    ok(h0.t === '0' && h0.name === '3 of 3 right', 'exam result: the score starts at 0 with the score itself in its name, got ' + J(h0));
    await page.waitForTimeout(1800);
    const h1 = await h();
    ok(h1.t === '1', 'exam result: the score counts up, got ' + J(h1));
    await page.mouse.click(200, 400);
    await page.waitForTimeout(150);
    const h2 = await h();
    ok(h2.t === '3' && h2.anim === 'yk-m-good', 'exam result: a tap finishes the count, and it lands with a pop, got ' + J(h2));
    ok((await live(page, 'Exam')) === '本番 おわり · Exam-style done. 3 of 3 right.', 'exam: the result is announced, got ' + (await live(page, 'Exam')));
    const whys = await page.evaluate(() => [...document.querySelectorAll('[data-sc-name="Exam"] [style*="font-size: 13px"]')].filter((d) => d.closest('[style*="overflow-y: auto"]')).length);
    ok(whys === 3, 'exam result: the three explanations at 13px, got ' + whys);
    await look(page, logs, 'Exam', 'exam-result');
    await page.close();
    const r = await openBoard(browser, url('Exam', demo), '', REDUCE);
    for (let n = 0; n < 3; n++) { await click(r.page, 'button[aria-pressed] >> nth=' + (answers[n] - 1), 200); await click(r.page, n < 2 ? 'button:has-text("Next")' : 'button:has-text("Finish")', 100); }
    const hr = await r.page.evaluate(() => document.querySelector('[data-sc-name="Exam"] h1').textContent.trim());
    ok(hr === '3', 'exam result with reduced motion: the score at once, got ' + hr);
    await r.page.close();
  }

  // ---------- 5. Teach: the examples played with tap() (design-11), names and languages (a11y-6), 13px lines ----------
  {
    const { page, logs } = await openBoard(browser, url('Teach', demo), '');
    await page.evaluate(() => { const s = window.ykSound; window.__taps = []; if (s && s.tap) { const t = s.tap; s.tap = function (k) { window.__taps.push(k); return t.apply(this, arguments); }; } });
    await click(page, 'button[aria-label="Play example 1"]', 300);
    const taps = await page.evaluate(() => (window.ykSound ? window.__taps : null));
    if (taps === null) console.log('  (no sound player in this run: the tap() check is left out)');
    else ok(J(taps) === J(['g.' + L.id + '.0.0']), 'teach: the example is played with ykSound.tap, got ' + J(taps));
    ok((await page.locator('button[aria-label="Play example 1"][aria-pressed="true"]').count()) === 1, 'teach: the example button is lit while it plays');
    const names = await page.evaluate(() => [...document.querySelectorAll('[data-sc-name="Teach"] [role="group"] button')].map((b) => b.getAttribute('aria-label')));
    ok(J(names) === J(['Pattern 1', 'Pattern 2', 'Pattern 3']), 'teach: the page bar names in English, got ' + J(names));
    const en = await page.evaluate(() => [...document.querySelectorAll('[data-sc-name="Teach"] div')].filter((d) => d.style.fontSize === '13px' && d.style.color === 'rgb(90, 99, 130)').length);
    ok(en === 2, 'teach: the two examples\' English at 13px, got ' + en);
    await look(page, logs, 'Teach', 'teach-1');
    await click(page, 'button:has-text("Next")', 500);
    ok((await page.locator('button[aria-label="Back to pattern 1"][data-press]').count()) === 1, 'teach: the back button is named in English, with data-press');
    await look(page, logs, 'Teach', 'teach-2');
    await click(page, 'button:has-text("Next")', 500);
    await look(page, logs, 'Teach', 'teach-3');
    await page.close();
  }

  await browser.close();
  console.log(fails ? `FIX GRAMMAR: ${fails} problem(s)` : 'FIX GRAMMAR PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
