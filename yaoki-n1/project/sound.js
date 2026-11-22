/* Yaoki prototype sound.
 * Plays the short spoken clips that sound-mock.js and sound-lessons.js register (MP3 as base64 text), and the
 * clips that audio/clips.js names as files (MP3 next to this script, fetched when first played).
 * Every screen works without it: when a clip or the browser's audio is missing, play() returns false
 * and the screen falls back to its silent waveform. on() lets a screen notice, a moment after play(),
 * that the browser accepted the clip but nothing is coming out, and at() tells it how far the clip
 * has really played, so a screen can keep time with the sound instead of guessing. failed(key) tells
 * it that a clip could not be fetched (offline, never stored) or decoded, and retry(key) tries it again.
 * Decoded clips are kept only for the few used last (about 8 clips or 20 MB), never the one playing. */
(function () {
  var clips = window.__ykClips = window.__ykClips || {};
  /* clip files are found next to this script: the project folder on the canvas, assets/ in the app */
  var here = '';
  try { here = document.currentScript.src.replace(/[^/]*$/, ''); } catch (e) { here = ''; }
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null;
  /* decoded clips (a promise of the buffer each), kept for a while: the few used last, at most KEEP of them and about
     KEEP_BYTES of sound in all (a word clip decodes to about 1.4 MB at an iPhone's 48 kHz, a long talk to 10 MB), never
     the one playing. use lists them from the least recently used; size holds each one's bytes once decoded */
  var KEEP = 8;
  var KEEP_BYTES = 20 * 1024 * 1024;
  var decoded = {};
  var use = [];
  var size = {};
  var playing = '';
  /* the clips that could not be fetched (offline before it was stored) or decoded in this visit, until retry() */
  var bad = {};
  var current = null;
  var turn = 0;
  var gen = 0;          /* counts the audio outputs made: an answer that comes back for an old one is ignored */
  var failed = false;   /* this output could not decode a clip: stop offering sound until there is a new output */
  var stale = false;    /* the output may be dead (it went quiet, or a screen gave up on it): the next tap makes a new one */
  var ran = false;      /* this output has been seen running */
  var worked = false;   /* some output has been seen running since the page opened: this device can play sound */
  var mark = null;      /* the clip play() last started: whose turn it was, the audio clock's reading at the clip's own zero, and when it ended by itself */
  var probe = null;     /* where the audio clock stood when it was last looked at closely: wall clock and audio clock */
  var moved = false;    /* this output's clock has been seen to advance: sound is really coming out */
  var quietSince = 0;   /* when the last clip ended (wall clock), for tap(): after a quiet spell an iPhone's output wakes slowly */

  function seen() {
    if (ctx && ctx.state === 'running') { ran = true; worked = true; }
  }

  /* give the audio output back to the phone; the next tap that wants sound makes a new one */
  function drop() {
    if (!ctx) return;
    gen++;
    if (current) { try { current.onended = null; current.stop(); } catch (e) {} }
    try {
      var closing = ctx.close();
      if (closing && typeof closing.catch === 'function') closing.catch(function () {});
    } catch (e) {}
    ctx = null;
    current = null;
    decoded = {};
    use = [];
    size = {};
    playing = '';
    mark = null;
    probe = null;
    moved = false;
    ran = false;
    failed = false;
  }

  /* inside a tap, after a silence: start again with a new audio output */
  function renew() {
    if (stale) drop();
    stale = false;
  }

  function context() {
    if (!AC) return null;
    try {
      if (!ctx) {
        ctx = new AC();
        try { ctx.addEventListener('statechange', seen); } catch (e) {}
      }
      /* besides "suspended", iPhones report "interrupted" after a call or a spell in the background: both need waking */
      if (ctx.state !== 'running' && ctx.state !== 'closed') {
        var woke = ctx.resume();
        if (woke && typeof woke.catch === 'function') woke.catch(function () {});
      }
      seen();
    } catch (e) {
      return null;
    }
    return ctx;
  }

  function bytes(b64) {
    var text = atob(b64);
    var out = new Uint8Array(text.length);
    for (var i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
    return out.buffer;
  }

  /* the clip was used just now: it is the last to go */
  function touch(key) {
    var i = use.indexOf(key);
    if (i >= 0) use.splice(i, 1);
    use.push(key);
  }
  /* let the least recently used clips go while there are more than KEEP, or more than KEEP_BYTES of them; never the one
     playing, nor the one used last (a single long talk may be more than KEEP_BYTES on its own) */
  function prune() {
    var bytes = 0;
    for (var k in size) bytes += size[k];
    for (var i = 0; i < use.length - 1 && (use.length > KEEP || bytes > KEEP_BYTES);) {
      var key = use[i];
      if (key === playing) { i++; continue; }
      bytes -= size[key] || 0;
      use.splice(i, 1);
      delete decoded[key];
      delete size[key];
    }
  }
  function forgetClip(key) {
    delete decoded[key];
    delete size[key];
    var i = use.indexOf(key);
    if (i >= 0) use.splice(i, 1);
  }

  function decode(key) {
    if (decoded[key]) { touch(key); return decoded[key]; }
    var c = context();
    var clip = clips[key];
    if (!c || !clip) return Promise.reject(new Error('no sound for ' + key));
    var mine = gen;
    /* a new try: the clip has not failed until this one does */
    delete bad[key];
    /* a clip kept as a file is fetched first; a file that cannot be had (offline before it was stored) is not the output's fault */
    var fetched = clip.u ? fetch(here + clip.u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }) : null;
    if (fetched) fetched.catch(function () { bad[key] = 'fetch'; if (mine === gen && decoded[key] === task) forgetClip(key); });
    var task = decoded[key] = (fetched || Promise.resolve(null)).then(function (buf) {
      return new Promise(function (ok, fail) {
        try {
          var p = c.decodeAudioData(buf || bytes(clip.b), ok, fail);
          if (p && typeof p.catch === 'function') p.catch(fail);
        } catch (e) {
          fail(e);
        }
      }).then(function (buffer) {
        if (mine === gen && decoded[key] === task) {
          size[key] = buffer && buffer.length ? buffer.length * (buffer.numberOfChannels || 1) * 4 : 0;
          prune();
        }
        return buffer;
      }, function (e) {
        /* a failure to decode counts against the output that was asked, not against one made since */
        if (!bad[key]) bad[key] = 'decode';
        if (mine === gen && decoded[key] === task) { forgetClip(key); failed = true; }
        throw e;
      });
    });
    touch(key);
    return task;
  }

  var api = window.ykSound = {
    /* is there a clip under this name, and a way to play it? An output that failed gets another try once it is due to be replaced */
    has: function (key) { return !!(AC && clips[key] && (!failed || stale)); },
    /* length of a clip in milliseconds, known before it is decoded */
    ms: function (key) { return clips[key] ? clips[key].ms : 0; },
    /* call from inside a tap: browsers only let sound start after one. An output that could not decode a clip is replaced
       here, as one that went quiet is, so one clip that will not decode does not silence every later one */
    unlock: function () { if (failed) stale = true; renew(); return !!context(); },
    /* could this clip not be fetched (offline, never stored) or decoded, the last time it was tried in this visit? A screen
       can then say so (the listening's "not on the phone yet") rather than wait in silence */
    failed: function (key) { return !!bad[key]; },
    /* forget that a clip failed, so the next play() fetches and decodes it afresh (a Retry button); call inside the tap */
    retry: function (key) {
      var was = bad[key];
      delete bad[key];
      forgetClip(key);
      if (was === 'decode' || failed) { stale = true; renew(); }
      return true;
    },
    /* is sound actually coming out? A browser can hold the audio back even after a tap, or fail to decode a clip.
       Ask while a clip should be playing, a moment after play(): the answer is yes once the output is running
       and its clock has been seen to move, and no again when the clock stands still */
    on: function () {
      if (!ctx || failed) return false;
      /* an output that was running and no longer is (a call, the lock screen) is replaced at the next tap */
      if (ctx.state !== 'running') { probe = null; moved = false; if (ran) stale = true; return false; }
      ran = true;
      worked = true;
      /* an iPhone can say "running" while its audio clock stands still and nothing is heard */
      var now = Date.now();
      if (!probe) probe = { wall: now, audio: ctx.currentTime };
      else if (ctx.currentTime - probe.audio > 0.05) { probe = { wall: now, audio: ctx.currentTime }; moved = true; }
      else if (now - probe.wall > 700) { moved = false; stale = true; return false; }
      return moved;
    },
    /* has sound come out at any time since the page opened? Then a silence now is an interruption, not a device without sound */
    worked: function () { return worked; },
    /* how far into its clip the sound is, in milliseconds by the audio's own clock, which stands still whenever
       nothing is heard; -1 until the clip that play() asked for has started */
    at: function () {
      if (!ctx || !mark || mark.turn !== turn) return -1;
      var ms = (ctx.currentTime - mark.audio) * 1000;
      return ms === ms ? Math.max(0, Math.round(ms)) : -1;
    },
    /* milliseconds since the clip that play() asked for came to its end by itself; -1 while it has not, or when it was stopped */
    over: function () { return mark && mark.turn === turn && mark.ended ? Math.max(0, Date.now() - mark.ended) : -1; },
    /* decode ahead of time so the first clip starts on the beat: the first few of the list (as many as are kept), the
       first of them kept longest; the others are decoded when they are played */
    ready: function (keys) {
      var some = [];
      for (var i = 0; i < keys.length && some.length < KEEP - 1; i++) if (this.has(keys[i]) && some.indexOf(keys[i]) < 0) some.push(keys[i]);
      for (var j = some.length - 1; j >= 0; j--) decode(some[j]).catch(function () {});
    },
    /* start a clip, stopping whatever was playing; "from" skips that many milliseconds into it; "lead" starts it that
       many seconds late (on the audio clock); "until" (milliseconds into the clip) ends it there, when it is past "from":
       the clip then counts as ended by itself at that point, so over() works as for a whole clip (the games' listening
       karuta plays a word without its example sentence this way). false means it cannot be played */
    play: function (key, from, lead, until) {
      var mine = ++turn;
      this.halt();
      if (!this.has(key)) return false;
      /* the clock is looked at afresh from here: it may have idled while nothing was playing */
      probe = null;
      var skip = from > 0 ? from / 1000 : 0;
      var late = lead > 0 ? lead : 0;
      var stop = until > 0 && until > (from > 0 ? from : 0) ? until / 1000 : 0;
      decode(key).then(function (buffer) {
        if (mine !== turn || !ctx) return;
        var node = ctx.createBufferSource();
        node.buffer = buffer;
        node.connect(ctx.destination);
        var started = mark = { turn: mine, audio: 0, ended: 0 };
        node.onended = function () {
          if (current === node) { current = null; playing = ''; }
          started.ended = Date.now();
          quietSince = Date.now();
        };
        current = node;
        playing = key;
        touch(key);
        var into = Math.min(skip, Math.max(0, (buffer.duration || 0) - 0.05));
        var when = late > 0 ? ctx.currentTime + late : 0;
        if (stop) node.start(when, into, Math.max(0.01, stop - into));
        else if (into > 0) node.start(when, into);
        else node.start(when);
        started.audio = (when || ctx.currentTime) - into;
        probe = { wall: Date.now(), audio: ctx.currentTime };
        quietSince = 0;
        seen();
      }).catch(function () {});
      return true;
    },
    /* play a clip because of a tap, on a screen where every sound comes from one (the games' karuta: a card read out):
       a clip that did not come out does not silence the next one. An output that could not decode a clip, or went
       quiet, is replaced inside the tap; after a quiet spell, or with an output just woken, the clip starts 0.15 s late,
       as an iPhone can lose the start of a sound while its output wakes; and when the sound is not seen to come out,
       the next tap makes a new output. "from" and "until" are play()'s (the main app's player, yaoki/project/sound.js) */
    tap: function (key, from, until) {
      if (!AC || !clips[key]) return false;
      if (failed) stale = true;
      renew();
      var wake = !ctx || ctx.state !== 'running' || (quietSince && Date.now() - quietSince > 3000);
      if (!context()) return false;
      if (!this.play(key, from, wake ? 0.15 : 0, until)) return false;
      var mine = turn;
      var self = this;
      /* the clock looked at twice: once as the clip starts, and again after the 700 ms on() allows a frozen one */
      setTimeout(function () { if (mine === turn && ctx) self.on(); }, 200);
      setTimeout(function () { if (mine === turn && ctx) self.on(); }, 950);
      return true;
    },
    halt: function () {
      if (!current) return;
      try { current.onended = null; current.stop(); } catch (e) {}
      current = null;
      playing = '';
    },
    stop: function () {
      turn++;
      this.halt();
    },
    /* the screen has given up on this output (it paused, or waited in vain): the next tap makes a new one */
    retire: function () { stale = true; }
  };

  /* put aside (another app, the lock screen): nothing plays on to nobody, and the audio output is handed back,
     so the phone's other sound can go on and nothing of this page keeps running in the background.
     An iPhone can leave an output silent after such a spell anyway. */
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { api.stop(); drop(); }
  });
})();
