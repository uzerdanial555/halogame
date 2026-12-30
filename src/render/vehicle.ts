import * as THREE from 'three';
import type { GameView } from '../contract';
import { GLSL_COMMON, makeMaterial, Pool, U } from './material';
import { arm, body, DECK, GUN, helm, HELM, SEAT, sidePlate, strut, TAIL, wheel, WHEEL_R, WHEEL_X, WHEEL_Z } from './vehicleModels';
import { gunBarrel, gunBody, gunShade, gunYoke, harpoon, round, spent, truckShade } from './gunModels';
import { CastShadow } from './shadow';
import { ShieldSkin } from './shieldSkin';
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

const NODES = 13, LINKS = 13, CASES = 26, WHEELS = WHEEL_Z.length * 2;
/** where Bram stands behind the gun: a little left of the grips, so the gun shows past the shoulder */
const STAND = [-0.13, DECK + 0.01, 0.98] as const;

/** The truck and its two-person crew: suspension, gun, bodies, scarf, shield and damage. */
export class Vehicle {
  readonly root = new THREE.Group(); readonly world = new THREE.Group();
  private body = new THREE.Group(); private mat = makeMaterial({ rim: 0.75, fine: true, mud: true }); private clean = makeMaterial({ rim: 0.75, fine: true }); private hot = makeMaterial({ rim: 0.6, fine: true }); private skin = makeMaterial({ rim: 0.8, fine: true });
  private wheels: Pool; private arms: Pool; private struts: Pool;
  private plates: THREE.Mesh[] = []; private plateGone = [0, 0];
  private juno = new THREE.Group(); private jHead: THREE.Mesh; private jArms: THREE.Mesh[]; private helm: THREE.Mesh; private belt: Pool; private fed = 0;
  private turret = new THREE.Group(); private cradle = new THREE.Group(); private barrels: THREE.Mesh; private bram = new THREE.Group(); private bHead: THREE.Mesh; private bArms: THREE.Mesh[]; private spare: THREE.Mesh;
  private roll = new Spring(130, 11); private pitch = new Spring(120, 10); private heave = new Spring(190, 13); private squash = new Spring(260, 15);
  private yaw = new Spring(140, 15); private lean = new Spring(95, 9); private nod = new Spring(120, 9); private recoil = new Spring(420, 22); private flinch = new Spring(110, 9); private rock = new Spring(240, 15);
  private kick = new Spring(900, 34); private breath = 0; private look = new THREE.Vector2(); private rounds = 0; private cases: Pool; private cs = new Float32Array(CASES * 9); private caseHead = 0; private burn = 0; readonly shadow = new CastShadow(); private glass: THREE.ShaderMaterial;
  /** the airdrop and the flight move the whole truck through this; all zero on the road */
  readonly pose = { pitch: 0, roll: 0, yaw: 0, x: 0, y: 0, z: 0, fall: 0 };
   private wheelA = 0; private lastX = 0; private vx = 0; private push = 0; private lastHull = 3; private reload = 9; private cheer = 9; private over = 0; private smoke = 0;
  private scarf: Float32Array; private scarfV: Float32Array; private scarfGeo: THREE.BufferGeometry;
  private skinOf: ShieldSkin;
  readonly muzzle = new THREE.Vector3(0, 3, 0);
  private tmp = new THREE.Vector3();
  /** set on the title screen, where nobody is firing */
  calm = false;

  constructor() {
    const M = (g: THREE.BufferGeometry, parent: THREE.Object3D, mat = this.mat) => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; parent.add(m); return m; };
    this.root.add(this.body);
    const hull = M(body(), this.body);
    for (const s of [-1, 1]) { const p = M(sidePlate(s), this.body); p.position.set(s * 0.81, 1.36, 0.08); this.plates.push(p); }
    this.wheels = new Pool(wheel(), this.clean, WHEELS); this.arms = new Pool(arm(), this.clean, WHEELS); this.struts = new Pool(strut(), this.clean, WHEELS);
    this.root.add(this.wheels.mesh, this.arms.mesh, this.struts.mesh);

    this.juno.position.set(...SEAT); this.body.add(this.juno);
    const bodies = [M(junoBody(), this.juno, this.skin)]; this.jHead = M(junoHead(), this.juno, this.skin); this.jHead.position.y = JUNO.neck;
    this.jArms = [-1, 1].map((s) => { const a = M(sleeve('juno', s), this.juno, this.skin); a.position.set(s * JUNO.shoulder[0], JUNO.shoulder[1], JUNO.shoulder[2]); return a; });
    this.helm = M(helm(), this.body, this.clean); this.helm.position.set(...HELM);

