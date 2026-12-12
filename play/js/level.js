'use strict';
/* ==========================================================================
   PELTBREAKER — level.js   (v3: room plans, story rooms, reachability)
   A level is a chain of rooms; every room ends in a 2-tile wall with a DOOR.
   genLevel(n, seed, plan) — plan is null for ENDLESS (random room types) or
   a chapter plan from story.js: { theme, rooms: [spec, ...] } where a spec is
   { type, theme?, indoor?, pool?, count?, cages?, notes?, faction? }.

   Lock rooms (door opens when solved, then E)
     kill key power weights circuit timed blast        (as before)
     drain    flooded room; turn both valves to pump it out (one is underwater)
     fan      a blade fan blocks the way: jam it with a crate or find its breaker
     destroy  take out every turret and truck
     bigkey   (boss arena) drag the Warden's heavy keycard into the giant door
   Traversal rooms (shape is the puzzle)
     hole     scrapyard cliff into a massive hole — jump in to end the chapter
     landing  you fall from above into a deep pool
     updraft  power the floor fan, ride the wind up to the door
     elevator ride a diagonal platform down a chasm while they shoot at you
     ropes    swing across a spike pit on hanging ropes
     stairs   the staircase to the light (the ending)
     cells    prison block with locked cells (free the prisoners)

   Everything that must be reached is placed on cells from reachMap(): a
   breadth-first search with the player's jump, crouch-crawl and swimming.
   ========================================================================== */
const DOOR_ROWS = 6, JUMP_ROWS = 6;
const LOCKS = ['kill', 'key', 'power', 'weights', 'circuit', 'timed', 'blast'];
const TRAVERSAL = ['hole', 'landing', 'updraft', 'elevator', 'ropes', 'stairs'];

/* ---------- reachability (tile units) ---------- */
function isSolidT(t) { return t === 1 || t === 2 || t === 3 || t === 6; }
function clearRows(T, W, x, y0, y1) { for (let y = y0; y <= y1; y++) { if (y < 0) return false; if (T[y * W + x] !== 0) return false; } return true; }
function standableT(T, W, H, x, y) { return x >= 0 && x < W && y >= 6 && y < H && isSolidT(T[y * W + x]) && clearRows(T, W, x, y - 5, y - 1); }
function crawlableT(T, W, H, x, y) { return x >= 0 && x < W && y >= 4 && y < H && isSolidT(T[y * W + x]) && clearRows(T, W, x, y - 3, y - 1); }
/* waters: [{x0,x1 (tiles), top (row)}] — anything below top inside x0..x1 is swimmable */
function reachMap(T, W, H, starts, xlo, xhi, waters) {
  const seen = new Uint8Array(W * H), q = [];
  const inR = x => x >= xlo && x <= xhi;
  const S5 = (x, y) => inR(x) && standableT(T, W, H, x, y);
  const S3 = (x, y) => inR(x) && crawlableT(T, W, H, x, y);
  const air = (x, y) => x >= 0 && y >= 0 && x < W && y < H && T[y * W + x] === 0;
  const clear = (x, y0, y1) => { for (let y = y0; y <= y1; y++) if (!air(x, y)) return false; return true; };
  const add = (x, y) => { const i = y * W + x; if (seen[i] || !S3(x, y)) return; seen[i] = 1; q.push(x, y); };
  const wet = (waters || []).map(w => ({ w, done: false }));
  for (const s of starts) add(s[0], s[1]);
  while (q.length) {
    const y = q.pop(), x = q.pop();
    // swimming: touching a body of water reaches all of it, plus shores you can climb out onto
    for (const o of wet) {
      if (o.done) continue; const w = o.w;
      if (x < w.x0 - 1 || x > w.x1 + 1 || y - 1 < w.top - 1) continue;
      o.done = true;
      for (let xx = Math.max(w.x0 - 1, xlo); xx <= Math.min(w.x1 + 1, xhi); xx++) for (let yy = w.top - 3; yy < H; yy++) {
        if (!S3(xx, yy)) continue;
        const sub = yy - 1 >= w.top, shore = yy <= w.top + 1 && yy >= w.top - 3 && ((air(xx - 1, w.top) && xx - 1 >= w.x0) || (air(xx + 1, w.top) && xx + 1 <= w.x1) || air(xx, w.top));
        if (sub || shore) add(xx, yy);
      }
    }
    const tall = S5(x, y);
    for (const dx of [-1, 1]) {
      const nx = x + dx; if (!inR(nx)) continue;
      add(nx, y);
      if (clear(x, y - 4, y - 1)) add(nx, y - 1);
      if (clear(nx, y - 3, y - 1)) {
        for (let yy = y + 1; yy < H; yy++) { if (T[(yy - 1) * W + nx] === 4) break; if (S3(nx, yy)) { add(nx, yy); break; } if (!air(nx, yy - 1)) break; }
      }
    }
    if (!tall) continue;
    for (let dy = 1; dy <= JUMP_ROWS; dy++) {
      if (!clear(x, y - 5 - dy, y - 1)) break;
      for (let dx = -4; dx <= 4; dx++) {
        const tx = x + dx, ty = y - dy; if (!dx || !S5(tx, ty)) continue;
        let ok = true; for (let cx = Math.min(x, tx); cx <= Math.max(x, tx) && ok; cx++) if (!clear(cx, ty - 5, ty - 1)) ok = false;
        if (ok) add(tx, ty);
      }
    }
    if (clear(x, y - 6, y - 1)) for (let dx = -6; dx <= 6; dx++) {
      if (Math.abs(dx) < 2) continue; const tx = x + dx; if (!inR(tx)) continue;
      let ok = true; for (let cx = Math.min(x, tx); cx <= Math.max(x, tx) && ok; cx++) if (!clear(cx, y - 6, y - 1)) ok = false;
      if (!ok) continue;
      for (let ty = y; ty < Math.min(H, y + 12); ty++) { if (S3(tx, ty)) { add(tx, ty); break; } if (!air(tx, ty)) break; if (T[ty * W + tx] === 4) break; }
    }
  }
  return seen;
}

