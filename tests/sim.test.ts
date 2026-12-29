import { describe, expect, it } from 'vitest';
import type { LocalInput } from '../src/contract';
import { botDrive, botGun, emptyInput } from '../src/sim/bot';
import * as C from '../src/sim/constants';
import { distAt, gapAt, groundAt, kitesAt, speedAt, warnAt } from '../src/sim/ramp';
import { applyMsg, createSim, step, type SimState } from '../src/sim/sim';
import { Schedule } from '../src/sim/spawner';
import { createView, updateView } from '../src/sim/view';

const input = (patch: Partial<LocalInput> = {}): LocalInput => ({ ...emptyInput(), ...patch });
const steps = (s: SimState, n: number, d: LocalInput | null = null, g: LocalInput | null = null): void => {
  for (let i = 0; i < n; i++) step(s, d, g);
};
/** A sim with a cleared road, so one rule can be tested at a time. */
function empty(): SimState {
  const s = createSim(1);
  s.schedule.extend(120);
  s.schedule.rows.length = 0;
  s.schedule.extend = () => {};
  return s;
}
type Kind = 'low' | 'tall' | 'crate' | 'scuttler' | 'roller';
function place(s: SimState, kind: Kind, ahead: number, id = 8): void {
  const d = distAt(s.tick / 60) + ahead;
  s.schedule.rows.push({ index: id / 8, t: s.tick / 60 + ahead / 18, d, safe: 0, strikes: [], pickup: null,
    cells: [{ id, kind, lane: 0, x: 0, fromX: 0 }] });
}

describe('determinism', () => {
  const play = (seed: number): string => {
    const s = createSim(seed), d = emptyInput(), view = createView();
    for (let i = 0; i < 5400; i++) { botDrive(s, d); botGun(s, d); step(s, d, d); s.events.length = 0; s.out.length = 0; }
    updateView(s, view);
    return JSON.stringify(view);
  };
  it('the same seed and inputs give the same state', () => expect(play(77)).toBe(play(77)));
  it('different seeds give different worlds', () => expect(play(77)).not.toBe(play(78)));
  it('the schedule does not depend on how it is extended', () => {
    const a = new Schedule(9, false), b = new Schedule(9, false);
    a.extend(400);
    for (let t = 0; t <= 400; t += 0.37) b.extend(t);
    b.extend(400);
    expect(b.rows).toEqual(a.rows);
  });
  it('a gunner peer sees enemies in the same lanes as the driver peer', () => {
    const a = createSim(5, { ghost: true }), b = createSim(5, { ghost: true });
    const left = input({ laneDelta: -1 });
    let compared = 0;
    for (let i = 0; i < 3000; i++) {
      step(a, left, null, { driver: true, gunner: false });
      step(b, null, input(), { driver: false, gunner: true });
      expect(b.enemies.map((e) => [e.id, e.x, e.z])).toEqual(a.enemies.map((e) => [e.id, e.x, e.z]));
      compared += a.enemies.length;
    }
    expect(compared).toBeGreaterThan(500);
  });
});

describe('ramp table', () => {
  it.each([
    [10, 18, 2.2, 1, 0], [60, 22, 1.8, 2, 1], [130, 27, 1.5, 3, 2], [240, 32, 1.25, 4, 3],
  ])('at %i s', (t, speed, gap, ground, kites) => {
    expect([speedAt(t), gapAt(t), groundAt(t), kitesAt(t)]).toEqual([speed, gap, ground, kites]);
  });
  it('warning times, caps and floors', () => {
    expect([warnAt(60), warnAt(130), warnAt(240), warnAt(2000)]).toEqual([1.3, 1.1, 0.95, 0.8]);
    expect([speedAt(2000), gapAt(2000), groundAt(2000), kitesAt(2000)]).toEqual([40, 1, 5, 4]);
    expect(speedAt(330)).toBeCloseTo(33, 5);
  });
  it('is smooth, and distance is the integral of speed', () => {
    let d = 0;
    for (let t = 0; t < 700; t += 0.01) {
      expect(Math.abs(speedAt(t + 0.01) - speedAt(t))).toBeLessThan(0.01);
      d += speedAt(t + 0.005) * 0.01;
    }
    expect(distAt(700)).toBeCloseTo(d, 0);
  });
  it('solo has about 60% of the ground enemies', () => {
    let solo = 0, coop = 0;
    for (let seed = 0; seed < 40; seed++) {
      for (const isSolo of [true, false]) {
        const s = new Schedule(seed, isSolo);
        s.extend(300);
        const n = s.rows.flatMap((r) => r.cells).filter((c) => ['scuttler', 'roller', 'hauler'].includes(c.kind)).length;
        if (isSolo) solo += n; else coop += n;
      }
    }
    expect(solo / coop).toBeGreaterThan(0.5);
    expect(solo / coop).toBeLessThan(0.7);
  });
});

