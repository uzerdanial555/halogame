/**
 * Fixed 60 Hz simulation. The world is a function of seed+tick; SimState holds only what
 * players have changed. `local` says which roles this peer is the authority for.
 * No allocation per step apart from rare event/message objects.
 */
import type { EnemyKind, EnemyView, GameEvent, Lane, LocalInput, PickupKind, WorldId } from '../contract';
import * as C from './constants';
import { rand } from './rng';
import { distAt, speedAt, warnAt } from './ramp';
import { bossAt, DROP_BASE, kiteAt, kiteEpochStart, KITE_BASE, MOTH_BASE, Schedule, type Cell, type Row } from './spawner';

export const WORLDS: readonly WorldId[] = ['salt', 'fungal', 'glass', 'mills'];

export interface Driver {
  lane: Lane; from: Lane; laneT: number; buffered: number;
  jumpT: number; jumpBase: number; jumpBuf: number; doubled: boolean;
  x: number; y: number; vy: number;
  shield: number; cooldown: number; mercy: number; hull: number;
  magnet: number; overdrive: number; doubleJump: number;
}
export interface Gun {
  yaw: number; pitch: number; firing: boolean; heat: number; lockout: number; fireCd: number;
  target: number; cores: number; harpoons: number;
}
export interface Drop { id: number; lane: Lane; d: number; }
export interface Harpoon { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; target: number; live: boolean; }

/** Discrete facts a peer must tell the other. All are safe to apply twice. */
export type SimMsg =
  | { k: 'kill'; id: number; kind: EnemyKind; x: number; y: number; z: number; lane: Lane; d: number; tick: number; drop: boolean }
  | { k: 'core'; id: number }
  | { k: 'gone'; id: number; smash: boolean }
  | { k: 'hit'; hull: number; tick: number }
  | { k: 'near'; tick: number }
  | { k: 'harpoon'; id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; target: number };

export interface SimOptions {
  solo?: boolean;
  startTime?: number;
  /** Skip collisions: used to observe the world untouched. */
  ghost?: boolean;
}

export interface SimState {
  seed: number; solo: boolean; ghost: boolean;
  tick: number; startTick: number;
  schedule: Schedule; rowHead: number;
  driver: Driver; gun: Gun;
  bonus: number; combo: number; comboT: number; kills: number; over: boolean;
  dead: Map<number, number>; damage: Map<number, number>; hurtAt: Map<number, number>;
  gone: Set<number>; counted: Set<number>;
  drops: Drop[]; harpoons: Harpoon[]; harpoonSeq: number;
  enemies: EnemyView[]; enemyPool: EnemyView[];
  events: GameEvent[]; out: SimMsg[];
  bossSeen: number; lastLaneTick: number;
}

export interface Authority { driver: boolean; gunner: boolean; }

export function createSim(seed: number, opts: SimOptions = {}): SimState {
  const solo = !!opts.solo;
  const startTick = Math.round((opts.startTime ?? 0) * C.HZ);
  const s: SimState = {
    seed: seed >>> 0, solo, ghost: !!opts.ghost,
    tick: startTick, startTick,
    schedule: new Schedule(seed >>> 0, solo), rowHead: 0,
    driver: {
      lane: 0, from: 0, laneT: 0, buffered: 0, jumpT: -1, jumpBase: 0, jumpBuf: 0, doubled: false,
      x: 0, y: 0, vy: 0, shield: 0, cooldown: 0, mercy: 0, hull: C.MAX_HULL,
      magnet: 0, overdrive: 0, doubleJump: 0,
    },
    gun: { yaw: 0, pitch: 0, firing: false, heat: 0, lockout: 0, fireCd: 0, target: 0, cores: 0, harpoons: 1 },
    bonus: 0, combo: 1, comboT: 0, kills: 0, over: false,
    dead: new Map(), damage: new Map(), hurtAt: new Map(), gone: new Set(), counted: new Set(),
    drops: [], harpoons: [], harpoonSeq: 1,
    enemies: [], enemyPool: [], events: [], out: [],
    bossSeen: -1, lastLaneTick: -999,
  };
  prepare(s);
  collectEnemies(s);
  return s;
}

