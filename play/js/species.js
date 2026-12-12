'use strict';
/* ==========================================================================
   PELTBREAKER — species.js
   "Genomes": every character is a few colours + shape choices. The sprite
   builder (sprites.js) turns a genome into pixel art. PRESETS are the 18
   looks from the reference sheet; randomGenome() mixes new ones.

   Genome fields
     fur fur2 belly paw      body colours (fur2 = darker accent, belly = chest/muzzle)
     pants pantsStyle trim   'cargo' | 'shorts' | 'joggers' + accent stripe colour
     ear earCol earIn        'wolf' | 'fox' | 'fennec' | 'bat' | 'horn' | 'round'
     tail tailCol tailTip    'fluffy' | 'bushy' | 'long' | 'dragon' | 'striped'
     pattern patCol          'none' | 'stripes' | 'spots' | 'glow' | 'socks'
     snout                   'canine' | 'dragon' | 'short'
     eye hair wings wingCol blush
   ========================================================================== */
function GN(o) {
  return Object.assign({
    pantsStyle: 'cargo', ear: 'wolf', earCol: null, earIn: '#2a2a33', tail: 'fluffy', tailCol: null, tailTip: null,
    pattern: 'none', patCol: '#000000', snout: 'canine', eye: '#e8e6a0', trim: null, hair: null, wings: false,
    wingCol: '#4c3d78', blush: false, paw: null, belly: '#dddddd',
  }, o);
}

const PRESETS = [
  GN({ name: 'Ash Wolf', fur: '#4b4f5a', fur2: '#2d3038', belly: '#e6e7ee', paw: '#eceef4', pants: '#1d1e23', earIn: '#1c1e25', tailTip: '#eef0f6', eye: '#dfe48a' }),
  GN({ name: 'Rust Fox', fur: '#8e3a2f', fur2: '#5e231d', belly: '#e1b98a', paw: '#dcb184', pants: '#1a1a1e', earIn: '#3a1a16', ear: 'fox', tail: 'bushy', tailTip: '#e8c79a', eye: '#ffb347' }),
  GN({ name: 'Void Wolf', fur: '#2a2238', fur2: '#16111f', belly: '#3a2f50', paw: '#8f4df0', pants: '#16131d', pantsStyle: 'shorts', trim: '#9a4dff', earCol: '#8b45f0', earIn: '#c9a0ff', tailCol: '#8b45f0', tailTip: '#c9a0ff', pattern: 'glow', patCol: '#9a4dff', eye: '#c78bff', hair: '#8b45f0' }),
  GN({ name: 'Snow Wolf', fur: '#e8e9f2', fur2: '#c4c7d6', belly: '#f6f7fb', paw: '#f2f3f8', pants: '#8a8d96', earIn: '#c9a6b4', tailTip: '#ffffff', eye: '#7aa8ff' }),
  GN({ name: 'Neon Wolf', fur: '#12151b', fur2: '#0a0c10', belly: '#1b2430', paw: '#28c8ff', pants: '#0f1217', pantsStyle: 'shorts', trim: '#28c8ff', earIn: '#28c8ff', tailCol: '#1ab8ee', tailTip: '#8ff0ff', pattern: 'glow', patCol: '#28c8ff', eye: '#6fe8ff' }),
  GN({ name: 'Dune Hyena', fur: '#b4895a', fur2: '#6a4e34', belly: '#d1b184', paw: '#b4895a', pants: '#505c3e', pantsStyle: 'shorts', ear: 'round', earIn: '#6a4e34', tail: 'bushy', tailTip: '#4a3828', pattern: 'spots', patCol: '#5e4630', eye: '#2a1a0a', snout: 'short' }),
  GN({ name: 'Blush Bat', fur: '#f3eef2', fur2: '#e0c9d6', belly: '#ffffff', paw: '#ffffff', pants: '#5c2b38', pantsStyle: 'joggers', trim: '#ff9ab8', ear: 'bat', earCol: '#ffb0c8', earIn: '#ff7fa0', tailCol: '#ff9fbd', tailTip: '#ffd0de', pattern: 'socks', patCol: '#ffb0c8', eye: '#d05070', blush: true }),
  GN({ name: 'Ember Hound', fur: '#1d1b20', fur2: '#0e0d11', belly: '#2e2a33', paw: '#8a1c1c', pants: '#141217', earIn: '#c42020', tail: 'striped', tailTip: '#c42020', pattern: 'socks', patCol: '#c42020', eye: '#ff2a2a' }),
  GN({ name: 'Frost Drake', fur: '#e3e9f4', fur2: '#4a78c4', belly: '#ffffff', paw: '#e3e9f4', pants: '#2f5fa8', pantsStyle: 'shorts', trim: '#1d3f7a', ear: 'horn', earCol: '#4a78c4', tail: 'dragon', tailTip: '#4a78c4', pattern: 'spots', patCol: '#6a98e0', eye: '#2a4a8a', snout: 'dragon' }),
  GN({ name: 'Dusk Bat', fur: '#5a3f86', fur2: '#3a2760', belly: '#b9a8d8', paw: '#8a6fb8', pants: '#1c1826', trim: '#7a4fc0', ear: 'bat', earCol: '#6a4a96', earIn: '#c0a0e0', tail: 'long', tailTip: '#8a6fb8', eye: '#e8e0ff', snout: 'short' }),
  GN({ name: 'Silver Wolf', fur: '#aab1bf', fur2: '#7e8697', belly: '#e6e9f0', paw: '#e6e9f0', pants: '#33363d', earIn: '#6a7080', tailTip: '#e6e9f0', eye: '#9ad0ff' }),
  GN({ name: 'Husky', fur: '#17171b', fur2: '#0d0d10', belly: '#f2f2f6', paw: '#f2f2f6', pants: '#111114', pantsStyle: 'shorts', trim: '#ffffff', earIn: '#f2f2f6', tailCol: '#efeff4', tailTip: '#ffffff', eye: '#8ad0ff' }),
  GN({ name: 'Tabby Bandit', fur: '#a07a4c', fur2: '#4a3624', belly: '#c8a878', paw: '#a07a4c', pants: '#9b8052', ear: 'round', earIn: '#4a3624', tail: 'striped', patCol: '#43301f', pattern: 'stripes', tailTip: '#43301f', eye: '#2a1a0a', snout: 'short' }),
  GN({ name: 'Moon Collie', fur: '#2a2640', fur2: '#17142a', belly: '#f0eef8', paw: '#f0eef8', pants: '#16141f', pantsStyle: 'shorts', trim: '#ffffff', earIn: '#6a5a9a', tailTip: '#ffffff', eye: '#9fb8ff' }),
  GN({ name: 'Fennec', fur: '#e8d1a8', fur2: '#b89a6e', belly: '#faf0dc', paw: '#faf0dc', pants: '#6c6e72', ear: 'fennec', earIn: '#e8b0a0', hair: '#8a6a46', tail: 'bushy', tailTip: '#8a6a46', eye: '#3a2a1a', snout: 'short' }),
  GN({ name: 'Shadow Wyvern', fur: '#2c2840', fur2: '#1a1728', belly: '#4a4468', paw: '#3a3450', pants: '#15141b', ear: 'horn', earCol: '#c4a068', tail: 'dragon', tailTip: '#4a4468', wings: true, wingCol: '#4c3d78', eye: '#e0a030', snout: 'dragon' }),
  GN({ name: 'Lime Punk', fur: '#e6e8ec', fur2: '#b8bcc6', belly: '#ffffff', paw: '#ffffff', pants: '#141418', pantsStyle: 'shorts', trim: '#7fd02a', earIn: '#7fd02a', hair: '#7fd02a', tailTip: '#7fd02a', pattern: 'spots', patCol: '#50525e', eye: '#6bd028' }),
  GN({ name: 'Tiger Ember', fur: '#1a1316', fur2: '#0d090b', belly: '#2a1c20', paw: '#8a1c1c', pants: '#121114', earIn: '#c42020', tail: 'striped', tailTip: '#c42020', pattern: 'stripes', patCol: '#c42020', eye: '#ff3030' }),
];

