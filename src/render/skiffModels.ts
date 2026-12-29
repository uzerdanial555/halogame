import { BONE, RUST, TEAL } from './palettes';
import { HINGE, Kit, type V3 } from './build';

const DEEP = 0x9c3a1e, DARK = 0x2a2830, STEEL = 0x6f7480, BRASS = 0xd9962f, ROPE = 0xc9a878, WOOD = 0x8a5a3a;

/** Hard points: x side, z along the hull (forward is -z). Wheels hang from these. */
export const WHEEL_Z = [-2.25, 0.0, 2.15] as const;
export const WHEEL_X = 1.52;
export const WHEEL_R = 0.72;
export const GUN = { y: 2.72, z: 1.95 } as const;

export function hull() {
  const k = new Kit(11);
  // Long low wedge with a turned-up prow, like a tide-worn doorstop
  k.loft([[-3.7, 0.16, 0.1, 0.92, 1.1], [-2.7, 0.55, 0.42, 0.62, 1.22], [-1.0, 0.95, 0.72, 0.56, 1.36], [0.9, 1.05, 0.82, 0.58, 1.44], [2.5, 0.98, 0.9, 0.66, 1.5], [3.05, 0.8, 0.98, 0.9, 1.46]], RUST);
  // bone deck planks, uneven on purpose
  for (let i = 0; i < 6; i++) k.box(0.2, 0.05, 2.3 + k.rand(-0.3, 0.3), BONE, { p: [-0.5 + i * 0.2, 1.33 + i % 2 * 0.012, -1.75 + k.rand(-0.1, 0.1)], r: [0.075, 0, 0], jitter: 0.1 });
  k.box(0.16, 0.12, 2.2, DEEP, { p: [0, 1.36, -2.45], r: [0.12, 0, 0] });
  // side skirts with painted bands
  for (const s of [-1, 1]) {
    k.box(0.09, 0.44, 2.4, BONE, { p: [s * 0.98, 1.02, 0.1], r: [0, 0, s * 0.3] });
    k.box(0.1, 0.12, 2.4, TEAL, { p: [s * 1.035, 0.86, 0.1], r: [0, 0, s * 0.3], jitter: 0.05 });
    for (let i = 0; i < 5; i++) k.cyl(0.035, 0.035, 0.06, 5, DARK, { p: [s * 0.98, 1.17, -0.85 + i * 0.48], r: [0, 0, Math.PI / 2] });
    // running boards, rope coils, jerrycan
    k.box(0.36, 0.06, 1.25, WOOD, { p: [s * 1.22, 0.66, 1.1] });
    k.ring(0.19, 0.055, 5, 9, ROPE, { p: [s * 1.06, 1.02, 1.45], r: [0, Math.PI / 2, 0] });
    k.box(0.2, 0.42, 0.3, s < 0 ? 0x3c6f6a : 0xb58a3c, { p: [s * 1.12, 1.03, 2.1] });
    k.cyl(0.05, 0.05, 0.12, 5, DARK, { p: [s * 1.12, 1.29, 2.18] });
    // prow lamps
    k.cyl(0.15, 0.11, 0.2, 8, DARK, { p: [s * 0.36, 1.13, -3.05], r: [Math.PI / 2, 0, 0] });
    k.cyl(0.12, 0.12, 0.03, 8, 0xfff0c0, { p: [s * 0.36, 1.13, -3.17], r: [Math.PI / 2, 0, 0], glow: 1, jitter: 0 });
  }
  // prow: split ram-blade and a bent whisker aerial with a pennant
  k.bar([0, 1.05, -3.6], [0, 1.62, -3.95], 0.07, 0.02, STEEL, 4);
  k.hingeAt(HINGE.cloth, [0, 1.6, -3.9], 0.4, 0.22).sheet([[0, 1.62, -3.92], [0, 1.4, -3.88], [0, 1.52, -3.2]], TEAL).still();
  // windbreak
  k.sheet([[-0.6, 1.36, -1.72], [0.6, 1.36, -1.72], [0.44, 1.74, -1.42], [-0.44, 1.74, -1.42]], 0x9fd8d2, { jitter: 0.02 });
  k.bar([-0.44, 1.74, -1.42], [0.44, 1.74, -1.42], 0.035, 0.035, DARK, 4);
  // cockpit well
  k.box(1.0, 0.16, 1.15, DARK, { p: [0, 1.38, -0.72] });
  k.box(0.72, 0.5, 0.14, DEEP, { p: [0, 1.62, -0.06], r: [-0.12, 0, 0] });
  // engine: ribbed barrel under the gun deck, twin upswept stacks
  k.cyl(0.42, 0.42, 1.3, 9, DARK, { p: [0, 1.18, 2.72], r: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 4; i++) k.ring(0.43, 0.045, 4, 10, STEEL, { p: [0, 1.18, 2.35 + i * 0.28] });
  for (const s of [-1, 1]) {
    k.bar([s * 0.5, 1.15, 2.6], [s * 0.82, 1.35, 3.1], 0.1, 0.1, STEEL, 6);
    k.bar([s * 0.82, 1.35, 3.1], [s * 0.95, 1.95, 3.45], 0.1, 0.14, STEEL, 6);
    k.cyl(0.12, 0.09, 0.03, 6, 0xff9a3c, { p: [s * 0.955, 1.97, 3.46], glow: 0.9, r: [0.5, 0, 0] });
  }
  // stern board: hand-cut plate with three painted bars
  k.box(1.5, 0.3, 0.07, BONE, { p: [0, 0.98, 3.1], r: [0.2, 0, 0] });
  for (let i = 0; i < 3; i++) k.box(0.11, 0.24, 0.05, DEEP, { p: [-0.42 + i * 0.2, 0.98, 3.15], r: [0.2, 0, 0.3] });
  for (const s of [-1, 1]) k.box(0.18, 0.1, 0.05, 0xff7a30, { p: [s * 0.6, 0.98, 3.16], r: [0.2, 0, 0], glow: 0.9 });
  // gun deck
  k.cyl(0.82, 0.95, 0.24, 14, DARK, { p: [0, 1.52, GUN.z] });
  k.ring(0.86, 0.07, 5, 18, BRASS, { p: [0, 1.66, GUN.z], r: [Math.PI / 2, 0, 0] });
  // raked mast with a tattered three-corner sail
  const mast: V3 = [0.0, 1.4, 0.42];
  k.bar(mast, [0, 4.35, 1.2], 0.085, 0.045, WOOD, 6);
  k.bar([0, 1.75, 0.5], [0, 2.0, -1.5 + 0.2], 0.04, 0.03, WOOD, 5);
  k.hingeAt(HINGE.cloth, [0, 2.4, 0.7], 0, 0.085);
  const foot: V3[] = [[0, 1.86, 0.44], [0, 2.02, 0.12], [0, 1.9, -0.12], [0, 2.1, -0.42], [0, 1.98, -0.72], [0, 2.12, -1.24]];
  const luff: V3[] = [[0, 4.25, 1.15], [0, 3.45, 0.9], [0, 2.65, 0.67], [0, 1.86, 0.44]];
  const leech: V3[] = [[0, 2.12, -1.24], [0, 2.72, -0.62], [0, 2.86, -0.62], [0, 3.42, 0.12], [0, 3.55, 0.1], [0, 4.25, 1.15]];
  k.sheet([luff[2]!, ...foot], BONE, { jitter: 0.05 });
  k.sheet([luff[2]!, ...leech.slice(0, 3)], RUST, { jitter: 0.05 });
  k.sheet([luff[2]!, leech[2]!, leech[3]!, luff[1]!], BONE, { jitter: 0.05 });
  k.sheet([luff[1]!, leech[3]!, leech[4]!, leech[5]!], RUST, { jitter: 0.05 });
  k.sheet([[0.012, 2.7, 0.2], [0.012, 2.9, 0.24], [0.012, 2.86, -0.08], [0.012, 2.66, -0.1]], 0x3c8f88);
  k.sheet([[-0.012, 2.7, 0.2], [-0.012, 2.9, 0.24], [-0.012, 2.86, -0.08], [-0.012, 2.66, -0.1]], 0x3c8f88);
  k.hingeAt(HINGE.cloth, [0, 4.3, 1.2], 1, 0.3).sheet([[0, 4.4, 1.2], [0, 4.2, 1.2], [0, 4.24, 1.75], [0, 4.33, 2.3]], TEAL).still();
  return k.bake();
}

/** Side armour that shears off as the hull is lost. Origin at its hinge. */
export function sidePlate(side: number) {
  const k = new Kit(side > 0 ? 5 : 6);
  k.group({ r: [0, 0, side * 0.32] }, () => {
    k.box(0.12, 0.6, 1.5, BONE, { p: [0, -0.28, 0] });
    k.box(0.14, 0.14, 1.5, RUST, { p: [0, -0.1, 0] });
    for (let i = 0; i < 4; i++) k.box(0.15, 0.3, 0.12, DEEP, { p: [0, -0.4, -0.52 + i * 0.34], r: [0.5, 0, 0] });
    for (let i = 0; i < 4; i++) k.cyl(0.05, 0.05, 0.18, 5, DARK, { p: [0, 0, -0.6 + i * 0.4], r: [0, 0, Math.PI / 2] });
  });
  return k.bake();
}

export function wheel() {
  const k = new Kit(3);
  const q: V3 = [0, 0, Math.PI / 2];
  // faceted tyre with raised paddles, wire-thin spokes, dished hub
  k.group({ r: [0, Math.PI / 2, 0] }, () => { k.ring(0.6, 0.13, 6, 14, 0x34303a); k.ring(0.47, 0.04, 4, 14, BRASS); });
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; k.box(0.3, 0.07, 0.11, 0x4a4450, { p: [0, Math.cos(a) * 0.71, Math.sin(a) * 0.71], r: [a, 0, 0] }); }
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2, s = i % 2 ? 1 : -1;
    k.bar([s * 0.1, Math.cos(a) * 0.1, Math.sin(a) * 0.1], [0, Math.cos(a + 0.3) * 0.5, Math.sin(a + 0.3) * 0.5], 0.035, 0.028, i === 0 ? TEAL : BONE, 4);
  }
  k.cyl(0.15, 0.15, 0.32, 7, RUST, { r: q });
  return k.bake();
}

