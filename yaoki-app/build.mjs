// Builds the installable Yaoki web app into dist/ from the design canvas's screen files.
// usage: node build.mjs                          (NODE_PATH must reach "sharp"; the main app, N5 to N2, into dist/)
//        YK_LEVEL=N1 node build.mjs              (the N1 app, from ../yaoki-n1/project, into dist-n1/)
//
// What it does:
//   1. takes the screens the prototype plays (20 for the main app, 21 for N1: see LEVELS), plus the app's own shell and install page (src/*.dc.html),
//      and turns each into one YK.define(...) call in assets/screens.js (template text + logic class);
//   2. gathers the small style rules the screens declare into assets/screens.css (and warns when two screens declare a
//      @keyframes of the same name that moves differently: they would override each other there);
//   3. cuts the two typefaces down to the characters used (fonts.py) and draws the icons;
//   4. copies the runtime, the sound files, the page and the manifest;
//   5. writes sw.js with the exact list of files and a hash of each one's content, so the whole app is stored on the
//      phone for offline use and a new build fetches only the files that changed.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/* one app per set of screens, each with its own screens, name, icon colour and scripts; the shell around the screens
   (src/) is shared. N2 is the main app, for かな (the kana course) and N5 to N2: the learner picks the level in the app, and
   each level's course is data (course-kana.js, course-n5.js … course-n2.js, made from content/ by tools/build-course.mjs). N1 is an app of its own, with its
   course bank and plan (n1-content.js, n1.js) and its spoken clips as files (audio/).
   The few lines of the shared files that belong to one app only are marked (see forLevel below). */
