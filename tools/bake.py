#!/usr/bin/env python3
"""Bakes the eroded terrain into web rasters and paints the splat materials.
usage: bake.py <erosion output dir> <public dir>"""
import sys, numpy as np
from PIL import Image
src,out=sys.argv[1],sys.argv[2]
N=1024; W=12000.; rng=np.random.default_rng(7)
f=lambda n:np.fromfile(f'{src}/{n}.f32','<f4').reshape(N,N).astype('f4')
h,raw,flow,sed,wear,area=map(f,('height','raw','flow','sed','wear','area'))
def blur(a,s):
    k=np.fft.rfft2(a); fy=np.fft.fftfreq(a.shape[0])[:,None]; fx=np.fft.rfftfreq(a.shape[1])[None]
    return np.fft.irfft2(k*np.exp(-2*(np.pi*s)**2*(fx*fx+fy*fy)),a.shape).astype('f4')
# border: the simulation drains off the map edge, pull it back to the interior so mirrored tiles meet cleanly
b=10
h[:b]=h[b]; h[-b:]=h[-b-1]; h[:,:b]=h[:,b:b+1]; h[:,-b:]=h[:,-b-1:-b]
# ---- the site: a headland on the reservoir, cut to receive terraces
c=(np.arange(N)+.5)/N*W-W/2; X,Z=np.meshgrid(c,c); CX,CZ=760.,-600.
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
r=np.hypot((X-CX)/1.12,(Z-CZ)/.92)
dome=1.0+29*ss(205,60,r); keep=ss(215,430,r)
near=np.where(h>dome+4,dome+4+(h-dome-4)*.25,h)
h=dome*(1-keep)+(near*(1-ss(430,760,r))+h*ss(430,760,r))*keep
# keep open water in front of the headland (towards -x)
dw=np.hypot((X-(CX-430))/300,(Z-(CZ+60))/420); h=np.where(dw<1,np.minimum(h,-14*(1-dw)-1),h)
h=np.where(h<0,np.maximum(h,-40),h)
gy,gx=np.gradient(h,W/N); slope=np.hypot(gx,gy)
# ---- ambient occlusion: multi-scale openness
ao=np.zeros_like(h)
for s,k in ((2,60),(5,130),(12,260),(28,520)): ao+=np.clip((blur(h,s)-h)/k,-.5,1)
ao=np.clip(1-.62*np.clip(ao,0,1.4),.18,1)
q=np.clip((h+200)/2200,0,1)*65535; q=q.astype('u2')
Image.fromarray(np.dstack([q>>8,q&255,np.zeros_like(q)]).astype('u1')).save(f'{out}/terrain/height.png',optimize=True)
rr=np.asarray(Image.fromarray(raw).resize((256,256),Image.BICUBIC)); q=(np.clip((rr+200)/2200,0,1)*65535).astype('u2')
Image.fromarray(np.dstack([q>>8,q&255,np.zeros_like(q)]).astype('u1')).save(f'{out}/terrain/raw.png',optimize=True)
fl=np.log1p(flow); fl/=np.percentile(fl,99.9); ar=np.log1p(np.clip(area,0,None)/1e4); ar/=ar.max()
fl=np.clip(np.maximum(fl*.9,ar),0,1); sd=np.clip(blur(sed,1)/np.percentile(sed,99),0,1)
Image.fromarray((np.dstack([fl,sd,ao])*255).astype('u1')).save(f'{out}/terrain/flow.webp',quality=92)
print('height',h.min(),h.max(),'slope p50/p90',np.percentile(slope,[50,90]))
# ================= splat materials (all tile)
M=1024
def spec(beta,lo=1,hi=1e9,seed=0,ax=1.,ay=1.):
    g=np.random.default_rng(seed); w=np.fft.rfft2(g.standard_normal((M,M))); fy=np.fft.fftfreq(M)[:,None]*M*ay; fx=np.fft.rfftfreq(M)[None]*M*ax
    k=np.hypot(fx,fy); k[0,0]=1; a=k**(-beta)*(k>=lo)*(k<=hi); a[0,0]=0; n=np.fft.irfft2(w*a,(M,M)); n-=n.mean(); return (n/n.std()).astype('f4')
