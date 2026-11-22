// The data of 貝あわせ Shell match (yaoki-n1/project/game-kai-data.js), SPEC 3.5: the course words whose own question
// is 言い換え類義 and that make a clean pair (the underlined word and the shell that can stand in its place), and the
// never-together list (two pairs that never share a round). make(lib) returns { pairs, apart }; make-games.mjs adds
// v, bank and clips. Ported from the design inventory's 06-synonyms.js (the pairs), 06b-fit.js (does the option fit
// the underline's place) and 05-meanings.js (the meanings' content words).
//
// A pair is clean when
//   - the underline is the word itself, or the word inflected (its stem, and at most five characters more);
//   - the right option is at most 10 characters, holds no 。 or 、, is not the word or the underline, and is the right
//     option of no other 言い換え question of the course, the review or the mocks;
//   - the right option fits the underline's place: an option ending in て, で, く, に, と or ず does not stand where the
//     sentence goes on with a particle or an inflection of its own after a bare underline (【ずぼら】で → だらしなくて),
//     unless it ends in こと, or in ず before だ;
//   - its three decoys are at most 10 characters, hold no 。 or 、, and differ from the word, the underline and each
//     other.
// Two pairs are kept apart (never in one round, through the game's clash) when
//   - meaning: their words' English first senses share a content word (lower case, brackets and to/a/an/the/be/of/
//     one's/someone/something removed, words over two letters outside the inventory's stop list): 潮時 "the right
//     time" and 猶予 "extra time";
//   - holds: one's right option is, or holds, the other's word or underline (草分け = 最初に始めた人, パイオニア =
//     草分け);
//   - gloss: one's right option means, by the reader's JMdict list (its first two senses of its first two entries),
//     what the other's word means or what the other's right option means (ハードル "a hurdle, obstacle" and ネック's
//     障害): a cautious addition to the spec's two rules, since a shell of another pair's must never stand in;
//   - read: a first read by hand of the pairs the rules leave together whose shells share a kanji or a run of kana, or
//     whose options' JMdict senses meet, and a second of every pair in each other's sentence after the play-tests:
//     the pairs below, whose right shells read rightly in each other's sentence (or nearly, the form alone wrong). A
//     person reading --list adds to them (SPEC 7).
// The list keeps the bank's word order (the game's rotations are places in it).
//
// usage: node yaoki-n1/tools/games/make-kai.mjs           the counts
//        node yaoki-n1/tools/games/make-kai.mjs --list    the counts, the never-together list with each reason, the
//                                                         pairs left out and why, and every pair by unit with its decoys
//                                                         (for a person to read before a release, SPEC 7)
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX = 10;
const PUNCT = /[。、]/;
const KANA = /[぀-ヿ]/;
/* the inventory's stop list (05-meanings.js) */
const STOP = new Set(['to', 'a', 'an', 'the', 'of', 'and', 'or', 'in', 'on', 'at', 'for', 'with', 'by', 'be', 'as', 'it', 'is', 'one', 'not', 'up', 'out', 'from', 'into', 'about', 'something', 'someone', 'make', 'get', 'take', 'have', 'do', 'go', 'very', 'way', 'own', 'all', 'no', 'so', 'that', 'what', 'over', 'off']);
const firstSense = (en) => String(en || '').split(/;\s*/)[0];
const norm = (en) => String(en || '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z ]/g, ' ').replace(/\b(to|a|an|the|be|of|one's|someone|something|sth|sb)\b/g, ' ').replace(/\s+/g, ' ').trim();
const contentWords = (en) => new Set(norm(en).split(' ').filter((x) => x.length > 2 && !STOP.has(x)));
const meaningWords = (en) => contentWords(firstSense(en));
const underOf = (ja) => { const m = /【([^】]+)】/.exec(ja || ''); return m ? m[1] : null; };
/* read by hand: two words whose pairs never share a round (by the word, so a content edit keeps them; --list names a
   word no longer among the pairs) */
