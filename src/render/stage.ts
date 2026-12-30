import * as THREE from 'three';
import type { GameEvent, GameView, WorldId } from '../contract';
import { applyPalette, makeNoise, U } from './material';
import { Ground, makeSky } from './backdrop';
import { MAGENTA, paletteFor, TEAL, GOLD } from './palettes';
import { dune, gateAhead, Scenery, smooth } from './scenery';
import { harpoon } from './gunModels';
import { Spring, Vehicle } from './vehicle';
import { Fx, S } from './fx';
import { Foes } from './foes';
import { inHorde } from './horde';
import { Airlift } from './airlift';
import { Chasms } from './chasm';
import { DROP_SPEED, Intro } from './intro';
import { Weather } from './weather';
import { Pace } from './pace';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** pixel ratio cap, scenery density, particle density. Effects go first, sharpness last, and never below 1.5. */
const TIERS = [[2.5, 0.92, 1], [2.5, 0.92, 0.65], [2.5, 0.85, 0.5], [2.2, 0.85, 0.5], [1.85, 0.75, 0.42], [1.5, 0.7, 0.4]] as const;
const GUN_Y = 3, GUN_Z = 2;

export type Shot = 'chase' | 'title';

/** Owns the WebGL canvas. Reads a GameView each frame and never writes to it. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer; readonly camera = new THREE.PerspectiveCamera(50, 2, 0.3, 700);
  private scene = new THREE.Scene(); private sky = makeSky(); private ground = new Ground(); private scenery = new Scenery();
  private fx = new Fx(); private truck = new Vehicle(); private foes = new Foes(harpoon()); private lift = new Airlift(); private chasms = new Chasms(); private weather = new Weather(); private intro: Intro | null = null; private dropped = false; private quake = 0; private skid = 0;
  private tier = 0; private lockTier = false; private pace = new Pace(TIERS.length - 1);
  private slow = 1; private slowFor = 0; private punch = 0; private trauma = 0; private camX = 0; private camY = new Spring(60, 11); private tilt = 0; private fov = 50;
  private slip = 0; private slipV = 0; private wasOver = false; private lastDist = 0; private clock = 0; private flashAt = 3; private camFrom = 1; private shot: Shot = 'title';
  private w = 0; private h = 0;
  private pos = new THREE.Vector3(); private look = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private dust = 0xffffff; private lastDust = new THREE.Color();
  /** fixed camera for close-up pictures: position, target, field of view */
  still: [number, number, number, number, number, number, number] | null = null;
  /** 0..1: how hard hits shake the picture, how much each shot kicks it, how much the road comes through */
  readonly feel = { hits: 0.55, gun: 0.4, road: 0.4 };
  /** crosshair jump in CSS pixels, for looks only: the aim itself never moves */
  get recoil() { return this.kick.x * 9; }
  private kick = new Spring(620, 30); private bump = new Spring(300, 16); private aimCam = new THREE.PerspectiveCamera();
  calm = false; private lastInfo = { calls: 0, tris: 0 };
  /** advance everything but draw nothing (used to skip ahead when staging pictures) */
  dry = false;

  /** The phone took the graphics context away (a call, memory pressure, a long time in the background). */
  lost = false; onLost: (lost: boolean) => void = () => undefined;

  constructor(canvas: HTMLCanvasElement) {
    THREE.ColorManagement.enabled = false;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // colours are already display-ready
    this.renderer.info.autoReset = false;
    U.uNoise.value = makeNoise();
    this.scene.add(this.sky, this.ground.mesh, this.scenery.group, this.truck.root, this.truck.world, this.foes.group, this.lift.group, this.chasms.group, this.fx.group);
    const q = new URLSearchParams(location.search).get('q');
    if (q !== null && TIERS[+q]) { this.tier = +q; this.lockTier = true; }
    this.applyTier(); addEventListener('resize', () => this.resize());
    // three.js rebuilds its own buffers on the next draw; we only need to stop drawing meanwhile
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.onLost(true); });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.pace.rest(4); this.h = 0; this.resize(); this.onLost(false); });
    // every world compiled up front, so no gate ever hitches
    this.renderer.compile(this.scene, this.camera);
  }
  get info() { return { ...this.lastInfo, tier: this.tier, ms: this.pace.median, ratio: this.renderer.getPixelRatio() }; }

  private applyTier() { this.fx.density = TIERS[this.tier]![2] * (this.calm ? 0.7 : 1); this.resize(); }
  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const ratio = Math.min(devicePixelRatio || 1, TIERS[this.tier]![0]);
    if (ratio !== this.renderer.getPixelRatio() || w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); }
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  /** Back to a clean road: new run, or returning to the title. */
  reset() { this.lift.reset(); this.endIntro(); this.dropped = false; this.quake = 0; this.skid = 0; this.fx.clear(); this.truck.reset(); this.foes.reset(); this.slip = this.slipV = 0; this.wasOver = false; this.trauma = 0; this.loom = this.wasSwarm = 0; this.rising = false; this.slowFor = 0; this.slow = 1; this.lastDist = 0; }
  /** 0..1, how far gone the helicopter is */
  get alarm() { return this.lift.alarm; }
  private endIntro() { this.intro?.dispose(); this.intro = null; }
  setShot(s: Shot) { if (s !== this.shot) { this.shot = s; this.camFrom = 0; } }

  events(list: readonly GameEvent[], v: GameView) {
    const fx = this.fx, sk = this.truck, d = this.dust;
    for (const e of list) switch (e.type) {
      case 'jump': sk.onJump(); if (v.lift < 0.5) fx.dust(5, v.skiff.x, 0.3, 2, d, 1.4, 3); break;
      case 'land': if (v.lift > 0.5) break; this.bump.v -= 5; sk.onLand(fx, d); this.shake(0.16); this.camY.v -= 2.4; break;
      case 'swerve': if (v.lift < 0.5) fx.dust(6, v.skiff.x - e.dir * 1.5, 0.2, 2, d, 1.3, 2.6); break;
      case 'shieldOn': this.punch = Math.max(this.punch, 0.3); break;
      case 'smash': this.foes.smash(e.x, e.y, e.z, fx, d); sk.onShieldHit(e.x, e.y, -2.6, fx); this.shake(0.4); this.freeze(0.09, 0.15); break;
      case 'shot': {
        this.kick.v += 26; sk.onShot(fx); const m = sk.muzzle; if (e.hit) e.ty += this.foes.horde.offsetAt(e.tx, e.tz); fx.tracer(m.x, m.y, m.z, e.tx, e.ty, -e.tz);
        if (e.hit) { fx.sparks(3, e.tx + rnd(-0.4, 0.4), e.ty + rnd(-0.4, 0.4), -e.tz + 0.8, 0xffe08a, 8, 0.3); fx.emit(S.star, e.tx, e.ty, -e.tz + 1, 0, 0, 0, 0.08, 1.5, 0.8, 0xfff0c0, 1, 1, 0); }
        break;
      }
      case 'rocketLaunch': this.shake(0.08); break;
      case 'rocketDown': this.foes.rocketDown(e.x, e.y, e.z, fx); this.shake(0.2); break;
      case 'rocketImpact': { const near = Math.abs(v.skiff.x - e.x), block = v.skiff.shield > 0 && near < 2.7; this.foes.rocketLand(e.x, block, fx, d); if (block) sk.onShieldHit(e.x, 1 + v.skiff.y, -1, fx); this.shake(near < 5 ? 0.55 : 0.35); this.bump.v += 5; break; }
      case 'harpoonFire': this.kick.v += 120; sk.onHarpoon(fx); this.shake(0.3); this.punch = Math.max(this.punch, 0.4); break;
      case 'explosion': fx.blast(e.x, e.y, -e.z, e.big, d); this.shake(e.big ? 0.5 : 0.16); if (e.big) this.punch = Math.max(this.punch, 0.8); break;
      case 'kill':
        this.foes.kill(e.kind, e.x, e.y, e.z, fx, d, v.lift > 0.5);
        if (e.kind === 'hauler') this.freeze(0.35, 0.25); else if (e.kind === 'moth') { this.freeze(1.1, 0.3); sk.onBossDown(); this.shake(0.8); } else if (!inHorde(e.kind)) this.freeze(0.05, 0.2); // a swarm dies too often to pause for each
        break;
      case 'hullHit': {
        const h = this.foes.horde.entry(v, e.fromX), small = e.amount < 20; this.from = Math.atan2(-h.dx, h.dz); this.felt++;
        if (small) { // a chip: sparks off the side it came from, and the body rocks away
          const x = v.skiff.x + h.x, y = h.y + v.skiff.y; sk.onChip(h.dx); this.shake(0.13); this.bump.v += 1.5; fx.emit(S.star, x, y, h.z, 0, 0, 0, 0.09, 0.7, 1.3, 0xffe0f0, 1, 1, 0);
          for (let i = 0; i < 9 * (0.4 + 0.6 * fx.density); i++) fx.emit(S.streak, x, y, h.z, -h.dx * rnd(2, 9) + rnd(-4, 4), rnd(1, 7), -h.dz * rnd(1, 6) + rnd(-3, 3), rnd(0.18, 0.42), 0.075, 0.03, i % 3 ? 0xffc36a : 0xff8acb, 1, 1, 0.3, 16, 1.2, 5); fx.dust(1, x, y, h.z, d, 0.6, 1); break;
        }
        this.bump.v += 8; sk.onHit(fx, d); this.shake(0.85); this.freeze(0.16, 0.12); fx.emit(S.star, v.skiff.x, 1.1, -2.4, 0, 0, 0, 0.12, 1.6, 2.4, 0xffd9a0, 0.9, 1, 0); break;
      }
      case 'healFull': fx.emit(S.flatRing, v.skiff.x, 0.12 + v.skiff.y, 0, 0, 0, 0, 0.5, 1, 4, TEAL, 0.5, 1, 0); fx.sparks(9, v.skiff.x, 1.5 + v.skiff.y, 0, TEAL, 6, 0); break;
      case 'pickup': { const c = e.kind === 'core' || e.kind === 'overdrive' || e.kind === 'repair' ? GOLD : TEAL; fx.emit(S.flatGlow, v.skiff.x, 0.1 + v.skiff.y, 0, 0, 0, 0, 0.35, 1.6, 3, c, 0.7, 1, 0); fx.sparks(12, v.skiff.x, 1.6 + v.skiff.y, -1, c, 7, 0); break; }
      case 'nearMiss': for (let s = -1; s <= 1; s += 2) fx.emit(S.streak, v.skiff.x + s * 2, 1.4, -2, s * 1.5, 0.4, 24, 0.3, 0.09, 0.03, 0xffffff, 0.9, 1, 0, 0, 0, 14); if (v.lift < 0.5) fx.dust(4, v.skiff.x, 0.3, 2.2, d, 1.5, 3); break;
      case 'strikeImpact': { const x = e.x, block = v.skiff.shield > 0 && Math.abs(v.skiff.x - x) < 3.05; this.foes.fire(x, block); if (block) sk.onShieldHit(x, 1.6 + v.skiff.y, -2.1, fx, true); fx.emit(S.flatRing, x, 0.15, 0, 0, 0, 0, 0.5, 0.6, 6, MAGENTA, 1, 1, 1); fx.emit(S.star, x, 0.8, 0, 0, 0, 0, 0.16, 4, 6, 0xffd0ee, 1, 1, 0.5); fx.sparks(12, x, 0.5, 0, 0xff7ac8, 12); fx.dust(6, x, 0.4, 0, d, 2, 5, 0.6); this.shake(0.35); break; }
      case 'quakeWarn': this.quake = 1.6; fx.dust(8, v.skiff.x, 0.2, -9, d, 2.4, 2, 0.5); break;
      case 'chasmClear': fx.sparks(8, v.skiff.x, 0.3, 3, 0xff9a4a, 7, 1); this.punch = Math.max(this.punch, 0.35); break;
      case 'lavaHit': sk.onLava(fx); this.shake(0.9); this.freeze(0.22, 0.15); fx.emit(S.glow, v.skiff.x, 0.4, -1, 0, 0, 0, 0.35, 2, 5, 0xff7a24, 0.9, 1, 0.3); fx.sparks(24, v.skiff.x, 0.6, -1, 0xffb040, 15, 0.7); break;
      case 'hookOn': this.shake(0.25); break;
      case 'heliDown': this.lift.hit(); this.shake(0.6); fx.blast(v.skiff.x, 14, 5, true, d); break;
      case 'crashLand': this.touchdown(v, 1); this.skid = 1; break;
      case 'bossSpawn': this.shake(0.4); break;
      case 'gameOver': this.freeze(0.8, 0.22); this.shake(1); fx.blast(v.skiff.x, 1.6, 1.5, true, d); break;
      default: break;
    }
  }
  /** The truck comes down hard: used by the airdrop and the helicopter crash. */
  private touchdown(v: GameView, k: number) {
    const fx = this.fx, x = v.skiff.x; this.truck.onLand(fx, this.dust); this.truck.onLand(fx, this.dust); this.shake(0.95 * k); this.camY.v -= 5; fx.emit(S.flatRing, x, 0.12, 0, 0, 0, 0, 0.5, 1, 11, 0xfff4e0, 0.22, 0.4, 1); fx.sparks(22, x, 0.4, 1, 0xffd27a, 12, 0.8);
    for (let i = 0; i < 22 * (0.4 + 0.6 * fx.density); i++) { const a = i / 22 * 6.283; fx.emit(S.dust, x + Math.cos(a) * 1.6, 0.35, Math.sin(a) * 2.2, Math.cos(a) * rnd(6, 11), rnd(0.4, 1.6), Math.sin(a) * rnd(6, 11), rnd(0.8, 1.4), 0.7, rnd(2.2, 3.6), this.dust, 0.62, 0, 0.9, 0.3, 1.9); }
  }
  /** A sample knock, when the setting changes. */
  knock() { this.shake(0.7); this.bump.v += 6; }
  private shake(k: number) { this.trauma = Math.min(1, this.trauma + k); }
  /** Impact pause for effects and flourishes only. The road, the foes and the game clock never slow. */
  private freeze(sec: number, rate: number) { if (sec > this.slowFor) { this.slowFor = sec; this.slow = Math.min(this.slow, this.calm ? 0.6 : rate); } }

  /** `running` is false while paused, so every idle motion stops too. */
  render(v: GameView, dt: number, running: boolean, drop: number | null = null) {
    this.quality(dt, v);
    dt = Math.min(dt, 0.05); const live = running ? dt : 0;
    this.slowFor = Math.max(0, this.slowFor - dt); if (this.slowFor <= 0) this.slow += (1 - this.slow) * Math.min(1, dt * 9);
    const fxDt = live * this.slow; U.uTime.value += fxDt; this.clock += live;

    // the sim stops dead on the last hit; let the wreck roll out instead
    if (v.over && !this.wasOver) { this.slipV = v.speed * 0.85; this.wasOver = true; }
    if (v.over) { this.slip += this.slipV * live; this.slipV *= Math.exp(-live * 1.5); }
    // the airdrop runs the road backwards from touchdown, so the first metre of play joins on exactly
    if (drop !== null && drop > 0) { if (!this.intro) { this.intro = new Intro(); this.scene.add(this.intro.group); } this.slip = -DROP_SPEED * drop; }
    else if (this.intro) { this.slip = 0; if (!this.dropped) { this.dropped = true; this.touchdown(v, 1); } this.endIntro(); }
    const intro = this.intro, dist = v.distance + this.slip, scroll = Math.max(0, Math.min(6, dist - this.lastDist)); this.lastDist = dist;
    const speed = v.over ? this.slipV : live > 0 ? v.speed : 0, height = intro ? intro.pose(drop!, this.truck, this.calm) : (this.lift.hang(v, live, this.truck, this.calm), 0);
    U.uRoad.value = dist;

    const a = paletteFor(v.world, v.worldLoop), b = paletteFor(v.nextWorld, v.worldLoop + (v.nextWorld === 'salt' && v.world !== 'salt' ? 1 : 0));
    applyPalette(a, b, smooth(0.44, 0.68, v.worldBlend));
    this.lastDust.copy(a.dust).lerp(b.dust, smooth(0.5, 0.6, v.worldBlend)); this.dust = Math.round(this.lastDust.r * 255) << 16 | Math.round(this.lastDust.g * 255) << 8 | Math.round(this.lastDust.b * 255);
    U.uBend.value.x = Math.sin(dist * 0.0031) * 0.00034;
    this.lightning(v.worldBlend > 0.55 ? v.nextWorld : v.world, live);

    const show = !intro || intro.showGround; this.ground.mesh.visible = this.scenery.group.visible = this.foes.group.visible = this.chasms.group.visible = show;
    if (intro && intro.dark > 0) { const k = 1 - intro.dark * 0.72; U.uAmbHi.value.multiplyScalar(k); U.uAmbLo.value.multiplyScalar(k); U.uKey.value.multiplyScalar(1 - intro.dark * 0.85); }
    const fx = this.fx; fx.begin();
    this.ground.update(v, a, b, this.calm ? 0 : smooth(18, 40, speed)); if (show) this.scenery.update(v, dist, a, b, TIERS[this.tier]![1]);
    this.truck.update(v, live, this.slow, dist, speed, fx, this.dust, this.calm ? 0.5 : 1);
    const g = gateAhead(v), under = v.lift > 0.5, detail = TIERS[this.tier]![1];
    this.foes.update(v, fxDt, this.slip, scroll, fx, this.dust, (x, z) => { if (under) return 0; const past = g > -100 && z > g + 15, at = Math.abs(x) < 8.2 ? 0 : dune(x, dist + z, past ? b.dune : a.dune); return Math.max(at, at * 0.6 + this.scenery.top(past ? v.nextWorld : v.world, dist, x, z, detail)); }); if (show && !intro) this.horizon(v, live, fx);
    const w = v.worldBlend > 0.55 ? v.nextWorld : v.world; this.chasms.update(v, this.slip, fxDt, fx, this.ground, this.calm);
    if (intro) { intro.draw(drop!, v, this.truck, fxDt, fx, this.calm); if (drop! < 0.16 && !this.dropped) { this.dropped = true; this.touchdown(v, 1); } } else { this.lift.draw(v, fxDt, this.truck, fx, this.dust, scroll); if (this.shot === 'chase' && !v.over && !this.calm) this.rush = this.weather.streaks(v, speed, live, fx, U.uTime.value); }
    if (!intro || this.dropped) this.weather.plume(v, w, live, speed, fx, this.dust, this.calm); if (show) this.weather.ambient(v, dist, fx, live);
    if (this.quake > 0) { this.quake -= live; if (!this.calm) this.trauma = Math.max(this.trauma, 0.34 * Math.min(1, this.quake)); if (Math.random() < live * 40 * fx.density) fx.dust(1, rnd(-7, 7), 0.12, rnd(-34, 0), this.dust, 0.9, 1.4, 0.4); }
    if (this.skid > 0) { this.skid -= live; for (const s of [-1, 1]) if (Math.random() < 0.7) fx.emit(S.streak, v.skiff.x + s * 0.7, 0.15, 1.5, s * rnd(0, 3), rnd(1, 4), rnd(-2, 4), 0.4, 0.06, 0.02, 0xffc060, 1, 1, 0.8, 12, 0, 8); fx.dust(1, v.skiff.x, 0.2, 2, this.dust, 1.6, 3, 0.5); }
    fx.end(fxDt, scroll, this.dust);
    this.frame(v, dt, speed, drop, height);
    if (!this.dry && !this.lost) this.truck.shadow.render(this.renderer, v.skiff.x, v.skiff.y);
    if (!this.dry && !this.lost) this.renderer.render(this.scene, this.camera);
    this.lastInfo.calls = this.renderer.info.render.calls; this.lastInfo.tris = this.renderer.info.render.triangles; this.renderer.info.reset();
  }

  private lightning(w: WorldId, dt: number) {
    U.uFlash.value *= Math.exp(-dt * 7);
    if (w !== 'glass' || dt === 0) return;
    this.flashAt -= dt;
    if (this.flashAt > 0) return;
    const again = Math.random() < 0.45; this.flashAt = again ? 0.11 : rnd(2.4, 6.5);
    const x = rnd(-1, 1); U.uFlashDir.value.set(x, 0.45, -0.8).normalize(); U.uFlash.value = this.calm ? 0.3 : again ? 0.65 : 1;
    // the bolt itself: a jagged run of streaks a long way off
    let px = x * 95 + (x < 0 ? -30 : 30), py = 66; const z = -165;
    for (let i = 0; i < 11; i++) { const nx = px + rnd(-9, 9), ny = py - rnd(6, 9), l = Math.hypot(nx - px, ny - py); this.fx.emit(S.glow, (px + nx) / 2, (py + ny) / 2, z, 0, 0, 0, 0.2, 1.0, 0.7, 0xd8fbff, 1, 1, 0, 0, 0, l * 0.75, 0, Math.atan2(ny - py, nx - px)); px = nx; py = ny; }
  }

  private rush = 0; private loom = 0; private wasSwarm = 0; private rising = false;
  /** Which way the last hit came from, 0 = dead ahead, + = right; `felt` counts hits so the HUD notices each one. */
  from = 0; felt = 0;
  /** 0..1 while a swarm is on its way: dust on the horizon, a tremor, a rumble. */
  get dread() { return this.loom; }
  /** Drawn height of an enemy above where the sim has it, for the crosshair. */
  offset(id: number) { return this.foes.horde.offset(id); }

  /** The next swarm shows first as a line of dust along the horizon, thin where the road runs through it. */
  private horizon(v: GameView, dt: number, fx: Fx) {
    if (dt > 0 && v.swarm !== this.wasSwarm) { this.rising = v.swarm > this.wasSwarm; this.wasSwarm = v.swarm; }
    const to = v.over || v.worldBlend > 0 ? 0 : this.rising && v.swarm > 0 && v.swarm < 1 ? 0.55 + 0.45 * Math.sin(v.swarm * Math.PI) : v.swarm * 0.3; this.loom += (to - this.loom) * Math.min(1, dt * 1.5); const k = this.loom; if (k < 0.03) return;
    if (!this.calm && this.rising && dt > 0) this.trauma = Math.max(this.trauma, 0.17 * k);
    // a shade darker than the haze behind it, or it would vanish into the sky
    const t = U.uTime.value, sky = v.lift > 0.5, d = this.dust, tone = Math.round((d >> 16 & 255) * 0.66) << 16 | Math.round((d >> 8 & 255) * 0.6) << 8 | Math.round((d & 255) * 0.56); for (let i = 0; i < 18; i++) { const x = (i - 8.5) * 8.4, road = smooth(5, 26, Math.abs(x)), h = (0.35 + 0.65 * road) * (0.8 + 0.3 * Math.sin(i * 2.1 + t * 0.6)); fx.now(sky ? S.puff : S.dust, x + Math.sin(t * 0.5 + i) * 2, (sky ? -3 : 1.6) + h * (2 + k * 3), -104 - (i % 3) * 7, 4 + h * (3 + 5 * k), tone, k * (0.12 + 0.85 * road), 0, t * 0.25 + i); }
  }

  private frame(v: GameView, dt: number, speed: number, drop: number | null, height: number) {
    const c = this.camera, x = v.skiff.x, y = v.skiff.y; this.camFrom = Math.min(1, this.camFrom + dt / 1.6);
    this.camX += (x - this.camX) * Math.min(1, dt * 7.5); this.trauma = Math.max(0, this.trauma - dt * 1.7); this.punch *= Math.exp(-dt * 6);
    const wide = Math.max(Math.tan(25 * Math.PI / 180), 0.86 / c.aspect), t = this.clock;
    let fov = Math.atan(wide) * 360 / Math.PI;
    if (this.shot === 'chase') {
      const lift = this.camY.step(y * 0.34, dt), sway = this.calm ? 0 : 1, fast = this.calm ? 0 : smooth(18, 40, speed), air = Math.sin(v.lift * Math.PI);
      this.pos.set(this.camX * 0.62 + Math.sin(t * 0.5) * 0.12 * sway, 6.35 + lift + Math.sin(t * 0.83) * 0.07 * sway - fast * 0.95, 10.6 - fast * 0.55);
      this.tilt += ((v.bossActive ? 1 : 0) - this.tilt) * Math.min(1, dt * 1.4); // look up at the moth
      this.look.set(this.camX * 0.7, 1.25 + lift * 0.7 + this.tilt * 2.15 - fast * 0.35, -13); if (air > 0.01) { const py = this.truck.pose.y; this.pos.y += air * 0.6 + py * 0.72; this.pos.z += air * 7.5; this.look.y += air * 3.6 + py * 0.8; }
      fov += (this.calm ? 0 : 13) * smooth(18, 40, speed) + this.rush * 2.5 - this.punch * (this.calm ? 0 : 5);
      if (v.over) { const k = smooth(0, 1, Math.min(1, this.slip / 22)); this.a.set(x + 6.4, 3.0, 7.2); this.b.set(x - 4.6, 1.5, 0.6); this.pos.lerp(this.a, k); this.look.lerp(this.b, k); }
    } else {
      // three slow title shots on a loop, always leaving the left third for the wordmark
      const n = Math.floor(t / 9) % 3, k = (t % 9) / 9;
      if (n === 0) { this.pos.set(4.6 - k * 1.4, 1.7 + k * 0.5, -8.2 + k * 0.8); this.look.set(2.3, 1.75, 0); }
      else if (n === 1) { this.pos.set(7.6, 2.2 + k * 1.2, 5.6 - k * 2.6); this.look.set(-2.4, 2.1, 2.5); }
      else { this.pos.set(2.0 + k * 0.8, 3.7 - k * 0.4, 9.6 - k * 1.2); this.look.set(-6.4, 3.1, -8); }
      fov = 46;
    }
    if (drop !== null && this.intro) { this.camFrom = 1; this.intro.camera(drop, height, this.pos, this.look, this.calm); if (drop > 5) fov += 12; }
    if (this.camFrom < 1 && this.shot === 'chase') { const k = smooth(0, 1, this.camFrom); this.a.set(7.5, 2.6, 4.5); this.b.set(0, 1.8, -1); this.pos.lerpVectors(this.a, this.pos, k); this.look.lerpVectors(this.b, this.look, k); }
    this.fov += (fov - this.fov) * Math.min(1, dt * 8); if (this.camFrom < 0.1) this.fov = fov;
    if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); }
    if (this.still) { const q = this.still; this.pos.set(q[0], q[1], q[2]); this.look.set(q[3], q[4], q[5]); c.fov = this.fov = q[6]; c.updateProjectionMatrix(); this.trauma = 0; }
    c.position.copy(this.pos); c.up.set(0, 1, 0); c.lookAt(this.look);
    // aiming is worked out from here, before anything shakes
    c.updateMatrixWorld(); const m = this.aimCam; m.position.copy(c.position); m.matrixWorld.copy(c.matrixWorld); m.matrixWorldInverse.copy(c.matrixWorldInverse); m.projectionMatrix.copy(c.projectionMatrix); m.projectionMatrixInverse.copy(c.projectionMatrixInverse);
    const kick = this.kick.step(0, dt), bump = this.bump.step(0, dt), f = this.feel;
    if (this.shot === 'chase' && !this.still && drop === null) {
      const road = f.road * (v.over || v.skiff.y > 0.05 ? 0 : 1 - v.lift) * (dt > 0 ? smooth(8, 40, speed) : 0) * 0.02;
      c.position.z += kick * 0.055 * f.gun; c.rotateX(kick * 0.0032 * f.gun); c.position.y += bump * 0.3 * f.road + (Math.sin(t * 83) + Math.sin(t * 57 + 1) * 0.8) * road; c.position.x += Math.sin(t * 71 + 2) * road * 0.8;
    }
    if (f.hits > 0) { const k = this.trauma * this.trauma * f.hits; c.position.x += Math.sin(t * 61) * 0.28 * k; c.position.y += Math.sin(t * 73 + 1) * 0.24 * k; c.rotateZ(Math.sin(t * 53 + 2) * 0.028 * k - (this.shot === 'chase' && !v.over ? (x - this.camX) * 0.006 : 0)); }
    c.updateMatrixWorld();
  }

  /** Where the barrel points, in CSS pixels, following the same curve as the road. */
  reticle(v: GameView, yaw: number, pitch: number, out: { x: number; y: number }) {
    let far = 55; const id = v.gun.lockedTarget; if (id !== null) for (const e of v.enemies) if (e.id === id) far = Math.max(10, Math.hypot(e.x - v.skiff.x, e.z + GUN_Z));
    const cp = Math.cos(pitch); this.toScreen(v.skiff.x + Math.sin(yaw) * cp * far, GUN_Y + Math.sin(pitch) * far, Math.cos(yaw) * cp * far - GUN_Z, out);
  }
  /** Contract coordinates to CSS pixels. */
  toScreen(x: number, y: number, z: number, out: { x: number; y: number }) {
    const q = Math.max(0, z), p = this.a.set(x + U.uBend.value.x * q * q, y - U.uBend.value.y * q * q, -z).project(this.aimCam);
    out.x = (p.x * 0.5 + 0.5) * innerWidth; out.y = (0.5 - p.y * 0.5) * innerHeight;
  }
  /** Inverse of `reticle` for the mouse. */
  aimAt(px: number, py: number, v: GameView, out: { yaw: number; pitch: number }) {
    const c = this.aimCam, d = this.a.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, 0.5).unproject(c).sub(c.position).normalize(), far = 55, k = far / Math.max(0.2, -d.z);
    const x = c.position.x + d.x * k - U.uBend.value.x * far * far - v.skiff.x, y = c.position.y + d.y * k + U.uBend.value.y * far * far - GUN_Y, z = far - c.position.z + GUN_Z;
    out.yaw = Math.atan2(x, z); out.pitch = Math.atan2(y, Math.hypot(x, z));
  }

  private quality(dt: number, v: GameView) {
    if (this.lockTier) return;
    // building a gate's far side or changing camera is a hitch, not a slow phone
    if ((v.worldBlend > 0.3 && v.worldBlend < 0.75) || this.camFrom < 1) { this.pace.rest(1); return; }
    const t = this.pace.frame(dt); if (t !== this.tier) { this.tier = t; this.applyTier(); }
  }
}
