// The finishing of the image, in light (linear, high range) until the very last step:
//  GLOBAL ILLUMINATION  light bounced between nearby surfaces, gathered from the picture itself, with contact occlusion
//  VOLUMETRIC LIGHT     sun shafts marched through mist, cut by the peaks, the clouds, the towers and the trees
//  DEPTH OF FIELD       a round lens blur driven by real focus distances
//  then bloom, AgX film response and grain. `samples` > 1 averages many jittered exposures into one frame.
import * as THREE from 'three';
import { common, siteShadow } from './glsl.js';
import { FullPass } from './pass.js';
const HF = { type: THREE.HalfFloatType, depthBuffer: false };
const recon = /* glsl */`uniform sampler2D tDepth;uniform mat4 uInvVP;varying vec2 vUv;vec3 wpos(vec2 uv,float z){vec4 q=uInvVP*vec4(vec3(uv,z)*2.-1.,1.);return q.xyz/q.w;}`;
const hash = 'float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}';

const shaftFS = common + siteShadow + recon + /* glsl */`
uniform vec4 uGodRay; uniform float uSiteOn; // density, shaft contrast, mist, frame jitter
float gap(vec3 P){vec3 a=normalize(cross(uSunDir,vec3(0.,1.,0.))),b=cross(uSunDir,a);vec2 q=vec2(dot(P,a),dot(P,b));float n=texture2D(uNoise,q/2300.+uTime*.0009).r*.62+texture2D(uNoise,q/760.+.3).r*.38;return mix(1.,smoothstep(.45,.565,n)*2.35+.01,uGodRay.y);}
void main(){float z=texture2D(tDepth,vUv).r;vec3 P=wpos(vUv,min(z,.99999)),d=P-uCam;float L=min(length(d),6500.);d=normalize(d);
 float mu=dot(d,uSunDir);float ph=hg(mu,.66)*.62+hg(mu,.12)*.38;vec3 amb=skyLUT(normalize(vec3(d.x,.12,d.z)))*.8;vec3 S=vec3(0.);float T=1.;float j=hash1(gl_FragCoord.xy+uGodRay.w+uSeed*19.7);float pt=0.;
 for(int i=0;i<STEPS;i++){float x=(float(i)+j)/float(STEPS);float t=L*x*x;float ds=max(t-pt,0.);pt=t;vec3 p=uCam+d*t;if(p.y<-1.)break;
  float n=texture2D(uNoise,p.xz/1700.+uTime*vec2(.0007,.0003)).r*.65+texture2D(uNoise,(p.xz+p.y*2.)/430.+uTime*.0016).g*.35;
  float den=uGodRay.x*(4.1e-5*exp(-max(p.y,0.)/760.)+uGodRay.z*5.4e-4*exp(-max(p.y,0.)/46.)*smoothstep(.46,.86,n));
  float v=smoothstep(-12.,26.,p.y-shadowHeight(p.xz))*gap(p);if(uSiteOn>.5&&v>.01)v*=siteShadowRaw(p);float a=1.-exp(-den*ds);S+=T*a*(uSunCol*ph*v*1.3+amb*.74);T*=1.-a;}
 gl_FragColor=vec4(S,T);}`;
