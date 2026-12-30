import type { GameEvent, GameView } from '../contract';
import type { Samples } from './samples';

/** Where on the road, as a stereo position. */
const side = (x: number) => Math.max(-0.6, Math.min(0.6, x / 9));

/** Every effect in the game, synthesised on the spot. */
export class Sfx {
  private shotAt = 0; private hitAt = 0; private engine: { osc: OscillatorNode; sub: OscillatorNode; gain: GainNode; wind: GainNode; f: BiquadFilterNode; wf: BiquadFilterNode; rotor: GainNode; lfo: OscillatorNode; hum: GainNode; h1: OscillatorNode; wail: GainNode; w1: OscillatorNode; fall: GainNode; f1: OscillatorNode; mid: OscillatorNode; body: GainNode; beat: OscillatorNode } | null = null;
  private out: AudioNode;
  constructor(private c: AudioContext, to: AudioNode, private s: Samples) {
    // phone speakers give up below about 150 Hz: move weight from the sub into the band they can play
    const cut = c.createBiquadFilter(), lift = c.createBiquadFilter(); cut.type = 'lowshelf'; cut.frequency.value = 105; cut.gain.value = -9; lift.type = 'peaking'; lift.frequency.value = 190; lift.Q.value = 0.8; lift.gain.value = 4; cut.connect(lift).connect(to); this.out = cut;
  }

