import type { GameEvent, GameView, Role } from '../contract';

export type Feel = 'off' | 'light' | 'full';
type Pattern = number[];
/** One set of patterns per role and level, built when either changes and reused after that. */
interface Set { fire: Pattern; rush: Pattern; launch: Pattern; land: Pattern; lane: Pattern; near: Pattern; block: Pattern; heavy: Pattern; quake: Pattern; creak: Pattern; road: Pattern[] }

/** `navigator.vibrate` where the browser has it. iPhone browsers don't. */
export const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
/** What to use until the player picks: gentle alone, full with a partner, off for anyone who has asked for less motion. */
export const feelOr = (picked: Feel | null, solo: boolean, calm: boolean): Feel => picked ?? (calm ? 'off' : solo ? 'light' : 'full');
/** How hard a level hits, 0..1. Alone you get both jobs at once, so each is softened. */
export const force = (f: Feel, solo: boolean) => (f === 'off' ? 0 : f === 'light' ? 0.55 : 1) * (solo ? 0.7 : 1);

const ENGINE = 0, FIRE = 1, SMALL = 2, BIG = 3, HUGE = 4, GAP = 45, NONE: Pattern = [];
const total = (p: Pattern) => { let n = 0; for (let i = 0; i < p.length; i++) n += p[i]!; return n; };

function build(k: number): Set {
  // no strength control exists, so softer means shorter pulses further apart
  const on = (ms: number) => Math.max(5, Math.round(ms * (0.35 + 0.65 * k))), gap = (ms: number) => Math.round(ms * (1.6 - 0.6 * k));
  const beat = (a: number, b: number, n: number) => { const p: Pattern = []; for (let i = 0; i < n; i++) p.push(on(a), gap(b)); return p; };
  return {
    fire: beat(12, 70, 6), rush: beat(12, 46, 8), launch: [on(95)],
    land: [on(38)], lane: [on(14)], near: [on(9), gap(38), on(9)], block: [on(30), 28, on(16)], heavy: [on(130), 40, on(60), 50, on(30)],
    quake: [on(8), gap(170), on(12), gap(140), on(17), gap(110), on(23), gap(80), on(30), gap(55), on(40)], creak: [on(16), gap(900), on(9), gap(1300)],
    road: [340, 250, 180, 125].map((g, i) => beat(6 + i, g, i + 2)),
  };
}

/**
 * Each call to vibrate() cancels the one before, so everything goes through here: a pattern may only replace one that
 * has finished or matters less.
 */
export class Haptics {
  private set = build(1); private key = ''; private now = 0; private until = 0; private pri = -1; private last = -99; private mute = true; private feel: Feel = 'off'; private seat: Role | 'both' = 'both';

  constructor(private buzz: ((p: number | number[]) => boolean) | null = canVibrate ? (p) => navigator.vibrate(p) : null) {
    if (this.buzz) { document.addEventListener('visibilitychange', () => { if (document.hidden) this.stop(); }); addEventListener('pagehide', () => this.stop()); }
  }
  setup(feel: Feel, seat: Role | 'both') {
    const key = feel + seat; if (key === this.key) return; this.key = key; this.feel = feel; this.seat = seat; this.stop(); if (feel !== 'off') this.set = build(force(feel, seat === 'both'));
  }
  /** A short sample of the level just chosen. */
  test(feel: Feel) { if (this.buzz && feel !== 'off') { this.buzz(0); this.buzz(feel === 'full' ? [40, 60, 40] : [16, 70, 16]); } }
  stop() { if (!this.mute) this.buzz?.(0); this.mute = true; this.pri = -1; this.until = 0; }

  private play(p: Pattern, pri: number) {
    if (!this.buzz || p === NONE) return; if (this.now < this.until && pri <= this.pri) return;
    if (pri < BIG && this.now - this.last < GAP) return;
    this.buzz(p); this.last = this.now; this.pri = pri; this.until = this.now + total(p); this.mute = false;
  }

  /** Once per frame. `live` is true only while the run is actually going. */
  frame(v: GameView, events: readonly GameEvent[], dt: number, live: boolean) {
    this.now += dt * 1000; if (!this.buzz) return;
    if (!live || v.over || this.feel === 'off' || document.hidden) { if (!this.mute) this.stop(); return; }
    const s = this.set, drive = this.seat !== 'gunner', gun = this.seat !== 'driver', air = v.lift > 0.3;
    for (let i = 0; i < events.length; i++) {
      const e = events[i]!;
      if (gun && e.type === 'harpoonFire') this.play(s.launch, BIG);
      if (drive) switch (e.type) {
        case 'hullHit': if (e.amount < 20) { this.play(s.near, SMALL); break; } this.play(s.heavy, HUGE); break;
        case 'lavaHit': case 'crashLand': this.play(s.heavy, HUGE); break;
        case 'smash': this.play(s.block, BIG); break;
        case 'strikeImpact': if (v.skiff.shield > 0 && Math.abs(v.skiff.x - e.x) < 3.05) this.play(s.block, BIG); break;
        case 'rocketImpact': this.play(Math.abs(v.skiff.x - e.x) < 5 ? s.land : s.lane, BIG); break;
        case 'quakeWarn': this.play(s.quake, BIG); break;
        case 'land': if (!air) this.play(s.land, BIG); break;
        case 'swerve': this.play(s.lane, SMALL); break;
        case 'nearMiss': this.play(s.near, SMALL); break;
        default: break;
      }
    }
    if (gun && v.gun.firing) this.play(v.power.overdrive > 0 ? s.rush : s.fire, FIRE);
    else {
      if (this.pri === FIRE && this.now < this.until) this.stop(); // the trigger was let go mid-burst
      if (drive) { if (air) this.play(s.creak, ENGINE); else if (v.skiff.y < 0.05) this.play(s.road[Math.max(0, Math.min(3, Math.floor((v.speed - 15) / 6.5)))]!, ENGINE); else if (this.pri === ENGINE && this.now < this.until) this.stop(); }
    }
  }
}
