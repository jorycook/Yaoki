/* Yaoki N1: the motion helper (window.ykMotion), shared by the games' round screen, their boards, the hub and Yaoki.
 *
 * Rules every user keeps (SPEC 1.9):
 *  - only transform and opacity move, by Web Animations (el.animate) or CSS keyframes; never a frame loop;
 *  - reduced motion (prefers-reduced-motion: reduce): every animation made here lasts 1 ms and ends in its final state;
 *    a caller that has a motion of its own reads reduced() and draws the end state instead;
 *  - tests set window.__ykGamesFast (a number, 20 in the checks): every duration, delay and wait is divided by it;
 *  - html.yk-still (test mode, set by yk-app.js unless the address has &motion=1): endless idle loops stay off.
 *
 * ykMotion.group() is a set of animations and timers that belong together (a board, a round): finish() snaps all of them
 * to their end (a tap in the middle of a motion; finish(true) without the short rush after it, for a tap that answers),
 * cancel() stops all of them for good (the screen goes). Its anim()
 * resolves when the animation ends, is finished or is cancelled; it never rejects. At the end the animated values are
 * written into the element's inline style (commitStyles) and the animation is dropped, so no fill stacks up.
 * Use it only on elements the template leaves alone (inside a ref'd board element, the fly layer, a component's own
 * SVG): Preact rewrites the whole inline style of an element with a style hole whenever the hole changes.
 *
 * Rects are measured when a motion starts, never kept from mount: the screen's own entrance (yk-in) moves it 10 px
 * over its first 220 ms. rectIn() gives a box in the 390 x 844 frame's own units, whatever the stage's scale. */
