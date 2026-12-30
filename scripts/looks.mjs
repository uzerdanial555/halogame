// Made-up moments for looks that are rare in play: close-ups, enemies, lasers, chasms, the airdrop. Used by shots.mjs.
export default function looks({ open, shot, out, W, H }) {
  /** `set` runs in the page as (v, t) before each drawn step. */
  const fake = (p, world, set = '', sec = 1.5, ev = [], drop = null) => p.evaluate(async ([world, set, sec, ev, drop]) => {
    const { Idle } = await import('/src/render/idle.ts'); __sr.stage.reset(); __sr.stage.still = null; __sr.stage.setShot('chase'); __sr.stage.camFrom = 1; __sr.stage.camX = 0; const v = new Idle().view, at = { salt: 20, fungal: 80, sky: 140, glass: 200, mills: 260 }[world], next = { salt: 'fungal', fungal: 'sky', sky: 'glass', glass: 'mills', mills: 'salt' }[world];
    Object.assign(v, { world, nextWorld: next, time: at, distance: at * 22, speed: 24, harpoons: 2, lift: world === 'sky' ? 1 : 0 }); document.querySelectorAll('.screen').forEach((e) => { e.hidden = true; });
    const S = { v, t: 0, set: new Function('v', 't', set), ev, drop }; window.__f = S;
    window.__tick = (dt) => { S.t += dt; if (S.drop === null) { v.time += dt; v.distance += v.speed * dt; } else S.drop = Math.max(0, S.drop - dt); S.set(v, S.t); const now = S.ev.filter((x) => x.at <= S.t); S.ev = S.ev.filter((x) => x.at > S.t); __sr.view(v, now, dt, S.drop || null); if (S.drop === 0) S.drop = null; };
    window.__go = (sec, fps = 60) => { __sr.stage.dry = true; for (let i = 0; i < Math.round(sec * fps); i++) __tick(1 / fps); __sr.stage.dry = false; __tick(1 / 240); }; __go(sec);
  }, [world, set, sec, ev, drop]);
  const go = (p, sec) => p.evaluate((s) => __go(s), sec);
  const cam = (p, c) => p.evaluate((c) => { __sr.stage.still = c; __tick(1 / 240); __tick(1 / 240); document.getElementById('hud').style.visibility = c ? 'hidden' : ''; }, c);
  async function sheet(p, name, pics, cols, w, h) { const q = await p.context().newPage(); await q.setViewportSize({ width: Math.round(w * cols), height: Math.round(h * Math.ceil(pics.length / cols)) }); await q.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${cols},1fr)}img{width:100%;display:block}</style>${pics.map((x) => `<img src="data:image/png;base64,${x}">`).join('')}`); await q.waitForTimeout(150); await q.screenshot({ path: `${out}${name}.png`, scale: 'css' }); await q.close(); console.log(name, JSON.stringify(await p.evaluate(() => __sr.stage.info))); }
  const snap = async (p, clip = { x: 0, y: 0, width: W, height: H }) => (await p.screenshot({ clip, scale: 'css' })).toString('base64');
  async function reel(p, name, frames, gap, cols = 3) { const pics = []; for (let i = 0; i < frames; i++) { pics.push(await snap(p)); await go(p, gap); } await sheet(p, name, pics, cols, W, H); }
  const foe = (kind, x, y, z, o = '') => `{id:6,kind:'${kind}',x:${x},y:${y},z:${z},hp:10,maxHp:10,tell:0,tellDir:0,sinceHit:9,air:false,${o}}`, thing = (kind, lane, z, o = '') => `{id:3,kind:'${kind}',x:${lane * 4},width:3.4,z:${z},length:0,open:0,group:0,air:false,${o}}`;
  const piece = (lanes, z, warn = 0.2) => `v.obstacles=[${lanes.map((l) => `{id:${40 + l},kind:'chasm',x:${l * 4},width:4,z:${z},length:7.7,open:Math.min(1,Math.max(0,(t-${warn})/.8)),group:9,air:false}`).join(',')}];`;
  const arc = (at, len, h = 2.4) => `const j=(t-${at})/${len};v.skiff.y=j>0&&j<1?${4 * h}*j*(1-j):0;v.skiff.vy=j>0&&j<1?${4 * h}*(1-2*j)/${len}:0;`;
  const WORLDS = ['salt', 'fungal', 'sky', 'glass', 'mills'], done = (p) => p.context().close();
  return {
    async truck() { const p = await open(); await fake(p, 'salt', 'v.gun.yaw=0.12;v.gun.pitch=.1;'); for (const [n, c] of [['truck-front', [-3.4, 2.1, -5.2, 0.1, 1.25, -0.2, 38]], ['truck-rear', [3.4, 2.7, 5.6, 0, 1.4, 0.2, 38]], ['truck-side', [-6.4, 1.8, 0.2, 0, 1.35, 0.1, 38]], ['gun', [1.7, 3.1, -0.6, 0.0, 2.4, 0.7, 40]], ['juno-front', [-0.35, 2.15, -1.55, 0.42, 1.85, 0.1, 34]], ['juno-rear', [1.5, 2.6, 1.5, 0.42, 1.85, 0.1, 34]], ['bram-front', [-1.7, 2.9, -0.4, -0.13, 2.45, 1.75, 34]], ['bram-rear', [0.9, 3.0, 3.9, -0.13, 2.3, 1.75, 34]]]) { await cam(p, c); await shot(p, n); } await done(p); },
    async worlds() { const p = await open(); for (const w of WORLDS) { await fake(p, w, '', 2); await shot(p, `w-${w}`); } await done(p); },
    async obstacles() {
      const p = await open(), row = (kind, z) => `...[0,1,2].map(i=>({id:3+i,kind:'${kind}',x:(i-1)*4,width:3.6,z:${z},length:0,open:0,group:0,air:false}))`;
      await fake(p, 'fungal', `v.obstacles=[${row('low', 9)},${row('tall', 22)}]`, 0.5); await shot(p, 'obs-ground');
      await fake(p, 'mills', `v.obstacles=[${thing('crate', 0, 9)},${thing('crate', 1, 14, 'id:4')}];v.pickups=['core','magnet','overdrive','doubleJump','shield','repair'].map((k,i)=>({id:i,kind:k,x:-9+i*2.6,y:1,z:6+(i%2)*2}))`, 0.5); await shot(p, 'obs-crate');
      await fake(p, 'sky', `v.obstacles=[${thing('low', -1, 10, 'air:true')},${thing('tall', 0, 17, 'air:true')},${thing('crate', 1, 10, 'air:true')}];v.enemies=[${foe('scuttler', -4, 1, 22, 'air:true')},${foe('roller', 4, 1, 24, 'air:true')}]`, 0.8); await shot(p, 'obs-air'); await done(p);
    },
    async aliens() { const p = await open(); for (const [n, kind, y, d, o] of [['skitter', 'scuttler', 0.8, 4.6, ''], ['grinder', 'roller', 1.4, 5.6, ''], ['bulwark', 'hauler', 2.4, 11, ''], ['craft-a', 'kite', 6, 8, 'id:1'], ['craft-b', 'kite', 6, 8, 'id:2'], ['darter', 'scuttler', 1.4, 5, 'air:true'], ['spinner', 'roller', 1.4, 6, 'air:true']]) { const pics = []; await fake(p, 'salt', `v.enemies=[${foe(kind, 0, y > 3 ? 6 : 1, 30, o)}]`, 0.6); await cam(p, [d * 0.3, y + d * 0.2, -30 + d, 0, y, -30, 42]); pics.push(await snap(p)); await cam(p, [d * 0.98, y + d * 0.2, -30 + d * 0.15, 0, y, -30, 42]); pics.push(await snap(p)); await sheet(p, `al-${n}`, pics, 1, W, H); } await done(p); },
    /** The swarm's three kinds, two sides and a wind-up each. */
    async horde() {
      const p = await open(); for (const [n, set, cams] of [
        ['mite', `v.enemies=[0,1,2,3,4,5,6].map(i=>(${foe('mite', '0', '0', '0')})).map((e,i)=>Object.assign(e,{id:i*7+1,x:(i%3-1)*1.5+(i>3?.6:0),y:.5+Math.abs(Math.sin(t*9+i))*.3,z:28+i*.8,hp:2,maxHp:2}))`, [[1.4, 1.5, -24.6, 0, 0.6, -30, 40], [3.8, 1.0, -28, 0, 0.6, -30, 40]]],
        ['spitter', `v.enemies=[${foe('spitter', -1.3, 1, 30)},${foe('spitter', 1.3, 1, 30, 'id:7')}];v.enemies[1].tell=Math.min(1,t/.55)*.96`, [[0.6, 2.2, -24.6, 0, 1.5, -30, 40], [4.6, 1.8, -28.4, 0, 1.5, -30, 40]]],
        ['lobber', `v.enemies=[${foe('lobber', -2, 1, 30)},${foe('lobber', 2, 1, 30, 'id:7')}];v.enemies[1].tell=Math.min(1,t/.55)*.96`, [[1.0, 3.2, -23.4, 0, 1.0, -30, 42], [6.6, 2.4, -28, 0, 1.0, -30, 42]]]]) {
        const pics = []; await fake(p, 'salt', 'v.speed=0;' + set, 1.2); for (const c of cams) { await cam(p, c); pics.push(await snap(p)); } await sheet(p, `al-${n}`, pics, 1, W, H);
      }
      await done(p);
    },
    /** What a full screen costs to prepare: script time a frame with 40 enemies and 24 bolts, drawing left out. */
    async cost() {
      const p = await open(); await fake(p, 'mills', "v.swarm=1;v.enemies=Array.from({length:40},(_,i)=>({id:900+i,kind:i<27?'mite':i<37?'spitter':'lobber',x:i<27?Math.sin(i*2.4)*7:(i%2?1:-1)*(8+i%7*2),y:1,z:i<27?8+i*2.3:22+(i*7)%34,hp:9,maxHp:9,tell:(t*.4+i*.13)%1,tellDir:0,sinceHit:9,air:false}));v.bolts=Array.from({length:24},(_,i)=>{const k=(t*.8+i/24)%1;return{id:i,x:Math.sin(i*3)*12*(1-k),y:2,z:30*(1-k),vx:-6,vy:0,vz:-25}});", 1.5);
      await shot(p, 'forty'); console.log('script ms a frame, 40 enemies:', await p.evaluate(() => { __sr.stage.dry = true; const a = []; for (let i = 0; i < 400; i++) { const t = performance.now(); __tick(1 / 60); a.push(performance.now() - t); } __sr.stage.dry = false; a.sort((x, y) => x - y); return `median ${a[200].toFixed(2)}, 95th ${a[380].toFixed(2)}`; })); await done(p);
    },
    /** The bar on the smallest shape with a notch, held at each level long enough to settle, then with less motion asked for. */
    async bar() {
      const pics = []; for (const calm of [false, true]) { const p = await open({ viewport: { width: 776, height: 328 }, reducedMotion: calm ? 'reduce' : 'no-preference' }); await p.addStyleTag({ content: ':root{--l:47px;--r:47px;--b:21px}' }); for (const [h, heal] of calm ? [[12, false], [12, true]] : [[100, false], [44, false], [12, false], [60, true]]) { await fake(p, 'salt', `v.hull=${h};v.healing=${heal}`, 2.05); await p.waitForTimeout(700); pics.push(await snap(p, { x: 0, y: 0, width: 776, height: 328 })); } if (calm) await sheet(p, 'bar', pics, 2, 776, 328); await done(p); }
    },
    /** Every new sound once, listened to by a meter: nothing silent, nothing clipping. */
    async listen() {
      const p = await open(); await p.mouse.click(5, 5); await p.waitForTimeout(400); console.log('loudest sample', JSON.stringify(await p.evaluate(async () => {
        const { Idle } = await import('/src/render/idle.ts'), v = new Idle().view, s = __sr.sound, c = s.ctx, an = c.createAnalyser(); an.fftSize = 2048; s.fx.connect(an); const buf = new Float32Array(2048), out = {}; s.scene('run'); s.mus.gain.value = 0; s.setVolumes({ music: 0, sfx: 0.8, muted: false });
        const hear = async (name, fn, ms = 700) => { let top = 0; const t0 = performance.now(); fn(0); while (performance.now() - t0 < ms) { await new Promise((r) => setTimeout(r, 16)); fn(performance.now() - t0); an.getFloatTimeDomainData(buf); for (const x of buf) top = Math.max(top, Math.abs(x)); } out[name] = +top.toFixed(2); await new Promise((r) => setTimeout(r, 900)); };
        const once = (e) => (t) => { if (!t) s.events([e], v); }, at = { x: -6, y: 1, z: 30 };
        await hear('silence', () => {}); for (const e of [{ type: 'boltFire', ...at }, { type: 'hullHit', hull: 90, amount: 4, fromX: -9 }, { type: 'healStart' }, { type: 'healFull' }, { type: 'waveStart', wave: 1 }, { type: 'waveClear', wave: 1 }, ...['mite', 'spitter', 'lobber'].map((kind) => ({ type: 'kill', kind, ...at, points: 1 }))]) await hear(e.type + (e.kind ?? ''), once(e));
        const w = (d = 0, calm = false) => s.sfx.watch(v, true, d, calm); await hear('rumble', () => w(1), 1500); w(0); v.healing = true; v.hull = 60; await hear('healing', () => w()); v.healing = false; v.hull = 10; await hear('heartbeat', () => w(), 1200); await hear('heartbeat calm', () => w(0, true), 1200); v.hull = 100; await hear('whistle', (t) => { v.bolts = [{ id: 1, x: 2, y: 1, z: 6 - t / 40, vx: 0, vy: 0, vz: -26 }]; w(); }); return out;
      }))); await done(p);
    },
    /** Bolts on their way in from both sides, one landing on each flank, and the bar through a whole hurt and mend. */
    async bolts() {
      const p = await open(), b = (id, x0, z0, t0, tx) => `(()=>{const T=Math.hypot(${z0},${x0 - tx})/26,k=(t-${t0})/T;return k>0&&k<1?[{id:${id},x:${x0}+(${tx - x0})*k,y:2.4-1.2*k,z:${z0}*(1-k),vx:${tx - x0}/T,vy:-1.2/T,vz:-${z0}/T}]:[]})()`;
      const spit = [[1, -12, 26, 0.7], [2, 13, 30, 0.9]], who = spit.map(([id, x, z, at]) => `Object.assign(${foe('spitter', x, 1, z, 'hp:6,maxHp:6')},{id:${id},tell:t<${at}?Math.max(0,1-(${at}-t)/.6):0})`).join(',');
      await fake(p, 'fungal', `v.enemies=[${who}];v.bolts=[${spit.map(([id, x, z, at]) => [0, 1, 2].map((j) => `...${b(id * 10 + j, x, z, at, (j - 1) * 1.9)}`).join(',')).join(',')}];v.hull=t>1.88?92:t>1.79?96:100`, 0.5, [{ type: 'boltFire', x: -12, y: 2.4, z: 26, at: 0.7 }, { type: 'boltFire', x: 13, y: 2.4, z: 30, at: 0.9 }, { type: 'hullHit', hull: 96, amount: 4, fromX: -12, at: 1.79 }, { type: 'hullHit', hull: 92, amount: 4, fromX: 13, at: 2.12 }]); await reel(p, 'bolts', 12, 0.15);
      const pics = []; for (const [h, heal, ev] of [[100, false], [62, false, 34], [38, false, 4], [14, false, 4], [40, true], [80, true]]) { await fake(p, 'mills', `v.hull=t<.5?${heal ? h : Math.min(100, h + (ev ?? 0))}:${h};v.healing=${heal}`, 0.72, ev ? [{ type: 'hullHit', hull: h, amount: ev, fromX: 7, at: 0.5 }] : []); pics.push(await snap(p)); } await sheet(p, 'health', pics, 2, W, H); await done(p);
    },
    async laser() { const p = await open(); await fake(p, 'glass', `v.enemies=[${foe('kite', -3, 9, 34, 'id:1')}];v.enemies[0].tell=t<.5?t*2:0;v.strikes=t>.5&&t<1.8?[{id:1,x:4,width:3.2,progress:Math.min(1,(t-.5)/1.3),fromX:-3,fromY:9,fromZ:34}]:[]`, 0.2, [{ type: 'strikeWarn', x: 4, at: 0.5 }, { type: 'strikeImpact', x: 4, at: 1.8 }]); await reel(p, 'laser', 9, 0.22); await done(p); },
    async shield() {
      const p = await open(), pics = [], close = [3.6, 3.0, -4.6, 0, 1.4, 0, 40]; await fake(p, 'salt', 'v.skiff.shield=t>.3&&t<2.8?2.8-t:0', 0.25, [{ type: 'shieldOn', at: 0.3 }, { type: 'smash', x: 0.4, y: 1.2, z: 1, at: 1.5 }, { type: 'shieldOff', at: 2.8 }]); await cam(p, close); let at = 0.25; for (const t of [0.36, 0.44, 0.52, 1.0, 1.4, 1.54, 1.62, 1.74, 1.9, 2.4, 2.65, 2.85, 2.95, 3.1, 3.3]) { await go(p, t - at); at = t; pics.push(await snap(p)); } await sheet(p, 'shield-close', pics, 3, W, H);
      const w = []; for (const k of WORLDS) { await fake(p, k, 'v.skiff.shield=2', 1.2); w.push(await snap(p)); } await fake(p, 'salt', `v.enemies=[${foe('kite', 3, 9, 34, 'id:2')}];v.skiff.shield=1.6;v.strikes=t<1.2?[{id:1,x:0,width:3.2,progress:Math.min(1,t/1.2),fromX:3,fromY:9,fromZ:34}]:[]`, 1.27, [{ type: 'strikeImpact', x: 0, at: 1.2 }]); w.push(await snap(p)); await sheet(p, 'shield-worlds', w, 2, W, H); await done(p);
    },
    /** A rocket flown in, one shot out of the air, and three widths of every obstacle against the ruler of the road. */
    async rocket() {
      const p = await open(), fly = (t0, T, x0, tx) => `v.rockets=t>${t0}&&t<${t0 + T}?[{id:5,x:${x0}+(${tx}-(${x0}))*(t-${t0})/${T},y:9*(1-(t-${t0})/${T})+Math.sin((t-${t0})/${T}*3.14)*2,z:46*(1-(t-${t0})/${T}),targetX:${tx},radius:1.6,progress:(t-${t0})/${T},sinceHit:9}]:[];`;
      await fake(p, 'salt', fly(0.3, 1.9, -3, 3.4) + `v.enemies=[${foe('kite', -3, 9, 46, 'id:2')}]`, 0.45, [{ type: 'rocketLaunch', x: 3.4, at: 0.3 }, { type: 'rocketImpact', x: 3.4, at: 2.2 }]); await reel(p, 'rocket-land', 12, 0.18);
      await fake(p, 'glass', fly(0.3, 1.9, 4, -1).replace('t<2.1999999999999997', 't<1.4').replace('t<2.2', 't<1.4') + `v.enemies=[${foe('kite', 4, 9, 46, 'id:2')}];v.gun.firing=true`, 1.0, [{ type: 'rocketLaunch', x: -1, at: 0.3 }, { type: 'rocketDown', x: 1.2, y: 5.4, z: 20, at: 1.4 }]); await reel(p, 'rocket-down', 6, 0.15); await done(p);
    },
    async widths() { const p = await open(), at = (kind, id, x, width, z) => `{id:${id},kind:'${kind}',x:${x},width:${width},z:${z},length:0,open:0,group:0,air:false}`; const all = []; ['low', 'tall', 'crate'].forEach((k, j) => [0, 1, 2].forEach((i) => all.push(at(k, 3 + i, [-3.6, 0, 3.9][i], [2, 3.2, 4.2][i], 8 + j * 11)))); await fake(p, 'fungal', `v.obstacles=[${all.join(',')}]`, 0.5); await shot(p, 'widths'); await fake(p, 'mills', `v.obstacles=[${at('low', 3, -1, 9.6, 9)},${at('low', 4, 1, 9.6, 20)},${at('tall', 3, -2, 8, 32)}]`, 0.5); await shot(p, 'widths-long'); await done(p); },
    async anvil() { const p = await open(); await fake(p, 'mills', `v.bossActive=true;v.enemies=t<5.5?[${foe('moth', 0, 13, 55)}]:[];if(v.enemies[0])v.enemies[0].hp=10-Math.max(0,t-2.6)*3.4`, 0.1, [{ type: 'bossSpawn', at: 0 }, { type: 'kill', kind: 'moth', x: 0, y: 13, z: 55, points: 1000, at: 5.5 }]); await reel(p, 'anvil-enter', 6, 0.45, 2); await shot(p, 'anvil'); await cam(p, [16, 10, -26, 0, 13, -57, 44]); await shot(p, 'anvil-close'); await cam(p, null); await go(p, 2.6); await reel(p, 'anvil-death', 9, 0.35); await done(p); },
    async chasm() {
      const p = await open(); for (const [n, w, l] of [['1', 'salt', [1]], ['2', 'glass', [-1, 0]], ['3', 'fungal', [-1, 0, 1]]]) { await fake(p, w, `${piece(l, '15')}`, 2.5); await shot(p, `chasm-${n}`); }
      await fake(p, 'mills', piece([-1, 0, 1], '46-t*24') + arc(1.75, 0.75), 0.05, [{ type: 'quakeWarn', lanes: 3, at: 0 }, { type: 'jump', at: 1.75 }, { type: 'chasmClear', at: 2.4 }, { type: 'land', at: 2.5 }]); await reel(p, 'chasm-jump', 12, 0.23);
      await fake(p, 'salt', piece([-1, 0, 1], '30-t*24', 0) + arc(1.35, 0.8, 2) + 'v.hull=t>1.35?60:100', 1.15, [{ type: 'lavaHit', at: 1.35 }]); await reel(p, 'chasm-lava', 6, 0.16); await done(p);
    },
    async airlift() {
      const p = await open(); await fake(p, 'fungal', "v.time=117+t;v.worldBlend=Math.min(1,t/6);v.lift=Math.min(1,Math.max(0,(t-1)/3.4));if(t>=6){v.world='sky';v.nextWorld='glass';v.worldBlend=0}", 0.6, [{ type: 'hookOn', at: 2 }]); await reel(p, 'air-pickup', 9, 0.6);
      await fake(p, 'sky', 'v.skiff.x=t<1?0:t<1.18?(t-1)/.18*4:4', 0.95, [{ type: 'swerve', dir: 1, at: 1 }]); await reel(p, 'air-swing', 9, 0.12);
      await fake(p, 'sky', arc(0.6, 0.75) + "v.obstacles=[{id:3,kind:'low',x:0,width:3.6,z:24-t*24,length:0,open:0,group:0,air:true}]", 0.55, [{ type: 'jump', at: 0.6 }]); await reel(p, 'air-hoist', 6, 0.14);
      await fake(p, 'sky', 'v.time=177+t;v.worldBlend=Math.min(1,t/6);v.lift=Math.max(0,1-Math.max(0,t-.6)/4.2);', 0.3, [{ type: 'heliDown', at: 0.6 }, { type: 'crashLand', at: 4.8 }]); await reel(p, 'air-crash', 12, 0.45); await done(p);
    },
    async drop() { const p = await open(), pics = []; await fake(p, 'salt', 'if(__f.drop!==null){v.time=0;v.distance=0}v.speed=18', 0.6, [], 8); for (const d of [0, 1.2, 0.6, 0.45, 0.6, 0.8, 1.1, 1.1, 1.05, 0.35, 0.2, 0.6]) { await go(p, d); pics.push(await snap(p)); } await sheet(p, 'drop', pics, 3, W, H); await done(p); },
    async speed() { const p = await open(); for (const w of WORLDS) { const pics = []; for (const s of [18, 30, 40]) { await fake(p, w, `v.speed=${s}`, 2.2); pics.push(await snap(p)); } await sheet(p, `sp-${w}`, pics, 1, W, H); } await done(p); },
    /** Heaviest honest moment in each world, for the budgets. */
    async peak() { const p = await open(); let tris = 0, calls = 0; const mob = `...Array.from({length:35},(_,i)=>({id:900+i,kind:i<24?'mite':i<32?'spitter':'lobber',x:i<24?Math.sin(i*2.4)*7:(i%2?1:-1)*(8+i%7*2),y:1,z:i<24?8+i*2.3:22+(i*7)%34,hp:9,maxHp:9,tell:(t*.4+i*.13)%1,tellDir:0,sinceHit:9,air:v.lift>.5}))`, shots = `v.bolts=Array.from({length:24},(_,i)=>{const k=(t*.8+i/24)%1;return{id:i,x:Math.sin(i*3)*12*(1-k),y:2,z:30*(1-k),vx:-6,vy:0,vz:-25}});`; for (const w of WORLDS) { await fake(p, w, `${shots}v.swarm=1;v.skiff.shield=2;v.gun.firing=true;v.enemies=[${mob},${foe('hauler', 2, 1.8, 40)},${foe('roller', -4, 1, 50)},${foe('kite', 3, 9, 34, 'id:1')},${foe('kite', -3, 9, 34, 'id:2')},${foe('moth', 0, 13, 55)}];v.obstacles=[${thing('tall', -1, 30)},${thing('crate', 0, 45)},${thing('low', 1, 60)}]`, 1); for (let i = 0; i < 25; i++) { await go(p, 0.4); const q = await p.evaluate(() => __sr.stage.info); tris = Math.max(tris, q.tris); calls = Math.max(calls, q.calls); } console.log(w, tris, calls); } await done(p); },
  };
}
