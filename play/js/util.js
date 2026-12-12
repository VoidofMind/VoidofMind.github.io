'use strict';
/* ==========================================================================
   PELTBREAKER — util.js
   Global constants, tunables (CFG) and tiny helpers.
   ========================================================================== */
const VW = 384, VH = 216, TS = 8;          // logical resolution + tile size (px)

const CFG = {
  title: 'PELTBREAKER',                    // working title — rename freely
  gravity: 900, substeps: 3, iterations: 6,
  player: { hp: 100, speed: 88, jump: 320, grenades: 2 },
  maxFx: 1500, maxCorpses: 30,
  blood: ['#8a0f1a', '#a8131f', '#6b0a12', '#c4202c', '#7a0c16'],
};

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (arr, r) => arr[Math.floor((r ? r() : Math.random()) * arr.length)];
const approach = (v, t, d) => v < t ? Math.min(v + d, t) : Math.max(v - d, t);
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hex2rgb(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
function rgb2hex(r, g, b) { const f = v => ('0' + clamp(Math.round(v), 0, 255).toString(16)).slice(-2); return '#' + f(r) + f(g) + f(b); }
function shade(h, k) { const c = hex2rgb(h); return rgb2hex(c[0] * k, c[1] * k, c[2] * k); }
function mixc(a, b, t) { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)); }
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function hash2(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; }
