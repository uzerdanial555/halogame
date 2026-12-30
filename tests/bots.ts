/**
 * Stand-ins for players, for balance tests. The skilled one is the game's own autopilot. The
 * middling one is 0.3 s slow to take in anything new, aims loosely and sometimes clips things.
 */
import { TRUCK_HALF_WIDTH, type LocalInput } from '../src/contract';
import { aim, botDrive, botGun, botTarget, emptyInput } from '../src/sim/bot';
import { GUN_Y, GUN_Z } from '../src/sim/constants';
import { distAt, speedAt } from '../src/sim/ramp';
import { rand } from '../src/sim/rng';
import { cellZ, createSim, step, timeOf, type SimState } from '../src/sim/sim';

const REACT = 18;

export function midDriver(): (s: SimState, out: LocalInput) => void {
  let row = -1, seen = 0, target = 0;
  return (s, out) => {
    out.steer = 0; out.jump = false; out.shield = false;
    const t = timeOf(s), dist = distAt(t), v = speedAt(t), d = s.driver;
    const next = s.schedule.rows.slice(s.rowHead, s.rowHead + 6).find((r) => r.d + r.span - dist >= -1.6);
    if (!next) return;
    if (next.index !== row) { row = next.index; seen = s.tick; }
    const k = (n: number): number => rand(s.seed ^ 0x5151, row, n);
    if (s.tick - seen === REACT) {
      // Now and then the gap is misjudged.
      target = aim(s, next) + (k(1) < 0.12 ? (k(2) < 0.5 ? -1 : 1) * (1 + 1.5 * k(3)) : 0);
    }
    out.steer = Math.max(-1, Math.min(1, (target - d.x) * 0.45));
    for (const c of next.cells) {
      if (s.gone.has(c.id) || s.dead.has(c.id) || d.jumpT >= 0) continue;
      if (c.kind !== 'low' && c.kind !== 'scuttler' && c.kind !== 'chasm') continue;
      if (Math.abs(d.x - c.x) >= c.width / 2 + TRUCK_HALF_WIDTH + 0.2) continue;
      if (k(4) < 0.08) continue; // missed it altogether
      const z = cellZ(next, c, dist), tta = z / v;
      if (c.kind === 'chasm' ? tta < 0.2 + (k(5) - 0.5) * 0.12 && z > -next.span : tta < 0.32 + (k(5) - 0.5) * 0.2 && tta > 0) out.jump = true;
    }
  };
}

export function midGunner(): (s: SimState, out: LocalInput) => void {
  const scratch = emptyInput();
  let want = 0, next = 0, yaw = 0, pitch = 0, offYaw = 0, offPitch = 0;
  const turn = 1.6 / 60; // radians a tick
  return (s, out) => {
    if (s.tick % REACT === 0) {
      // Acts on the choice made a reaction ago.
      want = next;
      botGun(s, scratch);
      next = botTarget;
      offYaw = (rand(s.seed, s.tick, 91) - 0.5) * 0.12;
      offPitch = (rand(s.seed, s.tick, 92) - 0.5) * 0.07;
    }
    const e = s.enemies.find((q) => q.id === want) ?? s.rockets.find((q) => q.id === want);
    if (e) {
      const dx = e.x - s.driver.x, dz = e.z - GUN_Z;
      const ty = Math.atan2(dx, dz) + offYaw, tp = Math.atan2(e.y - GUN_Y, Math.hypot(dx, dz)) + offPitch;
      yaw += Math.max(-turn, Math.min(turn, ty - yaw));
      pitch += Math.max(-turn, Math.min(turn, tp - pitch));
    }
    out.aimYaw = yaw; out.aimPitch = pitch;
    out.firing = true;
    out.harpoon = s.tick % 240 === 0;
  };
}

export type Player = 'skilled' | 'middling' | 'idle';

/** Seconds a run lasts, stopping at `until`. An idle gunner has a middling driver. */
export function lasts(player: Player, seed: number, solo: boolean, until: number): number {
  const s = createSim(seed, { solo }), input = emptyInput();
  const drive = player === 'skilled' ? botDrive : midDriver();
  const gun = player === 'skilled' ? botGun : player === 'middling' ? midGunner() : null;
  while (s.tick < until * 60 && !s.over) {
    drive(s, input);
    gun?.(s, input);
    step(s, input, input);
    s.events.length = 0; s.out.length = 0;
  }
  return s.tick / 60;
}
