"""webp.py <jpgDir> <outDir> <quality> : converts rendered film frames to WebP."""
import sys, glob, os
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
src, out, q = sys.argv[1], sys.argv[2], int(sys.argv[3])
os.makedirs(out, exist_ok=True)
def go(f):
    o = os.path.join(out, os.path.basename(f)[:-4] + '.webp')
    if os.path.exists(o) and os.path.getmtime(o) > os.path.getmtime(f): return
    Image.open(f).convert('RGB').save(o, quality=q, method=5)
with ThreadPoolExecutor(3) as ex: list(ex.map(go, sorted(glob.glob(src + '/*.jpg'))))
