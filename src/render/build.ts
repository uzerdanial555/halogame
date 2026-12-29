import * as THREE from 'three';

/**
 * Tiny modelling kit. Everything on screen is assembled from primitives here and baked into one
 * flat-shaded buffer: colour + glow per vertex, plus an optional hinge so the vertex shader can
 * animate legs, wings, drums, treads and blades with no CPU work (see `material.ts`).
 */
export const HINGE = {
  none: 0,
  /** wing panel nearest the body */ flap: 1,
  spinX: 2, spinZ: 3,
  /** crab leg: swings, lifts, and folds when the pose value rises */ stride: 4,
  cloth: 5,
  /** body bob; sinks when the pose value rises */ bob: 6,
  jaw: 7,
  /** wing panel beyond the elbow: bends at its own pivot, then follows the inner panel */ flapTip: 8,
  /** drum plate: spins, and slides outward with the pose value */ plate: 9,
  piston: 10,
  /** tread cleat: slides along z and wraps */ cleat: 11,
  /** slow lean from the ground up */ sway: 12,
} as const;
export type HingeKind = (typeof HINGE)[keyof typeof HINGE];

export type V3 = readonly [number, number, number];
export interface Put {
  p?: V3; r?: V3; s?: V3 | number;
  /** 0 = lit, 1 = fully self-lit */
  glow?: number;
  /** random brightness per face, 0..1 */
  jitter?: number;
}

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
const vp = new THREE.Vector3(), vs = new THREE.Vector3();
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
const n = new THREE.Vector3(), t = new THREE.Vector3();
const col = new THREE.Color();

export class Kit {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = [];
  private piv: number[] = []; private ani: number[] = [];
  private hinge: [number, number, number, number] = [0, 0, 0, 0];
  private an: [number, number] = [0, 0];
  private base = new THREE.Matrix4();
  private rnd: () => number;

  constructor(seed = 1) { this.rnd = rng(seed); }

  rand(lo = 0, hi = 1) { return lo + (hi - lo) * this.rnd(); }

  /** Following parts swing around `pivot` until `still()`. */
  hingeAt(kind: HingeKind, pivot: V3, phase = 0, amp = 0.4) {
    a.set(pivot[0], pivot[1], pivot[2]).applyMatrix4(this.base);
    this.hinge = [a.x, a.y, a.z, kind]; this.an = [phase, amp]; return this;
  }
  still() { this.hinge = [0, 0, 0, 0]; this.an = [0, 0]; return this; }

  group(o: Put, fn: () => void) {
    const keep = this.base.clone();
    this.base.multiply(matrixOf(o));
    fn();
    this.base.copy(keep);
    return this;
  }

  add(g: THREE.BufferGeometry, hex: number, o: Put = {}) {
    m.copy(this.base).multiply(matrixOf(o));
    const flip = m.determinant() < 0;
    const pa = g.getAttribute('position'), ix = g.getIndex();
    const count = ix ? ix.count : pa.count;
    const j = o.jitter ?? 0.12, glow = o.glow ?? 0;
    for (let i = 0; i < count; i += 3) {
      const i0 = ix ? ix.getX(i) : i;
      let i1 = ix ? ix.getX(i + 1) : i + 1, i2 = ix ? ix.getX(i + 2) : i + 2;
      if (flip) { const x = i1; i1 = i2; i2 = x; }
      a.fromBufferAttribute(pa, i0).applyMatrix4(m);
      b.fromBufferAttribute(pa, i1).applyMatrix4(m);
      c.fromBufferAttribute(pa, i2).applyMatrix4(m);
      n.subVectors(b, a).cross(t.subVectors(c, a));
      if (n.lengthSq() < 1e-12) continue;
      n.normalize();
      const k = 1 + (this.rnd() - 0.5) * 2 * j;
      col.setHex(hex, THREE.LinearSRGBColorSpace);
      for (const v of [a, b, c]) {
        this.pos.push(v.x, v.y, v.z); this.nor.push(n.x, n.y, n.z);
        this.col.push(col.r * k, col.g * k, col.b * k, glow);
        this.piv.push(...this.hinge); this.ani.push(...this.an);
      }
    }
    g.dispose();
    return this;
  }