describe('driver rules', () => {
  it('buffers a second lane change', () => {
    const s = empty();
    step(s, input({ laneDelta: -1 }), null);
    steps(s, 3);
    step(s, input({ laneDelta: 1 }), null);
    steps(s, 30);
    expect([s.driver.lane, s.driver.x]).toEqual([0, 0]);
  });
  it('a hit costs a pip, resets combo, then grants mercy', () => {
    const s = empty();
    s.combo = 4; s.comboT = 4;
    place(s, 'tall', 5, 8);
    place(s, 'tall', 12, 16);
    steps(s, 60);
    expect([s.driver.hull, s.combo]).toEqual([2, 1]);
  });
  it('a jump clears a low obstacle', () => {
    const s = empty();
    place(s, 'low', 7);
    steps(s, 10);
    step(s, input({ jump: true }), null);
    steps(s, 60);
    expect(s.driver.hull).toBe(3);
  });
  it('shield smashes for 2.5 s then cools for 8 s', () => {
    const s = empty();
    place(s, 'crate', 10);
    step(s, input({ shield: true }), null);
    steps(s, 60);
    expect(s.driver.hull).toBe(3);
    expect(s.events.some((e) => e.type === 'smash')).toBe(true);
    steps(s, 100);
    expect(s.driver.shield).toBe(0);
    step(s, input({ shield: true }), null);
    expect(s.driver.shield).toBe(0);
    steps(s, 8 * 60);
    step(s, input({ shield: true }), null);
    expect(s.driver.shield).toBeGreaterThan(2);
  });
  it('a roller cannot be rammed', () => {
    const s = empty();
    place(s, 'roller', 10);
    step(s, input({ shield: true }), null);
    steps(s, 60);
    expect(s.driver.hull).toBe(2);
  });
  it('a smashed scuttler scores; three hits end the run', () => {
    const s = empty();
    place(s, 'scuttler', 10);
    step(s, input({ shield: true }), null);
    steps(s, 60);
    expect([s.kills, s.bonus]).toEqual([1, 50]);
    s.driver.shield = 0; s.driver.hull = 1;
    place(s, 'tall', 5, 16);
    steps(s, 60);
    expect(s.over).toBe(true);
  });
  it('double jump only with the power-up', () => {
    for (const power of [0, 10]) {
      const s = empty();
      s.driver.doubleJump = power;
      step(s, input({ jump: true }), null);
      steps(s, 20);
      step(s, input({ jump: true }), null);
      steps(s, 30);
      expect(s.driver.y > 0).toBe(power > 0);
    }
  });
});

