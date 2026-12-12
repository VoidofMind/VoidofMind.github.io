'use strict';
/* ==========================================================================
   PELTBREAKER — entities.js
   Characters (puppet while alive, verlet ragdoll when dead), crates/barrels,
   dropped guns, dismemberment, damage and explosions.
   ========================================================================== */
const ENEMY_TYPES = {
  grunt:      { hp: 45,  speed: 60,  sight: 250, wep: 'pistol',  prefMin: 60, prefMax: 140, burst: [1, 3],   pause: [0.5, 1.2], acc: 0.05, dmgK: 0.42 },
  rifleman:   { hp: 55,  speed: 56,  sight: 290, wep: 'rifle',   prefMin: 80, prefMax: 180, burst: [3, 5],   pause: [0.8, 1.6], acc: 0.06, dmgK: 0.4 },
  gunner:     { hp: 55,  speed: 64,  sight: 250, wep: 'smg',     prefMin: 50, prefMax: 120, burst: [5, 9],   pause: [0.9, 1.7], acc: 0.09, dmgK: 0.42 },
  shotgunner: { hp: 65,  speed: 72,  sight: 230, wep: 'shotgun', prefMin: 16, prefMax: 56,  burst: [1, 1],   pause: [0.8, 1.4], acc: 0.10, dmgK: 0.38 },
  runner:     { hp: 40,  speed: 112, sight: 280, melee: true, dmg: 12 },
  heavy:      { hp: 170, speed: 38,  sight: 260, wep: 'smg',     prefMin: 90, prefMax: 170, burst: [10, 16], pause: [1.0, 1.8], acc: 0.12, dmgK: 0.38, armor: 0.6 },
  tech:       { hp: 35,  speed: 66,  sight: 220, wep: 'pistol',  prefMin: 90, prefMax: 170, burst: [1, 2],   pause: [0.9, 1.6], acc: 0.09, dmgK: 0.35, coward: true },
  guard:      { hp: 60,  speed: 58,  sight: 270, wep: 'smg',     prefMin: 60, prefMax: 140, burst: [4, 7],   pause: [0.9, 1.6], acc: 0.08, dmgK: 0.4, armor: 0.85 },
  soldier:    { hp: 70,  speed: 58,  sight: 300, wep: 'rifle',   prefMin: 90, prefMax: 190, burst: [3, 6],   pause: [0.7, 1.4], acc: 0.05, dmgK: 0.42, armor: 0.85 },
  warden:     { hp: 1500, speed: 46, sight: 400, wep: 'minigun', prefMin: 90, prefMax: 200, burst: [26, 44], pause: [1.3, 1.9], acc: 0.07, dmgK: 0.3, armor: 0.55, boss: true, scale: 1.75 },
  // monsters (team 'monster': they attack everyone)
  crawler:    { hp: 50,  speed: 118, sight: 260, monster: true, quad: true, dmg: 9,  reach: 13, pounce: true },
  swarm:      { hp: 14,  speed: 138, sight: 220, monster: true, quad: true, dmg: 4,  reach: 10, pounce: true, scale: 0.55 },
  spitter:    { hp: 60,  speed: 58,  sight: 280, monster: true, hunch: true, dmg: 7, reach: 14, spit: true, prefMin: 80, prefMax: 180 },
  stalker:    { hp: 130, speed: 52,  sight: 300, monster: true, dmg: 17, reach: 20, sprint: 158, scale: 1.3 },
  brute:      { hp: 420, speed: 44,  sight: 260, monster: true, hunch: true, dmg: 20, reach: 22, charge: true, scale: 1.5, armor: 0.8 },
  officer:    { hp: 75,  speed: 58,  sight: 270, wep: 'magnum',  prefMin: 80, prefMax: 160, burst: [1, 2],   pause: [0.9, 1.5], acc: 0.04, dmgK: 0.3 },
};
const SEG_HP = { head: 25, arm: 20, leg: 28, tail: 14, torso: 50, wing: 20 };

/* ---------------- character construction ---------------- */
function makeChar(x, y, genome, o) {
  o = o || {};
  const S = o.scale || 1;
  const ch = {
    kind: 'char', alive: true, team: o.team || 'enemy', genome, spr: getSprites(genome), name: genome.name, S, air: 1,
    hp: o.hp || 60, maxhp: o.hp || 60, face: 1, cx: x, cy: y, vx: 0, vy: 0, onGround: false, coyote: 0, w: 7 * S, h: 33 * S,
    walkPh: Math.random() * 6, mv: 0, t: 0, sy: 0, aim: 0, moveDir: 0, wantJump: false, speed: o.speed || 70,
    gun: o.gun !== false, recoil: 0, flx: 0, fly: 0, fireCd: 0, ammo: 30, reloadT: 0, hurtT: 0, attackT: 0,
    ai: o.ai || null, parts: [], cons: [], limbs: {}, stumps: [], bleeders: [], blockedX: false, deadT: 0,
    muz: { x, y }, piv: { x, y }, tailRest: [], isPlayer: !!o.player,
    wep: o.wep || null, wounds: { leg: 0, arm: 0 }, bleed: 0, kickCd: 0, kickT: 0, stun: 0, twitch: 0,
  };
  buildParts(ch, x, y);
  return ch;
}

