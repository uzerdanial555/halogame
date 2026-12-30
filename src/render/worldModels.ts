import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { WorldId } from '../contract';
import { HINGE, Kit, STUFF, type V3 } from './build';
import { transport } from './craftModels';
import { stencil } from './vehicleModels';

export interface PropDef {
  geo: () => BufferGeometry;
  /** metres between slots, distance from road centre, scale range, chance a slot is used */
  every: number; x: readonly [number, number]; s: readonly [number, number]; chance: number;
  /** slots per run that share one on/off roll, so things come in groups */
  run?: number;
  /** true: square to the road. false: roughly facing the player. omitted: any heading */
  face?: boolean;
  /** also used, huge and slow, as a skyline shape */
  far?: number;
  /** low enough to be clambered over: radius and height of its upper side */
  top?: readonly [number, number];
  /** stands on the cloud floor of the sky world, far below the lanes */
  deep?: number;
}
const GREY = 0x7f868a, PALE = 0x9ba09e, DARK = 0x4a4f52, RUST = 0x7d4a33, CONC = 0xa39c8d, CONC2 = 0x8a8478, BAG = 0xb09a6e, BAG2 = 0x9c8860, OLIVE = 0x62674a, TARP = 0x7a7350, WOOD = 0x7d6040, WOOD2 = 0x94744c, BLACK = 0x26262a, SAFE = 0xffd890;
const F: V3 = [Math.PI / 2, 0, 0], X: V3 = [0, 0, Math.PI / 2];

/** One course after another of tied sandbags, along x. */
export function bags(k: Kit, w: number, rows: number, o: { p?: V3; r?: V3 } = {}) {
  k.of(STUFF.cloth).group(o, () => { for (let r = 0; r < rows; r++) { const n = Math.round(w / 0.62) - (r % 2), step = w / Math.round(w / 0.62); for (let i = 0; i < n; i++) k.box(0.6, 0.25, 0.4, r % 2 ? BAG : BAG2, { p: [(i - (n - 1) / 2) * step, 0.12 + r * 0.215, k.rand(-0.04, 0.04)], r: [0, k.rand(-0.09, 0.09), k.rand(-0.04, 0.04)], bevel: 0.09, jitter: 0.1 }); } });
}
export function drum(k: Kit, p: V3, hex: number, r: V3 = [0, 0, 0]) { k.of(STUFF.paint).group({ p, r }, () => { k.cyl(0.36, 0.36, 1.0, 7, hex); for (const y of [-0.17, 0.17]) k.cyl(0.385, 0.385, 0.05, 7, hex, { p: [0, y, 0] }); }); }
export function crate(k: Kit, p: V3, w: number, h: number, d: number, yaw: number, hex = WOOD2) {
  k.of(STUFF.wood).group({ p, r: [0, yaw, 0] }, () => { k.box(w, h, d, hex, { bevel: 0.03 }); for (const s of [-1, 1]) { k.box(0.1, h * 1.02, d * 1.04, WOOD, { p: [s * w * 0.36, 0, 0], bevel: 0 }); } });
}

