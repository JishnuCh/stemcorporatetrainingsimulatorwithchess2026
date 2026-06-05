// ============================================================
//  Monopoly minigame — a self-contained, playable board game
//  - classic 40-space board (custom playful street names)
//  - 2–4 players, any mix of humans and a simple CPU
//  - dice + doubles (roll again, 3 doubles = jail)
//  - buy / decline (decline = quick auction), pay rent
//  - colour-group monopolies + build houses & hotels
//  - jail, taxes, GO salary, Chance / Community deck
//  - bankruptcy + last-player-standing win
//  No external state — everything lives in this module.
// ============================================================

const START_CASH = 1500;
const GO_SALARY = 200;
const JAIL_FINE = 50;
const MAX_HOUSES = 5; // 5 == hotel

const TOKENS = ["🦊", "🐢", "🚀", "🎩", "🐉", "🌵"];
const COLORS = {
  brown:   "#9c6b4f",
  sky:     "#7ec8ef",
  pink:    "#e879b9",
  orange:  "#f2974a",
  red:     "#ef5f6b",
  yellow:  "#f5d27a",
  green:   "#5edc9e",
  blue:    "#7b8cff",
  rail:    "#c5cce5",
  util:    "#b6f0d4",
};

// Each board space. type: go | prop | rail | util | tax | chance | chest | jail | parking | gotojail
// prop rent = [base, h1, h2, h3, h4, hotel]
const BOARD = [
  { name: "GO", type: "go" },
  { name: "Mossback Lane",   type: "prop", group: "brown", price: 60,  rent: [2,10,30,90,160,250], house: 50 },
  { name: "Community Chest", type: "chest" },
  { name: "Tinker Row",      type: "prop", group: "brown", price: 60,  rent: [4,20,60,180,320,450], house: 50 },
  { name: "Income Tax",      type: "tax", amount: 200 },
  { name: "Harborline Rail", type: "rail", price: 200 },
  { name: "Dewdrop Court",   type: "prop", group: "sky", price: 100, rent: [6,30,90,270,400,550], house: 50 },
  { name: "Chance",          type: "chance" },
  { name: "Pebble Walk",     type: "prop", group: "sky", price: 100, rent: [6,30,90,270,400,550], house: 50 },
  { name: "Lantern Way",     type: "prop", group: "sky", price: 120, rent: [8,40,100,300,450,600], house: 50 },
  { name: "Jail / Visiting", type: "jail" },
  { name: "Sunflower Street",type: "prop", group: "pink", price: 140, rent: [10,50,150,450,625,750], house: 100 },
  { name: "Brightwire Power",type: "util", price: 150 },
  { name: "Marigold Mews",   type: "prop", group: "pink", price: 140, rent: [10,50,150,450,625,750], house: 100 },
  { name: "Copper Crescent", type: "prop", group: "pink", price: 160, rent: [12,60,180,500,700,900], house: 100 },
  { name: "Ridgeline Rail",  type: "rail", price: 200 },
  { name: "Amber Alley",     type: "prop", group: "orange", price: 180, rent: [14,70,200,550,750,950], house: 100 },
  { name: "Community Chest", type: "chest" },
  { name: "Ember Row",       type: "prop", group: "orange", price: 180, rent: [14,70,200,550,750,950], house: 100 },
  { name: "Foxglove Road",   type: "prop", group: "orange", price: 200, rent: [16,80,220,600,800,1000], house: 100 },
  { name: "Free Parking",    type: "parking" },
  { name: "Crimson Court",   type: "prop", group: "red", price: 220, rent: [18,90,250,700,875,1050], house: 150 },
  { name: "Chance",          type: "chance" },
  { name: "Garnet Grove",    type: "prop", group: "red", price: 220, rent: [18,90,250,700,875,1050], house: 150 },
  { name: "Ruby Run",        type: "prop", group: "red", price: 240, rent: [20,100,300,750,925,1100], house: 150 },
  { name: "Junction Rail",   type: "rail", price: 200 },
  { name: "Honeycomb Hill",  type: "prop", group: "yellow", price: 260, rent: [22,110,330,800,975,1150], house: 150 },
  { name: "Saffron Square",  type: "prop", group: "yellow", price: 260, rent: [22,110,330,800,975,1150], house: 150 },
  { name: "Springwell Water",type: "util", price: 150 },
  { name: "Goldleaf Gardens",type: "prop", group: "yellow", price: 280, rent: [24,120,360,850,1025,1200], house: 150 },
  { name: "Go To Jail",      type: "gotojail" },
  { name: "Fernwood Place",  type: "prop", group: "green", price: 300, rent: [26,130,390,900,1100,1275], house: 200 },
  { name: "Thornfield Trail",type: "prop", group: "green", price: 300, rent: [26,130,390,900,1100,1275], house: 200 },
  { name: "Community Chest", type: "chest" },
  { name: "Willowmere Walk", type: "prop", group: "green", price: 320, rent: [28,150,450,1000,1200,1400], house: 200 },
  { name: "Skyloft Rail",    type: "rail", price: 200 },
  { name: "Chance",          type: "chance" },
  { name: "Aurora Avenue",   type: "prop", group: "blue", price: 350, rent: [35,175,500,1100,1300,1500], house: 200 },
  { name: "Luxury Tax",      type: "tax", amount: 100 },
  { name: "Stardust Square", type: "prop", group: "blue", price: 400, rent: [50,200,600,1400,1700,2000], house: 200 },
];

