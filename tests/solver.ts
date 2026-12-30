/**
 * An independent reachability solver. It never reads the spawner's rows or route and never calls
 * the sim's collision code: it sees only the public GameView of an untouched world, with its own
 * stricter truck (0.35 m to spare each side, slower steering, a quarter-second reaction after
 * every hazard, shorter jump, no shield, no kills). Road positions are a 31-cell bit mask.
 */
import { ROAD_HALF, TRUCK_HALF_WIDTH } from '../src/contract';
import { createSim, step } from '../src/sim/sim';
import { createView, updateView } from '../src/sim/view';

export const CELLS = 31;
const EDGE = ROAD_HALF - TRUCK_HALF_WIDTH;
export const cellX = (i: number): number => -EDGE + (i * 2 * EDGE) / (CELLS - 1);
export const ALL = 0x7fffffff;
export const START = 1 << 15;
const SPARE = 0.35;
const ENEMY_WIDTHS: Record<string, number> = { scuttler: 2, roller: 2.4, hauler: 5 };

/** Positions that touch something from x0 to x1. */
export function span(x0: number, x1: number): number {
  let m = 0;
  for (let i = 0; i < CELLS; i++) {
    const x = cellX(i);
    if (x > x0 - TRUCK_HALF_WIDTH - SPARE && x < x1 + TRUCK_HALF_WIDTH + SPARE) m |= 1 << i;
  }
  return m;
}

export interface World {
  ticks: number;
  /** Per tick, positions deadly to a low jump, at any height, or to anything on the road. */
  low: Int32Array; solid: Int32Array; chasm: Int32Array;
  seen: { obstacles: number; enemies: number; strikes: number; rockets: number; boss: number; chasms: number; shotsByChasm: number; offLane: number };
}

export function emptyWorld(ticks: number): World {
  return {
    ticks, low: new Int32Array(ticks + 1), solid: new Int32Array(ticks + 1), chasm: new Int32Array(ticks + 1),
    seen: { obstacles: 0, enemies: 0, strikes: 0, rockets: 0, boss: 0, chasms: 0, shotsByChasm: 0, offLane: 0 },
  };
}

export function observe(seed: number, startTime: number, ticks: number, solo: boolean): World {
  const sim = createSim(seed, { startTime, solo, ghost: true });
  const view = createView();
  const w = emptyWorld(ticks);
  const ids = { obstacles: new Set<number>(), enemies: new Set<number>(), strikes: new Set<number>(), rockets: new Set<number>(), boss: new Set<number>(), chasms: new Set<number>() };
  const shotTicks: number[] = [], chasmTicks: number[] = [];
  for (let k = 1; k <= ticks; k++) {
    step(sim, null, null);
    sim.events.length = 0; sim.out.length = 0;
    updateView(sim, view);
    for (const o of view.obstacles) {
      const mask = span(o.x - o.width / 2, o.x + o.width / 2);
      if (o.kind === 'chasm') {
        // The whole length of the break, with a metre to spare at both ends.
        if (o.z >= 1 || o.z + o.length <= -1) continue;
        w.chasm[k] |= mask; ids.chasms.add(o.group); chasmTicks.push(k);
        continue;
      }
      if (Math.abs(o.z) >= 1.7) continue;
      if (o.kind === 'low') w.low[k] |= mask; else w.solid[k] |= mask;
      if (!ids.obstacles.has(o.id) && Math.min(Math.abs(o.x + 4), Math.abs(o.x), Math.abs(o.x - 4)) > 0.25) w.seen.offLane++;
      ids.obstacles.add(o.id);
    }
    for (const e of view.enemies) {
      // Swarm enemies never block the road; their lobbers' rockets are counted below.
      if (e.kind === 'kite' || e.kind === 'moth' || e.kind === 'mite' || e.kind === 'spitter' || e.kind === 'lobber') continue;
      if (Math.abs(e.z) >= (e.kind === 'hauler' ? 3.3 : 1.7)) continue;
      const half = ENEMY_WIDTHS[e.kind] / 2;
      if (e.kind === 'scuttler') w.low[k] |= span(e.x - half, e.x + half); else w.solid[k] |= span(e.x - half, e.x + half);
      ids.enemies.add(e.id);
    }
    for (const st of view.strikes) {
      if (st.progress < 1) continue;
      w.solid[k] |= span(st.x - st.width / 2, st.x + st.width / 2); ids.strikes.add(st.id); shotTicks.push(k);
      if (view.bossActive) ids.boss.add(st.id);
    }
    for (const r of view.rockets) {
      if (r.progress < 1) continue;
      w.solid[k] |= span(r.targetX - r.radius, r.targetX + r.radius); ids.rockets.add(r.id); shotTicks.push(k);
    }
  }
  for (const key of ['obstacles', 'enemies', 'strikes', 'rockets', 'boss', 'chasms'] as const) w.seen[key] = ids[key].size;
  w.seen.shotsByChasm = shotTicks.filter((a) => chasmTicks.some((b) => Math.abs(a - b) < 45)).length;
  return w;
}

