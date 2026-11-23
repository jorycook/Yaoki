/* Yaoki N1: 貝あわせ Shell match (SPEC 3.5), 問題3 言い換え類義: the 言い換え read in its own sentence. Yaoki reads a word's
 * own 言い換え question, the word underlined; the learner closes it with the shell that can stand in its place, from six:
 * the right one, the question's three authored decoys and the right shells of the next two pairs to come (four or five
 * near the end). The pairs and the never-together list are game-kai-data.js (made by tools/games/make-kai.mjs from the
 * bank): two pairs whose shells could stand in for each other never share a round (clash), so every field holds exactly
 * one right shell. A right shell's copy flies onto the underline and the 言い換え stands there in stamp red, read in
 * place; the clam it makes drops into the 貝桶. A wrong shell is お手つき: Yaoki covers his eyes, the right shell glows and
 * the question's why (which speaks of its own decoys) shows until わかった; the pair comes back after two others.
 *
 * Items: { src: 'w.<lesson>.<n>', key, set: 'u1'…'u8', at, next: true, wi, w, r, en, before, under, after, right,
 * decoys, why }. next: the word's own question was just asked in the day's quiz (Scene), so a pair joins the day after
 * it was met. A double miss goes to the notebook as w.<lesson>.<n>: N.item asks the same sentence with the same four
 * options; wrong is the shell tapped. A showing's state: { picked, outcome, hinted, placed, field: [{ label, right, src }] }
 * (src: the pair whose shell it is). The board: a red cloth, Yaoki the reader at x 50, the 貝桶 at x 270 with its lid
 * set aside while the round lasts; each take drops a clam into it and adds one to the clams peeping over its rim.
 * board.state() gives { clams, field, lid, stamp } for the tests. Under reduced motion nothing slides or flies: the
 * stamp is in place at once and a clam joins the rim. */