export const timeOf = (s: SimState): number => s.tick * C.DT;
export const scoreOf = (s: SimState): number =>
  Math.floor((distAt(timeOf(s)) - distAt(s.startTick * C.DT)) * 10) + s.bonus;

function prepare(s: SimState): void {
  const t = timeOf(s);
  s.schedule.extend(t + C.VIEW_Z / speedAt(t) + 2);
  const rows = s.schedule.rows;
  // A run started mid-game (tests) gets a clear road for its first moments.
  const grace = s.startTick ? s.startTick * C.DT + 1.5 : 0;
  while (s.rowHead < rows.length && (rows[s.rowHead].t < t - 1.5 || rows[s.rowHead].t < grace)) s.rowHead++;
}

/** Metres ahead of the skiff. Rollers close faster than the road, haulers slower. */
export function cellZ(row: Row, c: Cell, dist: number): number {
  const z = row.d - dist;
  return c.kind === 'roller' ? z * 1.25 : c.kind === 'hauler' ? z * 0.7 : z;
}
export const isEnemyCell = (c: Cell): boolean => c.kind === 'scuttler' || c.kind === 'roller' || c.kind === 'hauler';

function pooled(s: SimState): EnemyView {
  const i = s.enemies.length;
  const e = s.enemyPool[i] ??
    (s.enemyPool[i] = { id: 0, kind: 'kite', x: 0, y: 0, z: 0, hp: 0, maxHp: 0, tell: 0, tellDir: 0, sinceHit: 999 });
  s.enemies.push(e);
  return e;
}

function addEnemy(s: SimState, id: number, kind: EnemyKind, x: number, y: number, z: number): EnemyView {
  const e = pooled(s);
  e.id = id; e.kind = kind; e.x = x; e.y = y; e.z = z;
  e.maxHp = C.HP[kind];
  e.hp = e.maxHp - (s.damage.get(id) ?? 0);
  e.tell = 0; e.tellDir = 0;
  const hurt = s.hurtAt.get(id);
  e.sinceHit = hurt === undefined ? 999 : (s.tick - hurt) * C.DT;
  return e;
}

function collectEnemies(s: SimState): void {
  s.enemies.length = 0;
  const t = timeOf(s), dist = distAt(t), speed = speedAt(t);
  const rows = s.schedule.rows;
  for (let i = s.rowHead; i < rows.length; i++) {
    const row = rows[i];
    if (row.d - dist > C.VIEW_Z) break;
    for (let j = 0; j < row.cells.length; j++) {
      const c = row.cells[j];
      if (!isEnemyCell(c) || s.dead.has(c.id)) continue;
      const z = cellZ(row, c, dist);
      if (z < -6 || z > C.VIEW_Z) continue;
      const tta = (row.d - dist) / speed;
      const hop = Math.max(0, Math.min(1, (1.4 - tta) / 0.4));
      const x = c.fromX + (c.x - c.fromX) * hop;
      const e = addEnemy(s, c.id, c.kind as EnemyKind, x, c.kind === 'hauler' ? 1.8 : 1, z);
      if (c.fromX !== c.x && tta < 2 && hop < 1) {
        e.tell = Math.max(0, Math.min(1, (2 - tta) / 0.6));
        e.tellDir = c.x > c.fromX ? 1 : -1;
      }
    }
  }
  for (let slot = 0; slot < 4; slot++) {
    const id = kiteAt(s.seed, s.solo, slot, t);
    if (!id || s.dead.has(id)) continue;
    const epoch = Math.floor((id - KITE_BASE) / 4);
    const age = t - kiteEpochStart(slot, epoch);
    const ph = rand(s.seed, id) * 6.283;
    const enter = Math.max(0, 1 - age / 1.5);
    const e = addEnemy(s, id, 'kite',
      (slot - 1.5) * 3.5 + Math.sin(t * 0.7 + ph) * 3, 8 + slot % 2 * 2.5 + Math.sin(t * 1.3 + ph),
      38 + slot * 6 + enter * 80);
    const next = nextStrike(s, id, t);
    if (next < 0.5) e.tell = 1 - next / 0.5;
  }
  const boss = bossAt(t);
  if (boss >= 0 && !s.dead.has(MOTH_BASE + boss)) {
    const e = addEnemy(s, MOTH_BASE + boss, 'moth', Math.sin(t * 0.4) * 4, 13 + Math.sin(t * 0.9), 55);
    const next = nextStrike(s, e.id, t);
    if (next < 0.5) e.tell = 1 - next / 0.5;
  }
}

