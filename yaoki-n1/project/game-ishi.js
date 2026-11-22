/* Yaoki N1: 飛び石 Stepping stones (SPEC 3.3), the game of 問題6 文の組み立て ★. A sentence has four gaps; its four tiles
 * are the stepping stones of a river. The learner lays all four, then taps わたる, and Yaoki crosses on them. A wrong
 * stone sinks under him exactly where the order went wrong: the right beginning stays (locked, ✓), the other tiles come
 * back, and the learner lays them again (a slip). A second wrong crossing shows the order and its explanation (a miss:
 * the sentence comes back after two others). The skill is planning the whole order before checking it, and knowing which
 * tile lands on ★; checking stone by stone would let the order be found by elimination, so nothing is checked before わたる.
 *
 * Content (game-ishi-data.js, made by yaoki-n1/tools/games/make-ishi.mjs from the bank): every N1 lesson's ★ question
 * (g.<lesson>.s, with its hint) and exam-style order question (g.<lesson>.x2), which join the day after the lesson is met,
 * in sets u1 to u8 by unit; and the N2 and N3 course order questions (x.<course id>), set rv, always open. Each was
 * written with exactly one right order, and the crossing compares the stones with it slot by slot.
 *
 * A showing's state (begin): { ord: option i shows tile ord[i] of the answer order, N.order(4, src, true) on the first
 * showing (the notebook's own order) and another order on the comeback, never the answer order; slots: the option in
 * each of the four slots, or -1; locked: how many slots from the first are fixed (the right beginning after a slip, or
 * a hint); crossings; outcome: '' | 'right' | 'miss'; note: '' | 'slip' | 'hint', what the feedback explains while the
 * showing goes on; k: the first wrong slot of the last wrong crossing; was: the slots as they were crossed; held: on a
 * miss, how many slots were locked before it (the board fills the rest one by one); hinted; taps, idle: the ヒント
 * button waits for 10 s with no tap }.
 * Taps fill the first empty slot (the stone rises) or take a placed tile back (it sinks); わたる needs all four.
 * The board (350 x 140, wordless): the banks, the water, four stone places (the ★ one gold), the stones that rise as the
 * tiles are placed, and Yaoki (0.5) who hops across, sinks where the order broke and climbs back out dripping. Under
 * reduced motion nothing moves: the stones are up or down, Yaoki is on a bank, a stone, or in the water, his face only.
 * Contract: yk-games.js (THE GAME MODULE CONTRACT); the round screen is Round.dc.html. */
