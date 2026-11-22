/* Yaoki N1: the games' engine (window.ykGames). Pure functions over window.ykN1 (n1.js) and the app snapshot
 * (props.app): no DOM, except in sound and play. It loads in Node the way the inventory loads n1.js (a vm context with
 * window, location and URLSearchParams), so check/games-engine-test.js runs every rule here without a browser.
 *
 * Who uses it: Round.dc.html (one screen for every game), the hub (Games.dc.html), the Shell (onSave, welcome, fresh),
 * yk-app.js (sanitize), Today, Main and WeekTest (take, pick, play, games). A game is a module (game-<id>.js) that
 * calls ykGames.register(def) once; Round and the hub never know a game's rules. Games read the plan and never write
 * it: they write app.games (through write(), whole) and the notebook (props.miss), nothing else, and never call
 * N.reviewed.
 *
 * ---------------------------------------------------------------------------------------------------------------------
 * THE GAME MODULE CONTRACT (SPEC 2.4, as built here; frozen with WP0: a change goes through WP0's owner). Marked [WP0]:
 * what this file and Round.dc.html add to the spec, so that every game of SPEC 3 can be built without touching them.
 *
 *   def = {
 *     id, ja, en, skill: { ja, en }, ready: true, hidden: false,   // hidden: never listed (the probe)
 *     icon: '<svg …>',                     // a 28 px drawing for the hub tile, inline SVG text, aria-hidden
 *     stages: [{ id, ja, en }] | null,     // karuta only: word, sent, reply. ctx.stage is the stage asked for, else the first
 *     lenScale: (len) => n,                // ishi only: 5 -> 3, 8 -> 5, 12 -> 8
 *     boardH: 264,                         // the board's height in px (Round's layout)
 *     hintAfter: 8000,                     // [WP0] ms with no answer before Round offers ヒント (ishi: 10000); optional
 *     skin: { option: { bg, border, radius, shadow, ring, ink, weight }, card: { bg, border, radius } },   // [WP0]
 *                                          //   optional: the game's own look for its option buttons when idle (also off,
 *                                          //   used, placed: hanko's seals, karuta's cards, kai's shells; CSS values, ring
 *                                          //   an inset box-shadow drawn inside the border) and for the prompt card (hanko's
 *                                          //   paper); right, wrong, glow and locked keep Round's colours, which carry the
 *                                          //   meaning
 *     sets(ctx) -> [{ id, ja, en, min, gate, needMore }],   // every set in order; min: open items needed for the set
 *                                          //   to open (default 4). [C3] gate (optional): how many more must be met
 *                                          //   before the set can open at all (聞きかるた's six different readings,
 *                                          //   in ことば and 文; 0 in 返事): while it is above 0 the set is closed and
 *                                          //   no round takes its items. needMore (optional, { ja, en }): what one
 *                                          //   more step of the course brings, the need line of a set whose items are
 *                                          //   met but deal no round yet (each game gives one: はんこ's あと1課で開きます
 *                                          //   · 1 more lesson to meet, as a round takes at most two questions of a
 *                                          //   lesson). A set shows open only when the engine deals it at the length
 *                                          //   asked (ykGames.sets, below), else its need line: the count still to
 *                                          //   meet (need(), raised to the gate), the gate, needMore, else あと少し ·
 *                                          //   A little more to meet first.
 *                                          //   ykGames.sets(id, app, t, stage, len) gives each set as the hub shows
 *                                          //   it: { id, ja, en, open, n, min, size, need, rings, hana, best }, where
 *                                          //   open: a round of it is dealt at len (5, 8, 12; else the settings'),
 *                                          //   size: how many items that round holds, need: null when open, else
 *                                          //   { n, ja, en, kind }, kind 'more' (n more to meet: need()), 'gate',
 *                                          //   'step' (needMore) or 'little' (あと少し; n 0 for the last two)
 *     need(n, set) -> { ja, en },          // [WP0] optional: the line for a set that needs n more; [C3] one pattern in
 *                                          //   every game, あと{n}{counter}で開きます · {n} more {thing} to meet
 *                                          //   ("あと4語で開きます", "4 more words to meet"; 問 questions, 文 sentences,
 *                                          //   組 word pairs); default "あと4" / "4 more to meet first"
 *     items(ctx) -> [item],                // every item of the stage, open or not:
 *                                          //   { src, key, set, at, next, review, group, …the game's own data }
 *                                          //   src: the notebook's name for it (SCREENS.md "Mistakes") or a game-only one;
 *                                          //   key: what the weak list and the rotation know it by (default src;
 *                                          //     lower-case letters, digits and dots only, at most 48);
 *                                          //   at: the date the learner met it (from ctx.met), or null;
 *                                          //   next: true for a question the learner was just asked (a lesson's drills,
 *                                          //     the words' own questions): it joins the day after it was met;
 *                                          //   review: true for an earlier level (N2, N3): always open;
 *                                          //   set: one of sets(ctx)'s ids. The list must come in the same order every
 *                                          //     time for the same bank (the rotations are kept as places in it).
 *     warm(ctx, day) -> [item],            // daruma only: the warm-up deck of a plan date, or two joined with '+'
 *     clash(item, chosen) -> bool,         // NOTE: chosen is the ARRAY of items already in the round (SPEC 2.4 wrote
 *                                          //   clash(a, b); a rule such as "at most two of a lesson" needs them all):
 *                                          //   true when item may not join them (daruma: a word of a kanji already in;
 *                                          //   hanko: a third question of one lesson; kai and karuta: an apart pair)
 *     begin(item, ctx, slot) -> st,        // a showing's own state (selections, tries, its option order: slot.shows is
 *                                          //   1 or 2, so a comeback can deal its options anew). For the first item it is
 *                                          //   called as the intro starts (its options are drawn, off, under the intro)
 *     onShow(item, st, ctx) -> { st } | null,   // [WP0] optional: the showing is asked now (the intro is over, its
 *                                          //   options live, the question card takes the focus and says sr()). A game
 *                                          //   that starts something here (karuta's read 600 ms later, through ctx.sh)
 *                                          //   returns its st
 *     view(item, st, ctx) -> view,         // what Round draws (below); called on every render, so keep it cheap
 *     tap(item, st, i, ctx) -> { st, outcome, wrong, events },   // option i tapped. outcome: 'right' | 'slip' | 'miss'
 *                                          //   | '' (none: the showing goes on); wrong: the label tapped (for the
 *                                          //   notebook); events: [{ name, data }] for board.event (ishi: place, unplace),
 *                                          //   sent before the outcome's own board call
 *     act(item, st, ctx) -> { st, outcome, wrong, events },       // the action button (ishi's わたる)
 *     hint(item, st, ctx) -> { st },                              // the ヒント button (Round marks the hint)
 *     play(item, st, ctx) -> { st, hint },                        // [WP0] the きく button (karuta): hint true when the
 *                                          //   tap counts as a hint (a replay), false when it is free: the first read
 *                                          //   under 読み上げを待つ, and [C3] a replay of a read that is owed (読み上げを
 *                                          //   待つ, one the quit sheet held, or one cut off part-way), answered, or
 *                                          //   shown as text
 *     hold(item, st, ctx, on) -> { st } | null,                   // [C3] optional: Round's quit sheet opened over the
 *                                          //   showing (on true) or closed (false); a game that plays or waits by
 *                                          //   itself pauses (karuta: a read playing or about to come again stops and
 *                                          //   is owed to きく, free; after つづける a read the sheet held comes by
 *                                          //   itself, unless 読み上げを待つ keeps it for きく). See ctx.held
 *     notebook(item, wrong) -> { src, wrong } | null,             // only when the notebook asks this same question
 *     answer(item, st, ctx) -> [i],                              // [WP0] the right option(s) as shown now (ishi: its
 *                                          //   tiles in answer order): only for Round's test hook (ykGame.state().right)
 *     label(item) -> { ja, right, en },                           // one line of the result's list
 *     sr(item, st, ctx) -> string | runs,                         // [C3] what a screen reader is told of the showing:
 *                                          //   the question card, which takes the focus as the item is asked, says
 *                                          //   "Question 3 of 8." and this; while a read waits for きく the focus is
 *                                          //   on きく and the live line says both instead. Called on every render
 *     board: { mount(el, api) -> board },                         // the SVG board (below)
 *     selfCheck(ctx) -> [problem strings],                        // Node: every item exactly one right; [] when sound
 *   };
 *
 *   ctx = { N, app, today, met, stage, settings, data: window.__ykGameData[id], sound: window.ykSound || null, req,
 *           open(item), R, keep, sh, held }
 *     req   the round asked for ({ mode, set, day, stage, len, again })
 *     open  [WP0] (item) => bool: the engine's own test of an open item (met by today, by yesterday for a next item, or
 *           review; and eligible: not a mock, not held by the notebook)
 *     R     [WP0] the round (null outside one): read it, never change it. R.items[k] = { item, gold, shows, out },
 *           R.queue (indices into items, in showing order, comebacks included), R.pos (the place of the showing up now);
 *           ykGames.upcoming(R, n) lists the next n items to come after the one up now
 *     keep  [WP0] {}: the game's own state for the whole round (karuta's mat, kai's field), made afresh for every round
 *     sh    set by Round for the showing on screen (see Round.dc.html): { slot, set(fn), later(fn, ms, scaled), clear(t),
 *           event(name, data), noSound(), live(text) }. A game that waits for something (a clip that starts, a timer)
 *           changes its showing with sh.set((st) => newSt), which Round ignores once the showing is over; sh.later runs
 *           fn after ms of real time (scaled for tests only when scaled is true: a clip plays at its own pace);
 *           sh.noSound() counts a read that fell back to text (R.noSound); sh.live(text) speaks in the live region
 *     held  [C3] true while Round's quit sheet is up (set by Round; hold() above): a game starts nothing by itself then
 *           (karuta's read waits for きく, free)
 *
 *   [C3] Mixed text (K3): sr(), sh.live(), the prompt's sub (word, sentence), lead (doc) and en (read), feedback.en and
 *   feedback.why, and options[].say are each a string or runs [{ t, ja }]. Round splits a string by script (kanji, kana
 *   and full-width forms, with the digits written beside them: あと4問, are Japanese; the rest is English) and gives
 *   each run its language (lang="ja", lang="en"); a game hands runs of its own, [{ t, ja: true }, { t }], where a split
 *   by script would be wrong (Latin letters inside a Japanese line). The other texts are strings: labels, kicker.ja and
 *   feedback.ja are Japanese and kicker.en English; label()'s en is split as above
 *
 *   view = {
 *     kicker: { ja: '漢字読み', en: 'Choose the reading' },
 *     prompt: { kind: 'word', text, sub }                              // Klee One 600 40 px (34, 30 over 7, 8 chars),
 *                                                                      //   aria-hidden
 *           | { kind: 'sentence', segs: [{ t, u, gap, slot }], sub, size, lh }   // u: underlined; gap: { label,
 *                                                                      //   state: '' | 'faint' }; slot: { n, star, label,
 *                                                                      //   state: '' | 'filled' | 'locked' | 'wrong' };
 *                                                                      //   size, lh: [WP0] px, default 20 and 34 (ishi
 *                                                                      //   18 and 40)
 *           | { kind: 'doc', title, lead }                             // はんこ's 用法: 「見計らう」の使い方
 *           | { kind: 'read', state: 'wait'|'play'|'done'|'text', who, text, reading, en, sub },   // karuta's 読み札:
 *                                                                      //   a wave while wait or play (who: 女 or 男
 *                                                                      //   beside it, 返事), the text once done or text.
 *                                                                      //   [C3] Each prompt's sub, lead and en: a string
 *                                                                      //   or runs (a read shows its en, else its sub)
 *     layout: 'grid2' | 'grid6' | 'list' | 'tiles' | 'rows3',
 *     options: [{ label, sub, state, badge, say, size }],  // state: idle right wrong glow used placed locked off;
 *                                                     //   used, locked and off are disabled; placed (faded,
 *                                                     //   aria-pressed) stays tappable: 飛び石 takes a laid tile back;
 *                                                     //   size: [WP0] px, to override the layout's own;
 *                                                     //   say: [C3] the state in English words ('right', 'not this
 *                                                     //   one', 'the right reading', 'placed second'; '' for none), a
 *                                                     //   string or runs. A button's name is its own text, the label
 *                                                     //   in Japanese, then say (no aria-label). It replaces aria: an
 *                                                     //   older game's aria is still read, its label taken off the front
 *     action: { ja, en, enabled } | null,             // ishi's わたる
 *     play: { on, aria, enabled } | null,             // karuta's きく
 *     hintable: bool, hinted: bool,
 *     feedback: { tone: 'right'|'wrong'|'info', ja, en, why } | null,   // info and wrong also show while the showing is
 *                                                     //   asked (ishi's hint after a slip, karuta's おてつき！); [C3]
 *                                                     //   en and why: a string or runs
 *     done: bool,                                     // the showing has ended (right or a miss)
 *   };
 *
 *   board = def.board.mount(el, api) = {
 *     intro(R) -> Promise, show(slot, info) -> Promise,   // info: { i, of, gold, comeback }
 *     right(slot, info) -> Promise,                       // info: { out: 'clean'|'kiai'|'ok', star, run, cheer: 0|1|2,
 *                                                         //   last, pick, st }
 *     slip(slot, info), miss(slot, info),                 // slip info: { wrong, pick, st }; miss: { wobble, right:
 *                                                         //   label, wrong, pick, st }
 *                                                         //   pick: [WP0] the option tapped (-1 for the action
 *                                                         //   button); st: [WP0] the showing's state after the tap
 *     back(slot, info),                                   // after わかった; info: { after }
 *     event(name, data), end(result) -> Promise,          // end: Yaoki reacts by tier
 *     finish(),                                           // every running animation to its end (a tap mid-motion)
 *     destroy(),
 *     state() -> {…},                                     // [WP0] optional, for tests (ykGame.state().board)
 *     yaoki,                                              // [WP0] optional: the board's Yaoki (ykYaoki), for the
 *                                                         //   test hook's face name (ykGame.state().yaoki)
 *   };
 *   api = { yaoki: window.ykYaoki, motion: ykMotion.group(), sfx: ykGames.sound.fx, reduced, w: 350, h: def.boardH,
 *           layer, toRoot(x, y), bubble(x, y, text, ms), word(x, y, text, opts),
 *           root, find(sel), option(i), rect(el) }   (see Round.dc.html)
 *     [WP0] root: Round's root element; find(sel): the first element of the round's screen that matches (the gap
 *     [data-yk-gap], a slot [data-yk-slot="2"], the prompt card [data-d="head"]); option(i): the i-th option button;
 *     rect(el): el's box in the 390 x 844 frame, measured now (for ykMotion.fly into api.layer). The board may move
 *     these with api.motion (Web Animations; commitStyles leaves their end state, so end at rest) but never changes
 *     their content: Round draws them from the view.
 *   Every board promise resolves at once, with the end state drawn, under reduced motion.
 *
 * ---------------------------------------------------------------------------------------------------------------------
 * SAVED STATE: app.games (SPEC 2.2), written whole by write() and kept bounded by sanitize():
 *   { v: 1, settings: { sfx: quiet|all|off, len: 5|8|12, hints: stuck|never, wait: bool },
 *     now: { g, mode: mix|set|weak|day, set, day, stage, len, from } | null,   // the round asked for
 *     plays,                    // rounds finished, all games: part of every deal's seed
 *     last: '',                 // the last calendar day a plan part rose, a notebook review ended or a round ended
 *     cur: { 'daruma.k3': 37 }, // rotation cursors (places in a set's fixed order)
 *     rings: { 'daruma.k3': ['2026-11-16', '2026-11-18'] },   // days of たいへんよくできました in a set round, 3 newest
 *     bests: { 'daruma.k3': [7, 8, '2026-11-18'] },          // clean, of, day
 *     runs: { daruma: 9 },      // the longest clean run
 *     weak: { daruma: { 'k.12.0': [2, 1, '2026-11-18'] } },  // misses, clean answers in a row since, last miss
 *     stamped: { '2026-10-10': '2026-10-11' },               // a plan day's date -> the calendar day it became done
 *     hana: { '2026-10-10': 1 },                              // the day's はなまる, by plan date
 *     eyes: null | { two: date, exam: date } }                // the second eye, once the learner says they passed
 *   Keys of cur, rings and bests: <game>.<set> or <game>.<stage>.<set> (karuta), with mix and rv as sets of their own.
 * --------------------------------------------------------------------------------------------------------------------- */
