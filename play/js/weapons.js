'use strict';
/* ==========================================================================
   PELTBREAKER — weapons.js
   Weapon table + the player's 3-slot inventory. Offsets are world px in the
   gun's local frame (x forward along the barrel, y down), measured from the
   pivot the character holds it by.

     mag/reserve   magazine size / reserve you get with a fresh gun
     delay         seconds between shots   auto: hold to fire
     pellets       >1 = shotgun            pierce: bodies a bullet passes through
     shellReload   reload one round at a time (shotgun / magnum)
     hold          how far in front of the chest the gun is held
     grip/support  where the near / far hand sit
   ========================================================================== */
const WEAPONS = {
  pistol:  { name: 'Pistol',  mag: 12, reserve: 36, maxRes: 72,  auto: false, delay: 0.14, dmg: 21, pellets: 1, spread: 0.018, reload: 0.95, recoil: 1.8, shake: 1.0, range: 380, hold: 6,   muzzle: [6, -2.4],  grip: [0.4, 1.5], support: [1.4, 1.8], eject: [2, -2], enemyDelay: 0.42, snd: 'pistol' },
  smg:     { name: 'SMG',     mag: 30, reserve: 60, maxRes: 150, auto: true,  delay: 0.065, dmg: 11, pellets: 1, spread: 0.055, reload: 1.25, recoil: 1.4, shake: 0.8, range: 360, hold: 3.5, muzzle: [10, -1.4], grip: [0, 1.5],   support: [3.4, 1.8], eject: [3, -2], enemyDelay: 0.1, snd: 'smg' },
  rifle:   { name: 'Rifle',   mag: 24, reserve: 48, maxRes: 120, auto: true,  delay: 0.105, dmg: 18, pellets: 1, spread: 0.022, reload: 1.5, recoil: 2.2, shake: 1.2, range: 430, hold: 3,   muzzle: [17.5, -1.2], grip: [0, 1.5], support: [9.5, 0.6], eject: [4, -2], enemyDelay: 0.14, snd: 'rifle' },
  shotgun: { name: 'Shotgun', mag: 6,  reserve: 12, maxRes: 30,  auto: false, delay: 0.62, dmg: 10, pellets: 8, spread: 0.14, reload: 0.42, shellReload: true, recoil: 4, shake: 3, range: 300, hold: 3, muzzle: [18.5, -1.8], grip: [0, 1.5], support: [9, 0.4], eject: [4, -1], enemyDelay: 0.9, snd: 'shotgun' },
  magnum:  { name: 'Magnum',  mag: 6,  reserve: 12, maxRes: 30,  auto: false, delay: 0.38, dmg: 58, pellets: 1, spread: 0.008, reload: 0.5, shellReload: true, pierce: 2, recoil: 3.5, shake: 2.4, range: 460, hold: 6.5, muzzle: [9.5, -2.2], grip: [-0.5, 1.6], support: [0.5, 1.9], eject: null, enemyDelay: 0.7, snd: 'magnum' },
  minigun: { name: 'Minigun', mag: 150, reserve: 150, maxRes: 300, auto: true, delay: 0.045, dmg: 9, pellets: 1, spread: 0.07, reload: 2.4, recoil: 1.2, shake: 1.4, range: 400, hold: 2, muzzle: [16.5, -0.2], grip: [0, 2], support: [7, -1], eject: [2, -2], enemyDelay: 0.06, snd: 'smg' },
};
const WEAPON_IDS = Object.keys(WEAPONS);
for (const k of WEAPON_IDS) WEAPONS[k].id = k;

/* the player's inventory: 3 slots of { id, mag, res } */
function newInventory() { return { slots: [{ id: 'pistol', mag: 12, res: 36 }, null, null], cur: 0, last: 0 }; }
function curWep(pl) { return pl.inv ? pl.inv.slots[pl.inv.cur] : pl.wep; }
function selectSlot(pl, i) {
  const inv = pl.inv; if (!inv || i === inv.cur || !inv.slots[i]) return;
  inv.last = inv.cur; inv.cur = i; pl.reloadT = 0; pl.fireCd = Math.max(pl.fireCd, 0.22); pl.wep = inv.slots[i]; sfx.click();
}
function cycleSlot(pl, d) { const inv = pl.inv; for (let k = 1; k <= 3; k++) { const i = (inv.cur + d * k + 9) % 3; if (inv.slots[i]) { selectSlot(pl, i); return; } } }
/* take a dropped gun (or its ammo). returns true if the prop was used up */
function absorbGun(pl, prop, swap) {
  const inv = pl.inv, W = WEAPONS[prop.wid];
  const have = inv.slots.findIndex(s => s && s.id === prop.wid);
  if (have >= 0 && !swap) {
    const s = inv.slots[have], room = W.maxRes - s.res; if (room <= 0) return false;
    const got = Math.min(room, prop.ammo); s.res += got; prop.ammo -= got; sfx.pickup(); popText('+' + got + ' ' + W.name.toUpperCase() + ' AMMO', pl);
    return prop.ammo <= 0;
  }
  const free = inv.slots.indexOf(null);
  if (free >= 0 && !swap) { inv.slots[free] = { id: prop.wid, mag: Math.min(W.mag, prop.ammo), res: Math.max(0, prop.ammo - W.mag) }; sfx.pickup(); popText(W.name.toUpperCase(), pl); selectSlot(pl, free); return true; }
  if (swap) {
    const old = inv.slots[inv.cur];
    inv.slots[inv.cur] = { id: prop.wid, mag: Math.min(W.mag, prop.ammo), res: Math.max(0, prop.ammo - W.mag) }; pl.wep = inv.slots[inv.cur]; pl.reloadT = 0;
    if (old) { const p2 = makeGunProp(pl.piv.x, pl.piv.y, pl.aim, -pl.face * 40, -60, old.id, old.mag + old.res); G.boxes.push(p2); }
    sfx.pickup(); popText(W.name.toUpperCase(), pl); return true;
  }
  return false;
}
function popText(t, pl) { G.fx.push({ t: 'text', x: pl.cx, y: pl.cy - 44, vy: -14, life: 1.2, max: 1.2, s: t }); }
