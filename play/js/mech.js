'use strict';
/* ==========================================================================
   PELTBREAKER — mech.js
   Story-mode machinery (also used in endless):
     water + breath + drain valves · hanging ropes · blade / updraft fans
     turrets · military trucks (solid, destructible) · diagonal elevator
     cages, captives and allies · the Warden (boss) + heavy keycard
     lore notes · the hole (chapter 1 exit) and the light (the ending)
   ========================================================================== */

/* ---------------- setup ---------------- */
function setupMech(L) {
  G.waters = L.waters.map(w => Object.assign({}, w, { draining: false }));
  G.valves = L.valves.map(v => Object.assign({}, v, { anim: 0 }));
  G.fans = L.fans.map(f => Object.assign({ ang: 0, spin: 1 }, f, { tiles: f.tiles ? f.tiles.map(t => t.slice()) : null }));
  for (const f of G.fans) { if (f.kind === 'lift') f.spin = 0; }
  G.trucks = L.trucks.map(t => ({ room: t.room, x0: t.x0, y0: t.y - t.h, x1: t.x0 + t.w, y1: t.y, hp: 520, alive: true, face: t.face, smoke: 0 }));
  G.walls = L.walls.map(w => Object.assign({}, w));
  G.solids = G.trucks.concat(G.walls);
  G.glove = L.glove ? Object.assign({ state: 'idle', t: 0, ext: 0, rise: 0, cd: 0 }, L.glove) : null;
  G.decor = L.decor || [];
  G.turrets = L.turrets.map(t => ({ room: t.room, x: t.x, y: t.y, py: t.y - 9, hp: 130, alive: true, aim: Math.PI, cd: 1, burst: 0, mount: t.mount, team: 'enemy', cx: t.x, cy: t.y }));
  G.movers = L.movers.map(m => Object.assign({}, m));
  G.notes = L.notes.map(n => Object.assign({ read: false }, n));
  G.cages = [];
  for (const c of L.cages) {
    const ch = makeChar(c.x, c.y, c.genome, { team: 'captive', hp: 90, gun: false });
    ch.kneel = true; ch.speed = 84; ch.jumpV = 300; ch.aim = Math.PI; ch.face = -1;
    const cage = Object.assign({ open: false, ch, anim: 0 }, c); ch.cage = cage; G.chars.push(ch); G.cages.push(cage);
  }
  G.ropes = L.ropes.map(rp => {
    const b = { kind: 'rope', parts: [], cons: [], noCollide: true, room: rp.room, phase: rp.phase, seg: rp.seg };
    for (let i = 0; i < rp.n; i++) { const p = P(rp.x, rp.y + i * rp.seg, 1.5, i === 0 ? 0 : 1); p.body = b; p.damp = 0.9994; p.g = 1; b.parts.push(p); }
    for (let i = 1; i < rp.n; i++) b.cons.push(link(b.parts[i - 1], b.parts[i], rp.seg));
    const sw = Math.sin(rp.phase) * 130; for (let i = 1; i < rp.n; i++) kick(b.parts[i], sw * i / rp.n, 0);
    return b;
  });
  G.boss = null;
  if (L.boss) spawnBoss(L.boss);
  G.light = L.light; G.hole = L.hole; G.ending = null;
}

/* ---------------- water ---------------- */
function waterAt(x, y) { if (!G.waters) return null; for (const w of G.waters) if (x >= w.x0 && x < w.x1 && y > w.top) return w; return null; }
function waterDepth(ch) {
  if (!G.waters || !G.waters.length) return 0;
  for (const w of G.waters) if (ch.cx >= w.x0 && ch.cx < w.x1 && ch.cy > w.top) return Math.min(ch.h * 1.2, ch.cy - w.top);
  return 0;
}
const BUOY = { crate: -1.75, barrel: -1.55, cell: -0.55, gun: -0.45, bigkey: -0.35, char: -1.08 };
function waterPhysics(b, h) {
  if (!G.waters.length) return;
  const k = BUOY[b.kind] !== undefined ? BUOY[b.kind] : -1, g = CFG.gravity * h * h;
  for (const p of b.parts) {
    if (p.inv === 0 || !waterAt(p.x, p.y)) continue;
    const vx = p.x - p.px, vy = p.y - p.py; p.px = p.x - vx * 0.93; p.py = p.y - vy * 0.93;
    p.y += g * k * (p.tail ? 0.6 : 1);
  }
}
function updateWater(dt) {
  const pl = G.player;
  for (const w of G.waters) {
    if (w.draining && w.top < w.drainTo) { w.top = Math.min(w.drainTo, w.top + 13 * dt); if (Math.random() < 0.3) sfx.drain && sfx.drain(); }
  }
  // breath
  if (pl.alive) {
    const head = waterAt(pl.cx, pl.cy - pl.h + 5);
    if (head) {
      pl.air = Math.max(0, pl.air - dt / 13);
      if (Math.random() < 0.08) G.fx.push({ t: 'bubble', x: pl.p.head.x + rnd(-2, 2), y: pl.p.head.y, vy: -30, life: 2 });
      if (pl.air <= 0) { pl.drownT = (pl.drownT || 0) + dt; if (pl.drownT > 0.5) { pl.drownT = 0; hurtPlayerRaw(9); } }
    } else pl.air = Math.min(1, pl.air + dt / 1.6);
  }
  for (const v of G.valves) if (v.anim > 0) v.anim -= dt;
}
function turnValve(v) {
  if (v.turned) return; v.turned = true; v.anim = 1; sfx.click(); sfx.beep(true);
  const all = G.valves.filter(q => q.room === v.room);
  if (all.every(q => q.turned)) { const w = G.waters.find(q => q.room === v.room); if (w) w.draining = true; popText('PUMPS ON — DRAINING', G.player); sfx.door(); }
  else popText('VALVE OPEN (' + all.filter(q => q.turned).length + '/' + all.length + ')', G.player);
}