const LEVELS = {
  N2: { project: '../yaoki/project', out: 'dist', name: 'Yaoki', full: 'Yaoki JLPT', tile: '#F2B43A', about: 'Prototype: the kana, then N5 to N2, planned to your exam date.', credits: '',
    /* the page's place on the website (site/site.js): the path to the site's root, and its name in the nav. The phone app's own
       address has this app at the root, with the reader and the speaking page in folders beside it: phoneRoot */
    site: { root: '../', phoneRoot: './', page: 'study' },
    screens: ['Goal', 'Main', 'Today', 'Teach', 'Compare', 'Drill', 'Exam', 'Scene', 'Reading', 'WeekTest', 'Notebook', 'Review', 'Mock', 'MockRun', 'Readiness', 'Listening', 'Write', 'Kana', 'KanaWrite', 'KanaWords', 'Extras', 'MockFull', 'Yaoki', 'GameEnd', 'GameMatch', 'GameCatch', 'GameBuild', 'GameParts'],
    /* run first: the course content, checked and turned into course-kana.js, course-n2.js, course-n5.js, course-n4.js and course-n3.js next to the screens */
    prepare: '../tools/build-course.mjs',
    /* loaded after the sound player and before the screens; words: the ones whose text the typefaces must hold.
       strokes.js and yk-write.js are the writing practice (Write, part of Scene): the strokes and the pad; kanji-parts.js
       and yk-game.js are the games (GameMatch, GameCatch, GameBuild, GameParts, with Yaoki and GameEnd as their parts) */
    scripts: ['course-n2.js', 'course-kana.js', 'course-n5.js', 'course-n4.js', 'course-n3.js', 'course.js', 'strokes.js', 'yk-write.js', 'kanji-parts.js', 'yk-game.js'],
    words: ['course-n2.js', 'course-kana.js', 'course-n5.js', 'course-n4.js', 'course-n3.js'],
    /* the clips, loaded after the app; each level's sound by unit (sound-course-kana-u01.js, sound-course-n5-u01.js …
       sound-course-n2-u12.js) is fetched by course.js when the unit is in use, and stored by the offline worker when used,
       not at install (lazy) */
    sounds: ['sound-mock.js', 'sound-lessons.js'],
    unitSound: /^sound-course-(?:n\d|kana)-(?:u\d+|m\d)\.js$/,
    lazy: /^\.\/assets\/sound-course-(?:n\d|kana)-(?:u\d+|m\d)\.js$/ },
  N1: { project: '../yaoki-n1/project', out: 'dist-n1', name: 'Yaoki N1', full: 'Yaoki JLPT N1', tile: '#2F4FD0', about: 'Prototype N1 course, planned to your exam date.', credits: 'Kanji data: KANJIDIC2 and JMdict, by the EDRDG (CC BY-SA 4.0). ',
    site: { root: '../', page: 'n1' },
    screens: ['Goal', 'Main', 'Today', 'Teach', 'Compare', 'Drill', 'Star', 'Exam', 'Scene', 'Reading', 'WeekTest', 'Notebook', 'Review', 'Mock', 'MockRun', 'Readiness', 'Listening', 'Write', 'Games', 'Round', 'Eyes'],
    /* the content bank and the plan that lays it out (tools/build-content.mjs makes n1-content.js), and the list of the spoken clips;
       strokes.js and yk-write.js are the writing practice (Write, part of Scene): the strokes and the pad.
       The games (Games, Round, Eyes): sfx.js, Yaoki Typing's effects (tools/sync-sfx.sh copies it); yk-motion.js, yk-yaoki.js and
       yk-games.js, the motion helper, Yaoki as a live drawing and the engine; then each game's data (made by
       ../yaoki-n1/tools/make-games.mjs) before its module, the engine before every module */
    scripts: ['n1-content.js', 'n1.js', 'audio/clips.js', 'strokes.js', 'yk-write.js', 'sfx.js', 'yk-motion.js', 'yk-yaoki.js', 'yk-games.js', 'game-probe.js', 'game-daruma-data.js', 'game-daruma.js', 'game-hanko-data.js', 'game-hanko.js', 'game-ishi-data.js', 'game-ishi.js', 'game-karuta-data.js', 'game-karuta.js', 'game-kai-data.js', 'game-kai.js'],
    /* never sfx.js, yk-motion.js or a data file: they show no words */
    words: ['n1-content.js', 'n1.js', 'audio/clips.js', 'yk-yaoki.js', 'yk-games.js', 'game-probe.js', 'game-daruma.js', 'game-hanko.js', 'game-ishi.js', 'game-karuta.js', 'game-kai.js'],
    /* the games' data files must have been made from this n1-content.js and audio/clips.js (make-games.mjs --stamp) */
    stamp: ['../yaoki-n1/tools/make-games.mjs', '--stamp'],
    optional: ['audio/clips.js'],
    sounds: ['sound-mock.js'],
    /* the spoken clips kept as files (1,493 of them, about 52 MB): sound.js fetches each when it is played. They are not part
       of the install: the offline worker stores each the first time it is played, and all of them in the background once
       the learner has a plan (lazy) */
    audio: 'audio',
    lazy: /^\.\/assets\/audio\/[^/]+\.mp3$/,
    licence: ['== Kanji and dictionary data ==', 'The kanji readings, meanings and example words come from KANJIDIC2 and JMdict, the property of the',
      'Electronic Dictionary Research and Development Group (EDRDG), used under the Creative Commons Attribution-ShareAlike 4.0 licence:',
      'https://www.edrdg.org/edrdg/licence.html. The selection and the wrong readings in the quizzes were made from them for this app,',
      'and the kanji data in the app (assets/n1-content.js, the kanji and review kanji lists) is available under the same licence.', ''] },
};
const LEVEL = process.env.YK_LEVEL || 'N2';
const L = LEVELS[LEVEL];
if (!L) throw new Error('YK_LEVEL must be one of ' + Object.keys(LEVELS).join(', '));
const PROJECT = path.resolve(HERE, process.env.YK_PROJECT || L.project);
const FONTS = path.resolve(HERE, process.env.YK_FONTS || '../fonts-src');
/* the website's shared look (the tokens and pieces, the header and footer script): copied into the app as site/, so the
   offline copy holds it and the typefaces cover its words */
const SITE = path.resolve(HERE, process.env.YK_SITE || '../yaoki-site');
const SRC = path.join(HERE, 'src');
const OUT = path.join(HERE, process.env.YK_OUT || L.out);
const APP_VERSION = process.env.YK_APP_VERSION || '0.1';
/* what the build is for: the phone app at its own address (the default), which a wide window shows in a phone's frame, or, with
   YK_FOR=site, a page of the desktop website, which a wide window lays out for a desktop. The screens, the course and the saved
   progress are the same in both; only whether the desktop layout may show differs */
