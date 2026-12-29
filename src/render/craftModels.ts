import { HINGE, Kit, STUFF, type V3 } from './build';

/** Friendly aircraft, both invented: a four-engined, high-winged freighter and a twin-rotor cargo helicopter. Nose toward -z. */
const GREY = 0x8d9296, PALE = 0xa7abab, DARK = 0x565b60, BLACK = 0x26282b, OLIVE = 0x5f6449, SHADE = 0x474b37;
const F: V3 = [Math.PI / 2, 0, 0];

/** `fine` is the airdrop version: hollow hold and separate ramp. Otherwise a light one for tarmac and skyline. */
export function transport(fine = false) {
  const k = new Kit(201), seg = fine ? 26 : 12; k.of(STUFF.paint);
  // body: rounded box in plan, flat-bellied; tail swept up over the ramp
  const hullRing = (z: number, w: number, y0: number, y1: number): V3[] => Array.from({ length: seg }, (_, i) => { const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 0.62; return [Math.sign(s) * Math.abs(s) ** e * w, (y0 + y1) / 2 + Math.sign(c) * Math.abs(c) ** e * (y1 - y0) / 2, z]; });
  const secs: [number, number, number, number][] = [[-15.6, 0.25, 2.0, 2.6], [-15.1, 1.1, 1.3, 3.4], [-13.8, 2.0, 0.5, 4.6], [-12, 2.6, 0.12, 5.4], [-9, 2.8, 0, 5.7], [6, 2.8, 0, 5.7]], tail: [number, number, number, number][] = [[6, 2.8, 0, 5.7], [9, 2.6, 1.5, 5.7], [13, 1.7, 3.4, 5.7], [17, 0.5, 4.8, 5.6]];
  const wall = (list: typeof secs, open: boolean) => { for (let i = 0; i + 1 < list.length; i++) { const a = hullRing(...list[i]!), b = hullRing(...list[i + 1]!); for (let j = 0; j < seg; j++) { const n = (j + 1) % seg, low = Math.abs(j + 0.5 - seg / 2) < seg * 0.2; if (open && low) continue; k.sheet([a[j]!, a[n]!, b[n]!, b[j]!], low ? DARK : GREY, { jitter: 0.02 }); } } };
  wall(secs, false); wall(tail, fine);
  for (let i = 0; i < 5; i++) k.box(0.62, 0.5, 0.06, BLACK, { p: [(i - 2) * 0.62, 4.15, -13.95 + Math.abs(i - 2) * 0.32], r: [-0.75, (i - 2) * -0.4, 0], bevel: 0.05 });
  // high wing with a slight droop, four ducted turboprops, flap tracks
  for (const s of [-1, 1]) {
    k.loft([[-3.2, 0.1, 0.1, 5.5, 6.15], [-2.6, 0.12, 0.12, 5.4, 6.3], [-0.5, 0.1, 0.1, 5.5, 6.1], [1.2, 0.05, 0.05, 5.6, 5.72]], PALE, { s: [1, 1, 1] });
    k.sheet([[0, 6.25, -3.2], [s * 17, 5.7, -1.5], [s * 17, 5.7, 0.3], [0, 6.05, 1.8]], PALE, { jitter: 0.02 }); k.sheet([[0, 5.55, -3.2], [s * 17, 5.5, -1.5], [s * 17, 5.5, 0.3], [0, 5.6, 1.8]], DARK, { jitter: 0.02 }); k.sheet([[0, 6.25, -3.2], [s * 17, 5.7, -1.5], [s * 17, 5.5, -1.5], [0, 5.55, -3.2]], PALE); k.box(0.3, 1.0, 2.0, PALE, { p: [s * 17, 5.9, -0.5], r: [0, 0, s * -0.12], bevel: 0.08 });
    for (const x of [5.2, 10.4]) {
      const y = 5.15 - x * 0.012, z = -3.3 + x * 0.1; k.cyl(0.62, 0.42, 3.6, fine ? 12 : 7, DARK, { p: [s * x, y, z], r: [-Math.PI / 2, 0, 0] }); k.cyl(0.02, 0.34, 0.7, fine ? 10 : 6, BLACK, { p: [s * x, y, z - 2.1], r: [-Math.PI / 2, 0, 0] });
      k.hingeAt(HINGE.spinZ, [s * x, y, z - 1.9], x, 22); for (let i = 0; i < 6; i++) k.box(0.2, 1.75, 0.05, BLACK, { p: [s * x + Math.sin(i * 1.047) * 0.95, y + Math.cos(i * 1.047) * 0.95, z - 1.9], r: [0, 0.4, -i * 1.047], bevel: 0 }); k.still();
    }
    // stub fins low on the tail boom; main gear in blisters
    k.sheet([[s * 0.4, 6.0, 13.2], [s * 6.2, 6.2, 15.6], [s * 6.2, 6.2, 17], [s * 0.4, 6.0, 16.8]], PALE); k.box(1.1, 1.5, 5.6, DARK, { p: [s * 2.8, 0.75, -0.6], bevel: 0.35 }); k.of(STUFF.rubber); for (const z of [-2, 0.8]) k.cyl(0.62, 0.62, 0.5, 9, BLACK, { p: [s * 2.9, 0.1, z], r: [0, 0, Math.PI / 2] }); k.of(STUFF.paint);
  }
  k.sheet([[0, 5.6, 11], [0, 10.6, 15.4], [0, 10.6, 17.6], [0, 5.5, 17]], PALE); k.box(0.26, 5.0, 2.6, PALE, { p: [0, 8.0, 15.2], r: [-0.42, 0, 0], bevel: 0.1 }); k.of(STUFF.rubber).cyl(0.42, 0.42, 0.7, 9, BLACK, { p: [0, 0.0, -11.6], r: [0, 0, Math.PI / 2] });
  k.of(STUFF.plain); for (const s of [-1, 1]) k.ball(0.14, 6, 5, s < 0 ? 0xff5a3a : 0x5affa0, { p: [s * 17, 5.6, -1.6], glow: 1 });
  if (!fine) return k.bake();
  // hold: ribs, rails, floor rollers, lamp housings, netting seats
  k.of(STUFF.paint).box(4.6, 0.14, 15, SHADE, { p: [0, 0.35, -1.6], bevel: 0 }); for (let i = 0; i < 9; i++) { const z = -8.6 + i * 1.8; for (const s of [-1, 1]) k.bar([s * 2.5, 0.4, z], [s * 2.35, 4.6, z], 0.09, 0.09, PALE, 5); k.bar([-2.35, 4.6, z], [2.35, 4.6, z], 0.09, 0.09, PALE, 5); }
  k.box(4.8, 4.6, 0.14, DARK, { p: [0, 2.6, -9.2], bevel: 0 }); for (const s of [-1, 1]) { k.of(STUFF.steel).box(0.12, 0.1, 15, 0x9a9890, { p: [s * 1.25, 0.46, -1.6], bevel: 0 }); k.of(STUFF.cloth).box(0.5, 0.06, 13, 0x8a5038, { p: [s * 2.15, 1.1, -2.2], bevel: 0 }); for (let i = 0; i < 10; i++) k.box(0.03, 1.3, 0.05, 0xa8956a, { p: [s * 2.32, 1.75, -8 + i * 1.3], r: [0, 0, s * 0.1], bevel: 0 }); k.of(STUFF.paint); }
  return k.bake();
}
/** Loading ramp, hinged at the origin and running back along +z. */
export function ramp() { const k = new Kit(202).of(STUFF.paint); k.box(4.5, 0.16, 5.4, SHADE, { p: [0, 0, 2.7], bevel: 0.03 }); for (let i = 0; i < 8; i++) k.box(4.2, 0.05, 0.08, 0x8d8b80, { p: [0, 0.1, 0.4 + i * 0.66], bevel: 0 }); for (const s of [-1, 1]) k.box(0.12, 0.3, 5.3, 0xb89a3a, { p: [s * 2.2, 0.12, 2.7], bevel: 0.03 }); return k.bake(); }

