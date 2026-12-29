import * as THREE from 'three';
import type { GameView } from '../contract';
import { chute, heli, rotor } from './craftModels';
import { Kit, STUFF } from './build';
import { makeMaterial, Pool, U } from './material';
import { smooth } from './scenery';
import { S, type Fx } from './fx';
import { Spring, type Vehicle } from './vehicle';

const HIGH = 10.4;
/** where the ropes hook on, in the truck body's space */
export const CORNERS = [[-0.72, 1.32, -1.9], [0.72, 1.32, -1.9], [-0.74, 1.3, 1.92], [0.74, 1.3, 1.92]] as const;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** The helicopter, its four ropes, and the way the truck hangs from them. Drawing only: hits use the truck's own x. */
export class Airlift {
  readonly group = new THREE.Group(); private body: Pool; private rotors: Pool; private ropes: Pool; private chutes: Pool;
  private swing = new Spring(26, 2.6); private twist = new Spring(14, 1.8); private hx = new Spring(20, 6.5); private lastX = 0; private vx = 0;
  private down = -1; private cut = 0; private wasLift = 0; private spin = 0; private wreck = -1; private a = new THREE.Vector3();
  /** 0..1 while the crash is under way, for sound and warning lamps */
  alarm = 0;
  constructor() {
    const m = makeMaterial({ rim: 0.5, fogCap: 0.85 }); this.body = new Pool(heli(), m, 1); this.rotors = new Pool(rotor(), m, 2); this.chutes = new Pool(chute(), m, 2);
    this.ropes = new Pool(new Kit(1).of(STUFF.cloth).cyl(1, 1, 1, 5, 0x4b4230, { p: [0, 0, 0.5], r: [Math.PI / 2, 0, 0], hard: true }).bake(), m, 12); this.group.add(this.body.mesh, this.rotors.mesh, this.chutes.mesh, this.ropes.mesh);
  }
  reset() { this.down = -1; this.cut = 0; this.wreck = -1; this.wasLift = 0; this.alarm = 0; this.spin = 0; for (const s of [this.swing, this.twist, this.hx]) { s.x = 0; s.v = 0; } }
  hit() { if (this.down < 0) { this.down = 0; this.cut = 0; } }

  /** Sets the truck's pose for this frame. Call before the truck updates. */
  hang(v: GameView, dt: number, truck: Vehicle, calm: boolean) {
    const p = truck.pose, l = v.lift; this.vx += ((dt > 0 ? (v.skiff.x - this.lastX) / dt : 0) - this.vx) * Math.min(1, dt * 14); this.lastX = v.skiff.x;
    if (l <= 0) { p.x = p.y = p.z = p.pitch = p.roll = p.yaw = p.fall = 0; return; }
    const leaving = this.down >= 0 || v.world === 'sky' && v.worldBlend > 0; if (leaving && this.down < 0) this.hit();
    const amt = (calm ? 0.35 : 1) * smooth(0, 0.6, l), a = this.swing.step(-this.vx * 0.021, dt), t = U.uTime.value;
    // however far it is swinging, it is back over its true place when something arrives
    let near = 99; for (const o of v.obstacles) if (o.kind !== 'chasm' && o.z > -3 && o.z < near) near = o.z; for (const e of v.enemies) if (e.kind !== 'kite' && e.kind !== 'moth' && e.z > -3 && e.z < near) near = e.z;
    const free = smooth(4, 16, near); p.fall = l; p.roll = (a + Math.sin(t * 0.9) * 0.025) * amt; p.x = Math.sin(a) * 1.5 * free * amt; p.yaw = this.twist.step(-this.vx * 0.008 + Math.sin(t * 0.55) * 0.05, dt) * amt; p.pitch = (0.05 + Math.sin(t * 0.7) * 0.02) * amt; p.z = 0;
    if (!leaving) p.y = Math.sin(l * Math.PI) * 2.8 + Math.sin(t * 1.3) * 0.08 * l;
    else { p.y = l > 0.7 ? 8 * smooth(1, 0, (l - 0.7) / 0.3) : 8 * (1 - ((0.7 - l) / 0.7) ** 2); p.pitch = 0.05 * l + Math.sin(this.down * 5) * 0.12 * l * (calm ? 0.3 : 1); p.roll += Math.sin(this.down * 4.1) * 0.2 * smooth(1, 0.7, l) * l * (calm ? 0.3 : 1); }
  }

