import type { BufferGeometry } from 'three';
import { Kit, STUFF, type V3 } from './build';
import { GUN, GUNSTEEL, DECK, OLIVE, SEAT, stencil, WEB, WHEEL_R, WHEEL_X, WHEEL_Z, WOOD } from './vehicleModels';

/** Belt-fed heavy machine gun on a bed post, and the launcher tube beside it. A generic design of our own. */
const FADED = 0x757653, SHADOW = 0x4a4d36, STEEL = 0x8b8a86, BRASS = 0xc89a48, TEAL = 0x2fc9b4;
const F: V3 = [Math.PI / 2, 0, 0], X: V3 = [0, 0, Math.PI / 2];

export function gunYoke() {
  const k = new Kit(43).of(STUFF.paint);
  k.cyl(0.22, 0.24, 0.03, 14, SHADOW, { p: [0, DECK + 0.02, 0] }); k.cyl(0.055, 0.07, 1.2, 12, OLIVE, { p: [0, 1.44, 0] }); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; k.bar([Math.sin(a) * 0.36, DECK + 0.02, Math.cos(a) * 0.36], [0, 1.42, 0], 0.024, 0.024, OLIVE, 7); }
  k.cyl(0.075, 0.075, 0.09, 12, SHADOW, { p: [0, 1.98, 0] }); k.of(STUFF.steel).cyl(0.034, 0.034, 0.16, 10, STEEL, { p: [0, 2.08, 0] }); k.bar([0.06, 1.98, 0], [0.17, 1.96, 0.02], 0.01, 0.01, STEEL, 6);
  k.of(STUFF.gunmetal); for (const s of [-1, 1]) k.box(0.022, 0.24, 0.1, GUNSTEEL, { p: [s * 0.1, 2.25, 0], bevel: 0.006 }); k.box(0.22, 0.025, 0.1, GUNSTEEL, { p: [0, 2.14, 0], bevel: 0.006 });
  return k.bake({ ao: 0.05, split: 0.3 });
}
/** Receiver, jacket, sights, shield, ammunition box, launcher. Origin at the trunnion, muzzle toward -z. */
export function gunBody() {
  const k = new Kit(41).of(STUFF.gunmetal), G = GUNSTEEL, D = 0x35373b;
  k.box(0.13, 0.2, 0.74, G, { p: [0, 0.02, 0.06], bevel: 0.012 }); k.box(0.12, 0.045, 0.5, D, { p: [0, 0.142, -0.02], bevel: 0.014 }); k.box(0.15, 0.03, 0.26, D, { p: [0, 0.1, -0.12], bevel: 0.006 }); k.box(0.14, 0.21, 0.05, D, { p: [0, 0.02, 0.44], bevel: 0.01 });
  for (const z of [-0.24, -0.06, 0.14, 0.34]) for (const y of [-0.05, 0.075]) k.cyl(0.009, 0.009, 0.14, 6, STEEL, { p: [0, y, z], r: X, hard: true }); for (const s of [-1, 1]) k.box(0.012, 0.05, 0.3, D, { p: [s * 0.07, -0.02, 0.2], bevel: 0 });
  k.bar([-0.068, 0.15, 0.24], [0.068, 0.15, 0.24], 0.011, 0.011, STEEL, 6); k.cyl(0.03, 0.03, 0.15, 10, STEEL, { r: X });
  // perforated jacket and trunnion collar
  k.cyl(0.07, 0.075, 0.12, 12, D, { p: [0, 0.03, -0.36], r: F }); k.cyl(0.054, 0.054, 0.56, 14, G, { p: [0, 0.03, -0.68], r: F });
  for (let j = 0; j < 6; j++) for (let i = 0; i < 8; i++) { const a = (i + (j % 2) / 2) / 8 * 6.283; k.cyl(0.0125, 0.0125, 0.008, 6, 0x0d0d0e, { p: [Math.cos(a) * 0.0525, 0.03 + Math.sin(a) * 0.0525, -0.47 - j * 0.085], r: [0, 0, a - Math.PI / 2], hard: true, jitter: 0 }); } k.ring(0.052, 0.01, 7, 14, D, { p: [0, 0.03, -0.955] });
  // ladder rear sight, hooded front sight
  k.box(0.055, 0.02, 0.05, D, { p: [0, 0.175, 0.2], bevel: 0.004 }); for (const s of [-1, 1]) k.box(0.007, 0.1, 0.012, STEEL, { p: [s * 0.022, 0.23, 0.2], bevel: 0 }); k.box(0.05, 0.008, 0.012, STEEL, { p: [0, 0.255, 0.2], bevel: 0 }); k.box(0.012, 0.075, 0.03, D, { p: [0, 0.115, -0.93], bevel: 0.004 }); k.ring(0.022, 0.005, 6, 10, D, { p: [0, 0.165, -0.93] });
  // twin spade grips with the paddle trigger between
  for (const s of [-1, 1]) { for (const y of [0.09, -0.07]) k.bar([s * 0.04, y, 0.46], [s * 0.12, y, 0.56], 0.012, 0.012, G, 7); k.of(STUFF.wood).bar([s * 0.12, -0.075, 0.56], [s * 0.12, 0.095, 0.56], 0.022, 0.022, WOOD, 8); k.of(STUFF.gunmetal); } k.box(0.07, 0.05, 0.012, STEEL, { p: [0, 0.02, 0.49], bevel: 0.004 });
  // ammunition box on its bracket, right side
  k.of(STUFF.paint).box(0.17, 0.27, 0.36, OLIVE, { p: [0.29, -0.13, -0.08], bevel: 0.014 }); k.box(0.18, 0.02, 0.37, SHADOW, { p: [0.29, 0.0, -0.08], bevel: 0 }); k.box(0.012, 0.16, 0.26, FADED, { p: [0.38, -0.14, -0.08], bevel: 0 }); stencil(k, '07', 0.08, { p: [0.389, -0.14, -0.08], r: [0, Math.PI / 2, 0] }); k.of(STUFF.gunmetal).box(0.2, 0.02, 0.2, D, { p: [0.16, -0.27, -0.08], bevel: 0 }); k.box(0.11, 0.018, 0.1, D, { p: [0.11, 0.055, -0.12], r: [0, 0, 0.3], bevel: 0 });
  // shield: two scarred plates with a slot between, bent back at the edges
  for (const s of [-1, 1]) k.group({ p: [s * 0.27, 0.06, -0.3], r: [-0.1, s * -0.2, 0] }, () => {
    k.of(STUFF.paint).box(0.36, 0.5, 0.022, OLIVE, { bevel: 0.008 }); k.box(0.36, 0.05, 0.03, SHADOW, { p: [0, 0.225, 0.004], bevel: 0.008 }); k.box(0.1, 0.44, 0.02, OLIVE, { p: [s * 0.2, -0.02, 0.03], r: [0, s * -0.7, 0], bevel: 0.007 });
    for (const x of [-0.14, 0.14]) for (const y of [-0.2, 0.16]) k.cyl(0.013, 0.013, 0.036, 6, STEEL, { p: [x, y, 0], r: F, hard: true });
    k.of(STUFF.steel); for (const [x, y, r] of s > 0 ? [[-0.05, 0.05, 0.024], [0.09, -0.12, 0.018]] as const : [[0.07, 0.09, 0.02], [-0.08, -0.08, 0.026], [0.02, -0.17, 0.016]] as const) k.cyl(r * 1.4, r, 0.034, 7, 0x3a3833, { p: [x, y, 0], r: F });
  });
  k.of(STUFF.gunmetal).box(0.5, 0.025, 0.03, D, { p: [0, -0.1, -0.29], bevel: 0.006 });
  // launcher tube on the left, open at both ends
  k.of(STUFF.paint).cyl(0.082, 0.082, 1.0, 14, OLIVE, { p: [-0.23, 0.1, -0.06], r: F }); for (const z of [-0.54, -0.2, 0.18, 0.42]) k.cyl(0.09, 0.09, 0.035, 14, SHADOW, { p: [-0.23, 0.1, z], r: F }); k.of(STUFF.cloth).ring(0.088, 0.012, 6, 12, WEB, { p: [-0.23, 0.1, 0.0] }); k.of(STUFF.gunmetal); for (const z of [0.442, -0.562]) k.cyl(0.066, 0.066, 0.012, 12, 0x0e0e0e, { p: [-0.23, 0.1, z], r: F }); for (const z of [0.1, -0.16]) k.box(0.1, 0.03, 0.05, D, { p: [-0.12, 0.08, z], bevel: 0.006 });
  return k.bake({ ao: 0.035, split: 0.25 });
}
/** The moving parts: heavy barrel, slotted muzzle and cocking handle. Slides back on every round and takes the heat. */
export function gunBarrel() {
  const k = new Kit(42).of(STUFF.gunmetal), G = 0x3b3d41;
  k.cyl(0.03, 0.036, 1.1, 12, G, { p: [0, 0.03, -0.92], r: F }); k.cyl(0.052, 0.034, 0.17, 12, G, { p: [0, 0.03, -1.52], r: [-Math.PI / 2, 0, 0] }); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; k.box(0.012, 0.014, 0.1, 0x0c0c0c, { p: [Math.cos(a) * 0.043, 0.03 + Math.sin(a) * 0.043, -1.52], r: [0, 0, a], bevel: 0 }); } k.cyl(0.036, 0.036, 0.01, 10, 0x070707, { p: [0, 0.03, -1.607], r: F });
  k.bar([0.066, 0.03, 0.12], [0.15, 0.03, 0.12], 0.012, 0.012, STEEL, 7); k.ball(0.02, 7, 5, STEEL, { p: [0.155, 0.03, 0.12] });
  return k.bake();
}
/** One linked round of the belt. */
export function round() { const k = new Kit(45).of(STUFF.brass); k.cyl(0.017, 0.018, 0.13, 6, BRASS, { r: F }); k.cyl(0.004, 0.015, 0.06, 6, 0xb0643a, { p: [0, 0, -0.095], r: [-Math.PI / 2, 0, 0] }); k.of(STUFF.gunmetal).box(0.044, 0.012, 0.05, GUNSTEEL, { bevel: 0 }); return k.bake(); }
export function spent() { const k = new Kit(46).of(STUFF.brass); k.cyl(0.022, 0.024, 0.13, 7, BRASS, { r: F, glow: 0.12 }); return k.bake(); }
export function harpoon() {
  const k = new Kit(44).of(STUFF.paint);
  k.cyl(0.058, 0.058, 0.62, 10, FADED, { r: F }); k.cyl(0.004, 0.058, 0.26, 10, SHADOW, { p: [0, 0, -0.44], r: [-Math.PI / 2, 0, 0] }); k.ring(0.059, 0.012, 7, 14, TEAL, { p: [0, 0, -0.24], glow: 0.8 }); k.of(STUFF.steel); for (let i = 0; i < 4; i++) k.box(0.01, 0.12, 0.13, STEEL, { p: [Math.sin(i * 1.571 + 0.78) * 0.085, Math.cos(i * 1.571 + 0.78) * 0.085, 0.27], r: [0, 0, -i * 1.571 - 0.78], bevel: 0 });
  return k.bake();
}

