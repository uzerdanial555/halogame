import * as THREE from 'three';
import type { GameView } from '../contract';
import { GLSL_COMMON, U } from './material';
import { ORDER, type Palette } from './palettes';
import { gateAhead } from './scenery';

export const CHASMS = 8;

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
      float disc = uSunSize > 0.001 ? 1.0 - smoothstep(uSunSize * 0.9, uSunSize, sd) : 0.0; c = mix(c, mix(uSun, vec3(1.0, 0.96, 0.86), 0.3), disc);
      // long torn cloud, lit from the sun side
      vec2 cp = d.xz / (max(h, 0.0) + 0.16);
      float n1 = texture2D(uNoise, cp * vec2(0.055, 0.12) + uTime * vec2(0.0012, 0.004)).b;
      float n2 = texture2D(uNoise, cp * vec2(0.16, 0.34) + uTime * vec2(0.003, 0.007)).b;
      float cl = smoothstep(0.5, 0.78, n1 * 0.72 + n2 * 0.34) * smoothstep(0.02, 0.14, h) * uCloud;
      vec3 cc = mix(uMid * 0.75 + uTop * 0.2, uSun, 0.25 + 0.6 * pow(max(dot(d, uSunDir), 0.0), 5.0)) + uFlash * vec3(0.4, 0.6, 0.7) * (0.3 + n2);
      c = mix(c, cc, cl * (0.75 - 0.6 * disc));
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
    /** splits in the road: left edge, right edge, distance ahead of the near lip, length */ uCh: { value: Array.from({ length: CHASMS }, () => new THREE.Vector4(0, 0, -999, 0)) }, uOpen: { value: new Float32Array(CHASMS) }, uChN: { value: 0 }, uSpeed: { value: 0 },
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
      uniform float uGate; uniform int uKindA, uKindB; uniform vec4 uAmp; varying vec3 vP; varying vec3 vB; varying vec3 vN;
      float dune(float x, float w, float amp){ return amp * smoothstep(8.0, 30.0, abs(x)) * (sin(x * 0.11 + w * 0.043) * 0.6 + sin(x * 0.05 - w * 0.071 + 1.3) * 0.5 + sin(w * 0.19 + x * 0.23) * 0.18 + 0.5); }
      void main(){
        vec3 p = position; float w = uRoad - p.z; float amp = (uGate < -100.0 || -p.z < uGate + 15.0) ? uAmp.x : uAmp.y;
        // the lip of the plateau wanders in and out either side of the road
        float edge = uGate + (texture2D(uNoise, vec2(p.x * 0.006, 0.37)).b - 0.5) * 24.0 * smoothstep(7.0, 40.0, abs(p.x)) * (uKindA == 2 || uKindB == 2 ? 1.0 : 0.0);
        int kind = (uGate < -100.0 || -p.z < edge) ? uKindA : uKindB;
        if (kind == 2) { // the cloud floor, far below
          vec2 q = vec2(p.x, w); float e = 3.0;
          #define PUFF(v) (texture2D(uNoise, (v) * 0.0042 + uTime * 0.0012).b * 15.0 + texture2D(uNoise, (v) * 0.013).b * 7.0)
          float y0 = PUFF(q); p.y = -46.0 + y0; vN = normalize(vec3(-(PUFF(q + vec2(e, 0.0)) - y0) / e, 1.0, (PUFF(q + vec2(0.0, e)) - y0) / e));
        } else {
          p.y = dune(p.x, w, amp); float ex = dune(p.x + 1.0, w, amp) - p.y, ez = dune(p.x, w + 1.0, amp) - p.y; vN = normalize(vec3(-ex, 1.0, ez));
        }
        vP = vec3(p.x, p.y, w); vB = bend(p);
        gl_Position = projectionMatrix * viewMatrix * vec4(vB, 1.0);
      }`,
      fragmentShader: /* glsl */ `${GLSL_COMMON}
      #define CH ${CHASMS}
      uniform vec4 uCh[CH]; uniform float uOpen[CH]; uniform int uChN; uniform float uSpeed; uniform sampler2D uShade; uniform vec4 uShadeAt; uniform float uGate; uniform int uKindA, uKindB; uniform vec4 uAmp;
      uniform vec3 uA0, uA1, uA2, uB0, uB1, uB2;
      varying vec3 vP; varying vec3 vB; varying vec3 vN;
      void main(){
        bool nxt = uGate > -100.0 && (vP.z - uRoad) > uGate + 1.0 + (texture2D(uNoise, vec2(vP.x * 0.006, 0.37)).b - 0.5) * 24.0 * smoothstep(7.0, 40.0, abs(vP.x)) * (uKindA == 2 || uKindB == 2 ? 1.0 : 0.0);
        int kind = nxt ? uKindB : uKindA; float wet = nxt ? uAmp.w : uAmp.z;
        vec3 a = nxt ? uB0 : uA0, b = nxt ? uB1 : uA1, l = nxt ? uB2 : uA2;
        vec2 p = vP.xz;
        vec4 big = texture2D(uNoise, p * 0.011), mid = texture2D(uNoise, p * 0.05 + 0.3), fine = texture2D(uNoise, p * 0.13 + 0.17);
                float m = big.b * 0.6 + mid.b * 0.5, fw = fwidth(p.x) * 1.2 + 0.001;
        vec3 c = mix(b, a, smoothstep(0.32, 0.72, m)); float shine = 0.0; vec3 glow = vec3(0.0);
        float ahead = vP.z - uRoad;
        if (kind == 2 || vP.y < -2.5) { // cloud, or the broken cliff that joins it to the road
          vec3 v = normalize(vB - cameraPosition), n = normalize(vN); float cliff = kind == 2 ? 0.0 : 1.0; if (kind == 2 && vP.y > -20.0) cliff = 1.0;
          float lit = smoothstep(-0.4, 0.9, dot(n, uKeyDir) + (mid.b - 0.5) * 0.5); vec3 cl = mix(b, a, lit) * mix(vec3(0.94), uKey, 0.25) + uSun * 0.14 * pow(max(dot(v, uSunDir), 0.0), 6.0);
          vec2 rq = vec2(vP.x * 0.021, vP.y * 0.034); vec4 r0 = texture2D(uNoise, rq), r1 = texture2D(uNoise, rq * vec2(3.1, 1.3) + 0.2);
          vec3 rock = mix(vec3(0.3, 0.27, 0.26), vec3(0.74, 0.66, 0.58), smoothstep(0.3, 0.7, r0.b * 0.6 + r1.b * 0.4)) * (0.9 + 0.1 * smoothstep(0.02, 0.2, r1.r)) * (0.85 + 0.3 * step(0.5, fract(vP.y * 0.16 + r0.b * 1.6))) * (mix(uAmbLo, uAmbHi, 0.6) * 0.7 + uKey * 0.35);
          cliff *= smoothstep(-24.0 + (r0.b - 0.5) * 14.0, -7.0, vP.y);
          gl_FragColor = vec4(mix(mix(cl, rock, cliff), skyBase(v), fogAmt(length(vB - cameraPosition)) * 0.92), 1.0); return;
        }
        // splits: nothing is drawn where the road has gone
        float pale = 0.0, hot = 0.0, scorch = 0.0;
        for (int i = 0; i < CH; i++) {
          if (i >= uChN) break; vec4 ch = uCh[i]; float o = uOpen[i], rag = (fine.b - 0.5) * 0.5 + (mid.b - 0.5) * 0.35;
          float dx = max(ch.x - p.x, p.x - ch.y), dz = max(ch.z - ahead, ahead - ch.z - ch.w), dd = max(dx, dz);
          if (o > 0.12 && dd + max(rag, -0.12) * (1.0 - smoothstep(0.0, 0.5, -dd)) < -0.02 && dd < 0.0 - (1.0 - smoothstep(0.12, 0.5, o)) * 0.9) discard;
          float near = 1.0 - smoothstep(0.0, 2.6, max(dd, 0.0)); scorch = max(scorch, near * 0.75);
          float web = (1.0 - smoothstep(0.02, 0.05 + 0.12 * o + fwidth(mid.r), mid.r)) * (1.0 - smoothstep(-0.2, 3.5 + 2.5 * o, dd)); hot = max(hot, web * smoothstep(0.0, 0.1, o + 0.02));
          if (dx < 0.0) pale = max(pale, (1.0 - smoothstep(0.32, 0.42, abs(ch.z - ahead - 0.36))) * smoothstep(0.05, 0.3, o));
        }
        if (kind == 0) { // cracked seabed
          float cw = fwidth(mid.r) * 1.5, cr = (1.0 - smoothstep(0.03, 0.2 + cw, mid.r)) * (1.0 - smoothstep(0.25, 0.9, cw)), lip = smoothstep(0.16, 0.34, mid.r) * (1.0 - smoothstep(0.34, 0.8, mid.r));
          c = mix(c, a * 1.05, mix(0.5, mid.g, smoothstep(0.08, 0.3, mid.r)) * 0.4); c = mix(c, l, cr * 0.5); c += lip * 0.04; c *= 0.9 + 0.2 * fine.b; shine = smoothstep(0.5, 0.66, big.b) * (1.0 - cr) * 0.5;
        } else if (kind == 1) { // red canyon dirt, stones and drift
          c = mix(c, b * 0.72, smoothstep(0.48, 0.66, fine.b) * 0.45); c = mix(c, a * 1.12, smoothstep(0.55, 0.75, mid.b) * 0.4); float st = smoothstep(0.7, 0.8, mid.g) * smoothstep(0.24, 0.4, mid.r); c = mix(c, a * 0.8 + 0.06, st * 0.4);
        } else if (kind == 3) { // wet airfield concrete, slab by slab
          vec2 sl = abs(fract(p / vec2(7.0, 9.0) + 0.5) - 0.5) * vec2(7.0, 9.0); float jt = 1.0 - smoothstep(0.05, 0.05 + fw * 2.0, min(sl.x, sl.y)); c = mix(b, a, 0.35 + 0.65 * big.b); c *= 0.86 + 0.24 * fine.b; c *= 1.0 - jt * 0.45; float pud = smoothstep(0.5, 0.6, big.b * 0.6 + mid.b * 0.45); c *= 1.0 - pud * 0.4; shine = 0.25 + pud * 1.1;
        } else { // churned mud, craters, standing oil
          c = mix(c, b * 0.7, smoothstep(0.45, 0.62, fine.b) * 0.5); float cra = smoothstep(0.72, 0.86, mid.g) * smoothstep(0.02, 0.5, mid.r); c *= 1.0 - cra * 0.4; float oil = smoothstep(0.62, 0.68, big.b * 0.55 + mid.b * 0.5); c = mix(c, l * 0.85, oil * 0.7); shine = oil * 1.6;
        }
        // the road: worn military tarmac with dirt creeping in from the shoulders, patches and tyre tracks
        float ax = abs(p.x), eat = (mid.b - 0.5) * 1.9 + (fine.b - 0.5) * 0.9, road = 1.0 - smoothstep(6.3, 7.1, ax + eat);
        float grit = smoothstep(0.52, 0.7, mid.b * 0.55 + fine.b * 0.3 + big.b * 0.2) * (kind == 3 ? 0.2 : 0.75);
        vec2 stretch = vec2(1.0, 1.0 / (1.0 + uSpeed * 3.0)); vec4 grain = texture2D(uNoise, p * stretch * 0.37);
        vec3 tar = mix(vec3(0.235, 0.232, 0.226), vec3(0.34, 0.33, 0.31), big.b) * (0.84 + 0.32 * grain.b); float patchy = step(0.8, mid.g) * smoothstep(0.06, 0.1, mid.r); tar *= 1.0 - patchy * 0.18;
        float crk = (1.0 - smoothstep(0.015, 0.05 + fwidth(mid.r), mid.r)) * smoothstep(0.42, 0.6, big.b); tar *= 1.0 - crk * 0.5;
        if (kind == 3) tar *= 0.8; c = mix(c, mix(tar, c * 0.85, grit), road); shine = mix(shine, kind == 3 ? 0.55 + smoothstep(0.52, 0.62, big.b * 0.6 + mid.b * 0.45) : 0.05, road);
        // no paint: just the ruts of everything that has wandered down here before, and a broken gravel verge
        for (int i = 0; i < 3; i++) { float fi = float(i), cx = sin(p.y * (0.017 + fi * 0.006) + fi * 2.1) * (1.6 + fi * 0.7) + sin(p.y * 0.041 + fi * 4.0) * 0.6; c *= 1.0 - road * (0.2 - fi * 0.04) * (1.0 - smoothstep(0.12, 0.4, abs(abs(p.x - cx) - 0.97))) * (0.4 + 0.8 * grain.b); }
        float verge = smoothstep(5.9, 6.5, ax + eat * 0.4) * (1.0 - smoothstep(7.4, 9.2, ax + eat)), peb = smoothstep(0.35, 0.8, texture2D(uNoise, p * 0.9).a * 0.6 + grain.a * 0.5); c = mix(c, mix(a, vec3(0.6, 0.55, 0.47), 0.45) * (0.72 + 0.5 * peb), verge * 0.62);
        c = mix(c, vec3(0.09, 0.07, 0.06), scorch * 0.7); c = mix(c, vec3(1.0, 0.9, 0.62), pale); glow += pale * vec3(0.5, 0.36, 0.14) + hot * vec3(1.6, 0.52, 0.1) * (0.8 + 0.2 * sin(uTime * 9.0 + p.y));
        vec3 v = normalize(vB - cameraPosition), n = normalize(vN + vec3(mid.b - 0.5, 0.0, big.b - 0.5) * 0.1);
        float key = smoothstep(-0.1, 0.8, dot(n, uKeyDir));
        vec3 lit = mix(uAmbLo, uAmbHi, 0.75) * 0.72 + uKey * key * 0.72 + uFlash * vec3(0.35, 0.45, 0.5) + lamp(vec3(vP.x, vP.y, uRoad - vP.z), n);
        if (uShadeAt.w > 0.0) { vec2 sp = (vec2(vP.x, uRoad - vP.z) - uShadeAt.xy) / uShadeAt.z * 0.5 + 0.5; if (all(greaterThan(sp, vec2(0.0))) && all(lessThan(sp, vec2(1.0)))) { float sh = 0.0; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) sh += texture2D(uShade, sp + vec2(float(i), float(j)) * 0.011, 1.2).r; lit = mix(lit, mix(uAmbLo, uAmbHi, 0.75) * 0.5, sh / 9.0 * uShadeAt.w * 0.85); } }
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
  /** Tell the road where it has split. Edges come straight from the sim. */
  split(i: number, x0: number, x1: number, z: number, len: number, open: number) { this.u.uCh.value[i]!.set(x0, x1, z, len); this.u.uOpen.value[i] = open; this.u.uChN.value = i + 1; }
  clear() { this.u.uChN.value = 0; }
  update(v: GameView, a: Palette, b: Palette, rush: number) {
    const u = this.u; u.uSpeed.value = rush;
    u.uGate.value = gateAhead(v); u.uKindA.value = ORDER.indexOf(v.world); u.uKindB.value = ORDER.indexOf(v.nextWorld);
    u.uAmp.value.set(a.dune, b.dune, a.wet, b.wet);
    u.uA0.value.copy(a.gA); u.uA1.value.copy(a.gB); u.uA2.value.copy(a.gLine); u.uB0.value.copy(b.gA); u.uB1.value.copy(b.gB); u.uB2.value.copy(b.gLine);
  }
}
