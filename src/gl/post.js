// CREPUSCULAR RAYS and the finishing of the image: volumetric sun shafts through mist, shadowed by the
// eroded peaks and by cloud gaps; contact occlusion; bloom; AgX film response; grain.
import * as THREE from 'three';
import { common } from './glsl.js';
import { FullPass } from './pass.js';
const HF = { type: THREE.HalfFloatType, depthBuffer: false };
const recon = /* glsl */`uniform sampler2D tDepth;uniform mat4 uInvVP;varying vec2 vUv;vec3 wpos(vec2 uv,float z){vec4 q=uInvVP*vec4(vec3(uv,z)*2.-1.,1.);return q.xyz/q.w;}`;

const shaftFS = common + recon + /* glsl */`
uniform vec4 uGodRay; // density, shaft contrast, mist, frame jitter
float gap(vec3 P){vec3 a=normalize(cross(uSunDir,vec3(0.,1.,0.))),b=cross(uSunDir,a);vec2 q=vec2(dot(P,a),dot(P,b));float n=texture2D(uNoise,q/2300.+uTime*.0009).r*.62+texture2D(uNoise,q/820.+.3).r*.38;return mix(1.,smoothstep(.44,.57,n)*2.1+.02,uGodRay.y);}
void main(){float z=texture2D(tDepth,vUv).r;vec3 P=wpos(vUv,min(z,.99999)),d=P-uCam;float L=min(length(d),z>.99998?6500.:6500.);d=normalize(d);
 float mu=dot(d,uSunDir);float ph=hg(mu,.60)*.62+hg(mu,.12)*.38;vec3 amb=skyLUT(normalize(vec3(d.x,.12,d.z)))*.8;vec3 S=vec3(0.);float T=1.;float j=hash1(gl_FragCoord.xy+uGodRay.w);float pt=0.;
 for(int i=0;i<STEPS;i++){float x=(float(i)+j)/float(STEPS);float t=L*x*x;float ds=max(t-pt,0.);pt=t;vec3 p=uCam+d*t;if(p.y<-1.)break;
  float n=texture2D(uNoise,p.xz/1700.+uTime*vec2(.0007,.0003)).r*.65+texture2D(uNoise,(p.xz+p.y*2.)/430.+uTime*.0016).g*.35;
  float den=uGodRay.x*(3.9e-5*exp(-max(p.y,0.)/760.)+uGodRay.z*5.2e-4*exp(-max(p.y,0.)/46.)*smoothstep(.46,.86,n));
  float v=smoothstep(-12.,26.,p.y-shadowHeight(p.xz))*gap(p);float a=1.-exp(-den*ds);S+=T*a*(uSunCol*ph*v*1.25+amb*.8);T*=1.-a;}
 gl_FragColor=vec4(S,T);}`;
const softFS = /* glsl */`varying vec2 vUv;uniform sampler2D tIn,tDepth;uniform vec3 uSunS;float lz(vec2 u){float z=texture2D(tDepth,u).r;return 1./max(1.-z,1e-6);}uniform vec2 uPx;float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){vec2 d=(uSunS.xy-vUv);float l=length(d);d=d/max(l,1e-3)*min(l,.10)*uSunS.z;float zc=lz(vUv);vec4 c=texture2D(tIn,vUv)*.05;float w=.05;float j=h(gl_FragCoord.xy);for(int i=0;i<10;i++){float x=(float(i)+j)/10.;vec2 o=d*(x-.35);vec2 b=vec2(cos(float(i)*2.4),sin(float(i)*2.4))*uPx*(1.+x);float zs=lz(vUv+o+b);float k=exp(-abs(zs-zc)/(.12*min(zc,zs)+1.)*1.);k=zc>4e3&&zs>4e3?1.:k;c+=texture2D(tIn,vUv+o+b)*k;w+=k;}gl_FragColor=c/w;}`;
const aoFS = recon + /* glsl */`uniform vec3 uCam;uniform vec2 uPx;uniform mat4 uVP;float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){float z=texture2D(tDepth,vUv).r;if(z>.99999){gl_FragColor=vec4(1.);return;}vec3 P=wpos(vUv,z);float d=distance(P,uCam);if(d>520.){gl_FragColor=vec4(1.);return;}
 vec2 e=uPx;vec3 r=wpos(vUv+vec2(e.x,0.),texture2D(tDepth,vUv+vec2(e.x,0.)).r)-P,l=P-wpos(vUv-vec2(e.x,0.),texture2D(tDepth,vUv-vec2(e.x,0.)).r),u=wpos(vUv+vec2(0.,e.y),texture2D(tDepth,vUv+vec2(0.,e.y)).r)-P,b=P-wpos(vUv-vec2(0.,e.y),texture2D(tDepth,vUv-vec2(0.,e.y)).r);
 vec3 dx=dot(r,r)<dot(l,l)?r:l,dy=dot(u,u)<dot(b,b)?u:b;vec3 N=normalize(cross(dx,dy));float R=clamp(d*.05,.5,5.);float o=0.;float ph=h(gl_FragCoord.xy)*6.283;
 for(int i=0;i<12;i++){float a=float(i)*2.39996+ph,q=(float(i)+.6)/12.;vec3 v=vec3(cos(a)*sqrt(1.-q*q),sin(a)*sqrt(1.-q*q),q);vec3 t=normalize(abs(N.y)<.9?cross(N,vec3(0.,1.,0.)):cross(N,vec3(1.,0.,0.))),bt=cross(N,t);vec3 S=P+(t*v.x+bt*v.y+N*v.z)*R*mix(.12,1.,fract(float(i)*.618+ph));vec4 c=uVP*vec4(S,1.);vec2 s=c.xy/c.w*.5+.5;float zs=texture2D(tDepth,s).r;vec3 Q=wpos(s,zs);float ds=distance(uCam,S)-distance(uCam,Q);o+=step(.02*R,ds)*smoothstep(R*2.2,R*.6,ds);}
 gl_FragColor=vec4(mix(1.,1.-o/12.*1.15,smoothstep(520.,260.,d)));}`;
