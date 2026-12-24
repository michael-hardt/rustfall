// ============================================================================
// DOM user interface: HUD, crafting, machine panels, chat, toasts, overlays.
// ============================================================================
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CATS = [
  ['Survival', ['campfire', 'workbench', 'rod']],
  ['Materials', ['gear', 'wire', 'ammo', 'medkit']],
  ['Workbench', ['pick_iron', 'pick_steel', 'armor_leather', 'jacket', 'fur_hat', 'headlamp', 'gloves', 'boots', 'pack_hide', 'pack_frame', 'compass', 'charm', 'focus', 'quartz', 'scrap_ammo']],
  ['Logistics', ['belt', 'grabber', 'chest']],
  ['Production', ['furnace', 'drill', 'assembler', 'greenhouse']],
  ['Power', ['generator', 'pylon', 'lamp']],
  ['Defense', ['wall', 'steel_wall', 'turret', 'tesla', 'blaster']],
  ['Radio', ['beacon']],
];
const fmtTime = s => { s = Math.max(0, Math.ceil(s)); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };
const icon = (k, sz = 36) => `<img class="ic" src="${Draw2D.icon(k)}" width="${sz}" height="${sz}" alt="">`;

const UI = {
  c: null,
  init() {
    $('craftbtn').onclick = () => this.toggleCraft();
    $('helpbtn').onclick = () => this.toggle('help');
    $('helpclose').onclick = () => this.toggle('help', false);
    $('craftclose').onclick = () => this.toggleCraft(false);
    $('mclose').onclick = () => this.closeMachine();
    $('ovbtn').onclick = () => $('overlay').classList.add('hidden');
    $('chatin').addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') { const t = e.target.value.trim(); if (t && this.c) this.c.send({ t: 'chat', text: t }); e.target.value = ''; e.target.blur(); }
      if (e.key === 'Escape') { e.target.value = ''; e.target.blur(); }
    });
    $('recipes').addEventListener('click', e => this.recipeClick(e));
    $('recipes').addEventListener('contextmenu', e => { e.preventDefault(); this.recipeClick(e, true); });
    $('recipes').addEventListener('mousemove', e => this.recipeHover(e));
    $('recipes').addEventListener('mouseleave', () => $('rtip').classList.add('hidden'));
    $('invgrid').addEventListener('click', e => this.invClick(e));
    $('queue').addEventListener('click', () => this.c && this.c.send({ t: 'cancel' }));
    $('hotbar').addEventListener('click', e => {
      const s = e.target.closest('[data-k]'); if (!s || !this.c) return;
      const k = s.dataset.k;
      if (k === '_tool') { this.c.key('KeyQ', true, {}); this.c.keys.KeyQ = false; return; }
      this.c.sel = this.c.sel === k ? null : k; this.invChanged();
    });
    $('machine').addEventListener('click', e => this.machineClick(e));
    $('roomcode').onclick = () => { navigator.clipboard?.writeText($('roomcode').dataset.code || ''); this.toast('Room code copied!'); };
    this.miniCtx = $('minimap').getContext('2d');
  },
  typing() { return document.activeElement === $('chatin'); },
  anyPanel() { return ['craft', 'machine', 'help', 'summon', 'cook', 'salv', 'skills', 'scav', 'char'].some(id => $(id) && !$(id).classList.contains('hidden')); },
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); },
  relock() { if (TOUCH.on) return; if (!this.anyPanel() && !document.pointerLockElement && this.c && this.c.ready) { try { const r = $('game').requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { } } },
  pickup(text) {
    const el = document.createElement('div'); el.className = 'pick'; el.textContent = text;
    $('picks').appendChild(el); setTimeout(() => el.remove(), 900);
    while ($('picks').children.length > 4) $('picks').firstChild.remove();
  },
  toggle(id, on) { const el = $(id); el.classList.toggle('hidden', on === undefined ? !el.classList.contains('hidden') : !on); if (!el.classList.contains('hidden')) this.unlock(); else this.relock(); },
  toggleCraft(on) { this.toggle('craft', on); if (!$('craft').classList.contains('hidden')) this.renderCraft(); },
  escape() {
    if (!$('machine').classList.contains('hidden')) return this.closeMachine();
    if (!$('craft').classList.contains('hidden')) return this.toggleCraft(false);
    if (!$('help').classList.contains('hidden')) return this.toggle('help', false);
    if (!$('summon').classList.contains('hidden')) return this.toggle('summon', false);
    if (this.escapeMore) return this.escapeMore();
  },
  onWelcome(c) {
    this.c = c;
    $('lobby').classList.add('hidden'); $('hud').classList.remove('hidden');
    $('overlay').classList.add('hidden');
    this.closeMachine();
    this.invChanged(); this.playersChanged(); this.renderObjectives();
  },
  setRoom(code) {
    const el = $('roomcode');
    if (!code) { el.classList.add('hidden'); return; }
    el.dataset.code = code; el.classList.remove('hidden');
    el.innerHTML = `Room code <b>${esc(code)}</b> <span>click to copy</span>`;
  },

  // ------------------------------------------------------------- toasts ---
  toast(text, kind) {
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = text;
    $('toasts').appendChild(el);
    setTimeout(() => el.classList.add('fade'), kind === 'big' ? 5000 : 3200);
    setTimeout(() => el.remove(), kind === 'big' ? 5800 : 4000);
    while ($('toasts').children.length > 6) $('toasts').firstChild.remove();
  },
  chat(name, color, text) {
    const el = document.createElement('div');
    const n = document.createElement('b'); n.textContent = name + ': '; n.style.color = color;
    el.appendChild(n); el.appendChild(document.createTextNode(text));
    $('chatlog').appendChild(el);
    while ($('chatlog').children.length > 8) $('chatlog').firstChild.remove();
    el.style.animation = 'fadeout 14s forwards';
  },
  hurt() { const f = $('hurt'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); },
  died() { this.overlay('You were overwhelmed', 'Respawning at camp…', false); },
  respawned() { $('overlay').classList.add('hidden'); },
  overlay(title, text, btn, cls) {
    $('overlay').className = cls || '';
    $('ovtitle').textContent = title; $('ovtext').textContent = text;
    $('ovbtn').classList.toggle('hidden', !btn);
  },
  milestone(id) {
    const m = DEFS.milestones.find(m => m.id === id);
    if (m) this.toast('✔ Objective complete: ' + m.text, 'good');
    this.renderObjectives();
  },
  renderObjectives() {
    const c = this.c; if (!c) return;
    const left = DEFS.milestones.filter(m => !c.miles.has(m.id));
    $('objectives').innerHTML = `<div class="oh">Objectives <span>${DEFS.milestones.length - left.length}/${DEFS.milestones.length}</span></div>` +
      left.slice(0, 3).map((m, i) => `<div class="obj ${i ? 'dim' : ''}">${i ? '○' : '▸'} ${esc(m.text)}</div>`).join('') +
      (left.length ? '' : '<div class="obj">★ You escaped! Keep building.</div>');
  },
  playersChanged() {
    const c = this.c; if (!c) return;
    $('plist').innerHTML = [...c.players.values()].map(p => `<div><i style="background:${esc(p.color)}"></i>${esc(p.name)}${p.id === c.me ? ' (you)' : ''}</div>`).join('');
  },

  // --------------------------------------------------------- inventory ---
  invChanged() {
    const c = this.c; if (!c) return;
    const hb = c.hotbar();
    let h = `<div class="slot tool ${c.tool ? 'sel' : ''}" data-k="_tool" title="Q: switch tool">${icon(c.tool ? 'blaster' : 'gear', 30)}<span class="cnt">${c.tool ? (c.clip + '/' + (c.inv.ammo || 0)) : ''}</span><span class="key">Q</span><span class="lbl">${c.tool ? 'Rifle' : 'Axe'}</span></div>`;
    hb.forEach((k, i) => {
      if (i > 9) return;
      h += `<div class="slot ${c.sel === k ? 'sel' : ''}" data-k="${k}" title="${esc(IT[k].n)}">${icon(k, 30)}<span class="cnt">${c.inv[k]}</span><span class="key">${(i + 1) % 10}</span></div>`;
    });
    if (!hb.length) h += `<div class="hint">Craft buildings with <b>${TOUCH.on ? '☰ → Craft' : 'C'}</b> — they appear here</div>`;
    $('hotbar').innerHTML = h;
    if (!$('craft').classList.contains('hidden')) this.renderCraft();
    if (this.insp) this.machineData(this.insp, true);
  },
  canCraft(r, n = 1) { const inv = this.c.inv; return Object.keys(r.in).every(k => (inv[k] || 0) >= r.in[k] * n); },
  maxCraft(r) { let n = 999; const ns = this.c.nearSt || {}; for (const k in r.in) n = Math.min(n, Math.floor(((this.c.inv[k] || 0) + (ns[k] || 0)) / r.in[k])); return n; },
  renderCraft() {
    const c = this.c; if (!c) return;
    let h = '';
    for (const [cat, ids] of CATS) {
      h += `<div class="cat">${cat}</div><div class="rgrid">`;
      for (const id of ids) {
        const r = RECIPES[id], ok = this.canCraft(r), out = Object.keys(r.out)[0], n = r.out[out];
        const st = !this.stationOk(r);
        h += `<div class="rcard ${ok && !st ? 'ok' : ''} ${st ? 'needst' : ''}" data-r="${id}">${icon(r.rand ? 'geode' : out, 34)}${n > 1 ? `<span class="cnt">×${n}</span>` : ''}${ok && !st ? `<span class="mx">${this.maxCraft(r)}</span>` : ''}${r.st ? '<span class="stb">🔨</span>' : ''}</div>`;
      }
      h += '</div>';
    }
    h += `<div class="cat">Assembler only</div><div class="rgrid"><div class="rcard" data-r="circuit">${icon('circuit', 34)}</div></div>`;
    $('recipes').innerHTML = h;
    const inv = Object.keys(c.inv).sort((a, b) => ITEM_IDX[a] - ITEM_IDX[b]);
    $('invgrid').innerHTML = inv.map(k => `<div class="islot ${IT[k].food || IT[k].heal ? 'food' : ''} ${IT[k].b ? 'bld' : ''} ${IT[k].gourmet ? 'gourmet' : ''}" data-k="${k}" title="${esc(IT[k].n)}${IT[k].food ? ' — click to eat' : IT[k].b ? ' — click to place' : ''}">${icon(k, 30)}<span class="cnt">${c.inv[k]}</span></div>`).join('') || '<div class="hint">Empty. Hold left-click on trees, rocks and ore to gather.</div>';
    $('queue').innerHTML = c.queue.length ? `Crafting: ${c.queue.slice(0, 12).map(id => icon(Object.keys(RECIPES[id].out)[0], 22)).join('')}${c.queue.length > 12 ? ' +' + (c.queue.length - 12) : ''} <span>(click to cancel last)</span><div class="qbar"><i style="width:${(c.ct * 100) | 0}%"></i></div>` : '';
  },
  recipeClick(e, right) {
    const el = e.target.closest('[data-r]'); if (!el) return;
    const r = RECIPES[el.dataset.r];
    if (r.machine) return this.toast('Circuits can only be made in an Assembler. Build one, power it, and pick the recipe.');
    const n = right ? this.maxCraft(r) : e.shiftKey ? 5 : 1;
    if (!this.canCraft(r)) return this.toast('Missing ingredients', 'bad');
    if (!this.stationOk(r)) return this.toast(`Stand near a ${BD[r.st].n} to craft this.`, 'bad');
    this.c.send({ t: 'craft', recipe: r.id, n: Math.max(1, n) });
    SFX.play('blip', 0.5);
  },
  recipeHover(e) {
    const el = e.target.closest('[data-r]'), tip = $('rtip');
    if (!el) { tip.classList.add('hidden'); return; }
    const r = RECIPES[el.dataset.r], out = Object.keys(r.out)[0], ns = this.c.nearSt || {}, inv = Object.assign({}, this.c.inv); for (const k in ns) inv[k] = (inv[k] || 0) + ns[k];
    const desc = r.rand ? 'Crack a geode open at the workbench: 2–3 random finds — quartz, gold, ore, and sometimes an Elemental Shard.' : BD[out] ? BD[out].desc : IT[out].desc ? IT[out].desc : out === 'blaster' ? 'Ranged weapon. Uses rifle ammo (1 ammo = 10 shots). Press Q to equip.' : out === 'medkit' ? 'Restores 50 health (F to use when hurt).' : out === 'ammo' ? 'For the blaster and gun turrets.' : '';
    tip.innerHTML = `<b>${esc(IT[out].n)}${r.out[out] > 1 ? ' ×' + r.out[out] : ''}</b> <span class="t">${r.time}s</span>` +
      `<div class="ings">${Object.keys(r.in).map(k => `<div class="${(inv[k] || 0) >= r.in[k] ? '' : 'miss'}">${icon(k, 18)} ${r.in[k]} ${esc(IT[k].n)} <span>(${inv[k] || 0})</span></div>`).join('')}</div>` +
      (desc ? `<div class="desc">${esc(desc)}</div>` : '') + (r.st ? `<div class="desc ${this.stationOk(r) ? 'good' : 'bad'}">🔨 Needs a ${BD[r.st].n} within 5 tiles</div>` : '') + `<div class="desc dim">${r.machine ? 'Assembler only' : 'Click: 1 · Shift: 5 · Right-click: max'}</div>`;
    tip.classList.remove('hidden');
    const rect = $('craft').getBoundingClientRect();
    tip.style.left = (e.clientX - rect.left + 16) + 'px'; tip.style.top = (e.clientY - rect.top + 10) + 'px';
  },
  invClick(e) {
    const el = e.target.closest('[data-k]'); if (!el) return;
    const k = el.dataset.k, c = this.c;
    if (IT[k].food || IT[k].heal) c.send({ t: 'use', item: k });
    else if (IT[k].b) { c.sel = k; this.toggleCraft(false); this.invChanged(); }
    else if (k === 'blaster') { c.tool = 1; this.invChanged(); }
  },

  // ----------------------------------------------------------- machines ---
  openMachine(b) {
    this.mb = b; this.insp = null; this.sig = null;
    this.c.send({ t: 'inspect', id: b.id });
    $('machine').classList.remove('hidden');
    this.unlock();
    $('mbody').innerHTML = '<div class="hint">…</div>';
    $('mtitle').innerHTML = `${icon(b.t === 'pod' ? 'chest' : b.t, 28)} ${esc(BD[b.t].n)}`;
  },
  closeMachine() {
    if (this.mb && this.c) this.c.send({ t: 'inspect', id: null });
    const was = this.mb; this.mb = null; this.insp = null;
    $('machine').classList.add('hidden');
    if (was) this.relock();
  },
  machineData(m, force) {
    const b = this.mb, c = this.c;
    if (!b || m.id !== b.id) return;
    this.insp = m;
    const [cx, cy] = bcenter(b);
    if (dist(c.px, c.py, cx, cy) > T.reach + 3) { this.closeMachine(); return; }
    const status = this.status(b, m);
    $('mstatus').innerHTML = `<span class="${status[1]}">${status[0]}</span> <span class="hp">HP ${Math.ceil(m.hp)}/${BD[b.t].hp}</span>`;
    $('mprog').style.width = ((b.t === 'beacon' ? m.charge : b.t === 'generator' ? Math.min(1, m.burn / 20) : m.progress) * 100).toFixed(1) + '%';
    const sig = JSON.stringify([m.fuel, m.inp, m.out, m.store, m.recipe, m.ammo, m.rounds, m.activated, c.inv, (m.burn > 0) | 0]);
    if (sig === this.sig && !force) return;
    this.sig = sig;
    $('mbody').innerHTML = this.machineBody(b, m);
  },
  status(b, m) {
    const d = BD[b.t];
    if (b.t === 'beacon') return m.activated ? (m.power >= 0.999 ? [`Transmitting… ${(m.charge * 100).toFixed(1)}%`, 'good'] : [`Underpowered! ${(m.power * 150 | 0)}/150 power`, 'bad']) : ['Inactive', 'dim'];
    if (d.power && m.power <= 0) return ['No power — place a generator or pylon nearby', 'bad'];
    if (b.t === 'generator') return m.working ? [`Generating (load ${(m.progress * 100) | 0}%)`, 'good'] : m.burn > 0 || sumv(m.fuel) ? ['Idle — no machines drawing power', 'dim'] : ['Out of fuel — add wood or coal', 'bad'];
    if (b.t === 'furnace') {
      if (m.working) return ['Smelting', 'good'];
      if (!sumv(m.inp)) return ['Idle — add ore, meat, or iron plates', 'dim'];
      if (!sumv(m.fuel) && m.burn <= 0) return ['Needs fuel — add wood or coal', 'bad'];
      return ['Waiting', 'dim'];
    }
    if (b.t === 'assembler' && !m.recipe) return ['Choose a recipe below', 'bad'];
    if (b.t === 'drill') return m.working ? ['Mining', 'good'] : sumv(m.out) >= 5 ? ['Output blocked — belt it away or take it', 'bad'] : ['Nothing to mine here', 'bad'];
    if (b.t === 'turret') return m.ammo + m.rounds > 0 ? [`Armed: ${m.rounds} rounds + ${m.ammo} ammo`, 'good'] : ['No ammo!', 'bad'];
    if (d.power && m.power < 1) return [`Low power (${(m.power * 100) | 0}%)`, 'bad'];
    if (m.working) return ['Working', 'good'];
    if (b.t === 'assembler') return sumv(m.out) >= 10 ? ['Output full', 'bad'] : ['Waiting for ingredients', 'dim'];
    return ['', ''];
  },
  stack(o, take) {
    const ks = Object.keys(o || {});
    if (!ks.length) return '<span class="dim">empty</span>';
    return ks.map(k => `<span class="stk" ${take ? `data-take="${k}"` : ''} title="${esc(IT[k].n)}">${icon(k, 24)}<b>${o[k]}</b></span>`).join('');
  },
  insertBtns(b, list) {
    const inv = this.c.inv, have = list.filter(k => inv[k] > 0);
    if (!have.length) return '';
    return `<div class="ins">Insert: ${have.map(k => `<button data-ins="${k}" title="Insert ${esc(IT[k].n)} (shift: just 1)">${icon(k, 20)} ${inv[k]}</button>`).join('')}</div>`;
  },
  machineBody(b, m) {
    const d = BD[b.t];
    let h = `<div class="desc">${esc(d.desc)}</div>`;
    const fuels = ITEM_LIST.filter(k => IT[k].fuel);
    switch (b.t) {
      case 'furnace':
        h += `<div class="row"><label>Fuel</label>${this.stack(m.fuel)}</div><div class="row"><label>Input</label>${this.stack(m.inp)}</div>`;
        h += `<div class="row"><label>Output</label>${this.stack(m.out)} ${sumv(m.out) ? '<button data-act="takeout">Take</button>' : ''}</div>`;
        h += this.insertBtns(b, [...fuels, ...Object.keys(SMELT)]);
        h += `<div class="desc dim">Recipes: ore → plate · meat → steak · 3 iron plates → steel</div>`;
        break;
      case 'generator':
        h += `<div class="row"><label>Fuel</label>${this.stack(m.fuel)} <span class="dim">burning ${m.burn.toFixed(0)}s</span></div>` + this.insertBtns(b, fuels);
        break;
      case 'drill': case 'greenhouse':
        h += `<div class="row"><label>Output</label>${this.stack(m.out)} ${sumv(m.out) ? '<button data-act="takeout">Take</button>' : ''}</div>`;
        break;
      case 'assembler': {
        const r = RECIPES[m.recipe];
        h += `<div class="row"><label>Recipe</label><div class="rpick">${DEFS.recipes.map(x => `<span data-rec="${x.id}" class="${x.id === m.recipe ? 'on' : ''}" title="${esc(IT[Object.keys(x.out)[0]].n)}">${icon(Object.keys(x.out)[0], 24)}</span>`).join('')}</div></div>`;
        if (r) {
          h += `<div class="row"><label>Needs</label>${Object.keys(r.in).map(k => `<span class="stk">${icon(k, 24)}<b>${m.inp[k] || 0}/${r.in[k]}</b></span>`).join('')}</div>`;
          h += `<div class="row"><label>Output</label>${this.stack(m.out)} ${sumv(m.out) ? '<button data-act="takeout">Take</button>' : ''}</div>`;
          h += this.insertBtns(b, Object.keys(r.in));
        }
        break;
      }
      case 'turret':
        h += `<div class="row"><label>Ammo</label>${this.stack(m.ammo ? { ammo: m.ammo } : {})} <span class="dim">${m.rounds} rounds loaded</span></div>` + this.insertBtns(b, ['ammo']);
        break;
      case 'chest': case 'pod':
        h += `<div class="row"><label>Stored</label><div class="store">${this.stack(m.store, true)}</div></div><div class="dim">${sumv(m.store)}/${b.t === 'pod' ? 3000 : 500} · click an item to take it</div>`;
        h += `<div class="btns"><button data-act="deposit">Deposit materials</button><button data-act="takeall">Take all</button></div>`;
        break;
      case 'beacon':
        h += `<div class="row"><label>Charge</label><b>${(m.charge * 100).toFixed(1)}%</b></div>`;
        if (!m.activated) h += `<div class="btns"><button class="big" data-act="activate">CALL IN A SUPPLY DROP</button></div><div class="desc bad">Warning: while it transmits, the signal draws every predator and raider nearby in waves. A call takes 4 minutes at 150 power (2 steam generators); when a pilot answers, two supply crates come down nearby. You can call again as often as you like.</div>`;
        else h += `<div class="desc dim">Transmitting… hold the mast until a pilot answers.</div>`;
        break;
    }
    if (b.t !== 'chest' && b.t !== 'pod' && b.t !== 'beacon' && (sumv(m.fuel) + sumv(m.inp) + sumv(m.out) + (m.ammo || 0)) > 0)
      h += `<div class="btns"><button data-act="takeall" class="dim">Empty machine</button></div>`;
    if (b.t !== 'pod') h += `<div class="desc dim">Right-click the building to pick it up (contents go to your inventory).${d.rot ? ' R to rotate.' : ''}</div>`;
    return h;
  },
  machineClick(e) {
    const c = this.c, b = this.mb; if (!b) return;
    const t = e.target.closest('[data-ins],[data-act],[data-rec],[data-take]'); if (!t) return;
    if (t.dataset.ins) c.send({ t: 'insert', id: b.id, item: t.dataset.ins, n: e.shiftKey ? 1 : 999 });
    else if (t.dataset.rec) { c.send({ t: 'recipe', id: b.id, recipe: t.dataset.rec }); c.lastRecipe = t.dataset.rec; }
    else if (t.dataset.take) c.send({ t: 'take', id: b.id, what: 'store', item: t.dataset.take });
    else switch (t.dataset.act) {
      case 'takeout': c.send({ t: 'take', id: b.id, what: 'out' }); break;
      case 'takeall': c.send({ t: 'take', id: b.id, what: 'all' }); break;
      case 'deposit': c.send({ t: 'deposit', id: b.id }); break;
      case 'activate': c.send({ t: 'activate', id: b.id }); break;
    }
    SFX.play('blip', 0.4);
  },

  // -------------------------------------------------------------- frame ---
  frame() {
    const c = this.c; if (!c || !c.ready) return;
    $('hpbar').style.width = (100 * c.hp / (c.maxhp || 100)) + '%'; $('hpval').textContent = Math.ceil(c.hp);
    $('hubar').style.width = c.hunger + '%'; $('huval').textContent = Math.ceil(c.hunger);
    $('hubar').parentElement.classList.toggle('warn', c.hunger < 25);
    $('hpbar').parentElement.classList.toggle('warn', c.hp < (c.maxhp || 100) * 0.3);
    if (this.classFrame) this.classFrame(c);
    const k = c.clock, night = k >= T.day;
    let txt;
    if (night) txt = `☾ Night ${c.night} · dawn in ${fmtTime(CYCLE - k)}`;
    else txt = `☀ Day ${c.night + 1} · nightfall in ${fmtTime(T.day - k)}`;
    $('clock').textContent = txt;
    $('clock').classList.toggle('night', night);
    $('clock').classList.toggle('soon', !night && T.day - k < 30);
    if (this.dead !== c.dead || c.dead) { this.dead = c.dead; }
    this.miniT = (this.miniT || 0) + 1;
    if (this.miniT % 6 === 0) Render.drawMinimap(this.miniCtx, $('minimap').width);
    if (this.mb && !c.buildings.has(this.mb.id)) this.closeMachine();
    if (!$('craft').classList.contains('hidden') && c.queue.length) { const q = document.querySelector('#queue .qbar i'); if (q) q.style.width = (c.ct * 100 | 0) + '%'; }
    const locked = !!document.pointerLockElement || TOUCH.on;
    $('lockhint').classList.toggle('hidden', locked || this.anyPanel() || c.dead || !!this.testMode);
    $('xhair').classList.toggle('hidden', !locked && !this.testMode);
    const mt = c.mine ? c.mine.t : 0;
    const M = c.mine;
    if (M && M.gs != null && mt > 0) {
      const a = mt * 360, g0 = M.gs * 360, g1 = (M.gs + M.gw) * 360, seg = [];
      const cut = (lo, hi, done, todo) => { if (Math.min(hi, a) > lo) seg.push(`${done} ${lo}deg ${Math.min(hi, a)}deg`); if (hi > Math.max(lo, a)) seg.push(`${todo} ${Math.max(lo, a)}deg ${hi}deg`); };
      cut(0, g0, '#7ff0d0', 'rgba(0,0,0,0.35)'); cut(g0, g1, M.glint ? '#fff6a0' : '#ffb020', M.glint ? '#fff6a0' : '#ffb020'); cut(g1, 360, '#7ff0d0', 'rgba(0,0,0,0.35)');
      $('xring').style.background = `conic-gradient(${seg.join(',')})`;
      $('xring').classList.toggle('glint', !!M.glint);
    } else { $('xring').style.background = mt > 0 ? `conic-gradient(#7ff0d0 ${mt * 360}deg, rgba(0,0,0,0.35) 0)` : 'transparent'; $('xring').classList.remove('glint'); }
    $('xhair').classList.toggle('hot', !!(c.targetE && EN[c.targetE.type].hostile));
    // world tooltip
    const tip = $('wtip');
    let t = '';
    const tx = Math.floor(c.mx), ty = Math.floor(c.my);
    const en = [...c.enemies.values()].find(e => dist(e.x, e.y, c.mx, c.my) < EN[e.type].r + 0.3);
    const pet = !en && c.pets && [...c.pets.values()].find(q => dist(q.x, q.y, c.mx, c.my) < ELEMENTS[q.el].r + 0.3);
    if (en) t = `<b${en.fl & 64 ? ' style="color:#ffd040"' : ''}>${en.fl & 64 ? '★ Legendary ' + ELITE_NAMES[en.type] : EN[en.type].n}</b> <span class="dim">${EN[en.type].hostile ? 'hostile' : EN[en.type].neutral ? (en.fl & 32 ? '<span class="bad">enraged!</span>' : 'neutral — fights back') : 'passive'} · ${(EN[en.type].xp || 0) * (en.fl & 64 ? 6 : 1)} XP${EN[en.type].meat ? ' · venison' : ''}</span>${this.petHint ? this.petHint(en) : ''}`;
    else if (pet) t = `<b style="color:${ELEMENTS[pet.el].color}">${ELEMENTS[pet.el].n}</b> <span class="dim">${esc((c.players.get(pet.owner) || {}).name || '')}'s elemental · ${pet.hp}%</span>`;
    else if (c.hoverB && !c.sel) {
      const b = c.hoverB, d = BD[b.t];
      t = `<b>${esc(d.n)}</b>${d.power && !(b.st[0] & 2) ? ' <span class="bad">no power</span>' : ''}<div class="dim">${b.t === 'belt' ? 'R rotate · right-click remove' : 'Click to open · right-click remove'}</div>`;
    } else if (inb(tx, ty) && !c.sel) {
      const r = c.res[ty * W + tx];
      if (r) t = this.resTip ? this.resTip(c, r, ty * W + tx, tx, ty) : `<b>${RES[r].n}</b>`;
      else if (c.terrain[ty * W + tx] >= TER.WATER) t = `<span class="dim">${DEFS.terrain[c.terrain[ty * W + tx]]}</span>${c.terrain[ty * W + tx] === TER.WATER ? `<div class="dim">${c.inv.rod ? (c.fishing ? '' : 'Click to cast your line') : 'Craft a Fishing Rod to fish here'}</div>` : ''}`;
    } else if (c.ghost) {
      t = `<b>${esc(BD[c.ghost.type].n)}</b><div class="dim">${c.ghost.ok ? (TOUCH.on ? 'Tap Place' : 'Click to place') : c.ghost.type === 'drill' ? 'Must go on ore, coal, stone or gold' : 'Cannot place here'}${TOUCH.on ? '' : (BD[c.ghost.type].rot ? ' · R rotate' : '') + ' · Esc cancel'}</div>`;
    }
    if (t) { if (tip.innerHTML !== t) tip.innerHTML = t; tip.style.left = (innerWidth / 2 + 22) + 'px'; tip.style.top = (innerHeight / 2 + 14) + 'px'; tip.classList.remove('hidden'); }
    else tip.classList.add('hidden');
  },
};
