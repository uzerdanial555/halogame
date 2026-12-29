import { HINGE, Kit, STUFF, type V3 } from './build';

/**
 * Two desert-patrol troopers in our own camouflage, cloth and webbing, no insignia. Modelled at life
 * size, scaled to match the truck. They face -z.
 */
const S = 1.25, SAND = 0xc6ad80, TAN = 0xa88f64, WEB = 0x94805a, STRAP = 0x7d6b4a, SUEDE = 0xa08058, SOLE = 0x4a3f33, GLOVE = 0x6f5c40, DARK = 0x2b2a27, LENS = 0x4e4a3c, STEEL = 0x6c6c66;
const SKIN = { juno: 0xb98058, bram: 0x8a5a3c } as const;
/** shoulder and neck heights above each figure's own origin; arm is shoulder to grip */
export const JUNO = { shoulder: [0.2 * S, 0.44 * S, -0.01] as V3, neck: 0.55 * S, arm: 0.66 } as const;
export const BRAM = { shoulder: [0.245 * S, 1.4 * S, 0] as V3, neck: 1.52 * S, arm: 0.66 } as const;
/** folds gather where a limb or waist bends */
const bend = (at: number, w = 0.2) => (t: number) => 0.35 + 1.3 * Math.exp(-(((t - at) / w) ** 2));

