// ============================================================================
// UI: the character panel (I). Paper doll with eight gear slots, stats,
// and everything you carry with its weight. Plus the headlamp light and the
// "overloaded" warning.
// ============================================================================
(() => {
const css = `
#char { width: min(940px, 96vw); padding: 16px 18px; max-height: 90vh; overflow: auto; }
#char .cols { display: grid; grid-template-columns: 300px 1fr; gap: 18px; margin-top: 10px; }
.doll { position: relative; height: 360px; border-radius: 12px; background: radial-gradient(ellipse at 50% 40%, #2a3044, #141822); }
.doll .fig { position: absolute; left: 50%; top: 40px; transform: translateX(-50%); font-size: 170px; opacity: .13; filter: grayscale(1); user-select: none; pointer-events: none; }
.gslot { position: absolute; width: 62px; height: 62px; border-radius: 10px; background: #0007; border: 1px dashed #ffffff30; display: grid; place-items: center; cursor: pointer; }
.gslot.on { border: 1px solid #ffd06088; background: radial-gradient(#3a3a50, #1a1c28); box-shadow: 0 0 10px #ffd06033; }
.gslot .sl { position: absolute; bottom: -15px; left: 50%; transform: translateX(-50%); font-size: 10px; color: #9aa; white-space: nowrap; }
.gslot .ph { font-size: 24px; opacity: .3; }
.gslot.drop { border-color: #7fe39a; box-shadow: 0 0 12px #7fe39a88; }
.stats { margin-top: 10px; font-size: 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 3px 10px; }
.stats b { color: #fff; } .stats .cap { color: #ffd890; }
.wbar { height: 12px; border-radius: 6px; background: #0008; overflow: hidden; margin: 4px 0 2px; } .wbar i { display: block; height: 100%; transition: width .3s; }
.cinv { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.cinv .it { position: relative; width: 58px; height: 58px; border-radius: 8px; background: #ffffff0a; border: 1px solid #ffffff14; display: grid; place-items: center; cursor: pointer; }
.cinv .it:hover { background: #ffffff1c; border-color: #ffffff44; }
.cinv .it.gear { border-color: #ffd06066; } .cinv .it.food { border-color: #ff4f8b55; } .cinv .it.bld { border-color: #7ff0d033; }
.cinv .it .cnt { position: absolute; right: 3px; bottom: 1px; font-size: 11px; font-weight: 700; text-shadow: 0 1px 2px #000; }
.cinv .it .wt { position: absolute; left: 3px; top: 1px; font-size: 9px; color: #9aa; }
.cinv .it .up { position: absolute; right: 2px; top: 0; font-size: 11px; color: #7fe39a; }
.cinv h4 { width: 100%; margin: 8px 0 0; font-size: 11px; letter-spacing: 1px; text-transform: uppercase; color: #889; }
#ctip { position: fixed; z-index: 30; pointer-events: none; background: #0b0e16f0; border: 1px solid #ffffff22; border-radius: 8px; padding: 8px 10px; font-size: 12px; max-width: 260px; display: none; }
#ctip .g { color: #7fe39a; } #ctip .b { color: #ff8070; } #ctip .d { color: #9aa; margin-top: 3px; }
#encumb { font-size: 11px; color: #ffb070; text-shadow: 0 1px 2px #000; margin-top: 2px; display: none; }
`;
const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
// paper-doll positions
const POS = { head: [119, 16], back: [22, 70], body: [119, 108], trinket: [216, 70], hands: [22, 170], charm: [216, 170], tool: [216, 262], feet: [119, 262] };
const GS_N = { hp: v => `+${v} max health`, armor: v => `${Math.round(v * 100)}% less damage`, speed: v => `${v > 0 ? '+' : ''}${Math.round(v * 100)}% move speed`, carry: v => `+${v} carry weight`, mine: v => `+${Math.round(v * 100)}% mining speed`, gather: v => `+${Math.round(v * 100)}% gathering speed`, dmg: v => `+${Math.round(v * 100)}% damage`, regen: v => `+${Math.round(v * 100)}% energy regen`, meat: v => `+${Math.round(v * 100)}% meat & hides`, hazard: v => `${Math.round(v * 100)}% less harm when scavenging`, light: () => 'Lights the dark · wider ore glint', reveal: () => 'Dens & caches show on your minimap', warmth: v => `Warmth +${v}` };
const gsLines = gs => Object.entries(gs || {}).map(([k, v]) => `<div class="${v < 0 ? 'b' : 'g'}">${GS_N[k] ? GS_N[k](v) : k + ' ' + v}</div>`).join('');

const _init = UI.init;
UI.init = function () {
  _init.call(this);
  const p = document.createElement('div'); p.id = 'char'; p.className = 'ppanel hidden'; document.body.appendChild(p);
  const tip = document.createElement('div'); tip.id = 'ctip'; document.body.appendChild(tip);
  const en = document.createElement('div'); en.id = 'encumb'; $('bars').appendChild(en);
  p.addEventListener('click', e => this.charClick(e, false));
  p.addEventListener('contextmenu', e => { e.preventDefault(); this.charClick(e, true); });
  p.addEventListener('mousemove', e => this.charTip(e));
  p.addEventListener('mouseleave', () => { $('ctip').style.display = 'none'; });
  // drag an item onto a slot to wear it
  p.addEventListener('dragstart', e => { const el = e.target.closest('[data-k]'); if (el) e.dataTransfer.setData('text/plain', el.dataset.k); });
  p.addEventListener('dragover', e => { const s = e.target.closest('.gslot'); if (s) { e.preventDefault(); s.classList.add('drop'); } });
  p.addEventListener('dragleave', e => { const s = e.target.closest('.gslot'); if (s) s.classList.remove('drop'); });
  p.addEventListener('drop', e => { e.preventDefault(); const k = e.dataTransfer.getData('text/plain'); if (k && IT[k] && IT[k].gear && this.c) this.c.equip(k); });
  // the old inventory list in the crafting panel opens this panel for gear
};

Object.assign(UI, {
  toggleChar(on) {
    const open = on ?? $('char').classList.contains('hidden');
    $('char').classList.toggle('hidden', !open);
    if (open) { this.unlock(); this.renderChar(); } else { $('ctip').style.display = 'none'; this.relock(); }
  },
  eqChanged() { if (!$('char').classList.contains('hidden')) this.renderChar(); },
  renderChar() {
    const c = this.c; if (!c) return;
    const eq = c.eq || {}, gs = c.gs || {}, [load, cap] = c.carry || [0, CARRY_BASE];
    const over = load > cap, f = Math.min(1, load / cap);
    let h = `<button class="x" data-act="close">×</button><h2>🧍 ${esc((c.players.get(c.me) || {}).name || 'Survivor')}</h2><div class="dim">Click gear to wear it (or drag it onto a slot). Click a worn item to take it off. Right-click an item to drop the stack in a satchel; Shift+right-click drops one.</div>`;
    h += `<div class="cols"><div><div class="doll"><div class="fig">🧍</div>`;
    for (const s of GEAR_SLOTS) {
      const k = eq[s], [x, y] = POS[s];
      h += `<div class="gslot ${k ? 'on' : ''}" data-slot="${s}" style="left:${x}px;top:${y}px" ${k ? `data-tip="${k}"` : ''}>${k ? icon(k, 40) : `<span class="ph">${SLOT_ICON[s]}</span>`}<span class="sl">${SLOT_N[s]}</span></div>`;
    }
    h += `</div><div class="stats">`;
    h += `<span>❤ Health <b>${c.maxhp || 100}</b></span><span>🛡 Armor <b>${Math.round(Math.min(0.6, gs.armor || 0) * 100)}%</b></span>`;
    h += `<span>👟 Speed <b>×${(c.spd || 1).toFixed(2)}</b></span><span>⛏ Gathering <b>×${(c.mineMul || 1).toFixed(2)}</b></span>`;
    h += `<span>⚔ Damage <b>+${Math.round((gs.dmg || 0) * 100)}%</b></span><span>🔥 Warmth <b>${Math.round((gs.warmth || 0) * 10) / 10}</b></span>`;
    const caps = [gs.light && '🔦 Headlamp', gs.reveal && '🧭 Sees hidden spots', c.pickTier() >= 1 && (c.pickTier() >= 2 ? '⛏ Breaks quartz' : '⛏ Breaks gold')].filter(Boolean);
    if (caps.length) h += `<span class="cap" style="grid-column:1/3">${caps.join(' · ')}</span>`;
    h += `</div></div><div>`;
    h += `<div style="display:flex;justify-content:space-between;font-size:12px"><span>🎒 Carrying <b>${load}</b> / ${cap}</span><span class="${over ? 'bad' : 'dim'}">${over ? `Overloaded: moving at ${Math.round(100 * clamp(1 - (load / cap - 1) * 1.2, 0.4, 1))}% speed` : 'Backpacks and Athletics raise your capacity'}</span></div>`;
    h += `<div class="wbar"><i style="width:${f * 100}%;background:${over ? '#ff5040' : f > 0.8 ? '#ffc050' : '#7fe39a'}"></i></div>`;
    const ks = Object.keys(c.inv).filter(k => c.inv[k] > 0);
    const groups = [['Gear', k => IT[k].gear], ['Food', k => IT[k].food || IT[k].heal], ['Buildings', k => IT[k].b], ['Materials', () => true]];
    const used = new Set();
    h += `<div class="cinv">`;
    for (const [gn, test] of groups) {
      const list = ks.filter(k => !used.has(k) && test(k)); if (!list.length) continue;
      list.forEach(k => used.add(k));
      h += `<h4>${gn}</h4>` + list.map(k => {
        const it = IT[k], better = it.gear && this.gearBetter(k, eq[it.gear]);
        return `<div class="it ${it.gear ? 'gear' : it.food || it.heal ? 'food' : it.b ? 'bld' : ''}" data-k="${k}" data-tip="${k}" draggable="${!!it.gear}">${icon(k, 34)}<span class="cnt">${c.inv[k]}</span><span class="wt">${(itemWeight(k) * c.inv[k]).toFixed(itemWeight(k) * c.inv[k] < 10 ? 1 : 0)}</span>${better ? '<span class="up">▲</span>' : ''}</div>`;
      }).join('');
    }
    if (!ks.length) h += `<div class="dim">You're carrying nothing.</div>`;
    h += `</div></div></div>`;
    $('char').innerHTML = h;
  },
  gearBetter(k, cur) {
    if (!cur) return true;
    const a = IT[k].gs || {}, b = IT[cur].gs || {};
    const score = g => (g.hp || 0) * 0.5 + (g.armor || 0) * 100 + (g.speed || 0) * 150 + (g.carry || 0) * 0.15 + (g.mine || 0) * 30 + (g.gather || 0) * 40 + (g.dmg || 0) * 80 + (g.light ? 10 : 0) + (g.reveal ? 10 : 0) + (g.warmth || 0) * 2 + (IT[k] === g ? 0 : 0);
    return score(a) + (IT[k].tier || 0) * 20 > score(b) + (IT[cur].tier || 0) * 20;
  },
  charClick(e, right) {
    const c = this.c; if (!c) return;
    if (e.target.closest('[data-act="close"]')) return this.toggleChar(false);
    const s = e.target.closest('[data-slot]');
    if (s) { if (c.eq && c.eq[s.dataset.slot]) c.unequip(s.dataset.slot); return; }
    const el = e.target.closest('[data-k]'); if (!el) return;
    const k = el.dataset.k, it = IT[k];
    if (right) return c.drop(k, e.shiftKey ? 1 : c.inv[k]);
    if (it.gear) c.equip(k);
    else if (it.food || it.heal) c.send({ t: 'use', item: k });
    else if (it.b) { c.sel = k; this.toggleChar(false); this.invChanged(); }
  },
  charTip(e) {
    const tip = $('ctip'), el = e.target.closest('[data-tip]');
    if (!el) { tip.style.display = 'none'; return; }
    const k = el.dataset.tip, it = IT[k], c = this.c;
    let h = `<b>${esc(it.n)}</b>${it.gear ? ` <span class="d">· ${SLOT_N[it.gear]}${it.tier ? ' · tier ' + it.tier : ''}</span>` : ''}`;
    if (it.gs) h += gsLines(it.gs);
    if (it.desc) h += `<div class="d">${esc(it.desc)}</div>`;
    if (it.food) h += `<div class="d">${it.food} food${it.heal ? ` · heals ${it.heal}` : ''}</div>`;
    h += `<div class="d">Weight ${itemWeight(k)} each${el.dataset.slot ? ' · worn (weightless)' : ''}</div>`;
    if (it.gear && !el.dataset.slot && c.eq && c.eq[it.gear]) h += `<div class="d">Wearing: ${esc(IT[c.eq[it.gear]].n)}</div>`;
    tip.innerHTML = h; tip.style.display = 'block';
    tip.style.left = Math.min(innerWidth - 270, e.clientX + 16) + 'px'; tip.style.top = Math.min(innerHeight - 120, e.clientY + 12) + 'px';
  },
});

// inventory changes refresh the panel; the old inventory list can wear gear too
const _inv = UI.invChanged;
UI.invChanged = function () { _inv.call(this); if (!$('char').classList.contains('hidden')) this.renderChar(); };
const _ic = UI.invClick;
UI.invClick = function (e) { const el = e.target.closest('[data-k]'); if (el && IT[el.dataset.k].gear && this.c) return this.c.equip(el.dataset.k); return _ic.call(this, e); };
const _esc = UI.escapeMore;
UI.escapeMore = function () { if (!$('char').classList.contains('hidden')) { this.toggleChar(false); return true; } return _esc ? _esc.call(this) : false; };
const _frame = UI.frame;
UI.frame = function () {
  _frame.call(this);
  const c = this.c; if (!c || !c.ready || !c.carry) return;
  const [load, cap] = c.carry, el = $('encumb'), over = load > cap;
  const t = over ? `🎒 Overloaded (${load}/${cap}): you're slowed. Drop or stash something (I)` : '';
  if (el.textContent !== t) { el.textContent = t; el.style.display = over ? 'block' : 'none'; }
  if (!$('char').classList.contains('hidden') && (this._charT = (this._charT || 0) + 1) % 30 === 0) {
    const sig = JSON.stringify([c.carry, c.spd, c.maxhp, c.mineMul]); if (sig !== this._charSig) { this._charSig = sig; this.renderChar(); }
  }
};

// headlamp: a spotlight that follows where you look, when it's dark
const _reset = Render.onReset, _rf = Render.onFrame;
Render.onReset = function () {
  if (_reset) _reset.call(this);
  if (!this.lamp) {
    this.lamp = new THREE.SpotLight(0xfff0c8, 0, 18, 0.55, 0.6, 1.3);
    this.scene.add(this.lamp); this.scene.add(this.lamp.target);
  }
};
Render.onFrame = function (dt, time) {
  if (_rf) _rf.call(this, dt, time);
  const c = this.c; if (!this.lamp || !c) return;
  const on = !!(c.gs && c.gs.light) && !c.dead, dark = 1 - this.daylight();
  this.lamp.intensity = on ? dark * 10 : 0;
  if (on) {
    const a = c.aim || 0, y = this.hAt(c.px, c.py);
    this.lamp.position.set(c.px, y + 1.5, c.py);
    this.lamp.target.position.set(c.px + Math.cos(a) * 6, y, c.py + Math.sin(a) * 6);
  }
};
})();
