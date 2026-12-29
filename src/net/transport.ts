import type { Msg } from './protocol';

/** A broadcast room: every send reaches all other members, unreliably. */
export interface Transport {
  send(msg: Msg): void;
  onMessage(cb: (m: Msg) => void): void;
  close(): void;
}
