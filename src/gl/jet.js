// The falcon. A lofted canard-delta with the four things air does at the edge of sound:
// WINGTIP VORTICES, a VAPOR CONE, SHOCK DIAMONDS — and image-based light on its skin.
import * as THREE from 'three';
import { common, env, inAir } from './glsl.js';

// ---------- airframe. Local axes: +z nose, +y up, +x right wing. Metres.
class Mesher {
  constructor() { this.p = []; this.u = []; this.m = []; this.i = []; }
  grid(rows, mat, flip) { const n = rows[0].length, b = this.p.length / 3; for (const r of rows) for (const [x, y, z, u, v] of r) { this.p.push(x, y, z); this.u.push(u, v); this.m.push(mat); } for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = b + j * n + i, c = a + n; flip ? this.i.push(a, c, a + 1, a + 1, c, c + 1) : this.i.push(a, a + 1, c, a + 1, c + 1, c); } }
  // superellipse loft: [z, halfW, halfH, yc, exponent]
  loft(S, mat, x0 = 0, seg = 40, a0 = 0, a1 = Math.PI * 2) { const rows = S.map(([z, w, h, y, e]) => { const r = []; for (let i = 0; i <= seg; i++) { const t = a0 + (a1 - a0) * i / seg, c = Math.cos(t), s = Math.sin(t), q = 2 / e; r.push([x0 + w * Math.sign(c) * Math.abs(c) ** q, y + h * Math.sign(s) * Math.abs(s) ** q, z, t * Math.max(w, h), z]); } return r; }); this.grid(rows, mat, S[0][0] < S[S.length - 1][0]); }
  // wing panel with a biconvex section; vertical=true for the fin
  wing({ r, t, y = 0, x = 0, th = .05, dih = 0, tw = 0, vertical, mat = 0, side = 1, n = 12, bow = 0 }) { const rowsT = [], rowsB = []; for (let j = 0; j <= n; j++) { const s = j / n, le = r[0] + (t[0] - r[0]) * s + bow * Math.sin(Math.PI * s), te = r[1] + (t[1] - r[1]) * s, sp = x + (t[2] - x) * s, yy = y + dih * s, T = [], B = []; for (let i = 0; i <= 16; i++) { const c = (1 - Math.cos(i / 16 * Math.PI)) / 2, z = le + (te - le) * c, h = th * (1 - .55 * s) * Math.sqrt(c) * (1 - c) * 2.6 + .004, dz = -tw * s * (c - .4); if (vertical) { T.push([h, yy + sp, z, sp, z]); B.push([-h, yy + sp, z, sp, z]); } else { T.push([side * sp, yy + h + dz, z, side * sp, z]); B.push([side * sp, yy - h * .75 + dz, z, side * sp, z]); } } rowsT.push(T); rowsB.push(B); } const f = vertical ? false : side > 0; this.grid(rowsT, mat, f); this.grid(rowsB, mat, !f); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('mat', new THREE.Float32BufferAttribute(this.m, 1)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}
function airframe() {
  const M = new Mesher(); // 0 skin, 1 canopy, 2 nozzle metal, 3 hot core, 4 radome, 5 intake dark
  M.loft([[7.62, .008, .008, -.12, 2], [7.4, .055, .055, -.115, 2], [7.0, .15, .145, -.10, 2], [6.4, .27, .26, -.06, 2], [5.9, .36, .35, -.03, 2.05]], 4);
  M.loft([[5.9, .36, .35, -.03, 2.05], [5.2, .46, .46, .0, 2.1], [4.4, .54, .56, .03, 2.2], [3.5, .60, .63, .05, 2.3], [2.5, .66, .68, .06, 2.4], [1.2, .72, .70, .06, 2.5], [0, .76, .70, .05, 2.5], [-1.5, .77, .69, .04, 2.4], [-3, .74, .67, .02, 2.3], [-4.4, .68, .63, .0, 2.15], [-5.5, .60, .58, .0, 2.05], [-6.1, .55, .55, .0, 2]], 0);
  for (const s of [-1, 1]) { // intakes with diverter gap, blended into the fuselage
    M.loft([[3.05, .30, .42, -.10, 3.6], [2.9, .335, .455, -.10, 3.6], [2.0, .36, .47, -.09, 3.2], [.6, .36, .46, -.08, 2.8], [-1.2, .30, .42, -.05, 2.5], [-3.2, .16, .30, -.02, 2.2], [-4.4, .04, .12, 0, 2]], 0, s * .80); M.loft([[3.04, .285, .405, -.10, 3.6], [2.2, .24, .34, -.08, 3.2], [1.4, .02, .03, -.05, 3]], 5, s * .80, 28);
    M.wing({ side: s, r: [2.75, -4.85], t: [-3.35, -5.05, 4.25], x: .62, y: -.10, th: .075, dih: -.10, tw: .06, n: 18, bow: .14 }); // delta
    M.wing({ side: s, r: [4.35, 3.0], t: [3.1, 2.72, 1.95], x: .55, y: .26, th: .035, dih: .12, n: 8 }); // canard
    M.loft([[-2.6, .02, .02, -.2, 2], [-2.95, .05, .05, -.2, 2], [-4.7, .055, .055, -.2, 2], [-5.35, .03, .03, -.2, 2]], 0, s * 4.27, 12); // tip rail
  }
  M.wing({ vertical: true, r: [-1.55, -5.55], t: [-4.95, -6.2, 2.95], x: .0, y: .55, th: .06, n: 14, bow: .22 });
  M.loft([[-4.9, .05, .05, 1.35, 2], [-6.35, .075, .075, 1.35, 2]], 0, 0, 12); // rudder fairing
  // canopy
  M.loft([[4.95, .02, .02, .36, 2], [4.7, .17, .20, .37, 2], [4.2, .29, .37, .42, 2.05], [3.6, .345, .475, .46, 2.1], [2.9, .35, .48, .47, 2.1], [2.2, .32, .40, .47, 2.1], [1.4, .24, .28, .48, 2.1], [.3, .10, .14, .52, 2]], 1, 0, 36, 0, Math.PI);
  // nozzle: convergent-divergent petals, then the hot throat
  M.loft([[-6.05, .555, .555, 0, 2], [-6.25, .565, .565, 0, 2], [-6.9, .47, .47, 0, 2], [-6.905, .445, .445, 0, 2], [-6.4, .40, .40, 0, 2], [-5.9, .44, .44, 0, 2]], 2, 0, 48); M.loft([[-5.95, .44, .44, 0, 2], [-5.951, .001, .001, 0, 2]], 3, 0, 48);
  return M.geo();
}
const skinFS = common + env + /* glsl */`
varying vec3 vP,vN,vL,vLN; varying vec2 vU; varying float vM; uniform float uBurn; uniform sampler2D tMark;
float ln(float x,float p,float w){float d=abs(fract(x/p+.5)-.5)*p;return smoothstep(w+fwidth(x)*.8,w,d);}
void main(){vec3 N=normalize(vN),V=normalize(uCam-vP);if(!gl_FrontFacing)N=-N;vec3 alb=vec3(.235,.255,.28);float r=.40,m=.45,ao=1.;vec3 em=vec3(0.);int id=int(vM+.5);
 float wear=fbm3(vL*vec3(3.,3.,1.1));float fine=fbm3(vL*vec3(16.,16.,3.));
 if(id==0||id==4){float dz=abs(vLN.y);
  float pl=max(ln(vL.z+.13,1.42,.007),max(ln(vL.z,.71,.004)*step(.4,hash1(floor(vL.xz*1.4))),ln(vL.x+.31,1.06,.006)));pl=mix(pl,max(ln(vL.x,.86,.006),max(ln(vL.z+abs(vL.x)*.62,1.9,.006),ln(vL.z+4.28,40.,.012))),step(.92,abs(vL.x)));
  float riv=smoothstep(.0085,.004,length(vec2(abs(fract(vL.x*7.)-.5)/7.,abs(fract(vL.z/1.42+.09)-.5)*1.42-.668)));
  alb*=mix(.82,1.12,wear);alb=mix(alb,alb*vec3(.52,.55,.60),smoothstep(.1,-.5,vLN.y)*.0+smoothstep(.40,.62,fbm3(vL*vec3(.5,.5,.24)+3.))*.30);
  if(id==4){alb=vec3(.10,.105,.11);r=.5;m=0.;}
  
  // worn paint: faded panels, oil and soot dragged back by the airflow, fine scratches, and skins that dish a little between frames
  float pan=hash1(floor(vec2(vL.z+.13,vL.x*1.3+vL.y*2.)/vec2(1.42,1.38)));alb*=mix(.80,1.16,pan);float streak=smoothstep(.52,.80,fbm3(vec3(vL.x*9.,vL.y*9.,vL.z*.55)));alb*=1.-.38*streak;float scr=smoothstep(.70,.74,fbm3(vec3(vL.x*30.,vL.y*30.,vL.z*2.2)))*.5;alb=mix(alb,vec3(.42,.43,.44),scr*.45);
  float dish=fbm3(vL*vec3(1.6,1.6,1.1)+pan*5.)-.47;vec3 tn=normalize(vec3(dish*.9,0.,(fbm3(vL.zxy*1.5+pan*3.)-.47)*.9)+1e-4)*.055;N=normalize(N+tn*dish*3.+V*.0);
  alb*=1.-.55*pl;alb*=1.-.25*riv;alb*=1.-.45*smoothstep(-4.2,-6.,vL.z)*smoothstep(.40,.70,wear)*.6*step(abs(vL.x),.7)*step(vL.y,.7);r=.40+.09*wear+.10*pl+.12*streak-.10*scr;
  if(vL.y>.75&&abs(vL.x)<.12&&vL.z<-3.){vec2 q=vec2((-vL.z-4.05)/1.30,(vL.y-1.55)/1.30);if(vLN.x<0.)q.x=q.x;float k=texture2D(tMark,vec2(vLN.x>0.?q.x:1.-q.x,q.y)).a;if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)alb=mix(alb,vec3(.80,.78,.74),k*.92);}
  // formation strip + leading-edge wear
  ao=mix(.72,1.,sat(vLN.y*.5+.6));}
 else if(id==1){alb=vec3(.018,.016,.013);r=.045;m=0.;float fr=smoothstep(.03,.0,abs(vL.z-4.15)-.028);if(fr>.5){alb=vec3(.12);r=.5;}}
 else if(id==2){float pet=abs(fract(atan(vL.y,vL.x)/6.28318*18.)-.5);alb=mix(vec3(.30,.26,.23),vec3(.16,.15,.17),fine)*mix(.45,1.,smoothstep(.02,.10,pet));r=.36;m=.95;float in_=step(length(vL.xy),.452)*step(-6.93,vL.z);em=in_*vec3(3.4,1.05,.34)*uBurn*smoothstep(-6.95,-5.9,vL.z)*2.4;}
 else if(id==3){em=mix(vec3(9.,3.4,1.2),vec3(16.,11.,8.),smoothstep(.36,.0,length(vL.xy)))*uBurn*2.;alb=vec3(0.);}
 else {alb=vec3(.02);r=.8;m=0.;ao=.25;}
 vec3 c=shade(vP,N,V,alb,r,m,ao,1.);if(id==1){float f=.04+.96*pow(1.-sat(dot(N,V)),5.);c+=envAt(reflect(-V,N),.05)*(f+.05)*vec3(1.,.86,.62);}
 gl_FragColor=vec4(aerial(c+em,vP),dot(alb,vec3(.3,.6,.1))*.5);}`;

const boxVS = 'varying vec3 vO,vD,vW;uniform vec3 uCam;uniform mat4 uInvM;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vO=(uInvM*vec4(uCam,1.)).xyz;vD=position-vO;gl_Position=projectionMatrix*viewMatrix*w;}';
const boxHit = /* glsl */`varying vec3 vO,vD,vW;uniform mat4 uInvM;uniform float uAmt;vec2 slab(vec3 o,vec3 d,vec3 a,vec3 b){vec3 i=1./d,t0=(a-o)*i,t1=(b-o)*i,mn=min(t0,t1),mx=max(t0,t1);return vec2(max(max(mn.x,mn.y),mn.z),min(min(mx.x,mx.y),mx.z));}`;

export class Jet extends THREE.Group {
  constructor(U, tex, steps = 30) {
    super(); this.U = U; this.fx = { uBurn: { value: 1 } }; const inv = { uInvM: { value: new THREE.Matrix4() } }; this.inv = inv;
    const skin = new THREE.Mesh(airframe(), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, uBurn: this.fx.uBurn, tMark: tex.mark }, vertexShader: 'attribute float mat;varying vec3 vP,vN,vL,vLN;varying vec2 vU;varying float vM;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vL=position;vLN=normal;vN=mat3(modelMatrix)*normal;vU=uv;vM=mat;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: skinFS })); this.add(skin); skin.renderOrder = 22;
    const vol = (min, max, fs, blend, S) => { const g = new THREE.BoxGeometry(max[0] - min[0], max[1] - min[1], max[2] - min[2]).translate((max[0] + min[0]) / 2, (max[1] + min[1]) / 2, (max[2] + min[2]) / 2); const amt = { value: 1 }; const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: blend ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { ...U, ...inv, uAmt: amt, uSunL: this.sunL ??= { value: new THREE.Vector3() } }, defines: { S, MN: `vec3(${min.map(v => v.toFixed(2))})`, MX: `vec3(${max.map(v => v.toFixed(2))})` }, vertexShader: boxVS, fragmentShader: common + env + inAir + boxHit + fs })); m.layers.set(1); this.add(m); return { mesh: m, amt }; };
    // ---- VAPOR CONE: Prandtl–Glauert condensation. Builds smoothly from the canopy, ends in a hard shock.
    this.cone = vol([-6.4, -5.2, -4.4], [6.4, 6.0, 3.2], /* glsl */`uniform vec3 uSunL;
float cone(vec3 p){float th=atan(p.y,p.x);float r=length(p.xy*vec2(1.,1.08));float x=(2.6-p.z)/5.6;if(x<0.||x>1.)return 0.;
 float R=.85+4.7*(1.-pow(1.-x,1.9));float wob=fbm3(vec3(cos(th)*2.2,sin(th)*2.2,p.z*.55+uTime*9.))-.47;R+=wob*1.7*x*x;
 float front=smoothstep(0.,.55,x);float back=smoothstep(1.,.955,x+.035*pow(r/5.,2.)+wob*.02);
 float shell=smoothstep(R,R*.80,r)*(.06+.94*smoothstep(R*.30,R*.90,r));
 float st=fbm3(vec3(cos(th)*5.,sin(th)*5.,p.z*.45+uTime*12.))*1.05+fbm3(vec3(p.xy*1.1,p.z*.6+uTime*16.))*.4;
 float d=shell*pow(front,2.6)*back*(.42+1.25*smoothstep(.45,.98,st+.18*x));
 // sheet condensation over the wing suction side
 float wg=smoothstep(4.1,3.2,abs(p.x))*smoothstep(1.4,-.3,p.z-(1.8-abs(p.x)*1.35))*smoothstep(.95,.12,p.y)*smoothstep(-.12,.02,p.y)*smoothstep(-3.0,-2.5,p.z);d+=wg*.16*smoothstep(.2,.9,st);return d;}
void main(){vec3 d=normalize(vD);vec2 h=slab(vO,d,MN,MX);h=vec2(max(h.x,0.),min(h.y,sceneDist()));if(h.y<=h.x)discard;float ds=(h.y-h.x)/float(S);float t=h.x+ds*hash1(gl_FragCoord.xy+fract(uTime)*61.+uSeed*11.);
 vec3 L=vec3(0.);float T=1.;float mu=dot(d,uSunL);float ph=hg(mu,.55)*.7+hg(mu,-.15)*.3;vec3 amb=envAt(vec3(0.,1.,0.),1.)*.55+envAt(vec3(0.,-1.,0.),1.)*.35;
 for(int i=0;i<S;i++){vec3 p=vO+d*t;float k=cone(p)*uAmt;if(k>.004){float o=cone(p+uSunL*.7)*.9+cone(p+uSunL*1.9)*1.3;float s=k*.52;float a=1.-exp(-s*ds);L+=T*a*(uSunCol*ph*exp(-o*1.05)*2.3+amb*.9);T*=1.-a;if(T<.02)break;}t+=ds;}
 if(T>.997)discard;gl_FragColor=vec4(aerial(L/(1.-T),vW)*(1.-T),1.-T);}`, false, steps);
    // ---- SHOCK DIAMONDS: over-/under-expanded plume, Mach disks at each cell end
    this.plume = vol([-1.0, -1.0, -21], [1.0, 1.0, -6.6], /* glsl */`
void main(){vec3 d=normalize(vD);vec2 h=slab(vO,d,MN,MX);h=vec2(max(h.x,0.),min(h.y,sceneDist()));if(h.y<=h.x)discard;float ds=(h.y-h.x)/float(S*2);float t=h.x+ds*hash1(gl_FragCoord.xy+uSeed*11.);vec3 L=vec3(0.);
 for(int i=0;i<S*2;i++){vec3 p=vO+d*t;t+=ds;float x=-6.88-p.z;if(x<0.)continue;float turb=fbm3(vec3(p.xy*2.6,p.z*1.1+uTime*34.))-.47;float r=length(p.xy)*(1.+turb*.30*smoothstep(1.,9.,x));
  float cell=1.42*(1.-.016*x);float k=x/cell,f=fract(k),n=floor(k);float dec=exp(-n*.23);float bx=.435+.055*abs(sin(3.14159*k))*dec+.012*x;
  float core=smoothstep(bx,bx*.35,r);                                   // jet body
  // incident + reflected oblique shocks make an X in the meridian plane, closing on the axis as a Mach disk
  float w=f<.62?1.-f/.62:max(0.,(f-.80)/.20);float dia=smoothstep(.20,.0,abs(r/bx-w*.80))*step(r,bx)*step(.02,w);float inner=smoothstep(1.,.25,(r/bx)/max(.02,w*.80))*(f<.62?mix(.35,1.,w*w):w)*step(.5,k);
  float disk=exp(-pow(min(f,1.-f)/.055,2.))*smoothstep(.30,.02,r)*step(.5,k);
  float fade=exp(-x*.13)*smoothstep(14.,8.,x);
  L+=ds*fade*(core*vec3(1.05,.40,.03)*1.1+dec*inner*vec3(9.,5.0,.9)*2.1+dec*dia*vec3(3.2,1.5,.12)*.9+dec*disk*vec3(20.,15.,7.)*1.6+smoothstep(bx*1.9,bx,r)*vec3(.35,.13,.01)*.35*(.6+turb));}
 gl_FragColor=vec4(L*uAmt,0.);}`, true, steps);
    this.cone.mesh.renderOrder = 31; this.plume.mesh.renderOrder = 30;
    // ---- WINGTIP VORTICES: rolled-up cores, condensation along the pressure minimum
    const vort = (x, y, z, len, w, tw) => { const n = 220, p = [], ix = []; for (let i = 0; i <= n; i++) { const s = i / n; p.push(s, -1, 0, s, 1, 0); if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
      const u = { ...U, uAmt: this.vAmt ??= { value: 1 }, uRoot: { value: new THREE.Vector3(x, y, z) }, uShape: { value: new THREE.Vector3(len, w, tw) }, uCurve: this.curve ??= { value: new THREE.Vector3() } };
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        vertexShader: common + `uniform vec3 uRoot,uShape,uCurve;varying vec2 vQ;varying vec3 vP;varying float vS;vec3 path(float s){float l=s*uShape.x;vec3 q=uRoot+vec3(0.,0.,-l);q+=uCurve*l*l*.001;float a=l*.085*uShape.z-uTime*1.5;float r=.9*smoothstep(8.,70.,l);q.x+=cos(a)*r*.35-sign(uRoot.x)*smoothstep(0.,60.,l)*1.1;q.y+=sin(a)*r*.35-l*.006;float j=texture2D(uNoise,vec2(l*.012-uTime*.22,uRoot.x)).r-.5;q.y+=j*smoothstep(12.,90.,l)*1.5;return (modelMatrix*vec4(q,1.)).xyz;}
void main(){float s=position.x*position.x;vec3 a=path(s),b=path(s+.004);vec3 t=normalize(b-a),v=normalize(uCam-a);vec3 n=normalize(cross(t,v));float w=uShape.y*(.16+1.4*pow(s,.6));vec3 p=a+n*position.y*w;vQ=vec2(s*uShape.x,position.y);vS=s;vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
        fragmentShader: common + env + inAir + `uniform float uAmt;uniform vec3 uShape;varying vec2 vQ;varying vec3 vP;varying float vS;void main(){float l=vQ.x,q=vQ.y;float R=sqrt(max(0.,1.-q*q));
 // helical filaments wound round a tight core: front and back halves of the tube
 float ph=asin(clamp(q,-1.,1.));float k=6.5/(1.+l*.05);float a1=sin((ph)*2.+l*k-uTime*26.),a2=sin((3.14159-ph)*2.+l*k-uTime*26.);float n=texture2D(uNoise,vec2(l*.045-uTime*.9,q*.11+uShape.z*.3)).g,n2=texture2D(uNoise,vec2(l*.19-uTime*3.1,q*.4)).r;
 float core=exp(-q*q*16.);float hel=pow(.5+.5*a1,2.2)*.75+pow(.5+.5*a2,2.2)*.45;float d=core*.85+R*hel*1.15*smoothstep(.45,.85,n+.05);d*=smoothstep(.22,.62,n2*.5+n*.55-vS*.12);d*=smoothstep(0.,.8,l)*exp(-vS*2.1)*smoothstep(1.,.7,vS);
 float A=1.-exp(-d*1.9*uAmt);A*=smoothstep(-.15,.35,sceneDist()-distance(vP,uCam));if(A<.002)discard;vec3 V=normalize(vP-uCam);float mu=dot(V,uSunDir);vec3 c=uSunCol*(hg(mu,.6)*1.7+.02)+envAt(vec3(0.,1.,0.),1.)*.8;gl_FragColor=vec4(aerial(c,vP)*A,A);}` })); m.frustumCulled = false; m.renderOrder = 29; m.layers.set(1); this.add(m); return m; };
    vort(4.3, -.2, -4.9, 190, .46, 1); vort(-4.3, -.2, -4.9, 190, .46, -1); vort(1.85, .46, 2.5, 26, .13, 1.7); vort(-1.85, .46, 2.5, 26, .13, -1.7);
  }
  sync() { this.updateMatrixWorld(true); this.inv.uInvM.value.copy(this.matrixWorld).invert(); this.sunL.value.copy(this.U.uSunDir.value).transformDirection(this.inv.uInvM.value); }
}
