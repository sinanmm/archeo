// Draws the live 3D film away from the page, so building and drawing it can never hold up scrolling.
// It takes over from the packed film only once everything is built and it has shown that it is fast enough.
import { World } from './world.js';
const clamp = x => Math.min(1, Math.max(0, x)), ss = x => { x = clamp(x); return x * x * (3 - 2 * x); };
let world, T = 0, goal = 0, on = true, mx = 0, my = 0, t0 = 0, last = 0, box, force, calm, busy = false;
const fit = () => world.resize(box[0], box[1], Math.min(box[2], world.q.dpr));
const cost = t => { const a = performance.now(); world.render(t, 20, 1); world.r.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4)); return performance.now() - a; };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function build(d) {
  box = d.size; force = d.force; calm = d.calm; world = new World(d.canvas, d.tier); d.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); postMessage('lost'); });
  await world.load(d.base); world.resize(box[0], box[1], .12); await world.warm(); // small pictures first: the shaders are what takes time
  fit(); if (!force) { // the settlement is the heaviest view. Give up pixels, then lens blur, and leave the packed film on if that is not enough
    cost(.6); await wait(30); let ms = Math.min(cost(.6), cost(.6)); if (ms > 15) { world.scale = Math.max(.55, Math.sqrt(14 / ms)); fit(); await wait(30); cost(.6); ms = Math.min(cost(.6), cost(.6)); } if (ms > 19) { world.q.lens = 0; ms = Math.min(cost(.6), cost(.6)); } if (ms > 24) throw new Error('too slow: ' + Math.round(ms) + ' ms');
  }
  postMessage('ready');
}
/* hold the frame rate: give up pixels first, then lens blur, then bounced light, then hand back to the packed film */
let acc = 0, cnt = 0; function pace(d, now) { if (d > 250 || force || now - t0 < 1500) return; acc += d; if (++cnt < 45) return; const m = acc / cnt; acc = cnt = 0; if (m <= 21) return; const less = lo => { world.scale = Math.max(lo, world.scale * .86); fit(); }; if (world.scale > .7) less(.7); else if (world.q.lens) world.q.lens = 0; else if (world.scale > .5) less(.5); else if (m > 28 && world.q.ao) world.q.ao = false; else if (m > 38) postMessage('slow'); }
function beat(now) {
  requestAnimationFrame(beat); const d = now - last, dt = Math.min(.1, d / 1000); last = now; if (!on) { acc = cnt = 0; return; } T += (goal - T) * (1 - Math.exp(-dt * 10)); if (Math.abs(goal - T) < 1e-5) T = goal; if (T >= .985) return;
  if (!t0) t0 = now; pace(d, now); const m = world.mouse, s = (now - t0) / 1000; m.x += (mx - m.x) * .05; m.y += (my - m.y) * .05; world.match = 1 - ss((s - .8) / 2.6); world.render(T, clock0 + (calm ? 0 : s), 1); if (!busy) { busy = true; postMessage('on'); }
}
let clock0 = 8;
onmessage = ({ data: d }) => {
  if (Array.isArray(d)) { [goal, on, mx, my] = d; return; }
  if (d.canvas) return void build(d).catch(e => postMessage('fail: ' + e.message));
  if (d.size) { box = d.size; if (world?.post && t0) { fit(); if (T < .985) world.render(T, clock0 + (performance.now() - t0) / 1000, 1); } }
  if (d.go) { T = goal = d.go[0]; clock0 = 8 + T * 19; last = performance.now(); requestAnimationFrame(beat); }
};
