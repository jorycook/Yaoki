// The data of はんこ Stamp the gap (yaoki-n1/project/game-hanko-data.js; SPEC 3.2): which of the course's questions the
// game may ask, by the notebook's name for each (src), in the bank's order. make(lib) returns { gap, ctx, use };
// make-games.mjs adds v, bank and clips. The game reads every text from the bank itself (game-hanko.js), so the data
// file holds names only (ASCII) and never reaches the typefaces.
//
//   gap  the sentences with a gap that a grammar form fills (問題5 文法形式の判断): each lesson's three drills
//        (g.<id>.d0-2), its two exam-style form questions (g.<id>.x0-1, the exam's kind 'form'), its compare page's quick
//        check (g.<id>.c: a name of the game's own, the notebook has no such question), then the N2 review patterns'
//        questions (x.n2.<i>) and the N2 and N3 courses' 文の文法1 sentences (x.<course id>)
//   ctx  the course words whose own question is 文脈規定 (w.<id>.<n>, 問題2)
//   use  the course words whose own question is 用法 (w.<id>.<n>, 問題4: four sentences, one uses the word rightly)
//
// The rules (SPEC 3.2): exactly one （　　） in the sentence (u6l5's two-blank questions are out); the options distinct;
// each option at most 10 characters (gap, ctx) or 30 (use, a whole sentence); the sentence at most 40 characters
// after N.plain, its （　　） counted (the room the paper card has: three lines of 20 px Klee One); the answer one of
// the options; review items only of level N2 or N3 (the N4 course keeps the paper's spaces between words) and of type
// 文の文法1 with kind sentence; no mock question. game-hanko.js's selfCheck proves the same rules on the running bank.
//
// usage: node yaoki-n1/tools/make-games.mjs hanko     writes the data file
//        node yaoki-n1/tools/games/make-hanko.mjs     prints what each source gives and what each rule leaves out
import { fileURLToPath } from 'node:url';

export const GAP = '（　　）';
export const LIMITS = { sentence: 40, option: 10, usage: 30 };
const len = (s) => Array.from(String(s)).length;

/* every question of the course the game could ask, before the rules: { src, list: gap|ctx|use, from, ja, options,
   answer } in the bank's order */
export function candidates(lib) {
  const { N, B } = lib.loadBank();
  const out = [];
  B.lessons.forEach((l) => {
    const g = l.grammar;
    g.drills.forEach((d, n) => out.push({ src: 'g.' + l.id + '.d' + n, list: 'gap', from: 'drill', ja: d.ja, options: d.options, answer: d.answer }));
    g.exam.forEach((e, n) => { if (e.kind === 'form') out.push({ src: 'g.' + l.id + '.x' + n, list: 'gap', from: 'exam', ja: e.ja, options: e.options, answer: e.answer }); });
    const c = g.compare && g.compare.check;
    if (c) out.push({ src: 'g.' + l.id + '.c', list: 'gap', from: 'compare', ja: c.ja, options: c.options, answer: c.answer });
  });
  (B.review.n2 || []).forEach((p, i) => out.push({ src: 'x.n2.' + i, list: 'gap', from: 'n2', ja: p.q.ja, options: p.q.options, answer: p.q.answer }));
  (B.review.items || []).forEach((it) => {
    if (it.type !== '文の文法1') return;
    out.push({ src: it.id, list: 'gap', from: it.level, ja: it.ja, options: it.options, answer: it.answer, kind: it.kind });
  });
  lib.allWords().forEach((w) => {
    const q = w.q || {};
    if (q.type === '文脈規定') out.push({ src: w.key, list: 'ctx', from: 'word', ja: q.ja, options: q.options, answer: q.answer });
    else if (q.type === '用法') out.push({ src: w.key, list: 'use', from: 'word', ja: '', options: q.options, answer: q.answer });
  });
  return { N, out };
}

/* why a question is left out ('' when it is in) */
export function refuse(N, q) {
  if (/^m\d/.test(q.src)) return 'a mock question';
  if (/^N\d$/.test(q.from) && q.from !== 'N2' && q.from !== 'N3') return 'an ' + q.from + ' item';
  if (q.kind && q.kind !== 'sentence') return 'not a sentence';
  const opts = (q.options || []).map((o) => N.plain(o));
  if (opts.length < 3 || opts.some((o) => !o)) return 'too few options';
  if (new Set(opts).size !== opts.length) return 'two options alike';
  if (!(q.answer >= 1 && q.answer <= opts.length)) return 'no answer among the options';
  if (q.list === 'use') return Math.max(...opts.map(len)) > LIMITS.usage ? 'a sentence over ' + LIMITS.usage : '';
  const s = N.plain(q.ja);
  const gaps = s.split(GAP).length - 1;
  if (gaps !== 1) return gaps + ' gaps';
  if (Math.max(...opts.map(len)) > LIMITS.option) return 'an option over ' + LIMITS.option;
  if (len(s) > LIMITS.sentence) return 'a sentence over ' + LIMITS.sentence;
  return '';
}

export async function make(lib) {
  const { N, out } = candidates(lib);
  const data = { gap: [], ctx: [], use: [] };
  out.forEach((q) => { if (!refuse(N, q)) data[q.list].push(q.src); });
  return data;
}

/* run on its own: the counts by source, and what each rule left out */
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const lib = await import('../games-lib.mjs');
  const { N, out } = candidates(lib);
  const kept = {};
  const left = {};
  out.forEach((q) => {
    const k = q.list + ' ' + q.from;
    const why = refuse(N, q);
    if (!why) kept[k] = (kept[k] || 0) + 1;
    else left[k + ': ' + why] = (left[k + ': ' + why] || 0) + 1;
  });
  console.log('kept: ' + JSON.stringify(kept));
  console.log('left out: ' + JSON.stringify(left));
  const d = await make(lib);
  console.log('make-hanko: gap ' + d.gap.length + ', ctx ' + d.ctx.length + ', use ' + d.use.length);
}
