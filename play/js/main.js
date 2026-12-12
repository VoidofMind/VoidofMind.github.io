'use strict';
/* ==========================================================================
   PELTBREAKER — main.js
   Game state, input, level flow, room locks + doors, physics stepping, HUD.

   Controls
     A/D move · W/Space jump · mouse aim · LMB fire · R reload · F kick (in the air: dropkick)
     E use: doors, switches, swap for the gun at your feet · G grenade
     1 2 3 / wheel / Q weapon slots · RMB hold: grab crates, barrels, cells, bodies
     Tab / V species (V opens the gallery) · P/Esc pause · F1 controls · Enter next level / retry
     B sandbox mode: 4 crate · 5 barrel · 6 rifleman · 7 runner · 8 corpse · 9 heavy
   ========================================================================== */
const G = {
  state: 'menu', t: 0, n: 1, seed: 1, level: null, chars: [], boxes: [], fx: [], nades: [], targets: [], switches: [], plates: [], pickups: [], doors: [],
  sockets: [], dispensers: [], lamps: [], player: null, cam: { x: 0, y: 0, shake: 0 }, mouse: { x: 0, y: 0, wx: 0, wy: 0, down: false, rdown: false, click: false },
  keys: {}, skin: 0, hurtFlash: 0, jumpBuf: 0, grab: null, terrain: null, blood: null, tctx: null, bctx: null, fade: null, interact: null,
  stats: { kills: 0, shots: 0, hits: 0, dmg: 0, time: 0 }, carry: null, totalEnemies: 0, sandbox: false, help: false, banner: null, noise: 0, roomNow: 0,
  decor: [], walls: [], glove: null, mode: 'endless', chapter: 0, plan: null, notesRead: {}, waters: [], valves: [], fans: [], trucks: [], solids: [], turrets: [], movers: [], notes: [], cages: [], ropes: [],
};
const $ = id => document.getElementById(id);
let canvas, ctx, scale = 1;

/* ---------------- level start ---------------- */
function startLevel(n, seed, retry, plan) {
  G.plan = plan || null;
  const L = genLevel(n, seed, plan);
  G.n = n; G.seed = seed; G.level = L; TILES = L.tiles; TW = L.w; TH = L.h;
  G.chars = []; G.boxes = []; G.fx = []; G.nades = []; G.grab = null; G.fade = null; G.interact = null;
  buildTerrain();
  G.doors = L.doors; G.plates = L.plates.map(p => Object.assign({ pressed: false, w: 0 }, p));
  G.switches = L.switches.map(s => Object.assign({ anim: 0 }, s)); G.targets = L.targets.map(t => Object.assign({}, t));
  G.sockets = L.sockets.map(s => Object.assign({}, s)); G.dispensers = L.dispensers.map(d => Object.assign({ cd: 2 }, d)); G.lamps = L.lamps;
  G.pickups = L.pickups.map(p => Object.assign({}, p));
  for (const r of L.rooms) { r.done = false; if (r.timed) { r.timed.t = -1; r.timed.done = false; } }
  // the player: carry inventory between levels, restore the level-start snapshot on retry
  const fresh = () => ({ inv: newInventory(), nades: CFG.player.grenades, hp: CFG.player.hp, allies: [] });
  if (G.mode === 'story') { if (!G.carry) G.carry = fresh(); }
  else if (!retry || !G.carry) G.carry = G.player && G.player.inv && !retry && n > 1 ? JSON.parse(JSON.stringify({ inv: G.player.inv, nades: G.player.nades, hp: Math.min(CFG.player.hp, G.player.hp + 40) })) : fresh();
  const c = JSON.parse(JSON.stringify(G.carry));
  const pl = makeChar(L.start.x, L.start.y, PRESETS[G.skin], { team: 'player', hp: CFG.player.hp, player: true });
  pl.hp = retry ? CFG.player.hp : c.hp; pl.inv = c.inv; pl.wep = pl.inv.slots[pl.inv.cur]; pl.nades = c.nades; pl.keys = 0;
  pl.jumpV = CFG.player.jump; pl.speed = CFG.player.speed;
  G.player = pl; G.chars.push(pl);
  G.solids = []; G.movers = []; G.waters = []; G.ropes = []; G.fans = []; G.turrets = []; G.trucks = [];
  for (const e of L.enemies) spawnEnemy(e);
  G.totalEnemies = L.enemies.length + (L.boss ? 1 : 0);
  for (const q of L.crates) G.boxes.push(makeBox(q.x, q.y, 12, 12, 'crate'));
  for (const q of L.barrels) G.boxes.push(makeBox(q.x, q.y, 10, 14, 'barrel'));
  for (const q of L.cells) G.boxes.push(makeBox(q.x, q.y, 8, 10, 'cell'));
  for (const b of G.boxes) bodyBounds(b, 3);
  setupMech(L);
  (c.allies || []).forEach((a, k) => spawnAlly(a, k + 1));
  G.stats = { kills: 0, shots: 0, hits: 0, dmg: 0, time: 0, freed: 0 }; G.roomNow = 0; G.roomMax = 0; G.bossDead = false; G.reading = null;
  G.cam.x = pl.cx - VW / 2; G.cam.y = pl.cy - VH * 0.6;
  G.state = 'play'; G.t = 0; G.deadMsg = false;
  saveCheckpoint(); if (L.start.fall) G.checkpoint.y = L.start.y;
  showMsg(null); $('rank').style.display = 'none';
  roomBanner(0);
}
function roomAt(px) { const i = roomIndexAt(px); return i >= 0 ? G.level.rooms[i] : null; }

