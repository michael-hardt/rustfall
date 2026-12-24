// ============================================================================
// Host simulation: places worth the trip.
//   · new expedition sites (Raider Camp, Ranger Station, Hot Springs, Sinkhole)
//   · the Deep Hollow: a walled cave valley in a corner of the map, reached by
//     the Sinkhole rope; rooms wake when you walk in, refill after a while
//   · bosses (Old Scar, the Warlord) with telegraphed slams, charges, fire
//   · personal loot for everyone who was there
// ============================================================================
(() => {
const P = Sim.prototype;
const wrap = (name, fn) => { const orig = P[name]; P[name] = function (...a) { return fn.call(this, orig, ...a); }; };
const QW = [[2, 50], [3, 32], [4, 18]];                    // boss gear quality: fine / superior / masterwork
const rollW = list => { let t = 0; for (const x of list) t += x[x.length - 1]; let r = Math.random() * t; for (const x of list) { r -= x[x.length - 1]; if (r <= 0) return x; } return list[0]; };

Object.assign(P, {
  // ------------------------------------------------------------- setup ---
  setupWorld() {
    if (!this.life) return;
    if (!this.life.hollow) this.carveHollow();
    this.placeExtraPois();
    this.hollowDirty = true;
  },
  inHollow(x, y) { const H = this.life && this.life.hollow; return !!H && x >= H.ox && y >= H.oy && x < H.ox + HOLLOW.size && y < H.oy + HOLLOW.size; },
  hw(H, lx, ly) { return [H.ox + lx + 0.5, H.oy + ly + 0.5]; },
  carveHollow() {
    const S = HOLLOW.size, corners = [[3, 3], [W - 3 - S, 3], [3, W - 3 - S], [W - 3 - S, W - 3 - S]];
    const start = (this.seed || 1) % 4;
    let pick = null;
    for (let k = 0; k < 4 && !pick; k++) {
      const [ox, oy] = corners[(start + k) % 4];
      let used = false;
      for (const b of this.buildings.values()) if (b.type !== 'pod' && b.x >= ox - 1 && b.y >= oy - 1 && b.x < ox + S + 1 && b.y < oy + S + 1) { used = true; break; }
      if (this.life.pois.some(o => o.x >= ox - 3 && o.y >= oy - 3 && o.x < ox + S + 3 && o.y < oy + S + 3)) used = true;
      if (!used) pick = [ox, oy];
    }
    if (!pick) { this.life.hollow = { none: true }; return; }
    const [ox, oy] = pick, H = { ox, oy, rooms: HOLLOW.rooms.map(() => ({ cleared: false, active: false, foes: [], resetAt: 0, emptyT: 0 })) };
    this.life.hollow = H;
    for (let ly = 0; ly < S; ly++) for (let lx = 0; lx < S; lx++) { const i = (oy + ly) * W + ox + lx; this.terrain[i] = TER.CLIFF; this.res[i] = 0; this.amt[i] = 0; }
    const floor = (lx, ly) => { if (lx < 2 || ly < 2 || lx >= S - 2 || ly >= S - 2) return; const i = (oy + ly) * W + ox + lx; this.terrain[i] = TER.SAND; };
    for (const R of HOLLOW.rooms) for (let ly = 0; ly < S; ly++) for (let lx = 0; lx < S; lx++) {
      const dx = (lx + 0.5 - R.c[0]) / R.h[0], dy = (ly + 0.5 - R.c[1]) / R.h[1], wob = (hash2(lx, ly, ox) - 0.5) * 0.25;
      if (dx * dx + dy * dy < 1 + wob) floor(lx, ly);
    }
    const hw = HOLLOW.hallW;
    for (const [a, b] of HOLLOW.halls) {
      const A = HOLLOW.rooms[a].c, B = HOLLOW.rooms[b].c;
      for (let x = Math.min(A[0], B[0]); x <= Math.max(A[0], B[0]); x += 0.5) for (let o = -hw; o <= hw; o += 0.5) floor(Math.floor(x), Math.floor(A[1] + o));
      for (let y = Math.min(A[1], B[1]); y <= Math.max(A[1], B[1]); y += 0.5) for (let o = -hw; o <= hw; o += 0.5) floor(Math.floor(B[0] + o), Math.floor(y));
    }
    this.stockHollow();
  },
  // ore veins and caches along the room walls
  stockHollow() {
    const H = this.life.hollow; if (!H || H.none) return;
    HOLLOW.rooms.forEach(R => {
      const tiles = [];
      for (let ly = Math.floor(R.c[1] - R.h[1]); ly <= R.c[1] + R.h[1]; ly++) for (let lx = Math.floor(R.c[0] - R.h[0]); lx <= R.c[0] + R.h[0]; lx++) {
        const i = (H.oy + ly) * W + H.ox + lx; if (this.terrain[i] !== TER.SAND || this.res[i]) continue;
        const nearWall = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => this.terrain[i + dy * W + dx] === TER.CLIFF);
        if (nearWall) tiles.push(i);
      }
      const take = () => tiles.length ? tiles.splice(Math.random() * tiles.length | 0, 1)[0] : -1;
      for (const [id, n] of R.ore || []) for (let k = 0; k < n; k++) { const i = take(); if (i >= 0 && RCODE[id]) { this.res[i] = RCODE[id]; this.amt[i] = 260; this.ev(['tile', i, this.res[i], this.amt[i]]); if (Math.random() < 0.3 && this.pocketSet) this.pocketSet.add(i); } }
      for (let k = 0; k < (R.cache || 0); k++) { const i = take(); if (i >= 0) { this.res[i] = RCODE.cache; this.amt[i] = 1; this.ev(['tile', i, this.res[i], 1]); } }
    });
  },
  placeExtraPois() {
    const L = this.life;
    for (const k in POIS) {
      if (L.pois.some(o => o.k === k)) continue;
      const D = POIS[k];
      let spot = null;
      for (let t = 0; t < 400 && !spot; t++) {
        const a = Math.random() * TAU, d = D.r[0] + Math.random() * (D.r[1] - D.r[0]);
        const x = Math.floor(W / 2 + Math.cos(a) * d), y = Math.floor(W / 2 + Math.sin(a) * d);
        if (x < 8 || y < 8 || x >= W - 8 || y >= W - 8 || this.inHollow(x, y) || this.inHollow(x + 2, y + 2) || this.inHollow(x - 2, y - 2)) continue;
        if (!this.freeTile(y * W + x)) continue;
        if (L.pois.some(o => dist(o.x, o.y, x, y) < 24)) continue;
        let nearB = false; for (const b of this.buildings.values()) if (dist(b.x, b.y, x, y) < 8) { nearB = true; break; }
        if (!nearB) spot = [x, y];
      }
      if (!spot) continue;
      L.pois.push({ k, x: spot[0] + 0.5, y: spot[1] + 0.5, found: false, known: false, cleared: false, guards: [] });
    }
    // dress the new kinds once, whoever placed them: a clearing, caches, herbs
    for (const o of L.pois) {
      if (o.dressed || !['raiders', 'ranger', 'springs', 'sinkhole'].includes(o.k)) continue;
      o.dressed = true;
      const k = o.k, x = Math.floor(o.x), y = Math.floor(o.y);
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { if (dx * dx + dy * dy > 18) continue; const i = (y + dy) * W + x + dx; if (this.res[i] && !RES[this.res[i]].salv) { this.res[i] = 0; this.amt[i] = 0; this.ev(['tile', i, 0, 0]); } if (this.terrain[i] >= TER.WATER) this.terrain[i] = TER.GRASS; }
      if (k === 'raiders') for (let j = 0; j < 2; j++) { const i = this.findFree(x, y, 3, 6); if (i >= 0) { this.res[i] = RCODE.cache; this.amt[i] = 1; this.ev(['tile', i, this.res[i], 1]); } }
      if (k === 'springs') for (let j = 0; j < 8; j++) { const i = this.findFree(x, y, 3, 6); if (i >= 0 && RCODE[j % 3 ? 'herb' : 'mushroom']) { this.res[i] = RCODE[j % 3 ? 'herb' : 'mushroom']; this.amt[i] = 3; this.ev(['tile', i, this.res[i], 3]); } }
    }
    this.poiDirty = true;
  },
  // ------------------------------------------------------------ bosses ---
  spawnBoss(type, x, y, leash) {
    const near = [...this.players.values()].filter(p => p.dead <= 0 && dist(p.x, p.y, x, y) < 45).length || 1;
    const hp = EN[type].hp * (1 + BOSS_HP_PER_PLAYER * (near - 1));
    const e = this.spawnEnemy(type, x, y, { boss: true, hp, max: hp, leash, bt: { slam: this.time + 4, charge: this.time + 8, molo: this.time + 3, adds: 0 } });
    e.hp = hp; e.max = hp;
    this.toast(`⚠ ${EN[type].n} rises! (watch for its big attacks: step out of the red, or dodge-roll with Space)`, 'big');
    this.ev(['bossUp', e.id, EN_IDX[type]]);
    return e;
  },
  bossAdds(e, type, n) {
    for (let k = 0; k < n; k++) for (let t = 0; t < 16; t++) { const a = Math.random() * TAU, d = 1.2 + Math.random() * 2.5; const x = e.x + Math.cos(a) * d, y = e.y + Math.sin(a) * d; if (!this.enemyCanStand(x, y)) continue; const m = this.spawnEnemy(type, x, y, { leash: e.leash, add: e.id }); (e.adds = e.adds || []).push(m.id); break; }
    this.ev(['bossCall', e.id]);
  },
  bossTick(e, dt) {
    const D = EN[e.type], B = e.bt, f = e.hp / e.max, en = f < 0.5;
    if (en && !e.enraged) { e.enraged = true; this.ev(['bossRage', e.id]); this.toast(`${D.n} is enraged!`, 'bad'); }
    const thr = [0.66, 0.33];
    if (B.adds < thr.length && f < thr[B.adds]) { B.adds++; this.bossAdds(e, e.type === 'scar' ? 'crawler' : 'spitter', 1 + Math.min(3, this.players.size)); }
    const foes = [...this.players.values()].filter(p => p.dead <= 0 && dist(p.x, p.y, e.x, e.y) < 14 && (!e.leash || dist(p.x, p.y, e.leash.x, e.leash.y) < e.leash.r + 3));
    // an action in progress: the boss is committed and can't chase
    if (e.act) {
      const A = e.act; e.stun = Math.max(e.stun || 0, 0.06);
      if (A.k === 'slam' && this.time >= A.t) {
        this.ev(['bslamHit', r100(A.x), r100(A.y), r100(SLAM.r)]);
        for (const p of this.players.values()) if (p.dead <= 0 && dist(p.x, p.y, A.x, A.y) < SLAM.r) this.hurtPlayer(p, SLAM.dmg * (en ? 1.15 : 1), 'boss');
        e.act = null;
      } else if (A.k === 'charge') {
        if (this.time >= A.t) {
          const sp = CHARGE.speed * dt, nx = e.x + Math.cos(A.a) * sp, ny = e.y + Math.sin(A.a) * sp;
          if (this.enemyCanStand(nx, ny)) { e.x = nx; e.y = ny; } else A.end = 0;
          for (const p of this.players.values()) if (p.dead <= 0 && !A.hit.includes(p.id) && dist(p.x, p.y, e.x, e.y) < D.r + 0.55) { A.hit.push(p.id); this.hurtPlayer(p, CHARGE.dmg, 'boss'); if (!(p.iframe > this.time)) { p.x += Math.cos(A.a) * 1.5; p.y += Math.sin(A.a) * 1.5; this.send(p.id, { t: 'tp', x: p.x, y: p.y }); } }
          if (this.time >= A.end) e.act = null;
        }
      } else if (A.k === 'molo' && this.time >= A.t) {
        this.fires = this.fires || [];
        this.fires.push({ x: A.x, y: A.y, r: MOLOTOV.r, until: this.time + MOLOTOV.burn });
        this.ev(['bfire', r100(A.x), r100(A.y), r100(MOLOTOV.r), Math.round(MOLOTOV.burn * 10)]);
        e.act = null;
      }
      return;
    }
    if (!foes.length) return;
    const tgt = foes.sort((a, b) => dist(a.x, a.y, e.x, e.y) - dist(b.x, b.y, e.x, e.y))[0], td = dist(tgt.x, tgt.y, e.x, e.y);
    if (e.type === 'scar') {
      if (this.time >= B.slam && td < SLAM.r + 0.5) {
        B.slam = this.time + SLAM.every[en ? 1 : 0];
        e.act = { k: 'slam', t: this.time + SLAM.warn * (en ? 0.85 : 1), x: e.x, y: e.y };
        this.ev(['bslam', r100(e.x), r100(e.y), r100(SLAM.r), Math.round(SLAM.warn * (en ? 0.85 : 1) * 100)]);
      } else if (this.time >= B.charge && td > 3 && td < 11) {
        B.charge = this.time + CHARGE.every * (en ? 0.7 : 1);
        const a = Math.atan2(tgt.y - e.y, tgt.x - e.x); e.a = a;
        e.act = { k: 'charge', t: this.time + CHARGE.warn, end: this.time + CHARGE.warn + CHARGE.time, a, hit: [] };
        this.ev(['bcharge', e.id, r100(a), r100(CHARGE.speed * CHARGE.time), Math.round(CHARGE.warn * 100)]);
      }
    } else if (e.type === 'warlord') {
      if (this.time >= B.molo && td < 9) {
        B.molo = this.time + MOLOTOV.every[en ? 1 : 0];
        const lead = 0.6, tx = tgt.x + (tgt.vx || 0) * lead, ty = tgt.y + (tgt.vy || 0) * lead;
        e.act = { k: 'molo', t: this.time + MOLOTOV.warn, x: tx, y: ty }; e.a = Math.atan2(ty - e.y, tx - e.x);
        this.ev(['bmolo', e.id, r100(tx), r100(ty), r100(MOLOTOV.r), Math.round(MOLOTOV.warn * 100)]);
      }
    }
  },
  bossDown(e, by) {
    const L = BOSS_LOOT[e.type], who = [...this.players.values()].filter(p => dist(p.x, p.y, e.x, e.y) < 35);
    for (const p of who) {
      const got = [];
      const add = (k, n) => { if (!IT[k]) return; invAdd(p.inv, k, n); got.push([k, n]); this.send(p.id, { t: 'gain', item: k, n }); };
      const base = L.gear[Math.random() * L.gear.length | 0], q = rollW(QW)[0], k = qKey(base, q);
      add(IT[k] ? k : base, 1);
      if (p.sig && IT[k] && q >= 3) p.sig[k] = EN[e.type].n;
      const gems = Object.keys(GEMS); for (let g = 0; g < L.gems; g++) add(gems[Math.random() * gems.length | 0], 1);
      for (const [x, n] of L.extra) add(x, n);
      p.invDirty = true; p.charDirty = true;
      p.deeds = p.deeds || {}; p.deeds.bosses = (p.deeds.bosses || 0) + 1; p.deeds['boss_' + e.type] = 1; if (this.checkTitles) this.checkTitles(p);
      this.skillUp(p, 'melee', 90, 3); this.skillUp(p, 'defense', 80, 2);
      this.send(p.id, { t: 'msg', text: `🏆 Spoils of ${EN[e.type].n}: ${got.map(([x, n]) => (n > 1 ? n + ' ' : '') + IT[x].n).join(', ')}.` });
    }
    this.toast(`🏆 ${EN[e.type].n} has fallen! ${who.map(p => p.name).join(', ')} share the spoils.`, 'good');
    this.ev(['bossDown', r100(e.x), r100(e.y), EN_IDX[e.type]]);
    for (const id of e.adds || []) { const m = this.enemies.get(id); if (m) { this.enemies.delete(id); this.ev(['die', EN_IDX[m.type], r100(m.x), r100(m.y)]); } }
  },
  giveLoot(p, L, why) {
    const got = [];
    for (let r = 0; r < L.rolls; r++) { const [k, n] = rollW(L.table); if (!IT[k]) continue; const m = Math.max(1, Math.round(n * (0.7 + Math.random() * 0.6))); invAdd(p.inv, k, m); got.push((m > 1 ? m + ' ' : '') + IT[k].n); this.send(p.id, { t: 'gain', item: k, n: m }); }
    p.invDirty = true;
    if (got.length) this.send(p.id, { t: 'msg', text: `${why}: ${got.join(', ')}.` });
  },
});

// --------------------------------------------------------- lifecycle ---
wrap('newWorld', function (orig, seed) { const r = orig.call(this, seed); this.fires = []; this.setupWorld(); return r; });
wrap('load', function (orig, str) { const r = orig.call(this, str); this.fires = []; this.setupWorld(); return r; });
wrap('restart', function (orig) { const r = orig.call(this); this.fires = []; if (this.life && !this.life.hollow) this.setupWorld(); return r; });
// late nights keep growing, but more gently after the sixth: a small group can't hold back fifty wolves
wrap('spawnWave', function (orig, n, scale) { return orig.call(this, n <= 6 ? n : 6 + (n - 6) * 0.6, scale); });
// nothing random lands in the Hollow: no sites, animals or night waves
wrap('freeTile', function (orig, i, forage) { if (this.inHollow(i % W, i / W | 0)) return false; return orig.call(this, i, forage); });
wrap('spawnPoint', function (orig) { for (let k = 0; k < 12; k++) { const pt = orig.call(this); if (!pt || !this.inHollow(pt[0] | 0, pt[1] | 0)) return pt; } return orig.call(this); });
// expedition sites: bosses and guards stay home
wrap('findPoi', function (orig, p) {
  const before = new Set(this.life.pois.filter(o => o.found).map(o => o.k));
  const r = orig.call(this, p);
  for (const o of this.life.pois) {
    if (!o.found || before.has(o.k)) continue;
    const D = POIS[o.k];
    for (const id of o.guards) { const e = this.enemies.get(id); if (e && !e.leash) e.leash = { x: o.x, y: o.y, r: 9 }; }
    if (D.boss) { const a = Math.random() * TAU, e = this.spawnBoss(D.boss, o.x + Math.cos(a) * 2, o.y + Math.sin(a) * 2, { x: o.x, y: o.y, r: 11 }); o.guards.push(e.id); o.cleared = false; o.bossId = e.id; }
  }
  return r;
});
// leashed enemies only chase inside their patch, and wander home when you leave
wrap('pickTarget', function (orig, e, alive, hostile) {
  if (!e.leash) return orig.call(this, e, alive, hostile);
  let best = null, bd = 1e9;
  for (const p of alive) { if (dist(p.x, p.y, e.leash.x, e.leash.y) > e.leash.r + 2) continue; const d = dist(p.x, p.y, e.x, e.y); if (d < bd) { bd = d; best = p; } }
  if (!best) return [null, Infinity, false];
  return [best, bd, e.boss || bd < e.leash.r];
});
wrap('followFlow', function (orig, e, D, dt) {
  if (!e.leash) return orig.call(this, e, D, dt);
  const L = e.leash;
  const d = dist(e.x, e.y, L.x, L.y);
  if (d > 1.2) {
    const x0 = e.x, y0 = e.y; this.moveToward(e, L.x, L.y, D.speed, dt, true);
    // stuck on a rock or a tent on the way home: after a few seconds out of sight, just go home
    e.homeStuck = dist(x0, y0, e.x, e.y) < D.speed * dt * 0.3 ? (e.homeStuck || 0) + dt : 0;
    if (e.homeStuck > 3 && ![...this.players.values()].some(p => dist(p.x, p.y, e.x, e.y) < 14)) { e.x = L.x + (Math.random() - 0.5); e.y = L.y + (Math.random() - 0.5); e.homeStuck = 0; }
  }
  else if (e.boss && e.hp < e.max) e.hp = Math.min(e.max, e.hp + e.max * 0.08 * dt);   // bosses heal when you run
});
wrap('chase', function (orig, e, D, pl, pd, dt) {
  if (e.enraged) D = Object.assign({}, D, { speed: D.speed * 1.3, rate: D.rate * 0.8 });
  return orig.call(this, e, D, pl, pd, dt);
});
wrap('hurtEnemy', function (orig, e, dmg, by, src) {
  const was = this.enemies.has(e.id);
  const r = orig.call(this, e, dmg, by, src);
  if (was && e.boss && !this.enemies.has(e.id)) this.bossDown(e, by);
  return r;
});
wrap('tickEnemies', function (orig, dt) {
  for (const e of this.enemies.values()) if (e.boss) this.bossTick(e, dt);
  orig.call(this, dt);
  // fire zones
  if (this.fires && this.fires.length) {
    this.fires = this.fires.filter(f => f.until > this.time);
    for (const f of this.fires) for (const p of this.players.values()) if (p.dead <= 0 && dist(p.x, p.y, f.x, f.y) < f.r) { p.burnT = (p.burnT || 0) + dt; if (p.burnT >= 0.5) { p.burnT = 0; this.hurtPlayer(p, MOLOTOV.dps * 0.5, 'fire'); } }
  }
});

// ----------------------------------------------------------- per tick ---
wrap('tickPlayers', function (orig, dt) {
  const L = this.life, H = L && L.hollow;
  for (const p of this.players.values()) p.poiWarm = 0;
  if (L) for (const o of L.pois) {
    const D = POIS[o.k];
    if (D.warm) for (const p of this.players.values()) if (p.dead <= 0 && dist(p.x, p.y, o.x, o.y) < 3.4) {
      p.poiWarm = D.warm; p.wet = Math.max(0, (p.wet || 0) - 25 * dt);
      if (p.hp < p.maxhp) p.hp = Math.min(p.maxhp, p.hp + D.heal * dt);
      if (!p.springMsg || this.time - p.springMsg > 120) { p.springMsg = this.time; this.send(p.id, { t: 'msg', text: '♨ The hot springs soak the cold out of you: warming, drying and healing fast.' }); }
    }
  }
  orig.call(this, dt);
  if (!L) return;
  this.worldT = (this.worldT || 0) - dt; if (this.worldT > 0) return; this.worldT = 0.25;
  const step = 0.25;
  for (const p of this.players.values()) {
    if (p.dead > 0) { p.ropeT = 0; continue; }
    // the rope: down at the Sinkhole, up at the Hollow's entry
    const sink = L.pois.find(o => o.k === 'sinkhole');
    let rope = null;
    if (sink && H && !H.none && dist(p.x, p.y, sink.x, sink.y) < 1.1) rope = 'down';
    if (H && !H.none) { const [ex, ey] = this.hw(H, ...HOLLOW.rooms[0].c); if (dist(p.x, p.y, ex, ey) < 1.1) rope = 'up'; }
    if (rope && !(p.ropeCd > this.time)) {
      if (!p.ropeT) this.send(p.id, { t: 'msg', text: rope === 'down' ? '🪢 Climbing down into the Deep Hollow… (step off the rope to stay)' : '🪢 Climbing back up the rope…' });
      p.ropeT = (p.ropeT || 0) + step;
      if (p.ropeT >= 1.5) {
        p.ropeT = 0; p.ropeCd = this.time + 4;
        let tx, ty;
        if (rope === 'down') { const [ex, ey] = this.hw(H, ...HOLLOW.rooms[0].c); tx = ex + 1.4; ty = ey; }
        else { tx = sink.x + 1.6; ty = sink.y + 0.4; }
        p.x = tx; p.y = ty; this.send(p.id, { t: 'tp', x: tx, y: ty }); this.ev(['rope', p.id, rope === 'down' ? 1 : 0]);
        const d = this.dogOf && this.dogOf(p); if (d) { d.x = tx - 0.8; d.y = ty; }
      }
    } else p.ropeT = 0;
    // Ranger Station: restocked locker, one share per person per drop
    for (const o of L.pois) {
      const D = POIS[o.k]; if (!D.restock || !o.found || dist(p.x, p.y, o.x, o.y) > 3) continue;
      o.claims = o.claims || {};
      const last = o.claims[p.name];
      if (last == null || this.time - last >= D.restock) { o.claims[p.name] = this.time; this.giveLoot(p, D.loot, `📦 ${D.n} supply locker`); this.ev(['poiLoot', r100(o.x), r100(o.y)]); }
      else if (!p.lockMsg || this.time - p.lockMsg > 60) { p.lockMsg = this.time; this.send(p.id, { t: 'msg', text: `The locker is empty. The next supply drop comes in about ${Math.ceil((D.restock - (this.time - last)) / 60)} min.` }); }
    }
  }
  // cleared sites pay out once to everyone near; boss camps come back later
  for (const o of L.pois) {
    const D = POIS[o.k];
    if (o.cleared && !o.lootGiven && D.loot && !D.restock) {
      o.lootGiven = true;
      for (const p of this.players.values()) if (dist(p.x, p.y, o.x, o.y) < 25) this.giveLoot(p, D.loot, `🎁 Spoils of the ${D.n}`);
    }
    if (D.boss && o.cleared) {
      o.backAt = o.backAt || this.time + HOLLOW.bossRespawn;
      if (this.time >= o.backAt && ![...this.players.values()].some(p => dist(p.x, p.y, o.x, o.y) < 30)) {
        o.backAt = 0; o.cleared = false; o.lootGiven = false; o.guards = [];
        for (const [type, n] of D.guard) for (let j = 0; j < n; j++) { const a = Math.random() * TAU; o.guards.push(this.spawnEnemy(type, o.x + Math.cos(a) * 4, o.y + Math.sin(a) * 4, { poi: o.k, leash: { x: o.x, y: o.y, r: 9 } }).id); }
        const e = this.spawnBoss(D.boss, o.x + 1.5, o.y, { x: o.x, y: o.y, r: 11 }); o.guards.push(e.id);
        this.poiDirty = true;
      }
    }
  }
  // the Hollow's rooms
  if (!H || H.none) return;
  const inside = [...this.players.values()].filter(p => p.dead <= 0 && this.inHollow(p.x | 0, p.y | 0));
  HOLLOW.rooms.forEach((R, ri) => {
    const st = H.rooms[ri]; if (!st) return;
    const [cx, cy] = this.hw(H, ...R.c), rad = Math.max(...R.h) + 0.5;
    const here = inside.filter(p => dist(p.x, p.y, cx, cy) < rad);
    if (!R.foes.length && !R.boss) return;
    if (!st.active && !st.cleared && here.length) {
      st.active = true; st.foes = [];
      const leash = { x: cx, y: cy, r: rad + 2 };
      const n = Math.max(1, inside.length);
      for (const [type, k] of R.foes) for (let j = 0; j < k + Math.floor((n - 1) * k / 2); j++) {
        for (let t = 0; t < 40; t++) { const a = Math.random() * TAU, d = Math.random() * (rad - 1); const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; if (this.enemyCanStand(x, y) && (t > 30 || dist(x, y, here[0].x, here[0].y) > 2.5)) { st.foes.push(this.spawnEnemy(type, x, y, { leash }).id); break; } }
      }
      if (R.boss) st.foes.push(this.spawnBoss(R.boss, cx + 1, cy - 1, leash).id);
      if (R.n && !R.boss) this.toast(`${R.n}: something stirs in the dark!`, 'bad');
    }
    if (st.active) {
      if (st.foes.every(id => !this.enemies.has(id))) {
        st.active = false; st.cleared = true; st.resetAt = this.time + (R.boss ? HOLLOW.bossRespawn : HOLLOW.reset);
        if (!R.boss) { this.toast(`${R.n} is clear.`, 'good'); for (const p of inside) this.giveLoot(p, { rolls: 2, table: [['geode', 1, 3], ['iron_ore', 6, 2], ['crystal', 2, 2], ['bone', 3, 2], ['hide', 2, 2], ['shard', 1, 1]] }, `⛏ ${R.n}`); }
      } else if (!inside.length) {
        st.emptyT = (st.emptyT || 0) + step;
        if (st.emptyT > 30) { for (const id of st.foes) this.enemies.delete(id); st.foes = []; st.active = false; st.emptyT = 0; }
      } else st.emptyT = 0;
    }
    if (st.cleared && this.time >= st.resetAt && !inside.length) { st.cleared = false; if (ri === HOLLOW.rooms.length - 1) this.stockHollow(); }
  });
});

// -------------------------------------------------------------- network ---
wrap('welcome', function (orig, pid) { const m = orig.call(this, pid); m.hollow = this.hollowView(); return m; });
P.hollowView = function () { const H = this.life && this.life.hollow; return H && !H.none ? { ox: H.ox, oy: H.oy } : null; };
wrap('flush', function (orig) {
  if (this.hollowDirty) { this.hollowDirty = false; const v = this.hollowView(); for (const p of this.players.values()) this.send(p.id, { t: 'hollow', h: v }); }
  this.bossT = (this.bossT || 0) - 1;
  if (this.bossT <= 0) {
    this.bossT = 4;
    const bosses = [...this.enemies.values()].filter(e => e.boss);
    for (const p of this.players.values()) {
      let b = null, bd = 32; for (const e of bosses) { const d = dist(e.x, e.y, p.x, p.y); if (d < bd) { bd = d; b = e; } }
      const sig = b ? `${b.id}|${Math.ceil(b.hp)}|${b.enraged ? 1 : 0}` : '';
      if (sig !== p.bossSig) { p.bossSig = sig; this.send(p.id, b ? { t: 'boss', id: b.id, k: b.type, hp: Math.ceil(b.hp), max: Math.ceil(b.max), en: b.enraged ? 1 : 0 } : { t: 'boss', id: 0 }); }
    }
  }
  return orig.call(this);
});
})();

