import Lenis from 'lenis';
import logo from './data/logo.json';
import { Reel } from './film.js';
import { Tape, playable } from './tape.js';
import { LANDMARKS, HOMES, PLACES } from './data/content.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, out = x => 1 - (1 - clamp(x)) ** 4;
const q = new URLSearchParams(location.search), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, fine = matchMedia('(hover:hover) and (pointer:fine)').matches, small = Math.min(innerWidth, innerHeight) < 620;

/* ---------- brand marks, all from the studio's own logo */
const evenodd = d => `<path fill-rule="evenodd" d="${d}"/>`;
$('.brand').innerHTML = `<svg viewBox="0 0 1440 412" aria-hidden="true">${evenodd(logo.mark.d)}<g transform="translate(455 8)">${logo.letters.map(l => `<g transform="translate(${l.x} 0)">${evenodd(l.d)}</g>`).join('')}<g transform="translate(0 203)">${evenodd(logo.arch.d)}</g></g></svg>`;
const wordSVG = () => { const x0 = logo.letters[0].x, x1 = logo.letters.at(-1).x + logo.letters.at(-1).w; return `<svg viewBox="${x0} 0 ${x1 - x0} 203" aria-hidden="true">${logo.letters.map(l => `<g class="l" data-x="${l.x}" transform="translate(${l.x} 0)">${evenodd(l.d)}</g>`).join('')}</svg>`; };
$('#foot').innerHTML = wordSVG();
// the opening shows the complete logo. Its mark is cut into three solid pieces and its two words into letters, so each part can move by itself
// on layers of its own: the letters are drawn once and then only moved, which phones do without effort
const cut = d => d.match(/M[^M]*/g), span = (d, k) => { const x = d.match(/-?[\d.]+/g).filter((_, i) => i % 2 === k).map(Number); return [Math.min(...x), Math.max(...x)]; };
const apart = d => { const g = []; for (const p of cut(d)) { const [a, b] = span(p, 0), o = g.find(q => a < q.b && b > q.a); if (o) { o.d += p; o.a = Math.min(o.a, a); o.b = Math.max(o.b, b); } else g.push({ d: p, a, b }); } return g.sort((m, n) => m.a - n.a).map(q => q.d); };
const mk = cut(logo.mark.d), pieces = [ // path, place, drift while scrolling away, delay on the way in
  [mk.filter((_, i) => i !== 1 && i !== 5).join(''), 0, 0, -44, -34, 0], [mk[1], 0, 0, -166, 2, .26], [mk[5], 0, 0, -188, 46, .14],
  ...logo.letters.map((l, i) => [l.d, 455 + l.x, 8, 26 + i * 27, -30, .16 + i * .05]), ...apart(logo.arch.d).map((d, i) => [d, 455, 211, 26 + i * 15, 34, .30 + i * .03])];
$('#word').innerHTML = pieces.map(([d, x, y]) => { const [a, b] = span(d, 0), [t, u] = span(d, 1), m = 2, w = b - a + 2 * m, h = u - t + 2 * m; return `<svg aria-hidden="true" viewBox="${a - m} ${t - m} ${w} ${h}" style="left:${(x + a - m) / 14.45}%;top:${(y + t - m) / 4.12}%;width:${w / 14.45}%;height:${h / 4.12}%">${evenodd(d)}</svg>`; }).join('');
const parts = $$('#word svg'), word = $('#word'); let gone = false, unit = 1;

/* ---------- captions: words behind masks */
const caps = $$('.cap').map(el => { const h = el.querySelector('h2'), wrap = n => [...n.childNodes].forEach(c => { if (c.nodeType === 3) { const f = document.createDocumentFragment(); c.textContent.split(/(\s+)/).forEach(w => { if (!w.trim()) return f.append(w); const o = document.createElement('span'), i = document.createElement('span'); o.className = 'w'; i.textContent = w; o.append(i); f.append(o); }); c.replaceWith(f); } else wrap(c); }); wrap(h); return { el, a: +el.dataset.a, b: +el.dataset.b, w: [...h.querySelectorAll('.w>span')], rest: [...el.children].filter(c => c !== h), on: null }; });
const frame = $('.frame'), veil = $('.veil'), halo = $('.halo'), room = $('#room'), film = $('#film'), nav = $('#nav');

