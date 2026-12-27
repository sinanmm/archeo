// RAYLEIGH SCATTERING — single scattering through a spherical atmosphere (Rayleigh + Mie + ozone),
// integrated per texel into a sky-view table whenever the sun moves, then drawn with two cloud decks.
import * as THREE from 'three';
import { common } from './glsl.js';
import { FullPass } from './pass.js';

const BR = [5.802e-3, 13.558e-3, 33.1e-3], BO = [0.65e-3, 1.881e-3, 0.085e-3], BM = 7e-3, RE = 6360, RA = 6460;
// sun colour reaching the ground: the same optical depth integral, on the CPU
export function sunTransmittance(elev, alt = 0.3) {
  let r = 0, m = 0, o = 0; const y0 = RE + alt, s = Math.sin(elev), c = Math.cos(elev);
  const L = -y0 * s + Math.sqrt(y0 * y0 * s * s - y0 * y0 + RA * RA), n = 60;
  for (let i = 0; i < n; i++) { const t = (i + .5) / n * L, h = Math.max(0, Math.hypot(c * t, y0 + s * t) - RE), d = L / n; r += Math.exp(-h / 8) * d; m += Math.exp(-h / 1.2) * d; o += Math.max(0, 1 - Math.abs(h - 25) / 15) * d; }
  return BR.map((b, i) => Math.exp(-(b * r + BM * 1.1 * m * .55 + BO[i] * o)));
}

const lutFS = /* glsl */`
varying vec2 vUv; uniform vec3 uSunDir; uniform float uE;
const vec3 bR=vec3(5.802e-3,13.558e-3,33.1e-3),bO=vec3(.65e-3,1.881e-3,.085e-3);const float bM=7e-3,RE=6360.,RA=6460.;
float ray(vec3 o,vec3 d,float R){float b=dot(o,d),c=dot(o,o)-R*R,q=b*b-c;return q<0.?-1.:-b+sqrt(q);}
float rayN(vec3 o,vec3 d,float R){float b=dot(o,d),c=dot(o,o)-R*R,q=b*b-c;return q<0.?-1.:-b-sqrt(q);}
vec3 dens(vec3 p){float h=max(length(p)-RE,0.);return vec3(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.));}
void main(){float v=vUv.y*2.-1.;float el=sign(v)*v*v*1.5707963,az=(vUv.x-.5)*6.2831853;
 vec3 s=normalize(vec3(0.,uSunDir.y,length(uSunDir.xz))),d=vec3(cos(el)*sin(az),sin(el),cos(el)*cos(az));vec3 o=vec3(0.,RE+.4,0.);
 float L=ray(o,d,RA);float g=rayN(o,d,RE);bool gr=g>0.;if(gr)L=g;L=min(L,900.);
 vec3 od=vec3(0.),sR=vec3(0.),sM=vec3(0.),ms=vec3(0.);float pt=0.;const int N=26;
 for(int i=0;i<N;i++){float x=(float(i)+1.)/float(N);float t=L*x*x;float ds=t-pt;vec3 p=o+d*(t+pt)*.5;pt=t;vec3 q=dens(p);od+=q*ds;
  vec3 sd=vec3(0.);float Ls=ray(p,s,RA);float sh=rayN(p,s,RE);float vis=sh>0.?smoothstep(60.,0.,(length(cross(s,-p))<RE?RE-length(cross(s,p)):0.)):1.;
  for(int j=0;j<7;j++){float y=(float(j)+.5)/7.;y*=y;sd+=dens(p+s*Ls*y)*Ls*2.*((float(j)+.5)/7.)/7.;}
  vec3 T=exp(-(bR*(od.x+sd.x)+bM*1.1*(od.y+sd.y)+bO*(od.z+sd.z)));vec3 Tv=exp(-(bR*od.x+bM*1.1*od.y+bO*od.z));
  sR+=T*q.x*ds*vis;sM+=T*q.y*ds*vis;ms+=Tv*(bR*q.x+bM*q.y)*ds*exp(-(bR*sd.x*.22+bO*sd.z*.6+bM*sd.y*.12))*vis;}
 float mu=dot(d,s),G=.78;float pR=.0596831*(1.+mu*mu),pM=.1193662*((1.-G*G)*(1.+mu*mu))/((2.+G*G)*pow(1.+G*G-2.*G*mu,1.5));
 vec3 c=uE*(sR*bR*pR+sM*bM*pM+ms*.052);gl_FragColor=vec4(c,1.);}`;

