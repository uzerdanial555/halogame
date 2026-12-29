import * as THREE from 'three';
import type { GameView, WorldId } from '../contract';
import { GLSL_COMMON, U } from './material';
import type { Palette } from './palettes';
import { gateAhead } from './scenery';

const IDS: readonly WorldId[] = ['salt', 'fungal', 'glass', 'mills'];

export function makeSky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { ...U },
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `${GLSL_COMMON}
    varying vec3 vD;
    float ridge(float a, float f, float o){ return texture2D(uNoise, vec2(a * f + o, 0.37 + o)).b * 0.7 + texture2D(uNoise, vec2(a * f * 4.0 + o, 0.71)).b * 0.3; }
    vec3 moon(vec3 c, vec3 d, vec3 at, float r, vec3 tone){
      vec3 u = normalize(cross(at, vec3(0.0, 1.0, 0.0))), v = cross(u, at);
      vec2 q = vec2(dot(d, u), dot(d, v)) / r; float l = length(q);
      if (dot(d, at) < 0.0 || l > 1.02) return c;
      vec3 n = vec3(q, sqrt(max(0.0, 1.0 - l * l)));
      float lit = smoothstep(-0.25, 0.7, dot(n, normalize(vec3(-0.7, 0.15, 0.45))));
      float cr = smoothstep(0.3, 0.7, texture2D(uNoise, q * 0.09 + r).b) + 0.25 * smoothstep(0.3, 0.7, texture2D(uNoise, q * 0.25 + r).b);
      vec3 s = tone * (0.72 + 0.3 * cr) * (0.18 + lit);
      return mix(c, mix(c, s, 0.35 + 0.5 * lit), (1.0 - smoothstep(0.97, 1.02, l)) * uMoons);
    }
    void main(){
      vec3 d = normalize(vD); float h = d.y + 0.08;
      vec3 c = skyBase(d);
      float az = atan(d.x, -d.z);
      if (uStars > 0.01 && h > 0.02) {
        vec2 g = vec2(az * 42.0, d.y * 46.0), id = floor(g), f = fract(g) - 0.5;
        float r = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5);
        vec2 o = vec2(fract(r * 91.7), fract(r * 47.3)) - 0.5;
        float s = (1.0 - smoothstep(0.0, 0.11, length(f - o * 0.7))) * step(0.72, r) * (0.6 + 0.4 * sin(uTime * 2.0 + r * 60.0));
        c += s * uStars * smoothstep(0.05, 0.4, h) * vec3(0.85, 0.95, 1.0);
        // slow curtains of light on the coldest nights
        float cur = texture2D(uNoise, vec2(az * 0.33 + uTime * 0.006, uTime * 0.004)).b;
        float band = smoothstep(0.42, 0.62, cur) * smoothstep(0.1, 0.24, h) * (1.0 - smoothstep(0.3, 0.66, h));
        c += band * smoothstep(0.6, 1.0, uStars) * (0.5 + 0.5 * texture2D(uNoise, vec2(az * 3.1, 0.2)).b) * mix(vec3(0.1, 0.75, 0.6), vec3(0.15, 0.4, 0.85), h * 1.9);
      }
      c = moon(c, d, normalize(vec3(0.44, 0.13, -1.0)), 0.085, vec3(1.0, 0.93, 0.86));
      c = moon(c, d, normalize(vec3(0.61, 0.2, -1.0)), 0.034, vec3(0.72, 0.9, 0.98));
      float sd = acos(clamp(dot(d, uSunDir), -1.0, 1.0));
      if (uSunSize > 0.001) c = mix(c, uSun * 1.1, 1.0 - smoothstep(uSunSize * 0.94, uSunSize, sd));
      // long torn cloud, lit from the sun side
      vec2 cp = d.xz / (max(h, 0.0) + 0.16);
      float n1 = texture2D(uNoise, cp * vec2(0.055, 0.12) + uTime * vec2(0.0012, 0.004)).b;
      float n2 = texture2D(uNoise, cp * vec2(0.16, 0.34) + uTime * vec2(0.003, 0.007)).b;
      float cl = smoothstep(0.5, 0.78, n1 * 0.72 + n2 * 0.34) * smoothstep(0.02, 0.14, h) * uCloud;
      vec3 cc = mix(uMid * 0.75 + uTop * 0.2, uSun, 0.25 + 0.6 * pow(max(dot(d, uSunDir), 0.0), 5.0)) + uFlash * vec3(0.4, 0.6, 0.7) * (0.3 + n2);
      c = mix(c, cc, cl * 0.75);
      // two ranks of hazy hills
      float r1 = ridge(az, 0.16, 0.1) * 0.13 - 0.022, r2 = ridge(az, 0.29, 0.6) * 0.1 - 0.028;
      c = mix(c, mix(uHor, uMid, 0.55), (1.0 - smoothstep(r1 - 0.002, r1 + 0.002, h)) * 0.55);
      c = mix(c, mix(uHor, uMid * 0.8, 0.62), (1.0 - smoothstep(r2 - 0.002, r2 + 0.002, h)) * 0.6);
      c = mix(c, uHor + uSun * 0.12 * pow(max(dot(d, uSunDir), 0.0), 7.0), (1.0 - smoothstep(-0.005, 0.045, h)) * 0.8);
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9, 78.2))) * 43758.5) - 0.5) / 180.0;
      gl_FragColor = vec4(c, 1.0);
    }`,
  });
  const s = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), m);
  s.frustumCulled = false; s.renderOrder = -10;
  return s;
}

