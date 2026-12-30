import type { Role } from '../contract';
import type { SimMsg } from '../sim/sim';
import type { Snapshot } from '../sim/snapshot';

export const PROTOCOL = 4;

export type Body =
  | { t: 'hello'; v: number }
  | { t: 'welcome'; role: Role; ready: boolean; partnerReady: boolean; game: number; seed: number; phase: 'lobby' | 'playing' | 'paused' | 'over'; snap: Snapshot | null }
  | { t: 'reject'; reason: 'room-full' | 'version-mismatch' }
  | { t: 'ready'; ready: boolean }
  | { t: 'role'; role: Role }
  | { t: 'start'; game: number; seed: number; hostRole: Role }
  /** Guest asks to skip the airdrop; host answers once both have asked. */
  | { t: 'skip' } | { t: 'cut'; left: number }
  | { t: 'pause' } | { t: 'resume' } | { t: 'bye' }
  | { t: 'rematch'; game: number; seed: number; role: Role }
  | { t: 'ev'; evs: SimMsg[] }
  | { t: 'over'; score: number; bonus: number; kills: number; tick: number }
  // Unreliable streams
  | { t: 'drive'; tick: number; d: number[]; bonus: number; combo: number; comboT: number; kills: number }
  | { t: 'aim'; yaw: number; pitch: number; firing: boolean; heat: number; cores: number; harpoons: number; dmg: number[] }
  | { t: 'state'; tick: number; playing: boolean }
  | { t: 'ping'; at: number } | { t: 'pong'; at: number }
  | { t: 'ack'; n: number };

/** `seq` marks a message that is resent until acknowledged. `g` is the game number. */
export type Msg = Body & { from: string; to?: string; seq?: number; g: number };
