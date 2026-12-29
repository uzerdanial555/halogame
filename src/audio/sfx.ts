import type { GameEvent, GameView } from '../contract';
import type { Samples } from './samples';

/** Every effect in the game, synthesised on the spot. */
export class Sfx {
  private shotAt = 0; private hitAt = 0; private engine: { osc: OscillatorNode; sub: OscillatorNode; gain: GainNode; wind: GainNode; f: BiquadFilterNode; wf: BiquadFilterNode; whirr: GainNode; wo: OscillatorNode } | null = null;
  constructor(private c: AudioContext, private out: AudioNode, private s: Samples) {}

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

  ui(kind: 'tap' | 'back' | 'go' | 'tick' | 'start') {
    if (kind === 'tap') { this.hit(this.s.slap, 0.35, 1.3); this.tone('triangle', 520, 660, 0.07, 0.12); }
    else if (kind === 'back') { this.hit(this.s.slap, 0.3, 0.9); this.tone('triangle', 420, 300, 0.09, 0.12); }
    else if (kind === 'go') { this.hit(this.s.taiko, 0.6); this.tone('triangle', 392, 392, 0.18, 0.15); this.tone('triangle', 587, 587, 0.3, 0.15, { at: 0.08 }); }
    else if (kind === 'tick') { this.hit(this.s.taiko, 0.7, 1.1); this.tone('triangle', 440, 438, 0.16, 0.16); }
    else { this.hit(this.s.boom, 0.9, 1.1); this.tone('sawtooth', 220, 440, 0.5, 0.14, { cut: 1400 }); this.hiss('bandpass', 400, 2400, 0.5, 0.2, { atk: 0.2 }); }
  }

  events(list: readonly GameEvent[], v: GameView) {
    const t = this.c.currentTime;
    for (const e of list) switch (e.type) {
      case 'laneChange': this.hiss('bandpass', 900, 380, 0.2, 0.26, { pan: e.dir * 0.35, atk: 0.02 }); this.tone('sawtooth', 120, 165, 0.14, 0.08, { cut: 600, pan: e.dir * 0.3 }); break;
      case 'jump': this.tone('sine', 150, 420, 0.24, 0.26); this.hiss('highpass', 700, 2800, 0.22, 0.12, { atk: 0.03 }); this.hit(this.s.clank, 0.1, 0.8); break;
      case 'land': this.hit(this.s.taiko, 0.62, 0.8); this.hiss('lowpass', 900, 200, 0.28, 0.32); this.hit(this.s.clank, 0.14, 0.55); break;
      case 'shieldOn': this.tone('sine', 220, 660, 0.35, 0.22, { atk: 0.03 }); this.tone('triangle', 330, 990, 0.45, 0.14, { atk: 0.05 }); this.hiss('bandpass', 500, 3200, 0.4, 0.16, { atk: 0.05, q: 3 }); break;
      case 'shieldOff': this.tone('sine', 560, 180, 0.28, 0.14); break;
      case 'smash': this.hit(this.s.taiko, 0.8, 0.9); this.hit(this.s.slap, 0.7, 0.7); this.hiss('bandpass', 1600, 300, 0.36, 0.42); this.hit(this.s.clank, 0.3, 0.7); break;
      case 'shot':
        if (t - this.shotAt > 0.04) { this.shotAt = t; const p = Math.random() * 0.12; this.tone('square', 310 + p * 200, 78, 0.075, 0.1, { cut: 1900 }); this.hiss('bandpass', 2300, 900, 0.05, 0.17); this.hit(this.s.frame, 0.2, 1.25 + p); }
        if (e.hit && t - this.hitAt > 0.07) { this.hitAt = t; this.hit(this.s.clank, 0.12, 1.5 + Math.random() * 0.5, Math.max(-0.6, Math.min(0.6, e.tx / 14)), 0.03); }
        break;
      case 'overheat': this.hiss('highpass', 5200, 1400, 0.9, 0.24, { atk: 0.02 }); this.tone('square', 210, 95, 0.34, 0.13, { cut: 900 }); break;
      case 'harpoonFire': this.hit(this.s.boom, 0.75, 1.5); this.hiss('bandpass', 500, 3400, 0.5, 0.36, { atk: 0.03 }); this.tone('sawtooth', 130, 520, 0.36, 0.13, { cut: 1500 }); break;
      case 'explosion': {
        const g = e.big ? 1 : 0.55, p = Math.max(-0.7, Math.min(0.7, e.x / 12)); this.hit(this.s.boom, 0.95 * g, e.big ? 0.85 : 1.3, p); this.hiss('lowpass', e.big ? 2400 : 3000, 110, e.big ? 0.95 : 0.4, 0.62 * g, { pan: p }); this.hiss('bandpass', 1500, 500, 0.18, 0.3 * g, { pan: p }); break;
      }
      case 'kill':
        this.tone('triangle', 660, 990, 0.1, 0.12, { at: 0.02 });
        if (e.kind === 'scuttler') for (let i = 0; i < 4; i++) this.hit(this.s.slap, 0.25, 1.4 + Math.random() * 0.6, 0, 0.05 + i * 0.05);
        else if (e.kind === 'roller') { this.hit(this.s.clank, 0.42, 0.5); this.hit(this.s.clank, 0.26, 0.75, 0, 0.13); }
        else if (e.kind === 'kite') { this.hiss('bandpass', 2600, 700, 0.5, 0.2, { q: 2 }); this.tone('sine', 900, 180, 0.6, 0.12); }
        else if (e.kind === 'hauler') { this.hit(this.s.boom, 0.9, 0.7, 0, 0.1); for (let i = 0; i < 5; i++) this.hit(this.s.clank, 0.3, 0.35 + Math.random() * 0.3, 0, 0.1 + i * 0.12); }
        else { for (let i = 0; i < 3; i++) this.hit(this.s.boom, 0.8, 1.2 - i * 0.12, 0, 0.12 + i * 0.4); this.tone('sawtooth', 420, 60, 2.4, 0.2, { cut: 1200 }); this.hit(this.s.boom, 1, 0.6, 0, 2.6); this.hiss('lowpass', 1800, 90, 1.6, 0.6, { at: 2.6 }); }
        break;
      case 'hullHit': this.hit(this.s.boom, 1, 1.05); this.hit(this.s.clank, 0.55, 0.45); this.hiss('bandpass', 900, 200, 0.4, 0.5); this.tone('square', 185, 92, 0.38, 0.15, { cut: 1100, at: 0.06 }); if (e.hull === 1) for (let i = 0; i < 3; i++) this.tone('square', 740, 700, 0.09, 0.09, { at: 0.45 + i * 0.16, cut: 2400 }); break;
      case 'pickup':
        if (e.kind === 'core') { const f = 587 * Math.pow(2, [0, 2, 4, 7, 9][v.cores % 5]! / 12); this.tone('sine', f, f, 0.16, 0.17); this.tone('sine', f * 2, f * 2, 0.22, 0.08, { at: 0.03 }); }
        else { const base = { magnet: 330, overdrive: 440, doubleJump: 392, shield: 349, repair: 294 }[e.kind]; [1, 1.25, 1.5, 2].forEach((k, i) => this.tone('triangle', base * k, base * k, 0.22, 0.14, { at: i * 0.055 })); this.hiss('highpass', 2500, 6000, 0.3, 0.07, { atk: 0.1 }); }
        break;
      case 'harpoonReady': this.hit(this.s.clank, 0.3, 0.9); this.tone('triangle', 440, 440, 0.12, 0.17, { at: 0.05 }); this.tone('triangle', 660, 660, 0.28, 0.17, { at: 0.15 }); break;
      case 'nearMiss': this.hiss('bandpass', 700, 2600, 0.26, 0.3, { atk: 0.07, q: 1.6, pan: Math.random() < 0.5 ? -0.6 : 0.6 }); break;
      case 'strikeWarn': for (let i = 0; i < 3; i++) this.tone('square', 880, 830, 0.07, 0.085, { at: i * 0.12, pan: e.lane * 0.6, cut: 2600 }); this.tone('sawtooth', 240, 760, 0.7, 0.05, { pan: e.lane * 0.6, cut: 1800, atk: 0.3 }); break;
      case 'strikeImpact': this.hit(this.s.boom, 0.8, 1.25, e.lane * 0.4); this.tone('sawtooth', 900, 90, 0.3, 0.16, { cut: 2200, pan: e.lane * 0.4 }); this.hiss('lowpass', 2600, 200, 0.4, 0.42, { pan: e.lane * 0.4 }); break;
      case 'bossSpawn': this.hit(this.s.boom, 1, 0.62); this.tone('sawtooth', 78, 116, 2.1, 0.24, { cut: 520, atk: 0.35 }); this.tone('sawtooth', 117, 175, 2.1, 0.15, { cut: 700, atk: 0.5 }); this.hiss('bandpass', 300, 1500, 1.8, 0.2, { atk: 0.9 }); break;
      case 'worldChange': this.hit(this.s.boom, 0.8, 0.8); this.hiss('bandpass', 400, 3000, 1.1, 0.2, { atk: 0.5 }); break;
      case 'gameOver': this.hit(this.s.boom, 1, 0.55); this.hiss('lowpass', 2000, 70, 1.8, 0.6); this.tone('sawtooth', 170, 34, 1.7, 0.2, { cut: 700 }); break;
    }
  }