const GROUP_ORDER = ["brown","sky","pink","orange","red","yellow","green","blue"];
const groupSize = (g) => BOARD.filter((s) => s.type === "prop" && s.group === g).length;

const CHANCE = [
  { text: "Advance to GO. Collect $200.", act: (g, p) => moveTo(g, p, 0, true) },
  { text: "Take a ride to Harborline Rail.", act: (g, p) => moveTo(g, p, 5, true) },
  { text: "Advance to Aurora Avenue.", act: (g, p) => moveTo(g, p, 37, true) },
  { text: "Bank pays you a dividend of $50.", act: (g, p) => credit(g, p, 50) },
  { text: "Go directly to Jail. Do not pass GO.", act: (g, p) => sendToJail(g, p) },
  { text: "Speeding fine. Pay $15.", act: (g, p) => debit(g, p, 15) },
  { text: "Your building loan matures. Collect $150.", act: (g, p) => credit(g, p, 150) },
  { text: "Advance to Goldleaf Gardens.", act: (g, p) => moveTo(g, p, 29, true) },
  { text: "Make general repairs: $25 per house, $100 per hotel.", act: (g, p) => repairs(g, p, 25, 100) },
  { text: "Get out of Jail — keep this card.", act: (g, p) => { p.jailCards++; } },
];

const CHEST = [
  { text: "Advance to GO. Collect $200.", act: (g, p) => moveTo(g, p, 0, true) },
  { text: "Bank error in your favor. Collect $200.", act: (g, p) => credit(g, p, 200) },
  { text: "Doctor's fee. Pay $50.", act: (g, p) => debit(g, p, 50) },
  { text: "From a sale, you get $45.", act: (g, p) => credit(g, p, 45) },
  { text: "Go directly to Jail. Do not pass GO.", act: (g, p) => sendToJail(g, p) },
  { text: "Holiday fund matures. Collect $100.", act: (g, p) => credit(g, p, 100) },
  { text: "Income tax refund. Collect $20.", act: (g, p) => credit(g, p, 20) },
  { text: "Pay hospital fees of $100.", act: (g, p) => debit(g, p, 100) },
  { text: "Street repairs: $40 per house, $115 per hotel.", act: (g, p) => repairs(g, p, 40, 115) },
  { text: "Get out of Jail — keep this card.", act: (g, p) => { p.jailCards++; } },
];

// ---------- pure-ish helpers operating on game state ----------
let UI = null; // active ui handle for re-paint after async card effects

function credit(g, p, amount) { p.cash += amount; }
function debit(g, p, amount) {
  p.cash -= amount;
  // bankruptcy is resolved after the action settles, in resolveDebts()
}
function moveTo(g, p, pos, collectGo) {
  if (collectGo && pos <= p.pos) credit(g, p, GO_SALARY);
  p.pos = pos;
  g.pendingLand = true;
}
function sendToJail(g, p) {
  p.pos = 10; p.inJail = true; p.jailTurns = 0;
  g.pendingLand = false; g.rolledDoubles = false;
}
function repairs(g, p, perHouse, perHotel) {
  let cost = 0;
  for (let i = 0; i < 40; i++) {
    if (g.owner[i] === p.id && g.houses[i] > 0) {
      if (g.houses[i] === MAX_HOUSES) cost += perHotel;
      else cost += g.houses[i] * perHouse;
    }
  }
  debit(g, p, cost);
}

function railsOwned(g, ownerId) {
  let n = 0;
  for (let i = 0; i < 40; i++) if (BOARD[i].type === "rail" && g.owner[i] === ownerId) n++;
  return n;
}
function utilsOwned(g, ownerId) {
  let n = 0;
  for (let i = 0; i < 40; i++) if (BOARD[i].type === "util" && g.owner[i] === ownerId) n++;
  return n;
}
function ownsGroup(g, ownerId, group) {
  for (let i = 0; i < 40; i++) {
    const s = BOARD[i];
    if (s.type === "prop" && s.group === group && g.owner[i] !== ownerId) return false;
  }
  return true;
}
function rentFor(g, pos, roller, diceSum) {
  const s = BOARD[pos];
  const ownerId = g.owner[pos];
  if (ownerId == null || ownerId === roller.id) return 0;
  if (g.mortgaged[pos]) return 0;
  if (s.type === "rail") return [0, 25, 50, 100, 200][railsOwned(g, ownerId)];
  if (s.type === "util") return (utilsOwned(g, ownerId) === 2 ? 10 : 4) * diceSum;
  if (s.type === "prop") {
    const h = g.houses[pos];
    if (h > 0) return s.rent[h];
    // unimproved: double rent if owner holds the full colour group
    const base = s.rent[0];
    return ownsGroup(g, ownerId, s.group) ? base * 2 : base;
  }
  return 0;
}

function netWorth(g, p) {
  let w = p.cash;
  for (let i = 0; i < 40; i++) {
    if (g.owner[i] === p.id) {
      const s = BOARD[i];
      w += g.mortgaged[i] ? Math.floor(s.price / 2) : s.price;
      if (g.houses[i] > 0) w += g.houses[i] * (s.house || 0);
    }
  }
  return w;
}

// ============================================================
//  RENDER
// ============================================================
export function renderMonopolyView() {
  const view = document.createElement("div");
  view.className = "view";
  queueMicrotask(() => makeUi(view));
  return view;
}