/** Seconds until this shooter next starts a decal. */
function nextStrike(s: SimState, shooter: number, t: number): number {
  const rows = s.schedule.rows;
  for (let i = s.rowHead; i < rows.length && rows[i].t < t + 3; i++) {
    const st = rows[i].strikes;
    for (let j = 0; j < st.length; j++) {
      const start = st[j].impact - st[j].warn;
      if (st[j].shooter === shooter && start >= t) return start - t;
    }
  }
  return 999;
}

/** A strike is called off only if its shooter died before the decal started. */
export function strikeLive(s: SimState, shooter: number, impact: number, warn: number): boolean {
  const died = s.dead.get(shooter);
  return died === undefined || died * C.DT > impact - warn;
}

// ---------------------------------------------------------------- driver

export function moveDriver(s: SimState, d: Driver, input: LocalInput | null): void {
  if (d.shield > 0) {
    d.shield -= C.DT;
    if (d.shield <= 1e-9) { d.shield = 0; s.events.push({ type: 'shieldOff' }); }
  } else if (d.cooldown > 0) d.cooldown = Math.max(0, d.cooldown - C.DT);
  if (d.mercy > 0) d.mercy = Math.max(0, d.mercy - C.DT);
  if (d.magnet > 0) d.magnet = Math.max(0, d.magnet - C.DT);
  if (d.overdrive > 0) d.overdrive = Math.max(0, d.overdrive - C.DT);
  if (d.doubleJump > 0) d.doubleJump = Math.max(0, d.doubleJump - C.DT);

  if (input) {
    if (input.shield && d.shield <= 0 && d.cooldown <= 0) {
      d.shield = C.SHIELD_TIME; d.cooldown = C.SHIELD_COOLDOWN;
      s.events.push({ type: 'shieldOn' });
    }
    if (input.laneDelta) d.buffered = input.laneDelta;
    if (input.jump) d.jumpBuf = C.JUMP_BUFFER;
  }
  if (d.laneT === 0 && d.buffered) {
    const to = Math.max(-1, Math.min(1, d.lane + d.buffered)) as Lane;
    if (to !== d.lane) {
      d.from = d.lane; d.lane = to; d.laneT = C.LANE_TICKS; s.lastLaneTick = s.tick;
      s.events.push({ type: 'laneChange', dir: to > d.from ? 1 : -1 });
    }
    d.buffered = 0;
  }
  if (d.laneT > 0) d.laneT--;
  const p = 1 - d.laneT / C.LANE_TICKS;
  d.x = (d.from + (d.lane - d.from) * p * (2 - p)) * 4;

  if (d.jumpT >= 0 && ++d.jumpT >= C.JUMP_TICKS) {
    d.jumpT = -1; d.jumpBase = 0; d.doubled = false;
    s.events.push({ type: 'land' });
  }
  if (d.jumpBuf > 0) {
    const again = d.jumpT >= 0 && d.doubleJump > 0 && !d.doubled;
    if (d.jumpT < 0 || again) {
      d.doubled = again; d.jumpBase = again ? d.y : 0; d.jumpT = 0; d.jumpBuf = 0;
      s.events.push({ type: 'jump' });
    } else d.jumpBuf--;
  }
  const prevY = d.y;
  if (d.jumpT < 0) d.y = 0;
  else {
    const q = d.jumpT / C.JUMP_TICKS;
    d.y = 4 * C.JUMP_HEIGHT * q * (1 - q) + d.jumpBase * (1 - q);
  }
  d.vy = (d.y - prevY) * C.HZ;
}

function hurt(s: SimState): void {
  const d = s.driver;
  if (d.mercy > 0) return;
  d.hull--; d.mercy = C.MERCY;
  s.combo = 1; s.comboT = 0;
  s.events.push({ type: 'hullHit', hull: d.hull });
  s.out.push({ k: 'hit', hull: d.hull, tick: s.tick });
  if (d.hull <= 0) { s.over = true; s.events.push({ type: 'gameOver' }); }
}

