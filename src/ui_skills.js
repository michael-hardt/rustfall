// ============================================================================
// Class UI: lobby class picker, resource bar, ability bar, pet frame,
// summoning-circle panel and the cinematic letterbox / title cards.
// ============================================================================
(() => {
  const css = `
#classes { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
#classes .cl { border: 1px solid #3a4870; border-radius: 10px; padding: 8px 4px; text-align: center; cursor: pointer; background: #1a2135; transition: .15s; }
#classes .cl:hover { background: #24304a; }
#classes .cl.on { border-color: var(--c); box-shadow: 0 0 12px var(--c), inset 0 0 18px #0006; background: #262c44; }
#classes .cl .ci { font-size: 24px; line-height: 30px; color: var(--c); }
#classes .cl .cn { font-size: 11px; font-weight: 700; margin-top: 2px; }
#classinfo { font-size: 12px; color: var(--dim); margin-top: 8px; line-height: 1.45; min-height: 60px; }
#classinfo b { color: var(--tx); } #classinfo .ab { display: flex; gap: 6px; margin-top: 3px; } #classinfo kbd { min-width: 16px; text-align: center; }
#abil { position: fixed; left: 50%; transform: translateX(-50%); bottom: 82px; display: flex; gap: 8px; z-index: 6; align-items: flex-end; }
#abil .sl { position: relative; width: 54px; height: 54px; border-radius: 10px; background: radial-gradient(circle at 50% 35%, #2c3554, #12172a); border: 2px solid #4a5a8a; display: flex; align-items: center; justify-content: center; font-size: 24px; cursor: pointer; overflow: hidden; box-shadow: 0 4px 14px #0008; }
#abil .sl .k { position: absolute; left: 3px; top: 1px; font-size: 10px; font-weight: 800; color: #fff; text-shadow: 0 1px 2px #000; }
#abil .sl .c { position: absolute; right: 3px; bottom: 1px; font-size: 10px; font-weight: 700; color: #9cf; text-shadow: 0 1px 2px #000; }
#abil .sl .cd { position: absolute; inset: 0; background: conic-gradient(#000b var(--p), transparent 0); pointer-events: none; }
#abil .sl .t { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 800; color: #fff; text-shadow: 0 0 4px #000; pointer-events: none; }
#abil .sl.nomp { filter: saturate(0.3) brightness(0.7); }
#abil .sl.fl { animation: abfl .35s; } @keyframes abfl { 0% { box-shadow: 0 0 0 0 #fff; transform: scale(1.12); } 100% { box-shadow: 0 0 0 14px #fff0; transform: scale(1); } }
#abil .lbl { position: absolute; bottom: 60px; left: 50%; transform: translateX(-50%); white-space: nowrap; font-size: 11px; background: #000c; padding: 3px 7px; border-radius: 5px; display: none; }
#abil .sl:hover .lbl { display: block; }
#skfeed { position: fixed; left: 14px; bottom: 150px; z-index: 6; display: flex; flex-direction: column; gap: 3px; pointer-events: none; }
.sku { font-size: 12.5px; color: #ffe890; text-shadow: 0 1px 2px #000, 0 0 6px #000; background: #0006; padding: 2px 8px; border-radius: 5px; transition: opacity .8s; animation: skin .3s; } .sku.out { opacity: 0; } .sku b { color: #fff; }
@keyframes skin { from { transform: translateX(-20px); opacity: 0; } }
#abil .sl.empty { border-style: dashed; color: #556; font-size: 20px; }
.ecard.locked { filter: grayscale(.85) brightness(.6); cursor: not-allowed; position: relative; } .ecard .lockt { position: absolute; top: 8px; right: 8px; font-size: 10px; color: #fff; background: #000a; padding: 2px 5px; border-radius: 4px; }
#xpbar { height: 7px; background: #0008; border: 1px solid #fff2; border-radius: 4px; overflow: hidden; position: relative; margin-top: -1px; }
#xpbar i { position: absolute; left: 0; top: 0; bottom: 0; background: linear-gradient(90deg, #c89a20, #ffe070); transition: width .3s; }
#xplbl { font-size: 10.5px; color: #e8d590; margin-top: 2px; text-shadow: 0 1px 2px #000; }
.pick.xp { color: #ffe070; font-weight: 800; }
#lvlup { position: fixed; left: 0; right: 0; top: 24vh; text-align: center; z-index: 16; pointer-events: none; font: 900 40px Georgia, serif; letter-spacing: 4px; color: #ffe070; text-shadow: 0 0 24px #ffb000, 0 2px 0 #000; opacity: 0; }
#lvlup.on { animation: lvl 2.6s ease-out; } @keyframes lvl { 0% { opacity: 0; transform: scale(.7); } 12% { opacity: 1; transform: scale(1.08); } 25% { transform: scale(1); } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-20px); } }
#lvlup small { display: block; font: 600 13px system-ui, sans-serif; letter-spacing: 1px; color: #fff; }
.dnum { position: fixed; left: 0; top: 0; z-index: 7; pointer-events: none; font: 900 16px system-ui, sans-serif; text-shadow: 0 0 3px #000, 0 2px 2px #000; will-change: transform; }
#petframe { position: fixed; left: 14px; top: 118px; width: 230px; z-index: 6; display: none; background: #0009; border: 1px solid #fff2; border-radius: 10px; padding: 6px 8px; font-size: 12px; }
#petframe .pn { font-weight: 700; display: flex; align-items: center; gap: 6px; } #petframe .pn i { font-style: normal; font-size: 18px; }
#petframe .bar { margin: 4px 0 2px; } #petframe .hint { color: var(--dim); font-size: 10.5px; }
#summon { left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(1080px, 96vw); max-height: 92vh; overflow-y: auto; background: radial-gradient(ellipse at 50% 0%, #2a1f48f0, #0f1220f2 70%); }
#summon .ph span { font-size: 18px; letter-spacing: 1px; }
#sgrid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; padding: 14px; }
.ecard { border: 1px solid #fff2; border-radius: 12px; padding: 12px 10px; background: linear-gradient(180deg, color-mix(in srgb, var(--c) 22%, #12162a), #10131f); cursor: pointer; transition: .15s; font-size: 11.5px; line-height: 1.4; display: flex; flex-direction: column; gap: 5px; }
.ecard:hover { transform: translateY(-3px); border-color: var(--c); box-shadow: 0 0 22px color-mix(in srgb, var(--c) 60%, transparent); }
.ecard.cur { border-color: var(--c); }
.ecard .ei { font-size: 40px; text-align: center; filter: drop-shadow(0 0 10px var(--c)); }
.ecard .en { font-size: 15px; font-weight: 800; text-align: center; color: var(--c); }
.ecard .et { font-size: 10.5px; text-align: center; color: var(--dim); font-style: italic; margin-top: -4px; }
.ecard .st { display: flex; justify-content: center; gap: 10px; color: var(--dim); font-size: 10.5px; }
.ecard h5 { margin: 3px 0 0; font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: var(--dim); }
.ecard .g { color: #8fe07a; } .ecard .w { color: #ff8a7a; }
.ecard .aff { display: flex; flex-wrap: wrap; gap: 3px; } .ecard .aff span { padding: 1px 5px; border-radius: 4px; font-size: 10px; background: #0006; }
#sfoot { display: flex; justify-content: space-between; align-items: center; padding: 0 14px 12px; font-size: 12px; color: var(--dim); }
#cine { position: fixed; inset: 0; z-index: 15; pointer-events: none; }
#cine .lb { position: absolute; left: 0; right: 0; height: 0; background: #000; transition: height .6s cubic-bezier(.2,.8,.2,1); }
#cine .lb.t { top: 0; } #cine .lb.b { bottom: 0; }
#cine.on .lb { height: 11vh; }
#cine .ttl { position: absolute; left: 0; right: 0; bottom: 14vh; text-align: center; opacity: 0; transition: opacity .8s, transform 1.2s; transform: translateY(12px) scale(.96); }
#cine .ttl.on { opacity: 1; transform: none; }
#cine .ttl .a { font-size: 13px; letter-spacing: 6px; text-transform: uppercase; color: #ddd; text-shadow: 0 0 8px #000; }
#cine .ttl .b { font-size: 44px; font-weight: 900; letter-spacing: 5px; text-transform: uppercase; color: var(--c); text-shadow: 0 0 24px var(--c), 0 0 4px #000, 0 2px 0 #000; font-family: Georgia, 'Times New Roman', serif; }
#cine .ttl .s { font-size: 12px; color: #ccc; letter-spacing: 2px; margin-top: 4px; text-shadow: 0 0 6px #000; }
#cine .chan { position: absolute; left: 50%; bottom: 12.5vh; transform: translateX(-50%); width: 300px; height: 6px; background: #0008; border-radius: 3px; overflow: hidden; opacity: 0; transition: opacity .3s; }
#cine .chan i { position: absolute; left: 0; top: 0; bottom: 0; width: 0; background: var(--c); box-shadow: 0 0 10px var(--c); }
#cine .chan.on { opacity: 1; }
#cine .skip { position: absolute; right: 18px; bottom: calc(11vh + 8px); font-size: 11px; color: #aaa; opacity: 0; transition: opacity .5s; }
#cine.on .skip { opacity: 0.8; }
#sflash { position: fixed; inset: 0; z-index: 14; pointer-events: none; opacity: 0; }
#sflash.on { animation: sfl 0.9s ease-out; } @keyframes sfl { 0% { opacity: 0.85; } 100% { opacity: 0; } }
body.cinematic #hud > *:not(#toasts):not(#cine) { opacity: 0; transition: opacity .4s; }
#hud > * { transition: opacity .4s; }
`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
})();

