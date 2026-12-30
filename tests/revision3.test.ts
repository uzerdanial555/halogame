/** Revision 3: free steering, a gun that never stops, rockets, and a partner who does not jitter. */
import { describe, expect, it } from 'vitest';
import { ROAD_HALF, TRUCK_HALF_WIDTH, type GameEvent, type LocalInput } from '../src/contract';
import { PROTOCOL } from '../src/net/protocol';
import { botDrive, botGun, emptyInput } from '../src/sim/bot';
import * as C from '../src/sim/constants';
import { distAt } from '../src/sim/ramp';
import { applyMsg, createSim, step, type SimState } from '../src/sim/sim';
import { ROCKET_BASE, type CellKind, type Row } from '../src/sim/spawner';
import { createView, updateView } from '../src/sim/view';
import { pair, run, start } from './helpers';

const input = (patch: Partial<LocalInput> = {}): LocalInput => ({ ...emptyInput(), ...patch });

function empty(): SimState {
  const s = createSim(1, { noSwarm: true });
  s.schedule.rows.length = 0;
  s.rowHead = 0;
  s.schedule.extend = () => {};
  return s;
}
function row(s: SimState, lead: number, id: number): Row {
  const t = s.tick / 60 + lead;
  const r: Row = { index: id, t, d: distAt(t), safe: 0, cells: [], strikes: [], rockets: [], pickup: null, span: 0, air: false };
  s.schedule.rows.push(r);
  s.schedule.rows.sort((a, b) => a.t - b.t);
  return r;
}
function block(s: SimState, kind: CellKind, x: number, width: number, lead = 1, id = 1): void {
  row(s, lead, id).cells.push({ id: id * 16, kind, x, width, fromX: x });
}
function rocket(s: SimState, targetX: number, lead = C.ROCKET_FLIGHT + 0.5): number {
  const id = ROCKET_BASE + 4;
  const r = row(s, lead, 1);
  r.rockets.push({ id, targetX, impact: r.t, shooter: 999, fromX: 0, fromY: 9, fromZ: 40 });
  return id;
}
/** Run for a while and collect what happened. */
function play(s: SimState, ticks: number, driver: (k: number) => LocalInput | null = () => null, gunner: LocalInput | null = null): GameEvent[] {
  const out: GameEvent[] = [];
  for (let k = 0; k < ticks; k++) {
    step(s, driver(k), gunner);
    out.push(...s.events);
    s.events.length = 0; s.out.length = 0;
  }
  return out;
}
const count = (events: GameEvent[], type: GameEvent['type']): number => events.filter((e) => e.type === type).length;

describe('steering', () => {
  it('reaches about 13 m/s in about 0.18 s and never goes faster', () => {
    const s = empty(), right = input({ steer: 1 }), speeds: number[] = [];
    for (let k = 0; k < 20; k++) { step(s, right, null); speeds.push(s.driver.vx); }
    expect(speeds.findIndex((v) => v >= 12.99) + 1).toBeGreaterThanOrEqual(10);
    expect(speeds.findIndex((v) => v >= 12.99) + 1).toBeLessThanOrEqual(12);
    expect(Math.max(...speeds)).toBeLessThanOrEqual(13.001);
    const wild = empty();
    step(wild, input({ steer: 50 }), null);
    expect(wild.driver.steer).toBe(1);
  });
  it('is analogue, and stays where it was left', () => {
    const s = empty();
    play(s, 30, () => input({ steer: 0.5 }));
    expect(s.driver.vx).toBeCloseTo(6.5, 5);
    play(s, 20, () => input());
    const x = s.driver.x;
    play(s, 120, () => input());
    expect(x).toBeGreaterThan(1);
    expect(s.driver.x).toBeCloseTo(x, 9);
  });
  it.each([-1, 1])('eases into the road edge without a hit (side %i)', (side) => {
    const s = empty();
    let worst = 0;
    const events: GameEvent[] = [];
    for (let k = 0; k < 180; k++) {
      events.push(...play(s, 1, () => input({ steer: side })));
      worst = Math.max(worst, side * s.driver.x);
    }
    expect(worst).toBeLessThanOrEqual(ROAD_HALF - TRUCK_HALF_WIDTH + 1e-9);
    expect(side * s.driver.x).toBeGreaterThan(C.X_MAX - 0.01);
    expect(count(events, 'hullHit')).toBe(0);
  });
  it('steers less, but still steers, in the air', () => {
    const s = empty();
    play(s, 30, (k) => input({ steer: 1, jump: k === 0 }));
    expect(s.driver.y).toBeGreaterThan(0);
    expect(s.driver.vx).toBeGreaterThan(4);
    expect(s.driver.vx).toBeLessThanOrEqual(C.AIR_SPEED + 1e-9);
  });
});

