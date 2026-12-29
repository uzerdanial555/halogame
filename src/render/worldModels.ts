import type { BufferGeometry } from 'three';
import type { WorldId } from '../contract';
import { BONE, RUST, TEAL } from './palettes';
import { HINGE, Kit, type V3 } from './build';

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
}

// ------------------------------------------------------------ salt: a graveyard of keels
function rib() {
  const k = new Kit(101), path: V3[] = [[1.5, -1.5, 0]];
  for (let i = 1; i <= 7; i++) {
    const a = i / 7, n: V3 = [1.5 + Math.sin(a * 2.7) * 3.4 - a * a * 9.5, -1.5 + a * 17, 0];
    if (i % 2) k.box(0.5, 0.28, 2.6, 0x7b6258, { p: n, r: [0, 0, a] });
    path.push(n);
  }
  k.tube(path, (t) => 0.86 - t * 0.56, 0xb99f89);
  k.sheet([[1.9, 5.5, 0.1], [2.2, 8.6, 0.1], [2.6, 7.2, 1.5], [2.3, 5.2, 1.2]], BONE);
  k.bar([1.5, 9, 0], [2.2, 3.5, 0.7], 0.05, 0.05, 0x6b5650, 4); k.box(0.5, 0.7, 0.4, 0x5b7c86, { p: [2.2, 3.2, 0.7] });
  return k.bake();
}
function wreck() {
  const k = new Kit(102);
  k.group({ r: [-0.16, 0, 0.3] }, () => {
    k.loft([[-9, 0.2, 0.5, 1.0, 9.0], [-5, 1.6, 2.6, -1, 7.6], [1, 2.4, 3.3, -2, 6.8], [6, 2.2, 3.0, -2, 6.4]], 0x7d6a70);
    for (let i = 0; i < 4; i++) k.loft([[-8.6 + i * 0.2, 0.34, 0.5, 1.6 + i * 1.7, 1.95 + i * 1.7], [6.05, 2.5 + i * 0.16, 2.6 + i * 0.16, 0.2 + i * 1.5, 0.5 + i * 1.5]], i % 2 ? 0xa8563a : 0x5b4c56);
    k.box(5.6, 0.3, 6, 0xb79c86, { p: [0, 6.7, 2.5] });
    for (let i = 0; i < 5; i++) k.cyl(0.5, 0.5, 0.2, 8, i % 2 ? 0xf0d9a8 : 0x3b3038, { p: [2.9, 3.4, -2 + i * 1.7], r: [0, 0, 1.4], glow: i % 2 ? 0.7 : 0 });
    k.bar([0, 6.5, 0], [1.2, 14.5, 1.4], 0.35, 0.16, 0x8b7468, 6); k.bar([-2.4, 11, 0.8], [3.6, 11.8, 0.8], 0.16, 0.1, 0x8b7468, 5);
    k.hingeAt(HINGE.cloth, [0.6, 11.3, 0.8], 0, 0.06).sheet([[-2.2, 11, 0.8], [3.2, 11.7, 0.8], [2.4, 8.6, 0.9], [1.0, 9.4, 0.9], [-0.4, 8.2, 0.9]], BONE);
  });
  return k.bake();
}
function saltStack() {
  const k = new Kit(103);
  const c = [0xf7ead8, 0xe6d0c6, 0xd2b8bb] as const;
  k.rock(1.7, c[2], { p: [0, 0.5, 0], s: [1, 0.8, 1] }); k.rock(1.25, c[1], { p: [0.2, 2.1, 0], s: [1.15, 0.75, 1] }); k.rock(0.85, c[0], { p: [-0.1, 3.4, 0.1], s: [1.3, 0.8, 1.1] });
  k.rock(0.8, c[0], { p: [2.3, 0.2, 0.7] }); k.rock(0.6, c[1], { p: [-2.1, 0.1, -0.6] });
  return k.bake();
}
function buoy() {
  const k = new Kit(104);
  k.hingeAt(HINGE.sway, [0, 0, 0], 0, 0.006);
  k.group({ r: [0.1, 0, 0.22] }, () => {
    k.cyl(1.5, 0.9, 1.4, 9, RUST, { p: [0, 0.5, 0] }); k.cyl(1.55, 1.5, 0.3, 9, BONE, { p: [0, 1.3, 0] });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; k.bar([Math.cos(a) * 1.1, 1.4, Math.sin(a) * 1.1], [Math.cos(a) * 0.35, 4.2, Math.sin(a) * 0.35], 0.08, 0.07, 0x5b4c56, 4); }
    k.ring(0.8, 0.06, 4, 8, 0x5b4c56, { p: [0, 2.7, 0], r: [Math.PI / 2, 0, 0] });
    k.cyl(0.24, 0.55, 0.8, 7, 0xd9962f, { p: [0, 2.6, 0] }); k.cyl(0.3, 0.3, 0.5, 6, 0x9ff0e0, { p: [0, 4.5, 0], glow: 0.9 });
  });
  return k.bake();
}

