import * as THREE from 'three';
import { BONE, GOLD, IRON, MAGENTA, RUST, TEAL } from './palettes';
import { HINGE, Kit, type V3 } from './build';

const IRON2 = 0x45404f, IRON3 = 0x5d5666, PAPER = 0x4a4258, PAPER2 = 0x6a5f72;
const X: V3 = [0, 0, Math.PI / 2], F: V3 = [Math.PI / 2, 0, 0];

/** All foes face +z, toward the skiff. */
export function scuttler() {
  const k = new Kit(51);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const z = -0.62 + i * 0.62, hip: V3 = [s * 0.55, 0.95, z], fan = (i - 1) * 0.42;
    k.hingeAt(HINGE.stride, hip, (i + (s > 0 ? 1.5 : 0)) * 2.094, 0.42);
    const knee: V3 = [s * 1.25, 1.55, z + fan], foot: V3 = [s * 1.72, 0.0, z + fan * 1.8];
    k.bar(hip, knee, 0.15, 0.1, IRON3, 5); k.gem(0.17, RUST, { p: knee });
    k.bar(knee, foot, 0.13, 0.03, IRON2, 5);
  }
  k.hingeAt(HINGE.bob, [0, 0.95, 0], 0, 0.07);
  // lopsided carapace of bolted plates
  k.loft([[-0.95, 0.3, 0.2, 0.75, 1.15], [-0.3, 0.72, 0.42, 0.62, 1.62], [0.45, 0.8, 0.52, 0.62, 1.5], [0.95, 0.52, 0.42, 0.72, 1.12]], IRON);
  k.box(0.75, 0.1, 0.8, IRON3, { p: [0.18, 1.6, 0.05], r: [0.12, 0.3, -0.16] });
  k.box(0.5, 0.1, 0.55, RUST, { p: [-0.36, 1.5, -0.05], r: [0, -0.3, 0.3] });
  k.box(0.72, 0.11, 0.06, MAGENTA, { p: [0, 1.0, 0.98], glow: 1, jitter: 0 });
  k.gem(0.14, MAGENTA, { p: [0.3, 1.32, 0.86], glow: 1, jitter: 0 });
  k.bar([-0.3, 1.55, -0.4], [-0.55, 2.35, -0.75], 0.04, 0.015, IRON3, 4); k.gem(0.09, MAGENTA, { p: [-0.55, 2.36, -0.75], glow: 1 });
  for (const s of [-1, 1]) {
    k.hingeAt(HINGE.jaw, [s * 0.4, 0.8, 0.8], s, 0.5);
    k.bar([s * 0.42, 0.8, 0.85], [s * 0.5, 0.62, 1.35], 0.12, 0.09, IRON3, 5); k.bar([s * 0.5, 0.62, 1.35], [s * 0.16, 0.6, 1.72], 0.1, 0.02, BONE, 4);
  }
  return k.still().bake();
}

export function roller() {
  const k = new Kit(52), c: V3 = [0, 1.3, 0];
  k.hingeAt(HINGE.spinX, c, 0, -7);
  k.cyl(0.62, 0.62, 2.5, 9, MAGENTA, { p: c, r: X, glow: 0.95, jitter: 0.16 });
  for (const s of [-1, 1]) {
    k.cyl(1.0, 1.0, 0.16, 8, IRON2, { p: [s * 1.36, 1.3, 0], r: X });
    k.cyl(0.3, 0.16, 0.4, 6, RUST, { p: [s * 1.55, 1.3, 0], r: [0, 0, s * -Math.PI / 2] });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; k.box(0.1, 0.22, 0.5, IRON3, { p: [s * 1.45, 1.3 + Math.cos(a) * 0.66, Math.sin(a) * 0.66], r: [a, 0, 0] }); }
  }
  k.hingeAt(HINGE.plate, c, 0, 0.5);
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2, y = 1.3 + Math.cos(a) * 0.98, z = Math.sin(a) * 0.98;
    k.box(2.5, 0.16, 0.74, i % 2 ? IRON : IRON2, { p: [0, y, z], r: [a, 0, 0] });
    for (let j = 0; j < 3; j++) k.add(cone(0.14, 0.42), BONE, { p: [-0.85 + j * 0.85 + (i % 2) * 0.2 - 0.1, 1.3 + Math.cos(a) * 1.26, Math.sin(a) * 1.26], r: [a, 0, 0] });
  }
  return k.still().bake();
}