// ------------------------------------------------------------ Dry Harbour
function warship() {
  const k = new Kit(301).of(STUFF.paint);
  k.group({ r: [0.03, 0, 0.1], p: [0, -1.5, 0] }, () => {
    k.loft([[-20, 0.2, 0.7, 2.5, 8.2], [-15, 1.3, 2.7, 0.8, 7.4], [-6, 2.5, 3.5, 0, 6.8], [10, 2.6, 3.4, 0, 6.6], [16, 2.0, 2.9, 1.0, 6.6]], GREY, { bevel: 0.3 }); k.loft([[-19.4, 0.16, 0.4, 2.2, 3.4], [-6, 2.58, 2.9, -0.2, 2.6], [15.9, 2.1, 2.5, 0.6, 2.7]], RUST, { bevel: 0.2 });
    k.box(4.6, 2.6, 7, PALE, { p: [0, 8.0, 2], bevel: 0.2 }); k.box(3.7, 2.1, 4, PALE, { p: [0, 10.2, 1], bevel: 0.2 }); k.box(3.8, 0.55, 0.1, BLACK, { p: [0, 10.6, -1.05], bevel: 0 }); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.cyl(0.24, 0.24, 0.1, 6, BLACK, { p: [s * (3.0 + i * 0.02), 5.3, -4 + i * 3.4], r: [0, 0, Math.PI / 2], hard: true });
    k.cyl(0.9, 1.2, 3, 9, DARK, { p: [0, 10.6, 5.4], r: [0.14, 0, 0] }); k.bar([0, 11, 0.6], [0, 18, 0.9], 0.24, 0.1, DARK, 5); for (const y of [13.6, 15.4]) k.box(4.4 - (y - 13) * 0.7, 0.14, 0.14, DARK, { p: [0, y, 0.7], bevel: 0 }); k.hingeAt(HINGE.spinY, [0, 17, 0.85], 0, 0.6).box(2.6, 0.7, 0.16, PALE, { p: [0, 17, 0.85], bevel: 0.05 }).still();
    k.loft([[-10.8, 0.9, 0.7, 6.9, 8.1], [-9.6, 1.2, 1.0, 6.9, 8.6], [-7.6, 1.1, 0.9, 6.9, 8.4]], PALE, { bevel: 0.2 }); for (const s of [-1, 1]) k.bar([s * 0.42, 8.0, -10.6], [s * 0.42, 8.6, -15.2], 0.16, 0.11, DARK, 6);
  });
  return k.bake({ ao: 0.6, split: 5 });
}
function hangar() {
  const k = new Kit(302), W = 6, seg = 9, arc = (r: number): [number, number][] => Array.from({ length: seg + 1 }, (_, i) => { const a = Math.PI * i / seg; return [Math.cos(a) * r, Math.sin(a) * r * 0.82]; });
  k.of(STUFF.paint); const p = arc(W); for (let i = 0; i < seg; i++) k.sheet([[p[i]![0], p[i]![1], -7], [p[i + 1]![0], p[i + 1]![1], -7], [p[i + 1]![0], p[i + 1]![1], 7], [p[i]![0], p[i]![1], 7]], i % 3 === 1 ? 0x6d7472 : 0x7f8683);
  for (let j = 0; j < 5; j++) k.tube(arc(W + 0.06).map(([x, y]): V3 => [x, y, -6.9 + j * 3.45]), () => 0.13, DARK, 5); k.box(11.6, 4.6, 0.1, 0x2b2f31, { p: [0, 2.2, -6.2], bevel: 0 }); for (const s of [-1, 1]) k.box(3.2, 4.4, 0.16, 0x8b8f86, { p: [s * 4.1, 2.2, 7.05], bevel: 0.03 });
  k.of(STUFF.plain).box(2.2, 0.16, 0.1, SAFE, { p: [0, 4.5, 7.15], glow: 0.8, bevel: 0 }); return k.bake({ ao: 0.5, split: 3 });
}
function windPost() {
  const k = new Kit(303); bags(k, 2.6, 4, { p: [0, 0, 0.7] }); bags(k, 1.8, 4, { p: [1.1, 0, -0.2], r: [0, Math.PI / 2, 0] }); bags(k, 1.8, 3, { p: [-1.1, 0, -0.2], r: [0, Math.PI / 2, 0] });
  k.of(STUFF.gunmetal).bar([0.2, 0, 0], [0.2, 6.2, 0], 0.06, 0.045, 0x8b8f90, 6); k.hingeAt(HINGE.cloth, [0.2, 6, 0], 0, 0.05); k.of(STUFF.cloth); for (let i = 0; i < 4; i++) k.cyl(0.3 - i * 0.045, 0.255 - i * 0.045, 0.5, 9, i % 2 ? 0xd8cdb0 : 0xb0532e, { p: [0.2, 5.95 - i * 0.05, 0.35 + i * 0.5], r: [-Math.PI / 2, 0, 0] }); k.still(); return k.bake({ ao: 0.16 });
}
function mooring() { const k = new Kit(304).of(STUFF.stone); k.box(2.6, 1.0, 1.8, CONC, { p: [0, 0.35, 0], bevel: 0.12 }); k.of(STUFF.gunmetal).cyl(0.3, 0.36, 0.8, 9, RUST, { p: [0, 1.2, 0] }); k.cyl(0.48, 0.42, 0.2, 9, RUST, { p: [0, 1.65, 0] }); k.bar([0.4, 1.25, 0.2], [2.1, 0, 0.7], 0.06, 0.06, 0x5b4a40, 5); return k.bake({ ao: 0.2, split: 0.8 }); }
function hulk() { // a grey patrol boat on its side
  const k = new Kit(305).of(STUFF.paint); k.group({ r: [0, 0, 0.62], p: [0, 0.3, 0] }, () => { k.loft([[-5.6, 0.1, 0.3, 1.0, 2.7], [-3.4, 0.7, 1.4, 0.2, 2.3], [3.8, 1.0, 1.5, 0, 2.1]], GREY, { bevel: 0.16 }); k.loft([[-5.4, 0.08, 0.2, 0.9, 1.4], [3.75, 1.05, 1.2, -0.06, 0.9]], RUST, { bevel: 0.1 }); k.box(1.8, 1.3, 2.4, PALE, { p: [0, 2.7, 0.4], bevel: 0.14 }); k.box(1.7, 0.4, 0.06, BLACK, { p: [0, 3.0, -0.82], bevel: 0 }); k.bar([0, 3.3, 0.8], [0, 5.4, 1.0], 0.07, 0.04, DARK, 5); }); return k.bake({ ao: 0.3, split: 1.6 });
}