// ------------------------------------------------------------ fungal: caps like parasols over a slot canyon
function cap(seed: number, h: number, r: number, top: number, spot: number) {
  const k = new Kit(seed);
  k.hingeAt(HINGE.sway, [0, 0, 0], 0, 0.09 / h);
  const path: V3[] = [[0, -1, 0]];
  for (let i = 1; i <= 4; i++) {
    const a = i / 4, n: V3 = [Math.sin(a * 2.2) * h * 0.09, -1 + a * (h + 1), Math.sin(a * 1.4) * h * 0.04];
    path.push(n);
  }
  k.tube(path, (t) => r * (0.27 - t * 0.14 + (1 - t) ** 4 * 0.1), 0xe6cfae, 11);
  k.group({ p: path[4]!, r: [0.12, 0, -0.14] }, () => {
    k.lathe([[r * 0.93, -r * 0.2], [r, -r * 0.12], [r * 0.82, r * 0.14], [r * 0.45, r * 0.36], [0.02, r * 0.42]], 11, top);
    k.lathe([[0.02, -r * 0.06], [r * 0.5, -r * 0.02], [r * 0.93, -r * 0.2]], 11, 0xffd9a0, { glow: 0.3 });
    for (let i = 0; i < 7; i++) { const a = i * 2.4, q = r * (0.2 + 0.085 * i); k.cyl(r * 0.06, r * 0.09, r * 0.08, 6, spot, { p: [Math.cos(a) * q, r * (0.42 - 0.5 * (q / r) * (q / r) + 0.02), Math.sin(a) * q], glow: 0.75 }); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; k.bar([Math.cos(a) * r * 0.8, -r * 0.1, Math.sin(a) * r * 0.8], [Math.cos(a) * r * 0.8, -r * (0.45 + 0.1 * (i % 3)), Math.sin(a) * r * 0.8], 0.05, 0.02, 0xffe2a8, 4, { glow: 0.5 }); }
  });
  return k.bake();
}
function canyonWall() {
  const k = new Kit(112);
  const c = [0x8a4a30, 0xa65c36, 0x6f3a2c, 0xb97040];
  for (let i = 0; i < 6; i++) k.loft([
    [-9 + k.rand(-1, 1), 4 - i * 0.35, 3.6 - i * 0.4 + k.rand(-0.5, 0.5), -2 + i * 3.4, 1.5 + i * 3.4],
    [0, 5 - i * 0.4 + k.rand(-0.8, 0.8), 4.7 - i * 0.4, -2 + i * 3.4, 1.5 + i * 3.4],
    [9 + k.rand(-1, 1), 4 - i * 0.35, 3.4 - i * 0.4, -2 + i * 3.4, 1.5 + i * 3.4]], c[i % 4]!, { jitter: 0.16 });
  for (let i = 0; i < 6; i++) k.cyl(1.5 - i * 0.1, 0.5, 0.45, 8, i % 2 ? 0xf0c890 : 0xd98a4a, { p: [-4.2 + i * 0.28, 3 + i * 2.1, -6 + i * 2.3], glow: 0.12 });
  return k.bake();
}
function puffs() {
  const k = new Kit(113);
  for (let i = 0; i < 5; i++) { const r = k.rand(0.35, 1.0), a = i * 1.9; k.hingeAt(HINGE.piston, [0, 0, 0], i, 0.03); k.ball(r, 6, 5, i % 2 ? 0x3fb8a4 : 0xffcf8a, { p: [Math.cos(a) * i * 0.42, r * 0.7, Math.sin(a) * i * 0.42], glow: i % 2 ? 0.55 : 0.3 }); }
  return k.bake();
}