const FOR = process.env.YK_FOR || 'phone';
if (!['phone', 'site'].includes(FOR)) throw new Error('YK_FOR must be phone or site');
/* YK_QUICK=1: a fast rebuild while working on the screens' layout. Only the screens, their styles, the desktop layouts, the page
   and the app's own scripts and styles are written, into a folder an earlier full build made (YK_OUT). No course check,
   typefaces, sound, offline worker or preview: never publish a quick build */
const QUICK = !!process.env.YK_QUICK;

const SCREENS = L.screens;
const OWN = ['Shell', 'Install'];
const has = (f) => fs.existsSync(path.join(PROJECT, f));
const SCRIPTS = L.scripts.filter((f) => !(L.optional || []).includes(f) || has(f));
const WORDS = L.words.filter((f) => SCRIPTS.includes(f));
const SOUNDS = ['sound.js', ...L.sounds];
const UNIT_SOUND = L.unitSound ? fs.readdirSync(PROJECT).filter((f) => L.unitSound.test(f)).sort() : [];

/* The shared files (src/) are written for both apps. Lines that belong to one app only sit between marks of the file's
   own comment kind, each mark alone on its line:  <!-- #if N1 --> … <!-- #else --> … <!-- #end -->  in a page or a
   template, and  /* #if N1 *\/ … /* #else *\/ … /* #end *\/  in a script ("#if !N1" is the other way round). The marks and
   the other app's lines are left out of the build. Then the marks %APP_NAME% and the like are filled in. */
function forLevel(text, file) {
  const out = [];
  let open = false;
  let keep = true;
  for (const line of text.split('\n')) {
    const m = /^\s*(?:<!--|\/\*)\s*#(if\s+(!?)(\w+)|else|end)\s*(?:-->|\*\/)\s*$/.exec(line);
    if (!m) { if (keep) out.push(line); continue; }
    if (m[3]) {
      if (open) throw new Error(file + ': #if inside #if');
      if (!LEVELS[m[3]]) throw new Error(file + ': #if names no app: ' + m[3]);
      open = true;
      keep = (m[3] === LEVEL) !== (m[2] === '!');
    } else if (m[1] === 'else') {
      if (!open) throw new Error(file + ': #else without #if');
      keep = !keep;
    } else {
      if (!open) throw new Error(file + ': #end without #if');
      open = false;
      keep = true;
    }
  }
  if (open) throw new Error(file + ': #if without #end');
  return out.join('\n');
}
const tags = (dir, list, attr) => list.map((f) => `\n<script ${attr}src="${dir}${f}"></script>`).join('');
const fill = (text, file) => forLevel(text, file)
  .replace(/%CREDITS%/g, L.credits || '').replace(/%EXTRA_SCRIPTS%/g, tags('./assets/', SCRIPTS, '')).replace(/%ASYNC_SCRIPTS%/g, tags('./assets/', L.sounds, 'async '))
  .replace(/%APP_ABOUT%/g, L.about).replace(/%APP_FULL_NAME%/g, L.full).replace(/%APP_NAME%/g, L.name).replace(/%TILE%/g, L.tile)
  .replace(/%YK_FOR%/g, FOR).replace(/%SITE_ROOT%/g, (FOR === 'phone' && L.site.phoneRoot) || L.site.root).replace(/%SITE_PAGE%/g, L.site.page);
/* the app's own text files as this app has them, for the typefaces to read (in a folder of their own, removed after the build) */
const TEXT = fs.mkdtempSync(path.join(os.tmpdir(), 'yk-text-'));
process.on('exit', () => fs.rmSync(TEXT, { recursive: true, force: true }));
const ownText = (file) => { const to = path.join(TEXT, path.basename(file)); fs.writeFileSync(to, fill(fs.readFileSync(file, 'utf8'), file)); return to; };

const read = (f) => fs.readFileSync(f, 'utf8');
const write = (rel, data) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
const copy = (from, rel) => write(rel, fs.readFileSync(from));

/* The screens are drawn at 390 by 844, a phone's size, with that size written on each screen's root (and on the overlays
   over it). In the app the root is made fluid: on a phone the stage is exactly 390 by 844, so 100% draws the same thing; on the
   website the stage is the desktop pane (see app.css, yk-desk), as wide as the column and as tall as the window. The empty
   zones for the phone's status bar (50 px at the top) and home indicator (34 px at the bottom, 30 under the tab bar) become
   variables the desktop sets to nothing. The root also gets data-yk="<screen>", a hook for a screen's desktop rules. The
   canvas's files keep their literal sizes: this is done on the way into the build only. */
