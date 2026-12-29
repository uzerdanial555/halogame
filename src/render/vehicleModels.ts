import { BONE, RUST, TEAL } from './palettes';
import { HINGE, Kit, type V3 } from './build';

/** The salvage truck: upright, boxy, open-topped, mended with whatever was lying about. Forward is -z. */
const DEEP = 0x9c3a1e, DARK = 0x2c2a31, RUBBER = 0x34313a, STEEL = 0x7b808b, BRASS = 0xd9962f, ROPE = 0xc9a878, WOOD = 0x8a5a3a, CANVAS = 0xd8c39a, SEA = 0x2f8f88;
const F: V3 = [Math.PI / 2, 0, 0], X: V3 = [0, 0, Math.PI / 2];

export const WHEEL_Z = [-1.55, 1.5] as const;
export const WHEEL_X = 1.2;
export const WHEEL_R = 0.66;
/** steering wheel hub, driver's hips, gun ring, trunnion */
export const HELM: V3 = [0.46, 1.68, -0.66];
export const SEAT: V3 = [0.46, 1.2, -0.02];
export const GUN = { y: 2.62, z: 1.12, back: -0.2, reach: 1.95 } as const;
export const DECK = 0.98;

export function body() {
  const k = new Kit(11);
  // ladder frame, axles' cross-members
  for (const s of [-1, 1]) k.box(0.16, 0.18, 4.3, DARK, { p: [s * 0.55, 0.72, 0] });
  for (const z of [-1.55, 0, 1.5]) k.box(1.3, 0.14, 0.18, DARK, { p: [0, 0.7, z] });
  // tub: flat sides, cut-down doorways, open bed
  k.box(1.86, 0.12, 2.75, DARK, { p: [0, 0.92, 0.75] });
  for (const s of [-1, 1]) {
    k.box(0.1, 0.62, 0.62, RUST, { p: [s * 0.93, 1.23, -0.68] });
    k.box(0.1, 0.3, 0.85, RUST, { p: [s * 0.93, 1.05, 0.0] });
    k.box(0.1, 0.56, 1.72, RUST, { p: [s * 0.93, 1.22, 1.28] });
    k.box(0.14, 0.09, 1.74, BONE, { p: [s * 0.93, 1.53, 1.28] });
    // flat-topped wings over each tyre
    k.box(0.5, 0.09, 1.22, DEEP, { p: [s * 1.17, 1.4, -1.55] }); k.box(0.5, 0.3, 0.09, DEEP, { p: [s * 1.17, 1.28, -2.13], r: [0.5, 0, 0] });
    k.box(0.48, 0.09, 1.2, DEEP, { p: [s * 1.17, 1.4, 1.5] });
    // side step and a teal rubbing strake
    k.box(0.3, 0.08, 1.2, WOOD, { p: [s * 1.08, 0.74, -0.02] });
    k.box(0.05, 0.1, 1.5, TEAL, { p: [s * 0.995, 1.34, 1.3] });
  }
  k.box(1.86, 0.5, 0.1, RUST, { p: [0, 1.2, 2.12] }); k.box(1.9, 0.09, 0.14, BONE, { p: [0, 1.49, 2.12] });
  // bonnet: a plain flat-sided box, patched, held shut with rope
  k.box(1.36, 0.66, 1.42, RUST, { p: [0, 1.2, -1.62], bevel: 0.08 });
  k.box(1.24, 0.06, 1.3, BONE, { p: [0, 1.545, -1.62] });
  k.box(0.5, 0.05, 0.44, SEA, { p: [-0.3, 1.585, -1.36], r: [0, 0.12, 0] }); k.box(0.38, 0.05, 0.32, 0xb58a3c, { p: [0.36, 1.585, -1.98], r: [0, -0.2, 0] });
  for (let i = 0; i < 4; i++) k.cyl(0.024, 0.024, 0.05, 6, DARK, { p: [-0.3 + (i % 2 ? 0.19 : -0.19), 1.615, -1.36 + (i > 1 ? 0.16 : -0.16)] });
  for (const z of [-1.28, -1.96]) { k.box(1.4, 0.045, 0.05, ROPE, { p: [0, 1.6, z] }); for (const s of [-1, 1]) k.box(0.045, 0.4, 0.05, ROPE, { p: [s * 0.705, 1.4, z] }); }
  // nose: decking boards for a grille, two odd lamps, a timber bumper lashed on
  k.box(1.2, 0.5, 0.06, DARK, { p: [0, 1.2, -2.33] });
  for (let i = 0; i < 4; i++) k.box(1.12, 0.07, 0.08, i % 2 ? WOOD : CANVAS, { p: [0, 1.03 + i * 0.115, -2.36], r: [0, 0, (i % 2 ? 1 : -1) * 0.012] });
  for (const s of [-1, 1]) {
    k.box(0.32, 0.32, 0.2, DARK, { p: [s * 0.86, 1.2, -2.16] }); k.cyl(0.12, 0.12, 0.05, 12, 0xfff0c0, { p: [s * 0.86, 1.2, -2.28], r: F, glow: 1, jitter: 0 }); k.ring(0.13, 0.025, 6, 14, BRASS, { p: [s * 0.86, 1.2, -2.27] });
  }
  k.box(2.1, 0.24, 0.24, WOOD, { p: [0, 0.8, -2.48] }); for (const x of [-0.8, 0.8]) for (let i = 0; i < 3; i++) k.ring(0.17, 0.035, 6, 12, ROPE, { p: [x - 0.08 + i * 0.08, 0.8, -2.48], r: [0, Math.PI / 2, 0] });
  k.cyl(0.13, 0.13, 0.5, 10, STEEL, { p: [0, 0.98, -2.5], r: X }); k.cyl(0.16, 0.16, 0.3, 12, ROPE, { p: [0, 0.98, -2.5], r: X });
  // snorkel up the left pillar
  k.bar([-0.72, 1.36, -1.25], [-0.98, 1.5, -1.05], 0.065, 0.065, DARK, 8); k.bar([-0.98, 1.48, -1.05], [-0.98, 2.24, -0.96], 0.065, 0.065, DARK, 8); k.cyl(0.11, 0.1, 0.16, 10, TEAL, { p: [-0.98, 2.3, -0.955] }); k.cyl(0.07, 0.12, 0.05, 10, DARK, { p: [-0.98, 2.4, -0.955] });
  // windscreen: a flat welded frame with a centre post; glass long gone but for one corner
  k.group({ p: [0, 1.52, -0.94], r: [0.1, 0, 0] }, () => {
    for (const s of [-1, 1]) k.box(0.08, 0.72, 0.08, BONE, { p: [s * 0.84, 0.36, 0] });
    k.box(1.76, 0.08, 0.08, BONE, { p: [0, 0.72, 0] }); k.box(1.76, 0.08, 0.08, BONE, { p: [0, 0.03, 0] }); k.box(0.05, 0.7, 0.05, BONE, { p: [0, 0.36, 0] });
    k.sheet([[-0.8, 0.07, 0], [-0.03, 0.07, 0], [-0.2, 0.3, 0], [-0.52, 0.36, 0], [-0.8, 0.62, 0]], 0xa9dcd8, { glow: 0.1 }); k.bar([0.45, 0.06, -0.05], [0.68, 0.42, -0.05], 0.015, 0.012, DARK, 5);
  });
  // cab: dash, dials, seats, a crate where a passenger might go
  k.box(1.66, 0.26, 0.24, DEEP, { p: [0, 1.5, -0.84] }); for (let i = 0; i < 3; i++) k.cyl(0.055, 0.055, 0.03, 10, i ? 0x9ff0e0 : 0xffd890, { p: [0.24 + i * 0.16, 1.55, -0.71], r: F, glow: 0.7 });
  k.box(0.56, 0.16, 0.52, SEA, { p: [SEAT[0], 1.06, 0.02] }); k.box(0.56, 0.56, 0.14, SEA, { p: [SEAT[0], 1.36, 0.3], r: [0.12, 0, 0] });
  k.box(0.6, 0.42, 0.62, 0xb5824c, { p: [-0.44, 1.2, -0.12], r: [0, 0.06, 0] }); k.box(0.62, 0.07, 0.1, BONE, { p: [-0.44, 1.38, -0.3], r: [0, 0.06, 0] }); k.box(0.62, 0.07, 0.1, BONE, { p: [-0.44, 1.38, 0.06], r: [0, 0.06, 0] });
  k.skin([[-0.44, 1.42, -0.12, 0.2, 0.16], [-0.45, 1.5, -0.12, 0.25, 0.2], [-0.42, 1.6, -0.1, 0.16, 0.12], [-0.42, 1.64, -0.1, 0.05, 0.05]], CANVAS);
  // roll hoop, braced back to the bed
  for (const s of [-1, 1]) { k.bar([s * 0.86, 1.1, 0.5], [s * 0.86, 2.12, 0.5], 0.055, 0.055, BONE, 8); k.bar([s * 0.86, 2.12, 0.5], [s * 0.74, 2.24, 0.5], 0.055, 0.055, BONE, 8); k.bar([s * 0.86, 2.08, 0.5], [s * 0.88, 1.55, 1.1], 0.042, 0.042, BONE, 8); k.cyl(0.075, 0.075, 0.26, 10, TEAL, { p: [s * 0.86, 1.8, 0.5] }); k.ball(0.057, 8, 6, BONE, { p: [s * 0.86, 2.12, 0.5] }); }
  k.bar([-0.74, 2.24, 0.5], [0.74, 2.24, 0.5], 0.055, 0.055, BONE, 8);
  // jerrycans on both flanks, rope, a rolled awning
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
    const z = 0.52 + i * 0.27; if (i && s > 0) { k.ring(0.17, 0.05, 7, 14, ROPE, { p: [1.06, 1.24, 0.82], r: [0, Math.PI / 2, 0] }); k.ring(0.13, 0.045, 7, 14, ROPE, { p: [1.1, 1.23, 0.82], r: [0, Math.PI / 2, 0] }); continue; }
    k.box(0.17, 0.44, 0.24, i ? BONE : s < 0 ? SEA : 0xc79a3e, { p: [s * 1.07, 1.24, z], bevel: 0.045 }); k.box(0.18, 0.05, 0.25, DARK, { p: [s * 1.07, 1.26, z] }); k.box(0.05, 0.05, 0.14, DARK, { p: [s * 1.07, 1.49, z] }); k.cyl(0.03, 0.03, 0.06, 8, DARK, { p: [s * 1.07, 1.49, z - 0.09] });
  }
  k.cyl(0.12, 0.12, 1.1, 10, CANVAS, { p: [-0.74, 1.66, 1.42], r: F }); for (const z of [1.1, 1.72]) k.ring(0.125, 0.022, 6, 14, TEAL, { p: [-0.74, 1.66, z] });
  // tail: plate, lamps, tow eye, bent exhaust
  k.box(1.9, 0.18, 0.16, DARK, { p: [0, 0.8, 2.28] }); k.ring(0.08, 0.03, 6, 12, STEEL, { p: [-0.35, 0.74, 2.4], r: [0, Math.PI / 2, 0] });
  for (const s of [-1, 1]) k.box(0.2, 0.12, 0.06, 0xff7a30, { p: [s * 0.82, 1.02, 2.19], glow: 0.9 });
  k.box(0.62, 0.3, 0.05, BONE, { p: [-0.56, 1.26, 2.19], r: [0, 0, -0.04] }); for (let i = 0; i < 3; i++) k.box(0.07, 0.2, 0.05, DEEP, { p: [-0.74 + i * 0.14, 1.26, 2.215], r: [0, 0, 0.3] });
  k.bar([-0.7, 0.68, 1.0], [-0.7, 0.68, 2.3], 0.06, 0.06, STEEL, 8); k.bar([-0.7, 0.68, 2.28], [-0.78, 0.8, 2.52], 0.06, 0.08, STEEL, 8);
  // whip aerial with a strip of teal
  k.bar([-0.86, 1.55, 2.02], [-0.92, 3.3, 2.2], 0.022, 0.01, DARK, 6);
  k.hingeAt(HINGE.cloth, [-0.92, 3.2, 2.2], 1, 0.28).sheet([[-0.92, 3.28, 2.2], [-0.915, 3.08, 2.18], [-0.915, 3.12, 2.6], [-0.92, 3.18, 2.96], [-0.92, 3.24, 2.62]], TEAL).still();
  k.group({ p: [0.24, 1.32, 2.36], r: [0, Math.PI / 2, 0], s: 0.86 }, () => tyre(k));
  return k.bake();
}

