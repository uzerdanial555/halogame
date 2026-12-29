/**
 * Fixed 60 Hz simulation. The world is a function of seed+tick; SimState holds only what
 * players have changed. `local` says which roles this peer is the authority for.
 * No allocation per step apart from rare event/message objects.
 */
import { TRUCK_HALF_WIDTH, type EnemyKind, type EnemyView, type GameEvent, type LocalInput, type PickupKind, type RocketView } from '../contract';
import * as C from './constants';
import { rand } from './rng';
import { distAt, speedAt, warnAt } from './ramp';
import { DROP_BASE, kiteAt, kiteEpochStart, KITE_BASE, KITE_SLOTS, MOTH_BASE, Schedule, type Cell, type Row } from './spawner';
import { bossAt, CRASH_AT, GATE, gateIntoSky, gateOutOfSky, WORLDS } from './worlds';

export interface Driver {
  x: number; vx: number; steer: number; swerve: number;
  jumpT: number; jumpBase: number; jumpBuf: number; doubled: boolean;
  y: number; vy: number;
  shield: number; cooldown: number; mercy: number; hull: number; near: number;
  magnet: number; overdrive: number; doubleJump: number;
}
export interface Gun {
  yaw: number; pitch: number; firing: boolean; heat: number; fireCd: number;
  target: number; cores: number; harpoons: number;
}
export interface Drop { id: number; x: number; d: number; }
export interface Harpoon { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; target: number; live: boolean; }

/** Discrete facts a peer must tell the other. All are safe to apply twice. */
export type SimMsg =
  | { k: 'kill'; id: number; kind: EnemyKind; x: number; y: number; z: number; d: number; tick: number; drop: boolean }
  | { k: 'down'; id: number; x: number; y: number; z: number; tick: number }
  | { k: 'core'; id: number }
  | { k: 'gone'; id: number; smash: boolean }
  | { k: 'hit'; hull: number; tick: number }
  | { k: 'lava'; group: number }
  | { k: 'clear'; group: number }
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
  rockets: RocketView[]; rocketPool: RocketView[];
  events: GameEvent[]; out: SimMsg[];
  bossSeen: number;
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
      x: 0, vx: 0, steer: 0, swerve: 0, jumpT: -1, jumpBase: 0, jumpBuf: 0, doubled: false, y: 0, vy: 0,
      shield: 0, cooldown: 0, mercy: 0, hull: C.MAX_HULL, near: 0, magnet: 0, overdrive: 0, doubleJump: 0,
    },
    gun: { yaw: 0, pitch: 0, firing: false, heat: 0, fireCd: 0, target: 0, cores: 0, harpoons: 1 },
    bonus: 0, combo: 1, comboT: 0, kills: 0, over: false,
    dead: new Map(), damage: new Map(), hurtAt: new Map(), gone: new Set(), counted: new Set(),
    drops: [], harpoons: [], harpoonSeq: 1,
    enemies: [], enemyPool: [], rockets: [], rocketPool: [], events: [], out: [],
    bossSeen: -1,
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
    (s.enemyPool[i] = { id: 0, kind: 'kite', x: 0, y: 0, z: 0, hp: 0, maxHp: 0, tell: 0, tellDir: 0, sinceHit: 999, air: false });
  s.enemies.push(e);
  return e;
}

