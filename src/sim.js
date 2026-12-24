// ============================================================================
// Host simulation: the authoritative world. Runs only in the host's browser.
// Clients send intents (mv, harvest, place, ...); the host sends snapshots.
// ============================================================================
const SPACING = 0.34, INF = 1e9;

class Sim {
  constructor(save, seed) {
    this.players = new Map();
    this.out = new Map();       // pid -> queued private messages
    this.events = [];
    this.saved = {};            // player state by name (survives reconnects)
    if (save) this.load(save);
    else this.newWorld(seed ?? (Math.random() * 1e9 | 0));
  }

  // ---------------------------------------------------------------- world ---
  newWorld(seed) {
    this.seed = seed;
    const w = generateWorld(seed);
    this.terrain = w.terrain; this.res = w.res; this.amt = w.amt; this.crystals = w.crystals;
    this.buildings = new Map(); this.bgrid = new Int32Array(N);
    this.nextB = 1; this.nextE = 1; this.nextItem = 1;
    this.enemies = new Map(); this.proj = []; this.pets = new Map(); this.nextPet = 1; this.delayed = [];
    this.clock = -T.firstDayBonus; this.night = 0; this.isNight = false;
    this.stats = {}; this.miles = []; this.won = false; this.lost = null;
    this.spawnQ = []; this.nightT = 0; this.time = 0;
    this.powerDirty = true; this.flow = null; this.flowT = 0;
    this.tm = { berry: 0, graze: 0, guard: 0, miles: 0 };
    this.bhpDirty = new Set();
    const pod = this.addBuilding('pod', W / 2 - 1, W / 2 - 1, 0);
    pod.store = { berries: 10, wood: 10 };
    this.saved = {};
  }

  serialize() {
    for (const p of this.players.values()) this.savePlayer(p);
    return JSON.stringify({
      v: 1, seed: this.seed, terrain: bytesToStr(this.terrain), res: bytesToStr(this.res),
      amt: Array.from(this.amt), crystals: this.crystals,
      buildings: [...this.buildings.values()], nextB: this.nextB, nextItem: this.nextItem,
      clock: this.clock, night: this.night, isNight: this.isNight, stats: this.stats, miles: this.miles,
      won: this.won, saved: this.saved, time: this.time, salv: this.salv, bags: this.bags,
    });
  }
  load(str) {
    const s = JSON.parse(str);
    this.seed = s.seed; this.terrain = strToBytes(s.terrain); this.res = strToBytes(s.res);
    this.amt = Uint16Array.from(s.amt); this.crystals = s.crystals;
    this.buildings = new Map(); this.bgrid = new Int32Array(N);
    for (const b of s.buildings) { this.buildings.set(b.id, b); for (const c of bcells(b)) this.bgrid[c] = b.id; }
    this.nextB = s.nextB; this.nextItem = s.nextItem; this.nextE = 1;
    this.enemies = new Map(); this.proj = []; this.pets = new Map(); this.nextPet = 1; this.delayed = [];
    this.clock = s.clock; this.night = s.night; this.isNight = s.isNight;
    this.stats = s.stats; this.miles = s.miles; this.won = false; this.lost = null;
    this.saved = s.saved || {}; this.time = s.time || 0;
    this.spawnQ = []; this.nightT = 0;
    this.powerDirty = true; this.flow = null; this.flowT = 0;
    this.tm = { berry: 0, graze: 0, guard: 0, miles: 0 };
    this.bhpDirty = new Set();
  }

  ev(e) { this.events.push(e); }
  send(pid, m) { const q = this.out.get(pid); if (q) q.push(m); }
  toast(text, kind) { this.ev(['toast', text, kind || '']); }
  stat(k, n = 1) { this.stats[k] = (this.stats[k] || 0) + n; }

  walkable(i) {
    if (this.terrain[i] >= TER.WATER || this.res[i] === TREE) return false;
    const b = this.bgrid[i];
    return !(b && BD[this.buildings.get(b).type].solid);
  }
  bAt(x, y) { if (!inb(x, y)) return null; const id = this.bgrid[y * W + x]; return id ? this.buildings.get(id) : null; }

  addBuilding(type, x, y, d) {
    const b = {
      id: this.nextB++, type, x, y, d, hp: BD[type].hp, progress: 0, fuel: {}, burn: 0, inp: {}, out: [],
      store: {}, items: [], recipe: null, ammo: 0, rounds: 0, cool: 0, angle: 0, charge: 0, activated: false,
      active: true, working: false, power: 0, wave: 0,
    };
    this.buildings.set(b.id, b);
    for (const c of bcells(b)) this.bgrid[c] = b.id;
    this.powerDirty = true;
    return b;
  }
  removeBuilding(b, destroyed) {
    for (const c of bcells(b)) if (this.bgrid[c] === b.id) this.bgrid[c] = 0;
    this.buildings.delete(b.id);
    this.ev(['br', b.id, destroyed ? 1 : 0]);
    this.powerDirty = true;
  }

  // -------------------------------------------------------------- players ---
  addPlayer(pid, name, color, cls) {
    const names = new Set([...this.players.values()].map(p => p.name));
    let nm = (name || 'Survivor').slice(0, 16), k = 2;
    while (names.has(nm)) nm = name.slice(0, 14) + ' ' + k++;
    const sv = this.saved[nm];
    const p = {
      id: pid, name: nm, color, x: W / 2 + (Math.random() - 0.5) * 3, y: W / 2 + 1.8, a: 0, tool: 0,
      hp: 100, hunger: 100, inv: { furnace: 1, berries: 4 }, queue: [], craftT: 0, dead: 0, clip: 0,
      invDirty: true, inspect: null, lastHarvest: 0, lastAtk: 0,
    };
    if (sv) Object.assign(p, { x: sv.x, y: sv.y, hp: Math.max(30, sv.hp), hunger: Math.max(30, sv.hunger), inv: sv.inv, clip: sv.clip || 0, sk: sv.sk, disc: sv.disc, load: sv.load, fade: sv.fade || null, startGiven: !!sv.sk });
    // older saves had profession levels 1–10: carry them over as skill points
    if (sv && !sv.sk && sv.prof) { p.sk = {}; for (const k in sv.prof) p.sk[k] = Math.min(100, (sv.prof[k][0] - 1) * 10); }
    this.initClass(p, cls);
    p.hp = sv ? Math.min(p.hp, p.maxhp) : p.maxhp;
    this.players.set(pid, p);
    this.out.set(pid, []);
    this.send(pid, this.welcome(pid));
    this.ev(['pj', pid, p.name, p.color]);
    this.toast(`${p.name} ${sv ? 'is back' : 'joined the expedition'}`);
    return p;
  }
  welcome(pid) {
    const empty = [];
    for (let i = 0; i < N; i++) if (this.res[i] === BERRY && this.amt[i] === 0) empty.push(i);
    return {
      t: 'welcome', id: pid, terrain: bytesToStr(this.terrain), res: bytesToStr(this.res), empty,
      buildings: [...this.buildings.values()].map(bClient), clock: this.clock, night: this.night,
      players: [...this.players.values()].map(p => [p.id, p.name, p.color]),
      miles: this.miles, won: this.won, stats: this.statsView(),
    };
  }
  savePlayer(p) { this.saved[p.name] = { x: p.x, y: p.y, hp: p.hp, hunger: p.hunger, inv: p.inv, clip: p.clip, sk: p.sk, disc: p.disc, load: p.load, fade: p.fade }; }
  removePlayer(pid) {
    const p = this.players.get(pid);
    if (!p) return;
    const pt = this.petOf(p); if (pt) this.killPet(pt, 1);
    // return queued crafting ingredients
    for (const rid of p.queue) for (const k in RECIPES[rid].in) invAdd(p.inv, k, RECIPES[rid].in[k]);
    p.queue = [];
    this.savePlayer(p);
    this.players.delete(pid); this.out.delete(pid);
    this.ev(['pl', pid]);
    this.toast(`${p.name} left`);
  }
  statsView() { return { nights: this.stats.nights || 0 }; }