function collect(s: SimState, id: number, kind: PickupKind, local: Authority): void {
  const d = s.driver;
  s.gone.add(id);
  s.events.push({ type: 'pickup', kind });
  if (kind === 'core') {
    // Cores belong to the gunner: count them here if that is us, else tell them.
    if (local.gunner) addCore(s); else s.out.push({ k: 'core', id });
    return;
  }
  s.out.push({ k: 'gone', id, smash: false });
  if (kind === 'magnet') d.magnet = 8;
  else if (kind === 'overdrive') d.overdrive = 6;
  else if (kind === 'doubleJump') d.doubleJump = 10;
  else if (kind === 'shield') { d.shield = C.SHIELD_TIME; s.events.push({ type: 'shieldOn' }); }
  else d.hull = Math.min(C.MAX_HULL, d.hull + 1);
}

function collide(s: SimState, local: Authority): void {
  const d = s.driver, t = timeOf(s), dist = distAt(t), prevDist = distAt(t - C.DT);
  const rows = s.schedule.rows;
  for (let i = s.rowHead; i < rows.length; i++) {
    const row = rows[i];
    if (row.d - dist > 40) break;
    for (let j = 0; j < row.cells.length; j++) {
      const c = row.cells[j];
      if (s.gone.has(c.id) || s.dead.has(c.id)) continue;
      const z = cellZ(row, c, dist);
      const wide = c.kind === 'hauler';
      const dx = Math.abs(d.x - c.x);
      if (cellZ(row, c, prevDist) >= 0 && z < 0) {
        // Just passed: a close shave after a late dodge or a jump.
        const dodged = s.tick - s.lastLaneTick < 24 && dx > 2.2 && dx < (wide ? 6.5 : 4.5);
        if (dodged || (dx < 2 && d.y > 0)) {
          s.events.push({ type: 'nearMiss' });
          s.out.push({ k: 'near', tick: s.tick });
          s.gun.heat = Math.max(0, s.gun.heat - 0.3);
        }
      }
      if (Math.abs(z) >= (wide ? 3 : 1.4) || dx >= (wide ? 4.2 : 2.2)) continue;
      if (d.y >= 1 && (c.kind === 'low' || c.kind === 'scuttler')) continue;
      if (d.shield > 0 && c.kind !== 'roller' && c.kind !== 'hauler') {
        s.events.push({ type: 'smash', x: c.x, y: 1, z });
        if (c.kind === 'scuttler') killEnemy(s, c.id, 'scuttler', c.x, 1, z, false, true);
        else { s.gone.add(c.id); s.out.push({ k: 'gone', id: c.id, smash: true }); }
        continue;
      }
      // Obstacles break on impact; rollers and haulers roll on.
      if (!isEnemyCell(c) && d.mercy <= 0) { s.gone.add(c.id); s.out.push({ k: 'gone', id: c.id, smash: true }); }
      hurt(s);
    }
    for (let j = 0; j < row.strikes.length; j++) {
      const st = row.strikes[j];
      if (s.tick !== Math.round(st.impact * C.HZ) || !strikeLive(s, st.shooter, st.impact, st.warn)) continue;
      if (Math.abs(d.x - st.lane * 4) < 2.2 && d.shield <= 0) hurt(s);
    }
    const p = row.pickup;
    if (p && !s.gone.has(p.id)) {
      const z = p.d - dist;
      if (Math.abs(z) < 1.6 && (d.magnet > 0 || Math.abs(d.x - p.lane * 4) < 2.2)) collect(s, p.id, p.kind, local);
    }
  }
  for (let i = s.drops.length - 1; i >= 0; i--) {
    const c = s.drops[i], z = c.d - dist;
    if (!s.gone.has(c.id) && Math.abs(z) < (d.magnet > 0 ? 6 : 1.6) && (d.magnet > 0 || Math.abs(d.x - c.lane * 4) < 2.2)) {
      collect(s, c.id, 'core', local);
    }
    if (z < -8 || s.gone.has(c.id)) s.drops.splice(i, 1);
  }
}

// ---------------------------------------------------------------- kills & score

