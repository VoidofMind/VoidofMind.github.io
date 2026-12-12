'use strict';
/* ==========================================================================
   PELTBREAKER — sprites.js   (v3: authored-upright pixel art)
   Every body part is drawn with the PX builder in a natural pose: upright,
   facing RIGHT, with its joint (pivot) at (0,0) and the limb running DOWN
   (+y) — or UP for the head and wings. PX then auto-shades (light from the
   top-front), outlines, and rotates the result into the convention the
   ragdoll renderer expects (limb along +x, front on -y).

   Units: 1 art px = 0.5 world px (characters are drawn at half scale).
   Rig lengths in art px: neck->head 12, torso 20, thigh 16, shin 18,
   upper arm 14, forearm 14, tail segment 12.
   ========================================================================== */
const OL = '#0d0d12';

function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return { c, x, w, h, ax: 0, ay: 0 }; }
function rect(x, X, Y, W, H, col) { x.fillStyle = col; x.fillRect(X, Y, W, H); }

/* tags decide shading/pattern behaviour */
const T_FUR = 1, T_BELLY = 2, T_CLOTH = 3, T_DARK = 4, T_FLAT = 5, T_TRIM = 6, T_EYE = 7, T_METAL = 8;

class PX {
  constructor(R) { this.R = R; this.W = R * 2; this.col = new Array(this.W * this.W).fill(null); this.tag = new Uint8Array(this.W * this.W); this.clip = 0; }
  i(x, y) { x = Math.round(x) + this.R; y = Math.round(y) + this.R; return (x < 0 || y < 0 || x >= this.W || y >= this.W) ? -1 : y * this.W + x; }
  get(x, y) { const i = this.i(x, y); return i < 0 ? null : this.col[i]; }
  tg(x, y) { const i = this.i(x, y); return i < 0 ? 0 : this.tag[i]; }
  set(x, y, c, t) {
    const i = this.i(x, y); if (i < 0) return;
    if (this.clip && (this.col[i] === null || (this.clip > 0 && this.tag[i] !== this.clip))) return;
    this.col[i] = c; if (t) this.tag[i] = t;
  }
  each(x0, y0, x1, y1, fn) { for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) fn(x, y); }
  rect(x, y, w, h, c, t) { for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) this.set(x + k, y + j, c, t); return this; }
  pix(x, y, c, t) { this.set(x, y, c, t); return this; }
  ell(cx, cy, rx, ry, c, t) { this.each(cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1, (x, y) => { const a = (x - cx) / (rx + 0.35), b = (y - cy) / (ry + 0.35); if (a * a + b * b <= 1) this.set(x, y, c, t); }); return this; }
  /* capsule from (x0,y0) radius r0 to (x1,y1) radius r1; jag adds a fluffy ragged edge */
  cap(x0, y0, r0, x1, y1, r1, c, t, jag, seed) {
    const vx = x1 - x0, vy = y1 - y0, l2 = vx * vx + vy * vy || 1, m = Math.max(r0, r1) + (jag || 0) + 1;
    this.each(Math.min(x0, x1) - m, Math.min(y0, y1) - m, Math.max(x0, x1) + m, Math.max(y0, y1) + m, (x, y) => {
      let u = ((x - x0) * vx + (y - y0) * vy) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u;
      const d = Math.hypot(x - (x0 + vx * u), y - (y0 + vy * u));
      let r = r0 + (r1 - r0) * u;
      if (jag) r += jag * (((hash2(x * 3 + (seed || 0), y * 5) & 255) / 255) - 0.35) * (1 - Math.abs(u - 0.5));
      if (d <= r + 0.15) this.set(x, y, c, t);
    });
    return this;
  }
  poly(pts, c, t) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    this.each(x0, y0, x1, y1, (x, y) => {
      let ins = false; const px = x, py = y;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > py) !== (b[1] > py) && px < (b[0] - a[0]) * (py - a[1]) / (b[1] - a[1]) + a[0]) ins = !ins; }
      if (ins) this.set(x, y, c, t);
    });
    return this;
  }
  line(x0, y0, x1, y1, c, t) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let s = 0; s <= n; s++) this.set(Math.round(x0 + (x1 - x0) * s / n), Math.round(y0 + (y1 - y0) * s / n), c, t); return this; }
  /* zig-zag tuft: spikes of length len pointing along (dx,dy) from a baseline a->b */
  tuft(ax, ay, bx, by, dx, dy, n, len, c, t) {
    for (let k = 0; k < n; k++) {
      const u0 = k / n, u1 = (k + 1) / n, um = (u0 + u1) / 2, L = len * (0.7 + 0.3 * ((k * 7) % 3) / 2);
      this.poly([[ax + (bx - ax) * u0, ay + (by - ay) * u0], [ax + (bx - ax) * u1, ay + (by - ay) * u1], [ax + (bx - ax) * um + dx * L, ay + (by - ay) * um + dy * L]], c, t);
    }
    return this;
  }
  specks(x0, y0, x1, y1, n, k, seed) {
    for (let s = 0; s < n; s++) { const h = hash2(seed + s * 13, s * 7 + 3), x = x0 + (h % (x1 - x0 + 1)), y = y0 + ((h >> 8) % (y1 - y0 + 1)); const c = this.get(x, y); if (c && this.tg(x, y) === T_FUR) this.set(x, y, shade(c, k)); }
    return this;
  }
  /* auto shading by silhouette: lit from top-front (+x, -y) */
  shade() {
    const W = this.W, src = this.col.slice(), E = (x, y) => (x < 0 || y < 0 || x >= W || y >= W) ? true : src[y * W + x] === null;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, c = src[i]; if (c === null) continue; const t = this.tag[i]; if (t === T_FLAT || t === T_EYE) continue;
      let k = 1;
      if (E(x, y - 1)) k = t === T_METAL ? 1.5 : 1.22; else if (E(x + 1, y) || E(x + 1, y - 1)) k = 1.1;
      if (E(x, y + 1)) k = 0.7; else if (E(x - 1, y)) k = 0.78; else if (E(x - 2, y) || E(x, y + 2)) k = Math.min(k, 0.9);
      if (k !== 1) this.col[i] = shade(c, k);
    }
    return this;
  }
  outline(col) {
    const W = this.W, src = this.col.slice(), F = (x, y) => x >= 0 && y >= 0 && x < W && y < W && src[y * W + x] !== null;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (src[y * W + x] === null && (F(x - 1, y) || F(x + 1, y) || F(x, y - 1) || F(x, y + 1))) { this.col[y * W + x] = col || OL; this.tag[y * W + x] = T_FLAT; }
    return this;
  }
  /* mode: 'down' limb, 'up' limb, 'flat' (no rotation); k darkens (far-side parts) */
  toSprite(mode, k) {
    const W = this.W, R = this.R; let x0 = W, y0 = W, x1 = -1, y1 = -1;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (this.col[y * W + x] !== null) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) { const s = mk(1, 1); return s; }
    const map = mode === 'flat' ? (X, Y) => [X, Y] : mode === 'up' ? (X, Y) => [-Y, -X] : (X, Y) => [Y, -X];
    let sx0 = 1e9, sy0 = 1e9, sx1 = -1e9, sy1 = -1e9;
    for (const [X, Y] of [[x0 - R, y0 - R], [x1 - R, y0 - R], [x0 - R, y1 - R], [x1 - R, y1 - R]]) { const [a, b] = map(X, Y); sx0 = Math.min(sx0, a); sy0 = Math.min(sy0, b); sx1 = Math.max(sx1, a); sy1 = Math.max(sy1, b); }
    const s = mk(sx1 - sx0 + 1, sy1 - sy0 + 1), img = s.x.createImageData(s.w, s.h), d = img.data;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let c = this.col[y * W + x]; if (c === null) continue;
      if (k && k !== 1 && c !== OL && this.tag[y * W + x] !== T_EYE) c = shade(c, k);
      const [a, b] = map(x - R, y - R), o = ((b - sy0) * s.w + (a - sx0)) * 4, rgb = hex2rgb(c);
      d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = 255;
    }
    s.x.putImageData(img, 0, 0); s.ax = -sx0; s.ay = -sy0;
    return s;
  }
}

