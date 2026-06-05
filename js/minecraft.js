// ============================================================
//  Minecraft minigame — a self-contained 3D voxel survival game
//  -----------------------------------------------------------
//  Hand-rolled vanilla JS, zero external libraries, to match how
//  the other mini-games in this app are built (no bundler, no
//  Three.js, no WebGL shaders).
//
//  The world is a true 3D voxel grid drawn with a per-pixel DDA
//  raycaster into a small off-screen buffer scaled up onto the
//  visible canvas (a deliberately chunky, Minecraft-y look).
//
//  This version is a full survival progression:
//   - Resource management: nothing is unlimited. Mining yields
//     items into an inventory; placing consumes them.
//   - Tools (pickaxe, shovel, axe, sword, hoe) in five tiers
//     (wood, stone, iron, gold, diamond) crafted from standard
//     recipes, each with real durability. Pickaxes gate which
//     blocks you can harvest.
//   - Crafting table (4 planks) + furnace smelting.
//   - Hunger: passive mobs (pig, cow, chicken) drop food; farm
//     wheat with a hoe and bake bread.
//   - Nether progression: mine obsidian, build a rectangle, light
//     it with flint & steel to open a portal to the Nether.
//   - End progression: blaze rods from blazes (Nether) → blaze
//     powder; ender pearls from endermen (Overworld) → craft Eyes
//     of Ender; Eyes point to the stronghold; fill the 12 End
//     Portal frames to open the End and face the Ender Dragon.
// ============================================================

// ---- World / render dimensions --------------------------------
const W = 64;          // world size (x)
const D = 64;          // world size (z)
const H = 48;          // world height (y)
const SEA = 22;        // overworld sea level

const RW = 192;        // internal render buffer width
const RH = 120;        // internal render buffer height
const DISPLAY_W = 768; // visible canvas width
const DISPLAY_H = 480; // visible canvas height

const FOV = 72 * Math.PI / 180;
const TAN_HALF = Math.tan(FOV / 2);
const ASPECT = RW / RH;
const RENDER_DIST = 30;

// ---- Physics --------------------------------------------------
const GRAVITY = 0.013;
const JUMP_V = 0.205;
const WALK = 0.082;
const SPRINT = 0.13;
const EYE = 1.62;
const P_HALF = 0.3;      // half width
const P_HEIGHT = 1.8;
const REACH = 5.0;

// ---- Blocks ---------------------------------------------------
// solid → collides with the player; render → stops a view ray.
// tool/mh → which tool + minimum harvest level is required to get
// a drop (pickaxe blocks won't break without a good enough pick).
// drop → item key produced when mined ("self" = the block itself).
const AIR = 0;
const B = {
  [AIR]: { name: "Air", solid: false, render: false },
  1:  { name: "Grass",       solid: true, col: [104, 168, 70], top: [120, 190, 80], tool: "shovel", mh: 0, drop: "2" },
  2:  { name: "Dirt",        solid: true, col: [134, 96, 67], tool: "shovel", mh: 0 },
  3:  { name: "Stone",       solid: true, col: [125, 125, 127], tool: "pickaxe", mh: 1, drop: "23" },
  4:  { name: "Wood",        solid: true, col: [124, 86, 50], grain: true, tool: "axe", mh: 0 },
  5:  { name: "Leaves",      solid: true, col: [66, 142, 70], tool: "none", mh: 0, drop: null },
  6:  { name: "Coal Ore",    solid: true, col: [125, 125, 127], fleck: [40, 40, 46], tool: "pickaxe", mh: 1, drop: "coal" },
  7:  { name: "Iron Ore",    solid: true, col: [125, 125, 127], fleck: [196, 150, 110], tool: "pickaxe", mh: 2, drop: "raw_iron" },
  8:  { name: "Gold Ore",    solid: true, col: [125, 125, 127], fleck: [232, 196, 80], tool: "pickaxe", mh: 3, drop: "raw_gold" },
  9:  { name: "Diamond Ore", solid: true, col: [125, 125, 127], fleck: [110, 232, 226], tool: "pickaxe", mh: 3, drop: "diamond" },
  10: { name: "Water",       solid: false, render: true, col: [54, 104, 200], light: 0.05 },
  11: { name: "Sand",        solid: true, col: [222, 206, 150], tool: "shovel", mh: 0 },
  12: { name: "Planks",      solid: true, col: [186, 146, 86], grain: true, tool: "axe", mh: 0 },
  13: { name: "Glass",       solid: true, col: [190, 224, 240], light: 0.1, tool: "none", mh: 0, drop: null },
  14: { name: "Brick",       solid: true, col: [168, 78, 62], tool: "pickaxe", mh: 1 },
  15: { name: "Netherrack",  solid: true, col: [122, 44, 40], tool: "pickaxe", mh: 1 },
  16: { name: "Lava",        solid: false, render: true, col: [236, 132, 38], light: 1.0 },
  17: { name: "Glowstone",   solid: true, col: [240, 210, 120], light: 0.9, tool: "none", mh: 0 },
  18: { name: "Soul Sand",   solid: true, col: [78, 60, 48], tool: "shovel", mh: 0 },
  19: { name: "Obsidian",    solid: true, col: [44, 36, 66], tool: "pickaxe", mh: 4 },
  20: { name: "End Stone",   solid: true, col: [222, 224, 168], tool: "pickaxe", mh: 1 },
  21: { name: "Bedrock",     solid: true, col: [58, 58, 64], tool: "none", mh: 99, drop: null },
  22: { name: "Purpur",      solid: true, col: [168, 112, 170], tool: "pickaxe", mh: 1 },
  23: { name: "Cobblestone", solid: true, col: [118, 118, 121], tool: "pickaxe", mh: 1 },
  24: { name: "Crafting Table", solid: true, col: [150, 104, 58], grain: true, top: [176, 132, 78], tool: "axe", mh: 0, drop: "crafting_table" },
  25: { name: "Furnace",     solid: true, col: [104, 104, 112], top: [128, 128, 136], tool: "pickaxe", mh: 1, drop: "furnace" },
  26: { name: "Farmland",    solid: true, col: [92, 64, 40], top: [104, 74, 46], tool: "shovel", mh: 0, drop: "2" },
  27: { name: "Wheat",       solid: false, render: true, col: [120, 170, 70], tool: "none", mh: 0, drop: "wheat_seeds" },
  28: { name: "Wheat",       solid: false, render: true, col: [214, 188, 86], tool: "none", mh: 0, drop: "wheat" },
  29: { name: "Nether Portal", solid: false, render: true, col: [142, 64, 214], light: 0.55 },
  30: { name: "End Portal Frame", solid: true, col: [78, 96, 76], top: [156, 178, 120], tool: "none", mh: 99, drop: null },
  31: { name: "End Portal",  solid: false, render: true, col: [16, 10, 34], light: 0.45 },
  32: { name: "End Portal Frame", solid: true, col: [82, 104, 96], top: [120, 210, 196], tool: "none", mh: 99, drop: null },
};
// fill defaults
for (const k in B) {
  const b = B[k];
  if (b.solid && b.render === undefined) b.render = true;
  if (b.light === undefined) b.light = 0;
  if (b.drop === undefined) b.drop = String(k); // default: drops itself
}

// ---- Non-block items ------------------------------------------
// place → block id this item places. food → hunger restored.
// use → special right-click behaviour. col → hotbar icon colour.
const ITEMS = {
  stick:           { name: "Stick", col: [150, 110, 60] },
  coal:            { name: "Coal", col: [40, 40, 46] },
  raw_iron:        { name: "Raw Iron", col: [196, 160, 130] },
  raw_gold:        { name: "Raw Gold", col: [226, 196, 110] },
  iron_ingot:      { name: "Iron Ingot", col: [214, 214, 222] },
  gold_ingot:      { name: "Gold Ingot", col: [240, 212, 90] },
  diamond:         { name: "Diamond", col: [110, 232, 226] },
  flint:           { name: "Flint", col: [62, 62, 70] },
  flint_and_steel: { name: "Flint & Steel", col: [186, 186, 192], use: "light", dur: 64 },
  crafting_table:  { name: "Crafting Table", col: [150, 104, 58], place: 24 },
  furnace:         { name: "Furnace", col: [110, 110, 116], place: 25 },
  wheat_seeds:     { name: "Wheat Seeds", col: [120, 184, 80], use: "plant" },
  wheat:           { name: "Wheat", col: [214, 188, 86] },
  bread:           { name: "Bread", col: [186, 132, 70], food: 5 },
  raw_porkchop:    { name: "Raw Porkchop", col: [232, 150, 150], food: 3 },
  cooked_porkchop: { name: "Cooked Porkchop", col: [192, 120, 70], food: 8 },
  raw_beef:        { name: "Raw Beef", col: [200, 92, 92], food: 3 },
  cooked_beef:     { name: "Steak", col: [150, 92, 60], food: 8 },
  raw_chicken:     { name: "Raw Chicken", col: [236, 200, 170], food: 2 },
  cooked_chicken:  { name: "Cooked Chicken", col: [200, 150, 100], food: 6 },
  ender_pearl:     { name: "Ender Pearl", col: [40, 152, 140] },
  blaze_rod:       { name: "Blaze Rod", col: [240, 200, 70] },
  blaze_powder:    { name: "Blaze Powder", col: [240, 158, 40] },
  eye_of_ender:    { name: "Eye of Ender", col: [120, 200, 150], use: "eye" },
};

