/* Yaoki N1: the probe, a hidden test game (never listed; Round plays it when games.now.g is 'probe').
 * It exercises every part of the game module contract (yk-games.js) with real content, so the engine, Round and the
 * tests can be proved before any real game is built, and it is the smallest example of a game module: N2 kanji words
 * (x.k.<kanji>.0) whose own wrong readings give three distinct options, asked exactly as the notebook asks them
 * (N.item(src) holds the same four readings), so notebook() always sends the notebook the question it asks.
 * Sets p1 to p8 are the N2 kanji in bands of 100. Its board: a tatami band, Yaoki standing on it (a sticker, 0.62),
 * and a pile of chips at the right, one for each item answered (a はなまる for a clean one, gold for a comeback): a right
 * answer's reading flies from the option tapped to the pile first (ykMotion.fly through Round's fly layer).
 * It also uses the parts of the contract a real game may need: onShow (the showing asked), ctx.R and ctx.keep (the
 * round, and state kept across it), the option tapped (info.pick) and the board's state() for the tests. */
(function () {
  'use strict';
  var G = window.ykGames;
  if (!G) return;
  var INK = '#1B2440';
  var NS = 'http://www.w3.org/2000/svg';
  var cache = null;
  var cacheBank = null;
  /* what the tests read through the board's state(): made afresh with each board (each round) */
  var seen = { asked: 0, at: -1, begun: 0, pick: -1, flew: 0 };

  /* every word the probe can ask: the first word of each N2 kanji with three distinct wrong readings of its own */
  function all(N) {
    if (cache && cacheBank === N.bank) return cache;
    var out = [];
    ((N.bank.review || {}).kanji || []).forEach(function (k, ki) {
      var w = k && k.w && k.w[0];
      if (!w || !/^[ぁ-ゖー]+$/.test(w.r)) return;
      var wrong = [];
      (w.x || []).forEach(function (r) { if (r && r !== w.r && wrong.indexOf(r) < 0) wrong.push(r); });
      if (wrong.length < 3) return;
      var src = 'x.k.' + ki + '.0';
      out.push({ src: src, key: src, set: 'p' + (Math.floor(ki / 100) + 1), at: null, review: true, group: 'x' + ki, ki: ki, w: w.w, r: w.r, en: w.en, opts: [w.r].concat(wrong.slice(0, 3)) });
    });
    cache = out;
    cacheBank = N.bank;
    return out;
  }
  var SETS = [];
  for (var n = 1; n <= 8; n++) SETS.push({ id: 'p' + n, ja: 'N2漢字 ' + ((n - 1) * 100 + 1) + '〜' + Math.min(739, n * 100), en: 'N2 kanji ' + ((n - 1) * 100 + 1) + ' to ' + Math.min(739, n * 100), min: 4 });

  function el(tag, parent, attrs) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, String(attrs[k]));
    if (parent) parent.appendChild(e);
    return e;
  }

  /* the board: 350 x 200 */
  function mount(host, api) {
    seen = { asked: 0, at: -1, begun: 0, pick: -1, flew: 0 };
    var m = api.motion;
    var H = api.h;
    var svg = el('svg', null, { width: api.w, height: H, viewBox: '0 0 ' + api.w + ' ' + H, 'aria-hidden': 'true', focusable: 'false' });
    svg.style.display = 'block';
    svg.style.overflow = 'hidden';
    host.appendChild(svg);
    /* the tatami */
    el('rect', svg, { x: 0, y: H - 50, width: api.w, height: 50, fill: '#F2E7C9' });
    for (var i = 1; i < 7; i++) el('path', svg, { d: 'M' + i * 50 + ' ' + (H - 46) + 'v42', stroke: '#E4D3A8', 'stroke-width': 1.5 });
    el('path', svg, { d: 'M0 ' + (H - 49) + 'h' + api.w, stroke: INK, 'stroke-width': 2 });
    el('rect', svg, { x: 0, y: H - 8, width: api.w, height: 8, fill: '#3F5A49' });
    /* the pile of chips */
    var pile = el('g', svg, {});
    var chips = 0;
    var ride = el('g', svg, {});
    var y = api.yaoki.draw(ride, { scale: 0.62, x: 92, y: H - 46, look: 'sticker', eyes: 1, bubble: api.bubble, motion: m });
    y.idle(true);
    function chip(kind, gold) {
      var k = chips++;
      var x = 236 + (k % 4) * 26;
      var cy = H - 64 - Math.floor(k / 4) * 24;
      var g = el('g', pile, { transform: 'translate(' + x + ' ' + cy + ')' });
      var inner = el('g', g, {});
      inner.style.transformOrigin = '0px 0px';
      el('circle', inner, { r: 11, fill: kind === 'kiai' ? '#F2B43A' : kind === 'out' ? '#DDE1EC' : '#FFFFFF', stroke: INK, 'stroke-width': 2 });
      if (kind === 'clean') el('path', inner, { d: G.hanamaru(7, 9), fill: 'none', stroke: '#C7361E', 'stroke-width': 1.8, 'stroke-linejoin': 'round' });
      if (kind === 'kiai') el('circle', inner, { r: 5, fill: 'none', stroke: INK, 'stroke-width': 1.8 });
      if (gold) el('path', inner, { d: 'M0 -9l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L0 4.9-5.4 7.8l1.1-6.1-4.5-4.3 6.1-.8z', transform: 'translate(9 -9) scale(.5)', fill: '#F2B43A', stroke: INK, 'stroke-width': 2 });
      return m.anim(inner, [{ transform: 'scale(0)' }, { transform: 'scale(1.15)', offset: 0.6 }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
    }
    var board = {
      yaoki: y,
      intro: function () {
        if (api.reduced) { y.say(api.yaoki.LINES.start, 900); return Promise.resolve(); }
        return m.anim(ride, [{ transform: 'translateY(-70px)', opacity: 0 }, { transform: 'translateY(-70px)', opacity: 1, offset: 0.05 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.55,0,1,.45)' })
          .then(function () { if (m.gone) return null; y.say(api.yaoki.LINES.start, 900); return y.act('squash'); });
      },
      show: function (slot, info) {
        y.mood(info.comeback ? 'firm' : 'idle');
        y.look(0.4, 0.9);
        if (info.i === info.of - 1 && info.of > 1) y.say(api.yaoki.LINES.last, 900);
        return Promise.resolve();
      },
      right: function (slot, info) {
        y.mood('idle');
        seen.pick = info.pick;
        /* the reading flies from the option tapped to where its chip lands */
        var M = window.ykMotion;
        var from = api.option(info.pick);
        var k = chips;
        var to = api.toRoot(236 + (k % 4) * 26 - 11, H - 64 - Math.floor(k / 4) * 24 - 11);
        if (from && M && !api.reduced) { seen.flew += 1; M.fly(from, { x: to.x, y: to.y, w: 22, h: 22 }, api.layer, { motion: m, duration: 260, arc: 30, opacity: [1, 0.3] }); }
        var p = chip(info.out === 'kiai' ? 'kiai' : info.out === 'clean' ? 'clean' : 'ok', info.star);
        if (info.out === 'kiai') api.word(150, 40, 'どーん！', { tone: 'red' });
        if (info.cheer) y.act('cheer', { line: info.cheer === 2 ? api.yaoki.LINES.run10 : api.yaoki.LINES.run5 });
        else y.act(info.out === 'clean' ? 'hop' : 'nod');
        return api.reduced ? Promise.resolve() : p;
      },
      slip: function () { y.act('flinch'); return Promise.resolve(); },
      miss: function (slot, info) {
        seen.pick = info.pick;
        y.mood('firm');
        api.sfx('fall');
        if (slot.shows >= 2) chip('out', false);
        var p = y.act(info.wobble ? 'wobble' : 'fall');
        if (!info.wobble) m.later(function () { api.sfx('up'); }, 900);
        return api.reduced ? Promise.resolve() : p;
      },
      back: function () {
        y.mood('firm');
        return api.reduced ? Promise.resolve() : y.act('squash');
      },
      event: function () { return Promise.resolve(); },
      end: function (result) {
        y.look(0, 0);
        var p = result.tier === 0 ? y.act('cheer', { line: api.yaoki.LINES.end0 }) : result.tier === 1 ? (y.say(api.yaoki.LINES.end1, 1200), y.act('nod')) : y.act('getup', { line: api.yaoki.LINES.end2 });
        return api.reduced ? Promise.resolve() : p;
      },
      finish: function () { m.finish(); },
      destroy: function () { y.destroy(); if (svg.parentNode) svg.parentNode.removeChild(svg); },
      state: function () { return { chips: chips, yaoki: y.name(), asked: seen.asked, at: seen.at, begun: seen.begun, pick: seen.pick, flew: seen.flew }; },
    };
    return board;
  }

  G.register({
    id: 'probe', ja: 'ためし', en: 'Probe', skill: { ja: '漢字読み', en: 'Kanji readings (a test game)' }, ready: true, hidden: true,
    icon: '', stages: null, boardH: 200,
    sets: function () { return SETS; },
    need: function (n) { return { ja: 'あと' + n + '語', en: n + (n === 1 ? ' more word' : ' more words') }; },
    items: function (ctx) { return all(ctx.N); },
    clash: function (item, chosen) { return chosen.some(function (c) { return c.group === item.group; }); },
    /* a comeback deals its options anew (its own order); ctx.keep holds what lasts the round */
    begin: function (item, ctx, slot) {
      ctx.keep.begun = (ctx.keep.begun || 0) + 1;
      seen.begun = ctx.keep.begun;
      return { picked: -1, outcome: '', hinted: false, order: ctx.N.order(4, item.src + ':' + (slot ? slot.shows : 1)) };
    },
    /* the showing is asked: where it is in the round (ctx.R, read only) */
    onShow: function (item, st, ctx) {
      seen.asked += 1;
      seen.at = ctx.R ? ctx.R.pos : -1;
      return null;
    },
    view: function (item, st) {
      var done = st.outcome === 'right' || st.outcome === 'miss';
      var why = item.w + ' is read ' + item.r + ': ' + item.en + '.';
      return {
        kicker: { ja: '漢字読み', en: 'Choose the reading' },
        prompt: { kind: 'word', text: item.w, sub: done ? item.r + ' · ' + item.en : st.hinted ? item.en : '' },
        layout: 'grid2',
        options: st.order.map(function (k, i) {
          var label = item.opts[k];
          var state = 'idle';
          if (done && i === st.picked) state = st.outcome === 'right' ? 'right' : 'wrong';
          else if (st.outcome === 'miss' && k === 0) state = 'glow';
          return { label: label, sub: '', state: state, badge: '', aria: label + (state === 'right' ? ', right' : state === 'wrong' ? ', not this one' : state === 'glow' ? ', the right reading' : '') };
        }),
        action: null,
        play: null,
        hintable: !done && !st.hinted,
        hinted: st.hinted,
        feedback: st.outcome === 'right' ? { tone: 'right', ja: 'せいかい', en: 'Right', why: why } : st.outcome === 'miss' ? { tone: 'wrong', ja: 'ちがいます', en: 'Not this one', why: why } : st.hinted ? { tone: 'info', ja: 'ヒント', en: 'Its meaning', why: item.en } : null,
        done: done,
      };
    },
    tap: function (item, st, i) {
      if (st.outcome) return { st: st, outcome: '' };
      var k = st.order[i];
      var right = k === 0;
      return { st: Object.assign({}, st, { picked: i, outcome: right ? 'right' : 'miss' }), outcome: right ? 'right' : 'miss', wrong: right ? '' : item.opts[k] };
    },
    hint: function (item, st) { return { st: Object.assign({}, st, { hinted: true }) }; },
    answer: function (item, st) { return [st.order.indexOf(0)]; },
    notebook: function (item, wrong) { return { src: item.src, wrong: wrong }; },
    label: function (item) { return { ja: item.w, right: item.r, en: item.en }; },
    sr: function (item) { return '読み方を選んでください。A word meaning ‘' + item.en + '’.'; },
    board: { mount: mount },
    /* every word: a reading in hiragana, four distinct options, and the notebook's question with the same four */
    selfCheck: function (ctx) {
      var bad = [];
      var list = all(ctx.N);
      if (list.length < 200) bad.push('probe: only ' + list.length + ' words');
      list.forEach(function (x) {
        if (x.opts.length !== 4 || x.opts.some(function (o, i) { return x.opts.indexOf(o) !== i; })) bad.push('probe ' + x.src + ': options not four distinct');
        var q = ctx.N.item(x.src);
        if (!q) { bad.push('probe ' + x.src + ': the notebook cannot rebuild it'); return; }
        var same = q.options.length === 4 && q.options.every(function (o) { return x.opts.indexOf(o) >= 0; });
        if (!same || q.options[q.answer - 1] !== x.r) bad.push('probe ' + x.src + ': the notebook asks it differently');
      });
      return bad;
    },
  });
})();
