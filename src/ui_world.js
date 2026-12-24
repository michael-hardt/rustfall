// ============================================================================
// UI: the boss health bar, and a hint when you stand on the Sinkhole rope.
// ============================================================================
(() => {
const css = document.createElement('style');
css.textContent = `
#bossbar{position:absolute;left:50%;top:92px;transform:translateX(-50%);width:420px;max-width:70vw;pointer-events:none;z-index:6;display:none;text-align:center;font:600 13px system-ui;color:#ffd8c8;text-shadow:0 1px 3px #000}
#bossbar .bb{height:12px;margin-top:3px;background:#0009;border:1px solid #a04030;border-radius:6px;overflow:hidden}
#bossbar .bb i{display:block;height:100%;background:linear-gradient(90deg,#c02818,#ff6030);transition:width .2s}
#bossbar.en .bb i{background:linear-gradient(90deg,#ff2010,#ffb030);animation:bbp .5s infinite alternate}
@keyframes bbp{from{filter:brightness(1)}to{filter:brightness(1.4)}}
#bossbar .tip{font:11px system-ui;color:#e8c8b8;opacity:.85;margin-top:2px}`;
document.head.appendChild(css);
document.body.insertAdjacentHTML('beforeend', '<div id="bossbar"><div class="nm"></div><div class="bb"><i></i></div><div class="tip">Red on the ground: get out, or dodge-roll through it (Space)</div></div>');
const _frame = UI.frame;
UI.frame = function () {
  _frame.call(this);
  const c = this.c, el = $('bossbar'); if (!c || !el) return;
  const b = c.boss;
  el.style.display = b ? 'block' : 'none';
  if (!b) return;
  const D = EN[b.k], f = Math.max(0, b.hp / b.max);
  const nm = `☠ ${D.n}${b.en ? ' · ENRAGED' : ''}  ${Math.ceil(f * 100)}%`;
  const n = el.querySelector('.nm'); if (n.textContent !== nm) n.textContent = nm;
  el.querySelector('i').style.width = (f * 100) + '%';
  el.classList.toggle('en', !!b.en);
};
})();