// ------------------------------------------------------------ glass: a splash that went solid
function shards() {
  const k = new Kit(120), c = [0x2f7fa8, 0x4fb4cf, 0x1f5688, 0x8fe6f0], h = 12;
  for (let i = 0; i < 9; i++) {
    const a = k.rand(0, 6.28), q = k.rand(0, h * 0.26), l = h * k.rand(0.45, 1) * (1 - q / h), w = l * k.rand(0.09, 0.15);
    k.gem(1, c[i % 4]!, { p: [Math.cos(a) * q, l * 0.36, Math.sin(a) * q], s: [w, l * 0.62, w * 0.8], r: [Math.sin(a) * k.rand(0.1, 0.6), k.rand(0, 3), -Math.cos(a) * k.rand(0.1, 0.6)], glow: i % 4 === 3 ? 0.7 : 0.2, jitter: 0.16, hard: true });
  }
  return k.bake();
}
function wave() {
  const k = new Kit(122), c = [0x3f9fc0, 0x2a6f9c, 0x1f4f80, 0x9ff0f5];
  // a breaker caught mid-curl
  for (let i = 0; i < 9; i++) {
    const t = i / 8, a = 2.9 - t * 3.6, r = 8.5 - t * 3.8;
    k.gem(1, c[i % 4]!, { p: [Math.cos(a) * r * 0.8 + 2, Math.sin(a) * r + 1.5, Math.sin(i * 1.7) * 1.2], s: [1.0, 3.0, 3.2 - t * 1.8], r: [0, 0, a - 0.25], glow: i % 4 === 3 ? 0.65 : 0.2, jitter: 0.16, hard: true });
  }
  return k.bake();
}
function columns() {
  const k = new Kit(123);
  for (let i = 0; i < 9; i++) {
    const h = 2 + (i * 5 % 9) * 0.8, x = (i % 3) * 1.55 + (Math.floor(i / 3) % 2) * 0.75 - 1.6, z = Math.floor(i / 3) * 1.35 - 1.3;
    k.cyl(0.86, 0.9, h + 1, 6, i % 2 ? 0x24375a : 0x1b2a48, { p: [x, h / 2 - 0.5, z], hard: true }); k.cyl(0.8, 0.8, 0.05, 6, 0x6fd8ea, { p: [x, h + 0.03, z], glow: i % 3 ? 0.15 : 0.7, hard: true });
  }
  return k.bake();
}
function rod() {
  const k = new Kit(124);
  k.cyl(0.9, 1.3, 1.2, 6, 0x33466c, { p: [0, 0.3, 0] }); k.bar([0, 0.8, 0], [0.4, 11, 0], 0.26, 0.08, 0x4b628c, 6);
  for (let i = 0; i < 4; i++) k.ring(0.75 - i * 0.12, 0.09, 4, 9, i % 2 ? 0x9ff0f5 : 0xb08a50, { p: [0.15 + i * 0.07, 4.5 + i * 1.5, 0], r: [Math.PI / 2, 0, 0], glow: i % 2 ? 0.9 : 0.1 });
  k.ball(0.35, 7, 5, 0xd8ffff, { p: [0.4, 11.2, 0], glow: 1 });
  return k.bake();
}

