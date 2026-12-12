'use strict';
/* ==========================================================================
   PELTBREAKER — render.js
   Everything is drawn to a 384x216 logical canvas (2x backing store) that CSS
   scales up un-smoothed. Order: parallax sky -> terrain + blood -> world props
   -> bodies -> fx -> lighting (multiply) -> HUD in a 3x5 pixel font.
   ========================================================================== */
let BG = null, BOX_SPR = {}, LM = null;

/* ---------- tiny 3x5 pixel font ---------- */
const FONT = (() => {
  const src = {
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011',
    H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101',
    O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111',
    V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111',
    0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110', 4: '101101111001001', 5: '111100110001110', 6: '011100111101111',
    7: '111001010010010', 8: '111101111101111', 9: '111101111001110', '.': '000000000000010', ',': '000000000010100', '!': '010010010000010', '?': '110001010000010',
    '-': '000000111000000', '+': '000010111010000', '/': '001001010100100', ':': '000010000010000', '[': '110100100100110', ']': '011001001001011', '(': '010100100100010',
    ')': '010001001001010', '%': '101001010100101', "'": '010010000000000', '|': '010010010010010', '*': '000101010101000', '=': '000111000111000', '>': '100010001010100', '<': '001010100010001', '—': '000000111000000', '·': '000000010000000', '&': '010101010101011', '#': '101111101111101',
  };
  const out = {}; for (const k in src) out[k] = src[k]; return out;
})();
const TXT_CACHE = new Map();
function textCanvas(str, col, sh) {
  const key = str + '|' + col + '|' + sh; let c = TXT_CACHE.get(key); if (c) return c;
  if (TXT_CACHE.size > 400) TXT_CACHE.clear();
  str = String(str).toUpperCase();
  const s = mk(str.length * 4 + 1, 7), x = s.x;
  const draw = (ox, oy, color) => { x.fillStyle = color; for (let i = 0; i < str.length; i++) { const g = FONT[str[i]]; if (!g) continue; for (let b = 0; b < 15; b++) if (g[b] === '1') x.fillRect(ox + i * 4 + (b % 3), oy + Math.floor(b / 3), 1, 1); } };
  if (sh) draw(1, 1, sh); draw(0, 0, col); TXT_CACHE.set(key, s); return s;
}
/* text in world or screen px; align: 0 left, 0.5 centre, 1 right; k = pixel scale */
function ptext(c, str, x, y, col, align, k, sh) {
  const t = textCanvas(str, col || '#fff', sh === undefined ? '#000' : sh); k = k || 1;
  c.drawImage(t.c, Math.round(x - (t.w - 1) * k * (align || 0)), Math.round(y), t.w * k, t.h * k);
}

