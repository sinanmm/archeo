#!/usr/bin/env python3
"""Bakes the physically based surfaces of the buildings: colour, normal and roughness, eight tiling layers.
usage: materials.py <public dir> [preview.png]
Layers and the width in metres each one covers: see S below (site.js uses the same numbers)."""
import sys, numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
out=sys.argv[1]; M=1024
S=dict(plaster=3.0,laterite=2.4,timber=1.12,concrete=3.2,tile=1.92,paving=2.4,leaves=1.2,grass=2.0)
yy,xx=np.mgrid[0:M,0:M].astype('f4'); U=(xx+.5)/M; V=(yy+.5)/M
def spec(beta,lo=1,hi=1e9,seed=0,ax=1.,ay=1.):
    g=np.random.default_rng(seed); w=np.fft.rfft2(g.standard_normal((M,M))); fy=np.fft.fftfreq(M)[:,None]*M*ay; fx=np.fft.rfftfreq(M)[None]*M*ax
    k=np.hypot(fx,fy); k[0,0]=1; a=k**(-beta)*(k>=lo)*(k<=hi); a[0,0]=0; n=np.fft.irfft2(w*a,(M,M)); n-=n.mean(); return (n/n.std()).astype('f4')
def blur(a,s):
    k=np.fft.rfft2(a); fy=np.fft.fftfreq(M)[:,None]; fx=np.fft.rfftfreq(M)[None]; return np.fft.irfft2(k*np.exp(-2*(np.pi*s)**2*(fx*fx+fy*fy)),a.shape).astype('f4')
def worley(n,seed,jit=.95):
    g=np.random.default_rng(seed); P=g.random((n,n,2))*jit; Q=g.random((n,n)); a,b=U*n,V*n; ix=a.astype(int); iy=b.astype(int); d1=np.full((M,M),9.,'f4'); d2=d1.copy(); idv=np.zeros((M,M),'f4')
    for j in (-1,0,1):
        for i in (-1,0,1):
            p,q=(iy+j)%n,(ix+i)%n; d=np.hypot(ix+i+P[p,q,0]-a,iy+j+P[p,q,1]-b); m=d<d1; d2=np.where(m,d1,np.minimum(d2,d)); idv=np.where(m,Q[p,q],idv); d1=np.where(m,d,d1)
    return d1,d2,idv
def warp(a,dx,dy):
    x=(xx+dx)%M; y=(yy+dy)%M; x0=x.astype(int)%M; y0=y.astype(int)%M; fx=x-np.floor(x); fy=y-np.floor(y); x1=(x0+1)%M; y1=(y0+1)%M
    return (a[y0,x0]*(1-fx)+a[y0,x1]*fx)*(1-fy)+(a[y1,x0]*(1-fx)+a[y1,x1]*fx)*fy
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); mix=lambda a,b,t:a+(b-a)*t; col=lambda *c:np.array(c,'f4'); X=lambda a:a[...,None]
def cells(nx,ny,off,seed,wx=0,wy=0):
    """running bond: returns distance to the joint in metres-free cell units, cell id noise (4 channels)"""
    a=(U+wx/M)*nx; b=(V+wy/M)*ny; r=np.floor(b).astype(int)%ny; a=a+off*(r%2); c=np.floor(a).astype(int)%nx; fx=a-np.floor(a); fy=b-np.floor(b); g=np.random.default_rng(seed).random((ny,nx,6)).astype('f4'); return fx,fy,g[r,c]
def pack(name,alb,H,rough,k=1.):
    """alb linear, H in metres, rough 0..1"""
    p=S[name]/M; gx=(np.roll(H,-1,1)-np.roll(H,1,1))/(2*p)*k; gy=(np.roll(H,-1,0)-np.roll(H,1,0))/(2*p)*k; l=np.sqrt(1+gx*gx+gy*gy)
    # cavities gather dirt and see less sky
    cav=np.clip((blur(H,6)-H)/(p*7)+(blur(H,22)-H)/(p*26),-.6,1.6); a=alb*X(np.clip(1-.42*cav,.35,1.16))
    return np.sqrt(np.clip(a,0,1)),-gx/l,-gy/l,np.clip(rough+.10*np.clip(cav,0,1),.04,1)