// ------------------------------------------------------------ Canyon Outpost
function canyonWall() {
  const k = new Kit(112).of(STUFF.stone), c = [0x8c4c33, 0xa4603f, 0x74402e, 0xb27248];
  for (let i = 0; i < 6; i++) k.loft([[-9 + k.rand(-1, 1), 4 - i * 0.35, 3.6 - i * 0.4 + k.rand(-0.5, 0.5), -2 + i * 3.4, 1.5 + i * 3.4], [-3, 4.6 - i * 0.3 + k.rand(-0.9, 0.9), 4.3 - i * 0.4, -2 + i * 3.4, 1.5 + i * 3.4], [3, 5 - i * 0.4 + k.rand(-0.9, 0.9), 4.5 - i * 0.4, -2 + i * 3.4, 1.5 + i * 3.4], [9 + k.rand(-1, 1), 4 - i * 0.35, 3.4 - i * 0.4, -2 + i * 3.4, 1.5 + i * 3.4]], c[i % 4]!, { jitter: 0.07, bevel: 0.5 });
  for (let i = 0; i < 4; i++) k.rock(1.4, c[i]!, { p: [-4.5 + k.rand(-1, 1), 0.3, -6 + i * 4], s: [1.2, 0.8, 1], hard: true }); return k.bake();
}
/** Poles and a sagging, cut-out net. */
function net(k: Kit, w: number, d: number, h: number) {
  const at = (i: number, j: number): V3 => { const u = i / 4, v = j / 3; return [(u - 0.5) * w, h + (Math.abs(u - 0.5) * 2 * Math.abs(v - 0.5) * 2) * 0.5 - Math.sin(u * Math.PI * 2) ** 2 * 0.45 - (Math.abs(u - 0.5) > 0.45 ? 0.9 : 0), (v - 0.5) * d]; };
  k.of(STUFF.cloth); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), e = at(i, j + 1), m: V3 = [(a[0] + c[0]) / 2, (a[1] + b[1] + c[1] + e[1]) / 4 - 0.12, (a[2] + c[2]) / 2], col = [0x8a7a50, 0x6d6a44, 0x9c7f55][(i * 2 + j) % 3]!; k.sheet([m, a, b], col); k.sheet([m, b, c], [0x9c7f55, 0x77704a][(i + j) % 2]!); k.sheet([m, c, e], col); if ((i + j) % 3) k.sheet([m, e, a], 0x6d6a44); }
  k.of(STUFF.wood); for (const s of [-1, 1]) for (const t of [-1, 1]) k.bar([s * w * 0.46, -0.3, t * d * 0.46], [s * w * 0.48, h - 0.35, t * d * 0.48], 0.06, 0.05, WOOD, 5);
}
function tent() { const k = new Kit(312).of(STUFF.cloth); const L = 3.2; for (const s of [-1, 1]) { k.sheet([[0, 2.9, -L], [s * 2.0, 1.5, -L], [s * 2.0, 1.5, L], [0, 2.9, L]], TARP); k.sheet([[s * 2.0, 1.5, -L], [s * 2.35, 0, -L], [s * 2.35, 0, L], [s * 2.0, 1.5, L]], 0x6c6646); k.sheet([[s * 0.5, 0, L], [s * 2.35, 0, L], [s * 2.0, 1.5, L], [0, 2.9, L], [s * 0.12, 1.9, L]], 0x857d58); for (const z of [-2, 0, 2]) k.bar([s * 2, 1.5, z], [s * 3.4, 0, z], 0.018, 0.018, 0xb8a67c, 4); } k.box(1.6, 1.8, 0.05, 0x2a2720, { p: [0, 0.9, L - 0.1], bevel: 0 }); k.of(STUFF.plain).ball(0.13, 6, 5, SAFE, { p: [0, 2.0, L - 0.2], glow: 1 }); return k.bake({ ao: 0.3, split: 1.4 }); }
function bunker() { const k = new Kit(313).of(STUFF.stone); k.loft([[-2.4, 3.2, 2.6, -0.5, 2.2], [2.4, 3.2, 2.6, -0.5, 2.2]], CONC, { bevel: 0.2 }); k.box(6.0, 0.5, 5.4, CONC2, { p: [0, 2.4, 0], bevel: 0.12 }); k.box(3.2, 0.34, 0.4, BLACK, { p: [0, 1.55, 2.42], bevel: 0 }); bags(k, 4.8, 3, { p: [0, 0, 3.3] }); net(k, 8.4, 7.4, 4.4); return k.bake({ ao: 0.4, split: 3 }); }
function tower() { const k = new Kit(314).of(STUFF.wood); for (const s of [-1, 1]) for (const t of [-1, 1]) k.bar([s * 1.6, -0.6, t * 1.6], [s * 1.1, 7, t * 1.1], 0.14, 0.11, WOOD, 5); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const a = j * Math.PI / 2, r0 = 1.55 - i * 0.16, r1 = r0 - 0.16; k.bar([Math.cos(a) * r0 - Math.sin(a) * r0, 0.4 + i * 2.1, Math.sin(a) * r0 + Math.cos(a) * r0], [Math.cos(a) * r1 + Math.sin(a) * r1, 2.5 + i * 2.1, Math.sin(a) * r1 - Math.cos(a) * r1], 0.05, 0.05, WOOD2, 4); } k.box(3.6, 0.16, 3.6, WOOD, { p: [0, 7, 0], bevel: 0.02 }); for (const s of [-1, 1]) { k.box(3.6, 1.0, 0.12, WOOD2, { p: [0, 7.55, s * 1.75], bevel: 0.02 }); k.box(0.12, 1.0, 3.6, WOOD2, { p: [s * 1.75, 7.55, 0], bevel: 0.02 }); for (const t of [-1, 1]) k.bar([s * 1.7, 7, t * 1.7], [s * 1.7, 9.4, t * 1.7], 0.07, 0.07, WOOD, 5); } k.of(STUFF.paint); for (const s of [-1, 1]) k.box(2.5, 0.08, 4.6, 0x6e5a48, { p: [s * 1.08, 9.6, 0], r: [0, 0, s * -0.26], bevel: 0 }); k.of(STUFF.plain).cyl(0.26, 0.2, 0.3, 9, SAFE, { p: [0, 8.4, 1.9], r: F, glow: 1 }); return k.bake({ ao: 0.35 }); }
function dump() { const k = new Kit(315); crate(k, [-0.9, 0.45, 0], 1.7, 0.9, 1.1, 0.06); crate(k, [-0.7, 1.3, 0.05], 1.6, 0.8, 1.0, -0.12, WOOD); crate(k, [1.0, 0.4, 0.5], 1.4, 0.8, 1.0, 0.5); drum(k, [1.4, 0.5, -0.8], 0x5f6449); drum(k, [2.1, 0.5, -0.4], 0x7a4a32); drum(k, [0.6, 0.36, -1.2], 0x5f6449, [0, 0.4, Math.PI / 2]); k.of(STUFF.cloth).sheet([[-1.8, 1.72, -0.55], [0.15, 1.74, -0.55], [0.3, 0.9, 0.75], [-1.9, 1.05, 0.7]], TARP); return k.bake({ ao: 0.22 }); }

