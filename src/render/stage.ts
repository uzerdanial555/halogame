import * as THREE from 'three';
import type { GameEvent, GameView, WorldId } from '../contract';
import { hash } from './build';
import { applyPalette, makeNoise, U } from './material';
import { Ground, makeSky } from './backdrop';
import { MAGENTA, paletteFor, TEAL, GOLD } from './palettes';
import { gateAhead, Scenery, smooth } from './scenery';
import { harpoon } from './vehicleModels';
import { Spring, Vehicle } from './vehicle';
import { Fx, S } from './fx';
import { Foes } from './foes';
import { Pace } from './pace';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** pixel ratio cap, scenery density, particle density. Effects go first, sharpness last, and never below 1.5. */
const TIERS = [[2.5, 1, 1], [2.5, 1, 0.65], [2.5, 0.85, 0.5], [2.2, 0.85, 0.5], [1.85, 0.75, 0.42], [1.5, 0.7, 0.4]] as const;
const GUN_Y = 3, GUN_Z = 2;

export type Shot = 'chase' | 'title';

/** Owns the WebGL canvas. Reads a GameView each frame and never writes to it. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer; readonly camera = new THREE.PerspectiveCamera(50, 2, 0.3, 700);
  private scene = new THREE.Scene(); private sky = makeSky(); private ground = new Ground(); private scenery = new Scenery();
  private fx = new Fx(); private truck = new Vehicle(); private foes = new Foes(harpoon());
  private tier = 0; private lockTier = false; private pace = new Pace(TIERS.length - 1);
  private slow = 1; private slowFor = 0; private punch = 0; private trauma = 0; private camX = 0; private camY = new Spring(60, 11); private tilt = 0; private fov = 50;
  private slip = 0; private slipV = 0; private wasOver = false; private lastDist = 0; private clock = 0; private flashAt = 3; private camFrom = 1; private shot: Shot = 'title';
  private w = 0; private h = 0;
  private pos = new THREE.Vector3(); private look = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private dust = 0xffffff; private lastDust = new THREE.Color();
  calm = false;
  /** advance everything but draw nothing (used to skip ahead when staging pictures) */
  dry = false;

  constructor(canvas: HTMLCanvasElement) {
    THREE.ColorManagement.enabled = false;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // colours are already display-ready
    this.renderer.info.autoReset = true;
    U.uNoise.value = makeNoise();
    this.scene.add(this.sky, this.ground.mesh, this.scenery.group, this.truck.root, this.truck.world, this.foes.group, this.fx.group);
    const q = new URLSearchParams(location.search).get('q');
    if (q !== null && TIERS[+q]) { this.tier = +q; this.lockTier = true; }
    this.applyTier(); addEventListener('resize', () => this.resize());
    // every world compiled up front, so no gate ever hitches
    this.renderer.compile(this.scene, this.camera);
  }
  get info() { return { calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles, tier: this.tier, ms: this.pace.median, ratio: this.renderer.getPixelRatio() }; }

  private applyTier() { this.fx.density = TIERS[this.tier]![2] * (this.calm ? 0.7 : 1); this.resize(); }
  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const ratio = Math.min(devicePixelRatio || 1, TIERS[this.tier]![0]);
    if (ratio !== this.renderer.getPixelRatio() || w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); }
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  /** Back to a clean road: new run, or returning to the title. */
  reset() { this.fx.clear(); this.truck.reset(); this.foes.reset(); this.slip = this.slipV = 0; this.wasOver = false; this.trauma = 0; this.slowFor = 0; this.slow = 1; this.lastDist = 0; }
  setShot(s: Shot) { if (s !== this.shot) { this.shot = s; this.camFrom = 0; } }

  events(list: readonly GameEvent[], v: GameView) {
    const fx = this.fx, sk = this.truck, d = this.dust;
    for (const e of list) switch (e.type) {
      case 'jump': sk.onJump(); fx.dust(5, v.skiff.x, 0.3, 2, d, 1.4, 3); break;
      case 'land': sk.onLand(fx, d); this.shake(0.16); this.camY.v -= 2.4; break;
      case 'laneChange': fx.dust(4, v.skiff.x - e.dir * 1.4, 0.2, 2, d, 1.2, 2.4); break;
      case 'shieldOn': fx.emit(S.ring, v.skiff.x, 1.4, 0, 0, 0, 0, 0.4, 1, 5, TEAL, 0.9, 1, 0); this.punch = Math.max(this.punch, 0.3); break;
      case 'smash': this.foes.smash(e.x, e.y, e.z, fx, d); sk.onShieldHit(e.x, e.y, -2.6); this.shake(0.4); this.freeze(0.09, 0.15); break;
      case 'shot': {
        sk.onShot(fx); const m = sk.muzzle; fx.tracer(m.x, m.y, m.z, e.tx, e.ty, -e.tz);
        if (e.hit) { fx.sparks(3, e.tx + rnd(-0.4, 0.4), e.ty + rnd(-0.4, 0.4), -e.tz + 0.8, 0xffe08a, 8, 0.3); fx.emit(S.star, e.tx, e.ty, -e.tz + 1, 0, 0, 0, 0.08, 1.5, 0.8, 0xfff0c0, 1, 1, 0); }
        break;
      }
      case 'overheat': fx.dust(6, sk.muzzle.x, sk.muzzle.y, sk.muzzle.z + 0.6, 0xf0e6da, 0.9, 2.2, 0.6); break;
      case 'harpoonFire': sk.onHarpoon(fx); this.shake(0.3); this.punch = Math.max(this.punch, 0.4); break;
      case 'explosion': fx.blast(e.x, e.y, -e.z, e.big, d); this.shake(e.big ? 0.5 : 0.16); if (e.big) this.punch = Math.max(this.punch, 0.8); break;
      case 'kill':
        this.foes.kill(e.kind, e.x, e.y, e.z, fx, d);
        if (e.kind === 'hauler') this.freeze(0.35, 0.25); else if (e.kind === 'moth') { this.freeze(1.1, 0.3); sk.onBossDown(); this.shake(0.8); } else this.freeze(0.05, 0.2);
        break;
      case 'hullHit': sk.onHit(fx, d); this.shake(0.85); this.freeze(0.16, 0.12); fx.emit(S.ring, v.skiff.x, 1.2, -1.5, 0, 0, 0, 0.3, 0.8, 3, MAGENTA, 0.8, 1, 0); break;
      case 'pickup': { const c = e.kind === 'core' || e.kind === 'overdrive' || e.kind === 'repair' ? GOLD : TEAL; fx.emit(S.ring, v.skiff.x, 1.2 + v.skiff.y, 0, 0, 0, 0, 0.35, 0.8, 3.4, c, 0.9, 1, 0); fx.sparks(7, v.skiff.x, 1.6 + v.skiff.y, -1, c, 7, 0); break; }
      case 'nearMiss': for (let s = -1; s <= 1; s += 2) fx.emit(S.streak, v.skiff.x + s * 2, 1.4, -2, s * 1.5, 0.4, 24, 0.3, 0.09, 0.03, 0xffffff, 0.9, 1, 0, 0, 0, 14); break;
      case 'strikeImpact': { const x = e.lane * 4; fx.emit(S.flatRing, x, 0.15, 0, 0, 0, 0, 0.5, 0.6, 6, MAGENTA, 1, 1, 1); fx.emit(S.star, x, 0.8, 0, 0, 0, 0, 0.16, 4, 6, 0xffd0ee, 1, 1, 0.5); fx.sparks(12, x, 0.5, 0, 0xff7ac8, 12); fx.dust(6, x, 0.4, 0, d, 2, 5, 0.6); this.shake(0.35); break; }
      case 'bossSpawn': this.shake(0.4); break;
      case 'gameOver': this.freeze(0.8, 0.22); this.shake(1); fx.blast(v.skiff.x, 1.6, 1.5, true, d); break;
      default: break;
    }
  }
  private shake(k: number) { this.trauma = Math.min(1, this.trauma + k); }
  /** Impact pause for effects and flourishes only. The road, the foes and the game clock never slow. */
  private freeze(sec: number, rate: number) { if (sec > this.slowFor) { this.slowFor = sec; this.slow = Math.min(this.slow, this.calm ? 0.6 : rate); } }

  /** `running` is false while paused, so every idle motion stops too. */
  render(v: GameView, dt: number, running: boolean) {
    this.quality(dt, v);
    dt = Math.min(dt, 0.05); const live = running ? dt : 0;
    this.slowFor = Math.max(0, this.slowFor - dt); if (this.slowFor <= 0) this.slow += (1 - this.slow) * Math.min(1, dt * 9);
    const fxDt = live * this.slow; U.uTime.value += fxDt; this.clock += live;

    // the sim stops dead on the last hit; let the wreck roll out instead
    if (v.over && !this.wasOver) { this.slipV = v.speed * 0.85; this.wasOver = true; }
    if (v.over) { this.slip += this.slipV * live; this.slipV *= Math.exp(-live * 1.5); }
    const dist = v.distance + this.slip, scroll = Math.max(0, Math.min(6, dist - this.lastDist)); this.lastDist = dist;
    const speed = v.over ? this.slipV : live > 0 ? v.speed : 0;
    U.uRoad.value = dist;

    const a = paletteFor(v.world, v.worldLoop), b = paletteFor(v.nextWorld, v.worldLoop + (v.nextWorld === 'salt' && v.world !== 'salt' ? 1 : 0));
    applyPalette(a, b, smooth(0.44, 0.68, v.worldBlend));
    this.lastDust.copy(a.dust).lerp(b.dust, smooth(0.5, 0.6, v.worldBlend)); this.dust = Math.round(this.lastDust.r * 255) << 16 | Math.round(this.lastDust.g * 255) << 8 | Math.round(this.lastDust.b * 255);
    U.uBend.value.x = Math.sin(dist * 0.0031) * 0.00034;
    this.lightning(v.worldBlend > 0.55 ? v.nextWorld : v.world, live);

    const fx = this.fx; fx.begin();
    this.ground.update(v, a, b); this.scenery.update(v, dist, a, b, TIERS[this.tier]![1], live);
    this.truck.update(v, live, this.slow, dist, speed, fx, this.dust, this.calm ? 0.5 : 1);
    this.foes.update(v, fxDt, this.slip, scroll, fx, this.dust);
    this.ambient(v, dist, speed);
    fx.end(fxDt, scroll, this.dust);
    this.frame(v, dt, speed);
    if (!this.dry) this.renderer.render(this.scene, this.camera);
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

  /** Loose air: salt dust and gulls, spores, sleet of glass, sparks and scrap. Placed by hash, so nothing is stored. */
  private ambient(v: GameView, dist: number, speed: number) {
    const w = v.worldBlend > 0.55 ? v.nextWorld : v.world, fx = this.fx, t = U.uTime.value, n = Math.round(46 * fx.density);
    if (gateAhead(v) < 2 && gateAhead(v) > -30) return;
    for (let i = 0; i < n; i++) {
      const h = hash(i, 1), h2 = hash(i, 2), h3 = hash(i, 3), span = 64, z = ((h * span * 7 - dist * (w === 'glass' ? 1.5 : 1.06)) % span + span) % span - 5;
      let x = (h2 - 0.5) * 44, y = h3 * 11 + 0.4; const near = Math.min(1, (z + 5) / 9) * smooth(span - 5, span - 22, z);
      if (Math.abs(x) < 3 && z < 9) x += x < 0 ? -4 : 4;
      if (w === 'fungal') { x += Math.sin(t * 0.8 + i) * 1.6; y += Math.sin(t * 0.6 + i * 2.1) * 1.2; fx.now(S.glow, x, y, -z, 0.13 + h * 0.2, i % 3 ? 0xffd890 : 0x8ff0dc, 0.75 * near); }
      else if (w === 'glass') fx.now(i % 4 ? S.streak : S.shard, x + z * 0.22, y, -z, 0.045 + h * 0.05, i % 4 ? 0xbfeeff : 0x8fe6f0, 0.6 * near, 0.7, i % 4 ? -2.2 : t * 6 + i, i % 4 ? 11 : 1);
      else if (w === 'mills') { y = h3 * 5 + ((t * (0.6 + h) + h2 * 5) % 5); if (i % 5) fx.now(S.glow, x + Math.sin(t + i) * 0.8, y, -z, 0.09 + h * 0.09, 0xffb84a, 0.9 * near); else fx.now(S.shard, x, y, -z, 0.22, 0x6a4a28, 0.85 * near, 0, t * 5 + i); }
      else fx.now(S.streak, x, h3 * 3 + 0.15, -z, 0.035, 0xffffff, 0.5 * near, 0.6, Math.sin(i) * 0.1, 16);
    }
    // a skein of gulls over the flats, bats of torn paper elsewhere
    for (let i = 0; i < 7; i++) { const a = t * 0.11 + i * 0.5, x = -38 + ((t * 3.2 + i * 4.6) % 96), y = 21 + Math.sin(a * 3) * 2 + Math.abs(i - 3) * 1.1, f = Math.sin(t * 7 + i * 1.3) * 0.5, c = w === 'glass' ? 0x9fdcf0 : w === 'salt' ? 0x5b5a72 : 0x3a2a20; fx.now(S.streak, x - 0.7, y + f * 0.35, -88, 0.12, c, 0.9, 0, f * 0.7 + 0.1, 7); fx.now(S.streak, x + 0.7, y + f * 0.35, -88, 0.12, c, 0.9, 0, Math.PI - f * 0.7 - 0.1, 7); }
    // speed lines at the edge of sight once it is really moving
    if (!this.calm && this.shot === 'chase') { const k = smooth(24, 40, speed); if (k > 0) for (let i = 0; i < 10; i++) { const q = (t * 2.4 + hash(i, 9)) % 1, s = i % 2 ? 1 : -1; fx.now(S.streak, s * (6.5 + hash(i, 4) * 3), 0.8 + hash(i, 5) * 5.5, -34 + q * 34, 0.035, 0xffffff, 0.45 * k * Math.sin(q * 3.14), 1, s > 0 ? -0.42 : Math.PI + 0.42, 34); } }
  }

  private frame(v: GameView, dt: number, speed: number) {
    const c = this.camera, x = v.skiff.x, y = v.skiff.y; this.camFrom = Math.min(1, this.camFrom + dt / 1.6);
    this.camX += (x - this.camX) * Math.min(1, dt * 7.5); this.trauma = Math.max(0, this.trauma - dt * 1.7); this.punch *= Math.exp(-dt * 6);
    const wide = Math.max(Math.tan(25 * Math.PI / 180), 0.86 / c.aspect), t = this.clock;
    let fov = Math.atan(wide) * 360 / Math.PI;
    if (this.shot === 'chase') {
      const lift = this.camY.step(y * 0.34, dt), sway = this.calm ? 0 : 1;
      this.pos.set(this.camX * 0.62 + Math.sin(t * 0.5) * 0.12 * sway, 6.45 + lift + Math.sin(t * 0.83) * 0.07 * sway, 10.7 - v.speed * 0.012);
      this.tilt += ((v.bossActive ? 1 : 0) - this.tilt) * Math.min(1, dt * 1.4); // look up at the moth
      this.look.set(this.camX * 0.7, 1.25 + lift * 0.7 + this.tilt * 1.7, -13);
      fov += (this.calm ? 3 : 9) * smooth(18, 40, speed) - this.punch * (this.calm ? 0 : 5);
      if (v.over) { const k = smooth(0, 1, Math.min(1, this.slip / 22)); this.a.set(x + 6.4, 3.0, 7.2); this.b.set(x - 4.6, 1.5, 0.6); this.pos.lerp(this.a, k); this.look.lerp(this.b, k); }
    } else {
      // three slow title shots on a loop, always leaving the left third for the wordmark
      const n = Math.floor(t / 9) % 3, k = (t % 9) / 9;
      if (n === 0) { this.pos.set(4.6 - k * 1.4, 1.7 + k * 0.5, -8.2 + k * 0.8); this.look.set(2.3, 1.75, 0); }
      else if (n === 1) { this.pos.set(7.6, 2.2 + k * 1.2, 5.6 - k * 2.6); this.look.set(-2.4, 2.1, 2.5); }
      else { this.pos.set(2.0 + k * 0.8, 3.7 - k * 0.4, 9.6 - k * 1.2); this.look.set(-6.4, 3.1, -8); }
      fov = 46;
    }
    if (this.camFrom < 1 && this.shot === 'chase') { const k = smooth(0, 1, this.camFrom); this.a.set(7.5, 2.6, 4.5); this.b.set(0, 1.8, -1); this.pos.lerpVectors(this.a, this.pos, k); this.look.lerpVectors(this.b, this.look, k); }
    this.fov += (fov - this.fov) * Math.min(1, dt * 8); if (this.camFrom < 0.1) this.fov = fov;
    if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); }
    c.position.copy(this.pos); c.up.set(0, 1, 0); c.lookAt(this.look);
    if (!this.calm) { const k = this.trauma * this.trauma; c.position.x += Math.sin(t * 61) * 0.28 * k; c.position.y += Math.sin(t * 73 + 1) * 0.24 * k; c.rotateZ(Math.sin(t * 53 + 2) * 0.028 * k - (this.shot === 'chase' && !v.over ? (x - this.camX) * 0.006 : 0)); }
    c.updateMatrixWorld();
  }

  /** Where the barrel points, in CSS pixels, following the same curve as the road. */
  reticle(v: GameView, yaw: number, pitch: number, out: { x: number; y: number }) {
    let far = 55; const id = v.gun.lockedTarget; if (id !== null) for (const e of v.enemies) if (e.id === id) far = Math.max(10, Math.hypot(e.x - v.skiff.x, e.z + GUN_Z));
    const cp = Math.cos(pitch); this.toScreen(v.skiff.x + Math.sin(yaw) * cp * far, GUN_Y + Math.sin(pitch) * far, Math.cos(yaw) * cp * far - GUN_Z, out);
  }
  /** Contract coordinates to CSS pixels. */
  toScreen(x: number, y: number, z: number, out: { x: number; y: number }) {
    const q = Math.max(0, z), p = this.a.set(x + U.uBend.value.x * q * q, y - U.uBend.value.y * q * q, -z).project(this.camera);
    out.x = (p.x * 0.5 + 0.5) * innerWidth; out.y = (0.5 - p.y * 0.5) * innerHeight;
  }
  /** Inverse of `reticle` for the mouse. */
  aimAt(px: number, py: number, v: GameView, out: { yaw: number; pitch: number }) {
    const c = this.camera, d = this.a.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, 0.5).unproject(c).sub(c.position).normalize(), far = 55, k = far / Math.max(0.2, -d.z);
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
