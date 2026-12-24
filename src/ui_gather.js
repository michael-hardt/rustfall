// ============================================================================
// UI: the skills & learning panel (K), the careful-search grid for
// scavenging, and the mining vein-streak counter.
// ============================================================================
(() => {
const css = `
#skills { width: min(900px, 96vw); }
.sktabs { display: flex; gap: 6px; margin-top: 10px; } .sktabs button.on { background: #4a5a80; border-color: #9ab0ff88; }
.sklist { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; margin-top: 12px; }
.skc { border-radius: 10px; padding: 10px 12px; background: #ffffff0a; border: 1px solid #ffffff14; font-size: 12px; }
.skc h3 { margin: 0; font-size: 14.5px; display: flex; justify-content: space-between; align-items: baseline; }
.skc h3 .v { font: 800 18px system-ui; } .skc h3 .v small { font-size: 11px; color: #9aa; font-weight: 600; }
.skc .xb { height: 7px; background: #0008; border-radius: 4px; overflow: hidden; margin: 6px 0; } .skc .xb i { display: block; height: 100%; }
.skc ul { margin: 6px 0 0; padding-left: 16px; font-size: 11.5px; } .skc li { color: #778; } .skc li.on { color: #e8e8ea; }
.skc.soon { opacity: .55; background: repeating-linear-gradient(135deg,#ffffff06 0 10px,#ffffff0c 10px 20px); }
.skc .ab { display: grid; grid-template-columns: 26px 1fr auto; gap: 6px; align-items: center; padding: 3px 0; border-top: 1px solid #ffffff0d; }
.skc .ab.lock { opacity: .45; } .skc .ab .ic2 { font-size: 18px; text-align: center; }
.skc .slots button { padding: 2px 6px; font-size: 11px; margin-left: 2px; } .skc .slots button.on { background: #6a5a20; border-color: #ffd06088; }
.rules { margin-top: 10px; padding: 9px 12px; border-radius: 8px; background: #2a2440aa; font-size: 12px; line-height: 1.55; }
.capbar { height: 10px; border-radius: 5px; background: #0008; overflow: hidden; display: flex; margin: 6px 0 2px; }
#scav { width: min(520px, 94vw); padding: 16px 18px; }
.sgrid4 { display: grid; grid-template-columns: repeat(4, 74px); gap: 8px; justify-content: center; margin: 12px 0; }
.sgrid4 .cell { width: 74px; height: 74px; border-radius: 10px; display: grid; place-items: center; position: relative; font: 800 22px system-ui; cursor: pointer; transition: transform .1s; user-select: none; }
.sgrid4 .cell.hid { background: radial-gradient(circle at 40% 35%, #5a6a3a, #2a3220); border: 1px solid #ffffff1a; }
.sgrid4 .cell.hid:hover { transform: scale(1.06); border-color: #e8ff9a88; }
.sgrid4 .cell.hid::after { content: '🍂'; font-size: 26px; opacity: .55; }
.sgrid4.den .cell.hid { background: radial-gradient(circle at 40% 35%, #5a4a3a, #2a2018); } .sgrid4.den .cell.hid::after { content: '🪨'; }
.sgrid4.cache .cell.hid { background: radial-gradient(circle at 40% 35%, #6a5a40, #302818); } .sgrid4.cache .cell.hid::after { content: '📦'; }
.sgrid4.log .cell.hid::after { content: '🪵'; }
.sgrid4 .cell.hint { box-shadow: 0 0 0 2px #ffe07088, 0 0 14px #ffe07066; animation: rustle .5s infinite alternate; }
.sgrid4 .cell.buzz { box-shadow: 0 0 0 2px #ff605088; } .sgrid4 .cell.buzz::before { content: '〰'; position: absolute; top: 2px; right: 6px; font-size: 12px; color: #ff8070; }
@keyframes rustle { from { transform: rotate(-2deg); } to { transform: rotate(2deg); } }
.sgrid4 .cell.open { background: #00000055; border: 1px solid #ffffff10; cursor: default; color: #9ab; }
.sgrid4 .cell.find { background: radial-gradient(#4a5a2a, #20280f); } .sgrid4 .cell.find.rare { box-shadow: 0 0 14px #ffd06088; }
.sgrid4 .cell.find b { position: absolute; right: 5px; bottom: 2px; font-size: 11px; color: #fff; }
.sgrid4 .cell.hz { background: #5a1a14; } .sgrid4 .cell.n1 { color: #8fe07a; } .sgrid4 .cell.n2 { color: #ffd060; } .sgrid4 .cell.n3, .sgrid4 .cell.n4 { color: #ff9060; }
#streak { position: fixed; left: 50%; top: 58%; transform: translateX(-50%); z-index: 6; font: 900 18px Georgia, serif; color: #ffb040; text-shadow: 0 0 10px #ff6000, 0 1px 2px #000; pointer-events: none; opacity: 0; transition: opacity .4s; letter-spacing: 2px; }
#streak.on { opacity: 1; }
`;
const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
const CAT_N = { innate: 'Innate', trade: 'Trades', disc: 'Disciplines' };

const _init = UI.init;
UI.init = function () {
  _init.call(this);
  const sc = document.createElement('div'); sc.id = 'scav'; sc.className = 'ppanel hidden'; document.body.appendChild(sc);
  sc.addEventListener('click', e => this.scavClick(e));
  const sk = document.createElement('div'); sk.id = 'streak'; document.body.appendChild(sk);
  $('skills').addEventListener('click', e => this.skillsClick(e));
  this.skTab = 'trade';
};

Object.assign(UI, {
  // ------------------------------------------------------- skills panel ---
  renderSkills() {
    const c = this.c; if (!c) return;
    const tab = this.skTab || 'trade';
    let h = `<button class="x">×</button><h2>📜 Skills</h2><div class="dim" style="margin-top:3px">No classes and no XP: you get better at what you actually do. Every meaningful action has a chance to raise its skill by a point. Easy tasks stop teaching you once your skill passes them.</div>`;
    h += `<div class="sktabs">${['innate', 'trade', 'disc'].map(k => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${CAT_N[k]}</button>`).join('')}</div>`;
    if (tab === 'disc') h += this.discHTML(c);
    else {
      h += `<div class="sklist">`;
      for (const k of SKILL_LIST) {
        const S = SKILLS[k]; if (S.cat !== tab) continue;
        if (S.soon) { h += `<div class="skc soon"><h3><span>${S.icon} ${S.n}</span><span class="dim">coming soon</span></h3><div class="dim" style="margin-top:6px">${esc(S.desc)}</div></div>`; continue; }
        h += this.skillCard(c, k);
      }
      h += `</div>`;
      if (false) {
        const inv = c.inv, g = (k, label) => inv[k] ? `<div class="g">${icon(k, 22)} <span><b>${esc(IT[k].n)}</b><br><span class="dim">${esc(IT[k].desc || '')}</span></span></div>` : `<div class="g dim">${label}: none</div>`;
        h += g(inv.pick_steel ? 'pick_steel' : 'pick_iron', 'Pickaxe') + g(inv.jacket ? 'jacket' : 'armor_leather', 'Body') + g('charm', 'Charm') + g('focus', 'Trinket') + (inv.rod ? g('rod', 'Rod') : '') + `</div>`;
      }
    }
    $('skills').innerHTML = h;
  },
  skillCard(c, k) {
    const S = SKILLS[k], v = c.sk(k);
    return `<div class="skc"><h3><span style="color:${S.color}">${S.icon} ${S.n}</span><span class="v">${v}<small> / ${SKILL_MAX}</small></span></h3><div class="xb"><i style="width:${v}%;background:${S.color}"></i></div><div class="dim">${esc(S.desc)}</div>` +
      (S.perks && Object.keys(S.perks).length ? `<ul>${Object.entries(S.perks).map(([l, t]) => `<li class="${v >= +l ? 'on' : ''}">${l}: ${esc(t)}</li>`).join('')}</ul>` : '') + `</div>`;
  },
  discHTML(c) {
    const known = c.disc || [], sum = known.reduce((a, d) => a + c.sk(d), 0);
    let h = `<div class="rules"><b>Disciplines are combat powers, so they have limits.</b> You can follow at most <b>${DISC_KNOWN_MAX}</b>, they share a cap of <b>${DISC_CAP}</b> points (one master at 100 plus one at 50, or two at 75), and you have <b>4 ability slots</b> that you can't change mid-fight. You learn or forget a discipline while resting by a lit campfire. When you hit the cap, set a discipline to <b>fade</b> and it gives up points as another grows.` +
      `<div class="capbar">${known.map(d => `<i style="width:${100 * c.sk(d) / DISC_CAP}%;background:${SKILLS[d].color}"></i>`).join('')}</div><span class="dim">${sum} / ${DISC_CAP} discipline points · ${known.length}/${DISC_KNOWN_MAX} known · ${c.cozy ? '<span class="good">🔥 by the fire: you can learn or forget</span>' : 'rest by a lit campfire to learn or forget'}${c.inCombat ? ' · <span class="bad">in combat: slots locked</span>' : ''}</span></div><div class="sklist">`;
    for (const d of DISC_LIST) {
      const S = SKILLS[d], v = c.sk(d), has = known.includes(d);
      h += `<div class="skc" style="${has ? `border-color:${S.color}88` : ''}"><h3><span style="color:${S.color}">${S.icon} ${S.n}</span>${has ? `<span class="v">${v}<small> / ${SKILL_MAX}</small></span>` : '<span class="dim">not learned</span>'}</h3>`;
      if (has) h += `<div class="xb"><i style="width:${v}%;background:${S.color}"></i></div>`;
      h += `<div class="dim">${esc(S.desc)}</div><div style="margin:4px 0;color:#bcd">${esc(S.passive)}</div>`;
      for (const id of discAbils(d)) {
        const A = ABILITIES[id], ok = has && v >= A.at, slot = SLOT_KEYS.find(k => c.load && c.load[k] === id);
        h += `<div class="ab ${ok ? '' : 'lock'}" title="${esc(A.desc)}"><span class="ic2">${A.icon}</span><span><b>${A.n}</b> <span class="dim">· ${A.at ? 'at ' + A.at : 'start'}${A.ult ? ' · mastery' : ''}</span></span><span class="slots">${ok ? (A.ult ? ['B'] : ['Z', 'X', 'G']).map(k => `<button data-slot="${k}" data-ab="${id}" class="${slot === k ? 'on' : ''}">${k}</button>`).join('') : ''}</span></div>`;
      }
      if (d === 'elementalism' && has) h += `<div class="dim" style="margin-top:4px">Elementals: ${EL_LIST.map(el => `<span style="color:${v >= EL_AT[el] ? ELEMENTS[el].color : '#556'}">${ELEMENTS[el].icon} ${ELEMENTS[el].short}${v >= EL_AT[el] ? '' : ' (' + EL_AT[el] + ')'}</span>`).join(' · ')}</div>`;
      h += `<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">`;
      if (has) h += `<button data-fade="${d}" class="${c.fade === d ? 'on' : ''}" title="When your disciplines are at the cap, a fading discipline loses a point each time another gains one">${c.fade === d ? '▼ Fading' : 'Set to fade'}</button><button data-forget="${d}" ${c.cozy ? '' : 'disabled'}>Forget</button>`;
      else if (S.magic) {
        const k = S.magic, own = Object.keys(c.inv).some(i => qBase(i) === k);
        h += `<span class="dim" style="align-self:center">✦ Magic: wear ${icon(k, 16)} <b>${esc(IT[k].n)}</b> to attune${own ? ' (you have one: press I)' : RECIPES[k] ? ' (craft one at a workbench)' : ''}.</span>`;
      }
      else {
        const cost = Object.entries(S.learn), afford = cost.every(([k, n]) => (c.inv[k] || 0) >= n);
        h += `<button class="go" data-learn="${d}" ${c.cozy && afford && known.length < DISC_KNOWN_MAX ? '' : 'disabled'}>Learn</button><span class="dim" style="align-self:center">${cost.map(([k, n]) => `${icon(k, 16)} <span class="${(c.inv[k] || 0) >= n ? '' : 'bad'}">${n} ${esc(IT[k].n)}</span>`).join(' ')}</span>`;
      }
      h += `</div></div>`;
    }
    return h + `</div>`;
  },
  skillsClick(e) {
    const c = this.c, t = e.target; if (!c) return;
    const b = t.closest('[data-tab],[data-slot],[data-learn],[data-forget],[data-fade]'); if (!b) return;
    if (b.dataset.tab) { this.skTab = b.dataset.tab; return this.renderSkills(); }
    if (b.dataset.slot) { const cur = c.load && c.load[b.dataset.slot] === b.dataset.ab; c.send({ t: 'slot', k: b.dataset.slot, ab: cur ? null : b.dataset.ab }); }
    if (b.dataset.learn) c.send({ t: 'learn', d: b.dataset.learn });
    if (b.dataset.forget && confirm(`Forget ${SKILLS[b.dataset.forget].n}? All of its points are lost.`)) c.send({ t: 'forget', d: b.dataset.forget });
    if (b.dataset.fade) c.send({ t: 'fade', d: b.dataset.fade });
  },

  // ---------------------------------------------- careful search (scav) ---
  openScav(x, y, kind) {
    this.scavS = { x, y, kind, data: null };
    $('scav').classList.remove('hidden'); this.unlock();
    $('scav').innerHTML = `<h2>🧺 ${esc(SCAV_KINDS[kind].n)}</h2><div class="dim">…</div>`;
  },
  closeScav() { if (this.scavS && this.c) this.c.send({ t: 'scav_take' }); },
  scavData(m) {
    if (!this.scavS) this.openScav(0, 0, m.kind);
    const prev = this.scavS.data; this.scavS.data = m;
    if (prev && m.found > prev.found) SFX.play('discover', 0.6);
    else if (prev && !m.hz) SFX.play('pick', 0.4);
    if (m.hz) { SFX.play('alert2'); Render.shake(0.3); }
    this.renderScav();
  },
  scavEnd(m) {
    const was = !!this.scavS; this.scavS = null;
    setTimeout(() => { if (!this.scavS) { $('scav').classList.add('hidden'); if (was) this.relock(); } }, 900);
    const items = Object.entries(m.haul || {});
    if (items.length) this.toast(`${m.all ? 'Found everything' : 'Found'}: ${items.map(([k, n]) => `${IT[k].n} ×${n}`).join(', ')}`, 'good');
    else this.toast('Nothing worth taking here.');
  },
  renderScav() {
    const s = this.scavS, m = s && s.data; if (!m) return;
    const c = this.c, K = SCAV_KINDS[m.kind], v = c.sk('scavenging');
    let h = `<button class="x" data-act="take">×</button><h2>🧺 ${esc(K.n)} <span class="dim" style="font:12px system-ui">Scavenging ${v}</span></h2>`;
    h += `<div class="dim" style="margin-top:4px">Turn over a spot to dig. An empty spot shows <b>how many finds are hidden next to it</b>, including diagonally.${K.hz ? ` Watch out for <span class="bad">${esc(K.hzN)}</span>: it ends the search.` : ''}</div>`;
    h += `<div style="display:flex;justify-content:space-between;margin-top:8px;font-size:13px"><span>Digs left: <b class="gold">${'⛏'.repeat(m.digs)}</b></span><span>Found <b>${m.found}</b> / ${m.finds}</span></div>`;
    h += `<div class="sgrid4 ${m.kind}">` + m.grid.map((g, k) => {
      if (g === -1 || g === -2 || g === -3) return `<div class="cell hid ${g === -2 ? 'hint' : ''} ${g === -3 ? 'buzz' : ''}" data-k="${k}"></div>`;
      if (g === 'hz') return `<div class="cell open hz">${K.hz > 1 ? '🐾' : '🐝'}</div>`;
      if (Array.isArray(g)) return `<div class="cell open find ${g[2] ? 'rare' : ''}">${icon(ITEM_LIST[g[0]], 34)}<b>×${g[1]}</b></div>`;
      return `<div class="cell open n${g}">${g || ''}</div>`;
    }).join('') + `</div>`;
    h += `<div class="dim" style="font-size:11px;text-align:center">${v < 30 ? 'Scavenging 30: a rustle hints at one find · ' : ''}${v < 60 && K.hz ? 'Scavenging 60: hazards buzz' : ''}</div>`;
    h += `<div class="dim" style="font-size:11px;margin-top:6px">HAUL</div><div class="haul">${Object.keys(m.haul).length ? this.stack(m.haul) : '<span class="dim">nothing yet</span>'}</div>`;
    h += `<div style="display:flex;gap:8px;margin-top:12px;justify-content:flex-end"><button class="go" data-act="take">Take what you found</button></div>`;
    $('scav').innerHTML = h;
  },
  scavClick(e) {
    const c = this.c, t = e.target.closest('[data-k],[data-act]'); if (!t || !this.scavS) return;
    if (t.dataset.k != null) c.send({ t: 'scav_dig', k: +t.dataset.k });
    else if (t.dataset.act === 'take') { if (this.scavS.data) this.closeScav(); else { this.scavS = null; $('scav').classList.add('hidden'); this.relock(); } }
  },

  // -------------------------------------------------------- vein streak ---
  streak(n, lost) {
    const el = $('streak'); if (!el) return;
    clearTimeout(this._stT);
    if (lost) { el.textContent = `Streak lost (×${lost})`; el.style.color = '#aab'; el.classList.add('on'); this._stT = setTimeout(() => el.classList.remove('on'), 1200); return; }
    if (n < 2) return;
    el.style.color = ''; el.textContent = `⛏ VEIN STREAK ×${n}${n >= 3 ? ' — bonus ore!' : ''}`;
    el.classList.add('on'); this._stT = setTimeout(() => el.classList.remove('on'), 2500);
  },
});

// escape closes the scav panel; inventory updates refresh the skills panel
const _esc = UI.escapeMore;
UI.escapeMore = function () { if (this.scavS) { this.closeScav(); if (!this.scavS.data) { this.scavS = null; $('scav').classList.add('hidden'); } return true; } return _esc ? _esc.call(this) : false; };
const _inv = UI.invChanged;
UI.invChanged = function () { _inv.call(this); if (!$('skills').classList.contains('hidden') && this.skTab === 'disc') this.renderSkills(); };
const _frame = UI.frame;
UI.frame = function () {
  _frame.call(this);
  const c = this.c; if (!c || !c.ready) return;
  if (this.scavS) { const d = dist(c.px, c.py, this.scavS.x + 0.5, this.scavS.y + 0.5); if (this.scavS.x && d > 6) this.closeScav(); }
  // keep "by the fire" / "in combat" fresh on the disciplines tab
  const sig = `${c.cozy}|${c.inCombat}`;
  if (sig !== this._discSig) { this._discSig = sig; if (!$('skills').classList.contains('hidden') && this.skTab === 'disc') this.renderSkills(); }
};
})();