/* ---------------- ropes ---------------- */
function updateRopesPre(dt) {
  const pl = G.player;
  for (const r of G.ropes) {
    const top = r.parts[0], bot = r.parts[r.parts.length - 1];
    if (r === (pl.rope && pl.rope.r)) continue;
    const ang = Math.atan2(bot.x - top.x, bot.y - top.y), vx = bot.x - bot.px;
    if (Math.abs(ang) < 0.62) kick(bot, Math.sign(vx || Math.sin(r.phase)) * 34 * dt * 60 / 60, 0);
  }
  if (!pl.alive) { if (pl.rope) releaseRope(false); return; }
  if (pl.ropeCd > 0) pl.ropeCd -= dt;
  if (pl.rope) {
    const { r, i } = pl.rope, p = r.parts[i];
    const dir = ((G.keys.d || G.keys.ArrowRight) ? 1 : 0) - ((G.keys.a || G.keys.ArrowLeft) ? 1 : 0);
    if (dir) kick(p, dir * 260 * dt, 0);
    pl.ropeClimb = (pl.ropeClimb || 0) - dt;
    if (pl.ropeClimb <= 0 && pl.rope.slide && i < r.parts.length - 2) { p.inv = 1; pl.rope.i++; r.parts[pl.rope.i].inv = 1 / 6; pl.ropeClimb = 0.07; return; }
    if (pl.ropeClimb <= 0) { pl.rope.slide = false;
      if ((G.keys.w || G.keys.ArrowUp) && i > 2) { p.inv = 1; pl.rope.i--; r.parts[pl.rope.i].inv = 1 / 6; pl.ropeClimb = 0.16; }
      if ((G.keys.s || G.keys.ArrowDown) && i < r.parts.length - 1) { p.inv = 1; pl.rope.i++; r.parts[pl.rope.i].inv = 1 / 6; pl.ropeClimb = 0.16; }
    }
    return;
  }
  if (pl.onGround) return;
  const hx = pl.cx, hy = pl.cy - 27;
  for (const r of G.ropes) for (let i = 2; i < r.parts.length; i++) {
    if (r === pl.ropeLast && pl.ropeCd > 0) break;
    const p = r.parts[i];
    if (Math.abs(p.x - hx) < 10 && Math.abs(p.y - hy) < 12) { grabRope(r, i); return; }
  }
}
function grabRope(r, i) {
  const pl = G.player, p = r.parts[i];
  kick(p, pl.vx * 0.8, Math.max(0, pl.vy) * 0.3);
  p.inv = 1 / 6; pl.rope = { r, i, slide: i < r.parts.length - 3 }; pl.vy = 0; sfx.click(); pl.fireCd = Math.max(pl.fireCd, 0.2);
}
function releaseRope(boost) {
  const pl = G.player, { r, i } = pl.rope, p = r.parts[i];
  const vx = (p.x - p.px) / SUBDT, vy = (p.y - p.py) / SUBDT;
  p.inv = 1; pl.rope = null; pl.ropeCd = 0.4; pl.ropeLast = r;
  if (boost) { pl.vx = clamp(vx * 1.05, -260, 260) + pl.moveDir * 50; pl.vy = Math.min(vy, 0) - 210; }
  else { pl.vx = vx * 0.6; pl.vy = 0; }
  pl.onGround = false; sfx.kick();
}
function updateRopesPost() {
  const pl = G.player; if (!pl.rope) return;
  const p = pl.rope.r.parts[pl.rope.i];
  pl.cx = p.x; pl.cy = p.y + 31; pl.vx = (p.x - p.px) / SUBDT; pl.vy = 0; pl.onGround = false;
  if (charOnSpikes(pl)) killChar(pl, 0, -100);
}

