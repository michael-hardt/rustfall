// ============================================================================
// Client: companion dogs. Mirrors dogs from snapshots, click a dog to pet or
// feed it, N sends yours sniffing, U opens the dog panel.
// ============================================================================
(() => {
const C = Client.prototype;
const wrap = (name, fn) => { const orig = C[name]; C[name] = function (...a) { return fn.call(this, orig, ...a); }; };
const ST = ['idle', 'walk', 'run', 'sit', 'lie', 'happy', 'sniff', 'point', 'fight', 'ko', 'stay'];
wrap('onWelcome', function (orig, m) { this.dogs = new Map(); this.myDog = null; this.dogFinds = []; return orig.call(this, m); });
wrap('onSnap', function (orig, m) {
  const r = orig.call(this, m);
  if (!this.dogs) this.dogs = new Map();
  const now = performance.now(), seen = new Set();
  for (const [id, owner, bi, x, y, a, st, bark, trust] of m.dg || []) {
    seen.add(id);
    let d = this.dogs.get(id);
    if (!d) { d = mkInterp({ id }, x / 100, y / 100); this.dogs.set(id, d); }
    else setInterp(d, x / 100, y / 100, now);
    Object.assign(d, { owner, breed: DOG_BREED_LIST[bi] || 'beagle', a: a / 100, st: ST[st] || 'idle', bark, trust, name: (m.dn || {})[id] || '' });
  }
  for (const id of [...this.dogs.keys()]) if (!seen.has(id)) this.dogs.delete(id);
  return r;
});
wrap('update', function (orig, dt) { const r = orig.call(this, dt); if (this.dogs) { const now = performance.now(); for (const d of this.dogs.values()) stepInterp(d, now); } return r; });
wrap('onMsg', function (orig, m) {
  if (m.t === 'dog') { this.myDog = m.d; UI.dogChanged && UI.dogChanged(); return; }
  return orig.call(this, m);
});
wrap('onClassEvent', function (orig, e, now) {
  const R = v => v / 100, me = this.me, d = this.dogs && this.dogs.get(e[1]);
  switch (e[0]) {
    case 'dogbark': if (d) { Render.dogBark && Render.dogBark(d); if (this.near(d.x, d.y, 20)) SFX.play('bark', e[2] ? 0.7 : 0.4); if (e[2] && d.owner === me) Render.marker(R(e[3]), R(e[4]), '#ff6040'); } return;
    case 'dogfeed': if (d) { Render.burst(d.x, 0.4, d.y, 5, IT[ITEM_LIST[e[2]]].c, 0.8, 1.2, -4, 0.5); if (this.near(d.x, d.y, 14)) SFX.play('eat', 0.5); } return;
    case 'dogpet': if (d) { Render.dogHearts && Render.dogHearts(d); if (this.near(d.x, d.y, 10)) SFX.play('happy', 0.5); } return;
    case 'dogjoin': if (e[1] === me) { SFX.play('win', 0.8); UI.toggleDog && setTimeout(() => UI.toggleDog(true), 600); } return;
    case 'dogperk': if (e[1] === me) { SFX.play('discover'); UI.dogChanged && UI.dogChanged(); } return;
    case 'dogsniff': if (d) { Render.dogSniffFx && Render.dogSniffFx(d); if (this.near(d.x, d.y, 14)) SFX.play('sniff', 0.6); } return;
    case 'dogfind': if (e[1] === me) { this.dogFinds.push({ x: R(e[2]), y: R(e[3]), kind: e[4], t: now + 90000 }); Render.marker(R(e[2]), R(e[3]), '#ffd060'); SFX.play('bark', 0.7); } return;
    case 'dogfetch': if (d) { Render.burst(d.x, 0.3, d.y, 6, '#ffe0a0', 0.8, 1.4, -4, 0.6); if (d.owner === me) SFX.play('pick', 0.6); } return;
    case 'dogbite': if (this.near(R(e[2]), R(e[3]), 16)) { Render.burst(R(e[2]), 0.5, R(e[3]), 4, '#fff', 1.2, 1, -4, 0.3); SFX.play('bite', 0.5); } return;
    case 'dogko': if (d && this.near(d.x, d.y, 20)) SFX.play('whine', 0.7); return;
    case 'dogsave': SFX.play('win', 0.6); return;
    case 'dogstray': this.strayAt = { x: R(e[1]), y: R(e[2]), t: now + 120000 }; SFX.play('whine', 0.4); return;
  }
  return orig.call(this, e, now);
});
// clicking a dog: pet yours, feed a stray (or yours, holding Shift)
wrap('specialClick', function (orig, ti, tx, ty) {
  if (this.dogs) {
    let best = null, bd = 1.0;
    for (const d of this.dogs.values()) { const dd = dist(d.x, d.y, this.mx, this.my); if (dd < bd) { bd = dd; best = d; } }
    if (best) {
      if (dist(best.x, best.y, this.px, this.py) > 3) { UI.toast('Get closer to the dog.'); return true; }
      if (!best.owner || (best.owner === this.me && this.keys.ShiftLeft)) this.send({ t: 'dog_feed', id: best.id });
      else if (best.owner === this.me) this.send({ t: 'dog_pet', id: best.id });
      else UI.toast(`${best.name || 'The dog'} wags its tail at you.`);
      return true;
    }
  }
  return orig ? orig.call(this, ti, tx, ty) : false;
});
wrap('key', function (orig, code, down, e) {
  if (down && this.ready && !UI.anyPanel()) {
    if (code === 'KeyN') { if (this.myDog) this.send({ t: 'dog_cmd', c: e.shiftKey ? 'stay' : 'sniff' }); else UI.toast('You don\'t have a dog yet. Strays turn up in the wild from day 2: feed one to befriend it.'); return; }
  }
  if (down && this.ready && code === 'KeyU') { UI.toggleDog && UI.toggleDog(); return; }
  return orig.call(this, code, down, e);
});
Object.assign(C, {
  dogFeed(item) { if (this.myDog) this.send({ t: 'dog_feed', id: this.myDog.id, item }); },
  dogName(name) { this.send({ t: 'dog_name', name }); },
  dogCmd(c) { this.send({ t: 'dog_cmd', c }); },
});
})();