/* ---------------- input ---------------- */
function bindInput() {
  addEventListener('keydown', e => {
    sfx.init();
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['Tab', ' ', 'ArrowUp', 'ArrowDown', 'F1'].includes(k)) e.preventDefault();
    if (e.repeat) { G.keys[k] = true; return; }
    G.keys[k] = true;
    if (k === 'F1') { G.help = !G.help; $('help').style.display = G.help ? 'flex' : 'none'; return; }
    if (G.state === 'card') { if (k === 'Enter' || k === ' ' || k === 'e') beginChapter(); return; }
    if (G.state === 'falling') { if (k === 'Enter' || k === ' ' || k === 'e') G.fall.skip = true; return; }
    if (G.reading) { if (k === 'e' || k === 'Escape' || k === 'Enter') closeNote(); return; }
    if (k === 'v' || (G.gallery && k === 'Escape')) { toggleGallery(); return; }
    if (G.gallery) return;
    if (G.state === 'menu' || G.state === 'ending') return;
    if (k === 'w' || k === ' ' || k === 'ArrowUp') { G.jumpBuf = 0.12; if (k === ' ' && G.player.rope && G.state === 'play') releaseRope(true); }
    if (k === 'p' || k === 'Escape') { if (G.help) { G.help = false; $('help').style.display = 'none'; return; } G.state = G.state === 'pause' ? 'play' : (G.state === 'play' ? 'pause' : G.state); showMsg(G.state === 'pause' ? 'PAUSED' : null, G.state === 'pause' ? 'P to resume · F1 controls' : ''); }
    if (k === 'Enter') {
      if (G.state === 'clear') { if (G.mode === 'story') { $('rank').style.display = 'none'; nextChapter(); } else startLevel(G.n + 1, (hash2(G.seed, G.n + 7) % 999983) + 1); }
      else if (G.state === 'dead') respawnAtCheckpoint();
    }
    if (G.state !== 'play') return;
    const pl = G.player; if (!pl.alive) return;
    if (k === 'r') startReload(pl);
    if (k === 'g' && pl.nades > 0) { pl.nades--; throwNade(pl, G.mouse.wx, G.mouse.wy); }
    if (k === 'f') doKick(pl);
    if (k === 'e') useInteract();
    if (k === '1' || k === '2' || k === '3') selectSlot(pl, +k - 1);
    if (k === 'q') selectSlot(pl, pl.inv.last);
    if (k === 'Tab') setSkin((G.skin + 1) % PRESETS.length);
    if (k === 'b') { G.sandbox = !G.sandbox; popText(G.sandbox ? 'SANDBOX ON: 4-9 SPAWN' : 'SANDBOX OFF', pl); }
    if (G.sandbox) {
      const m = G.mouse, x = m.wx, y = m.wy;
      if (k === '4') G.boxes.push(makeBox(x, y, 12, 12, 'crate'));
      if (k === '5') G.boxes.push(makeBox(x, y, 10, 14, 'barrel'));
      if (k === '6' || k === '7' || k === '9') { const e2 = spawnEnemy({ x, y, type: k === '6' ? 'rifleman' : (k === '7' ? 'runner' : 'heavy'), room: roomIndexAt(x), genome: randomGenome() }); e2.ai.alert = 6; G.totalEnemies++; }
      if (k === '0') { const e2 = spawnEnemy({ x, y, type: pick(['crawler', 'swarm', 'spitter', 'stalker', 'brute']), room: roomIndexAt(x), genome: randomGenome() }); G.totalEnemies++; }
      if (k === '8') { const c = makeChar(x, y + 14, randomGenome(), { team: 'enemy' }); G.chars.push(c); killChar(c, 0, -40); }
    }
  });
  addEventListener('keyup', e => { G.keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false; });
  canvas.addEventListener('mousemove', e => { const r = canvas.getBoundingClientRect(); G.mouse.x = (e.clientX - r.left) / scale; G.mouse.y = (e.clientY - r.top) / scale; });
  canvas.addEventListener('mousedown', e => {
    sfx.init(); e.preventDefault();
    if (G.state === 'card') { beginChapter(); return; }
    if (G.state === 'falling') { G.fall.skip = true; return; }
    if (G.reading) { closeNote(); return; }
    if (G.gallery) { const i = galleryCell(); if (i >= 0) { setSkin(i); sfx.pickup(); toggleGallery(); } return; }
    if (G.state === 'menu' || G.state === 'ending') return;
    if (e.button === 0) { G.mouse.down = true; G.mouse.click = true; }
    if (e.button === 2) { G.mouse.rdown = true; tryGrab(); }
  });
  addEventListener('mouseup', e => { if (e.button === 0) G.mouse.down = false; if (e.button === 2) { G.mouse.rdown = false; G.grab = null; } });
  canvas.addEventListener('wheel', e => { if (G.state === 'play' && G.player.alive) cycleSlot(G.player, e.deltaY > 0 ? 1 : -1); e.preventDefault(); }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('blur', () => { G.keys = {}; G.mouse.down = false; G.mouse.rdown = false; G.grab = null; });
}
function setSkin(i) { G.skin = i; const pl = G.player; if (pl) { pl.genome = PRESETS[i]; pl.spr = getSprites(pl.genome); pl.name = pl.genome.name; } try { localStorage.setItem('pb_skin', i); } catch (e) { } }
function toggleGallery() {
  G.gallery = !G.gallery;
  $('overlay').style.display = G.gallery ? 'none' : (G.state === 'menu' ? 'flex' : 'none');
  if (G.gallery && G.state === 'play') { G.state = 'pause'; G.galPaused = true; } else if (!G.gallery && G.galPaused) { G.state = 'play'; G.galPaused = false; }
}
function beginGame() { G.state = 'play'; $('overlay').style.display = 'none'; G.t = 0; }
function tryGrab() {
  if (G.state !== 'play') return;
  const m = G.mouse, pl = G.player; let best = null, bd = 16;
  const consider = body => { if (body.pinned) return; for (const p of body.parts) { const d = Math.hypot(p.x - m.wx, p.y - m.wy); if (d < bd && Math.hypot(p.x - pl.cx, p.y - pl.cy) < 140 && rayClear(pl.cx, pl.cy - 24, p.x, p.y)) { bd = d; best = p; } } };
  for (const b of G.boxes) consider(b);
  for (const ch of G.chars) if (!ch.alive) consider(ch);
  G.grab = best;
  if (!best) for (const b of G.boxes) if (b.kind === 'bigkey') for (const p of b.parts) if (Math.hypot(p.x - m.wx, p.y - m.wy) < 22 && Math.hypot(p.x - pl.cx, p.y - pl.cy) < 160) G.grab = p;
}
function showMsg(t, sub) { const m = $('msg'); if (!t) { m.style.display = 'none'; return; } m.style.display = 'block'; m.innerHTML = '<b>' + t + '</b>' + (sub ? '<br><span>' + sub + '</span>' : ''); }

