/** One-shot sounds computed once at start-up and replayed as buffers. Nothing is loaded. */
export interface Samples { taiko: AudioBuffer; boom: AudioBuffer; frame: AudioBuffer; slap: AudioBuffer; shaker: AudioBuffer; clank: AudioBuffer; roll: AudioBuffer; noise: AudioBuffer; pluck: AudioBuffer[]; hall: AudioBuffer }
export const PLUCK_BASE = [38, 45, 52, 59, 66, 73] as const;

function lcg(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 1073741823.5 - 1; }; }

export function makeSamples(ctx: BaseAudioContext): Samples {
  const sr = ctx.sampleRate;
  const make = (sec: number, fn: (d: Float32Array, r: () => number) => void, seed = 7) => {
    const b = ctx.createBuffer(1, Math.ceil(sec * sr), sr), d = b.getChannelData(0); fn(d, lcg(seed));
    let m = 1e-6; for (const x of d) m = Math.max(m, Math.abs(x)); for (let i = 0; i < d.length; i++) d[i]! *= 0.95 / m;
    const f = Math.min(d.length, Math.floor(sr * 0.006)); for (let i = 0; i < f; i++) d[d.length - 1 - i]! *= i / f;
    return b;
  };
  /** struck skin: a dropping sine, a couple of drum-head overtones, a puff of stick noise */
  const drum = (f0: number, f1: number, bend: number, decay: number, over: number, stick: number, stickDecay: number) => (d: Float32Array, r: () => number) => {
    let p = 0, lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, f = f1 + (f0 - f1) * Math.exp(-t / bend); p += f / sr * 6.28318;
      lp += (r() - lp) * 0.35;
      d[i] = Math.sin(p) * Math.exp(-t / decay) + over * Math.sin(p * 1.594) * Math.exp(-t / (decay * 0.45)) + over * 0.6 * Math.sin(p * 2.136) * Math.exp(-t / (decay * 0.3)) + lp * stick * Math.exp(-t / stickDecay);
      d[i] = Math.tanh(d[i]! * 1.5);
    }
  };
  const pluck = (midi: number) => make(1.6, (d, r) => {
    const f = 440 * Math.pow(2, (midi - 69) / 12), n = sr / f, N = Math.floor(n), line = new Float32Array(N + 1); let last = 0;
    for (let i = 0; i <= N; i++) { last += (r() - last) * 0.55; line[i] = last * (i < N * 0.18 ? 1 : 0.55); }
    let k = 0, ap = 0, prev = 0; const fr = n - N, c = (1 - fr) / (1 + fr), damp = 0.996 - midi * 0.00004;
    for (let i = 0; i < d.length; i++) {
      const a = line[k]!, b = line[(k + 1) % N]!; d[i] = a; const avg = (a * 0.62 + b * 0.38) * damp, y = c * avg + prev - c * ap; prev = avg; ap = y; line[k] = y; k = (k + 1) % N;
    }
    // small wooden body
    let z1 = 0, z2 = 0; for (let i = 0; i < d.length; i++) { const x = d[i]!, y = x + 1.86 * z1 - 0.9 * z2; z2 = z1; z1 = y; d[i] = x * 0.85 + y * 0.012; }
  }, midi * 31);
  return {
    taiko: make(1.1, drum(150, 74, 0.05, 0.24, 0.5, 1.5, 0.022), 3),
    boom: make(1.9, drum(104, 47, 0.075, 0.42, 0.3, 1.1, 0.035), 5),
    frame: make(0.5, drum(210, 118, 0.02, 0.13, 0.5, 0.5, 0.01), 9),
    slap: make(0.22, (d, r) => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, x = r(); a += (x - a) * 0.6; b += (a - b) * 0.12; d[i] = (a - b) * Math.exp(-t / 0.03) + 0.4 * Math.sin(t * 6.283 * 410) * Math.exp(-t / 0.035); } }, 11),
    shaker: make(0.1, (d, r) => { let a = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, x = r(); a += (x - a) * 0.5; d[i] = (x - a) * Math.min(1, t / 0.012) * Math.exp(-t / 0.022); } }, 13),
    clank: make(0.7, (d, r) => { const f = [523, 811, 1297, 1874, 2611]; for (let i = 0; i < d.length; i++) { const t = i / sr; let v = 0; for (let j = 0; j < 5; j++) v += Math.sin(t * 6.283 * f[j]!) * Math.exp(-t * (6 + j * 5)) / (1 + j * 0.6); d[i] = v + r() * 0.5 * Math.exp(-t / 0.006); } }, 17),
    roll: make(1.8, (d, r) => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, k = t / 1.8, x = r(), hit = Math.exp(-((t * 18.4) % 1) * 3); a += (x - a) * (0.05 + k * 0.35); b += (a - b) * 0.012; d[i] = (a - b) * k * k * (0.35 + hit); } }, 19),
    noise: make(2, (d, r) => { for (let i = 0; i < d.length; i++) d[i] = r(); }, 23),
    pluck: PLUCK_BASE.map(pluck),
    hall: (() => { const len = Math.ceil(sr * 1.9), b = ctx.createBuffer(2, len, sr); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c), r = lcg(29 + c * 7); let lp = 0; for (let i = 0; i < len; i++) { const t = i / sr; lp += (r() - lp) * (0.6 - 0.24 * t); d[i] = lp * Math.exp(-t * 3.1) * Math.min(1, t / 0.012) * 0.5; } } return b; })(),
  };
}