w1,w2=spec(1.8,2,seed=1),spec(1.8,2,seed=2); sand=spec(.35,120,seed=3); mid=spec(1.2,10,120,seed=4); big=spec(1.9,1,12,seed=5)
def plaster():
    d1,d2,_=worley(4,21); d1=warp(d1,w1*22+mid*3,w2*22+spec(1.2,10,120,seed=6)*3); d2=warp(d2,w1*22+mid*3,w2*22+spec(1.2,10,120,seed=6)*3); crack=(1-ss(.004,.013,d2-d1))*ss(.2,1.1,big)
    trowel=warp(spec(1.5,3,40,seed=7,ax=1,ay=2.4),w2*12,w1*12); H=.0011*trowel+.00022*sand+.00035*mid-.0016*crack; pit=ss(2.7,3.4,spec(.5,40,220,seed=8)); H-=.0012*pit
    a=X(np.full((M,M),1.,'f4'))*col(.70,.672,.62); a*=X(1+.035*trowel+.03*big+.02*sand); a=mix(a,a*col(.80,.76,.69),X(ss(.5,1.8,spec(1.6,2,30,seed=9))*.5)); a*=X(1-.55*crack-.3*pit); return pack('plaster',a,H,.74+.05*trowel+.04*mid)
def laterite():
    wx=mid*1.5+w1*2; wy=spec(1.2,10,120,seed=10)*1.5+w2*2; fx,fy,g=cells(4,8,.5,31,wx,wy); ex=np.minimum(fx,1-fx)*.6; ey=np.minimum(fy,1-fy)*.3; r=.018; e=np.minimum(ex,ey)-np.clip(r-np.maximum(r-ex,0),0,0); corner=np.hypot(np.maximum(.03-ex,0),np.maximum(.03-ey,0)); e=np.minimum(e,.03-corner)
    jm=1-ss(.006,.011,e+.0016*mid); bev=ss(.006,.026,e); d1,d2,iv=worley(58,32); d1=warp(d1,w1*5+mid*2,w2*5); por=ss(.42,.12,d1)*ss(.35,.6,iv+.12*mid); d1b,_,ivb=worley(23,33); por2=ss(.30,.05,warp(d1b,w2*9,w1*9))*(ivb>.6)
    rough=spec(1.0,14,seed=34); tilt=(fx-.5)*(g[...,0]-.5)*.010+(fy-.5)*(g[...,1]-.5)*.008+(g[...,2]-.5)*.007; H=(bev*.013+tilt+.0016*rough-.0055*por-.008*por2)*(1-jm)+jm*(.0006*sand+.0012*mid)
    t=g[...,3]; a=mix(col(.33,.115,.055),col(.55,.25,.115),X(t)); a=mix(a,col(.60,.36,.16),X(ss(.72,1,g[...,4])*.7)); a=mix(a,col(.19,.075,.045),X(ss(.8,1,g[...,5])*.55)); a=a*X(1+.11*rough+.09*big); a=mix(a,col(.14,.055,.034),X(.56*por+.7*por2)); a=mix(a,col(.62,.40,.20),X(ss(1.1,2.2,spec(1.,20,seed=35))*.35))
    a=mix(a,col(.36,.30,.225)*X(1+.10*sand+.10*mid),X(jm)); return pack('laterite',a,H,.90+.04*rough)
def timber():
    nb=8; b=U*nb; i=np.floor(b).astype(int)%nb; f=b-np.floor(b); g=np.random.default_rng(41).random((nb,6)).astype('f4')[i]; sh=(g[...,0]*M).astype(int); roll=lambda a:a[(yy.astype(int)+sh)%M,xx.astype(int)]
    e=np.minimum(f,1-f)*.14; gap=1-ss(.0016,.0030,e); edge=ss(.002,.007,e); wav=roll(spec(2.,1,14,seed=42,ax=1.,ay=5.)); ring=roll(spec(1.3,4,seed=43,ax=1.,ay=26.)); pores=roll(spec(.5,60,seed=44,ax=1.,ay=34.)); cath=np.sin((f-.5+.09*wav)*46+4*wav+g[...,1]*9)
    d1,_,iv=worley(7,45); d1=warp(d1,w1*3,w2*3); kn=ss(.13,.03,d1)*(iv>.86); grain=.5+.24*ring+.13*cath+.10*wav; H=.0030*edge-.0045*gap+.00030*ring+.00020*pores+(f-.5)*(g[...,2]-.5)*.0030-.0004*kn
    a=mix(col(.125,.058,.026),col(.40,.215,.100),X(np.clip(grain*.75+(g[...,3]-.5)*.55,0,1))); a*=X(1-.20*ss(.7,2.2,pores)); a=mix(a,col(.07,.032,.016),X(kn*.85)); a=mix(a,X((a*col(.35,.45,.2)).sum(-1)*1.1)*col(1,.97,.90),X(.32*ss(.55,1,g[...,4]))); a*=X(1-.9*gap); return pack('timber',a,H,.50-.05*ring+.10*g[...,5]+.08*ss(.7,2.2,pores))