(function () {
  'use strict';
  var G = window.ykGames;
  if (!G) return;
  var INK = '#1B2440';
  var CREAM = '#FFFBF0';
  var PINK = '#EFA79A';
  var GOLD = '#F2B43A';
  var CLOTH = '#B93A2C';
  var NS = 'http://www.w3.org/2000/svg';
  var NBSP = '\u00a0';
  /* what the board's state() tells the tests: the showing up now, set by begin(); made afresh with each board */
  var now = { src: '', field: [], stamp: '' };

  function data() { return (window.__ykGameData || {}).kai || null; }

  /* every pair of the data as an item, once per bank and data file (at is filled in per context) */
  var cache = null;
  function base(N) {
    var D = data();
    if (cache && cache.bank === N.bank && cache.data === D) return cache;
    var list = [];
    var byKey = {};
    ((D && D.pairs) || []).forEach(function (src) {
      var s = String(src).split('.');
      var wi = s.length === 3 ? N.wordIndex(s[1], +s[2]) : -1;
      if (wi < 0) return;
      var x = N.words[wi];
      var l = N.lessons[x.li];
      var v = N.wordAt(l, x.i);
      var q = v && v.q;
      if (!q || q.type !== '言い換え類義') return;
      var m = /^([^【]*)【([^】]+)】([^【]*)$/.exec(q.ja || '');
      if (!m) return;
      var right = q.options[q.answer - 1];
      var it = {
        src: src, key: src, set: 'u' + l.unit, at: null, next: true, wi: wi,
        w: v.w, r: v.r, en: v.en, before: m[1], under: m[2], after: m[3], right: right,
        decoys: q.options.filter(function (o, i) { return i !== q.answer - 1; }), why: q.why || '',
      };
      list.push(it);
      byKey[src] = it;
    });
    cache = { bank: N.bank, data: D, list: list, byKey: byKey };
    return cache;
  }
  /* the never-together list as a lookup, once per data file */
  var apartCache = null;
  function apartOf() {
    var D = data();
    if (apartCache && apartCache.data === D) return apartCache.map;
    var map = {};
    ((D && D.apart) || []).forEach(function (p) {
      if (!p || p.length !== 2) return;
      (map[p[0]] = map[p[0]] || {})[p[1]] = 1;
      (map[p[1]] = map[p[1]] || {})[p[0]] = 1;
    });
    apartCache = { data: D, map: map };
    return map;
  }
  function apart(a, b) { var m = apartOf()[a]; return !!(m && m[b]); }
  /* two pairs of the never-together list never share a round */
  function clash(item, chosen) { return chosen.some(function (c) { return apart(item.key, c.key); }); }

  /* the field of a showing: the right shell, the three decoys and the right shells of the next two pairs to come (a
     shell already on the field is passed over), in a fixed order for the pair and its showing */
  function fieldOf(item, up, shows, N) {
    var shells = [{ label: item.right, right: true, src: item.src }];
    item.decoys.forEach(function (d) { shells.push({ label: d, right: false, src: item.src }); });
    var on = {};
    shells.forEach(function (s) { on[s.label] = 1; });
    var more = 0;
    for (var k = 0; k < up.length && more < 2; k++) {
      var o = up[k];
      if (!o || o.key === item.key || on[o.right] || o.right === item.w || o.right === item.under) continue;
      on[o.right] = 1;
      shells.push({ label: o.right, right: false, src: o.src });
      more += 1;
    }
    return N.order(shells.length, item.src + ':' + (shows || 1)).map(function (i) { return shells[i]; });
  }
  var plainOf = function (item) { return item.before + item.under + item.after; };

  /* ---------- the board: 350 x 120 ---------- */
  function svgEl(tag, parent, attrs) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs[k] != null) e.setAttribute(k, String(attrs[k]));
    if (parent) parent.appendChild(e);
    return e;
  }
  /* a clam (a hamaguri) seen from the side, hinged at its left: its lower valve, its upper valve (turned up about the
     hinge while it is open) and, in the lower valve, a pearl (white, gold for a weak spot, or none) that the upper valve
     hides as it closes */
  var OPENED = 'rotate(-38deg)';
  function clam(parent, x, y, s, pearl, open) {
    var at = svgEl('g', parent, { transform: 'translate(' + x + ' ' + y + ') scale(' + s + ')' });
    var g = svgEl('g', at, {});
    g.style.transformOrigin = '0px 0px';
    svgEl('path', g, { d: 'M-15 0C-14 6-6 9 3 9C10 9 15 5 15 0Z', fill: CREAM, stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' });
    svgEl('path', g, { d: 'M-8 3.6C-3 6 6 6 10 3.4', fill: 'none', stroke: PINK, 'stroke-width': 1.5, 'stroke-linecap': 'round' });
    var pe = null;
    if (pearl) {
      pe = svgEl('g', g, {});
      svgEl('circle', pe, { cx: 4, cy: -2.6, r: 3.6, fill: pearl === 'gold' ? GOLD : '#FFFFFF', stroke: INK, 'stroke-width': 1.5 });
      svgEl('circle', pe, { cx: 2.9, cy: -3.8, r: 1, fill: pearl === 'gold' ? '#FFFFFF' : '#DDE1EC' });
    }
    var top = svgEl('g', g, {});
    top.style.transformOrigin = '-15px 0px';
    svgEl('path', top, { d: 'M-15 0C-14-7-8-12-1-12C8-12 15-6 15 0Z', fill: CREAM, stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' });
    svgEl('path', top, { d: 'M-9-3.4C-4-6.6 6-6.6 10.5-3.2M-5-7.8C-1.5-9.6 4-9.6 7-7.6', fill: 'none', stroke: PINK, 'stroke-width': 1.5, 'stroke-linecap': 'round' });
    if (open) top.style.transform = OPENED;
    return { at: at, g: g, top: top, pearl: pe };
  }

  function mount(host, api) {
    now = { src: now.src, field: now.field, stamp: '' };
    var m = api.motion;
    var M = window.ykMotion;
    /* what only decorates (the shells sliding in, the card's fade, Yaoki's own acts and looks, a clam joining the rim)
       runs in a group of the board's own, as Daruma's does: Round finishes its own group when an answer comes while it
       is busy, and a quick right answer during the slide-in then keeps its whole hold (p-dk-2); a tap mid-motion still
       finishes both (finish()) */
    var deco = M ? M.group() : m;
    var Y = api.yaoki;
    var W = api.w;
    var H = api.h;
    var after = function (fn) { Promise.resolve().then(function () { if (!m.gone) fn(); }); };
    var svg = svgEl('svg', null, { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true', focusable: 'false' });
    svg.style.display = 'block';
    svg.style.overflow = 'hidden';
    host.appendChild(svg);
    /* the red cloth (緋毛氈), its edge stitched */
    svgEl('rect', svg, { x: 0, y: 0, width: W, height: H, rx: 16, fill: CLOTH });
    svgEl('rect', svg, { x: 6, y: 6, width: W - 12, height: H - 12, rx: 11, fill: 'none', stroke: '#D9705F', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' });
    /* Yaoki the reader */
    var ride = svgEl('g', svg, {});
    var y = Y.draw(ride, { scale: 0.6, x: 50, y: H - 9, look: 'sticker', eyes: 1, bubble: api.bubble, motion: deco });
    y.idle(true);
    /* the 貝桶: its dark mouth, the clams inside it, its front (three facets, gold trim and crest), its lid */
    var BX = 270;
    /* where a take's clam opens, between Yaoki and the 貝桶 */
    var TX = 168;
    var TY = 44;
    svgEl('path', svg, { d: 'M240 57L248 50H292L300 57Z', fill: '#0B1024', stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' });
    var pile = svgEl('g', svg, {});
    var drop = svgEl('g', svg, {});
    var box = svgEl('g', svg, {});
    box.style.transformOrigin = BX + 'px 112px';
    svgEl('path', box, { d: 'M238 64L246 56H294L302 64V104L294 112H246L238 104Z', fill: INK, stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' });
    svgEl('path', box, { d: 'M238 64L246 56H252V112H246L238 104Z', fill: '#2A3866' });
    svgEl('path', box, { d: 'M288 56H294L302 64V104L294 112H288Z', fill: '#121A33' });
    svgEl('path', box, { d: 'M240 60.5H300M240 107.5H300', stroke: GOLD, 'stroke-width': 2, 'stroke-linecap': 'round' });
    svgEl('circle', box, { cx: BX, cy: 84, r: 10, fill: 'none', stroke: GOLD, 'stroke-width': 2 });
    svgEl('path', box, { d: 'M270 90L264 82C264 77 276 77 276 82Z', fill: 'none', stroke: GOLD, 'stroke-width': 1.8, 'stroke-linejoin': 'round' });
    svgEl('path', box, { d: 'M270 90V80M270 90L267 79.5M270 90L273 79.5', stroke: GOLD, 'stroke-width': 1.2, 'stroke-linecap': 'round' });
    /* the lid: on the box when closed; set aside while the round lasts, leaning on the box's left side */
    var lid = svgEl('g', svg, {});
    lid.style.transformOrigin = BX + 'px 51px';
    svgEl('path', lid, { d: 'M236 50L244 42H296L304 50V57H236Z', fill: INK, stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' });
    svgEl('path', lid, { d: 'M238 51H302', stroke: GOLD, 'stroke-width': 2, 'stroke-linecap': 'round' });
    svgEl('circle', lid, { cx: BX, cy: 39, r: 3.6, fill: GOLD, stroke: INK, 'stroke-width': 1.6 });
    var OPEN = 'translate(-58px, 36px) rotate(-41deg)';
    var lidOpen = false;
    var setLid = function (open) { lid.style.transform = open ? OPEN : ''; lidOpen = open; };
    var clams = 0;
    var gone = false;
    var first = false;
    var slid = 0;
    /* a clam joins those peeping over the rim (four to a row, the rows rising) */
    function toPile() {
      var k = clams - 1;
      var c = clam(pile, 254 + (k % 4) * 11 + (Math.floor(k / 4) % 2) * 5, 56 - Math.floor(k / 4) * 5, 0.46, '', false);
      if (!api.reduced) deco.anim(c.g, [{ transform: 'scale(0)' }, { transform: 'scale(1.2)', offset: 0.6 }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
    }
    /* the shells slide in from the left and right edges in turn (only by 20 px, so nothing leaves the frame) */
    function slideIn() {
      if (api.reduced) return;
      var tok = ++slid;
      after(function () {
        if (tok !== slid) return;
        for (var k = 0; k < 6; k++) {
          var b = api.option(k);
          if (!b) break;
          deco.anim(b, [{ transform: 'translateX(' + (k % 2 ? 20 : -20) + 'px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, delay: k * 50, easing: 'ease-out' });
        }
        var card = api.find('[data-d="head"]');
        if (card) deco.anim(card, [{ opacity: 0.35 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
      });
    }
    /* a take: the clam appears open (a pearl in it for a clean answer), closes as the copy lands on the underline, and
       drops into the 貝桶; one more peeps over its rim */
    function take(pearl) {
      if (api.reduced) { toPile(); return Promise.resolve(); }
      var c = clam(drop, TX, TY, 1, pearl, true);
      var lift = m.anim(c.g, [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: 160, easing: 'ease-out' });
      return Promise.all([lift, m.wait(300)])
        .then(function () { return m.anim(c.top, [{ transform: OPENED }, { transform: 'none' }], { duration: 120, easing: 'ease-in' }); })
        .then(function () { return m.anim(c.g, M.arc(BX - TX, 84 - TY, 18, 8), { duration: 220, easing: 'ease-in' }); })
        .then(function () {
          if (c.at.parentNode) c.at.parentNode.removeChild(c.at);
          if (gone) return null;
          toPile();
          return m.anim(box, [{ transform: 'none' }, { transform: 'scale(1.04, .96)', offset: 0.4 }, { transform: 'none' }], { duration: 140, easing: 'ease-out' });
        });
    }
    var board = {
      yaoki: y,
      intro: function () {
        y.say(Y.LINES.start, 900);
        first = true;
        if (api.reduced) { setLid(true); return Promise.resolve(); }
        api.sfx('swish');
        slideIn();
        lidOpen = true;
        var p = m.anim(lid, [{ transform: 'none' }, { transform: OPEN }], { duration: 320, easing: M.ease.out });
        return Promise.all([p, m.wait(560)]);
      },
      show: function (slot, info) {
        now.stamp = '';
        y.mood('talk');
        deco.later(function () { if (y.state().mood === 'talk') y.mood(info.comeback ? 'firm' : 'idle'); }, 600);
        y.look(0.3, 0.9);
        if (info.i === info.of - 1 && info.of > 1) y.say(Y.LINES.last, 900);
        /* the first read's shells slid in with the intro */
        if (first && info.i === 0 && !info.comeback) { first = false; return Promise.resolve(); }
        first = false;
        api.sfx('swish');
        slideIn();
        return Promise.resolve();
      },
      right: function (slot, info) {
        var from = api.option(info.pick);
        var under = api.find('[data-yk-under]');
        now.stamp = slot.item.right;
        clams += 1;
        y.mood('happy');
        if (info.cheer) y.act('cheer', { line: info.cheer === 2 ? Y.LINES.run10 : Y.LINES.run5 });
        else if (info.out === 'kiai') { y.say(Y.LINES.kiai, 900); y.act('nod'); }
        else y.act('nod');
        /* the shell's copy flies onto the underline, about the height of the line, and goes as the 言い換え lands there */
        if (from && under && M && !api.reduced) {
          var a = api.rect(from);
          var r = api.rect(under);
          var s = Math.max(0.5, Math.min(1, (r.h + 10) / Math.max(1, a.h)));
          M.fly(from, { x: r.x + r.w / 2 - (a.w * s) / 2, y: r.y + r.h / 2 - (a.h * s) / 2, w: a.w * s, h: a.h * s }, api.layer, { motion: m, duration: 300, arc: 26, scale: s, opacity: [1, 0.9] });
        }
        var p = take(info.star ? 'gold' : info.out === 'clean' ? 'white' : '');
        if (api.reduced) return Promise.resolve();
        /* the 言い換え stays in its sentence until Round moves on (0.8 s at the most) */
        return Promise.all([p, m.wait(800)]);
      },
      slip: function () { return Promise.resolve(); },
      miss: function () {
        y.mood('worried');
        var p = y.act('wobble');
        y.face({ eyes: 'closed' }, 'closed');
        return api.reduced ? Promise.resolve() : p;
      },
      back: function () {
        y.mood('idle');
        return api.reduced ? Promise.resolve() : y.act('squash');
      },
      event: function () { return Promise.resolve(); },
      end: function (result) {
        y.look(0, 0);
        var react = function () {
          if (gone) return null;
          var r = result.tier === 0 ? y.act('cheer', { line: Y.LINES.end0 }) : result.tier === 1 ? (y.say(Y.LINES.end1, 1200), y.act('nod')) : y.act('getup', { line: Y.LINES.end2 });
          return api.reduced ? null : r;
        };
        /* the clams go under the lid as it closes */
        if (api.reduced || !lidOpen) { setLid(false); pile.style.opacity = '0'; react(); return Promise.resolve(); }
        lidOpen = false;
        m.anim(pile, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, delay: 180, easing: 'linear' });
        return m.anim(lid, [{ transform: OPEN }, { transform: 'none' }], { duration: 300, easing: M.ease.inOut })
          .then(function () { if (!gone) m.anim(box, [{ transform: 'none' }, { transform: 'scale(1.05, .94)', offset: 0.4 }, { transform: 'none' }], { duration: 160, easing: 'ease-out' }); return react(); });
      },
      finish: function () { m.finish(); if (deco !== m) deco.finish(); },
      destroy: function () { gone = true; slid += 1; y.destroy(); if (deco !== m) deco.cancel(); if (svg.parentNode) svg.parentNode.removeChild(svg); },
      state: function () {
        return { clams: clams, field: (now.field || []).map(function (f) { return { label: f.label, right: f.right, src: f.src }; }), src: now.src, stamp: now.stamp, lid: lidOpen ? 'open' : 'closed', yaoki: y.name() };
      },
    };
    return board;
  }

  /* the eight units by their topics, as the other games name them (ja the topic, en "Unit n: topic"); a unit opens with
     six pairs met. needMore: what to meet when its pairs are met but no round can be dealt yet (two pairs whose shells
     could stand in for each other never share a round) */
  var MORE = { ja: 'あと1組で開きます', en: '1 more word pair to meet' };
  function setsOf(N) {
    var units = (N && (N.units || (N.bank && N.bank.units))) || [];
    if (!units.length) { units = []; for (var u = 1; u <= 8; u++) units.push({ n: u, ja: 'ユニット' + u, en: '' }); }
    return units.map(function (x) { return { id: 'u' + x.n, ja: x.ja, en: 'Unit ' + x.n + (x.en ? ': ' + x.en : ''), min: 6, needMore: MORE }; });
  }
  /* the hub's tile: a hamaguri valve, its beak and its growth lines */
  var ICON = '<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><path d="M14 3.5C19 3.5 25 10.5 25 16.5C25 22 20 25 14 25C8 25 3 22 3 16.5C3 10.5 9 3.5 14 3.5Z" fill="#FFFBF0" stroke="#1B2440" stroke-width="2" stroke-linejoin="round"/><path d="M6.5 18.5C10 21.5 18 21.5 21.5 18.5M8.5 13C11.5 15.2 16.5 15.2 19.5 13M11 8.2C13 9.4 15 9.4 17 8.2" fill="none" stroke="#EFA79A" stroke-width="1.6" stroke-linecap="round"/><path d="M12.2 3.9L14 6.4L15.8 3.9" fill="none" stroke="#1B2440" stroke-width="1.4" stroke-linejoin="round"/></svg>';

  G.register({
    id: 'kai', ja: '貝あわせ', en: 'Shell match', skill: { ja: '言い換え', en: 'Same meaning' }, ready: true, hidden: false,
    icon: ICON, stages: null, boardH: 120,
    skin: { option: { bg: CREAM, border: '2px solid ' + INK, radius: '28px 24px 14px 14px', shadow: '0 3px 0 ' + INK, ring: 'inset 0 0 0 4px ' + CREAM + ', inset 0 0 0 6px #F8D3CB', ink: INK, weight: 600 } },
    sets: function (ctx) { return setsOf(ctx && ctx.N); },
    /* one pattern in every game (C3 K2): あと{n}{counter}で開きます · {n} more {thing} to meet */
    need: function (n) { return { ja: 'あと' + n + '組で開きます', en: n + (n === 1 ? ' more word pair' : ' more word pairs') + ' to meet' }; },
    items: function (ctx) {
      var met = ctx.met && ctx.met.w;
      return base(ctx.N).list.map(function (b) { return Object.assign({}, b, { at: met && met.has(b.wi) ? met.get(b.wi) : null }); });
    },
    clash: clash,
    begin: function (item, ctx, slot) {
      var up = ctx && ctx.R ? G.upcoming(ctx.R) : [];
      var field = fieldOf(item, up, slot ? slot.shows : 1, ctx.N);
      if (ctx && ctx.keep) ctx.keep.field = field;
      now.src = item.src;
      now.field = field;
      now.stamp = '';
      return { picked: -1, outcome: '', hinted: false, placed: false, field: field };
    },
    view: function (item, st) {
      var done = st.outcome === 'right' || st.outcome === 'miss';
      var mark = st.outcome === 'right' && st.placed ? { gap: { label: item.right, state: '' } } : { t: item.under, u: true };
      var segs = [];
      if (item.before) segs.push({ t: item.before });
      segs.push(mark);
      if (item.after) segs.push({ t: item.after });
      var picked = st.picked >= 0 ? st.field[st.picked] : null;
      var other = st.outcome === 'miss' && picked && picked.src !== item.src;
      var why = item.why + (other ? ' ' + picked.label + ' belongs to another sentence in this round.' : '');
      return {
        kicker: { ja: '言い換え · 同じ意味は？', en: 'Same meaning' },
        /* the meaning's line is kept under the sentence, so the shells never move when the hint shows */
        prompt: { kind: 'sentence', segs: segs, sub: st.hinted || done ? item.w + ': ' + item.en : NBSP },
        layout: 'grid6',
        options: st.field.map(function (f, i) {
          var state = 'idle';
          if (done && i === st.picked) state = st.outcome === 'right' ? 'right' : 'wrong';
          else if (st.outcome === 'miss' && f.right) state = 'glow';
          return { label: f.label, sub: '', state: state, badge: '', say: state === 'right' ? 'right' : state === 'wrong' ? 'not this one' : state === 'glow' ? 'the shell that fits' : '' };
        }),
        action: null,
        play: null,
        hintable: !done && !st.hinted,
        hinted: st.hinted,
        feedback: st.outcome === 'right' ? { tone: 'right', ja: 'せいかい', en: 'Right', why: item.w + '（' + item.r + '）= ' + item.right } : st.outcome === 'miss' ? { tone: 'wrong', ja: 'お手つき', en: 'Not this one', why: why } : null,
        done: done,
      };
    },
    tap: function (item, st, i, ctx) {
      if (st.outcome || i < 0 || i >= st.field.length) return { st: st, outcome: '' };
      var f = st.field[i];
      if (!f.right) return { st: Object.assign({}, st, { picked: i, outcome: 'miss' }), outcome: 'miss', wrong: f.label };
      var reduced = !!(window.ykMotion && window.ykMotion.reduced());
      var next = Object.assign({}, st, { picked: i, outcome: 'right', placed: reduced });
      /* the 言い換え takes the underline's place as the shell's copy lands there (300 ms; at once under reduced motion) */
      if (!reduced && ctx && ctx.sh) ctx.sh.later(function () { ctx.sh.set(function (s) { return s && s.outcome === 'right' ? Object.assign({}, s, { placed: true }) : s; }); }, 300, true);
      return { st: next, outcome: 'right', wrong: '' };
    },
    /* the word's meaning under the sentence (it costs the はなまる); the live region says it */
    hint: function (item, st, ctx) {
      if (ctx && ctx.sh) ctx.sh.later(function () { ctx.sh.live('Hint: ' + item.w + ' means ‘' + item.en + '’.'); }, 60);
      return { st: Object.assign({}, st, { hinted: true }) };
    },
    answer: function (item, st) { var out = []; st.field.forEach(function (f, i) { if (f.right) out.push(i); }); return out; },
    notebook: function (item, wrong) { return { src: item.src, wrong: wrong }; },
    label: function (item) { return { ja: item.w, right: item.right, en: item.en }; },
    sr: function (item) { return '下線部：' + item.under + '。' + plainOf(item) + ' Which can stand in its place?'; },
    board: { mount: mount },
    /* every pair rebuilt by the notebook as asked here; right shells unique; no shell over 10 characters; and every field
       the dealer can build holds exactly one right shell: for each pair, with every other pair a round can hold (the
       whole course, as おまかせ mixes them) and with every two others of its unit (a set round), each showing */
    selfCheck: function (ctx) {
      var bad = [];
      var N = ctx.N;
      var D = data();
      if (!D || !Array.isArray(D.pairs) || !Array.isArray(D.apart)) return ['kai: game-kai-data.js is missing or holds no pairs'];
      var list = base(N).list;
      if (list.length !== D.pairs.length) bad.push('kai: ' + (D.pairs.length - list.length) + ' pairs of the data are not 言い換え questions of the bank');
      if (list.length < 200) bad.push('kai: only ' + list.length + ' pairs');
      var rights = {};
      list.forEach(function (x) {
        if (rights[x.right]) bad.push('kai ' + x.src + ': its right shell ' + x.right + ' is also ' + rights[x.right] + "'s");
        rights[x.right] = x.src;
        var shells = [x.right].concat(x.decoys);
        if (x.decoys.length !== 3) bad.push('kai ' + x.src + ': not three decoys');
        shells.forEach(function (o, i) {
          if (!o || o.length > 10 || /[。、]/.test(o)) bad.push('kai ' + x.src + ': the shell ' + o + ' is over 10 characters or a sentence');
          if (shells.indexOf(o) !== i || o === x.w || o === x.under) bad.push('kai ' + x.src + ': the shell ' + o + ' twice, or the word itself');
        });
        var q = N.item(x.src);
        if (!q || q.type !== '言い換え類義' || q.ja !== x.before + '【' + x.under + '】' + x.after || q.options.length !== 4 || q.right !== x.right || shells.some(function (o) { return q.options.indexOf(o) < 0; })) bad.push('kai ' + x.src + ': the notebook asks it differently');
        if (!/^u[1-8]$/.test(x.set)) bad.push('kai ' + x.src + ': no unit');
      });
      var keys = {};
      list.forEach(function (x) { keys[x.key] = 1; });
      D.apart.forEach(function (p) { if (!p || p.length !== 2 || !keys[p[0]] || !keys[p[1]] || p[0] === p[1]) bad.push('kai: a never-together entry names no pair: ' + JSON.stringify(p)); });
      /* one field: exactly one right shell, no shell twice, 4 to 6 of them */
      var fields = 0;
      var check = function (x, up, shows) {
        fields += 1;
        var f = fieldOf(x, up, shows, N);
        var right = f.filter(function (s) { return s.right; });
        var labels = f.map(function (s) { return s.label; });
        var ones = labels.filter(function (l) { return l === x.right; }).length;
        if (right.length !== 1 || right[0].label !== x.right || ones !== 1) return 'kai ' + x.src + ': a field with ' + right.length + ' right shells: ' + labels.join(' / ');
        if (labels.some(function (l, i) { return labels.indexOf(l) !== i; })) return 'kai ' + x.src + ': a shell twice: ' + labels.join(' / ');
        if (f.length < 4 || f.length > 6) return 'kai ' + x.src + ': a field of ' + f.length;
        return '';
      };
      var together = function (a, b) { return a.key !== b.key && !apart(a.key, b.key); };
      var add = function (msg) { if (msg && bad.length < 40) bad.push(msg); };
      list.forEach(function (x) {
        add(check(x, [], 1));
        add(check(x, [], 2));
        list.forEach(function (o) { if (together(x, o)) { add(check(x, [o], 1)); add(check(x, [o], 2)); } });
      });
      for (var un = 1; un <= 8; un++) {
        var us = list.filter(function (x) { return x.set === 'u' + un; });
        us.forEach(function (x) {
          us.forEach(function (a, ia) {
            if (!together(x, a)) return;
            for (var ib = ia + 1; ib < us.length; ib++) { var b = us[ib]; if (together(x, b) && together(a, b)) add(check(x, [a, b], 1 + (fields % 2))); }
          });
        });
      }
      /* clash keeps every never-together pair apart */
      D.apart.forEach(function (p) { var a = base(N).byKey[p[0]]; var b = base(N).byKey[p[1]]; if (a && b && (!clash(a, [b]) || !clash(b, [a]))) add('kai: clash lets ' + p[0] + ' and ' + p[1] + ' share a round'); });
      if (fields < 50000) bad.push('kai: only ' + fields + ' fields checked');
      return bad;
    },
  });
})();