  private pan(p: number) { if (!p) return this.out; const n = this.c.createStereoPanner(); n.pan.value = Math.max(-0.8, Math.min(0.8, p)); n.connect(this.out); return n; }
  private tone(type: OscillatorType, f0: number, f1: number, dur: number, g: number, o: { at?: number; pan?: number; atk?: number; cut?: number } = {}) {
    const t = this.c.currentTime + (o.at ?? 0), a = this.c.createOscillator(), e = this.c.createGain(); a.type = type; a.frequency.setValueAtTime(f0, t); a.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + (o.atk ?? 0.004)); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (o.cut) { const f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.cut; a.connect(f).connect(e); } else a.connect(e); e.connect(this.pan(o.pan ?? 0)); a.start(t); a.stop(t + dur + 0.02);
  }
  private hiss(type: BiquadFilterType, f0: number, f1: number, dur: number, g: number, o: { at?: number; pan?: number; atk?: number; q?: number } = {}) {
    const t = this.c.currentTime + (o.at ?? 0), n = this.c.createBufferSource(), f = this.c.createBiquadFilter(), e = this.c.createGain(); n.buffer = this.s.noise; n.loop = true; f.type = type; f.Q.value = o.q ?? 0.8; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + (o.atk ?? 0.004)); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); n.connect(f).connect(e).connect(this.pan(o.pan ?? 0)); n.start(t, Math.random() * 1.5); n.stop(t + dur + 0.02);
  }
  private hit(b: AudioBuffer, g: number, rate = 1, pan = 0, at = 0) { const s = this.c.createBufferSource(), e = this.c.createGain(); s.buffer = b; s.playbackRate.value = rate; e.gain.value = g; s.connect(e).connect(this.pan(pan)); s.start(this.c.currentTime + at); }

  ui(kind: 'tap' | 'back' | 'go' | 'tick' | 'start' | 'thump') {
    if (kind === 'thump') { this.hit(this.s.taiko, 0.8, 0.9); this.tone('triangle', 210, 120, 0.16, 0.35); }
    else if (kind === 'tap') { this.hit(this.s.slap, 0.35, 1.3); this.tone('triangle', 520, 660, 0.07, 0.12); }
    else if (kind === 'back') { this.hit(this.s.slap, 0.3, 0.9); this.tone('triangle', 420, 300, 0.09, 0.12); }
    else if (kind === 'go') { this.hit(this.s.taiko, 0.6); this.tone('triangle', 392, 392, 0.18, 0.15); this.tone('triangle', 587, 587, 0.3, 0.15, { at: 0.08 }); }
    else if (kind === 'tick') { this.hit(this.s.taiko, 0.7, 1.1); this.tone('triangle', 440, 438, 0.16, 0.16); }
    else { this.hit(this.s.boom, 0.9, 1.1); this.tone('sawtooth', 220, 440, 0.5, 0.14, { cut: 1400 }); this.hiss('bandpass', 400, 2400, 0.5, 0.2, { atk: 0.2 }); }
  }

  events(list: readonly GameEvent[], v: GameView) {
    const t = this.c.currentTime;
    for (const e of list) switch (e.type) {
      case 'swerve': this.hiss('bandpass', 1100, 480, 0.26, 0.2, { pan: e.dir * 0.35, atk: 0.04, q: 1.6 }); this.tone('sawtooth', 120, 165, 0.14, 0.08, { cut: 600, pan: e.dir * 0.3 }); break;
      case 'jump': this.tone('sine', 150, 420, 0.24, 0.26); this.hiss('highpass', 700, 2800, 0.22, 0.12, { atk: 0.03 }); this.hit(this.s.clank, 0.1, 0.8); break;
      case 'rocketLaunch': this.hiss('bandpass', 700, 2600, 0.5, 0.3, { pan: Math.max(-0.6, Math.min(0.6, e.x / 9)), atk: 0.02 }); this.hit(this.s.slap, 0.5, 0.7); this.tone('sawtooth', 210, 330, 0.4, 0.1, { cut: 1400 }); break;
      case 'rocketDown': this.hit(this.s.boom, 0.5, 1.7); this.hiss('bandpass', 2600, 500, 0.35, 0.34); this.hit(this.s.clank, 0.3, 1.3); break;
      case 'rocketImpact': this.hit(this.s.boom, 1, 0.85); this.tone('triangle', 235, 118, 0.3, 0.5, { atk: 0.002 }); this.hiss('lowpass', 2600, 160, 0.8, 0.5); for (let i = 0; i < 5; i++) this.hit(this.s.slap, 0.22, 0.8 + Math.random() * 0.6, Math.random() - 0.5, 0.2 + i * 0.07); break;
      case 'land': this.hit(this.s.taiko, 0.62, 0.8); this.tone('triangle', 215, 125, 0.12, 0.26, { atk: 0.002 }); this.hiss('lowpass', 900, 200, 0.28, 0.32); this.hit(this.s.clank, 0.14, 0.55); break;
      case 'shieldOn': this.tone('sine', 220, 660, 0.35, 0.22, { atk: 0.03 }); this.hiss('bandpass', 1400, 5200, 0.3, 0.2, { atk: 0.02, q: 4 }); for (let i = 0; i < 7; i++) { const f = 1900 + Math.random() * 2600; this.tone('triangle', f, f * 0.7, 0.03, 0.07, { at: i * 0.034 + Math.random() * 0.02 }); } break;
      case 'shieldOff': this.tone('sine', 560, 180, 0.28, 0.12); for (let i = 0; i < 6; i++) { const f = 2400 + Math.random() * 2200; this.tone('sine', f, f, 0.08, 0.035, { at: i * 0.06 }); } break;
      case 'smash': this.hit(this.s.taiko, 0.8, 0.9); this.hit(this.s.slap, 0.7, 0.7); this.hiss('bandpass', 1600, 300, 0.36, 0.42); this.hit(this.s.clank, 0.3, 0.7); break;
      case 'shot':
        if (t - this.shotAt > 0.04) { this.shotAt = t; const p = Math.random() * 0.2, q = 0.82 + Math.random() * 0.18; this.hit(this.s.taiko, 0.3 * q, 1.45 + p); this.tone('square', 190 + p * 120, 58, 0.09, 0.13, { cut: 1300 }); this.tone('triangle', 265 + p * 60, 128, 0.06, 0.2, { atk: 0.001 }); this.hiss('bandpass', 1700, 520, 0.075, 0.18 * q); this.hit(this.s.clank, 0.03, 2.3 + p, 0.2, 0.035); }
        if (e.hit && t - this.hitAt > 0.07) { this.hitAt = t; this.hit(this.s.clank, 0.12, 1.5 + Math.random() * 0.5, Math.max(-0.6, Math.min(0.6, e.tx / 14)), 0.03); }
        break;
      case 'harpoonFire': this.hit(this.s.boom, 0.75, 1.5); this.tone('triangle', 230, 130, 0.22, 0.6, { atk: 0.002 }); this.hiss('bandpass', 500, 3400, 0.5, 0.36, { atk: 0.03 }); this.tone('sawtooth', 130, 520, 0.36, 0.13, { cut: 1500 }); break;
      case 'explosion': {
        const g = e.big ? 1 : 0.55, p = Math.max(-0.7, Math.min(0.7, e.x / 12)); this.hit(this.s.boom, 0.95 * g, e.big ? 0.85 : 1.3, p); this.hiss('lowpass', e.big ? 2400 : 3000, 110, e.big ? 0.95 : 0.4, 0.62 * g, { pan: p }); this.hiss('bandpass', 1500, 500, 0.18, 0.3 * g, { pan: p }); break;
      }
      case 'boltFire': if (t - this.spitAt > 0.05) { this.spitAt = t; const p = side(e.x), g = Math.max(0.35, 1 - e.z / 90); this.tone('triangle', 1250, 330, 0.13, 0.27 * g, { pan: p, atk: 0.002 }); this.tone('square', 640, 190, 0.1, 0.1 * g, { pan: p, cut: 2400 }); this.hit(this.s.slap, 0.4 * g, 1.7, p); } break;
      case 'healStart': this.tone('sine', 392, 523, 0.3, 0.1, { atk: 0.05 }); break;
      case 'healFull': [523, 659, 988].forEach((f, i) => this.tone('triangle', f, f, 0.3, 0.13, { at: i * 0.07 })); this.hit(this.s.clank, 0.16, 1.2, 0, 0.05); break;
      case 'waveStart': this.hit(this.s.roll, 0.55, 0.8); this.hit(this.s.boom, 0.6, 0.8); this.tone('sawtooth', 147, 220, 1.2, 0.13, { cut: 800, atk: 0.7 }); this.tone('sawtooth', 220, 330, 1.2, 0.08, { cut: 1100, atk: 0.8 }); break;
      case 'waveClear': this.hit(this.s.boom, 0.6, 1); this.hiss('highpass', 5200, 1800, 1.3, 0.1, { atk: 0.01 }); this.tone('triangle', 294, 294, 0.5, 0.13); this.tone('triangle', 440, 440, 0.9, 0.13, { at: 0.14 }); break;
      case 'kill':
        if (e.kind === 'mite') { // dozens a minute: a light crack of salt, never a pile-up
          if (t - this.crackAt > 0.045) { this.crackAt = t; const p = side(e.x), near = e.z < 1.5; this.hit(this.s.slap, near ? 0.42 : 0.2, 1.5 + Math.random() * 0.7, p); this.hiss('bandpass', near ? 1700 : 3600, near ? 700 : 2200, 0.09, near ? 0.26 : 0.12, { pan: p }); } break;
        }
        if (e.kind === 'spitter') { const p = side(e.x); this.tone('triangle', 880, 210, 0.22, 0.13, { pan: p }); for (let i = 0; i < 3; i++) this.hit(this.s.slap, 0.3, 1.1 + Math.random() * 0.5, p, i * 0.05); this.hit(this.s.clank, 0.18, 0.8, p); break; }
        if (e.kind === 'lobber') { const p = side(e.x); this.hit(this.s.boom, 0.7, 1.1, p); this.hiss('lowpass', 2200, 200, 0.5, 0.4, { pan: p }); for (let i = 0; i < 4; i++) this.hit(this.s.slap, 0.35, 0.6 + Math.random() * 0.3, p, 0.06 + i * 0.08); break; }
        this.tone('triangle', 660, 990, 0.1, 0.12, { at: 0.02 });
        if (e.kind === 'scuttler') for (let i = 0; i < 4; i++) this.hit(this.s.slap, 0.25, 1.4 + Math.random() * 0.6, 0, 0.05 + i * 0.05);
        else if (e.kind === 'roller') { this.hit(this.s.clank, 0.42, 0.5); this.hit(this.s.clank, 0.26, 0.75, 0, 0.13); }
        else if (e.kind === 'kite') { this.hiss('bandpass', 2200, 300, 0.7, 0.28, { q: 1.4 }); this.tone('sawtooth', 700, 110, 0.9, 0.09, { cut: 1500 }); for (let i = 0; i < 3; i++) this.hit(this.s.slap, 0.25, 1.1 - i * 0.15, 0, 0.1 + i * 0.13); }
        else if (e.kind === 'hauler') { this.hit(this.s.boom, 0.9, 0.7, 0, 0.1); for (let i = 0; i < 5; i++) this.hit(this.s.clank, 0.3, 0.35 + Math.random() * 0.3, 0, 0.1 + i * 0.12); }
        else { for (let i = 0; i < 3; i++) this.hit(this.s.boom, 0.8, 1.2 - i * 0.12, 0, 0.12 + i * 0.4); this.tone('sawtooth', 420, 60, 2.4, 0.2, { cut: 1200 }); this.hit(this.s.boom, 1, 0.6, 0, 2.6); this.hiss('lowpass', 1800, 90, 1.6, 0.6, { at: 2.6 }); }
        break;
      case 'hullHit': if (e.amount < 20) { // a chip off the side it came from
        const p = Math.max(-0.8, Math.min(0.8, (e.fromX - v.skiff.x) / 9)); this.hit(this.s.clank, 0.34, 1.05 + Math.random() * 0.3, p); this.hit(this.s.slap, 0.4, 0.7, p); this.tone('triangle', 330, 170, 0.09, 0.28, { atk: 0.001, pan: p }); this.hiss('bandpass', 3400, 1300, 0.09, 0.2, { pan: p }); break;
      }
      this.hit(this.s.boom, 1, 1.05); this.tone('triangle', 250, 125, 0.2, 0.45, { atk: 0.002 }); this.hit(this.s.clank, 0.55, 0.45); this.hiss('bandpass', 900, 200, 0.4, 0.5); this.tone('square', 185, 92, 0.38, 0.15, { cut: 1100, at: 0.06 }); if (e.hull < v.maxHull * 0.25) for (let i = 0; i < 3; i++) this.tone('square', 740, 700, 0.09, 0.09, { at: 0.45 + i * 0.16, cut: 2400 }); break;
      case 'pickup':
        if (e.kind === 'core') { const f = 587 * Math.pow(2, [0, 2, 4, 7, 9][v.cores % 5]! / 12); this.tone('sine', f, f, 0.16, 0.17); this.tone('sine', f * 2, f * 2, 0.22, 0.08, { at: 0.03 }); }
        else { const base = { magnet: 330, overdrive: 440, doubleJump: 392, shield: 349, repair: 294 }[e.kind]; [1, 1.25, 1.5, 2].forEach((k, i) => this.tone('triangle', base * k, base * k, 0.22, 0.14, { at: i * 0.055 })); this.hiss('highpass', 2500, 6000, 0.3, 0.07, { atk: 0.1 }); }
        break;
      case 'harpoonReady': this.hit(this.s.clank, 0.3, 0.9); this.tone('triangle', 440, 440, 0.12, 0.17, { at: 0.05 }); this.tone('triangle', 660, 660, 0.28, 0.17, { at: 0.15 }); break;
      case 'nearMiss': this.hiss('bandpass', 700, 2600, 0.26, 0.3, { atk: 0.07, q: 1.6, pan: Math.random() < 0.5 ? -0.6 : 0.6 }); break;
      case 'strikeWarn': for (let i = 0; i < 3; i++) this.tone('square', 880, 830, 0.07, 0.075, { at: i * 0.12, pan: side(e.x), cut: 2600 }); this.tone('sawtooth', 180, 1500, 0.95, 0.055, { pan: side(e.x), cut: 2600, atk: 0.6 }); this.tone('sine', 360, 2300, 0.95, 0.045, { pan: side(e.x), atk: 0.7 }); break;
      case 'strikeImpact': this.hit(this.s.slap, 0.9, 0.55, side(e.x)); this.hit(this.s.boom, 0.75, 1.3, side(e.x)); this.tone('sawtooth', 2600, 190, 0.24, 0.17, { cut: 5200, pan: side(e.x) }); this.tone('square', 1300, 95, 0.3, 0.1, { cut: 3000, pan: side(e.x) }); this.hiss('highpass', 5200, 1500, 0.32, 0.26, { pan: side(e.x) }); break;
      case 'quakeWarn': this.tone('sawtooth', 128, 176, 1.8, 0.2, { cut: 420, atk: 1.2 }); this.hit(this.s.boom, 1, 0.42); this.hit(this.s.roll, 0.75, 0.55); this.hiss('lowpass', 130, 60, 1.9, 0.9, { atk: 0.3 }); for (let i = 0; i < 4; i++) this.hit(this.s.slap, 0.4, 0.4 + Math.random() * 0.25, 0, 0.35 + i * 0.24); break;
      case 'chasmClear': this.hiss('bandpass', 260, 900, 0.5, 0.3, { atk: 0.05 }); this.tone('triangle', 494, 740, 0.2, 0.14); break;
      case 'lavaHit': this.hit(this.s.boom, 1, 0.6); this.hiss('lowpass', 1500, 90, 1.3, 0.8); this.hiss('highpass', 3000, 5200, 1.6, 0.16, { atk: 0.2, at: 0.15 }); break;
      case 'hookOn': for (let i = 0; i < 4; i++) this.hit(this.s.clank, 0.35, 0.8 + i * 0.09, i % 2 ? 0.4 : -0.4, i * 0.11); this.tone('sawtooth', 70, 150, 1.1, 0.12, { cut: 600, atk: 0.3, at: 0.4 }); break;
      case 'heliDown': this.hit(this.s.boom, 1, 0.9); this.hiss('bandpass', 1800, 300, 0.7, 0.5); this.tone('sawtooth', 520, 90, 2.4, 0.13, { cut: 1700 }); for (let i = 0; i < 4; i++) this.hit(this.s.slap, 0.7, 0.7 + i * 0.12, i % 2 ? 0.5 : -0.5, 0.7 + i * 0.42); break;
      case 'crashLand': this.land(); break;
      case 'bossSpawn': this.hit(this.s.boom, 1, 0.62); this.tone('sawtooth', 78, 116, 2.1, 0.24, { cut: 520, atk: 0.35 }); this.tone('sawtooth', 117, 175, 2.1, 0.15, { cut: 700, atk: 0.5 }); this.hiss('bandpass', 300, 1500, 1.8, 0.2, { atk: 0.9 }); break;
      case 'worldChange': this.hit(this.s.boom, 0.8, 0.8); this.hiss('bandpass', 400, 3000, 1.1, 0.2, { atk: 0.5 }); break;
      case 'gameOver': this.hit(this.s.boom, 1, 0.55); this.hiss('lowpass', 2000, 70, 1.8, 0.6); this.tone('sawtooth', 170, 34, 1.7, 0.2, { cut: 700 }); break;
    }
  }

  private spitAt = 0; private crackAt = 0; private beatAt = 0; private near = new Map<number, number>(); private bed: { rumble: GainNode; rf: BiquadFilterNode; growl: GainNode; heal: GainNode; h1: OscillatorNode; h2: OscillatorNode } | null = null;
  /** Things that follow the state of play rather than single events: whistles, the swarm's rumble, healing, the heartbeat. */
  watch(v: GameView, on: boolean, dread: number, calm: boolean) {
    const c = this.c, t = c.currentTime, s = this.near; if (!this.bed) {
      if (!on) return; const n = c.createBufferSource(), rf = c.createBiquadFilter(), rumble = c.createGain(), growl = c.createGain(), g1 = c.createOscillator(), g2 = c.createOscillator(), gf = c.createBiquadFilter(), heal = c.createGain(), h1 = c.createOscillator(), h2 = c.createOscillator();
      n.buffer = this.s.noise; n.loop = true; rf.type = 'lowpass'; rf.frequency.value = 160; rumble.gain.value = growl.gain.value = heal.gain.value = 0; n.connect(rf).connect(rumble).connect(this.out);
      g1.type = g2.type = 'sawtooth'; g1.frequency.value = 131; g2.frequency.value = 138; gf.type = 'lowpass'; gf.frequency.value = 420; g1.connect(gf); g2.connect(gf); gf.connect(growl).connect(this.out); h1.type = 'sine'; h2.type = 'triangle'; h1.connect(heal); h2.connect(heal); heal.connect(this.out); for (const o of [g1, g2, h1, h2]) o.start(); n.start(); this.bed = { rumble, rf, growl, heal, h1, h2 };
    }
    const b = this.bed, set = (p: AudioParam, x: number, tc = 0.12) => p.setTargetAtTime(x, t, tc), k = Math.max(0, Math.min(1, v.hull / v.maxHull));
    set(b.rumble.gain, on ? dread * 0.5 : 0, 0.25); set(b.rf.frequency, 130 + dread * 240, 0.3); set(b.growl.gain, on ? dread * dread * 0.05 : 0, 0.3);
    set(b.heal.gain, on && v.healing ? 0.05 : 0, 0.07); set(b.h1.frequency, 262 * Math.pow(2, k * 1.17), 0.05); set(b.h2.frequency, 393 * Math.pow(2, k * 1.17), 0.05);
    // two knocks, quicker as it gets worse; pitched to carry on a phone speaker
    if (on && k < 0.3 && t > this.beatAt) { const g = (calm ? 0.45 : 1) * (0.35 + (0.3 - k)); this.beatAt = t + 0.87 - (0.3 - k) * 0.8; for (const [at, f, q] of [[0, 150, 1], [0.2, 128, 0.7]] as const) { this.tone('triangle', f, f * 0.62, 0.13, g * q, { at, atk: 0.006 }); this.hit(this.s.taiko, g * q * 0.55, 0.8, 0, at); } }
    if (!on) { s.clear(); return; }
    for (const q of v.bolts) { const was = s.get(q.id); s.set(q.id, q.z); if (was !== undefined && was > 1.5 && q.z <= 1.5) { const dx = q.x - v.skiff.x; if (Math.abs(dx) < 5.5 && Math.abs(dx) > 0.9 && t - this.passAt > 0.05) { this.passAt = t; const p = Math.max(-0.8, Math.min(0.8, dx / 3)); this.tone('sine', 2500, 820, 0.2, 0.2, { pan: p, atk: 0.03 }); this.hiss('bandpass', 3800, 1100, 0.2, 0.42, { pan: p, atk: 0.04, q: 2.2 }); } } }
    if (s.size > v.bolts.length + 24) for (const id of s.keys()) { let live = false; for (const q of v.bolts) if (q.id === id) { live = true; break; } if (!live) s.delete(id); }
  }
  private passAt = 0;

  /** Timed cues for the airdrop, each fired once as the countdown passes it. */
  private dropAt = 99;
  drop(c: number) {
    const p = this.dropAt; this.dropAt = c; const at = (x: number) => p > x && c <= x;
    if (at(7.4)) this.tone('sawtooth', 92, 128, 1.4, 0.16, { cut: 700, atk: 0.2 }); if (at(7.4)) this.hiss('bandpass', 300, 900, 1.6, 0.14, { atk: 0.6 }); if (at(6.02)) for (let i = 0; i < 3; i++) this.tone('square', 620, 620, 0.17, 0.12, { at: i * 0.24, cut: 1800 }); if (at(5.95)) { this.hit(this.s.slap, 0.8, 0.8); this.hit(this.s.clank, 0.4, 0.7); }
    if (at(5)) this.hiss('bandpass', 500, 1700, 1.6, 0.42, { atk: 0.4 }); if (at(4.2)) this.hit(this.s.slap, 0.6, 0.6); if (at(3.6)) { this.hit(this.s.boom, 1, 1.1); this.hit(this.s.slap, 1, 0.45); this.hiss('lowpass', 1800, 260, 0.9, 0.5); } if (at(0.6)) { this.hit(this.s.clank, 0.45, 0.8); this.hit(this.s.slap, 0.5, 0.9); }
    this.drive(true, 20, false, 1, 0, 0, c > 5 ? 0.55 : Math.max(0.25, Math.min(1, c / 4)));
  }
  land() { this.dropAt = 99; this.tone('triangle', 240, 120, 0.3, 0.5, { atk: 0.002 }); this.hit(this.s.boom, 1, 0.7); this.hit(this.s.taiko, 1, 0.7); this.hit(this.s.clank, 0.6, 0.4); this.hiss('lowpass', 2600, 160, 0.9, 0.6); this.hiss('bandpass', 1400, 500, 0.7, 0.3, { at: 0.05 }); }

  /** Continuous engine, wind, rotors, alien hum. `on` false fades them out. `gale` overrides the wind level. */
  drive(on: boolean, speed: number, air: boolean, lift: number, near: number, alarm: number, gale = 0, rocket = 0) {
    const c = this.c, t = c.currentTime;
    if (!this.engine) {
      if (!on) return; const osc = c.createOscillator(), sub = c.createOscillator(), f = c.createBiquadFilter(), wf = c.createBiquadFilter(), gain = c.createGain(), wind = c.createGain(), n = c.createBufferSource(), rotor = c.createGain(), chop = c.createGain(), lfo = c.createOscillator(), rf = c.createBiquadFilter(), hum = c.createGain(), h1 = c.createOscillator(), h2 = c.createOscillator(), wail = c.createGain(), w1 = c.createOscillator(), mid = c.createOscillator(), fall = c.createGain(), f1 = c.createOscillator(), mf = c.createBiquadFilter(), throb = c.createGain(), body = c.createGain(), beat = c.createOscillator(), bd = c.createGain();
      // the part of the engine a phone speaker can move: 120-250 Hz with harmonics, throbbing at firing rate
      mid.type = 'sawtooth'; mid.frequency.value = 124; mf.type = 'lowpass'; mf.frequency.value = 900; mf.Q.value = 0.9; throb.gain.value = 0.62; beat.type = 'triangle'; beat.frequency.value = 13; bd.gain.value = 0.38; body.gain.value = 0; beat.connect(bd).connect(throb.gain); mid.connect(mf).connect(throb).connect(body).connect(this.out);
      f1.type = 'sine'; f1.frequency.value = 600; fall.gain.value = 0; f1.connect(fall).connect(this.out);
      osc.type = 'sawtooth'; sub.type = 'square'; f.type = 'lowpass'; f.frequency.value = 320; f.Q.value = 2; wf.type = 'bandpass'; wf.frequency.value = 700; wf.Q.value = 0.5; for (const g of [gain, wind, rotor, hum, wail]) g.gain.value = 0; n.buffer = this.s.noise; n.loop = true;
      osc.connect(f); sub.connect(f); f.connect(gain).connect(this.out); n.connect(wf).connect(wind).connect(this.out);
      // rotor: noise chopped by a low sawtooth, so it thumps rather than hisses
      rf.type = 'lowpass'; rf.frequency.value = 420; lfo.type = 'sawtooth'; lfo.frequency.value = 11; chop.gain.value = 0.5; const depth = c.createGain(); depth.gain.value = 0.5; lfo.connect(depth).connect(chop.gain); n.connect(rf).connect(chop).connect(rotor).connect(this.out);
      h1.type = 'sine'; h2.type = 'triangle'; h1.frequency.value = 118; h2.frequency.value = 176.5; h1.connect(hum); h2.connect(hum); hum.connect(this.out); w1.type = 'square'; w1.frequency.value = 640; const wl = c.createBiquadFilter(); wl.type = 'lowpass'; wl.frequency.value = 1500; w1.connect(wl).connect(wail).connect(this.out);
      for (const o of [osc, sub, lfo, h1, h2, w1, mid, beat, f1]) o.start(); n.start(); this.engine = { osc, sub, gain, wind, f, wf, rotor, lfo, hum, h1, wail, w1, fall, f1, mid, body, beat };
    }
    const e = this.engine, k = Math.max(0, Math.min(1, (speed - 12) / 28)), set = (p: AudioParam, x: number, tc = 0.09) => p.setTargetAtTime(x, t, tc), fly = Math.min(1, lift), rot = Math.max(fly * 0.75, near > 0 ? near * 0.5 : 0);
    set(e.mid.frequency, 122 + k * 112 + (air ? 34 : 0)); set(e.beat.frequency, 12 + k * 15); set(e.body.gain, on ? (0.085 + k * 0.045) * (1 - fly * 0.8) : 0);
    set(e.fall.gain, on && rocket > 0 ? 0.025 + rocket * rocket * 0.09 : 0, 0.05); set(e.f1.frequency, 560 + rocket * 1250 + Math.sin(t * 34) * 14, 0.04);
    set(e.osc.frequency, 52 + k * 58 + (air ? 22 : 0)); set(e.sub.frequency, 26.3 + k * 29); set(e.f.frequency, 240 + k * 620 + (air ? 300 : 0)); set(e.gain.gain, on ? (0.036 + k * 0.026) * (1 - fly * 0.75) : 0); set(e.wind.gain, on ? Math.max(gale * 0.24, 0.016 + k * k * 0.12 + fly * 0.05) : 0); set(e.wf.frequency, 420 + k * 1300 + gale * 500);
    set(e.rotor.gain, on ? rot * 0.85 : 0, 0.2); set(e.lfo.frequency, 11 + fly * 2 + alarm * 7); set(e.hum.gain, on && near < 0 ? -near * 0.045 : 0, 0.2); set(e.h1.frequency, 112 + Math.sin(t * 2.1) * 9); set(e.wail.gain, on && alarm > 0 && (t * 2.6) % 1 < 0.5 ? 0.05 : 0, 0.01);
  }
}
