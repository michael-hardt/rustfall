// ============================================================================
// Touch controls: phones and tablets.
//   left half      a floating joystick (walks relative to the camera)
//   right half     drag to look around; pinch with two fingers to zoom
//   buttons        Act (hold = gather / attack / place), Heavy (hold), Roll,
//                  Use (E), Eat (F), plus Rotate / Cancel while placing
//   ☰ menu         craft, gear, skills, journal, dog, help, view, chat, ...
// Buttons just press the same keys the keyboard does, so every system that
// listens for a key works on touch without changes.
// Force it on a desktop with ?touch.
// ============================================================================
const TOUCH = { on: false };
(function () {
  const want = () => location.search.includes('touch') || (('ontouchstart' in window || navigator.maxTouchPoints > 0) && matchMedia('(pointer: coarse)').matches);
  TOUCH.on = want();
  let started = false;
  if (!TOUCH.on) {
    // some phones don't report a coarse pointer: switch on at the first real touch
    addEventListener('touchstart', function first(e) { removeEventListener('touchstart', first, true); if (!TOUCH.on) { TOUCH.on = true; start(); } }, { capture: true, passive: false });
    return;
  }
  function start() {
  if (started) return; started = true;
  document.documentElement.classList.add('touch');

  const css = `
html.touch, html.touch body { overscroll-behavior: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
html.touch canvas#game { touch-action: none; }
#touch { position: fixed; inset: 0; z-index: 11; pointer-events: none; }
#touch.off { display: none; }
#touch .tb { position: absolute; pointer-events: auto; touch-action: none; border-radius: 50%; display: flex; align-items: center; justify-content: center; flex-direction: column;
  background: rgba(16,19,30,.55); border: 2px solid rgba(255,255,255,.22); color: #e8eef6; font: 700 11px system-ui, sans-serif; text-shadow: 0 1px 2px #000; user-select: none; }
#touch .tb b { font-size: 20px; line-height: 1; font-weight: 400; }
#touch .tb.on { background: rgba(127,240,208,.35); border-color: #7ff0d0; }
#touch .tb.hide { display: none; }
#tact { width: 86px; height: 86px; right: calc(22px + env(safe-area-inset-right)); bottom: calc(26px + env(safe-area-inset-bottom)); }
#tact b { font-size: 28px; }
#theavy { width: 58px; height: 58px; right: calc(118px + env(safe-area-inset-right)); bottom: calc(18px + env(safe-area-inset-bottom)); }
#troll  { width: 58px; height: 58px; right: calc(112px + env(safe-area-inset-right)); bottom: calc(86px + env(safe-area-inset-bottom)); }
#tuse   { width: 54px; height: 54px; right: calc(44px + env(safe-area-inset-right)); bottom: calc(124px + env(safe-area-inset-bottom)); }
#teat   { width: 46px; height: 46px; right: calc(176px + env(safe-area-inset-right)); bottom: calc(60px + env(safe-area-inset-bottom)); }
#ttool  { width: 46px; height: 46px; right: calc(180px + env(safe-area-inset-right)); bottom: calc(118px + env(safe-area-inset-bottom)); }
#trot   { width: 54px; height: 54px; right: calc(112px + env(safe-area-inset-right)); bottom: calc(150px + env(safe-area-inset-bottom)); }
#tcancel{ width: 54px; height: 54px; right: calc(176px + env(safe-area-inset-right)); bottom: calc(150px + env(safe-area-inset-bottom)); }
#tmenu  { width: 44px; height: 44px; border-radius: 10px; left: calc(10px + env(safe-area-inset-left)); top: calc(70px + env(safe-area-inset-top)); }
#tjoy { position: absolute; width: 120px; height: 120px; margin: -60px 0 0 -60px; border-radius: 50%; border: 2px solid rgba(255,255,255,.25); background: rgba(0,0,0,.18); display: none; }
#tjoy i { position: absolute; left: 50%; top: 50%; width: 50px; height: 50px; margin: -25px 0 0 -25px; border-radius: 50%; background: rgba(255,255,255,.35); border: 2px solid rgba(255,255,255,.5); }
#tdrawer { position: absolute; pointer-events: auto; left: calc(62px + env(safe-area-inset-left)); top: calc(70px + env(safe-area-inset-top)); display: grid; grid-template-columns: repeat(4, 64px); gap: 6px;
  padding: 8px; background: rgba(16,19,30,.94); border: 1px solid rgba(255,255,255,.12); border-radius: 12px; }
#tdrawer button { flex-direction: column; justify-content: center; height: 56px; padding: 2px; font-size: 11px; gap: 2px; }
#tdrawer button b { font-size: 20px; font-weight: 400; }
#trotate { position: fixed; left: 50%; transform: translateX(-50%); top: 40%; z-index: 25; background: rgba(16,19,30,.92); color: #dfe6ee; display: none; text-align: center; font: 13px system-ui, sans-serif; padding: 10px 14px; border-radius: 10px; border: 1px solid rgba(255,255,255,.15); pointer-events: auto; }
#trotate b { font-size: 20px; margin-right: 6px; }

/* a smaller HUD for small screens */
html.touch #bars { width: 150px; left: calc(10px + env(safe-area-inset-left)); top: 8px; }
html.touch .bar { height: 15px; margin-bottom: 4px; } html.touch .bar span { line-height: 14px; font-size: 10px; }
html.touch #side { width: 118px; right: calc(8px + env(safe-area-inset-right)); top: 8px; }
html.touch #minimap { width: 118px; height: 118px; }
html.touch #objectives, html.touch #plist { display: none; }
html.touch #clock { top: 6px; padding: 3px 12px; font-size: 12px; }
html.touch #roomcode { top: 32px; }
html.touch #btns, html.touch #lockhint { display: none !important; }
html.touch #hotbar { bottom: calc(6px + env(safe-area-inset-bottom)); padding: 4px; gap: 3px; max-width: max(200px, calc(100vw - 420px)); overflow-x: auto; left: calc(50% - 40px); }
html.touch .slot { width: 40px; height: 40px; flex: none; } html.touch .slot.tool { width: 48px; } html.touch .slot .key, html.touch .slot .lbl { display: none; }
html.touch #chatlog { width: min(300px, 40vw); bottom: 60px; font-size: 11px; left: calc(10px + env(safe-area-inset-left)); }
html.touch #chatin { width: min(360px, 60vw); bottom: auto; top: 40%; }
html.touch #toasts { top: 52px; } html.touch .toast { font-size: 12px; padding: 5px 12px; max-width: 60vw; } html.touch .toast.big { font-size: 14px; }

/* panels fill the screen and scroll */
html.touch .panel, html.touch .ppanel { left: env(safe-area-inset-left) !important; right: env(safe-area-inset-right) !important; top: 0 !important; bottom: 0 !important; transform: none !important;
  width: auto !important; max-width: none !important; height: auto !important; max-height: none !important; border-radius: 0 !important; overflow-y: auto !important; -webkit-overflow-scrolling: touch; touch-action: pan-y; z-index: 30 !important; }
html.touch .panel .x, html.touch .ppanel .x { font-size: 26px !important; padding: 4px 12px !important; }
html.touch #craft .cols { grid-template-columns: 1fr 1fr; }
@media (max-width: 640px) { html.touch #craft .cols, html.touch #help .hb { grid-template-columns: 1fr; } }
html.touch #rtip { position: fixed !important; left: auto !important; right: 8px !important; top: auto !important; bottom: 8px !important; }
html.touch #lobby .card { padding: 16px 18px; max-height: 100dvh; }
html.touch #lobby h1 { font-size: 34px; }
@media (orientation: portrait) {
  html.touch.ingame:not(.rotok) #trotate { display: block; }
  html.touch #clock { left: calc(10px + env(safe-area-inset-left)); transform: none; top: 62px; }
  html.touch #wxbadge { left: calc(10px + env(safe-area-inset-left)); transform: none; top: 90px; }
  html.touch #roomcode { left: calc(10px + env(safe-area-inset-left)); transform: none; top: 118px; }
  html.touch #nighttype { display: none; }
  html.touch #tmenu { top: auto; left: auto; right: calc(10px + env(safe-area-inset-right)); top: 134px; }
  html.touch #tdrawer { left: auto; right: calc(10px + env(safe-area-inset-right)); top: 184px; }
  html.touch #hotbar { left: 8px; transform: none; max-width: calc(100vw - 16px); bottom: calc(220px + env(safe-area-inset-bottom)); }
  html.touch #abil { bottom: calc(270px + env(safe-area-inset-bottom)); }
  html.touch #toasts { top: 150px; }
  html.touch #chatlog { bottom: 290px; }
}
`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const vp = document.querySelector('meta[name=viewport]');
  if (vp) vp.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';

  const C = () => (typeof client !== 'undefined' ? client : null);
  const panelOpen = () => [...document.querySelectorAll('.panel, .ppanel')].some(el => el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden');
  const fakeKey = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code.replace(/^Key|^Digit/, '').toLowerCase(), bubbles: true }));
  const tap = code => { fakeKey(code, true); setTimeout(() => fakeKey(code, false), 60); };

  let root, joy, knob, drawer;
  const btn = (id, icon, label, onDown, onUp) => {
    const b = document.createElement('div'); b.className = 'tb'; b.id = id; b.innerHTML = `<b>${icon}</b>${label}`;
    b.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); if (typeof SFX !== 'undefined') SFX.unlock(); b.classList.add('on'); onDown && onDown(); }, { passive: false });
    const up = e => { e.preventDefault(); e.stopPropagation(); b.classList.remove('on'); onUp && onUp(); };
    b.addEventListener('touchend', up, { passive: false }); b.addEventListener('touchcancel', up, { passive: false });
    root.appendChild(b); return b;
  };

  function build() {
    root = document.createElement('div'); root.id = 'touch'; root.className = 'off'; document.body.appendChild(root);
    joy = document.createElement('div'); joy.id = 'tjoy'; knob = document.createElement('i'); joy.appendChild(knob); root.appendChild(joy);
    btn('tact', '✋', 'Act', () => { const c = C(); if (c) { c.mdown = true; c.clickEdge = true; } }, () => { const c = C(); if (c) { c.mdown = false; c.lastPlaced = null; c.mode = null; } });
    btn('theavy', '💪', 'Heavy', () => { const c = C(); if (!c) return; if (c.sel) { c.sel = null; UI.invChanged(); } else c.rdown = true; }, () => { const c = C(); if (c) { c.rdown = false; c.lastRemoved = null; } });
    btn('troll', '🌀', 'Roll', () => fakeKey('Space', true), () => fakeKey('Space', false));
    btn('tuse', '🔎', 'Use', () => tap('KeyE'));
    btn('teat', '🍖', 'Eat', () => tap('KeyF'));
    btn('ttool', '🔫', 'Rifle', () => tap('KeyQ'));
    btn('trot', '⟳', 'Rotate', () => tap('KeyR'));
    btn('tcancel', '✕', 'Cancel', () => tap('Escape'));
    const m = btn('tmenu', '☰', '', () => drawer.classList.toggle('hidden')); m.style.borderRadius = '10px';
    drawer = document.createElement('div'); drawer.id = 'tdrawer'; drawer.className = 'hidden';
    const items = [['⚒', 'Craft', 'KeyC'], ['🎒', 'Gear', 'KeyI'], ['📈', 'Skills', 'KeyK'], ['📖', 'Journal', 'KeyJ'], ['🐕', 'Dog', 'KeyU'], ['👃', 'Sniff', 'KeyN'], ['🐾', 'Pet', 'KeyT'], ['💬', 'Chat', 'Enter'],
      ['🎥', 'View', 'KeyV'], ['🔇', 'Sound', 'KeyM'], ['💾', 'Save', 'KeyP'], ['❓', 'Help', 'KeyH'], ['⛶', 'Full', 'full']];
    for (const [ic, n, code] of items) {
      const b = document.createElement('button'); b.innerHTML = `<b>${ic}</b>${n}`;
      b.addEventListener('click', e => {
        e.stopPropagation(); drawer.classList.add('hidden');
        if (code === 'full') { const d = document.documentElement; if (document.fullscreenElement) document.exitFullscreen(); else if (d.requestFullscreen) d.requestFullscreen().catch(() => UI.toast('Fullscreen isn\'t available here: try "Add to Home Screen".')); else UI.toast('Fullscreen isn\'t available here: try "Add to Home Screen".'); return; }
        if (code === 'Enter') { $('chatin').focus(); return; }
        tap(code);
      });
      drawer.appendChild(b);
    }
    root.appendChild(drawer);
    const rot = document.createElement('div'); rot.id = 'trotate'; rot.innerHTML = '<b>📱↻</b>Sideways gives you a wider view. <u>OK</u>'; document.body.appendChild(rot);
    rot.addEventListener('click', () => document.documentElement.classList.add('rotok'));
    setTimeout(() => document.documentElement.classList.add('rotok'), 20000);
  }

  // ------------------------------------------------ joystick + look + pinch
  let joyId = null, joyO = null, lookId = null, lookP = null, pinch = null;
  const JR = 50;
  function setMove(dx, dy) {
    const c = C(); if (!c) return;
    const k = c.keys, l = Math.hypot(dx, dy), on = l > 12;
    const nx = on ? dx / l : 0, ny = on ? dy / l : 0;
    k.KeyW = on && ny < -0.38; k.KeyS = on && ny > 0.38; k.KeyA = on && nx < -0.38; k.KeyD = on && nx > 0.38;
  }
  const UI_SEL = 'button, input, textarea, select, a, label, .tb, #tdrawer, #trotate, #hotbar, .slot, .panel, .ppanel, #abil, #side, #minimap, #dogframe, #petframe, #wxbadge, #wxtip, #roomcode, #bossbar, #lobby, #overlay button, [data-k], [data-act]';
  function onStart(e) {
    if (!C() || !C().ready || panelOpen()) return;
    if (e.target && e.target.closest && e.target.closest(UI_SEL)) return;
    e.preventDefault();
    if (typeof SFX !== 'undefined') SFX.unlock();
    drawer.classList.add('hidden');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.42 && joyId == null) {
        joyId = t.identifier; joyO = [t.clientX, t.clientY];
        joy.style.display = 'block'; joy.style.left = t.clientX + 'px'; joy.style.top = t.clientY + 'px'; knob.style.transform = '';
      } else if (lookId == null) { lookId = t.identifier; lookP = [t.clientX, t.clientY]; }
      else if (!pinch) { const a = [...e.touches].find(x => x.identifier === lookId); if (a) pinch = { d: Math.hypot(t.clientX - a.clientX, t.clientY - a.clientY), id: t.identifier }; }
    }
  }
  function onMove(e) {
    if (joyId == null && lookId == null) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) {
        let dx = t.clientX - joyO[0], dy = t.clientY - joyO[1]; const l = Math.hypot(dx, dy);
        if (l > JR) { dx *= JR / l; dy *= JR / l; }
        knob.style.transform = `translate(${dx}px,${dy}px)`; setMove(dx, dy);
      } else if (t.identifier === lookId && !pinch) {
        Render.look((t.clientX - lookP[0]) * 1.7, (t.clientY - lookP[1]) * 1.7); lookP = [t.clientX, t.clientY];
      }
    }
    if (pinch) {
      const a = [...e.touches].find(x => x.identifier === lookId), b = [...e.touches].find(x => x.identifier === pinch.id);
      if (a && b) { const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (Math.abs(d - pinch.d) > 24) { Render.zoomCam(d < pinch.d ? 1 : -1); pinch.d = d; } }
    }
  }
  function onEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) { joyId = null; joy.style.display = 'none'; setMove(0, 0); }
      if (t.identifier === lookId) { lookId = null; pinch = null; }
      if (pinch && t.identifier === pinch.id) pinch = null;
    }
  }

  // ----------------------------------------------- show what makes sense now
  function tick() {
    requestAnimationFrame(tick);
    const c = C(), ingame = !!(c && c.ready);
    document.documentElement.classList.toggle('ingame', ingame);
    const hide = !ingame || panelOpen();
    root.classList.toggle('off', hide);
    if (hide) { if (joyId != null) { joyId = null; joy.style.display = 'none'; setMove(0, 0); } lookId = null; pinch = null; return; }
    const placing = !!c.sel;
    $('tact').querySelector('b').textContent = placing ? '🏗' : c.fishing ? '🎣' : '✋';
    $('troll').querySelector('b').textContent = c.fishing ? '🎣' : '🌀'; $('troll').lastChild.textContent = c.fishing ? 'Reel' : 'Roll';
    $('tact').lastChild.textContent = placing ? 'Place' : 'Act';
    $('theavy').lastChild.textContent = placing ? 'Stop' : c.hoverB && c.hoverB.t !== 'pod' ? 'Pick up' : 'Heavy';
    $('trot').classList.toggle('hide', !placing && !(c.hoverB && BD[c.hoverB.t] && BD[c.hoverB.t].rot));
    $('tcancel').classList.toggle('hide', !placing);
    $('ttool').classList.toggle('hide', !c.inv.blaster);
    $('ttool').querySelector('b').textContent = c.tool === 1 ? '🪓' : '🔫';
    $('ttool').lastChild.textContent = c.tool === 1 ? 'Axe' : 'Rifle';
  }

  function wire() {
    build();
    document.addEventListener('touchstart', onStart, { passive: false });
    addEventListener('touchmove', onMove, { passive: false });
    addEventListener('touchend', onEnd); addEventListener('touchcancel', onEnd);
    // cooking: hold the Stoke button
    document.addEventListener('touchstart', e => { if (e.target.closest && e.target.closest('[data-stoke]') && UI.cooking) { e.preventDefault(); UI.cooking.stokeBtn = true; } }, { passive: false });
    document.addEventListener('touchend', () => { if (UI.cooking) UI.cooking.stokeBtn = false; });
    requestAnimationFrame(tick);
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', wire); else wire();
  } // start()
  start();
})();

