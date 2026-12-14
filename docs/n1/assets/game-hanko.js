/* Yaoki N1: はんこ Stamp the gap (SPEC 3.2), a game module (the contract is in yk-games.js; game-probe.js is the smallest
 * example). Yaoki is the clerk at his desk: the learner presses the right seal into the sentence's gap, as the app's own
 * 済 stamp lands. It trains 問題5 文法形式の判断 (the N1 drills, exam-style forms and compare checks, and the N2 and N3
 * grammar), 問題2 文脈規定 and 問題4 用法 (the met words' own questions; for 用法 the learner stamps 承認 on the one
 * sentence that uses the word rightly, the paper's own format).
 *
 * The data (game-hanko-data.js, made by yaoki-n1/tools/games/make-hanko.mjs) names the questions that keep the rules (one
 * gap, distinct options of at most 10 characters, or 30 for a 用法 sentence, a sentence of at most 40, no N4 and no
 * mock). Every text is read from the bank here, so a question is asked as the notebook asks it (N.item(src)):
 *   gap  g.<id>.d0-2 (the drills: ja with its 【clue】, a why for each option), g.<id>.x0-1 (the exam-style forms: one
 *        why), g.<id>.c (the compare page's quick check: the lesson's three patterns, a note for each; a name of the
 *        game's own, so it never goes to the notebook), x.n2.<i> (an N2 pattern's question, with the pattern) and
 *        x.<course id> (the N2 and N3 courses' 文の文法1 sentences)
 *   ctx  w.<id>.<n> whose own question is 文脈規定;   use  w.<id>.<n> whose own question is 用法
 * A lesson's questions and words are in set u<unit>, met with the lesson (its three steps done) or with the day's words
 * (the Scene quiz asked the word's own question that day): each joins the day after (next). The earlier levels are set
 * rv, always open. At most two questions of one lesson in a round (clash).
 *
 * A showing: st = { picked, outcome, order } (order: N.order(n, src + ':' + shows), so a comeback deals its seals anew).
 * The paper is in (sliding in), ask, stamped (right: the seal's label in the gap) or smudged (a miss: the ink wiped, the
 * right seal glowing, the explanation until わかった). The gap holds the option from the tap on; the board hides it with
 * a Web Animation while the seal flies there and presses, so no frame shows it early. No hint: an explanation follows
 * every answer.
 *
 * The board (350 x 120): the desk band (y 84 to 120), Yaoki the clerk behind it (0.6, x 54), the ink pad at x 120 with its
 * seal, and the stamped papers piling up at x 270 to 330, one for each right answer. Its motions over the round's own
 * elements are DOM in Round's fly layer (api.find, api.option, api.rect): the seal's face flies to the gap, presses and
 * leaves its ink; a はなまる is drawn round a clean answer; a miss presses faint and off true, and Yaoki wipes it away
 * with a cloth; 用法's 承認 stamp lands on the sentence; the old paper slides out to the left as the new one comes in
 * from the right. Under reduced motion nothing flies: the ink is in the gap at once, the pile grows without a fall. */
