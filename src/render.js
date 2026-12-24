// ============================================================================
// 2D procedural sprites: used for item/building ICONS and the MINIMAP.
// (The world itself is drawn in 3D by render3d.js.)
// ============================================================================
const TS = 32, CH = 16;
const TAU = Math.PI * 2;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function gearPath(ctx, r, teeth, rot) {
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a = rot + i / (teeth * 2) * TAU, rad = i % 2 ? r * 0.75 : r;
    const a2 = rot + (i + 1) / (teeth * 2) * TAU;
    ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); ctx.lineTo(Math.cos(a2) * rad, Math.sin(a2) * rad);
  }
  ctx.closePath();
}
function shade(hex, f) { // f>0 lighter, f<0 darker
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (hex.length === 4) { r = parseInt(hex[1] + hex[1], 16); g = parseInt(hex[2] + hex[2], 16); b = parseInt(hex[3] + hex[3], 16); }
  const t = f < 0 ? 0 : 255, p = Math.abs(f);
  return `rgb(${Math.round((t - r) * p + r)},${Math.round((t - g) * p + g)},${Math.round((t - b) * p + b)})`;
}

const Draw2D = {
  init2d() { this.mini = document.createElement('canvas'); this.mini.width = this.mini.height = W; this.iconCache = {}; },
  zoom: 1, particles: [], tracers: [], zaps: [], chunks: new Map(), shakeT: 0, time: 0,

  init(canvas) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.dark = document.createElement('canvas'); this.dctx = this.dark.getContext('2d');
    this.mini = document.createElement('canvas'); this.mini.width = this.mini.height = W;
    this.iconCache = {};
    const resize = () => {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = innerWidth * this.dpr; canvas.height = innerHeight * this.dpr;
      canvas.style.width = innerWidth + 'px'; canvas.style.height = innerHeight + 'px';
      this.dark.width = Math.ceil(canvas.width / 2); this.dark.height = Math.ceil(canvas.height / 2);
    };
    addEventListener('resize', resize); resize();
  },
  reset(c) {
    this.c = c; this.chunks.clear(); this.particles = []; this.tracers = []; this.zaps = [];
    this.buildMini();
  },
  invalidateTile(i) {
    const x = i % W, y = (i / W) | 0;
    this.chunks.delete(((y / CH) | 0) * 100 + ((x / CH) | 0));
    this.miniPixel(i);
  },
  scale() { return this.zoom * this.dpr; },
  screenToWorld(sx, sy) {
    const s = this.scale() * TS, c = this.c;
    return [this.camX + (sx * this.dpr - this.cv.width / 2) / s, this.camY + (sy * this.dpr - this.cv.height / 2) / s];
  },

  // ------------------------------------------------------------ terrain ---
  chunk(cx, cy) {
    const key = cy * 100 + cx;
    let cv = this.chunks.get(key);
    if (cv) return cv;
    if (this.chunks.size > 60) { const first = this.chunks.keys().next().value; this.chunks.delete(first); }
    cv = document.createElement('canvas'); cv.width = cv.height = CH * TS;
    const g = cv.getContext('2d'), c = this.c;
    for (let ty = 0; ty < CH; ty++) for (let tx = 0; tx < CH; tx++) {
      const x = cx * CH + tx, y = cy * CH + ty;
      if (!inb(x, y)) continue;
      this.drawTile(g, x, y, tx * TS, ty * TS);
    }
    this.chunks.set(key, cv);
    return cv;
  },
  drawTile(g, x, y, px, py) {
    const c = this.c, i = y * W + x, t = c.terrain[i], h = hash2(x, y, 7), h2 = hash2(x, y, 13);
    const ter = (xx, yy) => inb(xx, yy) ? c.terrain[yy * W + xx] : TER.CLIFF;
    const base = [['#1c3936', '#21403b'], ['#2b2946', '#312e4f'], ['#5b5040', '#645845'], ['#10304c', '#123656'], ['#3a3345', '#433b4f']][t];
    g.fillStyle = h < 0.5 ? base[0] : base[1];
    g.fillRect(px, py, TS, TS);
    if (t <= TER.SAND) {
      // speckles / grass tufts
      for (let k = 0; k < 4; k++) {
        const sx = hash2(x, y, 20 + k) * TS, sy = hash2(x, y, 40 + k) * TS;
        g.fillStyle = t === TER.SAND ? 'rgba(255,240,200,0.10)' : t === TER.MOSS ? 'rgba(190,140,255,0.13)' : 'rgba(120,255,210,0.10)';
        g.fillRect(px + sx, py + sy, 2, 2);
      }
      if (t !== TER.SAND && h2 < 0.25) {
        g.strokeStyle = t === TER.MOSS ? 'rgba(170,120,240,0.35)' : 'rgba(90,220,180,0.3)'; g.lineWidth = 1.2;
        const sx = px + 6 + h * 20, sy = py + 10 + h2 * 50;
        g.beginPath(); g.moveTo(sx, sy + 6); g.lineTo(sx - 2, sy); g.moveTo(sx + 2, sy + 6); g.lineTo(sx + 3, sy + 1); g.moveTo(sx + 4, sy + 6); g.lineTo(sx + 7, sy + 2); g.stroke();
      }
    } else if (t === TER.WATER) {
      g.fillStyle = 'rgba(120,200,255,0.08)';
      g.fillRect(px + h * 20, py + h2 * 26, 10, 2);
      g.strokeStyle = 'rgba(160,230,255,0.35)'; g.lineWidth = 2;
      g.beginPath();
      if (ter(x, y - 1) < TER.WATER) { g.moveTo(px, py + 1); g.lineTo(px + TS, py + 1); }
      if (ter(x, y + 1) < TER.WATER) { g.moveTo(px, py + TS - 1); g.lineTo(px + TS, py + TS - 1); }
      if (ter(x - 1, y) < TER.WATER) { g.moveTo(px + 1, py); g.lineTo(px + 1, py + TS); }
      if (ter(x + 1, y) < TER.WATER) { g.moveTo(px + TS - 1, py); g.lineTo(px + TS - 1, py + TS); }
      g.stroke();
    } else if (t === TER.CLIFF) {
      g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(px + 3, py + 3, TS - 6, TS - 10);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(px + h * 18, py + h2 * 18, 8, 5);
      if (ter(x, y + 1) !== TER.CLIFF) { g.fillStyle = '#231e2b'; g.fillRect(px, py + TS - 9, TS, 9); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(px, py + TS, TS, 0); }
      if (ter(x, y - 1) !== TER.CLIFF) { g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(px, py, TS, 3); }
    }
    // ground resources
    const r = c.res[i];
    if (r && r !== TREE && r !== BERRY && !RES[r].custom) this.drawOre(g, RES[r].id, x, y, px, py);
  },
  drawOre(g, kind, x, y, px, py) {
    const col = { stone: '#8d877b', coal: '#26262c', iron: '#7f90a4', copper: '#c27a45', crystal: '#b46dff' }[kind];
    const n = kind === 'crystal' ? 3 : 5;
    for (let k = 0; k < n; k++) {
      const ox = px + 5 + hash2(x, y, 60 + k) * (TS - 10), oy = py + 5 + hash2(x, y, 80 + k) * (TS - 10);
      const s = 3 + hash2(x, y, 100 + k) * 4;
      if (kind === 'crystal') {
        g.fillStyle = '#5b2a8a';
        g.beginPath(); g.moveTo(ox, oy - s * 2.2); g.lineTo(ox + s, oy + s * 0.6); g.lineTo(ox - s, oy + s * 0.6); g.closePath(); g.fill();
        g.fillStyle = col;
        g.beginPath(); g.moveTo(ox, oy - s * 2.2); g.lineTo(ox + s * 0.5, oy + s * 0.4); g.lineTo(ox - s * 0.6, oy + s * 0.5); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,230,255,0.8)'; g.fillRect(ox - 1, oy - s * 1.4, 1.5, s);
        continue;
      }
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.beginPath(); g.ellipse(ox + 1, oy + 2, s, s * 0.7, 0, 0, TAU); g.fill();
      g.fillStyle = col;
      g.beginPath();
      for (let v = 0; v < 6; v++) { const a = v / 6 * TAU, rr_ = s * (0.75 + hash2(x + k, y + v, 9) * 0.35); g.lineTo(ox + Math.cos(a) * rr_, oy + Math.sin(a) * rr_ * 0.8); }
      g.closePath(); g.fill();
      g.fillStyle = kind === 'coal' ? 'rgba(160,180,255,0.35)' : 'rgba(255,255,255,0.3)';
      g.fillRect(ox - s * 0.4, oy - s * 0.5, s * 0.5, s * 0.3);
    }
  },

  // ------------------------------------------------------------ minimap ---
  buildMini() {
    const g = this.mini.getContext('2d');
    this.miniImg = g.createImageData(W, W);
    for (let i = 0; i < N; i++) this.miniPixel(i, true);
    g.putImageData(this.miniImg, 0, 0);
  },
  miniPixel(i, bulk) {
    const c = this.c, d = this.miniImg.data;
    let col = [[72, 104, 46], [104, 118, 58], [160, 146, 110], [40, 84, 120], [118, 112, 104]][c.terrain[i]];
    let r = c.res[i];
    if (r && RES[r].spot && !(c.sk && c.sk('scavenging') >= 50) && !(c.gs && c.gs.reveal) && !(c.towerSees && c.towerSees(i))) r = 0; // hidden spots: Scavenging 50 reveals them
    if (r) col = { tree: [34, 70, 34], stone: [150, 145, 135], coal: [24, 24, 26], iron: [150, 90, 70], copper: [80, 160, 140], crystal: [230, 190, 60], berry: [70, 70, 170] }[RES[r].id] || RES[r].mini || col;
    d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255;
    if (!bulk) this.mini.getContext('2d').putImageData(this.miniImg, 0, 0);
  },
  drawMinimap(ctx, size) {
    const c = this.c; if (!c) return;
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.mini, 0, 0, size, size);
    const k = size / W;
    ctx.fillStyle = '#e8e0c0';
    for (const b of c.buildings.values()) { const s = bsize(b.t); ctx.fillStyle = b.t === 'pod' || b.t === 'beacon' ? '#ffd060' : BD[b.t].wall ? '#aaa' : '#e8e0c0'; ctx.fillRect(b.x * k, b.y * k, Math.max(1.5, s * k), Math.max(1.5, s * k)); }
    for (const e of c.enemies.values()) { if (!EN[e.type].hostile) continue; ctx.fillStyle = '#ff3040'; ctx.fillRect(e.x * k - 1, e.y * k - 1, 2.5, 2.5); }
    for (const p of c.players.values()) {
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x * k, p.y * k, p.id === c.me ? 3.5 : 3, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.stroke();
    }
    // view rect
    const s = this.scale() * TS, vw = this.cv.width / s, vh = this.cv.height / s;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.strokeRect((this.camX - vw / 2) * k, (this.camY - vh / 2) * k, vw * k, vh * k);
  },

  // ---------------------------------------------------------- particles ---
  addP(p) { if (this.particles.length < 900) this.particles.push(Object.assign({ vx: 0, vy: 0, g: 0, life: 1, max: 1, size: 3, color: '#fff', drag: 0.9 }, p)); },
  chips(x, y, color) { for (let k = 0; k < 4; k++) this.addP({ x, y, vx: (Math.random() - 0.5) * 5, vy: -Math.random() * 4, g: 12, life: 0.4, max: 0.4, color, size: 2.5 }); },
  leaves(x, y) { for (let k = 0; k < 14; k++) this.addP({ x, y: y - 0.5, vx: (Math.random() - 0.5) * 4, vy: (Math.random() - 0.8) * 3, g: 3, life: 1, max: 1, color: Math.random() < 0.5 ? '#3fd0b0' : '#c060ff', size: 3 }); },
  puff(x, y, color) { for (let k = 0; k < 10; k++) this.addP({ x, y, vx: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 3, life: 0.6, max: 0.6, color, size: 5, kind: 'smoke' }); },
  blood(x, y) { for (let k = 0; k < 6; k++) this.addP({ x, y, vx: (Math.random() - 0.5) * 4, vy: (Math.random() - 0.5) * 4, life: 0.5, max: 0.5, color: '#d02030', size: 2.5 }); },
  gore(x, y, type) {
    const col = { crawler: '#8a2040', brute: '#5a2a70', spitter: '#70c040', stalker: '#c080ff', grazer: '#e0c8a0' }[type] || '#a04';
    for (let k = 0; k < 18; k++) this.addP({ x, y, vx: (Math.random() - 0.5) * 7, vy: (Math.random() - 0.5) * 7, life: 0.7, max: 0.7, color: col, size: 3 });
    this.addP({ x, y, life: 6, max: 6, color: col, size: 10, kind: 'stain', drag: 0 });
  },
  splat(x, y) { for (let k = 0; k < 8; k++) this.addP({ x, y, vx: (Math.random() - 0.5) * 4, vy: (Math.random() - 0.5) * 4, life: 0.5, max: 0.5, color: '#90ff40', size: 3 }); },
  explode(x, y) {
    for (let k = 0; k < 30; k++) this.addP({ x, y, vx: (Math.random() - 0.5) * 9, vy: (Math.random() - 0.5) * 9, life: 0.8, max: 0.8, color: Math.random() < 0.5 ? '#ffb040' : '#666', size: 4, kind: Math.random() < 0.4 ? 'smoke' : null });
    this.shake(0.25);
  },
  pickup(x, y, item) { this.addP({ x, y: y - 0.3, vy: -1.2, life: 0.8, max: 0.8, kind: 'text', text: '+1 ' + IT[item].n, color: '#fff', drag: 1 }); },
  muzzle(x, y, a) { this.addP({ x: x + Math.cos(a) * 0.6, y: y + Math.sin(a) * 0.6, life: 0.06, max: 0.06, color: '#ffe080', size: 7, kind: 'flash' }); },
  tracer(x1, y1, x2, y2, kind) { this.tracers.push({ x1, y1, x2, y2, life: 0.08, kind }); },
  zap(x, y, pts) { const l = []; for (let i = 0; i < pts.length; i += 2) l.push([pts[i] / 100, pts[i + 1] / 100]); this.zaps.push({ x, y, l, life: 0.18 }); },
  shake(v) { this.shakeT = Math.max(this.shakeT, v); },

  // --------------------------------------------------------------- frame ---
  daylight() {
    const c = this.c, k = c.clock;
    if (k < 0) return 1;
    if (k < 20 && c.night > 0) return k / 20;
    if (k < T.day - 25) return 1;
    if (k < T.day) return (T.day - k) / 25;
    return 0;
  },
  frame(dt) {
    const c = this.c, ctx = this.ctx, cv = this.cv;
    this.time += dt;
    const time = this.time;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0a0a12'; ctx.fillRect(0, 0, cv.width, cv.height);
    if (!c || !c.ready) return;
    this.shakeT = Math.max(0, this.shakeT - dt);
    const sh = this.shakeT * 0.25;
    this.camX = c.px + (Math.random() - 0.5) * sh; this.camY = c.py + (Math.random() - 0.5) * sh;
    const s = this.scale();
    const ox = cv.width / 2 - this.camX * TS * s, oy = cv.height / 2 - this.camY * TS * s;
    ctx.setTransform(s, 0, 0, s, ox, oy);
    const vw = cv.width / (s * TS), vh = cv.height / (s * TS);
    const x0 = Math.max(0, Math.floor(this.camX - vw / 2) - 1), x1 = Math.min(W - 1, Math.ceil(this.camX + vw / 2) + 1);
    const y0 = Math.max(0, Math.floor(this.camY - vh / 2) - 1), y1 = Math.min(W - 1, Math.ceil(this.camY + vh / 2) + 1);
    this.view = { x0, x1, y0, y1 };
    // ground
    for (let cy = (y0 / CH) | 0; cy <= (y1 / CH | 0); cy++) for (let cx = (x0 / CH) | 0; cx <= (x1 / CH | 0); cx++)
      ctx.drawImage(this.chunk(cx, cy), cx * CH * TS, cy * CH * TS);
    // stains
    for (const p of this.particles) if (p.kind === 'stain') { ctx.globalAlpha = Math.min(1, p.life / 2) * 0.5; ctx.fillStyle = p.color; ctx.beginPath(); ctx.ellipse(p.x * TS, p.y * TS, p.size, p.size * 0.6, 0, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
    // belts, then items, then other buildings
    const inView = b => b.x + 2 >= x0 && b.x - 1 <= x1 && b.y + 2 >= y0 && b.y - 1 <= y1;
    const vis = [...c.buildings.values()].filter(inView);
    for (const b of vis) if (b.t === 'belt') this.drawBuilding(ctx, b, time);
    for (const it of c.items.values()) this.drawItem(ctx, it.item, it.x * TS, it.y * TS, 13);
    this.drawWires(ctx);
    for (const b of vis) if (b.t !== 'belt') this.drawBuilding(ctx, b, time);
    // berry bushes
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      if (c.res[i] === BERRY) this.drawBush(ctx, x, y, !c.berryEmpty[i], time);
    }
    // creatures & players
    for (const e of c.enemies.values()) if (e.x > x0 - 1 && e.x < x1 + 1 && e.y > y0 - 1 && e.y < y1 + 1) this.drawEnemy(ctx, e, time);
    for (const p of c.players.values()) if (!p.dead) this.drawPlayer(ctx, p, time, p.id === c.me);
    // trees (canopies over everything on the ground)
    for (let y = y0; y <= y1 + 1 && y < W; y++) for (let x = x0; x <= x1; x++) if (c.res[y * W + x] === TREE) this.drawTree(ctx, x, y, time);
    // projectiles
    for (const [px, py] of c.proj) {
      ctx.fillStyle = '#a0ff50'; ctx.beginPath(); ctx.arc(px / 100 * TS, py / 100 * TS, 4, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(160,255,80,0.3)'; ctx.beginPath(); ctx.arc(px / 100 * TS, py / 100 * TS, 8, 0, TAU); ctx.fill();
    }
    this.drawFx(ctx, dt);
    this.drawWorldUI(ctx, time);
    // lighting
    this.drawLighting(ox, oy, s, time);
    ctx.setTransform(s, 0, 0, s, ox, oy);
    this.drawLabels(ctx);
  },

  drawFx(ctx, dt) {
    for (const t of this.tracers) {
      ctx.strokeStyle = t.kind ? 'rgba(255,220,120,0.9)' : 'rgba(120,220,255,0.95)'; ctx.lineWidth = t.kind ? 2 : 2.5;
      ctx.beginPath(); ctx.moveTo(t.x1 * TS, t.y1 * TS); ctx.lineTo(t.x2 * TS, t.y2 * TS); ctx.stroke();
      t.life -= dt;
    }
    this.tracers = this.tracers.filter(t => t.life > 0);
    for (const z of this.zaps) {
      ctx.strokeStyle = 'rgba(140,200,255,0.95)'; ctx.lineWidth = 2;
      for (const [ex, ey] of z.l) {
        ctx.beginPath(); ctx.moveTo(z.x * TS, z.y * TS - 14);
        for (let k = 1; k <= 6; k++) { const f = k / 6; ctx.lineTo(lerp(z.x, ex, f) * TS + (k < 6 ? (Math.random() - 0.5) * 12 : 0), lerp(z.y * TS - 14, ey * TS, f) + (k < 6 ? (Math.random() - 0.5) * 12 : 0)); }
        ctx.stroke();
      }
      z.life -= dt;
    }
    this.zaps = this.zaps.filter(z => z.life > 0);
    const keep = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      keep.push(p);
      if (p.kind === 'stain') continue;
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const d = Math.pow(p.drag, dt * 10); p.vx *= d; p.vy *= d;
      const a = p.life / p.max;
      if (p.kind === 'text') {
        ctx.globalAlpha = a; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center';
        ctx.fillStyle = '#000'; ctx.fillText(p.text, p.x * TS + 1, p.y * TS + 1); ctx.fillStyle = p.color; ctx.fillText(p.text, p.x * TS, p.y * TS);
      } else if (p.kind === 'smoke') {
        ctx.globalAlpha = a * 0.5; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x * TS, p.y * TS, p.size * (2 - a), 0, TAU); ctx.fill();
      } else if (p.kind === 'flash') {
        ctx.globalAlpha = 1; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x * TS, p.y * TS, p.size, 0, TAU); ctx.fill();
      } else {
        ctx.globalAlpha = Math.min(1, a * 2); ctx.fillStyle = p.color; ctx.fillRect(p.x * TS - p.size / 2, p.y * TS - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
    this.particles = keep;
  },

  drawWires(ctx) {
    const pg = this.c.powerGraph();
    ctx.lineWidth = 1.5;
    for (const [ax, ay, bx, by] of pg.links) {
      const mx = (ax + bx) / 2 * TS, my = (ay + by) / 2 * TS + 10;
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.moveTo(ax * TS, ay * TS - 18); ctx.quadraticCurveTo(mx, my - 14, bx * TS, by * TS - 18); ctx.stroke();
      ctx.strokeStyle = 'rgba(230,190,120,0.7)';
      ctx.beginPath(); ctx.moveTo(ax * TS, ay * TS - 20); ctx.quadraticCurveTo(mx, my - 16, bx * TS, by * TS - 20); ctx.stroke();
    }
  },

  drawWorldUI(ctx, time) {
    const c = this.c;
    // hovered tile
    const tx = Math.floor(c.mx), ty = Math.floor(c.my);
    if (!c.sel && inb(tx, ty)) {
      const b = c.hoverB;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5;
      if (b) { const s = bsize(b.t); ctx.strokeRect(b.x * TS + 1, b.y * TS + 1, s * TS - 2, s * TS - 2); this.drawRange(ctx, b); }
      else ctx.strokeRect(tx * TS + 1, ty * TS + 1, TS - 2, TS - 2);
    }
    // mining progress
    if (c.mine && c.mine.t > 0) {
      const mx = (c.mine.i % W + 0.5) * TS, my = ((c.mine.i / W | 0) + 0.5) * TS;
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(mx, my, 11, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#7ff0d0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(mx, my, 11, -Math.PI / 2, -Math.PI / 2 + TAU * c.mine.t); ctx.stroke();
    }
    // ghost
    const g = c.ghost;
    if (g) {
      ctx.globalAlpha = 0.55;
      this.drawBuilding(ctx, { t: g.type, x: g.x, y: g.y, d: g.d, st: [0, 0, 0], hp: BD[g.type].hp, ghost: true }, time);
      ctx.globalAlpha = 1;
      const s = bsize(g.type);
      ctx.fillStyle = g.ok ? 'rgba(80,255,160,0.18)' : 'rgba(255,60,60,0.3)';
      ctx.fillRect(g.x * TS, g.y * TS, s * TS, s * TS);
      if (BD[g.type].rot) {
        const [dx, dy] = DIRS[g.d], cx = (g.x + 0.5) * TS, cy = (g.y + 0.5) * TS;
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.save(); ctx.translate(cx + dx * 20, cy + dy * 20); ctx.rotate(g.d * Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(-3, -5); ctx.lineTo(-3, 5); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      this.drawRange(ctx, { t: g.type, x: g.x, y: g.y });
    }
    // reach ring when building
    if (c.sel) {
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(c.px * TS, c.py * TS, T.reach * TS, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
  },
  drawRange(ctx, b) {
    const r = BD[b.t].range;
    if (!r) return;
    const [cx, cy] = bcenter(b);
    const pw = b.t === 'pylon' || b.t === 'generator';
    ctx.fillStyle = pw ? 'rgba(255,220,90,0.07)' : 'rgba(255,80,80,0.07)';
    ctx.strokeStyle = pw ? 'rgba(255,220,90,0.45)' : 'rgba(255,100,100,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx * TS, cy * TS, r * TS, 0, TAU); ctx.fill(); ctx.stroke();
  },
  drawLabels(ctx) {
    const c = this.c;
    ctx.textAlign = 'center'; ctx.font = 'bold 11px system-ui';
    for (const p of c.players.values()) {
      if (p.dead) continue;
      const x = p.x * TS, y = p.y * TS - 22;
      if (p.id !== c.me) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(p.name, x + 1, y + 1);
        ctx.fillStyle = p.color; ctx.fillText(p.name, x, y);
      }
      if (p.hp < 100) this.bar(ctx, x - 12, y + 3, 24, 3, p.hp / 100, '#e04050');
    }
    for (const e of c.enemies.values()) if (e.hp < 100 && !e.burrow) this.bar(ctx, e.x * TS - 10, e.y * TS - EN[e.type].r * TS - 8, 20, 3, e.hp / 100, '#ff5050');
    for (const b of c.buildings.values()) {
      const max = BD[b.t].hp;
      if (b.hp < max && b.x >= this.view.x0 - 2 && b.x <= this.view.x1 && b.y >= this.view.y0 - 2 && b.y <= this.view.y1) {
        const s = bsize(b.t); this.bar(ctx, b.x * TS + 3, b.y * TS - 4, s * TS - 6, 3, b.hp / max, '#f0a030');
      }
    }
  },
  bar(ctx, x, y, w, h, f, col) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = col; ctx.fillRect(x, y, w * clamp(f, 0, 1), h);
  },

  drawLighting(ox, oy, s, time) {
    const c = this.c, light = this.daylight();
    const darkA = (1 - light) * 0.9;
    const ctx = this.ctx, d = this.dctx, dw = this.dark.width, dh = this.dark.height;
    // dusk tint
    if (light < 1 && light > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = `rgba(255,110,60,${(1 - Math.abs(light - 0.5) * 2) * 0.12})`;
      ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    }
    if (darkA <= 0.01) return;
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, dw, dh);
    d.fillStyle = `rgba(4,6,20,${darkA})`;
    d.fillRect(0, 0, dw, dh);
    d.globalCompositeOperation = 'destination-out';
    const k = 0.5;
    const lights = [];
    const add = (x, y, r, i = 1) => lights.push([x, y, r, i]);
    for (const p of c.players.values()) if (!p.dead) add(p.x, p.y, 5.5, 1);
    for (const b of c.buildings.values()) {
      const L = BD[b.t].light;
      if (!L) continue;
      const on = b.t === 'pod' || (b.st[0] & 1) || (b.t === 'lamp' && (b.st[0] & 2)) || (b.t === 'beacon' && (b.st[0] & 4));
      if (!on) continue;
      const [cx, cy] = bcenter(b);
      add(cx, cy, L * (b.t === 'furnace' || b.t === 'generator' ? 0.9 + Math.sin(time * 13 + b.id) * 0.06 : 1), 1);
    }
    const v = this.view;
    for (let y = v.y0; y <= v.y1; y++) for (let x = v.x0; x <= v.x1; x++) {
      const r = c.res[y * W + x];
      if (r === CRYSTAL) add(x + 0.5, y + 0.5, 1.6, 0.7);
      else if (r === BERRY && !c.berryEmpty[y * W + x]) add(x + 0.5, y + 0.5, 1.2, 0.6);
    }
    for (const t of this.tracers) add(t.x1, t.y1, 2.5, 0.8);
    for (const [px, py] of c.proj) add(px / 100, py / 100, 1.3, 0.7);
    for (const z of this.zaps) add(z.x, z.y, 4, 1);
    for (const [x, y, r, i] of lights) {
      const sx = (x * TS * s + ox) * k, sy = (y * TS * s + oy) * k, sr = r * TS * s * k;
      if (sx < -sr || sy < -sr || sx > dw + sr || sy > dh + sr) continue;
      const gr = d.createRadialGradient(sx, sy, 0, sx, sy, sr);
      gr.addColorStop(0, `rgba(0,0,0,${i})`); gr.addColorStop(0.5, `rgba(0,0,0,${i * 0.75})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = gr; d.beginPath(); d.arc(sx, sy, sr, 0, TAU); d.fill();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.dark, 0, 0, this.cv.width, this.cv.height);
    // warm glows
    ctx.globalCompositeOperation = 'lighter';
    for (const b of c.buildings.values()) {
      if (!(b.st[0] & 1) && !(b.t === 'lamp' && b.st[0] & 2)) continue;
      const col = { furnace: '255,120,40', generator: '255,90,50', lamp: '255,220,140', tesla: '120,180,255', beacon: '255,110,220', turret: '255,200,100' }[b.t];
      if (!col) continue;
      const [cx, cy] = bcenter(b), sx = cx * TS * s + ox, sy = cy * TS * s + oy, sr = 2.2 * TS * s;
      const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
      gr.addColorStop(0, `rgba(${col},${0.25 * darkA + 0.05})`); gr.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = gr; ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  },

  // ---------------------------------------------------------- sprites -----
  drawTree(ctx, x, y, time) {
    const h = hash2(x, y, 3), px = (x + 0.5) * TS, py = (y + 0.5) * TS;
    const sway = Math.sin(time * 1.3 + h * 10) * 1.5;
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(px + 3, py + 9, 13, 6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3b2a35'; ctx.fillRect(px - 2.5, py - 4, 5, 14);
    const pink = h < 0.35;
    const c1 = pink ? '#6d2f7a' : '#16655a', c2 = pink ? '#a44cc0' : '#22917f', c3 = pink ? '#f4a0ff' : '#7fffe0';
    const cx = px + sway, cy = py - 10;
    ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(cx, cy, 14 + h * 3, 0, TAU); ctx.fill();
    ctx.fillStyle = c2;
    ctx.beginPath(); ctx.arc(cx - 4, cy - 4, 9, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 6, cy - 1, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = c3; ctx.globalAlpha = 0.7 + Math.sin(time * 2 + h * 20) * 0.3;
    ctx.beginPath(); ctx.arc(cx - 5, cy - 6, 2.2, 0, TAU); ctx.arc(cx + 6, cy + 3, 1.8, 0, TAU); ctx.arc(cx + 2, cy - 9, 1.5, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  },
  drawBush(ctx, x, y, full, time) {
    const px = (x + 0.5) * TS, py = (y + 0.5) * TS;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(px + 2, py + 6, 11, 5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1f4a3a';
    ctx.beginPath(); ctx.arc(px - 5, py, 7, 0, TAU); ctx.arc(px + 5, py + 1, 7, 0, TAU); ctx.arc(px, py - 4, 7, 0, TAU); ctx.fill();
    if (full) {
      ctx.fillStyle = '#ff4f8b';
      for (let k = 0; k < 6; k++) { const a = k * 1.1 + x, r = 5; ctx.beginPath(); ctx.arc(px + Math.cos(a) * r, py - 2 + Math.sin(a) * r * 0.7, 2.3, 0, TAU); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,200,230,0.8)'; ctx.fillRect(px - 1, py - 4, 1.5, 1.5);
    }
  },
  drawPlayer(ctx, p, time, isMe) {
    const c = this.c, x = p.x * TS, y = p.y * TS, a = isMe ? c.aim : p.a;
    const tool = isMe ? c.tool : p.tool;
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x + 2, y + 9, 10, 5, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    // backpack
    ctx.fillStyle = '#3a3a44'; rr(ctx, -13, -7, 8, 14, 3); ctx.fill();
    // tool
    const swing = isMe ? c.swingT : p.swing, st = swing ? (performance.now() - swing) / 250 : 2;
    if (tool === 1) { ctx.fillStyle = '#2a4a60'; ctx.fillRect(4, 3, 14, 5); ctx.fillStyle = '#55aadd'; ctx.fillRect(14, 3.5, 5, 4); }
    else {
      ctx.save();
      const sa = st < 1 ? Math.sin(st * Math.PI) * 1.4 - 0.7 : 0.5;
      ctx.rotate(sa);
      ctx.fillStyle = '#7a7a88'; ctx.fillRect(5, 4, 12, 3); ctx.fillStyle = '#7ff0d0'; ctx.fillRect(15, 2, 4, 7);
      ctx.restore();
    }
    // body
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2; ctx.stroke();
    // visor
    ctx.fillStyle = '#1a2030'; rr(ctx, 2, -6, 7, 12, 3); ctx.fill();
    ctx.fillStyle = 'rgba(140,230,255,0.8)'; rr(ctx, 4, -4, 3, 6, 1.5); ctx.fill();
    ctx.restore();
  },
  drawEnemy(ctx, e, time) {
    const x = e.x * TS, y = e.y * TS, D = EN[e.type], R = D.r * TS, t = time * 10 + e.seed;
    const bite = e.bite && performance.now() - e.bite < 200 ? 4 : 0;
    ctx.globalAlpha = e.burrow ? 0.5 : 1;
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x + 2, y + R * 0.7, R * 1.1, R * 0.5, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(e.a);
    if (e.type === 'grazer') {
      const bob = Math.abs(Math.sin(t * 0.6)) * 3;
      ctx.translate(0, -bob);
      ctx.fillStyle = '#d8c4a0'; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
      ctx.fillStyle = '#efe2c8'; ctx.beginPath(); ctx.arc(-3, -3, R * 0.6, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#a08060'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(R * 0.6, -4); ctx.lineTo(R + 6, -9); ctx.moveTo(R * 0.6, 4); ctx.lineTo(R + 6, 9); ctx.stroke();
      ctx.fillStyle = '#ffb0d0'; ctx.beginPath(); ctx.arc(R + 6, -9, 2.5, 0, TAU); ctx.arc(R + 6, 9, 2.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(R * 0.6, -3, 1.8, 0, TAU); ctx.arc(R * 0.6, 3, 1.8, 0, TAU); ctx.fill();
    } else {
      const col = { crawler: ['#4a1428', '#8a2848'], brute: ['#2e1a44', '#5a3a80'], spitter: ['#2a4a1a', '#6ab040'], stalker: ['#3a1a5a', '#b070ff'] }[e.type];
      // legs
      ctx.strokeStyle = col[0]; ctx.lineWidth = e.type === 'brute' ? 4 : 2;
      for (let k = -1; k <= 1; k++) for (const sd of [-1, 1]) {
        const ph = Math.sin(t + k * 2 + (sd > 0 ? 1 : 0)) * 4;
        ctx.beginPath(); ctx.moveTo(k * R * 0.5, 0); ctx.lineTo(k * R * 0.5 + ph, sd * (R + 6)); ctx.stroke();
      }
      ctx.translate(bite, 0);
      ctx.fillStyle = col[0]; ctx.beginPath(); ctx.ellipse(0, 0, R * 1.15, R * 0.9, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = col[1]; ctx.beginPath(); ctx.ellipse(-R * 0.1, 0, R * 0.8, R * 0.6, 0, 0, TAU); ctx.fill();
      if (e.type === 'brute') {
        ctx.fillStyle = '#c0b0d0'; ctx.beginPath(); ctx.moveTo(R * 0.8, -R * 0.5); ctx.lineTo(R * 1.5, -R * 0.8); ctx.lineTo(R * 0.9, -R * 0.1); ctx.fill();
        ctx.beginPath(); ctx.moveTo(R * 0.8, R * 0.5); ctx.lineTo(R * 1.5, R * 0.8); ctx.lineTo(R * 0.9, R * 0.1); ctx.fill();
      }
      if (e.type === 'spitter') { ctx.fillStyle = 'rgba(180,255,90,0.6)'; ctx.beginPath(); ctx.arc(-R * 0.3, 0, R * 0.45 + Math.sin(t) * 1.5, 0, TAU); ctx.fill(); }
      if (e.type === 'stalker') { ctx.fillStyle = 'rgba(240,200,255,0.8)'; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(-R * 0.5 + k * 5, -2); ctx.lineTo(-R * 0.3 + k * 5, -R * 1.1); ctx.lineTo(-R * 0.1 + k * 5, -2); ctx.fill(); } }
      ctx.fillStyle = e.type === 'spitter' ? '#eaff60' : '#ff3040';
      ctx.beginPath(); ctx.arc(R * 0.7, -R * 0.3, 2.2, 0, TAU); ctx.arc(R * 0.7, R * 0.3, 2.2, 0, TAU); ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  },

  drawBuilding(ctx, b, time) {
    const t = b.t, s = bsize(t), x = b.x * TS, y = b.y * TS, cx = x + s * TS / 2, cy = y + s * TS / 2;
    const st = b.st || [0, 0, 0], working = st[0] & 1, powered = st[0] & 2;
    const hitF = b.hitT && performance.now() - b.hitT < 120;
    ctx.save();
    ctx.translate(cx, cy);
    if (BD[t].rot && t !== 'belt') ctx.rotate(b.d * Math.PI / 2);
    const h = TS / 2;
    switch (t) {
      case 'belt': {
        ctx.rotate(b.d * Math.PI / 2);
        ctx.fillStyle = '#2a2a30'; ctx.fillRect(-h, -h + 3, TS, TS - 6);
        ctx.fillStyle = '#4a4a54'; ctx.fillRect(-h, -h + 3, TS, 3); ctx.fillRect(-h, h - 6, TS, 3);
        const off = b.ghost ? 0 : (time * T.beltSpeed * TS) % 11;
        ctx.strokeStyle = '#6a6a74'; ctx.lineWidth = 2;
        ctx.save(); ctx.beginPath(); ctx.rect(-h, -h + 6, TS, TS - 12); ctx.clip();
        for (let k = -2; k < 3; k++) { const ox = k * 11 + off; ctx.beginPath(); ctx.moveTo(ox - 3, -6); ctx.lineTo(ox + 2, 0); ctx.lineTo(ox - 3, 6); ctx.stroke(); }
        ctx.restore();
        break;
      }
      case 'drill': {
        ctx.fillStyle = '#3a3020'; rr(ctx, -h + 2, -h + 2, TS - 4, TS - 4, 4); ctx.fill();
        ctx.fillStyle = '#d09a2a'; rr(ctx, -h + 4, -h + 4, TS - 8, TS - 8, 3); ctx.fill();
        ctx.fillStyle = '#2a2418';
        for (let k = 0; k < 3; k++) ctx.fillRect(-h + 6 + k * 7, -h + 4, 3, 3);
        ctx.save(); ctx.rotate(working ? time * 8 : 0);
        ctx.fillStyle = '#5a5a64'; gearPath(ctx, 8, 6, 0); ctx.fill();
        ctx.fillStyle = '#9a9aa4'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#ffeaa0'; ctx.beginPath(); ctx.moveTo(h - 1, 0); ctx.lineTo(h - 6, -4); ctx.lineTo(h - 6, 4); ctx.fill();
        break;
      }
      case 'furnace': {
        ctx.fillStyle = '#5a4a44'; rr(ctx, -h + 2, -h + 2, TS - 4, TS - 4, 6); ctx.fill();
        ctx.fillStyle = '#7a6a60'; rr(ctx, -h + 4, -h + 4, TS - 8, TS - 10, 5); ctx.fill();
        ctx.fillStyle = working ? `rgb(255,${130 + Math.sin(time * 20) * 40},40)` : '#2a1a14';
        rr(ctx, 2, -6, 9, 12, 3); ctx.fill();
        if (working) { ctx.fillStyle = 'rgba(255,230,120,0.8)'; ctx.fillRect(5, -3, 3, 6); }
        ctx.fillStyle = '#3a2e2a'; ctx.fillRect(-10, -10, 6, 6);
        break;
      }
      case 'assembler': {
        ctx.fillStyle = '#2a3a50'; rr(ctx, -h + 1, -h + 1, TS - 2, TS - 2, 4); ctx.fill();
        ctx.fillStyle = '#4a6a90'; rr(ctx, -h + 3, -h + 3, TS - 6, TS - 6, 3); ctx.fill();
        ctx.save(); ctx.rotate(working ? time * 3 : 0); ctx.fillStyle = '#8ab0d0'; gearPath(ctx, 8, 8, 0); ctx.fill(); ctx.fillStyle = '#2a3a50'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fill(); ctx.restore();
        ctx.fillStyle = '#ffeaa0'; ctx.beginPath(); ctx.moveTo(h - 1, 0); ctx.lineTo(h - 5, -3); ctx.lineTo(h - 5, 3); ctx.fill();
        break;
      }
      case 'generator': {
        ctx.fillStyle = '#4a2020'; rr(ctx, -h + 1, -h + 1, TS - 2, TS - 2, 4); ctx.fill();
        ctx.fillStyle = '#8a3a30'; rr(ctx, -h + 3, -h + 3, TS - 6, TS - 6, 3); ctx.fill();
        ctx.save(); ctx.rotate(working ? time * 10 : 0);
        ctx.strokeStyle = '#d0a080'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, 7, 0, TAU); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.moveTo(0, -7); ctx.lineTo(0, 7); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = working ? '#ffb040' : '#402018'; ctx.fillRect(-h + 4, h - 7, 6, 3); ctx.fillRect(h - 10, h - 7, 6, 3);
        ctx.fillStyle = '#e0c060'; ctx.beginPath(); ctx.moveTo(1, -h + 3); ctx.lineTo(-3, -h + 9); ctx.lineTo(0, -h + 9); ctx.lineTo(-2, -h + 13); ctx.lineTo(3, -h + 7); ctx.lineTo(0, -h + 7); ctx.fill();
        if (working && Math.random() < 0.06) this.addP({ x: b.x + 0.5, y: b.y + 0.2, vx: (Math.random() - 0.5) * 0.4, vy: -0.8, life: 1.4, max: 1.4, color: '#555', size: 4, kind: 'smoke', drag: 1 });
        break;
      }
      case 'pylon': {
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(3, 8, 6, 3, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#6a5a40'; ctx.fillRect(-2, -20, 4, 28);
        ctx.fillStyle = '#a89060'; ctx.fillRect(-8, -21, 16, 3);
        ctx.fillStyle = '#e0c070'; ctx.beginPath(); ctx.arc(-7, -21, 2, 0, TAU); ctx.arc(7, -21, 2, 0, TAU); ctx.fill();
        break;
      }
      case 'chest': {
        ctx.fillStyle = '#5a3a20'; rr(ctx, -h + 4, -h + 5, TS - 8, TS - 9, 3); ctx.fill();
        ctx.fillStyle = '#8a6038'; rr(ctx, -h + 5, -h + 6, TS - 10, TS - 12, 2); ctx.fill();
        ctx.fillStyle = '#3a2614'; ctx.fillRect(-h + 4, -2, TS - 8, 3);
        ctx.fillStyle = '#d0b060'; ctx.fillRect(-2, -3, 4, 5);
        break;
      }
      case 'wall': case 'steel_wall': {
        const steel = t === 'steel_wall';
        ctx.fillStyle = steel ? '#3a4a5a' : '#5a554c'; ctx.fillRect(-h, -h, TS, TS);
        ctx.fillStyle = steel ? '#6a7c90' : '#8a857a'; ctx.fillRect(-h + 2, -h + 2, TS - 4, TS - 7);
        ctx.fillStyle = steel ? '#90a4b8' : '#a49e92'; ctx.fillRect(-h + 2, -h + 2, TS - 4, 3);
        if (steel) { ctx.fillStyle = '#2a3440'; for (const [a, c] of [[-9, -9], [9, -9], [-9, 6], [9, 6]]) { ctx.beginPath(); ctx.arc(a, c, 1.6, 0, TAU); ctx.fill(); } }
        else { ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-h + 2, -2); ctx.lineTo(h - 2, -2); ctx.moveTo(0, -h + 2); ctx.lineTo(0, -2); ctx.moveTo(-6, -2); ctx.lineTo(-6, h - 5); ctx.stroke(); }
        break;
      }
      case 'turret': {
        ctx.fillStyle = '#3a4030'; ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill();
        ctx.fillStyle = '#6a7858'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, TAU); ctx.fill();
        ctx.save(); ctx.rotate(b.ghost ? 0 : st[2] / 100);
        ctx.fillStyle = '#2a2e24'; ctx.fillRect(2, -3.5, 16, 7);
        ctx.fillStyle = '#8a9a70'; rr(ctx, -7, -7, 14, 14, 4); ctx.fill();
        if (working) { ctx.fillStyle = '#ffe080'; ctx.beginPath(); ctx.arc(19, 0, 3 + Math.random() * 2, 0, TAU); ctx.fill(); }
        ctx.restore();
        break;
      }
      case 'tesla': {
        ctx.fillStyle = '#2a3040'; ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#c08040'; ctx.lineWidth = 2;
        for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.ellipse(0, 6 - k * 5, 8 - k, 3, 0, 0, TAU); ctx.stroke(); }
        ctx.fillStyle = powered ? `rgba(150,210,255,${0.7 + Math.sin(time * 9) * 0.3})` : '#405060';
        ctx.beginPath(); ctx.arc(0, -14, 6, 0, TAU); ctx.fill();
        break;
      }
      case 'lamp': {
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(2, 8, 5, 2.5, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#4a4a54'; ctx.fillRect(-1.5, -12, 3, 20);
        ctx.fillStyle = powered ? '#fff2b0' : '#5a5a50'; ctx.beginPath(); ctx.arc(0, -13, 5, 0, TAU); ctx.fill();
        break;
      }
      case 'greenhouse': {
        ctx.fillStyle = '#2a4a3a'; rr(ctx, -h + 1, -h + 1, TS - 2, TS - 2, 6); ctx.fill();
        ctx.fillStyle = 'rgba(170,255,220,0.35)'; rr(ctx, -h + 3, -h + 3, TS - 6, TS - 6, 8); ctx.fill();
        const g = st[1] / 100;
        ctx.fillStyle = '#40a060';
        for (const [a, c] of [[-6, -5], [5, -4], [-4, 6], [6, 5]]) { ctx.beginPath(); ctx.arc(a, c, 2 + g * 3, 0, TAU); ctx.fill(); }
        if (g > 0.6) { ctx.fillStyle = '#ff4f8b'; ctx.beginPath(); ctx.arc(-6, -5, 1.5, 0, TAU); ctx.arc(6, 5, 1.5, 0, TAU); ctx.fill(); }
        ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-8, -h + 5); ctx.lineTo(-11, h - 5); ctx.stroke();
        ctx.fillStyle = '#ffeaa0'; ctx.beginPath(); ctx.moveTo(h - 1, 0); ctx.lineTo(h - 5, -3); ctx.lineTo(h - 5, 3); ctx.fill();
        break;
      }
      case 'grabber': {
        ctx.fillStyle = '#3a3420'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
        ctx.fillStyle = '#c9a640'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
        const ext = b.ghost ? 0.5 : st[1] / 100;
        const ang = lerp(Math.PI, 0, ext);
        ctx.strokeStyle = '#d8c070'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(ang) * 12, Math.sin(ang) * 3); ctx.stroke();
        ctx.fillStyle = '#887030'; ctx.fillRect(Math.cos(ang) * 12 - 2, Math.sin(ang) * 3 - 3, 4, 6);
        break;
      }
      case 'beacon': {
        const S = TS;
        ctx.fillStyle = '#2a2030'; rr(ctx, -S + 2, -S + 2, S * 2 - 4, S * 2 - 4, 8); ctx.fill();
        ctx.fillStyle = '#4a3a5a'; rr(ctx, -S + 6, -S + 6, S * 2 - 12, S * 2 - 12, 6); ctx.fill();
        const act = st[0] & 4, charge = st[2] / 1000;
        ctx.strokeStyle = '#1a1420'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 0, 20, 0, TAU); ctx.stroke();
        ctx.strokeStyle = '#e04040'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 20, -Math.PI / 2, -Math.PI / 2 + TAU * charge); ctx.stroke();
        ctx.fillStyle = '#8a7a9a'; ctx.fillRect(-3, -30, 6, 30);
        ctx.fillStyle = act ? `rgba(255,60,50,${0.6 + Math.sin(time * 6) * 0.4})` : '#7a3a3a';
        ctx.beginPath(); ctx.arc(0, -30, 7, 0, TAU); ctx.fill();
        if (act && working) { ctx.strokeStyle = `rgba(255,140,230,${(time % 1)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -30, 10 + (1 - time % 1) * 30, 0, TAU); ctx.stroke(); }
        break;
      }
      case 'pod': {
        const S = TS;
        ctx.fillStyle = 'rgba(20,14,10,0.3)'; ctx.beginPath(); ctx.ellipse(0, 4, S * 1.1, S * 0.9, 0, 0, TAU); ctx.fill();
        // tent seen from above: two canvas panels and a ridge
        ctx.save(); ctx.translate(-S * 0.3, -S * 0.25); ctx.rotate(-0.25);
        ctx.fillStyle = '#b8a47a'; ctx.fillRect(-S * 0.68, -S * 0.52, S * 1.36, S * 0.52);
        ctx.fillStyle = '#8e7c58'; ctx.fillRect(-S * 0.68, 0, S * 1.36, S * 0.52);
        ctx.fillStyle = '#5a4028'; ctx.fillRect(-S * 0.72, -1.5, S * 1.44, 3);
        ctx.restore();
        // crates
        ctx.fillStyle = '#7a5a38'; for (const [cx, cy] of [[0.6, -0.55], [0.62, -0.15]]) ctx.fillRect(cx * S - 6, cy * S - 6, 12, 12);
        ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 1.5; for (const [cx, cy] of [[0.6, -0.55], [0.62, -0.15]]) ctx.strokeRect(cx * S - 6, cy * S - 6, 12, 12);
        // fire ring
        ctx.fillStyle = '#6e6a66'; ctx.beginPath(); ctx.arc(S * 0.35, S * 0.6, 8, 0, TAU); ctx.fill();
        ctx.fillStyle = `rgba(255,${140 + Math.sin(time * 5) * 60},40,0.95)`; ctx.beginPath(); ctx.arc(S * 0.35, S * 0.6, 4.5, 0, TAU); ctx.fill();
        if (Math.random() < 0.05) this.addP({ x: b.x + 1.35, y: b.y + 1.6, vx: (Math.random() - 0.5) * 0.3, vy: -0.7, life: 2, max: 2, color: '#666', size: 5, kind: 'smoke', drag: 1 });
        break;
      }
    }
    ctx.restore();
    if (hitF) { ctx.fillStyle = 'rgba(255,60,60,0.35)'; ctx.fillRect(x, y, s * TS, s * TS); }
    // unpowered warning
    if (!b.ghost && BD[t].power && !powered && Math.floor(time * 2) % 2) {
      ctx.fillStyle = '#ff4040';
      ctx.beginPath(); ctx.moveTo(x + 5, y + 2); ctx.lineTo(x + 2, y + 8); ctx.lineTo(x + 5, y + 8); ctx.lineTo(x + 3, y + 13); ctx.lineTo(x + 9, y + 6); ctx.lineTo(x + 6, y + 6); ctx.lineTo(x + 8, y + 2); ctx.fill();
    }
    if (t === 'assembler' && b.r && !b.ghost) this.drawItem(ctx, Object.keys(RECIPES[b.r].out)[0], x + TS - 7, y + 7, 10);
  },

  drawItem(ctx, k, x, y, s) {
    const d = IT[k]; if (!d) return;
    const col = d.c, r = s / 2;
    ctx.save(); ctx.translate(x, y);
    if (d.b) {
      const sc = s / TS * 1.1 / bsize(k);
      ctx.scale(sc, sc);
      const S = bsize(k);
      this.drawBuilding(ctx, { t: k, x: -S / 2, y: -S / 2, d: 0, st: [0, 3, 0], hp: 1, ghost: true }, this.time);
      ctx.restore(); return;
    }
    ctx.lineWidth = Math.max(1, s / 14); ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    switch (k) {
      case 'wood':
        ctx.fillStyle = '#7a5030'; rr(ctx, -r, -r * 0.45, s, r * 0.9, r * 0.3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#c89060'; ctx.beginPath(); ctx.ellipse(r * 0.75, 0, r * 0.25, r * 0.42, 0, 0, TAU); ctx.fill();
        break;
      case 'gear':
        ctx.fillStyle = col; gearPath(ctx, r, 7, 0); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#556'; ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, TAU); ctx.fill();
        break;
      case 'iron_plate': case 'copper_plate': case 'steel':
        ctx.fillStyle = col;
        if (k === 'steel') { ctx.beginPath(); ctx.moveTo(-r, r * 0.5); ctx.lineTo(-r * 0.6, -r * 0.5); ctx.lineTo(r * 0.6, -r * 0.5); ctx.lineTo(r, r * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        else { rr(ctx, -r, -r * 0.6, s, r * 1.2, r * 0.2); ctx.fill(); ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(-r * 0.6, -r * 0.35, r * 0.9, r * 0.2);
        break;
      case 'wire':
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, s / 8);
        ctx.beginPath(); for (let a = 0; a < TAU * 2.2; a += 0.3) ctx.lineTo(Math.cos(a) * r * (0.4 + a / 25), Math.sin(a) * r * (0.4 + a / 25)); ctx.stroke();
        break;
      case 'circuit':
        ctx.fillStyle = '#1f6a3a'; rr(ctx, -r, -r * 0.8, s, r * 1.6, r * 0.2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#90f0b0'; ctx.lineWidth = Math.max(1, s / 16);
        ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.3); ctx.lineTo(0, -r * 0.3); ctx.lineTo(r * 0.3, r * 0.3); ctx.lineTo(r * 0.7, r * 0.3); ctx.stroke();
        ctx.fillStyle = '#222'; ctx.fillRect(-r * 0.3, -r * 0.1, r * 0.5, r * 0.5);
        break;
      case 'ammo':
        for (const ox of [-r * 0.5, 0, r * 0.5]) { ctx.fillStyle = '#c08030'; ctx.fillRect(ox - r * 0.18, -r * 0.2, r * 0.36, r * 0.9); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ox, -r * 0.2, r * 0.18, Math.PI, 0); ctx.fill(); }
        break;
      case 'berries':
        ctx.fillStyle = col;
        for (const [a, b] of [[-0.35, 0.2], [0.35, 0.2], [0, -0.35]]) { ctx.beginPath(); ctx.arc(a * r, b * r, r * 0.45, 0, TAU); ctx.fill(); }
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(-r * 0.1, -r * 0.5, r * 0.18, r * 0.18);
        break;
      case 'meat': case 'steak':
        ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(-r * 0.15, 0, r * 0.75, r * 0.6, -0.4, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#eee'; ctx.fillRect(r * 0.4, r * 0.1, r * 0.5, r * 0.22);
        if (k === 'steak') { ctx.strokeStyle = '#5a2a10'; ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.2); ctx.lineTo(r * 0.1, r * 0.2); ctx.stroke(); }
        break;
      case 'crystal':
        ctx.fillStyle = '#7a756c'; ctx.beginPath(); ctx.ellipse(0, r * 0.1, r * 0.95, r * 0.7, 0.2, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = col; for (const [a, b, s] of [[-0.3, -0.1, 0.32], [0.3, 0.2, 0.25], [0.05, 0.35, 0.18]]) { ctx.beginPath(); ctx.arc(a * r, b * r, s * r, 0, TAU); ctx.fill(); }
        ctx.fillStyle = 'rgba(255,250,200,0.8)'; ctx.fillRect(-r * 0.4, -r * 0.25, r * 0.15, r * 0.15);
        break;
      case 'medkit':
        ctx.fillStyle = '#eee'; rr(ctx, -r, -r * 0.75, s, r * 1.5, r * 0.25); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e03030'; ctx.fillRect(-r * 0.15, -r * 0.5, r * 0.3, r); ctx.fillRect(-r * 0.5, -r * 0.15, r, r * 0.3);
        break;
      case 'blaster':
        ctx.save(); ctx.rotate(-0.35);
        ctx.fillStyle = '#6b4a2a'; ctx.beginPath(); ctx.moveTo(-r, -r * 0.15); ctx.lineTo(-r * 0.3, -r * 0.15); ctx.lineTo(-r * 0.2, r * 0.35); ctx.lineTo(-r, r * 0.45); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#2a2a2e'; ctx.fillRect(-r * 0.35, -r * 0.2, r * 1.35, r * 0.2); ctx.fillRect(-r * 0.1, -r * 0.4, r * 0.45, r * 0.18);
        ctx.restore();
        break;
      default: // ores, stone, coal
        ctx.fillStyle = col; ctx.beginPath();
        for (let v = 0; v < 7; v++) { const a = v / 7 * TAU, rad = r * (0.7 + ((v * 37) % 10) / 30); ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad * 0.85); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = k === 'coal' ? 'rgba(140,160,255,0.4)' : 'rgba(255,255,255,0.3)'; ctx.fillRect(-r * 0.4, -r * 0.4, r * 0.4, r * 0.25);
        if (k.endsWith('_ore')) { ctx.fillStyle = k === 'iron_ore' ? '#c8d8f0' : '#ffb070'; ctx.fillRect(r * 0.1, 0, r * 0.25, r * 0.25); ctx.fillRect(-r * 0.3, r * 0.2, r * 0.2, r * 0.2); }
    }
    ctx.restore();
  },
  icon(k, size = 36) {
    const key = k + size;
    if (this.iconCache[key]) return this.iconCache[key];
    const cv = document.createElement('canvas'); cv.width = cv.height = size * 2;
    const g = cv.getContext('2d'); g.scale(2, 2);
    this.drawItem(g, k, size / 2, size / 2, size * 0.78);
    return (this.iconCache[key] = cv.toDataURL());
  },
};
