/**
 * The world schedule: a pure function of (seed, solo). Rows are generated in order and cached.
 * Fairness by construction: each row keeps one "safe" lane (empty or jumpable, never struck)
 * that moves at most one lane per row, and nothing occupies the road between rows.
 */
import type { Lane, ObstacleKind, PickupKind } from '../contract';
import { BOSS_EVERY, BOSS_FIRST, BOSS_STAY, SOLO_DENSITY } from './constants';
import { hash, rand } from './rng';
import { distAt, gapAt, groundAt, kitesAt, warnAt } from './ramp';

export type CellKind = ObstacleKind | 'scuttler' | 'roller' | 'hauler';
export interface Cell {
  id: number; kind: CellKind; lane: Lane; x: number;
  /** Scuttlers may start in another lane and hop across while still far off. */
  fromX: number;
}
export interface Strike { id: number; lane: Lane; impact: number; warn: number; shooter: number; }
export interface Row {
  index: number; t: number; d: number; safe: Lane;
  cells: Cell[]; strikes: Strike[];
  pickup: { id: number; kind: PickupKind; lane: Lane; d: number } | null;
}

export const KITE_EPOCH = 14;
export const KITE_LIFE = 12;
export const KITE_BASE = 10_000_000;
export const MOTH_BASE = 20_000_000;
export const DROP_BASE = 100_000_000;
const LANES: readonly Lane[] = [-1, 0, 1];

export const kiteEpochStart = (slot: number, epoch: number): number => epoch * KITE_EPOCH + slot * 3.5;

/** Id of the kite occupying a slot at time t, or 0 if the slot is empty. */
export function kiteAt(seed: number, solo: boolean, slot: number, t: number): number {
  const epoch = Math.floor((t - slot * 3.5) / KITE_EPOCH);
  const start = kiteEpochStart(slot, epoch);
  if (start < 0 || t - start >= KITE_LIFE || slot >= kitesAt(start)) return 0;
  if (solo && rand(seed, 771 + slot, epoch) > SOLO_DENSITY) return 0;
  return KITE_BASE + epoch * 4 + slot;
}

/** Boss index whose window covers t, or -1. */
export function bossAt(t: number): number {
  if (t < BOSS_FIRST) return -1;
  const k = Math.floor((t - BOSS_FIRST) / BOSS_EVERY);
  return t - (BOSS_FIRST + k * BOSS_EVERY) < BOSS_STAY ? k : -1;
}

/** No hazards arrive within 3 s of a world gate. */
export function inBreather(t: number): boolean {
  const k = Math.round(t / 60);
  return k >= 1 && Math.abs(t - k * 60) < 3;
}

export class Schedule {
  readonly rows: Row[] = [];
  private nextT = 4;
  private safe: Lane = 0;
  private lastRepair = -100;
  private count = 0;

  constructor(readonly seed: number, readonly solo: boolean) {}

  /** Generate every row arriving up to time t. */
  extend(t: number): void {
    while (this.nextT <= t) {
      const n = this.count++;
      const rt = this.nextT;
      this.nextT += gapAt(rt) * (1 + 0.2 * rand(this.seed, n, 1));
      if (!inBreather(rt)) this.rows.push(this.build(n, rt));
    }
  }

  private build(n: number, t: number): Row {
    const s = this.seed;
    let k = 10;
    const r = (): number => rand(s, n, k++);
    const density = this.solo ? SOLO_DENSITY : 1;
    const step = (hash(s, n, 2) % 3) - 1;
    this.safe = Math.max(-1, Math.min(1, this.safe + step)) as Lane;
    const safe = this.safe;
    const row: Row = { index: n, t, d: distAt(t), safe, cells: [], strikes: [], pickup: null };
    const used = [false, false, false];
    const add = (kind: CellKind, lane: Lane, x: number = lane * 4, fromX = x): void => {
      row.cells.push({ id: n * 8 + lane + 1, kind, lane, x, fromX });
      used[lane + 1] = true;
    };

    if (r() < Math.min(1, groundAt(t) * gapAt(t) / 10) * density) {
      const pick = r();
      if (t >= 180 && pick < 0.2 && safe !== 0) {
        // Two lanes wide, on the side away from the safe lane.
        const lane = (safe === 1 ? -1 : 1) as Lane;
        add('hauler', lane, lane * 2);
        used[1] = true;
      } else {
        let lane = LANES[Math.floor(r() * 3)];
        if (t >= 30 && pick > 0.6) {
          if (lane === safe) lane = (safe === 0 ? 1 : 0) as Lane;
          add('roller', lane);
        } else {
          const from = lane === 0 ? (r() < 0.5 ? -1 : 1) : 0;
          add('scuttler', lane, lane * 4, r() < 0.6 ? from * 4 : lane * 4);
        }
      }
    }
    for (const lane of LANES) {
      if (used[lane + 1]) continue;
      if (lane === safe) {
        if (r() < 0.3) add('low', lane);
      } else if (r() < 0.45) {
        const p = r();
        add(p < 0.45 ? 'tall' : p < 0.75 ? 'crate' : 'low', lane);
      }
    }
    if (row.cells.length === 0) add('low', safe);

    this.addStrikes(row, r);

    if (r() < 0.08) {
      const p = r();
      let kind: PickupKind = p < 0.25 ? 'magnet' : p < 0.45 ? 'overdrive' : p < 0.65 ? 'doubleJump' : p < 0.8 ? 'shield' : 'repair';
      const pt = t - gapAt(t) * 0.5;
      if (kind === 'repair') {
        if (pt - this.lastRepair < 45) kind = 'shield';
        else this.lastRepair = pt;
      }
      row.pickup = { id: n * 8 + 4, kind, lane: safe, d: distAt(pt) };
    }
    return row;
  }

  private addStrikes(row: Row, r: () => number): void {
    const { t, safe, index } = row;
    const warn = warnAt(t);
    const start = t - warn;
    const boss = bossAt(start);
    const open = LANES.filter((l) => l !== safe);
    if (boss >= 0) {
      if (r() < 0.55 * (this.solo ? SOLO_DENSITY : 1)) {
        for (const lane of open) {
          row.strikes.push({ id: index * 8 + lane + 6, lane, impact: t, warn, shooter: MOTH_BASE + boss });
        }
      }
      return;
    }
    const first = Math.floor(r() * 2);
    let at = 0;
    for (let slot = 0; slot < 4 && at < 2; slot++) {
      const shooter = kiteAt(this.seed, this.solo, slot, start);
      // Each live kite fires roughly every 5 s.
      if (!shooter || r() > gapAt(t) / 5) continue;
      const lane = open[(first + at++) % 2];
      row.strikes.push({ id: index * 8 + lane + 6, lane, impact: t, warn, shooter });
    }
  }
}
