import { BONE, RUST, TEAL } from './palettes';
import { HINGE, Kit, type V3 } from './build';

/**
 * Two desert-patrol troopers in cloth and webbing. Built at life size and scaled a touch for the
 * chase camera. They face -z.
 */
const S = 1.16, DARK = 0x2c2a31, LEATHER = 0x5d4132, STRAP = 0x6f5a44, SAND = 0xe2cfa8, SEAM = 0xbfa87e, TROUSER = 0x9a8468, SEA = 0x2b8a84, SEAD = 0x1f6964, BRASS = 0xd9962f;
const F: V3 = [Math.PI / 2, 0, 0];
export const SKIN = { juno: 0xb77b53, bram: 0x8e5b3c } as const;
/** shoulder and neck heights above each figure's own origin */
export const JUNO = { shoulder: [0.2 * S, 0.44 * S, -0.01] as V3, neck: 0.55 * S, arm: 0.6 } as const;
export const BRAM = { shoulder: [0.265 * S, 1.4 * S, 0] as V3, neck: 1.52 * S, arm: 0.6 } as const;

function face(k: Kit, tone: number) {
  k.skin([[0, -0.03, 0.01, 0.055, 0.06], [0, 0.0, -0.022, 0.05, 0.07], [0, 0.035, -0.018, 0.07, 0.09], [0, 0.09, -0.006, 0.082, 0.1], [0, 0.15, 0, 0.084, 0.102], [0, 0.2, 0.004, 0.08, 0.1]], tone);
  k.skin([[0, 0.066, -0.108, 0.016, 0.014], [0, 0.076, -0.116, 0.017, 0.018], [0, 0.112, -0.103, 0.01, 0.012]], tone, {}, 8);
  k.box(0.045, 0.009, 0.012, 0x6b3b30, { p: [0, 0.044, -0.105], bevel: 0 });
  for (const s of [-1, 1]) { k.ball(0.022, 6, 5, tone, { p: [s * 0.085, 0.09, 0.008], s: [0.6, 1.3, 1] }); k.ball(0.011, 6, 5, 0x231c1c, { p: [s * 0.032, 0.112, -0.098] }); k.box(0.034, 0.008, 0.01, 0x3a2620, { p: [s * 0.033, 0.13, -0.102], bevel: 0 }); }
}
/** Rounded shell with a short even rim, cloth cover and chin strap. */
function helmet(k: Kit, shell: number, band: number) {
  k.group({ p: [0, 0.15, 0.008], r: [-0.05, 0, 0], s: [1, 1, 1.12] }, () => {
    k.lathe([[0.142, -0.022], [0.138, 0.0], [0.13, 0.045], [0.108, 0.095], [0.066, 0.13], [0.004, 0.142]], 16, shell);
    k.lathe([[0.108, -0.02], [0.142, -0.024], [0.15, -0.014], [0.139, 0.002]], 16, shell); k.lathe([[0.14, 0.004], [0.142, 0.012], [0.14, 0.028], [0.134, 0.036]], 16, band);
  });
  for (const s of [-1, 1]) k.bar([s * 0.09, 0.13, -0.01], [s * 0.045, 0.005, -0.07], 0.007, 0.007, STRAP, 5);
}
function goggles(k: Kit, y: number, z: number, tilt: number) {
  k.group({ p: [0, y, z], r: [tilt, 0, 0] }, () => { for (const s of [-1, 1]) { k.ball(0.034, 8, 6, DARK, { p: [s * 0.038, 0, 0], s: [1.15, 0.9, 0.6] }); k.ball(0.028, 8, 6, 0x57c9bd, { p: [s * 0.038, 0, -0.011], s: [1.12, 0.86, 0.5], glow: 0.15 }); } k.box(0.03, 0.014, 0.018, DARK); });
}
const coat = (k: Kit, r: readonly (readonly [number, number, number, number, number])[], hex: number, seam: number) => {
  k.skin(r, hex, {}, 18);
  for (let i = 1; i < r.length - 2; i++) { const q = r[i]!; k.skin([[q[0], q[1] - 0.008, q[2], q[3] * 0.99, q[4] * 0.99], [q[0], q[1], q[2], q[3] * 1.035, q[4] * 1.035], [q[0], q[1] + 0.008, q[2], q[3] * 0.99, q[4] * 0.99]], seam, {}, 18); }
};
function boot(k: Kit, x: number, y: number, z: number) { k.skin([[x, y, z - 0.035, 0.05, 0.125], [x, y + 0.045, z - 0.03, 0.052, 0.12], [x, y + 0.085, z, 0.05, 0.07], [x, y + 0.2, z + 0.012, 0.055, 0.06]], LEATHER, {}, 12); k.box(0.11, 0.028, 0.27, DARK, { p: [x, y + 0.004, z - 0.034], bevel: 0 }); }

