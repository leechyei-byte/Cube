/* 演算法字串工具:反轉一段 WCA 轉動序列。
 * invertAlg("R U F'") === "F U' R'"
 * 規則:整體順序反轉,且每步反向(X↔X'、X2 不變)。
 * 純邏輯,無外部依賴。瀏覽器掛 window.AlgUtil,Node 走 module.exports。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AlgUtil = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 反向單一步:X→X'、X'→X、X2→X2
  function invertMove(mv) {
    if (mv.endsWith('2')) return mv;          // 180° 自反
    if (mv.endsWith("'")) return mv.slice(0, -1);
    return mv + "'";
  }

  function invertAlg(alg) {
    const moves = String(alg).split(/\s+/).filter(Boolean);
    return moves.reverse().map(invertMove).join(' ');
  }

  return { invertMove, invertAlg };
});
