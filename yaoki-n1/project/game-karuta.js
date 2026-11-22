/* Yaoki N1: 聞きかるた Listening karuta (SPEC 3.4), a game module (the contract is in yk-games.js).
 * Yaoki is the reader (読み手): a clip is read and the learner takes the card it names from the mat; a wrong touch is
 * お手つき. No rival and no clock. Three stages: ことば (a course word said alone: the word clip w.<id>.<n> cut after the
 * word), 文 (the same clip from its example sentence on: take the word the sentence uses) and 返事 (a quick-response
 * line, l.<id> cut before the replies: take the reply that fits, from its three short forms). Its data
 * (game-karuta-data.js, made by tools/games/make-karuta.mjs from content/clip-cuts.json) holds the cuts and the words
 * read the same (apart), which never meet on one mat.
 *
 * The mat (ことば, 文) is six cards kept for the whole round (ctx.keep): the round's first six words, then filler cards
 * (met words not in the round, never read). Before each read it is made ready (prepare): what was taken leaves, its
 * place gets the next word to be read that is not on the mat, else a filler; the word read is always on it; the six
 * readings differ (katakana read as hiragana), no two words of an apart pair lie together, and in 文 no other card's
 * forms (its spelling, its reading, each without its last kana) occur in the sentence read. A card that breaks a rule
 * is swapped for a filler before the read. Fillers sound alike where the pool allows: met words whose reading starts
 * with the same kana as a card to be read and is within one kana of its length, then words of the same lesson, then any
 * met word; never an unmet one. The 返事 mat is the line's three replies, dealt anew on a comeback.
 *
 * A read: 600 ms after the mat is ready (with 読み上げを待つ, settings.wait, or before the page has had any tap: when
 * きく is tapped) the clip is played through ykSound.tap (a quiet output gets its 0.15 s lead); the cards wake as the
 * sound is heard, Yaoki talks while it plays, and きく plays it again afterwards (a hint). A first wrong card is お手つき (a slip: that card dims for the
 * read, and the read is played again by itself); a second is a miss (the right card glows, the feedback says both
 * cards, and the read comes back after two others, its card left on the mat; missed on its comeback too, the reader
 * sweeps it off). No sound (no ykSound, no clip, or a clip that does not start within 1.2 s, 4 s once sound has been
 * heard, as Listening): the read is shown as text (the reading in kana; 返事: the line), counted as 音なし, and such a
 * round earns no ring or best.
 * With a screen reader the cards are read aloud by their words, so the task becomes matching what is said to what was
 * heard; 読み上げを待つ makes every read wait for きく, so VoiceOver never talks over a clip. Under reduced motion
 * nothing flies or shakes (cards change in place); Yaoki's mouth still moves while a clip plays: it shows timing. */