function head(k: Kit, tone: number) {
  k.of(STUFF.skin);
  k.skin([[0, -0.05, 0.018, 0.052, 0.055], [0, 0.0, 0.008, 0.054, 0.062], [0, 0.018, -0.018, 0.05, 0.072], [0, 0.04, -0.016, 0.066, 0.088], [0, 0.07, -0.01, 0.074, 0.096], [0, 0.105, -0.004, 0.077, 0.099], [0, 0.15, 0.002, 0.078, 0.1], [0, 0.2, 0.006, 0.07, 0.092]], tone, {}, 14);
  // brow, nose, cheeks, lips, jaw line
  k.skin([[0, 0.052, -0.104, 0.014, 0.012], [0, 0.066, -0.113, 0.017, 0.018], [0, 0.082, -0.108, 0.011, 0.014], [0, 0.108, -0.097, 0.008, 0.01]], tone, {}, 9); k.ball(0.02, 8, 5, tone, { p: [0, 0.121, -0.088], s: [2.6, 0.55, 0.9] });
  for (const s of [-1, 1]) { k.ball(0.024, 7, 5, tone, { p: [s * 0.036, 0.07, -0.074], s: [1.1, 0.8, 0.5] }); k.ball(0.0115, 7, 5, 0xe9e2d6, { p: [s * 0.031, 0.1, -0.0905] }); k.ball(0.0068, 6, 4, 0x2a1c14, { p: [s * 0.0305, 0.1, -0.0985] }); k.ball(0.0135, 7, 4, tone, { p: [s * 0.031, 0.1075, -0.0895], s: [1.1, 0.5, 1] }); k.box(0.032, 0.006, 0.008, 0x2c1d15, { p: [s * 0.033, 0.12, -0.101], r: [0, 0, s * -0.12], bevel: 0 }); k.skin([[s * 0.078, 0.06, 0.012, 0.007, 0.012], [s * 0.084, 0.08, 0.014, 0.01, 0.02], [s * 0.083, 0.108, 0.014, 0.008, 0.02]], tone, {}, 8); }
  k.ball(0.021, 8, 5, 0x9a5a48, { p: [0, 0.033, -0.099], s: [1, 0.24, 0.5] }); k.ball(0.019, 8, 5, 0x8d5140, { p: [0, 0.0265, -0.097], s: [0.9, 0.26, 0.5] });
}
/** Open-face combat helmet: fabric cover, band, rails, mount plate, strap. */
function helmet(k: Kit) {
  k.group({ p: [0, 0.128, 0.012], r: [-0.04, 0, 0], s: [1, 1, 1.17] }, () => {
    k.of(STUFF.camo).lathe([[0.121, -0.012], [0.121, 0.01], [0.117, 0.045], [0.102, 0.086], [0.072, 0.116], [0.036, 0.13], [0.004, 0.134]], 13, SAND);
    k.of(STUFF.rubber).lathe([[0.104, -0.012], [0.122, -0.016], [0.125, -0.008], [0.12, 0.0]], 13, TAN);
    // elastic band with two stitched loops, seams over the crown
    k.of(STUFF.cloth).lathe([[0.119, 0.012], [0.1225, 0.016], [0.122, 0.032], [0.117, 0.037]], 13, WEB); for (const a of [0, 1.05, -1.05]) k.tube([[Math.sin(a) * 0.115, 0.05, Math.cos(a) * 0.115], [Math.sin(a) * 0.09, 0.101, Math.cos(a) * 0.09], [Math.sin(a) * 0.04, 0.131, Math.cos(a) * 0.04]], () => 0.0022, STRAP, 5);
    for (const a of [0.5, -0.5]) k.box(0.026, 0.026, 0.004, STRAP, { p: [Math.sin(a) * 0.123, 0.024, Math.cos(a) * 0.123], r: [0, a, 0], bevel: 0 });
  });
  k.of(STUFF.plain); for (const s of [-1, 1]) { k.box(0.007, 0.024, 0.11, DARK, { p: [s * 0.12, 0.142, 0.01], r: [0.05, s * 0.04, 0], bevel: 0.002 }); for (let i = 0; i < 3; i++) k.box(0.009, 0.007, 0.018, STEEL, { p: [s * 0.121, 0.142, -0.025 + i * 0.034], bevel: 0 }); }
  k.box(0.045, 0.04, 0.012, DARK, { p: [0, 0.185, -0.125], r: [0.28, 0, 0], bevel: 0.004 });
  k.of(STUFF.cloth); for (const s of [-1, 1]) { k.tube([[s * 0.095, 0.13, -0.035], [s * 0.076, 0.05, -0.05], [s * 0.035, -0.004, -0.066]], () => 0.0055, STRAP, 6); k.tube([[s * 0.095, 0.125, 0.06], [s * 0.077, 0.055, 0.0], [s * 0.06, 0.03, -0.055]], () => 0.005, STRAP, 6); } k.box(0.07, 0.016, 0.02, STRAP, { p: [0, -0.004, -0.076], bevel: 0.006 });
}
function goggles(k: Kit, p: V3, tilt: number) {
  k.group({ p, r: [tilt, 0, 0] }, () => { k.of(STUFF.rubber).skin([[0, -0.03, 0.016, 0.05, 0.016], [0, -0.022, 0.012, 0.076, 0.028], [0, 0.0, 0.01, 0.084, 0.034], [0, 0.02, 0.012, 0.078, 0.028], [0, 0.027, 0.016, 0.06, 0.018]], TAN, {}, 12); k.of([0.12, 0.2, 0]).skin([[0, -0.021, 0.004, 0.05, 0.022], [0, -0.013, 0.002, 0.067, 0.03], [0, 0.004, 0.002, 0.07, 0.031], [0, 0.019, 0.004, 0.058, 0.024]], LENS, {}, 12); });
}
function boot(k: Kit, x: number, y: number, z: number, yaw: number) {
  k.group({ p: [x, y, z], r: [0, yaw, 0] }, () => {
    k.of(STUFF.cloth).skin([[0, 0.02, -0.035, 0.05, 0.13], [0, 0.05, -0.04, 0.051, 0.125], [0, 0.085, -0.015, 0.047, 0.09], [0, 0.12, 0.012, 0.047, 0.06], [0, 0.2, 0.016, 0.053, 0.06], [0, 0.235, 0.016, 0.05, 0.058]], SUEDE, {}, 14); k.of(STUFF.rubber).skin([[0, 0.0, -0.035, 0.05, 0.132], [0, 0.022, -0.035, 0.055, 0.137], [0, 0.028, -0.035, 0.05, 0.13]], SOLE, {}, 14);
    k.of(STUFF.cloth); for (let i = 0; i < 4; i++) k.box(0.05, 0.006, 0.01, STRAP, { p: [0, 0.085 + i * 0.03, -0.092 + i * 0.026], r: [-0.8, 0, 0], bevel: 0 });
  });
}
/** Trouser leg with a cargo pocket and strapped knee pad. */
function leg(k: Kit, hip: V3, knee: V3, ankle: V3, side: number) {
  const m = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], path = [hip, m(hip, knee, 0.5), knee, m(knee, ankle, 0.5), ankle];
  k.of(STUFF.camo).tube(path, (t) => (t < 0.5 ? 0.092 - t * 0.044 : 0.07 - (t - 0.5) * 0.022) * (1 + 0.055 * Math.sin(t * 58) * Math.exp(-(((t - 0.5) / 0.14) ** 2)) + 0.05 * Math.sin(t * 40) * Math.max(0, t - 0.75) * 3), SAND, 11);
  const d: V3 = [knee[0] - (hip[0] + ankle[0]) / 2, knee[1] - (hip[1] + ankle[1]) / 2, knee[2] - (hip[2] + ankle[2]) / 2], l = Math.hypot(...d) || 1, f: V3 = l > 0.05 ? [d[0] / l, d[1] / l, d[2] / l] : [0, 0, -1];
  k.of(STUFF.rubber).ball(0.062, 10, 7, TAN, { p: [knee[0] + f[0] * 0.038, knee[1] + f[1] * 0.038, knee[2] + f[2] * 0.038], s: [0.92, 1.08, 0.92] }); const q = m(hip, knee, 0.62); k.of(STUFF.camo).box(0.035, 0.14, 0.12, SAND, { p: [q[0] + side * 0.068, q[1], q[2]], r: [Math.atan2(-(knee[2] - hip[2]), -(knee[1] - hip[1])) * -1, 0, 0], bevel: 0.014 });
}
/** Plate carrier with pouches, worn over the jacket; `y` runs from waist to shoulder. */
function carrier(k: Kit, y0: number, y1: number, w: number, d: number) {
  const h = y1 - y0, mid = (y0 + y1) / 2;
  k.of(STUFF.cloth); k.box(w * 1.5, h * 0.86, 0.045, TAN, { p: [0, mid + 0.01, -d - 0.012], bevel: 0.018 }); k.box(w * 1.5, h * 0.92, 0.045, TAN, { p: [0, mid + 0.015, d + 0.012], bevel: 0.018 });
  k.skin([[0, y0 + 0.02, 0, w * 0.98, d * 1.02], [0, y0 + 0.03, 0, w * 1.08, d * 1.13], [0, y0 + 0.13, 0, w * 1.09, d * 1.14], [0, y0 + 0.14, 0, w * 0.98, d * 1.02]], TAN, {}, 14);
  for (const s of [-1, 1]) { k.tube([[s * w * 0.52, y1 - 0.03, d + 0.02], [s * w * 0.56, y1 + 0.045, d * 0.4], [s * w * 0.56, y1 + 0.045, -d * 0.4], [s * w * 0.52, y1 - 0.05, -d - 0.015]], () => 0.021, TAN, 8); for (let i = 0; i < 3; i++) k.box(w * 1.46, 0.008, 0.004, STRAP, { p: [0, y0 + 0.15 + i * h * 0.19, s * (d + 0.036)], bevel: 0 }); }
  for (let i = 0; i < 3; i++) { const x = (i - 1) * w * 0.5; k.box(w * 0.44, 0.13, 0.045, WEB, { p: [x, y0 + 0.09, -d - 0.055], bevel: 0.013 }); k.box(w * 0.46, 0.04, 0.05, STRAP, { p: [x, y0 + 0.145, -d - 0.056], bevel: 0.01 }); }
}

