// ============================================================================
// Host simulation: classes, abilities, buffs/debuffs and elemental pets.
// Mixed into Sim.prototype. All of this runs only in the host's browser.
// ============================================================================
Object.assign(Sim.prototype, {
  // ------------------------------------------------------------ helpers ---
  // ---------------------------------------------------- skills & stats ---
  // initClass(p, start): set up skills for a player. `start` is the starting
  // discipline chosen in the lobby; it is only granted to brand-new characters.
  initClass(p, start) {
    p.sk = p.sk || {};
    for (const k of SKILL_LIST) if (typeof p.sk[k] !== 'number') p.sk[k] = 0;
    p.disc = (p.disc || []).filter(d => SKILLS[d] && SKILLS[d].cat === 'disc');
    p.load = p.load || { Z: null, X: null, G: null, B: null };
    if (!p.disc.length && !p.startGiven && SKILLS[start] && SKILLS[start].cat === 'disc') { p.disc.push(start); this.autoSlot(p); }
    p.startGiven = true;
    p.skT = {}; p.cds = {}; p.buffs = {}; p.cast = null; p.pet = 0; p.lastCombat = -99;
    this.recalc(p); p.mp = p.mpMax;
    p.profDirty = true;
  },
  sk(p, k) { return (p && p.sk && p.sk[k]) || 0; },
  profL(p, k) { return skL(this.sk(p, k)); },
  discSum(p) { let n = 0; for (const d of DISC_LIST) n += this.sk(p, d); return n; },
  topDisc(p) { let best = null, bv = -1; for (const d of p.disc || []) if (this.sk(p, d) > bv) { bv = this.sk(p, d); best = d; } return best; },
  // all derived stats come from skill points: nothing scales without limit
  recalc(p) {
    const s = k => this.sk(p, k), ds = this.discSum(p);
    p.mods = {
      melee: (1 + s('melee') * 0.006) * (1 + s('guardianship') * 0.004),
      rifle: (1 + s('marksmanship') * 0.005) * (1 + s('huntcraft') * 0.004),
      ammoSave: s('marksmanship') >= 80 ? 0.16 : s('marksmanship') >= 40 ? 0.08 : 0,
      armor: 1 - s('guardianship') * 0.002,
      speed: 1 + s('athletics') * 0.0012,
      craft: (1 + s('crafting') * 0.005) * (1 + s('machinist') * 0.004),
      mine: (1 + s('mining') * 0.005) * (1 + s('machinist') * 0.003),
      food: 1 + s('mending') * 0.005,
      meat: 1 + s('huntcraft') * 0.01,
      aura: s('mending') >= 60 ? 1 + (s('mending') - 60) * 0.02 : 0,
      hunger: 1 - (s('athletics') >= 75 ? 0.1 : s('athletics') >= 25 ? 0.05 : 0),
      pet: 1 + s('elementalism') * 0.008, petDmg: 1 + s('elementalism') * 0.004,
    };
    p.maxhp = Math.round(100 + s('toughness') * 0.5 + s('guardianship') * 0.4);
    p.baseMaxhp = p.maxhp;
    p.mpMax = Math.round(80 + ds * 0.4);
    p.mpRegen = 3 + ds * 0.015;
    p.look = SKILLS[this.topDisc(p)] ? SKILLS[this.topDisc(p)].look : 'survivor';
    if (p.hp > p.maxhp) p.hp = p.maxhp;
  },
  applyLevel(p) { this.recalc(p); },
  // the heart of the learning system. dif = how hard the action was (0–100+).
  // Once your skill reaches dif, the action has nothing left to teach you.
  // mult > 1 for doing it well (minigame success, elites, storms…).
  skillUp(p, k, dif, mult = 1) {
    if (!p || !p.sk || !SKILLS[k] || SKILLS[k].soon) return false;
    const S = SKILLS[k], s = p.sk[k] || 0;
    if (s >= SKILL_MAX || s >= dif) return false;
    if (S.cat === 'disc' && !p.disc.includes(k)) return false;
    if (this.time - (p.skT[k] || -9) < 0.9) return false;          // no spam-clicking your way to mastery
    const gap = Math.min(1, (dif - s) / 35);
    const chance = (0.06 + 0.42 * gap) * (1 - s / 170) * mult * (this.skillRate || 1);
    if (Math.random() >= chance) return false;
    if (S.cat === 'disc' && this.discSum(p) >= DISC_CAP) {
      // at the cap: only grows if another discipline is set to fade
      const f = p.fade && p.fade !== k && p.sk[p.fade] > 0 ? p.fade : null;
      if (!f) { if (this.time - (p.capMsg || -99) > 60) { p.capMsg = this.time; this.send(p.id, { t: 'msg', text: `Your disciplines are at the ${DISC_CAP}-point cap. Set one to fade (K) to keep growing ${S.n}.` }); } return false; }
      p.sk[f]--; this.trimLoad(p);
    }
    p.skT[k] = this.time;
    p.sk[k] = s + 1;
    this.recalc(p);
    const perk = S.perks && S.perks[s + 1];
    this.ev(['skup', p.id, k, s + 1, r100(p.x), r100(p.y), perk ? 1 : 0]);
    if (perk) this.toast(`${p.name}: ${S.n} ${s + 1} — ${perk}`, 'good');
    if (S.cat === 'disc') {
      const un = discAbils(k).find(a => ABILITIES[a].at === s + 1);
      if (un) { this.toast(`${p.name} learned ${ABILITIES[un].n}!`, 'good'); this.autoSlot(p); }
      if (k === 'elementalism') for (const el in EL_AT) if (EL_AT[el] === s + 1 && EL_AT[el] > 0) this.send(p.id, { t: 'msg', text: `The ${ELEMENTS[el].n} will now answer your summons.` });
    }
    if (s + 1 === SKILL_MAX) this.toast(`${p.name} has mastered ${S.n}!`, 'good');
    p.profDirty = true;
    return true;
  },
  enDif(e) { return (EN_DIF[e.type] || 30) + (e.elite ? 35 : 0) + (EN[e.type].hostile ? 3 * Math.max(0, this.night - 1) : 0); },
  canUse(p, id) { const A = ABILITIES[id]; return !!A && p.disc.includes(A.d) && this.sk(p, A.d) >= A.at; },
  autoSlot(p) {
    for (const d of p.disc) for (const id of discAbils(d)) {
      if (!this.canUse(p, id) || SLOT_KEYS.some(k => p.load[k] === id)) continue;
      const A = ABILITIES[id], pref = A.ult ? ['B'] : [A.key, ...SLOT_KEYS.filter(k => k !== 'B')];
      const k = pref.find(k => !p.load[k]); if (k) p.load[k] = id;
    }
  },
  trimLoad(p) { for (const k of SLOT_KEYS) if (p.load[k] && !this.canUse(p, p.load[k])) p.load[k] = null; },
  // ----------------------------------------------------- learning intents ---
  on_learn(p, m) {
    const d = String(m.d), S = SKILLS[d];
    if (!S || S.cat !== 'disc' || p.disc.includes(d)) return;
    if (!p.cozy) return this.send(p.id, { t: 'msg', text: 'Learning a discipline takes focus: rest by a lit campfire first.' });
    if (p.disc.length >= DISC_KNOWN_MAX) return this.send(p.id, { t: 'msg', text: `You can only follow ${DISC_KNOWN_MAX} disciplines. Forget one first.` });
    for (const k in S.learn) if ((p.inv[k] || 0) < S.learn[k]) return this.send(p.id, { t: 'msg', text: `Learning ${S.n} needs: ${Object.entries(S.learn).map(([k, n]) => n + ' ' + IT[k].n).join(', ')}.` });
    for (const k in S.learn) invAdd(p.inv, k, -S.learn[k]);
    p.invDirty = true;
    p.disc.push(d); p.sk[d] = 0; this.autoSlot(p); this.recalc(p);
    this.ev(['learn', p.id, d, r100(p.x), r100(p.y)]);
    this.toast(`${p.name} begins to study ${S.n}.`, 'good');
    p.profDirty = true;
  },
  on_forget(p, m) {
    const d = String(m.d);
    if (!p.disc.includes(d)) return;
    if (!p.cozy) return this.send(p.id, { t: 'msg', text: 'Forgetting a discipline takes time by a lit campfire.' });
    if (d === 'elementalism') { const pt = this.petOf(p); if (pt) this.killPet(pt, 1); }
    p.disc = p.disc.filter(x => x !== d); p.sk[d] = 0; if (p.fade === d) p.fade = null;
    this.trimLoad(p); this.recalc(p); p.mp = Math.min(p.mp, p.mpMax);
    this.send(p.id, { t: 'msg', text: `You let go of ${SKILLS[d].n}. Its points are gone; your other discipline can grow into the space.` });
    p.profDirty = true;
  },
  on_fade(p, m) { const d = String(m.d); p.fade = p.fade === d || !p.disc.includes(d) ? null : d; p.profDirty = true; },
  on_slot(p, m) {
    const k = String(m.k); if (!SLOT_KEYS.includes(k)) return;
    if (this.time - p.lastCombat < COMBAT_LOCK) return this.send(p.id, { t: 'msg', text: 'You can\'t change abilities in the middle of a fight.' });
    const id = m.ab ? String(m.ab) : null;
    if (id && !this.canUse(p, id)) return;
    if (id && (ABILITIES[id].ult ? k !== 'B' : k === 'B')) return this.send(p.id, { t: 'msg', text: 'The B slot is reserved for a Mastery ability.' });
    for (const o of SLOT_KEYS) if (p.load[o] === id) p.load[o] = null;
    p.load[k] = id; p.profDirty = true;
  },
  isFoe(e) { return e.burrow == null && (EN[e.type].hostile || e.angry > 0 || e.prey > this.time); },
  grantXP() { },
  killXP(by, e) { this.stat('kill:' + e.type); },
  mod(p, k) { const v = p && p.mods && p.mods[k]; return v == null || v === 0 ? 1 : v; },
  buff(p, k) { const b = p.buffs && p.buffs[k]; return b && b.t > this.time ? b.v : null; },
  petOf(p) { return p && p.pet ? this.pets.get(p.pet) : null; },
  armorMul(p) {
    let m = this.mod(p, 'armor');
    const b = this.buff(p, 'armor'); if (b) m *= b;
    const pt = this.petOf(p); if (pt && pt.el === 'earth') m *= 0.75;
    return m;
  },
  hungerMul(p) { const pt = this.petOf(p); return (pt && pt.el === 'fire' ? 0.6 : 1) * this.mod(p, 'hunger'); },
  speedMul(p) {
    let m = this.mod(p, 'speed');
    const b = this.buff(p, 'speed'); if (b) m *= b;
    const pt = this.petOf(p); if (pt && pt.el === 'air') m *= 1.2;
    return m;
  },
  nearWater(x, y, r) {
    for (let yy = Math.floor(y - r); yy <= y + r; yy++) for (let xx = Math.floor(x - r); xx <= x + r; xx++)
      if (inb(xx, yy) && this.terrain[yy * W + xx] === TER.WATER) return true;
    return false;
  },
  hostilesNear(x, y, r) {
    const out = [];
    for (const e of this.enemies.values()) if (this.isFoe(e) && dist(x, y, e.x, e.y) <= r + EN[e.type].r) out.push(e);
    return out;
  },
  later(delay, fn) { this.delayed.push({ t: this.time + delay, fn }); },
  ray(p, a, range, pierce) {
    const dx = Math.cos(a), dy = Math.sin(a), sx = p.x + dx * 0.4, sy = p.y + dy * 0.4;
    let maxT = range;
    for (let t = 0; t < maxT; t += 0.2) {
      const x = sx + dx * t, y = sy + dy * t, i = (y | 0) * W + (x | 0);
      if (!inb(x | 0, y | 0) || this.terrain[i] === TER.CLIFF || this.res[i] === TREE) { maxT = t; break; }
    }
    let hits = [];
    for (const e of this.enemies.values()) {
      if (e.burrow != null) continue;
      const ex = e.x - sx, ey = e.y - sy, t = ex * dx + ey * dy;
      if (t < 0 || t > maxT) continue;
      const px = ex - dx * t, py = ey - dy * t;
      if (px * px + py * py < (EN[e.type].r + 0.25) ** 2) hits.push([t, e]);
    }
    hits.sort((u, v) => u[0] - v[0]);
    if (!pierce && hits.length) { hits = [hits[0]]; maxT = hits[0][0]; }
    return { sx, sy, ex: sx + dx * maxT, ey: sy + dy * maxT, hits: hits.map(h => h[1]) };
  },
  // elemental damage: affinity multiplier, empower, scaling with nights survived
  elemHit(e, base, el, by, emp = 1, src) {
    const mult = el && ELEMENTS[el] ? (ELEMENTS[el].mult[e.type] ?? 1) : 1;
    this.hurtEnemy(e, base * mult * emp * (1 + 0.05 * this.night) * (src && src.isPet && by ? this.mod(by, 'petDmg') : 1), by, src);
    if (!this.enemies.has(e.id)) return;
    if (el === 'fire') { e.burn = Math.max(e.burn || 0, 3); e.burnBy = by; }
    if (el === 'water') e.slow = Math.max(e.slow || 0, 2);
  },
  knock(e, fx, fy, d) {
    if (e.type === 'brute') d *= 0.25;
    const a = Math.atan2(e.y - fy, e.x - fx);
    for (let k = 4; k > 0; k--) {
      const nx = e.x + Math.cos(a) * d * k / 4, ny = e.y + Math.sin(a) * d * k / 4;
      if (this.enemyCanStand(nx, ny)) { e.x = nx; e.y = ny; return; }
    }
  },
  pickTarget(e, alive, hostile) {
    if (e.taunt && e.taunt.t > this.time) {
      const t = e.taunt.k === 'pet' ? this.pets.get(e.taunt.id) : this.players.get(e.taunt.id);
      if (t && !(t.dead > 0)) return [t, dist(t.x, t.y, e.x, e.y), true];
    }
    let pl = null, pd = 1e9;
    for (const p of alive) { const d = dist(p.x, p.y, e.x, e.y); if (d < pd) { pd = d; pl = p; } }
    if (hostile) for (const pt of this.pets.values()) { const d = dist(pt.x, pt.y, e.x, e.y); if (d < pd) { pd = d; pl = pt; } }
    return [pl, pd, false];
  },
  hurtActor(a, dmg) { if (a.isPet) this.hurtPet(a, dmg); else this.hurtPlayer(a, dmg); },

  // ------------------------------------------------------------ intents ---
  on_ability(p, m) {
    const key = String(m.k), id = p.load && p.load[key], A = id && ABILITIES[id];
    if (!A || id === 'summon' || p.dead > 0 || p.cast || !this.canUse(p, id)) return;
    A.id = id;
    if (this.time < (p.cds[id] || 0)) return;
    if (p.mp < A.cost) { this.send(p.id, { t: 'msg', text: 'Not enough energy.' }); return; }
    const a = +m.a || 0;
    let tx = +m.x, ty = +m.y;
    if (!isFinite(tx) || !isFinite(ty)) { tx = p.x + Math.cos(a) * 4; ty = p.y + Math.sin(a) * 4; }
    const lim = A.range || 14, d = dist(p.x, p.y, tx, ty);
    if (d > lim) { tx = p.x + (tx - p.x) / d * lim; ty = p.y + (ty - p.y) / d * lim; }
    if (this.runAbility(p, A, a, tx, ty) === false) return;
    p.mp -= A.cost; p.cds[id] = this.time + A.cd;
    this.stat('ability:' + A.id);
    this.abilitySkill(p, A, tx, ty);
  },
  runAbility(p, A, a, tx, ty) {
    const R = r100;
    switch (A.fx) {
      case 'bolt': {
        const pt = this.petOf(p), el = pt ? pt.el : null, r = this.ray(p, a, A.range, false);
        this.ev(['ab', p.id, 'bolt', R(r.sx), R(r.sy), R(r.ex), R(r.ey), el ? EL_LIST.indexOf(el) : -1]);
        const travel = dist(r.sx, r.sy, r.ex, r.ey) / 22;
        for (const e of r.hits) this.later(travel, () => {
          if (!this.enemies.has(e.id)) return;
          const res = pt && this.pets.has(pt.id) && pt.tgt === e.id;
          if (res) this.ev(['res', R(e.x), R(e.y), EL_LIST.indexOf(el)]);
          this.elemHit(e, A.dmg * (res ? 1.6 : 1), el, p);
          if (el === 'earth') e.stun = Math.max(e.stun || 0, 0.5);
          if (el === 'air') this.knock(e, p.x, p.y, 1.2);
          if (el === 'storm') { const n = this.hostilesNear(e.x, e.y, 3).find(o => o !== e); if (n) { this.ev(['zap', R(e.x), R(e.y), [R(n.x), R(n.y)]]); this.elemHit(n, A.dmg * 0.6, el, p); } }
        });
        return;
      }
      case 'line': {
        const r = this.ray(p, a, A.range, true);
        this.ev(['ab', p.id, A.id, R(r.sx), R(r.sy), R(r.ex), R(r.ey)]);
        for (const e of r.hits) this.hurtEnemy(e, A.dmg, p);
        return;
      }
      case 'mark':
        for (const e of this.hostilesNear(tx, ty, A.radius)) e.mark = A.dur;
        this.ev(['ab', p.id, A.id, R(tx), R(ty), R(A.radius)]); return;
      case 'aoe':
        this.ev(['ab', p.id, A.id, R(tx), R(ty), R(A.radius)]);
        this.later(A.root ? 0.25 : 0.45, () => {
          for (const e of this.hostilesNear(tx, ty, A.radius)) {
            this.hurtEnemy(e, A.dmg, p);
            if (A.slow) e.slow = Math.max(e.slow || 0, A.slow);
            if (A.root) e.root = Math.max(e.root || 0, A.root);
          }
        });
        return;
      case 'cone':
        this.ev(['ab', p.id, A.id, R(p.x), R(p.y), R(a)]);
        for (const e of this.hostilesNear(p.x, p.y, A.radius)) {
          let da = Math.atan2(e.y - p.y, e.x - p.x) - a; da = Math.atan2(Math.sin(da), Math.cos(da));
          if (Math.abs(da) > 1.0 && dist(p.x, p.y, e.x, e.y) > 0.8) continue;
          this.hurtEnemy(e, A.dmg * this.mod(p, 'melee') / 1.8, p);
          if (this.enemies.has(e.id)) { this.knock(e, p.x, p.y, A.knock); e.stun = Math.max(e.stun || 0, A.stun); }
        }
        return;
      case 'taunt':
        for (const e of this.hostilesNear(p.x, p.y, A.radius)) e.taunt = { k: 'p', id: p.id, t: this.time + A.dur };
        p.buffs.armor = { v: A.armor, t: this.time + A.dur };
        this.ev(['ab', p.id, A.id, R(p.x), R(p.y), R(A.radius)]); return;
      case 'heal': {
        const list = A.radius ? [...this.players.values()].filter(o => o.dead <= 0 && dist(o.x, o.y, p.x, p.y) <= A.radius) : [p];
        for (const o of list) o.hp = Math.min(o.maxhp, o.hp + A.heal);
        this.ev(['ab', p.id, A.id, R(p.x), R(p.y), R(A.radius || 1)]); return;
      }
      case 'buff':
        for (const o of this.players.values()) if (o.dead <= 0 && dist(o.x, o.y, p.x, p.y) <= A.radius)
          for (const k in A.buff) o.buffs[k] = { v: A.buff[k], t: this.time + A.dur };
        this.ev(['ab', p.id, A.id, R(p.x), R(p.y), R(A.radius)]); return;
      case 'repair': {
        let n = 0;
        for (const b of this.buildings.values()) {
          const [cx, cy] = bcenter(b);
          if (b.hp < BD[b.type].hp && dist(cx, cy, p.x, p.y) <= A.radius) { b.hp = Math.min(BD[b.type].hp, b.hp + A.heal); this.bhpDirty.add(b.id); n++; }
        }
        this.ev(['ab', p.id, A.id, R(p.x), R(p.y), R(A.radius)]); return;
      }
      case 'overclock':
        for (const b of this.buildings.values()) { const [cx, cy] = bcenter(b); if (dist(cx, cy, p.x, p.y) <= A.radius) b.oc = this.time + A.dur; }
        this.ev(['ab', p.id, A.id, R(p.x), R(p.y), R(A.radius)]); return;
      case 'chain': {
        let cur = this.nearestEnemy(p.x, p.y, A.range, true);
        if (!cur) { this.send(p.id, { t: 'msg', text: 'No enemies in range.' }); return false; }
        const hit = new Set(), pts = [];
        for (let k = 0; k < A.jumps && cur; k++) {
          hit.add(cur); pts.push(R(cur.x), R(cur.y));
          this.hurtEnemy(cur, A.dmg, p);
          const from = cur; cur = null; let bd = 3.6;
          for (const e of this.enemies.values()) if (!hit.has(e) && this.isFoe(e)) { const d = dist(from.x, from.y, e.x, e.y); if (d < bd) { bd = d; cur = e; } }
        }
        this.ev(['zap', R(p.x), R(p.y), pts]);
        this.ev(['ab', p.id, A.id, R(p.x), R(p.y), 0]); return;
      }
      case 'avatar': {
        const pt = this.petOf(p);
        if (!pt) { this.send(p.id, { t: 'msg', text: 'You need a bound elemental to ascend.' }); return false; }
        pt.avatar = this.time + A.dur; pt.hp = pt.max; pt.cd2 = 0;
        this.ev(['ab', p.id, A.id, R(pt.x), R(pt.y), pt.id]); return;
      }
      case 'bond': {
        const pt = this.petOf(p);
        if (!pt) { this.send(p.id, { t: 'msg', text: 'You have no elemental bound.' }); return false; }
        pt.hp = Math.min(pt.max, pt.hp + pt.max * 0.5); pt.emp = this.time + 8;
        this.ev(['ab', p.id, A.id, R(pt.x), R(pt.y), pt.id]); return;
      }
    }
    return false;
  },
  on_summon(p, m) {
    const el = String(m.el), A = ABILITIES.summon;
    if (!ELEMENTS[el] || !this.canUse(p, 'summon') || p.dead > 0 || p.cast) return;
    if (this.sk(p, 'elementalism') < EL_AT[el]) return this.send(p.id, { t: 'msg', text: `The ${ELEMENTS[el].n} ignores you. (Elementalism ${EL_AT[el]} needed)` });
    if (this.time < (p.cds.summon || 0)) return;
    if (p.mp < A.cost) { this.send(p.id, { t: 'msg', text: 'Not enough energy to summon.' }); return; }
    // the circle opens a little in front of the summoner, on solid ground
    let sx = p.x, sy = p.y;
    for (const d of [2.6, 2.0, 1.4, 0.8]) {
      const x = clamp(p.x + Math.cos(p.a) * d, 2, W - 2), y = clamp(p.y + Math.sin(p.a) * d, 2, W - 2), i = (y | 0) * W + (x | 0);
      if (this.terrain[i] < TER.WATER && !this.bgrid[i]) { sx = x; sy = y; break; }
    }
    const old = this.petOf(p); if (old) this.killPet(old, 1);
    p.mp -= A.cost; p.cds.summon = this.time + A.cd;
    this.skillUp(p, 'elementalism', 30 + EL_AT[el] * 0.7, 0.56);
    p.cast = { el, t: SUMMON_TIME, x: sx, y: sy };
    this.ev(['sum', p.id, EL_LIST.indexOf(el), r100(sx), r100(sy)]);
  },
  on_petcmd(p, m) {
    const pt = this.petOf(p); if (!pt) return;
    const e = m.id ? this.enemies.get(m.id | 0) : null;
    if (e) { pt.cmd = e.id; pt.recall = 0; this.ev(['pcmd', pt.id, r100(e.x), r100(e.y)]); }
    else { pt.cmd = 0; pt.recall = this.time + 3; this.ev(['pcmd', pt.id, r100(p.x), r100(p.y)]); }
  },
  on_dismiss(p) { const pt = this.petOf(p); if (pt) this.killPet(pt, 1); },

  // --------------------------------------------------------------- ticks ---
  tickClasses(dt) {
    const now = this.time;
    if (this.delayed.length) {
      const due = this.delayed.filter(d => d.t <= now);
      this.delayed = this.delayed.filter(d => d.t > now);
      for (const d of due) d.fn();
    }
    for (const p of this.players.values()) {
      if (!p.sk) this.initClass(p);
      if (p.dead > 0) { if (p.cast) { p.cast = null; this.ev(['sumX', p.id]); } continue; }
      p.mp = Math.min(p.mpMax, p.mp + p.mpRegen * dt);
      const pt = this.petOf(p);
      if (pt && ELEMENTS[pt.el].upkeep && !(this.wx && this.wx.k === 'thunder')) {
        p.mp -= ELEMENTS[pt.el].upkeep * dt;
        if (p.mp <= 0) { p.mp = 0; this.killPet(pt, 1); this.send(p.id, { t: 'msg', text: 'Out of energy — the Storm Spirit breaks free and dissipates.' }); }
      }
      if (p.cast) {
        p.cast.t -= dt;
        if (p.cast.t <= 0) { const c = p.cast; p.cast = null; this.spawnPet(p, c.el, c.x, c.y); }
      }
      const rg = this.buff(p, 'regen'); if (rg) p.hp = Math.min(p.maxhp, p.hp + rg * dt);
      if (p.mods.aura > 0) for (const o of this.players.values()) if (o.dead <= 0 && dist(o.x, o.y, p.x, p.y) < 6) o.hp = Math.min(o.maxhp, o.hp + p.mods.aura * dt);
    }
    for (const e of this.enemies.values()) {
      if (e.stun > 0) e.stun -= dt;
      if (e.slow > 0) e.slow -= dt;
      if (e.root > 0) e.root -= dt;
      if (e.mark > 0) e.mark -= dt;
      if (e.burn > 0) { e.burn -= dt; e.burnAcc = (e.burnAcc || 0) + dt; if (e.burnAcc >= 0.5) { e.burnAcc = 0; this.hurtEnemy(e, ELEMENTS.fire.attack.burnDps * 0.5, e.burnBy && this.players.has(e.burnBy.id) ? e.burnBy : null); } }
    }
  },
  spawnPet(p, el, x, y) {
    const E = ELEMENTS[el], max = Math.round(E.hp * this.mod(p, 'pet') * (1 + 0.05 * this.night));
    const pt = { id: this.nextPet++, isPet: true, owner: p.id, el, x, y, hp: max, max, a: p.a, cd: 1.2, cd2: E.special.rate * 0.4, cmd: 0, emp: 0, recall: 0, born: this.time };
    this.pets.set(pt.id, pt); p.pet = pt.id;
    this.stat('summon:' + el);
    this.ev(['sumE', p.id, EL_LIST.indexOf(el), r100(x), r100(y), pt.id]);
  },
  hurtPet(pt, dmg) {
    pt.hp -= dmg;
    if (pt.hp <= 0) this.killPet(pt, 0);
  },
  killPet(pt, reason) {
    if (!this.pets.has(pt.id)) return;
    this.pets.delete(pt.id);
    const o = this.players.get(pt.owner);
    if (o && o.pet === pt.id) o.pet = 0;
    this.ev(['pd', pt.id, reason, EL_LIST.indexOf(pt.el), r100(pt.x), r100(pt.y)]);
    if (o && reason === 0) this.send(o.id, { t: 'msg', text: `Your ${ELEMENTS[pt.el].n} was destroyed! Press G to summon again.` });
  },
  petMove(pt, tx, ty, speed, dt) {
    const dx = tx - pt.x, dy = ty - pt.y, d = Math.hypot(dx, dy);
    if (d < 0.05) return;
    const s = Math.min(d, speed * dt), nx = pt.x + dx / d * s, ny = pt.y + dy / d * s;
    pt.a = Math.atan2(dy, dx);
    const ok = (x, y) => inb(x | 0, y | 0) && (ELEMENTS[pt.el].fly || this.terrain[(y | 0) * W + (x | 0)] < TER.WATER);
    if (ok(nx, ny)) { pt.x = nx; pt.y = ny; } else if (ok(nx, pt.y)) pt.x = nx; else if (ok(pt.x, ny)) pt.y = ny;
    pt.x = clamp(pt.x, 1.5, W - 1.5); pt.y = clamp(pt.y, 1.5, W - 1.5);
  },
  tickPets(dt) {
    for (const pt of [...this.pets.values()]) {
      const o = this.players.get(pt.owner);
      if (!o) { this.killPet(pt, 1); continue; }
      const av = pt.avatar > this.time, E = ELEMENTS[pt.el], A = E.attack, emp = (pt.emp > this.time ? 1.6 : 1) * (av ? 2 : 1);
      const speed = E.speed * (emp > 1 ? 1.3 : 1) * (pt.el === 'water' && this.isNight ? 0.7 : 1);
      pt.cd -= dt * (emp > 1 ? 1.25 : 1); pt.cd2 -= dt * (av ? 3 : 1);
      if (pt.el === 'fire' && this.nearWater(pt.x, pt.y, 1.2)) this.hurtPet(pt, 7 * dt);
      if (!this.pets.has(pt.id)) continue;
      if (dist(pt.x, pt.y, o.x, o.y) > 28) { pt.x = o.x - Math.cos(o.a) * 1.5; pt.y = o.y - Math.sin(o.a) * 1.5; pt.cmd = 0; }
      let tgt = pt.cmd ? this.enemies.get(pt.cmd) : null;
      if (tgt && tgt.burrow != null) tgt = null;
      if (!tgt) pt.cmd = 0;
      if (!tgt && pt.recall < this.time && o.lastHitE && this.time - o.lastHitT < 6) {
        const q = this.enemies.get(o.lastHitE); if (q && q.burrow == null && dist(q.x, q.y, o.x, o.y) < 14) tgt = q;
      }
      if (!tgt && pt.recall < this.time) {
        tgt = this.nearestEnemy(pt.x, pt.y, 6, true) || this.nearestEnemy(o.x, o.y, 9, true);
        if (tgt && (tgt.type === 'stalker' && dist(tgt.x, tgt.y, o.x, o.y) > 7 || dist(tgt.x, tgt.y, o.x, o.y) > 13)) tgt = null;
      }
      pt.tgt = tgt ? tgt.id : 0;
      if (tgt) {
        const d = dist(pt.x, pt.y, tgt.x, tgt.y);
        if (d > A.range * 0.85) this.petMove(pt, tgt.x, tgt.y, speed, dt);
        else pt.a = Math.atan2(tgt.y - pt.y, tgt.x - pt.x);
        if (d <= A.range + EN[tgt.type].r && pt.cd <= 0) { pt.cd = A.rate; this.petAttack(pt, tgt, o, emp); }
      } else {
        const side = (pt.id % 2 ? 1 : -1) * 1.1;
        const fx = o.x - Math.cos(o.a) * 1.4 - Math.sin(o.a) * side, fy = o.y - Math.sin(o.a) * 1.4 + Math.cos(o.a) * side;
        const d = dist(pt.x, pt.y, fx, fy);
        if (d > 0.5) this.petMove(pt, fx, fy, speed * (d > 5 ? 1.5 : 0.9), dt);
        else pt.a = o.a;
      }
      if (pt.cd2 <= 0) this.petSpecial(pt, o, tgt, emp);
    }
  },
  petAttack(pt, tgt, o, emp) {
    const E = ELEMENTS[pt.el], A = E.attack, R = r100, id = tgt.id;
    const hitT = () => this.enemies.get(id);
    switch (pt.el) {
      case 'earth': {
        const cx = pt.x + Math.cos(pt.a) * 0.9, cy = pt.y + Math.sin(pt.a) * 0.9;
        this.ev(['pa', pt.id, R(cx), R(cy)]);
        this.later(0.35, () => {
          for (const e of this.hostilesNear(cx, cy, A.radius)) { this.elemHit(e, A.dmg, 'earth', o, emp, pt); if (this.enemies.has(e.id)) e.stun = Math.max(e.stun || 0, A.stun); }
        });
        break;
      }
      case 'fire': {
        const d = dist(pt.x, pt.y, tgt.x, tgt.y);
        this.ev(['pa', pt.id, R(tgt.x), R(tgt.y), id]);
        this.later(d / 11, () => { const e = hitT(); if (e) this.elemHit(e, A.dmg, 'fire', o, emp, pt); });
        break;
      }
      case 'water':
        this.ev(['pa', pt.id, R(tgt.x), R(tgt.y), id]);
        this.later(0.2, () => { const e = hitT(); if (e) this.elemHit(e, A.dmg, 'water', o, emp, pt); });
        break;
      case 'air':
        this.ev(['pa', pt.id, R(tgt.x), R(tgt.y), id]);
        this.elemHit(tgt, A.dmg, 'air', o, emp, pt);
        if (this.enemies.has(id)) this.knock(tgt, pt.x, pt.y, A.knock);
        break;
      case 'storm': {
        const hit = [tgt], pts = [R(tgt.x), R(tgt.y)];
        let cur = tgt;
        for (let k = 0; k < A.jumps; k++) {
          const n = this.hostilesNear(cur.x, cur.y, A.jumpR).filter(e => !hit.includes(e)).sort((a, b) => dist(a.x, a.y, cur.x, cur.y) - dist(b.x, b.y, cur.x, cur.y))[0];
          if (!n) break; hit.push(n); pts.push(R(n.x), R(n.y)); cur = n;
        }
        this.ev(['pa', pt.id, ...pts]);
        hit.forEach((e, k) => this.elemHit(e, A.dmg * (k ? 0.7 : 1), 'storm', o, emp, pt));
        break;
      }
    }
  },
  petSpecial(pt, o, tgt, emp) {
    const S = ELEMENTS[pt.el].special, R = r100;
    pt.cd2 = S.rate;
    switch (pt.el) {
      case 'earth': {
        const list = this.hostilesNear(pt.x, pt.y, 5);
        if (!list.length) { pt.cd2 = 1; return; }
        for (const e of list) e.taunt = { k: 'pet', id: pt.id, t: this.time + 5.5 };
        this.ev(['ps', pt.id, R(pt.x), R(pt.y)]);
        return;
      }
      case 'fire': {
        const list = this.hostilesNear(pt.x, pt.y, S.radius);
        if (!list.length) { pt.cd2 = 1; return; }
        this.ev(['ps', pt.id, R(pt.x), R(pt.y)]);
        for (const e of list) this.elemHit(e, S.dmg, 'fire', o, emp, pt);
        return;
      }
      case 'water': {
        for (const p of this.players.values()) if (p.dead <= 0 && dist(p.x, p.y, pt.x, pt.y) <= S.radius) p.hp = Math.min(p.maxhp, p.hp + S.heal * emp);
        pt.hp = Math.min(pt.max, pt.hp + S.heal * 0.6);
        return;
      }
      case 'air': {
        const list = this.hostilesNear(pt.x, pt.y, S.radius);
        if (!list.length) { pt.cd2 = 1; return; }
        this.ev(['ps', pt.id, R(pt.x), R(pt.y)]);
        for (const e of list) { this.elemHit(e, S.dmg, 'air', o, emp, pt); if (this.enemies.has(e.id)) this.knock(e, pt.x, pt.y, S.knock); }
        return;
      }
      case 'storm': {
        if (!tgt) { pt.cd2 = 1; return; }
        const x = tgt.x, y = tgt.y;
        this.ev(['ps', pt.id, R(x), R(y)]);
        this.later(0.25, () => { for (const e of this.hostilesNear(x, y, S.radius)) { this.elemHit(e, S.dmg, 'storm', o, emp, pt); if (this.enemies.has(e.id)) e.stun = Math.max(e.stun || 0, 0.6); } });
        return;
      }
    }
  },
  petsView() {
    return [...this.pets.values()].map(pt => [pt.id, pt.owner, EL_LIST.indexOf(pt.el), r100(pt.x), r100(pt.y), Math.round(100 * pt.hp / pt.max), r100(pt.a), (pt.emp > this.time ? 1 : 0) | (pt.tgt ? 2 : 0) | (pt.avatar > this.time ? 4 : 0)]);
  },
  classView(p) {
    const cd = {};
    for (const k of SLOT_KEYS) { const id = p.load[k]; cd[k] = id ? Math.max(0, Math.round(((p.cds[id] || 0) - this.time) * 10) / 10) : 0; }
    return { t: 'cl', mp: Math.round(p.mp * 10) / 10, mpMax: p.mpMax, maxhp: p.maxhp, cd, load: p.load, pet: p.pet, spd: Math.round(this.speedMul(p) * 100) / 100, cast: p.cast ? Math.round(p.cast.t * 100) / 100 : 0, mine: this.mod(p, 'mine'), sumCd: Math.max(0, Math.round(((p.cds.summon || 0) - this.time) * 10) / 10), combat: this.time - p.lastCombat < COMBAT_LOCK ? 1 : 0 };
  },
  // disciplines grow from abilities that actually matter: hitting a real
  // threat, healing someone who is hurt, repairing something damaged
  abilitySkill(p, A, tx, ty) {
    const foes = this.hostilesNear(A.fx === 'cone' || A.fx === 'taunt' || A.fx === 'chain' ? p.x : tx, A.fx === 'cone' || A.fx === 'taunt' || A.fx === 'chain' ? p.y : ty, Math.max(A.radius || 0, A.fx === 'chain' ? A.range : 3, 3));
    let dif = 0;
    for (const e of foes) dif = Math.max(dif, this.enDif(e));
    if (A.fx === 'heal' || A.fx === 'buff') { for (const o of this.players.values()) if (dist(o.x, o.y, p.x, p.y) <= (A.radius || 1) + 0.5 && o.hp < o.maxhp * 0.8) dif = Math.max(dif, 30 + (1 - o.hp / o.maxhp) * 80); }
    if (A.fx === 'repair' || A.fx === 'overclock') for (const b of this.buildings.values()) { const [cx, cy] = bcenter(b); if (dist(cx, cy, p.x, p.y) <= A.radius && (A.fx === 'overclock' ? BD[b.type].power : b.hp < BD[b.type].hp * 0.9)) dif = Math.max(dif, A.fx === 'overclock' ? 50 : 30 + 70 * (1 - b.hp / BD[b.type].hp)); }
    if (A.fx === 'bond' || A.fx === 'avatar') { const pt = this.petOf(p); if (pt && pt.tgt) { const e = this.enemies.get(pt.tgt); if (e) dif = this.enDif(e); } }
    if (dif) this.skillUp(p, A.d, dif, A.ult ? 1.5 : 1);
  },
});