(function () {
  'use strict';
  var GAMES = ['daruma', 'hanko', 'ishi', 'karuta', 'kai'];
  var IDS = GAMES.concat(['probe']);
  var MODES = ['mix', 'set', 'weak', 'day'];
  var SFX = ['quiet', 'all', 'off'];
  var LENS = [5, 8, 12];
  var HINTS = ['stuck', 'never'];
  var DATE = /^\d{4}-\d\d-\d\d$/;
  var KEY = /^(daruma|hanko|ishi|karuta|kai|probe)(\.[a-z0-9]+){1,2}$/;
  var WEAK_KEY = /^[a-z0-9.]{1,48}$/;
  var LIMIT = 12000;        /* the most app.games may take in the save, as JSON */
  var PAST = '2000-01-01';  /* the date of what an earlier calendar taught (plan.past) */
  var AGES = [1, 3, 7, 14, 30];
  var registry = {};

  var N = function () { return window.ykN1; };
  var isDate = function (d) { return typeof d === 'string' && DATE.test(d); };
  var isObj = function (x) { return !!x && typeof x === 'object' && !Array.isArray(x); };
  var clone = function (x) { return x == null ? x : JSON.parse(JSON.stringify(x)); };
  var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var int = function (v, lo, hi, dflt) { var n = Number(v); if (typeof v === 'boolean' || v === null || v === '' || !isFinite(n)) return dflt; n = Math.round(n); return Math.max(lo, Math.min(hi, n)); };
  var str = function (s, max) { return typeof s === 'string' && s.length <= (max || 24) ? s : ''; };
  function today() { return N().today(); }

  /* ---------- the registry ---------- */
  function register(def) {
    if (!def || IDS.indexOf(def.id) < 0) { console.error('[yaoki] games: not a game id', def && def.id); return null; }
    def.ready = !!def.ready;
    def.hidden = !!def.hidden;
    def.boardH = +def.boardH || 200;
    registry[def.id] = def;
    return def;
  }
  function defOf(id) { return registry[id] || null; }
  /* the hub's games: registered and not hidden, in hub order (each says whether it is ready) */
  function list() { return GAMES.map(function (id) { return registry[id]; }).filter(function (d) { return d && !d.hidden; }); }

  /* ---------- saved state ---------- */
  var DEF_SETTINGS = { sfx: 'quiet', len: 8, hints: 'stuck', wait: false };
  function defaults() {
    return { v: 1, settings: Object.assign({}, DEF_SETTINGS), now: null, plays: 0, last: '', cur: {}, rings: {}, bests: {}, runs: {}, weak: {}, stamped: {}, hana: {}, eyes: null };
  }
  function settingsOk(x) {
    var s = Object.assign({}, DEF_SETTINGS);
    if (isObj(x)) {
      if (SFX.indexOf(x.sfx) >= 0) s.sfx = x.sfx;
      if (LENS.indexOf(x.len) >= 0) s.len = x.len;
      if (HINTS.indexOf(x.hints) >= 0) s.hints = x.hints;
      if (typeof x.wait === 'boolean') s.wait = x.wait;
    }
    return s;
  }
  function lenOk(n) { n = Number(n); return Math.floor(n) === n && n >= 3 && n <= 12 ? n : 0; }
  /* the screens a round goes back to (p-hub-10): any other name, from an address or a hand-edited save, is the hub */
  var FROM = ['Games', 'Today', 'WeekTest'];
  function fromOk(s) { return FROM.indexOf(s) >= 0 ? s : ''; }
  function nowOk(x) {
    if (!isObj(x) || IDS.indexOf(x.g) < 0 || MODES.indexOf(x.mode) < 0) return null;
    return { g: x.g, mode: x.mode, set: str(x.set), day: str(x.day), stage: str(x.stage), len: lenOk(x.len), from: fromOk(x.from) || 'Games' };
  }
  /* the n entries of an object to keep, in the object's own order: rank(k, v) says which come first to go (lowest) */
  function keepNewest(entries, n, rank) {
    if (entries.length <= n) return entries;
    var order = entries.map(function (e, i) { return { i: i, r: rank(e) }; }).sort(function (a, b) { return a.r < b.r ? 1 : a.r > b.r ? -1 : b.i - a.i; });
    var keep = {};
    order.slice(0, n).forEach(function (o) { keep[o.i] = 1; });
    return entries.filter(function (_, i) { return keep[i]; });
  }
  function entriesOf(x) { return isObj(x) ? Object.keys(x).map(function (k) { return [k, x[k]]; }) : []; }
  function fromEntries(list) { var o = {}; list.forEach(function (e) { o[e[0]] = e[1]; }); return o; }
  function curOk(x) {
    var list = entriesOf(x).filter(function (e) { return KEY.test(e[0]) && typeof e[1] === 'number' && isFinite(e[1]); }).map(function (e) { return [e[0], int(e[1], 0, 99999, 0)]; });
    return fromEntries(list.slice(-120));
  }
  function ringsOk(x) {
    var list = entriesOf(x).filter(function (e) { return KEY.test(e[0]) && Array.isArray(e[1]); }).map(function (e) {
      var ds = e[1].filter(function (d, i, all) { return isDate(d) && all.indexOf(d) === i; });
      if (ds.length > 3) { var top = ds.slice().sort().slice(-3); ds = ds.filter(function (d) { return top.indexOf(d) >= 0; }); }
      return [e[0], ds];
    }).filter(function (e) { return e[1].length; });
    return fromEntries(list.slice(-120));
  }
  function bestsOk(x) {
    var list = entriesOf(x).filter(function (e) {
      var b = e[1];
      return KEY.test(e[0]) && Array.isArray(b) && b.length === 3 && Number.isInteger(b[0]) && Number.isInteger(b[1]) && b[0] >= 0 && b[1] >= 1 && b[1] <= 99 && b[0] <= b[1] && isDate(b[2]);
    });
    return fromEntries(list.slice(-120));
  }
  function runsOk(x) {
    return fromEntries(entriesOf(x).filter(function (e) { return IDS.indexOf(e[0]) >= 0 && typeof e[1] === 'number' && isFinite(e[1]); }).map(function (e) { return [e[0], int(e[1], 0, 99, 0)]; }));
  }
  function weakOne(x) {
    var list = entriesOf(x).filter(function (e) {
      var w = e[1];
      return WEAK_KEY.test(e[0]) && Array.isArray(w) && w.length === 3 && typeof w[0] === 'number' && typeof w[1] === 'number' && isDate(w[2]);
    }).map(function (e) { return [e[0], [int(e[1][0], 0, 99, 0), int(e[1][1], 0, 3, 0), e[1][2]]]; });
    return fromEntries(keepNewest(list, 30, function (e) { return e[1][2]; }));
  }
  function weakOk(x) {
    return fromEntries(entriesOf(x).filter(function (e) { return IDS.indexOf(e[0]) >= 0 && isObj(e[1]); }).map(function (e) { return [e[0], weakOne(e[1])]; }));
  }
  function stampedOk(x) {
    var list = entriesOf(x).filter(function (e) { return isDate(e[0]) && isDate(e[1]); });
    return fromEntries(keepNewest(list, 30, function (e) { return e[1] + e[0]; }));
  }
  function hanaOk(x) {
    var list = entriesOf(x).filter(function (e) { return isDate(e[0]) && e[1]; }).map(function (e) { return [e[0], 1]; });
    return fromEntries(keepNewest(list, 200, function (e) { return e[0]; }));
  }
  function eyesOk(x) { return isObj(x) && isDate(x.two) && isDate(x.exam) ? { two: x.two, exam: x.exam } : null; }
  /* over the size limit: the oldest weak spots go first, then the oldest はなまる; then, as a last resort for a save that
     no round could have made, the bests, the rings and the cursors, oldest first */
  function shrink(g) {
    var size = JSON.stringify(g).length;
    if (size <= LIMIT) return g;
    var cost = function (k, v) { return JSON.stringify(k).length + JSON.stringify(v).length + 2; };
    var weakList = [];
    Object.keys(g.weak).forEach(function (id) { Object.keys(g.weak[id]).forEach(function (k) { weakList.push([id, k, g.weak[id][k][2]]); }); });
    weakList.sort(function (a, b) { return a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0; });
    for (var i = 0; i < weakList.length && size > LIMIT; i++) { var w = weakList[i]; size -= cost(w[1], g.weak[w[0]][w[1]]); delete g.weak[w[0]][w[1]]; }
    var hk = Object.keys(g.hana).sort();
    for (var j = 0; j < hk.length && size > LIMIT; j++) { size -= cost(hk[j], 1); delete g.hana[hk[j]]; }
    ['bests', 'rings', 'cur'].forEach(function (part) {
      var ks = Object.keys(g[part]);
      for (var n = 0; n < ks.length && size > LIMIT; n++) { size -= cost(ks[n], g[part][ks[n]]); delete g[part][ks[n]]; }
    });
    /* the estimate is close; make sure */
    while (JSON.stringify(g).length > LIMIT) {
      var gone = false;
      for (var id in g.weak) { var ks2 = Object.keys(g.weak[id]); if (ks2.length) { delete g.weak[id][ks2[0]]; gone = true; break; } }
      if (!gone) { var h2 = Object.keys(g.hana); if (h2.length) { delete g.hana[h2[0]]; gone = true; } }
      if (!gone) ['bests', 'rings', 'cur'].forEach(function (part) { var k3 = Object.keys(g[part]); if (!gone && k3.length) { delete g[part][k3[0]]; gone = true; } });
      if (!gone) break;
    }
    return g;
  }
  /* app.games as it may be kept: null for anything that is not an object; every part checked and bounded. A save it
     made itself comes back byte for byte (the engine test round-trips one) */
  function sanitize(x) {
    try {
      if (!isObj(x)) return null;
      return shrink({
        v: 1, settings: settingsOk(x.settings), now: nowOk(x.now), plays: int(x.plays, 0, 1e6, 0), last: isDate(x.last) ? x.last : '',
        cur: curOk(x.cur), rings: ringsOk(x.rings), bests: bestsOk(x.bests), runs: runsOk(x.runs), weak: weakOk(x.weak),
        stamped: stampedOk(x.stamped), hana: hanaOk(x.hana), eyes: eyesOk(x.eyes),
      });
    } catch (e) { return null; }
  }
  /* the same object asked about again (every render asks) is checked once */
  var memoIn = null;
  var memoOut = null;
  /* app.games with every default filled in; never null. Treat it as read-only: write() is the only writer */
  function games(app) {
    var g = app && app.games;
    if (!g) return defaults();
    if (g === memoIn && memoOut) return memoOut;
    var s = sanitize(g) || defaults();
    memoIn = g;
    memoOut = s;
    return s;
  }
  function settings(app) { return games(app).settings; }
  /* the only writer of app.games: fn gets a copy of the whole object and returns the new one, which is saved whole
     (props.save merges shallowly). Returns what was saved */
  function write(props, fn) {
    if (!props || typeof props.save !== 'function') return null;
    var next = fn(clone(games(props.app)));
    var g = sanitize(next) || next;
    props.save({ games: g });
    return g;
  }
  /* Start over: the records go, the settings stay */
  function fresh(old) {
    var g = defaults();
    var s = sanitize(old);
    if (s) g.settings = s.settings;
    return g;
  }

  /* ---------- what the learner has met ---------- */
  /* { k, w, g, q }: Maps from an index (kanji, word, lesson, lesson of a quick-response item) to the date it was met, by
     the rules N.progress counts by, so a game and Readiness agree: a day's kanji and words once its Scene quiz is done
     (p.k), its lesson once its three steps are done (p.g 3), its quick-response item once its listening is done (p.l);
     what an earlier calendar taught (plan.past) on 2000-01-01. The date is the day the Shell saw the plan day stamped
     (games.stamped), else the plan day's own date, else (a day opened early) today. With no plan every Map is empty */
  function met(app, t) {
    t = t || today();
    var out = { k: new Map(), w: new Map(), g: new Map(), q: new Map() };
    var plan = app && app.plan;
    if (!plan || !Array.isArray(plan.days)) return out;
    var Nn = N();
    var stamped = games(app).stamped;
    var put = function (map, i, d) { var old = map.get(i); if (!old || d < old) map.set(i, d); };
    var quick = function (li) { var e = Nn.listenings[li]; return e && e.kind === 'quick' ? e.li : -1; };
    var past = isObj(plan.past) ? plan.past : {};
    var each = function (list, fn) { (Array.isArray(list) ? list : []).forEach(function (i) { if (typeof i === 'number') fn(i); }); };
    each(past.k, function (i) { if (Nn.kanji[i]) put(out.k, i, PAST); });
    each(past.w, function (i) { if (Nn.words[i]) put(out.w, i, PAST); });
    each(past.g, function (i) { if (Nn.lessons[i]) put(out.g, i, PAST); });
    each(past.l, function (i) { var li = quick(i); if (li >= 0) put(out.q, li, PAST); });
    plan.days.forEach(function (x) {
      if (!x || x.t !== 0) return;
      var p = x.p || {};
      var d = isDate(stamped[x.d]) ? stamped[x.d] : x.d <= t ? x.d : t;
      if (d > t) d = t;
      if (p.k >= 1) {
        each(x.k, function (i) { if (Nn.kanji[i]) put(out.k, i, d); });
        each(x.w, function (i) { if (Nn.words[i]) put(out.w, i, d); });
      }
      if (p.g >= 3 && x.g >= 0 && Nn.lessons[x.g]) put(out.g, x.g, d);
      if (p.l >= 1 && x.l >= 0) { var li = quick(x.l); if (li >= 0) put(out.q, li, d); }
    });
    return out;
  }
  /* (src) => may a game deal it: never a mock question, never one the notebook holds and has not cleared */
  function eligible(app) {
    var held = new Set();
    (app && Array.isArray(app.mistakes) ? app.mistakes : []).forEach(function (m) { if (m && typeof m.src === 'string' && !m.cleared) held.add(m.src); });
    return function (src) { return typeof src === 'string' && !/^m\d/.test(src) && !held.has(src); };
  }

  /* ---------- a game's context, its items, its sets ---------- */
  function stageOf(def, stage) {
    if (!def.stages || !def.stages.length) return '';
    for (var i = 0; i < def.stages.length; i++) if (def.stages[i].id === stage) return stage;
    return def.stages[0].id;
  }
  /* a game's context (see the contract above): made once per round (round()), and afresh for sets(), deal() and the
     engine test. open(item) is the engine's own test of an open item, for a game that needs to count them (Daruma's
     three-option words, listed only while fewer than 10 four-option ones are open) */
  function ctx(id, req, app, t) {
    var def = typeof id === 'string' ? registry[id] : id;
    if (!def) return null;
    req = req || {};
    t = t || today();
    var c = { N: N(), app: app || {}, today: t, met: met(app, t), stage: stageOf(def, req.stage), settings: settings(app), data: (window.__ykGameData || {})[def.id] || null, sound: window.ykSound || null, req: req, sh: null, R: null, keep: {} };
    c.open = openTest(c);
    return c;
  }
  function itemsOf(def, c) {
    var all = [];
    try { all = typeof def.items === 'function' ? def.items(c) || [] : []; } catch (e) { console.error('[yaoki] games: ' + def.id + '.items', e); all = []; }
    all.forEach(function (x) { if (x && !x.key) x.key = x.src; });
    return all.filter(function (x) { return x && typeof x.src === 'string'; });
  }
  /* open: an earlier level (review) always; else met, by today (by yesterday for a question just asked: next); and
     eligible (not a mock, not held by the notebook) */
  function openTest(c) {
    var ok = eligible(c.app);
    var t = c.today;
    return function (x) {
      if (!ok(x.src)) return false;
      if (x.review) return true;
      return isDate(x.at) && (x.next ? x.at < t : x.at <= t);
    };
  }
  function key(id, stage, set) { return [id, stage, set].filter(Boolean).join('.'); }
  /* a need line with a count: the game's own words (need(n, set)), else "あと4 · 4 more to meet first" */
  function needOf(def, n, s, kind) {
    var t = null;
    try { t = def.need ? def.need(n, s) : null; } catch (e) { t = null; }
    return { n: n, ja: t && t.ja ? String(t.ja) : 'あと' + n, en: t && t.en ? String(t.en) : n + ' more to meet first', kind: kind || 'more' };
  }
  /* the game's sets, read defensively (each { id, ja, en, min, gate, needMore }; see the contract) */
  function setsOf(def, c) {
    var list = [];
    try { list = def.sets(c) || []; } catch (e) { console.error('[yaoki] games: ' + def.id + '.sets', e); list = []; }
    return Array.isArray(list) ? list.filter(function (s) { return s && typeof s.id === 'string'; }) : [];
  }
  /* a set's gate: how many more must be met before it can open at all (0 when it has none) */
  function gateOf(s) { var g = Number(s && s.gate); return isFinite(g) && g > 0 ? Math.ceil(g) : 0; }
  /* the ids of the sets still behind their gate (null when none is): their items are dealt in no round */
  function gatedOf(list) {
    var out = null;
    list.forEach(function (s) { if (gateOf(s) > 0) (out = out || {})[s.id] = 1; });
    return out;
  }
  /* why a set that cannot be dealt now is closed, in the order C3 K2 gives: more of its own to meet (the game's need(),
     its count raised to the gate when the gate is the larger: while a game keeps every item of its gated sets closed,
     as 聞きかるた keeps its words until six readings are met, the gate alone is the count), the gate, then what the
     game says one more step of the course brings (needMore), else あと少し. (Today's items never close a set: a round
     with nothing older to reach back to fills up with them, see hand()) */
  function needFor(def, s, n, min, gate, gatedN) {
    if (n < min) {
      var k = min - n;
      if (gate > 0) k = gatedN === 0 ? gate : Math.max(gate, k);
      return needOf(def, k, s, 'more');
    }
    if (gate > 0) return needOf(def, gate, s, 'gate');
    var more = s.needMore;
    if (more && typeof more === 'object' && typeof more.ja === 'string' && typeof more.en === 'string' && more.ja && more.en) return { n: 0, ja: more.ja, en: more.en, kind: 'step' };
    return { n: 0, ja: 'あと少し', en: 'A little more to meet first', kind: 'little' };
  }
  /* each set of a game, with how many of its items are open and whether a round of it can be dealt now at the length
     len (5, 8, 12; else the settings'): [{ id, ja, en, open, n, min, size, need: { n, ja, en, kind } | null, rings,
     hana, best: { c, n, at } | null }]. open: the engine deals the set at that length (so a set shown open can always be
     started); size: how many items that round holds; need: why it cannot be dealt yet (needFor), n 0 for a reason
     without a count */
  function sets(id, app, t, stage, len) {
    var def = registry[id];
    if (!def || typeof def.sets !== 'function') return [];
    t = t || today();
    var c = ctx(def, { stage: stage }, app, t);
    var all = itemsOf(def, c);
    var ok = openTest(c);
    var G = games(app);
    var list = setsOf(def, c);
    var count = {};
    all.forEach(function (x) { if (ok(x)) count[x.set] = (count[x.set] || 0) + 1; });
    /* the open items of the sets behind a gate, all together (none: the game keeps them closed until it opens) */
    var gatedN = 0;
    list.forEach(function (s) { if (gateOf(s) > 0) gatedN += count[s.id] || 0; });
    var L = lenOk(len) || G.settings.len;
    return list.map(function (s) {
      var n = count[s.id] || 0;
      var min = s.min || 4;
      var gate = gateOf(s);
      /* the round itself, as Round would deal it (a game may list its items by what is asked: Daruma's three-option
         words), so open and deal never disagree */
      var d = !gate && n >= min ? deal(id, { mode: 'set', set: s.id, stage: c.stage, len: L }, app, t) : null;
      var k = key(id, c.stage, s.id);
      var ring = (G.rings[k] || []).length;
      var b = G.bests[k];
      return { id: s.id, ja: s.ja, en: s.en, open: !!d, n: n, min: min, size: d ? d.items.length : 0, need: d ? null : needFor(def, s, n, min, gate, gatedN), rings: ring, hana: ring >= 3, best: b ? { c: b[0], n: b[1], at: b[2] } : null };
    });
  }

  /* ---------- a deal ---------- */
  function clashes(def, x, chosen) {
    if (typeof def.clash !== 'function' || !chosen.length) return false;
    try { return !!def.clash(x, chosen); } catch (e) { return false; }
  }
  /* how many items a round of the game holds: the length asked (5, 8, 12), else the settings', scaled by the game */
  function lenOf(def, reqLen, G) {
    var L = lenOk(reqLen) || G.settings.len;
    return Math.max(1, Math.round(def.lenScale ? def.lenScale(L) : L));
  }
  /* a round as it is dealt: take(x, gold) puts an item in when there is room (room), it is open and eligible (ok), not
     in yet, not one more met today than a third of a round of len allows, and it does not clash with those in. An
     item turned away by that third alone waits (late): fill(n) takes them after all, in the order they came, until the
     round holds n, so a round with too little older to reach back to (the first day of words: p-ka-1) is filled up
     to its smallest size with today's, rather than not dealt at all, while any longer round keeps the rule. The deal
     and weakKeys() both count through it, so a weak round offered is a weak round dealt */
  function hand(def, ok, t, len, room) {
    var h = { chosen: [], gold: [], late: [] };
    var picked = {};
    var capToday = Math.ceil(len / 3);
    var nToday = 0;
    var put = function (x, isGold, fresh) {
      h.chosen.push(x);
      h.gold.push(!!isGold);
      picked[x.key] = 1;
      if (fresh) nToday += 1;
    };
    h.take = function (x, isGold) {
      if (!x || h.chosen.length >= room || own(picked, x.key) || !ok(x)) return false;
      var fresh = !x.review && x.at === t;
      if (fresh && nToday >= capToday) { h.late.push({ x: x, gold: !!isGold }); return false; }
      if (clashes(def, x, h.chosen)) return false;
      put(x, isGold, fresh);
      return true;
    };
    /* gold: may a late gold item be taken (a weak round's are all gold; another round's gold keeps to its quarter) */
    h.fill = function (n, gold) {
      for (var i = 0; i < h.late.length && h.chosen.length < Math.min(n, room); i++) {
        var e = h.late[i];
        if (own(picked, e.x.key) || (e.gold && !gold) || clashes(def, e.x, h.chosen)) continue;
        put(e.x, e.gold, true);
      }
    };
    return h;
  }
  /* the weak spots open now, the oldest miss first (then by key): the order a weak round takes them in */
  function weakOrder(all, ok, weak) {
    var lastMiss = function (x) { return weak[x.key][2]; };
    /* (a Set of the keys: the hub deals every set of every game, and this runs over all of a game's items each time) */
    var keys = new Set(Object.keys(weak));
    if (!keys.size) return [];
    return all.filter(function (x) { return keys.has(x.key) && ok(x); }).sort(function (a, b) { var p = lastMiss(a), q = lastMiss(b); return p < q ? -1 : p > q ? 1 : a.key < b.key ? -1 : a.key > b.key ? 1 : 0; });
  }
  /* the items a round may take from: every item, less those of a set still behind its gate (sets()) */
  function dealable(def, c) {
    var all = itemsOf(def, c);
    var gated = gatedOf(setsOf(def, c));
    return gated ? all.filter(function (x) { return !own(gated, x.set); }) : all;
  }
  function dealWith(def, req, app, t, c) {
    var G = games(app);
    var len = lenOf(def, req.len, G);
    var seed = def.id + ':' + t + ':' + G.plays;
    var mode = MODES.indexOf(req.mode) >= 0 ? req.mode : 'mix';
    var all = dealable(def, c);
    var ok = openTest(c);
    var weak = G.weak[def.id] || {};
    var Nn = N();
    var h = hand(def, ok, t, len, len);
    var chosen = h.chosen;
    var gold = h.gold;
    var cursors = {};
    var take = h.take;
    /* a rotation: the list in a fixed order, from the cursor on, wrapping once; the cursor moves past the last taken */
    var rotate = function (list, ck) {
      var n = list.length;
      if (!n || chosen.length >= len) return;
      var ord = Nn.order(n, ck);
      var start = (G.cur[ck] || 0) % n;
      var last = -1;
      for (var s = 0; s < n && chosen.length < len; s++) {
        var pos = (start + s) % n;
        if (take(list[ord[pos]], false)) last = pos;
      }
      if (last >= 0) cursors[ck] = (last + 1) % n;
    };
    var lastMiss = function (x) { return weak[x.key][2]; };
    var weakOpen = weakOrder(all, ok, weak);

    /* 1. gold: weak spots */
    if (mode === 'weak') {
      weakOpen.forEach(function (x) { take(x, true); });
    } else if (mode !== 'day') {
      /* (the warm-up takes no gold: its deck is the day's own kanji, and its はなまる is that day's.)
         A set round's gold comes from the set itself: its rings and best are the set's */
      var scope = mode === 'set' ? weakOpen.filter(function (x) { return x.set === req.set; }) : weakOpen;
      var older = scope.filter(function (x) { return lastMiss(x) < t; });
      var list = req.again ? scope.filter(function (x) { return lastMiss(x) === t; }).concat(older) : older;
      var room = Math.floor(len / 4);
      for (var i = 0; i < list.length && room > 0; i++) if (take(list[i], true)) room -= 1;
    }
    /* 2 to 4: the mode's own choice */
    if (mode === 'set') {
      rotate(all.filter(function (x) { return x.set === req.set; }), key(def.id, c.stage, req.set));
    } else if (mode === 'mix') {
      var learnt = all.filter(function (x) { return !x.review; });
      /* spaced: met 1, 3, 7, 14 and 30 days ago (a day either way, never today), up to two of each age */
      var spaced = 0;
      var half = Math.ceil(len / 2);
      /* each item's age in days, worked out once per date met (thousands of items share a few hundred dates) */
      var ages = {};
      var ageOf = function (d) { if (!own(ages, d)) ages[d] = Nn.diff(d, t); return ages[d]; };
      AGES.forEach(function (age) {
        var cand = learnt.filter(function (x) { if (!isDate(x.at)) return false; var d = ageOf(x.at); return d >= Math.max(1, age - 1) && d <= age + 1; });
        var ord = Nn.order(cand.length, seed + ':' + age);
        var got = 0;
        for (var j = 0; j < cand.length && got < 2 && spaced < half; j++) if (take(cand[ord[j]], false)) { got += 1; spaced += 1; }
      });
      rotate(learnt, key(def.id, c.stage, 'mix'));
      /* the earlier levels only while the round is short */
      rotate(all.filter(function (x) { return x.review; }), key(def.id, c.stage, 'rv'));
    } else if (mode === 'day') {
      var deck = [];
      try { deck = typeof def.warm === 'function' ? def.warm(c, String(req.day || '')) || [] : []; } catch (e) { console.error('[yaoki] games: ' + def.id + '.warm', e); deck = []; }
      deck.forEach(function (x) { if (x && !x.key) x.key = x.src; take(x, false); });
    }
    /* 6. too few to play: null (fewer than 4, or than the round's own length when it is shorter: 飛び石's three
       sentences; fewer than 3 weak spots), once today's items that only the third turned away have filled what they
       can. Else in a seeded order, no two gold side by side */
    var least = mode === 'weak' ? 3 : Math.min(4, len);
    if (chosen.length < least) h.fill(least, mode === 'weak');
    if (chosen.length < least) return null;
    var ord2 = Nn.order(chosen.length, seed + ':o');
    return { items: spread(ord2.map(function (k) { return { item: chosen[k], gold: gold[k] }; })), cursors: cursors };
  }
  /* the seeded order, with as little moved as needed so that no two gold items are side by side (when there are
     enough others to keep them apart; a weak round is all gold) */
  function spread(items) {
    var g = items.filter(function (e) { return e.gold; }).length;
    var n = items.length - g;
    if (g < 2 || !n || g > n + 1) return items;
    var rest = items.slice();
    var out = [];
    var last = false;
    var find = function (want) { for (var i = 0; i < rest.length; i++) if (rest[i].gold === want) return i; return 0; };
    while (rest.length) {
      var gl = rest.filter(function (e) { return e.gold; }).length;
      var nl = rest.length - gl;
      var i = 0;
      /* a gold item next only when the last was not gold and the golds left still fit between the others */
      if (rest[0].gold) { if (last || gl - 1 > nl) i = find(false); }
      else if (gl > nl) i = find(true);
      out.push(rest.splice(i, 1)[0]);
      last = out[out.length - 1].gold;
    }
    return out;
  }
  /* the items of a round: { items: [{ item, gold }], cursors } in the order they are shown, or null when there are too
     few open (fewer than 4, or than a shorter round's length; fewer than 3 weak spots for mode weak).
     req: { mode, set, day, stage, len, again } */
  function deal(id, req, app, t) {
    var def = registry[id];
    if (!def) return null;
    req = req || {};
    t = t || today();
    return dealWith(def, req, app, t, ctx(def, req, app, t));
  }

  /* ---------- a round ---------- */
  function round(id, req, app, t) {
    var def = registry[id];
    if (!def) return null;
    req = clone(req || {});
    t = t || today();
    var c = ctx(def, req, app, t);
    var d = dealWith(def, req, app, t, c);
    if (!d) return null;
    var G = games(app);
    var R = {
      id: id, req: req, def: def, today: t, ctx: c,
      items: d.items.map(function (e) { return { item: e.item, gold: e.gold, shows: 0, out: '', wrong: [], hinted: false, slipped: false }; }),
      queue: d.items.map(function (_, i) { return i; }),
      pos: -1, run: 0, best: 0, falls: 0, lastFall: -9, clean: 0, kiai: 0, stars: 0, grads: [],
      weak: clone(G.weak[id] || {}), cursors: d.cursors, noSound: 0,
    };
    /* the round is the game's to read (never to change) through its context: ctx.R.items, ctx.R.queue, ctx.R.pos */
    c.R = R;
    return R;
  }
  /* the items of the showings still to come after the one up now, in queue order, each once and never the one up now
     (kai's field takes the next two pairs' right options; karuta's mat is topped up from them) */
  function upcoming(R, n) {
    var out = [];
    var seen = {};
    var cur = current(R);
    if (cur) seen[cur.item.key] = 1;
    for (var p = Math.max(0, R.pos + 1); p < R.queue.length && out.length < (n == null ? Infinity : n); p++) {
      var s = R.items[R.queue[p]];
      if (!own(seen, s.item.key)) { seen[s.item.key] = 1; out.push(s.item); }
    }
    return out;
  }
  /* the next showing (a comeback included), or null at the end */
  function advance(R) {
    R.pos += 1;
    if (R.pos >= R.queue.length) { R.pos = R.queue.length; return null; }
    var slot = R.items[R.queue[R.pos]];
    slot.shows += 1;
    slot.hinted = false;
    slot.slipped = false;
    return slot;
  }
  function current(R) { return R && R.pos >= 0 && R.pos < R.queue.length ? R.items[R.queue[R.pos]] : null; }
  /* an answer or a hint on the showing up now. kind: right | slip | miss | hint | nosound. Returns the events:
     star, grad, kiai, cheer { step }, last, fall | wobble, comeback { after } */
  function mark(R, kind, info) {
    info = info || {};
    var slot = current(R);
    if (!slot) return [];
    var ev = [];
    var k = slot.item.key;
    var w = R.weak;
    var hit = function () { var e = w[k] || [0, 0, R.today]; w[k] = [Math.min(99, e[0] + 1), 0, R.today]; };
    if (kind === 'hint') { slot.hinted = true; R.run = 0; }
    else if (kind === 'slip') { slot.slipped = true; R.run = 0; hit(); }
    else if (kind === 'nosound') { R.noSound += 1; }
    else if (kind === 'right') {
      var plain = !slot.hinted && !slot.slipped;
      if (plain && slot.shows === 1) {
        slot.out = 'clean';
        R.clean += 1;
        R.run += 1;
        if (slot.gold) { R.stars += 1; ev.push({ name: 'star' }); }
        if (own(w, k)) {
          var s = Math.min(3, w[k][1] + 1);
          if (s >= 3) { delete w[k]; R.grads.push(k); ev.push({ name: 'grad' }); } else w[k] = [w[k][0], s, w[k][2]];
        }
      } else if (plain) {
        slot.out = 'kiai';
        R.kiai += 1;
        R.run += 1;
        ev.push({ name: 'kiai' });
      } else {
        slot.out = 'ok';
        R.run = 0;
      }
      if (R.run === 5) ev.push({ name: 'cheer', step: 1 });
      else if (R.run === 10) ev.push({ name: 'cheer', step: 2 });
      R.best = Math.max(R.best, R.run);
      if (R.pos >= R.queue.length - 1) ev.push({ name: 'last' });
    } else if (kind === 'miss') {
      R.run = 0;
      R.falls += 1;
      slot.wrong.push(info.wrong == null ? '' : String(info.wrong));
      hit();
      ev.push({ name: R.pos - R.lastFall <= 3 ? 'wobble' : 'fall' });
      R.lastFall = R.pos;
      if (slot.shows === 1) {
        slot.out = 'miss';
        /* back after two others, fewer at the end, never past it */
        var at = Math.min(R.pos + 3, R.queue.length);
        R.queue.splice(at, 0, R.queue[R.pos]);
        ev.push({ name: 'comeback', after: at - R.pos - 1 });
      } else slot.out = 'out';
    }
    return ev;
  }
  function labelOf(def, item) {
    try { var l = def.label ? def.label(item) : null; if (l) return { ja: String(l.ja || ''), right: String(l.right || ''), en: String(l.en || '') }; } catch (e) {}
    return { ja: item.src, right: '', en: '' };
  }
  function capWeak(w) { return weakOne(w || {}); }
  var RANK = { out: 0, kiai: 1, miss: 1, ok: 2, clean: 3 };
  /* the end of a round: the new app.games (Round writes it whole), the notebook entries (Round calls props.miss for
     each) and the result the sheet shows */
  function finish(R, app, t) {
    t = t || R.today || today();
    var def = R.def;
    var id = R.id;
    var G = clone(games(app));
    var of = R.items.length;
    var share = of ? R.clean / of : 0;
    var tier = share >= 0.8 ? 0 : share >= 0.6 ? 1 : 2;
    var mode = MODES.indexOf(R.req.mode) >= 0 ? R.req.mode : 'mix';
    /* counted: every round dealt (the deal's own least, Math.min(4, len), keeps one meaningful: 飛び石's three
       sentences, a set's first four), but not a weak round, nor one with a read shown as text. A round not counted
       sets no record at all: no ring, no best, not the longest run (C3 K1) */
    var counted = of > 0 && mode !== 'weak' && R.noSound === 0;
    var stage = R.ctx ? R.ctx.stage : '';
    G.plays = Math.min(1e6, G.plays + 1);
    G.last = t;
    G.weak[id] = capWeak(R.weak);
    Object.keys(R.cursors || {}).forEach(function (k) { G.cur[k] = R.cursors[k]; });
    /* rings: a counted set round at たいへんよくできました, at most one a day, the 3 newest; three is the set's はなまる */
    var ring = null;
    if (mode === 'set' && R.req.set) {
      var rk = key(id, stage, R.req.set);
      var dates = (G.rings[rk] || []).slice();
      var before = dates.length;
      var added = false;
      if (counted && tier === 0 && dates.indexOf(t) < 0) { dates.push(t); dates.sort(); dates = dates.slice(-3); G.rings[rk] = dates; added = true; }
      ring = { key: rk, n: dates.length, hana: dates.length >= 3, added: added, got: added && before < 3 && dates.length >= 3 };
    }
    /* the best is kept from the first counted round, but it is a new best only with at least one item right first time
       (a first round of 0 / 8 is no 自己ベスト, p-hub-8; the hub shows no best of 0) */
    var best = null;
    if (counted && (mode === 'set' || mode === 'mix')) {
      var bk = key(id, stage, mode === 'set' ? R.req.set : 'mix');
      var old = G.bests[bk];
      var better = !old || R.clean / of > old[0] / old[1];
      if (better) G.bests[bk] = [R.clean, of, t];
      best = { key: bk, c: better ? R.clean : old[0], n: better ? of : old[1], isNew: better && R.clean > 0 };
    }
    var oldRun = G.runs[id] || 0;
    var newRun = counted && R.best > oldRun;
    if (newRun) G.runs[id] = Math.min(99, R.best);
    /* the day's はなまる: a warm-up at たいへんよくできました, for each of its plan dates stamped before today */
    var day = null;
    if (mode === 'day' && R.req.day) {
      var ds = String(R.req.day).split('+').filter(isDate);
      var got = false;
      if (tier === 0) ds.forEach(function (d) { var sd = isDate(G.stamped[d]) ? G.stamped[d] : d; if (sd < t) { G.hana[d] = 1; got = true; } });
      day = { dates: ds, hana: got, name: dayName(app, R.req.day) };
    }
    /* the notebook: items missed on both their showings, in the order they went out, at most 3 that the notebook asks
       the same way; the others stay on the weak list */
    var outs = [];
    R.queue.forEach(function (si, p) { var s = R.items[si]; if (s.out === 'out' && R.queue.lastIndexOf(si) === p) outs.push(s); });
    var notebook = [];
    var nbLabels = [];
    outs.forEach(function (s) {
      if (notebook.length >= 3) return;
      var e = null;
      try { e = def.notebook ? def.notebook(s.item, s.wrong[s.wrong.length - 1] || '') : null; } catch (er) { e = null; }
      if (e && typeof e.src === 'string') { notebook.push({ src: e.src, wrong: String(e.wrong == null ? '' : e.wrong) }); nbLabels.push(labelOf(def, s.item)); }
    });
    var byKey = {};
    R.items.forEach(function (s) { byKey[s.item.key] = s.item; });
    var list = R.items.map(function (s, i) { return { i: i, label: labelOf(def, s.item), mark: s.out || 'clean', src: s.item.src }; });
    list.sort(function (a, b) { return (RANK[a.mark] - RANK[b.mark]) || a.i - b.i; });
    var result = {
      tier: tier, clean: R.clean, of: of, run: R.best, newRun: newRun && R.best > 0, kiai: R.kiai, stars: R.stars, falls: R.falls,
      grads: R.grads.map(function (k) { return byKey[k] ? labelOf(def, byKey[k]) : { ja: k, right: '', en: '' }; }),
      notebook: nbLabels, ring: ring, best: best, day: day, noSound: R.noSound, counted: counted, mode: mode,
      list: list.map(function (e) { return { ja: e.label.ja, right: e.label.right, en: e.label.en, mark: e.mark, src: e.src }; }),
    };
    return { result: result, games: sanitize(G) || G, notebook: notebook };
  }
  /* Quit: only the weak list changes */
  function abandon(R, app) {
    var G = clone(games(app));
    G.weak[R.id] = capWeak(R.weak);
    return sanitize(G) || G;
  }

  /* the weak spots a weak round of the game (in its stage) can take now, by key: counted through the weak deal's own
     take rule (hand()), in its order, with no limit of length, so that 3 or more is always a weak round dealt and fewer
     is none (deal() gives null). Two weak spots that clash count once, and no more met today than a third of the round
     allows unless the round would be too short without them (fill). len: the round's length as asked (5, 8, 12), else
     the settings'. before: only those missed before today (a weak round takes them first). And is a game open at all
     (a mix round can be dealt)? */
  function weakKeys(id, app, t, stage, before, len) {
    var def = registry[id];
    if (!def) return [];
    t = t || today();
    var c = ctx(def, { stage: stage }, app, t);
    var G = games(app);
    var weak = G.weak[id] || {};
    var ok = openTest(c);
    var h = hand(def, ok, t, lenOf(def, len, G), Infinity);
    weakOrder(dealable(def, c), ok, weak).forEach(function (x) { if (!before || weak[x.key][2] < t) h.take(x, true); });
    if (h.chosen.length < 3) h.fill(3, true);
    return h.chosen.map(function (x) { return x.key; });
  }
  /* the hub's 苦手 count of one stage, and Round's 苦手を練習: weakKeys (the keys, for a game whose stages share them:
     聞きかるた's ことば and 文 ask the same words) */
  function weakCount(id, app, t, stage, before, len) { return weakKeys(id, app, t, stage, before, len).length; }
  function openGame(id, app, t, stage) {
    var def = registry[id];
    return !!(def && def.ready && !def.hidden && deal(id, { mode: 'mix', stage: stage }, app, t));
  }

  /* ---------- the pick: the hub's 今日の一局 and Today's ひと息 ---------- */
  function md(d) { var p = d.split('-'); return +p[1] + '月' + +p[2] + '日'; }
  function short(d) { return N().fmt.short(d); }
  /* how a warm-up names its plan days (one date, or two joined with '+'): by date, as the path dates a day done on
     its own date; by its place on the path (第1週・5日目, as Today heads it) when a day was done on another date, early
     or late, so that the name and "a day later", counted from when it was done, never disagree (p-hub-6).
     Returns { ja: '11月26日の漢字' | '第1週・5日目の漢字', en: 'The kanji of 26 Nov' | 'The kanji of week 1, day 5' } */
  function dayName(app, day) {
    var ds = String(day == null ? '' : day).split('+').filter(isDate).sort();
    if (!ds.length) return { ja: '', en: '' };
    var plan = app && app.plan;
    var G = games(app);
    var at = {};
    if (plan && Array.isArray(plan.days)) plan.days.forEach(function (x, i) { if (x && isDate(x.d) && !own(at, x.d)) at[x.d] = i; });
    var place = ds.every(function (d) { return own(at, d); }) && ds.some(function (d) { return isDate(G.stamped[d]) && G.stamped[d] !== d; });
    var a = ds[0];
    var b = ds[ds.length - 1];
    if (!place) {
      if (ds.length === 1) return { ja: md(a) + 'の漢字', en: 'The kanji of ' + short(a) };
      return { ja: (a.slice(5, 7) === b.slice(5, 7) ? md(a) + '・' + +b.slice(8) + '日' : md(a) + '・' + md(b)) + 'の漢字', en: 'The kanji of ' + short(a) + ' and ' + short(b) };
    }
    var wk = function (d) { return Math.floor(at[d] / 7) + 1; };
    var dw = function (d) { return (at[d] % 7) + 1; };
    if (ds.length === 1) return { ja: '第' + wk(a) + '週・' + dw(a) + '日目の漢字', en: 'The kanji of week ' + wk(a) + ', day ' + dw(a) };
    if (wk(a) === wk(b)) return { ja: '第' + wk(a) + '週・' + dw(a) + '・' + dw(b) + '日目の漢字', en: 'The kanji of week ' + wk(a) + ', days ' + dw(a) + ' and ' + dw(b) };
    return { ja: '第' + wk(a) + '週・' + dw(a) + '日目と第' + wk(b) + '週・' + dw(b) + '日目の漢字', en: 'The kanji of week ' + wk(a) + ', day ' + dw(a) + ' and week ' + wk(b) + ', day ' + dw(b) };
  }
  /* the warm-up's line: its days, how long ago they were done (sd: when the later was done), and its はなまる, whose
     rule is the result's top tier, 80% right first time (p-dk-13: not "clean", which says every word) */
  function warmWhy(app, day, sd, t) {
    var name = dayName(app, day);
    var n = Math.max(1, N().diff(sd, t));
    var two = String(day).indexOf('+') >= 0;
    return { ja: name.ja, en: name.en + ', ' + (n === 1 ? 'a day later' : n + ' days later') + '. Get 8 in 10 right first time and ' + (two ? 'their 済 get' : 'its 済 gets') + ' a はなまる.' };
  }
  /* the round to suggest: the warm-up (yesterday's kanji, after sleep), else the game with the most weak spots (3 or
     more), else a spaced mix of the open games in turn. Returns { g, mode, set, day, stage, why: { ja, en } } (a mix
     also early: true when it holds the earlier levels alone), or null when no game is open */
  function pick(app, t) {
    t = t || today();
    var G = games(app);
    var Nn = N();
    var dar = registry.daruma;
    var plan = app && app.plan;
    if (dar && dar.ready && typeof dar.warm === 'function' && plan && Array.isArray(plan.days)) {
      var days = plan.days;
      var cands = [];
      days.forEach(function (x, i) {
        if (!x || x.t !== 0 || !(x.k || []).length || !Nn.done(x) || own(G.hana, x.d)) return;
        var sd = isDate(G.stamped[x.d]) ? G.stamped[x.d] : x.d;
        if (sd >= t || Nn.diff(sd, t) > 7) return;
        cands.push({ i: i, d: x.d, sd: sd });
      });
      cands.sort(function (a, b) { return a.sd < b.sd ? 1 : a.sd > b.sd ? -1 : b.i - a.i; });
      var size = function (day) { var dl = deal('daruma', { mode: 'day', day: day }, app, t); return dl ? dl.items.length : 0; };
      for (var c = 0; c < cands.length; c++) {
        var x = cands[c];
        if (size(x.d) >= 5) return { g: 'daruma', mode: 'day', set: '', day: x.d, stage: '', why: warmWhy(app, x.d, x.sd, t) };
        for (var j = x.i - 1; j >= 0; j--) {
          var y = days[j];
          if (!y || y.t !== 0 || !(y.k || []).length || !Nn.done(y)) continue;
          var both = x.d + '+' + y.d;
          if (size(both) >= 5) return { g: 'daruma', mode: 'day', set: '', day: both, stage: '', why: warmWhy(app, both, x.sd, t) };
          break;
        }
      }
    }
    var ready = list().filter(function (d) { return d.ready; });
    var best = null;
    ready.forEach(function (d) {
      (d.stages && d.stages.length ? d.stages.map(function (s) { return s.id; }) : ['']).forEach(function (st) {
        var n = weakCount(d.id, app, t, st, true);
        if (n >= 3 && (!best || n > best.n)) best = { g: d.id, stage: st, n: n };
      });
    });
    if (best) return { g: best.g, mode: 'weak', set: '', day: '', stage: best.stage, why: { ja: '苦手 ' + best.n, en: best.n + ' weak spots from earlier rounds' } };
    var open = ready.filter(function (d) { return openGame(d.id, app, t); });
    if (!open.length) return null;
    var g = open[G.plays % open.length];
    var st = stageOf(g, '');
    /* a mix of the earlier levels alone (day 1, nothing met from the lessons yet) is not "what you have met" (p-hub-14) */
    var dl = deal(g.id, { mode: 'mix', stage: st }, app, t);
    var early = !!dl && dl.items.every(function (e) { return e.item.review; });
    return { g: g.id, mode: 'mix', set: '', day: '', stage: st, early: early, why: { ja: 'おまかせ', en: early ? 'The earlier levels, to warm up while your lessons begin' : 'A spaced mix of what you have met' } };
  }
  /* start a round: keep the request as games.now and open Round. Call it in the tap (it wakes the sound). On the canvas
     (no go) it does nothing and returns false, so the link the tap was on is followed instead */
  function play(props, req, from) {
    if (!props || typeof props.go !== 'function' || !req || !registry[req.g]) return false;
    try { sound.wake(props.app); } catch (e) {}
    var G = games(props.app);
    var now = { g: req.g, mode: MODES.indexOf(req.mode) >= 0 ? req.mode : 'mix', set: str(req.set), day: str(req.day), stage: str(req.stage), len: lenOk(req.len) || G.settings.len, from: fromOk(from || req.from) || 'Games' };
    write(props, function (g) { g.now = now; return g; });
    props.go('Round');
    return true;
  }

  /* ---------- the Shell's transient fx: once-only moments ----------
     Not saved, never in a test's address. A screen asks take(screen, app.fx) once, in its constructor, and keeps the
     answer, so a re-render never plays it again */
  var fxId = 0;
  var taken = {};
  function weekOf(x, i) { return x.wk || Math.floor(i / 7) + 1; }
  /* do two lists of plan days hold the same days, part for part (their progress aside)? */
  function sameDays(a, b) {
    if (a.length !== b.length) return false;
    var list = function (v) { return Array.isArray(v) ? v.join(',') : ''; };
    for (var i = 0; i < a.length; i++) {
      var x = a[i];
      var y = b[i];
      if (!x || !y) { if (x !== y) return false; continue; }
      if (x.d !== y.d || x.t !== y.t || x.g !== y.g || x.r !== y.r || x.l !== y.l || list(x.k) !== list(y.k) || list(x.w) !== list(y.w)) return false;
    }
    return true;
  }
  /* the N1 Shell's save(patch), inside its setState: when the plan's days rose (compared by date, so a re-plan is safe),
     games.stamped and games.last are kept and the patch carries fx = { id, at, rose: { d, keys } | null, day: d | null,
     week: { wk, d0 } | null }. A notebook review that ended (patch.rev) also sets games.last. Errors: patch unchanged */
  function onSave(state, patch) {
    try {
      if (!isObj(patch)) return patch;
      var t = today();
      var Nn = N();
      var G = clone(games({ games: own(patch, 'games') ? patch.games : state && state.games }));
      var changed = false;
      var rose = null;
      var dayDone = null;
      var week = null;
      var replan = false;
      var oldPlan = state && state.plan;
      var newPlan = patch.plan;
      /* a re-plan (N.replan, the goal screen) is no work done, even where a kept day now counts as done because its
         unfinished parts went to later days: it changes what the days hold, and progress (N.mark) never does. Nothing
         is compared then: no stamp, no last, no fx */
      if (isObj(newPlan) && isObj(oldPlan) && Array.isArray(newPlan.days) && Array.isArray(oldPlan.days)) replan = newPlan.set !== oldPlan.set || newPlan.exam !== oldPlan.exam || newPlan.pace !== oldPlan.pace || !sameDays(oldPlan.days, newPlan.days);
      if (!replan && isObj(newPlan) && isObj(oldPlan) && Array.isArray(newPlan.days) && Array.isArray(oldPlan.days)) {
        var old = {};
        oldPlan.days.forEach(function (x) { if (x && x.d) old[x.d] = x; });
        var weeks = {};
        newPlan.days.forEach(function (x, i) {
          if (!x || !x.d) return;
          var wk = weekOf(x, i);
          (weeks[wk] = weeks[wk] || []).push(x);
          var o = old[x.d];
          if (!o) return;
          var p = x.p || {};
          var q = o.p || {};
          var keys = [];
          if (p.g >= 3 && !(q.g >= 3)) keys.push('g');
          ['k', 'r', 'l', 't', 'v'].forEach(function (k) { if (p[k] >= 1 && !(q[k] >= 1)) keys.push(k); });
          if (keys.length && !rose) rose = { d: x.d, keys: keys };
          if (Nn.done(x) && !Nn.done(o)) {
            if (G.stamped[x.d] !== t) { G.stamped[x.d] = t; changed = true; }
            if (!dayDone) dayDone = x.d;
          }
        });
        Object.keys(weeks).forEach(function (wk) {
          var ds = weeks[wk];
          if (ds.length !== 7 || week) return;
          var all = function (get) { return ds.every(function (x) { var y = get(x); return y && (Nn.done(y) || Nn.empty(y)); }) && ds.some(function (x) { var y = get(x); return y && Nn.done(y); }); };
          if (all(function (x) { return x; }) && !all(function (x) { return old[x.d]; })) week = { wk: +wk, d0: ds[0].d };
        });
        if ((rose || dayDone || week) && G.last !== t) { G.last = t; changed = true; }
      }
      if (own(patch, 'rev') && JSON.stringify(patch.rev) !== JSON.stringify(state ? state.rev : undefined) && G.last !== t) { G.last = t; changed = true; }
      var out = patch;
      if (changed) out = Object.assign({}, patch, { games: sanitize(G) || G });
      if (rose || dayDone || week) out = Object.assign({}, out, { fx: { id: ++fxId, at: Date.now(), rose: rose, day: dayDone, week: week } });
      return out;
    } catch (e) {
      return patch;
    }
  }
  /* fx the first time a screen asks for it, within 10 minutes of it; else null */
  function take(screen, fx) {
    if (!isObj(fx) || !fx.id) return null;
    if (!(Date.now() - (+fx.at || 0) <= 600000)) return null;
    var k = String(screen) + '#' + fx.id;
    if (taken[k]) return null;
    taken[k] = 1;
    return fx;
  }
  /* a welcome back: the learner was last seen working two or more days ago (the Shell puts it in its first state) */
  function welcome(state, t) {
    try {
      t = t || today();
      var g = state && state.games;
      var last = g && isDate(g.last) ? g.last : '';
      if (last && N().diff(last, t) >= 2) return { id: ++fxId, at: Date.now(), welcome: true };
    } catch (e) {}
    return null;
  }

  /* ---------- sound: Yaoki Typing's effects (sfx.js), under the games' setting ---------- */
  var sfxNow = 'quiet';
  var lastOn = 'quiet';
  var voiceUntil = 0;
  var sound = {
    /* the setting to play by: from the app (Round calls it as a round starts), or a value (quiet, all, off) */
    use: function (app) { var s = typeof app === 'string' && SFX.indexOf(app) >= 0 ? app : settings(app).sfx; sfxNow = s; if (s !== 'off') lastOn = s; return s; },
    /* in a tap: wake both outputs (the clips' and the effects'), each made in a tap on an iPhone */
    wake: function (app) {
      if (app) sound.use(app);
      try { if (window.ykSound) window.ykSound.unlock(); } catch (e) {}
      if (sfxNow !== 'off') { try { if (window.TypingSfx) window.TypingSfx.unlock(); } catch (e) {} }
    },
    /* an effect by name (key, miss, clear {streak}, streak {step}, gold, fall, up, jump, spin, duck, smash, swish,
       result {tier}): never when off; key and swish only under ぜんぶ All; never over a clip or within 900 ms of one */
    fx: function (name, opts) {
      if (sfxNow === 'off') return false;
      if ((name === 'key' || name === 'swish') && sfxNow !== 'all') return false;
      if (sound.busy()) return false;
      try { return !!(window.TypingSfx && window.TypingSfx.play(name, opts || {})); } catch (e) { return false; }
    },
    /* a clip started now: effects wait ms (900 by default, Typing's VOICE_T) */
    voice: function (ms) { voiceUntil = Date.now() + (ms == null ? 900 : +ms || 0); },
    busy: function () {
      var s = window.ykSound;
      try { if (s && s.at() >= 0 && s.over() < 0) return true; } catch (e) {}
      return Date.now() < voiceUntil;
    },
    /* the speaker toggle: off, or back to the last setting that was on */
    lastOn: function () { return lastOn; },
  };

  /* ---------- small shared pieces ---------- */
  function hira(s) { return String(s == null ? '' : s).replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); }); }
  /* Yaoki Typing's hanamaruPath (docs/typing/game.js): n scallops round a ring of radius r; its length is
     n * PI * r * sin(PI / n) */
  function hanamaru(r, n) {
    var f = function (v) { return String(Math.round(v * 100) / 100); };
    var step = (2 * Math.PI) / n;
    var a = r * Math.sin(step / 2);
    var d = '';
    for (var i = 0; i < n; i++) {
      var t0 = i * step - Math.PI / 2;
      var t1 = t0 + step;
      if (!i) d += 'M' + f(r * Math.cos(t0)) + ' ' + f(r * Math.sin(t0));
      d += 'A' + f(a) + ' ' + f(a) + ' 0 0 1 ' + f(r * Math.cos(t1)) + ' ' + f(r * Math.sin(t1));
    }
    return d + 'Z';
  }

  window.ykGames = {
    GAMES: GAMES, IDS: IDS, MODES: MODES,
    register: register, def: defOf, list: list,
    today: today, settings: settings,
    met: met, eligible: eligible, ctx: ctx, key: key,
    sets: sets, deal: deal, round: round, advance: advance, current: current, upcoming: upcoming, mark: mark,
    finish: finish, abandon: abandon, weakCount: weakCount, weakKeys: weakKeys, open: openGame, dayName: dayName,
    games: games, write: write, sanitize: sanitize, fresh: fresh,
    pick: pick, play: play,
    onSave: onSave, take: take, welcome: welcome,
    sound: sound,
    order: function (n, k, tiles) { return N().order(n, k, tiles); },
    hira: hira, hanamaru: hanamaru,
  };
})();
