# SALTRUNNER - build spec
Two salvagers race a salvaged 4x4 across a dried-out ocean world while the Reclaimers (scrap-machine swarm) try to strip it for parts. Epic, big-sky, bouncy-suspension arcade action.

## Originality rule (hard)
Everything is original: names, vehicle, armour, enemies, ships, scenery, HUD, fonts and music, with no resemblance to any existing franchise. No outside art, models or audio: all geometry and sound is generated in code.

## World
- 4x4: rugged open-top salvage truck, four chunky tyres on long-travel suspension, flat windscreen frame, roll hoop, snorkel, rear spare wheel, multi-barrel gun on a rear pintle. Rust orange, bone, teal.
- Juno (driver) and Bram (gunner): desert patrol troopers in rounded helmets, goggles, field jackets and scarves. Juno compact, at the wheel; Bram broad, with ear protection and a radio pack, standing at the gun.
- Ground: Scuttler (crab-legged scrap walker, changes lane with a tell), Roller (spiked drum with a glowing core, cannot be rammed), Hauler (from 180 s; slow armoured crawler, 2 lanes wide, high HP).
- Air: Kite-Jaw (flapping jointed paper-kite skeleton of dark iron, lantern belly). Boss from 240 s and every 180 s: the Lantern Moth (giant kite, 3 lantern weak points, fires lane salvos).
- Worlds, switching every 60 s through a tunnel/gate with a 6 s breather: Salt Flats (ship ribs, pale dawn, two moons); Fungal Canyon (tall caps, amber dusk); Glass Storm (night, shards, lightning); Windmill Scrapyard (toxic-gold sunset, turning mills). Then they loop with changed light.
- Hostile things and warnings are acid magenta plus a SHAPE cue. Pickups are gold/teal. Scenery never uses magenta.

## Play
3 lanes, automatic forward run, landscape. Shared hull 3 pips. 1 s mercy invulnerability after a hit.
- Driver: lane change (~0.18 s, buffered input), jump (~0.75 s), SHIELD (2.5 s active, 8 s cooldown; smash through obstacles, Scuttlers and shots).
- Gunner: aim reticle, auto-fire while held, gun overheats (~4 s continuous, 1.5 s lockout), HARPOON rocket: blast radius, max 3. Killed enemies drop cores in their lane; the driver collects; 5 cores = 1 harpoon.
- Driver near-misses cool the gun. Power-ups: core magnet 8 s, overdrive fire 6 s, double jump 10 s, instant shield, repair (max one per 45 s).
- Score 10/m, ground 50, air 100, boss 1000; combo to x5, 4 s decay, resets on hull hit.
- Obstacles: low (jump), tall (change lane), crate wall (smash or avoid).
- Chasm: an earthquake splits the road, lava below. One, two or three lanes wide (three = must jump). From 45 s, never in the first run hints, a gate, or within 2 rows of another chasm; about one every 14 s early, one every 8 s late. Warning (rumble, cracks) at least 1.8 s before the near edge; fully open at least 1.0 s before. Length = speed x 0.32 s, so one normal jump clears it with margin. The shield does not help. Driving in costs one hull pip (once per group), the lava blast throws the truck out the far side, mercy applies. Ground enemies never stand in one; they stop or leap. The next row must be reachable from a landing. The fairness solver must cover it.
- Kite-Jaw shot: ship glows, lane decal fills, impact; lane locked at decal start, never homing.

| Time s | Speed | Row gap s | Ground /10 s | Kites | Warning s |
|---|---|---|---|---|---|
| 0-30 | 18 | 2.2 | 1 | 0 | - |
| 30-90 | 22 | 1.8 | 2 | 1 | 1.3 |
| 90-180 | 27 | 1.5 | 3 | 2 | 1.1 |
| 180-300 | 32 | 1.25 | 4 | 3 | 0.95 |
| 300+ | +1/30 s, cap 40 | floor 1.0 | 5 | 4 | floor 0.8 |
Interpolate smoothly. Solo: 60% enemy density, strong aim assist (~10 deg cone, sticky, leads targets). Co-op: ~4 deg.

