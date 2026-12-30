import type { EnemyKind, EnemyView, GameView } from '../contract';
import * as A from './alienModels';
import { BIT, S, type Fx } from './fx';
import { type Pool, U } from './material';
import { MAGENTA } from './palettes';
import { smooth } from './scenery';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export type HordeKind = 'mite' | 'spitter' | 'lobber';
export const inHorde = (k: EnemyKind): k is HordeKind => k === 'mite' || k === 'spitter' || k === 'lobber';
/** Drawn a little over life size, so they read on a phone. */
const SIZE = { mite: 1.2, spitter: 1.3, lobber: 1.25 } as const;
/** Seconds to climb into view, and to dig back in. */
const RISE = { mite: 0.5, spitter: 0.7, lobber: 0.9 } as const, SINK = 0.45;
const HEAT = 0xff8a2a;

/** What we remember about each creature between frames. `off` is drawn height minus the sim's height. */
interface Kin { id: number; kind: HordeKind; age: number; x: number; y: number; z: number; off: number; stand: number; tell: number; since: number; seen: number; dead: boolean; gone: number; air: boolean; hp: number }
interface Shot { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; z0: number; off: number; seen: number }
/** Where a shot met the truck, relative to its middle, and the way it was travelling. */
export interface Strike { x: number; y: number; z: number; dx: number; dz: number }

/** The small things that come in numbers, and what they fire. Positions here are three.js space unless they come from the view. */
export class Horde {
  private kin = new Map<number, Kin>(); private spare: Kin[] = []; private shots = new Map<number, Shot>(); private spareShots: Shot[] = []; private frame = 0;
  private mite: Pool; private spitter: Pool; private lobber: Pool; readonly rock: Pool; private bolt: Pool; private hit: Strike = { x: 0, y: 0, z: 0, dx: 0, dz: 1 };
  constructor(add: (g: ReturnType<typeof A.mite>, n: number) => Pool) { this.mite = add(A.mite(), 48); this.spitter = add(A.spitter(), 26); this.lobber = add(A.lobber(), 10); this.rock = add(A.burningRock(), 18); this.bolt = add(A.bolt(), 72); }
  reset() { for (const k of this.kin.values()) this.spare.push(k); this.kin.clear(); for (const b of this.shots.values()) this.spareShots.push(b); this.shots.clear(); }

  /** How much higher than the sim thinks this creature is drawn. */
  offset(id: number) { return this.kin.get(id)?.off ?? 0; }
  private closest(kind: HordeKind | null, x: number, z: number, reach: number): Kin | null { let best: Kin | null = null, d = reach; for (const k of this.kin.values()) if (!k.dead && !k.gone && (!kind || k.kind === kind)) { const q = Math.hypot(k.x - x, k.z - z); if (q < d) { d = q; best = k; } } return best; }
  offsetAt(x: number, z: number) { return this.closest(null, x, z, 2.5)?.off ?? 0; }
  /** Did this rocket leave a Lobber rather than a gunship? Asked once, as it first appears. */
  threw(x: number, y: number, z: number) { const k = this.closest('lobber', x, z, 9); if (k) { k.since = 0; return true; } return y < 4.5; }

  /** `stand` gives the height of whatever is underfoot: dune, wreck or wall. */
  update(v: GameView, dt: number, slip: number, scroll: number, fx: Fx, dust: number, stand: (x: number, z: number) => number) {
    const f = ++this.frame;
    for (const e of v.enemies) {
      if (!inHorde(e.kind)) continue; let k = this.kin.get(e.id); const z = e.z - slip;
      if (!k) {
        k = this.spare.pop() ?? ({} as Kin); k.id = e.id; k.kind = e.kind; k.age = 0; k.tell = 0; k.since = 9; k.dead = false; k.gone = 0; k.air = e.air; k.off = 0; k.stand = e.air ? 0 : stand(e.x, z); this.kin.set(e.id, k);
        // already here when we looked (a rejoin, a picture staged half-way): no entrance
        if (v.time < 0.1) k.age = 9; else if (!e.air && z < 130) { fx.emit(S.dust, e.x, 0.4 + k.stand, -z, 0, 1.4, 0, 0.9, 0.5, e.kind === 'mite' ? 1.3 : 2.6, dust, 0.6, 0); if (e.kind !== 'mite') for (let i = 0; i < 3; i++) fx.emit(S.shard, e.x + rnd(-0.6, 0.6), 0.4 + k.stand, -z, rnd(-3, 3), rnd(3, 7), 0, 0.7, 0.16, 0.1, 0xe6dfd0, 0.95, 0, 1, 14); }
      }
      k.seen = f; k.age += dt; k.since += dt; k.x = e.x; k.y = e.y; k.z = z; k.hp = e.hp; if (z > -9) this.draw(k, e, v, dt, fx, dust, stand);
    }
    for (const k of this.kin.values()) if (k.seen !== f) {
      if (!k.dead && !k.gone && !v.over) {
        if (k.z < 5) { if (k.kind === 'mite' && Math.abs(k.x - v.skiff.x) < 4.2 && k.z > 0.4) this.pounce(k, v, fx); k.dead = true; } else k.gone = SINK;
      }
      if (k.gone > 0 && !k.dead) { k.gone -= dt; k.z -= scroll; if (k.gone > 0) { this.sink(k, fx, dust); continue; } }
      if (!v.over || k.dead) { this.kin.delete(k.id); this.spare.push(k); }
    }
    this.bolts(v, slip, fx, f);
  }

