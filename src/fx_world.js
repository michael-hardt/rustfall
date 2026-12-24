// ============================================================================
// Render: new expedition sites, the Deep Hollow's torchlit caves, bosses and
// their attack warnings (red ground = get out, or roll through it).
// ============================================================================
(() => {
const _reset = Render.onReset, _frame = Render.onFrame, _poi = Render.buildPoi, _enemy = Render.makeEnemy, _sync = Render.syncCreatures;
Object.assign(Render, {
  onReset() { if (_reset) _reset.call(this); this.tele = []; this.hollowSig = null; if (this.hollowG) { this.scene.remove(this.hollowG); this.hollowG = null; } this.caveAmt = 0; this.fireZones = []; },
  // a mesh remembers what it was built for: ids are reused after a load, so rebuild on a type change
  syncCreatures(time, dt) {
    for (const e of this.c.enemies.values()) { const o = this.eMeshes.get(e.id); if (o && (o.etype !== e.type || !!o.eliteRing !== !!(e.fl & 64))) { this.eGroup.remove(o.g); this.eMeshes.delete(e.id); } }
    return _sync.call(this, time, dt);
  },
  makeEnemy(type) { const r = this.makeEnemyX(type); r.etype = type; return r; },
  makeEnemyX(type) {
    const D = EN[type];
    if (!D.boss) return _enemy.call(this, type);
    const r = _enemy.call(this, D.model);
    r.g.scale.setScalar(D.scale);
    if (D.col) r.g.traverse(m => { if (m.isMesh && m.material && m.material.color && !m.material.transparent) { m.material = m.material.clone(); m.material.color.lerp(new THREE.Color(D.col), 0.45); } });
    if (type === 'scar') { // scars, a grey muzzle and a ruff of matted fur
      const scar = this.mat('#c8b8a8', { roughness: 1 });
      for (let k = 0; k < 3; k++) { const s = this.box(0.03, 0.18, 0.012, scar, 0.15, 0.55 + k * 0.05, 0.31 - k * 0.04); s.rotation.x = 0.5; r.g.add(s); }
      { const ruff = this.sph(0.33, this.mat('#3a2818', { roughness: 1 }), 0.25, 0.62, 0, 8); ruff.scale.set(0.7, 1, 1.25); r.g.add(ruff); }
    }
    if (type === 'warlord') { // a fur mantle, a helmet with horns
      r.g.add(this.cyl(0.18, 0.28, 0.16, this.mat('#7a5a3a', { roughness: 1 }), 0, 1.17, 0, 8));
      const helm = this.sph(0.135, this.metal('#5a5a60'), 0, 1.38, 0, 10); helm.scale.y = 0.8; r.g.add(helm);
      for (const sd of [-1, 1]) { const h = this.cone(0.03, 0.18, '#e8dcc0', -0.02, 1.48, sd * 0.12, 6); h.rotation.x = -sd * 0.7; r.g.add(h); }
    }
    const ring = new THREE.Mesh(this.geo('fxring0.12', () => new THREE.RingGeometry(0.88, 1, 72)), this.addMat('#ff4030', 0.5));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; ring.scale.setScalar(D.r * 2.2 / D.scale); r.g.add(ring); r.bossRing = ring;
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.textTex('☠ ' + D.n, '#ff8060'), depthTest: false, transparent: true }));
    tag.scale.set(1.2 / D.scale, 0.3 / D.scale, 1); tag.position.y = (D.model === 'brute' ? 0.95 : 1.75); tag.renderOrder = 8; tag.layers.set(1); r.g.add(tag);
    return r;
  },
  // --------------------------------------------------------- new sites ---
  buildPoi(o) {
    if (!['raiders', 'ranger', 'springs', 'sinkhole'].includes(o.k)) return _poi.call(this, o);
    const g = new THREE.Group(), add = (m, x = 0, y = 0, ry = 0) => { if (x || y) { m.position.x += x; m.position.z += y; } if (ry) m.rotation.y = ry; g.add(m); return m; };
    const wood = this.mat('#6a4a2e', { roughness: 0.95 }), dark = this.mat('#2a2420', { roughness: 1 }), rock = this.mat('#7a766e', { roughness: 0.95, flatShading: true });
    switch (o.k) {
      case 'raiders': {
        const tents = ['#6a5a3a', '#5a4a3a', '#7a3a2a'];
        for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + 0.4, t = this.cyl(0.02, 1.0, 1.25, this.mat(tents[k], { roughness: 1, side: THREE.DoubleSide }), Math.cos(a) * 2.4, 0.62, Math.sin(a) * 2.4, 4); t.rotation.y = a; g.add(t); }
        for (let k = 0; k < 5; k++) { const a = k * 1.3, c = this.box(0.45, 0.4, 0.45, this.mat(k % 2 ? '#6a5030' : '#4a5a3a'), Math.cos(a) * 1.4, 0.2, Math.sin(a) * 1.4 + 0.3); c.rotation.y = a; g.add(c); }
        g.add(this.cyl(0.22, 0.22, 0.55, this.metal('#3a3a3c'), 0, 0.28, 0, 10));          // fire barrel
        P_fire: { const fl = this.sph(0.16, new THREE.MeshBasicMaterial({ color: 0xff8a30, toneMapped: false }), 0, 0.62, 0, 6); g.add(fl); g.userData.flame = fl; }
        g.add(this.cyl(0.03, 0.03, 2.6, wood, -1.8, 1.3, -1.6, 5));
        const flag = this.box(0.02, 0.4, 0.6, this.mat('#a02020', { side: THREE.DoubleSide }), -1.8, 2.35, -1.3); g.add(flag); g.userData.flag = flag;
        for (const s of [-1, 1]) for (let k = 0; k < 4; k++) g.add(this.cyl(0.05, 0.06, 0.9, wood, 3.4 * s, 0.45, -1.5 + k, 5));   // palisade stakes
        break;
      }
      case 'ranger': {
        const plank = this.mat('#7a5a3a', { roughness: 0.9 }), roof = this.mat('#4a5a4a', { roughness: 0.8 });
        add(this.box(2.2, 1.5, 1.8, plank, 0, 0.9, 0));
        add(this.box(2.4, 0.08, 2.1, roof, 0, 1.75, 0)).rotation.z = 0.08;
        add(this.box(0.05, 0.9, 0.5, dark, 1.11, 0.6, 0));                                 // door
        add(this.box(0.05, 0.3, 0.4, this.mat('#a8c8d8', { roughness: 0.1, metalness: 0.4 }), 1.11, 1.1, 0.6));
        add(this.box(0.5, 0.3, 0.05, this.mat('#2a6a4a'), 1.12, 1.45, -0.3));            // sign
        add(this.cyl(0.03, 0.03, 2.4, this.metal('#888'), -0.8, 2.6, -0.6, 5));            // radio mast
        add(this.box(0.4, 0.8, 0.5, this.metal('#4a6a5a'), 1.5, 0.4, 0.9));                // the supply locker
        add(this.box(0.45, 0.05, 0.55, this.metal('#c8a040'), 1.5, 0.82, 0.9));
        for (let k = 0; k < 3; k++) add(this.box(0.6, 0.06, 0.25, wood, 1.6, 0.05 + k * 0.08, -0.4 + k * 0.03));
        break;
      }
      case 'springs': {
        const wat = new THREE.MeshStandardMaterial({ color: 0x5ac0d8, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.85 });
        for (const [x, z, r] of [[0, 0, 1.5], [1.6, 0.9, 0.8], [-1.2, 1.3, 0.7]]) {
          const pool = this.cyl(r, r * 0.9, 0.08, wat, x, 0.02, z, 16); g.add(pool);
          for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + x; const s = this.sph(0.18 + hash2(k, r * 10, 3) * 0.18, rock, x + Math.cos(a) * (r + 0.1), 0.06, z + Math.sin(a) * (r + 0.1), 5); s.scale.y = 0.55; g.add(s); }
        }
        g.userData.steam = [[0, 0, 1.5], [1.6, 0.9, 0.8], [-1.2, 1.3, 0.7]];
        break;
      }
      case 'sinkhole': {
        const hole = this.cyl(1.25, 0.6, 0.6, new THREE.MeshBasicMaterial({ color: 0x050403 }), 0, -0.26, 0, 14); g.add(hole);
        for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; const s = this.sph(0.22 + hash2(k, 1, 7) * 0.2, rock, Math.cos(a) * 1.45, 0.05, Math.sin(a) * 1.45, 5); s.scale.y = 0.5; g.add(s); }
        // a wooden frame and a rope down
        for (const s of [-1, 1]) { const l = this.cyl(0.05, 0.06, 1.9, wood, s * 0.75, 0.9, 0, 5); l.rotation.z = -s * 0.25; g.add(l); }
        const beam = this.cyl(0.05, 0.05, 1.7, wood, 0, 1.75, 0, 5); beam.rotation.z = Math.PI / 2; g.add(beam);
        g.add(this.cyl(0.02, 0.02, 2.4, this.mat('#c8b080', { roughness: 1 }), 0, 0.55, 0, 4));
        g.add(this.cyl(0.09, 0.09, 0.1, this.mat('#c8b080'), 0, 1.7, 0, 8));
        break;
      }
    }
    g.position.set(o.x, this.hAt(o.x, o.y), o.y);
    g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    return g;
  },
  // ---------------------------------------------------- the Deep Hollow ---
  buildHollow() {
    const c = this.c, H = c.hollow;
    if (this.hollowG) { this.scene.remove(this.hollowG); this.hollowG = null; }
    this.hollowTorches = [];
    if (!H) return;
    const G = new THREE.Group(), wood = this.mat('#5a3a22'), flameM = new THREE.MeshBasicMaterial({ color: 0xffa040, toneMapped: false });
    // torches along the room walls: a pole, a flame, a light
    HOLLOW.rooms.forEach((R, ri) => {
      const n = ri === HOLLOW.rooms.length - 1 ? 6 : 3;
      for (let k = 0; k < n; k++) {
        const a = k / n * TAU + ri, x = H.ox + R.c[0] + Math.cos(a) * (R.h[0] - 0.9), z = H.oy + R.c[1] + Math.sin(a) * (R.h[1] - 0.9);
        const y = this.hAt(x, z);
        G.add(this.cyl(0.035, 0.045, 1.2, wood, x, y + 0.6, z, 5));
        const f = this.sph(0.09, flameM, x, y + 1.25, z, 6); G.add(f);
        this.hollowTorches.push([x, z, 7, 0xff9a40, 0.8, 1.4]);
      }
    });
    // the entry: a rope hanging out of the dark, with a shaft of daylight
    const [ex, ez] = [H.ox + HOLLOW.rooms[0].c[0] + 0.5, H.oy + HOLLOW.rooms[0].c[1] + 0.5], ey = this.hAt(ex, ez);
    G.add(this.cyl(0.025, 0.025, 9, this.mat('#c8b080', { roughness: 1 }), ex, ey + 4.5, ez, 4));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.4, 12, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff4d0, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    beam.position.set(ex, ey + 6, ez); G.add(beam);
    // bones and old antlers in the lair
    const L = HOLLOW.rooms[3], bone = this.mat('#e0d4bc', { roughness: 0.8 });
    for (let k = 0; k < 10; k++) { const x = H.ox + L.c[0] + (hash2(k, 1, 4) - 0.5) * L.h[0] * 1.4, z = H.oy + L.c[1] + (hash2(k, 2, 4) - 0.5) * L.h[1] * 1.4; const b = this.cyl(0.03, 0.035, 0.5, bone, x, this.hAt(x, z) + 0.04, z, 5); b.rotation.set(Math.PI / 2, hash2(k, 3, 4) * 6, 0); G.add(b); }
    this.scene.add(G); this.hollowG = G; this.hollowEntry = [ex, ez];
  },
  // ------------------------------------------------------ boss warnings ---
  telegraph(x, z, r, dur, col) {
    const m = new THREE.Mesh(this.geo('teleDisc', () => new THREE.CircleGeometry(1, 40)), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false }));
    const rim = new THREE.Mesh(this.geo('teleRim', () => new THREE.RingGeometry(0.93, 1, 48)), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
    for (const o of [m, rim]) { o.rotation.x = -Math.PI / 2; o.position.set(x, this.hAt(x, z) + 0.07, z); o.scale.setScalar(r); o.renderOrder = 7; this.scene.add(o); }
    this.tele.push({ m, rim, t0: performance.now(), dur: dur * 1000, r });
  },
  chargeLine(x, z, a, len, dur) {
    const m = new THREE.Mesh(this.geo('teleBar', () => { const g = new THREE.PlaneGeometry(1, 1); g.translate(0.5, 0, 0); return g; }), new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.rotation.set(-Math.PI / 2, 0, -a); m.position.set(x, this.hAt(x, z) + 0.08, z); m.scale.set(len, 1.6, 1); m.renderOrder = 7; this.scene.add(m);
    this.tele.push({ m, t0: performance.now(), dur: dur * 1000 + 900, bar: true });
  },
  slamFx(x, z, r) {
    this.ring(x, z, 0.4, r, '#ffb080', 0.5, 0.9, 0.35);
    this.burst(x, 0.1, z, 40, '#8a7a64', 3.5, 2.5, -9, 0.9);
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; this.burst(x + Math.cos(a) * r * 0.8, 0.05, z + Math.sin(a) * r * 0.8, 2, '#5a4a3a', 1.5, 2, -9, 0.7); }
  },
  lob(x0, z0, x1, z1, dur) { this.lobs = this.lobs || []; this.lobs.push({ x0, z0, x1, z1, t0: performance.now(), dur: dur * 1000 }); },
  fireZone(x, z, r, dur) { this.fireZones.push({ x, z, r, until: performance.now() + dur * 1000 }); this.ring(x, z, 0.2, r, '#ff8020', 0.4, 0.9, 0.3); },
  lootFountain(x, z, s = 1) {
    this.ring(x, z, 0.3, 3 * s, '#ffe080', 1.2, 0.9, 0.15);
    for (let k = 0; k < 60 * s; k++) { const a = Math.random() * TAU; this.glowP(x + Math.cos(a) * 0.3, this.hAt(x, z) + 0.3, z + Math.sin(a) * 0.3, Math.random() < 0.5 ? '#ffd860' : '#fff4c0', { vx: Math.cos(a) * 1.5, vz: Math.sin(a) * 1.5, vy: 3 + Math.random() * 3, life: 1.6, float: false }); }
  },
  onFrame(dt, time) {
    if (_frame) _frame.call(this, dt, time);
    const c = this.c; if (!c || !c.ready) return;
    const sig = c.hollow ? c.hollow.ox + ',' + c.hollow.oy : '';
    if (sig !== this.hollowSig) { this.hollowSig = sig; this.buildHollow(); }
    const now = performance.now();
    // warnings: fill up, flash, vanish
    this.tele = this.tele.filter(T_ => {
      const k = (now - T_.t0) / T_.dur;
      if (k >= 1) { this.scene.remove(T_.m); if (T_.rim) this.scene.remove(T_.rim); return false; }
      if (T_.bar) T_.m.material.opacity = 0.25 + 0.25 * Math.sin(now / 60);
      else { T_.m.material.opacity = 0.12 + k * 0.4; T_.m.scale.setScalar(T_.r * (0.15 + 0.85 * Math.min(1, k * 1.3))); T_.rim.material.opacity = 0.6 + 0.4 * Math.sin(now / 50); }
      return true;
    });
    if (this.lobs) this.lobs = this.lobs.filter(L => { const k = (now - L.t0) / L.dur; if (k >= 1) return false; const x = lerp(L.x0, L.x1, k), z = lerp(L.z0, L.z1, k), y = lerp(this.hAt(L.x0, L.z0), this.hAt(L.x1, L.z1), k) + 1.4 + Math.sin(k * Math.PI) * 2.5; this.glowP(x, y, z, '#ffa040', { life: 0.3 }); return true; });
    this.fireZones = this.fireZones.filter(F => { if (now > F.until) return false; this.emit(50 * F.r, dt, () => { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * F.r; this.burst(F.x + Math.cos(a) * d, 0.05, F.z + Math.sin(a) * d, 1, Math.random() < 0.5 ? '#ff6020' : '#ffc040', 0.3, 2.2, 0, 0.6); }); return true; });
    // site life: steam from the springs, the raiders' fire and flag
    for (const g of this.poiGroups || []) {
      if (g.userData.steam && this.near(g.position.x, g.position.z, 50)) for (const [x, z, r] of g.userData.steam) this.emit(5 * r, dt, () => this.burst(g.position.x + x + (Math.random() - 0.5) * r, 0.1, g.position.z + z + (Math.random() - 0.5) * r, 1, '#f0f4f8', 0.2, 1.1, 0.25, 2.6, 'smoke'));
      if (g.userData.flame) { g.userData.flame.scale.setScalar(0.8 + Math.sin(time * 17) * 0.15 + Math.random() * 0.1); if (Math.random() < dt * 6) this.burst(g.position.x, 0.75, g.position.z, 1, '#ff9030', 0.2, 1.5, 0, 0.6); }
      if (g.userData.flag) g.userData.flag.rotation.y = Math.sin(time * 3) * 0.35;
    }
    for (const o of this.eMeshes.values()) if (o.bossRing) o.bossRing.rotation.z += dt * 1.5;
    // torches flicker inside the Hollow
    if (this.hollowTorches && c.inHollow && c.inHollow()) for (const t of this.hollowTorches) if (Math.random() < dt * 5) this.burst(t[0], 1.3, t[1], 1, '#ffa040', 0.15, 1.2, 0, 0.4);
  },
});
// lights: torches and fire zones join the light pool; the Hollow is a dark cave
const _ul = Render.updateLighting;
Render.updateLighting = function (time) {
  const c = this.c;
  const inside = !!(c && c.inHollow && c.inHollow());
  this.extraLights = (this.extraLights || []).filter(l => !l.hollow && !l.fire);
  if (inside && this.hollowTorches) for (const t of this.hollowTorches) { const l = t.slice(); l.hollow = true; this.extraLights.push(l); }
  for (const F of this.fireZones || []) { const l = [F.x, F.z, 6, 0xff7a30, 1.2, 0.8]; l.fire = true; this.extraLights.push(l); }
  _ul.call(this, time);
  if (!c) return;
  if (inside !== this.wasInside) { this.wasInside = inside; this.caveAmt = inside ? 0.85 : 0.15; }   // the rope climb is the transition
  this.caveAmt = lerp(this.caveAmt || 0, inside ? 1 : 0, 0.08);
  const k = this.caveAmt; if (k < 0.01) return;
  const cave = new THREE.Color('#14100c');
  this.scene.background.lerp(cave, k); this.scene.fog.color.lerp(cave, k);
  this.skyMat.uniforms.top.value.lerp(cave, k); this.skyMat.uniforms.bot.value.lerp(cave, k);
  this.scene.fog.near = lerp(this.scene.fog.near, 3, k); this.scene.fog.far = lerp(this.scene.fog.far, 24, k);
  this.hemi.intensity *= 1 - 0.75 * k; this.sun.intensity *= 1 - 0.85 * k;
  this.sunSprite.visible = this.sunSprite.visible && k < 0.5; this.stars.material.opacity *= 1 - k;
  if (this.clouds) this.clouds.visible = this.clouds.visible && k < 0.5;
  if (this.range) this.range.visible = k < 0.5;
  if (this.wxPts) { this.wxPts.rain.visible = this.wxPts.rain.visible && k < 0.5; this.wxPts.snow.visible = this.wxPts.snow.visible && k < 0.5; }
  this.flash.intensity = Math.max(this.flash.intensity, 25 * k);
};
})();
