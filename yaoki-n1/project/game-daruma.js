/* Yaoki N1: だるま落とし Daruma drop (SPEC 3.1), the game of 問題1 漢字読み. A stack of lacquer drums with Yaoki on top:
 * the learner knocks out the bottom drum by tapping the reading of the word shown under the board, and the stack, Yaoki
 * and all, drops one drum. It is also the warm-up: the kanji of a stamped day, a day later (warm(), the hub's pick).
 *
 * The words: the N1 kanji bank's (k.<kanji>.<word>; twelve sets of a hundred kanji, k1 漢字 1〜100 to k12, in the bank's
 * order, which is the plan's teaching order; open once met) and the N2 review kanji's (x.k.<kanji>.<word>, set n2,
 * always open), each with the decoys game-daruma-data.js keeps (yaoki-n1/tools/games/make-daruma.mjs: the word's own
 * wrong readings that no dictionary gives the spelling, well-formed kana, no loanword or misplaced reading). Three kept
 * decoys make four options, two make three; a three-option word is listed only while fewer than ten four-option words
 * are open in the set or mode asked for. One word of a kanji a round (clash). The options are shown in
 * N.order(n, src + ':' + showing) order. One try a showing: a miss shows the answer at once, waits for わかった and
 * brings the drum back two drums higher, a red ribbon on it. ヒント puts the word's meaning in the sub line.
 * A word missed on both showings goes to the notebook only when the notebook asks it with the same options (nb).
 *
 * The board (350 x 264, aria-hidden, no words of its own): the table (y 248 to 264), the tray at the left where the
 * drums knocked out land as chips (済 in a はなまる clean, 起 in a gold ring on a comeback, a plain 済 after the hint, grey
 * when missed twice; a gold star for a weak spot answered clean), the stack in the middle (drums 128 wide, 24 high, 16
 * for a round of 12, colours in turn indigo, gold, green and daruma red, the bottom one ringed gold), the mallet at the
 * right, and Yaoki on top (a sticker, 0.56). The moments are SPEC 3.1's; under reduced motion each is drawn at its end
 * (the drums simply there, a drum knocked out gone and its chip in the tray, Yaoki's face alone changing).
 * board.state() for the tests: { drums, order: [src, bottom first], chips, marks: [chip kinds], off: Yaoki fell off }.
 *
 * Two places differ from SPEC 3.1 on purpose: the mallet rests drawn back with its head raised, rotate(20deg) about
 * the end of its handle, and glances to 8deg (the spec's -20deg and -8deg turn the head down, through the table, in
 * SVG's y-down frame); and when Yaoki falls off he lands on the tray's lid, at the stack's left (the only free ground:
 * the mallet is at the right). */
