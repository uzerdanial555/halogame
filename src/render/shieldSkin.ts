import * as THREE from 'three';
import { GLSL_COMMON, U } from './material';
import { Kit } from './build';
import { CORNERS } from './airlift';
import { S, type Fx } from './fx';
import { TEAL } from './palettes';

/** Something the skin follows: a shape, and the object that carries it. */
export interface SkinPart { geo: THREE.BufferGeometry; from: THREE.Object3D; cell: number }
const FADE = 0.6, OFF = 0.7, FRONT = -2.9, BACK = 3.1, HOOKS = 1, WHEELS = 4, NONE = new THREE.Vector3(0, 0, 0);

/**
 * Charged salt crystallising over the metal. The truck's own surfaces, welded to a coarser grid and pushed out a few
 * centimetres, all in one draw call: each vertex carries the number of the part that moves it.
 */
export class ShieldSkin {
  readonly mesh: THREE.Mesh; private mats: THREE.Matrix4[]; private inv = new THREE.Matrix4(); private u;
  private on = 9; private off = 9; private was = false; private age = 9; private spark = 0; readonly tris: number;

  constructor(private root: THREE.Object3D, private parts: SkinPart[], wheel: THREE.BufferGeometry, private wheelMats: Float32Array) {
    const P: number[] = [], N: number[] = [], Q: number[] = [], A: number[] = [], ix: number[] = [];
    parts.forEach((p, i) => weld(p.geo, p.cell, i, P, N, Q, A, ix));
    const hooks = new Kit(3); for (const c of CORNERS) hooks.add(new THREE.TorusGeometry(0.11, 0.045, 5, 10), 0xffffff, { p: [c[0], c[1], c[2]] }); weld(hooks.bake(), 0.02, parts.length, P, N, Q, A, ix);
    for (let i = 0; i < WHEELS; i++) weld(wheel, 0.06, parts.length + HOOKS + i, P, N, Q, A, ix);
    const n = parts.length + HOOKS + WHEELS, g = new THREE.BufferGeometry(); this.mats = Array.from({ length: n }, () => new THREE.Matrix4()); this.tris = ix.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aPush', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(ix);
    this.u = { ...U, uP: { value: this.mats }, uFront: { value: 9 }, uGone: { value: 0 }, uThin: { value: 1 }, uHit: { value: new THREE.Vector4(0, 1, -2.4, 9) }, uRich: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, defines: { PARTS: n },
      vertexShader: /* glsl */ `${GLSL_COMMON}
      attribute vec3 aPush; attribute float aPart; uniform mat4 uP[PARTS]; uniform float uGone; varying vec3 vL, vO, vT, vN, vW;
      void main(){
        mat4 m = uP[int(aPart + 0.5)]; vO = position + aPart * 0.37; vT = normal;
        vec4 l = m * vec4(position, 1.0); vec3 push = normalize(mat3(m) * aPush + vec3(0.0, 1e-5, 0.0));
        l.xyz += push * (0.032 + uGone * uGone * 0.22) + vec3(0.0, 0.1, 0.5) * uGone * uGone; vL = l.xyz;
        vec4 w = modelMatrix * l; vN = mat3(modelMatrix) * mat3(m) * normal; vW = bend(w.xyz); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fragmentShader: /* glsl */ `${GLSL_COMMON}
      uniform float uFront, uGone, uThin, uRich; uniform vec4 uHit; varying vec3 vL, vO, vT, vN, vW;
      vec4 tri(vec3 p, vec3 w){ return texture2D(uNoise, p.zy) * w.x + texture2D(uNoise, p.xz) * w.y + texture2D(uNoise, p.xy) * w.z; }
      void main(){
        if (vL.z > uFront) discard;
        vec3 tw = vT * vT; tw *= tw; tw /= tw.x + tw.y + tw.z + 1e-4;
        vec4 a = tri(vO * 0.42 + uTime * 0.012, tw); if (a.b + a.a * 0.12 < uGone * 1.15 - 0.1) discard;
        float nv = abs(dot(normalize(vN), normalize(cameraPosition - vW))), rim = pow(1.0 - nv, 2.4), vein = 0.0, fine = 0.0;
        if (uRich > 0.5) {
          // frost: crack lines bent out of shape by the soft cloud, showing only where the drift has reached
          vec3 q = vO * 0.5 + (a.b - 0.5) * 0.34; vec4 b = tri(q, tw), c = tri(q * 2.7 + 0.4, tw); float grow = smoothstep(0.36, 0.6, a.b + 0.09 * sin(uTime * 1.3 + vL.z * 2.2));
          vein = (1.0 - smoothstep(0.03, 0.2, b.r)) * (0.25 + 0.75 * grow); fine = (1.0 - smoothstep(0.02, 0.17, c.r)) * grow;
        } else vein = (1.0 - smoothstep(0.03, 0.16, a.r)) * 0.8;
        float d = distance(vL, uHit.xyz), q1 = (d - uHit.w * 8.5) * 2.6, rip = (exp(-q1 * q1) * (1.0 + vein * 1.5) + exp(-d * 2.2) * exp(-uHit.w * 6.0)) * exp(-uHit.w * 3.1);
        float edge = exp(-max(uFront - vL.z, 0.0) * 5.0);
        float k = (0.035 + rim * 0.8 + vein * 0.34 + fine * 0.15) * uThin + rip * 1.05 + edge * 0.9 + uGone * 0.25;
        vec3 col = mix(vec3(0.1, 0.74, 0.66), vec3(0.86, 1.0, 0.95), clamp(rip + edge * 0.7 + vein * rim + fine * 0.3, 0.0, 1.0));
        gl_FragColor = vec4(col * k * (1.0 - uGone * 0.6), 1.0);
      }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; root.add(this.mesh);
  }

  reset() { this.on = this.off = this.age = 9; this.was = false; this.mesh.visible = false; }

  /** A blow, in truck space. Lasers leave a splash running along the panels as well. */
  hit(x: number, y: number, z: number, fx: Fx, laser: boolean) {
    this.u.uHit.value.set(x, y, z, 0); this.age = 0; const r = this.root.position, n = Math.ceil(16 * fx.density) + 4;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = 3 + Math.random() * 6; fx.emit(S.shard, r.x + x, r.y + y, r.z + z, Math.cos(a) * s, Math.sin(a) * s * 0.7 + 2.5, -1 + Math.random() * 7, 0.35 + Math.random() * 0.35, 0.09 + Math.random() * 0.12, 0.04, i % 3 ? 0xb9fff2 : 0xffffff, 0.95, 0.6, 0.6, 13, 0.6, 1, 9); }
    if (laser) for (let i = 0; i < n; i++) { const s = Math.random() < 0.5 ? -1 : 1; fx.emit(S.streak, r.x + s * (0.3 + Math.random() * 0.7), r.y + 0.9 + Math.random() * 0.9, r.z - 2.2 + Math.random(), s * (1 + Math.random() * 3), 0.6 + Math.random() * 2, 9 + Math.random() * 9, 0.22 + Math.random() * 0.16, 0.08, 0.03, i % 2 ? 0xff9ad8 : 0xc8fff4, 1, 1, 0, 3, 0, 9); }
  }