// ------------------------------------------------------------ mills: a scrapyard that still turns
function mill() {
  const k = new Kit(131);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.78;
    k.bar([Math.cos(a) * 2.5, -1, Math.sin(a) * 2.5], [Math.cos(a) * 0.7, 15, Math.sin(a) * 0.7], 0.24, 0.16, 0x4a3a2c, 5);
    for (let j = 0; j < 4; j++) { const r0 = 2.35 - j * 0.42, r1 = r0 - 0.42, b = a + Math.PI / 2; k.bar([Math.cos(a) * r0, j * 3.7, Math.sin(a) * r0], [Math.cos(b) * r1, j * 3.7 + 3.7, Math.sin(b) * r1], 0.08, 0.08, 0x6a5238, 4); }
  }
  k.box(2.2, 1.7, 3.0, 0x8f4a2a, { p: [0, 15.6, 0] }); k.box(2.5, 0.25, 3.3, 0x5a4430, { p: [0, 16.6, 0] });
  k.box(0.2, 2.2, 2.6, 0xb58a3c, { p: [0, 16.2, -2.9] });
  const hub: V3 = [0, 15.7, 2.0];
  k.hingeAt(HINGE.spinZ, hub, 0, 0.95);
  k.cyl(0.6, 0.8, 0.9, 7, 0x3a2f26, { p: hub, r: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 5; i++) k.group({ p: hub, r: [0, 0, i / 5 * 6.283] }, () => {
    k.bar([0, 0, 0], [0, 9.4, 0], 0.17, 0.08, 0x5a4430, 5);
    for (let j = 0; j < 4; j++) if (!(i === 3 && j === 2)) k.sheet([[0.1, 1.9 + j * 1.85, 0.05], [1.7 + (j % 2) * 0.25, 2.0 + j * 1.85, 0.3], [1.6, 3.55 + j * 1.85, 0.3], [0.1, 3.6 + j * 1.85, 0.05]], [0xd9b25a, 0x9c5a30, 0xc7a878, 0x7a6a3c][(i + j) % 4]!);
  });
  return k.bake();
}
function heap() {
  const k = new Kit(132), c = [0x8f4a2a, 0x6a5238, 0xa8803c, 0x4a4038, 0x5f6a4a];
  k.rock(2.6, 0x54402c, { p: [0, 0, 0], s: [1.5, 0.8, 1.1] });
  for (let i = 0; i < 13; i++) { const a = i * 2.4, q = 3.2 - i * 0.2; k.box(k.rand(0.5, 1.9), k.rand(0.2, 1.2), k.rand(0.4, 1.6), c[i % 5]!, { p: [Math.cos(a) * q, 0.5 + i * 0.21, Math.sin(a) * q * 0.8], r: [k.rand(-0.6, 0.6), a, k.rand(-0.6, 0.6)] }); }
  k.ring(1.3, 0.24, 5, 12, 0x7a5a34, { p: [1.8, 2.0, 1.5], r: [0.4, 0.5, 0] }); k.box(2.4, 0.2, 0.2, 0x7a5a34, { p: [1.8, 2.0, 1.5], r: [0.4, 0.5, 0.6] });
  k.bar([-1, 2, 0], [-2.2, 5.4, 0.6], 0.16, 0.1, 0x4a3a2c, 5);
  return k.bake();
}
function tank() {
  const k = new Kit(133);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; k.bar([Math.cos(a) * 1.9, -1, Math.sin(a) * 1.9], [Math.cos(a) * 1.5, 4.6, Math.sin(a) * 1.5], 0.15, 0.15, 0x4a3a2c, 5); }
  k.cyl(2.0, 2.0, 3.2, 10, 0x9c6a34, { p: [0, 6, 0] }); k.cyl(0.2, 2.2, 1.2, 10, 0x6a4628, { p: [0, 8.1, 0] });
  for (let i = 0; i < 3; i++) k.ring(2.03, 0.08, 4, 12, 0x4a3a2c, { p: [0, 4.9 + i * 1.1, 0], r: [Math.PI / 2, 0, 0] });
  k.bar([1.7, 4.8, 0], [3.4, 0, 0.6], 0.2, 0.2, 0x6a5238, 6); k.box(1.0, 1.0, 0.1, 0xe6d9a0, { p: [0, 6.4, 2.16] });
  return k.bake();
}
function pole() {
  const k = new Kit(134);
  k.bar([0, -1, 0], [0.5, 8.5, 0], 0.22, 0.13, 0x3a2f26, 5); k.box(3.4, 0.2, 0.22, 0x4a3a2c, { p: [0.45, 7.7, 0], r: [0, 0, 0.12] }); k.box(2.4, 0.18, 0.2, 0x4a3a2c, { p: [0.4, 6.7, 0], r: [0, 0, -0.06] });
  for (let i = 0; i < 4; i++) k.cyl(0.1, 0.14, 0.3, 5, 0x9fc0a0, { p: [-0.9 + i * 0.9, 7.8 + i * 0.1, 0] });
  k.hingeAt(HINGE.cloth, [1.8, 7.8, 0], 0, 0.3).sheet([[1.8, 7.9, 0], [1.9, 6.0, 0], [1.9, 5.6, 0.7], [1.8, 6.9, 0.9]], 0xd9b25a);
  return k.bake();
}

