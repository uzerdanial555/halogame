import type { GameView, WorldId } from '../contract';
import { hash } from './build';
import { U } from './material';
import { gateAhead, smooth } from './scenery';
import { S, type Fx } from './fx';
import { WHEEL_X } from './vehicleModels';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Everything loose in the air: tyre plumes, wind, rain, flares, distant traffic. */
export class Weather {
  private trail = 0; private lastX = 0; private surge = 0; private step = 0;

  /** Plumes off the rear tyres: soft, low, spreading out behind and never forward of the axle. */
  plume(v: GameView, w: WorldId, dt: number, speed: number, fx: Fx, dust: number, calm: boolean) {
    const s = v.skiff, vx = dt > 0 ? (s.x - this.lastX) / dt : 0; this.lastX = s.x; if (v.lift > 0.02 || s.y > 0.02 || speed < 3) { this.trail = 0; return; }
    const k = smooth(8, 40, speed), slide = Math.min(1, Math.abs(vx) / 10), wet = w === 'glass', col = w === 'mills' ? Math.random() < 0.3 ? 0x4c4238 : dust : dust;
    this.trail += speed * dt * (0.4 + fx.density * 0.6) * (calm ? 0.45 : 1); const every = 0.44;
    while (this.trail > every) {
      this.trail -= every; const sd = Math.random() < 0.5 ? -1 : 1, big = 0.75 + k * 0.75 + slide * 0.9;
      // born small at the tread, thrown back and out, rolling as it opens
      fx.emit(S.dust, s.x + sd * (WHEEL_X + 0.05), 0.45, 1.5 + rnd(0, 0.7), sd * rnd(0.8, 2.6) * (1 + k * 0.8) - vx * 0.13, rnd(0.5, 1.4) * (wet ? 1.7 : 1), rnd(-3, 1), rnd(0.6, 1.0), 0.35, big * rnd(1.1, 1.7), col, (wet ? 0.5 : 0.66 + 0.22 * k) + slide * 0.15, wet ? 0.15 : 0, 0.34, wet ? 3 : 0.5, 1.7, 1, rnd(-1.6, 1.6));
      if (Math.random() < 0.4) fx.emit(wet ? S.streak : S.shard, s.x + sd * WHEEL_X, 0.12, 1.8, sd * rnd(0.3, 2.6), rnd(1.6, 3.4 + k * 2), rnd(-7, 0), rnd(0.35, 0.6), wet ? 0.03 : rnd(0.03, 0.06), 0.02, wet ? 0xcfe2ec : col, 0.9, wet ? 0.4 : 0, 0.75, 13, 0, wet ? 5 : 1, 11);
    }
  }
  /** Wind over the camera, grit, roadside blur; `rush` 0..1 with speed. Kept to the edges so the road stays clean. */
  streaks(v: GameView, speed: number, dt: number, fx: Fx, t: number) {
    this.surge = Math.max(0, this.surge - dt * 0.8); const at = Math.floor(speed / 3); if (at > this.step) { if (this.step) this.surge = 1; this.step = at; } if (at < this.step - 1) this.step = at;
    const k = smooth(16, 40, speed); if (k <= 0.02 || fx.density < 0.45) return this.surge; const n = Math.round((8 + 26 * k) * fx.density);
    for (let i = 0; i < n; i++) { const q = (t * (1.3 + k * 1.7) + hash(i, 9)) % 1, sd = i % 2 ? 1 : -1, near = i % 3 === 0, x = sd * (near ? 5.8 + hash(i, 4) * 2.2 : 8 + hash(i, 4) * 7), y = near ? 0.3 + hash(i, 5) * 1.6 : 0.8 + hash(i, 5) * 8; fx.now(S.streak, x + v.skiff.x * 0.5, y, -48 + q * 54, near ? 0.05 + 0.03 * k : 0.07 + 0.05 * k, 0xffffff, (0.24 + 0.4 * k + this.surge * 0.2) * Math.sin(q * 3.14), 0.8, Math.atan2(5.2 - y, -x) + Math.PI, 14 + 26 * k); }
    return this.surge;
  }

