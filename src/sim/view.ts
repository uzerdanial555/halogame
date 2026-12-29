/** Writes SimState into a pooled GameView. No allocation once the pools are warm. */
import type { GameView, Lane, ObstacleKind, ObstacleView, PickupKind, PickupView, StrikeView, HarpoonView } from '../contract';
import * as C from './constants';
import { distAt, speedAt } from './ramp';
import { bossAt, MOTH_BASE } from './spawner';
import { cellZ, isEnemyCell, scoreOf, strikeLive, timeOf, WORLDS, type SimState } from './sim';

interface Pools { obstacles: ObstacleView[]; pickups: PickupView[]; strikes: StrikeView[]; harpoons: HarpoonView[]; }
const pools = new WeakMap<GameView, Pools>();

export function createView(): GameView {
  const view: GameView = {
    time: 0, distance: 0, speed: 0, world: 'salt', nextWorld: 'salt', worldBlend: 0, worldLoop: 0,
    intensity: 0, bossActive: false,
    skiff: { x: 0, y: 0, vy: 0, lane: 0, shield: 0, shieldCooldown: 0, mercy: 0 },
    gun: { yaw: 0, pitch: 0, firing: false, heat: 0, locked: false, lockedTarget: null },
    hull: C.MAX_HULL, maxHull: C.MAX_HULL, cores: 0, harpoons: 0,
    power: { magnet: 0, overdrive: 0, doubleJump: 0 },
    score: 0, combo: 1, comboTimer: 0, over: false,
    obstacles: [], enemies: [], pickups: [], strikes: [], harpoonsInFlight: [],
  };
  pools.set(view, { obstacles: [], pickups: [], strikes: [], harpoons: [] });
  return view;
}

function addPickup(view: GameView, p: Pools, id: number, kind: PickupKind, lane: Lane, z: number): void {
  const i = view.pickups.length;
  const o = p.pickups[i] ?? (p.pickups[i] = { id: 0, kind: 'core', x: 0, y: 1, z: 0 });
  o.id = id; o.kind = kind; o.x = lane * 4; o.z = z;
  view.pickups.push(o);
}

export function updateView(s: SimState, view: GameView): void {
  const p = pools.get(view)!;
  const t = timeOf(s), dist = distAt(t), d = s.driver, g = s.gun;
  view.time = (s.tick - s.startTick) * C.DT;
  view.distance = dist - distAt(s.startTick * C.DT);
  view.speed = speedAt(t);
  // The gate spans 6 s centred on each minute.
  const k = Math.floor((t + 3) / 60);
  const inGate = k >= 1 && t < k * 60 + 3;
  const world = inGate ? k - 1 : Math.floor(t / 60);
  view.world = WORLDS[world % 4];
  view.nextWorld = WORLDS[(world + 1) % 4];
  view.worldBlend = inGate ? (t - (k * 60 - 3)) / 6 : 0;
  view.worldLoop = Math.floor(world / 4);
  view.intensity = Math.min(1, t / 300);
  const boss = bossAt(t);
  view.bossActive = boss >= 0 && !s.dead.has(MOTH_BASE + boss);

  const sk = view.skiff;
  sk.x = d.x; sk.y = d.y; sk.vy = d.vy; sk.lane = d.lane;
  sk.shield = d.shield; sk.shieldCooldown = d.shield > 0 ? C.SHIELD_COOLDOWN : d.cooldown; sk.mercy = d.mercy;
  const vg = view.gun;
  vg.yaw = g.yaw; vg.pitch = g.pitch; vg.firing = g.firing; vg.heat = g.heat;
  vg.locked = g.lockout > 0; vg.lockedTarget = g.target || null;
  view.hull = d.hull; view.cores = g.cores; view.harpoons = g.harpoons;
  view.power.magnet = d.magnet; view.power.overdrive = d.overdrive; view.power.doubleJump = d.doubleJump;
  view.score = scoreOf(s); view.combo = s.combo; view.comboTimer = s.comboT; view.over = s.over;
  view.enemies = s.enemies;

  view.obstacles.length = 0; view.pickups.length = 0; view.strikes.length = 0; view.harpoonsInFlight.length = 0;
  const rows = s.schedule.rows;
  for (let i = s.rowHead; i < rows.length; i++) {
    const row = rows[i];
    if (row.d - dist > C.VIEW_Z) break;
    for (let j = 0; j < row.cells.length; j++) {
      const c = row.cells[j];
      if (isEnemyCell(c) || s.gone.has(c.id)) continue;
      const z = cellZ(row, c, dist);
      if (z < -8) continue;
      const n = view.obstacles.length;
      const o = p.obstacles[n] ?? (p.obstacles[n] = { id: 0, kind: 'low', lane: 0, x: 0, z: 0 });
      o.id = c.id; o.kind = c.kind as ObstacleKind; o.lane = c.lane; o.x = c.x; o.z = z;
      view.obstacles.push(o);
    }
    for (let j = 0; j < row.strikes.length; j++) {
      const st = row.strikes[j];
      const impactTick = Math.round(st.impact * C.HZ);
      if (s.tick > impactTick || t < st.impact - st.warn || !strikeLive(s, st.shooter, st.impact, st.warn)) continue;
      const n = view.strikes.length;
      const o = p.strikes[n] ?? (p.strikes[n] = { id: 0, lane: 0, progress: 0, fromX: 0, fromY: 10, fromZ: 45 });
      o.id = st.id; o.lane = st.lane;
      o.progress = s.tick === impactTick ? 1 : Math.min(1, (t - (st.impact - st.warn)) / st.warn);
      o.fromX = 0; o.fromY = 10; o.fromZ = 45;
      for (let e = 0; e < s.enemies.length; e++) {
        const en = s.enemies[e];
        if (en.id === st.shooter) { o.fromX = en.x; o.fromY = en.y; o.fromZ = en.z; }
      }
      view.strikes.push(o);
    }
    const pk = row.pickup;
    if (pk && !s.gone.has(pk.id) && pk.d - dist > -8) addPickup(view, p, pk.id, pk.kind, pk.lane, pk.d - dist);
  }
  for (let i = 0; i < s.drops.length; i++) {
    const c = s.drops[i];
    if (!s.gone.has(c.id)) addPickup(view, p, c.id, 'core', c.lane, c.d - dist);
  }
  for (let i = 0; i < s.harpoons.length; i++) {
    const h = s.harpoons[i];
    const o = p.harpoons[i] ?? (p.harpoons[i] = { id: 0, x: 0, y: 0, z: 0 });
    o.id = h.id; o.x = h.x; o.y = h.y; o.z = h.z;
    view.harpoonsInFlight.push(o);
  }
}