// ---- Tools ----------------------------------------------------
const TIERS = ["wood", "stone", "iron", "gold", "diamond"];
const KINDS = ["pickaxe", "shovel", "axe", "sword", "hoe"];
const DURABILITY = { wood: 59, stone: 131, iron: 250, gold: 32, diamond: 1561 };
const HARVEST = { wood: 1, stone: 2, iron: 3, gold: 1, diamond: 4 };
const TIER_COL = {
  wood: [150, 110, 60], stone: [128, 128, 134], iron: [214, 214, 222],
  gold: [240, 212, 90], diamond: [110, 232, 226],
};
// melee damage by tool kind+tier (swords hit hardest, then axes)
function toolDamage(kind, tier) {
  const base = { wood: 0, stone: 1, iron: 2, gold: 0, diamond: 3 }[tier];
  if (kind === "sword") return 4 + base;
  if (kind === "axe") return 3 + base;
  return 1 + Math.max(0, base - 1);
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const toolName = (t) => `${cap(t.tier)} ${cap(t.kind)}`;

// ---- Crafting recipes -----------------------------------------
// in: [[key, qty], ...]. out: [key, qty] (key "__tool" → make a
// tool from `tool`). table: needs a crafting table nearby.
const MAT = { wood: "12", stone: "23", iron: "iron_ingot", gold: "gold_ingot", diamond: "diamond" };
const TOOL_COST = {
  pickaxe: 3, axe: 3, sword: 2, shovel: 1, hoe: 2,
};
const TOOL_STICKS = { pickaxe: 2, axe: 2, sword: 1, shovel: 2, hoe: 2 };

const RECIPES = [
  { name: "Planks", out: ["12", 4], in: [["4", 1]], table: false },
  { name: "Sticks", out: ["stick", 4], in: [["12", 2]], table: false },
  { name: "Crafting Table", out: ["crafting_table", 1], in: [["12", 4]], table: false },
  { name: "Furnace", out: ["furnace", 1], in: [["23", 8]], table: true },
  { name: "Bread", out: ["bread", 1], in: [["wheat", 3]], table: true },
  { name: "Flint & Steel", out: ["flint_and_steel", 1], in: [["iron_ingot", 1], ["flint", 1]], table: false },
  { name: "Blaze Powder", out: ["blaze_powder", 2], in: [["blaze_rod", 1]], table: false },
  { name: "Eye of Ender", out: ["eye_of_ender", 1], in: [["ender_pearl", 1], ["blaze_powder", 1]], table: false },
];
// generate the 25 tool recipes
for (const kind of KINDS) {
  for (const tier of TIERS) {
    RECIPES.push({
      name: `${cap(tier)} ${cap(kind)}`,
      out: ["__tool", 1],
      tool: { kind, tier },
      in: [[MAT[tier], TOOL_COST[kind]], ["stick", TOOL_STICKS[kind]]],
      table: true,
    });
  }
}

// ---- Smelting -------------------------------------------------
const SMELT = {
  raw_iron: "iron_ingot", raw_gold: "gold_ingot",
  "11": "13", "23": "3",            // sand → glass, cobble → stone
  raw_porkchop: "cooked_porkchop", raw_beef: "cooked_beef", raw_chicken: "cooked_chicken",
};
const FUEL = { coal: 8, "4": 1, "12": 1, stick: 1 }; // smelts per unit

// ---- Deterministic noise --------------------------------------
function rand2(x, z, seed) {
  const s = Math.sin(x * 127.1 + z * 311.7 + seed * 53.7) * 43758.5453;
  return s - Math.floor(s);
}
function valNoise(x, z, seed) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = rand2(xi, zi, seed), b = rand2(xi + 1, zi, seed);
  const c = rand2(xi, zi + 1, seed), d = rand2(xi + 1, zi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
function fbm(x, z, seed) {
  let v = 0, amp = 1, freq = 1, norm = 0;
  for (let o = 0; o < 4; o++) {
    v += valNoise(x * freq, z * freq, seed + o * 17) * amp;
    norm += amp; amp *= 0.5; freq *= 2;
  }
  return v / norm;
}
function hash3(x, y, z) {
  let h = (x | 0) * 374761393 + (y | 0) * 668265263 + (z | 0) * 2246822519;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// ---- Per-block "pixel" textures -------------------------------
// Given the block hit, which face, and a 16x16 texel coordinate on
// that face, return the textured base colour (before lighting). This
// is what gives blocks their Minecraft-y speckled, grained, patterned
// look instead of flat single-colour faces. A single shared output
// array is reused to avoid allocating per pixel in the hot loop.
const _tc = [0, 0, 0];
const MC_DIRT = [134, 96, 67];
function texAdj(b, face, top, tu, tv, r, g, bl, ix, iy, iz) {
  const n = hash3(ix * 49 + tu, iy * 49 + tv, iz * 49 + ((tu ^ tv) & 15));
  let m = 1;
  switch (b) {
    case 1: // grass: speckled green top, grass lip over dirt on the sides
      if (top) m = n < 0.18 ? 0.82 : n > 0.82 ? 1.14 : 1.0;
      else if (tv >= 13) m = n < 0.3 ? 0.84 : 1.06;
      else { r = MC_DIRT[0]; g = MC_DIRT[1]; bl = MC_DIRT[2]; m = 0.84 + 0.24 * n; }
      break;
    case 2: case 26: // dirt / farmland (with furrow rows on tilled top)
      m = 0.82 + 0.26 * n;
      if (b === 26 && top && (tv & 3) === 0) m = 0.7;
      break;
    case 3: // stone: fine speckle with the odd dark crack
      m = n < 0.08 ? 0.72 : 0.9 + 0.16 * n;
      break;
    case 23: { // cobblestone: chunky cells separated by dark mortar
      const cu = tu >> 3, cv = tv >> 3;
      const cn = hash3(ix * 7 + cu, iy * 7 + cv, iz * 7);
      m = ((tu & 7) === 0 || (tv & 7) === 0) ? 0.68 : 0.8 + 0.34 * cn;
      break;
    }
    case 11: // sand
      m = 0.92 + 0.12 * n;
      break;
    case 4: // log: vertical bark grain on sides, rings on the cut top
      if (top) { const d = Math.hypot(tu - 7.5, tv - 7.5); m = 0.82 + 0.14 * Math.abs(Math.sin(d * 1.5)); }
      else m = (tu === 3 || tu === 8 || tu === 12) ? 0.74 : 0.9 + 0.12 * n;
      break;
    case 12: case 24: { // planks / crafting table: plank seams
      const line = (tv % 8) === 0;
      const seam = !top && (tv < 8 ? tu === 6 : tu === 11);
      m = (line || seam) ? 0.76 : 0.93 + 0.1 * n;
      break;
    }
    case 5: // leaves: dappled with darker gaps
      m = n < 0.16 ? 0.68 : n > 0.8 ? 1.14 : 0.95;
      break;
    case 14: { // brick: offset courses with light mortar
      const row = tv >> 2, off = (row & 1) ? 4 : 0, bu = (tu + off) & 7;
      if ((tv & 3) === 0 || bu === 0) { r = (r + 168) / 2; g = (g + 156) / 2; bl = (bl + 146) / 2; }
      else m = 0.9 + 0.1 * n;
      break;
    }
    case 6: case 7: case 8: case 9: { // ores: stone speckle + coloured ore blobs
      m = 0.9 + 0.16 * n;
      const fl = B[b].fleck;
      if (fl) {
        const cu = tu >> 2, cv = tv >> 2;
        const bn = hash3(ix * 11 + cu, iy * 11 + cv, iz * 11);
        if (bn > 0.6) {
          const dd = Math.abs((tu & 3) - 1.5) + Math.abs((tv & 3) - 1.5);
          if (dd < 2.2) { r = fl[0]; g = fl[1]; bl = fl[2]; m = 0.85 + 0.3 * n; }
        }
      }
      break;
    }
    case 15: // netherrack
      m = 0.8 + 0.32 * n;
      break;
    case 19: // obsidian: dark with faint purple sparkle
      m = 0.85 + 0.2 * n;
      if (n > 0.92) { r += 26; bl += 30; }
      break;
    case 17: // glowstone
      m = 0.88 + 0.2 * n;
      break;
    case 13: { // glass: lighter framed border
      const edge = tu === 0 || tv === 0 || tu === 15 || tv === 15;
      m = edge ? 0.78 : 1.0;
      break;
    }
    case 21: // bedrock: chunky black/grey
      m = 0.72 + 0.34 * hash3(ix * 13 + (tu >> 2), iy * 13 + (tv >> 2), iz * 13);
      break;
    case 20: // end stone
      m = 0.9 + 0.14 * n;
      break;
    case 18: // soul sand
      m = 0.82 + 0.22 * n;
      break;
    default:
      m = 0.93 + 0.1 * n;
  }
  _tc[0] = r * m; _tc[1] = g * m; _tc[2] = bl * m;
  return _tc;
}

// ---- World container ------------------------------------------
function makeWorld(dim) {
  return {
    data: new Uint8Array(W * H * D),
    heights: new Int16Array(W * D),
    dim,
    seed: 1,
    spawn: { x: W / 2 + 0.5, y: 30, z: D / 2 + 0.5 },
    crops: new Map(),       // idx → ticks since planted
    portal: null,           // a position to drop the player at on arrival
    frames: [],             // end-portal frame cells (overworld stronghold)
    strongholdCenter: null, // {x,y,z} the eyes point toward
    endPortalCenter: null,  // {x,y,z} centre of the 3x3 portal interior
    dragonDead: false,
  };
}
const idx = (x, y, z) => x + W * (z + D * y);
function getB(world, x, y, z) {
  if (x < 0 || x >= W || y < 0 || y >= H || z < 0 || z >= D) return AIR;
  return world.data[idx(x, y, z)];
}
function setB(world, x, y, z, v) {
  if (x < 0 || x >= W || y < 0 || y >= H || z < 0 || z >= D) return;
  world.data[idx(x, y, z)] = v;
}
function topSolid(world, x, z) {
  for (let y = H - 1; y >= 0; y--) {
    const b = B[getB(world, x, y, z)];
    if (b && b.solid) return y;
  }
  return -1;
}
function setSpawn(world, x, z, top) {
  world.spawn = { x: x + 0.5, y: top + 1, z: z + 0.5 };
}

// ---- Generation -----------------------------------------------
function generate(dim, seed) {
  const world = makeWorld(dim);
  world.seed = seed;
  if (dim === "overworld") genOverworld(world, seed);
  else if (dim === "nether") genNether(world, seed);
  else genEnd(world, seed);
  return world;
}

function genOverworld(world, seed) {
  for (let x = 0; x < W; x++) {
    for (let z = 0; z < D; z++) {
      const n = fbm(x * 0.045, z * 0.045, seed);
      let h = Math.floor(16 + n * 20);
      h = Math.max(8, Math.min(H - 10, h));
      const beach = h <= SEA + 1;
      for (let y = 0; y <= h; y++) {
        let blk;
        if (y <= 1) blk = 21;                       // bedrock
        else if (y === h) blk = beach ? 11 : 1;     // grass / sand top
        else if (y > h - 4) blk = beach ? 11 : 2;   // dirt / sand
        else {
          blk = 3;                                  // stone + ores
          const r = hash3(x, y, z);
          if (y < 6 && r > 0.93) blk = 19;          // deep obsidian pockets
          else if (r > 0.992 && y < 10) blk = 9;    // diamond
          else if (r > 0.986 && y < 16) blk = 8;    // gold
          else if (r > 0.972 && y < 26) blk = 7;    // iron
          else if (r > 0.95) blk = 6;               // coal
          else if (y < 5 && r > 0.90) blk = 16;     // lava pools
          else if (y < 9 && r < 0.05) blk = 23;     // cobble pockets (a flint source)
        }
        setB(world, x, y, z, blk);
      }
      for (let y = h + 1; y <= SEA; y++) setB(world, x, y, z, 10); // water
      world.heights[x + z * W] = Math.max(h, SEA);
    }
  }
  // trees
  for (let x = 3; x < W - 3; x++) {
    for (let z = 3; z < D - 3; z++) {
      const h = topSolid(world, x, z);
      if (getB(world, x, h, z) !== 1) continue;
      if (hash3(x * 7, 1, z * 13) > 0.965) plantTree(world, x, h + 1, z);
    }
  }
  buildStronghold(world, seed);
  setSpawn(world, W >> 1, D >> 1, topSolid(world, W >> 1, D >> 1));
}

function plantTree(world, x, y, z) {
  const trunk = 4 + Math.floor(hash3(x, y, z) * 3);
  for (let t = 0; t < trunk; t++) setB(world, x, y + t, z, 4);
  const ty = y + trunk;
  for (let dy = -2; dy <= 1; dy++) {
    const r = dy < 0 ? 2 : 1;
    for (let dx = -r; dx <= r; dx++)
      for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r && r > 1) continue;
        if (getB(world, x + dx, ty + dy, z + dz) === AIR)
          setB(world, x + dx, ty + dy, z + dz, 5);
      }
  }
}

// A small underground stronghold room with the 12-frame End Portal.
function buildStronghold(world, seed) {
  const cx = 12 + Math.floor(rand2(7, 3, seed) * (W - 24));
  const cz = 12 + Math.floor(rand2(11, 5, seed) * (D - 24));
  const fy = 5;                       // floor level of the room
  // carve room + stone shell
  for (let x = cx - 4; x <= cx + 4; x++)
    for (let z = cz - 4; z <= cz + 4; z++)
      for (let y = fy - 1; y <= fy + 5; y++) {
        const wall = x === cx - 4 || x === cx + 4 || z === cz - 4 || z === cz + 4 ||
          y === fy - 1 || y === fy + 5;
        setB(world, x, y, z, wall ? 3 : AIR);
      }
  // 12 frames around a 3x3 interior
  world.frames = [];
  for (let dx = -2; dx <= 2; dx++)
    for (let dz = -2; dz <= 2; dz++) {
      const m = Math.max(Math.abs(dx), Math.abs(dz));
      const mn = Math.min(Math.abs(dx), Math.abs(dz));
      if (m === 2 && mn <= 1) {       // edge-centres, not corners
        setB(world, cx + dx, fy, cz + dz, 30);
        world.frames.push({ x: cx + dx, y: fy, z: cz + dz });
      }
    }
  world.strongholdCenter = { x: cx, y: fy, z: cz };
  world.endPortalCenter = { x: cx, y: fy, z: cz };
}

function genNether(world, seed) {
  const CEIL = H - 3;
  for (let x = 0; x < W; x++) {
    for (let z = 0; z < D; z++) {
      const n = fbm(x * 0.06, z * 0.06, seed);
      const floorH = Math.floor(6 + n * 9);
      const lava = floorH < 7;
      for (let y = 0; y < H; y++) {
        let blk = AIR;
        if (y <= 1 || y >= CEIL) blk = 21;
        else if (y <= floorH) {
          blk = 15;
          if (y <= 3 && hash3(x, y, z) > 0.9) blk = 16;
        }
        setB(world, x, y, z, blk);
      }
      if (lava) for (let y = floorH; y <= 7; y++) setB(world, x, y, z, 16);
      if (!lava && fbm(x * 0.2, z * 0.2, seed + 5) > 0.7) setB(world, x, floorH, z, 18);
      if (hash3(x * 3, 9, z * 3) > 0.985)
        for (let y = CEIL - 1; y > CEIL - 3; y--) setB(world, x, y, z, 17);
      world.heights[x + z * W] = lava ? 8 : floorH;
    }
  }
  const cx = W >> 1, cz = D >> 1, top = 12;
  for (let dx = -2; dx <= 2; dx++)
    for (let dz = -2; dz <= 2; dz++) {
      for (let y = 9; y <= top; y++) setB(world, cx + dx, y, cz + dz, 15);
      world.heights[(cx + dx) + (cz + dz) * W] = top;
    }
  setSpawn(world, cx, cz, top);
}

function genEnd(world, seed) {
  const cx = W / 2, cz = D / 2, R = 26, TOP = 28;
  for (let x = 0; x < W; x++) {
    for (let z = 0; z < D; z++) {
      const d = Math.hypot(x - cx, z - cz);
      if (d > R) { world.heights[x + z * W] = -1; continue; }
      const edge = 1 - d / R;
      const thick = Math.floor(4 + fbm(x * 0.1, z * 0.1, seed) * 8 * edge + edge * 4);
      for (let y = TOP - thick; y <= TOP; y++) setB(world, x, y, z, 20);
      world.heights[x + z * W] = TOP;
    }
  }
  const pillars = 6;
  for (let p = 0; p < pillars; p++) {
    const a = (p / pillars) * Math.PI * 2;
    const px = Math.round(cx + Math.cos(a) * 14);
    const pz = Math.round(cz + Math.sin(a) * 14);
    for (let y = TOP; y < TOP + 9; y++) setB(world, px, y, pz, 19);
  }
  for (let y = TOP; y < TOP + 5; y++)
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) setB(world, cx + dx, y, cz + dz, 22);
  setSpawn(world, W >> 1, (D >> 1) + 6, TOP);
}

