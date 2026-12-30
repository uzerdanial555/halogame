import { describe, expect, it } from 'vitest';
import { LoopbackHub } from '../src/net/loopback';
import { createSolo, createRoom, guestRoom, joinRoom, onlineAvailable } from '../src/session/index';
import { scoreOf } from '../src/sim/sim';
import { pair, peer, run, start, type Peer } from './helpers';

const phases = (...p: Peer[]): string[] => p.map((x) => x.s.status.phase);
/** Stop both players acting and let messages in flight arrive. */
function settle(hub: LoopbackHub, a: Peer, b: Peer): void {
  a.bot = b.bot = false;
  a.s.sim.ghost = true; // no fresh hits while the last news is in flight (the host drives)
  run(hub, [a, b], 2);
}

describe('solo session', () => {
  it('counts down, plays itself past 60 s and reports events', () => {
    const s = createSolo(4);
    expect([s.status.mode, s.status.myRole, s.status.phase]).toEqual(['solo', 'both', 'countdown']);
    const hub = new LoopbackHub(), p = peer(s as never);
    run(hub, [p], 70);
    expect(s.status.phase).toBe('playing');
    expect(s.view.time).toBeGreaterThan(60);
    s.pause();
    const t = s.view.time;
    run(hub, [p], 1);
    expect(s.view.time).toBe(t);
    s.resume();
    expect(s.status.phase).toBe('countdown');
  }, 60_000);
  it('without Supabase settings online is off and rooms report a network error', async () => {
    expect(onlineAvailable()).toBe(false);
    for (const s of [await createRoom(), await joinRoom('abcde')]) {
      expect([s.status.phase, s.status.error]).toEqual(['closed', 'network']);
    }
  });
});

