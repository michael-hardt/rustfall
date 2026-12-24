// ============================================================================
// 3D renderer (three.js) — realistic northern-wilderness look.
// Rolling terrain + mountains + lakes, conifer/birch forests, grass, sky dome,
// physically based materials, wildlife & human models, day/night lighting,
// third/first-person camera and crosshair targeting.
// World mapping: sim (x, y) -> three (x, z); y is up. 1 tile = 1 unit.
// Terrain height is visual only; the simulation stays 2D.
// ============================================================================
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const WATER_Y = -0.3;
const smooth01 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const Render = {
  view: 'third', yaw: 0, pitch: 0.42, camDist: 6.5, time: 0, shakeT: 0,
  failed: false,

  // --------------------------------------------------------------- setup ---
  init(canvas) {
    Draw2D.init2d();
    this.cv = canvas;
    if (typeof THREE === 'undefined') { this.failed = true; return; }
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: location.search.includes('test') });
    } catch (e) { this.failed = true; return; }
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, TOUCH.on ? 1 : 1.5));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.05, 400);
    this.camera.layers.enable(1);
    this.scene.add(this.camera);
    this.hemi = new THREE.HemisphereLight(0xcfe0ff, 0x4a5a3a, 1.0);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2e0, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(TOUCH.on ? 1024 : 2048, TOUCH.on ? 1024 : 2048);
    Object.assign(this.sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 140 });
    this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);
    this.scene.fog = new THREE.Fog(0xb8c8d8, 40, 150);
    this.scene.background = new THREE.Color(0xb8c8d8);
    this.flash = new THREE.SpotLight(0xfff4e0, 0, 24, 0.6, 0.5, 1.4);
    this.scene.add(this.flash, this.flash.target);
    this.aura = new THREE.PointLight(0xa8b8e0, 0, 7, 1.6);
    this.scene.add(this.aura);
    this.lightPool = [];
    for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(0xffaa66, 0, 10, 1.6); this.scene.add(l); this.lightPool.push(l); }
    this.buildSky();
    this.raycaster = new THREE.Raycaster();
    this.geos = {}; this.mats = {}; this.texCache = {};
    this.initFx();
    this.viewModel = this.makeViewModel();
    this.camera.add(this.viewModel);
    const resize = () => { r.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); };
    addEventListener('resize', resize); resize();
  },
  geo(key, make) { return this.geos[key] || (this.geos[key] = make()); },
  mat(color, opt) {
    const key = color + (opt ? JSON.stringify(opt) : '');
    return this.mats[key] || (this.mats[key] = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0 }, opt || {})));
  },
  metal(color) { return this.mat(color, { roughness: 0.45, metalness: 0.6 }); },
  mesh(geo, mat, x = 0, y = 0, z = 0, shadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true;
    return m;
  },
  M(color) { return typeof color === 'string' ? this.mat(color) : color; },
  box(w, h, d, color, x, y, z) { return this.mesh(this.geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), this.M(color), x, y, z); },
  cyl(rt, rb, h, color, x, y, z, seg = 12) { return this.mesh(this.geo(`c${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), this.M(color), x, y, z); },
  sph(r, color, x, y, z, seg = 12) { return this.mesh(this.geo(`s${r},${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.7 | 0))), this.M(color), x, y, z); },
  cone(r, h, color, x, y, z, seg = 10) { return this.mesh(this.geo(`k${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg)), this.M(color), x, y, z); },
  glowMat(color) { return new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5, emissive: new THREE.Color(color), emissiveIntensity: 0 }); },
  iconTex(k) {
    if (this.texCache[k]) return this.texCache[k];
    const img = new Image(); img.src = Draw2D.icon(k, 48);
    const t = new THREE.Texture(img); img.onload = () => { t.needsUpdate = true; };
    t.colorSpace = THREE.SRGBColorSpace;
    return (this.texCache[k] = t);
  },
  textTex(text, color) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const g = cv.getContext('2d');
    g.font = 'bold 30px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.strokeText(text, 128, 32);
    g.fillStyle = color; g.fillText(text, 128, 32);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  },
  dotTex() {
    if (this._dot) return this._dot;
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    return (this._dot = new THREE.CanvasTexture(cv));
  },
  buildSky() {
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { top: { value: new THREE.Color() }, bot: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 vP; void main(){ float h = clamp(vP.y, 0.0, 1.0); gl_FragColor = vec4(mix(bot, top, pow(h, 0.55)), 1.0); }',
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 12), this.skyMat);
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
    const sunTex = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,245,1)'); gr.addColorStop(0.12, 'rgba(255,250,230,1)'); gr.addColorStop(0.2, 'rgba(255,240,200,0.35)'); gr.addColorStop(1, 'rgba(255,230,180,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(cv);
    })();
    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, fog: false, depthWrite: false, transparent: true }));
    this.sunSprite.scale.setScalar(60); this.scene.add(this.sunSprite);
    const n = 1200, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random(), th = Math.random() * TAU, s = Math.sqrt(1 - u * u), r = 280;
      pos[i * 3] = Math.cos(th) * s * r; pos[i * 3 + 1] = u * r; pos[i * 3 + 2] = Math.sin(th) * s * r;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.scene.add(this.stars);
  },

  // ------------------------------------------------------------- terrain ---
  buildHeights() {
    const c = this.c, V = W + 1, th = new Float32Array(N), n = new Noise(4242), n2 = new Noise(777);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, t = c.terrain[i];
      const base = (n.fbm(x / 16, y / 16, 3) - 0.5) * 1.1;
      let h;
      if (t === TER.CLIFF) h = 1.8 + n2.fbm(x / 7, y / 7, 3) * 4.5 + ((x < 2 || y < 2 || x >= W - 2 || y >= W - 2) ? 3 : 0);
      else if (t === TER.WATER) h = -1.0;
      else if (t === TER.SAND) h = -0.08 + base * 0.2;
      else h = base;
      if (t !== TER.CLIFF) { const d = dist(x + 0.5, y + 0.5, W / 2, W / 2); h *= smooth01(9, 20, d); }
      th[i] = h;
    }
    let H = new Float32Array(V * V);
    for (let y = 0; y <= W; y++) for (let x = 0; x <= W; x++) {
      let s = 0, k = 0;
      for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < W) { s += th[yy * W + xx]; k++; } }
      H[y * V + x] = s / k;
    }
    for (let pass = 0; pass < 2; pass++) {
      const O = new Float32Array(H);
      for (let y = 1; y < W; y++) for (let x = 1; x < W; x++) {
        const v = y * V + x;
        O[v] = (H[v] * 4 + H[v - 1] + H[v + 1] + H[v - V] + H[v + V]) / 8;
      }
      H = O;
    }
    this.H = H;
  },
  hAt(x, z) {
    const V = W + 1, H = this.H;
    if (!H) return 0;
    x = clamp(x, 0, W - 0.001); z = clamp(z, 0, W - 0.001);
    const xi = x | 0, zi = z | 0, fx = x - xi, fz = z - zi, v = zi * V + xi;
    const a = H[v], b = H[v + 1], c = H[v + V], d = H[v + V + 1];
    return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
  },
  tileSlope(x, y) {
    const V = W + 1, H = this.H, v = y * V + x;
    const hs = [H[v], H[v + 1], H[v + V], H[v + V + 1]];
    return Math.max(...hs) - Math.min(...hs);
  },
  buildGround() {
    const c = this.c, P = 8, cv = document.createElement('canvas'); cv.width = cv.height = W * P;
    const g = cv.getContext('2d');
    const pal = [[74, 104, 46], [104, 116, 58], [150, 138, 106], [70, 72, 56], [112, 106, 98]];
    const rock = [108, 103, 96];
    const img = g.createImageData(W * P, W * P), d = img.data;
    for (let py = 0; py < W * P; py++) for (let px = 0; px < W * P; px++) {
      const x = (px / P) | 0, y = (py / P) | 0, i = y * W + x, t = c.terrain[i];
      const col = pal[t];
      const sl = this.tileSlope(x, y);
      const mix = t === TER.CLIFF ? 1 : smooth01(0.25, 0.6, sl);
      const nz = (hash2(px, py, 11) - 0.5) * 18 + (hash2(px >> 2, py >> 2, 12) - 0.5) * 16;
      let r = lerp(col[0], rock[0], mix) + nz, gg = lerp(col[1], rock[1], mix) + nz, b = lerp(col[2], rock[2], mix) + nz * 0.7;
      const res = c.res[i];
      if (res === TREE) { r *= 0.72; gg *= 0.78; b *= 0.72; }
      else if (res && res !== BERRY && !RES[res].custom) { r = r * 0.8 + 12; gg = gg * 0.78 + 8; b = b * 0.78 + 6; }
      if (t === TER.CLIFF) { const hh = this.hAt(x + 0.5, y + 0.5); if (hh > 4.5) { const s = smooth01(4.5, 6.5, hh); r = lerp(r, 235, s); gg = lerp(gg, 238, s); b = lerp(b, 242, s); } }
      const o = (py * W * P + px) * 4;
      d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const cv2 = document.createElement('canvas'); cv2.width = cv2.height = W * P;
    const g2 = cv2.getContext('2d');
    g2.filter = 'blur(2px)'; g2.drawImage(cv, 0, 0); g2.filter = 'none';
    g2.globalAlpha = 0.35; g2.drawImage(cv, 0, 0); g2.globalAlpha = 1;
    const tex = this.groundTex = new THREE.CanvasTexture(cv2);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const V = W + 1, pos = new Float32Array(V * V * 3), uv = new Float32Array(V * V * 2), idx = [];
    for (let z = 0; z <= W; z++) for (let x = 0; x <= W; x++) {
      const v = z * V + x;
      pos[v * 3] = x; pos[v * 3 + 1] = this.H[v]; pos[v * 3 + 2] = z;
      uv[v * 2] = x / W; uv[v * 2 + 1] = 1 - z / W;
    }
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
      const a = z * V + x, b = a + 1, cc = a + V, dd = cc + 1;
      idx.push(a, cc, b, b, cc, dd);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.97 }));
    m.receiveShadow = true; m.castShadow = true; m.userData.own = true;
    this.ground = m; this.world.add(m);
  },
  buildWater() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W + 400, W + 400), new THREE.MeshStandardMaterial({ color: 0x2d5068, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.86 }));
    m.rotation.x = -Math.PI / 2; m.position.set(W / 2, WATER_Y, W / 2);
    m.receiveShadow = true; m.userData.own = true;
    this.water = m; this.world.add(m);
  },

  // --------------------------------------------------------------- world ---
  reset(c) {
    this.c = c;
    Draw2D.reset(c);
    if (this.failed) return;
    if (this.world) {
      this.scene.remove(this.world);
      this.world.traverse(o => { if (o.userData.own && o.geometry) o.geometry.dispose(); });
      if (this.groundTex) this.groundTex.dispose();
    }
    this.world = new THREE.Group();
    this.scene.add(this.world);
    this.bGroup = new THREE.Group(); this.eGroup = new THREE.Group(); this.pGroup = new THREE.Group();
    this.world.add(this.bGroup, this.eGroup, this.pGroup);
    this.bMeshes = new Map(); this.eMeshes = new Map(); this.pMeshes = new Map();
    this.tileInst = new Map(); this.berryMats = new Map(); this.grassInst = new Map();
    this.buildHeights(); this.buildGround(); this.buildWater(); this.buildResources(); this.buildGrass(); this.buildBoulders();
    this.itemMesh = new THREE.InstancedMesh(this.geo('item', () => new THREE.BoxGeometry(0.2, 0.2, 0.2)), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), 3000);
    this.itemMesh.castShadow = true; this.itemMesh.frustumCulled = false; this.itemMesh.count = 0;
    this.itemMesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.world.add(this.itemMesh);
    this.itemColors = Object.fromEntries(ITEM_LIST.map(k => [k, new THREE.Color(IT[k].c)]));
    this.wires = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x222222 }));
    this.wires.userData.own = true; this.world.add(this.wires); this.lastPG = null;
    this.ghost = null; this.ghostKey = '';
    this.hoverBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthTest: false }));
    this.hoverBox.renderOrder = 9; this.world.add(this.hoverBox);
    const ringMat = (col, op) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, depthTest: false });
    this.rangeRing = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 96), ringMat(0xffdc5a, 0.5));
    this.rangeRing.rotation.x = -Math.PI / 2; this.rangeRing.renderOrder = 9; this.world.add(this.rangeRing);
    this.reachRing = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96), ringMat(0xffffff, 0.2));
    this.reachRing.rotation.x = -Math.PI / 2; this.reachRing.scale.setScalar(T.reach); this.reachRing.renderOrder = 9; this.world.add(this.reachRing);
    this.world.add(this.fxRoot);
    this.particles = []; this.yaw = Math.PI * 1.5 - 0.3; this.curDist = null;
    if (this.onReset) this.onReset();
  },
  inst(geo, mat, n, shadow = true) {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    im.castShadow = shadow; im.receiveShadow = true; im.userData.own = true; im.userData.tiles = new Int32Array(Math.max(1, n));
    if (!n) im.count = 0;
    return im;
  },
  buildResources() {
    const c = this.c, trees = [], bushes = [], ores = {};
    for (let i = 0; i < N; i++) {
      const r = c.res[i]; if (!r) continue;
      if (r === TREE) trees.push(i); else if (r === BERRY) bushes.push(i); else if (!RES[r].custom) (ores[r] = ores[r] || []).push(i);
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), e = new THREE.Euler();
    const reg = (i, mesh, id) => { let l = this.tileInst.get(i); if (!l) this.tileInst.set(i, l = []); l.push([mesh, id]); };
    const pines = trees.filter(i => hash2(i, 1, 3) < 0.68), birches = trees.filter(i => hash2(i, 1, 3) >= 0.68);
    const pTrunk = this.inst(new THREE.CylinderGeometry(0.07, 0.13, 1, 7), this.mat('#4a3526', { roughness: 1 }), pines.length);
    const pCone = this.inst(new THREE.ConeGeometry(0.62, 1.1, 9), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), pines.length * 3);
    const bTrunk = this.inst(new THREE.CylinderGeometry(0.06, 0.1, 1, 7), this.mat('#d8d4c8', { roughness: 0.9 }), birches.length);
    const bCrown = this.inst(new THREE.IcosahedronGeometry(0.6, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), birches.length * 2);
    pines.forEach((i, k) => {
      const x = i % W + 0.5, z = (i / W | 0) + 0.5, h = hash2(i, 2, 3), s = 0.8 + h * 0.6, y0 = this.hAt(x, z);
      const th = 0.6 * s;
      m.makeScale(1, th, 1).setPosition(x, y0 + th / 2, z); pTrunk.setMatrixAt(k, m); pTrunk.userData.tiles[k] = i; reg(i, pTrunk, k);
      for (let L = 0; L < 3; L++) {
        const sc = s * (1 - L * 0.25);
        e.set(0, h * 6 + L, 0); q.setFromEuler(e);
        m.compose(V3(x, y0 + th + 0.45 * s + L * 0.55 * s, z), q, V3(sc, s, sc));
        pCone.setMatrixAt(k * 3 + L, m); pCone.userData.tiles[k * 3 + L] = i; reg(i, pCone, k * 3 + L);
        col.setHSL(0.34 + h * 0.06, 0.42 + h * 0.15, 0.12 + L * 0.02 + hash2(i, L, 5) * 0.035); pCone.setColorAt(k * 3 + L, col);
      }
    });
    birches.forEach((i, k) => {
      const x = i % W + 0.5, z = (i / W | 0) + 0.5, h = hash2(i, 2, 3), s = 0.85 + h * 0.5, y0 = this.hAt(x, z);
      const th = 1.4 * s;
      m.makeScale(1, th, 1).setPosition(x, y0 + th / 2, z); bTrunk.setMatrixAt(k, m); bTrunk.userData.tiles[k] = i; reg(i, bTrunk, k);
      const autumn = hash2(i, 9, 9) < 0.15;
      for (let L = 0; L < 2; L++) {
        e.set(h * 3 + L, h * 7, L); q.setFromEuler(e);
        const sc = s * (L ? 0.7 : 1);
        m.compose(V3(x + (L ? 0.15 : 0), y0 + th + 0.1 + L * 0.45 * s, z + (L ? -0.1 : 0)), q, V3(sc, sc * 0.9, sc));
        bCrown.setMatrixAt(k * 2 + L, m); bCrown.userData.tiles[k * 2 + L] = i; reg(i, bCrown, k * 2 + L);
        if (autumn) col.setHSL(0.09 + h * 0.04, 0.7, 0.36); else col.setHSL(0.22 + h * 0.06, 0.5, 0.24 + hash2(i, L, 6) * 0.05);
        bCrown.setColorAt(k * 2 + L, col);
      }
    });
    const bush = this.inst(new THREE.IcosahedronGeometry(0.34, 1), new THREE.MeshStandardMaterial({ color: 0x2f5a2a, roughness: 0.95, flatShading: true }), bushes.length);
    const berries = this.inst(new THREE.SphereGeometry(0.045, 6, 4), new THREE.MeshStandardMaterial({ color: 0x3a3fa0, roughness: 0.4 }), bushes.length * 7, false);
    bushes.forEach((i, k) => {
      const x = i % W + 0.5, z = (i / W | 0) + 0.5, y0 = this.hAt(x, z);
      m.makeScale(1.15, 0.8, 1.15).setPosition(x, y0 + 0.22, z); bush.setMatrixAt(k, m); bush.userData.tiles[k] = i; reg(i, bush, k);
      const mats = [];
      for (let b = 0; b < 7; b++) {
        const a = b * 0.9 + i, rr_ = 0.3 + (b % 2) * 0.05;
        const bm = new THREE.Matrix4().makeTranslation(x + Math.cos(a) * rr_, y0 + 0.2 + (b % 3) * 0.08, z + Math.sin(a) * rr_);
        mats.push(bm); berries.setMatrixAt(k * 7 + b, c.berryEmpty[i] ? new THREE.Matrix4().makeScale(0, 0, 0) : bm);
      }
      this.berryMats.set(i, [berries, k * 7, mats]);
    });
    this.world.add(pTrunk, pCone, bTrunk, bCrown, bush, berries);
    this.resMeshes = [pCone, bCrown, pTrunk, bTrunk, bush];
    this.treeMeshes = [pCone, bCrown, pTrunk, bTrunk];
    const style = { stone: ['#8a857c', '#9a958a'], coal: ['#26262a', '#1a1a1e'], iron: ['#7a5444', '#8f6250'], copper: ['#6a7a6a', '#3f8f7a'], crystal: ['#77726a', '#86817a'], quartz: ['#d0cce0', '#a8a2bc'] };
    const rockGeo = this.geo('rock', () => { const g = new THREE.DodecahedronGeometry(0.2, 1); const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const s = 0.8 + hash2(k, 3, 7) * 0.35; p.setXYZ(k, p.getX(k) * s, p.getY(k) * s, p.getZ(k) * s); } g.computeVertexNormals(); return g; });
    for (const code in ores) {
      const id = RES[code].id, list = ores[code], per = 3;
      const im = this.inst(rockGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: id === 'coal' ? 0.55 : 0.9, flatShading: true }), list.length * per);
      list.forEach((i, k) => {
        const x = i % W, z = i / W | 0;
        for (let n = 0; n < per; n++) {
          const ox = x + 0.2 + hash2(x, z, 60 + n) * 0.6, oz = z + 0.2 + hash2(x, z, 80 + n) * 0.6, s = 0.7 + hash2(x, z, 100 + n) * 0.9;
          e.set(hash2(x, z, n) * 3, hash2(x, z, n + 9) * 6, 0); q.setFromEuler(e);
          m.compose(V3(ox, this.hAt(ox, oz) + 0.05 * s, oz), q, V3(s, s * 0.65, s));
          im.setMatrixAt(k * per + n, m); im.userData.tiles[k * per + n] = i; reg(i, im, k * per + n);
          col.set(style[id][n % 2]); col.offsetHSL(0, 0, (hash2(x, z, n + 3) - 0.5) * 0.06); im.setColorAt(k * per + n, col);
        }
      });
      this.world.add(im); this.resMeshes.push(im);
      if (id === 'crystal') {
        const gold = this.inst(new THREE.DodecahedronGeometry(0.05, 0), new THREE.MeshStandardMaterial({ color: 0xe0b84a, roughness: 0.25, metalness: 1 }), list.length * 4, false);
        list.forEach((i, k) => {
          const x = i % W, z = i / W | 0;
          for (let n = 0; n < 4; n++) { const ox = x + 0.25 + hash2(x, z, 160 + n) * 0.5, oz = z + 0.25 + hash2(x, z, 180 + n) * 0.5; m.makeTranslation(ox, this.hAt(ox, oz) + 0.12, oz); gold.setMatrixAt(k * 4 + n, m); reg(i, gold, k * 4 + n); }
        });
        gold.computeBoundingSphere(); gold.frustumCulled = false;
        this.world.add(gold);
      }
    }
    for (const im of [pTrunk, pCone, bTrunk, bCrown, bush, berries, ...this.resMeshes]) { im.computeBoundingSphere(); im.frustumCulled = false; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  },
  buildGrass() {
    const c = this.c, tiles = [];
    for (let i = 0; i < N; i++) { const t = c.terrain[i]; if ((t === TER.GRASS || t === TER.MOSS) && !c.res[i] && hash2(i, 5, 5) < 0.75) tiles.push(i); }
    const pos = [];
    for (let b = 0; b < 7; b++) {
      const a = b / 7 * TAU, r = 0.06 + (b % 3) * 0.04, lx = Math.cos(a) * r, lz = Math.sin(a) * r, h = 0.22 + (b % 4) * 0.06, w = 0.025, lean = 0.08;
      pos.push(lx - w, 0, lz, lx + w, 0, lz, lx + Math.cos(a) * lean, h, lz + Math.sin(a) * lean);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
    const n = Math.max(1, Math.min(tiles.length * 2, 30000));
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide }), n);
    im.userData.own = true; im.receiveShadow = true;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), e = new THREE.Euler();
    let k = 0;
    for (const i of tiles) for (let j = 0; j < 2 && k < n; j++, k++) {
      const x = i % W + hash2(i, j, 31), z = (i / W | 0) + hash2(i, j, 32), s = 0.7 + hash2(i, j, 33) * 0.8;
      e.set(0, hash2(i, j, 34) * 6, 0); q.setFromEuler(e);
      m.compose(V3(x, this.hAt(x, z) - 0.02, z), q, V3(s, s, s)); im.setMatrixAt(k, m);
      const meadow = c.terrain[i] === TER.MOSS;
      col.setHSL(meadow ? 0.17 + hash2(i, j, 35) * 0.04 : 0.24 + hash2(i, j, 35) * 0.05, 0.45, 0.24 + hash2(i, j, 36) * 0.1); im.setColorAt(k, col);
      let l = this.grassInst.get(i); if (!l) this.grassInst.set(i, l = []); l.push([k, m.clone()]);
    }
    im.count = k; im.frustumCulled = false;
    this.grass = im; this.world.add(im);
  },
  setGrass(i, show) {
    const l = this.grassInst.get(i); if (!l) return;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const [k, mm] of l) this.grass.setMatrixAt(k, show ? mm : zero);
    this.grass.instanceMatrix.needsUpdate = true;
  },
  buildBoulders() {
    const c = this.c, list = [];
    for (let i = 0; i < N; i++) if (c.terrain[i] === TER.CLIFF && hash2(i, 7, 7) < 0.18) list.push(i);
    const im = new THREE.InstancedMesh(this.geo('rock', () => new THREE.DodecahedronGeometry(0.2, 1)), new THREE.MeshStandardMaterial({ color: 0x86817a, roughness: 0.95, flatShading: true }), Math.max(1, list.length));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    list.forEach((i, k) => {
      const x = i % W + hash2(i, 1, 8), z = (i / W | 0) + hash2(i, 2, 8), s = 2 + hash2(i, 3, 8) * 4;
      e.set(hash2(i, 4, 8) * 3, hash2(i, 5, 8) * 6, 0); q.setFromEuler(e);
      const hy = this.hAt(x, z);
      m.compose(V3(x, hy - 0.1 * s * 0.2, z), q, V3(s, s * 0.6, s)); im.setMatrixAt(k, m);
      // high peaks are snow-capped: the rocks there are dusted white too
      im.setColorAt(k, new THREE.Color(0x86817a).lerp(new THREE.Color(0xe8ecf0), smooth01(4.2, 6.2, hy)).offsetHSL(0, 0, (hash2(i, 6, 8) - 0.5) * 0.08));
    });
    if (im.instanceColor) im.instanceColor.needsUpdate = true; im.material.color.set(0xffffff);
    this.boulders = im;
    im.castShadow = true; im.receiveShadow = true; im.userData.own = true;
    this.world.add(im);
  },
  invalidateTile(i) {
    Draw2D.invalidateTile(i);
    if (this.failed || !this.c || !this.tileInst) return;
    const c = this.c, r = c.res[i], zero = new THREE.Matrix4().makeScale(0, 0, 0);
    if (r === 0) {
      for (const [mesh, id] of this.tileInst.get(i) || []) { mesh.setMatrixAt(id, zero); mesh.instanceMatrix.needsUpdate = true; }
      this.tileInst.delete(i);
    }
    const bm = this.berryMats.get(i);
    if (bm) {
      const [mesh, start, mats] = bm;
      mats.forEach((m, k) => mesh.setMatrixAt(start + k, r === BERRY && !c.berryEmpty[i] ? m : zero));
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (this.onTile) this.onTile(i);
  },

  // ----------------------------------------------------------- buildings ---
  makeBuilding(b) {
    const t = b.t, s = bsize(t), g = new THREE.Group(), P = {};
    const add = m => { g.add(m); return m; };
    const arrow = (x, y) => { const cn = this.cone(0.09, 0.18, '#e8c860', x, y, 0, 4); cn.rotation.z = -Math.PI / 2; add(cn); };
    if (this.makeCustomB && this.makeCustomB(t, g, P, add)) { } else switch (t) {
      case 'belt': {
        add(this.box(0.98, 0.08, 0.98, this.metal('#3a3a3e'), 0, 0.04, 0));
        const top = new THREE.Mesh(this.geo('beltTop', () => new THREE.PlaneGeometry(0.92, 0.8)), this.beltMat());
        top.rotation.x = -Math.PI / 2; top.position.y = 0.085; top.receiveShadow = true; add(top);
        add(this.box(0.98, 0.13, 0.06, this.metal('#c8a020'), 0, 0.065, 0.46)); add(this.box(0.98, 0.13, 0.06, this.metal('#c8a020'), 0, 0.065, -0.46));
        break;
      }
      case 'drill': {
        add(this.box(0.92, 0.35, 0.92, this.metal('#4a4a48'), 0, 0.175, 0));
        add(this.box(0.72, 0.5, 0.72, this.mat('#d8a020', { roughness: 0.6, metalness: 0.3 }), 0, 0.6, 0));
        add(this.box(0.74, 0.06, 0.74, '#2a2a2a', 0, 0.87, 0));
        const bit = new THREE.Group(); bit.position.y = 1.05;
        bit.add(this.cyl(0.08, 0.08, 0.5, this.metal('#9a9aa2'), 0, 0, 0, 8));
        for (let k = 0; k < 3; k++) { const bl = this.box(0.32, 0.05, 0.06, this.metal('#6a6a70'), 0, -0.05 + k * 0.12, 0); bl.rotation.y = k * 1.2; bit.add(bl); }
        add(bit); P.spin = bit;
        arrow(0.5, 0.25);
        break;
      }
      case 'furnace': {
        add(this.box(0.9, 0.8, 0.9, this.mat('#8a5a46', { roughness: 0.95 }), 0, 0.4, 0));
        add(this.box(0.96, 0.08, 0.96, '#6a6460', 0, 0.84, 0));
        P.glow = this.glowMat('#ff7020');
        add(this.box(0.04, 0.3, 0.4, P.glow, 0.46, 0.32, 0));
        add(this.box(0.06, 0.06, 0.5, this.metal('#2a2a2a'), 0.47, 0.5, 0));
        add(this.cyl(0.1, 0.12, 0.7, this.metal('#3a3a3a'), -0.24, 1.15, -0.24, 10));
        break;
      }
      case 'assembler': {
        add(this.box(0.95, 0.55, 0.95, this.metal('#4a5a6a'), 0, 0.275, 0));
        add(this.box(0.85, 0.12, 0.85, this.metal('#6a7a8a'), 0, 0.61, 0));
        const arm = new THREE.Group(); arm.position.y = 0.67;
        arm.add(this.cyl(0.08, 0.1, 0.2, this.mat('#e07020', { roughness: 0.5 }), 0, 0.1, 0, 8));
        arm.add(this.box(0.45, 0.07, 0.07, this.mat('#e07020', { roughness: 0.5 }), 0.18, 0.22, 0));
        add(arm); P.spin = arm;
        arrow(0.5, 0.28);
        P.icon = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true }));
        P.icon.position.y = 1.25; P.icon.scale.setScalar(0.45); P.icon.visible = false; P.icon.layers.set(1); add(P.icon);
        break;
      }
      case 'generator': {
        add(this.box(0.9, 0.5, 0.9, this.metal('#5a3a30'), 0, 0.25, 0));
        const tank = this.cyl(0.26, 0.26, 0.7, this.metal('#7a7a78'), 0, 0.75, 0, 14); tank.rotation.z = Math.PI / 2; add(tank);
        const fw = new THREE.Group(); fw.position.set(0, 0.75, 0.38);
        fw.add(this.mesh(this.geo('tor', () => new THREE.TorusGeometry(0.2, 0.04, 6, 18)), this.metal('#3a3a3a')));
        fw.add(this.box(0.4, 0.03, 0.03, '#3a3a3a', 0, 0, 0)); fw.add(this.box(0.03, 0.4, 0.03, '#3a3a3a', 0, 0, 0));
        add(fw); P.wheel = fw;
        add(this.cyl(0.07, 0.08, 0.6, this.metal('#2a2a2a'), -0.28, 1.2, -0.25, 8));
        P.glow = this.glowMat('#ff6020');
        add(this.box(0.25, 0.08, 0.04, P.glow, 0, 0.2, -0.46));
        break;
      }
      case 'pylon': {
        add(this.cyl(0.07, 0.09, 2.3, this.mat('#5a4430', { roughness: 1 }), 0, 1.15, 0, 7));
        add(this.box(0.85, 0.08, 0.08, this.mat('#5a4430', { roughness: 1 }), 0, 2.1, 0));
        for (const x of [-0.35, 0.35]) add(this.cyl(0.035, 0.035, 0.1, '#c8c0b0', x, 2.19, 0, 6));
        break;
      }
      case 'chest': {
        add(this.box(0.74, 0.46, 0.56, this.mat('#7a5530', { roughness: 0.9 }), 0, 0.23, 0));
        add(this.box(0.76, 0.1, 0.58, this.mat('#5e4024'), 0, 0.5, 0));
        for (const x of [-0.25, 0.25]) add(this.box(0.04, 0.56, 0.6, this.metal('#3a3a3a'), x, 0.28, 0));
        break;
      }
      case 'wall': add(this.box(1, 1.2, 1, this.mat('#8a847a', { roughness: 1, flatShading: true }), 0, 0.6, 0)); add(this.box(1.03, 0.1, 1.03, '#9a948a', 0, 1.22, 0)); break;
      case 'steel_wall': add(this.box(1, 1.6, 1, this.metal('#6a7078'), 0, 0.8, 0)); for (const k of [-0.5, 0, 0.5]) add(this.box(1.02, 0.06, 1.02, this.metal('#4a5058'), 0, 0.8 + k * 1.2, 0)); break;
      case 'turret': {
        add(this.cyl(0.4, 0.46, 0.25, this.metal('#4a4e44'), 0, 0.125, 0, 14));
        add(this.cyl(0.1, 0.12, 0.45, this.metal('#2a2e2a'), 0, 0.45, 0, 8));
        const head = new THREE.Group(); head.position.y = 0.8;
        head.add(this.box(0.42, 0.26, 0.34, this.mat('#5a6648', { roughness: 0.6, metalness: 0.4 }), 0, 0, 0));
        const barrel = this.cyl(0.035, 0.045, 0.7, this.metal('#1e1e20'), 0.45, 0.02, 0, 8); barrel.rotation.z = -Math.PI / 2; head.add(barrel);
        head.add(this.box(0.18, 0.18, 0.12, this.metal('#3a3a30'), -0.05, -0.02, 0.22));
        P.flashM = new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0 });
        head.add(this.mesh(this.geo('fl', () => new THREE.SphereGeometry(0.1, 6, 4)), P.flashM, 0.84, 0.02, 0, false));
        add(head); P.head = head;
        break;
      }
      case 'tesla': {
        add(this.box(0.5, 0.2, 0.5, this.mat('#9a9a9a', { roughness: 1 }), 0, 0.1, 0));
        add(this.cyl(0.05, 0.06, 1.4, this.metal('#7a7a7a'), 0, 0.8, 0, 8));
        for (let k = 0; k < 4; k++) add(this.cyl(0.12, 0.12, 0.05, '#c8c0a8', 0, 0.55 + k * 0.22, 0, 10));
        add(this.box(0.25, 0.25, 0.08, '#e0c020', 0, 0.35, 0.26));
        P.glow = this.glowMat('#9ad0ff');
        add(this.sph(0.09, P.glow, 0, 1.55, 0, 8));
        break;
      }
      case 'lamp': {
        add(this.cyl(0.04, 0.06, 2, this.metal('#5a5a5e'), 0, 1, 0, 6));
        const head = this.box(0.3, 0.16, 0.22, this.metal('#3a3a3e'), 0.08, 2.0, 0); head.rotation.z = -0.5; add(head);
        P.glow = this.glowMat('#fff6d8');
        const lens = this.box(0.02, 0.13, 0.19, P.glow, 0.22, 1.93, 0); lens.rotation.z = -0.5; add(lens);
        break;
      }
      case 'greenhouse': {
        add(this.box(0.95, 0.12, 0.95, '#6a5a48', 0, 0.06, 0));
        P.plants = [];
        for (const [a, c] of [[-0.2, -0.2], [0.2, -0.15], [-0.15, 0.2], [0.2, 0.2]]) { const pl = this.sph(0.1, '#3f7a34', a, 0.22, c, 6); add(pl); P.plants.push(pl); }
        const glass = this.glassMat || (this.glassMat = new THREE.MeshStandardMaterial({ color: 0xddeeff, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false }));
        add(this.box(0.9, 0.55, 0.9, glass, 0, 0.4, 0));
        const roof = this.mesh(this.geo('roof', () => new THREE.CylinderGeometry(0.01, 0.65, 0.3, 4)), glass, 0, 0.82, 0); roof.rotation.y = Math.PI / 4; add(roof);
        for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) add(this.box(0.03, 0.6, 0.03, this.metal('#e0e0e0'), x, 0.4, z));
        arrow(0.52, 0.12);
        break;
      }
      case 'grabber': {
        add(this.cyl(0.2, 0.26, 0.16, this.metal('#3a3a3a'), 0, 0.08, 0, 10));
        const piv = new THREE.Group(); piv.position.y = 0.32;
        piv.add(this.box(0.5, 0.07, 0.09, this.mat('#e0a020', { roughness: 0.5 }), 0.25, 0, 0));
        piv.add(this.box(0.08, 0.16, 0.16, this.metal('#555'), 0.5, -0.05, 0));
        add(this.cyl(0.05, 0.05, 0.22, this.metal('#888'), 0, 0.2, 0, 6));
        add(piv); P.arm = piv;
        break;
      }
      case 'beacon': {
        add(this.box(1.9, 0.2, 1.9, this.mat('#9a968e', { roughness: 1 }), 0, 0.1, 0));
        add(this.box(0.8, 0.7, 0.6, this.metal('#c8c8c0'), -0.45, 0.55, 0.5));
        const steel = this.mat('#b84030', { roughness: 0.6, metalness: 0.4 }), white = this.mat('#e8e8e8', { roughness: 0.6, metalness: 0.4 });
        const Ht = 6.5;
        for (const [x, z] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) {
          const leg = this.cyl(0.03, 0.04, Ht, steel, x * 0.6 + 0.2, Ht / 2 + 0.2, z * 0.6 - 0.2, 5);
          leg.rotation.z = -x * 0.08; leg.rotation.x = z * 0.08; add(leg);
        }
        for (let k = 0; k < 8; k++) {
          const y = 0.6 + k * 0.75, w = 0.55 - k * 0.04;
          for (const [rx, rz, ry] of [[0, -1, 0], [0, 1, 0], [-1, 0, Math.PI / 2], [1, 0, Math.PI / 2]]) {
            const br = this.box(w, 0.03, 0.03, k % 2 ? white : steel, 0.2 + rx * w / 2, y, -0.2 + rz * w / 2); br.rotation.y = ry; add(br);
          }
        }
        const dish = this.mesh(this.geo('dish', () => new THREE.SphereGeometry(0.3, 12, 6, 0, TAU, 0, 1.0)), this.metal('#dcdcdc'), 0.45, 4.2, -0.2); dish.rotation.z = -Math.PI / 2; add(dish);
        P.glow = this.glowMat('#ff2a1a');
        add(this.sph(0.09, P.glow, 0.2, Ht + 0.3, -0.2, 8));
        P.ringM = new THREE.MeshBasicMaterial({ color: 0xff6050, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
        P.ring = new THREE.Mesh(this.geo('sigring', () => new THREE.TorusGeometry(1, 0.02, 4, 40)), P.ringM);
        P.ring.rotation.x = Math.PI / 2; P.ring.position.set(0.2, Ht + 0.3, -0.2); add(P.ring);
        break;
      }
      case 'pod': {
        // base camp: a canvas tent, the stash of crates and a fire that never goes out
        const canvas = this.mat('#b8a47a', { roughness: 0.95, side: THREE.DoubleSide }), canvasD = this.mat('#8e7c58', { roughness: 0.95, side: THREE.DoubleSide });
        const wood = this.mat('#7a5a38', { roughness: 0.95 }), woodD = this.mat('#5a4028', { roughness: 1 }), stone = this.mat('#6e6a66', { roughness: 1, flatShading: true });
        const tent = new THREE.Group(); tent.position.set(-0.3, 0, -0.25); tent.rotation.y = 0.25;
        for (const sg of [1, -1]) { const pnl = this.box(1.35, 0.03, 0.92, sg > 0 ? canvas : canvasD, 0, 0.37, sg * 0.27); pnl.rotation.x = sg * 0.93; tent.add(pnl); }
        const ridge = this.cyl(0.025, 0.025, 1.5, woodD, 0, 0.74, 0, 5); ridge.rotation.z = Math.PI / 2; tent.add(ridge);
        for (const ex of [-0.7, 0.7]) tent.add(this.cyl(0.022, 0.022, 0.76, woodD, ex, 0.38, 0, 5));
        const back = new THREE.Mesh(this.geo('tentEnd', () => { const sh = new THREE.Shape(); sh.moveTo(-0.53, 0); sh.lineTo(0.53, 0); sh.lineTo(0, 0.74); sh.closePath(); return new THREE.ShapeGeometry(sh); }), canvasD);
        back.rotation.y = Math.PI / 2; back.position.x = -0.66; tent.add(back);
        const door = new THREE.Mesh(this.geo('tentDoor', () => { const sh = new THREE.Shape(); sh.moveTo(-0.22, 0); sh.lineTo(0.22, 0); sh.lineTo(0, 0.5); sh.closePath(); return new THREE.ShapeGeometry(sh); }), this.mat('#2a2218', { roughness: 1, side: THREE.DoubleSide }));
        door.rotation.y = Math.PI / 2; door.position.set(0.665, 0.01, 0); tent.add(door);
        add(tent);
        // the stash: crates, a barrel and a tarp
        for (const [cx, cy, cz, sz, r] of [[0.6, 0.17, -0.55, 0.34, 0.2], [0.62, 0.17, -0.15, 0.32, -0.15], [0.62, 0.49, -0.38, 0.3, 0.5]]) { const cr = this.box(sz, sz, sz, wood, cx, cy, cz); cr.rotation.y = r; add(cr); const bd = this.box(sz + 0.02, 0.04, sz + 0.02, woodD, cx, cy, cz); bd.rotation.y = r; add(bd); }
        add(this.cyl(0.14, 0.14, 0.4, this.metal('#4a5a48'), 0.85, 0.2, 0.15, 10));
        // fire ring
        for (let k = 0; k < 9; k++) { const a = k / 9 * TAU, st = this.sph(0.07, stone, 0.35 + Math.cos(a) * 0.26, 0.04, 0.6 + Math.sin(a) * 0.26, 5); st.scale.set(1, 0.7, 1.2); st.rotation.y = a; add(st); }
        for (let k = 0; k < 3; k++) { const l = this.cyl(0.04, 0.045, 0.42, woodD, 0.35, 0.1, 0.6, 6); l.rotation.set(Math.PI / 2 - 0.5, k * TAU / 3, 0); add(l); }
        P.glow = this.glowMat('#ff8030');
        add(this.sph(0.12, P.glow, 0.35, 0.12, 0.6, 8)).scale.set(1.3, 0.8, 1.3);
        // a log bench and a flag pole
        const bench = this.cyl(0.08, 0.08, 0.6, wood, -0.2, 0.08, 0.72, 8); bench.rotation.set(0, 0.3, Math.PI / 2); add(bench);
        add(this.cyl(0.02, 0.025, 1.6, woodD, -0.85, 0.8, 0.7, 5));
        const flag = this.box(0.34, 0.2, 0.01, this.mat('#e07028', { roughness: 0.8, side: THREE.DoubleSide }), -0.68, 1.48, 0.7); flag.rotation.y = 0.2; add(flag);
        const dirt = new THREE.Mesh(this.geo('campDirt', () => new THREE.CircleGeometry(1.25, 20)), new THREE.MeshBasicMaterial({ color: 0x3a2e22, transparent: true, opacity: 0.35, depthWrite: false }));
        dirt.rotation.x = -Math.PI / 2; dirt.position.y = 0.03; add(dirt);
        break;
      }
    }
    if (BD[t].power) {
      P.warn = new THREE.Sprite(this.warnMat || (this.warnMat = new THREE.SpriteMaterial({ map: this.textTex('⚡', '#ff4040'), depthTest: false })));
      P.warn.scale.set(1.2, 0.3, 1); P.warn.position.y = 1.7; P.warn.visible = false; P.warn.renderOrder = 5; P.warn.layers.set(1);
      g.add(P.warn);
    }
    g.userData.bid = b.id;
    return { g, P, t, s };
  },
  beltMat() {
    if (this._beltMat) return this._beltMat;
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
    const g = cv.getContext('2d');
    g.fillStyle = '#1e1e20'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#2c2c30'; for (let k = 0; k < 64; k += 8) g.fillRect(k, 0, 3, 64);
    g.strokeStyle = '#6a6a6e'; g.lineWidth = 4; g.lineCap = 'round';
    for (const ox of [12, 44]) { g.beginPath(); g.moveTo(ox, 20); g.lineTo(ox + 10, 32); g.lineTo(ox, 44); g.stroke(); }
    const t = this.beltTex = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
    return (this._beltMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
  },
  syncBuildings(time) {
    const c = this.c, seen = new Set();
    for (const b of c.buildings.values()) {
      seen.add(b.id);
      let o = this.bMeshes.get(b.id);
      if (!o) {
        o = this.makeBuilding(b); this.bMeshes.set(b.id, o); this.bGroup.add(o.g);
        const s = o.s; o.g.position.set(b.x + s / 2, this.hAt(b.x + s / 2, b.y + s / 2), b.y + s / 2);
        o.cells = bcells(b); for (const ci of o.cells) this.setGrass(ci, false);
      }
      if (BD[b.t].rot) o.g.rotation.y = -b.d * Math.PI / 2;
      const st = b.st || [0, 0, 0], working = st[0] & 1, powered = st[0] & 2, P = o.P;
      if (P.spin && working) P.spin.rotation.y += 0.12;
      if (P.wheel && working) P.wheel.rotation.z += 0.25;
      if (P.glow) {
        let gi = 0;
        if (b.t === 'furnace' || b.t === 'generator') gi = working ? 2.2 + Math.sin(time * 14 + b.id) * 0.4 : 0;
        else if (b.t === 'tesla') gi = powered ? 1.5 + Math.sin(time * 9) * 0.6 : 0;
        else if (b.t === 'lamp') gi = powered ? 4 : 0;
        else if (b.t === 'beacon') gi = (st[0] & 4) ? (Math.sin(time * 8) > 0 ? 5 : 0.3) : (Math.sin(time * 2) > 0.6 ? 3 : 0.2);
        else if (b.t === 'pod') gi = 1.2 + Math.sin(time * 5) * 0.6;
        P.glow.emissiveIntensity = gi;
      }
      if (P.ring) { const k = (time * 0.6) % 1; P.ring.scale.setScalar(0.3 + k * 6); P.ringM.opacity = (st[0] & 4) ? (1 - k) * 0.5 : 0; }
      if (P.head) { P.head.rotation.y = -st[2] / 100; P.flashM.opacity = working && Math.random() < 0.6 ? 1 : 0; }
      if (P.arm) P.arm.rotation.y = lerp(Math.PI, 0, st[1] / 100);
      if (P.plants) for (const pl of P.plants) pl.scale.setScalar(0.5 + st[1] / 100 * 1.2);
      if (P.icon) {
        const k = b.r ? Object.keys(RECIPES[b.r].out)[0] : null;
        if (k !== P.iconK) { P.iconK = k; P.icon.visible = !!k; if (k) { P.icon.material.map = this.iconTex(k); P.icon.material.needsUpdate = true; } }
      }
      if (P.warn) P.warn.visible = !powered && Math.floor(time * 2) % 2 === 0;
      const max = BD[b.t].hp;
      if (b.hp < max && b.t !== 'pod') this.bar(o, b.hp / max, bsize(b.t) * 0.9, (b.t === 'pod' ? 1.6 : b.t === 'beacon' ? 1.4 : 1.8), '#f0a030');
      else if (o.bar) o.bar.visible = false;
      o.g.scale.y = b.hitT && performance.now() - b.hitT < 100 ? 0.93 : 1;
    }
    for (const [id, o] of this.bMeshes) if (!seen.has(id)) {
      this.bGroup.remove(o.g); this.bMeshes.delete(id);
      for (const ci of o.cells || []) if (!c.bgrid[ci]) this.setGrass(ci, true);
    }
    if (this.beltTex) this.beltTex.offset.x = -(time * T.beltSpeed) % 1 * 0.5;
  },
  bar(o, f, w, y, color) {
    if (!o.bar) {
      const g = new THREE.Group();
      const bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x000000, opacity: 0.6, transparent: true, depthTest: false }));
      const fg = new THREE.Sprite(new THREE.SpriteMaterial({ color, depthTest: false }));
      bg.renderOrder = 6; fg.renderOrder = 7; bg.layers.set(1); fg.layers.set(1);
      g.add(bg, fg); o.bar = g; o.barBg = bg; o.barFg = fg; o.g.add(g);
    }
    o.bar.visible = true; o.bar.position.y = y;
    f = clamp(f, 0.02, 1);
    o.barBg.scale.set(w + 0.04, 0.09, 1);
    o.barFg.center.set(1 / (2 * f), 0.5); o.barFg.scale.set(w * f, 0.06, 1);
  },

  // ------------------------------------------------------- characters -----
  quadruped(o) {
    const g = new THREE.Group(), P = { legs: [] };
    const body = this.mat(o.col, { roughness: 1 }), dark = this.mat(o.col2 || o.col, { roughness: 1 });
    const legY = o.leg, by = legY + o.r * 0.9, nk = o.neck || 0.08;
    const torso = this.mesh(this.geo(`cap${o.r},${o.len}`, () => new THREE.CapsuleGeometry(o.r, o.len, 4, 10)), body, 0, by, 0);
    torso.rotation.z = Math.PI / 2; torso.scale.set(1, 1, o.wide || 1); g.add(torso);
    const neck = new THREE.Group(); neck.position.set(o.len / 2 + o.r * 0.5, by + o.r * 0.3, 0); g.add(neck);
    const head = this.sph(o.head, body, o.head * 0.6, nk, 0, 10); head.scale.set(1.15, 0.9, 0.85); neck.add(head);
    neck.add(this.box(o.head * 1.1, o.head * 0.6, o.head * 0.7, dark, o.head * 1.5, nk - o.head * 0.25, 0));
    if (o.ears) for (const sd of [-1, 1]) neck.add(this.cone(o.head * 0.3, o.head * (o.ears === 'round' ? 0.4 : 0.8), body, o.head * 0.3, nk + o.head * 0.8, sd * o.head * 0.5, 5));
    if (o.antlers) for (const sd of [-1, 1]) {
      const a = this.cyl(0.015, 0.02, 0.4, '#d8c8a8', o.head * 0.2, nk + o.head + 0.15, sd * 0.1, 4); a.rotation.x = sd * 0.5; neck.add(a);
      const a2 = this.cyl(0.012, 0.015, 0.2, '#d8c8a8', o.head * 0.4, nk + o.head + 0.3, sd * 0.2, 4); a2.rotation.z = -0.8; neck.add(a2);
    }
    if (o.eyes) { const em = new THREE.MeshBasicMaterial({ color: o.eyes }); for (const sd of [-1, 1]) neck.add(this.sph(0.018, em, o.head * 1.15, nk + o.head * 0.2, sd * o.head * 0.4, 5)); P.eyes = em; P.eyeCol = new THREE.Color(o.eyes); }
    if (o.tusks) for (const sd of [-1, 1]) { const t = this.cone(0.025, 0.14, '#f0e8d0', o.head * 1.9, nk - o.head * 0.35, sd * o.head * 0.35, 5); t.rotation.z = -0.6; neck.add(t); }
    if (o.palm) for (const sd of [-1, 1]) {
      const st = this.cyl(0.03, 0.03, 0.25, '#c8b088', o.head * 0.3, nk + o.head + 0.05, sd * 0.15, 5); st.rotation.x = sd * 1.0; neck.add(st);
      const pl = this.box(0.28, 0.04, 0.42, '#c8b088', o.head * 0.25, nk + o.head + 0.18, sd * 0.38); pl.rotation.x = sd * 0.35; neck.add(pl);
      for (let k = 0; k < 4; k++) neck.add(this.cone(0.02, 0.12, '#c8b088', o.head * 0.25 - 0.1 + k * 0.07, nk + o.head + 0.26, sd * (0.55 + (k % 2) * 0.03), 4));
    }
    if (o.hump) g.add(this.sph(o.r * 0.6, body, o.len * 0.3, by + o.r * 0.75, 0, 8));
    if (o.bristle) g.add(this.box(o.len * 0.9, 0.06, 0.06, dark, 0, by + o.r * 0.98, 0));
    if (o.tail) { const tl = this.cyl(o.tailR || 0.04, 0.015, o.tail, o.tailCol ? this.mat(o.tailCol) : body, -o.len / 2 - o.r - o.tail * 0.3, by, 0, 5); tl.rotation.z = o.tailUp ? -0.6 : 1.1; g.add(tl); }
    for (const [lx, lz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const piv = new THREE.Group(); piv.position.set(lx * o.len * 0.42, legY + 0.02, lz * o.r * 0.6 * (o.wide || 1));
      piv.add(this.box(o.legW, legY + 0.02, o.legW, lx > 0 ? body : dark, 0, -(legY + 0.02) / 2, 0));
      piv.userData.ph = (lx * lz > 0) ? 0 : Math.PI; g.add(piv); P.legs.push(piv);
    }
    P.neck = neck;
    return { g, P };
  },
  human(o) {
    // a jointed low-poly survivor; faces +x. Pivots: legL/legR (hip) → shinL/shinR (knee),
    // armL/armR (shoulder) → foreL/foreR (elbow) → hand. Proportions match the old box figure,
    // so tools, class gear and skill marks keep their places.
    const g = new THREE.Group(), P = {};
    const shirt = o.shirt instanceof THREE.Material ? o.shirt : this.mat(o.shirt, { roughness: 0.9 });
    const pants = this.mat(o.pants || '#2e3440', { roughness: 0.95 }), skin = this.mat(o.skin || '#d2a27e', { roughness: 0.75 });
    const boot = this.mat(o.boot || '#3a2a1c', { roughness: 0.85 }), sole = this.mat('#1c1612', { roughness: 1 });
    const dark = this.mat('#202226', { roughness: 0.7 }), hairM = this.mat(o.hair || '#4a3020', { roughness: 1 });
    const seg = (r0, r1, h, m, y, n = 7) => this.cyl(r0, r1, h, m, 0, y, 0, n);
    // legs: thigh, knee pivot, shin, boot
    for (const sd of [-1, 1]) {
      const piv = new THREE.Group(); piv.position.set(0, 0.64, sd * 0.095);
      piv.add(seg(0.075, 0.062, 0.32, pants, -0.15));
      const knee = new THREE.Group(); knee.position.set(0, -0.3, 0); piv.add(knee);
      knee.add(seg(0.06, 0.05, 0.28, pants, -0.13));
      knee.add(this.box(0.17, 0.09, 0.115, boot, 0.03, -0.29, 0));
      knee.add(this.box(0.19, 0.025, 0.125, sole, 0.035, -0.335, 0));
      knee.add(seg(0.058, 0.06, 0.08, boot, -0.24));
      g.add(piv); P[sd < 0 ? 'legL' : 'legR'] = piv; P[sd < 0 ? 'shinL' : 'shinR'] = knee;
    }
    // hips and belt
    g.add(this.box(0.2, 0.12, 0.3, pants, 0, 0.66, 0));
    g.add(this.box(0.215, 0.04, 0.315, this.mat('#3a2a1a', { roughness: 0.7 }), 0, 0.71, 0));
    g.add(this.box(0.02, 0.04, 0.05, this.metal('#b0a070'), 0.11, 0.71, 0));
    // torso: tapered jacket with a collar, zip and pockets
    const tg = this.geo('torso', () => { const t = new THREE.CylinderGeometry(0.2, 0.16, 0.46, 6, 1); t.scale(0.68, 1, 1); t.rotateY(Math.PI / 6); return t; });
    P.torso = this.mesh(tg, shirt, 0, 0.93, 0); g.add(P.torso);
    g.add(this.box(0.01, 0.4, 0.018, dark, 0.118, 0.92, 0));                     // zip
    for (const sd of [-1, 1]) g.add(this.box(0.012, 0.08, 0.09, shirt, 0.118, 0.84, sd * 0.08)); // pockets
    const collar = seg(0.09, 0.115, 0.07, shirt, 1.17, 8); g.add(collar);
    // neck and head: face, nose, eyes, ears, hair
    g.add(seg(0.045, 0.05, 0.08, skin, 1.2));
    const head = new THREE.Group(); head.position.set(0.005, 1.33, 0); g.add(head); P.head = head;
    const skull = this.mesh(this.geo('skull', () => { const h = new THREE.SphereGeometry(0.115, 12, 10); h.scale(1, 1.08, 0.92); return h; }), skin, 0, 0, 0); head.add(skull);
    head.add(this.box(0.04, 0.035, 0.03, skin, 0.112, -0.015, 0));                  // nose
    for (const sd of [-1, 1]) {
      head.add(this.sph(0.014, dark, 0.098, 0.022, sd * 0.042, 6));               // eyes
      head.add(this.box(0.012, 0.008, 0.04, hairM, 0.1, 0.05, sd * 0.042));        // brows
      head.add(this.sph(0.025, skin, -0.005, -0.005, sd * 0.105, 6));             // ears
    }
    const hair = this.mesh(this.geo('hair', () => new THREE.SphereGeometry(0.122, 12, 8, 0, TAU, 0, 1.75)), hairM, -0.012, 0.012, 0); hair.rotation.z = 0.35; head.add(hair);
    if (o.beard) head.add(this.mesh(this.geo('beard', () => { const b = new THREE.SphereGeometry(0.1, 10, 6, -1.2, 2.4, 1.6, 1.3); return b; }), hairM, 0.02, -0.02, 0));
    if (o.hat) {
      const hm = o.hat instanceof THREE.Material ? o.hat : this.mat(o.hat, { roughness: 0.95 });
      const hat = new THREE.Group();
      hat.add(this.mesh(this.geo('beanie', () => new THREE.SphereGeometry(0.128, 12, 8, 0, TAU, 0, 1.45)), hm, 0, 0.025, 0));
      hat.add(seg(0.128, 0.13, 0.045, hm, 0.01, 12));
      hat.add(this.sph(0.035, hm, -0.01, 0.15, 0, 6));
      hat.position.set(-0.008, 0.02, 0); hat.rotation.z = 0.15; head.add(hat); P.hat = hat;
    }
    // backpack with a rolled sleeping mat
    if (o.pack) {
      const pm = this.mat(o.pack, { roughness: 1 });
      g.add(this.box(0.16, 0.38, 0.28, pm, -0.19, 0.95, 0));
      g.add(this.box(0.06, 0.16, 0.22, pm, -0.28, 0.88, 0));
      const roll = this.cyl(0.06, 0.06, 0.34, this.mat('#4a6a4a', { roughness: 1 }), -0.2, 1.19, 0, 8); roll.rotation.x = Math.PI / 2; g.add(roll);
      for (const sd of [-1, 1]) g.add(this.box(0.24, 0.03, 0.03, dark, -0.04, 1.07, sd * 0.1));   // straps
    }
    // arms: shoulder, elbow, glove
    for (const sd of [-1, 1]) {
      const piv = new THREE.Group(); piv.position.set(0, 1.12, sd * 0.235);
      piv.add(this.sph(0.065, shirt, 0, 0, 0, 8));
      piv.add(seg(0.058, 0.05, 0.26, shirt, -0.12));
      const elbow = new THREE.Group(); elbow.position.set(0, -0.25, 0); piv.add(elbow);
      elbow.add(seg(0.05, 0.042, 0.22, shirt, -0.1));
      elbow.add(seg(0.044, 0.044, 0.03, dark, -0.21));                              // cuff
      elbow.add(this.box(0.07, 0.075, 0.06, o.glove ? this.mat(o.glove) : skin, 0, -0.26, 0));
      g.add(piv); P[sd < 0 ? 'armL' : 'armR'] = piv; P[sd < 0 ? 'foreL' : 'foreR'] = elbow;
    }
    P.hand = new THREE.Group(); P.hand.position.set(0, -0.26, 0); P.foreR.add(P.hand);
    g.traverse(m => { if (m.isMesh) m.castShadow = true; });
    return { g, P };
  },
  axeModel() {
    const g = new THREE.Group();
    g.add(this.box(0.05, 0.05, 0.55, this.mat('#7a5534'), 0, 0, 0.18));
    g.add(this.box(0.04, 0.16, 0.12, this.metal('#9aa0a6'), 0, 0.04, 0.44));
    return g;
  },
  rifleModel() {
    const g = new THREE.Group();
    g.add(this.box(0.06, 0.09, 0.32, this.mat('#6b4a2a'), 0, 0, -0.05));
    g.add(this.box(0.04, 0.05, 0.55, this.metal('#1e1e20'), 0, 0.03, 0.35));
    const sc = this.cyl(0.025, 0.025, 0.18, this.metal('#2a2a2e'), 0, 0.1, 0.25, 6); sc.rotation.x = Math.PI / 2; g.add(sc);
    return g;
  },
  makeEnemy(type) {
    let r;
    switch (type) {
      case 'crawler': r = this.quadruped({ col: '#6e6a64', col2: '#4e4a46', r: 0.15, len: 0.42, leg: 0.3, legW: 0.06, head: 0.11, ears: 'pointy', tail: 0.3, tailR: 0.05, eyes: 0xd8e070 }); break;
      case 'brute': r = this.quadruped({ col: '#4a3322', col2: '#3a2618', r: 0.3, len: 0.55, leg: 0.32, legW: 0.13, head: 0.18, ears: 'round', tail: 0.06, wide: 1.1, eyes: 0x806040 }); break;
      case 'stalker': r = this.quadruped({ col: '#b08a5a', col2: '#9a7448', r: 0.14, len: 0.55, leg: 0.3, legW: 0.06, head: 0.1, ears: 'round', tail: 0.55, tailR: 0.035, tailUp: true, eyes: 0xc0e060 }); break;
      case 'hare': r = this.quadruped({ col: '#a89880', col2: '#8a7a64', r: 0.08, len: 0.12, leg: 0.08, legW: 0.035, head: 0.065, ears: 'pointy', tail: 0.05, tailR: 0.04, tailCol: '#f4f0e8', tailUp: true }); r.P.neck.children.filter(m => m.geometry && m.geometry.type === 'ConeGeometry').forEach(m => m.scale.set(0.8, 2.6, 0.8)); break;
      case 'boar': r = this.quadruped({ col: '#4a3a30', col2: '#2e241e', r: 0.2, len: 0.38, leg: 0.2, legW: 0.07, head: 0.14, ears: 'pointy', tail: 0.12, tailR: 0.02, tusks: true, bristle: true, wide: 1.05, eyes: 0x401010 }); break;
      case 'moose': r = this.quadruped({ col: '#3e2c1e', col2: '#2a1d14', r: 0.32, len: 0.7, leg: 0.72, legW: 0.08, head: 0.17, neck: 0.18, ears: 'pointy', tail: 0.06, palm: true, hump: true }); break;
      case 'grazer': r = this.quadruped({ col: '#8a6440', col2: '#6a4a30', r: 0.15, len: 0.45, leg: 0.48, legW: 0.045, head: 0.1, neck: 0.2, ears: 'pointy', tail: 0.1, tailCol: '#f0ece0', tailUp: true, antlers: Math.random() < 0.5 }); break;
      default: {
        r = this.human({ shirt: '#3a3a30', pants: '#2a2a26', hat: '#2a2a2a', skin: '#c09070', beard: true, hair: '#2a2018', glove: '#222' });
        const xb = new THREE.Group();
        xb.add(this.box(0.05, 0.06, 0.5, this.mat('#5a4028'), 0, 0, 0.2));
        const bow = this.box(0.03, 0.03, 0.45, this.metal('#2a2a2a'), 0, 0.04, 0.42); bow.rotation.y = Math.PI / 2; xb.add(bow);
        xb.rotation.x = Math.PI / 2; r.P.hand.add(xb); r.P.armR.rotation.z = 1.3; r.P.armL.rotation.z = 1.1;
        break;
      }
    }
    r.g.traverse(m => { if (m.isMesh) m.castShadow = true; });
    return r;
  },
  makePlayer(p) {
    const jacket = new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.85 });
    const hairs = ['#2a1c14', '#4a3020', '#7a5030', '#a07848', '#c8a060', '#1a1a1c', '#8a3a20'], skins = ['#e8bc98', '#d2a27e', '#b07a52', '#8a5a3a', '#f0c8a8'];
    const hh = [...(p.name || '')].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
    const r = this.human({ shirt: jacket, hat: jacket, pants: '#3a3f4a', pack: '#5a5240', hair: hairs[hh % hairs.length], skin: skins[(hh >> 3) % skins.length], glove: '#4a3a2a', beard: (hh >> 6) % 3 === 0 });
    r.P.tool0 = this.axeModel(); r.P.tool1 = this.rifleModel();
    r.P.tool0.rotation.x = Math.PI / 2; r.P.tool1.rotation.x = Math.PI / 2;
    r.P.hand.add(r.P.tool0, r.P.tool1);
    if (p.id !== this.c.me) {
      r.P.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.textTex(p.name, p.color), depthTest: false, transparent: true }));
      r.P.tag.scale.set(1.6, 0.4, 1); r.P.tag.position.y = 1.9; r.P.tag.renderOrder = 8; r.P.tag.layers.set(1); r.g.add(r.P.tag);
    }
    if (this.decorate) this.decorate(r, p);
    r.g.traverse(m => { if (m.isMesh) m.castShadow = true; });
    return { g: r.g, P: r.P, name: p.name, color: p.color, cls: p.cls };
  },
  makeViewModel() {
    const g = new THREE.Group(); g.position.set(0.3, -0.32, -0.5);
    const m0 = this.axeModel(), m1 = this.rifleModel();
    m0.rotation.set(-0.3, Math.PI, 0); m0.position.set(0, -0.05, 0.1);
    m1.rotation.set(0, Math.PI, 0); m1.position.set(-0.05, 0, 0.1); m1.scale.setScalar(1.2);
    g.add(m0, m1, this.box(0.1, 0.1, 0.14, this.mat('#d2a27e'), 0, -0.04, 0.05)); g.userData = { m0, m1 };
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.renderOrder = 10; } });
    return g;
  },
  syncCreatures(time, dt) {
    const c = this.c, now = performance.now(), L = this.daylight();
    const seen = new Set();
    for (const e of c.enemies.values()) {
      seen.add(e.id);
      let o = this.eMeshes.get(e.id);
      if (!o) { o = this.makeEnemy(e.type); if (e.fl & 64 && this.eliteDress) this.eliteDress(o, e); o.g.userData.eid = e.id; this.eMeshes.set(e.id, o); this.eGroup.add(o.g); }
      const moving = Math.hypot(e.x - (o.px ?? e.x), e.y - (o.py ?? e.y)) > 0.001;
      o.px = e.x; o.py = e.y;
      o.g.position.set(e.x, this.hAt(e.x, e.y) - (e.burrow ? 0.6 : 0), e.y);
      o.g.rotation.y = -e.a;
      const t = time * EN[e.type].speed * 4.5 + e.seed;
      if (o.P.legs) for (const l of o.P.legs) l.rotation.z = moving ? Math.sin(t + l.userData.ph) * 0.6 : 0;
      if (o.P.legL) { const sw = moving ? Math.sin(time * 9 + e.seed) * 0.6 : 0; o.P.legL.rotation.z = sw; o.P.legR.rotation.z = -sw; }
      if (o.P.neck) o.P.neck.rotation.z = e.type === 'grazer' && !moving ? -0.6 + Math.sin(time + e.seed) * 0.1 : 0;
      if (e.bite && now - e.bite < 200) { o.g.position.x += Math.cos(e.a) * 0.18; o.g.position.z += Math.sin(e.a) * 0.18; }
      if (o.P.eyes) o.P.eyes.color.copy(o.P.eyeCol).multiplyScalar(clamp(1.2 - L * 1.5, 0.1, 1.2));
      if ((e.hp < 100 || e.fl & 64) && !e.burrow) this.bar(o, e.hp / 100, e.fl & 64 ? 1.2 : 0.6, (EN[e.type].r * 2 + 0.75) * (e.fl & 64 ? 1.5 : 1) + (e.fl & 64 ? 0.4 : 0), e.fl & 64 ? '#ffc030' : EN[e.type].hostile ? '#ff4050' : '#e0a040'); else if (o.bar) o.bar.visible = false;
    }
    for (const [id, o] of this.eMeshes) if (!seen.has(id)) { this.eGroup.remove(o.g); this.eMeshes.delete(id); }
    const seenP = new Set();
    for (const p of c.players.values()) {
      seenP.add(p.id);
      let o = this.pMeshes.get(p.id);
      if (o && (o.name !== p.name || o.color !== p.color || o.cls !== p.cls)) { this.pGroup.remove(o.g); o = null; }
      if (!o) { o = this.makePlayer(p); this.pMeshes.set(p.id, o); this.pGroup.add(o.g); }
      const me = p.id === c.me;
      o.g.visible = !p.dead && !(me && this.view === 'first');
      const moving = Math.hypot(p.x - (o.px ?? p.x), p.y - (o.py ?? p.y)) > 0.002;
      o.walk = (o.walk || 0) + (moving ? dt * 11 : 0);
      o.px = p.x; o.py = p.y;
      o.g.position.set(p.x, this.hAt(p.x, p.y), p.y);
      o.g.rotation.y = -(me ? c.aim : p.a);
      const sw = moving ? Math.sin(o.walk) * 0.6 : 0;
      o.P.legL.rotation.z = sw; o.P.legR.rotation.z = -sw; o.P.armL.rotation.z = -sw * 0.7;
      const tool = me ? c.tool : p.tool;
      o.P.tool0.visible = tool !== 1; o.P.tool1.visible = tool === 1;
      const swg = me ? c.swingT : p.swing, st = swg ? (now - swg) / 250 : 2;
      o.P.armR.rotation.z = tool === 1 ? 1.35 : st < 1 ? 1.6 - Math.sin(st * Math.PI) * 2.2 + st * 0.6 : (moving ? sw * 0.7 : 0.25);
      if (tool === 1) o.P.armL.rotation.z = 1.1;
      if (this.onPlayer) this.onPlayer(p, o, time, now);
    }
    for (const [id, o] of this.pMeshes) if (!seenP.has(id)) { this.pGroup.remove(o.g); this.pMeshes.delete(id); }
    const vm = this.viewModel;
    vm.visible = this.view === 'first' && !c.dead;
    vm.userData.m0.visible = c.tool !== 1; vm.userData.m1.visible = c.tool === 1;
    const st = c.swingT ? (now - c.swingT) / 280 : 2;
    vm.rotation.x = st < 1 ? -Math.sin(st * Math.PI) * 1.1 : 0;
    vm.rotation.z = st < 1 ? Math.sin(st * Math.PI) * 0.4 : 0;
    vm.position.y = -0.32 + (c.walkT ? Math.sin(c.walkT * 10) * 0.012 : 0);
  },
  syncItems() {
    const c = this.c, im = this.itemMesh, m = new THREE.Matrix4();
    let n = 0;
    for (const it of c.items.values()) {
      if (n >= 3000) break;
      m.makeTranslation(it.x, this.hAt(it.x, it.y) + 0.2, it.y);
      im.setMatrixAt(n, m); im.setColorAt(n, this.itemColors[it.item]);
      n++;
    }
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  },
  syncWires() {
    const pg = this.c.powerGraph();
    if (pg === this.lastPG) return;
    this.lastPG = pg;
    const pts = [];
    const byPos = new Map(pg.nodes.map(n => [bcenter(n).join(','), n]));
    const top = (n, x, z) => this.hAt(x, z) + (n && n.t === 'pylon' ? 2.18 : 1.25);
    for (const [ax, ay, bx, by] of pg.links) {
      const ha = top(byPos.get(ax + ',' + ay), ax, ay), hb = top(byPos.get(bx + ',' + by), bx, by);
      for (let k = 0; k < 10; k++) {
        const f0 = k / 10, f1 = (k + 1) / 10;
        const y0 = lerp(ha, hb, f0) - Math.sin(f0 * Math.PI) * 0.4, y1 = lerp(ha, hb, f1) - Math.sin(f1 * Math.PI) * 0.4;
        pts.push(lerp(ax, bx, f0), y0, lerp(ay, by, f0), lerp(ax, bx, f1), y1, lerp(ay, by, f1));
      }
    }
    this.wires.geometry.dispose();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.wires.geometry = g;
  },

  // -------------------------------------------------------------- effects --
  initFx() {
    this.fxRoot = new THREE.Group();
    const mkPts = (size, opacity, blending) => {
      const cap = 3000, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cap * 3), 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ size, vertexColors: true, transparent: true, opacity, depthWrite: false, map: this.dotTex(), blending: blending || THREE.NormalBlending }));
      p.frustumCulled = false; this.fxRoot.add(p); return p;
    };
    this.pts = mkPts(0.1, 1);
    this.smoke = mkPts(0.8, 0.35);
    this.glow = mkPts(0.17, 0.85, THREE.AdditiveBlending);
    this.lines = [];
    for (let i = 0; i < 80; i++) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 3), 3));
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true }));
      l.visible = false; l.frustumCulled = false; l.userData.life = 0; this.fxRoot.add(l); this.lines.push(l);
    }
    this.projPool = [];
    const pm = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.8 });
    for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 4), pm); m.visible = false; this.fxRoot.add(m); this.projPool.push(m); }
    this.stains = [];
    for (let i = 0; i < 30; i++) {
      const m = new THREE.Mesh(this.geo('stain', () => new THREE.CircleGeometry(0.35, 12)), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.userData.life = 0; this.fxRoot.add(m); this.stains.push(m);
    }
    this.stainI = 0;
  },
  addP(p) { if (this.particles && this.particles.length < 2800) this.particles.push(Object.assign({ vx: 0, vy: 0, vz: 0, g: 0, life: 1, col: new THREE.Color('#fff') }, p)); },
  burst(x, y, z, n, col, speed, up, g, life, kind) {
    const C = new THREE.Color(col), base = this.hAt(x, z);
    for (let k = 0; k < n; k++) this.addP({ x, y: y + base, z, vx: (Math.random() - 0.5) * speed, vy: Math.random() * up, vz: (Math.random() - 0.5) * speed, g, life: life * (0.6 + Math.random() * 0.6), col: C, smoke: kind === true || kind === 'smoke', glow: kind === 'glow' });
  },
  chips(x, y, color) { this.burst(x, 0.4, y, 4, color, 3, 3, 9, 0.45); },
  leaves(x, y) { this.burst(x, 1.4, y, 12, '#3a6a2a', 3, 2, 2, 1.2); this.burst(x, 1.0, y, 8, '#7a5534', 3, 2, 6, 0.8); },
  puff(x, y, color) { this.burst(x, 0.3, y, 8, color === '#cdb' ? '#a89a80' : color, 1.5, 1, -0.5, 0.8, true); },
  blood(x, y) { this.burst(x, 0.9, y, 6, '#9a1a1a', 3, 2, 8, 0.5); },
  gore(x, y, type) {
    if (type && type.startsWith('pet_')) return;
    this.burst(x, 0.4, y, 16, '#7a1414', 4, 3, 10, 0.7);
    const s = this.stains[this.stainI++ % this.stains.length];
    s.position.set(x, this.hAt(x, y) + 0.03, y); s.material.color.set('#4a0a0a'); s.userData.life = 10; s.scale.setScalar(type === 'brute' ? 1.8 : 1);
  },
  splat(x, y) { this.burst(x, 0.5, y, 6, '#8a7a60', 2, 1.5, 8, 0.4); },
  explode(x, y) { this.burst(x, 0.6, y, 30, '#ffb040', 7, 5, 9, 0.9); this.burst(x, 0.6, y, 14, '#555555', 2, 2, -1, 1.8, true); this.shake(0.3); },
  pickup(x, y, item) { if (typeof UI !== 'undefined') UI.pickup('+1 ' + IT[item].n); },
  muzzle(x, y, a) { this.burst(x + Math.cos(a) * 0.7, 1.15, y + Math.sin(a) * 0.7, 3, '#ffe0a0', 1, 0.5, 0, 0.07); this.flashT = 0.05; this.flashAt = [x, y]; },
  line(pts, color, life) {
    const l = this.lines.find(l => !l.visible); if (!l) return;
    const a = l.geometry.attributes.position;
    for (let k = 0; k < 8; k++) { const p = pts[Math.min(k, pts.length - 1)]; a.setXYZ(k, p[0], p[1], p[2]); }
    a.needsUpdate = true; l.geometry.setDrawRange(0, Math.min(8, pts.length));
    l.material.color.set(color); l.material.opacity = 1; l.visible = true; l.userData.life = life; l.userData.max = life;
  },
  tracer(x1, y1, x2, y2, kind) {
    this.line([[x1, this.hAt(x1, y1) + (kind ? 0.82 : 1.15), y1], [x2, this.hAt(x2, y2) + 0.4, y2]], '#fff0c0', 0.05);
    this.flashT = 0.06; this.flashAt = [x1, y1];
  },
  zap(x, y, pts) {
    const h = this.hAt(x, y);
    for (let i = 0; i < pts.length; i += 2) {
      const ex = pts[i] / 100, ey = pts[i + 1] / 100, eh = this.hAt(ex, ey), l = [];
      for (let k = 0; k <= 7; k++) { const f = k / 7, j = k > 0 && k < 7 ? 0.3 : 0; l.push([lerp(x, ex, f) + (Math.random() - 0.5) * j, lerp(h + 1.55, eh + 0.4, f) + (Math.random() - 0.5) * j, lerp(y, ey, f) + (Math.random() - 0.5) * j]); }
      this.line(l, '#c0e4ff', 0.15);
    }
    this.flashT = 0.12; this.flashAt = [x, y];
  },
  shake(v) { this.shakeT = Math.max(this.shakeT, v); },
  updateFx(dt) {
    const keep = [], P = this.pts.geometry.attributes, S = this.smoke.geometry.attributes, G = this.glow.geometry.attributes;
    let np = 0, ns = 0, ng = 0;
    for (const p of this.particles) {
      p.life -= dt; if (p.life <= 0) continue;
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.orbit) { const a = Math.atan2(p.z - p.oz, p.x - p.ox) + p.orbit * dt, r = Math.hypot(p.x - p.ox, p.z - p.oz) * (1 - (p.pull || 0) * dt); p.x = p.ox + Math.cos(a) * r; p.z = p.oz + Math.sin(a) * r; }
      if (!p.float) { const gy = this.hAt(p.x, p.z) + 0.03; if (p.y < gy) { p.y = gy; p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; } }
      keep.push(p);
      if (p.smoke) { if (ns < 3000) { S.position.setXYZ(ns, p.x, p.y, p.z); S.color.setXYZ(ns, p.col.r, p.col.g, p.col.b); ns++; } }
      else if (p.glow) { if (ng < 3000) { const f = Math.min(1, p.life * 2); G.position.setXYZ(ng, p.x, p.y, p.z); G.color.setXYZ(ng, p.col.r * f, p.col.g * f, p.col.b * f); ng++; } }
      else if (np < 3000) { P.position.setXYZ(np, p.x, p.y, p.z); P.color.setXYZ(np, p.col.r, p.col.g, p.col.b); np++; }
    }
    this.particles = keep;
    this.pts.geometry.setDrawRange(0, np); P.position.needsUpdate = P.color.needsUpdate = true;
    this.smoke.geometry.setDrawRange(0, ns); S.position.needsUpdate = S.color.needsUpdate = true;
    this.glow.geometry.setDrawRange(0, ng); G.position.needsUpdate = G.color.needsUpdate = true;
    for (const l of this.lines) if (l.visible) { l.userData.life -= dt; l.material.opacity = l.userData.life / l.userData.max; if (l.userData.life <= 0) l.visible = false; }
    for (const s of this.stains) if (s.userData.life > 0) { s.userData.life -= dt; s.material.opacity = Math.min(1, s.userData.life / 3) * 0.6; }
    const pr = this.c.proj;
    this.projPool.forEach((m, k) => {
      if (k < pr.length) {
        const x = pr[k][0] / 100, z = pr[k][1] / 100;
        m.visible = true; m.position.set(x, this.hAt(x, z) + 0.9, z);
        if (m.userData.px != null) { const a = Math.atan2(z - m.userData.pz, x - m.userData.px); m.rotation.set(0, -a, Math.PI / 2); }
        m.userData.px = x; m.userData.pz = z;
      } else { m.visible = false; m.userData.px = null; }
    });
    for (const b of this.c.buildings.values()) {
      const by = this.hAt(b.x + 0.5, b.y + 0.5);
      if ((b.t === 'generator' || b.t === 'furnace') && (b.st[0] & 1) && Math.random() < dt * 3)
        this.addP({ x: b.x + (b.t === 'furnace' ? 0.26 : 0.22), y: by + 1.5, z: b.y + 0.25, vx: (Math.random() - 0.5) * 0.3 + 0.2, vy: 0.7, vz: (Math.random() - 0.5) * 0.3, g: -0.1, life: 3, col: new THREE.Color(b.t === 'generator' ? '#dcdcdc' : '#5a5a5a'), smoke: true });
      if (b.t === 'pod' && Math.random() < dt * 1.5) this.addP({ x: b.x + 1.35, y: by + 0.4, z: b.y + 1.6, vx: 0.1, vy: 0.5, vz: 0, g: -0.1, life: 3, col: new THREE.Color('#6a6a6a'), smoke: true });
    }
  },

  // ----------------------------------------------------- camera + target --
  look(dx, dy) {
    if (this.cine) return;
    const s = 0.0025 * (settings.sens || 1);
    this.yaw += dx * s;
    this.pitch = clamp(this.pitch + dy * s, this.view === 'first' ? -1.45 : -0.35, this.view === 'first' ? 1.45 : 1.3);
  },
  zoomCam(dir) { this.camDist = clamp(this.camDist * (dir > 0 ? 1.12 : 0.89), 2.5, 16); },
  toggleView() {
    this.view = this.view === 'third' ? 'first' : 'third';
    if (this.view === 'third') this.pitch = clamp(this.pitch, -0.35, 1.3);
    if (typeof UI !== 'undefined') UI.toast(this.view === 'first' ? 'First-person view (V to switch)' : 'Third-person view (V to switch, wheel to zoom)');
  },
  lookDir() { const a = this.yaw, p = this.pitch; return V3(Math.cos(a) * Math.cos(p), -Math.sin(p), Math.sin(a) * Math.cos(p)); },
  terrainHit(o, dir, far) {
    let prev = 0;
    for (let t = 0.2; t <= far; t += 0.25) {
      const x = o.x + dir.x * t, y = o.y + dir.y * t, z = o.z + dir.z * t;
      if (y < this.hAt(x, z)) {
        let lo = prev, hi = t;
        for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (o.y + dir.y * m < this.hAt(o.x + dir.x * m, o.z + dir.z * m)) hi = m; else lo = m; }
        return hi;
      }
      prev = t;
    }
    return Infinity;
  },
  updateCamera(dt) {
    const c = this.c, cam = this.camera, dir = this.lookDir(), gy = this.hAt(c.px, c.py);
    const sh = this.shakeT * 0.3, jx = (Math.random() - 0.5) * sh, jy = (Math.random() - 0.5) * sh;
    if (this.view === 'first') cam.position.set(c.px, gy + 1.5, c.py);
    else {
      const right = V3(-Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const back = V3(c.px, gy + 1.5, c.py).addScaledVector(right, 0.55);
      const bd = dir.clone().negate();
      let d = Math.min(this.camDist, this.terrainHit(back, bd, this.camDist) - 0.3);
      const rc = this.camRay || (this.camRay = new THREE.Raycaster());
      rc.set(back, bd); rc.far = Math.max(0.1, d);
      const h = rc.intersectObjects([this.bGroup, this.treeMeshes[2], this.treeMeshes[3]], true).find(h => !h.object.isSprite);
      if (h) d = h.distance - 0.25;
      d = Math.max(0.8, d);
      this.curDist = this.curDist == null ? d : (d < this.curDist ? d : lerp(this.curDist, d, 0.08));
      const pos = back.addScaledVector(dir, -this.curDist);
      pos.y = Math.max(pos.y, this.hAt(pos.x, pos.z) + 0.3);
      cam.position.copy(pos);
    }
    cam.lookAt(cam.position.clone().add(dir));
    if (this.cine && this.cineUpdate) this.cineUpdate(dt, cam, dir);
    cam.position.x += jx; cam.position.y += jy;
  },
  updateTarget() {
    const c = this.c, cam = this.camera, rc = this.raycaster;
    rc.setFromCamera(new THREE.Vector2(0, 0), cam);
    rc.far = (this.view === 'first' ? 0 : this.camDist) + 18;
    const dir = rc.ray.direction, o = rc.ray.origin;
    const gd = this.terrainHit(o, dir, rc.far);
    const ground = gd < Infinity ? o.clone().addScaledVector(dir, gd) : null;
    c.targetB = null; c.targetE = null;
    let hit = null;
    if (!c.sel) hit = rc.intersectObjects([this.bGroup, this.eGroup, ...this.resMeshes], true).find(h => h.distance < gd + 0.01) || null;
    if (hit) {
      let ob = hit.object;
      if (ob.userData.tiles && hit.instanceId != null) { const i = ob.userData.tiles[hit.instanceId]; if (i >= 0) { c.mx = i % W + 0.5; c.my = (i / W | 0) + 0.5; return; } }
      if (ob.userData.tile != null) { const i = ob.userData.tile; c.mx = i % W + 0.5; c.my = (i / W | 0) + 0.5; return; }
      while (ob && ob.userData.bid == null && ob.userData.eid == null) ob = ob.parent;
      if (ob && ob.userData.bid != null) {
        const b = c.buildings.get(ob.userData.bid);
        if (b) { const [bx, by] = bcenter(b); c.mx = bsize(b.t) > 1 ? b.x + 0.5 : bx; c.my = bsize(b.t) > 1 ? b.y + 0.5 : by; c.targetB = b; return; }
      }
      if (ob && ob.userData.eid != null) { const e = c.enemies.get(ob.userData.eid); if (e) { c.mx = e.x; c.my = e.y; c.targetE = e; return; } }
      c.mx = hit.point.x; c.my = hit.point.z; return;
    }
    if (ground) { c.mx = ground.x; c.my = ground.z; return; }
    c.mx = c.px + Math.cos(this.yaw) * 20; c.my = c.py + Math.sin(this.yaw) * 20;
  },
  updateHelpers() {
    const c = this.c, g = c.ghost, key = g ? g.type : '';
    if (key !== this.ghostKey) {
      if (this.ghost) this.world.remove(this.ghost.g);
      this.ghost = null; this.ghostKey = key;
      if (g) {
        this.ghost = this.makeBuilding({ t: g.type, id: -1 });
        this.ghost.mat = new THREE.MeshBasicMaterial({ color: 0x60ff9a, transparent: true, opacity: 0.45, depthWrite: false });
        this.ghost.g.traverse(o => { if (o.isMesh) { o.material = this.ghost.mat; o.castShadow = false; } if (o.isSprite) o.visible = false; });
        this.world.add(this.ghost.g);
      }
    }
    if (this.ghost) {
      const s = bsize(g.type);
      this.ghost.g.position.set(g.x + s / 2, this.hAt(g.x + s / 2, g.y + s / 2) + 0.01, g.y + s / 2);
      this.ghost.g.rotation.y = BD[g.type].rot ? -g.d * Math.PI / 2 : 0;
      this.ghost.mat.color.set(g.ok ? 0x60ff9a : 0xff4040);
    }
    const rb = g ? { t: g.type, x: g.x, y: g.y } : c.hoverB, r = rb && BD[rb.t].range;
    this.rangeRing.visible = !!r;
    if (r) {
      const [cx, cy] = bcenter(rb);
      this.rangeRing.position.set(cx, this.hAt(cx, cy) + 0.05, cy); this.rangeRing.scale.setScalar(r);
      this.rangeRing.material.color.set(rb.t === 'pylon' || rb.t === 'generator' ? 0xffdc5a : 0xff6060);
    }
    this.reachRing.visible = !!c.sel;
    this.reachRing.position.set(c.px, this.hAt(c.px, c.py) + 0.05, c.py);
    const tx = Math.floor(c.mx), ty = Math.floor(c.my), hb = c.hoverB;
    if (!c.sel && hb) {
      const s = bsize(hb.t), h = { wall: 1.3, steel_wall: 1.65, pylon: 2.3, beacon: 7, belt: 0.15, lamp: 2.1, tesla: 1.6, pod: 1.2 }[hb.t] || 1.1;
      this.hoverBox.visible = true; this.hoverBox.position.set(hb.x + s / 2, this.hAt(hb.x + s / 2, hb.y + s / 2) + h / 2, hb.y + s / 2); this.hoverBox.scale.set(s + 0.04, h, s + 0.04);
    } else if (!c.sel && inb(tx, ty) && c.mineable(ty * W + tx) && dist(c.px, c.py, tx + 0.5, ty + 0.5) <= T.mineReach + 0.5) {
      const h = c.res[ty * W + tx] === TREE ? 2.6 : 0.6;
      this.hoverBox.visible = true; this.hoverBox.position.set(tx + 0.5, this.hAt(tx + 0.5, ty + 0.5) + h / 2, ty + 0.5); this.hoverBox.scale.set(1.02, h, 1.02);
    } else this.hoverBox.visible = false;
  },

  // ------------------------------------------------------------ lighting --
  daylight() {
    const c = this.c, k = c.clock;
    if (k < 0) return 1;
    if (k < 20 && c.night > 0) return k / 20;
    if (k < T.day - 25) return 1;
    if (k < T.day) return (T.day - k) / 25;
    return 0;
  },
  updateLighting(time) {
    const c = this.c, L = this.daylight(), dark = 1 - L;
    const lerpC = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
    const top = L > 0.5 ? lerpC(0x3a5f8a, 0x2f6fbf, (L - 0.5) * 2) : lerpC(0x03050c, 0x3a5f8a, L * 2);
    const hor = L > 0.5 ? lerpC(0xf0a070, 0xc8d8e6, (L - 0.5) * 2) : lerpC(0x0a0e1a, 0xf0a070, L * 2);
    this.skyMat.uniforms.top.value.copy(top).convertLinearToSRGB();
    this.skyMat.uniforms.bot.value.copy(hor).convertLinearToSRGB();
    this.sky.position.copy(this.camera.position);
    this.scene.background.copy(hor); this.scene.fog.color.copy(hor);
    this.scene.fog.near = lerp(8, 45, L); this.scene.fog.far = lerp(55, 160, L);
    this.hemi.intensity = 0.1 + 0.62 * L;
    this.hemi.color.set(L > 0.3 ? 0xd8e8ff : 0x506088);
    this.hemi.groundColor.set(L > 0.3 ? 0x4a5a3a : 0x101418);
    const k = clamp((c.clock + (c.night === 0 ? T.firstDayBonus : 0)) / (T.day + (c.night === 0 ? T.firstDayBonus : 0)), 0, 1);
    const ang = L > 0 ? lerp(0.25, Math.PI - 0.25, k) : 1.0;
    const sd = V3(Math.cos(ang) * 0.85, Math.sin(ang), 0.4).normalize();
    const gy = this.hAt(c.px, c.py);
    this.sun.position.set(c.px + sd.x * 60, gy + sd.y * 60, c.py + sd.z * 60);
    this.sun.target.position.set(c.px, gy, c.py);
    this.sun.intensity = L > 0 ? 0.3 + 2.7 * L : 0.4;
    this.sun.color.set(L > 0.7 ? 0xfff2e0 : L > 0 ? 0xffa060 : 0x8a9ad8);
    this.sunSprite.position.copy(this.camera.position).addScaledVector(sd, 250);
    this.sunSprite.material.color.set(L > 0 ? 0xfff6e0 : 0xc8d4ff);
    this.sunSprite.scale.setScalar(L > 0 ? 70 : 30);
    this.stars.material.opacity = clamp(dark * 1.3 - 0.2, 0, 1);
    this.stars.position.copy(this.camera.position);
    const a = c.aim, fp = this.view === 'first';
    this.flash.position.set(c.px + Math.cos(a) * 0.2, gy + (fp ? 1.45 : 1.3), c.py + Math.sin(a) * 0.2);
    const ld = fp ? this.lookDir() : V3(Math.cos(a), -0.25, Math.sin(a));
    this.flash.target.position.set(this.flash.position.x + ld.x * 8, this.flash.position.y + ld.y * 8, this.flash.position.z + ld.z * 8);
    this.flash.intensity = c.dead ? 0 : dark * 60;
    this.aura.position.set(c.px, gy + 2, c.py); this.aura.intensity = c.dead ? 0 : dark * 4;
    const cands = [];
    for (const b of c.buildings.values()) {
      const Lr = BD[b.t].light; if (!Lr) continue;
      const on = b.t === 'pod' || (b.st[0] & 1) || (b.t === 'lamp' && (b.st[0] & 2)) || (b.t === 'beacon' && (b.st[0] & 4));
      if (!on) continue;
      const [bx, by] = bcenter(b);
      const col = { campfire: 0xff8a40, furnace: 0xff8a40, generator: 0xff7a40, lamp: 0xfff4dc, tesla: 0xa0d0ff, beacon: 0xff4030, turret: 0xffd080, pod: 0xffa060 }[b.t];
      cands.push([dist(bx, by, c.px, c.py), bx, by, Lr, col, b.t === 'lamp' ? 2 : b.t === 'pod' ? 0.6 : 1.0]);
    }
    for (const p of c.players.values()) if (p.id !== c.me && !p.dead) cands.push([dist(p.x, p.y, c.px, c.py), p.x, p.y, 6, 0xfff4e0, 0.8]);
    if (this.extraLights) for (const l of this.extraLights) cands.push([dist(l[0], l[1], c.px, c.py) - 20, ...l]);
    if (this.flashT > 0) { this.flashT -= 1 / 60; cands.push([0, this.flashAt[0], this.flashAt[1], 4, 0xffe0a0, 1.2]); }
    cands.sort((x, y) => x[0] - y[0]);
    this.lightPool.forEach((l, k) => {
      const cd = cands[k];
      if (!cd || cd[0] > 45) { l.intensity = 0; return; }
      l.position.set(cd[1], this.hAt(cd[1], cd[2]) + (cd[6] || 1.8), cd[2]); l.color.set(cd[4]); l.distance = cd[3] * 1.7;
      l.intensity = (0.15 + dark * 0.85) * 16 * cd[5] * (cd[4] === 0xff8a40 || cd[4] === 0xff7a40 ? 0.9 + Math.sin(time * 13 + k) * 0.1 : 1);
    });
  },

  // --------------------------------------------------------------- frame ---
  frame(dt) {
    if (this.failed) return;
    const c = this.c;
    this.time += dt;
    if (!c || !c.ready || !this.world) { this.renderer.setClearColor(0x0a0a12); this.renderer.clear(); return; }
    this.shakeT = Math.max(0, this.shakeT - dt);
    c.yawAim = this.yaw;
    this.updateCamera(dt);
    this.updateTarget();
    this.syncBuildings(this.time);
    this.syncCreatures(this.time, dt);
    if (this.onFrame) this.onFrame(dt, this.time);
    this.syncItems();
    this.syncWires();
    this.updateFx(dt);
    this.updateHelpers();
    this.updateLighting(this.time);
    this.renderer.render(this.scene, this.camera);
  },
  drawMinimap(ctx, size) {
    const c = this.c; if (!c || !Draw2D.mini) return;
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(Draw2D.mini, 0, 0, size, size);
    const k = size / W;
    for (const b of c.buildings.values()) { const s = bsize(b.t); ctx.fillStyle = b.t === 'pod' || b.t === 'beacon' ? '#ffd060' : BD[b.t].wall ? '#ccc' : '#f4ecd0'; ctx.fillRect(b.x * k, b.y * k, Math.max(1.5, s * k), Math.max(1.5, s * k)); }
    for (const e of c.enemies.values()) {
      if (e.fl & 64) { ctx.fillStyle = '#ffd040'; ctx.font = 'bold 12px sans-serif'; ctx.fillText('★', e.x * k - 5, e.y * k + 4); continue; }
      if (!EN[e.type].hostile && !(e.fl & 32)) continue; ctx.fillStyle = EN[e.type].hostile ? '#ff3040' : '#ff9040'; ctx.fillRect(e.x * k - 1, e.y * k - 1, 2.5, 2.5);
    }
    if (c.pets) for (const pt of c.pets.values()) { ctx.fillStyle = PET_COLORS[pt.el] || '#fff'; ctx.fillRect(pt.x * k - 1.5, pt.y * k - 1.5, 3, 3); }
    for (const p of c.players.values()) {
      if (p.dead) continue;
      const a = p.id === c.me ? this.yaw : p.a, x = p.x * k, y = p.y * k;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = p.color; ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -4); ctx.lineTo(-2, 0); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  },
};
