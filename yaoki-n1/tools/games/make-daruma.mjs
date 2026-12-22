// The data of だるま落とし Daruma drop (yaoki-n1/project/game-daruma-data.js; SPEC 3.1), made by make-games.mjs:
//
//   window.__ykGameData.daruma = { v: 1, bank, clips,
//     n1: [[ki, wj, [xi, xi, xi], nb], …],   // the N1 kanji bank's words B.kanji[ki].w[wj] (k.<ki>.<wj>)
//     n2: [[ki, wj, [xi, …], nb], …] }       // the N2 review kanji's words B.review.kanji[ki].w[wj] (x.k.<ki>.<wj>)
//
//   xi: the places in the word's own wrong readings (w.x) of the decoys kept, three (a four-option word) or two (three
//   options); nb: 1 when N.item(src) asks the same question (its options, as a set, are the reading and the kept
//   decoys), so a word missed twice can go to the notebook, else 0. Only indices: the words stay in n1-content.js.
//
// For every word of B.kanji[ki].w and B.review.kanji[ki].w, in that order:
//   1. The word stays only if its reading is hiragana alone; no other common JMdict entry (rank 2 or 3) writes it with
//      another reading (株 かぶ and くい); its reading can be built kanji by kanji (segment(): 為替 かわせ cannot); and
//      every kanji has readings (unknownKanji() empty).
//   2. A decoy is dropped when it is the reading; a JMdict reading of the spelling (国内 こくだい); a repeat of a kept
//      decoy; not well-formed kana (象徴 しょうちょうょう); a kanji read by a loanword reading (日米 にちめえとる, 米 as
//      メートル); or a misplaced reading (申請 せいせい: the part of 請 changed into another on reading of 申, whose own
//      part is unchanged, by more than one sound change).
//   3. The first three decoys left, in x order, make a four-option word; exactly two, a three-option word; fewer, out.
//
// Ported from the design inventory (04-readings.js check(), spec/calc/daruma4.js; scratchpad, not in the repository).
// usage: node yaoki-n1/tools/make-games.mjs daruma       makes game-daruma-data.js (make(lib) below)
//        node yaoki-n1/tools/games/make-daruma.mjs       prints the counts and every decoy dropped, with why
//        node yaoki-n1/tools/games/make-daruma.mjs --fixture   only whether a FIXTURE decoy is still in the bank
import { fileURLToPath } from 'node:url';

/* the decoys dropped on the bank the spec was written on (SPEC 3.1; the bank of 7ca77bb): the 25 it names, with why,
   and the 7 more these rules drop there, all in words whose reading holds katakana (30 dropped there in all: 日米
   にちめえとる and 法案 ふらんあん are named, but that bank's on readings of 米 and 法 hold no メートル or フラン, so the
   loanword rule cannot see them; 本塁打 and 打撃's ー makes them malformed first). None may ever be dealt. Since Stage A
   make-kanji.py drops them at the source: none is in the bank's decoys now */
export const FIXTURE = [
  ['大阪', 'おおざか', 'jmdict'], ['奔走', 'ほんそ', 'jmdict'], ['誰', 'たれ', 'jmdict'], ['国内', 'こくだい', 'jmdict'],
  ['象徴', 'しょうちょうょう', 'malformed'], ['法案', 'はっあん', 'malformed'], ['排除', 'はいじょょ', 'malformed'],
  ['本因坊', 'ほんいんぼっ', 'malformed'], ['赤ん坊', 'あかんぼっ', 'malformed'],
  ['日米', 'にちめえとる', 'loanword'], ['法案', 'ふらんあん', 'loanword'], ['打撃', 'だーすげき', 'loanword'],
  ['本塁打', 'ほんるいだーす', 'loanword'], ['仙台', 'せんとだい', 'loanword'], ['仙人', 'せんとにん', 'loanword'],
  ['申請', 'せいせい', 'misplaced'], ['根拠', 'きょんきょ', 'misplaced'], ['皇太后', 'ごたいごう', 'misplaced'],
  ['旦那', 'なんな', 'misplaced'], ['大尉', 'たじょうい', 'misplaced'], ['一尉', 'じょうちい', 'misplaced'],
  ['乞食', 'こじこつ', 'misplaced'], ['株価', 'けぶか', 'misplaced'], ['輸出', 'ゆゆつ', 'misplaced'],
  ['栄養', 'えいえい', 'misplaced'],
  ['コロナ禍', 'コロナが', 'malformed'], ['段ボール', 'たんボール', 'malformed'], ['省エネルギー', 'せいエネルギー', 'malformed'],
  ['省エネルギー', 'しようエネルギー', 'malformed'], ['板ガラス', 'いだガラス', 'malformed'], ['毒ガス', 'とくガス', 'malformed'],
  ['毒ガス', 'どぐガス', 'malformed'],
];
/* legitimate sound changes the misplaced rule must keep (SPEC 3.1) */
export const KEEP = [['指示', 'じじ'], ['夫婦', 'ふうぶ'], ['侍従', 'じしゅう']];

