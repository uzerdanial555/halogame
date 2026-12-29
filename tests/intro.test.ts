import { describe, expect, it } from 'vitest';
import { INTRO_SECONDS } from '../src/contract';
import { LoopbackHub } from '../src/net/loopback';
import { createSolo, guestRoom } from '../src/session/index';
import type { GameSession } from '../src/session/session';
import { pair, peer, run, type Peer } from './helpers';

const status = (p: Peer): [string, boolean] => [p.s.status.phase, p.s.status.intro];
const solo = (): { hub: LoopbackHub; p: Peer } => ({ hub: new LoopbackHub(), p: peer(createSolo(4) as GameSession) });

/** A co-op game a moment into its airdrop. */
async function dropping() {
  const room = await pair();
  room.host.s.setReady(true);
  room.guest.s.setReady(true);
  run(room.hub, [room.host, room.guest], 1.5);
  return room;
}

describe('solo airdrop', () => {
  it('runs 8 s with nothing simulated, then starts at time 0', () => {
    const { hub, p } = solo();
    expect([...status(p), p.s.status.countdown]).toEqual(['countdown', true, INTRO_SECONDS]);
    for (let i = 0; i < 7.9 * 60; i++) p.s.update(1 / 60, { ...p.input, jump: true, steer: 1, shield: true });
    expect([...status(p), p.s.sim.tick]).toEqual(['countdown', true, 0]);
    run(hub, [p], 0.12);
    expect(status(p)).toEqual(['playing', false]);
    expect(p.s.sim.tick).toBeLessThan(3);
    expect(p.s.status.countdown).toBe(0);
    expect([p.s.view.skiff.x, p.s.view.skiff.y, p.s.view.skiff.shield]).toEqual([0, 0, 0]);
  });
  it('counts down smoothly, announcing whole seconds', () => {
    const { p } = solo();
    let calls = 0, last = INTRO_SECONDS, steps = 0;
    p.s.onStatus(() => calls++);
    for (let i = 0; i < 120; i++) {
      p.s.update(1 / 60, p.input);
      if (p.s.status.countdown < last && last - p.s.status.countdown < 0.02) steps++;
      last = p.s.status.countdown;
    }
    expect([steps, calls]).toEqual([120, 2]);
  });
  it('skips to the last second', () => {
    const { hub, p } = solo();
    run(hub, [p], 1);
    p.s.skipIntro();
    p.s.skipIntro();
    expect([...status(p), p.s.status.countdown]).toEqual(['countdown', true, 1]);
    run(hub, [p], 0.9);
    expect(p.s.status.phase).toBe('countdown');
    run(hub, [p], 0.2);
    expect(status(p)).toEqual(['playing', false]);
  });
  it('pausing ends the airdrop; resume and rematch use 3 s', () => {
    const { hub, p } = solo();
    run(hub, [p], 2);
    p.s.pause();
    expect(status(p)).toEqual(['paused', false]);
    p.s.resume();
    expect([...status(p), p.s.status.countdown, p.s.sim.tick]).toEqual(['countdown', false, 3, 0]);
    p.s.skipIntro();
    expect(p.s.status.countdown).toBe(3);
    run(hub, [p], 4);
    p.bot = false;
    for (let i = 0; i < 200 && p.s.status.phase !== 'over'; i++) run(hub, [p], 1);
    p.s.rematch();
    expect([...status(p), p.s.status.countdown]).toEqual(['countdown', false, 3]);
  });
  it('leaving closes it', () => {
    const { p } = solo();
    p.s.leave();
    expect(status(p)).toEqual(['closed', false]);
  });
});