export function hauler() {
  const k = new Kit(53);
  // slab-sided crawler, two lanes wide
  k.loft([[-3.2, 2.5, 2.1, 0.9, 2.5], [-1.4, 2.7, 2.3, 0.7, 3.3], [1.4, 2.8, 2.2, 0.7, 3.1], [2.9, 2.5, 1.7, 0.8, 2.0]], IRON);
  for (let i = 0; i < 5; i++) k.box(0.9, 0.12, 1.2, i % 2 ? RUST : IRON3, { p: [-1.8 + i * 0.9, 3.0 - Math.abs(i - 2) * 0.05, 1.2], r: [0.34, 0, k.rand(-0.08, 0.08)] });
  // furnace grille with a hinged lower jaw
  k.box(3.3, 0.7, 0.1, MAGENTA, { p: [0, 1.5, 2.86], r: [-0.3, 0, 0], glow: 0.95 });
  for (let i = 0; i < 9; i++) k.box(0.13, 0.9, 0.16, IRON2, { p: [-1.6 + i * 0.4, 1.5, 2.94], r: [-0.3, 0, 0.12 * (i % 2 ? 1 : -1)] });
  k.hingeAt(HINGE.jaw, [0, 0.8, 2.6], 0, 0.35);
  k.box(4.2, 0.3, 0.8, IRON2, { p: [0, 0.7, 3.1] });
  for (let i = 0; i < 7; i++) k.add(cone(0.22, 0.6), BONE, { p: [-1.8 + i * 0.6, 0.95, 3.45], r: [0.5, 0, 0] });
  k.still();
  for (const s of [-1, 1]) {
    k.box(0.9, 0.2, 5.4, IRON3, { p: [s * 3.15, 1.72, 0] });
    k.box(0.16, 0.75, 4.0, RUST, { p: [s * 3.66, 1.35, 0], r: [0, 0, s * -0.12] });
    for (let i = 0; i < 4; i++) { const p: V3 = [s * 3.15, 0.72, -1.95 + i * 1.3]; k.hingeAt(HINGE.spinX, p, i, -4).cyl(0.62, 0.62, 0.7, 7, i % 2 ? IRON2 : IRON3, { p, r: X }); }
    for (let i = 0; i < 9; i++) { k.hingeAt(HINGE.cleat, [s * 3.15, 0, 0], i * 0.4, 4.4).box(0.95, 0.14, 0.24, IRON2, { p: [s * 3.15, 0.08, 0] }); }
    for (let i = 0; i < 2; i++) {
      const p: V3 = [s * 2.2, 3.2, -1.2 - i * 0.9];
      k.still().cyl(0.26, 0.3, 0.9, 7, IRON3, { p });
      k.hingeAt(HINGE.piston, p, i * 3.1 + s, 0.32).cyl(0.17, 0.17, 1.0, 6, BONE, { p: [p[0], p[1] + 0.5, p[2]] }).cyl(0.27, 0.27, 0.16, 6, RUST, { p: [p[0], p[1] + 1.0, p[2]] });
    }
    k.still().bar([s * 0.8, 3.1, -2.2], [s * 1.05, 4.7, -2.7], 0.3, 0.22, IRON2, 7);
    k.gem(0.24, MAGENTA, { p: [s * 1.5, 2.55, 2.25], glow: 1 });
  }
  k.box(1.0, 0.6, 0.9, IRON2, { p: [0.35, 3.45, 0.3], r: [0, 0.2, 0] }); k.box(0.7, 0.12, 0.05, MAGENTA, { p: [0.44, 3.52, 0.76], r: [0, 0.2, 0], glow: 1 });
  return k.bake();
}

