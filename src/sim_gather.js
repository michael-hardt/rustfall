// ============================================================================
// Host simulation: the gathering trades and use-based skill-ups.
//   Mining      hold to mine. Optional: strike the glint for a crit; chain
//               crits into a vein streak. Rich veins, extra ore.
//   Salvage     hold on a wreck to quick-search (safe, smaller haul). E opens
//               the careful push-your-luck search in sim_crafting.js.
//   Scavenging  forage and rummage through brush, logs, dens and caches. Hold
//               to rummage, or press E for a careful search (a deduction grid).
//   Combat      melee, marksmanship, toughness and pet hits teach skills.
// ============================================================================
(() => {
const P = Sim.prototype;
const SALV = RCODE.salvage, MUSH = RCODE.mushroom, HERB = RCODE.herb;
const SCAV_CODES = Object.fromEntries(Object.keys(SCAV_KINDS).map(k => [k, RCODE[k]]));
const wrap = (name, fn) => { const orig = P[name]; P[name] = function (...a) { return fn.call(this, orig, ...a); }; };
const pick = list => { let t = 0; for (const [, w] of list) t += w; let r = Math.random() * t; for (const [k, w] of list) { r -= w; if (r <= 0) return k; } return list[0][0]; };
const cnt = item => { const [a, b] = lootCount(item); return a + (Math.random() * (b - a + 1) | 0); };
const tileXY = i => [(i % W) + 0.5, (i / W | 0) + 0.5];

// --------------------------------------------------------- combat skills ---
wrap('on_swing', function (orig, p, m) { this._hs = 'melee'; try { return orig.call(this, p, m); } finally { this._hs = null; } });
wrap('on_shoot', function (orig, p, m) { this._hs = 'marksmanship'; try { return orig.call(this, p, m); } finally { this._hs = null; } });
wrap('hurtEnemy', function (orig, e, dmg, by, src) {
  if (by && by.sk && this.enemies.has(e.id)) {
    by.lastCombat = this.time;
    const dif = this.enDif(e);
    if (src && src.isPet) this.skillUp(by, 'elementalism', dif, 0.42);
    else if (this._hs) this.skillUp(by, this._hs, dif);
    if (this._hs === 'melee' && this.sk(by, 'melee') >= 50 && this.enemies.has(e.id)) this.knock(e, by.x, by.y, 0.25);
  }
  return orig.call(this, e, dmg, by, src);
});
wrap('hurtPlayer', function (orig, p, dmg, cause) {
  if (p.sk && dmg >= 15 && this.sk(p, 'toughness') >= 60) dmg *= 0.9;
  const r = orig.call(this, p, dmg, cause);
  if (p.sk && dmg >= 3 && p.dead <= 0 && cause !== 'env') { p.lastCombat = this.time; this.skillUp(p, 'toughness', Math.min(100, 20 + dmg * 2.5 + 3 * this.night)); }
  return r;
});
// athletics: covering ground, harder going teaches faster
wrap('tickPlayers', function (orig, dt) {
  orig.call(this, dt);
  for (const p of this.players.values()) {
    if (p.dead > 0 || !p.sk) { p.lx = null; continue; }
    if (p.lx != null) {
      const d = dist(p.x, p.y, p.lx, p.ly);
      if (d < 3) p.walk = (p.walk || 0) + d;
      if (p.walk >= 14) { p.walk = 0; this.skillUp(p, 'athletics', 100, 0.4 * (this.travelMul ? this.travelMul(p) : 1)); }
    }
    p.lx = p.x; p.ly = p.y;
  }
});
P.onCrafted = function (p, r) {
  const sk = this.sk(p, 'crafting'), dif = Math.min(100, 8 + r.time * 14 + (r.st ? 25 : 0) + Object.values(r.in).reduce((a, b) => a + b, 0) * 0.8);
  this.skillUp(p, 'crafting', dif);
  if (sk >= 100 && !r.rand && Math.random() < 0.15) { for (const k in r.out) invAdd(p.inv, k, r.out[k]); this.send(p.id, { t: 'msg', text: `Master craftsmanship: a second ${IT[Object.keys(r.out)[0]].n}!` }); }
  if (sk >= 50 && p.queue.length && Math.random() < 0.1) p.craftT = RECIPES[p.queue[0]].time * 0.5;
};

// ----------------------------------------------------- harvest: routing ---
wrap('on_harvest', function (orig, p, m) {
  const x = m.x | 0, y = m.y | 0;
  if (!inb(x, y)) return;
  const i = y * W + x, r = this.res[i]; if (!r) return;
  const R = RES[r];
  if (R.salv || R.scav) {
    if (p.dead > 0 || !this.near(p, x + 0.5, y + 0.5, T.mineReach + 1.2)) return;
    if (this.time - (p.lastHarvest || 0) < R.time * 0.6) return;
    p.lastHarvest = this.time;
    return R.salv ? this.salvQuick(p, i) : this.scavQuick(p, i);
  }
  if (R.tier && this.gearOf(p).pick < R.tier) {
    if (this.time - (p.tierMsg || 0) > 3) { p.tierMsg = this.time; this.send(p.id, { t: 'msg', text: `You need ${R.tier === 1 ? 'an Iron' : 'a Steel'} Pickaxe to break ${R.n}. Craft one at a workbench.` }); }
    return;
  }
  const before = p.inv[R.item] || 0;
  orig.call(this, p, m);
  if ((p.inv[R.item] || 0) <= before) return;
  if (R.forage || r === BERRY) return this.forageDone(p, i, R);
  if (r === TREE) return;
  this.mineDone(p, i, R, !!m.crit);
});

// --------------------------------------------------------------- forage ---
P.forageDone = function (p, i, R) {
  const s = this.sk(p, 'scavenging'), dif = FORAGE_DIF[R.id] || 20;
  this.skillUp(p, 'scavenging', dif * (this.forageMul ? this.forageMul() : 1));
  if (this.amt[i] > 0 && Math.random() < s / 250) {
    invAdd(p.inv, R.item, 1); this.deplete(i, 1); p.invDirty = true;
    this.send(p.id, { t: 'msg', text: `A keen eye: an extra ${IT[R.item].n}.` });
  }
};

// --------------------------------------------------------------- mining ---
// Holding the mouse always works. Striking the glint is optional: each crit
// in a row on the same rock builds a vein streak (more ore, better geodes,
// faster learning). A plain strike breaks the streak (one is forgiven at 80).
P.mineDone = function (p, i, R, crit) {
  const s = this.sk(p, 'mining'), L = skL(s), [x, y] = tileXY(i), dif = MINE_DIF[R.id] || 30;
  const st = p.streak && p.streak.i === i ? p.streak : (p.streak = { i, n: 0, grace: s >= 80 ? 1 : 0 });
  let extra = 0, bonusItem = '';
  if (crit && this.time - (p.lastCrit || 0) > 0.6) {
    p.lastCrit = this.time;
    st.n++;
    const bonus = Math.min(this.amt[i], 1 + (L >= 7 ? 1 : 0) + Math.floor(st.n / 3));
    if (bonus > 0) { invAdd(p.inv, R.item, bonus); this.deplete(i, bonus); }
    if (Math.random() < 0.07 * (L >= 5 ? 2 : 1) * (1 + st.n * 0.15)) { invAdd(p.inv, 'geode', 1); bonusItem = 'geode'; }
    if (L >= 10 && Math.random() < 0.03 + st.n * 0.01) { invAdd(p.inv, 'shard', 1); bonusItem = 'shard'; }
    this.ev(['crit', p.id, r100(x), r100(y), ITEM_IDX[R.item], bonus + 1, bonusItem ? ITEM_IDX[bonusItem] : -1, st.n]);
    this.skillUp(p, 'mining', dif, 1.6 + 0.15 * Math.min(st.n, 6));
  } else {
    if (st.n > 0) { if (st.grace > 0) st.grace--; else { if (st.n >= 3) this.send(p.id, { t: 'streak', n: 0, lost: st.n }); st.n = 0; } }
    this.skillUp(p, 'mining', dif);
  }
  // skill: a chance at an extra ore with every strike
  if (s >= 10 && Math.random() < s / 300) { invAdd(p.inv, R.item, 1); extra++; }
  // rich veins: the rock opens into a seam of extra ore for the next few strikes
  if (p.rich && p.rich.i === i && p.rich.n > 0) { p.rich.n--; invAdd(p.inv, R.item, 1); extra++; }
  else if (s >= 50 && this.res[i] && Math.random() < 0.025 + s / 3000) {
    p.rich = { i, n: 5 }; this.amt[i] += 4 + (Math.random() * 4 | 0);
    if (this.discover) this.discover(p, 'geology', 'rich');
    this.ev(['rich', p.id, r100(x), r100(y), ITEM_IDX[R.item]]);
    this.send(p.id, { t: 'msg', text: `You struck a rich vein of ${IT[R.item].n}!` });
    this.skillUp(p, 'mining', dif + 15, 2);
  }
  if (extra) p.invDirty = true;
};

// ---------------------------------------------------- salvage quick-search ---
// Safe: no collapse. But it only turns up about half the pile, rarely the
// rare parts. Radio Parts promised by the wreck still turn up at the end.
P.salvQuick = function (p, i) {
  for (const o of this.players.values()) if (o.salv && o.salv.i === i) return this.send(p.id, { t: 'msg', text: `${o.name} is searching this wreck carefully.` });
  const kind = this.salv[i] || 'debris', K = SALV_KINDS[kind], s = this.sk(p, 'salvage');
  this.salvQ = this.salvQ || {};
  const q = this.salvQ[i] || (this.salvQ[i] = { left: Math.ceil(K.size * 0.5) + (s >= 50 ? 1 : 0), g: !!K.guaranteed });
  let item = pick(K.loot);
  if (SALV_RARE.has(item) && Math.random() < 0.6) item = pick(K.loot);
  if (SALV_RARE.has(item) && Math.random() < 0.5) item = 'scrap';
  const n = cnt(item);
  invAdd(p.inv, item, n); p.invDirty = true; this.stat('salv:' + item, n);
  const [x, y] = tileXY(i);
  this.ev(['salvP', p.id, r100(x), r100(y), SALV_RARE.has(item) ? 1 : 0]);
  this.send(p.id, { t: 'gain', item, n });
  this.skillUp(p, 'salvage', K.dif, 0.7);
  if (--q.left > 0) return;
  if (q.g) { invAdd(p.inv, K.guaranteed, 1); this.stat('salv:' + K.guaranteed); this.send(p.id, { t: 'gain', item: K.guaranteed, n: 1 }); if (K.guaranteed === 'radio_part') this.toast(`${p.name} salvaged a Radio Part! (${this.stats['salv:radio_part'] || 0}/4 for the Radio Mast)`, 'good'); }
  delete this.salvQ[i];
  this.res[i] = 0; this.amt[i] = 0; delete this.salv[i];
  this.ev(['tile', i, 0, 0]);
  if ((p.tipQ = (p.tipQ || 0) + 1) <= 2) this.send(p.id, { t: 'msg', text: `You picked the ${K.n} clean. A careful search (E) would have found more.` });
};

// ------------------------------------------------------------ scavenging ---
P.scavKind = function (i) { const R = RES[this.res[i]]; return R && R.scav; };
P.scavQuick = function (p, i) {
  if (this.scavLock(p, i)) return;
  const kind = this.scavKind(i), K = SCAV_KINDS[kind], s = this.sk(p, 'scavenging');
  const n = Math.max(1, Math.ceil(K.finds * 0.5));
  const got = {};
  for (let k = 0; k < n; k++) {
    let item = pick(K.loot);
    if (SCAV_RARE.has(item) && Math.random() < (s >= 100 ? 0.25 : 0.55)) item = pick(K.loot);
    invAdd(got, item, cnt(item));
  }
  for (const it in got) { invAdd(p.inv, it, got[it]); this.send(p.id, { t: 'gain', item: it, n: got[it] }); }
  p.invDirty = true;
  this.skillUp(p, 'scavenging', K.dif, 0.8);
  this.stat('scav'); this.stat('scav:' + kind);
  const [x, y] = tileXY(i);
  this.ev(['scavD', p.id, r100(x), r100(y), 0]);
  this.clearTile(i);
};
P.clearTile = function (i) { this.res[i] = 0; this.amt[i] = 0; this.ev(['tile', i, 0, 0]); };
P.scavLock = function (p, i) {
  for (const o of this.players.values()) if (o !== p && o.scav && o.scav.i === i) { this.send(p.id, { t: 'msg', text: `${o.name} is already searching here.` }); return true; }
  return false;
};
// Careful search: a 4×4 grid of leaf litter, rotten wood or old canvas.
// Each dig turns over one cell: a find, a hazard, or a number telling you
// how many finds are hidden in the cells around it.
const GW = 4, GN = GW * GW;
const around = k => { const out = [], x = k % GW, y = k / GW | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < GW && yy < GW) out.push(yy * GW + xx); } return out; };
Object.assign(P, {
  on_scav_open(p, m) {
    const x = m.x | 0, y = m.y | 0; if (!inb(x, y)) return;
    const i = y * W + x, kind = this.scavKind(i);
    if (!kind || p.dead > 0 || !this.near(p, x + 0.5, y + 0.5, 4) || this.scavLock(p, i)) return;
    if (p.scav) this.scavEnd(p);
    if (p.salv) this.salvEnd(p, false);
    const K = SCAV_KINDS[kind], s = this.sk(p, 'scavenging');
    const cells = new Array(GN).fill(null), order = [...Array(GN).keys()].sort(() => Math.random() - 0.5);
    const finds = K.finds + 1 + (s >= 50 ? 1 : 0);
    let o = 0;
    for (let k = 0; k < finds; k++) {
      let item = pick(K.loot);
      if (SCAV_RARE.has(item) && s < 100 && Math.random() < 0.2) item = pick(K.loot);
      cells[order[o++]] = { item, n: cnt(item) };
    }
    for (let k = 0; k < K.hz; k++) cells[order[o++]] = 'hz';
    const digs = 5 + (s >= 20 ? 1 : 0) + (s >= 80 ? 1 : 0);
    const hint = s >= 30 ? order.slice(0, finds).find(k => cells[k] && SCAV_RARE.has(cells[k].item)) ?? order[0] : -1;
    p.scav = { i, kind, cells, open: new Array(GN).fill(0), digs, haul: {}, found: 0, finds, hint, buzz: s >= 60 };
    this.scavSend(p);
  },
  scavView(p) {
    const S = p.scav;
    return S.cells.map((c, k) => {
      if (!S.open[k]) return S.buzz && c === 'hz' ? -3 : k === S.hint ? -2 : -1;
      if (c === 'hz') return 'hz';
      if (c) return [ITEM_IDX[c.item], c.n, SCAV_RARE.has(c.item) ? 1 : 0];
      return around(k).filter(j => S.cells[j] && S.cells[j] !== 'hz').length;
    });
  },
  scavSend(p, extra) {
    const S = p.scav; if (!S) return;
    this.send(p.id, Object.assign({ t: 'scav', kind: S.kind, grid: this.scavView(p), digs: S.digs, haul: S.haul, found: S.found, finds: S.finds }, extra || {}));
  },
  on_scav_dig(p, m) {
    const S = p.scav; if (!S || S.digs <= 0) return;
    const k = clamp(m.k | 0, 0, GN - 1); if (S.open[k]) return;
    S.open[k] = 1; S.digs--;
    const c = S.cells[k], K = SCAV_KINDS[S.kind], [x, y] = tileXY(S.i);
    if (c === 'hz') {
      this.hurtPlayer(p, 6 + K.hz * 4);
      this.ev(['scavH', p.id, r100(x), r100(y)]);
      this.send(p.id, { t: 'msg', text: `You disturbed ${K.hzN}! You grab what you found and back off.` });
      this.skillUp(p, 'scavenging', K.dif, 0.5);
      this.scavSend(p, { hz: 1 });
      return this.scavEnd(p);
    }
    if (c) {
      invAdd(S.haul, c.item, c.n); S.found++;
      this.skillUp(p, 'scavenging', K.dif, SCAV_RARE.has(c.item) ? 2.5 : 1.5);
      this.ev(['scavF', p.id, r100(x), r100(y), SCAV_RARE.has(c.item) ? 1 : 0]);
    }
    if (S.digs <= 0 || S.found >= S.finds) { this.scavSend(p, { done: 1 }); return this.scavEnd(p, S.found >= S.finds); }
    this.scavSend(p);
  },
  on_scav_take(p) { if (p.scav) this.scavEnd(p); },
  scavEnd(p, all) {
    const S = p.scav; if (!S) return;
    p.scav = null;
    for (const it in S.haul) invAdd(p.inv, it, S.haul[it]);
    p.invDirty = true;
    if (all) { if (this.bump) this.bump('scavAll'); this.skillUp(p, 'scavenging', SCAV_KINDS[S.kind].dif + 10, 2.5); this.send(p.id, { t: 'msg', text: 'You found everything hidden here!' }); }
    if (S.haul.radio_part) this.toast(`${p.name} found a Radio Part in a ${SCAV_KINDS[S.kind].n}!`, 'good');
    this.stat('scav'); this.stat('scav:' + S.kind);
    if (this.discover && (S.kind === 'den' || S.kind === 'cache')) this.discover(p, 'finds', S.kind);
    this.clearTile(S.i);
    this.send(p.id, { t: 'scavEnd', haul: S.haul, all: all ? 1 : 0 });
  },
});