/** Unit-length arm along +x; stretched between hull and hub each frame. */
export function arm() {
  const k = new Kit(4);
  k.box(1, 0.13, 0.2, STEEL, { p: [0.5, 0, 0] });
  k.box(0.6, 0.15, 0.1, RUST, { p: [0.45, 0.02, 0] });
  k.cyl(0.11, 0.11, 0.26, 6, DARK, { p: [0, 0, 0], r: [Math.PI / 2, 0, 0] });
  return k.bake();
}
/** Coil-over strut, unit length up +y. */
export function strut() {
  const k = new Kit(4);
  k.cyl(0.035, 0.035, 1, 5, STEEL, { p: [0, 0.5, 0] });
  for (let i = 0; i < 5; i++) k.ring(0.1, 0.03, 4, 7, 0xe8b04a, { p: [0, 0.2 + i * 0.14, 0], r: [Math.PI / 2 + 0.25, 0, 0] });
  return k.bake();
}

export function junoTorso() {
  const k = new Kit(21);
  k.cyl(0.3, 0.38, 0.55, 8, 0x3a4250, { p: [0, 0.28, 0] });
  // air bottle and hose
  k.cyl(0.13, 0.13, 0.5, 7, BRASS, { p: [0.13, 0.5, 0.36] }); k.cyl(0.13, 0.13, 0.5, 7, 0xb87a28, { p: [-0.13, 0.5, 0.36] });
  k.ring(0.17, 0.035, 4, 7, DARK, { p: [0, 0.82, 0.3], r: [0, Math.PI / 2, 0], arc: Math.PI });
  // chunky shoulder shells
  for (const s of [-1, 1]) {
    k.ball(0.25, 7, 5, BONE, { p: [s * 0.42, 0.72, 0], s: [1, 0.8, 1.1] });
    k.ring(0.24, 0.035, 4, 8, RUST, { p: [s * 0.43, 0.68, 0], r: [Math.PI / 2, 0, s * 0.4] });
  }
  // patched poncho: panels hang from the collar and ripple
  const n = 11, patch = [0x1f8f88, 0x2aa198, 0x17766f, 0x2aa198, 0xc9b184, 0x1f8f88, 0x17766f, 0xb5673a, 0x2aa198, 0x1f8f88, 0x17766f];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, m = (a + b) / 2;
    const at = (t: number, r: number, y: number): V3 => [Math.sin(t) * r * 1.12, y, Math.cos(t) * r];
    k.hingeAt(HINGE.cloth, [Math.sin(m) * 0.34, 0.8, Math.cos(m) * 0.3], i * 1.7, 0.1);
    k.sheet([at(a, 0.24, 0.92), at(b, 0.24, 0.92), at(b, 0.52, 0.52), at(a, 0.52, 0.52)], patch[i]!);
    k.sheet([at(a, 0.52, 0.52), at(b, 0.52, 0.52), at(b, 0.66, 0.2), at(m, 0.72, 0.04 + (i % 3) * 0.07), at(a, 0.66, 0.2)], patch[(i + 4) % n]!);
  }
  k.still();
  k.ring(0.24, 0.07, 5, 10, BRASS, { p: [0, 0.94, 0], r: [Math.PI / 2, 0, 0] });
  return k.bake();
}

