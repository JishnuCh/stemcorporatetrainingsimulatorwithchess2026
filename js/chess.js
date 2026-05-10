// ============================================================
//  Chess minigame — full standard rules
//  - castling (with through-square checks)
//  - en passant
//  - promotion (pick piece)
//  - check / checkmate / stalemate
//  - 50-move rule, threefold repetition, insufficient material
//  - optional 1-player vs simple AI (depth-2 minimax)
// ============================================================

const KNIGHT_DIRS = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const KING_DIRS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const BISHOP_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]];
const ROOK_DIRS = [[-1,0],[1,0],[0,-1],[0,1]];

const GLYPH = {
  wK: "♔", wQ: "♕", wR: "♖", wB: "♗", wN: "♘", wP: "♙",
  bK: "♚", bQ: "♛", bR: "♜", bB: "♝", bN: "♞", bP: "♟",
};

const PIECE_VALUE = { P:100, N:320, B:330, R:500, Q:900, K:0 };

const FILES = ["a","b","c","d","e","f","g","h"];
const sqName = (r, c) => FILES[c] + (8 - r);

const inBounds = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const colorOf = (p) => (p ? p[0] : null);
const typeOf = (p) => (p ? p[1] : null);
const opp = (s) => (s === "w" ? "b" : "w");

function initialBoard() {
  const back = ["R", "N", "B", "Q", "K", "B", "N", "R"];
  const b = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let c = 0; c < 8; c++) {
    b[0][c] = "b" + back[c];
    b[1][c] = "bP";
    b[6][c] = "wP";
    b[7][c] = "w" + back[c];
  }
  return b;
}

function newGame() {
  return {
    board: initialBoard(),
    toMove: "w",
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
    halfmove: 0,
    fullmove: 1,
    history: [],
    moveLog: [],
  };
}

function cloneState(s) {
  return {
    board: s.board.map((r) => r.slice()),
    toMove: s.toMove,
    castling: { ...s.castling },
    enPassant: s.enPassant ? [...s.enPassant] : null,
    halfmove: s.halfmove,
    fullmove: s.fullmove,
    history: s.history.slice(),
    moveLog: s.moveLog.slice(),
  };
}

function genStepMoves(state, r, c, side, dirs, out) {
  for (const [dr, dc] of dirs) {
    const nr = r + dr, nc = c + dc;
    if (!inBounds(nr, nc)) continue;
    const t = state.board[nr][nc];
    if (!t || colorOf(t) !== side) {
      out.push({ from: [r, c], to: [nr, nc], capture: !!t });
    }
  }
}
function genSlideMoves(state, r, c, side, dirs, out) {
  for (const [dr, dc] of dirs) {
    let nr = r + dr, nc = c + dc;
    while (inBounds(nr, nc)) {
      const t = state.board[nr][nc];
      if (!t) {
        out.push({ from: [r, c], to: [nr, nc] });
      } else {
        if (colorOf(t) !== side) out.push({ from: [r, c], to: [nr, nc], capture: true });
        break;
      }
      nr += dr; nc += dc;
    }
  }
}
function genPawnMoves(state, r, c, side, out) {
  const dir = side === "w" ? -1 : 1;
  const startRow = side === "w" ? 6 : 1;
  const promoRow = side === "w" ? 0 : 7;
  const board = state.board;
  if (inBounds(r + dir, c) && !board[r + dir][c]) {
    if (r + dir === promoRow) {
      for (const p of ["Q", "R", "B", "N"]) out.push({ from: [r, c], to: [r + dir, c], promo: p });
    } else {
      out.push({ from: [r, c], to: [r + dir, c] });
      if (r === startRow && !board[r + 2 * dir][c]) {
        out.push({ from: [r, c], to: [r + 2 * dir, c], double: true });
      }
    }
  }
  for (const dc of [-1, 1]) {
    const nr = r + dir, nc = c + dc;
    if (!inBounds(nr, nc)) continue;
    const t = board[nr][nc];
    if (t && colorOf(t) !== side) {
      if (nr === promoRow) {
        for (const p of ["Q", "R", "B", "N"]) out.push({ from: [r, c], to: [nr, nc], capture: true, promo: p });
      } else {
        out.push({ from: [r, c], to: [nr, nc], capture: true });
      }
    } else if (!t && state.enPassant && state.enPassant[0] === nr && state.enPassant[1] === nc) {
      out.push({ from: [r, c], to: [nr, nc], capture: true, enPassant: true });
    }
  }
}

