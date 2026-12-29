import * as THREE from 'three';
import type { WorldId } from '../contract';

export const MAGENTA = 0xff1f9c;
export const TEAL = 0x2fd6bd;
export const GOLD = 0xffc23a;
export const BONE = 0xd9cfb8;
export const RUST = 0x9c4a2c;

export interface Palette {
  top: THREE.Color; mid: THREE.Color; hor: THREE.Color;
  sun: THREE.Color; sunDir: THREE.Vector3; sunSize: number;
  key: THREE.Color; ambHi: THREE.Color; ambLo: THREE.Color; rim: THREE.Color;
  fog: number; stars: number; cloud: number; moons: number;
  gA: THREE.Color; gB: THREE.Color; gLine: THREE.Color; dust: THREE.Color;
  /** ground mirror strength, dune height */
  wet: number; dune: number;
  /** 0 day, 1 night */ dim: number;
  tint: THREE.Color;
}

/** Colours are authored and blended in display space; nothing is converted. */
export const rgb = (h: number) => new THREE.Color().setHex(h, THREE.LinearSRGBColorSpace);
const D = (x: number, y: number, z: number) => new THREE.Vector3(x, y, -z).normalize();

type Raw = readonly [top: number, mid: number, hor: number, sun: number, key: number, hi: number, lo: number, rim: number,
  gA: number, gB: number, line: number, dust: number, tint: number];
interface Rest { dir: THREE.Vector3; size: number; fog: number; stars: number; cloud: number; moons: number; wet: number; dune: number; dim: number }
function pal(c: Raw, o: Rest): Palette {
  return {
    top: rgb(c[0]), mid: rgb(c[1]), hor: rgb(c[2]), sun: rgb(c[3]), key: rgb(c[4]), ambHi: rgb(c[5]), ambLo: rgb(c[6]), rim: rgb(c[7]),
    gA: rgb(c[8]), gB: rgb(c[9]), gLine: rgb(c[10]), dust: rgb(c[11]), tint: rgb(c[12]),
    sunDir: o.dir, sunSize: o.size, fog: o.fog, stars: o.stars, cloud: o.cloud, moons: o.moons, wet: o.wet, dune: o.dune, dim: o.dim,
  };
}

