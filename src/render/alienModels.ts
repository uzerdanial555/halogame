import { MAGENTA } from './palettes';
import { HINGE, Kit, STUFF, type Stuff, type V3 } from './build';

/**
 * The Hollow: mineral life from under the dried sea. Loose slabs of basalt, crusted with salt, held in
 * place around a bright core. No faces, limbs or armour; they move by sliding and locking plates.
 * Magenta belongs to cores and emitters alone. Everything faces +z, toward the truck.
 */
const BASALT = 0x3a3b41, SLATE = 0x4a4c53, DEEP = 0x26272c, SALT = 0xcfc7b6, STRAND = 0xf6e6cc;
const POLISH: Stuff = [0.24, 0.12, 0];
const F: V3 = [Math.PI / 2, 0, 0], X: V3 = [0, 0, Math.PI / 2];

/** While set, slabs lose their second layer and strands are left out: the same creature, for far away. */
let far = false;
export function distant<T>(make: () => T): T { far = true; try { return make(); } finally { far = false; } }

/** An uneven many-sided slab: rough flanks, one polished break, salt on its upper face. `n` sides. */
function slab(k: Kit, p: V3, r: V3, w: number, h: number, d: number, n = 6, crust = true) {
  k.group({ p, r }, () => {
    const q = k.rand(0, 6), taper = k.rand(0.8, 0.94);
    k.of(STUFF.stone).cyl(0.5 * taper, 0.5, 1, n, k.rand() > 0.5 ? BASALT : SLATE, { s: [w, h, d], r: [0, q, 0], hard: true, jitter: 0.16 });
    if (far) { if (crust) k.sheet([[-w * 0.3, h * 0.5 + 0.05, -d * 0.3], [-w * 0.34, h * 0.5 + 0.05, d * 0.28], [w * 0.3, h * 0.5 + 0.05, d * 0.32], [w * 0.36, h * 0.5 + 0.05, -d * 0.26]], SALT, { jitter: 0.08 }); return; }
    k.of(POLISH).cyl(0.5 * taper * 0.9, 0.5 * taper, 0.07, n, SLATE, { p: [0, h * 0.5 + 0.02, 0], s: [w, 1, d], r: [0, q, 0], hard: true, jitter: 0.05 });
    if (crust) k.of(STUFF.stone).cyl(0.3, 0.4 * taper, 0.05, n - 1, SALT, { p: [w * 0.05, h * 0.5 + 0.07, -d * 0.04], s: [w, 1, d], r: [0, q + 0.5, 0], hard: true, jitter: 0.08 });
  });
}
function core(k: Kit, p: V3, r: number, s: V3 = [1, 1, 1]) { if (far) { k.of(STUFF.plain).gem(r * 1.15, MAGENTA, { p, s, glow: 1, jitter: 0 }).gem(r * 0.7, 0xffc4e6, { p: [p[0], p[1], p[2] + r * 0.6], s, glow: 1, jitter: 0 }); return; } k.of(STUFF.plain).ball(r, 8, 6, MAGENTA, { p, s, glow: 1, jitter: 0 }); k.ball(r * 0.62, 6, 5, 0xffc4e6, { p: [p[0], p[1], p[2] + r * 0.5], s, glow: 1, jitter: 0 }); }
const strand = (k: Kit, a: V3, b: V3) => far ? k : k.of(STUFF.plain).bar(a, b, 0.018, 0.018, STRAND, 4, { glow: 0.9, hard: true });
const spike = (k: Kit, p: V3, r: V3, h: number, w = 0.2) => k.of(POLISH).cyl(0.01, w, h, 5, SLATE, { p, r, hard: true, jitter: 0.2 });

