/**
 * The world schedule: a pure function of (seed, solo). Rows are generated in order and cached.
 * Fairness by construction: a safe route weaves across the road, nothing solid or aimed covers
 * it, no spot the truck could be in after one row is too far from an opening in the next,
 * and nothing occupies the road between rows.
 */
import { ROAD_HALF, TRUCK_HALF_WIDTH, type ObstacleKind, type PickupKind } from '../contract';
import * as C from './constants';
import { rand } from './rng';
import { distAt, gapAt, groundAt, kitesAt, speedAt, warnAt } from './ramp';
import { bossAt, inBreather, isSky } from './worlds';
import { ENTER, EXIT, Swarm } from './swarm';

export type CellKind = ObstacleKind | 'scuttler' | 'roller' | 'hauler';
export interface Cell {
  id: number; kind: CellKind; x: number; width: number;
  /** Scuttlers may start elsewhere and hop across while still far off. */
  fromX: number;
}
export interface Strike { id: number; x: number; width: number; impact: number; warn: number; shooter: number; }
export interface Rocket { id: number; targetX: number; impact: number; shooter: number; fromX: number; fromY: number; fromZ: number; }
export interface Row {
  index: number; t: number; d: number;
  /** Where the intended route crosses this row. */
  safe: number;
  cells: Cell[]; strikes: Strike[]; rockets: Rocket[];
  /** Metres of broken road from `d`; 0 unless the cells are a chasm. */
  span: number;
  /** Everything in this row is the flying version, for the sky world. */
  air: boolean;
  pickup: { id: number; kind: PickupKind; x: number; d: number } | null;
}

export const KITE_EPOCH = 14;
export const KITE_LIFE = 12;
export const KITE_SLOTS = 6;
export const KITE_BASE = 10_000_000;
export const MOTH_BASE = 20_000_000;
export const DROP_BASE = 100_000_000;
export const ROCKET_BASE = 200_000_000;

export const kiteEpochStart = (slot: number, epoch: number): number => epoch * KITE_EPOCH + slot * 3.5;

/** Id of the kite occupying a slot at time t, or 0 if the slot is empty. */
export function kiteAt(seed: number, solo: boolean, slot: number, t: number): number {
  const epoch = Math.floor((t - slot * 3.5) / KITE_EPOCH);
  const start = kiteEpochStart(slot, epoch);
  if (start < 0 || t - start >= KITE_LIFE) return 0;
  const base = kitesAt(start);
  // Half as many again in the sky; the extras leave when the sky does.
  if (slot >= base && !(slot < Math.ceil(base * 1.5) && isSky(start) && isSky(t))) return 0;
  if (solo && rand(seed, 771 + slot, epoch) > C.SOLO_DENSITY) return 0;
  return KITE_BASE + epoch * 8 + slot;
}

/** Half-width kept clear of the route: the truck plus room to spare. */
const CLEAR = TRUCK_HALF_WIDTH + 0.55;
/** A blocker is anything solid or aimed: [centre, half-width]. */
type Block = [number, number];

/**
 * Stretches of road where the truck's centre keeps `spare` clear of every blocker, ignoring
 * slivers up to `least` wide. A route is promised only through generous openings, but the truck
 * may be anywhere it fits, slivers included.
 */
function openings(blocks: Block[], spare: number, least: number): [number, number][] {
  let free: [number, number][] = [[-C.X_MAX, C.X_MAX]];
  for (const [x, half] of blocks) {
    const lo = x - half - TRUCK_HALF_WIDTH - spare, hi = x + half + TRUCK_HALF_WIDTH + spare;
    const next: [number, number][] = [];
    for (const [a, b] of free) {
      if (hi <= a || lo >= b) { next.push([a, b]); continue; }
      if (lo - a > least) next.push([a, lo]);
      if (b - hi > least) next.push([hi, b]);
    }
    free = next;
  }
  return free;
}

/** Whether every point of `from` is within `reach` of some point of `to`. */
function within(from: [number, number][], to: [number, number][], reach: number): boolean {
  if (!to.length) return false;
  const near = (x: number): number => to.reduce((best, [a, b]) => Math.min(best, x < a ? a - x : x > b ? x - b : 0), 99);
  return from.every(([a, b]) => {
    if (near(a) > reach || near(b) > reach) return false;
    // The furthest point from the openings may be midway between two of them.
    for (let i = 1; i < to.length; i++) {
      const mid = (to[i - 1][1] + to[i][0]) / 2;
      if (mid > a && mid < b && near(mid) > reach) return false;
    }
    return true;
  });
}

