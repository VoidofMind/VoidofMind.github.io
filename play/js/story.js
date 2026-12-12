'use strict';
/* ==========================================================================
   PELTBREAKER — story.js
   STORY mode: 8 chapters. Each chapter is still generated (layout, enemies,
   puzzles change every run), but the room sequence, theme, factions and lore
   are fixed per chapter. ENDLESS mode is the old procedural run.

   Lore: Meridian Biotechnics runs Project PELT under the old city — breaking
   captured anthro "subjects" into obedient soldiers. You are Subject 41, the
   one that didn't break, dumped at the Tip with the rest of the failures.
   ========================================================================== */
const CHAPTERS = [
  { id: 'tip', title: 'THE TIP', theme: 'scrap', faction: 'scav',
    card: 'You wake up under a car door with a scar where a collar used to be. You don\'t remember your name. The barcode on your wrist says <b>41</b>.<br><br>The Tip is where the city throws away what it doesn\'t want. Lately the scavengers here have been finding bodies with barcodes.',
    rooms: [
      { type: 'kill', count: 2, pool: ['grunt', 'runner'], notes: ['tip1'], indoor: false },
      { type: 'weights', count: [1, 2], pool: ['grunt', 'runner'], indoor: false },
      { type: 'power', count: [2, 3], pool: ['grunt', 'rifleman', 'runner'], indoor: false, notes: ['tip2'] },
      { type: 'blast', count: [2, 3], pool: ['grunt', 'rifleman', 'shotgunner'], indoor: false },
      { type: 'hole', count: 2, pool: ['grunt', 'runner'], notes: ['tip3'] },
    ] },
  { id: 'cistern', title: 'THE CISTERN', theme: 'cistern', faction: 'guard',
    card: 'The ground gave way into the old waterworks under the city. Cold, black water, and somewhere above the drip, pumps that are far too new for a place nobody uses.<br><br>Every pipe down here runs the same way: <b>deeper</b>.',
    rooms: [
      { type: 'landing', notes: ['cis1'] },
      { type: 'drain', count: [1, 2], pool: ['grunt', 'guard', 'swarm'] },
      { type: 'circuit', count: [2, 3], pool: ['guard', 'grunt', 'crawler', 'swarm'], notes: ['cis2'] },
      { type: 'drain', count: [2, 3], pool: ['guard', 'rifleman', 'crawler'] },
      { type: 'timed', count: [2, 3], pool: ['guard', 'gunner', 'swarm', 'crawler'], notes: ['cis3'] },
    ] },
  { id: 'labs', title: 'MERIDIAN LABS', theme: 'lab', faction: 'guard',
    card: 'White tiles. Clean floors. Cages. Something in the tanks is moving.<br><br>Meridian Biotechnics keeps its test subjects alive for as long as they are useful. Some of them still are. <b>Open the cages</b> [E] and they\'ll find a gun and follow you.',
    rooms: [
      { type: 'kill', cages: 1, count: [2, 3], pool: ['guard', 'tech', 'tech'], notes: ['lab1'] },
      { type: 'key', cages: 2, count: [2, 3], pool: ['guard', 'tech'], notes: ['lab2'] },
      { type: 'circuit', cages: 1, count: [3, 4], pool: ['guard', 'tech', 'gunner', 'crawler', 'spitter'] },
      { type: 'power', cages: 1, count: [3, 4], pool: ['guard', 'guard', 'tech', 'spitter', 'crawler'], notes: ['lab3'] },
      { type: 'key', cages: 2, count: [3, 5], pool: ['guard', 'guard', 'tech', 'heavy', 'stalker', 'spitter'], notes: ['lab4'] },
    ] },
  { id: 'vents', title: 'THE LUNGS', theme: 'vent', faction: 'guard',
    card: 'The labs breathe through a mile of ducts. Low, hot, and loud.<br><br>Hold <b>S</b> to crouch and crawl. Mind the fans — jam one with a crate, or find its breaker.',
    rooms: [
      { type: 'kill', count: [3, 4], pool: ['guard', 'crawler', 'swarm', 'crawler'], notes: ['ven1'] },
      { type: 'fan', count: [1, 2], pool: ['guard', 'crawler', 'swarm'] },
      { type: 'updraft', count: [1, 2], pool: ['guard', 'gunner'], notes: ['ven2'] },
      { type: 'circuit', count: [2, 3], pool: ['guard', 'crawler', 'gunner', 'spitter'] },
      { type: 'fan', count: [2, 3], pool: ['guard', 'shotgunner', 'stalker', 'crawler'], notes: ['ven3'] },
    ] },
  { id: 'foundry', title: 'THE FOUNDRY', theme: 'foundry', faction: 'guard',
    card: 'The vents spit you out into heat and noise: the foundry where Meridian builds its cages, its turrets — and the lift to the deep levels.<br><br>The big diagonal elevator only goes one way.',
    rooms: [
      { type: 'kill', count: [3, 4], pool: ['guard', 'gunner', 'shotgunner'], notes: ['fou1'] },
      { type: 'blast', count: [2, 3], pool: ['guard', 'rifleman'] },
      { type: 'weights', count: [2, 3], pool: ['guard', 'shotgunner', 'spitter', 'crawler'] },
      { type: 'power', count: [2, 4], pool: ['guard', 'heavy', 'gunner', 'brute'], notes: ['fou2'] },
      { type: 'elevator', faction: 'soldier' },
    ] },
  { id: 'motorpool', title: 'MOTOR POOL', theme: 'military', faction: 'soldier',
    card: 'The bottom of the lift opens onto a cavern the size of a stadium. Trucks. Searchlights. Turrets. Meridian\'s private army keeps its toys down here.<br><br><b>Take out the turrets and trucks</b> to find a way through.',
    rooms: [
      { type: 'destroy', count: [2, 3], pool: ['soldier', 'gunner'], indoor: false, notes: ['mil1'] },
      { type: 'kill', count: [3, 4], pool: ['soldier', 'soldier', 'shotgunner'], indoor: false },
      { type: 'destroy', trucks: 2, count: [2, 3], pool: ['soldier', 'heavy'], indoor: false, notes: ['mil2'] },
      { type: 'key', count: [3, 4], pool: ['soldier', 'gunner'] },
      { type: 'destroy', trucks: 2, turrets: 1, count: [3, 4], pool: ['soldier', 'soldier', 'heavy'], indoor: false },
    ] },
  { id: 'pen', title: 'THE PEN', theme: 'prison', faction: 'warden',
    card: 'Past the motor pool is where Meridian keeps the subjects who failed — the ones who wouldn\'t break, and the ones who <b>broke wrong</b>. Some of those don\'t look like anyone any more.<br><br>The Pen has one way out, a door built for something much bigger than you. <b>The Warden</b> has the key.',
    rooms: [
      { type: 'cells', cages: 3, count: [3, 4], pool: ['guard', 'guard', 'shotgunner', 'stalker'], notes: ['pen1'] },
      { type: 'circuit', count: [3, 4], pool: ['guard', 'gunner', 'stalker', 'crawler', 'spitter'] },
      { type: 'cells', cages: 3, count: [3, 5], pool: ['guard', 'shotgunner', 'heavy', 'brute', 'stalker'], notes: ['pen2'] },
      { type: 'key', count: [3, 4], pool: ['guard', 'gunner', 'shotgunner'], notes: ['pen3'] },
      { type: 'arena', count: 0 },
    ] },
  { id: 'up', title: 'THE WAY UP', theme: 'abyss', faction: 'guard',
    card: 'Behind the Warden\'s door: an old shaft, older than Meridian, older than the city. Ropes hang over a field of spikes.<br><br>Jump to grab a rope. <b>A / D</b> to swing, <b>W / S</b> to climb, <b>SPACE</b> to let go.<br><br>Far above, something that looks like daylight.',
    rooms: [
      { type: 'ropes', count: 0, notes: ['up1'] },
      { type: 'ropes', count: [2, 3], pool: ['swarm'] },
      { type: 'ropes', count: 0, notes: ['up2'] },
      { type: 'stairs', count: [1, 2], pool: ['crawler', 'stalker'], notes: ['up3'] },
    ] },
];