  // -------------------------------------------------------------- intents ---
  handle(pid, m) {
    const p = this.players.get(pid);
    if (!p || !m || typeof m.t !== 'string') return;
    const fn = this['on_' + m.t];
    if (fn) { try { fn.call(this, p, m); } catch (e) { console.warn('bad msg', m, e); } }
  }
  on_mv(p, m) {
    if (p.dead > 0) return;
    if (!isFinite(m.x) || !isFinite(m.y)) return;
    p.x = clamp(+m.x, 1, W - 1); p.y = clamp(+m.y, 1, W - 1); p.a = +m.a || 0; p.tool = m.tool ? 1 : 0;
  }
  on_chat(p, m) { const t = String(m.text || '').slice(0, 200).trim(); if (t) this.ev(['chat', p.name, p.color, t]); }
  near(p, x, y, r) { return p.dead <= 0 && dist(p.x, p.y, x, y) <= r; }

  on_harvest(p, m) {
    const x = m.x | 0, y = m.y | 0;
    if (!inb(x, y) || !this.near(p, x + 0.5, y + 0.5, T.mineReach + 0.8)) return;
    const i = y * W + x, r = this.res[i];
    if (!r || this.amt[i] <= 0) return;
    const R = RES[r];
    if (this.time - p.lastHarvest < R.time * 0.6 / this.mod(p, 'mine')) return;
    p.lastHarvest = this.time;
    invAdd(p.inv, R.item, 1); p.invDirty = true;
    this.stat('harvest:' + R.item);
    if (R.item === 'iron_ore' || R.item === 'stone') this.stat('harvest:ore_any');
    this.deplete(i, 1);
  }
  deplete(i, n) {
    const r = this.res[i];
    this.amt[i] = Math.max(0, this.amt[i] - n);
    if (this.amt[i] === 0) {
      if (r === BERRY) this.ev(['tile', i, BERRY, 0]);
      else { this.res[i] = 0; this.ev(['tile', i, 0, 0]); }
    }
  }