export class Sky {
  constructor(renderer, U) {
    this.r = renderer; this.U = U;
    this.rt = new THREE.WebGLRenderTarget(256, 192, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping });
    this.pass = new FullPass(lutFS, { uSunDir: U.uSunDir, uE: { value: 20 } }); U.uSky.value = this.rt.texture;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.ShaderMaterial({
      uniforms: { ...U, uInv: { value: new THREE.Matrix4() } }, depthWrite: false, depthFunc: THREE.LessEqualDepth,
      vertexShader: `varying vec3 vD;uniform mat4 uInv;void main(){vec4 a=uInv*vec4(position.xy,1.,1.);vec4 b=uInv*vec4(position.xy,-1.,1.);vD=a.xyz/a.w-b.xyz/b.w;gl_Position=vec4(position.xy,1.,1.);}`,
      fragmentShader: common + clouds + /* glsl */`varying vec3 vD;void main(){vec3 d=normalize(vD);vec3 c=skyLUT(d);
        float mu=dot(d,uSunDir);c+=uSunCol*smoothstep(.999945,.999992,mu)*30.*smoothstep(-.004,.004,d.y);c+=uSunCol*(.014*pow(sat(mu),900.)+.16*pow(sat(mu),4200.)+2.2*pow(sat(mu),15000.));
        c=cloudDeck(c,d,1.);gl_FragColor=vec4(min(c,vec3(400.)),1.);}`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
    this.mesh.onBeforeRender = (r, s, cam) => { this.mesh.material.uniforms.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); this.mesh.material.uniformsNeedUpdate = true; };
  }
  update() { this.pass.render(this.r, this.rt); }
}

export const clouds = /* glsl */`
float cumDens(vec2 p){p+=uTime*vec2(3.5,1.2);float a=texture2D(uNoise,p/21000.).r,b=texture2D(uNoise,p/6100.+.37).g,c=texture2D(uNoise,p/1900.+.11).r;return a*.62+b*.27+c*.13;}
vec3 cloudDeck(vec3 sky,vec3 d,float q){if(d.y<.012)return sky;float mu=dot(d,uSunDir);
 // cirrus, 8 km
 vec2 p=uCam.xz*.2+d.xz/(d.y+.06)*8000.;float ci=texture2D(uNoise,p/52000.+vec2(uTime*2e-5,0.)).b*texture2D(uNoise,p/17000.+.3).b;ci=smoothstep(.26,.62,ci)*smoothstep(.02,.22,d.y);
 vec3 lc=uSunCol*(.05+.55*hg(mu,.72))+sky*.5;sky=mix(sky,lc,ci*.55);
 // broken stratocumulus, 2.3 km, self-shadowed towards the sun
 float t=(2300.-uCam.y)/(d.y+.018);p=uCam.xz+d.xz*t;float e=cumDens(p);float cov=smoothstep(.56,.80,e);
 if(cov>.001){vec2 s=normalize(uSunDir.xz);float o=0.;o+=smoothstep(.50,.86,cumDens(p+s*260.));o+=smoothstep(.50,.86,cumDens(p+s*760.));o+=smoothstep(.50,.86,cumDens(p+s*1700.));
  float th=smoothstep(.56,.98,e);float beer=exp(-o*1.5-th*1.7);vec3 amb=skyLUT(vec3(0.,1.,0.))*.9+skyLUT(normalize(vec3(-uSunDir.x,.25,-uSunDir.z)))*.35;
  vec3 cc=uSunCol*beer*(.10+1.15*hg(mu,.62)+.10*(1.-th))+amb*(.62+.3*(1.-th));float far=exp(-t/30000.);sky=mix(sky,mix(skyLUT(normalize(vec3(d.x,.03,d.z))),cc,far),cov*.93*smoothstep(.012,.06,d.y));}
 return sky;}
`;