const HIRA = /^[ぁ-ゖ]+$/;
/* a small ゃゅょ comes only after these */
const I_COL = 'きしちにひみりぎじぢびぴ';
/* is s well-formed kana: hiragana alone; a small ゃゅょ only after an i-column sound; no other small kana; っ never last
   nor before a vowel, ん, っ or a small kana; ん never first */
export function wellFormed(s) {
  if (!HIRA.test(s)) return false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const p = s[i - 1];
    const n = s[i + 1];
    if ('ゃゅょ'.includes(c) && !(p && I_COL.includes(p))) return false;
    if ('ぁぃぅぇぉゎゕゖ'.includes(c)) return false;
    if (c === 'っ' && (!n || 'あいうえおっんゃゅょぁぃぅぇぉ'.includes(n))) return false;
    if (c === 'ん' && i === 0) return false;
  }
  return true;
}

/* b is a single sound change of a (either way): voicing (or p for h), a long vowel う or い added, a small っ (for a
   つくきち, or added), a small ゃゅょ made big */
const VO = {};
[...'かきくけこさしすせそたちつてとはひふへほ'].forEach((c, i) => { VO[c] = 'がぎぐげござじずぜぞだぢづでどばびぶべぼ'[i]; });
[...'はひふへほ'].forEach((c, i) => { VO[c + '*'] = 'ぱぴぷぺぽ'[i]; });
export function soundChange(a, b) {
  const one = (x, y) => { for (const [k, v] of Object.entries(VO)) { const c = k[0]; for (let i = 0; i < x.length; i++) if (x[i] === c && x.slice(0, i) + v + x.slice(i + 1) === y) return true; } return false; };
  if (one(a, b) || one(b, a)) return true;
  const long = (x, y) => { for (let i = 1; i <= x.length; i++) if (x.slice(0, i) + 'う' + x.slice(i) === y || x.slice(0, i) + 'い' + x.slice(i) === y) return true; return false; };
  if (long(a, b) || long(b, a)) return true;
  const sokuon = (x, y) => {
    for (let i = 0; i < x.length; i++) if ('つくきち'.includes(x[i]) && x.slice(0, i) + 'っ' + x.slice(i + 1) === y) return true;
    for (let i = 1; i <= x.length; i++) if (x.slice(0, i) + 'っ' + x.slice(i) === y) return true;
    return false;
  };
  if (sokuon(a, b) || sokuon(b, a)) return true;
  const small = (x, y) => { for (let i = 0; i < x.length; i++) if ('ゃゅょ'.includes(x[i]) && x.slice(0, i) + 'やゆよ'['ゃゅょ'.indexOf(x[i])] + x.slice(i + 1) === y) return true; return false; };
  return small(a, b) || small(b, a);
}

/* the rules over one bank: { word(w), decoy(w, d), onOf(c) }. lib is games-lib.mjs; B the bank whose kanji give the on
   and kun readings (KANJIDIC), the N1 kanji first */