/* ---- fur patterns (applied to T_FUR pixels only) ---------------------- */
function furPattern(p, g, x0, y0, x1, y1, seed, part) {
  const pc = g.patCol; p.clip = T_FUR;
  if (g.pattern === 'stripes') { for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) if (((y + Math.floor(x * 0.35) + 64) % 6) < 2) p.set(x, y, pc); }
  else if (g.pattern === 'spots') { const n = Math.max(2, Math.round((x1 - x0) * (y1 - y0) / 30)); for (let s = 0; s < n; s++) { const h = hash2(seed + s * 31, s + 5); const cx = x0 + (h % Math.max(1, x1 - x0)), cy = y0 + ((h >> 9) % Math.max(1, y1 - y0)); p.ell(cx, cy, 1 + ((h >> 3) & 1), 1, pc); } }
  else if (g.pattern === 'glow' && part !== 'head') { p.clip = -1; p.clip = T_FUR; for (let y = Math.floor(y0); y <= y1; y++) { p.set(-1, y, mixc(pc, '#ffffff', 0.35), T_FLAT); p.set(0, y, pc, T_FLAT); } }
  p.clip = 0;
}

/* ---- head ------------------------------------------------------------- */
function earShape(p, g, dx, dy, k, far) {
  const c = shade(g.earCol || g.fur, k), inn = shade(g.earIn, k), t = T_FUR;
  switch (g.ear) {
    case 'wolf': p.poly([[-5 + dx, -16 + dy], [4 + dx, -18 + dy], [0 + dx, -30 + dy]], c, t); p.poly([[-2 + dx, -17 + dy], [2 + dx, -18 + dy], [0 + dx, -26 + dy]], inn, T_FLAT); break;
    case 'fox': p.poly([[-4 + dx, -16 + dy], [4 + dx, -18 + dy], [1 + dx, -31 + dy]], c, t); p.poly([[-2 + dx, -17 + dy], [2 + dx, -18 + dy], [1 + dx, -27 + dy]], inn, T_FLAT); p.pix(1 + dx, -31 + dy, shade(g.fur2, k), T_FLAT); p.pix(1 + dx, -30 + dy, shade(g.fur2, k), T_FLAT); break;
    case 'fennec': p.poly([[-6 + dx, -15 + dy], [5 + dx, -18 + dy], [3 + dx, -36 + dy]], c, t); p.poly([[-3 + dx, -17 + dy], [3 + dx, -18 + dy], [2 + dx, -31 + dy]], inn, T_FLAT); break;
    case 'bat': p.poly([[-6 + dx, -15 + dy], [5 + dx, -18 + dy], [7 + dx, -31 + dy], [1 + dx, -28 + dy]], c, t); p.poly([[-3 + dx, -17 + dy], [3 + dx, -18 + dy], [5 + dx, -27 + dy], [1 + dx, -25 + dy]], inn, T_FLAT); break;
    case 'horn': p.cap(-2 + dx, -17 + dy, 2.2, -7 + dx, -24 + dy, 1.6, c, T_METAL); p.cap(-7 + dx, -24 + dy, 1.6, -13 + dx, -26 + dy, 0.6, c, T_METAL); if (!far) p.poly([[-1 + dx, -16 + dy], [4 + dx, -17 + dy], [2 + dx, -21 + dy]], shade(g.fur2, k), t); break;
    case 'none': break;
    default: p.ell(-1 + dx, -20 + dy, 4, 4, c, t); p.ell(-1 + dx, -20 + dy, 2, 2, inn, T_FLAT);
  }
}
function mkHead(g, seed) {
  const p = new PX(48), fur = g.fur, bel = g.belly, f2 = g.fur2;
  earShape(p, g, -5, 1, 0.72, true);                                            // far ear
  if (g.hair) p.tuft(-8, -17, 2, -20, -0.2, -1, 4, 6, shade(g.hair, 0.8), T_FUR);
  p.cap(0, 2, 4.6, 0, -9, 5, fur, T_FUR);                                         // neck
  p.ell(0, -13, 7.6, 7, fur, T_FUR);                                              // skull
  p.tuft(-6, -9, 1, -5, -0.3, 1, 3, 3, fur, T_FUR);                               // cheek/jaw fluff
  p.tuft(1, -9, 4, 1, 0.9, 0.25, 3, 3.5, bel, T_BELLY);                           // neck ruff (front)
  // muzzle
  const sn = g.snout, ml = sn === 'dragon' ? 16 : sn === 'short' ? 10 : 13;
  if (sn === 'dragon') {
    p.poly([[2, -17], [ml - 1, -14], [ml + 1, -12], [ml, -10], [2, -9]], fur, T_FUR);
    p.poly([[3, -10], [ml, -10], [ml - 2, -8], [3, -7]], bel, T_BELLY);
    for (let x = 6; x < ml - 1; x += 3) p.pix(x, -9, '#f4f4f0', T_FLAT);
    p.line(4, -15, ml - 3, -13, shade(f2, 0.9), T_FLAT);
  } else {
    p.poly([[2, -18], [ml - 2, -14.5], [ml, -13], [ml, -11], [2, -10.5]], fur, T_FUR);
    p.poly([[2, -11], [ml - 1, -11], [ml - 3, -8.5], [1, -7]], bel, T_BELLY);
    p.poly([[4, -13], [ml - 1, -13], [ml - 1, -11], [3, -11]], bel, T_BELLY);           // light muzzle top-front
  }
  p.line(5, -11, ml - 2, -11, '#2a1418', T_FLAT);                                // mouth
  p.rect(ml - 1, -14, 2, 2, '#16161b', T_FLAT); p.pix(ml, -14, '#5a5a66', T_FLAT); // nose
  p.ell(-1, -9, 3, 2, bel, T_BELLY);                                              // cheek
  // markings
  furPattern(p, g, -7, -19, 6, -7, seed, 'head');
  // eye
  p.rect(3, -16, 4, 3, '#101014', T_EYE); p.rect(4, -16, 3, 2, g.eye, T_EYE); p.pix(5, -15, '#101014', T_EYE); p.pix(6, -16, '#ffffff', T_EYE);
  p.line(2, -18, 7, -17, shade(fur, 0.35), T_FLAT);                               // brow
  if (g.blush) { p.pix(1, -11, '#ff7f9f', T_FLAT); p.pix(2, -11, '#ff7f9f', T_FLAT); }
  if (g.maw) {                                                                    // gaping maw full of teeth
    p.poly([[2, -11], [ml, -11], [ml - 1, -6], [2, -5]], '#3a0a10', T_FLAT);
    p.poly([[2, -7], [ml - 1, -7], [ml - 2, -4], [2, -3]], shade(g.belly, 0.8), T_BELLY);
    for (let x = 3; x < ml - 1; x += 2) { p.pix(x, -10, '#f2ecd8', T_FLAT); p.pix(x + 1, -7, '#f2ecd8', T_FLAT); }
  }
  if (g.eyes2) { p.rect(-1, -15, 2, 2, '#101014', T_EYE); p.pix(0, -15, g.eye, T_EYE); p.rect(1, -19, 2, 2, '#101014', T_EYE); p.pix(1, -19, g.eye, T_EYE); }
  earShape(p, g, 0, 0, 1, false);                                                 // near ear
  if (g.helmet) { p.poly([[-8, -15], [-6, -20], [0, -22], [6, -20], [8, -16], [8, -14], [-8, -13]], g.helmet, T_METAL); p.line(-8, -14, 8, -15, shade(g.helmet, 0.6), T_FLAT); p.rect(4, -18, 3, 1, shade(g.helmet, 1.4), T_FLAT); }
  if (g.bandana) { p.poly([[2, -12], [12, -12], [11, -8], [2, -7]], g.bandana, T_CLOTH); p.tuft(-6, -11, -2, -11, -1, 0.6, 2, 4, g.bandana, T_CLOTH); }
  if (g.collar) p.rect(-4, -4, 8, 2, g.collar, T_FLAT);
  if (g.hair) p.tuft(-6, -18, 3, -21, 0.35, -1, 4, 7, g.hair, T_FUR);
  return p.shade().outline().toSprite('up');
}