/* ---------- sections */
$('#marq').innerHTML = Array(2).fill(['Resorts', 'Residences', 'Interiors', 'Townships', 'Landscape', 'Commerce'].map(w => `<span>${w}</span><i>✦</i>`).join('')).join('');
const say = $('#say'); say.innerHTML = say.textContent.trim().split(' ').map(w => `<span>${w}</span>`).join(' '); const sayW = [...say.children];
$('#rail').innerHTML = LANDMARKS.map((p, i) => `<button class="lm" data-img="${p.img}"><span class="im"><img src="./work/${p.img}.webp" srcset="./work/${p.img}-s.webp 900w, ./work/${p.img}.webp 2000w" sizes="(max-width:820px) 90vw, 76vw" alt="${p.name}, ${p.place}" loading="lazy"${p.focus ? ` style="object-position:${p.focus}"` : ''}></span><b aria-hidden="true">${i + 1}</b><span class="t"><span><strong>${p.name}</strong><small>${p.place}</small></span><span>${p.text}</span></span></button>`).join('');
$('#list').innerHTML = HOMES.map(p => `<li><button data-img="${p.img}"><img src="./work/${p.img}-s.webp" alt="" loading="lazy"><strong>${p.name}</strong><span>${p.place}</span><i aria-hidden="true">↗</i></button></li>`).join('');
$('#peek').innerHTML = HOMES.map(p => `<img src="./work/${p.img}-s.webp" alt="" loading="lazy" data-k="${p.img}">`).join('');
$('#places tbody').innerHTML = PLACES.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');

/* project viewer: one picture, or a strip that swipes */
const view = $('#view'), strip = $('#shots'), all = [...LANDMARKS, ...HOMES]; let shots = [], at = 0, turnAt = 0;
const pic = ([k, t], i, p) => `<img src="./work/${k}.webp" srcset="./work/${k}-s.webp 900w, ./work/${k}.webp 2000w" sizes="(max-width:820px) 70vw, 1240px" alt="${p.name}, ${t || p.place}"${i ? ' loading="lazy"' : ''} decoding="async">`;
const showAt = i => { at = i; $('#shot').textContent = `${shots[i][1]}\n${i + 1} of ${shots.length}`; $('#back').disabled = i === 0; $('#fwd').disabled = i === shots.length - 1; };
const turn = d => { const i = clamp(at + d, 0, shots.length - 1); if (i === at) return; turnAt = performance.now(); strip.scrollTo({ left: i * strip.clientWidth, behavior: calm ? 'auto' : 'smooth' }); showAt(i); };
const open = k => { const p = all.find(x => x.img === k); shots = p.shots || [[k]]; strip.innerHTML = shots.map((s, i) => pic(s, i, p)).join(''); view.classList.toggle('many', shots.length > 1); view.querySelector('h3').textContent = p.name; view.querySelector('.where').textContent = p.place; view.querySelector('.what').textContent = p.more || p.text; view.showModal(); view.scrollTop = 0; strip.scrollLeft = 0; if (shots.length > 1) showAt(0); };
strip.addEventListener('scroll', () => { if (shots.length < 2 || performance.now() - turnAt < 700) return; const i = clamp(Math.round(strip.scrollLeft / strip.clientWidth), 0, shots.length - 1); if (i !== at) showAt(i); }, { passive: true });
$('#back').onclick = () => turn(-1); $('#fwd').onclick = () => turn(1); view.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && shots.length > 1) { e.preventDefault(); turn(d); } });
$$('[data-img]').forEach(b => b.addEventListener('click', () => open(b.dataset.img))); $('#shut').onclick = () => view.close(); view.addEventListener('click', e => e.target === view && view.close());
/* rail */
const rail = $('#rail'), cards = [...rail.children]; let pinned = false, travel = 0, marqW = 1; const land = $('#landmarks');
function layRail() { marqW = $('#marq').scrollWidth / 2 || 1; pinned = !calm && fine && innerWidth > 1000 && innerHeight > 560; land.classList.toggle('pinned', pinned); land.style.height = ''; travel = rail.scrollWidth - rail.clientWidth; if (pinned) land.style.height = innerHeight + travel * 1.15 + 'px'; else rail.scrollLeft = 0; }
let aim = 0, aimAt = 0; const from = c => performance.now() - aimAt < 900 ? aim : c, to_ = i => { aim = clamp(i, 0, cards.length - 1); aimAt = performance.now(); return aim; };
const go = d => { if (pinned) { const st = land.offsetTop, step = cards[1].offsetLeft - cards[0].offsetLeft, i = to_(from(Math.round(rail.scrollLeft / step)) + d), to = st + Math.min(i * step, travel) * 1.15; return lenis ? lenis.scrollTo(to, { duration: 1 }) : scrollTo(0, to); } const c = cards.reduce((m, x, i) => Math.abs(x.offsetLeft - rail.scrollLeft - cards[0].offsetLeft) < Math.abs(cards[m].offsetLeft - rail.scrollLeft - cards[0].offsetLeft) ? i : m, 0); rail.scrollTo({ left: cards[to_(from(c) + d)].offsetLeft - cards[0].offsetLeft, behavior: calm ? 'auto' : 'smooth' }); }; $('#prev').onclick = () => go(-1); $('#next').onclick = () => go(1); cards.forEach((c, i) => c.addEventListener('focus', () => { if (pinned && c.matches(':focus-visible')) go(i - Math.round(rail.scrollLeft / (cards[1].offsetLeft - cards[0].offsetLeft))); })); rail.addEventListener('keydown', e => { if (e.target !== rail) return; if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } });
/* contact */
const F = $('#form'), msg = () => { const d = new FormData(F); return `Hello Arkheo,\n\nI am planning: ${d.get('kind')}\n${d.get('note') || ''}\n\n${d.get('name')}\n${d.get('reach')}`; };
F.addEventListener('submit', e => { e.preventDefault(); const bad = ['#f-name', '#f-reach'].map($).find(i => !i.value.trim()); if (bad) { bad.focus(); $('#said').textContent = bad.id === 'f-name' ? 'Add your name first.' : 'Add a phone number or an email so we can reply.'; return; } const a = document.createElement('a'); a.href = `mailto:arkheoarchitects@gmail.com?subject=${encodeURIComponent('New project: ' + F.kind.value)}&body=${encodeURIComponent(msg())}`; a.click(); $('#said').textContent = 'Your email app should open now. If it does not, copy the message and send it to arkheoarchitects@gmail.com.'; });
$('#copy').onclick = async () => { try { await navigator.clipboard.writeText(msg()); $('#said').textContent = 'Copied. Send it to arkheoarchitects@gmail.com.'; } catch { $('#said').textContent = 'Copying is blocked here. Email arkheoarchitects@gmail.com or call +91 87141 13442.'; } };

