/** In-memory transport with latency and loss, driven by `advance` so tests are deterministic. */
import { rand } from '../sim/rng';
import type { Msg } from './protocol';
import type { Transport } from './transport';

interface Peer { code: string; cb: ((m: Msg) => void) | null; open: boolean; cut: boolean; }

export class LoopbackHub {
  private peers: Peer[] = [];
  private queue: { at: number; to: Peer; data: string }[] = [];
  private now = 0;
  private sent = 0;
  dropped = 0;

  constructor(private opts: { delay?: number; loss?: number; seed?: number } = {}) {}

  connect(code: string): Transport & { setCut(cut: boolean): void } {
    const peer: Peer = { code, cb: null, open: true, cut: false };
    this.peers.push(peer);
    return {
      send: (m) => {
        if (!peer.open || peer.cut) return;
        const data = JSON.stringify(m);
        for (const to of this.peers) {
          if (to === peer || !to.open || to.code !== code) continue;
          if (rand(this.opts.seed ?? 1, this.sent++) < (this.opts.loss ?? 0)) { this.dropped++; continue; }
          this.queue.push({ at: this.now + (this.opts.delay ?? 0), to, data });
        }
      },
      onMessage: (cb) => { peer.cb = cb; },
      close: () => { peer.open = false; },
      /** Simulate a dead connection without a goodbye. */
      setCut: (cut) => { peer.cut = cut; },
    };
  }

  advance(dt: number): void {
    this.now += dt;
    // Constant delay keeps the queue ordered.
    while (this.queue.length && this.queue[0].at <= this.now + 1e-9) {
      const { to, data } = this.queue.shift()!;
      if (to.open && !to.cut) to.cb?.(JSON.parse(data) as Msg);
    }
  }
}
