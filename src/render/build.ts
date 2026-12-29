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
  /** random brightness per part (per face when `hard`), 0..1 */
  jitter?: number;
  /** keep crisp facets and the exact segment count: crystal, basalt, cut stone */
  hard?: boolean;
  /** box edge rounding in metres; 0 for a plain box */
  bevel?: number;
}

/** Faces meeting at less than this angle share a smooth normal. */
const CREASE = Math.cos(52 * Math.PI / 180);
/** Modelling calls name a rough segment count; round things get enough to read as round. */
const fine = (n: number, o: Put) => o.hard || n < 5 ? n : Math.round(n * 1.7);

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
  private base = new THREE.Matrix4(); private part: number[] = []; private parts = 0;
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
    const j = o.jitter ?? (o.hard ? 0.12 : 0.05), glow = o.glow ?? 0, one = 1 + (this.rnd() - 0.5) * 2 * j, id = o.hard ? -1 : ++this.parts;
    for (let i = 0; i < count; i += 3) {
      const i0 = ix ? ix.getX(i) : i;
      let i1 = ix ? ix.getX(i + 1) : i + 1, i2 = ix ? ix.getX(i + 2) : i + 2;
      if (flip) { const x = i1; i1 = i2; i2 = x; }
      a.fromBufferAttribute(pa, i0).applyMatrix4(m);
      b.fromBufferAttribute(pa, i1).applyMatrix4(m);
      c.fromBufferAttribute(pa, i2).applyMatrix4(m);
      n.subVectors(b, a).cross(t.subVectors(c, a));
      if (n.lengthSq() < 1e-14) continue;
      const k = o.hard ? 1 + (this.rnd() - 0.5) * 2 * j : one; // n keeps its length: big faces weigh more when smoothing
      this.part.push(id);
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

  box(w: number, h: number, d: number, hex: number, o: Put = {}) { const s = Math.min(w, h, d), b = o.bevel ?? (s >= 0.09 && !o.hard ? Math.min(0.09, s * 0.2) : 0); return this.add(b ? chamfer(w / 2, h / 2, d / 2, b) : new THREE.BoxGeometry(w, h, d), hex, o); }
  cyl(rTop: number, rBot: number, h: number, seg: number, hex: number, o: Put = {}) { return this.add(new THREE.CylinderGeometry(rTop, rBot, h, fine(seg, o)), hex, o); }
  ball(r: number, w: number, h: number, hex: number, o: Put = {}) { return this.add(new THREE.SphereGeometry(r, fine(w, o), fine(h, o)), hex, o); }
  gem(r: number, hex: number, o: Put = {}) { return this.add(new THREE.OctahedronGeometry(r), hex, o); }
  rock(r: number, hex: number, o: Put = {}) {
    const g = new THREE.IcosahedronGeometry(r, o.hard ? 1 : 3), p = g.getAttribute('position');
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
    return this.add(new THREE.TorusGeometry(r, tube, rs < 6 && !o.hard && tube > 0.05 ? 7 : rs, fine(ts, o), o.arc ?? Math.PI * 2), hex, o);
  }
  lathe(pts: readonly (readonly [number, number])[], seg: number, hex: number, o: Put = {}) {
    let v = pts.map(([x, y]) => new THREE.Vector2(x, y));
    if (!o.hard && v.length > 3) v = new THREE.SplineCurve(v).getPoints(v.length * 2).map((q) => new THREE.Vector2(Math.max(0, q.x), q.y));
    return this.add(new THREE.LatheGeometry(v, fine(seg, o)), hex, o);
  }
  /** Bar between two points with end radii: struts, bones, legs. */
  bar(p: V3, to: V3, r0: number, r1: number, hex: number, seg = 5, o: Put = {}) {
    const from = new THREE.Vector3(...p), dir = new THREE.Vector3(...to).sub(from), len = dir.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, fine(seg, o));
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    g.applyMatrix4(new THREE.Matrix4().compose(from.addScaledVector(dir, 0.5), turn, new THREE.Vector3(1, 1, 1)));
    return this.add(g, hex, o);
  }
  /** Skin through box cross-sections along z (ascending): [z, halfWidthBottom, halfWidthTop, yBottom, yTop]. Long edges are rounded off. */
  loft(secs: readonly (readonly [number, number, number, number, number])[], hex: number, o: Put = {}) {
    const v: number[] = [], P = o.hard ? 4 : 12;
    const ring = secs.map(([z, wb, wt, y0, y1]): V3[] => {
      const q: [number, number][] = [[-wb, y0], [wb, y0], [wt, y1], [-wt, y1]]; if (o.hard) return q.map(([x, y]): V3 => [x, y, z]);
      const c = Math.min(o.bevel ?? 0.16, Math.min(wb, wt) * 0.45, (y1 - y0) * 0.35), out: V3[] = [];
      q.forEach(([x, y], i) => {
        const a = q[(i + 3) % 4]!, b = q[(i + 1) % 4]!, la = Math.hypot(a[0] - x, a[1] - y) || 1, lb = Math.hypot(b[0] - x, b[1] - y) || 1;
        const ax = x + (a[0] - x) / la * c, ay = y + (a[1] - y) / la * c, bx = x + (b[0] - x) / lb * c, by = y + (b[1] - y) / lb * c;
        out.push([ax, ay, z], [(ax + bx) / 4 + x / 2, (ay + by) / 4 + y / 2, z], [bx, by, z]);
      });
      return out;
    });
    const quad = (p0: V3, p1: V3, p2: V3, p3: V3) => { v.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3); };
    for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k < P; k++) quad(ring[i]![k]!, ring[i]![(k + 1) % P]!, ring[i + 1]![(k + 1) % P]!, ring[i + 1]![k]!);
    const f = ring[0]!, l = ring[ring.length - 1]!;
    for (let k = 1; k + 1 < P; k++) { v.push(...f[0]!, ...f[k + 1]!, ...f[k]!); v.push(...l[0]!, ...l[k]!, ...l[k + 1]!); }
    return this.add(raw(v), hex, o);
  }
  /** One continuous round tube along a path, for anything bent: ribs, stems, pipes. */
  tube(path: readonly V3[], radius: (t: number) => number, hex: number, seg = 10, o: Put = {}) {
    const c = new THREE.CatmullRomCurve3(path.map((q) => new THREE.Vector3(...q))), n = path.length * 2, v: number[] = [], up = new THREE.Vector3(0, 0, 1), rows: V3[][] = [];
    for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPointAt(t), d = c.getTangentAt(t), x = new THREE.Vector3().crossVectors(d, up).normalize(), y = new THREE.Vector3().crossVectors(x, d), r = radius(t); rows.push(Array.from({ length: seg }, (_, k): V3 => { const a = k / seg * Math.PI * 2, ca = Math.cos(a) * r, sa = Math.sin(a) * r; return [p.x + x.x * ca + y.x * sa, p.y + x.y * ca + y.y * sa, p.z + x.z * ca + y.z * sa]; })); }
    for (let i = 0; i < n; i++) for (let k = 0; k < seg; k++) { const a = rows[i]![k]!, b = rows[i]![(k + 1) % seg]!, d = rows[i + 1]![(k + 1) % seg]!, e = rows[i + 1]![k]!; v.push(...a, ...d, ...b, ...a, ...e, ...d); }
    for (let k = 1; k + 1 < seg; k++) v.push(...rows[n]![0]!, ...rows[n]![k + 1]!, ...rows[n]![k]!);
    return this.add(raw(v), hex, o);
  }
  /** Smooth skin over stacked ovals [x, y, z, radiusX, radiusZ], bottom to top: bodies, limbs, faces. */
  skin(rings: readonly (readonly [number, number, number, number, number])[], hex: number, o: Put = {}, seg = 14) {
    const v: number[] = [], at = (r: readonly [number, number, number, number, number], k: number): V3 => { const a = k / seg * Math.PI * 2; return [r[0] + Math.sin(a) * r[3], r[1], r[2] + Math.cos(a) * r[4]]; };
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < seg; k++) { const a = at(rings[i]!, k), b = at(rings[i]!, k + 1), c = at(rings[i + 1]!, k + 1), d = at(rings[i + 1]!, k); v.push(...a, ...b, ...c, ...a, ...c, ...d); }
    const f = rings[0]!, l = rings[rings.length - 1]!;
    for (let k = 0; k < seg; k++) { v.push(f[0], f[1], f[2], ...at(f, k + 1), ...at(f, k)); v.push(l[0], l[1], l[2], ...at(l, k), ...at(l, k + 1)); }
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

  /** Smooth across shallow angles, keep real edges, then share identical corners. */
  bake(): THREE.BufferGeometry {
    const P = this.pos, N = this.nor, nv = P.length / 3, near = new Map<number, number[]>();
    const key = (i: number, seed: number) => { let h1 = seed | 0, h2 = 0x9e3779b9; for (let c = 0; c < 3; c++) { const q = Math.round(P[i * 3 + c]! * 4096) | 0; h1 = Math.imul(h1 ^ q, 0x85ebca6b); h1 ^= h1 >>> 13; h2 = Math.imul(h2 ^ q, 0xc2b2ae35); h2 ^= h2 >>> 15; } return (h1 >>> 0) * 1048576 + (h2 >>> 12); };
    const keys = new Float64Array(nv);
    for (let i = 0; i < nv; i++) { const id = this.part[Math.floor(i / 3)]!; if (id < 0) continue; const k = keys[i] = key(i, id * 7919); const l = near.get(k); if (l) l.push(i); else near.set(k, [i]); }
    const out = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) {
      const o = i * 3, x = N[o]!, y = N[o + 1]!, z = N[o + 2]!, len = Math.hypot(x, y, z); let sx = x, sy = y, sz = z;
      const l = this.part[Math.floor(i / 3)]! < 0 ? undefined : near.get(keys[i]!);
      if (l) { sx = sy = sz = 0; for (const j of l) { const q = j * 3, a = N[q]!, b = N[q + 1]!, c = N[q + 2]!; if ((a * x + b * y + c * z) > CREASE * len * Math.hypot(a, b, c)) { sx += a; sy += b; sz += c; } } }
      const m = Math.hypot(sx, sy, sz) || 1; out[o] = sx / m; out[o + 1] = sy / m; out[o + 2] = sz / m;
    }
    const pick: number[] = [], index: number[] = [], seen = new Map<number, number>();
    for (let i = 0; i < nv; i++) {
      const o = i * 3, id = this.part[Math.floor(i / 3)]!;
      if (id < 0) { index.push(pick.length); pick.push(i); continue; }
      const k = key(i, Math.imul(id, 7919) ^ Math.imul(Math.round(out[o]! * 200) + 211, 73856093) ^ Math.imul(Math.round(out[o + 1]! * 200) + 211, 19349663) ^ Math.imul(Math.round(out[o + 2]! * 200) + 211, 83492791));
      let at = seen.get(k); if (at === undefined) { at = pick.length; pick.push(i); seen.set(k, at); } index.push(at);
    }
    const take = (src: ArrayLike<number>, w: number) => { const a = new Float32Array(pick.length * w); pick.forEach((i, n) => { for (let c = 0; c < w; c++) a[n * w + c] = src[i * w + c]!; }); return new THREE.BufferAttribute(a, w); };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', take(P, 3)); g.setAttribute('normal', take(out, 3)); g.setAttribute('aCol', take(this.col, 4)); g.setAttribute('aPivot', take(this.piv, 4)); g.setAttribute('aAnim', take(this.ani, 2));
    g.setIndex(index);
    return g;
  }
}