export function rules(B, lib) {
  const lists = (B.kanji || []).concat((B.review || {}).kanji || []);
  lib.useBank(lists);
  const BANK = new Map();
  lists.forEach((k) => { if (k && !BANK.has(k.c)) BANK.set(k.c, k); });
  const onOf = (c) => ((BANK.get(c) || {}).on || []).map((o) => o.replace(/-/g, ''));
  const mora = (o) => o.replace(/[ャュョァィゥェォ]/g, '').length;
  const LONG = [[/([いきしちにひみりぎじびぴ])ー/g, '$1い'], [/([えけせてねへめれげぜでべぺ])ー/g, '$1え'], [/([あかさたなはまやらわがざだばぱ])ー/g, '$1あ'], [/([うくすつぬふむゆるぐずづぶぷ])ー/g, '$1う'], [/([おこそとのほもよろごぞどぼぽ])ー/g, '$1お']];
  /* the decoy holds the hiragana of an on reading of one of the word's kanji that has three morae or more or a ー
     (a loanword reading: 米 メートル, 法 フラン, 打 ダース, 仙 セント), with ー as written, dropped or as its vowel */
  function loanword(w, d) {
    for (const c of Array.from(w)) {
      for (const o of onOf(c)) {
        if (!(mora(o) >= 3 || /ー/.test(o))) continue;
        const h = lib.kata2hira(o);
        const forms = [h, h.replace(/ー/g, ''), LONG.reduce((s, [re, to]) => s.replace(re, to), h)];
        if (forms.some((f) => f.length >= 2 && d.includes(f))) return true;
      }
    }
    return false;
  }
  /* the stretch the decoy changes (was -> now, between the parts it shares with the reading at both ends) lies inside
     other kanji's parts of the segmented reading, was and now are both on readings of another kanji K of the word whose
     own part is unchanged, and now is not a single sound change of was */
  function misplaced(w, r, d) {
    const seg = lib.segment(w, r);
    if (!seg) return false;
    const R = lib.kata2hira(r);
    let p = 0;
    while (p < R.length && p < d.length && R[p] === d[p]) p++;
    let s = 0;
    while (s < R.length - p && s < d.length - p && R[R.length - 1 - s] === d[d.length - 1 - s]) s++;
    const was = R.slice(p, R.length - s);
    const now = d.slice(p, d.length - s);
    if (!was || !now) return false;
    let at = 0;
    const spans = seg.map(([c, f]) => { const sp = { c, a: at, b: at + f.length }; at += f.length; return sp; });
    const inside = spans.filter((sp) => sp.a < R.length - s && sp.b > p);
    for (const sp of spans) {
      if (!lib.isKanji(sp.c) || inside.includes(sp)) continue;
      const on = onOf(sp.c).map(lib.kata2hira);
      if (on.includes(was) && on.includes(now) && !soundChange(was, now)) return true;
    }
    return false;
  }
  /* why the word is out ('' when it stays): its reading is not hiragana alone; another common entry writes it with
     another reading; a kanji has no reading here; its reading cannot be built kanji by kanji */
  function word(w) {
    if (!w || typeof w.w !== 'string' || typeof w.r !== 'string' || !HIRA.test(w.r)) return 'kana';
    const rr = lib.kata2hira(w.r);
    const entries = lib.jm().byForm.get(w.w) || [];
    const mine = entries.filter((e) => e.r.some((x) => lib.kata2hira(x) === rr));
    const others = entries.filter((e) => !mine.includes(e));
    const common = new Set(others.filter((e) => e.rank >= 2).flatMap((e) => e.r.map(lib.kata2hira)));
    common.delete(rr);
    if (common.size) return 'homograph';
    if (lib.unknownKanji(w.w).length) return 'rare';
    if (!lib.segment(w.w, w.r)) return 'irregular';
    return '';
  }
  /* why the decoy d of word w is dropped ('' when it is kept; a repeat is the caller's to see) */
  function decoy(w, d) {
    if (typeof d !== 'string' || !d) return 'empty';
    if (d === w.r) return 'same';
    if (lib.readingsOf(w.w).has(lib.kata2hira(d))) return 'jmdict';
    if (!wellFormed(d)) return 'malformed';
    if (loanword(w.w, d)) return 'loanword';
    if (misplaced(w.w, w.r, d)) return 'misplaced';
    return '';
  }
  return { word, decoy, onOf, loanword, misplaced };
}