  private draw(k: Kin, e: EnemyView, v: GameView, dt: number, fx: Fx, dust: number, stand: (x: number, z: number) => number) {
    const t = U.uTime.value, z = -k.z, ph = (e.id % 89) * 0.41, flash = e.sinceHit < 0.09 ? 1 - e.sinceHit / 0.12 : 0, kick = e.sinceHit < 0.12 ? Math.sin(e.sinceHit * 90) * 0.1 : 0, s = SIZE[k.kind];
    const q = Math.min(1, k.age / RISE[k.kind]), rise = (1 - q) * (1 - q), arc = Math.sin(q * Math.PI), far = Math.max(0, k.z);
    // feet go where the ground is, but never so high that the gun and the picture disagree
    const want = e.air ? 0 : Math.min(stand(e.x, k.z), 0.4 + far * 0.055); k.stand += (want - k.stand) * Math.min(1, dt * (want > k.stand ? 11 : 7)); const climb = want - k.stand;
    if (e.kind === 'mite') {
      const size = s * (0.3 + 0.7 * smooth(0, 0.6, q)), low = e.air ? -rise * 6 : -rise * 1.2 + arc * 0.9, y = e.y + k.stand + low + Math.sin(e.x * 1.2 - k.z * 0.45 + t * 9) * 0.1; k.off = y - e.y;
      this.mite.put(k.x + kick, Math.max(e.air ? -9 : 0.3, y), z, ph, 0, Math.sin(t * 5 + ph) * 0.4, size, size, size, flash, 0, ph);
      fx.now(S.glow, k.x, y, z + 0.1, 0.42 + far * 0.004, MAGENTA, 0.5); if (!e.air) { fx.shadow(k.x, z, 1.05, 1.05, 0.5 * q, k.stand); if (Math.random() < dt * 2.2 * fx.density && k.z < 60) fx.emit(S.dust, k.x, 0.18 + k.stand, z, rnd(-0.4, 0.4), 0.7, 0, 0.45, 0.15, 0.55, dust, 0.4, 0); }
      return;
    }
    const yaw = Math.atan2(v.skiff.x - k.x, Math.max(4, far)); if (k.tell > 0.55 && e.tell < 0.2) k.since = 0; k.tell = e.tell;
    // the sim perches some of them higher off the road; the picture uses the real ground instead
    const feet = e.air ? e.y - 1 + Math.sin(t * 1.9 + ph) * 0.16 : Math.abs(e.x) > 9 ? k.stand : e.y - 1 + k.stand, back = k.since < 0.5 ? Math.sin(Math.min(1, k.since * 6) * Math.PI * 0.5) * (1 - k.since * 2) : 0;
    if (e.kind === 'spitter') {
      const open = Math.max(smooth(0, 0.8, e.tell), k.since < 0.3 ? 1 - k.since / 0.3 : 0), y = feet - rise * (e.air ? 9 : 2.6) + (e.air ? 0 : Math.max(0, arc) * 0.5 + Math.abs(Math.sin(t * 11 + ph)) * 0.09 * (1 - open)); k.off = y + 1 - e.y;
      this.spitter.put(k.x + kick, y, z, yaw, -0.06 - back * 0.3 + Math.min(0.3, climb * 0.3) + (e.air ? 0.12 : 0), Math.sin(t * 5.5 + ph) * 0.05 * (1 - open), s, s, s, flash, 0, ph, open + (e.air ? 2 : 0));
      const top = y + 1.95 * s; fx.now(S.glow, k.x, y + 1.1, z + 0.4, 0.55 + far * 0.004, MAGENTA, 0.35);
      if (e.tell > 0.02) { // the spark gathers between the halves: the one thing to look for
        const g = e.tell * e.tell, w = 0.14 + far * 0.017; fx.now(S.glow, k.x, top, z + 0.1, w * (1 + g * 2.4), MAGENTA, 0.35 + g * 0.4); fx.now(S.star, k.x, top, z + 0.15, w * (0.5 + g * 1.5), 0xffe4f4, 0.3 + g * 0.6, 1, t * 7); fx.now(S.streak, k.x, top + 0.9 * g, z + 0.2, 0.02 + far * 0.0014, 0xffa6d8, g * 0.8, 1, Math.PI / 2, 9 * g + 1);
      }
      if (e.air) fx.now(S.glow, k.x, y + 0.3, z, 0.8, MAGENTA, 0.3); else { fx.shadow(k.x, z, 1.9, 1.9, 0.55 * q, k.stand); if (Math.random() < dt * 3 * fx.density && k.z < 70) fx.emit(S.dust, k.x + rnd(-0.6, 0.6), 0.2 + feet, z, 0, 0.8, 0, 0.6, 0.2, 0.8, dust, 0.4, 0); }
    } else {
      const wind = smooth(0, 0.9, e.tell), y = feet - rise * (e.air ? 11 : 2) + back * 0.5 + (e.air ? 0 : Math.abs(Math.sin(t * 3.2 + ph)) * 0.06); k.off = y + 0.8 - e.y; const lean = -0.24 * wind + back * 0.4;
      this.lobber.put(k.x + kick, y, z, yaw, lean, Math.sin(t * 3.2 + ph) * 0.045, s * (1 + wind * 0.07), s * (1 - wind * 0.17 + back * 0.16), s * (1 + wind * 0.07), flash, 0, ph);
      if (wind > 0.02) this.rock.put(k.x, y + (0.75 + wind * 0.5) * s, z - 0.15 + lean, t * 3, t * 2, 0, 0.35 + wind * 0.85);
      fx.now(S.glow, k.x, y + 1.15 * s, z + 0.5, 0.8 + wind * 1.0 + far * 0.012 + Math.sin(t * 9 + ph) * 0.1, HEAT, 0.3 + wind * 0.3); if (Math.random() < dt * (3 + wind * 26) * fx.density) fx.emit(S.glow, k.x + rnd(-0.5, 0.5), y + 1.2 * s, z, rnd(-0.6, 0.6), rnd(2, 4), 0, 0.8, 0.1, 0.03, 0xffb45a, 0.9, 1, 0.3);
      if (!e.air) { fx.shadow(k.x, z, 3.5, 3.5, 0.6 * q, k.stand); if (Math.random() < dt * 4 * fx.density) fx.emit(S.dust, k.x + rnd(-1.3, 1.3), 0.2 + feet, z, 0, 0.7, 0, 0.8, 0.3, 1.2, dust, 0.4, 0); }
    }
  }
  /** Called off rather than killed: drops back into the salt. */
  private sink(k: Kin, fx: Fx, dust: number) {
    const q = 1 - k.gone / SINK, y = k.y + k.off - q * q * (k.air ? 9 : 2.6), z = -k.z, s = SIZE[k.kind]; if (q < 0.2 && !k.air) fx.emit(S.dust, k.x, 0.4 + k.stand, z, rnd(-1, 1), 1, 0, 0.7, 0.4, 1.5, dust, 0.5, 0);
    if (k.kind === 'mite') this.mite.put(k.x, y, z, k.id, 0, 0, s * (1 - q * 0.7)); else if (k.kind === 'spitter') this.spitter.put(k.x, y - 1, z, 0, 0, 0, s, s, s, 0, 0, k.id % 9, k.air ? 2 : 0); else this.lobber.put(k.x, y - 0.8, z, 0, 0, 0, s);
  }
  /** Leapt at the truck: bursts against its side. */
  private pounce(k: Kin, v: GameView, fx: Fx) { const sd = Math.sign(k.x - v.skiff.x) || 1, x = v.skiff.x + sd * 1.05, y = 1.2 + v.skiff.y; fx.emit(S.star, x, y, -1, 0, 0, 0, 0.12, 0.9, 1.6, 0xffb0dc, 1, 1, 0); fx.sparks(8, x, y, -1, 0xff8acb, 9, 0.4); this.shatter(x, y, -1, 6, fx); }
  private shatter(x: number, y: number, z: number, n: number, fx: Fx) { n = Math.ceil(n * (0.4 + 0.6 * fx.density)); for (let i = 0; i < n; i++) fx.emit(S.shard, x, y, z, rnd(-5, 5), rnd(2, 7), rnd(-3, 3), rnd(0.4, 0.8), rnd(0.12, 0.22), 0.08, i % 3 ? 0x4a4c53 : 0xe6dfd0, 1, 0, 0.8, 16, 0, 1, rnd(-9, 9)); for (let i = 0; i < Math.ceil(n / 3); i++) fx.emit(S.dust, x + rnd(-0.3, 0.3), y, z, rnd(-1.5, 1.5), rnd(0.5, 2), 0, rnd(0.45, 0.8), 0.25, rnd(0.8, 1.3), 0xe6dfd0, 0.6, 0, 0.9, 1, 1.5); }