function addEnemy(s: SimState, id: number, kind: EnemyKind, x: number, y: number, z: number): EnemyView {
  const e = pooled(s);
  e.id = id; e.kind = kind; e.x = x; e.y = y; e.z = z;
  e.maxHp = C.HP[kind];
  e.hp = e.maxHp - (s.damage.get(id) ?? 0);
  e.tell = 0; e.tellDir = 0; e.air = false;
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
      const e = addEnemy(s, c.id, c.kind as EnemyKind, x, (c.kind === 'hauler' ? 1.8 : 1) + leap(s, c.x, c.width, dist + z), z);
      e.air = row.air;
      if (c.fromX !== c.x && tta < 2 && hop < 1) {
        e.tell = Math.max(0, Math.min(1, (2 - tta) / 0.6));
        e.tellDir = c.x > c.fromX ? 1 : -1;
      }
    }
  }
  for (let slot = 0; slot < KITE_SLOTS; slot++) {
    const id = kiteAt(s.seed, s.solo, slot, t);
    if (!id || s.dead.has(id)) continue;
    const epoch = Math.floor((id - KITE_BASE) / 8);
    const age = t - kiteEpochStart(slot, epoch);
    const ph = rand(s.seed, id) * 6.283;
    const enter = Math.max(0, 1 - age / 1.5);
    const e = addEnemy(s, id, 'kite',
      (slot - 1.5) * 3.5 + Math.sin(t * 0.7 + ph) * 3, 8 + slot % 2 * 2.5 + Math.sin(t * 1.3 + ph),
      38 + slot * 6 + enter * 80);
    const next = nextStrike(s, id, t);
    if (next < 0.5) e.tell = 1 - next / 0.5;
  }
  collectRockets(s, t);
  const boss = bossAt(t);
  if (boss >= 0 && !s.dead.has(MOTH_BASE + boss)) {
    const e = addEnemy(s, MOTH_BASE + boss, 'moth', Math.sin(t * 0.4) * 4, 13 + Math.sin(t * 0.9), 55);
    const next = nextStrike(s, e.id, t);
    if (next < 0.5) e.tell = 1 - next / 0.5;
  }
}

function collectRockets(s: SimState, t: number): void {
  s.rockets.length = 0;
  const rows = s.schedule.rows;
  for (let i = s.rowHead; i < rows.length && rows[i].t < t + C.ROCKET_FLIGHT; i++) {
    const list = rows[i].rockets;
    for (let j = 0; j < list.length; j++) {
      const r = list[j];
      const launch = r.impact - C.ROCKET_FLIGHT;
      if (s.tick > Math.round(r.impact * C.HZ) || t < launch || s.dead.has(r.id) || !strikeLive(s, r.shooter, r.impact, C.ROCKET_FLIGHT)) continue;
      const n = s.rockets.length;
      const o = s.rocketPool[n] ?? (s.rocketPool[n] = { id: 0, x: 0, y: 0, z: 0, targetX: 0, radius: C.ROCKET_RADIUS, progress: 0, sinceHit: 999 });
      const p = s.tick === Math.round(r.impact * C.HZ) ? 1 : Math.min(1, (t - launch) / C.ROCKET_FLIGHT);
      o.id = r.id; o.targetX = r.targetX; o.progress = p;
      o.x = r.fromX + (r.targetX - r.fromX) * p;
      o.y = r.fromY * (1 - p) + 0.5 + 3 * Math.sin(Math.PI * p);
      o.z = r.fromZ * (1 - p);
      const hurt = s.hurtAt.get(r.id);
      o.sinceHit = hurt === undefined ? 999 : (s.tick - hurt) * C.DT;
      s.rockets.push(o);
    }
  }
}

/** Rollers and haulers move along the road, so they jump any break they cross. */
function leap(s: SimState, x: number, width: number, at: number): number {
  const rows = s.schedule.rows;
  for (let i = s.rowHead; i < rows.length && rows[i].d - 6 < at; i++) {
    const row = rows[i];
    if (!row.span || at > row.d + row.span + 6) continue;
    for (let j = 0; j < row.cells.length; j++) {
      if (Math.abs(row.cells[j].x - x) < (row.cells[j].width + width) / 2) return 3 * Math.sin(Math.PI * (at - row.d + 6) / (row.span + 12));
    }
  }
  return 0;
}