export const PROPS: Record<WorldId, readonly PropDef[]> = {
  salt: [
    { geo: rib, every: 9, x: [11.5, 11.5], s: [0.95, 1.05], chance: 0.55, run: 7, face: true },
    { geo: wreck, every: 62, x: [30, 48], s: [0.9, 1.5], chance: 0.8, far: 2.7 },
    { geo: saltStack, every: 13, x: [12, 55], s: [0.5, 1.8], chance: 0.85 },
    { geo: buoy, every: 34, x: [10, 26], s: [0.7, 1.2], chance: 0.7 },
  ],
  fungal: [
    { geo: () => cap(110, 12, 5.2, 0xe07a34, 0xffe6a8), every: 17, x: [12, 24], s: [0.7, 1.35], chance: 0.9, far: 4 },
    { geo: () => cap(111, 6, 2.6, 0x2f9a8c, 0xd8ffe0), every: 12, x: [9.5, 20], s: [0.45, 1.2], chance: 0.8 },
    { geo: canyonWall, every: 17, x: [27, 34], s: [0.9, 1.4], chance: 0.95, face: true },
    { geo: puffs, every: 13, x: [8.8, 15], s: [0.5, 1.2], chance: 0.8 },
  ],
  glass: [
    { geo: shards, every: 19, x: [13, 40], s: [0.6, 1.6], chance: 0.9, far: 4.5 },
    { geo: wave, every: 41, x: [17, 26], s: [0.9, 1.5], chance: 0.85, face: true },
    { geo: columns, every: 15, x: [10.5, 30], s: [0.6, 1.3], chance: 0.8 },
    { geo: rod, every: 37, x: [10, 18], s: [0.9, 1.3], chance: 0.8 },
  ],
  mills: [
    { geo: mill, every: 38, x: [19, 48], s: [0.7, 1.3], chance: 0.9, far: 3.4, face: false },
    { geo: heap, every: 15, x: [11, 36], s: [0.6, 1.5], chance: 0.9 },
    { geo: tank, every: 44, x: [14, 28], s: [0.8, 1.2], chance: 0.8 },
    { geo: pole, every: 30, x: [9.6, 9.6], s: [1, 1], chance: 1, face: true },
  ],
};

/** Low rope-and-stake marker lining the road in every world: the main speed cue. */
export function stake() {
  const k = new Kit(141);
  k.bar([0, -0.3, 0], [0.1, 1.15, 0], 0.09, 0.07, 0x6a5048, 5); k.box(0.2, 0.2, 0.2, BONE, { p: [0.1, 1.12, 0], glow: 0.35 }); k.box(0.21, 0.08, 0.21, RUST, { p: [0.09, 0.9, 0] });
  return k.bake();
}

