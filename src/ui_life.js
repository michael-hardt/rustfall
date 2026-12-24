// ============================================================================
// UI: the long game. The camp panel (J): bounties, journal, camp renown.
// Gear durability and repairs (with an optional fine-tune minigame) in the
// character panel. Buff badges, the night type, new recipes.
// ============================================================================
(() => {
const css = `
#jr { width: min(880px, 96vw); padding: 16px 18px; max-height: 90vh; overflow: auto; }
#jr .bty { display: grid; grid-template-columns: 1fr; gap: 10px; margin-top: 12px; }
#jr .bc { display: grid; grid-template-columns: 1fr auto; gap: 4px 14px; align-items: center; padding: 10px 12px; border-radius: 10px; background: #ffffff0a; border: 1px solid #ffffff14; }
#jr .bc h3 { margin: 0; font: 700 14.5px Georgia, serif; } #jr .bc .d { color: #aab; font-size: 12px; }
#jr .bc .pb { grid-column: 1 / 2; height: 8px; border-radius: 4px; background: #0008; overflow: hidden; } #jr .bc .pb i { display: block; height: 100%; background: linear-gradient(90deg, #c89a40, #ffd060); }
#jr .bc .rw { grid-row: 1 / 3; grid-column: 2; text-align: center; font-size: 11px; color: #ccb; }
#jr .bc button { margin-top: 4px; }
#jr .jcat { margin-top: 12px; } #jr .jcat h4 { margin: 0 0 6px; font-size: 12px; letter-spacing: 1px; text-transform: uppercase; color: #aab; }
#jr .jgrid { display: flex; flex-wrap: wrap; gap: 6px; }
#jr .je { padding: 5px 9px; border-radius: 7px; font-size: 12px; background: #ffffff0c; border: 1px solid #ffffff14; }
#jr .je.on { background: #3a4a2a; border-color: #9ad07066; color: #efffdc; } #jr .je.off { color: #667; font-style: italic; }
#jr .lv { padding: 8px 12px; border-radius: 9px; margin-top: 8px; background: #ffffff08; border: 1px solid #ffffff12; font-size: 12.5px; }
#jr .lv.on { background: #3a3420; border-color: #ffd06066; } #jr .lv.next { border-style: dashed; } #jr .lv b { font-family: Georgia, serif; font-size: 14px; }
.durb { position: absolute; left: 6px; right: 6px; bottom: 4px; height: 4px; border-radius: 2px; background: #000a; overflow: hidden; } .durb i { display: block; height: 100%; }
.gslot.broken { border-color: #ff5040aa !important; box-shadow: 0 0 10px #ff504066; } .gslot.broken::after { content: '✖'; position: absolute; top: 1px; right: 4px; color: #ff6050; font-size: 12px; }
.rep { margin-top: 12px; padding: 9px 11px; border-radius: 9px; background: #ffffff08; border: 1px solid #ffffff12; font-size: 12px; }
.rep h4 { margin: 0 0 6px; font-size: 11px; letter-spacing: 1px; text-transform: uppercase; color: #aab; }
.rep .row { display: grid; grid-template-columns: 30px 1fr auto; gap: 8px; align-items: center; padding: 4px 0; border-top: 1px solid #ffffff0b; }
.rep .row button { padding: 3px 8px; font-size: 11px; margin-left: 3px; }
.rep .cost { color: #99a; font-size: 11px; } .rep .cost .no { color: #ff8070; }
.tune { margin-top: 8px; } .tune .bar { position: relative; height: 18px; border-radius: 9px; background: #0009; overflow: hidden; border: 1px solid #ffffff22; }
.tune .zone { position: absolute; top: 0; bottom: 0; background: #7fe39a55; border-left: 2px solid #7fe39a; border-right: 2px solid #7fe39a; }
.tune .mk { position: absolute; top: -2px; bottom: -2px; width: 4px; background: #fff; box-shadow: 0 0 6px #fff; }
#lifebuff { font-size: 11px; color: #bfe8ff; text-shadow: 0 1px 2px #000; margin-top: 2px; }
#nighttype { position: absolute; left: 50%; top: 52px; transform: translateX(-50%); font-size: 12px; color: #c8d0ff; text-shadow: 0 1px 2px #000; pointer-events: none; z-index: 5; }
`;
const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

// new recipes join the craft panel
CATS.find(c => c[0] === 'Survival')[1].push('board', 'jerky', 'jerky_pork');
CATS.find(c => c[0] === 'Workbench')[1].push('wolf_hood', 'plated_armor', 'trail_boots', 'grip_gloves', 'crystal_charm', 'bone_talisman');

const _init = UI.init;
UI.init = function () {
  _init.call(this);
  const p = document.createElement('div'); p.id = 'jr'; p.className = 'ppanel hidden'; document.body.appendChild(p);
  p.addEventListener('click', e => this.jrClick(e));
  const lb = document.createElement('div'); lb.id = 'lifebuff'; $('bars').appendChild(lb);
  const nt = document.createElement('div'); nt.id = 'nighttype'; document.body.appendChild(nt);
  // repairs live inside the character panel
  $('char').addEventListener('click', e => this.repClick(e));
  this.jrTab = 'bounty';
};
const _any = UI.anyPanel;
UI.anyPanel = function () { return _any.call(this) || !$('jr').classList.contains('hidden'); };
const _esc = UI.escapeMore;
UI.escapeMore = function () { if (!$('jr').classList.contains('hidden')) { this.toggleJournal(false); return true; } return _esc ? _esc.call(this) : false; };
const _open = UI.openMachine;
UI.openMachine = function (b) { if (b.t === 'board') return this.toggleJournal(true, 'bounty'); return _open.call(this, b); };

// crafting: worn gear counts toward upgrades; skill-gated recipes
const _cc = UI.canCraft;
UI.canCraft = function (r, n = 1) {
  const c = this.c, eq = Object.values(c.eq || {});
  if (r.need) for (const k in r.need) if (c.sk(k) < r.need[k]) return false;
  const have = k => IT[k] && IT[k].gear ? Object.keys(c.inv).filter(i => qBase(i) === k).reduce((a, i) => a + c.inv[i], 0) + eq.filter(v => qBase(v) === k).length : (c.inv[k] || 0) + ((c.nearSt || {})[k] || 0);
  return Object.keys(r.in).every(k => have(k) >= r.in[k] * n);
};
const _so = UI.stationOk;
UI.stationOk = function (r) { if (r.need && this.c) for (const k in r.need) if (this.c.sk(k) < r.need[k]) return false; return _so.call(this, r); };

const near = (c, type, r = 5) => { for (const b of c.buildings.values()) if (b.t === type) { const [x, y] = bcenter(b); if (dist(x, y, c.px, c.py) <= r) return true; } return false; };
const costHtml = (c, cost) => Object.entries(cost).map(([k, n]) => `<span class="${(c.inv[k] || 0) >= n ? '' : 'no'}">${n} ${esc(IT[k].n)}</span>`).join(', ');
const durCol = v => v > 1 ? '#ffd060' : v > 0.5 ? '#7fe39a' : v > 0.25 ? '#ffc050' : '#ff5040';

Object.assign(UI, {
  // ------------------------------------------------------- camp panel ---
  toggleJournal(on, tab) {
    const open = on ?? $('jr').classList.contains('hidden');
    if (tab) this.jrTab = tab;
    $('jr').classList.toggle('hidden', !open);
    if (open) { this.unlock(); this.renderJournal(); } else this.relock();
  },
  lifeChanged() { if (!$('jr').classList.contains('hidden')) this.renderJournal(); this.eqChanged && this.eqChanged(); },
  campChanged() { if (!$('jr').classList.contains('hidden')) this.renderJournal(); },
  journalEntry(m) { this.toast(`📖 New journal entry: ${m.label} (${this.c.jrCount() + 1}/${JOURNAL_TOTAL})`, 'good'); },
  renderJournal() {
    const c = this.c; if (!c) return;
    const camp = c.camp || { renown: 0, lv: 0, bounties: [] }, tab = this.jrTab;
    let h = `<button class="x" data-act="close">×</button><h2>🏕 ${esc(CAMP_LV[camp.lv].n)} <span class="dim" style="font:12px system-ui">· ${camp.renown} renown · journal ${c.jrCount()}/${JOURNAL_TOTAL}</span></h2>`;
    h += `<div class="sktabs">${[['bounty', '📌 Bounties'], ['journal', '📖 Journal'], ['camp', '🏕 Camp']].map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    if (tab === 'bounty') {
      const atBoard = near(c, 'board'), hasBoard = [...c.buildings.values()].some(b => b.t === 'board');
      h += `<div class="dim" style="margin-top:8px">Group jobs: everyone online shares the reward and the camp earns renown. Deliveries are handed in at the <b>Notice Board</b>${hasBoard ? '' : ' (craft one: Survival)'}; the rest count up as you play.</div><div class="bty">`;
      camp.bounties.forEach((b, i) => {
        const d = BOUNTIES.find(x => x.id === b.id); if (!d) return;
        const give = d.kind === 'give', have = give ? (c.inv[d.item] || 0) : 0;
        h += `<div class="bc"><div><h3>${esc(d.n_)}</h3><div class="d">${esc(d.t.replace('{n}', b.need))} · teaches ${esc(SKILLS[d.skill].n)}</div></div>`;
        h += `<div class="rw">${icon(b.reward, 30)}<br>+${d.renown * (camp.lv >= 4 ? 2 : 1)} renown${give ? `<br><button data-give="${i}" ${atBoard && have ? '' : 'disabled'} title="${atBoard ? '' : 'Stand at the Notice Board'}">Hand in${have ? ` ${Math.min(have, b.need - b.have)}` : ''}</button>` : ''}</div>`;
        h += `<div class="pb"><i style="width:${100 * b.have / b.need}%"></i></div><div class="d" style="grid-column:1/2">${b.have} / ${b.need}${give ? ` · you carry ${have}` : ''}</div></div>`;
      });
      if (!camp.bounties.length) h += `<div class="dim">New bounties are being pinned up…</div>`;
      h += `</div>`;
    } else if (tab === 'journal') {
      const next = JOURNAL_MILESTONES.find(([at]) => c.jrCount() < at);
      h += `<div class="dim" style="margin-top:8px">Firsts worth writing down.${next ? ` At ${next[0]} entries: ${Object.entries(next[1]).map(([k, n]) => `${n} ${IT[k].n}`).join(', ')}.` : ' Every page is full!'}</div>`;
      for (const cat in JOURNAL) {
        const J = JOURNAL[cat], got = (c.jr && c.jr[cat]) || [];
        h += `<div class="jcat"><h4>${J.icon} ${esc(J.n)} · ${got.length}/${J.list.length}</h4><div class="jgrid">${J.list.map(([k, n]) => got.includes(k) ? `<span class="je on">${esc(n)}</span>` : `<span class="je off">???</span>`).join('')}</div></div>`;
      }
    } else {
      const lv = camp.lv, nx = CAMP_LV[lv + 1];
      h += `<div class="dim" style="margin-top:8px">Bounties earn renown for the whole group. Camp levels give everyone perks.</div>`;
      if (nx) h += `<div class="wbar" style="margin-top:8px"><i style="width:${100 * (camp.renown - CAMP_LV[lv].at) / (nx.at - CAMP_LV[lv].at)}%;background:#ffd060"></i></div><div class="dim">${camp.renown} / ${nx.at} renown to ${esc(nx.n)}</div>`;
      CAMP_LV.forEach((L, i) => { h += `<div class="lv ${i <= lv ? 'on' : i === lv + 1 ? 'next' : ''}"><b>${i <= lv ? '✔ ' : ''}${esc(L.n)}</b> <span class="dim">· ${L.at} renown</span><div>${esc(L.perk)}</div></div>`; });
    }
    $('jr').innerHTML = h;
  },
  jrClick(e) {
    const c = this.c; if (!c) return;
    if (e.target.closest('[data-act="close"]')) return this.toggleJournal(false);
    const t = e.target.closest('[data-tab]'); if (t) { this.jrTab = t.dataset.tab; return this.renderJournal(); }
    const g = e.target.closest('[data-give]'); if (g && !g.disabled) { c.bountyGive(+g.dataset.give); SFX.play('pick'); }
  },

  // ---------------------------------------------------------- repairs ---
  repairHtml() {
    const c = this.c, eq = c.eq || {}, rows = [];
    const tink = c.sk('tinkering'), bench = near(c, 'workbench') || tink >= 75;
    for (const s of GEAR_SLOTS) {
      const k = eq[s]; if (!k || s === 'charm' || s === 'trinket') continue;
      const v = c.durOf(k); if (v >= 1) continue;
      const cost = this.repairCostC(k, v), ok = bench && Object.entries(cost).every(([i, n]) => (c.inv[i] || 0) >= n);
      rows.push(`<div class="row">${icon(k, 26)}<div><b>${esc(IT[k].n)}</b> <span style="color:${durCol(v)}">${Math.round(v * 100)}%</span><div class="cost">${costHtml(c, cost)}</div></div><div><button data-rep="${s}" ${ok ? '' : 'disabled'}>Repair</button><button data-tune="${s}" ${ok ? '' : 'disabled'} title="Optional: stop the marker in the green for +${Math.round(REPAIR_FINE * 100)}% durability and faster Tinkering">Fine-tune</button></div></div>`);
    }
    if (!rows.length) return '';
    let h = `<div class="rep"><h4>⚙ Repairs · Tinkering ${tink}${bench ? '' : ' · <span class="bad">stand at a workbench</span>'}</h4>${rows.join('')}`;
    if (this.tune) h += `<div class="tune"><div class="dim">Fine-tune: press <b>Space</b> or click the bar when the marker is in the green.</div><div class="bar" data-tunebar="1"><div class="zone" style="left:${this.tune.z0 * 100}%;width:${(this.tune.z1 - this.tune.z0) * 100}%"></div><div class="mk" id="tunemk"></div></div></div>`;
    return h + '</div>';
  },
  repairCostC(k, v) {
    const c = this.c, miss = Math.max(0, 1 - v), r = RECIPES[k];
    const mult = 0.25 * miss * (c.sk('tinkering') >= 25 ? 0.75 : 1) * ((c.camp && c.camp.lv) >= 2 ? 0.75 : 1);
    const src = r ? r.in : { scrap: 4, hide: 2 }, out = {};
    for (const i in src) { if (IT[i] && IT[i].gear) continue; out[i] = Math.max(1, Math.ceil(src[i] * mult)); }
    if (!Object.keys(out).length) out.scrap = 2;
    return out;
  },
  repClick(e) {
    const c = this.c; if (!c) return;
    const r = e.target.closest('[data-rep]'); if (r && !r.disabled) { c.repair(r.dataset.rep, false, false); return; }
    const t = e.target.closest('[data-tune]');
    if (t && !t.disabled) { const w = 0.1 + c.sk('tinkering') * 0.0015, z0 = 0.15 + Math.random() * (0.7 - w); this.tune = { slot: t.dataset.tune, z0, z1: z0 + w, t0: performance.now() }; this.renderChar(); return; }
    if (e.target.closest('[data-tunebar]')) this.tuneStop();
  },
  tunePos() { const tt = (performance.now() - this.tune.t0) / 1000 * 1.3; return 1 - Math.abs((tt % 2) - 1); },
  tuneStop() {
    if (!this.tune) return;
    const v = this.tunePos(), hit = v >= this.tune.z0 && v <= this.tune.z1;
    this.c.repair(this.tune.slot, true, hit);
    this.toast(hit ? '⚙ Perfect fit!' : '⚙ Close enough: repaired.', hit ? 'good' : '');
    this.tune = null; this.renderChar();
  },
});

// the character panel: durability bars, broken marks, the repair box
const _rc = UI.renderChar;
UI.renderChar = function () {
  _rc.call(this);
  const c = this.c; if (!c) return;
  for (const el of document.querySelectorAll('#char .gslot[data-slot]')) {
    const k = c.eq && c.eq[el.dataset.slot]; if (!k || el.dataset.slot === 'charm' || el.dataset.slot === 'trinket') continue;
    const v = c.durOf(k);
    el.insertAdjacentHTML('beforeend', `<div class="durb"><i style="width:${Math.min(100, v * 100)}%;background:${durCol(v)}"></i></div>`);
    if (v <= 0) el.classList.add('broken');
  }
  const stats = document.querySelector('#char .stats');
  if (stats) stats.insertAdjacentHTML('afterend', this.repairHtml());
};
const _ct = UI.charTip;
UI.charTip = function (e) {
  _ct.call(this, e);
  const el = e.target.closest('[data-tip]'), c = this.c; if (!el || !c) return;
  const k = el.dataset.tip;
  if (el.dataset.slot && IT[k] && IT[k].gear && el.dataset.slot !== 'charm' && el.dataset.slot !== 'trinket') {
    const v = c.durOf(k);
    $('ctip').insertAdjacentHTML('beforeend', `<div class="d" style="color:${durCol(v)}">Durability ${Math.round(v * 100)}%${v <= 0 ? ' · BROKEN: no stats until repaired' : ''}</div>`);
  }
  if (IT[k] && IT[k].tier2) $('ctip').insertAdjacentHTML('beforeend', `<div class="d">Upgrade of the ${esc(IT[IT[k].tier2].n)} (made from it at a workbench).</div>`);
};

// Space stops the fine-tune marker
addEventListener('keydown', e => { if (UI.tune && e.code === 'Space' && !$('char').classList.contains('hidden')) { e.preventDefault(); e.stopPropagation(); UI.tuneStop(); } }, true);

const _frame = UI.frame;
UI.frame = function () {
  _frame.call(this);
  const c = this.c; if (!c || !c.ready) return;
  if (this.tune) { const mk = $('tunemk'); if (mk) mk.style.left = `calc(${this.tunePos() * 100}% - 2px)`; }
  const b = [c.prot ? '🛡 Protected' : '', c.rested ? `😴 Well Rested ${fmtTime(c.rested)}` : ''].filter(Boolean).join(' · ');
  const lb = $('lifebuff'); if (lb.textContent !== b) lb.textContent = b;
  const nt = c.clock >= T.day && c.camp && c.camp.night ? { wave: '🐺 Wolf night', quiet: '🌌 Quiet night: glowfin are rising', alpha: '⭐ Alpha night', fog: '🌫 Fog night' }[c.camp.night] : '';
  const ne = $('nighttype'); if (ne.textContent !== nt) ne.textContent = nt;
};
})();