  /** `left` is seconds of shield remaining; `hang` 0..1 is how far the truck is off the road. */
  update(left: number, dt: number, hang: number, fx: Fx, calm: boolean) {
    const live = left > 0, r = this.root.position;
    if (live && !this.was) { this.on = 0; this.off = 9; } if (!live && this.was) this.off = 0; this.was = live;
    this.on += dt; if (!live) this.off += dt; this.age += dt; this.u.uHit.value.w = this.age;
    this.mesh.visible = live || this.off < OFF; if (!this.mesh.visible) return;
    const t = U.uTime.value, u = this.u, sweep = Math.min(1, this.on / 0.25), end = live ? Math.min(1, left / FADE) : 0;
    u.uFront.value = sweep < 1 ? FRONT + (BACK - FRONT) * sweep : 99; u.uGone.value = live ? 0 : Math.min(1, 0.12 + this.off / OFF); u.uRich.value = fx.density < 0.55 ? 0 : 1;
    const flick = live && end < 1 ? calm ? 1 : 0.72 + 0.28 * Math.sin(t * 38) : 1, glow = (live ? 0.35 + 0.65 * end : 0.35 * (1 - this.off / OFF)) * flick; u.uThin.value = live ? (0.4 + 0.6 * end) * flick : 0.6;
    // where every part is this frame, relative to the truck
    this.inv.copy(this.root.matrixWorld).invert(); const n = this.parts.length;
    for (let i = 0; i < n; i++) { this.mats[i]!.multiplyMatrices(this.inv, this.parts[i]!.from.matrixWorld); if (!this.parts[i]!.from.visible) this.mats[i]!.scale(NONE); }
    this.mats[n]!.multiplyMatrices(this.inv, this.parts[0]!.from.matrixWorld); if (hang < 0.3) this.mats[n]!.scale(NONE); for (let i = 0; i < WHEELS; i++) this.mats[n + HOOKS + i]!.fromArray(this.wheelMats, i * 16);
    const y = Math.max(0, r.y); if (hang < 0.5) fx.now(S.flatGlow, r.x, 0.09, 0.2, 3.9, TEAL, 0.62 * glow * Math.max(0.25, 1 - y * 0.25), 0.75, 0, 0.72); else fx.now(S.glow, r.x, r.y + 0.2, 0.4, 1.9, TEAL, 0.3 * glow);
    if (sweep < 1) { const z = r.z + u.uFront.value; for (let i = 0; i < 3; i++) fx.emit(S.streak, r.x + (Math.random() - 0.5) * 2, r.y + 0.4 + Math.random() * 1.9, z, (Math.random() - 0.5) * 6, Math.random() * 4, 3, 0.16, 0.06, 0.02, 0xc8fff4, 1, 1, 0, 0, 0, 6); }
    this.spark += dt * (live ? 11 : 46 * (1 - this.off / OFF)) * fx.density;
    while (this.spark > 1) { // a corner of the hull, where charge gathers, or a flake lifting off in the wind
      this.spark--; const x = r.x + (Math.random() < 0.5 ? -0.95 : 0.95), h = r.y + 0.7 + Math.random() * 1.3, z = r.z - 2.2 + Math.random() * 4.4;
      if (live) fx.emit(S.star, x, h, z, 0, 0.4, 2, 0.12, 0.22, 0.05, 0xd6fff6, 0.9, 1, 0); else fx.emit(S.shard, x + (Math.random() - 0.5), h, z, (Math.random() - 0.5) * 2, 0.8 + Math.random() * 2, 8 + Math.random() * 8, 0.6, 0.12, 0.05, 0xbafbee, 0.8, 0.5, 0.2, 2, 0, 1, 7);
    }
  }
}