/* ---------------- fans ---------------- */
function stopFan(f, why) {
  if (!f.on) return; f.on = false; if (f.tiles) for (const t of f.tiles) setTile(t[0], t[1], 0);
  G.level.rooms[f.room].done = true; sfx.thud(); sfx.win(); G.cam.shake = Math.max(G.cam.shake, 4);
  popText(why === 'jam' ? 'FAN JAMMED' : 'FAN OFF', G.player);
  for (let i = 0; i < 24; i++) G.fx.push({ t: 'spark', x: f.x + rnd(-6, 6), y: f.y + rnd(-14, 14), vx: rnd(-140, 140), vy: rnd(-160, 40), life: rnd(0.2, 0.6), c: pick(['#ffd34a', '#fff2b0', '#ff8a2a']) });
}
function updateFans(dt) {
  for (const f of G.fans) {
    f.spin = approach(f.spin, f.on ? 1 : 0, dt * (f.on ? 0.8 : 0.5));
    f.ang += f.spin * dt * 22;
    if (f.kind === 'blade' && f.on) {
      const killX = 15, near = 72;
      for (const ch of G.chars) {
        const cx = ch.alive ? ch.cx : ch.p.pelv.x, cy = ch.alive ? ch.cy - 14 : ch.p.pelv.y;
        if (Math.abs(cy - f.y) > f.r + 6) continue;
        const dx = cx - f.x;
        if (Math.abs(dx) < killX) { if (ch.alive) killChar(ch, -260, -120); if (!ch.gibbed) { gibChar(ch); sfx.boom(); } continue; }
        if (ch.alive && Math.abs(dx) < near) { ch.vx += Math.sign(dx) * 420 * dt * (1 - Math.abs(dx) / near); }
      }
      for (const b of G.boxes) {
        if (b.kind === 'gun' || b.pinned) continue;
        const c = b.kind === 'gun' ? b.parts[0] : boxCenter(b), dx = c.x - f.x;
        if (Math.abs(c.y - f.y) > f.r + 4) continue;
        if (Math.abs(dx) < 19) {
          if (b.kind === 'crate' || b.kind === 'bigkey') { G.boxes.splice(G.boxes.indexOf(b), 1); if (G.grab && G.grab.body === b) G.grab = null; for (let i = 0; i < 14; i++) G.fx.push({ t: 'chip', x: c.x, y: c.y, vx: rnd(-160, 160), vy: rnd(-200, 20), life: 3, c: pick(['#7d5530', '#5a3b1f', '#a3743f']), s: 2 }); stopFan(f, 'jam'); break; }
          if (b.kind === 'barrel') { b.fuse = 0.01; }
        } else if (Math.abs(dx) < near) for (const p of b.parts) kick(p, Math.sign(dx) * 260 * dt, 0);
      }
    }
    if (f.kind === 'lift' && f.spin > 0.3) {
      const push = 1700 * f.spin;
      for (const ch of G.chars) if (ch.alive && ch.cx > f.x0 - 2 && ch.cx < f.x1 + 2 && ch.cy > f.top && ch.cy <= f.y + 2) { ch.vy = approach(ch.vy, -170, push * dt); ch.onGround = false; ch.windT = 0.1; }
      for (const b of G.boxes) for (const p of b.parts) if (p.x > f.x0 && p.x < f.x1 && p.y > f.top && p.y < f.y) p.y -= 0.6;
      if (Math.random() < 0.4 * f.spin) G.fx.push({ t: 'wind', x: rnd(f.x0, f.x1), y: f.y - 4, vy: -200, life: rnd(0.4, 1.1) });
    }
  }
}

/* ---------------- turrets + trucks ---------------- */
function liveFoes(team, room) {
  const out = [];
  if (team === 'enemy') { if (G.player.alive) out.push(G.player); for (const c of G.chars) if (c.alive && c.ally) out.push(c); }
  else { for (const c of G.chars) if (c.alive && c.ai && (c.team === 'enemy' || c.team === 'monster')) out.push(c); }
  return room === undefined ? out : out.filter(c => roomIndexAt(c.cx) === room);
}
function updateTurrets(dt) {
  for (const t of G.turrets) {
    if (!t.alive) { if (Math.random() < 0.08) G.fx.push({ t: 'smoke', x: t.x + rnd(-3, 3), y: t.py, vx: rnd(-6, 6), vy: rnd(-30, -10), life: 1, max: 1, s: rnd(2, 4) }); continue; }
    if (t.mount === 'truck') { const tr = G.trucks.find(q => q.room === t.room && t.x > q.x0 && t.x < q.x1); if (tr && !tr.alive) { destroyTurret(t); continue; } }
    t.cd -= dt;
    let tgt = null, bd = 330;
    for (const c of liveFoes('enemy', t.room)) { const d = Math.hypot(c.cx - t.x, c.cy - 20 - t.py); if (d < bd && rayClear(t.x, t.py, c.cx, c.cy - 20)) { bd = d; tgt = c; } }
    if (!tgt) { t.aim += Math.sin(G.t * 0.7 + t.x) * dt * 0.6; t.seen = 0; continue; }
    t.seen = (t.seen || 0) + dt;
    const want = Math.atan2(tgt.cy - 20 - t.py, tgt.cx - t.x);
    t.aim += clamp(angDiff(t.aim, want), -2.4 * dt, 2.4 * dt);
    if (t.seen > 0.6 && Math.abs(angDiff(t.aim, want)) < 0.12 && t.cd <= 0) {
      if (t.burst <= 0) t.burst = 6;
      const mx = t.x + Math.cos(t.aim) * 10, my = t.py + Math.sin(t.aim) * 10;
      hitscan(mx, my, t.aim + rnd(-0.05, 0.05), 360, t, 5 * (1 + 0.04 * G.n), '#ff8060');
      G.fx.push({ t: 'flash', x: mx, y: my, life: 0.045, max: 0.045, s: 3 }); sfx.shot('smg', true);
      t.burst--; t.cd = t.burst > 0 ? 0.09 : 1.3; t.recoil = 2;
    }
    if (t.recoil > 0) t.recoil *= 0.8;
  }
  for (const tr of G.trucks) if (!tr.alive) { tr.smoke -= dt; if (tr.smoke > 0 && Math.random() < 0.5) G.fx.push({ t: 'smoke', x: rnd(tr.x0 + 10, tr.x1 - 10), y: tr.y0, vx: rnd(-8, 8), vy: rnd(-40, -15), life: rnd(0.8, 1.6), max: 1.6, s: rnd(3, 6) }); if (tr.smoke > 0 && Math.random() < 0.3) G.fx.push({ t: 'spark', x: rnd(tr.x0 + 10, tr.x1 - 10), y: tr.y0 + 4, vx: rnd(-20, 20), vy: rnd(-80, -20), life: 0.5, c: pick(['#ff8a2a', '#ffd34a']) }); }
}
function damageTurret(t, dmg) { if (!t.alive) return; t.hp -= dmg; for (let i = 0; i < 2; i++) G.fx.push({ t: 'spark', x: t.x, y: t.py, vx: rnd(-80, 80), vy: rnd(-80, 20), life: 0.2, c: '#ffe27a' }); if (t.hp <= 0) destroyTurret(t); }
function destroyTurret(t) { if (!t.alive) return; t.alive = false; explode(t.x, t.py, 26, 50); popText('TURRET DOWN', G.player); }
function damageTruck(tr, dmg) {
  if (!tr.alive) return; tr.hp -= dmg; tr.hurt = 0.1;
  if (tr.hp <= 0) { tr.alive = false; tr.smoke = 14; const cx = (tr.x0 + tr.x1) / 2, cy = (tr.y0 + tr.y1) / 2; explode(cx - 20, cy, 50, 120); explode(cx + 20, cy, 50, 120); G.cam.shake = 10; popText('TRUCK DESTROYED', G.player); }
}
/* bullets vs turrets/trucks: called from hitscan per step */
function hitMachines(x, y, dmg, shooter) {
  if (shooter.team !== 'enemy') for (const t of G.turrets) if (t.alive && Math.hypot(t.x - x, t.py - y) < 6) { damageTurret(t, dmg); return true; }
  for (const tr of G.trucks) if (x > tr.x0 && x < tr.x1 && y > tr.y0 + 4 && y < tr.y1) { if (shooter.team !== 'enemy') damageTruck(tr, dmg); impactTile(x, y, 0, 0, 0, 0); return true; }
  return false;
}
function explodeMachines(x, y, R, dmg) {
  for (const t of G.turrets) { const d = Math.hypot(t.x - x, t.py - y); if (t.alive && d < R * 1.6) damageTurret(t, dmg * (1 - d / (R * 1.6)) * 2); }
  for (const tr of G.trucks) { const cx = clamp(x, tr.x0, tr.x1), cy = clamp(y, tr.y0, tr.y1), d = Math.hypot(cx - x, cy - y); if (d < R * 1.6) damageTruck(tr, dmg * (1 - d / (R * 1.6)) * 2.5); }
}

