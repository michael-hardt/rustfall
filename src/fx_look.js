// ============================================================================
// Render: the look of the world.
//   · trees go see-through around your character when they block the camera
//   · wind sways grass, crowns and bushes
//   · rippling water with sun glints
//   · a distant mountain range around the map and drifting clouds
//   · trees, bushes and grass follow the season (snowy pines, autumn birches)
//   · snow-dusted boulders on high peaks
//   · walk cycle with knees and elbows, breathing, head look
// ============================================================================
(() => {
const _reset = Render.onReset, _frame = Render.onFrame, _player = Render.onPlayer;
const U = { uTime: { value: 0 }, uPS: { value: new THREE.Vector3(0, 0, -1) }, uR: { value: 120 }, uWind: { value: 1 } };

// shader patch: optional wind (amp per local-y) and optional see-through cutout
const patch = (mat, wind, cut) => {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'uniform float uTime; uniform float uWind; varying float vVD;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${wind ? `{ vec3 ip = vec3(0.0);
          #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
          #endif
          float sw = sin(uTime * 1.7 + ip.x * 0.63 + ip.z * 0.41) + 0.4 * sin(uTime * 3.1 + ip.z * 1.3);
          float k = max(0.0, transformed.y + ${wind[1].toFixed(2)}) * ${wind[0].toFixed(3)} * uWind;
          transformed.x += sw * k; transformed.z += cos(uTime * 1.3 + ip.x) * k * 0.6; }` : ''}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n vVD = -mvPosition.z;');
    if (cut) sh.fragmentShader = 'uniform vec3 uPS; uniform float uR; varying float vVD;\n' + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (vVD < 1.6) { vec2 q0 = mod(floor(gl_FragCoord.xy), 2.0); if (q0.x + q0.y * 2.0 < (1.6 - vVD) * 3.0) discard; }
        if (uPS.z > 0.0 && vVD < uPS.z - 0.7) {
          float r = length(gl_FragCoord.xy - uPS.xy) / uR;
          if (r < 1.0) {
            vec2 q = mod(floor(gl_FragCoord.xy), 4.0);
            float b = mod(q.x * 2.0 + q.y * 3.0 + q.x * q.y, 4.0) / 4.0 + 0.125;   // ordered dither
            if (b > smoothstep(0.55, 1.0, r)) discard;
          }
        }`);
  };
  mat.customProgramCacheKey = () => `look${wind ? wind.join() : ''}${cut ? 'c' : ''}`;
  mat.needsUpdate = true;
};

// seasonal colours (applied on top of each instance's base colour)
const SEASON_TREE = {
  winter: { pine: ['#e8eef4', [0.25, 0.35, 0.6]], birch: 'bare', bush: ['#c8d0d8', 0.45], grass: ['#c8b890', 0.55] },
  autumn: { pine: null, birch: 'autumn', bush: ['#8a6a2a', 0.35], grass: ['#b09048', 0.45] },
  spring: { pine: ['#80c060', [0.08, 0.1, 0.12]], birch: 'spring', bush: ['#70b050', 0.2], grass: ['#70c050', 0.2] },
  summer: { pine: null, birch: null, bush: null, grass: null },
};
const AUT = ['#d8701c', '#e0a020', '#c04018', '#e8c040', '#b85a20'];

