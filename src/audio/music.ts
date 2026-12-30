import type { WorldId } from '../contract';
import { PLUCK_BASE, type Samples } from './samples';

/**
 * The Saltrunner score, written for this game and played by a step sequencer.
 *
 * Main motif, "the haul": tonic falls a fifth, climbs back through the sixth, and lands a step above
 * where it began. In 16ths: 1' (6) 4 (2) 6 (8) | 2' (10) 7 (2) 5 (4). Harmony opens on the fourth chord,
 * not the tonic, so the tune always seems to be leaning forward.
 */
export type Mode = 'title' | 'run' | 'over' | 'off';
export interface Mood { mode: Mode; world: WorldId; level: number; boss: boolean; breath: boolean; /** 0..1, how thick the enemies are */ swarm: number; /** airdrop: only a rising swell, cut off at touchdown */ drop: boolean }

const BPM = 138, STEP = 60 / BPM / 4;
/** scale degree (1..7, +7 per octave), length in 16ths; 0 = rest */
type Note = readonly [deg: number, len: number];
const HAUL: readonly Note[] = [[8, 6], [4, 2], [6, 8], [9, 10], [7, 2], [5, 4], [6, 6], [9, 2], [10, 8], [8, 12], [0, 4], [8, 6], [4, 2], [6, 8], [9, 6], [10, 2], [12, 8], [11, 4], [9, 4], [7, 4], [9, 4], [8, 14], [0, 2]];
const OPEN: readonly Note[] = [[12, 12], [11, 4], [9, 12], [6, 4], [11, 8], [10, 8], [9, 14], [0, 2], [13, 12], [12, 4], [10, 8], [12, 8], [11, 6], [10, 2], [9, 8], [8, 14], [0, 2]];
/** boss: the motif cut short and hammered */
const HUNT: readonly Note[] = [[8, 3], [4, 1], [6, 4], [9, 6], [0, 2], [8, 3], [4, 1], [6, 4], [10, 6], [0, 2], [12, 3], [11, 1], [9, 4], [10, 3], [9, 1], [7, 4], [8, 6], [0, 2], [5, 2], [6, 2], [7, 2], [9, 2], [8, 3], [4, 1], [6, 4], [9, 6], [0, 2], [12, 4], [11, 4], [10, 4], [9, 4], [8, 14], [0, 2], [8, 14], [0, 2]];
const CH_HAUL = [4, 5, 1, 4, 4, 3, 7, 1], CH_OPEN = [1, 2, 4, 5, 4, 3, 7, 1], CH_HUNT = [1, 1, 4, 7, 1, 3, 7, 1];