/* ---------------- interaction (E) ---------------- */
function findInteract() {
  const pl = G.player; if (!pl.alive) return null;
  let best = null, bd = 1e9;
  for (const sw of G.switches) { const d = Math.hypot(sw.x - pl.cx, sw.y - pl.cy); if (d < 16 && d < bd) { bd = d; best = { kind: 'switch', o: sw, x: sw.x, y: sw.y - 34, label: sw.breaker ? (G.fans.some(f => f.room === sw.room && f.on) ? '[E] FAN BREAKER' : 'BREAKER OFF') : '[E] FLIP SWITCH' }; } }
  for (const v of G.valves) { const d = Math.hypot(v.x - pl.cx, v.y - pl.cy); if (d < 16 && d < bd) { bd = d; best = { kind: 'valve', o: v, x: v.x, y: v.y - 30, label: v.turned ? 'VALVE OPEN' : '[E] TURN VALVE' }; } }
  for (const n of G.notes) { const d = Math.hypot(n.x - pl.cx, n.y - pl.cy); if (d < 14 && d < bd) { bd = d; best = { kind: 'note', o: n, x: n.x, y: n.y - 30, label: '[E] READ' }; } }
  for (const c of G.cages) if (!c.open && c.ch.alive) { const d = Math.abs(c.x - pl.cx) + Math.abs(c.y - pl.cy); if (d < 22 && d < bd) { bd = d; best = { kind: 'cage', o: c, x: c.x, y: c.y - 46, label: '[E] OPEN CAGE' }; } }
  for (const m of G.movers) if (m.state === 'idle' && pl.onMover === m) { bd = 0; best = { kind: 'mover', o: m, x: m.x + m.w / 2, y: m.y - 40, label: '[E] START THE LIFT' }; }
  for (const b of G.boxes) if (b.kind === 'gun' && b.ammo > 0) {
    const c = { x: (b.parts[0].x + b.parts[1].x) / 2, y: (b.parts[0].y + b.parts[1].y) / 2 }, d = Math.hypot(c.x - pl.cx, c.y - pl.cy + 4);
    if (d < 14 && d + 4 < bd && !pl.inv.slots.some(s => s && s.id === b.wid) && !pl.inv.slots.includes(null)) { bd = d + 4; best = { kind: 'gun', o: b, x: c.x, y: c.y - 14, label: '[E] SWAP FOR ' + WEAPONS[b.wid].name.toUpperCase() }; }
  }
  for (const door of G.doors) {
    const lx = door.tx * TS, rx = (door.tx + 2) * TS, fy = door.floor * TS;
    if (Math.abs(pl.cy - fy) > 10 || door.open) continue;
    let side = 0; if (pl.cx > lx - 18 && pl.cx <= lx) side = -1; else if (pl.cx >= rx && pl.cx < rx + 18) side = 1;
    if (!side) continue;
    const r = G.level.rooms[door.room], li = lockInfo(r);
    let label;
    if (side > 0 && door.noBack) { best = { kind: 'door', o: door, side, x: (door.tx + 1) * TS, y: door.ty0 * TS - 6, label: "IT WON'T OPEN FROM THIS SIDE", locked: true, dead: true }; bd = 0; continue; }
    if (side > 0) label = '[E] OPEN';
    else if (door.lock === 'key' && !door.unlocked && pl.keys > 0) label = '[E] USE KEYCARD';
    else if (!li.open) label = 'LOCKED';
    else label = door.final ? '[E] EXIT' : '[E] OPEN';
    best = { kind: 'door', o: door, side, x: (door.tx + 1) * TS, y: (door.ty0) * TS - 6, label, locked: side < 0 && !li.open && label === 'LOCKED' }; bd = 0;
  }
  return best;
}
function useInteract() {
  const it = G.interact; if (!it) return;
  const pl = G.player;
  if (it.kind === 'valve') { turnValve(it.o); return; }
  if (it.kind === 'note') { readNote(it.o); G.notesRead[it.o.id] = 1; return; }
  if (it.kind === 'cage') { openCage(it.o); return; }
  if (it.kind === 'mover') { startMover(it.o); return; }
  if (it.kind === 'switch' && it.o.breaker) { const f = G.fans.find(q => q.room === it.o.room && q.on); it.o.anim = 1; sfx.click(); if (f) stopFan(f, 'switch'); return; }
  if (it.kind === 'switch') {
    const sw = it.o, r = G.level.rooms[sw.room], c = r.circuit; if (!c || r.done) { sfx.click(); return; }
    c.state ^= sw.mask; sw.anim = 1; sfx.click(); sfx.beep(false);
    if (c.state === c.all) { r.done = true; sfx.win(); popText('CIRCUIT COMPLETE', pl); }
  } else if (it.kind === 'gun') {
    if (absorbGun(pl, it.o, true)) G.boxes.splice(G.boxes.indexOf(it.o), 1);
  } else if (it.kind === 'door') {
    const door = it.o, r = G.level.rooms[door.room];
    if (it.dead) { sfx.denied(); return; }
    if (it.side < 0 && door.lock === 'key' && !door.unlocked && pl.keys > 0) { pl.keys--; door.unlocked = true; r.done = true; sfx.beep(true); popText('KEYCARD ACCEPTED', pl); return; }
    if (it.side < 0 && !lockInfo(r).open) { sfx.denied(); door.deny = 0.5; popText(lockInfo(r).short, pl); return; }
    if (it.side < 0) { r.done = true; door.unlocked = true; }
    openDoor(door, it.side);
  }
}
/* ---------------- doors: open with E, walk through, they shut behind you ---------------- */
function setDoorTiles(d, v) { for (let k = 0; k < 2; k++) for (let y = d.ty0; y < d.floor; y++) setTile(d.tx + k, y, v); }
function openDoor(d, side) { if (d.open) return; d.open = true; d.side = side; d.passed = false; d.t = 0; sfx.door(); }
function doorwayClear(d) {
  const x0 = d.tx * TS - 1, x1 = (d.tx + 2) * TS + 1, y0 = d.ty0 * TS, y1 = d.floor * TS;
  for (const c of G.chars) {
    if (c.alive) { if (c.cx + c.w / 2 > x0 && c.cx - c.w / 2 < x1 && c.cy > y0 && c.cy - c.h < y1) return false; }
    else for (const p of c.parts) if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) return false;
  }
  for (const b of G.boxes) for (const p of b.parts) if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) return false;
  return true;
}
function updateDoors(dt) {
  const pl = G.player;
  for (const d of G.doors) {
    d.k = approach(d.k || 0, d.open ? 1 : 0, dt * (d.open ? 2.6 : 3.2));
    if (d.open && !d.passable && d.k > 0.7) { setDoorTiles(d, 0); d.passable = true; }
    if (d.deny > 0) d.deny -= dt; if (d.flash > 0) d.flash -= dt;
    if (!d.open) continue;
    d.t += dt;
    const lx = d.tx * TS, rx = (d.tx + 2) * TS;
    if (d.final && d.side < 0 && pl.alive && pl.cx > lx + 3 && G.state === 'play') { levelClear(); continue; }
    const beyond = d.side < 0 ? pl.cx > rx + 9 : pl.cx < lx - 9, behind = d.side < 0 ? pl.cx < lx - 70 : pl.cx > rx + 70;
    if (beyond && !d.passed) {
      d.passed = true; d.passT = 0;
      if (d.side < 0) { const ri = d.room + 1; if (ri > G.roomMax) G.roomMax = ri; roomBanner(ri); saveCheckpoint(ri); }
    }
    if (d.passed && !beyond) d.passed = false;
    if (d.passed) d.passT += dt;
    // wait for allies still on the near side
    const near = c => c.alive && c.ally && (d.side < 0 ? c.cx < rx + 4 : c.cx > lx - 4) && Math.abs(c.cx - (lx + 8)) < 420;
    const waiting = d.passed && G.chars.some(near) && d.passT < 4;
    if (((d.passed && d.passT > 0.25 && !waiting) || (behind && d.t > 1.5)) && d.passable && doorwayClear(d)) {
      if (d.passed) { let k = 0; for (const c of G.chars) if (near(c)) { c.cx = d.side < 0 ? rx + 6 + 10 * k : lx - 6 - 10 * k; c.cy = d.floor * TS; c.vx = c.vy = 0; k++; poseChar(c, 0.0001); for (const q of c.parts) { q.px = q.x; q.py = q.y; } } }
      d.open = false; d.passable = false; setDoorTiles(d, 3); sfx.door();
    }
  }
}
function roomBanner(i) {
  const r = G.level.rooms[i]; if (!r) return;
  const names = { kill: 'KILL ROOM', key: 'KEYCARD', power: 'POWER', weights: 'WEIGHTS', circuit: 'CIRCUIT', timed: 'SHOOTING GALLERY', blast: 'DEMOLITION', none: 'CLEAR', drain: 'FLOODED', fan: 'THE FAN', destroy: 'HARDWARE', bigkey: 'THE WARDEN', elevator: 'THE LIFT',
    hole: 'THE HOLE', landing: 'THE CISTERN', updraft: 'UPDRAFT', ropes: 'ROPES', stairs: 'THE LIGHT', cells: 'CELL BLOCK' };
  const nm = r.door.lock === 'none' || r.type === 'cells' ? names[r.type] : names[r.door.lock];
  G.banner = { t: 3, i, a: (G.mode === 'story' ? CHAPTERS[G.chapter].title + '  ·  ' : '') + 'ROOM ' + (i + 1) + ' / ' + G.level.rooms.length + ' — ' + (nm || '') };
}