export function kite() {
  const k = new Kit(54);
  // spine of vertebrae, long hinged beak, paper wings on iron battens
  for (let i = 0; i < 6; i++) k.box(0.2 - i * 0.015, 0.26 - i * 0.025, 0.3, i % 2 ? IRON : IRON3, { p: [0, 0.18, 0.7 - i * 0.42], r: [0.08 * i, 0, 0] });
  k.loft([[0.75, 0.3, 0.2, 0.05, 0.5], [1.25, 0.24, 0.14, 0.12, 0.42], [2.05, 0.06, 0.04, 0.14, 0.2]], IRON2);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.add(cone(0.05, 0.2), BONE, { p: [s * (0.22 - i * 0.045), 0.02, 1.1 + i * 0.24], r: [Math.PI, 0, 0] });
  for (const s of [-1, 1]) k.gem(0.1, MAGENTA, { p: [s * 0.24, 0.42, 0.98], glow: 1, jitter: 0 });
  k.hingeAt(HINGE.jaw, [0, 0.02, 0.75], 0, 0.9);
  k.loft([[0.75, 0.22, 0.26, -0.22, 0.0], [1.8, 0.05, 0.08, -0.12, -0.02]], IRON);
  k.still();
  // lantern belly: caged, faceted
  k.lathe([[0.02, -1.0], [0.3, -0.82], [0.44, -0.45], [0.3, -0.1], [0.02, 0.0]], 7, MAGENTA, { glow: 1, jitter: 0.2 });
  for (let i = 0; i < 7; i += 2) { const a = i / 7 * 6.283; k.bar([Math.cos(a) * 0.32, -0.08, Math.sin(a) * 0.32], [Math.cos(a) * 0.36, -0.84, Math.sin(a) * 0.36], 0.03, 0.03, IRON, 4); }
  for (const s of [-1, 1]) {
    const root: V3 = [s * 0.35, 0.25, 0], el: V3 = [s * 1.6, 0.35, 0.35], tip: V3 = [s * 3.1, 0.25, -0.5];
    k.hingeAt(HINGE.flap, root, 0, 0.42);
    k.bar([s * 0.1, 0.25, 0.2], el, 0.13, 0.1, IRON, 5); k.bar([s * 0.1, 0.25, -0.5], [s * 1.55, 0.25, -1.05], 0.05, 0.04, IRON2, 4);
    k.sheet([[s * 0.1, 0.24, 0.2], el, [s * 1.6, 0.25, -1.05], [s * 0.9, 0.22, -0.8], [s * 0.1, 0.22, -0.7]], PAPER);
    k.sheet([[s * 0.6, 0.27, 0.0], [s * 1.1, 0.3, 0.1], [s * 1.15, 0.28, -0.4], [s * 0.7, 0.26, -0.42]], RUST);
    k.hingeAt(HINGE.flapTip, el, 0, 0.62);
    k.gem(0.13, BONE, { p: el });
    k.bar(el, tip, 0.11, 0.03, IRON, 5); k.bar(el, [s * 2.5, 0.25, -1.25], 0.06, 0.015, IRON2, 4);
    k.sheet([el, tip, [s * 2.75, 0.22, -0.75], [s * 2.5, 0.22, -1.3], [s * 2.05, 0.22, -0.9], [s * 1.6, 0.25, -1.05]], PAPER2);
  }
  k.hingeAt(HINGE.cloth, [0, 0.1, -1.6], 0, 0.16);
  for (let i = 0; i < 5; i++) k.sheet([[0, 0.24 - i * 0.05, -1.55 - i * 0.42], [0, 0.0 - i * 0.05, -1.75 - i * 0.42], [0, 0.16 - i * 0.05, -2.05 - i * 0.42]], i % 2 ? RUST : BONE);
  return k.still().bake();
}