// ------------------------------------------------------------ Above the clouds
/** A broken alpine massif: buttresses and gullies run down from an uneven crest, snow lies on the ledges. */
function peak() {
  const k = new Kit(321).of(STUFF.stone), N = 16, rock: number[] = [], pale: number[] = [], snow: number[] = [], T = [0, 0.16, 0.34, 0.52, 0.68, 0.82, 0.93];
  for (const [x, z, h, w, ph] of [[0, 0, 30, 0.6, 0], [10, 4, 22, 0.55, 2.1], [-11, 3, 17, 0.62, 4], [4, -9, 13, 0.7, 5.2]] as const) {
    const at = (j: number, i: number): V3 => { if (j >= T.length) return [x + h * 0.03, h - 4, z]; const a = (i % N) / N * 6.283, t = T[j]!, rib = Math.sin(a * 3 + ph) * 0.2 + Math.sin(a * 5 - ph * 2 + t * 2) * 0.17 + (i % 2 ? 0.1 : -0.1), r = h * w * (1 - t) ** 1.25 * (1 + rib) + h * 0.012; return [x + Math.sin(a) * r * 1.15 + h * 0.03 * t, t * h - 4 + Math.sin(a * 4 + ph + j * 1.7) * h * 0.035 * (j ? 1 : 0), z + Math.cos(a) * r * 0.85]; };
    for (let j = 0; j < T.length; j++) for (let i = 0; i < N; i++) {
      const a = at(j, i), b = at(j, i + 1), c = at(j + 1, i + 1), d = at(j + 1, i), line = 0.46 + 0.16 * Math.sin(i * 2.4 + ph) + 0.1 * Math.sin(i * 1.1 + j), to = (T[j]! + 0.07 > line) ? snow : (i * 3 + j * 5) % 4 ? rock : pale;
      to.push(...a, ...b, ...c); if (j + 1 < T.length) (to === snow && (i + j) % 5 === 0 ? pale : to).push(...a, ...c, ...d);
    }
  }
  for (const [v, hex] of [[rock, 0x6c6d76], [pale, 0x83838a], [snow, 0xf0f2f4]] as const) { const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(v, 3)); k.add(g, hex, { hard: true, jitter: hex === 0xf0f2f4 ? 0.035 : 0.1 }); }
  return k.bake();
}
function balloon() { // tethered barrage balloon
  const k = new Kit(322).of(STUFF.cloth); k.skin([[0, -2.6, 0, 0.05, 0.05], [0, -2.2, 0, 0.8, 0.8], [0, -0.8, 0, 1.5, 1.5], [0, 0.8, 0, 1.55, 1.55], [0, 2.4, 0, 1.0, 1.0], [0, 3.6, 0, 0.3, 0.3], [0, 3.8, 0, 0.02, 0.02]], 0x9a9c94, { r: F }, 14); for (let i = 0; i < 3; i++) { const a = i * 2.094; k.sheet([[Math.sin(a) * 0.5, Math.cos(a) * 0.5, 2.2], [Math.sin(a) * 2.2, Math.cos(a) * 2.2, 3.6], [Math.sin(a) * 2.0, Math.cos(a) * 2.0, 4.6], [Math.sin(a) * 0.2, Math.cos(a) * 0.2, 3.7]], 0x85877e); } for (const s of [-1, 1]) k.bar([s * 0.9, -1.1, 0], [0, -3, 0], 0.03, 0.03, DARK, 4); k.bar([0, -3, 0], [0, -34, 3], 0.045, 0.045, DARK, 4); return k.bake();
}