/* ---- torso ------------------------------------------------------------ */
function mkTorso(g, seed) {
  const p = new PX(32), fur = g.fur, bel = g.belly;
  p.poly([[-6, -1], [5, -1], [8, 3], [8, 9], [6, 15], [5, 19], [-5, 19], [-6, 13], [-8, 6], [-8, 2]], fur, T_FUR);
  p.ell(0, 4, 8, 5, fur, T_FUR);                                                   // shoulders/chest
  p.specks(-7, 0, 7, 16, 10, 0.86, seed);
  furPattern(p, g, -8, 0, 8, 17, seed + 3, 'torso');
  // belly / chest
  p.poly([[0, 1], [7, 2], [8, 7], [6, 13], [4, 17], [0, 17], [-1, 10]], bel, T_BELLY);
  p.tuft(1, 0, 6, 9, 1, 0.25, 4, 3.2, bel, T_BELLY);                               // chest fluff
  p.line(2, 7, 6, 7, shade(bel, 0.78), T_FLAT); p.pix(4, 8, shade(bel, 0.84), T_FLAT);                       // pecs
  for (let i = 0; i < 3; i++) { p.pix(3, 10 + i * 2, shade(bel, 0.8), T_FLAT); p.pix(5, 10 + i * 2, shade(bel, 0.8), T_FLAT); }   // abs
  if (g.vest) { p.poly([[-7, 1], [6, 1], [8, 6], [7, 15], [-6, 15], [-8, 7]], g.vest, T_CLOTH); p.rect(2, 6, 4, 3, shade(g.vest, 0.7), T_FLAT); p.rect(2, 10, 4, 3, shade(g.vest, 0.7), T_FLAT); p.line(-1, 1, -1, 14, shade(g.vest, 1.3), T_FLAT); }
  if (g.coat) { p.poly([[-8, -1], [-2, -1], [-1, 26], [-9, 26]], g.coat, T_CLOTH); p.poly([[3, 0], [8, 3], [9, 26], [4, 26]], g.coat, T_CLOTH); p.line(4, 4, 4, 25, shade(g.coat, 0.75), T_FLAT); p.rect(5, 9, 3, 1, '#4a7ab0', T_FLAT); }
  if (g.collar) { p.rect(-5, -1, 10, 2, g.collar, T_FLAT); p.pix(3, 1, '#c8c8d0', T_FLAT); }
  if (g.gaunt) for (let i = 0; i < 4; i++) p.line(1, 3 + i * 3, 6, 4 + i * 3, shade(g.belly, 0.7), T_FLAT);
  if (g.bulk) { p.ell(-2, 5, 10, 7, g.fur, T_FUR); p.poly([[0, 1], [8, 2], [9, 8], [6, 14], [0, 15]], g.belly, T_BELLY); }
  if (g.spikes) p.tuft(-7, 0, -6, 17, -1, 0.15, 5, 4.5, g.spikes, T_METAL);
  if (g.pantsStyle === 'none') { p.ell(0, 18, 6.5, 5, g.fur, T_FUR); }
  else {
  // pants top + belt
  p.poly([[-6, 15], [6, 15], [7, 24], [-7, 24]], g.pants, T_CLOTH);
  p.rect(-6, 15, 13, 2, shade(g.pants, 0.55), T_FLAT); p.rect(4, 15, 2, 2, '#c8c8d0', T_FLAT);
  if (g.trim) p.rect(-6, 18, 13, 1, g.trim, T_FLAT);
  }
  return p.shade().outline().toSprite('down');
}