/* ---------------- elevator ---------------- */
function startMover(m) { if (m.state !== 'idle') return; m.state = 'moving'; sfx.door(); popText('HOLD ON', G.player); alertRoom(m.room, 6); }
function updateMovers(dt) {
  for (const m of G.movers) {
    const ox = m.x, oy = m.y;
    if (m.state === 'moving') {
      const len = Math.hypot(m.x1 - m.x0, m.y1 - m.y0); m.t = Math.min(1, m.t + dt * 24 / len);
      m.x = lerp(m.x0, m.x1, m.t); m.y = lerp(m.y0, m.y1, m.t);
      if (m.t >= 1) { m.state = 'done'; sfx.thud(); G.cam.shake = 5; G.level.rooms[m.room].done = true; popText('BOTTOM', G.player); }
      m.spawnT -= dt;
      const maxW = 3 + Math.min(4, G.n >> 1);
      if (m.spawnT <= 0 && m.waves < maxW && m.t < 0.85) {
        m.spawnT = rnd(3.5, 5.5); m.waves++;
        const e = spawnEnemy({ x: m.x + rnd(8, m.w - 8), y: m.y - 90, type: pick(['runner', 'grunt', 'shotgunner']), room: m.room, genome: randomGenome(), faction: G.plan ? G.plan.faction : null });
        e.ai.alert = 6; G.totalEnemies++;
      }
      if (Math.random() < 0.3) G.fx.push({ t: 'spark', x: m.x + (Math.random() < 0.5 ? 2 : m.w - 2), y: m.y + 3, vx: rnd(-30, 30), vy: rnd(-60, 0), life: 0.3, c: '#ffd34a' });
    }
    m.dx = m.x - ox; m.dy = m.y - oy;
    if (m.dx || m.dy) for (const b of G.boxes.concat(G.chars.filter(c => !c.alive))) for (const p of b.parts) {
      if (p.x < m.x - 1 || p.x > m.x + m.w + 1 || p.y < oy - p.r - 5 || p.y > oy + 4) continue;
      p.x += m.dx; p.px += m.dx; p.y += m.dy; p.py += m.dy;
    }
  }
}
function moverSupport(parts) {
  for (const m of G.movers) for (const p of parts) { if (p.inv === 0 || p.x < m.x || p.x > m.x + m.w) continue; if (p.y > m.y - p.r && p.y < m.y + 5 && p.y - p.py >= -0.5) { p.y = m.y - p.r; if (p.py > p.y) p.py = p.y; } }
}

