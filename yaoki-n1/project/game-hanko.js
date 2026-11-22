/* Yaoki N1: はんこ Stamp the gap, a stub until WP2 builds the game (SPEC 3). It registers the game with its real id, names,
 * skill and board height, and ready: false, so the hub lists it as 準備中 · Coming soon and Round shows the same if it
 * is opened. WP2 replaces this file with the game module (the contract is in yk-games.js). */
(function () {
  'use strict';
  if (!window.ykGames) return;
  window.ykGames.register({
    id: 'hanko', ja: 'はんこ', en: 'Stamp the gap', skill: { ja: '文法・語彙', en: 'Grammar and words' }, ready: false, hidden: false,
    icon: '', boardH: 120,
    stages: null,
    sets: function () { return []; },
    items: function () { return []; },
  });
})();