(function () {
  'use strict';
  var G = window.ykGames;
  if (!G) return;
  var INK = '#1B2440';
  var RED = '#C7361E';
  var NS = 'http://www.w3.org/2000/svg';
  var GAP = '（　　）';
  var MAX = { sentence: 40, option: 10, usage: 30 };
  var PIECE = 'data-yk-hanko';
  var KLEE = "'Klee One', 'Hiragino Mincho ProN', serif";
  var ROUND = "'M PLUS Rounded 1c', 'Hiragino Maru Gothic ProN', sans-serif";
  /* the paper: cream, an ink edge, square corners */
  var CARD = { bg: '#FFFDF6', border: '2px solid ' + INK, radius: '6px' };
  /* a gap question's options are seals: seal cream, a double red border (2 px, and a 1 px ring 3 px inside), stamp red */
  var SEAL = { option: { bg: '#FFF8EC', border: '2px solid ' + RED, ring: 'inset 0 0 0 3px #FFF8EC, inset 0 0 0 4px ' + RED, shadow: '0 3px 0 #1B2440', ink: RED, weight: 600, radius: '14px' }, card: CARD };
  /* 用法's four sentences are slips of paper, in ink, for 承認 to land on */
  var SLIP = { option: { bg: '#FFFDF6', border: '2px solid ' + INK, shadow: '0 3px 0 #1B2440', ink: INK, weight: 600, radius: '10px' }, card: CARD };
  var KICK = {
    drill: { ja: '文法', en: 'Choose the form' },
    exam: { ja: '文法', en: 'Choose the form' },
    compare: { ja: '使い分け', en: 'Tell the three apart' },
    ctx: { ja: '語彙', en: 'Choose the word' },
    use: { ja: '用法', en: 'Stamp the one that uses it rightly' },
  };
  var len = function (s) { return Array.from(String(s == null ? '' : s)).length; };

  /* ---------------------------------------------------------------- the items */
  var cache = { bank: null, data: null, list: null };
  /* every item the data names, rebuilt from the bank (without at, which follows the app): the same list, in the same
     order, for the same bank and data */
  function all(N, data) {
    if (cache.list && cache.bank === N.bank && cache.data === data) return cache.list;
    var B = N.bank;
    var lessons = {};
    N.lessons.forEach(function (l, li) { lessons[l.id] = li; });
    var words = {};
    N.words.forEach(function (x, wi) { words[N.lessons[x.li].id + '.' + x.i] = wi; });
    var course = {};
    ((B.review || {}).items || []).forEach(function (it) { course[it.id] = it; });
    var list = [];
    var put = function (x) { if (x) list.push(x); };
    ((data && data.gap) || []).forEach(function (src) {
      var s = String(src).split('.');
      if (s[0] === 'g') {
        var li = lessons[s[1]];
        var l = N.lessons[li];
        if (!l) return;
        var g = l.grammar;
        var base = { src: src, key: src, set: 'u' + l.unit, review: false, group: l.id, kind: 'gap', li: li, level: 'N1' };
        if (/^d[0-2]$/.test(s[2]) && g.drills[+s[2].slice(1)]) { var d = g.drills[+s[2].slice(1)]; put(Object.assign(base, { from: 'drill', ja: d.ja, options: plainAll(N, d.options), answer: d.answer, why: d.why })); }
        else if (/^x[01]$/.test(s[2]) && g.exam[+s[2].slice(1)] && g.exam[+s[2].slice(1)].kind === 'form') { var e = g.exam[+s[2].slice(1)]; put(Object.assign(base, { from: 'exam', ja: e.ja, options: plainAll(N, e.options), answer: e.answer, why: e.why })); }
        else if (s[2] === 'c' && g.compare && g.compare.check) { var c = g.compare.check; put(Object.assign(base, { from: 'compare', ja: c.ja, options: plainAll(N, c.options), answer: c.answer, notes: c.notes })); }
      } else if (s[0] === 'x' && s[1] === 'n2') {
        var p = (B.review.n2 || [])[+s[2]];
        if (p) put({ src: src, key: src, set: 'rv', review: true, group: src, kind: 'gap', from: 'n2', level: 'N2', ja: p.q.ja, options: plainAll(N, p.q.options), answer: p.q.answer, why: p.q.why, p: p.p, en: p.en });
      } else if (s[0] === 'x') {
        var it = course[src];
        if (it) put({ src: src, key: src, set: 'rv', review: true, group: src, kind: 'gap', from: 'course', level: it.level, ja: it.ja, options: plainAll(N, it.options), answer: it.answer, why: it.why });
      }
    });
    ['ctx', 'use'].forEach(function (kind) {
      ((data && data[kind]) || []).forEach(function (src) {
        var s = String(src).split('.');
        var wi = words[s[1] + '.' + s[2]];
        var x = N.words[wi];
        if (s[0] !== 'w' || !x) return;
        var l = N.lessons[x.li];
        var v = N.wordAt(l, x.i);
        if (!v || !v.q) return;
        put({ src: src, key: src, set: 'u' + l.unit, review: false, group: l.id, kind: kind, from: 'word', level: 'N1', wi: wi, li: x.li, w: v.w, r: v.r, en: v.en, ja: v.q.ja || '', options: plainAll(N, v.q.options), answer: v.q.answer, why: v.q.why });
      });
    });
    cache = { bank: N.bank, data: data, list: list };
    return list;
  }
  function plainAll(N, list) { return (list || []).map(function (o) { return N.plain(o); }); }
  /* the items with the dates the learner met them (ctx.met): a lesson's questions with its three steps, a word with
     its day's Scene quiz */
  function items(ctx) {
    var met = ctx.met || { g: new Map(), w: new Map() };
    return all(ctx.N, ctx.data).map(function (x) {
      var at = x.review ? null : (x.from === 'word' ? met.w.get(x.wi) : met.g.get(x.li)) || null;
      return Object.assign({}, x, { at: at, next: !x.review });
    });
  }

  /* ---------------------------------------------------------------- the texts */
  var rightOf = function (x) { return x.options[x.answer - 1]; };
  /* a note of a compare check without its head (せいかい！, おしい！) */
  var bare = function (s) { return String(s || '').replace(/^\S+！\s*/, ''); };
  /* the sentence's pieces for Round: plain text, the drill's clue underlined, the gap */
  function segsOf(item, label) {
    var out = [];
    var u = false;
    String(item.ja || '').replace(/《[^》]*》/g, '').split(/(【|】|（　　）)/).forEach(function (t) {
      if (t === '【') { u = true; return; }
      if (t === '】') { u = false; return; }
      if (t === GAP) { out.push({ gap: { label: label, state: '' } }); return; }
      if (t) out.push({ t: t, u: u });
    });
    return out;
  }
  /* the sentence as a screen reader hears it: 空欄 at the gap, the clue marked (CONTRACTS 5) */
  function spoken(item) {
    var s = String(item.ja || '').replace(/《[^》]*》/g, '').replace(/【/g, '下線部：').replace(/】/g, '（下線ここまで）');
    return s.replace(GAP, '、空欄、').replace(/^、/, '').replace(/、([、。！？])/g, '$1');
  }
  /* the sentence with the right option in its gap (or 用法's right sentence) */
  function stamped(N, item) { return item.kind === 'use' ? rightOf(item) : N.plain(item.ja).replace(GAP, rightOf(item)); }
  function wordLine(item) { return item.w + (item.r && item.r !== item.w ? ' (' + item.r + ')' : '') + ': ' + item.en; }
  /* after a right answer: the pattern's or the word's gloss (drills and exam forms: the answer's why; a compare check:
     its note; an N2 pattern: the pattern and its meaning; a course sentence: its why) */
  /* the right form named before a why that does not name it, in lower case after the colon as the content writes its own
     (p-hi-10: 'そばから: what is read slips away…'; 'I' and a name keep their capital) */
  var named = function (item, why) {
    why = String(why || '');
    if (!why || why.indexOf(rightOf(item)) >= 0) return why;
    var w = /^(?:[A-Z][a-z]|A )/.test(why) && !/^I\b/.test(why) ? why.charAt(0).toLowerCase() + why.slice(1) : why;
    return rightOf(item) + ': ' + w;
  };
  function rightWhy(item) {
    if (item.from === 'drill') return named(item, Array.isArray(item.why) ? item.why[item.answer - 1] : item.why);
    if (item.from === 'compare') return named(item, bare((item.notes || [])[item.answer - 1]));
    if (item.from === 'n2') return item.p + ': ' + item.en;
    if (item.from === 'word') return wordLine(item);
    /* a course sentence's why (N2, N3) runs to several lines, which a right answer shows for under a second: the stamped
       sentence says it, and the whole why is kept for a miss (p-hi-5) */
    if (item.from === 'course') return '';
    return String(item.why || '');
  }
  /* after a miss: the option tapped, in its own words where the item has a note for each (a drill, a compare check),
     then the right one's, named; else the item's why */
  function missWhy(item, k) {
    var each = item.from === 'drill' && Array.isArray(item.why) ? item.why : item.from === 'compare' ? (item.notes || []).map(bare) : null;
    if (!each) return String(item.why || '');
    return [each[k], named(item, each[item.answer - 1])].filter(Boolean).join(' ');
  }
  function kicker(item) {
    if (item.review) return { ja: '復習 ' + item.level, en: 'Choose the form' };
    return KICK[item.kind === 'gap' ? item.from : item.kind] || KICK.drill;
  }
  var RIGHT_AS = { gap: 'the right form', ctx: 'the right word', use: 'the right sentence' };
  var MORE = { ja: 'あと1課で開きます', en: '1 more lesson to meet' };
  /* 用法's title, on one line of the card (12 characters of 26 px): 「見計らう」の使い方, or a long word alone,
     「非の打ち所がない」, as the kicker says what to do */
  function title(item) { return '「' + item.w + '」' + (len(item.w) <= 6 ? 'の使い方' : ''); }

  /* ---------------------------------------------------------------- the board */
  function el(tag, parent, attrs) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, String(attrs[k]));
    if (parent) parent.appendChild(e);
    return e;
  }
  /* a piece of the board's own in the fly layer: aria-hidden, never in the way of a tap */
  function piece(layer, css) {
    var d = document.createElement('div');
    d.setAttribute('aria-hidden', 'true');
    d.setAttribute(PIECE, '1');
    d.style.cssText = 'position: absolute; left: 0; top: 0; pointer-events: none; ' + (css || '');
    if (layer) layer.appendChild(d);
    return d;
  }
  var gone = function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); };
  var f2 = function (v) { return String(Math.round(v * 100) / 100); };
  /* a はなまる round an ellipse: Typing's hanamaruPath (ykGames.hanamaru) with its n scallops set on an ellipse of
     radii rx, ry (each a half circle on its chord), so it rings a stamped label of any width; and its length */
  function scallops(rx, ry) {
    var per = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
    var n = Math.max(9, Math.round(per / 11.2));
    var pts = [];
    for (var i = 0; i < n; i++) { var t = (i * 2 * Math.PI) / n - Math.PI / 2; pts.push([rx * Math.cos(t), ry * Math.sin(t)]); }
    var d = 'M' + f2(pts[0][0]) + ' ' + f2(pts[0][1]);
    var L = 0;
    for (var j = 0; j < n; j++) {
      var a = pts[j];
      var b = pts[(j + 1) % n];
      var r = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])) / 2;
      L += Math.PI * r;
      d += 'A' + f2(r) + ' ' + f2(r) + ' 0 0 1 ' + f2(b[0]) + ' ' + f2(b[1]);
    }
    return { d: d + 'Z', len: Math.ceil(L) + 2 };
  }

  function mount(host, api) {
    /* three kinds of motion: the round's own group (api.motion: the paper and the seals coming in, the intro), which a
       tap snaps to its end; Yaoki's; and a group for each answer (the seal's flight, the ink, the pile), made as the
       answer comes, so that a tap that snapped what was moving before it never hurries the answer's own motion */
    var m = api.motion;
    var M = window.ykMotion;
    var ym = M ? M.group() : m;
    var acts = [];
    var fresh = function () {
      if (!M) return null;
      var g = M.group();
      acts.push(g);
      return g;
    };
    var hurry = function () { acts.forEach(function (g) { if (g.busy()) g.finish(); }); };
    var W = api.w;
    var H = api.h;
    var LINES = api.yaoki.LINES;
    var svg = el('svg', null, { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true', focusable: 'false' });
    svg.style.display = 'block';
    svg.style.overflow = 'hidden';
    host.appendChild(svg);
    /* the scene, in a group that the hit-stop shakes */
    var scene = el('g', svg, {});
    var ride = el('g', scene, {});
    ride.style.transformOrigin = '54px 92px';
    var y = api.yaoki.draw(ride, { scale: 0.6, x: 54, y: 92, look: 'sticker', eyes: 1, bubble: api.bubble, motion: ym });
    y.idle(true);
    /* the desk, in front of him: its top (wood, light) and front (wood, dark) */
    el('rect', scene, { x: 0, y: 84, width: W, height: 36, fill: '#C98B4F' });
    el('rect', scene, { x: 0, y: 84, width: W, height: 8, fill: '#E9D3A6' });
    el('path', scene, { d: 'M0 92h' + W, stroke: '#A8733F', 'stroke-width': 1.5 });
    el('path', scene, { d: 'M18 101h64M128 108h90M246 100h78M40 114h52', stroke: '#B57C44', 'stroke-width': 1.4, 'stroke-linecap': 'round' });
    el('path', scene, { d: 'M0 84h' + W, stroke: INK, 'stroke-width': 2 });
    /* the ink pad: a round tin of red ink */
    el('path', scene, { d: 'M100 79v6a20 5 0 0 0 40 0v-6', fill: '#3A4566', stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' });
    el('ellipse', scene, { cx: 120, cy: 79, rx: 20, ry: 5, fill: RED, stroke: INK, 'stroke-width': 2 });
    el('path', scene, { d: 'M110 78.5c4-1.6 10-1.8 15-.8', stroke: '#E86A52', 'stroke-width': 1.6, fill: 'none', 'stroke-linecap': 'round' });
    /* its seal, standing beside it: an ivory stick, the red face at its foot */
    var stickAt = el('g', scene, { transform: 'translate(156 84)' });
    var stick = el('g', stickAt, {});
    stick.style.transformOrigin = '0px 0px';
    el('rect', stick, { x: -6, y: -27, width: 12, height: 27, rx: 5, fill: '#FFF8EC', stroke: INK, 'stroke-width': 2 });
    el('path', stick, { d: 'M-5 -3.5h10', stroke: RED, 'stroke-width': 3 });
    el('path', stick, { d: 'M-2.5 -22v12', stroke: '#E9D3A6', 'stroke-width': 2.4, 'stroke-linecap': 'round' });
    /* the pile of stamped papers, one for each right answer */
    var pile = el('g', scene, {});
    var papers = 0;
    /* the はなまる he holds up at five and ten in a row */
    var signAt = el('g', svg, { transform: 'translate(24 30)' });
    var sign = el('g', signAt, {});
    sign.style.transformOrigin = '0px 0px';
    sign.style.opacity = '0';
    el('circle', sign, { r: 15, fill: '#FFFFFF', stroke: INK, 'stroke-width': 2 });
    el('path', sign, { d: G.hanamaru(10, 9), fill: 'none', stroke: RED, 'stroke-width': 2, 'stroke-linejoin': 'round' });
    el('circle', sign, { r: 3.6, fill: 'none', stroke: RED, 'stroke-width': 2 });
    var shown = 0;
    var pieces = [];
    var keep = function (n) { pieces.push(n); return n; };
    var drop = function (n) { var i = pieces.indexOf(n); if (i >= 0) pieces.splice(i, 1); gone(n); };
    /* what a right answer left on the paper (the はなまる, 承認), cleared with the paper */
    var marks = [];

    /* paper k lands on the pile (it was counted as the answer came) */
    function addPaper(a, k) {
      var jx = [0, 3, -2, 4, -3, 1, -4, 2, -1, 3, -2, 0][k % 12];
      var g = el('g', pile, { transform: 'translate(' + (300 + jx) + ' ' + (84 - 4 * k) + ')' });
      var p = el('g', g, {});
      p.style.transformOrigin = '0px 0px';
      el('path', p, { d: 'M-26 -4l6 -6h52l-6 6z', fill: '#FFFDF6', stroke: INK, 'stroke-width': 1.5, 'stroke-linejoin': 'round' });
      el('rect', p, { x: -26, y: -4, width: 52, height: 4, fill: '#F1E8D2', stroke: INK, 'stroke-width': 1.5 });
      el('ellipse', p, { cx: 9, cy: -7, rx: 4.2, ry: 2, fill: 'none', stroke: RED, 'stroke-width': 1.5 });
      if (!a || api.reduced) return Promise.resolve();
      return a.anim(p, [{ transform: 'translateY(-34px)', opacity: 0 }, { transform: 'translateY(-34px)', opacity: 1, offset: 0.1 }, { transform: 'translateY(0px) scale(1.06, .8)', offset: 0.75 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'ease-in' });
    }
    /* Yaoki taps the ink pad with the seal (the intro) */
    function tapPad() {
      var lean = m.anim(ride, [{ transform: 'none' }, { transform: 'rotate(9deg)', offset: 0.45 }, { transform: 'none' }], { duration: 520, easing: 'ease-in-out' });
      var dip = m.anim(stick, [{ transform: 'none' }, { transform: 'translate(-20px, -14px) rotate(-8deg)', offset: 0.35 }, { transform: 'translate(-36px, -4px)', offset: 0.6 }, { transform: 'translate(-36px, 0px) scale(1.06, .9)', offset: 0.7 }, { transform: 'none' }], { duration: 640, easing: 'ease-in-out' });
      m.later(function () { y.say(LINES.start, 900); }, 280);
      return Promise.all([lean, dip]);
    }
    /* a seal's face with a label on it, in the fly layer, its middle at (x, y) */
    function face(label, x, yy, rot) {
      var box = keep(piece(api.layer, 'height: 38px; box-sizing: border-box; padding: 0 9px; border-radius: 10px; background: #FFF8EC; border: 2px solid ' + RED + '; box-shadow: inset 0 0 0 2px #FFF8EC, inset 0 0 0 3px ' + RED + ', 0 9px 12px rgba(27, 36, 64, 0.28); display: flex; align-items: center; justify-content: center; white-space: nowrap; transform-origin: 50% 50%'));
      var ink = document.createElement('span');
      ink.setAttribute('lang', 'ja');
      ink.textContent = label;
      ink.style.cssText = 'display: inline-block; font-family: ' + KLEE + '; font-weight: 600; font-size: 20px; line-height: 28px; color: ' + RED + '; transform: rotate(' + rot + 'deg)';
      box.appendChild(ink);
      var w = box.offsetWidth || 80;
      /* inside the frame, lifted (1.04) as it is */
      var edge = 2 + Math.ceil(w * 0.02);
      box.style.left = Math.max(edge, Math.min(390 - edge - w, x - w / 2)) + 'px';
      box.style.top = yy - 19 + 'px';
      return { box: box, ink: ink, w: w };
    }
    var mid = function (r) { return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };
    /* the face flies from the seal to the point on a slight arc, lifted (1.04) */
    function flyTo(a, f, from, to, ms) {
      var keys = M.arc(to.x - from.x, to.y - from.y, Math.min(26, Math.abs(to.y - from.y) / 4 + 10), 9).map(function (k) { return { transform: k.transform + ' scale(1.04)', offset: k.offset }; });
      keys[0].transform = 'scale(1.04)';
      return a.anim(f.box, keys, { duration: ms, easing: M.ease.inOut });
    }
    /* the hit-stop: a 40 ms hold, the desk shaken 2 px */
    function hitStop(a) {
      a.anim(scene, [{ transform: 'none' }, { transform: 'translateX(2px)', offset: 0.25 }, { transform: 'translateX(-2px)', offset: 0.6 }, { transform: 'none' }], { duration: 120, easing: 'linear' });
      return a.wait(40);
    }
    function press(a, f, dx, dy) {
      var at = 'translate(' + dx + 'px, ' + dy + 'px) ';
      return a.anim(f.box, [{ transform: at + 'scale(1.04)' }, { transform: at + 'scale(.92)', offset: 0.5 }, { transform: at + 'scale(1)' }], { duration: 140, easing: 'ease-out' });
    }
    /* a はなまる drawn round the stamped gap (r: the gap's box); drawn whole at once under reduced motion */
    function hanamaru(a, r) {
      var s = scallops(r.w / 2 + 4, r.h / 2 + 4);
      var bw = r.w + 24;
      var bh = r.h + 24;
      var wrap = keep(piece(api.layer, 'left: ' + (r.x - 12) + 'px; top: ' + (r.y - 12) + 'px; width: ' + bw + 'px; height: ' + bh + 'px'));
      wrap.setAttribute('data-yk-hanamaru', '1');
      var s2 = document.createElementNS(NS, 'svg');
      s2.setAttribute('width', bw);
      s2.setAttribute('height', bh);
      s2.setAttribute('viewBox', (-bw / 2) + ' ' + (-bh / 2) + ' ' + bw + ' ' + bh);
      s2.style.cssText = 'display: block; overflow: visible; transform: rotate(-4deg)';
      wrap.appendChild(s2);
      var path = el('path', s2, { d: s.d, fill: 'none', stroke: RED, 'stroke-width': 2.2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
      marks.push(wrap);
      if (api.reduced || !a) return Promise.resolve();
      path.style.strokeDasharray = String(s.len);
      path.style.strokeDashoffset = String(s.len);
      return a.anim(path, [{ strokeDashoffset: s.len }, { strokeDashoffset: 0 }], { duration: 300, easing: 'ease-out' });
    }
    /* 承認, a red stamp 44 px round, on a sentence's row: landing as the result's hanko lands, or at once, or faint */
    function approve(a, row, faint) {
      var r = row ? api.rect(row) : null;
      if (!r) return { p: Promise.resolve(), el: null };
      var wrap = keep(piece(api.layer, 'left: ' + (r.x + r.w - 62) + 'px; top: ' + (r.y + r.h / 2 - 22) + 'px; width: 44px; height: 44px'));
      wrap.setAttribute('data-yk-approve', faint ? 'faint' : '1');
      var op = faint ? 0.4 : 0.92;
      var st = piece(null, 'position: relative; width: 44px; height: 44px; box-sizing: border-box; border-radius: 50%; border: 2px solid ' + RED + '; box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.6), inset 0 0 0 3px ' + RED + '; display: flex; align-items: center; justify-content: center; color: ' + RED + '; font-family: ' + ROUND + '; font-size: 13px; font-weight: 800; line-height: 1; mix-blend-mode: multiply; transform: rotate(-9deg); opacity: ' + op);
      st.setAttribute('lang', 'ja');
      st.textContent = '承認';
      wrap.appendChild(st);
      if (!faint) marks.push(wrap);
      if (api.reduced || !a) return { p: Promise.resolve(), el: wrap };
      var p = a.anim(st, [{ opacity: 0, transform: 'scale(1.8) rotate(-20deg)' }, { opacity: op, transform: 'scale(.92) rotate(-9deg)', offset: 0.55 }, { opacity: op, transform: 'rotate(-9deg)' }], { duration: 300, easing: 'ease-out' });
      return { p: p, el: wrap };
    }
    /* Yaoki wipes the smudge away with a cloth swept across r (400 ms); the ink fades as it goes */
    function wipe(a, r, ink) {
      var cloth = keep(piece(api.layer, 'left: ' + (r.x - 14) + 'px; top: ' + (r.y + r.h / 2 - 13) + 'px; width: 36px; height: 26px'));
      cloth.innerHTML = '<svg width="36" height="26" viewBox="0 0 36 26" style="display: block"><path d="M4 7c7-5 21-6 28-2l-2 14c-8 3-20 3-27-1z" fill="#FFFFFF" stroke="#1B2440" stroke-width="2" stroke-linejoin="round"/><path d="M9 12c6-2 13-2 19 0" fill="none" stroke="#C9D0E3" stroke-width="2" stroke-linecap="round"/></svg>';
      var span = Math.max(30, r.w);
      var c = a.anim(cloth, [{ transform: 'translateX(0px) rotate(-6deg)', opacity: 0 }, { transform: 'translateX(' + span * 0.3 + 'px) rotate(4deg)', opacity: 1, offset: 0.25 }, { transform: 'translateX(' + span * 0.7 + 'px) rotate(-4deg)', opacity: 1, offset: 0.7 }, { transform: 'translateX(' + span + 'px) rotate(5deg)', opacity: 0 }], { duration: 400, easing: 'ease-in-out' });
      var b = ink ? a.anim(ink, [{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: 'ease-in' }) : Promise.resolve();
      return Promise.all([c, b]).then(function () { drop(cloth); if (ink) drop(ink); });
    }
    /* the はなまる he held up goes down after a while, or at once at a miss */
    var signUp = false;
    function signDown(now) {
      if (!signUp) return;
      signUp = false;
      if (api.reduced || now === true) { sign.style.opacity = '0'; return; }
      m.anim(sign, [{ opacity: 1 }, { opacity: 0 }], { duration: 160 }).then(function () { if (!signUp) sign.style.opacity = '0'; });
    }
    /* Yaoki's answer to a right stamp: a cheer and the はなまる held up at five and ten in a row, どーん！ for 起, else
       a nod */
    function react(a, info) {
      if (info.cheer) {
        y.act('cheer', { line: info.cheer === 2 ? LINES.run10 : LINES.run5 });
        sign.style.opacity = '1';
        signUp = true;
        if (!api.reduced && a) a.anim(sign, [{ transform: 'translateY(16px) scale(0)' }, { transform: 'translateY(-4px) scale(1.15)', offset: 0.6 }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
        m.later(signDown, 1400);
      } else if (info.out === 'kiai') {
        api.word(110, 34, 'どーん！', { tone: 'red' });
        y.act('hop');
      } else y.act('nod');
    }
    /* the old paper (a picture of the card, with what was stamped on it) out to the left, the new one in from the right,
       the seals fading in */
    function swap() {
      hurry();
      var card = api.find('[data-d="head"]');
      var left = marks.splice(0);
      if (api.reduced || !card || !M) { left.forEach(drop); return; }
      var r = api.rect(card);
      var old = card.cloneNode(true);
      [old].concat(Array.prototype.slice.call(old.querySelectorAll('*'))).forEach(function (n) {
        ['data-d', 'data-yk-gap', 'data-yk-under', 'data-yk-slot', 'aria-live', 'role'].forEach(function (k) { if (n.removeAttribute) n.removeAttribute(k); });
      });
      old.setAttribute('aria-hidden', 'true');
      old.setAttribute(PIECE, '1');
      old.style.position = 'absolute';
      old.style.left = r.x + 'px';
      old.style.top = r.y + 'px';
      old.style.width = r.w + 'px';
      old.style.height = r.h + 'px';
      old.style.margin = '0';
      old.style.boxSizing = 'border-box';
      old.style.pointerEvents = 'none';
      old.style.transform = 'none';
      old.style.opacity = '1';
      api.layer.insertBefore(old, api.layer.firstChild);
      keep(old);
      var away = [{ transform: 'none' }, { transform: 'translateX(' + -Math.ceil(r.x + r.w + 8) + 'px) rotate(-3deg)' }];
      m.anim(old, away, { duration: 200, easing: M.ease.in }).then(function () { drop(old); });
      left.forEach(function (n) { m.anim(n, away, { duration: 200, easing: M.ease.in }).then(function () { drop(n); }); });
      m.anim(card, [{ transform: 'translateX(' + Math.ceil(390 - r.x) + 'px)' }, { transform: 'none' }], { duration: 240, delay: 40, easing: M.ease.out });
      seals(160);
    }
    /* the seals (or 用法's slips) fade in, one after another, once Round has drawn them */
    function seals(delay) {
      if (api.reduced) return;
      Promise.resolve().then(function () {
        if (m.gone) return;
        for (var i = 0; i < 4; i++) { var b = api.option(i); if (b) m.anim(b, [{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay: delay + i * 30, easing: 'ease-out' }); }
      });
    }

    var board = {
      yaoki: y,
      intro: function () {
        api.sfx('swish');
        if (api.reduced) { y.say(LINES.start, 900); return Promise.resolve(); }
        var card = api.find('[data-d="head"]');
        var up = card ? m.anim(card, [{ opacity: 0, transform: 'translateY(28px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'ease-out' }) : Promise.resolve();
        seals(120);
        return Promise.all([up, tapPad()]);
      },
      show: function (slot, info) {
        y.mood(info.comeback ? 'firm' : 'idle');
        if (info.i === info.of - 1 && info.of > 1) y.say(LINES.last, 900);
        if (shown++ > 0) swap();
        return Promise.resolve();
      },
      right: function (slot, info) {
        var item = slot.item;
        var use = item.kind === 'use';
        var k = papers++;
        /* this paper, until the next one comes (Round moves on after 0.8 s even if a motion lags) */
        var on = shown;
        var here = function () { return shown === on; };
        if (api.reduced || !M) {
          /* nothing moves: the ink, the はなまる and the paper are there at once (Round holds them still a moment to be
             read, a tap going straight on, for every game) */
          if (use) approve(null, api.option(info.pick), false);
          else if (info.out === 'clean') { var g0 = api.find('[data-yk-gap]'); if (g0) Promise.resolve().then(function () { if (here() && g0.isConnected && !m.gone) hanamaru(null, api.rect(g0)); }); }
          addPaper(null, k);
          react(null, info);
          return Promise.resolve();
        }
        var a = fresh();
        /* the gap holds the answer from this tap on: hidden while the seal flies there and presses */
        var gap = use ? null : api.find('[data-yk-gap]');
        if (gap) a.anim(gap, [{ opacity: 0 }, { opacity: 0, offset: 0.97 }, { opacity: 1 }], { duration: 500, easing: 'linear' });
        return a.wait(0).then(function () {
          if (a.gone || !here()) return null;
          var seal = api.option(info.pick);
          if (use) return approve(a, seal, false).p;
          var r1 = seal ? api.rect(seal) : null;
          var r2 = gap ? api.rect(gap) : null;
          if (!r1 || !r2) return null;
          var from = mid(r1);
          var to = mid(r2);
          var f = face(rightOf(item), from.x, from.y, -4);
          return flyTo(a, f, from, to, 320).then(function () { return hitStop(a); }).then(function () { return press(a, f, to.x - from.x, to.y - from.y); }).then(function () {
            drop(f.box);
            return info.out === 'clean' && !a.gone && here() && gap.isConnected ? { ring: api.rect(gap) } : null;
          });
        }).then(function (then) {
          if (a.gone) return null;
          /* the ink is in: Yaoki nods, a paper lands on the pile, and a clean answer has its はなまる drawn round it */
          react(a, info);
          var ps = [addPaper(a, k)];
          if (then && then.ring) ps.push(hanamaru(a, then.ring));
          return Promise.all(ps);
        });
      },
      slip: function () { return Promise.resolve(); },
      miss: function (slot, info) {
        var item = slot.item;
        var use = item.kind === 'use';
        signDown(true);
        y.act('wobble');
        if (api.reduced || !M) return Promise.resolve();
        var a = fresh();
        var on = shown;
        return a.wait(0).then(function () {
          if (a.gone || shown !== on) return null;
          var seal = api.option(info.pick);
          if (use) {
            var st = approve(a, seal, true);
            return st.p.then(function () { if (a.gone || !st.el) return null; return wipe(a, api.rect(seal), st.el); });
          }
          var gap = api.find('[data-yk-gap]');
          var r1 = seal ? api.rect(seal) : null;
          var r2 = gap ? api.rect(gap) : null;
          if (!r1 || !r2) return null;
          var from = mid(r1);
          var to = mid(r2);
          /* off true: twice as far out and as crooked as a stamp may be */
          to = { x: to.x + 7, y: to.y + 5 };
          var f = face(info.wrong || '', from.x, from.y, -8);
          return flyTo(a, f, from, to, 320).then(function () { return press(a, f, to.x - from.x, to.y - from.y); }).then(function () {
            if (a.gone) return null;
            /* the face lifts off and leaves its ink, faint */
            f.box.style.background = 'transparent';
            f.box.style.borderColor = 'transparent';
            f.box.style.boxShadow = 'none';
            f.ink.style.opacity = '0.4';
            return wipe(a, r2, f.box);
          });
        });
      },
      back: function () {
        hurry();
        y.mood('idle');
        return Promise.resolve();
      },
      event: function () { return Promise.resolve(); },
      end: function (result) {
        y.look(0, 0);
        y.mood('idle');
        var line = result.tier === 0 ? LINES.end0 : result.tier === 1 ? LINES.end1 : LINES.end2;
        /* he presses the round's hanko himself: his hop lands as the hanko on the result does (it lands about 450 ms
           after the sheet appears, and the sheet appears as this resolves) */
        y.act('hop');
        if (api.reduced) { y.say(line, 1400); return Promise.resolve(); }
        m.later(function () { y.say(line, 1400); }, 560);
        return m.wait(130);
      },
      finish: function () { hurry(); if (ym !== m && ym.busy()) ym.finish(); },
      destroy: function () {
        y.destroy();
        acts.splice(0).forEach(function (g) { g.cancel(); });
        if (ym !== m) ym.cancel();
        pieces.splice(0).forEach(gone);
        marks.splice(0).forEach(gone);
        gone(svg);
      },
      state: function () {
        var gap = api.find('[data-yk-gap]');
        return {
          papers: papers,
          gap: gap ? String(gap.textContent || '').trim() : '',
          hanamaru: api.layer ? api.layer.querySelectorAll('[data-yk-hanamaru]').length : 0,
          approve: api.layer ? api.layer.querySelectorAll('[data-yk-approve="1"]').length : 0,
          yaoki: y.name(),
        };
      },
    };
    return board;
  }

  /* ---------------------------------------------------------------- the game */
  var def = {
    id: 'hanko', ja: 'はんこ', en: 'Stamp the gap', skill: { ja: '文法・語彙', en: 'Grammar and words' }, ready: true, hidden: false,
    icon: '<svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true" focusable="false"><ellipse cx="14" cy="23" rx="10" ry="3.6" fill="#FDEBE6" stroke="#C7361E" stroke-width="2"/><rect x="9" y="2.5" width="10" height="14" rx="4.5" fill="#FFF8EC" stroke="#1B2440" stroke-width="2"/><rect x="7" y="15" width="14" height="5.5" rx="1.8" fill="#C7361E" stroke="#1B2440" stroke-width="2"/></svg>',
    stages: null,
    boardH: 120,
    skin: SEAL,
    sets: function (ctx) {
      var units = (ctx && ctx.N && ctx.N.units) || [];
      /* needMore: a round takes at most two questions of a lesson, so a unit's questions deal a round only once a second
         lesson is met (p-hi-3): what the need line says while the questions are met but no round can be dealt */
      return units.map(function (u) { return { id: 'u' + u.n, ja: u.ja, en: 'Unit ' + u.n + ': ' + u.en, min: 4, needMore: MORE }; })
        .concat([{ id: 'rv', ja: '復習 N2・N3', en: 'Review: N2 and N3', min: 4 }]);
    },
    /* one pattern in every game (C3 K2): あと{n}{counter}で開きます · {n} more {thing} to meet */
    need: function (n) { return { ja: 'あと' + n + '問で開きます', en: n + (n === 1 ? ' more question' : ' more questions') + ' to meet' }; },
    items: items,
    /* at most two questions of one lesson in a round */
    clash: function (item, chosen) { var n = 0; chosen.forEach(function (c) { if (c.group === item.group) n += 1; }); return n >= 2; },
    begin: function (item, ctx, slot) {
      def.skin = item.kind === 'use' ? SLIP : SEAL;
      return { picked: -1, outcome: '', order: ctx.N.order(item.options.length, item.src + ':' + (slot ? slot.shows : 1)) };
    },
    view: function (item, st) {
      var done = st.outcome === 'right' || st.outcome === 'miss';
      var use = item.kind === 'use';
      var right = item.answer - 1;
      var options = st.order.map(function (k, i) {
        var label = item.options[k];
        var state = 'idle';
        if (done && i === st.picked) state = st.outcome === 'right' ? 'right' : 'wrong';
        else if (st.outcome === 'miss' && k === right) state = 'glow';
        return { label: label, sub: '', state: state, badge: '', say: state === 'right' ? 'right' : state === 'wrong' ? 'not this one' : state === 'glow' ? RIGHT_AS[item.kind] : '' };
      });
      var k = st.picked >= 0 ? st.order[st.picked] : -1;
      return {
        kicker: kicker(item),
        prompt: use ? { kind: 'doc', title: title(item), lead: '' } : { kind: 'sentence', segs: segsOf(item, st.outcome === 'right' ? rightOf(item) : '') },
        layout: use ? 'list' : 'grid2',
        options: options,
        action: null,
        play: null,
        hintable: false,
        hinted: false,
        feedback: st.outcome === 'right' ? { tone: 'right', ja: 'せいかい', en: 'Right', why: rightWhy(item) } : st.outcome === 'miss' ? { tone: 'wrong', ja: 'ちがいます', en: 'Not this one', why: missWhy(item, k) } : null,
        done: done,
      };
    },
    tap: function (item, st, i, ctx) {
      if (st.outcome || i < 0 || i >= st.order.length) return { st: st, outcome: '' };
      var k = st.order[i];
      var right = k === item.answer - 1;
      /* the live line reads the stamped sentence whole once Round has said its verdict */
      if (right && ctx && ctx.sh) { var sh = ctx.sh; var said = stamped(ctx.N, item); sh.later(function () { sh.live(said); }, 0); }
      return { st: Object.assign({}, st, { picked: i, outcome: right ? 'right' : 'miss' }), outcome: right ? 'right' : 'miss', wrong: right ? '' : item.options[k] };
    },
    answer: function (item, st) { return [st.order.indexOf(item.answer - 1)]; },
    /* a double miss goes to the notebook as the notebook's own question; a compare check has none there and stays on
       the weak list */
    notebook: function (item, wrong) { return item.from === 'compare' ? null : { src: item.src, wrong: wrong }; },
    label: function (item) {
      if (item.kind === 'gap') return { ja: window.ykN1.plain(item.ja), right: rightOf(item), en: item.from === 'n2' ? item.p + ': ' + item.en : '' };
      return { ja: item.w, right: item.r && item.r !== item.w ? item.r : '', en: item.en };
    },
    sr: function (item) {
      if (item.kind === 'use') return item.w + ': which sentence uses it rightly?';
      return spoken(item) + ' ' + kicker(item).en + '.';
    },
    board: { mount: mount },
    /* Node: every item the data names is rebuilt from the bank and keeps the rules: one gap, distinct options, the
       answer among them, the lengths, no N4 and no mock; the notebook asks every one of them (but the compare checks)
       with the same sentence, options and answer; every set can be told apart */
    selfCheck: function (ctx) {
      var bad = [];
      var N = ctx.N;
      var data = ctx.data;
      if (!data || !Array.isArray(data.gap) || !Array.isArray(data.ctx) || !Array.isArray(data.use)) return ['hanko: no data (game-hanko-data.js)'];
      var list = all(N, data);
      var named = data.gap.length + data.ctx.length + data.use.length;
      if (list.length !== named) bad.push('hanko: ' + (named - list.length) + ' of the data\'s ' + named + ' names are not in the bank');
      if (data.gap.length < 300 || data.ctx.length < 100 || data.use.length < 100) bad.push('hanko: too few items: ' + data.gap.length + ' gap, ' + data.ctx.length + ' ctx, ' + data.use.length + ' use');
      var seen = {};
      var sets = {};
      def.sets(ctx).forEach(function (s) { sets[s.id] = 0; });
      list.forEach(function (x) {
        var where = 'hanko ' + x.src + ': ';
        if (seen[x.key]) bad.push(where + 'named twice');
        seen[x.key] = 1;
        if (!/^[a-z0-9.]{1,48}$/.test(x.key)) bad.push(where + 'not a weak-list key');
        if (!(x.set in sets)) bad.push(where + 'in no set (' + x.set + ')');
        else sets[x.set] += 1;
        if (/^m\d/.test(x.src)) bad.push(where + 'a mock question');
        if (x.level !== 'N1' && x.level !== 'N2' && x.level !== 'N3') bad.push(where + 'of level ' + x.level);
        if (x.review !== (x.set === 'rv')) bad.push(where + 'review and set disagree');
        var o = x.options;
        if (o.length !== (x.from === 'compare' ? 3 : 4)) bad.push(where + o.length + ' options');
        if (o.some(function (v, i) { return !v || o.indexOf(v) !== i; })) bad.push(where + 'options not distinct');
        if (!(x.answer >= 1 && x.answer <= o.length)) bad.push(where + 'no answer among the options');
        var max = x.kind === 'use' ? MAX.usage : MAX.option;
        if (o.some(function (v) { return len(v) > max; })) bad.push(where + 'an option over ' + max + ' characters');
        if (x.kind === 'use') { if (!x.w || !x.en) bad.push(where + 'no word to ask about'); }
        else {
          var s = N.plain(x.ja);
          if (s.split(GAP).length !== 2) bad.push(where + 'not exactly one gap');
          if (len(s) > MAX.sentence) bad.push(where + 'a sentence over ' + MAX.sentence + ' characters');
          if (/[【】]/.test(String(x.ja).replace(/【[^【】]+】/g, ''))) bad.push(where + 'a clue not closed');
        }
        if (x.from === 'drill' && (!Array.isArray(x.why) || x.why.length !== o.length || x.why.some(function (w) { return !w; }))) bad.push(where + 'not a why for each option');
        if (x.from === 'compare' && (!Array.isArray(x.notes) || x.notes.length !== o.length)) bad.push(where + 'not a note for each option');
        if (x.from === 'compare') return;
        var q = N.item(x.src);
        if (!q) { bad.push(where + 'the notebook cannot rebuild it'); return; }
        var same = q.options.length === o.length && q.options.every(function (v, i) { return N.plain(v) === o[i]; }) && q.answer === x.answer;
        if (!same) bad.push(where + 'the notebook asks it with other options');
        if (x.kind !== 'use' && N.plain(q.ja) !== N.plain(x.ja)) bad.push(where + 'the notebook asks another sentence');
      });
      Object.keys(sets).forEach(function (k) { if (!sets[k]) bad.push('hanko: set ' + k + ' is empty'); });
      return bad;
    },
  };
  G.register(def);
})();
