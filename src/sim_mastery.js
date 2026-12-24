// ============================================================================
// Host simulation: mastery.
//   Innate      stronger, visible bonuses; the Defense skill (dodge, armor).
//   Magic       Elementalism and Mending come from a worn focus. Wearing it
//               attunes you; its powers only answer while it's worn.
//   Blueprints  advanced recipes start unknown: research them at a
//               workbench by testing materials (a deduction puzzle).
//   Quality     crafted gear rolls Crude … Masterwork from Crafting skill,
//               fine materials and the quality of what you upgrade.
// ============================================================================
(() => {
const P = Sim.prototype;
const wrap = (name, fn) => { const orig = P[name]; P[name] = function (...a) { return fn.call(this, orig, ...a); }; };
const MAGIC_ITEM = { elementalism: 'focus', mending: 'verdant' };
const craftDif = r => Math.min(100, 8 + r.time * 14 + (r.st ? 25 : 0) + Object.values(r.in).reduce((a, b) => a + b, 0) * 0.8);
const answerOf = id => { const r = RECIPES[id], out = {}; for (const k in r.in) if (!(IT[k] && IT[k].gear)) out[k] = r.in[k]; return out; };

// ----------------------------------------------------------- save state ---
wrap('addPlayer', function (orig, pid, name, color, cls) {
  const p = orig.call(this, pid, name, color, cls), sv = this.saved[p.name];
  p.bp = sv && sv.bp ? sv.bp.slice() : [];
  p.magicGrant = !!(sv && sv.magicGrant);
  p.qq = [];
  // older saves: anything you already own, you already know how to make
  for (const id of BP_LOCKED) if (!p.bp.includes(id) && (p.inv[id] > 0 || Object.values(p.eq || {}).some(v => qBase(v) === id))) p.bp.push(id);
  this.grantMagic(p);
  return p;
});
wrap('savePlayer', function (orig, p) { orig.call(this, p); Object.assign(this.saved[p.name], { bp: p.bp, magicGrant: p.magicGrant }); });
wrap('restart', function (orig) { orig.call(this); for (const p of this.players.values()) { p.bp = []; p.rs = null; p.qq = []; p.magicGrant = false; this.grantMagic(p); } });

Object.assign(P, {
  // ================================================================ magic ===
  magicWorn(p, d) { const k = MAGIC_ITEM[d]; return !k || this.eqHas(p, k); },
  // a player who starts with (or already had) a magic discipline gets its focus
  grantMagic(p) {
    if (p.magicGrant || !p.disc) return;
    for (const d of p.disc) {
      const k = MAGIC_ITEM[d]; if (!k) continue;
      if (this.eqHas(p, k) || Object.keys(p.inv).some(i => qBase(i) === k)) continue;
      const slot = IT[k].gear;
      if (!p.eq[slot]) p.eq[slot] = k; else invAdd(p.inv, k, 1);
      p.eqDirty = true; p.invDirty = true;
    }
    p.magicGrant = true;
    if (p.load) this.autoSlot(p);
  },
  attune(p, d) {
    if (p.disc.includes(d)) return;
    if (p.disc.length >= DISC_KNOWN_MAX) return this.send(p.id, { t: 'msg', text: `The ${IT[MAGIC_ITEM[d]].n} hums, but you already follow ${DISC_KNOWN_MAX} disciplines. Forget one at a campfire to attune to ${SKILLS[d].n}.` });
    p.disc.push(d); p.sk[d] = p.sk[d] || 0;
    this.recalc(p); this.autoSlot(p); p.profDirty = true;
    this.toast(`${p.name} is attuned to ${SKILLS[d].n}! Its powers awaken as you use them.`, 'good');
    this.ev(['learn', p.id, d, r100(p.x), r100(p.y)]);
  },

  // =========================================================== blueprints ===
  on_rs_start(p, m) {
    const id = String(m.id);
    if (!BP_LOCKED.includes(id) || p.bp.includes(id) || !RECIPES[id]) return;
    if (!this.nearStation(p, 'workbench')) return this.send(p.id, { t: 'msg', text: 'Research blueprints at a workbench.' });
    if (p.rs && p.rs.id === id) return this.rsSend(p);
    const ans = answerOf(id), keys = Object.keys(ans);
    p.rs = { id, tries: [], hints: {} };
    if (this.sk(p, 'crafting') >= 25 && keys.length > 1) { const k = keys[Math.random() * keys.length | 0]; p.rs.hints[k] = ans[k]; }
    this.rsSend(p);
  },
  on_rs_hint(p) {
    const S = p.rs; if (!S || !(p.inv.schematic > 0)) return;
    const ans = answerOf(S.id), left = Object.keys(ans).filter(k => S.hints[k] == null);
    if (!left.length) return;
    invAdd(p.inv, 'schematic', -1); p.invDirty = true;
    const k = left[Math.random() * left.length | 0]; S.hints[k] = ans[k];
    this.rsSend(p);
  },
  on_rs_try(p, m) {
    const S = p.rs; if (!S || p.dead > 0) return;
    if (!this.nearStation(p, 'workbench')) return this.send(p.id, { t: 'msg', text: 'Stay at the workbench to test materials.' });
    const ans = answerOf(S.id), g = {};
    for (const k in m.g || {}) { if (!IT[k] || IT[k].gear || IT[k].b) continue; g[k] = clamp(m.g[k] | 0, 1, 30); }
    const keys = Object.keys(g);
    if (!keys.length || keys.length > Object.keys(ans).length + 1) return;
    for (const k of keys) if (!(p.inv[k] > 0)) return this.send(p.id, { t: 'msg', text: `Testing needs at least one ${IT[k].n}.` });
    for (const k of keys) invAdd(p.inv, k, -1);     // test pieces are used up
    p.invDirty = true;
    const fine = this.sk(p, 'crafting') >= 60, fb = {};
    for (const k of keys) {
      const a = ans[k];
      fb[k] = a == null ? 'no' : a === g[k] ? 'ok' : (a > g[k] ? 'more' : 'less') + (fine ? (Math.abs(a - g[k]) <= 2 ? '1' : '2') : '');
    }
    const missing = Object.keys(ans).filter(k => !(k in g)).length;
    S.tries.push({ g, fb, missing });
    this.skillUp(p, 'crafting', craftDif(RECIPES[S.id]), 0.4);
    // solved when every material the design uses is right (extra materials you tried don't count against you)
    if (!missing && Object.keys(ans).every(k => fb[k] === 'ok')) {
      p.bp.push(S.id); p.profDirty = true; p.lifeDirty = true;
      const n = S.tries.length;
      this.skillUp(p, 'crafting', Math.min(100, craftDif(RECIPES[S.id]) + 15), Math.max(0.8, 3.2 - n * 0.35));
      this.toast(`${p.name} worked out the blueprint for ${IT[Object.keys(RECIPES[S.id].out)[0]].n}${n <= 3 ? ` in just ${n} tries` : ''}!`, 'good');
      this.ev(['bpLearn', p.id]);
      this.send(p.id, { t: 'rs', id: S.id, done: 1, tries: S.tries, hints: S.hints });
      p.rs = null; return;
    }
    this.rsSend(p);
  },
  rsSend(p) { const S = p.rs; if (S) this.send(p.id, { t: 'rs', id: S.id, tries: S.tries, hints: S.hints, size: Object.keys(answerOf(S.id)).length }); },
});

// ========================================================= innate skills ===
wrap('recalc', function (orig, p) {
  orig.call(this, p);
  const s = k => this.sk(p, k);
  p.mods.speed = 1 + s('athletics') * 0.002;
  const extra = Math.round(s('toughness') * 0.1);
  p.maxhp += extra; p.baseMaxhp = p.maxhp;
});
wrap('carryCap', function (orig, p) { return orig.call(this, p) + Math.round(this.sk(p, 'athletics') * 0.1); });
// melee swings come faster with skill
wrap('on_swing', function (orig, p, m) {
  const cd = 0.33 * (1 - this.sk(p, 'melee') * 0.003);
  if (this.time - p.lastAtk >= cd && this.time - p.lastAtk < 0.33) p.lastAtk = this.time - 0.34;
  return orig.call(this, p, m);
});
// Defense: dodge, better armor, riposte. Grows when real threats attack you.
wrap('hurtPlayer', function (orig, p, dmg, cause) {
  if (!p.sk || cause === 'env' || p.dead > 0 || p.prot > this.time || dmg < 2) return orig.call(this, p, dmg, cause);
  const d = this.sk(p, 'defense'), dif = Math.min(100, 20 + dmg * 2.5 + 3 * this.night);
  this._routine = this.routine(p, 'def', 1);
  this.skillUp(p, 'defense', dif, 0.8);
  this._routine = null;
  if (Math.random() < d * 0.001) {
    this.ev(['dodge', p.id, r100(p.x), r100(p.y)]);
    if (d >= 75) { let best = null, bd = 1.8; for (const e of this.enemies.values()) { const dd = dist(e.x, e.y, p.x, p.y); if (this.isFoe(e) && dd < bd) { bd = dd; best = e; } } if (best) { best.stun = Math.max(best.stun || 0, 0.8); this.knock(best, p.x, p.y, 0.4); } }
    return;
  }
  const armor = Math.min(0.6, this.gsv(p, 'armor'));
  if (armor && d) dmg *= 1 - armor * d * 0.003;
  return orig.call(this, p, dmg, cause);
});
wrap('skillUp', function (orig, p, k, dif, mult) {
  if (k === 'defense' && this._routine) mult = (mult || 1) * this._routine;
  return orig.call(this, p, k, dif, mult);
});
// Toughness: recover out of combat; magic fades without its focus
wrap('tickPlayers', function (orig, dt) {
  orig.call(this, dt);
  for (const p of this.players.values()) {
    if (p.dead > 0 || !p.sk) continue;
    if (this.time - (p.lastCombat || -99) > 8 && p.hp < p.maxhp && p.hunger > 20) p.hp = Math.min(p.maxhp, p.hp + (0.3 + this.sk(p, 'toughness') * 0.012) * dt);
    const pt = this.petOf(p);
    if (pt && !this.magicWorn(p, 'elementalism')) { this.on_dismiss(p); this.send(p.id, { t: 'msg', text: 'Without the focus, your elemental fades away.' }); }
  }
});

// ================================================================= magic ===
wrap('canUse', function (orig, p, id) { const A = ABILITIES[id]; return orig.call(this, p, id) && (!A || this.magicWorn(p, A.d)); });
wrap('on_summon', function (orig, p, m) {
  if (p.disc.includes('elementalism') && !this.magicWorn(p, 'elementalism')) return this.send(p.id, { t: 'msg', text: 'Your elementals only answer while you wear an Elemental Focus.' });
  return orig.call(this, p, m);
});
wrap('on_learn', function (orig, p, m) {
  const d = String(m.d);
  if (MAGIC_ITEM[d]) return this.send(p.id, { t: 'msg', text: `${SKILLS[d].n} is magic: it can't be learned at the fire. Wear the ${IT[MAGIC_ITEM[d]].n} to attune to it.` });
  return orig.call(this, p, m);
});
wrap('wear', function (orig, p, k, quiet) {
  const slot = IT[k] && IT[k].gear, prev = slot && p.eq && p.eq[slot];
  const r = orig.call(this, p, k, quiet);
  const pm = prev && prev !== k && IT[prev] && IT[prev].magic;
  if (r && pm && !quiet) this.send(p.id, { t: 'msg', text: `You took off your ${IT[prev].n}: ${SKILLS[pm].n} stays silent until you wear it again.` });
  const d = r && IT[k] && IT[k].magic; if (d && !quiet) this.attune(p, d);
  if (d && p.load) { this.autoSlot(p); p.profDirty = true; }
  return r;
});
wrap('initClass', function (orig, p, start) { const r = orig.call(this, p, start); if (p.eq) this.grantMagic(p); return r; });
// quality variants count as the item they're made from
wrap('eqHas', function (orig, p, k) { return !!p.eq && Object.values(p.eq).some(v => v === k || qBase(v) === k); });

// ============================================================ blueprints ===
wrap('on_craft', function (orig, p, m) {
  const r = RECIPES[m.recipe]; if (!r) return;
  if (BP_LOCKED.includes(r.id) && !p.bp.includes(r.id)) return this.send(p.id, { t: 'msg', text: `You don't know how to make ${IT[Object.keys(r.out)[0]].n} yet. Research its blueprint at a workbench.` });
  // upgrades accept any quality of the item they're made from (worn or carried)
  let baseQ = 1;
  const swaps = [];
  for (const k in r.in) {
    if (!(IT[k] && IT[k].gear) || (p.inv[k] || 0) >= r.in[k]) continue;
    let v = Object.keys(p.inv).find(i => i !== k && qBase(i) === k && p.inv[i] > 0);
    if (!v) { const slot = IT[k].gear, w = p.eq && p.eq[slot]; if (w && qBase(w) === k && Object.keys(r.in).every(i => i === k || (p.inv[i] || 0) >= r.in[i])) { delete p.eq[slot]; invAdd(p.inv, w, 1); p.eqDirty = true; v = w; } }
    if (!v) continue;
    invAdd(p.inv, v, -1); invAdd(p.inv, k, 1); swaps.push([v, k]); baseQ = qOf(v);
  }
  const q0 = p.queue.length;
  orig.call(this, p, m);
  const added = p.queue.length - q0;
  if (!added) { for (const [v, k] of swaps) if (p.inv[k] > 0) { invAdd(p.inv, k, -1); invAdd(p.inv, v, 1); } return; }
  const isGear = Object.keys(r.out).some(k => IT[k] && IT[k].gear);
  for (let n = 0; n < added; n++) {
    let b = (baseQ - 1) * 0.6 + (this.specQ ? this.specQ(p, r) : 0);
    if (isGear && m.fine) { const f = FINE_MATS.find(([k]) => p.inv[k] > 0); if (f) { invAdd(p.inv, f[0], -1); b += f[1]; p.invDirty = true; } }
    p.qq.push(b);
  }
});
wrap('on_cancel', function (orig, p) { const n = p.queue.length; orig.call(this, p); if (p.queue.length < n) p.qq.pop(); });
// quality is rolled when the craft finishes
wrap('onCrafted', function (orig, p, r) {
  p.qq = p.qq || [];
  if (p.qq.length > p.queue.length + 1) p.qq = p.qq.slice(p.qq.length - p.queue.length - 1);
  const bonus = p.qq.shift() || 0;
  const outs = Object.keys(r.out), gk = outs.find(k => IT[k] && IT[k].gear && !IT[k].base);
  if (!gk) return orig.call(this, p, r);
  // leather gear: whichever is better, your general Crafting or your Leatherworking
  const skk = IT[gk].leather ? 'leatherworking' : 'crafting', s = IT[gk].leather ? Math.max(this.sk(p, 'crafting'), this.sk(p, 'leatherworking')) : this.sk(p, skk), dif = craftDif(r);
  const score = (s - dif * 0.4) / 30 + bonus + (Math.random() + Math.random() + Math.random() - 1.5) * 0.9;
  const q = score < -1.2 ? 0 : score < 1.0 ? 1 : score < 1.9 ? 2 : score < 2.8 ? 3 : 4;
  if (q === 1) return orig.call(this, p, r);
  const vk = qKey(gk, q);
  invAdd(p.inv, gk, -1); invAdd(p.inv, vk, 1); p.invDirty = true;
  orig.call(this, p, Object.assign({}, r, { out: { [vk]: 1 } }));
  if (q >= 2) { this.ev(['quality', p.id, ITEM_IDX[vk], q]); if (q >= 3) this.skillUp(p, skk, Math.min(100, s + 15), q - 1); }
  this.send(p.id, { t: 'msg', text: q === 0 ? `Your ${IT[gk].n} came out crude. More ${IT[gk].leather ? 'Leatherworking' : 'Crafting'} skill or fine materials would help.` : `You crafted a ${IT[vk].n}!` });
  if (q === 4) this.toast(`${p.name} crafted a Masterwork ${IT[gk].n}!`, 'good');
});
// repairs and wear use the base item's recipe
wrap('repairCost', function (orig, p, k) {
  const b = qBase(k); if (b === k) return orig.call(this, p, k);
  const d = p.dur[b]; p.dur[b] = this.durOf(p, k); const out = orig.call(this, p, b); if (d == null) delete p.dur[b]; else p.dur[b] = d;
  return out;
});
for (const k in WEAR.tool) for (const q of [0, 2, 3, 4]) WEAR.tool[qKey(k, q)] = WEAR.tool[k];
// what the client needs to know about blueprints
wrap('flush', function (orig) {
  for (const p of this.players.values()) if (p.profDirty || p.lifeDirty) this.send(p.id, { t: 'bps', bp: p.bp });
  return orig.call(this);
});
})();
