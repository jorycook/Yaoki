// The data of 聞きかるた Listening karuta (yaoki-n1/project/game-karuta-data.js, SPEC 3.4), made through make-games.mjs:
//   cut:   { 'w.<id>.<n>': [cut, sentenceFrom] }   every course word clip: where the word alone ends (the middle of the
//          gap between the word and its example sentence, so 340 to 385 ms of silence on either side of the cut) and
//          where the sentence is played from (80 ms before it starts), in ms
//   quick: { 'l.<id>': cut }                       every quick-response clip: the middle of the gap between the line and
//          the first numbered reply, in ms
//   apart: [[key, key]]                            course words read the same (katakana read as hiragana): never on one
//          mat, as a listener cannot tell them apart (再三 and 採算)
// It reads yaoki-n1/content/clip-cuts.json, which yaoki-n1/tools/clip-cuts.mjs measures with ffmpeg (nothing here runs
// ffmpeg), and stops when a clip is missing from it or its length in audio/clips.js is not the one it was measured at:
// a clip made again by make-sound.py must be measured again (node yaoki-n1/tools/clip-cuts.mjs).
export async function make(lib) {
  const { N, CLIPS } = lib.loadBank();
  const table = lib.readJSON('clip-cuts.json');
  const bad = [];
  const words = lib.allWords();
  const cut = {};
  for (const w of words) {
    const m = (table.words || {})[w.key];
    const c = CLIPS[w.key];
    if (!c) { bad.push(w.key + ' is not in audio/clips.js'); continue; }
    if (!m) { bad.push(w.key + ' is not in clip-cuts.json'); continue; }
    if (m[2] !== c.ms) { bad.push(w.key + ' was measured at ' + m[2] + ' ms and is ' + c.ms + ' ms now (made again)'); continue; }
    const at = Math.round((m[0] + m[1]) / 2);
    const from = m[1] - 80;
    if (!(m[0] > 0 && m[0] < m[1] && at < from && m[1] < c.ms)) { bad.push(w.key + ' has an odd gap: ' + JSON.stringify(m)); continue; }
    cut[w.key] = [at, from];
  }
  const quick = {};
  for (const e of N.listenings) {
    if (e.kind !== 'quick') continue;
    const key = e.clips[0];
    const m = (table.quick || {})[key];
    const c = CLIPS[key];
    if (!c) { bad.push(key + ' is not in audio/clips.js'); continue; }
    if (!m) { bad.push(key + ' is not in clip-cuts.json'); continue; }
    if (m[2] !== c.ms) { bad.push(key + ' was measured at ' + m[2] + ' ms and is ' + c.ms + ' ms now (made again)'); continue; }
    if (!(m[0] > 0 && m[0] < m[1] && m[1] < c.ms)) { bad.push(key + ' has an odd gap: ' + JSON.stringify(m)); continue; }
    quick[key] = Math.round((m[0] + m[1]) / 2);
  }
  if (bad.length) throw new Error('make-karuta: ' + bad.length + ' clip(s): ' + bad.slice(0, 8).join('; ') + (bad.length > 8 ? '; …' : '') + '. Run node yaoki-n1/tools/clip-cuts.mjs, then make-games.mjs again');
  /* words read the same: every pair of them */
  const byReading = new Map();
  for (const w of words) {
    const r = lib.kata2hira(w.r);
    if (!byReading.has(r)) byReading.set(r, []);
    byReading.get(r).push(w.key);
  }
  const apart = [];
  for (const keys of byReading.values()) for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) apart.push([keys[i], keys[j]]);
  return { cut, quick, apart };
}
