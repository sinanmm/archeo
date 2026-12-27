"""pace.py <motionDir> <count> <endT> <frames> <out.json> [lastT] : spreads the film's frames over scroll progress so the picture never moves far between two of them.
motionDir holds the <from>-<to>.f32 files of tools/motion.cjs, taken from `count` evenly spaced moments up to endT."""
import sys, glob, os, json, numpy as np
d, n, end, N, out = sys.argv[1], int(sys.argv[2]), float(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
P = sorted((tuple(map(int, os.path.basename(f)[:-4].split('-'))), f) for f in glob.glob(d + '/*.f32')); t, v = [], []
for (a, b), f in P:
    m = np.fromfile(f, '<f4').reshape(-1, 4); m = m[np.isfinite(m).all(1)]; s = np.hypot((m[:, 2] - m[:, 0]) * 760, (m[:, 3] - m[:, 1]) * 1440); s = np.minimum(s, 700); t.append((a + b) / 2 / (n - 1) * end); v.append((.5 * np.percentile(s, 60) + .3 * np.percentile(s, 90) + .2 * np.percentile(s, 97)) / (b - a) * (n - 1) / end)
t, v = np.array(t), np.array(v); k = np.exp(-np.linspace(-1.5, 1.5, 5) ** 2); v = np.convolve(np.pad(v, 2, 'edge'), k / k.sum(), 'valid'); last = float(sys.argv[6]) if len(sys.argv) > 6 else end; x = np.linspace(0, last, 4001); y = np.interp(x, t, v) ** .62; y = np.maximum(y, .40 * y.mean()); y[x > .966] *= .3
c = np.concatenate([[0], np.cumsum((y[1:] + y[:-1]) / 2)]); T = np.interp(np.linspace(0, c[-1], N), c, x); json.dump([round(float(q), 5) for q in T], open(out, 'w'))
print('frames per hundredth of the film:', np.histogram(T, bins=np.arange(0, last + .05, .05))[0] / 5)
