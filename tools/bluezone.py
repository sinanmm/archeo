"""Prepares the Blue Zone Habitat pictures: python3 -I tools/bluezone.py SOURCE_DIR public/work"""
import sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
# web name, source file, vertical focus when trimming to 3:2
PICTURES = [
    ('bluezone', 'img/x_2j', .5), ('bluezone-gate', 'img/x_gate', .5), ('bluezone-street', 'img/x_scene8', .5),
    ('bluezone-villa', 'img/x_3villa1', .5), ('bluezone-villa2', 'img/x_3villa2', .5), ('bluezone-club', 'img/c_exterior', .92),
    ('bluezone-bridge', 'img/x_panobridge', 1), ('bluezone-library', 'int/03', .8), ('bluezone-pool', 'int/18', .75),
    ('bluezone-dining', 'int/40', .55), ('bluezone-court', 'int/29', .5), ('bluezone-zen', 'img/x_zengarden', .5),
    ('bluezone-moon', 'img/x_moonlight', .5), ('bluezone-water', 'img/x_flow', .5), ('bluezone-park', 'img/x_park', .5),
    ('bluezone-school', 'img/root_ebs', .5), ('bluezone-plan', 'img/x_masterplan', .5),
]


def one(p):
    name, file, cy = p
    im = Image.open(f'{src}/{file}').convert('RGB')
    w, h = im.size
    if w * 2 > h * 3:
        x = (w - h * 3 // 2) // 2
        im = im.crop((x, 0, x + h * 3 // 2, h))
    else:
        nh = w * 2 // 3
        y = int((h - nh) * cy)
        im = im.crop((0, y, w, y + nh))
    im.resize((2000, 1333), Image.LANCZOS).save(f'{out}/{name}.webp', quality=78, method=5)
    im.resize((900, 600), Image.LANCZOS).save(f'{out}/{name}-s.webp', quality=74, method=5)
    return name


with ThreadPoolExecutor(4) as pool:
    print(len(list(pool.map(one, PICTURES))), 'pictures')
