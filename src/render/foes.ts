import * as THREE from 'three';
import type { EnemyKind, EnemyView, GameView, PickupKind } from '../contract';
import { makeMaterial, Pool, U } from './material';
import * as A from './alienModels';
import * as O from './obstacleModels';
import { Kit } from './build';
import { BIT, S, type Bit, type Fx } from './fx';
import { GOLD, MAGENTA, TEAL } from './palettes';
import { smooth } from './scenery';
import { ENEMY_WIDTH } from '../sim/constants';
import { Horde, inHorde } from './horde';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const EMITTERS = [-4, 0, 4] as const;
/** order in which the Anvil's emitters go dark; the middle one holds out longest */
const DARK_AT = [2, 0, 1] as const;
const GHOSTS = 6;
/** Drawn as wide as they really are: modelled half-width at rest against the width that stops the truck. */
const fitted = (kind: keyof typeof ENEMY_WIDTH, half: number) => ENEMY_WIDTH[kind] / 2 / half;
const SKITTER = fitted('scuttler', 1.85), DARTER = fitted('scuttler', 1.3), GRINDER = fitted('roller', 1.96), SPINNER = fitted('roller', 1.7), BULWARK = fitted('hauler', 3.9);
/** Beyond this many metres the big ones are drawn from their plainer models. */
const FAR = 46;
/** Height and depth shrink less than width, so they keep their presence. */
const keep = (s: number, k = 0.5) => s + (1 - s) * k;
/** Both phones must show the same craft for the same id. */
export const isHound = (id: number) => (Math.imul(id | 0, 2654435761) >>> 16) % 2 === 0;

export class Foes {
  readonly group = new THREE.Group();
  private skitter: Pool; private grinder: Pool; private bulwark: Pool; private darter: Pool; private spinner: Pool; private hound: Pool; private shard: Pool; private anvil: Pool; private emit: Pool;
  private pools: Pool[] = []; readonly horde: Horde; private skitterFar: Pool; private grinderFar: Pool; private bulwarkFar: Pool; private shardFar: Pool;
  private low: Pool[]; private tall: Pool[]; private crate: Pool; private air: Record<'low' | 'tall' | 'crate', Pool>; private pick: Record<PickupKind, Pool>; private spear: Pool; private beams: Pool;
  // the boss's own small drama
  private seen = false; private entered = 9; private lit = 3; private bx = 0; private by = 13; private bz = -55; private dying = -1; private dieStage = 0; private leaving = -1;
  // craft that peel off rather than being shot
  private last = new Float64Array(GHOSTS * 5); private lastN = 0; private ghost = new Float32Array(GHOSTS * 6);
  /** beams: one slot per warning, so the burst leaves from where the sight line came */
  private beam = [0, 1, 2, 3, 4, 5].map(() => ({ t: 0, lx: 0, w: 4, x: 0, y: 10, z: -45, seen: -9, block: false })); private rocket: Pool;
  /** rockets: id, first progress and time seen (to tell when it will land), last trail position */
  private fly = [0, 1, 2, 3, 4, 5, 6, 7].map(() => ({ id: -1, p0: 0, t0: 0, x: 0, y: 0, z: 0, rock: false }));
  /** sideways speed of whatever is hopping, by id */
  private side = new Float32Array(64 * 3); private wide = new Map<Pool, number>();

