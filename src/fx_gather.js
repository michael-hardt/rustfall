// ============================================================================
// Render: scavenging spots (brush piles, hollow logs, dens, caches) and
// effects for rummaging and rich ore veins.
// ============================================================================
(() => {
const KINDS = Object.keys(SCAV_KINDS), CODES = new Set(KINDS.map(k => RCODE[k]));
const _reset = Render.onReset, _tile = Render.onTile, _frame = Render.onFrame;

Object.assign(Render, {
  onReset() {
    if (_reset) _reset.call(this);
    this.scavGroups = new Map();
    const c = this.c;
    for (let i = 0; i < N; i++) if (CODES.has(c.res[i])) this.onTile(i, true);
  },
  onTile(i, bulk) {
    if (_tile) _tile.call(this, i, bulk);
    if (!this.scavGroups) return;
    const r = this.c.res[i], g = this.scavGroups.get(i), x = i % W + 0.5, z = (i / W | 0) + 0.5;
    if (CODES.has(r) && !g) {
      const ng = this.makeScav(RES[r].scav, i); this.scavGroups.set(i, ng); this.craftRoot.add(ng); this.resMeshes.push(ng);
    } else if (!CODES.has(r) && g) {
      this.craftRoot.remove(g); this.scavGroups.delete(i);
      const k = this.resMeshes.indexOf(g); if (k >= 0) this.resMeshes.splice(k, 1);
      if (!bulk) this.burst(x, 0.25, z, 12, '#8a7a50', 2.5, 2, 6, 0.7);
    }
  },
  makeScav(kind, i) {
    const g = new THREE.Group(), x = i % W + 0.5, z = (i / W | 0) + 0.5, h = hash2(i, 5, 9);
    const bark = this.mat('#5e4630', { roughness: 1 }), stick = this.mat('#7a5e3c', { roughness: 1 }), leaf = this.mat('#5a6a2a', { roughness: 1 });
    const add = (o, rx = 0, ry = 0, rz = 0) => { o.rotation.set(rx, ry, rz); g.add(o); return o; };
    switch (kind) {
      case 'brush':
        for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + h; add(this.cyl(0.018, 0.025, 0.6 + (k % 3) * 0.1, stick, Math.cos(a) * 0.12, 0.12, Math.sin(a) * 0.12, 4), 1.1 + (k % 2) * 0.3, a, 0); }
        for (let k = 0; k < 4; k++) add(this.sph(0.13, leaf, (hash2(i, k, 1) - 0.5) * 0.4, 0.1, (hash2(i, k, 2) - 0.5) * 0.4, 6)).scale.y = 0.55;
        break;
      case 'log': {
        const log = add(this.cyl(0.17, 0.19, 0.95, bark, 0, 0.16, 0, 10), 0, 0, Math.PI / 2);
        add(this.cyl(0.11, 0.11, 0.02, this.mat('#1c140e', { roughness: 1 }), 0.48, 0.16, 0, 10), 0, 0, Math.PI / 2);
        add(this.cyl(0.17, 0.17, 0.02, this.mat('#b89a6a'), -0.48, 0.16, 0, 10), 0, 0, Math.PI / 2);
        for (let k = 0; k < 3; k++) add(this.sph(0.04, this.mat('#e0d0b0'), -0.2 + k * 0.18, 0.33, 0.06 * (k - 1), 6)).scale.y = 0.5;
        add(this.box(0.4, 0.02, 0.2, this.mat('#4a7a30', { roughness: 1 }), 0.1, 0.33, 0), 0, 0.3, 0);
        log.castShadow = true;
        break;
      }
      case 'den': {
        const dirt = this.mat('#4a3a2c', { roughness: 1 });
        add(this.sph(0.5, dirt, 0, -0.05, 0, 10)).scale.set(1.2, 0.55, 1);
        add(this.sph(0.2, this.mat('#0e0a08', { roughness: 1 }), 0.42, 0.06, 0, 8)).scale.set(0.5, 0.75, 1);
        for (let k = 0; k < 4; k++) add(this.sph(0.12, this.mat('#7a7670', { roughness: 0.9 }), Math.cos(k * 1.7) * 0.5, 0.05, Math.sin(k * 1.7) * 0.5, 6)).scale.y = 0.6;
        add(this.cyl(0.015, 0.015, 0.22, this.mat('#e8e0cc'), 0.55, 0.02, 0.22, 4), 0, 0.5, 1.4);
        break;
      }
      case 'cache': {
        add(this.box(0.46, 0.32, 0.34, this.mat('#6a5232', { roughness: 0.9 }), 0, 0.16, 0));
        add(this.box(0.5, 0.06, 0.38, this.mat('#3a4a3a', { roughness: 0.8 }), 0, 0.35, 0), 0, 0, 0.08);
        add(this.cyl(0.012, 0.012, 1.1, this.mat('#7a5e3c'), -0.32, 0.55, -0.2, 4));
        add(this.box(0.2, 0.12, 0.01, this.mat('#ff6a20', { roughness: 0.6 }), -0.22, 1.0, -0.2));
        for (let k = 0; k < 5; k++) add(this.sph(0.09 - k * 0.012, this.mat('#8a8680'), 0.34, 0.06 + k * 0.1, 0.18, 6));
        break;
      }
    }
    g.position.set(x, this.hAt(x, z), z); g.rotation.y = h * TAU;
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.tile = i; } });
    return g;
  },
  onFrame(dt, time) {
    if (_frame) _frame.call(this, dt, time);
    // caches: a flutter of orange flagging tape draws the eye
    if (this.scavGroups && this.scavGroups.size) for (const [i, g] of this.scavGroups) {
      if (this.c.res[i] !== RCODE.cache) continue;
      const x = i % W + 0.5, z = (i / W | 0) + 0.5; if (!this.near(x, z, 24)) continue;
      const tape = g.children[3]; if (tape) tape.rotation.y = Math.sin(time * 6 + i) * 0.5;
    }
  },
  rummageFx(x, z, rare) {
    this.burst(x, 0.3, z, rare ? 18 : 10, rare ? '#ffd060' : '#8a7a50', 2.2, 2, 6, 0.6);
    if (rare) for (let k = 0; k < 14; k++) this.glowP(x + (Math.random() - 0.5) * 0.5, this.hAt(x, z) + 0.3, z + (Math.random() - 0.5) * 0.5, '#ffe080', { life: 0.6, vy: 1.5 });
  },
  richFx(x, z, item) {
    const col = (IT[item] && IT[item].c) || '#ffd060';
    this.ring(x, z, 0.2, 1.6, col, 0.9, 0.7, 0.08);
    for (let k = 0; k < 30; k++) { const a = Math.random() * TAU; this.glowP(x + Math.cos(a) * 0.3, this.hAt(x, z) + 0.3, z + Math.sin(a) * 0.3, k % 2 ? col : '#fff6c0', { life: 0.9, vy: 2 + Math.random() * 2 }); }
    this.lightFlash(x, z, col, 3, 0.5, 1.5);
  },
});
})();

