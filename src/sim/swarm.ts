/**
 * Swarms: a pure function of (seed, solo, time), like the road. Each minute of clear road holds two
 * waves (quiet, build, peak, thinning); the gates and the crash landing hold nothing.
 */
import { SPIT_EVERY, SPIT_TELL, SPIT_TELL_EARLY, SPIT_SOLO, SPIT_EVERY_EARLY } from './constants';
import { rand } from './rng';
import { gateOutOfSky, isSky } from './worlds';

export const SWARM_BASE = 300_000_000;
/** Ids per wave. */
export const WAVE_IDS = 512;
export const MITE_LIFE = 4.8;
export const ENTER = 1.5;
export const EXIT = 1.2;

export type SwarmKind = 'mite' | 'spitter' | 'lobber';
export interface Member {
  id: number; kind: SwarmKind; born: number; end: number;
  /** Where it stands (mites: the line it runs down). */
  x: number; z: number; y: number; phase: number;
  /** A distant straggler of a quiet spell: never fires. */
  far: boolean; air: boolean;
  /** Spitters: when the first volley leaves, and how many there are. */
  fire0: number; volleys: number;
  /** Spitters: wind-up before each volley and the time between them. */
  tell: number; every: number;
}
export interface Wave { wave: number; from: number; build: number; peak: number; thin: number; end: number; size: number; }
export interface Minute { waves: Wave[]; members: Member[]; }

/** Swarm enemies alive at the peak in co-op. */
export function peakAt(t: number): number {
  const c = [[0, 8], [30, 10], [90, 18], [180, 26], [300, 34], [390, 40]];
  for (let i = 1; i < c.length; i++) {
    if (t <= c[i][0]) return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * (t - c[i - 1][0]) / (c[i][0] - c[i - 1][0]);
  }
  return 40;
}

export class Swarm {
  private cache: Minute[] = [];
  constructor(readonly seed: number, readonly solo: boolean) {}

  minute(m: number): Minute {
    return this.cache[m] ?? (this.cache[m] = this.make(m));
  }

  /** The wave under way at t, or null in a gate. */
  waveAt(t: number): Wave | null {
    const waves = this.minute(Math.floor(t / 60)).waves;
    for (let i = 0; i < waves.length; i++) if (t >= waves[i].from && t < waves[i].end) return waves[i];
    return null;
  }

  private make(m: number): Minute {
    const out: Minute = { waves: [], members: [] };
    const start = m * 60 + (gateOutOfSky(m) ? 4.5 : 3), stop = m * 60 + (gateOutOfSky(m + 1) ? 56.75 : 57);
    const length = (stop - start) / 2;
    for (let h = 0; h < 2; h++) {
      const wave = m * 2 + h + 1;
      const from = start + h * length, end = from + length;
      const build = from + 4, peak = build + (length - 9) * 0.4, thin = end - 5;
      const size = Math.round(peakAt((peak + thin) / 2) * (this.solo ? 0.75 : 1));
      out.waves.push({ wave, from, build, peak, thin, end, size });
      this.fill(out.members, out.waves[h]);
    }
    return out;
  }

  private fill(list: Member[], w: Wave): void {
    let n = 0;
    const r = (k: number): number => rand(this.seed, SWARM_BASE + w.wave * WAVE_IDS, k);
    let k = 0;
    const next = (): number => r(k++);
    const add = (kind: SwarmKind, born: number, end: number, x: number, z: number, far = false): void => {
      const id = SWARM_BASE + w.wave * WAVE_IDS + n++;
      const air = isSky(born);
      const edge = Math.abs(x) > 9 ? next() * 1.2 : 0;
      const m: Member = { id, kind, born, end, x, z, y: (kind === 'mite' ? 0.5 : 1 + edge) + (air ? 1.2 : 0), phase: next() * 6.283, far, air, fire0: 0, volleys: 0, tell: w.wave <= 2 ? SPIT_TELL_EARLY : SPIT_TELL, every: 0 };
      // Fewer shooters fire at once early on: each waits longer between volleys.
      m.every = (SPIT_EVERY + (SPIT_EVERY_EARLY - SPIT_EVERY) * Math.max(0, Math.min(1, (180 - born) / 150))) * (this.solo ? SPIT_SOLO : 1);
      if (kind === 'spitter' && !far) {
        m.fire0 = born + ENTER + m.tell + next() * 0.7;
        m.volleys = Math.max(0, Math.floor((end - EXIT - m.fire0) / m.every) + 1);
      }
      list.push(m);
    };

    // Something to shoot, far off, while it is quiet.
    for (let i = 0; i < 2; i++) add('spitter', w.from, w.build, (i ? -1 : 1) * (6 + next() * 8), 105, true);

    const late = (w.peak + w.thin) / 2 >= 60;
    const lobbers = late ? Math.max(1, Math.round(w.size / 16)) : 0;
    const spitters = Math.max(2, Math.min(Math.round(w.size * 0.28), w.size - lobbers - 6));
    const mites = w.size - lobbers - spitters;

    const packs = Math.max(1, Math.round(mites / 9));
    for (let p = 0, left = mites; p < packs; p++) {
      const count = Math.round(left / (packs - p));
      left -= count;
      const first = w.build + p * (w.peak - w.build) / packs;
      for (let i = 0; i < count; i++) {
        // Each keeps its place in a long column, so the pack is always pouring in, past and away.
        const lag = (i + next() * 0.6) / count * MITE_LIFE * 0.7;
        for (let born = first + lag, lap = 0; born < w.thin; born += MITE_LIFE, lap++) {
          // The whole column moves to a new line down the road or verge each time.
          const centre = (rand(this.seed, w.wave * 64 + p, lap) - 0.5) * 14;
          add('mite', born, Math.min(w.end, born + MITE_LIFE), centre + (next() - 0.5) * 6, 60);
        }
      }
    }

    const stand = (kind: SwarmKind, slot: number, slots: number, life: number): void => {
      const stopAt = w.thin + (w.end - w.thin) * (slot + 1) / slots;
      let born = w.build + (w.peak - w.build) * slot / slots;
      let span = life * (0.7 + 0.3 * next());
      while (born < w.thin) {
        let end = born + span;
        if (stopAt - end < 3.5) end = stopAt;
        const side = next() < 0.5 ? -1 : 1;
        // Close in on the verges, well off the road; lobbers hang back a little.
        const x = side * (kind === 'spitter' ? 8.2 + next() * 3.6 : 9 + next() * 6);
        add(kind, born, end, x, kind === 'spitter' ? 19 + next() * 10 : 30 + next() * 13);
        if (end >= stopAt) break;
        born = end;
        span = life;
      }
    };
    for (let i = 0; i < spitters; i++) stand('spitter', i, spitters, 9);
    for (let i = 0; i < lobbers; i++) stand('lobber', i, lobbers, 13);
  }
}
