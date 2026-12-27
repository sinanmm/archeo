// Forest: relit impostors of procedurally grown trees, scattered by what the erosion left behind.
import * as THREE from 'three';
import { common, env, siteShadow } from './glsl.js';

export const treeMat = (U, tex) => new THREE.ShaderMaterial({
  uniforms: { ...U, tRGB: tex.trees, tNRA: tex.treesN, uFade: { value: new THREE.Vector4(0, 0, 1e9, 1e9) } }, side: THREE.DoubleSide, alphaToCoverage: true,
  vertexShader: common + /* glsl */`
attribute vec4 iPos; attribute vec4 iDat; uniform vec4 uFade; varying vec2 vUv; varying vec3 vP,vR,vF; varying vec4 vD; varying float vH,vS;
void main(){vec3 c=iPos.xyz;vec3 to=uCam-c;float d=length(to);float k=smoothstep(uFade.x,uFade.y,d+(iDat.w-.5)*120.)*(1.-smoothstep(uFade.z,uFade.w,d+(iDat.w-.5)*160.));
 vec3 f=normalize(vec3(to.x,0.,to.z)+1e-4);vec3 r=vec3(f.z,0.,-f.x);float el=clamp(to.y/d,-.1,.95);vec3 up=normalize(vec3(0.,1.,0.)-f*el*.62);
 float s=iPos.w*k*smoothstep(.50+.32*iDat.w,.68+.32*iDat.w,uErode);float mir=iDat.w>.5?1.:-1.;vec2 q=position.xy;float sway=sin(uTime*1.1+c.x*.05+c.z*.07)*.012*q.y*q.y;vec3 p=c+r*(q.x*s+sway*s)+up*q.y*s*(1.+.0*el)-vec3(0.,s*.03,0.);
 float kd=iDat.x;vec2 cell=vec2(mod(kd,4.),1.-floor(kd/4.));vUv=(cell+vec2(q.x*mir+.5,q.y))/vec2(4.,2.);vH=q.y;vP=p;vR=r*mir;vF=f;vD=iDat;vS=s;if(k<.01)p=vec3(0.,-1e5,0.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader: common + env + siteShadow + /* glsl */`
uniform sampler2D tRGB,tNRA; varying vec2 vUv; varying vec3 vP,vR,vF; varying vec4 vD; varying float vH,vS;
void main(){vec3 na=texture2D(tNRA,vUv,-.6).rgb;float lod=length(fwidth(vUv)*vec2(2048.,1024.));float a=na.b*(1.+min(lod*.10,.9));float al=sat((a-.42)/max(fwidth(a),.02)+.5);if(al<.12)discard;
 vec3 alb=texture2D(tRGB,vUv,-.5).rgb;alb*=alb;alb=mix(alb,alb*vec3(1.30,1.06,.66),vD.y)*mix(.55,1.05,vD.z);alb=mix(vec3(dot(alb,vec3(.3,.6,.1))),alb,.86);
 vec2 n=na.rg*2.-1.;float nz=sqrt(max(0.,1.-dot(n,n)));vec3 Y=vec3(0.,1.,0.);vec3 cu=normalize(Y*.971-vF*.238),cb=normalize(Y*.238+vF*.971);vec3 N=normalize(vR*n.x+cu*n.y+cb*nz);
 vec3 V=normalize(uCam-vP);float sh=terrainShadow(vP);if(sh>.01)sh*=mix(.12,1.,siteShadowAt(vP+uSunDir*vS*.30,N));float nl=dot(N,uSunDir);float ao=mix(.30,1.,smoothstep(.12,.62,vH));
 vec3 E=envAt(N,1.)*ao+uSunCol/PI*sh*(sat(nl)*.95+.05)*mix(.6,1.,ao);vec3 c=alb*E;
 float tr=pow(sat(dot(-V,uSunDir)),3.)*.75+sat(-nl)*.22;c+=alb*vec3(1.2,1.12,.40)*uSunCol*sh*tr*.13*ao;c+=envAt(reflect(-V,N),.6)*.018*ao;
 gl_FragColor=vec4(aerial(c,vP),al);}` });

// the same trees seen from the sun, so they throw shadows on the lawns, the walls and each other
export const treeShadowMat = (U, tex) => new THREE.ShaderMaterial({ uniforms: { ...U, tNRA: tex.treesN }, side: THREE.DoubleSide,
  vertexShader: common + `uniform mat4 uSiteM;attribute vec4 iPos,iDat;varying vec2 vUv;void main(){vec3 f=normalize(vec3(uSunDir.x,0.,uSunDir.z)),r=vec3(f.z,0.,-f.x);float s=iPos.w*smoothstep(.50+.32*iDat.w,.68+.32*iDat.w,uErode);vec3 p=iPos.xyz+r*position.x*s+vec3(0.,position.y*s-s*.03,0.);float mir=iDat.w>.5?1.:-1.,kd=iDat.x;vUv=(vec2(mod(kd,4.),1.-floor(kd/4.))+vec2(position.x*mir+.5,position.y))/vec2(4.,2.);gl_Position=uSiteM*vec4(p,1.);}`,
  fragmentShader: 'uniform sampler2D tNRA;varying vec2 vUv;void main(){if(texture2D(tNRA,vUv).b<.42)discard;gl_FragColor=vec4(1.);}' });

const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
export function treeMesh(list, mat) {
  const g = quad(), n = list.length, P = new Float32Array(n * 4), D = new Float32Array(n * 4), b = new THREE.Box3(), v = new THREE.Vector3();
  list.forEach((t, i) => { P.set(t.slice(0, 4), i * 4); D.set(t.slice(4, 8), i * 4); b.expandByPoint(v.set(t[0], t[1], t[2])); });
  g.setAttribute('iPos', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('iDat', new THREE.InstancedBufferAttribute(D, 4)); g.instanceCount = n; b.expandByScalar(30); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere());
  const m = new THREE.Mesh(g, mat); m.renderOrder = 5; return m;
}
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export { rng };

export class Forest extends THREE.Group {
  constructor(T, U, tex, { density = 1 } = {}) {
    super(); const R = rng(42), near = treeMat(U, tex), far = treeMat(U, tex); near.uniforms.uFade.value.set(-2, -1, 1150, 1350); far.uniforms.uFade.value.set(900, 1150, 4300, 5000);
    const slope = (x, z) => Math.hypot(T.at(x + 9, z) - T.at(x - 9, z), T.at(x, z + 9) - T.at(x, z - 9)) / 18;
    const fill = (step, ch, x0, x1, z0, z1, mat, gen) => { const B = new Map(); for (let z = z0; z < z1; z += step) for (let x = x0; x < x1; x += step) { const X = x + (R() - .5) * step * 1.3, Z = z + (R() - .5) * step * 1.3, t = gen(X, Z); if (!t) continue; const k = Math.floor(X / ch) + ',' + Math.floor(Z / ch); (B.get(k) || B.set(k, []).get(k)).push(t); } for (const l of B.values()) this.add(treeMesh(l, mat)); };
    const clump = (x, z) => .5 + .5 * Math.sin(x * .011 + Math.sin(z * .017) * 2) * Math.sin(z * .013 + Math.sin(x * .009) * 2);
    fill(8.6 / Math.sqrt(density), 420, -900, 1900, -2100, 2700, near, (x, z) => { const h = T.at(x, z); if (h < .7 || h > 760) return; const ds = Math.hypot(x - 760, z + 600); if (ds < 201) return; const s = slope(x, z); if (R() < (s - .55) * 1.6) return; const c = clump(x, z); if (R() > .55 + .55 * c) return;
      const shore = h < 14 && s < .6; let k, sz; if (shore && R() < .42) { k = R() < .5 ? 4 : 5; sz = 15 + R() * 7; } else if (R() < .025) { k = 4; sz = 17 + R() * 5; } else { k = R() < .45 ? 0 : R() < .75 ? 1 : 2; sz = 11 + R() * 8 + c * 3; } return [x, h, z, sz, k, R() ** 3 * .9, R(), R()]; });
    fill(21 / Math.sqrt(density), 1100, -3600, 4200, -5600, 3300, far, (x, z) => { const h = T.at(x, z); if (h < 2 || h > 900) return; if (Math.hypot(x - 760, z + 600) < 230) return; const s = slope(x, z); if (R() < (s - .6) * 1.5) return; if (R() > .5 + .6 * clump(x, z)) return; if (h > 220 && h - (T.at(x + 90, z) + T.at(x - 90, z) + T.at(x, z + 90) + T.at(x, z - 90)) / 4 > 9) return; return [x, h - 2, z, 20 + R() * 9, 3, R() ** 3 * .8, R(), R()]; });
  }
}