interface Score {
  root: number; scale: readonly number[];
  /** plucked ostinato: chord-tone index per 16th, -1 = rest */
  pluck: readonly number[]; bow: readonly number[]; accent: readonly number[];
  hand: string; tone: number; swell: number;
}
const DORIAN = [0, 2, 3, 5, 7, 9, 10], AEOLIAN = [0, 2, 3, 5, 7, 8, 10], AMBER = [0, 2, 4, 5, 7, 8, 10], BRIGHT = [0, 2, 4, 5, 7, 9, 10], HUNTED = [0, 1, 3, 5, 7, 8, 10];
// hand drum strings: D deep, t light, S slap, . rest
const SCORES: Record<WorldId, Score> = {
  salt: { root: 50, scale: DORIAN, pluck: [0, 2, 3, 0, 2, 3, 0, 2, 4, 0, 2, 3, 0, 3, 2, 3], bow: [0, -1, 0, 1, 0, -1, 0, 2, 0, -1, 0, 1, 2, -1, 1, -1], accent: [0, 3, 6, 9, 12, 14], hand: 'D..tD.t.S..tD.tt', tone: 1500, swell: 1 },
  fungal: { root: 45, scale: AMBER, pluck: [0, -1, 3, 2, -1, 4, -1, 3, 0, -1, 3, -1, 2, 5, -1, 4], bow: [0, 0, -1, 1, 1, -1, 0, 0, -1, 2, 2, -1, 1, -1, 0, -1], accent: [0, 5, 10], hand: 'D.t.tS..D.tt.S.t', tone: 1150, swell: 0.9 },
  sky: { root: 55, scale: [0, 2, 4, 6, 7, 9, 11], pluck: [0, 3, 4, 5, 3, 4, 5, 6, 4, 5, 3, 4, 2, 3, 4, 5], bow: [0, -1, 1, -1, 0, -1, 2, -1, 0, -1, 1, -1, 2, -1, 3, -1], accent: [0, 6, 10], hand: 'D...t...S.t.D.t.', tone: 2000, swell: 1.25 },
  glass: { root: 49, scale: AEOLIAN, pluck: [5, 4, 3, 2, 5, 4, 3, 2, 6, 4, 3, 2, 5, 4, 2, 3], bow: [0, -1, -1, 0, -1, -1, 0, -1, 1, -1, -1, 1, -1, -1, 2, -1], accent: [0, 4, 8, 12], hand: 'D...S..tD..tS...', tone: 1900, swell: 1.1 },
  mills: { root: 52, scale: BRIGHT, pluck: [0, 0, 3, 0, 2, 0, 3, 0, 0, 4, 0, 3, 0, 2, 3, 4], bow: [0, 0, 1, 0, 0, 2, 0, 0, 1, 0, 0, 2, 0, 1, 2, 1], accent: [0, 3, 6, 8, 11, 14], hand: 'D.tSD.tSDttSD.St', tone: 1650, swell: 1 },
};
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
  mood: Mood = { mode: 'title', world: 'salt', level: 0.3, boss: false, breath: false, swarm: 0, drop: false };
  private now: Mood = { ...this.mood }; private next = 0; private step = 0; private bar = 0; private started = false;
  private drums: GainNode; private low: GainNode; private strings: GainNode; private wind: GainNode; private lead: GainNode; private organ: PeriodicWave; private reed: PeriodicWave; private duck: GainNode;

  constructor(private ctx: BaseAudioContext, out: AudioNode, private s: Samples) {
    const hall = ctx.createConvolver(); hall.buffer = s.hall; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 340; const wet = ctx.createGain(); wet.gain.value = 0.5; hp.connect(hall).connect(wet).connect(out);
    const bus = (gain: number, send: number, cut: number, to: AudioNode = out) => { const g = ctx.createGain(); g.gain.value = gain; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = cut; g.connect(f); f.connect(to); if (send) { const w = ctx.createGain(); w.gain.value = send; f.connect(w).connect(hp); } return g; };
    // drums own everything under 120 Hz; whatever sings sits above and dips when they land
    this.duck = ctx.createGain(); this.duck.connect(out);
    this.drums = bus(0.72, 0.16, 110); this.low = bus(0.44, 0.1, 38); this.strings = bus(1.25, 0.2, 165, this.duck); this.wind = bus(0.9, 0.22, 185, this.duck); this.lead = bus(1.35, 0.3, 280);
    this.organ = ctx.createPeriodicWave(new Float32Array([0, 0, 0, 0, 0, 0, 0, 0, 0]), new Float32Array([0, 1, 0.52, 0.34, 0.3, 0.1, 0.13, 0.05, 0.09]));
    this.reed = ctx.createPeriodicWave(new Float32Array(12), new Float32Array([0, 1, 0.75, 0.62, 0.4, 0.36, 0.2, 0.18, 0.1, 0.08, 0.05, 0.03]));
  }

  /** Queue everything that starts before `until`. Safe to call late: it never plays catch-up. */
  schedule(until: number) {
    if (this.mood.mode === 'off') { this.started = false; return; }
    if (!this.started || this.next < this.ctx.currentTime - 0.25) { this.started = true; this.next = this.ctx.currentTime + 0.06; this.step = 0; }
    while (this.next < until) {
      if (this.step === 0) this.turn();
      const m = this.now;
      if (m.mode === 'title') this.title(this.next); else if (m.mode === 'over') this.coda(this.next); else if (m.mode === 'run') this.run(this.next);
      this.next += STEP; if (++this.step === 16) { this.step = 0; this.bar++; }
    }
  }
  /** Cut to a new piece at the very next step rather than waiting for the bar. */
  cue() { this.step = 0; this.bar = 0; this.now.mode = 'off'; }
  /** Changes of world, boss or mode land on the bar line. */
  private turn() {
    const a = this.now, b = this.mood;
    if (a.mode !== b.mode || (b.mode === 'run' && (a.world !== b.world || a.boss !== b.boss))) { this.bar = b.mode === 'run' && a.mode === 'run' ? 8 : 0; if (a.mode === 'run' && b.mode === 'run') this.hit(this.s.boom, this.next, 1, this.low); }
    Object.assign(a, b);
  }

  private run(t: number) {
    const m = this.now, sc = SCORES[m.world], i = this.step, lv = m.level, boss = m.boss, scale = boss ? HUNTED : sc.scale, root = boss ? sc.root - 2 : sc.root;
    const form = this.bar % 32, half = Math.floor(form / 8), bar = form % 8;
    // 32 bars: tune, answer, tune an octave richer, answer; the first eight of a run hold the tune back
    const line = boss ? HUNT : half % 2 ? OPEN : HAUL, ch = (boss ? CH_HUNT : half % 2 ? CH_OPEN : CH_HAUL)[bar]!;
    const tone = (deg: number, oct = 0) => { const d = deg - 1, o = Math.floor(d / 7); return root + scale[((d % 7) + 7) % 7]! + 12 * (o + oct); };
    const chord = (k: number, oct = 0) => tone(ch + [0, 2, 4, 7, 9, 11, 14][k]!, oct - (ch > 4 ? 1 : 0));

    if (this.mood.drop) { // the airdrop: drone, a slow climb on the brass, drums only at the very end
      const k = this.bar; if (i === 0) { this.pad(t, [tone(1, -1), tone(5, -1), ...(k > 1 ? [tone(8, -1)] : [])], STEP * 16, 0.4 + k * 0.05, 420 + k * 180); this.hit(this.s.boom, t, 0.45 + k * 0.08, this.low); }
      if (i === 0 && k % 2 === 1) this.brass(t, [tone(1, -1), tone(5, -1), tone(8, -1)], STEP * 15, 0.3 + k * 0.08); if (k >= 1 && i % 4 === 0) this.string(t, tone([1, 5, 8, 9][(i >> 2) % 4]!), 0.4 + k * 0.08); if (k >= 3 && i % 2 === 0) this.hit(this.s.taiko, t, 0.2 + i * 0.03, this.low, 1.1); return;
    }
    if (m.breath) { // inside the lock: air, one held chord, a drum roll rising to the next world
      if (i === 0) { this.pad(t, [tone(1, -1), tone(5, -1), tone(8, 0)], STEP * 16, 0.5, 700); this.hit(this.s.boom, t, 0.55, this.low); }
      if (i === 0) this.hit(this.s.roll, t, 0.42, this.drums);
      if (i % 4 === 2) this.string(t, chord(3 + (i >> 2) % 3), 0.35);
      return;
    }
    // drone and chord on the reed organ
    if (i === 0) this.pad(t, lv > 0.45 ? [tone(1, -1), chord(1), chord(2), chord(3)] : [tone(1, -1), chord(2), chord(3)], STEP * 16, 0.42 + lv * 0.2, 620 + lv * 900);
    // plucked strings: always there, the heartbeat of the thing
    const p = sc.pluck[i]!;
    if (p >= 0) this.string(t, chord(p), (sc.accent.includes(i) ? 0.95 : 0.5) * (0.75 + lv * 0.25), i % 2 ? 0.28 : -0.28);
    // hand drums
    const h = sc.hand[i]!, soft = 0.55 + lv * 0.35;
    if (h === 'D') this.hit(this.s.frame, t, 0.85 * soft, this.drums, 0.86); else if (h === 't') this.hit(this.s.frame, t, 0.34 * soft, this.drums, 1.5, 0.25); else if (h === 'S') this.hit(this.s.slap, t, 0.6 * soft, this.drums, 1, -0.15);
    if (lv > 0.28) this.hit(this.s.shaker, t, (i % 4 === 2 ? 0.34 : 0.14) * soft, this.drums, 1 + (i % 3) * 0.05, 0.4);
    // bowed ostinato
    if (lv > 0.34 || boss) { const b = sc.bow[i]!; if (b >= 0) this.bow(t, chord(b), STEP * 1.25, (sc.accent.includes(i) ? 0.62 : 0.36) * Math.min(1, 0.4 + lv), sc.tone * (0.7 + lv * 0.9)); }
    // wide low drums
    const big = lv > 0.24;
    if (big && (i === 0 || (lv > 0.5 && i === 10))) { this.hit(this.s.boom, t, i ? 0.62 : 0.95, this.low); this.dip(t, 0.52); }
    if (lv > 0.42 || boss) {
      const pat = boss ? 'X.xxX.x.X.xxXxxx' : lv > 0.72 ? 'X..x..X.x.X.xxX.' : 'X.....x.X...x...', c = pat[i]!;
      if (c !== '.') { this.hit(this.s.taiko, t, c === 'X' ? 0.82 : 0.4, this.low, c === 'X' ? 1 : 1.18, i % 4 ? 0.18 : -0.18); if (c === 'X' && i) this.dip(t, 0.7); }
    }
    // the swarm's own layer: skin drums running in sixteenths, then a held high string as it peaks
    if (m.swarm > 0.35) { const k = (m.swarm - 0.35) / 0.65, a = [1, 0.35, 0.55, 0.8, 0.35, 0.6, 0.9, 0.4][i % 8]!; this.hit(this.s.frame, t, a * 0.5 * k, this.drums, 1.12 + (i % 3) * 0.05, i % 2 ? 0.45 : -0.45); if (k > 0.7 && i % 2 === 0) this.bow(t, chord(3 + (i >> 2) % 2, 1), STEP * 1.6, 0.3 * k, sc.tone * 1.3); }
    if (boss && i % 8 === 4) this.hit(this.s.clank, t, 0.22, this.drums, 0.62, 0.3);
    if ((lv > 0.4 || boss) && bar === 7 && i === 0) this.hit(this.s.roll, t, 0.3 + lv * 0.2, this.drums);
    // bass: root on the drum hits
    if (big && (i === 0 || i === 6 || i === 8 || i === 12)) this.bass(t, chord(0, -2), STEP * (i === 0 ? 5 : 3), 0.5 + lv * 0.2);
    // brass swells: a slow lean into the turn of each phrase, then stabs when it is hot
    if ((lv > 0.38 || boss) && i === 0 && bar % 2 === (boss ? 0 : 1)) this.brass(t, [chord(0, -1), chord(2, -1), chord(3, -1), chord(4, -1)], STEP * 15, (0.42 + lv * 0.3) * sc.swell);
    if ((lv > 0.75 || boss) && (i === 0 || i === 3 || i === 6) && bar % 4 === 3) this.brass(t, [chord(0, -1), chord(3, -1), chord(5, -1)], STEP * 2, 0.62, true);
    // the tune
    const sing = boss || (lv > 0.3 && (this.bar >= 8 || lv > 0.6));
    if (sing) {
      const n = this.noteAt(line, bar * 16 + i);
      if (n && n[0]) { const f = tone(n[0], 1), dur = n[1] * STEP; this.sing(t, f, dur, 0.72 + lv * 0.28, half >= 2 && lv > 0.55); }
    }
    // counter-line on plucks once everything is running
    if (lv > 0.68 && half >= 2 && i % 8 === 4) this.string(t, chord(4 + (bar % 3), 1), 0.55, 0.5);
  }

  /** Title: the motif at half speed on the organ, single plucked notes, one slow drum. */
  private title(t: number) {
    const i = this.step, sc = SCORES.salt, bar = this.bar % 16, slow = bar * 8 + (i >> 1), tone = (d: number, o = 0) => { const k = d - 1; return sc.root + sc.scale[((k % 7) + 7) % 7]! + 12 * (Math.floor(k / 7) + o); };
    const ch = CH_HAUL[bar >> 1]!;
    if (i === 0 && bar % 2 === 0) { this.pad(t, [tone(1, -1), tone(5, -1), tone(ch + 4, ch > 4 ? -1 : 0)], STEP * 32, 0.5, 560); this.hit(this.s.boom, t, 0.34, this.low); }
    if (i % 2 === 0) { const n = this.noteAt(HAUL, slow); if (n && n[0]) this.sing(t, tone(n[0]), n[1] * STEP * 2, 0.4, false, true); }
    const k = [0, -1, -1, 2, -1, -1, 4, -1, 7, -1, -1, 4, -1, -1, 2, -1][i]!; if (k >= 0) this.string(t, tone(ch + k, ch > 4 ? -1 : 0), i ? 0.36 : 0.5, i > 7 ? 0.3 : -0.3);
    if (bar % 4 === 3 && (i === 8 || i === 11 || i === 14)) this.hit(this.s.frame, t, 0.2, this.drums, 0.9);
  }
  /** Game over: the first four notes, slowed and brought home, then quiet. */
  private coda(t: number) {
    const at = this.bar * 16 + this.step, r = SCORES[this.now.world].root;
    if (at === 0) { this.hit(this.s.boom, t, 1, this.low, 0.85); this.pad(t, [r - 12, r - 5, r + 5], STEP * 30, 0.6, 700); this.brass(t, [r - 12, r - 5], STEP * 14, 0.5); }
    const tune: readonly (readonly [number, number, number])[] = [[0, 12, 8], [10, 5, 4], [14, 9, 14], [30, 14, 8], [38, 10, 6], [44, 7, 8], [52, 12, 24]];
    for (const [w, semi, len] of tune) if (w === at) this.sing(t, r + semi, len * STEP, 0.6, false, w > 20);
    if (at === 28) this.pad(t, [r - 12, r - 5, r + 3], STEP * 40, 0.5, 600); if (at === 52) { this.hit(this.s.boom, t, 0.5, this.low, 0.8); this.string(t, r, 0.6); this.string(t + 0.09, r + 7, 0.5); this.string(t + 0.18, r + 12, 0.5); }
    if (at === 111) { this.mood.mode = 'title'; }
  }

  private noteAt(line: readonly Note[], pos: number): Note | null { let a = 0; for (const n of line) { if (a === pos) return n; if (a > pos) return null; a += n[1]; } return null; }

  // ------------------------------------------------------------ instruments
  private hit(b: AudioBuffer, t: number, g: number, bus: GainNode, rate = 1, pan = 0) {
    const s = this.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; const a = this.ctx.createGain(); a.gain.value = g; s.connect(a);
    if (pan) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; a.connect(p).connect(bus); } else a.connect(bus); s.start(t);
  }
  private dip(t: number, to: number) { const g = this.duck.gain; g.setValueAtTime(1, t); g.linearRampToValueAtTime(to, t + 0.012); g.linearRampToValueAtTime(1, t + 0.2); }
  private string(t: number, midi: number, g: number, pan = 0) { let k = 0; for (let i = 1; i < PLUCK_BASE.length; i++) if (Math.abs(PLUCK_BASE[i]! - midi) < Math.abs(PLUCK_BASE[k]! - midi)) k = i; this.hit(this.s.pluck[k]!, t, g * 0.9, this.strings, Math.pow(2, (midi - PLUCK_BASE[k]!) / 12), pan); }
  private env(t: number, dur: number, peak: number, atk: number, rel: number) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + atk); g.gain.setValueAtTime(peak, Math.max(t + atk, t + dur - rel * 0.3)); g.gain.linearRampToValueAtTime(0.0001, t + dur + rel); return g; }
  private osc(t: number, end: number, f: number, type: OscillatorType | PeriodicWave, det: number, to: AudioNode) { const o = this.ctx.createOscillator(); if (type instanceof PeriodicWave) o.setPeriodicWave(type); else o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  private filter(type: BiquadFilterType, f: number, q = 0.7) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  /** reed organ: two ranks a few cents apart, breathing */
  private pad(t: number, notes: number[], dur: number, g: number, cut: number) {
    const f = this.filter('lowpass', cut), e = this.env(t, dur, g * 0.3 / Math.sqrt(notes.length), 0.14, 0.24); f.connect(e).connect(this.wind);
    for (const n of notes) { this.osc(t, t + dur + 0.3, hz(n), this.organ, -5, f); this.osc(t, t + dur + 0.3, hz(n), this.organ, 6, f); }
  }
  /** short bowed notes */
  private bow(t: number, midi: number, dur: number, g: number, cut: number) {
    const f = this.filter('lowpass', cut, 1.1); f.frequency.setValueAtTime(cut * 1.5, t); f.frequency.exponentialRampToValueAtTime(cut * 0.55, t + dur); const e = this.env(t, dur * 0.6, g * 0.2, 0.014, 0.07); f.connect(e).connect(this.strings);
    this.osc(t, t + dur + 0.1, hz(midi), 'sawtooth', -8, f); this.osc(t, t + dur + 0.1, hz(midi + 12), 'sawtooth', 7, f);
  }
  private bass(t: number, midi: number, dur: number, g: number) { while (midi < 34) midi += 12; const f = this.filter('lowpass', 420), e = this.env(t, dur * 0.7, g * 0.34, 0.012, 0.08); f.connect(e).connect(this.low); this.osc(t, t + dur + 0.1, hz(midi), 'triangle', 0, f); this.osc(t, t + dur + 0.1, hz(midi), 'sawtooth', 4, f); }
  /** brass-like swell: the filter opens as it gets louder */
  private brass(t: number, notes: number[], dur: number, g: number, stab = false) {
    const f = this.filter('lowpass', 260, 0.9), e = this.ctx.createGain(), p = g * 0.21 / Math.sqrt(notes.length), top = t + (stab ? 0.03 : dur * 0.72);
    f.frequency.setValueAtTime(stab ? 900 : 260, t); f.frequency.exponentialRampToValueAtTime(stab ? 2100 : 1700, top); f.frequency.exponentialRampToValueAtTime(420, t + dur + 0.18);
    e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(p * (stab ? 1 : 0.35), t + (stab ? 0.02 : 0.12)); e.gain.linearRampToValueAtTime(p, top); e.gain.linearRampToValueAtTime(0.0001, t + dur + 0.2); f.connect(e).connect(this.wind);
    for (const n of notes) { this.osc(t, t + dur + 0.25, hz(n), 'sawtooth', -7, f); this.osc(t, t + dur + 0.25, hz(n), 'sawtooth', 8, f); }
  }
  /** the soaring voice: a reed with late vibrato, doubled at the octave when it opens up */
  private sing(t: number, midi: number, dur: number, g: number, rich: boolean, soft = false) {
    const f = this.filter('lowpass', soft ? 1300 : 3000, 0.8), pk = this.filter('peaking', 1500, 1); pk.gain.value = 4; const e = this.env(t, dur * 0.94, g * (soft ? 0.24 : 0.26), soft ? 0.09 : 0.03, soft ? 0.3 : 0.12); f.connect(pk).connect(e).connect(this.lead);
    const end = t + dur + 0.35, v = this.ctx.createOscillator(), d = this.ctx.createGain(); v.frequency.value = 5.3; d.gain.setValueAtTime(0, t); d.gain.linearRampToValueAtTime(dur > 0.4 ? 13 : 3, t + Math.min(0.5, dur)); v.connect(d); v.start(t); v.stop(end);
    const a = this.osc(t, end, hz(midi), this.reed, 0, f), b = this.osc(t, end, hz(midi), 'sawtooth', 9, f); d.connect(a.detune); d.connect(b.detune); a.detune.setValueAtTime(-38, t); a.detune.linearRampToValueAtTime(0, t + 0.05);
    if (rich) { const h = this.osc(t, end, hz(midi + 12), this.organ, -4, f); d.connect(h.detune); }
  }
}
