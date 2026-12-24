// ============================================================================
// Render: professions. Campfire & workbench models, wreck sites, forage
// (instanced, regrowing), fishing bobber & line, the pan on the fire, and
// effects for crits, catches, cooking and salvage.
// ============================================================================
(() => {
const MUSH = RCODE.mushroom, HERB = RCODE.herb, SALV = RCODE.salvage;
const WATER_Y = -0.3;
const _reset = Render.onReset, _frame = Render.onFrame;

Object.assign(Render, {
  onReset() {
    if (_reset) _reset.call(this);
    const c = this.c;
    this.craftRoot = new THREE.Group(); this.world.add(this.craftRoot);
    this.salvGroups = new Map();
    // forage: instanced pools with a free list so tiles can regrow anywhere
    const m0 = new THREE.Matrix4().makeScale(0, 0, 0);
    const pool = (geo, mat, per, cap) => {
      const im = new THREE.InstancedMesh(geo, mat, per * cap);
      im.userData.own = true; im.userData.tiles = new Int32Array(per * cap).fill(-1); im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false;
      for (let k = 0; k < per * cap; k++) im.setMatrixAt(k, m0);
      im.setColorAt(0, new THREE.Color(1, 1, 1));
      this.craftRoot.add(im); this.resMeshes.push(im);
      return im;
    };
    const CAP = 320;
    this.forage = {
      [MUSH]: { per: 4, free: [...Array(CAP).keys()].reverse(), map: new Map(),
        parts: [pool(new THREE.CylinderGeometry(0.018, 0.024, 1, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), 4, CAP),
                pool(new THREE.SphereGeometry(1, 9, 5, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), 4, CAP)] },
      [HERB]: { per: 6, free: [...Array(CAP).keys()].reverse(), map: new Map(),
        parts: [pool(new THREE.ConeGeometry(0.03, 1, 4), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), 6, CAP),
                pool(new THREE.SphereGeometry(0.035, 6, 4), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, emissive: 0x111111 }), 6, CAP)] },
    };
    for (let i = 0; i < N; i++) { const r = c.res[i]; if (r === MUSH || r === HERB || r === SALV) this.onTile(i, true); }
    for (const f of Object.values(this.forage)) for (const im of f.parts) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    // fishing line + bobber
    this.fishLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(), V3(), V3()]), new THREE.LineBasicMaterial({ color: 0xe8e8e0, transparent: true, opacity: 0.8 }));
    this.fishLine.frustumCulled = false; this.fishLine.visible = false; this.craftRoot.add(this.fishLine);
    this.bobber = new THREE.Group();
    this.bobber.add(this.sph(0.06, this.mat('#e03020', { roughness: 0.4 }), 0, 0.02, 0, 8), this.sph(0.045, '#f4f4f0', 0, 0.07, 0, 8));
    this.bobber.visible = false; this.craftRoot.add(this.bobber);
    // cooking pan for the local cook
    this.pan = new THREE.Group();
    this.pan.add(this.cyl(0.24, 0.2, 0.06, this.metal('#2a2a2e'), 0, 0, 0, 16));
    const hd = this.box(0.32, 0.03, 0.05, this.metal('#1a1a1a'), 0.38, 0.02, 0); this.pan.add(hd);
    this.panFood = this.sph(0.12, new THREE.MeshStandardMaterial({ color: 0xa04030, roughness: 0.6 }), 0, 0.05, 0, 10); this.panFood.scale.set(1.2, 0.35, 0.9); this.pan.add(this.panFood);
    this.pan.visible = false; this.craftRoot.add(this.pan);
    this.cookAt = null;
  },

  // ------------------------------------------------------- custom tiles ---
  onTile(i, bulk) {
    if (!this.forage) return;
    const c = this.c, r = c.res[i], x = i % W, z = i / W | 0, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
    for (const code of [MUSH, HERB]) {
      const F = this.forage[code], slot = F.map.get(i);
      if (r === code && slot == null) {
        const s = F.free.pop(); if (s == null) continue;
        F.map.set(i, s);
        for (let n = 0; n < F.per; n++) {
          const ox = x + 0.2 + hash2(i, n, 41) * 0.6, oz = z + 0.2 + hash2(i, n, 43) * 0.6, y0 = this.hAt(ox, oz), k = s * F.per + n;
          if (code === MUSH) {
            const sc = 0.6 + hash2(i, n, 45) * 0.8, h = 0.12 * sc, red = hash2(i, 7, 47) < 0.25;
            m.compose(V3(ox, y0 + h / 2, oz), q.identity(), V3(sc, h, sc)); F.parts[0].setMatrixAt(k, m); F.parts[0].setColorAt(k, col.set('#ece4d4'));
            e.set((hash2(i, n, 49) - 0.5) * 0.4, 0, (hash2(i, n, 51) - 0.5) * 0.4); q.setFromEuler(e);
            m.compose(V3(ox, y0 + h, oz), q, V3(0.07 * sc, 0.05 * sc, 0.07 * sc)); F.parts[1].setMatrixAt(k, m);
            F.parts[1].setColorAt(k, col.set(red ? '#b83a2a' : n % 2 ? '#8a5a34' : '#a87448'));
          } else {
            const h = 0.18 + hash2(i, n, 53) * 0.22;
            e.set((hash2(i, n, 55) - 0.5) * 0.5, hash2(i, n, 57) * 6, (hash2(i, n, 59) - 0.5) * 0.5); q.setFromEuler(e);
            m.compose(V3(ox, y0 + h / 2, oz), q, V3(1, h, 1)); F.parts[0].setMatrixAt(k, m); F.parts[0].setColorAt(k, col.setHSL(0.27 + hash2(i, n, 61) * 0.06, 0.55, 0.32));
            const fl = n < 3;
            m.compose(V3(ox, y0 + h + 0.02, oz), q.identity(), fl ? V3(1, 1, 1) : V3(0, 0, 0)); F.parts[1].setMatrixAt(k, m);
            F.parts[1].setColorAt(k, col.set(['#f0f0ff', '#b080e0', '#ffe060'][(hash2(i, 3, 63) * 3) | 0]));
          }
          for (const im of F.parts) im.userData.tiles[k] = i;
        }
      } else if (r !== code && slot != null) {
        F.map.delete(i); F.free.push(slot);
        const zero = new THREE.Matrix4().makeScale(0, 0, 0);
        for (let n = 0; n < F.per; n++) for (const im of F.parts) { im.setMatrixAt(slot * F.per + n, zero); im.userData.tiles[slot * F.per + n] = -1; }
      } else continue;
      if (!bulk) for (const im of F.parts) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
      if (r !== code && slot != null && !bulk) this.burst(x + 0.5, 0.15, z + 0.5, 6, code === MUSH ? '#a07850' : '#6ab04a', 1.5, 1.5, 5, 0.5);
    }
    const sg = this.salvGroups.get(i);
    if (r === SALV && !sg) { const g = this.makeWreck(c.salv.get(i) || 'debris', i); this.salvGroups.set(i, g); this.craftRoot.add(g); this.resMeshes.push(g); }
    else if (r !== SALV && sg) {
      this.craftRoot.remove(sg); this.salvGroups.delete(i);
      const k = this.resMeshes.indexOf(sg); if (k >= 0) this.resMeshes.splice(k, 1);
      if (!bulk) this.burst(x + 0.5, 0.3, z + 0.5, 14, '#9a9aa0', 3, 2.5, 8, 0.8);
    }
  },
  makeWreck(kind, i) {
    const g = new THREE.Group(), x = i % W + 0.5, z = (i / W | 0) + 0.5;
    const white = this.mat('#d8d8d2', { roughness: 0.55, metalness: 0.35 }), alu = this.metal('#b8c0c8'), red = this.mat('#a83228', { roughness: 0.6 });
    const wood = this.mat('#7a5a38', { roughness: 0.95 }), dark = this.mat('#3a3a3c', { roughness: 0.8 }), glass = new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.1, metalness: 0.6 });
    const add = (o, rx = 0, ry = 0, rz = 0) => { o.rotation.set(rx, ry, rz); g.add(o); return o; };
    switch (kind) {
      case 'debris': { // scrap heap: rusted sheet metal, a drum and a tyre
        const rust = this.mat('#8a5a3a', { roughness: 0.9, metalness: 0.3 }), rust2 = this.mat('#6e4a34', { roughness: 0.95, metalness: 0.25 });
        add(this.box(0.6, 0.025, 0.4, rust, -0.05, 0.1, 0.05), 0.4, 0.4, 0.25);
        add(this.box(0.5, 0.025, 0.34, rust2, 0.12, 0.06, -0.18), -0.25, 1.3, 0.4);
        add(this.cyl(0.12, 0.12, 0.34, this.metal('#4a5a48'), -0.28, 0.12, -0.2, 9), Math.PI / 2 - 0.2, 0.6, 0);
        add(new THREE.Mesh(this.geo('tyre', () => new THREE.TorusGeometry(0.15, 0.06, 6, 12)), dark), Math.PI / 2 - 0.15, 0, 0).position.set(0.25, 0.06, 0.22);
        add(this.cyl(0.02, 0.02, 0.5, dark, -0.15, 0.12, 0.2, 5), 0, 0.4, 1.2);
        break;
      }
      case 'cockpit': { // a rusted-out pickup, nose in the brush
        const paint = this.mat('#5e7a8a', { roughness: 0.7, metalness: 0.3 }), rust = this.mat('#8a5a3a', { roughness: 0.9, metalness: 0.3 });
        const tr = new THREE.Group(); tr.rotation.set(0.04, 0, 0.06); g.add(tr);
        const ad = (o) => { tr.add(o); return o; };
        ad(this.box(0.95, 0.16, 0.48, rust, 0, 0.2, 0));
        ad(this.box(0.32, 0.18, 0.46, paint, 0.32, 0.37, 0));
        ad(this.box(0.3, 0.2, 0.44, paint, -0.02, 0.4, 0));
        ad(this.box(0.04, 0.15, 0.4, glass, 0.16, 0.44, 0)).rotation.z = 0.3;
        for (const sz of [-1, 1]) { ad(this.box(0.4, 0.12, 0.03, rust, -0.32, 0.33, sz * 0.23)); }
        for (const [wx, wz] of [[0.3, 0.25], [-0.3, 0.25], [0.3, -0.25], [-0.3, -0.25]]) { const wh = ad(this.cyl(0.11, 0.11, 0.07, dark, wx, 0.1, wz, 10)); wh.rotation.x = Math.PI / 2; }
        ad(this.box(0.03, 0.06, 0.4, this.metal('#9aa0a6'), 0.49, 0.24, 0));
        break;
      }
      case 'cargo': { // a freight crate under a weathered tarp
        add(this.box(0.55, 0.42, 0.55, wood, 0, 0.21, 0), 0, 0.3, 0.04);
        for (const yy of [0.08, 0.36]) add(this.box(0.57, 0.05, 0.57, dark, 0, yy, 0), 0, 0.3, 0.04);
        const tarp = this.box(0.62, 0.02, 0.5, this.mat('#4a6a5a', { roughness: 0.95, side: THREE.DoubleSide }), 0.05, 0.44, -0.04); add(tarp, 0.1, 0.3, 0.12);
        add(this.box(0.6, 0.02, 0.02, this.mat('#d8c8a0'), -0.1, 0.25, 0.12), 0.3, 0.8, -0.5);
        break;
      }
      case 'plane': { // an old logging truck, still loaded
        const paint = this.mat('#a8452e', { roughness: 0.75, metalness: 0.3 }), rust = this.mat('#7a5034', { roughness: 0.9, metalness: 0.3 }), log = this.mat('#6a4a2e', { roughness: 1 });
        const tr = new THREE.Group(); tr.rotation.z = 0.05; g.add(tr);
        const ad = (o) => { tr.add(o); return o; };
        ad(this.box(1.7, 0.1, 0.5, rust, -0.1, 0.2, 0));
        ad(this.box(0.42, 0.38, 0.52, paint, 0.62, 0.45, 0));
        ad(this.box(0.04, 0.2, 0.46, glass, 0.84, 0.52, 0)).rotation.z = 0.15;
        ad(this.box(0.25, 0.22, 0.5, paint, 0.92, 0.3, 0));
        for (const [wx, wz] of [[0.75, 0.27], [0.75, -0.27], [-0.25, 0.27], [-0.25, -0.27], [-0.6, 0.27], [-0.6, -0.27]]) { const wh = ad(this.cyl(0.13, 0.13, 0.08, dark, wx, 0.13, wz, 10)); wh.rotation.x = Math.PI / 2; }
        for (const [lz, ly] of [[-0.14, 0.33], [0.14, 0.33], [0, 0.55]]) { const l = ad(this.cyl(0.12, 0.13, 1.15, log, -0.42, ly, lz, 8)); l.rotation.z = Math.PI / 2; }
        for (const sx of [-0.92, 0.12]) for (const sz of [-1, 1]) ad(this.box(0.04, 0.55, 0.04, rust, sx, 0.48, sz * 0.24));
        g.scale.setScalar(1.15);
        break;
      }
      case 'cabin': {
        const log = this.mat('#6a4a2e', { roughness: 1 });
        add(this.box(0.9, 0.55, 0.06, log, 0, 0.28, -0.42)); add(this.box(0.06, 0.55, 0.9, log, -0.42, 0.28, 0)); add(this.box(0.06, 0.42, 0.9, log, 0.42, 0.21, 0));
        add(this.box(0.5, 0.35, 0.06, log, -0.18, 0.18, 0.42));
        add(this.box(0.18, 0.32, 0.03, dark, 0.2, 0.16, 0.43), 0, 0.5, 0);
        add(this.box(1.0, 0.04, 0.6, this.mat('#4a4440', { roughness: 1 }), 0, 0.68, -0.2), -0.55, 0, 0);
        add(this.box(1.0, 0.04, 0.6, this.mat('#4a4440', { roughness: 1 }), 0.1, 0.25, 0.3), 0.9, 0, 0.3);
        add(this.box(0.16, 0.8, 0.16, this.mat('#7a7470', { roughness: 1 }), -0.32, 0.4, -0.32));
        g.scale.setScalar(1.2);
        break;
      }
    }
    g.position.set(x, this.hAt(x, z), z); g.rotation.y = hash2(i, 1, 77) * TAU;
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.tile = i; } });
    return g;
  },

  // ---------------------------------------------------------- buildings ---
  makeCustomB(t, g, P, add) {
    if (t === 'campfire') {
      for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, s = this.sph(0.075, this.mat('#7a7672', { roughness: 1, flatShading: true }), Math.cos(a) * 0.3, 0.04, Math.sin(a) * 0.3, 5); s.scale.set(1, 0.7, 1.2); s.rotation.y = a; add(s); }
      for (let k = 0; k < 3; k++) { const l = this.cyl(0.045, 0.05, 0.5, this.mat('#5a3e26', { roughness: 1 }), 0, 0.12, 0, 6); l.rotation.set(Math.PI / 2 - 0.5, k * TAU / 3, 0); add(l); }
      P.coal = this.glowMat('#ff5010'); add(this.sph(0.12, P.coal, 0, 0.04, 0, 8)).scale.set(1.4, 0.4, 1.4);
      P.flames = [];
      const fm = [this.addMat('#ff6018', 0.85), this.addMat('#ffb030', 0.8), this.addMat('#fff0a0', 0.7)];
      for (let k = 0; k < 3; k++) { const f = new THREE.Mesh(this.geo('flame' + k, () => new THREE.ConeGeometry(0.12 - k * 0.03, 0.5 - k * 0.12, 7, 1, true)), fm[k]); f.position.y = 0.3 - k * 0.04; f.renderOrder = 3; add(f); P.flames.push(f); }
      return true;
    }
    if (t === 'workbench') {
      const wood = this.mat('#8a6a44', { roughness: 0.9 }), dark = this.mat('#5a4430', { roughness: 0.9 });
      add(this.box(0.95, 0.07, 0.6, wood, 0, 0.62, 0));
      for (const [lx, lz] of [[-0.42, -0.25], [0.42, -0.25], [-0.42, 0.25], [0.42, 0.25]]) add(this.box(0.06, 0.6, 0.06, dark, lx, 0.3, lz));
      add(this.box(0.85, 0.04, 0.5, dark, 0, 0.18, 0));
      add(this.box(0.14, 0.1, 0.12, this.metal('#4a5058'), 0.36, 0.71, 0.2)); add(this.box(0.04, 0.04, 0.18, this.metal('#6a7078'), 0.36, 0.7, 0.32));
      const saw = this.box(0.34, 0.012, 0.1, this.metal('#b8c0c8'), -0.18, 0.66, -0.1); saw.rotation.y = 0.4; add(saw);
      const hh = this.cyl(0.015, 0.015, 0.22, '#6a4a2a', 0.05, 0.67, 0.12, 5); hh.rotation.z = Math.PI / 2; hh.rotation.y = -0.6; add(hh);
      add(this.box(0.05, 0.05, 0.1, this.metal('#3a3a3a'), 0.13, 0.68, 0.18));
      add(this.box(0.08, 0.08, 0.08, this.mat('#9aa0a8'), -0.38, 0.7, 0.2));
      P.lamp = this.glowMat('#ffd080'); add(this.sph(0.035, P.lamp, -0.38, 0.77, 0.2, 6));
      return true;
    }
    return false;
  },

  // ------------------------------------------------------------- frame ---
  onFrame(dt, time) {
    if (_frame) _frame.call(this, dt, time);
    const c = this.c; if (!c || !this.craftRoot) return;
    // campfires
    for (const [id, o] of this.bMeshes) {
      if (!o.P.flames) continue;
      const b = c.buildings.get(id); if (!b) continue;
      const lit = b.st && (b.st[0] & 1);
      o.P.flames.forEach((f, k) => { f.visible = !!lit; f.scale.set(1 + Math.sin(time * 17 + k * 2 + id) * 0.12, 0.8 + Math.sin(time * 11 + k * 3 + id) * 0.25 + (this.cookAt === id ? 0.1 : 0), 1 + Math.cos(time * 15 + k) * 0.12); f.rotation.y = time * (1 + k) * 0.7; });
      o.P.coal.emissiveIntensity = lit ? 2 + Math.sin(time * 9 + id) * 0.6 : 0.15;
      if (lit && this.near(b.x + 0.5, b.y + 0.5, 30)) {
        const x = b.x + 0.5, z = b.y + 0.5, y0 = this.hAt(x, z);
        this.emit(9, dt, () => this.glowP(x + (Math.random() - 0.5) * 0.2, y0 + 0.4, z + (Math.random() - 0.5) * 0.2, Math.random() < 0.5 ? '#ff9030' : '#ffd060', { vy: 1 + Math.random() * 1.4, vx: (Math.random() - 0.5) * 0.4, vz: (Math.random() - 0.5) * 0.4, life: 0.7 + Math.random() * 0.6 }));
        this.emit(3, dt, () => this.addP({ x, y: y0 + 0.8, z, vx: (Math.random() - 0.5) * 0.2, vy: 0.6, vz: (Math.random() - 0.5) * 0.2, g: -0.1, life: 2.2, col: new THREE.Color('#6a6460'), smoke: true }));
      }
      if (o.P.lamp) o.P.lamp.emissiveIntensity = 1.5;
    }
    for (const [, o] of this.bMeshes) if (o.P.lamp) o.P.lamp.emissiveIntensity = 1.2 + Math.sin(time * 3) * 0.2;
    // the pan on the local cook's fire
    const b = this.cookAt && c.buildings.get(this.cookAt);
    this.pan.visible = !!b;
    if (b) {
      const x = b.x + 0.5, z = b.y + 0.5, k = UI.cooking;
      this.pan.position.set(x, this.hAt(x, z) + 0.5 + (k && k.flipAnim ? Math.sin(k.flipAnim * Math.PI) * 0.15 : 0), z);
      if (k && k.ings) { const raw = new THREE.Color(IT[k.ings[0]].c), f = clamp(k.done / 75, 0, 1.4); this.panFood.material.color.copy(f <= 1 ? raw.lerp(new THREE.Color('#c88a3a'), f) : new THREE.Color('#c88a3a').lerp(new THREE.Color('#1a1210'), f - 1)); this.panFood.rotation.y += dt * (k.stir != null ? 2 : 0); }
      this.emit(10, dt, () => this.addP({ x: x + (Math.random() - 0.5) * 0.3, y: this.hAt(x, z) + 0.6, z: z + (Math.random() - 0.5) * 0.3, vy: 0.8 + Math.random(), vx: (Math.random() - 0.5) * 0.3, vz: (Math.random() - 0.5) * 0.3, g: -0.2, life: 1, col: new THREE.Color('#dddddd'), smoke: true }));
    }
    // fishing
    const f = c.fishing;
    this.fishLine.visible = this.bobber.visible = !!f;
    if (f) {
      const a = Math.atan2(f.y - c.py, f.x - c.px), py = this.hAt(c.px, c.py);
      const hand = V3(c.px + Math.cos(a) * 0.25, py + 1.15, c.py + Math.sin(a) * 0.25), tip = V3(c.px + Math.cos(a) * 1.3, py + 2.0, c.py + Math.sin(a) * 1.3);
      let bx = f.x, bz = f.y, by = WATER_Y + Math.sin(time * 3) * 0.02 - (f.dip || 0) * 0.15;
      if (f.phase === 'cast') { const k = clamp(f.t / 0.6, 0, 1); bx = lerp(tip.x, f.x, k); bz = lerp(tip.z, f.y, k); by = lerp(tip.y, WATER_Y, k) + Math.sin(k * Math.PI) * 1.2; }
      if (f.phase === 'reel') { const k = f.prog * 0.6; bx = lerp(f.x, c.px, k) + Math.sin(time * 9) * 0.15 * (1 - f.prog); bz = lerp(f.y, c.py, k) + Math.cos(time * 7) * 0.15 * (1 - f.prog); by = WATER_Y - 0.08 + Math.sin(time * 20) * 0.03; if (Math.random() < dt * 8) this.splash(bx, bz, 0.25); }
      if (f.phase === 'bite') by = WATER_Y - 0.12 + Math.sin(time * 30) * 0.05;
      this.bobber.position.set(bx, by, bz);
      const pos = this.fishLine.geometry.attributes.position;
      pos.setXYZ(0, hand.x, hand.y, hand.z); pos.setXYZ(1, tip.x, tip.y, tip.z); pos.setXYZ(2, bx, by + 0.05, bz); pos.needsUpdate = true;
    }
    // wreck sites: an occasional glint draws the eye
    if (this.salvGroups.size) for (const [i, g] of this.salvGroups) {
      const x = i % W + 0.5, z = (i / W | 0) + 0.5;
      if (!this.near(x, z, 28)) continue;
      this.emit(0.5, dt, () => this.glowP(x + (Math.random() - 0.5) * 0.6, g.position.y + 0.3 + Math.random() * 0.3, z + (Math.random() - 0.5) * 0.6, '#ffffff', { life: 0.35, vy: 0 }));
    }
  },

  // ------------------------------------------------------------ effects ---
  glint(x, z) {
    const y = this.hAt(x, z) + 0.25;
    for (let k = 0; k < 12; k++) this.glowP(x + (Math.random() - 0.5) * 0.5, y + Math.random() * 0.2, z + (Math.random() - 0.5) * 0.5, k % 2 ? '#fff6c0' : '#ffd040', { life: 0.35, vy: 0.4 });
  },
  critFx(x, z, item) {
    this.ring(x, z, 0.15, 1.4, '#ffd040', 0.4, 0.9, 0.08);
    this.burst(x, 0.3, z, 18, IT[item] ? IT[item].c : '#aaa', 4, 4, 9, 0.6);
    this.burst(x, 0.35, z, 22, '#ffe070', 3.5, 3, 2, 0.5, 'glow');
    if (this.near(x, z, 6)) this.shake(0.12);
  },
  splash(x, z, s = 1) {
    const C = new THREE.Color('#d0e8ff');
    for (let k = 0; k < 10 * s; k++) this.addP({ x: x + (Math.random() - 0.5) * 0.2, y: WATER_Y + 0.05, z: z + (Math.random() - 0.5) * 0.2, vx: (Math.random() - 0.5) * 1.6 * s, vy: 1 + Math.random() * 2 * s, vz: (Math.random() - 0.5) * 1.6 * s, g: 9, life: 0.5, col: C });
    if (s > 0.5) this.ring(x, z, 0.1, 0.8 * s, '#e0f0ff', 0.6, 0.6, 0.05);
  },
  castFx() { },
  cookedFx(x, z, q) {
    if (q === 0) this.burst(x, 0.6, z, 16, '#2a2a2a', 1, 1.5, -0.4, 1.6, true);
    else this.burst(x, 0.6, z, 10 + q * 10, q === 3 ? '#ffd060' : '#ffffff', 2, 2.5, 1, 0.8, 'glow');
  },
  salvFx(x, z, rare) {
    this.burst(x, 0.3, z, 8, '#9a9aa0', 2.5, 2, 9, 0.5);
    if (rare) this.burst(x, 0.5, z, 24, '#ffd060', 2.5, 3, 1, 0.9, 'glow');
  },
  collapseFx(x, z) {
    this.burst(x, 0.3, z, 30, '#8a7a62', 3, 1.5, -0.3, 1.8, true);
    this.burst(x, 0.3, z, 20, '#8a8a90', 4, 3, 9, 0.7);
    if (this.near(x, z, 10)) this.shake(0.5);
  },
});
})();