/** Compact, seated, origin at the hips. */
export function junoBody() {
  const k = new Kit(21);
  k.group({ s: S }, () => {
    for (const s of [-1, 1]) { leg(k, [s * 0.085, 0.02, 0.02], [s * 0.125, 0.09, -0.4], [s * 0.105, -0.2, -0.52], s); boot(k, s * 0.105, -0.3, -0.535, -s * 0.08); }
    k.of(STUFF.camo).cloth([[0, -0.06, 0.02, 0.15, 0.125], [0, 0.04, 0.02, 0.158, 0.12], [0, 0.15, 0.012, 0.142, 0.104], [0, 0.28, 0, 0.158, 0.11], [0, 0.39, -0.002, 0.172, 0.108], [0, 0.46, 0, 0.15, 0.09], [0, 0.515, 0.004, 0.06, 0.058]], SAND, 0.035, bend(0.2));
    for (const s of [-1, 1]) k.tube([[s * 0.05, 0.49, 0], [s * 0.13, 0.468, -0.004], [s * 0.192, 0.436, -0.01], [s * 0.226, 0.4, -0.012]], (t) => (0.05 + t * 0.018) * Math.sqrt(1 - Math.max(0, t - 0.6) ** 2 * 6), SAND, 11);
    k.of(STUFF.leather).skin([[0, 0.02, 0.02, 0.152, 0.12], [0, 0.026, 0.02, 0.17, 0.134], [0, 0.062, 0.018, 0.168, 0.132], [0, 0.068, 0.018, 0.15, 0.116]], STRAP, {}, 14);
    carrier(k, 0.1, 0.45, 0.15, 0.108); k.of(STUFF.cloth).box(0.2, 0.15, 0.06, WEB, { p: [0, 0.25, 0.162], bevel: 0.024 }); k.of(STUFF.plain).cyl(0.036, 0.036, 0.12, 9, TAN, { p: [0.165, 0.02, 0.07] });
    // sand scarf bundled at the throat
    k.of(STUFF.cloth).cloth([[0, 0.485, 0.002, 0.08, 0.078], [0, 0.505, -0.002, 0.104, 0.1], [0, 0.54, -0.006, 0.1, 0.1], [0, 0.575, -0.008, 0.074, 0.078]], 0xd2b98c, 0.09, undefined, 18);
  });
  return k.bake({ ao: 0.05 });
}
/** Origin at the neck. Goggles down, scarf over nose and mouth. */
export function junoHead() {
  const k = new Kit(22);
  k.group({ s: S }, () => {
    head(k, SKIN.juno); helmet(k); goggles(k, [0, 0.102, -0.082], 0);
    k.of(STUFF.cloth).skin([[0, 0.092, 0.012, 0.088, 0.106], [0, 0.098, 0.012, 0.0925, 0.111], [0, 0.112, 0.012, 0.0925, 0.111], [0, 0.118, 0.012, 0.088, 0.106]], STRAP, {}, 14);
    k.cloth([[0, -0.04, -0.004, 0.064, 0.074], [0, 0.0, -0.014, 0.07, 0.09], [0, 0.035, -0.014, 0.0805, 0.104], [0, 0.07, -0.024, 0.083, 0.118], [0, 0.088, -0.024, 0.081, 0.11]], 0xd2b98c, 0.035, undefined, 20);
    k.of(STUFF.plain).skin([[0, 0.02, 0.058, 0.05, 0.034], [0, 0.07, 0.066, 0.068, 0.044], [0, 0.13, 0.05, 0.078, 0.056]], 0x2b1e18, {}, 12);
  });
  return k.bake({ ao: 0.028 });
}

