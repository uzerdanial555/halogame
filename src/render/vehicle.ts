import * as THREE from 'three';
import type { GameView } from '../contract';
import { makeMaterial, Pool, U } from './material';
import { arm, body, DECK, GUN, gunBarrels, gunBody, gunYoke, harpoon, helm, HELM, round, SEAT, sidePlate, strut, wheel, WHEEL_R, WHEEL_X, WHEEL_Z } from './vehicleModels';
import { BRAM, bramBody, bramHead, JUNO, junoBody, junoHead, sleeve } from './soldierModels';
import { BIT, S, type Fx } from './fx';
import { TEAL } from './palettes';

/** Damped spring: everything soft on the truck hangs off one of these. */
export class Spring {
  x = 0; v = 0;
  constructor(private k: number, private c: number) {}
  step(target: number, dt: number) {
    const n = dt > 0.02 ? Math.ceil(dt / 0.012) : 1, h = dt / n;
    for (let i = 0; i < n; i++) { this.v += ((target - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; }
    return this.x;
  }
}
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const bumpAt = (w: number) => Math.sin(w * 1.9) * 0.035 + Math.sin(w * 0.83 + 1) * 0.045 + Math.max(0, Math.sin(w * 0.37)) * 0.05;

const NODES = 8, LINKS = 17, WHEELS = WHEEL_Z.length * 2;
/** where Bram stands on the turning gun deck: just left of the grips, so the gun shows past the shoulder */
const STAND = [-0.2, DECK + 0.1, 0.56] as const;

/** The truck and its two-person crew: suspension, gun, bodies, scarf, shield and damage. */
export class Vehicle {
  readonly root = new THREE.Group(); readonly world = new THREE.Group();
  private body = new THREE.Group(); private mat = makeMaterial({ rim: 0.55, shine: 0.16 }); private hot = makeMaterial({ rim: 0.5, shine: 0.3 }); private skin = makeMaterial({ rim: 0.6, shine: 0.04 });
  private wheels: Pool; private arms: Pool; private struts: Pool;
  private plates: THREE.Mesh[] = []; private plateGone = [0, 0];
  private juno = new THREE.Group(); private jHead: THREE.Mesh; private jArms: THREE.Mesh[]; private helm: THREE.Mesh; private belt: Pool; private fed = 0;
  private turret = new THREE.Group(); private cradle = new THREE.Group(); private barrels: THREE.Mesh; private bram = new THREE.Group(); private bHead: THREE.Mesh; private bArms: THREE.Mesh[]; private spare: THREE.Mesh;
  private roll = new Spring(130, 11); private pitch = new Spring(120, 10); private heave = new Spring(190, 13); private squash = new Spring(260, 15);
  private yaw = new Spring(140, 15); private lean = new Spring(95, 9); private nod = new Spring(120, 9); private recoil = new Spring(420, 22); private flinch = new Spring(110, 9); private rock = new Spring(240, 15);
  private spin = 0; private spinV = 0; private wheelA = 0; private lastX = 0; private vx = 0; private lastHull = 3; private reload = 9; private cheer = 9; private over = 0; private smoke = 0; private wake = 0;
  private scarf: Float32Array; private scarfV: Float32Array; private scarfGeo: THREE.BufferGeometry;
  private shieldMat: THREE.ShaderMaterial; private shieldMesh: THREE.Mesh; private shieldK = 0;
  readonly muzzle = new THREE.Vector3(0, 3, 0);
  private tmp = new THREE.Vector3();
  /** set on the title screen, where nobody is firing */
  calm = false;

  constructor() {
    const M = (g: THREE.BufferGeometry, parent: THREE.Object3D, mat = this.mat) => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; parent.add(m); return m; };
    this.root.add(this.body);
    M(body(), this.body);
    for (const s of [-1, 1]) { const p = M(sidePlate(s), this.body); p.position.set(s * 1.0, 1.42, -0.02); this.plates.push(p); }
    this.wheels = new Pool(wheel(), this.mat, WHEELS); this.arms = new Pool(arm(), this.mat, WHEELS); this.struts = new Pool(strut(), this.mat, WHEELS);
    this.root.add(this.wheels.mesh, this.arms.mesh, this.struts.mesh);

    this.juno.position.set(...SEAT); this.body.add(this.juno);
    M(junoBody(), this.juno, this.skin); this.jHead = M(junoHead(), this.juno, this.skin); this.jHead.position.y = JUNO.neck;
    this.jArms = [-1, 1].map((s) => { const a = M(sleeve('juno', s), this.juno, this.skin); a.position.set(s * JUNO.shoulder[0], JUNO.shoulder[1], JUNO.shoulder[2]); return a; });
    this.helm = M(helm(), this.body); this.helm.position.set(...HELM);

    this.turret.position.set(0, 0, GUN.z); this.body.add(this.turret); M(gunYoke(), this.turret);
    this.cradle.position.set(0, GUN.y, GUN.back); this.turret.add(this.cradle); M(gunBody(), this.cradle);
    this.barrels = M(gunBarrels(), this.cradle, this.hot); this.barrels.position.z = -0.35;
    this.belt = new Pool(round(), this.mat, LINKS); this.cradle.add(this.belt.mesh);
    this.spare = M(harpoon(), this.cradle); this.spare.position.set(-0.24, 0.22, -0.4);
    this.bram.position.set(...STAND); this.turret.add(this.bram); M(bramBody(), this.bram, this.skin);
    this.bHead = M(bramHead(), this.bram, this.skin); this.bHead.position.y = BRAM.neck;
    this.bArms = [-1, 1].map((s) => { const a = M(sleeve('bram', s), this.bram, this.skin); a.position.set(s * BRAM.shoulder[0], BRAM.shoulder[1], BRAM.shoulder[2]); return a; });

    // scarf: a chain of points trailing in world space, drawn as a folded ribbon
    this.scarf = new Float32Array(NODES * 3); this.scarfV = new Float32Array(NODES * 3);
    const verts = (NODES - 1) * 12, g = this.scarfGeo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const nor = new Float32Array(verts * 3), col = new Float32Array(verts * 4);
    for (let i = 0; i < verts; i++) {
      const seg = Math.floor(i / 12), back = i % 12 >= 6, c = seg % 3 === 2 ? [0.97, 0.91, 0.79] : [0.83, 0.36, 0.18], k = back ? 0.86 : 1;
      nor[i * 3 + 1] = back ? -0.6 : 0.8; nor[i * 3 + 2] = back ? -0.2 : 0.6; col[i * 4] = c[0]! * k; col[i * 4 + 1] = c[1]! * k; col[i * 4 + 2] = c[2]! * k; col[i * 4 + 3] = 0.06;
    }
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
    g.setAttribute('aPivot', new THREE.BufferAttribute(new Float32Array(verts * 4), 4)); g.setAttribute('aAnim', new THREE.BufferAttribute(new Float32Array(verts * 2), 2));
    M(g, this.world);

    // shield: a faceted keel of light with ribs, not a bubble; ripples run out from wherever it is struck
    this.shieldMat = new THREE.ShaderMaterial({
      uniforms: { ...U, uK: { value: 0 }, uHit: { value: new THREE.Vector4(0, 0, -3, 9) }, uLeft: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uK; varying vec3 vO; varying vec3 vN; varying vec3 vV; void main(){ vO = position; vec3 p = position * mix(0.55, 1.0, uK); vec4 w = modelMatrix * vec4(p, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `uniform float uTime, uK, uLeft; uniform vec4 uHit; varying vec3 vO; varying vec3 vN; varying vec3 vV;
      void main(){
        float f = pow(1.0 - abs(dot(vN, vV)), 1.6);
        float rib = smoothstep(0.42, 0.5, abs(fract(vO.z * 0.62 + abs(vO.x) * 0.35 - uTime * 0.9) - 0.5));
        float d = distance(vO, uHit.xyz), w = uHit.w * 9.0;
        float rip = (1.0 - smoothstep(0.0, 0.7, abs(d - w))) * exp(-uHit.w * 3.0) * 1.8;
        float blink = uLeft < 0.7 ? 0.55 + 0.45 * sin(uTime * 34.0) : 1.0;
        vec3 c = mix(vec3(0.12, 0.8, 0.7), vec3(0.95, 1.0, 0.92), clamp(rip + rib * 0.35, 0.0, 1.0));
        gl_FragColor = vec4(c, (0.05 + f * 0.5 + rib * 0.22 + rip) * uK * blink * smoothstep(-0.2, 0.7, vO.y + 0.4)); }`,
    });
    const k = new THREE.CylinderGeometry(2.3, 2.6, 6.2, 14, 8, true, Math.PI / 2 - 0.25, Math.PI + 0.5); k.rotateX(-Math.PI / 2);
    const kp = k.getAttribute('position');
    for (let i = 0; i < kp.count; i++) { const z = kp.getZ(i), t = clamp((-z - 0.8) / 2.6, 0, 1), q = 1 - t * t * 0.86; kp.setXYZ(i, kp.getX(i) * q, Math.abs(kp.getY(i)) * (0.95 + 0.4 * q) * (1 - t * 0.35) + (1 - q) * 0.6, z - t * 0.9); }
    k.computeVertexNormals();
    this.shieldMesh = new THREE.Mesh(k, this.shieldMat); this.shieldMesh.position.y = 0.35; this.shieldMesh.frustumCulled = false; this.shieldMesh.renderOrder = 9; this.root.add(this.shieldMesh);
    this.reset();
  }

  reset() {
    this.over = 0; this.lastHull = 3; this.plateGone = [0, 0]; this.lastX = 0; this.vx = 0; this.reload = 9; this.cheer = 9;
    for (const s of [this.roll, this.pitch, this.heave, this.squash, this.yaw, this.lean, this.nod, this.recoil, this.flinch, this.rock]) { s.x = 0; s.v = 0; }
    for (let i = 0; i < NODES; i++) { this.scarf[i * 3] = 0; this.scarf[i * 3 + 1] = 3; this.scarf[i * 3 + 2] = 0.3 + i * 0.12; } this.scarfV.fill(0);
  }

  // reactions
  onJump() { this.squash.v += 3.2; this.pitch.v += 1.6; this.nod.v -= 3; }
  onLand(fx: Fx, dust: number) { this.squash.v -= 4.6; this.heave.v -= 3.4; this.pitch.v -= 1.5; this.nod.v += 5; for (const z of WHEEL_Z) for (const s of [-1, 1]) fx.dust(2, this.root.position.x + s * 1.4, 0.25, z, dust, 1.2, 2.6, 0.5); }
  onHit(fx: Fx, dust: number) { this.flinch.v += 9; this.roll.v += (Math.random() < 0.5 ? -1 : 1) * 5; this.pitch.v -= 3; this.heave.v += 3; fx.sparks(16, this.root.position.x, 1.4, -2, 0xffc36a, 11, 0.2); fx.dust(4, this.root.position.x, 0.8, -2, dust, 1.6, 3); }
  onHarpoon(fx: Fx) { this.recoil.v += 14; this.rock.v += 7; this.pitch.v += 1.3; this.reload = 0; const m = this.muzzle; fx.emit(S.ring, m.x, m.y, m.z, 0, 0, -3, 0.3, 0.3, 1.7, 0xbffff2, 0.9, 1, 0); fx.dust(3, m.x, m.y, m.z + 0.6, 0xe8e0d0, 0.8, 1.6, 0.5); }
  onShot(fx: Fx) { this.recoil.v += 4.2; this.rock.v += 1.5; const m = this.muzzle; fx.emit(S.star, m.x, m.y, m.z, 0, 0, 0, 0.05, rndf(0.75, 1.15), 0.5, 0xffd98a, 1, 1, 0); fx.emit(S.shard, m.x + 0.3, m.y - 0.1, m.z + 1.4, rndf(2, 4), rndf(2, 4), 1, 0.4, 0.06, 0.06, 0xffc23a, 1, 0, 0.3, 14, 0, 1, 14); const l = U.uLamp.value; if (l.w < 0.8) l.set(m.x, m.y, m.z, 0.8); }
  onBossDown() { this.cheer = 0; }
  onShieldHit(x: number, y: number, z: number) { const h = this.shieldMat.uniforms.uHit!.value as THREE.Vector4; h.set(clamp(x - this.root.position.x, -2.4, 2.4), clamp(y, 0.4, 2.2), clamp(z, -3.2, 2.6), 0); }

  /** `t` is animation time (may be slowed); `dt` real. `roll` is road speed as drawn. */
  update(v: GameView, dt: number, slow: number, dist: number, speed: number, fx: Fx, dust: number, amount: number) {
    const s = v.skiff, air = s.y > 0.02, h = dt * slow;
    const raw = dt > 0 ? (s.x - this.lastX) / dt : 0; this.lastX = s.x; this.vx += (clamp(raw, -40, 40) - this.vx) * Math.min(1, dt * 22);
    if (v.over) this.over += dt; else this.over = 0;
    const down = clamp(this.over * 1.6, 0, 1);

    // chassis
    const ro = this.roll.step(this.vx * 0.0095 * amount + down * 0.17, h), pi = this.pitch.step(clamp(s.vy * 0.022, -0.26, 0.26) + (air ? 0 : -v.speed * 0.0006) - down * 0.1, h);
    const he = this.heave.step(air ? 0 : (bumpAt(dist + 1.5) + bumpAt(dist - 1.5)) * 0.5 - down * 0.24, h), sq = clamp(this.squash.step(0, h), -0.22, 0.2);
    const ya = this.yaw.step(-this.vx * 0.0145, h);
    this.root.position.set(s.x, s.y, 0); this.root.rotation.y = ya;
    this.body.position.y = he + sq * 0.5; this.body.rotation.set(pi, 0, ro); this.body.scale.set(1 - sq * 0.35, 1 + sq, 1 - sq * 0.2);

    // four tyres, each on its own long arm and coil
    this.wheelA -= speed * dt / WHEEL_R; this.wheels.begin(); this.arms.begin(); this.struts.begin();
    for (let i = 0; i < WHEELS; i++) {
      const side = i % 2 ? 1 : -1, front = i < 2, z = WHEEL_Z[i >> 1]!, w = dist - z;
      const droop = air ? -0.36 * clamp(s.y * 1.4, 0, 1) : 0, bump = air ? 0 : bumpAt(w * 1.3 + side * 1.7) * 1.7 + Math.max(0, -this.squash.x) * 0.16;
      const y = WHEEL_R + droop + bump, x = side * (WHEEL_X + droop * 0.22 + (down && i === 1 ? down * 0.3 : 0)), steer = front ? -this.vx * 0.036 : 0, lean = (down && i === 1 ? down * 0.45 : 0);
      this.wheels.put(x, y, z, steer, this.wheelA + i, lean);
      const hx = side * 0.5, hy = 0.78 + he + ro * hx - pi * z, dx = x - side * 0.12 - hx, dy = y - hy;
      this.arms.put(hx, hy, z, side < 0 ? Math.PI : 0, 0, Math.atan2(dy, Math.abs(dx)), Math.hypot(dx, dy), 1, 1);
      const lz = z + (front ? 0.3 : -0.3), bx = hx + dx * 0.78, by = hy + dy * 0.78, tx = side * 0.86 - bx, ty = 1.36 + he + ro * hx - pi * z - by;
      this.struts.put(bx, by, lz, 0, 0, Math.atan2(-tx, ty), 1, Math.max(0.3, Math.hypot(tx, ty)), 1);
    }
    this.wheels.end(); this.arms.end(); this.struts.end();

    // dust rooster-tails
    this.wake += speed * dt * fx.density;
    if (!air) while (this.wake > 2.1) {
      this.wake -= 2.1; const side = Math.random() < 0.5 ? -1 : 1, slide = Math.abs(this.vx) > 6;
      fx.emit(S.puff, s.x + side * 1.25, 0.18, 2.0, side * rndf(0.4, 1.6) - this.vx * 0.12, rndf(0.7, 1.7), rndf(-3, 0), rndf(0.4, 0.8), 0.22, slide ? 1.5 : 0.95, dust, slide ? 0.6 : 0.42, 0, 0.62, 0, 1.2, 1, rndf(-2, 2));
      if (Math.random() < 0.4) fx.emit(S.shard, s.x + side * 1.25, 0.15, 1.9, side * rndf(0.5, 2.5), rndf(2, 4.5), 0, 0.5, 0.05, 0.03, dust, 0.9, 0, 0.7, 13, 0, 1, 9);
    } else this.wake = 0;

    // hull damage: plates tear away, then smoke, then fire
    if (v.hull !== this.lastHull) {
      for (let i = 0; i < 2; i++) { const lost = v.hull <= 1 + (1 - i) ? 1 : 0; if (lost && !this.plateGone[i]) { const sd = i ? 1 : -1; fx.chunk(BIT.plate, s.x + sd * 1.15, s.y + 1.3, -0.2, sd * 5, 6, 4, 1.25, 2, 0.3); fx.chunk(BIT.plank, s.x + sd * 1.1, s.y + 1.3, 0.2, sd * 3, 7, 3, 0.7, 2, 0.3); } this.plateGone[i] = lost; }
      this.lastHull = v.hull;
    }
    this.plates.forEach((p, i) => { p.visible = !this.plateGone[i]; p.rotation.z = Math.sin(dist * 2.3 + i) * 0.018; });
    if (v.hull < 3) {
      this.smoke += dt * (v.hull <= 0 ? 26 : v.hull === 1 ? 17 : 6) * fx.density;
      while (this.smoke > 1) {
        this.smoke--; const sx = s.x + rndf(-0.3, 0.3);
        fx.emit(S.puff, sx, s.y + 1.75, -1.7, rndf(-0.4, 0.4), rndf(1.6, 2.8), 1.5, rndf(0.5, 1.0), 0.18, v.hull === 2 ? 0.6 : 0.95, v.hull === 2 ? 0x9a929a : 0x3a343c, 0.5, 0, v.over ? 0.1 : 0.3, 0, 0.6, 1, rndf(-2, 2));
        if (v.hull <= 1) { if (Math.random() < 0.5) fx.emit(S.puff, sx, s.y + 1.65, -1.7, 0, 1.6, 0.6, 0.3, 0.34, 0.08, 0xff8a2a, 0.95, 0.7, 0.05); if (Math.random() < 0.3) fx.sparks(2, s.x + (Math.random() < 0.5 ? -1 : 1), s.y + 1, 0.6, 0xffd27a, 5, 0.3); }
      }
    }

    // Juno: leans into the turn, works the wheel hand over hand, braces on landing, ducks when hit
    const le = this.lean.step(clamp(-this.vx * 0.022, -0.36, 0.36), h), no = this.nod.step(down * 0.8, h), fl = this.flinch.step(0, h), t = U.uTime.value;
    const glee = this.cheer < 2.6 ? Math.abs(Math.sin(this.cheer * 9)) * (1 - this.cheer / 2.6) : 0; this.cheer += dt;
    this.juno.rotation.set(clamp(no * -0.16 - Math.abs(fl) * 0.22 + pi * -0.5 - 0.04, -0.6, 0.4), le * 0.3, le); this.juno.position.y = SEAT[1] - Math.abs(fl) * 0.04 - Math.max(0, no) * 0.03 + glee * 0.09;
    this.jHead.rotation.set(no * -0.3 - down * 0.35 + Math.sin(t * 2.3) * 0.02, -this.vx * 0.024 + Math.sin(t * 0.7) * 0.07 * (1 - down), -le * 0.7);
    const turn = clamp(-this.vx * 0.075, -1.1, 1.1); this.helm.rotation.set(-0.42, 0, turn);
    for (let i = 0; i < 2; i++) {
      const sd = i ? 1 : -1, a = (i ? 0.35 : Math.PI - 0.35) + turn * 0.8, hx = Math.cos(a) * 0.2, hy = Math.sin(a) * 0.2, p = this.jArms[i]!;
      if (i === 0 && this.cheer < 2.2) this.tmp.set(sd * 0.42, 1.02 + glee * 0.2, -0.12); // one fist up for a big kill
      else this.tmp.set(HELM[0] + hx, HELM[1] + hy * 0.91, HELM[2] + hy * 0.41 + 0.03).sub(this.juno.position);
      this.reach(p, this.tmp.x, this.tmp.y - down * 0.12, this.tmp.z, JUNO.arm);
    }

    // gun: ring turns, cluster spins up and glows, belt climbs out of its box, whole mount kicks
    const g = v.gun, rc = clamp(this.recoil.step(0, h), -0.1, 0.4);
    this.turret.rotation.y = -g.yaw - ya; this.cradle.rotation.x = clamp(g.pitch, -0.3, 1.1) + (g.locked ? -0.12 : 0) - down * 0.3; this.cradle.position.z = GUN.back + rc * 0.5;
    this.spinV += ((g.firing ? 34 : 0) - this.spinV) * Math.min(1, dt * (g.firing ? 14 : 2.2)); this.spin += this.spinV * h; this.barrels.rotation.z = this.spin;
    this.fed = (this.fed + this.spinV * h * 0.3) % 1; this.belt.begin();
    for (let i = 0; i < LINKS; i++) { // a sagging loop from the box lid, up and into the receiver
      const k = (i + this.fed) / LINKS, q = 1 - k, sag = Math.sin(t * 13 + i) * 0.006 * Math.min(1, this.spinV / 20);
      const x = q * q * 0.36 + 2 * q * k * 0.5 + k * k * 0.13, y = q * q * -0.52 + 2 * q * k * 0.16 + k * k * 0.07 + sag, tilt = Math.atan2(2 * q * 0.68 - 2 * k * 0.09, 2 * q * 0.14 - 2 * k * 0.37);
      this.belt.put(x, y, 0.1, 0, 0, tilt, 1.15);
    }
    this.belt.end();
    const heat = g.locked ? 1 : g.heat, u = this.hot.uniforms; (u.uHeat!.value as THREE.Color).setRGB(heat * heat * 1.0, heat * heat * 0.33, heat * heat * 0.06);
    this.root.updateMatrixWorld(true); this.muzzle.set(0, 0, -GUN.reach).applyMatrix4(this.cradle.matrixWorld);
    if (heat > 0.72 && Math.random() < dt * 22) fx.emit(S.puff, this.muzzle.x, this.muzzle.y + 0.1, this.muzzle.z + 0.7, 0, 2, 1.6, 0.6, 0.12, 0.6, 0xe6dcd0, 0.42, 0, 0.1, 0, 1);

    // Bram: rides the ring, rocks with the recoil, loads the next harpoon by hand
    const rk = clamp(this.rock.step(0, h), -0.3, 0.5); this.reload += dt; const r = this.reload;
    this.bram.position.z = STAND[2] + rk * 0.1; this.bram.position.y = STAND[1] - Math.abs(fl) * 0.05 - down * 0.1 + glee * 0.08;
    this.bram.rotation.set(rk * 0.22 - down * 0.32 - Math.abs(fl) * 0.16 - 0.05, -0.1 + (r < 1 ? Math.sin(r * Math.PI) * 0.35 : 0), le * 0.5 + Math.sin(t * 11) * 0.01 * (g.firing ? 2 : 1));
    this.bHead.rotation.set(g.pitch * 0.45 - rk * 0.2 - down * 0.45, 0.1 + Math.sin(t * 0.9) * 0.06, -le * 0.4);
    const loading = r > 0.12 && r < 1.05, q = clamp((r - 0.12) / 0.93, 0, 1);
    this.spare.visible = v.harpoons > 0 && (r >= 1.05 || q > 0.35);
    this.spare.position.set(-0.24, 0.22 - (loading ? (1 - q) * 0.45 : 0), -0.4 + (loading ? (1 - q) * 0.7 : 0));
    const grip = this.tmp;
    for (let i = 0; i < 2; i++) {
      const sd = i ? 1 : -1; grip.set(sd * 0.15, -0.04, 0.5).applyEuler(this.cradle.rotation).add(this.cradle.position).sub(this.bram.position);
      if (i === 0 && this.cheer < 2.4) grip.set(-0.5, 2.15 + glee * 0.22, -0.1);
      else if (i === 0 && loading) grip.set(-0.36 - Math.sin(q * 3.14) * 0.14, 0.95 + q * 0.62, -0.1 - q * 0.45);
      this.reach(this.bArms[i]!, grip.x, grip.y, grip.z, BRAM.arm);
    }
    this.ribbon(h, speed, down);

    // shield and mercy
    const on = s.shield > 0; this.shieldK += ((on ? 1 : 0) - this.shieldK) * Math.min(1, dt * (on ? 16 : 9));
    this.shieldMesh.visible = this.shieldK > 0.02; this.shieldMat.uniforms.uK!.value = this.shieldK; this.shieldMat.uniforms.uLeft!.value = s.shield; (this.shieldMat.uniforms.uHit!.value as THREE.Vector4).w += dt;
    const blink = s.mercy > 0 && !v.over ? (Math.sin(t * 38) > 0 ? 0.5 : 0) : 0; (this.mat.uniforms.uFx!.value as THREE.Vector4).x = blink; (this.skin.uniforms.uFx!.value as THREE.Vector4).x = blink; (u.uFx!.value as THREE.Vector4).x = blink;

    if (v.power.overdrive > 0) fx.now(S.glow, this.muzzle.x, this.muzzle.y, this.muzzle.z, 0.8 + Math.sin(t * 30) * 0.15, 0xffb23a, 0.7);
    if (v.power.magnet > 0) fx.now(S.flatRing, s.x, 0.15, 0, 2.2 + (t * 1.5 % 1) * 3.2, TEAL, 0.5 * (1 - t * 1.5 % 1));
    if (v.power.doubleJump > 0) for (let i = 0; i < 6; i += 5) fx.now(S.chevron, s.x + (i ? 1.2 : -1.2), s.y + 0.35, 2.3, 0.3, TEAL, 0.7);
    for (let sd = -1; sd <= 1; sd += 2) { const l = this.tmp.set(sd * 0.82, 1.02, 2.3).applyMatrix4(this.body.matrixWorld); fx.now(S.glow, l.x, l.y, l.z, 0.2 + v.speed * 0.002, 0xff8a3c, 0.55); }
    if (!v.over && Math.random() < dt * 9) fx.emit(S.puff, s.x - 0.8, s.y + 0.85, 2.6, -0.5, 0.8, 1, 0.45, 0.08, 0.4, 0xb8aca4, 0.35, 0, 0.25, 0, 1);
    fx.shadow(s.x, -0.1, 4.1 - Math.min(1.4, s.y * 0.6), 6.6 - Math.min(1.8, s.y * 0.8), 0.62 - Math.min(0.34, s.y * 0.14));
  }

  /** Point a sleeve at a spot in its parent's space, stretching slightly to meet it. */
  private reach(a: THREE.Mesh, x: number, y: number, z: number, len: number) {
    const dx = x - a.position.x, dy = y - a.position.y, dz = z - a.position.z, l = Math.hypot(dx, dy, dz) || 1;
    a.rotation.set(Math.asin(clamp(dy / l, -1, 1)), Math.atan2(-dx, -dz), 0, 'YXZ'); a.scale.z = clamp(l / len, 0.5, 1.35);
  }

  private ribbon(dt: number, speed: number, down: number) {
    const p = this.scarf, q = this.scarfV, a = this.tmp.set(0.03, JUNO.neck - 0.02, 0.09).applyMatrix4(this.juno.matrixWorld), t = U.uTime.value, L = 0.12;
    p[0] = a.x; p[1] = a.y; p[2] = a.z; dt = Math.min(dt, 0.033);
    const wind = speed * (1 - down) * 0.9;
    for (let i = 1; i < NODES; i++) {
      const o = i * 3;
      q[o]! += (Math.sin(t * 7.5 - i * 0.75) * 11 + Math.sin(t * 3.1 - i * 0.4) * 7) * dt * (wind > 4 ? 1 : 0.15); q[o + 1]! += (-15 + wind * 0.62 + Math.cos(t * 9 - i * 0.9) * wind * 0.36) * dt; q[o + 2]! += wind * 2.6 * dt;
      const f = Math.exp(-7 * dt), ox = p[o]!, oy = p[o + 1]!, oz = p[o + 2]!;
      let x = ox + q[o]! * f * dt, y = oy + q[o + 1]! * f * dt, z = oz + q[o + 2]! * f * dt;
      const dx = x - p[o - 3]!, dy = y - p[o - 2]!, dz = z - p[o - 1]!, l = Math.hypot(dx, dy, dz) || 1, k = L / l;
      x = p[o - 3]! + dx * k; y = Math.max(0.2, p[o - 2]! + dy * k); z = p[o - 1]! + dz * k; p[o] = x; p[o + 1] = y; p[o + 2] = z;
      const h = Math.max(dt, 0.011); if (dt > 1e-4) { q[o] = clamp((x - ox) / h, -9, 9); q[o + 1] = clamp((y - oy) / h, -9, 9); q[o + 2] = clamp((z - oz) / h, -9, 9); }
    }
    const pos = this.scarfGeo.getAttribute('position') as THREE.BufferAttribute, v = pos.array as Float32Array; let n = 0;
    const put = (i: number, side: number) => { const o = i * 3, w = (0.075 + i * 0.004) * side, tw = Math.sin(t * 4 - i * 0.5) * 0.7; v[n++] = p[o]! + w * Math.cos(tw); v[n++] = p[o + 1]! + w * Math.sin(tw); v[n++] = p[o + 2]!; };
    for (let i = 0; i < NODES - 1; i++) { put(i, -1); put(i, 1); put(i + 1, 1); put(i, -1); put(i + 1, 1); put(i + 1, -1); put(i, 1); put(i, -1); put(i + 1, 1); put(i + 1, 1); put(i, -1); put(i + 1, -1); }
    pos.needsUpdate = true;
  }
}
const rndf = (a: number, b: number) => a + Math.random() * (b - a);