const READ = [
  ['検証', '裏を取る'], ['実を結ぶ', '功を奏する'], ['尻すぼみ', '寂れる'], ['根こそぎ', 'こぞって'], ['根こそぎ', 'あまねく'],
  ['こぞって', 'あまねく'], ['感無量', '胸を打つ'], ['功績', 'ライフワーク'], ['自明', '目に見えている'], ['自明', '顕著'],
  ['かさむ', '膨れ上がる'], ['膨大', '計り知れない'], ['当てこすり', '婉曲'], ['気が滅入る', 'しょんぼり'], ['糸口', 'ブレークスルー'],
  ['引けを取らない', '遜色ない'], ['やむを得ず', '心ならずも'], ['存分に', 'ゆうに'], ['定評', '誉れ'], ['うさんくさい', '眉唾'],
  ['もどかしい', '癪に障る'],
  /* a second reading after the play-tests (p-dk-1): pairs whose right shells read rightly in each other's sentence,
     or so nearly that a learner would be marked wrong for a fair reading. Speed */
  ['早急', '間髪を入れず'], ['早急', '迅速'], ['間髪を入れず', '迅速'], ['迅速', 'てきぱき'], ['間髪を入れず', 'てきぱき'],
  ['早急', 'てきぱき'],
  /* unclear, suspicious, hidden */
  ['判然としない', 'うやむや'], ['得体の知れない', 'うさんくさい'], ['得体の知れない', '眉唾'], ['揉み消す', '隠蔽'],
  /* bold, devoted, stubborn */
  ['果敢', 'いっそ'], ['寝食を忘れる', 'ひたすら'], ['寝食を忘れる', '寸暇を惜しんで'], ['ひたすら', '寸暇を惜しんで'],
  ['かたくな', 'あくまで'],
  /* by itself, little by little */
  ['無意識', 'おのずと'], ['日増しに', 'じわじわ'], ['着々と', 'じわじわ'], ['着々と', '日増しに'],
  /* far ahead */
  ['格段に', '群を抜く'],
  /* all of them */
  ['軒並み', 'あまねく'], ['軒並み', 'こぞって'], ['軒並み', '根こそぎ'], ['軒並み', '一様に'], ['軒並み', '総じて'],
  ['あまねく', '一様に'], ['あまねく', '総じて'], ['こぞって', '一様に'], ['こぞって', '総じて'], ['根こそぎ', '一様に'],
  ['根こそぎ', '総じて'], ['一様に', '総じて'],
  /* with care */
  ['入念', '几帳面'], ['入念', '抜け目ない'], ['丹念', '周到'], ['丹念', '几帳面'], ['丹念', '抜け目ない'], ['周到', '抜け目ない'],
  ['几帳面', '抜け目ない'], ['吟味する', '検証'],
  /* feelings */
  ['動揺', 'ナーバス'], ['ナーバス', '気に病む'], ['癪に障る', '鼻につく'], ['辟易する', '業を煮やす'], ['くじける', 'しょんぼり'],
  ['横柄', '威圧的'], ['威圧的', '威厳'], ['あっさり', '潔い'],
  /* again and again; holding back */
  ['再三', 'ひっきりなし'], ['再三', 'やたらに'], ['しきりに', 'ひっきりなし'], ['しきりに', 'やたらに'], ['先送り', '渋る'],
  ['渋る', '躊躇'],
  /* a third reading, at the review of those fixes: one shell reads rightly in the other's sentence (彼は知らん顔をして
     ばかりだった; 交渉は半年前から先に進めなくなった; 判定は適切だった; 苦情が何度も / 絶え間なく寄せられた; チームは張り切っている) */
  ['そっぽを向く', 'とぼける'], ['行き詰まる', '停滞'], ['妥当', '公正'], ['相次ぐ', '再三'], ['相次ぐ', 'ひっきりなし'],
  ['奮起', '意気込む'],
];
/* a word's stem as an inflected form keeps it: a verb or an adjective loses its last kana (捗る → 捗, 著しい → 著し) */
function stemOf(w) { const a = Array.from(w); return KANA.test(a[a.length - 1]) && a.length > 1 ? a.slice(0, -1).join('') : w; }
function classify(w, u) {
  if (!u) return 'no underline';
  if (u === w) return 'the word';
  const st = stemOf(w.replace(/する$/, ''));
  if (u.startsWith(st) && u.length <= w.length + 5) return 'the word inflected';
  if (u.includes(w) || u.includes(st)) return 'a phrase with the word';
  return 'another phrase';
}
/* does the right option read in the underline's place (06b-fit.js)? */
function fits(ja, right) {
  const m = /【([^】]+)】(.*)$/.exec(ja || '');
  if (!m) return false;
  const after = m[2];
  const fine = /こと$/.test(right) || (/ず$/.test(right) && /^だ/.test(after));
  return !(!fine && /[てでくにとず]$/.test(right) && /^(で|に|と|さ|し|す|な|だ|の|て)/.test(after) && !/[てでくにとず]$/.test(m[1]));
}