// ---------------------------------------------------- world: scav spots ---
Object.assign(P, {
  growScav(initial) {
    const have = {};
    if (!initial) for (let i = 0; i < N; i++) { const k = this.scavKind(i); if (k) have[k] = (have[k] || 0) + 1; }
    const cx = W / 2, cy = W / 2;
    for (const kind in SCAV_TARGET) {
      const want = SCAV_TARGET[kind] * (this.scavMul ? this.scavMul(kind) : 1) - (have[kind] || 0);
      const n = initial ? want : Math.min(1, want);
      for (let made = 0, tries = 0; made < n && tries < 4000; tries++) {
        const i = (Math.random() * N) | 0;
        if (!this.freeTile(i, true)) continue;
        const x = i % W, y = i / W | 0, d = dist(x, y, cx, cy);
        let trees = 0; for (const [dx, dy] of N8) if (inb(x + dx, y + dy) && this.res[(y + dy) * W + x + dx] === TREE) trees++;
        if (kind === 'log' && trees < 2) continue;
        if (kind === 'brush' && trees < 1 && Math.random() < 0.7) continue;
        if ((kind === 'den' || kind === 'cache') && d < 22) continue;
        if (kind === 'den' && trees < 1) continue;
        this.res[i] = SCAV_CODES[kind]; this.amt[i] = 1; made++;
        if (!initial) this.ev(['tile', i, SCAV_CODES[kind], 1]);
      }
    }
  },
});
wrap('newWorld', function (orig, seed) { orig.call(this, seed); this.salvQ = {}; this.growScav(true); });
wrap('load', function (orig, s) {
  const r = orig.call(this, s);
  this.salvQ = {};
  let any = false; for (let i = 0; i < N && !any; i++) if (this.scavKind(i)) any = true;
  if (!any) this.growScav(true);
  return r;
});
wrap('tickAmbient', function (orig, dt) {
  orig.call(this, dt);
  this.tm.scav = (this.tm.scav || 0) - dt;
  if (this.tm.scav <= 0) { this.tm.scav = 7; this.growScav(false); }
});
wrap('tickPlayers', function (orig, dt) {
  orig.call(this, dt);
  for (const p of this.players.values()) if (p.scav && !this.near(p, (p.scav.i % W) + 0.5, (p.scav.i / W | 0) + 0.5, 5)) this.scavEnd(p);
});
wrap('removePlayer', function (orig, pid) { const p = this.players.get(pid); if (p && p.scav) this.scavEnd(p); return orig.call(this, pid); });
})();
