import type { LocalInput, Role } from '../contract';

export type Seat = Role | 'both';
/** What the thumbs are doing, for the HUD to draw. */
export interface Stick { on: boolean; x: number; y: number; dx: number; dy: number }

const REPEAT = 0.3, FLICK = 22, REARM = 18, REACH = 54, YAW = 0.95, PITCH_LO = -0.16, PITCH_HI = 0.78;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** One axis of flicking: fires past a threshold, re-arms as soon as the thumb eases back, repeats while held. */
class Flick {
  private from = 0; private peak = 0; held: -1 | 0 | 1 = 0; private t = 0;
  start(p: number) { this.from = p; this.held = 0; }
  move(p: number): -1 | 0 | 1 {
    if (this.held) {
      if ((p - this.peak) * this.held > 0) this.peak = p;
      else if ((this.peak - p) * this.held > REARM) { this.held = 0; this.from = p; }
      return 0;
    }
    const d = p - this.from; if (Math.abs(d) < FLICK) return 0;
    this.held = d > 0 ? 1 : -1; this.peak = p; this.t = REPEAT; return this.held;
  }
  tick(dt: number): -1 | 0 | 1 { if (!this.held) return 0; this.t -= dt; if (this.t > 0) return 0; this.t = REPEAT; return this.held; }
  end() { this.held = 0; }
}

export class Input {
  readonly out: LocalInput = { laneDelta: 0, jump: false, shield: false, aimYaw: 0, aimPitch: 0.06, firing: false, harpoon: false };
  readonly drive: Stick = { on: false, x: 0, y: 0, dx: 0, dy: 0 }; readonly aim: Stick = { on: false, x: 0, y: 0, dx: 0, dy: 0 };
  seat: Seat = 'both'; enabled = false;
  /** last thing the player used, so hints match their hands */
  device: 'touch' | 'keys' = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  onPause: () => void = () => undefined; onUse: (what: 'lane' | 'jump' | 'aim' | 'shield' | 'harpoon') => void = () => undefined;
  aimAt: (x: number, y: number, out: { yaw: number; pitch: number }) => void = () => undefined;
  private lane = new Flick(); private up = new Flick(); private driveId = -1; private aimId = -1; private lastX = 0; private lastY = 0; private mouse = false;
  private lanes: (-1 | 1)[] = []; private jumpQ = false; private shieldQ = false; private harpoonQ = false;
  private key = { l: false, r: false, dir: 0 as -1 | 0 | 1, t: 0, fire: false }; private ang = { yaw: 0, pitch: 0 };

