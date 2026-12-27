"""pack.py <set> <introDir> <filmDir> <times.json> <endT> <crf> : packs rendered frames into public/film/<set>.bin and its index src/data/tape-<set>.json.
The .bin is bare H.264: one picture after another, a whole picture every `gop`, none that depends on a later one."""
import sys, os, glob, json, base64, struct, subprocess, tempfile
s, intro, film, times, end, crf = sys.argv[1:7]; root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); GOP = 6
A, B = sorted(glob.glob(intro + '/*.jpg')), sorted(glob.glob(film + '/*.jpg')); T = json.load(open(times))[:len(B)]; assert len(T) == len(B) and len(A) % GOP == 0, (len(A), len(B), len(T))
with tempfile.TemporaryDirectory() as d:
    for i, f in enumerate(A + B): os.symlink(os.path.abspath(f), f'{d}/{i:05d}.jpg')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '60', '-i', d + '/%05d.jpg', '-vf', 'hqdn3d=0:0:1.2:1.2,scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p', '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.0', '-preset', 'slow', '-crf', crf, '-bf', '0', '-refs', '1', '-g', str(GOP), '-keyint_min', str(GOP), '-sc_threshold', '0',
        '-x264-params', 'aq-mode=3:aq-strength=0.9:ipratio=1.25:open-gop=0', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1', '-color_range', 'tv', '-an', d + '/o.mp4'], check=True)
    m = open(d + '/o.mp4', 'rb').read(); i = m.index(b'avcC'); n = struct.unpack('>I', m[i - 4:i])[0]; avcc = m[i + 4:i - 4 + n]
    P = [l.split(',') for l in subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=size,pos,flags', '-of', 'csv=p=0', d + '/o.mp4'], check=True, capture_output=True, text=True).stdout.split()]
    w, h = map(int, subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', d + '/o.mp4'], check=True, capture_output=True, text=True).stdout.strip().split(',')[:2])
assert len(P) == len(A) + len(B) and all((k % GOP == 0) == p[2].startswith('K') for k, p in enumerate(P)); size = [int(p[0]) for p in P]
open(f'{root}/public/film/{s}.bin', 'wb').write(b''.join(m[int(p[1]):int(p[1]) + int(p[0])] for p in P))
json.dump(dict(file=s + '.bin', w=w, h=h, codec='avc1.' + avcc[1:4].hex(), avcc=base64.b64encode(avcc).decode(), gop=GOP, intro=len(A), still=dict(dir=s, n={'p': 161, 'l': 97}[s], end=float(end)), at=T, size=size), open(f'{root}/src/data/tape-{s}.json', 'w'), separators=(',', ':'))
k = size[::GOP]; print(f'{s}: {len(size)} frames, {sum(size) / 1e6:.2f} MB, whole pictures {sum(k) / len(k) / 1e3:.0f} KB, others {(sum(size) - sum(k)) / (len(size) - len(k)) / 1e3:.1f} KB')