export function junoHead() {
  const k = new Kit(22);
  k.ball(0.38, 12, 9, BRASS, { p: [0, 0.36, 0], jitter: 0.07 });
  k.ring(0.385, 0.03, 4, 14, 0x9a6420, { p: [0, 0.36, 0], r: [0, Math.PI / 2, 0] });
  // one big round window and two small off-centre ports
  k.cyl(0.24, 0.26, 0.12, 10, 0x9a6420, { p: [0, 0.38, -0.34], r: [Math.PI / 2, 0, 0] });
  k.cyl(0.19, 0.19, 0.03, 10, 0x8ff0e4, { p: [0, 0.38, -0.41], r: [Math.PI / 2, 0, 0], glow: 0.8 });
  for (const s of [-1, 1]) {
    k.cyl(0.11, 0.12, 0.09, 8, 0x9a6420, { p: [s * 0.36, 0.42, 0.04], r: [0, 0, Math.PI / 2] });
    k.cyl(0.075, 0.075, 0.02, 8, 0x8ff0e4, { p: [s * 0.41, 0.42, 0.04], r: [0, 0, Math.PI / 2], glow: 0.7 });
  }
  // crown valve, back tally mark
  k.cyl(0.05, 0.08, 0.14, 6, STEEL, { p: [0.08, 0.77, 0.03] }); k.box(0.2, 0.035, 0.05, STEEL, { p: [0.08, 0.85, 0.03], r: [0, 0.6, 0] });
  k.box(0.09, 0.24, 0.03, TEAL, { p: [0, 0.44, 0.375], r: [-0.2, 0, 0], jitter: 0.03 });
  return k.bake();
}

