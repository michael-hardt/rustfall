// ============================================================================
// UI: companion dog. A small frame under the health bars (name, bond, fed,
// sniff), and the dog panel (U): rename, bond and perks, treats, commands.
// ============================================================================
(() => {
const css = `
#dogframe { margin-top: 6px; padding: 5px 8px; background: #0008; border: 1px solid #fff2; border-radius: 9px; font-size: 11px; cursor: pointer; pointer-events: auto; }
#dogframe .nm { font-weight: 700; color: #ffd890; } #dogframe .bb { height: 5px; background: #ffffff18; border-radius: 3px; margin-top: 3px; overflow: hidden; } #dogframe .bb i { display: block; height: 100%; background: linear-gradient(90deg, #c88040, #ffd890); }
#dogframe .st { color: #ccb; margin-top: 2px; } #dogframe .hungry { color: #ff9a70; }
#dogp { width: min(560px, 94vw); padding: 16px 18px; max-height: 88vh; overflow: auto; }
#dogp .top { display: flex; gap: 14px; align-items: center; }
#dogp .pic { width: 88px; height: 88px; border-radius: 12px; background: radial-gradient(circle at 50% 40%, #4a3a2a, #1a1410); display: flex; align-items: center; justify-content: center; font-size: 52px; }
#dogp input { background: #0006; border: 1px solid #fff3; color: #fff; border-radius: 6px; padding: 3px 7px; font-size: 15px; font-weight: 700; width: 160px; }
#dogp .bond { height: 10px; background: #ffffff14; border-radius: 5px; margin: 6px 0 2px; overflow: hidden; } #dogp .bond i { display: block; height: 100%; background: linear-gradient(90deg, #c88040, #ffd890); }
#dogp .perk { display: flex; gap: 8px; padding: 5px 0; border-top: 1px solid #ffffff10; font-size: 12px; } #dogp .perk .lv { width: 34px; color: #998; text-align: right; } #dogp .perk.on b { color: #ffd890; } #dogp .perk:not(.on) { opacity: .5; }
#dogp .treats { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; } #dogp .treats button { display: flex; align-items: center; gap: 4px; }
#dogp .cmds { display: flex; gap: 8px; margin-top: 8px; }
`;
const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
const _init = UI.init;
UI.init = function () {
  _init.call(this);
  const f = document.createElement('div'); f.id = 'dogframe'; f.className = 'hidden'; $('bars').appendChild(f);
  f.addEventListener('click', () => this.toggleDog(true));
  const p = document.createElement('div'); p.id = 'dogp'; p.className = 'ppanel hidden'; document.body.appendChild(p);
  p.addEventListener('click', e => this.dogClick(e));
};
const _any = UI.anyPanel;
UI.anyPanel = function () { return _any.call(this) || !$('dogp').classList.contains('hidden'); };
const _esc = UI.escapeMore;
UI.escapeMore = function () { if (!$('dogp').classList.contains('hidden')) { this.toggleDog(false); return true; } return _esc ? _esc.call(this) : false; };
Object.assign(UI, {
  toggleDog(on) {
    const c = this.c; if (!c) return;
    if (!c.myDog && on !== false) return this.toast('No dog yet. From day 2 a stray turns up in the wild (listen for whimpering): feed it 3 times to befriend it.');
    this.toggle('dogp', on); if (!$('dogp').classList.contains('hidden')) this.renderDog();
  },
  dogChanged() { if (!$('dogp').classList.contains('hidden')) this.renderDog(); },
  renderDog() {
    const c = this.c, d = c && c.myDog; if (!d) { $('dogp').classList.add('hidden'); return; }
    const B = DOG_BREEDS[d.breed], foods = Object.keys(DOG_FOOD).filter(k => c.inv[k] > 0);
    let h = `<button class="x" data-act="close">×</button>`;
    h += `<div class="top"><div class="pic">🐶</div><div style="flex:1"><input id="dogname" maxlength="16" value="${esc(d.name)}"> <button data-act="rename">Rename</button>`;
    h += `<div class="dim" style="margin-top:4px">${esc(B.n)}: ${esc(B.desc)}</div>`;
    h += `<div class="bond"><i style="width:${d.bond}%"></i></div><div style="font-size:12px">Bond <b>${Math.floor(d.bond)}</b> / 100 · ${d.ko ? `<span class="bad">recovering (${d.ko}s)</span>` : d.fed > 0 ? `fed for ${fmtTime(d.fed)}` : '<span class="bad">hungry: won\'t sniff, fetch or fight</span>'}</div></div></div>`;
    h += `<div class="dim" style="margin-top:8px">Bond grows from doing things together: feeding (once a minute), petting (click it), travelling, its finds, and fighting at your side.</div>`;
    h += `<div style="margin-top:8px"><b style="font-size:12px">Treats</b> <span class="dim" style="font-size:11px">(Shift-click your dog to feed the best one)</span><div class="treats">${foods.length ? foods.map(k => `<button data-feed="${k}">${icon(k, 18)} ${esc(IT[k].n)} <span class="dim">${c.inv[k]}</span></button>`).join('') : '<span class="dim">Nothing a dog would eat. Meat, fish, jerky, bone, or Dog Biscuits (2 bone + 2 berries at a campfire).</span>'}</div></div>`;
    h += `<div class="cmds"><button data-cmd="sniff" ${d.bond >= 25 && !d.sniffCd ? '' : 'disabled'}>👃 Sniff <kbd>N</kbd>${d.sniffCd ? ` (${d.sniffCd}s)` : ''}</button><button data-cmd="stay">${d.stay ? '🐕 Come' : '✋ Stay'} <kbd>Shift+N</kbd></button></div>`;
    h += `<div style="margin-top:10px">${DOG_PERKS.map(q => `<div class="perk ${d.bond >= q.at ? 'on' : ''}"><span class="lv">${q.at}</span><div><b>${esc(q.n)}</b> · ${esc(q.d)}</div></div>`).join('')}</div>`;
    // keep a half-typed name (and the cursor) through redraws: bond and timers update often
    const old = $('dogname'), typing = old && document.activeElement === old, val = old ? old.value : null, sel = typing ? [old.selectionStart, old.selectionEnd] : null;
    const keep = old && (typing || (old.dataset.edited && val !== d.name));
    $('dogp').innerHTML = h;
    const inp = $('dogname');
    if (keep) { inp.value = val; inp.dataset.edited = 1; }
    if (typing) { inp.focus(); inp.setSelectionRange(sel[0], sel[1]); }
    inp.addEventListener('input', () => { inp.dataset.edited = 1; });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); this.dogRename(); } else if (e.key === 'Escape') inp.blur(); });
  },
  dogRename() {
    const c = this.c, inp = $('dogname'); if (!c || !inp) return;
    const v = inp.value.replace(/[<>&"]/g, '').trim().slice(0, 16);
    if (!v) return this.toast('Type a name first.', 'bad');
    c.dogName(v); delete inp.dataset.edited; inp.blur();
    this.toast(`Your dog is now called ${v}.`, 'good');
  },
  dogClick(e) {
    const c = this.c, t = e.target.closest('[data-act],[data-feed],[data-cmd]'); if (!t || !c) return;
    if (t.dataset.act === 'close') return this.toggleDog(false);
    if (t.dataset.act === 'rename') { this.dogRename(); return; }
    if (t.dataset.feed) { c.dogFeed(t.dataset.feed); setTimeout(() => this.renderDog(), 300); }
    if (t.dataset.cmd && !t.disabled) { c.dogCmd(t.dataset.cmd); setTimeout(() => this.renderDog(), 300); }
  },
});
const _frame = UI.frame;
UI.frame = function () {
  _frame.call(this);
  const c = this.c, f = $('dogframe'); if (!c || !c.ready || !f) return;
  const d = c.myDog; f.classList.toggle('hidden', !d); if (!d) return;
  const html = `<span class="nm">🐾 ${esc(d.name)}</span> <span class="dim">bond ${Math.floor(d.bond)}</span><div class="bb"><i style="width:${d.bond}%"></i></div><div class="st">${d.ko ? '<span class="hungry">recovering…</span>' : d.fed > 0 ? '' : '<span class="hungry">hungry</span> · '}${d.stay ? 'staying · ' : ''}${d.bond >= 25 ? (d.sniffCd ? `sniff ${d.sniffCd}s` : 'N: sniff') : `sniff at bond 25`}</div>`;
  if (f.dataset.h !== html) { f.dataset.h = html; f.innerHTML = html; }
};
CATS.find(c => c[0] === 'Survival')[1].push('dog_biscuit');
})();
