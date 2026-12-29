import * as THREE from 'three';
import { ROAD_HALF, type GameView } from '../contract';
import { CHASMS, type Ground } from './backdrop';
import { Kit, STUFF, type V3 } from './build';
import { GLSL_COMMON, makeMaterial, Pool, U } from './material';
import { hash } from './build';
import { S, type Fx } from './fx';

const DEPTH = 2.3;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Broken road slab: tarmac over packed earth, bent bars sticking out of one side. Unit footprint. */
function slabModel() { const k = new Kit(601).of(STUFF.stone); k.loft([[-0.5, 0.42, 0.5, -0.13, 0], [0.1, 0.47, 0.52, -0.13, 0], [0.5, 0.36, 0.44, -0.13, 0]], 0x4c4a46, { hard: true, jitter: 0.1 }); k.loft([[-0.46, 0.3, 0.42, -0.42, -0.12], [0.44, 0.24, 0.36, -0.36, -0.12]], 0x7d5c42, { hard: true, jitter: 0.12 }); k.of(STUFF.gunmetal); for (let i = 0; i < 3; i++) k.tube([[-0.25 + i * 0.25, -0.08, 0.4], [-0.25 + i * 0.25, -0.05, 0.62], [-0.22 + i * 0.22, 0.08 - i * 0.06, 0.8]], () => 0.013, 0x7a4a34, 4); return k.bake(); }

