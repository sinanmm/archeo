// GEOMETRY CLIPMAPS + TEXTURE SPLATTING over a HYDRAULICALLY ERODED heightfield.
import * as THREE from 'three';
import { common, env, siteShadow, heightVS, WORLD } from './glsl.js';
import { readPNG } from './png.js';

export async function loadTerrain(base) {
  const [H, Rw] = await Promise.all([readPNG(base + 'terrain/height.png'), readPNG(base + 'terrain/raw.png')]);
  const N = H.w, dec = p => { const o = new Float32Array(p.w * p.h); for (let i = 0; i < o.length; i++) o[i] = (p.data[i * p.bpp] * 256 + p.data[i * p.bpp + 1]) / 65535 * 2200 - 200; return o; };
  const h = dec(H), raw = dec(Rw), rn = Rw.w, cell = WORLD / N, F = THREE.DataUtils.toHalfFloat;
  const tn = new Uint16Array(N * N * 4);
  const rawAt = (i, j) => { const x = Math.min(rn - 1.001, Math.max(0, (i + .5) * rn / N - .5)), y = Math.min(rn - 1.001, Math.max(0, (j + .5) * rn / N - .5)), a = x | 0, b = y | 0, fx = x - a, fy = y - b; return (raw[b * rn + a] * (1 - fx) + raw[b * rn + a + 1] * fx) * (1 - fy) + (raw[(b + 1) * rn + a] * (1 - fx) + raw[(b + 1) * rn + a + 1] * fx) * fy; };
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k += 4) {
    const a = j * N, gx = (h[a + Math.min(N - 1, i + 1)] - h[a + Math.max(0, i - 1)]) / (2 * cell), gz = (h[Math.min(N - 1, j + 1) * N + i] - h[Math.max(0, j - 1) * N + i]) / (2 * cell), l = Math.hypot(gx, 1, gz);
    tn[k] = F(-gx / l); tn[k + 1] = F(-gz / l); tn[k + 2] = F(h[a + i]); tn[k + 3] = F(rawAt(i, j));
  }
  const height = new THREE.DataTexture(h, N, N, THREE.RedFormat, THREE.FloatType); height.internalFormat = 'R32F'; height.needsUpdate = true;
  const TN = new THREE.DataTexture(tn, N, N, THREE.RGBAFormat, THREE.HalfFloatType); TN.wrapS = TN.wrapT = THREE.MirroredRepeatWrapping; TN.magFilter = THREE.LinearFilter; TN.minFilter = THREE.LinearMipmapLinearFilter; TN.generateMipmaps = true; TN.anisotropy = 8; TN.needsUpdate = true;
  const at = (x, z) => { const u = Math.min(N - 1.001, Math.max(0, (x / WORLD + .5) * N - .5)), v = Math.min(N - 1.001, Math.max(0, (z / WORLD + .5) * N - .5)), i = u | 0, j = v | 0, fx = u - i, fy = v - j; return (h[j * N + i] * (1 - fx) + h[j * N + i + 1] * fx) * (1 - fy) + (h[(j + 1) * N + i] * (1 - fx) + h[(j + 1) * N + i + 1] * fx) * fy; };
  return { N, h, height, TN, at };
}