Object.assign(Render, {
  onReset() {
    if (_reset) _reset.call(this);
    if (this.failed) return;
    const [pCone, bCrown, pTrunk, bTrunk] = this.treeMeshes, bush = this.resMeshes[4];
    patch(pCone.material, [0.05, 0.6], true); patch(bCrown.material, [0.06, 0.6], true);
    patch(pTrunk.material, null, true); patch(bTrunk.material, null, true);
    patch(bush.material, [0.05, 0.35], false);
    if (this.grass) patch(this.grass.material, [0.22, 0], false);
    if (this.boulders) patch(this.boulders.material, null, true);
    // bushes: colour per instance so the season can tint them
    if (!bush.instanceColor) { const bc = new THREE.Color(0x2f5a2a); bush.material.color.set(0xffffff); for (let k = 0; k < bush.count; k++) bush.setColorAt(k, bc.clone().offsetHSL((hash2(k, 1, 1) - 0.5) * 0.04, 0, (hash2(k, 2, 1) - 0.5) * 0.06)); bush.instanceColor.needsUpdate = true; }
    this.lookBase = new Map();
    for (const im of [pCone, bCrown, bush, this.grass]) if (im && im.instanceColor) this.lookBase.set(im, Float32Array.from(im.instanceColor.array));
    this.lookBaseM = Float32Array.from(bCrown.instanceMatrix.array);
    this.lookSeason = null;
    this.buildWaterLook(); this.buildRange(); this.buildClouds();
  },
  // ------------------------------------------------------------- water ---
  buildWaterLook() {
    if (!this.waterNorm) {
      const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
      const g = cv.getContext('2d'), img = g.createImageData(S, S), n = new Noise(99), d = img.data;
      const hgt = (x, y) => n.fbm(x / 22, y / 22, 3) + 0.5 * n.fbm(x / 7 + 40, y / 7, 2);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const hx = hgt((x + 1) % S, y) - hgt((x + S - 1) % S, y), hy = hgt(x, (y + 1) % S) - hgt(x, (y + S - 1) % S);
        const o = (y * S + x) * 4; d[o] = 128 - hx * 300; d[o + 1] = 128 - hy * 300; d[o + 2] = 255; d[o + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      const t = this.waterNorm = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 60);
      this.waterNorm2 = t.clone(); this.waterNorm2.wrapS = this.waterNorm2.wrapT = THREE.RepeatWrapping; this.waterNorm2.repeat.set(23, 23); this.waterNorm2.needsUpdate = true;
    }
    const m = this.water.material;
    Object.assign(m, { color: new THREE.Color(0x2a5a72), roughness: 0.18, metalness: 0.15, opacity: 0.82, normalMap: this.waterNorm, normalScale: new THREE.Vector2(0.45, 0.45) });
    m.needsUpdate = true;
  },
  // ---------------------------------------------------- distant mountains ---
  buildRange() {
    if (this.range) { this.scene.remove(this.range); this.range.geometry.dispose(); }
    const n = new Noise(31337), segs = 96, rings = 5, r0 = W * 0.74 + 10, r1 = W * 0.74 + 150, cx = W / 2;
    const pos = [], col = [], P_ = (a, rr) => {
      const t = (rr - r0) / (r1 - r0), x = Math.cos(a), z = Math.sin(a);
      const ridge = n.fbm(x * 2.2 + 9, z * 2.2 + 9, 4), peak = Math.pow(Math.max(0, n.fbm(x * 5 + 3, z * 5 + 3, 3) - 0.3), 1.4) * 70;
      const h = (t <= 0 ? -2 : Math.sin(Math.min(1, t * 1.25) * Math.PI) * (7 + ridge * 16 + peak * 0.4)) + (t > 0.85 ? -8 * (t - 0.85) / 0.15 : 0);
      return [cx + x * rr, h, cx + z * rr];
    };
    const grid = [];
    for (let i = 0; i <= segs; i++) { const a = i / segs * TAU, row = []; for (let j = 0; j <= rings; j++) { const rr = r0 + (r1 - r0) * Math.pow(j / rings, 0.8) + (j > 0 && j < rings ? (n.fbm(i * 0.3, j, 2) - 0.5) * 14 : 0); row.push(P_(a, rr)); } grid.push(row); }
    const rock = new THREE.Color('#5a6470'), rock2 = new THREE.Color('#6e7480'), snow = new THREE.Color('#eef2f6'), tree = new THREE.Color('#2e4232'), c = new THREE.Color();
    const tri = (a, b, d) => {
      const h = (a[1] + b[1] + d[1]) / 3;
      c.copy(h < 6 ? tree : rock).lerp(rock2, hash2(a[0] | 0, a[2] | 0, 3) * 0.6);
      if (h > 15) c.lerp(snow, smooth01(15, 24, h));
      for (const v of [a, b, d]) { pos.push(...v); col.push(c.r, c.g, c.b); }
    };
    for (let i = 0; i < segs; i++) for (let j = 0; j < rings; j++) { const a = grid[i][j], b = grid[i + 1][j], d = grid[i][j + 1], e = grid[i + 1][j + 1]; tri(a, d, b); tri(b, d, e); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    // own fog: the far range fades toward the horizon colour, not to nothing
    const mat = new THREE.ShaderMaterial({
      uniforms: { uFog: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uDay: { value: 1 }, uHaze: { value: 0.45 } },
      vertexShader: 'varying vec3 vC; varying float vL; varying float vH; uniform vec3 uSun; void main(){ vC = color; vH = position.y; vL = 0.5 + 0.6 * max(dot(normalize(normal), uSun), 0.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uFog; uniform float uDay; uniform float uHaze; varying vec3 vC; varying float vL; varying float vH; void main(){ vec3 c = vC * vL * uDay; float hz = uHaze + (1.0 - uHaze) * (1.0 - smoothstep(-4.0, 18.0, vH)) * 0.5; gl_FragColor = vec4(mix(c, uFog, clamp(hz, 0.0, 0.97)), 1.0); }',
      vertexColors: true, fog: false,
    });
    this.range = new THREE.Mesh(geo, mat); this.range.renderOrder = -5; this.scene.add(this.range);
  },
  // --------------------------------------------------------------- clouds ---
  buildClouds() {
    if (this.clouds) this.scene.remove(this.clouds);
    const G = new THREE.Group(), geo = this.geo('cloudpuff', () => new THREE.IcosahedronGeometry(1, 1));
    this.cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8090a0, flatShading: true, fog: false, transparent: true, opacity: 0.92 });
    for (let k = 0; k < 26; k++) {
      const cl = new THREE.Group(), n = 4 + (k % 4);
      for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, this.cloudMat); const s = 4 + hash2(k, i, 1) * 5; m.scale.set(s * 1.4, s * 0.55, s); m.position.set((i - n / 2) * 5 + hash2(k, i, 2) * 3, hash2(k, i, 3) * 2, hash2(k, i, 4) * 6 - 3); cl.add(m); }
      const a = hash2(k, 0, 5) * TAU, r = 30 + hash2(k, 0, 6) * 190;
      cl.position.set(W / 2 + Math.cos(a) * r, 62 + hash2(k, 0, 7) * 22, W / 2 + Math.sin(a) * r); cl.userData.sp = 0.6 + hash2(k, 0, 8) * 0.8;
      G.add(cl);
    }
    this.clouds = G; this.scene.add(G);
  },
  // --------------------------------------------------------------- season ---
  applyTreeSeason(s) {
    const c = this.c, [pCone, bCrown] = this.treeMeshes, bush = this.resMeshes[4], S = SEASON_TREE[s] || SEASON_TREE.summer;
    const col = new THREE.Color(), tint = new THREE.Color(), m = new THREE.Matrix4(), mp = new THREE.Vector3(), mq = new THREE.Quaternion(), ms = new THREE.Vector3();
    const recolor = (im, fn) => { const base = this.lookBase.get(im); if (!base) return; const a = im.instanceColor.array; for (let k = 0; k < im.count; k++) { col.setRGB(base[k * 3], base[k * 3 + 1], base[k * 3 + 2]); fn(k, col); a[k * 3] = col.r; a[k * 3 + 1] = col.g; a[k * 3 + 2] = col.b; } im.instanceColor.needsUpdate = true; };
    recolor(pCone, (k, cc) => { if (S.pine) cc.lerp(tint.set(S.pine[0]), S.pine[1][k % 3]); });
    recolor(bush, (k, cc) => { if (S.bush) cc.lerp(tint.set(S.bush[0]), S.bush[1]); });
    if (this.grass) recolor(this.grass, (k, cc) => { if (S.grass) cc.lerp(tint.set(S.grass[0]), S.grass[1] * (0.6 + 0.4 * hash2(k, 1, 9))); });
    recolor(bCrown, (k, cc) => {
      const t = bCrown.userData.tiles[k];
      if (S.birch === 'autumn') cc.set(AUT[(t * 7 + (k & 1)) % AUT.length]).multiplyScalar(0.75 + hash2(t, 2, 2) * 0.3);
      else if (S.birch === 'bare') cc.set('#4a3c30').lerp(tint.set('#dfe6ec'), 0.18 + hash2(t, 4, 4) * 0.15);
      else if (S.birch === 'spring') cc.lerp(tint.set(hash2(t, 3, 3) < 0.25 ? '#f0c8d8' : '#90d070'), 0.45);
    });
    // bare birches: shrink the crowns to a sparse twiggy tuft
    const arr = bCrown.instanceMatrix.array;
    for (let k = 0; k < bCrown.count; k++) {
      const t = bCrown.userData.tiles[k]; if (c.res[t] !== TREE) continue;
      m.fromArray(this.lookBaseM, k * 16);
      if (S.birch === 'bare') { m.decompose(mp, mq, ms); ms.set(ms.x * 0.42, ms.y * 0.62, ms.z * 0.42); mp.y -= 0.05; m.compose(mp, mq, ms); }
      m.toArray(arr, k * 16);
    }
    bCrown.instanceMatrix.needsUpdate = true;
    this.lookSeason = s;
  },
  onFrame(dt, time) {
    if (_frame) _frame.call(this, dt, time);
    const c = this.c; if (!c || this.failed) return;
    U.uTime.value = time;
    const k = c.wx && c.wx.k;
    U.uWind.value = k === 'storm' || k === 'blizzard' ? 2.6 : k === 'rain' || k === 'snow' ? 1.5 : 1;
    // see-through circle around your character, only in third person
    if (this.view === 'third' && !c.dead && !this.cine) {
      this.camera.updateMatrixWorld();
      const v = V3(c.px, this.hAt(c.px, c.py) + 0.9, c.py), vd = v.clone().applyMatrix4(this.camera.matrixWorldInverse);
      v.project(this.camera);
      const sz = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      U.uPS.value.set((v.x * 0.5 + 0.5) * sz.x, (v.y * 0.5 + 0.5) * sz.y, -vd.z);
      U.uR.value = sz.y * clamp(0.9 / Math.max(1, -vd.z), 0.07, 0.2);
    } else U.uPS.value.z = -1;
    // water ripples drift
    if (this.waterNorm) { this.waterNorm.offset.set(time * 0.012, time * 0.007); }
    // clouds drift with the wind
    if (this.clouds) for (const cl of this.clouds.children) { cl.position.x += dt * cl.userData.sp * U.uWind.value * 1.2; if (cl.position.x > W / 2 + 240) cl.position.x -= 480; }
    const s = c.wx && c.wx.season;
    if (s && s !== this.lookSeason) this.applyTreeSeason(s);
  },
  // ---------------------------------------------------- walk cycle & idle ---
  onPlayer(p, o, time, now) {
    if (_player) _player.call(this, p, o, time, now);
    const P_ = o.P; if (!P_.shinL) return;
    const moving = o.walkPrev != null && o.walk !== o.walkPrev; o.walkPrev = o.walk;
    o.mv = lerp(o.mv || 0, moving ? 1 : 0, 0.2);
    const w = o.walk || 0, m = o.mv;
    // knees bend on the forward swing; a little bob
    P_.shinL.rotation.z = -(0.08 + Math.max(0, Math.cos(w)) * 0.95 * m);
    P_.shinR.rotation.z = -(0.08 + Math.max(0, -Math.cos(w)) * 0.95 * m);
    // elbows: relaxed bend, more when swinging; breathing when idle
    const breathe = Math.sin(time * 1.8 + (p.id || 0)) * 0.02 * (1 - m);
    P_.foreL.rotation.z = 0.25 + m * 0.35 + breathe * 3;
    P_.foreR.rotation.z = 0.25 + m * 0.2;
    if (P_.torso) P_.torso.scale.set(1, 1 + breathe, 1 + breathe * 0.5);
    if (o.g.rotation.z === 0) o.g.position.y += Math.abs(Math.sin(w)) * 0.035 * m;
    // head: looks a little up/down with the camera (yours) or idly around (others)
    if (P_.head) {
      const me = p.id === this.c.me;
      P_.head.rotation.z = me ? clamp(-this.pitch * 0.5, -0.35, 0.4) : Math.sin(time * 0.4 + (p.id || 0)) * 0.08;
      P_.head.rotation.y = me ? 0 : Math.sin(time * 0.27 + (p.id || 0) * 2) * 0.25 * (1 - m);
    }
  },
});
// lighting hooks: tie the range and clouds to the sky
const _ul = Render.updateLighting;
Render.updateLighting = function (time) {
  _ul.call(this, time);
  const c = this.c; if (!c || !this.range) return;
  const L = this.daylight(), fog = this.scene.fog.color.clone().convertLinearToSRGB(), u = this.range.material.uniforms;
  u.uFog.value.copy(fog); u.uDay.value = 0.15 + 0.85 * L;
  u.uSun.value.copy(this.sun.position).sub(this.sun.target.position).normalize();
  // haze thickens with weather (fog far shrinks) so the range dissolves in storms and fog
  u.uHaze.value = clamp(1 - this.scene.fog.far / 260, 0.35, 0.97);
  const k = c.wx && c.wx.k, heavy = k === 'storm' || k === 'rain' || k === 'blizzard' || k === 'snow' || k === 'cloudy' || k === 'fog';
  this.cloudMat.color.setRGB(1, 1, 1).multiplyScalar(heavy ? 0.55 : 1);
  this.cloudMat.emissive.copy(this.scene.fog.color).multiplyScalar(0.35 + 0.4 * L);
  this.cloudMat.opacity = L > 0.05 ? (heavy ? 0.97 : 0.88) : 0.35;
  this.clouds.visible = k !== 'fog' && k !== 'blizzard';
  for (const cl of this.clouds.children) cl.position.y = (heavy ? 48 : 64) + (cl.userData.sp * 13);
};
})();