function buildParts(ch, x, y) {
  const p = {}, py = y - 14, S = ch.S || 1;
  const link_ = (a, b, len, limb, mn, mx) => link(a, b, len === undefined ? undefined : len * S, limb, mn === undefined ? undefined : mn * S, mx === undefined ? undefined : mx * S);
  const mkp = (name, px, py_, r, m, pinned) => { r *= S; m *= S * S; const q = P(px, py_, r, pinned ? 0 : 1 / m); q.mass = m; q.name = name; q.body = ch; ch.parts.push(q); p[name] = q; return q; };
  mkp('pelv', x, py, 3, 3, 1); mkp('neck', x, py - 10, 2.5, 2, 1); mkp('head', x, py - 16, 4, 1.5, 1);
  for (const s of ['N', 'F']) { mkp('elb' + s, x, py - 7, 2.5, 1, 1); mkp('hand' + s, x, py - 1, 2.5, 1, 1); mkp('knee' + s, x, py + 8, 2.8, 1.3, 1); mkp('foot' + s, x, py + 16, 2.8, 1.3, 1); }
  for (let i = 1; i <= 4; i++) { const t = mkp('t' + i, x - TAIL_SEG * i, py, 2.2, 0.6, 0); t.tail = true; t.g = 0.4; }
  if (ch.genome.wings) mkp('wing', x, py - 14, 3, 1, 1);
  ch.p = p;
  const L = (name, joints, lens, segs) => {
    const limb = { joints, segs: [] };
    for (let i = 0; i < segs.length; i++) { const s = Object.assign({ a: joints[i], b: joints[i + 1], cut: false, hp: SEG_HP[segs[i].part] }, segs[i]); limb.segs.push(s); ch.cons.push(link_(joints[i], joints[i + 1], lens[i], name)); }
    ch.limbs[name] = limb; return limb;
  };
  L('head', [p.neck, p.head], [6], [{ key: 'head', up: true, r: 4.6 * S, part: 'head' }]);
  ch.cons.push(link_(p.pelv, p.head, undefined, 'head', 11, 15.2));
  for (const s of ['N', 'F']) {
    L('arm' + s, [p.neck, p['elb' + s], p['hand' + s]], [7, 7], [{ key: 'uarm' + s, r: 2.6 * S, part: 'arm' }, { key: 'farm' + s, r: 2.6 * S, part: 'arm' }]);
    ch.cons.push(link_(p.neck, p['hand' + s], undefined, 'arm' + s, 2, 13.5));
    L('leg' + s, [p.pelv, p['knee' + s], p['foot' + s]], [8, 9], [{ key: 'thigh' + s, r: 3.3 * S, part: 'leg' }, { key: 'shin' + s, r: 2.8 * S, part: 'leg' }]);
    ch.cons.push(link_(p.pelv, p['foot' + s], undefined, 'leg' + s, 4, 16.8));
  }
  L('tail', [p.pelv, p.t1, p.t2, p.t3, p.t4], [TAIL_SEG, TAIL_SEG, TAIL_SEG, TAIL_SEG], [0, 1, 2, 3].map(i => ({ key: 'tail' + i, r: 3.4 * S, part: 'tail', tail: true })));
  for (let i = 1; i <= 3; i++) ch.cons.push(link_(i === 1 ? p.pelv : p['t' + (i - 1)], p['t' + (i + 1)], undefined, 'tail', TAIL_SEG * 1.15, TAIL_SEG * 2));
  if (p.wing) L('wing', [p.neck, p.wing], [14], [{ key: 'wing', up: true, r: 3 * S, part: 'wing' }]);
  ch.cons.push(link_(p.neck, p.pelv, 10, 'torso'));
  ch.torso = { a: p.neck, b: p.pelv, key: 'torso', r: 4.6 * S, part: 'torso', hp: SEG_HP.torso, cut: false };
  ch.allSegs = [ch.torso]; for (const k in ch.limbs) for (const s of ch.limbs[k].segs) ch.allSegs.push(s);
  poseChar(ch, 0.0001); for (const q of ch.parts) { q.px = q.x; q.py = q.y; }
  const rest = ch.tailRest; for (let i = 0; i < 4; i++) { const t = p['t' + (i + 1)]; t.x = rest[i].x; t.y = rest[i].y; t.px = t.x; t.py = t.y; }
}

/* ---------------- boxes, guns ---------------- */
function makeBox(x, y, w, h, kind) {
  const iw = (w - 6) / 2, ih = (h - 6) / 2, b = { kind, w, h, parts: [], cons: [], hp: kind === 'barrel' ? 30 : 1e9, fuse: -1, room: roomIndexAt(x) };
  const pts = [[-iw, -ih], [iw, -ih], [iw, ih], [-iw, ih], [0, -ih], [iw, 0], [0, ih], [-iw, 0]];
  for (const q of pts) { const p = P(x + q[0], y + q[1], kind === 'cell' ? 2 : 3, kind === 'cell' ? 0.5 : 0.3); p.body = b; p.f = 0.45; b.parts.push(p); }
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) b.cons.push(link(b.parts[i], b.parts[j]));
  bodyBounds(b, 3); return b;
}
function boxCenter(b) { let x = 0, y = 0; for (let i = 0; i < 4; i++) { x += b.parts[i].x; y += b.parts[i].y; } return { x: x / 4, y: y / 4 }; }
function boxAngle(b) { return Math.atan2(b.parts[1].y - b.parts[0].y, b.parts[1].x - b.parts[0].x); }
function pointInBox(b, x, y) {
  const c = boxCenter(b), a = -boxAngle(b), dx = x - c.x, dy = y - c.y;
  const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(lx) < b.w / 2 && Math.abs(ly) < b.h / 2;
}
const GUN_LEN = { pistol: 7, smg: 11, rifle: 18, shotgun: 19, magnum: 9, minigun: 18 };
function makeGunProp(x, y, ang, vx, vy, wid, ammo) {
  wid = wid || 'rifle';
  const b = { kind: 'gun', wid, ammo: ammo === undefined ? WEAPONS[wid].mag : ammo, parts: [], cons: [], age: 0 }, L = GUN_LEN[wid] || 14;
  const a = P(x, y, 1.6, 0.6), m = P(x + Math.cos(ang) * L, y + Math.sin(ang) * L, 1.6, 0.6);
  a.body = m.body = b; b.parts.push(a, m); b.cons.push(link(a, m, L));
  for (const p of b.parts) { kick(p, vx, vy); p.f = 0.5; }
  return b;
}
function roomIndexAt(px) { if (!G.level) return -1; const col = Math.floor(px / TS); for (const r of G.level.rooms) if (col >= r.x0 && col < r.x1) return r.i; return -1; }