function rgba(h, a) { const c = hex2rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

/* ---------- parallax background: night sky + mountains (tiles every 768px) ---------- */
const BG_THEME = {
  rock:     { sky: ['#07080c', '#14161e', '#1b1d26'], far: ['#15161d', '#1b1c24'], near: ['#1d1e26', '#262832'], stars: 70 },
  scrap:    { sky: ['#140c0a', '#3a2218', '#5a3420'], far: ['#22160f', '#2c1d14'], near: ['#2e2016', '#3a2a1c'], stars: 25, junk: true },
  cistern:  { sky: ['#050607', '#0b0f10', '#101617'], far: ['#0e1314', '#121819'], near: ['#151b1c', '#1a2223'], stars: 0 },
  lab:      { sky: ['#c8ced6', '#dde2e8', '#eef1f4'], far: ['#b4bac4', '#bcc2cc'], near: ['#a6adb8', '#aeb5c0'], stars: 0, clean: true },
  vent:     { sky: ['#08090b', '#101216', '#15171c'], far: ['#121418', '#16181d'], near: ['#181a1f', '#1d2025'], stars: 0 },
  foundry:  { sky: ['#0a0606', '#1e0e08', '#3a1a0a'], far: ['#1a0f0b', '#22130d'], near: ['#24140e', '#2e1a10'], stars: 0, embers: true },
  military: { sky: ['#06070a', '#0e1014', '#15181d'], far: ['#121418', '#171a1f'], near: ['#1a1d22', '#20242a'], stars: 0, lights: true },
  prison:   { sky: ['#060608', '#0d0c10', '#141218'], far: ['#121016', '#16141a'], near: ['#18161c', '#1e1b22'], stars: 0 },
  abyss:    { sky: ['#020203', '#060608', '#0a0a0d'], far: ['#09090c', '#0c0c10'], near: ['#0e0e12', '#121217'], stars: 0, shaft: true },
};
const BGS = {};
function makeBG(theme) {
  const th = BG_THEME[theme] || BG_THEME.rock;
  const P = 768, layer = (seed, base, amp, col, col2, grain, jag) => {
    const s = mk(P, VH), x = s.x, img = x.createImageData(P, VH), d = img.data, c1 = hex2rgb(col), c2 = hex2rgb(col2);
    const hgt = X => { let h = 0; for (let k = 1; k <= 5; k++) h += Math.sin((X / P) * TAU * k * (k === 1 ? 1 : k + 1) + seed * k * 1.7) * amp / (k * 1.3); return base - h - Math.abs(Math.sin(X / P * TAU * 3 + seed)) * amp * 0.6 - (jag ? (hash2(X >> 2, seed) & 7) : 0); };
    for (let X = 0; X < P; X++) {
      const top = Math.round(hgt(X));
      for (let Y = Math.max(0, top); Y < VH; Y++) {
        const o = (Y * P + X) * 4, n = (hash2(X + seed * 999, Y) & 255) / 255, edge = Y - top < 2;
        const t = n < grain ? 1 : 0, cc = t ? c2 : c1, k = edge ? 1.25 : 1;
        d[o] = cc[0] * k; d[o + 1] = cc[1] * k; d[o + 2] = cc[2] * k; d[o + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0); return s;
  };
  const sky = mk(VW, VH), g = sky.x.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, th.sky[0]); g.addColorStop(0.6, th.sky[1]); g.addColorStop(1, th.sky[2]); sky.x.fillStyle = g; sky.x.fillRect(0, 0, VW, VH);
  const rng = mulberry32(11); for (let i = 0; i < th.stars; i++) { sky.x.fillStyle = rng() < 0.2 ? '#8a90a8' : '#3a3f55'; sky.x.fillRect(Math.floor(rng() * VW), Math.floor(rng() * VH * 0.6), 1, 1); }
  if (th.junk) { const x = sky.x; x.fillStyle = '#1c120c'; x.fillRect(300, 40, 3, 120); x.fillRect(250, 40, 80, 3); x.fillRect(255, 43, 1, 30); x.fillRect(252, 73, 8, 6); }
  if (!th.stars && !th.junk && !th.clean) { const x = sky.x; for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(255,255,255,0.025)'; x.fillRect(Math.floor(rng() * VW), Math.floor(rng() * VH), 1 + Math.floor(rng() * 3), 20 + Math.floor(rng() * 60)); } }
  BGS[theme] = { sky, th, far: layer(1, 120, 46, th.far[0], th.far[1], 0.35, th.junk), near: layer(4, 150, 40, th.near[0], th.near[1], 0.45, th.junk) };
  return BGS[theme];
}
function drawBG(ctx, cam) {
  const theme = G.level.theme || 'rock', B = BGS[theme] || makeBG(theme);
  ctx.drawImage(B.sky.c, 0, 0);
  const lay = (L, f, dy) => { const ox = -((cam.x * f) % 768 + 768) % 768, oy = Math.round(-cam.y * f * 0.5 + dy); for (let x = ox; x < VW; x += 768) ctx.drawImage(L.c, x, oy); };
  lay(B.far, 0.08, 40); lay(B.near, 0.2, 70);
  if (B.th.embers) for (let i = 0; i < 18; i++) { const x = (hash2(i, 3) % VW + G.t * (8 + i % 5)) % VW, y = VH - ((G.t * (14 + i % 7) + hash2(i, 9) % VH) % VH); ctx.fillStyle = i % 3 ? '#ff8a2a' : '#ffd34a'; ctx.globalAlpha = 0.5; ctx.fillRect(x | 0, y | 0, 1, 1); ctx.globalAlpha = 1; }
  if (B.th.lights) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 2; i++) { const a = Math.sin(G.t * 0.4 + i * 2) * 0.5, x0 = 100 + i * 180 - cam.x * 0.1 % 384; ctx.fillStyle = 'rgba(180,200,255,0.05)'; ctx.beginPath(); ctx.moveTo(x0, VH); ctx.lineTo(x0 + Math.sin(a) * 300 - 20, -10); ctx.lineTo(x0 + Math.sin(a) * 300 + 20, -10); ctx.fill(); } ctx.restore(); }
}

/* ---------- props ---------- */
function boxSprite(kind) {
  if (BOX_SPR[kind]) return BOX_SPR[kind];
  let s;
  if (kind === 'crate') {
    const p = new PX(10), wd = '#7d5530', dk = '#5a3b1f', lt = '#a3743f';
    p.rect(-6, -6, 12, 12, wd, T_FUR); p.rect(-6, -6, 12, 2, dk, T_FLAT); p.rect(-6, 4, 12, 2, dk, T_FLAT); p.rect(-6, -6, 2, 12, dk, T_FLAT); p.rect(4, -6, 2, 12, dk, T_FLAT);
    for (let i = -3; i < 4; i++) p.pix(i, i, dk, T_FLAT); p.line(-4, -3, 3, -3, lt, T_FLAT); p.line(-4, 1, 3, 1, lt, T_FLAT);
    for (const [a, b] of [[-6, -6], [4, -6], [-6, 4], [4, 4]]) p.rect(a, b, 2, 2, '#8a8f9e', T_FLAT);
    s = p.shade().outline().toSprite('flat'); s.c2 = null;
  } else if (kind === 'barrel') {
    const p = new PX(10), red = '#a8302a';
    p.rect(-5, -7, 10, 14, red, T_METAL); p.rect(-5, -4, 10, 1, '#e8c030', T_FLAT); p.rect(-5, 3, 10, 1, '#e8c030', T_FLAT);
    p.rect(-1, -2, 2, 3, '#1a1a20', T_FLAT); p.pix(-1, 2, '#1a1a20', T_FLAT); p.line(-3, -7, -3, 6, '#d04a3a', T_FLAT);
    s = p.shade().outline().toSprite('flat');
  } else if (kind === 'bigkey') {
    const p = new PX(14);
    p.rect(-11, -6, 22, 12, '#e8b020', T_METAL); p.rect(-11, -2, 22, 3, '#2a2a30', T_FLAT); p.rect(-8, 2, 6, 3, '#c8c8d0', T_FLAT); p.rect(4, -5, 5, 3, '#a02020', T_FLAT); p.rect(-10, -5, 1, 10, '#fff2a0', T_FLAT);
    s = p.shade().outline().toSprite('flat');
  } else if (kind === 'cell') {
    const p = new PX(8);
    p.rect(-4, -5, 8, 10, '#2a2e3a', T_METAL); p.rect(-3, -3, 6, 6, '#26e0ff', T_FLAT); p.rect(-2, -2, 2, 4, '#b8f6ff', T_FLAT);
    p.rect(-4, -5, 8, 1, '#e8c030', T_FLAT); p.rect(-4, 4, 8, 1, '#e8c030', T_FLAT); p.rect(-1, -7, 2, 2, '#8a8f9e', T_METAL);
    s = p.shade().outline().toSprite('flat');
  }
  BOX_SPR[kind] = s; return s;
}

/* ---------- terrain (painted per pixel into an offscreen level canvas) ---------- */
let INDOOR = null, THEMEC = null;
const TH_ROCK = {
  rock: [0.94, 0.96, 1.06], scrap: [1.12, 0.94, 0.78], cistern: [0.82, 0.98, 0.96], lab: [1.25, 1.27, 1.34], vent: [1.0, 1.04, 1.12],
  foundry: [1.06, 0.95, 0.86], military: [1.04, 1.04, 0.98], prison: [0.92, 0.88, 0.98], abyss: [0.7, 0.7, 0.8],
};
const TH_WALL = { rock: [0.95, 1, 1.15], scrap: [1.1, 0.95, 0.8], cistern: [0.8, 1.05, 1.0], lab: [1.5, 1.55, 1.65], vent: [0.95, 1.0, 1.1], foundry: [1.25, 0.85, 0.75], military: [1.0, 1.0, 0.95], prison: [0.95, 0.9, 1.0], abyss: [0.6, 0.6, 0.7] };
function terrainRGB(tx, ty, px, py) {
  const t = tileAt(tx, ty), h = hash2(tx * 8 + px, ty * 8 + py), n = (h & 255) / 255, th = THEMEC ? THEMEC[tx] : 'rock';
  if (t === 0 || t === 4 || t === 3 || t === 6) {
    if (t === 4 && py >= 2) { const lx = px % 4, row = py - 2, w = row < 2 ? 0 : row < 4 ? 1 : 2; if (Math.abs(lx - 1.5) <= w * 0.5 + 0.01) return row === 5 ? [20, 20, 26] : (lx < 2 ? [190, 196, 214] : [120, 126, 146]); if (row === 5) return [30, 30, 36]; }
    const cr = INDOOR ? INDOOR[tx] : -1;
    if (cr >= 0 && ty >= cr) {                                                     // interior back wall
      const m = TH_WALL[th] || TH_WALL.rock; let v;
      if (th === 'lab') {
        const seamX = tx % 3 === 0 && px === 0, seamY = ty % 4 === 0 && py === 0, row = ty % 6;
        if (row === 3 && py >= 3 && py <= 5) return py === 4 ? [70, 170, 190] : [110, 196, 210];
        let w2 = 196 + n * 6; if (seamX || seamY) w2 = 168; else if ((tx % 3 === 0 && px === 1) || (ty % 4 === 0 && py === 1)) w2 = 214;
        return [w2 * 0.97, w2 * 0.99, w2 * 1.03];
      }
      if (th === 'vent') { v = (py % 2 === 0) ? 14 : 22 + n * 4; if (tx % 3 === 0 && px === 0) v = 10; }
      else if (th === 'prison' || th === 'cistern' || th === 'foundry') { const row = Math.floor((ty * 8 + py) / 6), off = (row & 1) * 5, seam = (ty * 8 + py) % 6 === 0 || ((tx * 8 + px + off) % 10 === 0); v = seam ? 12 : 22 + n * 6; if (th === 'cistern' && (hash2(tx, ty) & 7) === 0 && py > 4) v += 4; }
      else { const seamX = (tx % 4 === 0 && px === 0), seamY = (ty % 3 === 0 && py === 0); v = 24 + n * 6; if (seamX || seamY) v = 15; else if ((tx % 4 === 0 && px === 1) || (ty % 3 === 0 && py === 1)) v = 32; }
      const c = [v * m[0], v * m[1], v * m[2]];
      if (th === 'cistern' && (hash2(tx * 3, ty * 5 + px) & 31) === 0) { c[1] += 14; }
      return c;
    }
    return null;
  }
  const air = (dx, dy) => SOLID[tileAt(tx + dx, ty + dy)] !== 1;
  if (t === 2) {
    const row = Math.floor((ty * 8 + py) / 4), off = (row & 1) * 4, mortar = (py % 4 === 3) || ((px + off) % 8 === 7);
    if (mortar) return [48, 26, 22];
    const k = 0.85 + n * 0.3, top = py % 4 === 0;
    return [130 * k * (top ? 1.2 : 1), 72 * k * (top ? 1.15 : 1), 56 * k];
  }
  const U = air(0, -1), D = air(0, 1), Lf = air(-1, 0), Rt = air(1, 0);
  if (th === 'lab') {                                                  // white sterile tiles
    if ((U && py === 0) || (D && py === 7) || (Lf && px === 0) || (Rt && px === 7)) return [96, 102, 114];
    const nr = U || D || Lf || Rt || air(-1, -1) || air(1, -1) || air(-1, 1) || air(1, 1);
    let w2 = nr ? 226 : 204; if (px % 4 === 0 || py % 4 === 0) w2 -= 16; w2 += (n - 0.5) * 6;
    if (U && py === 1) w2 = 250; else if (U && py === 2) w2 = 236;
    if (U && py >= 3 && py <= 4 && (tx + px) % 8 < 1) w2 = 255;
    return [w2 * 0.97, w2 * 0.99, w2 * 1.03];
  }
  if ((U && py === 0) || (D && py === 7) || (Lf && px === 0) || (Rt && px === 7)) return [13, 13, 18];
  let near = U || D || Lf || Rt || air(-1, -1) || air(1, -1) || air(-1, 1) || air(1, 1);
  let deep = !near && !(air(0, -2) || air(0, 2) || air(-2, 0) || air(2, 0));
  let v = deep ? 30 : near ? 58 : 44;
  v += n < 0.18 ? -14 : n > 0.86 ? 12 : n > 0.6 ? 5 : 0;
  if (th === 'lab' && !deep && (px % 4 === 0 || py % 4 === 0)) v -= 10;
  if (th === 'vent' && !deep) { if (px === 1 && py === 1 || px === 6 && py === 6) v += 30; if (tx % 2 === 0 && px === 0) v -= 8; }
  if (th === 'prison' && !deep) { const off = (ty & 1) * 4; if (py === 0 || (px + off) % 8 === 0) v -= 10; }
  const pebble = (hash2((tx * 8 + px) >> 1, (ty * 8 + py) >> 1) & 63) === 0; if (pebble) v += 18;
  if (U && py === 1) v = 104; else if (U && py === 2) v = 78;
  const m = TH_ROCK[th] || TH_ROCK.rock, c = [v * m[0], v * m[1], v * m[2]];
  if (th === 'scrap' && (hash2(tx * 8 + px, ty * 8 + py + 7) & 31) === 0) { c[0] += 40; c[1] += 10; }
  if (th === 'cistern' && U && py < 3 && (hash2(tx * 8 + px, 1) & 3) === 0) { c[1] += 30; c[0] -= 5; }
  if (th === 'foundry' && U && py === 1) { c[0] = 150; c[1] = 110; c[2] = 40; }
  return c;
}
function paintRegion(tx0, ty0, tx1, ty1) {
  tx0 = Math.max(0, tx0); ty0 = Math.max(0, ty0); tx1 = Math.min(TW - 1, tx1); ty1 = Math.min(TH - 1, ty1);
  const w = (tx1 - tx0 + 1) * TS, h = (ty1 - ty0 + 1) * TS, img = G.tctx.createImageData(w, h), d = img.data;
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) for (let py = 0; py < TS; py++) for (let px = 0; px < TS; px++) {
    const c = terrainRGB(tx, ty, px, py); if (!c) continue;
    const o = (((ty - ty0) * TS + py) * w + (tx - tx0) * TS + px) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
  }
  G.tctx.putImageData(img, tx0 * TS, ty0 * TS);
}
function paintTile(tx, ty) { paintRegion(tx, ty, tx, ty); }
function onTileChanged(tx, ty) {
  if (!G.tctx) return;
  paintRegion(tx - 1, ty - 1, tx + 1, ty + 1);
  if (tileAt(tx, ty) === 0 || tileAt(tx, ty) === 3) G.bctx.clearRect(tx * TS, ty * TS, TS, TS);
}
function buildTerrain() {
  INDOOR = new Int16Array(TW).fill(-1); THEMEC = new Array(TW).fill(G.level.theme || 'rock');
  for (const r of G.level.rooms) { for (let x = r.x0; x < r.x1 + 2; x++) THEMEC[x] = r.theme || 'rock'; if (r.indoor) for (let x = r.x0; x < r.x1; x++) INDOOR[x] = Math.max(0, G.level.c[x]); }
  const T = document.createElement('canvas'); T.width = TW * TS; T.height = TH * TS; G.terrain = T; G.tctx = T.getContext('2d');
  const B = document.createElement('canvas'); B.width = TW * TS; B.height = TH * TS; G.blood = B; G.bctx = B.getContext('2d');
  for (let x = 0; x < TW; x += 48) paintRegion(x, 0, x + 47, TH - 1);
}

