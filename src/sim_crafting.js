// ============================================================================
// Host simulation: professions (cooking, fishing, mining, salvage), gear,
// food buffs, crafting stations, wreck sites and forage regrowth.
// Mixed into / wraps Sim.prototype. Runs only in the host's browser.
// ============================================================================
(() => {
const P = Sim.prototype;
const SALV = RCODE.salvage, MUSH = RCODE.mushroom, HERB = RCODE.herb;
const wrap = (name, fn) => { const orig = P[name]; P[name] = function (...a) { return fn.call(this, orig, ...a); }; };
const pick = list => { let t = 0; for (const [, w] of list) t += w; let r = Math.random() * t; for (const [k, w] of list) { r -= w; if (r <= 0) return k; } return list[0][0]; };
const FEAST = { swift: 1.1, focus: 1.4, forage: 1.25, hearty: 1, fury: 1.1, warded: 0.9 };

// ------------------------------------------------------------ world setup ---
wrap('newWorld', function (orig, seed) {
  orig.call(this, seed);
  this.salv = {}; this.placeSites(); this.growForage(true); this.placeQuartz();
});
wrap('load', function (orig, str) {
  orig.call(this, str);
  const s = JSON.parse(str);
  this.salv = s.salv || null;
  if (!this.salv) { this.salv = {}; this.placeSites(); this.growForage(true); this.placeQuartz(); }
});
wrap('welcome', function (orig, pid) { const m = orig.call(this, pid); m.salv = Object.entries(this.salv); return m; });

Object.assign(P, {
  freeTile(i, forage) {
    if (this.terrain[i] >= TER.WATER || this.res[i] || this.bgrid[i]) return false;
    const x = i % W, y = i / W | 0;
    if (x < 3 || y < 3 || x >= W - 3 || y >= W - 3) return false;
    return forage || dist(x + 0.5, y + 0.5, W / 2, W / 2) > 3.6;
  },
  findFree(cx, cy, r0, r1) {
    for (let k = 0; k < 80; k++) {
      const a = Math.random() * TAU, d = r0 + Math.random() * (r1 - r0);
      const x = Math.floor(cx + Math.cos(a) * d), y = Math.floor(cy + Math.sin(a) * d);
      if (inb(x, y) && this.freeTile(y * W + x)) return y * W + x;
    }
    return -1;
  },
  // quartz veins lie near the gold, deep in the mountains (steel pickaxe)
  placeQuartz() {
    const Q = RCODE.quartz;
    for (const [hx, hy] of this.crystals || []) {
      const a = Math.random() * TAU, d = 4 + Math.random() * 3, qx = clamp(hx + Math.cos(a) * d, 5, W - 5), qy = clamp(hy + Math.sin(a) * d, 5, W - 5);
      for (let y = Math.floor(qy - 2); y <= qy + 2; y++) for (let x = Math.floor(qx - 2); x <= qx + 2; x++) {
        const i = y * W + x;
        if (dist(x + 0.5, y + 0.5, qx, qy) > 1.8 || this.res[i] || this.bgrid[i]) continue;
        if (this.terrain[i] >= TER.WATER) this.terrain[i] = TER.GRASS;
        this.res[i] = Q; this.amt[i] = 220;
      }
    }
  },
  addSite(i, kind) { if (i < 0) return; this.res[i] = SALV; this.amt[i] = 1; this.salv[i] = kind; },
  placeSites() {
    const cx = W / 2, cy = W / 2;
    // an old dump by the camp: scrap heaps, a rusted pickup, a freight crate
    for (let k = 0; k < 5; k++) this.addSite(this.findFree(cx, cy, 4.5, 9), 'debris');
    this.addSite(this.findFree(cx, cy, 5, 8), 'cockpit');
    this.addSite(this.findFree(cx, cy, 5, 9), 'cargo');
    // remote sites worth an expedition
    const sites = [['plane', 3, 36, 66], ['cabin', 2, 24, 55], ['cargo', 4, 18, 62]];
    for (const [kind, n, r0, r1] of sites) for (let s = 0; s < n; s++) {
      const a = Math.random() * TAU, d = r0 + Math.random() * (r1 - r0);
      const sx = clamp(cx + Math.cos(a) * d, 8, W - 8), sy = clamp(cy + Math.sin(a) * d, 8, W - 8);
      this.addSite(this.findFree(sx, sy, 0, 3), kind);
      if (kind === 'plane') { for (let k = 0; k < 2; k++) this.addSite(this.findFree(sx, sy, 1.5, 4), 'debris'); this.addSite(this.findFree(sx, sy, 1.5, 4), 'cargo'); }
      if (kind === 'cabin') this.addSite(this.findFree(sx, sy, 1.5, 3), 'cabin');
    }
  },
  // mushrooms grow in the shade of trees, herbs in meadows; both regrow over time
  growForage(initial) {
    let nm = 0, nh = 0;
    if (!initial) for (let i = 0; i < N; i++) { if (this.res[i] === MUSH) nm++; else if (this.res[i] === HERB) nh++; }
    const want = initial ? 150 : 1;
    for (const [code, have] of [[MUSH, nm], [HERB, nh]]) {
      if (have >= 150) continue;
      for (let n = 0, tries = 0; n < want && tries < want * 60; tries++) {
        const i = (Math.random() * N) | 0;
        if (!this.freeTile(i, true)) continue;
        const x = i % W, y = i / W | 0;
        if (code === MUSH) { let t = 0; for (const [dx, dy] of N8) if (inb(x + dx, y + dy) && this.res[(y + dy) * W + x + dx] === TREE) t++; if (t < 2) continue; }
        else if (this.terrain[i] !== TER.MOSS && Math.random() < 0.8) continue;
        this.res[i] = code; this.amt[i] = 2 + (Math.random() < 0.4 ? 1 : 0); n++;
        if (!initial) this.ev(['tile', i, code, 1]);
      }
    }
  },
});

// ------------------------------------------------------- professions/gear ---
Object.assign(P, {

  foodV(p, k) {
    const f = p.food;
    if (!f || f.t <= this.time) return null;
    if (f.k === k) return f.v;
    if (f.k === 'feast') return FEAST[k] ?? null;
    return null;
  },
  applyFood(p, k, v, dur, dish, gourmet) {
    p.food = { k, v, t: this.time + dur, dish, g: gourmet ? 1 : 0, dur };
  },
  nearStation(p, type, r = 5) {
    for (const b of this.buildings.values()) if (b.type === type) { const [x, y] = bcenter(b); if (dist(x, y, p.x, p.y) <= r) return b; }
    return null;
  },
  rollGeode(p) {
    const out = {}, n = 2 + (Math.random() * 2 | 0);
    for (let k = 0; k < n; k++) invAdd(out, pick([['quartz', 45], ['crystal', 25], ['copper_ore', 12], ['iron_ore', 12], ['shard', 6]]), 1);
    this.skillUp(p, 'mining', 70);
    if (out.shard) this.toast(`${p.name} cracked a geode and found an Elemental Shard!`, 'good');
    return out;
  },
});

wrap('addPlayer', function (orig, pid, name, color, cls) {
  const p = orig.call(this, pid, name, color, cls);
  const sv = this.saved[p.name];
  if (sv) p.known = sv.known;
  p.known = p.known || [];
  return p;
});
wrap('savePlayer', function (orig, p) { orig.call(this, p); const s = this.saved[p.name]; s.known = p.known; });
wrap('removePlayer', function (orig, pid) { const p = this.players.get(pid); if (p && p.salv) this.salvEnd(p, false); return orig.call(this, pid); });
wrap('restart', function (orig) { for (const p of this.players.values()) p.salv = null; orig.call(this); for (const p of this.players.values()) { p.food = null; p.profDirty = true; } });

// stat hooks: gear, food and skills feed into the existing class modifiers
wrap('mod', function (orig, p, k) {
  let v = orig.call(this, p, k);
  if (!p || !p.inv) return v;
  if (k === 'mine') v *= this.foodV(p, 'forage') || 1;
  return v;
});
wrap('armorMul', function (orig, p) { return orig.call(this, p) * (this.foodV(p, 'warded') || 1); });
wrap('speedMul', function (orig, p) { return orig.call(this, p) * (this.foodV(p, 'swift') || 1); });
wrap('hungerMul', function (orig, p) { return orig.call(this, p) * (this.foodV(p, 'hearty') ? 0.6 : 1); });
wrap('hurtEnemy', function (orig, e, dmg, by, src) {
  if (by && by.inv) { dmg *= this.foodV(by, 'fury') || 1; }
  return orig.call(this, e, dmg, by, src);
});
const HIDES = { grazer: [1, 1], hare: [1, 0], boar: [1, 1], moose: [3, 2], crawler: [0.25, 0], brute: [2, 1], stalker: [2, 1] };
wrap('killXP', function (orig, by, e) {
  orig.call(this, by, e);
  const h = HIDES[e.type]; if (!h || !by || !by.inv) return;
  const m = (this.eqHas(by, 'charm') ? 1.5 : 1) * (e.elite ? 3 : 1), r = v => { const x = v * m; return Math.floor(x) + (Math.random() < x % 1 ? 1 : 0); };
  if (h[0]) invAdd(by.inv, 'hide', r(h[0]));
  if (h[1]) invAdd(by.inv, 'bone', r(h[1]));
  by.invDirty = true;
});
wrap('classView', function (orig, p) {
  const v = orig.call(this, p), f = p.food;
  v.food = f && f.t > this.time ? [f.k, Math.ceil(f.t - this.time), f.dish, f.g, f.dur] : 0;
  v.cozy = p.cozy ? 1 : 0;
  return v;
});

// harvest, mining, salvage quick-search and scavenging live in sim_gather.js

// -------------------------------------------------------------- stations ---
wrap('on_craft', function (orig, p, m) {
  const r = RECIPES[m.recipe];
  if (r && r.st && !this.nearStation(p, r.st)) { this.send(p.id, { t: 'msg', text: `${IT[Object.keys(r.out)[0]].n} needs a ${BD[r.st].n} within 5 tiles.` }); return; }
  return orig.call(this, p, m);
});
wrap('addBuilding', function (orig, type, x, y, d) {
  const b = orig.call(this, type, x, y, d);
  if (type === 'campfire') b.burn = 60; // tinder: lit straight away
  return b;
});
wrap('accept', function (orig, b, item, src) {
  if (b.type === 'campfire') { if (!IT[item].fuel || sumv(b.fuel) >= 20) return false; invAdd(b.fuel, item, 1); return true; }
  return orig.call(this, b, item, src);
});
wrap('tickBuildings', function (orig, dt) {
  orig.call(this, dt);
  for (const b of this.buildings.values()) {
    if (b.type !== 'campfire') continue;
    if (b.burn <= 0) this.refuel(b);
    b.active = true; b.working = b.burn > 0;
    if (b.working) b.burn -= dt * 0.15;
    b.progress = clamp(b.burn / 40, 0, 1);
  }
});
wrap('tickPlayers', function (orig, dt) {
  orig.call(this, dt);
  for (const p of this.players.values()) {
    if (p.dead > 0) continue;
    // cozy: resting by a lit campfire
    let cozy = false;
    for (const b of this.buildings.values()) if (b.type === 'campfire' && b.working && dist(b.x + 0.5, b.y + 0.5, p.x, p.y) < 3.2) { cozy = true; break; }
    p.cozy = cozy;
    if (cozy) p.hp = Math.min(p.maxhp, p.hp + 1.5 * dt * (this.campLv && this.campLv() >= 1 ? 2 : 1));
    const hearty = this.foodV(p, 'hearty'); if (hearty) p.hp = Math.min(p.maxhp, p.hp + hearty * dt);
    const focus = (this.foodV(p, 'focus') || 1) * 1;
    if (focus > 1 && p.mpMax) p.mp = Math.min(p.mpMax, p.mp + p.mpRegen * (focus - 1) * dt);
    // salvage: walking away ends the search (you keep what you pulled)
    if (p.salv && !this.near(p, (p.salv.i % W) + 0.5, (p.salv.i / W | 0) + 0.5, 5)) this.salvEnd(p, false);
  }
});
wrap('tickAmbient', function (orig, dt) {
  orig.call(this, dt);
  this.tm.forage = (this.tm.forage || 0) - dt;
  if (this.tm.forage <= 0) { this.tm.forage = 4; this.growForage(false); }
});
wrap('flush', function (orig) {
  for (const p of this.players.values()) if (p.profDirty) { p.profDirty = false; this.send(p.id, { t: 'prof', sk: p.sk, disc: p.disc, fade: p.fade, known: p.known }); }
  return orig.call(this);
});

// --------------------------------------------------------------- eating ---
wrap('on_use', function (orig, p, m) {
  const it = IT[m.item];
  if (!it || !it.dish || !(p.inv[m.item] > 0) || p.dead > 0) return orig.call(this, p, m);
  const d = DISHES[it.dish];
  invAdd(p.inv, m.item, -1); p.invDirty = true;
  p.hunger = Math.min(100, p.hunger + it.food * this.mod(p, 'food'));
  if (it.heal) p.hp = Math.min(p.maxhp, p.hp + it.heal);
  this.ev(['eat', p.id]);
  if (!d || !d.buff) return;
  let { k, v, dur } = d.buff;
  if (it.gourmet) { v = k === 'hearty' ? v * 1.5 : v > 1 ? 1 + (v - 1) * 1.5 : 1 - (1 - v) * 1.5; dur *= this.profL(p, 'cooking') >= 10 ? 2 : 1.5; }
  v = Math.round(v * 100) / 100;
  if (k === 'feast') {
    let n = 0;
    for (const o of this.players.values()) if (o.dead <= 0 && dist(o.x, o.y, p.x, p.y) < 9) { this.applyFood(o, k, v, dur, it.dish, it.gourmet); if (o !== p) n++; }
    this.toast(`${p.name} laid out a ${it.n}!${n ? ` ${n} friend${n > 1 ? 's' : ''} joined the feast.` : ''}`, 'good');
  } else this.applyFood(p, k, v, dur, it.dish, it.gourmet);
  this.send(p.id, { t: 'fed', k, v, dur, dish: it.dish, g: it.gourmet ? 1 : 0 });
});

// -------------------------------------------------------------- cooking ---
// The cooking minigame runs on the cook's own screen; the host checks the
// station, ingredients and recipe, then hands out the dish.
P.on_cook = function (p, m) {
  const b = this.buildings.get(m.id | 0);
  if (!b || b.type !== 'campfire' || p.dead > 0 || !this.near(p, b.x + 0.5, b.y + 0.5, 5)) return;
  if (!b.working) { this.send(p.id, { t: 'msg', text: 'The fire is out. Add wood or coal.' }); return; }
  if (this.time - (p.lastCook || 0) < 2) return;
  const L = this.profL(p, 'cooking'), slots = L >= 4 ? 4 : 3;
  const ings = (Array.isArray(m.ings) ? m.ings : []).filter(k => ING_LIST.includes(k)).slice(0, slots);
  if (!ings.length) return;
  const need = {}; for (const k of ings) need[k] = (need[k] || 0) + 1;
  for (const k in need) if ((p.inv[k] || 0) < need[k]) { this.send(p.id, { t: 'msg', text: 'Missing ingredients.' }); return; }
  for (const k in need) invAdd(p.inv, k, -need[k]);
  p.lastCook = this.time;
  const dish = matchDish(ings), D = DISHES[dish] || MYSTERY;
  const q = clamp(m.q | 0, 0, 3);
  let key = q === 0 ? 'charred' : dish ? (q === 3 ? dish + '_g' : dish) : 'mystery';
  let n = q === 0 ? 1 : (D.serves || 1) + (L >= 6 && Math.random() < 0.25 ? 1 : 0);
  invAdd(p.inv, key, n); p.invDirty = true;
  this.stat('cooked');
  if (this.bump && q > 0) { this.bump('cooked'); if (q === 3) this.bump('gourmet'); }
  let found = false;
  if (dish && q > 0 && !p.known.includes(dish)) { p.known.push(dish); found = true; p.profDirty = true; }
  // bigger, fussier dishes teach more; cooking them well teaches faster
  this.skillUp(p, 'cooking', 12 + ings.length * 16 + (D.style && D.style.includes('delicate') ? 15 : 0), [0.3, 0.8, 1.2, 1.8][q] * (found ? 3 : 1) * (m.kiss ? 1.3 : 1));
  this.ev(['cooked', p.id, key, q, n, found ? 1 : 0, m.kiss ? 1 : 0, r100(b.x + 0.5), r100(b.y + 0.5)]);
  if (found) this.toast(`${p.name} discovered a new recipe: ${D.n}!`, 'good');
};
function matchDish(ings) {
  const s = [...ings].sort().join(',');
  for (const k in DISHES) if ([...DISHES[k].ing].sort().join(',') === s) return k;
  return null;
}
P.matchDish = matchDish;

// -------------------------------------------------------------- fishing ---
P.on_fish = function (p, m) {
  const x = m.x | 0, y = m.y | 0;
  if (!(p.inv.rod > 0) || p.dead > 0 || !inb(x, y) || this.terrain[y * W + x] !== TER.WATER) return;
  if (dist(p.x, p.y, x + 0.5, y + 0.5) > 9 || this.time - (p.lastFish || 0) < 2.5) return;
  p.lastFish = this.time;
  const L = this.profL(p, 'fishing');
  let kind = ['fish', 'pike', 'junk', 'treasure'][m.kind | 0] || 'fish';
  if (kind === 'treasure' && L < 10) kind = 'fish';
  const item = kind === 'junk' ? (Math.random() < 0.5 ? 'scrap' : 'wood') : kind === 'treasure' ? pick([['geode', 40], ['crystal', 25], ['shard', 15], ['radio_part', 8], ['ration', 12]]) : kind;
  invAdd(p.inv, item, 1); p.invDirty = true;
  this.stat('fish'); this.stat('fish:' + kind);
  this.skillUp(p, 'fishing', { fish: 45, pike: 80, junk: 12, treasure: 110 }[kind], m.perfect ? 1.6 : 1);
  this.ev(['catch', p.id, r100(x + 0.5), r100(y + 0.5), ITEM_IDX[item], kind === 'pike' || kind === 'treasure' ? 1 : 0]);
};

// -------------------------------------------------------------- salvage ---
// Push-your-luck: the pile shows three parts at a time. Each pull strains
// the wreck; if stability hits zero it collapses and half your haul is lost.
Object.assign(P, {
  on_salv_open(p, m) {
    const x = m.x | 0, y = m.y | 0; if (!inb(x, y)) return;
    const i = y * W + x;
    if (this.res[i] !== SALV || p.dead > 0 || !this.near(p, x + 0.5, y + 0.5, 4)) return;
    if (p.salv) this.salvEnd(p, false);
    for (const o of this.players.values()) if (o.salv && o.salv.i === i) { this.send(p.id, { t: 'msg', text: `${o.name} is already searching this wreckage.` }); return; }
    const kind = this.salv[i] || 'debris', K = SALV_KINDS[kind], L = this.profL(p, 'salvage');
    const pile = [];
    const g = K.guaranteed ? 2 + (Math.random() * (K.size - 2) | 0) : -1;
    for (let n = 0; n < K.size; n++) {
      const item = n === g ? K.guaranteed : pick(K.loot);
      const rare = SALV_RARE.has(item);
      const risk = clamp((rare ? 2 : 1) + (Math.random() < 0.45 ? 1 : 0) - (Math.random() < 0.15 ? 1 : 0), 1, 3);
      const cnt = { scrap: 2 + (Math.random() * 3 | 0), alum: 1 + (Math.random() * 3 | 0), wire: 2 + (Math.random() * 3 | 0), ammo: 3 + (Math.random() * 4 | 0), ration: 1 + (Math.random() * 2 | 0), wood: 3 + (Math.random() * 4 | 0), hide: 1 + (Math.random() * 2 | 0), gear: 1 + (Math.random() * 2 | 0) }[item] || 1;
      pile.push({ item, n: cnt, risk, shown: L >= 3 ? risk : clamp(risk + (Math.random() < 0.35 ? (Math.random() < 0.5 ? -1 : 1) : 0), 1, 3), rare, size: cnt >= 3 || risk === 3 ? 2 : risk === 1 ? 0 : 1 });
    }
    p.salv = { i, kind, pile, stab: 100 + Math.round(0.4 * this.sk(p, 'salvage')), max: 100 + Math.round(0.4 * this.sk(p, 'salvage')), haul: {}, braces: 0, free: L >= 9 ? 1 : 0, pulls: 0, last: null };
    this.salvSend(p);
  },
  salvSend(p, extra) {
    const s = p.salv; if (!s) return;
    const L = this.profL(p, 'salvage');
    this.send(p.id, Object.assign({ t: 'salv', i: s.i, kind: s.kind, stab: Math.round(s.stab), max: s.max, haul: s.haul, left: s.pile.length, brace: s.free > 0 ? 0 : 2 + s.braces * 2, last: s.last,
      cards: s.pile.slice(0, 3).map(c => [c.size, c.shown, L >= 5 && c.rare ? 1 : 0, L >= 3 ? 1 : 0]) }, extra || {}));
  },
  on_salv_pick(p, m) {
    const s = p.salv; if (!s) return;
    const k = clamp(m.k | 0, 0, Math.min(2, s.pile.length - 1)), c = s.pile.splice(k, 1)[0];
    if (!c) return;
    s.pulls++;
    s.stab -= c.risk * (9 + Math.random() * 8);
    if (s.stab <= 0) {
      // collapse: half the haul is buried, and it hurts
      for (const it in s.haul) { s.haul[it] = Math.floor(s.haul[it] / 2); if (!s.haul[it]) delete s.haul[it]; }
      this.hurtPlayer(p, 12);
      this.ev(['salvC', r100((s.i % W) + 0.5), r100((s.i / W | 0) + 0.5)]);
      this.send(p.id, { t: 'msg', text: 'The wreckage collapses! Half your haul is buried under it.' });
      this.skillUp(p, 'salvage', SALV_KINDS[s.kind].dif, 0.6);
      this.salvEnd(p, true);
      return;
    }
    invAdd(s.haul, c.item, c.n);
    this.skillUp(p, 'salvage', SALV_KINDS[s.kind].dif, (c.rare ? 2 : 1.2) * (s.stab < 30 ? 1.5 : 1));
    s.last = [c.item, c.n, c.rare ? 1 : 0];
    this.ev(['salvP', p.id, r100((s.i % W) + 0.5), r100((s.i / W | 0) + 0.5), c.rare ? 1 : 0]);
    if (!s.pile.length) { this.salvEnd(p, false, true); return; }
    this.salvSend(p);
  },
  on_salv_brace(p) {
    const s = p.salv; if (!s) return;
    const cost = s.free > 0 ? 0 : 2 + s.braces * 2;
    if ((p.inv.wood || 0) < cost) { this.send(p.id, { t: 'msg', text: `Bracing needs ${cost} wood.` }); return; }
    if (cost) { invAdd(p.inv, 'wood', -cost); p.invDirty = true; s.braces++; } else s.free--;
    s.stab = Math.min(s.max, s.stab + (this.profL(p, 'salvage') >= 7 ? 32 : 22));
    s.last = null;
    this.salvSend(p, { braced: 1 });
  },
  on_salv_take(p) { if (p.salv) this.salvEnd(p, false); },
  salvEnd(p, collapsed, cleared) {
    const s = p.salv; if (!s) return;
    p.salv = null;
    for (const it in s.haul) { invAdd(p.inv, it, s.haul[it]); this.stat('salv:' + it, s.haul[it]); }
    p.invDirty = true;
    if (cleared && this.bump) this.bump('salvClear');
    if (cleared) this.skillUp(p, 'salvage', SALV_KINDS[s.kind].dif + 10, 2);
    if (s.haul.radio_part) this.toast(`${p.name} salvaged Radio Parts! (${(this.stats['salv:radio_part'] || 0)}/4 for the Radio Mast)`, 'good');
    // the wreck is picked clean
    this.res[s.i] = 0; this.amt[s.i] = 0; delete this.salv[s.i];
    this.ev(['tile', s.i, 0, 0]);
    this.send(p.id, { t: 'salvEnd', haul: s.haul, collapsed: collapsed ? 1 : 0, cleared: cleared ? 1 : 0 });
  },
});
})();