// Sweep the heightfield away from the sun once per elevation: S = max(h, S_prev − step·tan(elev)).
// Four elevations live in one RGBA texture; the film interpolates between them as the sun goes down.
export function bakeShadow(T, az, elevs) {
  const { N, h } = T, cell = WORLD / N, M = N, F = THREE.DataUtils.toHalfFloat, out = new Uint16Array(M * M * 4), dx = az.x / -az.y, st = cell * Math.hypot(1, dx); // az = horizontal sun dir (x,z), z<0
  elevs.forEach((e, c) => {
    const drop = st * Math.tan(e); let prev = null;
    for (let j = 0; j < N; j++) { const row = new Float32Array(N); for (let i = 0; i < N; i++) { let v = h[j * N + i]; if (prev) { const x = Math.min(N - 1.001, Math.max(0, i + dx)), a = x | 0, f = x - a; v = Math.max(v, prev[a] * (1 - f) + prev[a + 1] * f - drop); } row[i] = v; out[(j * N + i) * 4 + c] = F(v); } prev = row; }
  });
  const t = new THREE.DataTexture(out, M, M, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// broken rock added where the droplets left steep ground — same function moves vertices and bends normals
const crag = /* glsl */`
float crag(vec2 xz,float sl){float k=smoothstep(.20,.46,sl);return k*((textureLod(uNoise,xz/820.,2.5).g-.72)*48.+(textureLod(uNoise,xz.yx/260.+.4,2.8).g-.72)*13.);}`;
const VS = common + heightVS + crag + /* glsl */`
uniform vec2 uOff; uniform float uCell,uHalf,uLevel; varying vec3 vP; varying float vRaw;
void main(){vec2 g=position.xz;vec2 xz=g*uCell+uOff;
 // geomorph the outer rim of every ring onto the next coarser grid so levels meet without cracks or popping
 vec2 d=abs(xz-uCam.xz)/uHalf;float m=smoothstep(.62,.88,max(d.x,d.y));vec2 od=mod(g+512.,2.);xz-=od*uCell*m;
 float e=uLevel<2.5?hCub(xz):hBi(xz);vec4 tn=textureLod(uTN,tuv(xz),1.);float raw=tn.a;
 float n=texture2D(uNoise,xz/90.).r-.5+.5*(texture2D(uNoise,xz/23.).g-.7);float land=smoothstep(2.,30.,e);float y=e+n*3.2*land*(1.-smoothstep(900.,2600.,distance(xz,uCam.xz)))*smoothstep(205.,300.,distance(xz,vec2(760.,-600.)));
 y+=crag(xz,1.-sqrt(max(0.,1.-tn.x*tn.x-tn.y*tn.y)))*smoothstep(10.,60.,e);vRaw=clamp(uErode*1.5-texture2D(uNoise,xz/5000.).r*.5-.0,0.,1.);vRaw=smoothstep(0.,1.,vRaw);y=mix(raw,y,vRaw);
 vP=vec3(xz.x,y,xz.y);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;

export const splat = /* glsl */`
uniform sampler2D uFlow,tCanopy,tGrass,tRock,tSoil,tShore,tHeights;
struct Gnd{vec3 a;float h;float r;float canopy;};
vec3 two(sampler2D t,vec2 uv,float k){vec3 a=texture2D(t,uv).rgb,b=texture2D(t,uv.yx*.37+.41).rgb;return mix(a,b,k);}
// Weights come from what the water did: slope, flow, sediment and height; heights decide who wins at the seams.
Gnd splatGround(vec3 P,vec3 N,vec3 m){float sl=1.-N.y;float n1=texture2D(uNoise,P.xz/1300.).r,n2=texture2D(uNoise,P.xz/310.).r,n3=texture2D(uNoise,P.xz/70.).r;float k=smoothstep(.35,.65,n2);
 float dSite=distance(P.xz,vec2(760.,-600.));
 float rock=smoothstep(.27,.43,sl+(n2-.5)*.20+(n3-.5)*.10);float shore=smoothstep(1.5,.1,P.y+(n3-.5)*1.6);
 float soil=smoothstep(.62,.86,m.r+(n3-.5)*.3)*.8+smoothstep(.15,.30,sl)*smoothstep(.52,.72,n1+(n3-.5)*.3)*.65;
 float grass=smoothstep(700.,1050.,P.y+(n1-.5)*500.)+smoothstep(.62,.72,n1)*smoothstep(.20,.08,sl)*.9+m.g*.12;float can=1.05-grass*.8;
 vec3 aX=abs(N);vec2 ru=(aX.x>aX.z?P.zy:P.xy);ru=mix(P.xz,ru,step(.35,sl));
 vec3 cR=two(tRock,ru/46.,k)*mix(.55,1.2,texture2D(uNoise,ru/420.).r)*(.45+1.25*dot(texture2D(tRock,ru/390.).rgb,vec3(.4)));float hR=texture2D(tHeights,ru/46.).r;
 vec3 cS=two(tSoil,P.xz/13.,k);float hS=texture2D(tHeights,P.xz/13.).g;vec3 cB=texture2D(tShore,P.xz/7.).rgb;float hB=texture2D(tHeights,P.xz/7.).b;
 vec3 cG=two(tGrass,P.xz/11.,k)*mix(vec3(.8,.9,.7),vec3(1.25,1.12,.8),n1);float hG=dot(cG,vec3(.9));vec3 cC=mix(texture2D(tCanopy,P.xz/118.).rgb,texture2D(tCanopy,P.zx/83.+.3).rgb,k);float hC=dot(cC,vec3(1.5));cC*=mix(vec3(.72,.86,.72),vec3(1.25,1.12,.86),smoothstep(.3,.7,n1*.6+n3*.4));
 float w0=can*(1.-shore)*(1.-rock)+hC*.35*step(.05,can),w1=grass*(1.-rock)*(1.-shore)+hG*.35*step(.05,grass),w2=rock*1.5+hR*.45*step(.02,rock),w3=soil*(1.-shore)*1.15+hS*.35*step(.05,soil),w4=shore*2.+hB*.3*step(.02,shore);
 float mx=max(max(max(w0,w1),max(w2,w3)),w4)-.22;w0=max(w0-mx,0.);w1=max(w1-mx,0.);w2=max(w2-mx,0.);w3=max(w3-mx,0.);w4=max(w4-mx,0.);float s=1./(w0+w1+w2+w3+w4);
 Gnd g;g.a=(cC*w0+cG*w1+cR*w2+cS*w3+cB*w4)*s;g.a*=g.a;g.h=(hC*5.5*w0+hG*.35*w1+hR*2.4*w2+hS*.25*w3+hB*.35*w4)*s;g.canopy=w0*s;g.r=mix(.92,.68,(w2+w4)*s);g.a*=mix(1.,.55,smoothstep(1.6,.1,P.y));return g;}
vec3 bump(vec3 P,vec3 N,float h,float k){vec3 dx=dFdx(P),dy=dFdy(P);vec3 r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(det)*N-k*g);}
`;

const FS = common + env + siteShadow + splat + crag + /* glsl */`
varying vec3 vP; varying float vRaw;
void main(){vec4 t=texture2D(uTN,tuv(vP.xz));vec3 N=normalize(vec3(t.x,sqrt(max(.02,1.-t.x*t.x-t.y*t.y)),t.y));vec3 m=texture2D(uFlow,tuv(vP.xz)).rgb;
 vec2 e=vec2(WORLD/256.,0.);if(vRaw<.999){float hx=texture2D(uTN,tuv(vP.xz+e.xy)).a-texture2D(uTN,tuv(vP.xz-e.xy)).a,hz=texture2D(uTN,tuv(vP.xz+e.yx)).a-texture2D(uTN,tuv(vP.xz-e.yx)).a;N=normalize(mix(normalize(vec3(-hx,2.*e.x,-hz)),N,vRaw));m=mix(vec3(0.,0.,1.),m,vRaw);}
 Gnd g=splatGround(vP,N,m);float d=distance(vP,uCam);vec3 Nb=bump(vP,N,g.h*(1.-smoothstep(1800.,5000.,d))+crag(vP.xz,1.-N.y)*vRaw,1.);
 vec3 V=normalize(uCam-vP);float sh=mix(1.,terrainShadow(vP),vRaw)*siteShadowAt(vP,N);float ao=m.b;
 vec3 c=shade(vP,Nb,V,g.a,g.r,0.,ao,sh);
 float tr=pow(sat(dot(-V,uSunDir)),4.)*g.canopy;c+=g.a*vec3(1.25,1.1,.4)*uSunCol*tr*.10*sh*(.4+.6*ao);
 gl_FragColor=vec4(aerial(c,vP),min(dot(g.a,vec3(.2126,.7152,.0722))*.5,.5));}`;

export class Clipmap extends THREE.Group {
  constructor(U, tex, { n = 128, levels = 8, cell = 1.5 } = {}) {
    super(); this.n = n; this.cell0 = cell; this.U = U; const h = n / 2;
    const make = hole => { const pos = [], idx = [], id = new Map(), v = (i, j) => { const k = i * 4096 + j; if (!id.has(k)) { id.set(k, pos.length / 3); pos.push(i, 0, j); } return id.get(k); };
      for (let j = -h; j < h; j++) for (let i = -h; i < h; i++) { if (hole && i >= -h / 2 + 1 && i < h / 2 - 1 && j >= -h / 2 + 1 && j < h / 2 - 1) continue; const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1); if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; };
    const full = make(false), ring = make(true); const u = { ...U, ...tex };
    for (let l = 0; l < levels; l++) { const c = cell * 2 ** l; const m = new THREE.Mesh(l ? ring : full, new THREE.ShaderMaterial({ uniforms: { ...u, uOff: { value: new THREE.Vector2() }, uCell: { value: c }, uHalf: { value: c * h }, uLevel: { value: l } }, vertexShader: VS, fragmentShader: FS })); m.frustumCulled = false; m.renderOrder = l; this.add(m); }
  }
  update(p) { this.children.forEach((m, l) => { const c = this.cell0 * 2 ** l * 2; m.material.uniforms.uOff.value.set(Math.round(p.x / c) * c, Math.round(p.z / c) * c); }); }
}