export const MOTH_ROOT = 1.1;
export function moth() {
  const k = new Kit(55);
  // Body: stacked bell segments; crown of bent battens; huge cut-paper wings with owl marks
  for (let i = 0; i < 6; i++) k.cyl(0.95 - i * 0.12, 1.12 - i * 0.12, 0.95, 9, i % 2 ? IRON2 : IRON, { p: [0, 0.6 + i * 0.04, 1.0 - i * 0.85], r: [F[0] - 0.1, 0, 0] });
  k.loft([[1.2, 0.85, 0.6, 0.0, 1.3], [2.1, 0.7, 0.4, 0.1, 1.15], [2.9, 0.22, 0.15, 0.25, 0.6]], IRON3);
  for (const s of [-1, 1]) {
    k.ball(0.42, 7, 5, MAGENTA, { p: [s * 0.62, 0.95, 1.95], glow: 0.9, jitter: 0.25 });
    k.hingeAt(HINGE.jaw, [s * 0.4, 0.2, 2.4], s, 0.5).bar([s * 0.45, 0.2, 2.4], [s * 0.75, -0.7, 3.1], 0.16, 0.12, IRON2, 5).bar([s * 0.75, -0.7, 3.1], [s * 0.15, -1.2, 3.5], 0.12, 0.02, BONE, 5).still();
    // feathered antennae
    let prev: V3 = [s * 0.4, 1.3, 1.6];
    for (let i = 1; i < 6; i++) { const p: V3 = [s * (0.4 + i * 0.5), 1.3 + Math.sin(i * 0.5) * 1.9, 1.6 + i * 0.22]; k.bar(prev, p, 0.08, 0.06, IRON3, 4); k.bar(p, [p[0] + s * 0.1, p[1] + 0.65, p[2] - 0.3], 0.05, 0.01, BONE, 4); prev = p; }
    const root: V3 = [s * MOTH_ROOT, 0.7, 0.4], el: V3 = [s * 5.0, 1.9, 0.9], tip: V3 = [s * 10.5, 2.6, -1.2];
    k.hingeAt(HINGE.flap, root, 0, 0.26);
    k.bar([s * 0.6, 0.7, 0.6], el, 0.24, 0.17, IRON3, 6); k.bar([s * 0.6, 0.6, -0.4], [s * 4.6, -0.4, -2.6], 0.14, 0.08, IRON2, 5);
    k.sheet([[s * 0.6, 0.7, 0.6], el, [s * 4.6, -0.4, -2.6], [s * 3.4, -0.6, -2.0], [s * 2.0, 0.1, -2.2], [s * 0.6, 0.5, -1.4]], PAPER);
    k.sheet([[s * 1.6, 0.95, 0.5], [s * 3.6, 1.55, 0.6], [s * 3.4, 1.0, -0.4], [s * 1.8, 0.75, -0.3]], RUST);
    // lower wing
    k.sheet([[s * 0.6, 0.5, -0.8], [s * 3.6, -0.7, -2.2], [s * 4.4, -2.4, -3.6], [s * 3.2, -2.2, -3.4], [s * 2.6, -3.0, -4.0], [s * 1.2, -0.6, -2.4]], PAPER2);
    k.hingeAt(HINGE.flapTip, el, 0, 0.34);
    k.ball(0.32, 6, 4, BONE, { p: el });
    k.bar(el, tip, 0.17, 0.04, IRON3, 5); k.bar(el, [s * 8.2, -0.3, -2.8], 0.1, 0.03, IRON2, 4); k.bar(el, [s * 6.0, -1.0, -2.9], 0.1, 0.03, IRON2, 4);
    k.sheet([el, tip, [s * 9.2, 1.4, -1.8], [s * 9.0, 0.2, -2.6], [s * 8.0, 0.5, -2.2], [s * 7.4, -0.8, -3.0], [s * 6.4, -0.2, -2.4], [s * 5.4, -1.3, -3.0], [s * 4.6, -0.4, -2.6]], PAPER2);
    // owl mark: broken ring, not an eye
    k.ring(0.95, 0.12, 4, 10, GOLD, { p: [s * 6.9, 1.0, -0.72], r: [-0.35, s * 0.3, 0], arc: 4.4 }); k.gem(0.38, MAGENTA, { p: [s * 6.9, 1.0, -0.65], glow: 0.9 });
    k.hingeAt(HINGE.cloth, [s * 0.5, 0.5, -4], s, 0.1);
    for (let i = 0; i < 6; i++) k.sheet([[s * 0.5, 0.7 - i * 0.12, -4 - i * 0.9], [s * 0.5, 0.0 - i * 0.12, -4.3 - i * 0.9], [s * (0.5 + i * 0.12), 0.3 - i * 0.12, -5.1 - i * 0.9]], i % 2 ? BONE : RUST);
    k.still();
  }
  return k.bake();
}
/** One weak point. Hangs from the moth; the sim places three of these. */
export function lantern() {
  const k = new Kit(56);
  k.lathe([[0.05, -1.3], [0.62, -1.0], [0.95, -0.25], [0.8, 0.45], [0.35, 0.85], [0.05, 0.9]], 8, MAGENTA, { glow: 1, jitter: 0.2 });
  for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + 0.4; k.bar([Math.cos(a) * 0.4, 0.85, Math.sin(a) * 0.4], [Math.cos(a) * 1.02, -0.2, Math.sin(a) * 1.02], 0.06, 0.06, IRON, 4); k.bar([Math.cos(a) * 1.02, -0.2, Math.sin(a) * 1.02], [Math.cos(a) * 0.4, -1.15, Math.sin(a) * 0.4], 0.06, 0.05, IRON, 4); }
  k.cyl(0.3, 0.5, 0.25, 8, IRON3, { p: [0, 0.95, 0] }); k.bar([0, 1.0, 0], [0, 2.0, -0.2], 0.08, 0.08, IRON2, 5);
  return k.bake();
}