/** Skitter: five uneven stone legs round an off-centre core. Low: jump it. */
export function skitter() {
  const k = new Kit(401), legs = [[-1, -0.6, 1.5], [-1, 0.55, 1.75], [1, -0.75, 1.62], [1, 0.0, 1.4], [1, 0.75, 1.7]] as const;
  legs.forEach(([s, z, reach], i) => {
    const hip: V3 = [s * 0.5, 0.72, z * 0.8]; k.hingeAt(HINGE.stride, hip, i * 2.4, 0.36);
    slab(k, [s * 0.92, 0.92, z], [0, 0, s * -1.25], 0.34, 0.74, 0.3, 5, false); slab(k, [s * reach * 0.94, 0.46, z * 1.3], [0, 0.3, s * 0.22], 0.27, 0.98, 0.25, 5, i % 2 === 0); strand(k, hip, [s * 1.2, 1.02, z * 1.1]);
  });
  k.hingeAt(HINGE.bob, [0, 0.72, 0], 0, 0.05); core(k, [0.2, 0.74, 0.22], 0.34);
  slab(k, [-0.36, 0.86, -0.12], [0.1, 0.2, 0.28], 0.86, 0.34, 1.5, 6); slab(k, [0.6, 0.98, -0.2], [0.05, -0.3, -0.36], 0.6, 0.28, 1.2, 5); slab(k, [0.1, 0.42, 0.0], [0, 0.4, 0], 1.0, 0.2, 1.2, 6, false); slab(k, [0.08, 1.16, -0.4], [-0.24, 0.5, 0.05], 0.6, 0.18, 0.6, 5);
  for (const p of [[-0.4, 0.86, 0.5], [0.62, 0.96, 0.3], [0.1, 0.46, 0.5]] as V3[]) strand(k, [0.2, 0.74, 0.25], p); return k.still().bake({ ao: 0.12 });
}
/** Grinder: a wheel of interlocking slabs that opens to show its core. Tall and spiked: never ram it. */
export function grinder() {
  const k = new Kit(402), c: V3 = [0, 1.3, 0]; k.hingeAt(HINGE.spinX, c, 0, -7); core(k, c, 0.62, [1.7, 1, 1]);
  for (const s of [-1, 1]) { slab(k, [s * 1.3, 1.3, 0], [0, 0, s * -Math.PI / 2], 1.8, 0.3, 1.8, 7); spike(k, [s * 1.66, 1.3, 0], [0, 0, s * -Math.PI / 2], 0.6, 0.3); }
  k.hingeAt(HINGE.plate, c, 0, 0.55); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, y = 1.3 + Math.cos(a) * 0.98, z = Math.sin(a) * 0.98; k.group({ p: [0, y, z], r: [a, 0, 0] }, () => { k.of(STUFF.stone).loft([[-0.42, 1.2, 1.05, -0.13, 0.15], [0.42, 1.12, 0.96, -0.13, 0.13]], i % 2 ? BASALT : SLATE, { hard: true, jitter: 0.14 }); k.box(1.5, 0.05, 0.44, SALT, { p: [i % 2 ? 0.2 : -0.25, 0.15, 0], bevel: 0 }); for (let j = 0; j < 3; j++) spike(k, [-0.8 + j * 0.8 + (i % 2) * 0.16, 0.36, 0], [0, 0, 0], 0.52, 0.16); }); }
  return k.still().bake({ ao: 0.14 });
}
/** Bulwark: a two-lane wall of stacked slabs walking on pillars. Sheds slabs as it is worn down. */
export function bulwark() {
  const k = new Kit(403); for (let i = 0; i < 6; i++) { const x = -3 + (i % 3) * 3, z = i < 3 ? 1.4 : -1.5, ph = i * 2.1; k.hingeAt(HINGE.piston, [x, 0.7, z], ph, 0.2); slab(k, [x, 0.72, z], [0, i, 0.04], 0.95, 1.7, 0.95, 6, false); }
  k.still(); slab(k, [0, 1.35, 0], [0, 0, 0], 7.4, 0.5, 4.8, 8, false); core(k, [0.5, 2.3, 1.15], 0.72); core(k, [-2.2, 2.0, 1.5], 0.34); core(k, [2.7, 2.9, 1.2], 0.3);
  const wall: [number, number, number, number, number, number][] = [[-2.7, 2.1, 1.55, 1.9, 1.3, 0.9], [-0.95, 1.95, 1.8, 1.5, 0.9, 0.85], [2.1, 2.05, 1.7, 1.9, 1.2, 0.95], [-1.4, 3.05, 1.4, 2.1, 1.1, 0.95], [1.5, 3.3, 1.35, 2.3, 0.95, 0.9], [-2.9, 3.2, 0.9, 1.3, 1.0, 1.3], [3.1, 3.1, 0.7, 1.3, 1.1, 1.4], [0.1, 4.0, 0.7, 2.4, 0.8, 1.5]];
  wall.forEach(([x, y, z, w, h, d], i) => { k.hingeAt(HINGE.shed, [x, y, z], 0.2 + ((i * 5) % 8) * 0.1, 0.05); slab(k, [x, y, z], [0.04, i, 0.06 * (i % 3 - 1)], w * 1.2, h, d * 1.35, 6); });
  k.still(); for (let i = 0; i < 5; i++) slab(k, [-2.8 + i * 1.4, 2.5 + (i % 2) * 0.6, -1.2], [0, i, 0.08 * (i - 2)], 1.7, 2.0, 1.5, 6); for (const p of [[-1.4, 2.8, 1.8], [1.6, 3.2, 1.7], [2.2, 2, 2.1], [-0.6, 2, 2.2]] as V3[]) strand(k, [0.5, 2.3, 1.4], p); return k.bake({ ao: 0.24 });
}
/** A knapped flake: ragged outline [x, z], thick along an off-centre ridge, sharp all round. Salt cakes one end. */
function flake(k: Kit, c: V3, r: V3, edge: readonly (readonly [number, number])[], ridge: readonly [V3, V3], under: number, salt: V3) {
  k.group({ p: c, r }, () => {
    const [a, b] = ridge, n = edge.length, near = (q: readonly [number, number]) => Math.hypot(q[0] - a[0], q[1] - a[2]) < Math.hypot(q[0] - b[0], q[1] - b[2]) ? a : b, at = (q: readonly [number, number]): V3 => [q[0], 0, q[1]], low: V3 = [(a[0] + b[0]) / 2, -under, (a[2] + b[2]) / 2];
    for (let i = 0; i < n; i++) {
      const p = edge[i]!, q = edge[(i + 1) % n]!, u = near(p), v = near(q), hex = i % 3 === 0 ? SLATE : i % 3 === 1 ? BASALT : 0x42444a;
      k.of(i % 4 === 1 ? POLISH : STUFF.stone).sheet([at(p), at(q), u], hex, { hard: true, jitter: 0.12 }); if (u !== v) k.sheet([at(q), v, u], hex, { hard: true, jitter: 0.12 });
      k.of(STUFF.stone).sheet([at(q), at(p), low], DEEP, { hard: true, jitter: 0.14 });
    }
    k.rock(0.34, SALT, { p: salt, s: [1.5, 0.35, 1.1], hard: true });
  });
}
/** Shard Skiff: three unequal flakes floating round a core; they lock before it fires. */
export function shardSkiff() {
  const k = new Kit(404); core(k, [0, 0, 0.2], 0.4); core(k, [0, -0.34, 0.95], 0.17);
  k.hingeAt(HINGE.gather, [-1.25, 0.22, -0.2], 0, 0.42);
  flake(k, [-1.25, 0.22, -0.2], [0.05, 0.16, 0.3], [[0.75, 1.2], [0.2, 0.9], [-0.35, 1.75], [-0.75, 0.6], [-1.25, 0.1], [-0.7, -0.9], [-0.95, -1.9], [0.05, -1.35], [0.6, -0.5]], [[-0.1, 0.34, 0.55], [-0.35, 0.2, -0.95]], 0.24, [-0.2, 0.2, 0.05]);
  k.hingeAt(HINGE.gather, [1.0, 0.42, -0.35], 2.1, 0.5);
  flake(k, [1.0, 0.42, -0.35], [-0.04, -0.24, -0.42], [[-0.5, 0.7], [0.3, 1.45], [0.45, 0.5], [0.95, -0.2], [0.35, -0.65], [0.1, -1.4], [-0.55, -0.6]], [[0.1, 0.32, 0.4], [0.05, 0.18, -0.55]], 0.2, [0.12, 0.18, -0.2]);
  k.hingeAt(HINGE.gather, [0.18, -0.6, -0.3], 4.2, 0.36);
  flake(k, [0.18, -0.6, -0.3], [0.1, 0.1, Math.PI + 0.1], [[0.45, 0.75], [-0.3, 0.95], [-0.6, -0.1], [-0.2, -1.2], [0.15, -2.2], [0.55, -0.7]], [[0, 0.3, 0.2], [0.1, 0.16, -1.0]], 0.18, [0, 0.12, -0.5]);
  k.still(); for (const p of [[-0.9, 0.25, 0.1], [0.75, 0.4, 0], [0.15, -0.5, -0.2], [-0.9, 0.2, -0.8]] as V3[]) strand(k, [0, 0, 0.1], p); return k.bake({ ao: 0.16 });
}
/** Rotor Hound: a derelict unmanned rotorcraft, overgrown and flown by Hollow crystal. */
export function rotorHound() {
  const k = new Kit(405), M = 0x6a6d6c, D = 0x44474a, R = 0x74492f; k.of(STUFF.paint);
  k.loft([[-2.2, 0.1, 0.08, -0.05, 0.2], [-1.0, 0.24, 0.2, -0.2, 0.3], [0.5, 0.4, 0.3, -0.36, 0.42], [1.35, 0.34, 0.22, -0.34, 0.3], [1.85, 0.14, 0.1, -0.2, 0.08]], M, { bevel: 0.08 }); k.box(0.6, 0.1, 0.9, R, { p: [0, 0.43, 0.1], bevel: 0.03 }); k.sheet([[0, 0.2, -2.0], [0, 1.0, -2.5], [0, 0.95, -2.1], [0, 0.25, -1.4]], R);
  for (const s of [-1, 1]) {
    k.of(STUFF.gunmetal).bar([s * 0.3, 0.25, 0.1], [s * 1.5, 0.42, 0.1], 0.09, 0.07, D, 6); k.of(STUFF.paint).ring(0.98, 0.06, 4, 9, s > 0 ? M : R, { p: [s * 1.62, 0.45, 0.1], r: [Math.PI / 2 + 0.16, s * 0.1, s > 0 ? 2.5 : -0.6], arc: s > 0 ? 2.2 : 3.7 }); k.of(STUFF.gunmetal).cyl(0.13, 0.17, 0.4, 7, D, { p: [s * 1.62, 0.42, 0.1] }); for (let i = 0; i < 3; i++) k.bar([s * 1.62, 0.36, 0.1], [s * 1.62 + Math.sin(i * 2.094) * 0.95, 0.42, 0.1 + Math.cos(i * 2.094) * 0.95], 0.025, 0.025, D, 4);
    k.hingeAt(HINGE.spinY, [s * 1.62, 0.6, 0.1], 0, s * 31); for (let i = 0; i < 4; i++) k.box(0.9, 0.018, 0.12, 0x1d1e20, { p: [s * 1.62 + Math.cos(i * 1.571) * 0.46, 0.6, 0.1 + Math.sin(i * 1.571) * 0.46], r: [0.2, -i * 1.571, 0], bevel: 0 }); k.still();
    // skids folded like shins, loose cables
    k.bar([s * 0.3, -0.3, 0.7], [s * 0.62, -0.75, 0.3], 0.04, 0.04, D, 5); k.bar([s * 0.62, -0.75, 0.3], [s * 0.5, -0.8, 1.3], 0.045, 0.03, D, 5); k.tube([[s * 0.36, 0.1, 0.6], [s * 0.6, -0.25, 0.2], [s * 0.34, -0.1, -0.6]], () => 0.025, 0x1f1d1c, 5);
  }
  k.of(STUFF.gunmetal).cyl(0.2, 0.15, 0.4, 8, D, { p: [0, -0.42, 1.35], r: F }); core(k, [0, -0.42, 1.58], 0.17); // crystal bursting out of the spine, one engine and the split nose
  const grow = (p: V3, r: V3, h: number, w: number, pale: boolean) => k.group({ p, r }, () => { k.of(POLISH).cyl(w * 0.82, w, h * 0.7, 5, pale ? SALT : SLATE, { p: [0, h * 0.35, 0], hard: true, jitter: 0.16 }).cyl(0.01, w * 0.82, h * 0.3, 5, pale ? 0xe8e2d2 : BASALT, { p: [0, h * 0.85, 0], hard: true, jitter: 0.16 }); });
  grow([0.05, 0.3, 0.55], [0.35, 0, -0.35], 1.0, 0.17, false); grow([-0.2, 0.3, 0.3], [0.1, 0, 0.55], 0.75, 0.13, true); grow([0.1, 0.3, 0.05], [-0.25, 0, -0.1], 1.35, 0.19, false); grow([0.25, 0.25, -0.3], [-0.5, 0, -0.8], 0.85, 0.13, true); grow([-0.15, 0.25, -0.6], [-0.7, 0, 0.4], 0.95, 0.14, false); grow([0.05, 0.2, -1.2], [-0.8, 0, -0.5], 0.6, 0.1, true);
  grow([1.5, 0.4, 0.15], [0.5, 0, -0.9], 0.8, 0.14, false); grow([1.55, 0.4, -0.1], [-0.6, 0, -0.3], 0.6, 0.11, true); grow([-0.22, -0.1, 1.2], [1.2, 0, 0.7], 0.7, 0.12, false); grow([0.24, 0.0, 1.25], [1.3, 0, -0.6], 0.55, 0.1, true); return k.bake({ ao: 0.13 });
}
/** The Anvil: a slab-sided carrier above a broken ring of engines. Outer plates tear off in thirds. */
export function anvil() {
  const k = new Kit(406); slab(k, [0, 2.6, -3], [0, 0.1, 0], 21, 3.6, 11, 8, false); slab(k, [-3, 5.2, -3.6], [0, 0.5, 0.05], 13, 2.0, 8, 7); slab(k, [5.4, 4.9, -4], [0, 1.2, -0.08], 8, 1.4, 6.5, 6);
  k.of(STUFF.stone).loft([[-3.2, 3.6, 5.2, -0.6, 1.6], [2.4, 3.2, 4.8, -0.6, 1.4]], DEEP, { hard: true });
  const plates: [number, number, number, number, number, number, number][] = [[-8.2, 2.4, 2.0, 5.2, 3.4, 1.6, 0.3], [-3.6, 3.4, 2.7, 5.0, 3.0, 1.5, 0.62], [2.2, 3.5, 2.8, 5.4, 2.8, 1.5, 0.3], [7.6, 2.7, 2.2, 5.6, 3.6, 1.7, 0.62], [-10.2, 1.2, -3, 2.2, 4.6, 6.0, 0.62], [10.2, 1.4, -3.2, 2.2, 4.4, 6.4, 0.3]];
  plates.forEach(([x, y, z, w, h, d, at], i) => { k.hingeAt(HINGE.shed, [x, y, z], at, 0.12); slab(k, [x, y, z], [0.12 * (i % 2 ? 1 : -1), 0, 0.05 * (i - 2.5)], w * 1.15, h, d * 1.2, 7); });
  // engines: two thirds of a ring, one piece missing, hot only on the inside
  k.still(); for (let i = 0; i < 7; i++) { const a = -0.6 + i * 0.72; slab(k, [Math.sin(a) * 6.2, -1.9 + 0.2 * Math.sin(i * 2), -3 + Math.cos(a) * 4.2], [0.1, a, 0.16], 2.7, 1.7, 1.9, 6, false); k.of(STUFF.plain).box(1.4, 0.3, 0.9, 0xffb070, { p: [Math.sin(a) * 6.0, -2.86, -3 + Math.cos(a) * 4.0], r: [0, a, 0], glow: 1, bevel: 0 }); }
  for (let i = 0; i < 6; i++) spike(k, [-8 + i * 3.1, 6.2 + (i % 3) * 0.6, -4.4 + (i % 2)], [0.2 * (i % 2 ? 1 : -1), 0, 0.12 * (i - 2.5)], 3 + (i % 3) * 1.3, 0.6); return k.bake({ ao: 0.7 });
}
/** One laser emitter: a caged core on a stub. The sim's weak points sit here. */
export function emitter() { const k = new Kit(407); core(k, [0, 0, 0.35], 0.8); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.5; slab(k, [Math.cos(a) * 1.0, Math.sin(a) * 1.0, 0.1], [0, 0, a - Math.PI / 2], 0.85, 0.42, 1.5, 5, false); } slab(k, [0, 0.2, -0.9], F, 1.7, 0.8, 1.6, 6, false); return k.bake({ ao: 0.2 }); }
/** Darter: the Skitter's airborne kin. */
export function darter() { const k = new Kit(408); core(k, [0.1, 0, 0.3], 0.3); for (const [c, r, w, h, d, ph] of [[[-0.7, 0.12, 0], [0.1, 0.1, 0.35], 1.0, 0.24, 1.9, 0], [[0.72, 0.2, -0.1], [0, -0.2, -0.45], 0.8, 0.22, 1.5, 2], [[0.05, -0.34, -0.1], [0, 0.3, 0], 0.8, 0.2, 1.4, 4]] as [V3, V3, number, number, number, number][]) { k.hingeAt(HINGE.gather, c, ph, 0.26); slab(k, c, r, w, h, d, 5); } k.still(); strand(k, [0.1, 0, 0.3], [-0.6, 0.1, 0.4]); strand(k, [0.1, 0, 0.3], [0.65, 0.18, 0.3]); return k.bake({ ao: 0.12 }); }
/** Spinner: the Grinder's airborne kin, a spiked wheel turning face-on. */
export function spinner() { const k = new Kit(409), c: V3 = [0, 0, 0]; core(k, [0, 0, 0.25], 0.55); k.hingeAt(HINGE.spinZ, c, 0, 4.2); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; k.group({ r: [0, 0, a] }, () => { slab(k, [0, 1.02, 0], [0, 0.2, 0.12], 0.98, 0.72, 0.9, 6); spike(k, [0, 1.66, 0], [0, 0, 0], 0.6, 0.24); }); } return k.still().bake({ ao: 0.14 }); }