/** Upper-body limb: shoulder at origin, reaching along -z. */
export function sleeve(cloth: number, glove: number, len: number) {
  const k = new Kit(cloth);
  k.bar([0, 0, 0], [0, -0.13, -len * 0.5], 0.12, 0.1, cloth, 6);
  k.bar([0, -0.13, -len * 0.5], [0, 0, -len], 0.11, 0.12, cloth, 6);
  k.ring(0.115, 0.03, 4, 7, glove, { p: [0, -0.04, -len * 0.82] });
  k.box(0.17, 0.14, 0.2, glove, { p: [0, 0, -len - 0.05] });
  return k.bake();
}

export function tiller() {
  const k = new Kit(24);
  k.cyl(0.07, 0.1, 0.45, 6, DARK, { p: [0, 0.2, 0] });
  k.bar([-0.42, 0.44, 0.1], [0.42, 0.44, 0.1], 0.04, 0.04, WOOD, 5);
  for (const s of [-1, 1]) k.bar([s * 0.4, 0.44, 0.1], [s * 0.4, 0.56, 0.22], 0.05, 0.05, BRASS, 5);
  k.ball(0.09, 6, 4, BRASS, { p: [0, 0.46, 0.1] });
  return k.bake();
}

export function bramTorso() {
  const k = new Kit(31);
  // stands behind the gun, facing -z. Feet at y=0.
  for (const s of [-1, 1]) { k.bar([s * 0.2, 0, 0.05], [s * 0.16, 0.6, 0], 0.15, 0.17, 0x2f3b4a, 6); k.box(0.24, 0.14, 0.36, DARK, { p: [s * 0.2, 0.05, -0.02] }); }
  k.cyl(0.38, 0.3, 0.62, 8, 0x3b4a5c, { p: [0, 0.88, 0] });
  k.ring(0.34, 0.06, 4, 9, WOOD, { p: [0, 0.68, 0], r: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 3; i++) k.cyl(0.05, 0.05, 0.2, 5, BRASS, { p: [-0.2 + i * 0.2, 0.66, 0.36] });
  // enormous quilted shoulder rolls
  const quilt = [0xc98a52, 0xb8743e, 0xdba468];
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++)
    k.ball(0.29 - i * 0.02, 7, 5, quilt[i]!, { p: [s * (0.3 + i * 0.19), 1.26 - i * 0.12, 0.02], s: [0.52, 0.92, 1.12], r: [0, 0, s * (-0.3 - i * 0.25)] });
  k.ball(0.33, 8, 5, 0xb8743e, { p: [0, 1.24, 0.1], s: [1.1, 0.72, 1] });
  // stitched cross on the back
  k.box(0.05, 0.36, 0.03, BONE, { p: [0, 1.0, 0.37], r: [0.06, 0, 0.5] }); k.box(0.05, 0.36, 0.03, BONE, { p: [0, 1.0, 0.37], r: [0.06, 0, -0.5] });
  return k.bake();
}

