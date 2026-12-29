import { HINGE, Kit, STUFF, type V3 } from './build';

/**
 * A plain field truck of our own: pressed olive panels, folded wings, canvas seats, a gun on a post in
 * the bed. No maker's grille or badge. Forward is -z; about 1.35 times life size to suit the road.
 */
export const OLIVE = 0x646748, FADED = 0x757653, SHADOW = 0x4a4d36, STEEL = 0x8b8a86, GUNSTEEL = 0x43454a, WEB = 0xb39c6d, WOOD = 0x8b6a45, WHITE = 0xe4e0d2;
const RUBBER = 0x27262a, CANVAS = 0x9b8a62, TEAL = 0x2fc9b4;
const F: V3 = [Math.PI / 2, 0, 0], X: V3 = [0, 0, Math.PI / 2];

export const WHEEL_Z = [-1.42, 1.36] as const;
export const WHEEL_X = 0.97;
export const WHEEL_R = 0.53;
export const DECK = 0.84;
/** steering wheel hub, driver's hips; gun post, trunnion height, muzzle distance; tail lamps */
export const HELM: V3 = [0.4, 1.6, -0.34];
export const SEAT: V3 = [0.4, 1.2, 0.2];
export const GUN = { y: 2.36, z: 0.86, reach: 1.62 } as const;
export const TAIL: V3 = [0.68, 1.02, 2.08];