/* ---------- scrolling */
let lenis = null; if (!calm && fine && !q.has('nolenis')) { lenis = new Lenis({ lerp: .085, wheelMultiplier: .9, prevent: n => n.closest?.('dialog') }); }
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => { const t = $(a.getAttribute('href')); if (!t) return; e.preventDefault(); lenis ? lenis.scrollTo(t.id === 'top' ? 0 : t, { duration: 1.4, lock: true }) : scrollTo({ top: t.id === 'top' ? 0 : t.getBoundingClientRect().top + scrollY }); if (t.id !== 'top') { t.tabIndex = -1; t.focus({ preventScroll: true }); } }));

const burger = $('#burger'), menu = o => { nav.classList.toggle('open', o); burger.setAttribute('aria-expanded', o); document.documentElement.style.overflow = o ? 'hidden' : ''; };
burger.onclick = () => menu(!nav.classList.contains('open')); $$('#menu a').forEach(a => a.addEventListener('click', () => menu(false), true));
addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { menu(false); burger.focus(); } });

/* ---------- cursor + hover preview */
const cur = $('#cur'), curS = cur.firstElementChild, peek = $('#peek'); let mx = innerWidth / 2, my = innerHeight / 2, cx = mx, cy = my, px = mx, py = my; if (fine) document.documentElement.classList.add('fine-cur');
if (fine) addEventListener('pointermove', e => { if (!cur.dataset.on) { cur.dataset.on = 1; cx = px = e.clientX; cy = py = e.clientY; } mx = e.clientX; my = e.clientY; const t = e.target; const im = t.closest?.('.lm'), inter = t.closest?.('a,button,input,select,textarea,dialog'); const st = im ? 'v' : inter ? 'h' : t.closest?.('#film') ? '' : 's'; if (cur.className !== st) { cur.className = st; curS.textContent = st === 'v' ? 'View' : ''; } }, { passive: true });
$$('#list button').forEach(b => { b.addEventListener('pointerenter', () => { if (!fine) return; peek.classList.add('on'); [...peek.children].forEach(i => i.classList.toggle('on', i.dataset.k === b.dataset.img)); }); }); $('#list').addEventListener('pointerleave', () => peek.classList.remove('on'));