/* ---------------- controller + pose ---------------- */
function boxHitsSolid(ch) {
  const x0 = Math.floor((ch.cx - ch.w / 2 + 0.01) / TS), x1 = Math.floor((ch.cx + ch.w / 2 - 0.01) / TS);
  const y0 = Math.floor((ch.cy - ch.h + 0.01) / TS), y1 = Math.floor((ch.cy - 0.01) / TS);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (SOLID[tileAt(tx, ty)] === 1) return true;
  if (G.solids) for (const r of G.solids) if (ch.cx + ch.w / 2 > r.x0 && ch.cx - ch.w / 2 < r.x1 && ch.cy > r.y0 && ch.cy - ch.h < r.y1) return true;
  return false;
}
function fitsAt(ch, x, y) { const ox = ch.cx, oy = ch.cy; ch.cx = x; ch.cy = y; const hit = boxHitsSolid(ch); ch.cx = ox; ch.cy = oy; return !hit; }
function escapeDist(ch, dx, dy, max) {   // how far you'd have to move in (dx,dy) to be clear, -1 if more than max
  const ox = ch.cx, oy = ch.cy; let r = -1;
  for (let d = 0.25; d <= (max || 24); d += 0.25) { ch.cx = ox + dx * d; ch.cy = oy + dy * d; if (!boxHitsSolid(ch)) { r = d; break; } }
  ch.cx = ox; ch.cy = oy; return r;
}
function charOnSpikes(ch) {
  const x0 = Math.floor((ch.cx - ch.w / 2) / TS), x1 = Math.floor((ch.cx + ch.w / 2) / TS), y = Math.floor((ch.cy - 0.5) / TS);
  for (let tx = x0; tx <= x1; tx++) if (tileAt(tx, y) === 4 && ch.cy > y * TS + 3) return true;
  return false;
}
function moveChar(ch, dt) {
  const S = ch.S || 1, fullH = (ch.quad ? 18 : ch.hunch ? 27 : 33) * S, lowH = ch.quad ? fullH : 20;
  // crouch / stand up (only if there's headroom)
  if (ch.wantCrouch && !ch.swim) { if (!ch.crouch) { ch.crouch = true; ch.h = lowH; } }
  else if (ch.crouch) { ch.h = fullH; if (boxHitsSolid(ch)) ch.h = lowH; else ch.crouch = false; }
  if (ch.onMover) { ch.cx += ch.onMover.dx; ch.cy += ch.onMover.dy; }
  const wd = waterDepth(ch); ch.swim = wd > ch.h * 0.55; ch.wet = wd > 0;
  if (ch.swim) {
    const tv = ch.swimUp ? -100 : ch.swimDown ? 90 : (wd > ch.h * 0.95 ? -30 : 12);
    ch.vy = approach(ch.vy, tv, 800 * dt);
    if (ch.wantJump && wd < ch.h * 0.85) { ch.vy = -(ch.jumpV || 280) * 0.8; ch.wantJump = false; }
  } else {
    // jump feathering: let go early for a short hop, hold for full height with a little hang at the top
    let g = CFG.gravity;
    if (ch.jumping) {
      if (ch.vy >= 0 || ch.onGround) ch.jumping = false;
      else if (ch.jumpHeld === false) g *= 2.7;
      else if (ch.jumpHeld && ch.vy > -55) g *= 0.6;
    }
    ch.vy = Math.min(ch.vy + g * dt, 520);
  }
  const limp = 1 - Math.min(0.45, ch.wounds.leg * 0.012), slow = ch.crouch ? 0.45 : ch.swim ? 0.6 : ch.wet ? 0.8 : 1;
  const want = (ch.stun > 0 ? 0 : ch.moveDir) * ch.speed * limp * slow, acc = ch.onGround || ch.swim ? 1500 : 650;
  const fast = !ch.onGround && !ch.swim && Math.abs(ch.vx) > Math.abs(want) && Math.sign(ch.vx) === Math.sign(want || ch.vx);
  ch.vx = approach(ch.vx, want, (fast ? 90 : (ch.moveDir === 0 && ch.onGround ? 1800 : acc)) * dt);
  if (ch.coyote > 0) ch.coyote -= dt;
  if (ch.wantJump && ch.stun <= 0 && !ch.crouch && !ch.swim && (ch.onGround || ch.coyote > 0)) { ch.vy = -(ch.jumpV || 280) * (1 - Math.min(0.05, ch.wounds.leg * 0.002)); ch.onGround = false; ch.coyote = 0; ch.wantJump = false; ch.jumping = true; }
  // X
  ch.cx += ch.vx * dt; ch.blockedX = false;
  if (boxHitsSolid(ch)) {
    let stepped = false;
    if (ch.onGround) { for (let s = 1; s <= 8; s++) { ch.cy -= 1; if (!boxHitsSolid(ch)) { stepped = true; ch.sy += s; break; } } if (!stepped) ch.cy += 8; }
    if (!stepped) { const dir = Math.sign(ch.vx) || 1; let n = 0; while (boxHitsSolid(ch) && n++ < 40) ch.cx -= dir * 0.25; ch.vx = 0; ch.blockedX = true; }
  }
  // Y
  ch.cy += ch.vy * dt;
  const was = ch.onGround; ch.onGround = false;
  if (boxHitsSolid(ch)) {
    // push out the shortest way: never shove someone up through a ceiling (or down through a floor)
    const y0 = ch.cy, mv = Math.abs(ch.vy * dt) + 1.5;
    const up = escapeDist(ch, 0, -1), dn = escapeDist(ch, 0, 1);
    let dir = 0;
    if (ch.vy > 0 && up >= 0 && up <= mv) dir = -1;
    else if (ch.vy < 0 && dn >= 0 && dn <= mv) dir = 1;
    else if (up >= 0 && (dn < 0 || up <= dn)) dir = -1;
    else if (dn >= 0) dir = 1;
    if (dir < 0) { ch.cy = y0 - up; if (ch.vy >= 0) { ch.onGround = true; if (ch.vy > 260 && !was) ch.landed = true; if (ch.vy > 470 && ch.isPlayer) { ch.wounds.leg += 8; hurtPlayerRaw(8); } } }
    else if (dir > 0) ch.cy = y0 + dn;
    else ch.cy = y0;
    ch.vy = 0;
  } else if (ch.vy >= 0) { ch.cy += 1; if (boxHitsSolid(ch)) ch.onGround = true; ch.cy -= 1; }
  ch.onMover = null;
  if (G.movers) for (const m of G.movers) {
    if (ch.cx < m.x - 2 || ch.cx > m.x + m.w + 2) continue;
    if (ch.vy >= 0 && ch.cy >= m.y - 2 && ch.cy <= m.y + 8) { ch.cy = m.y; ch.vy = 0; ch.onGround = true; ch.onMover = m; }
  }
  if (ch.onGround) ch.coyote = 0.09;
  // crates
  for (const b of G.boxes) {
    if (b.bx0 === undefined) continue;
    const cx0 = ch.cx - ch.w / 2, cx1 = ch.cx + ch.w / 2, cy0 = ch.cy - ch.h, cy1 = ch.cy;
    if (cx1 <= b.bx0 || cx0 >= b.bx1 || cy1 <= b.by0 || cy0 >= b.by1) continue;
    const penL = cx1 - b.bx0, penR = b.bx1 - cx0, penT = cy1 - b.by0, penB = b.by1 - cy0;
    if (penT < 8 && penT <= Math.min(penL, penR) + 4 && ch.vy >= 0 && fitsAt(ch, ch.cx, b.by0)) { ch.cy = b.by0; ch.vy = 0; ch.onGround = true; ch.coyote = 0.09; }
    else if (penB < penL && penB < penR && penB < 4 && !fitsAt(ch, ch.cx, ch.cy + penB)) { /* wedged between a crate and the floor: leave it */ }
    else if (penB < penL && penB < penR && penB < 4) { ch.cy += penB; ch.vy = Math.max(ch.vy, 0); }
    else {
      const s = penL < penR ? 1 : -1, pen = Math.min(penL, penR), before = b.parts[0].x;
      for (const p of b.parts) { p.x += s * pen; p.px += s * pen; }
      collideTiles(b.parts);
      const moved = (b.parts[0].x - before) * s, rem = Math.max(0, pen - moved);
      if (fitsAt(ch, ch.cx - s * rem, ch.cy)) ch.cx -= s * rem; ch.vx *= 0.7; bodyBounds(b, 3);
    }
  }
  // last resort: if anything above left us inside the map, go back to the last spot that was clear
  if (boxHitsSolid(ch)) {
    const ex = [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => [escapeDist(ch, dx, dy, 6), dx, dy]).filter(e => e[0] >= 0).sort((a, b) => a[0] - b[0])[0];
    if (ex) { ch.cx += ex[1] * ex[0]; ch.cy += ex[2] * ex[0]; }
    else if (ch.safeX !== undefined) { ch.cx = ch.safeX; ch.cy = ch.safeY; ch.vx = ch.vy = 0; }
  }
  if (!boxHitsSolid(ch)) { ch.safeX = ch.cx; ch.safeY = ch.cy; }
  if (charOnSpikes(ch)) { if (ch.alive) killChar(ch, 0, -160, true); }
}