/* every 言い換え類義 question of the course as a pair, clean or not (with why not), and the never-together list */
export function build(lib) {
  const { B } = lib.loadBank();
  const words = lib.allWords();
  const all = words.filter((w) => w.q && w.q.type === '言い換え類義').map((w) => {
    const q = w.q;
    const u = underOf(q.ja);
    const right = q.options[q.answer - 1];
    return { src: w.key, wi: w.wi, li: w.li, unit: +/^u(\d+)/.exec(w.id)[1], w: w.w, en: w.en, u, how: classify(w.w, u), right, decoys: q.options.filter((o, i) => i !== q.answer - 1), ja: q.ja };
  });
  /* the right options of every 言い換え question the learner meets: the course's, the review's and the mocks' */
  const count = {};
  const add = (r) => { count[r] = (count[r] || 0) + 1; };
  all.forEach((p) => add(p.right));
  (B.review.items || []).filter((it) => it.type === '言い換え類義').forEach((it) => add(it.options[it.answer - 1]));
  (B.mocks || []).forEach((m) => m.sections.forEach((s) => s.items.filter((it) => it.type === '言い換え類義').forEach((it) => add(it.options[it.answer - 1]))));
  all.forEach((p) => {
    const why = [];
    if (p.how !== 'the word' && p.how !== 'the word inflected') why.push('the underline is ' + p.how);
    if (PUNCT.test(p.right) || p.right.length > MAX) why.push('the right option is a sentence or over ' + MAX + ' characters');
    if (p.right === p.w || p.right === p.u) why.push('the right option is the word itself');
    if (count[p.right] > 1) why.push('its right option is also the right option of another question');
    if (!fits(p.ja, p.right)) why.push('the right option does not fit the underline\'s place');
    const ds = p.decoys;
    if (ds.length !== 3 || ds.some((d) => !d || PUNCT.test(d) || d.length > MAX || d === p.w || d === p.u || d === p.right) || new Set(ds).size !== ds.length) why.push('a decoy is too long, a sentence, or the word');
    p.out = why;
  });
  const pairs = all.filter((p) => !p.out.length);
  /* the reader's JMdict list: the content words of a text's first two senses of its first two entries */
  const J = lib.jm();
  const glossCache = new Map();
  const gloss = (s) => {
    if (glossCache.has(s)) return glossCache.get(s);
    const es = J.byForm.get(s) || J.byReading.get(lib.kata2hira(s)) || [];
    const out = new Set();
    es.slice(0, 2).forEach((e) => (e.gloss || []).slice(0, 2).forEach((g) => meaningWords(g).forEach((x) => out.add(x))));
    glossCache.set(s, out);
    return out;
  };
  pairs.forEach((p) => { p.mean = meaningWords(p.en); p.rightGloss = gloss(p.right); });
  const holds = (x, y) => x.right === y.w || x.right === y.u || x.right.includes(y.w) || x.right.includes(y.u);
  const apart = [];
  for (let i = 0; i < pairs.length; i++) {
    for (let j = i + 1; j < pairs.length; j++) {
      const a = pairs[i];
      const b = pairs[j];
      const why = [];
      const shared = [...a.mean].filter((x) => b.mean.has(x));
      if (shared.length) why.push('meaning: ' + shared.join(', '));
      if (holds(a, b)) why.push('holds: ' + a.right + ' has ' + (a.right.includes(b.w) ? b.w : b.u));
      if (holds(b, a)) why.push('holds: ' + b.right + ' has ' + (b.right.includes(a.w) ? a.w : a.u));
      /* could b's shell stand in for a's underline, or a's for b's? */
      const g1 = [...b.rightGloss].filter((x) => a.mean.has(x) || a.rightGloss.has(x));
      const g2 = [...a.rightGloss].filter((x) => b.mean.has(x) || b.rightGloss.has(x));
      const gl = [...new Set(g1.concat(g2))];
      if (!shared.length && gl.length) why.push('gloss: ' + gl.join(', '));
      if (READ.some((r) => (r[0] === a.w && r[1] === b.w) || (r[0] === b.w && r[1] === a.w))) why.push('read: ' + a.right + ' ~ ' + b.right);
      if (why.length) apart.push({ a, b, why });
    }
  }
  const known = new Set(pairs.map((p) => p.w));
  const unread = READ.filter((r) => !known.has(r[0]) || !known.has(r[1]));
  return { all, pairs, apart, unread };
}

