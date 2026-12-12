'use strict';
/* ==========================================================================
   PELTBREAKER — fx.js
   Blood, gibs, sparks, smoke, tracers, hitscan bullets, grenades, sound.
   Blood that hits a wall is stamped permanently into G.blood (an offscreen
   canvas the size of the level).
   ========================================================================== */
const sfx = (() => {
  let ac = null, master = null, nb = null, last = {};
  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.35; master.connect(ac.destination);
      nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ac = null; }
  }
  function ok(name, gap) { if (!ac) return false; const t = performance.now(); if (last[name] && t - last[name] < gap) return false; last[name] = t; return true; }
  function noise(dur, freq, q, gain, type) {
    const s = ac.createBufferSource(); s.buffer = nb; s.playbackRate.value = rnd(0.8, 1.2);
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); g.gain.setValueAtTime(gain, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(); s.stop(ac.currentTime + dur);
  }
  function tone(f0, f1, dur, gain, type) {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, ac.currentTime); o.frequency.exponentialRampToValueAtTime(f1, ac.currentTime + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(gain, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    o.connect(g); g.connect(master); o.start(); o.stop(ac.currentTime + dur);
  }
  return {
    init,
    shot(kind, enemy) {
      if (!ok('shot' + (enemy ? 'e' : ''), enemy ? 50 : 30)) return; const v = enemy ? 0.5 : 1;
      if (kind === 'shotgun') { noise(0.22, 900, 0.7, 0.5 * v, 'lowpass'); tone(110, 40, 0.18, 0.3 * v, 'square'); }
      else if (kind === 'magnum') { noise(0.25, 1200, 0.8, 0.5 * v, 'lowpass'); tone(160, 30, 0.2, 0.32 * v, 'sawtooth'); }
      else if (kind === 'pistol') { noise(0.08, 2200, 1, 0.3 * v, 'bandpass'); tone(260, 70, 0.07, 0.18 * v, 'square'); }
      else if (kind === 'smg') { noise(0.06, 3000, 1, 0.22 * v, 'bandpass'); tone(220, 80, 0.05, 0.12 * v, 'square'); }
      else { noise(0.1, 2400, 1, 0.3 * v, 'bandpass'); tone(190, 45, 0.09, 0.2 * v, 'square'); }
    },
    empty() { if (ok('empty', 120)) tone(1400, 1200, 0.03, 0.08, 'square'); },
    reload() { if (ok('reload', 100)) { tone(500, 300, 0.05, 0.1, 'square'); setTimeout(() => ac && tone(700, 600, 0.04, 0.1, 'square'), 90); } },
    kick() { if (ok('kick', 80)) noise(0.08, 500, 1, 0.18, 'lowpass'); },
    thud() { if (ok('thud', 80)) { tone(90, 40, 0.12, 0.35, 'sine'); noise(0.1, 300, 1, 0.3, 'lowpass'); } },
    door() { if (ok('door', 150)) { noise(0.35, 400, 1, 0.25, 'lowpass'); tone(80, 140, 0.3, 0.12, 'sawtooth'); } },
    denied() { if (ok('denied', 250)) { tone(220, 200, 0.12, 0.14, 'square'); setTimeout(() => ac && tone(160, 150, 0.16, 0.14, 'square'), 130); } },
    beep(hi) { if (ok('beep', 60)) tone(hi ? 1320 : 880, hi ? 1320 : 880, 0.06, 0.1, 'square'); },
    boing() { if (ok('boing', 200)) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(180, ac.currentTime); o.frequency.exponentialRampToValueAtTime(720, ac.currentTime + 0.12); o.frequency.exponentialRampToValueAtTime(260, ac.currentTime + 0.4); g.gain.setValueAtTime(0.22, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.45); o.connect(g); g.connect(master); o.start(); o.stop(ac.currentTime + 0.45); } },
    growl() { if (ok('growl', 500)) { tone(90, 60, 0.5, 0.18, 'sawtooth'); noise(0.4, 300, 2, 0.12, 'lowpass'); } },
    screech() { if (ok('screech', 300)) { tone(900, 1700, 0.18, 0.08, 'sawtooth'); noise(0.15, 2500, 3, 0.1, 'bandpass'); } },
    spit() { if (ok('spit', 120)) noise(0.12, 1200, 2, 0.16, 'bandpass'); },
    wind() { if (ok('wind', 500)) noise(2.5, 500, 0.5, 0.2, 'lowpass'); },
    win() { if (ok('win', 500)) { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => ac && tone(f, f, 0.18, 0.13, 'triangle'), i * 110)); } },
    boom() { if (ok('boom', 60)) { noise(0.6, 350, 1, 0.8, 'lowpass'); tone(90, 28, 0.55, 0.6, 'sawtooth'); } },
    splat() { if (ok('splat', 45)) { noise(0.07, 700 + Math.random() * 500, 2, 0.2, 'lowpass'); tone(120, 60, 0.06, 0.1, 'sine'); } },
    click() { if (ok('click', 80)) tone(900, 500, 0.03, 0.1, 'square'); },
    open() { if (ok('open', 200)) { tone(120, 200, 0.4, 0.15, 'sawtooth'); } },
    pickup() { if (ok('pick', 100)) { tone(500, 900, 0.12, 0.15, 'triangle'); } },
  };
})();