function genPseudoMoves(state, side) {
  const out = [];
  const { board, castling } = state;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || colorOf(p) !== side) continue;
      const t = typeOf(p);
      if (t === "P") genPawnMoves(state, r, c, side, out);
      else if (t === "N") genStepMoves(state, r, c, side, KNIGHT_DIRS, out);
      else if (t === "B") genSlideMoves(state, r, c, side, BISHOP_DIRS, out);
      else if (t === "R") genSlideMoves(state, r, c, side, ROOK_DIRS, out);
      else if (t === "Q") genSlideMoves(state, r, c, side, [...BISHOP_DIRS, ...ROOK_DIRS], out);
      else if (t === "K") {
        genStepMoves(state, r, c, side, KING_DIRS, out);
        const homeRow = side === "w" ? 7 : 0;
        if (r === homeRow && c === 4) {
          const kSide = side === "w" ? castling.wK : castling.bK;
          const qSide = side === "w" ? castling.wQ : castling.bQ;
          if (kSide && !board[homeRow][5] && !board[homeRow][6] && board[homeRow][7] === side + "R") {
            out.push({ from: [r, c], to: [homeRow, 6], castle: "K" });
          }
          if (qSide && !board[homeRow][1] && !board[homeRow][2] && !board[homeRow][3] && board[homeRow][0] === side + "R") {
            out.push({ from: [r, c], to: [homeRow, 2], castle: "Q" });
          }
        }
      }
    }
  }
  return out;
}

function findKing(board, side) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === side + "K") return [r, c];
    }
  }
  return null;
}

function squareAttacked(state, r, c, byColor) {
  const board = state.board;
  const pdir = byColor === "w" ? -1 : 1;
  for (const dc of [-1, 1]) {
    const pr = r - pdir, pc = c + dc;
    if (inBounds(pr, pc) && board[pr][pc] === byColor + "P") return true;
  }
  for (const [dr, dc] of KNIGHT_DIRS) {
    const nr = r + dr, nc = c + dc;
    if (inBounds(nr, nc) && board[nr][nc] === byColor + "N") return true;
  }
  for (const [dr, dc] of KING_DIRS) {
    const nr = r + dr, nc = c + dc;
    if (inBounds(nr, nc) && board[nr][nc] === byColor + "K") return true;
  }
  for (const [dr, dc] of BISHOP_DIRS) {
    let nr = r + dr, nc = c + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (colorOf(p) === byColor && (typeOf(p) === "B" || typeOf(p) === "Q")) return true;
        break;
      }
      nr += dr; nc += dc;
    }
  }
  for (const [dr, dc] of ROOK_DIRS) {
    let nr = r + dr, nc = c + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (colorOf(p) === byColor && (typeOf(p) === "R" || typeOf(p) === "Q")) return true;
        break;
      }
      nr += dr; nc += dc;
    }
  }
  return false;
}

function inCheck(state, side) {
  side = side || state.toMove;
  const k = findKing(state.board, side);
  if (!k) return false;
  return squareAttacked(state, k[0], k[1], opp(side));
}

