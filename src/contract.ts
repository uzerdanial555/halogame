/** Shared contract between CORE (sim/net/session) and VIEW (render/input/ui/audio). */
export type Lane = -1 | 0 | 1;
export type Role = 'driver' | 'gunner';
export type WorldId = 'salt' | 'fungal' | 'glass' | 'mills';

export const LANE_WIDTH = 4;
/** Coordinates: x right, y up, z = metres AHEAD of the skiff (skiff is at z=0). */

/** One frame of local intent. Edge-triggered fields are true for one call only. */
export interface LocalInput {
  laneDelta: -1 | 0 | 1;
  jump: boolean;
  shield: boolean;
  /** Aim angles in radians. yaw 0 = straight ahead, + = right; pitch 0 = horizon, + = up. */
  aimYaw: number;
  aimPitch: number;
  firing: boolean;
  harpoon: boolean;
}

export type ObstacleKind = 'low' | 'tall' | 'crate';
export type EnemyKind = 'scuttler' | 'roller' | 'hauler' | 'kite' | 'moth';
export type PickupKind = 'core' | 'magnet' | 'overdrive' | 'doubleJump' | 'shield' | 'repair';

export interface ObstacleView { id: number; kind: ObstacleKind; lane: Lane; x: number; z: number; }
export interface EnemyView {
  id: number; kind: EnemyKind; x: number; y: number; z: number;
  hp: number; maxHp: number;
  /** 0..1 wind-up before an attack or lane change; tellDir says which way it will move. */
  tell: number; tellDir: -1 | 0 | 1;
  /** seconds since last damaged (for hit flash), large if never */
  sinceHit: number;
}
export interface PickupView { id: number; kind: PickupKind; x: number; y: number; z: number; }
/** Incoming lane strike. progress 0..1 fills the decal; impact at 1, at the skiff (z=0). */
export interface StrikeView { id: number; lane: Lane; progress: number; fromX: number; fromY: number; fromZ: number; }
export interface HarpoonView { id: number; x: number; y: number; z: number; }

export interface GameView {
  time: number; distance: number; speed: number;
  world: WorldId; nextWorld: WorldId;
  /** 0 = fully in world; 0..1 while passing the gate to nextWorld */
  worldBlend: number; worldLoop: number;
  /** 0..1 overall difficulty, for music intensity */
  intensity: number; bossActive: boolean;
  skiff: { x: number; y: number; vy: number; lane: Lane; shield: number; shieldCooldown: number; mercy: number; };
  gun: { yaw: number; pitch: number; firing: boolean; heat: number; locked: boolean; lockedTarget: number | null; };
  hull: number; maxHull: number;
  cores: number; harpoons: number;
  power: { magnet: number; overdrive: number; doubleJump: number };
  score: number; combo: number; comboTimer: number;
  over: boolean;
  /** Pooled arrays: read during the frame, never keep references. */
  obstacles: ObstacleView[]; enemies: EnemyView[]; pickups: PickupView[];
  strikes: StrikeView[]; harpoonsInFlight: HarpoonView[];
}

export type GameEvent =
  | { type: 'laneChange'; dir: -1 | 1 } | { type: 'jump' } | { type: 'land' }
  | { type: 'shieldOn' } | { type: 'shieldOff' } | { type: 'smash'; x: number; y: number; z: number }
  | { type: 'shot'; tx: number; ty: number; tz: number; hit: boolean }
  | { type: 'overheat' } | { type: 'harpoonFire' } | { type: 'explosion'; x: number; y: number; z: number; big: boolean }
  | { type: 'kill'; kind: EnemyKind; x: number; y: number; z: number; points: number }
  | { type: 'hullHit'; hull: number } | { type: 'pickup'; kind: PickupKind } | { type: 'harpoonReady' }
  | { type: 'nearMiss' } | { type: 'strikeWarn'; lane: Lane } | { type: 'strikeImpact'; lane: Lane }
  | { type: 'bossSpawn' } | { type: 'worldChange'; world: WorldId } | { type: 'gameOver' };

export type SessionPhase =
  | 'lobby' | 'countdown' | 'playing' | 'paused' | 'reconnecting' | 'over' | 'closed';

export interface SessionStatus {
  phase: SessionPhase;
  mode: 'solo' | 'coop';
  code: string | null;
  myRole: Role | 'both';
  /** null when nobody is in the other seat */
  partner: { role: Role; ready: boolean; connected: boolean; aiCovering: boolean } | null;
  ready: boolean;
  countdown: number;
  pingMs: number | null;
  error: null | 'room-full' | 'room-not-found' | 'version-mismatch' | 'network';
}

export interface Session {
  readonly status: SessionStatus;
  readonly view: GameView;
  /** Call once per animation frame with real elapsed seconds; clamps and runs fixed steps. */
  update(dt: number, input: LocalInput): void;
  /** Events since the last call; returned array is reused. */
  drainEvents(): readonly GameEvent[];
  setRole(role: Role): void;
  setReady(ready: boolean): void;
  pause(): void; resume(): void; rematch(swapRoles?: boolean): void; leave(): void;
  onStatus(cb: (s: SessionStatus) => void): () => void;
}

/** Exported by src/session/index.ts (CORE). VIEW imports only these and this file. */
export interface SessionApi {
  onlineAvailable(): boolean;
  createSolo(seed?: number): Session;
  createRoom(): Promise<Session>;
  joinRoom(code: string): Promise<Session>;
}