/* Lore notes. `k` is the kind of object (styles in index.html: .np-<k>); <span class="mk"> is a
   hand-written addition, <span class="rd"> a redaction bar, <span class="stamp"> a rubber stamp. */
const LORE = {
  tip1: { t: 'Fridge door, felt-tip', k: 'scrawl', b: 'BARCODE BODIES = 40 CR<br>ALIVE ONES = 400 CR<br><br>bring them to the hole by the crane.<br>they come up at night with a truck.<br><u>dont ask.</u>' },
  tip2: { t: 'Scavenger\'s ledger, torn out', k: 'paper', b: 'Mon — 3 this week. Copper, two batteries, a body.<br>Tue — the body was still breathing. Kept saying <i>forty-one, forty-one.</i><br>Wed — wrapped him in a tarp, put him on the pile for the truck.<br>Thu — truck never came.<br>Fri — pile\'s still there. <span class="mk">pile moved?</span>' },
  tip3: { t: 'Sign on a chain-link fence', k: 'sign', b: 'DANGER<small>SUBSIDENCE — CITY WATERWORKS BELOW</small><span class="mk">the ground ate Benny.<br>dont go near the hole. something down there HUMS.</span>' },
  cis1: { t: 'Tag wired to a pump', k: 'tag', b: '<b>MERIDIAN BIOTECHNICS</b><br>FACILITY WATER SUPPLY — PUMP 7/12<br>DO NOT SHUT OFF DURING ACTIVE TRIALS<br><br>FLOOD PROTOCOL: on containment breach, seal and flood sectors C–F.' },
  cis2: { t: 'Note sealed in a sandwich bag', k: 'paper', b: 'If you\'re reading this you came down the hole too.<br><br>Don\'t go toward the white light. That\'s the labs.<br>Go toward the warm air.<br><br>I went toward the white light.<br><span class="sig">— K.</span>' },
  cis3: { t: 'Pump crew clipboard', k: 'memo', b: '<div class="mh">SHIFT LOG — SECTOR D</div>0300 &nbsp;Sector D flooded again. Two subjects in the water. Told to leave them.<br>0315 &nbsp;Left them.<br>0400 &nbsp;I am putting in for a transfer.<span class="stamp">DENIED</span>' },
  lab1: { t: 'Briefing folder', k: 'memo', b: '<div class="mh">PROJECT PELT — EXECUTIVE SUMMARY</div><b>P</b>rogrammed <b>E</b>ndurance and <b>L</b>oyalty <b>T</b>raining.<br><br>Objective: a soldier that does not tire, does not question, and does not need to be paid.<br><br>Subjects processed: 40<br>Compliant: 3<br>Deployed: 1<span class="stamp">CONFIDENTIAL</span>' },
  lab2: { t: 'Incident report, filed', k: 'memo', b: '<div class="mh">INCIDENT REPORT #212</div>Subject <b>41</b> refused conditioning for the ninth consecutive cycle. Collar output raised to maximum. Subject 41 stopped responding.<br><br>Disposal: standard (surface — <span class="rd">the Tip</span>).<br><br>Signed: Dr. A. Voss<span class="stamp">DISPOSED</span>' },
  lab3: { t: 'Sticky note on a monitor', k: 'sticky', b: 'They are not "units."<br>They have names.<br><br>The fox in C-4 sings when she thinks we\'ve gone home.<br><br>Opening her cage Friday.<br><span class="sig">— M</span>' },
  lab4: { t: 'Memo, pinned to a corkboard', k: 'memo', b: '<div class="mh">FROM: DR. A. VOSS &nbsp;·&nbsp; RE: DISPOSAL IRREGULARITIES</div>Security found the C-4 cage open and Dr. <span class="rd">Mara Lind</span> missing. Effective today all cages are on independent locks and only Security holds keycards.<br><br>Also: someone keeps writing "41" on the bathroom mirror. Stop it.<span class="mk">41 41 41</span>' },
  ven1: { t: 'Scratched into the duct', k: 'carving', b: '41 —<br>FOLLOW THE FANS <u>DOWN</u><br>NOT UP.<br>UP IS THE ROOF<br>AND THEY WATCH THE ROOF<br><br>— K' },
  ven2: { t: 'HVAC work order', k: 'memo', b: '<div class="mh">WORK ORDER · LIFT FAN L-3</div>Disconnected from mains pending inspection. Portable power cell required to run.<br><br>DO NOT ride the updraft. It is NOT an elevator.<span class="mk">(yes we know everybody does it)</span>' },
  ven3: { t: 'On the duct wall', k: 'blood', b: 'WARDEN' },
  fou1: { t: 'Foundry order sheet', k: 'memo', b: '<div class="mh">PRODUCTION — THIS QUARTER</div>60 &nbsp;restraint collars<br>200 cage panels<br>8 &nbsp;&nbsp;sentry turrets<br>1 &nbsp;&nbsp;door (heavy, 10 m, PEN sector)<br><br>Customer note on the door: <i>"make it so nothing walks out."</i>' },
  fou2: { t: 'Placard by the lift', k: 'sign', b: 'FREIGHT LIFT<small>DEEP LEVELS · DIAGONAL</small><ul><li>Riders must remain on the platform</li><li>The lift does not stop</li><li>The lift does not go back up</li><li>Enemy contact during transit is to be expected</li></ul>' },
  mil1: { t: 'Quartermaster\'s clipboard', k: 'memo', b: '<div class="mh">PERSONNEL TRANSFER</div>PELT unit designation "THE WARDEN" reassigned from field duty to Pen supervision.<br>Reason: excessive force.<br><br>Note: the Warden is Subject <b>01</b>. The only one that worked.<span class="stamp">FILED</span>' },
  mil2: { t: 'Sprayed on a truck', k: 'graffiti', b: 'WE WERE ALL<br>SUBJECTS ONCE' },
  pen1: { t: 'Scratched into a cell wall', k: 'tally', b: '<span class="tl">卌 卌 卌 卌 卌 卌 卌 ||</span>days since they stopped bringing us up for "trials"<br>they just bring food now<br>less every week' },
  pen2: { t: 'Standing orders, framed', k: 'memo', b: '<div class="mh">THE PEN · STANDING ORDERS</div>1. No one leaves the Pen. Not subjects, not guards, not me.<br>2. The door key stays on my person at all times.<br>3. If 41 is alive, 41 comes here.<br><br><i>They all come here eventually.</i><span class="stamp">— W</span>' },
  pen3: { t: 'Page torn from a journal', k: 'paper', b: '<span class="neat">Subject 01 asked me today if it was ever going to be allowed to see the sun again.<br><br>I said yes.<br>I lied.<br><br>That was the day it started calling itself the Warden.</span><span class="sig">— A. Voss</span>' },
  up1: { t: 'Brass plaque, bolted to the rock', k: 'plaque', b: 'CITY OF HOLLOWMERE<br>STORM SHAFT No. 3<small>ERECTED 1891 · ROPE ACCESS ONLY</small>EXIT TO SURFACE: FOUNDERS\' PARK' },
  up2: { t: 'Carved into the rock', k: 'carving', b: 'K. WAS HERE<br><br>41 —<br>I MADE IT.<br>THE TOP IS REAL.' },
  up3: { t: 'Your own handwriting. You don\'t remember writing it.', k: 'paper', b: 'If I ever get out,<br>I\'m coming back<br>for the rest of them.' },
};

