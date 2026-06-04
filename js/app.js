'use strict';
(function () {
  // 標準配色(白上綠前):面字母 → 顏色 token
  const FACE_COLOR = { U: 'W', R: 'R', F: 'G', D: 'Y', L: 'O', B: 'B' };
  const COLORS = ['W', 'R', 'G', 'Y', 'O', 'B'];
  const COLOR_NAME = { W: '白', R: '紅', G: '綠', Y: '黃', O: '橙', B: '藍' };
  // facelet 字串的面順序
  const STRING_FACES = ['U', 'R', 'F', 'D', 'L', 'B'];

  // 每步白話 / 箭頭
  const FACE_DESC = { U: '上面(白)', R: '右面(紅)', F: '前面(綠)', D: '下面(黃)', L: '左面(橙)', B: '後面(藍)' };
  const DIR_DESC = { '': '順時針 90°', "'": '逆時針 90°', '2': '轉 180°' };
  const DIR_ARROW = { '': '↻', "'": '↺', '2': '180°' };
  function describeMove(mv) { return `${FACE_DESC[mv[0]]} ${DIR_DESC[mv.slice(1)]}(從正對該面看)`; }

  // 狀態:每面 9 格 token(index 0–8 row-major)
  const faces = {};
  let activeColor = 'W';

  // 逐步播放狀態
  let pbStates = [];   // N+1 個 facelet 字串(套用 0..N 步後)
  let pbMoves = [];    // 步驟 token 陣列
  let pbCursor = 0;    // 0..N;< N 時表示「下一步要做 pbMoves[cursor]」

  // 3D 播放(cubing.js twisty-player)狀態
  let player = null;        // <twisty-player> 元素,CDN 載入成功才建立
  let pbSetupBase = '';     // = invertAlg(solution):套到還原態可重現打亂
  function has3D() { return !!player; }

  function resetToSolved() {
    for (const f of STRING_FACES) faces[f] = new Array(9).fill(FACE_COLOR[f]);
  }

  // ---- 建畫筆 ----
  function buildPalette() {
    const el = document.getElementById('palette');
    for (const c of COLORS) {
      const b = document.createElement('button');
      b.className = 'swatch' + (c === activeColor ? ' active' : '');
      b.style.background = `var(--c-${c})`;
      b.title = COLOR_NAME[c];
      b.dataset.color = c;
      b.addEventListener('click', () => {
        activeColor = c;
        document.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('active', s.dataset.color === c));
      });
      el.appendChild(b);
    }
  }

  // ---- 建展開圖 ----
  function buildNet() {
    const net = document.getElementById('net');
    net.innerHTML = '';
    for (const f of ['U', 'L', 'F', 'R', 'B', 'D']) {       // 視覺順序(十字)
      const face = document.createElement('div');
      face.className = 'face';
      face.dataset.face = f;
      for (let i = 0; i < 9; i++) {
        const st = document.createElement('button');
        st.className = 'sticker' + (i === 4 ? ' center' : '');
        st.dataset.face = f;
        st.dataset.idx = String(i);
        st.dataset.color = faces[f][i];
        if (i === 4) {
          st.title = `中心塊固定:${f} 面(${COLOR_NAME[faces[f][i]]})— 不需填寫`;
        } else {
          st.addEventListener('click', () => {
            faces[f][i] = activeColor;
            st.dataset.color = activeColor;
            validate();
          });
        }
        face.appendChild(st);
      }
      net.appendChild(face);
    }
  }

  function refreshStickers() {
    document.querySelectorAll('.sticker').forEach((st) => {
      st.dataset.color = faces[st.dataset.face][Number(st.dataset.idx)];
    });
  }

  // 依字串面順序組 54 token 陣列
  function collectColors() {
    const out = [];
    for (const f of STRING_FACES) out.push(...faces[f]);
    return out;
  }

  // ---- 即時驗證 ----
  function validate() {
    const status = document.getElementById('status');
    const solveBtn = document.getElementById('btn-solve');
    const r = CubeCore.analyze(collectColors());
    document.getElementById('solution').hidden = true;

    if (r.ok && r.solved) {
      status.className = 'status ok';
      status.textContent = '✓ 已是還原狀態,無需求解';
      solveBtn.disabled = false;
      return r;
    }
    if (r.ok) {
      status.className = 'status ok';
      status.textContent = '✓ 合法可解狀態 — 可求解';
      solveBtn.disabled = false;
      return r;
    }
    // 去重錯誤訊息
    const msgs = [...new Set(r.errors.map((e) => e.message))];
    status.className = 'status err';
    status.innerHTML = '✗ 尚未是合法方塊:<ul class="err-list">' +
      msgs.map((m) => `<li>${m}</li>`).join('') + '</ul>';
    solveBtn.disabled = true;
    return r;
  }

  // ---- 求解 ----
  function doSolve() {
    const status = document.getElementById('status');
    const r = validate();
    if (!r.ok) return;
    if (r.solved) return;

    status.className = 'status';
    status.textContent = '求解中…(首次需建立解題表,約 1 秒)';
    // 讓上面的訊息先繪製,再跑(同步)重運算
    setTimeout(() => {
      let res;
      try {
        res = CubeSolver.solve(collectColors());
      } catch (e) {
        status.className = 'status err';
        status.textContent = '求解發生錯誤:' + (e && e.message || e);
        return;
      }
      if (!res.ok) {
        status.className = 'status err';
        status.textContent = '無法求解:' + (res.errors[0] && res.errors[0].message || '未知');
        return;
      }
      status.className = 'status ok';
      status.textContent = `✓ 找到 ${res.moves} 步解`;
      showSolution(res.facelets, res.solution);
    }, 30);
  }

  // 面字母字串 → 每面顏色(標準配色 letter→color)
  function facesFromFacelets(str) {
    const out = {};
    for (let k = 0; k < STRING_FACES.length; k++) {
      const f = STRING_FACES[k];
      out[f] = [];
      for (let i = 0; i < 9; i++) out[f].push(FACE_COLOR[str[k * 9 + i]]);
    }
    return out;
  }

  // ---- 3D 播放器(twisty-player)----
  // 設定靜態狀態:顯示「套用前 k 步後」的方塊,不播動畫。
  function set3DStatic(k) {
    if (!player) return;
    const done = pbMoves.slice(0, k).join(' ');
    player.alg = '';
    player.experimentalSetupAnchor = 'start';
    player.experimentalSetupAlg = (pbSetupBase + ' ' + done).trim();
  }

  // 動畫播放第 k 步(0-based):從「前 k 步後」的狀態起,動畫轉動 pbMoves[k]。
  function animate3DStep(k) {
    if (!player) return;
    const done = pbMoves.slice(0, k).join(' ');
    player.experimentalSetupAnchor = 'start';
    player.experimentalSetupAlg = (pbSetupBase + ' ' + done).trim();
    player.alg = pbMoves[k];
    if (player.jumpToStart) player.jumpToStart();
    if (player.play) player.play();
  }

  // 從打亂態連續播放整段 solution 到還原。
  function play3DAll() {
    if (!player) return;
    player.experimentalSetupAnchor = 'start';
    player.experimentalSetupAlg = pbSetupBase;
    player.alg = pbMoves.join(' ');
    if (player.jumpToStart) player.jumpToStart();
    if (player.play) player.play();
  }

  function showSolution(inputFacelets, solution) {
    pbMoves = solution.split(/\s+/).filter(Boolean);
    pbSetupBase = window.AlgUtil ? AlgUtil.invertAlg(solution) : '';
    document.getElementById('move-count').textContent = String(pbMoves.length);

    // 概覽 chips(可點擊跳到該步)
    const movesEl = document.getElementById('moves');
    movesEl.innerHTML = '';
    pbMoves.forEach((mv, i) => {
      const span = document.createElement('span');
      span.className = 'move';
      span.textContent = mv;
      span.addEventListener('click', () => { pbCursor = i; set3DStatic(i); pbRender(); });
      movesEl.appendChild(span);
    });

    // 預先用 cubejs 算出每一步後的狀態
    pbStates = [inputFacelets];
    const c = Cube.fromString(inputFacelets);
    for (const mv of pbMoves) { c.move(mv); pbStates.push(c.asString()); }
    pbCursor = 0;

    document.getElementById('solution').hidden = false;
    set3DStatic(0);   // 3D:起始顯示打亂態(無 3D 時此呼叫為 no-op)
    pbRender();
  }

  function pbRender() {
    const N = pbMoves.length;
    const highlightMove = pbCursor < N ? pbMoves[pbCursor] : null;

    // 2D 展開圖只在沒有 3D 播放器時繪製(備援)
    if (!has3D()) {
      const state = facesFromFacelets(pbStates[pbCursor]);
      const net = document.getElementById('pb-net');
      net.innerHTML = '';
      const hlFace = highlightMove ? highlightMove[0] : null;
      for (const f of ['U', 'L', 'F', 'R', 'B', 'D']) {
        const face = document.createElement('div');
        face.className = 'face' + (f === hlFace ? ' highlight' : '');
        face.dataset.face = f;
        for (let i = 0; i < 9; i++) {
          const st = document.createElement('div');
          st.className = 'sticker' + (i === 4 ? ' center' : '');
          st.dataset.color = state[f][i];
          face.appendChild(st);
        }
        if (f === hlFace) {
          const badge = document.createElement('span');
          const mod = highlightMove.slice(1);
          badge.className = 'face-badge' + (mod === '2' ? ' half' : '');
          badge.textContent = DIR_ARROW[mod];
          face.appendChild(badge);
        }
        net.appendChild(face);
      }
    }

    const info = document.getElementById('pb-info');
    if (highlightMove) info.innerHTML = `下一步:<span class="move current">${highlightMove}</span> — ${describeMove(highlightMove)}`;
    else info.innerHTML = '✓ 完成!方塊已還原。';

    document.getElementById('pb-progress').textContent = `${pbCursor} / ${N}`;
    document.getElementById('pb-prev').disabled = pbCursor === 0;
    document.getElementById('pb-next').disabled = pbCursor === N;

    // chips 高亮:已完成 / 目前
    document.querySelectorAll('#moves .move').forEach((el, i) => {
      el.classList.toggle('done', i < pbCursor);
      el.classList.toggle('current', i === pbCursor);
    });
  }

  // 用 cubejs 隨機打亂填入(示範);面字母 → 顏色 token
  function scramble() {
    const s = Cube.random().asString();   // 54 面字母
    for (let k = 0; k < STRING_FACES.length; k++) {
      const f = STRING_FACES[k];
      for (let i = 0; i < 9; i++) {
        const letter = s[k * 9 + i];
        faces[f][i] = FACE_COLOR[letter];
      }
    }
    refreshStickers();
    validate();
  }

  // ---- 初始化 ----
  function init() {
    resetToSolved();
    buildPalette();
    buildNet();
    document.getElementById('btn-reset').addEventListener('click', () => { resetToSolved(); refreshStickers(); validate(); });
    document.getElementById('btn-scramble').addEventListener('click', scramble);
    document.getElementById('btn-solve').addEventListener('click', doSolve);
    document.getElementById('pb-prev').addEventListener('click', () => {
      if (pbCursor > 0) { pbCursor--; set3DStatic(pbCursor); pbRender(); }
    });
    document.getElementById('pb-next').addEventListener('click', () => {
      if (pbCursor < pbMoves.length) {
        const step = pbCursor;     // 即將動畫的那一步(0-based)
        pbCursor++;
        animate3DStep(step);       // 3D:動畫轉動這一步(無 3D 時為 no-op,2D 由 pbRender 更新)
        pbRender();
      }
    });
    document.getElementById('pb-play').addEventListener('click', () => {
      if (pbMoves.length === 0) return;
      if (has3D()) {
        pbCursor = pbMoves.length;
        play3DAll();
        pbRender();
      } else {
        pbCursor = 0; pbRender();   // 無 3D:回到第一步讓使用者手動逐步
      }
    });
    setup3DPlayer();
    validate();
  }

  // 嘗試建立 twisty-player(CDN 載入成功才會註冊此元件);失敗則維持 2D 備援。
  function setup3DPlayer() {
    const mount = document.getElementById('pb-3d');
    const hint3d = document.getElementById('pb-hint-3d');
    const hint2d = document.getElementById('pb-hint-2d');
    const net2d = document.getElementById('pb-net');
    const playBtn = document.getElementById('pb-play');

    function enable3D() {
      player = document.createElement('twisty-player');
      player.setAttribute('puzzle', '3x3x3');
      player.setAttribute('background', 'none');
      player.setAttribute('control-panel', 'none');   // 用我們自己的控制列
      player.setAttribute('hint-facelets', 'none');
      mount.appendChild(player);
      mount.hidden = false;
      net2d.hidden = true;
      if (hint3d) hint3d.hidden = false;
      if (hint2d) hint2d.hidden = true;
      playBtn.textContent = '▶ 全部播放(連續動畫)';
      // 若已在顯示解答,立即用 3D 呈現目前游標狀態
      if (pbMoves.length) { set3DStatic(pbCursor); }
    }

    if (window.customElements && customElements.get('twisty-player')) {
      enable3D();
    } else if (window.customElements && customElements.whenDefined) {
      // CDN module 非同步載入;等元件註冊。逾時則沿用 2D 備援。
      let settled = false;
      customElements.whenDefined('twisty-player').then(() => { if (!settled) { settled = true; enable3D(); } });
      setTimeout(() => { settled = true; }, 6000);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
