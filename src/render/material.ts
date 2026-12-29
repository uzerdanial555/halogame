import * as THREE from 'three';
import type { Palette } from './palettes';

/** One set of uniforms shared by every material, so the whole scene is lit as one picture. */
export const U = {
  uTime: { value: 0 }, uRoad: { value: 0 },
  uFlash: { value: 0 }, uFlashDir: { value: new THREE.Vector3(1, 0.5, -1).normalize() },
  uBend: { value: new THREE.Vector2(0, 0.00042) },
  uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
  uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 0.2, -1) }, uSunSize: { value: 0.05 },
  uKey: { value: new THREE.Color() }, uKeyDir: { value: new THREE.Vector3(-0.45, 0.75, 0.55).normalize() },
  uAmbHi: { value: new THREE.Color() }, uAmbLo: { value: new THREE.Color() }, uRim: { value: new THREE.Color() },
  uFog: { value: 0.007 }, uStars: { value: 0 }, uCloud: { value: 0 }, uMoons: { value: 0 },
  uTint: { value: new THREE.Color(1, 1, 1) },
  /** muzzle / explosion light: xyz position, w strength */
  uLamp: { value: new THREE.Vector4(0, 2, 0, 0) },
  uNoise: { value: null as THREE.Texture | null },
};

const mix = (o: { value: THREE.Color }, x: THREE.Color, y: THREE.Color, k: number) => { o.value.copy(x).lerp(y, k); };
const num = (x: number, y: number, k: number) => x + (y - x) * k;
export function applyPalette(a: Palette, b: Palette, k: number) {
  mix(U.uTop, a.top, b.top, k); mix(U.uMid, a.mid, b.mid, k); mix(U.uHor, a.hor, b.hor, k); mix(U.uSun, a.sun, b.sun, k);
  mix(U.uKey, a.key, b.key, k); mix(U.uAmbHi, a.ambHi, b.ambHi, k); mix(U.uAmbLo, a.ambLo, b.ambLo, k); mix(U.uRim, a.rim, b.rim, k);
  mix(U.uTint, a.tint, b.tint, k);
  U.uSunDir.value.copy(a.sunDir).lerp(b.sunDir, k).normalize();
  U.uSunSize.value = num(a.sunSize, b.sunSize, k); U.uFog.value = num(a.fog, b.fog, k);
  U.uStars.value = num(a.stars, b.stars, k); U.uCloud.value = num(a.cloud, b.cloud, k); U.uMoons.value = num(a.moons, b.moons, k);
}

export const GLSL_COMMON = /* glsl */ `
uniform float uTime, uRoad, uFlash, uSunSize, uFog, uStars, uCloud, uMoons;
uniform vec2 uBend;
uniform vec4 uLamp;
uniform vec3 uTop, uMid, uHor, uSun, uSunDir, uKey, uKeyDir, uAmbHi, uAmbLo, uRim, uTint, uFlashDir;
uniform sampler2D uNoise;
vec3 skyBase(vec3 d){
  float h = max(d.y + 0.08, 0.0); // the road curves away, so the horizon sits below eye level
  vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.2, h));
  c = mix(c, uTop, smoothstep(0.1, 0.55, h));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSun * (pow(s, 7.0) * 0.1 + pow(s, 60.0) * 0.22);
  return c + uFlash * vec3(0.3, 0.45, 0.55) * (0.35 + 0.65 * pow(max(dot(d, uFlashDir), 0.0), 3.0));
}
vec3 bend(vec3 w){ float z = min(w.z, 0.0); w.y -= uBend.y * z * z; w.x += uBend.x * z * z; return w; }
float fogAmt(float d){ float f = d * uFog; return 1.0 - exp(-f * f * 1.15 - f * 0.12); }
vec3 lamp(vec3 w, vec3 n){ vec3 l = uLamp.xyz - w; float q = dot(l, l); return vec3(1.0, 0.66, 0.32) * uLamp.w * (0.35 + 0.65 * max(dot(n, l * inversesqrt(q + 0.01)), 0.0)) / (1.0 + q * 0.09); }
`;