/** Snap a mesh to a grid and append it. Faces keep their own direction for shading but share one push, so corners stay closed. */
function weld(g: THREE.BufferGeometry, cell: number, part: number, P: number[], N: number[], Q: number[], A: number[], ix: number[]) {
  const p = g.getAttribute('position').array, n = g.getAttribute('normal').array, piv = g.getAttribute('aPivot')?.array, idx = g.getIndex()?.array, count = idx ? idx.length : p.length / 3, base = P.length / 3;
  const cells = new Map<string, number[]>(), verts = new Map<string, number>(), dir: number[] = [], of = new Int32Array(p.length / 3).fill(-1), cellOf: number[][] = [];
  for (let i = 0; i < p.length / 3; i++) {
    if (piv && piv[i * 4 + 3]! > 0.5) continue; // aerials and flapping cloth move by themselves
    const o = i * 3, c = `${Math.round(p[o]! / cell)},${Math.round(p[o + 1]! / cell)},${Math.round(p[o + 2]! / cell)}`, x = Math.abs(n[o]!), y = Math.abs(n[o + 1]!), z = Math.abs(n[o + 2]!), ax = x > y && x > z ? 0 : y > z ? 1 : 2, key = `${c},${ax}${n[o + ax]! > 0 ? '+' : '-'}`;
    let q = cells.get(c); if (!q) cells.set(c, q = [0, 0, 0, 0, 0, 0, 0]); for (let k = 0; k < 3; k++) { q[k]! += p[o + k]!; q[k + 3]! += n[o + k]!; } q[6]!++;
    let v = verts.get(key); if (v === undefined) { verts.set(key, v = cellOf.length); dir.push(0, 0, 0); cellOf.push(q); } for (let k = 0; k < 3; k++) dir[v * 3 + k]! += n[o + k]!; of[i] = v;
  }
  for (let v = 0; v < cellOf.length; v++) {
    const q = cellOf[v]!, l = Math.hypot(dir[v * 3]!, dir[v * 3 + 1]!, dir[v * 3 + 2]!) || 1, m = Math.hypot(q[3]!, q[4]!, q[5]!) || 1;
    for (let k = 0; k < 3; k++) { P.push(q[k]! / q[6]!); N.push(dir[v * 3 + k]! / l); Q.push(dir[v * 3 + k]! / l + q[k + 3]! / m * 0.6); } A.push(part);
  }
  for (let i = 0; i < count; i += 3) {
    const a = of[idx ? idx[i]! : i]!, b = of[idx ? idx[i + 1]! : i + 1]!, c = of[idx ? idx[i + 2]! : i + 2]!;
    if (a < 0 || b < 0 || c < 0 || cellOf[a] === cellOf[b] || cellOf[b] === cellOf[c] || cellOf[a] === cellOf[c]) continue; ix.push(a + base, b + base, c + base);
  }
}
