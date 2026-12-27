import * as THREE from 'three';
const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const cam = new THREE.Camera(); const sc = new THREE.Scene(); const mesh = new THREE.Mesh(tri); mesh.frustumCulled = false; sc.add(mesh);
export class FullPass {
  constructor(fs, uniforms, opt = {}) { this.m = new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: fs, depthTest: false, depthWrite: false, ...opt }); }
  get u() { return this.m.uniforms; }
  render(r, target) { mesh.material = this.m; const p = r.getRenderTarget(); r.setRenderTarget(target); r.render(sc, cam); r.setRenderTarget(p); }
}