// ------------------------------------------------------------ Blackout Base
function searchlight() { const k = new Kit(331).of(STUFF.paint); k.box(2.2, 0.7, 1.6, OLIVE, { p: [0, 0.7, 0], bevel: 0.08 }); k.of(STUFF.rubber); for (const s of [-1, 1]) for (const z of [-0.6, 0.6]) k.cyl(0.4, 0.4, 0.24, 9, BLACK, { p: [s * 1.1, 0.38, z], r: X }); k.of(STUFF.paint).hingeAt(HINGE.spinY, [0, 1.8, 0], 0, 0.32); k.box(0.3, 1.3, 0.2, DARK, { p: [-0.95, 1.7, 0], bevel: 0.04 }); k.box(0.3, 1.3, 0.2, DARK, { p: [0.95, 1.7, 0], bevel: 0.04 }); k.cyl(0.78, 0.66, 0.9, 12, OLIVE, { p: [0, 2.2, 0], r: [1.05, 0, 0] }); k.of(STUFF.plain).cyl(0.7, 0.7, 0.05, 12, 0xeaf6ff, { p: [0, 2.43, 0.4], r: [1.05, 0, 0], glow: 1, jitter: 0 }); return k.bake({ ao: 0.25 }); }
/** Light shaft for the searchlight, drawn as soft streaks by the effects layer; this is only the lamp row. */
function runwayLamp() { const k = new Kit(332).of(STUFF.paint); k.cyl(0.16, 0.26, 0.3, 8, 0x8a7a3a, { p: [0, 0.15, 0] }); k.of(STUFF.plain).ball(0.15, 8, 5, 0xbfe4ff, { p: [0, 0.36, 0], glow: 1, jitter: 0 }); return k.bake(); }
function radar() { const k = new Kit(333).of(STUFF.stone).box(3.4, 1.8, 2.8, CONC2, { p: [0, 0.7, 0], bevel: 0.1 }); k.of(STUFF.paint).cyl(0.4, 0.6, 2.2, 9, DARK, { p: [0, 2.6, 0] }); k.hingeAt(HINGE.spinY, [0, 3.6, 0], 0, 0.8); k.group({ p: [0, 4.9, 0], r: [-0.2, 0, 0] }, () => { k.lathe([[0.05, 0], [1.2, 0.18], [2.2, 0.62], [2.75, 1.05]], 14, PALE, { r: F }); k.lathe([[2.75, 1.08], [2.2, 0.66], [1.2, 0.22], [0.05, 0.05]], 14, DARK, { r: F }); k.bar([0, 0, 0.1], [0, 0, 1.7], 0.05, 0.05, DARK, 5); k.box(0.3, 0.3, 0.3, DARK, { p: [0, 0, 1.75] }); for (let i = 0; i < 3; i++) k.bar([Math.sin(i * 2.094) * 2.2, Math.cos(i * 2.094) * 2.2, 0.62], [0, 0, 1.7], 0.035, 0.035, DARK, 4); }); k.still(); k.of(STUFF.plain).box(0.8, 0.3, 0.04, 0xffc87a, { p: [0.7, 1.0, 1.42], glow: 0.9, bevel: 0 }).ball(0.12, 6, 5, 0xff5a3a, { p: [1.4, 1.8, 1.1], glow: 1 }); return k.bake({ ao: 0.35, split: 1.6 }); }
function controlTower() { const k = new Kit(334).of(STUFF.stone); k.loft([[-1.6, 1.8, 1.5, -0.5, 9.5], [1.6, 1.8, 1.5, -0.5, 9.5]], CONC2, { bevel: 0.2 }); k.box(6, 2.6, 4.4, CONC2, { p: [3, 0.8, 0], bevel: 0.1 }); k.of(STUFF.paint).cyl(2.7, 2.2, 0.6, 8, DARK, { p: [0, 9.7, 0], hard: true }); k.of(STUFF.plain).cyl(2.55, 2.4, 1.4, 8, 0x8fd0c8, { p: [0, 10.7, 0], hard: true, glow: 0.5 }); k.of(STUFF.paint).cyl(2.2, 2.9, 0.5, 8, DARK, { p: [0, 11.6, 0], hard: true }); k.bar([0, 11.8, 0], [0, 15, 0], 0.08, 0.04, DARK, 5); k.of(STUFF.plain).ball(0.16, 6, 5, 0xff5a3a, { p: [0, 15, 0], glow: 1 }); for (let i = 0; i < 4; i++) k.box(0.7, 0.4, 0.05, i % 2 ? 0xffc87a : 0x20282c, { p: [1.4 + i * 1.1, 1.3, 2.22], glow: i % 2 ? 0.8 : 0, bevel: 0 }); return k.bake({ ao: 0.5, split: 2.6 }); }