describe('hits go by true width', () => {
  const kinds: CellKind[] = ['tall', 'crate', 'low'];
  it.each(kinds)('%s', (kind) => {
    for (const [width, at] of [[1.6, -2.3], [4.2, 0.7]]) {
      for (const side of [-1, 1]) {
        for (const [gap, hull] of [[-0.02, 66], [0.02, 100]]) {
          const s = empty();
          s.driver.x = at + side * (width / 2 + TRUCK_HALF_WIDTH + gap);
          block(s, kind, at, width);
          play(s, 90);
          expect(s.driver.hull, `${width} wide, side ${side}, gap ${gap}`).toBe(hull);
        }
      }
    }
  });
  it('beams too', () => {
    for (const [gap, hull] of [[-0.02, 66], [0.02, 100]]) {
      const s = empty();
      s.driver.x = 1 - (1.2 + TRUCK_HALF_WIDTH + gap);
      const r = row(s, 1.5, 1);
      r.strikes.push({ id: 26, x: 1, width: 2.4, impact: r.t, warn: 1.1, shooter: 999 });
      play(s, 120);
      expect(s.driver.hull).toBe(hull);
    }
  });
});

describe('the gun never overheats', () => {
  it('fires ten times a second for a whole minute', () => {
    const s = empty(), ticks: number[] = [];
    const fire = input({ firing: true });
    for (let k = 0; k < 60 * 60; k++) {
      step(s, null, fire);
      if (s.events.some((e) => e.type === 'shot')) ticks.push(k);
      s.events.length = 0;
      expect(s.gun.heat).toBeLessThanOrEqual(1);
    }
    expect(ticks).toHaveLength(600);
    expect(Math.max(...ticks.slice(1).map((t, i) => t - ticks[i]))).toBe(C.FIRE_TICKS);
    expect(s.gun.firing).toBe(true);
  });
});

describe('near misses', () => {
  const shaves = (s: SimState, n: number, from: number): void => {
    for (let i = 0; i < n; i++) block(s, 'tall', 1.5 + TRUCK_HALF_WIDTH + 0.3, 3, 1 + i * 0.5, from + i);
  };
  it('three in a row give one core', () => {
    const s = empty();
    shaves(s, 3, 1);
    const events = play(s, 180);
    expect([count(events, 'nearMiss'), s.gun.cores, s.driver.hull]).toEqual([3, 1, 100]);
  });
  it('a hit breaks the run', () => {
    const s = empty();
    shaves(s, 2, 1);
    play(s, 120);
    block(s, 'tall', 0, 3, 0.5, 10);
    play(s, 90);
    shaves(s, 2, 20);
    play(s, 150);
    expect([s.driver.hull, s.gun.cores]).toEqual([66, 0]);
  });
});