const down = /* glsl */`varying vec2 vUv;uniform sampler2D tIn;uniform vec2 uPx;uniform float uTh;void main(){vec3 c=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float w=(x==0?2.:1.)*(y==0?2.:1.);vec3 s=min(texture2D(tIn,vUv+vec2(x,y)*uPx).rgb,vec3(60.));if(uTh>0.)s*=smoothstep(uTh*.6,uTh*2.,max(s.r,max(s.g,s.b)));c+=s*w;}gl_FragColor=vec4(c/16.,1.);}`;
const up = /* glsl */`varying vec2 vUv;uniform sampler2D tIn,tAdd;uniform vec2 uPx;uniform float uW;void main(){vec3 c=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float w=(x==0?2.:1.)*(y==0?2.:1.);c+=texture2D(tIn,vUv+vec2(x,y)*uPx).rgb*w;}gl_FragColor=vec4(texture2D(tAdd,vUv).rgb+c/16.*uW,1.);}`;
const finalFS = /* glsl */`varying vec2 vUv;uniform sampler2D tCol,tShaft,tAO,tBloom,tDepth;uniform vec2 uSPx;float lz(vec2 u){float z=texture2D(tDepth,u).r;return 1./max(1.-z,1e-6);}uniform vec2 uPx;uniform vec4 uGrade;uniform float uTime,uExp,uFade,uAsp;uniform vec3 uTint;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 agx(vec3 c){const mat3 m=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);c=m*max(c,1e-6);c=clamp(log2(c),-12.47393,4.026069);c=(c+12.47393)/16.5;vec3 x=c,x2=x*x,x4=x2*x2;c=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;
 float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(uGrade.x));c=l+(c-l)*uGrade.y;const mat3 i=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return i*c;}
void main(){vec2 c=vUv-.5;float r2=dot(c,c);vec2 ca=c*r2*.0045;vec3 col=vec3(texture2D(tCol,vUv+ca).r,texture2D(tCol,vUv).g,texture2D(tCol,vUv-ca).b);
 vec4 ao4=vec4(texture2D(tAO,vUv+uPx*vec2(1.5,.5)).r,texture2D(tAO,vUv+uPx*vec2(-1.5,-.5)).r,texture2D(tAO,vUv+uPx*vec2(.5,-1.5)).r,texture2D(tAO,vUv+uPx*vec2(-.5,1.5)).r);col*=mix(1.,dot(ao4,vec4(.25)),.85);
 float zc=lz(vUv);vec4 s=vec4(0.);float sw=0.;vec2 bu=vUv/uSPx-.5;vec2 bf=fract(bu);bu=(floor(bu)+.5)*uSPx;for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec2 u=bu+vec2(x,y)*uSPx;float zs=lz(u);float k=(x==0?1.-bf.x:bf.x)*(y==0?1.-bf.y:bf.y)+.002;k*=zc>4e3&&zs>4e3?1.:exp(-abs(zs-zc)/(.10*min(zc,zs)+.5))+1e-4;s+=texture2D(tShaft,u)*k;sw+=k;}s/=sw;col=col*s.a+s.rgb;col+=texture2D(tBloom,vUv).rgb*uGrade.z;
 vec2 vg=c*vec2(mix(1.,uAsp,.4),1.);col*=1.-dot(vg,vg)*.75;col*=uExp*uTint;col=agx(col);col=pow(max(col,0.),vec3(1.));
 float l=dot(col,vec3(.3,.6,.1));col+=(h(gl_FragCoord.xy+fract(uTime)*431.)-.5)*.034*mix(1.,.35,l);col*=uFade;gl_FragColor=vec4(col,1.);}`;