// ---------------------------------------------------------------- the swarm: few triangles, strong outlines
/** One rough splinter, `h` tall about its own middle: a crooked four-sided crystal, eight faces. */
const splinter = (k: Kit, p: V3, r: V3, w: number, h: number, hex: number) => k.of(STUFF.stone).gem(1, hex, { p, r, s: [w, h, w * 0.8], hard: true, jitter: 0.2 });

/** Mite: five loose shards of salt and basalt tumbling round one spark. Built round the origin. */
export function mite() {
  const k = new Kit(441); k.of(STUFF.plain).gem(0.13, 0xff7cc6, { glow: 1, jitter: 0 });
  const put: [number, V3, V3, number, number, number][] = [[0, [0.24, 0.05, 0.02], [0.2, 0.3, 0.4], 0.12, 0.3, BASALT], [1.4, [-0.22, 0.1, 0.05], [0.6, 0, -0.5], 0.13, 0.27, SALT], [2.9, [0.05, -0.1, 0.25], [1.1, 0.4, 0], 0.1, 0.31, SLATE], [4.1, [0, 0.2, -0.21], [-0.8, 0.2, 0.9], 0.11, 0.24, SALT], [5.2, [-0.12, -0.21, -0.14], [0.3, 0.9, 1.2], 0.12, 0.25, DEEP]];
  put.forEach(([ph, p, r, w, h, hex], i) => { k.hingeAt(HINGE.orbit, [0, 0, 0], ph, 4.2 + (i % 3) * 1.1); splinter(k, p, r, w, h, hex); }); return k.still().bake();
}
/** Spitter: a slab of basalt, split down the middle, standing on three stone splints. The halves lean apart to charge a bolt between them. */
export function spitter() {
  const k = new Kit(442), H = 0.92;
  for (let i = 0; i < 3; i++) { // three straight splints, set wide like a surveyor's stand
    const a = i * 2.094 + 0.35, x = Math.sin(a), z = Math.cos(a); k.hingeAt(HINGE.stilt, [x * 0.24, H, z * 0.24], i * 2.094, 0.36);
    k.of(STUFF.stone).bar([x * 0.2, H + 0.12, z * 0.2], [x * 0.78, 0, z * 0.78], 0.105, 0.04, i === 1 ? SLATE : BASALT, 4, { hard: true });
    k.gem(1, SALT, { p: [x * 0.52, 0.42, z * 0.52], s: [0.1, 0.13, 0.1], hard: true });
  }
  k.still(); slab(k, [0, H, 0], [0, 0.3, 0], 0.72, 0.17, 0.66, 6, false);
  for (const s of [-1, 1]) {
    k.hingeAt(HINGE.fork, [s * 0.04, H + 0.1, 0], s, s * -0.4);
    // one half of a standing slab: flat where it split, broken off square at the top, salt caked on the outer edge
    const up = s > 0 ? 1.42 : 1.2; k.group({ p: [s * 0.015, H + 0.09, 0] }, () => {
      const w = s * 0.27, D = 0.25, ring = (y: number, k0: number, k1: number): V3[] => [[0, y, D * k0], [w * k1, y, D * 0.8 * k0], [w * k1 * 0.94, y, -D * 0.85 * k0], [0, y, -D * k0]], q = ring(0, 0.82, 0.8), m = ring(up * 0.62, 1.05, 1.1), t = ring(up, 0.9, 0.72); t[0] = [0, up * 0.93, D * 0.9]; t[2] = [w * 0.66, up * 0.86, -D * 0.7];
      const face = (a: V3, b: V3, c: V3, d: V3, hex: number) => k.of(STUFF.stone).sheet1([a, b, c, d], s > 0, hex);
      for (let j = 0; j < 3; j++) { face(q[j]!, q[j + 1]!, m[j + 1]!, m[j]!, j === 1 ? SLATE : BASALT); face(m[j]!, m[j + 1]!, t[j + 1]!, t[j]!, j === 1 ? SALT : SLATE); } face(t[0]!, t[1]!, t[2]!, t[3]!, SALT);
      const lit = (a: V3, b: V3, c: V3, d: V3, hex: number) => k.of(STUFF.plain).sheet1([a, b, c, d], s > 0, hex, 0.95); lit(q[3]!, q[0]!, m[0]!, m[3]!, 0xb3166f); lit(m[3]!, m[0]!, t[0]!, t[3]!, MAGENTA);
      k.gem(1, 0xffa6d8, { p: [0, up * 0.8, 0], s: [0.035, 0.16, 0.12], glow: 1, jitter: 0 });
    });
  }
  k.still(); k.of(STUFF.plain).gem(1, 0xff7cc6, { p: [0, H + 0.02, 0.3], s: [0.16, 0.09, 0.09], glow: 1, jitter: 0 }); return k.bake({ ao: 0.1 });
}
/** Lobber: a squat crown of leaning slabs round a hollow bowl. Slow, heavy, always sitting down. */
export function lobber() {
  const k = new Kit(443), N = 7;
  for (let i = 0; i < N; i++) {
    const a = i / N * 6.283, x = Math.sin(a), z = Math.cos(a), h = 1.02 + 0.3 * Math.sin(i * 2.3); k.hingeAt(HINGE.piston, [x, 0.4, z], i * 1.8, 0.025);
    k.group({ r: [0, a, 0] }, () => { k.of(STUFF.stone).loft([[0.72, 0.36, 0.46, 0.06, h * 0.86], [1.12, 0.5, 0.38, 0, h]], i % 2 ? BASALT : SLATE, { r: [0.16, 0, 0], hard: true, jitter: 0.16 }); if (i % 2 === 0) k.sheet([[-0.36, h - 0.1, 0.88], [-0.34, h - 0.19, 1.26], [0.34, h - 0.19, 1.27], [0.36, h - 0.1, 0.9]], SALT); });
  }
  // the bowl, seen from inside, with heat in the bottom
  k.still(); const at = (r: number, y: number, i: number): V3 => [Math.sin(i / 8 * 6.283) * r, y, Math.cos(i / 8 * 6.283) * r];
  for (let i = 0; i < 8; i++) { k.of(STUFF.stone).sheet1([at(0.84, 0.92, i), at(0.84, 0.92, i + 1), at(0.42, 0.46, i + 1), at(0.42, 0.46, i)], true, DEEP); k.of(STUFF.plain).sheet1([at(0.42, 0.46, i), at(0.42, 0.46, i + 1), [0, 0.4, 0]], true, i % 2 ? 0xff8a3a : 0xffb45a, 1); }
  k.of(STUFF.stone).cyl(0.95, 1.05, 0.3, 7, DEEP, { p: [0, 0.2, 0], hard: true });
  for (const [x, y, z] of [[0.62, 0.52, 1.02], [-0.6, 0.46, 1.03], [0.02, 0.36, 1.2]] as V3[]) k.of(STUFF.plain).gem(0.12, MAGENTA, { p: [x, y, z], s: [1.6, 0.7, 0.7], glow: 1, jitter: 0 }); return k.bake({ ao: 0.14 });
}
/** What a Lobber throws: a lump of basalt split by its own heat. */
export function burningRock() { const k = new Kit(444); k.of(STUFF.stone).rock(0.5, 0x3b2a26, { hard: true, s: [1.1, 0.9, 1], jitter: 0.25 }); for (let i = 0; i < 7; i++) { const a = i * 2.4, y = -0.75 + i * 0.25, r = Math.sqrt(1 - y * y); k.of(STUFF.plain).gem(0.2, i % 2 ? 0xff5a1e : 0xffa030, { p: [Math.sin(a) * r * 0.41, y * 0.36, Math.cos(a) * r * 0.37], glow: 1, jitter: 0 }); } return k.bake(); }
/** A Spitter's bolt: white-hot sliver, magenta sheath, long thinning tail. Flies toward +z, nose at the origin. */
export function bolt() {
  const k = new Kit(445).of(STUFF.plain), o = { glow: 1, jitter: 0, hard: true }; k.gem(1, MAGENTA, { p: [0, 0, -0.55], s: [0.13, 0.13, 0.62], ...o }); k.gem(1, 0xffffff, { p: [0, 0.02, -0.34], s: [0.085, 0.15, 0.42], ...o });
  k.cyl(0.1, 0.008, 2.6, 4, 0xe0187f, { p: [0, 0, -1.9], r: F, ...o }); return k.bake();
}

