// The data of 飛び石 Stepping stones (yaoki-n1/project/game-ishi-data.js, SPEC 3.3): the sentence-order questions the
// game may deal, by the names the notebook knows them by, in the bank's order:
//   n1  every N1 lesson's ★ question (g.<lesson>.s, grammar.star, which carries a hint) and its exam-style order
//       question (g.<lesson>.x2, grammar.exam[2], always the order one). The game deals them from the day after the
//       lesson is met, by unit.
//   rv  the course order questions of the earlier levels N2 and N3 (x.<course id>, review items of kind 'order'),
//       always open. Never N4 (its sentences keep the N4 paper's spaces between words), never a mock (the mocks are the
//       only timed practice there is), never a machine-cut example sentence (it may have a second right order).
// A question is kept when it was written to have exactly one order: four distinct tiles of at most 10 characters,
// with no markup in the tiles or the text around them, a star in 0..3 (the ★ slot is star + 1), and the notebook
// rebuilds it with the same tiles and star (N.item), so a double miss sent there is the question the notebook asks.
// A question that fails is left out and named on stderr with the counts; nothing else is written here.
export async function make(lib) {
  const { N, B } = lib.loadBank();
  const MARKUP = /[《》【】]|（　　）/;
  const len = (s) => Array.from(String(s)).length;
  /* '' when q is a sound order question, else why not */
  const fault = (src, q, needHint) => {
    if (!q || q.kind !== 'order') return 'not an order question';
    const t = q.tiles;
    if (!Array.isArray(t) || t.length !== 4) return 'not four tiles';
    if (t.some((x, i) => typeof x !== 'string' || !x || t.indexOf(x) !== i)) return 'tiles not distinct';
    if (t.some((x) => len(x) > 10)) return 'a tile over 10 characters';
    if (typeof q.pre !== 'string' || typeof q.post !== 'string' || !(q.pre + q.post)) return 'no sentence around the tiles';
    if ([q.pre, q.post].concat(t).some((x) => MARKUP.test(x))) return 'markup in the sentence';
    if (!Number.isInteger(q.star) || q.star < 0 || q.star > 3) return 'star out of range';
    if (needHint && !(typeof q.hint === 'string' && q.hint.trim())) return 'no hint';
    if (!(typeof q.why === 'string' && q.why.trim())) return 'no explanation';
    const nb = N.item(src);
    if (!nb || !nb.order || JSON.stringify(nb.tiles) !== JSON.stringify(t) || nb.star !== q.star) return 'the notebook asks it differently';
    if (N.order(4, src, true).every((v, k) => v === k)) return 'shown in the answer order';
    return '';
  };
  const out = { n1: [], rv: [] };
  const left = [];
  N.lessons.forEach((l) => {
    const g = l.grammar || {};
    /* the ★ question has no kind of its own (n1.js grammarQ gives it 'order'); exam[2] says its kind */
    for (const [which, q, hint] of [['s', g.star ? Object.assign({ kind: 'order' }, g.star) : null, true], ['x2', (g.exam || [])[2], false]]) {
      const src = 'g.' + l.id + '.' + which;
      const why = fault(src, q, hint);
      if (why) left.push(src + ' (' + why + ')');
      else out.n1.push(src);
    }
  });
  const levels = { N2: 0, N3: 0 };
  (B.review.items || []).forEach((it) => {
    if (!it || it.kind !== 'order' || (it.level !== 'N2' && it.level !== 'N3') || /^m\d/.test(it.id)) return;
    const why = fault(it.id, it, false);
    if (why) { left.push(it.id + ' (' + why + ')'); return; }
    out.rv.push(it.id);
    levels[it.level] += 1;
  });
  process.stderr.write('make-ishi: N1 ' + out.n1.length + ', N2 ' + levels.N2 + ', N3 ' + levels.N3 + (left.length ? '; left out ' + left.length + ': ' + left.join(', ') : '; none left out') + '\n');
  return out;
}
