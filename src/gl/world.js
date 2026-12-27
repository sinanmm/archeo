import * as THREE from 'three';
import { loadTerrain, bakeShadow, Clipmap } from './terrain.js';
import { Sky, sunTransmittance } from './sky.js';
import { Water } from './water.js';
import { Forest } from './forest.js';
import { Jet } from './jet.js';
import { Site, SITE } from './site.js';
import { Post } from './post.js';
import { CAM, LIGHT, JET, SUN_AZ } from '../data/film.js';

const TIERS = {
  high: { msaa: 4, shaft: 34, shaftDiv: 3, ao: true, dens: 1, water: 22, vol: 34, clip: { n: 256, levels: 8, cell: .75 }, dpr: 1.75, refl: .5, seg: 96 },
  mid: { msaa: 4, shaft: 22, shaftDiv: 4, ao: true, dens: .72, water: 16, vol: 24, clip: { n: 160, levels: 8, cell: 1.25 }, dpr: 1.25, refl: .4, seg: 80 },
  low: { msaa: 2, shaft: 14, shaftDiv: 4, ao: false, dens: .42, water: 10, vol: 16, clip: { n: 96, levels: 8, cell: 2 }, dpr: 1.3, refl: .33, seg: 56 },
};
const rad = Math.PI / 180, ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// smooth keyframes on uneven spacing (cubic Hermite with averaged slopes)
function key(K, t, out) { const n = K.length; if (t <= K[0][0]) { for (let c = 1; c < K[0].length; c++) out[c - 1] = K[0][c]; return out; } if (t >= K[n - 1][0]) { for (let c = 1; c < K[0].length; c++) out[c - 1] = K[n - 1][c]; return out; } let i = 0; while (K[i + 1][0] < t) i++; const a = K[i], b = K[i + 1], h = b[0] - a[0], s = (t - a[0]) / h, p = K[i - 1], q = K[i + 2]; for (let c = 1; c < a.length; c++) { const d = (b[c] - a[c]) / h, d0 = p ? ((a[c] - p[c]) / (a[0] - p[0]) + d) / 2 : d, d1 = q ? ((q[c] - b[c]) / (q[0] - b[0]) + d) / 2 : d; const s2 = s * s, s3 = s2 * s; out[c - 1] = (2 * s3 - 3 * s2 + 1) * a[c] + (s3 - 2 * s2 + s) * h * d0 + (-2 * s3 + 3 * s2) * b[c] + (s3 - s2) * h * d1; } return out; }

