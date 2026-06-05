// ============================================================
//  Tetris minigame — a self-contained, playable block stacker
//  - classic 10x20 well, 7 tetrominoes, 7-bag randomiser
//  - rotation with simple wall kicks, soft/hard drop
//  - hold piece, next-queue preview, ghost piece
//  - line clears, scoring, levels, gravity that speeds up
//  - pause + game over + best score (kept in localStorage)
//  No external state — everything lives in this module.
// ============================================================

const COLS = 10;
const ROWS = 20;
const CELL = 30;        // px per cell on the main board
const HIDDEN = 0;       // (no buffer rows needed for this sizing)

// Tetromino shapes, defined by their filled cells in a 4x4 box per rotation.
// Colours follow the classic Tetris guideline palette, brightened a touch
// to match the app's playful look.
const PIECES = {
  I: { color: "#39e0e0", cells: [[0,1],[1,1],[2,1],[3,1]] },
  O: { color: "#f5d23b", cells: [[1,0],[2,0],[1,1],[2,1]] },
  T: { color: "#c061ff", cells: [[1,0],[0,1],[1,1],[2,1]] },
  S: { color: "#5edc7e", cells: [[1,0],[2,0],[0,1],[1,1]] },
  Z: { color: "#ff5d73", cells: [[0,0],[1,0],[1,1],[2,1]] },
  J: { color: "#5c8bff", cells: [[0,0],[0,1],[1,1],[2,1]] },
  L: { color: "#ff9f43", cells: [[2,0],[0,1],[1,1],[2,1]] },
};
const TYPES = Object.keys(PIECES);

const SCORE_LINES = [0, 100, 300, 500, 800];

// Build the four rotation states of a piece by rotating its base cells
// around the centre of a 4x4 box (clockwise).
function rotations(base) {
  const states = [base.map((c) => c.slice())];
  for (let r = 1; r < 4; r++) {
    const prev = states[r - 1];
    states.push(prev.map(([x, y]) => [3 - y, x]));
  }
  return states;
}
const SHAPES = {};
for (const t of TYPES) SHAPES[t] = rotations(PIECES[t].cells);

// Simple wall-kick offsets tried in order when a rotation collides.
const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0]];

function emptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

