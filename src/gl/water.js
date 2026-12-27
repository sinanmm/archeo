// The reservoir: sky-table reflections, ray-marched reflections of the eroded hills, planar reflections of the site.
import * as THREE from 'three';
import { common, env } from './glsl.js';
import { clouds } from './sky.js';

function waveTexture() { // directional sum of sines, periodic, stored as slopes
  const N = 256, w = []; let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) { const k = 1.5 + 22 * R() ** 1.6, a = (R() - .5) * 2.3 + .5; w.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), 1 / (k + 2.5), R() * 6.28]); }
  const d = new Float32Array(N * N * 2); let mx = 0;
  for (const [kx, ky, A, p] of w) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = (kx * i + ky * j) / N * 6.2831853 + p, c = Math.cos(q) * A; d[(j * N + i) * 2] += c * kx; d[(j * N + i) * 2 + 1] += c * ky; }
  for (const v of d) mx = Math.max(mx, Math.abs(v)); const o = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { o[i * 4] = 127.5 + 127.5 * d[i * 2] / mx; o[i * 4 + 1] = 127.5 + 127.5 * d[i * 2 + 1] / mx; o[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(o, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export class Water extends THREE.Mesh {
  constructor(U, tex, steps) {
    const g = new THREE.PlaneGeometry(26000, 26000, 40, 40).rotateX(-Math.PI / 2);
    super(g, new THREE.ShaderMaterial({ uniforms: { ...U, tWave: { value: waveTexture() }, uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uFlow: tex.uFlow }, defines: { STEPS: steps },
      vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader: common + env + clouds + /* glsl */`
varying vec3 vP; uniform sampler2D tWave,uRefl,uFlow; uniform mat4 uReflM;
vec2 wv(vec2 p,float s,vec2 v){return texture2D(tWave,p/s+v*uTime).xy*2.-1.;}
void main(){float d=distance(vP,uCam);vec3 V=(uCam-vP)/d;vec2 p=vP.xz;float ht=textureLod(uTN,tuv(p),0.).b;float dep=max(-ht,0.);if(ht>3.)discard;
 float gust=texture2D(uNoise,p/900.+uTime*.0012).r;gust=smoothstep(.3,.7,gust);
 vec2 s=wv(p,31.,vec2(.011,.006))*.55+wv(p.yx,9.3,vec2(-.022,.017))*.55+wv(p,2.9,vec2(.05,.03))*.35*exp(-d/160.)+wv(p+7.,170.,vec2(.002,.003))*.5;
 s*=mix(.035,.13,gust)*smoothstep(0.,3.,dep+.4);float fl=1./(1.+d/900.);vec3 N=normalize(vec3(-s.x*mix(.35,1.,fl),1.,-s.y*mix(.35,1.,fl)));
 float nv=sat(dot(N,V));float F=.02+.98*pow(1.-nv,5.);vec3 R=reflect(-V,N);R.y=abs(R.y)+.002;R=normalize(R);
 vec3 rc=cloudDeck(skyLUT(R),R,.5);
 // march the reflected ray through the heightfield
 float t=12.,pt=0.;bool hit=false;for(int i=0;i<STEPS;i++){vec3 q=vP+R*t;float h=textureLod(uTN,tuv(q.xz),1.).b;if(q.y<h){hit=true;break;}if(q.y>1800.||t>9000.)break;pt=t;t+=max(14.,(q.y-h)*.7)+t*.045;}
 if(hit){for(int i=0;i<5;i++){float mt=(t+pt)*.5;vec3 q=vP+R*mt;if(q.y<textureLod(uTN,tuv(q.xz),0.).b)t=mt;else pt=mt;}vec3 q=vP+R*t;vec4 tn=textureLod(uTN,tuv(q.xz),1.);vec3 n=normalize(vec3(tn.x,sqrt(max(.02,1.-dot(tn.xy,tn.xy))),tn.y));
  vec3 al=mix(vec3(.026,.038,.012),vec3(.13,.115,.09),smoothstep(.3,.5,1.-n.y));float ao=textureLod(uFlow,tuv(q.xz),1.).b;
  rc=aerial(al*(envAt(n,1.)*ao+uSunCol/PI*sat(dot(n,uSunDir))*terrainShadow(q+vec3(0.,4.,0.))),q);}
 vec4 rp=uReflM*vec4(vP+vec3(N.x,0.,N.z)*min(d*.06,14.),1.);vec2 ru=rp.xy/rp.w;if(rp.w>0.&&all(greaterThan(ru,vec2(0.)))&&all(lessThan(ru,vec2(1.)))){vec4 rr=texture2D(uRefl,ru);rc=mix(rc,rr.rgb/max(rr.a,1e-3),sat(rr.a));}
 float sh=terrainShadow(vP+vec3(0.,1.,0.));
 // turbid monsoon-green body
 vec3 amb=envAt(vec3(0.,1.,0.),1.);vec3 deep=vec3(.010,.026,.021),shal=vec3(.20,.13,.075);vec3 body=(amb+uSunCol/PI*sat(uSunDir.y)*sh)*mix(shal*.8,deep,1.-exp(-dep*.55));
 vec3 c=mix(body,rc,F);
 // glitter: slope variance grows with distance
 vec3 H=normalize(V+uSunDir);float a=mix(.06,.17,sat(d/2500.))*mix(.7,1.2,gust);float a2=a*a;float nh=sat(dot(normalize(mix(N,vec3(0.,1.,0.),.25)),H));float D=a2/(PI*pow(nh*nh*(a2-1.)+1.,2.));float Fh=.02+.98*pow(1.-sat(dot(V,H)),5.);
 c+=uSunCol*min(D,40.)*Fh*sh*.25/max(.12,nv+uSunDir.y)*sat(uSunDir.y*14.+.05)*.5;
 float foam=smoothstep(.55,.0,dep+.25*sin(uTime*.7+texture2D(uNoise,p/40.).r*22.))*.35*smoothstep(.45,.7,texture2D(uNoise,p/5.).r);c=mix(c,vec3(.6)*(amb+uSunCol/PI*sh*sat(uSunDir.y)),foam);
 gl_FragColor=vec4(aerial(c,vP),.012);}` }));
    this.frustumCulled = false; this.renderOrder = 20;
  }
}
