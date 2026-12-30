import { describe, expect, it } from 'vitest';
import { botDrive, botGun, emptyInput } from '../src/sim/bot';
import { createSim, step } from '../src/sim/sim';
import { kiteAt, KITE_SLOTS, Schedule } from '../src/sim/spawner';
import { createView, updateView } from '../src/sim/view';
import { bossStart, inBreather, isSky, liftAt, WORLDS } from '../src/sim/worlds';
import { guestRoom } from '../src/session/index';
import { pair, peer, run, start } from './helpers';
import { firstUnfair, observe } from './solver';

const ground = ['scuttler', 'roller', 'hauler'];
const schedules = Array.from({ length: 200 }, (_, i) => {
  const s = new Schedule(i + 1, i % 2 === 0);
  s.extend(800);
  return s;
});

describe('the sky world', () => {
  it('comes third and the five worlds loop', () => {
    expect(WORLDS).toEqual(['salt', 'fungal', 'sky', 'glass', 'mills']);
    const s = createSim(1, { ghost: true }), view = createView(), seen: string[] = [];
    while (s.tick < 370 * 60) {
      step(s, null, null);
      if (s.tick % (60 * 60) === 30 * 60) { updateView(s, view); seen.push(`${view.world}:${view.worldLoop}:${view.lift}`); }
      s.events.length = 0;
    }
    expect(seen).toEqual(['salt:0:0', 'fungal:0:0', 'sky:0:1', 'glass:0:0', 'mills:0:0', 'salt:1:0']);
  });

  it('spawns no chasm, hauler or ground craft in the sky, and flying ones only there', () => {
    let air = 0, bad = 0;
    for (const s of schedules) {
      for (const r of s.rows) {
        if (r.air !== isSky(r.t)) bad++;
        if (!r.air) continue;
        air += r.cells.length;
        if (r.span || r.cells.some((c) => c.kind === 'chasm' || c.kind === 'hauler')) bad++;
      }
    }
    expect(bad).toBe(0);
    expect(air).toBeGreaterThan(200 * 40);
  });

  it('has half as many gunships again', () => {
    const most = (from: number, to: number): number => {
      let best = 0;
      for (let t = from; t < to; t += 0.5) {
        let n = 0;
        for (let slot = 0; slot < KITE_SLOTS; slot++) if (kiteAt(1, false, slot, t)) n++;
        best = Math.max(best, n);
      }
      return best;
    };
    expect([most(95, 115), most(140, 178)]).toEqual([2, 3]);
    expect([most(380, 415), most(440, 478)]).toEqual([4, 6]);
    expect(most(495, 530)).toBe(4);
  });

  it('keeps the road clear while the truck is in between, and 1.5 s after landing', () => {
    let changing = 0;
    for (let t = 0; t < 900; t += 1 / 60) {
      const l = liftAt(t);
      if (l > 0 && l < 1) { changing++; expect(inBreather(t)).toBe(true); }
    }
    expect(changing).toBeGreaterThan(900);
    for (const s of schedules) {
      let bad = 0;
      for (const r of s.rows) {
        // 0.2 s covers the length of the hit boxes and of a chasm.
        for (let t = r.t - 0.2; t <= r.t + (r.span ? 0.4 : 0.2); t += 1 / 60) if (liftAt(t) > 0 && liftAt(t) < 1) bad++;
        for (const c of [182.5, 482.5, 782.5]) if (r.t > c - 3.5 && r.t < c + 1.5 + 0.1) bad++;
      }
      expect(bad).toBe(0);
    }
  });

  it('scripts hook, shoot-down and crash landing without costing hull', () => {
    const s = createSim(2, { startTime: 100 }), view = createView(), input = emptyInput();
    const at: Record<string, number> = {};
    let hullAtExit = 0, hullAfter = 0, hitsAtExit = 0, lastLift = 0, outside = 0;
    while (s.tick < 190 * 60) {
      botDrive(s, input); botGun(s, input); step(s, input, input);
      for (const e of s.events) {
        if (e.type === 'hookOn' || e.type === 'heliDown' || e.type === 'crashLand') at[e.type] = s.tick / 60;
        if (e.type === 'heliDown') hullAtExit = s.driver.hull;
        if (e.type === 'hullHit' && s.tick > 177 * 60 && s.tick <= 184 * 60) hitsAtExit++;
      }
      s.events.length = 0; s.out.length = 0;
      updateView(s, view);
      if (view.lift !== lastLift && view.worldBlend === 0) outside++;
      lastLift = view.lift;
      if (s.tick === 184 * 60) hullAfter = s.driver.hull;
      if (s.tick < 176 * 60) s.driver.hull = 100;
    }
    expect(at).toEqual({ hookOn: 117, heliDown: 177, crashLand: 182.5 });
    expect(hullAtExit).toBeGreaterThan(0);
    expect(hullAfter).toBeGreaterThanOrEqual(hullAtExit); // health may refill, never drop
    expect(hitsAtExit).toBe(0);
    expect(outside).toBe(0);
  });

  it('leaves no enemy from the previous world behind', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = createSim(seed, { startTime: 110, ghost: true }), view = createView();
      let wrong = 0, flying = 0, landed = 0;
      while (s.tick < 200 * 60) {
        step(s, null, null); s.events.length = 0;
        updateView(s, view);
        const t = s.tick / 60;
        for (const o of [...view.enemies, ...view.obstacles]) {
          if (o.kind === 'kite' || o.kind === 'moth') continue;
          if (t > 123 && t < 177) { if (o.air) flying++; else if (o.z > -6 && o.z < 0) wrong++; }
          if (view.lift === 1 && t > 123 && ground.includes(o.kind) && !o.air && o.z < (177 - t) * view.speed) wrong++;
          if (t > 183) { if (o.air) wrong++; else landed++; }
        }
      }
      expect(wrong).toBe(0);
      expect(flying).toBeGreaterThan(0);
      expect(landed).toBeGreaterThan(0);
    }
  });

  it('never lets the boss straddle a sky gate', () => {
    expect([0, 1, 2, 3].map(bossStart)).toEqual([240, 425, 600, 785]);
    for (let k = 0; k < 40; k++) {
      const a = bossStart(k);
      expect(a - (240 + 180 * k)).toBeLessThan(15);
      for (let t = a - 0.5; t < a + 47; t += 0.1) expect(liftAt(t) === 0 || liftAt(t) === 1).toBe(true);
    }
  });

  it.each([110, 130, 165, 410, 430, 465])('is fair from %i s over 250 seeds', (from) => {
    let hazards = 0;
    for (let seed = 1; seed <= 250; seed++) {
      const w = observe(seed * 11 + from, from, 30 * 60, seed % 3 === 0);
      hazards += w.seen.obstacles + w.seen.enemies + w.seen.strikes;
      expect(firstUnfair(w), `seed ${seed * 11 + from}`).toBe(-1);
    }
    expect(hazards).toBeGreaterThan(250 * 15);
  }, 600_000);
});