/* ---------- endless room plan ---------- */
function pickRoomTypes(n, count, rng) {
  let pool = n <= 1 ? ['weights', 'circuit', 'timed'] : n === 2 ? ['weights', 'circuit', 'timed', 'key', 'power', 'kill'] : LOCKS.slice();
  if (n >= 3) pool = pool.concat(['destroy', 'fan', 'drain']);
  const out = ['kill']; let bag = [];
  while (out.length < count) {
    if (!bag.length) { bag = pool.slice(); for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } }
    const idx = bag.findIndex(t => t !== out[out.length - 1]);
    if (idx < 0) { bag = []; continue; }
    out.push(bag.splice(idx, 1)[0]);
  }
  if (n >= 5 && rng() < 0.5) out.splice(1 + Math.floor(rng() * (out.length - 1)), 0, 'ropes');
  return out;
}

function genLevel(n, seed, plan) {
  const rng = mulberry32(hash2(seed >>> 0, 0x9e37) ^ (n * 0x85ebca6b));
  const R = (a, b) => a + Math.floor(rng() * (b - a + 1)), chance = p => rng() < p, pk = a => a[Math.floor(rng() * a.length)];
  const specs = plan ? plan.rooms : (() => { const c = clamp(3 + Math.floor((n - 1) / 2), 3, 7); return pickRoomTypes(n, c, rng).map(t => ({ type: t, cages: n >= 2 && chance(0.2) ? 1 : 0 })); })();
  const levelTheme = plan ? plan.theme : pk(['rock', 'lab', 'lab', 'foundry', 'prison', 'military', 'cistern']);
  const nRooms = specs.length;

  /* ---- widths ---- */
  const WID = { hole: [86, 92], landing: [54, 60], drain: [56, 64], updraft: [44, 50], elevator: [96, 104], ropes: [76, 92], stairs: [56, 60], arena: [72, 80], cells: [64, 72], destroy: [70, 84], fan: [54, 60] };
  const rooms = []; let x = 2;
  for (let i = 0; i < nRooms; i++) {
    const sp = specs[i], t = sp.type, wr = WID[t];
    const w = wr ? R(wr[0], wr[1]) : R(48, 58) + (t === 'kill' || t === 'timed' ? R(4, 10) : 0) + (i === 0 ? 4 : 0);
    const thm = sp.theme || levelTheme;
    const defIndoor = thm === 'lab' && !['landing', 'hole', 'stairs'].includes(t) ? true : ['landing', 'hole', 'stairs'].includes(t) ? false : ['drain', 'updraft', 'elevator', 'ropes', 'arena', 'cells', 'fan'].includes(t) ? true : (i === 0 ? chance(0.35) : chance(0.55));
    rooms.push({ i, type: t, spec: sp, theme: sp.theme || levelTheme, x0: x, x1: x + w, indoor: sp.indoor !== undefined ? sp.indoor : defIndoor, done: false, enemies: [], special: TRAVERSAL.includes(t) });
    x += w + 2;
  }
  const tailX = specs[nRooms - 1].type === 'hole' ? 26 : 0, W = x + 2 + tailX, HM = 140;
  const f = new Int16Array(W).fill(40), c = new Int16Array(W).fill(0), pit = new Uint8Array(W), chasm = new Uint8Array(W);
  const crawl = new Uint8Array(W);

  /* ---- floors ---- */
  let cur = R(32, 36);
  const walk = (a, b, lo, hi, flatEnds) => {
    let xx = a;
    for (let k = 0; k < (flatEnds ? 8 : 0) && xx < b; k++) f[xx++] = cur;
    const stop = b - (flatEnds ? 8 : 0);
    while (xx < stop) {
      const len = R(4, 11); for (let k = 0; k < len && xx < stop; k++) f[xx++] = cur;
      if (xx >= stop) break;
      const target = clamp(cur + (chance(0.35) ? 0 : R(-3, 3)), lo, hi);
      while (cur !== target && xx < stop) { cur += Math.sign(target - cur); f[xx++] = cur; if (chance(0.5) && xx < stop) f[xx++] = cur; }
    }
    while (xx < b) f[xx++] = cur;
  };
  for (const r of rooms) {
    r.entryFloor = cur;
    const a = r.x0, b = r.x1;
    switch (r.type) {
      case 'arena': case 'cells': case 'destroy': for (let k = a; k < b; k++) f[k] = cur; break;
      case 'hole': {                                                    // cliff, a 14-wide hole, then flat land to an invisible wall
        walk(a, b - 46, 30, 38, false); for (let k = b - 46; k < b - 40; k++) f[k] = cur;
        r.holeX = b - 40; for (let k = b - 40; k < b - 26; k++) { f[k] = HM - 2; chasm[k] = 1; }
        r.farX = b - 26; for (let k = b - 26; k < b; k++) f[k] = cur;
        r.wallX = b - 3;
        break;
      }
      case 'landing': case 'drain': {
        const deep = r.type === 'landing' ? R(10, 12) : R(6, 8);
        for (let k = a; k < a + 7; k++) f[k] = cur;
        let d = cur + deep; for (let k = a + 7; k < b - 9; k++) { if (k > a + 9 && k < b - 12 && chance(0.15)) d = clamp(d + R(-2, 2), cur + 3, cur + deep + 1); f[k] = d; }
        for (let k = b - 9; k < b; k++) f[k] = cur;
        r.basin = [a + 7, b - 9];
        r.waterTop = r.type === 'landing' ? cur + 1 : cur - 8;
        break;
      }
      case 'updraft': {
        walk(a, b - 18, 30, 38, false); const base = cur;
        for (let k = b - 18; k < b - 13; k++) f[k] = base;
        cur = base - 14; for (let k = b - 13; k < b; k++) f[k] = cur;
        r.fanCols = [b - 17, b - 14]; r.fanFloor = base;
        break;
      }
      case 'ropes': {
        for (let k = a; k < b; k++) f[k] = cur;
        for (let k = a + 10; k < b - 10; k++) pit[k] = 1;
        r.pitSpan = [a + 10, b - 10];
        break;
      }
      case 'stairs': {
        let k = a; for (; k < a + 6; k++) f[k] = cur;
        const top = cur - 16; while (cur > top && k < b - 12) { f[k++] = cur; if (k < b - 12) f[k++] = cur; cur--; }
        while (k < b) f[k++] = cur;
        r.lightX = b - 7;
        break;
      }
      case 'elevator': {
        const D = 36, boardEnd = a + 12, landStart = b - 14;
        for (let k = a; k < boardEnd; k++) f[k] = cur;
        r.lineA = [boardEnd, cur]; r.lineB = [landStart, cur + D];
        for (let k = boardEnd; k < landStart; k++) { f[k] = cur + D + 8; chasm[k] = 2; }
        cur = cur + D; for (let k = landStart; k < b; k++) f[k] = cur;
        break;
      }
      case 'fan': {
        const xm = ((a + b) >> 1) - 1; walk(a, xm - 6, 30, 38, true); const fl = cur;
        for (let k = xm - 6; k < xm + 8; k++) f[k] = fl;
        walk(xm + 8, b, 30, 38, false);
        r.fanX = xm; r.fanFloor = fl;
        break;
      }
      default:
        if (r.theme === 'vent') {                                     // ducts: flat with a few small steps
          for (let k = a; k < b; k++) f[k] = cur;
          { const w = R(4, 7), x0 = R(a + 9, a + 14), d = chance(0.5) ? 1 : 2; for (let k = x0; k < x0 + w; k++) f[k] = cur - d; }
        } else walk(a, b, 30, 38, true);
    }
    if (r.type !== 'hole') { for (let k = b - 8; k < b; k++) if (!chasm[k] && r.type !== 'updraft') f[k] = cur; }
    r.doorFloor = cur; f[b] = f[b + 1] = cur;
  }
  for (let xx = 0; xx < rooms[0].x0; xx++) f[xx] = rooms[0].entryFloor;
  for (let xx = rooms[nRooms - 1].x1; xx < W; xx++) f[xx] = cur;

  /* ---- spike pits in ordinary rooms ---- */
  for (const r of rooms) {
    if (r.special || ['weights', 'arena', 'cells', 'drain', 'fan', 'destroy'].includes(r.type) || (r.type === 'weights' && n < 3)) continue;
    if (r.theme === 'vent') continue;
    if (!chance(Math.min(0.75, 0.22 + 0.08 * n))) continue;
    for (let tries = 0; tries < 20; tries++) {
      const pw = R(3, 4), px = R(r.x0 + 12, r.x1 - 14 - pw);
      let ok = true; for (let k = px - 3; k < px + pw + 3; k++) if (f[k] !== f[px] || pit[k]) { ok = false; break; }
      if (!ok) continue;
      for (let k = px; k < px + pw; k++) pit[k] = 1;
      r.pit = { x0: px, x1: px + pw }; break;
    }
  }

  /* ---- map height, ceilings, carve ---- */
  let maxF = 0; for (let xx = 0; xx < W; xx++) if (chasm[xx] !== 1) maxF = Math.max(maxF, f[xx] + (pit[xx] ? 3 : 0));
  let H = Math.max(46, maxF + 7);
  for (const r of rooms) if (r.type === 'hole') H = Math.max(H, r.doorFloor + 18);
  for (let xx = 0; xx < W; xx++) if (chasm[xx] === 1) f[xx] = H - 2;
  const T = new Uint8Array(W * H).fill(1);
  for (const r of rooms) {
    let fm = 99; for (let k = r.x0; k < r.x1; k++) if (!chasm[k]) fm = Math.min(fm, f[k]);
    r.fmin = fm;
    let cr = r.indoor ? clamp(fm - R(14, 17), 3, 60) : 1;
    if (r.type === 'drain') cr = clamp(fm - R(16, 18), 2, 60);
    if (r.type === 'arena') cr = clamp(fm - 22, 2, 60);
    if (r.type === 'ropes') cr = clamp(r.doorFloor - 15, 2, 60);
    if (r.type === 'updraft') cr = clamp(r.doorFloor - 10, 2, 60);
    if (r.theme === 'vent' && !r.special && r.type !== 'fan' && r.type !== 'drain') cr = -1;   // per-column ducts
    r.cr = cr;
    for (let k = r.x0; k < r.x1; k++) {
      let ck = cr;
      if (cr < 0) ck = f[k] - 7;
      if (r.type === 'stairs' && k >= r.x1 - 12) ck = 1;
      c[k] = ck;
    }
    if (r.type === 'elevator') {                                      // diagonal shaft
      const [ax, ay] = r.lineA, [bx, by] = r.lineB;
      for (let k = r.x0; k < r.x1; k++) {
        const u = clamp((k - ax) / (bx - ax), 0, 1), ly = ay + (by - ay) * u;
        c[k] = Math.max(2, Math.round(Math.min(ly, k < ax ? ay : ly) - 16));
      }
      r.cr = c[r.x0];
    }
    if (r.theme === 'vent' && cr < 0) {                              // crawl segments: 3-row ducts
      const nSeg = R(1, 2);
      for (let s = 0, tries = 0; s < nSeg && tries < 40; tries++) {
        const len = R(8, 14), sx = R(r.x0 + 10, r.x1 - 11 - len);
        if ((r.crawls || []).some(cw => !(sx + len + 4 < cw[0] || sx > cw[1] + 4))) continue;
        let flat = true; for (let k = sx - 1; k <= sx + len; k++) if (f[k] !== f[sx] || pit[k]) flat = false;
        if (!flat) continue;
        for (let k = sx; k < sx + len; k++) { c[k] = f[k] - 3; crawl[k] = 1; }
        (r.crawls = r.crawls || []).push([sx, sx + len]); s++;
      }
    }
    for (let k = r.x0; k < r.x1; k++) {
      const bottom = chasm[k] ? f[k] : f[k] + (pit[k] ? 3 : 0);
      for (let y = Math.max(0, c[k]); y < bottom && y < H; y++) T[y * W + k] = 0;
      if (pit[k] || chasm[k] === 2) T[(bottom - 1) * W + k] = 4;
    }
  }

  /* ---- reserve flat ground for trucks before platforms go in ---- */
  const reserved = new Uint8Array(W);
  for (const r of rooms) if (r.type === 'destroy') {
    r.truckRuns = []; const want = n >= 5 || (r.spec && r.spec.trucks > 1) ? 2 : 1;
    for (let tries = 0; tries < 60 && r.truckRuns.length < want; tries++) {
      const k = R(r.x0 + 10, r.x1 - 24); let ok = true;
      for (let q = k - 2; q < k + 17; q++) if (f[q] !== f[k] || pit[q] || reserved[q]) { ok = false; break; }
      if (!ok) continue;
      r.truckRuns.push(k); for (let q = k - 3; q < k + 18; q++) reserved[q] = 1;
    }
  }
  for (const r of rooms) if (r.type === 'hole') for (let k = r.x1; k < W; k++) { f[k] = r.doorFloor; c[k] = 1; for (let y = 1; y < r.doorFloor; y++) T[y * W + k] = 0; }
  /* ---- platforms ---- */
  const plats = [];
  const platOK = (r, lx, w, t) => {
    if (lx < r.x0 + 6 || lx + w > r.x1 - 7) return false;
    for (let k = lx - 1; k <= lx + w; k++) { if (pit[k] || chasm[k] || crawl[k] || reserved[k]) return false; if (f[k] - (t + 1) < 5) return false; if (t - 6 < c[k]) return false; }
    for (const P of plats) if (P.room === r.i && !(lx + w + 3 < P.x || lx > P.x + P.w + 3) && Math.abs(P.t - t) < 7) return false;
    return true;
  };
  for (const r of rooms) {
    if (['hole', 'elevator', 'ropes', 'stairs', 'landing', 'cells', 'updraft'].includes(r.type) || r.theme === 'vent' && r.cr < 0) continue;
    let want = R(1, 2) + (['timed', 'circuit', 'power', 'key', 'drain', 'destroy'].includes(r.type) ? 1 : 0) + (r.type === 'arena' ? 2 : 0);
    for (let k = 0, tries = 0; k < want && tries < 40; tries++) {
      const w = R(5, 9), lx = R(r.x0 + 8, r.x1 - 9 - w);
      if (r.type === 'fan' && lx + w >= r.fanX - 3) continue;
      let fmin = 99; for (let q = lx - 1; q <= lx + w; q++) fmin = Math.min(fmin, f[q]);
      const t = r.type === 'drain' ? Math.min(fmin - 6, r.waterTop - 2) : fmin - 6;
      if (!platOK(r, lx, w, t)) continue;
      if (r.type !== 'drain' && f[lx - 1] - t > JUMP_ROWS && f[lx + w] - t > JUMP_ROWS) continue;
      for (let q = lx; q < lx + w; q++) T[t * W + q] = 1;
      plats.push({ room: r.i, x: lx, w, t }); k++;
      if (chance(0.55)) {
        const w2 = R(4, 7), right = chance(0.5), lx2 = right ? lx + w - 2 : lx - w2 + 2, t2 = t - 6;
        if (lx2 >= r.x0 + 6 && lx2 + w2 <= r.x1 - 7) {
          let ok = true; for (let q = lx2 - 1; q <= lx2 + w2; q++) { if (t2 - 6 < c[q]) ok = false; if (q < lx || q >= lx + w) { if (pit[q] || chasm[q] || f[q] - (t2 + 1) < 5) ok = false; } }
          if (r.type === 'fan' && lx2 + w2 >= r.fanX - 3) ok = false;
          for (const P of plats) if (P.room === r.i && P.t === t2 && !(lx2 + w2 + 3 < P.x || lx2 > P.x + P.w + 3)) ok = false;
          if (ok) { for (let q = lx2; q < lx2 + w2; q++) T[t2 * W + q] = 1; plats.push({ room: r.i, x: lx2, w: w2, t: t2, tier: 2 }); }
        }
      }
    }
  }

  /* ---- doors ---- */
  const doors = [];
  for (const r of rooms) {
    const fl = r.doorFloor, rows = r.type === 'arena' ? 10 : DOOR_ROWS, ty0 = fl - rows;
    for (let k = 0; k < 2; k++) for (let y = ty0; y < fl; y++) T[y * W + r.x1 + k] = 3;
    if (r.type === 'arena') for (let k = 0; k < 2; k++) for (let y = ty0 - 1; y >= ty0 - 3; y--) T[y * W + r.x1 + k] = 1;
    let lock = r.type;
    if (['hole', 'landing', 'ropes', 'stairs', 'updraft', 'cells'].includes(r.type)) lock = r.type === 'cells' ? 'kill' : 'none';
    if (r.type === 'arena') lock = 'bigkey';
    r.door = { room: r.i, tx: r.x1, ty0, rows, floor: fl, lock, unlocked: false, final: r.i === nRooms - 1, anim: 0, k: 0, giant: r.type === 'arena', noBack: !!(rooms[r.i + 1] && rooms[r.i + 1].type === 'hole') };
    if (r.type === 'hole') { r.door.hidden = true; for (let k = 0; k < 2; k++) for (let y = 1; y < fl; y++) T[y * W + r.x1 + k] = 0; continue; }
    doors.push(r.door);
  }
  { const fl = rooms[0].entryFloor; for (let k = 0; k < 2; k++) for (let y = fl - DOOR_ROWS; y < fl; y++) T[y * W + k] = 3; }

  /* ---- barricades, fan walls ---- */
  for (const r of rooms) if (r.type === 'blast') {
    r.bricks = [];
    for (let k = r.x1 - 3; k < r.x1; k++) for (let y = r.doorFloor - DOOR_ROWS; y < r.doorFloor; y++) { T[y * W + k] = 2; r.bricks.push([k, y]); }
    for (let y = r.doorFloor - DOOR_ROWS - 3; y < r.doorFloor - DOOR_ROWS; y++) for (let k = r.x1 - 3; k < r.x1; k++) if (y >= c[k]) { T[y * W + k] = 2; r.bricks.push([k, y]); }
  }
  const fans = [];
  for (const r of rooms) if (r.type === 'fan') {
    const xm = r.fanX, fl = r.fanFloor, tiles = [];
    for (let k = xm; k < xm + 2; k++) for (let y = c[k]; y < fl; y++) T[y * W + k] = 1;
    for (let k = xm; k < xm + 2; k++) for (let y = fl - 5; y < fl; y++) { T[y * W + k] = 6; tiles.push([k, y]); }
    fans.push({ room: r.i, kind: 'blade', x: (xm + 1) * TS, y: (fl - 2.5) * TS, r: 20, on: true, tiles, dir: -1 });
  }
  for (const r of rooms) if (r.type === 'updraft') {
    const [fa, fb] = r.fanCols;
    fans.push({ room: r.i, kind: 'lift', x: (fa + fb + 1) / 2 * TS, y: r.fanFloor * TS, x0: fa * TS, x1: (fb + 1) * TS, top: (r.doorFloor - 7) * TS, on: false, r: 16 });
  }

  /* ---- waters ---- */
  const waters = [];
  for (const r of rooms) if (r.waterTop !== undefined) {
    let deepest = 0; for (let k = r.x0; k < r.x1; k++) deepest = Math.max(deepest, f[k]);
    waters.push({ room: r.i, x0: r.x0 * TS, x1: r.x1 * TS, top: r.waterTop * TS, target: r.waterTop * TS, bottom: deepest * TS, tx0: r.x0, tx1: r.x1 - 1, topRow: r.waterTop });
  }

  const out = {
    w: W, h: H, tiles: T, f, c, seed, n, rooms, doors, plats, theme: levelTheme, story: !!plan,
    crates: [], barrels: [], cells: [], sockets: [], plates: [], switches: [], targets: [], enemies: [], pickups: [], lamps: [], dispensers: [],
    fans, waters, valves: [], cages: [], notes: [], turrets: [], trucks: [], ropes: [], movers: [], boss: null, light: null, hole: null, decor: [], walls: [], glove: null,
  };

  /* ---- reachability per room ---- */
  for (const r of rooms) {
    const sx = r.x0 + 2, sy = r.entryFloor;
    const fanT = fans.filter(q => q.room === r.i && q.tiles).flatMap(q => q.tiles);
    for (const q of fanT) T[q[1] * W + q[0]] = 0;
    const wl = waters.filter(w => w.room === r.i).map(w => ({ x0: w.tx0, x1: w.tx1, top: w.topRow }));
    const starts = [[sx, sy]];
    if (r.type === 'landing') { for (let k = r.basin[0]; k < r.basin[1]; k++) starts.push([k, f[k]]); }
    const seen = reachMap(T, W, H, starts, r.x0, r.x1 - 1, wl);
    for (const q of fanT) T[q[1] * W + q[0]] = 6;
    r.cells = []; for (let y = 0; y < H; y++) for (let xx = r.x0; xx < r.x1; xx++) if (seen[y * W + xx]) r.cells.push([xx, y]);
    const dry = q => !wl.some(w => q[0] >= w.x0 && q[0] <= w.x1 && q[1] - 1 >= w.top);
    r.tall = r.cells.filter(q => standableT(T, W, H, q[0], q[1]));
    r.ground = r.tall.filter(q => q[1] === f[q[0]] && !pit[q[0]] && dry(q));
    r.high = r.tall.filter(q => q[1] < f[q[0]] - 2 && dry(q));
    r.dryTall = r.tall.filter(dry);
    r.doorReach = r.special || r.cells.some(q => q[0] >= r.x1 - (r.bricks ? 5 : 2));
  }
  if (rooms[0].type === 'landing') { const r = rooms[0], mid = (r.basin[0] + r.basin[1]) >> 1; out.start = { x: (mid + 0.5) * TS, y: (c[mid] + 7) * TS, fall: true }; }
  else out.start = { x: (rooms[0].x0 + 3.5) * TS, y: rooms[0].entryFloor * TS };

  const px = q => ({ x: (q[0] + 0.5) * TS, y: q[1] * TS });
  const used = [];
  const free = (q, d) => !used.some(u => Math.abs(u[0] - q[0]) < d && Math.abs(u[1] - q[1]) < 4);
  const take = (list, filt, d) => { const c2 = list.filter(q => free(q, d || 3) && (!filt || filt(q))); if (!c2.length) return null; const q = pk(c2); used.push(q); return q; };
  const farFrom = (list, ax) => list.slice().sort((a, b) => Math.abs(b[0] - ax) - Math.abs(a[0] - ax));
  const toKill = r => { (out.fallbacks = out.fallbacks || []).push(r.type + (r.doorReach ? '' : ':nodoor')); r.type = 'kill'; r.door.lock = 'kill'; };
  const flatRun = (r, len, filt, head) => { const res = []; for (let k = r.x0 + 6; k < r.x1 - 6 - len; k++) { let ok = true; for (let q = k; q < k + len; q++) if (f[q] !== f[k] || pit[q] || chasm[q] || crawl[q] || (filt && !filt(q)) || (head && !clearRows(T, W, q, f[q] - head, f[q] - 1))) { ok = false; break; } if (ok && r.ground.some(g => g[0] === k)) res.push(k); } return res; };

  /* ---- per-room contents ---- */
  for (const r of rooms) {
    if (!r.doorReach) toKill(r);
    const sp = r.spec || {}, fac = sp.faction || (plan && plan.faction) || null;
    const mid = q => q[0] > r.x0 + 6 && q[0] < r.x1 - 6;
    const awayDoor = q => q[0] < r.x1 - 8 && q[0] > r.x0 + 5;
    used.push([r.x0 + 2, r.entryFloor]);
    switch (r.type) {
      case 'weights': {
        const flat3 = r.ground.filter(q => awayDoor(q) && q[0] > r.x0 + 9 && f[q[0] - 1] === f[q[0]] && f[q[0] + 1] === f[q[0]] && !pit[q[0] - 1] && !pit[q[0] + 1]);
        const a = take(flat3, null, 4); const b = a && take(flat3, q => Math.abs(q[0] - a[0]) >= 10, 4);
        if (!a || !b) { toKill(r); break; }
        for (const q of [a, b]) out.plates.push({ room: r.i, x0: (q[0] - 1) * TS, x1: (q[0] + 2) * TS, y: q[1] * TS });
        for (let k = 0; k < 3; k++) { const q = take(r.ground, mid, 3); if (q) out.crates.push(Object.assign(px(q), { y: q[1] * TS - 7 })); }
        out.dispensers.push({ room: r.i, kind: 'crate', need: 2, x: ((r.x0 + r.x1) >> 1) * TS, y: (c[(r.x0 + r.x1) >> 1] + 1) * TS + 8 });
        break;
      }
      case 'circuit': {
        const nS = n < 3 ? 3 : n < 6 ? 4 : 5, list = [];
        for (let k = 0; k < nS; k++) { const q = take(r.dryTall, q => awayDoor(q) && q[0] > r.x0 + 7 && !pit[q[0]], 6); if (q) list.push(q); }
        list.sort((a, b) => a[0] - b[0]);
        if (list.length < 3) { toKill(r); break; }
        const N = list.length, masks = [];
        for (let k = 0; k < N; k++) { let m = 1 << k; const o = (k + 1 + Math.floor(rng() * (N - 1))) % N; m |= 1 << o; if (N > 3 && chance(0.35)) m |= 1 << ((o + 1 + Math.floor(rng() * (N - 1))) % N); masks.push(m); }
        const all = (1 << N) - 1; let state = all;
        for (let tries = 0; tries < 20 && state === all; tries++) { state = all; const presses = R(1, N); for (let k = 0; k < presses; k++) state ^= masks[Math.floor(rng() * N)]; }
        if (state === all) state = all ^ masks[0];
        r.circuit = { N, masks, state, all };
        list.forEach((q, k) => out.switches.push(Object.assign(px(q), { room: r.i, idx: k, mask: masks[k] })));
        break;
      }
      case 'timed': {
        const nT = n < 3 ? 3 : 4, tg = [];
        for (let tries = 0; tries < 400 && tg.length < nT; tries++) {
          const tx = R(r.x0 + 4, r.x1 - 5), ty = R(Math.max(1, c[tx] + 1), f[tx] - 3);
          if (T[ty * W + tx] !== 0 || T[(ty + 1) * W + tx] !== 0 || T[(ty - 1) * W + tx] !== 0) continue;
          if (tg.some(t => Math.abs(t[0] - tx) < 7)) continue;
          if (ty > f[tx] - 5 && chance(0.7)) continue;
          const X = (tx + 0.5) * TS, Y = (ty + 0.5) * TS;
          let vis = 0; for (const q of r.tall) { if (Math.abs(q[0] - tx) > 40) continue; if (rayClearT(T, W, (q[0] + 0.5) * TS, q[1] * TS - 24, X, Y)) { vis++; if (vis > 2) break; } }
          if (vis > 2) tg.push([tx, ty]);
        }
        tg.sort((a, b) => a[0] - b[0]);
        if (tg.length < 2) { toKill(r); break; }
        for (const q of tg) out.targets.push({ room: r.i, x: (q[0] + 0.5) * TS, y: (q[1] + 0.5) * TS, hit: false });
        r.timed = { window: 3.2 + tg.length * 0.9, t: -1, count: tg.length };
        break;
      }
      case 'power': {
        out.sockets.push({ room: r.i, x: r.x1 * TS - 4, y: (r.doorFloor - 2) * TS, filled: false });
        const cand = r.high.length ? farFrom(r.high, r.x1).slice(0, 8) : farFrom(r.ground.filter(mid), r.x1).slice(0, 8);
        const q = take(cand.length ? cand : r.ground, null, 2) || [r.x0 + 6, r.entryFloor];
        out.cells.push({ room: r.i, x: (q[0] + 0.5) * TS, y: q[1] * TS - 6 });
        break;
      }
      case 'key': {
        const hi = farFrom(r.high, r.x0).slice(0, 6);
        if (hi.length && chance(0.5)) { const q = take(hi, null, 2); out.pickups.push(Object.assign(px(q), { kind: 'key', room: r.i })); r.keyOnLedge = true; }
        else r.officer = true;
        break;
      }
      case 'blast': {
        for (let k = 0; k < 2; k++) { const q = take(r.ground, q => mid(q) && q[0] < r.x1 - 10, 4); if (q) out.barrels.push(Object.assign(px(q), { y: q[1] * TS - 8 })); }
        out.dispensers.push({ room: r.i, kind: 'barrel', need: 1, x: (r.x1 - 16) * TS, y: (c[r.x1 - 16] + 1) * TS + 8 });
        break;
      }
      case 'drain': {
        const w = waters.find(q => q.room === r.i);
        const deepC = r.ground.length ? null : null;
        const sub = r.cells.filter(q => q[1] - 1 >= r.waterTop && standableT(T, W, H, q[0], q[1]) && q[0] > r.x0 + 9 && q[0] < r.x1 - 10);
        const dryC = r.tall.filter(q => q[1] <= r.waterTop - 1 && q[0] < r.x1 - 9 && q[0] > r.x0 + 2);
        const v1 = take(farFrom(sub, r.x0).slice(0, 10), null, 5), v2 = take(dryC.length ? dryC : r.tall, q => !v1 || Math.abs(q[0] - v1[0]) > 6, 5);
        if (!v1 || !v2) { toKill(r); if (w) { w.top = w.target = w.bottom; } break; }
        for (const q of [v1, v2]) out.valves.push(Object.assign(px(q), { room: r.i, turned: false }));
        w.drainTo = w.bottom + 8;
        for (let k = 0; k < 2; k++) { const q = take(r.ground, mid, 4); if (q) out.crates.push(Object.assign(px(q), { y: q[1] * TS - 7 })); }
        break;
      }
      case 'landing': {
        for (let k = 0; k < 2; k++) { const q = take(r.ground, mid, 4); if (q) out.crates.push(Object.assign(px(q), { y: q[1] * TS - 7 })); }
        out.lamps.push({ x: out.start.x, y: 0, kind: 'shaft', room: r.i });
        break;
      }
      case 'fan': {
        const left = r.tall.filter(q => q[0] < r.fanX - 2);
        for (let k = 0; k < 2; k++) { const q = take(left.filter(q => q[1] === f[q[0]]), null, 3); if (q) out.crates.push(Object.assign(px(q), { y: q[1] * TS - 7 })); }
        const hid = farFrom(left.filter(q => q[1] < f[q[0]] - 2 || crawl[q[0]]), r.fanX);
        const bq = take(hid.length ? hid.slice(0, 6) : farFrom(left, r.fanX).slice(0, 6), null, 3);
        if (bq) out.switches.push(Object.assign(px(bq), { room: r.i, idx: 0, mask: 0, breaker: true }));
        out.dispensers.push({ room: r.i, kind: 'crate', need: 1, x: (r.fanX - 12) * TS, y: (c[r.fanX - 12] + 1) * TS + 8 });
        break;
      }
      case 'updraft': {
        const fan = fans.find(q => q.room === r.i);
        out.sockets.push({ room: r.i, x: (r.fanCols[0] - 1) * TS, y: (r.fanFloor - 1) * TS, filled: false, fan: true });
        const cand = farFrom(r.tall.filter(q => q[0] < r.fanCols[0] - 4), r.fanCols[0]).slice(0, 10);
        const q = take(cand, null, 2) || [r.x0 + 6, r.entryFloor];
        out.cells.push({ room: r.i, x: (q[0] + 0.5) * TS, y: q[1] * TS - 6 });
        break;
      }
      case 'destroy': {
        for (const s of r.truckRuns || []) {
          if (!clearRows(T, W, s + 7, f[s] - 12, f[s] - 1)) continue;
          out.trucks.push({ room: r.i, x0: (s + 1) * TS, y: f[s] * TS, w: 96, h: 38, face: chance(0.5) ? 1 : -1 });
          for (let q = s - 2; q < s + 15; q++) used.push([q, f[s]]);
          out.turrets.push({ room: r.i, x: (s + 7) * TS, y: f[s] * TS - 38, mount: 'truck' });
        }
        const nTu = 1 + (n >= 4 ? 1 : 0) + (sp.turrets || 0);
        for (let k = 0; k < nTu; k++) { const q = take(r.high.length && chance(0.5) ? r.high : r.ground, q => mid(q) && q[0] > r.x0 + 14, 5); if (q) out.turrets.push({ room: r.i, x: (q[0] + 0.5) * TS, y: q[1] * TS, mount: 'floor' }); }
        if (!out.turrets.some(t => t.room === r.i)) toKill(r);
        break;
      }
      case 'arena': {
        out.boss = { room: r.i, x: (r.x1 - 18) * TS, y: r.doorFloor * TS };
        out.sockets.push({ room: r.i, x: r.x1 * TS - 6, y: (r.doorFloor - 2) * TS, filled: false, big: true });
        break;
      }
      case 'hole':
        out.hole = { room: r.i, x: r.holeX * TS, y: (r.doorFloor + 7) * TS };
        out.walls.push({ x0: r.wallX * TS, y0: -400, x1: (r.wallX + 1) * TS, y1: r.doorFloor * TS });
        out.glove = { x: (r.wallX - 1) * TS, y: r.doorFloor * TS, farX: r.farX * TS };
        break;
      case 'stairs': out.light = { room: r.i, x: r.lightX * TS, y: (f[r.x1 - 3]) * TS }; break;
      case 'elevator': {
        const [ax, ay] = r.lineA, [bx, by] = r.lineB, PW = 6;
        out.movers.push({ room: r.i, x0: ax * TS, y0: ay * TS, x1: (bx - PW) * TS, y1: by * TS, w: PW * TS, t: 0, state: 'idle', x: ax * TS, y: ay * TS, dx: 0, dy: 0, spawnT: 0, waves: 0 });
        // sniper ledges along the shaft wall above the ride
        for (let k = 0; k < 3 + Math.min(3, n >> 1); k++) {
          const u = 0.2 + k * 0.16; const lx = Math.round(ax + (bx - ax) * u), ly = Math.round(ay + (by - ay) * u) - 9;
          if (u > 0.95) break;
          for (let q = lx; q < lx + 4; q++) T[ly * W + q] = 1;
          out.enemies.push({ x: (lx + 2) * TS, y: ly * TS, type: k % 2 ? 'gunner' : 'rifleman', room: r.i, genome: randomGenome(rng), faction: fac, perch: true });
        }
        break;
      }
      case 'ropes': {
        const [p0, p1] = r.pitSpan, top = c[p0 + 2], a0 = p0 + 4, a1 = p1 - 4, k = Math.max(3, Math.ceil((a1 - a0) / 10) + 1), step = (a1 - a0) / (k - 1);
        for (let j = 0; j < k; j++) { const xx = Math.round(a0 + step * j); out.ropes.push({ room: r.i, x: (xx + 0.5) * TS, y: top * TS, n: 10, seg: 6, phase: rng() * TAU }); }
        break;
      }
      case 'cells': {
        const spots = flatRun(r, 5, null, 7).filter(s => s > r.x0 + 12 && s < r.x1 - 14);
        let made = 0;
        for (let k = 0; k < 5 && made < (sp.cages || 3); k++) { if (!spots.length) break; const s = pk(spots); if (used.some(u => Math.abs(u[0] - s) < 8)) continue; used.push([s + 2, f[s]]); out.cages.push({ room: r.i, x: (s + 2.5) * TS, y: f[s] * TS, genome: captiveGenome(rng), cell: true }); made++; }
        break;
      }
    }
    // optional captives (cages) in ordinary rooms
    const cageN = r.type === 'cells' ? 0 : (sp.cages || 0);
    for (let k = 0; k < cageN; k++) { const q = take(r.ground, q => mid(q) && q[0] > r.x0 + 10 && f[q[0] - 1] === f[q[0]] && f[q[0] + 1] === f[q[0]] && !crawl[q[0]], 6); if (q) out.cages.push({ room: r.i, x: (q[0] + 0.5) * TS, y: q[1] * TS, genome: captiveGenome(rng) }); }
    // lore notes
    for (const id of sp.notes || []) { const q = take(r.dryTall.filter(mid).length ? r.dryTall.filter(mid) : r.cells, null, 4); if (q) out.notes.push(Object.assign(px(q), { room: r.i, id })); }

    // loose physics props
    if (!['weights', 'ropes', 'elevator', 'hole', 'stairs'].includes(r.type) && chance(0.55)) { const q = take(r.ground, mid, 3); if (q) out.crates.push(Object.assign(px(q), { y: q[1] * TS - 7 })); }
    if (!['blast', 'ropes', 'elevator', 'stairs', 'landing'].includes(r.type) && chance(0.4 + 0.04 * n)) { const q = take(r.ground, mid, 3); if (q) out.barrels.push(Object.assign(px(q), { y: q[1] * TS - 8 })); }

    // enemies
    let count;
    if (sp.count !== undefined) count = Array.isArray(sp.count) ? R(sp.count[0], sp.count[1]) : sp.count;
    else count = r.type === 'kill' ? 2 + Math.floor(n * 0.6) + R(0, 1) : R(1, 2) + Math.floor(n * 0.3);
    if (!sp.count && r.i === 0 && !plan) count = n === 1 ? 2 : Math.max(2, count - 1);
    if (['ropes', 'stairs', 'hole', 'landing', 'elevator', 'arena'].includes(r.type) && sp.count === undefined) count = r.type === 'hole' ? 2 : 0;
    count = Math.min(count, 9);
    let ePool = sp.pool || ['grunt', 'grunt', 'rifleman', 'rifleman'];
    if (!sp.pool) {
      if (n >= 2) ePool.push('gunner', 'runner', 'crawler', 'swarm'); if (n >= 3) ePool.push('shotgunner', 'gunner', 'runner', 'spitter', 'crawler'); if (n >= 4) ePool.push('shotgunner', 'rifleman', 'stalker');
      if (n >= 6 && chance(0.4)) ePool.push('brute');
    }
    let heavy = 0;
    const eCells = r.dryTall.filter(q => !crawl[q[0]] && !pit[q[0]] && !(r.type === 'fan' && q[0] <= r.fanX + 2 && q[0] >= r.fanX - 4));
    for (let k = 0; k < count; k++) {
      const q = take(eCells, q => q[0] > r.x0 + (r.i === 0 ? 24 : 14) && q[0] < r.x1 - 3, 3); if (!q) break;
      let type = pk(ePool); if (n >= 4 && !heavy && !sp.pool && chance(0.25)) { type = 'heavy'; heavy++; }
      if ((type === 'brute' || type === 'stalker') && ![-1, 0, 1].every(o => clearRows(T, W, q[0] + o, q[1] - 7, q[1] - 1))) type = 'crawler';
      if (type === 'brute') { if (heavy) type = 'crawler'; heavy++; }
      const e = Object.assign(px(q), { type, room: r.i, genome: randomGenome(rng), faction: fac }); out.enemies.push(e); r.enemies.push(e);
      if (type === 'swarm') for (let j = 0, nj = R(2, 4); j < nj; j++) { const e2 = Object.assign(px(q), { type, room: r.i, genome: e.genome }); e2.x += (j + 1) * (chance(0.5) ? 5 : -5); if (!boxHitsSolidT(T, W, e2.x, e2.y)) { out.enemies.push(e2); r.enemies.push(e2); } }
    }
    if (r.officer) {
      const q = take(eCells, q => q[0] > r.x0 + 16, 3) || r.ground[r.ground.length - 1] || [r.x1 - 6, r.doorFloor];
      const e = Object.assign(px(q), { type: 'officer', room: r.i, genome: randomGenome(rng), carry: 'key', faction: fac }); out.enemies.push(e); r.enemies.push(e);
    }

    // pickups
    const loot = [['ammo', 0.55], ['med', 0.4], ['nade', 0.25]];
    for (const [kind, p] of loot) if (r.i > 0 || kind === 'ammo') if (chance(p)) { const pool = r.high.length && chance(0.6) ? r.high : r.ground; const q = take(pool, mid, 3); if (q) out.pickups.push(Object.assign(px(q), { kind, room: r.i })); }

    // sterile lab furniture (visual only)
    if (r.theme === 'lab' && r.indoor) {
      const kinds = ['tank', 'tank', 'desk', 'cabinet', 'desk'];
      for (let k = 0, n2 = R(2, 4); k < n2; k++) { const q = take(r.ground, q => mid(q) && f[q[0] - 1] === f[q[0]] && f[q[0] + 1] === f[q[0]] && clearRows(T, W, q[0], q[1] - 6, q[1] - 1), 4); if (q) out.decor.push({ room: r.i, x: (q[0] + 0.5) * TS, y: q[1] * TS, kind: pk(kinds), seed: R(0, 999) }); }
      for (let k = 0, n2 = R(1, 2); k < n2; k++) { const xx = R(r.x0 + 6, r.x1 - 8); if (c[xx] < f[xx] - 9) out.decor.push({ room: r.i, x: (xx + 0.5) * TS, y: (f[xx] - 5) * TS, kind: 'poster', seed: R(0, 999) }); }
    }
    // lights
    if (r.type === 'elevator') { for (let k = 0; k < 5; k++) { const [ax, ay] = r.lineA, [bx, by] = r.lineB, u = (k + 0.5) / 5, lx = Math.round(ax + (bx - ax) * u); out.lamps.push({ x: (lx + 0.5) * TS, y: c[lx] * TS, kind: 'ceil', room: r.i }); } }
    else if (r.indoor) { for (let lx = r.x0 + R(5, 9); lx < r.x1 - 4; lx += R(12, 17)) if (c[lx] > 0 && T[c[lx] * W + lx] === 0) out.lamps.push({ x: (lx + 0.5) * TS, y: c[lx] * TS, kind: r.theme === 'vent' ? 'grill' : r.theme === 'lab' ? 'strip' : 'ceil', room: r.i }); }
    else if (r.type !== 'hole' && r.type !== 'landing') { const nL = R(1, 2); for (let k = 0; k < nL; k++) { const q = take(r.ground, mid, 6); if (q) out.lamps.push({ x: (q[0] + 0.5) * TS, y: q[1] * TS, kind: 'post', room: r.i }); } }
  }
  { const lr = rooms[nRooms - 1], mx = lr.x1 - 4; if (!chasm[mx] && lr.type !== 'hole') out.pickups.push({ kind: 'med', x: (mx + 0.5) * TS, y: f[mx] * TS, room: nRooms - 1 }); }
  out.crawl = crawl; out.pit = pit; out.chasm = chasm;
  return out;
}

/* line of sight on a raw tile array (used during generation) */
function rayClearT(T, W, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy), n = Math.ceil(d / 3);
  for (let i = 1; i < n; i++) { const tx = Math.floor((x0 + dx * i / n) / TS), ty = Math.floor((y0 + dy * i / n) / TS); if (isSolidT(T[ty * W + tx])) return false; }
  return true;
}

function boxHitsSolidT(T, W, x, y) { for (const dx of [-3, 3]) for (let yy = y - 10; yy < y; yy += 4) { const tx = Math.floor((x + dx) / TS), ty = Math.floor(yy / TS); if (isSolidT(T[ty * W + tx])) return true; } return false; }