/** Compact, seated, origin at the hips. */
export function junoBody() {
  const k = new Kit(21);
  k.group({ s: S }, () => {
    for (const s of [-1, 1]) { k.bar([s * 0.085, 0.03, 0.02], [s * 0.11, 0.1, -0.42], 0.082, 0.062, TROUSER, 9); k.ball(0.066, 9, 7, SEAM, { p: [s * 0.11, 0.1, -0.42] }); k.bar([s * 0.11, 0.09, -0.42], [s * 0.1, -0.2, -0.56], 0.058, 0.046, TROUSER, 9); boot(k, s * 0.1, -0.3, -0.58); }
    coat(k, [[0, -0.05, 0.02, 0.15, 0.12], [0, 0.03, 0.02, 0.155, 0.118], [0, 0.14, 0.012, 0.142, 0.104], [0, 0.26, 0, 0.155, 0.112], [0, 0.37, -0.004, 0.172, 0.114], [0, 0.45, 0, 0.165, 0.098], [0, 0.51, 0.004, 0.085, 0.07]], SEA, SEAD);
    // webbing: belt, crossed back straps, pouches, a small bedroll and canteen
    k.skin([[0, 0.055, 0.02, 0.15, 0.115], [0, 0.06, 0.02, 0.166, 0.13], [0, 0.095, 0.018, 0.162, 0.126], [0, 0.1, 0.018, 0.145, 0.11]], STRAP, {}, 18);
    for (const s of [-1, 1]) { k.bar([s * 0.1, 0.47, 0.055], [-s * 0.08, 0.08, 0.122], 0.014, 0.014, STRAP, 6); k.bar([s * 0.105, 0.46, -0.07], [s * 0.1, 0.09, -0.105], 0.014, 0.014, STRAP, 6); k.box(0.08, 0.1, 0.05, SAND, { p: [s * 0.085, 0.15, -0.125], bevel: 0.014 }); k.skin([[s * 0.19, 0.39, 0, 0.055, 0.075], [s * 0.205, 0.44, 0, 0.06, 0.08], [s * 0.17, 0.485, 0, 0.045, 0.06]], SEAD, {}, 10); }
    k.cyl(0.05, 0.05, 0.27, 10, SAND, { p: [0, 0.22, 0.145], r: [0, 0, Math.PI / 2] }); for (const s of [-1, 1]) k.ring(0.052, 0.01, 6, 12, RUST, { p: [s * 0.07, 0.22, 0.145], r: [0, Math.PI / 2, 0] }); k.cyl(0.045, 0.045, 0.1, 10, RUST, { p: [0.15, 0.02, 0.08] });
    k.skin([[0, 0.49, 0, 0.082, 0.078], [0, 0.515, 0, 0.1, 0.095], [0, 0.55, -0.004, 0.092, 0.09], [0, 0.575, -0.006, 0.062, 0.062]], RUST, {}, 14);
  });
  return k.bake();
}
/** Origin at the neck. Goggles down, bone helmet, rust band. */
export function junoHead() {
  const k = new Kit(22);
  k.group({ s: S }, () => {
    face(k, SKIN.juno); helmet(k, BONE, RUST); goggles(k, 0.112, -0.105, 0);
    k.skin([[0, 0.1, 0.008, 0.09, 0.106], [0, 0.112, 0.008, 0.094, 0.111], [0, 0.124, 0.008, 0.09, 0.106]], DARK, {}, 16);
    // dark hair showing at the nape
    k.skin([[0, 0.02, 0.055, 0.05, 0.03], [0, 0.06, 0.07, 0.07, 0.04], [0, 0.13, 0.06, 0.08, 0.05]], 0x2a1f1d, {}, 12); k.box(0.012, 0.1, 0.008, TEAL, { p: [0, 0.235, 0.15], r: [-0.55, 0, 0], bevel: 0 });
  });
  return k.bake();
}