export const GATE_LEN = 30;
/** Sea-lock between worlds: two leaning towers, a lintel made of an upturned keel, a ribbed throat. */
export function gateFrame() {
  const k = new Kit(151), S = 0x5d5560, S2 = 0x78697a, L = GATE_LEN;
  for (const s of [-1, 1]) {
    k.loft([[-L, 3.4, 2.6, -1, 13], [0, 3.4, 2.6, -1, 13]], S, { p: [s * 11.2, 0, 0] });
    k.loft([[-3.5, 4.4, 3.1, -1, 21], [1.8, 4.8, 3.4, -1, 22]], S2, { p: [s * 13, 0, 0] });
    k.box(1.0, 15, 0.5, BONE, { p: [s * 9.4, 7, 1.9], r: [0, 0, s * 0.05] });
    for (let i = 0; i < 6; i++) k.box(1.02, 1.1, 0.54, i % 2 ? RUST : 0x7c3a22, { p: [s * (9.0 + i * 0.12), 1.6 + i * 2.3, 1.92], r: [0, 0, s * 0.5] });
    k.cyl(1.5, 1.5, 0.6, 10, 0x4a424c, { p: [s * 13, 17.4, 1.9], r: [Math.PI / 2, 0, 0] });
    k.hingeAt(HINGE.spinZ, [s * 13, 17.4, 2.3], 0, s * 1.6);
    for (let i = 0; i < 4; i++) k.box(0.4, 3.6, 0.3, 0xb58a3c, { p: [s * 13, 17.4, 2.35], r: [0, 0, i * Math.PI / 4] });
    k.still();
    k.cyl(0.4, 0.4, 1.0, 7, 0x9ff0e0, { p: [s * 9.6, 14.6, 2.1], glow: 1 });
    for (let i = 0; i < 6; i++) k.box(0.2, 0.9, 1.5, i % 2 ? 0xffd890 : 0x9ff0e0, { p: [s * 8.0, 4.4, -3 - i * 4.6], glow: 1, jitter: 0 });
  }
  k.loft([[-L, 9, 8, 11.5, 14.5], [0, 9, 8, 11.5, 14.5]], S);
  k.loft([[-3, 11.5, 2.0, 14, 19.5], [2.4, 11.8, 1.6, 14, 20]], 0x8a5a48);
  for (let i = 0; i < 5; i++) k.box(1.1, 0.8, 0.2, i === 2 ? TEAL : BONE, { p: [-5 + i * 2.5, 15.2, 2.55], glow: i === 2 ? 0.8 : 0, r: [0, 0, 0.1 * (i - 2)] });
  for (let i = 0; i < 7; i++) { const z = -1.5 - i * 4.5; for (const s of [-1, 1]) { k.bar([s * 8.2, -0.5, z], [s * 7.2, 7.5, z], 0.5, 0.45, S2, 5); k.bar([s * 7.2, 7.5, z], [0, 11.6, z], 0.45, 0.45, S2, 5); } }
  return k.bake();
}
/** One sliding leaf; the other is its mirror. */
export function gateDoor() {
  const k = new Kit(152);
  for (let i = 0; i < 6; i++) k.box(1.35, 11.6, 0.4, i % 2 ? 0x8f4a2a : 0x7a4630, { p: [0.7 + i * 1.36, 5.6, 0] });
  k.box(8.2, 0.7, 0.5, 0x4a424c, { p: [4.1, 2.2, 0] }); k.box(8.2, 0.7, 0.5, 0x4a424c, { p: [4.1, 8.8, 0] }); k.box(8.9, 0.6, 0.46, BONE, { p: [4.1, 5.5, 0], r: [0, 0, 0.66] });
  k.ring(1.0, 0.22, 5, 10, 0xb58a3c, { p: [1.0, 5.5, 0], arc: Math.PI, r: [0, 0, -Math.PI / 2] });
  return k.bake();
}