/* ---------- the film
   The page opens on a still of the valley and never waits. Over it plays the packed film (tape.js), away from
   the page in a worker. Computers with a graphics card build the live 3D film meanwhile and change over to it
   unseen. Where the packed film cannot play, plain pictures do (film.js). */
const root = document.documentElement, shot = $('.shot'), stage = $('.stage'), BASE = new URL('./', document.baseURI).href, start = performance.now();
let T = 0, tgt = 0, on = true, tape = null, live = null, eroded = calm, touched = false, W = 0, H = 0, SH = 0, FH = 0;
for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(e, () => { touched = true; }, { passive: true, once: true });
const portrait = () => stage.clientWidth < stage.clientHeight * .95, dpr = () => Math.min(devicePixelRatio || 1, 2.5), box = () => [stage.clientWidth, stage.clientHeight, dpr()];
const sheet = () => { const c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true'); shot.insertBefore(c, room); return c; };
const crew = (w, c, msg) => { const o = c.transferControlToOffscreen(); w.postMessage({ canvas: o, base: BASE, calm, ...msg }, [o]); return w; };
function gpu() { try { const c = document.createElement('canvas').getContext('webgl2'); if (!c) return ''; const x = c.getExtension('WEBGL_debug_renderer_info'), n = String(c.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : c.RENDERER)); c.getExtension('WEBGL_lose_context')?.loseContext(); return /swiftshader|llvmpipe|software|basic render/i.test(n) ? '' : n || 'gpu'; } catch { return ''; } }
const offscreen = () => { try { const g = 'transferControlToOffscreen' in HTMLCanvasElement.prototype && new OffscreenCanvas(1, 1).getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } };

