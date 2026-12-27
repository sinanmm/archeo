// Plays the packed film: one small H.264 file, decoded by the device's video chip and drawn with WebGL.
//  - runs in a worker (tape.worker.js), so neither decoding nor drawing can hold up scrolling
//  - scroll position maps to a frame; only the frames around it are kept, the rest are decoded again when needed
//  - it learns how fast the device decodes. When scrolling is faster than that, it hops between whole pictures and blends them
//  - the file is read front to back, the way people scroll, and can be watched while it is still arriving
import portrait from './data/tape-p.json';
import landscape from './data/tape-l.json';
export const TAPES = { p: portrait, l: landscape };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), AHEAD = 9;

const VS = `#version 300 es
out vec2 u;uniform vec2 k;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);u=vec2(p.x,-p.y)*k*.5+.5;gl_Position=vec4(p,0.,1.);}`;
// two neighbouring frames, a touch of sharpening for the enlargement, and the film's grain, which also hides banding in the sky
const FS = `#version 300 es
precision highp float;in vec2 u;out vec4 o;uniform sampler2D A,B;uniform float m,s,e;uniform vec2 px;
vec3 rd(sampler2D t){vec3 c=texture(t,u).rgb;if(e<.01)return c;vec3 n=texture(t,u+px).rgb+texture(t,u-px).rgb+texture(t,u+px*vec2(1,-1)).rgb+texture(t,u+px*vec2(-1,1)).rgb;return c+clamp((c-n*.25)*e,-.05,.05);}
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){vec3 c=rd(A);if(m>0.)c=mix(c,rd(B),m);float l=dot(c,vec3(.3,.6,.1));o=vec4(c+(h(gl_FragCoord.xy+s)-.5)*.022*mix(1.,.35,l),1.);}`;

export const playable = async set => { const M = TAPES[set]; if (!('VideoDecoder' in self) || !M.size.length) return false; try { return (await VideoDecoder.isConfigSupported(config(M))).supported; } catch { return false; } };
const config = M => ({ codec: M.codec, codedWidth: M.w, codedHeight: M.h, description: Uint8Array.from(atob(M.avcc), c => c.charCodeAt(0)), optimizeForLatency: true });

