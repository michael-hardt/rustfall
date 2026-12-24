// ============================================================================
// Client: character investment. Titles/marks broadcast, sockets & specs,
// commissions, and the dodge roll (Space) and heavy swing (hold right mouse
// in open ground with the multitool, release to strike).
// ============================================================================
(() => {
const C = Client.prototype;
const wrap = (name, fn) => { const orig = C[name]; C[name] = function (...a) { return fn.call(this, orig, ...a); }; };
wrap('onWelcome', function (orig, m) {
  this.ident = m.ident || {}; this.comm = m.comm || [];
  this.ch = { titles: [], title: null, deeds: {}, sock: {}, heir: {}, spec: {}, sig: {}, comfort: 0, kit: 0, cabin: false };
  this.heavyC = 0; this.roll = null; this.rollCdT = 0;
  return orig.call(this, m);
});
wrap('onMsg', function (orig, m) {
  if (m.t === 'ident') { this.ident = m.p; return; }
  if (m.t === 'comm') { this.comm = m.list; UI.commChanged && UI.commChanged(); return; }
  if (m.t === 'char') { this.ch = m; UI.charChanged && UI.charChanged(); return; }
  return orig.call(this, m);
});
wrap('onClassEvent', function (orig, e, now) {
  const me = this.me, p = this.players.get(e[1]);
  switch (e[0]) {
    case 'title': if (p) { Render.levelUp && Render.levelUp(p.x, p.y); if (e[1] === me) { SFX.play('win', 0.7); const T_ = TITLES[e[2]]; UI.banner ? UI.banner(`🏅 Title earned: ${T_.t}`, T_.how) : UI.toast(`🏅 Title earned: ${T_.t}`, 'good'); } } return;
    case 'socket': if (p) { Render.burst(p.x, 1.1, p.y, 10, IT[ITEM_LIST[e[2]]].c, 1, 1.4, -3, 0.6); if (e[1] === me) SFX.play('ting', 0.8); } return;
    case 'heir': if (p) { Render.ring && Render.ring(p.x, p.y, 0.2, 1.6, '#ffe8a0', 0.8, 0.9, 0.1); if (e[1] === me) SFX.play('discover'); } return;
    case 'spec': if (p) { Render.levelUp && Render.levelUp(p.x, p.y); if (e[1] === me) SFX.play('win', 0.6); } return;
    case 'commfill': if (e[1] === me) SFX.play('win', 0.6); else SFX.play('pick', 0.4); return;
    case 'roll': if (p && e[1] !== me) { p.rollT = now; p.rollA = e[2] / 100; } return;
    case 'heavy': if (p) { p.heavyT = now; if (e[1] !== me) p.a = e[2] / 100; const a = e[2] / 100, r = 1.2; Render.burst(p.x + Math.cos(a) * r, 0.2, p.y + Math.sin(a) * r, 8 + (e[3] / 10 | 0), '#d8c8a8', 1.4, 1.2, -6, 0.5); if (this.near(p.x, p.y, 18)) SFX.play('bite', 0.4 + e[3] / 200); } return;
  }
  return orig.call(this, e, now);
});
wrap('key', function (orig, code, down, e) {
  if (code === 'Space' && down && this.ready && !this.fishing && !UI.cooking && !Render.cine && !(e && e.repeat) && !UI.anyPanel()) { this.dodge(); this.keys[code] = down; return; }
  return orig.call(this, code, down, e);
});
Object.assign(C, {
  dodge() {
    const now = performance.now();
    if (this.dead || now < this.rollCdT || this.roll) return;
    let f = 0, st = 0;
    if (this.keys.KeyW || this.keys.ArrowUp) f += 1; if (this.keys.KeyS || this.keys.ArrowDown) f -= 1;
    if (this.keys.KeyA || this.keys.ArrowLeft) st -= 1; if (this.keys.KeyD || this.keys.ArrowRight) st += 1;
    const ya = this.yawAim != null ? this.yawAim : this.aim;
    let a = f || st ? Math.atan2(f * Math.sin(ya) + st * Math.cos(ya), f * Math.cos(ya) - st * Math.sin(ya)) : ya + Math.PI;  // no keys: hop back
    this.roll = { a, t: 0 }; this.rollCdT = now + ROLL.cd * 1000;
    const p = this.players.get(this.me); if (p) { p.rollT = now; p.rollA = a; }
    this.send({ t: 'roll', a }); SFX.play('swing', 0.35);
  },
  setTitle(id) { this.send({ t: 'title', id }); },
  socket(slot, i, gem) { this.send({ t: 'socket', slot, i, gem }); },
  unsocket(slot, i) { this.send({ t: 'unsocket', slot, i }); },
  pickSpec(sk, k) { this.send({ t: 'spec', sk, k }); },
  commPost(item, q, reward) { this.send({ t: 'comm_post', item, q, reward }); },
  commFill(id) { this.send({ t: 'comm_fill', id }); },
  commCancel(id) { this.send({ t: 'comm_cancel', id }); },
  heirOf(k) { const u = (this.ch && this.ch.heir && this.ch.heir[k]) || 0; return { u, t: heirTier(u) }; },
});
wrap('update', function (orig, dt) {
  // the roll moves you (the host trusts your position, like walking)
  if (this.roll && this.ready && !this.dead) {
    const R = this.roll, step = Math.min(dt, ROLL.time - R.t), sp = ROLL.dist / ROLL.time * step;
    for (const [dx, dy] of [[Math.cos(R.a) * sp, 0], [0, Math.sin(R.a) * sp]]) { const nx = this.px + dx, ny = this.py + dy; if (!this.blocked(nx, ny, 0.3)) { this.px = clamp(nx, 1.5, W - 1.5); this.py = clamp(ny, 1.5, W - 1.5); } }
    R.t += dt; if (R.t >= ROLL.time) { this.roll = null; this.mvT = 0; }
  }
  // heavy swing: charge with the right mouse on open ground, multitool out
  const canCharge = this.ready && !this.dead && this.rdown && this.tool !== 1 && !this.sel && !this.hoverB && !UI.anyPanel();
  if (canCharge) { this.heavyC += dt; if (this.heavyC >= HEAVY.charge && !this.heavyCue) { this.heavyCue = 1; SFX.play('ting', 0.3); } }
  else if (this.heavyC > 0) {
    if (this.heavyC >= HEAVY.charge && !this.dead) {
      const c = clamp((this.heavyC - HEAVY.charge) / (HEAVY.max - HEAVY.charge), 0, 1);
      this.send({ t: 'heavy', a: this.aim, c }); this.swingT = performance.now(); SFX.play('swing', 0.8);
    }
    this.heavyC = 0; this.heavyCue = 0;
  }
  return orig.call(this, dt);
});
})();