/* the data, with what the report prints: { data: { n1, n2 }, counts, dropped: [[src, w, r, d, why, word]], out }.
   Besides the rules, a FIXTURE decoy is dropped by name ('fixture'): the loanword and misplaced rules read the bank's on
   readings, which since Stage A are the jōyō ones only, so on this bank they can no longer see most of the decoys the
   spec names (日米 にちめえとる, 申請 せいせい); none of those is in the bank now, and by name none can come back */
export function build(B, N, lib) {
  const R = rules(B, lib);
  const FIX = new Set(FIXTURE.map(([w, d]) => w + '\t' + d));
  const counts = { n1: { 4: 0, 3: 0, out: 0, nb: 0 }, n2: { 4: 0, 3: 0, out: 0, nb: 0 } };
  const dropped = [];
  const out = {};
  const run = (list, prefix, key) => {
    const rows = [];
    list.forEach((k, ki) => ((k && k.w) || []).forEach((w, wj) => {
      const src = prefix + ki + '.' + wj;
      const why = R.word(w);
      const kept = [];
      ((w && w.x) || []).forEach((d, xi) => {
        let no = R.decoy(w, d);
        if (!no && FIX.has(w.w + '\t' + d)) no = 'fixture';
        if (!no && kept.some((j) => w.x[j] === d)) no = 'repeat';
        if (no) dropped.push([src, w.w, w.r, d, no, why]);
        else kept.push(xi);
      });
      if (why) { counts[key].out += 1; out[why] = (out[why] || 0) + 1; return; }
      if (kept.length < 2) { counts[key].out += 1; out.decoys = (out.decoys || 0) + 1; return; }
      const xs = kept.slice(0, 3);
      const opts = [w.r].concat(xs.map((j) => w.x[j]));
      const q = N.item(src);
      const nb = q && q.options.length === opts.length && q.options.every((o) => opts.includes(o)) ? 1 : 0;
      counts[key][xs.length + 1] += 1;
      counts[key].nb += nb;
      rows.push([ki, wj, xs, nb]);
    }));
    return rows;
  };
  const n1 = run(B.kanji || [], 'k.', 'n1');
  const n2 = run((B.review || {}).kanji || [], 'x.k.', 'n2');
  return { data: { n1, n2 }, counts, dropped, out };
}

/* for make-games.mjs: the game's own data */
export async function make(lib) {
  const { B, N } = lib.loadBank();
  return build(B, N, lib).data;
}

/* run alone: the counts, and every decoy dropped */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lib = await import('../games-lib.mjs');
  const { B, N } = lib.loadBank();
  if (process.argv.includes('--fixture')) {
    const left = [];
    const all = (B.kanji || []).concat((B.review || {}).kanji || []);
    for (const [w, d] of FIXTURE) all.forEach((k) => (k.w || []).forEach((x) => { if (x.w === w && (x.x || []).includes(d)) left.push(w + ' ' + d + ' (reading ' + x.r + ')'); }));
    console.log(left.length ? 'fixture decoys still in the bank: ' + left.join(', ') : 'no fixture decoy is in the bank');
    process.exit(0);
  }
  const res = build(B, N, lib);
  const c = res.counts;
  console.log('daruma: N1 ' + c.n1[4] + ' four-option, ' + c.n1[3] + ' three-option, ' + c.n1.out + ' out (' + c.n1.nb + ' as the notebook asks them); N2 ' + c.n2[4] + ', ' + c.n2[3] + ', ' + c.n2.out + ' out (' + c.n2.nb + ')');
  console.log('words out: ' + JSON.stringify(res.out));
  const by = {};
  res.dropped.forEach((x) => { by[x[4]] = (by[x[4]] || 0) + 1; });
  console.log('decoys dropped: ' + JSON.stringify(by));
  res.dropped.forEach((x) => console.log('  ' + x[0] + ' ' + x[1] + ' ' + x[2] + ' x ' + x[3] + ' (' + x[4] + ')' + (x[5] ? ' [word out: ' + x[5] + ']' : '')));
}