/** Bolt-on door plate that shears off as the hull is lost. Origin at its top edge. */
export function sidePlate(side: number) {
  const k = new Kit(side > 0 ? 5 : 6);
  k.box(0.09, 0.5, 0.84, BONE, { p: [0, -0.24, 0] }); k.box(0.1, 0.12, 0.84, TEAL, { p: [side * 0.01, -0.09, 0] });
  k.box(0.1, 0.22, 0.3, DEEP, { p: [side * 0.015, -0.32, 0.16 * side], r: [0.14, 0, 0] });
  for (const y of [-0.05, -0.44]) for (const z of [-0.36, 0.36]) k.cyl(0.03, 0.03, 0.14, 8, DARK, { p: [0, y, z], r: X });
  return k.bake();
}

function tyre(k: Kit) {
  k.group({ r: [0, 0, -Math.PI / 2] }, () => {
    k.lathe([[0.36, -0.2], [0.5, -0.235], [0.6, -0.2], [0.635, -0.1], [0.64, 0], [0.635, 0.1], [0.6, 0.2], [0.5, 0.235], [0.36, 0.2]], 20, RUBBER);
    k.lathe([[0.39, 0.21], [0.36, 0.17], [0.28, 0.06], [0.14, 0.04], [0.02, 0.02]], 16, BONE); k.lathe([[0.02, -0.02], [0.14, -0.04], [0.28, -0.06], [0.36, -0.17], [0.39, -0.21]], 16, BONE);
    for (const s of [-1, 1]) { k.cyl(0.11, 0.13, 0.12, 9, RUST, { p: [0, s * 0.09, 0] }); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; k.cyl(0.026, 0.026, 0.05, 6, DARK, { p: [Math.cos(a) * 0.19, s * 0.065, Math.sin(a) * 0.19] }); } }
    k.ring(0.385, 0.028, 6, 18, TEAL, { p: [0, 0.205, 0], r: F }); k.ring(0.385, 0.028, 6, 18, TEAL, { p: [0, -0.205, 0], r: F });
  });
  // chunky staggered blocks round the shoulders
  for (let i = 0; i < 18; i++) { const a = (i + 0.5) / 18 * Math.PI * 2, s = i % 2 ? 1 : -1; k.box(0.24, 0.07, 0.15, 0x3e3a45, { p: [s * 0.1, Math.cos(a) * 0.635, Math.sin(a) * 0.635], r: [a, 0, 0], bevel: 0.022 }); }
}
export function wheel() { const k = new Kit(3); tyre(k); return k.bake(); }

