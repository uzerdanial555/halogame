import type { GameView } from '../contract';

/** A run with nobody else in it, for the title: the truck cruises, weaves and hops on a loop. */
export class Idle {
  readonly view: GameView = {
    time: 6, distance: 0, speed: 21, world: 'salt', nextWorld: 'fungal', worldBlend: 0, worldLoop: 0, intensity: 0, bossActive: false, lift: 0,
    skiff: { x: 0, y: 0, vy: 0, vx: 0, shield: 0, shieldCooldown: 0, mercy: 0 }, gun: { yaw: 0, pitch: 0, firing: false, heat: 0, lockedTarget: null },
    hull: 100, maxHull: 100, sinceHurt: 99, healing: false, swarm: 0, wave: 0, cores: 0, harpoons: 1, power: { magnet: 0, overdrive: 0, doubleJump: 0 }, score: 0, combo: 1, comboTimer: 0, over: false, obstacles: [], enemies: [], pickups: [], strikes: [], rockets: [], bolts: [], harpoonsInFlight: [],
  };
  private t = 0; private hop = -1;
  events: ({ type: 'jump' } | { type: 'land' })[] = [];
  update(dt: number) {
    const v = this.view, s = v.skiff, was = this.t; this.t += dt; v.distance += v.speed * dt; this.events.length = 0;
    const beat = (n: number) => Math.floor(was / n) !== Math.floor(this.t / n);
    const x = Math.sin(this.t * 0.9) * 2.1 + Math.sin(this.t * 0.47 + 1) * 1.1; if (dt > 0) s.vx = (x - s.x) / dt; s.x = x;
    if (beat(7.3)) { this.hop = 0; this.events.push({ type: 'jump' }); }
    if (this.hop >= 0) { this.hop += dt; const q = this.hop / 0.75; if (q >= 1) { this.hop = -1; s.y = 0; s.vy = 0; this.events.push({ type: 'land' }); } else { s.y = 4 * 2.1 * q * (1 - q); s.vy = 4 * 2.1 * (1 - 2 * q) / 0.75; } }
    v.gun.yaw = Math.sin(this.t * 0.5) * 0.5; v.gun.pitch = 0.18 + Math.sin(this.t * 0.8) * 0.14;
  }
}
