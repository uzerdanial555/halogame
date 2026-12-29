import type { LocalInput, Role } from '../contract';

export type Seat = Role | 'both';
/** What the thumbs are doing, for the HUD to draw. */
export interface Stick { on: boolean; x: number; y: number; dx: number; dy: number }

/** Reach of a stick in CSS pixels, and the still patch in its middle. */
export const REACH = 54;
const DEAD = 5, YAW = 0.95, PITCH_LO = -0.16, PITCH_HI = 0.78;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
/** Fine near the middle, full lock at the rim. */
export const steerCurve = (px: number) => { const k = clamp((Math.abs(px) - DEAD) / (REACH - DEAD), 0, 1); return Math.sign(px) * (0.4 * k + 0.6 * k * k); };

/**
 * Tells a flick up from steering that happens to wander. Only a quick, clearly upward stroke counts: at least 24 px
 * up within 120 ms and twice as far up as across. Then the thumb has to stop rising before it can fire again.
 */
export class UpFlick {
  private x = new Float32Array(12); private y = new Float32Array(12); private t = new Float64Array(12); private n = 0; private spent = false; private low = 0;
  start(x: number, y: number, t: number) { this.n = 0; this.spent = false; this.put(x, y, t); }
  private put(x: number, y: number, t: number) { const i = this.n++ % 12; this.x[i] = x; this.y[i] = y; this.t[i] = t; }
  move(x: number, y: number, t: number): boolean {
    this.put(x, y, t); let up = 0, across = 0, recent = 0;
    for (let k = 1; k < Math.min(this.n, 12); k++) { const i = (this.n - 1 - k + 12) % 12, age = t - this.t[i]!; if (age > 120) break; const u = this.y[i]! - y; if (u > up) { up = u; across = Math.abs(x - this.x[i]!); } if (age <= 60) recent = Math.max(recent, u); }
    if (this.spent) { this.low = Math.min(this.low, y); if (recent < 4 || y > this.low + 10) this.spent = false; return false; }
    if (up < 24 || up < across * 2) return false; this.spent = true; this.low = y; return true;
  }
}

export class Input {
  readonly out: LocalInput = { steer: 0, jump: false, shield: false, aimYaw: 0, aimPitch: 0.06, firing: false, harpoon: false };
  readonly drive: Stick = { on: false, x: 0, y: 0, dx: 0, dy: 0 }; readonly aim: Stick = { on: false, x: 0, y: 0, dx: 0, dy: 0 };
  seat: Seat = 'both'; enabled = false;
  /** last thing the player used, so hints match their hands */
  device: 'touch' | 'keys' = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  onPause: () => void = () => undefined; onUse: (what: 'steer' | 'jump' | 'aim' | 'shield' | 'harpoon') => void = () => undefined;
  aimAt: (x: number, y: number, out: { yaw: number; pitch: number }) => void = () => undefined;
  private up = new UpFlick(); /** iPhones hand out negative pointer ids too, so "no finger" is null, never a number. */
  private driveId: number | null = null; private aimId: number | null = null; private lastX = 0; private lastY = 0; private mouse = false;
  private jumpQ = false; private shieldQ = false; private harpoonQ = false;
  private key = { l: false, r: false, dir: 0 as -1 | 0 | 1, fire: false }; private ang = { yaw: 0, pitch: 0 };

