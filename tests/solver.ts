/**
 * An independent reachability solver. It never reads the spawner's rows or safe lane and never
 * calls the sim's collision code: it sees only the public GameView of an untouched world, with its
 * own deliberately stricter driver model (wider hit boxes, shorter jump, both lanes occupied
 * during a change, no shield, no kills).
 */
import { createSim, step } from '../src/sim/sim';
import { createView, updateView } from '../src/sim/view';

const CHANGE = 11;
const JUMP = 45;
/** Jump ticks on which the skiff counts as clear of low hazards. */
const CLEAR_FROM = 9, CLEAR_TO = 36;
export const DECIDE = 6;

/** Per tick: which lanes are deadly on the ground (bit l) or at any height (bit l + 3). */
export interface World { mask: Uint8Array; seen: { obstacles: number; enemies: number; strikes: number; boss: number }; }

export function observe(seed: number, startTime: number, ticks: number, solo: boolean): World {
  const sim = createSim(seed, { startTime, solo, ghost: true });
  const view = createView();
  const mask = new Uint8Array(ticks + 1);
  const ids = { obstacles: new Set<number>(), enemies: new Set<number>(), strikes: new Set<number>(), boss: new Set<number>() };
  for (let k = 1; k <= ticks; k++) {
    step(sim, null, null);
    sim.events.length = 0; sim.out.length = 0;
    updateView(sim, view);
    const block = (x: number, reach: number, jumpable: boolean): void => {
      for (let l = 0; l < 3; l++) if (Math.abs((l - 1) * 4 - x) < reach) mask[k] |= 1 << (jumpable ? l : l + 3);
    };
    for (const o of view.obstacles) {
      if (Math.abs(o.z) >= 1.7) continue;
      block(o.x, 2.5, o.kind === 'low'); ids.obstacles.add(o.id);
    }
    for (const e of view.enemies) {
      if (e.kind === 'kite' || e.kind === 'moth') continue;
      if (Math.abs(e.z) >= (e.kind === 'hauler' ? 3.3 : 1.7)) continue;
      block(e.x, e.kind === 'hauler' ? 4.5 : 2.5, e.kind === 'scuttler'); ids.enemies.add(e.id);
    }
    for (const st of view.strikes) {
      if (st.progress < 1) continue;
      block(st.lane * 4, 2.5, false); ids.strikes.add(st.id);
      if (view.bossActive) ids.boss.add(st.id);
    }
  }
  return { mask, seen: { obstacles: ids.obstacles.size, enemies: ids.enemies.size, strikes: ids.strikes.size, boss: ids.boss.size } };
}

// State: settled lane or a change (from, to, ticks done), times jump tick (0 = grounded).
const PHASES = 3 + 4 * (CHANGE - 1);
const STATES = PHASES * JUMP;
const MOVES = [[0, 1], [1, 0], [1, 2], [2, 1]] as const;
const mark = new Int32Array(STATES);
let stamp = 0;

export interface Path { lane: number; jump: boolean; }

/**
 * Forward reachability from `lane` (grounded) at tick `from` until tick `to`.
 * Returns the final state set, or null if every branch dies. `parents` records one path per state.
 */
export function reach(w: World, lane: number, from: number, to: number, parents?: Int32Array[]): number[] | null {
  let cur = [lane * JUMP];
  for (let k = from + 1; k <= to; k++) {
    const m = w.mask[k], decide = k % DECIDE === 0, next: number[] = [], par = parents && (parents[k] = new Int32Array(STATES));
    stamp++;
    for (let i = 0; i < cur.length; i++) {
      const state = cur[i], phase = (state / JUMP) | 0, jump = state % JUMP;
      for (let act = 0; act < (decide ? 6 : 1); act++) {
        const dLane = act % 3 === 0 ? 0 : act % 3 === 1 ? -1 : 1, doJump = act >= 3;
        if (doJump && jump !== 0) continue;
        let p = phase;
        if (dLane) {
          if (phase >= 3 || phase + dLane < 0 || phase + dLane > 2) continue;
          const move = dLane < 0 ? (phase === 1 ? 1 : 3) : (phase === 0 ? 0 : 2);
          p = 3 + move * (CHANGE - 1);
        } else if (phase >= 3) {
          const move = ((phase - 3) / (CHANGE - 1)) | 0, done = (phase - 3) % (CHANGE - 1);
          p = done === CHANGE - 2 ? MOVES[move][1] : phase + 1;
        }
        const j = doJump ? 1 : jump === 0 ? 0 : (jump + 1) % JUMP;
        let lanes: number;
        if (p < 3) lanes = 1 << p;
        else { const mv = MOVES[((p - 3) / (CHANGE - 1)) | 0]; lanes = (1 << mv[0]) | (1 << mv[1]); }
        if ((m >> 3) & lanes) continue;
        if (m & lanes && !(j >= CLEAR_FROM && j <= CLEAR_TO)) continue;
        const n = p * JUMP + j;
        if (mark[n] === stamp) continue;
        mark[n] = stamp;
        next.push(n);
        if (par) par[n] = state * 8 + act;
      }
    }
    if (!next.length) return null;
    cur = next;
  }
  return cur;
}

/** Turn a recorded search into per-tick inputs. */
export function trace(parents: Int32Array[], from: number, to: number, end: number): Path[] {
  const path: Path[] = [];
  for (let k = to, state = end; k > from; k--) {
    const v = parents[k][state], act = v % 8;
    path[k] = { lane: act % 3 === 0 ? 0 : act % 3 === 1 ? -1 : 1, jump: act >= 3 };
    state = (v / 8) | 0;
  }
  return path;
}

/**
 * The spec's claim: every lane you can be in after one hazard group can survive the next.
 * Groups are stretches of deadly ticks. Returns the first failing tick, or -1.
 */
export function firstUnfair(w: World): number {
  const groups: [number, number][] = [];
  for (let k = 1; k < w.mask.length; k++) {
    if (!w.mask[k]) continue;
    const last = groups[groups.length - 1];
    if (last && k - last[1] <= 10) last[1] = k; else groups.push([k, k]);
  }
  let lanes = [1], at = 0;
  for (const [, end] of groups) {
    const to = Math.min(w.mask.length - 1, end + 1);
    const after = new Set<number>();
    for (const lane of lanes) {
      const r = reach(w, lane, at, to);
      if (!r) return to;
      for (const state of r) {
        const phase = (state / JUMP) | 0;
        // Where this branch ends up once any change in progress finishes.
        after.add(phase < 3 ? phase : MOVES[((phase - 3) / (CHANGE - 1)) | 0][1]);
      }
    }
    lanes = [...after]; at = to;
  }
  return -1;
}
