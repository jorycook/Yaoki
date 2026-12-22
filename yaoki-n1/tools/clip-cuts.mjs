// Where the listening karuta (聞きかるた, game-karuta.js) cuts its clips: every course word clip w.<lesson id>.<n> and
// every quick-response clip l.<lesson id>, measured with ffmpeg's silencedetect on the MP3 file itself, written to
// yaoki-n1/content/clip-cuts.json. make-karuta.mjs reads that file (it runs no ffmpeg) and works out the cuts.
//
// How make-sound.py builds the two kinds of clip (each spoken piece is trimmed to 0.03 s before its sound and 0.08 s
// after it, and the clip starts with 0.1 s of silence and ends with 0.2 s):
//   w.<id>.<n>   the word's reading said alone, 0.6 s of silence, the example sentence. So the first silence of at least
//                450 ms after the first 50 ms is the gap between the word and its sentence (about 710 ms as trimmed):
//                [wordEnd, sentenceStart] are where it starts and ends.
//   l.<id>       the line, then each of the three replies after 1.0 s of silence and its number. A sentence's own pause
//                inside the line or a reply is shorter (up to about 1.0 s), the gaps before the replies about 1.1 s: so
//                there are exactly three silences of 1.05 s or more, and the first one ends the line:
//                [lineEnd, firstReply].
// The file: { v: 1, words: { key: [wordEnd, sentenceStart, ms] }, quick: { key: [lineEnd, firstReply, ms] } }, in
// milliseconds, ms being the clip's length in audio/clips.js when it was measured (so make-karuta.mjs can tell a clip
// made again since: it then stops until this tool has measured it again).
//
// usage: node yaoki-n1/tools/clip-cuts.mjs                  measures every clip and writes the file (about a minute)
//        node yaoki-n1/tools/clip-cuts.mjs --check          measures every clip and compares with the file:
//                                                           CLIP-CUTS PASS, or each clip that differs (exit 1)
//        node yaoki-n1/tools/clip-cuts.mjs --compare <f>    measures every clip and lists where an older table (the
//                                                           design inventory's f-word-cuts.json: { cuts, quickLines })
//                                                           differs from it
// It stops (exit 1) on a clip that is missing or has no such gap, naming it. After make-sound.py has made a clip again,
// run it, then node yaoki-n1/tools/make-games.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import * as lib from './games-lib.mjs';

const OUT = path.join(lib.CONTENT, 'clip-cuts.json');
const FFMPEG = fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : 'ffmpeg';
const args = process.argv.slice(2);
const check = args.includes('--check');
const cmpAt = args.indexOf('--compare');
const compare = cmpAt >= 0 ? args[cmpAt + 1] : null;
if (cmpAt >= 0 && !compare) { console.error('usage: node yaoki-n1/tools/clip-cuts.mjs --compare <table.json>'); process.exit(2); }

/* the silences ffmpeg finds in a file (stderr): [{ start, end, dur }] in seconds; end null for one that runs to the end */
function silences(file) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-af', 'silencedetect=noise=-40dB:d=0.3', '-f', 'null', '-'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let txt = '';
    p.stderr.setEncoding('utf8');
    p.stderr.on('data', (d) => { txt += d; });
    p.on('error', reject);
    p.on('close', (code) => {
      if (code !== 0) { reject(new Error('ffmpeg failed on ' + file + ' (exit ' + code + ')')); return; }
      const s = [];
      let cur = null;
      txt.split('\n').forEach((line) => {
        let m = /silence_start: (-?[\d.]+)/.exec(line);
        if (m) cur = { start: +m[1], end: null, dur: null };
        m = /silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/.exec(line);
        if (m && cur) { cur.end = +m[1]; cur.dur = +m[2]; s.push(cur); cur = null; }
      });
      if (cur) s.push(cur);
      resolve(s);
    });
  });
}
/* the gaps between sounds: silences that start after the clip's first 50 ms and end before it does */
const gaps = (s) => s.filter((x) => x.start >= 0.05 && x.end !== null);
const ms = (sec) => Math.round(sec * 1000);

const { N, CLIPS } = lib.loadBank();
const jobs = [];
for (const w of lib.allWords()) jobs.push({ kind: 'words', key: w.key });
for (const e of N.listenings) if (e.kind === 'quick') jobs.push({ kind: 'quick', key: e.clips[0] });
const problems = [];
const res = { words: {}, quick: {} };