/* ---------- characters ---------- */
function drawSeg(ctx, spr, a, b, flip, S) {
  if (!spr || !spr.c || typeof spr.c.getContext !== 'function') return;
  const ang = Math.atan2(b.y - a.y, b.x - a.x); S = (S || 1) * 0.5;
  ctx.save(); ctx.translate(Math.round(a.x * 2) / 2, Math.round(a.y * 2) / 2); ctx.rotate(ang); ctx.scale(S, S * flip); ctx.drawImage(spr.c, -spr.ax, -spr.ay); ctx.restore();
}
function sprFor(ch, key) { const S = ch.spr; if (key.startsWith('tail')) return S.tail[+key.slice(4)]; return S[key]; }
function drawChar(ctx, ch) {
  const f = ch.face, L = ch.limbs, SC = ch.alive ? ch.S || 1 : ch.S || 1;
  const ds = s => { const spr = sprFor(ch, s.key); if (spr) drawSeg(ctx, spr, s.a, s.b, s.up ? -f : f, SC); };
  for (const s of L.tail.segs) { const spr = sprFor(ch, s.key); if (spr && spr.ol) drawSeg(ctx, spr.ol, s.a, s.b, f, SC); }
  for (const s of L.tail.segs) ds(s);
  if (L.wing) ds(L.wing.segs[0]);
  for (const s of L.legF.segs) ds(s);
  for (const s of L.armF.segs) ds(s);
  ds(ch.torso);
  for (const s of L.legN.segs) ds(s);
  ds(L.head.segs[0]);
  if (ch.gun && !ch.rope && !ch.kneel) {
    const G_ = gunSprite(ch.wep ? ch.wep.id : 'rifle'), a = ch.aimDraw === undefined ? ch.aim : ch.aimDraw, gs = 0.5 * SC;
    ctx.save(); ctx.translate(Math.round(ch.piv.x * 2) / 2, Math.round(ch.piv.y * 2) / 2); ctx.rotate(a); ctx.scale(gs, f < 0 ? -gs : gs); ctx.drawImage(G_.c, -G_.ax, -G_.ay); ctx.restore();
  }
  for (const s of L.armN.segs) ds(s);
  ctx.fillStyle = '#a31220';
  for (const q of ch.stumps) ctx.fillRect(Math.round(q.x) - 1, Math.round(q.y) - 1, 3, 3);
  if (ch.alive) {
    const hd = ch.p.head, hx = Math.round(hd.x), hy = Math.round(hd.y) - 19 * SC;
    if (ch.ally) { ctx.fillStyle = '#5ab8ff'; ctx.fillRect(hx - 1, hy + 1, 3, 1); ctx.fillRect(hx, hy + 2, 1, 1); if (ch.hp < ch.maxhp) { ctx.fillStyle = '#000'; ctx.fillRect(hx - 6, hy - 3, 12, 3); ctx.fillStyle = '#5ab8ff'; ctx.fillRect(hx - 5, hy - 2, Math.max(0, Math.round(10 * ch.hp / ch.maxhp)), 1); } }
    else if (ch.team === 'captive') { }
    else if (ch.boss) { }
    else if (ch.isPlayer) { ctx.fillStyle = '#5dff8a'; ctx.fillRect(hx - 2, hy, 5, 1); ctx.fillRect(hx - 1, hy + 1, 3, 1); ctx.fillRect(hx, hy + 2, 1, 1); }
    else {
      if (ch.hp < ch.maxhp) { const w = 12, x0 = hx - 6; ctx.fillStyle = '#000'; ctx.fillRect(x0 - 1, hy - 1, w + 2, 4); ctx.fillStyle = '#5a1018'; ctx.fillRect(x0, hy, w, 2); ctx.fillStyle = '#e03040'; ctx.fillRect(x0, hy, Math.max(0, Math.round(w * ch.hp / ch.maxhp)), 2); }
      if (ch.carry === 'key') ptext(ctx, '*', hx, hy - 7 + Math.sin(G.t * 5) * 1, '#ffd23c', 0.5);
      if (ch.ai && ch.ai.reload > 0) ptext(ctx, 'R', hx, hy - 7, '#9ab', 0.5);
    }
    if (ch.stun > 0) for (let i = 0; i < 3; i++) { const a = G.t * 6 + i * 2.1; ctx.fillStyle = '#ffe27a'; ctx.fillRect(Math.round(hx + Math.cos(a) * 5), Math.round(hy + 4 + Math.sin(a) * 2), 1, 1); }
  }
}
function drawBox(ctx, b) {
  if (b.kind === 'gun') {
    const G_ = gunSprite(b.wid), a = b.parts[0], m = b.parts[1], ang = Math.atan2(m.y - a.y, m.x - a.x);
    ctx.save(); ctx.translate(Math.round(a.x * 2) / 2, Math.round(a.y * 2) / 2); ctx.rotate(ang); ctx.scale(0.5, 0.5); ctx.drawImage(G_.c, -G_.ax + 4, -G_.ay); ctx.restore();
    if (b.ammo <= 0) return;
    return;
  }
  const s = boxSprite(b.kind), c = boxCenter(b), a = boxAngle(b);
  ctx.save(); ctx.translate(Math.round(c.x), Math.round(c.y)); ctx.rotate(a);
  if (b.kind === 'barrel' && b.fuse >= 0 && Math.floor(G.t * 20) % 2) ctx.globalAlpha = 0.6;
  ctx.drawImage(s.c, -s.ax, -s.ay); ctx.restore();
}

