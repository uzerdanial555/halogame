/** Autopilot for an empty seat, and the headless test bot. Writes into a reused LocalInput. */
import type { LocalInput } from '../contract';
import { GUN_Y, GUN_Z } from './constants';
import { distAt, speedAt } from './ramp';
import { cellZ, strikeLive, timeOf, type SimState } from './sim';

export const emptyInput = (): LocalInput =>
  ({ laneDelta: 0, jump: false, shield: false, aimYaw: 0, aimPitch: 0, firing: false, harpoon: false });

const cost = [0, 0, 0];

export function botDrive(s: SimState, out: LocalInput): void {
  out.laneDelta = 0; out.jump = false; out.shield = false;
  const t = timeOf(s), dist = distAt(t), v = speedAt(t), d = s.driver;
  const rows = s.schedule.rows;
  for (let i = s.rowHead; i < rows.length; i++) {
    const row = rows[i];
    if (row.d - dist < -1.6) continue;
    // Wait until the previous row has cleared before steering for the next.
    if (row.d - dist > v * 1.6) break;
    cost[0] = cost[1] = cost[2] = 0;
    for (const c of row.cells) {
      if (s.gone.has(c.id) || s.dead.has(c.id)) continue;
      const w = c.kind === 'low' || c.kind === 'scuttler' ? 1 : 10;
      for (let l = 0; l < 3; l++) if (Math.abs((l - 1) * 4 - c.x) < 2.5) cost[l] += w;
    }
    for (const st of row.strikes) if (strikeLive(s, st.shooter, st.impact, st.warn)) cost[st.lane + 1] += 10;
    let best = d.lane + 1;
    for (let l = 0; l < 3; l++) {
      if (cost[l] + Math.abs(l - 1 - d.lane) * 0.1 < cost[best] + Math.abs(best - 1 - d.lane) * 0.1) best = l;
    }
    if (d.laneT === 0 && best - 1 !== d.lane) out.laneDelta = best - 1 > d.lane ? 1 : -1;
    for (const c of row.cells) {
      if (s.gone.has(c.id) || s.dead.has(c.id) || c.lane !== d.lane) continue;
      const tta = cellZ(row, c, dist) / (v * (c.kind === 'roller' ? 1.25 : 1));
      if ((c.kind === 'low' || c.kind === 'scuttler') && tta < 0.32 && tta > 0 && d.jumpT < 0) out.jump = true;
    }
    break;
  }
}

export function botGun(s: SimState, out: LocalInput): void {
  out.firing = false; out.harpoon = false;
  let bestScore = 1e9;
  for (const e of s.enemies) {
    if (e.z < 3 || e.z > 90) continue;
    const rank = e.kind === 'moth' ? 10 : e.kind === 'kite' ? 20 : e.z;
    if (rank >= bestScore) continue;
    bestScore = rank;
    const dx = e.x - s.driver.x, dy = e.y - GUN_Y, dz = e.z - GUN_Z;
    out.aimYaw = Math.atan2(dx, dz);
    out.aimPitch = Math.atan2(dy, Math.hypot(dx, dz));
    out.firing = s.gun.heat < 0.9;
    out.harpoon = (e.kind === 'moth' || e.kind === 'hauler') && s.tick % 90 === 0;
  }
}