async function measure(job) {
  const c = CLIPS[job.key];
  if (!c || !c.u) { problems.push(job.key + ': not in audio/clips.js'); return; }
  const file = path.join(lib.PROJECT, c.u);
  if (!fs.existsSync(file)) { problems.push(job.key + ': no file ' + path.relative(lib.ROOT, file)); return; }
  const g = gaps(await silences(file));
  if (job.kind === 'words') {
    const gap = g.find((x) => x.dur >= 0.45);
    if (!gap) { problems.push(job.key + ': no silence of 450 ms or more after the word (gaps: ' + (g.map((x) => ms(x.start) + '+' + ms(x.dur)).join(', ') || 'none') + ')'); return; }
    res.words[job.key] = [ms(gap.start), ms(gap.end), c.ms];
  } else {
    const long = g.filter((x) => x.dur >= 1.05);
    if (long.length !== 3) { problems.push(job.key + ': ' + long.length + ' silences of 1.05 s or more, not the three before the replies (at ' + (long.map((x) => ms(x.start) + '+' + ms(x.dur)).join(', ') || 'none') + ')'); return; }
    res.quick[job.key] = [ms(long[0].start), ms(long[0].end), c.ms];
  }
}

/* a few ffmpeg runs at once */
let next = 0;
const width = Math.max(1, Math.min(8, os.cpus().length));
await Promise.all(Array.from({ length: width }, async () => { while (next < jobs.length) { const j = jobs[next++]; await measure(j); } }));
if (problems.length) {
  problems.forEach((p) => console.log('CLIP-CUTS FAIL: ' + p));
  console.log('CLIP-CUTS FAIL: ' + problems.length + ' clip(s) could not be measured');
  process.exit(1);
}

/* the file: one clip a line, in the bank's order */
const order = (kind) => jobs.filter((j) => j.kind === kind).map((j) => j.key);
const block = (kind) => order(kind).map((k) => '    ' + JSON.stringify(k) + ': ' + JSON.stringify(res[kind][k])).join(',\n');
const text = '{\n  "v": 1,\n  "words": {\n' + block('words') + '\n  },\n  "quick": {\n' + block('quick') + '\n  }\n}\n';
const nW = Object.keys(res.words).length;
const nQ = Object.keys(res.quick).length;
const stats = (list) => { const a = list.slice().sort((x, y) => x - y); return a.length ? a[0] + ' / ' + a[Math.floor(a.length / 2)] + ' / ' + a[a.length - 1] : '-'; };
const summary = nW + ' word clips (gap after the word, min / median / max: ' + stats(Object.values(res.words).map((v) => v[1] - v[0])) + ' ms), ' + nQ + ' quick-response clips (line ends at ' + stats(Object.values(res.quick).map((v) => v[0])) + ' ms)';

if (compare) {
  const old = JSON.parse(fs.readFileSync(compare, 'utf8'));
  const diff = [];
  let same = 0;
  for (const [kind, part] of [['words', 'cuts'], ['quick', 'quickLines']]) {
    const was = old[part] || {};
    for (const k of order(kind)) {
      const a = was[k];
      const b = res[kind][k];
      if (!a) diff.push(k + ': not in the older table');
      else if (a[0] === b[0] && a[1] === b[1]) same += 1;
      else diff.push(k + ': ' + a[0] + ', ' + a[1] + ' then; ' + b[0] + ', ' + b[1] + ' now');
    }
    for (const k of Object.keys(was)) if (!(k in res[kind])) diff.push(k + ': in the older table only');
  }
  diff.forEach((d) => console.log('CLIP-CUTS DIFFERS: ' + d));
  console.log('CLIP-CUTS COMPARE: ' + same + ' clips measured the same as ' + path.basename(compare) + ', ' + diff.length + ' differ; ' + summary);
  process.exit(0);
}
if (check) {
  const was = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : null;
  if (was === text) { console.log('CLIP-CUTS PASS: ' + path.relative(lib.ROOT, OUT) + ' is what the clips measure now: ' + summary); process.exit(0); }
  let old = { words: {}, quick: {} };
  try { old = JSON.parse(was || '{}'); } catch (e) { old = { words: {}, quick: {} }; }
  for (const kind of ['words', 'quick']) for (const k of order(kind)) if (JSON.stringify((old[kind] || {})[k]) !== JSON.stringify(res[kind][k])) console.log('CLIP-CUTS DIFFERS: ' + k + ': ' + JSON.stringify((old[kind] || {})[k]) + ' in the file, ' + JSON.stringify(res[kind][k]) + ' now');
  console.log('CLIP-CUTS: the file is not what the clips measure now: run node yaoki-n1/tools/clip-cuts.mjs');
  process.exit(1);
}
fs.writeFileSync(OUT, text);
console.log('clip-cuts: ' + path.relative(lib.ROOT, OUT) + ': ' + summary);
