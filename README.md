# Saltrunner

A co-op endless runner across a sea that dried out. Juno drives a six-wheeled sand-skiff, Bram works the gun, and the Reclaimers want both for parts. Play solo with both thumbs, or share a room code and take a seat each. Landscape phones first; keyboard and mouse work too.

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
| Change lane | flick left thumb sideways, hold to repeat | driver swipes anywhere | A / D or arrows |
| Jump | flick left thumb up | swipe up | W, Up or Space |
| Shield | button by the left thumb | driver's big button | Shift |
| Aim and fire | hold and drag right thumb | gunner drags anywhere | mouse, hold to fire |
| Harpoon | button by the right thumb | gunner's big button | right click or E |
| Pause | top right | top right | Esc |

Scuttlers can be jumped. Rollers and Haulers can't, and a shield won't stop them.

## Layout

- `src/sim`, `src/net`, `src/session`: the game itself, with no drawing code. `src/contract.ts` is the boundary.
- `src/render`: three.js. Every model is built from primitives in `*Models.ts`; legs, wings, treads and blades move in one shared vertex shader (`material.ts`).
- `src/audio`: score, instruments and effects, all synthesised. A player's own track is kept in IndexedDB on their device and never leaves it.
- `src/input`, `src/ui`: touch, keys, HUD and menus.

No image, model or audio files are used apart from the app icon, which `scripts/icons.mjs` renders from `public/icon.svg`.

## Checks

Both need Playwright and Chrome. Set `PLAYWRIGHT` to the module path if it is installed elsewhere, and `CHROME` to the browser.

```
node scripts/shots.mjs            # stage scenes in the real game, save to shots/
node scripts/shots.mjs boss foes  # just some of them
node scripts/smoke.mjs            # play the built game: taps, pause, own music, offline
node scripts/smoke.mjs --online   # also open a real room on two phones
```

`?q=0` to `?q=3` fixes the graphics level (0 is highest). Otherwise it steps down by itself when frames run long.

Fonts: Big Shoulders Stencil and Saira Condensed, both under the SIL Open Font License (`public/fonts`).
