import { describe, expect, it } from 'vitest';
import { emptyInput } from '../src/sim/bot';
import { speedAt } from '../src/sim/ramp';
import { createSim, step } from '../src/sim/sim';
import { emptyWorld, firstUnfair, observe, route, solve, span, START, type World } from './solver';

const TOP = 580; // speed has capped at 40; a boss window opens at 600
const TICKS = 30 * 60;

function totals(seeds: number[], start: number): { failures: string[]; seen: World['seen'] } {
  const seen = emptyWorld(0).seen, failures: string[] = [];
  for (const seed of seeds) {
    const w = observe(seed, start, TICKS, seed % 3 === 0);
    for (const k of Object.keys(seen) as (keyof typeof seen)[]) seen[k] += w.seen[k];
    const bad = firstUnfair(w);
    if (bad >= 0) failures.push(`seed ${seed} tick ${bad}`);
  }
  return { failures, seen };
}
const range = (n: number, from = 1): number[] => Array.from({ length: n }, (_, i) => from + i);

describe('fairness', () => {
  it('top speed is the cap', () => expect(speedAt(TOP)).toBe(40));

  it('holds over 2100 seeds at top speed', () => {
    const { failures, seen } = totals(range(2100), TOP);
    expect(failures).toEqual([]);
    // The proof is only worth something if the hazards were really there.
    expect(seen.obstacles).toBeGreaterThan(2100 * 14);
    expect(seen.enemies).toBeGreaterThan(2100 * 3);
    expect(seen.strikes).toBeGreaterThan(2100 * 3);
    expect(seen.rockets).toBeGreaterThan(2100);
    expect(seen.boss).toBeGreaterThan(2100);
    expect(seen.chasms).toBeGreaterThan(2100 * 2);
    expect(seen.shotsByChasm).toBeGreaterThan(500);
    // Nothing is left sitting in three lanes.
    expect(seen.offLane / seen.obstacles).toBeGreaterThan(0.8);
  }, 600_000);

  // 18, 22, 27, 32 and 34 m/s on the road; sky from 130, 430; gates into and out of it.
  it.each([0, 50, 90, 220, 360, 130, 430, 110, 165, 410, 465])('holds from %i s over 450 seeds', (start) => {
    const { failures, seen } = totals(range(450, 5000 + start * 7), start);
    expect(failures).toEqual([]);
    expect(seen.obstacles).toBeGreaterThan(450 * 8);
  }, 600_000);

  it('the found routes take no damage from the real truck', () => {
    let cleared = 0, worst = 0;
    for (const start of [90, 130, TOP]) {
      for (let seed = 1; seed <= 60; seed++) {
        const w = observe(seed, start, TICKS, false);
        const path = route(w, solve(w));
        // The road alone: bolts and mites are outside the no-hit guarantee (Revision 4).
        const sim = createSim(seed, { startTime: start, noSwarm: true });
        const input = emptyInput();
        for (let k = 1; k <= TICKS; k++) {
          const ahead = path[Math.min(TICKS, k + 5)].x;
          input.steer = Math.max(-1, Math.min(1, (ahead - sim.driver.x) * 10 / 13));
          input.jump = path[k].jump;
          sim.driver.shield = 0; // shield pickups must not be what saves the run
          step(sim, input, null);
          worst = Math.max(worst, Math.abs(sim.driver.x - path[k].x));
          for (const e of sim.events) {
            if (e.type === 'hullHit' || e.type === 'lavaHit' || e.type === 'smash') throw new Error(`seed ${seed} from ${start}: ${e.type} at tick ${k}`);
            if (e.type === 'chasmClear') cleared++;
          }
          sim.events.length = 0; sim.out.length = 0;
        }
        expect(sim.kills).toBe(0);
      }
    }
    expect(cleared).toBeGreaterThan(100);
    expect(worst).toBeLessThan(2);
  }, 600_000);

  it('the solver does reject an unfair road', () => {
    const w = emptyWorld(900);
    const fair = (): boolean => firstUnfair(w) < 0;
    const reset = (): void => { w.low.fill(0); w.solid.fill(0); w.chasm.fill(0); };
    expect(fair()).toBe(true);
    w.solid[600] = span(-6, 6);
    expect(fair()).toBe(false);
    // A gap exists, but it is on the other side of the road with no time to get there.
    reset();
    w.solid[300] = span(-1, 6);
    w.solid[330] = span(-6, 1);
    expect(fair()).toBe(false);
    // With time to get there it is fine.
    reset();
    w.solid[300] = span(-1, 6);
    w.solid[420] = span(-6, 1);
    expect(fair()).toBe(true);
    // A beam and a rocket that together cover the road.
    reset();
    w.solid[600] = span(-6, -0.5) | span(0, 6);
    expect(fair()).toBe(false);
    // A break longer than a jump.
    reset();
    w.chasm[600] = span(-6, 6);
    expect(fair()).toBe(true);
    w.chasm.fill(span(-6, 6), 600, 650);
    expect(fair()).toBe(false);
    // A solid row right where the jump comes down leaves no time to react.
    reset();
    w.chasm.fill(span(-6, 6), 600, 626);
    w.solid[632] = span(-6, 1);
    expect(fair()).toBe(false);
    expect(START & span(-0.1, 0.1)).not.toBe(0);
  });
});