  /** `x`, `y`, `z` as the event gives them. */
  kill(kind: HordeKind, x: number, y: number, z: number, fx: Fx) {
    const k = this.closest(kind, x, z, 4); if (k) { k.dead = true; y += k.off; } z = -z;
    if (kind === 'mite') { fx.emit(S.glow, x, y, z, 0, 0, 0, 0.16, 1.2, 0.4, 0xffb0dc, 0.9, 1, 0.5); this.shatter(x, Math.max(0.3, y), z, 6, fx); return; }
    const big = kind === 'lobber'; fx.emit(S.glow, x, y + 0.3, z, 0, 0, 0, 0.24, big ? 3.6 : 2.4, 0.5, big ? 0xffc890 : 0xffd0ee, 1, 1, 0.3); fx.emit(S.ring, x, y + 0.3, z, 0, 0, 0, 0.28, 0.4, big ? 4.4 : 3, big ? HEAT : MAGENTA, 0.45, 1, 0.4); fx.sparks(big ? 9 : 5, x, y, z, big ? 0xffb45a : 0xfff0d8, 10); this.shatter(x, y, z, big ? 9 : 6, fx);
    for (let i = 0; i < (big ? 6 : 4); i++) fx.chunk(big && i % 2 ? BIT.plate : BIT.leg, x + rnd(-0.4, 0.4), y + rnd(0, 0.8), z, rnd(-6, 6), rnd(4, 9), rnd(-3, 4), rnd(0.7, 1.15), 1.4, k?.air ? 0.85 : 0.35);
  }