describe('two sessions over 200 ms delay and 2% loss', () => {
  it('pairs, takes roles and starts together', async () => {
    const { hub, host, guest } = await pair();
    expect([host.s.status.myRole, guest.s.status.myRole]).toEqual(['driver', 'gunner']);
    guest.s.setRole('driver');
    run(hub, [host, guest], 1);
    expect([host.s.status.myRole, guest.s.status.myRole]).toEqual(['gunner', 'driver']);
    start(hub, host, guest);
    expect(phases(host, guest)).toEqual(['playing', 'playing']);
    expect(host.s.sim.seed).toBe(guest.s.sim.seed);
    expect(host.s.status.pingMs).toBeGreaterThan(300);
  });

  it.each([[5, 1234], [6, 99], [7, 2024]])('converges on score, hull and kills (net seed %i)', async (net, world) => {
    const { hub, host, guest } = await pair({ delay: 0.2, loss: 0.02, seed: net }, world);
    start(hub, host, guest);
    run(hub, [host, guest], 45);
    expect(Math.abs(host.s.sim.tick - guest.s.sim.tick)).toBeLessThan(10);
    settle(hub, host, guest);
    expect(hub.dropped).toBeGreaterThan(0);
    const a = host.s.sim, b = guest.s.sim;
    expect(a.kills).toBeGreaterThan(3); // kills made by the gunner reached the driver
    expect([b.kills, b.driver.hull, b.bonus]).toEqual([a.kills, a.driver.hull, a.bonus]);
    expect(Math.abs(scoreOf(a) - scoreOf(b))).toBeLessThan(60);
  }, 60_000);

  it('game over agrees exactly, and rematch can swap roles', async () => {
    const { hub, host, guest } = await pair();
    start(hub, host, guest);
    host.bot = false; // an idle driver crashes sooner or later
    for (let i = 0; i < 200 && host.s.status.phase !== 'over'; i++) run(hub, [host, guest], 1);
    run(hub, [host, guest], 2);
    expect(phases(host, guest)).toEqual(['over', 'over']);
    expect([guest.s.view.score, guest.s.view.hull, guest.s.sim.kills]).toEqual([host.s.view.score, 0, host.s.sim.kills]);
    guest.s.rematch(true);
    run(hub, [host, guest], 4);
    expect(phases(host, guest)).toEqual(['playing', 'playing']);
    expect([host.s.status.myRole, guest.s.status.myRole]).toEqual(['gunner', 'driver']);
    expect([host.s.view.hull, guest.s.view.hull]).toEqual([100, 100]);
    expect(host.s.sim.seed).toBe(guest.s.sim.seed);
  }, 60_000);

  it('turns away a third player', async () => {
    const { hub, host, guest } = await pair();
    const third = peer(await guestRoom((c) => hub.connect(c), 'ABCDE'));
    run(hub, [host, guest, third], 2);
    expect([third.s.status.phase, third.s.status.error]).toEqual(['closed', 'room-full']);
    expect(host.s.status.partner?.connected).toBe(true);
  });

  it('pauses both and resumes with a countdown', async () => {
    const { hub, host, guest } = await pair();
    start(hub, host, guest);
    guest.s.pause();
    run(hub, [host, guest], 1);
    expect(phases(host, guest)).toEqual(['paused', 'paused']);
    const tick = host.s.sim.tick;
    run(hub, [host, guest], 20);
    expect([host.s.sim.tick, ...phases(host, guest)]).toEqual([tick, 'paused', 'paused']);
    host.s.resume();
    run(hub, [host, guest], 1);
    expect(phases(host, guest)).toEqual(['countdown', 'countdown']);
    run(hub, [host, guest], 3);
    expect(phases(host, guest)).toEqual(['playing', 'playing']);
  });

  it.each(['driver', 'gunner'] as const)('covers a lost %s with AI and lets them rejoin', async (lost) => {
    const { hub, host, guest, link } = await pair();
    if (lost === 'driver') { guest.s.setRole('driver'); run(hub, [host, guest], 1); }
    start(hub, host, guest);
    run(hub, [host, guest], 5);
    link.setCut(true);
    guest.frozen = true;
    run(hub, [host], 4);
    expect(host.s.status.phase).toBe('reconnecting');
    run(hub, [host], 12);
    expect(host.s.status.phase).toBe('playing');
    expect(host.s.status.partner).toMatchObject({ role: lost, aiCovering: true, connected: false });
    const before = { tick: host.s.sim.tick, x: host.s.sim.driver.x, events: 0 };
    run(hub, [host], 10);
    expect(host.s.sim.tick - before.tick).toBeGreaterThan(550);

    const back = peer(await guestRoom((c) => hub.connect(c), 'ABCDE'));
    run(hub, [host, back], 5);
    expect(back.s.status.myRole).toBe(lost);
    expect(host.s.status.partner).toMatchObject({ aiCovering: false, connected: true });
    expect(phases(host, back)).toEqual(['playing', 'playing']);
    run(hub, [host, back], 10);
    host.bot = back.bot = false;
    run(hub, [host, back], 2);
    expect([back.s.sim.kills, back.s.sim.driver.hull]).toEqual([host.s.sim.kills, host.s.sim.driver.hull]);
    expect(Math.abs(back.s.sim.tick - host.s.sim.tick)).toBeLessThan(10);
  }, 60_000);

  it('a partner who was only offline for a while is seated again', async () => {
    const { hub, host, guest, link } = await pair();
    start(hub, host, guest);
    link.setCut(true);
    run(hub, [host, guest], 20);
    expect([host.s.status.partner?.aiCovering, guest.s.status.partner?.aiCovering]).toEqual([true, true]);
    link.setCut(false);
    run(hub, [host, guest], 6);
    expect(phases(host, guest)).toEqual(['playing', 'playing']);
    expect([host.s.status.partner?.aiCovering, guest.s.status.partner?.aiCovering]).toEqual([false, false]);
    expect([host.s.status.myRole, guest.s.status.myRole]).toEqual(['driver', 'gunner']);
  }, 60_000);

  it('the survivor hosts after the creator leaves', async () => {
    const { hub, host, guest } = await pair();
    start(hub, host, guest);
    host.s.leave();
    run(hub, [guest], 2);
    expect(guest.s.status.partner).toMatchObject({ role: 'driver', aiCovering: true });
    const back = peer(await guestRoom((c) => hub.connect(c), 'ABCDE'));
    run(hub, [guest, back], 5);
    expect([back.s.status.myRole, ...phases(guest, back)]).toEqual(['driver', 'playing', 'playing']);
  }, 60_000);
});
