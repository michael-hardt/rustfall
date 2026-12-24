// ============================================================================
// Client: mastery. Blueprint research, quality crafts, dodges, magic focus.
// ============================================================================
(() => {
const C = Client.prototype;
const wrap = (name, fn) => { const orig = C[name]; C[name] = function (...a) { return fn.call(this, orig, ...a); }; };
const MAGIC_ITEM = { elementalism: 'focus', mending: 'verdant' };
wrap('onWelcome', function (orig, m) { this.bp = []; this.rs = null; return orig.call(this, m); });
wrap('onMsg', function (orig, m) {
  if (m.t === 'bps') { const n = (this.bp || []).length; this.bp = m.bp || []; if (this.bp.length !== n) UI.invChanged && UI.invChanged(); return; }
  if (m.t === 'rs') { this.rs = m; UI.rsData && UI.rsData(m); return; }
  return orig.call(this, m);
});
wrap('onClassEvent', function (orig, e, now) {
  const me = this.me, R = v => v / 100;
  if (e[0] === 'dodge') { if (e[1] === me) { UI.dmgNum(R(e[2]), R(e[3]), 'DODGE', '#9ad0ff'); SFX.play('ting', 0.6); } return; }
  if (e[0] === 'quality') { if (e[1] === me) { const k = ITEM_LIST[e[2]]; UI.toast(`✨ ${IT[k].n}!`, 'good'); SFX.play(e[3] >= 4 ? 'win' : 'discover'); } return; }
  if (e[0] === 'bpLearn') { if (e[1] === me) SFX.play('discover'); return; }
  return orig.call(this, e, now);
});
// magic abilities only answer while the focus is worn
wrap('canUse', function (orig, id) {
  const A = ABILITIES[id]; if (!orig.call(this, id)) return false;
  const k = A && MAGIC_ITEM[A.d]; return !k || Object.values(this.eq || {}).some(v => qBase(v) === k);
});
Object.assign(C, {
  knowsBp(id) { return !BP_LOCKED.includes(id) || (this.bp || []).includes(id); },
  rsStart(id) { this.send({ t: 'rs_start', id }); },
  rsTry(g) { this.send({ t: 'rs_try', g }); },
  rsHint() { this.send({ t: 'rs_hint' }); },
});
})();
