import * as THREE from 'three';
import type { WorldId } from '../contract';

export const MAGENTA = 0xff1f9c;
export const TEAL = 0x2fd6bd;
export const GOLD = 0xffc23a;
export const BONE = 0xf4e8cf;
export const RUST = 0xd4552a;
export const IRON = 0x2b2a35;

export interface Palette {
  top: THREE.Color; mid: THREE.Color; hor: THREE.Color;
  sun: THREE.Color; sunDir: THREE.Vector3; sunSize: number;
  key: THREE.Color; ambHi: THREE.Color; ambLo: THREE.Color; rim: THREE.Color;
  fog: number; stars: number; cloud: number; moons: number;
  gA: THREE.Color; gB: THREE.Color; gLine: THREE.Color; dust: THREE.Color;
  /** ground mirror strength, dune height */
  wet: number; dune: number;
  tint: THREE.Color;
}

/** Colours are authored and blended in display space; nothing is converted. */
export const rgb = (h: number) => new THREE.Color().setHex(h, THREE.LinearSRGBColorSpace);
const D = (x: number, y: number, z: number) => new THREE.Vector3(x, y, -z).normalize();

type Raw = readonly [top: number, mid: number, hor: number, sun: number, key: number, hi: number, lo: number, rim: number,
  gA: number, gB: number, line: number, dust: number, tint: number];
interface Rest { dir: THREE.Vector3; size: number; fog: number; stars: number; cloud: number; moons: number; wet: number; dune: number }
function pal(c: Raw, o: Rest): Palette {
  return {
    top: rgb(c[0]), mid: rgb(c[1]), hor: rgb(c[2]), sun: rgb(c[3]), key: rgb(c[4]), ambHi: rgb(c[5]), ambLo: rgb(c[6]), rim: rgb(c[7]),
    gA: rgb(c[8]), gB: rgb(c[9]), gLine: rgb(c[10]), dust: rgb(c[11]), tint: rgb(c[12]),
    sunDir: o.dir, sunSize: o.size, fog: o.fog, stars: o.stars, cloud: o.cloud, moons: o.moons, wet: o.wet, dune: o.dune,
  };
}

/** Two lights per world: first visit, and how it looks when the route loops. */
export const PALETTES: Record<WorldId, readonly [Palette, Palette]> = {
  salt: [
    pal([0x2e6f9c, 0xf0a98c, 0xffeccb, 0xfff2cf, 0xffe9cf, 0x9fb4cc, 0x8d6f78, 0xfff3dc, 0xf3e4cf, 0xd9bfb4, 0x8b6c80, 0xfff1dc, 0xffffff],
      { dir: D(-0.42, 0.13, 1), size: 0.055, fog: 0.0062, stars: 0.12, cloud: 0.55, moons: 1, wet: 0.5, dune: 0.5 }),
    pal([0x15324f, 0x4f7f98, 0xe8d6b8, 0xfff0c4, 0xd9e6ee, 0x6f8fae, 0x4a4a66, 0xdaf3ff, 0xaebfca, 0x7f93a6, 0x3f5268, 0xd5e6ee, 0xcfdcea],
      { dir: D(-0.36, 0.15, 1), size: 0.04, fog: 0.0066, stars: 0.6, cloud: 0.35, moons: 1, wet: 0.6, dune: 0.5 }),
  ],
  fungal: [
    pal([0x12464e, 0xc9602a, 0xffc873, 0xffb347, 0xffd9a0, 0x9a7a68, 0x4a2a2a, 0xffc070, 0x86604a, 0x43363a, 0x2b2226, 0xe0a872, 0xffffff],
      { dir: D(0.22, 0.12, 1), size: 0.1, fog: 0.0078, stars: 0.05, cloud: 0.5, moons: 0, wet: 0.12, dune: 1.6 }),
    pal([0x0a2a3a, 0x1f7f78, 0xc9eeb0, 0xe9ffc0, 0xe6ffd8, 0x5f8f88, 0x1f3a40, 0xd0ffd0, 0x3f6a58, 0x24443f, 0x10272a, 0x9fd6a8, 0xb8e6d6],
      { dir: D(-0.3, 0.2, 1), size: 0.05, fog: 0.008, stars: 0.4, cloud: 0.4, moons: 0, wet: 0.2, dune: 1.6 }),
  ],
  glass: [
    pal([0x040a20, 0x10335f, 0x4fa9bf, 0x9fe8f5, 0xc9e6ff, 0x5d7fae, 0x1b2748, 0x9ff0ff, 0x16304f, 0x0b1a33, 0x57d3e8, 0x9fdcf0, 0xffffff],
      { dir: D(0.1, 0.3, 1), size: 0, fog: 0.0072, stars: 1, cloud: 0.8, moons: 0, wet: 0.75, dune: 0.8 }),
    pal([0x0a0f1c, 0x2f4a50, 0xb8d8c0, 0xe6ffe6, 0xe0fff0, 0x6f9a96, 0x20343c, 0xd0fff0, 0x274a4c, 0x142c32, 0x9ff0d0, 0xc0f0dc, 0xd8ffe8],
      { dir: D(-0.2, 0.25, 1), size: 0, fog: 0.0074, stars: 0.7, cloud: 0.9, moons: 0, wet: 0.75, dune: 0.8 }),
  ],
  mills: [
    pal([0x3a4a22, 0xd39a1c, 0xfff29a, 0xfffac0, 0xffeeb8, 0x9a9460, 0x403420, 0xffe87a, 0x8a6430, 0x4f3a20, 0x2a2218, 0xe6c060, 0xffffff],
      { dir: D(-0.2, 0.1, 1), size: 0.085, fog: 0.007, stars: 0, cloud: 0.75, moons: 0, wet: 0.16, dune: 1.9 }),
    pal([0x2a1c18, 0xb8451f, 0xffb055, 0xffd28a, 0xffd2a0, 0x8f6a58, 0x3a2420, 0xffa860, 0x74402a, 0x40261e, 0x241814, 0xe08a50, 0xffd8c0],
      { dir: D(0.35, 0.08, 1), size: 0.12, fog: 0.007, stars: 0.2, cloud: 0.8, moons: 0, wet: 0.16, dune: 1.9 }),
  ],
};

export const paletteFor = (w: WorldId, loop: number): Palette => PALETTES[w][loop % 2 === 0 ? 0 : 1];