const JUMP = 45;
const LOW_FROM = 9, LOW_TO = 36, AIR_FROM = 3, AIR_TO = 42;
const REACTION = 15;

/** Stretches of deadly ticks. */
function groupsOf(w: World): [number, number][] {
  const groups: [number, number][] = [];
  for (let k = 1; k <= w.ticks; k++) {
    if (!(w.low[k] | w.solid[k] | w.chasm[k])) continue;
    const last = groups[groups.length - 1];
    if (last && k - last[1] <= 4) last[1] = k; else groups.push([k, k]);
  }
  return groups;
}

const allowed = (w: World, k: number, j: number): number => {
  let bad = w.solid[k];
  if (!(j >= LOW_FROM && j <= LOW_TO)) bad |= w.low[k];
  if (!(j >= AIR_FROM && j <= AIR_TO)) bad |= w.chasm[k];
  return ALL & ~bad;
};
/** One cell of steering: every 2nd tick on the road (9.9 m/s), every 4th in the air. */
const spread = (m: number, k: number, air: boolean, held: Uint8Array): number =>
  !held[k] && k % (air ? 4 : 2) === 0 ? (m | (m << 1) | (m >>> 1)) & ALL : m;

export interface Solution { fwd: Int32Array; win: Int32Array; held: Uint8Array; failedAt: number; }

/**
 * Forward: everywhere the truck can be. Backward: everywhere it can still survive from.
 * Fair means that after every hazard, every spot it could be in (on the road, or in a jump
 * taken for that hazard) is one it can survive from. `failedAt` is -1 when fair.
 */
export function solve(w: World): Solution {
  const n = w.ticks, groups = groupsOf(w);
  const held = new Uint8Array(n + 2);
  for (const [, end] of groups) held.fill(1, end + 1, Math.min(n + 1, end + 1 + REACTION));
  const fwd = new Int32Array((n + 1) * JUMP), win = new Int32Array((n + 1) * JUMP);
  fwd[0] = START;
  for (let k = 1; k <= n; k++) {
    const a = (k - 1) * JUMP, b = k * JUMP;
    fwd[b] = (spread(fwd[a], k, false, held) | spread(fwd[a + JUMP - 1], k, false, held)) & allowed(w, k, 0);
    fwd[b + 1] = held[k] ? 0 : spread(fwd[a], k, true, held) & allowed(w, k, 1);
    for (let j = 2; j < JUMP; j++) fwd[b + j] = spread(fwd[a + j - 1], k, true, held) & allowed(w, k, j);
  }
  for (let j = 0; j < JUMP; j++) win[n * JUMP + j] = allowed(w, n, j);
  for (let k = n - 1; k >= 0; k--) {
    const a = k * JUMP, b = (k + 1) * JUMP, t = k + 1;
    let ground = spread(win[b], t, false, held);
    if (!held[t]) ground |= spread(win[b + 1], t, true, held);
    win[a] = ground & (k ? allowed(w, k, 0) : ALL);
    for (let j = 1; j < JUMP - 1; j++) win[a + j] = spread(win[b + j + 1], t, true, held) & (k ? allowed(w, k, j) : ALL);
    win[a + JUMP - 1] = spread(win[b], t, false, held) & (k ? allowed(w, k, JUMP - 1) : ALL);
  }
  let failedAt = win[0] & START ? -1 : 0;
  for (const [first, end] of groups) {
    const at = Math.min(n, end + 1), base = at * JUMP;
    if (failedAt >= 0) break;
    if (fwd[base] & ~win[base]) failedAt = at;
    for (let j = Math.max(1, at - first + 1); j < JUMP; j++) if (fwd[base + j] & ~win[base + j]) failedAt = at;
  }
  return { fwd, win, held, failedAt };
}

export const firstUnfair = (w: World): number => solve(w).failedAt;

export interface Move { x: number; jump: boolean; }

/** A drive that survives, keeping to the middle of the survivable road and jumping only if forced. */
export function route(w: World, s: Solution): Move[] {
  const path: Move[] = [];
  let i = 15, j = 0;
  const depth = (m: number, c: number): number => {
    let d = 0;
    while (d < 6 && c - d >= 0 && c + d < CELLS && m >>> (c - d) & 1 && m >>> (c + d) & 1) d++;
    return d;
  };
  for (let k = 1; k <= w.ticks; k++) {
    const pick = (nj: number): number => {
      const reach = spread(1 << i, k, nj > 0, s.held) & s.win[k * JUMP + nj];
      let best = -1, score = -1;
      for (const c of [i, i - 1, i + 1]) {
        if (c < 0 || c >= CELLS || !(reach >>> c & 1)) continue;
        const d = depth(s.win[k * JUMP + nj], c);
        if (d > score) { score = d; best = c; }
      }
      return best;
    };
    let nj = j === 0 ? 0 : (j + 1) % JUMP, c = pick(nj), jump = false;
    if (c < 0 && j === 0 && !s.held[k]) { nj = 1; c = pick(1); jump = true; }
    if (c < 0) throw new Error(`no way on at tick ${k}`);
    i = c; j = nj;
    path[k] = { x: cellX(i), jump };
  }
  return path;
}
