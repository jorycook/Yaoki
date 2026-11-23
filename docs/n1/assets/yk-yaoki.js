/* Yaoki N1: Yaoki as a live SVG drawing (window.ykYaoki), for the new screens (the round, the hub, the second eye) and the
 * games' boards. The app's other screens keep their static drawing (one <svg> each, labelled "Yaoki…"), which CSS
 * alone makes breathe and blink; this one carries data-yk-live, so that CSS leaves it alone, and moves itself.
 *
 * The drawing is the app's 100-unit Yaoki (Main.dc.html), his base at (50, 94): every act turns and squashes him about
 * his base, as a daruma rocks. Faces and marks are Yaoki Typing's (docs/typing/game.js, FACE and drawDaruma).
 *
 *   const y = ykYaoki.mount(host, { size: 64, look: 'flat', eyes: 1, label: 'Yaoki' });   // host: an empty div
 *   const y = ykYaoki.draw(g, { scale: 0.6, x, y, look: 'sticker', eyes: 1, bubble: api.bubble, motion: api.motion });
 *       // inside a board's <svg>: his base at (x, y) of g's frame. To move him about, draw him into a <g> of your own
 *       // and move that <g>; y.place(x, y) moves him at once.
 *   y.el                      the <svg> (mount) or the <g> (draw)
 *   y.face({ eyes, brows, mouth, blush, sweat, mark }, name)   at once (Safari does not animate a path's d)
 *        eyes: open wide closed joy dizzy · brows: normal worried up firm · mouth: normal happy o yawn grit grin
 *   y.mood(name)              a held face: idle happy joy worried firm listen talk think (talk moves the mouth every
 *                             160 ms until the mood changes; listen leans him 6 degrees). It ends the face changes an
 *                             act still had to come (a fall snapped to its end must not turn dizzy over the next item);
 *                             the act's body motion goes on
 *   y.look(x, y)              pupils toward (x, y), each from -1 to 1, 2.4 units at most, over 200 ms
 *   y.act(name, opts)         a one-shot body motion with its face timeline; resolves when it is over (table below)
 *   y.say(text, ms)           a speech bubble (mount: a sibling of the drawing in the host, which should be
 *                             position: relative; draw: opts.bubble(x, y, text, ms), the round's api.bubble)
 *   y.eyes(n)                 0, 1 or 2 pupils (1: the right eye as seen, cx 61, painted first; 2: both)
 *   y.idle(on)                breathing and blinking (endless Web Animations); off under reduced motion and html.yk-still
 *   y.name()                  the face he shows now (a mood, or the act's face: wide, dizzy, firm, joy, worried…)
 *   y.state()                 { face, mood, eyes, act } for tests
 *   y.label(text)             the drawing's accessible name (mount only)
 *   y.destroy()
 *
 * Acts (opts.line: the bubble's line where the act has one):
 *   nod     rotate 0 -> 4 -> 0 degrees, 300 ms; happy mouth 600 ms
 *   hop     squash, up 18 units, land, 900 ms; joy eyes 150-600 ms; four sparkles at the top
 *   cheer   a hop and a line (opts.line, else いいね！); joy eyes, a grin, sparkles
 *   wobble  rocks 10, -8, 6, -4, 2, 0 degrees, 900 ms; worried brows, an o mouth, sweat
 *   flinch  a small squash and -4 degrees, 320 ms; wide eyes 400 ms, the ! mark 500 ms
 *   fall    tips to -77 degrees (220 ms), lies dizzy with three stars going round (600 ms), rights himself on a damped
 *           rock (900 ms), 1.72 s; wide, then dizzy, then firm brows and gritted teeth with the line よいしょ！
 *   getup   the last 900 ms of fall, from lying; firm brows and a line (opts.line, else おかえり！)
 *   squash  (1.08, .88) and back, 220 ms
 *   spin    up 24 units and a full turn about his middle (50, 47), 1 s; joy
 *   paint   the second pupil (cx 39) pops in with an ink ring, specks and a brush, 1.3 s; the other eye blinks after;
 *           happy mouth. After it he has two eyes
 * Under reduced motion no body motion runs: the face timeline still plays (and the line), and the act resolves after
 * 150 ms. In test mode (html.yk-test) every act is logged to window.__ykYaokiActs as { act, at }.
 * Everything moves through ykMotion (yk-motion.js), so window.__ykGamesFast speeds it up for tests. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var INK = '#1B2440';
  var BODY = 'M50 6c26 0 40 20 40 46 0 24-16 42-40 42S10 76 10 52C10 26 24 6 50 6z';
  var SHINE = 'M21 30c-5 8-6 19-4 29 1 3 5 2 5-1-1-9 0-18 4-24 2-3-3-7-5-4zM34 14c-3 1-6 3-8 5-2 2 1 5 3 3 2-2 4-3 6-4 3-1 2-5-1-4z';
  var GOLD = 'M38 74h24M42 82h16';
  var EYES = { closed: 'M31 42c4 2 12 2 16 0M53 42c4 2 12 2 16 0', joy: 'M31 45c4-6 12-6 16 0M53 45c4-6 12-6 16 0', dizzy: 'M33 37l10 5-10 5M67 37l-10 5 10 5' };
  var BROWS = { normal: 'M28 30c6-5 14-5 19 0M53 30c5-5 13-5 19 0', worried: 'M28 32c6-2 13-5 19-9M53 23c6 4 13 7 19 9', up: 'M28 27c6-6 14-6 19-1M53 26c5-5 13-5 19 1', firm: 'M28 25c6 2 13 4 19 7M53 32c6-3 13-5 19-7' };
  var MOUTH = { normal: 'M44 55c4 3 8 3 12 0', happy: 'M41 54c5 5 13 5 18 0', grit: 'M43 56h14', grin: 'M41 53h18c-1.5 7-16.5 7-18 0z' };
  var SWEAT = 'M84 18c3 5 5 8 5 11a5 5 0 0 1-10 0c0-3 2-6 5-11z';
  var STAR = 'M0 -9l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L0 4.9-5.4 7.8l1.1-6.1-4.5-4.3 6.1-.8z';
  var SPARK = 'M0 -7L1.7 -1.7 7 0 1.7 1.7 0 7-1.7 1.7-7 0-1.7-1.7z';
  /* his lines (Yaoki Typing's, docs/typing/game.js OWN_LINES), shown in a bubble */
  var LINES = { start: 'いくよ！', half: 'はんぶん！', last: 'ラスト！', run5: 'いいね！', run10: 'すごい！', run20: 'さすが！', run40: 'かんぺき！', kiai: 'もう大丈夫！', up: 'よいしょ！', weak: 'にがて克服！', record: '新記録！', end0: 'やったね！', end1: 'おつかれ！', end2: 'つぎがある！', back: 'おかえり！', both: '両目が入りました！' };
  /* the held faces */
  var MOODS = {
    idle: { eyes: 'open', brows: 'normal', mouth: 'normal', blush: false, sweat: false, mark: false },
    happy: { eyes: 'open', brows: 'normal', mouth: 'happy', blush: true, sweat: false, mark: false },
    joy: { eyes: 'joy', brows: 'up', mouth: 'grin', blush: true, sweat: false, mark: false },
    worried: { eyes: 'open', brows: 'worried', mouth: 'o', blush: false, sweat: true, mark: false },
    firm: { eyes: 'open', brows: 'firm', mouth: 'grit', blush: false, sweat: false, mark: false },
    listen: { eyes: 'wide', brows: 'up', mouth: 'o', blush: false, sweat: false, mark: false },
    talk: { eyes: 'open', brows: 'normal', mouth: 'o', blush: false, sweat: false, mark: false },
    think: { eyes: 'open', brows: 'up', mouth: 'normal', blush: false, sweat: false, mark: false },
  };

  var M = function () { return window.ykMotion; };
  var reduced = function () { return !!(M() && M().reduced()); };
  var still = function () { return !!(M() && M().still()); };
  function testMode() { try { return document.documentElement.classList.contains('yk-test'); } catch (e) { return false; } }

  function el(tag, parent, attrs) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs || {}) if (attrs[k] != null) n.setAttribute(k, String(attrs[k]));
    if (parent) parent.appendChild(n);
    return n;
  }
  function show(n, on) { n.style.display = on ? '' : 'none'; }
  function stop(node) {
    if (!node || !node.getAnimations) return;
    node.getAnimations().forEach(function (a) { try { a.cancel(); } catch (e) {} });
  }

  /* one Yaoki inside `into` (an <svg> or a <g>), with its own motion group unless one is given */
  function create(into, root, o) {
    var sticker = o.look === 'sticker';
    var m = o.motion || (M() ? M().group() : null);
    var own = !o.motion;
    var shadow = el('ellipse', root, { class: 'yk-shadow', cx: 50, cy: 95, rx: 22, ry: 4.5, fill: INK, opacity: '.18' });
    var pose = el('g', root, { class: 'yk-pose' });
    pose.style.transformOrigin = '50px 94px';
    var lean = el('g', pose, { class: 'yk-lean' });
    lean.style.transformOrigin = '50px 94px';
    var breath = el('g', lean, { class: 'yk-breath' });
    breath.style.transformOrigin = '50px 94px';
    if (sticker) el('path', breath, { d: BODY, fill: INK, transform: 'translate(3.5 4.5)' });
    el('path', breath, { d: BODY, fill: '#E2452B', stroke: sticker ? INK : null, 'stroke-width': sticker ? 2.6 : null, 'stroke-linejoin': 'round' });
    if (sticker) el('path', breath, { d: SHINE, fill: '#FFFFFF', opacity: '.5' });
    el('ellipse', breath, { cx: 50, cy: 42, rx: 27, ry: 23, fill: '#FFF6EA', stroke: sticker ? INK : null, 'stroke-width': sticker ? 2 : null });
    el('path', breath, { d: GOLD, stroke: '#F2B43A', 'stroke-width': 3.5, 'stroke-linecap': 'round', fill: 'none' });
    var blush = el('g', breath, { fill: '#F59A8A', opacity: '.6' });
    el('ellipse', blush, { cx: 31, cy: 55, rx: 5, ry: 3 });
    el('ellipse', blush, { cx: 69, cy: 55, rx: 5, ry: 3 });
    var eyesG = el('g', breath, { class: 'yk-eyes' });
    eyesG.style.transformOrigin = '50px 42px';
    var whites = [39, 61].map(function (x) { return el('circle', eyesG, { cx: x, cy: 42, r: 8, fill: '#FFFFFF', stroke: INK, 'stroke-width': 2.5 }); });
    var pupils = el('g', eyesG, { class: 'yk-pupils' });
    /* the right eye as seen (cx 61), the daruma's own left, is painted first; the other (cx 39) only after a pass */
    var pupilR = el('circle', pupils, { cx: 61, cy: 42, r: 4, fill: INK });
    var pupilLg = el('g', pupils, {});
    pupilLg.style.transformOrigin = '39px 42px';
    var pupilL = el('circle', pupilLg, { cx: 39, cy: 42, r: 4, fill: INK });
    var shape = el('path', eyesG, { class: 'yk-eyeshape', fill: 'none', stroke: INK, 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    var brows = el('path', breath, { d: BROWS.normal, stroke: INK, 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' });
    var mouthP = el('path', breath, { d: MOUTH.normal, stroke: INK, 'stroke-width': 2.5, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    var mouthO = el('ellipse', breath, { cx: 50, cy: 57, rx: 3.2, ry: 4.2, fill: INK });
    var tongue = el('ellipse', breath, { cx: 50, cy: 57.4, rx: 4, ry: 1.6, fill: '#F07A6A' });
    var sweat = el('path', breath, { d: SWEAT, fill: '#9FD3F5', stroke: INK, 'stroke-width': 2 });
    /* the ! over his head at a miss: a white round with an ink edge and a red mark */
    var mark = el('g', breath, { transform: 'translate(86 4) rotate(12)' });
    el('circle', mark, { r: 10, fill: '#FFFFFF', stroke: INK, 'stroke-width': 2.5 });
    el('path', mark, { d: 'M0 -6.5v7', stroke: '#C7361E', 'stroke-width': 3.6, 'stroke-linecap': 'round' });
    el('circle', mark, { cy: 5.2, r: 2, fill: '#C7361E' });
    /* the dizzy stars, going round his head while he lies */
    var starsG = el('g', lean, {});
    var stars = [0, 1, 2].map(function () {
      var g = el('g', starsG, {});
      g.style.opacity = '0';
      el('path', g, { d: STAR, transform: 'scale(.62)', fill: '#F2B43A', stroke: INK, 'stroke-width': 2.6, 'stroke-linejoin': 'round' });
      return g;
    });
    var fx = el('g', root, { class: 'yk-fx' });

    var nEyes = o.eyes == null ? 1 : o.eyes;
    var cur = Object.assign({}, MOODS.idle);
    var moodName = 'idle';
    var faceName = 'idle';
    var actName = '';
    var actTimers = [];
    var talk = 0;
    var bubbleEl = null;
    var bubbleT = 0;
    var gone = false;
    var lookAt = [0, 0];

    function render() {
      var f = cur;
      var open = f.eyes === 'open' || f.eyes === 'wide';
      var wide = f.eyes === 'wide';
      whites.forEach(function (w) { w.setAttribute('r', wide ? 9.5 : 8); show(w, open); });
      pupilR.setAttribute('r', wide ? 2.6 : 4);
      pupilL.setAttribute('r', wide ? 2.6 : 4);
      show(pupilR, open && nEyes >= 1);
      show(pupilL, open && nEyes >= 2);
      if (!open) shape.setAttribute('d', EYES[f.eyes] || EYES.closed);
      show(shape, !open);
      brows.setAttribute('d', BROWS[f.brows] || BROWS.normal);
      var o2 = f.mouth === 'o' || f.mouth === 'yawn';
      if (o2) {
        mouthO.setAttribute('cy', f.mouth === 'yawn' ? 58 : 57);
        mouthO.setAttribute('rx', f.mouth === 'yawn' ? 4.6 : 3.2);
        mouthO.setAttribute('ry', f.mouth === 'yawn' ? 6.4 : 4.2);
      }
      show(mouthO, o2);
      var grin = f.mouth === 'grin';
      mouthP.setAttribute('d', MOUTH[f.mouth] || MOUTH.normal);
      mouthP.setAttribute('fill', grin ? INK : 'none');
      mouthP.setAttribute('stroke', grin ? 'none' : INK);
      show(mouthP, !o2);
      show(tongue, grin);
      show(blush, !!f.blush);
      show(sweat, !!f.sweat);
      show(mark, !!f.mark);
    }
    function setFace(f, name) {
      if (gone) return;
      cur = Object.assign({}, cur, f || {});
      if (name) faceName = name;
      render();
    }
    function stopTalk() { if (talk) { clearInterval(talk); talk = 0; } }
    function backToMood() { setFace(MOODS[moodName] || MOODS.idle, moodName); }
    function clearAct() {
      actTimers.forEach(function (t) { if (m) m.clear(t); });
      actTimers = [];
      stop(pose);
      pose.style.transform = '';
      stop(starsG);
      stars.forEach(function (s) { stop(s); s.style.opacity = '0'; s.style.transform = ''; });
      Array.prototype.slice.call(fx.querySelectorAll('[data-yk-spark]')).forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
      if (moodName !== 'listen') lean.style.transform = '';
    }
    /* a face change at t ms into the act (t scaled for tests) */
    function at(t, fn) { if (!m) { fn(); return; } actTimers.push(m.later(fn, t)); }
    function body(keys, opts) { return m && !reduced() ? m.anim(pose, keys, opts) : Promise.resolve(); }
    function sparkles(n, cx, cy, spread) {
      if (!m || reduced()) return;
      for (var i = 0; i < n; i++) {
        var a = (-Math.PI / 2) + (i - (n - 1) / 2) * 0.7;
        var g = el('g', fx, { 'data-yk-spark': '1' });
        el('path', g, { d: SPARK, fill: '#F2B43A', stroke: INK, 'stroke-width': 1.2 });
        var x = cx + Math.cos(a) * spread;
        var y = cy + Math.sin(a) * spread;
        g.style.opacity = '0';
        g.style.transformOrigin = '0px 0px';
        m.anim(g, [
          { transform: 'translate(' + cx + 'px, ' + cy + 'px) scale(.2)', opacity: 0 },
          { transform: 'translate(' + x + 'px, ' + y + 'px) scale(1)', opacity: 1, offset: 0.4 },
          { transform: 'translate(' + x + 'px, ' + (y - 6) + 'px) scale(.6)', opacity: 0 },
        ], { duration: 640, delay: 120 + i * 60, easing: 'ease-out' }).then(function () { if (g.parentNode) g.parentNode.removeChild(g); });
      }
    }
    function line(text, ms) { if (text) self.say(text, ms || 1400); }

    var HOP = [
      { transform: 'none', offset: 0 },
      { transform: 'scale(1.05, .92)', offset: 0.15 },
      { transform: 'translateY(-18px) scale(.97, 1.04)', offset: 0.45 },
      { transform: 'scale(1.06, .9)', offset: 0.75 },
      { transform: 'none', offset: 1 },
    ];
    var ACTS = {
      nod: function () {
        setFace({ mouth: 'happy' }, 'happy');
        at(600, backToMood);
        return body([{ transform: 'none' }, { transform: 'rotate(4deg)', offset: 0.4 }, { transform: 'none' }], { duration: 300, easing: 'ease-out' });
      },
      hop: function () {
        at(150, function () { setFace({ eyes: 'joy' }, 'joy'); });
        at(600, backToMood);
        sparkles(4, 50, 2, 16);
        return body(HOP, { duration: 900, easing: 'ease-in-out' });
      },
      cheer: function (opts) {
        setFace({ eyes: 'joy', mouth: 'grin', brows: 'up', blush: true }, 'joy');
        line(opts.line || LINES.run5, 1300);
        sparkles(4, 50, 2, 18);
        at(1100, backToMood);
        return body(HOP, { duration: 900, easing: 'ease-in-out' });
      },
      wobble: function () {
        setFace({ brows: 'worried', mouth: 'o', sweat: true }, 'worried');
        at(900, backToMood);
        return body([0, 10, -8, 6, -4, 2, 0].map(function (d, i) { return { transform: d ? 'rotate(' + d + 'deg)' : 'none', offset: i / 6 }; }), { duration: 900, easing: 'ease-in-out' });
      },
      flinch: function () {
        setFace({ eyes: 'wide', mark: true }, 'wide');
        at(400, function () { setFace({ eyes: (MOODS[moodName] || MOODS.idle).eyes }); });
        at(500, backToMood);
        return body([{ transform: 'none' }, { transform: 'rotate(-4deg) scale(1.02, .94)', offset: 0.3 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
      },
      fall: function () {
        if (reduced()) {
          setFace({ eyes: 'dizzy', brows: 'normal', mouth: 'o', mark: false }, 'dizzy');
          at(600, function () { setFace({ eyes: 'open', brows: 'firm', mouth: 'grit' }, 'firm'); line(LINES.up, 900); });
          at(1200, backToMood);
          return null;
        }
        setFace({ eyes: 'wide', mark: false }, 'wide');
        at(220, function () { setFace({ eyes: 'dizzy', mouth: 'o' }, 'dizzy'); orbit(); });
        at(820, function () { setFace({ eyes: 'open', brows: 'firm', mouth: 'grit' }, 'firm'); line(LINES.up, 900); });
        at(1720, backToMood);
        var rock = M().damped(-77, 4.5, 11, 12);
        return body([{ transform: 'none' }, { transform: 'rotate(-77deg)' }], { duration: 220, easing: M().ease.in })
          .then(function (ok) { return ok === false || gone ? false : body([{ transform: 'rotate(-77deg)' }, { transform: 'rotate(-77deg)' }], { duration: 600 }); })
          .then(function (ok) { return ok === false || gone ? false : body(rock, { duration: 900, easing: 'linear' }); });
      },
      getup: function (opts) {
        setFace({ eyes: 'open', brows: 'firm', mouth: 'grit' }, 'firm');
        line(opts.line || LINES.back, 1400);
        at(900, backToMood);
        return body(M().damped(-77, 4.5, 11, 12), { duration: 900, easing: 'linear' });
      },
      squash: function () {
        return body([{ transform: 'none' }, { transform: 'scale(1.08, .88)', offset: 0.35 }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
      },
      spin: function () {
        setFace({ eyes: 'joy', mouth: 'grin', blush: true }, 'joy');
        at(1000, backToMood);
        var keys = [];
        for (var i = 0; i <= 8; i++) {
          var u = i / 8;
          var up = -24 * 4 * u * (1 - u);
          keys.push({ transform: 'translateY(' + up.toFixed(2) + 'px) translate(0px, -47px) rotate(' + Math.round(360 * u) + 'deg) translate(0px, 47px)', offset: u });
        }
        keys[8].transform = 'none';
        return body(keys, { duration: 1000, easing: 'ease-in-out' });
      },
      paint: function () {
        nEyes = 2;
        render();
        setFace({ mouth: 'happy' }, 'happy');
        if (!m || reduced()) { at(600, backToMood); return null; }
        var pop = m.anim(pupilLg, [{ transform: 'scale(0)' }, { transform: 'scale(1.15)', offset: 0.7 }, { transform: 'none' }], { duration: 420, delay: 380, easing: M().ease.pop });
        var ring = el('circle', fx, { cx: 39, cy: 42, r: 4, fill: 'none', stroke: INK, 'stroke-width': 1.5, 'data-yk-spark': '1' });
        ring.style.transformOrigin = '39px 42px';
        ring.style.opacity = '0';
        m.anim(ring, [{ opacity: 0, transform: 'none' }, { opacity: 0.9, offset: 0.1 }, { opacity: 0, transform: 'scale(2.5)' }], { duration: 500, delay: 420, easing: 'ease-out' }).then(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); });
        [[-1, -0.6], [0.9, -0.9], [0.2, 1]].forEach(function (d, i) {
          var s = el('circle', fx, { cx: 39, cy: 42, r: 1.6, fill: INK, 'data-yk-spark': '1' });
          s.style.opacity = '0';
          var far = 6 + i * 2;
          m.anim(s, [{ opacity: 0, transform: 'none' }, { opacity: 1, offset: 0.3 }, { opacity: 0, transform: 'translate(' + (d[0] * far) + 'px, ' + (d[1] * far) + 'px)' }], { duration: 420, delay: 440, easing: 'ease-out' }).then(function () { if (s.parentNode) s.parentNode.removeChild(s); });
        });
        var brush = el('g', fx, { 'data-yk-spark': '1' });
        el('path', brush, { d: 'M44 33l20-22', stroke: '#C98B4F', 'stroke-width': 4, 'stroke-linecap': 'round' });
        el('path', brush, { d: 'M39.5 41.5c-2.5-3-1.5-7.5 2.5-9.5l3.5 3.5c-1.5 4-3 5.5-6 6z', fill: INK });
        brush.style.transformOrigin = '44px 33px';
        brush.style.opacity = '0';
        var stroke = m.anim(brush, [
          { opacity: 0, transform: 'translate(26px, -30px) rotate(12deg)' },
          { opacity: 1, transform: 'translate(6px, -8px) rotate(4deg)', offset: 0.3 },
          { opacity: 1, transform: 'none', offset: 0.5 },
          { opacity: 1, transform: 'translate(-1px, 1px) rotate(-3deg)', offset: 0.62 },
          { opacity: 1, transform: 'translate(10px, -12px) rotate(6deg)', offset: 0.8 },
          { opacity: 0, transform: 'translate(30px, -34px) rotate(12deg)' },
        ], { duration: 900, easing: 'ease-in-out' }).then(function () { if (brush.parentNode) brush.parentNode.removeChild(brush); });
        /* the other eye blinks after */
        at(1000, function () { if (!reduced()) m.anim(eyesG, [{ transform: 'none' }, { transform: 'scaleY(.1)', offset: 0.5 }, { transform: 'none' }], { duration: 220 }); });
        at(1300, backToMood);
        return Promise.all([pop, stroke, m.wait(1300)]);
      },
    };
    /* three stars going round his head (r 30 across, 9 down) for the 600 ms he lies there */
    function orbit() {
      if (!m || reduced()) return;
      stars.forEach(function (s, k) {
        var keys = [];
        for (var i = 0; i <= 12; i++) {
          var a = (i / 12) * Math.PI * 2 + (k * 2 * Math.PI) / 3;
          keys.push({ transform: 'translate(' + (50 + Math.cos(a) * 30).toFixed(2) + 'px, ' + (-6 + Math.sin(a) * 9).toFixed(2) + 'px)', opacity: i === 12 ? 0 : 1 });
        }
        m.anim(s, keys, { duration: 600, easing: 'linear' }).then(function () { s.style.opacity = '0'; });
      });
    }

    var self = {
      el: into,
      face: function (f, name) { setFace(f, name || faceName); },
      mood: function (name) {
        if (gone) return;
        stopTalk();
        actTimers.forEach(function (t) { if (m) m.clear(t); });
        actTimers = [];
        moodName = MOODS[name] ? name : 'idle';
        lean.style.transform = moodName === 'listen' && !reduced() ? 'rotate(6deg)' : '';
        if (moodName === 'think') self.look(0.6, -0.8);
        backToMood();
        if (moodName === 'talk') {
          var open = true;
          talk = setInterval(function () { if (gone || moodName !== 'talk') { stopTalk(); return; } open = !open; setFace({ mouth: open ? 'o' : 'normal' }); }, 160);
        }
      },
      look: function (x, y) {
        if (gone) return;
        x = Math.max(-1, Math.min(1, +x || 0));
        y = Math.max(-1, Math.min(1, +y || 0));
        var to = 'translate(' + (2.4 * x).toFixed(2) + 'px, ' + (2.4 * y).toFixed(2) + 'px)';
        var from = 'translate(' + (2.4 * lookAt[0]).toFixed(2) + 'px, ' + (2.4 * lookAt[1]).toFixed(2) + 'px)';
        lookAt = [x, y];
        stop(pupils);
        if (!m || reduced()) { pupils.style.transform = to; return; }
        m.anim(pupils, [{ transform: from }, { transform: to }], { duration: 200, easing: 'ease-out' });
      },
      act: function (name, opts) {
        opts = opts || {};
        if (gone || !ACTS[name]) return Promise.resolve();
        if (testMode()) (window.__ykYaokiActs = window.__ykYaokiActs || []).push({ act: name, at: Date.now() });
        clearAct();
        actName = name;
        var p = ACTS[name](opts);
        var done = function () { if (actName === name) actName = ''; };
        /* under reduced motion only the face moves: the act is over for the caller after 150 ms */
        if (reduced() || !p) return (m ? m.wait(150) : Promise.resolve()).then(done);
        return p.then(done, done);
      },
      say: function (text, ms) {
        if (gone || !text) return Promise.resolve();
        ms = ms || 1400;
        if (o.bubble) {
          var s = o.scale || 1;
          return o.bubble(o.x + 14 * s, o.y - 96 * s, text, ms);
        }
        if (!o.host) return Promise.resolve();
        if (bubbleEl && bubbleEl.parentNode) bubbleEl.parentNode.removeChild(bubbleEl);
        clearTimeout(bubbleT);
        var b = bubbleEl = document.createElement('div');
        b.setAttribute('aria-hidden', 'true');
        b.setAttribute('lang', 'ja');
        b.textContent = text;
        b.style.cssText = 'position: absolute; left: 50%; bottom: 92%; height: 28px; box-sizing: border-box; padding: 0 10px; border-radius: 14px; background: #FFFFFF; border: 2px solid #1B2440; color: #1B2440; font-size: 13px; font-weight: 800; line-height: 24px; white-space: nowrap; pointer-events: none; transform-origin: 20% 100%';
        try { if (getComputedStyle(o.host).position === 'static') o.host.style.position = 'relative'; } catch (e) {}
        o.host.appendChild(b);
        if (m && !reduced()) m.anim(b, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.05)', offset: 0.6 }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'ease-out' });
        return new Promise(function (res) {
          bubbleT = setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); if (bubbleEl === b) bubbleEl = null; res(); }, M() ? M().ms(ms) : ms);
        });
      },
      eyes: function (n) { nEyes = Math.max(0, Math.min(2, +n || 0)); render(); },
      idle: function (on) {
        stop(breath);
        stop(eyesG);
        if (!on || gone || !m || reduced() || still()) return;
        m.anim(breath, [{ transform: 'none' }, { transform: 'scale(1.008, 1.022)' }], { duration: 2200 * M().speed(), easing: 'ease-in-out', iterations: Infinity, direction: 'alternate' });
        m.anim(eyesG, [{ transform: 'none', offset: 0 }, { transform: 'none', offset: 0.94 }, { transform: 'scaleY(.1)', offset: 0.965 }, { transform: 'none', offset: 1 }], { duration: 4600 * M().speed(), iterations: Infinity });
      },
      place: function (x, y) {
        if (!o.bubble && !o.placed) return;
        o.x = x;
        o.y = y;
        into.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + (o.scale || 1) + ') translate(-50 -94)');
      },
      name: function () { return faceName; },
      state: function () { return { face: faceName, mood: moodName, eyes: nEyes, act: actName }; },
      label: function (text) { if (into.tagName.toLowerCase() === 'svg') into.setAttribute('aria-label', text); },
      destroy: function () {
        if (gone) return;
        gone = true;
        stopTalk();
        clearAct();
        stop(breath);
        stop(eyesG);
        stop(pupils);
        clearTimeout(bubbleT);
        if (bubbleEl && bubbleEl.parentNode) bubbleEl.parentNode.removeChild(bubbleEl);
        if (own && m) m.cancel();
        if (into.parentNode) into.parentNode.removeChild(into);
      },
    };
    void shadow;
    render();
    if (o.mood) self.mood(o.mood);
    return self;
  }

  window.ykYaoki = {
    LINES: LINES,
    MOODS: Object.keys(MOODS),
    /* in an empty div of a screen: an <svg> of his own, size px square (flat by default) */
    mount: function (host, opts) {
      var o = Object.assign({ size: 64, look: 'flat', eyes: 1, label: 'Yaoki' }, opts || {});
      var svg = el('svg', null, { viewBox: '0 0 100 100', width: o.size, height: o.size, overflow: 'visible', role: 'img', 'aria-label': o.label, 'data-yk-live': '1' });
      svg.style.display = 'block';
      svg.style.overflow = 'visible';
      host.appendChild(svg);
      o.host = host;
      return create(svg, svg, o);
    },
    /* inside a board's <svg>: his base at (x, y) of g's frame, scale of his 100-unit box (sticker by default) */
    draw: function (g, opts) {
      var o = Object.assign({ scale: 0.6, x: 50, y: 94, look: 'sticker', eyes: 1 }, opts || {});
      o.placed = true;
      var root = el('g', g, { 'data-yk-live': '1', transform: 'translate(' + o.x + ' ' + o.y + ') scale(' + o.scale + ') translate(-50 -94)' });
      return create(root, root, o);
    },
  };
})();