// ---------------------------------------------------------------- wreckage
export function bitSlab() { const k = new Kit(411); slab(k, [0, 0, 0], [0.1, 0, 0], 0.8, 0.22, 0.6, 5); return k.bake(); }
export function bitShard() { const k = new Kit(412); slab(k, [0, 0, 0], X, 0.26, 1.2, 0.24, 5, false); return k.bake(); }
export function bitPanel() { const k = new Kit(413).of(STUFF.paint); k.box(1.0, 0.05, 0.7, 0x6a6d62, { r: [0.1, 0, 0.1], bevel: 0 }); k.box(0.5, 0.07, 0.3, 0x74492f, { p: [0.2, 0.02, 0], bevel: 0 }); return k.bake(); }
export function bitRotor() { const k = new Kit(414).of(STUFF.gunmetal); k.cyl(0.14, 0.14, 0.3, 7, 0x44474a, {}); for (let i = 0; i < 3; i++) k.box(0.95, 0.03, 0.14, 0x26282a, { p: [Math.cos(i * 2.094) * 0.5, 0.05, Math.sin(i * 2.094) * 0.5], r: [0.2, -i * 2.094, 0], bevel: 0 }); return k.bake(); }
export function bitPlank() { const k = new Kit(415).of(STUFF.wood); k.box(1.1, 0.08, 0.2, 0x94744c, { bevel: 0 }); return k.bake(); }
export function bitEmber() { const k = new Kit(416); core(k, [0, 0, 0], 0.24, [1, 1.4, 1]); return k.bake(); }
export function bitTar() { const k = new Kit(417).of(STUFF.stone); k.cyl(0.5, 0.46, 0.24, 6, 0x4b4945, { s: [1.3, 1, 0.9], hard: true }); k.cyl(0.46, 0.34, 0.3, 6, 0x7a5a40, { p: [0, -0.26, 0], s: [1.2, 1, 0.85], hard: true }); return k.bake(); }

/** Enemy rocket: a blunt basalt slug lashed into four rusted vanes, red band so it reads against smoke. Flies toward -z. */
export function rocket() {
  const k = new Kit(431); k.of(STUFF.paint).cyl(0.17, 0.2, 1.5, 9, 0x5c5a58, { r: [Math.PI / 2, 0, 0] }); k.of(STUFF.plain).cyl(0.205, 0.205, 0.26, 9, 0xd8321e, { p: [0, 0, -0.42], r: [Math.PI / 2, 0, 0], glow: 0.4 }); k.of(STUFF.stone).cyl(0.03, 0.19, 0.5, 6, 0x2c2e36, { p: [0, 0, -0.98], r: [-Math.PI / 2, 0, 0], hard: true });
  k.of(STUFF.paint); for (let i = 0; i < 4; i++) k.group({ r: [0, 0, i * Math.PI / 2] }, () => { k.sheet([[0.16, 0, 0.2], [0.5, 0, 0.66], [0.5, 0, 0.95], [0.16, 0, 0.78]], 0x7a4a34); }); return k.bake();
}
