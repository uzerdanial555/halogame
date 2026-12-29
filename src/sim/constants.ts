import { ROAD_HALF, TRUCK_HALF_WIDTH } from '../contract';

export const HZ = 60;
export const DT = 1 / HZ;
export const STEER_SPEED = 13;
export const STEER_ACCEL = STEER_SPEED / 0.18;
export const AIR_SPEED = 8;
export const AIR_ACCEL = 30;
/** Furthest the truck's centre can go. */
export const X_MAX = ROAD_HALF - TRUCK_HALF_WIDTH;
export const JUMP_TICKS = 45;
export const JUMP_HEIGHT = 2.4;
export const JUMP_BUFFER = 8;
export const SHIELD_TIME = 2.5;
export const SHIELD_COOLDOWN = 8;
export const MERCY = 1;
export const MAX_HULL = 3;
export const MAX_HARPOONS = 3;
export const CORES_PER_HARPOON = 5;
export const NEAR_PER_CORE = 3;
/** Clearance between the truck's side and a hazard that still counts as a close shave. */
export const NEAR_GAP = 0.7;
export const COMBO_TIME = 4;
export const MAX_COMBO = 5;
export const FIRE_TICKS = 6;
export const OVERDRIVE_TICKS = 4;
export const GUN_Y = 3;
export const GUN_Z = -2;
export const HARPOON_SPEED = 70;
export const BLAST_RADIUS = 7;
export const HARPOON_DAMAGE = 20;
export const ROCKET_FROM = 60;
export const ROCKET_FLIGHT = 2.2;
export const ROCKET_RADIUS = 1.6;
export const ROCKET_HITS = 2;
/** A rocket this close to landing can no longer be shot, so a late message cannot matter. */
export const ROCKET_COMMIT = 0.3;
export const VIEW_Z = 160;
export const CHASM_FROM = 45;
/** Chasm length is the speed at its near edge times this. */
export const CHASM_SECONDS = 0.32;
export const CHASM_WARN = 2.2;
export const CHASM_OPEN_AT = 1.8;
export const CHASM_OPEN_TIME = 0.6;
/** Extra road before and after a chasm: enough to land even from a double or re-buffered jump. */
export const CHASM_ROOM = 0.75;
export const SOLO_DENSITY = 0.6;
export const BOSS_FIRST = 240;
export const BOSS_EVERY = 180;
export const BOSS_STAY = 45;
/** Moth weak points: x offsets from the moth's position. */
export const LANTERN_X = [-4, 0, 4] as const;
/** The gun fires ten times a second without pause, so these are sized for constant fire. */
export const HP = { scuttler: 8, roller: 16, hauler: 70, kite: 14, moth: 210 } as const;
export const POINTS = { scuttler: 50, roller: 50, hauler: 50, kite: 100, moth: 1000 } as const;
export const RADIUS = { scuttler: 1.2, roller: 1.3, hauler: 3, kite: 1.8, moth: 1.5 } as const;
/** Width on the road of each ground enemy. */
export const ENEMY_WIDTH = { scuttler: 2, roller: 2.4, hauler: 5 } as const;