FAIRNESS: every row leaves a path reachable by lane change or jump from every lane that was itself reachable, counting obstacles, ground enemies AND shots, without needing the shield or a kill. Prove with a seeded solver test over many seeds at top speed.

SKY WORLD ('sky', third in the order: salt, fungal, sky, glass, mills): in the gate before it a friendly helicopter hooks the 4x4 with ropes and lifts it off (event hookOn, lift 0 -> 1). For the world's length it hangs in the air, still in three lanes at the same speed. Left/right swings it across, jump becomes a hoist (same timing and rules); shield, gun and harpoon are unchanged. No chasms, haulers or ground enemies: scuttlers and rollers spawn with air = true as flying alien craft (same rules), and gunship numbers rise 50%. Obstacles spawn with air = true: low = hoist over, tall = swing around, crate = smash or avoid. Sway is visual only; hits use the lane position.
EXIT: in the gate out, the helicopter is shot down (heliDown), spins and drops, the ropes snap, and the 4x4 falls and crash-lands on the road of the next world (crashLand, lift 1 -> 0). This is scripted: it costs no hull, and nothing dangerous can reach the player while lift is between 0 and 1 or for 1.5 s after landing.

INTRO: every fresh game opens with an 8 s airdrop during 'countdown' (status.intro true): the 4x4 rolls off the rear ramp of a transport plane, falls, parachutes open, it slams onto the road and the run starts. The sim clock starts at 0 on landing, so nothing is simulated during it. Skippable. "Run again" and resuming use the normal 3 s countdown.

## Controls
Solo: left floating stick (flick sideways = lane, flick up = jump; holding repeats lane change after 300 ms), right floating stick = aim + auto-fire; SHIELD inside left thumb, HARPOON inside right thumb.
Co-op driver: swipes anywhere left/right/up, big SHIELD. Co-op gunner: drag anywhere to aim, fires while held, big HARPOON.
Keyboard/mouse: A/D/arrows, W/Space jump, Shift shield; mouse aim, hold to fire, right click/E harpoon; Esc pause.

## Architecture: Vite + TypeScript strict + three.js + vitest + vite-plugin-pwa. Static output in dist/.
- src/sim/: PURE (no three, DOM, Date, Math.random). Fixed 60 Hz `step`. Owned by CORE.
- src/net/, src/session/: owned by CORE. Split authority: driver owns lane/jump/shield/hull/pickups; gunner owns aim/enemy hits. World is a function of seed+tick, never sent. Room code = 5 chars (no ambiguous letters). Max two seats. Transport interface with `loopback` and `supabase` (Realtime broadcast + presence, public channel `saltrunner:CODE`). URL/key from VITE_SUPABASE_URL / VITE_SUPABASE_KEY; if missing, `onlineAvailable()` is false and solo still works.
  Messages: drive on change + 5 Hz; aim 10 Hz; kill/hit/pickup immediate with ids (idempotent); state 1 Hz; hello(with protocol version)/ready/start/pause/resume/rematch/bye. Hidden tab -> pause both; resume needs 3 s countdown. 3 s silence -> "reconnecting"; 15 s -> survivor continues with AI covering the other role; rejoin works.
- src/render/, src/audio/, src/input/, src/ui/, src/main.ts, index.html, public/, PWA config: owned by VIEW.
- src/contract.ts: the shared types; neither side changes it without saying so in the report.

Rendering: instancing + pools, < 80 draw calls, < 180k tris, DPR cap 2.5, effects cut before resolution, floor 1.5, recovers, no per-frame allocation. Blob shadows. Camera behind and above the 4x4, slight sway, FOV kick with speed, shake on hits (respect prefers-reduced-motion).
Audio: WebAudio only. Original driving loop at ~138 BPM: hand drums + taiko-like hits, plucked ostinato, reed-organ drone, soaring lead; layers join with intensity; a new key/mode per world; boss variation; SFX for everything. Unlock on first tap; resume after interruption; music + SFX volume, mute.
UI: title, Solo / Create room / Join room, lobby (big code, Share link `?room=CODE`, role pick + swap, ready), HUD, pause, game over (score, best, retry, swap roles), rotate-phone overlay in portrait, safe-area insets, 44 px targets, first-run ghost-thumb hints. Wake lock while playing. PWA: installable, icons (generated), offline solo, update prompt in menus only.