  ambient(v: GameView, dist: number, fx: Fx, dt: number) {
    const w = v.worldBlend > 0.55 ? v.nextWorld : v.world, t = U.uTime.value, g = gateAhead(v), lifted = v.lift > 0.4, n = Math.round(44 * fx.density); if (g < 2 && g > -30 && !lifted && v.nextWorld !== 'sky' && v.world !== 'sky') return;
    for (let i = 0; i < n; i++) {
      const h = hash(i, 1), h2 = hash(i, 2), h3 = hash(i, 3), span = 64, z = ((h * span * 7 - dist * 1.06) % span + span) % span - 5, near = Math.min(1, (z + 5) / 9) * smooth(span - 5, span - 22, z); let x = (h2 - 0.5) * 46, y = h3 * 10 + 0.3; if (Math.abs(x) < 5 && z < 14) x += x < 0 ? -6 : 6;
      if (w === 'glass') { // rain, leaning into the speed, with small splashes on the concrete
        fx.now(S.streak, x, (((h3 * 14 - t * 21) % 14) + 14) % 14, -z, 0.026, 0xbcd4e2, 0.5 * near, 0.5, Math.PI / 2 + 0.12, 26); if (i % 3 === 0) { const q = (t * 3 + h) % 1; fx.now(S.flatRing, x * 0.6, 0.06, -z, 0.08 + q * 0.34, 0xcfe2ec, 0.35 * near * (1 - q), 0.6); }
      } else if (w === 'mills') { y = h3 * 5 + ((t * (0.6 + h) + h2 * 5) % 5); if (i % 4) fx.now(S.glow, x + Math.sin(t + i) * 0.8, y, -z, 0.05 + h * 0.06, 0xffa040, 0.85 * near); else fx.now(S.shard, x, y, -z, 0.09, 0x3a322a, 0.8 * near, 0, t * 5 + i); }
      else if (w === 'sky') { if (i % 3) fx.now(S.streak, x * 1.3, y * 1.4 - 3, -z, 0.03, 0xffffff, 0.45 * near, 0.6, 0, 18); }
      else if (i % 2) { x += Math.sin(t * 0.7 + i) * 1.4; fx.now(S.glow, x, y * 0.7, -z, 0.04 + h * 0.05, w === 'fungal' ? 0xffcf9a : 0xfff4e0, 0.6 * near); } else fx.now(S.streak, x, h3 * 1.6 + 0.12, -z, 0.028, fx.density > 0 ? 0xf0e2c8 : 0, 0.45 * near, 0.3, 0, 14);
    }
    if (w === 'sky') { // wisps rushing past, and the cloud deck's stragglers below
      for (let i = 0; i < 9; i++) { const h = hash(i, 21), z = ((h * 900 - dist * 1.1) % 150 + 150) % 150 - 6, x = (hash(i, 22) - 0.5) * 70; fx.now(S.dust, x + (Math.abs(x) < 9 ? 14 * Math.sign(x + 0.01) : 0), 4 - hash(i, 23) * 17 + 14 * 0, -z, 5 + h * 7, 0xffffff, 0.3 * smooth(150, 110, z) * smooth(-6, 14, z), 0); }
      // faint lamps hung in the air along both sides of the way through
      for (let i = 0; i < 11; i++) { const z = i * 8 - dist % 8; if (z < -4) continue; const f = (1 - z / 90) * v.lift; for (let j = 0; j < 2; j++) fx.now(S.flatGlow, j ? 7 : -7, 0.0, -z, 0.42, 0xfff1c8, 0.75 * f, 1, 0, 1); }
    }
    this.distance(w, t, fx, dt);
  }

  /** Far off: slow transports, tracer arcs, falling flares, smoke. Never brighter than the road. */
  private distance(w: WorldId, t: number, fx: Fx, dt: number) {
    for (let i = 0; i < 2; i++) { const x = -130 + ((t * (3.4 + i) + i * 140) % 270), y = 44 + i * 11, z = -205 - i * 20, c = w === 'glass' ? 0x2c3a46 : 0x5d6468; fx.now(S.streak, x, y, z, 0.75, c, 0.85, 0, 0, 7); fx.now(S.streak, x + 0.6, y + 0.4, z, 0.28, c, 0.85, 0, 0.12, 21); fx.now(S.streak, x + 0.6, y + 0.4, z, 0.28, c, 0.85, 0, Math.PI - 0.12, 21); fx.now(S.streak, x - 4.6, y + 1.3, z, 0.5, c, 0.85, 0, 1.9, 2.4); if ((t * 1.3 + i) % 1 < 0.12) fx.now(S.glow, x - 5, y + 2.4, z, 1, 0xff5a3a, 0.9); }
    if (w === 'mills' || w === 'sky' || w === 'glass') {
      const busy = w === 'mills' ? 1 : 0.5; for (let i = 0; i < 6 * busy; i++) { const q = (t * 0.42 + i * 0.37) % 1, s = i % 2 ? 1 : -1, x0 = s * (60 + i * 12), rise = w === 'sky' ? 6 : 2; for (let j = 0; j < 3; j++) { const k = q - j * 0.03; if (k > 0 && k < 1) fx.now(S.streak, x0 - s * k * 70, rise + Math.sin(k * 2.6) * 38, -175, 0.22, i % 3 ? 0xffc27a : 0xff9a6a, 0.8 * (1 - k), 1, Math.atan2(Math.cos(k * 2.6) * 99, -s * 70), 9); } }
      if (Math.random() < dt * 1.1 * busy) { const x = rnd(-95, 95); fx.emit(S.glow, x, rnd(3, 9) + (w === 'sky' ? 14 : 0), -170, 0, 0, 0, 0.22, 7, 12, 0xffc98a, 0.7, 1, 0); }
    }
    if (w === 'mills') for (let i = 0; i < 5; i++) { const x = -90 + i * 46, sway = Math.sin(t * 0.12 + i) * 5; for (let j = 0; j < 5; j++) fx.now(S.dust, x + sway * j * 0.35 + j * j * 0.8, 6 + j * 11, -168 - i * 5, 7 + j * 3.4, 0x3b342e, 0.42 - j * 0.06, 0, t * 0.05 + i + j); }
    if (w === 'mills' || w === 'fungal' || w === 'glass') for (let i = 0; i < 3; i++) { const q = (t * 0.055 + i * 0.33) % 1, x = -70 + i * 62 + Math.sin(t * 0.5 + i) * 2, y = 58 - q * 46; fx.now(S.glow, x, y, -150, 2.1 + Math.sin(t * 19 + i) * 0.3, w === 'glass' ? 0xe8f6ff : 0xffd8a0, 0.85 * Math.sin(q * 3.14), 1); fx.now(S.glow, x + 0.4, y + 4, -150, 0.5, 0xd8d0c4, 0.3, 0, Math.PI / 2, 8); }
    if (w === 'glass') for (let i = 0; i < 4; i++) { const a = Math.sin(t * (0.21 + i * 0.05) + i * 2.2) * 0.62 + (i % 2 ? 0.18 : -0.18), x = -66 + i * 44; fx.now(S.beam, x + Math.sin(a) * 34, 2 + Math.cos(a) * 34, -128 - i * 9, 1.5, 0xcfe6f6, 0.34, 0.9, Math.PI / 2 - a, 23); }
  }
}
