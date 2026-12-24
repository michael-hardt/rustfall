// ============================================================================
// Client: mirrors the world from host snapshots, handles local input,
// predicts own movement, and sends intents. Used by host and joiners alike.
// ============================================================================
class Client {
  constructor(send) {
    this.send = send;
    this.ready = false;
    this.keys = {};
    this.mx = 0; this.my = 0; this.sx = 0; this.sy = 0;
    this.mdown = false; this.rdown = false; this.clickEdge = false; this.mode = null;
    this.sel = null; this.dir = 0; this.tool = 0;
    this.lastPlaced = null; this.lastRemoved = null;
    this.mine = null; this.atkT = 0; this.mvT = 0;
    this.inv = {}; this.queue = []; this.ct = 0; this.clip = 0; this.hunger = 100; this.hp = 100;
    this.dead = false; this.insp = null; this.miles = new Set();
  }

  // ------------------------------------------------------------- messages --
  onMsg(m) {
    switch (m.t) {
      case 'welcome': return this.onWelcome(m);
      case 's': return this.ready && this.onSnap(m);
      case 'inv':
        this.inv = m.inv; this.queue = m.q; this.ct = m.ct; this.clip = m.clip; this.hunger = m.hunger;
        if (this.sel && !(this.inv[this.sel] > 0)) this.sel = null;
        UI.invChanged(); return;
      case 'hu': this.hunger = m.hunger; this.ct = m.ct; return;
      case 'insp': this.insp = m; UI.machineData(m); return;
      case 'tp': this.px = m.x; this.py = m.y; return;
      case 'msg': UI.toast(m.text, 'bad'); return;
      case 'cl': return this.onClass(m);
      case 'xp': UI.xpGain(m.n); return;
    }
  }
  onWelcome(m) {
    this.me = m.id;
    this.terrain = strToBytes(m.terrain);
    this.res = strToBytes(m.res);
    this.berryEmpty = new Uint8Array(N);
    for (const i of m.empty) this.berryEmpty[i] = 1;
    this.buildings = new Map(); this.bgrid = new Int32Array(N);
    for (const b of m.buildings) this.addB(b);
    this.players = new Map();
    for (const [id, name, color] of m.players) this.players.set(id, mkInterp({ id, name, color }, W / 2, W / 2));
    this.enemies = new Map(); this.items = new Map(); this.proj = []; this.pets = new Map(); this.casts = new Map();
    this.clock = m.clock; this.night = m.night; this.won = m.won;
    this.miles = new Set(m.miles);
    this.needPos = true; this.dead = false; this.lost = null;
    this.ready = true;
    Render.reset(this);
    UI.onWelcome(this);
  }
  addB(b) {
    if (this.buildings.has(b.id)) this.removeB(b.id);
    this.buildings.set(b.id, b);
    b.st = [0, 0, 0];
    for (const c of bcells(b)) this.bgrid[c] = b.id;
    this.powerDirty = true;
  }
  removeB(id) {
    const b = this.buildings.get(id);
    if (!b) return;
    for (const c of bcells(b)) if (this.bgrid[c] === id) this.bgrid[c] = 0;
    this.buildings.delete(id);
    this.powerDirty = true;
    if (this.insp && this.insp.id === id) UI.closeMachine();
  }
  bAt(x, y) { if (!inb(x, y)) return null; const id = this.bgrid[y * W + x]; return id ? this.buildings.get(id) : null; }

