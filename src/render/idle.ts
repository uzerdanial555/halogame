import type { GameView, Lane } from '../contract';

/** A run with nobody else in it, for the title: the skiff cruises, weaves and hops on a loop. */
export class Idle {
  readonly view: GameView = {
    time: 6, distance: 0, speed: 21, world: 'salt', nextWorld: 'fungal', worldBlend: 0, worldLoop: 0, intensity: 0, bossActive: false,
    skiff: { x: 0, y: 0, vy: 0, lane: 0, shield: 0, shieldCooldown: 0, mercy: 0 }, gun: { yaw: 0, pitch: 0, firing: false, heat: 0, locked: false, lockedTarget: null },
    hull: 3, maxHull: 3, cores: 0, harpoons: 1, power: { magnet: 0, overdrive: 0, doubleJump: 0 }, score: 0, combo: 1, comboTimer: 0, over: false, obstacles: [], enemies: [], pickups: [], strikes: [], harpoonsInFlight: [],
  };
  private t = 0; private from = 0; private to: Lane = 0; private k = 1; private hop = -1;
  events: ({ type: 'jump' } | { type: 'land' })[] = [];
  update(dt: number) {
    const v = this.view, s = v.skiff, was = this.t; this.t += dt; v.distance += v.speed * dt; this.events.length = 0;
    const beat = (n: number) => Math.floor(was / n) !== Math.floor(this.t / n);
    if (beat(3.1)) { this.from = s.x; this.to = ([0, 1, 0, -1] as const)[Math.floor(this.t / 3.1) % 4]!; this.k = 0; }
    this.k = Math.min(1, this.k + dt / 0.42); const e = this.k * this.k * (3 - 2 * this.k); s.x = this.from + (this.to * 2.6 - this.from) * e; s.lane = this.to;
    if (beat(7.3)) { this.hop = 0; this.events.push({ type: 'jump' }); }
    if (this.hop >= 0) { this.hop += dt; const q = this.hop / 0.75; if (q >= 1) { this.hop = -1; s.y = 0; s.vy = 0; this.events.push({ type: 'land' }); } else { s.y = 4 * 2.1 * q * (1 - q); s.vy = 4 * 2.1 * (1 - 2 * q) / 0.75; } }
    v.gun.yaw = Math.sin(this.t * 0.5) * 0.5; v.gun.pitch = 0.18 + Math.sin(this.t * 0.8) * 0.14;
  }
}
