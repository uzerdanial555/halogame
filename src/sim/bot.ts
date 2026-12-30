/** Autopilot for an empty seat, and the headless test bot. Writes into a reused LocalInput. */
import { TRUCK_HALF_WIDTH, type LocalInput } from '../contract';
import { GUN_Y, GUN_Z, MITE_REACH, ROCKET_RADIUS, X_MAX } from './constants';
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
export function aim(s: SimState, row: Row): number {
  cost.fill(0);
  for (const c of row.cells) {
    if (s.gone.has(c.id) || s.dead.has(c.id)) continue;
    mark(c.x, c.width / 2, c.kind === 'low' || c.kind === 'scuttler' || c.kind === 'chasm' ? 2 : 100);
  }
  for (const st of row.strikes) if (strikeLive(s, st.shooter, st.impact, st.warn)) mark(st.x, st.width / 2, 100);
  for (const r of row.rockets) if (!s.dead.has(r.id)) mark(r.targetX, ROCKET_RADIUS, 100);
  // Lean away from bolts about to land.
  for (const b of s.bolts) if (!b.spent && b.arrive - s.tick < 40) mark(b.tx, -0.8, 1.5);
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

/** The enemy or rocket the last botGun call chose, or 0. */
export let botTarget = 0;

export function botGun(s: SimState, out: LocalInput): void {
  botTarget = 0;
  out.firing = false; out.harpoon = false;
  let bestScore = 1e9, x = 0, y = 0, z = 0, big = false;
  for (const e of s.enemies) {
    if (e.z < 3 || e.z > 110) continue;
    // Lower is more urgent: whatever is about to hurt, then the shooters, then the rest.
    // The boss takes turns with whatever else needs shooting.
    let rank = e.kind === 'moth' ? (s.tick % 120 < 90 ? 16 : 45) : e.kind === 'kite' ? 50 : 60 + e.z;
    if (e.kind === 'mite') {
      const gap = Math.abs(e.x - s.driver.x);
      if (gap > 1.4 && gap < MITE_REACH + 1 && e.z > 3 && e.z < 24) rank = e.z * 0.6;
      else rank += 40;
    } else if (e.kind === 'spitter' && e.z < 75) rank = 18 + e.hp + (e.tell > 0 ? -4 : 0);
    else if (e.kind === 'lobber') rank = 30 + e.hp;
    else if (e.kind !== 'moth' && e.kind !== 'kite' && e.kind !== 'spitter' && e.z < 40) rank = e.z * 0.7;
    if (rank >= bestScore) continue;
    bestScore = rank; x = e.x; y = e.y; z = e.z; botTarget = e.id;
    big = e.kind === 'moth' || e.kind === 'hauler';
  }
  let crowd = 0;
  for (const e of s.enemies) if (Math.hypot(e.x - x, e.z - z) < 6) crowd++;
  big ||= crowd >= 5;
  // Rockets first, the nearest to landing above all.
  for (const r of s.rockets) {
    if (r.z < 3 || r.progress > 0.85 || -r.progress >= bestScore) continue;
    bestScore = -r.progress; botTarget = r.id; x = r.x; y = r.y; z = r.z; big = false;
  }
  if (bestScore === 1e9) return;
  const dx = x - s.driver.x, dy = y - GUN_Y, dz = z - GUN_Z;
  out.aimYaw = Math.atan2(dx, dz);
  out.aimPitch = Math.atan2(dy, Math.hypot(dx, dz));
  out.firing = true;
  out.harpoon = big && s.tick % 90 === 0;
}