  onSnap(m) {
    const now = performance.now();
    this.clock = m.c; this.night = m.n; this.lost = m.lost;
    const seenP = new Set();
    for (const [id, x, y, a, hp, dead, tool, ci, cast, hpp] of m.p) {
      seenP.add(id);
      let p = this.players.get(id);
      if (!p) { p = mkInterp({ id, name: '?', color: '#fff' }, x / 100, y / 100); this.players.set(id, p); }
      p.hp = hp; p.dead = !!dead; p.tool = tool; p.cls = LOOKS[ci] || 'survivor'; p.cast = cast; p.hpp = hpp;
      if (id === this.me) {
        this.hp = hp;
        if (this.needPos) { this.px = x / 100; this.py = y / 100; this.needPos = false; }
        if (this.dead && !dead) UI.respawned();
        if (!this.dead && dead) UI.died();
        this.dead = !!dead;
      } else { setInterp(p, x / 100, y / 100, now); p.a = a / 100; }
    }
    const seenE = new Set();
    for (const [id, ti, x, y, hp, a, burrow, fl] of m.e) {
      seenE.add(id);
      let e = this.enemies.get(id);
      if (!e) { e = mkInterp({ id, type: EN_LIST[ti], seed: Math.random() * 10 }, x / 100, y / 100); this.enemies.set(id, e); }
      else setInterp(e, x / 100, y / 100, now);
      e.hp = hp; e.a = a / 100; e.burrow = burrow; e.fl = fl || 0;
    }
    for (const id of this.enemies.keys()) if (!seenE.has(id)) this.enemies.delete(id);
    const seenI = new Set();
    for (const [id, ii, x, y] of m.i) {
      seenI.add(id);
      let it = this.items.get(id);
      if (!it) { it = mkInterp({ id, item: ITEM_LIST[ii] }, x / 100, y / 100); this.items.set(id, it); }
      else setInterp(it, x / 100, y / 100, now);
    }
    for (const id of this.items.keys()) if (!seenI.has(id)) this.items.delete(id);
    for (const [id, f, p, x] of m.m) { const b = this.buildings.get(id); if (b) b.st = [f, p, x]; }
    for (const [id, hp] of m.bh) { const b = this.buildings.get(id); if (b) { if (hp < b.hp) b.hitT = now; b.hp = hp; } }
    this.proj = m.pr;
    this.onPets(m.pt || [], now);
    for (const e of m.ev) this.onEvent(e, now);
  }
  onEvent(e, now) {
    const me = this.me;
    switch (e[0]) {
      case 'toast': UI.toast(e[1], e[2]); if (e[2] === 'big') SFX.play('alert'); break;
      case 'bp': this.addB(e[1]); if (this.near(e[1].x, e[1].y, 14)) { SFX.play('place'); Render.puff(e[1].x + 0.5, e[1].y + 0.5, '#cdb'); } break;
      case 'br': {
        const b = this.buildings.get(e[1]);
        if (b && e[2]) { Render.explode(b.x + bsize(b.t) / 2, b.y + bsize(b.t) / 2); if (this.near(b.x, b.y, 18)) SFX.play('boom'); }
        else if (b && this.near(b.x, b.y, 14)) SFX.play('pick');
        this.removeB(e[1]); break;
      }
      case 'brot': { const b = this.buildings.get(e[1]); if (b) b.d = e[2]; break; }
      case 'brec': { const b = this.buildings.get(e[1]); if (b) b.r = e[2]; break; }
      case 'tile': {
        const i = e[1];
        if (this.res[i] === TREE && e[2] === 0) Render.leaves(i % W + 0.5, (i / W | 0) + 0.5);
        this.res[i] = e[2]; this.berryEmpty[i] = e[2] === BERRY && e[3] === 0 ? 1 : 0;
        Render.invalidateTile(i); break;
      }
      case 'pj': {
        const p = this.players.get(e[1]);
        if (p) { p.name = e[2]; p.color = e[3]; } else this.players.set(e[1], mkInterp({ id: e[1], name: e[2], color: e[3] }, W / 2, W / 2));
        UI.playersChanged(); break;
      }
      case 'pl': this.players.delete(e[1]); UI.playersChanged(); break;
      case 'chat': UI.chat(e[1], e[2], e[3]); SFX.play('blip'); break;
      case 'shot': {
        Render.tracer(e[1] / 100, e[2] / 100, e[3] / 100, e[4] / 100, e[5]);
        const v = this.vol(e[1] / 100, e[2] / 100); if (v > 0) SFX.play(e[5] ? 'turret' : 'shoot', v); break;
      }
      case 'zap': Render.zap(e[1] / 100, e[2] / 100, e[3]); { const v = this.vol(e[1] / 100, e[2] / 100); if (v > 0) SFX.play('zap', v); } break;
      case 'die': Render.gore(e[2] / 100, e[3] / 100, EN_LIST[e[1]]); { const v = this.vol(e[2] / 100, e[3] / 100); if (v > 0) SFX.play('squish', v); } break;
      case 'burrow': Render.puff(e[1] / 100, e[2] / 100, '#5a4a3a'); break;
      case 'ph':
        if (e[1] === me) { UI.hurt(); Render.shake(0.35); SFX.play('hurt'); }
        else { const p = this.players.get(e[1]); if (p) Render.blood(p.x, p.y); }
        break;
      case 'sw': { const p = this.players.get(e[1]); if (p && e[1] !== me) { p.swing = now; p.a = e[2] / 100; } break; }
      case 'eat': if (e[1] === me) SFX.play('eat'); break;
      case 'bite': { const en = this.enemies.get(e[1]); if (en) en.bite = now; break; }
      case 'splat': Render.splat(e[1] / 100, e[2] / 100); break;
      case 'mile': this.miles.add(e[1]); UI.milestone(e[1]); SFX.play('mile'); break;
      case 'horn': SFX.play('horn'); break;
      default: this.onClassEvent(e, now);
    }
  }
  near(x, y, r) { return dist(this.px, this.py, x, y) < r; }
  vol(x, y) { return clamp(1 - dist(this.px, this.py, x, y) / 22, 0, 1); }