  constructor(pad: HTMLElement, shield: HTMLElement, harpoon: HTMLElement) {
    // Safari: no magnifier, no double-tap zoom, no swipe back from the screen edge under a thumb; no pinch anywhere
    for (const n of [pad, shield, harpoon]) n.addEventListener('touchstart', (e) => { if (this.enabled && e.cancelable) e.preventDefault(); }, { passive: false });
    for (const g of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(g, (e) => e.preventDefault(), { passive: false });
    document.addEventListener('selectstart', (e) => { if (this.enabled) e.preventDefault(); });
    pad.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return; e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ }
      if (e.pointerType === 'mouse') { this.device = 'keys'; if (this.seat === 'driver') return this.beginDrive(e); if (e.button === 2) this.tapHarpoon(); else if (e.button === 0) { this.mouse = true; this.onUse('aim'); } return; }
      this.device = 'touch'; const left = this.seat === 'driver' || (this.seat === 'both' && e.clientX < innerWidth / 2);
      if (left) { if (this.driveId === null) this.beginDrive(e); } else if (this.aimId === null) { this.aimId = e.pointerId; this.lastX = e.clientX; this.lastY = e.clientY; const a = this.aim; a.on = true; a.x = e.clientX; a.y = e.clientY; a.dx = a.dy = 0; this.onUse('aim'); }
    });
    pad.addEventListener('pointermove', (e) => {
      if (!this.enabled) return;
      if (e.pointerId === this.driveId) {
        // the ring trails a thumb that runs past the rim, so turning back answers at once
        const d = this.drive, dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dx) > REACH) d.x = e.clientX - Math.sign(dx) * REACH; if (Math.abs(dy) > REACH * 0.7) d.y = e.clientY - Math.sign(dy) * REACH * 0.7;
        d.dx = clamp(dx, -REACH, REACH); d.dy = clamp(dy, -REACH * 0.7, REACH * 0.7); if (Math.abs(d.dx) > 20) this.onUse('steer');
        if (this.up.move(e.clientX, e.clientY, e.timeStamp)) { this.jumpQ = true; this.onUse('jump'); }
      } else if (e.pointerId === this.aimId) {
        // drag to aim one-to-one; the base trails the thumb so there is always room to keep going
        const gain = 0.0062, a = this.aim; this.turn((e.clientX - this.lastX) * gain, -(e.clientY - this.lastY) * gain); this.lastX = e.clientX; this.lastY = e.clientY;
        let dx = e.clientX - a.x, dy = e.clientY - a.y; const l = Math.hypot(dx, dy); if (l > REACH) { const k = REACH / l; dx *= k; dy *= k; } a.dx = dx; a.dy = dy;
      } else if (e.pointerType === 'mouse' && this.seat !== 'driver') { this.device = 'keys'; this.aimAt(e.clientX, e.clientY, this.ang); this.out.aimYaw = clamp(this.ang.yaw, -YAW, YAW); this.out.aimPitch = clamp(this.ang.pitch, PITCH_LO, PITCH_HI); }
    });
    const lift = (e: PointerEvent) => {
      if (e.pointerId === this.driveId) { this.driveId = null; this.drive.on = false; this.drive.dx = this.drive.dy = 0; }
      if (e.pointerId === this.aimId) { this.aimId = null; this.aim.on = false; }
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
  private beginDrive(e: PointerEvent) { this.driveId = e.pointerId; const d = this.drive; d.on = true; d.x = e.clientX; d.y = e.clientY; d.dx = d.dy = 0; this.up.start(e.clientX, e.clientY, e.timeStamp); }
  private turn(y: number, p: number) { const o = this.out; o.aimYaw = clamp(o.aimYaw + y, -YAW, YAW); o.aimPitch = clamp(o.aimPitch + p, PITCH_LO, PITCH_HI); }
  private tapShield() { this.shieldQ = true; this.onUse('shield'); }
  private tapHarpoon() { this.harpoonQ = true; this.onUse('harpoon'); }

  private down(e: KeyboardEvent) {
    if (e.code === 'Escape') { if (!e.repeat) this.onPause(); return; }
    if (!this.enabled || e.metaKey || e.ctrlKey || e.altKey) return;
    const c = e.code, k = this.key, on = !e.repeat; let used = true;
    if (c === 'KeyA' || c === 'ArrowLeft') { if (on) { k.l = true; k.dir = -1; this.onUse('steer'); } }
    else if (c === 'KeyD' || c === 'ArrowRight') { if (on) { k.r = true; k.dir = 1; this.onUse('steer'); } }
    else if (c === 'KeyW' || c === 'ArrowUp' || c === 'Space') { if (on) { this.jumpQ = true; this.onUse('jump'); } }
    else if (c === 'ShiftLeft' || c === 'ShiftRight') { if (on) this.tapShield(); }
    else if (c === 'KeyE') { if (on) this.tapHarpoon(); }
    else if (c === 'KeyF') k.fire = true;
    else used = false;
    if (used) { this.device = 'keys'; e.preventDefault(); }
  }
  /** Drop every held control: pause, blur, screen change. */
  release() { this.driveId = this.aimId = null; this.drive.on = this.aim.on = false; this.mouse = false; this.key.l = this.key.r = this.key.fire = false; this.key.dir = 0; this.drive.dx = this.drive.dy = 0; this.jumpQ = this.shieldQ = this.harpoonQ = false; }
  center() { this.out.aimYaw = 0; this.out.aimPitch = 0.06; }

  /** Edge-triggered fields are true for this one read. */
  read(dt: number): LocalInput {
    const o = this.out, k = this.key; o.steer = !this.enabled ? 0 : k.dir || (this.driveId !== null ? steerCurve(this.drive.dx) : 0);
    const a = this.aim; if (a.on) { // pushed to the rim, the stick keeps turning
      const l = Math.hypot(a.dx, a.dy); if (l > REACH * 0.92) this.turn(a.dx / l * 0.9 * dt, -a.dy / l * 0.6 * dt);
    }
    o.jump = this.jumpQ; o.shield = this.shieldQ; o.harpoon = this.harpoonQ;
    o.firing = this.enabled && (this.aim.on || this.mouse || k.fire); this.jumpQ = this.shieldQ = this.harpoonQ = false;
    return o;
  }
}