/* ---- arms ------------------------------------------------------------- */
function mkUArm(g, k, seed) {
  const p = new PX(22), bw = g.gaunt ? 0.7 : g.bulk ? 1.4 : 1;
  p.cap(0, 0, 4.2 * bw, 0, 14, 3.2 * bw, g.fur, T_FUR); p.specks(-3, 2, 3, 12, 3, 0.86, seed);
  furPattern(p, g, -4, 0, 4, 15, seed, 'arm');
  if (g.coat) p.cap(0, 0, 4.6, 0, 13, 3.8, g.coat, T_CLOTH);
  return p.shade().outline().toSprite('down', k);
}
function mkFArm(g, k, seed) {
  const p = new PX(22), glove = '#26272f', bw = g.gaunt ? 0.7 : g.bulk ? 1.4 : 1;
  p.cap(0, 0, 3.2 * bw, 0, 11, 2.7 * bw, g.fur, T_FUR);
  furPattern(p, g, -3, 0, 3, 11, seed, 'arm');
  if (g.pattern === 'socks') p.cap(0, 7, 2.9, 0, 11, 2.7, g.patCol, T_FUR);
  if (g.coat) p.cap(0, 0, 3.8, 0, 7, 3.6, g.coat, T_CLOTH);
  if (g.claws) { const pw = g.paw || g.belly; p.ell(0.5, 13, 3 * bw, 3 * bw, pw, T_BELLY); for (let i = -1; i <= 1; i++) p.line(i * 2 + 0.5, 15, i * 2.6 + 0.5, 21 + (g.gaunt ? 3 : 0), '#ece6d6', T_FLAT); }
  else { p.ell(0.5, 13.5, 3.2, 3.2, g.collar ? (g.paw || g.belly) : glove, T_DARK); p.line(2, 12, 2, 15, shade(glove, 0.6), T_FLAT); }
  return p.shade().outline().toSprite('down', k);
}