async function roll(how = q.get('tape') || 'worker') { // worker, then on the page, then plain pictures
  const set = portrait() ? 'p' : 'l'; tape?.stop(); const me = tape = { set, stop() { this.end?.(); this.c?.remove(); } };
  if (how !== 'pictures' && !await playable(set)) how = 'pictures'; if (how === 'worker' && !offscreen()) how = 'page'; if (tape !== me) return; const c = me.c = sheet(), opt = { set, ease: fine ? 10 : 14, calm: calm || eroded };
  // 'data' starts a clock: a decoder that stays silent is given up on
  const say = (what, why) => { if (tape !== me) return; if (what === 'shown') { c.classList.add('on'); root.dataset.tape = how; } else if (what === 'eroded') eroded = true; else if (what === 'data') { const look = () => { if (tape !== me || c.classList.contains('on')) return; if (document.hidden) return void setTimeout(look, 1500); say('fail', 'no picture'); }; setTimeout(look, 4000); } else if (what === 'fail') { console.warn('Film:', how, why); roll(how === 'worker' ? 'page' : 'pictures'); } };
  try {
    if (how === 'worker') { const w = crew(new Worker(new URL('./tape.worker.js', import.meta.url), { type: 'module' }), c, opt); w.onmessage = ({ data }) => say(...data); w.onerror = e => say('fail', e.message || 'worker'); Object.assign(me, { aim: a => w.postMessage(a), size: s => w.postMessage({ size: s }), rest: () => w.postMessage({ rest: 1 }), wake: () => w.postMessage({ wake: 1 }), end: () => w.terminate() }); }
    else if (how === 'page') { const t = new Tape(c, { ...opt, base: BASE }, say); Object.assign(me, { aim: a => t.aim(...a), size: s => t.size(...s), tick: n => t.tick(n), rest: () => t.rest(), wake: () => t.wake(), end: () => t.stop() }); }
    else { const r = new Reel(c, set), t1 = performance.now(); eroded = true; Object.assign(me, { reel: r, aim() {}, size: s => r.fit(s[0], s[1]), tick: (n, dt) => r.draw(T, dt, calm ? 1 : r.t0 ? ss(0, 1, (n - r.t0) / 3000) : 0, Math.abs(tgt - T) > .0006), rest: () => { r.hold = true; }, wake: () => { r.hold = false; }, end: () => r.stop() }); r.fit(...box()); r.open(T).then(() => { r.t0 = performance.now(); say('shown'); }); }
    me.size(box()); me.aim([T, on, true]); sent = '';
  } catch (e) { say('fail', e.message); }
}
function build(g) { // the live film, changed over to only when it is ready and fast enough
  const c = sheet(), weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4, force = q.get('film') === 'live'; let w; const me = { size: s => w.postMessage({ size: s }), aim: a => w.postMessage(a) };
  const drop = why => { if (me.over) return; me.over = true; console.info('Staying with the packed film:', why); w?.terminate(); c.classList.remove('on'); if (live === me) { live = null; tape.wake?.(); } setTimeout(() => c.remove(), 900); root.dataset.film = 'tape'; };
  try { w = crew(new Worker(new URL('./gl/live.worker.js', import.meta.url), { type: 'module' }), c, { size: box(), force, tier: q.get('q') || (weak ? 'low' : /nvidia|radeon (rx|pro)|apple m/i.test(g) ? 'high' : 'mid') }); } catch (e) { return drop(e.message); }
  w.onerror = e => drop(e.message || 'worker'); w.onmessage = ({ data }) => { if (data === 'ready') { const go = () => { if (!eroded && T < .012) return void setTimeout(go, 120); me.size(box()); w.postMessage({ go: [T] }); live = me; sent = ''; }; go(); } else if (data === 'on') { c.classList.add('on'); root.dataset.film = 'live'; setTimeout(() => { if (live === me) tape.rest?.(); }, 1000); } else drop(data); };
}
async function boot() {
  const want = q.get('film'), able = 'transferControlToOffscreen' in HTMLCanvasElement.prototype; root.dataset.film = 'tape'; size(); await roll(); if (want === 'tape' || !able || ((!fine || small) && want !== 'live')) return;
  for (let i = 0; i < 40 && !root.dataset.tape; i++) await new Promise(r => setTimeout(r, 100)); const g = gpu() || (want === 'live' && 'forced'); if (g) { root.dataset.film = 'wait'; build(g); }
}
function size() {
  W = innerWidth; H = innerHeight; SH = stage.clientHeight; FH = film.offsetHeight - SH; unit = word.clientWidth / 1445; const s = box(), set = s[0] < s[1] * .95 ? 'p' : 'l'; zoom = [1.093 * Math.max(1, s[0] / (set === 'p' ? 760 / 1440 : 1600 / 900) / Math.max(s[1], s[0] * 9 / 16)), Math.max(1, 1.093 - .19 * Math.max(0, s[0] / s[1] - 16 / 9))]; live?.size(s); if (tape && set !== tape.set) roll(); else tape?.size?.(s);
}
let zoom = [1, 1], sent = ''; // the closing photo at the size it has in the last moments of the packed film, and of the live one
// phones resize the window every time the address bar slides: only a real change of shape counts
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (!fine && innerWidth === W && Math.abs(innerHeight - H) < 180) return; size(); layRail(); }, 140); });
layRail(); document.fonts?.ready.then(() => { layRail(); size(); }); addEventListener('load', layRail);