/** Two lights per world: first visit, and how it looks when the route loops. */
export const PALETTES: Record<WorldId, readonly [Palette, Palette]> = {
  salt: [ // Dry Harbour: hazy dawn
    pal([0x5d84a3, 0xdcb795, 0xf6e6ca, 0xfff0cf, 0xffe8cb, 0x9db0c2, 0x7d6c66, 0xfff0d8, 0xcdbfa4, 0xa3937b, 0x6c6052, 0xe2d6bf, 0xffffff],
      { dir: D(-0.42, 0.13, 1), size: 0.05, fog: 0.0066, stars: 0, cloud: 0.6, moons: 0, wet: 0.16, dune: 0.5, dim: 0 }),
    pal([0x3a5a72, 0x8fa3a6, 0xe3dcc6, 0xfff2cf, 0xe3e6e6, 0x86a0b4, 0x57565a, 0xe6f0f4, 0xb5aea0, 0x888276, 0x55524c, 0xd2d0c6, 0xe2e8ec],
      { dir: D(-0.36, 0.17, 1), size: 0.04, fog: 0.007, stars: 0, cloud: 0.8, moons: 0, wet: 0.2, dune: 0.5, dim: 0.1 }),
  ],
  fungal: [ // Canyon Outpost: amber dusk
    pal([0x34566a, 0xc98350, 0xf8cf8e, 0xffc468, 0xffddab, 0x9a8272, 0x54382f, 0xffcf8c, 0xb0714a, 0x7c4a34, 0x3d2a22, 0xc98a5e, 0xffffff],
      { dir: D(0.22, 0.12, 1), size: 0.075, fog: 0.0074, stars: 0.05, cloud: 0.5, moons: 0, wet: 0.05, dune: 1.6, dim: 0.15 }),
    pal([0x22364a, 0x8a5a58, 0xe8b08a, 0xffa86a, 0xf0c8a8, 0x80788a, 0x402c30, 0xffc09a, 0x94593f, 0x63392c, 0x2f201c, 0xb07a5c, 0xe8d8d8],
      { dir: D(-0.3, 0.1, 1), size: 0.07, fog: 0.0076, stars: 0.35, cloud: 0.5, moons: 0, wet: 0.05, dune: 1.6, dim: 0.35 }),
  ],
  sky: [ // above the weather
    pal([0x24609c, 0x86b8da, 0xf2ede0, 0xfff6dc, 0xfff3de, 0xa8c4da, 0x6e8294, 0xffffff, 0xffffff, 0xb4c8da, 0x7f9cb8, 0xffffff, 0xffffff],
      { dir: D(0.35, 0.3, 1), size: 0.035, fog: 0.0046, stars: 0, cloud: 0.35, moons: 0, wet: 0, dune: 0, dim: 0 }),
    pal([0x232f5a, 0xb0708c, 0xffc79a, 0xffd9a0, 0xffd8b8, 0x9a90b8, 0x584a68, 0xffd8b8, 0xf6d2bc, 0x8d7494, 0x6b5a80, 0xffe2cc, 0xf4e4e4],
      { dir: D(-0.3, 0.12, 1), size: 0.06, fog: 0.0048, stars: 0.3, cloud: 0.4, moons: 0, wet: 0, dune: 0, dim: 0.3 }),
  ],
  glass: [ // Blackout Base: rain at night
    pal([0x070c17, 0x162a3e, 0x46687a, 0xa8c4d0, 0xb4c8dc, 0x54708a, 0x1a2430, 0xb8dcf0, 0x39424a, 0x232a31, 0xd0d8d4, 0x9fb4c2, 0xffffff],
      { dir: D(0.1, 0.3, 1), size: 0, fog: 0.0072, stars: 0, cloud: 0.95, moons: 0, wet: 0.85, dune: 0.4, dim: 1 }),
    pal([0x0c0f14, 0x2b3436, 0x6f7f74, 0xc8d8c8, 0xc8d6cc, 0x647a76, 0x20282a, 0xd0e8dc, 0x3f4744, 0x272d2c, 0xd4dace, 0xa8b8b0, 0xf0fff4],
      { dir: D(-0.2, 0.25, 1), size: 0, fog: 0.0074, stars: 0, cloud: 0.95, moons: 0, wet: 0.85, dune: 0.4, dim: 0.9 }),
  ],
  mills: [ // Scrap Front: smoky gold sunset
    pal([0x54564a, 0xbd8d44, 0xf6d88e, 0xffe6a0, 0xffe2ac, 0x958c6c, 0x40362a, 0xffe09a, 0x84694a, 0x56432f, 0x2c241c, 0xb79a6c, 0xffffff],
      { dir: D(-0.2, 0.1, 1), size: 0.075, fog: 0.0076, stars: 0, cloud: 0.95, moons: 0, wet: 0.08, dune: 1.7, dim: 0.1 }),
    pal([0x35302e, 0x9c5434, 0xf0a868, 0xffc890, 0xf6cca4, 0x84705f, 0x382a26, 0xffb880, 0x6f4e3a, 0x453026, 0x231a16, 0xa8805e, 0xf0dcd0],
      { dir: D(0.35, 0.08, 1), size: 0.1, fog: 0.0078, stars: 0.1, cloud: 0.95, moons: 0, wet: 0.08, dune: 1.7, dim: 0.35 }),
  ],
};
/** Route order; also the ground shader's index for each world. */
export const ORDER: readonly WorldId[] = ['salt', 'fungal', 'sky', 'glass', 'mills'];

export const paletteFor = (w: WorldId, loop: number): Palette => PALETTES[w][loop % 2 === 0 ? 0 : 1];