/** Broad, standing, origin between the boots. His back is what players see most. */
export function bramBody() {
  const k = new Kit(31);
  k.group({ s: S }, () => {
    for (const s of [-1, 1]) { leg(k, [s * 0.095, 0.9, 0.01], [s * 0.135, 0.5, -0.045], [s * 0.15, 0.19, s * 0.03], s); boot(k, s * 0.15, 0, s * 0.03, -s * 0.2); }
    k.of(STUFF.camo).skin([[0, 0.8, 0.018, 0.12, 0.105], [0, 0.86, 0.02, 0.18, 0.138], [0, 0.95, 0.02, 0.182, 0.136], [0, 1.0, 0.018, 0.17, 0.126]], SAND, {}, 14);
    k.cloth([[0, 0.88, 0.02, 0.19, 0.145], [0, 0.97, 0.018, 0.184, 0.136], [0, 1.08, 0.008, 0.18, 0.128], [0, 1.22, 0, 0.205, 0.134], [0, 1.34, -0.002, 0.222, 0.13], [0, 1.42, 0, 0.2, 0.108], [0, 1.48, 0.004, 0.075, 0.068]], SAND, 0.03, bend(0.2));
    for (const s of [-1, 1]) k.tube([[s * 0.06, 1.455, 0.004], [s * 0.16, 1.432, 0.002], [s * 0.235, 1.398, 0], [s * 0.27, 1.358, 0]], (t) => (0.054 + t * 0.022) * Math.sqrt(1 - Math.max(0, t - 0.6) ** 2 * 6), SAND, 11);
    k.of(STUFF.leather).skin([[0, 0.93, 0.02, 0.18, 0.136], [0, 0.936, 0.02, 0.2, 0.152], [0, 0.98, 0.018, 0.197, 0.149], [0, 0.986, 0.018, 0.178, 0.132]], STRAP, {}, 14);
    carrier(k, 1.0, 1.42, 0.192, 0.13);
    // back panel: webbing ladder, radio in its pouch, side pouches, drink tube, drag handle
    k.of(STUFF.cloth); k.tube([[-0.06, 1.425, 0.15], [-0.03, 1.462, 0.17], [0.03, 1.462, 0.17], [0.06, 1.425, 0.15]], () => 0.011, STRAP, 7);
    k.box(0.21, 0.27, 0.095, WEB, { p: [0.01, 1.22, 0.205], bevel: 0.026 }); k.box(0.215, 0.07, 0.1, TAN, { p: [0.01, 1.345, 0.207], bevel: 0.016 }); for (const x of [-0.055, 0.075]) { k.box(0.022, 0.15, 0.006, STRAP, { p: [x, 1.29, 0.257], bevel: 0 }); k.of(STUFF.steel).box(0.03, 0.02, 0.01, STEEL, { p: [x, 1.225, 0.258], bevel: 0.003 }); k.of(STUFF.cloth); }
    k.of(STUFF.paint).box(0.16, 0.05, 0.07, 0x55583f, { p: [0.01, 1.392, 0.205], bevel: 0.01 }); k.of(STUFF.plain); for (let i = 0; i < 3; i++) k.cyl(0.011, 0.012, 0.022, 8, DARK, { p: [-0.035 + i * 0.045, 1.425, 0.205] }); k.tube([[0.075, 1.41, 0.2], [0.13, 1.45, 0.16], [0.16, 1.47, 0.06], [0.12, 1.5, -0.02]], () => 0.007, DARK, 6);
    k.of(STUFF.cloth); for (const s of [-1, 1]) { k.box(0.085, 0.14, 0.075, WEB, { p: [s * 0.17, 1.09, 0.135], r: [0, s * 0.6, 0], bevel: 0.018 }); k.box(0.09, 0.045, 0.08, STRAP, { p: [s * 0.172, 1.145, 0.137], r: [0, s * 0.6, 0], bevel: 0.012 }); } k.box(0.22, 0.12, 0.1, WEB, { p: [0, 0.955, 0.185], bevel: 0.03 }); k.box(0.2, 0.012, 0.104, STRAP, { p: [0, 0.975, 0.186], bevel: 0 });
    for (const s of [-1, 1]) k.hingeAt(HINGE.cloth, [s * 0.1, 1.03, 0.175], s, 0.35).box(0.018, 0.13, 0.004, STRAP, { p: [s * 0.1, 0.965, 0.18], bevel: 0 }).still(); // loose strap ends
    k.of(STUFF.gunmetal).hingeAt(HINGE.whip, [-0.055, 1.41, 0.215], 2, 0.5); for (let i = 0; i < 4; i++) k.bar([-0.055, 1.41 + i * 0.13, 0.215], [-0.055, 1.54 + i * 0.13, 0.215], 0.0062 - i * 0.0008, 0.0054 - i * 0.0008, DARK, 5); k.still();
    k.of(STUFF.cloth).cloth([[0, 1.45, 0.002, 0.092, 0.085], [0, 1.475, 0, 0.112, 0.102], [0, 1.515, -0.004, 0.098, 0.094], [0, 1.54, -0.006, 0.07, 0.068]], 0x8f7d58, 0.09, undefined, 18);
  });
  return k.bake({ ao: 0.05 });
}
/** Origin at the neck. Goggles up on the helmet, headset and microphone. */
export function bramHead() {
  const k = new Kit(32);
  k.group({ s: S * 1.02 }, () => {
    head(k, SKIN.bram); helmet(k); goggles(k, [0, 0.19, -0.142], 0.34);
    k.of(STUFF.plain).skin([[0, 0.0, -0.018, 0.054, 0.076], [0, 0.02, -0.018, 0.0635, 0.0865], [0, 0.044, -0.012, 0.0725, 0.0925], [0, 0.05, -0.01, 0.07, 0.088]], 0x5b3b29, {}, 12); // stubble
    k.of(STUFF.cloth).skin([[0, 0.152, 0.012, 0.114, 0.138], [0, 0.157, 0.012, 0.122, 0.148], [0, 0.172, 0.014, 0.12, 0.146], [0, 0.177, 0.014, 0.11, 0.134]], STRAP, {}, 14);
    k.of(STUFF.rubber); for (const s of [-1, 1]) { k.skin([[s * 0.094, 0.036, 0.014, 0.014, 0.022], [s * 0.1, 0.052, 0.014, 0.024, 0.036], [s * 0.1, 0.098, 0.014, 0.024, 0.038], [s * 0.096, 0.118, 0.014, 0.014, 0.026]], 0x5c5643, {}, 12); k.of(STUFF.plain).box(0.006, 0.05, 0.036, DARK, { p: [s * 0.125, 0.076, 0.014], bevel: 0.002 }); k.of(STUFF.rubber); }
    k.of(STUFF.plain).tube([[-0.11, 0.05, 0.0], [-0.096, 0.03, -0.06], [-0.05, 0.026, -0.112]], () => 0.0045, DARK, 6); k.of(STUFF.rubber).ball(0.0125, 7, 5, DARK, { p: [-0.042, 0.026, -0.116], s: [1.5, 1, 1] });
    k.of(STUFF.plain).skin([[0, 0.01, 0.06, 0.05, 0.03], [0, 0.07, 0.068, 0.07, 0.044], [0, 0.13, 0.054, 0.078, 0.056]], 0x1f1612, {}, 12);
  });
  return k.bake({ ao: 0.028 });
}

