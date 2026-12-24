// ============================================================================
// Client: the Deep Hollow, boss fights and their warnings.
// ============================================================================
(() => {
const C = Client.prototype;
const wrap = (name, fn) => { const orig = C[name]; C[name] = function (...a) { return fn.call(this, orig, ...a); }; };
wrap('onWelcome', function (orig, m) { this.hollow = m.hollow || null; this.boss = null; return orig.call(this, m); });
wrap('onMsg', function (orig, m) {
  if (m.t === 'hollow') { this.hollow = m.h; return; }
  if (m.t === 'boss') { this.boss = m.id ? m : null; return; }
  return orig.call(this, m);
});
C.inHollow = function (x = this.px, y = this.py) { const H = this.hollow; return !!H && x >= H.ox && y >= H.oy && x < H.ox + HOLLOW.size && y < H.oy + HOLLOW.size; };
wrap('onClassEvent', function (orig, e, now) {
  const R = v => v / 100, me = this.me;
  switch (e[0]) {
    case 'bossUp': SFX.play('horn', 0.8); Render.shake && Render.shake(0.4); return;
    case 'bossRage': { const en = this.enemies.get(e[1]); if (en) Render.ring(en.x, en.y, 0.3, 4, '#ff4020', 1, 0.8, 0.2); SFX.play('horn', 0.6); return; }
    case 'bossCall': SFX.play('bark', 0.7); return;
    case 'bslam': Render.telegraph && Render.telegraph(R(e[1]), R(e[2]), R(e[3]), e[4] / 100, '#ff3020'); return;
    case 'bslamHit': Render.slamFx && Render.slamFx(R(e[1]), R(e[2]), R(e[3])); if (this.near(R(e[1]), R(e[2]), 18)) { SFX.play('thunder', 0.5); Render.shake && Render.shake(0.5); } return;
    case 'bcharge': { const en = this.enemies.get(e[1]); if (en && Render.chargeLine) Render.chargeLine(en.x, en.y, R(e[2]), R(e[3]), e[4] / 100); if (this.near(en ? en.x : 0, en ? en.y : 0, 20)) SFX.play('bite', 0.7); return; }
    case 'bmolo': { const en = this.enemies.get(e[1]); Render.telegraph && Render.telegraph(R(e[2]), R(e[3]), R(e[4]), e[5] / 100, '#ff9020'); if (en && Render.lob) Render.lob(en.x, en.y, R(e[2]), R(e[3]), e[5] / 100); return; }
    case 'bfire': Render.fireZone && Render.fireZone(R(e[1]), R(e[2]), R(e[3]), e[4] / 10); if (this.near(R(e[1]), R(e[2]), 18)) SFX.play('sizzle', 0.7); return;
    case 'bossDown': Render.lootFountain && Render.lootFountain(R(e[1]), R(e[2])); SFX.play('win', 1); return;
    case 'poiLoot': Render.lootFountain && Render.lootFountain(R(e[1]), R(e[2]), 0.5); SFX.play('pick', 0.7); return;
    case 'rope': if (e[1] === me) SFX.play('swing', 0.6); return;
  }
  return orig.call(this, e, now);
});
})();

// nearby storage counts toward crafting
(() => {
const C = Client.prototype, _m = C.onMsg;
C.onMsg = function (m) { if (m.t === 'nearst') { this.nearSt = m.inv || {}; return; } return _m.call(this, m); };
})();
