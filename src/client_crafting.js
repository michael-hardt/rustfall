// ============================================================================
// Client: professions. Fishing minigame state, mining glint/critical strikes,
// clicking wreckage and lakes, and the messages/events for all of it.
// ============================================================================
(() => {
const C = Client.prototype;
const wrap = (name, fn) => { const orig = C[name]; C[name] = function (...a) { return fn.call(this, orig, ...a); }; };
const SALV = RCODE.salvage;

wrap('onWelcome', function (orig, m) {
  this.salv = new Map((m.salv || []).map(([i, k]) => [+i, k]));
  this.skills = this.skills || {}; this.disc = this.disc || []; this.known = this.known || [];
  this.fishing = null; this.mineMem = null;
  return orig.call(this, m);
});
wrap('onMsg', function (orig, m) {
  switch (m.t) {
    case 'prof': this.skills = m.sk; this.disc = m.disc; this.fade = m.fade; this.known = m.known; UI.profChanged && UI.profChanged(); UI.classChanged && UI.classChanged(this); return;
    case 'gain': UI.pickup(`+${m.n} ${IT[m.item].n}`); return;
    case 'streak': if (m.lost) UI.streak(0, m.lost); return;
    case 'scav': UI.scavData(m); return;
    case 'scavEnd': UI.scavEnd(m); return;
    case 'salv': UI.salvData(m); return;
    case 'salvEnd': UI.salvEnd(m); return;
    case 'fed': UI.fed(m); return;
  }
  return orig.call(this, m);
});
wrap('onClass', function (orig, m) { this.food = m.food; this.cozy = m.cozy; return orig.call(this, m); });
wrap('onClassEvent', function (orig, e, now) {
  const me = this.me, R = v => v / 100;
  switch (e[0]) {
    case 'crit': {
      const x = R(e[2]), y = R(e[3]);
      Render.critFx(x, y, ITEM_LIST[e[4]]);
      if (e[1] === me) {
        SFX.play('crit'); UI.dmgNum(x, y, e[7] >= 2 ? `STREAK ×${e[7]}  +${e[5]}` : `CRITICAL +${e[5]}`, e[7] >= 3 ? '#ff9a30' : '#ffd040'); UI.streak(e[7]);
        if (e[6] >= 0) { UI.toast(`You found a ${IT[ITEM_LIST[e[6]]].n}!`, 'good'); SFX.play('discover'); }
      }
      return;
    }
    case 'catch': {
      const x = R(e[2]), y = R(e[3]), it = ITEM_LIST[e[4]];
      Render.splash(x, y, 1.4);
      if (e[1] === me) { UI.pickup(`+1 ${IT[it].n}`); if (e[5]) UI.toast(`What a catch: ${IT[it].n}!`, 'good'); }
      else { const v = this.vol(x, y); if (v > 0) SFX.play('splash', v); }
      return;
    }
    case 'cooked': {
      const key = e[2], q = e[3], x = R(e[7]), y = R(e[8]);
      Render.cookedFx(x, y, q);
      if (e[1] === me) UI.cookResult(key, q, e[4], e[5], e[6]);
      else { const p = this.players.get(e[1]); if (p && q === 3 && this.near(x, y, 16)) UI.toast(`${p.name} cooked ${IT[key].n} ★★★`); }
      return;
    }
    case 'salvP': { const x = R(e[2]), y = R(e[3]); Render.salvFx(x, y, e[4]); if (e[1] !== me) { const v = this.vol(x, y); if (v > 0) SFX.play('clank', v * 0.7); } return; }
    case 'salvC': { const x = R(e[1]), y = R(e[2]); Render.collapseFx(x, y); const v = this.vol(x, y); if (v > 0) SFX.play('collapse', v); return; }
    case 'rich': { const x = R(e[2]), y = R(e[3]); Render.richFx && Render.richFx(x, y, ITEM_LIST[e[4]]); if (e[1] === me) { SFX.play('discover'); UI.dmgNum(x, y, 'RICH VEIN!', '#ffe070'); } return; }
    case 'scavD': case 'scavF': { const x = R(e[2]), y = R(e[3]); Render.rummageFx && Render.rummageFx(x, y, e[0] === 'scavF' && e[4]); const v = e[1] === me ? 1 : this.vol(x, y); if (v > 0) SFX.play(e[4] ? 'discover' : 'pick', v * 0.6); return; }
    case 'scavH': { const x = R(e[2]), y = R(e[3]); Render.collapseFx(x, y); const v = e[1] === me ? 1 : this.vol(x, y); if (v > 0) SFX.play('alert2', v); return; }
    case 'plvl': {
      const x = R(e[4]), y = R(e[5]);
      Render.levelUp(x, y);
      if (e[1] === me) { SFX.play('mile'); UI.profLevel(e[2], e[3]); }
      return;
    }
  }
  return orig.call(this, e, now);
});

// ---------------------------------------------------------- gear helpers ---
Object.assign(C, {
  pickTier() { const t = this.eq && IT[this.eq.tool]; return (t && t.tier) || 0; },
  profL(k) { return skL(this.sk(k)); },
  // E near a wreck or scavenging spot: careful search (the optional minigame)
  carefulSearch() {
    const ti = this.hoverTile != null ? this.hoverTile : -1;
    const cands = [];
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = (this.px | 0) + dx, y = (this.py | 0) + dy; if (!inb(x, y)) continue; const i = y * W + x, R = RES[this.res[i]]; if (R && (R.salv || R.scav) && dist(this.px, this.py, x + 0.5, y + 0.5) < 3.8) cands.push([i === ti ? -1 : dist(this.mx, this.my, x + 0.5, y + 0.5), i]); }
    if (!cands.length) return false;
    cands.sort((a, b) => a[0] - b[0]);
    const i = cands[0][1], x = i % W, y = i / W | 0;
    this.mine = null; this.mdown = false;
    if (this.res[i] === SALV) { this.send({ t: 'salv_open', x, y }); UI.openSalv(x, y, this.salv.get(i)); }
    else { this.send({ t: 'scav_open', x, y }); UI.openScav(x, y, RES[this.res[i]].scav); }
    return true;
  },
  // clicks that open something instead of mining/attacking
  specialClick(ti, tx, ty) {
    if (this.fishing) { this.fishTap(); return true; }
    if (this.terrain[ti] === TER.WATER && this.inv.rod && !this.sel) {
      const d = dist(this.px, this.py, this.mx, this.my);
      if (d > 7.5) { UI.toast('Too far to cast — get closer to the water.'); return true; }
      if (d < 1.2) return false;
      this.startFishing(this.mx, this.my); return true;
    }
    return false;
  },

  // ------------------------------------------------------------ fishing ---
  startFishing(x, y) {
    const L = this.profL('fishing');
    const r = Math.random(), pk = 0.17 * (L >= 5 ? 2 : 1);
    const kind = L >= 10 && r < 0.05 ? 3 : r < 0.12 ? 2 : r < 0.12 + pk ? 1 : 0;
    this.fishing = { x, y, sx: this.px, sy: this.py, phase: 'cast', t: 0, biteAt: 2 + Math.random() * 5, kind,
      zone: 0.1, zv: 0, fish: 0.5, fv: 0, ft: 0.5, prog: 0.3, size: 0.22 + (L >= 2 ? 0.05 : 0) + 0.008 * L, nibbles: 0, perfect: true };
    UI.fishStart(this.fishing); SFX.play('cast'); Render.castFx(this.px, this.py, x, y);
  },
  fishTap() {
    const f = this.fishing; if (!f) return;
    if (f.phase === 'bite') { f.phase = 'reel'; f.t = 0; SFX.play('reel'); UI.fishPhase(f); }
    else if (f.phase === 'wait' || f.phase === 'cast') { this.endFishing(false, 'You yanked the line too early — nothing there.'); }
  },
  endFishing(ok, why) {
    const f = this.fishing; if (!f) return;
    this.fishing = null;
    if (ok) this.send({ t: 'fish', x: f.x, y: f.y, kind: f.kind, perfect: f.perfect ? 1 : 0 });
    else if (why) UI.toast(why, 'bad');
    UI.fishEnd(ok);
  },
  updateFishing(dt) {
    const f = this.fishing; if (!f) return;
    if (this.dead || dist(this.px, this.py, f.sx, f.sy) > 1.2) return this.endFishing(false, 'You reeled in your line.');
    f.t += dt;
    const L = this.profL('fishing');
    if (f.phase === 'cast' && f.t > 0.6) { f.phase = 'wait'; f.t = 0; UI.fishPhase(f); }
    else if (f.phase === 'wait') {
      // little nibbles before the real bite keep you on your toes
      if (f.nibbles < 2 && f.t > f.biteAt * (0.35 + f.nibbles * 0.3)) { f.nibbles++; Render.splash(f.x, f.y, 0.3); SFX.play('nibble'); f.dip = 0.25; }
      if (f.t > f.biteAt) { f.phase = 'bite'; f.t = 0; SFX.play('bite'); Render.splash(f.x, f.y, 0.8); f.dip = 0.8; UI.fishPhase(f); }
    } else if (f.phase === 'bite') {
      if (f.t > 0.75 + (L >= 4 ? 0.3 : 0)) this.endFishing(false, 'Too slow — the fish stole your bait!');
    } else if (f.phase === 'reel') {
      // the catch darts around; keep your reel zone on it (hold mouse or Space to raise it)
      const D = [1, 1.8, 0.45, 1.3][f.kind] * (L >= 7 ? 0.8 : 1);
      f.ft -= dt;
      if (f.ft <= 0) { f.ft = (0.35 + Math.random() * 0.9) / D; f.tgt = Math.random(); }
      f.fv += ((f.tgt ?? 0.5) - f.fish) * 6 * D * dt; f.fv *= Math.pow(0.15, dt); f.fish = clamp(f.fish + f.fv * dt * 2.2, 0, 1);
      const hold = this.mdown || this.keys.Space;
      f.zv += (hold ? 3.2 : -2.6) * dt; f.zone += f.zv * dt;
      if (f.zone < 0) { f.zone = 0; f.zv = Math.abs(f.zv) * 0.3; } if (f.zone > 1 - f.size) { f.zone = 1 - f.size; f.zv = 0; }
      const inZone = f.fish >= f.zone && f.fish <= f.zone + f.size;
      f.prog += (inZone ? 0.3 : -0.2 * D) * dt;
      if (!inZone) f.perfect = false;
      f.inZone = inZone;
      if (f.prog >= 1) { SFX.play('catch'); this.endFishing(true); }
      else if (f.prog <= 0) this.endFishing(false, ['It got away!', 'The line snapped!', 'So close… it slipped the hook.'][Math.random() * 3 | 0]);
    }
    if (f.dip) f.dip = Math.max(0, f.dip - dt);
  },
});

wrap('update', function (orig, dt) {
  if (this.fishing && this.clickEdge) { this.clickEdge = false; this.fishTap(); }
  orig.call(this, dt);
  if (!UI.fishFreeze) this.updateFishing(dt);
  this.justTapped = false;
});
wrap('key', function (orig, code, down, e) {
  if (down && this.ready) {
    if (code === 'Space' && this.fishing) { if (!e.repeat) this.fishTap(); return; }
    if (code === 'KeyK') { UI.toggleSkills(); return; }
    if (code === 'KeyE' && !this.hoverB && !UI.cooking && !UI.anyPanel() && this.carefulSearch()) return;
    if (UI.cooking && UI.cookKey(code, e)) return;
  }
  if (!down && UI.cooking && code === 'Space') UI.cookKey(code, e, true);
  return orig.call(this, code, down, e);
});
})();