export function bramHead() {
  const k = new Kit(32);
  k.cyl(0.21, 0.24, 0.34, 7, 0x39434f, { p: [0, 0.2, 0] });
  // welder's plate: tall slab, single slit
  k.loft([[-0.32, 0.2, 0.15, -0.02, 0.46], [-0.22, 0.25, 0.19, -0.04, 0.5]], 0xd9d2c2);
  k.box(0.32, 0.055, 0.03, 0x8ff0e4, { p: [0, 0.3, -0.325], glow: 1, jitter: 0 });
  k.ring(0.24, 0.035, 4, 9, RUST, { p: [0, 0.32, 0], r: [Math.PI / 2, 0, 0] });
  for (const s of [-1, 1]) k.cyl(0.07, 0.07, 0.07, 6, RUST, { p: [s * 0.25, 0.32, -0.04], r: [0, 0, Math.PI / 2] });
  k.box(0.1, 0.05, 0.3, 0x5b6672, { p: [0, 0.4, 0.02] });
  // scarf wrap
  k.ring(0.23, 0.09, 5, 9, BONE, { p: [0, 0.0, 0.02], r: [Math.PI / 2, 0, 0] });
  k.ring(0.24, 0.05, 4, 9, TEAL, { p: [0, 0.09, 0.02], r: [Math.PI / 2 + 0.12, 0, 0] });
  return k.bake();
}