(function () {
  'use strict';
  var G = window.ykGames;
  if (!G) return;
  var INK = '#1B2440';
  var CREAM = '#FFFBF0';
  var GREEN = '#0B7A6B';
  var NS = 'http://www.w3.org/2000/svg';
  var SIX = 6;
  var LEAD = 600;       /* ms from the mat being ready to the read */
  var FLY = 220;        /* a card's flight from the deck */
  var STAGGER = 60;
  var POLL = 80;        /* how often a playing clip is looked at (real time) */
  var STAGES = [{ id: 'word', ja: 'ことば', en: 'Words' }, { id: 'sent', ja: '文', en: 'Sentences' }, { id: 'reply', ja: '返事', en: 'Replies' }];
  var KICK = {
    word: { ja: '聞きかるた · ことば', en: 'Take the word' },
    sent: { ja: '聞きかるた · 文', en: 'Take the word it uses' },
    reply: { ja: '聞きかるた · 返事', en: 'Take the reply' },
  };
  /* the round being played, for its board (one at a time): the context its showings get */
  var live = { ctx: null, board: null };

  /* ---------- the bank's words and quick-response lines (made once per bank) ---------- */
  var cache = null;
  var isKana = function (c) { return /[\u3040-\u30ff]/.test(c); };
  var hasKanji = function (s) { return /[\u4e00-\u9fff\u3005]/.test(s); };
  /* a spelling without its last kana, when that leaves a kanji or two characters (捗る -> 捗, すかさず -> すかさ, やや -> none) */
  function stem(s) {
    var a = Array.from(String(s || ''));
    if (a.length < 2 || !isKana(a[a.length - 1])) return '';
    var rest = a.slice(0, -1).join('');
    return a.length - 1 >= 2 || hasKanji(rest) ? rest : '';
  }
  function bank(N) {
    if (cache && cache.bank === N.bank) return cache;
    var words = N.words.map(function (x, wi) {
      var l = N.lessons[x.li];
      var v = N.wordAt(l, x.i) || {};
      var key = 'w.' + l.id + '.' + x.i;
      var h = G.hira(v.r);
      var forms = [v.w, v.r, h, stem(v.w), stem(v.r), stem(h)].filter(function (f, i, all) { return f && all.indexOf(f) === i; });
      return { key: key, wi: wi, li: x.li, unit: l.unit, w: String(v.w || ''), kana: String(v.r || ''), h: h, en: String(v.en || ''), ex: v.ex || { ja: '', en: '' }, forms: forms };
    });
    var byKey = {};
    words.forEach(function (w) { byKey[w.key] = w; });
    var quick = [];
    N.listenings.forEach(function (e) {
      if (!e || e.kind !== 'quick') return;
      var t = e.item || {};
      quick.push({ key: e.src, li: e.li, unit: N.lessons[e.li].unit, clip: e.clips[0], who: t.who, line: t.line, replies: t.replies || [], short: t.short || [], notes: t.notes || [], answer: t.answer });
    });
    cache = { bank: N.bank, words: words, byKey: byKey, quick: quick };
    return cache;
  }
  function sentence(N, w) { return N.plain(w.ex && w.ex.ja); }
  /* the sentence as shown after a read: its furigana dropped, the word kept in its 【】 */
  function marked(w) { return String((w.ex && w.ex.ja) || '').replace(/《[^》]*》/g, ''); }
  function formIn(card, S) {
    if (!S) return false;
    for (var i = 0; i < card.forms.length; i++) if (S.indexOf(card.forms[i]) >= 0) return true;
    return false;
  }
  var apartCache = null;
  /* the words never to share a mat: key -> { partner: 1 } */
  function apartOf(data) {
    var out = {};
    ((data && data.apart) || []).forEach(function (p) {
      if (!p || p.length !== 2) return;
      (out[p[0]] = out[p[0]] || {})[p[1]] = 1;
      (out[p[1]] = out[p[1]] || {})[p[0]] = 1;
    });
    return out;
  }
  /* what a stage plays of a clip: { key, from, until } in ms, or null when the data has no cut for it */
  function span(item, stage, data) {
    var d = data || {};
    if (stage === 'reply') { var q = (d.quick || {})[item.clip]; return q > 0 ? { key: item.clip, from: 0, until: q } : null; }
    var c = (d.cut || {})[item.clip];
    if (!c || !(c[0] > 0) || !(c[1] > 0)) return null;
    return stage === 'sent' ? { key: item.clip, from: c[1], until: 0 } : { key: item.clip, from: 0, until: c[0] };
  }

  /* ---------- the items ---------- */
  /* how many readings that differ are among the words met (a mat needs six) */
  function readingsMet(ctx) {
    var B = bank(ctx.N);
    var met = ctx.met || { w: new Map(), q: new Map() };
    var hs = {};
    var n = 0;
    B.words.forEach(function (w) { if (met.w.has(w.wi) && !hs[w.h]) { hs[w.h] = 1; n += 1; } });
    return n;
  }
  function itemsOf(ctx) {
    var B = bank(ctx.N);
    var met = ctx.met || { w: new Map(), q: new Map() };
    if (ctx.stage === 'reply') {
      return B.quick.map(function (q) {
        var at = met.q.get(q.li) || null;
        return { src: q.key, key: q.key, set: 'u' + q.unit, at: at, li: q.li, clip: q.clip, who: q.who, line: q.line, replies: q.replies, short: q.short, notes: q.notes, answer: q.answer };
      });
    }
    /* a mat needs six readings that differ: until six are met, no word is open */
    var n = readingsMet(ctx);
    return B.words.map(function (w) {
      var at = n >= SIX ? met.w.get(w.wi) || null : null;
      return { src: w.key, key: w.key, set: 'u' + w.unit, at: at, wi: w.wi, li: w.li, clip: w.key, w: w.w, r: w.h, kana: w.kana, en: w.en };
    });
  }

  /* ---------- the mat (ことば, 文): pure, so selfCheck can deal thousands in Node ---------- */
  function cardOf(B, key, round) {
    var w = B.byKey[key];
    return w ? { key: w.key, w: w.w, kana: w.kana, h: w.h, li: w.li, en: w.en, forms: w.forms, round: !!round } : null;
  }
  function slotOf(k, key) { for (var i = 0; i < SIX; i++) if (k.mat[i] && k.mat[i].key === key) return i; return -1; }
  /* the met words a filler may come from (made once a round) */
  function poolOf(k, ctx, B) {
    if (k.pool) return k.pool;
    var met = ctx.met ? ctx.met.w : new Map();
    var t = ctx.today;
    k.pool = B.words.filter(function (w) { var d = met.get(w.wi); return !!d && d <= t; });
    return k.pool;
  }
  /* a filler for the mat as it stands, before the read of x, or null when none keeps the rules */
  function filler(k, ctx, B, x, stage) {
    var pool = poolOf(k, ctx, B);
    var onMat = {};
    var hs = {};
    var targets = [];
    k.mat.forEach(function (c) { if (c) { onMat[c.key] = 1; hs[c.h] = 1; if (c.round) targets.push(c); } });
    var xc = B.byKey[x.key];
    if (xc && !onMat[xc.key]) targets.push(xc);
    hs[x.r] = 1;
    var S = stage === 'sent' && xc ? sentence(ctx.N, xc) : '';
    var ok = function (w) {
      if (k.roundKeys[w.key] || onMat[w.key] || hs[w.h] || k.roundH[w.h]) return false;
      var ap = k.apart[w.key];
      if (ap) for (var key in ap) if (onMat[key] || k.roundKeys[key]) return false;
      return !(S && formIn(w, S));
    };
    var alike = pool.filter(function (w) { return targets.some(function (t) { return w.h.charAt(0) === t.h.charAt(0) && Math.abs(w.h.length - t.h.length) <= 1; }); });
    var lesson = pool.filter(function (w) { return targets.some(function (t) { return w.li === t.li; }); });
    var tiers = [alike, lesson, pool];
    for (var i = 0; i < tiers.length; i++) {
      var list = tiers[i];
      if (!list.length) continue;
      var ord = ctx.N.order(list.length, k.seed + ':' + (k.fills++));
      for (var j = 0; j < ord.length; j++) { var w = list[ord[j]]; if (ok(w)) return cardOf(B, w.key, false); }
    }
    return null;
  }
  /* may card c lie on the mat while x is read? */
  function breaks(c, x, k, ctx, B, stage) {
    for (var i = 0; i < SIX; i++) {
      var d = k.mat[i];
      if (!d || d === c) continue;
      var twin = d.h === c.h || !!(k.apart[c.key] && k.apart[c.key][d.key]);
      if (twin && (!c.round || d.key === x.key)) return true;
    }
    if (stage === 'sent' && c.key !== x.key) { var xc = B.byKey[x.key]; if (xc && formIn(c, sentence(ctx.N, xc))) return true; }
    return false;
  }
  /* the mat made ready for the read of x. reads: x and the reads to come after it, in order (ykGames.upcoming). Sets
     k.mat (six cards or null), k.changed (the places whose card is new since the last read) */
  function prepare(k, x, ctx, reads) {
    var B = bank(ctx.N);
    var stage = ctx.stage;
    if (!k.mat) {
      k.mat = [];
      k.prev = [];
      for (var s = 0; s < SIX; s++) { k.mat.push(null); k.prev.push(''); }
      k.roundKeys = {};
      k.roundH = {};
      reads.forEach(function (it) { k.roundKeys[it.key] = 1; k.roundH[it.r] = 1; });
      k.apart = apartOf(ctx.data);
      k.seed = 'karuta:' + stage + ':' + ctx.today + ':' + reads.map(function (it) { return it.key; }).join(',');
      k.fills = 0;
      k.leave = [];
    }
    /* what was taken, or swept off after a second miss */
    (k.leave || []).forEach(function (key) { var i = slotOf(k, key); if (i >= 0) k.mat[i] = null; });
    k.leave = [];
    /* the card read is on the mat: in an empty place, else a filler's, else that of the round's card read last */
    if (slotOf(k, x.key) < 0) {
      var at = -1;
      for (var a = 0; a < SIX && at < 0; a++) if (!k.mat[a]) at = a;
      for (var b = 0; b < SIX && at < 0; b++) if (!k.mat[b].round) at = b;
      if (at < 0) {
        var far = -1;
        for (var c = 0; c < SIX; c++) { var p = -1; for (var r = 0; r < reads.length; r++) if (reads[r].key === k.mat[c].key) { p = r; break; } if (p < 0) p = 1e6; if (p > far) { far = p; at = c; } }
      }
      k.mat[at] = cardOf(B, x.key, true);
    }
    /* the empty places: the next reads not on the mat, then fillers */
    for (var e = 0; e < SIX; e++) {
      if (k.mat[e]) continue;
      var nx = null;
      for (var q = 0; q < reads.length && !nx; q++) if (slotOf(k, reads[q].key) < 0) nx = reads[q];
      k.mat[e] = nx ? cardOf(B, nx.key, true) : filler(k, ctx, B, x, stage);
    }
    /* the rules for this read: a card that breaks one is swapped for a filler */
    for (var f = 0; f < SIX; f++) {
      var card = k.mat[f];
      if (!card || card.key === x.key) continue;
      if (breaks(card, x, k, ctx, B, stage)) { k.mat[f] = null; k.mat[f] = filler(k, ctx, B, x, stage); }
    }
    k.changed = [];
    for (var m = 0; m < SIX; m++) { var key = k.mat[m] ? k.mat[m].key : ''; if (key !== k.prev[m]) k.changed.push(m); k.prev[m] = key; }
    return k.mat;
  }

  /* ---------- a read: the clip, or the read as text ---------- */
  function yaokiOf() { return live.board && live.board.yaoki ? live.board.yaoki : null; }
  function talk(on) {
    var y = yaokiOf();
    if (!y) return;
    if (on) y.mood('talk');
    else { y.mood('idle'); y.look(0.5, 0.9); }
  }
  /* stop what the showing is playing (a card was taken, the showing ends) */
  function hush(ctx) {
    var k = ctx.keep || {};
    if (k.poll && ctx.sh) ctx.sh.clear(k.poll);
    if (k.again && ctx.sh) ctx.sh.clear(k.again);
    k.poll = 0;
    k.again = 0;
    if (k.playing && ctx.sound) { try { ctx.sound.stop(); } catch (e) {} }
    /* the clip is stopped, so the effects may sound at once: the 900 ms guard ends with it (p-ka-2) */
    if (k.playing) { G.sound.voice(0); talk(false); }
    k.playing = false;
  }
  /* the read shown as text: counted once a showing (音なし). why: 'offline' when the clip is not on the phone and the
     phone is offline (CONTRACTS 6's words), else '' (no sound) */
  function asText(ctx, why) {
    var sh = ctx.sh;
    if (!sh) return;
    hush(ctx);
    sh.set(function (st) {
      if (!st || st.outcome) return st;
      if (!st.nosound) sh.noSound();
      return Object.assign({}, st, { text: true, nosound: true, playing: false, sounding: false, live: true, owed: false, cut: false, textWhy: why || st.textWhy || '' });
    });
  }
  /* a clip that could not be fetched or decoded in this visit (sound.js), and is the phone offline? */
  function failed(snd, key) { try { return !!(snd && snd.failed && snd.failed(key)); } catch (e) { return false; } }
  function offline() { try { return typeof navigator !== 'undefined' && navigator.onLine === false; } catch (e) { return false; } }
  /* the read waits for きく, free (owed): the quit sheet is up (ctx.held, set by Round), or a read was stopped there */
  function owe(ctx) {
    if (ctx.keep) ctx.keep.held = true;
    if (ctx.sh) ctx.sh.set(function (st) { return st && !st.outcome ? Object.assign({}, st, { owed: true, playing: false, sounding: false }) : st; });
  }
  /* play the read of the showing up now */
  function read(item, ctx) {
    var sh = ctx.sh;
    var snd = ctx.sound;
    if (!sh) return;
    var k = ctx.keep;
    hush(ctx);
    /* the quit sheet is up: nothing plays under it; the read is owed to きく, and comes after つづける (p-ka-7) */
    if (ctx.held) { owe(ctx); return; }
    var sp = span(item, ctx.stage, ctx.data);
    if (!snd || !sp || !snd.has(sp.key)) { asText(ctx); return; }
    /* a clip that failed in this visit goes to text at once, never after seconds of silence (p-ka-3) */
    if (failed(snd, sp.key)) { asText(ctx, offline() ? 'offline' : ''); return; }
    var ok = false;
    try { ok = !!snd.tap(sp.key, sp.from, sp.until); } catch (e) { ok = false; }
    if (!ok) { asText(ctx); return; }
    G.sound.voice(900);
    k.playing = true;
    var t0 = Date.now();
    var heard = false;
    var tick = function () {
      k.poll = 0;
      if (!k.playing) return;
      var at = -1;
      var on = false;
      try { on = !!snd.on(); at = snd.at(); } catch (e) { on = false; at = -1; }
      if (!heard) {
        if (failed(snd, sp.key)) { asText(ctx, offline() ? 'offline' : ''); return; }
        /* the clock has moved past where the clip was started from: it is heard */
        if (on && at > sp.from + 20) {
          heard = true;
          talk(true);
          sh.set(function (st) { return st && !st.outcome ? Object.assign({}, st, { playing: true, sounding: true, heard: true, live: true, owed: false }) : st; });
        } else if (Date.now() - t0 > (snd.worked && snd.worked() ? 4000 : 1200)) {
          /* it never started: a browser can hold the audio back even after a tap */
          asText(ctx);
          return;
        }
      } else {
        var over = -1;
        try { over = snd.over(); } catch (e) { over = -1; }
        /* it came to its end (or its cut), or stopped after it had started (a call, the app put aside): a read cut off
           so is owed again, and きく plays it free (p-ka-7) */
        if (over >= 0 || at < 0 || !on) {
          var cut = over < 0;
          k.playing = false;
          talk(false);
          sh.set(function (st) { return st ? Object.assign({}, st, { playing: false, sounding: false }, cut && !st.outcome ? { owed: true, cut: true } : {}) : st; });
          return;
        }
      }
      k.poll = sh.later(tick, POLL, false);
    };
    sh.set(function (st) { return st ? Object.assign({}, st, { reads: (st.reads || 0) + 1, playing: true, sounding: false, owed: false, cut: false }) : st; });
    k.poll = sh.later(tick, POLL, false);
  }

  /* can this read be played at all here? */
  function audible(item, ctx) { return !!(ctx.sound && span(item, ctx.stage, ctx.data) && ctx.sound.has(item.clip)); }
  /* has the page had a tap? Before one a browser will not start sound (the app always opens a round from one: this is
     the design canvas, or a round opened by its address), so a read then waits for きく rather than failing to text */
  function tapped() { try { var ua = typeof navigator !== 'undefined' ? navigator.userActivation : null; return !ua || !!ua.hasBeenActive; } catch (e) { return true; } }
  /* the read waits for きく: 読み上げを待つ, or no tap yet */
  function owes(item, ctx) { return !!((ctx.settings && ctx.settings.wait) || !tapped()) && audible(item, ctx); }
  /* the clips of this read and the next decoded ahead, so a read starts on the beat */
  function ahead(item, ctx) {
    var snd = ctx.sound;
    if (!snd || typeof snd.ready !== 'function' || !tapped()) return;
    var keys = [item.clip];
    var nx = ctx.R ? G.upcoming(ctx.R, 1)[0] : null;
    if (nx && nx.clip) keys.push(nx.clip);
    try { snd.ready(keys); } catch (e) {}
  }

  /* ---------- what is said ---------- */
  var who = function (item) { return item.who === '男' ? 'man' : 'woman'; };
  var lcFirst = function (s) { s = String(s || ''); return /^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s; };
  var gloss = function (w) { return w.w + (w.kana && w.kana !== w.w ? ' (' + w.kana + ')' : '') + ': ' + w.en; };
  function cardWord(ctx, key) { return bank(ctx.N).byKey[key] || null; }

  function feedback(item, st, ctx) {
    var stage = ctx.stage;
    var wait = owes(item, ctx);
    if (stage === 'reply') {
      var right = item.answer - 1;
      var full = item.replies[right] || '';
      var note = item.notes[right] || '';
      if (st.outcome === 'right') return { tone: 'right', ja: 'とった！', en: 'Taken', why: full + ' ' + note };
      if (st.outcome === 'miss') {
        var mine = st.cards[st.picked] || {};
        return { tone: 'wrong', ja: 'ちがいます', en: 'Not this one', why: 'The reply that fits: ' + full + ' ' + note.replace(/^Fits: (.)/, function (m, c) { return c.toUpperCase(); }) + ' You took ' + (mine.label || '') + ', which ' + lcFirst(item.notes[mine.k] || '') };
      }
    } else {
      var w = cardWord(ctx, item.key) || { w: item.w, kana: item.kana, en: item.en, ex: { ja: '' } };
      if (st.outcome === 'right') return { tone: 'right', ja: 'とった！', en: 'Taken', why: stage === 'sent' ? marked(w) : w.en };
      if (st.outcome === 'miss') {
        var t = st.cards[st.picked];
        var tw = t && t.key ? cardWord(ctx, t.key) : null;
        var said = stage === 'sent' ? 'The sentence used ' + gloss(w) + '. ' + marked(w) : 'The card read was ' + gloss(w) + '.';
        return { tone: 'wrong', ja: 'ちがいます', en: 'Not this one', why: said + (tw ? ' You took ' + gloss(tw) + '.' : '') };
      }
    }
    if (st.tries.length) return { tone: 'wrong', ja: 'おてつき！', en: st.text ? 'Not that one. Try another card.' : wait ? 'Not that one. Tap play to hear it again.' : 'Not that one. Listen again.', why: '' };
    if (st.hinted) return stage === 'reply' ? { tone: 'info', ja: 'ヒント', en: 'The line, written', why: item.who + '：' + item.line } : { tone: 'info', ja: 'ヒント', en: 'Its meaning', why: item.en };
    if (st.replayed) return { tone: 'info', ja: 'ヒント', en: 'Heard again: counts as a hint', why: '' };
    if (st.cut && st.owed) return { tone: 'info', ja: '読み上げが止まりました', en: 'The read was cut off. Tap play to hear it, free.', why: '' };
    if (st.text) return st.textWhy === 'offline' ? { tone: 'info', ja: '音声を再生できません', en: 'This recording is not on the phone yet: shown as text', why: '' } : { tone: 'info', ja: '音が出ないので、文字で出します', en: 'No sound: shown as text', why: '' };
    if (st.owed && !st.reads) return { tone: 'info', ja: '再生ボタンを押すと読み上げます', en: 'Tap play to hear the card', why: '' };
    return null;
  }

  /* ---------- the board: a tatami, Yaoki the reader on his cushion, the deck and the pile of cards taken ---------- */
  var DECK = { x: 290, y: 14, w: 40, h: 46 };
  var PILE = { x: 220, y: 104, w: 50, h: 17 };
  function el(tag, parent, attrs) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, String(attrs[k]));
    if (parent) parent.appendChild(e);
    return e;
  }
  function mount(host, api) {
    var M = window.ykMotion;
    var m = api.motion;
    var H = api.h;
    var W = api.w;
    var reduced = function () { return !!(M && M.reduced()); };
    var seen = { flown: 0, refills: 0, swept: 0, taken: 0, shakes: 0 };
    var svg = el('svg', null, { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true', focusable: 'false' });
    svg.style.display = 'block';
    svg.style.overflow = 'hidden';
    host.appendChild(svg);
    /* the tatami, its dark edge bands along the long sides */
    el('rect', svg, { x: 0, y: 0, width: W, height: H, rx: 16, fill: '#3F5A49' });
    el('rect', svg, { x: 0, y: 9, width: W, height: H - 18, fill: '#F2E7C9' });
    var weave = '';
    for (var x = 5; x < W; x += 7) weave += 'M' + x + ' 12v' + (H - 24);
    el('path', svg, { d: weave, stroke: '#E8D9B2', 'stroke-width': 1.4 });
    el('path', svg, { d: 'M14 4.5h' + (W - 28) + 'M14 ' + (H - 4.5) + 'h' + (W - 28), stroke: '#8FAE97', 'stroke-width': 1, 'stroke-dasharray': '3 3' });
    el('path', svg, { d: 'M0 9h' + W + 'M0 ' + (H - 9) + 'h' + W, stroke: INK, 'stroke-width': 1.5 });
    /* the deck: face-down cards in a stack */
    var deck = el('g', svg, {});
    for (var d = 0; d < 4; d++) {
      var dy = DECK.y + 30 - d * 5;
      el('rect', deck, { x: DECK.x, y: dy, width: DECK.w, height: 16, rx: 3, fill: GREEN, stroke: INK, 'stroke-width': 1.6 });
      el('rect', deck, { x: DECK.x + 4, y: dy + 3.5, width: DECK.w - 8, height: 9, rx: 1.5, fill: 'none', stroke: '#7FC2B5', 'stroke-width': 1 });
    }
    /* the pile of the cards taken (one is added for each) */
    var pile = el('g', svg, {});
    var taken = 0;
    function addTaken() {
      var k = taken++;
      var y0 = PILE.y - Math.min(k, 11) * 3;
      var g = el('g', pile, { transform: 'translate(' + (PILE.x + (k % 2 ? 2 : 0)) + ' ' + y0 + ') rotate(' + (k % 3 === 0 ? -3 : k % 3 === 1 ? 2 : -1) + ' 25 8)' });
      var inner = el('g', g, {});
      inner.style.transformOrigin = '25px 8px';
      el('rect', inner, { x: 0, y: 0, width: PILE.w, height: PILE.h, rx: 3, fill: CREAM, stroke: INK, 'stroke-width': 1.6 });
      el('rect', inner, { x: 2.5, y: 2.5, width: PILE.w - 5, height: PILE.h - 5, rx: 1.5, fill: 'none', stroke: GREEN, 'stroke-width': 1.2 });
      if (reduced()) return Promise.resolve();
      return m.anim(inner, [{ transform: 'scale(1.25)', opacity: 0.6 }, { transform: 'scale(.94)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
    }
    /* Yaoki on his cushion, holding the 読み札 */
    el('rect', svg, { x: 16, y: 110, width: 68, height: 18, rx: 7, fill: '#B5382C', stroke: INK, 'stroke-width': 2 });
    el('path', svg, { d: 'M22 119h56', stroke: '#D9614F', 'stroke-width': 1.5, 'stroke-linecap': 'round' });
    var ride = el('g', svg, {});
    var y = api.yaoki.draw(ride, { scale: 0.6, x: 50, y: 116, look: 'sticker', eyes: 1, bubble: api.bubble, motion: m });
    y.idle(true);
    var held = el('g', svg, { transform: 'translate(78 68) rotate(-9 11 32)' });
    var card = el('g', held, {});
    card.style.transformOrigin = '11px 32px';
    el('rect', card, { x: 0, y: 0, width: 22, height: 31, rx: 3, fill: CREAM, stroke: INK, 'stroke-width': 1.8 });
    el('path', card, { d: 'M6 7v17M11 7v13M16 7v17', stroke: '#C9D0E3', 'stroke-width': 1.6, 'stroke-linecap': 'round' });
    var lift = function (up) {
      if (reduced()) return Promise.resolve();
      return up ? m.anim(card, [{ transform: 'none' }, { transform: 'translateY(-9px) rotate(-4deg)' }, { transform: 'translateY(-6px) rotate(-3deg)', offset: 0.8 }, { transform: 'none' }], { duration: 760, easing: 'ease-out' })
        : m.anim(card, [{ transform: 'none' }, { transform: 'translate(6px, 14px) rotate(68deg)' }], { duration: 380, easing: 'ease-in-out' });
    };
    /* a card of the mat (a button of Round's) flown from the deck to its place: it ends at rest */
    function fromDeck(i, delay) {
      var b = api.option(i);
      if (!b || !M || reduced()) return Promise.resolve();
      var r = api.rect(b);
      var from = api.toRoot(DECK.x + DECK.w / 2, DECK.y + 26);
      if (!r || !from) return Promise.resolve();
      var dx = from.x - (r.x + r.w / 2);
      var dy = from.y - (r.y + r.h / 2);
      var s = Math.max(0.1, Math.min(1, DECK.w / Math.max(1, r.w)));
      seen.flown += 1;
      return m.anim(b, [{ transform: 'translate(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px) scale(' + s.toFixed(3) + ')' }, { transform: 'none' }], { duration: FLY, delay: delay || 0, easing: M.ease.out });
    }
    /* run fn once the round's new options are drawn (Round draws them a moment after a showing begins) */
    function drawn(fn) {
      return new Promise(function (res) {
        var go = function () { if (m.gone) { res(); return; } Promise.resolve(fn()).then(res, res); };
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); else m.later(go, 0);
      });
    }
    function flyIn(slots) {
      if (!slots || !slots.length || reduced()) return Promise.resolve();
      return drawn(function () {
        var k = live.ctx ? live.ctx.keep : null;
        /* an empty place (no card could keep the rules) does not fly */
        var list = slots.filter(function (i) { return !(k && k.mat && !k.mat[i]); });
        return Promise.all(list.map(function (i, n) { return fromDeck(i, n * STAGGER); }));
      });
    }
    var introDone = false;
    var board = {
      yaoki: y,
      intro: function () {
        var k = live.ctx ? live.ctx.keep : null;
        var n = k && k.cards ? k.cards : SIX;
        api.sfx('swish');
        lift(true);
        m.later(function () { y.say('よみます', 1000); }, 260);
        introDone = true;
        if (reduced()) return Promise.resolve();
        var all = [];
        for (var i = 0; i < n; i++) all.push(i);
        return flyIn(all).then(function () { return m.wait(120); });
      },
      show: function (slot, info) {
        y.mood(info.comeback ? 'firm' : 'idle');
        y.look(0.5, 0.9);
        var k = live.ctx ? live.ctx.keep : null;
        if (introDone) { introDone = false; return Promise.resolve(); }
        if (!k || !k.changed || !k.changed.length) return Promise.resolve();
        seen.refills += k.changed.length;
        return flyIn(k.changed);
      },
      right: function (slot, info) {
        var b = api.option(info.pick);
        var ctx = live.ctx;
        /* the helper of this showing, held now: Round may move on before the card has flown (its 0.8 s bound) */
        var sh = ctx ? ctx.sh : null;
        var cheer = function () {
          if (info.cheer) y.act('cheer', { line: info.cheer === 2 ? api.yaoki.LINES.run10 : api.yaoki.LINES.run5 });
          else if (info.out === 'kiai') { y.say(api.yaoki.LINES.kiai, 900); y.act('nod'); }
          else y.act('nod');
        };
        seen.taken += 1;
        if (!b || !M || reduced()) { addTaken(); cheer(); return Promise.resolve(); }
        /* the card lifts, a hit-stop, then it slides to the pile and its place is left empty */
        return m.anim(b, [{ transform: 'none' }, { transform: 'scale(1.08)', offset: 0.6 }, { transform: 'scale(1.08)', offset: 0.96 }, { transform: 'none' }], { duration: 125, easing: 'ease-out' }).then(function () {
          if (m.gone) return null;
          var to = api.toRoot(PILE.x, PILE.y - Math.min(taken, 11) * 3);
          var fly = M.fly(b, { x: to.x, y: to.y, w: PILE.w, h: PILE.h }, api.layer, { motion: m, duration: 300, easing: M.ease.in, arc: 24 });
          if (sh) sh.set(function (st) { return st ? Object.assign({}, st, { gone: info.pick }) : st; });
          cheer();
          return fly.then(function () {
            if (m.gone) return null;
            api.word(PILE.x + 25, PILE.y - 12 - Math.min(taken, 11) * 3, 'ぱしっ！', { tone: 'blue', size: 18, ms: 520 });
            return addTaken();
          });
        });
      },
      slip: function (slot, info) {
        y.act('flinch');
        y.say('おてつき！', 900);
        var b = api.option(info.pick);
        if (!b || reduced()) return Promise.resolve();
        seen.shakes += 1;
        return m.anim(b, [{ transform: 'none' }, { transform: 'translateX(-5px)', offset: 0.2 }, { transform: 'translateX(5px)', offset: 0.45 }, { transform: 'translateX(-3px)', offset: 0.7 }, { transform: 'translateX(2px)', offset: 0.88 }, { transform: 'none' }], { duration: 250, easing: 'ease-out' });
      },
      miss: function () {
        talk(false);
        y.mood('firm');
        api.sfx('fall');
        var p = y.act('fall');
        m.later(function () { api.sfx('up'); }, 900);
        return reduced() ? Promise.resolve() : p;
      },
      back: function (slot) {
        var ctx = live.ctx;
        var sh = ctx ? ctx.sh : null;
        y.mood('firm');
        var k = ctx ? ctx.keep : null;
        /* missed on its comeback too: the reader sweeps the card off the mat */
        var gone = k && k.leave && slot && slot.item && k.leave.indexOf(slot.item.key) >= 0 && ctx.stage !== 'reply';
        if (!gone) return reduced() ? Promise.resolve() : y.act('squash');
        var i = k.mat ? slotOf(k, slot.item.key) : -1;
        var b = i >= 0 ? api.option(i) : null;
        seen.swept += 1;
        if (!b || !M || reduced()) return Promise.resolve();
        var to = api.toRoot(34, 64);
        var fly = M.fly(b, { x: to.x, y: to.y, w: 30, h: 10 }, api.layer, { motion: m, duration: 300, easing: M.ease.in, arc: 30, opacity: [1, 0] });
        if (sh) sh.set(function (st) { return st ? Object.assign({}, st, { gone: i }) : st; });
        y.act('squash');
        return fly;
      },
      event: function () { return Promise.resolve(); },
      end: function (result) {
        talk(false);
        y.look(0, 0);
        var down = lift(false);
        var act = function () { return result.tier === 0 ? y.act('cheer', { line: api.yaoki.LINES.end0 }) : result.tier === 1 ? (y.say(api.yaoki.LINES.end1, 1200), y.act('nod')) : y.act('getup', { line: api.yaoki.LINES.end2 }); };
        if (reduced()) { act(); return Promise.resolve(); }
        return m.wait(260).then(function () { return m.gone ? null : Promise.all([act(), down]); });
      },
      finish: function () { m.finish(); },
      destroy: function () {
        if (live.board === board) live.board = null;
        y.destroy();
        if (svg.parentNode) svg.parentNode.removeChild(svg);
      },
      state: function () {
        var k = live.ctx ? live.ctx.keep : null;
        var mat = k && k.mat ? k.mat.map(function (c) { return c ? { key: c.key, w: c.w, r: c.h, filler: !c.round } : null; }) : null;
        return { mat: mat, pile: taken, yaoki: y.name(), flown: seen.flown, refills: seen.refills, swept: seen.swept, taken: seen.taken, shakes: seen.shakes, changed: k && k.changed ? k.changed.slice() : [] };
      },
    };
    live.board = board;
    return board;
  }

  /* ---------- the game ---------- */
  var ICON = '<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" focusable="false"><rect x="2.5" y="7" width="18" height="13" rx="2.5" fill="#FFFBF0" stroke="#1B2440" stroke-width="2" transform="rotate(-10 11.5 13.5)"/><rect x="7.5" y="9.5" width="18" height="13" rx="2.5" fill="#FFFBF0" stroke="#1B2440" stroke-width="2"/><rect x="10" y="12" width="13" height="8" rx="1.2" fill="none" stroke="#0B7A6B" stroke-width="1.6"/><path d="M13.5 14.5v3M16.5 13v6M19.5 14.5v3" stroke="#2F4FD0" stroke-width="1.6" stroke-linecap="round"/></svg>';

  G.register({
    id: 'karuta', ja: '聞きかるた', en: 'Listening karuta', skill: { ja: '聴解', en: 'Listening' }, ready: true, hidden: false,
    icon: ICON, boardH: 140, hintAfter: 10000,
    stages: STAGES,
    skin: {
      option: { bg: CREAM, border: '2px solid ' + INK, radius: '10px', shadow: '0 3px 0 ' + INK, ring: 'inset 0 0 0 3px ' + GREEN, ink: INK, weight: 600 },
      card: { bg: CREAM, border: '2px solid ' + INK, radius: '16px' },
    },
    /* the eight units (the Japanese name short, as the result's head line holds it; the English one says the theme); a
       set opens with six met words (a mat's worth) or four met lines (the engine deals four at least) */
    sets: function (ctx) {
      var lines = ctx.stage === 'reply';
      /* gate (C3 K2, p-hub-7): until six readings that differ are met no word is open, and the need line counts down to
         them; needMore: what to meet when a unit's items are met but deal no round yet */
      var gate = lines ? 0 : Math.max(0, SIX - readingsMet(ctx));
      var more = lines ? { ja: 'あと1問で開きます', en: '1 more question to meet' } : { ja: 'あと1語で開きます', en: '1 more word to meet' };
      return ctx.N.units.map(function (u) { return { id: 'u' + u.n, ja: u.ja, en: 'Unit ' + u.n + ': ' + u.en, min: lines ? 4 : SIX, lines: lines, gate: gate, needMore: more }; });
    },
    /* one pattern in every game (C3 K2): あと{n}{counter}で開きます · {n} more {thing} to meet; a reply line is one of
       the course's quick-response questions */
    need: function (n, s) {
      return s && s.lines ? { ja: 'あと' + n + '問で開きます', en: n + (n === 1 ? ' more question' : ' more questions') + ' to meet' } : { ja: 'あと' + n + '語で開きます', en: n + (n === 1 ? ' more word' : ' more words') + ' to meet' };
    },
    items: function (ctx) { return itemsOf(ctx); },
    /* two words read the same never meet in a round (or on its mat) */
    clash: function (item, chosen) {
      if (!item || /^l\./.test(item.key)) return false;
      var data = (window.__ykGameData || {}).karuta || null;
      if (!apartCache || apartCache.data !== data) apartCache = { data: data, map: apartOf(data) };
      var ap = apartCache.map[item.key];
      return !!ap && chosen.some(function (c) { return !!ap[c.key]; });
    },
    begin: function (item, ctx, slot) {
      live.ctx = ctx;
      var k = ctx.keep;
      hush(ctx);
      var shows = slot ? slot.shows : 1;
      var st = { tries: [], heard: false, text: false, nosound: false, playing: false, sounding: false, live: false, owed: false, reads: 0, outcome: '', picked: -1, hinted: false, gone: -1, shows: shows, cards: [], right: -1 };
      if (ctx.stage === 'reply') {
        var order = ctx.N.order(3, item.src + ':' + shows);
        st.cards = order.map(function (j) { return { label: item.short[j] || '', k: j }; });
        st.right = order.indexOf(item.answer - 1);
        k.changed = [0, 1, 2];
        k.cards = 3;
      } else {
        var R = ctx.R;
        var reads = [item].concat(R ? G.upcoming(R) : []);
        prepare(k, item, ctx, reads);
        st.cards = k.mat.map(function (c) { return c ? { key: c.key, label: c.w } : { key: '', label: '' }; });
        st.right = slotOf(k, item.key);
        k.cards = SIX;
      }
      return st;
    },
    /* the showing is asked: the read, 600 ms after the mat is ready (its new cards in), or when きく is tapped */
    onShow: function (item, st, ctx) {
      /* 読み上げを待つ (or no tap yet) waits for きく, when there is a clip to play (without one the read goes on as text) */
      if (owes(item, ctx)) { ahead(item, ctx); return { st: Object.assign({}, st, { owed: true }) }; }
      var k = ctx.keep;
      var M = window.ykMotion;
      var n = k.changed && !(M && M.reduced()) && k.introDone ? k.changed.length : 0;
      k.introDone = true;
      var lead = LEAD + (n ? FLY + (n - 1) * STAGGER : 0);
      if (ctx.sh) ctx.sh.later(function () {
        /* still no tap when the read is due: it waits for きく (under the quit sheet, read() owes it) */
        if (owes(item, ctx)) ctx.sh.set(function (s2) { return s2 && !s2.outcome && !s2.reads ? Object.assign({}, s2, { owed: true }) : s2; });
        else read(item, ctx);
      }, lead, true);
      ahead(item, ctx);
      return null;
    },
    view: function (item, st, ctx) {
      var stage = ctx.stage;
      var reply = stage === 'reply';
      var done = st.outcome === 'right' || st.outcome === 'miss';
      var line = item.who + '：' + item.line;
      var prompt = { kind: 'read', state: done ? 'done' : st.text ? 'text' : st.sounding ? 'play' : 'wait', who: reply ? item.who : '', text: '', reading: '', en: '' };
      if (done) { if (reply) prompt.reading = line; else { prompt.text = item.w; prompt.reading = item.kana !== item.w ? item.kana : ''; } }
      else if (st.text) { if (reply) prompt.reading = line; else prompt.text = item.kana; }
      /* a card is named by its own word (Japanese); its state in English words after it (C3 K3, p-ka-5) */
      var options = st.cards.map(function (c, i) {
        var label = c.label;
        var state = 'idle';
        var say = '';
        if (i === st.gone) { label = ''; state = 'used'; say = 'Taken'; }
        else if (!label) { state = 'used'; say = 'An empty place'; }
        else if (done && i === st.picked) { state = st.outcome === 'right' ? 'right' : 'wrong'; say = st.outcome === 'right' ? 'taken: right' : 'not this one'; }
        else if (st.outcome === 'miss' && i === st.right) { state = 'glow'; say = reply ? 'the reply that fits' : 'the card read'; }
        else if (st.tries.indexOf(i) >= 0) { state = 'used'; say = 'お手つき, a false touch'; }
        else if (!st.live || done) state = 'off';
        return { label: label, sub: '', state: state, badge: '', say: say };
      });
      var canPlay = audible(item, ctx);
      return {
        kicker: KICK[stage] || KICK.word,
        prompt: prompt,
        layout: reply ? 'rows3' : 'grid6',
        options: options,
        action: null,
        /* a read owed to 読み上げを待つ keeps きく ready even if its clip has since failed: the tap then shows it as text */
        /* a replay counts as a hint, and says so before it is tapped (p-ka-14); a read owed (cut off, held) is free */
        play: { on: st.playing || st.owed, aria: st.owed && !st.reads ? 'Play the card' : st.owed || st.outcome || st.replayed || st.hinted || st.text ? 'Play the read again' : 'Play the read again (counts as a hint)', enabled: (canPlay || (st.owed && !!ctx.sound)) && !st.playing && (st.owed || st.reads > 0 || st.text) && st.outcome !== 'right' },
        hintable: !done && st.live && !st.hinted,
        hinted: st.hinted,
        feedback: feedback(item, st, ctx),
        done: done,
      };
    },
    tap: function (item, st, i, ctx) {
      if (st.outcome || !st.live || i === st.gone) return { st: st, outcome: '' };
      var c = st.cards[i];
      if (!c || !c.label || st.tries.indexOf(i) >= 0) return { st: st, outcome: '' };
      hush(ctx);
      var k = ctx.keep;
      if (i === st.right) {
        if (ctx.stage !== 'reply') k.leave.push(item.key);
        return { st: Object.assign({}, st, { outcome: 'right', picked: i, playing: false, sounding: false, owed: false }), outcome: 'right', wrong: '' };
      }
      if (!st.tries.length) {
        /* お手つき: the card dims for this read, and the read is played again by itself (with 読み上げを待つ, by きく) */
        var wait = owes(item, ctx);
        /* playing: きく waits while the read comes again by itself */
        var next = Object.assign({}, st, { tries: [i], playing: !wait && !st.text, sounding: false, owed: wait && !st.text });
        if (!wait && !st.text && ctx.sh) k.again = ctx.sh.later(function () { k.again = 0; read(item, ctx); }, 700, true);
        return { st: next, outcome: 'slip', wrong: c.label };
      }
      /* a second wrong card: a miss. On its comeback too, the card goes with the reader's sweep */
      if (ctx.stage !== 'reply' && st.shows >= 2) k.leave.push(item.key);
      return { st: Object.assign({}, st, { tries: st.tries.concat([i]), outcome: 'miss', picked: i, playing: false, sounding: false, owed: false }), outcome: 'miss', wrong: c.label };
    },
    /* the ヒント button: the word's meaning, or the line written out */
    hint: function (item, st) { return { st: Object.assign({}, st, { hinted: true }) }; },
    /* きく: the read again (a hint, unless it is the read 読み上げを待つ owed, or a read already shown as text: the text
       says what the clip would, and a clip that failed plays nothing, so trying again costs nothing and its name says so) */
    play: function (item, st, ctx) {
      if (st.playing) return { st: st, hint: false };
      var free = st.owed || !!st.outcome || !!st.text;
      /* in the tap, so the sound starts in it; the read has set the showing's state already (st null: Round keeps it) */
      read(item, ctx);
      /* heard again: it costs the clean mark, and the feedback says so (p-ka-14) */
      if (!free && ctx.sh) ctx.sh.set(function (s2) { return s2 && !s2.outcome ? Object.assign({}, s2, { replayed: true }) : s2; });
      return { st: null, hint: !free };
    },
    /* the quit sheet opened (on) or closed: a read playing or about to come again stops and is owed to きく, free; after
       つづける a read the sheet held comes by itself (unless 読み上げを待つ keeps it for きく) (p-ka-7) */
    hold: function (item, st, ctx, on) {
      var k = ctx.keep || {};
      if (on) {
        if (st && !st.outcome && (k.playing || k.again)) { hush(ctx); k.held = true; return { st: Object.assign({}, st, { owed: true, playing: false, sounding: false }) }; }
        return null;
      }
      if (!k.held) return null;
      k.held = false;
      if (st && st.owed && !st.outcome && !owes(item, ctx) && ctx.sh) ctx.sh.later(function () { read(item, ctx); }, LEAD, true);
      return null;
    },
    answer: function (item, st) { return st.right >= 0 ? [st.right] : []; },
    /* the notebook asks a quick-response line as Listening does; a word heard has no question there */
    notebook: function (item, wrong) { return /^l\./.test(item.src) ? { src: item.src, wrong: wrong } : null; },
    label: function (item) {
      if (/^l\./.test(item.src)) return { ja: item.who + '：' + item.line, right: item.short[item.answer - 1] || '', en: '' };
      return { ja: item.w, right: item.kana !== item.w ? item.kana : '', en: item.en };
    },
    sr: function (item, st, ctx) {
      var wait = !!ctx && owes(item, ctx);
      var first = wait ? 'Tap Play the card to hear it. Then ' : 'Listen. Then ';
      if (ctx && ctx.stage === 'reply') return first.replace('Listen. Then ', 'Listen to the ' + who(item) + '. Then ') + 'take the reply that fits.';
      if (ctx && ctx.stage === 'sent') return first + 'take the card of the word the sentence uses.';
      return first + 'take the card of the word read.';
    },
    board: { mount: mount },
    /* every cut inside its clip; every line's three replies; and 10,000 mats dealt as rounds deal them (every unit, the
       sample plan and plans met up to each unit, both stages, every length), each with six readings that differ, no
       apart pair, the card read on it, and in 文 no other card's form in the sentence read */
    selfCheck: function (ctx) {
      var bad = [];
      var N = ctx.N;
      var B = bank(N);
      var data = (window.__ykGameData || {}).karuta || {};
      var clips = window.__ykClips || {};
      var cut = data.cut || {};
      var quick = data.quick || {};
      B.words.forEach(function (w) {
        var c = cut[w.key];
        var ms = clips[w.key] ? clips[w.key].ms : 0;
        if (!c) { bad.push('karuta: no cut for ' + w.key); return; }
        if (!(c[0] > 0 && c[0] < ms && c[0] < c[1] && c[1] < ms)) bad.push('karuta: ' + w.key + ' cut ' + JSON.stringify(c) + ' outside its clip of ' + ms + ' ms');
        if (!/【[^】]+】/.test(w.ex.ja || '')) bad.push('karuta: ' + w.key + ' has no word marked in its sentence');
      });
      B.quick.forEach(function (q) {
        var ms = clips[q.clip] ? clips[q.clip].ms : 0;
        if (!(quick[q.clip] > 0 && quick[q.clip] < ms)) bad.push('karuta: ' + q.clip + ' quick cut ' + quick[q.clip] + ' outside its clip of ' + ms + ' ms');
        var sh = q.short.slice(0, 3);
        if (q.replies.length !== 3 || sh.length !== 3 || q.notes.length !== 3 || !(q.answer >= 1 && q.answer <= 3) || sh.some(function (s, i) { return !s || sh.indexOf(s) !== i; })) bad.push('karuta: ' + q.key + ': not three distinct replies with notes');
        var nb = N.item(q.key);
        if (!nb || nb.type !== '即時応答' || nb.answer !== q.answer || JSON.stringify(nb.short) !== JSON.stringify(q.short)) bad.push('karuta: ' + q.key + ': the notebook asks it differently');
      });
      if (Object.keys(cut).length !== B.words.length || Object.keys(quick).length !== B.quick.length) bad.push('karuta: ' + Object.keys(cut).length + ' word cuts and ' + Object.keys(quick).length + ' quick cuts for ' + B.words.length + ' words and ' + B.quick.length + ' lines');
      /* the mats: rounds as the engine deals them, over plans met up to each unit and the sample plan */
      var t = ctx.today;
      var plans = [{ app: ctx.app, name: 'the sample plan' }];
      for (var u = 1; u <= 8; u++) {
        var ws = [];
        B.words.forEach(function (w) { if (w.unit <= u) ws.push(w.wi); });
        plans.push({ app: { plan: { days: [], past: { w: ws, k: [], g: [], l: [] } }, mistakes: [] }, name: 'units 1-' + u });
      }
      var mats = 0;
      var rounds = 0;
      var rnd = 1;
      var next = function () { rnd = (rnd * 1103515245 + 12345) % 2147483648; return rnd / 2147483648; };
      var checkMat = function (k, x, c, where) {
        var hs = {};
        var on = 0;
        var right = 0;
        var ap = k.apart;
        var S = c.stage === 'sent' ? sentence(N, B.byKey[x.key]) : '';
        k.mat.forEach(function (card, i) {
          if (!card) return;
          on += 1;
          if (hs[card.h]) bad.push('karuta ' + where + ': two cards read ' + card.h);
          hs[card.h] = 1;
          if (card.h === x.r) right += 1;
          k.mat.forEach(function (o, j) { if (o && j !== i && ap[card.key] && ap[card.key][o.key]) bad.push('karuta ' + where + ': ' + card.key + ' and ' + o.key + ' (read the same) on one mat'); });
          if (S && card.key !== x.key && formIn(card, S)) bad.push('karuta ' + where + ': ' + card.w + ' is in the sentence of ' + x.key);
          if (!card.round && !c.met.w.has(B.byKey[card.key].wi)) bad.push('karuta ' + where + ': ' + card.key + ' is a filler not met');
        });
        if (slotOf(k, x.key) < 0) bad.push('karuta ' + where + ': ' + x.key + ' is read but not on the mat');
        if (right !== 1) bad.push('karuta ' + where + ': ' + right + ' cards match the read of ' + x.key);
        if (on < SIX && c.met.w.size > 40) bad.push('karuta ' + where + ': only ' + on + ' cards');
        mats += 1;
      };
      for (var pass = 0; mats < 10000 && pass < 6; pass++) {
        plans.forEach(function (p) {
          ['word', 'sent'].forEach(function (stage) {
            var setIds = ['mix'].concat(N.units.map(function (x) { return 'u' + x.n; }));
            setIds.forEach(function (set) {
              [5, 8, 12].forEach(function (len) {
                if (bad.length > 40) return;
                var cur = {};
                cur[G.key('karuta', stage, set === 'mix' ? 'mix' : set)] = pass * 5 + len;
                var app = Object.assign({}, p.app, { games: { plays: pass * 7 + len, cur: cur } });
                var req = set === 'mix' ? { mode: 'mix', stage: stage, len: len } : { mode: 'set', set: set, stage: stage, len: len };
                var R = G.round('karuta', req, app, t);
                if (!R) return;
                rounds += 1;
                var c = R.ctx;
                var slot;
                while ((slot = G.advance(R))) {
                  var x = slot.item;
                  var reads = [x].concat(G.upcoming(R));
                  prepare(c.keep, x, c, reads);
                  checkMat(c.keep, x, c, p.name + ' ' + stage + ' ' + set + ' ' + len + ' #' + R.pos);
                  /* right, a slip then right, or a miss (a second miss on its comeback sweeps the card off) */
                  var roll = next();
                  if (roll < 0.6) { c.keep.leave.push(x.key); G.mark(R, 'right'); }
                  else if (roll < 0.8) { G.mark(R, 'slip'); c.keep.leave.push(x.key); G.mark(R, 'right'); }
                  else { G.mark(R, 'slip'); if (slot.shows >= 2) c.keep.leave.push(x.key); G.mark(R, 'miss', { wrong: '' }); }
                }
              });
            });
          });
        });
      }
      if (mats < 10000) bad.push('karuta: only ' + mats + ' mats dealt in ' + rounds + ' rounds');
      return bad;
    },
  });
})();
