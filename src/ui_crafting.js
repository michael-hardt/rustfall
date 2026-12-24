// ============================================================================
// UI: professions — cooking (campfire panel + cooking minigame), salvage
// (push-your-luck panel), fishing overlay, skills panel, food buff HUD.
// ============================================================================
(() => {
const css = `
.ppanel { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 12; background: rgba(16,18,24,.96); border: 1px solid #ffffff22; border-radius: 12px; box-shadow: 0 20px 60px #000a; color: #e8e8ea; font: 13px system-ui, sans-serif; }
.ppanel h2 { margin: 0; font: 700 17px Georgia, serif; letter-spacing: .5px; display: flex; align-items: center; gap: 8px; }
.ppanel .x { position: absolute; right: 10px; top: 8px; background: none; border: 0; color: #aaa; font-size: 20px; cursor: pointer; }
.ppanel button { background: #2a3040; color: #eee; border: 1px solid #ffffff22; border-radius: 6px; padding: 6px 10px; cursor: pointer; font: inherit; }
.ppanel button:hover { background: #3a4458; } .ppanel button.go { background: #2f6a3a; border-color: #6fd08a66; font-weight: 700; } .ppanel button.go:hover { background: #3c8048; }
.ppanel button:disabled { opacity: .4; cursor: default; }
.ppanel .dim { color: #9aa; } .ppanel .good { color: #7fe39a; } .ppanel .bad { color: #ff8070; } .ppanel .gold { color: #ffd060; }
#cook { width: min(860px, 96vw); padding: 16px 18px; }
#cook .cols { display: grid; grid-template-columns: 1.25fr 1fr; gap: 16px; margin-top: 10px; }
#cook .fuel { display: flex; align-items: center; gap: 8px; margin-top: 6px; font-size: 12px; }
#cook .fuel .bar { width: 110px; height: 8px; background: #0008; border-radius: 4px; overflow: hidden; } #cook .fuel .bar i { display: block; height: 100%; background: linear-gradient(90deg,#ff6020,#ffc040); }
.pan { display: flex; gap: 10px; margin: 6px 0 10px; }
.pan .slot { width: 62px; height: 62px; border-radius: 50%; background: radial-gradient(#3a3a40, #1c1c20); border: 2px solid #555a; display: grid; place-items: center; cursor: pointer; position: relative; }
.pan .slot.empty { border-style: dashed; opacity: .6; } .pan .slot.lock { opacity: .25; cursor: default; }
.pan .slot:not(.empty):hover::after { content: '×'; position: absolute; right: 2px; top: -4px; color: #ff8070; font-size: 16px; }
.tray { display: flex; flex-wrap: wrap; gap: 6px; }
.tray .ing { position: relative; width: 46px; height: 46px; border-radius: 8px; background: #ffffff0d; border: 1px solid #ffffff18; display: grid; place-items: center; cursor: pointer; }
.tray .ing:hover { background: #ffffff1f; } .tray .ing.none { opacity: .25; cursor: default; }
.tray .ing b { position: absolute; right: 3px; bottom: 1px; font-size: 11px; text-shadow: 0 1px 2px #000; }
.preview { margin: 10px 0; padding: 9px 11px; border-radius: 8px; background: #ffffff0a; min-height: 40px; }
.tag { display: inline-block; padding: 1px 7px; border-radius: 10px; background: #ffffff14; font-size: 11px; margin-right: 4px; }
.book { max-height: 52vh; overflow: auto; padding-right: 4px; }
.book .rec { display: grid; grid-template-columns: 34px 1fr; gap: 8px; padding: 6px; border-radius: 7px; align-items: center; }
.book .rec.known { cursor: pointer; } .book .rec.known:hover { background: #ffffff10; }
.book .rec .nm { font-weight: 700; } .book .rec .ingr { display: flex; gap: 2px; align-items: center; margin-top: 2px; }
.book .rec.unk .nm { color: #889; font-style: italic; }
.cookstage canvas { width: 100%; max-width: 440px; border-radius: 10px; display: block; background: #120d0a; }
.meter { position: relative; height: 22px; border-radius: 6px; overflow: hidden; background: #0007; margin: 8px 0 4px; }
.meter .z { position: absolute; top: 0; bottom: 0; } .meter .needle { position: absolute; top: -3px; bottom: -3px; width: 3px; background: #fff; box-shadow: 0 0 6px #fff; }
.meter .lbls { position: absolute; inset: 0; display: flex; justify-content: space-between; align-items: center; padding: 0 6px; font-size: 10px; letter-spacing: 1px; color: #fffc; text-shadow: 0 1px 2px #000; pointer-events: none; }
.heat { display: flex; align-items: center; gap: 8px; margin: 8px 0; font-size: 12px; user-select: none; }
.heat .hb { flex: 1; height: 10px; border-radius: 5px; background: #0007; overflow: hidden; } .heat .hb i { display: block; height: 100%; background: linear-gradient(90deg, #ffb040, #ff4020); }
.prompt { min-height: 74px; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 4px; }
.prompt .big { font: 900 26px Georgia, serif; letter-spacing: 3px; color: #ffd060; text-shadow: 0 0 14px #ff8000; animation: pulse .35s infinite alternate; cursor: pointer; }
@keyframes pulse { from { transform: scale(1); } to { transform: scale(1.08); } }
.prompt .tb { width: 200px; height: 5px; background: #0008; border-radius: 3px; overflow: hidden; } .prompt .tb i { display: block; height: 100%; background: #ffd060; }
.season { position: relative; width: 260px; height: 16px; border-radius: 8px; background: #0008; } .season .sz { position: absolute; top: 0; bottom: 0; background: #7fe39a88; border-radius: 4px; } .season .mk { position: absolute; top: -4px; width: 4px; height: 24px; background: #fff; border-radius: 2px; }
.stir { display: flex; align-items: center; gap: 6px; font-size: 12px; } .stir .sb { width: 140px; height: 8px; border-radius: 4px; background: #0008; overflow: hidden; } .stir .sb i { display: block; height: 100%; background: #60c0ff; }
.fbk { font-weight: 700; height: 18px; }
.result { text-align: center; padding: 18px; } .result .stars { font-size: 36px; letter-spacing: 6px; color: #ffd060; text-shadow: 0 0 12px #ff9000; }
.result .dn { font: 700 20px Georgia, serif; margin: 6px 0; } .result .new { color: #ff90e0; font-weight: 800; letter-spacing: 2px; animation: pulse .4s infinite alternate; }
#salv { width: min(560px, 94vw); padding: 16px 18px; }
.stab { height: 16px; border-radius: 8px; background: #0008; overflow: hidden; margin: 8px 0 2px; } .stab i { display: block; height: 100%; transition: width .3s, background .3s; }
#salv.shaky { animation: shake .12s infinite; } @keyframes shake { 0% { transform: translate(-50%,-50%) translate(1px,0); } 50% { transform: translate(-50%,-50%) translate(-1px,1px); } 100% { transform: translate(-50%,-50%) translate(0,-1px); } }
#salv .cards { display: flex; gap: 10px; justify-content: center; margin: 12px 0; }
#salv .card { width: 120px; height: 140px; border-radius: 10px; background: linear-gradient(160deg,#3a3e46,#1e2026); border: 1px solid #ffffff22; cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: space-between; padding: 10px 6px; position: relative; transition: transform .12s; }
#salv .card:hover { transform: translateY(-4px); border-color: #ffd06088; } .card.rare { box-shadow: 0 0 14px #ffd06066; border-color: #ffd06099; }
#salv .card .sil { font-size: 34px; filter: grayscale(1) brightness(.75); } .card .risk { letter-spacing: 3px; font-size: 15px; } .card .risk.r1 { color: #7fe39a; } .card .risk.r2 { color: #ffc050; } .card .risk.r3 { color: #ff6050; }
#salv .card .spark { position: absolute; right: 6px; top: 4px; color: #ffd060; animation: pulse .5s infinite alternate; }
.haul { display: flex; flex-wrap: wrap; gap: 6px; min-height: 30px; padding: 6px; background: #ffffff08; border-radius: 8px; }
.last { height: 28px; display: flex; align-items: center; gap: 6px; justify-content: center; font-weight: 700; }
#fishui { position: fixed; right: 22%; top: 50%; transform: translateY(-50%); z-index: 9; display: flex; gap: 8px; align-items: stretch; pointer-events: none; font: 600 12px system-ui, sans-serif; color: #fff; text-shadow: 0 1px 3px #000; }
#fishui .lbl { position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); white-space: nowrap; margin-bottom: 8px; font-size: 13px; }
#fishui .lbl.bite { font: 900 26px Georgia, serif; color: #ffd060; animation: pulse .2s infinite alternate; }
#fishui .track { width: 34px; height: 260px; border-radius: 17px; background: linear-gradient(#2a5a8a99,#0a2a4a99); border: 2px solid #ffffff55; position: relative; overflow: hidden; }
#fishui .zone { position: absolute; left: 2px; right: 2px; border-radius: 12px; background: #7fe39a77; border: 2px solid #b0ffc0; }
#fishui .zone.in { background: #b0ffc0aa; }
#fishui .fsh { position: absolute; left: 50%; transform: translate(-50%, 50%); font-size: 20px; }
#fishui .prog { width: 10px; height: 260px; border-radius: 5px; background: #0008; position: relative; overflow: hidden; } #fishui .prog i { position: absolute; left: 0; right: 0; bottom: 0; background: linear-gradient(#ffe070,#ff9020); }
#fishui.waiting .track, #fishui.waiting .prog { opacity: .35; }
#skills { width: min(820px, 96vw); padding: 16px 18px; max-height: 88vh; overflow: auto; }
.sgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 10px; margin-top: 12px; }
.scard { border-radius: 10px; padding: 10px 12px; background: #ffffff0a; border: 1px solid #ffffff14; }
.scard.soon { opacity: .55; background: repeating-linear-gradient(135deg,#ffffff06 0 10px,#ffffff0c 10px 20px); }
.scard h3 { margin: 0; font-size: 15px; display: flex; justify-content: space-between; } .scard .xb { height: 6px; background: #0008; border-radius: 3px; overflow: hidden; margin: 6px 0; } .scard .xb i { display: block; height: 100%; }
.scard ul { margin: 6px 0 0; padding-left: 16px; font-size: 11.5px; } .scard li.on { color: #e8e8ea; } .scard li { color: #778; }
.gearrow { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; } .gearrow .g { display: flex; align-items: center; gap: 6px; padding: 5px 8px; border-radius: 8px; background: #ffffff0a; font-size: 12px; }
#fedbuff { font-size: 11px; color: #ffd9a0; margin-top: 3px; text-shadow: 0 1px 2px #000; min-height: 14px; }
#fedbuff b { color: #ffb050; } #fedbuff .cz { color: #ff9a50; margin-left: 6px; }
.rcard.needst { opacity: .55; } .rcard .stb { position: absolute; left: 2px; top: 0; font-size: 10px; }
.islot.gourmet { box-shadow: inset 0 0 0 2px #ffd060aa; }
#xring.glint { box-shadow: 0 0 14px #ffe060, 0 0 4px #fff; }
.pick.pxp { color: #9fd8ff; font-size: 12px; }
`;
const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);

const mk = (id, cls) => { const el = document.createElement('div'); el.id = id; el.className = (cls || '') + ' hidden'; document.body.appendChild(el); return el; };
const stars = q => '★'.repeat(q) + '☆'.repeat(3 - q);
const ingIcon = (k, s = 30) => icon(k, s);
const STYLE_N = { flip: 'Flip', stir: 'Stir', season: 'Season', delicate: 'Delicate' };
const fmt = s => `${(s / 60) | 0}:${String(Math.max(0, s | 0) % 60).padStart(2, '0')}`;

const _init = UI.init;
UI.init = function () {
  _init.call(this);
  mk('cook', 'ppanel'); mk('salv', 'ppanel'); mk('skills', 'ppanel');
  const f = mk('fishui');
  f.innerHTML = '<div class="lbl"></div><div class="track"><div class="zone"></div><div class="fsh">🐟</div></div><div class="prog"><i></i></div>';
  $('cook').addEventListener('click', e => this.cookClick(e));
  $('cook').addEventListener('mousedown', e => { if (e.target.closest('[data-stoke]')) this.cooking && (this.cooking.stokeBtn = true); });
  addEventListener('mouseup', () => { if (this.cooking) this.cooking.stokeBtn = false; });
  $('salv').addEventListener('click', e => this.salvClick(e));
  $('skills').addEventListener('click', e => { if (e.target.closest('.x')) this.toggleSkills(false); });
  const fb = document.createElement('div'); fb.id = 'fedbuff';
  $('bars').appendChild(fb);
};

Object.assign(UI, {
  // ----------------------------------------------------------- helpers ---
  stationOk(r) {
    if (!r.st || !this.c) return true;
    const c = this.c;
    for (const b of c.buildings.values()) if (b.t === r.st) { const [x, y] = bcenter(b); if (dist(x, y, c.px, c.py) <= 5) return true; }
    return false;
  },
  resTip(c, r, i, tx, ty) {
    const R = RES[r], far = dist(c.px, c.py, tx + 0.5, ty + 0.5) > T.mineReach + 0.5;
    const near = dist(c.px, c.py, tx + 0.5, ty + 0.5) <= 3.8;
    if (R.salv) { const K = SALV_KINDS[c.salv.get(i)] || SALV_KINDS.debris; return `<b>${K.n}</b> <span class="dim">· salvage · ${K.dif > c.sk('salvage') ? '<span class="good">teaches you</span>' : 'too easy to teach you'}</span><div class="dim">${near ? 'Hold click: quick search (safe) · <b>E</b>: careful search (more loot, rare parts)' : 'Move closer to search it'}</div>`; }
    if (R.bag) return `<b>Dropped Satchel</b><div class="dim">${near ? 'Hold click to pick it up' : 'Move closer to pick it up'}</div>`;
    if (R.scav) { const K = SCAV_KINDS[R.scav]; return `<b>${K.n}</b> <span class="dim">· scavenging · ${K.dif > c.sk('scavenging') ? '<span class="good">teaches you</span>' : 'too easy to teach you'}</span><div class="dim">${near ? 'Hold click: rummage · <b>E</b>: search carefully (more finds)' : 'Move closer to search it'}</div>`; }
    let t = `<b>${R.n}</b>${r === BERRY && c.berryEmpty[i] ? ' <span class="dim">(regrowing)</span>' : ''}`;
    if (R.tier && c.pickTier() < R.tier) return t + `<div class="bad">Needs ${R.tier === 1 ? 'an Iron' : 'a Steel'} Pickaxe</div>`;
    t += `<div class="dim">${far ? 'Move closer to gather' : 'Hold left-click to gather'}${R.drill ? ' · strike the glint for a critical hit' : ''}${R.forage || r === BERRY ? ' · cooking ingredient' : ''}</div>`;
    const dif = R.drill ? MINE_DIF[R.id] : (R.forage || r === BERRY) ? FORAGE_DIF[R.id] : 0, skn = R.drill ? 'mining' : 'scavenging';
    if (dif) t += `<div class="dim" style="font-size:11px">${SKILLS[skn].n} ${c.sk(skn)} · ${dif > c.sk(skn) ? `<span class="good">teaches you (up to ${dif})</span>` : 'too easy to teach you anything'}</div>`;
    return t;
  },
  escapeMore() {
    if (!$('cook').classList.contains('hidden')) return this.closeCook();
    if (!$('salv').classList.contains('hidden')) return this.closeSalv();
    if (!$('skills').classList.contains('hidden')) return this.toggleSkills(false);
  },
  profXP(k, n) {
    this.pxpAcc = this.pxpAcc || {};
    this.pxpAcc[k] = (this.pxpAcc[k] || 0) + n;
    clearTimeout(this.pxpT);
    this.pxpT = setTimeout(() => {
      for (const j in this.pxpAcc) { const el = document.createElement('div'); el.className = 'pick pxp'; el.textContent = `+${this.pxpAcc[j]} ${PROFS[j].n} XP`; $('picks').appendChild(el); setTimeout(() => el.remove(), 1100); }
      this.pxpAcc = {};
    }, 250);
  },
  profLevel(k, l) {
    const el = $('lvlup'); if (!el) return;
    const perk = PROFS[k].perks[l];
    el.innerHTML = `${PROFS[k].icon} ${PROFS[k].n.toUpperCase()} ${l}<small>${perk ? esc(perk) : 'Your skill grows.'}</small>`;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    this.profChanged();
  },
  profChanged() { if (!$('skills').classList.contains('hidden')) this.renderSkills(); if (this.cooking && this.cooking.phase === 'prep') this.renderCook(); },
  fed(m) {
    const F = FOOD_BUFFS[m.k];
    this.toast(`Well Fed — ${F.n}${m.g ? ' (gourmet)' : ''}: ${F.desc(m.v)} for ${fmt(m.dur)}`, 'good');
  },

  // --------------------------------------------------------- food HUD ---
  _fedFrame(c) {
    const el = $('fedbuff'); if (!el) return;
    let t = '';
    if (c.food) { const F = FOOD_BUFFS[c.food[0]]; t = `${F.icon} <b>${F.n}</b>${c.food[3] ? ' ★' : ''} ${fmt(c.food[1])}`; }
    if (c.cozy) t += `<span class="cz">🔥 Resting by the fire</span>`;
    if (el.innerHTML !== t) el.innerHTML = t;
  },

  // ----------------------------------------------------------- skills ---
  toggleSkills(on) { this.toggle('skills', on); if (!$('skills').classList.contains('hidden')) this.renderSkills(); },
  // renderSkills lives in ui_gather.js

  // ---------------------------------------------------------- cooking ---
  openCook(b) {
    this.cookB = b; this.cookFuel = null;
    this.cooking = { b, ings: [], phase: 'prep' };
    this.c.send({ t: 'inspect', id: b.id });
    $('cook').classList.remove('hidden'); this.unlock();
    this.renderCook();
  },
  closeCook() {
    if (this.cookB && this.c) this.c.send({ t: 'inspect', id: null });
    this.cookB = null; this.cooking = null; Render.cookAt = null;
    $('cook').classList.add('hidden'); this.relock();
  },
  cookSlots() { return this.c.profL('cooking') >= 4 ? 4 : 3; },
  cookPreview(ings) {
    if (!ings.length) return { txt: '<span class="dim">Put 1–' + this.cookSlots() + ' ingredients in the pan. Try combinations — new recipes are discovered by experimenting!</span>' };
    const dish = Sim.prototype.matchDish(ings), c = this.c;
    if (dish && c.known.includes(dish)) {
      const D = DISHES[dish], F = D.buff && FOOD_BUFFS[D.buff.k];
      return { dish, txt: `${icon(dish, 22)} <b>${esc(D.n)}</b> ${D.serves ? `<span class="tag">serves ${D.serves}</span>` : ''}<div class="dim" style="margin-top:3px">${F ? `${F.icon} ${F.n}: ${F.desc(D.buff.v)} · ` : ''}${D.food} food</div><div style="margin-top:4px">${D.style.map(s => `<span class="tag">${STYLE_N[s]}</span>`).join('')}</div>` };
    }
    return { dish, txt: `<b class="gold">??? Unknown combination</b><div class="dim">Could be a new recipe… or Mystery Stew. Only one way to find out.</div>` };
  },
  renderCook() {
    const k = this.cooking; if (!k) return;
    const c = this.c, slots = this.cookSlots(), L = c.profL('cooking');
    let h = `<button class="x">×</button><h2>🔥 Campfire <span class="dim" style="font:12px system-ui">Cooking ${c.sk('cooking')}</span></h2>`;
    const fu = this.cookFuel;
    h += `<div class="fuel">${fu ? (fu.working ? '<span class="good">Burning</span>' : '<span class="bad">Out — add fuel!</span>') : '…'} <div class="bar"><i style="width:${fu ? fu.progress * 100 : 0}%"></i></div> ${fu ? this.stack(fu.fuel) : ''} ${['wood', 'coal', 'fuel'].filter(x => c.inv[x]).map(x => `<button data-fuel="${x}">+ ${icon(x, 16)} ${IT[x].n}</button>`).join('')}</div>`;
    if (k.phase === 'prep') {
      h += `<div class="cols"><div><div class="dim">THE PAN</div><div class="pan">`;
      for (let s = 0; s < 4; s++) {
        if (s >= slots) { h += `<div class="slot lock" title="Unlocks at Cooking 30">🔒</div>`; continue; }
        const ig = k.ings[s];
        h += ig ? `<div class="slot" data-rm="${s}" title="${esc(IT[ig].n)}">${ingIcon(ig, 38)}</div>` : `<div class="slot empty"></div>`;
      }
      h += `</div><div class="dim">YOUR INGREDIENTS</div><div class="tray">`;
      const used = {}; for (const ig of k.ings) used[ig] = (used[ig] || 0) + 1;
      for (const ig of ING_LIST) { const n = (c.inv[ig] || 0) - (used[ig] || 0); h += `<div class="ing ${n > 0 ? '' : 'none'}" data-add="${ig}" title="${esc(IT[ig].n)}${IT[ig].desc ? ' — ' + esc(IT[ig].desc) : ''}">${ingIcon(ig)}<b>${Math.max(0, n)}</b></div>`; }
      const pv = this.cookPreview(k.ings);
      h += `</div><div class="preview">${pv.txt}</div><button class="go" data-act="cook" ${k.ings.length && fu && fu.working ? '' : 'disabled'}>Start cooking ⏎</button> <span class="dim" style="font-size:11px">Forage mushrooms & herbs, hunt, and fish for ingredients.</span></div>`;
      h += `<div><div class="dim">COOKBOOK — ${c.known.length}/${Object.keys(DISHES).length} discovered</div><div class="book">`;
      for (const dk in DISHES) {
        const D = DISHES[dk], kn = c.known.includes(dk), F = D.buff && FOOD_BUFFS[D.buff.k];
        if (kn) h += `<div class="rec known" data-fill="${dk}" title="Click to fill the pan">${icon(dk, 30)}<div><div class="nm">${esc(D.n)}</div><div class="ingr">${D.ing.map(x => icon(x, 18)).join('')} <span class="dim" style="margin-left:6px">${F ? F.icon + ' ' + F.n : 'no buff'}</span></div></div></div>`;
        else {
          const reveal = L >= 8 ? D.ing.length : L >= 3 ? 1 : 0;
          h += `<div class="rec unk"><div style="font-size:22px;text-align:center">?</div><div><div class="nm">Undiscovered · ${D.ing.length} ingredients${D.slots ? ' (needs Cooking 4)' : ''}</div><div class="ingr">${D.ing.map((x, j) => j < reveal ? icon(x, 18) : '<span class="dim" style="width:18px;text-align:center">?</span>').join('')} <span class="dim" style="margin-left:6px">${F ? F.icon + ' ' + F.n : ''}</span></div></div></div>`;
        }
      }
      h += `</div></div></div>`;
    } else if (k.phase === 'cook') {
      h += `<div class="cols"><div class="cookstage"><canvas width="440" height="250"></canvas></div><div>
        <div class="dim">DONENESS</div><div class="meter" id="cdone"></div>
        <div class="heat"><span>🔥 Heat</span><div class="hb"><i id="cheat"></i></div><button data-stoke="1" title="Hold to stoke the fire">Stoke (hold Space)</button></div>
        <div class="prompt" id="cprompt"></div><div class="fbk" id="cfbk"></div>
        <button class="go" data-act="serve">Serve it! ⏎</button> <span class="dim" style="font-size:11px">F: flip / stir / season</span>
        <div class="dim" style="font-size:11px;margin-top:8px">Aim for the <span class="gold">PERFECT</span> zone. Stoking cooks faster but risks flare-ups. Pull it off the fire before it burns!</div></div></div>`;
    } else if (k.phase === 'done') {
      const r = k.result || {};
      h += `<div class="result"><div class="stars">${stars(r.q || 0)}</div><div class="dn">${r.key ? icon(r.key, 34) : ''} ${esc(r.key ? IT[r.key].n : '…')}${r.n > 1 ? ' ×' + r.n : ''}</div>${r.found ? '<div class="new">✦ NEW RECIPE DISCOVERED ✦</div>' : ''}${r.kiss ? '<div class="gold" style="font-weight:800">Chef\'s kiss! Every step was perfect.</div>' : ''}<div class="dim" style="margin-top:6px">${r.q === 0 ? 'Burnt to a crisp. Try lowering the heat or serving sooner.' : r.q === 3 ? 'Gourmet quality: stronger and longer-lasting buff.' : 'Hit the PERFECT zone and every prompt for gourmet quality.'}</div><button class="go" data-act="again" style="margin-top:12px">Cook again</button></div>`;
    }
    $('cook').innerHTML = h;
    if (k.phase === 'cook') { k.cv = $('cook').querySelector('canvas'); this.cookDrawStatic(); }
  },
  cookClick(e) {
    const k = this.cooking, c = this.c; if (!k) return;
    if (e.target.closest('.x')) return this.closeCook();
    const t = e.target.closest('[data-add],[data-rm],[data-act],[data-fill],[data-fuel]'); if (!t) { if (k.phase === 'cook' && e.target.closest('#cprompt')) this.cookAction(); return; }
    if (t.dataset.fuel) { c.send({ t: 'insert', id: k.b.id, item: t.dataset.fuel, n: e.shiftKey ? 1 : 5 }); SFX.play('blip', 0.4); return; }
    if (k.phase === 'prep') {
      if (t.dataset.add) {
        const ig = t.dataset.add, used = k.ings.filter(x => x === ig).length;
        if (k.ings.length >= this.cookSlots()) return this.toast('The pan is full.');
        if ((c.inv[ig] || 0) <= used) return;
        k.ings.push(ig); SFX.play('blip', 0.5); this.renderCook();
      } else if (t.dataset.rm) { k.ings.splice(+t.dataset.rm, 1); this.renderCook(); }
      else if (t.dataset.fill) {
        const D = DISHES[t.dataset.fill];
        if (D.ing.length > this.cookSlots()) return this.toast('You need Cooking 30 for a 4-ingredient pan.');
        const need = {}; for (const x of D.ing) need[x] = (need[x] || 0) + 1;
        const miss = Object.keys(need).filter(x => (c.inv[x] || 0) < need[x]);
        if (miss.length) return this.toast('Missing: ' + miss.map(x => IT[x].n).join(', '), 'bad');
        k.ings = [...D.ing]; SFX.play('blip', 0.5); this.renderCook();
      } else if (t.dataset.act === 'cook') this.cookStart();
    } else if (k.phase === 'cook' && t.dataset.act === 'serve') this.cookServe();
    else if (k.phase === 'done' && t.dataset.act === 'again') { k.phase = 'prep'; k.ings = k.ings.filter(() => true); this.renderCook(); }
  },
  cookKey(code, e, up) {
    const k = this.cooking; if (!k || $('cook').classList.contains('hidden')) return false;
    if (code === 'Space') { k.stoke = !up; return true; }
    if (up) return false;
    if (code === 'KeyF' && k.phase === 'cook') { this.cookAction(); return true; }
    if (code === 'Enter' || code === 'NumpadEnter') {
      if (k.phase === 'prep' && k.ings.length) this.cookStart(); else if (k.phase === 'cook') this.cookServe(); else if (k.phase === 'done') { k.phase = 'prep'; this.renderCook(); }
      return true;
    }
    return ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(code) ? false : false;
  },
  cookStart() {
    const k = this.cooking, c = this.c;
    if (!this.cookFuel || !this.cookFuel.working) return this.toast('The fire is out — add wood or coal first.', 'bad');
    const dish = Sim.prototype.matchDish(k.ings), D = DISHES[dish] || MYSTERY, L = c.profL('cooking');
    const st = D.style, del = st.includes('delicate');
    const hw = (del ? 4.5 : 7) * (1 + (L >= 2 ? 0.1 : 0) + 0.02 * (L - 1));
    const prompts = [];
    if (st.includes('flip')) { prompts.push({ type: 'flip', at: 32 }); if (st.length === 1) prompts.push({ type: 'flip', at: 60 }); }
    if (st.includes('season')) prompts.push({ type: 'season', at: 50 + Math.random() * 8 });
    if (del && !st.includes('flip')) prompts.push({ type: 'flip', at: 45 });
    prompts.sort((a, b) => a.at - b.at);
    Object.assign(k, { phase: 'cook', dish, D, done: 0, heat: 0.45, p0: 75 - hw, p1: 75 + hw, prompts, active: null, hits: 0, misses: 0,
      stir: st.includes('stir') ? 1 : null, t: 0, flare: 0, msg: '', msgT: 0, flipAnim: 0, stirAng: 0, sizzle: [], last: performance.now(), del, L, served: false });
    Render.cookAt = k.b.id; Render.cookCol = (IT[k.ings[0]] || {}).c;
    SFX.play('sizzle');
    this.renderCook();
  },
  cookAction() {
    const k = this.cooking; if (!k || k.phase !== 'cook') return;
    const a = k.active;
    if (a && a.type === 'flip') { a.done = true; k.hits++; k.flipAnim = 1; this.cookMsg(a.t < 0.35 ? 'Perfect flip!' : 'Nice flip!', 'good'); SFX.play('flip'); k.active = null; return; }
    if (a && a.type === 'season') {
      const d = Math.abs(a.pos - 0.5);
      if (d < 0.08) { k.hits++; this.cookMsg('Perfectly seasoned!', 'good'); SFX.play('ding', 0.6); }
      else if (d < 0.18) this.cookMsg('A little uneven, but fine.', 'dim');
      else { k.misses++; this.cookMsg('Way too much salt!', 'bad'); SFX.play('fail'); }
      a.done = true; k.active = null; return;
    }
    if (k.stir != null) { k.stir = Math.min(1, k.stir + 0.32); k.stirAng += 1.4; SFX.play('stir', 0.5); return; }
    this.cookMsg('Nothing to do yet — watch the doneness.', 'dim');
  },
  cookMsg(t, cls) { const k = this.cooking; k.msg = t; k.msgC = cls; k.msgT = 1.6; },
  cookServe() {
    const k = this.cooking; if (!k || k.phase !== 'cook' || k.served) return;
    k.served = true;
    const d = k.done;
    let q = d >= 100 ? 0 : d >= k.p0 && d <= k.p1 ? 3 : d >= 55 && d <= 92 ? 2 : 1;
    const pen = k.misses >= 4 ? 2 : k.misses >= 2 ? 1 : 0;
    if (q > 0) q = Math.max(1, q - pen);
    const kiss = q === 3 && k.misses === 0 && k.hits >= Math.max(1, k.prompts.length);
    this.c.send({ t: 'cook', id: k.b.id, ings: k.ings, q, kiss: kiss ? 1 : 0 });
    k.phase = 'done'; k.result = { q, key: null }; Render.cookAt = null;
    this.renderCook();
  },
  cookResult(key, q, n, found, kiss) {
    const k = this.cooking;
    SFX.play(q === 0 ? 'fail' : found ? 'discover' : q === 3 ? 'win' : 'ding', q === 3 ? 0.5 : 0.8);
    if (k && k.phase === 'done') { k.result = { key, q, n, found, kiss }; this.renderCook(); }
    else this.toast(`Cooked ${IT[key].n} ${stars(q)}`, 'good');
  },
  cookTick(dt) {
    const k = this.cooking; if (!k || k.phase !== 'cook' || this.freezeCook) return;
    const D = k.D;
    k.t += dt;
    // heat: hold to stoke, otherwise it settles back
    const stoke = k.stoke || k.stokeBtn;
    k.heat = clamp(k.heat + (stoke ? 0.9 : (k.heat > 0.3 ? -0.3 : 0.1)) * dt, 0, 1);
    let rate = 75 / D.time * (0.35 + k.heat * 1.3);
    if (k.del && k.heat > 0.7) rate *= 1.5;
    k.done += rate * dt;
    // flare-ups at high heat
    if (k.heat > 0.75 && Math.random() < dt * (k.del ? 1.4 : 0.7)) { k.done += 6; k.flare = 0.6; this.cookMsg('Flare-up! Ease off the heat!', 'bad'); SFX.play('flare'); }
    if (k.flare > 0) k.flare -= dt;
    // prompts trigger at doneness thresholds
    if (!k.active) { const p = k.prompts.find(p => !p.done && !p.fired && k.done >= p.at); if (p) { p.fired = true; k.active = p; p.t = 0; p.win = p.type === 'flip' ? 1.15 + (k.L >= 5 ? 0.4 : 0) : 3.5; if (p.type === 'flip') SFX.play('alert2'); } }
    const a = k.active;
    if (a) {
      a.t += dt;
      if (a.type === 'season') a.pos = 0.5 + 0.5 * Math.sin(a.t * TAU * 0.75);
      if (a.t > a.win) {
        k.misses++; a.done = true; k.active = null;
        if (a.type === 'flip') { k.done += 10; this.cookMsg('Missed the flip — scorched!', 'bad'); SFX.play('fail'); }
        else this.cookMsg('Forgot to season it…', 'bad');
      }
    }
    if (k.stir != null) {
      k.stir -= dt * 0.17 * (0.6 + k.heat);
      if (k.stir <= 0) { k.stir = 0.6; k.misses++; k.done += 5; this.cookMsg("It's sticking to the pan! Stir! (F)", 'bad'); SFX.play('fail'); }
    }
    if (k.msgT > 0) k.msgT -= dt;
    if (k.flipAnim > 0) k.flipAnim = Math.max(0, k.flipAnim - dt * 2.5);
    k.sizzT = (k.sizzT || 0) - dt; if (k.sizzT <= 0) { k.sizzT = 0.5 + (1 - k.heat) * 0.6; SFX.play('sizzle', 0.25 + k.heat * 0.3); }
    if (k.done >= 108) { this.cookMsg('Burnt!', 'bad'); this.cookServe(); return; }
    this.cookDraw(dt);
  },
  cookDrawStatic() {},
  cookDraw(dt) {
    const k = this.cooking, cv = k.cv; if (!cv) return;
    const g = cv.getContext('2d'), w = cv.width, h = cv.height, cx = w / 2, cy = h / 2 + 10, R = 92;
    g.clearRect(0, 0, w, h);
    // fire under the pan
    for (let n = 0; n < 26; n++) {
      const a = n / 26 * TAU, fl = (0.6 + k.heat * 0.9 + (k.flare > 0 ? 0.8 : 0)) * (0.6 + 0.4 * Math.sin(k.t * 13 + n * 2.1));
      g.fillStyle = `rgba(255,${120 + 80 * Math.random() | 0},40,${0.35 + k.heat * 0.4})`;
      const x = cx + Math.cos(a) * (R + 4), y = cy + Math.sin(a) * (R * 0.55 + 4);
      g.beginPath(); g.moveTo(x - 7, y + 6); g.quadraticCurveTo(x, y - 22 * fl, x + 7, y + 6); g.fill();
    }
    // pan
    g.fillStyle = '#2a2a2e'; g.fillRect(cx + R - 4, cy - 8, 90, 16);
    g.beginPath(); g.ellipse(cx, cy, R + 6, R * 0.58 + 5, 0, 0, TAU); g.fillStyle = '#3a3a40'; g.fill();
    g.beginPath(); g.ellipse(cx, cy, R, R * 0.55, 0, 0, TAU); const gr = g.createRadialGradient(cx - 20, cy - 10, 10, cx, cy, R); gr.addColorStop(0, '#4a4a52'); gr.addColorStop(1, '#1a1a1e'); g.fillStyle = gr; g.fill();
    // food: colour shifts raw → golden → brown → black
    const d = k.done, f = d < k.p0 ? d / k.p0 : d <= k.p1 ? 1 : 1 + (d - k.p1) / (108 - k.p1);
    const cookCol = (raw) => {
      const c0 = new THREE.Color(raw), gold = new THREE.Color('#c88a3a'), burnt = new THREE.Color('#1a1210');
      return (f <= 1 ? c0.lerp(gold, f * 0.85) : gold.lerp(burnt, Math.min(1, f - 1))).getStyle();
    };
    const fl = k.flipAnim, sq = 1 - Math.sin(fl * Math.PI) * 0.6;
    k.ings.forEach((ig, j) => {
      const n = ig === 'berries' ? 5 : ig === 'herb' ? 4 : ig === 'mushroom' ? 3 : 1;
      for (let m = 0; m < n; m++) {
        const a = j * 2.1 + m * 1.3 + (k.stir != null ? k.stirAng * 0.2 : 0), rr = n === 1 ? 18 + j * 6 : 30 + (m % 2) * 18;
        const x = cx + Math.cos(a) * rr * (n === 1 && k.ings.length === 1 ? 0 : 1), y = cy + Math.sin(a) * rr * 0.5 - Math.sin(fl * Math.PI) * 30;
        g.fillStyle = cookCol(IT[ig].c);
        g.beginPath();
        if (['meat', 'pork', 'rabbit'].includes(ig)) g.ellipse(x, y, 34, 20 * sq, a * 0.3, 0, TAU);
        else if (ig === 'fish' || ig === 'pike') { g.ellipse(x, y, 42, 14 * sq, 0.2, 0, TAU); }
        else if (ig === 'mushroom') g.ellipse(x, y, 13, 9 * sq, 0, 0, TAU);
        else if (ig === 'herb') g.ellipse(x, y, 7, 3, a, 0, TAU);
        else g.arc(x, y, 7, 0, TAU);
        g.fill();
        if (ig === 'fish' || ig === 'pike') { g.beginPath(); g.moveTo(x + 40, y); g.lineTo(x + 54, y - 10); g.lineTo(x + 54, y + 10); g.fill(); }
        if (f > 0.7 && ['meat', 'pork', 'rabbit', 'fish', 'pike'].includes(ig)) { g.strokeStyle = 'rgba(40,20,10,0.5)'; g.lineWidth = 3; for (let s = -1; s <= 1; s++) { g.beginPath(); g.moveTo(x - 18 + s * 12, y - 8); g.lineTo(x - 6 + s * 12, y + 8); g.stroke(); } }
      }
    });
    if (k.stir != null) { g.strokeStyle = '#a08060'; g.lineWidth = 6; const a = k.stirAng; g.beginPath(); g.moveTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 22); g.lineTo(cx + Math.cos(a) * 40 + 30, cy + Math.sin(a) * 22 - 70); g.stroke(); }
    // sizzle + steam
    if (Math.random() < 0.6 + k.heat) k.sizzle.push({ x: cx + (Math.random() - 0.5) * R * 1.4, y: cy + (Math.random() - 0.5) * R * 0.7, vy: -20 - Math.random() * 40, life: 0.8, s: Math.random() < 0.3 });
    k.sizzle = k.sizzle.filter(p => (p.life -= dt) > 0);
    for (const p of k.sizzle) { p.y += p.vy * dt; g.fillStyle = p.s ? `rgba(200,200,200,${p.life * 0.25})` : `rgba(255,240,200,${p.life})`; g.beginPath(); g.arc(p.x, p.y, p.s ? 10 * (1.2 - p.life) : 1.6, 0, TAU); g.fill(); }
    if (d > 95) { g.fillStyle = `rgba(30,30,30,${Math.min(0.5, (d - 95) / 20)})`; g.fillRect(0, 0, w, h); }
    // doneness meter
    const m = $('cdone');
    if (m) {
      const pc = v => clamp(v / 108 * 100, 0, 100);
      if (!m.dataset.built) {
        m.dataset.built = 1;
        m.innerHTML = `<div class="z" style="left:0;width:${pc(55)}%;background:#7a4a4a55"></div><div class="z" style="left:${pc(55)}%;width:${pc(k.p0) - pc(55)}%;background:#c0903a66"></div><div class="z" style="left:${pc(k.p0)}%;width:${pc(k.p1) - pc(k.p0)}%;background:#ffd060;box-shadow:0 0 10px #ffd060"></div><div class="z" style="left:${pc(k.p1)}%;width:${pc(92) - pc(k.p1)}%;background:#c0903a66"></div><div class="z" style="left:${pc(92)}%;width:${pc(100) - pc(92)}%;background:#6a4a2a88"></div><div class="z" style="left:${pc(100)}%;right:0;background:#1a1a1a"></div><div class="needle"></div><div class="lbls"><span>RAW</span><span>COOKED</span><span style="color:#ffe9a0">PERFECT</span><span>BURNT</span></div>`;
      }
      m.querySelector('.needle').style.left = `calc(${pc(d)}% - 1px)`;
    }
    const hb = $('cheat'); if (hb) hb.style.width = (k.heat * 100) + '%';
    const pr = $('cprompt');
    if (pr) {
      let ph = '';
      const a = k.active;
      if (a && a.type === 'flip') ph = `<div class="big">FLIP! [F]</div><div class="tb"><i style="width:${100 - 100 * a.t / a.win}%"></i></div>`;
      else if (a && a.type === 'season') ph = `<div class="big" style="font-size:20px">SEASON! [F]</div><div class="season"><div class="sz" style="left:42%;width:16%"></div><div class="mk" style="left:calc(${a.pos * 100}% - 2px)"></div></div>`;
      if (k.stir != null) ph += `<div class="stir">🥄 Stir <div class="sb"><i style="width:${k.stir * 100}%;background:${k.stir < 0.3 ? '#ff7050' : '#60c0ff'}"></i></div> <span class="dim">tap F</span></div>`;
      if (!ph) ph = `<span class="dim">${d < k.p0 - 10 ? 'Cooking…' : d < k.p0 ? 'Almost there…' : d <= k.p1 ? '<b class="gold">PERFECT — serve it now!</b>' : d < 100 ? 'Getting overdone…' : '<b class="bad">Burning!</b>'}</span>`;
      if (pr.innerHTML !== ph) pr.innerHTML = ph;
    }
    const fb = $('cfbk'); if (fb) { const t = k.msgT > 0 ? `<span class="${k.msgC}">${esc(k.msg)}</span>` : ''; if (fb.innerHTML !== t) fb.innerHTML = t; }
  },

  // ---------------------------------------------------------- salvage ---
  openSalv(x, y, kind) {
    this.salvS = { x, y, kind, data: null };
    $('salv').classList.remove('hidden'); this.unlock();
    $('salv').innerHTML = `<h2>🔧 ${esc((SALV_KINDS[kind] || {}).n || 'Wreckage')}</h2><div class="dim">Searching…</div>`;
  },
  closeSalv() {
    if (this.salvS && this.c) this.c.send({ t: 'salv_take' });
    this.salvS = null; $('salv').classList.add('hidden'); $('salv').classList.remove('shaky'); this.relock();
  },
  salvData(m) {
    if (!this.salvS) this.openSalv(m.i % W, m.i / W | 0, m.kind);
    const prev = this.salvS.data;
    this.salvS.data = m;
    if (prev && m.last && m.left < prev.left) { SFX.play(m.last[2] ? 'discover' : 'clank', 0.7); }
    if (m.braced) SFX.play('brace');
    this.renderSalv();
  },
  salvEnd(m) {
    const was = !!this.salvS;
    this.salvS = null; $('salv').classList.add('hidden'); $('salv').classList.remove('shaky');
    if (was) this.relock();
    const items = Object.entries(m.haul || {});
    if (m.collapsed) { SFX.play('collapse'); Render.shake(0.5); }
    if (items.length) this.toast(`${m.collapsed ? 'Salvaged (after the collapse)' : m.cleared ? 'Picked the wreck clean' : 'Salvaged'}: ${items.map(([k, n]) => `${IT[k].n} ×${n}`).join(', ')}`, m.collapsed ? 'bad' : 'good');
    else if (!m.collapsed) this.toast('You leave the wreckage empty-handed.');
  },
  renderSalv() {
    const s = this.salvS, m = s && s.data; if (!m) return;
    const c = this.c, K = SALV_KINDS[m.kind], f = m.stab / m.max, L = c.profL('salvage');
    const col = f > 0.6 ? '#7fe39a' : f > 0.3 ? '#ffc050' : '#ff5040';
    $('salv').classList.toggle('shaky', f < 0.3);
    const SIL = ['🔩', '📦', '🧳'];
    let h = `<button class="x" data-act="take">×</button><h2>🔧 ${esc(K.n)} <span class="dim" style="font:12px system-ui">Salvage ${c.sk('salvage')}</span></h2>`;
    h += `<div class="dim" style="margin-top:4px">Pull parts one at a time. Each pull strains the pile — if it collapses, <span class="bad">half your haul is buried</span> and you get hurt.</div>`;
    h += `<div class="stab"><i style="width:${f * 100}%;background:${col}"></i></div><div style="display:flex;justify-content:space-between;font-size:12px"><span>Stability <b style="color:${col}">${m.stab}</b>/${m.max}</span><span class="dim">${f < 0.3 ? 'The wreck groans ominously…' : f < 0.6 ? 'Metal creaks under the strain.' : 'Seems stable.'}</span></div>`;
    h += `<div class="last">${m.last ? `${icon(m.last[0], 24)} <span class="${m.last[2] ? 'gold' : ''}">Pulled: ${esc(IT[m.last[0]].n)} ×${m.last[1]}${m.last[2] ? ' ✦' : ''}</span>` : '<span class="dim">Choose a part to pull…</span>'}</div>`;
    h += `<div class="cards">` + m.cards.map(([size, risk, rare, exact], k) => `<div class="card ${rare ? 'rare' : ''}" data-k="${k}">${rare ? '<span class="spark">✦</span>' : ''}<div class="dim" style="font-size:11px">${['Small part', 'Medium part', 'Large part'][size]}</div><div class="sil" style="font-size:${26 + size * 8}px">${SIL[size]}</div><div><div class="dim" style="font-size:10px;text-align:center">${exact ? 'strain' : 'strain (rough guess)'}</div><div class="risk r${risk}">${exact ? '' : '~'}${'●'.repeat(risk)}${'○'.repeat(3 - risk)}</div></div></div>`).join('') + `</div>`;
    h += `<div class="dim" style="text-align:center;font-size:11px;margin-bottom:8px">${m.left} part${m.left === 1 ? '' : 's'} left in the pile${L < 3 ? ' · Salvage 20 shows the exact strain' : L < 5 ? ' · Salvage 40 spots rare finds' : ''}</div>`;
    h += `<div class="dim" style="font-size:11px">HAUL</div><div class="haul">${Object.keys(m.haul).length ? this.stack(m.haul) : '<span class="dim">nothing yet</span>'}</div>`;
    h += `<div style="display:flex;gap:8px;margin-top:12px;justify-content:flex-end"><button data-act="brace" ${(c.inv.wood || 0) >= m.brace ? '' : 'disabled'}>🪵 Brace the pile (+stability) — ${m.brace ? m.brace + ' wood' : 'free'}</button><button class="go" data-act="take">Take haul & leave</button></div>`;
    $('salv').innerHTML = h;
  },
  salvClick(e) {
    const c = this.c, t = e.target.closest('[data-k],[data-act]'); if (!t || !this.salvS) return;
    if (t.dataset.k != null) { c.send({ t: 'salv_pick', k: +t.dataset.k }); SFX.play('pry', 0.6); }
    else if (t.dataset.act === 'brace') c.send({ t: 'salv_brace' });
    else if (t.dataset.act === 'take') this.closeSalv();
  },

  // ---------------------------------------------------------- fishing ---
  fishStart(f) { $('fishui').classList.remove('hidden'); this.fishPhase(f); },
  fishPhase(f) {
    const el = $('fishui'), lb = el.querySelector('.lbl');
    el.classList.toggle('waiting', f.phase !== 'reel');
    lb.className = 'lbl' + (f.phase === 'bite' ? ' bite' : '');
    lb.textContent = { cast: 'Casting…', wait: 'Waiting for a bite… (don\'t move)', bite: '!!! BITE — CLICK !!!', reel: 'REEL! Hold mouse / Space' }[f.phase];
    el.querySelector('.fsh').textContent = ['🐟', '🐊', '👢', '💎'][f.kind] && f.phase === 'reel' ? ['🐟', '🦈', '👢', '✨'][f.kind] : '🐟';
  },
  fishEnd() { $('fishui').classList.add('hidden'); },
  _fishFrame(c) {
    const f = c.fishing; if (!f || f.phase !== 'reel') return;
    const el = $('fishui'), H = 260;
    const z = el.querySelector('.zone');
    z.style.height = (f.size * H) + 'px'; z.style.bottom = (f.zone * H) + 'px'; z.classList.toggle('in', !!f.inZone);
    el.querySelector('.fsh').style.bottom = (f.fish * H) + 'px';
    el.querySelector('.prog i').style.height = (f.prog * 100) + '%';
  },
});

