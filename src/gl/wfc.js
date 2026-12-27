// WAVE FUNCTION COLLAPSE (3-D). Every cell of the hillside starts as all possible modules at once;
// the least uncertain cell is observed, and the consequences spread through the face sockets.
import { rng } from './forest.js';
// side sockets: a = open air, s = façade (must face air), i = interior joint (must meet another room)
const sideOK = (p, q) => (p === 'a' && q === 'a') || (p === 'a' && q === 's') || (p === 's' && q === 'a') || (p === 'i' && q === 'i');
export const TILES = [];
for (let m = 0; m < 16; m++) { const s = [0, 1, 2, 3].map(b => m >> b & 1 ? 'i' : 's'), n = s.filter(x => x === 'i').length; const straight = m === 5 || m === 10; TILES.push({ type: 'room', mask: m, s, up: 's', dn: 's', w: [.9, 2.6, straight ? 1.3 : 2.6, .55, .05][n] }); }
TILES.push({ type: 'air', s: 'aaaa', up: 'a', dn: 'a', w: 5 }, { type: 'garden', s: 'aaaa', up: 'a', dn: 'g', w: 5.5 }, { type: 'court', s: 'aaaa', up: 'a', dn: 'g', w: 3 }, { type: 'pilotis', s: 'aaaa', up: 's', dn: 'g', w: 1.1 },
  { type: 'terrace', s: 'aaaa', up: 'a', dn: 's', w: 3.4 }, { type: 'gableX', s: 'aaaa', up: 'a', dn: 's', w: 3.2 }, { type: 'gableZ', s: 'aaaa', up: 'a', dn: 's', w: 1.4 }, { type: 'green', s: 'aaaa', up: 'a', dn: 's', w: 1.2 });
const NT = TILES.length, allow = (t, y, H) => { const T = TILES[t]; if (y === 0) return T.dn === 'g' || T.type === 'room'; if (T.dn === 'g') return false; if (y === H - 1) return T.up === 'a'; return true; };
const D = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
const C = D.map((_, d) => TILES.map(a => TILES.map(b => d < 4 ? sideOK(a.s[d], b.s[(d + 2) % 4]) : d === 4 ? a.up === b.dn : a.dn === b.up)));

export function collapse(W, H, Dp, seed) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const R = rng(seed + attempt * 101), n = W * H * Dp, id = (x, y, z) => (y * Dp + z) * W + x, dom = [], order = new Float32Array(n).fill(-1), wy = [1, .9, .42, .1]; let step = 0, bad = false;
    for (let y = 0; y < H; y++) for (let z = 0; z < Dp; z++) for (let x = 0; x < W; x++) dom[id(x, y, z)] = TILES.map((_, t) => allow(t, y, H) && !(x === 0 && TILES[t].s[2] === 'i') && !(x === W - 1 && TILES[t].s[0] === 'i') && !(z === 0 && TILES[t].s[3] === 'i') && !(z === Dp - 1 && TILES[t].s[1] === 'i'));
    const wt = (t, y) => TILES[t].w * (TILES[t].type === 'room' ? wy[y] : 1), cnt = i => dom[i].reduce((a, b) => a + b, 0);
    const spread = i0 => { const q = [i0]; while (q.length) { const i = q.pop(), x = i % W, z = (i / W | 0) % Dp, y = i / (W * Dp) | 0; for (let d = 0; d < 6; d++) { const X = x + D[d][0], Y = y + D[d][1], Z = z + D[d][2]; if (X < 0 || Y < 0 || Z < 0 || X >= W || Y >= H || Z >= Dp) continue; const j = id(X, Y, Z); if (order[j] >= 0 && cnt(j) === 1) { /* settled, still verify */ } let ch = false, left = 0; for (let b = 0; b < NT; b++) if (dom[j][b]) { let ok = false; for (let a = 0; a < NT && !ok; a++) ok = dom[i][a] && C[d][a][b]; if (!ok) { dom[j][b] = false; ch = true; } else left++; } if (!left) return false; if (ch) { if (left === 1 && order[j] < 0) order[j] = step; q.push(j); } } } return true; };
    for (let i = 0; i < n && !bad; i++) if (!spread(i)) bad = true;
    while (!bad) { let best = -1, be = 1e9; for (let i = 0; i < n; i++) { if (cnt(i) <= 1) continue; const y = i / (W * Dp) | 0; let s = 0, l = 0; dom[i].forEach((v, t) => { if (v) { const w = wt(t, y); s += w; l += w * Math.log(w); } }); const e = Math.log(s) - l / s + R() * .08 + y * .15 + Math.abs(i % W - W * .5) * .012; if (e < be) { be = e; best = i; } }
      if (best < 0) break; const y = best / (W * Dp) | 0; let s = 0; dom[best].forEach((v, t) => v && (s += wt(t, y))); let r = R() * s, pick = -1; dom[best].forEach((v, t) => { if (v && pick < 0 && (r -= wt(t, y)) <= 0) pick = t; }); dom[best] = dom[best].map((_, t) => t === pick); step++; order[best] = step; if (!spread(best)) bad = true; }
    if (!bad) { const grid = []; for (let i = 0; i < n; i++) grid.push({ t: TILES[dom[i].indexOf(true)], order: Math.max(0, order[i]) / step, x: i % W, z: (i / W | 0) % Dp, y: i / (W * Dp) | 0 }); return { grid, step, attempt }; }
  }
  return { grid: [], step: 0, attempt: -1 };
}