(function () {
  'use strict';
  var G = window.ykGames;
  if (!G) return;
  var NS = 'http://www.w3.org/2000/svg';
  var INK = '#1B2440';
  var GOLD = '#F2B43A';
  var HINT_AFTER = 10000;
  var ORD = ['1st', '2nd', '3rd', '4th'];
  var WORD = ['first', 'second', 'third', 'fourth'];
  var NUM = ['', 'one', 'two', 'three'];
  /* A placed tile's look: faded, with its slot's number, and aria-pressed; Round keeps it tappable, so a tap takes it
     back (SPEC 3.3) */
  var PLACED = 'placed';

  /* ---------- the content ---------- */
  var cache = null;
  var cacheBank = null;
  var cacheData = null;
  /* every sentence the game can deal, in the data's order (the rotations are places in it): what stays the same for a
     bank; items() adds the date each was met */
  function all(N, data) {
    if (cache && cacheBank === N.bank && cacheData === data) return cache;
    var out = [];
    var plain = function (s) { return N.plain ? N.plain(String(s == null ? '' : s)) : String(s == null ? '' : s); };
    if (data && Array.isArray(data.n1) && Array.isArray(data.rv)) {
      var at = {};
      N.lessons.forEach(function (l, li) { at[l.id] = li; });
      data.n1.forEach(function (src) {
        var p = String(src).split('.');
        var li = at[p[1]];
        var l = N.lessons[li];
        if (!l || !l.grammar || p.length !== 3) return;
        var q = p[2] === 's' ? l.grammar.star : p[2] === 'x2' ? (l.grammar.exam || [])[2] : null;
        if (!q || !Array.isArray(q.tiles) || q.tiles.length !== 4) return;
        var u = N.unitOf ? N.unitOf(li) : null;
        out.push({ src: src, key: src, set: 'u' + l.unit, li: li, at: null, next: true, group: l.id, level: 'N1', which: p[2], unit: u ? u.en : '', pre: plain(q.pre), post: plain(q.post), tiles: q.tiles.map(plain), star: q.star, hint: p[2] === 's' ? String(q.hint || '') : '', why: String(q.why || '') });
      });
      data.rv.forEach(function (src) {
        var q = N.reviewQ ? N.reviewQ(src) : null;
        if (!q || !q.order || !Array.isArray(q.tiles) || q.tiles.length !== 4) return;
        out.push({ src: src, key: src, set: 'rv', at: null, review: true, group: src, level: q.level || '', which: 'rv', unit: '', pre: plain(q.pre), post: plain(q.post), tiles: q.tiles.map(plain), star: q.star, hint: '', why: String(q.why || '') });
      });
    }
    cache = out;
    cacheBank = N.bank;
    cacheData = data;
    return out;
  }
  /* a unit opens with seven of its sentences met: a round takes one sentence of a lesson (clash) and a lesson has two
     (its ★ and its x2), so seven is the least that always holds four lessons, and four deal a round at every length
     (the three sentences of length 5; at 8 and 12 the engine needs four, yk-games.js dealWith). Three lessons deal only
     the shortest round, so a unit shown open on them could not be started at the default length (8); SPEC 3.3's min 4
     could be two lessons, which deal nothing at all */
  var UNIT_MIN = 7;
  /* the sets as every game names them (C3 K2, p-hi-9): a unit by its topic (the number is in the English line), the
     earlier levels as 復習. needMore: what to meet when a unit's sentences are met but deal no round (one a lesson) */
  var MORE = { ja: 'あと1課で開きます', en: '1 more lesson to meet' };
  function setsOf(N) {
    var units = N.units || (N.bank && N.bank.units) || [];
    return units.map(function (u) { return { id: 'u' + u.n, ja: u.ja, en: 'Unit ' + u.n + ': ' + u.en, min: UNIT_MIN, needMore: MORE }; })
      .concat([{ id: 'rv', ja: '復習 N2・N3', en: 'Review: N2 and N3', min: 4 }]);
  }
  /* a miss's explanation without the order it opens with, which the filled slots already show (p-hi-1): "表明する, や否や,
     記者たちの, 質問が. 辞任を takes…" -> "辞任を takes…" */
  function whyOf(item) {
    var why = String(item.why || '');
    var ord = item.tiles.join(', ') + '. ';
    return why.indexOf(ord) === 0 && why.length > ord.length ? why.slice(ord.length) : why;
  }
  /* the tiles' order on a showing: the notebook's own on the first, another on the comeback; never the answer order */
  function orderOf(N, item, shows) {
    var first = N.order(4, item.src, true);
    if (!(shows >= 2)) return first;
    for (var k = 2; k < 9; k++) { var o = N.order(4, item.src + ':' + k, true); if (o.join() !== first.join()) return o; }
    return first;
  }
  var whole = function (item) { return item.pre + item.tiles.join('') + item.post; };
  var filled = function (st) { return st.slots.filter(function (o) { return o >= 0; }).length; };
  /* the tile in slot s, or '' */
  var tileIn = function (item, st, s) { var o = st.slots[s]; return o >= 0 ? item.tiles[st.ord[o]] : ''; };
  /* the first slot whose tile is not the answer's, or -1 */
  function firstWrong(st) { for (var s = 0; s < 4; s++) if (st.ord[st.slots[s]] !== s) return s; return -1; }
  /* what the notebook keeps as the answer given (as Star.dc.html writes it): the tile on ★, or 順番が違う when that was
     the ★ tile and only the order was off */
  function wrongOf(item, st) {
    var o = st.slots[item.star];
    return o >= 0 && st.ord[o] !== item.star ? item.tiles[st.ord[o]] : '順番が違う';
  }
  /* the sentence as it stands, for a screen reader: the tiles laid read as the text they make, each gap as 空き n (星 n
     for the ★ gap) between pauses: 彼女は責任感が強すぎる、空き1、空き2、星3、空き4、求めようとしない。 */
  function spoken(item, st) {
    var out = item.pre;
    for (var s = 0; s < 4; s++) out += tileIn(item, st, s) || '、' + (s === item.star ? '星' : '空き') + (s + 1) + '、';
    out += item.post;
    return out.replace(/、+/g, '、').replace(/^、/, '').replace(/([。，,！？])、/g, '$1').replace(/、(?=[。，,！？]|$)/g, '');
  }
  /* the feedback's line after a slip (Round joins it to the hint with '. ', so it has no full stop of its own) */
  function slipLine(k) {
    if (k <= 0) return 'The first one is wrong: try again';
    return (k === 1 ? 'The first one is right' : 'The first ' + NUM[k] + ' are right') + ': try the rest again';
  }
  /* the hint waits for 10 s with no tap: a tap makes it wait again (Round offers ヒント once the item has been up 10 s) */
  function waitIdle(ctx, taps) {
    var sh = ctx && ctx.sh;
    if (!sh) return;
    sh.later(function () { sh.set(function (cur) { return cur && cur.taps === taps && !cur.outcome && !cur.idle ? Object.assign({}, cur, { idle: true }) : cur; }); }, HINT_AFTER, true);
  }

  /* ---------- the board ---------- */
  var STONE_X = [98, 150, 202, 254];
  var NEAR = { x: 28, y: 65, at: 'near' };
  var FAR = { x: 322, y: 65, at: 'far' };
  var onStone = function (s) { return { x: STONE_X[s], y: 97, at: 's' + (s + 1) }; };
  var inWater = function (s) { return { x: STONE_X[s], y: 127, at: 'water' }; };
  var tr = function (p, dy) { return 'translate(' + p.x + 'px, ' + (p.y + (dy || 0)) + 'px)'; };
  var ROCK = 'M-18 1C-18-8-9-11 0-11S18-8 18 1 9 12 0 12-18 10-18 1Z';
  var STAR = 'M0 -9l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L0 4.9-5.4 7.8l1.1-6.1-4.5-4.3 6.1-.8z';
  var SPARK = 'M0 -7L1.7 -1.7 7 0 1.7 1.7 0 7-1.7 1.7-7 0-1.7-1.7z';
  var DROP = 'M0 -5C2 -2 3.2 0 3.2 1.6A3.2 3.2 0 0 1-3.2 1.6C-3.2 0-2-2 0-5Z';
  var HIDDEN = { opacity: '0', transform: 'translateY(14px) scale(.6)' };
  var SHOWN = { opacity: '1', transform: 'none' };
  /* what the tests read (board.state()), made afresh with each board */
  var seen = null;

  function el(tag, parent, attrs) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, String(attrs[k]));
    if (parent) parent.appendChild(e);
    return e;
  }
  function stop(e) { if (e && e.getAnimations) e.getAnimations().forEach(function (a) { try { a.cancel(); } catch (er) {} }); }
  function put(e, s) { if (!e) return; stop(e); e.style.opacity = s.opacity; e.style.transform = s.transform; }
  function wave(y, x0, x1, amp) {
    var d = 'M' + x0 + ' ' + y;
    for (var x = x0; x < x1; x += 20) d += 'q5 ' + (-amp) + ' 10 0t10 0';
    return d;
  }

  function mount(host, api) {
    var M = window.ykMotion;
    /* The board's own motion group, not the round's: Round snaps its group when a tap comes while it is busy, and the
       snap rushes whatever starts in the next 160 ms to its end. A learner who lays the last tile and taps わたる while
       that stone is still rising would never see the crossing. Round's snap still reaches the board (finish), which
       ends its motion without the rush; destroy() cancels the group */
    var m = M && M.group ? M.group() : api.motion;
    var own = m !== api.motion;
    var W = api.w;
    var H = api.h;
    var reduced = !!api.reduced;
    var easeIn = M ? M.ease.in : 'ease-in';
    var dead = false;
    seen = { trail: [], placed: 0, unplaced: 0, hints: 0 };
    var svg = el('svg', null, { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true', focusable: 'false' });
    svg.style.display = 'block';
    svg.style.overflow = 'hidden';
    host.appendChild(svg);
    /* the river, behind: it fades in with the first item */
    var river = el('g', svg, {});
    /* the far shore, low behind the water, with a few tufts */
    el('path', river, { d: 'M40 71C84 60 128 63 176 61S262 62 310 71Z', fill: '#E1F0D8' });
    el('path', river, { d: 'M112 64q2-6 4 0M118 64q2-4 4 0M206 62q2-6 4 0M212 62q2-4 4 0', fill: 'none', stroke: '#A8CF96', 'stroke-width': 1.6, 'stroke-linecap': 'round' });
    el('rect', river, { x: 0, y: 70, width: W, height: H - 70, fill: '#D3EAF8' });
    el('path', river, { d: wave(84, 60, 290, 2.5), fill: 'none', stroke: '#B4DAF1', 'stroke-width': 2, 'stroke-linecap': 'round' });
    el('path', river, { d: wave(97, 70, 280, 2.5), fill: 'none', stroke: '#B4DAF1', 'stroke-width': 2, 'stroke-linecap': 'round', opacity: '.7' });
    /* the four places, dashed rings on the water (the ★ one gold) */
    var rings = STONE_X.map(function (x) { return el('ellipse', river, { cx: x, cy: 113, rx: 17, ry: 4.5, fill: 'none', stroke: '#A3CDEB', 'stroke-width': 2, 'stroke-dasharray': '4 3' }); });
    /* the stones: each rises from the water as its slot is filled */
    var stones = STONE_X.map(function (x) {
      var g = el('g', svg, { transform: 'translate(' + x + ' 104)' });
      var s = el('g', g, {});
      s.style.transformOrigin = '0px 12px';
      var rim = el('path', s, { d: ROCK, fill: 'none', stroke: GOLD, 'stroke-width': 6, 'stroke-linejoin': 'round' });
      el('path', s, { d: ROCK, fill: '#A9B2C4', stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' });
      el('ellipse', s, { cx: -1, cy: -4, rx: 11, ry: 4.2, fill: '#C9D0DD' });
      var mark = el('path', s, { d: STAR, transform: 'translate(0 -4) scale(.45)', fill: GOLD, stroke: INK, 'stroke-width': 2.6, 'stroke-linejoin': 'round' });
      put(s, HIDDEN);
      return { s: s, rim: rim, mark: mark, up: false, x: x };
    });
    /* Yaoki: ride moves him about, squash stretches and squashes him at his base, drops drip off him after a fall */
    var ride = el('g', svg, {});
    var squash = el('g', ride, {});
    squash.style.transformOrigin = '0px 0px';
    var y = api.yaoki.draw(squash, { scale: 0.5, x: 0, y: 0, look: 'sticker', eyes: 1, motion: m });
    /* he breathes and blinks while he waits (never under reduced motion, nor in a test's stillness) */
    y.idle(true);
    var drops = el('g', ride, {});
    [[-18, -32], [18, -25], [-9, -5]].forEach(function (p) { el('path', drops, { d: DROP, transform: 'translate(' + p[0] + ' ' + p[1] + ')', fill: '#9FD3F5', stroke: INK, 'stroke-width': 1.3 }); });
    drops.style.display = 'none';
    var pos = NEAR;
    ride.style.transform = tr(NEAR);
    /* the water in front: Yaoki in the river is hidden below its line */
    var front = el('g', svg, {});
    el('path', front, { d: 'M50 113H300V' + H + 'H50Z', fill: '#C3E2F5' });
    el('path', front, { d: wave(113, 50, 300, 2), fill: 'none', stroke: '#8FC6EA', 'stroke-width': 2, 'stroke-linecap': 'round' });
    /* the banks, over the ends of the water */
    var banks = el('g', svg, {});
    el('path', banks, { d: 'M-4 64H36C46 64 53 67 56 76L59 ' + (H + 4) + 'H-4Z', fill: '#F2E7C9', stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' });
    el('path', banks, { d: 'M' + (W + 4) + ' 64H314C304 64 297 67 294 76L291 ' + (H + 4) + 'H' + (W + 4) + 'Z', fill: '#F2E7C9', stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' });
    el('path', banks, { d: 'M4 64q3-7 6 0M12 64q2-5 5 0M330 64q3-7 6 0M338 64q2-5 5 0', fill: 'none', stroke: '#6FA85C', 'stroke-width': 2, 'stroke-linecap': 'round' });
    el('path', banks, { d: 'M8 84h16M14 96h22M318 88h18M310 100h14', stroke: '#E2D2A6', 'stroke-width': 2, 'stroke-linecap': 'round' });
    /* reeds at the banks' feet */
    el('path', banks, { d: 'M64 118q-1-14 2-24M69 118q1-12-1-20M281 118q1-14-2-24M286 118q-1-11 1-19', fill: 'none', stroke: '#5E9A4E', 'stroke-width': 2, 'stroke-linecap': 'round' });
    el('path', banks, { d: 'M66 94v-7M279 94v-7', stroke: '#9C6B3F', 'stroke-width': 4, 'stroke-linecap': 'round' });
    var fx = el('g', svg, {});
    var star = 0;
    var dripping = false;
    var mark = null;
    /* a run of 5 or 10: he cheers as he is back on the near bank for the next sentence (the crossing has no time left) */
    var cheerNext = '';

    function setStar(k) {
      star = k;
      stones.forEach(function (st, s) { st.rim.style.display = s === k ? '' : 'none'; st.mark.style.display = s === k ? '' : 'none'; });
      rings.forEach(function (r, s) { r.setAttribute('stroke', s === k ? GOLD : '#A3CDEB'); });
    }
    function place(p) { pos = p; stop(ride); ride.style.opacity = '1'; ride.style.transform = tr(p); stop(squash); squash.style.transform = 'none'; }
    function drip(on) { dripping = !!on; drops.style.display = on ? '' : 'none'; }
    function clearFx() { while (fx.firstChild) { stop(fx.firstChild); fx.removeChild(fx.firstChild); } }
    function up(st) { put(st.s, SHOWN); st.up = true; }
    function down(st) { put(st.s, HIDDEN); st.up = false; }
    function rise(st) {
      if (st.up) return Promise.resolve();
      st.up = true;
      if (reduced) { up(st); return Promise.resolve(); }
      stop(st.s);
      return m.anim(st.s, [{ opacity: 0, transform: 'translateY(14px) scale(.6)' }, { opacity: 1, transform: 'translateY(-2px) scale(1.05)', offset: 0.7 }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' });
    }
    function sink(st, ms) {
      if (!st.up) return Promise.resolve();
      st.up = false;
      if (reduced) { down(st); return Promise.resolve(); }
      stop(st.s);
      return m.anim(st.s, [{ opacity: 1, transform: 'none' }, { opacity: 1, transform: 'translateY(6px)', offset: 0.4 }, { opacity: 0, transform: 'translateY(16px) scale(.8)' }], { duration: ms || 150, easing: easeIn });
    }
    /* Yaoki's eyes on the stone of slot s */
    function lookAt(s) {
      var dx = STONE_X[s] - pos.x;
      var dy = 104 - (pos.y - 26);
      y.look(Math.max(-1, Math.min(1, dx / 110)), Math.max(-1, Math.min(1, dy / 60)));
    }
    /* his line in a bubble over him (the board holds no words: the bubble is DOM in the round's fly layer) */
    function say(p, text, ms) { if (text) api.bubble(p.x + 4, p.y - 48, text, ms || 1000); }
    /* one hop from where he is to p, an arc h units over the line between them, a stretch on the way up and a squash
       as he lands; resolves when he lands (false when the motion was cut short) */
    function hop(p, ms, h) {
      var from = pos;
      pos = p;
      var keys = [];
      for (var i = 0; i <= 8; i++) {
        var t = i / 8;
        var x = from.x + (p.x - from.x) * t;
        var v = from.y + (p.y - from.y) * t - 4 * h * t * (1 - t);
        keys.push({ transform: 'translate(' + x.toFixed(1) + 'px, ' + v.toFixed(1) + 'px)', offset: t });
      }
      var a = m.anim(ride, keys, { duration: ms, easing: 'linear' });
      var b = m.anim(squash, [{ transform: 'none' }, { transform: 'scale(.93, 1.08)', offset: 0.3 }, { transform: 'none', offset: 0.72 }, { transform: 'scale(1.1, .86)', offset: 0.88 }, { transform: 'none' }], { duration: ms, easing: 'ease-out' });
      return Promise.all([a, b]).then(function (r) { return r[0]; });
    }
    function crouch() { return m.anim(squash, [{ transform: 'none' }, { transform: 'scale(1.08, .86)', offset: 0.7 }, { transform: 'scale(1.06, .9)' }], { duration: 70, easing: 'ease-out' }); }
    /* the stones still ahead of him, then the far bank */
    function ahead() {
      var from = pos.at === 'near' ? 0 : /^s\d$/.test(pos.at) ? +pos.at.slice(1) : 4;
      var list = [];
      for (var s = from; s < 4; s++) list.push(onStone(s));
      list.push(FAR);
      return list;
    }
    /* a few particles in the fx layer: sparkles on the ★ stone, a splash of three drops, three bubbles */
    function burst(kind, cx, cy) {
      if (reduced) return;
      var n = kind === 'spark' ? 5 : 3;
      for (var i = 0; i < n; i++) {
        var g = el('g', fx, {});
        var to;
        var dur;
        var delay = 0;
        if (kind === 'spark') {
          el('path', g, { d: SPARK, fill: GOLD, stroke: INK, 'stroke-width': 1.2 });
          var a = -Math.PI / 2 + (i - 2) * 0.62;
          to = [cx + Math.cos(a) * 22, cy + Math.sin(a) * 18];
          dur = 420;
        } else if (kind === 'splash') {
          el('path', g, { d: DROP, fill: '#9FD3F5', stroke: INK, 'stroke-width': 1.2 });
          to = [cx + (i - 1) * 20, cy - 22 + Math.abs(i - 1) * 8];
          dur = 380;
        } else {
          el('circle', g, { r: 3 - i * 0.6, fill: '#FFFFFF', stroke: '#7FB8E0', 'stroke-width': 1.4 });
          to = [cx - 6 + i * 6, cy - 16 - i * 3];
          dur = 420;
          delay = i * 90;
        }
        g.style.opacity = '0';
        m.anim(g, [
          { transform: 'translate(' + cx + 'px, ' + cy + 'px) scale(.3)', opacity: 0 },
          { transform: 'translate(' + ((cx + to[0]) / 2).toFixed(1) + 'px, ' + ((cy + to[1]) / 2 - 4).toFixed(1) + 'px) scale(1)', opacity: 1, offset: 0.45 },
          { transform: 'translate(' + to[0].toFixed(1) + 'px, ' + to[1].toFixed(1) + 'px) scale(.6)', opacity: 0 },
        ], { duration: dur, delay: delay, easing: 'ease-out' }).then((function (n2) { return function () { if (n2.parentNode) n2.parentNode.removeChild(n2); }; })(g));
      }
    }
    /* the はなまる over the sentence card after a clean crossing: DOM in the fly layer, kept inside the frame */
    function hanamaru() {
      clearMark();
      var head = api.find('[data-d="head"]');
      var r = head ? api.rect(head) : null;
      if (!r || !api.layer) return;
      var size = 60;
      var d = document.createElement('div');
      d.setAttribute('aria-hidden', 'true');
      d.style.cssText = 'position: absolute; left: ' + Math.round(Math.min(388 - size, r.x + r.w - size + 6)) + 'px; top: ' + Math.round(Math.max(2, r.y - 16)) + 'px; width: ' + size + 'px; height: ' + size + 'px; pointer-events: none; transform-origin: 50% 50%; transform: rotate(-8deg)';
      var s = el('svg', d, { width: size, height: size, viewBox: '-30 -30 60 60' });
      s.style.display = 'block';
      el('path', s, { d: G.hanamaru(24, 10), fill: 'rgba(255, 255, 255, 0.55)', stroke: '#C7361E', 'stroke-width': 3, 'stroke-linejoin': 'round' });
      el('path', s, { d: 'M-2 0a2 2 0 0 1 4 0a4 4 0 0 1-8 0a6 6 0 0 1 12 0a8 8 0 0 1-16 0a10 10 0 0 1 20 0', fill: 'none', stroke: '#C7361E', 'stroke-width': 2.6, 'stroke-linecap': 'round' });
      api.layer.appendChild(d);
      mark = d;
      if (reduced) return;
      d.style.opacity = '0';
      m.anim(d, [{ opacity: 0, transform: 'scale(.3) rotate(-40deg)' }, { opacity: 1, transform: 'scale(1.12) rotate(-6deg)', offset: 0.6 }, { opacity: 1, transform: 'rotate(-8deg)' }], { duration: 260, delay: 140, easing: 'ease-out' });
    }
    function clearMark(fade) {
      var d = mark;
      mark = null;
      if (!d) return;
      if (!fade || reduced || dead) { stop(d); if (d.parentNode) d.parentNode.removeChild(d); return; }
      stop(d);
      m.anim(d, [{ opacity: 1 }, { opacity: 0 }], { duration: 150 }).then(function () { if (d.parentNode) d.parentNode.removeChild(d); });
    }
    /* the slot of the sentence card (drawn by Round from the view): the board may move it, never change it */
    var slotEl = function (s) { return api.find('[data-yk-slot="' + (s + 1) + '"]'); };

    /* A sequence is a motion with an end state: a tap in the middle of it (finish), the next item (show) or another
       sequence draws that end state at once and the rest of the steps are skipped, so a stone placed during a fall is
       never sunk by the fall's later steps */
    var seq = 0;
    var ending = null;
    var touched = [];
    function settle() {
      var f = ending;
      ending = null;
      seq += 1;
      if (!f) return;
      [ride, squash].concat(stones.map(function (st) { return st.s; })).concat(touched).forEach(stop);
      touched = [];
      clearFx();
      f();
    }
    function begin(end) { settle(); ending = end; return seq; }
    var alive = function (s) { return s === seq && !dead; };
    function done(s) { if (alive(s) && ending) { var f = ending; ending = null; touched = []; f(); } }
    function stonesTo(k) { stones.forEach(function (st, s) { if (s < k) up(st); else down(st); }); }

    var board = {
      yaoki: y,
      intro: function () {
        setStar(0);
        var s = begin(function () { river.style.opacity = '1'; front.style.opacity = '1'; place(NEAR); });
        if (reduced) { done(s); say(NEAR, api.yaoki.LINES.start, 900); return Promise.resolve(); }
        river.style.opacity = '0';
        front.style.opacity = '0';
        ride.style.opacity = '0';
        var a = m.anim(river, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
        var b = m.anim(front, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
        var c = m.anim(ride, [{ opacity: 0, transform: tr(NEAR, -60) }, { opacity: 1, transform: tr(NEAR, -50), offset: 0.15 }, { opacity: 1, transform: tr(NEAR) }], { duration: 320, delay: 60, easing: easeIn });
        return Promise.all([a, b, c]).then(function () {
          if (!alive(s)) return null;
          done(s);
          say(NEAR, api.yaoki.LINES.start, 900);
          return m.anim(squash, [{ transform: 'none' }, { transform: 'scale(1.1, .86)', offset: 0.35 }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
        });
      },
      /* a new showing: the stones go down, Yaoki is back on the near bank, his eyes on the tiles */
      show: function (slot, info) {
        var it = slot.item;
        var s = begin(function () { stones.forEach(down); place(NEAR); drip(false); });
        setStar(it.star);
        clearMark(true);
        y.mood(info.comeback ? 'firm' : 'idle');
        var line = info.i === info.of - 1 && info.of > 1 ? api.yaoki.LINES.last : '';
        if (cheerNext) { line = line || cheerNext; y.act('cheer'); }
        cheerNext = '';
        if (line) say(NEAR, line, 900);
        var any = stones.some(function (st) { return st.up; });
        if (reduced || (pos.at === 'near' && !any)) { done(s); y.look(0.3, 1); return Promise.resolve(); }
        var p = stones.map(function (st) { return sink(st, 150); });
        drip(false);
        if (pos.at !== 'near') {
          p.push(m.anim(ride, [{ opacity: 1, transform: tr(pos) }, { opacity: 0, transform: tr(pos, -6) }], { duration: 110, easing: 'ease-in' }).then(function () {
            if (!alive(s)) return null;
            pos = NEAR;
            return m.anim(ride, [{ opacity: 0, transform: tr(NEAR, -16) }, { opacity: 1, transform: tr(NEAR) }], { duration: 170, easing: 'ease-out' });
          }));
        }
        y.look(0.3, 1);
        return Promise.all(p).then(function () { done(s); });
      },
      /* the order is right: he crosses stone by stone (a sparkle on ★) to the far bank, in 0.72 s; a はなまる over the
         sentence when it was right first time */
      right: function (slot, info) {
        var clean = info.out === 'clean';
        var L = api.yaoki.LINES;
        /* the last sentence's cheer is the end's own line */
        cheerNext = info.cheer && !info.last ? (info.cheer === 2 ? L.run10 : L.run5) : '';
        seen.trail.push('far');
        var s = begin(function () { stones.forEach(up); place(FAR); drip(false); y.mood('joy'); });
        y.look(1, 0.2);
        if (clean) hanamaru();
        if (reduced) { done(s); return Promise.resolve(); }
        stones.forEach(rise);
        drip(false);
        var chain = crouch();
        ahead().forEach(function (p) {
          chain = chain.then(function () {
            if (!alive(s)) return null;
            if (p.at !== 'far') api.sfx('jump');
            return hop(p, 128, 24).then(function () {
              if (!alive(s) || p.at !== 's' + (star + 1)) return;
              burst('spark', p.x, 86);
              api.sfx('gold');
            });
          });
        });
        return chain.then(function () { done(s); });
      },
      /* the first wrong crossing: he hops along the right beginning, the next stone sinks under him, he falls in and
         climbs back onto the last right stone (or the bank), dripping. Under reduced motion he stays in the water */
      slip: function (slot, info) {
        var st = info.st || {};
        var k = Math.max(0, Math.min(3, st.locked || 0));
        seen.trail.push('sank' + (k + 1));
        var back = k > 0 ? onStone(k - 1) : NEAR;
        var s = begin(function () { stonesTo(k); if (reduced) { place(inWater(k)); drip(false); y.mood('worried'); } else { place(back); drip(true); y.mood('firm'); } });
        /* the focus to the first tile free again, when it was on わたる (now off until four are laid) */
        m.later(function () {
          var a = document.activeElement;
          if (a && a !== document.body && !(a.matches && a.matches('[data-k="go"]'))) return;
          var free = (st.ord || []).map(function (_, i) { return i; }).filter(function (i) { return (st.slots || []).indexOf(i) < 0; })[0];
          var b = free == null ? null : api.option(free);
          if (b && !b.disabled) { try { b.focus({ preventScroll: true }); } catch (e) {} }
        }, 0);
        if (reduced) { done(s); return Promise.resolve(); }
        /* he crosses on what was laid: every stone is up until the k-th sinks */
        stones.forEach(rise);
        drip(false);
        var chain = crouch();
        for (var j = 0; j <= k; j++) {
          (function (p) { chain = chain.then(function () { return alive(s) ? hop(p, 128, 24) : null; }); })(onStone(j));
        }
        chain = chain.then(function () {
          if (!alive(s)) return null;
          y.face({ eyes: 'wide', brows: 'worried', mouth: 'o', sweat: true }, 'worried');
          return m.anim(squash, [{ transform: 'none' }, { transform: 'rotate(11deg)', offset: 0.25 }, { transform: 'rotate(-8deg)', offset: 0.55 }, { transform: 'rotate(5deg)', offset: 0.8 }, { transform: 'none' }], { duration: 300, easing: 'ease-in-out' });
        }).then(function () {
          if (!alive(s)) return null;
          api.sfx('fall');
          y.face({ eyes: 'dizzy', brows: 'normal', mouth: 'o', sweat: false }, 'dizzy');
          burst('bubble', STONE_X[k], 110);
          burst('splash', STONE_X[k], 108);
          var p = [];
          for (var j2 = k; j2 < 4; j2++) p.push(sink(stones[j2], j2 === k ? 300 : 220));
          var from = pos;
          pos = inWater(k);
          p.push(m.anim(ride, [{ transform: tr(from) }, { transform: tr(inWater(k), -4), offset: 0.7 }, { transform: tr(inWater(k)) }], { duration: 300, easing: easeIn }));
          return Promise.all(p);
        }).then(function () {
          if (!alive(s)) return null;
          return m.anim(ride, [{ transform: tr(pos) }, { transform: tr(pos, -3) }, { transform: tr(pos) }], { duration: 320, easing: 'ease-in-out' });
        }).then(function () {
          if (!alive(s)) return null;
          y.face({ eyes: 'open', brows: 'firm', mouth: 'grit', sweat: false }, 'firm');
          say(back, api.yaoki.LINES.up, 900);
          api.sfx('up');
          return hop(back, 260, 22);
        }).then(function () { done(s); });
        return chain;
      },
      /* the second wrong crossing: from the right beginning on, the stones and the sentence's slots fill in the right
         order one by one, then he crosses without a はなまる and wobbles on the far bank */
      miss: function (slot, info) {
        var held = Math.max(0, Math.min(4, ((info && info.st) || {}).held || 0));
        seen.trail.push('shown');
        var s = begin(function () { stones.forEach(up); place(FAR); drip(false); y.mood('worried'); });
        if (reduced) { done(s); return Promise.resolve(); }
        drip(false);
        var p = [];
        for (var j = held; j < 4; j++) {
          var st = stones[j];
          var at = (j - held) * 200;
          stop(st.s);
          st.up = true;
          p.push(m.anim(st.s, [{ opacity: 0, transform: 'translateY(14px) scale(.6)' }, { opacity: 1, transform: 'translateY(-3px) scale(1.06)', offset: 0.7 }, { opacity: 1, transform: 'none' }], { duration: 200, delay: at, easing: 'ease-out' }));
          var e = slotEl(j);
          if (e) {
            touched.push(e);
            p.push(m.anim(e, [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'scale(1.08)', offset: 0.6 }, { opacity: 1, transform: 'none' }], { duration: 180, delay: at, easing: 'ease-out' }));
          }
        }
        return Promise.all(p).then(function () {
          if (!alive(s)) return null;
          var chain = Promise.resolve();
          ahead().forEach(function (q) { chain = chain.then(function () { return alive(s) ? hop(q, 150, 22) : null; }); });
          return chain;
        }).then(function () {
          if (!alive(s)) return null;
          done(s);
          return y.act('wobble');
        });
      },
      back: function () { return Promise.resolve(); },
      event: function (name, data) {
        settle();
        data = data || {};
        var st = stones[data.slot];
        if (name === 'place' && st) {
          seen.placed += 1;
          rise(st);
          lookAt(data.slot);
          api.sfx('key');
          var e = !reduced ? slotEl(data.slot) : null;
          if (e) m.anim(e, [{ transform: 'scale(.86)' }, { transform: 'scale(1.07)', offset: 0.6 }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
        } else if (name === 'unplace' && st) {
          seen.unplaced += 1;
          sink(st, 150);
          api.sfx('swish');
        } else if (name === 'hint' && st) {
          seen.hints += 1;
          (data.gone || []).forEach(function (j) { if (stones[j] && j !== data.slot) sink(stones[j], 150); });
          rise(st);
          lookAt(data.slot);
          api.sfx('key');
        }
        return Promise.resolve();
      },
      end: function (result) {
        settle();
        clearMark(true);
        y.look(0, 0);
        var L = api.yaoki.LINES;
        say(pos, result.tier === 0 ? L.end0 : result.tier === 1 ? L.end1 : L.end2, 1200);
        var p = result.tier === 0 ? y.act('cheer') : result.tier === 1 ? y.act('nod') : (y.mood('firm'), y.act('squash'));
        return reduced ? Promise.resolve() : p;
      },
      /* a tap in the middle of a motion: the sequence to its end state, every other motion of the board to its end */
      finish: function () {
        settle();
        var list = [];
        try { list = svg.getAnimations ? svg.getAnimations({ subtree: true }) : []; } catch (e) { list = []; }
        var head = api.find('[data-d="head"]');
        try { if (head && head.getAnimations) list = list.concat(head.getAnimations({ subtree: true })); } catch (e) {}
        if (mark && mark.getAnimations) list = list.concat(mark.getAnimations());
        list.forEach(function (a) {
          var t = a.effect && a.effect.getTiming ? a.effect.getTiming() : null;
          if (t && t.iterations === Infinity) return;
          try { a.finish(); } catch (e) {}
        });
      },
      destroy: function () {
        dead = true;
        seq += 1;
        ending = null;
        clearMark();
        y.destroy();
        if (own) m.cancel();
        if (svg.parentNode) svg.parentNode.removeChild(svg);
      },
      state: function () {
        return { at: pos.at, trail: seen.trail.slice(), stones: stones.map(function (st) { return st.up ? 1 : 0; }), drip: dripping, star: star, mark: !!mark, placed: seen.placed, unplaced: seen.unplaced, hints: seen.hints, yaoki: y.name() };
      },
    };
    return board;
  }

  G.register({
    id: 'ishi', ja: '飛び石', en: 'Stepping stones', skill: { ja: '文の組み立て', en: 'Sentence order' }, ready: true, hidden: false,
    icon: '<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" focusable="false"><path d="M1 17h26v10H1z" fill="#D3EAF8"/><path d="M2 24c2.5-1.6 4.5-1.6 7 0s4.5 1.6 7 0 4.5-1.6 7 0" fill="none" stroke="#8FC6EA" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="5.5" cy="18" rx="4.4" ry="2.9" fill="#A9B2C4" stroke="#1B2440" stroke-width="1.6"/><ellipse cx="14" cy="16" rx="4.4" ry="2.9" fill="#A9B2C4" stroke="#F2B43A" stroke-width="2.2"/><ellipse cx="22.5" cy="18" rx="4.4" ry="2.9" fill="#A9B2C4" stroke="#1B2440" stroke-width="1.6"/><path d="M14 3.5l1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5z" fill="#F2B43A" stroke="#1B2440" stroke-width="1.2" stroke-linejoin="round"/></svg>',
    stages: null,
    boardH: 140,
    hintAfter: HINT_AFTER,
    /* five, eight or twelve on the length setting are three, five or eight sentences (SPEC 3.3); the engine deals a
       round shorter than four when its length is (yk-games.js dealWith: min(4, len)) */
    lenScale: function (len) { return len <= 5 ? 3 : len <= 8 ? 5 : 8; },
    sets: function (ctx) { return setsOf(ctx.N); },
    /* one pattern in every game (C3 K2): あと{n}{counter}で開きます · {n} more {thing} to meet */
    need: function (n) { return { ja: 'あと' + n + '文で開きます', en: n + (n === 1 ? ' more sentence' : ' more sentences') + ' to meet' }; },
    items: function (ctx) {
      var met = ctx.met && ctx.met.g;
      return all(ctx.N, ctx.data).map(function (x) { return x.review ? x : Object.assign({}, x, { at: (met && met.get(x.li)) || null }); });
    },
    /* never two sentences of one lesson (its ★ and its exam-style question) in a round */
    clash: function (item, chosen) { return chosen.some(function (c) { return c.group === item.group; }); },
    begin: function (item, ctx, slot) {
      return { ord: orderOf(ctx.N, item, slot ? slot.shows : 1), slots: [-1, -1, -1, -1], locked: 0, crossings: 0, outcome: '', note: '', k: -1, was: null, hinted: false, taps: 0, idle: true };
    },
    view: function (item, st) {
      var done = st.outcome === 'right' || st.outcome === 'miss';
      var n = filled(st);
      var segs = [];
      if (item.pre) segs.push({ t: item.pre });
      for (var s = 0; s < 4; s++) {
        var label = tileIn(item, st, s);
        segs.push({ slot: { n: s + 1, star: s === item.star, label: label, state: !label ? '' : done || s < st.locked ? 'locked' : 'filled' } });
      }
      if (item.post) segs.push({ t: item.post });
      var options = st.ord.map(function (t, i) {
        var s2 = st.slots.indexOf(i);
        var label2 = item.tiles[t];
        /* Round's tiles take 13 px from nine characters; a tile of ten (できることはないかと) needs 12 to stay on one line */
        var size = Array.from(label2).length >= 10 ? 12 : 0;
        if (st.outcome === 'miss') return { label: label2, sub: '', size: size, state: 'idle', badge: String(t + 1), say: 'goes ' + ORD[t] };
        var locked = s2 >= 0 && (s2 < st.locked || st.outcome === 'right');
        return {
          label: label2, sub: '', size: size,
          state: locked ? 'locked' : s2 >= 0 ? PLACED : 'idle',
          badge: s2 < 0 ? '' : locked ? '✓' : String(s2 + 1),
          say: s2 < 0 ? '' : locked ? ORD[s2] + ', right' : 'placed ' + ORD[s2],
        };
      });
      var feedback = null;
      if (st.outcome === 'right') feedback = { tone: 'right', ja: 'せいかい', en: 'Right · ★ ' + item.tiles[item.star], why: '' };
      else if (st.outcome === 'miss') feedback = { tone: 'wrong', ja: 'ちがいます', en: 'Here is the right order', why: whyOf(item) };
      else if (st.note === 'slip') feedback = { tone: 'info', ja: st.k > 0 ? 'おしい！' : 'もう一度', en: slipLine(st.k), why: item.hint };
      else if (st.note === 'hint') feedback = { tone: 'info', ja: 'ヒント', en: 'The ' + WORD[Math.max(0, st.locked - 1)] + ' tile is placed for you', why: item.hint };
      return {
        kicker: { ja: '文の組み立て ★', en: 'Put them in order' + (item.review && item.level ? ' · ' + item.level : '') },
        prompt: { kind: 'sentence', segs: segs, sub: '', size: 18, lh: 40 },
        layout: 'tiles',
        options: options,
        action: { ja: 'わたる', en: !done && n < 4 ? 'Cross (' + n + ' of 4)' : 'Cross', enabled: !done && n === 4 },
        play: null,
        hintable: !done && st.locked < 4 && st.idle !== false,
        hinted: !!st.hinted,
        feedback: feedback,
        done: done,
      };
    },
    /* a tile: into the first empty slot, or back out of its slot (a locked one stays) */
    tap: function (item, st, i, ctx) {
      if (st.outcome || i < 0 || i > 3) return { st: st, outcome: '' };
      var s = st.slots.indexOf(i);
      if (s >= 0 && s < st.locked) return { st: st, outcome: '' };
      var slots = st.slots.slice();
      var ev;
      if (s >= 0) { slots[s] = -1; ev = { name: 'unplace', data: { slot: s, opt: i } }; }
      else {
        var e = slots.indexOf(-1);
        if (e < 0) return { st: st, outcome: '' };
        slots[e] = i;
        ev = { name: 'place', data: { slot: e, opt: i, star: e === item.star } };
      }
      var taps = st.taps + 1;
      var nst = Object.assign({}, st, { slots: slots, taps: taps, idle: false });
      ev.data.st = nst;
      waitIdle(ctx, taps);
      if (ctx && ctx.sh) ctx.sh.live(spoken(item, nst));
      return { st: nst, outcome: '', events: [ev] };
    },
    /* わたる: right when every slot holds its tile; the first wrong crossing a slip (the right beginning locked, the rest
       back), the second a miss (the order shown) */
    act: function (item, st, ctx) {
      if (st.outcome || filled(st) < 4) return { st: st, outcome: '' };
      var k = firstWrong(st);
      if (k < 0) return { st: Object.assign({}, st, { outcome: 'right', locked: 4, note: '' }), outcome: 'right' };
      var crossings = st.crossings + 1;
      var wrong = wrongOf(item, st);
      if (crossings < 2) {
        var taps = st.taps + 1;
        var nst = Object.assign({}, st, { slots: st.slots.map(function (o, s) { return s < k ? o : -1; }), locked: k, crossings: crossings, k: k, was: st.slots.slice(), note: 'slip', taps: taps, idle: false });
        waitIdle(ctx, taps);
        return { st: nst, outcome: 'slip', wrong: wrong };
      }
      var right = [0, 1, 2, 3].map(function (s) { return st.ord.indexOf(s); });
      return { st: Object.assign({}, st, { slots: right, locked: 4, held: st.locked, crossings: crossings, k: k, was: st.slots.slice(), outcome: 'miss', note: '' }), outcome: 'miss', wrong: wrong };
    },
    /* ヒント: the next right tile goes into the first slot not locked, and stays there */
    hint: function (item, st, ctx) {
      if (st.outcome || st.locked >= 4) return { st: st };
      var j = st.locked;
      var opt = st.ord.indexOf(j);
      var slots = st.slots.slice();
      var gone = [];
      var from = slots.indexOf(opt);
      if (from >= 0 && from !== j) { slots[from] = -1; gone.push(from); }
      slots[j] = opt;
      var nst = Object.assign({}, st, { slots: slots, locked: j + 1, hinted: true, note: 'hint', idle: false });
      if (ctx && ctx.sh) ctx.sh.event('hint', { slot: j, opt: opt, gone: gone, st: nst });
      return { st: nst };
    },
    /* for the test hook: the options in answer order */
    answer: function (item, st) { return [0, 1, 2, 3].map(function (s) { return st.ord.indexOf(s); }); },
    /* the notebook asks the same question (N.item rebuilds g.<lesson>.s, g.<lesson>.x2 and x.<course id> with these tiles) */
    notebook: function (item, wrong) { return { src: item.src, wrong: wrong || '順番が違う' }; },
    label: function (item) { return { ja: whole(item), right: '★ ' + item.tiles[item.star], en: item.review ? item.level + ' review' : 'N1 · ' + item.unit }; },
    sr: function (item, st) {
      if (st.outcome) return whole(item);
      return spoken(item, st) + (filled(st) ? '' : ' Put the four in order.');
    },
    board: { mount: mount },
    /* every sentence: four distinct tiles of at most 10 characters, the ★ slot in range, both showings' orders other than
       the answer's, no N4, no mock, the notebook's own question; and exactly one of the 24 orders crosses (each other
       one sinks at its first wrong stone, and the notebook gets the tile on ★ or 順番が違う) */
    selfCheck: function (ctx) {
      var bad = [];
      var N = ctx.N;
      var d = ctx.data;
      if (!d || !Array.isArray(d.n1) || !Array.isArray(d.rv)) return ['ishi: no data (game-ishi-data.js)'];
      var list = all(N, d);
      if (list.length !== d.n1.length + d.rv.length) bad.push('ishi: ' + (d.n1.length + d.rv.length - list.length) + ' listed sentences are not in the bank');
      if (d.n1.length !== N.lessons.length * 2) bad.push('ishi: ' + d.n1.length + ' N1 sentences for ' + N.lessons.length + ' lessons');
      var ids = setsOf(N).map(function (x) { return x.id; });
      var perms = [];
      (function gen(a, rest) { if (!rest.length) { perms.push(a); return; } rest.forEach(function (v, i) { gen(a.concat([v]), rest.slice(0, i).concat(rest.slice(i + 1))); }); })([], [0, 1, 2, 3]);
      var self = G.def('ishi');
      list.forEach(function (x) {
        var t = x.tiles;
        if (t.some(function (s, i) { return !s || t.indexOf(s) !== i; })) bad.push(x.src + ': tiles not four distinct');
        if (t.some(function (s) { return Array.from(s).length > 10; })) bad.push(x.src + ': a tile over 10 characters');
        if (!(x.star >= 0 && x.star <= 3)) bad.push(x.src + ': star out of range');
        if (ids.indexOf(x.set) < 0) bad.push(x.src + ': set ' + x.set + ' is not one of the sets');
        if (x.review ? !(x.level === 'N2' || x.level === 'N3') : x.level !== 'N1') bad.push(x.src + ': level ' + x.level);
        if (/^m\d/.test(x.src)) bad.push(x.src + ': a mock question');
        if (x.which === 's' && !x.hint) bad.push(x.src + ': a ★ question with no hint');
        if (!x.why) bad.push(x.src + ': no explanation');
        if (!/^[a-z0-9.]{1,48}$/.test(x.key)) bad.push(x.src + ': not a weak-list key');
        var q = N.item(x.src);
        if (!q || !q.order || JSON.stringify(q.tiles.map(N.plain)) !== JSON.stringify(t) || q.star !== x.star) bad.push(x.src + ': the notebook asks it differently');
        [1, 2].forEach(function (shows) { if (orderOf(N, x, shows).every(function (v, k) { return v === k; })) bad.push(x.src + ': showing ' + shows + ' in the answer order'); });
        var rights = 0;
        perms.forEach(function (p) {
          var st = self.begin(x, ctx, { shows: 1 });
          /* lay the tiles so that slot s holds the tile p[s] of the answer order */
          p.forEach(function (a) { st = self.tap(x, st, st.ord.indexOf(a), ctx).st; });
          var r = self.act(x, st, ctx);
          if (r.outcome === 'right') rights += 1;
          else if (r.outcome !== 'slip' || r.st.locked !== firstWrong(st) || (r.wrong !== '順番が違う' && t.indexOf(r.wrong) < 0)) bad.push(x.src + ': the order ' + p.join('') + ' gives ' + r.outcome);
        });
        if (rights !== 1) bad.push(x.src + ': ' + rights + ' orders cross');
      });
      return bad.slice(0, 40);
    },
  });
})();