// ============================================================================
// Crafting from nearby storage: the pod and chests within a few steps count
// as part of your pack when you craft. No more shuttling planks to the bench.
// ============================================================================
(() => {
const P = Sim.prototype;
const wrap = (name, fn) => { const orig = P[name]; P[name] = function (...a) { return fn.call(this, orig, ...a); }; };
const NEAR_STORE = 8;
P.nearStores = function (p) { const out = []; for (const b of this.buildings.values()) if ((b.type === 'chest' || b.type === 'pod') && b.store) { const [cx, cy] = bcenter(b); if (dist(cx, cy, p.x, p.y) <= NEAR_STORE) out.push(b); } return out; };
P.nearStoreView = function (p) { const inv = {}; for (const b of this.nearStores(p)) for (const k in b.store) if (b.store[k] > 0) inv[k] = (inv[k] || 0) + b.store[k]; return inv; };
wrap('on_craft', function (orig, p, m) {
  const r = RECIPES[m.recipe];
  if (!r || r.machine) return orig.call(this, p, m);
  const n = clamp(m.n | 0, 1, 50), stores = this.nearStores(p), base = {}, pulled = {};
  if (stores.length) for (const k in r.in) {
    if (IT[k] && IT[k].gear) continue;
    let short = r.in[k] * n - (p.inv[k] || 0);
    base[k] = p.inv[k] || 0;
    for (const b of stores) { if (short <= 0) break; const t = Math.min(short, b.store[k] || 0); if (t > 0) { invAdd(b.store, k, -t); invAdd(p.inv, k, t); short -= t; pulled[k] = (pulled[k] || 0) + t; (pulled.from = pulled.from || []).push([b, k, t]); } }
  }
  const res = orig.call(this, p, m);
  // whatever the craft didn't use goes back where it came from
  if (pulled.from) {
    for (const [b, k, t] of pulled.from.reverse()) { const spare = Math.min(t, (p.inv[k] || 0) - base[k]); if (spare > 0) { invAdd(p.inv, k, -spare); invAdd(b.store, k, spare); } }
    p.invDirty = true; p.storeDirty = true;
    const used = Object.keys(pulled).filter(k => k !== 'from');
    if (used.length && (p.inv[used[0]] || 0) <= base[used[0]]) this.send(p.id, { t: 'msg', text: `📦 Took ${used.map(k => IT[k].n).join(', ')} from nearby storage.` });
  }
  return res;
});
// keep each client's view of nearby storage fresh, so the craft menu can count it
wrap('flush', function (orig) {
  this.storeT = (this.storeT || 0) - 1;
  if (this.storeT <= 0) {
    this.storeT = 10;
    for (const p of this.players.values()) { const v = this.nearStoreView(p), sig = JSON.stringify(v); if (sig !== p.storeSig) { p.storeSig = sig; this.send(p.id, { t: 'nearst', inv: v }); } }
  }
  return orig.call(this);
});
})();