function fluid(template, name) {
  let t = template.replace(/width: 390px; height: (844px|100%)/g, 'width: 100%; height: 100%');
  t = t.replace(/padding-top: 50px/g, 'padding-top: var(--yk-top, 50px)');
  t = t.replace(/padding: 50px (\d+px) 34px/g, 'padding: var(--yk-top, 50px) $1 var(--yk-bottom, 34px)');
  t = t.replace(/padding: 6px 8px 30px/g, 'padding: 6px 8px var(--yk-nav-bottom, 30px)');
  /* a footer's own 34 px for the home indicator (the root's was handled above) */
  t = t.replace(/padding: (\d+px|0) (\d+px) 34px/g, 'padding: $1 $2 var(--yk-bottom, 34px)');
  /* the status-bar zone written on an inner part (the mock's dark band: padding: 50px 16px 10px) */
  t = t.replace(/padding: 50px (\d+px) (\d+px)/g, 'padding: var(--yk-top, 50px) $1 $2');
  return t.replace(/<div ([^>]*?)style="([^"]*?)width: 100%; height: 100%/, `<div data-yk="${name}" $1style="$2width: 100%; height: 100%`);
}

/* one screen file -> its template, the style rules in its <helmet>, and its logic script */
function parts(file, name) {
  const text = fill(read(file), file);
  const body = text.match(/<x-dc>([\s\S]*?)<\/x-dc>/);
  const logic = text.match(/<script type="text\/x-dc" data-dc-script[^>]*>([\s\S]*?)<\/script>/);
  if (!body || !logic) throw new Error(file + ': not a screen file');
  const helmet = body[1].match(/<helmet>([\s\S]*?)<\/helmet>/);
  const rules = [];
  if (helmet) {
    for (const m of helmet[1].matchAll(/<style>([\s\S]*?)<\/style>/g)) {
      for (const line of m[1].split('\n').map((l) => l.trim()).filter(Boolean)) {
        /* the screens write one whole rule per line; anything else would be cut apart here, so stop instead */
        if (!line.endsWith('}') || (line.match(/\{/g) || []).length !== (line.match(/\}/g) || []).length) throw new Error(file + ': a helmet style rule must sit on one line: ' + line.slice(0, 60));
        rules.push(line);
      }
    }
    const other = helmet[1].replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/g, '').trim();
    if (other) throw new Error(file + ': the build does not know what to do with this in the helmet: ' + other.slice(0, 80));
  }
  if (/<\/script/i.test(logic[1])) throw new Error(file + ': logic contains a closing script tag');
  return { template: fluid(body[1].replace(/<helmet>[\s\S]*?<\/helmet>/, '').trim(), name), rules, logic: logic[1].trim() };
}

/* 0: what the app's scripts are made from (the main app: the course content, checked and turned into course-n2.js,
      course-n5.js, course-n4.js and course-n3.js next to the screens) */
if (QUICK) {
  if (!fs.existsSync(path.join(OUT, 'assets', 'preact.min.js'))) throw new Error('YK_QUICK needs a full build in ' + OUT + ' first');
} else {
  if (L.prepare) execFileSync('node', [path.join(HERE, L.prepare)], { stdio: 'inherit' });
  /* every kanji the learner is asked to write has its strokes (strokes.js; tools/make-strokes.py makes them) */
  execFileSync('python3', [path.join(HERE, '../tools/make-strokes.py'), '--check'], { stdio: 'inherit' });
  /* the games' data files were made from the bank and clips the app ships (a stale one stops the build: make-games.mjs) */
if (L.stamp) execFileSync('node', [path.join(HERE, L.stamp[0]), ...L.stamp.slice(1)], { stdio: 'inherit' });
/* the kanji parts puzzle has the two parts of each kanji it can ask for (kanji-parts.js; tools/make-parts.py makes it) */
  if (LEVEL !== 'N1') execFileSync('python3', [path.join(HERE, '../tools/make-parts.py'), '--check'], { stdio: 'inherit' });
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, 'assets'), { recursive: true });
}