/** Arm from the shoulder at the origin to a closed fist 0.66 along -z, elbow dropped. The fist wraps an upright grip. */
export function sleeve(who: 'juno' | 'bram', side: number) {
  const j = who === 'juno', k = new Kit(j ? 25 : 35), el: V3 = [side * 0.075, -0.15, -0.31], w: V3 = [0, -0.01, -0.575], mid: V3 = [side * 0.045, -0.085, -0.16], r = j ? 0.068 : 0.078;
  const crease = (at: number) => (t: number) => 1 + 0.06 * Math.sin(t * 70) * Math.exp(-(((t - at) / 0.16) ** 2)) + 0.03 * Math.sin(t * 31);
  k.of(STUFF.camo).ball(r * 1.03, 11, 8, SAND);
  if (j) k.tube([[0, 0, 0.02], mid, el, [side * 0.04, -0.085, -0.45], w], (t) => r * (1.06 - t * 0.38) * crease(0.5)(t), SAND, 11);
  else {
    k.tube([[0, 0, 0.02], mid, [el[0] * 0.98, el[1] * 0.96, el[2] * 0.95]], (t) => r * (1.08 - t * 0.1) * crease(0.8)(t), SAND, 11); k.tube([[el[0] * 0.8, el[1] * 0.8, el[2] * 0.8], [el[0] * 0.98, el[1] * 0.97, el[2] * 0.96]], () => r * 1.14, TAN, 12);
    k.of(STUFF.skin).tube([[el[0] * 0.9, el[1] * 0.92, el[2] * 0.92], el, [side * 0.042, -0.085, -0.45], w], (t) => 0.058 - t * 0.02 + 0.006 * Math.sin(t * 3.1), SKIN.bram, 12); k.of(STUFF.plain).cyl(0.027, 0.027, 0.014, 10, DARK, { p: [side * 0.012, 0.03, -0.535] }); k.of(STUFF.leather).tube([[side * 0.014, -0.02, -0.522], [side * 0.008, -0.015, -0.548]], () => 0.045, STRAP, 12);
  }
  k.of(STUFF.leather).tube([[side * 0.006, -0.014, -0.548], [0, -0.008, -0.59]], () => 0.044, GLOVE, 12); k.box(0.052, 0.098, 0.09, GLOVE, { p: [side * 0.026, -0.004, -0.632], bevel: 0.022 });
  // four fingers curled round the grip, thumb over the top
  for (let i = 0; i < 4; i++) { const y = 0.034 - i * 0.0245; k.tube([[side * 0.03, y, -0.664], [side * 0.012, y, -0.698], [-side * 0.022, y, -0.694], [-side * 0.034, y, -0.66], [-side * 0.022, y, -0.638]], (t) => 0.0135 - t * 0.0025, GLOVE, 7); } k.tube([[side * 0.022, 0.03, -0.61], [-side * 0.008, 0.052, -0.63], [-side * 0.03, 0.044, -0.662]], () => 0.0135, GLOVE, 7);
  k.of(STUFF.plain).box(0.04, 0.05, 0.012, TAN, { p: [side * 0.053, 0.004, -0.632], r: [0, side * Math.PI / 2, 0], bevel: 0.004 });
  return k.bake({ ao: 0.03 });
}
