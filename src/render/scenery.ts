import * as THREE from 'three';
import type { GameView, WorldId } from '../contract';
import { hash } from './build';
import { makeMaterial, Pool, U } from './material';
import type { Palette } from './palettes';
import { GATE_LEN, gateDoor, gateFrame, PROPS, stake, type PropDef } from './worldModels';

const IDS: readonly WorldId[] = ['salt', 'fungal', 'glass', 'mills'];
const AHEAD = 185, BEHIND = 18;
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Height of the dunes beside the road. Same formula as the ground shader. */
export function dune(x: number, w: number, amp: number) {
  return amp * smooth(8, 30, Math.abs(x)) * (Math.sin(x * 0.11 + w * 0.043) * 0.6 + Math.sin(x * 0.05 - w * 0.071 + 1.3) * 0.5 + Math.sin(w * 0.19 + x * 0.23) * 0.18 + 0.5);
}

/** Metres from the skiff to the mouth of the next lock (negative once passed). */
export function gateAhead(v: GameView) {
  if (v.worldBlend > 0) return (0.5 - v.worldBlend) * 6 * v.speed;
  // Worlds change on the minute, so the lock can loom out of the haze well before the blend starts.
  const s = v.time % 60;
  return s < 5 && v.time > 60 ? -999 : (60 - s) * v.speed;
}

interface Slot { pool: Pool; def: PropDef; salt: number }

export class Scenery {
  readonly group = new THREE.Group();
  private slots = {} as Record<WorldId, Slot[]>;
  private stakes: Pool; private gate: Pool; private doors: Pool;

  /** 1 = the arches stand; they sink into the salt to clear the sky for the boss */
  private stand = 1;

  constructor() {
    const mat = makeMaterial({ rim: 0.4, fogCap: 0.9, tinted: true });
    IDS.forEach((w, i) => {
      this.slots[w] = PROPS[w].map((def, j) => {
        const pool = new Pool(def.geo(), mat, Math.min(44, Math.ceil((AHEAD + BEHIND) / def.every + 1) * 2 + (def.far ? 7 : 0)));
        this.group.add(pool.mesh);
        return { pool, def, salt: i * 10 + j + 1 };
      });
    });
    this.stakes = new Pool(stake(), mat, 60); this.gate = new Pool(gateFrame(), mat, 1); this.doors = new Pool(gateDoor(), mat, 2);
    this.group.add(this.stakes.mesh, this.gate.mesh, this.doors.mesh);
  }

  update(v: GameView, dist: number, pal: Palette, next: Palette, detail: number, dt: number) {
    this.stand += ((v.bossActive ? 0 : 1) - this.stand) * Math.min(1, dt * 1.6);
    const g = gateAhead(v);
    for (const w of IDS) {
      const now = w === v.world, soon = w === v.nextWorld && g < AHEAD;
      for (const s of this.slots[w]) {
        s.pool.begin();
        if (now) this.fill(s, dist, -BEHIND, g < -100 ? AHEAD : Math.min(AHEAD, g - 2), pal.dune, detail);
        if (soon && g > -100) this.fill(s, dist, Math.max(-BEHIND, g + GATE_LEN + 4), AHEAD, next.dune, detail);
        if (s.def.far && (now ? v.worldBlend < 0.5 : soon && v.worldBlend >= 0.5)) this.skyline(s, dist, s.def.far);
        s.pool.end();
      }
    }
    this.stakes.begin();
    for (let i = Math.floor((dist - 10) / 7); i * 7 - dist < 150; i++) {
      const z = i * 7 - dist;
      if (z > g - 1 && z < g + GATE_LEN + 1) continue;
      for (let s = -1; s <= 1; s += 2) this.stakes.put(s * 7.2, 0, -z, hash(i, s + 5) * 2, 0, (hash(i, s + 9) - 0.5) * 0.3, 0.85 + hash(i, s) * 0.4);
    }
    this.stakes.end();
    this.gate.begin(); this.doors.begin();
    if (g < 210 && g > -GATE_LEN - 14) {
      this.gate.put(0, 0, -g);
      // leaves grind apart as the skiff closes in
      const open = 1 - smooth(24, 92, g), shake = open > 0 && open < 1 ? Math.sin(U.uTime.value * 46) * 0.05 : 0;
      this.doors.put(open * 8.6, shake, -g + 0.7); this.doors.put(-open * 8.6, shake, -g + 0.7, Math.PI);
    }
    this.gate.end(); this.doors.end();
  }

  private fill(s: Slot, dist: number, from: number, to: number, amp: number, detail: number) {
    const { def, salt, pool } = s;
    for (let i = Math.ceil((dist + from) / def.every); ; i++) {
      const z0 = i * def.every - dist;
      if (z0 > to) break;
      for (let side = -1; side <= 1; side += 2) {
        const key = def.run ? Math.floor(i / def.run) : i;
        if (hash(key, salt * 7 + (def.run ? 0 : side)) > def.chance * detail) continue;
        const h = hash(i, salt * 31 + side), h2 = hash(i, salt * 57 + side), h3 = hash(i, salt * 91 + side);
        const z = z0 + (def.x[0] === def.x[1] ? 0 : (h3 - 0.5) * def.every * 0.6);
        if (z > to || z < from) continue;
        const x = side * (def.x[0] + (def.x[1] - def.x[0]) * h * h), sc = def.s[0] + (def.s[1] - def.s[0]) * h2;
        const grow = 1 - smooth(AHEAD - 22, AHEAD, z), sink = def.run ? (1 - this.stand) * 19 : 0; if (sink > 18.5) continue;
        const face = def.face ? (side > 0 ? 0 : Math.PI) : def.face === false ? (h3 - 0.5) * 0.9 : h3 * 6.283;
        pool.put(x, dune(x, dist + z, amp) - 0.1 - sink, -z, face, 0, 0, sc, sc * (0.35 + 0.65 * grow), sc, 0, 0, h * 20);
      }
    }
  }

  /** The same shapes, vast and hazy, drifting slowly along the horizon. */
  private skyline(s: Slot, dist: number, scale: number) {
    for (let i = 0; i < 7; i++) {
      const lap = 520, x = ((hash(i, s.salt * 3) * lap - dist * 0.05 * (i % 2 ? 1 : -1)) % lap + lap) % lap - lap / 2;
      if (Math.abs(x) < 34) continue;
      const sc = scale * (0.6 + hash(i, s.salt * 5) * 0.7);
      s.pool.put(x, 14 - sc * 2.2, -205 - hash(i, s.salt) * 45, (hash(i, 77) - 0.5) * 1.2, 0, 0, sc, sc, sc, 0, 0, i * 9);
    }
  }
}
