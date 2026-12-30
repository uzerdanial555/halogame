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
/** Health. */
export const MAX_HULL = 100;
export const DMG_BIG = 34;
export const DMG_LAVA = 40;
export const DMG_BOLT = 4;
/** A new run cannot end before this: the last point of health holds. */
export const GRACE_UNTIL = 45;
/** A mite's bite: small until 45 s, full by 105 s (75 s solo, where there are fewer). */
export const DMG_MITE_EARLY = 2;
export const DMG_MITE = 6;
export const MITE_FULL = 105, MITE_FULL_SOLO = 75;
export const HEAL_DELAY_TICKS = 4 * HZ;
export const HEAL_PER_SECOND = 30;
export const REPAIR = 50;
/** Bolt damage per second at most: gentle for the first minute, ramping to 12. */
export const BOLT_CAP_EARLY = 4;
export const BOLT_CAP = 12;
/**
 * The long middle stretch is eased, so that the boss and later worlds get seen. Bolts and mites are
 * scaled down from 185 s (ramping in from 165) and come back to full between 420 and 700 s.
 */
export const EASE_FROM = 165, EASE_FULL = 185, EASE_BACK = 420, EASE_GONE = 700;
/** Share of the damage left while eased, and the share left again while the boss is up. */
export const EASE = 0.75, EASE_SOLO = 1, BOLT_BOSS = 0.4, BOLT_BOSS_SOLO = 0.75, MITE_BOSS = 0.4;
export const BOLT_BURST = 8;
export const BOLT_SPEED = 26;
/** Shortest visible flight: 0.75 s. */
export const BOLT_MIN_TICKS = 45;
export const MAX_BOLTS = 64;
export const MAX_ENEMIES = 40;
/** Seconds a spitter shows its wind-up before firing (longer in the first two waves). */
export const SPIT_TELL = 0.6;
export const SPIT_TELL_EARLY = 1.2;
/** Seconds between volleys, early and from 180 s. Solo has fewer shooters, so each fires more often. */
export const SPIT_EVERY_EARLY = 5.5;
export const SPIT_EVERY = 3.2;
export const SPIT_SOLO = 0.6;
/** A mite this far ahead leaps at a truck within reach of its side. */
export const MITE_LEAP_Z = 2.5;
export const MITE_REACH = 3.5;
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
export const HP = { scuttler: 8, roller: 16, hauler: 70, kite: 14, moth: 210, mite: 2, spitter: 6, lobber: 12 } as const;
export const POINTS = { scuttler: 50, roller: 50, hauler: 50, kite: 100, moth: 1000, mite: 10, spitter: 50, lobber: 100 } as const;
export const RADIUS = { scuttler: 1.2, roller: 1.3, hauler: 3, kite: 1.8, moth: 1.5, mite: 0.7, spitter: 1.1, lobber: 1.5 } as const;
/** Width on the road of each ground enemy. */
export const ENEMY_WIDTH = { scuttler: 2, roller: 2.4, hauler: 5 } as const;