const STORY_SAVE = 'pb_story_v1';
function storySave() { try { localStorage.setItem(STORY_SAVE, JSON.stringify({ ch: G.chapter, seed: G.storySeed, carry: G.carry, total: G.storyTotals })); } catch (e) { } }
function storyLoad() { try { return JSON.parse(localStorage.getItem(STORY_SAVE) || 'null'); } catch (e) { return null; } }
function storyClear() { try { localStorage.removeItem(STORY_SAVE); } catch (e) { } }

function chapterPlan(i) { const c = CHAPTERS[i]; return { theme: c.theme, faction: c.faction, rooms: c.rooms.map(r => Object.assign({}, r)), chapter: i }; }
function newStory() {
  G.mode = 'story'; G.chapter = 0; G.storySeed = (Math.floor(Math.random() * 99999) + 1); G.carry = null;
  G.storyTotals = { kills: 0, time: 0, freed: 0, notes: 0, deaths: 0 };
  showChapterCard(0);
}
function continueStory() {
  const s = storyLoad(); if (!s) { newStory(); return; }
  G.mode = 'story'; G.chapter = s.ch; G.storySeed = s.seed; G.carry = s.carry; G.storyTotals = s.total || { kills: 0, time: 0, freed: 0, notes: 0, deaths: 0 };
  showChapterCard(s.ch, true);
}
function startEndless() { G.mode = 'endless'; G.carry = null; $('overlay').style.display = 'none'; startLevel(1, Math.floor(Math.random() * 99999) + 1); }
function showChapterCard(i, cont) {
  const c = CHAPTERS[i];
  G.state = 'card';
  $('overlay').style.display = 'none'; $('rank').style.display = 'none';
  $('card').innerHTML = '<div class="cn">CHAPTER ' + (i + 1) + ' / ' + CHAPTERS.length + '</div><div class="ct">' + c.title + '</div><div class="cb">' + c.card + '</div><div class="cc">' + (cont ? 'CONTINUE — ' : '') + 'CLICK / ENTER</div>';
  $('card').style.display = 'flex';
}
function beginChapter() {
  $('card').style.display = 'none';
  const i = G.chapter;
  startLevel(i + 1, (G.storySeed * 31 + i * 7919) % 999983 + 1, false, chapterPlan(i));
  storySave();
}
function nextChapter() {
  const t = G.storyTotals; t.kills += G.stats.kills; t.time += G.stats.time; t.freed += G.stats.freed || 0;
  G.carry = snapshotCarry(); G.chapter++;
  if (G.chapter >= CHAPTERS.length) { storyEnd(); return; }
  storySave(); showChapterCard(G.chapter);
}
function snapshotCarry() {
  const pl = G.player;
  const allies = G.chars.filter(c => c.alive && c.ally).slice(0, 4).map(c => ({ genome: cleanGenome(c.genome), wep: c.wep ? c.wep.id : null }));
  return JSON.parse(JSON.stringify({ inv: pl.inv, nades: pl.nades, hp: Math.min(CFG.player.hp, pl.hp + 40), allies }));
}
function storyEnd() {
  const t = G.storyTotals; if (G.state !== 'ending') { t.kills += G.stats.kills; t.time += G.stats.time; t.freed += G.stats.freed || 0; }
  G.state = 'ending'; storyClear();
  const allies = G.chars.filter(c => c.alive && c.ally).length, notes = Object.keys(G.notesRead || {}).length;
  const mm = Math.floor(t.time / 60), ss = ('0' + Math.floor(t.time % 60)).slice(-2);
  const coda = allies >= 3 ? 'You don\'t climb out alone. ' + allies + ' of them come up the stairs behind you, squinting, laughing, one of them crying. Somebody says "forty-one" and you realise it\'s the first time it has sounded like a name.'
    : allies >= 1 ? 'Behind you, ' + (allies === 1 ? 'one of the subjects you freed' : allies + ' of the subjects you freed') + ' steps into the light and just stands there, breathing.'
    : 'You climb out alone. The park is empty, the sky is pale, and nobody knows what is under their feet.';
  $('ending').innerHTML = '<div class="et">THE END</div><div class="eb">The stairs end in a rusted grate, and the grate opens onto grass. Founders\' Park, Hollowmere. Dawn.<br><br>' + coda +
    '<br><br>Far below, Meridian is already counting what it lost. It doesn\'t know your name yet.<br>It will.</div>' +
    '<table><tr><td>TIME</td><td>' + mm + ':' + ss + '</td></tr><tr><td>KILLS</td><td>' + t.kills + '</td></tr><tr><td>SUBJECTS FREED</td><td>' + t.freed + '</td></tr><tr><td>STILL WITH YOU</td><td>' + allies + '</td></tr><tr><td>NOTES FOUND</td><td>' + notes + ' / ' + Object.keys(LORE).length + '</td></tr></table>' +
    '<div class="eo"><span id="end-endless">PLAY ENDLESS</span> · <span id="end-menu">MAIN MENU</span></div>';
  $('ending').style.display = 'flex';
  $('end-endless').onclick = () => { $('ending').style.display = 'none'; startEndless(); };
  $('end-menu').onclick = () => location.reload();
  sfx.win();
}