// ---- Raycast pick (single ray, for mining/placing) ------------
function castRay(world, ox, oy, oz, dx, dy, dz, maxD) {
  let ix = Math.floor(ox), iy = Math.floor(oy), iz = Math.floor(oz);
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
  const tdx = dx === 0 ? Infinity : Math.abs(1 / dx);
  const tdy = dy === 0 ? Infinity : Math.abs(1 / dy);
  const tdz = dz === 0 ? Infinity : Math.abs(1 / dz);
  let tx = dx === 0 ? Infinity : ((dx > 0 ? ix + 1 - ox : ox - ix) * tdx);
  let ty = dy === 0 ? Infinity : ((dy > 0 ? iy + 1 - oy : oy - iy) * tdy);
  let tz = dz === 0 ? Infinity : ((dz > 0 ? iz + 1 - oz : oz - iz) * tdz);
  let nx = 0, ny = 0, nz = 0, t = 0;
  for (let i = 0; i < 80 && t <= maxD; i++) {
    const blk = getB(world, ix, iy, iz);
    if (blk !== AIR && B[blk].render) return { hit: true, x: ix, y: iy, z: iz, nx, ny, nz, t };
    if (tx < ty && tx < tz) { ix += sx; t = tx; tx += tdx; nx = -sx; ny = 0; nz = 0; }
    else if (ty < tz) { iy += sy; t = ty; ty += tdy; nx = 0; ny = -sy; nz = 0; }
    else { iz += sz; t = tz; tz += tdz; nx = 0; ny = 0; nz = -sz; }
  }
  return { hit: false };
}

// ============================================================
//  UI + game
// ============================================================
let stylesInjected = false;
function injectStyles() {
  if (stylesInjected) return;
  stylesInjected = true;
  const css = `
  .mc-layout { display:flex; gap:24px; align-items:flex-start; flex-wrap:wrap; }
  .mc-stage { position:relative; line-height:0; }
  .mc-canvas {
    background:#101018; border-radius:var(--radius-sm); border:1px solid var(--line);
    box-shadow:0 18px 48px rgba(126,60,255,0.22); display:block;
    image-rendering:pixelated; cursor:crosshair; max-width:100%;
  }
  .mc-hud { position:absolute; inset:0; pointer-events:none; font-family:var(--font-mono); }
  .mc-cross { position:absolute; left:50%; top:50%; width:18px; height:18px; transform:translate(-50%,-50%); }
  .mc-cross:before, .mc-cross:after { content:""; position:absolute; background:rgba(255,255,255,0.85); }
  .mc-cross:before { left:50%; top:0; width:2px; height:100%; transform:translateX(-50%); }
  .mc-cross:after { top:50%; left:0; height:2px; width:100%; transform:translateY(-50%); }
  .mc-stats { position:absolute; left:12px; top:10px; font-size:16px; letter-spacing:1px; text-shadow:0 1px 2px #000; line-height:1.5; }
  .mc-info { position:absolute; right:12px; top:10px; text-align:right; font-size:12px; color:#fff; text-shadow:0 1px 2px #000; line-height:1.7; }
  .mc-info b { color:#ffd76a; }
  .mc-toast { position:absolute; left:50%; top:18px; transform:translateX(-50%); font-size:12px; color:#fff;
    background:rgba(10,8,24,0.78); padding:6px 14px; border-radius:999px; text-shadow:0 1px 2px #000; opacity:0; transition:opacity .2s; }
  .mc-toast.show { opacity:1; }
  .mc-hint { position:absolute; left:50%; bottom:64px; transform:translateX(-50%); font-size:12px;
    color:#fff; background:rgba(10,8,24,0.7); padding:7px 14px; border-radius:999px; text-shadow:0 1px 2px #000; }
  .mc-hint.hide { display:none; }
  .mc-bar { position:absolute; left:50%; bottom:12px; transform:translateX(-50%); display:flex; gap:5px;
    background:rgba(10,8,24,0.55); padding:6px; border-radius:12px; max-width:96%; }
  .mc-cell { position:relative; width:42px; height:42px; border-radius:8px; border:2px solid rgba(255,255,255,0.18);
    display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; }
  .mc-cell.on { border-color:#fff; box-shadow:0 0 0 2px rgba(157,92,255,0.6); }
  .mc-cell i { width:18px; height:18px; border-radius:4px; border:1px solid rgba(0,0,0,0.3); }
  .mc-cell .n { position:absolute; right:3px; bottom:1px; font-size:9px; color:#fff; text-shadow:0 1px 2px #000; }
  .mc-cell .k { position:absolute; left:3px; top:1px; font-size:8px; color:rgba(255,255,255,0.6); }
  .mc-cell .dur { position:absolute; left:3px; right:3px; bottom:3px; height:3px; border-radius:2px; background:#3a2; }
  .mc-banner { position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
    flex-direction:column; gap:14px; background:rgba(8,4,16,0.72); color:#fff; text-align:center; }
  .mc-banner.hide { display:none; }
  .mc-banner h2 { font-size:34px; margin:0; }
  .mc-banner .row { display:flex; gap:10px; }
  .mc-banner button { pointer-events:auto; }
  .mc-overlay { position:absolute; inset:0; background:rgba(8,6,18,0.92); color:#fff; padding:16px 18px; overflow:auto;
    pointer-events:auto; font-family:var(--font-sans, inherit); }
  .mc-overlay.hide { display:none; }
  .mc-overlay h3 { margin:4px 0 8px; font-size:15px; }
  .mc-overlay .close { position:absolute; right:14px; top:12px; }
  .mc-grid { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:14px; }
  .mc-islot { width:46px; height:46px; border-radius:8px; border:1px solid var(--line); background:rgba(255,255,255,0.05);
    position:relative; display:flex; align-items:center; justify-content:center; }
  .mc-islot i { width:22px; height:22px; border-radius:5px; border:1px solid rgba(0,0,0,0.3); }
  .mc-islot .n { position:absolute; right:3px; bottom:1px; font-size:10px; }
  .mc-islot .t { position:absolute; left:0; right:0; bottom:-14px; font-size:8px; text-align:center; color:var(--muted); white-space:nowrap; }
  .mc-recipes { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
  .mc-rec { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:7px 10px;
    border:1px solid var(--line); border-radius:10px; background:rgba(255,255,255,0.04); font-size:12px; }
  .mc-rec.no { opacity:0.45; }
  .mc-rec small { color:var(--muted); display:block; font-size:10.5px; }
  .mc-rec button { padding:4px 10px; font-size:11px; }
  .mc-side { display:flex; flex-direction:column; gap:16px; width:268px; }
  .mc-quest { font-size:12px; line-height:1.85; }
  .mc-quest .q { color:var(--muted); }
  .mc-quest .q.done { color:#5ad07a; }
  .mc-quest .q.done b { text-decoration:line-through; opacity:0.8; }
  .mc-keys { font-size:12.5px; color:var(--muted); line-height:1.9; }
  .mc-keys kbd { font-family:var(--font-mono); font-size:11px; background:rgba(255,255,255,0.06);
    border:1px solid var(--line); border-bottom-width:2px; border-radius:6px; padding:1px 6px; color:var(--text); }
  .mc-row { display:flex; gap:8px; flex-wrap:wrap; }
  @media (max-width:820px){ .mc-side{ width:100%; } }
  `;
  const tag = document.createElement("style");
  tag.id = "mc-styles-3d";
  tag.textContent = css;
  document.head.appendChild(tag);
}

