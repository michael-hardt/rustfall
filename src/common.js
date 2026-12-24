// ============================================================================
// Shared constants, helpers, noise and world generation (used by host + client)
// ============================================================================
const T = DEFS.tuning, W = T.W, N = W * W;
const BD = DEFS.buildings, IT = DEFS.items;
const ITEM_LIST = Object.keys(IT);
const ITEM_IDX = Object.fromEntries(ITEM_LIST.map((k, i) => [k, i]));
const RECIPES = Object.fromEntries(DEFS.recipes.map(r => [r.id, r]));
const SMELT = {};
for (const r of DEFS.smelting) SMELT[Object.keys(r.in)[0]] = r;
const RES = [null, ...DEFS.resources];
const RCODE = {};
RES.forEach((r, i) => { if (r) RCODE[r.id] = i; });
const TREE = RCODE.tree, BERRY = RCODE.berry, CRYSTAL = RCODE.crystal;
const EN = DEFS.enemies, EN_LIST = Object.keys(EN);
const EN_IDX = Object.fromEntries(EN_LIST.map((k, i) => [k, i]));
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const N8 = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];
const TER = { GRASS: 0, MOSS: 1, SAND: 2, WATER: 3, CLIFF: 4 };
const CYCLE = T.day + T.night;
const BUILD_ORDER = ['belt', 'grabber', 'drill', 'furnace', 'generator', 'pylon', 'assembler', 'chest', 'campfire', 'workbench',
  'wall', 'steel_wall', 'turret', 'tesla', 'lamp', 'greenhouse', 'beacon'];

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const bsize = t => BD[t].size || 1;
function bcenter(b) { const s = bsize(b.type || b.t) / 2; return [b.x + s, b.y + s]; }
function bcells(b) {
  const s = bsize(b.type || b.t), out = [];
  for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) out.push((b.y + j) * W + b.x + i);
  return out;
}
function invAdd(inv, k, n) { inv[k] = (inv[k] || 0) + n; if (inv[k] <= 0) delete inv[k]; }
function sumv(o) { let s = 0; for (const k in o) s += o[k]; return s; }
function inb(x, y) { return x >= 0 && y >= 0 && x < W && y < W; }

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hash2(x, y, s) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
class Noise {
  constructor(seed) { this.s = seed; }
  noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), s = this.s;
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  fbm(x, y, oct = 4) {
    let t = 0, amp = 1, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) { t += this.noise(x * f, y * f) * amp; norm += amp; amp *= 0.5; f *= 2; }
    return t / norm;
  }
}