export class Schedule {
  readonly rows: Row[] = [];
  private nextT = 4;
  private safe = 0;
  private lastRepair = -100;
  private count = 0;
  private nextChasm = C.CHASM_FROM;
  private isChasm = false;
  private sinceChasm = 2;
  private prevFree: [number, number][] = [[-C.X_MAX, C.X_MAX]];
  private prevT = 0;
  private prevJump = false;

  /** The swarms share the schedule's seed; their lobbers' rockets are laid into the rows here. */
  readonly swarm: Swarm;

  constructor(readonly seed: number, readonly solo: boolean) {
    this.swarm = new Swarm(seed, solo);
  }

  /** Generate every row arriving up to time t. */
  extend(t: number): void {
    while (this.nextT <= t) {
      const n = this.count++;
      const rt = this.nextT;
      // Gaps vary by half as much again, never below the ramp's floor.
      this.nextT += gapAt(rt) * (1 + 0.5 * rand(this.seed, n, 1));
      const chasm = this.isChasm;
      this.isChasm = false;
      if (chasm) {
        this.rows.push(this.breakRoad(n, rt));
        this.sinceChasm = 0;
        this.nextT += C.CHASM_ROOM;
        continue;
      }
      if (!inBreather(rt)) { this.rows.push(this.build(n, rt)); this.sinceChasm++; }
      // Decide now whether the next row is a chasm, so it can be given room.
      const at = this.nextT + C.CHASM_ROOM;
      const road = !inBreather(at) && !inBreather(at + C.CHASM_ROOM) && !isSky(at) && !isSky(at + C.CHASM_ROOM);
      if (at >= this.nextChasm && this.sinceChasm >= 2 && road) {
        this.isChasm = true;
        this.nextT = at;
        // 14 s apart at first, 8 s from 300 s on.
        const every = 14 - 6 * Math.min(1, (at - C.CHASM_FROM) / (300 - C.CHASM_FROM));
        // A break held back by a gate or the sky must not make the next ones bunch up.
        this.nextChasm = Math.max(at + every * 0.6, this.nextChasm + every * (0.85 + 0.3 * rand(this.seed, n, 3)));
      }
    }
  }

  /** How far the truck can be asked to move before a row at time t, at an easy pace. */
  private reach(t: number): number {
    return Math.min(9.9, 9 * (t - this.prevT - 0.65) - (this.prevJump ? 1 : 0));
  }

  /** The next point of the weaving route: a real move most of the time. */
  private weave(n: number, t: number): number {
    const span = Math.min(6, this.reach(t));
    const lo = Math.max(-4.4, this.safe - span), hi = Math.min(4.4, this.safe + span);
    let x = lo + (hi - lo) * rand(this.seed, n, 2);
    if (Math.abs(x - this.safe) < 1.5) {
      const other = lo + (hi - lo) * rand(this.seed, n, 4);
      if (Math.abs(other - this.safe) > Math.abs(x - this.safe)) x = other;
    }
    return (this.safe = x);
  }

  private blank(n: number, t: number, safe: number, span: number, air: boolean): Row {
    return { index: n, t, d: distAt(t), safe, cells: [], strikes: [], rockets: [], span, air, pickup: null };
  }

  /** A chasm row holds nothing but the break itself and, possibly, shots. */
  private breakRoad(n: number, t: number): Row {
    let k = 10;
    const r = (): number => rand(this.seed, n, k++);
    const row = this.blank(n, t, this.weave(n, t), speedAt(t) * C.CHASM_SECONDS, false);
    const piece = (from: number, to: number): void => {
      row.cells.push({ id: n * 16 + row.cells.length, kind: 'chasm', x: (from + to) / 2, width: to - from, fromX: (from + to) / 2 });
    };
    const p = r();
    if (p < 0.3) piece(-ROAD_HALF, ROAD_HALF);
    else if (p < 0.75) {
      const w = 4 + r() * 4;
      if (r() < 0.5) piece(-ROAD_HALF, -ROAD_HALF + w); else piece(ROAD_HALF - w, ROAD_HALF);
    } else if (r() < 0.5) {
      const x = (r() - 0.5) * 4, w = 3 + r() * 2.5;
      piece(x - w / 2, x + w / 2);
    } else {
      piece(-ROAD_HALF, -2 - r() * 1.5);
      piece(2 + r() * 1.5, ROAD_HALF);
    }
    this.addShots(row, r, 0);
    this.close(row, true);
    return row;
  }