// ?test&touch&touchtest: drive the touch controls with synthetic fingers and report
if (location.search.includes('touchtest')) setTimeout(function touchTest() {
  const c = typeof client !== 'undefined' && client; const out = [];
  if (!c || !c.ready) { setTimeout(touchTest, 300); return; }
  const fire = (type, el, id, x, y) => {
    const t = new Touch({ identifier: id, target: el, clientX: x, clientY: y, pageX: x, pageY: y });
    const live = type === 'touchend' ? [] : [t];
    el.dispatchEvent(new TouchEvent(type, { touches: live, targetTouches: live, changedTouches: [t], bubbles: true, cancelable: true }));
  };
  const H = innerHeight, Wd = innerWidth, cv = $('game');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  (async () => {
    // walk: hold the joystick up for a second
    const x0 = c.px, y0 = c.py;
    fire('touchstart', cv, 1, 110, H - 130); await wait(50);
    fire('touchmove', cv, 1, 110, H - 190); await wait(1000);
    const moved = Math.hypot(c.px - x0, c.py - y0), held = !!c.keys.KeyW;
    fire('touchend', cv, 1, 110, H - 190); await wait(100);
    out.push(`joystick walk: moved ${moved.toFixed(2)} tiles, W held ${held}, released ${!c.keys.KeyW}`);
    // a finger that starts on an overlay element still walks
    const over = document.getElementById('hurt') || cv; const x1 = c.px, y1 = c.py;
    fire('touchstart', over, 5, 120, H - 140); fire('touchmove', over, 5, 60, H - 140); await wait(600); fire('touchend', over, 5, 60, H - 140); await wait(100);
    out.push(`walk from overlay: moved ${Math.hypot(c.px - x1, c.py - y1).toFixed(2)}`);
    // look: drag on the right side
    const yaw0 = Render.yaw;
    fire('touchstart', cv, 2, Wd * 0.65, H * 0.4); fire('touchmove', cv, 2, Wd * 0.65 + 80, H * 0.4); fire('touchend', cv, 2, Wd * 0.65 + 80, H * 0.4);
    out.push(`look drag: yaw ${yaw0.toFixed(2)}→${Render.yaw.toFixed(2)}`);
    // walk and look at the same time
    const x2 = c.px, y2 = c.py, yaw1 = Render.yaw;
    fire('touchstart', cv, 3, 110, H - 130); fire('touchmove', cv, 3, 110, H - 190);
    for (let k = 0; k < 6; k++) { const tt = new Touch({ identifier: 4, target: cv, clientX: Wd * 0.7 + (k ? k * 10 : 0), clientY: H * 0.4 }); const live = [new Touch({ identifier: 3, target: cv, clientX: 110, clientY: H - 190 }), tt]; cv.dispatchEvent(new TouchEvent(k ? 'touchmove' : 'touchstart', { touches: live, targetTouches: live, changedTouches: [tt], bubbles: true, cancelable: true })); await wait(100); }
    fire('touchend', cv, 4, Wd * 0.7, H * 0.4); fire('touchend', cv, 3, 110, H - 190);
    out.push(`walk+look: moved ${Math.hypot(c.px - x2, c.py - y2).toFixed(2)}, yaw changed ${Math.abs(Render.yaw - yaw1) > 0.01}`);
    // act: hold
    const act = $('tact'); fire('touchstart', act, 6, 0, 0); await wait(80); const md = c.mdown; fire('touchend', act, 6, 0, 0);
    out.push(`act button: mdown while held ${md}, released ${!c.mdown}`);
    // roll
    const rc0 = c.rollCdT || 0; fire('touchstart', $('troll'), 7, 0, 0); await wait(60); fire('touchend', $('troll'), 7, 0, 0);
    out.push(`roll button: rolled ${!!c.roll || (c.rollCdT || 0) > rc0}`);
    // menu → craft
    fire('touchstart', $('tmenu'), 8, 0, 0); fire('touchend', $('tmenu'), 8, 0, 0); await wait(50);
    const dOpen = !$('tdrawer').classList.contains('hidden');
    [...$('tdrawer').querySelectorAll('button')].find(b => b.textContent.includes('Craft')).click(); await wait(150);
    const craftOpen = !$('craft').classList.contains('hidden'); await wait(80);
    out.push(`menu: drawer opens ${dOpen}, craft opens ${craftOpen}, controls hidden behind panel ${$('touch').classList.contains('off')}`);
    UI.toggleCraft(); await wait(100);
    out.push(`controls back after closing ${!$('touch').classList.contains('off')}`);
    const okAll = moved > 1 && out.every(l => !/false/.test(l));
    const d = document.createElement('pre'); d.id = 'touchres'; d.style.cssText = 'position:fixed;left:0;top:0;z-index:999;background:#000d;color:#8f8;font:12px monospace;padding:6px;margin:0;white-space:pre-wrap;max-width:90vw';
    d.textContent = 'TOUCH TEST\n' + out.join('\n') + '\n' + (okAll ? 'TOUCH OK' : 'TOUCH FAIL'); document.body.appendChild(d);
  })();
}, 1500);