/* 1 and 2: screens.js and screens.css */
const rules = new Set();
const defs = [];
const textSources = [];
/* screens.css is one sheet for every screen, so two screens that name a @keyframes alike but move differently would
   override each other there (the later wins), while each runs as written on the canvas: say so, and build on */
const keyframes = new Map();
const sameRule = (r) => r.replace(/\s+/g, '');
for (const name of [...SCREENS, ...OWN]) {
  const file = path.join(OWN.includes(name) ? SRC : PROJECT, name + '.dc.html');
  const p = parts(file, name);
  p.rules.forEach((r) => rules.add(r));
  for (const r of p.rules) {
    const k = /^@keyframes\s+([\w-]+)\s*\{/.exec(r);
    if (!k) continue;
    const had = keyframes.get(k[1]);
    if (!had) keyframes.set(k[1], { rule: r, file: name });
    else if (sameRule(had.rule) !== sameRule(r)) console.warn(`WARNING: @keyframes ${k[1]} is declared differently in ${had.file}.dc.html and ${name}.dc.html; screens.css keeps both and the later one wins in the app. Give one of them a name of its own, or copy the other exactly.`);
  }
  textSources.push(OWN.includes(name) ? ownText(file) : file);
  defs.push(`YK.define(${JSON.stringify(name)}, ${JSON.stringify(p.template)}, function (DCLogic) {\n${p.logic}\n;return (typeof Component !== "undefined" && Component) || undefined;\n});`);
}
write('assets/screens.js', `/* Generated by build.mjs from the design canvas's screen files and src/*.dc.html. Do not edit: change the screen file and rebuild. */\n(function () {\nvar YK = window.YK;\n${defs.join('\n')}\n})();\n`);
/* hover colours only where there is a pointer that hovers: after a tap, a phone would leave the link tinted */
const css = [...rules].map((r) => r.replace(/(a:hover\{[^}]*\})/g, '@media (hover:hover){$1}'));
write('assets/screens.css', `/* Generated by build.mjs: the style rules the screens declare. */\n${css.join('\n')}\n`);
/* the desktop layouts (html.yk-desk, see app.css): src/desk/*.css into assets/desk.css, the shared rules (files whose name starts
   with _) first, then each screen's own file */
const DESK = path.join(SRC, 'desk');
const deskFiles = fs.existsSync(DESK) ? fs.readdirSync(DESK).filter((f) => f.endsWith('.css')).sort((a, b) => (a.startsWith('_') ? 0 : 1) - (b.startsWith('_') ? 0 : 1) || a.localeCompare(b)) : [];
/* a screen with no layout of its own here (one the app gains before it has one) is drawn as the phone draws it: 390 px wide and
   at most the phone's height, in the middle of the pane, with the page scrolling when the window is shorter than the phone's
   760 px of content, so nothing of it is out of reach. A screen's layout is the file named after it: a file here that names a
   screen with no file of its own would lose to this rule without a sign, so the build stops on it */
const laidOut = deskFiles.filter((f) => !f.startsWith('_')).map((f) => f.replace(/\.css$/, ''));
for (const f of deskFiles)
  for (const [, n] of read(path.join(DESK, f)).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\[data-yk="([A-Za-z0-9]+)"\]/g))
    if (!laidOut.includes(n)) throw new Error(`src/desk/${f} names ${n}, which has no layout file of its own (src/desk/${n}.css): give it one`);
const unlaidList = `:where(${laidOut.map((n) => `:not([data-yk="${n}"])`).join('')})`;
const unlaid = `/* ---------- generated: the screens with no file here ---------- */\n@container yk (min-width: 880px) {\n  html.yk-desk .yk-screen > .sc-host > [data-yk]${unlaidList} { max-width: 390px; max-height: 844px; }\n}\nhtml.yk-desk #yk-view:has(> #yk-stage .yk-screen > .sc-host > [data-yk]${unlaidList}) { min-height: 792px; }`;
write('assets/desk.css', '/* Generated by build.mjs from src/desk/*.css: the screens laid out for a desktop. Do not edit: change src/desk and rebuild. */\n' + deskFiles.map((f) => `/* ---------- ${f} ---------- */\n` + read(path.join(DESK, f)).trim()).join('\n\n') + '\n\n' + unlaid + '\n');
if (QUICK) {
  for (const f of ['yk-runtime.js', 'app.css']) copy(path.join(SRC, f), 'assets/' + f);
  write('assets/yk-app.js', fill(read(path.join(SRC, 'yk-app.js')), 'yk-app.js'));
  for (const f of fs.readdirSync(SITE).filter((f) => /\.(css|js)$/.test(f))) copy(path.join(SITE, f), 'site/' + f);
  write('index.html', fill(read(path.join(SRC, 'index.html')), 'index.html'));
  console.log(`quick build ${LEVEL}: screens, styles, desktop layouts, page and app scripts written to ${path.relative(HERE, OUT)}`);
  process.exit(0);
}