/* ---------------- room locks ---------------- */
function lockInfo(r) {
  const door = r.door, pl = G.player;
  switch (door.lock) {
    case 'none': {
      const T = { hole: "THERE'S NO WAY BACK. JUMP INTO THE HOLE.", landing: 'SWIM FOR THE EDGE — W / SPACE TO SWIM UP', ropes: 'JUMP TO A ROPE · A/D SWING · W/S CLIMB · SPACE LET GO', stairs: 'CLIMB TOWARD THE LIGHT',
        updraft: G.fans.some(f => f.room === r.i && f.on) ? 'RIDE THE UPDRAFT TO THE DOOR' : 'POWER THE LIFT FAN — DRAG THE CELL INTO ITS SOCKET [RMB]' }[r.type];
      return { open: true, text: T || 'THE DOOR IS OPEN', short: '' };
    }
    case 'drain': { const w = G.waters.find(q => q.room === r.i), on = G.valves.filter(v => v.room === r.i && v.turned).length, n = G.valves.filter(v => v.room === r.i).length, open = !w || w.top >= door.floor * TS + 2;
      return { open: open || door.unlocked, text: open ? 'DRAINED — TAKE THE DOOR' : w.draining ? 'DRAINING...' : 'FLOODED — OPEN BOTH VALVES TO PUMP IT OUT [E]  (' + on + '/' + n + ')  · WATCH YOUR AIR', short: 'FLOODED' }; }
    case 'fan': { const f = G.fans.find(q => q.room === r.i); const open = !f || !f.on; return { open: open || door.unlocked, text: open ? 'FAN STOPPED — GO THROUGH' : 'THE FAN BLOCKS THE WAY — JAM IT WITH A CRATE [RMB] OR FIND ITS BREAKER', short: 'BLOCKED' }; }
    case 'destroy': { const left = G.turrets.filter(t => t.room === r.i && t.alive).length + G.trucks.filter(t => t.room === r.i && t.alive).length; return { open: left === 0 || door.unlocked, text: left ? 'TAKE OUT THE TURRETS AND TRUCKS  (' + left + ' left)  — grenades and barrels help' : 'HARDWARE DOWN — DOOR UNLOCKED', short: left + ' TARGETS LEFT' }; }
    case 'bigkey': { const s = G.sockets.find(q => q.room === r.i && q.big); const open = !!(s && s.filled); return { open, text: open ? 'THE GIANT DOOR IS OPEN' : G.bossDead ? 'DRAG THE HEAVY KEYCARD INTO THE DOOR SLOT [hold RMB]' : 'KILL THE WARDEN', short: 'NEEDS THE HEAVY KEYCARD' }; }
    case 'elevator': { const m = G.movers.find(q => q.room === r.i); const done = m && m.state === 'done'; return { open: !!done, text: !m ? '' : m.state === 'idle' ? 'STEP ONTO THE LIFT AND PRESS [E]' : m.state === 'moving' ? 'HOLD THE PLATFORM — ' + Math.round(m.t * 100) + '%' : 'DOWN. TAKE THE DOOR.', short: 'RIDE THE LIFT' }; }
    case 'kill': { const left = G.chars.filter(c => c.alive && c.ai && c.ai.room === r.i).length; return { open: left === 0 || door.unlocked, text: left ? 'KILL EVERYONE IN THE ROOM  (' + left + ' left)' : 'ROOM CLEAR — TAKE THE DOOR [E]', short: left + ' HOSTILES LEFT' }; }
    case 'key': return { open: door.unlocked, text: door.unlocked ? 'DOOR UNLOCKED' : pl.keys > 0 ? 'YOU HAVE THE KEYCARD — USE IT ON THE DOOR [E]' : r.keyOnLedge ? 'THE KEYCARD IS UP HIGH SOMEWHERE — CLIMB' : 'THE OFFICER ★ CARRIES THE KEYCARD — TAKE IT', short: 'NEEDS A KEYCARD' };
    case 'power': { const s = G.sockets.find(q => q.room === r.i); return { open: !!(s && s.filled), text: s && s.filled ? 'POWER RESTORED' : 'DRAG THE POWER CELL INTO THE SOCKET BY THE DOOR  [hold RMB]', short: 'NO POWER' }; }
    case 'weights': { const ps = G.plates.filter(p => p.room === r.i), on = ps.filter(p => p.pressed).length; return { open: on === ps.length || door.unlocked, text: 'HOLD BOTH PLATES DOWN AT ONCE — crates, barrels, bodies  (' + on + '/' + ps.length + ')  [RMB drags]', short: on + '/' + ps.length + ' PLATES' }; }
    case 'circuit': { const c = r.circuit; const lit = c ? popcount(c.state) : 0; return { open: r.done, text: r.done ? 'CIRCUIT COMPLETE' : 'LIGHT ALL ' + c.N + ' LAMPS — each switch flips the lamps shown on it [E]  (' + lit + '/' + c.N + ')', short: lit + '/' + c.N + ' LAMPS' }; }
    case 'timed': { const tm = r.timed, left = G.targets.filter(t => t.room === r.i && !t.hit).length; return { open: tm.done, text: tm.done ? 'TARGETS DOWN' : tm.t > 0 ? 'HIT THEM ALL! ' + tm.t.toFixed(1) + 's  (' + left + ' left)' : 'SHOOT ALL ' + tm.count + ' TARGETS — the first hit starts a ' + tm.window.toFixed(1) + 's timer', short: 'TARGETS UP' }; }
    case 'blast': { const left = r.bricks.filter(q => q[1] >= r.doorFloor - DOOR_ROWS && tileAt(q[0], q[1]) === 2).length; return { open: left === 0 || door.unlocked, text: left ? 'BLOW THE BARRICADE OFF THE DOOR — barrels or grenades [G]' : 'BARRICADE GONE', short: 'BARRICADED' }; }
  }
  return { open: true, text: '', short: '' };
}
function popcount(v) { let c = 0; while (v) { c += v & 1; v >>= 1; } return c; }
function hitTarget(T) {
  const r = G.level.rooms[T.room], tm = r && r.timed; if (!tm || tm.done) return;
  T.hit = true; sfx.beep(true);
  for (let i = 0; i < 8; i++) G.fx.push({ t: 'spark', x: T.x, y: T.y, vx: rnd(-90, 90), vy: rnd(-90, 90), life: 0.3, c: '#7dffb0' });
  if (tm.t < 0) tm.t = tm.window;
  if (G.targets.every(t => t.room !== T.room || t.hit)) { tm.done = true; r.done = true; tm.t = -1; sfx.win(); popText('ALL TARGETS DOWN', G.player); }
}

