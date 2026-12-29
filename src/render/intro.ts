import * as THREE from 'three';
import { INTRO_SECONDS, type GameView } from '../contract';
import { Kit, STUFF } from './build';
import { chute, ramp, transport } from './craftModels';
import { makeMaterial, Pool, U } from './material';
import { smooth } from './scenery';
import { S, type Fx } from './fx';
import type { Vehicle } from './vehicle';

const rnd = (a: number, b: number) => a + Math.random() * (b - a), mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** speed of the first stretch of road, so the ground is already moving at the right pace on touchdown */
export const DROP_SPEED = 18;

/** The opening airdrop. Everything is a function of the countdown, so two phones show the same frame. */
export class Intro {
  readonly group = new THREE.Group(); private plane: Pool; private door: Pool; private canopies: Pool; private lines: Pool; private pools: Pool[] = []; private mat = makeMaterial({ rim: 0.4, fogCap: 0.5 });
  /** 0 = open sky lighting, 1 = inside the hold */
  dark = 0; showGround = false; private last = INTRO_SECONDS;
  constructor() {
    const P = (g: THREE.BufferGeometry, n: number, m = this.mat) => { const p = new Pool(g, m, n); this.pools.push(p); this.group.add(p.mesh); return p; };
    this.plane = P(transport(true), 1); this.door = P(ramp(), 1); this.canopies = P(chute(), 4); this.lines = P(new Kit(1).of(STUFF.cloth).cyl(1, 1, 1, 4, 0xa8956a, { p: [0, 0, 0.5], r: [Math.PI / 2, 0, 0], hard: true }).bake(), 14);
  }
  dispose() { for (const p of this.pools) p.free(); this.mat.dispose(); this.group.removeFromParent(); }

  /** Truck pose for `c` seconds to touchdown. Returns its height. */
  pose(c: number, truck: Vehicle, calm: boolean): number {
    const p = truck.pose, w = calm ? 0.3 : 1; p.x = 0; p.yaw = 0; p.roll = 0; let h = 0;
    if (c > 5) { const k = Math.max(0, 6 - c), r = k * k; p.z = -1.4 + r * 13.5; const tip = smooth(8.4, 12.4, p.z); p.y = 0.44 - Math.max(0, p.z - 7.5) * 0.24 - tip * 1.4; p.pitch = -tip * 0.55 - smooth(5.6, 7.6, p.z) * 0.2; p.fall = tip; if (c > 6) p.y += Math.sin(c * 31) * 0.006 * w; return 400; }
    p.z = 0; p.fall = smooth(0.35, 0.8, c);
    const open = smooth(3.7, 3.3, c), jerk = Math.exp(-Math.max(0, 3.6 - c) * 4) * (c < 3.6 ? 1 : 0);
    p.pitch = mix(-0.75 + (5 - c) * 0.16 * w, 0.02, open) + jerk * 0.35 * w; p.roll = Math.sin(c * 2.3) * 0.16 * w * smooth(0.6, 1.6, c); p.yaw = Math.sin(c * 1.1) * 0.22 * w * smooth(0.8, 2.4, c);
    if (c > 2.5) h = 70 + (c - 2.5) * 60; else if (c > 0.6) h = 5 + (c - 0.6) * mix(18, 34, (c - 0.6) / 1.9); else { const k = Math.min(1, (0.6 - c) / 0.44); h = 5 * (1 - k * k); }
    p.y = h; return h;
  }