function score(s: SimState, id: number, kind: EnemyKind): number {
  if (s.counted.has(id)) return 0;
  s.counted.add(id);
  const points = C.POINTS[kind] * s.combo;
  s.bonus += points; s.kills++;
  s.combo = Math.min(C.MAX_COMBO, s.combo + 1); s.comboT = C.COMBO_TIME;
  return points;
}

/** `ledger` is true where this peer owns the score (the driver's side). */
function killEnemy(s: SimState, id: number, kind: EnemyKind, x: number, y: number, z: number, drop: boolean, ledger: boolean): void {
  if (s.dead.has(id)) return;
  const lane = Math.max(-1, Math.min(1, Math.round(x / 4))) as Lane;
  const msg: SimMsg = { k: 'kill', id, kind, x, y, z, lane, d: distAt(timeOf(s)) + Math.max(12, z), tick: s.tick, drop };
  applyKill(s, msg, ledger);
  s.out.push(msg);
}

function applyKill(s: SimState, m: Extract<SimMsg, { k: 'kill' }>, ledger: boolean): void {
  const fresh = !s.dead.has(m.id);
  if (fresh) {
    s.dead.set(m.id, m.tick);
    if (m.drop) s.drops.push({ id: DROP_BASE + m.id, lane: m.lane, d: m.d });
  }
  const points = ledger ? score(s, m.id, m.kind) : C.POINTS[m.kind] * s.combo;
  if (fresh) {
    s.events.push({ type: 'explosion', x: m.x, y: m.y, z: m.z, big: m.kind === 'moth' || m.kind === 'hauler' });
    s.events.push({ type: 'kill', kind: m.kind, x: m.x, y: m.y, z: m.z, points });
  }
}

/** Apply a fact reported by the other peer. */
export function applyMsg(s: SimState, m: SimMsg, local: Authority): void {
  if (m.k === 'kill') applyKill(s, m, local.driver);
  else if (m.k === 'gone') {
    if (!s.gone.has(m.id)) {
      s.gone.add(m.id);
      if (m.smash) s.events.push({ type: 'smash', x: s.driver.x, y: 1, z: 0 });
    }
  } else if (m.k === 'core') {
    if (local.gunner && !s.counted.has(m.id)) {
      s.counted.add(m.id); s.gone.add(m.id);
      addCore(s);
      s.events.push({ type: 'pickup', kind: 'core' });
    }
  } else if (m.k === 'hit') {
    if (m.hull < s.driver.hull) {
      s.driver.hull = m.hull; s.combo = 1; s.comboT = 0;
      s.events.push({ type: 'hullHit', hull: m.hull });
    }
  } else if (m.k === 'near') s.gun.heat = Math.max(0, s.gun.heat - 0.3);
  else if (!s.harpoons.some((h) => h.id === m.id)) {
    s.harpoons.push({ id: m.id, x: m.x, y: m.y, z: m.z, vx: m.vx, vy: m.vy, vz: m.vz, age: 0, target: m.target, live: false });
    s.events.push({ type: 'harpoonFire' });
  }
}

function addCore(s: SimState): void {
  const g = s.gun;
  if (++g.cores < C.CORES_PER_HARPOON) return;
  if (g.harpoons >= C.MAX_HARPOONS) { g.cores = C.CORES_PER_HARPOON - 1; return; }
  g.cores = 0; g.harpoons++;
  s.events.push({ type: 'harpoonReady' });
}

// ---------------------------------------------------------------- gunner

let aimX = 0, aimY = 0, aimZ = 0, aimAngle = 0;

/** Smallest angle from the barrel to any weak point of e; leaves that point in aimX/Y/Z. */
function angleTo(s: SimState, e: EnemyView, fx: number, fy: number, fz: number): number {
  const n = e.kind === 'moth' ? C.LANTERN_X.length : 1;
  let best = 9;
  for (let i = 0; i < n; i++) {
    const px = e.x + (e.kind === 'moth' ? C.LANTERN_X[i] : 0);
    const dx = px - s.driver.x, dy = e.y - C.GUN_Y, dz = e.z - C.GUN_Z;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const a = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dy * fy + dz * fz) / len)));
    if (a < best) { best = a; aimX = px; aimY = e.y; aimZ = e.z; aimAngle = Math.atan(C.RADIUS[e.kind] / len); }
  }
  return best;
}

