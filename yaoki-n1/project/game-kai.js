/* Yaoki N1: 貝あわせ Shell match, a stub until WP5 builds the game (SPEC 3). It registers the game with its real id, names,
 * skill and board height, and ready: false, so the hub lists it as 準備中 · Coming soon and Round shows the same if it
 * is opened. WP5 replaces this file with the game module (the contract is in yk-games.js). */
(function () {
  'use strict';
  if (!window.ykGames) return;
  window.ykGames.register({
    id: 'kai', ja: '貝あわせ', en: 'Shell match', skill: { ja: '言い換え', en: 'Same meaning' }, ready: false, hidden: false,
    icon: '', boardH: 120,
    stages: null,
    sets: function () { return []; },
    items: function () { return []; },
  });
})();