// ------------------------------------------------------------ Scrap Front
function trench() { const k = new Kit(341); k.of(STUFF.stone).loft([[-3.4, 1.4, 0.5, -0.6, 0.7], [0, 1.6, 0.6, -0.6, 0.95], [3.4, 1.4, 0.5, -0.6, 0.65]], 0x5f4a34, { r: [0, Math.PI / 2, 0], bevel: 0.3 }); bags(k, 5.6, 1, { p: [0, 0.75, 0] }); k.of(STUFF.wood); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.bar([-2.7 + i * 1.8 - s * 0.45, 0, 1.9], [-2.7 + i * 1.8 + s * 0.45, 1.2, 2.0], 0.05, 0.05, WOOD, 4); k.of(STUFF.gunmetal); for (let i = 0; i < 7; i++) k.ring(0.42, 0.016, 3, 8, 0x5b4f48, { p: [-2.8 + i * 0.93, 0.85, 1.95], r: [0.1 * (i % 3), Math.PI / 2 + (i % 2 ? 0.45 : -0.45), 0], hard: true }); return k.bake({ ao: 0.25 }); }
function tank() { const k = new Kit(342).of(STUFF.paint), C = 0x5c5a48, D = 0x4a3b30; k.group({ r: [0.05, 0, 0.12] }, () => { k.loft([[-3.0, 1.1, 1.0, 0.8, 1.3], [-2.0, 1.3, 1.25, 0.6, 1.75], [2.6, 1.3, 1.2, 0.6, 1.8], [3.0, 1.2, 1.1, 0.8, 1.6]], C, { bevel: 0.12 }); k.group({ p: [0.1, 2.1, -0.1], r: [0.12, 0.5, 0.05] }, () => { k.loft([[-1.4, 0.7, 0.55, -0.35, 0.35], [-0.4, 1.1, 0.8, -0.35, 0.55], [1.3, 0.95, 0.75, -0.35, 0.5]], C, { bevel: 0.16 }); k.bar([0, 0.05, -1.3], [0, -0.35, -4.4], 0.13, 0.1, D, 8); k.cyl(0.34, 0.34, 0.12, 9, D, { p: [0.25, 0.6, 0.3], r: [0.8, 0, 0] }); }); for (const s of [-1, 1]) { k.box(0.6, 0.12, 6.2, D, { p: [s * 1.6, 1.5, 0], bevel: 0.03 }); k.of(STUFF.gunmetal); for (let i = 0; i < 5; i++) if (!(s > 0 && i === 3)) k.cyl(0.44, 0.44, 0.4, 9, 0x4c4138, { p: [s * 1.6, 0.5, -2.2 + i * 1.1], r: X }); if (s < 0) for (let i = 0; i < 9; i++) k.box(0.52, 0.09, 0.52, 0x3c342e, { p: [s * 1.6, 0.05, -2.6 + i * 0.64], bevel: 0 }); k.of(STUFF.paint); } }); k.of(STUFF.gunmetal); for (let i = 0; i < 6; i++) k.box(0.52, 0.09, 0.5, 0x3c342e, { p: [2.3 + i * 0.2, 0.06, 1 + i * 0.52], r: [0, 0.4, 0.05 * i], bevel: 0 }); return k.bake({ ao: 0.25, split: 2.5 }); }
function fieldGun() { const k = new Kit(343).of(STUFF.paint), C = 0x5f614c; k.bar([0, 1.25, 0.9], [0, 2.2, -3.4], 0.17, 0.11, C, 9); k.cyl(0.18, 0.16, 0.4, 9, DARK, { p: [0, 2.22, -3.5], r: [Math.PI / 2 - 0.22, 0, 0] }); k.box(0.42, 0.4, 0.9, DARK, { p: [0, 1.2, 1.0], r: [0.22, 0, 0], bevel: 0.05 }); for (const s of [-1, 1]) { k.box(1.0, 1.25, 0.06, C, { p: [s * 0.72, 1.35, -0.35], r: [0.18, s * 0.24, 0], bevel: 0.02 }); k.bar([s * 0.25, 0.75, 0.4], [s * 1.3, 0.1, 4.0], 0.1, 0.08, C, 6); k.box(0.5, 0.4, 0.1, DARK, { p: [s * 1.32, 0.1, 4.0], bevel: 0.02 }); k.of(STUFF.rubber).cyl(0.62, 0.62, 0.24, 12, BLACK, { p: [s * 1.25, 0.6, 0], r: X }); k.of(STUFF.gunmetal).cyl(0.34, 0.34, 0.27, 9, 0x54503e, { p: [s * 1.25, 0.6, 0], r: X }); k.of(STUFF.paint); } bags(k, 4.2, 2, { p: [0, 0, -1.9] }); return k.bake({ ao: 0.2 }); }
function pylon() { const k = new Kit(344).of(STUFF.gunmetal), C = 0x5a5048; k.group({ r: [0.05, 0, 0.14] }, () => { for (const s of [-1, 1]) for (const t of [-1, 1]) k.bar([s * 1.7, -1, t * 1.7], [s * 0.35, 15, t * 0.35], 0.11, 0.07, C, 4, { hard: true }); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const r0 = 1.62 - i * 0.2, r1 = r0 - 0.2, a = j * Math.PI / 2 + Math.PI / 4; k.bar([Math.cos(a) * r0 * 1.41, i * 2.4, Math.sin(a) * r0 * 1.41], [Math.cos(a + Math.PI / 2) * r1 * 1.41, i * 2.4 + 2.4, Math.sin(a + Math.PI / 2) * r1 * 1.41], 0.04, 0.04, C, 3, { hard: true }); } for (const y of [11.5, 13.6]) { k.box(8 - (y - 11) * 1.2, 0.16, 0.16, C, { p: [0, y, 0], bevel: 0 }); for (const s of [-1, 1]) k.cyl(0.1, 0.13, 0.7, 6, 0x8fa39a, { p: [s * (3.6 - (y - 11) * 0.6), y - 0.4, 0] }); } k.bar([3.4, 11, 0], [4.6, 1, 2], 0.025, 0.025, BLACK, 3, { hard: true }); }); return k.bake(); }
function burntTruck(k: Kit) { // shared with the 'tall' obstacle
  const C = 0x4d3a30, D = 0x33291f; k.of(STUFF.paint); k.box(1.9, 0.18, 4.6, D, { p: [0, 0.75, 0], bevel: 0.03 }); k.loft([[-2.4, 0.75, 0.68, 0.85, 1.6], [-1.3, 0.85, 0.8, 0.85, 1.75]], C, { bevel: 0.1 }); k.box(1.9, 0.9, 0.1, C, { p: [0, 1.3, -1.25], bevel: 0.03 }); for (const s of [-1, 1]) { k.box(0.1, 0.8, 1.2, C, { p: [s * 0.93, 1.25, -0.65], bevel: 0.02 }); k.bar([s * 0.9, 1.6, -1.2], [s * 0.85, 2.55, -1.0], 0.045, 0.045, C, 5); k.bar([s * 0.9, 1.6, -0.05], [s * 0.85, 2.5, -0.1], 0.045, 0.045, C, 5); k.of(STUFF.gunmetal); for (const z of [-1.7, 1.5]) k.cyl(0.42, 0.42, 0.24, 9, 0x3b332d, { p: [s * 0.95, 0.38, z], r: [0, 0, Math.PI / 2 + s * 0.06] }); k.of(STUFF.paint); } k.box(1.9, 0.07, 1.1, C, { p: [0, 2.56, -0.55], r: [0.05, 0, 0.04], bevel: 0.02 });
  for (let i = 0; i < 4; i++) k.tube([[-0.95, 0.9, 0.3 + i * 0.62], [-0.95, 2.3, 0.3 + i * 0.62], [-0.5, 2.85, 0.32 + i * 0.62], [0.5, 2.85, 0.32 + i * 0.62], [0.95, 2.3, 0.3 + i * 0.62], [0.95, 0.9, 0.3 + i * 0.62]], () => 0.036, D, 5);
}
export { burntTruck };
function wreckTruck() { const k = new Kit(345); k.group({ r: [0, 0, 0.1], p: [0, -0.15, 0] }, () => burntTruck(k)); return k.bake({ ao: 0.25, split: 1.2 }); }