function ik(ax, ay, tx, ty, l1, l2, s) {
  let dx = tx - ax, dy = ty - ay, d = Math.hypot(dx, dy); const maxd = l1 + l2 - 0.05;
  if (d > maxd) d = maxd; if (d < 0.8) d = 0.8;
  const base = Math.atan2(dy, dx), ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), A = Math.acos(ca) * s;
  return { x: ax + Math.cos(base + A) * l1, y: ay + Math.sin(base + A) * l1, ex: ax + Math.cos(base) * d, ey: ay + Math.sin(base) * d };
}
function setP(p, x, y) { p.px = p.x; p.py = p.y; p.x = x; p.y = y; }
function gunLocal(ch, lx, ly) {
  const f = ch.face, a = ch.aimDraw === undefined ? ch.aim : ch.aimDraw, c = Math.cos(a), s = Math.sin(a), yy = ly * f;
  return { x: ch.piv.x + c * lx - s * yy, y: ch.piv.y + s * lx + c * yy };
}

function poseChar(ch, dt) {
  if (!ch.alive) return;
  const p = ch.p; ch.t += dt;
  const ca = Math.cos(ch.aim);
  if (Math.abs(ca) > 0.04) ch.face = ca >= 0 ? 1 : -1;
  const f = ch.face;
  ch.sy *= 0.78; ch.flx *= 0.85; ch.fly *= 0.85; ch.recoil *= 0.8;
  const spd = Math.abs(ch.vx), moving = ch.onGround && spd > 10;
  ch.mv = approach(ch.mv, moving ? 1 : 0, dt * 9);
  if (moving) ch.walkPh += spd * dt * 0.17;
  const gy = ch.cy + ch.sy, bob = Math.abs(Math.sin(ch.walkPh)) * 1.2 * ch.mv, air = !ch.onGround && !ch.swim;
  const mode = ch.quad ? 'quad' : ch.rope ? 'rope' : ch.kneel ? 'kneel' : ch.crouch ? 'crouch' : ch.swim ? 'swim' : ch.hunch ? 'hunch' : 'stand';
  const pelvX = ch.cx, pelvY = mode === 'crouch' ? gy - 9 + bob * 0.5 : mode === 'kneel' ? gy - 9.5 : mode === 'quad' ? gy - 11 + bob * 0.6 + (air ? -2 : 0) : mode === 'hunch' ? gy - 15 + bob : gy - 17 + bob + (air ? 1.5 : 0);
  setP(p.pelv, pelvX, pelvY);
  const lean = mode === 'quad' ? f * 10 : mode === 'hunch' ? f * 5 : mode === 'crouch' ? f * 6 : mode === 'kneel' ? f * 1.5 : mode === 'swim' ? f * 3 : clamp(ch.vx * 0.01, -1.5, 1.5) + f * 0.6;
  const nx = pelvX + lean + ch.flx, ny = pelvY - (mode === 'quad' ? 1 : mode === 'hunch' ? 8 : mode === 'crouch' ? 7.5 : 10) + Math.sin(ch.t * 2.6) * 0.35 + ch.fly + (mode === 'kneel' ? 1 : 0);
  setP(p.neck, nx, ny);
  const aimUp = -Math.sin(ch.aim), ha = mode === 'quad' ? (f > 0 ? -0.75 : -Math.PI + 0.75) + (ch.attackT > 0 ? f * 0.4 : 0) : mode === 'hunch' ? -Math.PI / 2 + f * 0.7 : -Math.PI / 2 + f * 0.12 - f * clamp(aimUp * 0.45, -0.4, 0.5);
  setP(p.head, nx + Math.cos(ha) * 6, ny + Math.sin(ha) * 6);
  // legs
  const dirM = Math.sign(ch.vx) || 1;
  for (const s of ['N', 'F']) {
    const near = s === 'N', so = (near ? 3.2 : -2.6) * f, off = near ? 0 : Math.PI;
    let tx, ty;
    if (mode === 'quad') { tx = pelvX - f * 1 + dirM * 4 * Math.sin(ch.walkPh + off) * ch.mv + (air ? -f * 4 : 0); ty = gy - 1.2 - Math.max(0, Math.cos(ch.walkPh + off)) * 2.5 * ch.mv - (air ? 4 : 0); }
    else if (mode === 'crouch') { tx = pelvX + (near ? f * 3 : -f * 6) + dirM * 3 * Math.sin(ch.walkPh + off) * ch.mv; ty = gy - 1.2; }
    else if (mode === 'kneel') { tx = pelvX - f * (near ? 5 : 7); ty = gy - 1; }
    else if (mode === 'swim') { tx = pelvX - f * 5 + Math.sin(ch.t * 7 + off) * 2.5; ty = pelvY + 14 + Math.cos(ch.t * 7 + off) * 1.5; }
    else if (mode === 'rope') { tx = pelvX + (near ? 2 : -2) * f + clamp(-ch.vx * 0.03, -5, 5); ty = gy - 1 + (near ? 0 : -1); }
    else if (air) { tx = pelvX + so * 0.5 + clamp(ch.vx * 0.02, -3, 3); ty = gy - (ch.vy < 0 ? 8 : 5) - (near ? 0 : 1.5); if (ch.vy > 0) ty = gy - 3 - (near ? 0 : 1); }
    else { tx = pelvX + so + dirM * 5 * Math.sin(ch.walkPh + off) * ch.mv; ty = gy - 1.2 - Math.max(0, Math.cos(ch.walkPh + off)) * 3 * ch.mv; }
    if (near && ch.kickT > 0) { const u = Math.sin(Math.min(1, (0.28 - ch.kickT) / 0.1) * Math.PI / 2); tx = pelvX + f * 15 * u; ty = pelvY + 4 - 3 * u; }
    if (ch.stun > 0) { tx += Math.sin(ch.t * 20 + (near ? 0 : 2)) * 2; }
    const k = ik(pelvX, pelvY, tx, ty, 8, 9, -f);
    setP(p['knee' + s], k.x, k.y); setP(p['foot' + s], k.ex, k.ey);
  }
  // arms + gun
  const shx = nx, shy = ny + 1.5;
  const W = WEAPONS[(ch.wep && ch.wep.id) || 'rifle'], hold = W.hold, ca2 = Math.cos(ch.aim), sa2 = Math.sin(ch.aim);
  const shakeA = ch.wounds.arm > 0 ? Math.sin(ch.t * 9) * Math.min(0.05, ch.wounds.arm * 0.0012) : 0;
  ch.aimDraw = ch.aim + shakeA;
  ch.piv.x = nx + f * 1.5 + ca2 * hold - ca2 * ch.recoil; ch.piv.y = ny + 5.5 + sa2 * hold * 0.55 - sa2 * ch.recoil;
  ch.muz = gunLocal(ch, W.muzzle[0], W.muzzle[1]);
  let hN, hF;
  if (mode === 'quad') {
    const ph = ch.walkPh + 1.6, at = ch.attackT > 0;
    hN = { x: shx + f * (at ? 9 : 2) + dirM * 4 * Math.sin(ph) * ch.mv, y: at ? shy + 2 : gy - 1.2 - Math.max(0, Math.cos(ph)) * 2.5 * ch.mv };
    hF = { x: shx + f * (at ? 7 : 1) + dirM * 4 * Math.sin(ph + Math.PI) * ch.mv, y: at ? shy + 4 : gy - 1.2 - Math.max(0, Math.cos(ph + Math.PI)) * 2.5 * ch.mv };
    if (air) { hN = { x: shx + f * 8, y: shy + 3 }; hF = { x: shx + f * 7, y: shy + 5 }; }
  }
  else if (mode === 'rope') { const hx = pelvX, hy = gy - 31; hN = { x: hx + f * 0.5, y: hy }; hF = { x: hx - f * 0.5, y: hy - 2 }; }
  else if (mode === 'kneel') { hN = { x: shx + f * 3, y: shy + 9 }; hF = { x: shx + f * 1, y: shy + 10 }; }
  else if (ch.gun) { hN = gunLocal(ch, W.grip[0], W.grip[1]); hF = gunLocal(ch, W.support[0], W.support[1]); }
  else {
    const sw = Math.sin(ch.walkPh) * 5 * ch.mv, att = ch.attackT > 0 ? 1 : 0;
    hN = { x: shx + f * (att ? 11 : 2 + sw), y: shy + (att ? 1 + Math.sin(ch.t * 50) * 3 : 8) };
    hF = { x: shx + f * (att ? 9 : 2 - sw), y: shy + (att ? 5 - Math.sin(ch.t * 50) * 3 : 8) };
  }
  for (const s of ['N', 'F']) { const h = s === 'N' ? hN : hF, k = ik(shx, shy, h.x, h.y, 7, 7, f); setP(p['elb' + s], k.x, k.y); setP(p['hand' + s], k.ex, k.ey); }
  if (p.wing) setP(p.wing, nx - f * 9, ny - 11 + Math.sin(ch.t * 4) * 2);
  // tail rest pose (springs pull the physical tail towards this)
  let tx = pelvX - f * 3, ty = pelvY + 1; const wag = Math.sin(ch.t * 2.4) * (0.08 + 0.16 * ch.mv), lift = air ? 0.5 : ch.mv * 0.25;
  const angs = [-0.45, -1.0, -1.15, -0.8];
  for (let i = 0; i < 4; i++) { const a = angs[i] + lift + wag * (i + 1) * 0.5 + (mode === 'crouch' || mode === 'swim' ? 0.7 : mode === 'quad' ? 1.1 : mode === 'hunch' ? 0.4 : 0); tx -= f * Math.cos(a) * TAIL_SEG; ty -= Math.sin(a) * TAIL_SEG; ch.tailRest[i] = { x: tx, y: ty }; }
  const S = ch.S || 1;
  if (S !== 1) {
    const sc = q => { q.x = pelvX + (q.x - pelvX) * S; q.y = gy + (q.y - gy) * S; };
    for (const q of ch.parts) if (!q.tail && q.inv === 0) sc(q);
    sc(ch.piv); sc(ch.muz); for (const q of ch.tailRest) sc(q);
  }
}
function hurtRaw(ch, dmg) {
  if (!ch.alive) return; if (ch.isPlayer) { hurtPlayerRaw(dmg); return; }
  ch.hp -= dmg; ch.hurtT = 0.15; if (ch.hp <= 0) killChar(ch, rnd(-60, 60), -100);
}

