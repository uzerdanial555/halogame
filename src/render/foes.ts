import * as THREE from 'three';
import type { EnemyKind, GameView, PickupKind } from '../contract';
import { makeMaterial, Pool, U } from './material';
import * as M from './foeModels';
import { BIT, S, type Bit, type Fx } from './fx';
import { GOLD, MAGENTA, TEAL } from './palettes';
import { smooth } from './scenery';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const LANTERNS = [-4, 0, 4] as const;
/** order in which the moth's lanterns go dark; the middle one holds out longest */
const DARK_AT = [2, 0, 1] as const;
const GHOSTS = 6;

export class Foes {
  readonly group = new THREE.Group();
  private pool: Record<EnemyKind, Pool>; private lantern: Pool;
  private obs: Record<'low' | 'tall' | 'crate', Pool>; private pick: Record<PickupKind, Pool>; private spear: Pool;
  // the moth's own small drama
  private seen = false; private entered = 9; private lit = 3; private mothX = 0; private mothY = 13; private mothZ = -55;
  private dying = -1; private dieStage = 0; private leaving = -1;
  // kites that flew off rather than being shot
  private last = new Float64Array(GHOSTS * 5); private lastN = 0; private ghost = new Float32Array(GHOSTS * 5);

  constructor(spear: THREE.BufferGeometry) {
    const foe = makeMaterial({ rim: 0.95, fogCap: 0.8 }), boss = makeMaterial({ rim: 0.8, fogCap: 0.62, wingRoot: M.MOTH_ROOT }), solid = makeMaterial({ rim: 0.5, fogCap: 0.88 }), gift = makeMaterial({ rim: 0.8, fogCap: 0.6 });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const p = new Pool(g, m, n); this.group.add(p.mesh); return p; };
    this.pool = { scuttler: add(M.scuttler(), foe, 14), roller: add(M.roller(), foe, 10), hauler: add(M.hauler(), foe, 4), kite: add(M.kite(), foe, 8 + GHOSTS), moth: add(M.moth(), boss, 2) };
    this.lantern = add(M.lantern(), boss, 3);
    this.obs = { low: add(M.obsLow(), solid, 24), tall: add(M.obsTall(), solid, 24), crate: add(M.obsCrate(), solid, 24) };
    this.pick = { core: add(M.pickCore(), gift, 24), magnet: add(M.pickPower('magnet'), gift, 3), overdrive: add(M.pickPower('overdrive'), gift, 3), doubleJump: add(M.pickPower('doubleJump'), gift, 3), shield: add(M.pickPower('shield'), gift, 3), repair: add(M.pickPower('repair'), gift, 3) };
    this.spear = add(spear, gift, 8);
  }

  reset() { this.seen = false; this.entered = 9; this.lit = 3; this.dying = -1; this.leaving = -1; this.lastN = 0; this.ghost.fill(0); }

  update(v: GameView, dt: number, slip: number, scroll: number, fx: Fx, dust: number) {
    const t = U.uTime.value, P = this.pool;
    for (const k in P) P[k as EnemyKind].begin();
    this.lantern.begin(); this.spear.begin();
    for (const k in this.obs) this.obs[k as 'low'].begin();
    for (const k in this.pick) this.pick[k as PickupKind].begin();

    let moth = false;
    this.findLeavers(v);
    for (const e of v.enemies) {
      const z = -(e.z - slip), ph = (e.id % 97) * 0.37, flash = e.sinceHit < 0.09 ? 1 - e.sinceHit / 0.12 : 0, jolt = e.sinceHit < 0.12 ? Math.sin(e.sinceHit * 90) * 0.12 : 0;
      if (z > 9) continue;
      if (e.kind === 'scuttler') {
        // crouches while it telegraphs, then springs sideways
        const f = Math.abs(e.x / 4 - Math.round(e.x / 4)) * 2, hop = Math.sin(f * Math.PI * 0.5), wind = smooth(0, 0.7, e.tell) * (1 - Math.min(1, f * 4));
        const y = e.y - 1 + hop * 1.5;
        P.scuttler.put(e.x + jolt, y, z, e.tellDir * (0.25 * e.tell + hop * 0.5), -hop * 0.25, -e.tellDir * hop * 0.5, 1.05, 0.88, 1.05, flash, e.tell, ph, wind);
        fx.shadow(e.x, z, 3.6 - hop, 3.2 - hop, 0.6 - hop * 0.25);
        fx.now(S.glow, e.x, y + 1, z + 0.6, 1.5 + e.tell, MAGENTA, 0.32 + e.tell * 0.35);
        if (e.tell > 0.05 && e.tellDir) for (let i = 0; i < 3; i++) fx.now(S.chevron, e.x + e.tellDir * (1.9 + i * 0.85), 1.3 + y, z + 0.3, 0.55, i === Math.floor(t * 9) % 3 ? 0xffffff : MAGENTA, Math.min(1, e.tell * 2), 0.3, -e.tellDir * Math.PI / 2);
        if (Math.random() < dt * 5 && z > -70) fx.emit(S.puff, e.x + rnd(-1.4, 1.4), 0.2, z, 0, 0.8, 0, 0.5, 0.2, 0.7, dust, 0.4, 0);
      } else if (e.kind === 'roller') {
        const open = 0.15 + 0.35 * (0.5 + 0.5 * Math.sin(t * 3 + ph)) + (e.sinceHit < 0.25 ? 0.5 : 0) + smooth(45, 12, -z) * 0.2;
        P.roller.put(e.x + jolt, e.y - 1 + Math.abs(Math.sin(t * 7 + ph)) * 0.1, z, Math.sin(t * 2 + ph) * 0.05, 0, 0, 1.06, 1.06, 1.06, flash, e.tell, ph, open);
        fx.shadow(e.x, z, 4.2, 3.6, 0.65);
        fx.now(S.glow, e.x, 1.35, z + 0.9, 2.4 + open * 1.6, MAGENTA, 0.38 + open * 0.3);
        if (Math.random() < dt * 16 && z > -80) { fx.emit(S.puff, e.x + rnd(-1.3, 1.3), 0.3, z - 1, 0, 1.6, -2, 0.55, 0.3, 1.3, dust, 0.5, 0); if (Math.random() < 0.4) fx.sparks(1, e.x + rnd(-1, 1), 0.2, z + 0.8, 0xffb05a, 6); }
      } else if (e.kind === 'hauler') {
        P.hauler.put(e.x + jolt, e.y - 1.8 + Math.sin(t * 21) * 0.02, z, 0, Math.sin(t * 1.7) * 0.012, Math.sin(t * 2.3) * 0.012, 1, 1, 1, flash, e.tell, ph);
        fx.shadow(e.x, z, 10, 9, 0.7);
        fx.now(S.glow, e.x, 1.6, z + 3.4, 3.6, MAGENTA, 0.32);
        const hurt = 1 - e.hp / e.maxHp;
        if (Math.random() < dt * (7 + hurt * 14)) { const s = Math.random() < 0.5 ? -1 : 1; fx.emit(S.puff, e.x + s * 1.05, 4.9, z - 2.7, rnd(-0.5, 0.5), 3, 0, 0.9, 0.4, 1.9, 0x3b3440, 0.6, 0, 0.8); if (hurt > 0.5) fx.sparks(1, e.x + rnd(-2, 2), 3, z + 1, 0xffb05a, 6); }
      } else if (e.kind === 'kite') {
        // banks into its drift; the lantern swells and brackets close before it fires
        const bank = Math.cos(v.time * 0.7 + ph) * 0.24, glide = smooth(0, 1, e.tell);
        P.kite.put(e.x + jolt, e.y, z, -bank * 0.6, 0.72 - glide * 0.5, bank, 1.85, 1.85, 1.85, flash, e.tell * 0.8, ph, glide);
        fx.now(S.glow, e.x, e.y - 0.6, z + 0.6, 2.5 + e.tell * 3 + Math.sin(t * 5 + ph) * 0.2, MAGENTA, 0.55 + e.tell * 0.4);
        if (e.tell > 0) { fx.now(S.bracket, e.x, e.y - 0.4, z + 1.5, 6.4 - e.tell * 3, MAGENTA, e.tell, 0.2, e.tell * 0.8); fx.now(S.star, e.x, e.y - 0.6, z + 1.6, 1 + e.tell * 3.2, 0xffd0ee, e.tell, 1, t * 5); }
        fx.shadow(e.x, z, 6, 4, 0.22);
      } else {
        moth = true; this.moth(v, e.x + jolt, e.y, z, e.hp / e.maxHp, e.tell, flash, dt, fx);
      }
    }
    if (this.seen && !moth && this.dying < 0 && this.leaving < 0 && !v.over) this.leaving = 0;
    if (this.leaving >= 0) {
      this.leaving += dt; const k = this.leaving;
      P.moth.put(this.mothX + k * k * 5, this.mothY + k * k * 9, this.mothZ - k * 26, -0.7 * smooth(0, 1, k), 0.3, -0.4 * smooth(0, 1, k), 1.3);
      if (k > 3) { this.leaving = -1; this.seen = false; }
    }
    if (this.dying >= 0) this.death(dt, scroll, fx, dust);
    this.drawGhosts(dt);

    for (const o of v.obstacles) {
      const z = -(o.z - slip); if (z > 5.5) continue;
      const a = Math.sin(o.id * 12.9) * 0.1;
      this.obs[o.kind].put(o.x, 0, z, a, 0, 0, 1);
      fx.shadow(o.x, z, o.kind === 'tall' ? 5 : 4.4, o.kind === 'low' ? 2.4 : 3.6, 0.55);
    }
    for (const p of v.pickups) {
      const z = -(p.z - slip); if (z > 9) continue;
      const core = p.kind === 'core', bob = Math.sin(t * 3.4 + p.id) * 0.16, gold = core || p.kind === 'overdrive' || p.kind === 'repair';
      const pull = v.power.magnet > 0 && core && p.z > 0 ? smooth(22, 3, p.z) : 0, x = p.x + (v.skiff.x - p.x) * pull;
      this.pick[p.kind].put(x, p.y + 0.35 + bob, z, core ? t * 3 + p.id : Math.sin(t * 2.2 + p.id) * 0.5, 0, 0, core ? 1 : 1.12);
      fx.now(S.glow, x, p.y + 0.35 + bob, z, core ? 1.5 : 2.5, gold ? GOLD : TEAL, 0.5);
      // a soft post of light so pickups read from far off
      fx.now(S.glow, x, p.y + 1.7, z, 0.4, gold ? GOLD : TEAL, core ? 0.22 : 0.42, 1, Math.PI / 2, 7);
      fx.shadow(x, z, 1.7, 1.7, 0.4);
    }
    for (const h of v.harpoonsInFlight) {
      const x = h.x, y = h.y, z = -h.z, yaw = Math.atan2(-(x - v.skiff.x), Math.max(1, h.z + 2)), pit = Math.atan2(y - 3, Math.max(1, h.z + 2));
      this.spear.put(x, y, z, yaw, pit, t * 14, 1.5);
      fx.now(S.star, x, y, z, 1.5, 0xc8fff4, 0.9, 1, t * 9); fx.now(S.glow, x, y, z, 1.6, TEAL, 0.8);
      for (let i = 0; i < 2; i++) fx.emit(S.puff, x + rnd(-0.1, 0.1), y, z + rnd(0.4, 1.5), rnd(-0.6, 0.6), rnd(-0.3, 0.6), 0, rnd(0.35, 0.6), 0.18, 0.75, i ? 0xf4ead8 : 0x8fe8da, 0.7, i ? 0 : 0.5, 0.5, 0, 1);
    }
    for (const s of v.strikes) {
      const p = s.progress, lx = s.lane * 4, k = p * p * (1.6 - 0.6 * p);
      fx.strikes.put(lx, 0.07, -22, 0, 0, 0, 3.7, 1, 52, p);
      const fz = -(s.fromZ - 1), x = s.fromX + (lx - s.fromX) * k, y = s.fromY + (0.6 - s.fromY) * k + Math.sin(k * Math.PI) * 2.2, z = fz * (1 - k);
      fx.now(S.star, x, y, z, 1.6 + p, 0xffe0f2, 1, 1, t * 11); fx.now(S.glow, x, y, z, 2.0 + p, MAGENTA, 0.95); fx.now(S.bracket, x, y, z, 1.7 + Math.sin(t * 20) * 0.2, MAGENTA, 0.95, 0, -t * 6);
      if (Math.random() < 0.8) fx.emit(S.glow, x, y, z, rnd(-0.5, 0.5), rnd(-0.5, 0.5), 0, 0.35, 0.8, 0.2, MAGENTA, 0.7, 1, 0.1);
    }

    for (const k in P) P[k as EnemyKind].end();
    this.lantern.end(); this.spear.end();
    for (const k in this.obs) this.obs[k as 'low'].end();
    for (const k in this.pick) this.pick[k as PickupKind].end();
  }

  // ------------------------------------------------------------ boss
  private moth(v: GameView, x: number, y: number, z: number, hp: number, tell: number, flash: number, dt: number, fx: Fx) {
    if (!this.seen) { this.seen = true; this.entered = 0; this.lit = 3; this.leaving = -1; }
    this.entered += dt; this.mothX = x; this.mothY = y; this.mothZ = z;
    // drops out of the sun with wings folded, then snaps them open
    const inn = 1 - smooth(0, 1.5, this.entered), t = U.uTime.value, rage = 1 - hp;
    const px = x + inn * 14, py = y + inn * inn * 26, pz = z - inn * 60, roll = Math.sin(v.time * 0.8) * (0.1 + rage * 0.14) + inn * 0.9;
    this.pool.moth.put(px, py - 0.2, pz, -roll * 0.6, 0.16 - tell * 0.3 + inn * 0.7, roll, 1.3, 1.3, 1.3, flash * 0.5, tell * 0.7, 0, inn * 0.9 + tell * 0.5);
    const now = Math.ceil(hp * 3 - 1e-6);
    for (let i = 0; i < 3; i++) {
      const on = DARK_AT[i]! < now, lx = px + LANTERNS[i]!, ly = py - 2.0 + Math.sin(t * 2.1 + i * 2) * 0.18;
      if (on || DARK_AT[i] !== now || now === this.lit) this.lantern.put(lx, ly + 2.0, pz + 2.6, t * 0.4, 0, Math.sin(t * 1.9 + i) * 0.12, 1.15, 1.15, 1.15, on ? flash : -1, on ? tell * 0.5 : 0);
      if (on) { fx.now(S.glow, lx, ly + 1.9, pz + 3.4, 3.6 + tell * 2.4 + Math.sin(t * 6 + i) * 0.3, MAGENTA, 0.6); if (this.entered > 1.4) fx.now(S.bracket, lx, ly + 1.8, pz + 3.8, 2.3 + Math.sin(t * 4) * 0.12, 0xffb5de, 0.75, 0.2, t * 0.7); }
      else if (Math.random() < dt * 9) fx.emit(S.puff, lx, ly + 2, pz + 2.8, rnd(-0.6, 0.6), 2, 0, 1, 0.5, 2, 0x3b3440, 0.6, 0, 0.1);
    }
    if (now < this.lit) {
      for (let i = 0; i < 3; i++) if (DARK_AT[i]! >= now && DARK_AT[i]! < this.lit) this.burst(px + LANTERNS[i]!, py, pz + 3, fx);
      this.lit = now;
    }
  }
  private burst(x: number, y: number, z: number, fx: Fx) {
    fx.blast(x, y, z, true, 0x6a5f72);
    for (let i = 0; i < 6; i++) fx.chunk(BIT.ember, x, y, z, rnd(-7, 7), rnd(1, 9), rnd(-1, 7), rnd(0.8, 1.5), 3, 0.98);
    fx.emit(S.ring, x, y, z, 0, 0, 0, 0.7, 1, 11, MAGENTA, 0.9, 1, 0);
  }
  private death(dt: number, scroll: number, fx: Fx, dust: number) {
    const k = this.dying += dt; let x = this.mothX, y = this.mothY, z = this.mothZ;
    const fall = Math.max(0, k - 1.35);
    y -= fall * fall * 7; x += fall * 3; z += fall * 6;
    if (this.dieStage < 3 && k > 0.12 + this.dieStage * 0.4) { this.burst(x + LANTERNS[[0, 2, 1][this.dieStage]!]!, y, z + 3, fx); this.dieStage++; }
    if (this.dieStage === 3 && k > 1.35) {
      this.dieStage = 4; fx.blast(x, y, z, true, dust);
      for (let i = 0; i < 18; i++) { const s = i % 2 ? 1 : -1; fx.chunk(BIT.wing, x + s * rnd(2, 9), y + rnd(-1, 2), z + rnd(-2, 2), s * rnd(1, 6), rnd(0, 5), rnd(0, 5), rnd(1.8, 3.6), 5, 0.96, 1); }
      for (let i = 0; i < 8; i++) fx.chunk(i % 2 ? BIT.leg : BIT.gear, x + rnd(-4, 4), y, z, rnd(-8, 8), rnd(2, 10), rnd(-2, 8), rnd(1.2, 2.2), 4, 0.9);
    }
    if (y < 1.2) {
      fx.blast(x, 1.5, z, true, dust); fx.emit(S.flatRing, x, 0.2, z, 0, 0, 0, 1.1, 3, 34, 0xfff0d0, 0.9, 1, 1); fx.emit(S.flatRing, x, 0.2, z, 0, 0, 0, 0.8, 1, 22, MAGENTA, 0.8, 1, 1);
      fx.dust(16, x, 0.6, z, dust, 5, 9, 0.7);
      for (let i = 0; i < 14; i++) fx.chunk((i % 4) as Bit, x + rnd(-3, 3), 1.5, z, rnd(-12, 12), rnd(6, 16), rnd(-2, 10), rnd(1, 2.2), 3.5, 0.7);
      this.dying = -1; this.seen = false; return;
    }
    const wob = Math.sin(k * 26) * 0.08 * Math.min(1, k * 2), spin = fall * 1.9;
    this.pool.moth.put(x, y, z, spin, fall * 0.7, wob + fall * 1.1, 1.3 - fall * 0.4, 1.3, 1.3, Math.max(0, Math.sin(k * 30)) * 0.4, 0.3, 0, Math.min(1, k));
    for (let i = 0; i < 3; i++) if (i >= this.dieStage) this.lantern.put(x + LANTERNS[[0, 2, 1][i]!]!, y, z + 2.6, 0, 0, wob * 2, 1.15, 1.15, 1.15, -1);
    if (Math.random() < dt * 40) fx.emit(S.puff, x + rnd(-3, 3), y, z + 1, rnd(-1, 1), 2, 0, 1.2, 0.9, 3.2, Math.random() < 0.4 ? 0xff8a3a : 0x3b3440, 0.7, 0, scroll > 0 ? 0.05 : 0);
  }

  // ------------------------------------------------------------ kills: every kind comes apart its own way
  kill(kind: EnemyKind, x: number, y: number, z: number, fx: Fx, dust: number) {
    if (kind === 'kite') for (let i = 0; i < this.lastN; i++) { const o = i * 5, L = this.last; if (Math.hypot(L[o + 1]! - x, L[o + 2]! - y, L[o + 3]! - z) < 3) L[o + 3] = 999; }
    z = -z;
    if (kind === 'scuttler') { // legs fly out flat, shell flips straight up
      for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1; fx.chunk(BIT.leg, x + s, 1, z + (i >> 1) - 1, s * rnd(5, 10), rnd(4, 8), rnd(-3, 5), rnd(0.8, 1.1), 1.6, 0.4); }
      fx.chunk(BIT.plate, x, 1.4, z, rnd(-1, 1), 15, 2, 1.9, 2, 0.45); fx.chunk(BIT.plate, x, 1.2, z, rnd(-4, 4), 9, 3, 1.3, 1.8, 0.45); fx.chunk(BIT.ember, x, 1.2, z, rnd(-3, 3), 9, 0, 0.8, 2, 0.4);
      fx.dust(3, x, 0.5, z, dust, 1.8, 3);
    } else if (kind === 'roller') { // drum bursts: plates in a ring, end wheels roll away
      for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; fx.chunk(BIT.plate, x + rnd(-0.8, 0.8), 1.4 + Math.cos(a), z + Math.sin(a), rnd(-5, 5), Math.cos(a) * 9 + 5, Math.sin(a) * 9, 1.4, 1.8, 0.35); }
      for (let s = -1; s <= 1; s += 2) fx.chunk(BIT.gear, x + s * 1.4, 1.3, z, s * 7, 4, 7, 1.5, 2.2, 0.5);
      fx.emit(S.ring, x, 1.4, z, 0, 0, 0, 0.35, 0.6, 5, MAGENTA, 0.9, 1);
    } else if (kind === 'hauler') { // too heavy to throw: sheds its skin and settles
      for (let i = 0; i < 12; i++) fx.chunk(i % 3 ? BIT.plate : BIT.gear, x + rnd(-3, 3), rnd(1, 3.5), z + rnd(-2, 2), rnd(-9, 9), rnd(5, 14), rnd(-3, 7), rnd(1.6, 3), 2.6, 0.3);
      for (let i = 0; i < 5; i++) fx.chunk(BIT.ember, x + rnd(-2, 2), 2, z + 2, rnd(-6, 6), rnd(6, 12), rnd(0, 6), 1.1, 2.4, 0.3);
      fx.dust(10, x, 0.8, z, dust, 4, 6, 0.65);
    } else if (kind === 'kite') { // paper flutters down, lantern drops like a stone and pops
      for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1; fx.chunk(BIT.wing, x + s * rnd(0.6, 3), y + rnd(-0.4, 0.8), z, s * rnd(1, 5), rnd(1, 5), rnd(-2, 2), rnd(1.0, 1.7), 3.2, 0.8, 1); }
      fx.chunk(BIT.ember, x, y - 0.8, z, 0, -3, 0, 1.7, 4, 0.8); for (let i = 0; i < 3; i++) fx.chunk(BIT.leg, x, y, z, rnd(-5, 5), rnd(2, 7), rnd(-2, 4), 0.8, 2.4, 0.7);
    } else { this.dying = 0; this.dieStage = 0; this.mothX = x; this.mothY = y; this.mothZ = z; }
  }
  smash(x: number, y: number, z: number, fx: Fx, dust: number) {
    for (let i = 0; i < 9; i++) fx.chunk(i % 3 ? BIT.plank : BIT.plate, x + rnd(-1.4, 1.4), y + rnd(0, 1.6), -z - 1, rnd(-8, 8), rnd(4, 12), rnd(-16, -4), rnd(0.7, 1.3), 1.6, 0.75);
    fx.dust(6, x, 1, -z - 1, dust, 2, 5, 0.6); fx.sparks(8, x, 1.4, -z - 1, TEAL, 11); fx.emit(S.ring, x, 1.3, -z - 1, 0, 0, 0, 0.3, 0.6, 4, 0xbffff2, 0.9, 1, 0.3);
  }

  // ------------------------------------------------------------ kites that give up peel away instead of vanishing
  private findLeavers(v: GameView) {
    const L = this.last;
    for (let i = 0; i < this.lastN; i++) {
      const o = i * 5, id = L[o]!; let gone = !v.over && L[o + 3]! < 90;
      for (const e of v.enemies) if (e.id === id) { gone = false; break; }
      if (gone) for (let g = 0; g < GHOSTS; g++) if (this.ghost[g * 5]! <= 0) { this.ghost.set([2.2, L[o + 1]!, L[o + 2]!, L[o + 3]!, L[o + 1]! < 0 ? -1 : 1], g * 5); break; }
    }
    this.lastN = 0;
    for (const e of v.enemies) if (e.kind === 'kite' && this.lastN < GHOSTS) { const o = this.lastN++ * 5; L[o] = e.id; L[o + 1] = e.x; L[o + 2] = e.y; L[o + 3] = e.z; }
  }
  private drawGhosts(dt: number) {
    for (let g = 0; g < GHOSTS; g++) {
      const o = g * 5, G = this.ghost; if (G[o]! <= 0) continue;
      G[o]! -= dt; const k = 2.2 - G[o]!, s = G[o + 4]!;
      this.pool.kite.put(G[o + 1]! + s * k * k * 9, G[o + 2]! + k * k * 4, -(G[o + 3]! + k * 14), -s * Math.min(1.2, k * 1.4), 0.5, -s * Math.min(0.9, k * 1.6), 1.85, 1.85, 1.85, 0, 0, g);
    }
  }
}
