// ============================================================================
// Render: the long game. Notice board, expedition-site structures, supply
// drop crates, meteor strikes, geode-pocket sparkles, fog nights, minimap
// markers (sites, events, tracked animals) and icons for the new items.
// ============================================================================
(() => {
const _reset = Render.onReset, _frame = Render.onFrame, _cb = Render.makeCustomB, _wreck = Render.makeWreck, _mini = Render.drawMinimap;

Object.assign(Render, {
  onReset() {
    if (_reset) _reset.call(this);
    this.poiGroups = [];
    this.poiSig = '';
  },
  makeCustomB(t, g, P, add) {
    if (t === 'board') {
      const wood = this.mat('#8a6a44', { roughness: 0.95 }), dark = this.mat('#5a4430', { roughness: 0.95 });
      add(this.box(0.08, 1.3, 0.08, dark, -0.4, 0.65, 0)); add(this.box(0.08, 1.3, 0.08, dark, 0.4, 0.65, 0));
      add(this.box(0.95, 0.62, 0.06, wood, 0, 0.95, 0));
      const roof = this.box(1.1, 0.05, 0.3, dark, 0, 1.33, 0.02); roof.rotation.x = 0.25; add(roof);
      const papers = ['#f0e8d0', '#e8e0c0', '#fff4d8', '#e0d8c8'];
      for (let k = 0; k < 4; k++) { const pp = this.box(0.2, 0.26, 0.01, this.mat(papers[k]), -0.3 + k * 0.2, 0.95 + (k % 2 ? 0.08 : -0.06), 0.04); pp.rotation.z = (k - 1.5) * 0.08; add(pp); }
      add(this.sph(0.025, this.mat('#d03020'), -0.3, 1.05, 0.05, 5)); add(this.sph(0.025, this.mat('#d03020'), 0.1, 1.1, 0.05, 5));
      return true;
    }
    return _cb ? _cb.call(this, t, g, P, add) : false;
  },
  makeWreck(kind, i) {
    if (kind !== 'drop') return _wreck.call(this, kind, i);
    const g = new THREE.Group(), x = i % W + 0.5, z = (i / W | 0) + 0.5;
    const crate = this.mat('#5a6a3a', { roughness: 0.85 }), strap = this.mat('#2a2a2a'), chute = this.mat('#ff7a20', { roughness: 0.9, side: THREE.DoubleSide });
    g.add(this.box(0.6, 0.45, 0.45, crate, 0, 0.23, 0));
    g.add(this.box(0.62, 0.05, 0.47, strap, 0, 0.3, 0)); g.add(this.box(0.05, 0.47, 0.47, strap, 0.15, 0.23, 0));
    const c = this.sph(0.6, chute, 0.7, 0.05, 0.2, 10); c.scale.set(1, 0.18, 0.8); c.rotation.z = 0.3; g.add(c);
    for (let k = 0; k < 4; k++) { const l = this.cyl(0.006, 0.006, 0.8, '#ddd', 0.35, 0.18, -0.15 + k * 0.12, 3); l.rotation.z = 1.2; g.add(l); }
    g.position.set(x, this.hAt(x, z), z);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.userData.tile = i; } });
    g.userData.drop = true;
    return g;
  },
  buildPoi(o) {
    const g = new THREE.Group(), add = (m, rx = 0, ry = 0, rz = 0) => { m.rotation.set(rx, ry, rz); g.add(m); return m; };
    const wood = this.mat('#7a5a38', { roughness: 0.95 }), dark = this.mat('#4a3826', { roughness: 0.95 });
    switch (o.k) {
      case 'tower': {
        for (const [lx, lz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) add(this.cyl(0.06, 0.08, 4.2, dark, lx * 0.8, 2.1, lz * 0.8, 6), lz * 0.06, 0, -lx * 0.06);
        for (let h = 0.8; h < 3.6; h += 1.1) { add(this.box(1.1, 0.05, 0.05, wood, 0, h, -0.5)); add(this.box(1.1, 0.05, 0.05, wood, 0, h, 0.5)); add(this.box(0.05, 0.05, 1.1, wood, -0.5, h, 0)); add(this.box(0.05, 0.05, 1.1, wood, 0.5, h, 0)); }
        add(this.box(1.5, 0.08, 1.5, wood, 0, 4.2, 0));
        add(this.box(1.3, 0.75, 1.3, this.mat('#9a8a6a', { roughness: 0.9 }), 0, 4.62, 0));
        add(this.box(1.32, 0.3, 1.32, this.mat('#3a4a5a', { roughness: 0.2, metalness: 0.4 }), 0, 4.72, 0));
        add(this.cyl(0.02, 1.15, 0.45, this.mat('#6a3a2a', { roughness: 0.9 }), 0, 5.22, 0, 4), 0, Math.PI / 4, 0);
        for (let h = 0.2; h < 4.2; h += 0.3) add(this.box(0.4, 0.03, 0.03, wood, 0, h, 0.78));
        break;
      }
      case 'shaft': {
        const rock = this.mat('#6a665e', { roughness: 1, flatShading: true });
        add(this.sph(1.6, rock, 0, -0.3, -0.6, 7)).scale.set(1.3, 0.9, 1);
        add(this.box(0.9, 1.1, 0.4, this.mat('#0c0a08', { roughness: 1 }), 0, 0.55, 0.55));
        add(this.box(0.12, 1.3, 0.12, wood, -0.55, 0.65, 0.75)); add(this.box(0.12, 1.3, 0.12, wood, 0.55, 0.65, 0.75));
        add(this.box(1.35, 0.14, 0.16, wood, 0, 1.32, 0.75));
        for (const s of [-0.22, 0.22]) add(this.box(0.04, 0.03, 1.6, this.metal('#6a6058'), s, 0.02, 1.4));
        for (let k = 0; k < 6; k++) add(this.box(0.6, 0.03, 0.08, dark, 0, 0.01, 0.8 + k * 0.26));
        const cart = this.box(0.5, 0.3, 0.6, this.metal('#5a4a3a'), 0.05, 0.25, 1.9); add(cart, 0, 0.1, 0);
        add(this.sph(0.18, this.mat('#e8c040', { roughness: 0.4, metalness: 0.6 }), 0.05, 0.42, 1.9, 6)).scale.y = 0.5;
        add(this.box(0.3, 0.2, 0.02, this.mat('#c8b898'), 0, 1.55, 0.8));
        break;
      }
      case 'hunter': {
        const canvas = this.mat('#a89a78', { roughness: 0.95, side: THREE.DoubleSide });
        add(this.cyl(0.02, 0.9, 1.3, canvas, -0.6, 0.65, -0.3, 5));
        add(this.cyl(0.02, 0.02, 1.7, dark, -0.6, 0.85, -0.3, 4));
        for (const lx of [0.4, 1.3]) add(this.cyl(0.03, 0.03, 1.2, dark, lx, 0.6, 0.4, 4));
        add(this.cyl(0.025, 0.025, 1.0, dark, 0.85, 1.15, 0.4, 4), 0, 0, Math.PI / 2);
        for (let k = 0; k < 3; k++) add(this.box(0.18, 0.5, 0.02, this.mat(['#8a5a3a', '#6a4a2a', '#9a7a58'][k]), 0.55 + k * 0.3, 0.85, 0.4));
        for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; add(this.sph(0.08, this.mat('#6a6662', { roughness: 1 }), 0.4 + Math.cos(a) * 0.3, 0.04, -0.6 + Math.sin(a) * 0.3, 5)); }
        add(this.cyl(0.03, 0.03, 0.5, '#3a2a1a', 0.4, 0.06, -0.6, 4), 0, 0, Math.PI / 2);
        add(this.cyl(0.5, 0.6, 0.06, this.mat('#e8e0cc'), -1.1, 0.03, 0.8, 8)).scale.z = 0.4; // antler rack on the ground
        break;
      }
      case 'crash2': { // abandoned logging camp: a sagging bunkhouse, a log deck and a rusted truck
        const logM = this.mat('#5e4430', { roughness: 1 }), roof = this.mat('#4a4440', { roughness: 1 }), rust = this.mat('#8a5a3a', { roughness: 0.9, metalness: 0.3 }), dark = this.mat('#2a2622', { roughness: 1 });
        add(this.box(1.8, 0.9, 0.08, logM, 0, 0.45, -0.7)); add(this.box(0.08, 0.9, 1.4, logM, -0.9, 0.45, 0)); add(this.box(0.08, 0.7, 1.4, logM, 0.9, 0.35, 0));
        add(this.box(0.8, 0.9, 0.08, logM, -0.5, 0.45, 0.7)); add(this.box(0.4, 0.6, 0.03, dark, 0.2, 0.3, 0.72));
        add(this.box(2.0, 0.05, 0.9, roof, 0, 1.05, -0.3), -0.35, 0, 0.05);
        add(this.box(2.0, 0.05, 0.9, roof, 0.1, 0.7, 0.45), 0.75, 0, 0.12);
        add(this.box(0.25, 1.4, 0.25, this.mat('#7a7470', { roughness: 1 }), 0.6, 0.7, -0.5));
        for (let k = 0; k < 5; k++) add(this.cyl(0.13, 0.14, 1.8, logM, -2.2, 0.13 + (k > 2 ? 0.24 : 0), -0.6 + (k % 3) * 0.28 + (k > 2 ? 0.14 : 0), 8), Math.PI / 2, 0, 0);
        add(this.box(1.0, 0.2, 0.5, rust, 1.9, 0.25, 1.1), 0, 0.6, 0.1);
        add(this.box(0.4, 0.35, 0.48, rust, 2.2, 0.45, 0.9), 0, 0.6, 0.1);
        for (let k = 0; k < 4; k++) add(this.box(0.4, 0.03, 0.3, rust, Math.cos(k * 2) * 1.8, 0.03, Math.sin(k * 2) * 1.8 + 1), 0, k, 0.1 * k);
        break;
      }
    }
    g.position.set(o.x, this.hAt(o.x, o.y), o.y);
    g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    return g;
  },
  syncPois() {
    const c = this.c, list = c.pois || [], sig = list.map(o => o.k + o.x).join('|');
    if (sig === this.poiSig || !this.craftRoot) return;
    for (const g of this.poiGroups) this.craftRoot.remove(g);
    this.poiGroups = list.map(o => { const g = this.buildPoi(o); this.craftRoot.add(g); return g; });
    this.poiSig = sig;
  },
  onFrame(dt, time) {
    if (_frame) _frame.call(this, dt, time);
    const c = this.c; if (!c || !c.ready) return;
    this.syncPois();
    // fog nights: the world closes in
    // (fog nights are applied after the lighting pass: see fx_weather.js)
    // supply drops: orange smoke
    if (this.salvGroups) for (const [i, g] of this.salvGroups) if (g.userData.drop && Math.random() < dt * 8) {
      const x = i % W + 0.5, z = (i / W | 0) + 0.5; if (!this.near(x, z, 60)) continue;
      this.burst(x + 0.2, 0.6, z, 1, '#ff8a30', 0.4, 2.2, -0.3, 2.5, 'smoke');
    }
    // geode pockets: a faint sparkle for those who can sense them
    if (c.pockets && c.pockets.size && Math.random() < dt * 10) {
      const l = [...c.pockets], i = l[Math.random() * l.length | 0], x = i % W + 0.5, z = (i / W | 0) + 0.5;
      if (this.near(x, z, 22)) this.glowP(x + (Math.random() - 0.5) * 0.7, this.hAt(x, z) + 0.3 + Math.random() * 0.4, z + (Math.random() - 0.5) * 0.7, '#e0b0ff', { life: 0.7, vy: 0.3 });
    }
    // respawn protection: a soft shimmer
    if (c.prot && Math.random() < dt * 20) this.glowP(c.px + (Math.random() - 0.5) * 0.8, this.hAt(c.px, c.py) + Math.random() * 1.4, c.py + (Math.random() - 0.5) * 0.8, '#a0e0ff', { life: 0.5, vy: 0.8 });
    // unexplored logging camp: smoke from a smouldering slash pile to walk toward
    for (const o of c.pois || []) if (o.k === 'crash2' && !o.found && Math.random() < dt * 4) this.burst(o.x, 1, o.y, 1, '#555a60', 0.3, 3, -0.2, 4, 'smoke');
  },
  meteorFx(x, z) {
    const h = this.hAt(x, z);
    for (let k = 0; k < 24; k++) { const t = k / 24; this.glowP(x - 8 * (1 - t), h + 14 * (1 - t), z - 5 * (1 - t), k % 3 ? '#ffb040' : '#fff0c0', { life: 0.3 + t * 0.5 }); }
    this.burst(x, 0.3, z, 40, '#7a6a5a', 6, 5, 9, 1.2);
    this.ring(x, z, 0.2, 3.2, '#ffa040', 0.8, 0.9, 0.15);
    this.lightFlash(x, z, '#ffb060', 8, 0.8, 3);
    this.shake && this.near(x, z, 25) && this.shake(0.35);
  },
  dropFx(x, z) { this.burst(x, 0.5, z, 30, '#ff8a30', 2, 3, -0.3, 2, 'smoke'); this.ring(x, z, 0.2, 2, '#ffb060', 0.8); },
  poiFx(x, z) { this.ring(x, z, 0.3, 5, '#ffe080', 1.2, 0.9, 0.15); for (let k = 0; k < 30; k++) { const a = Math.random() * TAU; this.glowP(x + Math.cos(a) * 2, this.hAt(x, z) + 0.5, z + Math.sin(a) * 2, '#fff0a0', { life: 1.2, vy: 2.5 }); } },
  pocketFx(i) { const x = i % W + 0.5, z = (i / W | 0) + 0.5; for (let k = 0; k < 20; k++) this.glowP(x, this.hAt(x, z) + 0.4, z, k % 2 ? '#d090ff' : '#fff', { life: 0.8, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 2, vz: (Math.random() - 0.5) * 3 }); },
  repairFx(x, z, fine) { for (let k = 0; k < (fine ? 24 : 10); k++) this.glowP(x + (Math.random() - 0.5) * 0.4, this.hAt(x, z) + 1, z + (Math.random() - 0.5) * 0.4, fine ? '#ffe070' : '#ffb060', { life: 0.5, vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2, vz: (Math.random() - 0.5) * 3 }); },

  // ------------------------------------------------------------ minimap ---
  drawMinimap(ctx, size) {
    _mini.call(this, ctx, size);
    const c = this.c; if (!c) return;
    const k = size / W, t = performance.now() / 1000;
    // Tracker (Scavenging 40): animals show up
    if (c.sk && c.sk('scavenging') >= 40) for (const e of c.enemies.values()) { if (EN[e.type].hostile) continue; ctx.fillStyle = '#e8d8a0'; ctx.fillRect(e.x * k - 1, e.y * k - 1, 2, 2); }
    // daytime events
    for (const m of (c.camp && c.camp.markers) || []) {
      const x = m.x / 100 * k, y = m.y / 100 * k, r = 4 + Math.sin(t * 4) * 1.5;
      ctx.strokeStyle = { drop: '#ff9a30', herd: '#a0e070', meteor: '#d090ff' }[m.k] || '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    }
    // expedition sites
    ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const o of c.pois || []) {
      if (!o.found && !o.known) continue;
      const x = o.x * k, y = o.y * k;
      ctx.fillStyle = o.found ? POIS[o.k].col : '#ffffff80'; ctx.strokeStyle = '#000';
      ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 5, y); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (!o.found) { ctx.fillStyle = '#000'; ctx.fillText('?', x, y + 0.5); }
    }
  },
});