  constructor(pad: HTMLElement, shield: HTMLElement, harpoon: HTMLElement) {
    pad.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return; e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ }
      if (e.pointerType === 'mouse') { this.device = 'keys'; if (this.seat === 'driver') return this.beginDrive(e); if (e.button === 2) this.tapHarpoon(); else if (e.button === 0) { this.mouse = true; this.onUse('aim'); } return; }
      this.device = 'touch'; const left = this.seat === 'driver' || (this.seat === 'both' && e.clientX < innerWidth / 2);
      if (left) { if (this.driveId < 0) this.beginDrive(e); } else if (this.aimId < 0) { this.aimId = e.pointerId; this.lastX = e.clientX; this.lastY = e.clientY; const a = this.aim; a.on = true; a.x = e.clientX; a.y = e.clientY; a.dx = a.dy = 0; this.onUse('aim'); }
    });
    pad.addEventListener('pointermove', (e) => {
      if (!this.enabled) return;
      if (e.pointerId === this.driveId) {
        const d = this.drive, dx = e.clientX - d.x, dy = e.clientY - d.y, l = Math.hypot(dx, dy) || 1, k = Math.min(1, 46 / l); d.dx = dx * k; d.dy = dy * k;
        const side = this.lane.move(e.clientX), rise = this.up.move(-e.clientY), flat = Math.abs(dx) >= Math.abs(dy) * 0.8;
        if (side && (flat || this.lane.held)) this.push(side);
        if (rise === 1 && Math.abs(dy) > Math.abs(dx) * 0.7) { this.jumpQ = true; this.onUse('jump'); }
      } else if (e.pointerId === this.aimId) {
        // drag to aim one-to-one; the base trails the thumb so there is always room to keep going
        const gain = 0.0062, a = this.aim; this.turn((e.clientX - this.lastX) * gain, -(e.clientY - this.lastY) * gain); this.lastX = e.clientX; this.lastY = e.clientY;
        let dx = e.clientX - a.x, dy = e.clientY - a.y; const l = Math.hypot(dx, dy); if (l > REACH) { const k = REACH / l; dx *= k; dy *= k; } a.dx = dx; a.dy = dy;
      } else if (e.pointerType === 'mouse' && this.seat !== 'driver') { this.device = 'keys'; this.aimAt(e.clientX, e.clientY, this.ang); this.out.aimYaw = clamp(this.ang.yaw, -YAW, YAW); this.out.aimPitch = clamp(this.ang.pitch, PITCH_LO, PITCH_HI); }
    });
    const lift = (e: PointerEvent) => {
      if (e.pointerId === this.driveId) { this.driveId = -1; this.drive.on = false; this.lane.end(); this.up.end(); }
      if (e.pointerId === this.aimId) { this.aimId = -1; this.aim.on = false; }
      if (e.pointerType === 'mouse') this.mouse = false;
    };
    pad.addEventListener('pointerup', lift); pad.addEventListener('pointercancel', lift); pad.addEventListener('lostpointercapture', lift);
    addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    // buttons act on press, not release
    shield.addEventListener('pointerdown', (e) => { e.preventDefault(); if (this.enabled) this.tapShield(); });
    harpoon.addEventListener('pointerdown', (e) => { e.preventDefault(); if (this.enabled) this.tapHarpoon(); });
    addEventListener('keydown', (e) => this.down(e)); addEventListener('keyup', (e) => {
      const c = e.code; if (c === 'KeyA' || c === 'ArrowLeft') this.key.l = false; if (c === 'KeyD' || c === 'ArrowRight') this.key.r = false; if (c === 'KeyF') this.key.fire = false;
      this.key.dir = this.key.l === this.key.r ? 0 : this.key.l ? -1 : 1;
    });
    addEventListener('blur', () => this.release());
  }
  private beginDrive(e: PointerEvent) { this.driveId = e.pointerId; const d = this.drive; d.on = true; d.x = e.clientX; d.y = e.clientY; d.dx = d.dy = 0; this.lane.start(e.clientX); this.up.start(-e.clientY); }
  private push(d: -1 | 1) { if (this.lanes.length < 3) this.lanes.push(d); this.onUse('lane'); }
  private turn(y: number, p: number) { const o = this.out; o.aimYaw = clamp(o.aimYaw + y, -YAW, YAW); o.aimPitch = clamp(o.aimPitch + p, PITCH_LO, PITCH_HI); }
  private tapShield() { this.shieldQ = true; this.onUse('shield'); navigator.vibrate?.(12); }
  private tapHarpoon() { this.harpoonQ = true; this.onUse('harpoon'); navigator.vibrate?.(18); }

  private down(e: KeyboardEvent) {
    if (e.code === 'Escape') { if (!e.repeat) this.onPause(); return; }
    if (!this.enabled || e.metaKey || e.ctrlKey || e.altKey) return;
    const c = e.code, k = this.key, on = !e.repeat; let used = true;
    if (c === 'KeyA' || c === 'ArrowLeft') { if (on) { k.l = true; k.dir = -1; k.t = REPEAT; this.push(-1); } }
    else if (c === 'KeyD' || c === 'ArrowRight') { if (on) { k.r = true; k.dir = 1; k.t = REPEAT; this.push(1); } }
    else if (c === 'KeyW' || c === 'ArrowUp' || c === 'Space') { if (on) { this.jumpQ = true; this.onUse('jump'); } }
    else if (c === 'ShiftLeft' || c === 'ShiftRight') { if (on) this.tapShield(); }
    else if (c === 'KeyE') { if (on) this.tapHarpoon(); }
    else if (c === 'KeyF') k.fire = true;
    else used = false;
    if (used) { this.device = 'keys'; e.preventDefault(); }
  }
  /** Drop every held control: pause, blur, screen change. */
  release() { this.driveId = this.aimId = -1; this.drive.on = this.aim.on = false; this.mouse = false; this.key.l = this.key.r = this.key.fire = false; this.key.dir = 0; this.lane.end(); this.up.end(); this.lanes.length = 0; this.jumpQ = this.shieldQ = this.harpoonQ = false; }
  center() { this.out.aimYaw = 0; this.out.aimPitch = 0.06; }

  /** Edge-triggered fields are true for this one read. */
  read(dt: number): LocalInput {
    const o = this.out, k = this.key, d = this.driveId >= 0 ? this.lane.tick(dt) : 0; if (d) this.push(d);
    if (k.dir && (k.t -= dt) <= 0) { k.t = REPEAT; this.push(k.dir); }
    const a = this.aim; if (a.on) { // pushed to the rim, the stick keeps turning
      const l = Math.hypot(a.dx, a.dy); if (l > REACH * 0.92) this.turn(a.dx / l * 0.9 * dt, -a.dy / l * 0.6 * dt);
    }
    const lane = this.lanes.shift(); o.laneDelta = lane ?? 0; o.jump = this.jumpQ; o.shield = this.shieldQ; o.harpoon = this.harpoonQ;
    o.firing = this.enabled && (this.aim.on || this.mouse || k.fire); this.jumpQ = this.shieldQ = this.harpoonQ = false;
    return o;
  }
}
