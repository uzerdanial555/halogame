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
  /** 0 by day, 1 at night: how much lamps matter */ uDim: { value: 0 }, uFog: { value: 0.007 }, uStars: { value: 0 }, uCloud: { value: 0 }, uMoons: { value: 0 },
  uTint: { value: new THREE.Color(1, 1, 1) },
  /** muzzle / explosion light: xyz position, w strength */
  uLamp: { value: new THREE.Vector4(0, 2, 0, 0) },
  uNoise: { value: null as THREE.Texture | null },
  /** the truck's cast shadow, seen from the light: map, then centre x, z, half-width, strength */
  uShade: { value: null as THREE.Texture | null }, uShadeAt: { value: new THREE.Vector4(0, 0, 5, 0) },
};

const mix = (o: { value: THREE.Color }, x: THREE.Color, y: THREE.Color, k: number) => { o.value.copy(x).lerp(y, k); };
const num = (x: number, y: number, k: number) => x + (y - x) * k;
export function applyPalette(a: Palette, b: Palette, k: number) {
  mix(U.uTop, a.top, b.top, k); mix(U.uMid, a.mid, b.mid, k); mix(U.uHor, a.hor, b.hor, k); mix(U.uSun, a.sun, b.sun, k);
  mix(U.uKey, a.key, b.key, k); mix(U.uAmbHi, a.ambHi, b.ambHi, k); mix(U.uAmbLo, a.ambLo, b.ambLo, k); mix(U.uRim, a.rim, b.rim, k);
  mix(U.uTint, a.tint, b.tint, k);
  U.uSunDir.value.copy(a.sunDir).lerp(b.sunDir, k).normalize();
  U.uSunSize.value = num(a.sunSize, b.sunSize, k); U.uFog.value = num(a.fog, b.fog, k);
  U.uStars.value = num(a.stars, b.stars, k); U.uDim.value = num(a.dim, b.dim, k); U.uCloud.value = num(a.cloud, b.cloud, k); U.uMoons.value = num(a.moons, b.moons, k);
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
  // too bright to show: ease toward white, never let red clip first and turn the sun green
  float m = max(c.r, max(c.g, c.b)); if (m > 1.0) c = mix(c / m, vec3(1.0, 0.98, 0.94), min((m - 1.0) * 0.6, 0.45));
  return c + uFlash * vec3(0.3, 0.45, 0.55) * (0.35 + 0.65 * pow(max(dot(d, uFlashDir), 0.0), 3.0));
}
vec3 bend(vec3 w){ float z = min(w.z, 0.0); w.y -= uBend.y * z * z; w.x += uBend.x * z * z; return w; }
float fogAmt(float d){ float f = d * uFog; return 1.0 - exp(-f * f * 1.15 - f * 0.12); }
vec3 lamp(vec3 w, vec3 n){ vec3 l = uLamp.xyz - w; float q = dot(l, l); return vec3(1.0, 0.66, 0.32) * uLamp.w * (0.35 + 0.65 * max(dot(n, l * inversesqrt(q + 0.01)), 0.0)) / (1.0 + q * 0.09); }
`;

const VERT = /* glsl */ `
${GLSL_COMMON}
attribute vec4 aCol; attribute vec4 aMat; attribute vec4 aPivot; attribute vec2 aAnim;
#ifdef USE_INSTANCING
attribute vec4 iFx;
#else
uniform vec4 uFx;
#endif
varying vec4 vCol; varying vec3 vW; varying vec3 vN; varying float vY; varying vec2 vUvw; varying vec2 vFx; varying vec4 vMat; varying vec3 vP; varying vec3 vO;
mat2 rot(float a){ float s = sin(a), c = cos(a); return mat2(c, s, -s, c); }
void main(){
  #ifdef USE_INSTANCING
  vec4 fx = iFx;
  #else
  vec4 fx = uFx;
  #endif
  vec3 p = position, n = normal;
  float t = uTime + fx.z, fly = step(1.5, fx.w), pose = fx.w - 2.0 * fly; // pose + 2 = the same, in the air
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
    else if (k == 13) { float w = max(o.y, 0.0); w *= w * amp; o.z += w * (0.5 + pose * 1.6 + sin(t * 21.0 + ph) * 0.22 * (0.4 + pose)); o.x += w * sin(t * 17.0) * 0.18 * (0.4 + pose); }
    else if (k == 15) { o *= 1.0 - step(ph, pose); o.y += sin(t * 1.7 + ph * 9.0) * amp; }
    else if (k == 16) { vec3 dr = aPivot.xyz / max(length(aPivot.xyz), 0.01); o += dr * amp * (1.0 - pose) * (0.75 + 0.25 * sin(t * 2.6 + ph)); a = sin(t * 1.9 + ph) * 0.13 * (1.0 - pose); o.xy = rot(a) * o.xy; n.xy = rot(a) * n.xy; }
    else if (k == 17) { a = amp * pose + sin(t * 47.0 + ph) * 0.02 * pose; o.xy = rot(a) * o.xy; n.xy = rot(a) * n.xy; }
    else if (k == 18) {
      float gait = t * 11.0 + ph, go = (1.0 - pose) * (1.0 - fly), low = smoothstep(0.15, 0.9, -o.y);
      a = sin(gait) * amp * go + fly * (0.55 + 0.12 * sin(t * 2.3 + ph)); o.yz = rot(a) * o.yz; n.yz = rot(a) * n.yz;
      o.y += max(0.0, cos(gait)) * 0.3 * go * low; o.xz *= 1.0 + 0.16 * pose * low;
    }
    else if (k == 19) { a = t * amp + ph; o.xz = rot(a) * o.xz; n.xz = rot(a) * n.xz; a = t * amp * 0.63 + ph * 1.7; o.yz = rot(a) * o.yz; n.yz = rot(a) * n.yz; }
    else if (k == 14) { a = t * amp + ph; o.xz = rot(a) * o.xz; n.xz = rot(a) * n.xz; }
    p = aPivot.xyz + o;
  }
  vUvw = position.xy * vec2(0.19, 0.17) + position.zy * vec2(0.23, 0.11) + fx.z * 0.37;
  vec4 w = vec4(p, 1.0);
  #ifdef USE_INSTANCING
  w = instanceMatrix * w; n = mat3(instanceMatrix) * n;
  #endif
  w = modelMatrix * w; n = normalize(mat3(modelMatrix) * n);
  vec3 b = bend(w.xyz);
  vN = n; vY = w.y; vMat = aMat; vP = position; vO = normal;
  vCol = aCol;
  #ifdef TINTED
  vCol.rgb *= mix(uTint, vec3(1.0), aCol.a);
  #endif
  vFx = fx.xy; vW = b;
  gl_Position = projectionMatrix * viewMatrix * vec4(b, 1.0);
}`;

const FRAG = /* glsl */ `
${GLSL_COMMON}
varying vec4 vCol; varying vec3 vW; varying vec3 vN; varying float vY; varying vec2 vUvw; varying vec2 vFx; varying vec4 vMat; varying vec3 vP; varying vec3 vO;
uniform vec3 uHeat; uniform float uGlow;
#ifdef FINE
vec4 tri(vec3 p, vec3 w){ return texture2D(uNoise, p.zy) * w.x + texture2D(uNoise, p.xz) * w.y + texture2D(uNoise, p.xy) * w.z; }
#endif
void main(){
  // flash below zero means burnt out: no glow, half the colour
  float dead = step(vFx.x, -0.5), lum = vCol.a * (1.0 - dead);
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW), base = vCol.rgb * (1.0 - dead * 0.7);
  float rough = vMat.x, metal = vMat.y, oc = vMat.w;
  #ifdef FINE
  // object-space weathering for the things you look at up close
  int kind = int(vMat.z + 0.5);
  vec3 tw = vO * vO; tw *= tw; tw /= tw.x + tw.y + tw.z + 1e-4;
  vec4 n1 = tri(vP * 0.55, tw), n2 = tri(vP * 1.9 + 0.31, tw);
  float curve = length(fwidth(n)) / (length(fwidth(vP)) + 1e-4), up = smoothstep(0.25, 0.95, n.y), hgt = 0.0;
  vec3 dirt = vec3(0.56, 0.47, 0.35);
  if (kind == 1) {
    float fade = smoothstep(0.4, 0.68, n1.b), run = texture2D(uNoise, vec2((vP.x + vP.z) * 0.8, vP.y * 0.11 + 0.4)).b;
    base *= mix(0.84, 1.14, fade); base = mix(base, base * 0.6 + vec3(0.23, 0.21, 0.15), up * (0.2 + 0.35 * fade));
    base *= 1.0 - 0.3 * smoothstep(0.52, 0.72, run) * (1.0 - up);
    float chip = smoothstep(13.0, 26.0, curve) * smoothstep(0.47, 0.56, n2.b), nick = smoothstep(0.7, 0.735, n2.b * 0.72 + n1.b * 0.3) * 0.8;
    base = mix(base, vec3(0.25, 0.16, 0.1), clamp(smoothstep(8.0, 18.0, curve) * smoothstep(0.4, 0.52, n2.b) * 0.5 + nick * 0.6, 0.0, 1.0));
    base = mix(base, vec3(0.5, 0.49, 0.46), chip * 0.85); metal = mix(metal, 0.75, chip); rough = mix(rough + 0.14 * fade, 0.4, chip);
    #ifdef MUD
    float low = 1.0 - smoothstep(0.55, 1.22, vP.y + (n1.b - 0.5) * 1.5 + (n2.b - 0.5) * 0.4);
    base = mix(base, dirt * (0.62 + 0.35 * n2.b), low * 0.8); rough = mix(rough, 0.97, low); metal *= 1.0 - low;
    #endif
    float dust = up * smoothstep(0.3, 0.75, n1.b) * 0.42 + (1.0 - oc) * 0.18; base = mix(base, dirt, dust); rough = mix(rough, 0.95, dust);
    hgt = n1.b * 0.006 + n2.b * 0.0012;
  } else if (kind == 5) {
    // desert camouflage, ours: wind-ripple patches, wider than tall, in tan, dust brown and a little old olive
    vec3 cp = vP * vec3(1.05, 1.9, 1.05); vec4 c1 = tri(cp, tw), c2 = tri(cp * 0.8 + 0.53, tw), c3 = tri(cp * 1.25 + 0.21, tw); vec3 sand = base;
    base = mix(base, sand * vec3(0.8, 0.74, 0.66), smoothstep(0.5, 0.545, c1.b));
    base = mix(base, sand * vec3(0.56, 0.47, 0.4), smoothstep(0.575, 0.615, c2.b));
    base = mix(base, sand * vec3(0.52, 0.54, 0.42), smoothstep(0.62, 0.655, c3.b));
    base *= 0.86 + 0.26 * n1.b; base = mix(base, dirt * 1.1, up * 0.14 + 0.05);
    hgt = n1.b * 0.022 + n2.b * 0.007;
  } else if (kind == 2) {
    base *= 0.8 + 0.36 * n1.b + 0.12 * (n2.b - 0.5); base = mix(base, dirt * 1.1, up * 0.12);
    hgt = n1.b * 0.022 + n2.b * 0.007;
  } else if (kind == 3) {
    base *= 0.78 + 0.42 * n1.b; float rub = smoothstep(12.0, 34.0, curve) * smoothstep(0.42, 0.6, n2.b); base = mix(base, vec3(0.62, 0.6, 0.56), rub * 0.45);
    rough = clamp(rough + (n2.b - 0.5) * 0.35, 0.2, 1.0); base = mix(base, dirt, up * 0.1);
  } else if (kind == 4) { base = mix(base, dirt * 0.85, 0.1 + 0.42 * smoothstep(0.38, 0.72, n1.b)); hgt = n2.b * 0.002; }
  else base *= 0.86 + 0.28 * n1.b;
  // tilt the light by the height field, fading out before it can shimmer
  vec3 px = dFdx(vW), py = dFdy(vW), r1 = cross(py, n), r2 = cross(n, px); float det = dot(px, r1);
  vec3 g = sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2);
  n = normalize(abs(det) * n - g * (1.0 - smoothstep(9.0, 26.0, length(vW - cameraPosition))) + n * 1e-9);
  #else
  float broad = texture2D(uNoise, vUvw * 0.6).b, patchy = texture2D(uNoise, vUvw * 2.1 + 0.4).b;
  base *= 0.8 + 0.3 * broad + 0.16 * patchy; if (vMat.z > 0.5 && vMat.z < 1.5) { float rust = smoothstep(0.56, 0.7, broad * 0.6 + patchy * 0.45); base = mix(base, vec3(0.36, 0.21, 0.13), rust * 0.5); rough += rust * 0.2; }
  #endif
  #ifdef TINTED
  base = mix(vec3(dot(base, vec3(0.3, 0.55, 0.15))), base, 0.9);
  #endif
  float nl = dot(n, uKeyDir), nv = max(dot(n, v), 0.02), key = smoothstep(-0.12, 0.95, nl);
  vec3 amb = mix(uAmbLo, uAmbHi, smoothstep(-0.9, 0.9, n.y));
  // contact darkening near the ground keeps things planted
  float ao = mix(0.6, 1.0, smoothstep(-0.1, 1.4, vY)) * oc;
  vec3 lit = amb * 0.8 * ao + (uKey * key * 0.86 + uSun * max(dot(n, uSunDir), 0.0) * 0.28) * mix(0.55, 1.0, oc)
           + uFlash * vec3(0.7, 0.9, 1.0) * max(dot(n, uFlashDir), 0.0) + lamp(vW, n);
  vec3 f0 = mix(vec3(0.04), base, metal), h = normalize(uKeyDir + v);
  float a2 = rough * rough; a2 *= a2; float nh = max(dot(n, h), 0.0), lh = max(dot(uKeyDir, h), 0.1), q = nh * nh * (a2 - 1.0) + 1.0;
  vec3 spec = f0 * min(a2 / (q * q * lh * lh * (rough * 4.0 + 2.0)), 3.0) * max(nl, 0.0) * uKey;
  // sky above, dust below, blurred together as the surface gets rougher
  vec3 rv = reflect(-v, n), under = uAmbLo * 0.7 + uKey * 0.16; float sf = 0.12 + rough * 0.75, rim = pow(1.0 - nv, 4.0);
  vec3 env = mix(under, mix(skyBase(vec3(rv.x, max(rv.y, 0.0), rv.z)), amb, rough * 0.7), smoothstep(-sf, sf, rv.y));
  vec3 c = base * (1.0 - metal * 0.85) * lit + (spec + env * (f0 + (1.0 - rough) * (1.0 - f0) * rim) * (1.0 - rough * 0.35)) * oc
         + uRim * rim * RIM * (0.6 + 0.4 * n.y) * oc;
  c = mix(c, vCol.rgb * 1.25 * uGlow, lum);
  vec3 mag = vec3(1.0, 0.12, 0.61);
  c = mix(c, mag * (0.55 + 0.75 * lit.g), clamp(vFx.y, 0.0, 1.0) * (0.32 + 0.24 * sin(uTime * 26.0)));
  c = mix(c, vec3(1.0, 0.97, 0.9), clamp(vFx.x, 0.0, 1.0) * 0.85);
  c += uHeat * 0.9;
  vec3 d = vW - cameraPosition; float dist = length(d);
  float f = fogAmt(dist) * FOGCAP * (1.0 - 0.35 * lum);
  gl_FragColor = vec4(mix(c, skyBase(d / dist), f), 1.0);
}`;

export interface MatOpts { rim?: number; fogCap?: number; tinted?: boolean; wingRoot?: number;
  /** close-up weathering, worked out per pixel */ fine?: boolean;
  /** splash mud up from the bottom of the model */ mud?: boolean }
export function makeMaterial(o: MatOpts = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { ...U, uFx: { value: new THREE.Vector4() }, uHeat: { value: new THREE.Color(0, 0, 0) }, uGlow: { value: 1 } },
    defines: {
      RIM: (o.rim ?? 0.35).toFixed(3), FOGCAP: (o.fogCap ?? 1).toFixed(3), ROOTX: (o.wingRoot ?? 0.35).toFixed(3),
      ...(o.tinted ? { TINTED: 1 } : {}), ...(o.fine ? { FINE: 1 } : {}), ...(o.mud ? { MUD: 1 } : {}),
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
  /** Hand the graphics memory back. The shape stays in the app's own memory and is sent again if it is ever drawn. */
  free() { this.mesh.geometry.dispose(); this.mesh.dispose(); }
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
