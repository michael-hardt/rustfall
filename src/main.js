// ============================================================================
// Boot, lobby, networking (PeerJS WebRTC), main loops.
// The host's browser runs Sim; everyone (host included) runs a Client.
// ============================================================================
const PEER_PREFIX = 'rustfall-v1-';
const SAVE_KEY = 'rustfall-save-v1';
const CHUNK = 15000;
const COLORS = ['#ff8a3d', '#4fc3f7', '#9ccc65', '#f06292', '#ffd54f', '#b388ff', '#4db6ac', '#e0e0e0'];

let client = null, sim = null, peer = null, hostConns = new Map(), roomCode = null;

// --------------------------------------------------------------- wire ---
function sendRemote(conn, list) {
  const s = JSON.stringify(list);
  if (s.length <= CHUNK) { conn.send(s); return; }
  const id = Math.random().toString(36).slice(2, 8), n = Math.ceil(s.length / CHUNK);
  for (let i = 0; i < n; i++) conn.send(`~${id}|${i}|${n}|` + s.slice(i * CHUNK, (i + 1) * CHUNK));
}
function makeReceiver(onList) {
  const parts = {};
  return data => {
    if (typeof data !== 'string') return;
    if (data[0] === '~') {
      const a = data.indexOf('|'), b = data.indexOf('|', a + 1), c = data.indexOf('|', b + 1);
      const id = data.slice(1, a), i = +data.slice(a + 1, b), n = +data.slice(b + 1, c);
      const p = parts[id] || (parts[id] = { n, got: 0, s: [] });
      p.s[i] = data.slice(c + 1); p.got++;
      if (p.got === p.n) { delete parts[id]; onList(JSON.parse(p.s.join(''))); }
      return;
    }
    onList(JSON.parse(data));
  };
}

// --------------------------------------------------------------- host ---
function startHost(save, opts = {}) {
  sim = new Sim(save);
  const LOCAL = 1;
  let nextPid = 2;
  client = new Client(msg => sim.handle(LOCAL, msg));
  sim.addPlayer(LOCAL, settings.name, settings.color, settings.start ?? DEFAULT_DISC);
  deliver(sim.flush());
  runTicker();
  setInterval(saveGame, 30000);
  addEventListener('beforeunload', saveGame);
  if (opts.offline) { UI.setRoom(null); UI.toast('Playing solo (offline).'); return; }
  if (typeof Peer === 'undefined') { UI.toast('Multiplayer library failed to load — playing solo. Check your internet connection.', 'bad'); return; }
  const tryOpen = (attempt) => {
    roomCode = makeCode();
    peer = new Peer(PEER_PREFIX + roomCode, { debug: 1 });
    peer.on('open', () => { UI.setRoom(roomCode); UI.toast(`Hosting! Share room code ${roomCode} with your friends.`, 'good'); });
    peer.on('error', err => {
      if (err.type === 'unavailable-id' && attempt < 5) { peer.destroy(); tryOpen(attempt + 1); }
      else if (err.type !== 'peer-unavailable') UI.toast('Network: ' + (err.type || err.message || err), 'bad');
    });
    peer.on('disconnected', () => { setTimeout(() => { if (peer && !peer.destroyed) peer.reconnect(); }, 2000); });
    peer.on('connection', conn => {
      let pid = null;
      const recv = makeReceiver(list => {
        for (const m of list) {
          if (pid === null) {
            if (m.t !== 'join') return;
            if (sim.players.size >= 8) { sendRemote(conn, [{ t: 'full' }]); return; }
            pid = nextPid++;
            hostConns.set(pid, conn);
            sim.addPlayer(pid, String(m.name || 'Friend').slice(0, 16), /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#ffffff', String(m.cls || ''));
          } else sim.handle(pid, m);
        }
      });
      conn.on('data', d => { try { recv(d); } catch (e) { console.warn(e); } });
      const bye = () => { if (pid !== null && hostConns.has(pid)) { hostConns.delete(pid); sim.removePlayer(pid); } };
      conn.on('close', bye); conn.on('error', bye);
    });
  };
  tryOpen(0);
}
function deliver(out) {
  for (const [pid, list] of out) {
    if (pid === 1) { for (const m of list) client.onMsg(m); }
    else { const conn = hostConns.get(pid); if (conn && conn.open) { try { sendRemote(conn, list); } catch (e) { console.warn(e); } } }
  }
}
function runTicker() {
  const STEP = 0.05;
  let last = performance.now(), acc = 0, n = 0;
  const step = () => {
    const now = performance.now();
    acc += Math.min(1, (now - last) / 1000); last = now;
    let guard = 0;
    while (acc >= STEP && guard++ < 20) {
      acc -= STEP;
      sim.tick(STEP);
      if (++n % 2 === 0) deliver(sim.flush());
    }
  };
  // A worker-driven clock keeps the host simulating when its tab is in the background.
  try {
    const blob = new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' });
    const wk = new Worker(URL.createObjectURL(blob));
    wk.onmessage = step;
  } catch (e) { setInterval(step, 50); }
}
function saveGame() {
  if (!sim) return;
  try { localStorage.setItem(SAVE_KEY, sim.serialize()); } catch (e) { console.warn('save failed', e); }
}
function makeCode() {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}

// --------------------------------------------------------------- join ---
function startJoin(code) {
  code = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!code) return lobbyStatus('Enter the room code from your host.');
  if (typeof Peer === 'undefined') return lobbyStatus('Multiplayer library failed to load — check your internet connection.');
  lobbyStatus('Connecting…');
  peer = new Peer({ debug: 1 });
  let conn = null, joined = false;
  const timeout = setTimeout(() => { if (!joined) lobbyStatus('Still connecting… (if this takes long, a firewall may be blocking peer-to-peer)'); }, 9000);
  peer.on('open', () => {
    conn = peer.connect(PEER_PREFIX + code, { reliable: true, serialization: 'raw' });
    const recv = makeReceiver(list => {
      for (const m of list) {
        if (m.t === 'full') return lobbyStatus('That world is full (8 players).');
        if (m.t === 'welcome') { joined = true; clearTimeout(timeout); }
        client.onMsg(m);
      }
    });
    client = new Client(msg => { if (conn && conn.open) conn.send(JSON.stringify([msg])); });
    conn.on('open', () => { conn.send(JSON.stringify([{ t: 'join', name: settings.name, color: settings.color, cls: settings.start ?? DEFAULT_DISC }])); lobbyStatus('Connected! Loading world…'); });
    conn.on('data', d => { try { recv(d); } catch (e) { console.warn(e); } });
    conn.on('close', () => { if (joined) UI.overlay('Disconnected', 'The host closed the game or the connection dropped. Reload to rejoin.', false); else lobbyStatus('Connection closed.'); });
  });
  peer.on('error', err => {
    if (err.type === 'peer-unavailable') lobbyStatus(`No world found with code ${code}. Check the code and that the host is still in-game.`);
    else lobbyStatus('Network error: ' + (err.type || err));
  });
}

// -------------------------------------------------------------- lobby ---
const settings = JSON.parse(localStorage.getItem('rustfall-settings') || 'null') || { name: '', color: COLORS[Math.floor(Math.random() * COLORS.length)], vol: 0.5 };
function lobbyStatus(t) { $('lstatus').textContent = t; }
function saveSettings() { localStorage.setItem('rustfall-settings', JSON.stringify(settings)); }
function initLobby() {
  $('lname').value = settings.name;
  $('swatches').innerHTML = COLORS.map(c => `<i data-c="${c}" style="background:${c}" class="${c === settings.color ? 'on' : ''}"></i>`).join('');
  $('swatches').onclick = e => { const c = e.target.dataset.c; if (!c) return; settings.color = c; initLobby(); };
  UI.initClassPicker();
  const save = localStorage.getItem(SAVE_KEY);
  $('lcontinue').classList.toggle('hidden', !save);
  if (save) { try { const s = JSON.parse(save); $('lcontinue').textContent = `Continue world (night ${s.night})`; } catch (e) { } }
  const go = () => {
    settings.name = $('lname').value.trim().slice(0, 16) || 'Survivor ' + Math.floor(Math.random() * 90 + 10);
    saveSettings(); SFX.unlock(); return true;
  };
  $('lhost').onclick = () => {
    if (save && !confirm('Start a brand-new world? Your saved world will be overwritten at the next autosave.')) return;
    go() && startHost(null);
  };
  $('lcontinue').onclick = () => go() && startHost(localStorage.getItem(SAVE_KEY));
  $('lsolo').onclick = () => go() && startHost(save && confirm('Continue your saved world? (Cancel = new world)') ? save : null, { offline: true });
  $('ljoin').onclick = () => go() && startJoin($('lcode').value);
  $('lcode').addEventListener('keydown', e => { if (e.key === 'Enter') $('ljoin').click(); });
  $('limport').onclick = () => $('lfile').click();
  $('lfile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const txt = await f.text();
    try { JSON.parse(txt); localStorage.setItem(SAVE_KEY, txt); lobbyStatus('Save imported. Click "Continue world".'); initLobby(); }
    catch (err) { lobbyStatus('That file is not a Rustfall save.'); }
  };
  $('lexport').classList.toggle('hidden', !save);
  $('lexport').onclick = () => {
    const blob = new Blob([localStorage.getItem(SAVE_KEY)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'rustfall-world.json'; a.click();
  };
  const params = new URLSearchParams(location.search);
  if (params.get('join')) $('lcode').value = params.get('join');
}

// -------------------------------------------------------------- input ---
function initInput() {
  const cv = $('game');
  addEventListener('keydown', e => {
    if (UI.typing() || !client) return;
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'Enter' && UI.cooking && !$('cook').classList.contains('hidden')) { e.preventDefault(); client.key(e.code, true, e); return; }
    if (e.code === 'Enter') { e.preventDefault(); $('chatin').focus(); return; }
    if (e.code === 'Tab' || e.code === 'KeyC') { e.preventDefault(); UI.toggleCraft(); return; }
    if (e.code === 'KeyH') { UI.toggle('help'); return; }
    if (e.code === 'KeyM') { SFX.setVol(SFX.vol > 0 ? 0 : 0.5); UI.toast(SFX.vol ? 'Sound on' : 'Sound muted'); return; }
    if (e.code === 'KeyV') { Render.toggleView(); return; }
    if (e.code === 'KeyP' && sim) { saveGame(); UI.toast('World saved in this browser.'); return; }
    client.key(e.code, true, e);
  });
  addEventListener('keyup', e => { if (client) client.key(e.code, false, e); });
  addEventListener('blur', () => { if (client) { client.keys = {}; client.mdown = client.rdown = false; } });
  const locked = () => document.pointerLockElement === cv;
  addEventListener('mousemove', e => { if (locked()) Render.look(e.movementX, e.movementY); });
  document.addEventListener('pointerlockchange', () => { if (!locked() && client) { client.mdown = client.rdown = false; client.mode = null; } });
  cv.addEventListener('mousedown', e => {
    SFX.unlock();
    if (!client) return;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (TOUCH.on) return;
    if (!locked()) { if (client.ready && !UI.anyPanel()) { try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (err) { } } return; }
    if (e.button === 0) { client.mdown = true; client.clickEdge = true; }
    if (e.button === 2) {
      client.rdown = true;
      if (client.sel) { client.sel = null; UI.invChanged(); client.rdown = false; }
    }
  });
  addEventListener('mouseup', e => {
    if (!client) return;
    if (e.button === 0) { client.mdown = false; client.lastPlaced = null; client.mode = null; }
    if (e.button === 2) { client.rdown = false; client.lastRemoved = null; }
  });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { e.preventDefault(); Render.zoomCam(e.deltaY); }, { passive: false });
}