function updateRooms(dt) {
  const L = G.level, pl = G.player;
  // plates (live weight, not latched)
  for (const p of G.plates) {
    let w = 0;
    for (const b of G.boxes) { if (b.kind === 'gun' || b.bx0 === undefined) continue; const c = boxCenter(b); if (c.x > p.x0 - 3 && c.x < p.x1 + 3 && b.by1 >= p.y - 3 && b.by1 <= p.y + 4) w += 2; }
    for (const ch of G.chars) {
      if (ch.alive) { if (ch.cx > p.x0 - 2 && ch.cx < p.x1 + 2 && Math.abs(ch.cy - p.y) < 3 && ch.onGround) w += 2; }
      else { const q = ch.p.pelv; if (q.x > p.x0 - 2 && q.x < p.x1 + 2 && q.y > p.y - 10 && q.y < p.y + 2) w += 2; }
    }
    const was = p.pressed; p.pressed = w >= 2; if (p.pressed !== was) sfx.click();
  }
  // timed targets
  for (const r of L.rooms) if (r.timed && !r.timed.done && r.timed.t > 0) {
    const before = Math.ceil(r.timed.t); r.timed.t -= dt; if (Math.ceil(r.timed.t) !== before) sfx.beep(false);
    if (r.timed.t <= 0) { r.timed.t = -1; for (const t of G.targets) if (t.room === r.i) t.hit = false; sfx.denied(); if (roomIndexAt(pl.cx) === r.i) popText('TOO SLOW — TARGETS RESET', pl); }
  }
  // sockets
  for (const s of G.sockets) if (!s.filled) for (const b of G.boxes) if (b.kind === (s.big ? 'bigkey' : 'cell')) {
    const c = boxCenter(b); if (Math.hypot(c.x - s.x, c.y - (s.y - 6)) < (s.big ? 18 : 11)) {
      s.filled = true; b.pinned = true; if (G.grab && G.grab.body === b) G.grab = null;
      const ox = s.x - 1 - c.x, oy = s.y - 6 - c.y; for (const p of b.parts) { p.x += ox; p.y += oy; p.px = p.x; p.py = p.y; p.inv = 0; }
      bodyBounds(b, 3); sfx.win(); G.level.rooms[s.room].done = true; popText(s.big ? 'THE DOOR GROANS OPEN' : 'POWER ON', pl);
      if (s.fan) { const f = G.fans.find(q => q.room === s.room && q.kind === 'lift'); if (f) f.on = true; }
    }
  }
  // latch doors that opened by themselves
  for (const r of L.rooms) { const li = lockInfo(r); if (li.open && !r.door.wasOpen) { r.door.wasOpen = true; if (r.door.lock !== 'none' && roomIndexAt(pl.cx) === r.i && r.door.lock !== 'weights') { sfx.open(); r.door.flash = 1; } } if (!li.open) r.door.wasOpen = false; if (li.open && ['kill', 'blast', 'drain', 'fan', 'destroy', 'bigkey', 'elevator'].includes(r.door.lock)) r.door.unlocked = true; }
  // dispensers (never softlock: puzzle props come back)
  for (const d of G.dispensers) {
    const r = L.rooms[d.room]; if (lockInfo(r).open || r.done) continue;
    const have = G.boxes.filter(b => b.kind === d.kind && roomIndexAt(boxCenter(b).x) === d.room).length;
    if (have < d.need) { d.cd -= dt; if (d.cd <= 0) { d.cd = 3.5; G.boxes.push(makeBox(d.x, d.y, d.kind === 'crate' ? 12 : 10, d.kind === 'crate' ? 12 : 14, d.kind)); sfx.click(); d.flash = 0.6; } }
    else d.cd = 2.5;
    if (d.flash > 0) d.flash -= dt;
  }
  // pickups
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const k = G.pickups[i]; if (k.pop > 0) { k.pop -= dt; continue; }
    if (!pl.alive || Math.abs(k.x - pl.cx) > 9 || Math.abs(k.y - pl.cy + 6) > 14) continue;
    if (k.kind === 'med') { if (pl.hp >= CFG.player.hp && pl.bleed <= 0 && pl.wounds.leg + pl.wounds.arm <= 0) continue; pl.hp = Math.min(CFG.player.hp, pl.hp + 40); pl.bleed = 0; pl.wounds.leg *= 0.3; pl.wounds.arm *= 0.3; popText('+40 HEALTH', pl); }
    else if (k.kind === 'nade') { pl.nades++; popText('+1 GRENADE', pl); }
    else if (k.kind === 'key') { pl.keys++; popText('KEYCARD', pl); sfx.beep(true); }
    else if (k.kind === 'ammo') { for (const s of pl.inv.slots) if (s) { const W = WEAPONS[s.id]; s.res = Math.min(W.maxRes, s.res + Math.ceil(W.mag * (s === pl.wep ? 1 : 0.5))); } popText('+AMMO', pl); }
    sfx.pickup(); G.pickups.splice(i, 1);
  }
  // walk over guns: take ammo / fill an empty slot
  for (let i = G.boxes.length - 1; i >= 0; i--) {
    const b = G.boxes[i]; if (b.kind !== 'gun') continue; b.age += dt;
    if (b.age < 0.5 || !pl.alive || b.ammo <= 0) continue;
    const c = { x: (b.parts[0].x + b.parts[1].x) / 2, y: (b.parts[0].y + b.parts[1].y) / 2 };
    if (Math.abs(c.x - pl.cx) < 9 && c.y > pl.cy - 20 && c.y < pl.cy + 3) { if (absorbGun(pl, b, false)) G.boxes.splice(i, 1); }
  }
  updateDoors(dt);
  for (const s of G.switches) if (s.anim > 0) s.anim -= dt * 4;
}