/* ---- legs ------------------------------------------------------------- */
function mkThigh(g, k, seed) {
  const p = new PX(26), pc = g.pants, st = g.pantsStyle, bw = g.gaunt ? 0.7 : g.bulk ? 1.35 : 1;
  if (st === 'none') { p.cap(0, -1, 5 * bw, 0, 16, 3.8 * bw, g.fur, T_FUR); furPattern(p, g, -6, 0, 6, 16, seed, 'leg'); if (g.gaunt) p.line(-1, 3, 1, 12, shade(g.fur, 0.7), T_FLAT); }
  else if (st === 'joggers') { p.cap(0, -1, 5.3, 0, 16, 4.3, pc, T_CLOTH); if (g.trim) p.line(0, 0, 0, 16, g.trim, T_FLAT); }
  else if (st === 'shorts') {
    p.cap(0, -1, 5.6, 0, 14, 5.6, pc, T_CLOTH); p.rect(-6, 15, 12, 3, pc, T_CLOTH);
    p.rect(-6, 17, 12, 1, g.trim || shade(pc, 0.6), T_FLAT);
    if (g.trim) p.line(4, 0, 5, 16, g.trim, T_FLAT);
  } else {
    p.cap(0, -1, 5.8, 0, 16, 5.2, pc, T_CLOTH);
    p.rect(1, 5, 6, 6, shade(pc, 0.82), T_CLOTH); p.rect(1, 5, 6, 1, shade(pc, 1.25), T_FLAT); p.pix(4, 7, shade(pc, 1.5), T_FLAT);   // cargo pocket
    p.line(-4, 3, -4, 13, shade(pc, 0.7), T_FLAT);                                                                                     // seam
    if (g.trim) p.line(-1, 0, -1, 16, g.trim, T_FLAT);
  }
  if (g.coat) p.cap(0, -1, 6, 0, 8, 6, g.coat, T_CLOTH);
  return p.shade().outline().toSprite('down', k);
}
function mkShin(g, k, seed) {
  const p = new PX(24), pc = g.pants, st = g.pantsStyle, paw = g.pattern === 'socks' ? g.patCol : (g.paw || g.belly);
  p.cap(0, 0, 3.6, 0, 16, 2.6, g.fur, T_FUR);
  furPattern(p, g, -4, 0, 4, 16, seed, 'leg');
  if (g.pattern === 'socks') p.cap(0, 9, 3.1, 0, 16, 2.7, g.patCol, T_FUR);
  // paw
  p.poly([[-3, 14], [3, 14], [8, 17], [9, 21], [-3, 21]], paw, T_BELLY);
  p.pix(6, 18, shade(paw, 0.6), T_FLAT); p.pix(4, 17, shade(paw, 0.6), T_FLAT); p.pix(9, 20, '#e8e8ec', T_FLAT);
  if (g.claws) { for (const cy of [18, 20]) p.line(9, cy, 12, cy + 1, '#e8e4d8', T_FLAT); }
  if (st === 'cargo') { p.cap(0, -1, 5.2, 0, 11, 4.6, pc, T_CLOTH); p.ell(0, 13, 5.3, 2.6, shade(pc, 0.85), T_CLOTH); p.line(-4, 12, 4, 12, shade(pc, 0.6), T_FLAT); p.line(1, 2, 3, 5, shade(pc, 0.7), T_FLAT); }
  else if (st === 'joggers') { p.cap(0, -1, 4.3, 0, 12, 3.4, pc, T_CLOTH); p.rect(-3, 12, 7, 3, g.trim ? shade(g.trim, 0.85) : shade(pc, 0.6), T_CLOTH); if (g.trim) p.line(0, -1, 0, 11, g.trim, T_FLAT); }
  return p.shade().outline().toSprite('down', k);
}