describe('rockets', () => {
  it('shows a fixed landing spot for over 1.5 s, and costs 34 health', () => {
    const s = empty(), view = createView(), events: GameEvent[] = [], seen: number[] = [];
    rocket(s, 0.5);
    for (let k = 0; k < 240; k++) {
      step(s, null, null);
      events.push(...s.events); s.events.length = 0;
      updateView(s, view);
      for (const r of view.rockets) { seen.push(r.targetX); expect(r.radius).toBe(1.6); }
    }
    expect(seen.length).toBeGreaterThan(1.5 * 60);
    expect(new Set(seen)).toEqual(new Set([0.5]));
    expect([count(events, 'rocketLaunch'), count(events, 'rocketImpact'), count(events, 'hullHit'), s.driver.hull]).toEqual([1, 1, 1, 66]);
  });
  it('does not follow a truck that steers away', () => {
    const s = empty();
    rocket(s, 0);
    play(s, 240, () => input({ steer: 1 }));
    expect(s.driver.hull).toBe(100);
  });
  it('misses just outside the blast', () => {
    for (const [gap, hull] of [[-0.02, 66], [0.02, 100]]) {
      const s = empty();
      s.driver.x = -(C.ROCKET_RADIUS + TRUCK_HALF_WIDTH + gap);
      rocket(s, 0);
      play(s, 240);
      expect(s.driver.hull).toBe(hull);
    }
  });
  it('is absorbed by the shield', () => {
    const s = empty();
    rocket(s, 0, 2.3);
    play(s, 200, (k) => input({ shield: k === 30 }));
    expect(s.driver.hull).toBe(100);
  });
  it('is shot down by two hits', () => {
    const s = empty(), aim = emptyInput();
    const id = rocket(s, 0);
    const events: GameEvent[] = [];
    let atFirst = false;
    for (let k = 0; k < 240; k++) {
      botGun(s, aim);
      step(s, null, aim);
      if (s.damage.get(id) === 1) atFirst ||= s.rockets.length === 1;
      events.push(...s.events); s.events.length = 0; s.out.length = 0;
    }
    expect(atFirst).toBe(true);
    expect([s.damage.get(id), count(events, 'rocketDown'), count(events, 'rocketImpact'), s.driver.hull]).toEqual([2, 1, 0, 100]);
    applyMsg(s, { k: 'down', id, x: 0, y: 3, z: 9, tick: 1 }, { driver: true, gunner: false });
    expect(count(s.events, 'rocketDown')).toBe(0);
  });
  it('none before 60 s', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const s = createSim(seed);
      s.schedule.extend(90);
      for (const r of s.schedule.rows) for (const k of r.rockets) expect(k.impact - C.ROCKET_FLIGHT).toBeGreaterThanOrEqual(60);
    }
  });
});

describe('the bot', () => {
  it('steers, jumps chasms and shoots rockets down', () => {
    let steered = 0, cleared = 0, fell = 0, down = 0, landed = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = createSim(seed, { startTime: 90 }), i = emptyInput();
      for (let k = 0; k < 40 * 60; k++) {
        botDrive(s, i); botGun(s, i); step(s, i, i);
        if (Math.abs(i.steer) > 0.5) steered++;
        cleared += count(s.events, 'chasmClear'); fell += count(s.events, 'lavaHit');
        down += count(s.events, 'rocketDown'); landed += count(s.events, 'rocketImpact');
        s.events.length = 0; s.out.length = 0;
        s.driver.hull = 100;
      }
    }
    expect(steered).toBeGreaterThan(1000);
    expect([cleared > 10, fell]).toEqual([true, 0]);
    expect(down).toBeGreaterThan(20);
    expect(down).toBeGreaterThan(landed * 3);
  }, 60_000);
});

describe('co-op while steering hard', () => {
  it('is protocol 4', () => expect(PROTOCOL).toBe(4));

  it.each([3, 5, 8])('the partner truck glides and converges (net seed %i)', async (seed) => {
    const { hub, host, guest } = await pair({ delay: 0.2, loss: 0.02, seed });
    start(hub, host, guest);
    host.bot = false;
    let last = guest.s.view.skiff.x, worst = 0, total = 0;
    const trail: number[] = [];
    const FRAMES = 40 * 60;
    for (let k = 0; k < FRAMES; k++) {
      // Flick from lock to lock, with a jump now and then.
      host.input.steer = Math.floor(k / 37) % 2 ? -1 : 1;
      host.s.sim.driver.hull = 100;
      run(hub, [host, guest], 1 / 60);
      if (k % 200 === 0) host.input.jump = true;
      const x = guest.s.view.skiff.x;
      worst = Math.max(worst, Math.abs(x - last));
      last = x;
      trail.push(host.s.view.skiff.x);
      total += Math.abs(x - trail[trail.length - 1]);
    }
    // The truck itself moves 0.22 m a frame; catching up adds at most 0.2 m, two steps a frame at times.
    expect(worst).toBeLessThan(0.85);
    expect(total / FRAMES).toBeLessThan(2.5);
    host.input.steer = 0;
    run(hub, [host, guest], 3);
    expect(Math.abs(guest.s.view.skiff.x - host.s.view.skiff.x)).toBeLessThan(0.05);
    expect(guest.s.view.hull).toBe(host.s.view.hull);
  }, 60_000);
});