  private build(n: number, t: number): Row {
    let k = 10;
    const r = (): number => rand(this.seed, n, k++);
    const density = this.solo ? C.SOLO_DENSITY : 1;
    const safe = this.weave(n, t);
    const row = this.blank(n, t, safe, 0, isSky(t));
    const add = (kind: CellKind, x: number, width: number, fromX = x): void => {
      row.cells.push({ id: n * 16 + row.cells.length, kind, x, width, fromX });
    };
    // Free road either side of the route, as [from, to].
    const sides: [number, number][] = [[-ROAD_HALF, safe - CLEAR], [safe + CLEAR, ROAD_HALF]];
    /** Fit something up to `want` wide into a side, using that side up. */
    const fit = (want: number, least: number): { x: number; width: number } | null => {
      let i = r() < 0.5 ? 0 : 1;
      if (sides[i][1] - sides[i][0] < least) i = 1 - i;
      const [a, b] = sides[i];
      if (b - a < least) return null;
      const width = Math.min(want, b - a);
      const from = a + (b - a - width) * r();
      // Keep the larger leftover for a second piece.
      sides[i] = from - a > b - from - width ? [a, from - 0.6] : [from + width + 0.6, b];
      return { x: from + width / 2, width };
    };

    if (r() < Math.min(1, groundAt(t) * gapAt(t) * 0.13) * density) {
      const pick = r();
      let spot: { x: number; width: number } | null = null;
      if (t >= 180 && pick < 0.2 && !row.air && (spot = fit(C.ENEMY_WIDTH.hauler, C.ENEMY_WIDTH.hauler))) {
        add('hauler', spot.x, spot.width);
        if (t - C.ROCKET_FLIGHT >= C.ROCKET_FROM) this.addRocket(row, r, row.cells[row.cells.length - 1].id, spot.x, 3, 40);
      } else if (t >= 30 && pick > 0.6 && (spot = fit(C.ENEMY_WIDTH.roller, C.ENEMY_WIDTH.roller))) {
        add('roller', spot.x, spot.width);
      } else {
        // Scuttlers can be jumped, so they may sit on the route itself.
        const x = r() < 0.5 ? safe : (r() - 0.5) * 10;
        const from = x + (x > 0 ? -3.5 : 3.5);
        add('scuttler', x, C.ENEMY_WIDTH.scuttler, r() < 0.6 ? from : x);
      }
    }
    const solid = row.cells.filter((c) => c.kind !== 'scuttler');
    // Sometimes the route itself needs a jump.
    if (r() < 0.28 && !solid.some((c) => Math.abs(c.x - safe) < c.width / 2 + CLEAR)) {
      const width = 2.4 + r() * 3;
      const x = Math.max(-ROAD_HALF + width / 2, Math.min(ROAD_HALF - width / 2, safe + (r() - 0.5) * 1.5));
      if (!solid.some((c) => Math.abs(c.x - x) < (c.width + width) / 2)) add('low', x, width);
    }
    for (let i = 0; i < 3; i++) {
      if (r() >= 0.62) continue;
      const p = r();
      const kind: CellKind = p < 0.55 ? 'tall' : p < 0.85 ? 'crate' : 'low';
      const spot = fit(kind === 'tall' ? 1.6 + r() * 2.6 : 2 + r() * 2.5, 1.5);
      if (spot) add(kind, spot.x, spot.width);
    }
    if (row.cells.length === 0) add('low', safe, 3);

    this.addShots(row, r, 1);
    this.close(row, row.cells.some((c) => c.kind === 'low' || c.kind === 'scuttler'));

    if (r() < 0.08) {
      const p = r();
      let kind: PickupKind = p < 0.25 ? 'magnet' : p < 0.45 ? 'overdrive' : p < 0.65 ? 'doubleJump' : p < 0.8 ? 'shield' : 'repair';
      const pt = t - gapAt(t) * 0.5;
      if (kind === 'repair') {
        if (pt - this.lastRepair < 45) kind = 'shield';
        else this.lastRepair = pt;
      }
      row.pickup = { id: n * 16 + 8, kind, x: safe, d: distAt(pt) };
    }
    return row;
  }