  /** Continuous engine, wind and barrel whirr. `on` false fades them out. */
  drive(on: boolean, speed: number, firing: boolean, air: boolean) {
    const c = this.c, t = c.currentTime;
    if (!this.engine) {
      if (!on) return;
      const osc = c.createOscillator(), sub = c.createOscillator(), wo = c.createOscillator(), f = c.createBiquadFilter(), wf = c.createBiquadFilter(), gain = c.createGain(), wind = c.createGain(), whirr = c.createGain(), n = c.createBufferSource();
      osc.type = 'sawtooth'; sub.type = 'square'; wo.type = 'triangle'; f.type = 'lowpass'; f.frequency.value = 320; f.Q.value = 2; wf.type = 'bandpass'; wf.frequency.value = 700; wf.Q.value = 0.5; gain.gain.value = wind.gain.value = whirr.gain.value = 0;
      n.buffer = this.s.noise; n.loop = true; osc.connect(f); sub.connect(f); f.connect(gain).connect(this.out); n.connect(wf).connect(wind).connect(this.out); wo.connect(whirr).connect(this.out); osc.start(); sub.start(); wo.start(); n.start();
      this.engine = { osc, sub, gain, wind, f, wf, whirr, wo };
    }
    const e = this.engine, k = Math.max(0, Math.min(1, (speed - 12) / 28)), set = (p: AudioParam, x: number, tc = 0.09) => p.setTargetAtTime(x, t, tc);
    set(e.osc.frequency, 58 + k * 44 + (air ? 22 : 0)); set(e.sub.frequency, 29.3 + k * 22); set(e.f.frequency, 240 + k * 420 + (air ? 300 : 0)); set(e.gain.gain, on ? 0.05 + k * 0.025 : 0); set(e.wind.gain, on ? 0.02 + k * 0.06 : 0); set(e.wf.frequency, 500 + k * 900); set(e.whirr.gain, on && firing ? 0.03 : 0, 0.05); set(e.wo.frequency, firing ? 340 : 120, 0.12);
  }
}
