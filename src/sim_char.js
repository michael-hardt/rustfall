// ============================================================================
// Host simulation: character investment.
//   Titles & deeds · skill marks · gem sockets · heirloom gear · specialities
//   · leatherworking · personal cabin & comfort · commissions & maker's marks
//   · dodge roll and heavy swing.
// ============================================================================
(() => {
const P = Sim.prototype;
const wrap = (name, fn) => { const orig = P[name]; P[name] = function (...a) { return fn.call(this, orig, ...a); }; };
const COMMON = ['scrap', 'wire', 'alum'], RARE = ['radio', 'schematic', 'shard', 'medkit'], FORAGE = ['berries', 'mushroom', 'herb'], FISH = ['fish', 'pike', 'glowfin'];
const ORES = ['iron_ore', 'copper_ore', 'coal', 'crystal', 'quartz'];
const WOLFISH = ['crawler'];

// ---------------------------------------------------------- save / load ---
const FIELDS = ['titles', 'title', 'deeds', 'sock', 'heir', 'spec', 'sig'];
wrap('addPlayer', function (orig, pid, name, color, cls) {
  const p = orig.call(this, pid, name, color, cls), sv = this.saved[p.name] || {};
  p.titles = (sv.titles || []).slice(); p.title = sv.title || null;
  p.deeds = Object.assign({ nights: 0, wolves: 0, legends: 0, stormS: 0, masterworks: 0, commissions: 0, comfort: 0 }, sv.deeds || {});
  p.sock = Object.assign({}, sv.sock || {}); p.heir = Object.assign({}, sv.heir || {}); p.spec = Object.assign({}, sv.spec || {}); p.sig = Object.assign({}, sv.sig || {});
  p.charDirty = true; this.identDirty = true;
  // gear made for you while you were away
  const mail = this.life && this.life.mail && this.life.mail[p.name];
  if (mail && mail.length) {
    for (const m of mail) { invAdd(p.inv, m.k, 1); if (m.by) p.sig[m.k] = m.by; }
    this.later(3, () => this.send(p.id, { t: 'msg', text: `📜 While you were away: ${mail.map(m => `${IT[m.k].n} from ${m.by}`).join(', ')}. It's in your bag.` }));
    delete this.life.mail[p.name]; p.invDirty = true;
  }
  return p;
});
wrap('savePlayer', function (orig, p) { orig.call(this, p); const sv = this.saved[p.name]; if (sv) for (const f of FIELDS) sv[f] = p[f]; });
wrap('restart', function (orig) { orig.call(this); if (this.life) { this.life.comm = []; } });

Object.assign(P, {
  hasSpec(p, k) { return !!p.spec && Object.values(p.spec).includes(k); },
  // ---------------------------------------------------------- titles ---
  deedValue(p, d) {
    if (d === 'bp') return (p.bp || []).length;
    if (d === 'dogBond') { const g = this.dogOf && this.dogOf(p); return g ? g.bond : 0; }
    if (d === 'journal') { let n = 0; for (const k in p.jr || {}) n += (p.jr[k] || []).length; return n; }
    return (p.deeds && p.deeds[d]) || 0;
  },
  checkTitles(p) {
    for (const T_ of TITLES) {
      if (p.titles.includes(T_.id)) continue;
      const v = T_.sk ? this.sk(p, T_.sk) : this.deedValue(p, T_.deed);
      if (v >= T_.at) {
        p.titles.push(T_.id); p.charDirty = true;
        if (!p.title) { p.title = T_.id; this.identDirty = true; }
        this.ev(['title', p.id, TITLES.indexOf(T_)]);
        this.toast(`🏅 ${p.name} earned the title "${T_.t}"!`, 'good');
      }
    }
  },
  marksOf(p) { let m = 0; for (const M of MARKS) if (this.sk(p, M.sk) >= M.at) m |= 1 << M.b; return m; },
  heirMax(p) { let best = 0; for (const s in p.eq || {}) { const t = heirTier((p.heir || {})[p.eq[s]] || 0); if (t + 1 > best) best = t + 1; } return best; },
  on_title(p, m) { const id = m.id ? String(m.id) : null; if (id && !p.titles.includes(id)) return; p.title = id; this.identDirty = true; p.charDirty = true; },
  // ---------------------------------------------------------- sockets ---
  socketsOf(k) { return SOCKETS[qOf(k)] || 0; },
  on_socket(p, m) {
    const slot = String(m.slot), k = p.eq && p.eq[slot], i = m.i | 0, gem = String(m.gem);
    if (!k || !GEMS[gem] || !(p.inv[gem] > 0)) return;
    const n = this.socketsOf(k); if (i < 0 || i >= n) return this.send(p.id, { t: 'msg', text: 'Only Fine or better gear has sockets (Masterwork has two).' });
    if (!this.nearStation(p, 'workbench') && this.sk(p, 'tinkering') < 50) return this.send(p.id, { t: 'msg', text: 'Set gems at a workbench (or anywhere with Tinkering 50).' });
    const cur = (p.sock[k] = p.sock[k] || []);
    if (cur[i]) { if (this.sk(p, 'tinkering') >= 40) invAdd(p.inv, cur[i], 1); }
    cur[i] = gem; invAdd(p.inv, gem, -1); p.invDirty = true; p.charDirty = true; p.eqDirty = true;
    this.recalc(p); this.ev(['socket', p.id, ITEM_IDX[gem]]);
    this.send(p.id, { t: 'msg', text: `You set the ${IT[gem].n} into your ${IT[k].n}: ${GEMS[gem].d}.` });
    this.skillUp(p, 'tinkering', 40, 1);
  },
  on_unsocket(p, m) {
    const slot = String(m.slot), k = p.eq && p.eq[slot], i = m.i | 0, cur = k && p.sock[k];
    if (!cur || !cur[i]) return;
    if (!this.nearStation(p, 'workbench') && this.sk(p, 'tinkering') < 50) return this.send(p.id, { t: 'msg', text: 'Pry gems out at a workbench.' });
    const keep = this.sk(p, 'tinkering') >= 40 || Math.random() < 0.5;
    if (keep) invAdd(p.inv, cur[i], 1);
    this.send(p.id, { t: 'msg', text: keep ? `You pry the ${IT[cur[i]].n} loose.` : `The ${IT[cur[i]].n} cracks as it comes out. (Tinkering 40 saves every gem.)` });
    cur[i] = null; p.invDirty = true; p.charDirty = true; p.eqDirty = true; this.recalc(p);
  },
  // moves per-item data (durability, sockets, heirloom, maker) when an item changes key
  rekey(p, from, to) {
    for (const f of ['dur', 'sock', 'heir', 'sig']) if (p[f] && p[f][from] != null) { p[f][to] = p[f][from]; delete p[f][from]; }
  },
  // ------------------------------------------------------- specialities ---
  on_spec(p, m) {
    const sk = String(m.sk), opts = SPECS[sk], pick = opts && opts.find(o => o.k === m.k);
    if (!pick || this.sk(p, sk) < SPEC_AT) return;
    if (p.spec[sk] === pick.k) return;
    if (p.spec[sk]) {
      if (!this.nearStation(p, 'campfire', 3.5)) return this.send(p.id, { t: 'msg', text: 'Rethink your speciality while resting at a campfire.' });
      if (!(p.inv.shard > 0)) return this.send(p.id, { t: 'msg', text: 'Changing a speciality costs an Elemental Shard.' });
      invAdd(p.inv, 'shard', -1); p.invDirty = true;
    }
    p.spec[sk] = pick.k; p.charDirty = true; p.profDirty = true;
    this.toast(`${p.name} specialised in ${SKILLS[sk].n}: ${pick.n}!`, 'good');
    this.ev(['spec', p.id]);
  },
  specQ(p, r) {
    const outs = Object.keys(r.out), leather = outs.some(k => IT[k] && IT[k].leather);
    let b = 0;
    if (this.hasSpec(p, 'artisan')) b += 1.0;
    if (leather && this.hasSpec(p, 'outfitter')) b += 0.8;
    if (leather && this.sk(p, 'leatherworking') >= 100) b += 0.4;
    return b;
  },
  // extra loot from a call: compares the bag before and after
  bonusLoot(p, before, ctx) {
    for (const k in p.inv) {
      const got = (p.inv[k] || 0) - (before[k] || 0); if (got <= 0) continue;
      let extra = 0;
      if (ORES.includes(k) && ctx === 'harvest' && this.hasSpec(p, 'prospector') && Math.random() < 0.2) extra++;
      if (k === 'geode' && this.hasSpec(p, 'gemcutter')) extra++;
      if (COMMON.includes(k) && this.hasSpec(p, 'scrapper') && Math.random() < 0.3) extra++;
      if (RARE.includes(k) && this.hasSpec(p, 'relic') && Math.random() < 0.4) extra++;
      if (FORAGE.includes(k) && ctx === 'harvest' && this.hasSpec(p, 'forager') && Math.random() < 0.35) extra++;
      if (ctx === 'fish' && FISH.includes(k) && this.hasSpec(p, 'netter') && Math.random() < 0.3) extra++;
      if (ctx === 'fish' && !FISH.includes(k) && this.hasSpec(p, 'treasure') && Math.random() < 0.35) extra++;
      if (extra) { invAdd(p.inv, k, extra); p.invDirty = true; this.send(p.id, { t: 'gain', item: k, n: extra }); }
    }
  },
  // ------------------------------------------------------------- kit ---
  kitPieces(p) {
    let n = 0; for (const s in TRAPPER_KIT) { const k = p.eq && p.eq[s]; if (k && TRAPPER_KIT[s].includes(qBase(k))) n++; }
    if (n >= 3 && this.hasSpec(p, 'outfitter')) n++;
    return Math.min(4, n);
  },
  // ------------------------------------------------------------ cabin ---
  cabinOf(p) { for (const b of this.buildings.values()) if (b.type === 'cabin' && b.owner === p.name) return b; return null; },
  comfortOf(p) {
    const cab = this.cabinOf(p); if (!cab) return 0;
    const [cx, cy] = bcenter(cab); let c = 0;
    for (const b of this.buildings.values()) {
      if (b.owner !== p.name || !BD[b.type].comfort) continue;
      const [bx, by] = bcenter(b); if (dist(bx, by, cx, cy) > COMFORT_R + 1) continue;
      c += BD[b.type].comfort;
      if (b.type === 'shelf') { const fine = Object.keys(p.inv).filter(k => qOf(k) >= 3 && p.inv[k] > 0).length + Object.values(p.eq || {}).filter(k => qOf(k) >= 3).length; c += Math.min(5, fine); }
    }
    return c;
  },
  // -------------------------------------------------------- commissions ---
  commView() { return ((this.life && this.life.comm) || []).map(c => ({ id: c.id, by: c.by, item: c.item, q: c.q, reward: c.reward })); },
  on_comm_post(p, m) {
    const L = this.life; L.comm = L.comm || [];
    if (!this.nearStation(p, 'board', 4)) return this.send(p.id, { t: 'msg', text: 'Post commissions at the Notice Board.' });
    const item = String(m.item), q = clamp(m.q | 0, 1, 4);
    if (!IT[item] || !IT[item].gear || IT[item].base || !RECIPES[item]) return;
    if (L.comm.length >= COMM_MAX) return this.send(p.id, { t: 'msg', text: 'The board is full of orders already.' });
    if (L.comm.filter(c => c.by === p.name).length >= 2) return this.send(p.id, { t: 'msg', text: 'You can have two open commissions at a time.' });
    const reward = {}; let total = 0;
    for (const k in m.reward || {}) { const n = clamp(m.reward[k] | 0, 0, 99); if (!n || !IT[k] || IT[k].b || !(p.inv[k] >= n)) continue; reward[k] = n; total += n; }
    if (!total) return this.send(p.id, { t: 'msg', text: 'Offer something from your bag as payment.' });
    for (const k in reward) invAdd(p.inv, k, -reward[k]); p.invDirty = true;
    L.comm.push({ id: (L.commN = (L.commN || 0) + 1), by: p.name, item, q, reward, t: this.time });
    this.commDirty = true;
    this.toast(`📜 ${p.name} posted a commission: ${q > 1 ? QUALITY[q].n + ' or better ' : ''}${IT[item].n}.`, '');
  },
  on_comm_cancel(p, m) {
    const L = this.life, i = (L.comm || []).findIndex(c => c.id === (m.id | 0) && c.by === p.name); if (i < 0) return;
    const c = L.comm.splice(i, 1)[0]; for (const k in c.reward) invAdd(p.inv, k, c.reward[k]); p.invDirty = true; this.commDirty = true;
  },
  on_comm_fill(p, m) {
    const L = this.life, i = (L.comm || []).findIndex(c => c.id === (m.id | 0)); if (i < 0) return;
    const c = L.comm[i];
    if (c.by === p.name) return this.send(p.id, { t: 'msg', text: 'You can\'t fill your own order.' });
    if (!this.nearStation(p, 'board', 4)) return this.send(p.id, { t: 'msg', text: 'Hand in commissions at the Notice Board.' });
    const k = Object.keys(p.inv).filter(x => p.inv[x] > 0 && qBase(x) === c.item && qOf(x) >= c.q).sort((a, b) => qOf(a) - qOf(b))[0];
    if (!k) return this.send(p.id, { t: 'msg', text: `Craft a ${QUALITY[c.q].n} or better ${IT[c.item].n} first (it must be in your bag, not worn).` });
    invAdd(p.inv, k, -1);
    const to = [...this.players.values()].find(q => q.name === c.by);
    if (to) { invAdd(to.inv, k, 1); to.sig[k] = p.name; to.invDirty = true; to.charDirty = true; this.send(to.id, { t: 'msg', text: `📜 ${p.name} filled your commission: ${IT[k].n}! It's in your bag.` }); }
    else { L.mail = L.mail || {}; (L.mail[c.by] = L.mail[c.by] || []).push({ k, by: p.name }); }
    for (const r in c.reward) invAdd(p.inv, r, c.reward[r]);
    p.invDirty = true; p.deeds.commissions++; p.charDirty = true;
    L.comm.splice(i, 1); this.commDirty = true;
    const before = this.campLv(); L.renown += COMM_RENOWN; this.campDirty = true; if (this.campLv() > before) this.ev(['camplv', this.campLv()]);
    this.skillUp(p, IT[c.item].leather ? 'leatherworking' : 'crafting', 60 + c.q * 8, 2);
    this.toast(`📜 ${p.name} filled ${c.by}'s commission (${IT[k].n}). +${COMM_RENOWN} renown!`, 'good');
    this.ev(['commfill', p.id]);
  },
  // ------------------------------------------------------------ combat ---
  on_roll(p, m) {
    if (p.dead > 0 || this.time < (p.rollCd || 0)) return;
    p.rollCd = this.time + ROLL.cd; p.iframe = this.time + ROLL.iframe;
    p.hunger = Math.max(0, p.hunger - ROLL.hunger);
    this.ev(['roll', p.id, r100(+m.a || 0)]);
  },
  on_heavy(p, m) {
    if (p.dead > 0 || this.time < (p.heavyCd || 0)) return;
    const c = clamp(+m.c || 0, 0, 1), a = +m.a || 0, mul = lerp(HEAVY.mult[0], HEAVY.mult[1], c);
    p.heavyCd = this.time + HEAVY.cd; p.lastAtk = this.time; p.lastCombat = this.time;
    p.hunger = Math.max(0, p.hunger - HEAVY.hunger);
    this.ev(['heavy', p.id, r100(a), Math.round(c * 100)]);
    let hits = 0;
    for (const e of [...this.enemies.values()]) {
      const d = dist(p.x, p.y, e.x, e.y); if (d > HEAVY.reach + EN[e.type].r) continue;
      let da = Math.atan2(e.y - p.y, e.x - p.x) - a; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > HEAVY.arc && d > 0.6) continue;
      e.x += Math.cos(a) * (0.5 + c * 0.5); e.y += Math.sin(a) * (0.5 + c * 0.5);
      e.stun = Math.max(e.stun || 0, HEAVY.stun * (0.4 + c * 0.6));
      this.hurtEnemy(e, 15 * this.mod(p, 'melee') * mul, p); hits++;
    }
    if (hits) this.skillUp(p, 'melee', 30 + c * 40, 0.6);
  },
});

// -------------------------------------------------------- gear stats ---
// recalc resets max health to the skill base and clamps; put gear health back at once
// (before, every skill-up quietly cut you down to your base max)
wrap('recalc', function (orig, p) {
  const hp = p.hp, r = orig.call(this, p);
  if (p.eq && p.baseMaxhp) { p.maxhp = p.baseMaxhp + this.gsv(p, 'hp'); p.hp = Math.min(hp, p.maxhp); }
  return r;
});
wrap('gs', function (orig, p) {
  const out = orig.call(this, p);
  for (const s in p.eq || {}) {
    const k = p.eq[s], it = IT[k]; if (!it || this.durOf(p, k) <= 0) continue;
    const t = heirTier((p.heir || {})[k] || 0);
    if (t >= 0 && it.gs) for (const g in it.gs) out[g] = (out[g] || 0) + it.gs[g] * HEIR[t].m;
    for (const gem of (p.sock || {})[k] || []) if (gem && GEMS[gem]) for (const g in GEMS[gem].gs) out[g] = (out[g] || 0) + GEMS[gem].gs[g];
  }
  const kit = this.kitPieces(p), KB = KIT_BONUS[kit];
  if (KB) for (const g of ['warmth', 'speed']) if (KB[g]) out[g] = (out[g] || 0) + KB[g];
  return out;
});
// heirlooms grow from use: every bit of wear counts
wrap('wearSlot', function (orig, p, slot, amount) {
  const k = p.eq && p.eq[slot];
  if (k && IT[k] && IT[k].leather && this.hasSpec(p, 'tannery')) amount *= 0.5;
  const before = k ? this.durOf(p, k) : 0;
  const r = orig.call(this, p, slot, amount);
  if (k && p.eq[slot] === k) { const used = Math.max(0, before - this.durOf(p, k)); if (used > 0) this.heirAdd(p, k, used); }
  return r;
});
P.heirAdd = function (p, k, used) {
  const t0 = heirTier(p.heir[k] || 0);
  p.heir[k] = (p.heir[k] || 0) + used;
  const t1 = heirTier(p.heir[k]);
  if (t1 > t0) { this.send(p.id, { t: 'msg', text: `✨ Your ${IT[k].n} is now ${HEIR[t1].n}: +${Math.round(HEIR[t1].m * 100)}% to its stats. Keep repairing it.` }); this.ev(['heir', p.id, t1]); this.recalc(p); p.charDirty = true; this.identDirty = true; }
};
// repairs: Mechanic pays less; Reforger can raise quality
wrap('repairCost', function (orig, p, k) {
  const c = orig.call(this, p, k);
  if (c && this.hasSpec(p, 'mechanic')) for (const i in c) c[i] = Math.max(1, Math.ceil(c[i] * 0.6));
  return c;
});
wrap('on_repair', function (orig, p, m) {
  const slot = String(m.slot), k = p.eq && p.eq[slot], before = k ? this.durOf(p, k) : 1;
  const r = orig.call(this, p, m);
  if (k && p.eq[slot] === k && this.durOf(p, k) > before && this.hasSpec(p, 'reforger') && qOf(k) < 4 && Math.random() < 0.12) {
    const nk = qKey(qBase(k), qOf(k) + 1);
    if (IT[nk]) { p.eq[slot] = nk; this.rekey(p, k, nk); p.eqDirty = true; p.charDirty = true; this.recalc(p); this.send(p.id, { t: 'msg', text: `🔨 Reforged! Your ${IT[k].n} is now ${IT[nk].n}.` }); this.ev(['quality', p.id, ITEM_IDX[nk], qOf(nk)]); }
  }
  return r;
});
// an item used up by an upgrade gives its gems back
wrap('on_craft', function (orig, p, m) {
  const r = orig.call(this, p, m);
  for (const k in p.sock || {}) {
    if ((p.inv[k] || 0) > 0 || Object.values(p.eq || {}).includes(k)) continue;
    const gems = (p.sock[k] || []).filter(Boolean); delete p.sock[k];
    for (const g of gems) invAdd(p.inv, g, 1);
    if (gems.length) { p.invDirty = true; p.charDirty = true; this.send(p.id, { t: 'msg', text: `You pry ${gems.length > 1 ? 'the gems' : 'the gem'} out before the old ${IT[k].n} is reworked.` }); }
  }
  return r;
});

// ------------------------------------------------------------ loot hooks ---
let depth = 0;
const lootWrap = (name, ctx) => wrap(name, function (orig, p, ...a) {
  if (!p || !p.inv || depth) return orig.call(this, p, ...a);
  const before = Object.assign({}, p.inv); depth++;
  try { return orig.call(this, p, ...a); } finally { depth--; this.bonusLoot(p, before, ctx); }
});
lootWrap('on_harvest', 'harvest'); lootWrap('salvEnd', 'salvage'); lootWrap('scavEnd', 'scav'); lootWrap('on_fish', 'fish');
// kills: hides and bone (Trapper, leatherworking, the Kit), trophies, deeds
wrap('killXP', function (orig, by, e) {
  const r = orig.call(this, by, e);
  if (!by || !by.inv || !by.deeds) return r;
  if (WOLFISH.includes(e.type)) by.deeds.wolves++;
  if (e.elite) { by.deeds.legends++; invAdd(by.inv, 'trophy', 1); this.send(by.id, { t: 'msg', text: '🏆 You took a Legendary Trophy. Hang it on a Trophy Mount by your cabin.' }); }
  const D = EN[e.type];
  if (D && (D.meat || !D.hostile || e.type === 'crawler' || e.type === 'brute')) {
    let hide = 0, bone = 0;
    if (this.hasSpec(by, 'trapper')) { if (Math.random() < 0.4) hide++; if (Math.random() < 0.3) bone++; }
    if (this.sk(by, 'leatherworking') >= 50 && Math.random() < 0.25) hide++;
    if (this.kitPieces(by) >= 4 && Math.random() < 0.25) hide++;
    if (hide) invAdd(by.inv, 'hide', hide); if (bone) invAdd(by.inv, 'bone', bone);
    if (hide || bone) by.invDirty = true;
  }
  // charms and trinkets grow into heirlooms through fights
  for (const s of ['charm', 'trinket']) { const k = by.eq && by.eq[s]; if (k) this.heirAdd(by, k, 0.012); }
  by.charDirty = true;
  return r;
});
wrap('endNight', function (orig) { const r = orig.call(this); for (const p of this.players.values()) if (p.deeds) { p.deeds.nights++; p.charDirty = true; } return r; });
// crafting: leatherworking, masterworks, maker's marks, gemcutter, thrifty
wrap('onCrafted', function (orig, p, r) {
  const before = Object.assign({}, p.inv);
  const res = orig.call(this, p, r);
  const outs = Object.keys(r.out);
  for (const k in p.inv) {
    const got = (p.inv[k] || 0) - (before[k] || 0); if (got <= 0) continue;
    if (qOf(k) === 4 && IT[k].base) { p.deeds.masterworks++; }
    if (qOf(k) >= 3 && IT[k].base) p.sig[k] = p.name;
  }
  // also a crafted item that went straight onto you
  for (const s in p.eq || {}) { const k = p.eq[s]; if (IT[k] && IT[k].base && qOf(k) >= 3 && !p.sig[k] && outs.some(o => qBase(k) === qBase(o))) { p.sig[k] = p.name; if (qOf(k) === 4) p.deeds.masterworks++; } }
  if (r.tan) {
    let extra = 0;
    if (this.sk(p, 'leatherworking') >= 25 && Math.random() < 0.15) extra++;
    if (this.hasSpec(p, 'tannery') && Math.random() < 0.4) extra++;
    if (extra) { invAdd(p.inv, 'leather', extra); p.invDirty = true; }
    this.skillUp(p, 'leatherworking', 40, 1.8);
  } else if (outs.some(k => IT[k] && IT[k].leather)) {
    const need = (r.need && r.need.leatherworking) || 0;
    this.skillUp(p, 'leatherworking', Math.min(100, need + 35), 1.4);
  }
  if (outs.some(k => GEMS[k]) && this.hasSpec(p, 'gemcutter') && Math.random() < 0.3) { invAdd(p.inv, outs[0], 1); p.invDirty = true; this.send(p.id, { t: 'msg', text: 'A clean cleave: you cut two gems from it!' }); }
  if (this.hasSpec(p, 'thrifty') && Math.random() < 0.25) { const ins = Object.keys(r.in).filter(k => !IT[k].gear); if (ins.length) { const k = ins[Math.random() * ins.length | 0]; invAdd(p.inv, k, 1); p.invDirty = true; this.send(p.id, { t: 'gain', item: k, n: 1 }); } }
  p.charDirty = true;
  return res;
});
// cooking specialities: shared and longer buffs
wrap('on_use', function (orig, p, m) {
  const f0 = p.food;
  const r = orig.call(this, p, m);
  const f = p.food;
  if (f && f !== f0 && f.t > this.time) {
    if (this.hasSpec(p, 'smokehouse')) { f.t = this.time + (f.t - this.time) * 1.6; f.dur = (f.dur || 0) * 1.6; p.profDirty = true; }
    if (this.hasSpec(p, 'campcook')) for (const q of this.players.values()) {
      if (q === p || q.dead > 0 || dist(q.x, q.y, p.x, p.y) > 6) continue;
      if (q.food && q.food.t > this.time && q.food.v >= f.v * 0.5) continue;
      q.food = Object.assign({}, f, { v: f.v * 0.5, t: this.time + (f.t - this.time) * 0.5 }); q.profDirty = true;
      this.send(q.id, { t: 'msg', text: `🍲 ${p.name} shares the meal: you get half the dish's buff.` });
    }
  }
  return r;
});
// one cabin each
wrap('on_place', function (orig, p, m) {
  if (m.type === 'cabin' && this.cabinOf(p)) return this.send(p.id, { t: 'msg', text: 'You already have a cabin. (Pick it up with right-click to move it.)' });
  const n0 = this.buildings.size, r = orig.call(this, p, m);
  if (this.buildings.size > n0) { const b = this.buildings.get(this.bgrid[(m.y | 0) * W + (m.x | 0)]); if (b && !b.owner) { b.owner = p.name; if (BD[b.type].comfort || b.type === 'cabin') p.charDirty = true; } }
  return r;
});
// sim_mastery's quality roll asks for speciality bonuses
if (!P.specQ) P.specQ = () => 0;

// ------------------------------------------------------------ per tick ---
wrap('tickPlayers', function (orig, dt) {
  // home warmth (feeds sim_weather), set before the inner ticks run
  for (const p of this.players.values()) {
    p.homeWarm = 0;
    const cab = this.cabinOf(p); if (!cab) continue;
    const [cx, cy] = bcenter(cab);
    if (dist(cx, cy, p.x, p.y) < 2.2) { p.homeWarm = 4; for (const b of this.buildings.values()) if (b.type === 'stove' && b.owner === p.name && dist(b.x + 0.5, b.y + 0.5, cx, cy) < COMFORT_R + 1) { p.homeWarm += 5; break; } }
  }
  orig.call(this, dt);
  this.charT = (this.charT || 0) - dt;
  const slow = this.charT <= 0; if (slow) this.charT = 1;
  for (const p of this.players.values()) {
    if (!p.deeds || p.dead > 0) continue;
    if (this.wx && (this.wx.k === 'snow' || this.wx.k === 'blizzard') && !(this.shelterAt && this.shelterAt(p.x, p.y))) p.deeds.stormS += dt;
    if (!slow) continue;
    this.checkTitles(p);
    // comfort and rest at home
    const cf = this.comfortOf(p);
    if (cf !== p.comfort) { p.comfort = cf; p.charDirty = true; if (cf > p.deeds.comfort) p.deeds.comfort = cf; }
    const cab = this.cabinOf(p);
    if (cab) {
      const [cx, cy] = bcenter(cab), inside = dist(cx, cy, p.x, p.y) < 1.8 && this.time - (p.lastCombat || -99) > 6;
      p.homeT = inside ? (p.homeT || 0) + 1 : 0;
      if (p.homeT === 6) {
        const dur = 240 + cf * 25;
        if (!(p.rested > this.time + dur - 30)) { p.rested = this.time + dur; p.lifeDirty = true; this.send(p.id, { t: 'msg', text: `🏠 You rest at home: Well Rested for ${Math.round(dur / 60)} minutes (comfort ${cf}). More furniture, longer rest.` }); }
      }
    }
    // identity broadcast when it changes
    const sig = `${p.title}|${this.marksOf(p)}|${this.heirMax(p)}`;
    if (sig !== p.identSig) { p.identSig = sig; this.identDirty = true; }
  }
});
// a perfect dodge: rolling through a hit
wrap('hurtPlayer', function (orig, p, dmg, cause) {
  if (p && p.iframe > this.time && cause !== 'env' && p.dead <= 0) {
    if (this.time - (p.lastPerfect || -9) > 0.3) {
      p.lastPerfect = this.time;
      this.ev(['dodge', p.id, r100(p.x), r100(p.y)]);
      this.skillUp(p, 'defense', Math.min(100, 25 + dmg * 3), 1.5);
      if (this.sk(p, 'defense') >= 75) { for (const e of this.enemies.values()) if (dist(e.x, e.y, p.x, p.y) < 1.8 && this.isFoe(e)) { e.stun = Math.max(e.stun || 0, 0.9); break; } }
    }
    return;
  }
  return orig.call(this, p, dmg, cause);
});
// ------------------------------------------------------------ network ---
wrap('welcome', function (orig, pid) { const m = orig.call(this, pid); m.comm = this.commView(); m.ident = this.identView(); return m; });
P.identView = function () { const o = {}; for (const p of this.players.values()) { const T_ = TITLES.find(t => t.id === p.title); o[p.id] = [T_ ? T_.t : '', this.marksOf(p), this.heirMax(p)]; } return o; };
wrap('flush', function (orig) {
  if (this.identDirty) { this.identDirty = false; const v = this.identView(); for (const p of this.players.values()) this.send(p.id, { t: 'ident', p: v }); }
  if (this.commDirty) { this.commDirty = false; const v = this.commView(); for (const p of this.players.values()) this.send(p.id, { t: 'comm', list: v }); }
  for (const p of this.players.values()) if (p.charDirty && p.deeds) {
    p.charDirty = false;
    const deeds = {}; for (const T_ of TITLES) if (T_.deed) deeds[T_.deed] = Math.floor(this.deedValue(p, T_.deed));
    this.send(p.id, { t: 'char', titles: p.titles, title: p.title, deeds, sock: p.sock, heir: p.heir, spec: p.spec, sig: p.sig, comfort: p.comfort || 0, kit: this.kitPieces(p), cabin: !!this.cabinOf(p) });
  }
  return orig.call(this);
});
})();