/** Tandem-rotor freight helicopter: slab-sided, open-framed belly winch, rotors handled separately. */
export function heli() {
  const k = new Kit(203).of(STUFF.paint);
  k.loft([[-5.4, 0.5, 0.35, 0.5, 1.3], [-4.9, 0.95, 0.75, 0.1, 1.9], [-4.0, 1.15, 0.95, 0, 2.35], [3.4, 1.15, 0.95, 0, 2.35], [4.6, 0.85, 0.7, 0.7, 2.5], [5.2, 0.5, 0.45, 1.3, 2.4]], OLIVE, { bevel: 0.24 });
  k.loft([[-4.4, 0.42, 0.24, 2.2, 3.2], [-2.6, 0.5, 0.3, 2.2, 3.1], [-1.6, 0.4, 0.2, 2.2, 2.6]], SHADE, { bevel: 0.12 }); k.loft([[1.8, 0.4, 0.2, 2.2, 2.7], [3.2, 0.55, 0.36, 2.2, 4.3], [4.9, 0.5, 0.3, 2.2, 4.4]], SHADE, { bevel: 0.14 });
  k.of([0.15, 0.3, 0]); for (const s of [-1, 1]) { k.box(0.05, 0.62, 0.8, 0x27343c, { p: [s * 0.98, 1.42, -4.25], r: [0, s * 0.12, s * 0.12], bevel: 0.02 }); k.box(0.72, 0.62, 0.05, 0x27343c, { p: [s * 0.4, 1.45, -5.02], r: [-0.42, s * 0.22, 0], bevel: 0.02 }); for (let i = 0; i < 4; i++) k.cyl(0.17, 0.17, 0.05, 10, 0x27343c, { p: [s * 1.07, 1.5, -2.6 + i * 1.5], r: [0, 0, Math.PI / 2 + s * 0.085] }); }
  k.of(STUFF.paint); for (const s of [-1, 1]) { k.box(0.4, 0.5, 5.4, SHADE, { p: [s * 1.24, 0.35, 0], bevel: 0.14 }); k.cyl(0.3, 0.34, 1.6, 10, 0x4a4c46, { p: [s * 0.95, 2.9, 3.6], r: F }); k.cyl(0.24, 0.24, 0.05, 10, 0x15110f, { p: [s * 0.95, 2.9, 4.42], r: F }); }
  for (const [y, z] of [[3.35, -3.5], [4.55, 3.9]] as const) k.of(STUFF.steel).cyl(0.16, 0.22, 0.5, 10, 0x77766f, { p: [0, y, z] });
  k.of(STUFF.rubber); for (const s of [-1, 1]) for (const z of [-3, 3]) k.cyl(0.26, 0.26, 0.2, 10, BLACK, { p: [s * 1.2, -0.1, z], r: [0, 0, Math.PI / 2] });
  k.of(STUFF.steel).box(0.7, 0.2, 0.9, 0x6c6a62, { p: [0, -0.08, 0], bevel: 0.05 }).cyl(0.13, 0.13, 0.5, 10, 0x8a7a50, { p: [0, -0.18, 0], r: [0, 0, Math.PI / 2] });
  k.of(STUFF.plain).ball(0.1, 6, 5, 0xffd890, { p: [0, 0.05, -4.6], glow: 1 }).ball(0.08, 6, 5, 0xff5a3a, { p: [0, 4.9, 4.4], glow: 1 });
  return k.bake({ ao: 0.16, split: 1.2 });
}
/** Three blades and their hub, spun by the shader. */
export function rotor() { const k = new Kit(204).of(STUFF.paint); k.cyl(0.2, 0.26, 0.22, 10, 0x55564f, {}); k.hingeAt(HINGE.spinY, [0, 0, 0], 0, 19); for (let i = 0; i < 3; i++) { const a = i * 2.094; k.box(5.4, 0.05, 0.3, 0x34362f, { p: [Math.cos(a) * 2.8, 0.05, Math.sin(a) * 2.8], r: [0.1, -a, 0.02], bevel: 0 }); k.box(0.5, 0.055, 0.31, 0xb8a34a, { p: [Math.cos(a) * 5.3, 0.1, Math.sin(a) * 5.3], r: [0.1, -a, 0.02], bevel: 0 }); } return k.bake(); }
/** Domed canopy with shroud lines, mouth at the origin. */
export function chute() {
  const k = new Kit(205).of(STUFF.cloth), n = 14, prof: [number, number][] = [[2.6, 0], [2.75, 0.5], [2.5, 1.2], [1.8, 1.8], [0.9, 2.12], [0.12, 2.2]];
  for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283, m = (a + b) / 2; for (let j = 0; j + 1 < prof.length; j++) { const [r0, y0] = prof[j]!, [r1, y1] = prof[j + 1]!, q = (r: number, y: number, t: number, o = 1): V3 => [Math.sin(t) * r * o, y, Math.cos(t) * r * o]; k.sheet([q(r0, y0, a), q(r0, y0 + 0.06, m, 1.05), q(r1, y1 + 0.05, m, 1.05), q(r1, y1, a)], i % 2 ? 0xc9bd9c : 0xb0a27c); k.sheet([q(r0, y0 + 0.06, m, 1.05), q(r0, y0, b), q(r1, y1, b), q(r1, y1 + 0.05, m, 1.05)], i % 2 ? 0xc9bd9c : 0xb0a27c); } if (i % 2) k.bar([Math.sin(a) * 2.6, 0, Math.cos(a) * 2.6], [0, -5.2, 0], 0.014, 0.014, 0x8a7d5e, 3, { hard: true }); }
  return k.bake();
}