/* ---------- level entities ---------- */
function drawDoor(ctx, d) {
  const x = d.tx * TS, y0 = d.ty0 * TS, W = 2 * TS, H = d.rows * TS, r = G.level.rooms[d.room], li = lockInfo(r);
  if (d.giant) { const open = li.open; rect(ctx, x - 6, y0 - 8, W + 12, H + 8, '#1a1a1e'); rect(ctx, x - 5, y0 - 7, W + 10, 3, '#e8c030'); for (let i = 0; i < W + 10; i += 4) rect(ctx, x - 5 + i, y0 - 7, 2, 3, '#16171c'); }
  const lift = (d.k || 0) * (H - 4);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y0, W, H); ctx.clip();
  rect(ctx, x, y0, W, H, '#0b0c10');
  const y = y0 - lift, lab = THEMEC && THEMEC[d.tx] === 'lab';
  rect(ctx, x + 1, y, W - 2, H, lab ? '#d6dbe2' : '#3a3e4b'); rect(ctx, x + 1, y, W - 2, 1, lab ? '#ffffff' : '#6a7186');
  for (let i = 6; i < H - 6; i += 6) { rect(ctx, x + 2, y + i, W - 4, 1, lab ? '#a8b0bc' : '#2a2d38'); rect(ctx, x + 2, y + i + 1, W - 4, 1, lab ? '#eef2f6' : '#4a4f60'); }
  rect(ctx, x + 7, y + 2, 2, H - 8, lab ? '#8ab8c8' : '#23262f');
  for (let i = 0; i < W - 2; i += 2) rect(ctx, x + 1 + i, y + H - 4, 2, 4, (i >> 1) % 2 ? '#e8c030' : '#16171c');
  ctx.restore();
  rect(ctx, x - 1, y0 - 1, 1, H + 1, OL); rect(ctx, x + W, y0 - 1, 1, H + 1, OL); rect(ctx, x - 1, y0 - 2, W + 2, 2, '#2a2d38');
  // status light + lock-specific panel above the door
  const open = li.open || d.unlocked, keyReady = d.lock === 'key' && !d.unlocked && G.player.keys > 0;
  const col = d.deny > 0 && Math.floor(G.t * 16) % 2 ? '#ffffff' : open ? '#3cff6a' : keyReady ? (Math.floor(G.t * 4) % 2 ? '#ffd23c' : '#7a5a10') : '#ff3c3c';
  rect(ctx, x + 5, y0 - 7, 6, 4, OL); rect(ctx, x + 6, y0 - 6, 4, 2, col); d.lightCol = col;
  if (d.lock === 'circuit' && r.circuit) {
    const c = r.circuit, w = c.N * 5 + 1, px = x + 8 - (w >> 1), py = y0 - 15;
    rect(ctx, px - 1, py - 1, w + 2, 7, OL); rect(ctx, px, py, w, 5, '#22252e');
    for (let i = 0; i < c.N; i++) { const on = (c.state >> i) & 1; rect(ctx, px + 1 + i * 5, py + 1, 3, 3, on ? '#ffe27a' : '#3a2a20'); }
  }
  if (d.lock === 'weights') { const ps = G.plates.filter(p => p.room === d.room); ps.forEach((p, i) => { rect(ctx, x + 3 + i * 6, y0 - 13, 4, 4, OL); rect(ctx, x + 4 + i * 6, y0 - 12, 2, 2, p.pressed ? '#3cff6a' : '#552020'); }); }
  if (d.lock === 'timed' && r.timed && r.timed.t > 0) { const k = r.timed.t / r.timed.window; rect(ctx, x - 6, y0 - 13, 28, 4, OL); rect(ctx, x - 5, y0 - 12, Math.round(26 * k), 2, k > 0.35 ? '#ffe27a' : '#ff4a4a'); }
  if (d.final) ptext(ctx, 'EXIT', x + 8, y0 - 15, open ? '#3cff6a' : '#888', 0.5);
}
function drawLamp(ctx, l) {
  if (l.kind === 'shaft') return;
  if (l.kind === 'strip') { const x = Math.round(l.x), y = Math.round(l.y); rect(ctx, x - 9, y, 18, 2, '#b8bec8'); rect(ctx, x - 8, y + 2, 16, 2, '#ffffff'); rect(ctx, x - 9, y + 2, 1, 2, '#9aa0aa'); rect(ctx, x + 8, y + 2, 1, 2, '#9aa0aa'); return; }
  if (l.kind === 'grill') { const x = Math.round(l.x), y = Math.round(l.y); rect(ctx, x - 4, y, 9, 2, '#26282f'); rect(ctx, x - 3, y + 2, 7, 1, '#bfe0ff'); return; }
  if (l.kind === 'post') {
    const x = Math.round(l.x), y = Math.round(l.y);
    rect(ctx, x - 1, y - 34, 2, 34, '#1c1d22'); rect(ctx, x - 7, y - 34, 14, 2, '#26282f'); rect(ctx, x - 2, y - 2, 4, 2, '#26282f');
    for (const s of [-6, 5]) { rect(ctx, x + s - 1, y - 33, 3, 3, '#3a3d46'); rect(ctx, x + s, y - 31, 1, 1, '#fff6e0'); }
  } else {
    const x = Math.round(l.x), y = Math.round(l.y);
    rect(ctx, x, y, 1, 6, '#14151a'); rect(ctx, x - 3, y + 6, 7, 2, '#2e313a'); rect(ctx, x - 2, y + 8, 5, 1, '#fff2d0');
  }
}
function drawWorld(ctx) {
  const t = G.t, pl = G.player;
  drawDecor(ctx);
  for (const l of G.lamps) drawLamp(ctx, l);
  for (const d of G.dispensers) {
    const r = G.level.rooms[d.room]; if (!r.indoor) continue;
    const x = Math.round(d.x), y = r.cr * TS;
    rect(ctx, x - 7, y, 14, 5, '#1c1d22'); rect(ctx, x - 6, y + 5, 12, 2, d.flash > 0 ? '#ffe27a' : '#e8c030'); for (let i = 0; i < 12; i += 4) rect(ctx, x - 6 + i, y + 5, 2, 2, '#16171c');
  }
  for (const d of G.doors) drawDoor(ctx, d);
  { const fl = G.level.rooms[0].entryFloor; drawDoor(ctx, { tx: 0, ty0: fl - DOOR_ROWS, rows: DOOR_ROWS, room: 0, lock: 'none', anim: 0, unlocked: true }); }
  for (const p of G.plates) {
    const dy = p.pressed ? 1 : 0, w = p.x1 - p.x0;
    rect(ctx, p.x0 - 1, p.y - 3 + dy, w + 2, 3 - dy, OL); rect(ctx, p.x0, p.y - 2 + dy, w, 2 - dy, '#8a8fa6');
    for (let i = 0; i < w; i += 4) rect(ctx, p.x0 + i, p.y - 2 + dy, 2, 1, '#e8c030');
    rect(ctx, p.x0 + (w >> 1) - 1, p.y - 2 + dy, 3, 1, p.pressed ? '#3cff6a' : '#ff3c3c');
  }
  drawMech(ctx);
  for (const s of G.sockets) {
    if (s.big) { const x = Math.round(s.x) - 9, y = Math.round(s.y) - 18; rect(ctx, x - 1, y - 1, 16, 22, OL); rect(ctx, x, y, 14, 20, '#2a2a30'); rect(ctx, x, y, 14, 2, '#e8c030'); if (!s.filled) { rect(ctx, x + 2, y + 6, 10, 8, '#0a0a0c'); if (Math.floor(t * 2) % 2) rect(ctx, x + 4, y + 16, 6, 1, '#ffd23c'); } continue; }
    const x = Math.round(s.x) - 5, y = Math.round(s.y) - 13;
    rect(ctx, x - 1, y - 1, 10, 16, OL); rect(ctx, x, y, 8, 14, '#2a2e3a'); rect(ctx, x + 1, y + 1, 6, 1, '#4a5060');
    if (!s.filled) { rect(ctx, x + 2, y + 3, 4, 8, '#0a0c10'); if (Math.floor(t * 2) % 2) rect(ctx, x + 3, y + 12, 2, 1, '#26e0ff'); }
    rect(ctx, x + 8, y + 7, 4, 1, '#16171c');
  }
  for (const sw of G.switches) {
    const r = G.level.rooms[sw.room], c = r.circuit; if (!c) continue;
    const x = Math.round(sw.x), y = Math.round(sw.y), on = (c.state >> sw.idx) & 1;
    rect(ctx, x - 5, y - 21, 11, 14, OL); rect(ctx, x - 4, y - 20, 9, 12, '#2e323e'); rect(ctx, x - 4, y - 20, 9, 1, '#4e5466');
    const up = ((c.state >> sw.idx) & 1) === 1, ang = up ? -2.2 : -0.9;
    for (let i = 0; i < 7; i++) rect(ctx, Math.round(x + Math.cos(ang) * i), Math.round(y - 12 + Math.sin(ang) * i), 1, 1, i > 4 ? '#e0e4f0' : '#8a90a6');
    rect(ctx, x - 1, y - 13, 3, 2, '#14151a');
    // own lamp + mask dots (which lamps this switch flips)
    rect(ctx, x - 2, y - 27, 5, 5, OL); rect(ctx, x - 1, y - 26, 3, 3, on ? '#ffe27a' : '#3a2a20');
    const w = c.N * 3 - 1, px = x - (w >> 1);
    rect(ctx, px - 1, y - 19 + 10, w + 2, 3, OL);
    for (let i = 0; i < c.N; i++) rect(ctx, px + i * 3, y - 18 + 10, 2, 1, (sw.mask >> i) & 1 ? (i === sw.idx ? '#ffe27a' : '#ff9a3c') : '#2a2d38');
    ptext(ctx, String(sw.idx + 1), x - 5, y - 27, '#aab', 0, 1);
  }
  for (const T of G.targets) {
    const x = Math.round(T.x), y = Math.round(T.y), hit = T.hit;
    rect(ctx, x - 1, y + 4, 2, 4, '#26282f');
    rect(ctx, x - 4, y - 3, 8, 6, OL); rect(ctx, x - 3, y - 4, 6, 8, OL);
    rect(ctx, x - 3, y - 3, 6, 6, hit ? '#1f7a44' : '#d02a2a'); rect(ctx, x - 2, y - 2, 4, 4, hit ? '#2fbf6a' : '#f0f0f0'); rect(ctx, x - 1, y - 1, 2, 2, hit ? '#7dffb0' : '#d02a2a');
  }
  for (const k of G.pickups) {
    const bob = Math.round(Math.sin(t * 4 + k.x) * 1.5), x = Math.round(k.x), y = Math.round(k.y) + bob;
    if (k.kind === 'med') { rect(ctx, x - 4, y - 9, 9, 8, OL); rect(ctx, x - 3, y - 8, 7, 6, '#eeeeee'); rect(ctx, x - 1, y - 7, 3, 4, '#d02030'); rect(ctx, x - 2, y - 6, 5, 2, '#d02030'); }
    else if (k.kind === 'ammo') { rect(ctx, x - 5, y - 8, 11, 7, OL); rect(ctx, x - 4, y - 7, 9, 5, '#4f5b3d'); rect(ctx, x - 4, y - 7, 9, 1, '#6e7d55'); for (let i = 0; i < 3; i++) rect(ctx, x - 3 + i * 3, y - 10, 1, 3, '#e0b84a'); }
    else if (k.kind === 'nade') { rect(ctx, x - 3, y - 8, 7, 8, OL); rect(ctx, x - 2, y - 7, 5, 6, '#4a7a3a'); rect(ctx, x - 1, y - 9, 3, 2, '#2a2a30'); }
    else if (k.kind === 'key') { rect(ctx, x - 5, y - 9, 10, 7, OL); rect(ctx, x - 4, y - 8, 8, 5, '#ffd23c'); rect(ctx, x - 3, y - 7, 3, 3, '#3a3020'); rect(ctx, x + 1, y - 6, 2, 1, '#8a6a10'); }
  }
}