const FAMILIES = [
  ['#4b4f5a', '#2d3038', '#e6e7ee'], ['#8e3a2f', '#5e231d', '#e1b98a'], ['#e8e9f2', '#c4c7d6', '#f6f7fb'],
  ['#b4895a', '#6a4e34', '#d1b184'], ['#5a3f86', '#3a2760', '#b9a8d8'], ['#aab1bf', '#7e8697', '#e6e9f0'],
  ['#17171b', '#0d0d10', '#f2f2f6'], ['#a07a4c', '#4a3624', '#c8a878'], ['#2a2640', '#17142a', '#f0eef8'],
  ['#e8d1a8', '#b89a6e', '#faf0dc'], ['#2f6b4a', '#1c4130', '#d6e8c8'], ['#c46a2a', '#7a3a14', '#f4dcb8'],
];
const ACCENTS = ['#ff5a5a', '#8f4df0', '#28c8ff', '#7fd02a', '#ffb02a', '#ff7fb0', '#ffffff'];
const PANT_COLS = ['#1d1e23', '#2a2d33', '#4f5b3d', '#6c6e72', '#9b8052', '#33363d', '#5a2a35', '#2f3f5a', '#141418'];
const EYES = ['#e8e6a0', '#ffb347', '#7aa8ff', '#ff4040', '#6bd028', '#c78bff', '#6fe8ff', '#e0a030'];

