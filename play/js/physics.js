'use strict';
/* ==========================================================================
   PELTBREAKER — physics.js
   Tile world + Verlet particles/constraints. Ragdolls, crates, barrels and
   dropped guns are all "bodies": a list of particles + a list of constraints.
   ========================================================================== */
// tile ids: 0 air, 1 ground, 2 brick (destructible), 3 gate (solid), 4 spikes (deadly, not solid)
const SOLID = [0, 1, 1, 1, 0, 0, 1, 0];   // 6 = spinning fan (solid until stopped)
let TILES = null, TW = 0, TH = 0;
const SUBDT = 1 / (60 * CFG.substeps);

function tileAt(tx, ty) { if (tx < 0 || ty < 0 || tx >= TW || ty >= TH) return 1; return TILES[ty * TW + tx]; }
function isSolidAt(px, py) { return SOLID[tileAt(Math.floor(px / TS), Math.floor(py / TS))] === 1; }
function setTile(tx, ty, v) { if (tx < 0 || ty < 0 || tx >= TW || ty >= TH) return; TILES[ty * TW + tx] = v; if (typeof onTileChanged === 'function') onTileChanged(tx, ty); }

let PID = 0;
/* particle: pos, prev pos (verlet), radius, inverse mass (0 = pinned) */
function P(x, y, r, inv) { return { id: ++PID, x, y, px: x, py: y, r: r || 2.5, inv: inv === undefined ? 1 : inv, f: 0.3, g: 1, body: null, mass: 1 }; }
function link(a, b, len, limb, min, max) { return { a, b, len: len === undefined ? Math.hypot(a.x - b.x, a.y - b.y) : len, min, max, limb }; }
function kick(p, vx, vy) { p.px -= vx * SUBDT; p.py -= vy * SUBDT; }           // add velocity in px/s

function integrate(parts, h) {
  const g = CFG.gravity * h * h;
  for (const p of parts) {
    if (p.inv === 0) continue;
    const dm = p.damp || 0.996; let vx = (p.x - p.px) * dm, vy = (p.y - p.py) * dm;
    const sp = vx * vx + vy * vy;
    if (sp > 49) { const s = 7 / Math.sqrt(sp); vx *= s; vy *= s; }
    p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + g * p.g; p.hit = false;
  }
}

function solveCons(list) {
  for (let i = 0; i < list.length; i++) {
    const c = list[i], a = c.a, b = c.b, w = a.inv + b.inv;
    if (w === 0) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1e-6) continue;
    let target = c.len;
    if (c.min !== undefined) { if (d < c.min) target = c.min; else if (d > c.max) target = c.max; else continue; }
    const diff = (d - target) / d / w;
    a.x += dx * diff * a.inv; a.y += dy * diff * a.inv;
    b.x -= dx * diff * b.inv; b.y -= dy * diff * b.inv;
  }
}

