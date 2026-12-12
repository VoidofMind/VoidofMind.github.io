# PELTBREAKER (working title)

A 2D pixel-art gore physics shooter in the spirit of Gunsaw / People Playground, with procedurally
generated levels: fight through a chain of rooms, solve each room's lock, take the door, move on.
Pure HTML5 canvas, no dependencies, no build step.

## Modes
* **STORY**: 8 chapters. Each one is generated fresh every run, but follows a fixed sequence of
  themed rooms, enemy factions and lore (js/story.js). Progress saves after each chapter (CONTINUE on the menu),
  and dying sends you back to the last door you came through.
* **ENDLESS**: the procedural mode: random rooms forever, getting harder. Each level gets a random theme
  (the white lab theme most often). From level 3 it also mixes
  in fans, flooded rooms and truck/turret rooms, and from level 5, rope pits.

### Story chapters
| # | chapter | what's new |
|---|---|---|
| 1 | The Tip | scrapyard; ends at a massive hole you have to jump into. The fall is the loading screen for chapter 2. (The far side is flat land to an invisible wall, guarded by a spring-loaded boxing glove that punches you into the hole.) |
| 2 | The Cistern | you fall into deep water: swimming, breath, flooded rooms drained with two valves (one underwater), floating crates |
| 3 | Meridian Labs | the white, sterile testing facility (specimen tanks, fluorescent strips); caged subjects: open a cage (E), they find a gun and follow you (they carry over to later chapters, up to 4) |
| 4 | The Lungs | ventilation: crouch/crawl (S), blade fans (jam with a crate or find the breaker), updraft fans you power and ride |
| 5 | The Foundry | industrial zone; ends on the giant diagonal elevator: ride it down while enemies drop in and snipe from ledges |
| 6 | Motor Pool | military trucks (solid, destructible, mounted guns) and turrets to take out |
| 7 | The Pen | prison cell blocks (more prisoners to free) and the Warden: a 1.75x boss with a minigun, grenades, reinforcements and leap slams. He drops a heavy keycard you drag (RMB) into the giant door |
| 8 | The Way Up | swing on ropes over spike pits, then the stairs to the light: the ending |

22 lore notes are scattered through the chapters (E to read). Each is a physical object with its own
look (notebook page, Meridian memo with stamps and redactions, sticky note, hazard sign, scratched metal,
graffiti, brass plaque) defined by `k` in `LORE` and styled by `.np-<k>` in index.html. The ending changes with how many of the
subjects you freed are still with you.

## Run
Open `index.html` in a browser (or `dist/peltbreaker.html`, the same game bundled into one file).
URL options: `?seed=1234` fixes the level seed, `?level=5` starts endless on level 5, `?story=4` loads story chapter 4 (then pick STORY/ENDLESS normally, or call `beginGame()` in the console to play it directly).
Rebuild the bundle with `python3 tools/build.py`.

## Controls
A/D move · W/Space jump (tap for a short hop, hold for full height) · S/Ctrl crouch & crawl (dive in water) · W/Space swim up · mouse aim · LMB fire · R reload · F kick (mid-air = dropkick)
Ropes: jump into one to grab it · A/D swing · W/S climb · Space let go
E use (doors, switches, valves, cages, notes, the lift, swap for the gun at your feet) · G grenade · 1 2 3 / wheel / Q weapons
RMB (hold) drag crates, barrels, power cells, bodies · Tab next species · V species gallery
P/Esc pause · F1 controls · Enter next level / retry
B sandbox mode, then 4 crate · 5 barrel · 6 rifleman · 7 runner · 8 corpse · 9 heavy

## Doors and room locks (js/level.js, js/main.js `lockInfo`)
Every room ends in a door. It stays locked (red light) until the room is solved (green light).
Then stand in front of it and press **E**: the door slides open, you walk through, and it shuts behind
you once you're clear. It waits a few seconds for allies, and won't close on anything in the doorway.
Walking through a door saves a checkpoint, in story and in endless. When you die, `respawnAtCheckpoint` (js/mech.js) rebuilds the level from its seed, empties the rooms you had already cleared, leaves everything from the checkpoint room onward fresh, and restores the gear, companions, kills and grenades you had when you walked through that door. The last door is the level exit.

