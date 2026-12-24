// ============================================================================
// Host simulation: worn gear, carry weight, dropped satchels.
// p.eq = { slot: itemKey }. Worn items leave the inventory, so they weigh
// nothing in your pack, and they keep giving their stats and capabilities.
// ============================================================================
(() => {
const P = Sim.prototype;
const BAG = RCODE.satchel;
const wrap = (name, fn) => { const orig = P[name]; P[name] = function (...a) { return fn.call(this, orig, ...a); }; };

Object.assign(P, {
  initEq(p) {
    p.eq = p.eq || {};
    // older saves: gear lived in the inventory. Wear the best of each slot.
    for (const k of Object.keys(p.inv)) { const it = IT[k]; if (it && it.gear && !p.eq[it.gear] && p.inv[k] > 0) this.wear(p, k, true); }
  },
  gs(p) {
    const out = {};
    for (const s in p.eq || {}) { const it = IT[p.eq[s]]; if (it && it.gs) for (const k in it.gs) out[k] = (out[k] || 0) + it.gs[k]; }
    return out;
  },
  gsv(p, k) { return (p.eq && this.gs(p)[k]) || 0; },
  eqHas(p, k) { return !!p.eq && Object.values(p.eq).includes(k); },
  gearOf(p) {
    const e = p.eq || {};
    return { pick: (IT[e.tool] && IT[e.tool].tier) || 0, body: (IT[e.body] && IT[e.body].tier) || 0, charm: !!e.charm, trinket: !!e.trinket };
  },
  carryCap(p) { return Math.round(CARRY_BASE + this.sk(p, 'athletics') * 0.3 + this.gsv(p, 'carry')); },
  carryLoad(p) { let w = 0; for (const k in p.inv) w += (p.inv[k] || 0) * itemWeight(k); return Math.round(w * 10) / 10; },
  encumbrance(p) { const r = this.carryLoad(p) / this.carryCap(p); return r <= 1 ? 1 : clamp(1 - (r - 1) * 1.2, 0.4, 1); },
  wear(p, k, quiet) {
    const it = IT[k]; if (!it || !it.gear || !(p.inv[k] > 0)) return false;
    const slot = it.gear, old = p.eq[slot];
    invAdd(p.inv, k, -1);
    if (old) invAdd(p.inv, old, 1);
    p.eq[slot] = k; p.invDirty = true; p.eqDirty = true;
    if (!quiet) this.ev(['equip', p.id, k]);
    return true;
  },
  on_equip(p, m) { if (p.dead > 0) return; if (this.wear(p, String(m.item))) this.stat('equip'); },
  on_unequip(p, m) {
    const s = String(m.slot), k = p.eq && p.eq[s]; if (!k) return;
    delete p.eq[s]; invAdd(p.inv, k, 1); p.invDirty = true; p.eqDirty = true;
  },
  // drop: items go into a satchel on the ground that anyone can pick up
  on_drop(p, m) {
    const k = String(m.item), n = Math.min(p.inv[k] || 0, Math.max(1, m.n | 0));
    if (!n || p.dead > 0) return;
    let i = -1;
    const px = p.x | 0, py = p.y | 0;
    for (let r = 0; r <= 2 && i < 0; r++) for (let dy = -r; dy <= r && i < 0; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = px + dx, y = py + dy; if (!inb(x, y)) continue;
      const j = y * W + x;
      if (this.res[j] === BAG) { i = j; break; }
      if (!this.res[j] && !this.bgrid[j] && this.terrain[j] < TER.WATER) { i = j; break; }
    }
    if (i < 0) return this.send(p.id, { t: 'msg', text: 'No room to drop anything here.' });
    invAdd(p.inv, k, -n); p.invDirty = true;
    this.bags[i] = this.bags[i] || {}; invAdd(this.bags[i], k, n);
    if (this.res[i] !== BAG) { this.res[i] = BAG; this.amt[i] = 1; this.ev(['tile', i, BAG, 1]); }
    this.send(p.id, { t: 'msg', text: `Dropped ${IT[k].n} ×${n} in a satchel.` });
  },
  takeBag(p, i) {
    const b = this.bags[i] || {};
    for (const k in b) { invAdd(p.inv, k, b[k]); this.send(p.id, { t: 'gain', item: k, n: b[k] }); }
    p.invDirty = true; delete this.bags[i];
    this.res[i] = 0; this.amt[i] = 0; this.ev(['tile', i, 0, 0]);
  },
});

wrap('addPlayer', function (orig, pid, name, color, cls) {
  const p = orig.call(this, pid, name, color, cls), sv = this.saved[p.name];
  p.eq = sv && sv.eq ? Object.assign({}, sv.eq) : {};
  this.initEq(p); p.invDirty = true;
  return p;
});
wrap('savePlayer', function (orig, p) { orig.call(this, p); this.saved[p.name].eq = p.eq; });
wrap('restart', function (orig) { orig.call(this); this.bags = {}; for (const p of this.players.values()) { p.eq = {}; p.invDirty = true; } });
wrap('newWorld', function (orig, seed) { orig.call(this, seed); this.bags = {}; });
wrap('load', function (orig, s) { const r = orig.call(this, s); this.bags = s.bags || {}; for (const i in this.bags) if (this.res[i] !== BAG) delete this.bags[i]; return r; });

// gear stats feed every existing stat hook
wrap('mod', function (orig, p, k) {
  let v = orig.call(this, p, k);
  if (!p || !p.eq) return v;
  if (k === 'mine') v *= (1 + this.gsv(p, 'mine')) * (1 + this.gsv(p, 'gather'));
  if (k === 'meat') v *= 1 + this.gsv(p, 'meat');
  return v;
});
wrap('armorMul', function (orig, p) { return orig.call(this, p) * (1 - Math.min(0.6, this.gsv(p, 'armor'))); });
wrap('speedMul', function (orig, p) { return orig.call(this, p) * (1 + this.gsv(p, 'speed')) * this.encumbrance(p); });
wrap('hurtEnemy', function (orig, e, dmg, by, src) { if (by && by.eq) dmg *= 1 + this.gsv(by, 'dmg'); return orig.call(this, e, dmg, by, src); });
wrap('on_harvest', function (orig, p, m) {
  const x = m.x | 0, y = m.y | 0; if (!inb(x, y)) return;
  const i = y * W + x;
  if (this.res[i] === BAG) { if (p.dead <= 0 && this.near(p, x + 0.5, y + 0.5, T.mineReach + 1)) this.takeBag(p, i); return; }
  return orig.call(this, p, m);
});
wrap('on_scav_dig', function (orig, p, m) {
  const h = this.gsv(p, 'hazard');
  if (!h) return orig.call(this, p, m);
  const hp0 = p.hp; orig.call(this, p, m);
  if (p.hp < hp0 && p.dead <= 0) p.hp = Math.min(p.maxhp, p.hp + (hp0 - p.hp) * h);
});
wrap('tickPlayers', function (orig, dt) {
  orig.call(this, dt);
  for (const p of this.players.values()) {
    if (!p.eq) continue;
    const want = (p.baseMaxhp || p.maxhp) + this.gsv(p, 'hp');
    if (p.maxhp !== want) { p.maxhp = want; p.hp = Math.min(p.hp, p.maxhp); }
    const rg = this.gsv(p, 'regen'); if (rg && p.mpMax && p.dead <= 0) p.mp = Math.min(p.mpMax, p.mp + p.mpRegen * rg * dt);
  }
});
// freshly crafted gear goes straight on if the slot is empty
wrap('onCrafted', function (orig, p, r) {
  orig.call(this, p, r);
  for (const k in r.out) { const it = IT[k]; if (it && it.gear && !p.eq[it.gear]) { this.wear(p, k); this.send(p.id, { t: 'msg', text: `You put on the ${it.n}.` }); } }
});
wrap('classView', function (orig, p) {
  const v = orig.call(this, p);
  v.carry = [this.carryLoad(p), this.carryCap(p)];
  return v;
});
wrap('flush', function (orig) {
  for (const p of this.players.values()) if (p.eqDirty || p.eq && p.invDirty) { p.eqDirty = false; this.send(p.id, { t: 'eq', eq: p.eq, gs: this.gs(p) }); }
  return orig.call(this);
});
})();
