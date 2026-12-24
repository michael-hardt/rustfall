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
  if (!TOUCH.on) return;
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
#trotate { position: fixed; inset: 0; z-index: 60; background: #0d0f17f2; color: #dfe6ee; display: none; align-items: center; justify-content: center; text-align: center; font: 16px system-ui, sans-serif; padding: 30px; }
#trotate b { display: block; font-size: 48px; margin-bottom: 12px; }
@media (orientation: portrait) { html.touch.ingame #trotate { display: flex; } }

/* a smaller HUD for small screens */
html.touch #bars { width: 150px; left: calc(10px + env(safe-area-inset-left)); top: 8px; }
html.touch .bar { height: 15px; margin-bottom: 4px; } html.touch .bar span { line-height: 14px; font-size: 10px; }
html.touch #side { width: 118px; right: calc(8px + env(safe-area-inset-right)); top: 8px; }
html.touch #minimap { width: 118px; height: 118px; }
html.touch #objectives, html.touch #plist { display: none; }
html.touch #clock { top: 6px; padding: 3px 12px; font-size: 12px; }
html.touch #roomcode { top: 32px; }
html.touch #btns, html.touch #lockhint { display: none !important; }
html.touch #hotbar { bottom: calc(6px + env(safe-area-inset-bottom)); padding: 4px; gap: 3px; max-width: calc(100vw - 420px); overflow-x: auto; left: calc(50% - 40px); }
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
`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const vp = document.querySelector('meta[name=viewport]');
  if (vp) vp.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';

  const C = () => (typeof client !== 'undefined' ? client : null);
  const panelOpen = () => !!document.querySelector('.panel:not(.hidden), .ppanel:not(.hidden)');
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
    const rot = document.createElement('div'); rot.id = 'trotate'; rot.innerHTML = '<div><b>📱↻</b>Turn your phone sideways to play.</div>'; document.body.appendChild(rot);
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
  function onStart(e) {
    if (!C() || !C().ready || panelOpen()) return;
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

  addEventListener('DOMContentLoaded', () => {
    build();
    const cv = $('game');
    cv.addEventListener('touchstart', onStart, { passive: false });
    addEventListener('touchmove', onMove, { passive: false });
    addEventListener('touchend', onEnd); addEventListener('touchcancel', onEnd);
    // cooking: hold the Stoke button
    document.addEventListener('touchstart', e => { if (e.target.closest && e.target.closest('[data-stoke]') && UI.cooking) { e.preventDefault(); UI.cooking.stokeBtn = true; } }, { passive: false });
    document.addEventListener('touchend', () => { if (UI.cooking) UI.cooking.stokeBtn = false; });
    requestAnimationFrame(tick);
  });
})();