const arc = (cz: number, cy: number, r: number, a0: number, a1: number, n: number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cz + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const bolt = (k: Kit, p: V3, r: V3 = [0, 0, 0], s = 0.018) => k.cyl(s, s, 0.02, 6, SHADOW, { p, r, hard: true, jitter: 0 });

/** Stencil letters from straight cuts, drawn facing +z. */
const GLYPH: Record<string, readonly (readonly [number, number, number, number])[]> = {
  S: [[0.02, 0.92, 0.6, 0.12], [-0.24, 0.7, 0.12, 0.3], [0, 0.5, 0.42, 0.12], [0.24, 0.28, 0.12, 0.3], [-0.02, 0.06, 0.6, 0.12]],
  R: [[-0.24, 0.5, 0.12, 1.0], [0.08, 0.92, 0.36, 0.12], [0.26, 0.72, 0.12, 0.26], [0.08, 0.5, 0.36, 0.12], [0.2, 0.2, 0.13, 0.42]],
  '-': [[0, 0.5, 0.4, 0.12]], '0': [[-0.24, 0.5, 0.12, 0.72], [0.24, 0.5, 0.12, 0.72], [0, 0.92, 0.32, 0.12], [0, 0.08, 0.32, 0.12]], '7': [[0, 0.92, 0.6, 0.12], [0.2, 0.62, 0.13, 0.4], [0.06, 0.2, 0.13, 0.4]],
  '4': [[-0.2, 0.7, 0.12, 0.44], [0, 0.44, 0.6, 0.12], [0.16, 0.5, 0.12, 1.0]],
};
export function stencil(k: Kit, text: string, h: number, o: { p: V3; r?: V3 }, hex = WHITE) {
  k.group({ ...o, s: h }, () => { [...text].forEach((c, i) => { for (const [x, y, w, t] of GLYPH[c] ?? []) k.box(w, t, 0.01 / h, hex, { p: [(i - (text.length - 1) / 2) * 0.82 + x, y - 0.5, 0], bevel: 0, jitter: 0.02 }); }); });
}
function jerrycan(k: Kit, p: V3) {
  k.group({ p }, () => {
    k.of(STUFF.paint).box(0.34, 0.45, 0.16, OLIVE, { bevel: 0.035 });
    for (const s of [-1, 1]) for (const a of [0.92, -0.92]) k.box(0.3, 0.035, 0.012, SHADOW, { p: [0, 0, s * 0.083], r: [0, 0, a], bevel: 0 });
    for (const z of [-0.045, 0, 0.045]) k.bar([-0.1, 0.265, z], [0.05, 0.265, z], 0.011, 0.011, OLIVE, 5); k.cyl(0.035, 0.035, 0.05, 8, STEEL, { p: [0.12, 0.245, 0] });
    k.of(STUFF.cloth).box(0.36, 0.03, 0.18, WEB, { p: [0, -0.06, 0], bevel: 0 });
  });
}

export function body() {
  const k = new Kit(11), T = 0.035;
  k.of(STUFF.paint); for (const s of [-1, 1]) k.box(0.09, 0.13, 4.0, SHADOW, { p: [s * 0.4, 0.66, 0], bevel: 0.015 });
  for (const z of [-1.95, -0.6, 0.6, 1.95]) k.box(0.8, 0.1, 0.08, SHADOW, { p: [0, 0.66, z], bevel: 0.015 });
  k.of(STUFF.gunmetal); for (const z of WHEEL_Z) for (const s of [-1, 1]) for (let i = 0; i < 2; i++) k.fold(arc(z, 1.2 + i * 0.03, 0.72, -2.06 + i * 0.16, -1.08 - i * 0.16, 5), s * 0.52 - 0.035, s * 0.52 + 0.035, 0.014, GUNSTEEL);
  // tub: thin sides with a scooped step-in, wheel boxes, ribbed floor
  k.of(STUFF.paint).box(1.56, 0.05, 2.72, SHADOW, { p: [0, DECK - 0.02, 0.66] }); for (let i = 0; i < 6; i++) k.box(0.07, 0.02, 1.4, OLIVE, { p: [-0.5 + i * 0.2, DECK + 0.012, 1.28], bevel: 0 });
  for (const s of [-1, 1]) {
    k.box(T, 0.5, 0.42, OLIVE, { p: [s * 0.78, 1.1, -0.56], bevel: 0.012 }); k.box(T, 0.2, 0.84, OLIVE, { p: [s * 0.78, 0.92, 0.07], bevel: 0.012 }); k.box(T, 0.46, 1.52, OLIVE, { p: [s * 0.78, 1.06, 1.25], bevel: 0.012 });
    k.tube([[s * 0.785, 1.36, -0.76], [s * 0.785, 1.35, -0.46], [s * 0.785, 1.2, -0.3], [s * 0.785, 1.03, -0.12], [s * 0.785, 1.03, 0.24], [s * 0.785, 1.16, 0.42], [s * 0.785, 1.29, 0.56], [s * 0.785, 1.295, 2.0]], () => 0.026, FADED, 8);
    k.box(0.3, 0.3, 1.02, OLIVE, { p: [s * 0.63, 0.98, 1.36], bevel: 0.03 }); k.of(STUFF.cloth).box(0.29, 0.07, 0.98, CANVAS, { p: [s * 0.63, 1.165, 1.36], bevel: 0.03 }); k.of(STUFF.paint);
    // folded wings: flat top, rolled down at the front; short flat ones behind
    k.fold([...arc(-1.94, 1.05, 0.2, Math.PI * 1.02, Math.PI * 0.5, 5), [-1.4, 1.25], [-0.9, 1.25], ...arc(-0.86, 1.13, 0.12, Math.PI * 0.5, 0, 4), [-0.74, 0.86]], s > 0 ? 0.56 : -1.13, s > 0 ? 1.13 : -0.56, 0.024, OLIVE);
    k.fold([[0.76, 0.96], ...arc(0.88, 1.03, 0.12, Math.PI, Math.PI * 0.5, 4), [1.36, 1.15], [1.84, 1.15], ...arc(1.84, 1.05, 0.1, Math.PI * 0.5, 0, 4), [1.94, 0.94]], s > 0 ? 0.78 : -1.13, s > 0 ? 1.13 : -0.78, 0.024, OLIVE);
    for (const z of [0.98, 1.36, 1.74]) bolt(k, [s * 0.83, 1.168, z]); for (const z of [-0.98, -1.36, -1.74]) bolt(k, [s * 0.62, 1.268, z]);
    k.box(0.012, 0.42, 0.018, SHADOW, { p: [s * 0.8, 1.06, 0.53], bevel: 0 }); k.box(0.012, 0.022, 1.3, FADED, { p: [s * 0.8, 1.2, 1.28], bevel: 0 });
    k.of(STUFF.steel); for (const z of [0.7, 1.85]) k.ring(0.035, 0.009, 6, 10, STEEL, { p: [s * 0.81, 1.24, z], r: [0, Math.PI / 2, 0] }); k.of(STUFF.paint);
  }
  k.box(1.58, 0.46, T, OLIVE, { p: [0, 1.06, 2.0], bevel: 0.012 }); k.bar([-0.785, 1.295, 2.0], [0.785, 1.295, 2.0], 0.026, 0.026, FADED, 6); k.box(1.6, 0.6, 0.04, OLIVE, { p: [0, 1.1, -0.78], bevel: 0.012 });
  // cowl, bonnet, side louvres; hinge down the middle, latches
  k.loft([[-1.98, 0.5, 0.45, 0.72, 1.4], [-1.9, 0.52, 0.48, 0.72, 1.425], [-1.3, 0.55, 0.52, 0.72, 1.455], [-0.8, 0.58, 0.56, 0.72, 1.48]], OLIVE, { bevel: 0.07 });
  k.loft([[-0.82, 0.58, 0.56, 1.2, 1.485], [-0.6, 0.78, 0.72, 1.2, 1.5]], OLIVE, { bevel: 0.05 }); k.bar([0, 1.43, -1.88], [0, 1.486, -0.84], 0.013, 0.013, SHADOW, 6);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) k.box(0.02, 0.17, 0.045, SHADOW, { p: [s * 0.543, 1.12, -1.78 + i * 0.09], r: [0, s * 0.5, 0], bevel: 0 });
    k.of(STUFF.steel); for (const z of [-1.8, -0.95]) { k.box(0.03, 0.12, 0.05, STEEL, { p: [s * 0.54, 1.33, z], bevel: 0.008 }); k.ring(0.022, 0.007, 5, 8, STEEL, { p: [s * 0.555, 1.29, z] }); } k.of(STUFF.paint);
    stencil(k, 'SR-07', 0.12, { p: [s * 0.565, 1.24, -1.1], r: [0, s * Math.PI / 2, 0] });
  }
  // nose: flat horizontal bars, small recessed lamps, one hooded for blackout
  k.box(1.2, 0.56, 0.05, OLIVE, { p: [0, 1.1, -2.0], bevel: 0.02 }); k.box(0.56, 0.4, 0.03, 0x1d1d1a, { p: [0, 1.12, -2.025], bevel: 0 });
  for (let i = 0; i < 6; i++) k.box(0.56, 0.022, 0.03, FADED, { p: [0, 0.96 + i * 0.066, -2.045], bevel: 0 }); for (const x of [-0.29, 0.29]) k.box(0.03, 0.44, 0.045, OLIVE, { p: [x, 1.12, -2.045], bevel: 0.01 });
  for (const s of [-1, 1]) {
    k.of(STUFF.gunmetal).cyl(0.105, 0.09, 0.06, 12, SHADOW, { p: [s * 0.44, 1.16, -2.045], r: F }); k.cyl(0.085, 0.085, 0.02, 12, s < 0 ? 0xfff0cc : 0x6f6f66, { p: [s * 0.44, 1.16, -2.075], r: F, glow: s < 0 ? 0.55 : 0.1, jitter: 0 });
    k.of(STUFF.paint); if (s > 0) k.box(0.19, 0.055, 0.1, SHADOW, { p: [0.44, 1.2, -2.1], bevel: 0.012 }).box(0.09, 0.016, 0.02, 0xfff3d6, { p: [0.44, 1.15, -2.09], glow: 1, bevel: 0 });
    k.cyl(0.035, 0.035, 0.05, 8, 0xb07a34, { p: [s * 0.88, 1.29, -1.86] });
  }
  // channel bumper, tow hooks, coiled rope
  k.box(1.72, 0.17, 0.05, SHADOW, { p: [0, 0.76, -2.2], bevel: 0.014 }); for (const y of [0.68, 0.84]) k.box(1.72, 0.025, 0.12, SHADOW, { p: [0, y, -2.15], bevel: 0 }); stencil(k, 'SR-07', 0.09, { p: [0.62, 0.76, -2.23], r: [0, Math.PI, 0] });
  k.of(STUFF.steel); for (const s of [-1, 1]) { k.ring(0.06, 0.018, 7, 10, STEEL, { p: [s * 0.36, 0.78, -2.27], r: [0, Math.PI / 2, 0], arc: 4.6 }); k.box(0.07, 0.09, 0.03, STEEL, { p: [s * 0.36, 0.76, -2.235], bevel: 0.008 }); }
  k.of(STUFF.cloth); for (let i = 0; i < 3; i++) k.ring(0.13 - i * 0.012, 0.022, 7, 14, WEB, { p: [-0.64 + i * 0.012, 0.83, -2.2 - i * 0.012], r: [0.25, 0.1, 0] }); k.of(STUFF.paint);
  // windscreen: thin tube, two panes, wipers
  k.group({ p: [0, 1.5, -0.72], r: [0.14, 0, 0] }, () => {
    k.tube([[-0.74, 0, 0], [-0.74, 0.5, 0], [-0.7, 0.59, 0], [-0.6, 0.61, 0], [0.6, 0.61, 0], [0.7, 0.59, 0], [0.74, 0.5, 0], [0.74, 0, 0]], () => 0.022, OLIVE, 8); k.box(1.48, 0.05, 0.035, OLIVE, { p: [0, 0.03, 0], bevel: 0.01 }); k.box(0.035, 0.58, 0.028, OLIVE, { p: [0, 0.31, 0], bevel: 0.008 });
    k.of(STUFF.gunmetal); for (const x of [-0.36, 0.36]) { k.bar([x, 0.58, -0.03], [x + 0.17, 0.2, -0.03], 0.007, 0.007, GUNSTEEL, 5); k.box(0.05, 0.05, 0.04, GUNSTEEL, { p: [x, 0.6, -0.025], bevel: 0.008 }); } k.of(STUFF.paint);
  });
  // dash, dials, levers
  k.box(1.42, 0.2, 0.04, OLIVE, { p: [0, 1.38, -0.6], bevel: 0.012 }); k.of(STUFF.gunmetal); for (let i = 0; i < 4; i++) k.cyl(i === 1 ? 0.055 : 0.036, i === 1 ? 0.055 : 0.036, 0.02, 10, 0x24241f, { p: [-0.13 + i * 0.12, 1.39, -0.572], r: F });
  k.bar([0.06, DECK, -0.28], [0.1, 1.3, -0.02], 0.012, 0.012, STEEL, 6); k.ball(0.028, 7, 5, 0x1c1c1c, { p: [0.1, 1.31, -0.015] });
  // canvas seats on tube frames; a kit bag where a passenger would be
  for (const s of [-1, 1]) {
    k.of(STUFF.cloth).box(0.5, 0.1, 0.48, CANVAS, { p: [s * 0.4, 1.09, 0.16], bevel: 0.04 }); k.box(0.5, 0.42, 0.075, CANVAS, { p: [s * 0.4, 1.38, 0.43], r: [0.14, 0, 0], bevel: 0.034 }); for (let i = 0; i < 2; i++) k.box(0.505, 0.012, 0.08, 0x7d6e4c, { p: [s * 0.4, 1.31 + i * 0.13, 0.42 + i * 0.018], r: [0.14, 0, 0], bevel: 0 });
    k.of(STUFF.paint).tube([[s * 0.17, DECK, 0.36], [s * 0.17, 1.2, 0.4], [s * 0.17, 1.58, 0.47], [s * 0.63, 1.58, 0.47], [s * 0.63, 1.2, 0.4], [s * 0.63, DECK, 0.36]], () => 0.018, OLIVE, 6);
  }
  k.of(STUFF.cloth).box(0.42, 0.32, 0.26, WEB, { p: [-0.4, 1.3, 0.2], r: [0.12, 0.08, 0.04], bevel: 0.05 }); k.box(0.44, 0.1, 0.28, 0x7d6e4c, { p: [-0.4, 1.45, 0.22], r: [0.12, 0.08, 0.04], bevel: 0.035 }); for (const s of [-1, 1]) { k.box(0.035, 0.3, 0.015, 0x6b5638, { p: [-0.4 + s * 0.12, 1.33, 0.055], r: [0.12, 0.08, 0.04], bevel: 0 }); k.box(0.13, 0.15, 0.07, CANVAS, { p: [-0.4 + s * 0.12, 1.23, 0.035], r: [0.12, 0.08, 0.04], bevel: 0.02 }); }
  // tools strapped along the left flank: shovel and axe
  k.group({ p: [-0.83, 1.0, 0.06] }, () => {
    k.of(STUFF.wood).bar([0, 0.02, -0.62], [0, 0.02, 0.36], 0.018, 0.018, WOOD, 6); k.of(STUFF.steel).box(0.018, 0.2, 0.26, STEEL, { p: [0, 0.02, 0.48], bevel: 0.008 });
    k.of(STUFF.wood).bar([-0.02, -0.12, -0.42], [-0.02, -0.12, 0.42], 0.017, 0.02, WOOD, 6); k.of(STUFF.steel).box(0.026, 0.17, 0.1, STEEL, { p: [-0.02, -0.12, -0.44], bevel: 0.01 }); k.of(STUFF.cloth); for (const z of [-0.2, 0.2]) k.box(0.03, 0.25, 0.04, WEB, { p: [-0.012, -0.05, z], bevel: 0.006 });
  });
  // tail: spare on its carrier, jerrycan rack, lamps, tow pintle, rolled canopy
  k.of(STUFF.paint).box(0.1, 0.34, 0.1, SHADOW, { p: [0.3, 1.1, 2.06], bevel: 0.014 }); k.group({ p: [0.3, 1.2, 2.19], r: [0, Math.PI / 2, 0], s: 0.97 }, () => tyre(k));
  k.of(STUFF.paint).box(0.4, 0.03, 0.2, SHADOW, { p: [-0.42, 0.93, 2.12], bevel: 0.008 }); for (const x of [-0.62, -0.22]) k.box(0.02, 0.22, 0.2, SHADOW, { p: [x, 1.03, 2.12], bevel: 0.006 }); jerrycan(k, [-0.42, 1.18, 2.12]);
  k.of(STUFF.paint).box(1.4, 0.12, 0.05, SHADOW, { p: [0, 0.72, 2.1], bevel: 0.014 }); k.of(STUFF.steel).box(0.12, 0.1, 0.08, STEEL, { p: [-0.02, 0.72, 2.15], bevel: 0.014 }).ring(0.055, 0.018, 7, 10, STEEL, { p: [-0.02, 0.72, 2.23], r: [0, Math.PI / 2, 0] });
  for (const s of [-1, 1]) { k.of(STUFF.paint).box(0.14, 0.11, 0.06, SHADOW, { p: [s * TAIL[0], TAIL[1], 2.04], bevel: 0.014 }); k.box(0.085, 0.045, 0.02, 0xff3a22, { p: [s * TAIL[0], TAIL[1] + 0.015, 2.075], glow: 1, bevel: 0, jitter: 0 }); }
  stencil(k, 'SR-07', 0.1, { p: [-0.42, 0.795, 2.03] }); for (const s of [-1, 1]) stencil(k, '07', 0.19, { p: [s * 0.803, 1.02, 1.72], r: [0, s * Math.PI / 2, 0] });
  k.of(STUFF.gunmetal).tube([[0.5, 0.56, 0.4], [0.52, 0.54, 1.4], [0.58, 0.55, 1.95], [0.62, 0.52, 2.2]], () => 0.034, GUNSTEEL, 8);
  k.of(STUFF.cloth).cyl(0.09, 0.09, 1.3, 9, CANVAS, { p: [0, 1.38, 1.93], r: X }); for (const x of [-0.45, 0.05, 0.5]) k.ring(0.093, 0.013, 6, 12, WEB, { p: [x, 1.38, 1.93], r: [0, Math.PI / 2, 0] });
  k.of(STUFF.paint); for (const [x, z] of [[0.36, 1.12], [0.36, 1.5], [-0.36, 1.62]] as const) k.box(0.16, 0.24, 0.36, OLIVE, { p: [x, DECK + 0.14, z], bevel: 0.014 });
  // whip aerial, and the one bright thing aboard: a teal pennant to find the truck by
  k.of(STUFF.gunmetal).cyl(0.03, 0.04, 0.12, 8, GUNSTEEL, { p: [-0.7, 1.34, 1.9] }); k.hingeAt(HINGE.whip, [-0.7, 1.4, 1.9], 0, 0.07); for (let i = 0; i < 6; i++) k.bar([-0.7, 1.4 + i * 0.34, 1.9], [-0.7, 1.74 + i * 0.34, 1.9], 0.012 - i * 0.0014, 0.0106 - i * 0.0014, GUNSTEEL, 5);
  k.of(STUFF.plain).sheet([[-0.7, 3.4, 1.9], [-0.7, 3.12, 1.9], [-0.7, 3.18, 2.24], [-0.7, 3.27, 2.56]], TEAL, { glow: 0.45, jitter: 0 }).still();
  return k.bake({ ao: 0.07, split: 0.6 });
}