  constructor(spear: THREE.BufferGeometry) {
    const foe = makeMaterial({ rim: 1.0, fogCap: 0.8 }), boss = makeMaterial({ rim: 0.7, fogCap: 0.6 }), solid = makeMaterial({ rim: 0.4, fogCap: 0.88 }), gift = makeMaterial({ rim: 0.8, fogCap: 0.6 });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const p = new Pool(g, m, n); this.group.add(p.mesh); this.pools.push(p); return p; };
    this.skitter = add(A.skitter(), foe, 12); this.grinder = add(A.grinder(), foe, 9); this.bulwark = add(A.bulwark(), foe, 4); this.darter = add(A.darter(), foe, 12); this.spinner = add(A.spinner(), foe, 9);
    this.hound = add(A.rotorHound(), foe, 8 + GHOSTS); this.shard = add(A.shardSkiff(), foe, 8 + GHOSTS); this.anvil = add(A.anvil(), boss, 1); this.emit = add(A.emitter(), boss, 3);
    this.skitterFar = add(A.distant(A.skitter), foe, 12); this.grinderFar = add(A.distant(A.grinder), foe, 9); this.bulwarkFar = add(A.distant(A.bulwark), foe, 4); this.shardFar = add(A.distant(A.shardSkiff), foe, 8 + GHOSTS); this.horde = new Horde((g, n) => add(g, foe, n));
    this.low = [O.lowBags, O.lowWire, O.lowBar].map((f) => add(f(), solid, 26)); this.tall = [O.tallWall, O.tallTrap, O.tallTruck].map((f) => add(f(), solid, 26)); this.crate = add(O.crates(), solid, 26);
    this.air = { low: add(O.airLow(), solid, 20), tall: add(O.airTall(), solid, 20), crate: add(O.airCrate(), solid, 20) };
    this.pick = { core: add(O.pickCore(), gift, 24), magnet: add(O.pickPower('magnet'), gift, 3), overdrive: add(O.pickPower('overdrive'), gift, 3), doubleJump: add(O.pickPower('doubleJump'), gift, 3), shield: add(O.pickPower('shield'), gift, 3), repair: add(O.pickPower('repair'), gift, 3) };
    // how wide each obstacle was built, so it can be fitted to the width that really stops you
    for (const p of [...this.low, ...this.tall, this.crate, ...Object.values(this.air)]) { const g = p.mesh.geometry; g.computeBoundingBox(); this.wide.set(p, 2 * Math.max(-g.boundingBox!.min.x, g.boundingBox!.max.x)); }
    this.wide.set(this.air.tall, 4); this.rocket = add(A.rocket(), foe, 8);
    this.spear = add(spear, gift, 8); this.beams = add(new Kit(9).cyl(0.5, 0.5, 1, 8, 0xffffff, { p: [0, 0, 0.5], r: [Math.PI / 2, 0, 0], glow: 1, jitter: 0, hard: true }).bake(), makeMaterial({ rim: 0, fogCap: 0.2 }), 8);
  }
  reset() { this.horde.reset(); this.seen = false; this.entered = 9; this.lit = 3; this.dying = -1; this.leaving = -1; this.lastN = 0; this.ghost.fill(0); for (const b of this.beam) { b.t = 0; b.seen = -9; } for (const f of this.fly) f.id = -1; }
  /** Fill `w` metres centred on `x` with one or more copies, stretched only a little. */
  private fit(p: Pool, x: number, y: number, z: number, w: number, yaw: number, roll = 0, phase = 0) { const b = this.wide.get(p)!, n = Math.max(1, Math.round(w / b)), s = w / n / b, h = 0.72 + 0.28 * Math.min(1.1, s); for (let i = 0; i < n; i++) p.put(x - w / 2 + (i + 0.5) * w / n, y, z, yaw, 0, roll, s, h, h, 0, 0, phase + i); }

  update(v: GameView, dt: number, slip: number, scroll: number, fx: Fx, dust: number, stand: (x: number, z: number) => number) {
    const t = U.uTime.value; for (const p of this.pools) p.begin();
    let big = false; this.findLeavers(v);
    this.horde.update(v, dt, slip, scroll, fx, dust, stand);
    for (const e of v.enemies) { if (inHorde(e.kind)) continue; const z = -(e.z - slip); if (z > 9) continue; if (e.kind === 'moth') { big = true; this.boss(v, e.x, e.y, z, e.hp / e.maxHp, e.tell, e.sinceHit < 0.09 ? 1 - e.sinceHit / 0.12 : 0, dt, fx); } else this.foe(e, z, dt, t, fx, dust); }
    if (this.seen && !big && this.dying < 0 && this.leaving < 0 && !v.over) this.leaving = 0;
    if (this.leaving >= 0) { const k = this.leaving += dt; this.anvil.put(this.bx + k * k * 4, this.by + k * k * 8, this.bz - k * 24, -0.3 * smooth(0, 2, k), 0.2, -0.2 * smooth(0, 2, k), 1, 1, 1, 0, 0, 0, 0.5); if (k > 3) { this.leaving = -1; this.seen = false; } }
    if (this.dying >= 0) this.death(dt, scroll, fx, dust);
    this.drawGhosts(dt, fx);

    for (const o of v.obstacles) {
      if (o.kind === 'chasm') continue; const z = -(o.z - slip); if (z > 5.5) continue; const a = Math.sin(o.id * 12.9) * 0.08;
      if (o.air) { const b = Math.sin(t * 1.4 + o.id) * 0.1; this.fit(this.air[o.kind], o.x, b, z, o.width, a * 0.3, Math.sin(t * 0.9 + o.id) * 0.04, o.id % 9); if (o.kind === 'tall' && Math.random() < dt * 14) fx.emit(S.puff, o.x + rnd(-0.6, 0.6), 4.5, z, rnd(-0.5, 0.5), 1.8, 0, 1, 0.4, 1.7, 0x4a4442, 0.5, 0, 1); continue; }
      const i = o.id % 3; this.fit(o.kind === 'low' ? this.low[i]! : o.kind === 'tall' ? this.tall[i]! : this.crate, o.x, 0, z, o.width, a * 0.4);
      fx.shadow(o.x, z, o.width * 1.2, o.kind === 'low' ? 2.2 : 3.4, 0.55);
      if (o.kind === 'tall' && i === 2 && Math.random() < dt * 4 && z > -80) fx.emit(S.puff, o.x, 2.4, z, 0.3, 1.6, 0, 1.3, 0.3, 1.6, 0x3b3633, 0.45, 0, 1);
    }
    for (const p of v.pickups) {
      const z = -(p.z - slip); if (z > 9) continue; const core = p.kind === 'core', bob = Math.sin(t * 3.4 + p.id) * 0.13, C = core || p.kind === 'overdrive' || p.kind === 'repair' ? GOLD : TEAL;
      const pull = v.power.magnet > 0 && core && p.z > 0 ? smooth(22, 3, p.z) : 0, x = p.x + (v.skiff.x - p.x) * pull;
      this.pick[p.kind].put(x, p.y + 0.35 + bob, z, core ? t * 3 + p.id : Math.sin(t * 1.6 + p.id) * 0.5, 0, 0, core ? 1 : 1.1); fx.now(S.glow, x, p.y + 0.4 + bob, z, core ? 1.2 : 1.7, C, core ? 0.4 : 0.24);
      fx.now(S.glow, x, p.y + 1.7, z, 0.4, C, core ? 0.2 : 0.3, 1, Math.PI / 2, 7); if (v.lift < 0.1) fx.shadow(x, z, 1.7, 1.7, 0.4);
    }
    for (const h of v.harpoonsInFlight) {
      const x = h.x, y = h.y, z = -h.z, f = Math.max(1, h.z + 2); this.spear.put(x, y, z, Math.atan2(-(x - v.skiff.x), f), Math.atan2(y - 3, f), t * 9, 1.7);
      fx.now(S.glow, x, y, z + 0.6, 1.0, 0xffb45a, 0.95); fx.now(S.glow, x, y, z, 1.3, TEAL, 0.5);
      for (let i = 0; i < 2; i++) fx.emit(S.puff, x + rnd(-0.1, 0.1), y, z + rnd(0.4, 1.5), rnd(-0.5, 0.5), rnd(-0.3, 0.5), 0, rnd(0.4, 0.8), 0.16, 0.8, 0xd8d0c2, 0.55, 0, 0.5, 0, 1);
    }
    this.lasers(v, dt, t, fx); this.rockets(v, dt, t, fx); for (const p of this.pools) p.end();
  }

  /** 0..1, how fast something is crossing the road. */
  private sideways(e: EnemyView, dt: number) { const o = e.id % 64 * 3, s = this.side; if (s[o] !== e.id) { s[o] = e.id; s[o + 1] = e.x; s[o + 2] = 0; } if (dt > 0) { s[o + 2]! += (Math.min(1, Math.abs(e.x - s[o + 1]!) / dt / 7) - s[o + 2]!) * Math.min(1, dt * 12); s[o + 1] = e.x; } return s[o + 2]!; }
  private foe(e: EnemyView, z: number, dt: number, t: number, fx: Fx, dust: number) {
    const ph = (e.id % 97) * 0.37, flash = e.sinceHit < 0.09 ? 1 - e.sinceHit / 0.12 : 0, x = e.x + (e.sinceHit < 0.12 ? Math.sin(e.sinceHit * 90) * 0.12 : 0), hurt = 1 - e.hp / e.maxHp;
    if (e.kind === 'scuttler') { // crouches and leans the way it will go, then springs
      const f = this.sideways(e, dt), hop = Math.sin(Math.min(1, f) * Math.PI * 0.5), wind = smooth(0, 0.7, e.tell) * (1 - Math.min(1, f * 4)), base = e.air ? Math.sin(t * 2.4 + ph) * 0.14 : 0, y = e.y - 1 + (e.air ? hop * 0.7 : hop * 1.4) + base;
      if (e.air) this.darter.put(x, y + 0.75, z, e.tellDir * 0.3 * e.tell, wind * 0.3 - hop * 0.2, -e.tellDir * (wind * 0.35 + hop * 0.8), DARTER, keep(DARTER), keep(DARTER), flash, e.tell, ph, wind); else { (z < -FAR ? this.skitterFar : this.skitter).put(x, y, z, e.tellDir * (0.2 * e.tell + hop * 0.4), -hop * 0.2, -e.tellDir * (wind * 0.16 + hop * 0.4), SKITTER, keep(SKITTER, 0.65), keep(SKITTER, 0.55), flash, e.tell, ph, wind); fx.shadow(e.x, z, 2.5 - hop * 0.6, 2.8 - hop, 0.6 - hop * 0.25); }
      fx.now(S.glow, x + 0.11, y + 0.64, z + 0.2, 0.95 + e.tell, MAGENTA, 0.32 + e.tell * 0.4);
      if (e.tell > 0.05 && e.tellDir) for (let i = 0; i < 3; i++) fx.now(S.chevron, e.x + e.tellDir * (1.9 + i * 0.85), 1.3 + y, z + 0.3, 0.55, i === Math.floor(t * 9) % 3 ? 0xffffff : MAGENTA, Math.min(1, e.tell * 2), 0.3, -e.tellDir * Math.PI / 2);
      if (!e.air && Math.random() < dt * 5 && z > -70) fx.emit(S.puff, e.x + rnd(-1.4, 1.4), 0.2, z, 0, 0.8, 0, 0.5, 0.2, 0.7, dust, 0.4, 0);
    } else if (e.kind === 'roller') {
      const open = 0.1 + 0.4 * Math.max(0, Math.sin(t * 2.6 + ph)) ** 3 + (e.sinceHit < 0.25 ? 0.5 : 0) + smooth(45, 12, -z) * 0.2;
      if (e.air) { this.spinner.put(x, 1.35 + Math.sin(t * 2 + ph) * 0.1, z, 0, 0.1, 0, SPINNER, SPINNER, keep(SPINNER), flash, e.tell, ph); fx.now(S.glow, x, 1.35, z - 0.2, 1.4 + open, MAGENTA, 0.45); }
      else { (z < -FAR ? this.grinderFar : this.grinder).put(x, e.y - 1 + Math.abs(Math.sin(t * 7 + ph)) * 0.08, z, Math.sin(t * 2 + ph) * 0.05, 0, 0, GRINDER, 0.94, 0.94, flash, e.tell, ph, open); fx.shadow(e.x, z, 2.9, 3.4, 0.65); fx.now(S.glow, x, 1.25, z - 0.9, 1.5 + open, MAGENTA, 0.3 + open * 0.4); if (Math.random() < dt * 16 && z > -80) { fx.emit(S.dust, e.x + rnd(-1.3, 1.3), 0.4, z - 1, 0, 1.4, -2, 0.7, 0.4, 1.6, dust, 0.5, 0); if (Math.random() < 0.4) fx.sparks(1, e.x + rnd(-1, 1), 0.2, z + 0.8, 0xffb05a, 6); } }
    } else if (e.kind === 'hauler') {
      (z < -FAR ? this.bulwarkFar : this.bulwark).put(x, e.y - 1.8 + Math.sin(t * 5) * 0.04, z, 0, Math.sin(t * 2.5) * 0.012, Math.sin(t * 2.5 + 1) * 0.014, BULWARK, keep(BULWARK, 0.7), keep(BULWARK), flash, e.tell, ph, hurt); fx.shadow(e.x, z, 6.4, 6, 0.7); fx.now(S.glow, x + 0.3, 2.05, z + 1.5, 1.5 + hurt * 2.2, MAGENTA, 0.36 + hurt * 0.3);
      if (e.sinceHit < 0.03) fx.chunk(BIT.plate, x + rnd(-2, 2), rnd(1.5, 3.4), z + 2, rnd(-4, 4), rnd(3, 8), rnd(2, 6), rnd(0.6, 1.3), 1.4, 0.2); if (Math.random() < dt * 8) fx.emit(S.dust, e.x + rnd(-2, 2), 0.4, z + 1, 0, 1, 0, 0.9, 0.5, 1.8, 0xcfc7b6, 0.4, 0);
    } else { // gunships bank into their drift; both kinds steady themselves before they fire
      const hound = isHound(e.id), bank = Math.cos(t * 0.7 + ph) * 0.24 * (1 - e.tell * 0.7), wob = hurt > 0.4 ? Math.sin(t * 13 + ph) * 0.09 * hurt : 0;
      if (hound) { this.hound.put(x, e.y, z, -bank * 0.5, 0.2 - e.tell * 0.12 + wob, bank + wob, 1.55, 1.55, 1.55, flash, 0, ph); for (const s of [-1, 1]) fx.now(S.ring, x + s * 2.5 * Math.cos(bank), e.y + 0.85 + s * bank * 2.4, z + 0.2, 1.3, 0xb9c0c4, 0.18, 0.2, bank, 1); if (hurt > 0.4 && Math.random() < dt * 14) fx.emit(S.puff, x + 2.4, e.y + 0.6, z, rnd(-0.5, 0.5), 1.4, 0, 0.8, 0.3, 1.2, 0x47423f, 0.55, 0, 0.4); }
      else (z < -FAR ? this.shardFar : this.shard).put(x, e.y, z, -bank * 0.7, 0.42 - e.tell * 0.2, bank * 1.2 + wob, 1.6, 1.6, 1.6, flash, 0, ph, smooth(0, 0.8, e.tell));
      const cy = hound ? e.y - 0.62 : e.y - 0.4; fx.now(S.glow, x, cy, z + 2.2, (hound ? 1.2 : 2.0) + e.tell * 2.4 + Math.sin(t * 5 + ph) * 0.12, MAGENTA, 0.55 + e.tell * 0.4);
      if (e.tell > 0) { fx.now(S.bracket, x, cy, z + 2.5, 5.2 - e.tell * 2.6, MAGENTA, e.tell, 0.2, e.tell * 0.8); for (let i = 0; i < 4; i++) { const a = i * 1.57 + t * 7, q = (1 - (t * 2.2 + i * 0.25) % 1) * 1.9; fx.now(S.streak, x + Math.cos(a) * q, cy + Math.sin(a) * q, z + 2.5, 0.09, 0xffb5de, e.tell, 1, a + Math.PI, 5); } }
      if (!e.air && e.y < 14) fx.shadow(e.x, z, 6, 4, 0.2); if (hound && z > -55 && Math.random() < dt * 5) fx.emit(S.dust, e.x + rnd(-3, 3), 0.3, z, rnd(-3, 3), 0.5, rnd(-2, 2), 0.8, 0.5, 2.0, dust, 0.28, 0);
    }
  }

  // ------------------------------------------------------------ lasers: a thin sight line while it charges, one thick burst at impact
  private lasers(v: GameView, dt: number, t: number, fx: Fx) {
    for (const s of v.strikes) {
      const lx = s.x, p = s.progress, ex = s.fromX, ey = s.fromY - 0.6, ez = -(s.fromZ - 2.4), b = this.beam[s.id % this.beam.length]!; b.x = ex; b.y = ey; b.z = ez; b.lx = lx; b.w = s.width; b.seen = t;
      fx.strikes.put(lx, 0.07, -22, 0, 0, 0, s.width, 1, 52, p); if (p >= 1) continue;
      // the sight settles on the marked strip and stays inside it
      const tz = -40 + 40 * smooth(0, 0.85, p); this.line(ex, ey, ez, lx, 0.1, tz, 0.035 + p * 0.03, MAGENTA, fx, 0.7);
      fx.now(S.glow, lx, 0.12, tz, 0.5 + p * 0.7, MAGENTA, 0.9); fx.now(S.star, ex, ey, ez, 0.7 + p * p * 3.2, 0xffd0ee, 0.35 + p * 0.65, 1, t * 5); fx.now(S.glow, ex, ey, ez, 1.2 + p * 2.4, MAGENTA, 0.9);
    }
    for (const b of this.beam) {
      if (b.t <= 0) continue; b.t -= dt; const lx = b.lx, k = b.t / 0.26, w = Math.sin(Math.min(1, k * 1.5) * Math.PI * 0.5);
      // lands level with the truck, then burns away up the marked strip, never sideways
      const tz = b.block ? -2.6 : 1 - (1 - k) * 34, ty = b.block ? 1.6 : 0.05; this.line(b.x, b.y, b.z, lx, ty, tz, 0.42 * w, 0xff6cc0, fx, 1); this.line(b.x, b.y, b.z, lx, ty, tz, 0.2 * w, 0xffffff, fx, 0);
      fx.now(S.star, lx, ty + 0.3, tz, 3.4 * w, 0xffe2f4, 1, 1, t * 9); fx.now(S.flatGlow, lx, 0.1, tz, 2.6 * w, MAGENTA, 0.9);
      if (b.block) { fx.sparks(4, lx, ty, tz, 0x9ffff0, 14, 0.2); }
      else { fx.sparks(3, lx, 0.2, tz, 0xffb0dc, 9, 0.9); fx.emit(S.flatGlow, lx + rnd(-0.2, 0.2), 0.08, tz, 0, 0, 0, 1.3, 0.8, 0.5, 0xff7a3a, 0.8, 0.8, 1); fx.emit(S.puff, lx + rnd(-0.5, 0.5), 0.3, tz, rnd(-0.4, 0.4), 1.8, 0, 0.9, 0.3, 1.3, 0x4a4240, 0.5, 0, 1); }
      U.uLamp.value.set(lx, 1.5, tz, 1.5 * k);
    }
  }
  fire(x: number, block: boolean) { let b = this.beam[0]!, best = 99; for (const q of this.beam) { const d = Math.abs(q.lx - x) + (U.uTime.value - q.seen) * 4; if (d < best) { best = d; b = q; } } b.lx = x; b.t = 0.26; b.block = block; }

  // ------------------------------------------------------------ rockets: grey smoke, orange flame, red and white ring. Never magenta
  private rockets(v: GameView, dt: number, t: number, fx: Fx) {
    for (const r of v.rockets) {
      const f = this.fly[r.id % this.fly.length]!, x = r.x, y = r.y, z = -r.z; if (f.id !== r.id) { f.id = r.id; f.p0 = r.progress; f.t0 = v.time; f.x = x; f.y = y; f.z = z; f.rock = this.horde.threw(x, y, -z); }
      const rate = v.time - f.t0 > 0.05 ? (r.progress - f.p0) / (v.time - f.t0) : 0.45, left = Math.max(0, (1 - r.progress) / Math.max(0.1, rate));
      // the ring rides on the road toward the spot, and is level with the truck as the rocket lands
      const gz = -Math.min(90, left * v.speed), dx = r.targetX - x, dy = 0.2 - y, dz = -z, l = Math.hypot(dx, dz) || 1, near = 1 - Math.min(1, left / 1.6), blink = 0.75 + 0.25 * Math.sin(t * (10 + near * 22));
      if (f.rock) { this.horde.rock.put(x, y, z, t * 4, t * 5.5, 0, 1.5, 1.5, 1.5, r.sinceHit < 0.1 ? 1 - r.sinceHit / 0.12 : 0); if (dt > 0 && Math.random() < 0.7) fx.emit(S.glow, x + rnd(-0.4, 0.4), y, z, rnd(-1, 1), rnd(-1, 2), 0, 0.6, 0.2, 0.05, 0xffb45a, 1, 1, 0.3, 5); }
      else this.rocket.put(x, y, z, Math.atan2(dx, dz) + Math.PI, Math.atan2(dy, l), t * 7, 1.5, 1.5, 1.5, r.sinceHit < 0.1 ? 1 - r.sinceHit / 0.12 : 0);
      const bx = x - dx / l * 1.1, by = y - dy / l * 1.1, bz = z - dz / l * 1.1; fx.now(S.glow, bx, by, bz, 1.5 + Math.random() * 0.4, 0xff8a2a, 1); fx.now(S.glow, bx, by, bz, 0.6, 0xfff0c0, 1);
      const step = Math.hypot(x - f.x, y - f.y, z - f.z), n = f.rock ? Math.min(3, Math.ceil(step / 1.6)) : Math.min(5, Math.ceil(step / 0.9)); if (dt > 0) { for (let i = 0; i < n; i++) { const k = i / n; fx.emit(S.puff, bx + (f.x - x) * k, by + (f.y - y) * k, bz + (f.z - z) * k, rnd(-0.4, 0.4), rnd(0, 0.6), rnd(-0.4, 0.4), f.rock ? 0.6 : rnd(0.6, 0.95), 0.32, f.rock ? 0.9 : rnd(0.85, 1.2), f.rock ? 0x5a4a42 : i % 3 ? 0xe4ded4 : 0xb8b0a8, f.rock ? 0.5 : 0.55, 0, 0.25, -0.2, 1); } f.x = x; f.y = y; f.z = z; }
      const R = r.radius; fx.now(S.target, r.targetX, 0.09, gz, R, 0xe8281c, blink, 0, t * 1.2); fx.now(S.target, r.targetX, 0.1, gz, R * (1.02 + 1.1 * (1 - near) * (1 - (t * 1.3) % 1)), 0xffffff, 0.35 * (t * 1.3 % 1), 0, -t); fx.now(S.glow, r.targetX, 1.6, gz, 0.22, 0xff4a2a, 0.75 * blink, 1, Math.PI / 2, 9);
    }
  }
  /** Landed: dirt thrown up in a ring, clods, a scorch left behind. */
  rocketLand(x: number, block: boolean, fx: Fx, dust: number) {
    fx.blast(x, 0.9, -0.5, false, dust); fx.emit(S.flatGlow, x, 0.08, 0, 0, 0, 0, 1.6, 1.8, 1.3, 0x1c1512, 0.9, 0, 1); if (block) return;
    for (let i = 0; i < 16 * fx.density + 6; i++) { const a = rnd(0, 6.283), u = rnd(1.5, 6); fx.emit(S.dust, x + Math.cos(a) * 0.7, 0.4, Math.sin(a) * 0.7, Math.cos(a) * u, rnd(4, 11), Math.sin(a) * u, rnd(0.7, 1.2), 0.5, rnd(1.4, 2.6), i % 3 ? dust : 0x4a3c30, 0.75, 0, 0.6, 9, 0.6); } for (let i = 0; i < 9; i++) fx.chunk(i % 2 ? BIT.tar : BIT.plate, x + rnd(-1, 1), 0.5, rnd(-1, 1), rnd(-8, 8), rnd(7, 14), rnd(-3, 5), rnd(0.3, 0.7), 1.2, 0.5);
  }
  rocketDown(x: number, y: number, z: number, fx: Fx) { fx.blast(x, Math.max(5.1, y), -z, false, 0x6a6864); fx.sparks(14, x, y, -z, 0xffe0a0, 13, 0.3); for (let i = 0; i < 7; i++) fx.emit(S.puff, x, y, -z, rnd(-5, 5), rnd(-3, 5), rnd(-3, 3), rnd(0.8, 1.3), 0.5, rnd(1.4, 2.4), i % 2 ? 0xd8d0c6 : 0x5a524e, 0.75, 0, 0.4, 0.5, 1.6); for (let i = 0; i < 4; i++) fx.chunk(BIT.gear, x, y, -z, rnd(-6, 6), rnd(1, 7), rnd(-2, 5), 0.6, 1.4, 0.6); }
  private line(x: number, y: number, z: number, tx: number, ty: number, tz: number, w: number, hex: number, fx: Fx, bloom: number) {
    const dx = tx - x, dy = ty - y, dz = tz - z, l = Math.hypot(dx, dy, dz) || 1; this.beams.put(x, y, z, Math.atan2(dx, dz), -Math.asin(dy / l), 0, w * 2, w * 2, l, hex === 0xffffff ? 1 : 0, hex === 0xffffff ? 0 : 1);
    if (bloom) for (let i = 0; i < 7; i++) { const k = (i + 0.5) / 7; fx.now(S.glow, x + dx * k, y + dy * k, z + dz * k, w * 5 + 0.25, MAGENTA, 0.3 * bloom, 1); }
  }

  // ------------------------------------------------------------ boss
  private boss(v: GameView, x: number, y: number, z: number, hp: number, tell: number, flash: number, dt: number, fx: Fx) {
    if (!this.seen) { this.seen = true; this.entered = 0; this.lit = 3; this.leaving = -1; }
    this.entered += dt; this.bx = x; this.by = y; this.bz = z; const inn = 1 - smooth(0, 2.4, this.entered), t = U.uTime.value, rage = 1 - hp;
    const px = x, py = y + inn * 22, pz = z - inn * 34, roll = Math.sin(v.time * 0.5) * (0.03 + rage * 0.05);
    this.anvil.put(px, py + 0.6, pz - 1.5, Math.sin(v.time * 0.23) * 0.05, 0.12 + inn * 0.12, roll, 1, 1, 1, flash * 0.35, tell * 0.25, 0, rage);
    // shoulders the cloud aside as it comes down
    if (inn > 0.02) for (let i = 0; i < 2; i++) fx.emit(S.dust, px + rnd(-12, 12), py - 2, pz + 3, rnd(-7, 7), rnd(-1, 2), rnd(2, 6), 1.3, 2, 6, 0xd8d2c8, 0.55 * Math.min(1, inn * 3), 0, 0);
    fx.now(S.glow, px, py - 3, pz - 3, 7, 0xff5a20, 0.13 + 0.03 * Math.sin(t * 11), 1, 0, 1.5); const now = Math.ceil(hp * 3 - 1e-6);
    for (let i = 0; i < 3; i++) {
      const on = DARK_AT[i]! < now, lx = px + EMITTERS[i]!, ly = py + Math.sin(t * 1.7 + i * 2) * 0.1; this.emit.put(lx, ly, pz + 2.4, 0, 0.1, Math.sin(t * 0.9 + i) * 0.1, 1.05, 1.05, 1.05, on ? flash : -1, on ? tell * 0.5 : 0);
      if (on) { fx.now(S.glow, lx, ly, pz + 3.4, 3.0 + tell * 2.4 + Math.sin(t * 6 + i) * 0.25, MAGENTA, 0.6); if (inn < 0.1) fx.now(S.bracket, lx, ly, pz + 3.8, 2.1 + Math.sin(t * 4) * 0.1, 0xffb5de, 0.75, 0.2, t * 0.7); } else if (Math.random() < dt * 9) fx.emit(S.puff, lx, ly + 0.4, pz + 2.8, rnd(-0.6, 0.6), 2, 0, 1, 0.5, 2, 0x47423f, 0.6, 0, 0.1);
    }
    if (now < this.lit) { for (let i = 0; i < 3; i++) if (DARK_AT[i]! >= now && DARK_AT[i]! < this.lit) this.burst(px + EMITTERS[i]!, py, pz + 3, fx); for (let i = 0; i < 9; i++) fx.chunk(i % 3 ? BIT.plate : BIT.leg, px + rnd(-9, 9), py + rnd(0, 4), pz + 3, rnd(-5, 5), rnd(-1, 5), rnd(1, 7), rnd(2, 4.5), 3.4, 0.9); this.lit = now; }
  }
  private burst(x: number, y: number, z: number, fx: Fx) { fx.blast(x, y, z, true, 0x6a6864); for (let i = 0; i < 6; i++) fx.chunk(BIT.ember, x, y, z, rnd(-7, 7), rnd(1, 9), rnd(-1, 7), rnd(0.8, 1.5), 3, 0.98); fx.emit(S.ring, x, y, z, 0, 0, 0, 0.4, 1, 9, MAGENTA, 0.4, 1, 0); }
  private death(dt: number, scroll: number, fx: Fx, dust: number) {
    const k = this.dying += dt, fall = Math.max(0, k - 1.5), x = this.bx + fall * 1.5, y = this.by - fall * fall * 4.2, z = this.bz + fall * 4;
    if (this.dieStage < 3 && k > 0.12 + this.dieStage * 0.42) { this.burst(x + EMITTERS[[0, 2, 1][this.dieStage]!]!, y, z + 3, fx); this.dieStage++; }
    if (this.dieStage === 3 && k > 1.45) { this.dieStage = 4; fx.blast(x, y + 2, z + 2, true, dust); fx.blast(x - 6, y + 1, z + 2, true, dust); for (let i = 0; i < 22; i++) fx.chunk(i % 3 ? BIT.plate : BIT.leg, x + rnd(-10, 10), y + rnd(-1, 5), z + rnd(-1, 4), rnd(-7, 7), rnd(0, 9), rnd(0, 7), rnd(1.6, 4.4), 4.5, 0.93); }
    if (y < 1) {
      fx.blast(x, 1.5, z, true, dust); fx.blast(x + 5, 1.5, z, true, dust); fx.emit(S.flatRing, x, 0.2, z, 0, 0, 0, 1.2, 3, 38, 0xfff0d0, 0.9, 1, 1); fx.emit(S.flatRing, x, 0.2, z, 0, 0, 0, 0.8, 1, 24, MAGENTA, 0.8, 1, 1);
      for (let i = 0; i < 18; i++) fx.emit(S.dust, x + rnd(-9, 9), rnd(0.5, 3), z + rnd(-2, 2), rnd(-9, 9), rnd(1, 6), rnd(-2, 5), rnd(1.2, 2.4), 2, rnd(5, 8), i % 3 ? dust : 0xe6dfd0, 0.7, 0, 0.9, 0.4, 1.2); for (let i = 0; i < 16; i++) fx.chunk((i % 2) as Bit, x + rnd(-6, 6), 1.5, z, rnd(-12, 12), rnd(6, 16), rnd(-2, 10), rnd(1.4, 3.6), 3.5, 0.6); this.dying = -1; this.seen = false; return;
    }
    const wob = Math.sin(k * 22) * 0.03 * Math.min(1, k * 2); this.anvil.put(x, y + 0.6, z - 1.5, fall * 0.12, 0.12 + fall * 0.24, wob - fall * 0.26, 1, 1, 1, Math.max(0, Math.sin(k * 30)) * 0.3, 0.2, 0, Math.min(1, 0.7 + k * 0.3)); for (let i = 0; i < 3; i++) if (i >= this.dieStage) this.emit.put(x + EMITTERS[[0, 2, 1][i]!]!, y, z + 2.4, 0, 0, wob * 2, 1.05, 1.05, 1.05, -1);
    if (Math.random() < dt * 50) fx.emit(S.puff, x + rnd(-9, 9), y + rnd(0, 4), z + 1, rnd(-1, 1), 2, 0, 1.4, 1.2, 4, Math.random() < 0.35 ? 0xff8a3a : 0x47423f, 0.7, 0, scroll > 0 ? 0.05 : 0);
  }

  // ------------------------------------------------------------ kills
  kill(kind: EnemyKind, x: number, y: number, z: number, fx: Fx, dust: number, air: boolean) {
    if (inHorde(kind)) return this.horde.kill(kind, x, y, z, fx);
    let hound = false; if (kind === 'kite') for (let i = 0; i < this.lastN; i++) { const o = i * 5, L = this.last; if (Math.hypot(L[o + 1]! - x, L[o + 2]! - y, L[o + 3]! - z) < 3) { L[o + 3] = 999; hound = isHound(L[o]!); } }
    z = -z; const salt = (n: number, r: number, h: number) => { for (let i = 0; i < n * fx.density; i++) fx.emit(S.dust, x + rnd(-r, r), h + rnd(-r, r) * 0.5, z + rnd(-r, r) * 0.5, rnd(-3, 3), rnd(0.5, 3), rnd(-2, 2), rnd(0.6, 1.3), 0.4, rnd(1.2, 2.4), 0xe6dfd0, 0.6, 0, 0.8, 1.5, 1.5); };
    if (kind === 'moth') { this.dying = 0; this.dieStage = 0; this.bx = x; this.by = y; this.bz = z; return; }
    if (kind !== 'kite' || !hound) { // strands snap, core flares, plates scatter and crumble to salt
      const n = kind === 'hauler' ? 15 : kind === 'roller' ? 9 : 6, r = kind === 'hauler' ? 3 : 0.9, h = kind === 'kite' ? y : kind === 'hauler' ? 2.4 : 1, q = kind === 'hauler' ? 2.2 : kind === 'roller' ? 1.5 : 1.2;
      fx.emit(S.glow, x, h, z, 0, 0, 0, 0.2, 2.5 * q, 0.4, 0xffd0ee, 1, 1, 0.3); fx.emit(S.ring, x, h, z, 0, 0, 0, 0.28, 0.5, 3.4 * q, MAGENTA, 0.45, 1, 0.4); fx.sparks(8, x, h, z, 0xfff0d8, 10);
      for (let i = 0; i < n; i++) { const a = i / n * 6.283; fx.chunk(i % 3 === 2 ? BIT.leg : BIT.plate, x + rnd(-r, r), h + rnd(-0.4, 0.8), z + rnd(-0.6, 0.6), Math.cos(a) * rnd(4, 9), Math.abs(Math.sin(a)) * 9 + 2, rnd(-3, 5), rnd(0.7, 1.3) * q, 1.7, kind === 'kite' || air ? 0.85 : 0.35, kind === 'kite' && i % 2 ? 1 : 0); }
      fx.chunk(BIT.ember, x, h, z, rnd(-2, 2), 7, 0, q, 1.6, 0.5); salt(kind === 'hauler' ? 14 : 5, r + 0.4, h);
    } else { // machine: rotor comes off first and spins away on its own, hull goes down smoking
      for (let i = 0; i < 5; i++) fx.chunk(i % 2 ? BIT.wing : BIT.plate, x + rnd(-1.5, 1.5), y, z, rnd(-5, 5), rnd(0, 6), rnd(-1, 4), rnd(0.9, 1.7), 3, 0.8); fx.chunk(BIT.gear, x + 2, y + 0.6, z, 8, 7, 3, 1.7, 3.5, 0.9, 1); fx.chunk(BIT.gear, x - 2, y + 0.4, z, -4, 2, 2, 1.5, 3, 0.85); fx.chunk(BIT.ember, x, y - 0.5, z, 0, -3, 0, 1.4, 4, 0.8);
      for (let g = 0; g < GHOSTS; g++) if (this.ghost[g * 6]! <= 0) { this.ghost.set([2.6, x, y, -z, 1, 2], g * 6); break; } salt(3, 0.8, y); fx.dust(2, x, y, z, dust, 1.4, 2);
    }
  }
  smash(x: number, y: number, z: number, fx: Fx, dust: number) {
    z = -z - 1; for (let i = 0; i < 12; i++) fx.chunk(i % 4 ? BIT.plank : BIT.wing, x + rnd(-1.4, 1.4), y + rnd(0, 1.8), z, rnd(-8, 8), rnd(4, 12), rnd(-16, -4), rnd(0.6, 1.2), 1.6, 0.75); fx.emit(S.glow, x, 1.6, z, 0, 0, 0, 0.18, 1.2, 3, 0xffa04a, 0.9, 1, 0.5);
    for (let i = 0; i < 5; i++) fx.emit(S.puff, x + rnd(-1, 1), 1.5, z, rnd(-3, 3), rnd(2, 5), rnd(-6, 0), 0.5, 0.4, 1.4, 0xff8a34, 0.8, 0.5, 0.6); fx.dust(5, x, 1, z, dust, 2, 5, 0.6); fx.sparks(9, x, 1.4, z, 0xffd27a, 11);
  }

  // ------------------------------------------------------------ craft that give up peel away instead of vanishing; shot hounds spin down
  private findLeavers(v: GameView) {
    const L = this.last;
    for (let i = 0; i < this.lastN; i++) {
      const o = i * 5, id = L[o]!; let gone = !v.over && L[o + 3]! < 90; for (const e of v.enemies) if (e.id === id) { gone = false; break; }
      if (gone) for (let g = 0; g < GHOSTS; g++) if (this.ghost[g * 6]! <= 0) { this.ghost.set([2.2, L[o + 1]!, L[o + 2]!, L[o + 3]!, L[o + 1]! < 0 ? -1 : 1, isHound(id) ? 1 : 0], g * 6); break; }
    }
    this.lastN = 0; for (const e of v.enemies) if (e.kind === 'kite' && this.lastN < GHOSTS) { const o = this.lastN++ * 5; L[o] = e.id; L[o + 1] = e.x; L[o + 2] = e.y; L[o + 3] = e.z; }
  }
  private drawGhosts(dt: number, fx: Fx) {
    const G = this.ghost;
    for (let g = 0; g < GHOSTS; g++) {
      const o = g * 6; if (G[o]! <= 0) continue; G[o]! -= dt; const kind = G[o + 5]!;
      if (kind === 2) { const k = 2.6 - G[o]!, x = G[o + 1]! + Math.sin(k * 6) * 0.8, y = G[o + 2]! - k * k * 5, z = -G[o + 3]! + k * 6; if (y < 0.6) { fx.blast(x, 0.8, z, false, 0x6a6864); G[o] = 0; continue; } this.hound.put(x, y, z, k * 7, 0.5, k * 1.2, 1.55, 1.55, 1.55, -1, 0, g); if (Math.random() < dt * 40) fx.emit(S.puff, x, y, z, rnd(-0.5, 0.5), 1, 0, 1.1, 0.5, 1.9, Math.random() < 0.3 ? 0xff8a3a : 0x3b3633, 0.7, 0, 0.3); continue; }
      const k = 2.2 - G[o]!, s = G[o + 4]!; (kind ? this.hound : this.shard).put(G[o + 1]! + s * k * k * 9, G[o + 2]! + k * k * 4, -(G[o + 3]! + k * 14), -s * Math.min(1.2, k * 1.4), 0.3, -s * Math.min(0.9, k * 1.6), 1.55, 1.55, 1.55, 0, 0, g, 0.4);
    }
  }
}