const VERT = /* glsl */ `
${GLSL_COMMON}
attribute vec4 aCol; attribute vec4 aPivot; attribute vec2 aAnim;
#ifdef USE_INSTANCING
attribute vec4 iFx;
#else
uniform vec4 uFx;
#endif
varying vec4 vCol; varying vec3 vW; varying vec3 vN; varying float vY; varying vec2 vUvw; varying vec2 vFx;
mat2 rot(float a){ float s = sin(a), c = cos(a); return mat2(c, s, -s, c); }
void main(){
  #ifdef USE_INSTANCING
  vec4 fx = iFx;
  #else
  vec4 fx = uFx;
  #endif
  vec3 p = position, n = normal;
  float t = uTime + fx.z, pose = fx.w;
  int k = int(aPivot.w + 0.5);
  if (k > 0) {
    vec3 o = p - aPivot.xyz; float a = 0.0, ph = aAnim.x, amp = aAnim.y;
    if (k == 1 || k == 8) {
      float sd = sign(aPivot.x + 1e-4), beat = t * 6.0 + ph;
      float glide = mix(1.0, 0.25, pose);
      if (k == 8) {
        // elbow lags the shoulder, so the tip whips
        a = (sin(beat - 1.15) * 0.75 - 0.22) * amp * glide * sd;
        o.xy = rot(a) * o.xy; n.xy = rot(a) * n.xy;
        vec2 root = vec2(ROOTX * sd, aPivot.y);
        o.xy += aPivot.xy - root;
        a = (sin(beat) + 0.12) * amp * glide * sd + pose * 0.3 * sd;
        o.xy = rot(a) * o.xy; n.xy = rot(a) * n.xy;
        p = vec3(root, aPivot.z) + o; o = p - aPivot.xyz;
      } else {
        a = (sin(beat) + 0.12) * amp * glide * sd + pose * 0.3 * sd;
        o.xy = rot(a) * o.xy; n.xy = rot(a) * n.xy;
      }
    }
    else if (k == 2) { a = -t * amp + ph; o.yz = rot(a) * o.yz; n.yz = rot(a) * n.yz; }
    else if (k == 3) { a = t * amp + ph; o.xy = rot(a) * o.xy; n.xy = rot(a) * n.xy; }
    else if (k == 4) {
      float r = length(o.xz), sd = sign(aPivot.x);
      float gait = t * 16.0 + ph;
      a = sin(gait) * amp * (1.0 - pose);
      o.xz = rot(a) * o.xz; n.xz = rot(a) * n.xz;
      o.y += max(0.0, cos(gait)) * 0.34 * smoothstep(0.25, 1.2, r) * (1.0 - pose);
      // crouch: hips drop, feet stay planted and splay
      o.y -= pose * 0.42 * (1.0 - smoothstep(0.3, 1.3, r));
      o.x += sd * pose * 0.35 * smoothstep(0.2, 1.3, r);
    }
    else if (k == 5) { float w = length(o.yz); o.x += (sin(t * 9.0 - o.z * 2.2 + o.y * 1.4 + ph) + 0.4 * sin(t * 17.0 - o.z * 4.0 + ph)) * amp * w; }
    else if (k == 6) { o.y += sin(t * 16.0 + ph) * amp - pose * 0.42; a = sin(t * 8.0 + ph) * amp * 0.6; o.xy = rot(a) * o.xy; }
    else if (k == 7) { a = (0.35 + 0.35 * sin(t * 7.0 + ph) + pose * 0.8) * amp; o.yz = rot(a) * o.yz; n.yz = rot(a) * n.yz; }
    else if (k == 9) { float l = length(o.yz); o.yz += o.yz / max(l, 0.01) * pose * amp; a = t * 7.0; o.yz = rot(a) * o.yz; n.yz = rot(a) * n.yz; }
    else if (k == 10) { o.y += sin(t * 10.0 + ph) * amp; }
    else if (k == 11) { o.z = mod(o.z + ph + t * amp, 3.6) - 1.8; }
    else if (k == 12) { float w = max(o.y, 0.0); w *= w * amp; o.x += sin(t * 0.9 + ph) * w; o.z += cos(t * 0.7 + ph) * w * 0.6; }
    p = aPivot.xyz + o;
  }
  vUvw = position.xy * vec2(0.19, 0.17) + position.zy * vec2(0.23, 0.11) + fx.z * 0.37;
  vec4 w = vec4(p, 1.0);
  #ifdef USE_INSTANCING
  w = instanceMatrix * w; n = mat3(instanceMatrix) * n;
  #endif
  w = modelMatrix * w; n = normalize(mat3(modelMatrix) * n);
  vec3 b = bend(w.xyz);
  vN = n; vY = w.y;
  vCol = aCol;
  #ifdef TINTED
  vCol.rgb *= mix(uTint, vec3(1.0), aCol.a);
  #endif
  vFx = fx.xy; vW = b;
  gl_Position = projectionMatrix * viewMatrix * vec4(b, 1.0);
}`;

