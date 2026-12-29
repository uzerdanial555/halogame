import * as THREE from 'three';
import { GLSL_COMMON, makeMaterial, Pool, U } from './material';
import { bitEmber, bitPanel, bitPlank, bitRotor, bitShard, bitSlab, bitTar } from './alienModels';
import { Kit } from './build';

/** Sprite outlines, all drawn in the shader. FLAT_* lie on the ground. */
export const S = { glow: 0, puff: 1, ring: 2, chevron: 3, star: 4, bracket: 5, streak: 6, shard: 7, flatRing: 8, flatGlow: 9, flatChevron: 10, /** billowing dust: soft, lit from above, fades into whatever it touches */ dust: 11, /** searchlight shaft, narrow end first */ beam: 12, /** where a rocket will land: red and white, flat on the road */ target: 13 } as const;
export type Shape = (typeof S)[keyof typeof S];
export const BIT = { plate: 0, leg: 1, wing: 2, gear: 3, plank: 4, ember: 5, tar: 6 } as const;
export type Bit = (typeof BIT)[keyof typeof BIT];

const MAX = 960, F = 22, BITS = 84, G = 17, TRACERS = 26;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Pooled particles, wreckage, tracers, ground decals and blob shadows. Positions are in three.js space. */
export class Fx {
  readonly group = new THREE.Group();
  /** 0..1, lowered on slow phones */
  density = 1;
  private p = new Float32Array(MAX * F); private head = 0; private n = 0;
  private aPos = new Float32Array(MAX * 4); private aCol = new Float32Array(MAX * 4); private aMisc = new Float32Array(MAX * 4);
  private attrs: THREE.InstancedBufferAttribute[] = [];
  private sprites: THREE.Mesh; private geo: THREE.InstancedBufferGeometry;
  private bits: Pool[]; private b = new Float32Array(BITS * G); private bHead = 0;
  private tr = new Float32Array(TRACERS * 10); private trHead = 0; private tracers: Pool;
  readonly shadows: Pool; readonly strikes: Pool;
  private live = 620;