/** Broad, standing, origin between the boots. */
export function bramBody() {
  const k = new Kit(31);
  k.group({ s: S }, () => {
    for (const s of [-1, 1]) { boot(k, s * 0.15, 0, s * 0.03); k.bar([s * 0.15, 0.16, s * 0.03], [s * 0.125, 0.48, -0.03], 0.066, 0.076, TROUSER, 9); k.ball(0.078, 9, 7, SEAM, { p: [s * 0.125, 0.48, -0.035] }); k.bar([s * 0.125, 0.48, -0.03], [s * 0.095, 0.88, 0.02], 0.078, 0.108, TROUSER, 9); k.box(0.05, 0.13, 0.11, SEAM, { p: [s * 0.2, 0.66, 0], bevel: 0.016 }); }
    coat(k, [[0, 0.82, 0.02, 0.185, 0.14], [0, 0.9, 0.02, 0.19, 0.14], [0, 1.02, 0.012, 0.18, 0.13], [0, 1.16, 0, 0.205, 0.14], [0, 1.3, -0.004, 0.232, 0.145], [0, 1.41, 0, 0.225, 0.122], [0, 1.48, 0.004, 0.105, 0.085]], SAND, SEAM);
    k.skin([[0, 0.925, 0.02, 0.18, 0.135], [0, 0.93, 0.02, 0.2, 0.152], [0, 0.975, 0.018, 0.196, 0.148], [0, 0.98, 0.018, 0.175, 0.13]], LEATHER, {}, 18); k.box(0.07, 0.05, 0.02, BRASS, { p: [0, 0.952, -0.14], bevel: 0.008 });
    for (const s of [-1, 1]) {
      k.bar([s * 0.13, 1.44, 0.06], [s * 0.12, 0.96, 0.155], 0.018, 0.018, LEATHER, 6); k.bar([s * 0.13, 1.44, -0.08], [s * 0.12, 0.97, -0.135], 0.018, 0.018, LEATHER, 6); k.bar([s * 0.13, 1.445, -0.08], [s * 0.13, 1.445, 0.07], 0.018, 0.018, LEATHER, 6);
      k.box(0.09, 0.12, 0.055, RUST, { p: [s * 0.1, 1.07, -0.15], bevel: 0.016 }); k.box(0.075, 0.12, 0.07, STRAP, { p: [s * 0.2, 0.93, 0.05], bevel: 0.016 });
      k.skin([[s * 0.25, 1.32, 0, 0.07, 0.09], [s * 0.272, 1.38, 0, 0.078, 0.098], [s * 0.235, 1.45, 0, 0.06, 0.075]], SAND, {}, 12);
    }
    // radio pack: case, dials, handset, folded aerial that whips about
    k.box(0.27, 0.34, 0.12, SEA, { p: [0, 1.2, 0.215], bevel: 0.026 }); k.box(0.275, 0.045, 0.125, BONE, { p: [0, 1.29, 0.216], bevel: 0.01 }); k.box(0.11, 0.09, 0.03, DARK, { p: [-0.05, 1.18, 0.28], bevel: 0.01 });
    for (let i = 0; i < 2; i++) k.cyl(0.018, 0.018, 0.03, 9, BRASS, { p: [0.06, 1.15 + i * 0.06, 0.283], r: F }); k.box(0.04, 0.15, 0.045, DARK, { p: [0.155, 1.2, 0.23], bevel: 0.012 }); k.box(0.2, 0.09, 0.09, STRAP, { p: [0, 0.985, 0.2], bevel: 0.024 });
    k.hingeAt(HINGE.cloth, [-0.1, 1.38, 0.23], 2, 0.05).bar([-0.1, 1.36, 0.23], [-0.13, 1.92, 0.3], 0.008, 0.004, DARK, 5).ball(0.012, 6, 5, RUST, { p: [-0.13, 1.92, 0.3] }).still();
    k.skin([[0, 1.455, 0.0, 0.1, 0.09], [0, 1.48, 0.0, 0.118, 0.108], [0, 1.52, -0.004, 0.106, 0.1], [0, 1.545, -0.006, 0.07, 0.068]], TEAL, {}, 14); k.skin([[0.02, 1.36, -0.14, 0.03, 0.012], [0.015, 1.42, -0.135, 0.06, 0.02], [0, 1.49, -0.09, 0.05, 0.03]], TEAL, {}, 10);
  });
  return k.bake();
}
/** Origin at the neck. Rust helmet, goggles pushed up, big ear cups. */
export function bramHead() {
  const k = new Kit(32);
  k.group({ s: S * 1.03 }, () => {
    face(k, SKIN.bram); helmet(k, RUST, BONE); goggles(k, 0.212, -0.147, 0.42);
    k.skin([[0, 0.016, -0.03, 0.05, 0.068], [0, 0.03, -0.026, 0.066, 0.088], [0, 0.05, -0.012, 0.076, 0.09]], 0x3a2822, {}, 12); // stubble
    for (const s of [-1, 1]) { k.ball(0.052, 9, 7, TEAL, { p: [s * 0.112, 0.092, 0.012], s: [0.62, 1.15, 1] }); k.cyl(0.034, 0.034, 0.02, 10, BONE, { p: [s * 0.143, 0.092, 0.012], r: [0, 0, Math.PI / 2] }); }
    k.ring(0.15, 0.011, 6, 18, DARK, { p: [0, 0.12, 0.014], arc: Math.PI }); k.bar([-0.112, 0.07, -0.01], [-0.05, 0.03, -0.115], 0.006, 0.006, DARK, 5); k.ball(0.012, 6, 5, DARK, { p: [-0.05, 0.03, -0.115] });
  });
  return k.bake();
}