  draw(c: number, _v: GameView, truck: Vehicle, dt: number, fx: Fx, calm: boolean) {
    for (const p of [this.plane, this.door, this.canopies, this.lines]) p.begin(); const t = U.uTime.value, y = truck.pose.y, tz = truck.pose.z; const was = this.last; this.last = c;
    this.showGround = c < 3.0; this.dark = c > 5 ? 1 - smooth(6.6, 5.2, c) * 0.75 : 0;
    if (c > 2.2) {
      const out = Math.max(0, 5 - c), px = 0, py = c > 5 ? 0 : y + 1.6 + out * out * 6.5, pz = c > 5 ? 0 : -14 - out * 34, open = smooth(7.5, 6.3, c); this.plane.put(px, py, pz, 0, c > 5 ? 0 : 0.04, 0, 1);
      this.door.put(px, py + 0.35, pz + 6, 0, -1.0 + open * 1.24, 0, 1);
      if (c > 5) { // hold lamps: red, then green; straps hold until the light changes
        const go = c < 6, hex = go ? 0x5affa0 : 0xff3a24; for (const s of [-1, 1]) for (const z of [-5, 1.5]) fx.now(S.glow, s * 1.9, 4.3, z, 1.1, hex, 0.75 + (go ? 0.25 * Math.sin(t * 26) : 0)); U.uLamp.value.set(0, 4.4, tz - 1.5, 0.7);
        if (!go) for (const s of [-1, 1]) for (const e of [-1.9, 1.95]) this.line(s * 0.74, y + 0.95, tz + e, s * 1.7, 0.5, tz + e * 1.5, 0.026); else if (was >= 6) { fx.sparks(14, 0, 1.2, tz, 0xffd27a, 8, 0); for (let i = 0; i < 4; i++) fx.emit(S.streak, i % 2 ? 1 : -1, 1, tz + (i > 1 ? 2 : -2), rnd(-6, 6), rnd(2, 6), rnd(-3, 3), 0.4, 0.05, 0.03, 0xa8956a, 1, 0, 0, 14, 0, 9); }
        for (let i = 0; i < 5; i++) { const q = (t * 1.6 + i * 0.2) % 1; fx.now(S.dust, Math.sin(i * 9) * 5, Math.cos(i * 5) * 3 + 1, 15 + q * 40, 5, 0xffffff, 0.5 * open * Math.sin(q * 3.14), 0); }
      } else { const ex = px; for (const s of [-1, 1]) for (const e of [5.2, 10.4]) fx.now(S.streak, ex + s * e, py + 5.1, pz + 9, 0.4, 0xffffff, 0.14, 0.2, 0.0, 9); }
    }
    if (c <= 5 && c > 0.05) {
      // cloud tearing upward past the wheels
      const fast = c > 3.6 ? 1 : 0.45; if (y > 14 && fx.density > 0.3) for (let i = 0; i < (calm ? 1 : 3); i++) fx.emit(i ? S.puff : S.streak, rnd(-13, 13), y + rnd(-15, -7), rnd(-14, 5), 0, rnd(26, 40) * fast, rnd(-2, 2), 0.8, i ? 1.2 : 0.05, i ? 3.6 : 0.05, i ? 0xfff6ea : 0xffffff, i ? 0.3 : 0.6, i ? 0 : 0.6, 0, 0, 0, i ? 1 : 26, 0, i ? -99 : Math.PI / 2);
      // drogue, then three mains that crack open together, then cut free and drift back
      const drogue = smooth(4.3, 4.05, c) * (1 - smooth(3.6, 3.4, c)), main = smooth(3.62, 3.3, c), pop = 1 + Math.sin(Math.min(1, Math.max(0, 3.6 - c) * 2.2) * Math.PI) * 0.2, free = Math.max(0, 0.6 - c);
      if (drogue > 0) { this.canopies.put(0, y + 8, 5 + Math.sin(t * 9) * 0.3, 0, 0.5, 0, 0.32 * drogue, 0.5 * drogue, 0.32 * drogue); this.line(0, y + 1.4, 2, 0, y + 6, 4.3, 0.03); }
      if (main > 0) for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, cx = Math.sin(a) * 2.9 + free * free * 6, cy = y + 9.6 + Math.sin(t * 2 + i) * 0.2 + free * 6, cz = Math.cos(a) * 2.4 + free * 24, s = (0.25 + 0.75 * main) * pop; this.canopies.put(cx, cy, cz, a, 0.12 * Math.cos(a), -0.2 * Math.sin(a), s, 0.5 + 0.5 * main, s); if (!free) for (const e of [-1, 1]) this.line(e * 0.74, y + 1.32, i === 0 ? -1.9 : 1.92, cx, cy - 5.2 * (0.5 + 0.5 * main) + 0.3, cz, 0.022); }
    }
    for (const p of [this.plane, this.door, this.canopies, this.lines]) p.end();
  }
  private line(x: number, y: number, z: number, tx: number, ty: number, tz: number, w: number) { const dx = tx - x, dy = ty - y, dz = tz - z, l = Math.hypot(dx, dy, dz) || 1; this.lines.put(x, y, z, Math.atan2(dx, dz), -Math.asin(dy / l), 0, w, w, l); }

  /** Moves the camera. `pos`/`look` arrive holding the ordinary chase view and leave holding this moment's. */
  camera(c: number, h: number, pos: THREE.Vector3, look: THREE.Vector3, calm: boolean) {
    const px = pos.x, py = pos.y, pz = pos.z, lx = look.x, ly = look.y, lz = look.z;
    if (c > 5 && !calm) { const k = smooth(8, 6, c), g = smooth(6, 5, c); pos.set(mix(2.0, 1.5, k), mix(3.5, 2.7, k) + g * 0.4, mix(-7.6, -5.6, k)); look.set(-0.2, 1.7 - g * 1.0, 3 + g * 9); return; }
    if (c > 5) { pos.set(1.6, 3.0, -6); look.set(0, 1.5, 4); return; }
    const o = 5 - c, k = calm ? 1 : smooth(2.3, 1.0, c); // outside, low and to the side, then round behind
    const wide = calm ? 0 : smooth(3.7, 3.1, c) * smooth(1.1, 2.0, c), ax = 7.5 - o * 0.9 + wide * 5, ay = h - 1.2 + o * 1.3 - wide * 2.4, az = 7.5 + o * 0.4 + wide * 7; const follow = h * (1 - 0.06 * smooth(3, 0, c));
    pos.set(mix(ax, px, k), mix(ay, py + follow, k), mix(az, pz, k)); look.set(mix(-0.4, lx, k), mix(h + 2.0 + o * 0.7 + wide * 2.6, ly + follow - smooth(0.4, 2, c) * h * 0.12, k), mix(-1, lz, k));
  }
}