const softFS = /* glsl */`varying vec2 vUv;uniform sampler2D tIn,tDepth;uniform vec3 uSunS;uniform float uSeed;float lz(vec2 u){float z=texture2D(tDepth,u).r;return 1./max(1.-z,1e-6);}uniform vec2 uPx;${hash}
void main(){vec2 d=(uSunS.xy-vUv);float l=length(d);d=d/max(l,1e-3)*min(l,.10)*uSunS.z;float zc=lz(vUv);vec4 c=texture2D(tIn,vUv)*.05;float w=.05;float j=h(gl_FragCoord.xy+uSeed*7.3);for(int i=0;i<10;i++){float x=(float(i)+j)/10.;vec2 o=d*(x-.35);vec2 b=vec2(cos(float(i)*2.4),sin(float(i)*2.4))*uPx*(1.+x);float zs=lz(vUv+o+b);float k=exp(-abs(zs-zc)/(.12*min(zc,zs)+1.)*1.);k=zc>4e3&&zs>4e3?1.:k;c+=texture2D(tIn,vUv+o+b)*k;w+=k;}gl_FragColor=c/w;}`;
// one bounce of light, gathered over the hemisphere of every point at two scales (a hand's reach and a room's reach)
const giFS = recon + /* glsl */`uniform sampler2D tCol;uniform vec3 uCam;uniform vec2 uPx;uniform mat4 uVP;uniform float uSeed;${hash}
void main(){float z=texture2D(tDepth,vUv).r;gl_FragColor=vec4(0.,0.,0.,1.);if(z>.99999)return;vec3 P=wpos(vUv,z);float d=distance(P,uCam);if(d>900.)return;
 vec2 e=uPx;vec3 r=wpos(vUv+vec2(e.x,0.),texture2D(tDepth,vUv+vec2(e.x,0.)).r)-P,l=P-wpos(vUv-vec2(e.x,0.),texture2D(tDepth,vUv-vec2(e.x,0.)).r),u=wpos(vUv+vec2(0.,e.y),texture2D(tDepth,vUv+vec2(0.,e.y)).r)-P,b=P-wpos(vUv-vec2(0.,e.y),texture2D(tDepth,vUv-vec2(0.,e.y)).r);
 vec3 dx=dot(r,r)<dot(l,l)?r:l,dy=dot(u,u)<dot(b,b)?u:b;vec3 N=normalize(cross(dx,dy));vec3 t=normalize(abs(N.y)<.9?cross(N,vec3(0.,1.,0.)):cross(N,vec3(1.,0.,0.))),bt=cross(N,t);
 float R0=clamp(d*.03,.30,4.),R1=clamp(d*.15,2.5,26.);float o=0.;vec3 g=vec3(0.);float ph=h(gl_FragCoord.xy+uSeed*13.1),p2=h(gl_FragCoord.yx+31.+uSeed*5.7);
 for(int i=0;i<NS;i++){float a=float(i)*2.39996+ph*6.283,q=(float(i)+p2)/float(NS);bool nr=(i&1)==0;float R=nr?R0:R1;vec3 v=vec3(cos(a)*sqrt(q),sin(a)*sqrt(q),sqrt(1.-q));vec3 D=t*v.x+bt*v.y+N*v.z;float k=fract(float(i)*.618034+ph);
  vec3 S=P+D*R*mix(.10,1.,k*k)+N*d*.0012;vec4 c=uVP*vec4(S,1.);if(c.w<=0.)continue;vec2 s=c.xy/c.w*.5+.5;if(any(lessThan(s,vec2(0.)))||any(greaterThan(s,vec2(1.))))continue;
  vec3 Q=wpos(s,texture2D(tDepth,s).r);float ds=distance(uCam,S)-distance(uCam,Q);float hit=step(.015*R,ds)*smoothstep(R*1.7,R*.5,ds);o+=hit*(nr?1.:.62);if(hit>0.){vec3 w=Q-P;g+=hit*min(texture2D(tCol,s).rgb,vec3(5.))*sat1(dot(N,w)/max(length(w),1e-3)*1.6+.1);}}
 float f=smoothstep(900.,420.,d);gl_FragColor=vec4(g/float(NS)*f,mix(1.,max(0.,1.-o/float(NS)*1.18),f));}`.replace('void main', 'float sat1(float x){return clamp(x,0.,1.);}\nvoid main');
