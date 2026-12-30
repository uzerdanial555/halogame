// Stages the real game in a dev server and photographs it. Usage: node scripts/shots.mjs [name ...]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import looks from './looks.mjs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const root = new URL('..', import.meta.url).pathname, out = `${root}shots/`; mkdirSync(out, { recursive: true });
const want = process.argv.slice(2), W = 844, H = 390;
const server = await createServer({ root, server: { port: 5199, hmr: false, watch: null }, logLevel: 'warn' }); await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems = [];
async function open(opts = {}, query = '?q=0') {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, deviceScaleFactor: 3, ...opts });
  await ctx.addInitScript((seen) => { if (seen && !localStorage.getItem('saltrunner.v1')) localStorage.setItem('saltrunner.v1', JSON.stringify({ seen })); }, opts.fresh ? null : ['do-steer', 'do-jump', 'do-aim', 'do-shield', 'do-harpoon', 'scuttler', 'roller', 'hauler', 'kite', 'low', 'tall', 'crate', 'rocket', 'mite', 'spitter', 'lobber', 'heal']);
  const p = await ctx.newPage(); p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader|fallback/i.test(m.text())) problems.push(`${m.type()}: ${m.text()}`); }); p.on('pageerror', (e) => problems.push(`page: ${e.message}`));
  await p.goto(`${server.resolvedUrls.local[0]}${query}`); await p.waitForFunction(() => window.__sr); await p.evaluate(() => { __sr.hold(true); window.__skip = (f) => { __sr.stage.dry = true; const r = f(); __sr.stage.dry = false; __sr.step(1 / 240); return r; }; return document.fonts.ready; }); return p;
}
/** Start a real solo session at a given moment, played by the sim's own bot. */
const stage = (p, start, seed = 5, lead = 3) => p.evaluate(async ([start, seed, lead]) => {
  const { GameSession } = await import('/src/session/session.ts'), { createSim } = await import('/src/sim/sim.ts'), { botDrive, botGun, emptyInput } = await import('/src/sim/bot.ts');
  const s = new GameSession({ seed, code: null, transport: null, host: true, id: 'shot' }); s.sim = createSim(seed, { solo: true, startTime: start }); s.sim.driver.hull = 100;
  const a = emptyInput(), b = emptyInput(); window.__auto = true; const read = __sr.input.read.bind(__sr.input);
  __sr.input.read = (dt) => { const o = read(dt); if (!window.__auto) return o; botDrive(s.sim, a); botGun(s.sim, b); o.steer = a.steer; o.jump = a.jump; o.shield = a.shield; o.aimYaw = b.aimYaw; o.aimPitch = b.aimPitch; o.firing = b.firing && !window.__cease; o.harpoon = b.harpoon && !window.__cease; return o; };
  __sr.attach(s); window.__s = s; s.skipIntro(); for (let i = 0; i < 9 * 30 && s.status.phase !== 'playing'; i++) s.update(1 / 30, emptyInput()); s.drainEvents(); __skip(() => { for (let i = 0; i < lead * 30; i++) __sr.step(1 / 30); });
}, [start, seed, lead]);
const run = (p, sec, fps = 30) => p.evaluate(([sec, fps]) => __skip(() => { for (let i = 0; i < sec * fps; i++) __sr.step(1 / fps); }), [sec, fps]);
const until = (p, src, max = 40) => p.evaluate(([src, max]) => { const f = new Function('v', 's', `return ${src}`); return __skip(() => { for (let i = 0; i < max * 30; i++) { __sr.step(1 / 30); if (f(__s.view, __s)) return i / 30; } return -1; }); }, [src, max]);
const shot = async (p, name) => { await p.screenshot({ path: `${out}${name}.png` }); console.log(name, JSON.stringify(await p.evaluate(() => __sr.stage.info))); };
/** Contact sheet of consecutive moments, to judge motion. */
async function strip(p, name, frames, gap, clip) {
  const pics = []; for (let i = 0; i < frames; i++) { pics.push((await p.screenshot({ clip })).toString('base64')); await run(p, gap, 60); }
  const q = await p.context().newPage(), cols = 3; await q.setViewportSize({ width: Math.round(clip.width * cols), height: Math.round(clip.height * Math.ceil(frames / cols)) });
  await q.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${cols},1fr)}img{width:100%;display:block}</style>${pics.map((x) => `<img src="data:image/png;base64,${x}">`).join('')}`); await q.waitForTimeout(150); await q.screenshot({ path: `${out}${name}.png` }); await q.close(); console.log(name);
}
const jobs = {
  ...looks({ open, shot, out, W, H }),
  async title() { const p = await open(); await run(p, 2); await shot(p, 'title'); await run(p, 9.6); await shot(p, 'title2'); await run(p, 9); await shot(p, 'title3'); await p.context().close(); },
  async lobby() {
    const p = await open(); await p.evaluate(async () => { const { LoopbackHub } = await import('/src/net/loopback.ts'), { hostRoom, guestRoom } = await import('/src/session/index.ts'), { emptyInput } = await import('/src/sim/bot.ts'); const hub = new LoopbackHub(), join = (c) => hub.connect(c); const a = await hostRoom(join, 'K7WPR', 9), b = await guestRoom(join, 'K7WPR'); __sr.attach(a); __skip(() => { for (let i = 0; i < 50; i++) { hub.advance(0.03); b.update(0.03, emptyInput()); __sr.step(1 / 30); } }); b.setReady(true); __skip(() => { for (let i = 0; i < 50; i++) { hub.advance(0.03); b.update(0.03, emptyInput()); __sr.step(1 / 30); } }); });
    await shot(p, 'lobby'); await p.evaluate(() => __sr.screens.openSound()); await shot(p, 'sound'); await p.context().close();
  },
  async sky() { const p = await open(); await stage(p, 126, 5, 9); await shot(p, 'sky'); await until(p, "v.obstacles.filter(o=>o.z<45&&o.z>8).length>1", 30); await shot(p, 'sky2'); await p.context().close(); },
  /** The opening, as a new solo player sees it, straight through to the first second of play. */
  async intro() { const p = await open(); await p.evaluate(async () => { const { createSolo } = await import('/src/session/index.ts'); __sr.attach(createSolo(5)); window.__s = __sr.session; __sr.step(1 / 60); }); const full = { x: 0, y: 0, width: W, height: H }; await run(p, 0.3); await strip(p, 'intro', 12, 0.65, full); console.log(await p.evaluate(() => [__s.status.phase, __s.status.countdown, __s.view.time].join())); await p.context().close(); },
  async handover() { const p = await open(); await p.evaluate(async () => { const { createSolo } = await import('/src/session/index.ts'); __sr.attach(createSolo(5)); window.__s = __sr.session; }); await until(p, 's.status.countdown<.25', 12); await strip(p, 'intro-handover', 6, 0.08, { x: 0, y: 0, width: W, height: H }); await p.context().close(); },
  async lift() { const p = await open(), full = { x: 0, y: 0, width: W, height: H }; await stage(p, 117, 5, 0); await strip(p, 'lift-up', 12, 0.5, full); const q = await open(); await stage(q, 177, 5, 0); await strip(q, 'lift-crash', 15, 0.42, full); await p.context().close(); await q.context().close(); },
  async quake() { const p = await open(), full = { x: 0, y: 0, width: W, height: H }; await stage(p, 62, 5, 0); console.log('chasm', await until(p, "v.obstacles.some(o=>o.kind==='chasm'&&o.z<58)", 60)); await strip(p, 'quake', 12, 0.19, full); await p.context().close(); },
  /** The real game: full-width weaving, rockets, and the sticks in each seat. */
  async weave() { const p = await open(); await stage(p, 24, 5, 1); await p.evaluate(() => { __auto = false; let t = 0; const r = __sr.input.read; __sr.input.read = (dt) => { const o = r(dt); t += dt; o.steer = Math.sign(Math.sin(t * 3.1)); return o; }; }); await strip(p, 'weave', 12, 0.17, { x: 0, y: 0, width: W, height: H }); await p.context().close(); },
  async rockets() { const p = await open(); await stage(p, 72, 9, 1); await p.evaluate(() => { __cease = true; }); console.log('rocket', await until(p, 'v.rockets.length>0', 60)); await strip(p, 'rocket-real', 12, 0.2, { x: 0, y: 0, width: W, height: H }); await p.context().close(); },
  async sticks() {
    const p = await open(); await stage(p, 24, 5, 2); await p.evaluate(() => { __sr.input.device = 'touch'; }); await run(p, 0.1); await shot(p, 'sticks-rest'); const press = (on) => p.evaluate((on) => { const pad = document.getElementById('pad'), f = (type, id, x, y) => pad.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, pointerType: 'touch', bubbles: true, cancelable: true })); if (on) { f('pointerdown', 11, 130, 280); f('pointermove', 11, 168, 274); f('pointerdown', 12, 700, 270); f('pointermove', 12, 676, 250); } }, on); await press(true); await run(p, 0.3); await shot(p, 'sticks-held'); await p.context().close();
  },
  async salt() { const p = await open(); await stage(p, 0, 5, 12); await shot(p, 'salt'); await p.context().close(); },
  async fungal() { const p = await open(); await stage(p, 72, 5, 9); await shot(p, 'fungal'); await p.context().close(); },
  async glass() { const p = await open(); await stage(p, 192, 5, 9); await shot(p, 'glass'); await p.context().close(); },
  async mills() { const p = await open(); await stage(p, 254, 5, 9); await shot(p, 'mills'); await p.context().close(); },
  async gate() { const p = await open(); await stage(p, 51, 5, 2); await shot(p, 'gate1'); await run(p, 4); await shot(p, 'gate2'); await run(p, 1.6); await shot(p, 'gate3'); await run(p, 1.8); await shot(p, 'gate4'); await p.context().close(); },
  async combat() { const p = await open(); await stage(p, 200, 8, 1); await p.evaluate(() => { __cease = true; }); await until(p, "v.strikes.length>0 && v.strikes[0].progress>.45 && v.enemies.some(e=>e.z<40&&e.kind!=='kite')"); await p.evaluate(() => { __cease = false; }); await run(p, 0.2); await shot(p, 'combat'); await until(p, "s.sim.kills>window.__k || (window.__k=s.sim.kills, false)", 10); await run(p, 0.1); await shot(p, 'combat2'); await p.context().close(); },
  async boss() { const p = await open(); await stage(p, 236, 5, 0.1); await until(p, 'v.bossActive', 60); await strip(p, 'boss-enter', 6, 0.3, { x: 150, y: 0, width: 544, height: 330 }); await run(p, 2); await shot(p, 'boss'); await until(p, "v.enemies.some(e=>e.kind==='moth'&&e.hp<3)", 40); await until(p, "!v.enemies.some(e=>e.kind==='moth')", 10); await strip(p, 'boss-death', 12, 0.25, { x: 150, y: 0, width: 544, height: 330 }); await p.context().close(); },
  /** Budgets in the real game: a bot drives through every world and both gates of the sky, kept alive, sampled each half second. */
  async budget() { const p = await open({ deviceScaleFactor: 1 }); let tris = [0], calls = [0]; for (const at of [0, 60, 120, 180, 240]) { await stage(p, at, 7, 1); for (let i = 0; i < 118; i++) { await p.evaluate(() => { const d = __s.sim.driver; d.hull = 100; if (Math.random() < 0.1) d.shield = Math.max(d.shield, 1); }); await run(p, 0.5); const q = await p.evaluate(() => [__sr.stage.info.tris, __sr.stage.info.calls, __s.view.world, __s.view.time | 0]); if (q[0] > tris[0]) tris = [q[0], q[2], q[3]]; if (q[1] > calls[0]) calls = [q[1], q[2], q[3]]; } console.log('budget to', at + 60, 'tris', tris.join(), 'calls', calls.join()); } await p.context().close(); },
  /** The real game at the height of a late swarm in every world, nobody shooting, on both phone shapes. Then a lull. */
  async swarm() {
    for (const [w, h, tag, inset] of [[844, 390, '', '--l:59px;--r:59px;--b:21px'], [776, 328, '-small', '--l:47px;--r:47px;--b:21px']]) {
      const p = await open({ viewport: { width: w, height: h } }); await p.addStyleTag({ content: `:root{${inset}}` }); await p.evaluate(() => { __sr.input.device = 'touch'; });
      for (const [name, m] of [['salt', 5], ['fungal', 6], ['sky', 7], ['glass', 8], ['mills', 9]]) { if (process.env.WORLD && name !== process.env.WORLD) continue;
        await stage(p, m * 60 + 1, 5, 0.1); await p.evaluate(() => { __cease = true; const r = __sr.input.read; __sr.input.read = (dt) => { __s.sim.driver.hull = Math.max(70, __s.sim.driver.hull); return r(dt); }; }); await run(p, 17); await until(p, "v.obstacles.some(o=>o.z>12&&o.z<60)&&v.bolts.length>2", 5); await shot(p, `swarm-${name}${tag}`); console.log(await p.evaluate(() => JSON.stringify({ n: __s.view.enemies.length, kinds: __s.view.enemies.reduce((a, e) => (a[e.kind] = (a[e.kind] ?? 0) + 1, a), {}), bolts: __s.view.bolts.length, swarm: __s.view.swarm })));
      }
      await stage(p, 361, 5, 4); await shot(p, `lull${tag}`); await run(p, 4.5); await shot(p, `gather${tag}`); await p.context().close();
    }
  },
  /** How a swarm arrives: the horizon first, then each kind climbing into view, then the thinning. */
  async arrive() { const p = await open(); await stage(p, 301, 5, 0); await p.evaluate(() => { __cease = true; }); await run(p, 5.7); const c = { x: 180, y: 75, width: 484, height: 150 }; await strip(p, 'arrive', 18, 0.3, c); await run(p, 5); await strip(p, 'arrive-close', 9, 0.1, { x: 212, y: 100, width: 420, height: 250 }); await p.context().close(); const q = await open(); await stage(q, 421, 5, 0); await q.evaluate(() => { __cease = true; }); await run(q, 6.2); await strip(q, 'arrive-sky', 12, 0.3, c); await q.context().close(); },
  async over() { const p = await open(); await stage(p, 100, 5, 3); await p.evaluate(() => { __s.sim.driver.hull = 12; __s.sim.driver.mercy = 0; }); await run(p, 1); await shot(p, 'lasthull'); await p.evaluate(() => { __auto = false; }); await until(p, 'v.over', 60); await strip(p, 'over-roll', 6, 0.3, { x: 0, y: 0, width: 844, height: 390 }); await run(p, 1.5); await shot(p, 'over'); await p.context().close(); },
  /** Both co-op seats, and the smallest phone with a notch on each side. */
  async seats() {
    for (const role of ['driver', 'gunner']) {
      const p = await open(); await p.evaluate(async (role) => { const { LoopbackHub } = await import('/src/net/loopback.ts'), { hostRoom, guestRoom } = await import('/src/session/index.ts'), { botDrive, botGun, emptyInput } = await import('/src/sim/bot.ts'); const hub = new LoopbackHub(), join = (c) => hub.connect(c), a = await hostRoom(join, 'K7WPR', 9), b = await guestRoom(join, 'K7WPR'); const mine = role === 'driver' ? a : b, other = mine === a ? b : a; __sr.attach(mine); const i1 = emptyInput(), i2 = emptyInput(), bot = (s, i) => { const q = emptyInput(); botDrive(s.sim, i); botGun(s.sim, q); return Object.assign(i, { aimYaw: q.aimYaw, aimPitch: q.aimPitch, firing: q.firing }); }; const read = __sr.input.read; __sr.input.read = (d) => Object.assign(read.call(__sr.input, d), bot(mine, i1)); const go = (n) => __skip(() => { for (let k = 0; k < n; k++) { hub.advance(1 / 30); other.update(1 / 30, bot(other, i2)); __sr.step(1 / 30); } }); go(40); a.setReady(true); b.setReady(true); go(30 * 26); }, role); await shot(p, `coop-${role}`); await p.context().close();
    }
    const n = await open({ viewport: { width: 667, height: 375 } }), notch = () => n.addStyleTag({ content: ':root{--l:47px;--r:47px;--b:21px}' }); await notch(); await run(n, 2); await shot(n, 'small-title'); await stage(n, 0, 5, 10); await shot(n, 'small-play'); await n.evaluate(() => { __s.pause(); __sr.step(0.01); }); await shot(n, 'small-pause'); await n.evaluate(() => __sr.screens.openSound()); await shot(n, 'small-sound'); await n.context().close();
  },
  async portrait() { const p = await open({ viewport: { width: 390, height: 844 } }); await run(p, 1); await shot(p, 'portrait'); await p.context().close(); },
  async hints() { const p = await open({ fresh: true }); await stage(p, 0, 5, 0.5); await p.evaluate(() => { __auto = false; }); await run(p, 0.6); await shot(p, 'hint1'); await p.context().close(); },
  async motion() {
    const p = await open(); await stage(p, 20, 5, 1); await p.evaluate(() => { __auto = false; const r = __sr.input.read; window.__q = []; __sr.input.read = (dt) => { const o = r(dt), c = __q.shift(); if (c) Object.assign(o, c); o.firing = true; return o; }; __q.push(...Array(22).fill({ steer: 1 }), ...Array(26).fill({ steer: -1 })); });
    const clip = { x: 262, y: 170, width: 320, height: 210 }; await strip(p, 'move-lane', 9, 0.035, clip); await run(p, 0.6); await p.evaluate(() => { __q.push({ jump: true }); }); await strip(p, 'move-jump', 12, 0.08, clip); await p.evaluate(() => { __q.push({ harpoon: true }); }); await strip(p, 'move-reload', 9, 0.12, clip); await p.context().close();
  },
  async foes() { const p = await open(); await stage(p, 96, 8, 1); await p.evaluate(() => { __cease = true; }); for (const [k, c] of [['scuttler', "v.enemies.some(e=>e.kind==='scuttler'&&e.tell>.05)"], ['roller', "v.enemies.some(e=>e.kind==='roller'&&e.z<45)"], ['kite', "v.enemies.some(e=>e.kind==='kite'&&e.tell>.05)"], ['kills', "v.enemies.some(e=>e.kind==='roller'&&e.z<50)"]]) { console.log(k, await until(p, c, 60)); if (k === 'kills') { await p.evaluate(() => { __cease = false; }); await until(p, '(window.__k0 ??= s.sim.kills) < s.sim.kills', 5); } await strip(p, `foe-${k}`, 9, 0.09, { x: 212, y: 40, width: 420, height: 270 }); } await p.context().close(); const q = await open(); await stage(q, 262, 3, 0); await q.evaluate(() => { __cease = true; }); console.log('hauler', await until(q, "v.enemies.some(e=>e.kind==='hauler'&&e.z<34)", 45)); await strip(q, 'foe-hauler', 6, 0.12, { x: 212, y: 40, width: 420, height: 270 }); await q.context().close(); },
};
for (const [k, f] of Object.entries(jobs)) if (!want.length || want.includes(k)) try { await f(); } catch (e) { problems.push(`${k}: ${e.message}`); }
console.log(problems.length ? `PROBLEMS\n${[...new Set(problems)].join('\n')}` : 'no console errors');
await browser.close(); await server.close();