/** Unit-length arm along +x; stretched between frame and hub each frame. */
export function arm() { const k = new Kit(4); for (const z of [-0.14, 0.14]) k.bar([0, 0, z], [1, 0, z * 0.3], 0.045, 0.045, STEEL, 7); k.box(0.34, 0.07, 0.24, RUST, { p: [0.4, 0, 0] }); return k.bake(); }
/** Long-travel coil, unit length up +y. */
export function strut() { const k = new Kit(4); k.cyl(0.035, 0.035, 1, 8, STEEL, { p: [0, 0.5, 0] }); for (let i = 0; i < 7; i++) k.ring(0.095, 0.024, 6, 12, 0xf0b23c, { p: [0, 0.14 + i * 0.115, 0], r: [Math.PI / 2 + 0.2, 0, 0] }); return k.bake(); }

/** Wheel in its own plane, facing +z, so spinning about z steers it. */
export function helm() { const k = new Kit(24); k.ring(0.2, 0.026, 7, 18, DARK); k.box(0.38, 0.045, 0.025, WOOD); k.box(0.045, 0.2, 0.025, WOOD, { p: [0, -0.1, 0] }); k.cyl(0.05, 0.05, 0.05, 10, BRASS, { r: F }); k.bar([0, 0, -0.02], [0, 0, -0.26], 0.028, 0.028, DARK, 7); k.ring(0.205, 0.032, 7, 6, TEAL, { arc: 0.5, r: [0, 0, 1.32] }); return k.bake(); }