/* ---------------- blood ---------------- */
function stampBlood(x, y, n) {
  const c = G.bctx; if (!c) return;
  for (let i = 0; i < (n || 1); i++) {
    const px = Math.floor(x + (i ? rnd(-2, 2) : 0)), py = Math.floor(y + (i ? rnd(-2, 2) : 0));
    if (!isSolidAt(px, py)) continue;
    c.fillStyle = pick(CFG.blood); c.fillRect(px, py, 1, 1);
    if (Math.random() < 0.3) c.fillRect(px, py + (isSolidAt(px, py + 1) ? 0 : 1), 1, 1);
  }
}
function bloodSpray(x, y, dx, dy, n, spd) {
  for (let i = 0; i < n; i++) {
    const a = Math.atan2(dy, dx) + rnd(-0.7, 0.7), v = spd * rnd(0.2, 1);
    G.fx.push({ t: 'blood', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 1.5, c: pick(CFG.blood), s: Math.random() < 0.25 ? 2 : 1 });
  }
}
function bloodBurst(x, y, n, spd) {
  for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(20, spd); G.fx.push({ t: 'blood', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 1.8, c: pick(CFG.blood), s: Math.random() < 0.3 ? 2 : 1 }); }
}

function updateFx(dt) {
  const fx = G.fx;
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.life -= dt; let dead = f.life <= 0;
    switch (f.t) {
      case 'blood': {
        f.vy += 520 * dt; const nx = f.x + f.vx * dt, ny = f.y + f.vy * dt;
        if (isSolidAt(nx, ny)) { stampBlood(nx, ny, 3); dead = true; } else { f.x = nx; f.y = ny; }
        break;
      }
      case 'spark': f.vy += 300 * dt; f.x += f.vx * dt; f.y += f.vy * dt; break;
      case 'smoke': f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.96; f.vy *= 0.97; break;
      case 'text': f.y += (f.vy || 0) * dt; break;
      case 'bubble': f.y += f.vy * dt; f.x += Math.sin(f.life * 9) * 0.3; if (!waterAt(f.x, f.y)) dead = true; break;
      case 'wind': f.y += f.vy * dt; break;
      case 'casing': case 'gib': case 'chip': {
        f.vy += 600 * dt;
        let nx = f.x + f.vx * dt, ny = f.y + f.vy * dt;
        if (isSolidAt(nx, f.y)) { f.vx *= -0.35; nx = f.x; }
        if (isSolidAt(nx, ny)) { if (f.vy > 0) { f.vx *= 0.6; f.rest = (f.rest || 0) + 1; } f.vy *= -0.3; if (Math.abs(f.vy) < 20) f.vy = 0; ny = f.y; }
        f.x = nx; f.y = ny;
        if (f.t === 'gib' && (Math.abs(f.vx) > 20 || Math.abs(f.vy) > 20) && Math.random() < 0.25) G.fx.push({ t: 'blood', x: f.x, y: f.y, vx: rnd(-20, 20), vy: rnd(-20, 10), life: 1, c: pick(CFG.blood), s: 1 });
        break;
      }
    }
    if (dead) { fx[i] = fx[fx.length - 1]; fx.pop(); }
  }
  if (fx.length > CFG.maxFx) { let rem = fx.length - CFG.maxFx; for (let i = 0; i < fx.length && rem > 0; i++) if (fx[i].t === 'gib' || fx[i].t === 'chip') { fx.splice(i, 1); i--; rem--; } }
}