/* ---------------- damage / death / gore ---------------- */
function activateRagdoll(ch) {
  ch.alive = false; ch.deadT = 0;
  for (const q of ch.parts) { q.inv = 1 / q.mass; q.g = 1; q.px = q.x - (q.x - q.px) / CFG.substeps; q.py = q.y - (q.y - q.py) / CFG.substeps; q.f = 0.35; }
  if (ch.gun) {
    ch.gun = false;
    const w = ch.wep || { id: 'rifle', mag: 10 }, ammo = ch.isPlayer ? 0 : w.mag + Math.round(WEAPONS[w.id].mag * rnd(0.3, 1.1));
    if (!ch.isPlayer) G.boxes.push(makeGunProp(ch.piv.x, ch.piv.y, ch.aim, ch.vx * 0.6, ch.vy * 0.6 - 40, w.id, ammo));
  }
}
function killChar(ch, kx, ky, silent) {
  if (!ch.alive) return;
  activateRagdoll(ch);
  for (const q of ch.parts) kick(q, kx || 0, ky || 0);
  ch.twitch = rnd(2.5, 5);
  if (ch.isPlayer) G.state = 'dead';
  else if (ch.boss) { G.stats.kills++; bossDied(ch); }
  else if (ch.ai && (ch.team === 'enemy' || ch.team === 'monster')) {
    G.stats.kills++; if (ch.team === 'monster') sfx.screech && sfx.screech();
    if (ch.carry === 'key') dropPickup('key', ch.p.pelv.x, ch.p.pelv.y);
    else if (Math.random() < 0.1) dropPickup('med', ch.p.pelv.x, ch.p.pelv.y);
  }
  bloodBurst(ch.p.neck.x, ch.p.neck.y, 10, 120);
  sfx.splat();
}
/* detach seg (and everything beyond it in its limb) at seg.a */
function cutAt(ch, seg) {
  if (seg.cut || seg === ch.torso) return;
  seg.cut = true;
  const old = seg.a, np = P(old.x, old.y, old.r, old.inv); np.px = old.px; np.py = old.py; np.body = ch; np.mass = old.mass; np.g = 1; np.f = 0.35; ch.parts.push(np);
  const S = new Set([seg.b]), q = [seg.b];
  while (q.length) { const cur = q.pop(); for (const c of ch.cons) { if (c.a === old || c.b === old) continue; const o = c.a === cur ? c.b : (c.b === cur ? c.a : null); if (o && !S.has(o) && o !== old) { S.add(o); q.push(o); } } }
  ch.cons = ch.cons.filter(c => {
    const ia = S.has(c.a), ib = S.has(c.b);
    if (ia === ib) return !(c.a === old && ib) && !(c.b === old && ia);
    const other = ia ? c.b : c.a, inner = ia ? c.a : c.b;
    if (other === old && inner === seg.b && c.min === undefined) { if (c.a === old) c.a = np; else c.b = np; return true; }
    return false;
  });
  seg.a = np; ch.stumps.push(old, np); ch.bleeders.push({ p: old, t: 3 }, { p: np, t: 2.5 });
  bloodBurst(old.x, old.y, 12, 150); sfx.splat();
}
function gibChar(ch) {
  if (ch.alive) killChar(ch, 0, -80);
  for (const s of ch.allSegs) if (s !== ch.torso && !s.cut && Math.random() < 0.85) cutAt(ch, s);
  ch.torso.hp = -1; ch.gibbed = true;
  const q = ch.p.pelv, g = ch.genome, cols = [g.fur, g.belly, '#8a1018', '#c42a38', g.fur2];
  for (let i = 0; i < 12; i++) { const a = rnd(0, TAU), v = rnd(60, 240); G.fx.push({ t: 'gib', x: q.x, y: q.y - 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, life: 99, c: pick(cols), s: Math.random() < 0.4 ? 3 : 2 }); }
  bloodBurst(q.x, q.y - 4, 30, 200);
  for (const p of ch.parts) kick(p, rnd(-120, 120), rnd(-200, -40));
}
function hurtChar(ch, seg, dmg, dx, dy, hx, hy, src) {
  bloodSpray(hx, hy, dx, dy, Math.min(14, 3 + dmg * 0.4), 90 + dmg * 3);
  sfx.splat();
  if (seg.part === 'tail') { seg.hp -= dmg; if (seg.hp <= 0 && ch.alive === false || seg.hp < -10) cutAt(ch, seg); return; }
  const wasAlive = ch.alive;
  const mult = seg.part === 'head' ? 3 : (seg.part === 'torso' ? 1 : 0.7), armor = ch.ai && ch.ai.T.armor && seg.part !== 'head' ? ch.ai.T.armor : 1;
  seg.hp -= dmg * (ch.isPlayer ? 0.5 : armor);
  if (wasAlive) {
    const real = dmg * mult * armor;
    ch.hp -= real; ch.hurtT = 0.15; ch.flx += dx * 1.2; ch.fly += dy * 1.2; ch.vx += dx * 25;
    if (seg.part === 'leg') ch.wounds.leg += dmg; else if (seg.part === 'arm') ch.wounds.arm += dmg;
    if (ch.ai) { ch.ai.alert = 5; ch.ai.lastSeen = { x: src ? src.cx : ch.cx, y: src ? src.cy : ch.cy }; alertRoom(ch.ai.room, 2); }
    if (ch.isPlayer) { G.hurtFlash = 0.25; G.stats.dmg += real; if (dmg >= 6 && Math.random() < 0.45) ch.bleed = Math.min(8, ch.bleed + 2.5); G.cam.shake = Math.max(G.cam.shake, 2); }
    if (ch.isPlayer && seg.hp <= 0 && seg.part !== 'torso' && seg.part !== 'head') seg.hp = 1;
    if (ch.hp <= 0 || (seg.hp <= 0 && seg.part !== 'torso' && !ch.boss)) {
      killChar(ch, dx * dmg * 14, dy * dmg * 14 - 40);
      if (seg.part === 'head' && Math.random() < 0.5) seg.hp = -1;
    }
  } else { kick(seg.b, dx * dmg * 12, dy * dmg * 12); kick(seg.a, dx * dmg * 6, dy * dmg * 6); }
  if (!ch.alive && seg.hp <= 0) { if (seg.part === 'torso') { if (seg.hp < -20) gibChar(ch); } else cutAt(ch, seg); }
}
function hurtPlayerRaw(dmg) { const pl = G.player; if (!pl.alive) return; pl.hp -= dmg; G.stats.dmg += dmg; G.hurtFlash = 0.25; sfx.splat(); if (pl.hp <= 0) killChar(pl, rnd(-80, 80), -120); }
function dropPickup(kind, x, y) {
  // find nearby safe floor (never above spikes) so drops can't be lost in a pit
  let tx = Math.floor(x / TS), ty = Math.floor(y / TS);
  for (let k = 0; k < 12; k++) {
    for (const dx of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) {
      const cx = tx + dx; let yy = clamp(ty - 2, 1, TH - 2);
      while (yy < TH - 1 && SOLID[tileAt(cx, yy)] !== 1 && tileAt(cx, yy) !== 4) yy++;
      if (tileAt(cx, yy) !== 4 && SOLID[tileAt(cx, yy)] === 1 && tileAt(cx, yy - 1) === 0) { G.pickups.push({ kind, x: (cx + 0.5) * TS, y: yy * TS, pop: 0.4 }); return; }
    }
    ty--;
  }
  G.pickups.push({ kind, x, y });
}
function alertRoom(room, t) { for (const c of G.chars) if (c.alive && c.ai && c.ai.room === room) c.ai.alert = Math.max(c.ai.alert, t); }