export async function make(lib) {
  const { pairs, apart } = build(lib);
  return { pairs: pairs.map((p) => p.src), apart: apart.map((x) => [x.a.src, x.b.src]) };
}

/* run on its own: the counts, and with --list everything a person should read */
const self = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (self) {
  const lib = await import('../games-lib.mjs');
  const { all, pairs, apart, unread } = build(lib);
  const by = (list, f) => list.reduce((o, x) => { const k = f(x); o[k] = (o[k] || 0) + 1; return o; }, {});
  /* one-word synonyms (すぐさま, 面倒で) against paraphrases of several words (やめるのによい時期), cut by kuromoji */
  const tk = await lib.kuro();
  const content = (t) => (t.pos === '名詞' && !/接尾|非自立|代名詞/.test(t.pos_detail_1)) || (t.pos === '動詞' && t.pos_detail_1 === '自立' && !/^(する|できる|なる|ある|いる)$/.test(t.basic_form)) || (t.pos === '形容詞' && t.pos_detail_1 === '自立' && t.basic_form !== 'ない') || t.pos === '副詞' || t.pos === '連体詞';
  const oneWord = pairs.filter((p) => tk.tokenize(p.right).filter(content).length <= 1).length;
  const reasons = by(apart, (x) => x.why.map((w) => w.split(':')[0]).join(' + '));
  console.log('貝あわせ Shell match: ' + all.length + ' 言い換え類義 questions of course words, ' + pairs.length + ' clean pairs (' + oneWord + ' one-word synonyms, ' + (pairs.length - oneWord) + ' paraphrases)');
  console.log('  underlines: ' + JSON.stringify(by(pairs, (p) => p.how)));
  console.log('  by unit: ' + JSON.stringify(by(pairs, (p) => 'u' + p.unit)));
  console.log('  never together: ' + apart.length + ' pairs of pairs, by ' + JSON.stringify(reasons));
  console.log('  left out: ' + (all.length - pairs.length));
  if (unread.length) console.log('  READ names words that are no longer pairs: ' + unread.map((r) => r.join(' / ')).join(', '));
  if (process.argv.includes('--list')) {
    const line = (p) => p.src + ' ' + p.w + (p.u !== p.w ? ' 【' + p.u + '】' : '') + ' = ' + p.right + ' (' + p.en + ')';
    console.log('\nNEVER TOGETHER (two pairs that never share a round; read them: no two pairs left together whose shells could stand in for each other)');
    apart.forEach((x) => console.log('  ' + line(x.a) + '\n    × ' + line(x.b) + '\n      ' + x.why.join('; ')));
    console.log('\nLEFT OUT');
    all.filter((p) => p.out.length).forEach((p) => console.log('  ' + line(p) + ': ' + p.out.join('; ')));
    console.log('\nTHE PAIRS BY UNIT (each with its own three decoys; a round shows them with the right shells of two other pairs to come)');
    for (let u = 1; u <= 8; u++) {
      const list = pairs.filter((p) => p.unit === u);
      console.log(' u' + u + ' (' + list.length + ' pairs)');
      list.forEach((p) => console.log('  ' + line(p) + ' · decoys ' + p.decoys.join(' / ')));
    }
  }
}
