// ============================================================================
// Client: worn gear and carry weight.
// ============================================================================
(() => {
const C = Client.prototype;
const wrap = (name, fn) => { const orig = C[name]; C[name] = function (...a) { return fn.call(this, orig, ...a); }; };
wrap('onMsg', function (orig, m) {
  if (m.t === 'eq') {
    const revealed = !!(this.gs && this.gs.reveal), now = !!(m.gs && m.gs.reveal);
    this.eq = m.eq || {}; this.gs = m.gs || {};
    if (revealed !== now && Draw2D.miniImg) Draw2D.buildMini();
    UI.eqChanged && UI.eqChanged(); return;
  }
  return orig.call(this, m);
});
wrap('onClass', function (orig, m) { this.carry = m.carry; return orig.call(this, m); });
wrap('onClassEvent', function (orig, e, now) {
  if (e[0] === 'equip') { if (e[1] === this.me) SFX.play('pick', 0.7); return; }
  if (e[0] === 'skup' && e[1] === this.me && e[2] === 'scavenging' && e[3] === 50 && Draw2D.miniImg) Draw2D.buildMini();
  return orig.call(this, e, now);
});
wrap('key', function (orig, code, down, e) {
  if (down && this.ready && code === 'KeyI') { UI.toggleChar(); return; }
  return orig.call(this, code, down, e);
});
Object.assign(C, {
  equip(k) { this.send({ t: 'equip', item: k }); },
  unequip(s) { this.send({ t: 'unequip', slot: s }); },
  drop(k, n) { this.send({ t: 'drop', item: k, n }); },
});
})();
