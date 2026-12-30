/** Revision 4: swarms in waves, ground enemies that shoot, and a health bar that refills. */
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../src/contract';
import { LoopbackHub } from '../src/net/loopback';
import { guestRoom, hostRoom } from '../src/session/index';
import { botDrive, botGun, emptyInput } from '../src/sim/bot';
import * as C from '../src/sim/constants';
import { distAt } from '../src/sim/ramp';
import { applyMsg, createSim, step, type SimState } from '../src/sim/sim';
import { ROCKET_BASE, type Row } from '../src/sim/spawner';
import { ENTER, EXIT, peakAt, SWARM_BASE, type Member } from '../src/sim/swarm';
import { inBreather } from '../src/sim/worlds';
import { lasts as survives, midDriver, midGunner } from './bots';
import { peer, run, start } from './helpers';

const isSwarm = (k: string): boolean => k === 'mite' || k === 'spitter' || k === 'lobber';

function member(patch: Partial<Member> & { kind: Member['kind'] }): Member {
  return { id: SWARM_BASE + 1, born: 0, end: 60, x: 0, z: 30, y: 1, phase: 0, far: false, air: false, fire0: 0, volleys: 0, tell: C.SPIT_TELL, every: C.SPIT_EVERY, ...patch };
}
/** A cleared road with only the members given. */
function only(...members: Member[]): SimState {
  const s = createSim(1);
  s.schedule.rows.length = 0;
  s.rowHead = 0;
  s.schedule.extend = () => {};
  const minute = { waves: [], members };
  s.schedule.swarm.minute = () => minute;
  return s;
}
function row(s: SimState, lead: number): Row {
  const t = s.tick / 60 + lead;
  const r: Row = { index: 1, t, d: distAt(t), safe: 0, cells: [], strikes: [], rockets: [], pickup: null, span: 0, air: false };
  s.schedule.rows.push(r);
  return r;
}
function play(s: SimState, ticks: number): GameEvent[] {
  const out: GameEvent[] = [];
  for (let k = 0; k < ticks; k++) {
    step(s, null, null);
    out.push(...s.events);
    s.events.length = 0; s.out.length = 0;
  }
  return out;
}
const amounts = (e: GameEvent[]): number[] => e.flatMap((x) => (x.type === 'hullHit' ? [x.amount] : []));