export class World {
  constructor(canvas, tier = 'high') {
    this.q = TIERS[tier]; this.tier = tier; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false }); r.autoClear = false; r.info.autoReset = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.setClearColor(0, 1); r.setPixelRatio(1);
    if (!r.extensions.has('EXT_color_buffer_float') && !r.extensions.has('EXT_color_buffer_half_float')) throw new Error('no float targets'); r.extensions.has('OES_texture_float_linear');
    const v = x => ({ value: x }); this.U = { uTime: v(0), uSunE: v(20), uHaze: v(1), uMist: v(1), uErode: v(1), uLights: v(0), uCam: v(new THREE.Vector3()), uSunDir: v(new THREE.Vector3(0, .1, -1).normalize()), uSunCol: v(new THREE.Vector3()), uElevMix: v(new THREE.Vector4(1, 0, 0, 0)), uSky: v(null), uTN: v(null), uShadowH: v(null), uNoise: v(null), uHeight: v(null), uEnv: v(null), uEnvI: v(1), uEnvLod: v(4), uSiteShadow: v(null), uSiteM: v(new THREE.Matrix4()) };
    this.cam = new THREE.PerspectiveCamera(40, 1, .8, 32000); this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; this.scale = 1; this.mouse = new THREE.Vector2(); this.k = new Float64Array(10); this.lastElev = 99; this.envElev = 99;
  }
  async load(base, onProg = () => {}) {
    const U = this.U; let done = 0; const total = 15, tick = () => onProg(++done / total); const L = new THREE.ImageBitmapLoader(); L.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const tex = async (u, { flip = false, rep = true, mip = true, an = 8 } = {}) => { const im = await L.loadAsync(base + u); const t = new THREE.Texture(im); t.flipY = false; t.wrapS = t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.anisotropy = an; t.needsUpdate = true; tick(); return { value: t }; };
    const flipTex = async (u, o = {}) => { const im = await createImageBitmap(await (await fetch(base + u)).blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); const t = new THREE.Texture(im); t.flipY = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true; tick(); return { value: t }; };
    const [T, noise, uFlow, tCanopy, tGrass, tRock, tSoil, tShore, tHeights, trees, treesN, rooms, hero, mark] = await Promise.all([loadTerrain(base).then(t => (tick(), t)), tex('textures/noise.png'), tex('terrain/flow.webp', { rep: true }), tex('textures/canopy.webp'), tex('textures/grass.webp'), tex('textures/rock.webp'), tex('textures/soil.webp'), tex('textures/shore.webp'), tex('textures/heights.webp'), flipTex('textures/trees_rgb.webp'), flipTex('textures/trees_nra.webp'), flipTex('textures/rooms.webp'), flipTex('textures/hero.webp'), flipTex('brand/mark.png')]);
    uFlow.value.wrapS = uFlow.value.wrapT = THREE.MirroredRepeatWrapping; this.T = T; U.uNoise.value = noise.value; U.uHeight.value = T.height; U.uTN.value = T.TN; this.elevs = [7, 4.5, 2.2, .3]; U.uShadowH.value = bakeShadow(T, new THREE.Vector2(...SUN_AZ), this.elevs.map(e => e * rad));
    const TX = { uFlow, tCanopy, tGrass, tRock, tSoil, tShore, tHeights, trees, treesN, rooms, hero, mark }; const q = this.q; await 0; 
    this.sky = new Sky(this.r, U); this.clip = new Clipmap(U, TX, q.clip); this.water = new Water(U, TX, q.water); this.scene.add(this.sky.mesh, this.clip, this.water); tick();
    await new Promise(r => setTimeout(r)); this.forest = new Forest(T, U, TX, { density: q.dens }); this.scene.add(this.forest); await new Promise(r => setTimeout(r));
    this.site = new Site(U, TX, T, q); this.scene.add(this.site); await new Promise(r => setTimeout(r)); this.jet = new Jet(U, TX, q.vol); this.scene.add(this.jet);
    this.post = new Post(this.r, U, q); this.pm = new THREE.PMREMGenerator(this.r); this.cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }); this.cubeCam = new THREE.CubeCamera(1, 30000, this.cubeRT); this.cubeCam.position.set(420, 90, -300); this.scene.add(this.cubeCam);
    const face = () => { const t = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255]), 1, 1); t.needsUpdate = true; return t; }; const blank = new THREE.CubeTexture(Array.from({ length: 6 }, face)); blank.needsUpdate = true; U.uEnv.value = blank; this.reflRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); this.reflCam = new THREE.PerspectiveCamera(); this.water.material.uniforms.uRefl.value = this.reflRT.texture; this.light(0); this.capture(); this.capture(); this.scene.updateMatrixWorld(); onProg(1);
  }
  resize(w, h, dpr = Math.min(devicePixelRatio || 1, this.q.dpr)) { this.cw = w; this.ch = h; this.dpr = dpr; const W = Math.max(2, Math.round(w * dpr * this.scale)), H = Math.max(2, Math.round(h * dpr * this.scale)); this.r.setSize(W, H, false); this.cam.aspect = w / h; this.post.size(W, H); this.reflRT.setSize(Math.round(W * this.q.refl), Math.round(H * this.q.refl)); }
  // compile every program behind the loader so the first scroll is smooth
  async warm(onProg = () => {}) { const v = this.jet.visible; this.jet.visible = true; try { await this.r.compileAsync(this.scene, this.cam); } catch {} this.jet.visible = v; onProg(.6); let i = 0; for (const t of [.28, .5, .9, 0]) { this.render(t, 8, 1); onProg(.6 + ++i * .1); await new Promise(r => setTimeout(r)); } }
  light(t) {
    const U = this.U, L = key(LIGHT, t, this.k), e = L[0]; const el = e * rad; U.uSunDir.value.set(SUN_AZ[0] * Math.cos(el), Math.sin(el), SUN_AZ[1] * Math.cos(el)).normalize(); this.exp = L[1]; U.uMist.value = L[2]; U.uHaze.value = L[3]; U.uLights.value = L[4]; this.shaft = L[5];
    const tr = sunTransmittance(Math.max(el, -.012)), dim = ss(-1.6, .4, e); U.uSunCol.value.set(tr[0], tr[1], tr[2]).multiplyScalar(20 * dim);
    const E = this.elevs, m = [0, 0, 0, 0]; if (e >= E[0]) m[0] = 1; else if (e <= E[3]) m[3] = 1; else for (let i = 0; i < 3; i++) if (e <= E[i] && e > E[i + 1]) { const f = (e - E[i + 1]) / (E[i] - E[i + 1]); m[i] = f; m[i + 1] = 1 - f; } U.uElevMix.value.set(...m);
    if (Math.abs(e - this.lastElev) > .03) { this.sky.update(); this.lastElev = e; this.shadowDirty = true; } return e;
  }
  // IMAGE-BASED LIGHTING: photograph the valley itself into a cube, prefilter it, light everything with it
  capture() { const vis = [this.forest, this.site, this.jet].map(o => [o, o.visible]); vis.forEach(([o]) => o.visible = false); const c = this.U.uCam.value.clone(), s = this.U.uSunCol.value.clone(); this.U.uCam.value.copy(this.cubeCam.position); this.clip.update(this.cubeCam.position); this.r.clear(); const ac = this.r.autoClear; this.r.autoClear = true; this.sky.mesh.material.uniforms.uSunE.value = 0; this.cubeCam.update(this.r, this.scene); this.r.autoClear = ac; const i = this._ei = 1 - (this._ei ?? 0); this.envs ??= []; const e = this.envs[i] = this.pm.fromCubemap(this.cubeRT.texture, this.envs[i] || null); this.U.uEnv.value = e.texture; this.U.uEnvLod.value = e.texture.mipmaps.length - 1; vis.forEach(([o, v]) => o.visible = v); this.U.uCam.value.copy(c); this.envElev = this.lastElev; this.clip.update(c); }
  pose(t) {
    const c = this.cam, k = this.k, lg = this.site.loggia, asp = this.cw / this.ch; const f0 = key(CAM, t, k); _p.set(k[0], k[1], k[2]); _q.set(k[3], k[4], k[5]); let fov = k[6];
    // last movement: square up to the loggia, then walk through its glass
    if (t > .70) { const n = lg.n, side = lg.X; const end = Math.tan(17 * rad), D = Math.min(lg.w / 2 / (end * asp), lg.h / 2 / end); const s = ss(.72, .90, t), z = ss(.80, .966, t); const dist = 62 * (1 - z) ** 1.6 + D * .985 * (1 - (1 - z) ** 1.6) , off = 16 * (1 - ss(.74, .93, t)); _a.copy(lg.c).addScaledVector(n, dist + 0).addScaledVector(side, -off); _a.y += -7 * (1 - ss(.76, .94, t)); _p.lerp(_a, ss(.70, .82, t)); _q.lerp(lg.c, ss(.70, .80, t)); fov += (34 - fov) * s; }
    if (asp < 1) fov = 2 * Math.atan(Math.tan(fov * rad / 2) * (t < .8 ? Math.min(1.45, 1 / Math.sqrt(asp) * 1.02) : 1 + (Math.min(1.45, 1 / Math.sqrt(asp) * 1.02) - 1) * (1 - ss(.8, .95, t)))) / rad;
    this.basePos = _p; c.position.copy(_p); c.up.set(0, 1, 0); c.lookAt(_q); c.updateMatrixWorld(); _r.setFromMatrixColumn(c.matrixWorld, 0); _u.setFromMatrixColumn(c.matrixWorld, 1); c.getWorldDirection(_f);
    // falcon rides the un-shaken frame
    const vis = t > JET[0][0] && t < JET[JET.length - 1][0]; this.jet.visible = vis; if (vis) { key(JET, t, k); const wide = asp < 1 ? .42 : 1, fw = asp < 1 ? 1.45 : 1; const time = this.U.uTime.value; this.jet.position.copy(_p).addScaledVector(_r, k[0] * wide + Math.sin(time * .9) * .07).addScaledVector(_u, k[1] + Math.sin(time * 1.3) * .06).addScaledVector(_f, k[2] * fw); const h = Math.atan2(_f.x, _f.z) + k[3] * rad; _e.set(-k[4] * rad, h, k[5] * rad + Math.sin(time * .7) * .012, 'YXZ'); this.jet.quaternion.setFromEuler(_e); const j = this.jet; const cone = ss(.218, .245, t) * (1 - ss(.318, .345, t)); j.cone.amt.value = cone * 1.05; j.cone.mesh.visible = cone > .01; const bn = ss(.20, .23, t); j.fx.uBurn.value = .45 + bn; j.plume.amt.value = .35 + .9 * bn; j.vAmt.value = ss(.185, .225, t); j.curve.value.set(Math.sin(k[5] * rad) * -1.2, 1.1, 0); j.sync(); }
    const mx = 1 - ss(.86, .97, t), dF = t > .15 && t < .4 ? .4 : 1.4; c.position.addScaledVector(_r, this.mouse.x * dF * mx).addScaledVector(_u, -this.mouse.y * dF * .6 * mx); const g = this.T.at(c.position.x, c.position.z); if (c.position.y < g + 9 && t < .7) c.position.y = g + 9; c.lookAt(_q);
    c.fov = fov; c.near = t > .7 ? .35 : .8; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.U.uCam.value.copy(c.position);
  }
  render(t, time, intro = 1) {
    if (!this.post) return; const U = this.U, r = this.r; r.info.reset(); U.uTime.value = time; const e = this.light(t); U.uErode.value = intro; this.pose(t); this.clip.update(this.cam.position);
    const b = ss(.40, .625, t) * .995 + ss(.62, .64, t) * .105; if (this.site.setBuild(b)) this.shadowDirty = true; this.site.setDoors(ss(.83, .93, t)); this.site.visible = t > .02; const near = t > .36; this.site.ghost.visible = b > 0 && b < 1.02;
    if (Math.abs(e - this.envElev) > .45 && (!this._cap || performance.now() - this._cap > 180 || this.still)) { this.capture(); this._cap = performance.now(); }
    if (this.shadowDirty && near) { this.site.renderShadow(r); this.shadowDirty = false; } else if (this.shadowDirty && !this._s0) { this.site.renderShadow(r); this._s0 = 1; }
    // planar reflection of the headland
    if (t > .2 && t < .8 && this.cam.position.y < 160) { const c = this.cam, m = this.reflCam; m.fov = c.fov; m.aspect = c.aspect; m.near = 1; m.far = 4000; m.updateProjectionMatrix(); m.position.copy(c.position); m.position.y *= -1; _q2.copy(_q); _a.copy(c.position).add(c.getWorldDirection(_t)); m.up.set(0, -1, 0); _a.y *= -1; m.lookAt(_a); m.updateMatrixWorld(); const cp = U.uCam.value.clone(); U.uCam.value.copy(m.position); this.site.uRefl.value = 1; r.setRenderTarget(this.reflRT); r.setClearColor(0, 0); r.clear(); const hide = [this.sky.mesh, this.clip, this.water, this.forest, this.jet].map(o => [o, o.visible]); hide.forEach(([o]) => o.visible = false); r.render(this.scene, m); hide.forEach(([o, v]) => o.visible = v); r.setClearColor(0, 1); this.site.uRefl.value = 0; U.uCam.value.copy(cp); this.water.material.uniforms.uReflM.value.multiplyMatrices(_bias, m.projectionMatrix).multiply(m.matrixWorldInverse); this._rf = 1; }
    else if (this._rf) { r.setRenderTarget(this.reflRT); r.setClearColor(0, 0); r.clear(); r.setClearColor(0, 1); this._rf = 0; }
    this.post.god.value.set(1, this.shaft, U.uMist.value, (time * 60 | 0) % 64 * 1.7); this.post.pF.u.uExp.value = this.exp * .92; this.post.render(this.scene, this.cam);
  }
}
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _q2 = new THREE.Vector3(), _a = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3(), _t = new THREE.Vector3(), _e = new THREE.Euler(), _bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