/** Box with a cut corner on every edge; smoothing turns the cut into a round. */
function chamfer(w: number, h: number, d: number, b: number) {
  const v: number[] = [], S = [-1, 1] as const;
  const tri = (p: V3, q: V3, r: V3) => {
    const x = (q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1]), y = (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]), z = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    if (x * (p[0] + q[0] + r[0]) + y * (p[1] + q[1] + r[1]) + z * (p[2] + q[2] + r[2]) > 0) v.push(...p, ...q, ...r); else v.push(...p, ...r, ...q);
  };
  const quad = (p: V3, q: V3, r: V3, s: V3) => { tri(p, q, r); tri(p, r, s); };
  const X = (x: number, y: number, z: number): V3 => [x * w, y * (h - b), z * (d - b)], Y = (x: number, y: number, z: number): V3 => [x * (w - b), y * h, z * (d - b)], Z = (x: number, y: number, z: number): V3 => [x * (w - b), y * (h - b), z * d];
  for (const s of S) {
    quad(X(s, -1, -1), X(s, 1, -1), X(s, 1, 1), X(s, -1, 1)); quad(Y(-1, s, -1), Y(1, s, -1), Y(1, s, 1), Y(-1, s, 1)); quad(Z(-1, -1, s), Z(1, -1, s), Z(1, 1, s), Z(-1, 1, s));
    for (const t of S) {
      quad(X(s, t, -1), X(s, t, 1), Y(s, t, 1), Y(s, t, -1)); quad(X(s, -1, t), X(s, 1, t), Z(s, 1, t), Z(s, -1, t)); quad(Y(-1, s, t), Y(1, s, t), Z(1, s, t), Z(-1, s, t));
      for (const u of S) tri(X(s, t, u), Y(s, t, u), Z(s, t, u));
    }
  }
  return raw(v);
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