function makeUi(root) {
  // Reuse the previous lobby selection if the player comes back to the view.
  const setup = { players: [
    { name: "You",   human: true },
    { name: "CPU",   human: false },
  ] };

  let game = null;
  UI = { root };

  root.innerHTML = "";
  root.classList.add("mono-view");

  const header = document.createElement("div");
  header.className = "greeting";
  header.innerHTML = `
    <div>
      <h1>Monopoly</h1>
      <p>Roll, wheel, and deal your way around the block. Buy streets, stack houses, and bankrupt your rivals — play a friend on the same screen or take on the CPU.</p>
    </div>
  `;
  root.appendChild(header);

  const stage = document.createElement("div");
  stage.className = "mono-stage";
  root.appendChild(stage);

  function renderLobby() {
    game = null;
    stage.innerHTML = "";
    const lobby = document.createElement("div");
    lobby.className = "panel mono-lobby";
    lobby.innerHTML = `<div class="panel-head"><h3>New game</h3><span class="rank">2–4 players</span></div>`;
    const list = document.createElement("div");
    list.className = "mono-lobby-list";
    lobby.appendChild(list);

    function paintList() {
      list.innerHTML = "";
      setup.players.forEach((pl, i) => {
        const row = document.createElement("div");
        row.className = "mono-lobby-row";
        row.innerHTML = `
          <span class="mono-token">${TOKENS[i]}</span>
          <input class="mono-name" type="text" value="${pl.name.replace(/"/g, "&quot;")}" maxlength="14" />
          <div class="mono-seg">
            <button type="button" data-kind="human" class="${pl.human ? "on" : ""}">Human</button>
            <button type="button" data-kind="cpu" class="${pl.human ? "" : "on"}">CPU</button>
          </div>
          <button type="button" class="ghost icon mono-remove" title="Remove" ${setup.players.length <= 2 ? "disabled" : ""}>✕</button>
        `;
        row.querySelector(".mono-name").addEventListener("input", (e) => { pl.name = e.target.value || `Player ${i+1}`; });
        row.querySelectorAll(".mono-seg button").forEach((b) =>
          b.addEventListener("click", () => { pl.human = b.dataset.kind === "human"; paintList(); }));
        row.querySelector(".mono-remove").addEventListener("click", () => {
          if (setup.players.length > 2) { setup.players.splice(i, 1); paintList(); }
        });
        list.appendChild(row);
      });
    }
    paintList();

    const actions = document.createElement("div");
    actions.className = "mono-lobby-actions";
    const addBtn = document.createElement("button");
    addBtn.className = "ghost"; addBtn.textContent = "+ Add player";
    addBtn.addEventListener("click", () => {
      if (setup.players.length < 4) {
        setup.players.push({ name: `Player ${setup.players.length + 1}`, human: false });
        paintList();
      }
    });
    const startBtn = document.createElement("button");
    startBtn.className = "primary"; startBtn.textContent = "Start game";
    startBtn.addEventListener("click", () => { startGame(); });
    actions.append(addBtn, startBtn);
    lobby.appendChild(actions);
    stage.appendChild(lobby);
  }

  function startGame() {
    game = newGame(setup.players);
    renderBoard();
    paintAll();
    log(game, `Game on — ${game.players[0].name} rolls first.`);
    paintLog();
    maybeAutoplay();
  }

  // ---------- board / panel scaffolding ----------
  let boardEl, panelEl;
  function renderBoard() {
    stage.innerHTML = "";
    const layout = document.createElement("div");
    layout.className = "mono-layout";

    boardEl = document.createElement("div");
    boardEl.className = "mono-board";
    // 40 perimeter cells
    for (let i = 0; i < 40; i++) {
      const s = BOARD[i];
      const cell = document.createElement("div");
      cell.className = `mono-cell pos-${i} type-${s.type}`;
      const [r, c] = cellGrid(i);
      cell.style.gridRow = r;
      cell.style.gridColumn = c;
      cell.dataset.pos = i;
      const bar = (s.type === "prop")
        ? `<span class="mono-band" style="background:${COLORS[s.group]}"></span>` : "";
      const price = (s.price != null) ? `<span class="mono-price">$${s.price}</span>` : "";
      cell.innerHTML = `
        ${bar}
        <span class="mono-cell-name">${cornerOr(s)}</span>
        ${price}
        <span class="mono-houses" data-houses></span>
        <span class="mono-owner" data-owner></span>
        <span class="mono-tokens" data-tokens></span>
      `;
      cell.addEventListener("click", () => onCellClick(i));
      boardEl.appendChild(cell);
    }
    // centre
    const center = document.createElement("div");
    center.className = "mono-center";
    center.innerHTML = `
      <div class="mono-logo">MONOPOLY</div>
      <div class="mono-dice" data-dice>
        <span class="die" data-d0>·</span>
        <span class="die" data-d1>·</span>
      </div>
      <div class="mono-banner" data-banner>Roll to begin.</div>
    `;
    boardEl.appendChild(center);

    panelEl = document.createElement("div");
    panelEl.className = "mono-side";
    panelEl.innerHTML = `
      <div class="panel mono-panel">
        <div class="panel-head"><h3>Players</h3><span class="rank" data-turnlabel></span></div>
        <div class="mono-players" data-players></div>
      </div>
      <div class="panel mono-panel">
        <div class="panel-head"><h3>Turn</h3></div>
        <div class="mono-actions" data-actions></div>
      </div>
      <div class="panel mono-panel">
        <div class="panel-head"><h3>Log</h3><button type="button" class="ghost compact" data-newgame>New game</button></div>
        <ol class="mono-log" data-log></ol>
      </div>
    `;

    layout.append(boardEl, panelEl);
    stage.appendChild(layout);

    panelEl.querySelector("[data-newgame]").addEventListener("click", renderLobby);
  }

  // ---------- paint ----------
  function paintAll() { paintBoard(); paintPlayers(); paintActions(); paintBanner(); }

  function paintBoard() {
    for (let i = 0; i < 40; i++) {
      const cell = boardEl.querySelector(`.mono-cell.pos-${i}`);
      if (!cell) continue;
      const ownerId = game.owner[i];
      const ownerEl = cell.querySelector("[data-owner]");
      if (ownerId != null) {
        const pl = game.players[ownerId];
        ownerEl.textContent = pl.token;
        ownerEl.style.opacity = game.mortgaged[i] ? "0.35" : "1";
        cell.classList.toggle("mortgaged", !!game.mortgaged[i]);
      } else {
        ownerEl.textContent = "";
        cell.classList.remove("mortgaged");
      }
      const hEl = cell.querySelector("[data-houses]");
      const h = game.houses[i];
      hEl.textContent = h === MAX_HOUSES ? "🏨" : "🏠".repeat(h);

      const tEl = cell.querySelector("[data-tokens]");
      tEl.innerHTML = "";
      game.players.forEach((pl) => {
        if (!pl.bankrupt && pl.pos === i) {
          const t = document.createElement("span");
          t.className = "mono-pawn" + (pl.id === game.turn ? " active" : "");
          t.textContent = pl.token;
          tEl.appendChild(t);
        }
      });
      cell.classList.toggle("is-here", game.players.some((p) => !p.bankrupt && p.pos === i));
    }
  }

  function paintPlayers() {
    const wrap = panelEl.querySelector("[data-players]");
    wrap.innerHTML = "";
    game.players.forEach((pl) => {
      const card = document.createElement("div");
      card.className = "mono-pcard" + (pl.id === game.turn ? " active" : "") + (pl.bankrupt ? " out" : "");
      const groups = GROUP_ORDER.filter((grp) => ownsGroup(game, pl.id, grp)).map((grp) =>
        `<span class="mono-chip" style="background:${COLORS[grp]}" title="${grp} monopoly"></span>`).join("");
      card.innerHTML = `
        <span class="mono-token big">${pl.token}</span>
        <div class="mono-pinfo">
          <div class="mono-pname">${escapeHtml(pl.name)} ${pl.human ? "" : '<span class="mono-cpu">CPU</span>'}</div>
          <div class="mono-pmeta">${pl.bankrupt ? "Bankrupt" : "$" + pl.cash.toLocaleString()}${pl.inJail ? " · 🔒 Jail" : ""}${pl.jailCards ? " · 🎟️" + pl.jailCards : ""}</div>
        </div>
        <div class="mono-pgroups">${groups}</div>
      `;
      wrap.appendChild(card);
    });
    panelEl.querySelector("[data-turnlabel]").textContent =
      game.over ? "Game over" : `${game.players[game.turn].name}'s turn`;
  }

  function paintBanner(msg) {
    const banner = boardEl?.querySelector("[data-banner]");
    if (banner && msg != null) banner.textContent = msg;
  }
  function paintDice() {
    const faces = ["·","⚀","⚁","⚂","⚃","⚄","⚅"];
    boardEl.querySelector("[data-d0]").textContent = faces[game.dice[0]] || "·";
    boardEl.querySelector("[data-d1]").textContent = faces[game.dice[1]] || "·";
  }

  function paintActions() {
    const wrap = panelEl.querySelector("[data-actions]");
    wrap.innerHTML = "";
    if (game.over) {
      const winner = game.players.find((p) => !p.bankrupt);
      const done = document.createElement("div");
      done.className = "mono-gameover";
      done.innerHTML = `<div class="mono-winline">🏆 ${escapeHtml(winner ? winner.name : "Nobody")} wins!</div>`;
      const again = document.createElement("button");
      again.className = "primary"; again.textContent = "Play again";
      again.addEventListener("click", renderLobby);
      done.appendChild(again);
      wrap.appendChild(done);
      return;
    }
    const p = game.players[game.turn];
    if (!p.human) {
      const note = document.createElement("div");
      note.className = "mono-thinking";
      note.textContent = `${p.name} is taking their turn…`;
      wrap.appendChild(note);
      return;
    }

    // Human controls depend on phase.
    if (game.phase === "preroll") {
      if (p.inJail) {
        const info = document.createElement("div");
        info.className = "mono-actnote";
        info.textContent = `In jail (turn ${p.jailTurns + 1}/3). Roll for doubles, pay $${JAIL_FINE}, or use a card.`;
        wrap.appendChild(info);
        wrap.appendChild(button("Roll for doubles", "secondary", () => rollDice()));
        if (p.cash >= JAIL_FINE) wrap.appendChild(button(`Pay $${JAIL_FINE}`, "ghost", () => payJail()));
        if (p.jailCards > 0) wrap.appendChild(button("Use card 🎟️", "ghost", () => useJailCard()));
      } else {
        wrap.appendChild(button("Roll dice 🎲", "primary", () => rollDice()));
      }
      addManageButton(wrap, p);
    } else if (game.phase === "buy") {
      const s = BOARD[p.pos];
      const info = document.createElement("div");
      info.className = "mono-actnote";
      info.innerHTML = `<strong>${s.name}</strong> is unowned — $${s.price}.`;
      wrap.appendChild(info);
      if (p.cash >= s.price) wrap.appendChild(button(`Buy for $${s.price}`, "primary", () => buyCurrent()));
      wrap.appendChild(button("Auction it", "ghost", () => auctionCurrent()));
      addManageButton(wrap, p);
    } else if (game.phase === "postroll") {
      if (game.rolledDoubles && !p.inJail) {
        wrap.appendChild(button("Roll again (doubles) 🎲", "primary", () => rollDice()));
      } else {
        wrap.appendChild(button("End turn", "primary", () => endTurn()));
      }
      addManageButton(wrap, p);
    }
  }

  function addManageButton(wrap, p) {
    // Build/sell/mortgage manager — only meaningful if the player owns property.
    const ownsAny = game.owner.some((o) => o === p.id);
    if (!ownsAny) return;
    wrap.appendChild(button("Manage properties", "ghost", () => openManage(p)));
  }

  function button(label, kind, fn) {
    const b = document.createElement("button");
    b.className = kind; b.textContent = label;
    b.addEventListener("click", fn);
    return b;
  }

  function paintLogEl() { paintLog(); }

  // ---------- turn flow ----------
  function rollDice() {
    const p = game.players[game.turn];
    const d0 = 1 + Math.floor(Math.random() * 6);
    const d1 = 1 + Math.floor(Math.random() * 6);
    game.dice = [d0, d1];
    paintDice();
    const sum = d0 + d1;
    const isDouble = d0 === d1;

    if (p.inJail) {
      if (isDouble) {
        log(game, `${p.name} rolls ${d0}+${d1} — out of jail!`);
        p.inJail = false; p.jailTurns = 0;
        advance(p, sum, false); // doubles used to escape; don't roll again
        return;
      }
      p.jailTurns++;
      if (p.jailTurns >= 3) {
        log(game, `${p.name} fails the third roll — pays $${JAIL_FINE} and moves.`);
        debit(game, p, JAIL_FINE);
        p.inJail = false; p.jailTurns = 0;
        if (!resolveDebts(p)) return;
        advance(p, sum, false);
      } else {
        log(game, `${p.name} rolls ${d0}+${d1} — stays in jail.`);
        game.phase = "postroll"; game.rolledDoubles = false;
        finishStep();
      }
      return;
    }

    if (isDouble) {
      game.doublesCount++;
      if (game.doublesCount >= 3) {
        log(game, `${p.name} rolls a third double — off to jail!`);
        sendToJail(game, p);
        game.doublesCount = 0;
        game.phase = "postroll"; game.rolledDoubles = false;
        finishStep();
        return;
      }
    }
    game.rolledDoubles = isDouble;
    log(game, `${p.name} rolls ${d0}+${d1}${isDouble ? " (double)" : ""}.`);
    advance(p, sum, true);
  }

  function advance(p, steps, allowGo) {
    const before = p.pos;
    p.pos = (p.pos + steps) % 40;
    if (allowGo && p.pos < before) { credit(game, p, GO_SALARY); log(game, `${p.name} passes GO (+$${GO_SALARY}).`); }
    paintBoard(); paintPlayers();
    resolveLanding(p);
  }

  function resolveLanding(p) {
    const s = BOARD[p.pos];
    paintBanner(`${p.name} lands on ${s.name}.`);
    game.phase = "postroll";

    if (s.type === "go" || s.type === "jail" || s.type === "parking") {
      finishStep(); return;
    }
    if (s.type === "gotojail") {
      log(game, `${p.name} is sent to jail.`);
      sendToJail(game, p); game.rolledDoubles = false;
      finishStep(); return;
    }
    if (s.type === "tax") {
      log(game, `${p.name} pays ${s.name} of $${s.amount}.`);
      debit(game, p, s.amount);
      if (!resolveDebts(p)) return;
      finishStep(); return;
    }
    if (s.type === "chance" || s.type === "chest") {
      drawCard(p, s.type); return;
    }
    // property / rail / util
    const ownerId = game.owner[p.pos];
    if (ownerId == null) {
      game.phase = "buy";
      paintActions();
      maybeAutoplay();
      return;
    }
    if (ownerId === p.id) { finishStep(); return; }
    if (game.mortgaged[p.pos]) { log(game, `${s.name} is mortgaged — no rent.`); finishStep(); return; }
    // pay rent
    const sum = game.dice[0] + game.dice[1];
    const rent = rentFor(game, p.pos, p, sum);
    const owner = game.players[ownerId];
    log(game, `${p.name} pays $${rent} rent to ${owner.name} (${s.name}).`);
    p.cash -= rent; owner.cash += rent;
    paintPlayers();
    if (!resolveDebts(p, owner)) return;
    finishStep();
  }

  function drawCard(p, kind) {
    const deck = kind === "chance" ? CHANCE : CHEST;
    const card = deck[Math.floor(Math.random() * deck.length)];
    const label = kind === "chance" ? "Chance" : "Community Chest";
    showCard(label, card.text, () => {
      log(game, `${label}: ${card.text}`);
      card.act(game, p);
      paintBoard(); paintPlayers();
      if (!resolveDebts(p)) return;
      if (game.pendingLand) {
        game.pendingLand = false;
        // landed on a new square via the card — resolve that square too
        resolveLanding(p);
      } else {
        finishStep();
      }
    });
  }

  // Called once a landing is fully resolved; decides next available action.
  function finishStep() {
    if (game.over) { paintAll(); return; }
    const p = game.players[game.turn];
    if (p.inJail) { game.rolledDoubles = false; }
    game.phase = "postroll";
    paintAll();
    paintLog();
    maybeAutoplay();
  }

  function endTurn() {
    game.doublesCount = 0;
    game.rolledDoubles = false;
    // advance to next non-bankrupt player
    let n = game.turn;
    for (let i = 0; i < game.players.length; i++) {
      n = (n + 1) % game.players.length;
      if (!game.players[n].bankrupt) break;
    }
    game.turn = n;
    game.phase = "preroll";
    paintAll();
    paintLog();
    maybeAutoplay();
  }

  // ---------- buying / auction ----------
  function buyCurrent() {
    const p = game.players[game.turn];
    const s = BOARD[p.pos];
    if (p.cash < s.price) return;
    p.cash -= s.price;
    game.owner[p.pos] = p.id;
    log(game, `${p.name} buys ${s.name} for $${s.price}.`);
    game.phase = "postroll";
    paintAll(); paintLog();
    maybeAutoplay();
  }

  function auctionCurrent() {
    const pos = game.players[game.turn].pos;
    const s = BOARD[pos];
    // Simple sealed bid: each solvent player offers a heuristic value; highest wins.
    let best = { id: null, bid: 0 };
    game.players.forEach((pl) => {
      if (pl.bankrupt) return;
      let bid;
      if (pl.human) {
        const ans = window.prompt(`Auction — ${s.name} ($${s.price} list). ${pl.name}, enter a bid (0 to pass). Cash: $${pl.cash}.`, "0");
        bid = Math.max(0, Math.min(pl.cash, parseInt(ans, 10) || 0));
      } else {
        const want = aiValue(s);
        bid = Math.min(pl.cash, want > best.bid ? Math.min(want, Math.round(s.price * (0.6 + Math.random() * 0.5))) : 0);
        if (pl.cash < 100) bid = 0;
      }
      if (bid > best.bid) best = { id: pl.id, bid };
    });
    if (best.id != null && best.bid > 0) {
      const w = game.players[best.id];
      w.cash -= best.bid; game.owner[pos] = w.id;
      log(game, `${w.name} wins the auction for ${s.name} at $${best.bid}.`);
    } else {
      log(game, `${s.name} draws no bids — stays with the bank.`);
    }
    game.phase = "postroll";
    paintAll(); paintLog();
    maybeAutoplay();
  }

  // ---------- jail ----------
  function payJail() {
    const p = game.players[game.turn];
    if (p.cash < JAIL_FINE) return;
    debit(game, p, JAIL_FINE);
    p.inJail = false; p.jailTurns = 0;
    log(game, `${p.name} pays $${JAIL_FINE} to leave jail.`);
    if (!resolveDebts(p)) return;
    paintActions();
    // still needs to roll to move
  }
  function useJailCard() {
    const p = game.players[game.turn];
    if (p.jailCards <= 0) return;
    p.jailCards--; p.inJail = false; p.jailTurns = 0;
    log(game, `${p.name} uses a Get Out of Jail card.`);
    paintAll();
  }

  // ---------- property management (build / mortgage / sell) ----------
  function openManage(p) {
    const back = document.createElement("div");
    back.className = "mono-modal-back";
    const card = document.createElement("div");
    card.className = "mono-modal";
    card.innerHTML = `<div class="mono-modal-head"><h3>${escapeHtml(p.name)} — properties</h3><button type="button" class="ghost icon" data-close>✕</button></div>`;
    const body = document.createElement("div");
    body.className = "mono-modal-body";
    card.appendChild(body);

    function paintManage() {
      body.innerHTML = "";
      const owned = [];
      for (let i = 0; i < 40; i++) if (game.owner[i] === p.id) owned.push(i);
      if (!owned.length) { body.innerHTML = `<p class="muted">No properties yet.</p>`; return; }
      owned.sort((a, b) => a - b).forEach((pos) => {
        const s = BOARD[pos];
        const row = document.createElement("div");
        row.className = "mono-mrow";
        const canBuild = s.type === "prop" && ownsGroup(game, p.id, s.group) && !game.mortgaged[pos]
          && game.houses[pos] < MAX_HOUSES && p.cash >= s.house && evenBuildOk(pos, +1);
        const canSell = s.type === "prop" && game.houses[pos] > 0 && evenBuildOk(pos, -1);
        const groupClear = s.type !== "prop" || groupHasNoHouses(s.group);
        const canMortgage = !game.mortgaged[pos] && game.houses[pos] === 0 && groupClear;
        const canUnmortgage = game.mortgaged[pos] && p.cash >= Math.ceil(s.price * 0.55);
        row.innerHTML = `
          <span class="mono-mband" style="background:${s.type === "prop" ? COLORS[s.group] : "transparent"}"></span>
          <div class="mono-minfo">
            <div class="mono-mname">${s.name} ${game.mortgaged[pos] ? '<span class="mono-mtag">mortgaged</span>' : ""}</div>
            <div class="mono-mmeta">${s.type === "prop" ? (game.houses[pos] === MAX_HOUSES ? "Hotel" : game.houses[pos] + " houses") : s.type}</div>
          </div>
        `;
        const btns = document.createElement("div");
        btns.className = "mono-mbtns";
        if (canBuild) btns.appendChild(button(`Build $${s.house}`, "secondary compact", () => { p.cash -= s.house; game.houses[pos]++; log(game, `${p.name} builds on ${s.name}.`); paintManage(); paintAll(); paintLog(); }));
        if (canSell) btns.appendChild(button(`Sell ½$${s.house}`, "ghost compact", () => { p.cash += Math.floor(s.house/2); game.houses[pos]--; log(game, `${p.name} sells a house on ${s.name}.`); paintManage(); paintAll(); paintLog(); }));
        if (canMortgage) btns.appendChild(button(`Mortgage $${Math.floor(s.price/2)}`, "ghost compact", () => { p.cash += Math.floor(s.price/2); game.mortgaged[pos] = true; log(game, `${p.name} mortgages ${s.name}.`); paintManage(); paintAll(); paintLog(); }));
        if (canUnmortgage) btns.appendChild(button(`Unmortgage $${Math.ceil(s.price*0.55)}`, "ghost compact", () => { p.cash -= Math.ceil(s.price*0.55); game.mortgaged[pos] = false; log(game, `${p.name} lifts the mortgage on ${s.name}.`); paintManage(); paintAll(); paintLog(); }));
        row.appendChild(btns);
        body.appendChild(row);
      });
    }
    paintManage();
    card.querySelector("[data-close]").addEventListener("click", () => back.remove());
    back.addEventListener("click", (e) => { if (e.target === back) back.remove(); });
    back.appendChild(card);
    root.appendChild(back);
  }

  function groupHasNoHouses(group) {
    for (let i = 0; i < 40; i++) if (BOARD[i].type === "prop" && BOARD[i].group === group && game.houses[i] > 0) return false;
    return true;
  }
  // Enforce even building across a colour group.
  function evenBuildOk(pos, delta) {
    const group = BOARD[pos].group;
    const counts = [];
    let target = 0;
    for (let i = 0; i < 40; i++) {
      if (BOARD[i].type === "prop" && BOARD[i].group === group) {
        const v = game.houses[i] + (i === pos ? delta : 0);
        counts.push(v);
        if (i === pos) target = v;
      }
    }
    const min = Math.min(...counts), max = Math.max(...counts);
    if (max - min > 1) return false;
    if (delta > 0) return target <= min + 1 && target === max; // build on the lowest
    if (delta < 0) return target >= max - 1 && target === min; // sell from the highest
    return true;
  }

  // ---------- debts / bankruptcy ----------
  // Returns false if the turn was interrupted (bankruptcy ended things / async).
  function resolveDebts(p, creditor = null) {
    if (p.cash >= 0) return true;
    // Try to auto-raise cash from the player's own holdings (sell houses, mortgage).
    autoRaise(p);
    if (p.cash >= 0) { paintAll(); return true; }
    // Bankrupt — declareBankrupt advances the turn / ends the game itself.
    declareBankrupt(p, creditor);
    return false;
  }

  function autoRaise(p) {
    // Sell houses first (highest groups), then mortgage.
    let guard = 0;
    while (p.cash < 0 && guard++ < 200) {
      let acted = false;
      for (let i = 39; i >= 0; i--) {
        if (game.owner[i] === p.id && game.houses[i] > 0 && evenBuildOk(i, -1)) {
          p.cash += Math.floor(BOARD[i].house / 2); game.houses[i]--; acted = true; break;
        }
      }
      if (acted) continue;
      for (let i = 0; i < 40; i++) {
        if (game.owner[i] === p.id && !game.mortgaged[i] && game.houses[i] === 0 && groupHasNoHouses(BOARD[i].group || "_")) {
          p.cash += Math.floor(BOARD[i].price / 2); game.mortgaged[i] = true; acted = true; break;
        }
      }
      if (!acted) break;
    }
  }

  function declareBankrupt(p, creditor) {
    p.bankrupt = true;
    log(game, `${p.name} goes bankrupt.`);
    // Transfer assets.
    for (let i = 0; i < 40; i++) {
      if (game.owner[i] === p.id) {
        if (creditor && !creditor.bankrupt) {
          game.owner[i] = creditor.id; // keep mortgage state
        } else {
          game.owner[i] = null; game.houses[i] = 0; game.mortgaged[i] = false;
        }
      }
    }
    if (creditor && !creditor.bankrupt && p.cash > 0) { creditor.cash += p.cash; }
    if (creditor && !creditor.bankrupt && p.jailCards) { creditor.jailCards += p.jailCards; }
    p.cash = 0; p.jailCards = 0;

    const alive = game.players.filter((x) => !x.bankrupt);
    if (alive.length <= 1) {
      game.over = true;
      log(game, `🏆 ${alive[0] ? alive[0].name : "Nobody"} wins the game!`);
      paintAll(); paintLog();
      return;
    }
    // If the bankrupt player was the active player, move on.
    if (game.players[game.turn].id === p.id) {
      endTurn();
    } else {
      paintAll(); paintLog();
    }
  }

  function onCellClick(pos) {
    if (!game || game.over) return;
    const p = game.players[game.turn];
    if (p && p.human && game.owner[pos] === p.id) openManage(p);
  }

  // ---------- CPU autoplay ----------
  function aiValue(s) {
    if (s.type === "rail") return 220;
    if (s.type === "util") return 130;
    return s.price; // properties valued near list
  }
  let aiTimer = null;
  function maybeAutoplay() {
    if (!game || game.over) return;
    const p = game.players[game.turn];
    if (p.human) return;
    if (aiTimer) clearTimeout(aiTimer);
    aiTimer = setTimeout(() => aiStep(), 700);
  }
  function aiStep() {
    if (!game || game.over) return;
    const p = game.players[game.turn];
    if (p.human) return;

    if (game.phase === "preroll") {
      if (p.inJail) {
        if (p.jailCards > 0) { useJailCard(); maybeAutoplay(); return; }
        if (p.cash > 250) { payJail(); maybeAutoplay(); return; }
      }
      rollDice();
      return;
    }
    if (game.phase === "buy") {
      const s = BOARD[p.pos];
      const buffer = 120;
      if (p.cash - s.price >= buffer || (p.cash >= s.price && aiValue(s) >= s.price * 0.9 && p.cash > s.price + 40)) {
        buyCurrent();
      } else {
        auctionCurrent();
      }
      return;
    }
    if (game.phase === "postroll") {
      aiBuildPhase(p);
      if (game.rolledDoubles && !p.inJail) { rollDice(); return; }
      endTurn();
      return;
    }
  }
  function aiBuildPhase(p) {
    // Build evenly on completed colour groups while keeping a cash cushion.
    let guard = 0;
    while (guard++ < 40) {
      let best = -1;
      for (let i = 0; i < 40; i++) {
        const s = BOARD[i];
        if (s.type !== "prop") continue;
        if (game.owner[i] !== p.id) continue;
        if (!ownsGroup(game, p.id, s.group)) continue;
        if (game.mortgaged[i] || game.houses[i] >= MAX_HOUSES) continue;
        if (!evenBuildOk(i, +1)) continue;
        if (p.cash - s.house < 200) continue;
        best = i; break;
      }
      if (best < 0) break;
      const s = BOARD[best];
      p.cash -= s.house; game.houses[best]++;
      log(game, `${p.name} builds on ${s.name}.`);
    }
    paintAll(); paintLog();
  }

  // ---------- card / banner overlays ----------
  function showCard(label, text, onClose) {
    const back = document.createElement("div");
    back.className = "mono-modal-back";
    const card = document.createElement("div");
    card.className = "mono-modal mono-cardmodal";
    card.innerHTML = `
      <div class="mono-cardlabel">${label}</div>
      <div class="mono-cardtext">${escapeHtml(text)}</div>
      <button type="button" class="primary" data-ok>OK</button>
    `;
    const finish = () => { back.remove(); onClose(); };
    card.querySelector("[data-ok]").addEventListener("click", finish);
    back.appendChild(card);
    root.appendChild(back);
    const active = game.players[game.turn];
    if (!active.human) setTimeout(finish, 1100);
  }

  // ---------- log ----------
  function paintLog() {
    const logEl = panelEl?.querySelector("[data-log]");
    if (!logEl) return;
    logEl.innerHTML = "";
    const items = game.logLines.slice(-40);
    items.forEach((line) => {
      const li = document.createElement("li");
      li.textContent = line;
      logEl.appendChild(li);
    });
    logEl.scrollTop = logEl.scrollHeight;
  }

  // first paint
  renderLobby();
}

