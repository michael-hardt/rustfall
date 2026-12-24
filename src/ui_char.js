// ============================================================================
// UI: titles, sockets/heirlooms/maker's marks in the character panel,
// speciality picks on skill cards, the commissions board (J → Orders),
// the cabin comfort line, and the heavy-swing charge meter.
// ============================================================================
(() => {
const near = (c, type, r = 5) => { for (const b of c.buildings.values()) if (b.t === type) { const [x, y] = bcenter(b); if (dist(x, y, c.px, c.py) <= r) return true; } return false; };
const qCol = k => QUALITY[qOf(k)] ? QUALITY[qOf(k)].c : '#ddd';
CATS.find(c => c[0] === 'Survival')[1].push('tanning_rack', 'cabin');
CATS.splice(CATS.findIndex(c => c[0] === 'Workbench') + 1, 0,
  ['Leatherwork', ['leather', 'leather_cap', 'bracers', 'moccasins', 'bandolier', 'trapper_coat', 'rug']],
  ['Home', ['bed', 'stove', 'shelf', 'mount']],
  ['Gems', Object.keys(GEMS)]);

const css = document.createElement('style');
css.textContent = `
#char .ttl{margin:6px 0 2px;font-size:12px} #char .ttl select{background:#1c2026;color:#ffd890;border:1px solid #444;border-radius:4px;padding:2px 4px;font:12px system-ui}
#char .gd{margin-top:8px;border-top:1px solid #333;padding-top:6px} #char .gd h4{margin:2px 0 4px;font-size:12px;color:#cfc4a8}
#char .gr{display:grid;grid-template-columns:30px 1fr;gap:2px 6px;align-items:center;margin-bottom:5px;font-size:11px}
#char .gr .sk{display:flex;gap:4px;flex-wrap:wrap;margin-top:2px} #char .sock{width:20px;height:20px;border-radius:50%;border:2px solid #776;background:#15181c;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
#char .sock.full{border-color:#cdb} #char .gem{border:1px solid #555;background:#20252b;border-radius:4px;padding:0 3px;cursor:pointer;color:#ddd;font-size:11px}
#char .heir{color:#ffd860} #char .mk{color:#9ad0ff} .specs{display:flex;gap:6px;margin-top:5px;flex-wrap:wrap} .specs button{flex:1;min-width:120px;display:block!important;text-align:left;line-height:1.3;background:#1e252c;border:1px solid #555;color:#ddd;border-radius:5px;padding:4px 6px;font-size:11px;cursor:pointer}
.specs button.on{border-color:#ffd860;background:#33301e;color:#ffe8a0} .specs button b{display:block;font-size:12px}
#heavybar{position:fixed;left:50%;top:58%;transform:translateX(-50%);width:90px;height:6px;background:#0008;border-radius:3px;display:none;pointer-events:none}
#heavybar i{display:block;height:100%;border-radius:3px;background:#e8d0a0} #heavybar.ready i{background:#ffb040;box-shadow:0 0 8px #ffa040}
#jr .cm{display:grid;grid-template-columns:40px 1fr auto;gap:6px;align-items:center;border:1px solid #333;border-radius:6px;padding:6px;margin:5px 0}
#jr .post{border:1px dashed #555;border-radius:6px;padding:6px;margin-top:8px;font-size:12px} #jr .post select,#jr .post input{background:#1c2026;color:#ddd;border:1px solid #444;border-radius:4px;font:12px system-ui;margin:2px}
#jr .post input{width:44px} .ttlist{display:grid;grid-template-columns:1fr 1fr;gap:3px 10px;font-size:11px;margin-top:6px} .ttlist .on{color:#ffd890} .ttlist .off{color:#777}`;
document.head.appendChild(css);
document.body.insertAdjacentHTML('beforeend', '<div id="heavybar"><i></i></div>');

const sockHtml = (c, slot, k) => {
  const n = SOCKETS[qOf(k)] || 0, cur = (c.ch.sock || {})[k] || [], H = c.heirOf(k), by = (c.ch.sig || {})[k];
  if (!n && H.t < 0 && !by && !(H.u > 0.05)) return '';
  const next = HEIR[H.t + 1];
  let h = `<div class="gr">${icon(k, 28)}<div><b style="color:${qCol(k)}">${esc(IT[k].n)}</b>`;
  if (H.t >= 0) h += ` <span class="heir">✦ ${HEIR[H.t].n} (+${Math.round(HEIR[H.t].m * 100)}%)</span>`;
  if (by) h += ` <span class="mk">· made by ${esc(by)}</span>`;
  if (next) h += `<div class="dim">${Math.floor(H.u * 100)}% worn in · ${next.n} at ${next.at * 100}%</div>`;
  if (n) {
    const gems = Object.keys(GEMS).filter(g => c.inv[g] > 0);
    h += `<div class="sk">`;
    for (let i = 0; i < n; i++) {
      const g = cur[i];
      if (g) h += `<span class="sock full" data-unsock="${slot}:${i}" title="${esc(IT[g].n)}: ${esc(GEMS[g].d)}. Click to pry it out.">${icon(g, 14)}</span>`;
      else h += `<span class="sock" title="Empty socket">·</span>${gems.map(gg => `<span class="gem" data-sock="${slot}:${i}:${gg}" title="Set ${esc(IT[gg].n)}: ${esc(GEMS[gg].d)}">${icon(gg, 12)}</span>`).join('')}`;
    }
    h += `</div>`;
  }
  return h + `</div></div>`;
};

const _rc = UI.renderChar;
UI.renderChar = function () {
  _rc.call(this);
  const c = this.c; if (!c || !c.ch) return;
  const ch = c.ch, head = document.querySelector('#char h2');
  if (head) {
    const opts = [`<option value="">(no title)</option>`].concat(ch.titles.map(id => { const T_ = TITLES.find(t => t.id === id); return T_ ? `<option value="${id}" ${ch.title === id ? 'selected' : ''}>${esc(T_.t)}</option>` : ''; }));
    head.insertAdjacentHTML('afterend', `<div class="ttl">🏅 Title: ${ch.titles.length ? `<select data-title="1">${opts.join('')}</select>` : '<span class="dim">none yet</span>'} <span class="dim">· ${ch.titles.length}/${TITLES.length} earned (J → Titles)</span></div>`);
  }
  const stats = document.querySelector('#char .stats');
  if (!stats) return;
  let h = '';
  const KB = KIT_BONUS[ch.kit];
  if (ch.kit >= 2) stats.insertAdjacentHTML('beforeend', `<span class="cap" style="grid-column:1/3">🧵 Trapper's Kit ${ch.kit}/4${KB ? ': ' + esc(KB.d) : ' (3 pieces for a bonus)'}</span>`);
  if (ch.cabin) stats.insertAdjacentHTML('beforeend', `<span class="cap" style="grid-column:1/3">🏠 Cabin comfort <b>${ch.comfort}</b>: resting at home gives ${Math.round((240 + ch.comfort * 25) / 60)} min Well Rested</span>`);
  for (const s of GEAR_SLOTS) { const k = c.eq && c.eq[s]; if (k) h += sockHtml(c, s, k); }
  if (h) stats.insertAdjacentHTML('afterend', `<div class="gd"><h4>💎 Sockets & history <span class="dim">· set gems at a workbench · gear you keep using (and repairing) grows into an heirloom</span></h4>${h}</div>`);
};
addEventListener('click', e => {
  const c = UI.c; if (!c) return;
  const so = e.target.closest('[data-sock]'); if (so) { const [s, i, g] = so.dataset.sock.split(':'); c.socket(s, +i, g); return; }
  const un = e.target.closest('[data-unsock]'); if (un) { const [s, i] = un.dataset.unsock.split(':'); c.unsocket(s, +i); return; }
  const sp = e.target.closest('[data-spec]'); if (sp) { const [sk, k] = sp.dataset.spec.split(':'); c.pickSpec(sk, k); return; }
});
addEventListener('change', e => { const t = e.target.closest && e.target.closest('[data-title]'); if (t && UI.c) UI.c.setTitle(t.value || null); });
UI.charChanged = function () {
  if (!$('char').classList.contains('hidden')) this.renderChar();
  if ($('skills') && !$('skills').classList.contains('hidden') && this.renderSkills) this.renderSkills();
  if ($('jr') && !$('jr').classList.contains('hidden')) this.renderJournal();
};
UI.commChanged = function () { if ($('jr') && !$('jr').classList.contains('hidden') && this.jrTab === 'orders') this.renderJournal(); };

// tooltip: sockets, history and maker
const _ct = UI.charTip;
UI.charTip = function (e) {
  _ct.call(this, e);
  const el = e.target.closest('[data-tip]'), c = this.c; if (!el || !c || !c.ch) return;
  const k = el.dataset.tip; if (!IT[k] || !IT[k].gear) return;
  const n = SOCKETS[qOf(k)] || 0, H = c.heirOf(k), by = c.ch.sig[k], gems = (c.ch.sock[k] || []).filter(Boolean);
  const bits = [];
  if (n) bits.push(`💎 ${gems.length}/${n} sockets${gems.length ? ': ' + gems.map(g => GEMS[g].d).join(', ') : ''}`);
  if (H.t >= 0) bits.push(`<span style="color:#ffd860">✦ ${HEIR[H.t].n}: stats +${Math.round(HEIR[H.t].m * 100)}%</span>`);
  if (by) bits.push(`<span style="color:#9ad0ff">Maker's mark: ${esc(by)}</span>`);
  if (IT[k].leather) bits.push('🧵 Leatherwork');
  if (bits.length) $('ctip').insertAdjacentHTML('beforeend', `<div class="d">${bits.join('<br>')}</div>`);
};

// specialities on skill cards
const _card = UI.skillCard;
UI.skillCard = function (c, k) {
  let h = _card.call(this, c, k);
  const opts = SPECS[k]; if (!opts || !c.ch) return h;
  const s = c.sk(k), cur = c.ch.spec[k];
  if (s < SPEC_AT) return h;
  const btns = opts.map(o => `<button data-spec="${k}:${o.k}" class="${cur === o.k ? 'on' : ''}" title="${cur && cur !== o.k ? 'Switch: costs an Elemental Shard, at a campfire' : ''}"><b>${cur === o.k ? '✔ ' : ''}${esc(o.n)}</b>${esc(o.d)}</button>`).join('');
  return h.replace(/<\/div>$/, `<div style="font-size:11px;margin-top:4px;color:#ffd860">${cur ? 'Speciality' : '★ Choose a speciality:'}</div><div class="specs">${btns}</div></div>`);
};

// journal: Orders and Titles tabs
const _rj = UI.renderJournal;
UI.renderJournal = function () {
  const tab = this.jrTab, c = this.c;
  if (tab !== 'orders' && tab !== 'titles') {
    _rj.call(this);
    const tabs = document.querySelector('#jr .sktabs');
    if (tabs) tabs.insertAdjacentHTML('beforeend', `<button data-tab="orders">📜 Orders${c.comm && c.comm.length ? ` (${c.comm.length})` : ''}</button><button data-tab="titles">🏅 Titles</button>`);
    return;
  }
  this.jrTab = 'bounty'; _rj.call(this); this.jrTab = tab;
  const root = $('jr'), tabs = root.querySelector('.sktabs');
  tabs.querySelectorAll('button').forEach(b => b.classList.remove('on'));
  tabs.insertAdjacentHTML('beforeend', `<button data-tab="orders" class="${tab === 'orders' ? 'on' : ''}">📜 Orders${c.comm.length ? ` (${c.comm.length})` : ''}</button><button data-tab="titles" class="${tab === 'titles' ? 'on' : ''}">🏅 Titles</button>`);
  while (tabs.nextSibling) tabs.nextSibling.remove();
  let h = '';
  if (tab === 'orders') {
    const atBoard = near(c, 'board'), myName = (c.players.get(c.me) || {}).name;
    h += `<div class="dim" style="margin-top:8px">Commissions: ask a friend to make you gear. Your payment is held on the board until someone hands in the item. Filling an order earns the camp ${COMM_RENOWN} renown and teaches the maker. Superior and Masterwork pieces carry their maker's name.</div>`;
    for (const o of c.comm) {
      const mine = o.by === myName, have = Object.keys(c.inv).some(x => c.inv[x] > 0 && qBase(x) === o.item && qOf(x) >= o.q);
      h += `<div class="cm">${icon(o.item, 34)}<div><b>${o.q > 1 ? `<span style="color:${QUALITY[o.q].c || '#ddd'}">${esc(QUALITY[o.q].n)}+</span> ` : ''}${esc(IT[o.item].n)}</b><div class="dim">for ${esc(o.by)} · pays ${Object.entries(o.reward).map(([k, n]) => `${n} ${esc(IT[k].n)}`).join(', ')}</div></div>`;
      h += mine ? `<button data-cmx="${o.id}">Withdraw</button>` : `<button data-cmf="${o.id}" ${atBoard && have ? '' : 'disabled'} title="${atBoard ? (have ? '' : 'Craft it first, and carry it (not worn)') : 'Stand at the Notice Board'}">Hand in</button>`;
      h += `</div>`;
    }
    if (!c.comm.length) h += `<div class="dim" style="margin:8px 0">No open orders.</div>`;
    const gearR = DEFS.recipes.filter(r => { const k = Object.keys(r.out)[0]; return IT[k] && IT[k].gear && !IT[k].base; });
    const pay = Object.keys(c.inv).filter(k => c.inv[k] > 0 && !IT[k].b && !IT[k].gear).sort((a, b) => IT[a].n.localeCompare(IT[b].n));
    h += `<div class="post"><b>Post an order</b> ${atBoard ? '' : '<span class="bad">(stand at the Notice Board)</span>'}<br>`;
    h += `<select id="cmItem">${gearR.map(r => { const k = Object.keys(r.out)[0]; return `<option value="${k}">${esc(IT[k].n)}</option>`; }).join('')}</select>`;
    h += `<select id="cmQ">${[1, 2, 3, 4].map(q => `<option value="${q}">${esc(QUALITY[q].n)} or better</option>`).join('')}</select><br>Pay: `;
    h += `<select id="cmPay">${pay.map(k => `<option value="${k}">${esc(IT[k].n)} (${c.inv[k]})</option>`).join('')}</select> × <input id="cmN" type="number" min="1" value="5"> `;
    h += `<button data-cmpost="1" ${atBoard && pay.length ? '' : 'disabled'}>Post</button></div>`;
  } else {
    const ch = c.ch || { titles: [], deeds: {} };
    h += `<div class="dim" style="margin-top:8px">Titles show over your name for everyone. Choose yours in the character panel (I). Skill marks also appear on your model at skill 50: ${MARKS.map(m => `${esc(SKILLS[m.sk].n)} gives ${esc(m.n)}`).join('; ')}.</div><div class="ttlist">`;
    for (const T_ of TITLES) {
      const got = ch.titles.includes(T_.id);
      const prog = T_.sk ? `${Math.floor(c.sk(T_.sk))}/${T_.at}` : `${Math.min(T_.at, Math.floor((ch.deeds[T_.deed] || 0) / (T_.deed === 'stormS' ? 60 : 1)))}/${T_.deed === 'stormS' ? T_.at / 60 : T_.at}`;
      h += `<div class="${got ? 'on' : 'off'}">${got ? '🏅' : '○'} <b>${esc(T_.t)}</b> · ${esc(T_.how)}${got ? '' : ` <span class="dim">${prog}</span>`}</div>`;
    }
    h += `</div>`;
  }
  root.insertAdjacentHTML('beforeend', h);
};
const _jc = UI.jrClick;
UI.jrClick = function (e) {
  const c = this.c;
  const f = e.target.closest('[data-cmf]'); if (f && !f.disabled) return c.commFill(+f.dataset.cmf);
  const x = e.target.closest('[data-cmx]'); if (x) return c.commCancel(+x.dataset.cmx);
  const p = e.target.closest('[data-cmpost]'); if (p && !p.disabled) { const k = $('cmPay').value, n = Math.max(1, +$('cmN').value | 0); c.commPost($('cmItem').value, +$('cmQ').value, { [k]: n }); SFX.play('pick'); return; }
  if (e.target.closest('select,input')) return;
  return _jc.call(this, e);
};

// heavy swing meter
const _frame = UI.frame;
UI.frame = function () {
  _frame.call(this);
  const c = this.c, hb = $('heavybar'); if (!c || !hb) return;
  const v = c.heavyC || 0;
  hb.style.display = v > 0.12 ? 'block' : 'none';
  if (v > 0.12) { hb.firstChild.style.width = Math.min(100, v / HEAVY.max * 100) + '%'; hb.classList.toggle('ready', v >= HEAVY.charge); }
};
})();