/* ---------------- bullets ---------------- */
function segDist(px, py, a, b) {
  const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy;
  let t = l2 > 0 ? ((px - a.x) * vx + (py - a.y) * vy) / l2 : 0; t = clamp(t, 0, 1);
  return Math.hypot(px - (a.x + vx * t), py - (a.y + vy * t));
}
function segHit(ch, x, y) {
  let best = null, bd = 1e9;
  for (const s of ch.allSegs) { const d = segDist(x, y, s.a, s.b) - s.r; if (d < 0 && d < bd) { bd = d; best = s; } }
  return best;
}
function impactTile(x, y, tx, ty, dx, dy) {
  for (let i = 0; i < 4; i++) G.fx.push({ t: 'spark', x, y, vx: -dx * rnd(30, 120) + rnd(-80, 80), vy: -dy * rnd(30, 120) + rnd(-80, 40), life: rnd(0.1, 0.3), c: pick(['#ffe27a', '#fff', '#ffb040']) });
}
/* returns true if it hit a character */
function hitscan(ox, oy, ang, range, shooter, dmg, tcol, pierce) {
  const dx = Math.cos(ang), dy = Math.sin(ang), step = 1.5; let x = ox, y = oy, d = 0, hitCh = false, left = pierce || 0;
  const enemyShot = shooter.team !== 'player', skip = new Set();
  if (shooter.kind === 'char' && rayBlockedStart(shooter, ox, oy)) { G.fx.push({ t: 'spark', x: ox, y: oy, vx: rnd(-40, 40), vy: rnd(-40, 0), life: 0.15, c: '#ffe27a' }); return false; }
  loop: for (d = 0; d < range; d += step) {
    x += dx * step; y += dy * step;
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    if (SOLID[tileAt(tx, ty)] === 1) { impactTile(x - dx, y - dy, tx, ty, dx, dy); break; }
    if (!enemyShot) for (const T of G.targets) if (!T.hit && Math.hypot(T.x - x, T.y - y) < 4.5) { hitTarget(T); break loop; }
    for (const b of G.boxes) {
      if (b.bx0 === undefined || x < b.bx0 - 1 || x > b.bx1 + 1 || y < b.by0 - 1 || y > b.by1 + 1) continue;
      if (b.kind === 'gun') continue;
      if (pointInBox(b, x, y)) {
        impactTile(x, y, 0, 0, dx, dy); if (!b.pinned) for (const p of b.parts) kick(p, dx * 40, dy * 40);
        if (b.kind === 'barrel') { b.hp -= dmg; if (b.hp <= 0 && b.fuse < 0) b.fuse = 0.08; }
        break loop;
      }
    }
    if (hitMachines(x, y, dmg, shooter)) break loop;
    for (const ch of G.chars) {
      if (ch === shooter || !ch.bb || skip.has(ch) || ch.team === 'captive') continue;
      if (ch.alive && ch.team === shooter.team) continue;
      if (enemyShot && !ch.alive) continue;
      if (x < ch.bb.x0 || x > ch.bb.x1 || y < ch.bb.y0 || y > ch.bb.y1) continue;
      const seg = segHit(ch, x, y);
      if (seg) {
        hurtChar(ch, seg, dmg, dx, dy, x, y, shooter); if (ch.alive || ch.deadT < 0.05) hitCh = true;
        if (left-- > 0 && ch !== G.player) { skip.add(ch); dmg *= 0.7; continue; }
        break loop;
      }
    }
  }
  G.fx.push({ t: 'tracer', x: ox, y: oy, x2: x, y2: y, life: 0.05, c: tcol });
  return hitCh;
}
/* muzzle inside a wall (pressed against it): the shot goes nowhere */
function rayBlockedStart(ch, x, y) { return isSolidAt(x, y) || !rayClear(ch.cx, ch.cy - 24, x, y); }
function fireGun(ch, W, spread, dmg, tcol) {
  const m = ch.muz; let hit = false;
  for (let i = 0; i < (W.pellets || 1); i++) { const ang = ch.aim + rnd(-spread, spread) * (W.pellets > 1 ? 1 : 1); if (hitscan(m.x, m.y, ang, W.range * (W.pellets > 1 ? rnd(0.7, 1) : 1), ch, dmg, tcol, W.pierce)) hit = true; }
  ch.recoil = W.recoil;
  G.fx.push({ t: 'flash', x: m.x + Math.cos(ch.aim) * 2, y: m.y + Math.sin(ch.aim) * 2, life: 0.045, max: 0.045, s: W.pellets > 1 || W.id === 'magnum' ? 4 : 2.5 });
  if (W.eject) { const e = gunLocal(ch, W.eject[0], W.eject[1]); G.fx.push({ t: 'casing', x: e.x, y: e.y, vx: -ch.face * rnd(20, 60) + rnd(-10, 10), vy: rnd(-120, -60), life: 2.5, c: W.pellets > 1 ? '#c03028' : '#d8b04a', s: 1 }); }
  sfx.shot(W.snd, !ch.isPlayer);
  if (ch.boss) G.cam.shake = Math.max(G.cam.shake, 0.6);
  if (ch.isPlayer) { G.cam.shake = Math.max(G.cam.shake, W.shake); G.stats.shots++; if (hit) G.stats.hits++; G.noise = 1; }
  return hit;
}

