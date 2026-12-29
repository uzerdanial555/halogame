/** Autopilot for an empty seat, and the headless test bot. Writes into a reused LocalInput. */
import { TRUCK_HALF_WIDTH, type LocalInput } from '../contract';
import { GUN_Y, GUN_Z, ROCKET_RADIUS, X_MAX } from './constants';
import { distAt, speedAt } from './ramp';
import { cellZ, strikeLive, timeOf, type SimState } from './sim';
import type { Row } from './spawner';

export const emptyInput = (): LocalInput =>
  ({ steer: 0, jump: false, shield: false, aimYaw: 0, aimPitch: 0, firing: false, harpoon: false });

const STEPS = 40;
const cost = new Float32Array(STEPS + 1);

/** Add `weight` to every position that would touch this, with a little to spare. */
function mark(x: number, half: number, weight: number): void {
  const reach = half + TRUCK_HALF_WIDTH + 0.3;
  for (let i = 0; i <= STEPS; i++) if (Math.abs((i / STEPS) * 2 * X_MAX - X_MAX - x) < reach) cost[i] += weight;
}

/** Choose where to cross a row: clear of solid things, preferring not to jump or travel far. */
function aim(s: SimState, row: Row): number {
  cost.fill(0);
  for (const c of row.cells) {
    if (s.gone.has(c.id) || s.dead.has(c.id)) continue;
    mark(c.x, c.width / 2, c.kind === 'low' || c.kind === 'scuttler' || c.kind === 'chasm' ? 2 : 100);
  }
  for (const st of row.strikes) if (strikeLive(s, st.shooter, st.impact, st.warn)) mark(st.x, st.width / 2, 100);
  for (const r of row.rockets) if (!s.dead.has(r.id)) mark(r.targetX, ROCKET_RADIUS, 100);
  let best = s.driver.x, bestCost = 1e9;
  for (let i = 0; i <= STEPS; i++) {
    const x = (i / STEPS) * 2 * X_MAX - X_MAX;
    const total = cost[i] + Math.abs(x - s.driver.x) * 0.2;
    if (total < bestCost) { bestCost = total; best = x; }
  }
  return best;
}

export function botDrive(s: SimState, out: LocalInput): void {
  out.steer = 0; out.jump = false; out.shield = false;
  const t = timeOf(s), dist = distAt(t), v = speedAt(t), d = s.driver;
  const rows = s.schedule.rows;
  for (let i = s.rowHead; i < rows.length; i++) {
    const row = rows[i];
    // A row stays current until its far edge is behind us.
    if (row.d + row.span - dist < -1.6) continue;
    const want = (aim(s, row) - d.x) * 8 / 13;
    out.steer = Math.max(-1, Math.min(1, want));
    for (const c of row.cells) {
      if (s.gone.has(c.id) || s.dead.has(c.id) || d.jumpT >= 0) continue;
      if (c.kind !== 'low' && c.kind !== 'scuttler' && c.kind !== 'chasm') continue;
      if (Math.abs(d.x - c.x) >= c.width / 2 + TRUCK_HALF_WIDTH + 0.2) continue;
      const tta = cellZ(row, c, dist) / v;
      if (c.kind === 'chasm' ? tta < 0.22 && cellZ(row, c, dist) > -row.span : tta < 0.32 && tta > 0) out.jump = true;
    }
    break;
  }
}

export function botGun(s: SimState, out: LocalInput): void {
  out.firing = false; out.harpoon = false;
  let bestScore = 1e9, x = 0, y = 0, z = 0, big = false;
  for (const e of s.enemies) {
    if (e.z < 3 || e.z > 90) continue;
    const rank = e.kind === 'moth' ? 10 : e.kind === 'kite' ? 20 : e.z;
    if (rank >= bestScore) continue;
    bestScore = rank; x = e.x; y = e.y; z = e.z;
    big = e.kind === 'moth' || e.kind === 'hauler';
  }
  // Rockets first, the nearest to landing above all.
  for (const r of s.rockets) {
    if (r.z < 3 || r.progress > 0.85 || -r.progress >= bestScore) continue;
    bestScore = -r.progress; x = r.x; y = r.y; z = r.z; big = false;
  }
  if (bestScore === 1e9) return;
  const dx = x - s.driver.x, dy = y - GUN_Y, dz = z - GUN_Z;
  out.aimYaw = Math.atan2(dx, dz);
  out.aimPitch = Math.atan2(dy, Math.hypot(dx, dz));
  out.firing = true;
  out.harpoon = big && s.tick % 90 === 0;
}