export class Post {
  constructor(r, U, q) {
    this.r = r; this.U = U; this.q = q; const v = x => ({ value: x }); this.invVP = v(new THREE.Matrix4()); this.VP = v(new THREE.Matrix4());
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.msaa, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }); const D = v(this.main.depthTexture);
    this.sh = new THREE.WebGLRenderTarget(4, 4, HF); this.sh2 = new THREE.WebGLRenderTarget(4, 4, HF); this.ao = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.bl = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(4, 4, HF)); this.bu = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, HF));
    this.god = v(new THREE.Vector4(1, 1, 1, 0)); this.sunS = v(new THREE.Vector3());
    this.pS = new FullPass(shaftFS, { ...U, tDepth: D, uInvVP: this.invVP, uGodRay: this.god }, { defines: { STEPS: q.shaft } }); this.pB = new FullPass(softFS, { tIn: v(this.sh.texture), tDepth: D, uSunS: this.sunS, uPx: v(new THREE.Vector2()) });
    this.pA = new FullPass(aoFS, { tDepth: D, uInvVP: this.invVP, uVP: this.VP, uCam: U.uCam, uPx: v(new THREE.Vector2()) }); this.pD = new FullPass(down, { tIn: v(null), uPx: v(new THREE.Vector2()), uTh: v(0) }); this.pU = new FullPass(up, { tIn: v(null), tAdd: v(null), uPx: v(new THREE.Vector2()), uW: v(1) });
    this.pF = new FullPass(finalFS, { tCol: v(this.main.texture), tShaft: v(this.sh2.texture), tAO: v(this.ao.texture), tBloom: v(this.bu[0].texture), tDepth: D, uSPx: v(new THREE.Vector2()), uPx: v(new THREE.Vector2()), uGrade: v(new THREE.Vector4(1.34, 1.26, .032, 0)), uTime: U.uTime, uExp: v(1), uFade: v(1), uAsp: v(1), uTint: v(new THREE.Vector3(1, 1, 1)) });
  }
  size(w, h) { this.w = w; this.h = h; this.main.setSize(w, h); const s = this.q.shaftDiv, c = x => Math.max(2, Math.ceil(x)); this.sh.setSize(c(w / s), c(h / s)); this.sh2.setSize(c(w / s), c(h / s)); this.ao.setSize(c(w / 2), c(h / 2)); this.bl.forEach((t, i) => t.setSize(c(w / 2 ** (i + 1)), c(h / 2 ** (i + 1)))); this.bu.forEach((t, i) => t.setSize(c(w / 2 ** (i + 1)), c(h / 2 ** (i + 1)))); this.pB.u.uPx.value.set(s / w, s / h); this.pA.u.uPx.value.set(1 / w, 1 / h); this.pF.u.uPx.value.set(2 / w, 2 / h); this.pF.u.uAsp.value = w / h; this.pF.u.uSPx.value.set(1 / this.sh.width, 1 / this.sh.height); }
  render(scene, cam, out) {
    const r = this.r; this.VP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.invVP.value.copy(this.VP.value).invert();
    r.setRenderTarget(this.main); r.clear(); r.render(scene, cam);
    const s = _s.copy(this.U.uSunDir.value).multiplyScalar(1e4).add(cam.position).applyMatrix4(this.VP.value); const f = this.U.uSunDir.value.dot(cam.getWorldDirection(_t)); this.sunS.value.set(s.x * .5 + .5, s.y * .5 + .5, f > .05 ? 1 : .15);
    this.pS.render(r, this.sh); this.pB.render(r, this.sh2); if (this.q.ao) this.pA.render(r, this.ao); else { r.setRenderTarget(this.ao); r.setClearColor(0xffffff, 1); r.clear(); r.setClearColor(0, 1); }
    let src = this.main.texture, w = this.w, h = this.h; this.bl.forEach((t, i) => { this.pD.u.tIn.value = src; this.pD.u.uPx.value.set(1 / w, 1 / h); this.pD.u.uTh.value = i ? 0 : 1.1; this.pD.render(r, t); src = t.texture; w = t.width; h = t.height; });
    for (let i = 4; i >= 0; i--) { this.pU.u.tIn.value = i === 4 ? this.bl[5].texture : this.bu[i + 1].texture; const q = i === 4 ? this.bl[5] : this.bu[i + 1]; this.pU.u.uPx.value.set(1 / q.width, 1 / q.height); this.pU.u.tAdd.value = this.bl[i].texture; this.pU.render(r, this.bu[i]); }
    this.pF.render(r, out || null); r.setRenderTarget(null);
  }
}
const _s = new THREE.Vector3(), _t = new THREE.Vector3();