/* ---- tail ------------------------------------------------------------- */
const TAIL_PROF = { fluffy: [4, 5.8, 6.6, 5.2, 1.2], bushy: [4, 5.6, 6.8, 6, 2], long: [2.8, 3, 3, 2.6, 1], dragon: [4.6, 3.8, 3, 2.1, 0.7], striped: [4, 5.2, 5.6, 5.2, 2] };
function mkTail(g, i, seed) {
  const p = new PX(28), prof = TAIL_PROF[g.tail] || TAIL_PROF.fluffy, fluffy = g.tail === 'fluffy' || g.tail === 'bushy';
  const tcol = g.tailCol || g.fur, tip = g.tailTip || tcol, last = i === 3;
  const L = TAIL_SEG * 2, a = prof[i], b = prof[i + 1], jag = fluffy ? 2.2 : 0.6;
  const base = last && g.tailTip ? tip : tcol;
  p.cap(0, -2, a, 0, L + (last ? 4 : 2), b, base, T_FUR, jag, seed + i * 17);
  if (i === 2 && g.tailTip && fluffy) { p.clip = T_FUR; p.each(-12, L * 0.45, 12, L + 4, (x, y) => p.set(x, y, tip)); p.clip = 0; }
  if (g.tail === 'striped') { p.clip = T_FUR; const pc = g.patCol && g.patCol !== '#000000' ? g.patCol : g.fur2; p.each(-12, -4, 12, L + 6, (x, y) => { if (((y + i * 12 + 64) % 9) < 3) p.set(x, y, pc); }); p.clip = 0; }
  else if (g.pattern === 'glow' && g.tail !== 'dragon') { p.clip = T_FUR; p.each(-12, -2, 12, L + 4, (x, y) => { if (Math.abs(x + 1) < 1) p.set(x, y, g.patCol); }); p.clip = 0; }
  if (g.tail === 'dragon') { p.poly([[-a + 1, 1], [-a - 3, 4], [-a + 1, 7]], shade(g.fur2, 1.1), T_FUR); if (last) p.poly([[-2, L + 1], [-5, L + 6], [0, L + 9], [5, L + 6], [2, L + 1]], shade(g.fur2, 1.1), T_FUR); }
  if (fluffy) p.specks(-8, 0, 8, L, 6, 1.15, seed + i);
  p.shade();
  const fill = p.toSprite('down');
  const o = new PX(28); for (let n = 0; n < p.col.length; n++) if (p.col[n] !== null) o.col[n] = OL;
  o.outline(); const ol = o.toSprite('down');
  fill.ol = ol; return fill;
}
function mkWing(g) {
  const p = new PX(40), mem = g.wingCol, bone = shade(g.wingCol, 1.7);
  p.poly([[0, 0], [0, -16], [-22, -10], [-24, -2], [-19, 1], [-16, 6], [-11, 4], [-7, 8], [-3, 3]], mem, T_FUR);
  p.line(0, 0, 0, -16, bone, T_FLAT); p.line(0, -16, -22, -10, bone, T_FLAT); p.line(0, -16, -19, 0, bone, T_FLAT); p.line(0, -16, -11, 4, bone, T_FLAT);
  return p.shade().outline().toSprite('up');
}

