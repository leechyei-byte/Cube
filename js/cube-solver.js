/* 求解層:顏色 → (B 層驗證) → cubejs 求解 → isSolved 保險。
 * analyze() 把關後才呼叫 solve(),避免 cubejs 對不可解輸入卡死/回錯解。
 * UMD:瀏覽器用全域 Cube + CubeCore;Node 用 require。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('cubejs'), require('./cube-core'));
  else root.CubeSolver = factory(root.Cube, root.CubeCore);
})(typeof self !== 'undefined' ? self : this, function (Cube, core) {
  'use strict';

  let _initialised = false;

  function initSolver() {
    if (_initialised) return;
    Cube.initSolver();
    _initialised = true;
  }

  function countMoves(sol) {
    return sol.split(/\s+/).filter(Boolean).length;
  }

  function solve(colors, options) {
    options = options || {};
    const a = core.analyze(colors);

    if (!a.ok) return { ok: false, errors: a.errors, solution: null, facelets: a.facelets, solved: false };
    if (a.solved) return { ok: true, solved: true, solution: '', moves: 0, facelets: a.facelets, errors: [] };

    if (!_initialised) initSolver();

    const cube = Cube.fromString(a.facelets);
    const solution = (options.maxDepth != null) ? cube.solve(options.maxDepth) : cube.solve();

    const check = Cube.fromString(a.facelets);
    check.move(solution);
    if (!check.isSolved()) {
      return { ok: false, errors: [{ code: 'SOLVE_VERIFY_FAILED', level: 'SOLVE', message: '求解後驗證未通過(cubejs 回傳的解無法還原)', detail: { solution } }], solution: null, facelets: a.facelets, solved: false };
    }
    return { ok: true, solved: false, solution, moves: countMoves(solution), facelets: a.facelets, errors: [] };
  }

  return { initSolver, solve };
});
