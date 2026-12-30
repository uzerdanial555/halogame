# Saltrunner

A co-op endless runner across a sea that dried out. Two desert-patrol troopers hold the road: Juno drives an open-top field truck, Bram stands in the back on the machine gun. Against them are the Hollow, mineral life from under the old seabed. A run opens with an airdrop and goes through Dry Harbour, Canyon Outpost, a stretch slung under a helicopter, Blackout Base and Scrap Front. Play solo with both thumbs, or share a room code and take a seat each. Landscape phones first; keyboard and mouse work too.

## Run it

```
npm install
npm run dev       # local server
npm test          # simulation and session tests
npm run build     # type-check, then static files in dist/
npm run preview   # serve dist/
```

Solo needs nothing else. Rooms need a Supabase project: copy `.env.example` to `.env.local` and fill in the URL and the publishable key. `.env.production` holds the values for the live build. Without them the game is solo only.

## Controls

| | Touch, solo | Touch, co-op | Keyboard and mouse |
|---|---|---|---|
| Steer | left stick, anywhere on the left half | driver's stick, anywhere | hold A / D or arrows |
| Jump | flick the left stick up | flick up | W, Up or Space |
| Shield | button above the left stick | driver's button | Shift |
| Aim and fire | hold the right stick | gunner's stick, anywhere | mouse, hold to fire |
| Rocket | button above the right stick | gunner's button | right click or E |
| Pause | top right | top right | Esc |

Settings has one feel control, Off, Light or Full. Where the browser can vibrate the phone it sets how strongly the gun and the road come through (`src/input/haptics.ts`). iPhone browsers can't, so there it sets how hard shots, bumps and hits knock the picture. Your aim is never moved by it. It starts at Light alone, Full with a partner, and Off if the device asks for reduced motion.

What the shapes mean, in every world: a pale top line can be jumped, hazard stripes mean go round, stencilled crates break against a shield. Jump when the road splits; a shield won't help over lava. Skitters are low enough to jump. Grinders and Bulwarks aren't, and a shield won't stop them. Gunships mark a strip of road before their laser fires down it. Enemy rockets and thrown rocks land in a red and white ring: steer clear of it, or shoot them down.

Enemies come in swarms that build, peak and thin out; a line of dust on the horizon means the next one is close. Mites can be shot or driven over, but leap at you if they pass close by. Spitters fire three bolts after they split open. Lobbers throw burning rocks from well back. The bar at the top left is your health: 4 seconds without damage and it refills.

## Layout

- `src/sim`, `src/net`, `src/session`: the game itself, with no drawing code. `src/contract.ts` is the boundary.
- `src/render`: three.js. Every model is built from primitives in `*Models.ts`, smoothed by `build.ts`; legs, wings, treads and blades move in one shared vertex shader (`material.ts`).
- `src/audio`: score, instruments and effects, all synthesised. A player's own track is kept in IndexedDB on their device and never leaves it.
- `src/input`, `src/ui`: touch, keys, HUD and menus.

No image, model or audio files are used apart from the app icon, which `scripts/icons.mjs` renders from `public/icon.svg`.

## Checks

Both need Playwright and Chrome. Set `PLAYWRIGHT` to the module path if it is installed elsewhere, and `CHROME` to the browser.

```
node scripts/shots.mjs            # stage scenes in the real game, save to shots/
node scripts/shots.mjs boss foes  # just some of them
node scripts/shots.mjs swarm arrive horde bolts cost  # swarms, the three swarm enemies, health, script time
node scripts/smoke.mjs            # play the built game: taps, pause, own music, offline
node scripts/smoke.mjs --online   # also open a real room on two phones
```

`?q=0` to `?q=5` fixes the graphics level (0 is highest). Otherwise the game picks one from frame times: it cuts effects first and sharpness last, and climbs back when there is room (`src/render/pace.ts`).

Fonts: Big Shoulders Stencil and Saira Condensed, both under the SIL Open Font License (`public/fonts`).
