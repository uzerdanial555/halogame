/** World order, gates, the sky lift and boss timing: all pure functions of time. */
import type { WorldId } from '../contract';
import { BOSS_EVERY, BOSS_FIRST, BOSS_STAY } from './constants';

export const WORLDS: readonly WorldId[] = ['salt', 'fungal', 'sky', 'glass', 'mills'];
const SKY = WORLDS.indexOf('sky');

/** True from the middle of the gate in to the middle of the gate out. */
export const isSky = (t: number): boolean => Math.floor(t / 60) % WORLDS.length === SKY;

/** Gates are centred on each minute k; these say whether that one enters or leaves the sky. */
export const gateIntoSky = (k: number): boolean => k >= 1 && k % WORLDS.length === SKY;
export const gateOutOfSky = (k: number): boolean => k >= 1 && k % WORLDS.length === SKY + 1;

/** Gate script, in seconds from the gate's centre. */
export const GATE = 3;
export const HOIST_FROM = -2, HOIST_TIME = 4;
export const FALL_FROM = -1, CRASH_AT = 2.5;
/** No hazard may arrive until this long after the centre of the gate out. */
export const EXIT_CLEAR = 4.2;

/** No hazards arrive within 3 s of a gate, longer after the crash landing. */
export function inBreather(t: number): boolean {
  const k = Math.round(t / 60);
  if (k < 1) return false;
  const off = t - k * 60;
  return gateOutOfSky(k) ? off > -GATE - 0.2 && off < EXIT_CLEAR : Math.abs(off) < GATE;
}

const clamp = (v: number): number => Math.max(0, Math.min(1, v));

/** 0 on the road, 1 hanging under the helicopter. */
export function liftAt(t: number): number {
  const k = Math.round(t / 60), off = t - k * 60;
  if (Math.abs(off) < GATE) {
    if (gateIntoSky(k)) {
      const p = clamp((off - HOIST_FROM) / HOIST_TIME);
      return p * p * (3 - 2 * p);
    }
    if (gateOutOfSky(k)) {
      const p = clamp((off - FALL_FROM) / (CRASH_AT - FALL_FROM));
      return 1 - p * p;
    }
  }
  return isSky(t) ? 1 : 0;
}

/** A fight that would straddle a sky gate starts just after the gate instead. */
export function bossStart(k: number): number {
  let start = BOSS_FIRST + k * BOSS_EVERY;
  for (let j = Math.floor(start / 60) - 1; j * 60 < start + BOSS_STAY + 10; j++) {
    if ((gateIntoSky(j) || gateOutOfSky(j)) && start < j * 60 + 5 && start + BOSS_STAY > j * 60 - 4) start = j * 60 + 5;
  }
  return start;
}

/** Boss index whose window covers t, or -1. */
export function bossAt(t: number): number {
  if (t < BOSS_FIRST) return -1;
  const k = Math.floor((t - BOSS_FIRST) / BOSS_EVERY);
  const start = bossStart(k);
  return t >= start && t - start < BOSS_STAY ? k : -1;
}
