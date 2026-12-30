import { describe, expect, it } from 'vitest';
import { TRUCK_HALF_WIDTH } from '../src/contract';
import { PROTOCOL } from '../src/net/protocol';
import { botDrive, emptyInput } from '../src/sim/bot';
import { distAt, speedAt } from '../src/sim/ramp';
import { createSim, step, type SimState } from '../src/sim/sim';
import { Schedule, type Row } from '../src/sim/spawner';
import { createView, updateView } from '../src/sim/view';
import { inBreather, isSky } from '../src/sim/worlds';
import { pair, run, start } from './helpers';

const all = Array.from({ length: 300 }, (_, i) => {
  const s = new Schedule(i + 1, i % 2 === 0);
  s.extend(700);
  return s;
});
const chasms = all.flatMap((s) => s.rows.filter((r) => r.span));

/** An empty road with one chasm `lead` seconds ahead of a sim started at `from`. */
function road(from: number, lead: number, pieces = [[-6, 6]]): { s: SimState; row: Row } {
  const s = createSim(1, { startTime: from, noSwarm: true });
  s.schedule.rows.length = 0;
  s.rowHead = 0;
  s.schedule.extend = () => {};
  const t = from + lead;
  const row: Row = {
    index: 8, t, d: distAt(t), safe: 0, strikes: [], rockets: [], pickup: null, span: speedAt(t) * 0.32, air: false,
    cells: pieces.map(([a, b], i) => ({ id: 64 + i, kind: 'chasm' as const, x: (a + b) / 2, width: b - a, fromX: (a + b) / 2 })),
  };
  s.schedule.rows.push(row);
  return { s, row };
}

/** Play 4 s, pressing jump on the given ticks. */
function drive(s: SimState, presses: number[] = [], shieldAt = -1): string[] {
  const input = emptyInput(), events: string[] = [];
  for (let k = 0; k < 240; k++) {
    input.jump = presses.includes(k);
    input.shield = k === shieldAt;
    step(s, input, null);
    events.push(...s.events.map((e) => e.type));
    s.events.length = 0; s.out.length = 0;
  }
  return events;
}

describe('chasm schedule', () => {
  it('starts at 45 s, stays out of gates and keeps two rows between breaks', () => {
    expect(chasms.length).toBeGreaterThan(300 * 40);
    for (const s of all) {
      let last = -10;
      s.rows.forEach((r, i) => {
        if (!r.span) return;
        expect(r.t).toBeGreaterThanOrEqual(45);
        expect(inBreather(r.t) || inBreather(r.t + 0.75)).toBe(false);
        expect(i - last).toBeGreaterThan(2);
        last = i;
      });
    }
  });
  it('comes about every 14 s early and every 8 s late', () => {
    // Road time only: there are no chasms in the sky.
    const per = (a: number, b: number): number => {
      let road = 0;
      for (let t = a; t < b; t++) if (!isSky(t)) road++;
      return road * all.length / chasms.filter((r) => r.t >= a && r.t < b).length;
    };
    expect(per(45, 105)).toBeGreaterThan(11);
    expect(per(45, 105)).toBeLessThan(17);
    expect(per(400, 700)).toBeGreaterThan(7);
    expect(per(400, 700)).toBeLessThan(10);
  });
  it('breaks one side, the middle, both sides or the whole road, holds nothing else, and is 0.32 s long', () => {
    const shapes = new Set<string>();
    let bad = 0;
    for (const r of chasms) {
      const edges = r.cells.map((c) => [c.x - c.width / 2, c.x + c.width / 2]);
      const touching = edges.filter(([a, b]) => a < -5.99 || b > 5.99).length;
      shapes.add(`${r.cells.length}:${touching}:${r.cells[0].width > 11.9}`);
      if (edges.some(([a, b]) => a < -6.001 || b > 6.001)) bad++;
      if (!r.cells.every((c) => c.kind === 'chasm') || r.pickup) bad++;
      if (Math.abs(r.span - speedAt(r.t) * 0.32) > 1e-9) bad++;
      // Shots never cover the route through.
      if (r.strikes.some((x) => Math.abs(x.x - r.safe) < x.width / 2 + TRUCK_HALF_WIDTH)) bad++;
    }
    expect(bad).toBe(0);
    expect([...shapes].sort()).toEqual(['1:0:false', '1:1:false', '1:1:true', '2:2:false']);
  });
  it('has no enemy, pickup or obstacle in it, with 1.7 s of road either side', () => {
    let bad = 0;
    for (const s of all) {
      s.rows.forEach((c, i) => {
        if (!c.span) return;
        for (const r of [s.rows[i - 2], s.rows[i - 1], s.rows[i + 1], s.rows[i + 2]]) {
          if (!r) continue;
          if (Math.abs(r.t - c.t) <= 1.7) bad++;
          if (r.pickup && r.pickup.d > c.d - 4 && r.pickup.d < c.d + c.span + 4) bad++;
        }
      });
    }
    expect(bad).toBe(0);
  });
});