/* ---------------- cages + allies ---------------- */
function openCage(cage) {
  if (cage.open) return; cage.open = true; cage.anim = 1; const ch = cage.ch; sfx.door();
  if (!ch.alive) return;
  ch.kneel = false; ch.team = 'player'; ch.ally = { seek: 5, fireCd: 0, reload: 0, say: 2 }; ch.isAlly = true;
  G.stats.freed = (G.stats.freed || 0) + 1;
  popText(pick(['THANK YOU', 'GET ME OUT OF HERE', "I'LL FIND A GUN", 'LET\'S GO']), ch);
}
function allyUpdate(ch, dt) {
  const a = ch.ally, pl = G.player;
  ch.moveDir = 0; ch.wantJump = false; ch.swimUp = false; ch.wantCrouch = false; a.fireCd -= dt; a.say -= dt;
  if (a.reload > 0) { a.reload -= dt; if (a.reload <= 0 && ch.wep) ch.wep.mag = WEAPONS[ch.wep.id].mag; }
  const room = roomIndexAt(ch.cx);
  let goal = null;
  if (!ch.gun) {
    let best = null, bd = 260;
    for (const b of G.boxes) if (b.kind === 'gun' && b.ammo > 0) { const d = Math.abs(b.parts[0].x - ch.cx) + Math.abs(b.parts[0].y - ch.cy) * 2; if (d < bd && roomIndexAt(b.parts[0].x) === room) { bd = d; best = b; } }
    if (best) {
      goal = best.parts[0];
      if (Math.abs(goal.x - ch.cx) < 9 && Math.abs(goal.y - ch.cy + 6) < 18) { ch.gun = true; ch.wep = { id: best.wid, mag: Math.min(WEAPONS[best.wid].mag, best.ammo) }; G.boxes.splice(G.boxes.indexOf(best), 1); popText('GOT A ' + WEAPONS[best.wid].name.toUpperCase(), ch); goal = null; }
    } else { a.seek -= dt; if (a.seek <= 0) { const id = pick(['pistol', 'pistol', 'smg', 'shotgun']); ch.gun = true; ch.wep = { id, mag: WEAPONS[id].mag }; popText('FOUND A ' + WEAPONS[id].name.toUpperCase(), ch); } }
  }
  // fight
  let tgt = null, bd = 290;
  if (ch.gun) {
    for (const e of liveFoes('player', room)) { const d = Math.hypot(e.cx - ch.cx, e.cy - ch.cy); if (d < bd && rayClear(ch.cx, ch.cy - 24, e.cx, e.cy - 22)) { bd = d; tgt = { x: e.cx, y: e.cy - 22 }; } }
    for (const t of G.turrets) if (t.alive && t.room === room) { const d = Math.hypot(t.x - ch.cx, t.py - ch.cy); if (d < bd && rayClear(ch.cx, ch.cy - 24, t.x, t.py)) { bd = d; tgt = { x: t.x, y: t.py }; } }
  }
  if (tgt) {
    const want = Math.atan2(tgt.y - ch.piv.y, tgt.x - ch.piv.x); ch.aim += angDiff(ch.aim, want) * Math.min(1, 7 * dt);
    if (a.fireCd <= 0 && a.reload <= 0 && Math.abs(angDiff(ch.aim, want)) < 0.2 && ch.wep) {
      const W = WEAPONS[ch.wep.id]; fireGun(ch, W, W.spread + 0.05, W.dmg * 0.6, '#9fd0ff'); ch.wep.mag--;
      a.fireCd = W.enemyDelay * 1.4 + (Math.random() < 0.15 ? 0.6 : 0);
      if (ch.wep.mag <= 0) a.reload = W.reload * 1.6;
    }
  } else ch.aim += angDiff(ch.aim, pl.cx >= ch.cx ? 0.1 : Math.PI - 0.1) * Math.min(1, 4 * dt);
  // follow
  const tx = goal ? goal.x : pl.cx - pl.face * 22, dx = tx - ch.cx;
  if (Math.abs(dx) > (goal ? 3 : 14)) ch.moveDir = Math.sign(dx) * (tgt && !goal ? 0.6 : 1);
  if (ch.moveDir && ch.onGround && (ch.blockedX || (!groundAhead(ch, Math.sign(ch.moveDir)) && pl.cy <= ch.cy + 6))) ch.wantJump = true;
  if (pl.cy < ch.cy - 30 && Math.abs(pl.cx - ch.cx) < 70 && ch.onGround) ch.wantJump = true;
  if (ch.swim && (pl.cy < ch.cy - 6 || ch.blockedX)) ch.swimUp = true;
  ch.wantCrouch = pl.crouch && Math.abs(pl.cx - ch.cx) < 90;
  // catch up if badly left behind (off screen)
  const far = Math.hypot(pl.cx - ch.cx, pl.cy - ch.cy);
  const offscreen = ch.cx < G.cam.x - 20 || ch.cx > G.cam.x + VW + 20 || ch.cy < G.cam.y - 10 || ch.cy > G.cam.y + VH + 40;
  if ((far > 300 && offscreen) || ch.cy > TH * TS) placeNearPlayer(ch, -1);
  if (a.say <= 0 && tgt && Math.random() < 0.003) { popText(pick(['CONTACT!', 'COVER ME', 'BEHIND YOU?', 'ONE DOWN?']), ch); a.say = 8; }
}
function placeNearPlayer(ch, k) {
  const pl = G.player; if (pl.rope) return;
  ch.cx = pl.cx - pl.face * (14 + 10 * Math.abs(k)); ch.cy = pl.cy; ch.vx = ch.vy = 0;
  if (boxHitsSolid(ch)) { ch.cx = pl.cx; ch.cy = pl.cy; }
  poseChar(ch, 0.0001); for (const q of ch.parts) { q.px = q.x; q.py = q.y; }
  for (let i = 0; i < 4; i++) { const t = ch.p['t' + (i + 1)], rr = ch.tailRest[i]; t.x = t.px = rr.x; t.y = t.py = rr.y; }
}
function bringAllies() { let k = 0; for (const c of G.chars) if (c.alive && c.ally) placeNearPlayer(c, ++k); }
function spawnAlly(rec, k) {
  const pl = G.player, g = rec.genome;
  const ch = makeChar(pl.cx - 16 * k, pl.cy, g, { team: 'player', hp: 90, gun: !!rec.wep, wep: rec.wep ? { id: rec.wep, mag: WEAPONS[rec.wep].mag } : null });
  ch.speed = 84; ch.jumpV = 300; ch.ally = { seek: 3, fireCd: 0, reload: 0, say: 4 }; ch.isAlly = true; G.chars.push(ch); placeNearPlayer(ch, k); return ch;
}