// ----------------------------------------------------------------------------
// World generation (host only; result is sent to clients)
// ----------------------------------------------------------------------------
function generateWorld(seed) {
  const rnd = mulberry32(seed);
  const n1 = new Noise(seed), n2 = new Noise(seed + 77);
  const h = new Float32Array(N), m = new Float32Array(N);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    h[i] = n1.fbm(x / 24, y / 24, 4);
    m[i] = n2.fbm(x / 18 + 50, y / 18 + 50, 3);
  }
  const hs = Array.from(h).sort((a, b) => a - b), ms = Array.from(m).sort((a, b) => a - b);
  const wT = hs[N * 0.11 | 0], sT = hs[N * 0.15 | 0], cT = hs[N * 0.93 | 0], med = hs[N / 2 | 0];
  const fT = ms[N * 0.62 | 0], mossT = ms[N * 0.45 | 0];
  const terrain = new Uint8Array(N), res = new Uint8Array(N), amt = new Uint16Array(N);
  const cx = W / 2, cy = W / 2;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, d = dist(x + 0.5, y + 0.5, cx, cy);
    let hv = h[i];
    if (d < 14) hv = lerp(med, hv, d / 14);
    let t;
    if (x < 2 || y < 2 || x >= W - 2 || y >= W - 2) t = TER.CLIFF;
    else if (hv < wT) t = TER.WATER;
    else if (hv < sT) t = TER.SAND;
    else if (hv > cT) t = TER.CLIFF;
    else t = m[i] > mossT ? TER.MOSS : TER.GRASS;
    terrain[i] = t;
  }
  const walk = i => terrain[i] < TER.WATER;
  const patch = (code, px, py, r, amount, force) => {
    for (let y = Math.floor(py - r - 1); y <= py + r + 1; y++) for (let x = Math.floor(px - r - 1); x <= px + r + 1; x++) {
      if (x < 3 || y < 3 || x >= W - 3 || y >= W - 3) continue;
      const i = y * W + x;
      const d = dist(x + 0.5, y + 0.5, px, py) + (hash2(x, y, seed + code) - 0.5) * 1.6;
      if (d >= r) continue;
      if (!walk(i)) { if (force) terrain[i] = TER.GRASS; else continue; }
      res[i] = code;
      amt[i] = Math.min(65000, Math.floor(amount * (0.6 + 0.4 * (1 - d / r))));
    }
  };
  // starter patches around base camp
  const a0 = rnd() * Math.PI * 2;
  ['iron', 'copper', 'coal', 'stone'].forEach((k, j) => {
    const a = a0 + j * Math.PI / 2 + (rnd() - 0.5) * 0.6, d = 10 + rnd() * 4;
    patch(RCODE[k], cx + Math.cos(a) * d, cy + Math.sin(a) * d, 3.4, 500, true);
  });
  // more patches further out
  const kinds = ['iron', 'iron', 'copper', 'copper', 'coal', 'coal', 'stone'];
  for (let n = 0; n < 24; n++) {
    const a = rnd() * Math.PI * 2, d = 22 + rnd() * 52;
    const px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d;
    if (px < 6 || py < 6 || px > W - 6 || py > W - 6) continue;
    patch(RCODE[kinds[n % kinds.length]], px, py, 2.8 + rnd() * 2.4, 700 + d * 12, false);
  }
  const crystals = [];
  for (let n = 0; n < 4; n++) {
    const a = a0 + Math.PI / 4 + n * Math.PI / 2 + (rnd() - 0.5) * 0.8, d = 54 + rnd() * 16;
    const px = clamp(cx + Math.cos(a) * d, 8, W - 8), py = clamp(cy + Math.sin(a) * d, 8, W - 8);
    patch(CRYSTAL, px, py, 2.8, 400, true);
    crystals.push([px, py]);
  }
  // trees & berries
  for (let y = 3; y < W - 3; y++) for (let x = 3; x < W - 3; x++) {
    const i = y * W + x;
    if (!walk(i) || res[i]) continue;
    const d = dist(x + 0.5, y + 0.5, cx, cy);
    if (d < 7) continue;
    const r = rnd();
    if ((m[i] > fT && r < 0.42) || r < 0.02) { res[i] = TREE; amt[i] = 3 + Math.floor(rnd() * 4); }
    else if (r < 0.026 && terrain[i] !== TER.SAND) { res[i] = BERRY; amt[i] = 5; }
  }
  for (let n = 0, tries = 0; n < 7 && tries < 200; tries++) {
    const a = rnd() * Math.PI * 2, d = 5 + rnd() * 6;
    const x = Math.floor(cx + Math.cos(a) * d), y = Math.floor(cy + Math.sin(a) * d), i = y * W + x;
    if (walk(i) && !res[i]) { res[i] = BERRY; amt[i] = 5; n++; }
  }
  // clear the camp site
  for (let y = cy - 4; y < cy + 4; y++) for (let x = cx - 4; x < cx + 4; x++) {
    const i = y * W + x; terrain[i] = TER.GRASS; res[i] = 0; amt[i] = 0;
  }
  return { terrain, res, amt, crystals };
}

// String encoding of byte grids for sending over the wire
function bytesToStr(arr) { let s = ''; for (let i = 0; i < arr.length; i += 4096) s += String.fromCharCode.apply(null, Array.from(arr.subarray(i, i + 4096), v => v + 48)); return s; }
function strToBytes(s) { const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) - 48; return a; }