export function gunYoke() {
  const k = new Kit(43);
  k.cyl(0.5, 0.56, 0.1, 14, DARK, { p: [0, DECK + 0.05, 0] }); k.ring(0.5, 0.04, 7, 20, BRASS, { p: [0, DECK + 0.1, 0], r: F });
  k.cyl(0.075, 0.13, 1.2, 10, 0x5a616d, { p: [0, 1.68, GUN.back] }); for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + 0.5; k.bar([Math.sin(a) * 0.38, DECK + 0.1, Math.cos(a) * 0.38 + GUN.back * 0.4], [0, 1.6, GUN.back], 0.045, 0.045, RUST, 7); }
  for (const s of [-1, 1]) k.box(0.06, 0.4, 0.16, RUST, { p: [s * 0.17, GUN.y - 0.12, GUN.back] }); k.box(0.4, 0.07, 0.16, RUST, { p: [0, GUN.y - 0.31, GUN.back] });
  return k.bake();
}
/** Receiver, split shield, ammunition box. Origin at the trunnion. */
export function gunBody() {
  const k = new Kit(41);
  k.box(0.27, 0.3, 0.86, 0x565e6b, { p: [0, 0.02, -0.02], bevel: 0.05 }); k.box(0.2, 0.08, 0.5, RUST, { p: [0, 0.19, -0.02] });
  k.cyl(0.2, 0.2, 0.2, 12, 0x464d58, { p: [0, 0.03, -0.5], r: F });
  // small two-part shield, open down the middle so the gunner and the road both show
  for (const s of [-1, 1]) k.group({ p: [s * 0.44, 0.04, -0.5], r: [-0.08, s * -0.24, 0] }, () => { k.box(0.4, 0.5, 0.055, BONE); k.box(0.42, 0.1, 0.065, RUST, { p: [0, 0.1, 0] }); k.box(0.1, 0.14, 0.065, TEAL, { p: [s * 0.1, -0.13, 0] }); for (const y of [-0.2, 0.21]) k.cyl(0.02, 0.02, 0.08, 7, DARK, { p: [s * 0.15, y, 0], r: F }); });
  k.box(0.62, 0.05, 0.05, DARK, { p: [0, -0.1, -0.46] });
  k.box(0.26, 0.34, 0.42, SEA, { p: [0.36, -0.68, 0.1], bevel: 0.04 }); k.box(0.28, 0.06, 0.44, BONE, { p: [0.36, -0.56, 0.1] }); k.bar([0.1, -0.1, 0.12], [0.24, -0.6, 0.12], 0.03, 0.03, DARK, 7);
  // spade grips, sight, harpoon rail
  for (const s of [-1, 1]) { k.bar([s * 0.09, -0.04, 0.38], [s * 0.15, -0.06, 0.5], 0.025, 0.025, DARK, 7); k.bar([s * 0.15, -0.14, 0.5], [s * 0.15, 0.06, 0.5], 0.036, 0.036, WOOD, 8); }
  k.ring(0.07, 0.014, 6, 14, BRASS, { p: [0, 0.32, -0.28] }); k.bar([0, 0.2, -0.28], [0, 0.26, -0.28], 0.014, 0.014, BRASS, 6); k.box(0.08, 0.06, 1.0, DARK, { p: [-0.24, 0.13, -0.3] });
  return k.bake();
}
/** Six-tube rotating cluster; takes the heat glow. */
export function gunBarrels() {
  const k = new Kit(42);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.cyl(0.04, 0.04, 1.5, 7, 0x97a0ad, { p: [Math.cos(a) * 0.105, Math.sin(a) * 0.105, -0.8], r: F }); }
  for (const z of [-0.22, -0.8, -1.36]) k.cyl(0.165, 0.165, 0.07, 14, 0x565e6b, { p: [0, 0, z], r: F }); k.ring(0.16, 0.026, 7, 16, BRASS, { p: [0, 0, -1.42] }); k.cyl(0.04, 0.04, 1.4, 7, DARK, { p: [0, 0, -0.75], r: F });
  return k.bake();
}
/** One round of the belt. */
export function round() { const k = new Kit(45); k.cyl(0.026, 0.026, 0.17, 7, BRASS, { r: F }); k.cyl(0.006, 0.024, 0.07, 7, 0xe07a3c, { p: [0, 0, -0.115], r: [-Math.PI / 2, 0, 0] }); k.box(0.07, 0.02, 0.07, DARK, { bevel: 0 }); return k.bake(); }

export function harpoon() {
  const k = new Kit(44);
  k.cyl(0.042, 0.042, 1.0, 9, BONE, { r: F }); k.cyl(0.0, 0.11, 0.36, 9, TEAL, { p: [0, 0, -0.66], r: [-Math.PI / 2, 0, 0], glow: 0.45 });
  for (let i = 0; i < 3; i++) k.box(0.02, 0.2, 0.2, RUST, { p: [Math.sin(i * 2.094) * 0.1, Math.cos(i * 2.094) * 0.1, 0.42], r: [0, 0, -i * 2.094] });
  return k.bake();
}