// ------------------------------------------------------------- item icons ---
(() => {
const _draw = Draw2D.drawItem;
const MEATS = { rabbit: 1, pork: 1 };
Draw2D.drawItem = function (ctx, k, x, y, s) {
  const d = IT[k]; if (!d) return;
  const custom = d.dish || ['mushroom', 'herb', 'fish', 'pike', 'hide', 'bone', 'scrap', 'alum', 'fuel', 'radio_part', 'ration', 'quartz', 'geode', 'shard', 'rod', 'pick_iron', 'pick_steel', 'armor_leather', 'jacket', 'charm', 'focus', 'campfire', 'workbench', 'charred'].includes(k);
  if (MEATS[k]) return _draw.call(this, ctx, 'meat', x, y, s);
  if (!custom) return _draw.call(this, ctx, k, x, y, s);
  const r = s / 2, col = d.c;
  ctx.save(); ctx.translate(x, y);
  ctx.lineWidth = Math.max(1, s / 14); ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  const blob = (bx, by, rx, ry, c, rot = 0) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(bx, by, rx, ry, rot, 0, TAU); ctx.fill(); ctx.stroke(); };
  if (d.dish) {
    blob(0, r * 0.25, r * 0.98, r * 0.55, '#f0ece4');
    ctx.strokeStyle = d.gourmet ? '#ffc830' : 'rgba(0,0,0,0.3)'; ctx.lineWidth = d.gourmet ? Math.max(1.5, s / 10) : 1; ctx.beginPath(); ctx.ellipse(0, r * 0.25, r * 0.78, r * 0.4, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = Math.max(1, s / 14);
    const dk = d.dish;
    if (dk === 'stew' || dk === 'pike_chowder') { blob(0, r * 0.05, r * 0.62, r * 0.38, '#5a4a3a'); blob(0, 0, r * 0.52, r * 0.28, col); }
    else if (dk === 'grilled_fish' || dk === 'herb_trout') { blob(-r * 0.1, r * 0.05, r * 0.6, r * 0.22, col); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(r * 0.45, 0); ctx.lineTo(r * 0.75, -r * 0.2); ctx.lineTo(r * 0.75, r * 0.25); ctx.fill(); }
    else if (dk === 'skewer') { ctx.strokeStyle = '#8a6a40'; ctx.beginPath(); ctx.moveTo(-r * 0.8, r * 0.3); ctx.lineTo(r * 0.8, -r * 0.2); ctx.stroke(); for (const t of [-0.4, 0, 0.4]) blob(t * r, r * 0.05 - t * r * 0.3, r * 0.18, r * 0.15, col); }
    else if (dk === 'tart' || dk === 'hare_pie') { blob(0, r * 0.05, r * 0.6, r * 0.32, '#d8a058'); blob(0, -r * 0.02, r * 0.45, r * 0.22, col); }
    else if (dk === 'feast') { blob(-r * 0.3, 0, r * 0.32, r * 0.2, '#8b4a2b'); blob(r * 0.3, 0, r * 0.3, r * 0.15, '#c09060'); blob(0, -r * 0.18, r * 0.22, r * 0.14, '#8a2a3a'); }
    else if (dk === 'mystery') { blob(0, r * 0.05, r * 0.55, r * 0.3, col); ctx.fillStyle = '#fff'; ctx.font = `bold ${r * 0.7}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('?', 0, r * 0.25); }
    else { blob(-r * 0.05, r * 0.05, r * 0.55, r * 0.32, col, -0.2); ctx.strokeStyle = 'rgba(40,20,10,0.5)'; for (const t of [-0.25, 0.05, 0.35]) { ctx.beginPath(); ctx.moveTo(t * r - r * 0.12, -r * 0.12); ctx.lineTo(t * r + r * 0.05, r * 0.2); ctx.stroke(); } }
    if (dk === 'herb_trout' || dk === 'stew' || dk === 'pike_chowder') { ctx.fillStyle = '#6ab04a'; for (const t of [-0.2, 0.15]) ctx.fillRect(t * r, -r * 0.1, r * 0.12, r * 0.08); }
    if (d.gourmet) { ctx.fillStyle = '#ffd040'; ctx.font = `${r * 0.8}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('★', r * 0.65, -r * 0.45); }
    ctx.restore(); return;
  }
  switch (k) {
    case 'mushroom': ctx.fillStyle = '#ece4d4'; ctx.fillRect(-r * 0.15, -r * 0.1, r * 0.3, r * 0.8); blob(0, -r * 0.1, r * 0.75, r * 0.45, col); ctx.fillStyle = '#f4e8d0'; ctx.fillRect(-r * 0.4, -r * 0.3, r * 0.15, r * 0.12); break;
    case 'herb': ctx.fillStyle = col; for (const a of [-0.6, -0.2, 0.2, 0.6]) { ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, -r * 0.35, r * 0.18, r * 0.5, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore(); } ctx.fillStyle = '#b080e0'; ctx.beginPath(); ctx.arc(0, -r * 0.75, r * 0.14, 0, TAU); ctx.fill(); break;
    case 'fish': case 'pike': blob(-r * 0.1, 0, r * 0.7, r * (k === 'pike' ? 0.28 : 0.35), col); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(r * 0.5, 0); ctx.lineTo(r * 0.95, -r * 0.35); ctx.lineTo(r * 0.95, r * 0.35); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(-r * 0.55, -r * 0.05, r * 0.07, 0, TAU); ctx.fill(); if (k === 'fish') { ctx.fillStyle = 'rgba(255,120,140,0.5)'; ctx.fillRect(-r * 0.5, r * 0.02, r * 0.9, r * 0.1); } break;
    case 'hide': ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.8); ctx.quadraticCurveTo(0, -r * 0.5, r * 0.5, -r * 0.8); ctx.lineTo(r * 0.8, -r * 0.1); ctx.lineTo(r * 0.5, r * 0.8); ctx.quadraticCurveTo(0, r * 0.5, -r * 0.5, r * 0.8); ctx.lineTo(-r * 0.8, -r * 0.1); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
    case 'bone': ctx.save(); ctx.rotate(-0.6); ctx.fillStyle = col; ctx.fillRect(-r * 0.6, -r * 0.12, r * 1.2, r * 0.24); for (const sx of [-0.6, 0.6]) for (const sy of [-0.15, 0.15]) { ctx.beginPath(); ctx.arc(sx * r, sy * r, r * 0.18, 0, TAU); ctx.fill(); } ctx.restore(); break;
    case 'scrap': ctx.fillStyle = col; ctx.beginPath(); for (let v = 0; v < 9; v++) { const a = v / 9 * TAU, rd = r * (v % 2 ? 0.5 : 0.9); ctx.lineTo(Math.cos(a) * rd, Math.sin(a) * rd * 0.8); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#a05a3a'; ctx.fillRect(-r * 0.2, -r * 0.1, r * 0.3, r * 0.2); break;
    case 'alum': ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-r * 0.9, -r * 0.4); ctx.lineTo(r * 0.7, -r * 0.6); ctx.lineTo(r * 0.9, r * 0.4); ctx.lineTo(-r * 0.7, r * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#7a8088'; for (const t of [-0.5, 0, 0.5]) { ctx.beginPath(); ctx.arc(t * r, -t * r * 0.15, r * 0.06, 0, TAU); ctx.fill(); } break;
    case 'fuel': ctx.fillStyle = '#c03020'; rr(ctx, -r * 0.65, -r * 0.6, r * 1.3, r * 1.5, r * 0.15); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#e0c040'; ctx.fillRect(-r * 0.35, -r * 0.1, r * 0.7, r * 0.3); ctx.fillStyle = '#333'; ctx.fillRect(r * 0.2, -r * 0.9, r * 0.25, r * 0.3); break;
    case 'radio_part': ctx.fillStyle = '#1f6a5a'; rr(ctx, -r * 0.85, -r * 0.5, r * 1.7, r * 1.1, r * 0.1); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#c0c0c0'; ctx.fillRect(-r * 0.6, -r * 0.3, r * 0.4, r * 0.4); ctx.fillStyle = '#e0a030'; ctx.fillRect(r * 0.1, -r * 0.2, r * 0.5, r * 0.12); ctx.fillRect(r * 0.1, r * 0.1, r * 0.5, r * 0.12); ctx.strokeStyle = '#ddd'; ctx.beginPath(); ctx.moveTo(r * 0.6, -r * 0.5); ctx.lineTo(r * 0.8, -r * 0.95); ctx.stroke(); break;
    case 'ration': ctx.fillStyle = col; rr(ctx, -r * 0.55, -r * 0.65, r * 1.1, r * 1.3, r * 0.2); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#c03030'; ctx.fillRect(-r * 0.55, -r * 0.2, r * 1.1, r * 0.4); ctx.fillStyle = '#fff'; ctx.fillRect(-r * 0.3, -r * 0.08, r * 0.6, r * 0.14); break;
    case 'quartz': case 'shard': {
      const cs = k === 'shard' ? ['#ff60c0', '#ff9ae0'] : ['#e8e0ff', '#ffffff'];
      if (k === 'shard') { ctx.shadowColor = '#ff60c0'; ctx.shadowBlur = r * 0.6; }
      for (const [ox, h, a] of [[-0.35, 0.8, -0.3], [0.05, 1.1, 0], [0.4, 0.7, 0.35]]) { ctx.save(); ctx.translate(ox * r, r * 0.6); ctx.rotate(a); ctx.fillStyle = cs[0]; ctx.beginPath(); ctx.moveTo(-r * 0.16, 0); ctx.lineTo(-r * 0.16, -h * r * 0.8); ctx.lineTo(0, -h * r); ctx.lineTo(r * 0.16, -h * r * 0.8); ctx.lineTo(r * 0.16, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = cs[1]; ctx.fillRect(-r * 0.08, -h * r * 0.7, r * 0.06, h * r * 0.5); ctx.restore(); }
      break;
    }
    case 'geode': blob(0, 0, r * 0.85, r * 0.7, '#8a8278'); blob(r * 0.1, r * 0.05, r * 0.5, r * 0.38, '#5a3a7a'); ctx.fillStyle = '#c0a0ff'; for (const [a, b] of [[0, -0.1], [0.2, 0.1], [-0.15, 0.15]]) { ctx.beginPath(); ctx.arc(r * (0.1 + a), r * (0.05 + b), r * 0.1, 0, TAU); ctx.fill(); } break;
    case 'rod': ctx.strokeStyle = '#8a6a40'; ctx.lineWidth = Math.max(1.5, s / 10); ctx.beginPath(); ctx.moveTo(-r * 0.8, r * 0.8); ctx.lineTo(r * 0.8, -r * 0.8); ctx.stroke(); ctx.strokeStyle = '#ddd'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(r * 0.8, -r * 0.8); ctx.quadraticCurveTo(r * 0.9, 0, r * 0.6, r * 0.5); ctx.stroke(); ctx.fillStyle = '#e03020'; ctx.beginPath(); ctx.arc(r * 0.6, r * 0.55, r * 0.12, 0, TAU); ctx.fill(); break;
    case 'pick_iron': case 'pick_steel': ctx.save(); ctx.rotate(-0.7); ctx.fillStyle = '#7a5430'; ctx.fillRect(-r * 0.08, -r * 0.5, r * 0.16, r * 1.4); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-r * 0.9, -r * 0.35); ctx.quadraticCurveTo(0, -r * 0.85, r * 0.9, -r * 0.35); ctx.lineTo(r * 0.75, -r * 0.3); ctx.quadraticCurveTo(0, -r * 0.6, -r * 0.75, -r * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); break;
    case 'armor_leather': case 'jacket': ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-r * 0.35, -r * 0.8); ctx.lineTo(-r * 0.9, -r * 0.5); ctx.lineTo(-r * 0.75, r * 0.1); ctx.lineTo(-r * 0.55, 0); ctx.lineTo(-r * 0.55, r * 0.85); ctx.lineTo(r * 0.55, r * 0.85); ctx.lineTo(r * 0.55, 0); ctx.lineTo(r * 0.75, r * 0.1); ctx.lineTo(r * 0.9, -r * 0.5); ctx.lineTo(r * 0.35, -r * 0.8); ctx.quadraticCurveTo(0, -r * 0.5, -r * 0.35, -r * 0.8); ctx.fill(); ctx.stroke(); if (k === 'jacket') { ctx.fillStyle = '#c8d0d8'; ctx.fillRect(-r * 0.45, -r * 0.2, r * 0.3, r * 0.4); ctx.fillRect(r * 0.15, -r * 0.2, r * 0.3, r * 0.4); ctx.fillStyle = '#e8e0d0'; ctx.fillRect(-r * 0.3, -r * 0.75, r * 0.6, r * 0.15); } break;
    case 'charm': ctx.strokeStyle = '#6a4a2a'; ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.1); ctx.quadraticCurveTo(0, r * 1.0, r * 0.25, -r * 0.1); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#9a5a2a'; ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.12, 0, TAU); ctx.fill(); break;
    case 'focus': ctx.fillStyle = '#6a5040'; ctx.fillRect(-r * 0.35, r * 0.45, r * 0.7, r * 0.3); ctx.shadowColor = col; ctx.shadowBlur = r * 0.8; blob(0, -r * 0.1, r * 0.5, r * 0.5, col); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(-r * 0.15, -r * 0.25, r * 0.12, 0, TAU); ctx.fill(); break;
    case 'campfire': ctx.fillStyle = '#7a7672'; for (let v = 0; v < 6; v++) { const a = v / 6 * TAU; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.65, r * 0.45 + Math.sin(a) * r * 0.2, r * 0.18, 0, TAU); ctx.fill(); } ctx.fillStyle = '#ff7020'; ctx.beginPath(); ctx.moveTo(-r * 0.45, r * 0.45); ctx.quadraticCurveTo(-r * 0.3, -r * 0.4, 0, -r * 0.9); ctx.quadraticCurveTo(r * 0.3, -r * 0.4, r * 0.45, r * 0.45); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ffd040'; ctx.beginPath(); ctx.moveTo(-r * 0.2, r * 0.45); ctx.quadraticCurveTo(0, -r * 0.3, r * 0.2, r * 0.45); ctx.closePath(); ctx.fill(); break;
    case 'workbench': ctx.fillStyle = '#8a6a44'; ctx.fillRect(-r * 0.9, -r * 0.25, r * 1.8, r * 0.3); ctx.strokeRect(-r * 0.9, -r * 0.25, r * 1.8, r * 0.3); ctx.fillStyle = '#5a4430'; ctx.fillRect(-r * 0.8, r * 0.05, r * 0.18, r * 0.8); ctx.fillRect(r * 0.62, r * 0.05, r * 0.18, r * 0.8); ctx.fillStyle = '#9aa0a8'; ctx.fillRect(r * 0.2, -r * 0.55, r * 0.35, r * 0.3); ctx.fillStyle = '#b8c0c8'; ctx.fillRect(-r * 0.6, -r * 0.4, r * 0.6, r * 0.12); break;
    case 'charred': blob(0, r * 0.1, r * 0.7, r * 0.45, '#2a2220'); ctx.fillStyle = 'rgba(120,120,120,0.5)'; ctx.beginPath(); ctx.arc(-r * 0.2, -r * 0.5, r * 0.2, 0, TAU); ctx.arc(r * 0.15, -r * 0.7, r * 0.15, 0, TAU); ctx.fill(); break;
  }
  ctx.restore();
};
})();
