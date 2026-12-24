// ============================================================================
// Class visuals: elemental pet models, cinematic summoning (rune circles,
// per-element channel effects, reveal bursts, orbit camera), pet attacks,
// ability effects, status markers on creatures and class outfits.
// Mixed into Render. Hooks: onReset, onFrame, onPlayer, decorate, cineUpdate.
// ============================================================================
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const ARCANE = '#c080ff';
const elColor = el => el && ELEMENTS[el] ? ELEMENTS[el].color : ARCANE;
const elGlow = el => el && ELEMENTS[el] ? ELEMENTS[el].glow : '#e0b0ff';

Object.assign(Render, {
  // ------------------------------------------------------------- state ---
  onReset() {
    this.classRoot = new THREE.Group(); this.world.add(this.classRoot);
    this.summons = new Map(); this.petMeshes = new Map();
    this.flyers = []; this.rings = []; this.beams = []; this.spikes = []; this.timers = []; this.flashes = []; this.debris = [];
    this.extraLights = []; this.cine = null; this.camera.fov = 68; this.camera.updateProjectionMatrix();
  },
  addMat(color, opacity = 1) {
    return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  },
  after(delay, fn) { this.timers.push({ t: this.time + delay, fn }); },
  emit(rate, dt, fn) { let n = rate * dt; while (n > 1) { fn(); n--; } if (Math.random() < n) fn(); },
  glowP(x, y, z, col, o) { this.addP(Object.assign({ x, y, z, col: col instanceof THREE.Color ? col : new THREE.Color(col), glow: true, float: true, life: 0.8 }, o || {})); },
  near(x, z, r) { const c = this.c; return dist(c.px, c.py, x, z) < r; },
  lightFlash(x, z, col, power, dur, h = 1.5) { this.flashes.push({ x, z, col: new THREE.Color(col).getHex(), power, dur, t: 0, h }); },

  // ------------------------------------------------- reusable effects -----
  runeTex(el) {
    const key = 'rune_' + el;
    if (this.texCache[key]) return this.texCache[key];
    const cv = document.createElement('canvas'); cv.width = cv.height = 512;
    const g = cv.getContext('2d'), rnd = mulberry32(EL_LIST.indexOf(el) * 77 + 5);
    g.translate(256, 256); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
    g.shadowColor = '#fff'; g.shadowBlur = 10;
    const circ = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); };
    circ(244, 7); circ(226, 3); circ(170, 4); circ(150, 2);
    for (let k = 0; k < 28; k++) { // procedural glyph ring
      g.save(); g.rotate(k / 28 * TAU); g.translate(0, -198); g.lineWidth = 3; g.beginPath();
      const n = 2 + (rnd() * 3 | 0);
      for (let s = 0; s < n; s++) { const x1 = (rnd() - 0.5) * 18, y1 = (rnd() - 0.5) * 22, x2 = (rnd() - 0.5) * 18, y2 = (rnd() - 0.5) * 22; g.moveTo(x1, y1); g.lineTo(x2, y2); }
      g.stroke(); g.restore();
    }
    const pts = { earth: 4, fire: 3, water: 5, air: 6, storm: 7 }[el] || 5;
    g.lineWidth = 4;
    for (const rot of [0, Math.PI / pts]) { // two interlocked polygons
      g.beginPath();
      for (let k = 0; k <= pts; k++) { const a = rot + k / pts * TAU - Math.PI / 2; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * 150, Math.sin(a) * 150); }
      g.stroke();
    }
    for (let k = 0; k < pts * 2; k++) { const a = k / (pts * 2) * TAU; g.beginPath(); g.arc(Math.cos(a) * 170, Math.sin(a) * 170, 9, 0, TAU); g.fill(); }
    g.lineWidth = 8; g.beginPath(); // alchemical element symbol
    const tri = up => { const s = up ? -1 : 1; g.moveTo(0, s * 60); g.lineTo(52, -s * 34); g.lineTo(-52, -s * 34); g.closePath(); };
    if (el === 'fire') tri(true);
    else if (el === 'water') tri(false);
    else if (el === 'air') { tri(true); g.moveTo(-38, 0); g.lineTo(38, 0); }
    else if (el === 'earth') { tri(false); g.moveTo(-38, 0); g.lineTo(38, 0); }
    else { g.moveTo(14, -70); g.lineTo(-24, 6); g.lineTo(14, 6); g.lineTo(-14, 70); }
    g.stroke();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    return (this.texCache[key] = t);
  },
  beamMat(color) { // soft light shaft: bright core, fading edges and top
    return new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(color) }, opacity: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = uv.y; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 color; uniform float opacity; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 3.0); float a = f * pow(1.0 - vY, 1.6) * opacity; gl_FragColor = vec4(color * a, a); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
  },
  gradTex() {
    if (this._grad) return this._grad;
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 128;
    const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
    return (this._grad = new THREE.CanvasTexture(cv));
  },
  ring(x, z, r0, r1, color, life, opacity = 0.9, width = 0.12) {
    const m = new THREE.Mesh(this.geo('fxring' + width, () => new THREE.RingGeometry(1 - width, 1, 72)), this.addMat(color, opacity));
    m.rotation.x = -Math.PI / 2; m.position.set(x, this.hAt(x, z) + 0.08, z); m.scale.setScalar(r0); m.renderOrder = 4;
    this.classRoot.add(m);
    this.rings.push({ m, r0, r1, life, t: 0, opacity });
  },
  beam(a, b, color, width, life) {
    const m = new THREE.Mesh(this.geo('beam', () => new THREE.CylinderGeometry(1, 1, 1, 8, 1, true)), this.addMat(color, 0.9));
    const d = b.clone().sub(a), len = d.length();
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize());
    m.scale.set(width, len, width);
    this.classRoot.add(m);
    this.beams.push({ m, life, t: 0, w: width });
  },
  bolt3(a, b, color, life, jag = 0.35, seg = 7) { // jagged lightning between two 3D points
    const pts = [];
    seg = Math.min(seg, 7);
    for (let k = 0; k <= seg; k++) {
      const f = k / seg, j = k && k < seg ? jag : 0;
      pts.push([lerp(a.x, b.x, f) + (Math.random() - 0.5) * j, lerp(a.y, b.y, f) + (Math.random() - 0.5) * j, lerp(a.z, b.z, f) + (Math.random() - 0.5) * j]);
    }
    this.line(pts, color, life);
  },
  skyStrike(x, z, color, thick = 3) {
    const gy = this.hAt(x, z), top = V3(x + (Math.random() - 0.5) * 3, gy + 22, z + (Math.random() - 0.5) * 3), bot = V3(x, gy, z);
    for (let k = 0; k < thick; k++) {
      const mid = V3(lerp(top.x, x, 0.5) + (Math.random() - 0.5) * 2, gy + 10, lerp(top.z, z, 0.5) + (Math.random() - 0.5) * 2);
      this.bolt3(top, mid, color, 0.25, 1.4); this.bolt3(mid, bot, color, 0.25, 1.0);
    }
    this.beam(top, bot, color, 0.06, 0.15);
    this.lightFlash(x, z, color, 4, 0.35, 3);
    this.burst(x, 0.1, z, 30, color, 6, 4, 6, 0.5, 'glow');
  },
  marker(x, z, color) { this.ring(x, z, 1.2, 0.3, color, 0.6, 0.9, 0.2); this.ring(x, z, 0.2, 1.0, color, 0.5, 0.6); },
  spawnFlyer(o) { // projectile with glowing head + trail
    const m = new THREE.Mesh(this.geo('flyer', () => new THREE.SphereGeometry(1, 12, 8)), this.addMat(o.color, 0.95));
    const core = new THREE.Mesh(this.geo('flyer', () => new THREE.SphereGeometry(1, 12, 8)), this.addMat('#ffffff', 0.9));
    core.scale.setScalar(0.5); m.add(core);
    m.scale.setScalar(o.size || 0.16); m.position.copy(o.from);
    this.classRoot.add(m);
    this.flyers.push(Object.assign({ m, t: 0, col: new THREE.Color(o.color) }, o));
  },

  // --------------------------------------------------------- summoning ---
  startSummon(pid, el, x, z, me) {
    this.cancelSummon(pid);
    const g = new THREE.Group(), gy = this.hAt(x, z);
    g.position.set(x, gy, z);
    const rune = new THREE.Mesh(this.geo('runeplane', () => new THREE.PlaneGeometry(2, 2)), new THREE.MeshBasicMaterial({ map: this.runeTex(el), color: elGlow(el), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    rune.rotation.x = -Math.PI / 2; rune.position.y = 0.1; rune.renderOrder = 5;
    const rune2 = rune.clone(); rune2.material = rune.material.clone(); rune2.material.color.set(elColor(el)); rune2.position.y = 0.14;
    const pillar = new THREE.Mesh(this.geo('pillar', () => new THREE.CylinderGeometry(1, 1, 1, 32, 1, true)), this.beamMat(elGlow(el)));
    pillar.visible = false;
    g.add(rune, rune2, pillar);
    const s = { el, x, z, gy, t: 0, dur: SUMMON_TIME, me, g, rune, rune2, pillar, parts: [] };
    if (el === 'earth') {
      const rm = new THREE.MeshStandardMaterial({ color: 0x6e6458, roughness: 1, flatShading: true });
      for (let k = 0; k < 14; k++) {
        const m = this.mesh(this.geo('golemRock', () => new THREE.DodecahedronGeometry(0.5, 0)), rm);
        const sc = 0.25 + Math.random() * 0.4; m.scale.set(sc, sc * 0.8, sc);
        m.userData = { a: Math.random() * TAU, r: 1.2 + Math.random() * 1.4, h: 0.5 + Math.random() * 2.4, spin: V3(Math.random() * 3, Math.random() * 3, Math.random() * 3), delay: Math.random() * 0.25 };
        m.position.y = -1; g.add(m); s.parts.push(m);
      }
    } else if (el === 'fire') {
      const col = new THREE.Mesh(this.geo('firecol', () => new THREE.ConeGeometry(0.9, 1, 20, 1, true)), this.addMat('#ff5a10', 0.42));
      col.visible = false; g.add(col); s.parts.push(col);
      const col2 = new THREE.Mesh(this.geo('firecol', () => new THREE.ConeGeometry(0.9, 1, 20, 1, true)), this.addMat('#ffb040', 0.32));
      col2.visible = false; g.add(col2); s.parts.push(col2);
    } else if (el === 'water') {
      const wm = new THREE.MeshStandardMaterial({ color: 0x3a8ad0, transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.2, emissive: 0x0a4a8a, emissiveIntensity: 0.8, side: THREE.DoubleSide, depthWrite: false });
      const col = new THREE.Mesh(this.geo('watercol', () => new THREE.CylinderGeometry(0.45, 0.75, 1, 24, 6, true)), wm);
      col.visible = false; g.add(col); s.parts.push(col);
      for (let k = 0; k < 8; k++) { const o = this.mesh(this.geo('s0.12', () => new THREE.SphereGeometry(0.12, 10, 8)), wm, 0, -1, 0, false); o.userData.ph = k / 8 * TAU; g.add(o); s.parts.push(o); }
    } else if (el === 'air') {
      for (let k = 0; k < 6; k++) {
        const m = new THREE.Mesh(this.geo('airtor', () => new THREE.TorusGeometry(1, 0.03, 6, 48)), this.addMat('#e8f8ff', 0.4));
        m.rotation.x = Math.PI / 2; m.visible = false; m.userData.k = k; g.add(m); s.parts.push(m);
      }
    }
    this.classRoot.add(g);
    this.summons.set(pid, s);
    if (me) this.startCine(el, x, z);
  },
  cancelSummon(pid) {
    const s = this.summons.get(pid); if (!s) return;
    this.classRoot.remove(s.g);
    s.g.traverse(o => { if (o.material && o.material !== this.mats) o.material.dispose && o.material.dispose(); });
    this.summons.delete(pid);
  },
  updateSummon(s, dt) {
    s.t += dt;
    const k = clamp(s.t / s.dur, 0, 1), t = s.t, x = s.x, z = s.z, gy = s.gy, col = new THREE.Color(elColor(s.el)), glow = new THREE.Color(elGlow(s.el));
    const grow = smooth01(0, 0.22, k);
    s.rune.scale.setScalar(0.01 + 2.8 * grow); s.rune.rotation.z += dt * (0.3 + k * 2.2);
    s.rune.material.opacity = grow * (0.75 + Math.sin(t * 18) * 0.15 * k);
    s.rune2.scale.setScalar(0.01 + 1.7 * smooth01(0.1, 0.35, k)); s.rune2.rotation.z -= dt * (0.6 + k * 3);
    s.rune2.material.opacity = smooth01(0.1, 0.35, k) * 0.8;
    const pk = smooth01(0.3, 1, k);
    s.pillar.visible = k > 0.3;
    s.pillar.scale.set(0.15 + pk * 0.55, 0.1 + pk * 14, 0.15 + pk * 0.55); s.pillar.position.y = s.pillar.scale.y / 2;
    s.pillar.material.uniforms.opacity.value = pk * 0.9 * (0.85 + Math.random() * 0.15);
    this.extraLights.push([x, z, 5 + k * 6, glow.getHex(), 0.4 + k * 2.2, 1.2]);
    if (s.me || this.near(x, z, 14)) this.shake(0.03 + k * (s.el === 'earth' ? 0.28 : 0.12));
    // motes drawn up from the ground into the circle (all elements)
    this.emit(40 + 80 * k, dt, () => { const a = Math.random() * TAU, r = 3 + Math.random() * 2; this.glowP(x + Math.cos(a) * r, gy + 0.2, z + Math.sin(a) * r, glow, { orbit: 1.5, ox: x, oz: z, pull: 0.9, vy: 0.4 + Math.random(), life: 1.1 }); });
    switch (s.el) {
      case 'earth': {
        const rk = smooth01(0.08, 0.6, k), conv = smooth01(0.72, 1, k);
        for (const m of s.parts) {
          const u = m.userData, rise = smooth01(u.delay, 1, rk);
          u.a += dt * (0.5 + k * 3);
          const r = u.r * (1 - conv * 0.85);
          m.position.set(Math.cos(u.a) * r, lerp(-0.8, lerp(u.h, 1.3, conv), rise), Math.sin(u.a) * r);
          m.rotation.x += u.spin.x * dt; m.rotation.y += u.spin.y * dt;
          if (rise > 0.05 && rise < 0.95 && Math.random() < dt * 4) this.burst(x + m.position.x, 0.05, z + m.position.z, 3, '#7a6a5a', 1.5, 1.5, 9, 0.5);
        }
        this.emit(30, dt, () => { const a = Math.random() * TAU, r = 2.6 * grow; this.addP({ x: x + Math.cos(a) * r, y: gy + 0.1, z: z + Math.sin(a) * r, vx: Math.cos(a) * 0.6, vy: 0.5, vz: Math.sin(a) * 0.6, g: -0.2, life: 1.6, col: new THREE.Color('#8a7a62'), smoke: true }); });
        if (k > 0.3) this.emit(6, dt, () => { // glowing fissures
          const a = Math.random() * TAU, pts = [];
          for (let q = 0; q <= 6; q++) { const r = q / 6 * 2.7, j = (Math.random() - 0.5) * 0.3; pts.push([x + Math.cos(a + j) * r, gy + 0.06, z + Math.sin(a + j) * r]); }
          this.line(pts, '#ff9a30', 0.45);
          this.glowP(x + Math.cos(a) * 1.5, gy + 0.1, z + Math.sin(a) * 1.5, '#ff8a20', { vy: 0.8, life: 0.8 });
        });
        break;
      }
      case 'fire': {
        this.emit(140 * grow, dt, () => { const a = Math.random() * TAU, r = 2.6 * grow; this.glowP(x + Math.cos(a) * r, gy + 0.1, z + Math.sin(a) * r, Math.random() < 0.5 ? '#ff6a10' : '#ffb030', { vy: 1 + Math.random() * 2, g: -1.5, life: 0.5 + Math.random() * 0.4 }); });
        this.emit(80 * k, dt, () => { const a = Math.random() * TAU, r = 2.3; this.glowP(x + Math.cos(a) * r, gy + 0.3, z + Math.sin(a) * r, Math.random() < 0.5 ? '#ffa040' : '#ffd080', { orbit: 3.5, ox: x, oz: z, pull: 0.5, vy: 1.8 + k * 2, life: 1.3 }); });
        this.emit(8 * k, dt, () => this.addP({ x: x + (Math.random() - 0.5), y: gy + 2 + k * 3, z: z + (Math.random() - 0.5), vy: 1, g: -0.2, life: 2.5, col: new THREE.Color('#2a2420'), smoke: true, float: true }));
        const [c1, c2] = s.parts, fk = smooth01(0.45, 1, k);
        for (const [m, w] of [[c1, 1], [c2, 0.6]]) {
          m.visible = fk > 0; const h = 0.2 + fk * 5.5 * (0.9 + Math.random() * 0.2);
          m.scale.set(w * (0.6 + fk * 0.6) * (0.9 + Math.random() * 0.2), h, w * (0.6 + fk * 0.6)); m.position.y = h / 2; m.rotation.y += dt * 4;
        }
        break;
      }
      case 'water': {
        this.emit(130 * grow, dt, () => { const a = Math.random() * TAU, r = 2.7 * grow; this.glowP(x + Math.cos(a) * r, gy + 0.08, z + Math.sin(a) * r, Math.random() < 0.5 ? '#3aa0ff' : '#a0e0ff', { orbit: 4.5, ox: x, oz: z, pull: 0.9, life: 1.0 }); });
        const wk = smooth01(0.35, 1, k), [colm, ...orbs] = s.parts;
        colm.visible = wk > 0; const h = 0.1 + wk * 3.6;
        colm.scale.set(0.5 + wk * 0.5 + Math.sin(t * 9) * 0.05, h, 0.5 + wk * 0.5 + Math.cos(t * 7) * 0.05); colm.position.y = h / 2; colm.rotation.y += dt * 5;
        orbs.forEach((o, q) => { const a = o.userData.ph + t * 4, yy = ((t * 0.9 + q / 8) % 1) * h; o.position.set(Math.cos(a) * 0.9, yy, Math.sin(a) * 0.9); o.visible = wk > 0.1; });
        if (wk > 0.2) this.emit(40, dt, () => { const a = Math.random() * TAU; this.addP({ x: x + Math.cos(a) * 0.6, y: gy + h, z: z + Math.sin(a) * 0.6, vx: Math.cos(a) * 1.5, vy: 2, vz: Math.sin(a) * 1.5, g: 9, life: 1, col: new THREE.Color('#9ad4ff') }); });
        this.emit(10, dt, () => this.addP({ x: x + (Math.random() - 0.5) * 3, y: gy + 0.2, z: z + (Math.random() - 0.5) * 3, vy: 0.4, g: -0.1, life: 2, col: new THREE.Color('#d0ecff'), smoke: true }));
        break;
      }
      case 'air': {
        const ak = smooth01(0.15, 1, k), H = 0.5 + ak * 5;
        this.emit(220 * ak, dt, () => { const yy = Math.random() * H, r = 0.25 + yy * 0.45; const a = Math.random() * TAU; this.glowP(x + Math.cos(a) * r, gy + yy, z + Math.sin(a) * r, '#f0fbff', { orbit: 8, ox: x, oz: z, pull: 0, vy: 1.2, life: 0.6 }); });
        this.emit(40, dt, () => { const a = Math.random() * TAU, r = 3.5 + Math.random() * 2; this.addP({ x: x + Math.cos(a) * r, y: gy + 0.3, z: z + Math.sin(a) * r, vy: 1.5, g: -0.3, life: 1.6, orbit: 4, ox: x, oz: z, pull: 0.9, float: true, col: new THREE.Color(Math.random() < 0.5 ? '#4a7a2a' : '#8a6a3a') }); });
        this.emit(10 * ak, dt, () => { const yy = Math.random() * H, r = 0.4 + yy * 0.45, a0 = Math.random() * TAU, pts = []; for (let q = 0; q < 8; q++) { const a = a0 + q * 0.25; pts.push([x + Math.cos(a) * r, gy + yy + q * 0.03, z + Math.sin(a) * r]); } this.line(pts, '#ffffff', 0.25); });
        s.parts.forEach(m => { const q = m.userData.k, yy = (q + 0.5) / 6 * H; m.visible = ak > 0.05; m.position.set(Math.sin(t * 5 + q) * 0.15, yy, Math.cos(t * 5 + q) * 0.15); m.scale.setScalar(0.3 + yy * 0.42); m.rotation.z += dt * (6 + q); });
        break;
      }
      case 'storm': {
        this.emit(50, dt, () => { const a = Math.random() * TAU, r = Math.random() * 4 * (0.3 + k); this.addP({ x: x + Math.cos(a) * r, y: gy + 5.5 + Math.random(), z: z + Math.sin(a) * r, vy: 0, g: 0, life: 2.2, col: new THREE.Color(Math.random() < 0.5 ? '#2a2838' : '#45405a'), smoke: true, float: true, orbit: 0.9, ox: x, oz: z, pull: 0 }); });
        this.emit(1.5 + 7 * k, dt, () => {
          const a = Math.random() * TAU, r = Math.random() * 2.6;
          const top = V3(x + (Math.random() - 0.5) * 4, gy + 5.8, z + (Math.random() - 0.5) * 4), bot = V3(x + Math.cos(a) * r, gy + 0.05, z + Math.sin(a) * r);
          this.bolt3(top, bot, Math.random() < 0.5 ? '#d8e8ff' : '#b0a0ff', 0.12, 0.9, 9);
          this.lightFlash(bot.x, bot.z, '#b0c8ff', 1.5, 0.12, 3);
          this.burst(bot.x, 0.05, bot.z, 6, '#c0d8ff', 3, 2, 6, 0.3, 'glow');
          if ((s.me || this.near(x, z, 16)) && Math.random() < 0.5) SFX.play('pa_storm', 0.5);
        });
        this.emit(60 * k, dt, () => this.addP({ x: x + (Math.random() - 0.5) * 6, y: gy + 5, z: z + (Math.random() - 0.5) * 6, vy: -9, g: 4, life: 0.6, col: new THREE.Color('#9ab8e0') }));
        break;
      }
    }
  },
  finishSummon(pid, el, x, z, petId) {
    const s = this.summons.get(pid), gy = this.hAt(x, z), col = elColor(el), glow = elGlow(el);
    if (s && el === 'earth') for (const m of s.parts) { // rocks fly out as the golem forms
      const wp = m.getWorldPosition(V3(0, 0, 0)), a = Math.atan2(wp.z - z, wp.x - x);
      s.g.remove(m); this.classRoot.add(m); m.position.copy(wp);
      this.debris.push({ m, v: V3(Math.cos(a) * (3 + Math.random() * 4), 4 + Math.random() * 4, Math.sin(a) * (3 + Math.random() * 4)), t: 0, life: 1.6 });
    }
    this.cancelSummon(pid);
    this.ring(x, z, 0.5, 8, glow, 0.9, 1, 0.08);
    this.ring(x, z, 0.3, 5, col, 0.7, 0.9, 0.2);
    this.lightFlash(x, z, glow, 7, 0.8, 2);
    if (this.near(x, z, 18)) this.shake(el === 'earth' ? 0.9 : 0.55);
    if (typeof UI !== 'undefined' && this.near(x, z, 14)) UI.screenFlash(glow);
    switch (el) {
      case 'earth':
        this.burst(x, 0.3, z, 70, '#6e6458', 10, 8, 14, 1.2);
        for (let k = 0; k < 40; k++) { const a = k / 40 * TAU; this.addP({ x: x + Math.cos(a) * 0.8, y: gy + 0.2, z: z + Math.sin(a) * 0.8, vx: Math.cos(a) * 4, vy: 0.6, vz: Math.sin(a) * 4, g: 0.5, life: 2.2, col: new THREE.Color('#8a7a62'), smoke: true }); }
        this.burst(x, 0.3, z, 40, '#ff9a30', 6, 6, 6, 0.8, 'glow');
        break;
      case 'fire':
        this.burst(x, 1.0, z, 160, '#ff7a20', 12, 8, 4, 0.9, 'glow');
        this.burst(x, 1.0, z, 60, '#ffe080', 6, 10, 1, 1.4, 'glow');
        this.burst(x, 1.5, z, 30, '#2a2420', 3, 3, -0.6, 2.5, 'smoke');
        this.ring(x, z, 0.5, 6, '#ff5010', 1.0, 1, 0.35);
        break;
      case 'water':
        this.burst(x, 1.0, z, 120, '#3aa0ff', 9, 9, 9, 1.2);
        this.burst(x, 1.0, z, 80, '#b0e4ff', 10, 5, 2, 0.8, 'glow');
        this.burst(x, 0.3, z, 30, '#e0f4ff', 4, 1, -0.2, 2, 'smoke');
        this.ring(x, z, 0.5, 6.5, '#a0e0ff', 1.2, 1, 0.3);
        break;
      case 'air':
        for (let k = 0; k < 160; k++) { const a = Math.random() * TAU, sp = 8 + Math.random() * 8; this.glowP(x, gy + 0.3 + Math.random() * 3, z, '#ffffff', { vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: Math.random() * 2, life: 0.6 }); }
        this.burst(x, 0.5, z, 50, '#5a8a3a', 12, 5, 4, 1.4);
        for (let k = 0; k < 18; k++) { const a = k / 18 * TAU; this.line([[x + Math.cos(a) * 0.5, gy + 0.6, z + Math.sin(a) * 0.5], [x + Math.cos(a) * 5, gy + 0.9, z + Math.sin(a) * 5]], '#ffffff', 0.35); }
        break;
      case 'storm':
        this.skyStrike(x, z, '#e0ecff', 5);
        this.after(0.12, () => this.skyStrike(x + 0.4, z - 0.3, '#b0a0ff', 3));
        this.burst(x, 1.0, z, 100, '#a8c0ff', 10, 6, 4, 0.8, 'glow');
        this.burst(x, 2.0, z, 30, '#2a2838', 3, 2, -0.5, 2.5, 'smoke');
        break;
    }
    if (this.cine && this.cine.pid === pid) this.cine.revealT = this.cine.t;
  },
  petGone(id, el, x, z, reason) {
    const col = elColor(el), glow = elGlow(el);
    if (reason) { // dismissed: dissolves upward
      for (let k = 0; k < 60; k++) this.glowP(x + (Math.random() - 0.5) * 1.2, this.hAt(x, z) + Math.random() * 2.2, z + (Math.random() - 0.5) * 1.2, glow, { vy: 1 + Math.random() * 2, life: 1.2 });
      this.ring(x, z, 1.4, 0.2, col, 0.6);
      return;
    }
    this.ring(x, z, 0.3, 3.5, col, 0.6);
    if (el === 'earth') { this.burst(x, 1.2, z, 60, '#6e6458', 6, 4, 12, 1.4); this.burst(x, 0.3, z, 30, '#8a7a62', 3, 1, -0.3, 2, 'smoke'); }
    else if (el === 'fire') { this.burst(x, 1.2, z, 40, '#ff7a20', 5, 4, 2, 0.8, 'glow'); this.burst(x, 1.2, z, 30, '#3a3430', 2, 3, -0.6, 2.5, 'smoke'); }
    else if (el === 'water') { this.burst(x, 1.2, z, 80, '#3aa0ff', 6, 5, 9, 1.0); }
    else if (el === 'air') { for (let k = 0; k < 60; k++) { const a = Math.random() * TAU; this.glowP(x, this.hAt(x, z) + Math.random() * 2, z, '#ffffff', { vx: Math.cos(a) * 6, vz: Math.sin(a) * 6, life: 0.5 }); } }
    else { this.burst(x, 1.4, z, 50, '#b0c8ff', 7, 4, 4, 0.6, 'glow'); this.lightFlash(x, z, '#b0c8ff', 3, 0.3); }
  },

  // --------------------------------------------------------- cinematic ---
  startCine(el, x, z) {
    const cam = this.camera;
    this.cine = { el, x, z, t: 0, pid: this.c.me, yaw0: Math.atan2(cam.position.z - z, cam.position.x - x), revealT: null, petH: { earth: 2.5, fire: 2.2, water: 2.1, air: 2.4, storm: 2.6 }[el] };
  },
  skipCine() { const C = this.cine; if (C) { C.skip = true; C.skipT = C.t; } },
  cineUpdate(dt, cam, dir) {
    const C = this.cine; C.t += dt;
    const t = C.t, rv = C.revealT, endT = rv != null ? rv + 2.1 : SUMMON_TIME + 3;
    const fade = C.skip ? 1 - smooth01(C.skipT, C.skipT + 0.6, t) : 1 - smooth01(endT - 0.9, endT, t);
    if (t >= endT || fade <= 0 || (C.skip && t > C.skipT + 0.6)) {
      this.cine = null; cam.fov = 68; cam.updateProjectionMatrix();
      if (typeof UI !== 'undefined') UI.cinematicEnd();
      return;
    }
    const gy = this.hAt(C.x, C.z);
    let ang, rad, h, lookY, fov;
    if (rv == null) { const k = clamp(t / SUMMON_TIME, 0, 1), e = smooth01(0, 1, k); ang = C.yaw0 + e * 2.0; rad = lerp(7, 4.4, e); h = lerp(3.8, 0.8, e); lookY = lerp(0.4, 1.8, e); fov = lerp(66, 54, e); }
    else { const k = clamp((t - rv) / 1.4, 0, 1), e = smooth01(0, 1, k); ang = C.yaw0 + 2.0 + e * 0.35; rad = lerp(4.4, 5.6, e); h = lerp(0.8, 0.55, e); lookY = lerp(1.6, C.petH * 0.72, e); fov = lerp(76, 62, Math.sqrt(k)); }
    const pos = V3(C.x + Math.cos(ang) * rad, gy + h, C.z + Math.sin(ang) * rad);
    pos.y = Math.max(pos.y, this.hAt(pos.x, pos.z) + 0.35);
    const look = V3(C.x, gy + lookY, C.z);
    const w = smooth01(0, 0.7, t) * fade;
    const normLook = cam.position.clone().addScaledVector(dir, 6);
    cam.position.lerp(pos, w);
    cam.lookAt(normLook.lerp(look, w));
    cam.fov = lerp(68, fov, w); cam.updateProjectionMatrix();
  },

  // -------------------------------------------------------- pet models ---
  makePet(pt) {
    const r = this['pet_' + pt.el](), owner = this.c.players.get(pt.owner);
    r.g.userData.petId = pt.id;
    const name = (owner ? owner.name + "'s " : '') + ELEMENTS[pt.el].short + ' Elemental';
    r.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.textTex(name, ELEMENTS[pt.el].color), depthTest: false, transparent: true }));
    r.tag.scale.set(1.7, 0.42, 1); r.tag.position.y = r.h + 0.6; r.tag.renderOrder = 8; r.tag.layers.set(1); r.g.add(r.tag);
    r.halo = new THREE.Mesh(this.geo('halo', () => new THREE.RingGeometry(0.6, 1, 48)), this.addMat(elGlow(pt.el), 0));
    r.halo.rotation.x = -Math.PI / 2; r.halo.position.y = 0.05; r.g.add(r.halo);
    r.g.traverse(m => { if (m.isMesh && !m.material.blending) m.castShadow = true; });
    return r;
  },
  pet_earth() {
    const g = new THREE.Group(), P = {}, rm = new THREE.MeshStandardMaterial({ color: 0x6e6458, roughness: 1, flatShading: true });
    const rm2 = new THREE.MeshStandardMaterial({ color: 0x857a68, roughness: 1, flatShading: true });
    const moss = new THREE.MeshStandardMaterial({ color: 0x4a6a2e, roughness: 1, flatShading: true });
    const glow = new THREE.MeshBasicMaterial({ color: 0xff8a20, toneMapped: false });
    const rock = (sx, sy, sz, m, x, y, z) => { const o = this.mesh(this.geo('golemRock', () => new THREE.DodecahedronGeometry(0.5, 0)), m || rm, x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(Math.random(), Math.random(), Math.random()); return o; };
    const body = new THREE.Group(); body.position.y = 1.0; g.add(body); P.body = body;
    body.add(rock(1.0, 0.7, 0.9, rm2, 0, 0.05, 0));
    body.add(rock(1.5, 1.25, 1.25, rm, 0, 0.75, 0));
    body.add(rock(0.9, 0.8, 1.1, rm2, 0.18, 0.95, 0));
    const core = this.mesh(this.geo('core', () => new THREE.OctahedronGeometry(0.16)), glow, 0.62, 0.75, 0, false); body.add(core); P.core = core;
    for (const [y, rz] of [[0.95, 0.4], [0.55, -0.5], [0.75, 1.2]]) { const c = this.mesh(this.geo('crack', () => new THREE.BoxGeometry(0.03, 0.34, 0.04)), glow, 0.6, y, (Math.random() - 0.5) * 0.4, false); c.rotation.x = rz; body.add(c); }
    const head = new THREE.Group(); head.position.set(0.2, 1.45, 0); body.add(head); P.head = head;
    head.add(rock(0.55, 0.45, 0.5, rm2, 0, 0, 0));
    for (const sd of [-1, 1]) head.add(this.mesh(this.geo('geye', () => new THREE.BoxGeometry(0.06, 0.05, 0.08)), glow, 0.24, 0.02, sd * 0.1, false));
    for (const sd of [-1, 1]) {
      body.add(rock(0.65, 0.55, 0.6, rm2, 0, 1.25, sd * 0.68));
      const ms = this.mesh(this.geo('s0.2,8', () => new THREE.SphereGeometry(0.2, 8, 6)), moss, -0.05, 1.5, sd * 0.68); ms.scale.set(1.3, 0.45, 1.2); body.add(ms);
      const arm = new THREE.Group(); arm.position.set(0, 1.2, sd * 0.78); body.add(arm);
      arm.add(rock(0.45, 0.7, 0.45, rm, 0, -0.38, 0));
      arm.add(rock(0.6, 0.65, 0.6, rm2, 0.05, -0.95, 0));
      P[sd < 0 ? 'armL' : 'armR'] = arm;
      const leg = new THREE.Group(); leg.position.set(0, 0.1, sd * 0.32); body.add(leg);
      leg.add(rock(0.5, 0.65, 0.5, rm, 0, -0.4, 0));
      leg.add(rock(0.6, 0.35, 0.55, rm2, 0.1, -0.9, 0));
      P[sd < 0 ? 'legL' : 'legR'] = leg;
    }
    P.orbit = [];
    for (let k = 0; k < 4; k++) { const o = rock(0.18, 0.15, 0.17, rm2, 0, 0, 0); o.userData.ph = k / 4 * TAU; g.add(o); P.orbit.push(o); }
    return { g, P, h: 2.6, fly: 0, light: [6, 0xff8a30, 0.8, 1.6] };
  },
  pet_fire() {
    const g = new THREE.Group(), P = { flames: [] };
    const body = new THREE.Group(); g.add(body); P.body = body;
    const cone = (r, h, col, op, x, y, z, flip) => { const m = new THREE.Mesh(this.geo(`fc${r},${h}`, () => new THREE.ConeGeometry(r, h, 14, 1, true)), this.addMat(col, op)); m.position.set(x, y, z); if (flip) m.rotation.x = Math.PI; body.add(m); P.flames.push(m); m.userData.base = m.scale.clone(); return m; };
    const core = new THREE.Mesh(this.geo('s0.2,12', () => new THREE.SphereGeometry(0.2, 12, 8)), new THREE.MeshBasicMaterial({ color: 0xfff0c0, toneMapped: false }));
    core.position.y = 1.3; body.add(core); P.core = core;
    cone(0.5, 1.2, '#ff5a10', 0.7, 0, 1.15, 0, true);
    cone(0.34, 1.0, '#ffb030', 0.6, 0, 1.2, 0, true);
    cone(0.32, 1.0, '#ff3a08', 0.7, 0, 0.35, 0, true);
    const head = new THREE.Mesh(this.geo('s0.22,12', () => new THREE.SphereGeometry(0.22, 12, 8)), this.addMat('#ff8a20', 0.85)); head.position.y = 1.88; body.add(head);
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; const c = cone(0.07, 0.5, k % 2 ? '#ffd060' : '#ff7020', 0.8, Math.cos(a) * 0.12 - 0.05, 2.15, Math.sin(a) * 0.12); c.rotation.z = Math.cos(a) * 0.3 + 0.35; c.rotation.x = Math.sin(a) * 0.3; }
    const eyeM = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    for (const sd of [-1, 1]) body.add(this.mesh(this.geo('s0.035,6', () => new THREE.SphereGeometry(0.035, 6, 4)), eyeM, 0.19, 1.9, sd * 0.08, false));
    for (const sd of [-1, 1]) {
      const arm = new THREE.Group(); arm.position.set(0, 1.62, sd * 0.42); body.add(arm);
      const a = new THREE.Mesh(this.geo('fc0.12,0.7', () => new THREE.ConeGeometry(0.12, 0.7, 10, 1, true)), this.addMat('#ff6a10', 0.75)); a.position.y = -0.35; a.rotation.x = Math.PI; arm.add(a); P.flames.push(a); a.userData.base = a.scale.clone();
      const hnd = new THREE.Mesh(this.geo('s0.09,8', () => new THREE.SphereGeometry(0.09, 8, 6)), this.addMat('#ffd080', 0.9)); hnd.position.y = -0.72; arm.add(hnd);
      P[sd < 0 ? 'armL' : 'armR'] = arm;
    }
    return { g, P, h: 2.3, fly: 0.35, light: [8, 0xff7a30, 2.2, 1.4] };
  },
  pet_water() {
    const g = new THREE.Group(), P = {};
    const wm = new THREE.MeshStandardMaterial({ color: 0x2a7ac0, transparent: true, opacity: 0.72, roughness: 0.04, metalness: 0.25, emissive: 0x0a3a6a, emissiveIntensity: 0.7 });
    const foam = new THREE.MeshStandardMaterial({ color: 0xd0ecff, transparent: true, opacity: 0.85, roughness: 0.2, emissive: 0x2a5a8a, emissiveIntensity: 0.4 });
    const body = new THREE.Group(); g.add(body); P.body = body;
    const torso = this.mesh(this.geo('s0.38,16', () => new THREE.SphereGeometry(0.38, 16, 12)), wm, 0, 1.3, 0); torso.scale.set(0.85, 1.3, 1); body.add(torso); P.torso = torso;
    const head = this.mesh(this.geo('s0.22,14', () => new THREE.SphereGeometry(0.22, 14, 10)), wm, 0.03, 1.98, 0); body.add(head);
    const crest = this.mesh(this.geo('crest', () => new THREE.TorusGeometry(0.22, 0.05, 6, 14, Math.PI)), foam, -0.02, 2.05, 0); crest.rotation.y = Math.PI / 2; crest.rotation.z = 0.3; body.add(crest);
    const eyeM = new THREE.MeshBasicMaterial({ color: 0xc0f8ff, toneMapped: false });
    for (const sd of [-1, 1]) body.add(this.mesh(this.geo('s0.035,6', () => new THREE.SphereGeometry(0.035, 6, 4)), eyeM, 0.2, 2.0, sd * 0.08, false));
    P.col = [];
    for (let k = 0; k < 3; k++) { const c = this.mesh(this.geo('wcol' + k, () => new THREE.CylinderGeometry(0.3 - k * 0.06, 0.24 - k * 0.04, 0.36, 12)), wm, 0, 0.85 - k * 0.3, 0); body.add(c); P.col.push(c); }
    const pud = this.mesh(this.geo('puddle', () => new THREE.CircleGeometry(0.75, 24)), foam, 0, 0.04, 0, false); pud.rotation.x = -Math.PI / 2; pud.material = foam.clone(); pud.material.opacity = 0.45; g.add(pud); P.puddle = pud;
    for (const sd of [-1, 1]) {
      const arm = new THREE.Group(); arm.position.set(0, 1.62, sd * 0.38); body.add(arm);
      arm.add(this.mesh(this.geo('wcap', () => new THREE.CapsuleGeometry(0.08, 0.42, 4, 8)), wm, 0, -0.3, 0));
      arm.add(this.mesh(this.geo('s0.1,10', () => new THREE.SphereGeometry(0.1, 10, 8)), foam, 0, -0.6, 0));
      P[sd < 0 ? 'armL' : 'armR'] = arm;
    }
    P.orbs = [];
    for (let k = 0; k < 3; k++) { const o = this.mesh(this.geo('s0.08,8', () => new THREE.SphereGeometry(0.08, 8, 6)), foam, 0, 1.3, 0, false); o.userData.ph = k / 3 * TAU; body.add(o); P.orbs.push(o); }
    P.aura = new THREE.Mesh(this.geo('fxring0.03', () => new THREE.RingGeometry(0.97, 1, 72)), this.addMat('#60e0c0', 0.18));
    P.aura.rotation.x = -Math.PI / 2; P.aura.position.y = 0.06; P.aura.scale.setScalar(ELEMENTS.water.special.radius); g.add(P.aura);
    return { g, P, h: 2.2, fly: 0, light: [6, 0x60b0ff, 0.9, 1.5] };
  },
  pet_air() {
    const g = new THREE.Group(), P = { rings: [] };
    const body = new THREE.Group(); g.add(body); P.body = body;
    for (let k = 0; k < 8; k++) {
      const m = new THREE.Mesh(this.geo('airtor', () => new THREE.TorusGeometry(1, 0.03, 6, 48)), this.addMat(k % 2 ? '#ffffff' : '#c8ecf8', 0.5));
      m.rotation.x = Math.PI / 2; const r = 0.14 + k * 0.085; m.scale.setScalar(r); m.position.y = 0.2 + k * 0.24; m.userData = { k, r };
      body.add(m); P.rings.push(m);
    }
    const fun = new THREE.Mesh(this.geo('funnel', () => new THREE.ConeGeometry(0.8, 2, 24, 1, true)), this.addMat('#d0f0ff', 0.13));
    fun.rotation.x = Math.PI; fun.position.y = 1.1; body.add(fun); P.funnel = fun;
    const hd = new THREE.Mesh(this.geo('s0.26,12', () => new THREE.SphereGeometry(0.26, 12, 8)), this.addMat('#e8f8ff', 0.25)); hd.position.y = 2.05; body.add(hd);
    const eyeM = new THREE.MeshBasicMaterial({ color: 0xbff4ff, toneMapped: false });
    for (const sd of [-1, 1]) body.add(this.mesh(this.geo('s0.045,6', () => new THREE.SphereGeometry(0.045, 6, 4)), eyeM, 0.22, 2.08, sd * 0.1, false));
    return { g, P, h: 2.4, fly: 0.25, light: null };
  },
  pet_storm() {
    const g = new THREE.Group(), P = { puffs: [] };
    const body = new THREE.Group(); g.add(body); P.body = body;
    const cm = new THREE.MeshStandardMaterial({ color: 0x3a3a4e, roughness: 1, emissive: 0x15142a, emissiveIntensity: 1, flatShading: true });
    const cm2 = new THREE.MeshStandardMaterial({ color: 0x55526a, roughness: 1, emissive: 0x1a1a30, flatShading: true });
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * TAU, r = k === 0 ? 0 : 0.35, s = k === 0 ? 0.42 : 0.22 + Math.random() * 0.14;
      const m = this.mesh(this.geo('cloudp', () => new THREE.IcosahedronGeometry(1, 1)), k % 2 ? cm : cm2, Math.cos(a) * r, 1.75 + (Math.random() - 0.5) * 0.25, Math.sin(a) * r);
      m.scale.setScalar(s); m.userData = { ph: Math.random() * TAU, y: m.position.y, s }; body.add(m); P.puffs.push(m);
    }
    const core = new THREE.Mesh(this.geo('s0.2,12', () => new THREE.SphereGeometry(0.2, 12, 8)), new THREE.MeshBasicMaterial({ color: 0xc8e0ff, toneMapped: false }));
    core.position.set(0.25, 1.6, 0); body.add(core); P.core = core;
    const eyeM = new THREE.MeshBasicMaterial({ color: 0xe8f4ff, toneMapped: false });
    for (const sd of [-1, 1]) body.add(this.mesh(this.geo('s0.045,6', () => new THREE.SphereGeometry(0.045, 6, 4)), eyeM, 0.46, 1.85, sd * 0.12, false));
    return { g, P, h: 2.5, fly: 0.3, light: [6, 0x9ab0ff, 1.2, 1.8] };
  },
  syncPets(time, dt) {
    const c = this.c, now = performance.now(), seen = new Set();
    for (const pt of c.pets.values()) {
      seen.add(pt.id);
      let o = this.petMeshes.get(pt.id);
      if (!o) { o = this.makePet(pt); this.petMeshes.set(pt.id, o); this.classRoot.add(o.g); }
      const gy = this.hAt(pt.x, pt.y), moving = Math.hypot(pt.x - (o.px ?? pt.x), pt.y - (o.py ?? pt.y)) > 0.002;
      o.walk = (o.walk || 0) + (moving ? dt * 6 : 0); o.px = pt.x; o.py = pt.y;
      const bob = o.fly ? Math.sin(time * 2.4 + pt.id) * 0.12 : 0;
      o.g.position.set(pt.x, gy + o.fly + bob, pt.y);
      let da = -pt.a - o.g.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); o.g.rotation.y += da * Math.min(1, dt * 8);
      const age = (now - pt.born) / 1000, sc = age < 0.9 ? Math.max(0.01, easeOutBack(clamp(age / 0.9, 0, 1))) : 1;
      o.avS = lerp(o.avS || 1, pt.avatar ? 1.65 : 1, Math.min(1, dt * 3));
      o.g.scale.setScalar(sc * o.avS * (pt.hitT && now - pt.hitT < 110 ? 1.06 : 1));
      if (pt.avatar) this.emit(30, dt, () => { const a = Math.random() * TAU; this.glowP(pt.x + Math.cos(a) * 1.2, gy + 0.1, pt.y + Math.sin(a) * 1.2, elGlow(pt.el), { vy: 2.5, orbit: 2, ox: pt.x, oz: pt.y, pull: 0, life: 0.9 }); });
      o.halo.material.opacity = pt.avatar ? 0.8 : pt.emp ? 0.5 + Math.sin(time * 8) * 0.2 : 0; o.halo.scale.setScalar(1 + Math.sin(time * 4) * 0.1);
      this.animPet(o, pt, time, dt, moving, gy);
      if (o.light) this.extraLights.push([pt.x, pt.y, o.light[0], o.light[1], o.light[2] * (pt.el === 'fire' ? 0.85 + Math.random() * 0.3 : 1), o.light[3]]);
      if (pt.hp < 100) this.bar(o, pt.hp / 100, 0.9, o.h + 0.3, elColor(pt.el)); else if (o.bar) o.bar.visible = false;
    }
    for (const [id, o] of this.petMeshes) if (!seen.has(id)) { this.classRoot.remove(o.g); this.petMeshes.delete(id); }
  },
  animPet(o, pt, time, dt, moving, gy) {
    const P = o.P, x = pt.x, z = pt.y, sw = moving ? Math.sin(o.walk * 1.6) : 0, at = o.atk ? (time - o.atk) / 0.6 : 2;
    switch (pt.el) {
      case 'earth': {
        P.legL.rotation.z = sw * 0.45; P.legR.rotation.z = -sw * 0.45;
        P.body.position.y = 1.0 + Math.abs(sw) * 0.06; P.body.rotation.x = sw * 0.04;
        let arm = moving ? -sw * 0.35 : Math.sin(time * 1.2) * 0.05;
        if (at < 1) arm = at < 0.55 ? lerp(0, 2.7, smooth01(0, 0.55, at)) : lerp(2.7, -0.5, smooth01(0.55, 0.75, at));
        const roar = o.roar ? (time - o.roar) / 1.0 : 2;
        if (roar < 1) { P.armL.rotation.x = -Math.sin(roar * Math.PI) * 0.9; P.armR.rotation.x = Math.sin(roar * Math.PI) * 0.9; P.head.rotation.z = Math.sin(roar * Math.PI) * 0.4; }
        else { P.armL.rotation.x = 0; P.armR.rotation.x = 0; P.head.rotation.z = 0; }
        P.armL.rotation.z = arm; P.armR.rotation.z = at < 1 ? arm : -arm;
        P.core.scale.setScalar(1 + Math.sin(time * 3) * 0.2); P.core.rotation.y += dt * 2;
        P.orbit.forEach((r, k) => { const a = r.userData.ph + time * 0.8; r.position.set(Math.cos(a) * 1.1, 2.2 + Math.sin(time * 2 + k) * 0.15, Math.sin(a) * 1.1); r.rotation.x += dt; });
        if (moving && Math.random() < dt * 3) this.burst(x, 0.05, z, 3, '#8a7a62', 1, 0.6, -0.1, 1, 'smoke');
        break;
      }
      case 'fire': {
        for (const f of P.flames) { const b = f.userData.base; f.scale.set(b.x * (0.85 + Math.random() * 0.3), b.y * (0.8 + Math.random() * 0.4), b.z * (0.85 + Math.random() * 0.3)); }
        P.core.scale.setScalar(0.9 + Math.random() * 0.25);
        P.armL.rotation.z = -sw * 0.4 + Math.sin(time * 3) * 0.15; P.armR.rotation.z = at < 1 ? 1.6 - at * 1.2 : sw * 0.4 + Math.sin(time * 3 + 1) * 0.15;
        P.body.rotation.z = moving ? -0.2 : 0;
        this.emit(35, dt, () => this.glowP(x + (Math.random() - 0.5) * 0.5, o.g.position.y + 0.3 + Math.random() * 1.6, z + (Math.random() - 0.5) * 0.5, Math.random() < 0.6 ? '#ff7a20' : '#ffd060', { vy: 1 + Math.random() * 1.5, vx: (Math.random() - 0.5) * 0.4, vz: (Math.random() - 0.5) * 0.4, life: 0.5 + Math.random() * 0.5 }));
        this.emit(5, dt, () => this.addP({ x, y: o.g.position.y + 2.2, z, vy: 0.8, g: -0.1, life: 2, col: new THREE.Color('#2a2420'), smoke: true, float: true }));
        break;
      }
      case 'water': {
        P.torso.scale.set(0.85 + Math.sin(time * 3) * 0.04, 1.3 + Math.sin(time * 3 + 1) * 0.05, 1);
        P.col.forEach((cc, k) => { cc.rotation.y += dt * (2 + k); cc.position.x = Math.sin(time * 3 + k) * 0.04; });
        P.orbs.forEach(ob => { const a = ob.userData.ph + time * 2.2; ob.position.set(Math.cos(a) * 0.55, 1.3 + Math.sin(a * 2) * 0.25, Math.sin(a) * 0.55); });
        P.armL.rotation.z = -sw * 0.4 + Math.sin(time * 2) * 0.1; P.armR.rotation.z = at < 1 ? 1.5 * Math.sin(at * Math.PI) + 0.3 : sw * 0.4;
        P.aura.material.opacity = 0.12 + Math.sin(time * 2) * 0.05; P.aura.rotation.z += dt * 0.3;
        this.emit(10, dt, () => this.addP({ x: x + (Math.random() - 0.5) * 0.8, y: gy + 1.2, z: z + (Math.random() - 0.5) * 0.8, vy: 0, g: 6, life: 0.5, col: new THREE.Color('#8ac8ff') }));
        for (const p of this.c.players.values()) if (!p.dead && dist(p.x, p.y, x, z) < ELEMENTS.water.special.radius && (p.hpp ?? 100) < 100)
          this.emit(5, dt, () => this.glowP(p.x + (Math.random() - 0.5) * 0.7, this.hAt(p.x, p.y) + 0.2, p.y + (Math.random() - 0.5) * 0.7, '#70ffc0', { vy: 1.2, life: 1 }));
        break;
      }
      case 'air': {
        P.rings.forEach(r => { const k = r.userData.k; r.position.x = Math.sin(time * 4 + k * 0.7) * 0.08 * k * 0.4; r.position.z = Math.cos(time * 4 + k * 0.7) * 0.08 * k * 0.4; r.rotation.z += dt * (5 + k * 1.3); r.rotation.y = Math.sin(time * 2 + k) * 0.15; });
        P.funnel.rotation.y += dt * 6; P.body.rotation.z = moving ? -0.25 : 0;
        this.emit(45, dt, () => { const yy = Math.random() * 2.2, r = 0.2 + yy * 0.35, a = Math.random() * TAU; this.glowP(x + Math.cos(a) * r, o.g.position.y + yy, z + Math.sin(a) * r, '#ffffff', { orbit: 9, ox: x, oz: z, pull: 0, vy: 0.6, life: 0.35 }); });
        this.emit(6, dt, () => { const a = Math.random() * TAU; this.addP({ x: x + Math.cos(a) * 0.8, y: gy + 0.2 + Math.random(), z: z + Math.sin(a) * 0.8, vy: 0.8, life: 0.8, orbit: 6, ox: x, oz: z, pull: 0.2, float: true, col: new THREE.Color(Math.random() < 0.5 ? '#5a8a3a' : '#9a7a4a') }); });
        break;
      }
      case 'storm': {
        P.puffs.forEach(m => { const u = m.userData; m.position.y = u.y + Math.sin(time * 1.5 + u.ph) * 0.06; m.scale.setScalar(u.s * (1 + Math.sin(time * 2 + u.ph) * 0.06)); });
        P.core.scale.setScalar(0.8 + Math.random() * 0.4);
        P.body.rotation.y += dt * 0.4;
        this.emit(3, dt, () => { const top = V3(x + (Math.random() - 0.5) * 0.5, o.g.position.y + 1.5, z + (Math.random() - 0.5) * 0.5), bot = V3(x + (Math.random() - 0.5) * 1.2, gy + 0.05, z + (Math.random() - 0.5) * 1.2); this.bolt3(top, bot, '#c0d8ff', 0.08, 0.35, 6); });
        this.emit(25, dt, () => this.addP({ x: x + (Math.random() - 0.5) * 1, y: o.g.position.y + 1.4, z: z + (Math.random() - 0.5) * 1, vy: -6, g: 4, life: 0.4, col: new THREE.Color('#9ab8e0') }));
        break;
      }
    }
  },
  petAttack(pt, a) {
    const o = this.petMeshes.get(pt.id), E = ELEMENTS[pt.el], time = this.time;
    if (o) o.atk = time;
    const from = V3(pt.x, this.hAt(pt.x, pt.y) + (o ? o.fly + o.h * 0.65 : 1.3), pt.y);
    const tx = a[0] / 100, tz = a[1] / 100, to = V3(tx, this.hAt(tx, tz) + 0.5, tz);
    switch (pt.el) {
      case 'earth':
        this.after(0.35, () => {
          this.burst(tx, 0.1, tz, 26, '#6e6458', 5, 4, 12, 0.7);
          for (let k = 0; k < 18; k++) { const an = k / 18 * TAU; this.addP({ x: tx, y: this.hAt(tx, tz) + 0.1, z: tz, vx: Math.cos(an) * 2.5, vy: 0.4, vz: Math.sin(an) * 2.5, g: 0.3, life: 1.2, col: new THREE.Color('#8a7a62'), smoke: true }); }
          this.ring(tx, tz, 0.3, E.attack.radius, '#ff9a30', 0.4, 0.8);
          if (this.near(tx, tz, 10)) this.shake(0.25);
        });
        break;
      case 'fire': {
        const d = from.distanceTo(to);
        this.spawnFlyer({ from, to, dur: d / 11, color: '#ff7020', size: 0.2, trail: '#ffb040', light: 0xff7a30, onHit: p => { this.burst(p.x, 0.5, p.z, 30, '#ff8a20', 5, 3, 3, 0.5, 'glow'); this.burst(p.x, 0.6, p.z, 6, '#3a3430', 1, 1, -0.4, 1.4, 'smoke'); } });
        break;
      }
      case 'water':
        this.beam(from, to, '#60b8ff', 0.07, 0.3);
        for (let k = 0; k < 30; k++) { const f = Math.random(); const p = from.clone().lerp(to, f); this.glowP(p.x, p.y, p.z, Math.random() < 0.5 ? '#80d0ff' : '#ffffff', { vx: (to.x - from.x) * 0.8, vy: (to.y - from.y) * 0.8 + 0.5, vz: (to.z - from.z) * 0.8, life: 0.25 }); }
        this.after(0.2, () => this.burst(tx, 0.5, tz, 24, '#5ab0ff', 4, 3, 9, 0.6));
        break;
      case 'air':
        for (let k = 0; k < 3; k++) { const j = () => (Math.random() - 0.5) * 0.4; this.line([[from.x + j(), from.y + j(), from.z + j()], [lerp(from.x, to.x, 0.5) + j(), lerp(from.y, to.y, 0.5) + j() + 0.2, lerp(from.z, to.z, 0.5) + j()], [to.x + j(), to.y + j(), to.z + j()]], '#ffffff', 0.18); }
        for (let k = 0; k < 20; k++) { const an = Math.random() * TAU; this.glowP(tx, to.y, tz, '#ffffff', { vx: Math.cos(an) * 4, vz: Math.sin(an) * 4, vy: Math.random() * 2, life: 0.3 }); }
        break;
      case 'storm': {
        let prev = from;
        for (let k = 0; k < a.length; k += 2) {
          const x = a[k] / 100, z = a[k + 1] / 100, p = V3(x, this.hAt(x, z) + 0.6, z);
          this.bolt3(prev, p, '#d8e4ff', 0.2, 0.5, 8); this.bolt3(prev, p, '#9a8aff', 0.2, 0.7, 8);
          this.burst(x, 0.6, z, 14, '#c0d8ff', 4, 2, 4, 0.35, 'glow');
          prev = p;
        }
        this.lightFlash(pt.x, pt.y, '#b0c8ff', 2.5, 0.15, 2);
        break;
      }
    }
  },
  petSpecial(pt, x, z) {
    const o = this.petMeshes.get(pt.id), E = ELEMENTS[pt.el];
    switch (pt.el) {
      case 'earth':
        if (o) o.roar = this.time;
        this.ring(pt.x, pt.y, 0.5, 5, '#ff9a30', 0.8, 0.6, 0.05);
        this.burst(pt.x, 0.1, pt.y, 20, '#8a7a62', 3, 1, -0.2, 1.5, 'smoke');
        break;
      case 'fire':
        this.ring(pt.x, pt.y, 0.3, E.special.radius, '#ff6a10', 0.6, 1, 0.4);
        for (let k = 0; k < 90; k++) { const an = Math.random() * TAU, sp = 3 + Math.random() * 3; this.glowP(pt.x, this.hAt(pt.x, pt.y) + 0.4, pt.y, Math.random() < 0.5 ? '#ff6a10' : '#ffc040', { vx: Math.cos(an) * sp, vz: Math.sin(an) * sp, vy: 1 + Math.random(), life: 0.6 }); }
        this.lightFlash(pt.x, pt.y, '#ff7a30', 5, 0.4);
        break;
      case 'air':
        this.ring(pt.x, pt.y, 0.4, E.special.radius, '#ffffff', 0.7, 0.8, 0.08);
        for (let k = 0; k < 150; k++) { const yy = Math.random() * 3, r = 0.4 + Math.random() * E.special.radius, an = Math.random() * TAU; this.glowP(pt.x + Math.cos(an) * r, this.hAt(pt.x, pt.y) + yy, pt.y + Math.sin(an) * r, '#f0fbff', { orbit: 7, ox: pt.x, oz: pt.y, pull: -0.6, vy: 1.5, life: 0.8 }); }
        break;
      case 'storm':
        this.after(0.2, () => { this.skyStrike(x, z, '#e0ecff', 3); this.ring(x, z, 0.3, E.special.radius, '#b0c8ff', 0.5, 1, 0.2); if (this.near(x, z, 14)) this.shake(0.4); });
        break;
    }
  },

  // ---------------------------------------------------------- abilities ---
  abilityFx(pid, id, a) {
    const R = v => v / 100, c = this.c;
    const p = c.players.get(pid), from = p ? V3(p.x, this.hAt(p.x, p.y) + 1.3, p.y) : null;
    switch (id) {
      case 'bolt': {
        const sx = R(a[0]), sy = R(a[1]), ex = R(a[2]), ey = R(a[3]), el = EL_LIST[a[4]];
        const f = V3(sx, this.hAt(sx, sy) + 1.3, sy), t = V3(ex, this.hAt(ex, ey) + 0.7, ey);
        this.spawnFlyer({ from: f, to: t, dur: f.distanceTo(t) / 22, color: elColor(el), trail: elGlow(el), size: 0.13, light: new THREE.Color(elGlow(el)).getHex(), onHit: q => { this.burst(q.x, 0.6, q.z, 24, elGlow(el), 4, 3, 3, 0.45, 'glow'); if (el === 'storm') this.lightFlash(q.x, q.z, '#b0c8ff', 2, 0.12); } });
        break;
      }
      case 'aimed': {
        const sx = R(a[0]), sy = R(a[1]), ex = R(a[2]), ey = R(a[3]);
        const f = V3(sx, this.hAt(sx, sy) + 1.15, sy), t = V3(ex, this.hAt(ex, ey) + 0.8, ey);
        this.beam(f, t, '#fff0b0', 0.04, 0.3); this.line([[f.x, f.y, f.z], [t.x, t.y, t.z]], '#ffffff', 0.15);
        this.muzzle(sx, sy, Math.atan2(ey - sy, ex - sx)); if (pid === c.me) this.shake(0.15);
        break;
      }
      case 'mark': this.ring(R(a[0]), R(a[1]), R(a[2]) * 1.4, R(a[2]), '#ff3030', 0.7, 0.9, 0.06); this.ring(R(a[0]), R(a[1]), 0.2, R(a[2]), '#ff6060', 0.5, 0.5); break;
      case 'snare': {
        const x = R(a[0]), z = R(a[1]), r = R(a[2]);
        this.ring(x, z, r, r, '#d0a060', 0.5, 0.6, 0.05);
        for (let k = 0; k < 24; k++) { const an = Math.random() * TAU, d = Math.random() * r; this.addP({ x: x + Math.cos(an) * d, y: this.hAt(x, z) + 6, z: z + Math.sin(an) * d, vy: -12, g: 6, life: 0.6, col: new THREE.Color('#8a6a40') }); }
        this.after(0.45, () => this.burst(x, 0.1, z, 30, '#9a8a6a', r * 1.5, 1, -0.2, 1.2, 'smoke'));
        break;
      }
      case 'grasp': {
        const x = R(a[0]), z = R(a[1]), r = R(a[2]), vm = new THREE.MeshStandardMaterial({ color: 0x4a6a2a, roughness: 0.9, flatShading: true });
        this.ring(x, z, r, r, '#60c040', 0.6, 0.7, 0.06);
        for (let k = 0; k < 16; k++) {
          const an = Math.random() * TAU, d = Math.sqrt(Math.random()) * r, px = x + Math.cos(an) * d, pz = z + Math.sin(an) * d;
          const m = this.mesh(this.geo('vine', () => new THREE.ConeGeometry(0.09, 1.1, 5)), vm, px, this.hAt(px, pz) - 1, pz);
          m.rotation.set((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6); this.classRoot.add(m);
          this.spikes.push({ m, t: 0, life: 4, y0: this.hAt(px, pz), delay: Math.random() * 0.2 });
        }
        this.burst(x, 0.2, z, 30, '#80e060', r, 2, 1, 0.8, 'glow');
        break;
      }
      case 'bash': {
        const x = R(a[0]), z = R(a[1]), an = R(a[2]);
        for (let k = 0; k < 40; k++) { const d = an + (Math.random() - 0.5) * 1.8, sp = 3 + Math.random() * 4; this.addP({ x: x + Math.cos(d) * 0.6, y: this.hAt(x, z) + 0.4, z: z + Math.sin(d) * 0.6, vx: Math.cos(d) * sp, vy: 0.5, vz: Math.sin(d) * sp, g: 0.5, life: 0.6, col: new THREE.Color('#c0b090'), smoke: true }); }
        this.ring(x + Math.cos(an) * 1.2, z + Math.sin(an) * 1.2, 0.3, 1.6, '#ffd080', 0.35, 0.8);
        if (pid === c.me) this.shake(0.3);
        break;
      }
      case 'warcry': this.ring(R(a[0]), R(a[1]), 0.5, R(a[2]), '#ff4030', 0.8, 0.8, 0.06); this.ring(R(a[0]), R(a[1]), 0.3, R(a[2]) * 0.6, '#ffa060', 0.6, 0.6, 0.15); if (this.near(R(a[0]), R(a[1]), 10)) this.shake(0.35); break;
      case 'wind': case 'salve': case 'rejuv': {
        const x = R(a[0]), z = R(a[1]), r = Math.max(1, R(a[2])), col = id === 'wind' ? '#ffd870' : '#70ffa0';
        this.ring(x, z, 0.3, r, col, 0.7, 0.7, 0.08);
        for (const q of c.players.values()) if (!q.dead && dist(q.x, q.y, x, z) <= r + 0.1) for (let k = 0; k < 24; k++) this.glowP(q.x + (Math.random() - 0.5) * 0.8, this.hAt(q.x, q.y) + Math.random() * 0.5, q.y + (Math.random() - 0.5) * 0.8, col, { vy: 1 + Math.random() * 1.5, life: 1 });
        break;
      }
      case 'repair': case 'overclock': {
        const x = R(a[0]), z = R(a[1]), r = R(a[2]), col = id === 'repair' ? '#80e0ff' : '#40ffe0';
        this.ring(x, z, 0.3, r, col, 0.7, 0.8, 0.06);
        for (const b of c.buildings.values()) { const [bx, by] = bcenter(b); if (dist(bx, by, x, z) <= r) this.burst(bx, 0.8, by, 8, id === 'repair' ? '#ffe070' : '#40ffe0', 3, 3, 6, 0.5, 'glow'); }
        break;
      }
      case 'avatar': {
        const pt = c.pets.get(a[2]);
        if (pt) {
          const x = pt.x, z = pt.y, gl = elGlow(pt.el), o = this.petMeshes.get(pt.id);
          if (from) this.beam(from, V3(x, this.hAt(x, z) + 1.5, z), gl, 0.12, 0.8);
          this.ring(x, z, 0.5, 9, gl, 1.2, 1, 0.06); this.ring(x, z, 0.3, 5, elColor(pt.el), 0.9, 1, 0.25);
          this.burst(x, 1.5, z, 140, gl, 9, 8, 2, 1.2, 'glow');
          this.lightFlash(x, z, gl, 8, 1.0, 3);
          if (pt.el === 'storm') this.skyStrike(x, z, '#e0ecff', 4);
          if (o) o.roar = this.time;
          if (this.near(x, z, 20)) { this.shake(0.8); if (typeof UI !== 'undefined') UI.screenFlash(gl); }
        }
        break;
      }
      case 'rain': {
        const x = R(a[0]), z = R(a[1]), r = R(a[2]);
        this.ring(x, z, r, r, '#e0d0a0', 0.6, 0.6, 0.04);
        for (let k = 0; k < 40; k++) this.after(Math.random() * 0.45, () => { const an = Math.random() * TAU, d = Math.sqrt(Math.random()) * r, px = x + Math.cos(an) * d, pz = z + Math.sin(an) * d, gy = this.hAt(px, pz); this.line([[px - 1.2, gy + 5, pz - 0.4], [px, gy, pz]], '#f0e0b0', 0.12); this.burst(px, 0.05, pz, 2, '#9a8a6a', 1, 1, 8, 0.3); });
        break;
      }
      case 'unbreak': this.ring(R(a[0]), R(a[1]), 0.5, R(a[2]), '#ffd040', 1.0, 0.9, 0.05); this.ring(R(a[0]), R(a[1]), 1.8, 0.6, '#fff0a0', 0.6, 0.9, 0.2); this.burst(R(a[0]), 1, R(a[1]), 50, '#ffd860', 3, 3, 0, 1, 'glow'); if (this.near(R(a[0]), R(a[1]), 12)) this.shake(0.5); break;
      case 'bloom': {
        const x = R(a[0]), z = R(a[1]), r = R(a[2]);
        this.ring(x, z, 0.3, r, '#90ff90', 1.2, 0.8, 0.05);
        for (let k = 0; k < 160; k++) { const an = Math.random() * TAU, d = Math.sqrt(Math.random()) * r; this.glowP(x + Math.cos(an) * d, this.hAt(x + Math.cos(an) * d, z + Math.sin(an) * d) + 0.1, z + Math.sin(an) * d, ['#ff90c0', '#ffffff', '#90ff90', '#ffe070'][k % 4], { vy: 0.6 + Math.random(), life: 1.6 }); }
        for (const q of c.players.values()) if (!q.dead && dist(q.x, q.y, x, z) <= r) for (let k = 0; k < 20; k++) this.glowP(q.x, this.hAt(q.x, q.y) + Math.random(), q.y, '#70ffa0', { vy: 2, vx: (Math.random() - 0.5), vz: (Math.random() - 0.5), life: 1 });
        break;
      }
      case 'bond': {
        const pt = c.pets.get(a[2]);
        if (from && pt) { const to = V3(pt.x, this.hAt(pt.x, pt.y) + 1.4, pt.y); this.beam(from, to, ARCANE, 0.06, 0.5); this.burst(pt.x, 1.2, pt.y, 50, elGlow(pt.el), 4, 3, 1, 0.9, 'glow'); this.ring(pt.x, pt.y, 0.3, 2, elGlow(pt.el), 0.6); }
        break;
      }
    }
  },

  resonance(x, z, el) {
    const gl = elGlow(el);
    this.ring(x, z, 0.2, 2.2, gl, 0.5, 1, 0.3); this.ring(x, z, 2.4, 0.4, '#ffffff', 0.4, 0.7, 0.08);
    this.burst(x, 0.8, z, 50, gl, 6, 4, 2, 0.6, 'glow'); this.lightFlash(x, z, gl, 3, 0.25);
  },
  eliteDress(o, e) {
    o.g.scale.setScalar(1.45);
    if (e.type === 'grazer' || e.type === 'hare') o.g.traverse(m => { if (m.isMesh && m.material && m.material.color && !m.material.blending) { m.material = m.material.clone(); m.material.color.set('#f4f2ea'); } });
    if (e.type === 'stalker') o.g.traverse(m => { if (m.isMesh && m.material && m.material.color) { m.material = m.material.clone(); m.material.color.lerp(new THREE.Color('#cfd6e0'), 0.6); } });
    const ring = new THREE.Mesh(this.geo('fxring0.12', () => new THREE.RingGeometry(0.88, 1, 72)), this.addMat('#ffc830', 0.55));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; ring.scale.setScalar(EN[e.type].r * 2); o.g.add(ring); o.eliteRing = ring;
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.textTex('★ ' + ELITE_NAMES[e.type], '#ffd040'), depthTest: false, transparent: true }));
    tag.scale.set(1.3, 0.33, 1); tag.position.y = EN[e.type].r * 2 + 0.95; tag.renderOrder = 8; tag.layers.set(1); o.g.add(tag);
  },
  levelUp(x, z) {
    this.ring(x, z, 0.3, 3, '#ffd860', 0.9, 1, 0.1);
    this.ring(x, z, 2.5, 0.4, '#fff0b0', 0.7, 0.8, 0.06);
    for (let k = 0; k < 70; k++) { const a = Math.random() * TAU, r = Math.random() * 0.8; this.glowP(x + Math.cos(a) * r, this.hAt(x, z) + Math.random() * 0.4, z + Math.sin(a) * r, Math.random() < 0.5 ? '#ffd860' : '#ffffff', { vy: 2 + Math.random() * 3, orbit: 3, ox: x, oz: z, pull: 0, life: 1.3 }); }
    this.lightFlash(x, z, '#ffe080', 4, 0.8, 2);
  },
  // ----------------------------------------------------------- players ---
  decorate(r, p) {
    const P = r.P, g = r.g, cls = p.cls || 'survivor';
    const add = (m, parent = g) => { parent.add(m); return m; };
    if (P.hat) P.hat.visible = !['elementalist', 'ranger', 'warden', 'engineer', 'herbalist'].includes(cls);
    switch (cls) {
      case 'elementalist': {
        // magic comes from the focus you wear: a short mantle and the staff, not a full robe
        const robe = new THREE.MeshStandardMaterial({ color: new THREE.Color(p.color).multiplyScalar(0.55), roughness: 0.9, side: THREE.DoubleSide });
        const cape = add(this.mesh(this.geo('mantle', () => new THREE.CylinderGeometry(0.17, 0.27, 0.42, 10, 1, true, Math.PI * 0.5, Math.PI)), robe, -0.02, 0.98, 0)); cape.rotation.y = Math.PI;
        add(this.cyl(0.13, 0.17, 0.06, robe, 0, 1.17, 0, 10));
        add(this.sph(0.03, this.mat('#c8a040', { roughness: 0.3, metalness: 0.8 }), 0.12, 1.12, 0.06, 8));
        const staff = new THREE.Group(); staff.position.set(0.05, -0.45, 0);
        staff.add(this.cyl(0.025, 0.03, 1.6, this.mat('#5a3e22'), 0, 0.35, 0, 6));
        staff.add(this.cyl(0.05, 0.02, 0.14, this.metal('#c8a040'), 0, 1.13, 0, 6));
        P.orbM = new THREE.MeshBasicMaterial({ color: 0xc080ff, toneMapped: false });
        P.orb = this.mesh(this.geo('s0.08,10', () => new THREE.SphereGeometry(0.08, 10, 8)), P.orbM, 0, 1.24, 0, false); staff.add(P.orb);
        P.armL.add(staff); P.staff = staff;
        break;
      }
      case 'ranger': {
        const hat = this.mat('#5a4a30');
        add(this.cyl(0.26, 0.26, 0.02, hat, 0, 1.4, 0, 16)); add(this.cyl(0.12, 0.14, 0.14, hat, 0, 1.47, 0, 12));
        add(this.box(0.08, 0.7, 0.42, this.mat('#3f5a2e'), -0.16, 0.95, 0));
        add(this.cyl(0.05, 0.05, 0.5, this.mat('#6a4a2a'), -0.22, 1.1, 0.1, 6)).rotation.x = 0.4;
        break;
      }
      case 'warden': {
        const steel = this.metal('#8a9098');
        add(this.sph(0.15, steel, 0.01, 1.36, 0, 12)).scale.y = 0.8;
        for (const sd of [-1, 1]) add(this.sph(0.12, steel, 0, 1.12, sd * 0.25, 10)).scale.y = 0.7;
        const sh = this.cyl(0.26, 0.26, 0.05, this.mat('#6a4a2a'), 0.1, -0.25, -0.06, 16); sh.rotation.z = Math.PI / 2;
        sh.add(this.cyl(0.07, 0.07, 0.06, steel, 0, 0.03, 0, 10)); P.armL.add(sh);
        break;
      }
      case 'engineer': {
        add(this.sph(0.15, this.mat('#f0c020', { roughness: 0.4 }), 0.01, 1.38, 0, 12)).scale.y = 0.7;
        add(this.cyl(0.19, 0.19, 0.02, this.mat('#f0c020', { roughness: 0.4 }), 0.03, 1.36, 0, 14));
        add(this.box(0.25, 0.04, 0.39, this.mat('#e0e0a0', { roughness: 0.3 }), 0, 1.0, 0));
        add(this.box(0.26, 0.08, 0.4, this.mat('#4a3a2a'), 0, 0.66, 0));
        add(this.box(0.1, 0.12, 0.08, this.metal('#888'), 0.05, 0.62, 0.22));
        break;
      }
      case 'herbalist': {
        if (P.hat) P.hat.visible = false;
        for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; const l = this.cone(0.04, 0.12, '#4aa040', Math.cos(a) * 0.13, 1.43, Math.sin(a) * 0.13, 4); l.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); add(l); }
        add(this.box(0.16, 0.2, 0.08, this.mat('#7a5a34'), 0.05, 0.75, 0.24));
        add(this.box(0.04, 0.5, 0.04, this.mat('#7a5a34'), 0.03, 0.98, 0.1)).rotation.x = 0.6;
        add(this.cyl(0.15, 0.17, 0.08, this.mat('#3a7a4a'), 0, 1.18, 0, 10));
        break;
      }
    }
  },
  onPlayer(p, o, time, now) {
    const c = this.c;
    if (this.cine && p.id === c.me) o.g.visible = !p.dead;
    const cast = p.id === c.me ? (c.casting ? 1 : 0) || p.cast : p.cast;
    const castT = p.id === c.me ? c.castT : p.castT;
    if (cast) {
      o.P.armL.rotation.z = 2.5 + Math.sin(time * 7) * 0.12; o.P.armR.rotation.z = 2.6 + Math.sin(time * 7 + 1) * 0.12;
      const s = this.summons.get(p.id);
      if (s) this.emit(40, 1 / 60, () => { const hx = p.x, hz = p.y, hy = this.hAt(hx, hz) + 1.95; this.glowP(hx, hy, hz, elGlow(s.el), { vx: (s.x - hx) * 1.6, vy: (s.gy + 0.3 - hy) * 1.6, vz: (s.z - hz) * 1.6, life: 0.6 }); });
    } else if (castT && now - castT < 300) o.P.armR.rotation.z = 1.9;
    if (o.P.orbM) {
      let pet = null; for (const q of c.pets.values()) if (q.owner === p.id) pet = q;
      const s = this.summons.get(p.id), el = s ? s.el : pet ? pet.el : null;
      o.P.orbM.color.set(elGlow(el)).multiplyScalar(0.8 + Math.sin(time * 4) * 0.2 + (cast ? 0.8 : 0));
      o.P.orb.scale.setScalar(cast ? 1.5 + Math.random() * 0.3 : 1);
      if (pet && Math.random() < 0.15) { const wp = o.P.orb.getWorldPosition(V3(0, 0, 0)); this.glowP(wp.x, wp.y, wp.z, elGlow(el), { vy: 0.4, vx: (Math.random() - 0.5) * 0.3, vz: (Math.random() - 0.5) * 0.3, life: 0.6 }); }
    }
  },

  // ------------------------------------------------------------- frame ---
  onFrame(dt, time) {
    const c = this.c;
    this.extraLights = [];
    if (this.cine && this.viewModel) this.viewModel.visible = false;
    for (const s of this.summons.values()) this.updateSummon(s, dt);
    this.syncPets(time, dt);
    // timers
    if (this.timers.length) { const due = this.timers.filter(t => t.t <= time); this.timers = this.timers.filter(t => t.t > time); for (const t of due) t.fn(); }
    // flyers
    this.flyers = this.flyers.filter(f => {
      f.t += dt; const k = clamp(f.t / f.dur, 0, 1);
      f.m.position.lerpVectors(f.from, f.to, k); f.m.position.y += Math.sin(k * Math.PI) * 0.25;
      this.glowP(f.m.position.x, f.m.position.y, f.m.position.z, f.trail || f.color, { life: 0.3, vy: 0.2 });
      if (f.light) this.extraLights.push([f.m.position.x, f.m.position.z, 4, f.light, 1.2, f.m.position.y - this.hAt(f.m.position.x, f.m.position.z)]);
      if (k >= 1) { this.classRoot.remove(f.m); f.m.material.dispose(); f.m.children[0].material.dispose(); if (f.onHit) f.onHit(f.to); return false; }
      return true;
    });
    this.rings = this.rings.filter(r => {
      r.t += dt; const k = r.t / r.life;
      r.m.scale.setScalar(lerp(r.r0, r.r1, 1 - Math.pow(1 - Math.min(1, k), 2))); r.m.material.opacity = r.opacity * (1 - k);
      if (k >= 1) { this.classRoot.remove(r.m); r.m.material.dispose(); return false; } return true;
    });
    this.beams = this.beams.filter(b => {
      b.t += dt; const k = b.t / b.life; b.m.material.opacity = 0.9 * (1 - k); b.m.scale.x = b.m.scale.z = b.w * (1 - k * 0.5);
      if (k >= 1) { this.classRoot.remove(b.m); b.m.material.dispose(); return false; } return true;
    });
    this.spikes = this.spikes.filter(s => {
      s.t += dt; const up = smooth01(s.delay, s.delay + 0.2, s.t), down = smooth01(s.life - 0.5, s.life, s.t);
      s.m.position.y = s.y0 - 1 + 1.4 * up - 1.4 * down;
      if (s.t >= s.life) { this.classRoot.remove(s.m); return false; } return true;
    });
    this.debris = this.debris.filter(d => {
      d.t += dt; d.v.y -= 14 * dt; d.m.position.addScaledVector(d.v, dt); d.m.rotation.x += dt * 5;
      const gy = this.hAt(d.m.position.x, d.m.position.z);
      if (d.m.position.y < gy + 0.1) { d.m.position.y = gy + 0.1; d.v.multiplyScalar(0.4); d.v.y = Math.abs(d.v.y) * 0.3; }
      if (d.t > d.life) d.m.scale.multiplyScalar(0.85);
      if (d.t > d.life + 0.6) { this.classRoot.remove(d.m); return false; } return true;
    });
    this.flashes = this.flashes.filter(f => { f.t += dt; const k = f.t / f.dur; if (k >= 1) return false; this.extraLights.push([f.x, f.z, 10, f.col, f.power * (1 - k), f.h]); return true; });
    // status effects on creatures
    for (const e of c.enemies.values()) {
      const fl = e.fl; if (!fl) continue;
      if (fl & 64) { const o = this.eMeshes.get(e.id); if (o && o.eliteRing) o.eliteRing.rotation.z += dt; this.emit(6, dt, () => this.glowP(e.x + (Math.random() - 0.5) * 0.8, this.hAt(e.x, e.y) + Math.random() * 1.2, e.y + (Math.random() - 0.5) * 0.8, '#ffd860', { vy: 0.6, life: 0.8 })); }
      if (fl & 32) this.emit(4, dt, () => this.addP({ x: e.x, y: this.hAt(e.x, e.y) + 0.1, z: e.y, vy: 0.3, g: -0.1, life: 0.8, col: new THREE.Color('#8a7a62'), smoke: true }));
      const gy = this.hAt(e.x, e.y), hh = EN[e.type].r * 2 + 0.6;
      if (fl & 1) this.emit(10, dt, () => { const a = Math.random() * TAU; this.glowP(e.x + Math.cos(a) * 0.3, gy + hh, e.y + Math.sin(a) * 0.3, '#ffe060', { orbit: 6, ox: e.x, oz: e.y, pull: 0, life: 0.4 }); });
      if (fl & 2) this.emit(6, dt, () => this.glowP(e.x + (Math.random() - 0.5) * 0.5, gy + hh * 0.6, e.y + (Math.random() - 0.5) * 0.5, '#60b0ff', { vy: -0.6, life: 0.6 }));
      if (fl & 4) this.emit(10, dt, () => { const a = Math.random() * TAU; this.glowP(e.x + Math.cos(a) * 0.5, gy + 0.1, e.y + Math.sin(a) * 0.5, '#60d040', { vy: 0.5, life: 0.5 }); });
      if (fl & 8) this.emit(12, dt, () => { const a = Math.random() * TAU; this.glowP(e.x + Math.cos(a) * 0.6, gy + 0.08, e.y + Math.sin(a) * 0.6, '#ff3030', { life: 0.35 }); });
      if (fl & 16) { this.emit(18, dt, () => this.glowP(e.x + (Math.random() - 0.5) * 0.5, gy + Math.random() * hh * 0.7, e.y + (Math.random() - 0.5) * 0.5, Math.random() < 0.5 ? '#ff6a10' : '#ffc040', { vy: 1.2, life: 0.4 })); this.emit(2, dt, () => this.addP({ x: e.x, y: gy + hh, z: e.y, vy: 0.6, g: -0.1, life: 1.5, col: new THREE.Color('#3a3430'), smoke: true, float: true })); }
    }
  },
});
