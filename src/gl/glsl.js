// Shared GLSL. Every material in the film reads the same sun, sky, terrain shadow and environment,
// which is what makes stone, water, leaves and metal sit in one light.
export const WORLD = 12000;

export const common = /* glsl */`
precision highp float; precision highp sampler2D; precision highp samplerCube;
#define PI 3.14159265
#define WORLD ${WORLD.toFixed(1)}
uniform float uTime, uSunE, uHaze, uMist, uErode, uLights, uSeed;
uniform vec3 uCam, uSunDir, uSunCol; uniform vec4 uElevMix;
uniform sampler2D uSky, uTN, uShadowH, uNoise;
float sat(float x){return clamp(x,0.,1.);} vec3 sat3(vec3 x){return clamp(x,0.,1.);}
float hash1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float hash13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vnoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x),mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x),mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm3(vec3 p){float a=.5,r=0.;for(int i=0;i<4;i++){r+=a*vnoise(p);p=p*2.03+7.1;a*=.5;}return r;}
float hg(float c,float g){float g2=g*g;return (1.-g2)/(4.*PI*pow(1.+g2-2.*g*c,1.5));}
// ---- Rayleigh/Mie sky: looked up from the scattering table rendered in sky.js
vec3 skyLUT(vec3 d){float az=atan(d.x*uSunDir.z-d.z*uSunDir.x,d.x*uSunDir.x+d.z*uSunDir.z);
 float el=asin(clamp(d.y,-1.,1.))/(PI*.5);float v=.5+.5*sign(el)*sqrt(abs(el));return texture2D(uSky,vec2(az/(2.*PI)+.5,clamp(v,.004,.996))).rgb;}
// ---- terrain self-shadow: height below which the ground is dark, for the current sun elevation
vec2 tuv(vec2 xz){return xz/WORLD+.5;}
float shadowHeight(vec2 xz){return dot(textureLod(uShadowH,tuv(xz),0.),uElevMix);}
float terrainShadow(vec3 P){float s=shadowHeight(P.xz);return smoothstep(-6.,10.,P.y-s);}
// ---- aerial perspective: Rayleigh extinction plus a thin humid layer
vec3 aerial(vec3 col,vec3 P){vec3 v=P-uCam;float d=length(v);v/=max(d,1e-3);
 float H=1300.,ya=uCam.y,yb=P.y;float dy=yb-ya;float avg=abs(dy)<1.?exp(-ya/H):H*(exp(-ya/H)-exp(-yb/H))/dy;
 vec3 b=(vec3(5.8,13.6,33.1)*1.5e-6+vec3(2.3e-5)*uHaze)*avg;vec3 T=exp(-b*d);
 vec3 s=skyLUT(normalize(vec3(v.x,max(v.y,.0)+.035,v.z)));return col*T+s*(1.-T);}
`;

export const env = /* glsl */`
uniform samplerCube uEnv; uniform float uEnvI,uEnvLod;
vec3 envAt(vec3 d,float r){float q=1.-r;return textureLod(uEnv,d,uEnvLod*(1.-q*q)).rgb*uEnvI;}
// image-based lighting + one physical sun
vec3 shade(vec3 P,vec3 N,vec3 V,vec3 alb,float rough,float metal,float ao,float sh){
 vec3 L=uSunDir,H=normalize(L+V);float nl=sat(dot(N,L)),nv=max(dot(N,V),1e-3),nh=sat(dot(N,H)),vh=sat(dot(V,H));
 vec3 F0=mix(vec3(.04),alb,metal);float a=rough*rough,a2=a*a;float D=a2/(PI*pow(nh*nh*(a2-1.)+1.,2.));
 float k=(rough+1.);k=k*k/8.;float G=1./((nv*(1.-k)+k)*(nl*(1.-k)+k));vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
 vec3 dif=alb*(1.-metal);vec3 sun=uSunCol*nl*sh;vec3 c=sun*(dif/PI+min(D,60.)*G*F*.25);
 vec3 R=reflect(-V,N);vec4 r=rough*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a004=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;vec2 ab=vec2(-1.04,1.04)*a004+r.zw;
 float so=sat(pow(nv+ao,exp2(-16.*rough-1.))-1.+ao);
 c+=dif*envAt(N,1.)*ao+envAt(R,rough)*(F0*ab.x+ab.y)*so;return c;}
`;

