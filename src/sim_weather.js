// ============================================================================
// Host simulation: weather, temperature and seasons.
//   Season      from the host's real date; late in a season it's more extreme.
//   Weather     fronts every few minutes, weighted by season, forecast 30 s
//               ahead. Storms throw lightning; snow and blizzards slow you.
//   Body        warmth (cold), heat (heatwaves) and wetness per player.
//               Fire, shelter and warm gear keep you alive; being wet and out
//               at night in a blizzard will not.
//   World       forage and animals follow the season; winter brings more
//               wolves; rain makes forage grow.
// ============================================================================
(() => {
const P = Sim.prototype;
const wrap = (name, fn) => { const orig = P[name]; P[name] = function (...a) { return fn.call(this, orig, ...a); }; };
const wpick = obj => { let t = 0; for (const k in obj) t += obj[k]; let r = Math.random() * t; for (const k in obj) { r -= obj[k]; if (r <= 0) return k; } return Object.keys(obj)[0]; };
const SNOWY = new Set(['snow', 'blizzard']);
const realNight = () => { const h = new Date().getHours(); return h >= 21 || h < 6; };

Object.assign(P, {
  initWeather() {
    const d = new Date(), season = this.seasonOverride || seasonOf(d);
    this.wx = { k: this.wxOverride || (season === 'winter' ? 'snow' : 'clear'), season, depth: seasonDepth(d), t: 0, next: 60 + Math.random() * 60, nextK: null, temp: 0 };
    this.wx.temp = this.airTemp();
    this.wxDirty = true;
  },
  airTemp() {
    const W_ = this.wx, S = SEASONS[W_.season], swing = Math.sin(Math.PI * clamp(W_.depth, 0, 1));
    let t = S.base + (W_.season === 'winter' ? -3 * swing : W_.season === 'summer' ? 4 * swing : 0);
    t += WEATHER[W_.k].temp;
    if (this.isNight) t += WARM.night + (W_.k === 'clear' ? -3 : 0);
    if (realNight()) t += WARM.realNight;
    return Math.round(t * 10) / 10;
  },
  seasonOf() { return this.wx ? this.wx.season : 'summer'; },
  // where is it dry and out of the wind?
  shelterAt(x, y) {
    for (const b of this.buildings.values()) {
      if (b.type !== 'shelter' && b.type !== 'pod' && b.type !== 'cabin') continue;
      const [cx, cy] = bcenter(b); if (dist(cx, cy, x, y) < (b.type === 'shelter' ? 2.2 : 2.6)) return true;
    }
    if (this.life) for (const o of this.life.pois) if ((o.k === 'tower' || o.k === 'hunter' || o.k === 'shaft') && dist(o.x, o.y, x, y) < 2.4) return true;
    const i = (y | 0) * W + (x | 0);
    for (const j of [i, i - 1, i + 1, i - W, i + W]) if (this.salv && this.salv[j] === 'cabin') return true;
    return false;
  },
  fireNear(p) { if (p.cozy) return true; for (const b of this.buildings.values()) if (b.type === 'campfire' && b.working && dist(b.x + 0.5, b.y + 0.5, p.x, p.y) < 4.5) return true; return false; },
  // a short-lived travel bonus for Athletics in heavy snow
  travelMul() { return this.wx && SNOWY.has(this.wx.k) ? 1.6 : 1; },
  forageMul() { return this.wx && this.wx.season === 'winter' ? 1.3 : 1; },
  wxSpeed(p) {
    const w = WEATHER[this.wx.k]; let m = w.speed;
    if (m < 1) { let soften = 0; if (this.sk(p, 'athletics') >= 50) soften += 0.5; if (this.eqHas(p, 'trail_boots')) soften += 0.3; m = 1 - (1 - m) * Math.max(0, 1 - soften); }
    if (p.warm < 25) m *= 0.85; else if (p.warm < 50) m *= 0.95;
    if (p.heat > 60) m *= 0.9;
    return m;
  },
  // ------------------------------------------------------ lightning ---
  lightning() {
    const ps = [...this.players.values()].filter(p => p.dead <= 0); if (!ps.length) return;
    const p = ps[Math.random() * ps.length | 0], a = Math.random() * TAU, d = 2 + Math.random() * 12;
    const x = clamp(p.x + Math.cos(a) * d, 2, W - 2), y = clamp(p.y + Math.sin(a) * d, 2, W - 2);
    this.ev(['boltWarn', r100(x), r100(y)]);
    this.later(1.3, () => {
      this.ev(['boltHit', r100(x), r100(y)]);
      for (const o of this.players.values()) if (o.dead <= 0 && dist(o.x, o.y, x, y) < 1.7 && !this.shelterAt(o.x, o.y)) { this.hurtPlayer(o, 22, 'env'); this.send(o.id, { t: 'msg', text: 'Lightning! Find shelter during storms.' }); }
      for (const e of this.enemies.values()) if (dist(e.x, e.y, x, y) < 1.7) this.hurtEnemy(e, 60, null);
      const i = (y | 0) * W + (x | 0);
      if (this.res[i] === TREE) { this.res[i] = 0; this.amt[i] = 0; this.ev(['tile', i, 0, 0]); }
    });
  },
});

// ------------------------------------------------------------ lifecycle ---
wrap('newWorld', function (orig, seed) { orig.call(this, seed); this.initWeather(); });
wrap('load', function (orig, s) { const r = orig.call(this, s); this.initWeather(); return r; });
wrap('welcome', function (orig, pid) { const m = orig.call(this, pid); m.wx = this.wxView(); return m; });
P.wxView = function () { const w = this.wx; return { k: w.k, season: w.season, temp: w.temp, nextK: w.nextK, inS: Math.max(0, Math.round(w.next - w.t)) }; };

// ------------------------------------------------------------ the sky ---
wrap('tickAmbient', function (orig, dt) {
  const b0 = this.tm.berry, g0 = this.tm.graze;
  orig.call(this, dt);
  const w = this.wx; if (!w) return;
  const S = SEASONS[w.season];
  // the season paces forage regrowth and animal spawns (rain makes things grow)
  if (this.tm.berry > b0) this.tm.berry /= Math.max(0.1, S.forage * (w.k === 'rain' ? 1.5 : 1));
  if (this.tm.graze > g0) this.tm.graze /= Math.max(0.1, S.animals * (w.k === 'blizzard' ? 0.3 : 1));
  // fronts
  w.t += dt;
  if (!w.nextK && w.next - w.t <= WX_WARN && !this.wxOverride) {
    const wts = {}; for (const k of WX_LIST) { const v = WEATHER[k].w[w.season]; if (v && k !== w.k) wts[k] = v; }
    // storms follow rain, blizzards follow snow: weather builds instead of flickering
    if (w.k === 'rain' && wts.storm) wts.storm *= 1.5; if (w.k === 'snow' && wts.blizzard) wts.blizzard *= 1.5;
    if (w.k === 'storm') wts.rain = (wts.rain || 0) + 30; if (w.k === 'blizzard') wts.snow = (wts.snow || 0) + 30;
    w.nextK = wpick(wts);
    const N_ = WEATHER[w.nextK], bad = N_.temp <= -4 || N_.wet >= 1.5 || w.nextK === 'heat';
    this.toast(`${N_.icon} ${N_.n} coming in ${WX_WARN} seconds${bad ? (w.nextK === 'heat' ? ': find shade and drop the furs.' : ': find shelter or a fire!') : '.'}`, bad ? 'bad' : '');
    this.wxDirty = true;
  }
  if (w.t >= w.next) {
    if (w.nextK) w.k = w.nextK;
    w.nextK = null; w.t = 0; w.next = WX_FRONT[0] + Math.random() * (WX_FRONT[1] - WX_FRONT[0]);
    if (this.isNight && w.k === 'heat') w.k = 'clear';
    this.ev(['wx', WX_LIST.indexOf(w.k)]);
    this.wxDirty = true;
  }
  // the temperature drifts toward its target
  this.wxT = (this.wxT || 0) - dt;
  if (this.wxT <= 0) {
    this.wxT = 2;
    const target = this.airTemp();
    w.temp = Math.round((w.temp + (target - w.temp) * 0.25) * 10) / 10;
    if (Math.abs(w.temp - (this.wxSent || 0)) >= 0.5) { this.wxSent = w.temp; this.wxDirty = true; }
    // the real date can roll over into a new season during a long session
    if (!this.seasonOverride && seasonOf(new Date()) !== w.season) { w.season = seasonOf(new Date()); this.toast(`${SEASONS[w.season].icon} ${SEASONS[w.season].n} has arrived.`, 'big'); this.wxDirty = true; }
  }
  if (w.k === 'storm') { this.boltT = (this.boltT || 8) - dt; if (this.boltT <= 0) { this.boltT = 5 + Math.random() * 9; this.lightning(); } }
});
// winter nights bring bigger packs
wrap('spawnWave', function (orig, n, scale) { return orig.call(this, n, (scale || 1) * (this.wx ? SEASONS[this.wx.season].wolves : 1)); });

// --------------------------------------------------------- your body ---
wrap('tickPlayers', function (orig, dt) {
  orig.call(this, dt);
  const w = this.wx; if (!w) return;
  const Wd = WEATHER[w.k];
  for (const p of this.players.values()) {
    if (p.warm == null) { p.warm = 100; p.wet = 0; p.heat = 0; }
    if (p.dead > 0) { p.warm = Math.max(p.warm, 60); p.wet = 0; p.heat = 0; continue; }
    const sh = this.shelterAt(p.x, p.y), fire = this.fireNear(p), gs = this.gs(p), hot = w.temp > 25;
    // wetness
    if (!sh && Wd.wet) p.wet = Math.min(100, p.wet + Wd.wet * (1 - Math.min(0.9, gs.dry || 0)) * dt * 2);
    else p.wet = Math.max(0, p.wet - (fire ? 8 : sh ? 1.5 : w.k === 'heat' ? 2.5 : 0.7) * dt);
    // feels-like temperature
    let feels = w.temp + (fire ? WARM.fire : 0) + (gs.warmth || 0) * WARM.gear + (p.wet / 100) * WARM.wet;
    if (sh) feels += hot ? -6 : WARM.shelter;
    if (SNOWY.has(w.k) && !sh) feels -= 3;          // wind
    if (this.time - (p.lastCombat || -99) < 4) feels += 6;   // fighting keeps you warm
    feels += (p.dogWarm || 0) + (p.homeWarm || 0) + (p.poiWarm || 0);                          // a dog curled up beside you
    p.feels = Math.round(feels);
    // cold
    const toughSlow = this.sk(p, 'toughness') >= 30 ? 0.9 : 1;
    // a fire always warms you; a roof halves the chill; otherwise the cold takes minutes, not seconds
    let dw = fire ? 4 : (feels - WARM.comfy) * 0.035;
    if (dw < 0) { dw *= toughSlow; if (sh) dw *= 0.5; dw = Math.max(dw, -0.5); }
    p.warm = clamp(p.warm + Math.min(dw, 4) * dt, 0, 100);
    // heat (heatwaves in the sun, wearing furs)
    const hf = w.temp + (fire ? 6 : 0) + (gs.warmth || 0) * 1.2;      // heat: air temperature plus how bundled up you are
    if (hf > 31 && !sh) p.heat = Math.min(100, p.heat + (hf - 31) * 0.08 * dt); else p.heat = Math.max(0, p.heat - (sh ? 4 : 2) * dt);
    // what it does to you
    if (p.warm <= 0) { p.coldT = (p.coldT || 0) + dt; if (p.coldT >= 2) { p.coldT = 0; this.hurtPlayer(p, 2, 'env'); } }
    if (p.heat >= 100) { p.heatT = (p.heatT || 0) + dt; if (p.heatT >= 3) { p.heatT = 0; this.hurtPlayer(p, 1, 'env'); } }
    // enduring the cold toughens you
    if (p.warm < 50) { p.endureT = (p.endureT || 0) + dt; if (p.endureT >= 15) { p.endureT = 0; this.skillUp(p, 'toughness', p.warm < 25 ? 70 : 50, 0.4); } }
    // warnings, not spam
    const state = p.warm <= 0 ? 'frozen' : p.warm < 25 ? 'freezing' : p.warm < 50 ? 'chilly' : p.heat > 60 ? 'hot' : 'ok';
    if (state !== p.wxState) {
      const worse = state !== 'ok' && ['ok', 'chilly', 'freezing', 'frozen'].indexOf(state) > ['ok', 'chilly', 'freezing', 'frozen'].indexOf(p.wxState || 'ok') || state === 'hot';
      if (worse && this.time - (p.wxMsgT || -99) > 10) {
        p.wxMsgT = this.time;
        this.send(p.id, { t: 'msg', text: { chilly: 'You\'re getting cold. A fire, a shelter or warmer clothes would help.', freezing: 'You\'re freezing! You\'re slowed and hungrier. Get to a fire or under a roof.', frozen: 'The cold is hurting you! Get warm NOW.', hot: 'You\'re overheating. Find shade and take off the furs.' }[state] });
      }
      p.wxState = state;
    }
    p.shelt = sh ? 1 : 0; p.byFire = fire ? 1 : 0;
  }
});
wrap('speedMul', function (orig, p) { return orig.call(this, p) * (this.wx && p.warm != null ? this.wxSpeed(p) : 1); });
wrap('hungerMul', function (orig, p) { let m = orig.call(this, p); if (p.warm != null) { if (p.warm < 25) m *= 1.4; else if (p.warm < 50) m *= 1.15; if (p.heat > 60) m *= 1.2; } return m; });
wrap('classView', function (orig, p) {
  const v = orig.call(this, p);
  v.warm = Math.round(p.warm == null ? 100 : p.warm); v.wet = Math.round(p.wet || 0); v.heat = Math.round(p.heat || 0);
  v.feels = p.feels == null ? 15 : p.feels; v.shelt = p.shelt || 0; v.byFire = p.byFire || 0;
  return v;
});
wrap('flush', function (orig) {
  if (this.wxDirty && this.wx) { this.wxDirty = false; const m = Object.assign({ t: 'wx' }, this.wxView()); for (const p of this.players.values()) this.send(p.id, m); }
  return orig.call(this);
});
})();