/** Mount and body of the gun. Origin at the trunnion; barrel group is separate. */
export function gunBody() {
  const k = new Kit(41);
  k.box(0.3, 0.32, 0.8, 0x4b5360, { p: [0, 0, 0.05] });
  k.box(0.34, 0.1, 0.5, RUST, { p: [0, 0.17, 0.05] });
  for (const s of [-1, 1]) k.box(0.06, 0.36, 0.5, BONE, { p: [s * 0.4, -0.02, -0.35], r: [0, s * 0.35, 0] });
  // side drum feeding a belt
  k.cyl(0.24, 0.24, 0.2, 9, 0x3c6f6a, { p: [0.33, -0.05, 0.12], r: [0, 0, Math.PI / 2] });
  k.cyl(0.08, 0.08, 0.24, 6, BRASS, { p: [0.35, -0.05, 0.12], r: [0, 0, Math.PI / 2] });
  // harpoon rail on the left
  k.box(0.1, 0.08, 1.2, DARK, { p: [-0.32, 0.1, -0.35] });
  k.bar([-0.12, -0.08, 0.45], [-0.16, 0.02, 0.62], 0.04, 0.04, WOOD, 5); k.bar([0.12, -0.08, 0.45], [0.16, 0.02, 0.62], 0.04, 0.04, WOOD, 5);
  return k.bake();
}
/** Four-tube rotating cluster; vents around it take the heat glow. */
export function gunBarrels() {
  const k = new Kit(42);
  const f: V3 = [Math.PI / 2, 0, 0];
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; k.cyl(0.05, 0.05, 1.45, 6, 0x828a96, { p: [Math.cos(a) * 0.1, Math.sin(a) * 0.1, -0.75], r: f }); }
  for (let i = 0; i < 4; i++) k.cyl(0.19, 0.19, 0.05, 8, 0x5b6470, { p: [0, 0, -0.22 - i * 0.16], r: f });
  k.cyl(0.18, 0.2, 0.12, 8, BRASS, { p: [0, 0, -1.4], r: f });
  return k.bake();
}
export function gunYoke() {
  const k = new Kit(43);
  k.cyl(0.62, 0.72, 0.1, 12, 0x4b5360, { p: [0, 1.72, 0] });
  for (const s of [-1, 1]) { k.bar([s * 0.38, 1.74, -0.42], [s * 0.24, 2.66, -0.42], 0.08, 0.06, RUST, 5); }
  k.box(0.6, 0.08, 0.12, DARK, { p: [0, 2.3, -0.42] });
  k.box(0.9, 0.5, 0.05, 0x7a4630, { p: [0, 2.08, -0.5], r: [0.12, 0, 0] });
  k.box(0.5, 0.1, 0.06, BONE, { p: [0, 2.1, -0.54], r: [0.12, 0, 0.4] });
  return k.bake();
}
export function harpoon() {
  const k = new Kit(44);
  const f: V3 = [Math.PI / 2, 0, 0];
  k.cyl(0.05, 0.05, 1.1, 6, BONE, { p: [0, 0, 0], r: f });
  k.cyl(0.0, 0.14, 0.42, 5, TEAL, { p: [0, 0, -0.72], r: [-Math.PI / 2, 0, 0], glow: 0.45 });
  for (let i = 0; i < 3; i++) k.box(0.02, 0.26, 0.24, RUST, { p: [Math.sin(i * 2.094) * 0.12, Math.cos(i * 2.094) * 0.12, 0.46], r: [0, 0, -i * 2.094] });
  return k.bake();
}