/* ---------- story machinery ---------- */
function drawWater(ctx, sx) {
  for (const w of G.waters) {
    if (w.top >= w.bottom + 6) continue;
    const tx0 = Math.max(Math.floor(w.x0 / TS), Math.floor(sx / TS) - 1), tx1 = Math.min(Math.ceil(w.x1 / TS) - 1, Math.floor((sx + VW) / TS) + 1);
    for (let tx = tx0; tx <= tx1; tx++) {
      let ty = Math.floor(w.top / TS); if (SOLID[tileAt(tx, ty)] === 1 && tileAt(tx, ty) !== 6) continue;
      while (ty < TH && (SOLID[tileAt(tx, ty)] !== 1 || tileAt(tx, ty) === 6)) ty++;
      const y0 = Math.round(w.top + Math.sin(G.t * 2 + tx * 0.7) * 0.8), y1 = ty * TS;
      if (y1 <= y0) continue;
      ctx.fillStyle = 'rgba(28,70,86,0.52)'; ctx.fillRect(tx * TS, y0, TS, y1 - y0);
      ctx.fillStyle = 'rgba(10,30,40,0.35)'; ctx.fillRect(tx * TS, y0 + 12, TS, Math.max(0, y1 - y0 - 12));
      ctx.fillStyle = 'rgba(150,210,220,0.55)'; ctx.fillRect(tx * TS, y0, TS, 1);
      if ((tx + Math.floor(G.t * 3)) % 5 === 0) { ctx.fillStyle = 'rgba(200,240,250,0.35)'; ctx.fillRect(tx * TS + 2, y0 + 1, 3, 1); }
    }
  }
}
function drawDecor(ctx) {
  const t = G.t;
  for (const d of G.decor) {
    const x = Math.round(d.x), y = Math.round(d.y);
    if (d.kind === 'tank') {
      const liq = d.seed % 2 ? 'rgba(90,230,190,0.45)' : 'rgba(240,200,90,0.42)';
      rect(ctx, x - 8, y - 4, 16, 4, '#8a909c'); rect(ctx, x - 8, y - 4, 16, 1, '#e6eaf0'); rect(ctx, x - 8, y - 34, 16, 4, '#8a909c'); rect(ctx, x - 8, y - 34, 16, 1, '#e6eaf0');
      rect(ctx, x - 7, y - 30, 14, 26, 'rgba(200,230,240,0.25)'); rect(ctx, x - 7, y - 27, 14, 23, liq);
      ctx.fillStyle = 'rgba(20,30,30,0.55)'; ctx.beginPath(); ctx.ellipse(x, y - 15 + Math.sin(t + d.seed) * 1, 4, 5.5, 0.3, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 3, y - 19); ctx.lineTo(x - 2, y - 24); ctx.lineTo(x, y - 20); ctx.lineTo(x + 2, y - 24); ctx.lineTo(x + 3, y - 19); ctx.fill();
      ctx.fillRect(x + 3, y - 12, 3, 1); ctx.fillRect(x + 5, y - 14, 1, 2);
      rect(ctx, x - 6, y - 29, 1, 24, 'rgba(255,255,255,0.6)'); rect(ctx, x + 5, y - 29, 1, 24, 'rgba(255,255,255,0.25)');
      for (let i = 0; i < 4; i++) { const by = y - 6 - ((t * 9 + i * 7 + d.seed) % 21); rect(ctx, x - 3 + ((i * 5 + d.seed) % 7), Math.round(by), 1, 1, 'rgba(255,255,255,0.8)'); }
      rect(ctx, x - 1, y - 40, 2, 6, '#6a707c');
    } else if (d.kind === 'desk') {
      rect(ctx, x - 12, y - 11, 24, 2, '#f2f4f8'); rect(ctx, x - 12, y - 9, 24, 1, '#9aa2ae'); rect(ctx, x - 11, y - 9, 2, 9, '#b8c0cc'); rect(ctx, x + 9, y - 9, 2, 9, '#b8c0cc');
      rect(ctx, x - 2, y - 21, 11, 8, '#3a404c'); rect(ctx, x - 1, y - 20, 9, 6, '#1a3a5a'); for (let i = 0; i < 3; i++) rect(ctx, x, y - 19 + i * 2, 3 + ((Math.floor(t * 3) + i * 2) % 5), 1, '#7ac8ff'); rect(ctx, x + 2, y - 13, 3, 2, '#3a404c');
      rect(ctx, x - 9, y - 12, 8, 1, '#c8ced8'); rect(ctx, x - 6, y - 14, 3, 2, '#e8ecf2');
    } else if (d.kind === 'cabinet') {
      rect(ctx, x - 6, y - 24, 12, 24, '#9aa2ae'); rect(ctx, x - 5, y - 23, 10, 22, '#eef1f5'); rect(ctx, x - 5, y - 12, 10, 1, '#b8c0cc'); rect(ctx, x + 2, y - 19, 1, 4, '#6a707c'); rect(ctx, x + 2, y - 9, 1, 4, '#6a707c');
      rect(ctx, x - 3, y - 21, 3, 1, '#d02030'); rect(ctx, x - 2, y - 22, 1, 3, '#d02030');
    } else if (d.kind === 'poster') {
      rect(ctx, x - 8, y - 10, 16, 20, '#8a9aa8'); rect(ctx, x - 7, y - 9, 14, 18, '#ffffff'); rect(ctx, x - 7, y - 9, 14, 3, '#3aa0b8');
      if (d.seed % 3 === 0) { ctx.strokeStyle = '#e0a020'; ctx.lineWidth = 1; for (let i = 0; i < 3; i++) { const a = i * TAU / 3 - Math.PI / 2; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 2.5, y + 1 + Math.sin(a) * 2.5, 2.2, 0, TAU); ctx.stroke(); } }
      else ptext(ctx, d.seed % 3 === 1 ? 'PELT' : 'WASH', x, y - 1, '#3a4250', 0.5, 1, '');
    }
  }
}
function drawGlove(ctx) {
  const g = G.glove; if (!g) return;
  const bx = Math.round(g.x), by = Math.round(g.y);
  rect(ctx, bx - 8, by - 1, 14, 1, '#2a2018'); rect(ctx, bx - 8, by, 14, 1, '#4a3a2a');
  if (g.rise <= 0) return;
  const gy = Math.round(by - 4 - 14 * g.rise), gx = Math.round(bx - 10 - g.ext);
  rect(ctx, bx - 8, gy + 2, 14, by - gy - 2, '#e8c030'); for (let i = 0; i < by - gy - 2; i += 4) rect(ctx, bx - 8, gy + 2 + i, 14, 2, '#d03028');
  rect(ctx, bx - 8, gy + 1, 14, 1, OL); ptext(ctx, '?', bx - 3, gy + 4, '#ffffff', 0, 1, '#000');
  const n = Math.max(3, Math.round((bx - 8 - (gx + 8)) / 3)); ctx.strokeStyle = '#d8dce6'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(bx - 8, gy - 2);
  for (let i = 1; i <= n; i++) ctx.lineTo(bx - 8 - (bx - 8 - (gx + 8)) * i / n, gy - 2 + (i % 2 ? -3 : 3)); ctx.stroke();
  rect(ctx, gx + 6, gy - 7, 4, 11, OL); rect(ctx, gx + 7, gy - 6, 3, 9, '#ffffff');
  ctx.fillStyle = OL; ctx.beginPath(); ctx.arc(gx, gy - 2, 8, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(gx + 2, gy - 9, 4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#d82020'; ctx.beginPath(); ctx.arc(gx, gy - 2, 7, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(gx + 2, gy - 9, 3, 0, TAU); ctx.fill();
  ctx.fillStyle = '#a01010'; ctx.beginPath(); ctx.arc(gx + 1, gy + 1, 5, 0, Math.PI); ctx.fill();
  rect(ctx, gx - 4, gy - 6, 2, 2, '#ff8a8a'); rect(ctx, gx - 3, gy - 4, 1, 1, '#ffffff');
}
function drawMech(ctx) {
  const t = G.t;
  drawGlove(ctx);
  // hole darkness
  if (G.hole) { const r = G.level.rooms[G.hole.room], x = G.hole.x, y = r.fmin * TS + 8, g = ctx.createLinearGradient(0, y, 0, y + 140); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); ctx.fillStyle = g; ctx.fillRect(x, y, r.x1 * TS - x, TH * TS - y); }
  // elevator track + platform
  for (const m of G.movers) {
    ctx.strokeStyle = '#2a2c33'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(m.x0, m.y0 + 8); ctx.lineTo(m.x1 + m.w, m.y1 + 8); ctx.stroke();
    ctx.strokeStyle = '#4a4e5a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(m.x0, m.y0 + 7); ctx.lineTo(m.x1 + m.w, m.y1 + 7); ctx.stroke();
    const x = Math.round(m.x), y = Math.round(m.y);
    rect(ctx, x - 1, y - 1, m.w + 2, 7, OL); rect(ctx, x, y, m.w, 5, '#4a4e5a'); rect(ctx, x, y, m.w, 1, '#8a90a6');
    for (let i = 0; i < m.w; i += 6) rect(ctx, x + i, y + 3, 3, 2, (i / 6) % 2 ? '#e8c030' : '#16171c');
    rect(ctx, x + 4, y + 5, 3, 4, '#2a2c33'); rect(ctx, x + m.w - 7, y + 5, 3, 4, '#2a2c33');
    const lx = x + 6, on = m.state !== 'idle'; rect(ctx, lx, y - 8, 4, 8, '#2e323e'); rect(ctx, lx + (on ? 3 : 0), y - 13, 1, 6, '#c8ccdc'); rect(ctx, lx + (on ? 2 : -1), y - 14, 3, 2, on ? '#3cff6a' : '#ff3c3c');
  }
  // trucks
  for (const tr of G.trucks) drawTruck(ctx, tr);
  // turrets
  for (const tu of G.turrets) {
    const x = Math.round(tu.x), y = Math.round(tu.y), py = Math.round(tu.py);
    if (tu.mount === 'floor') { rect(ctx, x - 6, y - 2, 12, 2, '#1c1d22'); rect(ctx, x - 5, y - 6, 2, 5, '#2a2c33'); rect(ctx, x + 3, y - 6, 2, 5, '#2a2c33'); }
    rect(ctx, x - 1, py, 2, y - py, '#2a2c33');
    if (!tu.alive) { rect(ctx, x - 4, py - 2, 8, 4, '#1a1414'); continue; }
    ctx.save(); ctx.translate(x, py); ctx.rotate(tu.aim); const rc = tu.recoil || 0;
    rect(ctx, -5, -4, 10, 8, OL); rect(ctx, -4, -3, 8, 6, '#4a5040'); rect(ctx, -4, -3, 8, 1, '#6a7258'); rect(ctx, 4 - rc, -1, 9, 2, '#16171c'); rect(ctx, 1, -2, 2, 1, '#ff3030');
    ctx.restore();
  }
  // fans
  for (const f of G.fans) {
    if (f.kind === 'blade') {
      const x = Math.round(f.x), y = Math.round(f.y);
      ctx.strokeStyle = OL; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, f.r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#4a4e5a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, f.r - 1, 0, TAU); ctx.stroke();
      if (f.on) { ctx.fillStyle = 'rgba(160,170,190,0.18)'; ctx.beginPath(); ctx.arc(x, y, f.r - 2, 0, TAU); ctx.fill(); }
      for (let i = 0; i < 4; i++) { const a = f.ang + i * TAU / 4; ctx.strokeStyle = '#8a90a6'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * (f.r - 3), y + Math.sin(a) * (f.r - 3)); ctx.stroke(); }
      rect(ctx, x - 2, y - 2, 4, 4, f.on ? '#ff3c3c' : '#3a3d46');
      if (!f.on) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(x, y, f.r - 2, 0, TAU); ctx.fill(); }
    } else {
      const x0 = Math.round(f.x0), x1 = Math.round(f.x1), y = Math.round(f.y);
      rect(ctx, x0 - 2, y - 4, x1 - x0 + 4, 4, OL); rect(ctx, x0 - 1, y - 3, x1 - x0 + 2, 3, '#3a3e4b');
      for (let i = 0; i < x1 - x0; i += 3) rect(ctx, x0 + i, y - 3, 1, 2, ((i / 3 + Math.floor(f.ang * 2)) % 2) ? '#8a90a6' : '#1c1d22');
      rect(ctx, x0 - 2, y - 5, 2, 1, f.on ? '#3cff6a' : '#ff3c3c');
    }
  }
  // ropes
  for (const r of G.ropes) {
    const P = r.parts; rect(ctx, Math.round(P[0].x) - 3, Math.round(P[0].y) - 1, 7, 3, '#3a3d46');
    ctx.strokeStyle = '#2a1c10'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(P[0].x, P[0].y); for (const p of P) ctx.lineTo(p.x, p.y); ctx.stroke();
    ctx.strokeStyle = '#a07a48'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(P[0].x, P[0].y); for (const p of P) ctx.lineTo(p.x, p.y); ctx.stroke();
    const e = P[P.length - 1]; rect(ctx, Math.round(e.x) - 1, Math.round(e.y), 3, 3, '#6a4a28');
  }
  // valves
  for (const v of G.valves) {
    const x = Math.round(v.x), y = Math.round(v.y) - 12, a = (v.turned ? 1.2 : 0) + (v.anim > 0 ? (1 - v.anim) * 6 : 0);
    rect(ctx, x - 1, y, 3, 12, '#3a3e4b'); rect(ctx, x - 6, y + 10, 13, 2, '#2a2d38');
    ctx.strokeStyle = OL; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x + 0.5, y, 5, 0, TAU); ctx.stroke();
    ctx.strokeStyle = v.turned ? '#3cff6a' : '#d03030'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x + 0.5, y, 5, 0, TAU); ctx.stroke();
    for (let i = 0; i < 3; i++) { const b = a + i * TAU / 3; ctx.beginPath(); ctx.moveTo(x + 0.5, y); ctx.lineTo(x + 0.5 + Math.cos(b) * 5, y + Math.sin(b) * 5); ctx.stroke(); }
  }
  // notes
  for (const n of G.notes) {
    const x = Math.round(n.x), y = Math.round(n.y) - 14 + Math.round(Math.sin(t * 2 + n.x) * 1), k = (LORE[n.id] || {}).k || 'paper';
    const col = { sign: '#f2d21e', sticky: '#fff27a', memo: '#ffffff', tag: '#e3c98a', blood: '#7a0a12', graffiti: '#f2f2ee', plaque: '#d8b860', carving: '#9aa0aa', tally: '#9a948a' }[k] || '#e8e2cc';
    rect(ctx, x - 3, y - 4, 7, 8, OL); rect(ctx, x - 2, y - 3, 5, 6, n.read ? shade(col, 0.6) : col);
    if (k === 'memo') rect(ctx, x - 2, y - 3, 5, 1, '#3aa0b8');
    rect(ctx, x - 1, y - 1, 3, 1, k === 'blood' ? '#3a0408' : '#6a6458'); rect(ctx, x - 1, y + 1, 3, 1, k === 'blood' ? '#3a0408' : '#6a6458');
  }
  // cages
  for (const c of G.cages) {
    const w = c.cell ? 30 : 22, h = c.cell ? 44 : 40, x = Math.round(c.x - w / 2), y = Math.round(c.y - h);
    rect(ctx, x, y, w, 2, '#3a3d46'); rect(ctx, x, c.y - 2, w, 2, '#3a3d46');
    for (let i = 0; i <= w; i += 3) { if (c.open && i > 2 && i < w - 2) continue; rect(ctx, x + i, y, 1, h, '#5a5e6a'); }
    if (c.open) { for (let i = 0; i < w - 4; i += 3) rect(ctx, x - (w - 4) + i, y + 2, 1, h - 4, '#3a3d46'); }
    else { rect(ctx, x + w - 3, Math.round(c.y - h / 2) - 2, 3, 4, '#e8c030'); }
  }
  // socket variants (fan + big slot) are drawn by drawWorld's socket loop; light at the end
  if (G.light) { const x = G.light.x, y = G.light.y; ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(x + 20, y - 60, 5, x + 20, y - 60, 120); g.addColorStop(0, 'rgba(255,250,230,0.9)'); g.addColorStop(1, 'rgba(255,240,200,0)'); ctx.fillStyle = g; ctx.fillRect(x - 100, y - 180, 240, 220); ctx.restore(); }
}
function drawTruck(ctx, tr) {
  const x0 = Math.round(tr.x0), y1 = Math.round(tr.y1), w = tr.x1 - tr.x0, h = tr.y1 - tr.y0, f = tr.face, dead = !tr.alive;
  const ol = dead ? '#1a1a1a' : '#4a5236', dk = dead ? '#141414' : '#363c28', cv = dead ? '#1e1c1a' : '#5a6244', glass = dead ? '#0a0a0a' : '#2a3a48';
  const cabW = 26, cabX = f > 0 ? x0 + w - cabW : x0, bedX = f > 0 ? x0 : x0 + cabW;
  ctx.save(); if (tr.hurt > 0) { tr.hurt -= 1 / 60; ctx.globalAlpha = 0.8; }
  rect(ctx, x0 - 1, y1 - h + 6, w + 2, h - 12, OL);
  rect(ctx, bedX, y1 - 18, w - cabW, 8, dk); rect(ctx, bedX, y1 - h + 6, w - cabW, h - 24, cv);
  for (let i = 4; i < w - cabW; i += 10) rect(ctx, bedX + i, y1 - h + 6, 1, h - 24, dk);
  rect(ctx, bedX, y1 - h + 6, w - cabW, 2, dead ? '#2a2826' : '#6e7856');
  rect(ctx, cabX, y1 - h + 10, cabW, h - 20, ol); rect(ctx, cabX + (f > 0 ? 4 : 6), y1 - h + 13, cabW - 10, 8, glass); rect(ctx, cabX + (f > 0 ? cabW - 3 : 0), y1 - 18, 3, 4, dead ? '#222' : '#ffe8a0');
  rect(ctx, x0, y1 - 12, w, 4, dk);
  for (const wx of [x0 + 12, x0 + w / 2, x0 + w - 12]) { ctx.fillStyle = OL; ctx.beginPath(); ctx.arc(wx, y1 - 7, 7, 0, TAU); ctx.fill(); ctx.fillStyle = dead ? '#1a1a1a' : '#26272c'; ctx.beginPath(); ctx.arc(wx, y1 - 7, 5.5, 0, TAU); ctx.fill(); rect(ctx, Math.round(wx) - 1, y1 - 8, 3, 3, '#5a5e6a'); }
  if (!dead) ptext(ctx, 'M-7', bedX + 8, y1 - h + 12, '#2a2e20', 0, 1, '');
  ctx.restore();
}