function randomGenome(rng) {
  rng = rng || Math.random;
  const fam = pick(FAMILIES, rng), acc = pick(ACCENTS, rng);
  const ears = ['wolf', 'wolf', 'fox', 'fennec', 'bat', 'round', 'horn'];
  const tails = ['fluffy', 'fluffy', 'bushy', 'long', 'dragon', 'striped'];
  const ear = pick(ears, rng), dragon = ear === 'horn';
  const g = GN({
    name: 'Mutt-' + Math.floor(rng() * 9999),
    fur: fam[0], fur2: fam[1], belly: fam[2], paw: rng() < 0.5 ? fam[2] : fam[0],
    pants: pick(PANT_COLS, rng), pantsStyle: pick(['cargo', 'cargo', 'shorts', 'joggers'], rng),
    trim: rng() < 0.5 ? acc : null, ear, earCol: ear === 'horn' ? '#c4a068' : (rng() < 0.3 ? acc : null), earIn: shade(fam[1], 0.8),
    tail: dragon ? 'dragon' : pick(tails, rng), tailCol: rng() < 0.3 ? acc : null, tailTip: rng() < 0.6 ? (rng() < 0.5 ? fam[2] : acc) : null,
    pattern: pick(['none', 'none', 'stripes', 'spots', 'glow', 'socks'], rng), patCol: rng() < 0.5 ? acc : fam[1],
    snout: dragon ? 'dragon' : pick(['canine', 'canine', 'short'], rng), eye: pick(EYES, rng),
    hair: rng() < 0.15 ? acc : null, wings: dragon && rng() < 0.5, blush: rng() < 0.1,
  });
  return g;
}

/* ---- story factions + captives ---------------------------------------- */
const FACTIONS = {
  scav:     g => { g.pants = pick(['#4f5b3d', '#5a4a3a', '#3a3a40'], Math.random); g.pantsStyle = 'cargo'; g.bandana = '#7a2a22'; return g; },
  guard:    g => { g.pants = '#1d2230'; g.pantsStyle = 'cargo'; g.vest = '#252c3c'; g.helmet = '#2a3142'; g.trim = null; return g; },
  tech:     g => { g.pants = '#3a3d46'; g.pantsStyle = 'joggers'; g.coat = '#e6e8ee'; g.trim = null; return g; },
  soldier:  g => { g.pants = '#4a5236'; g.pantsStyle = 'cargo'; g.vest = '#3e4630'; g.helmet = '#4a5238'; g.trim = null; return g; },
  warden:   g => { g.pants = '#16161a'; g.pantsStyle = 'cargo'; g.vest = '#1c1c22'; g.helmet = '#24242a'; g.trim = '#a02020'; return g; },
};
function dressGenome(g, faction) { if (!faction || !FACTIONS[faction]) return g; const c = cleanGenome(g); c.name = g.name + '-' + faction; return FACTIONS[faction](c); }
function captiveGenome(rng) { const g = randomGenome(rng); g.pants = '#6c6e72'; g.pantsStyle = 'shorts'; g.trim = null; g.collar = '#c83030'; g.name = 'Subject-' + Math.floor(rng() * 9000 + 1000); return g; }

/* ---- monsters: Meridian's failed experiments ---------------------------- */
const MONSTER_SKINS = [
  ['#c8b4a8', '#8a7068', '#e2d0c6'], ['#8a9a7a', '#4e5a42', '#c4ccb0'], ['#5a4a5e', '#2e2432', '#8a7a8e'],
  ['#a89a8a', '#5a4e44', '#d8ccbc'], ['#6a7a86', '#3a4650', '#a6b2bc'], ['#9a6a5a', '#5a3428', '#d0a898'],
];
function monsterGenome(kind, rng) {
  rng = rng || Math.random;
  const sk = pick(MONSTER_SKINS, rng), glow = pick(['#ffea3a', '#7aff5a', '#ff4a3a', '#e0f0ff'], rng);
  const g = GN({ name: kind + '-' + Math.floor(rng() * 99999), fur: sk[0], fur2: sk[1], belly: sk[2], paw: sk[1], pants: sk[1], pantsStyle: 'none', eye: glow, earIn: sk[1], claws: true });
  switch (kind) {
    case 'crawler': Object.assign(g, { ear: 'none', snout: 'dragon', tail: 'long', maw: true, spikes: shade(sk[1], 0.8), pattern: 'spots', patCol: sk[1], eyes2: true, gaunt: true }); break;
    case 'swarm': Object.assign(g, { ear: 'round', snout: 'canine', tail: 'long', fur: shade(sk[1], 1.1), belly: sk[0], maw: true, eyes2: rng() < 0.5 }); break;
    case 'spitter': Object.assign(g, { ear: 'bat', snout: 'short', tail: 'dragon', maw: true, belly: '#9ae04a', pattern: 'spots', patCol: '#6aa030', eye: '#c8ff3a' }); break;
    case 'stalker': Object.assign(g, { fur: '#2a2830', fur2: '#141218', belly: '#4a4652', paw: '#141218', ear: 'bat', snout: 'dragon', tail: 'long', gaunt: true, eye: '#f2f2ff', eyes2: true, maw: true }); break;
    case 'brute': Object.assign(g, { ear: 'horn', earCol: '#d8ccb0', snout: 'short', tail: 'dragon', bulk: true, maw: true, spikes: '#d8ccb0', pattern: 'stripes', patCol: sk[1] }); break;
  }
  return g;
}