/* circle vs tile grid, keeps velocity components along the surface (friction) */
function collideTiles(parts) {
  for (const p of parts) {
    if (p.inv === 0) continue;
    const r = p.r;
    const tx0 = Math.floor((p.x - r) / TS), tx1 = Math.floor((p.x + r) / TS), ty0 = Math.floor((p.y - r) / TS), ty1 = Math.floor((p.y + r) / TS);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const t = tileAt(tx, ty);
      if (t === 4) { const vx = p.x - p.px, vy = p.y - p.py; p.px = p.x - vx * 0.6; p.py = p.y - vy * 0.6; p.spike = true; continue; }
      if (SOLID[t] !== 1) continue;
      const bx0 = tx * TS, by0 = ty * TS, bx1 = bx0 + TS, by1 = by0 + TS;
      const cx = clamp(p.x, bx0, bx1), cy = clamp(p.y, by0, by1);
      const dx = p.x - cx, dy = p.y - cy, d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;
      let nx, ny, pen;
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2); nx = dx / d; ny = dy / d; pen = r - d;
        if (Math.abs(nx) > Math.abs(ny)) { if (SOLID[tileAt(tx + (nx > 0 ? 1 : -1), ty)] === 1) continue; }
        else { if (SOLID[tileAt(tx, ty + (ny > 0 ? 1 : -1))] === 1) continue; }
      } else {
        const l = p.x - bx0, rr = bx1 - p.x, tt = p.y - by0, bb = by1 - p.y, m = Math.min(l, rr, tt, bb);
        if (m === tt) { nx = 0; ny = -1; pen = tt + r; } else if (m === bb) { nx = 0; ny = 1; pen = bb + r; }
        else if (m === l) { nx = -1; ny = 0; pen = l + r; } else { nx = 1; ny = 0; pen = rr + r; }
      }
      const vx = p.x - p.px, vy = p.y - p.py;
      p.x += nx * pen; p.y += ny * pen;
      const vn = vx * nx + vy * ny;
      if (vn < 0) {
        const tvx = vx - vn * nx, tvy = vy - vn * ny, fr = p.f;
        p.px = p.x - (tvx * (1 - fr) - vn * nx * 0.12);
        p.py = p.y - (tvy * (1 - fr) - vn * ny * 0.12);
      }
      p.hit = true; if (ny < -0.5) p.floor = true;
    }
    if (G.solids) for (const s of G.solids) {
      if (p.x + r <= s.x0 || p.x - r >= s.x1 || p.y + r <= s.y0 || p.y - r >= s.y1) continue;
      const pl = p.x + r - s.x0, pr = s.x1 - (p.x - r), pt = p.y + r - s.y0, pb = s.y1 - (p.y - r), m = Math.min(pl, pr, pt, pb);
      const vx = p.x - p.px, vy = p.y - p.py;
      if (m === pt) { p.y -= pt; p.py = p.y - vy * -0.1; p.px = p.x - vx * 0.6; p.floor = true; }
      else if (m === pb) { p.y += pb; p.py = p.y; }
      else if (m === pl) { p.x -= pl; p.px = p.x; } else { p.x += pr; p.px = p.x; }
    }
  }
}

/* soft particle-particle collisions between *different* bodies (spatial hash) */
function collideBodyPairs(bodies) {
  const grid = new Map(), CS = 8, list = [];
  for (const b of bodies) {
    if (b.noCollide) continue;
    for (const p of b.parts) {
      if (p.inv === 0) continue;
      list.push(p);
      const key = (Math.floor(p.x / CS) + 2000) * 8192 + (Math.floor(p.y / CS) + 2000);
      let arr = grid.get(key); if (!arr) { arr = []; grid.set(key, arr); } arr.push(p);
    }
  }
  for (const p of list) {
    const cx = Math.floor(p.x / CS) + 2000, cy = Math.floor(p.y / CS) + 2000;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const arr = grid.get((cx + ox) * 8192 + (cy + oy)); if (!arr) continue;
      for (const q of arr) {
        if (q.id <= p.id || q.body === p.body) continue;
        const dx = q.x - p.x, dy = q.y - p.y, rr = p.r + q.r, d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 < 1e-8) continue;
        const d = Math.sqrt(d2), pen = (rr - d) * 0.5, w = p.inv + q.inv;
        const nx = dx / d, ny = dy / d, wp = p.inv / w, wq = q.inv / w;
        p.x -= nx * pen * wp * 1.2; p.y -= ny * pen * wp * 1.2;
        q.x += nx * pen * wq * 1.2; q.y += ny * pen * wq * 1.2;
      }
    }
  }
}

function bodyBounds(b, pad) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of b.parts) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
  b.bx0 = x0 - pad; b.by0 = y0 - pad; b.bx1 = x1 + pad; b.by1 = y1 + pad;
}

/* line of sight through solid tiles */
function rayClear(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy), n = Math.ceil(d / 3);
  for (let i = 1; i < n; i++) { if (isSolidAt(x0 + dx * i / n, y0 + dy * i / n)) return false; }
  return true;
}