    this.turret.position.set(0, 0, GUN.z); this.body.add(this.turret); const yoke = M(gunYoke(), this.turret, this.clean);
    this.cradle.position.set(0, GUN.y, 0); this.turret.add(this.cradle); const gun = M(gunBody(), this.cradle, this.clean);
    this.barrels = M(gunBarrel(), this.cradle, this.hot);
    this.belt = new Pool(round(), this.clean, LINKS); this.cradle.add(this.belt.mesh); this.cases = new Pool(spent(), this.clean, CASES); this.world.add(this.cases.mesh);
    this.spare = M(harpoon(), this.cradle, this.clean);
    this.bram.position.set(...STAND); this.turret.add(this.bram); bodies.push(M(bramBody(), this.bram, this.skin));
    this.bHead = M(bramHead(), this.bram, this.skin); this.bHead.position.y = BRAM.neck;
    this.bArms = [-1, 1].map((s) => { const a = M(sleeve('bram', s), this.bram, this.skin); a.position.set(s * BRAM.shoulder[0], BRAM.shoulder[1], BRAM.shoulder[2]); return a; });

    this.shadow.add(this.body, truckShade()); this.shadow.add(this.turret, gunShade([STAND[0], STAND[1], STAND[2]]));
    // two flat panes that only show the sky they catch
    this.glass = new THREE.ShaderMaterial({ uniforms: { ...U }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${GLSL_COMMON} varying vec3 vW; varying vec3 vN; void main(){ vec3 v = normalize(vW - cameraPosition), n = normalize(vN); if (dot(v, n) > 0.0) n = -n; vec3 r = reflect(v, n); float f = 0.05 + 0.5 * pow(1.0 - abs(dot(v, n)), 3.0); gl_FragColor = vec4(skyBase(vec3(r.x, abs(r.y), r.z)) * f, 1.0); }` });
    const pane = new THREE.PlaneGeometry(1.42, 0.54); pane.rotateX(-0.14); pane.translate(0, 1.81, -0.675); M(pane, this.body, this.glass).renderOrder = 7;

    // scarf: a chain of points trailing in world space, drawn as a folded ribbon
    this.scarf = new Float32Array(NODES * 3); this.scarfV = new Float32Array(NODES * 3);
    const verts = (NODES - 1) * 12, g = this.scarfGeo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const nor = new Float32Array(verts * 3), col = new Float32Array(verts * 4), mat = new Float32Array(verts * 4);
    for (let i = 0; i < verts; i++) {
      const seg = Math.floor(i / 12), back = i % 12 >= 6, c = seg % 5 === 4 ? [0.43, 0.35, 0.23] : [0.6, 0.51, 0.35], k = back ? 0.86 : 1;
      nor[i * 3 + 1] = back ? -0.6 : 0.8; nor[i * 3 + 2] = back ? -0.2 : 0.6; col[i * 4] = c[0]! * k; col[i * 4 + 1] = c[1]! * k; col[i * 4 + 2] = c[2]! * k; col[i * 4 + 3] = 0; mat[i * 4] = 0.95; mat[i * 4 + 3] = 1;
    }
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
    g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4)); g.setAttribute('aPivot', new THREE.BufferAttribute(new Float32Array(verts * 4), 4)); g.setAttribute('aAnim', new THREE.BufferAttribute(new Float32Array(verts * 2), 2));
    M(g, this.world, this.skin);

    // the shield is these same shapes again, a few centimetres proud
    const on = (from: THREE.Mesh, cell: number) => ({ geo: from.geometry, from, cell }), crew = [this.jHead, this.bHead, ...this.jArms, ...this.bArms, ...bodies];
    this.skinOf = new ShieldSkin(this.root, [on(hull, 0.05), ...this.plates.map((p) => on(p, 0.05)), on(yoke, 0.045), on(gun, 0.032), on(this.barrels, 0.035), ...crew.map((c) => on(c, 0.036))], this.wheels.mesh.geometry, this.wheels.mesh.instanceMatrix.array as Float32Array);
    this.reset();
  }

  reset() {
    this.skinOf.reset(); this.over = 0; this.lastHull = 3; this.plateGone = [0, 0]; this.lastX = 0; this.vx = 0; this.reload = 9; this.cheer = 9;
    for (const s of [this.roll, this.pitch, this.heave, this.squash, this.yaw, this.lean, this.nod, this.recoil, this.flinch, this.rock, this.kick]) { s.x = 0; s.v = 0; }
    for (let i = 0; i < NODES; i++) { this.scarf[i * 3] = 0; this.scarf[i * 3 + 1] = 3; this.scarf[i * 3 + 2] = 0.3 + i * 0.08; } this.scarfV.fill(0); this.cs.fill(0); this.burn = 0;
  }

  // reactions
  onJump() { this.squash.v += 3.2; this.pitch.v += 1.6; this.nod.v -= 3; }
  onLand(fx: Fx, dust: number) { this.squash.v -= 4.6; this.heave.v -= 3.4; this.pitch.v -= 1.5; this.nod.v += 5; for (const z of WHEEL_Z) for (const s of [-1, 1]) fx.dust(2, this.root.position.x + s * 1.4, 0.25, z, dust, 1.2, 2.6, 0.5); }
  onHit(fx: Fx, dust: number) { this.flinch.v += 9; this.roll.v += (Math.random() < 0.5 ? -1 : 1) * 5; this.pitch.v -= 3; this.heave.v += 3; fx.sparks(16, this.root.position.x, 1.4, -2, 0xffc36a, 11, 0.2); fx.dust(4, this.root.position.x, 0.8, -2, dust, 1.6, 3); }
  /** A small shot: rocks away from it. `dx` is the way it was flying. */
  onChip(dx: number) { this.roll.v += dx * 2.2; this.flinch.v += 2.2; this.heave.v += 0.7; }
  onHarpoon(fx: Fx) {
    this.recoil.v += 9; this.rock.v += 7; this.pitch.v += 1.3; this.reload = 0;
    const m = this.tmp.set(-0.23, 0.1, -0.65).applyMatrix4(this.cradle.matrixWorld); fx.emit(S.star, m.x, m.y, m.z, 0, 0, 0, 0.07, 1.3, 0.7, 0xffc98a, 1, 1, 0); fx.dust(3, m.x, m.y, m.z, 0xd8d0c4, 0.6, 1.4, 0.5);
    const e = this.tmp.set(-0.23, 0.1, 0.55).applyMatrix4(this.cradle.matrixWorld); for (let i = 0; i < 5; i++) fx.emit(S.puff, e.x, e.y, e.z, rndf(-0.7, 0.3), rndf(0, 0.8), rndf(3, 7), 0.5, 0.15, rndf(0.5, 0.9), 0xc9c0b4, 0.42, 0, 0, -0.4, 3);
  }
  onShot(fx: Fx) {
    this.recoil.v += 2.6; this.rock.v += 1.7; this.kick.x = 0.06; this.rounds++;
    const m = this.muzzle, k = rndf(0.8, 1.2); fx.emit(S.star, m.x, m.y, m.z, 0, 0, 0, 0.035, 0.62 * k, 0.3, 0xffb765, 0.95, 1, 0); fx.emit(S.glow, m.x, m.y, m.z, 0, 0, 0, 0.05, 0.42 * k, 0.2, 0xff8a3a, 0.9, 1, 0);
    if (this.rounds % 3 === 0) fx.emit(S.puff, m.x, m.y, m.z, 0, 0.9, 1.5, 0.5, 0.08, 0.42, 0xbdb4a8, 0.3, 0, 0, -0.4, 1.5);
    const l = U.uLamp.value; if (l.w < 0.7) l.set(m.x, m.y, m.z, 0.7);
    // a real case from the ejection port, thrown right and down
    const p = this.tmp.set(0.09, -0.08, 0.05).applyMatrix4(this.cradle.matrixWorld), o = this.caseHead * 9, c = this.cs; this.caseHead = (this.caseHead + 1) % CASES;
    c[o] = p.x; c[o + 1] = p.y; c[o + 2] = p.z; c[o + 3] = rndf(1.6, 3); c[o + 4] = rndf(0.4, 1.8); c[o + 5] = rndf(0.4, 1.8); c[o + 6] = 1.4; c[o + 7] = rndf(0, 6); c[o + 8] = rndf(12, 26);
  }
  /** Lava caught the underside: scorched, smoking, tyres briefly alight. */
  onLava(fx: Fx) { this.burn = 2.6; this.squash.v += 6; this.pitch.v += 4.5; this.roll.v += rndf(-4, 4); this.flinch.v += 9; this.nod.v -= 6; const x = this.root.position.x; for (let i = 0; i < 16; i++) fx.emit(S.puff, x + rndf(-1, 1), 0.4, rndf(-2, 2), rndf(-3, 3), rndf(4, 9), rndf(-1, 3), rndf(0.4, 0.8), 0.4, rndf(1.0, 1.7), i % 3 ? 0xff6a1e : 0xffc05a, 0.9, 0.6, 0.6, 5, 1.2); }
  onBossDown() { this.cheer = 0; }
  onShieldHit(x: number, y: number, z: number, fx: Fx, laser = false) { this.skinOf.hit(clamp(x - this.root.position.x, -1.1, 1.1), clamp(y - this.root.position.y, 0.5, 2.0), clamp(z, -2.3, 2.3), fx, laser); }

  /** `t` is animation time (may be slowed); `dt` real. `roll` is road speed as drawn. */
  update(v: GameView, dt: number, slow: number, dist: number, speed: number, fx: Fx, dust: number, amount: number) {
    const s = v.skiff, air = s.y > 0.02 || this.pose.fall > 0.3, h = dt * slow;
    const raw = dt > 0 ? (s.x - this.lastX) / dt : 0, was = this.vx; this.lastX = s.x; this.vx += (clamp(raw, -16, 16) - this.vx) * Math.min(1, dt * 20);
    // how hard it is being thrown sideways: leads the body, turns the wheels in, then flicks them back against the slide
    this.push += (clamp(dt > 0 ? (this.vx - was) / dt : 0, -80, 80) - this.push) * Math.min(1, dt * 14);
    if (v.over) this.over += dt; else this.over = 0;
    const down = clamp(this.over * 1.6, 0, 1);

    // chassis
    const ro = this.roll.step((this.vx * 0.0085 + this.push * 0.0011) * amount + down * 0.17, h), pi = this.pitch.step(clamp(s.vy * 0.022, -0.26, 0.26) + (air ? 0 : -v.speed * 0.0006) - down * 0.1, h);
    const he = this.heave.step(air ? 0 : (bumpAt(dist + 1.5) + bumpAt(dist - 1.5)) * 0.5 - down * 0.24, h), sq = clamp(this.squash.step(0, h), -0.22, 0.2);
    const ya = this.yaw.step(-this.vx * 0.021 - this.push * 0.0012, h);
    const ps = this.pose, hang = ps.fall; this.root.position.set(s.x + ps.x, s.y + ps.y, ps.z); this.root.rotation.set(ps.pitch, ya + ps.yaw, ps.roll, 'YXZ');
    this.body.position.y = he + sq * 0.5; this.body.rotation.set(pi, 0, ro); this.body.scale.set(1 - sq * 0.35, 1 + sq, 1 - sq * 0.2);

    // four tyres, each on its own long arm and coil
    this.wheelA -= speed * (1 - hang * 0.93) * dt / WHEEL_R; this.wheels.begin(); this.arms.begin(); this.struts.begin();
    for (let i = 0; i < WHEELS; i++) {
      const side = i % 2 ? 1 : -1, front = i < 2, z = WHEEL_Z[i >> 1]!, w = dist - z;
      const droop = air ? -0.24 * clamp(s.y * 1.4 + hang, 0, 1) : 0, bump = air ? 0 : bumpAt(w * 1.3 + side * 1.7) * 1.1 + Math.max(0, -this.squash.x) * 0.12;
      const y = WHEEL_R + droop + bump, x = side * (WHEEL_X + droop * 0.12 + (down && i === 1 ? down * 0.3 : 0)), steer = front ? clamp(-this.vx * 0.012 - this.push * 0.0062, -0.55, 0.55) : 0, lean = (down && i === 1 ? down * 0.45 : 0);
      this.wheels.put(x, y, z, steer, this.wheelA + i, lean);
      const hx = side * 0.12, hy = 0.6 + he * 0.4, dx = x - side * 0.1 - hx, dy = y - hy;
      this.arms.put(hx, hy, z, side < 0 ? Math.PI : 0, 0, Math.atan2(dy, Math.abs(dx)), Math.hypot(dx, dy), 1, 1);
      const lz = z + (front ? 0.2 : -0.2), bx = side * 0.66, by = y + 0.02, tx = side * 0.5 - bx, ty = 1.12 + he + ro * hx - pi * z - by;
      this.struts.put(bx, by, lz, 0, 0, Math.atan2(-tx, ty), 1, Math.max(0.3, Math.hypot(tx, ty)), 1);
    }
    this.wheels.end(); this.arms.end(); this.struts.end();

    if (this.burn > 0) { this.burn -= dt; const k = Math.min(1, this.burn); if (Math.random() < dt * 40) fx.emit(S.puff, s.x + (Math.random() < 0.5 ? -1 : 1) * WHEEL_X, s.y + rndf(0.3, 0.9), WHEEL_Z[Math.random() < 0.5 ? 0 : 1]!, rndf(-0.3, 0.3), 2.4, 2.5, 0.35, 0.3, 0.06, 0xff7a22, 0.9 * k, 0.6, 0.12); if (Math.random() < dt * 26) fx.emit(S.puff, s.x + rndf(-0.8, 0.8), s.y + 0.9, 1, rndf(-0.4, 0.4), 1.8, 3, 0.8, 0.25, 0.9, 0x3a3432, 0.5 * k, 0, 0.25); }

    // hull damage: plates tear away, then smoke, then fire
    // 3 sound, 2 hurt, 1 nearly gone, 0 wrecked; it has to climb well clear of a line before it counts as mended
    const part = v.hull / v.maxHull, was3 = this.lastHull, hull = part <= 0 ? 0 : part <= (was3 <= 1 ? 0.35 : 0.25) ? 1 : part <= (was3 <= 2 ? 0.9 : 0.5) ? 2 : 3;
    if (hull !== this.lastHull) {
      for (let i = 0; i < 2; i++) { const lost = hull <= 1 + (1 - i) ? 1 : 0; if (lost && !this.plateGone[i]) { const sd = i ? 1 : -1; fx.chunk(BIT.plate, s.x + sd * 0.95, s.y + 1.2, 0.1, sd * 5, 6, 4, 1.25, 2, 0.3); fx.chunk(BIT.plate, s.x + sd * 0.9, s.y + 1.3, 0.3, sd * 3, 7, 3, 0.7, 2, 0.3); } this.plateGone[i] = lost; }
      this.lastHull = hull;
    }
    this.plates.forEach((p, i) => { p.visible = !this.plateGone[i]; p.rotation.z = Math.sin(dist * 2.3 + i) * 0.018; });
    if (hull < 3) {
      this.smoke += dt * (hull <= 0 ? 26 : hull === 1 ? 17 : 6) * fx.density;
      while (this.smoke > 1) {
        this.smoke--; const sx = s.x + rndf(-0.3, 0.3);
        fx.emit(S.puff, sx, s.y + 1.5, -1.5, rndf(-0.4, 0.4), rndf(1.6, 2.8), 1.5, rndf(0.5, 1.0), 0.18, hull === 2 ? 0.6 : 0.95, hull === 2 ? 0x9a929a : 0x3a343c, 0.5, 0, v.over ? 0.1 : 0.3, 0, 0.6, 1, rndf(-2, 2));
        if (hull <= 1) { if (Math.random() < 0.5) fx.emit(S.puff, sx, s.y + 1.45, -1.5, 0, 1.6, 0.6, 0.3, 0.34, 0.08, 0xff8a2a, 0.95, 0.7, 0.05); if (Math.random() < 0.3) fx.sparks(2, s.x + (Math.random() < 0.5 ? -1 : 1), s.y + 1, 0.6, 0xffd27a, 5, 0.3); }
      }
    }

    // what the crew are watching: whatever is winding up, else whatever is nearest
    let tx = 0, ty = 0, best = 99; for (const e of v.enemies) { const w = e.z * (e.tell > 0 ? 0.4 : 1); if (e.z > 3 && w < best) { best = w; tx = Math.atan2(e.x - s.x, e.z); ty = Math.atan2(e.y - 2.4, e.z); } }
    this.look.x += (clamp(tx, -0.9, 0.9) - this.look.x) * Math.min(1, h * 3.2); this.look.y += (clamp(ty, -0.3, 0.6) - this.look.y) * Math.min(1, h * 3.2);
    this.breath += h * (2.1 + speed * 0.02); const br = Math.sin(this.breath), brace = hang * 0.6;

    // Juno: leans into the turn, works the wheel, braces on landing, ducks when hit
    const le = this.lean.step(clamp(-this.vx * 0.02, -0.32, 0.32), h), no = this.nod.step(down * 0.8, h), fl = this.flinch.step(0, h), t = U.uTime.value;
    const glee = this.cheer < 2.6 ? Math.abs(Math.sin(this.cheer * 9)) * (1 - this.cheer / 2.6) : 0; this.cheer += dt;
    this.juno.rotation.set(clamp(no * -0.16 - Math.abs(fl) * 0.2 + pi * -0.5 - 0.05 - brace * 0.16 + br * 0.006, -0.6, 0.4), le * 0.3, le); this.juno.position.y = SEAT[1] - Math.abs(fl) * 0.03 - Math.max(0, no) * 0.03 + glee * 0.06 + brace * 0.04;
    this.jHead.rotation.set(no * -0.3 - down * 0.35 + this.look.y * 0.35 + brace * 0.15, -this.vx * 0.022 - this.look.x * 0.55 * (1 - down), -le * 0.7);
    const turn = clamp(-this.vx * 0.05 - this.push * 0.009, -1.25, 1.25); this.helm.rotation.set(-0.45, 0, turn);
    for (let i = 0; i < 2; i++) {
      const a = (i ? 0.25 : Math.PI - 0.25) + turn * 0.7, hx = Math.cos(a) * 0.205, hy = Math.sin(a) * 0.205, p = this.jArms[i]!;
      if (i === 0 && this.cheer < 2.2) this.tmp.set(-0.4, 1.12 + glee * 0.2, -0.16); // one fist up for a big kill
      else this.tmp.set(HELM[0] + hx, HELM[1] + hy * 0.9, HELM[2] + hy * 0.43 + 0.01).sub(this.juno.position);
      this.reach(p, this.tmp.x, this.tmp.y - down * 0.12, this.tmp.z, JUNO.arm);
    }

    // gun: swings on its post, action slams back on every round, belt steps one link at a time
    const g = v.gun, rc = clamp(this.recoil.step(0, h), -0.06, 0.3), kk = clamp(this.kick.step(0, h), -0.01, 0.075);
    this.turret.rotation.y = -g.yaw - ya - ps.yaw; this.cradle.rotation.x = clamp(g.pitch, -0.3, 1.1) + 0 - down * 0.3 + rc * 0.05 - ps.pitch; this.cradle.position.z = rc * 0.22; this.barrels.position.z = kk;
    this.fed += (this.rounds - this.fed) * Math.min(1, h * 38); const step = this.fed % 1; this.belt.begin();
    for (let i = 0; i < LINKS; i++) { // out of the box lid, over, and into the feed tray
      const k = (i + step) / LINKS, q = 1 - k, sag = Math.sin(t * 15 + i) * 0.004 * Math.min(1, kk * 30 + 0.2);
      this.belt.put(q * q * 0.29 + 2 * q * k * 0.27 + k * k * 0.05, 2 * q * k * 0.2 + k * k * 0.085 + sag, -0.1, 0, 0, Math.atan2(2 * q * 0.2 - 2 * k * 0.115, 2 * q * -0.02 - 2 * k * 0.22), 1.25);
    }
    this.belt.end(); this.casings(h, speed * dt);
    const heat = g.heat * 0.85, u = this.hot.uniforms, hot = Math.max(0, heat - 0.35) / 0.65; (u.uHeat!.value as THREE.Color).setRGB(hot * hot * 0.85, hot * hot * 0.2, hot * hot * 0.02);
    this.root.updateMatrixWorld(true); this.muzzle.set(0, 0.03, -GUN.reach).applyMatrix4(this.cradle.matrixWorld);
    if (heat > 0.55 && Math.random() < dt * 26 * heat) { const m = this.tmp.set(0, 0.08, -rndf(0.5, 1.4)).applyMatrix4(this.cradle.matrixWorld); fx.emit(S.puff, m.x, m.y, m.z, 0, 1.3, 1.8, 0.7, 0.05, 0.4, 0xd8d2c8, 0.3 * heat, 0, 0.06, -0.3, 1); }

    // Bram: braced behind the grips, takes each round in the shoulders, loads the tube by hand
    const rk = clamp(this.rock.step(0, h), -0.3, 0.5); this.reload += dt; const r = this.reload, shift = Math.sin(t * 0.7) * 0.012 * (g.firing ? 0.2 : 1);
    this.bram.position.x = STAND[0] + shift; this.bram.position.z = STAND[2] + rk * 0.07; this.bram.position.y = STAND[1] - Math.abs(fl) * 0.05 - down * 0.08 + glee * 0.05 - (air ? 0.03 : 0) - brace * 0.06;
    this.bram.rotation.set(rk * 0.16 - down * 0.3 - Math.abs(fl) * 0.14 - 0.07 - brace * 0.14 + br * 0.006 - (g.firing ? 0.05 : 0), -0.06 + (r < 1 ? Math.sin(r * Math.PI) * 0.3 : 0), le * 0.5 + shift + Math.sin(t * 33) * 0.004 * (g.firing ? 1.6 : speed * 0.02));
    this.bHead.rotation.set(g.pitch * 0.45 - rk * 0.12 - down * 0.45 + this.look.y * 0.2, 0.06 + (g.firing ? 0 : -(this.look.x + this.turret.rotation.y) * 0.5) + Math.sin(t * 0.9) * 0.05, -le * 0.4 - (g.firing ? 0.06 : 0));
    const loading = r > 0.12 && r < 1.05, q = clamp((r - 0.12) / 0.93, 0, 1);
    this.spare.visible = loading && q > 0.3; this.spare.position.set(-0.23, 0.1 - (1 - q) * 0.35, 0.05 + (1 - q) * 0.95);
    const grip = this.tmp;
    for (let i = 0; i < 2; i++) {
      const sd = i ? 1 : -1; grip.set(sd * 0.12, 0.01, 0.56).applyEuler(this.cradle.rotation).add(this.cradle.position).sub(this.bram.position);
      if (i === 0 && this.cheer < 2.4) grip.set(-0.42, 2.25 + glee * 0.2, -0.14);
      else if (i === 0 && loading) grip.set(-0.34 - Math.sin(q * 3.14) * 0.14, 1.0 + q * 0.5, -0.1 - q * 0.38);
      this.reach(this.bArms[i]!, grip.x, grip.y, grip.z, BRAM.arm);
    }
    this.ribbon(h, speed, down);

    // shield and mercy
    this.skinOf.update(s.shield, dt, Math.max(hang, v.lift), fx, amount < 1);
    const blink = s.mercy > 0 && !v.over ? (Math.sin(t * 38) > 0 ? 0.5 : 0) : 0; (this.mat.uniforms.uFx!.value as THREE.Vector4).x = blink; const whip = clamp((speed - 12) / 26, 0, 1.2); (this.clean.uniforms.uFx!.value as THREE.Vector4).x = blink; (this.skin.uniforms.uFx!.value as THREE.Vector4).x = blink; (this.mat.uniforms.uFx!.value as THREE.Vector4).w = whip; (this.skin.uniforms.uFx!.value as THREE.Vector4).w = whip; (u.uFx!.value as THREE.Vector4).x = blink;

    if (v.power.overdrive > 0) fx.now(S.glow, this.muzzle.x, this.muzzle.y, this.muzzle.z, 0.8 + Math.sin(t * 30) * 0.15, 0xffb23a, 0.7);
    if (v.power.magnet > 0) fx.now(S.flatRing, s.x, 0.15, 0, 2.2 + (t * 1.5 % 1) * 3.2, TEAL, 0.5 * (1 - t * 1.5 % 1));
    if (v.power.doubleJump > 0) for (let i = 0; i < 6; i += 5) fx.now(S.chevron, s.x + (i ? 1.2 : -1.2), s.y + 0.35, 2.3, 0.3, TEAL, 0.7);
    const dim = U.uDim.value; for (let sd = -1; sd <= 1; sd += 2) { const l = this.tmp.set(sd * TAIL[0], TAIL[1], TAIL[2] + 0.06).applyMatrix4(this.body.matrixWorld); fx.now(S.glow, l.x + (sd > 0 ? 0.1 : 0), l.y, l.z - (sd > 0 ? 0.3 : 0), (0.27 + dim * 0.12) * (sd > 0 ? 0.7 : 1), 0xff3a20, 0.5 + dim * 0.2); }
    if (dim > 0.3 && !hang) fx.now(S.flatGlow, s.x, 0.1, -9, 5, 0xffe2a8, 0.13 * dim, 1, 0, 0.55);
    if (!v.over && Math.random() < dt * 9) fx.emit(S.puff, s.x + 0.62 + ps.x, s.y + 0.52 + ps.y, 2.3, 0.3, 0.5, 1, 0.4, 0.06, 0.32, 0x8f867c, 0.28, 0, 0.25, 0, 1);
    if (s.y < 8 && !hang) fx.shadow(s.x, 0, 2.9 - Math.min(1, s.y * 0.4), 5.4 - Math.min(1.4, s.y * 0.6), 0.6 - Math.min(0.4, s.y * 0.16));
  }

  private casings(dt: number, scroll: number) {
    const c = this.cs; this.cases.begin();
    for (let i = 0; i < CASES; i++) {
      const o = i * 9; if (c[o + 6]! <= 0) continue; c[o + 6]! -= dt; c[o + 4]! -= 12 * dt; c[o]! += c[o + 3]! * dt; c[o + 1]! += c[o + 4]! * dt; const low = c[o + 1]! < 0.05;
      c[o + 2]! += c[o + 5]! * dt + scroll * (c[o + 1]! < 0.8 ? 0.95 : 0.12); c[o + 7]! += c[o + 8]! * dt; if (low && c[o + 4]! < 0) { c[o + 1] = 0.05; c[o + 4]! *= -0.4; c[o + 3]! *= 0.5; }
      this.cases.put(c[o]!, c[o + 1]!, c[o + 2]!, c[o + 7]!, c[o + 7]! * 0.7, 0, 1.25);
    }
    this.cases.end();
  }

  /** Point a sleeve at a spot in its parent's space, stretching slightly to meet it. */
  private reach(a: THREE.Mesh, x: number, y: number, z: number, len: number) {
    const dx = x - a.position.x, dy = y - a.position.y, dz = z - a.position.z, l = Math.hypot(dx, dy, dz) || 1;
    a.rotation.set(Math.asin(clamp(dy / l, -1, 1)), Math.atan2(-dx, -dz), 0, 'YXZ'); a.scale.z = clamp(l / len, 0.5, 1.35);
  }

  private ribbon(dt: number, speed: number, down: number) {
    const p = this.scarf, q = this.scarfV, a = this.tmp.set(0.04, JUNO.neck - 0.03, 0.1).applyMatrix4(this.juno.matrixWorld), t = U.uTime.value, L = 0.082;
    p[0] = a.x; p[1] = a.y; p[2] = a.z; dt = Math.min(dt, 0.033);
    const wind = speed * (1 - down) * 0.9;
    for (let i = 1; i < NODES; i++) {
      const o = i * 3;
      q[o]! += (Math.sin(t * 7.5 - i * 0.5) * 11 + Math.sin(t * 3.1 - i * 0.27) * 7) * dt * (wind > 4 ? 1 : 0.15); q[o + 1]! += (-15 + wind * 0.62 + Math.cos(t * 9 - i * 0.55) * wind * 0.36) * dt; q[o + 2]! += wind * 2.6 * dt;
      const f = Math.exp(-7 * dt), ox = p[o]!, oy = p[o + 1]!, oz = p[o + 2]!;
      let x = ox + q[o]! * f * dt, y = oy + q[o + 1]! * f * dt, z = oz + q[o + 2]! * f * dt;
      const dx = x - p[o - 3]!, dy = y - p[o - 2]!, dz = z - p[o - 1]!, l = Math.hypot(dx, dy, dz) || 1, k = L / l;
      x = p[o - 3]! + dx * k; y = Math.max(0.2, p[o - 2]! + dy * k); z = p[o - 1]! + dz * k; p[o] = x; p[o + 1] = y; p[o + 2] = z;
      const h = Math.max(dt, 0.011); if (dt > 1e-4) { q[o] = clamp((x - ox) / h, -9, 9); q[o + 1] = clamp((y - oy) / h, -9, 9); q[o + 2] = clamp((z - oz) / h, -9, 9); }
    }
    const pos = this.scarfGeo.getAttribute('position') as THREE.BufferAttribute, v = pos.array as Float32Array; let n = 0;
    const put = (i: number, side: number) => { const o = i * 3, w = (0.05 + 0.022 * Math.sin(i / NODES * 3.1)) * side, tw = Math.sin(t * 4 - i * 0.32) * 0.6; v[n++] = p[o]! + w * Math.cos(tw); v[n++] = p[o + 1]! + w * Math.sin(tw); v[n++] = p[o + 2]!; };
    for (let i = 0; i < NODES - 1; i++) { put(i, -1); put(i, 1); put(i + 1, 1); put(i, -1); put(i + 1, 1); put(i + 1, -1); put(i, 1); put(i, -1); put(i + 1, 1); put(i + 1, 1); put(i, -1); put(i + 1, -1); }
    // light it by the way it really hangs
    const nr = this.scarfGeo.getAttribute('normal') as THREE.BufferAttribute, N = nr.array as Float32Array;
    for (let q = 0; q < n; q += 9) { const ax = v[q + 3]! - v[q]!, ay = v[q + 4]! - v[q + 1]!, az = v[q + 5]! - v[q + 2]!, bx = v[q + 6]! - v[q]!, by = v[q + 7]! - v[q + 1]!, bz = v[q + 8]! - v[q + 2]!, nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz) || 1; for (let c = 0; c < 9; c += 3) { N[q + c] = nx / l; N[q + c + 1] = ny / l; N[q + c + 2] = nz / l; } }
    pos.needsUpdate = nr.needsUpdate = true;
  }
}
const rndf = (a: number, b: number) => a + Math.random() * (b - a);