/* 3: typefaces and icons */
/* every file that puts words on the screen: the screens, the app's own code, and the page (its sideways note) */
const fontLog = execFileSync('python3', [path.join(HERE, 'fonts.py'), FONTS, path.join(OUT, 'assets'), ...textSources, ...WORDS.map((f) => path.join(PROJECT, f)), ownText(path.join(SRC, 'yk-app.js')), ownText(path.join(SRC, 'index.html')), path.join(SITE, 'site.js'), ...deskFiles.map((f) => path.join(DESK, f))], { encoding: 'utf8' });
process.stdout.write(fontLog);

const DARUMA = (shadow) => `
  ${shadow ? '<path d="M50 6c26 0 40 20 40 46 0 24-16 42-40 42S10 76 10 52C10 26 24 6 50 6z" fill="#1B2440" transform="translate(3.5 4.5)"/>' : ''}
  <path d="M50 6c26 0 40 20 40 46 0 24-16 42-40 42S10 76 10 52C10 26 24 6 50 6z" fill="#E2452B" stroke="#1B2440" stroke-width="2.6"/>
  <ellipse cx="50" cy="42" rx="27" ry="23" fill="#FFF6EA" stroke="#1B2440" stroke-width="2"/>
  <circle cx="39" cy="42" r="8" fill="#fff" stroke="#1B2440" stroke-width="2.5"/>
  <circle cx="61" cy="42" r="8" fill="#fff" stroke="#1B2440" stroke-width="2.5"/>
  <circle cx="61" cy="42" r="4.2" fill="#1B2440"/>
  <path d="M28 30c6-5 14-5 19 0M53 30c5-5 13-5 19 0" stroke="#1B2440" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M44 55c4 3 8 3 12 0" stroke="#1B2440" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  <path d="M38 74h24M42 82h16" stroke="#F2B43A" stroke-width="3.5" stroke-linecap="round"/>`;
