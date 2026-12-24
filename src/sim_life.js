// ============================================================================
// Host simulation: the long game.
//   Balance     per-skill rates, "routine" for combat skills, learning from
//               friends, respawn protection and campfire respawn, crafting
//               from smelting and building.
//   Gear wear   worn gear wears with use; repair at a workbench (Tinkering).
//   Camp        bounties at the notice board earn renown; camp levels give
//               everyone perks.
//   Journal     first discoveries (catches, wildlife, geology, finds, places,
//               nights) with milestone rewards.
//   Expeditions four far-off places with loot and guardians.
//   Nights      wolf, quiet, alpha and fog nights. Daytime events: supply
//               drops, migrating herds, meteor showers.
//   Perks       tracker, ore sense (geode pockets), smoking jerky, glowfin.
// ============================================================================
(() => {
const P = Sim.prototype;
const wrap = (name, fn) => { const orig = P[name]; P[name] = function (...a) { return fn.call(this, orig, ...a); }; };
const pick = list => { let t = 0; for (const [, w] of list) t += w; let r = Math.random() * t; for (const [k, w] of list) { r -= w; if (r <= 0) return k; } return list[0][0]; };
const wpick = obj => pick(Object.entries(obj).map(([k, v]) => [k, v.w]));
const rint = ([a, b]) => a + (Math.random() * (b - a + 1) | 0);
const DIRN = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const dirOf = (x, y) => DIRN[((Math.round(Math.atan2(y - W / 2, x - W / 2) / (Math.PI / 4)) % 8) + 8) % 8];
const ROCKS = new Set(['stone', 'coal', 'iron', 'copper', 'crystal', 'quartz'].map(k => RCODE[k]).filter(Boolean));
const JR_ITEMS = { fish: 'fish', pike: 'fish', glowfin: 'fish', stone: 'geology', coal: 'geology', copper_ore: 'geology', iron_ore: 'geology', crystal: 'geology', quartz: 'geology', geode: 'geology', shard: 'geology', radio_part: 'finds', circuit: 'finds', charm: 'finds', rod: 'finds', steel: 'finds', medkit: 'finds' };

// ================================================================ state ===
const freshLife = () => ({ renown: 0, bounties: [], pois: [], nightType: null, markers: [], pockets: [], dayEv: { day: -1, at: 0 } });
wrap('newWorld', function (orig, seed) {
  orig.call(this, seed);
  this.life = freshLife();
  this.seedPockets(); this.placePois(); this.fillBounties();
});
wrap('serialize', function (orig) {
  const s = JSON.parse(orig.call(this));
  s.life = Object.assign({}, this.life, { pockets: [...this.pocketSet] });
  return JSON.stringify(s);
});
wrap('load', function (orig, str) {
  const r = orig.call(this, str), s = JSON.parse(str);
  this.life = Object.assign(freshLife(), s.life || {});
  this.pocketSet = new Set(this.life.pockets || []);
  if (!s.life) { this.seedPockets(); this.placePois(); }
  this.fillBounties();
  return r;
});
wrap('restart', function (orig) {
  orig.call(this);
  for (const p of this.players.values()) { p.dur = {}; p.lifeDirty = true; }
  this.campDirty = true; this.poiDirty = true;
});
wrap('welcome', function (orig, pid) {
  const m = orig.call(this, pid);
  m.life = this.campView(); m.pois = this.poiView();
  return m;
});
wrap('addPlayer', function (orig, pid, name, color, cls) {
  const p = orig.call(this, pid, name, color, cls), sv = this.saved[p.name];
  p.dur = sv && sv.dur ? Object.assign({}, sv.dur) : {};
  p.jr = sv && sv.jr ? JSON.parse(JSON.stringify(sv.jr)) : {};
  p.jrMile = sv && sv.jrMile || 0;
  p.rt = {}; p.rtHurt = 0; p.lifeDirty = true;
  return p;
});
wrap('savePlayer', function (orig, p) { orig.call(this, p); Object.assign(this.saved[p.name], { dur: p.dur, jr: p.jr, jrMile: p.jrMile }); });

Object.assign(P, {
  campLv() { return campLevel(this.life ? this.life.renown : 0); },
  campView() { const L = this.life; return { renown: L.renown, lv: this.campLv(), bounties: L.bounties, night: L.nightType, markers: L.markers }; },
  poiView() { return this.life.pois.map(o => ({ k: o.k, x: o.x, y: o.y, found: o.found ? 1 : 0, known: o.known ? 1 : 0, cleared: o.cleared ? 1 : 0 })); },

  // ======================================================= skill balance ===
  // learning together: friends nearby sometimes pick up the trick
  teachNearby(p, k, dif) {
    for (const o of this.players.values()) {
      if (o === p || o.dead > 0 || dist(o.x, o.y, p.x, p.y) > 6 || this.sk(o, k) >= this.sk(p, k) || Math.random() > 0.25) continue;
      this._teach = true;
      const ok = this.skillUp(o, k, dif, 0.5);
      this._teach = false;
      if (ok && this.time - (o.teachMsg || -99) > 30) { o.teachMsg = this.time; this.send(o.id, { t: 'msg', text: `You picked up a trick from ${p.name}.` }); }
    }
  },
  routine(p, key, add) {
    p.rt = p.rt || {};
    const r = p.rt[key] || { v: 0, t: this.time };
    r.v = r.v * Math.pow(0.5, (this.time - r.t) / ROUTINE_HALF) + add; r.t = this.time;
    p.rt[key] = r;
    return 1 / (1 + r.v / ROUTINE_K);
  },

  // ============================================================ gear wear ===
  durOf(p, k) { const v = p.dur && p.dur[k]; return v == null ? 1 : v; },
  wearSlot(p, slot, amount) {
    const k = p.eq && p.eq[slot]; if (!k || !(amount > 0)) return;
    if (slot === 'charm' || slot === 'trinket') return;
    const before = this.durOf(p, k);
    if (before <= 0) return;
    const after = Math.max(0, before - amount * (this.sk(p, 'tinkering') >= 50 ? 0.75 : 1));
    p.dur[k] = Math.round(after * 10000) / 10000;
    if (Math.round(before * 100) !== Math.round(after * 100)) p.lifeDirty = true;
    if (before > 0.25 && after <= 0.25) this.send(p.id, { t: 'msg', text: `Your ${IT[k].n} is wearing out (25%). Repair it at a workbench (I).` });
    if (after <= 0) { p.eqDirty = true; this.send(p.id, { t: 'msg', text: `Your ${IT[k].n} broke! It gives nothing until you repair it at a workbench.` }); this.ev(['broke', p.id, ITEM_IDX[k]]); }
  },
  repairCost(p, k) {
    const miss = Math.max(0, 1 - this.durOf(p, k)); if (!miss) return null;
    const r = RECIPES[k];
    let mult = 0.25 * miss * (this.sk(p, 'tinkering') >= 25 ? 0.75 : 1) * (this.campLv() >= 2 ? 0.75 : 1);
    const out = {};
    const src = r ? r.in : { scrap: 4, hide: 2 };
    for (const i in src) { if (IT[i] && IT[i].gear) continue; out[i] = Math.max(1, Math.ceil(src[i] * mult)); }
    if (!Object.keys(out).length) out.scrap = 2;
    return out;
  },
  on_repair(p, m) {
    const slot = String(m.slot), k = p.eq && p.eq[slot]; if (!k || p.dead > 0) return;
    const cost = this.repairCost(p, k); if (!cost) return;
    if (this.sk(p, 'tinkering') < 75 && !this.nearStation(p, 'workbench')) return this.send(p.id, { t: 'msg', text: 'Repairs need a workbench within 5 tiles (or Tinkering 75).' });
    for (const i in cost) if ((p.inv[i] || 0) < cost[i]) return this.send(p.id, { t: 'msg', text: `Repairing needs ${Object.entries(cost).map(([i, n]) => `${n} ${IT[i].n}`).join(', ')}.` });
    for (const i in cost) invAdd(p.inv, i, -cost[i]);
    const miss = 1 - this.durOf(p, k), fine = m.fine && m.hit || this.sk(p, 'tinkering') >= 100;
    p.dur[k] = 1 + (fine ? REPAIR_FINE : 0);
    p.invDirty = true; p.eqDirty = true; p.lifeDirty = true;
    const r = RECIPES[k], cx = r ? Object.values(r.in).reduce((a, b) => a + b, 0) : 6;
    const dif = Math.min(100, 18 + cx * 2.2 + (IT[k].tier2 ? 25 : 0) + (IT[k].tier || 0) * 12);
    this.skillUp(p, 'tinkering', dif, (m.fine ? (m.hit ? 2 : 0.8) : 1) * (miss > 0.5 ? 1.3 : 1));
    this.bump('repair'); this.stat('repair');
    this.ev(['repair', p.id, r100(p.x), r100(p.y), fine ? 1 : 0]);
    this.send(p.id, { t: 'msg', text: fine ? `Fine-tuned your ${IT[k].n}: ${Math.round(100 + REPAIR_FINE * 100)}% durability.` : `Repaired your ${IT[k].n}.` });
  },

  // ================================================================ camp ===
  fillBounties() {
    const L = this.life; if (!L) return;
    L.bounties = (L.bounties || []).filter(b => BOUNTIES.some(d => d.id === b.id));
    while (L.bounties.length < 3) {
      const used = new Set(L.bounties.map(b => b.id));
      const opts = BOUNTIES.filter(d => !used.has(d.id) && !(d.id === 'place' && L.pois.every(o => o.found)));
      const d = opts[Math.random() * opts.length | 0]; if (!d) break;
      L.bounties.push({ id: d.id, need: rint(d.n), have: 0, reward: pick(BOUNTY_REWARDS), day: this.night });
    }
    this.campDirty = true;
  },
  bump(stat, n = 1) {
    const L = this.life; if (!L) return;
    for (const b of L.bounties) {
      const d = BOUNTIES.find(x => x.id === b.id);
      if (!d || d.kind !== 'do' || d.stat !== stat || b.done) continue;
      b.have = Math.min(b.need, b.have + n); this.campDirty = true;
      if (b.have >= b.need) this.completeBounty(b);
    }
  },
  completeBounty(b, by) {
    const L = this.life, d = BOUNTIES.find(x => x.id === b.id);
    b.done = true;
    const gain = d.renown * (this.campLv() >= 4 ? 2 : 1), before = this.campLv();
    L.renown += gain;
    for (const p of this.players.values()) {
      invAdd(p.inv, b.reward, b.reward === 'ammo' ? 20 : b.reward === 'ration' ? 3 : 1); p.invDirty = true;
      this.send(p.id, { t: 'gain', item: b.reward, n: 1 });
      const s = this.sk(p, d.skill); this.skillUp(p, d.skill, Math.min(100, s + 25), 3);
    }
    this.toast(`Bounty complete: ${d.n_}${by ? ` (thanks, ${by.name})` : ''}! +${gain} camp renown, ${IT[b.reward].n} for everyone.`, 'good');
    this.ev(['bounty', BOUNTIES.indexOf(d)]);
    const after = this.campLv();
    if (after > before) { this.toast(`Your camp is now a ${CAMP_LV[after].n}! ${CAMP_LV[after].perk}`, 'big'); this.ev(['camplv', after]); }
    L.bounties = L.bounties.filter(x => x !== b);
    this.delayed.push({ t: this.time + 20, fn: () => this.fillBounties() });
    this.campDirty = true;
  },
  on_bounty_give(p, m) {
    const L = this.life, b = L.bounties[m.i | 0]; if (!b || b.done || p.dead > 0) return;
    const d = BOUNTIES.find(x => x.id === b.id); if (!d || d.kind !== 'give') return;
    if (!this.nearStation(p, 'board', 5)) return this.send(p.id, { t: 'msg', text: 'Hand bounties in at the Notice Board.' });
    const n = Math.min(p.inv[d.item] || 0, b.need - b.have);
    if (!n) return this.send(p.id, { t: 'msg', text: `You have no ${IT[d.item].n} to hand in.` });
    invAdd(p.inv, d.item, -n); p.invDirty = true;
    b.have += n; this.campDirty = true;
    this.send(p.id, { t: 'msg', text: `Handed in ${n} ${IT[d.item].n} (${b.have}/${b.need}).` });
    if (b.have >= b.need) this.completeBounty(b, p);
  },

  // ============================================================= journal ===
  discover(p, cat, key) {
    if (!p || !p.jr || !JOURNAL[cat] || !JOURNAL[cat].list.some(e => e[0] === key)) return false;
    const L = p.jr[cat] = p.jr[cat] || [];
    if (L.includes(key)) return false;
    L.push(key); p.lifeDirty = true;
    const label = JOURNAL[cat].list.find(e => e[0] === key)[1];
    this.send(p.id, { t: 'jr', cat, key, label });
    const total = Object.values(p.jr).reduce((a, l) => a + l.length, 0);
    for (let i = p.jrMile; i < JOURNAL_MILESTONES.length; i++) {
      const [at, rew] = JOURNAL_MILESTONES[i]; if (total < at) break;
      p.jrMile = i + 1;
      for (const k in rew) invAdd(p.inv, k, rew[k]);
      p.invDirty = true;
      this.toast(`${p.name} filled ${at} journal entries! (${Object.entries(rew).map(([k, n]) => `${n} ${IT[k].n}`).join(', ')})`, 'good');
    }
    return true;
  },
  discoverAll(cat, key) { for (const p of this.players.values()) this.discover(p, cat, key); },

  // ========================================================= expeditions ===
  placePois() {
    const L = this.life; L.pois = [];
    for (const k in POIS) {
      const D = POIS[k];
      let spot = null;
      for (let t = 0; t < 200 && !spot; t++) {
        const a = Math.random() * TAU, d = D.r[0] + Math.random() * (D.r[1] - D.r[0]);
        const x = Math.floor(W / 2 + Math.cos(a) * d), y = Math.floor(W / 2 + Math.sin(a) * d);
        if (x < 8 || y < 8 || x >= W - 8 || y >= W - 8) continue;
        if (!this.freeTile(y * W + x)) continue;
        if (L.pois.some(o => dist(o.x, o.y, x, y) < 30)) continue;
        spot = [x, y];
      }
      if (!spot) continue;
      const [x, y] = spot, o = { k, x: x + 0.5, y: y + 0.5, found: false, known: false, cleared: false, guards: [] };
      L.pois.push(o);
      // clear a little room for the structure
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = (y + dy) * W + x + dx; if (this.res[i] && !RES[this.res[i]].salv) { this.res[i] = 0; this.amt[i] = 0; } if (this.terrain[i] >= TER.WATER) this.terrain[i] = TER.GRASS; }
      if (k === 'crash2') for (const kind of ['plane', 'cockpit', 'cargo', 'debris', 'debris', 'cargo']) this.addSite(this.findFree(x, y, 2, 6), kind);
      if (k === 'shaft') {
        const ores = [['crystal', 7, 140], ['quartz', 4, 200], ['iron', 9, 300], ['coal', 6, 300]];
        for (const [id, n, amt] of ores) for (let j = 0; j < n; j++) { const i = this.findFree(x, y, 2, 6); if (i >= 0 && RCODE[id]) { this.res[i] = RCODE[id]; this.amt[i] = amt; if (Math.random() < 0.25) this.pocketSet.add(i); } }
      }
      if (k === 'hunter') { for (const id of ['cache', 'den']) { const i = this.findFree(x, y, 2, 5); if (i >= 0) { this.res[i] = RCODE[id]; this.amt[i] = 1; } } }
      if (k === 'tower') { const i = this.findFree(x, y, 2, 4); if (i >= 0) { this.res[i] = RCODE.cache; this.amt[i] = 1; } }
    }
    this.poiDirty = true;
  },
  findPoi(p) {
    for (const o of this.life.pois) {
      if (o.found || dist(o.x, o.y, p.x, p.y) > 9) continue;
      o.found = o.known = true; this.poiDirty = true;
      const D = POIS[o.k];
      this.toast(`${p.name} discovered ${D.n}! ${D.desc}`, 'big');
      this.ev(['poi', this.life.pois.indexOf(o), p.id]);
      this.discoverAll('places', o.k); this.bump('poi');
      this.skillUp(p, 'athletics', 100, 4);
      if (o.k === 'tower') { for (const q of this.life.pois) q.known = true; this.life.towerAt = [o.x, o.y]; this.toast('From the lookout you can see every expedition site. Dens and caches nearby are marked on your map.', 'good'); }
      const pf = Math.max(1, this.players.size);
      for (const [type, n, elite] of D.guard) for (let j = 0; j < n + pf - 1; j++) {
        const a = Math.random() * TAU, e = this.spawnEnemy(type, o.x + Math.cos(a) * 4, o.y + Math.sin(a) * 4, Object.assign({ poi: o.k }, elite && j === 0 ? this.eliteStats(type) : {}));
        if (elite && j === 0) { e.hp *= 1 + 0.5 * pf; e.max = e.hp; }
        o.guards.push(e.id);
      }
      if (o.k === 'hunter') { const a = Math.random() * TAU, t = Math.random() < 0.5 ? 'moose' : 'boar'; const e = this.spawnEnemy(t, o.x + Math.cos(a) * 7, o.y + Math.sin(a) * 7, this.eliteStats(t)); this.toast(`A legendary ${ELITE_NAMES[t]} roams near the Hunter's Camp!`, 'good'); }
      if (!o.guards.length) o.cleared = true;
    }
  },

  // ======================================================= geode pockets ===
  seedPockets() {
    this.pocketSet = new Set();
    for (let i = 0; i < N; i++) if (ROCKS.has(this.res[i]) && Math.random() < 0.04) this.pocketSet.add(i);
  },
  pocketsNear(p) {
    const out = [], px = p.x | 0, py = p.y | 0, R = 20;
    for (const i of this.pocketSet) { const x = i % W, y = i / W | 0; if (Math.abs(x - px) <= R && Math.abs(y - py) <= R) out.push(i); }
    return out;
  },

  // ===================================================== nights & events ===
  dayEvent() {
    const L = this.life, k = wpick(DAY_EVENTS);
    let x = 0, y = 0;
    for (let t = 0; t < 60; t++) {
      const a = Math.random() * TAU, d = 16 + Math.random() * 22;
      x = W / 2 + Math.cos(a) * d; y = W / 2 + Math.sin(a) * d;
      if (inb(x | 0, y | 0) && this.terrain[(y | 0) * W + (x | 0)] < TER.WATER) break;
    }
    if (k === 'drop') {
      const i = this.findFree(x, y, 0, 3); if (i < 0) return;
      this.ev(['site', i, 'drop']); this.addSite(i, 'drop'); this.ev(['tile', i, this.res[i], 1]);
      x = i % W + 0.5; y = (i / W | 0) + 0.5;
      this.ev(['dropFx', r100(x), r100(y)]);
    }
    if (k === 'herd') {
      const n = 6 + (Math.random() * 4 | 0);
      for (let j = 0; j < n; j++) { const xx = x + (Math.random() - 0.5) * 5, yy = y + (Math.random() - 0.5) * 5; if (inb(xx | 0, yy | 0) && this.walkable((yy | 0) * W + (xx | 0))) this.spawnEnemy(j === 0 ? 'moose' : 'grazer', xx, yy); }
    }
    if (k === 'meteor') {
      const spots = 3 + (Math.random() * 2 | 0);
      for (let s = 0; s < spots; s++) {
        const a = Math.random() * TAU, d = Math.random() * 6, mx = x + Math.cos(a) * d, my = y + Math.sin(a) * d;
        this.delayed.push({ t: this.time + 0.8 + s * 0.9, fn: () => {
          this.ev(['meteor', r100(mx), r100(my)]);
          for (let j = 0; j < 4; j++) {
            const i = this.findFree(mx, my, 0, 2.2); if (i < 0) continue;
            const id = pick([['crystal', 3], ['quartz', 2], ['iron', 4], ['copper', 3]]);
            this.res[i] = RCODE[id]; this.amt[i] = 60; if (Math.random() < 0.35) this.pocketSet.add(i);
            this.ev(['tile', i, this.res[i], this.amt[i]]);
          }
        } });
      }
    }
    L.markers = L.markers.filter(m => m.until > this.time);
    L.markers.push({ k, x: r100(x), y: r100(y), until: this.time + 150 });
    this.campDirty = true;
    this.toast(DAY_EVENTS[k].toast.replace('{dir}', dirOf(x, y)), 'big');
  },
});

// ======================================================= skill balance ===
wrap('skillUp', function (orig, p, k, dif, mult = 1) {
  let m = mult * (SK_RATE[k] || 1);
  if (this._routine && (k === 'melee' || k === 'marksmanship' || k === 'toughness')) m *= this._routine;
  if (p && p.rested > this.time) m *= 1.25;
  const ok = orig.call(this, p, k, dif, m);
  if (ok && !this._teach && SKILLS[k] && SKILLS[k].cat !== 'disc') this.teachNearby(p, k, dif);
  return ok;
});
// combat routine: the same kind of foe over and over teaches less and less
wrap('hurtEnemy', function (orig, e, dmg, by, src) {
  if (by && by.sk && this.enemies.has(e.id) && !(src && src.isPet)) this._routine = this.routine(by, e.type, 1);
  try { return orig.call(this, e, dmg, by, src); } finally { this._routine = null; }
});
wrap('hurtPlayer', function (orig, p, dmg, cause) {
  if (p.prot > this.time) return;                      // just respawned
  if (cause !== 'env' && dmg >= 3) this._routine = this.routine(p, 'hurt', 1);
  const hp0 = p.hp;
  try { orig.call(this, p, dmg, cause); } finally { this._routine = null; }
  const took = Math.max(0, hp0 - p.hp);
  if (took > 0 && cause !== 'env') { this.wearSlot(p, 'body', took * WEAR.body); this.wearSlot(p, 'head', took * WEAR.head); }
});
// crafting grows from smelting and building too
wrap('on_take', function (orig, p, m) {
  const b = this.buildings.get(m.id | 0), before = b && b.type === 'furnace' ? { ...p.inv } : null;
  orig.call(this, p, m);
  if (!before) return;
  let n = 0, steel = 0;
  for (const k of ['iron_plate', 'copper_plate', 'steel']) { const d = (p.inv[k] || 0) - (before[k] || 0); if (d > 0) { n += d; if (k === 'steel') steel += d; } }
  if (n) this.skillUp(p, 'crafting', steel ? 65 : 35, Math.min(2.5, 0.4 + n / 6));
});
wrap('on_place', function (orig, p, m) {
  const had = p.inv[m.type] || 0;
  orig.call(this, p, m);
  if ((p.inv[m.type] || 0) >= had) return;
  const b = [...this.buildings.values()].find(o => o.x === (m.x | 0) && o.y === (m.y | 0) && o.type === m.type);
  if (b) b.owner = p.name;
  const r = RECIPES[m.type], cx = r ? Object.values(r.in).reduce((a, c) => a + c, 0) : 5;
  this.skillUp(p, 'crafting', Math.min(70, 10 + cx * 1.5), 0.8);
});
// recipes that need a skill (jerky: Cooking 35)
wrap('on_craft', function (orig, p, m) {
  const r = RECIPES[m.recipe];
  if (r && r.need) for (const k in r.need) if (this.sk(p, k) < r.need[k]) return this.send(p.id, { t: 'msg', text: `${IT[Object.keys(r.out)[0]].n} needs ${SKILLS[k].n} ${r.need[k]}.` });
  // upgrades can use the gear you're wearing
  if (r) for (const k in r.in) { const it = IT[k]; if (it && it.gear && (p.inv[k] || 0) < r.in[k] && p.eq && p.eq[it.gear] === k && Object.keys(r.in).every(i => i === k || (p.inv[i] || 0) >= r.in[i])) { delete p.eq[it.gear]; invAdd(p.inv, k, 1); p.eqDirty = true; p.invDirty = true; } }
  return orig.call(this, p, m);
});
// camp perks through gear stats: Outfitted (+20 carry), Legend (+10% health)
wrap('gs', function (orig, p) {
  const out = {};
  for (const s in p.eq || {}) { const k = p.eq[s], it = IT[k]; if (!it || !it.gs || this.durOf(p, k) <= 0) continue; for (const g in it.gs) out[g] = (out[g] || 0) + it.gs[g]; }
  const lv = this.campLv();
  if (lv >= 2) out.carry = (out.carry || 0) + 20;
  if (lv >= 4) out.hp = (out.hp || 0) + Math.round((p.baseMaxhp || 100) * 0.1);
  return out;
});

// ===================================================== harvest hooks ===
wrap('on_harvest', function (orig, p, m) {
  const x = m.x | 0, y = m.y | 0; if (!inb(x, y)) return orig.call(this, p, m);
  const i = y * W + x, r0 = this.res[i], a0 = this.amt[i], geo0 = p.inv.geode || 0;
  const res = orig.call(this, p, m);
  const struck = this.res[i] !== r0 || this.amt[i] !== a0;
  if (!struck) return res;
  this.wearSlot(p, 'hands', WEAR.hands);
  if (ROCKS.has(r0)) {
    const k = p.eq && p.eq.tool; if (k) this.wearSlot(p, 'tool', WEAR.tool[k] || 1 / 500);
    if (this.pocketSet.has(i)) {
      this.pocketSet.delete(i);
      invAdd(p.inv, 'geode', 1 + (Math.random() < 0.4 ? 1 : 0)); p.invDirty = true;
      this.send(p.id, { t: 'msg', text: 'You broke into a geode pocket!' }); this.send(p.id, { t: 'gain', item: 'geode', n: 1 });
      this.discover(p, 'geology', 'pocket'); this.ev(['pocket', i]);
      this.skillUp(p, 'mining', Math.min(100, this.sk(p, 'mining') + 20), 2);
    }
    if (this.res[i] !== r0) this.pocketSet.delete(i);
    const g = (p.inv.geode || 0) - geo0; if (g > 0) this.bump('geode', g);
  }
  return res;
});
// fishing: journal, bounties, and glowfin on quiet nights (any night at Fishing 45)
wrap('on_fish', function (orig, p, m) {
  const t0 = p.lastFish;
  orig.call(this, p, m);
  if (p.lastFish === t0) return;
  const kind = ['fish', 'pike', 'junk', 'treasure'][m.kind | 0] || 'fish';
  if (kind === 'junk' || kind === 'treasure') this.discover(p, 'fish', kind);
  if (kind === 'pike') this.bump('fish:pike');
  if (kind === 'fish' && this.isNight && (this.life.nightType === 'quiet' || this.sk(p, 'fishing') >= 45) && Math.random() < 0.4 && p.inv.fish > 0) {
    invAdd(p.inv, 'fish', -1); invAdd(p.inv, 'glowfin', 1); p.invDirty = true;
    this.send(p.id, { t: 'msg', text: 'A Glowfin! It shimmers in the dark.' });
    this.skillUp(p, 'fishing', 90, 2);
  }
});
// cooking: a dish cooked well (2+ stars) gets a second chance to teach
wrap('on_cook', function (orig, p, m) {
  const t0 = p.lastCook, s0 = this.sk(p, 'cooking');
  orig.call(this, p, m);
  if (p.lastCook === t0 || (m.q | 0) < 2) return;
  const ings = (Array.isArray(m.ings) ? m.ings : []).length;
  p.skT.cooking = -9;
  if (this.sk(p, 'cooking') === s0 || Math.random() < 0.5) this.skillUp(p, 'cooking', 12 + ings * 16, (m.q | 0) === 3 ? 1.4 : 0.9);
});
// kills: journal, bounties, alphas, expedition guards
wrap('killXP', function (orig, by, e) {
  orig.call(this, by, e);
  this.discover(by, 'wildlife', e.type);
  this.bump('kill:' + e.type);
  if (e.elite) { this.discover(by, 'wildlife', 'legend'); this.bump('legend'); }
  if (e.alpha) { this.discover(by, 'wildlife', 'alpha'); this.toast(`${by.name} brought down the Alpha! The pack scatters.`, 'big'); for (const o of this.enemies.values()) if (o.nightE && !o.alpha) o.burrow = Math.random() * 2; }
});

// ========================================== respawn, walking, journal ===
wrap('tickPlayers', function (orig, dt) {
  const wasDead = new Set();
  for (const p of this.players.values()) if (p.dead > 0) wasDead.add(p);
  orig.call(this, dt);
  const lv = this.campLv();
  for (const p of this.players.values()) {
    if (wasDead.has(p) && p.dead <= 0) {
      // respawn: at your own campfire if it's safe, with a few seconds of protection
      let at = null;
      for (const b of this.buildings.values()) if (b.type === 'campfire' && b.owner === p.name) {
        const bx = b.x + 0.5, by = b.y + 1.6;
        if (![...this.enemies.values()].some(e => this.isFoe(e) && dist(e.x, e.y, bx, by) < 9)) { at = [bx, by]; break; }
      }
      if (at) { p.x = at[0]; p.y = at[1]; this.send(p.id, { t: 'tp', x: p.x, y: p.y }); }
      // dying again right after waking up isn't fun: each quick re-death buys a longer breather
      p.dStreak = this.time - (p.lastWake || -1e9) < 120 ? (p.dStreak || 0) + 1 : 0; p.lastWake = this.time;
      const prot = [RESPAWN_PROTECT, 12, 20][Math.min(2, p.dStreak)];
      p.prot = this.time + prot;
      for (const e of this.enemies.values()) if (this.isFoe(e) && dist(e.x, e.y, p.x, p.y) < 6 + p.dStreak * 3) { this.knock(e, p.x, p.y, 1.2 + p.dStreak); e.stun = Math.max(e.stun || 0, 1.5 + p.dStreak * 1.5); }
      if (lv >= 1) p.hp = p.maxhp;
      this.send(p.id, { t: 'msg', text: `${at ? 'You wake by your campfire.' : 'You wake at base camp.'} You're protected for ${prot} seconds.` });
      this.ev(['prot', p.id]);
    }
    if (p.dead > 0) { p.wl = null; continue; }
    // feet and back wear with distance
    if (p.wl) { const d = dist(p.x, p.y, p.wl[0], p.wl[1]); if (d < 3) { this.wearSlot(p, 'feet', d * WEAR.feet); this.wearSlot(p, 'back', d * WEAR.back); } }
    p.wl = [p.x, p.y];
    // Homestead: resting at a fire makes you Well Rested
    if (lv >= 3) {
      p.cozyT = p.cozy ? (p.cozyT || 0) + dt : 0;
      if (p.cozyT > 8 && !(p.rested > this.time + 200)) { if (!(p.rested > this.time)) this.send(p.id, { t: 'msg', text: 'You feel Well Rested: +25% skill-up chance for 4 minutes.' }); p.rested = this.time + 240; p.lifeDirty = true; }
    }
  }
  // once a second: journal items, expedition discovery, guards, pockets
  this.lifeT = (this.lifeT || 0) - dt;
  if (this.lifeT > 0) return;
  this.lifeT = 1;
  for (const p of this.players.values()) {
    if (p.dead > 0) continue;
    for (const k in JR_ITEMS) if (p.inv[k] > 0) this.discover(p, JR_ITEMS[k], k);
    this.findPoi(p);
    if (this.sk(p, 'mining') >= 45 && (p.pockT = (p.pockT || 0) - 1) <= 0) {
      p.pockT = 3;
      const l = this.pocketsNear(p), sig = l.join(',');
      if (sig !== p.pockSig) { p.pockSig = sig; this.send(p.id, { t: 'pockets', l }); }
    }
  }
  for (const o of this.life.pois) {
    if (!o.found || o.cleared || !o.guards.length) continue;
    if (o.guards.every(id => !this.enemies.has(id))) {
      o.cleared = true; this.poiDirty = true;
      this.toast(`${POIS[o.k].n} is safe! Everyone nearby finds something worth keeping.`, 'good');
      for (const p of this.players.values()) if (dist(p.x, p.y, o.x, o.y) < 25) { const it = pick([['shard', 3], ['steel', 4], ['radio_part', 2], ['geode', 4]]); invAdd(p.inv, it, 1); p.invDirty = true; this.send(p.id, { t: 'gain', item: it, n: 1 }); }
    }
  }
});

// =================================================== nights & daytime ===
wrap('startNight', function (orig) {
  const n = this.night + 1;
  const type = n === 1 ? 'wave' : wpick(NIGHT_TYPES);
  const toast = this.toast, ev = this.ev;              // swallow the stock toast and horn
  this.toast = () => {}; this.ev = e => { if (e[0] !== 'horn') ev.call(this, e); };
  try { orig.call(this); } finally { this.toast = toast; this.ev = ev; }
  if (type !== 'quiet') this.ev(['horn']);
  this.life.nightType = type; this.campDirty = true;
  if (type === 'quiet') this.spawnQ = [];
  if (type === 'alpha') {
    for (const s of this.spawnQ) s.scale *= 0.6;
    this.delayed.push({ t: this.time + 14, fn: () => {
      const [x, y] = this.spawnPoint(), pf = Math.max(1, this.players.size);
      const e = this.spawnEnemy('brute', x, y, Object.assign({ nightE: true, alpha: true }, this.eliteStats('brute')));
      e.hp *= 1.5 + 0.5 * pf; e.max = e.hp;
      this.toast('The Alpha is coming! (gold star on the map)', 'bad');
    } });
  }
  this.toast(NIGHT_TYPES[type].toast.replace('{n}', n), 'big');
  this.ev(['nightT', Object.keys(NIGHT_TYPES).indexOf(type)]);
  this.discoverAll('nights', type);
});
// fog: the wolves start much closer to camp
wrap('spawnPoint', function (orig) {
  if (!(this.isNight && this.life && this.life.nightType === 'fog')) return orig.call(this);
  for (let t = 0; t < 40; t++) {
    const a = Math.random() * TAU, d = 20 + Math.random() * 8, x = W / 2 + Math.cos(a) * d, y = W / 2 + Math.sin(a) * d;
    if (inb(x | 0, y | 0) && this.walkable((y | 0) * W + (x | 0))) return [x, y];
  }
  return orig.call(this);
});
wrap('endNight', function (orig) {
  orig.call(this);
  this.life.nightType = null; this.campDirty = true;
  // at dawn, swap out a bounty nobody has touched for two days
  const L = this.life, stale = L.bounties.find(b => !b.have && this.night - (b.day || 0) >= 2);
  if (stale) { L.bounties = L.bounties.filter(b => b !== stale); this.fillBounties(); }
});
wrap('tickAmbient', function (orig, dt) {
  orig.call(this, dt);
  const L = this.life; if (!L || this.isNight || this.won) return;
  // one daytime event most days, somewhere in the middle of the day
  if (L.dayEv.day !== this.night) { L.dayEv = { day: this.night, at: this.night === 0 ? T.day * 0.6 : 40 + Math.random() * (T.day - 100), done: Math.random() > 0.75 }; }
  if (!L.dayEv.done && this.clock >= L.dayEv.at) { L.dayEv.done = true; this.dayEvent(); }
  if (L.markers.length && L.markers.some(m => m.until < this.time)) { L.markers = L.markers.filter(m => m.until > this.time); this.campDirty = true; }
});

// ======================================================= view & flush ===
wrap('classView', function (orig, p) {
  const v = orig.call(this, p);
  v.prot = p.prot > this.time ? 1 : 0;
  v.rested = p.rested > this.time ? Math.ceil(p.rested - this.time) : 0;
  return v;
});
wrap('flush', function (orig) {
  for (const p of this.players.values()) if (p.lifeDirty) {
    p.lifeDirty = false;
    const dur = {}; for (const s in p.eq || {}) { const k = p.eq[s]; dur[k] = Math.round(this.durOf(p, k) * 100) / 100; }
    this.send(p.id, { t: 'life', dur, jr: p.jr, rested: p.rested > this.time ? 1 : 0 });
  }
  if (this.campDirty) { this.campDirty = false; for (const p of this.players.values()) this.send(p.id, Object.assign({ t: 'camp' }, this.campView())); }
  if (this.poiDirty) { this.poiDirty = false; for (const p of this.players.values()) this.send(p.id, { t: 'pois', pois: this.poiView(), tower: this.life.towerAt || null }); }
  return orig.call(this);
});
// equipping changes what wears: refresh the durability view
wrap('wear', function (orig, p, k, quiet) { const r = orig.call(this, p, k, quiet); if (r) p.lifeDirty = true; return r; });
})();
