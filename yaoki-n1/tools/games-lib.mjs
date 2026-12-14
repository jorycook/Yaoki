// The games' data tools: the code the five generators share (SPEC 2.9). Each game's data file
// (yaoki-n1/project/game-<id>-data.js) is made from the course bank by yaoki-n1/tools/games/make-<id>.mjs, through
// make-games.mjs, which passes this module to each generator's make(lib).
//
//   loadBank()          the bank, n1.js and audio/clips.js in a vm context, as a screen sees them: { N, B, CLIPS, window }
//   allWords()          every course word with its place: { wi, id, n, li, own, key: 'w.<id>.<n>', w, r, en, ex, q, … }
//   readJSON(f)         a file of yaoki-n1/content (clip-cuts.json, readings.json …), parsed
//   hash(file)          the first 12 hex digits of the file's SHA-1; hashes() gives { bank, clips } for n1-content.js and
//                       audio/clips.js, which every data file carries, so the build can tell a stale one (--stamp)
//   dataText(id, data)  the data file's text: window.__ykGameData.<id> = { v: 1, bank, clips, ...data }, ASCII only
//                       (every other character written \uXXXX), so the data never reaches the typefaces
//   writeData(id, data) writes it; readData(id) reads a data file back (null when it is missing or unreadable)
//   jm(), readingsOf(w) the reader's shortened JMdict list (docs/reader/engine/jm-1.txt, jm-2.txt): byForm, byReading;
//                       every reading the list gives a spelling (hiragana), with the best rank of an entry giving it
//   speakingKanji()     Yaoki Speaking's kanji readings (docs/speaking/readings.js)
//   useBank(lists), forms(k), segment(w, r), unknownKanji(w)
//                       can a word's reading be built kanji by kanji (with the sound changes common words make)?
//   kata2hira(s), isKanji(c), isKana(c)
//   kuro()              the reader's kuromoji.js (IPADIC) in Node: a Promise of its tokenizer (tk.tokenize(text)), its
//                       dictionary read from docs/reader/engine/dict; slow (a few seconds), so only for a generator that
//                       must cut Japanese text into words
// Ported from the design inventory's load.js and jm.js (scratchpad, not in the repository); nothing here writes outside
// yaoki-n1/project/game-*-data.js.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../..');
export const PROJECT = path.join(ROOT, 'yaoki-n1/project');
export const CONTENT = path.join(ROOT, 'yaoki-n1/content');
const DOCS = path.join(ROOT, 'docs');
/* the five games, in the hub's order */
export const IDS = ['daruma', 'hanko', 'ishi', 'karuta', 'kai'];
export const BANK_FILE = path.join(PROJECT, 'n1-content.js');
export const CLIPS_FILE = path.join(PROJECT, 'audio/clips.js');
export const dataFile = (id) => path.join(PROJECT, 'game-' + id + '-data.js');

let LOADED = null;
/* the bank, n1.js and the clip list, run as the app runs them (today is 2026-11-18 unless asked otherwise) */
export function loadBank(today = '2026-11-18') {
  if (LOADED && LOADED.today === today) return LOADED;
  const window = { __ykToday: today };
  const box = { window, location: { search: '', hostname: 'example' }, URLSearchParams, console };
  vm.createContext(box);
  for (const f of [BANK_FILE, path.join(PROJECT, 'n1.js'), CLIPS_FILE]) vm.runInContext(fs.readFileSync(f, 'utf8'), box, { filename: path.basename(f) });
  const N = window.ykN1;
  LOADED = { today, window, N, B: N.bank, CLIPS: window.__ykClips || {} };
  return LOADED;
}

/* every course word with its place in the bank (the inventory's allWords): the lesson's five, then its word bank's
   fifteen, numbered on from 5 (SCREENS.md); own: one of the lesson's five */
export function allWords(today) {
  const { N } = loadBank(today);
  return N.words.map((x, wi) => {
    const l = N.lessons[x.li];
    const v = N.wordAt(l, x.i);
    return Object.assign({ wi, id: l.id, n: x.i, li: x.li, own: x.i < (l.vocab || []).length, key: 'w.' + l.id + '.' + x.i }, v);
  });
}
/* a JSON file of the course (yaoki-n1/content), parsed */
export function readJSON(f) { return JSON.parse(fs.readFileSync(path.join(CONTENT, f), 'utf8')); }

export function hash(file) { return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 12); }
export function hashes() { return { bank: hash(BANK_FILE), clips: hash(CLIPS_FILE) }; }
const ascii = (s) => s.replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
export function dataText(id, data, stamp = hashes()) {
  if (!IDS.includes(id)) throw new Error('not a game id: ' + id);
  const body = { v: 1, bank: stamp.bank, clips: stamp.clips };
  for (const [k, v] of Object.entries(data || {})) if (!(k in body)) body[k] = v;
  return 'window.__ykGameData = window.__ykGameData || {};\nwindow.__ykGameData.' + id + ' = ' + ascii(JSON.stringify(body)) + ';\n';
}
export function writeData(id, data, stamp) { const text = dataText(id, data, stamp); fs.writeFileSync(dataFile(id), text); return text; }
export function readData(id) {
  try {
    const box = { window: {} };
    vm.createContext(box);
    vm.runInContext(fs.readFileSync(dataFile(id), 'utf8'), box);
    return (box.window.__ykGameData || {})[id] || null;
  } catch (e) { return null; }
}

