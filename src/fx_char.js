// ============================================================================
// Render: titles over names, skill marks and heirloom shimmer on players,
// the roll and heavy-swing animations, and models for the cabin, furniture
// and tanning rack.
// ============================================================================
(() => {
const _player = Render.onPlayer, _cb = Render.makeCustomB;
Object.assign(Render, {
  onPlayer(p, o, time, now) {
    if (_player) _player.call(this, p, o, time, now);
    const c = this.c, me = p.id === c.me, id = (c.ident && c.ident[p.id]) || ['', 0, 0];
    const sig = id.join('|');
    if (o.charSig !== sig) { o.charSig = sig; this.charDress(o, p, id); }
    // heirloom shimmer
    if (id[2] && o.P.heirP && Math.random() < 0.04 * id[2]) { const a = Math.random() * TAU; this.glowP(p.x + Math.cos(a) * 0.3, this.hAt(p.x, p.y) + 0.4 + Math.random() * 1, p.y + Math.sin(a) * 0.3, id[2] >= 3 ? '#ffd860' : '#e8e0c8', { life: 0.7, vy: 0.5 }); }
    if (o.P.ember) { const t = time * 2.2; o.P.ember.position.set(Math.cos(t) * 0.42, 1.15 + Math.sin(t * 1.7) * 0.12, Math.sin(t) * 0.42); }
    // dodge roll: tumble along the roll direction
    const rt = p.rollT ? (now - p.rollT) / (ROLL.time * 1000) : 2;
    if (rt < 1) {
      o.g.rotation.y = -(p.rollA ?? (me ? c.aim : p.a));
      o.g.rotation.z = -rt * TAU; o.g.position.y += 0.45 * Math.sin(rt * Math.PI);
      o.g.scale.y = 1 - Math.sin(rt * Math.PI) * 0.35;
    } else if (o.g.rotation.z) { o.g.rotation.z = 0; o.g.scale.y = 1; }
    // heavy swing: wind up while charging, big overhead chop on release
    const charge = me ? c.heavyC : 0;
    if (charge > 0.05) {
      const k = clamp(charge / HEAVY.max, 0, 1);
      o.P.armR.rotation.z = 2.4 + k * 0.6 + (charge >= HEAVY.charge ? Math.sin(time * 40) * 0.05 : 0);
      o.P.armL.rotation.z = 1.4 + k * 0.4;
      if (charge >= HEAVY.charge && Math.random() < 0.3) this.glowP(p.x, this.hAt(p.x, p.y) + 1.9, p.y, '#ffe8b0', { life: 0.3, vy: 0.8 });
    } else if (p.heavyT && now - p.heavyT < 380) {
      const s = (now - p.heavyT) / 380;
      o.P.armR.rotation.z = 3 - s * 4.2; o.P.armL.rotation.z = 1.8 - s * 2.6;
    }
  },
  charDress(o, p, id) {
    const P = o.P, g = o.g;
    if (P.charG) { (P.charG.parent || g).remove(P.charG); P.charG = null; }
    if (P.charArm) { P.charArm.parent && P.charArm.parent.remove(P.charArm); P.charArm = null; }
    if (P.titleTag) { g.remove(P.titleTag); P.titleTag = null; }
    P.ember = null; P.heirP = !!id[2];
    const [title, marks] = id, G = new THREE.Group(); P.charG = G; g.add(G);
    if (title && p.id !== this.c.me) {
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.textTex('« ' + title + ' »', '#ffd890'), depthTest: false, transparent: true }));
      tag.scale.set(1.3, 0.32, 1); tag.position.y = 2.2; tag.renderOrder = 8; tag.layers.set(1); g.add(tag); P.titleTag = tag;
    }
    const has = b => marks & (1 << b), add = m => { G.add(m); return m; };
    const steel = this.mat('#8a929a', { roughness: 0.4, metalness: 0.7 }), leather = this.mat('#6a4628', { roughness: 0.9 });
    if (has(0)) { // pick on the back
      const pk = new THREE.Group(); pk.position.set(-0.24, 1.0, 0.05); pk.rotation.x = 0.5;
      pk.add(this.cyl(0.02, 0.02, 0.7, this.mat('#6a4a2a'), 0, 0, 0, 5));
      const head = this.box(0.04, 0.05, 0.38, steel, 0, 0.33, 0); pk.add(head); add(pk);
    }
    if (has(1)) { // lure in the hat
      add(this.cyl(0.006, 0.006, 0.16, this.mat('#ddd'), -0.02, 1.48, 0.1, 4)).rotation.x = -0.4;
      add(this.sph(0.03, this.mat('#e04030', { emissive: '#601808' }), -0.02, 1.55, 0.14, 6));
    }
    if (has(2)) { // tool belt and wrench
      add(this.box(0.27, 0.06, 0.41, leather, 0, 0.66, 0));
      add(this.box(0.03, 0.22, 0.05, steel, 0.04, 0.56, 0.22));
    }
    if (has(3)) { // satchel
      add(this.box(0.2, 0.18, 0.08, this.mat('#7a6a3a'), 0.02, 0.68, -0.26));
      const strap = add(this.box(0.03, 0.7, 0.03, this.mat('#5a4a2a'), 0.12, 0.98, -0.02)); strap.rotation.x = 0.6;
    }
    if (has(4)) add(this.box(0.03, 0.5, 0.32, this.mat('#e8e4d8', { roughness: 1 }), 0.135, 0.78, 0)); // apron
    if (has(5)) { add(this.cyl(0.015, 0.015, 0.24, this.mat('#6a4a2a'), 0.02, 0.6, 0.23, 5)); add(this.box(0.05, 0.05, 0.12, steel, 0.02, 0.73, 0.23)); } // hammer
    if (has(6)) { const b = add(this.box(0.26, 0.05, 0.05, this.mat('#4a3420'), 0, 0.95, 0)); b.scale.set(1, 1, 8.6); b.rotation.x = 0.7; for (let k = 0; k < 5; k++) add(this.box(0.02, 0.06, 0.02, this.mat('#c8a040', { metalness: 0.6 }), 0.13, 0.82 + k * 0.07, -0.16 + k * 0.08)); }
    if (has(7)) { const pa = this.box(0.18, 0.08, 0.16, steel, 0, 1.17, 0.21); pa.rotation.x = 0.35; add(pa); }
    if (has(8)) { const sc = this.mat('#b03030', { roughness: 1 }); add(this.cyl(0.13, 0.13, 0.07, sc, 0, 1.17, 0, 10)); const tail = add(this.box(0.04, 0.28, 0.07, sc, -0.13, 1.0, 0.07)); tail.rotation.z = 0.3; }
    if (has(9)) { const br = this.cyl(0.05, 0.05, 0.12, leather, 0, -0.32, 0, 8); P.armL.add(br); P.charArm = br; }
    if (has(10)) { P.ember = this.mesh(this.geo('s0.05,8', () => new THREE.SphereGeometry(0.05, 8, 6)), new THREE.MeshBasicMaterial({ color: 0xff9040, toneMapped: false }), 0, 1.2, 0, false); add(P.ember); }
    if (has(11)) { const sc = this.mat('#c07a70', { roughness: 1 }); for (let k = 0; k < 3; k++) { const s = add(this.box(0.015, 0.012, 0.06, sc, 0.125, 1.33 - k * 0.025, 0.03 + k * 0.012)); s.rotation.x = 0.6; } }
  },
  makeCustomB(t, g, P, add) {
    const wood = () => this.mat('#7a5a38', { roughness: 0.95 });
    if (t === 'cabin') {
      const log = this.mat('#8a6440', { roughness: 0.95 }), dark = this.mat('#4a3420', { roughness: 1 }), roofM = this.mat('#5a4a3a', { roughness: 1 });
      // log walls, open door on the +x side
      for (let k = 0; k < 7; k++) {
        const y = 0.12 + k * 0.2;
        for (const z of [-0.85, 0.85]) { const l = this.cyl(0.1, 0.1, 1.95, log, 0, y, z, 7); l.rotation.z = Math.PI / 2; add(l); }
        { const l = this.cyl(0.1, 0.1, 1.85, log, -0.88, y, 0, 7); l.rotation.x = Math.PI / 2; add(l); }
        if (k >= 5) { const l = this.cyl(0.1, 0.1, 1.85, log, 0.88, y, 0, 7); l.rotation.x = Math.PI / 2; add(l); }
        else for (const z of [-0.6, 0.6]) { const l = this.cyl(0.1, 0.1, 0.6, log, 0.88, y, z, 7); l.rotation.x = Math.PI / 2; add(l); }
      }
      for (const s of [-1, 1]) { const r = this.box(2.3, 0.08, 1.25, roofM, 0, 1.75, s * 0.5); r.rotation.x = s * 0.62; add(r); }
      add(this.box(0.04, 0.5, 0.6, dark, 0.95, 0.95, 0)).visible = false;
      add(this.box(0.26, 0.6, 0.26, this.mat('#7a7068'), -0.5, 1.95, -0.45)); // chimney
      add(this.box(0.05, 0.3, 0.3, this.mat('#ffd880', { emissive: '#a07020' }), -0.9, 0.85, 0.4)); // window glow
      return true;
    }
    if (t === 'bed') { add(this.box(0.9, 0.25, 0.5, wood(), 0, 0.15, 0)); add(this.box(0.8, 0.08, 0.45, this.mat('#a08060', { roughness: 1 }), 0, 0.32, 0)); add(this.box(0.18, 0.08, 0.34, this.mat('#e0d8c8'), -0.3, 0.38, 0)); return true; }
    if (t === 'rug') { const r = this.cyl(0.45, 0.45, 0.02, this.mat('#b08860', { roughness: 1 }), 0, 0.02, 0, 12); r.scale.z = 0.7; add(r); return true; }
    if (t === 'stove') {
      const iron = this.mat('#3a3a40', { roughness: 0.6, metalness: 0.6 });
      add(this.box(0.55, 0.5, 0.45, iron, 0, 0.3, 0)); add(this.cyl(0.07, 0.07, 0.9, iron, -0.1, 0.95, 0, 8));
      add(this.box(0.05, 0.18, 0.25, this.mat('#ff8030', { emissive: '#c04010' }), 0.28, 0.28, 0)); return true;
    }
    if (t === 'shelf') { const w = wood(); add(this.box(0.25, 1.1, 0.8, w, -0.1, 0.55, 0)); for (const y of [0.3, 0.65, 1.0]) add(this.box(0.35, 0.04, 0.8, w, 0, y, 0)); add(this.sph(0.08, this.mat('#ffd060', { metalness: 0.8, roughness: 0.3 }), 0, 0.73, -0.2, 8)); add(this.box(0.1, 0.14, 0.1, this.mat('#a0c0e0', { metalness: 0.5 }), 0, 1.09, 0.2)); return true; }
    if (t === 'mount') {
      add(this.box(0.06, 0.5, 0.4, wood(), -0.3, 0.9, 0));
      const bone = this.mat('#e8dcc0', { roughness: 0.7 });
      add(this.sph(0.13, this.mat('#6a4a30'), -0.2, 0.95, 0, 8));
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const a = add(this.cyl(0.02, 0.03, 0.28, bone, -0.15, 1.1 + k * 0.08, s * (0.1 + k * 0.1), 5)); a.rotation.x = s * (0.6 + k * 0.3); }
      return true;
    }
    if (t === 'tanning_rack') {
      const w = wood();
      add(this.cyl(0.04, 0.04, 1.3, w, 0, 0.65, -0.5, 5)); add(this.cyl(0.04, 0.04, 1.3, w, 0, 0.65, 0.5, 5));
      const top = add(this.cyl(0.035, 0.035, 1.1, w, 0, 1.25, 0, 5)); top.rotation.x = Math.PI / 2;
      const low = add(this.cyl(0.035, 0.035, 1.1, w, 0, 0.2, 0, 5)); low.rotation.x = Math.PI / 2;
      add(this.box(0.02, 0.95, 0.85, this.mat('#b08458', { roughness: 1, side: THREE.DoubleSide }), 0, 0.72, 0));
      return true;
    }
    return _cb ? _cb.call(this, t, g, P, add) : false;
  },
});
})();