  draw(v: GameView, dt: number, truck: Vehicle, fx: Fx, dust: number, scroll: number) {
    for (const p of [this.body, this.rotors, this.ropes, this.chutes]) p.begin(); const l = v.lift, t = U.uTime.value; if (this.down >= 0) this.down += dt;
    if (l > 0) {
      const inbound = this.down < 0 && l < 1 && this.wasLift <= l, lead = this.hx.step(v.skiff.x + this.vx * 0.22, dt), dead = this.down >= 0, k = dead ? smooth(1, 0, l) : 0;
      const x = lead + (dead ? Math.sin(this.down * 2.3) * 3 * k : 0), y = HIGH + (inbound ? (1 - smooth(0, 0.35, l)) * 20 : 0) + truck.pose.y * 0.9 + v.skiff.y * 0.35 + (dead ? k * k * 9 : 0), z = -0.6 + (inbound ? (1 - smooth(0, 0.35, l)) * 9 : 0) - k * 12; if (dead) this.spin += dt * (1 + this.down * 3.4);
      const lean = -this.vx * 0.012 + (dead ? Math.sin(this.down * 6) * 0.2 * k : 0), pitch = -0.13 + (inbound ? 0.16 * (1 - l) : 0);
      this.body.put(x, y, z, dead ? this.spin : -this.vx * 0.006, pitch, lean, 1.05); this.fan(x, y, z, dead ? this.spin : 0, pitch, lean);
      if (inbound && fx.density > 0.5) for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283; fx.emit(S.dust, v.skiff.x + Math.cos(a) * 3, 0.3, Math.sin(a) * 3, Math.cos(a) * 11, 0.8, Math.sin(a) * 11, 0.8, 0.8, 3, dust, 0.42 * (1 - l), 0, 0.6, 0, 1.2); }
      // four ropes: slack and swaying until they bite, then straight; in the crash they part one by one
      this.cut = dead ? Math.min(4, Math.floor(Math.max(0, 1 - l - 0.08) * 7)) : 0;
      for (let i = 0; i < 4; i++) {
        const c = CORNERS[[0, 3, 1, 2][i]!]!, hx = x + (c[0] > 0 ? 0.25 : -0.25), hy = y - 0.3, hz = z + (c[2] > 0 ? 0.3 : -0.3), q = this.a.set(c[0], c[1], c[2]).applyMatrix4(truck.root.children[0]!.matrixWorld);
        if (i < this.cut) { const w = t * 9 + i; this.rope(hx, hy, hz, hx + Math.sin(w) * 1.6, hy - 2.4, hz + 1.4); this.rope(hx + Math.sin(w) * 1.6, hy - 2.4, hz + 1.4, hx + Math.sin(w + 1) * 2.8, hy - 4.2, hz + 3.2); continue; }
        const reach = inbound ? smooth(0.05, 0.3, l) : 1, slack = inbound ? 1 - smooth(0.25, 0.42, l) : 0, ex = hx + (q.x - hx) * reach, ey = hy + (q.y - hy) * reach, ez = hz + (q.z - hz) * reach;
        const mx = (hx + ex) / 2 + Math.sin(t * 5 + i) * slack * 0.7, my = (hy + ey) / 2 - slack * 1.0, mz = (hz + ez) / 2 + Math.cos(t * 4 + i) * slack * 0.6; this.rope(hx, hy, hz, mx, my, mz); this.rope(mx, my, mz, ex, ey, ez);
      }
      if (dead) { this.alarm = l; for (let i = 0; i < 2; i++) fx.emit(S.puff, x + rnd(-0.6, 0.6), y + 3, z + 4, rnd(-1, 1), 1.5, 5, 1.3, 0.6, 2.6, Math.random() < 0.3 ? 0xff8432 : 0x35302e, 0.75, 0, 0.3); fx.now(S.glow, x, y, z, 2.4, 0xff3a20, 0.5 + 0.5 * Math.sin(t * 16)); if (Math.random() < dt * 20) fx.sparks(3, x, y + 3, z + 4, 0xffd27a, 9, 0.3); }
      if (dead && truck.pose.y > 0.5 && Math.random() < fx.density * 0.8) for (let i = 0; i < 2; i++) fx.emit(S.dust, v.skiff.x + rnd(-7, 7), truck.pose.y + rnd(-7, -1), rnd(-6, 2), 0, rnd(9, 16), rnd(2, 6), 0.7, 1.0, 2.4, 0xffffff, 0.16, 0, 0.3);
      if (dead) { this.wreck = 0; this.a.set(x, y, z); this.wx = x; this.wy = y; this.wz = z; }
    } else {
      this.alarm = 0; this.down = -1;
      if (this.wreck >= 0) { // goes down a long way off; two parachutes open above it
        const k = this.wreck += dt, x = this.wx - k * 9, y = this.wy + 6 + k * 3 - k * k * 2.6, z = this.wz - k * 26 + scroll * 0; this.spin += dt * 7;
        for (let i = 0; i < 2; i++) { const o = smooth(0.5 + i * 0.35, 1.0 + i * 0.35, k); if (o > 0) this.chutes.put(x + 5 + i * 5, this.wy + 10 - k * 1.1 + i * 2, z - 4 + k * 3, 0, 0, Math.sin(t * 1.6 + i) * 0.14, 0.5 * o, 0.62 * o, 0.5 * o); }
        if (y > -1) { this.body.put(x, y, z, this.spin, 0.3, 0.5, 1.05); this.fan(x, y, z, this.spin, 0.3, 0.5); fx.emit(S.puff, x, y + 2, z, 0, 1, 0, 1.8, 1, 4, 0x35302e, 0.7, 0, 0.2); } else if (k < 50) { if (this.wy > -100) { fx.blast(x, 2, z, true, dust); fx.emit(S.puff, x, 5, z, 0, 6, 0, 3.5, 3, 9, 0x35302e, 0.8, 0, 0.6); this.wy = -200; } if (k > 5) this.wreck = -1; }
      }
    }
    // flown away for good: give the memory back
    if (l > 0 || this.wreck >= 0) this.held = true; else if (this.held) { this.held = false; for (const p of [this.body, this.rotors, this.ropes, this.chutes]) p.free(); }
    this.wasLift = l; for (const p of [this.body, this.rotors, this.ropes, this.chutes]) p.end();
  }
  private held = false; private wx = 0; private wy = 0; private wz = 0;
  private fan(x: number, y: number, z: number, yaw: number, pitch: number, roll: number) { const c = Math.cos(yaw), s = Math.sin(yaw); this.rotors.put(x + s * -3.7, y + 3.75 + pitch * 3.6, z + c * -3.7, yaw, pitch, roll, 1.05); this.rotors.put(x + s * 4.1, y + 5.0 - pitch * 4, z + c * 4.1, yaw + 0.5, pitch, roll, 1.05); }
  private rope(x: number, y: number, z: number, tx: number, ty: number, tz: number) { const dx = tx - x, dy = ty - y, dz = tz - z, l = Math.hypot(dx, dy, dz) || 1; this.ropes.put(x, y, z, Math.atan2(dx, dz), -Math.asin(dy / l), 0, 0.028, 0.028, l); }
}