  private addRocket(row: Row, r: () => number, shooter: number, fromX: number, fromY: number, fromZ: number): void {
    const { t, safe } = row;
    const keep = C.ROCKET_RADIUS + CLEAR;
    // Aim where the truck has just been, so that staying put is not an answer.
    let target = (this.prevFree[0][0] + this.prevFree[this.prevFree.length - 1][1]) / 2 + (r() - 0.5) * 8;
    target = Math.max(-C.X_MAX, Math.min(C.X_MAX, target));
    if (Math.abs(target - safe) < keep) target = safe > 0 ? safe - keep - r() : safe + keep + r();
    row.rockets.push({ id: ROCKET_BASE + row.index * 4 + row.rockets.length, targetX: target, impact: t, shooter, fromX, fromY, fromZ });
  }

  /** Beams and rockets, all landing as the row arrives and all clear of the route. */
  private addShots(row: Row, r: () => number, rockets: number): void {
    const { t, safe, index } = row;
    const warn = warnAt(t);
    const beam = (x: number, width: number, shooter: number): void => {
      if (Math.abs(x - safe) < width / 2 + CLEAR) return;
      row.strikes.push({ id: index * 16 + 10 + row.strikes.length, x, width, impact: t, warn, shooter });
    };
    const boss = bossAt(t - warn);
    if (boss >= 0) {
      const thin = this.solo ? C.SOLO_DENSITY : 1;
      if (r() < 0.55 * thin) {
        for (const side of [-1, 1]) {
          const x = safe + side * (1.5 + CLEAR + r() * 1.5);
          if (Math.abs(x) < ROAD_HALF) beam(x, 3, MOTH_BASE + boss);
        }
      }
      if (rockets && bossAt(t - C.ROCKET_FLIGHT) === boss && r() < 0.35 * thin) this.addRocket(row, r, MOTH_BASE + boss, 0, 13, 55);
      return;
    }
    for (let slot = 0; slot < KITE_SLOTS && row.strikes.length < 2; slot++) {
      const shooter = kiteAt(this.seed, this.solo, slot, t - warn);
      // Each live kite fires roughly every 5 s.
      if (!shooter || r() > gapAt(t) / 5) continue;
      const side = r() < 0.5 ? -1 : 1;
      let x = safe + side * (1.2 + CLEAR + r() * 4);
      if (Math.abs(x) > C.X_MAX) x = safe - side * (1.2 + CLEAR + r() * 3);
      beam(x, 2.4, shooter);
    }
    if (!rockets || t - C.ROCKET_FLIGHT < C.ROCKET_FROM) return;
    const launch = t - C.ROCKET_FLIGHT;
    for (const m of this.swarm.minute(Math.floor(launch / 60)).members) {
      // Each lobber fires roughly every 5 s, once it has taken up its stand.
      if (m.kind !== 'lobber' || launch < m.born + ENTER || launch > m.end - EXIT || r() > gapAt(t) / 5) continue;
      this.addRocket(row, r, m.id, m.x, m.y + 1, m.z);
      break;
    }
    for (let slot = 0; slot < KITE_SLOTS && row.rockets.length < 1; slot++) {
      const shooter = kiteAt(this.seed, this.solo, slot, t - C.ROCKET_FLIGHT);
      if (!shooter || r() > gapAt(t) / 4.5) continue;
      this.addRocket(row, r, shooter, (slot - 1.5) * 3.5, 9, 40 + slot * 6);
    }
  }

  /** Thin the row until nowhere the truck could be is too far from a way through. */
  private close(row: Row, jumps: boolean): void {
    const reach = this.reach(row.t);
    for (;;) {
      const blocks: Block[] = [];
      for (const c of row.cells) if (c.kind === 'tall' || c.kind === 'crate' || c.kind === 'roller' || c.kind === 'hauler') blocks.push([c.x, c.width / 2]);
      for (const s of row.strikes) blocks.push([s.x, s.width / 2]);
      for (const s of row.rockets) blocks.push([s.targetX, C.ROCKET_RADIUS]);
      if (within(this.prevFree, openings(blocks, 0.4, 0.45), reach)) { this.prevFree = openings(blocks, 0.3, 0); break; }
      let i = row.cells.length - 1;
      while (i >= 0 && (row.cells[i].kind === 'low' || row.cells[i].kind === 'scuttler' || row.cells[i].kind === 'chasm')) i--;
      if (i >= 0) row.cells.splice(i, 1);
      else if (row.strikes.length) row.strikes.pop();
      else if (row.rockets.length) row.rockets.pop();
      else { this.prevFree = openings(blocks, 0.3, 0); break; }
    }
    this.prevT = row.t;
    this.prevJump = jumps;
  }
}