describe('co-op airdrop', () => {
  /** Seconds each phone takes to start playing. */
  function landing(hub: LoopbackHub, peers: Peer[]): number[] {
    const at = peers.map(() => -1);
    for (let k = 1; k <= 10 * 60; k++) {
      run(hub, peers, 1 / 60);
      peers.forEach((p, i) => { if (at[i] < 0 && p.s.status.phase === 'playing') at[i] = k / 60; });
    }
    return at;
  }

  it('starts both together', async () => {
    const { hub, host, guest } = await dropping();
    expect([status(host), status(guest)]).toEqual([['countdown', true], ['countdown', true]]);
    const [a, b] = landing(hub, [host, guest]);
    expect(Math.abs(a - b)).toBeLessThan(0.1);
  });

  it.each(['host', 'guest'])('needs both to skip (%s asks first)', async (first) => {
    const { hub, host, guest } = await dropping();
    const [one, two] = first === 'host' ? [host, guest] : [guest, host];
    one.s.skipIntro();
    one.s.skipIntro();
    run(hub, [host, guest], 1);
    expect(host.s.status.countdown).toBeGreaterThan(3);
    expect(guest.s.status.countdown).toBeGreaterThan(3);
    two.s.skipIntro();
    const [a, b] = landing(hub, [host, guest]);
    expect(Math.max(a, b)).toBeLessThan(2.5);
    expect(Math.abs(a - b)).toBeLessThan(0.1);
  });

  it('a skip survives packet loss', async () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { hub, host, guest } = await pair({ delay: 0.2, loss: 0.3, seed });
      run(hub, [host, guest], 3);
      host.s.setReady(true); guest.s.setReady(true);
      for (let i = 0; i < 100 && guest.s.status.phase === 'lobby'; i++) run(hub, [host, guest], 0.1);
      run(hub, [host, guest], 1);
      host.s.skipIntro(); guest.s.skipIntro();
      run(hub, [host, guest], 7);
      expect([host.s.status.phase, guest.s.status.phase]).toEqual(['playing', 'playing']);
      expect(Math.abs(host.s.sim.tick - guest.s.sim.tick)).toBeLessThan(20);
    }
  });

  it('pause on either phone ends it for both', async () => {
    const { hub, host, guest } = await dropping();
    guest.s.pause();
    run(hub, [host, guest], 1);
    expect([status(host), status(guest)]).toEqual([['paused', false], ['paused', false]]);
    host.s.resume();
    run(hub, [host, guest], 1);
    expect([status(host), status(guest)]).toEqual([['countdown', false], ['countdown', false]]);
    run(hub, [host, guest], 3);
    expect([status(host), status(guest)]).toEqual([['playing', false], ['playing', false]]);
  });

  it('a silent partner ends it, then AI covers', async () => {
    const { hub, host, guest, link } = await dropping();
    link.setCut(true);
    guest.frozen = true;
    run(hub, [host], 4);
    expect([...status(host), host.s.sim.tick]).toEqual(['reconnecting', false, 0]);
    run(hub, [host], 15);
    expect(status(host)).toEqual(['playing', false]);
    expect(host.s.status.partner?.aiCovering).toBe(true);
  });

  it('a short silence comes back with a 3 s countdown', async () => {
    const { hub, host, guest, link } = await dropping();
    link.setCut(true);
    run(hub, [host, guest], 5);
    link.setCut(false);
    run(hub, [host, guest], 1.5);
    expect([status(host), status(guest)]).toEqual([['countdown', false], ['countdown', false]]);
    run(hub, [host, guest], 3);
    expect([status(host), status(guest)]).toEqual([['playing', false], ['playing', false]]);
  });

  it('a goodbye lets the survivor finish the drop, honouring a pending skip', async () => {
    for (const skipped of [false, true]) {
      const { hub, host, guest } = await dropping();
      if (skipped) host.s.skipIntro();
      guest.s.leave();
      expect(status(guest)).toEqual(['closed', false]);
      run(hub, [host], 0.5);
      expect(status(host)).toEqual(['countdown', true]);
      expect(host.s.status.partner?.aiCovering).toBe(true);
      run(hub, [host], 1);
      expect(host.s.status.phase).toBe(skipped ? 'playing' : 'countdown');
      if (!skipped) { host.s.skipIntro(); run(hub, [host], 1.1); expect(host.s.status.phase).toBe('playing'); }
    }
  });

  it('a newcomer mid-drop gets the short countdown', async () => {
    const { hub, host, guest } = await dropping();
    guest.s.leave();
    run(hub, [host], 0.5);
    const back = peer(await guestRoom((c) => hub.connect(c), 'ABCDE'));
    run(hub, [host, back], 1.5);
    expect([status(host), status(back)]).toEqual([['countdown', false], ['countdown', false]]);
    run(hub, [host, back], 3);
    expect([host.s.status.phase, back.s.status.phase]).toEqual(['playing', 'playing']);
  });
});