export class Tape {
  constructor(canvas, { set, base, calm, ease = 10, room = 20 }, say) {
    const M = this.M = TAPES[set]; this.c = canvas; this.base = base; this.say = say; this.calm = calm; this.ease = ease; this.room = room; this.n = M.size.length; this.off = [0]; for (const s of M.size) this.off.push(this.off.at(-1) + s);
    this.tex = new Map(); this.free = []; this.fly = new Map(); this.stamp = 0; this.next = -1; this.have = 0; this.goal = 0; this.T = 0; this.pos = 0; this.dir = 1; this.clock = calm ? 1 : 0; this.last = ''; this.on = true; this.bad = 0; this.outAt = 0; this.still = new Map(); this.asked = new Set(); this.asking = 0; this.queue = 6; this.ghost = null; this.fade = 1; this.pace = 0; this.ms = 5; this.crisp = 0;
    const o = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }; this.g = canvas.getContext('webgl2', o); if (!this.g) throw new Error('no webgl2'); this.gl();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { this.tex.clear(); this.still.clear(); this.asked.clear(); this.free = []; this.ghost = null; this.next = -1; this.last = ''; this.gl(); this.lost = false; });
    this.wake();
  }
  gl() {
    const g = this.g, sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); return x; }, p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error('shader: ' + g.getProgramInfoLog(p));
    g.useProgram(p); g.bindVertexArray(g.createVertexArray()); this.u = {}; for (const n of ['k', 'm', 's', 'e', 'px', 'A', 'B']) this.u[n] = g.getUniformLocation(p, n); g.uniform1i(this.u.B, 1); g.uniform2f(this.u.px, .7 / this.M.w, .7 / this.M.h); g.disable(g.DEPTH_TEST); this.fit();
  }
  size(w, h, dpr) { this.box = [w, h, dpr]; this.fit(); }
  fit() { if (!this.box) return; const [w, h, dpr] = this.box, { w: W, h: H } = this.M, s = Math.max(w / W, h / H), d = Math.min(dpr, Math.max(.75, 1.05 / s)), cw = Math.round(w * d), ch = Math.round(h * d); if (this.c.width !== cw || this.c.height !== ch) { this.c.width = cw; this.c.height = ch; } this.g.viewport(0, 0, cw, ch); this.g.uniform2f(this.u.k, w / s / W, h / s / H); this.last = ''; if (this.shown) this.draw(); }

  /* the file */
  async pull() {
    const id = this.job = {}, stop = this.stopper = new AbortController(); let miss = 0; this.buf ??= new Uint8Array(this.off[this.n]);
    while (id === this.job && this.have < this.buf.length) { try { const from = this.have, r = await fetch(`${this.base}film/${this.M.file}?${this.off[this.n]}`, { signal: stop.signal, headers: from ? { Range: `bytes=${from}-` } : {} }); if (!r.ok) { if (r.status < 500) miss = 9; throw new Error(r.status); } let at = r.status === 206 ? from : 0; const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done || id !== this.job) break; this.buf.set(value.subarray(0, this.buf.length - at), at); at += value.length; if (at > this.have) this.have = at; miss = 0; if (!this.told && this.got(Math.min(12, this.n - 1))) { this.told = true; this.say('data'); } } if (this.have < this.buf.length && id === this.job) throw new Error('short'); } catch (e) { if (id !== this.job) return; if (++miss > 5) { if (!this.shown) this.fail('file: ' + e.message); return; } await new Promise(r => setTimeout(r, 250 * 2 ** miss)); } }
  }
  got(i) { return this.off[i + 1] <= this.have; }

  /* the decoder */
  open() { try { this.d?.close(); } catch { /* already closed */ } this.fly.clear(); this.flushing = 0; this.next = -1; const d = this.d = new VideoDecoder({ output: f => d === this.d ? this.take(f) : f.close(), error: e => d === this.d && this.trip(e) }); d.configure(config(this.M)); }
  trip(e) { this.fly.clear(); if (++this.bad > 3) return this.fail('decoder: ' + e.message); try { this.open(); } catch (x) { this.fail('decoder: ' + x.message); } }
  key(i) { return i - i % this.M.gop; }
  feed(i) { const k = i % this.M.gop === 0, t = ++this.stamp * 1000; this.fly.set(t, i); if (this.fly.size === 1) this.outAt = this.now; this.next = i + 1; try { this.d.decode(new EncodedVideoChunk({ type: k ? 'key' : 'delta', timestamp: t, data: this.buf.subarray(this.off[i], this.off[i + 1]) })); } catch (e) { this.trip(e); } }
  take(f) { // a finished frame goes straight into a texture, and its memory straight back to the decoder
    const i = this.fly.get(f.timestamp), t1 = performance.now(); if (this.fly.size > 1 && this.t1) this.ms += (Math.min(80, t1 - this.t1) - this.ms) * .12; this.t1 = this.fly.size > 1 ? t1 : 0; this.outAt = this.now; for (const t of this.fly.keys()) if (t <= f.timestamp) this.fly.delete(t); // frames come out in the order they went in
    if (i === undefined || this.lost || this.tex.has(i) || (i - this.pos) * this.dir < -4) return f.close(); const far = k => { const d = (k - this.pos) * this.dir; return d < -2 ? 60 - d : Math.abs(d); };
    if (this.tex.size >= this.room) { let w = -1, wd = far(i); for (const k of this.tex.keys()) { const d = far(k); if (d > wd) { wd = d; w = k; } } if (w < 0) return f.close(); this.free.push(this.tex.get(w)); this.tex.delete(w); }
    this.tex.set(i, this.load(this.free.pop(), f)); f.close(); this.bad = 0;
  }
  load(t, im) { const g = this.g; g.activeTexture(g.TEXTURE0); if (!t) { t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); } else g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im); return t; }
  plan() { // decide what to decode next
    if (this.flushing && this.now - this.flushing > 1200) { this.flushing = 0; this.trip(new Error('stuck')); } if (this.d?.state !== 'configured' || this.flushing) return; const c = clamp(Math.floor(this.pos), 0, this.n - 1), here = i => this.tex.has(i) || [...this.fly.values()].includes(i), last = this.n - 1;
    if (this.now - this.outAt > 140 && [...this.fly.values()].some(i => i >= c && i <= c + 2)) { this.flushing = this.now; this.queue = Math.min(16, this.queue + 4); const d = this.d; this.next = -1; d.flush().catch(() => {}).finally(() => { if (d !== this.d) return; this.flushing = 0; this.fly.clear(); }); return; } // some decoders sit on the last frames until told to let go
    if (this.dir > 0 && this.fly.size > 3 && this.pace > .5 && this.next < c - 1) this.ms = Math.max(this.ms, Math.min(60, 14.5 / this.pace)); // already falling behind: no need to wait for the average
    const G = this.M.gop, fit = 13 / this.ms; if (this.pace > Math.max(.5, fit)) { // faster than this device decodes: whole pictures only, as many as it can manage
      const S = G * Math.ceil(this.pace / (fit * G)), lead = this.pos + this.dir * this.pace * this.ms * (1 + this.fly.size) / 16.7, base = Math.floor(lead / S) * S; for (let j = this.dir > 0 ? 0 : 1, n = 0; n < 4 && this.fly.size < 3; n++, j += this.dir) { const k = base + j * S; if (k < 0) break; const q = Math.min(k, this.key(last)); if (!here(q)) { if (!this.got(q)) break; this.feed(q); } if (q < k) break; } return;
    }
    let room = this.queue - this.fly.size;
    if (this.dir > 0) { const end = Math.min(last, c + Math.max(AHEAD, this.queue + 2)); while (room-- > 0) { let m = c; while (m <= end && here(m)) m++; if (m > end) return; const i = this.next > this.key(m) && this.next <= m ? this.next : this.key(m); if (!this.got(i)) return; this.feed(i); } }
    else { const lo = Math.max(0, c - AHEAD); let m = Math.min(last, c + 1); while (m >= lo && here(m)) m--; if (m < lo) return; const k = this.key(m); if (this.next > k && this.next <= m) { while (room-- > 0 && this.next <= m && this.got(this.next)) this.feed(this.next); } else if (this.fly.size < 3 && this.got(k)) this.feed(k); }
  }
  async ask(c) { // not downloaded that far yet: borrow single pictures, at half size, from the plain film
    if (c < this.M.intro || this.asking > 2) return; const S = this.M.still, k = clamp(Math.round(this.M.at[c - this.M.intro] / S.end * (S.n - 1) / 8) * 8, 0, S.n - 1); if (this.asked.has(k)) return; this.asked.add(k); this.asking++;
    try { const f = await (await fetch(`${this.base}film/${S.dir}/${String(k).padStart(3, '0')}.webp`)).blob(), b = await createImageBitmap(f, { resizeWidth: this.M.w >> 1, resizeHeight: this.M.h >> 1 }).catch(() => createImageBitmap(f)); if (!this.asleep && !this.lost) { this.still.set(this.where(k / (S.n - 1) * S.end), this.load(null, b)); this.last = ''; } b.close(); } catch { /* the packed film will get there */ } this.asking--;
  }

  /* position */
  where(T) { const a = this.M.at, n = a.length; if (T <= 0) return this.M.intro; if (T >= a[n - 1]) return this.n - 1; let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = lo + hi >> 1; if (a[m] <= T) lo = m; else hi = m; } return this.M.intro + lo + (T - a[lo]) / (a[hi] - a[lo]); }
  aim(T, on, jump) { this.goal = T; this.on = on; if (jump) { this.T = T; this.leap = true; } }
  tick(now) {
    const dt = Math.min(.1, (now - (this.now ?? now)) / 1000); this.now = now; if (!this.on || this.asleep || this.lost) return;
    this.T += (this.goal - this.T) * (1 - Math.exp(-dt * this.ease)); const moving = Math.abs(this.goal - this.T) > .0004; if (!moving) this.T += (this.goal - this.T) * .2;
    const I = this.M.intro, f = this.where(this.T); if (this.leap) { this.leap = false; if (this.clock >= 1) this.pos = f; else if (this.T > .02) { this.clock = 1; this.pos = f; this.say('eroded'); } } const was = this.pos;
    if (this.clock < 1) { // the valley erodes as the page opens. Scrolling hurries it along
      if (this.T > .012) { this.clock = 1; const k = Math.floor(this.pos); if (this.shown && this.tex.has(k)) { this.ghost = this.tex.get(k); this.tex.delete(k); this.fade = 0; } } else if (this.shown && (this.got(I + 2) || this.clock > 0)) this.clock = Math.min(1, this.clock + dt / (this.T > .002 ? .8 : 3)); const x = this.clock; this.pos = x < 1 ? x * x * (3 - 2 * x) * I : f; if (x >= 1) this.say('eroded');
    } else { const to = moving ? f : Math.round(f); this.pos += (to - this.pos) * (moving ? 1 : 1 - Math.exp(-dt * 6)); if (Math.abs(to - this.pos) < .01) this.pos = to; } // comes to rest on a clean frame
    const v = this.pos - was; this.pace += (Math.abs(v) * .0167 / Math.max(dt, .008) - this.pace) * .3; this.crisp += ((Math.abs(v) < .02 ? .35 : 0) - this.crisp) * (1 - Math.exp(-dt * 7)); if (this.crisp > .345) this.crisp = .35; if (Math.abs(v) > .02) this.dir = v < 0 ? -1 : 1; if (this.fade < 1) this.fade = Math.min(1, this.fade + dt / .45); this.plan(); this.draw();
  }
  draw() {
    let lo = -1, hi = 1e9, A = null, B = null, m = 0, tag; for (const k of this.tex.keys()) { if (k <= this.pos && k > lo) lo = k; if (k > this.pos && k < hi) hi = k; }
    const c = clamp(Math.floor(this.pos), 0, this.n - 1), near = lo >= 0 && this.pos - lo < 1, both = lo >= 0 && hi < 1e9;
    if (near || (both && hi - lo <= 24)) { A = this.tex.get(lo); m = both ? clamp(((this.pos - lo) / (hi - lo) - .25) / .5, 0, 1) : 0; if (near && hi - lo > 6) m = 0; B = m > 0 ? this.tex.get(hi) : null; tag = `${lo}:${B ? hi : ''}:${m.toFixed(2)}`; }
    else { let bk = this.pos - lo < hi - this.pos && lo >= 0 ? lo : hi, bd = Math.abs(bk - this.pos); if (!this.got(c)) { this.ask(c); for (const [k, t] of this.still) { const d = Math.abs(k - this.pos); if (d < bd - 2) { bd = d; bk = k; A = t; } } } A ??= this.tex.get(bk); if (!A) return; tag = 'n' + bk; }
    if (this.ghost) { if (this.fade < 1) { B = A; A = this.ghost; m = this.fade; tag = 'g' + m; } else { this.free.push(this.ghost); this.ghost = null; } } // dissolve out of the opening when scrolling cuts it short
    tag += '|' + this.crisp.toFixed(2); if (tag === this.last) return; this.last = tag; const g = this.g; g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, B || A); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, A); g.uniform1f(this.u.m, m); g.uniform1f(this.u.e, this.crisp); g.uniform1f(this.u.s, (this.now * .37) % 431); g.drawArrays(g.TRIANGLES, 0, 3);
    if (!this.shown) { this.shown = true; this.say('shown'); }
  }
  /* while the live film plays, this one gives everything back except what it has downloaded */
  rest() { this.asleep = true; this.job = null; this.stopper?.abort(); try { this.d?.close(); } catch { /* already closed */ } this.d = null; for (const t of [...this.tex.values(), ...this.free, ...this.still.values(), this.ghost]) t && this.g.deleteTexture(t); this.ghost = null; this.tex.clear(); this.still.clear(); this.asked.clear(); this.free = []; this.last = ''; }
  wake() { this.asleep = false; try { this.open(); } catch (e) { return this.fail('decoder: ' + e.message); } this.pull(); }
  stop() { this.rest(); }
  fail(why) { if (this.over) return; this.over = true; this.rest(); this.say('fail', why); }
}