  // ---------------------------------------------------------------- world --
  solidAt(x, y) {
    if (!inb(x, y)) return true;
    const i = y * W + x;
    if (this.terrain[i] >= TER.WATER || this.res[i] === TREE) return true;
    const b = this.bgrid[i];
    return !!(b && BD[this.buildings.get(b).t].solid);
  }
  blocked(x, y, r) {
    for (const [ox, oy] of [[-r, -r], [r, -r], [-r, r], [r, r]]) if (this.solidAt(Math.floor(x + ox), Math.floor(y + oy))) return true;
    return false;
  }
  canPlace(type, x, y) {
    const s = bsize(type);
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
      const xx = x + i, yy = y + j;
      if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= W - 1) return false;
      const k = yy * W + xx;
      if (this.terrain[k] >= TER.WATER || this.res[k] === TREE || this.bgrid[k]) return false;
      if (type === 'drill' && !(this.res[k] && RES[this.res[k]].drill)) return false;
    }
    return dist(this.px, this.py, x + s / 2, y + s / 2) <= T.reach;
  }
  // power graph for drawing (nodes + links + which consumers are in range)
  powerGraph() {
    if (!this.powerDirty && this._pg) return this._pg;
    this.powerDirty = false;
    const nodes = [...this.buildings.values()].filter(b => b.t === 'generator' || b.t === 'pylon');
    const links = [];
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const [ax, ay] = bcenter(nodes[i]), [bx, by] = bcenter(nodes[j]);
      if (dist(ax, ay, bx, by) <= 7.5) links.push([ax, ay, bx, by]);
    }
    return (this._pg = { nodes, links });
  }

  // --------------------------------------------------------------- update --
  update(dt) {
    if (!this.ready) return;
    const now = performance.now();
    for (const p of this.players.values()) if (p.id !== this.me) stepInterp(p, now);
    for (const e of this.enemies.values()) stepInterp(e, now);
    for (const it of this.items.values()) stepInterp(it, now);
    for (const pt of this.pets.values()) stepInterp(pt, now);
    const me = this.players.get(this.me);
    if (me) { me.x = this.px; me.y = this.py; }

    // movement
    if (!this.dead && !UI.typing() && !this.casting) {
      let vx = 0, vy = 0;
      let f = 0, st = 0;
      if (this.keys.KeyW || this.keys.ArrowUp) f += 1;
      if (this.keys.KeyS || this.keys.ArrowDown) f -= 1;
      if (this.keys.KeyA || this.keys.ArrowLeft) st -= 1;
      if (this.keys.KeyD || this.keys.ArrowRight) st += 1;
      // movement is relative to where the camera faces
      const ya = this.yawAim || 0;
      vx = f * Math.cos(ya) - st * Math.sin(ya);
      vy = f * Math.sin(ya) + st * Math.cos(ya);
      if (Math.abs(vx) + Math.abs(vy) > 0.01) {
        const l = Math.hypot(vx, vy), sp = T.playerSpeed * (this.spd || 1) * (this.hunger <= 0 ? 0.7 : 1) * dt / l;
        const r = 0.3, stuck = this.blocked(this.px, this.py, r);
        const nx = this.px + vx * sp; if (stuck || !this.blocked(nx, this.py, r)) this.px = nx;
        const ny = this.py + vy * sp; if (stuck || !this.blocked(this.px, ny, r)) this.py = ny;
        this.px = clamp(this.px, 1.5, W - 1.5); this.py = clamp(this.py, 1.5, W - 1.5);
        this.walkT = (this.walkT || 0) + dt;
      }
    }
    this.aim = this.yawAim != null ? this.yawAim : Math.atan2(this.my - this.py, this.mx - this.px);
    this.mvT -= dt;
    if (this.mvT <= 0) { this.mvT = 1 / 15; this.send({ t: 'mv', x: this.px, y: this.py, a: this.aim, tool: this.tool }); }
    if (this.dead) { this.mine = null; return; }

    // mouse actions
    const tx = Math.floor(this.mx), ty = Math.floor(this.my), ti = ty * W + tx;
    this.hoverB = this.targetB || this.bAt(tx, ty);
    this.ghost = null;
    if (this.sel) {
      const s = bsize(this.sel);
      const gx = s > 1 ? Math.floor(this.mx - s / 2 + 0.5) : tx, gy = s > 1 ? Math.floor(this.my - s / 2 + 0.5) : ty;
      this.ghost = { type: this.sel, x: gx, y: gy, d: this.dir, ok: this.canPlace(this.sel, gx, gy) };
      if (this.mdown && this.mode === 'place') {
        const key = gx + ',' + gy;
        if (key !== this.lastPlaced) {
          if (this.sel === 'belt' && this.lastPlaced) {
            const [lx, ly] = this.lastPlaced.split(',').map(Number);
            const ddx = gx - lx, ddy = gy - ly;
            if (Math.abs(ddx) + Math.abs(ddy) === 1) {
              const nd = DIRS.findIndex(([a, b]) => a === ddx && b === ddy);
              if (nd !== this.dir) { this.dir = nd; const lb = this.bAt(lx, ly); if (lb && lb.t === 'belt') this.send({ t: 'rotate', x: lx, y: ly, d: nd }); }
              this.ghost.d = nd;
            }
          }
          if (this.ghost.ok) {
            this.send({ t: 'place', type: this.sel, x: gx, y: gy, d: this.dir, recipe: this.lastRecipe });
            this.lastPlaced = key;
          } else if (!this.bAt(gx, gy)) this.lastPlaced = null;
          else this.lastPlaced = key;
        }
      }
    } else if (this.rdown && this.hoverB && this.hoverB.t !== 'pod') {
      const key = tx + ',' + ty;
      if (key !== this.lastRemoved) { this.lastRemoved = key; this.send({ t: 'remove', x: tx, y: ty }); }
    }

    if (this.clickEdge) {
      this.clickEdge = false;
      if (this.sel) this.mode = 'place';
      else {
        const enemyNear = [...this.enemies.values()].some(e => dist(e.x, e.y, this.mx, this.my) < 0.8 && EN[e.type].hostile);
        if (!enemyNear && this.hoverB && this.hoverB.t !== 'belt' && dist(this.px, this.py, tx + 0.5, ty + 0.5) < T.reach + 2) { this.mode = 'panel'; UI.openMachine(this.hoverB); }
        else if (!enemyNear && this.specialClick && this.specialClick(ti, tx, ty)) this.mode = 'panel';
        else if (!enemyNear && this.mineable(ti) && dist(this.px, this.py, tx + 0.5, ty + 0.5) <= T.mineReach + 0.5) { this.mode = 'mine'; this.justTapped = true; }
        else this.mode = 'attack';
      }
    }
    if (!this.mdown) { if (this.mine) this.mineMem = Object.assign(this.mine, { until: now + 800 }); this.mine = null; return; }
    if (this.mode === 'mine') {
      const ok = this.mineable(ti) && dist(this.px, this.py, tx + 0.5, ty + 0.5) <= T.mineReach + 0.5 && !this.hoverB;
      if (!ok) { this.mine = null; return; }
      if (!this.mine || this.mine.i !== ti) this.mine = this.mineMem && this.mineMem.i === ti && now < this.mineMem.until ? this.mineMem : { i: ti, t: 0 };
      this.mineMem = null;
      const R = RES[this.res[ti]];
      if (R.tier && this.pickTier() < R.tier) {
        if (now - (this.tierWarn || 0) > 2500) { this.tierWarn = now; UI.toast(`${R.n} needs ${R.tier === 1 ? 'an Iron' : 'a Steel'} Pickaxe — craft one at a workbench.`, 'bad'); }
        this.mine = null; return;
      }
      // rocks and ore glint at a weak spot once per strike: release and click again on the glint for a critical hit
      if (R.id !== 'tree' && !R.forage && !R.salv && !R.scav && !R.bag && this.res[ti] !== BERRY) {
        const M = this.mine;
        if (M.gs == null) M.gs = 0.38 + Math.random() * 0.36;
        M.gw = 0.12 + (this.profL('mining') >= 3 ? 0.05 : 0) + (this.gs && this.gs.light ? 0.04 : 0);
        const was = M.glint;
        M.glint = M.t >= M.gs && M.t <= M.gs + M.gw;
        if (M.glint && !was) { Render.glint(tx + 0.5, ty + 0.5); SFX.play('ting', 0.6); }
        if (this.justTapped && M.t > 0.02) {
          this.justTapped = false;
          if (M.glint) {
            M.t = 0; M.gs = null; M.glint = false;
            this.send({ t: 'harvest', x: tx, y: ty, crit: 1 }); Render.pickup(tx + 0.5, ty + 0.5, R.item);
            return;
          }
          M.t = Math.max(0, M.t - 0.2); M.miss = now; // mistimed strike
        }
      }
      this.mine.t += dt / R.time * (this.mineMul || 1);
      this.mine.fx = (this.mine.fx || 0) - dt;
      if (this.mine.fx <= 0) { this.mine.fx = 0.18; Render.chips(tx + 0.5, ty + 0.5, IT[R.item].c); SFX.play(R.id === 'tree' ? 'chop' : 'mine', 0.5); }
      if (this.mine.t >= 1) { this.mine.t = 0; this.mine.gs = null; this.mine.glint = false; this.send({ t: 'harvest', x: tx, y: ty }); Render.pickup(tx + 0.5, ty + 0.5, R.item); }
    } else if (this.mode === 'attack') {
      this.atkT -= dt;
      if (this.atkT <= 0) {
        if (this.tool === 1 && this.inv.blaster && (this.clip > 0 || this.inv.ammo > 0)) {
          this.atkT = 0.18; this.send({ t: 'shoot', a: this.aim }); Render.muzzle(this.px, this.py, this.aim);
        } else {
          if (this.tool === 1) { UI.toast('Out of ammo! Craft ammo or press Q to switch to the multitool.', 'bad'); this.tool = 0; }
          this.atkT = 0.36; this.send({ t: 'swing', a: this.aim }); this.swingT = performance.now(); SFX.play('swing', 0.5);
        }
      }
    }
  }
  mineable(i) { const r = this.res[i]; return r > 0 && !(r === BERRY && this.berryEmpty[i]); }

  // ---------------------------------------------------------------- input --
  hotbar() { return BUILD_ORDER.filter(k => this.inv[k] > 0); }
  key(code, down, e) {
    this.keys[code] = down;
    if (!down || !this.ready) return;
    if (code.startsWith('Digit')) {
      const n = code === 'Digit0' ? 9 : +code.slice(5) - 1, hb = this.hotbar();
      if (hb[n]) { this.sel = this.sel === hb[n] ? null : hb[n]; UI.invChanged(); }
    }
    if (this.classKey(code, e)) return;
    switch (code) {
      case 'KeyR': {
        if (this.sel) this.dir = (this.dir + (e.shiftKey ? 3 : 1)) % 4;
        else if (this.hoverB && BD[this.hoverB.t].rot) this.send({ t: 'rotate', x: this.hoverB.x, y: this.hoverB.y, d: (this.hoverB.d + (e.shiftKey ? 3 : 1)) % 4 });
        SFX.play('blip', 0.4); break;
      }
      case 'KeyQ':
        if (this.inv.blaster) { this.tool = 1 - this.tool; UI.invChanged(); SFX.play('blip', 0.4); }
        else UI.toast('Craft a Hunting Rifle first (iron plates, gears, wire).');
        break;
      case 'KeyF': this.eatBest(); break;
      case 'KeyE': if (this.hoverB) UI.openMachine(this.hoverB); break;
      case 'Escape': this.sel = null; UI.escape(); UI.invChanged(); break;
    }
  }
  eatBest() {
    const foods = Object.keys(this.inv).filter(k => IT[k].food && !ING_LIST.includes(k) || (IT[k].food && !Object.keys(this.inv).some(j => IT[j].dish))).sort((a, b) => IT[b].food - IT[a].food);
    if (this.hp < 60 && this.inv.medkit) return this.send({ t: 'use', item: 'medkit' });
    if (!foods.length) return UI.toast('No food! Pick berries or hunt deer.', 'bad');
    const pick = this.hunger < 70 ? foods[0] : foods[foods.length - 1];
    this.send({ t: 'use', item: pick });
  }
}

function mkInterp(o, x, y) { return Object.assign(o, { x, y, fx: x, fy: y, tx: x, ty: y, t0: 0 }); }
function setInterp(o, x, y, now) {
  if (Math.abs(x - o.x) > 4 || Math.abs(y - o.y) > 4) { o.x = o.fx = o.tx = x; o.y = o.fy = o.ty = y; return; }
  o.fx = o.x; o.fy = o.y; o.tx = x; o.ty = y; o.t0 = now;
}
function stepInterp(o, now) {
  const k = clamp((now - o.t0) / 105, 0, 1);
  o.x = lerp(o.fx, o.tx, k); o.y = lerp(o.fy, o.ty, k);
}