/** Door flap that tears off as the hull is lost. Origin at its top edge. */
export function sidePlate(side: number) {
  const k = new Kit(side > 0 ? 5 : 6).of(STUFF.paint);
  k.box(0.03, 0.4, 0.6, FADED, { p: [0, -0.2, 0], bevel: 0.01 }); k.box(0.012, 0.05, 0.6, SHADOW, { p: [side * 0.02, -0.2, 0], bevel: 0 }); for (const z of [-0.25, 0.25]) { k.box(0.05, 0.1, 0.05, SHADOW, { p: [0, -0.02, z], bevel: 0.01 }); bolt(k, [side * 0.02, -0.35, z], X); }
  for (const [y, z, r] of [[-0.12, 0.08, 0.022], [-0.28, -0.14, 0.018], [-0.25, 0.16, 0.02]] as const) k.of(STUFF.gunmetal).cyl(r, r, 0.036, 7, 0x1b1a18, { p: [0, y, z], r: X });
  return k.bake({ ao: 0.05, split: 0.3 });
}

function tyre(k: Kit) {
  k.group({ r: [0, 0, -Math.PI / 2] }, () => {
    k.of(STUFF.rubber).lathe([[0.27, -0.1], [0.34, -0.135], [0.44, -0.14], [0.49, -0.12], [0.507, 0], [0.49, 0.12], [0.44, 0.14], [0.34, 0.135], [0.27, 0.1]], 14, RUBBER);
    k.of(STUFF.paint).lathe([[0.292, 0.115], [0.262, 0.055], [0.2, 0.028], [0.13, 0.05], [0.01, 0.06]], 10, OLIVE); k.lathe([[0.01, -0.05], [0.13, -0.045], [0.2, -0.02], [0.262, -0.05], [0.292, -0.115]], 9, SHADOW);
    k.of(STUFF.gunmetal).cyl(0.045, 0.055, 0.07, 8, GUNSTEEL, { p: [0, 0.08, 0] });
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; k.cyl(0.016, 0.016, 0.03, 6, STEEL, { p: [Math.cos(a) * 0.105, 0.065, Math.sin(a) * 0.105], hard: true }); k.cyl(0.024, 0.024, 0.02, 7, 0x181817, { p: [Math.cos(a + 0.6) * 0.215, 0.035, Math.sin(a + 0.6) * 0.215], hard: true }); }
  });
  // bar tread: staggered lugs that wrap over the shoulder
  k.of(STUFF.rubber); for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; for (const s of [-1, 1]) { const b = a + (s > 0 ? 0.143 : 0); k.box(0.125, 0.034, 0.062, 0x302e32, { p: [s * 0.066, Math.cos(b) * 0.515, Math.sin(b) * 0.515], r: [b, s * 0.16, 0], bevel: 0 }); } }
}
export function wheel() { const k = new Kit(3); tyre(k); return k.bake({ ao: 0.05 }); }
/** Half-axle with its brake drum, unit length along +x; stretched between frame and hub each frame. */
export function arm() { const k = new Kit(4).of(STUFF.gunmetal); k.bar([0, 0, 0], [1, 0, 0], 0.05, 0.042, GUNSTEEL, 8); k.cyl(0.14, 0.14, 0.06, 12, GUNSTEEL, { p: [0.98, 0, 0], r: X }); k.ball(0.1, 8, 6, SHADOW, { p: [0.04, 0, 0] }); return k.bake(); }
/** Damper, unit length up +y. */
export function strut() { const k = new Kit(4).of(STUFF.paint); k.cyl(0.034, 0.034, 0.55, 8, OLIVE, { p: [0, 0.72, 0] }); k.of(STUFF.steel).cyl(0.017, 0.017, 0.6, 7, STEEL, { p: [0, 0.28, 0] }); return k.bake(); }
/** Wheel in its own plane, facing +z, so spinning about z steers it. */
export function helm() { const k = new Kit(24).of(STUFF.gunmetal); k.ring(0.205, 0.016, 8, 20, 0x1f1f1f); for (let i = 0; i < 3; i++) { const a = i * 2.094 - 0.52; k.bar([0, 0, 0], [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0], 0.01, 0.01, STEEL, 6); } k.cyl(0.035, 0.04, 0.04, 9, 0x24241f, { r: F }); k.bar([0, 0, -0.01], [0, 0, -0.42], 0.022, 0.022, OLIVE, 7); return k.bake(); }