// --------------------------------------------------------------- loop ---
function frameLoop() {
  let last = performance.now();
  const loop = now => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (client) {
      client.update(dt);
      Render.c = client;
    }
    Render.frame(dt);
    UI.frame();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// ------------------------------------------------------------ selftest ---
// open the file with ?test to run a headless sanity check of the simulation
function selfTest() {
  const log = [];
  const t0 = performance.now();
  try {
    const s = new Sim(null, 12345);
    const got = [];
    s.addPlayer(1, 'Tester', '#ff0000', (location.search.match(/cls=(\w*)/) || [0, DEFAULT_DISC])[1]);
    const p = s.players.get(1);
    p.inv = { drill: 4, generator: 1, belt: 20, furnace: 2, coal: 50, turret: 1, ammo: 20, assembler: 1, iron_plate: 30, wire: 30, pylon: 2, chest: 1, grabber: 1, wall: 10 };
    // find an iron tile near center
    let iron = -1;
    for (let r = 1; r < 25 && iron < 0; r++) for (let y = W / 2 - r; y <= W / 2 + r && iron < 0; y++) for (let x = W / 2 - r; x <= W / 2 + r; x++) { const i = y * W + x; if (s.res[i] === RCODE.iron) { iron = i; break; } }
    const ix = iron % W, iy = iron / W | 0;
    p.x = ix + 0.5; p.y = iy + 0.5;
    for (let y = iy - 3; y <= iy + 3; y++) for (let x = ix - 2; x <= ix + 6; x++) if (x !== ix || y !== iy) { s.res[y * W + x] = 0; s.terrain[y * W + x] = 0; }
    s.handle(1, { t: 'place', type: 'drill', x: ix, y: iy, d: 0 });
    s.handle(1, { t: 'place', type: 'generator', x: ix, y: iy + 2, d: 0 });
    let gen = [...s.buildings.values()].find(b => b.type === 'generator');
    s.handle(1, { t: 'insert', id: gen.id, item: 'coal', n: 10 });
    s.handle(1, { t: 'place', type: 'belt', x: ix + 1, y: iy, d: 0 });
    s.handle(1, { t: 'place', type: 'belt', x: ix + 2, y: iy, d: 0 });
    s.handle(1, { t: 'place', type: 'furnace', x: ix + 3, y: iy, d: 0 });
    const fur = [...s.buildings.values()].find(b => b.type === 'furnace');
    s.handle(1, { t: 'insert', id: fur.id, item: 'coal', n: 5 });
    s.handle(1, { t: 'place', type: 'chest', x: ix + 4, y: iy, d: 0 });
    s.handle(1, { t: 'place', type: 'turret', x: ix, y: iy - 2, d: 0 });
    const tur = [...s.buildings.values()].find(b => b.type === 'turret');
    s.handle(1, { t: 'insert', id: tur.id, item: 'ammo', n: 10 });
    s.handle(1, { t: 'craft', recipe: 'gear', n: 3 });
    log.push('buildings placed: ' + s.buildings.size);
    s.clock = T.day - 1;
    const seen = {};
    let statsSnap = null;
    for (let k = 0; k < 20 * 120; k++) {
      s.tick(0.05);
      if (k % 2 === 0) for (const m of s.flush().get(1) || []) if (m.t === 's') for (const e of m.ev) { const key = e[0] + (e[0] === 'br' ? (e[2] ? ':destroyed' : ':removed') : ''); seen[key] = (seen[key] || 0) + 1; if (e[0] === 'lose') statsSnap = JSON.stringify(s.stats); }
      s.handle(1, { t: 'mv', x: p.x, y: p.y, a: 0 });
      if (k === 20 * 60) log.push('t=60s stats: ' + JSON.stringify(s.stats) + ' enemies=' + s.enemies.size + ' podhp=' + Math.round([...s.buildings.values()].find(b => b.type === 'pod').hp));
    }
    log.push('events: ' + JSON.stringify(seen));
    if (statsSnap) log.push('LOST with stats ' + statsSnap);
    const chest = [...s.buildings.values()].find(b => b.type === 'chest');
    log.push('drill mined: ' + (s.stats.drill_mined || 0));
    log.push('plates smelted: ' + (s.stats['produce:iron_plate'] || 0));
    log.push('chest: ' + JSON.stringify(chest ? chest.store : 'destroyed'));
    log.push('night: ' + s.night + ' enemies: ' + s.enemies.size + ' turret shots: ' + (s.stats.turret_shots || 0));
    log.push('player hp: ' + p.hp.toFixed(0) + ' gears: ' + (p.inv.gear || 0));
    log.push('milestones: ' + s.miles.join(','));
    const tur2 = [...s.buildings.values()].find(b => b.type === 'turret');
    if (tur2) { const [tx, ty] = bcenter(tur2); s.spawnEnemy('crawler', tx + 4, ty); s.spawnEnemy('brute', tx - 4, ty + 1); const before = s.stats.turret_shots || 0; for (let k = 0; k < 80; k++) s.tick(0.05); log.push('turret fired: ' + ((s.stats.turret_shots || 0) - before) + ' shots, ammo left ' + tur2.ammo); }
    s.handle(1, { t: 'swing', a: 0 }); s.handle(1, { t: 'craft', recipe: 'wall', n: 1 });
    const ser = s.serialize(); const s2 = new Sim(ser); log.push('save size: ' + (ser.length / 1024 | 0) + 'KB, reload ok: ' + (s2.buildings.size === s.buildings.size));
    // client side
    client = new Client(m => s.handle(1, m));
    for (const [pid, list] of [[1, [s.welcome(1)]]]) for (const m of list) client.onMsg(m);
    for (let k = 0; k < 10; k++) { s.tick(0.05); const out = s.flush(); for (const m of out.get(1)) client.onMsg(m); }
    client.px = ix + 0.5; client.py = iy + 2.5; client.mx = ix + 3; client.my = iy;
    client.update(0.016);
    const day = location.search.includes('day');
    if (location.search.includes('fp')) Render.view = 'first';
    s.clock = day ? 30 : T.day + 40; for (let k = 0; k < 4; k++) { s.tick(0.05); for (const m of s.flush().get(1)) client.onMsg(m); }
    Render.c = client; Render.frame(0.016); UI.frame();
    if (location.search.includes('craft')) UI.toggleCraft(true); else { client.sel = 'belt'; client.inv.belt = 5; client.mx = ix + 2; client.my = iy + 2; client.update(0.016); Render.frame(0.016); client.update(0.016); Render.frame(0.016); UI.frame(); Render.drawMinimap(UI.miniCtx, 200); }
    const pf = (location.search.match(/prof=(\w+)/) || [])[1];
    if (pf) {
      client.sel = null; UI.toggleCraft(false); s.enemies.clear(); s.proj = []; s.clock = 40;
      const sync = (n = 3, dt = 0.05) => { for (let k = 0; k < n; k++) { s.tick(dt); for (const m of s.flush().get(1)) client.onMsg(m); client.update(dt); } };
      const cx = W / 2, cy = W / 2;
      p.x = cx + 0.5; p.y = cy + 2.5; client.px = p.x; client.py = p.y; p.hp = p.maxhp; p.dead = 0;
      for (let y = cy + 1; y <= cy + 4; y++) for (let x = cx - 3; x <= cx + 3; x++) { const i = y * W + x; if (s.res[i] !== RCODE.salvage) { s.res[i] = 0; s.terrain[i] = 0; } }
      Object.assign(p.inv, { meat: 4, mushroom: 4, herb: 5, pork: 2, berries: 6, fish: 2, wood: 40, campfire: 1, workbench: 1, iron_plate: 20, gear: 6, hide: 8, wire: 6, geode: 2, steel: 0 });
      s.handle(1, { t: 'place', type: 'campfire', x: cx + 2, y: cy + 2, d: 0 });
      s.handle(1, { t: 'place', type: 'workbench', x: cx - 2, y: cy + 3, d: 0 });
      sync();
      const cf = [...s.buildings.values()].find(b => b.type === 'campfire');
      const L = [];
      s.handle(1, { t: 'cook', id: cf.id, ings: ['meat', 'mushroom', 'herb'], q: 3 }); s.time += 3;
      L.push(`cook stew q3 → stew_g=${p.inv.stew_g || 0} known=${p.known}`);
      s.handle(1, { t: 'cook', id: cf.id, ings: ['pork', 'berries', 'berries'], q: 2 }); s.time += 3;
      s.handle(1, { t: 'cook', id: cf.id, ings: ['herb'], q: 1 }); s.time += 3;
      s.handle(1, { t: 'cook', id: cf.id, ings: ['meat'], q: 0 }); s.time += 3;
      L.push(`glazed=${p.inv.glazed || 0} mystery=${p.inv.mystery || 0} charred=${p.inv.charred || 0} cooking=${p.sk.cooking}`);
      p.hunger = 40; s.handle(1, { t: 'use', item: 'stew_g' });
      L.push(`ate gourmet stew: food=${JSON.stringify(p.food)} hunger=${p.hunger.toFixed(0)} hungerMul=${s.hungerMul(p)}`);
      s.handle(1, { t: 'craft', recipe: 'pick_iron' }); s.handle(1, { t: 'craft', recipe: 'armor_leather' }); s.handle(1, { t: 'craft', recipe: 'quartz', n: 2 });
      for (let k = 0; k < 160; k++) s.tick(0.05);
      L.push(`workbench: pick_iron=${p.inv.pick_iron || 0} armor=${p.inv.armor_leather || 0} geodes→ ${JSON.stringify({ q: p.inv.quartz, g: p.inv.crystal, sh: p.inv.shard, cu: p.inv.copper_ore, fe: p.inv.iron_ore })} armorMul=${s.armorMul(p).toFixed(2)} mineMod=${s.mod(p, 'mine').toFixed(2)}`);
      const far = { x: p.x, y: p.y }; p.x += 30; s.handle(1, { t: 'craft', recipe: 'charm' }); L.push(`craft charm away from bench queued=${p.queue.length}`); p.x = far.x;
      // mining: gold needs the iron pick; crits
      const gi = (cy + 4) * W + cx + 3; s.res[gi] = CRYSTAL; s.amt[gi] = 50;
      const hadPick = p.eq.tool; delete p.eq.tool; p.lastHarvest = -99; const gb = p.inv.crystal || 0; s.handle(1, { t: 'harvest', x: cx + 3, y: cy + 4 }); const g0 = p.inv.crystal || 0;
      p.eq.tool = hadPick; p.lastHarvest = -99; s.handle(1, { t: 'harvest', x: cx + 3, y: cy + 4, crit: 1 });
      L.push(`gold w/o pick: ${g0 > gb ? 'mined (BUG)' : 'blocked'} · with pick+crit: crystal=${(p.inv.crystal || 0) - g0} miningLv=${s.profL(p, 'mining')}`);
      // fishing (server)
      let wi = -1; for (let r = 1; r < 60 && wi < 0; r++) for (let a = 0; a < 64; a++) { const x = Math.round(cx + Math.cos(a / 64 * TAU) * r), y = Math.round(cy + Math.sin(a / 64 * TAU) * r); if (inb(x, y) && s.terrain[y * W + x] === TER.WATER) { wi = y * W + x; break; } }
      const wx = wi % W, wy = wi / W | 0;
      p.inv.rod = 1; const ox = p.x, oy = p.y; p.x = wx + 0.5; p.y = wy + 3; s.lastFish = 0; s.handle(1, { t: 'fish', x: wx, y: wy, kind: 1 }); p.x = ox; p.y = oy;
      L.push(`fish at ${wx},${wy}: pike=${p.inv.pike || 0} fishingLv=${s.profL(p, 'fishing')}`);
      // salvage: nearest wreck to base camp
      let si = -1, sd = 1e9; for (const k in s.salv) { const i = +k, d = dist(i % W, i / W | 0, cx, cy); if (d < sd) { sd = d; si = i; } }
      const sx = si % W, sy = si / W | 0; p.x = sx + 1.5; p.y = sy + 0.5;
      s.handle(1, { t: 'salv_open', x: sx, y: sy }); const st0 = p.salv ? p.salv.stab : -1;
      s.handle(1, { t: 'salv_pick', k: 0 }); s.handle(1, { t: 'salv_pick', k: 1 }); const st1 = p.salv ? Math.round(p.salv.stab) : 'ended'; const haul = p.salv ? JSON.stringify(p.salv.haul) : '';
      s.handle(1, { t: 'salv_brace' }); const st2 = p.salv ? Math.round(p.salv.stab) : 'ended';
      s.handle(1, { t: 'salv_take' });
      L.push(`salvage ${s.salv[si] === undefined ? '(cleared)' : '?'} at ${sx},${sy} d=${sd.toFixed(1)}: stab ${st0}→${st1}→brace ${st2}, haul ${haul}, tile now ${s.res[si]}, salvageLv=${s.profL(p, 'salvage')}`);
      L.push(`sites: ${Object.values(s.salv).length} left · kinds ${JSON.stringify(Object.values(s.salv).reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {}))} · forage mush=${[...s.res].filter(r => r === RCODE.mushroom).length} herb=${[...s.res].filter(r => r === RCODE.herb).length} quartz tiles=${[...s.res].filter(r => r === RCODE.quartz).length}`);
      // --- learning system: skill-ups by doing, trivial tasks stop teaching
      const grind = (res, n, crit) => { const gi2 = (cy + 4) * W + cx - 3; let got = 0; for (let k = 0; k < n; k++) { s.res[gi2] = RCODE[res]; s.amt[gi2] = 99; s.time += 1.3; p.lastHarvest = -99; p.lastCrit = -99; s.handle(1, { t: 'harvest', x: cx - 3, y: cy + 4, crit: crit && k % 4 !== 3 ? 1 : 0 }); } return p.sk.mining; };
      p.x = cx - 2.5; p.y = cy + 3.5; p.sk.mining = 0; const m1 = grind('stone', 150), m2 = grind('stone', 150), m3 = grind('iron', 200, true);
      L.push(`mining by doing: 150 stone → ${m1}, 150 more stone → ${m2} (trivial at 20), 200 iron w/ crits → ${m3} (trivial at 60) · mineMod=${s.mod(p, 'mine').toFixed(2)} streak=${p.streak && p.streak.n}`);
      p.x = cx + 0.5; p.y = cy + 2.5;
      // quick salvage
      let qi = -1, qd = 1e9; for (const k in s.salv) { const i = +k; if (s.res[i] !== RCODE.salvage) continue; const d = dist(i % W, i / W | 0, cx, cy); if (d < qd) { qd = d; qi = i; } }
      const qx = qi % W, qy = qi / W | 0; p.x = qx + 1.5; p.y = qy + 0.5; const inv0 = JSON.stringify(p.inv).length; let pulls = 0;
      for (let k = 0; k < 12 && s.res[qi] === RCODE.salvage; k++) { s.time += 3.5; p.lastHarvest = -99; s.handle(1, { t: 'harvest', x: qx, y: qy }); pulls++; }
      L.push(`quick salvage ${SALV_KINDS[s.salv[qi] || 'debris'] ? '' : ''}${pulls} pulls, cleared=${s.res[qi] !== RCODE.salvage}, salvage=${p.sk.salvage}`);
      // scavenging: quick rummage + careful search
      const sp = []; for (let i = 0; i < N; i++) if (RES[s.res[i]] && RES[s.res[i]].scav) sp.push(i);
      const kinds = sp.reduce((o, i) => (o[RES[s.res[i]].scav] = (o[RES[s.res[i]].scav] || 0) + 1, o), {});
      const b1 = sp.find(i => RES[s.res[i]].scav === 'brush'); p.x = (b1 % W) + 1.2; p.y = (b1 / W | 0) + 0.5; p.lastHarvest = -99; s.time += 3; s.handle(1, { t: 'harvest', x: b1 % W, y: b1 / W | 0 });
      const b2 = sp.find(i => (RES[s.res[i]] || {}).scav === 'den'); p.x = (b2 % W) + 1.2; p.y = (b2 / W | 0) + 0.5; s.handle(1, { t: 'scav_open', x: b2 % W, y: b2 / W | 0 });
      const dug = []; if (p.scav) { const S = p.scav; for (let k = 0; k < 16 && p.scav; k++) { if (S.cells[k] === 'hz') continue; s.time += 1; s.handle(1, { t: 'scav_dig', k }); dug.push(k); } }
      L.push(`scav spots ${JSON.stringify(kinds)} · brush quick=${s.res[b1] === 0 ? 'cleared' : 'still there'} · den careful dug ${dug.length} → scav ended=${!p.scav}, scavenging=${p.sk.scavenging}`);
      // disciplines: rules
      p.x = cx + 2.5; p.y = cy + 3.5; p.cozy = false; Object.assign(p.inv, { herb: 10, mushroom: 6, hide: 10, bone: 4 });
      s.handle(1, { t: 'learn', d: 'mending' }); const l1 = p.disc.join('+');
      p.cozy = true; s.handle(1, { t: 'learn', d: 'mending' }); const l2 = p.disc.join('+');
      s.handle(1, { t: 'learn', d: 'huntcraft' }); const l3 = p.disc.join('+');
      p.sk.elementalism = 100; p.sk.mending = 50; s.autoSlot(p); s.recalc(p);
      const sum0 = s.discSum(p); s.skillT = 0; p.skT = {}; let capped = 0; for (let k = 0; k < 50; k++) { p.skT = {}; if (s.skillUp(p, 'mending', 100, 50)) capped++; }
      p.fade = 'elementalism'; let faded = 0; for (let k = 0; k < 40; k++) { p.skT = {}; if (s.skillUp(p, 'mending', 100, 50)) faded++; }
      p.lastCombat = s.time; s.handle(1, { t: 'slot', k: 'Z', ab: 'bond' }); const lockOK = p.load.Z !== 'bond';
      p.lastCombat = -99;
      L.push(`disciplines: no fire → [${l1}] · fire → [${l2}] · 3rd → [${l3}] · at cap ${sum0}: ${capped} gains · fading elementalism: +${faded} mending (now el ${p.sk.elementalism}/mend ${p.sk.mending}, sum ${s.discSum(p)}) · slot change in combat blocked=${lockOK} · load=${JSON.stringify(p.load)} hp=${p.maxhp} energy=${p.mpMax}`);
      p.fade = null; p.sk.elementalism = 30; p.sk.mending = 0; p.disc = ['elementalism', 'mending']; s.trimLoad(p); s.autoSlot(p); s.recalc(p); p.profDirty = true;
      // kill a boar for hide/bone + pork
      s.spawnEnemy('boar', p.x + 1, p.y); const boar = [...s.enemies.values()].find(e => e.type === 'boar'); const h0 = p.inv.hide || 0; s.hurtEnemy(boar, 999, p); L.push(`boar kill: pork=${p.inv.pork || 0} hide +${(p.inv.hide || 0) - h0} bone=${p.inv.bone || 0}`);
      const ser2 = s.serialize(), s3 = new Sim(ser2); L.push(`save/load keeps sites: ${Object.keys(s3.salv).length === Object.keys(s.salv).length} prof saved: ${JSON.stringify(JSON.parse(ser2).saved.Tester ? 'n/a' : 'live')}`);
      p.x = cx + 0.5; p.y = cy + 2.5; client.px = p.x; client.py = p.y; client.needPos = false;
      Object.assign(p.inv, { meat: 4, mushroom: 4, herb: 5, fish: 3, rod: 1 });
      p.invDirty = true; sync(6);
      log.push(...L.map(x => 'PROF: ' + x));
      Render.yaw = -1.9; Render.pitch = 0.42; Render.camDist = 6;
      if (pf === 'cook') {
        const cb = client.buildings.get(cf.id); UI.openCook(cb); sync(4);
        UI.cooking.ings = ['meat', 'mushroom', 'herb']; UI.cookStart();
        const k = UI.cooking;
        for (let n = 0; n < 400 && k.phase === 'cook' && k.done < 66; n++) { if (k.active && k.active.type === 'flip' && k.active.t > 0.2) UI.cookAction(); if (k.active && k.active.type === 'season' && Math.abs(k.active.pos - 0.5) < 0.05) UI.cookAction(); if (k.stir != null && k.stir < 0.4) UI.cookAction(); if (n > 30 && n < 60) k.stoke = true; else k.stoke = false; UI.cookTick(1 / 30); Render.frame(1 / 30); }
        log.push(`cook minigame: done=${k.done.toFixed(1)} hits=${k.hits} misses=${k.misses} window=${k.p0.toFixed(1)}-${k.p1.toFixed(1)}`);
        UI.freezeCook = true;
      } else if (pf === 'salv') {
        let si2 = -1, sd2 = 1e9; for (const kk in s.salv) { const i = +kk, d = dist(i % W, i / W | 0, cx, cy); if (d < sd2) { sd2 = d; si2 = i; } }
        p.x = (si2 % W) + 1.6; p.y = (si2 / W | 0) + 0.5; client.px = p.x; client.py = p.y;
        client.send({ t: 'salv_open', x: si2 % W, y: si2 / W | 0 }); UI.openSalv(si2 % W, si2 / W | 0, s.salv[si2]); sync(2);
        client.send({ t: 'salv_pick', k: 1 }); sync(2);
        Render.yaw = Math.PI; Render.camDist = 4;
      } else if (pf === 'fish') {
        p.x = wx + 0.5; p.y = wy + 3.2; client.px = p.x; client.py = p.y;
        for (let k2 = 0; k2 < 3; k2++) { client.px = p.x; client.py = p.y; sync(1); }
        client.startFishing(wx + 0.5, wy + 0.5); const f = client.fishing; f.biteAt = 0.5;
        for (let n = 0; n < 60; n++) { client.updateFishing(1 / 30); if (f.phase === 'bite') client.fishTap(); Render.frame(1 / 30); }
        client.keys.Space = true; for (let n = 0; n < 20; n++) { client.updateFishing(1 / 30); Render.frame(1 / 30); } client.keys.Space = false;
        Render.yaw = -Math.PI / 2 + 0.3; Render.pitch = 0.3;
        log.push(`fishing: phase=${client.fishing && client.fishing.phase} prog=${client.fishing && client.fishing.prog.toFixed(2)}`);
        UI.fishFreeze = true;
      } else if (pf === 'skills') { UI.skTab = (location.search.match(/tab=(\w+)/) || [0, 'trade'])[1]; sync(2); UI.toggleSkills(true); }
      else if (pf === 'char') {
        Object.assign(p.inv, { fur_hat: 1, gloves: 1, boots: 1, pack_hide: 1, headlamp: 1, compass: 1, stone: 300, iron_ore: 120 });
        s.handle(1, { t: 'equip', item: 'gloves' }); s.handle(1, { t: 'equip', item: 'boots' }); s.handle(1, { t: 'equip', item: 'fur_hat' });
        const enc0 = s.encumbrance(p).toFixed(2); s.handle(1, { t: 'equip', item: 'pack_hide' }); const enc1 = s.encumbrance(p).toFixed(2);
        s.handle(1, { t: 'drop', item: 'stone', n: 100 }); const bagN = Object.keys(s.bags).length;
        log.push(`GEAR: eq=${JSON.stringify(p.eq)} load=${s.carryLoad(p)}/${s.carryCap(p)} enc ${enc0}→${enc1} speed=${s.speedMul(p).toFixed(2)} armor=${s.armorMul(p).toFixed(2)} mine=${s.mod(p, 'mine').toFixed(2)} bags=${bagN} maxhp(after tick)=${(sync(2), p.maxhp)}`);
        const bi = +Object.keys(s.bags)[0]; p.lastHarvest = -99; s.handle(1, { t: 'harvest', x: bi % W, y: bi / W | 0 }); log.push(`GEAR: picked satchel back: stone=${p.inv.stone} bags=${Object.keys(s.bags).length}`);
        const ser = JSON.parse(s.serialize()); log.push(`GEAR: saved eq=${JSON.stringify(ser.saved.Tester.eq)}`);
        s.isNight = true; s.clock = T.day + 50; sync(3); UI.toggleChar(true); sync(2);
      }
      else if (pf === 'scav') {
        const sp2 = []; for (let i = 0; i < N; i++) if (RES[s.res[i]] && RES[s.res[i]].scav === 'cache') sp2.push(i);
        sp2.sort((a, b) => dist(a % W, a / W | 0, cx, cy) - dist(b % W, b / W | 0, cx, cy)); const ci = sp2[0];
        p.x = (ci % W) + 1.6; p.y = (ci / W | 0) + 0.5; client.px = p.x; client.py = p.y; p.sk.scavenging = 65; p.profDirty = true; sync(2);
        client.send({ t: 'scav_open', x: ci % W, y: ci / W | 0 }); UI.openScav(ci % W, ci / W | 0, 'cache'); sync(2);
        const S = p.scav; let dg = 0; for (let k = 0; k < 16 && dg < 3; k++) if (S && S.cells[k] !== 'hz' && !S.cells[k]) { client.send({ t: 'scav_dig', k }); dg++; sync(1); }
        const fk = S && S.cells.findIndex(c2 => c2 && c2 !== 'hz'); if (fk >= 0) { client.send({ t: 'scav_dig', k: fk }); sync(2); }
        Render.yaw = Math.PI; Render.camDist = 4;
      }
      else if (pf === 'dog') { for (const id of ['scav', 'salv', 'skills']) $(id) && $(id).classList.add('hidden');
        const tb = $('toasts'); if (tb) tb.style.display = 'none';
        // clear a little space east of the player and drop a stray there
        for (let y = Math.floor(p.y) - 4; y <= p.y + 4; y++) for (let x = Math.floor(p.x) - 2; x <= p.x + 6; x++) { const i = y * W + x; if (s.res[i] === TREE) { s.res[i] = 0; s.ev(['tile', i, 0, 0]); } }
        s.night = 1; const d = s.newDog('beagle', p.x + 2.2, p.y); d.home = [d.x, d.y];
        p.inv.meat = 10; p.inv.bone = 6; p.inv.dog_biscuit = 3; const tr = [];
        for (let k = 0; k < 3; k++) { s.handle(1, { t: 'dog_feed', id: d.id }); tr.push(d.trust); d.feedCd = 0; }
        const owned = d.owner === 1;
        // bond 30: sniff for a find
        d.bond = 30; d.fed = s.time + 300; s.handle(1, { t: 'dog_cmd', c: 'sniff' }); const sn = d.st + (d.tgt ? ':' + d.tgt.kind : '');
        for (let i = 0; i < 400 && d.st === 'sniff'; i++) s.tick(0.05);
        const found = d.st; d.st = 'idle';
        // bond 65: fights a wolf attacking you
        d.bond = 65; d.x = p.x + 1; d.y = p.y; const w = s.spawnEnemy('crawler', p.x + 2, p.y + 1); const hp0 = w.hp; let bites = 0;
        for (let i = 0; i < 80; i++) { s.tick(0.05); if (d.st === 'fight') bites++; p.hp = p.maxhp; }
        // fetch
        d.bond = 45; d.fetchT = 0; const inv0 = Object.values(p.inv).reduce((a, b) => a + b, 0); s.tick(0.05); const fetched = Object.values(p.inv).reduce((a, b) => a + b, 0) - inv0;
        // save / load keeps the dog
        s.savePlayer(p); const sv = JSON.stringify(s.saved[p.name].dog);
        { const uc = UI.c; UI.c = client; client.myDog = client.myDog || null; sync(6); let r = 'no dog panel';
          if (client.myDog) { UI.toggleDog(true); const inp = $('dogname'); inp.focus(); inp.value = 'Biscuit'; inp.dispatchEvent(new Event('input')); client.myDog = Object.assign({}, client.myDog, { bond: client.myDog.bond + 1 }); UI.dogChanged();
            const kept = $('dogname').value; UI.dogRename(); sync(6); r = `typed kept through redraw: ${kept === 'Biscuit'}, server name ${d.name}, client name ${client.myDog.name}`; UI.toggleDog(false);
            if (kept !== 'Biscuit' || d.name !== 'Biscuit' || client.myDog.name !== 'Biscuit') log.push('ERROR: dog rename failed'); }
          log.push('DOG RENAME: ' + r); UI.c = uc; }
        log.push(`DOG: trust ${tr.join('→')} owned=${owned} name=${d.name} · sniff→${sn} then ${found} · fight: wolf hp ${Math.round(hp0)}→${s.enemies.has(w.id) ? Math.round(w.hp) : 'dead'} · fetch +${fetched} item(s) · saved ${sv}`);
        for (const e of [...s.enemies.values()]) s.enemies.delete(e.id);
        // pose for the camera: your beagle sitting, plus a stray (and later a golden) beside it
        d.bond = +((location.search.match(/bond=(\d+)/) || [0, 60])[1]); d.st = 'sit'; d.x = p.x + 1.6; d.y = p.y + 0.3;
        const st2 = s.newDog('beagle', p.x + 2.4, p.y - 1.3); st2.home = [st2.x, st2.y];
        if (location.search.includes('golden')) { const g2 = s.newDog('golden', p.x + 2.6, p.y + 1.6); g2.home = [g2.x, g2.y]; g2.owner = 99; g2.name = 'Sunny (planned)'; }
        if (location.search.includes('side')) { d.st = 'idle'; d.a = Math.PI / 2; d.x = p.x + 2; d.y = p.y; p.x -= 0.0; }
        sync(6); Render.yaw = +((location.search.match(/yaw=([-\d.]+)/) || [0, 0.1])[1]); Render.pitch = 0.32; Render.camDist = +((location.search.match(/cd=([\d.]+)/) || [0, 3.2])[1]);
        if (location.search.includes('panel')) UI.toggleDog(true);
      }
      else if (pf === 'world') { for (const id of ['scav', 'salv', 'skills']) $(id) && $(id).classList.add('hidden');
        const tb = $('toasts'); if (tb) tb.style.display = 'none';
        const msgs = [], _send = s.send; s.send = function (pid, m) { if (pid === 1 && m.t === 'msg') msgs.push(m.text); return _send.call(this, pid, m); };
        const out = [], ok = (n, v, extra = '') => { out.push(`${v ? '✔' : '✘'} ${n}${extra ? ' ' + extra : ''}${v ? '' : ' [' + msgs.slice(-2).join(' | ') + ']'}`); msgs.length = 0; };
        const go = (x, y) => { p.x = x; p.y = y; client.px = x; client.py = y; };
        const H = s.life.hollow, poi = k => s.life.pois.find(o => o.k === k);
        ok('new sites placed', ['raiders', 'ranger', 'springs', 'sinkhole'].every(poi), s.life.pois.map(o => o.k).join(','));
        ok('hollow carved', H && !H.none && s.terrain[(H.oy + 24) * W + H.ox + 6] === TER.SAND && s.terrain[(H.oy + 1) * W + H.ox + 1] === TER.CLIFF, H ? `at ${H.ox},${H.oy}` : '');
        let inside = 0; for (let k = 0; k < 4000; k++) { const i = Math.random() * W * W | 0; if (s.freeTile(i) && s.inHollow(i % W, i / W | 0)) inside++; }
        ok('no random spawns inside', inside === 0);
        // path: every room joined to the entry
        { const seen = new Set(), st = [(H.oy + 24) * W + H.ox + 6]; while (st.length) { const i = st.pop(); if (seen.has(i) || s.terrain[i] !== TER.SAND || !s.inHollow(i % W, i / W | 0)) continue; seen.add(i); st.push(i + 1, i - 1, i + W, i - W); }
          ok('rooms connected', HOLLOW.rooms.every(R => seen.has((H.oy + Math.floor(R.c[1])) * W + H.ox + Math.floor(R.c[0]))), `${seen.size} floor tiles`); }
        // the rope down
        const sk = poi('sinkhole'); go(sk.x, sk.y); s.life.pois.forEach(o => { if (o.k === 'sinkhole') o.found = true; });
        sync(50); ok('rope down', s.inHollow(p.x | 0, p.y | 0) && client.inHollow(), `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
        // a room wakes up, and pays out
        p.sk.toughness = 90; sync(2); p.hp = p.maxhp;
        const [dx, dy] = s.hw(H, ...HOLLOW.rooms[1].c); go(dx, dy); sync(8);
        const den = H.rooms[1]; ok('room wakes', den.active && den.foes.length >= 4, `${den.foes.length} foes`);
        const leashOk = den.foes.every(id => { const e = s.enemies.get(id); return e && e.leash; }); ok('foes leashed', leashOk);
        const inv0 = Object.values(p.inv).reduce((a, b) => a + b, 0);
        for (const id of den.foes) { const e = s.enemies.get(id); if (e) s.hurtEnemy(e, 9999, p); } sync(8);
        ok('room clear loot', den.cleared && Object.values(p.inv).reduce((a, b) => a + b, 0) > inv0, msgs.find(m => m.includes('Wolf Den')) || '');
        // Old Scar
        const [lx, ly] = s.hw(H, ...HOLLOW.rooms[3].c); go(lx - 3, ly + 1); p.hp = p.maxhp; sync(8);
        const scar = [...s.enemies.values()].find(e => e.type === 'scar');
        ok('boss spawns', !!scar && scar.max === EN.scar.hp && client.boss && client.boss.k === 'scar', scar ? `hp ${scar.hp}` : '');
        if (scar) {
          scar.x = p.x + 1.5; scar.y = p.y; scar.bt.slam = 0; scar.bt.charge = 1e9; p.hp = p.maxhp; sync(2);
          const tele = scar.act && scar.act.k === 'slam'; const hpA = p.hp; sync(Math.ceil(SLAM.warn / 0.05) + 4);
          ok('slam telegraphed then hits', tele && p.hp < hpA - 15 && p.hp > hpA - 60, `${Math.round(hpA)}→${Math.round(p.hp)}`);
          scar.bt.slam = 0; p.hp = p.maxhp; scar.x = p.x + 1.5; scar.y = p.y; sync(2); s.handle(1, { t: 'roll', a: Math.PI }); const hpR = p.hp; for (let k = 0; k < 30 && scar.act; k++) { p.iframe = s.time + 1; sync(1); }
          ok('dodge roll avoids slam', p.hp >= hpR - 1, `${Math.round(hpR)}→${Math.round(p.hp)}`);
          scar.act = null; scar.bt.slam = 1e9; scar.bt.charge = 0; go(lx + 3, ly); scar.x = lx - 3; scar.y = ly; p.hp = p.maxhp; sync(3);
          ok('charge telegraphed', scar.act && scar.act.k === 'charge'); sync(40); scar.act = null;
          s.hurtEnemy(scar, scar.hp * 0.6, p); sync(30);
          ok('enrage + adds', scar.enraged && scar.bt.adds >= 1 && (scar.adds || []).length > 0, `adds ${(scar.adds || []).length}`);
          const gear0 = Object.keys(p.inv).filter(k => /~[234]/.test(k) && p.inv[k] > 0).length, gem0 = Object.keys(GEMS).reduce((a, k) => a + (p.inv[k] || 0), 0);
          s.hurtEnemy(scar, 1e6, p); sync(10);
          const gear1 = Object.keys(p.inv).filter(k => /~[234]/.test(k) && p.inv[k] > 0).length, gem1 = Object.keys(GEMS).reduce((a, k) => a + (p.inv[k] || 0), 0);
          ok('boss loot', gear1 > gear0 && gem1 >= gem0 + 2 && p.inv.trophy >= 1 && !client.boss, msgs.find(m => m.includes('Spoils')) || '');
          ok('boss title', p.titles.includes('scarbane') && p.titles.includes('giant'), p.titles.join(','));
          ok('adds removed', ![...s.enemies.values()].some(e => e.add === scar.id));
        }
        // and back up the rope
        const [ex, ey] = s.hw(H, ...HOLLOW.rooms[0].c); go(ex, ey); p.ropeCd = 0; sync(50);
        ok('rope up', !s.inHollow(p.x | 0, p.y | 0) && dist(p.x, p.y, sk.x, sk.y) < 3);
        // the Raider Camp: the Warlord stays home
        const rc = poi('raiders'); p.iframe = s.time + 1e6; go(rc.x, rc.y + 6); s.findPoi(p); sync(4);
        const wl = [...s.enemies.values()].find(e => e.type === 'warlord');
        ok('warlord at camp', !!wl && wl.leash && rc.guards.includes(wl.id));
        if (wl) { go(rc.x + 40 > W - 5 ? rc.x - 40 : rc.x + 40, rc.y); wl.x = rc.x + 8; wl.y = rc.y; for (let k = 0; k < 120; k++) s.tick(0.1);
          ok('leash pulls home', dist(wl.x, wl.y, rc.x, rc.y) < 3, `${dist(wl.x, wl.y, rc.x, rc.y).toFixed(1)} from camp`);
          go(rc.x + 2, rc.y + 2); wl.bt.molo = 0; wl.x = rc.x; wl.y = rc.y; sync(2); ok('molotov thrown', wl.act && wl.act.k === 'molo'); sync(30);
          for (const id of [...rc.guards]) { const e = s.enemies.get(id); if (e) s.hurtEnemy(e, 1e6, p); } sync(30);
          ok('camp spoils', rc.cleared && rc.lootGiven, msgs.find(m => m.includes('Raider Camp')) || ''); }
        p.iframe = 0; p.hp = p.maxhp; for (const e of [...s.enemies.values()]) s.enemies.delete(e.id);
        // ranger locker: once per drop
        const rg = poi('ranger'); rg.found = true; go(rg.x + 1, rg.y); const mk0 = Object.values(p.inv).reduce((a, b) => a + b, 0); sync(12);
        const mk1 = Object.values(p.inv).reduce((a, b) => a + b, 0); sync(12); const mk2 = Object.values(p.inv).reduce((a, b) => a + b, 0);
        ok('ranger locker once', mk1 > mk0 && mk2 === mk1);
        // hot springs
        const sp = poi('springs'); go(sp.x + 0.5, sp.y); p.hp = 40; p.wet = 80; sync(80);
        ok('springs warm/heal/dry', p.poiWarm > 0 && p.hp > 50 && p.wet < 40, `hp ${Math.round(p.hp)}, wet ${Math.round(p.wet)}`);
        // crafting pulls from the pod nearby
        { const pod = [...s.buildings.values()].find(b => b.type === 'pod'); const [cx, cy] = bcenter(pod); go(cx + 2, cy + 2); p.queue = []; p.inv.wood = 3; p.inv.stone = 10; pod.store.wood = (pod.store.wood || 0) + 20; const w0 = pod.store.wood;
          sync(12); const seen = (client.nearSt || {}).wood, uiOk = UI.canCraft.call(Object.assign(Object.create(UI), { c: client }), RECIPES.campfire), cinv = `${client.inv.wood}/${client.inv.stone}`; s.handle(1, { t: 'craft', recipe: 'campfire', n: 2 });
          ok('craft from storage', p.queue.length === 2 && pod.store.wood === w0 - 7 && !p.inv.wood && seen >= 20 && uiOk, `pod wood ${w0}→${pod.store.wood}, client saw ${seen}, queue ${p.queue.length}, wood ${p.inv.wood}, ui ${uiOk} client inv ${cinv}`); p.queue = []; }
        // base camp can't be destroyed; the radio mast calls in supply drops
        { const pod = [...s.buildings.values()].find(b => b.type === 'pod'); const hp0 = pod.hp; s.hurtBuilding(pod, 1e7);
          ok('camp indestructible', s.buildings.has(pod.id) && pod.hp === hp0 && s.lost == null);
          const [cx, cy] = bcenter(pod), rb = s.addBuilding('beacon', (cx | 0) + 8, (cy | 0) - 8, 0); Object.assign(rb, { charge: 0, wave: 1e9, power: 0, activated: false });
          const sites0 = Object.keys(s.salv || {}).length; s.handle(1, { t: 'activate', id: rb.id }); rb.charge = 0.999; rb.wave = 1e9; rb.power = 1; s.tickBeacon(rb, 1);
          const drops = Object.values(s.salv || {}).filter(k => k === 'drop').length;
          ok('radio supply drop', !rb.activated && rb.charge === 0 && (s.stats.radio_drop || 0) === 1 && Object.keys(s.salv || {}).length >= sites0 + 2 && drops >= 2, `sites ${sites0}→${Object.keys(s.salv || {}).length}, drops ${drops}`);
          s.removeBuilding(rb); }
        // save/load keeps the Hollow
        const sv = s.serialize(); s.load(sv); ok('save keeps hollow', s.life.hollow && s.life.hollow.ox === H.ox && s.terrain[(H.oy + 24) * W + H.ox + 6] === TER.SAND);
        log.push('WORLD:\n' + out.join('\n'));
        if (out.some(l => l.startsWith('✘'))) log.push('ERROR: world test failed');
        const at = (location.search.match(/at=(\w+)/) || [])[1];
        if (at === 'lair') { for (const e of [...s.enemies.values()]) s.enemies.delete(e.id); H.rooms[3].cleared = true; H.rooms[3].resetAt = 1e9; go(lx - 3, ly + 2); const b = s.spawnBoss(location.search.includes('wl') ? 'warlord' : 'scar', lx + 1.5, ly - 0.5, { x: lx, y: ly, r: 8 }); b.stun = 1e9; b.a = 2.4; }
        else if (at && poi(at)) { const o = poi(at); go(o.x + 2.5, o.y + 2.5); if (at === 'raiders') { s.findPoi(p); } }
        else if (at === 'bosses') { const o = poi('ranger'); go(o.x + 4, o.y + 4); for (const [t, dx] of [['scar', 2.2], ['warlord', -1.8]]) { const b = s.spawnBoss(t, p.x + dx, p.y - 2.5, { x: p.x, y: p.y, r: 30 }); b.stun = 1e9; b.a = Math.PI / 2; } }
        else if (at === 'ruins') { const pod = [...s.buildings.values()].find(b => b.type === 'pod'); const bx = pod.x + 6, by = pod.y + 6; go(bx + 1, by + 4);
          ['plane', 'cockpit', 'cargo', 'debris'].forEach((k, j) => { const i = s.findFree(bx + j * 2.2 - 2, by, 0, 2); if (i >= 0) { s.addSite(i, k); s.ev(['site', i, k]); s.ev(['tile', i, s.res[i], 1]); } }); }
        else if (at === 'cave') { const [ax, ay] = s.hw(H, ...HOLLOW.rooms[2].c); go(ax, ay + 2); }
        sync(10); s.send = _send;
        Render.yaw = +((location.search.match(/yaw=([-\d.]+)/) || [0, 2.4])[1]); Render.pitch = +((location.search.match(/pitch=([-\d.]+)/) || [0, 0.35])[1]); Render.camDist = +((location.search.match(/cd=([\d.]+)/) || [0, 9])[1]);
      }
      else if (pf === 'invest') { for (const id of ['scav', 'salv', 'skills']) $(id) && $(id).classList.add('hidden');
        const tb = $('toasts'); if (tb) tb.style.display = 'none';
        const msgs = [], _send = s.send; s.send = function (pid, m) { if (pid === 1 && m.t === 'msg') msgs.push(m.text); return _send.call(this, pid, m); };
        const out = [], ok = (n, v, extra = '') => { out.push(`${v ? '✔' : '✘'} ${n}${extra ? ' ' + extra : ''}${v ? '' : ' [' + msgs.slice(-2).join(' | ') + ']'}`); msgs.length = 0; };
        p.x = Math.floor(p.x) + 0.5; p.y = Math.floor(p.y) + 0.5; client.px = p.x; client.py = p.y;
        for (const b of [...s.buildings.values()]) if (b.type !== 'pod' && dist(b.x, b.y, p.x, p.y) < 12) s.removeBuilding ? s.removeBuilding(b) : null;
        p.inv.workbench = 1; s.handle(1, { t: 'place', type: 'workbench', x: Math.floor(p.x) + 2, y: Math.floor(p.y) + 1, d: 0 });
        for (let y = Math.floor(p.y) - 6; y <= p.y + 6; y++) for (let x = Math.floor(p.x) - 6; x <= p.x + 8; x++) { const i = y * W + x; if (s.res[i]) { s.res[i] = 0; s.ev(['tile', i, 0, 0]); } if (s.terrain[i] >= TER.WATER) s.terrain[i] = 0; }
        // 1. titles and marks
        p.sk.mining = 80; p.sk.fishing = 55; p.sk.athletics = 60; p.sk.marksmanship = 52; p.sk.cooking = 50; sync(25);
        ok('title from skill', p.titles.includes('ironhand') && p.title === 'ironhand', `(${p.titles.join(',')})`);
        p.deeds.wolves = 100; sync(25); ok('title from deed', p.titles.includes('wolfbane'));
        ok('marks', s.marksOf(p) === ((1 << 0) | (1 << 1) | (1 << 8) | (1 << 6) | (1 << 4)), 'bits ' + s.marksOf(p).toString(2));
        ok('ident on client', client.ident[1] && client.ident[1][0] === 'Ironhand');
        // 2. sockets and heirlooms
        Object.assign(p.inv, { 'boots~4': 1, gem_garnet: 1, gem_storm: 1, geode: 3, wood: 60, iron_ore: 10 });
        s.handle(1, { t: 'equip', item: 'boots~4' }); const hp0 = s.gsv(p, 'hp'), sp0 = s.gsv(p, 'speed');
        s.handle(1, { t: 'socket', slot: 'feet', i: 0, gem: 'gem_garnet' }); s.handle(1, { t: 'socket', slot: 'feet', i: 1, gem: 'gem_storm' });
        ok('sockets', Math.abs(s.gsv(p, 'hp') - hp0 - 8) < 1e-6 && Math.abs(s.gsv(p, 'speed') - sp0 - 0.04) < 1e-6, `hp +${s.gsv(p, 'hp') - hp0}, speed +${(s.gsv(p, 'speed') - sp0).toFixed(3)}`);
        s.handle(1, { t: 'unsocket', slot: 'feet', i: 1 }); p.sk.tinkering = 45;
        const sp1 = s.gsv(p, 'speed'); for (let k = 0; k < 30; k++) { s.wearSlot(p, 'feet', 0.09); p.dur['boots~4'] = 1; }
        ok('heirloom', heirTier(p.heir['boots~4']) === 1 && s.gsv(p, 'speed') > sp1, `use ${p.heir['boots~4'].toFixed(2)}, speed ${sp1.toFixed(3)}→${s.gsv(p, 'speed').toFixed(3)}`);
        // gem crafting at the workbench
        p.sk.crafting = 40; s.handle(1, { t: 'craft', recipe: 'gem_amber' }); sync(80);
        ok('cut a gem', p.inv.gem_amber >= 1,);
        // 3. specialities
        s.handle(1, { t: 'spec', sk: 'mining', k: 'prospector' }); s.handle(1, { t: 'spec', sk: 'fishing', k: 'netter' });
        ok('speciality', p.spec.mining === 'prospector' && !p.spec.fishing, JSON.stringify(p.spec));
        let ore0 = 0, ore1 = 0; for (let k = 0; k < 200; k++) { const b = Object.assign({}, p.inv); b.iron_ore = 0; const before = { iron_ore: 0 }; p.inv.iron_ore = 1; s.bonusLoot(p, before, 'harvest'); ore1 += p.inv.iron_ore - 1; ore0++; }
        ok('prospector extra ore ~20%', ore1 > 20 && ore1 < 65, `${ore1}/${ore0}`);
        // 4. leatherworking
        p.inv.tanning_rack = 1; s.handle(1, { t: 'place', type: 'tanning_rack', x: Math.floor(p.x) + 2, y: Math.floor(p.y) - 2, d: 0 });
        p.inv.hide = 20; for (let k = 0; k < 4; k++) s.handle(1, { t: 'craft', recipe: 'leather' }); sync(300);
        ok('tanning', p.inv.leather >= 4 && s.sk(p, 'leatherworking') > 0, `leather ${p.inv.leather}, skill ${s.sk(p, 'leatherworking').toFixed(1)}`);
        p.sk.leatherworking = 15; p.inv.leather = 10; p.inv.wire = 4; s.handle(1, { t: 'craft', recipe: 'leather_cap' }); sync(80);
        const cap = Object.keys(p.inv).find(k => qBase(k) === 'leather_cap' && p.inv[k] > 0) || Object.values(p.eq).find(k => qBase(k) === 'leather_cap');
        ok('leather gear', !!cap, cap || '');
        // 5. cabin
        Object.assign(p.inv, { cabin: 1, bed: 1, stove: 1, rug: 1 });
        const hx = Math.floor(p.x) - 4, hy = Math.floor(p.y) - 1;
        s.handle(1, { t: 'place', type: 'cabin', x: hx, y: hy, d: 0 }); s.handle(1, { t: 'place', type: 'bed', x: hx - 1, y: hy + 3, d: 0 });
        s.handle(1, { t: 'place', type: 'stove', x: hx + 2, y: hy + 3, d: 0 }); s.handle(1, { t: 'place', type: 'rug', x: hx, y: hy + 3, d: 0 });
        const cab = s.cabinOf(p); p.inv.cabin = 1; s.handle(1, { t: 'place', type: 'cabin', x: hx - 4, y: hy - 4, d: 0 });
        ok('cabin', !!cab && [...s.buildings.values()].filter(b => b.type === 'cabin').length === 1 && s.comfortOf(p) === 7, `comfort ${s.comfortOf(p)}`);
        p.x = hx + 1; p.y = hy + 1; client.px = p.x; client.py = p.y; p.rested = 0; p.lastCombat = -99;
        const warm = (() => { s.tick(0.05); return p.homeWarm; })(); sync(160);
        ok('rest at home', p.rested > s.time + 300, `rested ${Math.round(p.rested - s.time)}s, home warmth +${warm}, sheltered ${!!s.shelterAt(p.x, p.y)}`);
        // 6. commissions (with a second player)
        const f = s.addPlayer(2, 'Friend', '#80c0ff'); f.x = p.x; f.y = p.y; s.out.set(2, []);
        p.inv.board = 1; let bx = 0, by = 0; for (let r = 1; r < 8 && !bx; r++) for (let dy = -r; dy <= r && !bx; dy++) for (let dx = -r; dx <= r; dx++) if (s.canPlace('board', hx + 2 + dx, hy + dy)) { bx = hx + 2 + dx; by = hy + dy; break; }
        p.x = bx + 0.5; p.y = by + 1.6; f.x = p.x; f.y = p.y; s.handle(1, { t: 'place', type: 'board', x: bx, y: by, d: 0 });
        p.inv.iron_plate = 30; s.handle(1, { t: 'comm_post', item: 'gloves', q: 2, reward: { iron_plate: 10 } });
        const posted = (s.life.comm || []).length;
        if (!posted) { log.push('CHAR so far:\n' + out.join('\n')); log.push('msgs: ' + (s.out.get(1) || []).filter(m => m.t === 'msg').map(m => m.text).join(' | ') + ' board=' + !!s.nearStation(p, 'board', 4)); }
        f.inv['gloves~1'] = 0; f.inv.gloves = 1; s.handle(2, { t: 'comm_fill', id: s.life.comm[0].id }); const stillOpen = s.life.comm.length;
        f.inv['gloves~3'] = 1; s.handle(2, { t: 'comm_fill', id: s.life.comm[0].id });
        ok('commission', posted === 1 && stillOpen === 1 && s.life.comm.length === 0 && p.inv['gloves~3'] === 1 && p.sig['gloves~3'] === 'Friend' && f.inv.iron_plate >= 10, `standard refused, superior accepted, maker ${p.sig['gloves~3']}, renown ${s.life.renown}`);
        s.removePlayer(2);
        // 7. combat: roll i-frames and heavy swing
        p.hp = p.maxhp; const hpb = p.hp; s.handle(1, { t: 'roll', a: 0 }); s.hurtPlayer(p, 30); const hpRoll = p.hp;
        s.tick(0.5); s.hurtPlayer(p, 30); const hpHit = p.hp;
        ok('dodge roll', hpRoll === hpb && hpHit < hpb, `rolling ${hpRoll}, after ${Math.round(hpHit)}`);
        p.hp = p.maxhp; const w1 = s.spawnEnemy('moose', p.x + 1.2, p.y); const h0 = w1.hp; p.lastAtk = -9; s.handle(1, { t: 'swing', a: 0 }); const light = h0 - w1.hp;
        const h1 = w1.hp; s.handle(1, { t: 'heavy', a: 0, c: 1 }); const heavy = h1 - w1.hp;
        ok('heavy swing', heavy > light * 2.3 && w1.stun > 0, `light ${light.toFixed(1)} vs heavy ${heavy.toFixed(1)}, stun ${w1.stun.toFixed(2)}`);
        for (const e of [...s.enemies.values()]) s.enemies.delete(e.id);
        // 8. save / load keeps it all
        s.savePlayer(p); const sv = s.saved[p.name];
        ok('saved', sv.titles.length >= 2 && sv.sock['boots~4'][0] === 'gem_garnet' && sv.spec.mining === 'prospector' && sv.sig['gloves~3'] === 'Friend');
        log.push('CHAR:\n' + out.join('\n'));
        if (out.some(l => l.startsWith('✘'))) log.push('ERROR: char test failed');
        // pose for the camera
        p.x = hx + 3; p.y = hy + 3; client.px = p.x; client.py = p.y;
        const f2 = s.addPlayer(3, 'Robin', '#e0a040'); f2.x = p.x + 1.6; f2.y = p.y - 0.4; f2.sk.mining = 60; f2.sk.salvage = 60; f2.sk.melee = 70; f2.sk.elementalism = 60; f2.sk.leatherworking = 55; f2.sk.toughness = 80; f2.sk.crafting = 60; f2.titles.push('wreckdiver'); f2.title = 'wreckdiver'; s.identDirty = true; s.out.set(3, []);
        sync(6); s.out.delete(3);
        Render.yaw = +((location.search.match(/yaw=([-\d.]+)/) || [0, 2.4])[1]); Render.pitch = 0.3; Render.camDist = +((location.search.match(/cd=([\d.]+)/) || [0, 6])[1]);
        if (location.search.includes('panel')) UI.toggleChar(true);
        if (location.search.includes('jtab')) { UI.toggleJournal(true, (location.search.match(/jtab=(\w+)/) || [])[1]); }
        if (location.search.includes('skp')) { p.sk.cooking = 80; sync(2); UI.toggleSkills(true); }
      }
      else if (pf === 'mine') {
        // Remote mining validation on a fresh world: drills on a distant iron patch -> long belt -> furnace at base -> belt -> chest.
        const seed = +((location.search.match(/mseed=(\d+)/) || [0, 7])[1]);
        const run = (variant) => {
          const m = new Sim(null, seed), cx = W / 2, cy = W / 2;
          const free = (x, y) => m.canPlace('belt', x, y);
          // the base: furnace 6 tiles east of base camp, facing south into a 3-belt run and a chest
          let fx = 0, fy = 0;
          for (let r = 5; r < 14 && !fx; r++) for (let a = 0; a < 16 && !fx; a++) { const x = Math.round(cx + Math.cos(a / 16 * TAU) * r), y = Math.round(cy + Math.sin(a / 16 * TAU) * r); if ([[0, 0], [0, 1], [0, 2], [0, 3], [0, -1]].every(([dx, dy]) => free(x + dx, y + dy))) { fx = x; fy = y; } }
          const fur = m.addBuilding('furnace', fx, fy, 1);
          m.addBuilding('belt', fx, fy + 1, 1); m.addBuilding('belt', fx, fy + 2, 1); const chest = m.addBuilding('chest', fx, fy + 3, 0);
          // a distant iron patch: the iron tile 20-45 tiles out with the most iron neighbours
          const IRON = RCODE.iron, COAL = RCODE.coal, COP = RCODE.copper;
          let best = null;
          for (let y = 3; y < W - 3; y++) for (let x = 3; x < W - 3; x++) { const i = y * W + x; if (m.res[i] !== IRON) continue; const d = dist(x, y, cx, cy); if (d < 20 || d > 45) continue; let n = 0; for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) if (m.res[(y + j) * W + x + k] === IRON) n++; if (!best || n > best.n) best = { x, y, n, d }; }
          // path the belt from beside the patch to the tile north of the furnace (BFS over placeable tiles)
          const goal = fy - 1, prev = new Int32Array(W * W).fill(-1), q = [];
          let start = -1; for (const [dx, dy] of DIRS) { const x = best.x + dx, y = best.y + dy; if (free(x, y)) { start = y * W + x; break; } }
          if (start < 0) for (let r = 1; r < 4 && start < 0; r++) for (let j = -r; j <= r && start < 0; j++) for (let k = -r; k <= r; k++) if (free(best.x + k, best.y + j)) { start = (best.y + j) * W + best.x + k; break; }
          q.push(start); prev[start] = start; let found = false;
          for (let h = 0; h < q.length; h++) { const c = q[h]; if (c === goal * W + fx) { found = true; break; } const x = c % W, y = c / W | 0; for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy, ni = ny * W + nx; if (prev[ni] < 0 && (free(nx, ny) || ni === goal * W + fx)) { prev[ni] = c; q.push(ni); } } }
          if (!found) return { error: 'no belt path', best };
          const path = []; for (let c = goal * W + fx; ; c = prev[c]) { path.unshift(c); if (c === start) break; }
          // lay belts along the path, each pointing at the next tile; the last points south into the furnace
          const dirTo = (a, b) => DIRS.findIndex(([dx, dy]) => a % W + dx === b % W && (a / W | 0) + dy === (b / W | 0));
          let turns = 0;
          path.forEach((c, k) => { const d = k < path.length - 1 ? dirTo(c, path[k + 1]) : 1; if (k && d !== dirTo(path[k - 1], c)) turns++; m.addBuilding('belt', c % W, c / W | 0, d); });
          const nDr = variant.drills || 1;
          const drills = [];
          for (const c of path.slice(0, 14)) { const x = c % W, y = c / W | 0; for (let d = 0; d < 4; d++) { const [dx, dy] = DIRS[d], ox = x - dx, oy = y - dy, oi = oy * W + ox; if (drills.length < nDr && m.res[oi] === IRON && m.canPlace('drill', ox, oy)) drills.push(m.addBuilding('drill', ox, oy, d)); } }
          const dc = drills.reduce((a, d) => [a[0] + d.x / drills.length, a[1] + d.y / drills.length], [0, 0]);
          let gen = null; for (let r = 1; r < 6 && !gen; r++) for (let a = 0; a < 12 && !gen; a++) { const x = Math.round(dc[0] + Math.cos(a / 12 * TAU) * r), y = Math.round(dc[1] + Math.sin(a / 12 * TAU) * r); if (m.canPlace('generator', x, y)) gen = m.addBuilding('generator', x, y, 0); }
          // optional second furnace: a grabber pulls ore off the last-but-one belt into it (no splitter exists)
          let fur2 = null;
          if (variant.furnaces === 2) { const c = path[path.length - 3], x = c % W, y = c / W | 0; for (const [dx, dy] of DIRS) { if (m.canPlace('grabber', x + dx, y + dy) && m.canPlace('furnace', x + 2 * dx, y + 2 * dy)) { const d = DIRS.findIndex(q => q[0] === dx && q[1] === dy); if (!m.canPlace('chest', x + 3 * dx, y + 3 * dy)) continue; m.addBuilding('grabber', x + dx, y + dy, d); fur2 = m.addBuilding('furnace', x + 2 * dx, y + 2 * dy, d); fur2.fuel = { coal: 10 }; fur2.chest = m.addBuilding('chest', x + 3 * dx, y + 3 * dy, 0); break; } } }
          fur.fuel = { coal: 10 }; gen.fuel = { coal: 20 };
          const T0 = 600, dt = 0.05; let firstPlate = null, stuck = 0, injected = 0;
          const head = m.buildings.get(m.bgrid[goal * W + fx]), tail = m.buildings.get(m.bgrid[path[0]]);
          for (let t = 0; t < T0; t += dt) {
            m.clock = 30; m.isNight = false; m.enemies.clear();
            // stand-in for a second drill of another ore (or coal) on the same line
            if (variant.inject && t % 3 < dt && m.accept(tail, variant.inject, null)) injected++;
            m.tick(dt);
            if (t % 120 < dt && t > 1) { gen.fuel.coal = 20; if (!variant.noFuel) { fur.fuel.coal = 10; if (fur2) fur2.fuel.coal = 10; } }
            if (firstPlate == null && (chest.store.iron_plate || 0) > 0) firstPlate = Math.round(t);
            if (head.items.length && head.items[0][2] >= 1 && fur.burn <= 0 && !fur.working) stuck += dt;
          }
          const onBelts = [...m.buildings.values()].filter(b => b.type === 'belt').reduce((a, b) => a + b.items.length, 0);
          const plates = (chest.store.iron_plate || 0) + (fur2 ? fur2.out.length + (m.stats['produce:iron_plate'] || 0) - (chest.store.iron_plate || 0) - fur.out.length : 0);
          return [`MINE ${variant.name}: patch ${best.d.toFixed(0)} tiles out · belt ${path.length} tiles, ${turns} turns · ${drills.length} drill(s) ${drills.every(d => d.power > 0) ? 'powered' : 'UNPOWERED'}${fur2 ? ' · 2 furnaces' : ''}`,
                  `   10 min: mined ${m.stats.drill_mined || 0} ore · belted into furnace ${m.stats.belt_to_furnace || 0} · plates made ${m.stats['produce:iron_plate'] || 0} · chest ${JSON.stringify(chest.store)}${fur2 ? ' + ' + JSON.stringify(fur2.chest.store) : ''} · first plate at ${firstPlate}s`,
                  `   end state: ${onBelts} items on belts · furnace in ${JSON.stringify(fur.inp)} fuel ${JSON.stringify(fur.fuel)} · drills backed up ${drills.filter(d => d.out.length >= 5).length}/${drills.length}${variant.inject ? ` · injected ${injected} ${variant.inject}` : ''} · head of line: ${head.items.length ? head.items[0][1] : 'empty'}`];
        };
        // night: a remote outpost (2 drills + generator) vs a wolf night, player at camp
        { const m = new Sim(null, seed); m.addPlayer(1, 'T', '#f00', ''); const pl = m.players.get(1); pl.x = W / 2 + 0.5; pl.y = W / 2 + 3; pl.prot = 1e9;
          let best = null; for (let y = 3; y < W - 3; y++) for (let x = 3; x < W - 3; x++) { const i = y * W + x; if (m.res[i] === RCODE.iron && m.canPlace('drill', x, y)) { const d = dist(x, y, W / 2, W / 2); if (d > 25 && d < 45 && (!best || d < best.d)) best = { x, y, d }; } }
          const dr = m.addBuilding('drill', best.x, best.y, 0); let g = null; for (let r = 2; r < 6 && !g; r++) for (let a = 0; a < 8 && !g; a++) { const x = Math.round(best.x + Math.cos(a) * r), y = Math.round(best.y + Math.sin(a) * r); if (m.canPlace('generator', x, y)) g = m.addBuilding('generator', x, y, 0); }
          g.fuel = { coal: 20 }; const hp0 = [dr.hp, g.hp]; let n = 0; m.clock = T.day - 1;
          for (let t = 0; t < T.night + 5; t += 0.05) { m.tick(0.05); pl.hp = pl.maxhp; pl.hunger = 100; }
          const alive = b => m.buildings.has(b.id);
          log.push(`MINE night 1 vs outpost ${best.d.toFixed(0)} tiles out: drill ${alive(dr) ? Math.round(dr.hp) + '/' + hp0[0] : 'DESTROYED'} · generator ${alive(g) ? Math.round(g.hp) + '/' + hp0[1] : 'DESTROYED'} · pod ${Math.round([...m.buildings.values()].find(b => b.type === 'pod').hp)}`); }
        for (const v of [{ name: '1 drill -> 1 furnace', drills: 1 }, { name: '4 drills -> 1 furnace', drills: 4 }, { name: '4 drills -> 2 furnaces', drills: 4, furnaces: 2 }, { name: 'coal on the same belt as fuel', drills: 1, inject: 'coal', noFuel: true }, { name: 'copper mixed onto the iron belt', drills: 1, inject: 'copper_ore' }]) { const r = run(v); if (r.error) log.push('MINE ERROR ' + JSON.stringify(r)); else log.push(...r); }
      }
      else if (pf === 'wx') { for (const id of ['scav', 'salv', 'skills']) $(id) && $(id).classList.add('hidden');
        const q = n => (location.search.match(new RegExp(n + '=(\\w+)')) || [])[1];
        s.wxOverride = q('wx') || 'snow'; s.seasonOverride = q('season') || s.wx.season; s.wx.k = s.wxOverride; s.wx.season = s.seasonOverride; s.wx.temp = s.airTemp(); s.wxDirty = true;
        // warmth over 60 s: in the open, under a lean-to, by a campfire, in a fur coat
        const view = location.search.includes('view'), run = (setup) => { p.warm = 100; p.wet = 0; p.heat = 0; p.hp = p.maxhp; setup(); if (!view) for (let i = 0; i < 1200; i++) s.tick(0.05); return `warm ${p.warm.toFixed(0)} wet ${p.wet.toFixed(0)} hp ${p.hp.toFixed(0)} feels ${p.feels}`; };
        const ox = p.x, oy = p.y, saveEq = Object.assign({}, p.eq);
        for (const b of [...s.buildings.values()]) if (b.type === 'campfire' || b.type === 'shelter') s.buildings.delete(b.id);
        const open = run(() => { p.x = ox + 12; p.y = oy + 12; });
        p.inv.shelter = 1; s.handle(1, { t: 'place', type: 'shelter', x: Math.floor(ox + 12), y: Math.floor(oy + 12), d: 0 });
        const sh = run(() => { p.x = ox + 12.5; p.y = oy + 12.5; });
        p.inv.campfire = 1; p.inv.wood = 20; s.handle(1, { t: 'place', type: 'campfire', x: Math.floor(ox + 14), y: Math.floor(oy + 12), d: 0 });
        const cf = [...s.buildings.values()].find(b => b.type === 'campfire'); if (cf) { cf.burn = 200; cf.fuel = 'wood'; }
        const fire = run(() => { p.warm = 30; p.x = ox + 13.6; p.y = oy + 13.5; });
        p.inv.fur_coat = 1; p.inv.fur_hat = 1; s.handle(1, { t: 'equip', item: 'fur_coat' }); s.handle(1, { t: 'equip', item: 'fur_hat' });
        const coat = run(() => { p.x = ox + 20; p.y = oy + 20; });
        p.eq = saveEq;
        log.push(`WEATHER ${s.wx.season} ${s.wx.k} air ${s.wx.temp}°C · open: ${open} · shelter: ${sh} · fire(from 30): ${fire} · fur coat+hat: ${coat}`);
        p.x = ox + 13; p.y = oy + 15; client.px = p.x; client.py = p.y; p.warm = 40; p.wet = 50; sync(10);
        Render.yaw = +(q('yaw') || 0); Render.pitch = 0.35; Render.camDist = 7; Render.wxAmt = null; const tb = $('toasts'); if (tb) tb.style.display = 'none';
        if (q('night')) { s.isNight = true; s.clock = T.day + 40; } sync(3);
        Render.frame(0.016); log.push(`WXDBG client=${JSON.stringify(client.wx)} sig=${Render.wxSeasonSig} amt=${Render.wxAmt} pts=${!!Render.wxPts} snowVis=${Render.wxPts && Render.wxPts.snow.visible} fog=${Render.scene.fog.near.toFixed(1)}/${Render.scene.fog.far.toFixed(1)}`);
      }
      else if (pf === 'jr') { for (const id of ['scav', 'salv', 'skills']) $(id) && $(id).classList.add('hidden');
        s.life.renown = 130; s.campDirty = true; Object.assign(p.inv, { board: 1, hide: 20 });
        s.handle(1, { t: 'place', type: 'board', x: cx, y: cy + 4, d: 0 });
        for (const k of ['fish', 'pike', 'stone', 'coal', 'geode']) p.inv[k] = (p.inv[k] || 0) + 1;
        s.discover(p, 'wildlife', 'crawler'); s.discover(p, 'nights', 'fog'); s.discover(p, 'places', 'tower');
        const hb = s.life.bounties.findIndex(b => BOUNTIES.find(d => d.id === b.id).kind === 'give');
        sync(25); UI.toggleJournal(true, (location.search.match(/tab=(\w+)/) || [0, 'bounty'])[1]); sync(2);
        log.push(`CAMP: renown=${s.life.renown} lv=${s.campLv()} bounties=${s.life.bounties.map(b => b.id + ' ' + b.have + '/' + b.need).join(', ')} journal=${Object.values(p.jr).reduce((a, l) => a + l.length, 0)} pois=${s.life.pois.map(o => o.k + '@' + Math.round(o.x) + ',' + Math.round(o.y)).join(' ')} pockets=${s.pocketSet.size}`);
      }
      else if (pf === 'repair') { for (const id of ['scav', 'salv', 'skills']) $(id) && $(id).classList.add('hidden');
        Object.assign(p.inv, { gloves: 1, boots: 1, fur_hat: 1, scrap: 10, quartz: 2, copper_plate: 4 });
        for (const k of ['gloves', 'boots', 'fur_hat']) s.handle(1, { t: 'equip', item: k });
        p.dur = { pick_iron: 0.2, gloves: 0.45, boots: 0, fur_hat: 0.8 }; p.lifeDirty = true; p.eqDirty = true;
        const before = s.gs(p).speed || 0;
        sync(2); s.handle(1, { t: 'repair', slot: 'hands', fine: 1, hit: 1 }); sync(2);
        log.push(`REPAIR: boots broken → speed stat ${before} · gloves dur after fine repair ${s.durOf(p, 'gloves')} tinkering=${p.sk.tinkering || 0}`);
        UI.toggleChar(true); sync(2); document.querySelector('[data-tune="tool"]') && document.querySelector('[data-tune="tool"]').click(); sync(2);
      }
      else if (pf === 'poi') { for (const id of ['scav', 'salv', 'skills']) $(id) && $(id).classList.add('hidden');
        const k = (location.search.match(/poi=(\w+)/) || [0, 'tower'])[1], o = s.life.pois.find(q => q.k === k);
        for (let y = Math.floor(o.y) - 3; y <= o.y + 9; y++) for (let x = Math.floor(o.x) - 4; x <= o.x + 4; x++) { const i = y * W + x; if (s.res[i] === TREE) { s.res[i] = 0; s.ev(['tile', i, 0, 0]); } }
        p.x = o.x; p.y = o.y + 4; client.px = p.x; client.py = p.y; sync(30); const tb = document.getElementById("toasts"); if (tb) tb.style.display = "none";
        Render.yaw = +(location.search.match(/yaw=([-\d.]+)/) || [0, 0])[1]; Render.pitch = 0.7; Render.camDist = 13;
        if (location.search.includes('fog')) { s.isNight = true; s.clock = T.day + 40; s.life.nightType = 'fog'; s.campDirty = true; sync(3); }
        Render.frame(0.016); const pg = Render.poiGroups || []; log.push(`POI groups=${pg.length} at ${pg.map(g => g.position.x.toFixed(0) + ',' + g.position.z.toFixed(0) + ' kids ' + g.children.length + ' in-scene ' + !!g.parent).join(' ')} player ${p.x.toFixed(0)},${p.y.toFixed(0)}`); log.push(`POI ${k}: found=${o.found} guards=${o.guards.length} enemies=${s.enemies.size} toast-pois=${client.pois.filter(q => q.found).length}`);
      }
      else if (pf === 'bp') { for (const id of ['scav', 'salv', 'skills']) $(id) && $(id).classList.add('hidden');
        Object.assign(p.inv, { wire: 20, quartz: 4, copper_plate: 10, scrap: 10, alum: 6, crystal: 30, steel: 10, shard: 3, schematic: 1, hide: 400, bone: 50 });
        // quality spread: 30 gloves at Crafting 0, 50, 100 (and 100 with fine materials)
        const spread = (sk, fine) => { p.sk.crafting = sk; const cnt = [0, 0, 0, 0, 0]; for (let i = 0; i < 30; i++) { p.queue = []; p.qq = []; s.handle(1, { t: 'craft', recipe: 'gloves', fine: fine ? 1 : 0 }); for (let k = 0; k < 60 && p.queue.length; k++) s.tick(0.05); }
          for (const k in p.inv) if (qBase(k) === 'gloves') { cnt[qOf(k)] += p.inv[k]; delete p.inv[k]; } return cnt.join('/'); };
        p.inv.wire = 400; const q0 = spread(0), q50 = spread(50), q100 = spread(100), q100f = spread(100, true);
        log.push(`QUALITY crude/std/fine/sup/master of 30 gloves: crafting 0 → ${q0} · 50 → ${q50} · 100 → ${q100} · 100+fine → ${q100f}`);
        // magic: no focus, no summons
        const f0 = s.canUse(p, 'summon'); const ts = Object.keys(p.eq).find(k => qBase(p.eq[k]) === 'focus'); if (ts) s.handle(1, { t: 'unequip', slot: ts }); const f1 = s.canUse(p, 'summon'); if (p.inv.focus) s.handle(1, { t: 'equip', item: 'focus' }); const f2 = s.canUse(p, 'summon');
        s.handle(1, { t: 'learn', d: 'mending' }); const mendLearn = p.disc.includes('mending'); p.inv.verdant = 1; s.handle(1, { t: 'equip', item: 'verdant' });
        log.push(`MAGIC: summon with focus ${f0} · without ${f1} · re-worn ${f2} · learn Mending at fire ${mendLearn} · after wearing Verdant Charm disc=${p.disc}`);
        // blueprint: locked craft, then research the headlamp
        const lockedQ = (s.handle(1, { t: 'craft', recipe: 'headlamp' }), p.queue.length); p.sk.crafting = 70;
        p.queue = []; sync(2); UI.openBp('headlamp'); sync(2);
        UI.bpGuess = { wire: 2, copper_plate: 2, scrap: 1 }; client.rsTry(UI.bpGuess); sync(2);
        UI.bpGuess = { wire: 4, copper_plate: 3, alum: 1 }; client.rsTry(UI.bpGuess); sync(2); UI.renderBp();
        log.push(`BLUEPRINT: craft before learning queued=${lockedQ} · tries=${p.rs && p.rs.tries.length} last=${JSON.stringify(p.rs && p.rs.tries[1].fb)} missing=${p.rs && p.rs.tries[1].missing}`);
        if (location.search.includes('solve')) { Object.assign(p.inv, { wire: 20, quartz: 4, copper_plate: 10 }); client.rsTry({ wire: 4, quartz: 1, copper_plate: 2 }); sync(2); log.push(`BLUEPRINT solved: known=${p.bp.join(',')} crafting=${p.sk.crafting}`); }
      }
      else if (pf === 'skills2') { for (const id of ['scav', 'salv']) $(id) && $(id).classList.add('hidden'); Object.assign(p.sk, { athletics: 40, toughness: 55, defense: 30, melee: 62, marksmanship: 12 }); s.recalc(p); p.profDirty = true; UI.skTab = 'innate'; sync(2); UI.toggleSkills(true);
        log.push(`INNATE: speed=${s.speedMul(p).toFixed(3)} maxhp=${p.maxhp} carry=${s.carryCap(p)} melee=${s.mod(p, 'melee').toFixed(2)}`); }
      else if (pf === 'look') { for (const id of ['scav', 'salv', 'skills', 'char', 'craft']) $(id) && $(id).classList.add('hidden');
        const q = n => (location.search.match(new RegExp(n + '=([\\w.-]+)')) || [])[1];
        const tb = $('toasts'); if (tb) tb.style.display = 'none';
        if (s.wx) { s.wxOverride = q('wx') || 'clear'; s.seasonOverride = q('season') || 'summer'; s.wx.k = s.wxOverride; s.wx.season = s.seasonOverride; s.wx.temp = s.airTemp(); s.wxDirty = true; }
        Object.keys(p.inv).forEach(k => { if (!IT[k].gear) delete p.inv[k]; }); p.lastCombat = -99;
        if (q('at') === 'base') { p.x = cx - 3.6; p.y = cy + 3.4; }
        else { // a wild spot: 18-30 tiles out, grass with trees around
          let best = null, bs = -1;
          for (let k = 0; k < 400; k++) { const a = k * 2.399, r = 18 + (k % 12); const x = Math.floor(cx + Math.cos(a) * r), y = Math.floor(cy + Math.sin(a) * r); const i = y * W + x; if (s.terrain[i] !== 0 || s.res[i]) continue; let t = 0, w = 0; for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) { const j = (y + dy) * W + x + dx; if (s.res[j] === TREE) t++; if (s.terrain[j] >= TER.WATER) w++; } const sc = Math.min(t, 30) + Math.min(w, 12) * 1.5; if (sc > bs) { bs = sc; best = [x, y]; } }
          p.x = best[0] + 0.5; p.y = best[1] + 0.5;
        }
        client.px = p.x; client.py = p.y;
        s.clock = q('t') ? +q('t') : 60; if (q('t') && +q('t') >= T.day) s.isNight = true;
        if (location.search.includes('animals')) { s.spawnEnemy('grazer', p.x + 4, p.y - 2); s.spawnEnemy('grazer', p.x + 5, p.y - 1); s.spawnEnemy('hare', p.x + 2.5, p.y + 2); }
        if (location.search.includes('wolves')) { s.spawnEnemy('crawler', p.x + 4, p.y + 1); s.spawnEnemy('crawler', p.x + 4.5, p.y - 1); s.spawnEnemy('brute', p.x + 6, p.y + 2); }
        if (location.search.includes('camp')) { Object.assign(p.inv, { campfire: 1, shelter: 1, cabin: 1, wood: 20 }); s.handle(1, { t: 'place', type: 'campfire', x: Math.floor(p.x) + 2, y: Math.floor(p.y), d: 0 }); const cf = [...s.buildings.values()].find(b => b.type === 'campfire' && dist(b.x, b.y, p.x, p.y) < 4); if (cf) { cf.burn = 200; cf.fuel = 'wood'; } s.handle(1, { t: 'place', type: 'cabin', x: Math.floor(p.x) - 3, y: Math.floor(p.y) - 3, d: 0 }); }
        if (location.search.includes('npc')) { const yw = +(q('yaw') || 0.4); const f2 = s.addPlayer(3, 'Robin', q('col') ? '#' + q('col') : '#3a7ad0', q('ncls') || ''); s.out.set(3, []); const fwd = location.search.includes('fp') ? 1.9 : 2.6, side = location.search.includes('fp') ? 0 : 1.1; f2.x = p.x + Math.cos(yw) * fwd - Math.sin(yw) * side; f2.y = p.y + Math.sin(yw) * fwd + Math.cos(yw) * side; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = (Math.floor(f2.y) + dy) * W + Math.floor(f2.x) + dx; if (s.res[j]) { s.res[j] = 0; s.ev(['tile', j, 0, 0]); } } f2.a = yw + Math.PI + 0.35; s.handle(3, { t: 'mv', x: f2.x, y: f2.y, a: f2.a }); }
        sync(20, 0.05); s.out.delete(3);
        if (location.search.includes('npc')) { const f2 = s.players.get(3); for (let k = 0; k < 3; k++) { s.handle(3, { t: 'mv', x: f2.x, y: f2.y, a: (+(q('yaw') || 0.4)) + Math.PI + 0.35 }); s.out.set(3, []); sync(1); s.out.delete(3); } }
        Render.yaw = +(q('yaw') || 0.4); Render.pitch = +(q('pitch') || 0.32); Render.camDist = +(q('cd') || 6);
        if (location.search.includes('nohud')) { const st = document.createElement('style'); st.textContent = 'body > *:not(canvas):not(#game):not(img){display:none!important}'; document.head.appendChild(st); }
      }
      else if (pf === 'scene') { p.x = cx - 3.6; p.y = cy + 3.4; client.px = p.x; client.py = p.y; sync(3); Render.yaw = -0.25; Render.pitch = 0.38; Render.camDist = 5.5; }
      else if (pf === 'craft') { UI.toggleCraft(true); }
      for (let n = 0; n < 8; n++) { s.tick(1 / 30); for (const m of s.flush().get(1)) client.onMsg(m); Render.frame(1 / 30); }
      UI.frame(); Render.drawMinimap(UI.miniCtx, 200);
    }
    const sm = location.search.match(/summon=(\w+)/), at = +(location.search.match(/at=([\d.]+)/) || [0, 4.3])[1];
 +(location.search.match(/at=([\d.]+)/) || [0, 4.3])[1];
    if (sm) {
      client.sel = null; UI.toggleCraft(false);
      p.mp = p.mpMax; p.hp = p.maxhp; s.enemies.clear(); s.proj = [];
      for (let y = iy - 6; y <= iy + 8; y++) for (let x = ix - 8; x <= ix + 8; x++) if (s.res[y * W + x] === TREE) s.res[y * W + x] = 0;
      if (location.search.includes('fight')) { s.spawnEnemy('crawler', p.x + 6, p.y + 1); s.spawnEnemy('crawler', p.x + 6.5, p.y - 1); s.spawnEnemy('brute', p.x + 7, p.y + 2); s.spawnEnemy('spitter', p.x + 8, p.y); }
      Render.yaw = 0.35; Render.pitch = 0.32;
      for (let k = 0; k < 5; k++) { client.update(1 / 30); Render.frame(1 / 30); s.tick(1 / 30); for (const m of s.flush().get(1)) client.onMsg(m); }
      const hunt = location.search.includes('hunt');
      p.sk.elementalism = location.search.includes('avatar') ? 100 : 30; s.autoSlot(p); s.recalc(p); p.mp = p.mpMax;
      if (location.search.includes('elite')) s.spawnEnemy('moose', p.x + 5, p.y + 3, s.eliteStats('moose'));
      if (hunt) { s.spawnEnemy('moose', p.x + 6, p.y + 1); s.spawnEnemy('boar', p.x + 5, p.y - 2); s.spawnEnemy('boar', p.x + 5.5, p.y - 2.5); s.spawnEnemy('hare', p.x + 4, p.y + 3); s.spawnEnemy('grazer', p.x + 7, p.y - 1); }
      s.handle(1, { t: 'summon', el: sm[1] });
      const step = 1 / 30;
      for (let tt = 0; tt < at; tt += step) {
        if (hunt && Math.abs(tt - 1.5) < step / 2) { log.push('spawned: ' + [...s.enemies.values()].filter(e => !EN[e.type].hostile).map(e => e.type + ' d' + dist(e.x, e.y, p.x, p.y).toFixed(1)).join(' ')); }
        if (hunt && tt > SUMMON_TIME + 0.5 && Math.round(tt * 30) % 30 === 0) { const m = [...s.enemies.values()].filter(e => !EN[e.type].hostile && dist(e.x, e.y, p.x, p.y) < 12).sort((a, b) => EN[b.type].hp - EN[a.type].hp)[0]; if (m) { p.cds.bolt = 0; p.a = Math.atan2(m.y - p.y, m.x - p.x); s.handle(1, { t: 'ability', k: 'Z', a: p.a, x: m.x, y: m.y }); } }
        if (location.search.includes('avatar') && Math.abs(tt - (SUMMON_TIME + 1.5)) < step / 2) { p.cds.avatar = 0; p.mp = p.mpMax; s.handle(1, { t: 'ability', k: 'B', a: 0 }); }
        s.tick(step); for (const m of s.flush().get(1)) client.onMsg(m);
        client.update(step);
        if (tt > at - 0.05) for (const q of client.pets.values()) q.born = performance.now() - (location.search.includes('fight') ? 5000 : Math.max(0, tt - SUMMON_TIME) * 1000);
        Render.frame(step);
      }
      if (location.search.includes('fight')) { const pt = [...s.pets.values()][0]; log.push('pet at ' + (pt ? pt.x.toFixed(1) + ',' + pt.y.toFixed(1) + ' tgt ' + pt.tgt + ' cd ' + pt.cd.toFixed(2) : '-') + ' player ' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ' enemies: ' + [...s.enemies.values()].map(e => e.type + '@' + e.x.toFixed(1) + ',' + e.y.toFixed(1) + ' hp' + Math.round(e.hp) + (e.burn > 0 ? 'B' : '')).join(' ')); log.push('pet: ' + (pt ? pt.el + ' hp ' + Math.round(pt.hp) + '/' + pt.max : 'none') + ' enemies left ' + [...s.enemies.values()].filter(e => EN[e.type].hostile).length + ' stats ' + JSON.stringify(Object.fromEntries(Object.entries(s.stats).filter(([k]) => k.startsWith('summon'))))); }
      if (hunt) log.push('HUNT: skills ' + JSON.stringify(Object.fromEntries(Object.entries(p.sk).filter(([k, v]) => v))) + ' meat ' + (p.inv.meat || 0) + ' kills ' + JSON.stringify(Object.fromEntries(Object.entries(s.stats).filter(([k]) => k.startsWith('kill')))) + ' left: ' + [...s.enemies.values()].filter(e => !EN[e.type].hostile && dist(e.x, e.y, p.x, p.y) < 40).map(e => e.type + ' d' + dist(e.x, e.y, p.x, p.y).toFixed(1) + ' hp' + Math.round(e.hp) + (e.angry > 0 ? '!' : '') + (e.prey > s.time ? 'P' : '')).join(' ') + ' boltsCast ' + (s.stats['ability:bolt'] || 0) + ' p ' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ' pet hp ' + ([...s.pets.values()][0] || {}).hp);
      UI.frame();
      log.push('summon ' + sm[1] + ' t=' + at + ' pets=' + s.pets.size + ' cine=' + !!Render.cine + ' particles=' + Render.particles.length + ' mana=' + p.mp.toFixed(0));
    }
    const ct = location.search.match(/abil=(\w)/);
    if (ct) { p.mp = p.mpMax; client.update(0.016); s.handle(1, { t: 'ability', k: ct[1], a: 0, x: p.x + 4, y: p.y }); for (let k = 0; k < 6; k++) { s.tick(1 / 30); for (const m of s.flush().get(1)) client.onMsg(m); Render.frame(1 / 30); } UI.frame(); log.push('ability ' + ct[1] + ' ok, mp ' + p.mp.toFixed(0)); }
    log.push('client buildings: ' + client.buildings.size + ' items on belts: ' + client.items.size);
    log.push('webgl: ' + (Render.failed ? 'FAILED' : 'ok') + ' three: ' + (typeof THREE !== 'undefined' ? THREE.REVISION : 'missing'));
    log.push('OK in ' + (performance.now() - t0 | 0) + 'ms');
  } catch (e) { log.push('ERROR: ' + e.message + '\n' + e.stack); }
  const pre = document.createElement('pre');
  pre.id = 'testout'; pre.textContent = log.join('\n');
  pre.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:999;background:#000c;color:#0f0;padding:8px;font:12px monospace;max-width:60vw;white-space:pre-wrap';
  if (location.search.includes('nolog')) pre.style.display = 'none';
  document.body.appendChild(pre);
  try { const img = new Image(); img.src = $('game').toDataURL(); img.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:1;pointer-events:none'; document.body.insertBefore(img, $('hud')); } catch (e) { }
  document.title = log.some(l => l.startsWith('ERROR')) ? 'TEST FAIL' : 'TEST OK';
}

// --------------------------------------------------------------- boot ---
window.addEventListener('error', e => { const el = $('errbox'); if (el) { el.textContent = 'Error: ' + e.message + ' @' + (e.lineno || ''); el.classList.remove('hidden'); } });
window.addEventListener('DOMContentLoaded', () => {
  Render.init($('game'));
  UI.init();
  if (Render.failed) { $('lstatus').textContent = 'Could not start 3D graphics (WebGL / three.js failed to load). Check your internet connection or try another browser.'; }
  $('lsens').value = settings.sens || 1;
  $('lsens').oninput = e => { settings.sens = +e.target.value; saveSettings(); };
  initInput();
  if (location.search.includes('test')) { UI.testMode = true; $('lobby').classList.add('hidden'); $('hud').classList.remove('hidden'); UI.c = null; selfTest(); frameLoop(); return; }
  initLobby();
  frameLoop();
});