def concrete():
    n=2; b=(U*n)%1; c=(V*n)%1; e=np.minimum(np.minimum(b,1-b),np.minimum(c,1-c))*1.6; joint=1-ss(.004,.008,e); g=np.random.default_rng(51).random((n,n,4)).astype('f4')[(V*n).astype(int)%n,(U*n).astype(int)%n]
    tie=np.full((M,M),9.,'f4'); 
    for q in (.22,.78):
        for r in (.22,.78): tie=np.minimum(tie,np.hypot(b-q,c-r)*1.6)
    hole=1-ss(.012,.017,tie); d1,_,iv=worley(44,52); bug=ss(.24,.10,d1)*(iv>.83)*ss(-.3,.9,mid); bd=np.sin(V*np.pi*2*20)*.0; plank=np.abs(((V*32)%1)-.5); H=.0005*mid+.00012*sand+.0009*big-.006*joint-.011*hole-.0028*bug+(g[...,0]-.5)*.004+.0005*ss(.485,.5,plank)
    cloud=spec(1.7,1.5,60,seed=53,ax=1,ay=1.3); drip=warp(spec(1.6,4,60,seed=54,ax=1,ay=7.),w1*5,w2*5); a=X(np.ones((M,M),'f4'))*col(.40,.385,.36); a*=X(1+.075*cloud+.022*drip+(g[...,1]-.5)*.14+.03*sand); a=mix(a,col(.52,.50,.47),X(ss(1.3,2.6,drip)*.22)); a*=X(1-.55*joint-.75*hole-.6*bug); return pack('concrete',a,H,.72+.06*cloud+.03*mid)
def tile():
    nx,ny=8,6; fx,fy,g=cells(nx,ny,0,61,mid*.7,spec(1.2,10,120,seed=62)*.7); x=fx; lap=1-fy  # lower edge sits proud over the next course
    prof=.011*np.exp(-((x-.09)/.055)**2)+.0075*np.exp(-((x-.42)/.05)**2)+.0075*np.exp(-((x-.68)/.05)**2)-.006*ss(.90,.96,x); H=.026*lap*ss(0,.045,fy)+prof*ss(0,.06,fy)*ss(1,.93,fy)*1.25+(g[...,0]-.5)*.010+(x-.5)*(g[...,1]-.5)*.016+.0004*mid+.00025*sand
    under=1-ss(0,.05,fy); a=mix(col(.38,.105,.045),col(.58,.215,.095),X(g[...,2])); a=mix(a,col(.27,.070,.040),X((g[...,3]>.80)*.75)); a=mix(a,col(.62,.33,.17),X((g[...,4]>.93)*.35)); a*=X(1+.08*mid+.05*sand)
    lich=ss(.75,1.9,spec(1.1,6,seed=63)+.45*spec(.8,40,seed=64)+.5*(g[...,5]-.5)); a=mix(a,col(.20,.20,.145),X(lich*.62)); soot=ss(.3,1.9,spec(1.5,3,40,seed=65,ax=1.,ay=3.4)); a=mix(a,a*col(.42,.42,.42),X(soot*.62)); a*=X(1-.72*under); return pack('tile',a,H,.80+.08*lich+.04*mid)
def paving():
    fx,fy,g=cells(2,4,.5,71,mid*.6,big*.6); ex=np.minimum(fx,1-fx)*1.2; ey=np.minimum(fy,1-fy)*.6; e=np.minimum(ex,ey); jm=1-ss(.0045,.0085,e+.001*mid); chip=ss(.0045,.016,e+.0025*spec(1.,14,seed=72)); flame=spec(.8,30,seed=73); fleck=spec(.15,150,seed=74)
    H=.0055*chip-.004*jm+.0007*flame+.0002*sand+(fx-.5)*(g[...,0]-.5)*.006+(fy-.5)*(g[...,1]-.5)*.005+(g[...,2]-.5)*.004; a=mix(col(.27,.250,.222),col(.44,.405,.35),X(g[...,3])); a=mix(a,col(.35,.27,.205),X((g[...,4]>.8)*.55)); a*=X(1+.06*flame+.09*np.clip(fleck,-2,2)+.06*big); a=mix(a,col(.10,.090,.070),X(jm*.9)); mossy=jm*ss(.2,1.2,big+.5*mid); a=mix(a,col(.085,.115,.035),X(mossy*.85))
    foot=ss(.4,1.8,spec(1.7,2,30,seed=75)); a=mix(a,a*col(.72,.69,.66),X(foot*.6)); return pack('paving',a,H,.66+.05*flame-.10*foot+.2*jm)
