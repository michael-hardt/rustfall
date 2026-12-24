// ============================================================================
// UI: weather. A season / weather / temperature badge under the clock, a
// body-warmth bar, wet and shelter status, forecast, frost on the screen edge.
// ============================================================================
(() => {
const css = `
#wxbadge { position: absolute; left: 50%; transform: translateX(-50%); top: 50px; padding: 3px 12px; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; font-size: 12px; font-weight: 600; white-space: nowrap; pointer-events: auto; cursor: default; }
#wxbadge .t { margin-left: 6px; } #wxbadge .cold { color: #9ad0ff; } #wxbadge .hot { color: #ffb070; }
#wxfc { position: absolute; left: 50%; transform: translateX(-50%); top: 76px; font-size: 11px; color: #ffd890; text-shadow: 0 1px 2px #000; white-space: nowrap; }
#warmbar { background: linear-gradient(90deg, #4a9ad8, #ffb060); }
.bar.cold { animation: pulse 1s infinite; }
#wxstat { font-size: 11px; color: #cde; text-shadow: 0 1px 2px #000; margin-top: 2px; }
#frost { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity 1s; background: radial-gradient(ellipse at center, transparent 55%, #bfe4ffaa 100%); mix-blend-mode: screen; }
#frost.heat { background: radial-gradient(ellipse at center, transparent 55%, #ff9a4088 100%); }
#wxtip { position: absolute; left: 50%; transform: translateX(-50%); top: 74px; width: 300px; padding: 9px 11px; background: #101418f0; border: 1px solid var(--line); border-radius: 10px; font-size: 12px; z-index: 30; }
#wxtip div { margin-top: 3px; color: #ccd; }
`;
const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
const _init = UI.init;
UI.init = function () {
  _init.call(this);
  const hud = $('hud');
  const f = document.createElement('div'); f.id = 'frost'; hud.insertBefore(f, hud.firstChild);
  const b = document.createElement('div'); b.id = 'wxbadge'; hud.appendChild(b);
  const fc = document.createElement('div'); fc.id = 'wxfc'; hud.appendChild(fc);
  const tip = document.createElement('div'); tip.id = 'wxtip'; tip.className = 'hidden'; hud.appendChild(tip);
  b.addEventListener('mouseenter', () => { this.wxTip(); tip.classList.remove('hidden'); });
  b.addEventListener('mouseleave', () => tip.classList.add('hidden'));
  const bar = document.createElement('div'); bar.className = 'bar'; bar.innerHTML = '<i id="warmbar"></i><span>🌡 Warmth <b id="warmval"></b></span>';
  $('bars').insertBefore(bar, $('hubar').parentElement.nextSibling);
  const ws = document.createElement('div'); ws.id = 'wxstat'; $('bars').appendChild(ws);
};
Object.assign(UI, {
  wxTip() {
    const c = this.c, w = c && c.wx; if (!w) return;
    const S = SEASONS[w.season], Wd = WEATHER[w.k];
    $('wxtip').innerHTML = `<b>${S.icon} ${S.n} · ${Wd.icon} ${Wd.n} · ${Math.round(w.temp)}°C</b>` +
      `<div>The season follows the host's real date. ${{ winter: 'Cold, snowy, little to forage and bigger wolf packs.', spring: 'Mild and rainy. Forage and animals are plentiful.', summer: 'Warm. Watch for heatwaves and thunderstorms.', autumn: 'Cooling, foggy and wet. Good foraging.' }[w.season]}</div>` +
      `<div>Stay warm: a lit campfire (+${WARM.fire}°), a roof (+${WARM.shelter}°: a lean-to, cabin or base camp) and warm gear (+${WARM.gear}° per point). Being wet costs up to ${-WARM.wet}°.</div>` +
      (Wd.speed < 1 ? `<div>${Wd.n} slows travel ${Math.round((1 - Wd.speed) * 100)}% (Athletics 50 and trail boots help).</div>` : '') +
      (w.k === 'storm' ? '<div style="color:#ffd070">⚡ Lightning strikes in the open. Get under a roof.</div>' : '') +
      (w.nextK ? `<div style="color:#ffd890">Coming: ${WEATHER[w.nextK].icon} ${WEATHER[w.nextK].n}</div>` : '');
  },
});
const _frame = UI.frame;
UI.frame = function () {
  _frame.call(this);
  const c = this.c; if (!c || !c.ready || !c.wx) return;
  const w = c.wx, b = c.body || {}, S = SEASONS[w.season], Wd = WEATHER[w.k];
  const tc = w.temp <= 0 ? 'cold' : w.temp >= 28 ? 'hot' : '';
  const html = `${S.icon} ${S.n} · ${Wd.icon} ${Wd.n}<span class="t ${tc}">${Math.round(w.temp)}°C</span>`;
  const bg = $('wxbadge'); if (bg.dataset.h !== html) { bg.dataset.h = html; bg.innerHTML = html; }
  const fc = w.nextK ? `${WEATHER[w.nextK].icon} ${WEATHER[w.nextK].n} rolling in…` : '';
  if ($('wxfc').textContent !== fc) $('wxfc').textContent = fc;
  const warm = b.warm == null ? 100 : b.warm;
  $('warmbar').style.width = warm + '%'; $('warmval').textContent = warm < 25 ? 'Freezing' : warm < 50 ? 'Chilly' : b.heat > 60 ? 'Overheating' : warm >= 90 ? 'Warm' : 'OK';
  $('warmbar').parentElement.classList.toggle('cold', warm < 25 || b.heat >= 90);
  const s = [b.byFire ? '🔥 By the fire' : '', b.shelt ? '🏠 Sheltered' : '', b.wet > 15 ? `💧 Wet ${b.wet}%` : '', `feels ${b.feels == null ? '?' : b.feels}°C`].filter(Boolean).join(' · ');
  if ($('wxstat').textContent !== s) $('wxstat').textContent = s;
  const fr = $('frost'), heat = b.heat > 50;
  fr.classList.toggle('heat', heat);
  fr.style.opacity = heat ? String(clamp((b.heat - 50) / 50, 0, 0.8)) : String(clamp((50 - warm) / 50, 0, 0.9));
};
// shelter and cold-weather gear in the craft menu
CATS.find(c => c[0] === 'Survival')[1].push('shelter');
CATS.find(c => c[0] === 'Workbench')[1].push('fur_coat', 'oilskin');
})();