// ---------- game construction & misc ----------
function newGame(playerSetup) {
  const players = playerSetup.map((pl, i) => ({
    id: i,
    name: pl.name || `Player ${i + 1}`,
    human: !!pl.human,
    token: TOKENS[i],
    cash: START_CASH,
    pos: 0,
    inJail: false,
    jailTurns: 0,
    jailCards: 0,
    bankrupt: false,
  }));
  return {
    players,
    turn: 0,
    phase: "preroll", // preroll | buy | postroll
    dice: [0, 0],
    doublesCount: 0,
    rolledDoubles: false,
    pendingLand: false,
    owner: Array(40).fill(null),
    houses: Array(40).fill(0),
    mortgaged: Array(40).fill(false),
    logLines: [],
    over: false,
  };
}

function log(game, line) { game.logLines.push(line); }

// Grid position (row, col) on the 11x11 board for perimeter index i.
function cellGrid(i) {
  if (i === 0) return [11, 11];
  if (i < 10) return [11, 11 - i];
  if (i === 10) return [11, 1];
  if (i < 20) return [21 - i, 1];
  if (i === 20) return [1, 1];
  if (i < 30) return [1, i - 19];
  if (i === 30) return [1, 11];
  return [i - 29, 11];
}

function cornerOr(s) {
  if (s.type === "go") return "GO →";
  if (s.type === "jail") return "Jail";
  if (s.type === "parking") return "Free Parking";
  if (s.type === "gotojail") return "Go to Jail";
  if (s.type === "chance") return "Chance ?";
  if (s.type === "chest") return "Chest 📦";
  if (s.type === "rail") return s.name;
  if (s.type === "util") return s.name;
  if (s.type === "tax") return s.name;
  return s.name;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
