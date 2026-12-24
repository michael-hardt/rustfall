// Rustfall playtest bot: drives the real host simulation through the same
// intents a client sends. Minigame outcomes are rolled from persona skill.
'use strict';
const PERSONAS = {
  casual:  { name: 'Casual',  crit: 0,    careful: false, cookQ: [0.1, 0.45, 0.35, 0.1], fishOK: 0.55, variety: 0.5, disc: 'elementalism' },
  engaged: { name: 'Engaged', crit: 0.55, careful: true,  cookQ: [0.03, 0.2, 0.45, 0.32], fishOK: 0.8, variety: 0.8, disc: 'elementalism' },
};
function runPlaytest(personaKey, seed, cycles) {
  const P = PERSONAS[personaKey];
  let rs = seed; Math.random = () => { rs = (rs * 1664525 + 1013904223) >>> 0; return rs / 4294967296; };
  const s = new Sim(null, seed);
  const SEASON = typeof location !== 'undefined' && new URLSearchParams(location.search).get('season');
  if (typeof location !== 'undefined' && location.search.includes('nowx') && s.wx) { s.wxOverride = 'clear'; s.seasonOverride = 'spring'; s.wx.k = 'clear'; s.wx.season = 'spring'; }
  if (SEASON && s.wx) { s.seasonOverride = SEASON; s.wx.season = SEASON; s.wx.k = SEASON === 'winter' ? 'snow' : 'clear'; }
  s.addPlayer(1, 'Bot', '#ff0000', P.disc);
  const p = s.players.get(1);
  const DT = 0.05, home = { x: W / 2 + 0.5, y: W / 2 + 2.5 };
  const R = { persona: P.name, seed, timeline: [], ups: [], first: {}, task: {}, msgs: {}, deaths: 0, stuck: [], kills: {}, nights: 0, lost: false, actions: {} };
  const first = k => { if (R.first[k] == null) R.first[k] = Math.round(s.time); };
  const act = k => R.actions[k] = (R.actions[k] || 0) + 1;
  const send = m => s.handle(1, m);
  // ------------------------------------------------------------ helpers
  let tiles = new Map(), tilesT = -99;
  const scan = () => { tiles = new Map(); for (let i = 0; i < N; i++) { const r = s.res[i]; if (r) { if (!tiles.has(r)) tiles.set(r, []); tiles.get(r).push(i); } } tilesT = s.time; };
  const nearestTile = (pred, maxD = 70) => {
    if (s.time - tilesT > 4) scan();
    let best = -1, bd = maxD;
    for (const [r, list] of tiles) { if (!pred(r)) continue; for (const i of list) { if (s.res[i] !== r || (r === BERRY && s.amt[i] <= 0)) continue; const d = dist(p.x, p.y, i % W + 0.5, (i / W | 0) + 0.5); if (d < bd) { bd = d; best = i; } } }
    return best;
  };
  const nearestWater = () => { let best = -1, bd = 80; for (let i = 0; i < N; i += 1) if (s.terrain[i] === TER.WATER) { const d = dist(p.x, p.y, i % W + 0.5, (i / W | 0) + 0.5); if (d < bd) { bd = d; best = i; } } return best; };
  const bld = type => { let b = null, bd = 1e9; for (const o of s.buildings.values()) if (o.type === type) { const d = dist(o.x, o.y, home.x, home.y); if (d < bd) { bd = d; b = o; } } return b; };
  const has = need => Object.keys(need).every(k => (p.inv[k] || 0) >= need[k]);
  const hasW = need => Object.keys(need).every(k => (p.inv[k] || 0) + (Object.values(p.eq).includes(k) ? 1 : 0) >= need[k]);
  const night = () => s.isNight;
  const dusk = () => !s.isNight && s.clock > T.day - 18;
  const foes = r => [...s.enemies.values()].filter(e => s.isFoe(e) && dist(e.x, e.y, p.x, p.y) < r);
  function* wait(t) { const end = s.time + t; while (s.time < end) yield; }
  function* walkTo(x, y, reach = 1.2, maxT = 60) {
    const end = s.time + maxT;
    while (dist(p.x, p.y, x, y) > reach) {
      if (s.time > end) { R.stuck.push([Math.round(s.time), 'walk']); return false; }
      if (p.dead > 0) return false;
      const d = dist(p.x, p.y, x, y), sp = Math.min(d, T.playerSpeed * s.speedMul(p) * DT);
      p.a = Math.atan2(y - p.y, x - p.x); p.x += Math.cos(p.a) * sp; p.y += Math.sin(p.a) * sp;
      R.walked = (R.walked || 0) + sp;
      yield;
    }
    return true;
  }
  function* harvestTile(i, n) {
    const x = i % W, y = i / W | 0;
    if (!(yield* walkTo(x + 0.5, y + 0.5, 2.2))) return;
    for (let k = 0; k < n && s.res[i]; k++) {
      const Rr = RES[s.res[i]]; if (!Rr) return;
      const rock = Rr.drill;
      const crit = rock && Math.random() < P.crit;
      yield* wait(Rr.time / s.mod(p, 'mine') * (crit ? 0.56 : 1) + 0.05);
      p.lastHarvest = -99;
      send({ t: 'harvest', x, y, crit: crit ? 1 : 0 }); act(rock ? 'mine' : Rr.forage || s.res[i] === BERRY ? 'forage' : 'chop');
    }
  }
  function* gather(item, want) {
    const codes = RES.map((r, c) => r && r.item === item && !r.salv && !r.scav && !r.bag && (!r.tier || s.gearOf(p).pick >= r.tier) ? c : 0).filter(Boolean);
    let tries = 0;
    while ((p.inv[item] || 0) < want && tries++ < 40) {
      const i = nearestTile(r => codes.includes(r)); if (i < 0) return false;
      yield* harvestTile(i, Math.min(6, want - (p.inv[item] || 0)));
      if (night() || p.hunger < 30) return;
    }
  }
  const eatBest = () => {
    const foods = Object.keys(p.inv).filter(k => p.inv[k] > 0 && IT[k].food && !['meat', 'rabbit', 'pork', 'fish', 'pike', 'mushroom', 'herb'].includes(k));
    foods.sort((a, b) => (IT[b].dish ? 100 : 0) + IT[b].food - (IT[a].dish ? 100 : 0) - IT[a].food);
    const raw = Object.keys(p.inv).filter(k => p.inv[k] > 0 && IT[k].food);
    const k = foods[0] || raw[0]; if (!k) return false;
    send({ t: 'use', item: k }); act('eat'); return true;
  };
  function* craft(id, n = 1) {
    const r = RECIPES[id]; if (!r) return false;
    if (r.st) { const wb = bld(r.st); if (!wb) return false; yield* walkTo(wb.x + 0.5, wb.y + 0.5, 3); }
    send({ t: 'craft', recipe: id, n }); act('craft');
    yield* wait(r.time * n / s.mod(p, 'craft') + 0.3);
    return true;
  }
  function* place(type, dx, dy) {
    for (let r = 0; r < 6; r++) for (let a = 0; a < 8; a++) {
      const x = Math.round(home.x + dx + Math.cos(a) * r), y = Math.round(home.y + dy + Math.sin(a) * r);
      if (s.canPlace(type, x, y)) { yield* walkTo(x, y, 3); send({ t: 'place', type, x, y, d: 0 }); act('place'); first('place:' + type); return true; }
    }
    return false;
  }
  function* ensure(need) { for (const k in need) { if ((p.inv[k] || 0) >= need[k]) continue; if (RECIPES[k] && !RECIPES[k].machine && k !== 'iron_plate' && k !== 'copper_plate') { const r = RECIPES[k]; yield* ensure(Object.fromEntries(Object.entries(r.in).map(([a, b]) => [a, b * Math.ceil((need[k] - (p.inv[k] || 0)) / r.out[k])]))); yield* craft(k, Math.ceil((need[k] - (p.inv[k] || 0)) / r.out[k])); } else if (k === 'iron_plate' || k === 'copper_plate') yield* smelt(k, need[k]); else yield* gather(k, need[k]); if (night()) return; } }
  function* smelt(plate, want) {
    let f = bld('furnace');
    if (!f) { if (!(p.inv.furnace > 0)) return; yield* place('furnace', 3, -2); f = bld('furnace'); if (!f) return; }
    const ore = plate === 'iron_plate' ? 'iron_ore' : 'copper_ore', need = want - (p.inv[plate] || 0);
    if (need <= 0) return;
    yield* gather(ore, need); if (night()) return;
    yield* gather('coal', Math.ceil(need / 4) + 2); if (night()) return;
    yield* walkTo(f.x + 0.5, f.y + 0.5, 3);
    send({ t: 'insert', id: f.id, item: 'coal', n: p.inv.coal || 0 }); send({ t: 'insert', id: f.id, item: ore, n: p.inv[ore] || 0 }); act('smelt');
    const end = s.time + need * 3.5 + 6;
    while (s.time < end) { yield* wait(2); send({ t: 'take', id: f.id, what: 'out' }); send({ t: 'insert', id: f.id, item: ore, n: p.inv[ore] || 0 }); if ((p.inv[plate] || 0) >= want || foes(8).length) break; }
    send({ t: 'take', id: f.id, what: 'out' });
  }
  // ------------------------------------------------------------ activities
  function* mine() {
    const ms = s.sk(p, 'mining'), tier = s.gearOf(p).pick;
    const want = Object.entries(MINE_DIF).filter(([id]) => RES[RCODE[id]] && (!RES[RCODE[id]].tier || tier >= RES[RCODE[id]].tier)).sort((a, b) => (a[1] > ms ? 0 : 1) - (b[1] > ms ? 0 : 1) || a[1] - b[1]);
    const target = want.find(([id, d]) => d > ms) || want[want.length - 1];
    const i = nearestTile(r => r === RCODE[target[0]]) ; if (i < 0) return;
    first('mine:' + target[0]);
    yield* harvestTile(i, 10);
  }
  function* salvage() {
    const i = nearestTile(r => r === RCODE.salvage, 90); if (i < 0) return;
    const x = i % W, y = i / W | 0;
    if (!(yield* walkTo(x + 0.5, y + 0.5, 2.5, 90))) return;
    first('salvage');
    if (!P.careful) { for (let k = 0; k < 12 && s.res[i] === RCODE.salvage; k++) { yield* wait(RES[RCODE.salvage].time / s.mod(p, 'mine')); p.lastHarvest = -99; send({ t: 'harvest', x, y }); act('salvage-quick'); } return; }
    send({ t: 'salv_open', x, y }); act('salvage-careful');
    while (p.salv) {
      yield* wait(1.2);
      const S = p.salv; if (!S) break;
      const L = skL(s.sk(p, 'salvage')), cards = S.pile.slice(0, 3);
      let bi = 0; cards.forEach((c, k) => { const sc = -c.shown * 10 + c.size * 3 + (L >= 5 && c.rare ? 8 : 0); const sb = -cards[bi].shown * 10 + cards[bi].size * 3 + (L >= 5 && cards[bi].rare ? 8 : 0); if (sc > sb) bi = k; });
      const risk = cards[bi].shown * 15;
      if (S.stab <= risk) { const cost = S.free > 0 ? 0 : 2 + S.braces * 2; if (S.braces < 2 && (p.inv.wood || 0) >= cost) { send({ t: 'salv_brace' }); act('brace'); continue; } if (Math.random() < 0.25) { send({ t: 'salv_pick', k: bi }); R.gambles = (R.gambles || 0) + 1; continue; } send({ t: 'salv_take' }); break; }
      send({ t: 'salv_pick', k: bi });
    }
  }
  function* scavenge() {
    const i = nearestTile(r => RES[r] && RES[r].scav, 80); if (i < 0) return;
    const x = i % W, y = i / W | 0, kind = RES[s.res[i]].scav;
    if (!(yield* walkTo(x + 0.5, y + 0.5, 2.5, 80))) return;
    first('scav:' + kind);
    if (!P.careful) { yield* wait(RES[s.res[i]].time / s.mod(p, 'mine')); p.lastHarvest = -99; send({ t: 'harvest', x, y }); act('scav-quick'); return; }
    send({ t: 'scav_open', x, y }); act('scav-careful');
    while (p.scav) {
      yield* wait(1.5);
      const S = p.scav; if (!S) break;
      const g = s.scavView(p), hidden = g.map((v, k) => typeof v === 'number' && v < 0 ? k : -1).filter(k => k >= 0);
      const nb = k => { const o = [], cx = k % 4, cy = k / 4 | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const xx = cx + dx, yy = cy + dy; if (xx >= 0 && yy >= 0 && xx < 4 && yy < 4) o.push(yy * 4 + xx); } return o; };
      const base = (S.finds - S.found) / Math.max(1, hidden.length);
      let best = hidden[0], bp = -1;
      for (const k of hidden) {
        let pr = base, zero = false;
        for (const j of nb(k)) { const v = g[j]; if (typeof v === 'number' && v >= 0) { const found = nb(j).filter(q => Array.isArray(g[q])).length, hid = nb(j).filter(q => typeof g[q] === 'number' && g[q] < 0).length; const rem = v - found; if (rem <= 0) zero = true; else pr = Math.max(pr, rem / Math.max(1, hid)); } }
        if (zero) pr = 0; if (g[k] === -2) pr += 1; if (g[k] === -3) pr = -1;
        if (pr > bp) { bp = pr; best = k; }
      }
      if (bp < 0.12 && S.found > 0) { send({ t: 'scav_take' }); break; }
      send({ t: 'scav_dig', k: best });
    }
  }
  function* hunt() {
    let e = null, bd = 40;
    for (const o of s.enemies.values()) if (!EN[o.type].hostile && o.burrow == null) { const d = dist(o.x, o.y, p.x, p.y); if (d < bd) { bd = d; e = o; } }
    if (!e) return;
    first('hunt');
    const end = s.time + 40;
    while (s.enemies.has(e.id) && s.time < end && p.dead <= 0) {
      if (dist(p.x, p.y, e.x, e.y) > 1.4) { const d = dist(p.x, p.y, e.x, e.y), sp = Math.min(d - 1, T.playerSpeed * s.speedMul(p) * DT); p.a = Math.atan2(e.y - p.y, e.x - p.x); p.x += Math.cos(p.a) * sp; p.y += Math.sin(p.a) * sp; yield; continue; }
      yield* fightTick(e);
    }
    if (!s.enemies.has(e.id)) { R.kills[e.type] = (R.kills[e.type] || 0) + 1; act('kill'); }
  }
  function* fightTick(e) {
    p.a = Math.atan2(e.y - p.y, e.x - p.x);
    for (const k of SLOT_KEYS) { const id = p.load[k], A = id && ABILITIES[id]; if (!A || id === 'summon') continue; if ((p.cds[id] || 0) <= s.time && p.mp >= A.cost && dist(p.x, p.y, e.x, e.y) < (A.range || 6)) { send({ t: 'ability', k, a: p.a, x: e.x, y: e.y }); act('ability:' + id); break; } }
    if (s.canUse(p, 'summon') && !p.pet && !p.cast && p.mp >= 35 && (p.cds.summon || 0) <= s.time) { const el = s.sk(p, 'elementalism') >= 20 ? 'fire' : 'earth'; send({ t: 'summon', el }); act('summon'); }
    if (p.pet) send({ t: 'petcmd', id: e.id });
    // dodge what's coming: engaged players roll out of telegraphed attacks and when low; casual ones rarely do
    const tele = e.act && (e.act.k === 'slam' || e.act.k === 'charge' || (e.act.k === 'molo' && dist(e.act.x, e.act.y, p.x, p.y) < 2.5));
    if ((tele || (p.hp < p.maxhp * 0.5 && Math.random() < 0.08)) && (p.rollCd || 0) <= s.time && Math.random() < (P.careful ? 0.85 : 0.3)) { send({ t: 'roll', a: Math.atan2(p.y - e.y, p.x - e.x) }); act('roll'); R.rolls = (R.rolls || 0) + 1; yield* wait(0.4); return; }
    if (P.careful && EN[e.type].hp >= 60 && (p.heavyCd || 0) <= s.time && dist(p.x, p.y, e.x, e.y) < 1.8 && Math.random() < 0.25) { yield* wait(0.8); send({ t: 'heavy', a: Math.atan2(e.y - p.y, e.x - p.x), c: 1 }); act('heavy'); R.heavies = (R.heavies || 0) + 1; yield* wait(0.3); return; }
    if (p.inv.blaster > 0 && (p.clip > 0 || p.inv.ammo > 0) && dist(p.x, p.y, e.x, e.y) > 2) { send({ t: 'shoot', a: p.a }); act('shoot'); }
    else { p.lastAtk = -9; send({ t: 'swing', a: p.a }); act('swing'); }
    yield* wait(0.36);
  }
  function* hollowRun() {
    R.lastHollow = s.time; const H = s.life.hollow, sink = s.life.pois.find(o => o.k === 'sinkhole'); if (!sink) return;
    act('hollow'); first('hollow:go');
    if (!(yield* walkTo(sink.x, sink.y, 0.4, 150))) return;
    const t0 = s.time; while (!s.inHollow(p.x | 0, p.y | 0) && s.time - t0 < 4) yield;
    if (!s.inHollow(p.x | 0, p.y | 0)) return;
    first('hollow:in'); R.hollow = R.hollow || { runs: 0, rooms: 0, boss: 0, died: 0, fled: 0 }; R.hollow.runs++;
    const rooms = HOLLOW.rooms;
    for (let ri = 1; ri < rooms.length; ri++) {
      const A = s.hw(H, ...rooms[ri - 1].c), B = s.hw(H, ...rooms[ri].c);
      yield* walkTo(B[0], A[1], 0.8, 40); yield* walkTo(B[0], B[1], 1.5, 40);
      const st = H.rooms[ri], end = s.time + 120;
      while (p.dead <= 0 && s.time < end) {
        const f = foes(12).sort((a, b) => (b.boss ? 1 : 0) - (a.boss ? 1 : 0) || dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y))[0];
        if (!f) { if (st.cleared || !st.active) break; yield* wait(0.3); continue; }
        if (p.hp < p.maxhp * 0.25 && !(p.inv.medkit > 0)) { R.hollow.fled++; break; }
        if (p.hp < p.maxhp * 0.45 && p.inv.medkit > 0 && (p.lastMed || 0) < s.time - 1) { p.lastMed = s.time; send({ t: 'use', item: 'medkit' }); }
        if (dist(p.x, p.y, f.x, f.y) > 1.4 + (f.boss ? 0.6 : 0)) { const d = dist(p.x, p.y, f.x, f.y), sp = Math.min(d - 1, T.playerSpeed * s.speedMul(p) * DT); p.a = Math.atan2(f.y - p.y, f.x - p.x); p.x += Math.cos(p.a) * sp; p.y += Math.sin(p.a) * sp; }
        const alive = s.enemies.has(f.id), wasBoss = f.boss;
        yield* fightTick(f);
        if (alive && !s.enemies.has(f.id)) { R.kills[f.type] = (R.kills[f.type] || 0) + 1; if (wasBoss) { R.hollow.boss++; first('boss:' + f.type); } }
      }
      if (p.dead > 0) { R.hollow.died++; return; }
      if (st.cleared) R.hollow.rooms++; else break;
    }
    // back to the rope
    for (let ri = rooms.length - 1; ri > 0 && p.dead <= 0; ri--) { const A = s.hw(H, ...rooms[ri].c), B = s.hw(H, ...rooms[ri - 1].c); yield* walkTo(A[0], B[1], 0.8, 40); yield* walkTo(B[0], B[1], 0.4, 40); }
    const t1 = s.time; while (s.inHollow(p.x | 0, p.y | 0) && s.time - t1 < 5 && p.dead <= 0) yield;
  }
  function* cook() {
    const cf = bld('campfire'); if (!cf) return;
    const ings = ING_LIST.filter(k => p.inv[k] > 0);
    if (!ings.length) return;
    // a known recipe we can make, else experiment
    let pick = null;
    for (const d of p.known) if (DISHES[d].ing.length <= (skL(s.sk(p, 'cooking')) >= 4 ? 4 : 3)) { const need = {}; for (const k of DISHES[d].ing) need[k] = (need[k] || 0) + 1; if (has(need)) { pick = DISHES[d].ing.slice(); break; } }
    if (!pick) { const unk = Object.keys(DISHES).filter(d => !p.known.includes(d) && DISHES[d].ing.length <= 3).find(d => { const need = {}; for (const k of DISHES[d].ing) need[k] = (need[k] || 0) + 1; return has(need); }); pick = unk && Math.random() < 0.6 ? DISHES[unk].ing.slice() : ings.slice(0, 1 + (Math.random() * Math.min(3, ings.length) | 0)); }
    yield* walkTo(cf.x + 0.5, cf.y + 0.5, 2.5);
    if (!s.buildings.get(cf.id).working) { send({ t: 'insert', id: cf.id, item: 'wood', n: Math.min(6, p.inv.wood || 0) }); yield* wait(0.5); }
    const D = DISHES[s.matchDish(pick)] || MYSTERY;
    yield* wait((D.time || 10) + 2);
    let r = Math.random(), q = 0; for (let k = 0; k < 4; k++) { r -= P.cookQ[k]; if (r <= 0) { q = k; break; } }
    p.lastCook = -9; send({ t: 'cook', id: cf.id, ings: pick, q, kiss: q === 3 && Math.random() < 0.3 ? 1 : 0 }); act('cook'); first('cook');
  }
  function* fish() {
    if (!(p.inv.rod > 0)) return;
    const wi = nearestWater(); if (wi < 0) return;
    const wx = wi % W, wy = wi / W | 0;
    // stand on land near the water
    let sx = p.x, sy = p.y; for (let r = 1; r < 6; r++) { let ok = false; for (let a = 0; a < 12; a++) { const x = Math.round(wx + Math.cos(a / 12 * TAU) * r), y = Math.round(wy + Math.sin(a / 12 * TAU) * r); if (inb(x, y) && s.terrain[y * W + x] < TER.WATER) { sx = x + 0.5; sy = y + 0.5; ok = true; break; } } if (ok) break; }
    if (!(yield* walkTo(sx, sy, 0.8, 80))) return;
    first('fish');
    for (let k = 0; k < 5 && !night(); k++) {
      yield* wait(5 + Math.random() * 5);
      act('fish-cast');
      if (Math.random() > P.fishOK) { R.fishMiss = (R.fishMiss || 0) + 1; continue; }
      const L = skL(s.sk(p, 'fishing')), roll = Math.random();
      const kind = roll < 0.1 ? 2 : roll < (L >= 5 ? 0.45 : 0.3) ? 1 : 0;
      s.lastFish = 0; p.lastFish = -9; send({ t: 'fish', x: wx, y: wy, kind, perfect: P.crit > 0 && Math.random() < 0.4 ? 1 : 0 });
    }
  }
  function* defend() {
    yield* walkTo(home.x, home.y, 3, 60);
    const end = s.time + 8;
    while (s.time < end && p.dead <= 0) {
      const f = foes(10).sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y))[0];
      if (!f) { yield* wait(0.5); continue; }
      if (p.hp < p.maxhp * 0.45 && (p.lastMed || 0) < s.time - 1) { p.lastMed = s.time; if (p.inv.medkit > 0) { send({ t: 'use', item: 'medkit' }); act('medkit'); } else if (p.inv.glowfin > 0) send({ t: 'use', item: 'glowfin' }); }
      if (p.hp < p.maxhp * 0.25 && P.crit > 0) { const a = Math.atan2(p.y - f.y, p.x - f.x), sp = T.playerSpeed * s.speedMul(p) * DT; p.x = clamp(p.x + Math.cos(a) * sp, 2, W - 2); p.y = clamp(p.y + Math.sin(a) * sp, 2, W - 2); act('retreat'); yield; continue; }
      if (dist(p.x, p.y, f.x, f.y) > 1.4 && !(p.inv.blaster && (p.clip || p.inv.ammo))) { const d = dist(p.x, p.y, f.x, f.y), sp = Math.min(d - 1, T.playerSpeed * s.speedMul(p) * DT); p.a = Math.atan2(f.y - p.y, f.x - p.x); p.x += Math.cos(p.a) * sp; p.y += Math.sin(p.a) * sp; yield; continue; }
      const alive = s.enemies.has(f.id);
      yield* fightTick(f);
      if (alive && !s.enemies.has(f.id)) { R.kills[f.type] = (R.kills[f.type] || 0) + 1; }
    }
  }
  // ---------------------------------------------------------- the brain
  const GOALS = [
    ['repair', () => s.repairCost && Object.keys(p.eq).some(sl => s.durOf(p, p.eq[sl]) < 0.35 && has(s.repairCost(p, p.eq[sl]) || {})) && !!bld('workbench'), function* () { const wb = bld('workbench'); yield* walkTo(wb.x + 0.5, wb.y + 0.5, 3); for (const sl of Object.keys(p.eq)) if (s.durOf(p, p.eq[sl]) < 0.35) { const hit = P.crit > 0 && Math.random() < 0.6; send({ t: 'repair', slot: sl, fine: P.crit > 0 ? 1 : 0, hit: hit ? 1 : 0 }); act('repair'); yield* wait(1); } }],
    ['stash', () => s.carryLoad(p) > s.carryCap(p) * 0.95 && !!bld('pod'), function* () { const pod = bld('pod'); yield* walkTo(pod.x + 1, pod.y + 1, 2.5); send({ t: 'deposit', id: pod.id }); act('deposit'); first('stash'); yield* wait(0.3); }],
    ['campfire', () => !bld('campfire'), function* () { yield* ensure({ wood: 5, stone: 4 }); yield* craft('campfire'); yield* place('campfire', 2, 2); }],
    ['workbench', () => !bld('workbench') && !!bld('campfire'), function* () { yield* ensure({ wood: 12, stone: 6 }); yield* craft('workbench'); yield* place('workbench', -3, 3); }],
    ['pick_iron', () => !s.gearOf(p).pick && !!bld('workbench'), function* () { yield* ensure({ iron_plate: 12, wood: 4 }); yield* craft('gear', 2); yield* craft('pick_iron'); first('pick_iron'); }],
    ['rod', () => !(p.inv.rod > 0) && s.time > 400, function* () { yield* ensure({ copper_plate: 1, wood: 4 }); yield* craft('wire'); yield* craft('rod'); first('rod'); }],
    ['gloves', () => !p.eq.hands && (p.inv.hide || 0) >= 2 && !!bld('workbench'), function* () { yield* ensure({ copper_plate: 1 }); yield* craft('wire'); yield* craft('gloves'); first('gloves'); }],
    ['pack', () => !p.eq.back && (p.inv.hide || 0) >= 5 && (p.inv.bone || 0) >= 2 && !!bld('workbench'), function* () { yield* craft('pack_hide'); first('pack'); }],
    ['boots', () => !p.eq.feet && (p.inv.hide || 0) >= 3 && (p.inv.scrap || 0) >= 2 && !!bld('workbench'), function* () { yield* craft('boots'); first('boots'); }],
    ['armor', () => !p.eq.body && (p.inv.hide || 0) >= 6 && (p.inv.wire || 0) >= 2 && !!bld('workbench'), function* () { yield* craft('armor_leather'); first('armor'); }],
    ['shelter', () => !bld('shelter') && !!bld('campfire') && s.wx && (s.wx.season === 'winter' || s.wx.season === 'autumn'), function* () { yield* ensure({ wood: 14 }); if ((p.inv.hide || 0) < 4) return; yield* craft('shelter'); yield* place('shelter', 3, 1); first('shelter'); }],
    ['fur_coat', () => s.wx && s.wx.season === 'winter' && p.eq.body !== 'fur_coat' && !(p.inv.fur_coat > 0) && (p.inv.hide || 0) >= 14 && (p.inv.bone || 0) >= 3 && !!bld('workbench'), function* () { yield* craft('fur_coat'); if (p.inv.fur_coat > 0) send({ t: 'equip', item: 'fur_coat' }); first('fur_coat'); }],
    // blueprint research, solved like a player would: likely materials first, narrow amounts by feedback
    ['research', () => !!bld('workbench') && s.time > 500 && !!rsTarget(), function* () {
      const id = rsTarget();
      const wb = bld('workbench'); yield* walkTo(wb.x + 0.5, wb.y + 0.5, 3);
      send({ t: 'rs_start', id }); yield* wait(0.5); if (!p.rs) return;
      const size = Object.keys(RECIPES[id].in).filter(k => !IT[k].gear).length;
      const base = IT[id].tier2 && RECIPES[IT[id].tier2] ? Object.keys(RECIPES[IT[id].tier2].in) : [];
      const like = k => (base.includes(k) ? 3 : 0) + (['hide', 'bone', 'wire', 'iron_plate', 'steel', 'crystal', 'copper_plate', 'scrap', 'alum', 'quartz', 'gold', 'gear', 'circuit'].includes(k) ? 1 : 0);
      let n = 0;
      while (p.rs && p.rs.id === id && n < 12) {
        // everything learned so far comes from the server's record of tries (it persists between visits)
        const st = {}, ruled = new Set();
        for (const k in p.rs.hints) st[k] = { lo: p.rs.hints[k], hi: p.rs.hints[k] };
        for (const t of p.rs.tries) for (const k in t.fb) { const f = t.fb[k], v = t.g[k];
          if (f === 'no') { ruled.add(k); continue; }
          st[k] = st[k] || { lo: 1, hi: 30 };
          if (f === 'ok') st[k] = { lo: v, hi: v }; else if (f.startsWith('more')) st[k].lo = Math.max(st[k].lo, v + 1); else st[k].hi = Math.min(st[k].hi, v - 1);
        }
        const g = {}; for (const k in st) if (p.inv[k] > 0) g[k] = Math.round((st[k].lo + st[k].hi) / 2);
        const cands = Object.keys(p.inv).filter(k => p.inv[k] > 0 && IT[k] && !IT[k].gear && !IT[k].b && !IT[k].food && !ruled.has(k) && !(k in st) && k !== 'schematic').sort((a, b) => like(b) - like(a) || p.inv[b] - p.inv[a]);
        for (const k of cands) { if (Object.keys(g).length >= size + 1) break; g[k] = 3; }
        if (!Object.keys(g).length) break;
        const before = p.rs.tries.length;
        send({ t: 'rs_try', g }); n++; act('rs_try'); yield* wait(1);
        if (p.rs && p.rs.tries.length === before) break;   // refused (moved away / out of a material)
      }
      if (p.bp.includes(id)) { first('bp:' + id); R.bpTries = (R.bpTries || []).concat(R.rsN[id] + n); } else R.rsN[id] = (R.rsN[id] || 0) + n;
    }],
    ['board', () => !bld('board') && !!bld('workbench') && s.time > 300, function* () { yield* ensure({ wood: 10, iron_plate: 2 }); yield* craft('board'); yield* place('board', 0, 5); }],
    ['bounty', () => !!bld('board') && s.life && s.life.bounties.some(b => { const d = BOUNTIES.find(x => x.id === b.id); return d.kind === 'give' && (p.inv[d.item] || 0) >= Math.min(b.need - b.have, 5); }), function* () { const bd = bld('board'); yield* walkTo(bd.x + 0.5, bd.y + 0.5, 3); s.life.bounties.forEach((b, i) => send({ t: 'bounty_give', i })); act('bounty'); yield* wait(1); }],
    ['tier2', () => !!bld('workbench') && T2.some(t2ok), function* () { const k = T2.find(t2ok); if (!k) return; yield* craft(k); const v = Object.keys(p.inv).find(i => qBase(i) === k && p.inv[i] > 0); if (v) send({ t: 'equip', item: v }); first('tier2:' + k); }],
    ['tanning_rack', () => !bld('tanning_rack') && !!bld('workbench') && (p.inv.hide || 0) >= 4, function* () { yield* ensure({ wood: 12, stone: 4 }); yield* craft('tanning_rack'); yield* place('tanning_rack', 3, -2); }],
    ['tan', () => !!bld('tanning_rack') && (p.inv.hide || 0) >= 8 && (p.inv.leather || 0) < 8, function* () { yield* craft('leather', 2); first('tan'); }],
    ['leather_cap', () => !p.eq.head && !!bld('tanning_rack') && s.sk(p, 'leatherworking') >= 10 && (p.inv.leather || 0) >= 3, function* () { yield* ensure({ wire: 1 }); yield* craft('leather_cap'); const v = Object.keys(p.inv).find(i => qBase(i) === 'leather_cap' && p.inv[i] > 0); if (v) send({ t: 'equip', item: v }); first('leather_cap'); }],
    ['cabin', () => P.careful && !bld('cabin') && s.time > 1800 && (p.inv.hide || 0) >= 6 && (p.inv.iron_plate || 0) >= 4, function* () { yield* ensure({ wood: 40, stone: 20 }); if (!has({ hide: 6, iron_plate: 4 })) return; yield* craft('cabin'); yield* place('cabin', -6, -3); first('cabin'); }],
    ['bed', () => !!bld('cabin') && !bld('bed') && (p.inv.hide || 0) >= 6 && !!bld('workbench'), function* () { yield* ensure({ wood: 10 }); yield* craft('bed'); const c = bld('cabin'); yield* place('bed', c.x - home.x, c.y - home.y + 3); first('bed'); }],
    ['spec', () => Object.keys(SPECS).some(k => s.sk(p, k) >= SPEC_AT && !(p.spec || {})[k]), function* () { const k = Object.keys(SPECS).find(k => s.sk(p, k) >= SPEC_AT && !(p.spec || {})[k]); const o = SPECS[k][Math.random() * SPECS[k].length | 0]; send({ t: 'spec', sk: k, k: o.k }); first('spec:' + k); yield; }],
    ['gem', () => !!bld('workbench') && s.sk(p, 'crafting') >= 20 && (p.inv.geode || 0) >= 2 && !Object.keys(GEMS).some(g => p.inv[g] > 0), function* () { yield* ensure({ wood: 6 }); yield* craft('gem_amber'); first('gem'); }],
    ['socket', () => Object.keys(GEMS).some(g => p.inv[g] > 0) && Object.keys(p.eq).some(sl => s.socketsOf && s.socketsOf(p.eq[sl]) > ((p.sock || {})[p.eq[sl]] || []).filter(Boolean).length), function* () {
      const sl = Object.keys(p.eq).find(sl => s.socketsOf(p.eq[sl]) > ((p.sock || {})[p.eq[sl]] || []).filter(Boolean).length), k = p.eq[sl], cur = (p.sock || {})[k] || [];
      let i = 0; while (cur[i]) i++; send({ t: 'socket', slot: sl, i, gem: Object.keys(GEMS).find(g => p.inv[g] > 0) }); first('socket'); yield; }],
    ['hollow', () => P.careful && !night() && s.clock < T.day * 0.45 && s.night >= 3 && !!p.eq.body && p.maxhp >= 110 && p.hp > p.maxhp * 0.9 && s.life && s.life.hollow && !s.life.hollow.none && s.time - (R.lastHollow || -1e9) > 1500, function* () { yield* hollowRun(); }],
    ['learn2', () => p.disc.length < 2 && (p.inv.herb || 0) >= 6 && (p.inv.mushroom || 0) >= 3 && !!bld('campfire') && s.time > 600, function* () { const cf = bld('campfire'); yield* walkTo(cf.x + 0.5, cf.y + 0.5, 2); yield* wait(1); send({ t: 'learn', d: 'huntcraft' }); first('learn:huntcraft'); }],
  ];
  R.rsN = {};
  // research what you could build: the base item is worn and you carry the materials (a player can see the item's description)
  const rsTarget = () => BP_LOCKED.find(id => !p.bp.includes(id) && RECIPES[id] && (!IT[id].tier2 || hasB(IT[id].tier2)) && Object.keys(RECIPES[id].in).every(k => IT[k].gear ? hasB(k) : (p.inv[k] || 0) >= RECIPES[id].in[k] + 2));
  const T2 = ['wolf_hood', 'plated_armor', 'trail_boots', 'grip_gloves', 'crystal_charm', 'bone_talisman'];
  const hasB = k => Object.values(p.eq).some(v => qBase(v) === k) || Object.keys(p.inv).some(i => qBase(i) === k && p.inv[i] > 0);
  const t2ok = k => !(p.eq[IT[k].gear] && IT[p.eq[IT[k].gear]] && IT[p.eq[IT[k].gear]].magic) && (!BP_LOCKED.includes(k) || p.bp.includes(k)) && !hasB(k) && Object.keys(RECIPES[k].in).every(i => IT[i].gear ? hasB(i) : (p.inv[i] || 0) >= RECIPES[k].in[i]);
  const ACTS = { mine, salvage, scavenge, hunt, cook, fish, forage: function* () { const i = nearestTile(r => r === BERRY || (RES[r] && RES[r].forage)); if (i >= 0) yield* harvestTile(i, 3); } };
  let lastAct = null;
  function* brain() {
    for (;;) {
      if (s.lost != null) { R.lost = true; return; }
      if (p.dead > 0) { yield; continue; }
      if (p.hunger < 55 && eatBest()) { yield* wait(0.5); continue; }
      if (p.hp < p.maxhp * 0.4 && p.inv.medkit > 0) { send({ t: 'use', item: 'medkit' }); act('medkit'); }
      if (p.warm != null && p.warm < 25 && bld('campfire') && !foes(5).length) { const cf = bld('campfire'), t0 = s.time; R.cur = 'warm'; act('warmup'); yield* walkTo(cf.x + 0.5, cf.y + 0.5, 1.8); if (!cf.working && ((p.inv.coal || 0) >= 2 || (p.inv.wood || 0) >= 2)) { send({ t: 'insert', id: cf.id, item: (p.inv.coal || 0) >= 2 ? 'coal' : 'wood', n: 5 }); act('refuel'); } while (p.warm < 70 && s.time - t0 < 30 && !foes(5).length && p.dead <= 0) yield* wait(1); R.task.warm = (R.task.warm || 0) + s.time - t0; continue; }
      if (night() || dusk()) { R.cur = 'night'; const t0 = s.time; yield* defend(); R.task.night = (R.task.night || 0) + s.time - t0; continue; }
      if (foes(6).length) { yield* defend(); continue; }
      if (p.hunger < 55) { const t0 = s.time; yield* (ING_LIST.some(k => p.inv[k] > 0) && bld('campfire') ? cook() : ACTS.forage()); R.task.food = (R.task.food || 0) + s.time - t0; continue; }
      if (p.warm != null && p.warm < 35 && bld('campfire')) { const cf = bld('campfire'), t0 = s.time; R.cur = 'warm'; act('warmup'); yield* walkTo(cf.x + 0.5, cf.y + 0.5, 1.8); if (!cf.working) { const f = (p.inv.coal || 0) >= 2 ? 'coal' : 'wood'; if ((p.inv[f] || 0) < 2) yield* ensure({ wood: 6 }); yield* walkTo(cf.x + 0.5, cf.y + 0.5, 1.8); send({ t: 'insert', id: cf.id, item: (p.inv.coal || 0) >= 2 ? 'coal' : 'wood', n: 5 }); act('refuel'); } while (p.warm < 90 && s.time - t0 < 45 && !foes(6).length && p.dead <= 0) yield* wait(1); R.task.warm = (R.task.warm || 0) + s.time - t0; continue; }
      const g = GOALS.find(([, c]) => c());
      if (g && (Math.random() < 0.7 || g[0] === 'repair')) { R.cur = 'goal'; const t0 = s.time; yield* g[2](); R.task['goal:' + g[0]] = (R.task['goal:' + g[0]] || 0) + s.time - t0; continue; }
      // choose an activity; variety-seeking players avoid repeating
      const opts = ['mine', 'salvage', 'scavenge', 'hunt', 'mine', 'scavenge'];
      if (p.inv.rod > 0) opts.push('fish');
      if (bld('campfire') && ING_LIST.filter(k => p.inv[k] > 0).length >= 2) opts.push('cook', 'cook');
      let a = opts[Math.random() * opts.length | 0];
      if (a === lastAct && Math.random() < P.variety) a = opts[Math.random() * opts.length | 0];
      lastAct = a;
      R.cur = a; const t0 = s.time; yield* ACTS[a](); R.cur = null; R.task[a] = (R.task[a] || 0) + s.time - t0;
      if (s.time - t0 < 0.2) yield;
    }
  }
  // ------------------------------------------------------------ run loop
  const B = brain();
  const total = T.firstDayBonus + cycles * (T.day + T.night);
  let nextSnap = 0, lastUp = 0, dead = false, maxGap = [0, 0];
  let overT = 0, n = 0;
  while (s.time < total && s.lost == null) {
    B.next();
    s.tick(DT);
    for (const k in p.inv) if (!IT[k]) { R.badKey = R.badKey || [k, Math.round(s.time), R.cur, JSON.stringify(p.queue && p.queue.slice(0, 2))]; delete p.inv[k]; }
    if (p.warm != null && p.dead <= 0) { if (p.warm < 25) R.freezeT = (R.freezeT || 0) + DT; if (p.warm <= 0) R.frozenT = (R.frozenT || 0) + DT; if (p.wet > 50) R.wetT = (R.wetT || 0) + DT; R.wxSeen = R.wxSeen || {}; R.wxSeen[s.wx.k] = (R.wxSeen[s.wx.k] || 0) + DT; }
    if (++n % 3 === 0) {
      const out = s.flush().get(1) || [];
      for (const m of out) {
        if (m.t === 's') for (const e of m.ev) { if (e[0] === 'nightT') (R.nightTypes = R.nightTypes || []).push(Object.keys(NIGHT_TYPES)[e[1]]); if (e[0] === 'broke' && e[1] === 1) R.broke = (R.broke || 0) + 1; if (e[0] === 'bounty') R.bountiesDone = (R.bountiesDone || 0) + 1; if (e[0] === 'toast' && /suppl|herd|Meteor/i.test(e[1])) (R.dayEvents = R.dayEvents || []).push(e[1].slice(0, 12)); } if (m.t === 's') for (const e of m.ev) if (e[0] === 'skup' && e[1] === 1) { R.ups.push([Math.round(s.time), e[2], e[3], R.cur]); if (s.time - lastUp > maxGap[0]) maxGap = [Math.round(s.time - lastUp), Math.round(lastUp)]; lastUp = s.time; }
        if (m.t === 'msg' && m.text) { const k = m.text.replace(/\d+/g, '#').slice(0, 90); R.msgs[k] = (R.msgs[k] || 0) + 1; }
      }
    }
    if (p.dead > 0 && !dead) {
      R.deaths++; dead = true; R.deathAt = (R.deathAt || []).concat(Math.round(s.time));
      const foes = [...s.enemies.values()].filter(e => dist(e.x, e.y, p.x, p.y) < 6 && EN[e.type].hostile !== false).map(e => EN[e.type].n.split(' ').pop() + (e.elite ? '*' : ''));
      const why = p.warm != null && p.warm <= 0 ? 'frozen' : p.hunger <= 0 ? 'starved' : foes.length ? foes.sort().join('+') : (p.heat >= 100 ? 'heat' : 'other');
      R.deathWhy = R.deathWhy || {}; const k = (s.isNight ? 'night:' : 'day:') + why.slice(0, 40); R.deathWhy[k] = (R.deathWhy[k] || 0) + 1;
      R.deathCtx = (R.deathCtx || []).concat(`${Math.round(s.time / 60)}m n${s.night} ${R.cur} hp${p.maxhp} arm${Math.round(s.gsv(p, 'armor') * 100)} ${why} d=${Math.round(dist(p.x, p.y, W / 2, W / 2))}`).slice(-12);
    } else if (p.dead <= 0) dead = false;
    if (s.carryLoad(p) > s.carryCap(p)) overT += DT;
    if (s.time >= nextSnap) {
      nextSnap += 60;
      R.timeline.push({ t: Math.round(s.time / 60), night: s.night, isNight: s.isNight, hp: Math.round(p.hp), maxhp: p.maxhp, hunger: Math.round(p.hunger), carry: s.carryLoad(p) + '/' + s.carryCap(p), sk: Object.fromEntries(Object.entries(p.sk).filter(([, v]) => v)), eq: Object.values(p.eq).join(','), pet: p.pet ? 1 : 0 });
    }
  }
  R.objDone = s.objDone != null ? s.objDone : (s.obj ? s.obj.i : null); R.nights = s.night; R.overloadedPct = Math.round(100 * overT / s.time); R.maxDrySpell = maxGap; R.final = { sk: p.sk, inv: p.inv, eq: p.eq, disc: p.disc, known: p.known, stats: s.stats, time: Math.round(s.time) };
  R.walked = Math.round(R.walked || 0);
  const jr = Object.values(p.jr || {}).reduce((a, l) => a + l.length, 0);
  R.extra = s.life ? { renown: s.life.renown, campLv: s.campLv(), journal: jr + '/' + JOURNAL_TOTAL, pois: s.life.pois.filter(o => o.found).map(o => o.k).join(','), nights: R.nightTypes, events: R.dayEvents, badKey: R.badKey, broke: R.broke || 0, season: s.wx && s.wx.season, freezeS: Math.round(R.freezeT || 0), frozenS: Math.round(R.frozenT || 0), wetS: Math.round(R.wetT || 0), wx: Object.fromEntries(Object.entries(R.wxSeen || {}).map(([k, v]) => [k, Math.round(v / 60)])), bp: p.bp ? p.bp.length : 0, bpTries: R.bpTries, rs: p.rs && { id: p.rs.id, t: p.rs.tries.slice(-4), h: p.rs.hints }, quality: Object.values(p.eq).concat(Object.keys(p.inv).filter(k => IT[k] && IT[k].base)).map(k => k.includes('~') ? k.split('~')[1] : '1').join(''), bountiesDone: R.bountiesDone || 0, titles: (p.titles || []).join(','), spec: p.spec, hollow: R.hollow, leatherLv: Math.round(s.sk(p, 'leatherworking')), elemLv: Math.round(s.sk(p, 'elementalism')), store: !!(R.actions && R.actions.deposit) ? R.actions.deposit : 0, heir: Object.fromEntries(Object.entries(p.heir || {}).filter(([, v]) => v >= 1).map(([k, v]) => [k, +v.toFixed(1)])), comfort: p.comfort || 0, rolls: R.rolls || 0, heavies: R.heavies || 0, dur: Object.fromEntries(Object.values(p.eq).map(k => [k, Math.round(s.durOf(p, k) * 100)])) } : null;
  return R;
}
