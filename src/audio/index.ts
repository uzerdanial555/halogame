import type { GameEvent, GameView } from '../contract';
import { Music, type Mode } from './music';
import { makeSamples } from './samples';
import { Sfx } from './sfx';
import { loadTrack, removeTrack, saveTrack } from './mytrack';

export interface Volumes { music: number; sfx: number; muted: boolean }

type Ctx = typeof AudioContext;
const curve = (v: number) => v * v;

/** Wires music and effects to the speakers, and keeps them alive through mobile interruptions. */
export class Sound {
  private ctx: AudioContext | null = null; private music: Music | null = null; private sfx: Sfx | null = null;
  private master!: GainNode; private mus!: GainNode; private fx!: GainNode; private score!: GainNode; private hold!: GainNode;
  private vol: Volumes; private mode: Mode = 'title'; private quiet = false;
  private own: HTMLAudioElement | null = null; private ownUrl = ''; private pending: Blob | null = null;
  /** name of the player's own track, if one is stored and in use */
  trackName: string | null = null; storedName: string | null = null;

  constructor(vol: Volumes, useOwn: boolean) {
    this.vol = vol;
    const wake = () => this.unlock();
    // touchend/pointerup/click are the gestures iOS accepts; keep listening, since calls and Siri can suspend us again
    for (const e of ['pointerup', 'touchend', 'click', 'keydown'] as const) addEventListener(e, wake, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { void this.ctx?.suspend(); this.own?.pause(); } else this.unlock(); });
    setInterval(() => { if (this.ctx?.state === 'running' && this.music && !this.trackName) this.music.schedule(this.ctx.currentTime + 0.18); }, 40);
    void loadTrack().then((t) => { if (t) { this.storedName = t.name; if (useOwn) this.use(t.blob, t.name); } });
  }

  private unlock() {
    if (document.hidden) return;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctx }).webkitAudioContext; if (!AC) return;
      // play through the ring/silent switch: newer iOS by request, older iOS via a looping silent element
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = 'playback'; else if (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) this.silentLoop();
      const c = this.ctx = new AC({ latencyHint: 'interactive' });
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -9; comp.knee.value = 8; comp.ratio.value = 7; comp.attack.value = 0.004; comp.release.value = 0.16;
      this.master = c.createGain(); this.mus = c.createGain(); this.fx = c.createGain(); this.score = c.createGain(); this.hold = c.createGain();
      this.score.connect(this.hold); this.hold.connect(this.mus); this.mus.connect(this.master); this.fx.connect(this.master); 
      // last stop: rounds off any peak the compressor lets through, so stacked effects never crackle
      const soft = c.createWaveShaper(), n = 1025, k = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 1.5, a = Math.abs(x); k[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); }
      soft.curve = k; const pre = c.createGain(); pre.gain.value = 1 / 1.5; this.master.connect(comp).connect(pre).connect(soft).connect(c.destination);
      const s = makeSamples(c); this.music = new Music(c, this.score, s); this.music.mood.mode = this.mode; this.sfx = new Sfx(c, this.fx, s); this.apply(0);
      if (this.pending) this.attach();
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
    if (this.own?.paused && this.trackName) void this.own.play().catch(() => undefined);
  }
  private silentLoop() {
    const n = 2205, b = new Uint8Array(44 + n), d = new DataView(b.buffer), w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
    w(0, 'RIFF'); d.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 22050, true); d.setUint32(28, 22050, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); w(36, 'data'); d.setUint32(40, n, true); b.fill(128, 44);
    const a = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); a.loop = true; a.setAttribute('playsinline', ''); void a.play().catch(() => undefined);
  }

  private apply(tc = 0.05) {
    if (!this.ctx) return; const t = this.ctx.currentTime, set = (p: AudioParam, v: number) => tc ? p.setTargetAtTime(v, t, tc) : p.setValueAtTime(v, t);
    set(this.master.gain, this.vol.muted ? 0 : 0.85); set(this.mus.gain, curve(this.vol.music) * 0.95); set(this.fx.gain, curve(this.vol.sfx) * 0.9); set(this.hold.gain, this.quiet ? 0.32 : 1);
  }
  setVolumes(v: Volumes) { this.vol = v; this.apply(); }

  /** Pick what plays. `quiet` ducks it behind menus. */
  scene(mode: Mode, quiet = false) {
    if (quiet !== this.quiet) { this.quiet = quiet; this.apply(0.2); }
    if (mode === this.mode) return;
    const hard = mode === 'over' || this.mode === 'over' || mode === 'run'; this.mode = mode;
    if (this.music) { this.music.mood.mode = mode; if (hard) this.music.cue(); }
  }
  frame(v: GameView, live: boolean) {
    const m = this.music?.mood;
    if (m && this.mode === 'run') {
      m.world = v.worldBlend > 0.45 ? v.nextWorld : v.world; m.boss = v.bossActive; m.breath = v.worldBlend > 0.02 && v.worldBlend < 0.6;
      m.level = Math.min(1, 0.27 + Math.min(1, v.time / 55) * 0.25 + v.intensity * 0.5 + (v.combo - 1) * 0.035 + (v.hull === 1 ? 0.08 : 0));
    }
    this.sfx?.drive(live && !v.over, v.speed, v.gun.firing, v.skiff.y > 0.05);
  }
  events(e: readonly GameEvent[], v: GameView) { if (this.ctx?.state === 'running') this.sfx?.events(e, v); }
  ui(k: Parameters<Sfx['ui']>[0]) { if (this.ctx?.state === 'running') this.sfx?.ui(k); }

  // ------------------------------------------------------------ the player's own track: stays on this device
  async choose(file: File): Promise<string | null> {
    const probe = new Audio(); const url = URL.createObjectURL(file);
    const ok = await new Promise<boolean>((r) => { probe.onloadedmetadata = () => r(true); probe.onerror = () => r(false); setTimeout(() => r(false), 6000); probe.preload = 'metadata'; probe.src = url; });
    URL.revokeObjectURL(url); if (!ok) return 'This device can\'t play that file. Try an MP3, M4A or WAV.';
    this.use(file, file.name); this.storedName = file.name;
    return (await saveTrack(file, file.name)) ? null : 'Playing now, but there was no room to keep it for next time.';
  }
  async useStored() { const t = await loadTrack(); if (t) this.use(t.blob, t.name); }
  useScore() { this.own?.pause(); this.trackName = null; if (this.score && this.ctx) this.score.gain.setTargetAtTime(1, this.ctx.currentTime, 0.05); }
  async remove() { this.useScore(); this.storedName = null; if (this.ownUrl) { URL.revokeObjectURL(this.ownUrl); this.ownUrl = ''; } this.own?.removeAttribute('src'); this.pending = null; await removeTrack(); }
  private use(blob: Blob, name: string) { this.trackName = name; this.pending = blob; if (this.ctx) this.attach(); }
  private attach() {
    if (!this.ctx || !this.pending) return;
    if (!this.own) { this.own = new Audio(); this.own.loop = true; this.own.setAttribute('playsinline', ''); this.ctx.createMediaElementSource(this.own).connect(this.hold); }
    if (this.ownUrl) URL.revokeObjectURL(this.ownUrl); this.ownUrl = URL.createObjectURL(this.pending); this.pending = null;
    this.own.src = this.ownUrl; this.score.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); void this.own.play().catch(() => undefined);
  }
}