const icon = (size, share) => {
  const d = size * share;
  const k = d / 100;
  const x = (size - d) / 2 - 1.5 * k;
  const y = (size - d) / 2 - 1.5 * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="${L.tile}"/><g transform="translate(${x} ${y}) scale(${k})">${DARUMA(true)}</g></svg>`;
};
const require = createRequire(import.meta.url);
const sharp = require('sharp');
const png = async (rel, size, share) => write(rel, await sharp(Buffer.from(icon(1024, share))).resize(size, size).png({ compressionLevel: 9 }).toBuffer());
await png('icons/apple-touch-icon.png', 180, 0.7);
await png('icons/icon-192.png', 192, 0.7);
await png('icons/icon-512.png', 512, 0.7);
await png('icons/icon-512-maskable.png', 512, 0.56);
await png('icons/favicon-32.png', 32, 0.82);

/* 4: runtime, sound, page, manifest, licences */
const preactDir = path.join(HERE, 'node_modules/preact');
copy(path.join(preactDir, 'dist/preact.min.js'), 'assets/preact.min.js');
for (const f of ['yk-runtime.js', 'app.css']) copy(path.join(SRC, f), 'assets/' + f);
write('assets/yk-app.js', fill(read(path.join(SRC, 'yk-app.js')), 'yk-app.js'));
for (const f of [...SOUNDS, ...UNIT_SOUND, ...SCRIPTS]) copy(path.join(PROJECT, f), 'assets/' + f);
/* the spoken clips kept as files (an app with many of them): audio/clips.js names them, sound.js fetches each when it is played */
if (L.audio && has(L.audio)) for (const f of fs.readdirSync(path.join(PROJECT, L.audio)).filter((f) => /\.mp3$/.test(f))) copy(path.join(PROJECT, L.audio, f), 'assets/' + L.audio + '/' + f);
for (const f of fs.readdirSync(SITE).filter((f) => /\.(css|js)$/.test(f))) copy(path.join(SITE, f), 'site/' + f);
write('index.html', fill(read(path.join(SRC, 'index.html')), 'index.html'));
write('manifest.webmanifest', fill(read(path.join(SRC, 'manifest.webmanifest')), 'manifest.webmanifest'));
/* the typeface's licence comes with Windows line ends, which git stores as plain ones: the worker's checksum (sw.js) is of the file as it is served */
const ofl = read(path.join(FONTS, 'kleeone/OFL.txt')).replace(/\r/g, '').split('\n').slice(1).join('\n').trim();
write('licenses.txt', [
  'Yaoki app: third-party licences',
  '',
  '== Preact ' + JSON.parse(read(path.join(preactDir, 'package.json'))).version + ' (MIT) ==',
  read(path.join(preactDir, 'LICENSE')).trim(),
  '',
  '== Typefaces (SIL Open Font License 1.1) ==',
  'Klee One: Copyright 2020 The Klee Project Authors (https://github.com/fontworks-fonts/Klee)',
  'M PLUS Rounded 1c: Copyright 2016 The Rounded M+ Project Authors.',
  'Both are included as subsets holding only the characters this app shows.',
  '',
  ofl,
  '',
  '== Voices ==',
  'The spoken clips are synthetic placeholders made with Kokoro-82M (Apache-2.0).',
  'The narrator\'s and the man\'s voices (jf_gongitsune, jm_kumo) were built from Koniwa recordings (CC BY 3.0).',
  'Voice list and credits: https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md',
  '',
  '== ' + (LEVEL === 'N1' ? 'Stroke order and look-alike kanji' : 'Stroke order') + ' (KanjiVG, CC BY-SA 3.0) ==',
  'The strokes of the kanji in the writing practice come from KanjiVG (https://kanjivg.tagaini.net), Copyright (C) 2009-2024',
  'Ulrich Apel and the KanjiVG contributors, used under the Creative Commons Attribution-Share Alike 3.0 licence:',
  'https://creativecommons.org/licenses/by-sa/3.0/. The app keeps the strokes of the kanji it asks for (assets/strokes.js),',
  ...(LEVEL === 'N1' ? ['with their numbers rounded; that data is available under the same licence.']
    : ['with their numbers rounded, and the two parts KanjiVG groups each into, for the kanji puzzle (assets/kanji-parts.js);', 'that data is available under the same licence.']),
  /* N1 only: yaoki-n1/tools/make-kanji.py groups kanji a learner may take for one another by KanjiVG's components */
  ...(LEVEL === 'N1' ? ['KanjiVG\'s component data (the part of a kanji that gives its sound) also gave the groups of look-alike kanji',
    'that some of the wrong readings in the kanji questions are made from; the kanji data in the app (assets/n1-content.js,',
    'the kanji and review kanji lists) is available under this licence as well.'] : []),
  '',
  '== Stroke matching (adapted from Hanzi Writer, MIT) ==',
  'How a drawn stroke is judged follows Hanzi Writer (https://github.com/chanind/hanzi-writer):',
  'Copyright (c) 2014 David Chanin. Permission is hereby granted, free of charge, to any person obtaining a copy of this software',
  'and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation',
  'the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons',
  'to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission',
  'notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT',
  'WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A',
  'PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR',
  'OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE',
  'OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
  '',
  '== Trademarks and content ==',
  'JLPT (Japanese-Language Proficiency Test) is a trademark of the Japan Foundation and Japan Educational Exchanges and Services.',
  'This app is not connected with, endorsed by or affiliated with them, and holds no official test material. Its lessons,',
  'questions, passages and listening scripts were written for the app and follow the format of the test only.',
  '',
  ...(L.licence || []),
].join('\n'));

/* 5: version stamp and the offline worker */
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
const day = process.env.YK_BUILD_DATE || new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const hash = crypto.createHash('sha256');
hash.update(APP_VERSION + '|' + day);
for (const f of walk(OUT).sort()) { hash.update(path.relative(OUT, f)); hash.update(fs.readFileSync(f)); }
const digest = hash.digest('hex').slice(0, 10);
write('assets/build.js', `/* Generated by build.mjs. */\nwindow.__ykBuild = ${JSON.stringify(`${L.name} prototype ${APP_VERSION} · ${day} · ${digest.slice(0, 6)}`)};\n`);
const files = walk(OUT).map((f) => './' + path.relative(OUT, f).split(path.sep).join('/')).filter((f) => f !== './sw.js').sort();
/* each file's hash of its content (the first ten hex digits of its SHA-256): a new build keeps the files that did not
   change instead of fetching them again, and a first visit keeps the copies the page has just loaded (sw.js) */
const sum = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(OUT, f))).digest('hex').slice(0, 10);
/* the sound that is stored when used, not at install (sw.js, and "lazy" in LEVELS) */
const isLazy = (f) => !!L.lazy && L.lazy.test(f);
const lazy = {};
files.filter(isLazy).forEach((f) => { lazy[f] = sum(f); });
/* the files stored at install; './' is the app's page at its folder's address, index.html */
const installed = ['./', ...files.filter((f) => !isLazy(f))];
const sums = {};
installed.forEach((f) => { sums[f] = sum(f === './' ? './index.html' : f); });
write('sw.js', fill(read(path.join(SRC, 'sw.js')), 'sw.js').replace('__VERSION__', digest).replace('__FILES__', JSON.stringify(installed, null, 1)).replace('__SUMS__', JSON.stringify(sums, null, 1)).replace('__LAZY__', JSON.stringify(lazy, null, 1)));
/* GitHub Pages: serve the files as they are */
write('.nojekyll', '');

/* 6: the same app as a page inside Claude (a private preview): one page file plus its scripts.
      There the host supplies the page skeleton, typefaces come from Google Fonts and Preact from a CDN,
      and nothing can be installed or kept for offline use. */
const PREVIEW = OUT + '-preview';
fs.rmSync(PREVIEW, { recursive: true, force: true });
fs.mkdirSync(path.join(PREVIEW, 'assets'), { recursive: true });
const preactVersion = JSON.parse(read(path.join(preactDir, 'package.json'))).version;
const stamp = `${L.name} prototype ${APP_VERSION} · ${day} · ${digest.slice(0, 6)} · preview`;
for (const f of ['yk-runtime.js', ...SOUNDS, ...UNIT_SOUND, ...SCRIPTS, 'screens.js', 'yk-app.js']) { fs.mkdirSync(path.dirname(path.join(PREVIEW, 'assets', f)), { recursive: true }); fs.copyFileSync(path.join(OUT, 'assets', f), path.join(PREVIEW, 'assets', f)); }
if (L.audio && fs.existsSync(path.join(OUT, 'assets', L.audio))) fs.cpSync(path.join(OUT, 'assets', L.audio), path.join(PREVIEW, 'assets', L.audio), { recursive: true });
fs.writeFileSync(path.join(PREVIEW, 'yaoki-app.html'), `<title>${L.name} App</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@500;700;800&family=Klee+One:wght@400;600&display=swap">
<style>
${read(path.join(SRC, 'app.css')).trim()}
${read(path.join(OUT, 'assets/screens.css')).trim()}
</style>
<div id="yk-view"><div id="yk-stage"></div></div>
<div id="yk-sideways" role="status"><div lang="ja">縦向きでお使いください</div><div>Turn the phone upright</div></div>
<script src="https://cdn.jsdelivr.net/npm/preact@${preactVersion}/dist/preact.min.js"></script>
<script>window.__ykHost = 'artifact'; window.__ykBuild = ${JSON.stringify(stamp)};</script>
<script src="assets/yk-runtime.js"></script>
<script src="assets/sound.js"></script>${tags('assets/', SCRIPTS, '')}
<script src="assets/screens.js"></script>
<script src="assets/yk-app.js"></script>${tags('assets/', L.sounds, 'async ')}
`);

const size = walk(OUT).reduce((n, f) => n + fs.statSync(f).size, 0);
console.log(`built ${LEVEL}: ${walk(OUT).length} files, ${(size / 1024 / 1024).toFixed(2)} MB, version ${digest}`);