/* ---------- lighting ---------- */
function drawLighting(ctx, sx, sy) {
  if (!LM) LM = mk(VW, VH);
  const l = LM.x, pl = G.player, r = roomAt(pl.cx);
  const AMB = { scrap: '#86726a', cistern: '#4a5660', lab: '#e2e6ee', vent: '#4e505c', foundry: '#62504a', military: '#565a66', prison: '#4c4a56', abyss: '#30303c' };
  l.globalCompositeOperation = 'source-over'; l.fillStyle = (r && AMB[r.theme]) || (r && r.indoor ? '#55576a' : '#666a86'); l.fillRect(0, 0, VW, VH);
  l.globalCompositeOperation = 'lighter';
  const glow = (x, y, rad, col, a) => {
    x -= sx; y -= sy; if (x < -rad || y < -rad || x > VW + rad || y > VH + rad) return;
    const g = l.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0)); l.fillStyle = g; l.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  };
  for (const lp of G.lamps) { if (lp.kind === 'post') { glow(lp.x, lp.y - 30, 95, '#cfdcff', 0.55); glow(lp.x, lp.y - 30, 26, '#ffffff', 0.5); } else { glow(lp.x, lp.y + 12, 90, '#ffd9a0', 0.6); glow(lp.x, lp.y + 9, 20, '#fff2d0', 0.5); } }
  glow(pl.cx, pl.cy - 18, 90, '#8f98c0', 0.32);
  for (const d of G.doors) if (d.lightCol) glow((d.tx + 1) * TS, d.ty0 * TS - 5, 22, d.lightCol, 0.45);
  for (const s of G.sockets) glow(s.x - 1, s.y - 6, s.filled ? 40 : 14, '#26e0ff', s.filled ? 0.6 : 0.3);
  for (const b of G.boxes) if (b.kind === 'cell') { const c = boxCenter(b); glow(c.x, c.y, 28, '#26e0ff', 0.45); }
  for (const sw of G.switches) { const c = G.level.rooms[sw.room].circuit; if (c && (c.state >> sw.idx) & 1) glow(sw.x, sw.y - 25, 14, '#ffe27a', 0.5); }
  for (const T of G.targets) glow(T.x, T.y, 12, T.hit ? '#3cff6a' : '#ff3030', 0.35);
  for (const k of G.pickups) glow(k.x, k.y - 5, 12, k.kind === 'key' ? '#ffd23c' : '#ffffff', 0.25);
  for (const ch of G.chars) if (ch.alive && ch.genome.pattern === 'glow') glow(ch.cx, ch.cy - 16, 22, ch.genome.patCol, 0.25);
  for (const n of G.nades) glow(n.x, n.y, n.acid ? 16 : 10, n.acid ? '#9aff3a' : '#ff4030', n.acid ? 0.5 : Math.floor(G.t * 10) % 2 ? 0.5 : 0.1);
  for (const c of G.chars) if (c.alive && c.monster) glow(c.p.head.x, c.p.head.y, 10, c.genome.eye, 0.45);
  for (const tu of G.turrets) if (tu.alive) glow(tu.x, tu.py, 16, '#ff3030', 0.4);
  if (G.boss && G.boss.alive) { glow(G.boss.cx, G.boss.cy - 30, 110, '#ffb8a8', 0.45); glow(G.boss.p.head.x, G.boss.p.head.y, 16, '#ff2020', 0.6); }
  for (const c of G.chars) if (c.alive && c.ally) glow(c.cx, c.cy - 16, 40, '#9fc8ff', 0.2);
  for (const tr of G.trucks) if (!tr.alive && tr.smoke > 0) glow((tr.x0 + tr.x1) / 2, tr.y0, 70, '#ff7a2a', Math.min(0.6, tr.smoke / 10));
  for (const f of G.fans) if (f.kind === 'lift' && f.on) glow(f.x, f.y - 20, 50, '#8fd0ff', 0.35);
  for (const n of G.notes) if (!n.read) glow(n.x, n.y - 14, 12, '#fff2d0', 0.35);
  for (const lp of G.lamps) if (lp.kind === 'shaft') { glow(lp.x, 40, 160, '#cfe0ff', 0.45); }
  for (const lp of G.lamps) if (lp.kind === 'grill') glow(lp.x, lp.y + 6, 60, '#bfe0ff', 0.5);
  for (const lp of G.lamps) if (lp.kind === 'strip') glow(lp.x, lp.y + 10, 80, '#f0f8ff', 0.5);
  for (const d of G.decor) if (d.kind === 'tank') glow(d.x, d.y - 16, 26, d.seed % 2 ? '#7affd0' : '#ffd27a', 0.35); else if (d.kind === 'desk') glow(d.x + 3, d.y - 14, 14, '#7ac8ff', 0.4);
  if (G.light) { glow(G.light.x + 20, G.light.y - 40, 300, '#fff6dc', 0.95); glow(G.light.x + 20, G.light.y - 40, 120, '#ffffff', 0.9); }
  for (const f of G.fx) {
    if (f.t === 'flash') { const k = f.life / f.max; glow(f.x, f.y, f.s > 10 ? f.s * 3.5 : 46, '#ffc070', 0.85 * k + 0.15); }
    else if (f.t === 'spark' && Math.random() < 0.3) glow(f.x, f.y, 6, '#ffb040', 0.4);
  }
  l.globalCompositeOperation = 'source-over';
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.imageSmoothingEnabled = true; ctx.drawImage(LM.c, 0, 0); ctx.restore(); ctx.imageSmoothingEnabled = false;
  // bloom on light sources
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const halo = (x, y, rad, col, a) => { x -= sx; y -= sy; if (x < -rad || x > VW + rad || y < -rad || y > VH + rad) return; const g = ctx.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2); };
  for (const lp of G.lamps) { if (lp.kind === 'post') { halo(lp.x - 6, lp.y - 31, 10, '#dfe8ff', 0.5); halo(lp.x + 5, lp.y - 31, 10, '#dfe8ff', 0.5); } else if (lp.kind === 'strip') halo(lp.x, lp.y + 3, 12, '#eaf6ff', 0.3); else if (lp.kind !== 'shaft') halo(lp.x, lp.y + 8, 9, '#ffe2b0', 0.45); }
  for (const s of G.sockets) if (s.filled) halo(s.x - 1, s.y - 6, 10, '#26e0ff', 0.5);
  for (const b of G.boxes) if (b.kind === 'cell') { const c = boxCenter(b); halo(c.x, c.y, 8, '#26e0ff', 0.35); }
  ctx.restore();
}