const giBlur = /* glsl */`varying vec2 vUv;uniform sampler2D tIn,tDepth;uniform vec2 uPx;float lz(vec2 u){float z=texture2D(tDepth,u).r;return 1./max(1.-z,1e-6);}
void main(){float zc=lz(vUv);vec4 c=vec4(0.);float w=0.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 u=vUv+vec2(x,y)*uPx*1.35;float k=exp(-abs(lz(u)-zc)/(.035*zc)-float(x*x+y*y)*.16);c+=texture2D(tIn,u)*k;w+=k;}gl_FragColor=c/max(w,1e-4);}`;
// surfaces leave the brightness of their own colour in alpha, so bounced light is tinted by what it lands on
const compFS = /* glsl */`varying vec2 vUv;uniform sampler2D tCol,tShaft,tGI,tDepth;uniform vec2 uSPx;uniform float uExp;float lz(vec2 u){float z=texture2D(tDepth,u).r;return 1./max(1.-z,1e-6);}
void main(){vec4 q=texture2D(tCol,vUv);vec3 col=q.rgb;vec4 gi=texture2D(tGI,vUv);float A=q.a>.62?.11:q.a*2.;float lum=dot(col,vec3(.2126,.7152,.0722));vec3 alb=A*mix(vec3(1.),col/max(lum,1e-4),.5);
 float direct=smoothstep(.35,1.5,lum*uExp/max(A,.06));col*=mix(gi.a,1.,direct*.55);col+=alb*gi.rgb*1.55;
 float zc=lz(vUv);vec4 s=vec4(0.);float sw=0.;vec2 bu=vUv/uSPx-.5;vec2 bf=fract(bu);bu=(floor(bu)+.5)*uSPx;for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec2 u=bu+vec2(x,y)*uSPx;float zs=lz(u);float k=(x==0?1.-bf.x:bf.x)*(y==0?1.-bf.y:bf.y)+.002;k*=zc>4e3&&zs>4e3?1.:exp(-abs(zs-zc)/(.10*min(zc,zs)+.5))+1e-4;s+=texture2D(tShaft,u)*k;sw+=k;}s/=sw;
 gl_FragColor=vec4(min(col*s.a+s.rgb,vec3(400.)),1.);}`;
// gathers a disc whose radius is the circle of confusion at each depth; near things may spill over far ones, never the reverse
const dofFS = /* glsl */`varying vec2 vUv;uniform sampler2D tIn,tDepth;uniform vec2 uPx;uniform vec4 uLens;uniform vec2 uNF;uniform float uSeed;${hash} // focus distance, blur at infinity (px), near limit, spacing
float lin(vec2 u){float z=texture2D(tDepth,u).r;return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));}
float coc(float z){float c=uLens.y*(z-uLens.x)/z;return clamp(abs(c)-.25,0.,c<0.?uLens.z:uLens.y);}
void main(){float zc=lin(vUv),cc=coc(zc);vec3 c0=texture2D(tIn,vUv).rgb,c=c0;float n=1.,r=uLens.w*(.5+.5*h(gl_FragCoord.xy+uSeed*3.3)),a=h(gl_FragCoord.yx+uSeed*9.1)*6.283,R=max(uLens.y,uLens.z);
 for(int i=0;i<90;i++){if(r>R)break;vec2 u=vUv+vec2(cos(a),sin(a))*uPx*r;float zs=lin(u),cs=coc(zs);if(zs>zc)cs=min(cs,cc*2.);float m=smoothstep(r-.6,r+.6,cs);vec3 s=min(texture2D(tIn,u).rgb,vec3(24.));c+=mix(c/n,s,m);n+=1.;r+=uLens.w/r;a+=2.39996;}
 gl_FragColor=vec4(c/n,1.);}`;
const copyFS = 'varying vec2 vUv;uniform sampler2D tIn;uniform float uK;void main(){gl_FragColor=vec4(texture2D(tIn,vUv).rgb*uK,uK);}';
const down = /* glsl */`varying vec2 vUv;uniform sampler2D tIn;uniform vec2 uPx;uniform float uTh;void main(){vec3 c=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float w=(x==0?2.:1.)*(y==0?2.:1.);vec3 s=min(texture2D(tIn,vUv+vec2(x,y)*uPx).rgb,vec3(90.));if(uTh>0.)s*=smoothstep(uTh*.6,uTh*2.,max(s.r,max(s.g,s.b)));c+=s*w;}gl_FragColor=vec4(c/16.,1.);}`;
const up = /* glsl */`varying vec2 vUv;uniform sampler2D tIn,tAdd;uniform vec2 uPx;uniform float uW;void main(){vec3 c=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float w=(x==0?2.:1.)*(y==0?2.:1.);c+=texture2D(tIn,vUv+vec2(x,y)*uPx).rgb*w;}gl_FragColor=vec4(texture2D(tAdd,vUv).rgb+c/16.*uW,1.);}`;
const finalFS = /* glsl */`varying vec2 vUv;uniform sampler2D tCol,tBloom;uniform vec4 uGrade;uniform float uTime,uExp,uAsp;
${hash}
vec3 agx(vec3 c){const mat3 m=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);c=m*max(c,1e-6);c=clamp(log2(c),-12.47393,4.026069);c=(c+12.47393)/16.5;vec3 x=c,x2=x*x,x4=x2*x2;c=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;
 float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(uGrade.x));c=l+(c-l)*uGrade.y;const mat3 i=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return i*c;}
void main(){vec2 c=vUv-.5;float r2=dot(c,c);vec2 ca=c*r2*.0036;vec3 col=vec3(texture2D(tCol,vUv+ca).r,texture2D(tCol,vUv).g,texture2D(tCol,vUv-ca).b);col+=texture2D(tBloom,vUv).rgb*uGrade.z;
 vec2 vg=c*vec2(mix(1.,uAsp,.4),1.);col*=1.-dot(vg,vg)*.75;col*=uExp;col=max(agx(col),0.);
 float l=dot(col,vec3(.3,.6,.1));col+=(h(gl_FragCoord.xy+fract(uTime)*431.)-.5)*uGrade.w*mix(1.,.35,l);gl_FragColor=vec4(col,1.);}`;