describe('warning and opening', () => {
  it('warns at least 1.8 s ahead and is fully open at least 1 s ahead', () => {
    let checked = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = createSim(seed, { ghost: true }), view = createView();
      const warned: number[] = [], opened = new Map<number, number>(), cracks = new Set<number>();
      let plain = 0;
      for (let k = 0; k < 300 * 60; k++) {
        step(s, null, null);
        for (const e of s.events) if (e.type === 'quakeWarn') warned.push(s.tick / 60);
        s.events.length = 0;
        updateView(s, view);
        for (const o of view.obstacles) {
          if (o.kind !== 'chasm') { if (o.length || o.open || o.group) plain++; continue; }
          if (o.open === 0) cracks.add(o.group);
          if (o.open === 1 && !opened.has(o.group)) opened.set(o.group, s.tick / 60);
        }
      }
      expect(plain).toBe(0);
      s.schedule.rows.filter((r) => r.span && r.t < 299).forEach((r, i) => {
        expect(r.t - warned[i]).toBeGreaterThanOrEqual(1.8);
        expect(r.t - warned[i]).toBeLessThan(2.5);
        expect(r.t - opened.get(r.index * 8 + 3)!).toBeGreaterThanOrEqual(1);
        expect(cracks.has(r.index * 8 + 3)).toBe(true);
        checked++;
      });
    }
    expect(checked).toBeGreaterThan(300);
  }, 120_000);
});