/* ---------- HUD ---------- */
const HUD_ICON = {};
function hudIcon(id, cur) {
  const key = id + (cur ? 1 : 0); if (HUD_ICON[key]) return HUD_ICON[key];
  const g = gunSprite(id), s = mk(g.w, g.h), x = s.x;
  x.drawImage(g.c, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = cur ? '#f2f2f6' : '#6a6e7c'; x.fillRect(0, 0, g.w, g.h);
  x.globalCompositeOperation = 'source-over';
  const d = g.x.getImageData(0, 0, g.w, g.h).data, o = x.getImageData(0, 0, g.w, g.h);
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] && d[i] < 20 && d[i + 1] < 20 && d[i + 2] < 25) { o.data[i] = o.data[i + 1] = o.data[i + 2] = cur ? 120 : 40; }
  x.putImageData(o, 0, 0); HUD_ICON[key] = s; return s;
}
function drawHud(ctx) {
  const pl = G.player, hp = Math.max(0, Math.round(pl.hp)), hc = hp > 50 ? '#3cff6a' : hp > 25 ? '#ffd23c' : '#ff3c3c';
  // health
  ptext(ctx, hp + '%', 6, 5, hc, 0, 2); rect(ctx, 6, 18, 42, 3, '#000'); rect(ctx, 7, 19, Math.round(40 * hp / CFG.player.hp), 1, hc);
  const wn = []; if (pl.wounds.leg > 8) wn.push('LEG WOUND'); if (pl.wounds.arm > 8) wn.push('ARM WOUND'); if (pl.bleed > 0) wn.push('BLEEDING');
  wn.forEach((w, i) => ptext(ctx, w, 6, 24 + i * 7, Math.floor(G.t * 3) % 2 && w === 'BLEEDING' ? '#ff6a6a' : '#d04040'));
  if (pl.air < 0.999) { const k = pl.air; ptext(ctx, 'AIR', 6, 45, k < 0.3 ? '#ff6a6a' : '#8fd0ff'); rect(ctx, 20, 46, 40, 4, '#000'); rect(ctx, 21, 47, Math.round(38 * k), 2, k < 0.3 ? '#ff6a6a' : '#8fd0ff'); }
  const allies = G.chars.filter(c => c.alive && c.ally).length; if (allies) ptext(ctx, 'ALLIES ' + allies, VW - 6, 46, '#5ab8ff', 1);
  if (G.boss && G.boss.alive && roomIndexAt(pl.cx) === G.boss.ai.room) { const k = G.boss.hp / G.boss.maxhp; ptext(ctx, 'THE WARDEN', VW / 2, 14, '#ff6a6a', 0.5); rect(ctx, VW / 2 - 56, 22, 112, 5, '#000'); rect(ctx, VW / 2 - 55, 23, Math.round(110 * k), 3, '#d02838'); }
  // enemies
  const alive = G.chars.filter(c => c.alive && c.ai && (c.team === 'enemy' || c.team === 'monster')).length;
  ptext(ctx, 'ENEMIES: ' + alive + '/' + G.totalEnemies, VW / 2, 5, '#e8e8f0', 0.5);
  // weapon slots
  for (let i = 0; i < 3; i++) {
    const s = pl.inv.slots[i], cur = i === pl.inv.cur, cx = VW - 104 + i * 38;
    ptext(ctx, String(i + 1), cx - 17, 3, cur ? '#ffe27a' : '#555', 0);
    if (!s) { ptext(ctx, '- -', cx, 9, '#555', 0.5); ptext(ctx, '--', cx, 19, '#555', 0.5); continue; }
    const spr = hudIcon(s.id, cur), k = Math.min(1, 32 / spr.w) * (cur ? 1 : 0.85);
    ctx.save(); ctx.translate(cx, 11); ctx.scale(k, k); ctx.drawImage(spr.c, -spr.w / 2, -spr.h / 2); ctx.restore();
    const rl = cur && pl.reloadT > 0;
    ptext(ctx, rl ? 'RELOAD' : s.mag + '|' + s.res, cx, 20, cur ? (s.mag === 0 ? '#ff5a5a' : '#ffffff') : '#888', 0.5);
    if (cur) ptext(ctx, WEAPONS[s.id].name, cx, 28, '#cfd3e0', 0.5);
  }
  ptext(ctx, 'GRENADES ' + pl.nades + (pl.keys ? '   KEYCARD' : ''), VW - 6, 38, pl.keys ? '#ffd23c' : '#9aa0b4', 1);
  // objective + bottom bar
  const r = roomAt(pl.cx), li = r ? lockInfo(r) : null;
  if (li && li.text && !G.banner) { const open = li.open; ptext(ctx, li.text, VW / 2, VH - 18, open ? '#7dffb0' : '#ffe27a', 0.5); }
  ptext(ctx, 'CONTROLS (F1)' + (G.sandbox ? '   SANDBOX: 4-9 SPAWN' : ''), 6, VH - 9, '#6a6f80', 0);
  const prog = G.roomMax / G.level.rooms.length;
  ptext(ctx, 'LV ' + G.n + '  ' + Math.round(prog * 100) + '%', VW - 58, VH - 9, '#9aa0b4', 1);
  rect(ctx, VW - 54, VH - 7, 48, 3, '#000'); rect(ctx, VW - 53, VH - 6, Math.round(46 * prog), 1, '#cfd3e0');
  // room banner
  if (G.banner) { const a = Math.min(1, G.banner.t); ctx.globalAlpha = a; ptext(ctx, G.banner.a, VW / 2, 44, '#ffffff', 0.5, 2); const br = G.level.rooms[G.banner.i]; ptext(ctx, br ? lockInfo(br).text : '', VW / 2, 60, '#ffe27a', 0.5); ctx.globalAlpha = 1; }
}