describe('waves', () => {
  /** Swarm enemies alive, each tick of an untouched run. */
  function census(solo: boolean, seed: number) {
    const s = createSim(seed, { ghost: true, solo });
    const waves = new Map<number, { high: number; lull: number; mid: number }>();
    let most = 0, gates = 0, first = 0;
    const events: string[] = [];
    while (s.tick < 345 * 60) {
      step(s, null, null);
      for (const e of s.events) if (e.type === 'waveStart' || e.type === 'waveClear') events.push(`${e.type}${e.wave}`);
      s.events.length = 0;
      const t = s.tick / 60, n = s.enemies.filter((e) => isSwarm(e.kind)).length;
      most = Math.max(most, s.enemies.length);
      if (inBreather(t)) gates += n;
      const w = s.schedule.swarm.waveAt(t);
      if (!w) continue;
      if (!first && t >= w.build) first = t;
      const q = waves.get(w.wave) ?? { high: 0, lull: 0, mid: (w.peak + w.thin) / 2 };
      q.high = Math.max(q.high, n);
      if (t < w.build) q.lull = Math.max(q.lull, n);
      waves.set(w.wave, q);
    }
    return { waves: [...waves.values()], most, gates, first, events };
  }

  it.each([false, true])('swell to the peak and die away (solo %s)', (solo) => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const c = census(solo, seed), share = solo ? 0.75 : 1;
      for (const [at, want] of [[30, 10], [90, 18], [180, 26], [300, 34]]) {
        expect(peakAt(at)).toBe(want);
        const w = c.waves.reduce((a, b) => (Math.abs(b.mid - at) < Math.abs(a.mid - at) ? b : a));
        expect(w.high, `peak near ${at}`).toBeGreaterThanOrEqual(Math.floor(want * share) - 3);
        expect(w.high, `peak near ${at}`).toBeLessThanOrEqual(Math.ceil(want * share) + 3);
      }
      for (const w of c.waves) {
        expect(w.lull).toBeLessThanOrEqual(3);
        expect(w.lull).toBeGreaterThan(0); // something far off to shoot
      }
      expect(c.first).toBeLessThanOrEqual(8);
      expect(c.most).toBeLessThanOrEqual(C.MAX_ENEMIES);
      expect(c.gates, 'enemies in a gate or the crash landing').toBe(0);
      expect(c.events.slice(0, 4)).toEqual(['waveStart1', 'waveClear1', 'waveStart2', 'waveClear2']);
    }
  }, 60_000);

  it('fights close: at every peak a third or more are within 35 m', () => {
    let samples = 0;
    for (const solo of [false, true]) {
      for (const seed of [1, 2, 3, 4, 5]) {
        const s = createSim(seed, { ghost: true, solo });
        while (s.tick < 345 * 60) {
          step(s, null, null); s.events.length = 0;
          const t = s.tick / 60, w = s.schedule.swarm.waveAt(t);
          if (!w || t < w.peak || t > w.thin || s.tick % 30) continue;
          const alive = s.enemies.filter((e) => isSwarm(e.kind));
          const near = alive.filter((e) => Math.hypot(e.x, e.z) <= 35);
          expect(near.length / alive.length, `seed ${seed} at ${t} s`).toBeGreaterThanOrEqual(1 / 3);
          samples++;
        }
      }
    }
    expect(samples).toBeGreaterThan(1000);
  }, 60_000);

  it('gives every bolt at least 0.7 s of flight, however close the shooter', () => {
    const s = only(member({ kind: 'spitter', x: 7, z: 16, fire0: 2, volleys: 1 }));
    s.driver.x = C.X_MAX;
    play(s, 122);
    expect(s.bolts.length).toBe(3);
    for (const b of s.bolts) expect((b.arrive - b.fire) / 60).toBeGreaterThanOrEqual(0.7);
  });

  it('keeps every shooter inside the gunner\'s arc while it can fire', () => {
    let checked = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = createSim(seed, { solo: seed % 2 === 0 });
      for (let m = 0; m < 12; m++) {
        for (const e of s.schedule.swarm.minute(m).members) {
          if (e.kind === 'mite' || e.far) continue;
          if (e.kind === 'spitter' && e.volleys) {
            expect(e.fire0 - e.tell).toBeGreaterThanOrEqual(e.born + ENTER);
            expect(e.fire0 + (e.volleys - 1) * e.every).toBeLessThanOrEqual(e.end - EXIT + 1e-9);
          }
          // Worst case: the truck against the far edge, the enemy at the far end of its sway.
          expect(Math.atan2(Math.abs(e.x) + C.X_MAX, e.z - C.GUN_Z)).toBeLessThan(0.95);
          // Off the road, near enough to read on a phone.
          expect(Math.abs(e.x) - 1.2).toBeGreaterThanOrEqual(e.kind === 'spitter' ? 7 - 1e-9 : C.X_MAX + 2);
          expect(Math.abs(e.x) + 1.2).toBeLessThanOrEqual(e.kind === 'spitter' ? 13 + 1e-9 : 22);
          const [near, far] = e.kind === 'spitter' ? [16, 32] : [28, 45];
          expect(e.z - (e.kind === 'spitter' ? 3 : 2)).toBeGreaterThanOrEqual(near);
          expect(e.z + (e.kind === 'spitter' ? 3 : 2)).toBeLessThanOrEqual(far);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(5000);
  });
});

