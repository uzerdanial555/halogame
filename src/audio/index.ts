import type { GameEvent, GameView } from '../contract';
import { isHound } from '../render/foes';
import { Music, type Mode } from './music';
import { makeSamples } from './samples';
import { Sfx } from './sfx';
import { loadTrack, removeTrack, saveTrack } from './mytrack';

export interface Volumes { music: number; sfx: number; muted: boolean }

type Ctx = typeof AudioContext;
/** 0..1, how near the nearest flying thing is; sign tells rotor (+) from alien (-) */
function hum(v: GameView) { let best = 0; for (const e of v.enemies) if (e.kind === 'kite' || e.kind === 'moth' || e.air) { const k = Math.max(0.15, 1 - e.z / 90); if (k > Math.abs(best)) best = e.kind === 'kite' && isHound(e.id) ? k : -k; } return best; }
/** 0..1, how close the nearest rocket is to landing */
function incoming(v: GameView) { let k = 0; for (const r of v.rockets) k = Math.max(k, 0.02 + r.progress * 0.98); return k; }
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
    document.addEventListener('visibilitychange', () => { if (document.hidden) { void this.ctx?.suspend(); this.own?.pause(); this.silent?.pause(); } else this.unlock(); });
    for (const e of ['pageshow', 'focus'] as const) addEventListener(e, () => { if (this.ctx) this.unlock(); });
    setInterval(() => this.watch(), 1000);
    setInterval(() => { if (this.ctx?.state === 'running' && this.music && !this.trackName) this.music.schedule(this.ctx.currentTime + 0.18); }, 40);
    void loadTrack().then((t) => { if (t) { this.storedName = t.name; if (useOwn) this.use(t.blob, t.name); } });
  }

  /** After a phone call or a lock, iOS can report a running context whose clock has stopped. Kick it. */
  private watch() {
    const c = this.ctx; if (!c || document.hidden) return;
    if (c.state === 'running' && c.currentTime === this.seen) void c.suspend().then(() => c.resume()).catch(() => undefined);
    this.seen = c.currentTime;
  }
  private seen = -1; private silent: HTMLAudioElement | null = null;
  private unlock() {
    if (document.hidden) return;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctx }).webkitAudioContext; if (!AC) return;
      // play through the ring/silent switch: newer iOS by request, older iOS via a looping silent element
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = 'playback'; else if (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) this.silentLoop();
      const c = this.ctx = new AC({ latencyHint: 'interactive' }); c.onstatechange = () => { if (!document.hidden && c.state !== 'running' && c.state !== 'closed') void c.resume().catch(() => undefined); };
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -9; comp.knee.value = 8; comp.ratio.value = 7; comp.attack.value = 0.004; comp.release.value = 0.16;
      this.master = c.createGain(); this.mus = c.createGain(); this.fx = c.createGain(); this.score = c.createGain(); this.hold = c.createGain();
      this.score.connect(this.hold); this.hold.connect(this.mus); this.mus.connect(this.master); this.fx.connect(this.master); 
      // last stop: rounds off any peak the compressor lets through, so stacked effects never crackle
      const soft = c.createWaveShaper(), n = 1025, k = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 1.5, a = Math.abs(x); k[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); }
      soft.curve = k; const pre = c.createGain(); pre.gain.value = 1 / 1.5; this.master.connect(comp).connect(pre).connect(soft).connect(c.destination);
      const s = makeSamples(c); this.music = new Music(c, this.score, s); this.music.mood.mode = this.mode; this.sfx = new Sfx(c, this.fx, s); this.apply(0);
      if (this.pending) this.attach();
    }
    if (this.silent?.paused) void this.silent.play().catch(() => undefined);
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
    if (this.own?.paused && this.trackName) void this.own.play().catch(() => undefined);
  }
  private silentLoop() {
    const n = 2205, b = new Uint8Array(44 + n), d = new DataView(b.buffer), w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
    w(0, 'RIFF'); d.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 22050, true); d.setUint32(28, 22050, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); w(36, 'data'); d.setUint32(40, n, true); b.fill(128, 44);
    const a = this.silent = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); a.loop = true; a.setAttribute('playsinline', '');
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
  /** The airdrop, `c` seconds from touchdown. Music swells and is cut by the landing, on the run's first beat. */
  drop(c: number) {
    this.wasDrop = true; const m = this.music?.mood; if (m) { m.drop = true; m.world = 'salt'; m.breath = false; m.boss = false; } if (this.ctx?.state === 'running') this.sfx?.drop(c);
  }
  private wasDrop = false;
  /** `dread` 0..1 as a swarm gathers; `calm` softens the heartbeat for anyone who asked for less. */
  frame(v: GameView, live: boolean, alarm = 0, dread = 0, calm = false) {
    const m = this.music?.mood;
    if (m && this.mode === 'run') {
      m.drop = false; m.world = v.worldBlend > 0.45 ? v.nextWorld : v.world; m.boss = v.bossActive; m.breath = v.worldBlend > 0.02 && v.worldBlend < 0.6;
      m.swarm = v.swarm; // the swarm leads: thin in a lull, everything in at a peak, and later peaks reach higher
      m.level = Math.min(1, 0.25 + Math.min(1, v.time / 55) * 0.07 + v.swarm * (0.3 + v.intensity * 0.3) + v.intensity * 0.12 + (v.combo - 1) * 0.02 + (v.hull < v.maxHull * 0.25 ? 0.06 : 0));
    }
    this.sfx?.drive(live && !v.over, v.speed, v.skiff.y > 0.05, v.lift, live && !v.over ? hum(v) : 0, alarm, 0, live && !v.over ? incoming(v) : 0);
    if (this.ctx?.state === 'running') this.sfx?.watch(v, live && !v.over, dread, calm);
    if (this.wasDrop) { this.wasDrop = false; this.music?.cue(); this.sfx?.land(); }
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