export const PROPS: Record<WorldId, readonly PropDef[]> = {
  salt: [
    { geo: warship, every: 74, x: [27, 46], s: [0.9, 1.3], chance: 0.85, far: 3.0 }, { geo: hangar, every: 58, x: [29, 37], s: [0.9, 1.15], chance: 0.6, face: true },
    { geo: windPost, every: 29, x: [10.2, 13], s: [0.9, 1.05], chance: 0.85, face: false, top: [1.5, 0.85] }, { geo: mooring, every: 12, x: [9.2, 9.2], s: [0.8, 0.8], chance: 0.62, run: 5, face: true, top: [1.5, 1.0] }, { geo: hulk, every: 33, x: [14, 30], s: [0.8, 1.15], chance: 0.75, top: [3.4, 2.1] },
  ],
  fungal: [
    { geo: canyonWall, every: 17, x: [30, 36], s: [0.9, 1.5], chance: 0.97, face: true, far: 3.4 }, { geo: tent, every: 23, x: [22.5, 25], s: [0.9, 1.05], chance: 0.7, face: false },
    { geo: bunker, every: 41, x: [24, 26], s: [0.85, 1], chance: 0.8, face: false }, { geo: tower, every: 47, x: [11.5, 14], s: [0.9, 1.1], chance: 0.9 }, { geo: dump, every: 14, x: [9.6, 15], s: [0.8, 1.05], chance: 0.75, top: [1.9, 1.35] },
  ],
  sky: [{ geo: peak, every: 47, x: [26, 80], s: [0.9, 1.7], chance: 0.85, far: 3.2, deep: 1 }, { geo: balloon, every: 38, x: [17, 48], s: [0.8, 1.5], chance: 0.75, face: false }],
  glass: [
    { geo: () => transport(), every: 62, x: [31, 40], s: [0.8, 0.95], chance: 0.8, far: 0 }, { geo: controlTower, every: 83, x: [26, 33], s: [0.9, 1.1], chance: 0.9, face: false, far: 3 },
    { geo: radar, every: 49, x: [23.5, 30], s: [0.9, 1.2], chance: 0.8, face: false }, { geo: searchlight, every: 31, x: [10.5, 14], s: [0.85, 1], chance: 0.8 }, { geo: runwayLamp, every: 9, x: [8.6, 8.6], s: [1, 1], chance: 1, face: true },
  ],
  mills: [
    { geo: pylon, every: 42, x: [23, 36], s: [0.9, 1.4], chance: 0.9, far: 3 }, { geo: trench, every: 13, x: [10.4, 12], s: [0.9, 1], chance: 0.8, run: 3, face: false, top: [2.4, 0.95] },
    { geo: tank, every: 34, x: [14, 26], s: [0.95, 1.1], chance: 0.85, top: [2.8, 1.9] }, { geo: fieldGun, every: 45, x: [13, 19], s: [0.9, 1], chance: 0.8, face: false, top: [1.9, 1.3] }, { geo: wreckTruck, every: 27, x: [12.5, 24], s: [0.95, 1.1], chance: 0.6, top: [2.4, 2.1] },
  ],
};