  on_place(p, m) {
    const type = m.type, x = m.x | 0, y = m.y | 0, d = (m.d | 0) & 3;
    if (!BD[type] || type === 'pod' || !(p.inv[type] > 0)) return;
    const s = bsize(type);
    if (!this.near(p, x + s / 2, y + s / 2, T.reach + 1)) return;
    if (!this.canPlace(type, x, y)) return;
    if (type === 'beacon' && [...this.buildings.values()].some(b => b.type === 'beacon')) {
      this.send(p.id, { t: 'msg', text: 'Only one radio mast can be built.' }); return;
    }
    invAdd(p.inv, type, -1); p.invDirty = true;
    const b = this.addBuilding(type, x, y, BD[type].rot ? d : 0);
    if (type === 'assembler' && m.recipe && RECIPES[m.recipe]) b.recipe = m.recipe;
    this.stat('place:' + type);
    this.ev(['bp', bClient(b)]);
    if (type === 'beacon') this.toast(`${p.name} built the Radio Mast! Give it 150 power and start transmitting.`, 'big');
  }
  canPlace(type, x, y) {
    const s = bsize(type);
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
      const xx = x + i, yy = y + j;
      if (!inb(xx, yy) || xx < 1 || yy < 1 || xx >= W - 1 || yy >= W - 1) return false;
      const k = yy * W + xx;
      if (this.terrain[k] >= TER.WATER || this.res[k] === TREE || this.bgrid[k]) return false;
      if (type === 'drill' && !(this.res[k] && RES[this.res[k]].drill)) return false;
    }
    return true;
  }
  on_remove(p, m) {
    const b = this.bAt(m.x | 0, m.y | 0);
    if (!b || b.type === 'pod') return;
    const [cx, cy] = bcenter(b);
    if (!this.near(p, cx, cy, T.reach + 1.5)) return;
    if (b.type === 'beacon' && b.activated) { this.send(p.id, { t: 'msg', text: 'The radio mast is transmitting — it cannot be taken down now!' }); return; }
    invAdd(p.inv, b.type, 1);
    this.dumpContents(b, p.inv);
    p.invDirty = true;
    this.removeBuilding(b, false);
  }
  dumpContents(b, inv) {
    for (const k in b.fuel) invAdd(inv, k, b.fuel[k]);
    for (const k in b.inp) invAdd(inv, k, b.inp[k]);
    for (const k in b.store) invAdd(inv, k, b.store[k]);
    for (const k of b.out) invAdd(inv, k, 1);
    for (const it of b.items) invAdd(inv, it[1], 1);
    if (b.ammo) invAdd(inv, 'ammo', b.ammo);
  }
  on_rotate(p, m) {
    const b = this.bAt(m.x | 0, m.y | 0);
    if (!b || !BD[b.type].rot || !this.near(p, b.x + 0.5, b.y + 0.5, T.reach + 1.5)) return;
    b.d = ((m.d ?? b.d + 1) | 0) & 3;
    this.ev(['brot', b.id, b.d]);
  }
  on_craft(p, m) {
    const r = RECIPES[m.recipe];
    if (!r || r.machine) return;
    let n = clamp(m.n | 0, 1, 50), made = 0;
    while (n-- > 0 && p.queue.length < 60) {
      if (!Object.keys(r.in).every(k => (p.inv[k] || 0) >= r.in[k])) break;
      for (const k in r.in) invAdd(p.inv, k, -r.in[k]);
      p.queue.push(r.id); made++;
    }
    if (made) p.invDirty = true;
  }
  on_cancel(p) {
    if (!p.queue.length) return;
    const rid = p.queue.pop();
    for (const k in RECIPES[rid].in) invAdd(p.inv, k, RECIPES[rid].in[k]);
    if (!p.queue.length) p.craftT = 0;
    p.invDirty = true;
  }
  on_use(p, m) {
    const it = IT[m.item];
    if (!it || !(p.inv[m.item] > 0) || p.dead > 0) return;
    if (!it.food && !it.heal) return;
    if (it.food && p.hunger > 97 && !(it.heal && p.hp < p.maxhp)) return;
    invAdd(p.inv, m.item, -1);
    if (it.food) p.hunger = Math.min(100, p.hunger + it.food * this.mod(p, 'food'));
    if (it.heal) p.hp = Math.min(p.maxhp, p.hp + it.heal);
    p.invDirty = true;
    this.ev(['eat', p.id]);
  }
  on_swing(p, m) {
    if (p.dead > 0 || this.time - p.lastAtk < 0.33) return;
    p.lastAtk = this.time;
    const a = +m.a || 0;
    this.ev(['sw', p.id, Math.round(a * 100)]);
    for (const e of this.enemies.values()) {
      const d = dist(p.x, p.y, e.x, e.y);
      if (d > 1.5 + EN[e.type].r) continue;
      let da = Math.atan2(e.y - p.y, e.x - p.x) - a;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > 1.1 && d > 0.6) continue;
      e.x += Math.cos(a) * 0.25; e.y += Math.sin(a) * 0.25;
      this.hurtEnemy(e, 15 * this.mod(p, 'melee'), p);
    }
  }
  on_shoot(p, m) {
    if (p.dead > 0 || !(p.inv.blaster > 0) || this.time - p.lastAtk < 0.17) return;
    if (p.clip <= 0) {
      if (!(p.inv.ammo > 0)) return;
      invAdd(p.inv, 'ammo', -1); p.clip = 10;
    }
    if (!(p.mods.ammoSave && Math.random() < p.mods.ammoSave)) p.clip--;
    p.invDirty = true; p.lastAtk = this.time;
    const a = +m.a || 0, dx = Math.cos(a), dy = Math.sin(a), sx = p.x + dx * 0.4, sy = p.y + dy * 0.4;
    let maxT = 12;
    for (let t = 0; t < maxT; t += 0.2) {
      const x = sx + dx * t, y = sy + dy * t, i = (y | 0) * W + (x | 0);
      if (!inb(x | 0, y | 0) || this.terrain[i] === TER.CLIFF || this.res[i] === TREE) { maxT = t; break; }
    }
    let best = null, bt = maxT;
    for (const e of this.enemies.values()) {
      const ex = e.x - sx, ey = e.y - sy, t = ex * dx + ey * dy;
      if (t < 0 || t > bt) continue;
      const px = ex - dx * t, py = ey - dy * t;
      if (px * px + py * py < (EN[e.type].r + 0.15) ** 2) { best = e; bt = t; }
    }
    this.ev(['shot', r100(sx), r100(sy), r100(sx + dx * bt), r100(sy + dy * bt), 0]);
    if (best) this.hurtEnemy(best, 13 * this.mod(p, 'rifle'), p);
  }
  on_inspect(p, m) { p.inspect = m.id ? m.id | 0 : null; }
  on_insert(p, m) {
    const b = this.buildings.get(m.id | 0), item = m.item;
    if (!b || !IT[item] || !(p.inv[item] > 0)) return;
    const [cx, cy] = bcenter(b);
    if (!this.near(p, cx, cy, T.reach + 3)) return;
    let n = Math.min(p.inv[item], clamp(m.n | 0, 1, 999)), done = 0;
    while (n-- > 0 && this.accept(b, item, null)) done++;
    invAdd(p.inv, item, -done); p.invDirty = true;
    if (!done) this.send(p.id, { t: 'msg', text: `${BD[b.type].n} won't take ${IT[item].n} right now.` });
    if (b.type === 'turret' && done) this.stat('turret_loaded');
  }
  on_take(p, m) {
    const b = this.buildings.get(m.id | 0);
    if (!b) return;
    const [cx, cy] = bcenter(b);
    if (!this.near(p, cx, cy, T.reach + 3)) return;
    const what = m.what || 'out';
    if (what === 'out') { for (const k of b.out) invAdd(p.inv, k, 1); b.out = []; }
    if (what === 'store' || what === 'all') {
      if (m.item) { if (b.store[m.item]) { invAdd(p.inv, m.item, b.store[m.item]); delete b.store[m.item]; } }
      else { for (const k in b.store) invAdd(p.inv, k, b.store[k]); b.store = {}; }
    }
    if (what === 'all') {
      for (const k of b.out) invAdd(p.inv, k, 1); b.out = [];
      for (const k in b.fuel) invAdd(p.inv, k, b.fuel[k]); b.fuel = {};
      for (const k in b.inp) invAdd(p.inv, k, b.inp[k]); b.inp = {};
      if (b.ammo) { invAdd(p.inv, 'ammo', b.ammo); b.ammo = 0; }
    }
    p.invDirty = true;
  }
  on_deposit(p, m) { // put everything of an item category into chest/pod
    const b = this.buildings.get(m.id | 0);
    if (!b || (b.type !== 'chest' && b.type !== 'pod')) return;
    const [cx, cy] = bcenter(b);
    if (!this.near(p, cx, cy, T.reach + 3)) return;
    const cap = b.type === 'pod' ? 3000 : 500;
    for (const k of Object.keys(p.inv)) {
      if (m.item && k !== m.item) continue;
      if (!m.item && (IT[k].b || IT[k].tool || IT[k].food || k === 'ammo' || k === 'medkit')) continue; // keep gear on you
      const n = Math.min(p.inv[k], cap - sumv(b.store));
      if (n <= 0) break;
      invAdd(b.store, k, n); invAdd(p.inv, k, -n);
    }
    p.invDirty = true;
  }
  on_recipe(p, m) {
    const b = this.buildings.get(m.id | 0);
    if (!b || b.type !== 'assembler' || (m.recipe && !RECIPES[m.recipe])) return;
    for (const k in b.inp) invAdd(p.inv, k, b.inp[k]);
    b.inp = {}; b.progress = 0; b.recipe = m.recipe || null; p.invDirty = true;
    this.ev(['brec', b.id, b.recipe]);
  }
  on_activate(p, m) {
    const b = this.buildings.get(m.id | 0);
    if (!b || b.type !== 'beacon' || b.activated) return;
    b.activated = true; b.wave = 8; b.charge = 0;
    this.toast(`${p.name} is calling in a supply drop! Keep the mast powered — everything out there heard it!`, 'big');
    this.ev(['horn']);
  }

  // ----------------------------------------------------------- inventory ---
  accept(b, item, src) {
    switch (b.type) {
      case 'belt': {
        if (src && src.type === 'belt' && (src.d + 2) % 4 === b.d) return false;
        if (b.items.length && b.items[b.items.length - 1][2] < SPACING) return false;
        b.items.push([this.nextItem++, item, 0]);
        return true;
      }
      case 'furnace': {
        if (IT[item].fuel && !SMELT[item]) {
          if (sumv(b.fuel) < 10) { invAdd(b.fuel, item, 1); return true; }
          // fuel is full: pass extra coal/wood on out the front, so coal sharing an ore belt can't jam the line
          if (src && src.type === 'belt' && b.out.length < 10) { b.out.push(item); return true; }
          return false;
        }
        if (SMELT[item]) {
          const cur = Object.keys(b.inp)[0];
          if (cur && cur !== item) return false;
          if ((b.inp[item] || 0) >= 24) return false;
          invAdd(b.inp, item, 1);
          if (src && src.type === 'belt') this.stat('belt_to_furnace');
          return true;
        }
        return false;
      }
      case 'generator':
        if (!IT[item].fuel || sumv(b.fuel) >= 20) return false;
        invAdd(b.fuel, item, 1); return true;
      case 'assembler': {
        const r = RECIPES[b.recipe];
        if (!r || !r.in[item] || (b.inp[item] || 0) >= Math.max(r.in[item] * 3, 4)) return false;
        invAdd(b.inp, item, 1); return true;
      }
      case 'turret':
        if (item !== 'ammo' || b.ammo >= 25) return false;
        b.ammo++; return true;
      case 'chest': case 'pod':
        if (sumv(b.store) >= (b.type === 'pod' ? 3000 : 500)) return false;
        invAdd(b.store, item, 1); return true;
    }
    return false;
  }
  extract(src, dst) {
    switch (src.type) {
      case 'chest': case 'pod':
        for (const k in src.store) if (this.accept(dst, k, null)) { invAdd(src.store, k, -1); return true; }
        return false;
      case 'furnace': case 'assembler': case 'drill': case 'greenhouse':
        if (src.out.length && this.accept(dst, src.out[0], null)) { src.out.shift(); return true; }
        return false;
      case 'belt':
        for (let k = 0; k < src.items.length; k++) if (this.accept(dst, src.items[k][1], null)) { src.items.splice(k, 1); return true; }
        return false;
    }
    return false;
  }
  front(b) { const [dx, dy] = DIRS[b.d]; return this.bAt(b.x + dx, b.y + dy); }
  pushOut(b) {
    if (!b.out.length) return;
    const f = this.front(b);
    if (f && f !== b && this.accept(f, b.out[0], b)) b.out.shift();
  }
  refuel(b) {
    let best = null;
    for (const k in b.fuel) if (!best || IT[k].fuel > IT[best].fuel) best = k;
    if (!best) return false;
    invAdd(b.fuel, best, -1); b.burn += IT[best].fuel;
    return true;
  }

  // ---------------------------------------------------------------- power ---
  rebuildPower() {
    this.powerDirty = false;
    const nodes = [], cons = [];
    for (const b of this.buildings.values()) {
      if (b.type === 'generator' || b.type === 'pylon') nodes.push(b);
      else if (BD[b.type].power) cons.push(b);
    }
    const parent = new Map(nodes.map(n => [n.id, n.id]));
    const find = a => { while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a); } return a; };
    const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent.set(a, b); };
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const [ax, ay] = bcenter(nodes[i]), [bx, by] = bcenter(nodes[j]);
      if (dist(ax, ay, bx, by) <= 7.5) union(nodes[i].id, nodes[j].id);
    }
    const link = new Map();
    for (const c of cons) {
      const [cx, cy] = bcenter(c); let first = null;
      for (const n of nodes) {
        const [nx, ny] = bcenter(n);
        if (dist(cx, cy, nx, ny) <= BD[n.type].range + 0.5 + (bsize(c.type) - 1) * 0.7) {
          if (first === null) first = n.id; else union(first, n.id);
        }
      }
      link.set(c.id, first);
    }
    this.nets = new Map();
    const net = r => { if (!this.nets.has(r)) this.nets.set(r, { gens: [], cons: [] }); return this.nets.get(r); };
    for (const n of nodes) if (n.type === 'generator') net(find(n.id)).gens.push(n);
    this.unpowered = [];
    for (const c of cons) { const l = link.get(c.id); if (l === null) this.unpowered.push(c); else net(find(l)).cons.push(c); }
  }
  tickPower(dt) {
    if (this.powerDirty) this.rebuildPower();
    for (const net of this.nets.values()) {
      let supply = 0, demand = 0;
      const gens = [];
      for (const g of net.gens) {
        if (g.burn <= 0) this.refuel(g);
        if (g.burn > 0) { supply += BD.generator.out; gens.push(g); } else g.working = false;
      }
      for (const c of net.cons) if (c.active) demand += BD[c.type].power;
      const s = supply <= 0 ? 0 : demand <= 0 ? 1 : Math.min(1, supply / demand);
      const load = supply > 0 ? Math.min(1, demand / supply) : 0;
      for (const g of gens) { g.burn -= dt * load; g.working = load > 0; g.progress = load; }
      for (const c of net.cons) c.power = s;
    }
    for (const c of this.unpowered) c.power = 0;
  }

  // ------------------------------------------------------------ buildings ---
  tickBuildings(dt0) {
    for (const b of this.buildings.values()) {
      const dt = b.oc > this.time ? dt0 * 2 : dt0;
      switch (b.type) {
        case 'belt': this.tickBelt(b, dt); break;
        case 'drill': {
          const i = b.y * W + b.x, r = this.res[i];
          b.active = r > 0 && !!RES[r].drill && this.amt[i] > 0 && b.out.length < 5;
          b.working = b.active && b.power > 0;
          if (b.working) {
            b.progress += dt * b.power / T.drillTime;
            if (b.progress >= 1) {
              b.progress -= 1;
              b.out.push(RES[r].item); this.stat('drill_mined');
              if (r === CRYSTAL) this.stat('harvest:crystal');
              this.deplete(i, 1);
            }
          }
          this.pushOut(b); break;
        }
        case 'furnace': {
          const k = Object.keys(b.inp)[0], r = k && SMELT[k];
          b.active = !!r && b.inp[k] >= r.in[k] && b.out.length < 10;
          if (b.active && b.burn <= 0) this.refuel(b);
          b.working = b.active && b.burn > 0;
          if (b.working) {
            b.burn -= dt;
            b.progress += dt / r.time;
            if (b.progress >= 1) {
              b.progress = 0; invAdd(b.inp, k, -r.in[k]); b.out.push(r.out); this.stat('produce:' + r.out);
            }
          }
          this.pushOut(b); break;
        }
        case 'assembler': {
          const r = RECIPES[b.recipe];
          const outN = r ? Object.values(r.out)[0] : 0;
          b.active = !!r && b.out.length < Math.max(10, outN * 2) && Object.keys(r.in).every(k => (b.inp[k] || 0) >= r.in[k]);
          b.working = b.active && b.power > 0;
          if (b.working) {
            b.progress += dt * b.power / r.time;
            if (b.progress >= 1) {
              b.progress = 0;
              for (const k in r.in) invAdd(b.inp, k, -r.in[k]);
              for (const k in r.out) { for (let n = 0; n < r.out[k]; n++) b.out.push(k); this.stat('produce:' + k, r.out[k]); }
            }
          }
          this.pushOut(b); break;
        }
        case 'greenhouse':
          b.active = b.out.length < 10;
          b.working = b.active && b.power > 0;
          if (b.working) { b.progress += dt * b.power / 14; if (b.progress >= 1) { b.progress = 0; b.out.push('berries'); } }
          this.pushOut(b); break;
        case 'turret': this.tickTurret(b, dt); break;
        case 'tesla': this.tickTesla(b, dt); break;
        case 'lamp': b.active = true; b.working = b.power > 0; break;
        case 'grabber':
          b.cool -= dt; b.progress = Math.max(0, b.progress - dt * 2);
          if (b.cool <= 0) {
            b.cool = 0.6;
            const [dx, dy] = DIRS[b.d];
            const src = this.bAt(b.x - dx, b.y - dy), dst = this.bAt(b.x + dx, b.y + dy);
            if (src && dst && src !== dst && this.extract(src, dst)) b.progress = 1;
          }
          b.working = b.progress > 0; break;
        case 'pod':
          b.hp = Math.min(BD.pod.hp, b.hp + dt * 4); if (b.hp < BD.pod.hp) this.bhpDirty.add(b.id); break;
        case 'beacon': this.tickBeacon(b, dt); break;
      }
    }
  }
  tickBelt(b, dt) {
    const items = b.items;
    if (!items.length) return;
    const step = T.beltSpeed * dt;
    for (let k = 0; k < items.length; k++) {
      const it = items[k];
      const limit = k === 0 ? 1 : items[k - 1][2] - SPACING;
      it[2] = Math.max(it[2], Math.min(it[2] + step, limit));
      if (k === 0 && it[2] >= 1) {
        const f = this.front(b);
        if (f && this.accept(f, it[1], b)) { items.shift(); k--; }
        else it[2] = 1;
      }
    }
  }
  tickTurret(b, dt) {
    b.cool -= dt;
    if (b.cool > 0) return;
    const [cx, cy] = bcenter(b);
    const tgt = this.nearestEnemy(cx, cy, BD.turret.range, 'turret');
    b.working = false;
    if (!tgt) { b.cool = 0.15; return; }
    b.angle = Math.atan2(tgt.y - cy, tgt.x - cx);
    if (b.rounds <= 0 && b.ammo > 0) { b.ammo--; b.rounds = 10; }
    if (b.rounds <= 0) { b.cool = 0.3; return; }
    b.rounds--; b.cool = 0.22; b.working = true;
    this.stat('turret_shots');
    this.ev(['shot', r100(cx + Math.cos(b.angle) * 0.5), r100(cy + Math.sin(b.angle) * 0.5), r100(tgt.x), r100(tgt.y), 1]);
    this.hurtEnemy(tgt, 7, null);
  }
  tickTesla(b, dt) {
    b.active = true;
    b.working = b.power > 0.2;
    b.cool -= dt * b.power;
    if (b.cool > 0 || b.power <= 0.2) return;
    const [cx, cy] = bcenter(b);
    const targets = [...this.enemies.values()].filter(e => EN[e.type].hostile && dist(cx, cy, e.x, e.y) <= BD.tesla.range)
      .sort((a, c) => dist(cx, cy, a.x, a.y) - dist(cx, cy, c.x, c.y)).slice(0, 3);
    if (!targets.length) { b.cool = 0.2; return; }
    b.cool = 1.1;
    this.ev(['zap', r100(cx), r100(cy), targets.flatMap(e => [r100(e.x), r100(e.y)])]);
    for (const e of targets) this.hurtEnemy(e, 24, null);
  }
  tickBeacon(b, dt) {
    b.active = !!b.activated;
    b.working = b.active && b.power >= 0.999;
    if (!b.active) return;
    if (b.power > 0) b.charge = Math.min(1, b.charge + dt * b.power / T.beaconTime);
    b.wave -= dt;
    if (b.wave <= 0) { b.wave = 28; this.spawnWave(this.night + 2, 1.0); }
    if (b.charge >= 1) { b.activated = false; b.active = b.working = false; b.charge = 0; this.radioDrop(b); }
  }
  nearestEnemy(x, y, r, hostileOnly) {
    let best = null, bd = r;
    for (const e of this.enemies.values()) {
      if (hostileOnly === 'turret' ? !(EN[e.type].hostile || e.angry > 0) : hostileOnly && !this.isFoe(e)) continue;
      if (e.burrow != null) continue;
      const d = dist(x, y, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // -------------------------------------------------------------- enemies ---
  spawnEnemy(type, x, y, extra) {
    const hpm = EN[type].hostile && type !== 'stalker' ? 1 + 0.15 * Math.max(0, this.night - 1) : 1;
    const e = Object.assign({ id: this.nextE++, type, x, y, hp: EN[type].hp * hpm, max: EN[type].hp * hpm, cool: 0, a: 0, burrow: null, wx: x, wy: y, wt: 0 }, extra || {});
    this.enemies.set(e.id, e);
    return e;
  }
  hurtEnemy(e, dmg, by, src) {
    if (!this.enemies.has(e.id)) return;
    const D = EN[e.type];
    if (e.mark > 0) dmg *= 1.4;
    e.hp -= dmg;
    e.hit = 0.15;
    if (by && dmg >= 1) this.ev(['dn', r100(e.x), r100(e.y), Math.round(dmg), src && src.isPet ? EL_LIST.indexOf(src.el) : -1]);
    if (by) { e.prey = this.time + 6; by.lastHitE = e.id; by.lastHitT = this.time; }
    if (!D.hostile && !D.neutral && by) e.flee = 4;
    if (D.neutral && (src || by)) { e.angry = 12; e.angryAt = src || by; }
    if (e.hp <= 0) {
      this.enemies.delete(e.id);
      this.ev(['die', EN_IDX[e.type], r100(e.x), r100(e.y)]);
      if (by && this.players.has(by.id)) {
        this.killXP(by, e);
        if (D.meat) { invAdd(by.inv, D.meatItem || 'meat', Math.max(1, Math.round(D.meat * this.mod(by, 'meat') * (e.elite ? 3 : 1)))); by.invDirty = true; }
        if (e.elite) { invAdd(by.inv, 'crystal', 3); invAdd(by.inv, 'medkit', 1); by.invDirty = true; this.toast(`${by.name} brought down the legendary ${ELITE_NAMES[e.type]}! (+gold, +first aid)`, 'good'); }
        if (e.type === 'stalker') { invAdd(by.inv, 'crystal', 1 + (Math.random() < 0.5 ? 1 : 0)); by.invDirty = true; this.stat('harvest:crystal'); }
      }
    }
  }
  eliteStats(type) { const hp = EN[type].hp * 4; return { elite: true, hp, max: hp }; }
  hurtPlayer(p, dmg) {
    if (p.dead > 0) return;
    p.hp -= dmg * this.armorMul(p);
    this.ev(['ph', p.id]);
    if (p.hp <= 0) {
      p.hp = 0; p.dead = 6; p.queue.forEach(rid => { for (const k in RECIPES[rid].in) invAdd(p.inv, k, RECIPES[rid].in[k]); });
      p.queue = []; p.invDirty = true;
      this.toast(`${p.name} was overwhelmed!`, 'bad');
    }
  }
  hurtBuilding(b, dmg) {
    if (b.type === 'pod') return; // base camp can't be destroyed
    b.hp -= dmg;
    this.bhpDirty.add(b.id);
    if (b.hp <= 0) this.removeBuilding(b, true);
  }
  pollution() {
    let s = 0;
    for (const b of this.buildings.values()) s += BD[b.type].poll || 0;
    return s;
  }
  baseRadius() {
    let r = 8;
    for (const b of this.buildings.values()) r = Math.max(r, dist(b.x, b.y, W / 2, W / 2));
    return Math.min(r, 62);
  }
  spawnPoint() {
    const R = this.baseRadius() + 14;
    for (let tries = 0; tries < 40; tries++) {
      const a = Math.random() * Math.PI * 2;
      const x = clamp(W / 2 + Math.cos(a) * R, 4, W - 5), y = clamp(W / 2 + Math.sin(a) * R, 4, W - 5);
      const i = (y | 0) * W + (x | 0);
      if (this.walkable(i) && (!this.flow || this.flow[i] < INF)) return [x, y];
    }
    return [W / 2 + 30, W / 2];
  }
  spawnWave(n, scale) {
    const pf = 0.6 + 0.4 * Math.max(1, this.players.size), poll = this.pollution();
    const crawlers = Math.round((3 + 2.5 * n + poll / 10) * pf * scale);
    const brutes = Math.round((Math.max(0, n - 1) * 0.8 + poll / 40) * pf * scale);
    const spitters = Math.round(Math.max(0, n - 2) * 0.7 * pf * scale);
    const groups = 1 + Math.min(4, Math.floor(n / 2));
    const list = [];
    for (let k = 0; k < crawlers; k++) list.push('crawler');
    for (let k = 0; k < brutes; k++) list.push('brute');
    for (let k = 0; k < spitters; k++) list.push('spitter');
    const pts = Array.from({ length: groups }, () => this.spawnPoint());
    list.forEach((t, k) => {
      const [x, y] = pts[k % groups];
      for (let tries = 0; tries < 10; tries++) {
        const ex = x + (Math.random() - 0.5) * 3, ey = y + (Math.random() - 0.5) * 3;
        if (this.walkable((ey | 0) * W + (ex | 0))) { const el = k === 0 && n >= 2 && (t === 'crawler' || t === 'brute'); this.spawnEnemy(t, ex, ey, Object.assign({ nightE: true }, el ? this.eliteStats(t) : {})); if (el) this.toast(`The ${ELITE_NAMES[t]} leads the pack tonight!`, 'bad'); break; }
      }
    });
  }
  startNight() {
    this.night++; this.isNight = true; this.nightT = 0;
    const n = this.night, waves = n === 1 ? 1 : 2;
    this.spawnQ = [];
    for (let k = 0; k < waves; k++) this.spawnQ.push({ at: 6 + k * (T.night * 0.45), scale: 1 / waves * (k === 0 ? 1 : 1.25) });
    this.toast(`Night ${n} falls. Wolves are howling in the dark…`, 'big');
    this.ev(['horn']);
  }
  endNight() {
    this.isNight = false;
    this.stat('nights');
    for (const e of this.enemies.values()) if (e.nightE) e.burrow = Math.random() * 3;
    this.toast(`Dawn! You survived night ${this.night}.`, 'good');
  }
  computeFlow() {
    const dist_ = new Int32Array(N).fill(INF);
    const heap = new MinHeap();
    const bcost = new Int32Array(N);
    for (const b of this.buildings.values()) {
      const df = BD[b.type];
      if (!df.solid) continue;
      for (const c of bcells(b)) {
        if (b.type === 'pod') bcost[c] = 2000;
        else if (df.wall) bcost[c] = b.type === 'steel_wall' ? 400 : 140;
        else if (b.type !== 'grabber') { dist_[c] = 0; heap.push(0, c); }
        else bcost[c] = 40;
      }
    }
    for (const p of this.players.values()) if (p.dead <= 0) { const c = (p.y | 0) * W + (p.x | 0); dist_[c] = 0; heap.push(0, c); }
    const ter = this.terrain, res = this.res;
    const pass = i => ter[i] < TER.WATER && res[i] !== TREE;
    while (heap.size) {
      const [d, i] = heap.pop();
      if (d > dist_[i]) continue;
      const x = i % W, y = (i / W) | 0;
      for (const [dx, dy, c] of N8) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= W) continue;
        const j = ny * W + nx;
        if (!pass(j)) continue;
        if (dx && dy && (!pass(y * W + nx) || !pass(ny * W + x) || bcost[y * W + nx] || bcost[ny * W + x])) continue;
        const nd = d + c + bcost[j];
        if (nd < dist_[j]) { dist_[j] = nd; heap.push(nd, j); }
      }
    }
    this.flow = dist_;
  }
  enemyCanStand(x, y) { return inb(x | 0, y | 0) && this.walkable((y | 0) * W + (x | 0)); }
  moveToward(e, tx, ty, speed, dt, collide) {
    const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
    if (d < 0.01) return true;
    if (e.root > 0) { e.a = Math.atan2(dy, dx); return true; }
    if (e.slow > 0) speed *= 0.45;
    const s = Math.min(d, speed * dt), nx = e.x + dx / d * s, ny = e.y + dy / d * s;
    e.a = Math.atan2(dy, dx);
    if (!collide) { e.x = nx; e.y = ny; return true; }
    if (this.enemyCanStand(nx, ny)) { e.x = nx; e.y = ny; return true; }
    if (this.enemyCanStand(nx, e.y)) { e.x = nx; return true; }
    if (this.enemyCanStand(e.x, ny)) { e.y = ny; return true; }
    return false;
  }
  tickEnemies(dt) {
    let hostiles = 0;
    for (const e of this.enemies.values()) if (EN[e.type].hostile && e.type !== 'stalker') hostiles++;
    if (hostiles) {
      this.flowT -= dt;
      if (this.flowT <= 0 || !this.flow) { this.flowT = 1.5; this.computeFlow(); }
    }
    const alive = [...this.players.values()].filter(p => p.dead <= 0);
    for (const e of [...this.enemies.values()]) {
      const D = EN[e.type];
      e.hit = Math.max(0, (e.hit || 0) - dt);
      if (e.burrow != null) {
        e.burrow -= dt;
        if (e.burrow <= 0) { this.enemies.delete(e.id); this.ev(['burrow', r100(e.x), r100(e.y)]); }
        continue;
      }
      if (e.stun > 0) continue;
      e.cool -= dt;
      const [pl, pd, forced] = this.pickTarget(e, alive, D.hostile);
      if (!D.hostile) {
        if (D.neutral && e.angry > 0) {
          e.angry -= dt;
          const t = e.angryAt, alive_ = t && (t.isPet ? this.pets.has(t.id) : this.players.has(t.id) && !(t.dead > 0));
          if (alive_ && dist(t.x, t.y, e.x, e.y) < 16) { this.chase(e, Object.assign({}, D, { speed: D.chargeSpeed, dmg: D.dmg * (e.elite ? 1.8 : 1) }), t, dist(t.x, t.y, e.x, e.y), dt); continue; }
          e.angry = 0;
        }
        this.grazerAI(e, D, pl, pd, dt); continue;
      }
      if (e.type === 'stalker') {
        if (pl && (pd < 7.5 || forced) && dist(pl.x, pl.y, e.hx, e.hy) < 14) this.chase(e, D, pl, pd, dt);
        else if (dist(e.x, e.y, e.hx, e.hy) > 2.5) this.moveToward(e, e.hx, e.hy, D.speed * 0.6, dt, true);
        continue;
      }
      if (pl && (forced ? pd < 14 : pd < (D.ranged ? 6 : 5.5)) && !e.stuck) { this.chase(e, D, pl, pd, dt); continue; }
      e.stuck = Math.max(0, (e.stuck || 0) - dt);
      this.followFlow(e, D, dt);
    }
    // separation
    const grid = new Map();
    for (const e of this.enemies.values()) {
      const k = ((e.y | 0) >> 1) * 1000 + ((e.x | 0) >> 1);
      let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(e);
    }
    for (const l of grid.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const a = l[i], b = l[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = EN[a.type].r + EN[b.type].r;
      if (d < min && d > 0.001) {
        const push = (min - d) * 0.5, ux = dx / d * push, uy = dy / d * push;
        if (this.enemyCanStand(a.x - ux, a.y - uy)) { a.x -= ux; a.y -= uy; }
        if (this.enemyCanStand(b.x + ux, b.y + uy)) { b.x += ux; b.y += uy; }
      }
    }
  }
  chase(e, D, pl, pd, dt) {
    if (D.ranged) {
      if (pd < D.ranged) { if (e.cool <= 0) { e.cool = D.rate; this.glob(e, pl.x, pl.y); } e.a = Math.atan2(pl.y - e.y, pl.x - e.x); }
      else if (!this.moveToward(e, pl.x, pl.y, D.speed, dt, true)) e.stuck = 2;
      return;
    }
    if (pd < D.r + 0.5) {
      e.a = Math.atan2(pl.y - e.y, pl.x - e.x);
      if (e.cool <= 0) { e.cool = D.rate; this.hurtActor(pl, D.dmg); this.ev(['bite', e.id]); }
    } else if (!this.moveToward(e, pl.x, pl.y, D.speed, dt, true)) e.stuck = 2;
  }
  glob(e, tx, ty) {
    const a = Math.atan2(ty - e.y, tx - e.x), d = Math.max(1, dist(e.x, e.y, tx, ty));
    this.proj.push({ x: e.x, y: e.y, vx: Math.cos(a) * 11, vy: Math.sin(a) * 11, life: d / 11 + 0.05, dmg: EN[e.type].dmg, tx, ty });
  }
  followFlow(e, D, dt) {
    const f = this.flow;
    const cx = e.x | 0, cy = e.y | 0, ci = cy * W + cx;
    if (!f || f[ci] >= INF) { this.moveToward(e, W / 2, W / 2, D.speed, dt, false); return; }
    // ranged: shoot any target building within range
    if (D.ranged && f[ci] < 70) {
      const t = this.nearbyTarget(e.x, e.y, D.ranged);
      if (t) { const [bx, by] = bcenter(t); e.a = Math.atan2(by - e.y, bx - e.x); if (e.cool <= 0) { e.cool = D.rate; this.glob(e, bx, by); } return; }
    }
    let best = -1, bd = f[ci], bx = 0, by = 0;
    for (const [dx, dy] of N8) {
      const nx = cx + dx, ny = cy + dy;
      if (!inb(nx, ny)) continue;
      const j = ny * W + nx;
      if (f[j] < bd) {
        if (dx && dy && (!this.enemyCanStand(cx + dx + 0.5, cy + 0.5) || !this.enemyCanStand(cx + 0.5, cy + dy + 0.5))) continue;
        bd = f[j]; best = j; bx = nx; by = ny;
      }
    }
    if (best < 0) return;
    const bid = this.bgrid[best];
    const b = bid && this.buildings.get(bid);
    if (b && BD[b.type].solid) {
      const d = dist(e.x, e.y, bx + 0.5, by + 0.5);
      if (d < 0.75 + D.r) {
        e.a = Math.atan2(by + 0.5 - e.y, bx + 0.5 - e.x);
        if (e.cool <= 0) { e.cool = D.rate; this.hurtBuilding(b, D.dmg); this.ev(['bite', e.id]); }
        return;
      }
    }
    this.moveToward(e, bx + 0.5, by + 0.5, D.speed, dt, false);
  }
  nearbyTarget(x, y, r) {
    let best = null, bd = r;
    for (let yy = Math.floor(y - r); yy <= y + r; yy++) for (let xx = Math.floor(x - r); xx <= x + r; xx++) {
      const b = this.bAt(xx, yy);
      if (!b || !BD[b.type].solid || b.type === 'pod') continue;
      const d = dist(x, y, xx + 0.5, yy + 0.5);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  grazerAI(e, D, pl, pd, dt) {
    e.flee = Math.max(0, (e.flee || 0) - dt);
    if (pl && ((pd < 3.5 && !D.neutral) || e.flee > 0)) {
      const a = Math.atan2(e.y - pl.y, e.x - pl.x);
      if (!this.moveToward(e, e.x + Math.cos(a), e.y + Math.sin(a), D.speed * 1.7, dt, true)) e.wt = 0;
      return;
    }
    e.wt -= dt;
    if (e.wt <= 0) {
      e.wt = 2 + Math.random() * 5;
      e.wx = e.x + (Math.random() - 0.5) * 8; e.wy = e.y + (Math.random() - 0.5) * 8;
    }
    if (dist(e.x, e.y, e.wx, e.wy) > 0.2) if (!this.moveToward(e, e.wx, e.wy, D.speed * 0.5, dt, true)) e.wt = 0;
  }
  tickProjectiles(dt) {
    const keep = [];
    for (const pr of this.proj) {
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt;
      let hit = false;
      for (const p of this.players.values()) if (p.dead <= 0 && dist(p.x, p.y, pr.x, pr.y) < 0.45) { this.hurtPlayer(p, pr.dmg); hit = true; break; }
      if (!hit) for (const pt of this.pets.values()) if (dist(pt.x, pt.y, pr.x, pr.y) < ELEMENTS[pt.el].r + 0.1) { this.hurtPet(pt, pr.dmg); hit = true; break; }
      if (!hit && pr.life <= 0) {
        const b = this.bAt(pr.tx | 0, pr.ty | 0);
        if (b) this.hurtBuilding(b, pr.dmg);
        hit = true;
      }
      if (hit) this.ev(['splat', r100(pr.x), r100(pr.y)]);
      else keep.push(pr);
    }
    this.proj = keep;
  }

  // ---------------------------------------------------------------- tick ----
  tick(dt) {
    this.time += dt;
    // day / night
    if (!this.won) {
      this.clock += dt;
      if (!this.isNight && this.clock >= T.day) this.startNight();
      if (this.isNight) {
        this.nightT += dt;
        for (const s of this.spawnQ) if (!s.done && this.nightT >= s.at) { s.done = true; this.spawnWave(this.night, s.scale); }
      }
      if (this.clock >= CYCLE) { this.clock -= CYCLE; this.endNight(); }
    }
    this.tickPlayers(dt);
    this.tickClasses(dt);
    this.tickPower(dt);
    this.tickBuildings(dt);
    this.tickEnemies(dt);
    this.tickPets(dt);
    this.tickProjectiles(dt);
    this.tickAmbient(dt);
  }
  tickPlayers(dt) {
    for (const p of this.players.values()) {
      if (p.dead > 0) {
        p.dead -= dt;
        if (p.dead <= 0) {
          p.dead = 0; p.hp = Math.round(p.maxhp * 0.7); p.hunger = Math.max(p.hunger, 50);
          p.x = W / 2 + (Math.random() - 0.5) * 2; p.y = W / 2 + 1.8;
          this.send(p.id, { t: 'tp', x: p.x, y: p.y });
        }
        continue;
      }
      p.hunger = Math.max(0, p.hunger - T.hungerRate * dt * this.hungerMul(p));
      if (p.hunger <= 0) { p.starve = (p.starve || 0) + dt; if (p.starve > 1) { p.starve = 0; this.hurtPlayer(p, 2); } }
      else if (p.hunger > 40 && p.hp < p.maxhp) p.hp = Math.min(p.maxhp, p.hp + dt * 0.6);
      if (p.queue.length) {
        const r = RECIPES[p.queue[0]];
        p.craftT += dt * this.mod(p, 'craft');
        if (p.craftT >= r.time) {
          p.craftT = 0; p.queue.shift();
          const out = r.rand ? this.rollGeode(p) : r.out;
          for (const k in out) invAdd(p.inv, k, out[k]);
          this.stat('craft:' + r.id);
          if (this.onCrafted) this.onCrafted(p, r);
          p.invDirty = true;
        }
      }
    }
  }
  tickAmbient(dt) {
    const tm = this.tm;
    tm.berry -= dt;
    if (tm.berry <= 0) {
      tm.berry = 1;
      for (let n = 0; n < 60; n++) {
        const i = (Math.random() * N) | 0;
        if (this.res[i] === BERRY && this.amt[i] < 5) {
          if (this.amt[i] === 0) this.ev(['tile', i, BERRY, 1]);
          this.amt[i]++;
        }
      }
    }
    tm.graze -= dt;
    if (tm.graze <= 0) {
      tm.graze = 6;
      tm.graze = 4;
      let g = 0; for (const e of this.enemies.values()) if (!EN[e.type].hostile) g++;
      if (g < 30 && !this.isNight) {
        const roll = Math.random(), type = roll < 0.38 ? 'grazer' : roll < 0.62 ? 'hare' : roll < 0.86 ? 'boar' : 'moose';
        const a = Math.random() * Math.PI * 2, d = 12 + Math.random() * 55;
        const x = W / 2 + Math.cos(a) * d, y = W / 2 + Math.sin(a) * d;
        const n = type === 'boar' ? 1 + (Math.random() * 3 | 0) : type === 'hare' ? 2 : 1;
        const elite = Math.random() < 0.07 && type !== 'hare' && ![...this.enemies.values()].some(o => o.elite);
        for (let k = 0; k < n; k++) { const xx = x + (Math.random() - 0.5) * 2, yy = y + (Math.random() - 0.5) * 2; if (inb(xx | 0, yy | 0) && this.walkable((yy | 0) * W + (xx | 0))) this.spawnEnemy(type, xx, yy, elite && !k ? this.eliteStats(type) : null); }
        if (elite) this.toast(`A legendary ${ELITE_NAMES[type]} has been sighted in the wilds! (gold star on the map)`, 'big');
      }
    }
    tm.guard -= dt;
    if (tm.guard <= 0) {
      tm.guard = 45;
      for (const [hx, hy] of this.crystals) {
        let c = 0; for (const e of this.enemies.values()) if (e.type === 'stalker' && e.hx === hx) c++;
        if (c < 3) {
          const x = hx + (Math.random() - 0.5) * 4, y = hy + (Math.random() - 0.5) * 4;
          if (this.enemyCanStand(x, y)) this.spawnEnemy('stalker', x, y, { hx, hy });
        }
      }
    }
    tm.miles -= dt;
    if (tm.miles <= 0) {
      tm.miles = 1;
      for (const ms of DEFS.milestones) {
        if (this.miles.includes(ms.id)) continue;
        if ((this.stats[ms.stat] || 0) >= ms.n && (ms.id !== 'ore' || (this.stats['harvest:stone'] || 0) >= 5)) {
          this.miles.push(ms.id);
          this.ev(['mile', ms.id]);
        }
      }
    }
  }
  // the Radio Mast finished a call: a bush pilot drops two supply crates near it
  radioDrop(b) {
    const [cx, cy] = bcenter(b);
    this.stat('radio_drop');
    for (let k = 0; k < 2; k++) {
      const a = Math.random() * TAU, d = 4 + Math.random() * 4;
      const i = this.findFree(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0, 3); if (i < 0) continue;
      this.ev(['site', i, 'drop']); this.addSite(i, 'drop'); this.ev(['tile', i, this.res[i], 1]);
      this.ev(['dropFx', r100(i % W + 0.5), r100((i / W | 0) + 0.5)]);
    }
    this.toast('✈ A bush pilot answered! Two supply crates came down near the Radio Mast.', 'big');
    this.ev(['horn']);
  }
  restart() {
    const keep = [...this.players.values()];
    this.newWorld(Math.random() * 1e9 | 0);
    this.players = new Map(); this.out = new Map();
    for (const p of keep) {
      this.players.set(p.id, Object.assign(p, {
        x: W / 2 + (Math.random() - 0.5) * 3, y: W / 2 + 1.8, hunger: 100, inv: { furnace: 1, berries: 4 },
        queue: [], craftT: 0, dead: 0, clip: 0, invDirty: true, inspect: null,
      }));
      this.initClass(p); p.hp = p.maxhp;
      this.out.set(p.id, []);
    }
    for (const p of keep) this.send(p.id, this.welcome(p.id));
  }

  // ---------------------------------------------------------- networking ---
  // Returns Map(pid -> [messages]) to deliver; called ~10x per second.
  flush() {
    const players = [...this.players.values()].map(p => [p.id, r100(p.x), r100(p.y), r100(p.a), Math.ceil(p.hp), p.dead > 0 ? 1 : 0, p.tool, LOOKS.indexOf(p.look), p.cast ? EL_LIST.indexOf(p.cast.el) + 1 : 0, Math.round(100 * p.hp / p.maxhp)]);
    const enemies = [...this.enemies.values()].map(e => [e.id, EN_IDX[e.type], r100(e.x), r100(e.y), Math.round(100 * e.hp / e.max), r100(e.a), e.burrow != null ? 1 : 0, (e.stun > 0 ? 1 : 0) | (e.slow > 0 ? 2 : 0) | (e.root > 0 ? 4 : 0) | (e.mark > 0 ? 8 : 0) | (e.burn > 0 ? 16 : 0) | (e.angry > 0 ? 32 : 0) | (e.elite ? 64 : 0)]);
    const pets = this.petsView();
    const mach = [], items = [];
    for (const b of this.buildings.values()) {
      if (b.type === 'belt') {
        const [dx, dy] = DIRS[b.d];
        for (const it of b.items) items.push([it[0], ITEM_IDX[it[1]], r100(b.x + 0.5 + dx * (it[2] - 0.5)), r100(b.y + 0.5 + dy * (it[2] - 0.5))]);
      } else if (!BD[b.type].wall) {
        const flags = (b.working ? 1 : 0) | (b.power > 0 ? 2 : 0) | (b.activated ? 4 : 0);
        const extra = b.type === 'turret' ? r100(b.angle) : b.type === 'beacon' ? Math.round(b.charge * 1000) : 0;
        mach.push([b.id, flags, Math.round(b.progress * 100), extra]);
      }
    }
    const bh = [...this.bhpDirty].filter(id => this.buildings.has(id)).map(id => [id, Math.ceil(this.buildings.get(id).hp)]);
    this.bhpDirty.clear();
    const pr = this.proj.map(p => [r100(p.x), r100(p.y)]);
    const ev = this.events; this.events = [];
    const result = new Map();
    for (const p of this.players.values()) {
      const q = this.out.get(p.id) || [];
      // only belt items near this player
      const its = items.filter(it => Math.abs(it[2] / 100 - p.x) < 32 && Math.abs(it[3] / 100 - p.y) < 22);
      q.push({ t: 's', c: this.clock, n: this.night, p: players, e: enemies, i: its, m: mach, bh, pr, ev, lost: this.lost, pt: pets });
      q.push(this.classView(p));
      if (p.invDirty) {
        p.invDirty = false;
        q.push({ t: 'inv', inv: p.inv, q: p.queue, ct: p.queue.length ? p.craftT / RECIPES[p.queue[0]].time : 0, clip: p.clip, hunger: p.hunger });
      } else q.push({ t: 'hu', hunger: Math.round(p.hunger * 10) / 10, ct: p.queue.length ? p.craftT / RECIPES[p.queue[0]].time : 0 });
      if (p.inspect) {
        const b = this.buildings.get(p.inspect);
        if (b) q.push({ t: 'insp', id: b.id, fuel: b.fuel, burn: b.burn, inp: b.inp, out: b.out.length ? countList(b.out) : {}, store: b.store, recipe: b.recipe, power: b.power, active: b.active, working: b.working, ammo: b.ammo, rounds: b.rounds, charge: b.charge, activated: b.activated, hp: b.hp, progress: b.progress });
        else p.inspect = null;
      }
      result.set(p.id, q);
      this.out.set(p.id, []);
    }
    return result;
  }
}

function r100(v) { return Math.round(v * 100); }
function countList(l) { const o = {}; for (const k of l) o[k] = (o[k] || 0) + 1; return o; }
function bClient(b) { return { id: b.id, t: b.type, x: b.x, y: b.y, d: b.d, hp: Math.ceil(b.hp), r: b.recipe }; }

class MinHeap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v, rk = k[0], rv = v[0], lk = k.pop(), lv = v.pop(), n = k.length;
    if (n) {
      let i = 0;
      while (true) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    return [rk, rv];
  }
}