describe('health', () => {
  it('a bolt costs 4 and no mercy; it can be sidestepped, jumped or blocked', () => {
    const shooter = (): Member => member({ kind: 'spitter', fire0: 1, volleys: 1 });
    const s = only(shooter());
    const events = play(s, 240);
    expect(amounts(events)).toEqual([4]);
    expect([s.driver.mercy, events.filter((e) => e.type === 'boltFire').length]).toEqual([0, 1]);
    for (const [dodge, lead] of [[{ steer: 1 }, 45], [{ shield: true }, 20], [{ jump: true }, 20]] as const) {
      const d = only(shooter()), input = emptyInput(), hits: number[] = [];
      for (let k = 0; k < 240; k++) {
        const b = d.bolts[0], soon = !!b && b.arrive - d.tick <= lead && b.arrive > d.tick;
        step(d, soon ? { ...input, ...dodge } : input, null);
        hits.push(...amounts(d.events));
        if (soon && 'steer' in dodge) input.steer = 1;
        d.events.length = 0;
      }
      expect(hits, JSON.stringify(dodge)).toEqual([]);
    }
  });

  it('mites cost 2 early (6 later) if passed close, nothing if run over or far off', () => {
    for (const [x, hits, kills] of [[0, [], 1], [2.5, [2], 0], [5, [], 0]] as const) {
      const s = only(member({ kind: 'mite', end: 4.8, x, y: 0.5 }));
      // Hold still against the mite's wobble.
      const events = play(s, 300);
      expect(amounts(events), `mite at ${x}`).toEqual(hits);
      expect(events.filter((e) => e.type === 'kill').length, `mite at ${x}`).toBe(kills);
    }
  });

  it('obstacles, beams and rockets cost 34, lava 40', () => {
    for (const kind of ['tall', 'beam', 'rocket', 'lava'] as const) {
      const s = only(), r = row(s, 2.5);
      if (kind === 'tall') r.cells.push({ id: 16, kind, x: 0, width: 3, fromX: 0 });
      if (kind === 'beam') r.strikes.push({ id: 26, x: 0, width: 3, impact: r.t, warn: 1.1, shooter: 999 });
      if (kind === 'rocket') r.rockets.push({ id: ROCKET_BASE, targetX: 0, impact: r.t, shooter: 999, fromX: 0, fromY: 9, fromZ: 40 });
      if (kind === 'lava') { r.span = 6; r.cells.push({ id: 16, kind: 'chasm', x: 0, width: 12, fromX: 0 }); }
      expect(amounts(play(s, 200)), kind).toEqual([kind === 'lava' ? 40 : 34]);
    }
  });

  it('refills after 4 s at 30 a second, and a new hit starts the wait again', () => {
    const s = only(), events: GameEvent[] = [];
    s.driver.hull = 50;
    s.driver.calm = 0;
    events.push(...play(s, 240));
    expect(s.driver.hull).toBe(50);
    events.push(...play(s, 30));
    expect(s.driver.hull).toBeCloseTo(65, 6);
    row(s, 0.3).cells.push({ id: 16, kind: 'tall', x: 0, width: 3, fromX: 0 });
    events.push(...play(s, 30));
    const low = s.driver.hull;
    expect(low).toBeGreaterThan(31);
    expect(low).toBeLessThan(46);
    events.push(...play(s, 200));
    expect(s.driver.hull).toBe(low);
    events.push(...play(s, 200));
    expect(s.driver.hull).toBe(100);
    expect(events.filter((e) => e.type === 'healStart').length).toBe(2);
    expect(events.filter((e) => e.type === 'healFull').length).toBe(1);
  });

  it('a repair gives 50 at once', () => {
    const s = only(), r = row(s, 0.3);
    s.driver.hull = 20; s.driver.calm = 0;
    r.pickup = { id: 24, kind: 'repair', x: 0, d: r.d };
    play(s, 40);
    expect(s.driver.hull).toBe(70);
  });

  it('bolt damage is capped at about 12 a second however many shoot', () => {
    const crowd = Array.from({ length: 30 }, (_, i) => member({ id: SWARM_BASE + i, kind: 'spitter', fire0: 701 + i * 0.1, volleys: 4, end: 800 }));
    const s = only(...crowd);
    s.tick = 700 * 60; // past the eased stretch: the full cap
    const hits: number[] = [];
    for (let k = 0; k < 14 * 60; k++) {
      hits[k] = amounts(play(s, 1)).reduce((a, b) => a + b, 0);
      s.driver.hull = 100;
    }
    const worst = (n: number): number => Math.max(...hits.map((_, i) => hits.slice(i, i + n).reduce((a, b) => a + b, 0)));
    expect(worst(300)).toBeLessThanOrEqual(12 * 5 + C.BOLT_BURST);
    expect(worst(300)).toBeGreaterThan(48); // and the cap was really reached
  });

  it('killing a shooter stops its bolts, even when the news is late', () => {
    const s = only(member({ kind: 'spitter', fire0: 1, volleys: 3 }));
    play(s, 65);
    expect(s.bolts.length).toBe(3);
    applyMsg(s, { k: 'kill', id: SWARM_BASE + 1, kind: 'spitter', x: 0, y: 1, z: 30, d: 0, tick: 50, drop: false }, { driver: true, gunner: false });
    expect(s.bolts.length).toBe(0);
    expect(amounts(play(s, 600))).toEqual([]);
  });
});

const idle = (seed: number, solo: boolean): number => survives('idle', seed, solo, 60);

