/* Yaoki N1: 飛び石 Stepping stones, a stub until WP3 builds the game (SPEC 3). It registers the game with its real id, names,
 * skill and board height, and ready: false, so the hub lists it as 準備中 · Coming soon and Round shows the same if it
 * is opened. WP3 replaces this file with the game module (the contract is in yk-games.js). */
(function () {
  'use strict';
  if (!window.ykGames) return;
  window.ykGames.register({
    id: 'ishi', ja: '飛び石', en: 'Stepping stones', skill: { ja: '文の組み立て', en: 'Sentence order' }, ready: false, hidden: false,
    icon: '', boardH: 140,
    stages: null,
    hintAfter: 10000,
    /* five, eight or twelve items on the length setting are three, five or eight sentences */
    lenScale: function (len) { return len <= 5 ? 3 : len <= 8 ? 5 : 8; },
    sets: function () { return []; },
    items: function () { return []; },
  });
})();
