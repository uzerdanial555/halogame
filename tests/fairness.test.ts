import { describe, expect, it } from 'vitest';
import { emptyInput } from '../src/sim/bot';
import { speedAt } from '../src/sim/ramp';
import { createSim, step } from '../src/sim/sim';
import { firstUnfair, observe, reach, trace, type World } from './solver';

const TOP = 580; // speed has capped at 40; a boss window opens at 600
const TICKS = 30 * 60;

describe('fairness at top speed', () => {
  it('starts at the speed cap', () => expect(speedAt(TOP)).toBe(40));

  it('every reachable lane survives the next hazard group, over 2100 seeds', () => {
    const total = { obstacles: 0, enemies: 0, strikes: 0, boss: 0 };
    const failures: string[] = [];
    for (let seed = 1; seed <= 2100; seed++) {
      const w = observe(seed, TOP, TICKS, seed % 3 === 0);
      for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += w.seen[k];
      const bad = firstUnfair(w);
      if (bad >= 0) failures.push(`seed ${seed} tick ${bad}`);
    }
    expect(failures).toEqual([]);
    // The proof is only worth something if the hazards were really there.
    expect(total.obstacles).toBeGreaterThan(2100 * 10);
    expect(total.enemies).toBeGreaterThan(2100 * 3);
    expect(total.strikes).toBeGreaterThan(2100 * 3);
    expect(total.boss).toBeGreaterThan(2100);
  }, 600_000);

  it('holds through the early and middle game too', () => {
    for (let seed = 1; seed <= 150; seed++) {
      for (const start of [0, 45, 170, 235, 415]) expect(firstUnfair(observe(seed, start, TICKS, false))).toBe(-1);
    }
  }, 600_000);

  it('the found paths take no damage in the real sim', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const w = observe(seed, TOP, TICKS, false);
      const parents: Int32Array[] = [];
      const end = reach(w, 1, 0, TICKS, parents);
      expect(end).not.toBeNull();
      const path = trace(parents, 0, TICKS, end![0]);
      const sim = createSim(seed, { startTime: TOP });
      const input = emptyInput();
      for (let k = 1; k <= TICKS; k++) {
        input.laneDelta = path[k].lane as -1 | 0 | 1; input.jump = path[k].jump;
        sim.driver.shield = 0; // shield pickups must not be what saves the run
        step(sim, input, null);
        if (sim.events.some((e) => e.type === 'smash')) throw new Error(`seed ${seed}: smash at tick ${k}`);
        sim.events.length = 0; sim.out.length = 0;
        if (sim.driver.hull < 3) throw new Error(`seed ${seed}: hit at tick ${k}`);
      }
      expect(sim.driver.hull).toBe(3);
      expect(sim.kills).toBe(0);
    }
  }, 600_000);

  it('the solver does reject an unfair road', () => {
    const wall: World = observe(1, TOP, TICKS, false);
    wall.mask[600] = 0b111000;
    expect(firstUnfair(wall)).toBeGreaterThan(0);
    // Two lane changes with no time to make them.
    wall.mask.fill(0);
    wall.mask[300] = 0b110000;
    for (let k = 305; k < 310; k++) wall.mask[k] = 0b011000;
    expect(firstUnfair(wall)).toBeGreaterThan(0);
  });
});