// 7-bag randomiser: every group of 7 contains each piece exactly once.
function makeBag() {
  const bag = TYPES.slice();
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

function spawnPiece(type) {
  return { type, rot: 0, x: 3, y: 0 };
}

function pieceCells(p) {
  return SHAPES[p.type][p.rot].map(([cx, cy]) => [p.x + cx, p.y + cy]);
}

function collides(board, p) {
  for (const [x, y] of pieceCells(p)) {
    if (x < 0 || x >= COLS || y >= ROWS) return true;
    if (y >= 0 && board[y][x]) return true;
  }
  return false;
}

let stylesInjected = false;
function injectStyles() {
  if (stylesInjected) return;
  stylesInjected = true;
  const css = `
  .tetris-layout { display: flex; gap: 24px; align-items: flex-start; flex-wrap: wrap; }
  .tetris-stage { position: relative; }
  .tetris-board {
    background: rgba(20, 12, 44, 0.85);
    border-radius: var(--radius-sm);
    border: 1px solid var(--line);
    box-shadow: inset 0 2px 24px rgba(0,0,0,0.45), 0 18px 48px rgba(126,60,255,0.22);
    display: block;
  }
  .tetris-overlay {
    position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
    flex-direction: column; gap: 10px; text-align: center;
    background: rgba(14, 8, 34, 0.78); backdrop-filter: blur(3px);
    border-radius: var(--radius-sm); padding: 20px;
  }
  .tetris-overlay.hidden { display: none; }
  .tetris-overlay h3 { margin: 0; font-size: 26px; }
  .tetris-overlay p { margin: 0; color: var(--muted); font-size: 13.5px; }
  .tetris-side { display: flex; flex-direction: column; gap: 16px; width: 220px; }
  .tetris-mini { display: flex; gap: 14px; }
  .tetris-mini .panel { flex: 1; padding: 12px; }
  .tetris-mini canvas { display: block; margin: 4px auto 0; }
  .tetris-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .tetris-stat { background: rgba(255,255,255,0.04); border: 1px solid var(--line); border-radius: var(--radius-sm); padding: 10px 12px; }
  .tetris-stat .k { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
  .tetris-stat .v { font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .tetris-keys { font-size: 12.5px; color: var(--muted); line-height: 1.8; }
  .tetris-keys kbd {
    font-family: var(--font-mono); font-size: 11px; background: rgba(255,255,255,0.06);
    border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 6px; padding: 1px 6px; color: var(--text);
  }
  @media (max-width: 720px) { .tetris-side { width: 100%; } }
  `;
  const tag = document.createElement("style");
  tag.id = "tetris-styles";
  tag.textContent = css;
  document.head.appendChild(tag);
}

function bestKey() { return "axiom.tetris.best"; }
function readBest() {
  const v = Number(localStorage.getItem(bestKey()));
  return Number.isFinite(v) ? v : 0;
}

function makeUi(root) {
  injectStyles();
  root.innerHTML = "";

  const header = document.createElement("div");
  header.className = "greeting";
  header.innerHTML = `
    <div>
      <h1>Tetris</h1>
      <p>Stack the falling blocks, clear full lines, and chase your best score.</p>
    </div>`;
  root.appendChild(header);

  const layout = document.createElement("div");
  layout.className = "tetris-layout";
  root.appendChild(layout);

  // --- Board canvas + overlay ---
  const stage = document.createElement("div");
  stage.className = "tetris-stage";
  const canvas = document.createElement("canvas");
  canvas.className = "tetris-board";
  canvas.width = COLS * CELL;
  canvas.height = ROWS * CELL;
  const ctx = canvas.getContext("2d");
  stage.appendChild(canvas);

  const overlay = document.createElement("div");
  overlay.className = "tetris-overlay";
  overlay.innerHTML = `
    <h3>Ready?</h3>
    <p>Press <b>Start</b> or hit any arrow key to play.</p>`;
  stage.appendChild(overlay);
  layout.appendChild(stage);

  // --- Side panel ---
  const side = document.createElement("div");
  side.className = "tetris-side";
  side.innerHTML = `
    <div class="tetris-mini">
      <div class="panel">
        <div class="panel-head"><h3>Hold</h3></div>
        <canvas id="tetHold" width="110" height="80"></canvas>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>Next</h3></div>
        <canvas id="tetNext" width="110" height="80"></canvas>
      </div>
    </div>
    <div class="panel">
      <div class="tetris-stats">
        <div class="tetris-stat"><div class="k">Score</div><div class="v" id="tetScore">0</div></div>
        <div class="tetris-stat"><div class="k">Best</div><div class="v" id="tetBest">0</div></div>
        <div class="tetris-stat"><div class="k">Lines</div><div class="v" id="tetLines">0</div></div>
        <div class="tetris-stat"><div class="k">Level</div><div class="v" id="tetLevel">1</div></div>
      </div>
    </div>
    <div class="panel">
      <div class="panel-head"><h3>Controls</h3></div>
      <div class="tetris-keys">
        <kbd>←</kbd> <kbd>→</kbd> move &nbsp;·&nbsp; <kbd>↑</kbd> rotate<br>
        <kbd>↓</kbd> soft drop &nbsp;·&nbsp; <kbd>Space</kbd> hard drop<br>
        <kbd>C</kbd> hold &nbsp;·&nbsp; <kbd>P</kbd> pause
      </div>
      <div style="display:flex; gap:8px; margin-top:12px;">
        <button type="button" class="secondary" id="tetStart">Start</button>
        <button type="button" class="ghost" id="tetPause">Pause</button>
      </div>
    </div>`;
  layout.appendChild(side);

  const holdCanvas = side.querySelector("#tetHold");
  const nextCanvas = side.querySelector("#tetNext");
  const holdCtx = holdCanvas.getContext("2d");
  const nextCtx = nextCanvas.getContext("2d");
  const scoreEl = side.querySelector("#tetScore");
  const bestEl = side.querySelector("#tetBest");
  const linesEl = side.querySelector("#tetLines");
  const levelEl = side.querySelector("#tetLevel");
  const startBtn = side.querySelector("#tetStart");
  const pauseBtn = side.querySelector("#tetPause");

  // --- Game state ---
  const game = {
    board: emptyBoard(),
    bag: [],
    current: null,
    next: null,
    hold: null,
    canHold: true,
    score: 0,
    lines: 0,
    level: 1,
    best: readBest(),
    running: false,
    over: false,
    paused: false,
    dropTimer: 0,
    lastTime: 0,
    raf: 0,
  };

  function nextFromBag() {
    if (game.bag.length === 0) game.bag = makeBag();
    return game.bag.shift();
  }

  function dropInterval() {
    // Speeds up with level; floors at a fast-but-fair cadence.
    return Math.max(70, 800 - (game.level - 1) * 70);
  }

  function reset() {
    game.board = emptyBoard();
    game.bag = makeBag();
    game.current = spawnPiece(nextFromBag());
    game.next = nextFromBag();
    game.hold = null;
    game.canHold = true;
    game.score = 0;
    game.lines = 0;
    game.level = 1;
    game.over = false;
    game.paused = false;
    game.dropTimer = 0;
    updateStats();
  }

  function start() {
    reset();
    game.running = true;
    overlay.classList.add("hidden");
    pauseBtn.textContent = "Pause";
    game.lastTime = performance.now();
    loop(game.lastTime);
  }

  function lockPiece() {
    for (const [x, y] of pieceCells(game.current)) {
      if (y >= 0) game.board[y][x] = PIECES[game.current.type].color;
    }
    clearLines();
    // Spawn next piece; game over if it immediately collides.
    game.current = spawnPiece(game.next);
    game.next = nextFromBag();
    game.canHold = true;
    if (collides(game.board, game.current)) endGame();
  }

  function clearLines() {
    let cleared = 0;
    for (let y = ROWS - 1; y >= 0; y--) {
      if (game.board[y].every((c) => c)) {
        game.board.splice(y, 1);
        game.board.unshift(Array(COLS).fill(null));
        cleared++;
        y++; // re-check the same row index after the shift
      }
    }
    if (cleared > 0) {
      game.lines += cleared;
      game.score += SCORE_LINES[cleared] * game.level;
      game.level = Math.floor(game.lines / 10) + 1;
      updateStats();
    }
  }

  function endGame() {
    game.over = true;
    game.running = false;
    if (game.score > game.best) {
      game.best = game.score;
      localStorage.setItem(bestKey(), String(game.best));
    }
    updateStats();
    overlay.innerHTML = `
      <h3>Game over</h3>
      <p>Score <b>${game.score.toLocaleString()}</b> · ${game.lines} lines</p>
      <p>Press <b>Start</b> to try again.</p>`;
    overlay.classList.remove("hidden");
  }

  function move(dx) {
    const test = { ...game.current, x: game.current.x + dx };
    if (!collides(game.board, test)) { game.current = test; draw(); }
  }

  function rotate() {
    const test = { ...game.current, rot: (game.current.rot + 1) % 4 };
    for (const [kx, ky] of KICKS) {
      const k = { ...test, x: test.x + kx, y: test.y + ky };
      if (!collides(game.board, k)) { game.current = k; draw(); return; }
    }
  }

  function softDrop() {
    const test = { ...game.current, y: game.current.y + 1 };
    if (!collides(game.board, test)) {
      game.current = test;
      game.score += 1;
      updateStats();
    } else {
      lockPiece();
    }
    game.dropTimer = 0;
    draw();
  }

  function hardDrop() {
    let dist = 0;
    while (!collides(game.board, { ...game.current, y: game.current.y + 1 })) {
      game.current.y++;
      dist++;
    }
    game.score += dist * 2;
    lockPiece();
    game.dropTimer = 0;
    draw();
    updateStats();
  }

  function holdPiece() {
    if (!game.canHold) return;
    const cur = game.current.type;
    if (game.hold === null) {
      game.hold = cur;
      game.current = spawnPiece(game.next);
      game.next = nextFromBag();
    } else {
      game.current = spawnPiece(game.hold);
      game.hold = cur;
    }
    game.canHold = false;
    if (collides(game.board, game.current)) endGame();
    draw();
  }

  function togglePause() {
    if (!game.running || game.over) return;
    game.paused = !game.paused;
    pauseBtn.textContent = game.paused ? "Resume" : "Pause";
    if (game.paused) {
      overlay.innerHTML = `<h3>Paused</h3><p>Press <b>P</b> or Resume to continue.</p>`;
      overlay.classList.remove("hidden");
    } else {
      overlay.classList.add("hidden");
      game.lastTime = performance.now();
      loop(game.lastTime);
    }
  }

  function updateStats() {
    scoreEl.textContent = game.score.toLocaleString();
    bestEl.textContent = game.best.toLocaleString();
    linesEl.textContent = game.lines;
    levelEl.textContent = game.level;
    drawPreview(nextCtx, nextCanvas, game.next);
    drawPreview(holdCtx, holdCanvas, game.hold);
  }

  // --- Drawing ---
  function cellRect(c, x, y, color, size = CELL, alpha = 1) {
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.fillRect(x + 1, y + 1, size - 2, size - 2);
    // glossy top edge for a little depth
    c.fillStyle = "rgba(255,255,255,0.18)";
    c.fillRect(x + 1, y + 1, size - 2, Math.max(2, size * 0.18));
    c.globalAlpha = 1;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // grid
    ctx.strokeStyle = "rgba(255,255,255,0.04)";
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, canvas.height); ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(canvas.width, y * CELL); ctx.stroke();
    }
    // settled blocks
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (game.board[y][x]) cellRect(ctx, x * CELL, y * CELL, game.board[y][x]);
      }
    }
    if (game.current && game.running) {
      // ghost piece
      const ghost = { ...game.current };
      while (!collides(game.board, { ...ghost, y: ghost.y + 1 })) ghost.y++;
      for (const [x, y] of pieceCells(ghost)) {
        if (y >= 0) cellRect(ctx, x * CELL, y * CELL, PIECES[game.current.type].color, CELL, 0.22);
      }
      // active piece
      for (const [x, y] of pieceCells(game.current)) {
        if (y >= 0) cellRect(ctx, x * CELL, y * CELL, PIECES[game.current.type].color);
      }
    }
  }

  function drawPreview(c, cv, type) {
    c.clearRect(0, 0, cv.width, cv.height);
    if (!type) return;
    const cells = PIECES[type].cells;
    const xs = cells.map((p) => p[0]), ys = cells.map((p) => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const w = maxX - minX + 1, h = maxY - minY + 1;
    const s = 18;
    const ox = (cv.width - w * s) / 2 - minX * s;
    const oy = (cv.height - h * s) / 2 - minY * s;
    for (const [x, y] of cells) cellRect(c, ox + x * s, oy + y * s, PIECES[type].color, s);
  }

  function loop(now) {
    if (!game.running || game.paused) return;
    const dt = now - game.lastTime;
    game.lastTime = now;
    game.dropTimer += dt;
    if (game.dropTimer >= dropInterval()) {
      game.dropTimer = 0;
      const test = { ...game.current, y: game.current.y + 1 };
      if (!collides(game.board, test)) game.current = test;
      else lockPiece();
    }
    draw();
    if (game.running) game.raf = requestAnimationFrame(loop);
  }

  // --- Input ---
  function onKey(e) {
    if (!root.isConnected) { window.removeEventListener("keydown", onKey); return; }
    const k = e.key;
    if (k === "p" || k === "P") { togglePause(); e.preventDefault(); return; }
    if (!game.running) {
      if (k.startsWith("Arrow")) { start(); e.preventDefault(); }
      return;
    }
    if (game.paused || game.over) return;
    switch (k) {
      case "ArrowLeft": move(-1); e.preventDefault(); break;
      case "ArrowRight": move(1); e.preventDefault(); break;
      case "ArrowUp": case "x": case "X": rotate(); e.preventDefault(); break;
      case "ArrowDown": softDrop(); e.preventDefault(); break;
      case " ": hardDrop(); e.preventDefault(); break;
      case "c": case "C": holdPiece(); e.preventDefault(); break;
    }
  }
  window.addEventListener("keydown", onKey);

  startBtn.addEventListener("click", () => { startBtn.blur(); start(); });
  pauseBtn.addEventListener("click", () => { pauseBtn.blur(); togglePause(); });

  updateStats();
  draw();
}

export function renderTetrisView() {
  const view = document.createElement("div");
  view.className = "view";
  queueMicrotask(() => makeUi(view));
  return view;
}
