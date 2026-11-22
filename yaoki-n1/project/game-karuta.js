/* Yaoki N1: 聞きかるた Listening karuta, a stub until WP4 builds the game (SPEC 3). It registers the game with its real id, names,
 * skill and board height, and ready: false, so the hub lists it as 準備中 · Coming soon and Round shows the same if it
 * is opened. WP4 replaces this file with the game module (the contract is in yk-games.js). */
(function () {
  'use strict';
  if (!window.ykGames) return;
  window.ykGames.register({
    id: 'karuta', ja: '聞きかるた', en: 'Listening karuta', skill: { ja: '聴解', en: 'Listening' }, ready: false, hidden: false,
    icon: '', boardH: 140,
    stages: [{ id: 'word', ja: 'ことば', en: 'Words' }, { id: 'sent', ja: '文', en: 'Sentences' }, { id: 'reply', ja: '返事', en: 'Replies' }],
    sets: function () { return []; },
    items: function () { return []; },
  });
})();
