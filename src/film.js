// Plays the pre-rendered film on a 2-D canvas.
//  - every file is kept compressed; only a small window around the playhead is held decoded, so a phone never runs out of memory
//  - a few frames across the whole film stay decoded at half size, so a hard flick always has a picture to show
//  - neighbouring frames are blended while moving and settle on a clean frame at rest, so there are no steps and no ghosts
export const SETS = { p: { n: 161, end: .985, intro: 14, w: 760, h: 1440 }, l: { n: 97, end: 1, intro: 0, w: 1600, h: 900 } };
const pad = i => String(i).padStart(3, '0'), clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class Reel {
  constructor(canvas, set) {
    this.set = set; this.s = SETS[set]; this.c = canvas; this.g = canvas.getContext('2d', { alpha: false }); this.blob = new Map(); this.bmp = new Map(); this.key = new Map(); this.busy = new Set(); this.at = 0; this.pos = null; this.dead = false; this.last = '';
    this.R = matchMedia('(pointer:coarse)').matches ? 7 : 12; this.step = 10;
  }
  url(k) { return `./film/${this.set}/${k}.webp`; }
  async get(k) { // compressed file, tried three times
    if (this.blob.has(k)) return this.blob.get(k);
    for (let n = 0; n < 3 && !this.dead; n++) { try { const r = await fetch(this.url(k)); if (!r.ok) throw new Error(r.status); const b = await r.blob(); this.blob.set(k, b); return b; } catch { await new Promise(r => setTimeout(r, 300 * 3 ** n)); } }
    return null;
  }
  async decode(b, half) {
    if (self.createImageBitmap) { try { return await createImageBitmap(b, half ? { resizeWidth: this.s.w >> 1, resizeHeight: this.s.h >> 1, resizeQuality: 'medium' } : undefined); } catch { try { return await createImageBitmap(b); } catch { /* fall through to an <img> */ } } }
    const im = new Image(), u = URL.createObjectURL(b); im.src = u; try { await im.decode(); return im; } catch { return null; } finally { setTimeout(() => URL.revokeObjectURL(u), 5000); }
  }
  async open(T, prog) {
    const { n, end, intro } = this.s; this.at = clamp(T / end, 0, 1) * (n - 1); this.pos = this.at; const keys = []; for (let i = 0; i < n; i += this.step) keys.push(i); if (keys.at(-1) !== n - 1) keys.push(n - 1);
    const names = T < .01 ? Array.from({ length: intro }, (_, i) => 'i' + pad(i)) : [], near = Math.round(this.at), all = names.length + 2; let done = 0; const tick = () => prog(++done / all);
    // 1. the opening picture. Nothing else is asked for until it is here, so it arrives quickly even on a weak signal
    const first = await Promise.race([this.get(pad(near)), new Promise(r => setTimeout(r, 12000, null))]); if (first) this.put(near, await this.decode(first)); tick();
    // 2. the erosion opening, if it can be here within three seconds. Otherwise the page opens without it
    const load = names.map(k => this.get(k).then(async b => { if (b && !this.late) this.key.set(k, await this.decode(b)); tick(); }));
    await Promise.race([Promise.all(load), new Promise(r => setTimeout(r, 3000))]); this.late = true; this.morph = names.every(k => this.key.get(k)) ? names : null; if (!this.morph) for (const k of names) { this.key.get(k)?.close?.(); this.key.delete(k); }
    // 3. a rough pass over the whole film, then every frame, while the page is already in use
    this.spare(keys).then(() => this.stream());
  }
  async spare(keys) { const q = [...keys]; const run = async () => { while (q.length && !this.dead) { const i = q.shift(), b = await this.get(pad(i)); if (b && !this.dead) { const m = await this.decode(b, true); if (this.dead) m?.close?.(); else this.key.set(i, m); } } }; await Promise.all([run(), run(), run(), run()]); }
  put(i, b) { if (!b) return; if (this.dead) return void b.close?.(); this.bmp.get(i)?.close?.(); this.bmp.set(i, b); this.last = ''; }
  async stream() { // the rest arrives in the background: near the playhead first, then coarse to fine
    const { n } = this.s, left = new Set(Array.from({ length: n }, (_, i) => i).filter(i => !this.blob.has(pad(i)))); const next = () => { let best = -1, bs = 1e9; for (const i of left) { const d = Math.abs(i - this.at - 3), s = d < 14 ? d : 20 + (i % 4 ? i % 2 ? 40 : 20 : 0) + d * .1; if (s < bs) { bs = s; best = i; } } left.delete(best); return best; };
    const run = async () => { while (left.size && !this.dead) await this.get(pad(next())); }; await Promise.all(Array.from({ length: 5 }, run));
  }
  window(dir) { // keep frames around the playhead decoded, a little further ahead than behind
    const c = Math.round(this.at), R = this.R, lo = c - (dir < 0 ? R : 4), hi = c + (dir < 0 ? 4 : R); for (const [i, b] of this.bmp) if (i < lo - 3 || i > hi + 3) { b.close?.(); this.bmp.delete(i); }
    for (let d = 0; d <= R && this.busy.size < 4; d++) for (const i of d ? [c + d, c - d] : [c]) { if (i < Math.max(0, lo) || i > Math.min(this.s.n - 1, hi) || this.bmp.has(i) || this.busy.has(i) || this.busy.size >= 4) continue; const b = this.blob.get(pad(i)); if (!b) continue; this.busy.add(i); this.decode(b).then(m => { this.busy.delete(i); if (m) this.put(i, m); }, () => this.busy.delete(i)); }
  }
  pick(i) { if (this.bmp.has(i)) return [this.bmp.get(i), i]; for (let d = 1; d < 4; d++) { if (this.bmp.has(i - d)) return [this.bmp.get(i - d), i - d]; if (this.bmp.has(i + d)) return [this.bmp.get(i + d), i + d]; } let b = null, bd = 1e9, bi = -1; for (const [k, m] of [...this.key, ...this.bmp]) if (typeof k === 'number' && m && Math.abs(k - i) < bd) { bd = Math.abs(k - i); b = m; bi = k; } return [b, bi]; }
  // how much larger the film is drawn than a photo that just fills the screen: the closing photo is scaled to match
  fit(w, h) { this.zoom = Math.max(1, w / this.s.w * this.s.h / Math.max(h, w * 9 / 16)); const k = Math.min(devicePixelRatio || 1, this.s.w * 1.15 / w, 2.5); const W = Math.round(w * Math.max(k, .75)), H = Math.round(W * h / w); if (this.c.width !== W || this.c.height !== H) { this.c.width = W; this.c.height = H; this.last = ''; } }
  paint(im, a) { const w = im.width, h = im.height, { width: W, height: H } = this.c, k = Math.max(W / w, H / h); this.g.globalAlpha = a; this.g.drawImage(im, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k); }
  draw(T, dt, intro, moving) {
    const { n, end } = this.s, f = clamp(T / end, 0, 1) * (n - 1), dir = f - this.at; this.at = f; this.window(dir);
    if (this.morph?.length && intro < 1 && f < 1) { const x = intro * this.morph.length, i = Math.min(this.morph.length - 1, Math.floor(x)); const tag = 'm' + x.toFixed(2); if (tag === this.last) return; this.last = tag; this.paint(this.key.get(this.morph[i]), 1); const nx = this.key.get(this.morph[i + 1]) || this.pick(0)[0]; if (nx) this.paint(nx, x - i); this.g.globalAlpha = 1; return; }
    if (this.morph?.length && intro >= 1) { for (const k of this.morph) { this.key.get(k)?.close?.(); this.key.delete(k); } this.morph = null; }
    if (this.pos === null) this.pos = f; const goal = moving ? f : Math.round(f); this.pos += (goal - this.pos) * (moving ? 1 : 1 - Math.exp(-dt * 7)); if (Math.abs(goal - this.pos) < .004) this.pos = goal;
    const i = Math.floor(this.pos); let a = this.pos - i; a = clamp((a - .15) / .7, 0, 1); const [A, ia] = this.pick(i); if (!A) return; const B = a > 0 && this.bmp.get(i + 1); const tag = `${ia}:${B ? a.toFixed(2) : 0}:${A.width}`; if (tag === this.last) return; this.last = tag; this.paint(A, 1); if (B && ia !== i + 1) this.paint(B, a); this.g.globalAlpha = 1;
  }
  stop() { this.dead = true; for (const m of [this.bmp, this.key]) { for (const b of m.values()) b?.close?.(); m.clear(); } this.blob.clear(); }
}