// ------------------------------------------------- satchel + gear icons ---
(() => {
const BAG = RCODE.satchel, _tile = Render.onTile, _reset = Render.onReset;
Render.onReset = function () { if (_reset) _reset.call(this); this.bagGroups = new Map(); for (let i = 0; i < N; i++) if (this.c.res[i] === BAG) this.onTile(i, true); };
Render.onTile = function (i, bulk) {
  if (_tile) _tile.call(this, i, bulk);
  if (!this.bagGroups) return;
  const r = this.c.res[i], g = this.bagGroups.get(i), x = i % W + 0.5, z = (i / W | 0) + 0.5;
  if (r === BAG && !g) {
    const ng = new THREE.Group();
    ng.add(this.sph(0.2, this.mat('#9a7040', { roughness: 1 }), 0, 0.14, 0, 8)); ng.children[0].scale.set(1, 0.8, 0.8);
    ng.add(this.cyl(0.08, 0.12, 0.12, this.mat('#7a5530', { roughness: 1 }), 0, 0.32, 0, 8));
    ng.add(this.cyl(0.02, 0.02, 0.3, this.mat('#4a3420'), 0.1, 0.36, 0, 4)); ng.children[2].rotation.z = 0.8;
    ng.position.set(x, this.hAt(x, z), z); ng.rotation.y = hash2(i, 3, 3) * TAU;
    ng.traverse(o => { if (o.isMesh) { o.castShadow = true; o.userData.tile = i; } });
    this.bagGroups.set(i, ng); this.craftRoot.add(ng); this.resMeshes.push(ng);
  } else if (r !== BAG && g) {
    this.craftRoot.remove(g); this.bagGroups.delete(i);
    const k = this.resMeshes.indexOf(g); if (k >= 0) this.resMeshes.splice(k, 1);
  }
};
const _draw = Draw2D.drawItem;
const GEAR = new Set(['fur_hat', 'headlamp', 'gloves', 'boots', 'pack_hide', 'pack_frame', 'compass']);
Draw2D.drawItem = function (ctx, k, x, y, s) {
  if (!GEAR.has(k)) return _draw.call(this, ctx, k, x, y, s);
  const r = s / 2, d = IT[k];
  ctx.save(); ctx.translate(x, y); ctx.lineWidth = Math.max(1, s / 14); ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  const fill = (c, f) => { ctx.fillStyle = c; ctx.beginPath(); f(); ctx.fill(); ctx.stroke(); };
  switch (k) {
    case 'fur_hat': fill('#6a4a30', () => ctx.ellipse(0, r * 0.25, r * 0.85, r * 0.3, 0, 0, TAU)); fill(d.c, () => { ctx.ellipse(0, -r * 0.05, r * 0.55, r * 0.6, 0, Math.PI, TAU); }); fill('#e8dcc0', () => ctx.arc(0, -r * 0.62, r * 0.14, 0, TAU)); break;
    case 'headlamp': fill('#303438', () => ctx.ellipse(0, r * 0.1, r * 0.8, r * 0.3, 0, 0, TAU)); fill('#ffe880', () => ctx.arc(0, r * 0.05, r * 0.3, 0, TAU)); ctx.fillStyle = 'rgba(255,240,150,0.35)'; ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.1); ctx.lineTo(-r * 0.6, -r * 0.9); ctx.lineTo(r * 0.6, -r * 0.9); ctx.lineTo(r * 0.2, -r * 0.1); ctx.fill(); break;
    case 'gloves': for (const sx of [-1, 1]) { ctx.save(); ctx.translate(sx * r * 0.38, 0); ctx.scale(sx, 1); fill(d.c, () => { ctx.roundRect(-r * 0.3, -r * 0.55, r * 0.55, r * 0.95, r * 0.18); }); fill(d.c, () => ctx.ellipse(r * 0.32, -r * 0.05, r * 0.12, r * 0.25, -0.5, 0, TAU)); ctx.restore(); } break;
    case 'boots': fill(d.c, () => { ctx.moveTo(-r * 0.5, -r * 0.7); ctx.lineTo(r * 0.05, -r * 0.7); ctx.lineTo(r * 0.1, r * 0.15); ctx.lineTo(r * 0.8, r * 0.35); ctx.lineTo(r * 0.8, r * 0.7); ctx.lineTo(-r * 0.55, r * 0.7); ctx.closePath(); }); ctx.fillStyle = '#2a2018'; ctx.fillRect(-r * 0.55, r * 0.55, r * 1.35, r * 0.15); break;
    case 'pack_hide': case 'pack_frame': fill(d.c, () => ctx.roundRect(-r * 0.6, -r * 0.65, r * 1.2, r * 1.4, r * 0.3)); fill(k === 'pack_frame' ? '#7a8a9a' : '#6a4a2a', () => ctx.roundRect(-r * 0.45, -r * 0.1, r * 0.9, r * 0.55, r * 0.15)); if (k === 'pack_frame') { ctx.strokeStyle = '#e0e6ec'; ctx.lineWidth = s / 10; ctx.strokeRect(-r * 0.75, -r * 0.85, r * 1.5, r * 1.7); } break;
    case 'compass': fill('#c09030', () => ctx.arc(0, 0, r * 0.78, 0, TAU)); fill('#f0ead8', () => ctx.arc(0, 0, r * 0.6, 0, TAU)); fill('#d03020', () => { ctx.moveTo(0, -r * 0.5); ctx.lineTo(r * 0.12, 0); ctx.lineTo(-r * 0.12, 0); ctx.closePath(); }); fill('#404850', () => { ctx.moveTo(0, r * 0.5); ctx.lineTo(r * 0.12, 0); ctx.lineTo(-r * 0.12, 0); ctx.closePath(); }); break;
  }
  ctx.restore();
};
})();