/* ---------- the reader's JMdict list ----------
   A line: forms (;) TAB readings (;) TAB flags (a rank digit 0/2/3, u usually kana, o old) TAB senses (|, each a class
   letter and its gloss) */
export const kata2hira = (s) => String(s).replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const isKanji = (c) => /[\u4e00-\u9fff\u3005\u3006\u30f6]/.test(c);
export const isKana = (c) => /[\u3040-\u30ff]/.test(c);
let JM = null;
/* byForm: written form -> [{ k, r, rank, uk, old, gloss }]; byReading: hiragana reading -> the same entries */
export function jm() {
  if (JM) return JM;
  const byForm = new Map();
  const byReading = new Map();
  for (const f of ['jm-1.txt', 'jm-2.txt']) {
    for (const line of fs.readFileSync(path.join(DOCS, 'reader/engine', f), 'utf8').split('\n')) {
      const p = line.split('\t');
      if (p.length < 3) continue;
      const forms = p[0] ? p[0].split(';') : [];
      const rs = p[1].split(';');
      const e = { k: forms, r: rs, rank: +p[2].charAt(0) || 0, uk: p[2].includes('u'), old: p[2].includes('o'), gloss: (p[3] || '').split('|').map((s) => s.slice(1)) };
      forms.forEach((k) => { if (!byForm.has(k)) byForm.set(k, []); byForm.get(k).push(e); });
      rs.forEach((r) => { const h = kata2hira(r); if (!byReading.has(h)) byReading.set(h, []); byReading.get(h).push(e); });
    }
  }
  JM = { byForm, byReading };
  return JM;
}
/* every reading the list gives a written form (hiragana) -> the best rank of an entry giving it */
export function readingsOf(w) {
  const out = new Map();
  for (const e of jm().byForm.get(w) || []) for (const r of e.r) { const h = kata2hira(r); out.set(h, Math.max(out.get(h) || 0, e.rank)); }
  return out;
}

/* ---------- Yaoki Speaking's kanji readings ---------- */
let SR = null;
/* K: kanji -> [{ r, stem, v, h, t }] (the readings common words use, with their sound changes); S: kanji that are words
   on their own; W: whole words */
export function speakingKanji() {
  if (SR) return SR;
  const box = { window: {} };
  box.globalThis = box.window;
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(path.join(DOCS, 'speaking/readings.js'), 'utf8'), box);
  const R = box.window.SpeakingReadings || box.SpeakingReadings;
  const K = new Map();
  String(R.kanji).split('\n').forEach((line) => {
    if (!line) return;
    const ch = Array.from(line)[0];
    K.set(ch, line.slice(ch.length).split(',').map((x) => { const m = /^(.*?)([-vht]*)$/.exec(x); return { r: m[1], stem: m[2].includes('-'), v: m[2].includes('v'), h: m[2].includes('h'), t: m[2].includes('t') }; }));
  });
  const S = new Map();
  String(R.single || '').split('\n').forEach((line) => { if (!line) return; const ch = Array.from(line)[0]; S.set(ch, line.slice(ch.length).split(',')); });
  const W = new Map();
  String(R.words || '').split('\n').forEach((line) => { const [w, r] = line.split('\t'); if (w && r) W.set(w, r.split(',')); });
  SR = { K, S, W, raw: R };
  return SR;
}

/* ---------- building a reading kanji by kanji ---------- */
const VOICED = Object.fromEntries([...'かきくけこさしすせそたちつてとはひふへほ'].map((c, i) => [c, 'がぎぐげござじずぜぞだぢづでどばびぶべぼ'[i]]));
const HALF = Object.fromEntries([...'はひふへほ'].map((c, i) => [c, 'ぱぴぷぺぽ'[i]]));
const I_ROW = { 'う': 'い', 'く': 'き', 'ぐ': 'ぎ', 'す': 'し', 'つ': 'ち', 'ぬ': 'に', 'ぶ': 'び', 'む': 'み', 'る': 'り' };
let BANK = null;
const RD = new Map();
/* the kanji banks whose on and kun readings forms() also uses (KANJIDIC: on in katakana, kun with the okurigana after a
   dot): pass [...B.kanji, ...B.review.kanji] */
