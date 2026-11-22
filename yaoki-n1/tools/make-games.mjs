// Makes the games' data files from the course bank: yaoki-n1/project/game-<id>-data.js for the five games, each by
// its generator yaoki-n1/tools/games/make-<id>.mjs (export async function make(lib) -> the game's data), with
// games-lib.mjs as lib. Every data file carries the hashes of the n1-content.js and audio/clips.js it was made from.
//
// usage: node yaoki-n1/tools/make-games.mjs            makes the five files again (after any change to n1-content.js
//                                                      or audio/clips.js, and after a generator changes)
//        node yaoki-n1/tools/make-games.mjs --check    makes them in memory and compares: MAKE-GAMES PASS, or each
//                                                      file that differs (exit 1)
//        node yaoki-n1/tools/make-games.mjs --stamp    only compares each file's bank and clips hashes with the current
//                                                      files (fast; the app build runs it and stops on a stale file)
//        node yaoki-n1/tools/make-games.mjs <id> ...   makes only those games' files
import fs from 'node:fs';
import path from 'node:path';
import * as lib from './games-lib.mjs';

const args = process.argv.slice(2);
const rel = (f) => path.relative(lib.ROOT, f);

if (args.includes('--stamp')) {
  const now = lib.hashes();
  const bad = [];
  for (const id of lib.IDS) {
    const d = lib.readData(id);
    const name = path.basename(lib.dataFile(id));
    if (!d) bad.push(name + ' is missing or unreadable');
    else {
      if (d.bank !== now.bank) bad.push(name + ' was made from another n1-content.js (' + d.bank + ', now ' + now.bank + ')');
      if (d.clips !== now.clips) bad.push(name + ' was made from another audio/clips.js (' + d.clips + ', now ' + now.clips + ')');
    }
  }
  if (bad.length) {
    bad.forEach((b) => console.log('MAKE-GAMES STALE: ' + b));
    console.log('MAKE-GAMES STALE: run node yaoki-n1/tools/make-games.mjs to make the games\' data again');
    process.exit(1);
  }
  console.log('MAKE-GAMES STAMP PASS: the games\' data were made from this n1-content.js and audio/clips.js');
  process.exit(0);
}

const check = args.includes('--check');
const only = args.filter((a) => !a.startsWith('--'));
const ids = only.length ? only : lib.IDS;
for (const id of ids) if (!lib.IDS.includes(id)) { console.error('not a game id: ' + id); process.exit(2); }
const stamp = lib.hashes();
let differ = 0;
for (const id of ids) {
  const mod = await import('./games/make-' + id + '.mjs');
  const data = await mod.make(lib);
  const text = lib.dataText(id, data, stamp);
  const file = lib.dataFile(id);
  if (check) {
    const was = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (was !== text) { differ += 1; console.log('MAKE-GAMES DIFFERS: ' + rel(file) + (was === null ? ' is missing' : ' is not what make-' + id + '.mjs makes now')); }
  } else {
    fs.writeFileSync(file, text);
    console.log('make-games: ' + rel(file) + ' (' + text.length + ' bytes)');
  }
}
if (check) {
  if (differ) { console.log('MAKE-GAMES: ' + differ + ' file(s) differ: run node yaoki-n1/tools/make-games.mjs'); process.exit(1); }
  console.log('MAKE-GAMES PASS: the games\' data files are what the generators make from this bank');
}