/** Aim assist with a sticky lock. Returns the target (its point left in aimX/Y/Z) or null. */
function acquire(s: SimState): EnemyView | null {
  const g = s.gun, cp = Math.cos(g.pitch);
  const fx = Math.sin(g.yaw) * cp, fy = Math.sin(g.pitch), fz = Math.cos(g.yaw) * cp;
  const cone = (s.solo ? 10 : 4) * Math.PI / 180;
  let best: EnemyView | null = null, bestA = 9, bx = 0, by = 0, bz = 0;
  for (let i = 0; i < s.enemies.length; i++) {
    const e = s.enemies[i];
    if (e.z < 2 || e.z > 120) continue;
    const a = angleTo(s, e, fx, fy, fz);
    const sticky = e.id === g.target;
    if (a > aimAngle + cone * (sticky ? 1.5 : 1)) continue;
    const rank = sticky ? a * 0.5 : a;
    if (rank < bestA) { bestA = rank; best = e; bx = aimX; by = aimY; bz = aimZ; }
  }
  aimX = bx; aimY = by; aimZ = bz;
  g.target = best ? best.id : 0;
  return best;
}

function damage(s: SimState, e: EnemyView, amount: number, ledger: boolean): void {
  if (s.dead.has(e.id)) return;
  const total = (s.damage.get(e.id) ?? 0) + amount;
  s.damage.set(e.id, total);
  s.hurtAt.set(e.id, s.tick);
  e.hp = e.maxHp - total; e.sinceHit = 0;
  if (e.hp <= 0) killEnemy(s, e.id, e.kind, e.x, e.y, e.z, true, ledger);
}

function fireGun(s: SimState, input: LocalInput | null, local: Authority): void {
  const g = s.gun;
  if (input) {
    g.yaw = input.aimYaw; g.pitch = input.aimPitch;
    g.firing = input.firing && g.lockout <= 0;
  }
  const od = s.driver.overdrive > 0;
  const target = acquire(s);
  if (local.gunner) {
    if (g.lockout > 0) {
      g.lockout = Math.max(0, g.lockout - C.DT);
      g.heat = g.lockout / C.LOCKOUT;
      g.firing = false;
    } else if (g.firing) {
      g.heat += C.DT / C.HEAT_SECONDS * (od ? 0.5 : 1);
      if (g.heat >= 1) { g.heat = 1; g.lockout = C.LOCKOUT; g.firing = false; s.events.push({ type: 'overheat' }); }
    } else g.heat = Math.max(0, g.heat - C.DT * 0.6);
  }
  if (g.fireCd > 0) g.fireCd--;
  if (g.firing && g.fireCd <= 0) {
    g.fireCd = od ? C.OVERDRIVE_TICKS : C.FIRE_TICKS;
    const cp = Math.cos(g.pitch);
    s.events.push(target
      ? { type: 'shot', tx: aimX, ty: aimY, tz: aimZ, hit: true }
      : { type: 'shot', tx: s.driver.x + Math.sin(g.yaw) * cp * 80, ty: C.GUN_Y + Math.sin(g.pitch) * 80, tz: C.GUN_Z + Math.cos(g.yaw) * cp * 80, hit: false });
    if (target && local.gunner) damage(s, target, 1, local.driver);
  }
  if (local.gunner && input?.harpoon && g.harpoons > 0) {
    g.harpoons--;
    const cp = Math.cos(g.pitch);
    let dx = Math.sin(g.yaw) * cp, dy = Math.sin(g.pitch), dz = Math.cos(g.yaw) * cp;
    if (target) {
      dx = aimX - s.driver.x; dy = aimY - C.GUN_Y; dz = aimZ - C.GUN_Z;
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      dx /= len; dy /= len; dz /= len;
    }
    const h: Harpoon = {
      id: s.tick * 4 + (s.harpoonSeq++ % 4), x: s.driver.x, y: C.GUN_Y, z: C.GUN_Z,
      vx: dx * C.HARPOON_SPEED, vy: dy * C.HARPOON_SPEED, vz: dz * C.HARPOON_SPEED,
      age: 0, target: target ? target.id : 0, live: true,
    };
    s.harpoons.push(h);
    s.events.push({ type: 'harpoonFire' });
    s.out.push({ k: 'harpoon', id: h.id, x: h.x, y: h.y, z: h.z, vx: h.vx, vy: h.vy, vz: h.vz, target: h.target });
  }
}