/** Roadside marker: a short steel picket with a pale reflector. The main speed cue. */
export function stake() { const k = new Kit(141).of(STUFF.gunmetal); k.box(0.09, 1.2, 0.05, 0x5b5a4c, { p: [0, 0.5, 0], r: [0, 0, 0.05], bevel: 0 }); k.of(STUFF.plain).box(0.12, 0.2, 0.07, 0xe9dfc4, { p: [-0.02, 0.98, 0], r: [0, 0, 0.05], glow: 0.45, bevel: 0 }).box(0.125, 0.07, 0.075, 0xa8502e, { p: [-0.015, 0.8, 0], r: [0, 0, 0.05], bevel: 0 }); return k.bake(); }

export const GATE_LEN = 30;
/** Checkpoint tunnel between sectors: concrete portal, sandbagged posts, warning lamps, ribbed bore. */
export function gateFrame() {
  const k = new Kit(151), L = GATE_LEN; k.of(STUFF.stone);
  for (const s of [-1, 1]) {
    k.loft([[-L, 3.4, 3.0, -1, 13], [0, 3.4, 3.0, -1, 13]], CONC2, { p: [s * 11.4, 0, 0], bevel: 0.3 }); k.loft([[-3.5, 3.4, 2.6, -1, 16.5], [2.0, 3.8, 2.9, -1, 17]], CONC, { p: [s * 12.6, 0, 0], bevel: 0.3 });
    k.box(0.9, 11, 0.5, CONC, { p: [s * 9.1, 5.5, 2.0], bevel: 0.05 }); k.of(STUFF.paint); for (let i = 0; i < 8; i++) k.box(0.94, 1.32, 0.54, i % 2 ? 0xc9a53a : 0x24241f, { p: [s * 9.1, 0.66 + i * 1.32, 2.0], bevel: 0 });
    bags(k, 3.6, 3, { p: [s * 9.6, 0, 4.2] }); k.of(STUFF.plain).cyl(0.3, 0.36, 0.5, 9, 0xff7a2e, { p: [s * 9.1, 11.4, 2.2], glow: 1 }); k.of(STUFF.gunmetal).cyl(0.42, 0.42, 0.14, 9, DARK, { p: [s * 9.1, 11.1, 2.2] });
    for (let i = 0; i < 6; i++) k.of(STUFF.plain).box(0.16, 0.26, 1.7, i % 2 ? 0xffd890 : 0xffb45a, { p: [s * 8.0, 6.4, -3 - i * 4.6], glow: 1, jitter: 0, bevel: 0 }); k.of(STUFF.gunmetal).bar([s * 7.9, 7.4, 0], [s * 7.9, 7.4, -L], 0.14, 0.14, 0x6d6a5c, 6); k.of(STUFF.stone);
  }
  k.loft([[-L, 9, 8, 11.5, 14.5], [0, 9, 8, 11.5, 14.5]], CONC2, { bevel: 0.2 }); k.loft([[-3, 11, 10.4, 11.7, 16], [2.2, 11, 10.4, 11.7, 16.2]], CONC, { bevel: 0.25 }); stencil(k, '07', 2.4, { p: [0, 13.9, 2.32] }, 0xe4dcc4);
  k.of(STUFF.gunmetal); for (let i = 0; i < 7; i++) { const z = -1.5 - i * 4.5; for (const s of [-1, 1]) { k.bar([s * 8.2, -0.5, z], [s * 7.6, 8.5, z], 0.32, 0.3, 0x5b5a50, 5); k.bar([s * 7.6, 8.5, z], [0, 11.6, z], 0.3, 0.3, 0x5b5a50, 5); } }
  return k.bake({ ao: 0.8, split: 9 });
}
/** One sliding blast leaf; the other is its mirror. */
export function gateDoor() {
  const k = new Kit(152).of(STUFF.paint); k.box(8.2, 11.4, 0.5, 0x5d6250, { p: [4.1, 5.6, 0], bevel: 0.06 }); for (let i = 0; i < 4; i++) k.box(8.3, 0.4, 0.66, 0x474b3c, { p: [4.1, 1.4 + i * 2.9, 0], bevel: 0.05 }); for (const x of [1.4, 4.1, 6.8]) k.box(0.36, 11.2, 0.62, 0x474b3c, { p: [x, 5.6, 0], bevel: 0.05 });
  for (let i = 0; i < 9; i++) k.box(0.7, 1.24, 0.54, i % 2 ? 0xc9a53a : 0x24241f, { p: [0.34, 0.66 + i * 1.24, 0], bevel: 0 }); k.of(STUFF.gunmetal).cyl(0.9, 0.9, 0.7, 14, 0x77766a, { p: [2.7, 5.7, 0], r: F }); for (let i = 0; i < 3; i++) k.box(2.1, 0.2, 0.76, DARK, { p: [2.7, 5.7, 0], r: [0, 0, i * 1.047], bevel: 0 }); return k.bake({ ao: 0.5, split: 3 });
}