// site shadow map (towers, settlement, terraces) — percentage-closer filtered
export const siteShadow = /* glsl */`
uniform sampler2D uSiteShadow; uniform mat4 uSiteM;
float siteShadowRaw(vec3 P){vec4 q=uSiteM*vec4(P,1.);vec3 s=q.xyz*.5+.5;if(any(lessThan(s,vec3(0.)))||any(greaterThan(s,vec3(1.))))return 1.;return step(s.z-.0009,textureLod(uSiteShadow,s.xy,0.).r);}
float siteShadowAt(vec3 P,vec3 N){vec4 q=uSiteM*vec4(P+N*.35,1.);vec3 s=q.xyz*.5+.5;if(any(lessThan(s,vec3(0.)))||any(greaterThan(s,vec3(1.))))return 1.;
 float r=0.;float ph=hash1(gl_FragCoord.xy+uSeed*17.3)*6.283;for(int i=0;i<6;i++){float a=float(i)*2.4+ph,l=sqrt((float(i)+.5)/6.)*2.6/2048.;r+=step(s.z-.0009,texture2D(uSiteShadow,s.xy+vec2(cos(a),sin(a))*l).r);}return r/6.;}
`;

// PHYSICALLY BASED SURFACES: colour, normal and roughness of eight real materials (tools/materials.py)
export const pbr = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray tPC,tPN;
struct Srf{vec3 a;float r;vec3 n;};
Srf srf(vec2 uv,float l){Srf s;vec3 c=texture(tPC,vec3(uv,l)).rgb;vec3 q=texture(tPN,vec3(uv,l)).rgb;s.a=c*c;s.n.xy=q.xy*2.-1.;s.n.z=sqrt(max(.05,1.-dot(s.n.xy,s.n.xy)));s.r=q.z;return s;}
`;
// light in the air (vapour, exhaust, lamp glow) is drawn after the lens and stops at the scene behind it
export const inAir = /* glsl */`uniform sampler2D tDepth;uniform mat4 uInvVP;uniform vec2 uRes;
float sceneDist(){vec2 u=gl_FragCoord.xy/uRes;float z=texture2D(tDepth,u).r;if(z>.999999)return 1e6;vec4 q=uInvVP*vec4(vec3(u,z)*2.-1.,1.);return distance(q.xyz/q.w,uCam);}
`;

export const heightVS = /* glsl */`
uniform highp sampler2D uHeight;
float hT(ivec2 p){ivec2 s=ivec2(1024);p=((p%(2*s))+2*s)%(2*s);p=ivec2(p.x>=1024?2047-p.x:p.x,p.y>=1024?2047-p.y:p.y);return texelFetch(uHeight,p,0).r;}
float hBi(vec2 xz){vec2 u=(xz/WORLD+.5)*1024.-.5;ivec2 i=ivec2(floor(u));vec2 f=fract(u);return mix(mix(hT(i),hT(i+ivec2(1,0)),f.x),mix(hT(i+ivec2(0,1)),hT(i+ivec2(1,1)),f.x),f.y);}
vec4 bw(float t){float t2=t*t,t3=t2*t;return vec4(1.-3.*t+3.*t2-t3,4.-6.*t2+3.*t3,1.+3.*t+3.*t2-3.*t3,t3)/6.;}
float hCub(vec2 xz){vec2 u=(xz/WORLD+.5)*1024.-.5;ivec2 i=ivec2(floor(u));vec2 f=fract(u);vec4 a=bw(f.x),b=bw(f.y);float r=0.;
 for(int y=0;y<4;y++){float s=0.;for(int x=0;x<4;x++)s+=a[x]*hT(i+ivec2(x-1,y-1));r+=s*b[y];}return r;}
`;