function findEnemy(s: SimState, id: number): EnemyView | null {
  for (let i = 0; i < s.enemies.length; i++) if (s.enemies[i].id === id) return s.enemies[i];
  return null;
}

function flyHarpoons(s: SimState, ledger: boolean): void {
  for (let i = s.harpoons.length - 1; i >= 0; i--) {
    const h = s.harpoons[i];
    const t = h.target ? findEnemy(s, h.target) : null;
    if (t) {
      // Steering at the moving target leads it for us.
      const dx = t.x - h.x, dy = t.y - h.y, dz = t.z - h.z;
      const k = C.HARPOON_SPEED / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1);
      h.vx = dx * k; h.vy = dy * k; h.vz = dz * k;
    }
    h.x += h.vx * C.DT; h.y += h.vy * C.DT; h.z += h.vz * C.DT;
    h.age += C.DT;
    let boom = h.y <= 0 || h.age > 2;
    for (let j = 0; j < s.enemies.length && !boom; j++) {
      const e = s.enemies[j];
      boom = Math.hypot(e.x - h.x, e.y - h.y, e.z - h.z) < (e.kind === 'moth' ? 5 : C.RADIUS[e.kind] + 1);
    }
    if (!boom) continue;
    s.events.push({ type: 'explosion', x: h.x, y: h.y, z: h.z, big: true });
    if (h.live) {
      for (let j = 0; j < s.enemies.length; j++) {
        const e = s.enemies[j];
        const reach = C.BLAST_RADIUS + (e.kind === 'moth' ? 4 : 0);
        if (Math.hypot(e.x - h.x, e.y - h.y, e.z - h.z) < reach) damage(s, e, C.HARPOON_DAMAGE, ledger);
      }
    }
    s.harpoons.splice(i, 1);
  }
}

// ---------------------------------------------------------------- step

function worldEvents(s: SimState): void {
  const t = timeOf(s);
  if (s.tick % (60 * C.HZ) === 3 * C.HZ && s.tick > 60 * C.HZ) {
    s.events.push({ type: 'worldChange', world: WORLDS[Math.floor(t / 60) % 4] });
  }
  const boss = bossAt(t);
  if (boss > s.bossSeen) { s.bossSeen = boss; s.events.push({ type: 'bossSpawn' }); }
  const rows = s.schedule.rows, warn = warnAt(t);
  for (let i = s.rowHead; i < rows.length && rows[i].t < t + warn + 1; i++) {
    const st = rows[i].strikes;
    for (let j = 0; j < st.length; j++) {
      if (!strikeLive(s, st[j].shooter, st[j].impact, st[j].warn)) continue;
      if (s.tick === Math.ceil((st[j].impact - st[j].warn) * C.HZ)) s.events.push({ type: 'strikeWarn', lane: st[j].lane });
      if (s.tick === Math.round(st[j].impact * C.HZ)) s.events.push({ type: 'strikeImpact', lane: st[j].lane });
    }
  }
}

/** Advance one tick. Inputs are ignored for roles this peer does not own. */
export function step(
  s: SimState, driverIn: LocalInput | null, gunnerIn: LocalInput | null,
  local: Authority = BOTH,
): void {
  if (s.over) return;
  s.tick++;
  prepare(s);
  moveDriver(s, s.driver, local.driver ? driverIn : null);
  if (local.driver && s.comboT > 0) {
    s.comboT -= C.DT;
    if (s.comboT <= 0) { s.comboT = 0; s.combo = 1; }
  }
  collectEnemies(s);
  worldEvents(s);
  fireGun(s, local.gunner ? gunnerIn : null, local);
  flyHarpoons(s, local.driver);
  if (local.driver && !s.ghost) collide(s, local);
  // Drop anything that died this tick from the live list.
  for (let i = 0; i < s.enemies.length; i++) {
    if (s.dead.has(s.enemies[i].id)) { collectEnemies(s); break; }
  }
}
const BOTH: Authority = { driver: true, gunner: true };

export function refresh(s: SimState): void { prepare(s); collectEnemies(s); }
