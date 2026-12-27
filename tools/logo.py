"""Traces the supplied logo PNG into SVG paths (sub-pixel iso-contours, then Schneider-style simplification)."""
import sys, json, numpy as np
from PIL import Image
from contourpy import contour_generator
a=np.asarray(Image.open(sys.argv[1]).convert('RGBA'))[...,3].astype(float)/255; out=sys.argv[2]
def rdp(p,e):
    if len(p)<3: return p
    d=p[-1]-p[0]; L=np.hypot(*d); q=np.abs(d[0]*(p[:,1]-p[0,1])-d[1]*(p[:,0]-p[0,0]))/L if L>1e-6 else np.hypot(*(p-p[0]).T); i=q.argmax()
    return np.vstack([rdp(p[:i+1],e)[:-1],rdp(p[i:],e)]) if q[i]>e else p[[0,-1]]
def path(x0,y0,x1,y1,e=.11):
    s=np.pad(a[y0:y1,x0:x1],4); k=np.exp(-np.arange(-3,4)**2/2.4); k/=k.sum(); s=np.apply_along_axis(lambda r:np.convolve(r,k,'same'),0,s); s=np.apply_along_axis(lambda r:np.convolve(r,k,'same'),1,s); o=[]
    for l in contour_generator(z=s).lines(.5):
        if len(l)<8: continue
        l=l-4; h=len(l)//2; p=np.vstack([rdp(l[:h+1],e)[:-1],rdp(l[h:],e)])[:-1]; n=len(p); t=[]
        # corners stay corners, shallow bends become quadratics through edge midpoints
        for k in range(n):
            u,v,w=p[k-1],p[k],p[(k+1)%n]; c=np.dot(v-u,w-v)/(np.hypot(*(v-u))*np.hypot(*(w-v))+1e-9); m0,m1=(u+v)/2,(v+w)/2
            if k==0: t.append(f'M{m0[0]:.1f} {m0[1]:.1f}')
            t.append(f'Q{v[0]:.1f} {v[1]:.1f} {m1[0]:.1f} {m1[1]:.1f}' if c>.72 and max(np.hypot(*(v-u)),np.hypot(*(w-v)))<90 else f'L{v[0]:.1f} {v[1]:.1f}L{m1[0]:.1f} {m1[1]:.1f}')
        o.append(''.join(t)+'Z')
    return ''.join(o)
W=a[583:786]>.3; xs=np.where(W[:,740:1730].any(0))[0]+740; runs=np.split(xs,np.where(np.diff(xs)>1)[0]+1); L=[]
for r in runs: L.append(dict(x=int(r[0])-740,w=int(r[-1]-r[0]+1),d=path(int(r[0]),583,int(r[-1])+1,786)))
print([(l['x'],l['w']) for l in L])
mark=path(285,575,684,987); arch=path(740,786,1730,966); json.dump(dict(mark=dict(w=399,h=412,d=mark),letters=L,word=dict(w=990,h=203),arch=dict(w=990,h=180,d=arch)),open(out+'/src/data/logo.json','w'))
im=Image.fromarray((np.dstack([np.ones_like(a)]*3+[a])[575:987,285:684]*255).astype('u1')).resize((512,512),Image.LANCZOS); im.save(out+'/public/brand/mark.png',optimize=True)
open(out+'/public/brand/favicon.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-40 -34 479 480"><rect x="-40" y="-34" width="479" height="480" rx="90" fill="#1d1a19"/><path fill="#f1e8d8" fill-rule="evenodd" d="{mark}"/></svg>')
