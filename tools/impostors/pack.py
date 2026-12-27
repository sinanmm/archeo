import sys,numpy as np
from PIL import Image
a=np.asarray(Image.open(sys.argv[1]+'/imp0.png').convert('RGBA')).astype('f4')/255; n=np.asarray(Image.open(sys.argv[1]+'/imp1.png').convert('RGBA')).astype('f4')/255
def half(x): return (x[::2,::2]+x[1::2,::2]+x[::2,1::2]+x[1::2,1::2])/4
def pre(x): y=x.copy(); y[...,:3]*=x[...,3:]; return y
def dil(x,k=40):
    c,w=x[...,:3].copy(),x[...,3:].copy(); C=c.copy(); Wt=w.copy(); acc=np.where(w>.01,c/np.maximum(w,1e-4),0); f=(w>.01).astype('f4')
    for _ in range(k):
        s=sum(np.roll(acc*f,d,ax) for d,ax in ((1,0),(-1,0),(1,1),(-1,1))); t=sum(np.roll(f,d,ax) for d,ax in ((1,0),(-1,0),(1,1),(-1,1))); m=(f<.5)&(t>0); acc=np.where(m,s/np.maximum(t,1e-4),acc); f=np.maximum(f,(t>0).astype('f4'))
    return acc
A=half(pre(a)); Nn=half(pre(np.dstack([n[...,:3],a[...,3]]))); al=A[...,3]; q=lambda x:Image.fromarray((np.clip(x,0,1)*255).astype('u1'))
q(dil(A)).save(sys.argv[2]+'/trees_rgb.webp',quality=88,method=6); nn=dil(Nn); q(np.dstack([nn[...,0],nn[...,1],al])).save(sys.argv[2]+'/trees_nra.webp',quality=90,method=6)
bg=np.full(A.shape[:2]+(3,),.55); q(dil(A)*al[...,None]+bg*(1-al[...,None])).save(sys.argv[1]+'/imp.png')