def leaves():
    g=np.random.default_rng(81); Z=np.full((M,M),-1.,'f4'); nx=np.zeros((M,M),'f4'); ny=nx.copy(); C=np.zeros((M,M,3),'f4')+col(.012,.018,.006); n=5200; R=34; q=np.mgrid[-R:R+1,-R:R+1].astype('f4')
    for k in range(n):
        z=k/n; cx,cy=g.integers(0,M,2); th=g.random()*6.283; L=g.uniform(17,32); W=L*g.uniform(.36,.50); c,s=np.cos(th),np.sin(th); a=(q[1]*c+q[0]*s)/L; b=(-q[1]*s+q[0]*c)/W; t=np.clip((a+1)/2,0,1); wd=np.sin(np.pi*t**.8); m=(np.abs(b)<wd)&(np.abs(a)<1)
        iy,ix=(cy+q[0][m].astype(int))%M,(cx+q[1][m].astype(int))%M; am,bm=a[m],b[m]; zz=z*.05+.006*(1-bm*bm)-.010*am*am; tl=g.normal(0,.34,2); fold=.30*np.sign(bm)*np.abs(bm)**.6; Z[iy,ix]=zz; nx[iy,ix]=tl[0]+fold*-s+.25*am*c; ny[iy,ix]=tl[1]+fold*c+.25*am*s
        v=g.random(); young=g.random()>.90; base=mix(col(.040,.070,.014),col(.125,.190,.042),v) if not young else col(.24,.27,.065); vein=1+.45*np.exp(-(bm/.09)**2); C[iy,ix]=base*(.30+.70*z**1.2)*vein[:,None]*(1-.18*np.abs(bm))[:,None]
    l=np.sqrt(1+nx*nx+ny*ny); return np.sqrt(np.clip(C,0,1)),nx/l,ny/l,np.clip(.46+.10*spec(1.,20,seed=82)*.4+.25*(Z<.01),.2,1)
def grass():
    g=np.random.default_rng(91); Z=np.zeros((M,M),'f4'); nx=np.zeros((M,M),'f4'); ny=nx.copy(); C=np.zeros((M,M,3),'f4')+col(.030,.030,.012); cl=spec(1.4,5,60,seed=92)
    for k in range(16):
        n=34000; x=g.random(n)*M; y=g.random(n)*M; a=g.random(n)*6.283; L=g.integers(7,20,n); v=g.random(n); dry=g.random(n)>.86; sl=g.normal(0,.35,n)
        for t in range(20):
            m=t<L; px=(x[m]+np.cos(a[m]+t*.03)*t).astype(int)%M; py=(y[m]+np.sin(a[m]+t*.03)*t).astype(int)%M; z=(k*.045+.4*t/20*(1-t/40)+.05*cl[py,px]); s=z>Z[py,px]; py,px=py[s],px[s]; Z[py,px]=z[s]; am,vm,dm=a[m][s],v[m][s],dry[m][s]; nx[py,px]=-np.sin(am)*sl[m][s]*1.6+.35*np.cos(am); ny[py,px]=np.cos(am)*sl[m][s]*1.6+.35*np.sin(am)
            c=mix(col(.050,.080,.018),col(.140,.185,.050),vm[:,None]); c=np.where(dm[:,None],col(.24,.20,.085),c); C[py,px]=c*(.38+.62*np.clip(z[s]/.95,0,1))[:,None]
    l=np.sqrt(1+nx*nx+ny*ny); return np.sqrt(np.clip(C,0,1)),nx/l,ny/l,np.full((M,M),.72,'f4')
F=[plaster,laterite,timber,concrete,tile,paving,leaves,grass]
with ThreadPoolExecutor(4) as ex: L=list(ex.map(lambda f:f(),F))
u8=lambda a:(np.clip(a,0,1)*255+.5).astype('u1')
Image.fromarray(np.vstack([u8(l[0]) for l in L])).save(f'{out}/textures/pbr_c.webp',quality=80,method=5)
# normals and roughness as three grey columns: WebP halves the resolution of colour, never of brightness
Image.fromarray(np.vstack([np.hstack([u8(l[1]*.5+.5),u8(l[2]*.5+.5),u8(l[3])]) for l in L])).convert('RGB').save(f'{out}/textures/pbr_n.webp',quality=42,method=6)
if len(sys.argv)>2:
    W=Image.new('RGB',(2048,1024))
    for i,l in enumerate(L):
        n=np.dstack([l[1],l[2],np.sqrt(np.clip(1-l[1]**2-l[2]**2,0,1))]); li=np.clip(n@col(-.55,.55,.63),0,1); c=l[0]**2*X(.35+1.5*li); W.paste(Image.fromarray(u8(np.sqrt(np.clip(c,0,1)))[::-1]).resize((512,512),Image.LANCZOS),(i%4*512,i//4*512))
    W.save(sys.argv[2],quality=92)