/* ---- guns ---------------------------------------------------------------
   Authored facing right, pivot (0,0) = where the trigger hand holds it.
   Drawn at half scale, so 2 art px = 1 world px. Gameplay offsets live in
   WEAPONS (weapons.js) and are in world px. */
const GUN_ART = {
  pistol(p) {
    p.rect(-2, -5, 12, 4, '#2a2c33', T_METAL); p.rect(-2, -5, 12, 1, '#555a68', T_FLAT); p.rect(10, -4, 1, 2, '#17181c', T_FLAT);
    p.poly([[-2, -1], [3, -1], [2, 6], [-3, 6]], '#1d1e23', T_DARK); p.rect(3, -1, 3, 1, '#17181c', T_FLAT); p.pix(-1, -6, '#2a2c33', T_FLAT);
  },
  smg(p) {
    p.rect(-10, -3, 8, 1, '#2a2c33', T_METAL); p.rect(-11, -3, 2, 4, '#2a2c33', T_METAL);
    p.rect(-3, -4, 16, 4, '#1f2026', T_METAL); p.rect(-1, -5, 10, 1, '#3a3e48', T_METAL); p.rect(13, -3, 6, 2, '#17181c', T_METAL);
    p.poly([[5, 0], [8, 0], [9, 9], [6, 9]], '#1c1d22', T_DARK); p.poly([[-2, 0], [1, 0], [0, 5], [-3, 5]], '#26282f', T_DARK);
  },
  rifle(p) {
    p.poly([[-13, -3], [-3, -3], [-3, 1], [-11, 3], [-13, 3]], '#2a2c33', T_METAL); p.rect(-14, -3, 2, 7, '#17181c', T_FLAT);
    p.rect(-3, -4, 19, 5, '#1f2026', T_METAL); p.rect(-1, -6, 14, 2, '#2c2f37', T_METAL); for (let i = 0; i < 5; i++) p.pix(i * 3, -6, '#14151a', T_FLAT);
    p.rect(16, -3, 12, 4, '#2b2e35', T_METAL); for (let i = 0; i < 3; i++) p.pix(18 + i * 3, -2, '#121317', T_FLAT);
    p.rect(28, -2, 6, 2, '#17181c', T_METAL); p.rect(33, -3, 2, 3, '#34373f', T_METAL);
    p.poly([[5, 1], [8, 1], [10, 9], [7, 10]], '#1c1d22', T_DARK); p.poly([[-1, 1], [2, 1], [1, 7], [-2, 7]], '#26282f', T_DARK);
    p.rect(27, -6, 1, 3, '#26282f', T_FLAT);
  },
  shotgun(p) {
    p.poly([[-15, -3], [-3, -4], [-3, 1], [-13, 5], [-15, 5]], '#5a3a22', T_FUR); p.rect(-16, -3, 2, 8, '#2a1c12', T_FLAT);
    p.rect(-3, -5, 14, 6, '#24262c', T_METAL); p.rect(11, -5, 27, 3, '#1c1d22', T_METAL); p.rect(11, -2, 22, 2, '#17181c', T_METAL);
    p.rect(14, -2, 10, 4, '#6a4428', T_FUR); for (let i = 0; i < 4; i++) p.pix(15 + i * 2, 0, '#3a2414', T_FLAT);
    p.poly([[-1, 1], [3, 1], [2, 8], [-2, 8]], '#4a3020', T_DARK); p.rect(36, -7, 1, 2, '#888', T_FLAT);
  },
  minigun(p) {
    p.rect(-6, -6, 18, 10, '#2c2f37', T_METAL); p.rect(-4, -9, 10, 3, '#3a3d46', T_METAL);
    for (let i = 0; i < 3; i++) p.rect(12, -5 + i * 3, 22, 2, i === 1 ? '#17181c' : '#2a2c33', T_METAL);
    p.rect(30, -6, 3, 10, '#3a3d46', T_METAL); p.rect(18, -6, 2, 10, '#3a3d46', T_METAL);
    p.poly([[-2, 4], [3, 4], [2, 11], [-3, 11]], '#1c1d22', T_DARK); p.rect(-12, -2, 6, 8, '#4a3a22', T_METAL); p.line(-10, 6, -4, 12, '#888', T_FLAT);
  },
  magnum(p) {
    p.rect(-2, -6, 9, 6, '#4a4e5a', T_METAL); p.ell(3, -3, 3, 3, '#3a3d46', T_METAL); p.rect(7, -5, 12, 3, '#555a68', T_METAL); p.rect(17, -7, 2, 2, '#555a68', T_FLAT);
    p.poly([[-2, 0], [3, 0], [1, 7], [-4, 7]], '#5a3a22', T_DARK); p.rect(3, 0, 3, 1, '#17181c', T_FLAT);
  },
};
const GUN_SPR = {};
function gunSprite(id) {
  id = id || 'rifle'; if (GUN_SPR[id]) return GUN_SPR[id];
  const p = new PX(26); (GUN_ART[id] || GUN_ART.rifle)(p); GUN_SPR[id] = p.shade().outline().toSprite('flat'); return GUN_SPR[id];
}
/* small HUD icon of a gun (drawn at 1:1) */
function gunIcon(id) { return gunSprite(id); }