function applyMove(state, m) {
  const ns = cloneState(state);
  const piece = ns.board[m.from[0]][m.from[1]];
  const capturedAtTo = ns.board[m.to[0]][m.to[1]];
  const side = colorOf(piece);

  if (typeOf(piece) === "P" || capturedAtTo || m.enPassant) ns.halfmove = 0;
  else ns.halfmove++;

  ns.board[m.from[0]][m.from[1]] = null;
  ns.board[m.to[0]][m.to[1]] = piece;

  if (m.enPassant) {
    const dir = side === "w" ? 1 : -1;
    ns.board[m.to[0] + dir][m.to[1]] = null;
  }
  if (m.promo) ns.board[m.to[0]][m.to[1]] = side + m.promo;

  if (m.castle === "K") {
    const row = m.from[0];
    ns.board[row][5] = ns.board[row][7];
    ns.board[row][7] = null;
  } else if (m.castle === "Q") {
    const row = m.from[0];
    ns.board[row][3] = ns.board[row][0];
    ns.board[row][0] = null;
  }

  if (typeOf(piece) === "K") {
    if (side === "w") { ns.castling.wK = false; ns.castling.wQ = false; }
    else { ns.castling.bK = false; ns.castling.bQ = false; }
  }
  const corners = [
    [7, 0, "wQ"], [7, 7, "wK"], [0, 0, "bQ"], [0, 7, "bK"],
  ];
  for (const [rr, cc, key] of corners) {
    if ((m.from[0] === rr && m.from[1] === cc) || (m.to[0] === rr && m.to[1] === cc)) {
      ns.castling[key] = false;
    }
  }

  if (typeOf(piece) === "P" && Math.abs(m.to[0] - m.from[0]) === 2) {
    ns.enPassant = [(m.from[0] + m.to[0]) / 2, m.from[1]];
  } else {
    ns.enPassant = null;
  }

  ns.toMove = opp(ns.toMove);
  if (ns.toMove === "w") ns.fullmove++;

  return ns;
}

function legalMoves(state) {
  const side = state.toMove;
  const pseudo = genPseudoMoves(state, side);
  const legal = [];
  const inCheckNow = inCheck(state, side);
  for (const m of pseudo) {
    if (m.castle) {
      if (inCheckNow) continue;
      const row = m.from[0];
      const through = m.castle === "K" ? [[row, 5], [row, 6]] : [[row, 3], [row, 2]];
      let ok = true;
      for (const [tr, tc] of through) {
        if (squareAttacked(state, tr, tc, opp(side))) { ok = false; break; }
      }
      if (!ok) continue;
    }
    const ns = applyMove(state, m);
    if (!inCheck(ns, side)) legal.push(m);
  }
  return legal;
}

function positionKey(state) {
  let key = "";
  for (const row of state.board) for (const sq of row) key += sq || "..";
  key += "|" + state.toMove;
  key += "|" +
    (state.castling.wK ? "K" : "") +
    (state.castling.wQ ? "Q" : "") +
    (state.castling.bK ? "k" : "") +
    (state.castling.bQ ? "q" : "");
  key += "|" + (state.enPassant ? state.enPassant.join(",") : "-");
  return key;
}

function insufficientMaterial(board) {
  const minors = { w: [], b: [] };
  let pawnsOrHeavy = false;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const t = typeOf(p);
      if (t === "K") continue;
      if (t === "P" || t === "Q" || t === "R") { pawnsOrHeavy = true; break; }
      minors[colorOf(p)].push({ t, sq: (r + c) % 2 });
    }
    if (pawnsOrHeavy) break;
  }
  if (pawnsOrHeavy) return false;
  const total = minors.w.length + minors.b.length;
  if (total === 0) return true; // K vs K
  if (total === 1) return true; // K + minor vs K
  if (total === 2 && minors.w.length === 1 && minors.b.length === 1) {
    if (minors.w[0].t === "B" && minors.b[0].t === "B" && minors.w[0].sq === minors.b[0].sq) return true;
  }
  return false;
}

function gameStatus(state) {
  const moves = legalMoves(state);
  if (moves.length === 0) {
    return inCheck(state)
      ? { type: "checkmate", winner: opp(state.toMove) }
      : { type: "stalemate" };
  }
  if (state.halfmove >= 100) return { type: "draw", reason: "50-move rule" };
  const key = positionKey(state);
  let count = 1;
  for (const k of state.history) if (k === key) count++;
  if (count >= 3) return { type: "draw", reason: "threefold repetition" };
  if (insufficientMaterial(state.board)) return { type: "draw", reason: "insufficient material" };
  return { type: "ongoing" };
}