## Revision 3 (overrides anything above that disagrees)
FREE STEERING: no lanes. The truck uses the full 12 m road (contract ROAD_HALF, TRUCK_HALF_WIDTH). Analogue steer; about 13 m/s top sideways speed, reached in ~0.18 s, quick self-centring of the body but not of position; soft shoulder at the edges, never a hit. Reduced (not zero) steering while airborne. Obstacles have any x and width; gaps vary; the safe route weaves. Enemies, pickups, beams and chasms use x and width too. "Lane" anywhere above now means a strip of road.
FAIRNESS: every stretch has a drivable route for a truck of real width with 0.35 m to spare each side, reachable with the steering limits above plus 0.25 s reaction, counting beams, rockets, enemies and jumps, with no shield and no kills. The solver searches continuous x (fine grid) and time.
GUN: never overheats, fires as long as it is held. Near misses no longer cool it: three near misses in a row give 1 core. Rebalance enemy health and numbers so constant fire stays satisfying, not trivial.
ENEMY ROCKETS: from 60 s, fired by Rotor Hounds, Bulwarks and the boss. Fixed target x, no homing, slower than beams, visible the whole way, a red-white ground ring where it will land for at least 1.5 s. Blast radius ~1.6 m. Steer clear, or the gunner shoots it down (2 hits), or the shield absorbs it. One hull pip. Never timed with a beam or chasm to leave no way out.
TOUCH: two visible thumb sticks. Left = drive (steer; flick up = jump). Right = aim, firing the whole time it is held. They sit where thumbs naturally rest and re-centre under the thumb wherever it lands on that half. SHIELD and ROCKET are smaller labelled buttons just above each stick. Co-op: each player gets one large stick usable from either half, plus their one button. Keyboard: hold A/D to steer.

## Revision 4 (overrides anything above that disagrees)
HEALTH: the three hull pips become one health bar, 100 points. Bolt 4; obstacle, beam, rocket, rammed Grinder or Bulwark 34; lava 40. Big hits keep the 1 s mercy; bolts ignore it and do not start it. After 4 s with no damage it refills at 30 points a second until full or hurt again. Repair pickup = +50 at once. Zero = run over.
SWARMS: enemies come in waves that swell and thin out, about 24 s each: quiet (4 s, 0-3 enemies), build (6 s), peak (9 s), thinning (5 s). Peak number alive in co-op, by run time: 10 at 30 s, 18 at 90 s, 26 at 180 s, 34 at 300 s, hard cap 40. Solo 75%. First wave starts by 8 s. Quiet spells still have something to shoot in the distance. The world gates and the crash landing stay clear. Never a constant trickle.
NEW GROUND ENEMIES (all The Hollow; sky world uses air = true versions):
- mite: tiny, 2 hits, comes in packs of 6-12, scurries down the road and verges, leaps at the truck for 6 damage if it gets close, then is gone. Driving over one kills it harmlessly. Never blocks the route.
- spitter: stands or strides on the verges, dunes, wrecks and sometimes the road edge, keeping pace for a few seconds; 6 hits. Winds up 0.6 s (tell), then fires 3 bolts at where the truck is, with spread.
- lobber: stands well back at the roadside, 12 hits; lobs one slow rocket (existing rocket rules).
Off-road enemies may stand anywhere up to 22 m from the centre and are always inside the gunner's aim range while they can fire.
BOLTS: about 26 m/s relative to the truck, visible all the way, no homing. Total bolt damage is capped at about 12 points a second at the hardest, so shooting back always matters more than luck; clearing the shooters stops the damage. Bolts are not part of the no-hit fairness solver, but obstacles, chasms, beams and rockets still are. A test must show a skilled bot reaches 180 s and an idle gunner dies before then.
The gunner's phone owns bolt sources (kills); the driver's phone owns health.