export class Post {
  constructor(r, U, q) {
    this.r = r; this.U = U; this.q = q; const v = x => ({ value: x }), v2 = () => v(new THREE.Vector2()), rt = o => new THREE.WebGLRenderTarget(4, 4, o || HF); this.invVP = U.uInvVP; this.VP = v(new THREE.Matrix4());
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.msaa, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }); const D = U.tDepth; D.value = this.main.depthTexture;
    this.sh = rt(); this.sh2 = rt(); this.gi = rt(); this.gi2 = rt(); this.hdr = rt(); this.lens = rt(); this.bl = Array.from({ length: 6 }, () => rt()); this.bu = Array.from({ length: 5 }, () => rt());
    this.god = v(new THREE.Vector4(1, 1, 1, 0)); this.sunS = v(new THREE.Vector3()); this.siteOn = v(0); this.exp = v(1); this.focus = [1000, 0]; const S = U.uSeed;
    this.pS = new FullPass(shaftFS, { ...U, uGodRay: this.god, uSiteOn: this.siteOn }, { defines: { STEPS: q.shaft } }); this.pB = new FullPass(softFS, { tIn: v(this.sh.texture), tDepth: D, uSunS: this.sunS, uSeed: S, uPx: v2() });
    this.pG = new FullPass(giFS, { tCol: v(this.main.texture), tDepth: D, uInvVP: this.invVP, uVP: this.VP, uCam: U.uCam, uSeed: S, uPx: v2() }, { defines: { NS: q.gi || 8 } }); this.pGB = new FullPass(giBlur, { tIn: v(this.gi.texture), tDepth: D, uPx: v2() });
    this.pC = new FullPass(compFS, { tCol: v(this.main.texture), tShaft: v(this.sh2.texture), tGI: v(this.gi2.texture), tDepth: D, uSPx: v2(), uExp: this.exp });
    this.pL = new FullPass(dofFS, { tIn: v(this.hdr.texture), tDepth: D, uPx: v2(), uLens: v(new THREE.Vector4()), uNF: v2(), uSeed: S });
    this.pA = new FullPass(copyFS, { tIn: v(null), uK: v(1) }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.pD = new FullPass(down, { tIn: v(null), uPx: v2(), uTh: v(0) }); this.pU = new FullPass(up, { tIn: v(null), tAdd: v(null), uPx: v2(), uW: v(1) });
    this.pF = new FullPass(finalFS, { tCol: v(null), tBloom: v(this.bu[0].texture), uGrade: v(new THREE.Vector4(1.36, 1.19, .040, .022)), uTime: U.uTime, uExp: this.exp, uAsp: v(1) });
  }
  size(w, h) { this.w = w; this.h = h; this.main.setSize(w, h); this.hdr.setSize(w, h); this.lens.setSize(w, h); this.sum?.setSize(w, h); const s = this.q.shaftDiv, c = x => Math.max(2, Math.ceil(x)); this.sh.setSize(c(w / s), c(h / s)); this.sh2.setSize(c(w / s), c(h / s)); this.gi.setSize(c(w / 2), c(h / 2)); this.gi2.setSize(c(w / 2), c(h / 2)); this.bl.forEach((t, i) => t.setSize(c(w / 2 ** (i + 1)), c(h / 2 ** (i + 1)))); this.bu.forEach((t, i) => t.setSize(c(w / 2 ** (i + 1)), c(h / 2 ** (i + 1)))); this.pB.u.uPx.value.set(s / w, s / h); this.pG.u.uPx.value.set(1 / w, 1 / h); this.pGB.u.uPx.value.set(2 / w, 2 / h); this.pL.u.uPx.value.set(1 / w, 1 / h); this.pF.u.uAsp.value = w / h; this.pC.u.uSPx.value.set(1 / this.sh.width, 1 / this.sh.height); this.U.uRes.value.set(w, h); }
  // everything up to the lens, for one exposure
  expose(scene, cam) {
    const r = this.r; this.VP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.invVP.value.copy(this.VP.value).invert();
    r.setRenderTarget(this.main); r.clear(); cam.layers.set(0); r.render(scene, cam);
    const s = _s.copy(this.U.uSunDir.value).multiplyScalar(1e4).add(cam.position).applyMatrix4(this.VP.value), f = this.U.uSunDir.value.dot(cam.getWorldDirection(_t)); this.sunS.value.set(s.x * .5 + .5, s.y * .5 + .5, f > .05 ? 1 : .15);
    this.pS.render(r, this.sh); this.pB.render(r, this.sh2); if (this.q.ao) { this.pG.render(r, this.gi); this.pGB.render(r, this.gi2); } else { r.setRenderTarget(this.gi2); r.setClearColor(0, 1); r.clear(); }
    this.pC.render(r, this.hdr); let src = this.hdr; const px = this.focus[1] * this.h / 1440;
    if (px > .6 && this.q.lens) { this.pL.u.uLens.value.set(this.focus[0], px, Math.min(px * 1.15, 11 * this.h / 1440), this.q.lens); this.pL.u.uNF.value.set(cam.near, cam.far); this.pL.render(r, this.lens); src = this.lens; }
    // vapour, exhaust and lamp glow are light in the air: drawn after the lens, hidden by whatever stands in front of them
    r.setRenderTarget(src); cam.layers.set(1); r.render(scene, cam); cam.layers.set(0); return src;
  }
  render(scene, cam, out, samples = 1) {
    const r = this.r; let img;
    if (samples < 2) { this.U.uSeed.value = 0; img = this.expose(scene, cam); }
    else { this.sum ??= new THREE.WebGLRenderTarget(this.w, this.h, { ...HF }); r.setRenderTarget(this.sum); r.setClearColor(0, 0); r.clear(); r.setClearColor(0, 1); const P = cam.projectionMatrix, a = P.elements[8], b = P.elements[9];
      for (let i = 0; i < samples; i++) { this.U.uSeed.value = i + 1; P.elements[8] = a + ((i + .5) / samples - .5) * 2 / this.w; P.elements[9] = b + (radical(i + 1) - .5) * 2 / this.h; cam.projectionMatrixInverse.copy(P).invert(); this.pA.u.tIn.value = this.expose(scene, cam).texture; this.pA.u.uK.value = 1 / samples; this.pA.render(r, this.sum); }
      P.elements[8] = a; P.elements[9] = b; cam.projectionMatrixInverse.copy(P).invert(); this.U.uSeed.value = 0; img = this.sum; }
    let src = img.texture, w = this.w, h = this.h; this.bl.forEach((t, i) => { this.pD.u.tIn.value = src; this.pD.u.uPx.value.set(1 / w, 1 / h); this.pD.u.uTh.value = i ? 0 : 1.1; this.pD.render(r, t); src = t.texture; w = t.width; h = t.height; });
    for (let i = 4; i >= 0; i--) { this.pU.u.tIn.value = i === 4 ? this.bl[5].texture : this.bu[i + 1].texture; const q = i === 4 ? this.bl[5] : this.bu[i + 1]; this.pU.u.uPx.value.set(1 / q.width, 1 / q.height); this.pU.u.tAdd.value = this.bl[i].texture; this.pU.render(r, this.bu[i]); }
    this.pF.u.tCol.value = img.texture; this.pF.render(r, out || null); r.setRenderTarget(null);
  }
}
const radical = i => { let f = 1, r = 0; while (i) { f /= 2; r += f * (i & 1); i >>= 1; } return r; };
const _s = new THREE.Vector3(), _t = new THREE.Vector3();