const FRAG = /* glsl */ `
${GLSL_COMMON}
varying vec4 vCol; varying vec3 vW; varying vec3 vN; varying float vY; varying vec2 vUvw; varying vec2 vFx;
uniform vec3 uHeat; uniform float uGlow;
void main(){
  // flash below zero means burnt out: no glow, half the colour
  float dead = step(vFx.x, -0.5), lum = vCol.a * (1.0 - dead);
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
  float nl = dot(n, uKeyDir), key = smoothstep(-0.35, 0.95, nl);
  vec3 amb = mix(uAmbLo, uAmbHi, smoothstep(-0.9, 0.9, n.y));
  // contact darkening near the ground keeps things planted
  float ao = mix(0.62, 1.0, smoothstep(-0.1, 1.4, vY));
  vec3 lit = amb * 0.82 * ao + uKey * key * 0.8 + uSun * max(dot(n, uSunDir), 0.0) * 0.3
           + uFlash * vec3(0.7, 0.9, 1.0) * max(dot(n, uFlashDir), 0.0) + lamp(vW, n);
  float edge = 1.0 - max(dot(n, v), 0.0);
  // broad, soft wear: paint faded in patches, never speckled
  vec3 base = vCol.rgb * (0.88 + 0.24 * texture2D(uNoise, vUvw * 0.6).b) * (1.0 - dead * 0.7);
  vec3 c = base * lit + uRim * edge * edge * edge * RIM * (0.55 + 0.45 * n.y);
  c += uKey * pow(max(dot(n, normalize(uKeyDir + v)), 0.0), 26.0) * SHINE;
  c = mix(c, vCol.rgb * 1.25 * uGlow, lum);
  vec3 mag = vec3(1.0, 0.12, 0.61);
  c = mix(c, mag * (0.55 + 0.75 * lit.g), clamp(vFx.y, 0.0, 1.0) * (0.32 + 0.24 * sin(uTime * 26.0)));
  c = mix(c, vec3(1.0, 0.97, 0.9), clamp(vFx.x, 0.0, 1.0) * 0.85);
  c += uHeat * 0.9;
  vec3 d = vW - cameraPosition; float dist = length(d);
  float f = fogAmt(dist) * FOGCAP * (1.0 - 0.35 * lum);
  gl_FragColor = vec4(mix(c, skyBase(d / dist), f), 1.0);
}`;

export interface MatOpts { rim?: number; fogCap?: number; tinted?: boolean; wingRoot?: number; shine?: number }
export function makeMaterial(o: MatOpts = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { ...U, uFx: { value: new THREE.Vector4() }, uHeat: { value: new THREE.Color(0, 0, 0) }, uGlow: { value: 1 } },
    defines: {
      RIM: (o.rim ?? 0.35).toFixed(3), SHINE: (o.shine ?? 0.1).toFixed(3), FOGCAP: (o.fogCap ?? 1).toFixed(3), ROOTX: (o.wingRoot ?? 0.35).toFixed(3),
      ...(o.tinted ? { TINTED: 1 } : {}),
    },
  });
}