/* ---------------- kick / dropkick ---------------- */
function doKick(ch) {
  if (ch.kickCd > 0 || ch.stun > 0) return;
  const air = !ch.onGround, f = ch.face;
  ch.kickCd = 0.5; ch.kickT = 0.28; sfx.kick();
  if (air) { ch.vx = f * 190; ch.vy = Math.min(ch.vy, -40); }
  const hx0 = ch.cx + (f > 0 ? 2 : -22), hx1 = hx0 + 20, hy0 = ch.cy - 28, hy1 = ch.cy - 2, pow = air ? 1.6 : 1;
  let hit = false;
  for (const o of G.chars) {
    if (o === ch) continue;
    const q = o.alive ? { x: o.cx, y: o.cy - 16 } : o.p.pelv;
    if (q.x < hx0 || q.x > hx1 || q.y < hy0 - 6 || q.y > hy1 + 6) continue;
    hit = true;
    if (o.alive) {
      if (o.team === 'captive' || o.ally) continue;
      const heavy = o.ai && (o.ai.type === 'heavy' || o.boss);
      o.vx = f * (heavy ? 120 : 260) * pow; o.vy = -(heavy ? 60 : 150) * pow; o.onGround = false; o.stun = (heavy ? 0.35 : 0.9) * pow; o.hurtT = 0.2;
      o.hp -= 14 * pow; if (o.ai) { o.ai.alert = 5; alertRoom(o.ai.room, 2); }
      bloodSpray(q.x, q.y, f, -0.3, 6, 120);
      if (o.hp <= 0) killChar(o, f * 320 * pow, -180);
    } else for (const p of o.parts) kick(p, f * 340 * pow, -160);
  }
  for (const b of G.boxes) {
    if (b.bx0 === undefined || b.pinned) continue;
    const c = b.kind === 'gun' ? b.parts[0] : boxCenter(b);
    if (c.x < hx0 - 4 || c.x > hx1 + 4 || c.y < hy0 - 4 || c.y > hy1 + 6) continue;
    hit = true; for (const p of b.parts) kick(p, f * 300 * pow, -170);
  }
  if (hit) { G.cam.shake = Math.max(G.cam.shake, 2.5); sfx.thud(); }
}

