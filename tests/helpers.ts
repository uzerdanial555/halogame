import { INTRO_SECONDS, type LocalInput } from '../src/contract';
import { LoopbackHub } from '../src/net/loopback';
import { botDrive, botGun, emptyInput } from '../src/sim/bot';
import { DT } from '../src/sim/constants';
import { guestRoom, hostRoom } from '../src/session/index';
import type { GameSession } from '../src/session/session';

export interface Peer { s: GameSession; input: LocalInput; bot: boolean; frozen: boolean; }
export const peer = (s: GameSession): Peer => ({ s, input: emptyInput(), bot: true, frozen: false });

/** Run all peers and the network forward in 60 Hz frames. */
export function run(hub: LoopbackHub, peers: Peer[], seconds: number): void {
  for (let i = Math.round(seconds / DT); i > 0; i--) {
    hub.advance(DT);
    for (const p of peers) {
      if (p.frozen) continue;
      const i2 = p.input, role = p.s.status.myRole;
      if (p.bot) i2.steer = 0;
      i2.jump = i2.shield = i2.harpoon = i2.firing = false;
      if (p.bot && p.s.status.phase === 'playing') {
        if (role !== 'gunner') botDrive(p.s.sim, i2);
        if (role !== 'driver') botGun(p.s.sim, i2);
      }
      p.s.update(DT, i2);
      p.s.drainEvents();
    }
  }
}

export async function pair(opts = { delay: 0.2, loss: 0.02, seed: 5 }, worldSeed = 1234) {
  const hub = new LoopbackHub(opts);
  const host = peer(await hostRoom((c) => hub.connect(c), 'ABCDE', worldSeed));
  let link!: ReturnType<LoopbackHub['connect']>;
  const guest = peer(await guestRoom((c) => (link = hub.connect(c)), 'ABCDE'));
  run(hub, [host, guest], 1.5);
  return { hub, host, guest, link };
}

export function start(hub: LoopbackHub, a: Peer, b: Peer): void {
  a.s.setReady(true); b.s.setReady(true);
  run(hub, [a, b], INTRO_SECONDS + 1.5);
}