/** Few-sided stand-ins that only ever cast a shadow. */
export function truckShade(): BufferGeometry {
  const k = new Kit(1), box = (w: number, h: number, d: number, p: V3) => k.box(w, h, d, 0, { p, hard: true }); box(1.6, 0.6, 2.8, [0, 1.0, 0.65]); box(1.05, 0.7, 1.3, [0, 1.1, -1.35]);
  for (const s of [-1, 1]) { for (const z of WHEEL_Z) { k.cyl(WHEEL_R, WHEEL_R, 0.28, 10, 0, { p: [s * WHEEL_X, WHEEL_R, z], r: X, hard: true }); box(0.36, 0.05, 1.15, [s * 0.95, 1.2, z]); } box(0.05, 0.62, 0.05, [s * 0.74, 1.8, -0.7]); }
  box(1.48, 0.05, 0.05, [0, 2.1, -0.66]); k.cyl(0.52, 0.52, 0.28, 10, 0, { p: [0.3, 1.2, 2.19], r: F, hard: true }); box(0.5, 0.7, 0.35, [SEAT[0], 1.5, 0.2]); k.ball(0.19, 6, 4, 0, { p: [SEAT[0], 2.1, 0.18], hard: true }); return k.bake();
}
export function gunShade(stand: V3): BufferGeometry {
  const k = new Kit(1), box = (w: number, h: number, d: number, p: V3) => k.box(w, h, d, 0, { p, hard: true }); box(0.12, 1.4, 0.12, [0, 1.55, 0]); box(0.16, 0.24, 0.8, [0, GUN.y, 0.05]); box(0.09, 0.09, 1.3, [0, GUN.y, -0.95]); box(0.95, 0.5, 0.05, [0, GUN.y + 0.05, -0.3]);
  k.group({ p: stand }, () => { for (const s of [-1, 1]) box(0.17, 1.05, 0.2, [s * 0.15, 0.55, 0]); box(0.6, 0.75, 0.4, [0, 1.45, 0.04]); k.ball(0.2, 6, 4, 0, { p: [0, 2.08, 0], hard: true }); }); return k.bake();
}