def worley(n,seed,jit=.95):
    g=np.random.default_rng(seed); P=g.random((n,n,2))*jit; V=g.random((n,n)); u=(np.arange(M)+.5)/M*n; xx,yy=np.meshgrid(u,u); ix=xx.astype(int); iy=yy.astype(int)
    d1=np.full((M,M),9.,'f4'); d2=d1.copy(); idv=np.zeros((M,M),'f4')
    for j in (-1,0,1):
        for i in (-1,0,1):
            a,bb=(iy+j)%n,(ix+i)%n; d=np.hypot(ix+i+P[a,bb,0]-xx,iy+j+P[a,bb,1]-yy); m=d<d1; d2=np.where(m,d1,np.minimum(d2,d)); idv=np.where(m,V[a,bb],idv); d1=np.where(m,d,d1)
    return d1,d2,idv
def warp(a,dx,dy):
    y,x=np.mgrid[0:M,0:M]; x=(x+dx)%M; y=(y+dy)%M; x0=x.astype(int)%M; y0=y.astype(int)%M; fx=x-np.floor(x); fy=y-np.floor(y); x1=(x0+1)%M; y1=(y0+1)%M
    return (a[y0,x0]*(1-fx)+a[y0,x1]*fx)*(1-fy)+(a[y1,x0]*(1-fx)+a[y1,x1]*fx)*fy
nrm=lambda a:(a-a.min())/(a.max()-a.min())
def ramp(t,stops):
    t=np.clip(t,0,1)[...,None]; o=np.zeros(t.shape[:2]+(3,))+np.array(stops[0][1])
    for (a,ca),(b_,cb) in zip(stops,stops[1:]): k=np.clip((t-a)/(b_-a),0,1); o=np.where(t>=a,np.array(ca)*(1-k)+np.array(cb)*k,o)
    return o
hx=lambda s:np.array([int(s[i:i+2],16) for i in (0,2,4)])/255.
def lit(H,k): gy=np.roll(H,-1,0)-np.roll(H,1,0); gx=np.roll(H,-1,1)-np.roll(H,1,1); return np.clip(1-k*(gx*.7+gy*.7),.45,1.5)
def save(name,c,q=88): Image.fromarray((np.clip(c,0,1)*255).astype('u1')).save(f'{out}/textures/{name}.webp',quality=q,method=6)
w1,w2=spec(1.8,2,seed=1),spec(1.8,2,seed=2)
# rock — charnockite, fractured with weathering streaks
big=spec(1.9,2,seed=3); fine=spec(1.1,24,seed=4); st=warp(spec(1.6,3,seed=5,ax=1.,ay=.22),w1*18,w2*18); d1,d2,iv=worley(9,6); d1=warp(d1,w1*26,w2*26); d2=warp(d2,w1*26,w2*26); iv=warp(iv,w1*26,w2*26); e1,e2,_=worley(34,8); e1=warp(e1,w2*9,w1*9);e2=warp(e2,w2*9,w1*9)
crack=np.clip((d2-d1)/.11,0,1); crk2=np.clip((e2-e1)/.10,0,1)
Hr=nrm(.55*nrm(big)+.35*nrm(st)+.45*iv+.10*nrm(fine)); Hr=Hr*(.45+.55*crack)*(.86+.14*crk2)
C=ramp(nrm(.5*nrm(big)+.5*nrm(st))*.8+.2*nrm(fine),[(0,hx('3d3a36')),(.35,hx('6a645b')),(.62,hx('8d8475')),(1,hx('b3a792'))])
C*=lit(Hr,2.6)[...,None]*(.5+.5*crack[...,None])*(.88+.12*crk2[...,None]); lich=np.clip(spec(1.4,6,seed=9)-.9,0,1)[...,None]; C=C*(1-.55*lich)+hx('5f6440')*.55*lich; C=C*(1-.4*np.clip(st-1,0,1)[...,None]); save('rock',C)
# laterite soil
d1,d2,iv=worley(60,11); peb=np.clip(1-d1*1.9,0,1)*(iv>.55); Hs=nrm(.6*nrm(spec(1.7,3,seed=12))+.25*nrm(spec(1.,40,seed=13))+.4*peb)
C=ramp(nrm(spec(1.6,3,seed=14))*.75+.25*nrm(spec(.9,50,seed=15)),[(0,hx('5b2c1b')),(.4,hx('8a4527')),(.7,hx('a85c36')),(1,hx('c68557'))]); C=C*(1-.35*peb[...,None])+hx('a07a5a')*.35*peb[...,None]; C*=lit(Hs,3)[...,None]; save('soil',C)
# grass: clumps + blades
cl=nrm(spec(1.5,8,seed=16)); acc=np.zeros((M,M),'f4'); col=np.zeros((M,M),'f4'); g=np.random.default_rng(17)
for k in range(9):
    n=60000; x=g.random(n)*M; y=g.random(n)*M; a=g.normal(-np.pi/2,.75,n); L=g.integers(5,15,n); v=g.random(n)
    for t in range(15):
        m=t<L; px=(x[m]+np.cos(a[m])*t).astype(int)%M; py=(y[m]+np.sin(a[m])*t).astype(int)%M; z=(k*.08+.35*t/15+.3*cl[py,px]); s=z>acc[py,px]; acc[py[s],px[s]]=z[s]; col[py[s],px[s]]=v[m][s]
