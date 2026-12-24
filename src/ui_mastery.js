// ============================================================================
// UI: mastery. Blueprint research (a material-deduction puzzle at the
// workbench), quality colours and the fine-materials toggle, "right now"
// bonuses on skill cards, magic attunement in the disciplines tab.
// ============================================================================
(() => {
const css = `
#bp { width: min(720px, 96vw); padding: 16px 18px; max-height: 90vh; overflow: auto; }
#bp .tgt { display: flex; gap: 12px; align-items: center; margin-top: 8px; padding: 10px; border-radius: 10px; background: #ffffff08; }
#bp .mats { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; max-height: 150px; overflow: auto; }
#bp .mat { display: flex; align-items: center; gap: 4px; padding: 3px 7px 3px 3px; border-radius: 7px; background: #ffffff0c; border: 1px solid #ffffff18; cursor: pointer; font-size: 11.5px; }
#bp .mat:hover { border-color: #ffd06088; } #bp .mat.no { opacity: .35; text-decoration: line-through; } #bp .mat.ok { border-color: #7fe39a88; }
#bp .guess { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; min-height: 54px; padding: 8px; border-radius: 10px; background: #0006; border: 1px dashed #ffffff22; }
#bp .gi { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 4px 6px; border-radius: 8px; background: #ffffff10; font-size: 12px; }
#bp .gi .am { display: flex; align-items: center; gap: 4px; } #bp .gi button { padding: 0 6px; font-size: 12px; }
#bp .hist { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
#bp .hist td { padding: 4px 6px; border-top: 1px solid #ffffff10; vertical-align: middle; }
#bp .fb { display: inline-flex; align-items: center; gap: 3px; margin: 2px 8px 2px 0; padding: 1px 6px 1px 2px; border-radius: 6px; }
#bp .fb.ok { background: #2a5a2a; } #bp .fb.no { background: #4a2020; color: #caa; } #bp .fb.more, #bp .fb.less { background: #5a4a1a; }
#bp .hint { color: #9ad0ff; }
.rcard.lockbp { filter: grayscale(.85) brightness(.75); } .rcard.lockbp::after { content: '🔒'; position: absolute; left: 3px; top: 1px; font-size: 13px; }
#finetog { display: flex; align-items: center; gap: 6px; margin: 4px 0 6px; font-size: 12px; color: #ddc; cursor: pointer; user-select: none; }
.skc .now { margin-top: 5px; color: #bfe8a0; font-size: 11.5px; }
`;
const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
const qCol = k => QUALITY[qOf(k)] ? QUALITY[qOf(k)].c : '#ddd';
const FB = { ok: ['✔', 'right amount'], more1: ['▲', 'a little more'], more2: ['▲▲', 'a lot more'], more: ['▲', 'more'], less1: ['▼', 'a little less'], less2: ['▼▼', 'a lot less'], less: ['▼', 'less'], no: ['✖', 'not used'] };

const _init = UI.init;
UI.init = function () {
  _init.call(this);
  const p = document.createElement('div'); p.id = 'bp'; p.className = 'ppanel hidden'; document.body.appendChild(p);
  p.addEventListener('click', e => this.bpClick(e));
  // the fine-materials toggle sits above the recipe list
  const t = document.createElement('label'); t.id = 'finetog';
  t.innerHTML = `<input type="checkbox"> ✨ Use fine materials for gear (one Elemental Shard, steel, quartz or crystal per item: better quality)`;
  t.querySelector('input').addEventListener('change', e => { this.useFine = e.target.checked; });
  $('recipes').parentElement.insertBefore(t, $('recipes'));
};
const _any = UI.anyPanel;
UI.anyPanel = function () { return _any.call(this) || !$('bp').classList.contains('hidden'); };
const _esc = UI.escapeMore;
UI.escapeMore = function () { if (!$('bp').classList.contains('hidden')) { this.closeBp(); return true; } return _esc ? _esc.call(this) : false; };

// --------------------------------------------------------- craft panel ---
const _rc = UI.renderCraft;
UI.renderCraft = function () {
  _rc.call(this);
  const c = this.c; if (!c) return;
  for (const el of document.querySelectorAll('#recipes .rcard[data-r]')) if (!c.knowsBp(el.dataset.r)) { el.classList.add('lockbp'); el.classList.remove('ok'); const mx = el.querySelector('.mx'); if (mx) mx.remove(); }
};
const _click = UI.recipeClick;
UI.recipeClick = function (e, right) {
  const el = e.target.closest('[data-r]'), c = this.c; if (!el || !c) return;
  const r = RECIPES[el.dataset.r];
  if (!c.knowsBp(r.id)) return this.openBp(r.id);
  if (this.useFine && Object.keys(r.out).some(k => IT[k] && IT[k].gear) && this.canCraft(r) && this.stationOk(r)) {
    c.send({ t: 'craft', recipe: r.id, n: right ? this.maxCraft(r) : e.shiftKey ? 5 : 1, fine: 1 }); SFX.play('blip', 0.5); return;
  }
  return _click.call(this, e, right);
};
const _hover = UI.recipeHover;
UI.recipeHover = function (e) {
  _hover.call(this, e);
  const el = e.target.closest('[data-r]'), c = this.c; if (!el || !c) return;
  const r = RECIPES[el.dataset.r], out = Object.keys(r.out)[0];
  if (!c.knowsBp(r.id)) $('rtip').innerHTML = `<b>🔒 ${esc(IT[out].n)}</b><div class="desc">${esc(IT[out].desc || '')}</div><div class="desc">You don't know this blueprint yet. <b>Click to research it</b> at a workbench: test materials until you work out what it takes.</div>`;
  else if (IT[out] && IT[out].gear) $('rtip').insertAdjacentHTML('beforeend', `<div class="desc dim">Quality depends on your Crafting (${c.sk('crafting')})${this.useFine ? ' · ✨ fine materials on' : ''}.</div>`);
};

// --------------------------------------------------------- research ---
Object.assign(UI, {
  openBp(id) {
    const c = this.c; if (!c) return;
    this.bpId = id; this.bpGuess = {};
    $('bp').classList.remove('hidden'); this.unlock();
    c.rsStart(id); this.renderBp();
  },
  closeBp() { $('bp').classList.add('hidden'); this.relock(); },
  rsData(m) {
    if (m.done) { this.toast(`📐 Blueprint learned: ${IT[Object.keys(RECIPES[m.id].out)[0]].n}!`, 'good'); this.closeBp(); this.renderCraft && this.renderCraft(); return; }
    if (m.id === this.bpId && !$('bp').classList.contains('hidden')) this.renderBp();
  },
  renderBp() {
    const c = this.c, id = this.bpId, r = RECIPES[id]; if (!c || !r) return;
    const out = Object.keys(r.out)[0], S = c.rs && c.rs.id === id ? c.rs : null, g = this.bpGuess;
    const size = S ? S.size : Object.keys(r.in).filter(k => !(IT[k] && IT[k].gear)).length;
    const bench = [...c.buildings.values()].some(b => b.t === 'workbench' && dist(b.x + 0.5, b.y + 0.5, c.px, c.py) <= 5);
    // what the tries have taught: materials ruled out or confirmed
    const ruled = new Set(), sure = {};
    for (const t of (S && S.tries) || []) for (const k in t.fb) { if (t.fb[k] === 'no') ruled.add(k); if (t.fb[k] === 'ok') sure[k] = t.g[k]; }
    for (const k in (S && S.hints) || {}) sure[k] = S.hints[k];
    const base = Object.keys(r.in).find(k => IT[k] && IT[k].gear);
    let h = `<button class="x" data-act="close">×</button><h2>📐 Blueprint research</h2>`;
    h += `<div class="tgt">${icon(out, 48)}<div><b style="font-size:15px">${esc(IT[out].n)}</b><div class="dim">${esc(IT[out].desc || '')}</div><div style="margin-top:4px">This design uses <b>${size}</b> material${size > 1 ? 's' : ''}${base ? ` plus your <b>${esc(IT[base].n)}</b>` : ''}. ${bench ? '' : '<span class="bad">Stand at a workbench to test.</span>'}</div></div></div>`;
    h += `<div class="dim" style="margin-top:8px">Pick up to ${size + 1} materials and amounts, then test. Each test uses <b>one of every material you try</b>. You'll see ✔ right amount, ▲ needs more, ▼ needs less, ✖ not used, and how many materials you're still missing.${c.sk('crafting') >= 60 ? ' (Crafting 60: you can tell a little from a lot.)' : ''}</div>`;
    if (Object.keys((S && S.hints) || {}).length) h += `<div class="hint" style="margin-top:6px">Known: ${Object.entries(S.hints).map(([k, n]) => `${icon(k, 16)} ${n} ${esc(IT[k].n)}`).join(' · ')}</div>`;
    h += `<div class="guess">${Object.keys(g).length ? Object.entries(g).map(([k, n]) => `<div class="gi">${icon(k, 26)}<span>${esc(IT[k].n)}</span><span class="am"><button data-am="${k}" data-d="-1">−</button><b>${n}</b><button data-am="${k}" data-d="1">+</button><button data-rm="${k}">✕</button></span></div>`).join('') : '<span class="dim">Click materials below to add them to your test.</span>'}</div>`;
    const mats = Object.keys(c.inv).filter(k => c.inv[k] > 0 && !IT[k].gear && !IT[k].b && !(IT[k].dish) && k !== 'schematic').sort((a, b) => ITEM_IDX[a] - ITEM_IDX[b]);
    h += `<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:12px">Your materials</b><span><button data-hint="1" ${c.inv.schematic > 0 ? '' : 'disabled'}>📜 Use a Schematic Scrap (${c.inv.schematic || 0})</button> <button class="go" data-try="1" ${bench && Object.keys(g).length ? '' : 'disabled'}>🔬 Test materials</button></span></div>`;
    h += `<div class="mats">${mats.map(k => `<div class="mat ${ruled.has(k) ? 'no' : sure[k] != null ? 'ok' : ''}" data-add="${k}">${icon(k, 20)}${esc(IT[k].n)} <span class="dim">${c.inv[k]}</span></div>`).join('') || '<span class="dim">You carry no materials.</span>'}</div>`;
    if (S && S.tries.length) {
      h += `<table class="hist">` + S.tries.slice().reverse().map((t, i) => `<tr><td class="dim">#${S.tries.length - i}</td><td>${Object.keys(t.g).map(k => `<span class="fb ${t.fb[k].replace(/\d/, '')}" title="${FB[t.fb[k]][1]}">${icon(k, 16)} ${t.g[k]} ${FB[t.fb[k]][0]}</span>`).join('')}${t.missing ? `<span class="dim"> · ${t.missing} material${t.missing > 1 ? 's' : ''} missing</span>` : ''}</td></tr>`).join('') + `</table>`;
    }
    $('bp').innerHTML = h;
  },
  bpClick(e) {
    const c = this.c, g = this.bpGuess; if (!c) return;
    const t = e.target.closest('[data-act],[data-add],[data-am],[data-rm],[data-try],[data-hint]'); if (!t) return;
    const size = (c.rs && c.rs.size) || 4;
    if (t.dataset.act) return this.closeBp();
    if (t.dataset.add) { const k = t.dataset.add; if (!(k in g) && Object.keys(g).length < size + 1) g[k] = 1; }
    if (t.dataset.am) { const k = t.dataset.am; g[k] = clamp(g[k] + (+t.dataset.d) * (e.shiftKey ? 5 : 1), 1, 30); }
    if (t.dataset.rm) delete g[t.dataset.rm];
    if (t.dataset.try && !t.disabled) { c.rsTry(Object.assign({}, g)); SFX.play('clank', 0.6); }
    if (t.dataset.hint && !t.disabled) c.rsHint();
    this.renderBp();
  },
});

// --------------------------------------------------------- skill cards ---
const _card = UI.skillCard;
UI.skillCard = function (c, k) {
  const h = _card.call(this, c, k), f = SKILL_NOW[k];
  return f ? h.replace(/<\/div>$/, `<div class="now">Right now: ${esc(f(c.sk(k)))}</div></div>`) : h;
};

// ------------------------------------------------------ quality colours ---
const _ct = UI.charTip;
UI.charTip = function (e) {
  _ct.call(this, e);
  const el = e.target.closest('[data-tip]'); if (!el) return;
  const k = el.dataset.tip, b = $('ctip').querySelector('b');
  if (b && IT[k] && IT[k].gear) { b.style.color = qCol(k); if (qOf(k) !== 1) $('ctip').insertAdjacentHTML('beforeend', `<div class="d" style="color:${qCol(k)}">${QUALITY[qOf(k)].n} quality: stats ×${QUALITY[qOf(k)].m}</div>`); }
  if (IT[k] && IT[k].magic) $('ctip').insertAdjacentHTML('beforeend', `<div class="d" style="color:#c8a0ff">✦ Magic: wearing it attunes you to ${SKILLS[IT[k].magic].n}</div>`);
};
const _draw = Draw2D.drawItem;
Draw2D.drawItem = function (ctx, k, x, y, s) {
  const it = IT[k];
  if (!it || !it.base) return _draw.call(this, ctx, k, x, y, s);
  Draw2D.drawItem(ctx, it.base, x, y, s);
  const r = s / 2;
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = QUALITY[it.q].c; ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(1, s / 22);
  ctx.beginPath(); ctx.moveTo(-r * 0.72, -r * 0.95); ctx.lineTo(-r * 0.5, -r * 0.72); ctx.lineTo(-r * 0.72, -r * 0.49); ctx.lineTo(-r * 0.94, -r * 0.72); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
};
})();