/** Instanced pool with a per-instance effect vector: x hit flash, y attack tell, z phase, w pose. */
export class Pool {
  readonly mesh: THREE.InstancedMesh; readonly fx: Float32Array; private fxAttr: THREE.InstancedBufferAttribute;
  n = 0;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, readonly max: number) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fx = new Float32Array(max * 4);
    this.fxAttr = new THREE.InstancedBufferAttribute(this.fx, 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iFx', this.fxAttr);
    this.mesh.count = 0; this.mesh.visible = false;
  }
  begin() { this.n = 0; }
  /** Yaw * pitch * roll, then scale. Writes the matrix directly: no temporaries. */
  put(x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx, flash = 0, tell = 0, phase = 0, pose = 0) {
    if (this.n >= this.max) return;
    const i = this.n++, e = this.mesh.instanceMatrix.array as Float32Array, o = i * 16;
    const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch), g = Math.cos(roll), h = Math.sin(roll);
    e[o] = (a * g + b * d * h) * sx; e[o + 1] = c * h * sx; e[o + 2] = (a * d * h - b * g) * sx; e[o + 3] = 0;
    e[o + 4] = (b * d * g - a * h) * sy; e[o + 5] = c * g * sy; e[o + 6] = (b * h + a * d * g) * sy; e[o + 7] = 0;
    e[o + 8] = b * c * sz; e[o + 9] = -d * sz; e[o + 10] = a * c * sz; e[o + 11] = 0;
    e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1;
    const f = i * 4; this.fx[f] = flash; this.fx[f + 1] = tell; this.fx[f + 2] = phase; this.fx[f + 3] = pose;
  }
  end() {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0;
    if (this.n > 0) { this.mesh.instanceMatrix.needsUpdate = true; this.fxAttr.needsUpdate = true; }
  }
}

/** Tileable RGBA: r = distance to crack, g = cell id, b = soft cloud, a = fine grain. */
export function makeNoise(size = 512): THREE.DataTexture {
  const d = new Uint8Array(size * size * 4);
  const cells = 9, px: number[] = [], py: number[] = [], id: number[] = [];
  let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < cells * cells; i++) { px.push(r()); py.push(r()); id.push(r()); }
  const lat = (n: number) => { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = r(); return { n, g }; };
  const octs = [4, 8, 16, 32].map(lat), fine = lat(128);
  const val = (o: { n: number; g: Float32Array }, u: number, v: number) => {
    const x = u * o.n, y = v * o.n, xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const at = (a: number, b: number) => o.g[(b % o.n) * o.n + (a % o.n)]!;
    return (at(xi, yi) * (1 - fx) + at(xi + 1, yi) * fx) * (1 - fy) + (at(xi, yi + 1) * (1 - fx) + at(xi + 1, yi + 1) * fx) * fy;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, cx = u * cells, cy = v * cells, ix = Math.floor(cx), iy = Math.floor(cy);
    let d1 = 9, d2 = 9, who = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = ((iy + j + cells) % cells) * cells + ((ix + i + cells) % cells);
      const q = Math.hypot(ix + i + px[k]! - cx, iy + j + py[k]! - cy);
      if (q < d1) { d2 = d1; d1 = q; who = id[k]!; } else if (q < d2) d2 = q;
    }
    let b = 0, amp = 0.5; for (const o of octs) { b += val(o, u, v) * amp; amp *= 0.5; }
    const o = (y * size + x) * 4;
    d[o] = Math.min(255, (d2 - d1) * 420); d[o + 1] = who * 255; d[o + 2] = Math.min(255, b * 272); d[o + 3] = val(fine, u, v) * 255;
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
