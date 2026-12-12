'use strict';
/* ==========================================================================
   PELTBREAKER — ai.js
   One controller for every enemy type (ENEMY_TYPES in entities.js):
     gun users keep their preferred range, strafe, fire bursts, and RELOAD
     (a real window to push them); shotgunners close in; runners rush and
     claw; heavies are slow and armoured; officers carry the room keycard.
   Enemies only notice you in front of them unless alerted; gunfire and
   hurting one alerts its whole room. Alerted enemies hunt your last known
   position. Kicks stun them (ch.stun).
   ========================================================================== */
function spawnEnemy(e) {
  const T = ENEMY_TYPES[e.type] || ENEMY_TYPES.grunt, lv = G.n;
  const hp = Math.round(T.hp * (T.boss ? 1 : 1 + 0.05 * lv));
  const wep = T.wep ? { id: T.wep, mag: WEAPONS[T.wep].mag } : null;
  const fac = T.monster ? null : e.faction ? (e.type === 'tech' ? 'tech' : e.faction) : (e.type === 'tech' ? 'tech' : null);
  const genome = T.monster ? monsterGenome(e.type) : fac ? dressGenome(e.genome, fac) : e.genome;
  const ch = makeChar(e.x, e.y, genome, { team: T.monster ? 'monster' : 'enemy', hp, speed: T.speed, gun: !T.melee && !T.monster, wep: T.monster ? null : wep, scale: T.scale });
  if (T.monster) { ch.quad = !!T.quad; ch.hunch = !!T.hunch; ch.h = (ch.quad ? 18 : ch.hunch ? 27 : 33) * (T.scale || 1); ch.monster = true; }
  ch.jumpV = 290; ch.carry = e.carry || null;
  ch.ai = {
    type: e.type, T, room: e.room, alert: 0, seenT: 0, burst: 0, shotCd: 0, pause: rnd(0.5, 1.5), patDir: Math.random() < 0.5 ? -1 : 1, patT: rnd(1, 3),
    strafe: 0, strafeT: 0, melee: 0, spread: Math.max(0.02, (T.acc || 0.06) - 0.004 * lv), lastSeen: null, reload: 0, react: rnd(0.3, 0.55) - Math.min(0.15, lv * 0.015),
  };
  ch.aim = ch.ai.patDir > 0 ? 0.15 : Math.PI - 0.15;
  ch.face = ch.ai.patDir;
  G.chars.push(ch); return ch;
}
function groundAhead(ch, dir) {
  if (!ch.swim && waterAt(ch.cx + dir * (ch.w / 2 + 5), ch.cy - 6) && !ch.ally) return false;
  const tx = Math.floor((ch.cx + dir * (ch.w / 2 + 5)) / TS), y0 = Math.floor((ch.cy - 2) / TS);
  for (let y = y0; y < y0 + 4; y++) { const t = tileAt(tx, y); if (t === 4) return false; if (SOLID[t] === 1) return true; }
  return false;
}
function aiUpdate(ch, dt) {
  if (ch.monster) { monsterUpdate(ch, dt); return; }
  const a = ch.ai, T = a.T;
  ch.moveDir = 0; ch.wantJump = false; ch.fireCd -= dt; a.shotCd -= dt; a.melee -= dt; ch.attackT -= dt; ch.swimUp = ch.swim;
  if (T.boss) bossExtra(ch, dt);
  // pick a target: the player or the nearest ally I can see
  let pl = G.player;
  { let bd = Math.hypot(pl.cx - ch.cx, pl.cy - ch.cy) - 40; if (!pl.alive) bd = 1e9;
    for (const c of G.chars) if (c.alive && (c.ally || (c.monster && Math.abs(c.cx - ch.cx) < 170))) { const d = Math.hypot(c.cx - ch.cx, c.cy - ch.cy) + (c.monster ? 30 : 0); if (d < bd && rayClear(ch.cx, ch.cy - 26, c.cx, c.cy - 14)) { bd = d; pl = c; } } }
  if (ch.stun > 0) { ch.aim += angDiff(ch.aim, ch.face > 0 ? 0.9 : Math.PI - 0.9) * Math.min(1, 6 * dt); return; }
  const S = ch.S || 1, ex = ch.cx, ey = ch.cy - 26 * S, px = pl.cx, py = pl.cy - 24, dx = px - ex, dy = py - ey, dist = Math.hypot(dx, dy);
  if (Math.abs(dx) > 560) return;
  const sameRoom = roomIndexAt(pl.cx) === a.room || (ch.perch && Math.abs(dx) < 300);
  let sees = false;
  if (pl.alive && sameRoom && dist < T.sight) {
    const inFront = Math.sign(dx) === ch.face || Math.abs(dx) < 36 || a.alert > 0;
    if (inFront) sees = rayClear(ex, ey, px, py);
  }
  if (sees) { a.alert = 4; a.seenT += dt; a.lastSeen = { x: pl.cx, y: pl.cy }; } else { a.alert -= dt; a.seenT = Math.max(0, a.seenT - dt * 2); }
  if (a.reload > 0) { a.reload -= dt; if (a.reload <= 0 && ch.wep) { ch.wep.mag = WEAPONS[ch.wep.id].mag; } }
  const dirTo = dx >= 0 ? 1 : -1;
  if (a.alert > 0 && pl.alive) {
    const want = Math.atan2(dy, dx);
    if (sees) ch.aim += angDiff(ch.aim, want) * Math.min(1, 8 * dt);
    else if (a.lastSeen) ch.aim += angDiff(ch.aim, Math.atan2(a.lastSeen.y - 24 - ey, a.lastSeen.x - ex)) * Math.min(1, 4 * dt);
    if (T.melee) {
      ch.moveDir = dirTo; ch.speed = T.speed;
      if (Math.abs(dx) < 13 && Math.abs(dy) < 26 && a.melee <= 0) {
        a.melee = 0.6; ch.attackT = 0.25; hurtRaw(pl, T.dmg * (1 + 0.04 * G.n));
        if (pl.isPlayer && Math.random() < 0.35) pl.bleed = Math.min(8, pl.bleed + 2);
        G.fx.push({ t: 'claw', x: ch.cx + ch.face * 9, y: ch.cy - 18, life: 0.12, max: 0.12, f: ch.face });
        bloodSpray(pl.cx, pl.cy - 24, ch.face, 0, 5, 80);
      }
      if ((ch.blockedX || (dy < -20 && Math.abs(dx) < 50)) && ch.onGround) ch.wantJump = true;
      if (!groundAhead(ch, dirTo) && ch.onGround && !(dy < -16)) ch.moveDir = 0;
    } else {
      ch.speed = T.speed;
      a.strafeT -= dt; if (a.strafeT <= 0) { a.strafe = pick([-1, 0, 1]); a.strafeT = rnd(0.8, 2); }
      let md = 0;
      if (!sees && a.lastSeen) md = Math.abs(a.lastSeen.x - ex) > 20 ? Math.sign(a.lastSeen.x - ex) : 0;   // hunt
      else if (a.reload > 0 || (T.coward && dist < 70)) md = -dirTo;                                          // back off while reloading / scared
      else if (dist > T.prefMax) md = dirTo; else if (dist < T.prefMin) md = -dirTo; else md = a.strafe;
      if (md && !groundAhead(ch, md)) md = 0;
      ch.moveDir = md * (md === dirTo ? 1 : 0.7);
      if (ch.blockedX && ch.onGround) ch.wantJump = true;
      if (sees && a.seenT > a.react && a.reload <= 0 && Math.abs(angDiff(ch.aim, want)) < 0.25 && ch.wep) {
        const W = WEAPONS[ch.wep.id];
        a.pause -= dt;
        if (a.burst <= 0 && a.pause <= 0) a.burst = rndi(T.burst[0], T.burst[1]);
        if (a.burst > 0 && a.shotCd <= 0) {
          const spread = a.spread + W.spread * 0.5 + Math.min(0.08, ch.wounds.arm * 0.002);
          fireGun(ch, W, spread, W.dmg * T.dmgK * (1 + 0.04 * G.n), '#ffb060');
          ch.wep.mag--; a.burst--; a.shotCd = W.enemyDelay;
          if (a.burst <= 0) a.pause = rnd(T.pause[0], T.pause[1]);
          if (ch.wep.mag <= 0) { a.reload = W.reload * (W.shellReload ? W.mag * 0.6 : 1.6); a.burst = 0; }
        }
      }
    }
  } else {
    // patrol
    ch.speed = T.speed * 0.4; a.patT -= dt;
    if (a.patT <= 0) { a.patDir = pick([-1, 1, 0]); a.patT = rnd(1, 3); }
    let md = a.patDir;
    if (md && (!groundAhead(ch, md) || ch.blockedX)) { a.patDir = -md; md = 0; }
    ch.moveDir = md;
    ch.aim += angDiff(ch.aim, md > 0 ? 0.15 : (md < 0 ? Math.PI - 0.15 : ch.aim)) * Math.min(1, 5 * dt);
  }
}