/* ---------------- the Warden ---------------- */
function wardenGenome() { return dressGenome(GN({ name: 'The Warden', fur: '#3a3438', fur2: '#1e1a1e', belly: '#7a6e70', paw: '#4a4246', pants: '#16161a', ear: 'round', earIn: '#1e1a1e', tail: 'bushy', tailTip: '#1e1a1e', pattern: 'spots', patCol: '#1e1a1e', eye: '#ff3030', snout: 'short' }), 'warden'); }
function spawnBoss(b) {
  const ch = spawnEnemy({ x: b.x, y: b.y, type: 'warden', room: b.room, genome: wardenGenome() });
  ch.boss = true; ch.ai.phase = 1; ch.ai.nadeT = 4; ch.ai.leapT = 5; ch.name = 'THE WARDEN'; ch.face = -1; ch.aim = Math.PI;
  G.boss = ch;
}
function bossExtra(ch, dt) {
  const a = ch.ai, pl = G.player, k = ch.hp / ch.maxhp;
  if (a.alert <= 0 && roomIndexAt(pl.cx) === a.room) a.alert = 3;
  if (a.phase === 1 && k < 0.66) { a.phase = 2; popText('GUARDS!', ch); sfx.denied(); const r = G.level.rooms[a.room]; for (const sx of [r.x0 + 4, r.x1 - 6]) { const e = spawnEnemy({ x: sx * TS, y: r.doorFloor * TS, type: pick(['guard', 'soldier']), room: a.room, genome: randomGenome(), faction: 'warden' }); e.ai.alert = 6; G.totalEnemies++; } }
  if (a.phase === 2 && k < 0.33) { a.phase = 3; popText('ENOUGH!', ch); ch.speed = 70; }
  if (a.phase >= 2) { a.nadeT -= dt; if (a.nadeT <= 0 && pl.alive && Math.abs(pl.cx - ch.cx) < 260) { a.nadeT = rnd(3, 4.5); throwNade(ch, pl.cx, pl.cy - 10); } }
  if (a.phase >= 3) {
    a.leapT -= dt;
    if (a.leapT <= 0 && ch.onGround && pl.alive) { a.leapT = rnd(4, 6); ch.vy = -430; ch.vx = clamp((pl.cx - ch.cx) * 1.2, -230, 230); ch.onGround = false; a.leaping = true; }
    if (a.leaping) ch.moveDir = Math.sign(ch.vx);
  }
  if (ch.landed && a.leaping) {
    a.leaping = false; ch.landed = false; G.cam.shake = 9; sfx.boom();
    for (let i = 0; i < 20; i++) G.fx.push({ t: 'smoke', x: ch.cx + rnd(-30, 30), y: ch.cy - 2, vx: rnd(-80, 80), vy: rnd(-30, -5), life: 0.8, max: 0.8, s: rnd(2, 5) });
    for (const c of liveFoes('enemy', a.room)) if (c.onGround && Math.abs(c.cx - ch.cx) < 80) { hurtRaw(c, 20); c.vy = -220; c.vx = Math.sign(c.cx - ch.cx) * 180; c.onGround = false; }
  }
  ch.landed = false;
  if (ch.stun > 0.1) ch.stun = 0.1;
}
function bossDied(ch) {
  const x = ch.p.pelv.x, y = ch.p.pelv.y - 10;
  G.boxes.push(makeBox(x, y, 22, 12, 'bigkey'));
  const bk = G.boxes[G.boxes.length - 1]; for (const p of bk.parts) { p.inv = 0.12; } kick(bk.parts[0], 0, -120);
  G.boxes.push(makeGunProp(x + 10, y, -0.3, 60, -120, 'minigun', 220));
  G.cam.shake = 12; sfx.win(); popText('THE WARDEN IS DOWN — DRAG HIS KEYCARD TO THE DOOR', G.player);
  G.bossDead = true;
}

/* ---------------- notes, hole, light ---------------- */
function readNote(n) { n.read = true; G.reading = n; const L = LORE[n.id] || { t: '???', b: '', k: 'paper' }; $('note').innerHTML = '<div class="np np-' + (L.k || 'paper') + '">' + L.b + '</div><div class="nt">' + L.t + '</div><div class="nc">E / CLICK TO CLOSE</div>'; $('note').style.display = 'flex'; sfx.click(); }
function closeNote() { G.reading = null; $('note').style.display = 'none'; }
function storyTriggers(dt) {
  const pl = G.player; if (!pl.alive || G.state !== 'play') return;
  if (G.hole && pl.cy > G.hole.y && !G.ending && G.mode === 'story') { startFall(); return; }
  if (G.light && pl.cx > G.light.x - 6 && !G.ending) { G.ending = { kind: 'light', t: 0 }; }
  if (G.ending) {
    G.ending.t += dt;
    if (G.ending.kind === 'light' && G.ending.t > 3.2) { G.ending.done = true; storyEnd(); }
  }
}