let before = 0, prevY = 0, exK = 0, domT = -1, domY = -1, capV = 0, veilV = -1; const railIm = cards.map(c => [c, c.querySelector('img'), c.querySelector('b')]), marq = $('#marq'), inside = $('#inside img'), insideF = $('#inside figure');
function tick(now) {
  requestAnimationFrame(tick); lenis?.raf(now); const dt = Math.min(.1, (now - before) / 1000); before = now; const y = Math.max(0, scrollY), vh = SH || innerHeight, fh = FH || 1, p = clamp(y / fh); tgt = clamp(p / .965); const jump = calm || !touched || q.has('nolenis'); T += (tgt - T) * (jump ? 1 : 1 - Math.exp(-dt * (fine ? 10 : 14))); if (Math.abs(tgt - T) < 1e-5) T = tgt;
  const seen = y < fh + vh; on = seen; tape?.tick?.(now, dt);
  const key = tgt.toFixed(5) + on + (live ? (mx | 0) + ',' + (my | 0) : ''); if (key !== sent) { sent = key; tape?.aim?.([tgt, on, jump]); live?.aim([tgt, on, fine && !calm ? mx / innerWidth * 2 - 1 : 0, fine && !calm ? my / innerHeight * 2 - 1 : 0]); }
  if (seen && !(T === domT && y === domY && now - start > 3200)) { domT = T; domY = y;
    // the logo: its parts rise into place, then drift apart as the camera moves off
    const left = T > .06; if (!left || !gone) { halo.style.opacity = 1 - ss(.02, .06, T); const rise = calm ? 1 : clamp((now - start - 120) / 1500), w = ss(0, .052, T), o = 1 - ss(.022, .054, T); parts.forEach((g, i) => { const [, , , dx, dy, wait] = pieces[i], e = out(rise * 1.6 - wait); g.style.transform = `translate3d(${(dx * w * unit).toFixed(2)}px,${(((1 - e) * 58 + dy * w) * unit).toFixed(2)}px,0)`; g.style.opacity = e * o; }); word.style.visibility = left ? 'hidden' : ''; gone = left; }
    capV = 0; for (const c of caps) { const d = c.b - c.a, k = (T - c.a) / (c.b > 1 ? .020 : Math.min(.05, d * .32)), x = c.b > 1 ? 0 : ss(c.b - .024, c.b, T), on = T > c.a - .002 && T < c.b; if (on !== c.on) { c.on = on; c.el.style.visibility = on ? 'visible' : 'hidden'; } if (!on) continue; const n = c.w.length; c.w.forEach((s, i) => { s.style.transform = `translateY(${(1 - out(k * 1.5 - i / n * .6)) * 112}%)`; }); c.rest.forEach(r => { r.style.opacity = out(k * 1.3 - .4); }); c.el.style.opacity = 1 - x; c.el.style.transform = `translateY(${-x * 34}px)`; capV = Math.max(capV, Math.min(clamp(k), 1 - x)); } if (capV !== veilV) { veilV = capV; veil.style.opacity = capV * .95; }
    const ro = ss(.960, .982, T); room.style.opacity = ro; room.style.transform = `scale(${zoom[live ? 1 : 0] * (1 + .05 * ss(.982, 1, T))})`;
    const ex = ss(fh - vh * .12, fh + vh * .62, y); if (ex !== exK) { exK = ex; frame.style.transform = ex > 0 ? `scale(${1 - ex * .13})` : ''; if (fine) frame.style.borderRadius = ex > 0 ? Math.round(ex * 16) * 2.4 + 'px' : ''; }
  }
  // nav
  const dy = y - prevY; if (Math.abs(dy) > 1.5) { nav.classList.toggle('up', dy > 0 && y > vh * .4); prevY = y; } nav.classList.toggle('bg', y > fh + vh * .9);
  // paragraph fills with scroll
  if (near.has(say)) { const r = say.getBoundingClientRect(); const k = clamp((vh * .82 - r.top) / (r.height + vh * .28)) * sayW.length; sayW.forEach((s, i) => s.style.setProperty('--o', calm ? 1 : .24 + .76 * clamp(k - i))); }
  if (!calm) { if (near.has(marq.parentElement)) marq.style.transform = `translate3d(${-((y * .32 + now * .028) % marqW)}px,0,0)`; if (near.has(land) && pinned) { const m = land.getBoundingClientRect(); rail.scrollLeft = clamp(-m.top / (m.height - innerHeight)) * travel; } if (near.has(land)) railIm.forEach(([c, im, b]) => { const x = c.getBoundingClientRect(), k = clamp((x.left + x.width / 2) / innerWidth - .5, -1.2, 1.2); im.style.transform = `translate3d(${-5.3 - k * 4.4}%,0,0)`; b.style.transform = `translate3d(${k * 60}px,0,0)`; }); if (near.has(insideF)) { const u = insideF.getBoundingClientRect(); inside.style.transform = `translate3d(0,${-clamp((vh - u.top) / (vh + u.height)) * 15}%,0)`; } }
  if (fine) { cx += (mx - cx) * .22; cy += (my - cy) * .22; cur.style.transform = `translate3d(${cx}px,${cy}px,0)`; px += (mx - px) * .11; py += (my - py) * .11; peek.style.transform = `translate3d(${clamp(px + 30, 0, innerWidth - peek.offsetWidth - 20)}px,${clamp(py - peek.offsetHeight / 2, 10, innerHeight - peek.offsetHeight - 10)}px,0)`; }
}
const near = new Set(), eye = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? near.add(e.target) : near.delete(e.target)), { rootMargin: '12% 0px' }); [say, marq.parentElement, land, insideF].forEach(e => eye.observe(e));
requestAnimationFrame(tick); boot(); addEventListener('load', () => room.decode?.().catch(() => {}));