(function () {
  'use strict';
  var mq = null;
  try { mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) { mq = null; }

  function reduced() { return !!(mq && mq.matches); }
  /* fn(reduced) when the setting changes; returns a function that stops listening */
  function onReduced(fn) {
    if (!mq) return function () {};
    var h = function () { try { fn(reduced()); } catch (e) {} };
    if (mq.addEventListener) mq.addEventListener('change', h); else if (mq.addListener) mq.addListener(h);
    return function () { if (mq.removeEventListener) mq.removeEventListener('change', h); else if (mq.removeListener) mq.removeListener(h); };
  }
  function still() { try { return document.documentElement.classList.contains('yk-still'); } catch (e) { return false; } }
  function speed() { var s = +window.__ykGamesFast; return s > 0 ? s : 1; }
  function ms(n) { return (+n || 0) / speed(); }
  var ease = { out: 'cubic-bezier(.2,.8,.2,1)', in: 'cubic-bezier(.55,0,1,.45)', inOut: 'cubic-bezier(.65,0,.35,1)', pop: 'cubic-bezier(.34,1.56,.64,1)', linear: 'linear' };

  /* a set of animations and timers that live and die together */
  function group() {
    var anims = [];
    var timers = [];
    var waits = [];
    /* finish() snaps what is running, and for a short while after it whatever a sequence starts next ends at once too,
       so a chain of steps (await one; await the next) lands on its last frame */
    var rushUntil = 0;
    var rushing = function () { return Date.now() < rushUntil; };
    var drop = function (list, x) { var i = list.indexOf(x); if (i >= 0) list.splice(i, 1); };
    var g = {
      gone: false,
      /* el.animate(keyframes, opts) with the group's rules. opts: duration, delay, easing, iterations (Infinity for an
         idle loop: it resolves at once and runs until cancelled), direction, fill. Resolves with the animation's end */
      anim: function (el, keyframes, opts) {
        opts = opts || {};
        if (g.gone || !el || typeof el.animate !== 'function') return Promise.resolve(false);
        var loop = opts.iterations === Infinity;
        if (loop && (reduced() || still())) return Promise.resolve(false);
        var quick = !loop && (reduced() || rushing());
        var a;
        try {
          a = el.animate(keyframes, {
            duration: quick ? 1 : Math.max(1, ms(opts.duration || 0)),
            delay: quick ? 0 : ms(opts.delay || 0),
            easing: opts.easing || 'linear',
            iterations: opts.iterations || 1,
            direction: opts.direction || 'normal',
            fill: loop ? 'none' : 'both',
          });
        } catch (e) { return Promise.resolve(false); }
        anims.push(a);
        if (loop) return Promise.resolve(true);
        return new Promise(function (res) {
          var done = false;
          var end = function (ok) {
            if (done) return;
            done = true;
            drop(anims, a);
            if (ok) { try { a.commitStyles(); } catch (e) { /* not rendered: nothing to keep */ } }
            try { a.cancel(); } catch (e) {}
            res(!!ok);
          };
          a.onfinish = function () { end(true); };
          a.oncancel = function () { end(false); };
        });
      },
      /* a pause of n ms (scaled for tests); resolves early when the group is finished or cancelled */
      wait: function (n) {
        if (g.gone) return Promise.resolve();
        if (rushing()) return Promise.resolve();
        return new Promise(function (res) {
          var w = { res: res, t: 0 };
          w.t = setTimeout(function () { drop(waits, w); res(); }, ms(n));
          waits.push(w);
        });
      },
      /* fn after n ms (scaled for tests), unless the group is cancelled first; returns the timer */
      later: function (fn, n) {
        if (g.gone) return 0;
        var t = setTimeout(function () { drop(timers, t); if (!g.gone) { try { fn(); } catch (e) { console.error('[yaoki] motion', e); } } }, ms(n));
        timers.push(t);
        return t;
      },
      clear: function (t) { clearTimeout(t); drop(timers, t); },
      /* is anything of the group moving (an endless loop does not count)? */
      busy: function () { return anims.some(function (a) { var t = a.effect && a.effect.getTiming ? a.effect.getTiming() : null; return !t || t.iterations !== Infinity; }) || waits.length > 0; },
      /* every running animation of the group to its end state, every pause over: a tap in the middle of a motion. With
         soft true there is no rush after it: a tap that answers ends what was moving (a bubble, a word) and the answer's
         own motion, which starts at once (a right answer's hold), plays in full */
      finish: function (soft) {
        if (!soft) rushUntil = Date.now() + 160;
        anims.slice().forEach(function (a) {
          var t = a.effect && a.effect.getTiming ? a.effect.getTiming() : null;
          if (t && t.iterations === Infinity) return;
          try { a.finish(); } catch (e) { try { a.cancel(); } catch (e2) {} }
        });
        waits.splice(0).forEach(function (w) { clearTimeout(w.t); w.res(); });
      },
      /* stop everything for good: the screen or the board is going */
      cancel: function () {
        g.gone = true;
        anims.splice(0).forEach(function (a) { try { a.cancel(); } catch (e) {} });
        timers.splice(0).forEach(function (t) { clearTimeout(t); });
        waits.splice(0).forEach(function (w) { clearTimeout(w.t); w.res(); });
      },
    };
    return g;
  }

  /* rotate keyframes amp * e^(-k t) * cos(w t) for t from 0 to 1, ending at rest: a daruma rocking back upright */
  function damped(amp, k, w, n) {
    n = n || 12;
    var out = [];
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1);
      var a = i === n - 1 ? 0 : amp * Math.exp(-k * t) * Math.cos(w * t);
      out.push({ transform: 'rotate(' + (Math.round(a * 100) / 100) + 'deg)', offset: t });
    }
    return out;
  }
  /* translate keyframes along a parabola from (0, 0) to (dx, dy), h units high at its top */
  function arc(dx, dy, h, n) {
    n = n || 8;
    var out = [];
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1);
      var x = dx * t;
      var y = dy * t - 4 * h * t * (1 - t);
      out.push({ transform: 'translate(' + (Math.round(x * 100) / 100) + 'px, ' + (Math.round(y * 100) / 100) + 'px)', offset: t });
    }
    return out;
  }
  /* el's box in root's own frame (390 x 844 units), measured now */
  function rectIn(el, root) {
    var r = el.getBoundingClientRect();
    var R = root.getBoundingClientRect();
    var kx = R.width / (root.offsetWidth || 390) || 1;
    var ky = R.height / (root.offsetHeight || 844) || 1;
    return { x: (r.left - R.left) / kx, y: (r.top - R.top) / ky, w: r.width / kx, h: r.height / ky };
  }

  /* a copy of fromEl flown to toRect ({ x, y, w, h } in the layer's frame) inside the fly layer, then removed.
     opts: duration (320), easing, arc (height of the curve, 0 for straight), scale (the size it lands at, from 1;
     default: as large as fits the target), keep (leave it in place and resolve with it), motion (a group, so a board's
     finish() and cancel() reach it), opacity [from, to]. The copy is kept inside the frame. Under reduced motion
     nothing flies and it resolves at once */
  function fly(fromEl, toRect, layer, opts) {
    opts = opts || {};
    var m = opts.motion || group();
    if (!fromEl || !layer || !toRect || reduced() || m.gone) return Promise.resolve(null);
    var a = rectIn(fromEl, layer);
    var c = fromEl.cloneNode(true);
    /* a picture of the control, not a control */
    [c].concat(Array.prototype.slice.call(c.querySelectorAll('*'))).forEach(function (n) {
      ['id', 'data-k', 'data-d', 'tabindex', 'aria-label', 'aria-pressed', 'aria-current'].forEach(function (k) { if (n.removeAttribute) n.removeAttribute(k); });
    });
    c.setAttribute('aria-hidden', 'true');
    var tag = c.tagName.toLowerCase();
    var box = c;
    if (tag === 'button' || tag === 'a') {
      /* a button's look on a plain element, so nothing in the copy can be pressed or focused */
      box = document.createElement('div');
      box.setAttribute('aria-hidden', 'true');
      box.style.cssText = c.style.cssText;
      while (c.firstChild) box.appendChild(c.firstChild);
      box.style.display = box.style.display || 'flex';
    }
    var W = layer.offsetWidth || 390;
    var H = layer.offsetHeight || 844;
    box.style.position = 'absolute';
    box.style.left = a.x + 'px';
    box.style.top = a.y + 'px';
    box.style.width = a.w + 'px';
    box.style.height = a.h + 'px';
    box.style.margin = '0';
    box.style.boxSizing = 'border-box';
    box.style.pointerEvents = 'none';
    box.style.animation = 'none';
    box.style.transition = 'none';
    box.style.transformOrigin = '50% 50%';
    box.style.transform = 'none';
    layer.appendChild(box);
    var sc = opts.scale != null ? opts.scale : Math.min(1, toRect.w / Math.max(1, a.w), toRect.h / Math.max(1, a.h));
    /* where its centre goes, kept so that the scaled copy stays inside the frame all the way */
    var hw = (a.w * Math.max(1, sc)) / 2;
    var hh = (a.h * Math.max(1, sc)) / 2;
    var cx = Math.min(W - hw, Math.max(hw, toRect.x + toRect.w / 2));
    var cy = Math.min(H - hh, Math.max(hh, toRect.y + toRect.h / 2));
    var dx = cx - (a.x + a.w / 2);
    var dy = cy - (a.y + a.h / 2);
    var h = Math.min(opts.arc || 0, Math.max(0, a.y + a.h / 2 - hh), Math.max(0, cy - hh));
    var n = h ? 9 : 2;
    var op = opts.opacity || [1, 1];
    var frames = [];
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1);
      var x = dx * t;
      var y = dy * t - 4 * h * t * (1 - t);
      var s = 1 + (sc - 1) * t;
      frames.push({ transform: 'translate(' + x.toFixed(2) + 'px, ' + y.toFixed(2) + 'px) scale(' + s.toFixed(3) + ')', opacity: op[0] + (op[1] - op[0]) * t, offset: t });
    }
    return m.anim(box, frames, { duration: opts.duration || 320, easing: opts.easing || ease.inOut }).then(function () {
      if (opts.keep && !m.gone) return box;
      if (box.parentNode) box.parentNode.removeChild(box);
      return null;
    });
  }

  window.ykMotion = { reduced: reduced, onReduced: onReduced, still: still, speed: speed, ms: ms, ease: ease, group: group, damped: damped, arc: arc, rectIn: rectIn, fly: fly };
})();
