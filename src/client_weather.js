// ============================================================================
// Client: weather, temperature and seasons.
// ============================================================================
(() => {
const C = Client.prototype;
const wrap = (name, fn) => { const orig = C[name]; C[name] = function (...a) { return fn.call(this, orig, ...a); }; };
wrap('onWelcome', function (orig, m) { this.wx = m.wx || { k: 'clear', season: 'summer', temp: 15 }; this.body = { warm: 100, wet: 0, heat: 0, feels: 15 }; return orig.call(this, m); });
wrap('onMsg', function (orig, m) {
  if (m.t === 'wx') { const was = this.wx && this.wx.season; this.wx = m; if (was && was !== m.season) Render.onSeason && Render.onSeason(); return; }
  return orig.call(this, m);
});
wrap('onClass', function (orig, m) {
  const r = orig.call(this, m);
  if (m.warm != null) this.body = { warm: m.warm, wet: m.wet, heat: m.heat, feels: m.feels, shelt: m.shelt, byFire: m.byFire };
  return r;
});
wrap('onClassEvent', function (orig, e, now) {
  const R = v => v / 100;
  switch (e[0]) {
    case 'wx': { const k = WX_LIST[e[1]]; if (this.wx) this.wx.k = k; UI.toast(`${WEATHER[k].icon} ${WEATHER[k].n}`, ''); if (k === 'storm') SFX.play('thunder', 0.5); return; }
    case 'boltWarn': Render.boltWarn && Render.boltWarn(R(e[1]), R(e[2])); return;
    case 'boltHit': { const x = R(e[1]), y = R(e[2]); Render.boltHit && Render.boltHit(x, y); const d = dist(x, y, this.px, this.py); SFX.play('thunder', clamp(1.2 - d / 25, 0.15, 1)); return; }
  }
  return orig.call(this, e, now);
});
})();
