/** Shared contract between CORE (sim/net/session) and VIEW (render/input/ui/audio). */
export type Role = 'driver' | 'gunner';
export type WorldId = 'salt' | 'fungal' | 'sky' | 'glass' | 'mills';

/** Drivable road runs from x = -ROAD_HALF to +ROAD_HALF. Steering is continuous: there are no lanes. */
export const ROAD_HALF = 6;
export const TRUCK_HALF_WIDTH = 1.05;
export const INTRO_SECONDS = 8;
/** Coordinates: x right, y up, z = metres AHEAD of the skiff (skiff is at z=0). */

/** One frame of local intent. Edge-triggered fields are true for one call only. */
export interface LocalInput {
  /** -1 full left .. 1 full right, held every frame (analogue). */
  steer: number;
  jump: boolean;
  shield: boolean;
  /** Aim angles in radians. yaw 0 = straight ahead, + = right; pitch 0 = horizon, + = up. */
  aimYaw: number;
  aimPitch: number;
  firing: boolean;
  harpoon: boolean;
}

export type ObstacleKind = 'low' | 'tall' | 'crate' | 'chasm';
export type EnemyKind = 'scuttler' | 'roller' | 'hauler' | 'kite' | 'moth' | 'mite' | 'spitter' | 'lobber';
export type PickupKind = 'core' | 'magnet' | 'overdrive' | 'doubleJump' | 'shield' | 'repair';

export interface ObstacleView {
  /** x is the centre, width the full width in metres. */
  id: number; kind: ObstacleKind; x: number; width: number; z: number;
  /** Metres along the road; z is the near edge for a chasm. 0 for other kinds. */
  length: number;
  /** Chasm only: 0 = cracks showing, 1 = fully split. Always 1 well before it can be reached. */
  open: number;
  /** Chasm only: pieces that share a group are one break across several lanes. 0 for other kinds. */
  group: number;
  /** Spawned for the sky world: draw its airborne version. Fixed for the object's life. */
  air: boolean;
}
export interface EnemyView {
  id: number; kind: EnemyKind; x: number; y: number; z: number;
  hp: number; maxHp: number;
  /** 0..1 wind-up before an attack or lane change; tellDir says which way it will move. */
  tell: number; tellDir: -1 | 0 | 1;
  /** seconds since last damaged (for hit flash), large if never */
  sinceHit: number;
  /** Spawned for the sky world: a flying craft holding a lane at truck height. */
  air: boolean;
}
export interface PickupView { id: number; kind: PickupKind; x: number; y: number; z: number; }
/** Incoming lane strike. progress 0..1 fills the decal; impact at 1, at the skiff (z=0). */
export interface StrikeView { id: number; x: number; width: number; progress: number; fromX: number; fromY: number; fromZ: number; }
/** Enemy rocket: flies to a fixed targetX on the road, never homes. The gunner can shoot it down. */
export interface RocketView { id: number; x: number; y: number; z: number; targetX: number; radius: number; progress: number; sinceHit: number; }
/** Small enemy shot. It can be sidestepped, jumped or blocked; it chips health, never ends a full-health run alone. */
export interface BoltView { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; }
export interface HarpoonView { id: number; x: number; y: number; z: number; }

export interface GameView {
  time: number; distance: number; speed: number;
  world: WorldId; nextWorld: WorldId;
  /** 0 = fully in world; 0..1 while passing the gate to nextWorld */
  worldBlend: number; worldLoop: number;
  /** 0..1 overall difficulty, for music intensity */
  intensity: number; bossActive: boolean;
  /** 0 = wheels on the road, 1 = hanging under the helicopter. Changes only inside the 6 s gates into and out of 'sky'. */
  lift: number;
  skiff: { x: number; y: number; vy: number; vx: number; shield: number; shieldCooldown: number; mercy: number; };
  gun: { yaw: number; pitch: number; firing: boolean; /** 0..1 barrel glow, for looks only: the gun never overheats. */ heat: number; lockedTarget: number | null; };
  /** Health, 0..maxHull (100). */
  hull: number; maxHull: number;
  /** Seconds since the last damage, and whether health is refilling now. */
  sinceHurt: number; healing: boolean;
  /** 0 = lull, 1 = the peak of a swarm; rises and falls in waves. wave counts swarms from 1. */
  swarm: number; wave: number;
  cores: number; harpoons: number;
  power: { magnet: number; overdrive: number; doubleJump: number };
  score: number; combo: number; comboTimer: number;
  over: boolean;
  /** Pooled arrays: read during the frame, never keep references. */
  obstacles: ObstacleView[]; enemies: EnemyView[]; pickups: PickupView[];
  strikes: StrikeView[]; rockets: RocketView[]; bolts: BoltView[]; harpoonsInFlight: HarpoonView[];
}

export type GameEvent =
  | { type: 'swerve'; dir: -1 | 1 } | { type: 'jump' } | { type: 'land' }
  | { type: 'shieldOn' } | { type: 'shieldOff' } | { type: 'smash'; x: number; y: number; z: number }
  | { type: 'shot'; tx: number; ty: number; tz: number; hit: boolean }
  | { type: 'harpoonFire' } | { type: 'explosion'; x: number; y: number; z: number; big: boolean }
  | { type: 'kill'; kind: EnemyKind; x: number; y: number; z: number; points: number }
  | { type: 'hullHit'; hull: number; amount: number; fromX: number } | { type: 'boltFire'; x: number; y: number; z: number } | { type: 'healStart' } | { type: 'healFull' } | { type: 'waveStart'; wave: number } | { type: 'waveClear'; wave: number } | { type: 'pickup'; kind: PickupKind } | { type: 'harpoonReady' }
  | { type: 'rocketLaunch'; x: number } | { type: 'rocketDown'; x: number; y: number; z: number } | { type: 'rocketImpact'; x: number } | { type: 'nearMiss' } | { type: 'hookOn' } | { type: 'heliDown' } | { type: 'crashLand' } | { type: 'quakeWarn'; lanes: number } | { type: 'chasmClear' } | { type: 'lavaHit' } | { type: 'strikeWarn'; x: number } | { type: 'strikeImpact'; x: number }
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
  /** True while the opening airdrop plays: phase is 'countdown' and countdown runs INTRO_SECONDS -> 0. */
  intro: boolean;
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