/* ---------- character gallery / species select (V) ---------- */
let GAL = null;
function drawGallery(ctx) {
  if (!GAL) GAL = PRESETS.map((g, i) => { const c = makeChar(0, 0, g, {}); c.aim = 0.25; c.onGround = true; c.t = i * 0.7; c.wep = { id: ['rifle', 'smg', 'rifle', 'shotgun', 'smg', 'rifle'][i % 6], mag: 1 }; return c; });
  ctx.fillStyle = '#16171d'; ctx.fillRect(0, 0, VW, VH);
  ptext(ctx, 'CHOOSE YOUR SPECIES', VW / 2, 5, '#ff4a5a', 0.5, 2);
  const cw = VW / 6, chh = 62, hov = galleryCell();
  ptext(ctx, 'CLICK TO PICK  ·  V OR ESC TO CLOSE', VW / 2, 19, '#6a6f80', 0.5);
  GAL.forEach((ch, i) => {
    const gx = (i % 6) * cw, gy = 28 + Math.floor(i / 6) * chh, sel = i === G.skin, hv = i === hov;
    if (sel || hv) { rect(ctx, gx + 2, gy, cw - 4, chh - 3, sel ? '#2a2d3a' : '#20222b'); if (sel) { rect(ctx, gx + 2, gy, cw - 4, 1, '#ffe27a'); rect(ctx, gx + 2, gy + chh - 4, cw - 4, 1, '#ffe27a'); } }
    ch.cx = gx + cw / 2 + 4; ch.cy = gy + 47; poseChar(ch, 1 / 60);
    for (let k = 0; k < 4; k++) { const t = ch.p['t' + (k + 1)], r = ch.tailRest[k]; t.x = r.x; t.y = r.y; }
    drawChar(ctx, ch);
    ptext(ctx, ch.genome.name, gx + cw / 2, gy + 50, sel ? '#ffe27a' : '#9aa0b4', 0.5);
  });
  const mx = Math.round(G.mouse.x), my = Math.round(G.mouse.y); ctx.fillStyle = '#fff'; ctx.fillRect(mx - 4, my, 3, 1); ctx.fillRect(mx + 2, my, 3, 1); ctx.fillRect(mx, my - 4, 1, 3); ctx.fillRect(mx, my + 2, 1, 3);
}
function galleryCell() { const cw = VW / 6, col = Math.floor(G.mouse.x / cw), row = Math.floor((G.mouse.y - 28) / 62); return col >= 0 && col < 6 && row >= 0 && row < 3 ? row * 6 + col : -1; }

function render(ctx) {
  if (G.state === 'falling' && G.fall) { ctx.setTransform(2, 0, 0, 2, 0, 0); ctx.imageSmoothingEnabled = false; drawFall(ctx); return; }
  if (G.gallery) { ctx.setTransform(2, 0, 0, 2, 0, 0); ctx.imageSmoothingEnabled = false; drawGallery(ctx); return; }
  const cam = G.cam, sx = Math.round(cam.x + (cam.shake ? rnd(-cam.shake, cam.shake) * 0.5 : 0)), sy = Math.round(cam.y + (cam.shake ? rnd(-cam.shake, cam.shake) * 0.5 : 0));
  ctx.setTransform(2, 0, 0, 2, 0, 0); ctx.imageSmoothingEnabled = false;
  drawBG(ctx, cam);
  ctx.save(); ctx.translate(-sx, -sy);
  const sw = Math.min(VW, G.terrain.width - sx), sh = Math.min(VH, G.terrain.height - sy);
  if (sw > 0 && sh > 0) { ctx.drawImage(G.terrain, sx, sy, sw, sh, sx, sy, sw, sh); ctx.drawImage(G.blood, sx, sy, sw, sh, sx, sy, sw, sh); }
  drawWorld(ctx);
  for (const b of G.boxes) drawBox(ctx, b);
  for (const ch of G.chars) if (!ch.alive) drawChar(ctx, ch);
  for (const ch of G.chars) if (ch.alive) drawChar(ctx, ch);
  drawWater(ctx, sx);
  for (const n of G.nades) { if (n.acid) { rect(ctx, Math.round(n.x) - 2, Math.round(n.y) - 2, 4, 4, '#2a4a10'); rect(ctx, Math.round(n.x) - 1, Math.round(n.y) - 1, 3, 3, '#9aff3a'); continue; } rect(ctx, Math.round(n.x) - 2, Math.round(n.y) - 2, 4, 4, OL); rect(ctx, Math.round(n.x) - 1, Math.round(n.y) - 1, 2, 2, Math.floor(G.t * 10) % 2 ? '#ff5a3a' : '#4a7a3a'); }
  for (const f of G.fx) {
    const x = Math.round(f.x), y = Math.round(f.y);
    switch (f.t) {
      case 'blood': case 'casing': case 'spark': case 'gib': case 'chip': ctx.fillStyle = f.c; ctx.fillRect(x, y, f.s || 1, f.s || 1); if (f.t === 'gib') { ctx.fillStyle = '#0d0d12'; ctx.fillRect(x - 1, y + f.s, f.s + 2, 1); } break;
      case 'tracer': ctx.strokeStyle = f.c; ctx.globalAlpha = 0.8; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x2, f.y2); ctx.stroke(); ctx.globalAlpha = 1; break;
      case 'flash': { const k = f.life / f.max, r = f.s * (f.s > 10 ? (1.1 - k * 0.3) : 1); ctx.fillStyle = f.s > 10 ? (k > 0.5 ? '#fff6c0' : '#ffb040') : '#fff2a0'; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, TAU); ctx.fill(); break; }
      case 'smoke': { const k = f.life / f.max; ctx.globalAlpha = k * 0.7; ctx.fillStyle = '#4a4a54'; const s = Math.round(f.s * (2 - k)); ctx.fillRect(x - s, y - s, s * 2, s * 2); ctx.globalAlpha = 1; break; }
      case 'claw': ctx.fillStyle = '#fff'; for (let i = 0; i < 3; i++) ctx.fillRect(x + f.f * i * 3, y - 4 + i * 3, 4, 1); break;
      case 'bubble': ctx.fillStyle = 'rgba(200,240,255,0.7)'; ctx.fillRect(x, y, 1, 1); break;
      case 'wind': ctx.fillStyle = 'rgba(200,230,255,0.25)'; ctx.fillRect(x, y, 1, 4); break;
    }
  }
  if (G.grab) { const p = G.grab; ctx.strokeStyle = '#5dff8a'; ctx.globalAlpha = 0.6; ctx.setLineDash([2, 2]); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(G.mouse.wx, G.mouse.wy); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
  ctx.restore();
  drawLighting(ctx, sx, sy);
  // floating texts + prompt (after lighting so they stay readable)
  for (const f of G.fx) if (f.t === 'text') { ctx.globalAlpha = Math.min(1, f.life / f.max * 2); ptext(ctx, f.s, Math.round(f.x - sx), Math.round(f.y - sy), '#ffffff', 0.5); ctx.globalAlpha = 1; }
  if (G.interact) { const it = G.interact, x = Math.round(it.x - sx), y = Math.round(it.y - sy) - 8, w = it.label.length * 4 + 5; rect(ctx, x - (w >> 1), y - 2, w, 9, 'rgba(0,0,0,0.65)'); ptext(ctx, it.label, x, y, it.locked ? '#ff6a6a' : '#ffffff', 0.5); }
  // crosshair + mag counter
  const mx = Math.round(G.mouse.x), my = Math.round(G.mouse.y), pl = G.player, w = pl.wep;
  ctx.fillStyle = '#fff'; ctx.fillRect(mx - 4, my, 3, 1); ctx.fillRect(mx + 2, my, 3, 1); ctx.fillRect(mx, my - 4, 1, 3); ctx.fillRect(mx, my + 2, 1, 3);
  if (w && pl.alive) { const rl = pl.reloadT > 0; ptext(ctx, rl ? '...' : String(w.mag), mx + 5, my + 4, rl ? '#9ab' : w.mag === 0 ? '#ff5a5a' : '#ffffffaa', 0, 1, '#00000088'); }
  drawHud(ctx);
  if (G.hurtFlash > 0) { const a = Math.min(0.16, G.hurtFlash * 0.7); const g = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.3, VW / 2, VH / 2, VW * 0.6); g.addColorStop(0, 'rgba(200,0,20,' + a * 0.3 + ')'); g.addColorStop(1, 'rgba(200,0,20,' + a * 2 + ')'); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH); }
  if (G.ending) { const k = clamp(G.ending.t / (G.ending.kind === 'light' ? 3 : 1.2), 0, 1); ctx.fillStyle = G.ending.kind === 'light' ? 'rgba(255,250,235,' + k + ')' : 'rgba(0,0,0,' + k + ')'; ctx.fillRect(0, 0, VW, VH); }
  if (G.whiteIn > 0) { ctx.fillStyle = 'rgba(220,240,255,' + Math.min(1, G.whiteIn * 2) + ')'; ctx.fillRect(0, 0, VW, VH); }
}