/* ---------------- player ---------------- */
function startReload(pl) {
  const w = pl.wep, W = WEAPONS[w.id];
  if (pl.reloadT > 0 || w.mag >= W.mag || w.res <= 0) return;
  pl.reloadT = W.reload * (1 + Math.min(0.6, pl.wounds.arm * 0.015)); sfx.reload();
}
function playerControl(pl, dt) {
  const k = G.keys; pl.moveDir = ((k.d || k.ArrowRight) ? 1 : 0) - ((k.a || k.ArrowLeft) ? 1 : 0);
  G.jumpBuf -= dt; pl.wantJump = G.jumpBuf > 0 && !pl.rope;
  const down = !!(k.s || k.ArrowDown || k.Control);
  pl.wantCrouch = down && !pl.swim; pl.swimDown = down; pl.swimUp = !!(k.w || k[' '] || k.ArrowUp); pl.jumpHeld = pl.swimUp;
  pl.aim = Math.atan2(G.mouse.wy - pl.piv.y, G.mouse.wx - pl.piv.x);
  pl.fireCd -= dt;
  const w = pl.wep, W = WEAPONS[w.id];
  if (pl.reloadT > 0) {
    pl.reloadT -= dt;
    if (pl.reloadT <= 0) {
      if (W.shellReload) { if (w.res > 0 && w.mag < W.mag) { w.mag++; w.res--; sfx.click(); } if (w.res > 0 && w.mag < W.mag) pl.reloadT = W.reload; }
      else { const n = Math.min(W.mag - w.mag, w.res); w.mag += n; w.res -= n; sfx.click(); }
    }
  }
  const wantFire = (W.auto ? G.mouse.down : G.mouse.click) && !pl.rope;
  if (wantFire && pl.fireCd <= 0 && pl.stun <= 0) {
    if (pl.reloadT > 0 && W.shellReload && w.mag > 0) pl.reloadT = 0;
    if (pl.reloadT <= 0) {
      if (w.mag > 0) {
        w.mag--; pl.fireCd = W.delay;
        const spread = W.spread + Math.min(0.05, pl.fireHeat || 0) + Math.min(0.08, pl.wounds.arm * 0.0018) + (pl.onGround ? 0 : 0.03);
        fireGun(pl, W, spread, W.dmg, '#fff3b0');
        pl.fireHeat = Math.min(0.06, (pl.fireHeat || 0) + (W.auto ? 0.006 : 0.012));
        if (w.mag === 0 && w.res > 0) startReload(pl);
      } else if (w.res > 0) startReload(pl);
      else { sfx.empty(); pl.fireCd = 0.25; if (!G.hintT || G.hintT <= 0) { popText('EMPTY — KICK [F] OR FIND A GUN', pl); G.hintT = 2.5; } }
    }
  }
  G.mouse.click = false;
  if (G.hintT > 0) G.hintT -= dt;
  pl.fireHeat = Math.max(0, (pl.fireHeat || 0) - dt * 0.05);
  // bleeding
  if (pl.bleed > 0) { pl.bleed -= dt; pl.hp -= 1.4 * dt; G.stats.dmg += 1.4 * dt; if (Math.random() < 0.25) G.fx.push({ t: 'blood', x: pl.p.pelv.x + rnd(-2, 2), y: pl.p.pelv.y - rnd(0, 8), vx: rnd(-10, 10), vy: 0, life: 1, c: pick(CFG.blood), s: 1 }); if (pl.hp <= 0) killChar(pl, 0, -60); }
}