function makeUi(root) {
  injectStyles();
  root.innerHTML = "";

  const header = document.createElement("div");
  header.className = "greeting";
  header.innerHTML = `
    <div>
      <h1>Minecraft 3D — Survival</h1>
      <p>Punch trees, craft tools, mine for diamonds, farm and fight to survive. Build a portal to the Nether, then find the stronghold and reach the End.</p>
    </div>`;
  root.appendChild(header);

  const layout = document.createElement("div");
  layout.className = "mc-layout";
  root.appendChild(layout);

  const stage = document.createElement("div");
  stage.className = "mc-stage";
  const canvas = document.createElement("canvas");
  canvas.className = "mc-canvas";
  canvas.width = DISPLAY_W;
  canvas.height = DISPLAY_H;
  canvas.tabIndex = 0;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  stage.appendChild(canvas);

  const hud = document.createElement("div");
  hud.className = "mc-hud";
  hud.innerHTML = `
    <div class="mc-stats" id="mcStats"></div>
    <div class="mc-info" id="mcInfo"></div>
    <div class="mc-cross"></div>
    <div class="mc-toast" id="mcToast"></div>
    <div class="mc-hint" id="mcHint">Click to look around · <b>WASD</b> move · <b>E</b> inventory/craft · <b>Esc</b> release</div>
    <div class="mc-bar" id="mcBar"></div>
    <div class="mc-overlay hide" id="mcOverlay"></div>
    <div class="mc-banner hide" id="mcBanner"><h2 id="mcBannerText">You died</h2><div class="row" id="mcBannerRow"></div></div>`;
  stage.appendChild(hud);
  layout.appendChild(stage);

  const side = document.createElement("div");
  side.className = "mc-side";
  side.innerHTML = `
    <div class="panel">
      <div class="panel-head"><h3>Objectives</h3></div>
      <div class="mc-quest" id="mcQuest"></div>
    </div>
    <div class="panel">
      <div class="panel-head"><h3>World</h3></div>
      <div class="mc-row">
        <button type="button" class="secondary" id="mcRegen">New world</button>
        <button type="button" class="ghost" id="mcPeace">Mobs: On</button>
        <button type="button" class="ghost" id="mcLeave" hidden>Leave dimension</button>
      </div>
    </div>
    <div class="panel">
      <div class="panel-head"><h3>How to play</h3></div>
      <div class="mc-keys">
        <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move · mouse to look<br>
        <kbd>Shift</kbd> sprint · <kbd>Space</kbd> jump<br>
        <kbd>Left-click</kbd> mine / attack<br>
        <kbd>Right-click</kbd> place · eat · use held item<br>
        <kbd>E</kbd> inventory &amp; crafting · scroll to switch slot<br>
        <kbd>1</kbd>–<kbd>9</kbd> pick a hotbar slot<br>
        <span class="muted">Punch trees first → planks → sticks → wooden pickaxe. Stand by a crafting table to craft tools, a furnace to smelt.</span>
      </div>
    </div>`;
  layout.appendChild(side);

  // -- off-screen render buffer --
  const buffer = document.createElement("canvas");
  buffer.width = RW; buffer.height = RH;
  const bctx = buffer.getContext("2d");
  const img = bctx.createImageData(RW, RH);
  const pix = img.data;
  for (let i = 3; i < pix.length; i += 4) pix[i] = 255;
  const depth = new Float32Array(RW * RH);

  // -- worlds (persist across dimension travel within a session) --
  const worlds = { overworld: null, nether: null, end: null };
  worlds.overworld = generate("overworld", (Math.random() * 1e6 | 0) + 1);
  let world = worlds.overworld;

  // -- inventory + tools --
  const inv = {};               // key → count (blocks numeric, items named)
  const tools = [];             // { kind, tier, uses, max }
  let hotbar = [];              // ordered slot descriptors
  let sel = 0;
  let smeltFuel = 0;            // remaining smelts banked in the furnace

  function addItem(key, n = 1) { inv[key] = (inv[key] || 0) + n; if (inv[key] <= 0) delete inv[key]; rebuildHotbar(); }
  function hasItem(key, n = 1) { return (inv[key] || 0) >= n; }
  function takeItem(key, n = 1) { if (!hasItem(key, n)) return false; addItem(key, -n); return true; }
  function addTool(kind, tier) { tools.push({ kind, tier, uses: DURABILITY[tier], max: DURABILITY[tier] }); rebuildHotbar(); }

  function rebuildHotbar() {
    const prev = hotbar[sel];
    const slots = [];
    for (const t of tools) slots.push({ type: "tool", tool: t });
    for (const key of Object.keys(inv)) {
      if (inv[key] <= 0) continue;
      if (/^\d+$/.test(key)) slots.push({ type: "block", id: +key, key });
      else slots.push({ type: "item", key });
    }
    hotbar = slots;
    // keep the selection on the same logical slot when it still exists,
    // so mining a new item doesn't yank the highlight out from under you
    if (prev) {
      const ni = prev.type === "tool"
        ? hotbar.findIndex((s) => s.type === "tool" && s.tool === prev.tool)
        : hotbar.findIndex((s) => s.type !== "tool" && s.key === prev.key);
      if (ni >= 0) sel = ni;
    }
    if (sel >= hotbar.length) sel = Math.max(0, hotbar.length - 1);
    renderBar();
  }
  function held() { return hotbar[sel] || null; }
  function slotColour(s) {
    if (s.type === "tool") return TIER_COL[s.tool.tier];
    if (s.type === "block") return B[s.id].col;
    return (ITEMS[s.key] && ITEMS[s.key].col) || [200, 200, 200];
  }
  function slotName(s) {
    if (s.type === "tool") return toolName(s.tool);
    if (s.type === "block") return B[s.id].name;
    return ITEMS[s.key] ? ITEMS[s.key].name : s.key;
  }

  const player = {
    x: world.spawn.x, y: world.spawn.y, z: world.spawn.z,
    vy: 0, yaw: 0, pitch: 0, onGround: false,
    hp: 20, maxHp: 20, hurt: 0, dead: false,
    food: 20, exh: 0, eatCd: 0,
  };
  let peaceful = false;
  let tick = 0;
  let flash = 0;
  let won = false;
  let paused = false;        // inventory overlay open
  let portalCd = 0;          // ignore portal blocks briefly after travel
  let inPortalT = 0;         // ticks stood in a nether portal
  const keys = {};
  const mobs = [];
  const arrows = [];
  let spawnTimer = 0;
  let passiveTimer = 0;
  let locked = false;
  let regenSlow = 0;
  let toastT = 0;

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    toastT = 130;
  }

  // ---------- helpers ----------
  function dayFactor() {
    if (world.dim !== "overworld") return world.dim === "nether" ? 0.62 : 0.5;
    return 0.32 + 0.68 * Math.max(0, Math.sin(tick / 1300));
  }
  function isNight() { return world.dim === "overworld" && Math.sin(tick / 1300) < -0.1; }

  function solidAt(x, y, z) {
    const b = B[getB(world, Math.floor(x), Math.floor(y), Math.floor(z))];
    return b ? b.solid : false;
  }
  function aabbHits(px, py, pz) {
    const x0 = Math.floor(px - P_HALF), x1 = Math.floor(px + P_HALF);
    const z0 = Math.floor(pz - P_HALF), z1 = Math.floor(pz + P_HALF);
    const y0 = Math.floor(py), y1 = Math.floor(py + P_HEIGHT);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++)
        for (let z = z0; z <= z1; z++)
          if (B[getB(world, x, y, z)].solid) return true;
    return false;
  }
  function blockAtFeet() { return getB(world, Math.floor(player.x), Math.floor(player.y + 0.4), Math.floor(player.z)); }
  function blockInBody() {
    // any block overlapping the player's body column (for portals)
    for (let y = Math.floor(player.y); y <= Math.floor(player.y + 1.4); y++) {
      const b = getB(world, Math.floor(player.x), y, Math.floor(player.z));
      if (b === 29 || b === 31) return b;
    }
    return blockAtFeet();
  }

  function nearBlock(id, r = 4) {
    const px = Math.floor(player.x), py = Math.floor(player.y), pz = Math.floor(player.z);
    for (let y = py - 2; y <= py + 2; y++)
      for (let x = px - r; x <= px + r; x++)
        for (let z = pz - r; z <= pz + r; z++)
          if (getB(world, x, y, z) === id) return true;
    return false;
  }

  function addExhaustion(v) {
    player.exh += v;
    while (player.exh >= 4) { player.exh -= 4; if (player.food > 0) player.food--; }
  }

  // ---------- player physics ----------
  function physics() {
    if (player.dead) return;
    const feetBlk = blockAtFeet();
    const inFluid = feetBlk === 10;
    const sprinting = keys["shift"] && player.food > 6;
    const sp = (sprinting ? SPRINT : WALK) * (inFluid ? 0.6 : 1);
    const fwd = (keys["w"] ? 1 : 0) - (keys["s"] ? 1 : 0);
    const str = (keys["d"] ? 1 : 0) - (keys["a"] ? 1 : 0);
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    let mx = (fwd * sin + str * cos) * sp;
    let mz = (fwd * cos - str * sin) * sp;
    if ((mx || mz)) addExhaustion(sprinting ? 0.012 : 0.006);

    if (inFluid) {
      player.vy -= GRAVITY * 0.3;
      if (player.vy < -0.06) player.vy = -0.06;
      if (keys[" "]) player.vy = 0.07;
    } else {
      player.vy -= GRAVITY;
      if (player.vy < -0.6) player.vy = -0.6;
      if (keys[" "] && player.onGround) { player.vy = JUMP_V; player.onGround = false; addExhaustion(0.05); }
    }

    if (!aabbHits(player.x + mx, player.y, player.z)) player.x += mx;
    if (!aabbHits(player.x, player.y, player.z + mz)) player.z += mz;
    player.onGround = false;
    const ny = player.y + player.vy;
    if (!aabbHits(player.x, ny, player.z)) player.y = ny;
    else { if (player.vy < 0) player.onGround = true; player.vy = 0; }

    // hazards
    if (feetBlk === 16 && tick % 12 === 0) damagePlayer(2, "burned in lava");
    if (player.y < -8) damagePlayer(40, "fell into the void");

    // portal travel
    if (portalCd > 0) portalCd--;
    else {
      const pb = blockInBody();
      if (pb === 29) { inPortalT++; if (inPortalT > 48) usePortal("nether"); }
      else if (pb === 31) usePortal("end");
      else inPortalT = 0;
    }

    // hunger ticking & regen / starvation
    if (player.food >= 18 && player.hp < player.maxHp && player.hp > 0) {
      if (++regenSlow > 90) { player.hp = Math.min(player.maxHp, player.hp + 1); regenSlow = 0; addExhaustion(3); }
    } else if (player.food <= 0 && player.hp > 1 && tick % 80 === 0) {
      damagePlayer(1, "starved");
    }
    if (player.eatCd > 0) player.eatCd--;
  }

  function damagePlayer(amount, cause) {
    if (player.dead || amount <= 0) return;
    player.hp -= amount;
    player.hurt = 12;
    if (player.hp <= 0) {
      player.hp = 0;
      player.dead = true;
      showBanner(cause ? `You died — ${cause}` : "You died", [["Respawn", () => { respawn(); canvas.requestPointerLock(); }]]);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    }
  }

  function respawn() {
    // respawn always returns to the Overworld
    world = worlds.overworld;
    player.hp = player.maxHp; player.dead = false;
    player.food = 20; player.exh = 0;
    player.x = world.spawn.x; player.y = world.spawn.y; player.z = world.spawn.z;
    player.vy = 0;
    mobs.length = 0; arrows.length = 0;
    portalCd = 60; inPortalT = 0;
    hideBanner();
    updateLeaveBtn();
  }

  // ---------- dimension travel ----------
  function ensureWorld(dim) {
    if (!worlds[dim]) worlds[dim] = generate(dim, (Math.random() * 1e6 | 0) + 1);
    return worlds[dim];
  }
  function buildReturnPortal(w) {
    // a lit obsidian portal near the dimension's spawn so you can go back
    const sx = Math.floor(w.spawn.x), sz = Math.floor(w.spawn.z) - 3, sy = Math.floor(w.spawn.y) - 1;
    for (let dy = 0; dy < 5; dy++)
      for (let dx = 0; dx < 4; dx++) {
        const edge = dx === 0 || dx === 3 || dy === 0 || dy === 4;
        if (edge) setB(w, sx + dx, sy + dy, sz, 19);
        else setB(w, sx + dx, sy + dy, sz, 29);
      }
    w.portal = { x: sx + 1.5, y: sy + 1, z: sz + 1.5 };
  }
  function usePortal(targetDim) {
    let dest;
    if (targetDim === "end") dest = "end";
    else dest = world.dim === "overworld" ? "nether" : "overworld";
    const w = ensureWorld(dest);
    if (!w.portal) {
      if (dest === "end") w.portal = { x: w.spawn.x, y: w.spawn.y, z: w.spawn.z };
      else buildReturnPortal(w);
    }
    world = w;
    player.x = w.portal.x; player.y = w.portal.y; player.z = w.portal.z; player.vy = 0;
    portalCd = 90; inPortalT = 0;
    mobs.length = 0; arrows.length = 0;
    if (dest === "end" && !w.dragonDead) spawnDragon();
    toast(dest === "nether" ? "Welcome to the Nether" : dest === "end" ? "You arrive in The End" : "Back in the Overworld");
    updateLeaveBtn();
  }
  function leaveDimension() {
    if (world.dim === "overworld") return;
    world = worlds.overworld;
    player.x = world.spawn.x; player.y = world.spawn.y; player.z = world.spawn.z; player.vy = 0;
    portalCd = 90; inPortalT = 0;
    mobs.length = 0; arrows.length = 0;
    updateLeaveBtn();
  }

  // ---------- mobs ----------
  const dist2 = (a, b) => { const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; return dx * dx + dy * dy + dz * dz; };
  const MOB = {
    zombie:   { col: [70, 132, 70], head: [108, 160, 96], hp: 14, dmg: 3, speed: 0.035, h: 1.8, hostile: true },
    skeleton: { col: [206, 206, 200], head: [230, 230, 224], hp: 12, dmg: 2, speed: 0.04, h: 1.8, hostile: true, ranged: true },
    creeper:  { col: [78, 168, 78], head: [96, 190, 96], hp: 12, dmg: 0, speed: 0.045, h: 1.7, hostile: true },
    enderman: { col: [24, 20, 30], head: [44, 30, 54], hp: 20, dmg: 4, speed: 0.052, h: 2.5, hostile: true, drop: ["ender_pearl", 1] },
    blaze:    { col: [240, 196, 70], head: [252, 232, 130], hp: 12, dmg: 0, speed: 0.03, h: 1.5, hostile: true, fly: true, ranged: true, fire: true, drop: ["blaze_rod", 1] },
    dragon:   { col: [38, 28, 54], head: [62, 46, 84], hp: 120, dmg: 8, speed: 0.07, h: 3.4, hostile: true, fly: true, boss: true },
    pig:      { col: [232, 150, 150], head: [240, 172, 172], hp: 8, dmg: 0, speed: 0.02, h: 1.1, passive: true, drop: ["raw_porkchop", 2] },
    cow:      { col: [120, 90, 70], head: [70, 54, 46], hp: 8, dmg: 0, speed: 0.02, h: 1.3, passive: true, drop: ["raw_beef", 2] },
    chicken:  { col: [236, 236, 236], head: [232, 180, 90], hp: 4, dmg: 0, speed: 0.024, h: 0.8, passive: true, drop: ["raw_chicken", 1] },
  };

  function spawnGroundMob(type) {
    const def = MOB[type];
    for (let attempt = 0; attempt < 14; attempt++) {
      const x = (Math.random() * (W - 8) + 4) | 0;
      const z = (Math.random() * (D - 8) + 4) | 0;
      let h = world.heights[x + z * W];
      if (h < 2) continue;
      const dx = x + 0.5 - player.x, dz = z + 0.5 - player.z;
      const d = Math.hypot(dx, dz);
      if (d < 9 || d > 28) continue;
      const y = def.fly ? h + 4 + Math.random() * 4 : h + 1;
      mobs.push({ type, ...def, x: x + 0.5, y, z: z + 0.5, vy: 0, hp: def.hp, cd: 0, fuse: 0, shoot: 0, onGround: false, scared: 0 });
      return true;
    }
    return false;
  }
  function spawnDragon() {
    const cx = W / 2, cz = D / 2;
    mobs.push({ type: "dragon", ...MOB.dragon, x: cx, y: 40, z: cz, vy: 0, hp: MOB.dragon.hp, cd: 0, fuse: 0, shoot: 0, onGround: false, scared: 0 });
  }

  function updateMobs() {
    const night = isNight();
    const hostileTime = !peaceful && (world.dim !== "overworld" || night);
    spawnTimer++; passiveTimer++;

    // hostile spawns by dimension
    if (hostileTime && spawnTimer > 70) {
      spawnTimer = 0;
      const hostiles = mobs.filter((m) => m.hostile && !m.boss).length;
      const cap = world.dim === "overworld" ? 9 : 11;
      if (hostiles < cap) {
        let pool;
        if (world.dim === "overworld") pool = ["zombie", "skeleton", "creeper", "enderman", "enderman"];
        else if (world.dim === "nether") pool = ["zombie", "blaze", "blaze", "skeleton"];
        else pool = ["enderman", "enderman"];
        spawnGroundMob(pool[(Math.random() * pool.length) | 0]);
      }
    }
    // passive overworld animals (food source)
    if (!peaceful && world.dim === "overworld" && passiveTimer > 130) {
      passiveTimer = 0;
      const passive = mobs.filter((m) => m.passive).length;
      if (passive < 6) spawnGroundMob(["pig", "cow", "chicken"][(Math.random() * 3) | 0]);
    }

    for (let i = mobs.length - 1; i >= 0; i--) {
      const m = mobs[i];
      if (m.hp <= 0) { onMobDeath(m); mobs.splice(i, 1); continue; }
      const dx = player.x - m.x, dz = player.z - m.z, dy = player.y - m.y;
      const d = Math.hypot(dx, dz);
      if (m.scared > 0) m.scared--;

      if (m.passive) {
        // wander, flee when hit
        if (m.scared > 0 && d < 14) { var ax = -dx, az = -dz; }
        else { m.wander = (m.wander || 0) - 1; if (m.wander <= 0) { m.wa = Math.random() * Math.PI * 2; m.wander = 60 + Math.random() * 90; } var ax = Math.cos(m.wa), az = Math.sin(m.wa); }
        const wl = Math.hypot(ax, az) || 1;
        const wx = ax / wl * m.speed, wz = az / wl * m.speed;
        if (!mobHits(m.x + wx, m.y, m.z)) m.x += wx; else if (m.onGround) m.vy = 0.16;
        if (!mobHits(m.x, m.y, m.z + wz)) m.z += wz; else if (m.onGround) m.vy = 0.16;
      } else if (m.boss) {
        // dragon: hover and swoop toward the player
        const targetY = player.y + 5 + Math.sin(tick / 40) * 3;
        m.y += Math.max(-0.12, Math.min(0.12, (targetY - m.y) * 0.05));
        if (d > 0.5) { m.x += dx / d * m.speed; m.z += dz / d * m.speed; }
        const near = dist2(m, player) < 9;
        if (m.cd > 0) m.cd--;
        if (near && m.cd <= 0) { damagePlayer(m.dmg, "struck by the Ender Dragon"); m.cd = 30; }
        continue; // dragon ignores gravity / blocks
      } else if (m.fly) {
        // blaze: hover near player and shoot fire
        const targetY = (world.heights[Math.floor(m.x) + Math.floor(m.z) * W] || 8) + 3;
        m.y += Math.max(-0.06, Math.min(0.06, (targetY + Math.sin(tick / 30) * 1.5 - m.y) * 0.05));
        if (d > 4 && d < 24) { m.x += dx / d * m.speed; m.z += dz / d * m.speed; }
        if (m.shoot > 0) m.shoot--;
        if (hostileTime && d < 18 && m.shoot <= 0) { shootProjectile(m, true); m.shoot = 70; }
        continue;
      } else {
        // walking hostile: chase
        if (d > 0.001 && d < 28) {
          let mx = (dx / d) * m.speed, mz = (dz / d) * m.speed;
          if (m.ranged && d < 7) { mx *= -0.4; mz *= -0.4; }
          if (!mobHits(m.x + mx, m.y, m.z)) m.x += mx; else if (m.onGround) m.vy = 0.16;
          if (!mobHits(m.x, m.y, m.z + mz)) m.z += mz; else if (m.onGround) m.vy = 0.16;
        }
      }

      // gravity for grounded mobs
      m.vy -= GRAVITY; m.onGround = false;
      const ny = m.y + m.vy;
      if (!mobHits(m.x, ny, m.z)) m.y = ny; else { if (m.vy < 0) m.onGround = true; m.vy = 0; }
      if (m.y < -12) { mobs.splice(i, 1); continue; }

      // attacks
      if (m.cd > 0) m.cd--;
      if (m.shoot > 0) m.shoot--;
      const close = dist2(m, player) < 2.0 * 2.0;
      if (m.type === "creeper") {
        if (d < 2.2) { m.fuse++; if (m.fuse > 48) { explode(m); mobs.splice(i, 1); continue; } }
        else if (m.fuse > 0) m.fuse--;
      } else if (m.ranged) {
        if (hostileTime && d < 16 && d > 2 && m.shoot <= 0) { shootProjectile(m, false); m.shoot = 90; }
        else if (close && m.cd <= 0) { damagePlayer(m.dmg, "slain by a skeleton"); m.cd = 30; }
      } else if (m.dmg > 0) {
        if (close && m.cd <= 0) { damagePlayer(m.dmg, `slain by ${m.type === "enderman" ? "an enderman" : "a zombie"}`); m.cd = 26; }
      }
    }
  }

  function onMobDeath(m) {
    if (m.boss) { won = true; world.dragonDead = true; showWin(); return; }
    if (m.drop) addItem(m.drop[0], m.drop[1]);
  }

  function mobHits(x, y, z) {
    const r = 0.3;
    const x0 = Math.floor(x - r), x1 = Math.floor(x + r);
    const z0 = Math.floor(z - r), z1 = Math.floor(z + r);
    const y0 = Math.floor(y), y1 = Math.floor(y + 1.7);
    for (let yy = y0; yy <= y1; yy++)
      for (let xx = x0; xx <= x1; xx++)
        for (let zz = z0; zz <= z1; zz++)
          if (B[getB(world, xx, yy, zz)].solid) return true;
    return false;
  }

  function shootProjectile(m, fire) {
    const ex = player.x, ey = player.y + EYE * 0.6, ez = player.z;
    const sx = m.x, sy = m.y + 1.0, sz = m.z;
    let dx = ex - sx, dy = ey - sy, dz = ez - sz;
    const len = Math.hypot(dx, dy, dz) || 1;
    const v = fire ? 0.34 : 0.42;
    arrows.push({ x: sx, y: sy, z: sz, vx: dx / len * v, vy: dy / len * v + (fire ? 0 : 0.04), vz: dz / len * v, life: 130, fire });
  }

  function updateArrows() {
    for (let i = arrows.length - 1; i >= 0; i--) {
      const a = arrows[i];
      a.vy -= GRAVITY * (a.fire ? 0.05 : 0.5);
      a.x += a.vx; a.y += a.vy; a.z += a.vz;
      a.life--;
      const hitBlock = B[getB(world, Math.floor(a.x), Math.floor(a.y), Math.floor(a.z))].solid;
      const dx = a.x - player.x, dy = a.y - (player.y + EYE * 0.5), dz = a.z - player.z;
      if (dx * dx + dy * dy + dz * dz < 0.55) { damagePlayer(a.fire ? 4 : 3, a.fire ? "burned by a blaze" : "shot by a skeleton"); arrows.splice(i, 1); continue; }
      if (hitBlock || a.life <= 0) arrows.splice(i, 1);
    }
  }

  function explode(m) {
    const R = 3.2;
    for (let x = Math.floor(m.x - R); x <= Math.floor(m.x + R); x++)
      for (let y = Math.floor(m.y - R); y <= Math.floor(m.y + R); y++)
        for (let z = Math.floor(m.z - R); z <= Math.floor(m.z + R); z++) {
          if (Math.hypot(x - m.x, y - m.y, z - m.z) > R) continue;
          const b = getB(world, x, y, z);
          if (b !== AIR && b !== 21 && b !== 16 && b !== 30 && b !== 32 && b !== 31) setB(world, x, y, z, AIR);
        }
    const d = Math.hypot(player.x - m.x, player.y - m.y, player.z - m.z);
    if (d < R + 1.5) damagePlayer(Math.round(22 * (1 - d / (R + 1.5))), "caught in a creeper blast");
    flash = 10;
  }

  function lookDir() {
    const cp = Math.cos(player.pitch);
    return { x: Math.sin(player.yaw) * cp, y: Math.sin(player.pitch), z: Math.cos(player.yaw) * cp };
  }

  // ---------- left click: attack or mine ----------
  function primary() {
    const dir = lookDir();
    let best = null, bestDot = 0.94;
    for (const m of mobs) {
      const mx = m.x - player.x, my = (m.y + (m.h || 1.5) / 2) - (player.y + EYE), mz = m.z - player.z;
      const len = Math.hypot(mx, my, mz);
      if (len > REACH + (m.boss ? 2 : 0) || len < 0.001) continue;
      const dot = (mx * dir.x + my * dir.y + mz * dir.z) / len;
      if (dot > bestDot) { bestDot = dot; best = m; }
    }
    if (best) { attackMob(best); return; }
    mineBlock();
  }

  function attackMob(m) {
    const h = held();
    let dmg = 1;
    if (h && h.type === "tool") { dmg = toolDamage(h.tool.kind, h.tool.tier); damageTool(h.tool); }
    m.hp -= dmg;
    m.scared = 160;
    const kx = m.x - player.x, kz = m.z - player.z, kl = Math.hypot(kx, kz) || 1;
    m.x += kx / kl * 0.4; m.z += kz / kl * 0.4; if (!m.fly) m.vy = 0.12;
    if (m.type === "creeper") m.fuse = Math.max(m.fuse, 30);
    if (m.type === "enderman" && Math.random() < 0.4 && m.hp > 0) teleportMob(m);
    addExhaustion(0.1);
  }
  function teleportMob(m) {
    for (let a = 0; a < 10; a++) {
      const ang = Math.random() * Math.PI * 2, r = 6 + Math.random() * 6;
      const x = player.x + Math.cos(ang) * r, z = player.z + Math.sin(ang) * r;
      const ix = Math.floor(x), iz = Math.floor(z);
      if (ix < 1 || ix >= W - 1 || iz < 1 || iz >= D - 1) continue;
      const h = world.heights[ix + iz * W]; if (h < 2) continue;
      m.x = x; m.z = z; m.y = h + 1; m.vy = 0; return;
    }
  }

  function damageTool(t) {
    t.uses--;
    if (t.uses <= 0) {
      const i = tools.indexOf(t);
      if (i >= 0) tools.splice(i, 1);
      toast(`Your ${toolName(t)} broke`);
      rebuildHotbar();
    }
  }

  function mineBlock() {
    const dir = lookDir();
    const r = castRay(world, player.x, player.y + EYE, player.z, dir.x, dir.y, dir.z, REACH);
    if (!r.hit) return;
    const b = getB(world, r.x, r.y, r.z);
    const def = B[b];
    if (!def || def.mh >= 99) { if (b === 30 || b === 32) toast("End portal frames can't be broken"); return; }
    const h = held();
    const heldTool = h && h.type === "tool" ? h.tool : null;
    if (def.tool === "pickaxe") {
      const lvl = heldTool && heldTool.kind === "pickaxe" ? HARVEST[heldTool.tier] : 0;
      if (lvl < def.mh) {
        toast(`Needs a ${["", "wooden", "stone", "iron", "diamond"][def.mh] || "better"} pickaxe`);
        return;
      }
    }
    // success: remove, drop, wear the tool
    const wasCrop = b === 27 || b === 28;
    setB(world, r.x, r.y, r.z, AIR);
    if (def.drop) addItem(def.drop, 1);
    if (b === 28 && Math.random() < 0.8) addItem("wheat_seeds", 1);
    if (b === 3 && Math.random() < 0.10) addItem("flint", 1);     // flint while mining stone
    if (b === 23 && Math.random() < 0.10) addItem("flint", 1);
    if (b === 5 && Math.random() < 0.06) addItem("stick", 1);     // sticks from leaves
    if (wasCrop) world.crops.delete(idx(r.x, r.y, r.z));
    if (heldTool && def.tool === heldTool.kind && def.mh < 99) damageTool(heldTool);
    addExhaustion(0.005);
  }

  // ---------- right click: place / eat / use ----------
  function secondary() {
    const h = held();
    if (!h) return;
    if (h.type === "tool") {
      if (h.tool.kind === "hoe") return tillSoil(h.tool);
      return;
    }
    if (h.type === "item") {
      const it = ITEMS[h.key];
      if (!it) return;
      if (it.use === "light") return lightPortal();
      if (it.use === "eye") return useEye();
      if (it.use === "plant") return plantSeed();
      if (it.food !== undefined) return eat(h.key, it.food);
      if (it.place !== undefined) return placeBlockId(it.place, h.key);
      return;
    }
    // block slot → place that block
    placeBlockId(h.id, h.key);
  }

  function placeTarget() {
    const dir = lookDir();
    const r = castRay(world, player.x, player.y + EYE, player.z, dir.x, dir.y, dir.z, REACH);
    if (!r.hit) return null;
    const x = r.x + r.nx, y = r.y + r.ny, z = r.z + r.nz;
    if (getB(world, x, y, z) !== AIR) return null;
    const overlapsP = x === Math.floor(player.x) && z === Math.floor(player.z) &&
      y >= Math.floor(player.y) && y <= Math.floor(player.y + P_HEIGHT);
    if (overlapsP) return null;
    return { x, y, z, r };
  }
  function placeBlockId(id, key) {
    const t = placeTarget();
    if (!t) return;
    if (!takeItem(key, 1)) return;
    setB(world, t.x, t.y, t.z, id);
  }

  function eat(key, amount) {
    if (player.eatCd > 0 || player.food >= 20) return;
    if (!takeItem(key, 1)) return;
    player.food = Math.min(20, player.food + amount);
    player.eatCd = 24;
  }

  function tillSoil(tool) {
    const dir = lookDir();
    const r = castRay(world, player.x, player.y + EYE, player.z, dir.x, dir.y, dir.z, REACH);
    if (!r.hit) return;
    const b = getB(world, r.x, r.y, r.z);
    if ((b === 1 || b === 2) && getB(world, r.x, r.y + 1, r.z) === AIR) {
      setB(world, r.x, r.y, r.z, 26);
      damageTool(tool);
      toast("Tilled farmland — plant seeds on it");
    }
  }
  function plantSeed() {
    const dir = lookDir();
    const r = castRay(world, player.x, player.y + EYE, player.z, dir.x, dir.y, dir.z, REACH);
    if (!r.hit) return;
    if (getB(world, r.x, r.y, r.z) === 26 && getB(world, r.x, r.y + 1, r.z) === AIR) {
      if (!takeItem("wheat_seeds", 1)) return;
      setB(world, r.x, r.y + 1, r.z, 27);
      world.crops.set(idx(r.x, r.y + 1, r.z), 0);
    }
  }
  function growCrops() {
    if (world.dim !== "overworld") return;
    if (tick % 20 !== 0) return;
    for (const [id, age] of world.crops) {
      const na = age + 1;
      world.crops.set(id, na);
      if (na >= 14) {
        // ripen: convert block 27 → 28
        const y = Math.floor(id / (W * D));
        const rem = id - y * W * D;
        const z = Math.floor(rem / W);
        const x = rem - z * W;
        if (getB(world, x, y, z) === 27) setB(world, x, y, z, 28);
        world.crops.delete(id);
      }
    }
  }

  // ---------- nether portal lighting ----------
  function lightPortal() {
    const dir = lookDir();
    const r = castRay(world, player.x, player.y + EYE, player.z, dir.x, dir.y, dir.z, REACH);
    if (!r.hit) { toast("Aim at the inside of an obsidian frame"); return; }
    const ax = r.x + r.nx, ay = r.y + r.ny, az = r.z + r.nz; // the empty cell we ignite
    if (getB(world, ax, ay, az) !== AIR) return;
    // try both vertical orientations (portal lies in X-Y or Z-Y plane)
    const filled = fillPortalPlane(ax, ay, az, "x") || fillPortalPlane(ax, ay, az, "z");
    if (filled) {
      // remember where this portal is so we return to it from the Nether
      world.portal = { x: player.x, y: player.y, z: player.z };
      toast("The portal flares to life!");
    } else {
      toast("That isn't a sealed obsidian rectangle");
    }
  }
  // flood-fill air within a vertical plane; succeeds only if every
  // border cell is obsidian. Returns true (and fills 29) if valid.
  function fillPortalPlane(sx, sy, sz, axis) {
    const cells = [];
    const seen = new Set();
    const stack = [[sx, sy, sz]];
    const keyOf = (x, y, z) => `${x},${y},${z}`;
    let bounded = true;
    while (stack.length) {
      const [x, y, z] = stack.pop();
      const k = keyOf(x, y, z);
      if (seen.has(k)) continue;
      seen.add(k);
      if (cells.length > 80) return false; // too big / leaking
      const b = getB(world, x, y, z);
      if (b === 19) continue;               // obsidian = wall
      if (b !== AIR && b !== 29) { bounded = false; continue; }
      cells.push([x, y, z]);
      // expand within the plane (and vertically)
      const neighbours = axis === "x"
        ? [[x + 1, y, z], [x - 1, y, z], [x, y + 1, z], [x, y - 1, z]]
        : [[x, y, z + 1], [x, y, z - 1], [x, y + 1, z], [x, y - 1, z]];
      for (const n of neighbours) {
        if (n[1] < 0 || n[1] >= H) { bounded = false; continue; }
        stack.push(n);
      }
    }
    if (!bounded || cells.length === 0 || cells.length > 60) return false;
    for (const [x, y, z] of cells) setB(world, x, y, z, 29);
    return true;
  }

  // ---------- eyes of ender ----------
  function useEye() {
    const dir = lookDir();
    const r = castRay(world, player.x, player.y + EYE, player.z, dir.x, dir.y, dir.z, REACH);
    if (r.hit && getB(world, r.x, r.y, r.z) === 30) {
      // insert an eye into a frame
      if (!takeItem("eye_of_ender", 1)) return;
      setB(world, r.x, r.y, r.z, 32);
      const fr = world.frames.find((f) => f.x === r.x && f.y === r.y && f.z === r.z);
      if (fr) fr.filled = true;
      if (world.frames.every((f) => f.filled)) activateEndPortal();
      else toast(`Eye placed — ${world.frames.filter((f) => f.filled).length}/12 frames filled`);
      return;
    }
    // otherwise: locate the stronghold
    const c = world.strongholdCenter;
    if (world.dim === "overworld" && c) {
      const dx = c.x - player.x, dz = c.z - player.z;
      const ang = Math.atan2(dx, dz) * 180 / Math.PI;
      const compass = dirToCompass(ang);
      const flat = Math.round(Math.hypot(dx, dz));
      toast(`Stronghold: ${compass} ${flat}m away — dig down to y≈${c.y}`);
    } else {
      toast("Eyes of Ender only sense the Overworld stronghold");
    }
  }
  function dirToCompass(a) {
    const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    return dirs[Math.round(((a % 360) + 360) % 360 / 45) % 8];
  }
  function activateEndPortal() {
    const c = world.endPortalCenter;
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) setB(world, c.x + dx, c.y, c.z + dz, 31);
    toast("The End Portal opens! Step in.");
  }

  // ---------- rendering ----------
  function skyColor(ry, dl) {
    if (world.dim === "nether") return [54 + ry * 14, 14, 12];
    if (world.dim === "end") {
      const star = ry > 0.1 && hash3((ry * 99) | 0, 7, 3) > 0.997 ? 120 : 0;
      return [14 + star, 8 + star, 26 + star];
    }
    const t = Math.max(0, ry);
    const top = [38 + dl * 36, 86 + dl * 70, 180 + dl * 50];
    const hor = [120 + dl * 70, 160 + dl * 60, 200 + dl * 45];
    return [hor[0] * (1 - t) + top[0] * t, hor[1] * (1 - t) + top[1] * t, hor[2] * (1 - t) + top[2] * t];
  }

  function render() {
    const dl = dayFactor();
    const eyeX = player.x, eyeY = player.y + EYE, eyeZ = player.z;
    const cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
    const syaw = Math.sin(player.yaw), cyaw = Math.cos(player.yaw);
    const fx = syaw * cp, fy = sp, fz = cyaw * cp;
    const rx = cyaw, rz = -syaw;
    const ux = -syaw * sp, uy = cp, uz = -cyaw * sp;
    const ambient = world.dim === "overworld" ? dl : world.dim === "nether" ? 0.7 : 0.62;
    const ix0 = Math.floor(eyeX), iy0 = Math.floor(eyeY), iz0 = Math.floor(eyeZ);
    const fog = world.dim === "nether" ? [80, 22, 18] : world.dim === "end" ? [16, 10, 28] : null;

    // sun/moon direction for the overworld sky (shares the day phase)
    let sunX = 0, sunY = 1, sunZ = 0;
    if (world.dim === "overworld") {
      const sa = tick / 1300;
      let vy = Math.sin(sa);
      const ch = Math.sqrt(Math.max(0, 1 - vy * vy));
      let vx = 0.55 * ch, vz = 0.78 * ch;
      const il = 1 / (Math.hypot(vx, vy, vz) || 1);
      sunX = vx * il; sunY = vy * il; sunZ = vz * il;
    }

    let p = 0;
    for (let sYp = 0; sYp < RH; sYp++) {
      const pcy = (1 - (sYp + 0.5) / RH * 2) * TAN_HALF;
      for (let sXp = 0; sXp < RW; sXp++, p++) {
        const pcx = ((sXp + 0.5) / RW * 2 - 1) * TAN_HALF * ASPECT;
        let dx = fx + rx * pcx + ux * pcy;
        let dy = fy + uy * pcy;
        let dz = fz + rz * pcx + uz * pcy;
        const invl = 1 / Math.hypot(dx, dy, dz);
        dx *= invl; dy *= invl; dz *= invl;

        let ix = ix0, iy = iy0, iz = iz0;
        const stx = dx > 0 ? 1 : -1, sty = dy > 0 ? 1 : -1, stz = dz > 0 ? 1 : -1;
        const tdx = dx === 0 ? 1e9 : Math.abs(1 / dx);
        const tdy = dy === 0 ? 1e9 : Math.abs(1 / dy);
        const tdz = dz === 0 ? 1e9 : Math.abs(1 / dz);
        let tx = dx === 0 ? 1e9 : (dx > 0 ? ix + 1 - eyeX : eyeX - ix) * tdx;
        let ty = dy === 0 ? 1e9 : (dy > 0 ? iy + 1 - eyeY : eyeY - iy) * tdy;
        let tz = dz === 0 ? 1e9 : (dz > 0 ? iz + 1 - eyeZ : eyeZ - iz) * tdz;
        let t = 0, hit = 0, face = 0;
        for (let s = 0; s < 96; s++) {
          if (tx < ty && tx < tz) { ix += stx; t = tx; tx += tdx; face = 0; }
          else if (ty < tz) { iy += sty; t = ty; ty += tdy; face = 1; }
          else { iz += stz; t = tz; tz += tdz; face = 2; }
          if (t > RENDER_DIST) break;
          const b = getB(world, ix, iy, iz);
          if (b !== AIR && B[b].render) { hit = b; break; }
        }

        let r, g, bl;
        if (hit) {
          const def = B[hit];
          const topFace = face === 1 && sty < 0;
          let fl;
          if (face === 1) fl = sty < 0 ? 1.0 : 0.5;
          else if (face === 0) fl = 0.78;
          else fl = 0.66;
          // sub-block texture from the exact hit point's face UV
          const hx = eyeX + dx * t, hy = eyeY + dy * t, hz = eyeZ + dz * t;
          let u, v;
          if (face === 1) { u = hx - ix; v = hz - iz; }
          else if (face === 0) { u = hz - iz; v = hy - iy; }
          else { u = hx - ix; v = hy - iy; }
          let tu = u * 16 | 0; if (tu > 15) tu = 15; else if (tu < 0) tu = 0;
          let tv = v * 16 | 0; if (tv > 15) tv = 15; else if (tv < 0) tv = 0;
          const baseCol = (def.top && topFace) ? def.top : def.col;
          const tc = texAdj(hit, face, topFace, tu, tv, baseCol[0], baseCol[1], baseCol[2], ix, iy, iz);
          let light = Math.max(ambient, def.light) * fl;
          if (def.light >= 0.9) light = Math.min(1.25, def.light + 0.2);
          r = tc[0] * light; g = tc[1] * light; bl = tc[2] * light;
          const sky = fog || skyColor(dy, dl);
          let f = t / RENDER_DIST; f = f * f;
          if (def.light >= 0.9) f *= 0.25;
          r = r * (1 - f) + sky[0] * f; g = g * (1 - f) + sky[1] * f; bl = bl * (1 - f) + sky[2] * f;
          depth[sYp * RW + sXp] = t;
        } else {
          let sky;
          if (world.dim === "end") {
            const st = hash3((dx * 46) | 0, (dy * 46) | 0, (dz * 46) | 0);
            const s = st > 0.994 ? 150 : 0;
            sky = [14 + s, 9 + s, 26 + s];
          } else if (world.dim === "overworld") {
            const dS = dx * sunX + dy * sunY + dz * sunZ;
            if (sunY > -0.05 && dS > 0.9988) sky = [255, 246, 206];          // sun disc
            else if (sunY > -0.05 && dS > 0.9938) { const c = skyColor(dy, dl); sky = [(c[0] + 255) / 2, (c[1] + 250) / 2, (c[2] + 210) / 2]; }
            else if (sunY < 0.05 && -dS > 0.9988) sky = [232, 234, 240];     // moon disc
            else if (sunY < 0.05 && -dS > 0.9952) { const c = skyColor(dy, dl); sky = [(c[0] + 150) / 2, (c[1] + 150) / 2, (c[2] + 165) / 2]; }
            else {
              sky = skyColor(dy, dl);
              if (sunY < -0.15 && dy > 0 && hash3((dx * 50) | 0, (dy * 50) | 0, (dz * 50) | 0) > 0.9965) sky = [200, 205, 225]; // night stars
            }
          } else {
            sky = skyColor(dy, dl);
          }
          r = sky[0]; g = sky[1]; bl = sky[2];
          depth[sYp * RW + sXp] = 1e9;
        }
        pix[p * 4] = r; pix[p * 4 + 1] = g; pix[p * 4 + 2] = bl;
      }
    }

    // billboards (mobs + projectiles)
    const sprites = [];
    for (const m of mobs) {
      const cs = camSpace(m.x, m.y + (m.h || 1.5) / 2, m.z, eyeX, eyeY, eyeZ, fx, fy, fz, rx, rz, ux, uy, uz);
      if (cs) sprites.push({ cs, mob: m });
    }
    for (const a of arrows) {
      const cs = camSpace(a.x, a.y, a.z, eyeX, eyeY, eyeZ, fx, fy, fz, rx, rz, ux, uy, uz);
      if (cs) sprites.push({ cs, arrow: a });
    }
    sprites.sort((s1, s2) => s2.cs.depth - s1.cs.depth);
    for (const s of sprites) drawSprite(s);

    bctx.putImageData(img, 0, 0);
    ctx.drawImage(buffer, 0, 0, RW, RH, 0, 0, DISPLAY_W, DISPLAY_H);

    if (player.hurt > 0) { ctx.fillStyle = `rgba(190,20,20,${player.hurt / 28})`; ctx.fillRect(0, 0, DISPLAY_W, DISPLAY_H); player.hurt--; }
    if (flash > 0) { ctx.fillStyle = `rgba(255,240,210,${flash / 14})`; ctx.fillRect(0, 0, DISPLAY_W, DISPLAY_H); flash--; }
    if (isNight()) { ctx.fillStyle = "rgba(10,12,40,0.22)"; ctx.fillRect(0, 0, DISPLAY_W, DISPLAY_H); }
  }

  function camSpace(wx, wy, wz, ex, ey, ez, fx, fy, fz, rx, rz, ux, uy, uz) {
    const ox = wx - ex, oy = wy - ey, oz = wz - ez;
    const depthC = ox * fx + oy * fy + oz * fz;
    if (depthC < 0.2) return null;
    const right = ox * rx + oz * rz;
    const up = ox * ux + oy * uy + oz * uz;
    const sx = (0.5 + (right / depthC) / (2 * TAN_HALF * ASPECT)) * RW;
    const sy = (0.5 - (up / depthC) / (2 * TAN_HALF)) * RH;
    return { sx, sy, depth: depthC };
  }

  function drawSprite(s) {
    if (s.arrow) {
      const px = s.cs.sx | 0, py = s.cs.sy | 0;
      const sz = Math.max(1, Math.round(2 / s.cs.depth * RH * 0.04));
      const c = s.arrow.fire ? [250, 150, 40] : [60, 50, 44];
      putPixelRect(px - sz, py - 1, sz * 2, 2, c[0], c[1], c[2], s.cs.depth);
      return;
    }
    const m = s.mob, def = MOB[m.type];
    const wMul = m.boss ? 1.7 : 0.5;
    const hPx = (def.h / s.cs.depth) / (2 * TAN_HALF) * RH;
    const wPx = hPx * wMul;
    const left = Math.round(s.cs.sx - wPx / 2);
    const top = Math.round(s.cs.sy - hPx / 2);
    const wi = Math.max(1, Math.round(wPx));
    const hi = Math.max(1, Math.round(hPx));
    const hurtTint = m.scared > 150 || (m.type === "creeper" && m.fuse > 0 && (tick % 8 < 4));
    for (let yy = 0; yy < hi; yy++) {
      const fyr = yy / hi;
      const isHead = fyr < 0.3;
      const c = isHead ? def.head : def.col;
      for (let xx = 0; xx < wi; xx++) {
        const fxr = xx / wi;
        // gap below the body so mobs read as legged figures, not slabs
        if (!m.boss && fyr > 0.82 && Math.abs(fxr - 0.5) < 0.13) continue;
        let rr = c[0], gg = c[1], bb = c[2];
        // blocky side shading for a 3D-ish read
        if (fxr < 0.1 || fxr > 0.9) { rr *= 0.7; gg *= 0.7; bb *= 0.7; }
        if (hurtTint) { rr = Math.min(255, rr + 90); gg *= 0.6; bb *= 0.6; }
        if (isHead) {
          if (m.type === "creeper") {
            const eye = fyr > 0.12 && fyr < 0.2 && (Math.abs(fxr - 0.34) < 0.08 || Math.abs(fxr - 0.66) < 0.08);
            const mouth = (fyr > 0.2 && fyr < 0.28 && Math.abs(fxr - 0.5) < 0.06) ||
              (fyr > 0.24 && fyr < 0.3 && (Math.abs(fxr - 0.4) < 0.06 || Math.abs(fxr - 0.6) < 0.06));
            if (eye || mouth) { rr = 12; gg = 16; bb = 12; }
          } else if (fyr > 0.1 && fyr < 0.2 && (Math.abs(fxr - 0.34) < 0.085 || Math.abs(fxr - 0.66) < 0.085)) {
            if (m.type === "enderman") { rr = 170; gg = 90; bb = 230; }
            else if (m.type === "skeleton") { rr = 22; gg = 22; bb = 26; }
            else { rr = 14; gg = 12; bb = 16; }
          }
        }
        if (m.type === "blaze" && (tick % 6 < 3)) rr = Math.min(255, rr + 30);
        putPixel(left + xx, top + yy, rr, gg, bb, s.cs.depth);
      }
    }
  }
  function putPixel(x, y, r, g, b, dep) {
    if (x < 0 || x >= RW || y < 0 || y >= RH) return;
    const di = y * RW + x;
    if (dep >= depth[di]) return;
    const p = di * 4;
    pix[p] = r; pix[p + 1] = g; pix[p + 2] = b;
  }
  function putPixelRect(x, y, w, h, r, g, b, dep) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) putPixel(x + i, y + j, r, g, b, dep);
  }

  // ---------- HUD ----------
  const statsEl = hud.querySelector("#mcStats");
  const infoEl = hud.querySelector("#mcInfo");
  const barEl = hud.querySelector("#mcBar");
  const hintEl = hud.querySelector("#mcHint");
  const toastEl = hud.querySelector("#mcToast");
  const banner = hud.querySelector("#mcBanner");
  const bannerText = hud.querySelector("#mcBannerText");
  const bannerRow = hud.querySelector("#mcBannerRow");
  const overlay = hud.querySelector("#mcOverlay");
  const questEl = side.querySelector("#mcQuest");

  function rgbStr(c) { return `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`; }

  function showBanner(text, buttons) {
    bannerText.textContent = text;
    bannerRow.innerHTML = "";
    for (const [label, fn] of buttons) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "primary"; b.textContent = label;
      b.addEventListener("click", fn);
      bannerRow.appendChild(b);
    }
    banner.classList.remove("hide");
  }
  function hideBanner() { banner.classList.add("hide"); }
  function showWin() {
    showBanner("You have completed Minecraft! 🐉", [
      ["Return to Overworld", () => { leaveDimension(); hideBanner(); canvas.requestPointerLock(); }],
    ]);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  function renderBar() {
    barEl.innerHTML = "";
    hotbar.slice(0, 9).forEach((s, i) => {
      const cell = document.createElement("div");
      cell.className = "mc-cell" + (i === sel ? " on" : "");
      let count = "";
      if (s.type === "block") count = inv[s.key] || "";
      else if (s.type === "item") count = inv[s.key] || "";
      let dur = "";
      if (s.type === "tool") dur = `<span class="dur" style="width:${Math.max(4, Math.round(s.tool.uses / s.tool.max * 100))}%;background:${s.tool.uses / s.tool.max > 0.3 ? "#3a2" : "#a33"}"></span>`;
      cell.innerHTML = `<i style="background:${rgbStr(slotColour(s))}"></i><span class="k">${i + 1}</span><span class="n">${count}</span>${dur}`;
      barEl.appendChild(cell);
    });
    if (hotbar.length === 0) {
      const cell = document.createElement("div");
      cell.className = "mc-cell";
      cell.innerHTML = `<span class="k" style="position:static;font-size:9px">empty</span>`;
      barEl.appendChild(cell);
    }
  }

  function heartStr() {
    const hearts = Math.ceil(player.hp / 2);
    let s = "";
    for (let i = 0; i < 10; i++) s += i < hearts ? "❤" : "♡";
    return `<span style="color:#ff5a6a">${s}</span>`;
  }
  function hungerStr() {
    const shanks = Math.ceil(player.food / 2);
    let s = "";
    for (let i = 0; i < 10; i++) s += i < shanks ? "🍗" : "·";
    return `<span style="font-size:13px">${s}</span>`;
  }

  let lastHp = -1, lastFood = -1, lastInfo = "";
  function updateHud() {
    if (player.hp !== lastHp || player.food !== lastFood) {
      lastHp = player.hp; lastFood = player.food;
      statsEl.innerHTML = `${heartStr()}<br>${hungerStr()}`;
    }
    const dimName = world.dim === "overworld" ? (isNight() ? "Overworld · Night" : "Overworld · Day")
      : world.dim === "nether" ? "The Nether" : "The End";
    const h = held();
    const info = `<b>${dimName}</b><br>Holding: ${h ? slotName(h) : "—"}<br>Mobs: ${mobs.length}`;
    if (info !== lastInfo) { lastInfo = info; infoEl.innerHTML = info; }
    if (toastT > 0 && --toastT === 0) toastEl.classList.remove("show");
  }

  // ---------- objectives ----------
  function hasToolKind(kind) { return tools.some((t) => t.kind === kind); }
  function updateQuest() {
    const visitedNether = !!worlds.nether;
    const q = [
      ["Punch a tree and craft a Wooden Pickaxe", hasToolKind("pickaxe")],
      ["Mine iron & craft a Stone, then Iron Pickaxe", tools.some((t) => t.kind === "pickaxe" && (t.tier === "iron" || t.tier === "diamond"))],
      ["Find diamonds & craft a Diamond Pickaxe", tools.some((t) => t.kind === "pickaxe" && t.tier === "diamond")],
      ["Mine Obsidian & craft Flint & Steel", hasItem("flint_and_steel") || visitedNether],
      ["Light a Nether portal and enter the Nether", visitedNether],
      ["Get Blaze Rods → craft Blaze Powder", hasItem("blaze_powder") || hasItem("eye_of_ender")],
      ["Get Ender Pearls from Endermen", hasItem("ender_pearl") || hasItem("eye_of_ender")],
      ["Craft Eyes of Ender & find the Stronghold", hasItem("eye_of_ender") || (worlds.overworld.frames.some((f) => f.filled))],
      ["Open the End Portal & defeat the Dragon", won],
    ];
    questEl.innerHTML = q.map(([t, done]) =>
      `<div class="q ${done ? "done" : ""}">${done ? "✓" : "○"} <b>${t}</b></div>`).join("");
  }

  // ---------- inventory / crafting overlay ----------
  function openOverlay() {
    paused = true;
    overlay.classList.remove("hide");
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    renderOverlay();
  }
  function closeOverlay() { paused = false; overlay.classList.add("hide"); }
  function toggleOverlay() { if (paused) closeOverlay(); else openOverlay(); }

  function renderOverlay() {
    const nearTable = nearBlock(24);
    const nearFurnace = nearBlock(25);
    let html = `<button type="button" class="ghost compact close" id="mcClose">Close (E)</button>`;
    // inventory
    html += `<h3>Inventory</h3><div class="mc-grid">`;
    for (const t of tools) {
      html += `<div class="mc-islot"><i style="background:${rgbStr(TIER_COL[t.tier])}"></i><span class="n" style="font-size:8px">${t.uses}</span><span class="t">${toolName(t)}</span></div>`;
    }
    for (const key of Object.keys(inv)) {
      if (inv[key] <= 0) continue;
      const col = /^\d+$/.test(key) ? B[+key].col : (ITEMS[key] ? ITEMS[key].col : [200, 200, 200]);
      const nm = /^\d+$/.test(key) ? B[+key].name : (ITEMS[key] ? ITEMS[key].name : key);
      html += `<div class="mc-islot"><i style="background:${rgbStr(col)}"></i><span class="n">${inv[key]}</span><span class="t">${nm}</span></div>`;
    }
    if (tools.length === 0 && Object.keys(inv).length === 0)
      html += `<span class="muted" style="font-size:12px">Empty — go punch a tree!</span>`;
    html += `</div>`;
    // crafting
    html += `<h3>Crafting ${nearTable ? "" : "<span class='muted' style='font-size:11px'>(stand by a Crafting Table for advanced recipes)</span>"}</h3>`;
    html += `<div class="mc-recipes">`;
    for (const rec of RECIPES) {
      if (rec.table && !nearTable) continue;
      const can = canCraft(rec);
      const ing = rec.in.map(([k, n]) => `${n}× ${itemLabel(k)}`).join(", ");
      const outName = rec.out[0] === "__tool" ? `${cap(rec.tool.tier)} ${cap(rec.tool.kind)}` : `${rec.out[1]}× ${itemLabel(rec.out[0])}`;
      html += `<div class="mc-rec ${can ? "" : "no"}"><div><b>${rec.name}</b><small>${ing}</small></div>
        <button type="button" class="secondary" data-craft="${recipeId(rec)}" ${can ? "" : "disabled"}>Make</button></div>`;
    }
    html += `</div>`;
    // smelting
    if (nearFurnace) {
      html += `<h3>Furnace — smelting <span class="muted" style="font-size:11px">(fuel: ${smeltFuel} banked)</span></h3><div class="mc-recipes">`;
      for (const inKey of Object.keys(SMELT)) {
        if (!hasItem(inKey)) continue;
        const fuelOk = smeltFuel > 0 || hasAnyFuel();
        html += `<div class="mc-rec ${fuelOk ? "" : "no"}"><div><b>${itemLabel(inKey)} → ${itemLabel(SMELT[inKey])}</b><small>have ${inv[inKey]}</small></div>
          <button type="button" class="secondary" data-smelt="${inKey}" ${fuelOk ? "" : "disabled"}>Smelt</button></div>`;
      }
      if (!Object.keys(SMELT).some((k) => hasItem(k))) html += `<span class="muted" style="font-size:12px">Nothing smeltable in your inventory.</span>`;
      html += `</div>`;
    }
    overlay.innerHTML = html;
    overlay.querySelector("#mcClose").addEventListener("click", closeOverlay);
    overlay.querySelectorAll("[data-craft]").forEach((b) =>
      b.addEventListener("click", () => { craftById(b.dataset.craft); renderOverlay(); }));
    overlay.querySelectorAll("[data-smelt]").forEach((b) =>
      b.addEventListener("click", () => { smelt(b.dataset.smelt); renderOverlay(); }));
  }
  function itemLabel(k) {
    if (k === "__tool") return "tool";
    if (/^\d+$/.test(k)) return B[+k].name;
    return ITEMS[k] ? ITEMS[k].name : k;
  }
  function recipeId(rec) { return rec.out[0] === "__tool" ? `tool:${rec.tool.kind}:${rec.tool.tier}` : `r:${rec.name}`; }
  function canCraft(rec) { return rec.in.every(([k, n]) => hasItem(k, n)); }
  function craft(rec) {
    if (!canCraft(rec)) return;
    if (rec.table && !nearBlock(24)) return;
    for (const [k, n] of rec.in) takeItem(k, n);
    if (rec.out[0] === "__tool") addTool(rec.tool.kind, rec.tool.tier);
    else addItem(rec.out[0], rec.out[1]);
  }
  function craftById(id) {
    const rec = RECIPES.find((r) => recipeId(r) === id);
    if (rec) craft(rec);
  }
  function hasAnyFuel() { return Object.keys(FUEL).some((k) => hasItem(k)); }
  function smelt(inKey) {
    if (!hasItem(inKey)) return;
    if (smeltFuel <= 0) {
      const fk = Object.keys(FUEL).find((k) => hasItem(k));
      if (!fk) return;
      takeItem(fk, 1); smeltFuel += FUEL[fk];
    }
    smeltFuel--;
    takeItem(inKey, 1);
    addItem(SMELT[inKey], 1);
  }

  // ---------- main loop ----------
  function frame() {
    if (!root.isConnected) { cleanup(); return; }
    if (!paused) {
      tick++;
      physics();
      updateMobs();
      updateArrows();
      growCrops();
    }
    render();
    updateHud();
    if (tick % 12 === 0) updateQuest();
    raf = requestAnimationFrame(frame);
  }
  let raf = requestAnimationFrame(frame);
  updateQuest();

  // ---------- input ----------
  function onKeyDown(e) {
    const k = e.key.toLowerCase();
    if (k === "e") { e.preventDefault(); toggleOverlay(); return; }
    if (paused) return;
    keys[k] = true;
    if (k >= "1" && k <= "9") { const n = +k - 1; if (n < hotbar.length) { sel = n; renderBar(); } }
    if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) e.preventDefault();
  }
  function onKeyUp(e) { keys[e.key.toLowerCase()] = false; }
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  function onMouseMove(e) {
    if (!locked || paused) return;
    player.yaw -= e.movementX * 0.0024;
    player.pitch -= e.movementY * 0.0024;
    const lim = Math.PI / 2 - 0.02;
    player.pitch = Math.max(-lim, Math.min(lim, player.pitch));
  }
  document.addEventListener("mousemove", onMouseMove);

  function onWheel(e) {
    if (paused || !locked) return;
    e.preventDefault();
    if (hotbar.length === 0) return;
    sel = (sel + (e.deltaY > 0 ? 1 : -1) + hotbar.length) % hotbar.length;
    renderBar();
  }
  canvas.addEventListener("wheel", onWheel, { passive: false });

  function onLockChange() {
    locked = document.pointerLockElement === canvas;
    hintEl.classList.toggle("hide", locked || paused);
  }
  document.addEventListener("pointerlockchange", onLockChange);

  canvas.addEventListener("mousedown", (e) => {
    e.preventDefault();
    if (paused) return;
    if (!locked) { if (!player.dead && !won) canvas.requestPointerLock(); return; }
    if (player.dead) return;
    if (e.button === 0) primary();
    else if (e.button === 2) secondary();
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ---------- side controls ----------
  function updateLeaveBtn() {
    const btn = side.querySelector("#mcLeave");
    if (world.dim === "overworld") btn.setAttribute("hidden", "");
    else btn.removeAttribute("hidden");
  }
  side.querySelector("#mcRegen").addEventListener("click", () => {
    const dim = world.dim;
    worlds[dim] = generate(dim, (Math.random() * 1e6 | 0) + 1);
    if (dim === "overworld") respawn();
    else { world = worlds[dim]; player.x = world.spawn.x; player.y = world.spawn.y; player.z = world.spawn.z; player.vy = 0; mobs.length = 0; arrows.length = 0; }
  });
  const peaceBtn = side.querySelector("#mcPeace");
  peaceBtn.addEventListener("click", () => {
    peaceful = !peaceful;
    peaceBtn.textContent = peaceful ? "Mobs: Off" : "Mobs: On";
    if (peaceful) for (let i = mobs.length - 1; i >= 0; i--) if (!mobs[i].boss) mobs.splice(i, 1);
  });
  side.querySelector("#mcLeave").addEventListener("click", () => { leaveDimension(); canvas.requestPointerLock(); });
  updateLeaveBtn();

  function cleanup() {
    cancelAnimationFrame(raf);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("pointerlockchange", onLockChange);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  canvas.focus();
}

export function renderMinecraftView() {
  const view = document.createElement("div");
  view.className = "view";
  queueMicrotask(() => makeUi(view));
  return view;
}
