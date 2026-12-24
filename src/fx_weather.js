// ============================================================================
// 3D: weather and seasons. Rain and snow around the camera, sky and fog that
// follow the weather, lightning, seasonal ground and foliage tints, and the
// lean-to shelter model.
// ============================================================================
(() => {
const _reset = Render.onReset, _frame = Render.onFrame, _cb = Render.makeCustomB;
const N_RAIN = 2600, N_SNOW = 2200, BOX = 26, TOP = 18;
// how each weather tints the sky and light (mixed toward the clear-day colour)
const SKY = { clear: [null, 0], cloudy: ['#8a96a4', 0.45], rain: ['#5e6a78', 0.65], storm: ['#2e3644', 0.82], fog: ['#b8c0c6', 0.7], snow: ['#c4ccd6', 0.55], blizzard: ['#dde4ea', 0.85], heat: ['#f0c890', 0.3] };
const LIGHT = { clear: 1, cloudy: 0.72, rain: 0.55, storm: 0.38, fog: 0.62, snow: 0.7, blizzard: 0.5, heat: 1.15 };
// season tints for the ground texture
const GROUND = { winter: ['#e8eef4', 0.72], autumn: ['#b0702a', 0.22], spring: ['#6ac050', 0.1], summer: [null, 0] };

Object.assign(Render, {
  onReset() {
    if (_reset) _reset.call(this);
    this.wxSeasonSig = null;
    if (this.wxPts) { this.scene.remove(this.wxPts.rain); this.scene.remove(this.wxPts.snow); }
    const mk = (n, col, size, op) => {
      const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * BOX * 2; pos[i * 3 + 1] = Math.random() * TOP; pos[i * 3 + 2] = (Math.random() - 0.5) * BOX * 2; }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const m = new THREE.PointsMaterial({ color: col, size, transparent: true, opacity: op, depthWrite: false, map: this.dotTex(), sizeAttenuation: true });
      const p = new THREE.Points(g, m); p.frustumCulled = false; p.visible = false; this.scene.add(p); return p;
    };
    // rain is drawn as stretched streaks: line segments, two vertices per drop
    const rg = new THREE.BufferGeometry(), rp = new Float32Array(N_RAIN * 6);
    for (let i = 0; i < N_RAIN; i++) { const x = (Math.random() - 0.5) * BOX * 2, y = Math.random() * TOP, z = (Math.random() - 0.5) * BOX * 2; rp.set([x, y, z, x, y + 0.5, z], i * 6); }
    rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#aabbd0', transparent: true, opacity: 0.45, depthWrite: false }));
    rain.frustumCulled = false; rain.visible = false; this.scene.add(rain);
    this.wxPts = { rain, snow: mk(N_SNOW, '#ffffff', 0.13, 0.9) };
    this.wxAmt = null; this.flashT = 0;
  },
  // the season repaints the ground texture (snow in winter, gold in autumn)
  onSeason() { this.wxSeasonSig = null; },
  applySeason() {
    const c = this.c, s = c.wx && c.wx.season; if (!s || !this.groundTex) return;
    if (this.groundBaseFor !== this.groundTex) { this.groundBase = null; this.groundBaseFor = this.groundTex; this.wxSeasonSig = null; }
    if (this.wxSeasonSig === s) return;
    const cv = this.groundTex.image; if (!cv || !cv.getContext) return;
    if (!this.groundBase) { this.groundBase = document.createElement('canvas'); this.groundBase.width = cv.width; this.groundBase.height = cv.height; this.groundBase.getContext('2d').drawImage(cv, 0, 0); }
    const ctx = cv.getContext('2d'); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(this.groundBase, 0, 0);
    const [col, a] = GROUND[s];
    if (col) {
      ctx.globalAlpha = a; ctx.fillStyle = col; ctx.fillRect(0, 0, cv.width, cv.height);
      if (s === 'winter') { ctx.globalAlpha = 0.35; for (let i = 0; i < 4000; i++) { ctx.fillStyle = Math.random() < 0.5 ? '#ffffff' : '#d8e4ee'; ctx.fillRect(Math.random() * cv.width, Math.random() * cv.height, 2, 2); } }
      ctx.globalAlpha = 1;
    }
    this.groundTex.needsUpdate = true; this.wxSeasonSig = s;
  },
  makeCustomB(t, g, P, add) {
    if (t === 'shelter') {
      const wood = this.mat('#7a5a38', { roughness: 0.95 }), hide = this.mat('#9a7448', { roughness: 1, side: THREE.DoubleSide });
      add(this.box(0.08, 1.5, 0.08, wood, -0.85, 0.75, -0.55)); add(this.box(0.08, 1.5, 0.08, wood, 0.85, 0.75, -0.55));
      add(this.box(0.08, 0.7, 0.08, wood, -0.85, 0.35, 0.6)); add(this.box(0.08, 0.7, 0.08, wood, 0.85, 0.35, 0.6));
      const roof = this.box(1.9, 0.05, 1.45, hide, 0, 1.1, 0.02); roof.rotation.x = 0.55; add(roof);
      const back = this.box(1.8, 1.3, 0.04, hide, 0, 0.7, -0.58); add(back);
      for (let k = 0; k < 5; k++) { const l = this.cyl(0.035, 0.035, 1.9, wood, 0, 1.1, -0.55 + k * 0.28, 5); l.rotation.z = Math.PI / 2; l.position.y = 1.52 - k * 0.2; add(l); }
      return true;
    }
    return _cb ? _cb.call(this, t, g, P, add) : false;
  },
  boltWarn(x, z) { for (let k = 0; k < 6; k++) this.glowP(x + (Math.random() - 0.5) * 0.6, this.hAt(x, z) + 0.1, z + (Math.random() - 0.5) * 0.6, '#c8e0ff', { life: 1.2, vy: 1.5 }); },
  boltHit(x, z) {
    const gy = this.hAt(x, z), pts = [];
    let px = x, pz = z;
    for (let y = gy + 40; y > gy; y -= 2.5) { pts.push(new THREE.Vector3(px, y, pz)); px += (Math.random() - 0.5) * 1.6; pz += (Math.random() - 0.5) * 1.6; }
    pts.push(new THREE.Vector3(x, gy, z));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#eef4ff', transparent: true, opacity: 1 }));
    this.scene.add(line); this.flashT = 0.35;
    this.burst(x, 0.2, z, 24, '#ffffff', 3, 2, -6, 0.6);
    this.burst(x, 0.2, z, 10, '#555', 0.6, 1.5, -0.2, 2, 'smoke');
    let t = 0; const tick = () => { t += 1 / 60; line.material.opacity = Math.max(0, 1 - t * 4); if (t < 0.3) requestAnimationFrame(tick); else { this.scene.remove(line); line.geometry.dispose(); line.material.dispose(); } }; tick();
  },
  onFrame(dt, time) {
    if (_frame) _frame.call(this, dt, time);
    const c = this.c; if (!c || !c.ready || !c.wx || !this.wxPts) return;
    this.applySeason();
    const k = c.wx.k, cam = this.camera.position;
    this.wxDt = dt;
    // precipitation follows the camera; none falls inside a shelter's roof
    const raining = k === 'rain' || k === 'storm', snowing = k === 'snow' || k === 'blizzard';
    const R = this.wxPts.rain, S = this.wxPts.snow, ox = cam.x, oz = cam.z, oy = this.hAt(c.px, c.py);
    R.visible = raining; S.visible = snowing;
    if (raining) {
      const pos = R.geometry.attributes.position.array, n = k === 'storm' ? N_RAIN : N_RAIN * 0.55, sp = 22 * dt, wind = k === 'storm' ? 0.35 : 0.08;
      R.geometry.setDrawRange(0, n * 2);
      for (let i = 0; i < n; i++) {
        const j = i * 6; let x = pos[j], y = pos[j + 1] - sp, z = pos[j + 2];
        if (y < oy - 1 || Math.abs(x - ox) > BOX || Math.abs(z - oz) > BOX) { x = ox + (Math.random() - 0.5) * BOX * 2; z = oz + (Math.random() - 0.5) * BOX * 2; y = oy + TOP * (0.4 + Math.random() * 0.6); }
        x += wind * sp; pos[j] = x; pos[j + 1] = y; pos[j + 2] = z; pos[j + 3] = x - wind * 0.5; pos[j + 4] = y + 0.55; pos[j + 5] = z;
      }
      R.geometry.attributes.position.needsUpdate = true;
      R.material.opacity = (k === 'storm' ? 0.55 : 0.4) * (0.5 + 0.5 * this.daylight());
      if (Math.random() < dt * (k === 'storm' ? 30 : 14)) { const a = Math.random() * TAU, d = Math.random() * 8; this.burst(c.px + Math.cos(a) * d, 0.02, c.py + Math.sin(a) * d, 2, '#c0d0e0', 0.6, 0.6, -4, 0.25); }
    }
    if (snowing) {
      const pos = S.geometry.attributes.position.array, bl = k === 'blizzard', n = bl ? N_SNOW : N_SNOW * 0.6, sp = (bl ? 3.2 : 1.4) * dt;
      S.geometry.setDrawRange(0, n);
      for (let i = 0; i < n; i++) {
        const j = i * 3; let x = pos[j], y = pos[j + 1] - sp, z = pos[j + 2];
        x += (bl ? 6 : 0.3) * dt + Math.sin(time * 1.3 + i) * 0.25 * dt; z += Math.cos(time + i * 0.7) * 0.2 * dt;
        if (y < oy - 1 || Math.abs(x - ox) > BOX || Math.abs(z - oz) > BOX) { x = ox + (Math.random() - 0.5) * BOX * 2; z = oz + (Math.random() - 0.5) * BOX * 2; y = oy + TOP * (0.3 + Math.random() * 0.7); }
        pos[j] = x; pos[j + 1] = y; pos[j + 2] = z;
      }
      S.geometry.attributes.position.needsUpdate = true;
      S.material.size = bl ? 0.17 : 0.12;
    }
    // heat shimmer and breath in the cold
    const b = c.body;
    if (b && b.feels < 2 && !c.dead && Math.random() < dt * 2.5) { const a = c.aim; this.burst(c.px + Math.cos(a) * 0.35, 1.5, c.py + Math.sin(a) * 0.35, 1, '#ffffff', 0.25, 0.25, 0, 0.9, 'smoke'); }
  },
});
// weather and fog nights apply after the day/night lighting each frame
const _ul = Render.updateLighting;
Render.updateLighting = function (time) {
  _ul.call(this, time);
  const c = this.c; if (!c || !c.ready) return;
  const dt = this.wxDt || 0.016;
  // fog nights: the world closes in
  if (c.clock >= T.day - 10 && c.camp && c.camp.night === 'fog') {
    const f = clamp((c.clock - T.day + 10) / 20, 0, 1);
    this.scene.fog.near = lerp(this.scene.fog.near, 2, f); this.scene.fog.far = lerp(this.scene.fog.far, 16, f);
  }
  if (!c.wx) return;
  const k = c.wx.k;
    // the sky darkens and the light dims under heavy weather (eased, so changes roll in)
    const target = SKY[k] || SKY.clear;
    this.wxAmt = this.wxAmt == null ? target[1] : lerp(this.wxAmt, target[1], Math.min(1, dt * 0.4));
    this.wxCol = target[0] || this.wxCol || '#8a96a4';
    if (this.wxAmt > 0.01) {
      const col = new THREE.Color(this.wxCol), a = this.wxAmt, L = this.daylight();
      col.multiplyScalar(0.25 + 0.75 * L);
      this.scene.background.lerp(col, a); this.scene.fog.color.lerp(col, a);
      this.skyMat.uniforms.top.value.lerp(col.clone().convertLinearToSRGB(), a);
      this.skyMat.uniforms.bot.value.lerp(col.clone().convertLinearToSRGB(), a);
    }
    const lm = lerp(1, LIGHT[k] || 1, Math.min(1, (this.wxAmt || 0) / Math.max(0.01, target[1] || 1)));
    this.sun.intensity *= lm; this.hemi.intensity *= 0.6 + 0.4 * lm;
    this.sunSprite.visible = !(k === 'storm' || k === 'blizzard' || k === 'fog' || k === 'rain');
    const vis = WEATHER[k].vis;
    if (vis < 1) { this.scene.fog.near *= lerp(1, vis, 0.85); this.scene.fog.far *= lerp(1, vis, 0.85); }
    // lightning flash
    if (this.flashT > 0) { this.flashT -= dt; const f = Math.max(0, this.flashT) * 8; this.hemi.intensity += f; this.scene.background.lerp(new THREE.Color('#dde6ff'), Math.min(1, f * 0.2)); }
};
})();