/** Arm from the shoulder at the origin to a gloved hand 0.6 along -z, elbow dropped. */
export function sleeve(who: 'juno' | 'bram', side: number) {
  const j = who === 'juno', k = new Kit(j ? 25 : 35), cloth = j ? SEA : SAND, seam = j ? SEAD : SEAM, r = j ? 0.062 : 0.077, el: V3 = [side * 0.07, -0.13, -0.29], w: V3 = [0, 0, -0.55];
  k.ball(r * 1.12, 9, 7, cloth); k.bar([0, 0, 0], el, r * 1.08, r * 0.9, cloth, 9); k.ball(r * 0.9, 9, 7, j ? seam : SKIN.bram, { p: el });
  if (j) { k.bar(el, w, r * 0.9, r * 0.68, cloth, 9); k.ball(r * 0.74, 9, 6, RUST, { p: [w[0], w[1], w[2] + 0.02] }); }
  else { // rolled above the elbow
    k.bar([el[0] * 0.72, el[1] * 0.72, el[2] * 0.72], [el[0] * 0.94, el[1] * 0.94, el[2] * 0.94], r * 1.18, r * 1.14, seam, 10); k.bar(el, w, r * 0.8, r * 0.56, SKIN.bram, 9); k.bar([el[0] * 0.2, el[1] * 0.2, -0.49], [0, 0, -0.55], r * 0.68, r * 0.66, LEATHER, 9);
  }
  // hand: palm, closed fingers, thumb
  k.box(0.085, 0.075, 0.1, LEATHER, { p: [0, 0, -0.6], bevel: 0.026 }); for (let i = 0; i < 4; i++) k.ball(0.019, 6, 5, LEATHER, { p: [-0.03 + i * 0.02, -0.03, -0.645], s: [1, 1.5, 1] }); k.bar([-side * 0.04, 0.02, -0.58], [-side * 0.05, -0.01, -0.64], 0.017, 0.015, LEATHER, 6);
  return k.bake();
}