export function useBank(kanjiLists) { BANK = new Map(); kanjiLists.forEach((k) => BANK.set(k.c, k)); RD.clear(); }
/* every form a kanji's reading takes inside a word: Speaking's readings, the bank's on and kun readings, and a kun
   reading with its okurigana left out of the spelling (踏切 ふみきり). Each form is { f, stem } (stem: a kun stem that
   okurigana completes) */
export function forms(k) {
  if (RD.has(k)) return RD.get(k);
  const out = new Map();
  const add = (f, stem) => { if (f && !out.has(f)) out.set(f, { f, stem }); };
  for (const e of speakingKanji().K.get(k) || []) {
    add(e.r, e.stem);
    if (e.stem && !(BANK && BANK.has(k))) for (const a of 'いきぎしちにびみりえけげせてねべめれ') { add(e.r + a, false); for (const b of 'かがさたなばまらわやあ') add(e.r + b + a, false); }
  }
  const b = BANK && BANK.get(k);
  if (b) {
    for (const o of b.on || []) add(kata2hira(o.replace(/-/g, '')), false);
    for (const q of b.kun || []) {
      const [stem, oku] = q.replace(/-/g, '').split('.');
      add(stem, !!oku);
      if (oku) {
        add(stem + oku, false);
        add(stem + oku.slice(0, -1), false);
        const last = oku[oku.length - 1];
        if (I_ROW[last]) add(stem + oku.slice(0, -1) + I_ROW[last], false);
      }
    }
  }
  const list = [...out.values()];
  RD.set(k, list);
  return list;
}
/* can the reading r be made from the word's characters, each kanji by one of its readings (voiced after the first
   sound, p for h, a small っ for a last く き ち つ before more), kana as written? One way of doing it
   ([[char, reading, base form]…]) or null */
export function segment(w, r) {
  const C = Array.from(w);
  const H = kata2hira(r);
  const memo = new Map();
  function go(i, j) {
    if (i === C.length) return j === H.length ? [] : null;
    const key = i + ',' + j;
    if (memo.has(key)) return memo.get(key);
    let res = null;
    const c = C[i];
    if (!isKanji(c)) {
      const h = kata2hira(c);
      if (H.startsWith(h, j)) { const rest = go(i + 1, j + h.length); if (rest) res = [[c, h, h]].concat(rest); }
      else if (c === 'ー' && j < H.length) { const rest = go(i + 1, j + 1); if (rest) res = [[c, H[j], H[j]]].concat(rest); }
    } else {
      const k = c === '々' ? C[i - 1] : c;
      const first = i === 0;
      const last = i === C.length - 1;
      const tried = new Set();
      for (const e of forms(k)) {
        const base = [e.f];
        if (!first && VOICED[e.f[0]]) base.push(VOICED[e.f[0]] + e.f.slice(1));
        if (!first && HALF[e.f[0]]) base.push(HALF[e.f[0]] + e.f.slice(1));
        const all = [];
        for (const bf of base) { all.push(bf); if (!last && bf.length > 1 && 'くきちつ'.includes(bf[bf.length - 1])) all.push(bf.slice(0, -1) + 'っ'); }
        for (const f of all) {
          if (tried.has(f) || !f || !H.startsWith(f, j)) continue;
          tried.add(f);
          const rest = go(i + 1, j + f.length);
          if (rest) { res = [[c, f, e.f]].concat(rest); break; }
        }
        if (res) break;
      }
    }
    memo.set(key, res);
    return res;
  }
  return go(0, 0);
}
/* kanji in a spelling that have no reading at all here */
export function unknownKanji(w) { return Array.from(w).filter((c) => isKanji(c) && c !== '々' && !forms(c).length); }

/* ---------- the reader's kuromoji.js ---------- */
let KURO = null;
/* a Promise of the tokenizer: kuromoji.js run in a vm context whose XMLHttpRequest reads the dictionary files (base64
   text, as the reader publishes them) from docs/reader/engine/dict */
export function kuro() {
  if (KURO) return KURO;
  const ENGINE = path.join(DOCS, 'reader/engine');
  KURO = new Promise((resolve, reject) => {
    class XHR {
      open(m, url) { this.url = url; }
      send() {
        const f = path.join(ENGINE, String(this.url).replace(/^\.?\/?/, ''));
        try { this.response = fs.readFileSync(f, 'utf8'); this.status = 200; } catch (e) { this.status = 404; this.statusText = String(e); }
        setImmediate(() => (this.status === 200 ? this.onload() : this.onerror()));
      }
    }
    const box = { XMLHttpRequest: XHR, atob: (t) => Buffer.from(t, 'base64').toString('binary'), setTimeout, setImmediate, console };
    box.window = box;
    box.self = box;
    vm.createContext(box);
    vm.runInContext(fs.readFileSync(path.join(ENGINE, 'kuromoji.js'), 'utf8'), box, { filename: 'kuromoji.js' });
    box.kuromoji.builder({ dicPath: 'dict/' }).build((err, tk) => (err ? reject(err) : resolve(tk)));
  });
  return KURO;
}
