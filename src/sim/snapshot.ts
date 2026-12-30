/** Everything players have changed, for bringing a rejoining peer up to date. */
import { SWARM_BASE, WAVE_IDS } from './swarm';
import { createSim, refresh, type Driver, type Drop, type Gun, type SimState } from './sim';

export interface Snapshot {
  seed: number; tick: number; driver: Driver; gun: Gun;
  bonus: number; combo: number; comboT: number; kills: number; over: boolean; bossSeen: number;
  dead: [number, number][]; damage: [number, number][]; gone: number[]; counted: number[]; drops: Drop[];
}

/** Ids from rows long gone are dropped so the message stays small. */
export function takeSnapshot(s: SimState): Snapshot {
  const rows = s.schedule.rows;
  const floor = rows[s.rowHead] ? rows[s.rowHead].index * 16 - 128 : 0;
  // Swarm ids are numerous: only this wave and the last are worth sending.
  const wave = s.schedule.swarm.waveAt(s.tick / 60)?.wave ?? Math.floor(s.tick / 3600) * 2 + 1;
  const swarm = SWARM_BASE + (wave - 1) * WAVE_IDS;
  const recent = (id: number): boolean => id >= (id >= SWARM_BASE ? swarm : floor);
  return {
    seed: s.seed, tick: s.tick, driver: { ...s.driver }, gun: { ...s.gun },
    bonus: s.bonus, combo: s.combo, comboT: s.comboT, kills: s.kills, over: s.over, bossSeen: s.bossSeen,
    dead: [...s.dead].filter(([id]) => recent(id)),
    damage: [...s.damage].filter(([id]) => recent(id)),
    gone: [...s.gone].filter(recent), counted: [...s.counted].filter(recent),
    drops: s.drops.map((d) => ({ ...d })),
  };
}

export function restoreSnapshot(n: Snapshot): SimState {
  const s = createSim(n.seed);
  s.tick = n.tick;
  Object.assign(s.driver, n.driver);
  Object.assign(s.gun, n.gun);
  s.bonus = n.bonus; s.combo = n.combo; s.comboT = n.comboT; s.kills = n.kills; s.over = n.over; s.bossSeen = n.bossSeen;
  s.dead = new Map(n.dead); s.damage = new Map(n.damage);
  s.gone = new Set(n.gone); s.counted = new Set(n.counted);
  s.drops = n.drops.map((d) => ({ ...d }));
  refresh(s);
  return s;
}