/** Loot never comes to rest inside a chasm. */
function solidGround(s: SimState, x: number, at: number): number {
  const rows = s.schedule.rows;
  for (let i = s.rowHead; i < rows.length; i++) {
    const row = rows[i];
    if (row.span && at > row.d - 3 && at < row.d + row.span + 3 && row.cells.some((c) => Math.abs(c.x - x) < c.width / 2 + 1)) return row.d + row.span + 4;
  }
  return at;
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
    d.steer = Math.max(-1, Math.min(1, input.steer || 0));
    if (input.jump) d.jumpBuf = C.JUMP_BUFFER;
  }
  // With no input of our own (the partner's truck) the last steer is held.
  const air = d.jumpT >= 0;
  const want = d.steer * (air ? C.AIR_SPEED : C.STEER_SPEED);
  const change = (air ? C.AIR_ACCEL : C.STEER_ACCEL) * C.DT;
  d.vx += Math.max(-change, Math.min(change, want - d.vx));
  // Soft shoulder: the closer to the edge, the slower the truck may approach it.
  d.vx = Math.max(-(C.X_MAX + d.x) * 14, Math.min((C.X_MAX - d.x) * 14, d.vx));
  d.x = Math.max(-C.X_MAX, Math.min(C.X_MAX, d.x + d.vx * C.DT));
  const lean = d.vx > 6 ? 1 : d.vx < -6 ? -1 : 0;
  if (lean && lean !== d.swerve) s.events.push({ type: 'swerve', dir: lean });
  if (lean || Math.abs(d.vx) < 2) d.swerve = lean;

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
  d.hull--; d.mercy = C.MERCY; d.near = 0;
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

/** Whether the truck at x touches something of this half-width at cx. */
const overlaps = (x: number, cx: number, half: number): boolean => Math.abs(x - cx) < half + TRUCK_HALF_WIDTH;

/** Three close shaves without a scratch earn a core. */
function shave(s: SimState, local: Authority): void {
  s.events.push({ type: 'nearMiss' });
  if (++s.driver.near < C.NEAR_PER_CORE) return;
  s.driver.near = 0;
  const id = DROP_BASE * 3 + s.tick;
  if (local.gunner) { addCore(s); s.events.push({ type: 'pickup', kind: 'core' }); } else s.out.push({ k: 'core', id });
}

/** Falling in costs a pip once per break, whatever the shield says; the blast throws the truck on. */
function crossChasm(s: SimState, row: Row, dist: number, prevDist: number): void {
  const d = s.driver, near = row.d, far = row.d + row.span;
  if (dist < near || prevDist >= far) return;
  const group = row.index * 8 + 3;
  if (s.gone.has(group)) return;
  let over = false;
  for (let j = 0; j < row.cells.length; j++) over ||= overlaps(d.x, row.cells[j].x, row.cells[j].width / 2);
  if (!over) return;
  if (dist >= far) {
    // Never having fallen, we are across (even if the wheels touched down on this very tick).
    s.gone.add(group);
    s.events.push({ type: 'chasmClear' });
    s.out.push({ k: 'clear', group });
  } else if (d.jumpT < 0) {
    s.gone.add(group);
    d.jumpT = 0; d.jumpBase = 0; d.jumpBuf = 0; d.doubled = true;
    s.events.push({ type: 'lavaHit' });
    s.out.push({ k: 'lava', group });
    hurt(s);
  }
}

