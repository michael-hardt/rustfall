// ============================================================================
// 3D: companion dogs. The model is built from breed data (colours and
// proportions), so the Beagle and a future Golden Retriever share one builder.
// Beagle: white legs, chest, muzzle, blaze and tail tip; black saddle; tan
// head, long drop ears and hips; an upright "stern" tail that wags.
// ============================================================================
(() => {
const _reset = Render.onReset, _frame = Render.onFrame, _mini = Render.drawMinimap;
Object.assign(Render, {
  onReset() {
    if (_reset) _reset.call(this);
    if (this.dogRoot) this.scene.remove(this.dogRoot);
    this.dogRoot = new THREE.Group(); this.scene.add(this.dogRoot);
    this.dogMeshes = new Map();
  },
  makeDog(breed) {
    const B = DOG_BREEDS[breed] || DOG_BREEDS.beagle, s = B.size;
    const M = (c, o) => this.mat(c, Object.assign({ roughness: 0.95 }, o || {}));
    const coat = M(B.coat), tan = M(B.tan), saddle = B.saddle ? M(B.saddle) : tan, nose = M(B.nose, { roughness: 0.4 }), tip = M(B.tailTip);
    const g = new THREE.Group(), body = new THREE.Group(), P = { legs: [] };
    g.add(body); P.body = body;
    const L = B.legLen, R = B.bodyR, len = B.bodyLen, by = L + R * 0.85;
    // torso (white underneath), saddle on top, tan over shoulders and hips
    const torso = this.mesh(this.geo(`dogT${R},${len}`, () => new THREE.CapsuleGeometry(R, len, 4, 10)), coat, 0, by, 0); torso.rotation.z = Math.PI / 2; body.add(torso);
    if (B.saddle) {
      const sd = this.mesh(this.geo(`dogS${R},${len}`, () => new THREE.CapsuleGeometry(R * 1.04, len * 0.8, 4, 10)), saddle, -0.02, by + R * 0.28, 0);
      sd.rotation.z = Math.PI / 2; sd.scale.set(0.8, 1, 0.95); body.add(sd);
      for (const z of [-1, 1]) { const hip = this.sph(R * 0.62, tan, -len * 0.42, by + R * 0.12, z * R * 0.55, 10); hip.scale.set(1.1, 1, 0.7); body.add(hip); }
      const sh = this.sph(R * 0.9, tan, len * 0.42, by + R * 0.2, 0, 10); sh.scale.set(0.7, 0.9, 1.02); body.add(sh);
    }
    // legs: white, with tan tops on the hind legs (pivots at the hip/shoulder)
    for (const [lx, lz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const piv = new THREE.Group(); piv.position.set(lx * len * 0.45, L + 0.02, lz * R * 0.55);
      piv.add(this.mesh(this.geo(`dogL${L}`, () => new THREE.CylinderGeometry(0.03 * s / 0.8, 0.026 * s / 0.8, L, 6)), coat, 0, -L / 2, 0));
      piv.add(this.sph(0.034 * s / 0.8, coat, 0.01, -L + 0.01, 0, 6));
      if (lx < 0 && B.saddle) piv.add(this.sph(0.05 * s / 0.8, tan, 0, -0.02, 0, 6));
      piv.userData.ph = lx * lz > 0 ? 0 : Math.PI; piv.userData.front = lx > 0;
      body.add(piv); P.legs.push(piv);
    }
    // neck and head
    const neck = new THREE.Group(); neck.position.set(len * 0.5 + R * 0.4, by + R * 0.45, 0); body.add(neck); P.neck = neck;
    const nk = this.cyl(R * 0.55, R * 0.7, R * 1.1, tan, 0, 0.02, 0, 8); nk.rotation.z = -0.6; neck.add(nk);
    const head = new THREE.Group(); head.position.set(R * 0.45, R * 0.75, 0); neck.add(head); P.head = head;
    const hr = B.headR;
    const skull = this.sph(hr, tan, 0, 0, 0, 12); skull.scale.set(1.05, 0.95, 0.92); head.add(skull);
    const muz = this.mesh(this.geo(`dogM${B.muzzle}`, () => new THREE.CapsuleGeometry(B.muzzle * 0.55, B.muzzle * 0.8, 4, 8)), B.saddle ? coat : tan, hr * 0.95, -hr * 0.3, 0);
    muz.rotation.z = Math.PI / 2; muz.scale.set(0.9, 1, 1); head.add(muz);
    if (B.saddle) { const blaze = this.box(hr * 1.1, hr * 0.12, hr * 0.28, B.coat, hr * 0.55, hr * 0.62, 0); blaze.rotation.z = -0.35; head.add(blaze); }
    head.add(this.sph(hr * 0.24, nose, hr * 1.55, -hr * 0.18, 0, 8));
    const eye = this.mat('#2a1608', { roughness: 0.3 });
    for (const z of [-1, 1]) head.add(this.sph(hr * 0.14, eye, hr * 0.72, hr * 0.32, z * hr * 0.5, 6));
    // long drop ears hanging beside the head, on pivots so they can swing
    P.ears = [];
    for (const z of [-1, 1]) {
      const ep = new THREE.Group(); ep.position.set(hr * 0.05, hr * 0.5, z * hr * 0.88); head.add(ep);
      const ear = this.box(hr * 0.95, B.earLen, 0.03, B.saddle ? B.tan : B.coat, 0, -B.earLen / 2, 0);
      ear.scale.z = 1; ep.add(ear); const lobe = this.sph(hr * 0.48, B.saddle ? tan : coat, 0, -B.earLen, 0, 8); lobe.scale.set(1, 0.6, 0.2); ep.add(lobe);
      ep.rotation.x = z * 0.18; P.ears.push(ep);
    }
    // tail: carried upright, white tip (feathered for retrievers)
    const tail = new THREE.Group(); tail.position.set(-len * 0.5 - R * 0.6, by + R * 0.5, 0); body.add(tail); P.tail = tail;
    const tl = B.tail === 'feather' ? 0.26 : 0.2;
    const t1 = this.cyl(0.022, 0.035, tl, B.saddle ? B.saddle : B.coat, 0, tl / 2, 0, 6); tail.add(t1);
    if (B.tail === 'feather') { const f = this.sph(0.06, coat, -0.02, tl * 0.55, 0, 8); f.scale.set(0.6, 2, 0.5); tail.add(f); }
    tail.add(this.sph(0.03, tip, 0, tl, 0, 6));
    tail.rotation.z = 0.5;
    g.traverse(m => { if (m.isMesh) m.castShadow = true; });
    g.scale.setScalar(1.15);
    return { g, P, breed };
  },
  dogTag(o, text, color) {
    if (o.tagText === text) return;
    if (o.tag) o.g.remove(o.tag);
    if (!text) { o.tag = null; o.tagText = ''; return; }
    o.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.textTex(text, color), depthTest: false, transparent: true }));
    o.tag.scale.set(1.5, 0.37, 1); o.tag.position.y = 0.95; o.tag.renderOrder = 8; o.tag.layers.set(1); o.g.add(o.tag); o.tagText = text;
  },
  dogBark(d) { const o = this.dogMeshes.get(d.id); if (o) o.barkT = 0.35; },
  dogHearts(d) { for (let k = 0; k < 4; k++) this.glowP(d.x + (Math.random() - 0.5) * 0.4, this.hAt(d.x, d.y) + 0.6 + Math.random() * 0.3, d.y + (Math.random() - 0.5) * 0.4, '#ff6a8a', { life: 1, vy: 0.7 }); const o = this.dogMeshes.get(d.id); if (o) o.happyT = 1.5; },
  dogSniffFx(d) { this.ring(d.x, d.y, 0.3, 2.5, '#ffd060', 0.5, 0.8, 0.05); },
  syncDogs(time, dt) {
    const c = this.c; if (!c || !c.dogs || !this.dogRoot) return;
    const seen = new Set();
    for (const d of c.dogs.values()) {
      seen.add(d.id);
      let o = this.dogMeshes.get(d.id);
      if (!o || o.breed !== d.breed) { if (o) this.dogRoot.remove(o.g); o = this.makeDog(d.breed); this.dogMeshes.set(d.id, o); this.dogRoot.add(o.g); o.seed = Math.random() * 10; }
      if (!this.near(d.x, d.y, 70)) { o.g.visible = false; continue; }
      o.g.visible = true;
      const moving = Math.hypot(d.x - (o.px ?? d.x), d.y - (o.py ?? d.y)) / Math.max(dt, 1e-3);
      o.px = d.x; o.py = d.y;
      // face the way it's going, or the way the server says
      const want = moving > 0.3 ? Math.atan2(d.y - (o.lastY ?? d.y), d.x - (o.lastX ?? d.x)) : d.a;
      if (moving > 0.3) { o.lastX = d.x; o.lastY = d.y; } else { o.lastX = d.x; o.lastY = d.y; }
      o.yaw = o.yaw == null ? want : o.yaw + Math.atan2(Math.sin(want - o.yaw), Math.cos(want - o.yaw)) * Math.min(1, dt * 10);
      o.g.position.set(d.x, this.hAt(d.x, d.y), d.y); o.g.rotation.y = -o.yaw;
      const P = o.P, st = d.st, t = time + o.seed;
      o.happyT = Math.max(0, (o.happyT || 0) - dt); o.barkT = Math.max(0, (o.barkT || 0) - dt);
      // gait
      const gait = moving > 3 ? 16 : moving > 0.3 ? 10 : 0, amp = moving > 3 ? 0.75 : 0.5;
      let bodyY = 0, bodyRot = 0, headRot = 0, legFold = 0, roll = 0;
      if (st === 'sit' || st === 'stay') { bodyRot = 0.55; bodyY = -0.05; legFold = 1; headRot = -0.25; }
      else if (st === 'lie') { bodyY = -0.15; legFold = 2; headRot = 0.1 + Math.sin(t * 0.5) * 0.05; }
      else if (st === 'ko') { bodyY = -0.15; legFold = 2; roll = 1.2; headRot = 0.3; }
      else if (st === 'sniff' || (gait && d.trust === undefined)) { headRot = 0.55; }
      else if (st === 'point') { headRot = -0.15; }
      if (st === 'sniff') headRot = 0.6 + Math.sin(t * 14) * 0.08;
      if (!d.owner) headRot = Math.max(headRot, 0.3);       // a wary stray keeps its head low
      P.body.position.y = lerp(P.body.position.y, bodyY + (gait ? Math.abs(Math.sin(t * gait)) * 0.02 : 0) + (o.happyT > 0 ? Math.abs(Math.sin(t * 12)) * 0.05 : 0), Math.min(1, dt * 8));
      P.body.rotation.z = lerp(P.body.rotation.z, bodyRot, Math.min(1, dt * 6));
      P.body.rotation.x = lerp(P.body.rotation.x, roll, Math.min(1, dt * 4));
      for (const l of P.legs) {
        const fold = legFold === 1 ? (l.userData.front ? -0.55 : 1.5) : legFold === 2 ? (l.userData.front ? 1.3 : -1.3) : 0;
        l.rotation.z = gait && !legFold ? Math.sin(t * gait + l.userData.ph) * amp : lerp(l.rotation.z, fold, Math.min(1, dt * 6));
      }
      P.neck.rotation.z = lerp(P.neck.rotation.z, -headRot + (o.barkT > 0 ? Math.sin(o.barkT * 40) * 0.15 : 0), Math.min(1, dt * 8));
      // ears swing with movement; tail wags (fast when happy, still when hurt)
      for (const [k, e] of P.ears.entries()) e.rotation.z = (gait ? Math.sin(t * gait + k) * 0.25 : 0) + (st === 'fight' ? -0.3 : 0);
      const wag = st === 'ko' ? 0 : o.happyT > 0 || st === 'point' ? 22 : !d.owner ? (d.trust > 0 ? 9 : 2) : gait ? 8 : 5;
      P.tail.rotation.x = Math.sin(t * wag) * (o.happyT > 0 ? 0.7 : 0.35);
      P.tail.rotation.z = st === 'ko' || (!d.owner && !d.trust) ? 1.4 : st === 'point' ? 1.2 : 0.35;
      if (st === 'fight' && Math.sin(t * 7) > 0.8) { o.g.position.x += Math.cos(o.yaw) * 0.12; o.g.position.z += Math.sin(o.yaw) * 0.12; }
      // name tag: yours shows its name, a stray shows how close it is to trusting you
      const mine = d.owner === c.me;
      if (!d.owner) this.dogTag(o, `🐾 Stray ${DOG_BREEDS[d.breed].n}${d.trust ? ` (${d.trust}/${DOG_TRUST})` : ''}`, '#e8c890');
      else this.dogTag(o, d.name ? (mine ? '🐾 ' + d.name : d.name) : '', mine ? '#ffd890' : '#d0d0d0');
    }
    for (const [id, o] of this.dogMeshes) if (!seen.has(id)) { this.dogRoot.remove(o.g); this.dogMeshes.delete(id); }
  },
  onFrame(dt, time) {
    if (_frame) _frame.call(this, dt, time);
    this.syncDogs(time, dt);
    const c = this.c; if (!c || !c.dogFinds) return;
    const now = performance.now();
    c.dogFinds = c.dogFinds.filter(f => f.t > now);
    for (const f of c.dogFinds) if (Math.random() < dt * 3 && this.near(f.x, f.y, 40)) this.glowP(f.x + (Math.random() - 0.5) * 0.6, this.hAt(f.x, f.y) + 0.2, f.y + (Math.random() - 0.5) * 0.6, '#ffd060', { life: 1, vy: 0.9 });
  },
  drawMinimap(ctx, size) {
    _mini.call(this, ctx, size);
    const c = this.c; if (!c || !c.dogs) return;
    const k = size / W, t = performance.now() / 1000;
    for (const d of c.dogs.values()) {
      if (d.owner === c.me) { ctx.fillStyle = '#ffd890'; ctx.beginPath(); ctx.arc(d.x * k, d.y * k, 2.2, 0, TAU); ctx.fill(); }
      else if (!d.owner && c.strayAt && c.strayAt.t > performance.now()) { ctx.strokeStyle = '#e8c890'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(d.x * k, d.y * k, 3 + Math.sin(t * 3), 0, TAU); ctx.stroke(); }
    }
    for (const f of c.dogFinds || []) { ctx.fillStyle = '#ffd060'; ctx.font = '9px system-ui'; ctx.fillText('🐾', f.x * k - 4, f.y * k + 3); }
  },
});
})();
