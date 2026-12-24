// ============================================================================
// Host simulation: companion dogs.
//   Strays turn up in the wild from day 2. Feed one 3 times to befriend it.
//   Your dog follows you, and bond (0–100) grows from feeding, petting,
//   walking together, its finds and fighting beside you. Bond unlocks barking
//   at threats, sniffing out hidden finds (N), fetching, warmth, fighting and
//   tracking. A hurt dog limps home and recovers; it never dies. A hungry dog
//   still follows but won't work until it's fed.
// ============================================================================
(() => {
const P = Sim.prototype;
const wrap = (name, fn) => { const orig = P[name]; P[name] = function (...a) { return fn.call(this, orig, ...a); }; };
const wpick = list => { let t = 0; for (const [, w] of list) t += w; let r = Math.random() * t; for (const [k, w] of list) { r -= w; if (r <= 0) return k; } return list[0][0]; };
const DIRNAME = a => ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][Math.round(((a + TAU) % TAU) / (TAU / 8)) % 8];

// ----------------------------------------------------------- lifecycle ---
const initDogs = s => { s.dogs = new Map(); s.nextDog = 1; s.strayT = 60; };
wrap('newWorld', function (orig, seed) { orig.call(this, seed); initDogs(this); });
wrap('load', function (orig, s) { const r = orig.call(this, s); initDogs(this); return r; });
wrap('restart', function (orig) { orig.call(this); initDogs(this); for (const p of this.players.values()) p.dogSave = null; });
wrap('addPlayer', function (orig, pid, name, color, cls) {
  const p = orig.call(this, pid, name, color, cls), sv = this.saved[p.name];
  if (!this.dogs) initDogs(this);
  p.dogSave = sv && sv.dog ? Object.assign({}, sv.dog) : null;
  if (p.dogSave) this.spawnOwnDog(p);
  return p;
});
wrap('removePlayer', function (orig, pid) {
  const p = this.players.get(pid); if (p) { this.syncDogSave(p); const d = this.dogOf(p); if (d) this.dogs.delete(d.id); }
  return orig.call(this, pid);
});
wrap('savePlayer', function (orig, p) { orig.call(this, p); this.syncDogSave(p); if (this.saved[p.name]) this.saved[p.name].dog = p.dogSave; });

Object.assign(P, {
  dogOf(p) { return p && p.dog ? this.dogs.get(p.dog) : null; },
  syncDogSave(p) { const d = this.dogOf(p); if (d) p.dogSave = { breed: d.breed, name: d.name, bond: Math.round(d.bond * 100) / 100, fed: Math.max(0, Math.round(d.fed - this.time)), best: d.bestNight }; },
  spawnOwnDog(p) {
    const s = p.dogSave, d = this.newDog(s.breed, p.x - 1, p.y + 1);
    Object.assign(d, { owner: p.id, name: s.name, bond: s.bond || 0, fed: this.time + (s.fed || 0), bestNight: s.best || -1 });
    p.dog = d.id; p.dogDirty = true;
    return d;
  },
  newDog(breed, x, y) {
    const B = DOG_BREEDS[breed] || DOG_BREEDS.beagle;
    const d = { id: this.nextDog++, breed: DOG_BREEDS[breed] ? breed : 'beagle', x, y, a: 0, owner: 0, name: '', bond: 0, trust: 0, fed: 0,
      hp: B.hp, st: 'idle', t: 0, tgt: null, sniffCd: 0, fetchT: 120 + Math.random() * 120, alertCd: 0, biteCd: 0, petCd: 0, feedCd: 0, walk: 0, bark: 0, ko: 0, bestNight: -1 };
    this.dogs.set(d.id, d);
    return d;
  },
  dogBond(d, amt, why) {
    if (!d.owner) return;
    const before = d.bond, p = this.players.get(d.owner);
    d.bond = Math.min(100, d.bond + amt * (1 - d.bond / 125));
    for (const q of DOG_PERKS) if (before < q.at && d.bond >= q.at && q.at > 0) {
      this.ev(['dogperk', d.owner, d.id, DOG_PERKS.indexOf(q)]);
      if (p) this.send(p.id, { t: 'msg', text: `🐾 ${d.name} trusts you more: ${q.n}! ${q.d}` });
    }
    if (p) p.dogDirty = true;
  },
  // --------------------------------------------------------- intents ---
  on_dog_feed(p, m) {
    const d = this.dogs.get(m.id | 0); if (!d || p.dead > 0 || dist(d.x, d.y, p.x, p.y) > 3.2 || d.ko > 0) return;
    if (d.owner && d.owner !== p.id) return this.send(p.id, { t: 'msg', text: `${d.name} wags at you, but belongs to someone else.` });
    const food = m.item && DOG_FOOD[m.item] && p.inv[m.item] > 0 ? m.item : Object.keys(DOG_FOOD).sort((a, b) => DOG_FOOD[b].bond - DOG_FOOD[a].bond).find(k => p.inv[k] > 0);
    if (!food) return this.send(p.id, { t: 'msg', text: d.owner ? `${d.name} sniffs your empty hands. Dogs like meat, fish, jerky, bones or Dog Biscuits.` : 'The dog is hungry and wary. Bring meat, fish, jerky or a bone.' });
    if (!d.owner && p.dog) return this.send(p.id, { t: 'msg', text: 'You already have a dog. Another player can befriend this one.' });
    if (this.time < d.feedCd) return this.send(p.id, { t: 'msg', text: `${d.owner ? d.name : 'The dog'} is still chewing.` });
    invAdd(p.inv, food, -1); p.invDirty = true; d.feedCd = this.time + (d.owner ? 4 : 2.5);
    this.ev(['dogfeed', d.id, ITEM_IDX[food]]);
    if (!d.owner) {
      d.trust++; d.tgt = null; d.st = 'idle';
      if (d.trust < DOG_TRUST) return this.send(p.id, { t: 'msg', text: d.trust === 1 ? 'The dog gulps it down and creeps a little closer. (1/3)' : 'Its tail starts to wag. One more… (2/3)' });
      const B = DOG_BREEDS[d.breed];
      d.owner = p.id; d.name = B.names[Math.random() * B.names.length | 0]; d.fed = this.time + DOG_FED_T; d.bond = 2;
      p.dog = d.id; p.dogDirty = true; this.syncDogSave(p);
      this.toast(`🐾 ${p.name} befriended a ${B.n}! Say hello to ${d.name}.`, 'good');
      this.ev(['dogjoin', p.id, d.id]);
      this.send(p.id, { t: 'msg', text: `${d.name} is yours. Feed and pet it (click) to grow your bond. Rename it in the dog panel (U).` });
      return;
    }
    d.fed = Math.max(d.fed, this.time) + DOG_FED_T * DOG_FOOD[food].fed;
    d.fed = Math.min(d.fed, this.time + DOG_FED_T * 2.5);
    if (this.time - (d.lastMeal || -99) > 60) { d.lastMeal = this.time; this.dogBond(d, DOG_FOOD[food].bond); }
    d.hp = Math.min(DOG_BREEDS[d.breed].hp + d.bond * 0.6, d.hp + 25);
    p.dogDirty = true;
  },
  on_dog_pet(p, m) {
    const d = this.dogOf(p); if (!d || d.id !== (m.id | 0) || dist(d.x, d.y, p.x, p.y) > 3 || d.ko > 0) return;
    this.ev(['dogpet', d.id]);
    if (this.time < d.petCd) return;
    d.petCd = this.time + 45; this.dogBond(d, 0.6);
    d.st = 'happy'; d.t = 1.6;
  },
  on_dog_cmd(p, m) {
    const d = this.dogOf(p); if (!d || d.ko > 0) return;
    const c = String(m.c);
    if (c === 'sniff') return this.dogSniff(p, d);
    if (c === 'stay') { d.st = d.st === 'stay' ? 'idle' : 'stay'; d.stayAt = [d.x, d.y]; this.send(p.id, { t: 'msg', text: d.st === 'stay' ? `${d.name} sits and waits.` : `${d.name} bounds back to you.` }); p.dogDirty = true; }
  },
  on_dog_name(p, m) {
    const d = this.dogOf(p); if (!d) return;
    const n = String(m.name || '').replace(/[<>&"]/g, '').trim().slice(0, 16); if (!n) return;
    d.name = n; p.dogDirty = true; this.syncDogSave(p);
  },
  // ------------------------------------------------------------ sniff ---
  dogSniff(p, d) {
    const B = DOG_BREEDS[d.breed];
    if (!dogHas(d.bond, 'sniff')) return this.send(p.id, { t: 'msg', text: `${d.name} cocks its head. (Sniffing unlocks at bond 25. Feed, pet and travel together.)` });
    if (d.fed < this.time) return this.send(p.id, { t: 'msg', text: `${d.name} is too hungry to work. Feed it first.` });
    if (this.time < d.sniffCd) return this.send(p.id, { t: 'msg', text: `${d.name} is still panting from the last search (${Math.ceil(d.sniffCd - this.time)}s).` });
    const R = Math.round(22 + d.bond * 0.12 * B.sniff), x0 = d.x | 0, y0 = d.y | 0;
    let best = null;
    const consider = (x, y, kind, w) => { const dd = dist(x + 0.5, y + 0.5, d.x, d.y); if (dd < 2 || dd > R) return; const sc = dd / w; if (!best || sc < best.sc) best = { x: x + 0.5, y: y + 0.5, kind, sc }; };
    for (let y = y0 - R; y <= y0 + R; y++) for (let x = x0 - R; x <= x0 + R; x++) {
      if (!inb(x, y)) continue; const i = y * W + x;
      const k = this.scavKind && this.scavKind(i);
      if (k) consider(x, y, k, k === 'cache' ? 2.2 : k === 'den' ? 1.8 : 1);
      if (this.pocketSet && this.pocketSet.has(i) && this.res[i]) consider(x, y, 'pocket', 1.6);
    }
    if (this.salv) for (const i in this.salv) { const x = i % W, y = i / W | 0; if (Math.abs(x - x0) <= R && Math.abs(y - y0) <= R) consider(x, y, 'wreck', 1.2); }
    if (dogHas(d.bond, 'track')) for (const e of this.enemies.values()) if (e.elite) { const dd = dist(e.x, e.y, d.x, d.y); this.send(p.id, { t: 'msg', text: `🐾 ${d.name} catches the scent of the legendary ${ELITE_NAMES[e.type]}: ${Math.round(dd)} tiles to the ${DIRNAME(Math.atan2(e.y - d.y, e.x - d.x))}.` }); this.ev(['dogfind', p.id, r100(e.x), r100(e.y), 'legend']); break; }
    d.sniffCd = this.time + Math.max(25, 50 - d.bond * 0.25);
    if (!best) { this.send(p.id, { t: 'msg', text: `${d.name} sniffs around and finds nothing nearby. Try somewhere new.` }); this.ev(['dogbark', d.id, 0]); return; }
    d.st = 'sniff'; d.tgt = best; d.t = 40; p.dogDirty = true;
    this.ev(['dogsniff', d.id]);
  },
  dogFetch(d, p) {
    let k = wpick(DOG_FETCH);
    if (!IT[k]) k = 'bone';
    const n = k === 'berries' || k === 'bone' ? 1 + (Math.random() < 0.4 ? 1 : 0) : 1;
    invAdd(p.inv, k, n); p.invDirty = true;
    this.ev(['dogfetch', d.id, ITEM_IDX[k]]);
    this.send(p.id, { t: 'msg', text: `🐾 ${d.name} trots up and drops ${n > 1 ? n + ' ' : 'a '}${IT[k].n} at your feet.` });
    this.dogBond(d, 0.5);
  },
  // ----------------------------------------------------------- strays ---
  spawnStray() {
    const lonely = [...this.players.values()].filter(p => !p.dog && p.dead <= 0);
    if (!lonely.length || [...this.dogs.values()].some(d => !d.owner)) return;
    const p = lonely[Math.random() * lonely.length | 0];
    for (let tries = 0; tries < 60; tries++) {
      const a = Math.random() * TAU, r = 14 + Math.random() * 10, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
      if (!this.enemyCanStand(x, y)) continue;
      const d = this.newDog('beagle', x, y); d.home = [x, y];
      this.toast(`🐾 You hear a dog whimpering somewhere to the ${DIRNAME(a)}…`, 'good');
      this.ev(['dogstray', r100(x), r100(y)]);
      return d;
    }
  },
});

// ----------------------------------------------------------- the dog AI ---
wrap('tickAmbient', function (orig, dt) {
  orig.call(this, dt);
  if (!this.dogs) initDogs(this);
  // a stray wanders in from day 2, in daylight, for anyone without a dog
  if (this.night >= 1 && !this.isNight) { this.strayT -= dt; if (this.strayT <= 0) { this.strayT = 150 + Math.random() * 120; this.spawnStray(); } }
});
wrap('tickPlayers', function (orig, dt) {
  orig.call(this, dt);
  if (!this.dogs) return;
  for (const d of this.dogs.values()) {
    const B = DOG_BREEDS[d.breed], p = d.owner && this.players.get(d.owner);
    d.t -= dt; d.bark = Math.max(0, d.bark - dt);
    // a stray: wary, wanders near where it was found, whimpers
    if (!d.owner) {
      d.life = (d.life || 0) + dt;
      if (d.life > 600) { this.dogs.delete(d.id); continue; }   // wandered off; another will come
      if (d.t <= 0) { d.t = 2 + Math.random() * 3; const a = Math.random() * TAU; d.wx = d.home[0] + Math.cos(a) * 2.5; d.wy = d.home[1] + Math.sin(a) * 2.5; d.st = Math.random() < 0.4 ? 'sit' : 'idle'; }
      // shy: backs off from players who rush it, unless you're offering food
      const near = [...this.players.values()].find(q => q.dead <= 0 && dist(q.x, q.y, d.x, d.y) < 1.6);
      if (near && d.trust === 0) { const a = Math.atan2(d.y - near.y, d.x - near.x); this.moveToward(d, d.x + Math.cos(a), d.y + Math.sin(a), 3, dt, true); }
      else if (d.st !== 'sit' && d.wx != null) this.moveToward(d, d.wx, d.wy, 1.4, dt, true);
      continue;
    }
    if (!p) continue;
    // knocked out: limps home, recovers
    if (d.ko > 0) {
      d.ko -= dt; d.st = 'ko';
      const camp = [...this.buildings.values()].find(b => b.type === 'campfire' && b.owner === p.id) || [...this.buildings.values()].find(b => b.type === 'pod');
      if (camp) { const [cx, cy] = bcenter(camp); this.moveToward(d, cx + 1, cy + 1, 1.6, dt, false); }
      if (d.ko <= 0) { d.hp = B.hp + d.bond * 0.6; d.st = 'idle'; this.send(p.id, { t: 'msg', text: `🐾 ${d.name} is back on its feet and runs to find you.` }); p.dogDirty = true; }
      continue;
    }
    if (Math.floor(this.time) !== d.sec) { d.sec = Math.floor(this.time); p.dogDirty = true; }   // keeps the panel's timers fresh
    const fed = d.fed > this.time, pd = dist(d.x, d.y, p.x, p.y);
    if (p.dead > 0 || pd > 30) { d.x = p.x - 1; d.y = p.y + 0.6; continue; }
    // bond from simply travelling together
    if (pd < 6) { d.walk += Math.hypot(p.x - (d.px || p.x), p.y - (d.py || p.y)); if (d.walk > 60) { d.walk = 0; this.dogBond(d, 0.25); } }
    d.px = p.x; d.py = p.y;
    // alert: barks toward a threat closing on you
    d.alertCd -= dt;
    if (dogHas(d.bond, 'alert') && d.alertCd <= 0) {
      let th = null, td = 10; for (const e of this.enemies.values()) { if (!this.isFoe || !this.isFoe(e) || e.burrow != null) continue; const dd = dist(e.x, e.y, p.x, p.y); if (dd < td && EN[e.type].hostile) { td = dd; th = e; } }
      if (th) { d.alertCd = 9; d.bark = 1.2; d.a = Math.atan2(th.y - d.y, th.x - d.x); this.ev(['dogbark', d.id, 1, r100(th.x), r100(th.y)]); if (td > 6) this.send(p.id, { t: 'msg', text: `🐾 ${d.name} growls toward the ${DIRNAME(d.a)}!` }); }
    }
    // fight: goes after whatever is attacking you
    if (dogHas(d.bond, 'fight') && fed && d.st !== 'stay' && d.st !== 'sniff') {
      let foe = null, fd = 5; for (const e of this.enemies.values()) { if (!this.isFoe || !this.isFoe(e) || e.burrow != null) continue; const dd = dist(e.x, e.y, p.x, p.y); if (dd < fd) { fd = dd; foe = e; } }
      if (foe) {
        d.st = 'fight'; const dd = dist(d.x, d.y, foe.x, foe.y);
        if (dd > 0.7) this.moveToward(d, foe.x, foe.y, B.speed, dt, true);
        else if (this.time > d.biteCd) {
          d.biteCd = this.time + 0.9; d.a = Math.atan2(foe.y - d.y, foe.x - d.x);
          const dmg = (5 + d.bond * 0.07) * B.bite, hp0 = foe.hp;
          this.hurtEnemy(foe, dmg, p); if (Math.random() < 0.2) foe.stun = Math.max(foe.stun || 0, 0.5);   // a bite to the leg staggers it
          this.ev(['dogbite', d.id, r100(foe.x), r100(foe.y)]);
          if (!this.enemies.has(foe.id) || foe.hp <= 0) this.dogBond(d, 0.4);
          if (Math.random() < 0.3) { d.hp -= EN[foe.type].dmg * 0.8; if (d.hp <= 0) { d.ko = 60; d.hp = 0; this.ev(['dogko', d.id]); this.send(p.id, { t: 'msg', text: `🐾 ${d.name} yelps and limps back toward camp. It'll recover in a minute.` }); } }
        }
        continue;
      } else if (d.st === 'fight') d.st = 'idle';
    }
    // sniffing: runs to the find, barks there
    if (d.st === 'sniff' && d.tgt) {
      const at = this.moveToward(d, d.tgt.x, d.tgt.y, B.speed * 0.85, dt, false) && dist(d.x, d.y, d.tgt.x, d.tgt.y) < 0.5;
      if (at || d.t <= 0) {
        const T_ = d.tgt; d.st = 'point'; d.t = 12; d.tgt = null;
        if (at) { const kn = { cache: "an old trapper's cache", den: 'an animal den', brush: 'a brush pile', log: 'a hollow log', pocket: 'a geode pocket in the rock', wreck: 'some wreckage' }[T_.kind] || 'something';
          this.ev(['dogfind', p.id, r100(T_.x), r100(T_.y), T_.kind]); d.bark = 2;
          this.send(p.id, { t: 'msg', text: `🐾 ${d.name} found ${kn}! (marked on your map)` });
          this.dogBond(d, 0.8);
        }
      }
      continue;
    }
    if (d.st === 'point') { if (d.t > 0 && pd < 18) continue; d.st = 'idle'; }
    if (d.st === 'stay') { continue; }
    // warmth: curled up beside you
    d.cuddle = dogHas(d.bond, 'warm') && pd < 2.5 && Math.hypot(p.x - (d.lpx || p.x), p.y - (d.lpy || p.y)) < 0.02;
    d.lpx = p.x; d.lpy = p.y;
    // fetch: every few minutes in daylight, if fed
    if (dogHas(d.bond, 'fetch') && fed && !this.isNight) { d.fetchT -= dt * (B.fetch || 1); if (d.fetchT <= 0) { d.fetchT = 150 + Math.random() * 150; this.dogFetch(d, p); } }
    // follow: trail a little behind and to the side
    const behind = p.a + Math.PI + 0.5, fx = p.x + Math.cos(behind) * 1.5, fy = p.y + Math.sin(behind) * 1.5, fdist = dist(d.x, d.y, fx, fy);
    if (fdist > 0.6) { this.moveToward(d, fx, fy, Math.min(B.speed, 2 + fdist * 1.8), dt, false); d.st = fdist > 2 ? 'run' : 'walk'; }
    else if (d.st !== 'happy' || d.t <= 0) d.st = d.cuddle ? 'lie' : 'sit';
  }
});
// Best Friend: once per night, keeps you on your feet
wrap('hurtPlayer', function (orig, p, dmg, cause) {
  const d = this.dogOf(p);
  if (d && d.ko <= 0 && dogHas(d.bond, 'best') && p.hp - dmg <= 0 && p.hp > 1 && d.bestNight !== this.night && dist(d.x, d.y, p.x, p.y) < 8) {
    d.bestNight = this.night; p.hp = 1; this.ev(['dogsave', d.id, p.id]);
    this.toast(`🐾 ${d.name} dragged ${p.name} clear!`, 'good'); return;
  }
  return orig.call(this, p, dmg, cause);
});
// warmth from a dog beside you (weather)
if (P.tickPlayers) {
  const _tp = P.tickPlayers;
  P.tickPlayers = function (dt) {
    for (const p of this.players.values()) { const d = this.dogOf && this.dogOf(p); p.dogWarm = d && d.cuddle ? 4 * (DOG_BREEDS[d.breed].warm || 1) : 0; }
    return _tp.call(this, dt);
  };
}
// ------------------------------------------------------------ network ---
wrap('flush', function (orig) {
  for (const p of this.players.values()) if (p.dogDirty) {
    p.dogDirty = false; const d = this.dogOf(p);
    this.send(p.id, { t: 'dog', d: d ? { id: d.id, name: d.name, breed: d.breed, bond: Math.round(d.bond * 10) / 10, fed: Math.max(0, Math.round(d.fed - this.time)), stay: d.st === 'stay' ? 1 : 0, sniffCd: Math.max(0, Math.round(d.sniffCd - this.time)), ko: Math.ceil(d.ko || 0) } : null });
  }
  const res = orig.call(this);
  if (this.dogs && this.dogs.size) {
    const ST = ['idle', 'walk', 'run', 'sit', 'lie', 'happy', 'sniff', 'point', 'fight', 'ko', 'stay'];
    const list = [...this.dogs.values()].map(d => [d.id, d.owner, DOG_BREED_LIST.indexOf(d.breed), r100(d.x), r100(d.y), r100(d.a), Math.max(0, ST.indexOf(d.st)), d.bark > 0 ? 1 : 0, d.owner ? 0 : d.trust]);
    const names = {}; for (const d of this.dogs.values()) if (d.owner) names[d.id] = d.name;
    for (const q of res.values()) for (const m of q) if (m.t === 's') { m.dg = list; m.dn = names; }
  }
  return res;
});
})();