Object.assign(UI, {
  // --------------------------------------------------------------- lobby ---
  initClassPicker() {
    if (settings.start !== '' && !DISC_LIST.includes(settings.start)) settings.start = DEFAULT_DISC;
    const cur = settings.start;
    $('classes').innerHTML = DISC_LIST.map(k => { const D = SKILLS[k]; return `<div class="cl ${k === cur ? 'on' : ''}" data-cls="${k}" style="--c:${D.color}"><div class="ci">${D.icon}</div><div class="cn">${D.n}</div></div>`; }).join('') +
      `<div class="cl ${cur === '' ? 'on' : ''}" data-cls="" style="--c:#9aa"><div class="ci">✋</div><div class="cn">None</div></div>`;
    $('classes').onclick = e => { const el = e.target.closest('[data-cls]'); if (!el) return; settings.start = el.dataset.cls; saveSettings(); this.initClassPicker(); };
    const D = SKILLS[cur];
    $('classinfo').innerHTML = `<b>No classes:</b> everyone can do everything, and you get better at whatever you actually do. Trades (mining, salvage, scavenging, cooking…) have no limits. Combat <b>disciplines</b> are limited: at most ${DISC_KNOWN_MAX}, ${DISC_CAP} points between them, 4 ability slots.<br>` +
      (D ? `Start with <b style="color:${D.color}">${D.icon} ${D.n}</b> (free). ${esc(D.desc)}` + discAbils(cur).map(id => { const A = ABILITIES[id]; return `<div class="ab"><kbd>${A.at}</kbd><span><b>${A.icon} ${A.n}</b> — ${esc(A.desc)}</span></div>`; }).join('')
        : `Start with <b>no discipline</b>: a pure survivor. Learn one later at a campfire.`);
  },

  // ----------------------------------------------------------------- HUD ---
  initClasses() {
    const bars = $('bars');
    const mp = document.createElement('div'); mp.className = 'bar'; mp.id = 'mpwrap';
    mp.innerHTML = '<i id="mpbar"></i><span><span id="mplabel">⚡ Energy</span> <b id="mpval"></b></span>';
    bars.appendChild(mp);
    const sf = document.createElement('div'); sf.id = 'skfeed'; $('hud').appendChild(sf);
    const lu = document.createElement('div'); lu.id = 'lvlup'; document.body.appendChild(lu);
    const hud = $('hud');
    const ab = document.createElement('div'); ab.id = 'abil'; hud.appendChild(ab);
    const pf = document.createElement('div'); pf.id = 'petframe'; hud.appendChild(pf);
    const ci = document.createElement('div'); ci.id = 'cine';
    ci.innerHTML = '<div class="lb t"></div><div class="lb b"></div><div class="ttl"><div class="a"></div><div class="b"></div><div class="s"></div></div><div class="chan"><i></i></div><div class="skip">Space to skip</div>';
    hud.appendChild(ci);
    const fl = document.createElement('div'); fl.id = 'sflash'; document.body.appendChild(fl);
    const sp = document.createElement('div'); sp.id = 'summon'; sp.className = 'panel hidden';
    sp.innerHTML = '<div class="ph"><span>✦ The Summoning Circle</span><button class="x" id="sclose">✕</button></div><div id="sgrid"></div><div id="sfoot"></div>';
    document.body.appendChild(sp);
    $('sclose').onclick = () => this.toggle('summon', false);
    sp.addEventListener('click', e => {
      const card = e.target.closest('[data-el]'); if (card && this.c) return this.c.summon(card.dataset.el);
      if (e.target.closest('#sdismiss') && this.c) this.c.dismissPet();
    });
    ab.addEventListener('click', e => { const s = e.target.closest('[data-k]'); if (s && this.c) this.c.useAbility(s.dataset.k); });
  },
  classChanged(c) {
    if (!$('abil')) return;
    $('mpbar').style.background = 'linear-gradient(90deg, #4a8cff, #a0d0ff)';
    $('mpwrap').style.display = (c.disc && c.disc.length) ? '' : 'none';
    const load = c.load || {};
    const h = SLOT_KEYS.map(k => {
      const id = load[k], A = id && ABILITIES[id], col = A ? SKILLS[A.d].color : '#3a4870';
      return A ? `<div class="sl" data-k="${k}" style="border-color:${col}"><span class="k">${k}</span>${A.icon}<span class="c">${A.cost}</span><div class="cd"></div><div class="t"></div><div class="lbl"><b>${A.n}</b> · ${A.cost} energy</div></div>`
        : (c.disc && c.disc.length ? `<div class="sl empty" data-k="${k}"><span class="k">${k}</span>+<div class="lbl">Empty slot · K to assign</div></div>` : '');
    }).join('') + (c.canUse && c.canUse('summon') ? `<div class="sl" data-k="T" style="border-color:#888;width:42px;height:42px;font-size:18px"><span class="k">T</span>⚔<div class="lbl"><b>Command elemental</b> · attack target / recall</div></div>` : '');
    if ($('abil').dataset.h === h) return;
    $('abil').innerHTML = h; $('abil').dataset.h = h;
    const t = $('abil').querySelector('[data-k="T"]'); if (t) t.onclick = e => { e.stopPropagation(); c.petCommand(); };
  },
  abilityFlash(k) { const s = document.querySelector(`#abil [data-k="${k}"]`); if (s) { s.classList.remove('fl'); void s.offsetWidth; s.classList.add('fl'); } },
  classFrame(c) {
    if (!c.load) return;
    $('mpbar').style.width = (100 * c.mp / c.mpMax) + '%'; $('mpval').textContent = Math.floor(c.mp);
    for (const k of SLOT_KEYS) {
      const id = c.load[k], A = id && ABILITIES[id], s = document.querySelector(`#abil [data-k="${k}"]`); if (!A || !s || !s.querySelector('.cd')) continue;
      const cd = id === 'summon' ? c.sumCd || 0 : (c.cds && c.cds[k]) || 0;
      s.querySelector('.cd').style.setProperty('--p', (cd > 0 ? 360 * cd / A.cd : 0) + 'deg');
      s.querySelector('.t').textContent = cd > 0 ? (cd < 10 ? cd.toFixed(1) : Math.ceil(cd)) : '';
      s.classList.toggle('nomp', c.mp < A.cost);
    }
    this.updateDnums();
    // pet frame
    const pf = $('petframe'), pt = c.myPet && c.pets.get(c.myPet);
    if (pt) {
      const E = ELEMENTS[pt.el];
      const html = `<div class="pn" style="color:${E.color}"><i>${E.icon}</i>${E.n}${pt.emp ? ' <span style="color:#fff">· EMPOWERED</span>' : ''}</div><div class="bar"><i style="width:${pt.hp}%;background:${E.color}"></i><span>${pt.hp}%</span></div><div class="hint">${pt.fighting ? '⚔ ' + E.attack.n : 'Following'} · T attack/recall</div>`;
      if (pf.dataset.h !== html) { pf.innerHTML = html; pf.dataset.h = html; }
      pf.style.display = 'block';
    } else pf.style.display = 'none';
    if (this.cineCast != null) {
      const k = clamp((performance.now() - this.cineCast) / (SUMMON_TIME * 1000), 0, 1);
      document.querySelector('#cine .chan i').style.width = (k * 100) + '%';
    }
  },
  petHint(e) {
    const c = this.c, pt = c && c.myPet && c.pets.get(c.myPet);
    if (!pt || !EN[e.type].hostile) return '';
    const m = ELEMENTS[pt.el].mult[e.type] ?? 1;
    return m > 1.05 ? ` <span class="good">· weak to ${ELEMENTS[pt.el].short} (×${m})</span>` : m < 0.95 ? ` <span class="bad">· resists ${ELEMENTS[pt.el].short} (×${m})</span>` : '';
  },

  // ------------------------------------------------------ summon panel ---
  toggleSummon(on) {
    const open = on ?? $('summon').classList.contains('hidden');
    if (open) this.renderSummon();
    this.toggle('summon', open);
  },
  renderSummon() {
    const c = this.c, cur = c.myPet && c.pets.get(c.myPet);
    const aff = E => Object.entries(E.mult).filter(([k]) => EN[k] && EN[k].hostile && E.mult[k] !== 1).sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `<span class="${v > 1 ? 'g' : 'w'}">${v > 1 ? '▲' : '▼'} ${EN[k].n} ×${v}</span>`).join('');
    const sk = c.sk('elementalism');
    $('sgrid').innerHTML = EL_LIST.map(k => {
      const E = ELEMENTS[k], locked = sk < EL_AT[k];
      return `<div class="ecard ${cur && cur.el === k ? 'cur' : ''} ${locked ? 'locked' : ''}" data-el="${k}" style="--c:${E.color}">${locked ? `<div class="lockt">🔒 Elementalism ${EL_AT[k]}</div>` : ''}
        <div class="ei">${E.icon}</div><div class="en">${E.n}</div><div class="et">${E.title}</div>
        <div class="st"><span>❤ ${E.hp}</span><span>➶ ${E.speed}</span><span>${E.fly ? 'Flies' : 'Walks'}</span></div>
        <h5>Attack</h5><div><b>${E.attack.n}</b> — ${this.atkText(E)}</div>
        <h5>Special</h5><div><b>${E.special.n}</b> — ${E.special.desc}</div>
        <h5>Bonus</h5><div class="g">${E.bonus}</div>
        <h5>Weakness</h5><div class="w">${E.weak}</div>
        <h5>Affinity</h5><div class="aff">${aff(E)}</div></div>`;
    }).join('');
    const A = ABILITIES.summon;
    $('sfoot').innerHTML = `<span>Choose an elemental to bind · costs ${A.cost} energy · ${SUMMON_TIME}s channel · one elemental at a time · Elementalism ${sk}${c.sumCd > 0 ? ` · <b class="bad">recharging ${c.sumCd.toFixed(1)}s</b>` : ''}</span>` +
      (cur ? `<button id="sdismiss">Release ${ELEMENTS[cur.el].short} elemental</button>` : '');
  },
  atkText(E) {
    const A = E.attack, x = [];
    x.push(`${A.dmg} dmg`);
    if (A.radius) x.push(`area ${A.radius}`); else x.push(`range ${A.range}`);
    if (A.stun) x.push(`stuns ${A.stun}s`); if (A.burn) x.push(`burns ${A.burn}s`); if (A.slow) x.push(`slows ${A.slow}s`);
    if (A.knock) x.push('knockback'); if (A.jumps) x.push(`chains ×${A.jumps}`);
    return x.join(' · ');
  },

  // --------------------------------------------------------- cinematic ---
  cinematic(el) {
    const E = ELEMENTS[el], ci = $('cine');
    ci.style.setProperty('--c', E.color);
    ci.classList.add('on'); document.body.classList.add('cinematic');
    const t = ci.querySelector('.ttl');
    t.querySelector('.a').textContent = 'The circle opens';
    t.querySelector('.b').textContent = E.short;
    t.querySelector('.s').textContent = 'Channelling…';
    t.classList.add('on'); ci.querySelector('.chan').classList.add('on');
    this.cineCast = performance.now();
  },
  cinematicReveal(el) {
    const E = ELEMENTS[el], ci = $('cine'), t = ci.querySelector('.ttl');
    t.classList.remove('on'); void t.offsetWidth;
    t.querySelector('.a').textContent = E.n + ' answers the call';
    t.querySelector('.b').textContent = E.title;
    t.querySelector('.s').textContent = `${E.attack.n} · ${E.special.n} · ${E.bonus}`;
    t.classList.add('on'); ci.querySelector('.chan').classList.remove('on');
    this.cineCast = null;
  },
  cinematicEnd() {
    const ci = $('cine'); ci.classList.remove('on'); ci.querySelector('.ttl').classList.remove('on'); ci.querySelector('.chan').classList.remove('on');
    document.body.classList.remove('cinematic'); this.cineCast = null;
  },
  dmgNum(x, z, n, col) {
    if (!this.dnums) this.dnums = [];
    if (this.dnums.length > 40) this.dnums.shift().el.remove();
    const el = document.createElement('div'); el.className = 'dnum'; el.textContent = n; el.style.color = col;
    if (n >= 40) el.style.fontSize = '22px';
    document.body.appendChild(el);
    this.dnums.push({ el, x: x + (Math.random() - 0.5) * 0.4, z: z + (Math.random() - 0.5) * 0.4, y: Render.hAt(x, z) + 1.4, t: performance.now() });
  },
  updateDnums() {
    if (!this.dnums || !this.dnums.length || Render.failed) return;
    const now = performance.now(), v = new THREE.Vector3();
    this.dnums = this.dnums.filter(d => {
      const k = (now - d.t) / 900;
      if (k >= 1) { d.el.remove(); return false; }
      v.set(d.x, d.y + k * 1.2, d.z).project(Render.camera);
      if (v.z > 1) { d.el.style.opacity = 0; return true; }
      d.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -50%) scale(${k < 0.15 ? 1.4 - k * 2.6 : 1})`;
      d.el.style.opacity = k < 0.7 ? 1 : (1 - k) / 0.3;
      return true;
    });
  },
  xpGain() { },
  // EverQuest-style: "You have become better at Mining! (34)"
  skillUp(k, v, perk) {
    const S = SKILLS[k]; if (!S) return;
    const f = $('skfeed'), el = document.createElement('div');
    el.className = 'sku'; el.innerHTML = `<span style="color:${S.color}">${S.icon}</span> You have become better at <b>${S.n}</b>! (${v})`;
    f.appendChild(el); while (f.children.length > 4) f.firstChild.remove();
    setTimeout(() => el.classList.add('out'), 3800); setTimeout(() => el.remove(), 4600);
    const un = S.cat === 'disc' && discAbils(k).find(a => ABILITIES[a].at === v);
    if (perk || v % 25 === 0 || un) {
      const lu = $('lvlup');
      lu.innerHTML = `${S.icon} ${S.n.toUpperCase()} ${v}<small>${un ? 'New ability: ' + ABILITIES[un].n : esc((S.perks && S.perks[v]) || (v === 100 ? 'Mastered!' : 'Keep at it'))}</small>`;
      lu.classList.remove('on'); void lu.offsetWidth; lu.classList.add('on');
    }
    if (this.c) this.classChanged(this.c);
  },
  learned(d) {
    const S = SKILLS[d], lu = $('lvlup');
    lu.innerHTML = `${S.icon} ${S.n.toUpperCase()}<small>A new discipline. Use its abilities on real threats to grow it.</small>`;
    lu.classList.remove('on'); void lu.offsetWidth; lu.classList.add('on');
  },
  levelUp() { },
  screenFlash(col) { const f = $('sflash'); f.style.background = `radial-gradient(circle, ${col}cc, ${col}33 60%, transparent)`; f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); },
});
{ const _init = UI.init; UI.init = function () { _init.call(this); this.initClasses(); }; }
