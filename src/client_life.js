// ============================================================================
// Client: the long game. Camp & bounties, journal, gear durability,
// expedition sites, night types, daytime events, geode pockets.
// ============================================================================
(() => {
const C = Client.prototype;
const wrap = (name, fn) => { const orig = C[name]; C[name] = function (...a) { return fn.call(this, orig, ...a); }; };
const R = v => v / 100;
const NT = Object.keys(NIGHT_TYPES);

wrap('onWelcome', function (orig, m) {
  this.camp = m.life || { renown: 0, lv: 0, bounties: [], markers: [] };
  this.pois = m.pois || []; this.towerAt = null;
  this.dur = {}; this.jr = {}; this.pockets = new Set();
  return orig.call(this, m);
});
wrap('onMsg', function (orig, m) {
  switch (m.t) {
    case 'life': this.dur = m.dur || {}; this.jr = m.jr || {}; UI.lifeChanged && UI.lifeChanged(); return;
    case 'camp': { const lv0 = this.camp && this.camp.lv; this.camp = m; UI.campChanged && UI.campChanged(lv0); return; }
    case 'pois': this.pois = m.pois || []; this.towerAt = m.tower; if (Draw2D.miniImg) Draw2D.buildMini(); return;
    case 'pockets': this.pockets = new Set(m.l || []); return;
    case 'jr': UI.journalEntry && UI.journalEntry(m); return;
  }
  return orig.call(this, m);
});
wrap('onClass', function (orig, m) { this.prot = m.prot; this.rested = m.rested; return orig.call(this, m); });
wrap('onClassEvent', function (orig, e, now) {
  const me = this.me;
  switch (e[0]) {
    case 'site': this.salv && this.salv.set(e[1], e[2]); return;
    case 'nightT': this.nightType = NT[e[1]]; return;
    case 'meteor': { const x = R(e[1]), y = R(e[2]); Render.meteorFx && Render.meteorFx(x, y); const v = this.vol(x, y); SFX.play('collapse', Math.max(0.25, v)); return; }
    case 'dropFx': { const x = R(e[1]), y = R(e[2]); Render.dropFx && Render.dropFx(x, y); SFX.play('discover', 0.6); return; }
    case 'poi': { const o = this.pois[e[1]]; if (o) { o.found = 1; Render.poiFx && Render.poiFx(o.x, o.y); } if (e[2] === me) SFX.play('discover'); return; }
    case 'pocket': this.pockets && this.pockets.delete(e[1]); if (Render.pocketFx) Render.pocketFx(e[1]); return;
    case 'repair': { const x = R(e[2]), y = R(e[3]); Render.repairFx && Render.repairFx(x, y, e[4]); if (e[1] === me) SFX.play(e[4] ? 'discover' : 'brace'); return; }
    case 'broke': if (e[1] === me) SFX.play('fail'); return;
    case 'prot': if (e[1] === me) SFX.play('ding'); return;
    case 'bounty': SFX.play('catch', 0.7); return;
    case 'camplv': SFX.play('discover'); return;
  }
  return orig.call(this, e, now);
});
wrap('key', function (orig, code, down, e) {
  if (down && this.ready && code === 'KeyJ') { UI.toggleJournal(); return; }
  return orig.call(this, code, down, e);
});
Object.assign(C, {
  repair(slot, fine, hit) { this.send({ t: 'repair', slot, fine: fine ? 1 : 0, hit: hit ? 1 : 0 }); },
  bountyGive(i) { this.send({ t: 'bounty_give', i }); },
  durOf(k) { const v = this.dur && this.dur[k]; return v == null ? 1 : v; },
  jrCount() { return Object.values(this.jr || {}).reduce((a, l) => a + l.length, 0); },
  // a hidden spot near the fire lookout shows on the minimap
  towerSees(i) { const t = this.towerAt; return !!t && dist(i % W + 0.5, (i / W | 0) + 0.5, t[0], t[1]) < 40; },
});
})();