describe('balance', () => {
  /** Seconds each run lasts, up to `until`. */
  function lasts(solo: boolean, shoots: boolean, until: number): number[] {
    return Array.from({ length: 30 }, (_, n) => {
      const s = createSim(n + 1, { solo }), input = emptyInput();
      while (s.tick < until * 60 && !s.over) {
        botDrive(s, input);
        if (shoots) botGun(s, input);
        step(s, input, input);
        s.events.length = 0; s.out.length = 0;
      }
      return s.tick / 60;
    });
  }
  it.each([false, true])('a skilled bot reaches 180 s, an idle gunner does not (solo %s)', (solo) => {
    expect(Math.min(...lasts(solo, true, 181))).toBeGreaterThan(180);
    expect(Math.max(...lasts(solo, false, 181))).toBeLessThan(180);
  }, 120_000);

  it.each([false, true])('no wave in the first minute can empty a shooter\'s bar with bolts and mites (solo %s)', (solo) => {
    let worst = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = createSim(seed, { solo }), input = emptyInput(), drive = midDriver(), gun = midGunner();
      const taken = new Map<number, number>();
      while (s.tick < 60 * 60) {
        drive(s, input); gun(s, input);
        step(s, input, input);
        const wave = s.schedule.swarm.waveAt(s.tick / 60)?.wave ?? 0;
        // Everything smaller than a big hit, with no allowance for healing.
        for (const n of amounts(s.events)) if (n < C.DMG_BIG) taken.set(wave, (taken.get(wave) ?? 0) + n);
        s.events.length = 0; s.out.length = 0;
        s.driver.hull = 100;
      }
      worst = Math.max(worst, ...taken.values());
    }
    expect(worst).toBeGreaterThan(0);
    expect(worst).toBeLessThan(C.MAX_HULL);
  }, 60_000);

  it.each([false, true])('an idle gunner is never finished off before 45 s (solo %s)', (solo) => {
    for (let seed = 1; seed <= 40; seed++) expect(idle(seed, solo)).toBeGreaterThanOrEqual(C.GRACE_UNTIL);
  }, 60_000);

  it('steps 40 enemies and 60 bolts in well under 2 ms', () => {
    const crowd = Array.from({ length: 40 }, (_, i) =>
      member({ id: SWARM_BASE + i, kind: 'spitter', x: (i % 9) * 2 - 8, z: 25 + i, fire0: 1 + (i % 20) * 0.02, volleys: 20, end: 90 }));
    const s = only(...crowd), input = { ...emptyInput(), firing: true };
    s.ghost = true;
    for (let k = 0; k < 100; k++) { step(s, input, input); s.events.length = 0; }
    expect(s.enemies.length).toBeGreaterThan(30);
    expect(s.bolts.length).toBeGreaterThanOrEqual(60);
    const from = performance.now();
    for (let k = 0; k < 600; k++) { step(s, input, input); s.events.length = 0; s.out.length = 0; }
    expect((performance.now() - from) / 600).toBeLessThan(2);
  });
});

describe('two phones in a swarm, 200 ms apart with 2% loss', () => {
  it.each([5, 6, 7])('agree on enemies, kills and health at a steady message rate (net seed %i)', async (seed) => {
    const hub = new LoopbackHub({ delay: 0.2, loss: 0.02, seed });
    let sent = 0;
    const connect = (code: string) => {
      const t = hub.connect(code);
      return { ...t, send: (m: Parameters<typeof t.send>[0]) => { sent++; t.send(m); } };
    };
    const host = peer(await hostRoom(connect, 'ABCDE', 1234));
    const guest = peer(await guestRoom(connect, 'ABCDE'));
    run(hub, [host, guest], 1.5);
    start(hub, host, guest);
    const rate = (seconds: number): number => {
      const from = sent;
      for (let i = 0; i < seconds; i++) { host.s.sim.driver.hull = 100; run(hub, [host, guest], 1); }
      return (sent - from) / seconds / 2;
    };
    const t = (): number => host.s.sim.tick / 60;
    rate(Math.ceil(63.5 - t()));
    const quiet = rate(3);
    rate(Math.ceil(76 - t()));
    expect(host.s.view.swarm).toBe(1);
    const before = host.s.sim.kills;
    const peak = rate(8);
    expect(host.s.sim.kills - before).toBeGreaterThan(15); // there really was a crowd
    expect(peak, `quiet ${quiet}, peak ${peak} a second each`).toBeLessThan(40);
    // Stop the guns in the thick of it and let the news arrive.
    guest.bot = false;
    run(hub, [host, guest], 1.5);
    const dead = (s: SimState): number[] => [...s.dead.keys()].filter((id) => id >= SWARM_BASE).sort();
    const a = host.s.sim, b = guest.s.sim;
    expect(hub.dropped).toBeGreaterThan(0);
    expect(dead(a).length).toBeGreaterThan(40);
    // Mites run over in the last moments may still be on their way.
    expect(dead(a).filter((id) => !b.dead.has(id)).length).toBeLessThanOrEqual(1);
    expect(dead(b).filter((id) => !a.dead.has(id))).toEqual([]);
    expect(Math.abs(a.kills - b.kills)).toBeLessThanOrEqual(1);
    expect(Math.abs(a.driver.hull - b.driver.hull)).toBeLessThanOrEqual(12);
    expect(b.schedule.swarm.minute(1)).toEqual(a.schedule.swarm.minute(1));
    host.s.pause();
    run(hub, [host, guest], 2);
    expect(dead(b)).toEqual(dead(a));
  }, 60_000);
});