  box(w: number, h: number, d: number, hex: number, o: Put = {}) { return this.add(new THREE.BoxGeometry(w, h, d), hex, o); }
  cyl(rTop: number, rBot: number, h: number, seg: number, hex: number, o: Put = {}) { return this.add(new THREE.CylinderGeometry(rTop, rBot, h, seg), hex, o); }
  ball(r: number, w: number, h: number, hex: number, o: Put = {}) { return this.add(new THREE.SphereGeometry(r, w, h), hex, o); }
  gem(r: number, hex: number, o: Put = {}) { return this.add(new THREE.OctahedronGeometry(r), hex, o); }
  rock(r: number, hex: number, o: Put = {}) {
    const g = new THREE.IcosahedronGeometry(r, 1), p = g.getAttribute('position');
    const w = this.rand(0, 9);
    // displacement depends on position only, so shared corners stay joined
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 1 + 0.26 * Math.sin(x * 3.1 / r + w) * Math.cos(y * 2.3 / r + z * 2.7 / r + w);
      p.setXYZ(i, x * k, y * k, z * k);
    }
    return this.add(g, hex, o);
  }
  ring(r: number, tube: number, rs: number, ts: number, hex: number, o: Put & { arc?: number } = {}) {
    return this.add(new THREE.TorusGeometry(r, tube, rs, ts, o.arc ?? Math.PI * 2), hex, o);
  }
  lathe(pts: readonly (readonly [number, number])[], seg: number, hex: number, o: Put = {}) {
    return this.add(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), hex, o);
  }
  /** Bar between two points with end radii: struts, bones, legs. */
  bar(p: V3, to: V3, r0: number, r1: number, hex: number, seg = 5, o: Put = {}) {
    const from = new THREE.Vector3(...p), dir = new THREE.Vector3(...to).sub(from), len = dir.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, seg);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    g.applyMatrix4(new THREE.Matrix4().compose(from.addScaledVector(dir, 0.5), turn, new THREE.Vector3(1, 1, 1)));
    return this.add(g, hex, o);
  }
  /** Skin through box cross-sections along z (ascending): [z, halfWidthBottom, halfWidthTop, yBottom, yTop]. */
  loft(secs: readonly (readonly [number, number, number, number, number])[], hex: number, o: Put = {}) {
    const v: number[] = [];
    const corner = (s: readonly [number, number, number, number, number], i: number): V3 =>
      i === 0 ? [-s[1], s[3], s[0]] : i === 1 ? [s[1], s[3], s[0]] : i === 2 ? [s[2], s[4], s[0]] : [-s[2], s[4], s[0]];
    const quad = (p0: V3, p1: V3, p2: V3, p3: V3) => { v.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3); };
    for (let i = 0; i + 1 < secs.length; i++) {
      const s = secs[i]!, u = secs[i + 1]!;
      for (let k = 0; k < 4; k++) quad(corner(s, k), corner(s, (k + 1) % 4), corner(u, (k + 1) % 4), corner(u, k));
    }
    const f = secs[0]!, l = secs[secs.length - 1]!;
    quad(corner(f, 3), corner(f, 2), corner(f, 1), corner(f, 0));
    quad(corner(l, 0), corner(l, 1), corner(l, 2), corner(l, 3));
    return this.add(raw(v), hex, o);
  }
  /** Double-sided polygon fan (sails, paper, cloth). */
  sheet(pts: readonly V3[], hex: number, o: Put = {}) {
    const v: number[] = [];
    for (let i = 1; i + 1 < pts.length; i++) {
      v.push(...pts[0]!, ...pts[i]!, ...pts[i + 1]!);
      v.push(...pts[0]!, ...pts[i + 1]!, ...pts[i]!);
    }
    return this.add(raw(v), hex, o);
  }

  get tris() { return this.pos.length / 9; }

  bake(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 4));
    g.setAttribute('aPivot', new THREE.Float32BufferAttribute(this.piv, 4));
    g.setAttribute('aAnim', new THREE.Float32BufferAttribute(this.ani, 2));
    return g;
  }
}

function raw(v: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  return g;
}

function matrixOf(o: Put) {
  const s = o.s ?? 1, p = o.p ?? [0, 0, 0], r = o.r ?? [0, 0, 0];
  return new THREE.Matrix4().compose(
    vp.set(p[0], p[1], p[2]),
    q.setFromEuler(e.set(r[0], r[1], r[2], 'YXZ')),
    typeof s === 'number' ? vs.set(s, s, s) : vs.set(s[0], s[1], s[2]),
  );
}

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stateless hash 0..1, for scenery placement. */
export function hash(i: number, salt: number) {
  let x = Math.imul((i | 0) ^ Math.imul(salt, 0x9e3779b1), 0x85ebca6b);
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