// SAN-ish move text for the move log
function moveText(state, m) {
  const piece = state.board[m.from[0]][m.from[1]];
  const t = typeOf(piece);
  if (m.castle === "K") return "O-O";
  if (m.castle === "Q") return "O-O-O";
  const isCapture = !!m.capture || !!m.enPassant;
  const dest = sqName(m.to[0], m.to[1]);
  let prefix = "";
  if (t === "P") {
    if (isCapture) prefix = FILES[m.from[1]] + "x";
  } else {
    prefix = t;
    // disambiguate
    const candidates = legalMoves(state).filter((om) =>
      !(om.from[0] === m.from[0] && om.from[1] === m.from[1]) &&
      typeOf(state.board[om.from[0]][om.from[1]]) === t &&
      om.to[0] === m.to[0] && om.to[1] === m.to[1]);
    if (candidates.length) {
      const sameFile = candidates.some((om) => om.from[1] === m.from[1]);
      const sameRank = candidates.some((om) => om.from[0] === m.from[0]);
      if (!sameFile) prefix += FILES[m.from[1]];
      else if (!sameRank) prefix += String(8 - m.from[0]);
      else prefix += sqName(m.from[0], m.from[1]);
    }
    if (isCapture) prefix += "x";
  }
  let txt = prefix + dest;
  if (m.promo) txt += "=" + m.promo;
  const after = applyMove(state, m);
  if (inCheck(after)) {
    const next = legalMoves(after);
    txt += next.length === 0 ? "#" : "+";
  }
  return txt;
}

// ---------- Simple AI (minimax + alpha-beta, depth 2) ----------
function evalBoard(board) {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const v = PIECE_VALUE[typeOf(p)];
      // small center bonus
      const cd = 3.5 - Math.abs(3.5 - r);
      const cf = 3.5 - Math.abs(3.5 - c);
      const center = (cd + cf) * 0.5;
      const total = v + center;
      score += colorOf(p) === "w" ? total : -total;
    }
  }
  return score;
}

function search(state, depth, alpha, beta, maximizing) {
  const status = gameStatus(state);
  if (status.type === "checkmate") {
    return status.winner === "w" ? 100000 - (5 - depth) : -100000 + (5 - depth);
  }
  if (status.type === "stalemate" || status.type === "draw") return 0;
  if (depth === 0) return evalBoard(state.board);
  const moves = legalMoves(state);
  // order: captures first
  moves.sort((a, b) => (b.capture ? 1 : 0) - (a.capture ? 1 : 0));
  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      const v = search(applyMove(state, m), depth - 1, alpha, beta, false);
      if (v > best) best = v;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const v = search(applyMove(state, m), depth - 1, alpha, beta, true);
      if (v < best) best = v;
      if (best < beta) beta = best;
      if (alpha >= beta) break;
    }
    return best;
  }
}

function pickAiMove(state, depth = 2) {
  const side = state.toMove;
  const maximizing = side === "w";
  const moves = legalMoves(state);
  moves.sort((a, b) => (b.capture ? 1 : 0) - (a.capture ? 1 : 0));
  let bestScore = maximizing ? -Infinity : Infinity;
  let candidates = [];
  for (const m of moves) {
    const v = search(applyMove(state, m), depth - 1, -Infinity, Infinity, !maximizing);
    if (maximizing ? v > bestScore : v < bestScore) {
      bestScore = v;
      candidates = [m];
    } else if (v === bestScore) {
      candidates.push(m);
    }
  }
  return candidates[Math.floor(Math.random() * candidates.length)];
}

// ---------- UI controller ----------
let ui = null;