/* ---------------- physics ---------------- */
function activeBodies() {
  const px = G.player.cx, out = [];
  for (const ch of G.chars) if (Math.abs((ch.alive ? ch.cx : ch.p.pelv.x) - px) < 700) out.push(ch);
  for (const b of G.boxes) if (!b.pinned && Math.abs(b.parts[0].x - px) < 700) out.push(b);
  for (const b of G.ropes) if (Math.abs(b.parts[0].x - px) < 700) out.push(b);
  return out;
}
function physicsStep(dt) {
  const act = activeBodies(), h = dt / CFG.substeps;
  for (let s = 0; s < CFG.substeps; s++) {
    for (const b of act) { integrate(b.parts, h); if (G.waters.length && b.kind !== 'rope' && !(b.kind === 'char' && b.alive)) waterPhysics(b, h); }
    for (let it = 0; it < CFG.iterations; it++) { for (const b of act) solveCons(b.cons); for (const b of act) if (b.kind !== 'rope') collideTiles(b.parts); }
    if (G.movers.length) for (const b of act) if (b.kind !== 'rope') moverSupport(b.parts);
    for (const b of act) if (b.kind === 'char' && b.alive) for (let i = 0; i < 4; i++) { const t = b.p['t' + (i + 1)], r = b.tailRest[i]; t.x += (r.x - t.x) * 0.09; t.y += (r.y - t.y) * 0.09; }
    collideBodyPairs(act);
  }
  for (const ch of G.chars) { bodyBounds(ch, 6); ch.bb = { x0: ch.bx0, y0: ch.by0, x1: ch.bx1, y1: ch.by1 }; }
  for (const b of G.boxes) bodyBounds(b, 3);
}

/* ---------------- level end + rank ---------------- */
function levelClear() {
  G.state = 'clear'; sfx.win();
  const s = G.stats, L = G.level, par = L.rooms.length * 38;
  const timeS = clamp(1 - (s.time - par) / (par * 1.5), 0, 1) * 30, killS = (G.totalEnemies ? s.kills / G.totalEnemies : 1) * 30;
  const dmgS = clamp(1 - s.dmg / 160, 0, 1) * 25, acc = s.shots ? s.hits / s.shots : 0, accS = Math.min(1, acc / 0.6) * 15;
  const total = timeS + killS + dmgS + accS, grade = total >= 88 ? 'S' : total >= 72 ? 'A' : total >= 55 ? 'B' : total >= 38 ? 'C' : 'D';
  const mm = Math.floor(s.time / 60), ss = ('0' + Math.floor(s.time % 60)).slice(-2);
  $('rank').innerHTML = '<div class="rk-title">' + (G.mode === 'story' ? CHAPTERS[G.chapter].title + ' — DONE' : 'LEVEL ' + G.n + ' CLEAR') + '</div><div class="rk-grade g' + grade + '">' + grade + '</div><table>' +
    '<tr><td>TIME</td><td>' + mm + ':' + ss + '</td><td class=pt>' + Math.round(timeS) + '</td></tr>' +
    '<tr><td>KILLS</td><td>' + s.kills + ' / ' + G.totalEnemies + '</td><td class=pt>' + Math.round(killS) + '</td></tr>' +
    '<tr><td>DAMAGE TAKEN</td><td>' + Math.round(s.dmg) + '</td><td class=pt>' + Math.round(dmgS) + '</td></tr>' +
    '<tr><td>ACCURACY</td><td>' + Math.round(acc * 100) + '%</td><td class=pt>' + Math.round(accS) + '</td></tr>' +
    '</table>' + (G.stats.freed ? '<div style="color:#9ad0ff">SUBJECTS FREED: ' + G.stats.freed + '</div>' : '') + '<div class="rk-next">ENTER — ' + (G.mode === 'story' ? (G.chapter + 1 < CHAPTERS.length ? 'CHAPTER ' + (G.chapter + 2) + ': ' + CHAPTERS[G.chapter + 1].title : 'THE END') : 'next level') + '</div>';
  $('rank').style.display = 'flex';
}