describe('co-op in the sky', () => {
  it('both phones have the same lift, and a partner can drop and rejoin mid-air', async () => {
    const { hub, host, guest, link } = await pair();
    start(hub, host, guest);
    const alive = (seconds: number, peers: (typeof host)[]): void => {
      for (let i = 0; i < seconds; i++) { host.s.sim.driver.hull = 100; run(hub, peers, 1); }
    };
    alive(119, [host, guest]);
    let compared = 0;
    for (let i = 0; i < 240; i++) {
      run(hub, [host, guest], 1 / 60);
      if (host.s.sim.tick === guest.s.sim.tick) { expect(guest.s.view.lift).toBe(host.s.view.lift); compared++; }
      else expect(Math.abs(guest.s.view.lift - host.s.view.lift)).toBeLessThan(0.1);
    }
    expect(compared + Math.abs(host.s.view.lift)).toBeGreaterThan(0);
    alive(8, [host, guest]);
    expect([host.s.view.lift, guest.s.view.lift, host.s.view.world]).toEqual([1, 1, 'sky']);

    link.setCut(true);
    alive(17, [host]);
    expect(host.s.status.partner?.aiCovering).toBe(true);
    const back = peer(await guestRoom((c) => hub.connect(c), 'ABCDE'));
    alive(8, [host, back]);
    expect([back.s.status.phase, back.s.view.world, back.s.view.lift]).toEqual(['playing', 'sky', 1]);
    expect(Math.abs(back.s.sim.tick - host.s.sim.tick)).toBeLessThan(10);
    host.bot = back.bot = false;
    run(hub, [host, back], 0.5);
    const rows = (p: typeof host): unknown => p.s.sim.schedule.rows.slice(p.s.sim.rowHead, p.s.sim.rowHead + 3);
    expect(rows(back)).toEqual(rows(host));
  }, 60_000);
});
