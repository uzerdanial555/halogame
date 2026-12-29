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