Hg=nrm(blur(acc,.6)); C=ramp(.55*nrm(col)+.45*cl,[(0,hx('2c3a16')),(.4,hx('4d6123')),(.75,hx('7c8636')),(1,hx('b0a65a'))])*(.45+.75*Hg[...,None]); save('grass',C)
# canopy (seen from the air): overlapping crowns
Hc=np.zeros((M,M),'f4'); ci=np.zeros((M,M),'f4'); 
for n,s,am in ((13,21,1.),(19,22,.85),(29,23,.6)):
    d1,d2,iv=worley(n,s); d1=warp(d1,w1*4,w2*4); z=am*np.sqrt(np.clip(1-(d1*1.55)**2,0,1))*(.7+.3*iv); m=z>Hc; Hc=np.where(m,z,Hc); ci=np.where(m,iv,ci)
leaf=nrm(spec(.7,60,seed=25)); Hc=nrm(Hc+.22*leaf); C=ramp(ci*.75+.25*nrm(spec(1.5,3,seed=26)),[(0,hx('1f3013')),(.4,hx('324a1c')),(.75,hx('4e6526')),(1,hx('7a7a34'))])*(.22+1.0*Hc[...,None])*lit(blur(Hc,1.2),3.2)[...,None]*(.8+.4*leaf[...,None]); save('canopy',C)
# shore gravel
d1,d2,iv=worley(46,31); e1,e2,ev=worley(90,32); g1=np.sqrt(np.clip(1-(d1*1.45)**2,0,1)); g2=.6*np.sqrt(np.clip(1-(e1*1.5)**2,0,1)); Hb=np.maximum(g1,g2); C=ramp(np.where(g1>g2,iv,ev),[(0,hx('5c4c3d')),(.4,hx('8a7760')),(.75,hx('a8947a')),(1,hx('c9b79a'))])*(.35+.7*Hb[...,None]); save('shore',C)
Image.fromarray((np.dstack([nrm(Hr),Hs,Hb])*255).astype('u1')).save(f'{out}/textures/heights.webp',quality=92,method=6)
# general purpose tiling noise: R fbm, G billow, B cirrus streaks
n1=nrm(spec(1.45,2,seed=41)); n2=1-np.abs(spec(1.5,3,seed=42))/3; n3=nrm(warp(spec(1.5,2,seed=43,ax=1,ay=3.),w1*30,w2*12))
Image.fromarray((np.clip(np.dstack([n1,n2,n3]),0,1)*255).astype('u1')).resize((512,512),Image.LANCZOS).save(f'{out}/textures/noise.png',optimize=True)
P=[Image.open(f'{out}/textures/{n}.webp').resize((512,512)) for n in ('rock','soil','grass','canopy','shore')]+[Image.open(f'{out}/textures/noise.png')]
S=Image.new('RGB',(1536,1024)); [S.paste(p,((i%3)*512,(i//3)*512)) for i,p in enumerate(P)]; S.save(f'{src}/tex.png'); h.astype('<f4').tofile(f'{src}/final.f32')
