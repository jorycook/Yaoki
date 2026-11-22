/* Yaoki N1: だるま落とし Daruma drop, a stub until WP1 builds the game (SPEC 3). It registers the game with its real id, names,
 * skill and board height, and ready: false, so the hub lists it as 準備中 · Coming soon and Round shows the same if it
 * is opened. WP1 replaces this file with the game module (the contract is in yk-games.js). */
(function () {
  'use strict';
  if (!window.ykGames) return;
  window.ykGames.register({
    id: 'daruma', ja: 'だるま落とし', en: 'Daruma drop', skill: { ja: '漢字読み', en: 'Kanji readings' }, ready: false, hidden: false,
    icon: '', boardH: 264,
    stages: null,
    sets: function () { return []; },
    items: function () { return []; },
  });
})();