| lock | how to open |
|---|---|
| kill | kill everyone in the room |
| key | take the keycard — the ★ officer carries it, or it's lying up on a high ledge — then E at the door |
| power | drag the glowing power cell into the socket beside the door (RMB) |
| weights | hold BOTH pressure plates down at the same time (crates, barrels, bodies — you count too) |
| circuit | each numbered switch flips its own lamp plus the lamps marked on its panel; light every lamp |
| timed | the first target you hit starts a timer; hit them all before it runs out or they reset |
| blast | blow the brick barricade off the door with barrels or grenades |
| drain | flooded: open both valves (one is underwater, watch your air) to pump the room out |
| fan | a blade fan blocks the way: drag a crate into it to jam it, or find its breaker switch |
| destroy | take out every turret and truck |
| bigkey | (boss arena) drag the Warden's heavy keycard into the giant door's slot |

Traversal rooms have no lock; the room itself is the puzzle: hole, landing (fall into a pool),
updraft (power the floor fan, ride the wind up to the door), elevator, ropes, stairs.

Puzzle props can't softlock you: crate and barrel dispensers drop replacements, and dropped
keycards land on safe floor.

Everything important is placed only on spots found by `reachMap()` (a breadth-first search with a
model of the player's jump), and enemies only spawn on floor with standing room.
`node tools/audit.js [maxLevel] [seedsPerLevel]` generates endless levels and every story chapter
headlessly and checks each room can be solved (default: 720 endless levels + 480 story chapters, no
problems found).

## Combat
* **Weapons** (js/weapons.js): pistol, SMG, rifle, shotgun, magnum. 3 slots, each gun has its own
  magazine + reserve. Enemies drop their gun with ammo: walk over it to take the ammo or fill an empty
  slot, E to swap it for your current gun. Shotgun and magnum reload a round at a time.
* **Kick / dropkick** (F): stuns and launches enemies, punts crates and bodies.
* **Wounds**: leg hits make you limp, arm hits shake your aim and slow reloads, hard hits make you
  bleed. Medkits heal and fix all three. Long falls hurt your legs.
* **Enemies** (js/entities.js `ENEMY_TYPES`, js/ai.js): grunt (pistol), rifleman, gunner (SMG),
  shotgunner, runner (claws), heavy (armoured), officer (magnum + keycard). They only see what's in
  front of them until alerted, alert their room when shot, hunt your last position, and have to reload.
* **Monsters** (team `monster`, `monsterUpdate` in js/ai.js, `monsterGenome` in js/species.js):
  crawler (four-legged, pounces), swarmlings (small, come in packs), spitter (hunched, lobs acid),
  stalker (tall gaunt biped, sprints at you), brute (huge, armoured, charges and stuns itself on walls).
  They attack anything that isn't a monster, so guards and monsters fight each other. They show up in
  story chapters 2-8 and in endless from level 2 (stalker from 4, brute from 6). Sandbox key 0 spawns one.
* **Rank** at the end of each level from time, kills, damage taken and accuracy (S/A/B/C/D).

## Where things live
| file | what |
|---|---|
| js/util.js | constants + tunables (`CFG`) |
| js/species.js | the 18 preset looks + `randomGenome()`, enemy faction outfits, captives; add your own with a `GN({...})` |
| js/sprites.js | the `PX` pixel-art builder and every body part, tail, wing and gun |
| js/physics.js | tile world, verlet particles/constraints, collisions |
| js/weapons.js | weapon table, player inventory, picking up guns |
| js/level.js | seeded level generator (endless or a chapter plan), special room shapes, reachability search with jump/crawl/swim |
| js/entities.js | characters, enemy types, damage/wounds, kicks, explosions, crates |
| js/fx.js | blood, gibs, hitscan bullets, grenades, sound |
| js/ai.js | enemy brain (targets the player or your allies) |
| js/mech.js | water/breath/valves, ropes, fans, turrets, trucks, the elevator, cages + allies, the Warden, notes, checkpoints |
| js/story.js | chapter plans, lore notes, chapter cards, save/continue, the ending |
| js/render.js | parallax sky, terrain, props, lighting, pixel font HUD, species gallery |
| js/main.js | game loop, input, doors, room logic, rank screen |

## Drawing new art
Parts in `sprites.js` are drawn upright, facing right, with the joint at (0,0) and the limb running
down (head and wings run up). `PX` shades by silhouette, outlines, and rotates the result into the
ragdoll's convention, so you can draw like a normal side-view sprite. 1 art px = 0.5 world px.

## Font
All menu, card and note text uses Silkscreen by Jason Kottke (SIL Open Font License, see fonts/Silkscreen-OFL.txt). It is embedded in index.html as base64, so it works offline and from file://. The in-game HUD uses the built-in 3x5 pixel font in js/render.js.