function cone(r: number, h: number) { return new THREE.ConeGeometry(r, h, 5); }

// ---------------------------------------------------------------- wreckage
export function bitPlate() { const k = new Kit(61); k.box(0.8, 0.1, 0.6, IRON2, { r: [0, 0, 0.1] }); k.box(0.4, 0.13, 0.62, RUST, { p: [0.2, 0.01, 0] }); return k.bake(); }
export function bitLeg() { const k = new Kit(62); k.bar([-0.6, 0, 0], [0.1, 0.35, 0], 0.13, 0.1, IRON3, 5); k.bar([0.1, 0.35, 0], [0.8, -0.3, 0], 0.1, 0.03, IRON2, 5); k.gem(0.15, RUST, { p: [0.1, 0.35, 0] }); return k.bake(); }
export function bitWing() {
  const k = new Kit(63);
  k.bar([-0.8, 0, 0.3], [0.8, 0.1, 0.4], 0.07, 0.03, IRON3, 5);
  k.sheet([[-0.8, 0, 0.3], [0.8, 0.1, 0.4], [0.6, 0, -0.4], [0.2, 0, -0.15], [-0.2, 0, -0.65], [-0.8, 0, -0.45]], PAPER2);
  return k.bake();
}
export function bitGear() {
  const k = new Kit(64);
  k.ring(0.5, 0.13, 4, 10, IRON3); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; k.box(0.18, 0.18, 0.2, IRON2, { p: [Math.cos(a) * 0.66, Math.sin(a) * 0.66, 0], r: [0, 0, a] }); }
  k.box(0.95, 0.12, 0.1, RUST); return k.bake();
}
export function bitPlank() { const k = new Kit(65); k.box(1.1, 0.12, 0.28, 0xb5774a); k.box(0.2, 0.14, 0.3, BONE, { p: [0.3, 0, 0] }); k.box(0.16, 0.14, 0.3, RUST, { p: [-0.2, 0, 0] }); return k.bake(); }
export function bitEmber() { const k = new Kit(66); k.gem(0.32, MAGENTA, { glow: 1, s: [1, 1.5, 1], jitter: 0.25 }); return k.bake(); }