/* ---------------- story checkpoints (every door you pass) ---------------- */
function saveCheckpoint(room) {
  const pl = G.player;
  const allies = G.chars.filter(c => c.alive && c.ally).slice(0, 4).map(c => ({ genome: cleanGenome(c.genome), wep: c.wep ? c.wep.id : null }));
  G.checkpoint = JSON.parse(JSON.stringify({ x: pl.cx, y: pl.cy, inv: pl.inv, nades: pl.nades, keys: pl.keys, hp: pl.hp, room: room !== undefined ? room : Math.max(0, roomIndexAt(pl.cx)),
    allies, stats: G.stats, bossDead: !!G.bossDead }));
}
// Dying sends you back to the last door you walked through, with the world exactly as it was the first time
// you stood there: the level is rebuilt from its seed, rooms you'd already cleared stay cleared, everything
// from the checkpoint room onward is fresh, and you get back the gear, companions and stats you had then.
function respawnAtCheckpoint() {
  const cp = G.checkpoint; if (!cp) { startLevel(G.n, G.seed, true, G.plan); return; }
  const deaths = G.storyTotals ? G.storyTotals.deaths : 0;
  startLevel(G.n, G.seed, true, G.plan);
  const ri = Math.min(cp.room, G.level.rooms.length - 1), startX = G.level.rooms[ri].x0 * TS;
  const behind = x => { const i = roomIndexAt(x); return i >= 0 ? i < ri : x < startX; };
  if (ri > 0) {
    for (const r of G.level.rooms) if (r.i < ri) { r.done = true; if (r.timed) { r.timed.done = true; r.timed.t = 0; } }
    for (let i = G.chars.length - 1; i >= 0; i--) { const c = G.chars[i]; if (!c.isPlayer && behind(c.cx)) G.chars.splice(i, 1); }
    for (const cg of G.cages) if (behind(cg.x)) { cg.open = true; cg.ch = null; }
    G.pickups = G.pickups.filter(k => !behind(k.x));
    for (const t of G.turrets) if (behind(t.x)) t.alive = false;
    if (G.boss && !G.chars.includes(G.boss)) G.boss = null;
  }
  const pl = G.player;
  pl.cx = cp.x; pl.cy = cp.y; pl.vx = pl.vy = 0;
  pl.inv = JSON.parse(JSON.stringify(cp.inv)); pl.wep = pl.inv.slots[pl.inv.cur]; pl.nades = cp.nades; pl.keys = cp.keys; pl.hp = Math.max(60, cp.hp);
  poseChar(pl, 0.0001); for (const q of pl.parts) { q.px = q.x; q.py = q.y; }
  for (const c of G.chars.filter(c => c.ally)) G.chars.splice(G.chars.indexOf(c), 1);
  (cp.allies || []).forEach((a, k) => spawnAlly(a, k + 1));
  G.stats = JSON.parse(JSON.stringify(cp.stats)); G.bossDead = cp.bossDead; G.roomNow = ri; G.roomMax = ri;
  G.checkpoint = cp; G.hurtFlash = 0; G.grab = null;
  G.cam.x = clamp(pl.cx - VW / 2, 0, TW * TS - VW); G.cam.y = clamp(pl.cy - 20 - VH / 2, 0, TH * TS - VH);
  if (G.storyTotals) G.storyTotals.deaths = deaths + 1;
  roomBanner(ri);
}

/* ---------------- the boxing glove (far side of the hole) ---------------- */
function updateGlove(dt) {
  const g = G.glove; if (!g) return;
  g.cd -= dt; g.t += dt;
  let tgt = null;
  for (const c of G.chars) if (c.alive && c.cx > g.farX + 2 && c.cx < g.x + 12 && Math.abs(c.cy - g.y) < 40) { if (!tgt || c.isPlayer) tgt = c; }
  const maxExt = g.x - g.farX + 10;
  switch (g.state) {
    case 'idle': if (tgt && g.cd <= 0) { g.state = 'pop'; g.t = 0; sfx.click(); g.tgt = tgt; popText('?', tgt); } break;
    case 'pop': g.rise = Math.min(1, g.t / 0.3); if (g.t > 0.45) { g.state = 'punch'; g.t = 0; } break;
    case 'punch': {
      const t2 = g.tgt && g.tgt.alive ? g.tgt : tgt;
      const want = t2 ? clamp(g.x - t2.cx + 8, 0, maxExt) : maxExt;
      g.ext = approach(g.ext, want, 1100 * dt);
      const gx = g.x - 10 - g.ext;
      for (const c of G.chars) if (c.alive && Math.abs(c.cx - gx) < 11 && Math.abs(c.cy - 16 - (g.y - 18)) < 22) {
        const hm = g.farX - 7 * TS; c.vx = -Math.max(180, (c.cx - hm) / 0.5); c.vy = -170; c.onGround = false; c.stun = 1.2; c.cx -= 4;
        popText('BOING!', c); sfx.boing(); sfx.thud(); G.cam.shake = 7;
        for (let i = 0; i < 10; i++) G.fx.push({ t: 'spark', x: gx - 6, y: g.y - 18, vx: rnd(-160, 20), vy: rnd(-120, 120), life: 0.3, c: pick(['#ffffff', '#ffe27a']) });
        g.state = 'hold'; g.t = 0;
      }
      if (g.state === 'punch' && (g.ext >= want - 0.5) && g.t > 0.5) { g.state = 'hold'; g.t = 0; }
      break;
    }
    case 'hold': if (g.t > 0.4) { g.state = 'retract'; g.t = 0; } break;
    case 'retract': g.ext = approach(g.ext, 0, 260 * dt); if (g.ext <= 0) { g.state = 'sink'; g.t = 0; } break;
    case 'sink': g.rise = Math.max(0, 1 - g.t / 0.3); if (g.rise <= 0) { g.state = 'idle'; g.cd = 0.6; } break;
  }
}

