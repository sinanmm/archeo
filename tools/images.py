"""Optimises project stills for the web and builds the interior atlas used by the interior-mapped windows."""
import sys,glob
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
src,out=sys.argv[1],sys.argv[2]; f=lambda n:Image.open(glob.glob(f'{src}/{n:03d}.*')[0]).convert('RGB')
def crop(im,r,cx=.5,cy=.5):
    w,h=im.size
    if w/h>r: nw=int(h*r); x=int((w-nw)*cx); return im.crop((x,0,x+nw,h))
    nh=int(w/r); y=int((h-nh)*cy); return im.crop((0,y,w,y+nh))
A=Image.new('RGB',(2048,576))
for k,(n,cy) in enumerate([(121,.5),(37,.5),(40,.5),(32,.6),(69,.5),(74,.5),(48,.6),(61,.5)]): A.paste(crop(f(n),16/9,.5,cy).resize((512,288),Image.LANCZOS),((k%4)*512,(k//4)*288))
A.save(f'{out}/textures/rooms.webp',quality=86,method=6)
h=crop(f(45),16/9,.5,.62); h.resize((2048,1152),Image.LANCZOS).save(f'{out}/textures/hero.webp',quality=86,method=6)
W=dict(glenora=(106,1),glenora2=(104,1),glenora3=(111,1),inwud=(85,1),inwud2=(80,1),wild=(15,1),wild2=(16,1),wildnight=(12,1),wayanad=(141,1),wayanad2=(145,1),shareef=(135,1),sulfi=(137,1),shamsu=(131,1),shafeeq=(128,1),ashik=(30,1),ashik2=(45,1),anvar=(18,1),ameen=(1,1),jabir=(116,1),apart=(22,1),sharnika=(59,1),kottakal=(69,1),living=(121,1))
def one(kv):
    n,(i,_)=kv; im=f(i); im.thumbnail((2000,2000),Image.LANCZOS); im.save(f'{out}/work/{n}.webp',quality=80,method=5); s=im.copy(); s.thumbnail((900,900),Image.LANCZOS); s.save(f'{out}/work/{n}-s.webp',quality=76,method=5); return n,im.size
with ThreadPoolExecutor(4) as p: print(list(p.map(one,W.items())))