// ---------------------------------------------------------------- obstacles: bone + rust stripes in every world
export function obsLow() {
  const k = new Kit(71);
  // a keel timber lying across the lane, chained down
  k.group({ r: [0, 0.05, 0.02] }, () => {
    for (let i = 0; i < 6; i++) k.box(0.62, 0.62, 0.62, i % 2 ? BONE : RUST, { p: [-1.55 + i * 0.62, 0.42, 0], r: [k.rand(-0.06, 0.06), 0, 0] });
    for (let i = 0; i < 6; i++) k.box(0.6, 0.08, 0.66, i % 2 ? 0xfff6e2 : 0xf07a3c, { p: [-1.55 + i * 0.62, 0.76, 0], glow: 0.35 });
  });
  for (const s of [-1, 1]) { k.box(0.28, 1.0, 0.8, 0x4a3b3c, { p: [s * 1.75, 0.4, 0], r: [0, 0, s * 0.18] }); k.ring(0.24, 0.07, 4, 8, 0x6f6a70, { p: [s * 1.2, 0.2, 0.42], r: [0.4, 0, 0] }); }
  return k.bake();
}
export function obsTall() {
  const k = new Kit(72);
  // stump of a mast tower: tapering, banded, leaning, with cut stays
  k.group({ r: [0.04, 0, -0.06] }, () => {
    k.cyl(1.35, 1.6, 0.7, 7, 0x5a4a48, { p: [0, 0.3, 0] });
    for (let i = 0; i < 6; i++) k.cyl(1.12 - i * 0.09, 1.2 - i * 0.09, 0.86, 7, i % 2 ? BONE : RUST, { p: [0, 1.05 + i * 0.86, 0], r: [0, i * 0.12, 0] });
    k.cyl(0.95, 0.75, 0.24, 7, 0x4a3b3c, { p: [0, 6.0, 0] });
    k.box(3.1, 0.2, 0.24, 0x7a5a48, { p: [0, 5.2, 0], r: [0, 0, 0.1] });
    k.bar([-1.4, 5.1, 0], [-1.8, 2.8, 0.2], 0.04, 0.03, 0x4a3b3c, 4); k.bar([1.4, 5.35, 0], [1.75, 3.6, 0.2], 0.04, 0.03, 0x4a3b3c, 4);
  });
  return k.bake();
}
export function obsCrate() {
  const k = new Kit(73);
  const cols = [0xc98a52, 0xb0703c, 0xdba468, 0xa86238];
  const crate = (x: number, y: number, z: number, s: number, r: number, c: number) => k.group({ p: [x, y, z], r: [0, r, 0] }, () => {
    k.box(s, s, s, c);
    for (const a of [-1, 1]) { k.box(s * 1.04, s * 0.12, s * 1.04, BONE, { p: [0, a * s * 0.455, 0] }); }
    k.box(s * 0.12, s * 1.1, 0.05, 0x6a4028, { p: [0, 0, s * 0.51], r: [0, 0, 0.78] }); k.box(s * 0.12, s * 1.1, 0.05, 0x6a4028, { p: [0, 0, s * 0.51], r: [0, 0, -0.78] });
  });
  crate(-0.85, 0.75, 0, 1.5, 0.05, cols[0]!); crate(0.85, 0.75, 0.05, 1.5, -0.08, cols[1]!);
  crate(-0.7, 2.2, 0, 1.4, -0.12, cols[2]!); crate(0.85, 2.15, 0, 1.3, 0.16, cols[3]!); crate(0.05, 3.35, 0, 1.0, 0.4, cols[0]!);
  return k.bake();
}

// ---------------------------------------------------------------- pickups: gold and teal, each its own outline
export function pickCore() { const k = new Kit(81); k.gem(0.42, GOLD, { glow: 0.75, s: [1, 1.35, 1], jitter: 0.25 }); k.ring(0.62, 0.05, 4, 12, 0xfff0c0, { r: [1.2, 0, 0], glow: 0.7 }); return k.bake(); }
export function pickPower(kind: 'magnet' | 'overdrive' | 'doubleJump' | 'shield' | 'repair') {
  const k = new Kit(82), g = 0.7;
  k.ring(0.95, 0.07, 4, 6, BONE, { glow: 0.4 }); k.ring(1.1, 0.04, 4, 6, TEAL, { glow: 0.8, r: [0, 0, 0.52] });
  if (kind === 'magnet') { k.ring(0.38, 0.14, 5, 9, TEAL, { arc: Math.PI, glow: g, p: [0, 0.05, 0] }); for (const s of [-1, 1]) k.box(0.27, 0.28, 0.27, BONE, { p: [s * 0.38, -0.12, 0], glow: g }); }
  else if (kind === 'overdrive') for (let i = 0; i < 3; i++) k.add(cone(0.18, 0.55), GOLD, { p: [-0.36 + i * 0.36, i === 1 ? 0.15 : -0.08, 0], glow: g });
  else if (kind === 'doubleJump') for (let i = 0; i < 2; i++) for (const s of [-1, 1]) k.box(0.5, 0.15, 0.2, TEAL, { p: [s * 0.17, -0.16 + i * 0.36, 0], r: [0, 0, s * -0.7], glow: g });
  else if (kind === 'shield') { k.lathe([[0, 0.4], [0.35, 0.28], [0.44, -0.08], [0.3, -0.36]], 6, TEAL, { glow: g }); k.ring(0.38, 0.06, 4, 6, BONE, { p: [0, -0.36, 0], r: F, glow: g }); }
  else { k.box(0.2, 0.75, 0.2, GOLD, { glow: g, r: [0, 0, 0.6] }); k.ring(0.2, 0.08, 4, 7, GOLD, { p: [-0.26, 0.38, 0], glow: g, arc: 4.4 }); k.ring(0.2, 0.08, 4, 7, GOLD, { p: [0.26, -0.38, 0], glow: g, r: [0, 0, 3.1], arc: 4.4 }); }
  return k.bake();
}