// ---------------------------------------------------------------- hooks ---
const _open = UI.openMachine;
UI.openMachine = function (b) {
  if (b.t === 'campfire') return this.openCook(b);
  if (b.t === 'workbench') { this.toggleCraft(true); this.toast('Workbench: recipes marked 🔨 can be crafted while you stand nearby.'); return; }
  return _open.call(this, b);
};
const _md = UI.machineData;
UI.machineData = function (m, force) {
  if (this.cookB && m.id === this.cookB.id) {
    const was = this.cookFuel; this.cookFuel = m;
    const sig = JSON.stringify([m.fuel, m.working, Math.round(m.progress * 20)]);
    if (sig !== this.cookSig) { this.cookSig = sig; if (this.cooking && this.cooking.phase === 'prep') this.renderCook(); else if (this.cooking && !was) this.renderCook(); else { const bar = document.querySelector('#cook .fuel .bar i'); if (bar) bar.style.width = (m.progress * 100) + '%'; } }
    return;
  }
  return _md.call(this, m, force);
};
const _inv = UI.invChanged;
UI.invChanged = function () { _inv.call(this); if (this.cooking && this.cooking.phase === 'prep') this.renderCook(); if (this.salvS && this.salvS.data) this.renderSalv(); };
const _frame = UI.frame;
UI.frame = function () {
  _frame.call(this);
  const c = this.c; if (!c || !c.ready) return;
  const now = performance.now(), dt = Math.min(0.1, (now - (this._pt || now)) / 1000); this._pt = now;
  this.cookTick(dt);
  this._fishFrame(c);
  if ((this._fedT = (this._fedT || 0) + 1) % 10 === 0) this._fedFrame(c);
  if (this.cookB && !c.buildings.has(this.cookB.id)) this.closeCook();
  if (this.cookB) { const [x, y] = bcenter(this.cookB); if (dist(c.px, c.py, x, y) > 6) this.closeCook(); }
};
})();