/** Splits in the road. The road surface is really cut away (see Ground); this builds the pit beneath. */
export class Chasms {
  readonly group = new THREE.Group(); private pits: Pool; private slabs: Pool; private floor: THREE.ShaderMaterial; private lit = 0;
  constructor() {
    // open box, one unit across, along and down; `part` 0 lava, 1 near/far walls, 2 left wall, 3 right wall
    const pos: number[] = [], part: number[] = [], nor: number[] = [], quad = (a: V3, b: V3, c: V3, d: V3, n: V3, p: number, nu = 1, nv = 1) => { const at = (u: number, v: number): V3 => [0, 1, 2].map((i) => (a[i]! * (1 - u) + b[i]! * u) * (1 - v) + (d[i]! * (1 - u) + c[i]! * u) * v) as unknown as V3; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) { pos.push(...at((i + u) / nu, (j + v) / nv)); nor.push(...n); part.push(p); } };
    quad([-0.5, -1, 0], [0.5, -1, 0], [0.5, -1, -1], [-0.5, -1, -1], [0, 1, 0], 0); quad([-0.5, -1, -1], [0.5, -1, -1], [0.5, 0, -1], [-0.5, 0, -1], [0, 0, 1], 1, 8, 6); quad([0.5, -1, 0], [-0.5, -1, 0], [-0.5, 0, 0], [0.5, 0, 0], [0, 0, -1], 1, 8, 6);
    quad([-0.5, -1, 0], [-0.5, -1, -1], [-0.5, 0, -1], [-0.5, 0, 0], [1, 0, 0], 2, 6, 6); quad([0.5, -1, -1], [0.5, -1, 0], [0.5, 0, 0], [0.5, 0, -1], [-1, 0, 0], 3, 6, 6);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1));
    this.floor = new THREE.ShaderMaterial({ uniforms: { ...U }, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `${GLSL_COMMON} attribute float part; attribute vec4 iFx; varying vec3 vP; varying vec3 vN; varying vec3 vW; varying float vK; varying vec4 vF;
        void main(){ vK = part; vF = iFx; vec3 w = (instanceMatrix * vec4(position, 1.0)).xyz; vP = vec3(w.x, w.y, uRoad - w.z); vN = normal;
          if (part > 0.5) { float down = clamp(-position.y, 0.0, 1.0); float n = texture2D(uNoise, vec2(vP.x + vP.z * 0.7, vP.y) * 0.055).b - 0.5, m = texture2D(uNoise, vec2(vP.x - vP.z * 0.6, vP.y * 1.4) * 0.16).b - 0.5; float side = part < 1.5 ? 0.5 - abs(position.x) : 0.5 - abs(position.z + 0.5); // corners stay shut
            w -= normal * (n * 1.6 + m * 0.8 + 0.12) * smoothstep(0.0, 0.12, down) * smoothstep(0.0, 0.2, side) * (1.0 - smoothstep(0.8, 1.0, down)); }
          w = bend(w); vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: /* glsl */ `${GLSL_COMMON} varying vec3 vP; varying vec3 vN; varying vec3 vW; varying float vK; varying vec4 vF;
        void main(){
          if (vF.x < 0.1 || (vK > 1.5 && vK < 2.5 && vF.y < 0.5) || (vK > 2.5 && vF.z < 0.5)) discard;
          vec3 c; float t = uTime;
          if (vK < 0.5) { // slow lava: bright veins between plates of dark crust
            vec2 q = vP.xz * 0.075; vec2 f = vec2(texture2D(uNoise, q * 0.6 + t * 0.006).b, texture2D(uNoise, q * 0.6 - t * 0.005 + 0.4).b) - 0.5; vec4 n = texture2D(uNoise, q + f * 0.35 + vec2(t * 0.004, t * 0.007)); float vein = 1.0 - smoothstep(0.05, 0.75, n.r), pool = smoothstep(0.42, 0.62, texture2D(uNoise, q * 0.4 + f * 0.3 + t * 0.003).b);
            float heat = clamp(max(vein, pool) + 0.12 * sin(t * 2.0 + n.g * 20.0), 0.0, 1.0); c = mix(vec3(0.26, 0.06, 0.03), vec3(1.15, 0.4, 0.05), smoothstep(0.05, 0.5, heat)); c = mix(c, vec3(1.35, 0.98, 0.42), smoothstep(0.5, 0.95, heat));
          } else {
            float y = -vP.y; vec2 u = vec2(vP.x + vP.z, vP.y); float n = texture2D(uNoise, u * 0.11).b, m = texture2D(uNoise, u * 0.33).b, s = y + (n - 0.5) * 0.9;
            c = s < 0.28 ? vec3(0.27, 0.265, 0.25) : s < 0.75 ? vec3(0.52, 0.45, 0.36) : s < 2.2 ? vec3(0.42, 0.28, 0.2) : mix(vec3(0.27, 0.19, 0.16), vec3(0.17, 0.12, 0.11), smoothstep(2.0, 6.0, s)); c *= 0.7 + 0.7 * m; if (s > 0.75) c *= 0.86 + 0.28 * step(0.5, fract(s * 1.3 + n));
            float nl = 0.5 + 0.5 * dot(vN, uKeyDir); c *= mix(uAmbLo, uAmbHi, 0.4) * 0.7 * exp(-y * 0.28) + uKey * nl * 0.5 * exp(-y * 0.5) + vec3(1.0, 0.36, 0.08) * (0.1 + 1.5 * smoothstep(0.2, float(${DEPTH}), y)) * (0.9 + 0.1 * sin(t * 5.0 + vP.x));
          }
          vec3 d = vW - cameraPosition; float l = length(d); gl_FragColor = vec4(mix(c, skyBase(d / l), fogAmt(l) * (vK < 0.5 ? 0.35 : 0.9)), 1.0);
        }` });
    this.pits = new Pool(g, this.floor, CHASMS); this.slabs = new Pool(slabModel(), makeMaterial({ rim: 0.2 }), 90); this.group.add(this.pits.mesh, this.slabs.mesh);
  }

  update(v: GameView, slip: number, dt: number, fx: Fx, ground: Ground, calm: boolean) {
    this.pits.begin(); this.slabs.begin(); ground.clear(); let n = 0, glow = 0; const t = U.uTime.value;
    for (const o of v.obstacles) {
      if (o.kind !== 'chasm' || n >= CHASMS) continue; const z = o.z - slip, len = o.length; if (z + len < -14) continue;
      const e0 = o.x - o.width / 2, e1 = o.x + o.width / 2; let left = 1, right = 1; for (const q of v.obstacles) if (q !== o && q.kind === 'chasm' && q.group === o.group) { if (Math.abs(q.x + q.width / 2 - e0) < 0.3) left = 0; if (Math.abs(q.x - q.width / 2 - e1) < 0.3) right = 0; }
      // the drawn edge is the real edge; pieces of one break overlap, and at the road's edge the split runs on into the verge
      const x0 = e0 - (!left ? 0.8 : e0 < 0.1 - ROAD_HALF ? 0.9 : 0), x1 = e1 + (!right ? 0.8 : e1 > ROAD_HALF - 0.1 ? 0.9 : 0), w = x1 - x0, cx = (x0 + x1) / 2;
      ground.split(n++, x0, x1, z, len, o.open); this.pits.put(cx, 0, -z, 0, 0, 0, w + 0.5, DEPTH, len + 0.4, o.open, left, right);
      // slabs: heave, tip toward the middle, drop. Later the lips keep crumbling once it is behind
      const cols = Math.max(2, Math.round(w / 2.2)), rows = Math.max(2, Math.round(len / 2.4)); if (o.open < 1) for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const h = hash(o.id * 7 + i * 13 + j, 3), k = smooth(0.08 + h * 0.4, 0.55 + h * 0.45, o.open), up = Math.sin(Math.min(1, o.open * 5) * Math.PI) * 0.1; if (k < 1) this.slabs.put(x0 + (i + 0.5) / cols * w, up + 0.02 - k * k * 3.4, -(z + (j + 0.5) / rows * len), (h - 0.5) * 0.5, (j / (rows - 1) - 0.5) * -2.2 * k, (h - 0.5) * 2 * k, w / cols * 1.04, 1, len / rows * 1.04); }
      if (o.open > 0.25) { const s = smooth(0.25, 0.6, o.open); const m = Math.max(3, Math.round(w / 1.6)); for (let e = 0; e < 2; e++) for (let i = 0; i < m; i++) { const h = hash(o.id * 5 + e * 7 + i, 9); this.slabs.put(x0 + (i + 0.2 + h * 0.6) / m * w, 0.03 - s * 0.16, -(e ? z + len + 0.42 + h * 0.25 : z - 0.42 - h * 0.25), e ? Math.PI + (h - 0.5) * 0.4 : (h - 0.5) * 0.4, -s * (0.16 + h * 0.3), (h - 0.5) * 0.2, w / m * 0.8, 1, 0.9); } }
      const near = 1 - smooth(20, 95, Math.abs(z)); glow = Math.max(glow, o.open * near);
      if (o.open < 0.6 && Math.random() < dt * 30 * fx.density) { fx.dust(1, x0 + Math.random() * w, 0.15, -(z + Math.random() * len), 0xb8a68c, 1.3, 2.2, 0.55); if (Math.random() < 0.5) fx.sparks(1, x0 + Math.random() * w, 0.1, -(z + Math.random() * len), 0xff8a3a, 5, 1); }
      if (o.open > 0.3) {
        const parts = Math.max(1, Math.round(w / 4)); for (let i = 0; i < parts; i++) fx.now(S.glow, x0 + (i + 0.5) / parts * w, 0.1, -(z + len / 2), 2.4 + len * 0.16, 0xff5a1c, 0.32 * o.open, 1, 0, 1.4);
        if (Math.random() < dt * 26 * near * fx.density) fx.emit(S.glow, x0 + Math.random() * w, -1, -(z + Math.random() * len), Math.random() - 0.5, 2.5 + Math.random() * 3.5, 0, 1.1, 0.09, 0.03, Math.random() < 0.4 ? 0xffd27a : 0xff7a2a, 1, 1, 1, -0.6);
        if (Math.random() < dt * 5 * near * fx.density) fx.emit(S.puff, x0 + Math.random() * w, -0.4, -(z + Math.random() * len), 0, 2.2, 0, 1.2, 0.5, 2.0, 0x4a3a34, 0.26, 0, 1);
        // jump here: three chevrons marching to the lip
        if (z > 3) for (let j = 0; j < parts; j++) for (let i = 0; i < 3; i++) { const on = (Math.floor(t * 7) + i) % 3 === 0; fx.now(S.flatChevron, e0 + (j + 0.5) / parts * o.width, 0.1, -(z - 2 - i * 1.7), 1.05, 0xffe2a0, on ? 0.95 : 0.45, 1, Math.PI); }
      }
    }
    this.pits.end(); this.slabs.end(); this.lit = glow;
    if (glow > 0.4 && !calm && U.uLamp.value.w < 0.4) { let c = 0, bz = 99; for (const o of v.obstacles) if (o.kind === 'chasm' && Math.abs(o.z + o.length / 2) < Math.abs(bz)) { bz = o.z + o.length / 2; c = o.x; } if (Math.abs(bz) < 14) U.uLamp.value.set(c, -0.4, -bz, 0.55); }
    return this.lit;
  }
}
