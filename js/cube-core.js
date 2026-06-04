/* B 層核心邏輯:顏色 → 貼紙字串(面字母)→ 分解 (cp,co,ep,eo) → L1–L5 驗證
 * 純邏輯,無外部依賴。索引表沿用 cubejs 1.3.2 原始碼。
 * 字串序 U→R→F→D→L→B,每面 9 格(Kociemba 標準展開)。
 * UMD:瀏覽器掛 window.CubeCore,Node 走 module.exports。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CubeCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CENTER_FACELET = [4, 13, 22, 31, 40, 49];
  const CORNER_FACELET = [
    [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
    [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
  ];
  const EDGE_FACELET = [
    [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
    [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
  ];
  const CORNER_COLOR = [
    ['U', 'R', 'F'], ['U', 'F', 'L'], ['U', 'L', 'B'], ['U', 'B', 'R'],
    ['D', 'F', 'R'], ['D', 'L', 'F'], ['D', 'B', 'L'], ['D', 'R', 'B'],
  ];
  const EDGE_COLOR = [
    ['U', 'R'], ['U', 'F'], ['U', 'L'], ['U', 'B'], ['D', 'R'], ['D', 'F'],
    ['D', 'L'], ['D', 'B'], ['F', 'R'], ['F', 'L'], ['B', 'L'], ['B', 'R'],
  ];
  const FACE_ORDER = ['U', 'R', 'F', 'D', 'L', 'B'];
  const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

  function mapColorsToFacelets(colors) {
    const errors = [];
    const arr = Array.isArray(colors) ? colors.slice() : String(colors).split('');
    if (arr.length !== 54) {
      errors.push({ code: 'LENGTH', level: 'L1', message: `需要 54 格,收到 ${arr.length} 格` });
      return { facelets: null, errors, dict: null };
    }
    const centers = CENTER_FACELET.map((i) => arr[i]);
    const dict = new Map();
    const dupCenters = [];
    for (let f = 0; f < 6; f++) {
      const col = centers[f];
      if (dict.has(col)) dupCenters.push(col);
      dict.set(col, FACE_ORDER[f]);
    }
    if (dupCenters.length) {
      errors.push({ code: 'CENTER_DUP', level: 'L2', message: `中心塊顏色重複: ${[...new Set(dupCenters)].join(',')}`, detail: { dup: [...new Set(dupCenters)] } });
    }
    const counts = new Map();
    for (const c of arr) counts.set(c, (counts.get(c) || 0) + 1);
    if (counts.size !== 6) errors.push({ code: 'COLOR_KINDS', level: 'L1', message: `應有 6 種顏色,收到 ${counts.size} 種`, detail: { kinds: counts.size } });
    for (const [col, n] of counts) {
      if (n !== 9) errors.push({ code: 'COUNT', level: 'L1', message: `顏色 ${col} 有 ${n} 格(應 9 格)`, detail: { color: col, count: n } });
    }
    let facelets = null;
    if (!dupCenters.length) {
      const out = [];
      for (const c of arr) {
        const L = dict.get(c);
        if (L === undefined) { errors.push({ code: 'UNKNOWN_COLOR', level: 'L1', message: `顏色 ${c} 不屬於任何中心塊`, detail: { color: c } }); out.push('?'); }
        else out.push(L);
      }
      facelets = out.join('');
    }
    return { facelets, errors, dict };
  }

  function decompose(facelets) {
    const errors = [];
    const s = String(facelets);
    const cp = new Array(8).fill(-1), co = new Array(8).fill(-1);
    const ep = new Array(12).fill(-1), eo = new Array(12).fill(-1);

    for (let i = 0; i < 8; i++) {
      const f = CORNER_FACELET[i];
      const L = [s[f[0]], s[f[1]], s[f[2]]];
      let ori = -1;
      for (let o = 0; o < 3; o++) { if (L[o] === 'U' || L[o] === 'D') { ori = o; break; } }
      if (ori === -1) { errors.push({ code: 'CORNER_INVALID', level: 'L3', message: `角塊位置 ${i} 缺 U/D 面: ${L.join('')}`, detail: { pos: i, letters: L.join('') } }); continue; }
      const col1 = L[(ori + 1) % 3], col2 = L[(ori + 2) % 3];
      let match = -1;
      for (let j = 0; j < 8; j++) { if (col1 === CORNER_COLOR[j][1] && col2 === CORNER_COLOR[j][2]) { match = j; break; } }
      if (match === -1) { errors.push({ code: 'CORNER_INVALID', level: 'L3', message: `角塊位置 ${i} 非法三色: ${L.join('')}`, detail: { pos: i, letters: L.join('') } }); continue; }
      cp[i] = match; co[i] = ori;
    }
    const cSeen = new Map();
    for (let i = 0; i < 8; i++) if (cp[i] >= 0) cSeen.set(cp[i], (cSeen.get(cp[i]) || 0) + 1);
    for (const [piece, n] of cSeen) if (n > 1) errors.push({ code: 'CORNER_DUP', level: 'L3', message: `角塊 ${CORNER_COLOR[piece].join('')} 出現 ${n} 次`, detail: { piece, count: n } });

    for (let i = 0; i < 12; i++) {
      const f = EDGE_FACELET[i];
      const a = s[f[0]], b = s[f[1]];
      let match = -1, ori = 0;
      for (let j = 0; j < 12; j++) {
        if (a === EDGE_COLOR[j][0] && b === EDGE_COLOR[j][1]) { match = j; ori = 0; break; }
        if (a === EDGE_COLOR[j][1] && b === EDGE_COLOR[j][0]) { match = j; ori = 1; break; }
      }
      if (match === -1) { errors.push({ code: 'EDGE_INVALID', level: 'L4', message: `邊塊位置 ${i} 非法雙色: ${a}${b}`, detail: { pos: i, letters: `${a}${b}` } }); continue; }
      ep[i] = match; eo[i] = ori;
    }
    const eSeen = new Map();
    for (let i = 0; i < 12; i++) if (ep[i] >= 0) eSeen.set(ep[i], (eSeen.get(ep[i]) || 0) + 1);
    for (const [piece, n] of eSeen) if (n > 1) errors.push({ code: 'EDGE_DUP', level: 'L4', message: `邊塊 ${EDGE_COLOR[piece].join('')} 出現 ${n} 次`, detail: { piece, count: n } });

    return { cp, co, ep, eo, errors };
  }

  function isPermutation(arr, n) {
    if (arr.length !== n) return false;
    const seen = new Set();
    for (const x of arr) { if (x < 0 || x >= n || seen.has(x)) return false; seen.add(x); }
    return seen.size === n;
  }

  function permParity(perm) {
    const n = perm.length, seen = new Array(n).fill(false);
    let transpositions = 0;
    for (let i = 0; i < n; i++) {
      if (seen[i]) continue;
      let j = i, len = 0;
      while (!seen[j]) { seen[j] = true; j = perm[j]; len++; }
      transpositions += len - 1;
    }
    return transpositions % 2;
  }

  function checkLaws(state) {
    const { cp, co, ep, eo } = state;
    const errors = [];
    const coSum = co.reduce((a, b) => a + b, 0);
    if (coSum % 3 !== 0) errors.push({ code: 'LAW_CORNER_TWIST', level: 'L5', message: `角塊扭轉和 ${coSum} 非 3 的倍數(有角塊被扭轉)`, detail: { coSum } });
    const eoSum = eo.reduce((a, b) => a + b, 0);
    if (eoSum % 2 !== 0) errors.push({ code: 'LAW_EDGE_FLIP', level: 'L5', message: `邊塊翻轉和 ${eoSum} 為奇數(有邊塊被翻轉)`, detail: { eoSum } });
    if (permParity(cp) !== permParity(ep)) errors.push({ code: 'LAW_PARITY', level: 'L5', message: `角塊與邊塊排列奇偶不一致(有兩塊被對調)` });
    return errors;
  }

  function analyze(colors) {
    const errors = [];
    const m = mapColorsToFacelets(colors);
    errors.push(...m.errors);
    if (!m.facelets) return { ok: false, facelets: null, errors, state: null, solved: false };

    const d = decompose(m.facelets);
    errors.push(...d.errors);
    const state = { cp: d.cp, co: d.co, ep: d.ep, eo: d.eo };

    const structureOk = errors.length === 0 && isPermutation(d.cp, 8) && isPermutation(d.ep, 12);
    if (structureOk) errors.push(...checkLaws(state));

    const ok = errors.length === 0;
    return { ok, facelets: m.facelets, errors, state, solved: m.facelets === SOLVED };
  }

  return {
    CENTER_FACELET, CORNER_FACELET, EDGE_FACELET, CORNER_COLOR, EDGE_COLOR, FACE_ORDER, SOLVED,
    mapColorsToFacelets, decompose, checkLaws, analyze, isPermutation, permParity,
  };
});