/* ---------------- explosions ---------------- */
function explode(x, y, R, dmg) {
  G.cam.shake = Math.max(G.cam.shake, 7); sfx.boom(); explodeMachines(x, y, R, dmg);
  G.fx.push({ t: 'flash', x, y, life: 0.12, max: 0.12, s: R });
  for (let i = 0; i < 14; i++) G.fx.push({ t: 'smoke', x: x + rnd(-8, 8), y: y + rnd(-8, 8), vx: rnd(-30, 30), vy: rnd(-50, -5), life: rnd(0.5, 1.1), max: 1.1, s: rnd(3, 7) });
  for (let i = 0; i < 20; i++) { const a = rnd(0, TAU), v = rnd(80, 260); G.fx.push({ t: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.2, 0.5), c: pick(['#ffd34a', '#ff8a2a', '#fff2b0']) }); }
  const r = Math.ceil(R / TS);
  for (let ty = Math.floor(y / TS) - r; ty <= Math.floor(y / TS) + r; ty++) for (let tx = Math.floor(x / TS) - r; tx <= Math.floor(x / TS) + r; tx++) {
    if (tileAt(tx, ty) === 2 && Math.hypot((tx + 0.5) * TS - x, (ty + 0.5) * TS - y) <= R) {
      setTile(tx, ty, 0);
      for (let k = 0; k < 3; k++) G.fx.push({ t: 'chip', x: (tx + 0.5) * TS, y: (ty + 0.5) * TS, vx: rnd(-120, 120), vy: rnd(-180, -20), life: 3, c: pick(['#7b4a3a', '#5a3328', '#8f5a46']), s: 2 });
    }
  }
  for (const ch of G.chars) {
    if (ch.team === 'captive') continue;
    const q = ch.alive ? { x: ch.cx, y: ch.cy - 16 } : ch.p.pelv, d = Math.hypot(q.x - x, q.y - y);
    if (d > R * 1.6) continue;
    const f = 1 - d / (R * 1.6), nx = (q.x - x) / (d || 1), ny = (q.y - y) / (d || 1) - 0.4;
    const shield = rayClear(x, y, q.x, q.y) ? 1 : 0.15;
    if (ch.alive) {
      const damage = dmg * f * 1.5 * shield * (ch.isPlayer ? 0.5 : 1);
      if (ch.isPlayer) { G.hurtFlash = 0.3; G.stats.dmg += damage; }
      if (ch.hp - damage <= 0) { killChar(ch, nx * 300 * f, ny * 300 * f); if (f > 0.4 && shield === 1) gibChar(ch); }
      else { ch.hp -= damage; ch.vx += nx * 200 * f * shield; ch.vy -= 120 * f * shield; ch.hurtT = 0.2; ch.wounds.leg += damage * 0.3; if (ch.ai) { ch.ai.alert = 5; ch.stun = Math.max(ch.stun, 0.5 * f * shield); } }
    } else {
      if (f > 0.5 && !ch.gibbed) gibChar(ch);
      for (const p of ch.parts) kick(p, nx * 420 * f, ny * 420 * f);
    }
  }
  for (const b of G.boxes) {
    const c = b.kind === 'gun' ? b.parts[0] : boxCenter(b), d = Math.hypot(c.x - x, c.y - y);
    if (d > R * 1.6) continue; const f = 1 - d / (R * 1.6), nx = (c.x - x) / (d || 1), ny = (c.y - y) / (d || 1) - 0.3;
    if (b.pinned) continue;
    for (const p of b.parts) kick(p, nx * 330 * f, ny * 330 * f);
    if (b.kind === 'barrel' && b.fuse < 0 && d < R * 1.3) b.fuse = 0.1 + Math.random() * 0.1;
  }
}