function collide(s: SimState, local: Authority): void {
  const d = s.driver, t = timeOf(s), dist = distAt(t), prevDist = distAt(t - C.DT);
  const rows = s.schedule.rows;
  for (let i = s.rowHead; i < rows.length; i++) {
    const row = rows[i];
    if (row.d - dist > 40) break;
    if (row.span) crossChasm(s, row, dist, prevDist);
    for (let j = 0; j < row.cells.length; j++) {
      const c = row.cells[j];
      if (c.kind === 'chasm' || s.gone.has(c.id) || s.dead.has(c.id)) continue;
      const z = cellZ(row, c, dist);
      const wide = c.kind === 'hauler';
      if (cellZ(row, c, prevDist) >= 0 && z < 0) {
        const gap = Math.abs(d.x - c.x) - c.width / 2 - TRUCK_HALF_WIDTH;
        if (gap >= 0 && gap < C.NEAR_GAP) shave(s, local);
      }
      if (Math.abs(z) >= (wide ? 3 : 1.4) || !overlaps(d.x, c.x, c.width / 2)) continue;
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
      if (overlaps(d.x, st.x, st.width / 2) && d.shield <= 0) hurt(s);
    }
    for (let j = 0; j < row.rockets.length; j++) {
      const r = row.rockets[j];
      if (s.tick !== Math.round(r.impact * C.HZ) || s.dead.has(r.id) || !strikeLive(s, r.shooter, r.impact, C.ROCKET_FLIGHT)) continue;
      if (overlaps(d.x, r.targetX, C.ROCKET_RADIUS) && d.shield <= 0) hurt(s);
    }
    const p = row.pickup;
    if (p && !s.gone.has(p.id)) {
      const z = p.d - dist;
      if (Math.abs(z) < 1.6 && (d.magnet > 0 || overlaps(d.x, p.x, 0.6))) collect(s, p.id, p.kind, local);
    }
  }
  for (let i = s.drops.length - 1; i >= 0; i--) {
    const c = s.drops[i], z = c.d - dist;
    if (!s.gone.has(c.id) && Math.abs(z) < (d.magnet > 0 ? 6 : 1.6) && (d.magnet > 0 || overlaps(d.x, c.x, 0.6))) {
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
  const cx = Math.max(-C.X_MAX, Math.min(C.X_MAX, x));
  const msg: SimMsg = { k: 'kill', id, kind, x, y, z, d: solidGround(s, cx, distAt(timeOf(s)) + Math.max(12, z)), tick: s.tick, drop };
  applyKill(s, msg, ledger);
  s.out.push(msg);
}

/** A rocket shot out of the air. */
function downRocket(s: SimState, m: Extract<SimMsg, { k: 'down' }>): void {
  if (s.dead.has(m.id)) return;
  s.dead.set(m.id, m.tick);
  s.events.push({ type: 'rocketDown', x: m.x, y: m.y, z: m.z });
  s.events.push({ type: 'explosion', x: m.x, y: m.y, z: m.z, big: false });
}

function applyKill(s: SimState, m: Extract<SimMsg, { k: 'kill' }>, ledger: boolean): void {
  const fresh = !s.dead.has(m.id);
  if (fresh) {
    s.dead.set(m.id, m.tick);
    if (m.drop) s.drops.push({ id: DROP_BASE + m.id, x: Math.max(-C.X_MAX, Math.min(C.X_MAX, m.x)), d: m.d });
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
  else if (m.k === 'down') downRocket(s, m);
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
  } else if (m.k === 'lava' || m.k === 'clear') {
    if (!s.gone.has(m.group)) {
      s.gone.add(m.group);
      s.events.push({ type: m.k === 'lava' ? 'lavaHit' : 'chasmClear' });
    }
  } else if (!s.harpoons.some((h) => h.id === m.id)) {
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

/** Angle from the barrel to a point; leaves the point in aimX/Y/Z. */
function angleAt(s: SimState, px: number, py: number, pz: number, radius: number, fx: number, fy: number, fz: number): number {
  const dx = px - s.driver.x, dy = py - C.GUN_Y, dz = pz - C.GUN_Z;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  aimX = px; aimY = py; aimZ = pz; aimAngle = Math.atan(radius / len);
  return Math.acos(Math.max(-1, Math.min(1, (dx * fx + dy * fy + dz * fz) / len)));
}

const shootable = (r: RocketView): boolean => r.z >= 2 && (1 - r.progress) * C.ROCKET_FLIGHT > C.ROCKET_COMMIT;

/** Aim assist with a sticky lock. Returns the target id (its point left in aimX/Y/Z) or 0. */
function acquire(s: SimState): number {
  const g = s.gun, cp = Math.cos(g.pitch);
  const fx = Math.sin(g.yaw) * cp, fy = Math.sin(g.pitch), fz = Math.cos(g.yaw) * cp;
  const cone = (s.solo ? 10 : 4) * Math.PI / 180;
  let best = 0, bestA = 9, bx = 0, by = 0, bz = 0;
  const consider = (id: number, a: number, weight: number): void => {
    const sticky = id === g.target;
    if (a > aimAngle + cone * (sticky ? 1.5 : 1)) return;
    const rank = a * weight * (sticky ? 0.5 : 1);
    if (rank < bestA) { bestA = rank; best = id; bx = aimX; by = aimY; bz = aimZ; }
  };
  for (let i = 0; i < s.enemies.length; i++) {
    const e = s.enemies[i];
    if (e.z < 2 || e.z > 120) continue;
    if (e.kind !== 'moth') consider(e.id, angleAt(s, e.x, e.y, e.z, C.RADIUS[e.kind], fx, fy, fz), 1);
    else for (let j = 0; j < C.LANTERN_X.length; j++) consider(e.id, angleAt(s, e.x + C.LANTERN_X[j], e.y, e.z, C.RADIUS.moth, fx, fy, fz), 1);
  }
  // Rockets get first call on the lock.
  for (let i = 0; i < s.rockets.length; i++) {
    const r = s.rockets[i];
    if (shootable(r)) consider(r.id, angleAt(s, r.x, r.y, r.z, 1.1, fx, fy, fz), 0.6);
  }
  aimX = bx; aimY = by; aimZ = bz;
  g.target = best;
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

function damageRocket(s: SimState, r: RocketView, amount: number): void {
  if (s.dead.has(r.id)) return;
  const total = (s.damage.get(r.id) ?? 0) + amount;
  s.damage.set(r.id, total);
  s.hurtAt.set(r.id, s.tick);
  r.sinceHit = 0;
  if (total < C.ROCKET_HITS) return;
  const m: SimMsg = { k: 'down', id: r.id, x: r.x, y: r.y, z: r.z, tick: s.tick };
  downRocket(s, m);
  s.out.push(m);
}

/** The gun never overheats: `heat` is only the glow of the barrels. */
function fireGun(s: SimState, input: LocalInput | null, local: Authority): void {
  const g = s.gun;
  if (input) {
    g.yaw = input.aimYaw; g.pitch = input.aimPitch;
    g.firing = input.firing;
  }
  const od = s.driver.overdrive > 0;
  const target = acquire(s);
  g.heat = g.firing ? Math.min(1, g.heat + C.DT / 3) : Math.max(0, g.heat - C.DT / 1.5);
  if (g.fireCd > 0) g.fireCd--;
  if (g.firing && g.fireCd <= 0) {
    g.fireCd = od ? C.OVERDRIVE_TICKS : C.FIRE_TICKS;
    const cp = Math.cos(g.pitch);
    s.events.push(target
      ? { type: 'shot', tx: aimX, ty: aimY, tz: aimZ, hit: true }
      : { type: 'shot', tx: s.driver.x + Math.sin(g.yaw) * cp * 80, ty: C.GUN_Y + Math.sin(g.pitch) * 80, tz: C.GUN_Z + Math.cos(g.yaw) * cp * 80, hit: false });
    if (target && local.gunner) {
      const e = findEnemy(s, target);
      if (e) damage(s, e, 1, local.driver);
      else { const r = findRocket(s, target); if (r) damageRocket(s, r, 1); }
    }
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
      age: 0, target, live: true,
    };
    s.harpoons.push(h);
    s.events.push({ type: 'harpoonFire' });
    s.out.push({ k: 'harpoon', id: h.id, x: h.x, y: h.y, z: h.z, vx: h.vx, vy: h.vy, vz: h.vz, target: h.target });
  }
}

function findRocket(s: SimState, id: number): RocketView | null {
  for (let i = 0; i < s.rockets.length; i++) if (s.rockets[i].id === id) return s.rockets[i];
  return null;
}

function findEnemy(s: SimState, id: number): EnemyView | null {
  for (let i = 0; i < s.enemies.length; i++) if (s.enemies[i].id === id) return s.enemies[i];
  return null;
}

function flyHarpoons(s: SimState, ledger: boolean): void {
  for (let i = s.harpoons.length - 1; i >= 0; i--) {
    const h = s.harpoons[i];
    const t = h.target ? findEnemy(s, h.target) ?? findRocket(s, h.target) : null;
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
    for (let j = 0; j < s.rockets.length && !boom; j++) {
      const r = s.rockets[j];
      boom = Math.hypot(r.x - h.x, r.y - h.y, r.z - h.z) < 2;
    }
    if (!boom) continue;
    s.events.push({ type: 'explosion', x: h.x, y: h.y, z: h.z, big: true });
    if (h.live) {
      for (let j = 0; j < s.enemies.length; j++) {
        const e = s.enemies[j];
        const reach = C.BLAST_RADIUS + (e.kind === 'moth' ? 4 : 0);
        if (Math.hypot(e.x - h.x, e.y - h.y, e.z - h.z) < reach) damage(s, e, C.HARPOON_DAMAGE, ledger);
      }
      for (let j = 0; j < s.rockets.length; j++) {
        const r = s.rockets[j];
        if (Math.hypot(r.x - h.x, r.y - h.y, r.z - h.z) < C.BLAST_RADIUS && shootable(r)) damageRocket(s, r, C.ROCKET_HITS);
      }
    }
    s.harpoons.splice(i, 1);
  }
}

// ---------------------------------------------------------------- step

function worldEvents(s: SimState): void {
  const t = timeOf(s);
  if (s.tick % (60 * C.HZ) === GATE * C.HZ && s.tick > 60 * C.HZ) {
    s.events.push({ type: 'worldChange', world: WORLDS[Math.floor(t / 60) % WORLDS.length] });
  }
  const k = Math.round(t / 60), off = s.tick - k * 60 * C.HZ;
  if (off === -GATE * C.HZ) {
    if (gateIntoSky(k)) s.events.push({ type: 'hookOn' });
    else if (gateOutOfSky(k)) s.events.push({ type: 'heliDown' });
  } else if (off === CRASH_AT * C.HZ && gateOutOfSky(k)) s.events.push({ type: 'crashLand' });
  const boss = bossAt(t);
  if (boss > s.bossSeen) { s.bossSeen = boss; s.events.push({ type: 'bossSpawn' }); }
  const rows = s.schedule.rows, warn = warnAt(t);
  for (let i = s.rowHead; i < rows.length && rows[i].t < t + Math.max(warn, C.CHASM_WARN, C.ROCKET_FLIGHT) + 1; i++) {
    const row = rows[i];
    if (row.span && s.tick === Math.floor((row.t - C.CHASM_WARN) * C.HZ)) {
      let wide = 0;
      for (let j = 0; j < row.cells.length; j++) wide += row.cells[j].width;
      s.events.push({ type: 'quakeWarn', lanes: Math.max(1, Math.round(wide / 4)) });
    }
    const st = row.strikes;
    for (let j = 0; j < st.length; j++) {
      if (!strikeLive(s, st[j].shooter, st[j].impact, st[j].warn)) continue;
      if (s.tick === Math.ceil((st[j].impact - st[j].warn) * C.HZ)) s.events.push({ type: 'strikeWarn', x: st[j].x });
      if (s.tick === Math.round(st[j].impact * C.HZ)) s.events.push({ type: 'strikeImpact', x: st[j].x });
    }
    const rk = row.rockets;
    for (let j = 0; j < rk.length; j++) {
      if (s.dead.has(rk[j].id) || !strikeLive(s, rk[j].shooter, rk[j].impact, C.ROCKET_FLIGHT)) continue;
      if (s.tick === Math.ceil((rk[j].impact - C.ROCKET_FLIGHT) * C.HZ)) s.events.push({ type: 'rocketLaunch', x: rk[j].targetX });
      if (s.tick === Math.round(rk[j].impact * C.HZ)) s.events.push({ type: 'rocketImpact', x: rk[j].targetX });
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