/* ---- public: build all parts for a genome ------------------------------ */
const TAIL_SEG = 5;    // world px per tail segment (keep in sync with entities.js)
function getSprites(g) {
  // the cache can be lost or mangled when a genome is copied/saved as JSON — rebuild it if so
  const ok = g._spr && g._spr.torso && g._spr.torso.c && typeof g._spr.torso.c.getContext === 'function';
  if (!ok) { Object.defineProperty(g, '_spr', { value: buildSprites(g), writable: true, configurable: true, enumerable: false }); }
  return g._spr;
}
function cleanGenome(g) { const o = {}; for (const k in g) if (k[0] !== '_') o[k] = g[k]; return o; }
function buildSprites(g) {
  const S = {}, seed = hashStr(g.name || 'x') & 0xffff;
  for (const near of [true, false]) {
    const k = near ? 1 : 0.74, n = near ? 'N' : 'F';
    S['thigh' + n] = mkThigh(g, k, seed); S['shin' + n] = mkShin(g, k, seed + 1);
    S['uarm' + n] = mkUArm(g, k, seed + 2); S['farm' + n] = mkFArm(g, k, seed + 3);
  }
  S.torso = mkTorso(g, seed + 4); S.head = mkHead(g, seed + 5);
  S.tail = [0, 1, 2, 3].map(i => mkTail(g, i, seed + 6));
  if (g.wings) S.wing = mkWing(g);
  return S;
}