/* ---------------- falling: the chapter 1 -> 2 loading screen ---------------- */
function startFall() {
  const pl = G.player;
  G.state = 'falling'; G.fall = { t: 0, ready: false, ch: makeChar(0, 0, PRESETS[G.skin], { wep: pl.wep ? { id: pl.wep.id, mag: 1 } : null }), deb: [], skip: false };
  for (let i = 0; i < 40; i++) G.fall.deb.push({ x: rnd(60, VW - 60), y: rnd(0, VH), v: rnd(0.2, 0.9), s: Math.random() < 0.3 ? 2 : 1, c: pick(['#5a4a3a', '#3a3028', '#7a6a58', '#8a5a3a']) });
  const t = G.storyTotals; t.kills += G.stats.kills; t.time += G.stats.time; t.freed += G.stats.freed || 0;
  G.carry = snapshotCarry(); G.chapter++; storySave();
  const c = CHAPTERS[G.chapter];
  $('falltext').innerHTML = '<div class="cn">CHAPTER ' + (G.chapter + 1) + ' / ' + CHAPTERS.length + '</div><div class="ct">' + c.title + '</div><div class="cb">' + c.card + '</div><div class="fl" id="fallhint">FALLING</div>';
  $('falltext').style.display = 'flex'; $('falltext').style.opacity = 0;
  sfx.wind && sfx.wind();
}
function updateFall(dt) {
  const F = G.fall; F.t += dt;
  $('falltext').style.opacity = Math.min(1, Math.max(0, (F.t - 0.6) / 0.8));
  if (!F.ready && F.t > 0.25) {
    startLevel(G.chapter + 1, (G.storySeed * 31 + G.chapter * 7919) % 999983 + 1, false, chapterPlan(G.chapter));
    G.state = 'falling'; G.banner = null; F.ready = true; F.readyAt = F.t;
  }
  if (F.ready) { const h = $('fallhint'); if (h) h.textContent = F.t > 1.6 ? 'CLICK / ENTER TO LET GO' : 'LOADING'; }
  if (F.ready && (F.t > 9 || (F.skip && F.t > 1.6))) endFall();
  F.skip = false;
}
function endFall() {
  $('falltext').style.display = 'none'; G.fall = null; G.state = 'play';
  const pl = G.player; pl.vy = 360; G.banner = null; roomBanner(0); G.whiteIn = 0.5;
}
function drawFall(ctx) {
  const F = G.fall, t = F.t, sp = 520, k = Math.min(1, t / 2);
  if (!F.wall) {                                                     // tall rock strip for the shaft walls
    const s = mk(90, 432), img = s.x.createImageData(90, 432), d = img.data;
    for (let y = 0; y < 432; y++) {
      const edge = 54 + Math.sin(y * 0.05) * 10 + Math.sin(y * 0.13 + 2) * 6 + (hash2(y >> 2, 7) & 7);
      for (let x = 0; x < 90; x++) {
        if (x > edge) continue; const n = hash2(x, y) & 255, o = (y * 90 + x) * 4, near = edge - x < 3;
        const v = near ? 90 : 40 + (n & 31) * 0.8 - (n < 30 ? 14 : 0);
        d[o] = v * 1.08; d[o + 1] = v * 0.96; d[o + 2] = v * 0.86; d[o + 3] = 255;
      }
    }
    s.x.putImageData(img, 0, 0); F.wall = s;
  }
  const g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, '#2a2420'); g.addColorStop(1, '#050506'); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  // the opening above, shrinking away
  const op = Math.max(0, 1 - t / 2.5); if (op > 0) { ctx.fillStyle = 'rgba(255,200,150,' + 0.5 * op + ')'; const w = 140 * op; ctx.fillRect(VW / 2 - w / 2, 0, w, 40 * op); }
  const off = (t * sp * k) % 432;
  for (let j = -1; j < 2; j++) {
    ctx.drawImage(F.wall.c, 0, j * 432 - off + 432 - 216); ctx.save(); ctx.translate(VW, 0); ctx.scale(-1, 1); ctx.drawImage(F.wall.c, 0, j * 432 - (off * 1.1 % 432) + 432 - 216); ctx.restore();
  }
  // speed lines + debris
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; for (let i = 0; i < 14; i++) { const x = (hash2(i, 5) % (VW - 160)) + 80, y = ((hash2(i, 9) % VH) - t * 900 * k) % VH; ctx.fillRect(x, (y + VH) % VH, 1, 18 + (i % 3) * 8); }
  for (const p of F.deb) { p.y -= p.v * 6 * k; if (p.y < -4) { p.y = VH + 4; p.x = rnd(60, VW - 60); } ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s); }
  // the falling player, tumbling
  const ch = F.ch; ch.onGround = false; ch.vy = 300; ch.stun = 1; ch.aim = Math.sin(t * 3) * 1.2; ch.cx = 0; ch.cy = 0; poseChar(ch, 1 / 60);
  for (let i = 0; i < 4; i++) { const q = ch.p['t' + (i + 1)], r = ch.tailRest[i]; q.x = r.x; q.y = r.y - i * 1.5; }
  ctx.save(); ctx.translate(VW / 2 + Math.sin(t * 1.3) * 14, VH * 0.42 + Math.sin(t * 2.1) * 4); ctx.rotate(Math.sin(t * 0.9) * 0.6 + t * 0.4); ctx.translate(0, 16); drawChar(ctx, ch); ctx.restore();
  // fade to the cistern at the end
  ctx.fillStyle = 'rgba(0,0,0,' + Math.max(0, 1 - t / 0.4) + ')'; ctx.fillRect(0, 0, VW, VH);
}