/* ---------------- monsters ---------------- */
function monsterUpdate(ch, dt) {
  const a = ch.ai, T = a.T, S = ch.S || 1;
  ch.moveDir = 0; ch.wantJump = false; a.melee -= dt; ch.attackT -= dt; ch.swimUp = ch.swim; a.special = (a.special || 0) - dt;
  if (ch.stun > 0) return;
  // nearest living non-monster in sight
  let tgt = null, bd = T.sight;
  for (const c of G.chars) {
    if (!c.alive || c.monster || c.team === 'captive' || c === ch) continue;
    const d = Math.hypot(c.cx - ch.cx, c.cy - ch.cy) + (c.isPlayer ? -30 : 0);
    if (d < bd && Math.abs(c.cx - ch.cx) < T.sight && rayClear(ch.cx, ch.cy - 10 * S, c.cx, c.cy - 16)) { bd = d; tgt = c; }
  }
  if (tgt) { a.alert = 4; a.last = { x: tgt.cx, y: tgt.cy }; if (!a.growled) { a.growled = true; sfx.growl && sfx.growl(); } }
  else a.alert -= dt;
  const goal = tgt ? { x: tgt.cx, y: tgt.cy } : (a.alert > 0 && a.last ? a.last : null);
  if (!goal) {                                                           // prowl
    ch.speed = T.speed * 0.35; a.patT = (a.patT || 0) - dt;
    if (a.patT <= 0) { a.patDir = pick([-1, 1, 0]); a.patT = rnd(1, 3); }
    let md = a.patDir || 0; if (md && (!groundAhead(ch, md) || ch.blockedX)) { a.patDir = -md; md = 0; }
    ch.moveDir = md; if (md) ch.aim = md > 0 ? 0 : Math.PI;
    return;
  }
  const dx = goal.x - ch.cx, dy = goal.y - ch.cy, dir = dx >= 0 ? 1 : -1, dist = Math.abs(dx);
  ch.aim = dir > 0 ? -0.1 : Math.PI + 0.1;
  ch.speed = T.speed;
  let md = dir;
  if (T.spit) { if (dist < T.prefMin) md = -dir; else if (dist < T.prefMax) md = 0; }
  if (T.sprint && tgt && dist < 170) ch.speed = T.sprint;
  if (T.charge) {
    if (a.charging > 0) { a.charging -= dt; ch.speed = 240; md = a.chargeDir; if (ch.blockedX) { a.charging = 0; ch.stun = 1.1; G.cam.shake = Math.max(G.cam.shake, 5); sfx.thud(); popText('*THUD*', ch); } }
    else if (tgt && dist < 220 && dist > 40 && a.special <= 0 && Math.abs(dy) < 30) { a.charging = 1.3; a.chargeDir = dir; a.special = rnd(3.5, 5); sfx.growl && sfx.growl(); popText('!!', ch); }
  }
  if (md && !groundAhead(ch, md) && ch.onGround && !(dy < -16)) { if (T.pounce && dist > 20 && dist < 90) ch.wantJump = true; else md = 0; }
  ch.moveDir = md;
  if ((ch.blockedX || (dy < -24 && dist < 60)) && ch.onGround) ch.wantJump = true;
  // pounce
  if (T.pounce && tgt && ch.onGround && dist < 80 && dist > 18 && a.special <= 0 && Math.abs(dy) < 40) {
    a.special = rnd(1.4, 2.4); ch.vy = -(T.scale ? 200 : 250); ch.vx = dir * (T.scale ? 230 : 280); ch.onGround = false; a.pouncing = 0.6; sfx.screech && sfx.screech();
  }
  if (a.pouncing > 0) a.pouncing -= dt;
  // spit
  if (T.spit && tgt && a.special <= 0 && dist < 260) {
    a.special = rnd(2, 3); ch.attackT = 0.3;
    const hx = ch.p.head.x, hy = ch.p.head.y, tx = tgt.cx, ty = tgt.cy - 16, t = clamp(dist / 170, 0.45, 1.1);
    G.nades.push({ x: hx, y: hy, vx: (tx - hx) / t, vy: (ty - hy) / t - CFG.gravity * t / 2, fuse: 5, acid: true, owner: ch }); sfx.spit && sfx.spit();
  }
  // bite / claw / slam
  const reach = T.reach * S;
  if (tgt && Math.abs(tgt.cx - ch.cx) < reach + 4 && Math.abs((tgt.cy - 14) - (ch.cy - 10 * S)) < 22 * S && (a.melee <= 0 || (a.pouncing > 0 && !a.bitThisPounce))) {
    a.melee = T.charge ? 1.1 : T.sprint ? 0.8 : 0.6; ch.attackT = 0.25; a.bitThisPounce = a.pouncing > 0;
    const dmg = T.dmg * (1 + 0.04 * G.n) * (a.pouncing > 0 ? 1.4 : 1) * (a.charging > 0 ? 1.4 : 1);
    if (tgt.isPlayer) { hurtPlayerRaw(dmg); if (Math.random() < 0.4) tgt.bleed = Math.min(8, tgt.bleed + 2.5); } else hurtRaw(tgt, dmg);
    if (T.charge || T.sprint) { tgt.vx = dir * (T.charge ? 380 : 180); tgt.vy = -(T.charge ? 220 : 90); tgt.onGround = false; if (T.charge) G.cam.shake = 6; }
    G.fx.push({ t: 'claw', x: ch.cx + ch.face * 9 * S, y: ch.cy - 14 * S, life: 0.12, max: 0.12, f: ch.face });
    bloodSpray(tgt.cx, tgt.cy - 18, dir, 0, 6, 90);
    if (a.charging > 0) a.charging = 0;
  }
  if (ch.onGround) a.bitThisPounce = false;
}