  constructor() {
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    ([['iPos', this.aPos], ['iCol', this.aCol], ['iMisc', this.aMisc]] as const).forEach(([name, arr]) => {
      const a = new THREE.InstancedBufferAttribute(arr, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); this.attrs.push(a);
    });
    this.sprites = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...U }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `${GLSL_COMMON}
      attribute vec4 iPos, iCol, iMisc; varying vec2 vQ; varying vec4 vC; varying vec2 vM; varying float vG;
      void main(){
        vQ = position.xy; vC = iCol; vM = vec2(iMisc.x, iMisc.w);
        float s = sin(iMisc.y), c = cos(iMisc.y); vec2 o = position.xy * vec2(iMisc.z, 1.0) * iPos.w; o = vec2(c * o.x - s * o.y, s * o.x + c * o.y);
        vec3 w = iPos.xyz; vec4 mv;
        if ((iMisc.x > 7.5 && iMisc.x < 10.5) || iMisc.x > 12.5) mv = viewMatrix * vec4(bend(w + vec3(o.x, 0.0, o.y)), 1.0);
        else { mv = viewMatrix * vec4(bend(w), 1.0); mv.xy += o; mv.z += min(iPos.w * 0.5, 0.6); }
        vC.a *= (1.0 - 0.75 * fogAmt(-mv.z)) * smoothstep(0.6, 3.0, -mv.z); vG = w.y + o.y * 0.85;
        gl_Position = projectionMatrix * mv;
      }`,
      fragmentShader: /* glsl */ `${GLSL_COMMON}
      varying vec2 vQ; varying vec4 vC; varying vec2 vM; varying float vG;
      void main(){
        int k = int(vM.x + 0.5); float r = length(vQ), a = 0.0, w = max(fwidth(vQ.x), fwidth(vQ.y)) * 1.2 + 0.001; vec3 c = vC.rgb;
        if (k == 0 || k == 9) { a = max(0.0, 1.0 - r); a = a * a * (1.0 + 1.6 * a * a); c += vec3(0.5) * smoothstep(0.6, 1.0, 1.0 - r); }
        else if (k == 1) { float n = texture2D(uNoise, vQ * 0.21 + vC.rg * 3.0 + vC.a * 0.25).b; a = smoothstep(1.0, 0.25, r + (n - 0.5) * 1.1); c *= 0.8 + 0.4 * n + 0.15 * vQ.y; }
        else if (k == 2 || k == 8) { a = smoothstep(0.62, 0.9, r) * (1.0 - smoothstep(0.92, 1.0, r)); a *= 0.25 + 0.75 * smoothstep(0.36, 0.6, texture2D(uNoise, normalize(vQ + 1e-4) * 0.34 + vC.gb).b); a += 0.05 * smoothstep(0.4, 0.9, r) * step(r, 0.92); }
        else if (k == 11) { float n = texture2D(uNoise, vQ * 0.17 + vC.rg * 5.0 + vC.a * 0.15).b, m = texture2D(uNoise, vQ * 0.36 - vC.gb * 3.0).b; a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.9 + (m - 0.5) * 0.4); a *= a * smoothstep(-0.35, 0.55, vG); c *= mix(uAmbHi, uKey, 0.6) * (0.72 + 0.36 * n + 0.2 * vQ.y); }
        else if (k == 13) { float seg = step(0.5, fract(atan(vQ.y, vQ.x) * 1.9099)), rw = fwidth(r) + 0.001; c = mix(vec3(1.0, 0.97, 0.92), vC.rgb, seg); a = smoothstep(0.72 - rw, 0.72 + rw, r) * (1.0 - smoothstep(0.98 - rw, 1.0, r)) + 0.26 * step(r, 0.72) + (1.0 - smoothstep(0.05, 0.05 + rw, abs(min(abs(vQ.x), abs(vQ.y))))) * step(r, 0.34) * 0.8; c = r < 0.72 ? vC.rgb : c; }
        else if (k == 12) { float u = vQ.x * 0.5 + 0.5, h = mix(0.12, 1.0, u); a = (1.0 - smoothstep(0.2, 1.0, abs(vQ.y) / h)) * (1.0 - u) * smoothstep(0.0, 0.03, u); a *= 0.8 + 0.4 * texture2D(uNoise, vQ * vec2(0.3, 0.1) + uTime * 0.02).b; }
        else if (k == 3 || k == 10) { float y = vQ.y + abs(vQ.x) * 0.85; a = (smoothstep(-w, w, y - 0.05) * smoothstep(-w, w, 0.5 - y) + smoothstep(-w, w, y + 0.75) * smoothstep(-w, w, -0.32 - y)) * smoothstep(-w, w, 0.86 - abs(vQ.x)); }
        else if (k == 4) { vec2 q = abs(vQ); a = clamp(0.06 / (q.x * q.y * 9.0 + 0.03) - 0.25, 0.0, 1.0) * (1.0 - smoothstep(0.3, 1.0, r)); c += 0.4 * (1.0 - r); }
        else if (k == 5) { float d = abs(vQ.x) + abs(vQ.y); a = smoothstep(0.76 - w, 0.78 + w, d) * (1.0 - smoothstep(0.97 - w * 2.0, 0.99, d)) * step(0.26, min(abs(vQ.x), abs(vQ.y)) + step(0.62, abs(vQ.y))); }
        else if (k == 6) { a = (1.0 - smoothstep(0.1, 1.0, abs(vQ.y))) * smoothstep(-1.0, 0.7, vQ.x) * (1.0 - smoothstep(0.85, 1.0, vQ.x)); c += 0.35 * smoothstep(0.2, 0.9, vQ.x); }
        else { float y = vQ.y * 0.5 + 0.5; a = smoothstep(-w, w, y * 0.6 - abs(vQ.x)) * smoothstep(0.02, 0.05 + w, y) * (1.0 - smoothstep(0.97 - w, 1.0, y)); c *= 1.0 + 0.25 * smoothstep(-0.3, 0.3, vQ.x); }
        a *= vC.a; if (a < 0.004) discard;
        gl_FragColor = vec4(c * a, a * (1.0 - vM.y));
      }`,
    }));
    this.sprites.frustumCulled = false; this.sprites.renderOrder = 8;

    const mat = makeMaterial({ rim: 0.7 });
    this.bits = [bitSlab(), bitShard(), bitPanel(), bitRotor(), bitPlank(), bitEmber(), bitTar()].map((x) => new Pool(x, mat, 36));
    this.tracers = new Pool(new Kit(9).box(0.09, 0.09, 1, 0xfff0b8, { p: [0, 0, 0.5], glow: 1, jitter: 0 }).box(0.2, 0.05, 0.8, 0xffb03a, { p: [0, 0, 0.42], glow: 1, jitter: 0 }).bake(), makeMaterial(), TRACERS);

    const flat = new THREE.PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2);
    this.shadows = new Pool(flat, new THREE.ShaderMaterial({
      uniforms: { ...U }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
      vertexShader: `${GLSL_COMMON} attribute vec4 iFx; varying vec2 vQ; varying float vA; void main(){ vQ = position.xz * 2.0; vA = iFx.x; vec3 w = bend((instanceMatrix * vec4(position, 1.0)).xyz); vA *= 1.0 - fogAmt(length(w - cameraPosition)); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: `${GLSL_COMMON} varying vec2 vQ; varying float vA; void main(){ float r = dot(vQ, vQ); float a = (1.0 - smoothstep(0.15, 1.0, r)) * vA; gl_FragColor = vec4(uAmbLo * 0.22, a); }`,
    }), 40);
    this.shadows.mesh.renderOrder = 1;
    // laser warning: a strip that fills toward the truck behind a moving bar of chevrons
    this.strikes = new Pool(new THREE.PlaneGeometry(1, 1, 1, 16).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { ...U }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
      vertexShader: `${GLSL_COMMON} attribute vec4 iFx; varying vec2 vQ; varying float vP; void main(){ vQ = vec2(position.x * 2.0, position.z + 0.5); vP = iFx.x; vec3 w = bend((instanceMatrix * vec4(position, 1.0)).xyz); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: /* glsl */ `${GLSL_COMMON} varying vec2 vQ; varying float vP; void main(){
        float along = vQ.y * 52.0, ax = abs(vQ.x);
        float filled = 1.0 - smoothstep(vP - 0.012, vP, vQ.y);
        float cq = (along - ax * 2.2) / 4.2 - uTime * 2.6, cw = clamp(fwidth(cq), 0.01, 0.5), cf = fract(cq), chev = smoothstep(0.5 - cw, 0.5 + cw, cf) * (1.0 - smoothstep(1.0 - cw * 2.0, 1.0, cf));
        float rail = smoothstep(0.86, 0.9, ax), front = exp(-abs(vQ.y - vP) * 60.0);
        float a = filled * (0.34 + 0.42 * chev) + rail * 0.9 + front * 0.9 + (1.0 - filled) * chev * 0.16;
        a *= smoothstep(0.0, 0.05, vQ.y) * (1.0 - smoothstep(0.97, 1.0, vQ.y));
        vec3 c = mix(vec3(1.0, 0.12, 0.61), vec3(1.0, 0.86, 0.95), clamp(front + chev * filled * 0.35 + rail * 0.25, 0.0, 1.0));
        a *= 0.8 + 0.2 * sin(uTime * (14.0 + vP * 26.0)); gl_FragColor = vec4(c, clamp(a, 0.0, 0.95)); }`,
    }), 6);
    this.strikes.mesh.renderOrder = 2;
    this.group.add(this.shadows.mesh, this.strikes.mesh, ...this.bits.map((x) => x.mesh), this.tracers.mesh, this.sprites);
  }

  clear() { this.p.fill(0); this.b.fill(0); this.tr.fill(0); }

  /** One particle. `road` 1 = left behind on the ground, 0 = carried along with the skiff. */
  emit(shape: Shape, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number,
    hex: number, alpha: number, add: number, road = 1, grav = 0, drag = 0, stretch = 1, spin = 0, rot = -99) {
    const o = this.head * F, p = this.p; this.head = (this.head + 1) % this.live;
    p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = vx; p[o + 4] = vy; p[o + 5] = vz; p[o + 6] = life; p[o + 7] = life;
    p[o + 8] = s0; p[o + 9] = s1; p[o + 10] = (hex >> 16 & 255) / 255; p[o + 11] = (hex >> 8 & 255) / 255; p[o + 12] = (hex & 255) / 255;
    p[o + 13] = alpha; p[o + 14] = shape; p[o + 15] = rot === -99 ? Math.random() * 6.28 : rot; p[o + 16] = spin; p[o + 17] = grav; p[o + 18] = drag;
    p[o + 19] = road; p[o + 20] = stretch; p[o + 21] = add;
  }

  /** Drawn for this frame only. */
  now(shape: Shape, x: number, y: number, z: number, size: number, hex: number, alpha: number, add = 1, rot = 0, stretch = 1) {
    this.write(x, y, z, size, (hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255, alpha, shape, rot, stretch, add);
  }
  private write(x: number, y: number, z: number, s: number, r: number, g: number, b: number, a: number, shape: number, rot: number, st: number, add: number) {
    if (this.n >= MAX) return;
    const o = this.n++ * 4, P = this.aPos, C = this.aCol, M = this.aMisc;
    P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = s; C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = a; M[o] = shape; M[o + 1] = rot; M[o + 2] = st; M[o + 3] = add;
  }

  sparks(n: number, x: number, y: number, z: number, hex: number, speed: number, road = 0.6) {
    n = Math.ceil(n * this.density);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, u = rnd(0.35, 1) * speed, vx = Math.cos(a) * u, vy = Math.sin(a) * u * 0.8 + speed * 0.35;
      this.emit(S.streak, x, y, z, vx, vy, rnd(-0.5, 0.7) * speed, rnd(0.18, 0.5), 0.09, 0.03, hex, 1, 1, road, 16, 1.4, 5);
    }
  }
  dust(n: number, x: number, y: number, z: number, hex: number, size: number, speed: number, alpha = 0.55) {
    n = Math.ceil(n * this.density);
    for (let i = 0; i < n; i++) this.emit(S.dust, x + rnd(-0.4, 0.4) * size, y, z + rnd(-0.4, 0.4) * size, rnd(-1, 1) * speed, rnd(0.2, 0.9) * speed, rnd(-0.6, 0.6) * speed, rnd(0.45, 0.95), size * 0.35, size * rnd(0.9, 1.5), hex, alpha, 0, 0.85, 0.6, 1.8, 1, rnd(-1.5, 1.5));
  }
  blast(x: number, y: number, z: number, big: boolean, dust: number) {
    const near = z > -16 ? 0.5 : 1, k = (big ? 2.1 : 1) * near; // close ones must not white out the road
    this.emit(S.star, x, y, z, 0, 0, 0, 0.14, 3.4 * k, 5.2 * k, 0xfff2cc, 1, 1, 0.4);
    this.emit(S.glow, x, y, z, 0, 0, 0, 0.32, 2.6 * k, 4.4 * k, 0xff9a3c, 0.95, 1, 0.6);
    this.emit(S.ring, x, y, z, 0, 0, 0, 0.24, 0.6 * k, 4.2 * k, 0xffe2a8, 0.34 * near, 1, 0.6);
    if (y < 5) this.emit(S.flatRing, x, 0.12, z, 0, 0, 0, 0.45, 0.8 * k, 6.5 * k, 0xfff0d0, 0.5, 1, 1);
    const n = Math.ceil((big ? 11 : 6) * this.density);
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + Math.random(), u = rnd(2, 5) * k;
      this.emit(S.puff, x, y, z, Math.cos(a) * u, Math.sin(a) * u + 1.5, rnd(-2, 2), rnd(0.35, 0.6), 0.8 * k, 1.9 * k, i % 2 ? 0xff7a2a : 0xffc257, 0.95, 0.4, 0.7, -2, 2.6, 1, rnd(-2, 2));
      this.emit(S.puff, x, y, z, Math.cos(a) * u * 0.8, Math.sin(a) * u * 0.6 + 2.5, rnd(-2, 2), rnd(0.8, 1.4), 0.7 * k, 2.8 * k, i % 3 ? 0x4a3f48 : dust, 0.6, 0, 0.85, -1.2, 1.8, 1, rnd(-1, 1));
    }
    this.sparks(big ? 20 : 9, x, y, z, 0xffd27a, 13 * Math.sqrt(k));
    const l = U.uLamp.value; l.set(x, y + 1, z, big ? 3 : 1.7);
  }

  /** Throw one piece of wreckage. `carry` keeps some of the skiff's speed; `flutter` makes it fall like paper. */
  chunk(kind: Bit, x: number, y: number, z: number, vx: number, vy: number, vz: number, scale: number, life: number, carry = 0.45, flutter = 0) {
    const o = this.bHead * G, b = this.b; this.bHead = (this.bHead + 1) % BITS;
    b[o] = kind; b[o + 1] = x; b[o + 2] = y; b[o + 3] = z; b[o + 4] = vx; b[o + 5] = vy; b[o + 6] = vz; b[o + 7] = Math.random() * 6; b[o + 8] = Math.random() * 6; b[o + 9] = Math.random() * 6;
    b[o + 10] = rnd(-9, 9); b[o + 11] = rnd(-9, 9); b[o + 12] = scale; b[o + 13] = life; b[o + 14] = carry; b[o + 15] = flutter; b[o + 16] = 1;
  }

  tracer(x: number, y: number, z: number, tx: number, ty: number, tz: number) {
    const o = this.trHead * 10, t = this.tr; this.trHead = (this.trHead + 1) % TRACERS;
    const dx = tx - x, dy = ty - y, dz = tz - z, len = Math.hypot(dx, dy, dz) || 1;
    t[o] = x; t[o + 1] = y; t[o + 2] = z; t[o + 3] = dx / len; t[o + 4] = dy / len; t[o + 5] = dz / len; t[o + 6] = len; t[o + 7] = 0; t[o + 8] = 1;
  }

  /** Call before drawing anything with `now`. */
  begin() { this.n = 0; this.shadows.begin(); this.strikes.begin(); for (const x of this.bits) x.begin(); this.tracers.begin(); }

  /** `dt` may be slowed for impact; `scroll` is how far the road really moved this frame. */
  end(dt: number, scroll: number, dust: number) {
    const p = this.p;
    for (let i = 0; i < MAX; i++) {
      const o = i * F; if (p[o + 6]! <= 0) continue;
      p[o + 6]! -= dt; if (p[o + 6]! <= 0) continue;
      const k = 1 - p[o + 6]! / p[o + 7]!, dr = 1 / (1 + p[o + 18]! * dt);
      p[o + 3]! *= dr; p[o + 5]! *= dr; p[o + 4] = p[o + 4]! * dr - p[o + 17]! * dt;
      p[o]! += p[o + 3]! * dt; p[o + 1]! += p[o + 4]! * dt; p[o + 2]! += p[o + 5]! * dt + scroll * p[o + 19]!; p[o + 15]! += p[o + 16]! * dt;
      if (p[o + 1]! < 0.03 && p[o + 17]! > 0) { p[o + 1] = 0.03; p[o + 4]! *= -0.35; }
      if (p[o + 2]! > 9) { p[o + 6] = 0; continue; }
      const shape = p[o + 14]!, ease = shape === S.ring || shape === S.flatRing ? 1 - (1 - k) * (1 - k) * (1 - k) : 1 - (1 - k) * (1 - k);
      const rot = shape === S.streak ? Math.atan2(p[o + 4]!, p[o + 3]!) : p[o + 15]!;
      this.write(p[o]!, p[o + 1]!, p[o + 2]!, p[o + 8]! + (p[o + 9]! - p[o + 8]!) * ease, p[o + 10]!, p[o + 11]!, p[o + 12]!, p[o + 13]! * (1 - k * k), shape, rot, p[o + 20]!, p[o + 21]!);
    }
    const b = this.b;
    for (let i = 0; i < BITS; i++) {
      const o = i * G; if (b[o + 13]! <= 0) continue;
      b[o + 13]! -= dt; const fl = b[o + 15]!;
      b[o + 5]! -= (fl ? 5 : 24) * dt; if (fl) { b[o + 5] = Math.max(b[o + 5]!, -3.2); b[o + 4]! += Math.sin(b[o + 13]! * 5 + i) * 14 * dt; }
      b[o + 1]! += b[o + 4]! * dt; b[o + 2]! += b[o + 5]! * dt; b[o + 3]! += b[o + 6]! * dt + scroll * (1 - b[o + 14]!);
      b[o + 7]! += b[o + 10]! * dt * (fl ? 0.4 : 1); b[o + 8]! += b[o + 11]! * dt * (fl ? 0.4 : 1);
      if (b[o + 2]! < 0.2 * b[o + 12]! && b[o + 5]! < 0) {
        b[o + 2] = 0.2 * b[o + 12]!; b[o + 5]! *= -0.42; b[o + 4]! *= 0.6; b[o + 6]! *= 0.5; b[o + 14]! *= 0.35; b[o + 10]! *= 0.6;
        if (Math.abs(b[o + 1]!) < 7 && b[o + 12]! > 0.5) b[o + 13] = Math.min(b[o + 13]!, 0.3); // never leave anything on the road that could pass for an obstacle
        if (b[o + 16]! > 0) { b[o + 16] = 0; this.dust(2, b[o + 1]!, 0.2, b[o + 3]!, dust, b[o + 12]! * 1.1, 1.6, 0.45); if (b[o] === BIT.ember) { this.emit(S.star, b[o + 1]!, 0.5, b[o + 3]!, 0, 0, 0, 0.2, 1.5, 2.6, 0xff6ac0, 1, 1); this.sparks(5, b[o + 1]!, 0.4, b[o + 3]!, 0xff6ac0, 7); b[o + 13] = 0; } }
      }
      const s = b[o + 12]! * Math.min(1, b[o + 13]! * 3);
      if (b[o + 3]! < 8) this.bits[b[o]!]!.put(b[o + 1]!, b[o + 2]!, b[o + 3]!, b[o + 7]!, b[o + 8]!, b[o + 9]!, s);
    }
    const t = this.tr;
    for (let i = 0; i < TRACERS; i++) {
      const o = i * 10; if (t[o + 8]! <= 0) continue;
      t[o + 7]! += 300 * dt; const a = t[o + 7]!, len = t[o + 6]!;
      if (a >= len + 7) { t[o + 8] = 0; continue; }
      const from = Math.max(0, a - 7), l = Math.min(a, len) - from;
      if (l > 0.1) { const dx = t[o + 3]!, dy = t[o + 4]!, dz = t[o + 5]!; this.tracers.put(t[o]! + dx * from, t[o + 1]! + dy * from, t[o + 2]! + dz * from, Math.atan2(dx, dz), -Math.asin(dy), 0, 1 + from * 0.012, 1 + from * 0.012, l); }
    }
    this.geo.instanceCount = this.n; this.sprites.visible = this.n > 0;
    for (const a of this.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
    this.shadows.end(); this.strikes.end(); for (const x of this.bits) x.end(); this.tracers.end();
    U.uLamp.value.w *= Math.exp(-dt * 11);
  }

  shadow(x: number, z: number, w: number, l: number, a: number, y = 0) { this.shadows.put(x, y + 0.04, z, 0, 0, 0, w, 1, l, a); }
}