describe('jumping it', () => {
  it.each([[0, 18], [600, 40]])('has a wide jump window at %i s (%i m/s)', (from, speed) => {
    const lead = 2;
    expect(speedAt(from + lead)).toBe(speed);
    const ok: number[] = [];
    for (let press = 40; press < 180; press++) {
      const events = drive(road(from, lead).s, [press]);
      if (!events.includes('lavaHit')) { ok.push(press); expect(events).toContain('chasmClear'); }
    }
    expect(ok.length).toBe(ok[ok.length - 1] - ok[0] + 1);
    const mid = ok[ok.length >> 1];
    expect(ok).toContain(mid - 6);
    expect(ok).toContain(mid + 6);
    // Press k is tick k+1: the air covers the break with 0.1 s to spare at both ends.
    const takeOff = (mid + 1) / 60;
    expect(lead - takeOff).toBeGreaterThan(0.1);
    expect(takeOff + 0.75 - (lead + 0.32)).toBeGreaterThan(0.1);
  });
  it('costs 40 health per break, even across two pieces, and the shield is no help', () => {
    for (const from of [0, 600]) {
      const { s } = road(from, 2, [[-6, -0.5], [0.5, 6]]);
      const events = drive(s, [], 100);
      expect(events).toContain('shieldOn');
      expect(events.filter((e) => e === 'lavaHit')).toHaveLength(1);
      expect(events).not.toContain('chasmClear');
      expect(s.driver.hull).toBe(60);
      expect(s.driver.y).toBe(0);
    }
  });
  it('mercy covers a fall, and unbroken road is safe', () => {
    const a = road(0, 2);
    a.s.driver.mercy = 5;
    expect(drive(a.s)).toContain('lavaHit');
    expect(a.s.driver.hull).toBe(100);
    const b = road(0, 2, [[-6, -2]]);
    expect(drive(b.s)).not.toContain('lavaHit');
    expect(b.s.driver.hull).toBe(100);
  });
  it('the blast carries the truck past the far side', () => {
    const { s, row } = road(600, 2);
    const input = emptyInput();
    while (!s.events.some((e) => e.type === 'lavaHit')) step(s, input, null);
    expect(s.driver.jumpT).toBe(0);
    while (s.driver.jumpT >= 0) step(s, input, null);
    expect(distAt(s.tick / 60)).toBeGreaterThan(row.d + row.span);
  });
  it('double jumps and buffered jumps still come down before the next row', () => {
    for (const power of [0, 10]) {
      for (const second of [1, 15, 30, 40, 44]) {
        const { s } = road(600, 2);
        s.driver.doubleJump = power;
        const press = 118; // the latest sensible take-off
        const input = emptyInput();
        let landed = 0;
        for (let k = 0; k < 240; k++) {
          input.jump = k === press || k === press + second;
          step(s, input, null);
          if (s.driver.jumpT >= 0) landed = 0; else if (!landed && k > press) landed = s.tick;
        }
        expect(s.driver.hull).toBe(100);
        // The next row is at least 1.75 s after the near edge; leave time to jump again.
        expect(landed / 60).toBeLessThan(602 + 1.75 - 0.15);
      }
    }
  });
});

describe('autopilot', () => {
  it('jumps every chasm, at every speed', () => {
    let cleared = 0, fell = 0;
    for (let seed = 1; seed <= 60; seed++) {
      for (const from of [50, 300, 580]) {
        const s = createSim(seed, { solo: seed % 2 === 0, startTime: from }), input = emptyInput();
        for (let k = 0; k < 30 * 60; k++) {
          botDrive(s, input);
          step(s, input, null);
          for (const e of s.events) {
            if (e.type === 'lavaHit') fell++;
            if (e.type === 'chasmClear') cleared++;
          }
          s.events.length = 0; s.out.length = 0;
          s.driver.hull = 100;
        }
      }
    }
    expect(fell).toBe(0);
    expect(cleared).toBeGreaterThan(150);
  }, 60_000);
});

describe('co-op', () => {
  it('is a new protocol', () => expect(PROTOCOL).toBe(4));
  it('both peers see the same breaks and hear the same clears and falls', async () => {
    const { hub, host, guest } = await pair();
    start(hub, host, guest);
    const heard = [[] as string[], [] as string[]];
    [host, guest].forEach((p, i) => {
      const drain = p.s.drainEvents.bind(p.s);
      p.s.drainEvents = () => {
        const events = drain();
        for (const e of events) if (e.type === 'lavaHit' || e.type === 'chasmClear') heard[i].push(e.type);
        return events;
      };
    });
    for (let i = 0; i < 75; i++) { host.s.sim.driver.hull = 100; run(hub, [host, guest], 1); }
    expect(heard[0]).toContain('chasmClear');
    host.bot = false; // stop steering so the driver eventually falls in
    for (let i = 0; i < 90 && !heard[0].includes('lavaHit'); i++) { host.s.sim.driver.hull = 100; run(hub, [host, guest], 1); }
    guest.bot = false;
    run(hub, [host, guest], 1);
    const breaks = (s: SimState): unknown[] => s.schedule.rows.filter((r) => r.span && r.t < 70).map((r) => [r.t, r.span, r.cells]);
    expect(breaks(guest.s.sim)).toEqual(breaks(host.s.sim));
    expect(breaks(host.s.sim).length).toBeGreaterThan(0);
    expect(heard[0]).toContain('lavaHit');
    expect(heard[1]).toEqual(heard[0]);
  }, 60_000);
});