  /** The way in for whatever just hit: worked out from the shot nearest the truck, else from the side it came from. */
  entry(v: GameView, fromX: number): Strike {
    let best: Shot | null = null, d = 7; for (const b of this.shots.values()) { const q = Math.abs(b.z) + Math.abs(b.x - v.skiff.x) * 0.5; if (q < d) { d = q; best = b; } }
    const h = this.hit, dx = best ? best.vx : v.skiff.x - fromX, dz = best ? -best.vz : 22, l = Math.hypot(dx, dz) || 1; h.dx = dx / l; h.dz = dz / l;
    // walk back from the middle of the truck to its skin
    const k = Math.min(0.98 / Math.max(0.01, Math.abs(h.dx)), 2.25 / Math.max(0.01, Math.abs(h.dz))); h.x = -h.dx * k; h.z = -h.dz * k; h.y = rnd(0.95, 1.5); return h;
  }

  /** Slivers with a tail, fatter with distance so they never thin out to nothing, and a gleam on the road beneath. */
  private bolts(v: GameView, slip: number, fx: Fx, f: number) {
    for (const b of v.bolts) {
      let r = this.shots.get(b.id); const z = b.z - slip; if (!r) { r = this.spareShots.pop() ?? ({} as Shot); r.id = b.id; r.z0 = Math.max(6, z); r.off = this.closest('spitter', b.x, z, 6)?.off ?? 0; if (r.off) r.off += 0.6; this.shots.set(b.id, r); fx.emit(S.star, b.x, b.y + r.off, -z, 0, 0, 0, 0.1, 0.8 + z * 0.02, 1.5 + z * 0.02, 0xffd0ee, 1, 1, 0); }
      const y = b.y + r.off * smooth(0.25, 1, z / r.z0); r.seen = f; r.x = b.x; r.y = y; r.z = z; r.vx = b.vx; r.vy = b.vy; r.vz = b.vz; if (z < -7) continue;
      const l = Math.hypot(b.vx, b.vy, b.vz) || 1, w = 1 + Math.max(0, z) * 0.022, near = smooth(26, 4, z);
      this.bolt.put(b.x, y, -z, Math.atan2(b.vx, -b.vz), -Math.asin(b.vy / l), 0, w, w, 1 + Math.max(0, z) * 0.006);
      fx.now(S.glow, b.x, y, -z - 0.3, 0.55 + Math.max(0, z) * 0.014, MAGENTA, 0.75); if (v.lift < 0.3 && near > 0 && z > -3) fx.now(S.flatGlow, b.x, 0.07, -z, 0.9, MAGENTA, 0.4 * near, 1, 0, 0.7);
    }
    for (const r of this.shots.values()) if (r.seen !== f) { this.shots.delete(r.id); this.spareShots.push(r); if (Math.abs(r.z) < 3.4 && Math.abs(r.x - v.skiff.x) < 2.4) fx.sparks(4, r.x, r.y, -Math.max(0.6, r.z), v.skiff.shield > 0 ? 0x9ffff0 : 0xffb0dc, 8, 0.3); }
  }
}
