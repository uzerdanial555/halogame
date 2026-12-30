/** Writes SimState into a pooled GameView. No allocation once the pools are warm. */
import type { GameView, ObstacleKind, ObstacleView, PickupKind, PickupView, StrikeView, HarpoonView } from '../contract';
import * as C from './constants';
import { distAt, speedAt } from './ramp';
import { MOTH_BASE } from './spawner';
import { bossAt, liftAt, WORLDS } from './worlds';
import { cellZ, isEnemyCell, scoreOf, strikeLive, timeOf, type SimState } from './sim';

interface Pools { obstacles: ObstacleView[]; pickups: PickupView[]; strikes: StrikeView[]; harpoons: HarpoonView[]; }
const pools = new WeakMap<GameView, Pools>();

export function createView(): GameView {
  const view: GameView = {
    time: 0, distance: 0, speed: 0, world: 'salt', nextWorld: 'salt', worldBlend: 0, worldLoop: 0,
    intensity: 0, bossActive: false, lift: 0,
    skiff: { x: 0, y: 0, vy: 0, vx: 0, shield: 0, shieldCooldown: 0, mercy: 0 },
    gun: { yaw: 0, pitch: 0, firing: false, heat: 0, lockedTarget: null },
    hull: C.MAX_HULL, maxHull: C.MAX_HULL, sinceHurt: 999, healing: false, swarm: 0, wave: 0, cores: 0, harpoons: 0,
    power: { magnet: 0, overdrive: 0, doubleJump: 0 },
    score: 0, combo: 1, comboTimer: 0, over: false,
    obstacles: [], enemies: [], pickups: [], strikes: [], rockets: [], bolts: [], harpoonsInFlight: [],
  };
  pools.set(view, { obstacles: [], pickups: [], strikes: [], harpoons: [] });
  return view;
}

function addPickup(view: GameView, p: Pools, id: number, kind: PickupKind, x: number, z: number): void {
  const i = view.pickups.length;
  const o = p.pickups[i] ?? (p.pickups[i] = { id: 0, kind: 'core', x: 0, y: 1, z: 0 });
  o.id = id; o.kind = kind; o.x = x; o.z = z;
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
  view.world = WORLDS[world % WORLDS.length];
  view.nextWorld = WORLDS[(world + 1) % WORLDS.length];
  view.worldBlend = inGate ? (t - (k * 60 - 3)) / 6 : 0;
  view.worldLoop = Math.floor(world / WORLDS.length);
  view.lift = liftAt(t);
  view.intensity = Math.min(1, t / 300);
  const boss = bossAt(t);
  view.bossActive = boss >= 0 && !s.dead.has(MOTH_BASE + boss);

  const sk = view.skiff;
  sk.x = d.x; sk.y = d.y; sk.vy = d.vy; sk.vx = d.vx;
  sk.shield = d.shield; sk.shieldCooldown = d.shield > 0 ? C.SHIELD_COOLDOWN : d.cooldown; sk.mercy = d.mercy;
  const vg = view.gun;
  vg.yaw = g.yaw; vg.pitch = g.pitch; vg.firing = g.firing; vg.heat = g.heat;
  vg.lockedTarget = g.target || null;
  view.hull = d.hull;
  view.sinceHurt = d.calm * C.DT;
  view.healing = d.calm > C.HEAL_DELAY_TICKS && d.hull > 0 && d.hull < C.MAX_HULL;
  const w = s.noSwarm ? null : s.schedule.swarm.waveAt(t);
  view.wave = w ? w.wave : s.tick < 3 * C.HZ ? 0 : view.wave;
  // 0 in a lull, climbing through the build to 1 at the peak, and back as it thins.
  view.swarm = !w || t < w.build ? 0 : t < w.peak ? (t - w.build) / (w.peak - w.build) : t < w.thin ? 1 : (w.end - t) / (w.end - w.thin);
  view.bolts = s.bolts;
  view.cores = g.cores; view.harpoons = g.harpoons;
  view.power.magnet = d.magnet; view.power.overdrive = d.overdrive; view.power.doubleJump = d.doubleJump;
  view.score = scoreOf(s); view.combo = s.combo; view.comboTimer = s.comboT; view.over = s.over;
  view.enemies = s.enemies; view.rockets = s.rockets;

  view.obstacles.length = 0; view.pickups.length = 0; view.strikes.length = 0; view.harpoonsInFlight.length = 0;
  const rows = s.schedule.rows;
  for (let i = s.rowHead; i < rows.length; i++) {
    const row = rows[i];
    if (row.d - dist > C.VIEW_Z) break;
    for (let j = 0; j < row.cells.length; j++) {
      const c = row.cells[j];
      if (isEnemyCell(c) || s.gone.has(c.id)) continue;
      const z = cellZ(row, c, dist);
      if (z + row.span < -8) continue;
      const n = view.obstacles.length;
      const o = p.obstacles[n] ?? (p.obstacles[n] = { id: 0, kind: 'low', width: 0, x: 0, z: 0, length: 0, open: 0, group: 0, air: false });
      o.id = c.id; o.kind = c.kind as ObstacleKind; o.width = c.width; o.x = c.x; o.z = z;
      o.length = row.span;
      o.air = row.air;
      o.open = row.span ? Math.max(0, Math.min(1, (t - (row.t - C.CHASM_OPEN_AT)) / C.CHASM_OPEN_TIME)) : 0;
      o.group = row.span ? row.index * 8 + 3 : 0;
      view.obstacles.push(o);
    }
    for (let j = 0; j < row.strikes.length; j++) {
      const st = row.strikes[j];
      const impactTick = Math.round(st.impact * C.HZ);
      if (s.tick > impactTick || t < st.impact - st.warn || !strikeLive(s, st.shooter, st.impact, st.warn)) continue;
      const n = view.strikes.length;
      const o = p.strikes[n] ?? (p.strikes[n] = { id: 0, x: 0, width: 0, progress: 0, fromX: 0, fromY: 10, fromZ: 45 });
      o.id = st.id; o.x = st.x; o.width = st.width;
      o.progress = s.tick === impactTick ? 1 : Math.min(1, (t - (st.impact - st.warn)) / st.warn);
      o.fromX = 0; o.fromY = 10; o.fromZ = 45;
      for (let e = 0; e < s.enemies.length; e++) {
        const en = s.enemies[e];
        if (en.id === st.shooter) { o.fromX = en.x; o.fromY = en.y; o.fromZ = en.z; }
      }
      view.strikes.push(o);
    }
    const pk = row.pickup;
    if (pk && !s.gone.has(pk.id) && pk.d - dist > -8) addPickup(view, p, pk.id, pk.kind, pk.x, pk.d - dist);
  }
  for (let i = 0; i < s.drops.length; i++) {
    const c = s.drops[i];
    if (!s.gone.has(c.id)) addPickup(view, p, c.id, 'core', c.x, c.d - dist);
  }
  for (let i = 0; i < s.harpoons.length; i++) {
    const h = s.harpoons[i];
    const o = p.harpoons[i] ?? (p.harpoons[i] = { id: 0, x: 0, y: 0, z: 0 });
    o.id = h.id; o.x = h.x; o.y = h.y; o.z = h.z;
    view.harpoonsInFlight.push(o);
  }
}