(function () {
  'use strict';
  var G = window.ykGames;
  if (!G) return;
  var NS = 'http://www.w3.org/2000/svg';
  var INK = '#1B2440';
  var RED = '#C7361E';
  var GOLD = '#F2B43A';
  /* indigo, gold, green, daruma red, in turn up the stack */
  var DRUM = ['#2F4FD0', '#F2B43A', '#0B7A6B', '#E2452B'];
  var HIRA = /^[ぁ-ゖ]+$/;
  var FONT = "'M PLUS Rounded 1c', 'Hiragino Maru Gothic ProN', sans-serif";
  var TABLE = 248;   /* the table's top */
  var CX = 175;      /* the stack's middle */
  var MALLET = 'translateX(28px) rotate(20deg)';   /* at rest: drawn back, its head raised */
  var HIT = 'translateX(-4px) rotate(0deg)';       /* striking: its head on the bottom drum's side */
  var GLANCE = 'translateX(12px) rotate(8deg)';    /* a swing that falls short */
  var EASE_IN = 'cubic-bezier(.55,0,1,.45)';
  var FALL = { x: 84, y: 170 };   /* where Yaoki lands when he falls off: the tray's lid */
  var STAR = 'M0 -9l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L0 4.9-5.4 7.8l1.1-6.1-4.5-4.3 6.1-.8z';
  /* the decoys dropped on the bank SPEC 3.1 was written on (make-daruma.mjs FIXTURE, the same list): never dealt */
  var FIXTURE = [
    ['大阪', 'おおざか'], ['奔走', 'ほんそ'], ['誰', 'たれ'], ['国内', 'こくだい'], ['象徴', 'しょうちょうょう'], ['法案', 'はっあん'],
    ['排除', 'はいじょょ'], ['本因坊', 'ほんいんぼっ'], ['赤ん坊', 'あかんぼっ'], ['日米', 'にちめえとる'], ['法案', 'ふらんあん'],
    ['打撃', 'だーすげき'], ['本塁打', 'ほんるいだーす'], ['仙台', 'せんとだい'], ['仙人', 'せんとにん'], ['申請', 'せいせい'],
    ['根拠', 'きょんきょ'], ['皇太后', 'ごたいごう'], ['旦那', 'なんな'], ['大尉', 'たじょうい'], ['一尉', 'じょうちい'],
    ['乞食', 'こじこつ'], ['株価', 'けぶか'], ['輸出', 'ゆゆつ'], ['栄養', 'えいえい'], ['コロナ禍', 'コロナが'],
    ['段ボール', 'たんボール'], ['省エネルギー', 'せいエネルギー'], ['省エネルギー', 'しようエネルギー'], ['板ガラス', 'いだガラス'],
    ['毒ガス', 'とくガス'], ['毒ガス', 'どぐガス'],
  ];
  var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var hira = function (s) { return G.hira(s); };

  /* ---------- the words: the data's rows read against the bank, once per bank ---------- */
  var cache = null;
  /* { B, data, n1: [entry], n2: [entry], byKanji: { ki: [entry] }, gloss: { kanji: first English meaning } }; an entry:
     { src, set, group, opts (4 or 3), ki, wj, lv (1 or 2), w, r, en, dec: [kept decoys], nb } */
  function base(N, data) {
    var B = (N && N.bank) || {};
    if (cache && cache.B === B && cache.data === data) return cache;
    var ok = !!data && data.v === 1;
    var rows = function (list, kanji, lv) {
      var out = [];
      (ok && Array.isArray(list) ? list : []).forEach(function (row) {
        if (!Array.isArray(row) || !Array.isArray(row[2])) return;
        var ki = row[0];
        var wj = row[1];
        var k = kanji[ki];
        var w = k && k.w && k.w[wj];
        if (!w || typeof w.w !== 'string' || typeof w.r !== 'string' || !HIRA.test(w.r) || row[2].length < 2 || row[2].length > 3) return;
        var dec = [];
        for (var i = 0; i < row[2].length; i++) {
          var d = (w.x || [])[row[2][i]];
          if (typeof d !== 'string' || !d || hira(d) === w.r || dec.some(function (e) { return hira(e) === hira(d); })) return;
          dec.push(d);
        }
        var src = (lv === 2 ? 'x.k.' : 'k.') + ki + '.' + wj;
        out.push({ src: src, set: lv === 2 ? 'n2' : 'k' + (Math.floor(ki / 100) + 1), group: (lv === 2 ? 'x' : 'k') + ki, opts: dec.length + 1, ki: ki, wj: wj, lv: lv, w: w.w, r: w.r, en: String(w.en || ''), dec: dec, nb: row[3] === 1 ? 1 : 0 });
      });
      return out;
    };
    var gloss = {};
    [B.kanji || [], (B.review || {}).kanji || []].forEach(function (list) { list.forEach(function (k) { if (k && k.c && !own(gloss, k.c) && k.en && k.en.length) gloss[k.c] = String(k.en[0]); }); });
    var n1 = rows(data && data.n1, B.kanji || [], 1);
    var byKanji = {};
    n1.forEach(function (e) { (byKanji[e.ki] = byKanji[e.ki] || []).push(e); });
    cache = { B: B, data: data, n1: n1, n2: rows(data && data.n2, (B.review || {}).kanji || [], 2), byKanji: byKanji, gloss: gloss };
    return cache;
  }
  /* an item of a round: an entry with the date the learner met its kanji */
  function itemOf(e, at) {
    return { src: e.src, key: e.src, set: e.set, at: at, review: e.lv === 2, group: e.group, opts: e.opts, lv: e.lv, w: e.w, r: e.r, en: e.en, dec: e.dec, nb: e.nb };
  }
  function labels(item) { return [item.r].concat(item.dec); }
  /* the prompt card's sub line once answered: the reading and the meaning, or the reading alone when both would not
     fit its one reserved line (318 px of 13 px text), so the options never move as the answer shows */
  function subOf(item) {
    var s = item.r + ' · ' + item.en;
    var w = 0;
    for (var i = 0; i < s.length; i++) w += /[　-鿿＀-￯]/.test(s.charAt(i)) ? 13 : 7.4;
    return w <= 312 ? s : item.r;
  }
  /* one size for every reading of a showing (p-dk-15), from its longest: the size that keeps it on one line of a 171 px
     option (147 px free; Round's grid2 sizes), and from ten kana on 16 px over two lines (the option is 64 px high), so
     no reading is drawn smaller than its neighbours or under 16 px */
  function sizeOf(labels) {
    var n = 0;
    labels.forEach(function (l) { n = Math.max(n, Array.from(String(l)).length); });
    return n <= 6 ? 22 : n <= 7 ? 20 : n <= 8 ? 18 : 16;
  }
  function lenOf(ctx) {
    var L = Number(ctx.req && ctx.req.len);
    if (!(L >= 3 && L <= 12)) L = Number(ctx.settings && ctx.settings.len);
    return L >= 3 && L <= 12 ? Math.floor(L) : 8;
  }

  /* every item, open or not, in the bank's order. A three-option word is listed only while fewer than 10 four-option
     words are open in what was asked for: the set (a set round), the weak spots (a weak round), all the N1 words (a mix
     or a warm-up), or, asked for nothing (the hub's sets, the weak count), its own set; N2's only in a round of set n2 */
  function items(ctx) {
    var b = base(ctx.N, ctx.data);
    var met = (ctx.met && ctx.met.k) || new Map();
    var open = typeof ctx.open === 'function' ? ctx.open : function () { return true; };
    var req = ctx.req || {};
    var n1 = b.n1.map(function (e) { return itemOf(e, met.has(e.ki) ? met.get(e.ki) : null); });
    var n2 = b.n2.map(function (e) { return itemOf(e, null); });
    var few = function (list, keep) {
      var n = 0;
      for (var i = 0; i < list.length && n < 10; i++) if (list[i].opts === 4 && keep(list[i]) && open(list[i])) n += 1;
      return n < 10;
    };
    var three1;
    var three2 = function () { return false; };
    if (req.mode === 'set') {
      var inSet = function (x) { return x.set === req.set; };
      var f1 = few(n1, inSet);
      var f2 = req.set === 'n2' && few(n2, inSet);
      three1 = function (x) { return f1 && inSet(x); };
      three2 = function (x) { return f2 && inSet(x); };
    } else if (req.mode === 'weak') {
      var weak = G.games(ctx.app).weak.daruma || {};
      var isWeak = function (x) { return own(weak, x.key); };
      var fw = few(n1, isWeak);
      three1 = function (x) { return fw && isWeak(x); };
    } else if (req.mode) {
      var fa = few(n1, function () { return true; });
      three1 = function () { return fa; };
    } else {
      var per = {};
      n1.forEach(function (x) { if (x.opts === 4 && open(x)) per[x.set] = (per[x.set] || 0) + 1; });
      three1 = function (x) { return (per[x.set] || 0) < 10; };
    }
    return n1.filter(function (x) { return x.opts === 4 || three1(x); }).concat(n2.filter(function (x) { return x.opts === 4 || three2(x); }));
  }

  /* the warm-up deck of a plan date, or two joined with '+': one word of each of the day's kanji, a word the day's
     kanji quiz did not ask when the kanji has one (four options first), at most a round's length; with more kanji than
     that, a seeded choice of them that changes from round to round */
  function warm(ctx, day) {
    var app = ctx.app || {};
    var plan = app.plan;
    if (!plan || !Array.isArray(plan.days)) return [];
    var b = base(ctx.N, ctx.data);
    var met = (ctx.met && ctx.met.k) || new Map();
    var plays = G.games(app).plays || 0;
    var out = [];
    var seen = {};
    String(day || '').split('+').forEach(function (d) {
      var i = -1;
      for (var j = 0; j < plan.days.length; j++) { var x = plan.days[j]; if (x && x.d === d && x.t === 0) { i = j; break; } }
      if (i < 0) return;
      var asked = {};
      try { (ctx.N.kanjiQuiz(plan, i, 8) || []).forEach(function (q) { if (q && q.src) asked[q.src] = 1; }); } catch (e) { asked = {}; }
      var ks = (plan.days[i].k || []).filter(function (k) { return typeof k === 'number' && b.byKanji[k] && !seen[k]; });
      ctx.N.order(ks.length, 'daruma:warm:' + d + ':' + plays).forEach(function (n) {
        var ki = ks[n];
        if (seen[ki]) return;
        var list = b.byKanji[ki];
        var tiers = [4, 3].reduce(function (acc, o) {
          return acc.concat([list.filter(function (e) { return e.opts === o && !asked[e.src]; }), list.filter(function (e) { return e.opts === o && asked[e.src]; })]);
        }, []);
        for (var t = 0; t < tiers.length; t++) {
          if (!tiers[t].length) continue;
          seen[ki] = 1;
          out.push(itemOf(tiers[t][plays % tiers[t].length], met.has(ki) ? met.get(ki) : null));
          break;
        }
      });
    });
    return out.slice(0, lenOf(ctx));
  }

  function sets(ctx) {
    var total = (((ctx && ctx.N && ctx.N.bank) || {}).kanji || []).length;
    var out = [];
    for (var s = 1; s <= Math.max(1, Math.ceil(total / 100)); s++) {
      var a = (s - 1) * 100 + 1;
      var z = Math.min(total, s * 100);
      out.push({ id: 'k' + s, ja: '漢字 ' + a + '〜' + z, en: 'Kanji ' + a + ' to ' + z, min: 10 });
    }
    out.push({ id: 'n2', ja: '復習 N2漢字', en: 'Review: N2 kanji', min: 4 });
    /* needMore: what to meet when a set's words are met but no round can be dealt (one word of a kanji a round) */
    out.forEach(function (x) { x.needMore = { ja: 'あと1字で開きます', en: '1 more kanji to meet' }; });
    return out;
  }

  /* the live region as an item shows: the meaning and each kanji's own, never the word itself */
  function sr(item, st, ctx) {
    var b = base(ctx.N, ctx.data);
    var seen = {};
    var parts = [];
    Array.from(item.w).forEach(function (c) {
      if (seen[c] || !own(b.gloss, c)) return;
      seen[c] = 1;
      parts.push(c + ' ‘' + b.gloss[c] + '’');
    });
    return '読み方を選んでください。A word meaning ‘' + item.en + '’' + (parts.length ? ': kanji ' + parts.join(', ') : '') + '.';
  }

  /* does a word missed on both its showings go to the notebook (p-dk-3)? Only a word the notebook asks with the same
     options (nb), and only the round's first three (yk-games.js finish(): at most three a round, in the order they went
     out); otherwise it stays a weak spot and comes back in a later round */
  function toNotebook(item, ctx) {
    if (item.nb !== 1) return false;
    var R = ctx && ctx.R;
    if (!R || !R.items) return true;
    var before = 0;
    R.items.forEach(function (s) { if (s && s.out === 'out' && s.item && s.item.nb === 1 && s.item.key !== item.key) before += 1; });
    return before < 3;
  }

  /* ---------- the proof (Node: the engine test; no dictionary there) ---------- */
  var I_COL = 'きしちにひみりぎじぢびぴ';
  function wellFormed(s) {
    if (!HIRA.test(s)) return false;
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      var p = s.charAt(i - 1);
      var n = s.charAt(i + 1);
      if ('ゃゅょ'.indexOf(c) >= 0 && !(p && I_COL.indexOf(p) >= 0)) return false;
      if ('ぁぃぅぇぉゎゕゖ'.indexOf(c) >= 0) return false;
      if (c === 'っ' && (!n || 'あいうえおっんゃゅょぁぃぅぇぉ'.indexOf(n) >= 0)) return false;
      if (c === 'ん' && i === 0) return false;
    }
    return true;
  }
  /* the loanword reading test of make-daruma.mjs, over the bank's on readings */
  function loanword(B, w, d) {
    var on = {};
    [B.kanji || [], (B.review || {}).kanji || []].forEach(function (list) { list.forEach(function (k) { if (k && k.c && !own(on, k.c)) on[k.c] = k.on || []; }); });
    return Array.from(w).some(function (c) {
      return (on[c] || []).some(function (o) {
        o = o.replace(/-/g, '');
        if (!(o.replace(/[ャュョァィゥェォ]/g, '').length >= 3 || /ー/.test(o))) return false;
        var h = hira(o);
        var vowel = h.replace(/([いきしちにひみりぎじびぴ])ー/g, '$1い').replace(/([えけせてねへめれげぜでべぺ])ー/g, '$1え').replace(/([あかさたなはまやらわがざだばぱ])ー/g, '$1あ').replace(/([うくすつぬふむゆるぐずづぶぷ])ー/g, '$1う').replace(/([おこそとのほもよろごぞどぼぽ])ー/g, '$1お');
        return [h, h.replace(/ー/g, ''), vowel].some(function (f) { return f.length >= 2 && d.indexOf(f) >= 0; });
      });
    });
  }
  /* every word: its data row matches the bank, its reading is hiragana, its options are three or four and distinct,
     every decoy is well-formed and no loanword reading or fixture decoy, nb says truly whether the notebook asks it
     the same way; the sets hold every item; a warm-up deck is one word a kanji of that day. The rules that need the
     dictionary (no JMdict reading of the spelling, no misplaced reading) are proved where it is: make-daruma.mjs makes
     the data by them, and check/game-daruma-n1.js runs them again over the data */
  function selfCheck(ctx) {
    var bad = [];
    var N = ctx.N;
    var B = N.bank;
    var data = ctx.data;
    if (!data || data.v !== 1 || !Array.isArray(data.n1) || !Array.isArray(data.n2)) return ['daruma: no data (game-daruma-data.js)'];
    var b = base(N, data);
    if (b.n1.length !== data.n1.length || b.n2.length !== data.n2.length) bad.push('daruma: ' + (data.n1.length + data.n2.length - b.n1.length - b.n2.length) + ' rows of the data do not match the bank');
    if (b.n1.length < 1000 || b.n2.length < 700) bad.push('daruma: only ' + b.n1.length + ' N1 and ' + b.n2.length + ' N2 words');
    var fx = {};
    FIXTURE.forEach(function (f) { fx[f[0] + '\t' + f[1]] = 1; });
    var srcs = {};
    b.n1.concat(b.n2).forEach(function (e) {
      if (own(srcs, e.src)) bad.push(e.src + ': listed twice');
      srcs[e.src] = 1;
      var L = [e.r].concat(e.dec);
      var h = L.map(hira);
      if (!HIRA.test(e.r)) bad.push(e.src + ': the reading ' + e.r + ' is not hiragana');
      if (L.length < 3 || L.length > 4 || h.some(function (o, i) { return h.indexOf(o) !== i; })) bad.push(e.src + ': options not three or four distinct');
      e.dec.forEach(function (d) {
        if (!wellFormed(d)) bad.push(e.src + ' ' + e.w + ' ' + d + ': not well-formed kana');
        if (loanword(B, e.w, d)) bad.push(e.src + ' ' + e.w + ' ' + d + ': a loanword reading');
        if (own(fx, e.w + '\t' + d)) bad.push(e.src + ' ' + e.w + ' ' + d + ': a decoy the spec drops');
      });
      var q = N.item(e.src);
      var same = !!q && q.options.length === L.length && q.options.every(function (o) { return L.indexOf(o) >= 0; });
      if ((same ? 1 : 0) !== e.nb) bad.push(e.src + ': nb ' + e.nb + ', but the notebook asks it ' + (same ? 'the same way' : 'another way'));
      if (same && q.options[q.answer - 1] !== e.r) bad.push(e.src + ': the notebook\'s answer is not ' + e.r);
    });
    var ids = sets(ctx).map(function (s) { return s.id; });
    var listed = items(Object.assign({}, ctx, { req: { mode: 'mix' } }));
    if (listed.some(function (x) { return ids.indexOf(x.set) < 0; })) bad.push('daruma: an item of no set');
    if (listed.some(function (x) { return !own(srcs, x.src); })) bad.push('daruma: an item not in the data');
    var plan = ctx.app && ctx.app.plan;
    if (plan && Array.isArray(plan.days)) {
      plan.days.forEach(function (x, i) {
        if (!x || x.t !== 0 || !(x.k || []).length) return;
        var deck = warm(Object.assign({}, ctx, { req: { mode: 'day', len: 12 } }), x.d);
        var ks = {};
        deck.forEach(function (it) {
          var ki = +it.src.split('.')[1];
          if (it.lv !== 1 || x.k.indexOf(ki) < 0 || own(ks, ki)) bad.push('daruma: the warm-up of day ' + i + ' deals ' + it.src);
          ks[ki] = 1;
        });
        if (deck.length !== Math.min(12, x.k.filter(function (k) { return b.byKanji[k]; }).length)) bad.push('daruma: the warm-up of day ' + i + ' holds ' + deck.length + ' words');
      });
    }
    return bad.slice(0, 40);
  }

  /* ---------- the board ---------- */
  function el(tag, parent, attrs) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs[k] != null) e.setAttribute(k, String(attrs[k]));
    if (parent) parent.appendChild(e);
    return e;
  }
  var r2 = function (v) { return Math.round(v * 100) / 100; };
  var tl = function (x, y) { return 'translate(' + r2(x) + 'px, ' + r2(y) + 'px)'; };

  function mount(host, api) {
    var M = window.ykMotion;
    var m = api.motion;
    /* what only decorates (the ring's pulse, the options fading in, Yaoki's own acts and looks) runs in a group of the
       board's own: Round snaps every motion of its group when a tap comes while one is busy, which would cut short the
       strike of a quick answer; a tap mid-motion still finishes both (finish()) */
    var deco = M ? M.group() : m;
    var LINES = api.yaoki.LINES;
    var red = function () { return !!(api.reduced || (M && M.reduced())); };
    var gone = false;
    var R = null;
    var h = 24;
    var drums = [];
    var order = [];   /* the drums in the stack, bottom first */
    var byKey = {};
    var chips = 0;
    var marks = [];
    var off = false;  /* Yaoki has fallen off the stack */
    var lyingUntil = 0;
    var joyT = 0;
    var pos = { x: CX, y: -24 };

    var svg = el('svg', null, { width: api.w, height: api.h, viewBox: '0 0 ' + api.w + ' ' + api.h, 'aria-hidden': 'true', focusable: 'false' });
    svg.style.display = 'block';
    svg.style.overflow = 'hidden';
    host.appendChild(svg);
    var world = el('g', svg, {});
    /* the table: wood with a grain line, an ink line along its top */
    el('rect', world, { x: 0, y: TABLE, width: api.w, height: api.h - TABLE, fill: '#E9D3A6' });
    el('path', world, { d: 'M0 ' + (TABLE + 9.5) + 'h' + api.w, stroke: '#C98B4F', 'stroke-width': 1.2, opacity: 0.45 });
    el('path', world, { d: 'M0 ' + (TABLE + 1) + 'h' + api.w, stroke: INK, 'stroke-width': 2 });
    /* the tray */
    el('rect', world, { x: 11, y: 174, width: 92, height: 74, rx: 8, fill: INK });
    el('rect', world, { x: 8, y: 170, width: 92, height: 78, rx: 8, fill: '#FFFFFF', stroke: INK, 'stroke-width': 2 });
    el('path', world, { d: 'M14 178h80', stroke: '#DDE1EC', 'stroke-width': 2, 'stroke-linecap': 'round' });
    var chipsG = el('g', world, {});
    /* the stack (it squashes as a drum lands): the pile of drums (it wobbles at a miss) and Yaoki's ride (it wobbles with
       the pile only while he stays on top); each turns about the middle of the table under it */
    var base = CX + 'px ' + TABLE + 'px';
    var stack = el('g', world, {});
    stack.style.transformOrigin = base;
    var pile = el('g', stack, {});
    pile.style.transformOrigin = base;
    /* the gold ring round the bottom drum, the one asked now */
    var rim = el('rect', pile, { x: 107, y: 0, width: 136, height: 0, rx: 9, fill: 'none', stroke: GOLD, 'stroke-width': 3.5 });
    rim.style.display = 'none';
    var ride = el('g', stack, {});
    ride.style.transformOrigin = base;
    ride.style.transform = tl(pos.x, pos.y);
    /* the mallet: a wooden handle, a gold head */
    var mallet = el('g', world, {});
    mallet.style.transformOrigin = '326px 239px';
    mallet.style.transform = MALLET;
    el('rect', mallet, { x: 278, y: 235, width: 48, height: 8, rx: 3, fill: '#C98B4F', stroke: INK, 'stroke-width': 2 });
    el('rect', mallet, { x: 246, y: 229, width: 34, height: 20, rx: 4, fill: GOLD, stroke: INK, 'stroke-width': 2.5 });
    el('path', mallet, { d: 'M253 230.5v17M273 230.5v17', stroke: INK, 'stroke-width': 1.5, opacity: 0.3 });

    var y = api.yaoki.draw(ride, {
      scale: 0.56, x: 0, y: 0, look: 'sticker', eyes: 1, motion: deco,
      /* his lines beside his head, where he is now (his drawing sits at 0, 0 of the ride group, which moves): at his
         right, so that on a full stack the bubble stays under the HUD */
      bubble: function (bx, by, text, ms) { return api.bubble(pos.x + 26, pos.y - 22, text, ms); },
    });
    y.idle(true);

    function slotY(j) { return TABLE - h * (j + 1); }
    function topY() { return TABLE - h * order.length; }
    function place(d, j) { d.g.style.transform = tl(0, slotY(j)); }
    /* the drums drawn top first, so each one's shadow falls behind the drum under it */
    function reorder() { for (var j = order.length - 1; j >= 0; j--) pile.insertBefore(order[j].g, rim); }
    function placeRim() {
      rim.setAttribute('y', String(slotY(0) - 3.5));
      rim.setAttribute('height', String(h + 5));
      rim.style.transformOrigin = CX + 'px ' + (slotY(0) + h / 2) + 'px';
    }
    function drum(it, j) {
      var g = el('g', null, {});
      pile.insertBefore(g, rim);
      var body = el('g', g, {});
      body.style.transformOrigin = CX + 'px ' + h / 2 + 'px';
      el('rect', body, { x: 114, y: 4, width: 128, height: h, rx: 6, fill: INK });
      el('rect', body, { x: 111, y: 0, width: 128, height: h, rx: 6, fill: DRUM[j % 4], stroke: INK, 'stroke-width': 2.5 });
      el('rect', body, { x: 120, y: r2(h * 0.2), width: 110, height: Math.max(2, r2(h * 0.13)), rx: 1.5, fill: '#FFFFFF', opacity: 0.38 });
      el('path', body, { d: 'M121 ' + r2(h * 0.45) + 'v' + r2(h * 0.4) + 'M229 ' + r2(h * 0.45) + 'v' + r2(h * 0.4), stroke: INK, 'stroke-width': 1.4, opacity: 0.22, 'stroke-linecap': 'round' });
      /* the ribbon of a drum that came back: a red band with a curled white arrow on it */
      var rib = el('g', body, {});
      rib.style.display = 'none';
      el('rect', rib, { x: 128, y: 1.25, width: 13, height: h - 2.5, fill: RED });
      el('path', rib, { d: 'M128 1.25v' + (h - 2.5) + 'M141 1.25v' + (h - 2.5), stroke: INK, 'stroke-width': 1.4 });
      var r = Math.min(4, h / 2 - 3.5);
      var cy = h / 2;
      el('path', rib, { d: 'M134.5 ' + r2(cy - r) + 'A' + r + ' ' + r + ' 0 1 0 ' + r2(134.5 + r) + ' ' + r2(cy) + 'M' + r2(134.5 + r - 2) + ' ' + r2(cy - 0.6) + 'L' + r2(134.5 + r) + ' ' + r2(cy - 2.8) + 'L' + r2(134.5 + r + 2) + ' ' + r2(cy - 0.6), fill: 'none', stroke: '#FFFFFF', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      return { key: it.key, src: it.src, g: g, body: body, rib: rib, gone: false };
    }
    /* a chip in the tray for each drum gone: 済 in a はなまる (clean), 起 in a gold ring (a comeback), a plain 済 (after a
       hint), grey (missed twice); a gold star for a weak spot answered clean. Hidden until it pops (delay ms) */
    function chip(kind, star, delay) {
      var k = chips++;
      marks.push(kind);
      var g = el('g', chipsG, { transform: 'translate(' + (24 + (k % 4) * 21) + ' ' + (232 - Math.floor(k / 4) * 21) + ')' });
      var inner = el('g', g, {});
      inner.style.transformOrigin = '0px 0px';
      var text = function (t, ink) { var e = el('text', inner, { x: 0, y: 0.6, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 9.5, 'font-weight': 800, fill: ink }); e.style.fontFamily = FONT; e.textContent = t; };
      if (kind === 'out') el('circle', inner, { r: 9, fill: '#DDE1EC', stroke: '#9AA3BF', 'stroke-width': 1.8 });
      else if (kind === 'kiai') { el('circle', inner, { r: 9, fill: '#FFFFFF', stroke: GOLD, 'stroke-width': 2.8 }); text('起', '#8A5A1E'); }
      else if (kind === 'clean') { el('circle', inner, { r: 9.4, fill: '#FFFFFF' }); el('path', inner, { d: G.hanamaru(7.2, 8), fill: 'none', stroke: RED, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }); text('済', RED); }
      else { el('circle', inner, { r: 9, fill: '#FFFFFF', stroke: INK, 'stroke-width': 1.6 }); text('済', INK); }
      if (star) el('path', inner, { d: STAR, transform: 'translate(8 -8) scale(.42)', fill: GOLD, stroke: INK, 'stroke-width': 2.4, 'stroke-linejoin': 'round' });
      if (!red()) m.anim(inner, [{ transform: 'scale(0)' }, { transform: 'scale(1.15)', offset: 0.6 }, { transform: 'none' }], { duration: 200, delay: delay || 0, easing: 'ease-out' });
    }
    /* Yaoki from where he is to (x, top): straight (a drop) or along an arc k units high */
    function rideTo(x, top, ms, o) {
      o = o || {};
      var fx = pos.x;
      var fy = pos.y;
      pos.x = x;
      pos.y = top;
      ride.style.transform = tl(x, top);
      if (red() || (fx === x && fy === top)) return Promise.resolve();
      var keys = [];
      var n = o.arc ? 9 : 2;
      for (var i = 0; i < n; i++) {
        var t = i / (n - 1);
        keys.push({ transform: tl(fx + (x - fx) * t, fy + (top - fy) * t - 4 * (o.arc || 0) * t * (1 - t)), offset: t });
      }
      return m.anim(ride, keys, { duration: ms, delay: o.delay || 0, easing: o.easing || 'linear' });
    }
    /* keyframes through the points [x, y, offset, easing of the stretch from it] (ease: each stretch's default) */
    function frames(pts, ease) {
      return pts.map(function (p) { var f = { transform: tl(p[0], p[1]), easing: p[3] || ease || 'linear' }; if (p[2] != null) f.offset = p[2]; return f; });
    }
    /* drum d through the points to the last, as one motion (o: ms, delay, easing of the whole, ease of each stretch) */
    function path(d, pts, ms, o) {
      o = o || {};
      var last = pts[pts.length - 1];
      d.g.style.transform = tl(last[0], last[1]);
      if (red()) return Promise.resolve();
      return m.anim(d.g, frames(pts, o.ease), { duration: ms, delay: o.delay || 0, easing: o.easing || 'linear' });
    }
    /* the drums of order from slot (j + by) to slot j: the stack dropping (by 1) or lifting (by -1) */
    function shift(list, by, ms, o) {
      return Promise.all(list.map(function (d) { var j = order.indexOf(d); return path(d, [[0, slotY(j + by)], [0, slotY(j)]], ms, o); }));
    }
    function squash() {
      if (red()) return Promise.resolve();
      return m.anim(stack, [{ transform: 'none' }, { transform: 'scale(1.03, .95)', offset: 0.4 }, { transform: 'none' }], { duration: 120, easing: 'ease-out' });
    }
    /* the drums in their slots, the ring round the bottom one, Yaoki on top (unless he is off): where every motion ends */
    function layout() {
      order.forEach(place);
      reorder();
      placeRim();
      if (!off) { pos.x = CX; pos.y = topY(); ride.style.transform = tl(pos.x, pos.y); }
    }
    /* as a showing is asked: the stack as the round has it (the drum of the showing up now at the bottom, the others in
       the order they come, each once), so a motion cut short by a tap always lands where the round is */
    function sync() {
      if (R) {
        var cur = G.current(R);
        var want = [];
        if (cur && byKey[cur.item.key]) want.push(byKey[cur.item.key]);
        G.upcoming(R).forEach(function (it) { var d = byKey[it.key]; if (d && want.indexOf(d) < 0) want.push(d); });
        drums.forEach(function (d) {
          var still = want.indexOf(d) >= 0;
          d.gone = !still;
          d.g.style.display = still ? '' : 'none';
          if (still) { d.body.style.transform = ''; d.body.style.opacity = ''; }
        });
        order = want;
      }
      layout();
    }
    function knock(d) {
      var i = order.indexOf(d);
      if (i >= 0) order.splice(i, 1);
      d.gone = true;
    }
    /* the face for a right answer: joy for 400 ms (or the cheer at 5 and 10 in a row) */
    function joy(info) {
      if (joyT) m.clear(joyT);
      joyT = 0;
      if (info.cheer) { y.act('cheer', { line: info.cheer === 2 ? LINES.run10 : LINES.run5 }); return; }
      y.face({ eyes: 'joy', brows: 'up', mouth: 'happy' }, 'joy');
      joyT = m.later(function () { joyT = 0; if (!gone) y.mood('idle'); }, 400);
    }
    /* the mallet's strike, the hit-stop, then fn at the impact */
    function strike(fn) {
      return m.anim(mallet, [{ transform: MALLET }, { transform: HIT }], { duration: 160, easing: EASE_IN })
        .then(function () { return gone ? null : m.wait(40); })
        .then(function () {
          if (gone) return null;
          m.anim(world, [{ transform: 'none' }, { transform: 'translateX(-2px)', offset: 0.25 }, { transform: 'translateX(2px)', offset: 0.5 }, { transform: 'translateX(-1px)', offset: 0.75 }, { transform: 'none' }], { duration: 120 });
          m.anim(mallet, [{ transform: HIT }, { transform: MALLET }], { duration: 240, easing: 'ease-out' });
          return fn();
        });
    }
    /* drum d knocked out to the left, its chip in the tray, the stack dropping a drum with Yaoki on it */
    function knockOut(d, kind, star, word) {
      knock(d);
      rim.style.display = 'none';
      if (red()) {
        d.g.style.display = 'none';
        chip(kind, star, 0);
        layout();
        return Promise.resolve();
      }
      return strike(function () {
        /* short enough to be over as the next word is asked (Round's own word lasts 640 ms) */
        if (word) api.word(288, slotY(0) - 12, word.t, { tone: word.tone, size: 20, ms: 420 });
        var fly = m.anim(d.body, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-140px) rotate(-25deg)', opacity: 0, offset: 1 }], { duration: 260, easing: 'ease-out' })
          .then(function () { d.g.style.display = 'none'; });
        chip(kind, star, 120);
        var drop = shift(order, 1, 160, { delay: 60, easing: EASE_IN });
        var down = off ? Promise.resolve() : rideTo(CX, topY(), 160, { delay: 60, easing: EASE_IN });
        return Promise.all([fly, Promise.all([drop, down]).then(function () { return gone ? null : squash(); })]);
      });
    }

    var board = {
      yaoki: y,
      /* the drums drop onto the table one after another, then Yaoki on top: いくよ！ */
      intro: function (round) {
        R = round;
        var seen = {};
        var list = [];
        (R && R.queue ? R.queue : []).forEach(function (qi) { var it = R.items[qi] && R.items[qi].item; if (it && !own(seen, it.key)) { seen[it.key] = 1; list.push(it); } });
        h = Math.min(24, 192 / Math.max(1, list.length));
        list.forEach(function (it, j) { var d = drum(it, j); drums.push(d); byKey[it.key] = d; order.push(d); });
        reorder();
        placeRim();
        if (red()) {
          order.forEach(place);
          rideTo(CX, topY(), 0);
          y.say(LINES.start, 900);
          return Promise.resolve();
        }
        var landed = order.map(function (d, j) {
          var to = slotY(j);
          m.later(function () { api.sfx('swish'); }, 60 * j);
          return path(d, [[0, -h - 24, 0, EASE_IN], [0, to, 0.78, 'ease-out'], [0, to - 3, 0.89, 'ease-in'], [0, to, 1]], 230, { delay: 60 * j });
        });
        var drop = rideTo(CX, topY(), 220, { delay: 60 * Math.max(0, order.length - 1) + 60, easing: EASE_IN });
        return Promise.all(landed.concat([drop])).then(function () {
          if (gone) return null;
          y.say(LINES.start, 900);
          return y.act('squash');
        });
      },
      /* the bottom drum's ring pulses; Yaoki looks down at it; the options fade in */
      show: function (slot, info) {
        sync();
        rim.style.display = '';
        if (joyT) { m.clear(joyT); joyT = 0; }
        y.mood(info.comeback ? 'firm' : 'idle');
        y.look(0, 1);
        if (info.i === info.of - 1 && info.of > 1) y.say(LINES.last, 900);
        if (!red()) {
          deco.anim(rim, [{ opacity: 1, transform: 'none' }, { opacity: 0.35, transform: 'scale(1.04, 1.18)', offset: 0.5 }, { opacity: 1, transform: 'none' }], { duration: 400, easing: 'ease-in-out' });
          /* not the first showing: its options were drawn, off, under the intro */
          if (info.i > 0) for (var i = 0; i < 4; i++) { var o = api.option(i); if (o) deco.anim(o, [{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' }); }
        }
        return Promise.resolve();
      },
      /* the strike, the drum out to the tray as its chip, カーン！ or どーん！, the stack and Yaoki down a drum */
      right: function (slot, info) {
        var d = byKey[slot.item.key] || order[0];
        if (!d) return Promise.resolve();
        var kind = info.out === 'kiai' ? 'kiai' : info.out === 'clean' ? 'clean' : 'ok';
        joy(info);
        return knockOut(d, kind, !!info.star && kind === 'clean', kind === 'kiai' ? { t: 'どーん！', tone: 'red' } : kind === 'clean' ? { t: 'カーン！', tone: 'gold' } : null);
      },
      slip: function () { y.act('flinch'); return Promise.resolve(); },
      /* the mallet glances, the stack wobbles, Yaoki falls off beside it (or wobbles, a fall within three items); on its
         comeback a drum missed again is knocked out grey, and Yaoki only wobbles */
      miss: function (slot, info) {
        var d = byKey[slot.item.key] || order[0];
        if (slot.shows >= 2 && d) {
          y.act('wobble');
          knockOut(d, 'out', false, null);
          return Promise.resolve();
        }
        if (red()) { y.act(info.wobble || off ? 'wobble' : 'fall'); return Promise.resolve(); }
        m.anim(mallet, [{ transform: MALLET }, { transform: GLANCE, offset: 0.5 }, { transform: MALLET }], { duration: 200, easing: 'ease-in-out' });
        /* the pile rocks about the table (±4 degrees, damped); Yaoki rocks with it while he stays on top */
        var rock = function (rest) { return [0, 4, -3, 2, -1, 0].map(function (a, i) { return { transform: 'rotate(' + a + 'deg)' + (rest ? ' ' + rest : ''), offset: [0, 0.14, 0.34, 0.54, 0.74, 1][i] }; }); };
        m.anim(pile, rock(''), { duration: 600, easing: 'ease-out' });
        api.word(CX + 80, topY() + 18, 'ぐらっ', { tone: 'blue', size: 18 });
        if (info.wobble || off) {
          if (!off) m.anim(ride, rock(tl(pos.x, pos.y)), { duration: 600, easing: 'ease-out' });
          y.act('wobble');
          return Promise.resolve();
        }
        off = true;
        lyingUntil = Date.now() + (M ? M.ms(820) : 820);
        api.sfx('fall');
        y.act('fall');
        rideTo(FALL.x, FALL.y, 340, { arc: 14, easing: EASE_IN });
        m.later(function () { if (off && !gone) api.sfx('up'); }, 820);
        return Promise.resolve();
      },
      /* after わかった: the drum slides out to the right, the stack drops, the drum rises up the side and slides back in
         two drums higher (after: the showings before it comes back) with its ribbon, the drums above it lifting; Yaoki
         gets up and hops back on top */
      back: function (slot, info) {
        var after = info && typeof info.after === 'number' ? info.after : -1;
        var d = byKey[slot.item.key];
        api.sfx('swish');
        var hop = function (delay) {
          if (!off) return Promise.resolve();
          off = false;
          var lying = Date.now() < lyingUntil;
          y.act('squash');
          y.mood('firm');
          var p = rideTo(CX, topY(), 400, { arc: 16, delay: delay, easing: 'ease-in-out' });
          /* still lying (a quick わかった): up at once, his line where he lands */
          if (lying) { y.say(LINES.up, 900); api.sfx('up'); }
          return p;
        };
        if (after < 0 || !d || d.gone || order.indexOf(d) < 0) { var p0 = hop(0); layout(); return red() ? Promise.resolve() : p0; }
        var from = order.indexOf(d);
        var below = order.slice(0);
        below.splice(from, 1);
        var to = Math.min(after, below.length);
        order = below.slice(0, to).concat([d], below.slice(to));
        d.rib.style.display = '';
        if (red()) { off = false; layout(); return Promise.resolve(); }
        var n = order.length;
        var top = TABLE - h * n;
        /* each drum above the gap the drum leaves drops a slot into it; the ones above the drum's new slot lift back as
           it slides in (k: a drum's place in the stack without the drum) */
        var steps = [];
        below.forEach(function (o, k) {
          var j0 = k + (k >= from ? 1 : 0);
          steps.push(path(o, [[0, slotY(j0), 0], [0, slotY(j0), 0.22], [0, slotY(k), 0.51], [0, slotY(k), 0.56], [0, slotY(order.indexOf(o)), 1]], 550, { ease: 'ease-in-out' }));
        });
        steps.push(path(d, [[0, slotY(from), 0, EASE_IN], [132, slotY(from), 0.36, 'ease-in-out'], [132, slotY(to), 0.6, 'ease-out'], [0, slotY(to), 1]], 550));
        if (off) steps.push(hop(150));
        else {
          /* Yaoki on top rides the stack down and up again */
          var sink = TABLE - h * (n - 1);
          pos.y = top;
          ride.style.transform = tl(CX, top);
          steps.push(m.anim(ride, frames([[CX, top, 0], [CX, top, 0.22], [CX, sink, 0.51], [CX, sink, 0.56], [CX, top, 1]], 'ease-in-out'), { duration: 550 }));
        }
        m.anim(d.rib, [{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: 550 });
        return Promise.all(steps);
      },
      event: function () { return Promise.resolve(); },
      /* Yaoki, on the table now, reacts by the hanko: a cheer, a nod, or up again */
      end: function (result) {
        rim.style.display = 'none';
        if (joyT) { m.clear(joyT); joyT = 0; }
        var wasOff = off;
        off = false;
        var land = wasOff ? rideTo(CX, TABLE, 400, { arc: 16, easing: 'ease-in-out' }) : Promise.resolve();
        if (!wasOff) layout();
        y.look(0, 0);
        var tier = result ? result.tier : 2;
        var p = land.then(function () {
          if (gone) return null;
          if (tier === 0) return y.act('cheer', { line: LINES.end0 });
          if (tier === 1) { y.say(LINES.end1, 1200); return y.act('nod'); }
          return y.act('getup', { line: LINES.end2 });
        });
        return red() ? Promise.resolve() : p;
      },
      finish: function () { m.finish(); if (deco !== m) deco.finish(); },
      destroy: function () {
        gone = true;
        if (joyT) m.clear(joyT);
        try { y.destroy(); } catch (e) {}
        if (deco !== m) deco.cancel();
        if (svg.parentNode) svg.parentNode.removeChild(svg);
      },
      state: function () { return { drums: order.length, order: order.map(function (d) { return d.src; }), chips: chips, marks: marks.slice(), off: off, yaoki: y.name() }; },
    };
    return board;
  }

  G.register({
    id: 'daruma', ja: 'だるま落とし', en: 'Daruma drop', skill: { ja: '漢字読み', en: 'Kanji readings' }, ready: true, hidden: false,
    icon: '<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" focusable="false"><rect x="5.5" y="21.5" width="17" height="5" rx="1.6" fill="#E2452B" stroke="#1B2440" stroke-width="1.5"/><rect x="5.5" y="16.5" width="17" height="5" rx="1.6" fill="#0B7A6B" stroke="#1B2440" stroke-width="1.5"/><rect x="5.5" y="11.5" width="17" height="5" rx="1.6" fill="#F2B43A" stroke="#1B2440" stroke-width="1.5"/><path d="M14 1.6c3.7 0 5.6 2.7 5.6 5.7 0 2.5-2.3 3.7-5.6 3.7s-5.6-1.2-5.6-3.7c0-3 1.9-5.7 5.6-5.7z" fill="#E2452B" stroke="#1B2440" stroke-width="1.5"/><ellipse cx="14" cy="6.3" rx="3.1" ry="2.5" fill="#FFF6EA"/><circle cx="15.2" cy="6.2" r=".95" fill="#1B2440"/></svg>',
    stages: null, boardH: 264, hintAfter: 8000,
    sets: sets,
    /* one pattern in every game (C3 K2): あと{n}{counter}で開きます · {n} more {thing} to meet */
    need: function (n) { return { ja: 'あと' + n + '語で開きます', en: n + (n === 1 ? ' more word' : ' more words') + ' to meet' }; },
    items: items,
    warm: warm,
    clash: function (item, chosen) { return chosen.some(function (c) { return c.group === item.group; }); },
    /* a showing: its option order (a comeback deals them anew) */
    begin: function (item, ctx, slot) {
      var shows = slot && slot.shows > 0 ? slot.shows : 1;
      return { picked: -1, outcome: '', hinted: false, shows: shows, order: ctx.N.order(item.opts, item.src + ':' + shows) };
    },
    view: function (item, st, ctx) {
      var L = labels(item);
      var done = st.outcome === 'right' || st.outcome === 'miss';
      var why = item.w + ' is read ' + item.r + ': ' + item.en + '.';
      var fb = null;
      if (st.outcome === 'right') fb = { tone: 'right', ja: 'せいかい', en: 'Right', why: why };
      else if (st.outcome === 'miss') fb = { tone: 'wrong', ja: 'ちがいます', en: 'Not this one', why: st.shows >= 2 ? why + (toNotebook(item, ctx) ? ' Missed twice, so it goes to your notebook.' : ' Missed twice, so it will come back in a later round.') : why };
      else if (st.hinted) fb = { tone: 'info', ja: 'ヒント', en: 'Its meaning', why: 'It means ‘' + item.en + '’.' };
      return {
        kicker: { ja: '漢字読み', en: 'Choose the reading' },
        prompt: { kind: 'word', text: item.w, sub: done ? subOf(item) : st.hinted ? item.en : '' },
        layout: 'grid2',
        options: st.order.map(function (k, i) {
          var label = L[k];
          var size = sizeOf(L);
          var state = 'idle';
          if (done && i === st.picked) state = st.outcome === 'right' ? 'right' : 'wrong';
          else if (st.outcome === 'miss' && k === 0) state = 'glow';
          return { label: label, sub: '', state: state, badge: '', size: size, say: state === 'right' ? 'right' : state === 'wrong' ? 'not this one' : state === 'glow' ? 'the right reading' : '' };
        }),
        action: null,
        play: null,
        hintable: !done && !st.hinted,
        hinted: !!st.hinted,
        feedback: fb,
        done: done,
      };
    },
    /* one try: right, or a miss (the answer shown, わかった, the comeback) */
    tap: function (item, st, i) {
      if (st.outcome || st.order[i] == null) return { st: st, outcome: '' };
      var k = st.order[i];
      var right = k === 0;
      return { st: Object.assign({}, st, { picked: i, outcome: right ? 'right' : 'miss' }), outcome: right ? 'right' : 'miss', wrong: right ? '' : labels(item)[k] };
    },
    hint: function (item, st) { return { st: Object.assign({}, st, { hinted: true }) }; },
    answer: function (item, st) { return [st.order.indexOf(0)]; },
    /* only a word the notebook asks with the same options; the reading tapped on the comeback */
    notebook: function (item, wrong) { return item.nb === 1 ? { src: item.src, wrong: wrong } : null; },
    label: function (item) { return { ja: item.w, right: item.r, en: item.en }; },
    sr: sr,
    board: { mount: mount },
    selfCheck: selfCheck,
    /* for check/game-daruma-n1.js: the list the module guards */
    fixture: FIXTURE,
  });
})();