// ---------------------------------------------------------- item icons ---
const ALIAS = { wolf_hood: 'fur_hat', plated_armor: 'armor_leather', trail_boots: 'boots', grip_gloves: 'gloves', crystal_charm: 'charm', bone_talisman: 'charm', jerky: 'meat', glowfin: 'fish', board: 'workbench' };
const _draw = Draw2D.drawItem;
Draw2D.drawItem = function (ctx, k, x, y, s) {
  const a = ALIAS[k]; if (!a || !IT[a]) return _draw.call(this, ctx, k, x, y, s);
  _draw.call(this, ctx, a, x, y, s);
  const r = s / 2, d = IT[k];
  ctx.save(); ctx.translate(x, y);
  if (k === 'glowfin' || k === 'jerky' || k === 'board') {
    ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = d.c + '99'; ctx.fillRect(-r, -r, s, s);
  } else if (IT[k].gear) {
    ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = d.c + '55'; ctx.fillRect(-r, -r, s, s);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffd060'; ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(1, s / 20);
    ctx.beginPath(); ctx.arc(r * 0.62, -r * 0.62, r * 0.28, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#000'; ctx.font = `bold ${Math.round(s * 0.26)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('II', r * 0.62, -r * 0.6);
  }
  if (k === 'bone_talisman') { ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#f0e8d0'; ctx.fillRect(-r * 0.1, -r * 0.5, r * 0.2, r * 0.9); }
  ctx.restore();
};
})();
