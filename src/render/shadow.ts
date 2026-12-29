import * as THREE from 'three';
import { U } from './material';

/** A real cast shadow for the truck alone: simple stand-in shapes flattened along the light into a small texture. */
export class CastShadow {
  private scene = new THREE.Scene(); private cam = new THREE.Camera(); private rt = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  private items: { from: THREE.Object3D; mesh: THREE.Mesh }[] = [];
  private mat = new THREE.ShaderMaterial({
    uniforms: { uKeyDir: U.uKeyDir, uShadeAt: U.uShadeAt }, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    vertexShader: 'uniform vec3 uKeyDir; uniform vec4 uShadeAt; void main(){ vec3 w = (modelMatrix * vec4(position, 1.0)).xyz; vec2 g = w.xz - uKeyDir.xz / uKeyDir.y * max(w.y, 0.0); gl_Position = vec4((g - uShadeAt.xy) / uShadeAt.z, 0.0, 1.0); }',
    fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }',
  });
  constructor() { U.uShade.value = this.rt.texture; }
  add(from: THREE.Object3D, g: THREE.BufferGeometry) { const mesh = new THREE.Mesh(g, this.mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; this.scene.add(mesh); this.items.push({ from, mesh }); }
  render(r: THREE.WebGLRenderer, x: number, y: number) {
    U.uShadeAt.value.set(x + 1, -1, 5.6, 1 - Math.min(0.4, y * 0.12));
    for (const i of this.items) { i.mesh.matrix.copy(i.from.matrixWorld); i.mesh.matrixWorldNeedsUpdate = true; }
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam); r.setRenderTarget(null);
  }
}