export class Ground {
  readonly mesh: THREE.Mesh;
  private u = {
    uGate: { value: 999 }, uKindA: { value: 0 }, uKindB: { value: 0 }, uAmp: { value: new THREE.Vector4() },
    uA0: { value: new THREE.Color() }, uA1: { value: new THREE.Color() }, uA2: { value: new THREE.Color() },
    uB0: { value: new THREE.Color() }, uB1: { value: new THREE.Color() }, uB2: { value: new THREE.Color() },
  };
  constructor() {
    const nx = 40, nz = 84, pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const s = (i / nx) * 2 - 1, t = j / nz;
      pos.push(Math.sign(s) * (Math.abs(s) * 34 + Math.pow(Math.abs(s), 4) * 190), 0, 20 - t * 120 - t * t * 190);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, ...this.u },
      vertexShader: /* glsl */ `${GLSL_COMMON}
      uniform float uGate; uniform vec4 uAmp; varying vec3 vP; varying vec3 vB; varying vec3 vN;
      float dune(float x, float w, float amp){ return amp * smoothstep(8.0, 30.0, abs(x)) * (sin(x * 0.11 + w * 0.043) * 0.6 + sin(x * 0.05 - w * 0.071 + 1.3) * 0.5 + sin(w * 0.19 + x * 0.23) * 0.18 + 0.5); }
      void main(){
        vec3 p = position; float w = uRoad - p.z; float amp = (uGate < -100.0 || -p.z < uGate + 15.0) ? uAmp.x : uAmp.y;
        p.y = dune(p.x, w, amp);
        float ex = dune(p.x + 1.0, w, amp) - p.y, ez = dune(p.x, w + 1.0, amp) - p.y;
        vN = normalize(vec3(-ex, 1.0, ez));
        vP = vec3(p.x, p.y, w); vB = bend(p);
        gl_Position = projectionMatrix * viewMatrix * vec4(vB, 1.0);
      }`,
      fragmentShader: /* glsl */ `${GLSL_COMMON}
      uniform float uGate; uniform int uKindA, uKindB; uniform vec4 uAmp;
      uniform vec3 uA0, uA1, uA2, uB0, uB1, uB2;
      varying vec3 vP; varying vec3 vB; varying vec3 vN;
      void main(){
        bool nxt = uGate > -100.0 && (vP.z - uRoad) > uGate + 1.0;
        int kind = nxt ? uKindB : uKindA; float wet = nxt ? uAmp.w : uAmp.z;
        vec3 a = nxt ? uB0 : uA0, b = nxt ? uB1 : uA1, l = nxt ? uB2 : uA2;
        vec2 p = vP.xz;
        vec4 big = texture2D(uNoise, p * 0.011), mid = texture2D(uNoise, p * 0.05 + 0.3), fine = texture2D(uNoise, p * 0.13 + 0.17);
        vec4 root = texture2D(uNoise, p * 0.024 + mid.b * 0.02);
        float m = big.b * 0.6 + mid.b * 0.5, fw = fwidth(p.x) * 1.2 + 0.001;
        vec3 c = mix(b, a, smoothstep(0.32, 0.72, m)); float shine = 0.0; vec3 glow = vec3(0.0);
        if (kind == 0) { // salt polygons with raised rims
          float cw = fwidth(mid.r) * 1.5, cr = (1.0 - smoothstep(0.03, 0.22 + cw, mid.r)) * (1.0 - smoothstep(0.25, 0.9, cw)), lip = smoothstep(0.16, 0.34, mid.r) * (1.0 - smoothstep(0.34, 0.8, mid.r));
          c = mix(c, a * 1.05, mix(0.5, mid.g, smoothstep(0.08, 0.3, mid.r)) * 0.4); c = mix(c, l, cr * 0.55); c += lip * 0.05; shine = smoothstep(0.42, 0.62, big.b) * (1.0 - cr);
        } else if (kind == 1) { // leaf mould threaded with pale roots
          c = mix(c, b * 0.75, smoothstep(0.35, 0.7, fine.b) * 0.3); c = mix(c, vec3(0.98, 0.78, 0.5), (1.0 - smoothstep(0.02, 0.12 + fwidth(root.r) * 1.5, root.r)) * 0.4); c += (fine.b - 0.5) * 0.05;
        } else if (kind == 2) { // fused glass, facet by facet
          float ew = fwidth(mid.r) * 1.5, e = (1.0 - smoothstep(0.02, 0.1 + ew, mid.r)) * (1.0 - smoothstep(0.2, 0.8, ew)); c = mix(b, a, mix(0.5, mid.g, smoothstep(0.08, 0.3, mid.r))) * (0.7 + 0.6 * big.b);
          glow = l * e * ((0.35 + 0.35 * sin(uTime * 1.3 + big.b * 20.0)) * (0.4 + 0.6 * smoothstep(6.0, 7.4, abs(p.x)))); shine = 0.4 + 0.6 * mix(0.5, mid.g, smoothstep(0.08, 0.3, mid.r));
        } else { // rippled grit and oil
          float rip = sin(p.y * 2.3 + mid.b * 9.0 + p.x * 0.6); c += rip * 0.035 * (1.0 - smoothstep(8.0, 34.0, -vB.z));
          float oil = smoothstep(0.6, 0.66, big.b * 0.55 + mid.b * 0.5); c = mix(c, l * 0.8, oil * 0.75); shine = oil * 3.0;
        }
        // the road: packed, rutted, marked in three lanes
        float ax = abs(p.x), road = 1.0 - smoothstep(6.0, 7.4, ax + (mid.b - 0.5) * 1.6);
        c = mix(c, mix(a, b, 0.62) * (0.84 + 0.16 * fine.b), road * 0.72);
        float lx = abs(mod(p.x + 2.0, 4.0) - 2.0);
        c *= 1.0 - road * 0.13 * (1.0 - smoothstep(0.2, 0.42, abs(lx - 1.4))) * (0.6 + 0.4 * fine.b);
        float dq = fract(p.y / 7.0), dw = clamp(fwidth(p.y) / 7.0 * 1.2, 0.012, 0.3);
        float edge = 1.0 - smoothstep(0.09, 0.09 + fw, abs(ax - 6.05) - 0.05);
        float dash = (1.0 - smoothstep(0.075, 0.075 + fw, abs(ax - 2.0) - 0.05)) * smoothstep(0.0, dw, dq - 0.45) * (1.0 - smoothstep(1.0 - dw, 1.0, dq));
        float mark = max(edge, dash) * (0.55 + 0.45 * fine.b);
        c = mix(c, kind == 0 ? l * 0.8 : mix(vec3(0.96, 0.9, 0.78), l, kind == 2 ? 0.6 : 0.0), mark * 0.82);
        glow += kind == 2 ? l * mark * 0.35 : vec3(0.0);
        vec3 v = normalize(vB - cameraPosition), n = normalize(vN + vec3(mid.b - 0.5, 0.0, big.b - 0.5) * 0.1);
        float key = smoothstep(-0.1, 0.8, dot(n, uKeyDir));
        vec3 lit = mix(uAmbLo, uAmbHi, 0.75) * 0.72 + uKey * key * 0.66 + uFlash * vec3(0.35, 0.45, 0.5) + lamp(vec3(vP.x, vP.y, uRoad - vP.z), n);
        c = c * lit + glow;
        vec3 r = reflect(v, n); r.y = abs(r.y);
        float fr = pow(1.0 - max(-v.y, 0.0), 3.0);
        c = mix(c, skyBase(r), clamp(fr * wet * (0.35 + shine), 0.0, 0.72));
        c += uSun * pow(max(dot(r, uSunDir), 0.0), 60.0) * (0.22 + min(shine, 1.0) * 0.6) * wet;
        gl_FragColor = vec4(mix(c, skyBase(v), fogAmt(length(vB - cameraPosition))), 1.0);
      }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -5;
  }
  update(v: GameView, a: Palette, b: Palette) {
    const u = this.u;
    u.uGate.value = gateAhead(v); u.uKindA.value = IDS.indexOf(v.world); u.uKindB.value = IDS.indexOf(v.nextWorld);
    u.uAmp.value.set(a.dune, b.dune, a.wet, b.wet);
    u.uA0.value.copy(a.gA); u.uA1.value.copy(a.gB); u.uA2.value.copy(a.gLine); u.uB0.value.copy(b.gA); u.uB1.value.copy(b.gB); u.uB2.value.copy(b.gLine);
  }
}