/* ---------------- main update ---------------- */
function update(dt) {
  if (G.state === 'falling') { updateFall(dt); return; }
  if (G.state === 'menu' || G.state === 'pause' || G.state === 'card' || G.state === 'ending' || G.help || G.gallery || G.reading) return;
  G.t += dt; G.hurtFlash = Math.max(0, G.hurtFlash - dt * 1.6); G.cam.shake = Math.max(0, G.cam.shake - dt * 25);
  const pl = G.player, m = G.mouse;
  if (G.state === 'play') G.stats.time += dt;
  m.wx = G.cam.x + m.x; m.wy = G.cam.y + m.y;
  if (G.state === 'play' && pl.alive) playerControl(pl, dt);
  else { pl.moveDir = 0; pl.wantJump = false; G.mouse.click = false; }
  if (G.noise > 0) { const ri = roomIndexAt(pl.cx); for (const c of G.chars) if (c.alive && c.ai && c.ai.room === ri && Math.abs(c.cx - pl.cx) < 260) { c.ai.alert = Math.max(c.ai.alert, 1.5); if (!c.ai.lastSeen) c.ai.lastSeen = { x: pl.cx, y: pl.cy }; } G.noise = 0; }
  updateMovers(dt); updateRopesPre(dt);
  for (const ch of G.chars) {
    if (!ch.alive) {
      ch.deadT += dt;
      if (ch.twitch > 0) { ch.twitch -= dt; if (Math.random() < dt * 6) { const p = pick(ch.parts); kick(p, rnd(-50, 50), rnd(-70, -10)); } }
      continue;
    }
    if (ch.stun > 0) ch.stun -= dt; if (ch.kickT > 0) ch.kickT -= dt; if (ch.kickCd > 0) ch.kickCd -= dt;
    if (ch.ai && (ch.team === 'enemy' || ch.team === 'monster')) aiUpdate(ch, dt);
    else if (ch.ally) allyUpdate(ch, dt);
    else if (ch.team === 'captive') { ch.moveDir = 0; ch.wantJump = false; }
    if (!(ch.isPlayer && ch.rope)) moveChar(ch, dt);
    if (ch.hurtT > 0) ch.hurtT -= dt;
    poseChar(ch, dt);
  }
  if (!pl.alive && G.state === 'dead' && !G.deadMsg) { G.deadMsg = true; showMsg('YOU DIED', 'ENTER — back to the last door'); }
  if (G.grab) { const p = G.grab, heavy = p.body && p.body.kind === 'bigkey' ? 0.08 : 0.35; if (!G.mouse.rdown) G.grab = null; else { const dx = (m.wx - p.x) * heavy, dy = (m.wy - p.y) * heavy; p.x += dx; p.y += dy; p.px = p.x - dx / CFG.substeps; p.py = p.y - dy / CFG.substeps; } }
  physicsStep(dt);
  updateRopesPost(); updateWater(dt); updateFans(dt); updateTurrets(dt); updateGlove(dt); storyTriggers(dt);
  for (let i = G.boxes.length - 1; i >= 0; i--) { const b = G.boxes[i]; if (b.kind === 'barrel' && b.fuse >= 0) { b.fuse -= dt; if (b.fuse <= 0) { const c = boxCenter(b); G.boxes.splice(i, 1); if (G.grab && G.grab.body === b) G.grab = null; explode(c.x, c.y, 46, 130); } } }
  for (const ch of G.chars) for (let i = ch.bleeders.length - 1; i >= 0; i--) { const bl = ch.bleeders[i]; bl.t -= dt; if (Math.random() < 0.5) G.fx.push({ t: 'blood', x: bl.p.x, y: bl.p.y, vx: rnd(-25, 25), vy: rnd(-40, 0), life: 1, c: pick(CFG.blood), s: 1 }); if (bl.t <= 0) ch.bleeders.splice(i, 1); }
  const dead = G.chars.filter(c => !c.alive && !c.isPlayer && !c.boss);
  if (dead.length > CFG.maxCorpses) { const o = dead[0]; G.chars.splice(G.chars.indexOf(o), 1); }
  updateFx(dt); updateNades(dt); updateRooms(dt);
  G.interact = G.state === 'play' ? findInteract() : null;
  // door transition
  if (G.whiteIn > 0) G.whiteIn -= dt;
  if (G.banner) { G.banner.t -= dt; if (G.banner.t <= 0) G.banner = null; }
  // camera
  const tx = pl.cx + (m.wx - pl.cx) * 0.25 - VW / 2, ty = pl.cy - 20 + (m.wy - pl.cy) * 0.25 - VH / 2;
  G.cam.x = lerp(G.cam.x, tx, 0.12); G.cam.y = lerp(G.cam.y, ty, 0.12);
  G.cam.x = clamp(G.cam.x, 0, TW * TS - VW); G.cam.y = clamp(G.cam.y, 0, TH * TS - VH);
  m.wx = G.cam.x + m.x; m.wy = G.cam.y + m.y;
}

/* ---------------- boot ---------------- */
function resize() {
  const dpr = window.devicePixelRatio || 1, w = innerWidth, h = innerHeight;
  let s = Math.min(w * dpr / VW, h * dpr / VH); s = s >= 2 ? Math.floor(s) : s; scale = s / dpr;
  canvas.style.width = VW * scale + 'px'; canvas.style.height = VH * scale + 'px';
  const st = $('stage'); st.style.width = VW * scale + 'px'; st.style.height = VH * scale + 'px'; st.style.fontSize = Math.max(8, scale * 3.6) + 'px';
}
let last = 0, acc = 0;
function frame(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts; acc += dt;
  while (acc >= 1 / 60) { update(1 / 60); acc -= 1 / 60; }
  if (G.level) render(ctx);
  requestAnimationFrame(frame);
}
window.addEventListener('load', () => {
  canvas = $('c'); ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = false;
  resize(); addEventListener('resize', resize); bindInput();
  $('title').textContent = CFG.title;
  $('overlay').addEventListener('mousedown', e => {
    sfx.init(); const id = e.target.id;
    if (id === 'galbtn') { toggleGallery(); return; }
    if (id === 'm-story') newStory(); else if (id === 'm-cont') continueStory(); else if (id === 'm-endless') startEndless();
  });
  $('card').addEventListener('mousedown', () => { sfx.init(); if (G.state === 'card') beginChapter(); });
  $('note').addEventListener('mousedown', () => closeNote());
  $('falltext').addEventListener('mousedown', () => { if (G.fall) G.fall.skip = true; });
  const sv = storyLoad(); if (sv && CHAPTERS[sv.ch]) { $('m-cont').style.display = 'block'; $('m-cont').textContent = 'CONTINUE STORY — CHAPTER ' + (sv.ch + 1) + ': ' + CHAPTERS[sv.ch].title; }
  $('help').addEventListener('mousedown', () => { G.help = false; $('help').style.display = 'none'; });
  const q = new URLSearchParams(location.search);
  const seed = (q.get('seed') | 0) || (Math.floor(Math.random() * 99999) + 1), lv = Math.max(1, q.get('level') | 0);
  try { const sk = +localStorage.getItem('pb_skin'); if (sk >= 0 && sk < PRESETS.length) G.skin = sk; } catch (e) { }
  if (q.get('story')) { G.mode = 'story'; G.chapter = clamp((q.get('story') | 0) - 1, 0, CHAPTERS.length - 1); G.storySeed = seed; G.storyTotals = { kills: 0, time: 0, freed: 0, notes: 0, deaths: 0 }; startLevel(G.chapter + 1, seed, false, chapterPlan(G.chapter)); G.state = 'menu'; }
  else { startLevel(lv, seed); G.state = 'menu'; }
  requestAnimationFrame(frame);
});