function makeUi(root) {
  const state = { current: newGame(), history: [], selected: null, legalForSelected: [], pendingPromo: null, mode: "hotseat", aiSide: "b", thinking: false };
  ui = { root, state };

  root.innerHTML = "";
  root.classList.add("chess-view");

  const header = document.createElement("div");
  header.className = "greeting";
  header.innerHTML = `
    <div>
      <h1>Chess</h1>
      <p>A focused minigame with full standard rules — castling, en passant, promotion, and proper draw conditions.</p>
    </div>
  `;
  root.appendChild(header);

  const layout = document.createElement("div");
  layout.className = "chess-layout";
  root.appendChild(layout);

  const left = document.createElement("div");
  left.className = "chess-left";
  layout.appendChild(left);

  const captured = document.createElement("div");
  captured.className = "chess-captured";
  captured.innerHTML = `<div class="cap-row" data-side="b"></div>`;
  left.appendChild(captured);

  const boardWrap = document.createElement("div");
  boardWrap.className = "chess-board-wrap";
  left.appendChild(boardWrap);

  const board = document.createElement("div");
  board.className = "chess-board";
  boardWrap.appendChild(board);

  const capturedBottom = document.createElement("div");
  capturedBottom.className = "chess-captured";
  capturedBottom.innerHTML = `<div class="cap-row" data-side="w"></div>`;
  left.appendChild(capturedBottom);

  const right = document.createElement("div");
  right.className = "chess-right";
  layout.appendChild(right);

  right.innerHTML = `
    <div class="panel chess-panel">
      <div class="panel-head"><h3>Game</h3><span class="rank" id="cssTurn">White to move</span></div>
      <div id="cssStatus" class="chess-status">Game ready.</div>
      <div class="chess-controls">
        <div class="chess-mode">
          <label><input type="radio" name="cssMode" value="hotseat" checked> 2 players</label>
          <label><input type="radio" name="cssMode" value="ai"> Vs computer</label>
        </div>
        <div class="chess-side" id="cssSidePick">
          <label><input type="radio" name="cssSide" value="b" checked> Play white</label>
          <label><input type="radio" name="cssSide" value="w"> Play black</label>
        </div>
        <div class="chess-buttons">
          <button type="button" class="secondary" id="cssReset">New game</button>
          <button type="button" class="ghost" id="cssUndo">Undo</button>
          <button type="button" class="ghost" id="cssFlip">Flip board</button>
        </div>
      </div>
    </div>
    <div class="panel chess-panel">
      <div class="panel-head"><h3>Move log</h3></div>
      <ol id="cssLog" class="chess-log"></ol>
    </div>
  `;

  // Promotion overlay
  const promoOverlay = document.createElement("div");
  promoOverlay.className = "chess-promo hidden";
  promoOverlay.innerHTML = `
    <div class="chess-promo-card">
      <h4>Choose promotion</h4>
      <div class="chess-promo-options"></div>
    </div>
  `;
  boardWrap.appendChild(promoOverlay);

  state.flipped = false;

  function squareEl(r, c) { return board.querySelector(`.sq[data-r="${r}"][data-c="${c}"]`); }

  function paint() {
    board.innerHTML = "";
    const flipped = state.flipped;
    const rows = flipped ? [7,6,5,4,3,2,1,0] : [0,1,2,3,4,5,6,7];
    const cols = flipped ? [7,6,5,4,3,2,1,0] : [0,1,2,3,4,5,6,7];
    for (const r of rows) {
      for (const c of cols) {
        const dark = (r + c) % 2 === 1;
        const sq = document.createElement("div");
        sq.className = "sq " + (dark ? "dark" : "light");
        sq.dataset.r = r; sq.dataset.c = c;
        const piece = state.current.board[r][c];
        if (piece) {
          const span = document.createElement("span");
          span.className = "piece p-" + colorOf(piece);
          span.textContent = GLYPH[piece];
          sq.appendChild(span);
        }
        if (c === (flipped ? 7 : 0)) {
          const lab = document.createElement("span");
          lab.className = "coord rank";
          lab.textContent = String(8 - r);
          sq.appendChild(lab);
        }
        if (r === (flipped ? 0 : 7)) {
          const lab = document.createElement("span");
          lab.className = "coord file";
          lab.textContent = FILES[c];
          sq.appendChild(lab);
        }
        sq.addEventListener("click", () => onSquareClick(r, c));
        board.appendChild(sq);
      }
    }

    if (state.selected) {
      const [sr, sc] = state.selected;
      squareEl(sr, sc)?.classList.add("selected");
      for (const m of state.legalForSelected) {
        const cell = squareEl(m.to[0], m.to[1]);
        if (!cell) continue;
        cell.classList.add(m.capture || m.enPassant ? "target-cap" : "target");
      }
    }

    // King-in-check highlight
    if (inCheck(state.current)) {
      const k = findKing(state.current.board, state.current.toMove);
      if (k) squareEl(k[0], k[1])?.classList.add("in-check");
    }

    // Last-move highlight
    const last = state.history[state.history.length - 1]?.move;
    if (last) {
      squareEl(last.from[0], last.from[1])?.classList.add("last-from");
      squareEl(last.to[0], last.to[1])?.classList.add("last-to");
    }

    paintCaptured();
    paintStatus();
    paintLog();
  }

  function paintCaptured() {
    const start = { P: 8, N: 2, B: 2, R: 2, Q: 1 };
    const remaining = { w: { ...start }, b: { ...start } };
    for (const row of state.current.board) {
      for (const p of row) {
        if (!p) continue;
        const t = typeOf(p), col = colorOf(p);
        if (t in remaining[col]) remaining[col][t]--;
      }
    }
    const order = ["Q","R","B","N","P"];
    for (const side of ["w","b"]) {
      const row = root.querySelector(`.cap-row[data-side="${side}"]`);
      if (!row) continue;
      row.innerHTML = "";
      // Captured pieces of `side` are pieces missing for that side
      for (const t of order) {
        for (let i = 0; i < remaining[side][t]; i++) {
          const span = document.createElement("span");
          span.className = "cap p-" + opp(side);
          span.textContent = GLYPH[opp(side) + t];
          row.appendChild(span);
        }
      }
      const wPts = countMaterial(state.current.board, "w");
      const bPts = countMaterial(state.current.board, "b");
      const diff = wPts - bPts;
      if (side === "w" && diff > 0) {
        const tag = document.createElement("span");
        tag.className = "cap-adv";
        tag.textContent = `+${Math.round(diff * 10) / 10}`;
        row.appendChild(tag);
      } else if (side === "b" && diff < 0) {
        const tag = document.createElement("span");
        tag.className = "cap-adv";
        tag.textContent = `+${Math.round(-diff * 10) / 10}`;
        row.appendChild(tag);
      }
    }
  }

  function countMaterial(board, side) {
    let v = 0;
    for (const row of board) for (const p of row) if (p && colorOf(p) === side && typeOf(p) !== "K") v += PIECE_VALUE[typeOf(p)] / 100;
    return v;
  }

  function paintStatus() {
    const turnEl = root.querySelector("#cssTurn");
    const stEl = root.querySelector("#cssStatus");
    const status = gameStatus(state.current);
    if (status.type === "ongoing") {
      const side = state.current.toMove === "w" ? "White" : "Black";
      turnEl.textContent = `${side} to move`;
      if (inCheck(state.current)) stEl.textContent = `${side} is in check.`;
      else if (state.thinking) stEl.textContent = "Computer is thinking…";
      else stEl.textContent = `Move ${state.current.fullmove}.`;
    } else if (status.type === "checkmate") {
      const winner = status.winner === "w" ? "White" : "Black";
      turnEl.textContent = `${winner} wins`;
      stEl.textContent = `Checkmate — ${winner} wins.`;
    } else if (status.type === "stalemate") {
      turnEl.textContent = "Draw";
      stEl.textContent = "Stalemate — drawn position.";
    } else if (status.type === "draw") {
      turnEl.textContent = "Draw";
      stEl.textContent = `Draw by ${status.reason}.`;
    }
  }

  function paintLog() {
    const log = root.querySelector("#cssLog");
    log.innerHTML = "";
    const entries = state.history;
    for (let i = 0; i < entries.length; i += 2) {
      const li = document.createElement("li");
      const w = entries[i]?.san || "";
      const b = entries[i + 1]?.san || "";
      li.innerHTML = `<span class="num">${(i / 2) + 1}.</span><span class="w">${w}</span><span class="b">${b}</span>`;
      log.appendChild(li);
    }
    log.scrollTop = log.scrollHeight;
  }

  function onSquareClick(r, c) {
    if (state.pendingPromo) return;
    if (state.thinking) return;
    const status = gameStatus(state.current);
    if (status.type !== "ongoing") return;

    if (state.mode === "ai" && state.current.toMove === state.aiSide) return;

    const piece = state.current.board[r][c];
    if (state.selected) {
      const [sr, sc] = state.selected;
      if (sr === r && sc === c) {
        state.selected = null; state.legalForSelected = [];
        paint();
        return;
      }
      const candidates = state.legalForSelected.filter((m) => m.to[0] === r && m.to[1] === c);
      if (candidates.length) {
        if (candidates.length > 1 && candidates[0].promo) {
          state.pendingPromo = { from: [sr, sc], to: [r, c], options: candidates };
          showPromoChoice();
          return;
        }
        playMove(candidates[0]);
        return;
      }
      // Select a different piece if it's our color
      if (piece && colorOf(piece) === state.current.toMove) {
        state.selected = [r, c];
        state.legalForSelected = legalMoves(state.current).filter((m) => m.from[0] === r && m.from[1] === c);
        paint();
        return;
      }
      state.selected = null; state.legalForSelected = [];
      paint();
      return;
    }
    if (piece && colorOf(piece) === state.current.toMove) {
      state.selected = [r, c];
      state.legalForSelected = legalMoves(state.current).filter((m) => m.from[0] === r && m.from[1] === c);
      paint();
    }
  }

  function showPromoChoice() {
    const opts = promoOverlay.querySelector(".chess-promo-options");
    opts.innerHTML = "";
    const side = state.current.toMove;
    for (const t of ["Q", "R", "B", "N"]) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chess-promo-btn";
      btn.innerHTML = `<span class="piece p-${side}">${GLYPH[side + t]}</span>`;
      btn.addEventListener("click", () => {
        const chosen = state.pendingPromo.options.find((m) => m.promo === t);
        state.pendingPromo = null;
        promoOverlay.classList.add("hidden");
        playMove(chosen);
      });
      opts.appendChild(btn);
    }
    promoOverlay.classList.remove("hidden");
  }

  function playMove(m) {
    const san = moveText(state.current, m);
    const before = state.current;
    const after = applyMove(before, m);
    after.history = before.history.concat([positionKey(before)]);
    after.moveLog = before.moveLog.concat([san]);
    state.history.push({ before, move: m, san });
    state.current = after;
    state.selected = null;
    state.legalForSelected = [];
    paint();

    const status = gameStatus(state.current);
    if (status.type === "ongoing" && state.mode === "ai" && state.current.toMove === state.aiSide) {
      state.thinking = true;
      paintStatus();
      setTimeout(() => {
        const aiMove = pickAiMove(state.current, 2);
        state.thinking = false;
        if (aiMove) playMove(aiMove);
        else paint();
      }, 80);
    }
  }

  function reset() {
    state.current = newGame();
    state.history = [];
    state.selected = null;
    state.legalForSelected = [];
    state.pendingPromo = null;
    state.thinking = false;
    promoOverlay.classList.add("hidden");
    paint();
    if (state.mode === "ai" && state.current.toMove === state.aiSide) {
      state.thinking = true;
      paintStatus();
      setTimeout(() => {
        const aiMove = pickAiMove(state.current, 2);
        state.thinking = false;
        if (aiMove) playMove(aiMove);
        else paint();
      }, 80);
    }
  }

  function undo() {
    if (state.thinking) return;
    if (state.history.length === 0) return;
    // In AI mode, undo a full ply pair so it remains the player's turn.
    let n = 1;
    if (state.mode === "ai" && state.history.length >= 2 && state.current.toMove !== state.aiSide) n = 2;
    for (let i = 0; i < n; i++) {
      const last = state.history.pop();
      if (!last) break;
      state.current = last.before;
    }
    state.selected = null;
    state.legalForSelected = [];
    state.pendingPromo = null;
    promoOverlay.classList.add("hidden");
    paint();
  }

  // Wire controls
  root.querySelector("#cssReset").addEventListener("click", reset);
  root.querySelector("#cssUndo").addEventListener("click", undo);
  root.querySelector("#cssFlip").addEventListener("click", () => { state.flipped = !state.flipped; paint(); });
  root.querySelectorAll('input[name="cssMode"]').forEach((r) =>
    r.addEventListener("change", (e) => {
      state.mode = e.target.value;
      const sidePick = root.querySelector("#cssSidePick");
      sidePick.style.display = state.mode === "ai" ? "" : "none";
      reset();
    }),
  );
  root.querySelectorAll('input[name="cssSide"]').forEach((r) =>
    r.addEventListener("change", (e) => {
      state.aiSide = e.target.value;
      state.flipped = state.aiSide === "w";
      reset();
    }),
  );
  // Default — hide side pick until vs-AI selected
  root.querySelector("#cssSidePick").style.display = "none";

  paint();
}

export function renderChessView() {
  const view = document.createElement("div");
  view.className = "view";
  // Defer to next frame so children attach reliably
  queueMicrotask(() => makeUi(view));
  return view;
}