/* ---------------- grenades ---------------- */
function throwNade(ch, tx, ty) {
  const dx = tx - ch.cx, dy = ty - (ch.cy - 26), d = Math.hypot(dx, dy) || 1, v = clamp(d * 2.2, 120, 330);
  G.nades.push({ x: ch.cx + ch.face * 4, y: ch.cy - 28, vx: dx / d * v + ch.vx * 0.3, vy: dy / d * v - 40, fuse: 1.7 });
}
function acidSplash(x, y) {
  sfx.spit && sfx.spit();
  for (let i = 0; i < 18; i++) G.fx.push({ t: 'blood', x, y: y - 2, vx: rnd(-80, 80), vy: rnd(-120, -10), life: 1.2, c: pick(['#8ae030', '#5aa018', '#b8ff5a']), s: Math.random() < 0.3 ? 2 : 1 });
  for (const c of G.chars) if (c.alive && !c.monster && c.team !== 'captive' && Math.hypot(c.cx - x, c.cy - 14 - y) < 20) {
    if (c.isPlayer) { hurtPlayerRaw(10 * (1 + 0.04 * G.n)); c.bleed = Math.min(8, c.bleed + 1.5); popText('ACID!', c); } else hurtRaw(c, 10);
  }
}
function updateNades(dt) {
  for (let i = G.nades.length - 1; i >= 0; i--) {
    const n = G.nades[i]; n.fuse -= dt; n.vy += CFG.gravity * dt;
    let nx = n.x + n.vx * dt, ny = n.y + n.vy * dt;
    if (isSolidAt(nx, n.y)) { n.vx *= -0.5; nx = n.x; }
    if (isSolidAt(nx, ny)) { if (n.vy > 0) n.vx *= 0.7; n.vy *= -0.45; if (Math.abs(n.vy) < 30) n.vy = 0; ny = n.y; }
    if (n.acid) {
      let hit = isSolidAt(n.x + n.vx * dt, n.y + n.vy * dt) || n.fuse <= 0;
      for (const c of G.chars) if (c.alive && !c.monster && c.team !== 'captive' && Math.abs(c.cx - nx) < 6 && ny > c.cy - c.h && ny < c.cy) hit = true;
      if (hit) { acidSplash(nx, ny); G.nades.splice(i, 1); continue; }
      n.x += n.vx * dt; n.y += n.vy * dt; if (Math.random() < 0.5) G.fx.push({ t: 'spark', x: n.x, y: n.y, vx: rnd(-10, 10), vy: rnd(-10, 10), life: 0.25, c: '#9aff3a' });
      continue;
    }
    n.x = nx; n.y = ny;
    if (n.fuse <= 0) { explode(n.x, n.y, 40, 140); G.nades.splice(i, 1); }
  }
}