describe('gunner rules', () => {
  const firing = input({ firing: true });
  it('overheats after about 4 s and locks for 1.5 s', () => {
    const s = empty();
    let n = 0;
    while (!s.events.some((e) => e.type === 'overheat')) { step(s, null, firing); n++; }
    expect(n / 60).toBeCloseTo(4, 1);
    steps(s, 80, null, firing);
    expect(s.gun.firing).toBe(false);
    steps(s, 20, null, firing);
    expect(s.gun.firing).toBe(true);
  });
  it('a near miss cools the gun', () => {
    const s = empty();
    s.gun.heat = 0.8;
    applyMsg(s, { k: 'near', tick: 0 }, { driver: false, gunner: true });
    expect(s.gun.heat).toBeCloseTo(0.5);
  });
  it('shoots an enemy dead, which drops a core the driver collects', () => {
    const s = empty();
    place(s, 'scuttler', 40);
    const aim = input({ firing: true, aimPitch: Math.atan2(-2, 42) });
    steps(s, 30, null, aim);
    expect([s.kills, s.bonus, s.drops.length]).toEqual([1, 50, 1]);
    steps(s, 200);
    expect(s.gun.cores).toBe(1);
  });
  it('the same kill applied twice counts once', () => {
    const s = empty();
    const m = { k: 'kill', id: 42, kind: 'kite', x: 0, y: 8, z: 40, lane: 0, d: 100, tick: 1, drop: true } as const;
    applyMsg(s, m, { driver: true, gunner: false });
    applyMsg(s, m, { driver: true, gunner: false });
    expect([s.kills, s.bonus, s.drops.length]).toEqual([1, 100, 1]);
  });
  it('five cores make a harpoon, three at most', () => {
    const s = empty();
    for (let id = 1; id <= 40; id++) applyMsg(s, { k: 'core', id }, { driver: false, gunner: true });
    expect([s.gun.harpoons, s.gun.cores]).toEqual([3, 4]);
  });
  it('a harpoon flies, explodes and kills everything in the blast', () => {
    const s = empty();
    place(s, 'scuttler', 40, 8);
    place(s, 'roller', 33, 16); // rollers show 1.25x further out
    step(s, null, input({ harpoon: true, aimPitch: Math.atan2(-2, 42) }));
    expect(s.gun.harpoons).toBe(0);
    steps(s, 60);
    expect(s.kills).toBe(2);
  });
  it('combo climbs to x5 and decays after 4 s', () => {
    const s = empty();
    for (let id = 1; id <= 7; id++) {
      applyMsg(s, { k: 'kill', id, kind: 'kite', x: 0, y: 8, z: 40, lane: 0, d: 0, tick: 0, drop: false }, { driver: true, gunner: false });
    }
    expect([s.combo, s.bonus]).toEqual([5, 100 * (1 + 2 + 3 + 4 + 5 + 5 + 5)]);
    steps(s, 4 * 60 + 2);
    expect(s.combo).toBe(1);
  });
  it('aim assist is wider solo than in co-op', () => {
    for (const solo of [true, false]) {
      const s = empty();
      s.solo = solo;
      place(s, 'scuttler', 40);
      step(s, null, input({ aimYaw: 7 * Math.PI / 180, aimPitch: Math.atan2(-2, 42) }));
      expect(s.gun.target !== 0).toBe(solo);
    }
  });
});

describe('the boss and worlds', () => {
  it('the moth arrives at 240 s, fires salvos and can be killed', () => {
    const s = createSim(3, { startTime: 239, ghost: true }), view = createView(), aim = emptyInput();
    let spawned = false, salvo = false, killed = false;
    for (let i = 0; i < 45 * 60 && !killed; i++) {
      botGun(s, aim);
      step(s, null, aim);
      updateView(s, view);
      salvo ||= view.bossActive && view.strikes.length >= 2;
      for (const e of s.events) {
        spawned ||= e.type === 'bossSpawn';
        killed ||= e.type === 'kill' && e.kind === 'moth' && e.points >= 1000;
      }
      s.events.length = 0;
    }
    expect([spawned, salvo, killed]).toEqual([true, true, true]);
  });
  it('switches world each minute through a 6 s gate', () => {
    const s = createSim(3, { ghost: true }), view = createView();
    const at = (t: number): [string, string, number] => {
      while (s.tick < t * 60) step(s, null, null);
      updateView(s, view);
      return [view.world, view.nextWorld, view.worldBlend];
    };
    expect(at(30)).toEqual(['salt', 'fungal', 0]);
    expect(at(60)).toEqual(['salt', 'fungal', 0.5]);
    expect(at(70)).toEqual(['fungal', 'glass', 0]);
    expect(at(250)).toEqual(['salt', 'fungal', 0]);
    expect(view.worldLoop).toBe(1);
  });
  it('view arrays are pooled', () => {
    const s = createSim(3, { ghost: true }), view = createView();
    const seen = new Set<object>();
    for (let i = 0; i < 3600; i++) { step(s, null, null); updateView(s, view); for (const o of view.obstacles) seen.add(o); }
    expect(seen.size).toBeLessThan(40);
  });
  it('constants match the spec', () => {
    expect([C.SHIELD_TIME, C.SHIELD_COOLDOWN, C.MAX_HULL, C.MAX_HARPOONS, C.CORES_PER_HARPOON]).toEqual([2.5, 8, 3, 3, 5]);
  });
});

describe('headless solo bot', () => {
  it('survives past 60 s on every one of 30 seeds', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = createSim(seed, { solo: true }), i = emptyInput();
      while (s.tick < 61 * 60 && !s.over) { botDrive(s, i); botGun(s, i); step(s, i, i); s.events.length = 0; s.out.length = 0; }
      expect(s.over, `seed ${seed} died at ${s.tick / 60} s`).toBe(false);
    }
  }, 120_000);
});
