import Lenis from 'lenis';
import logo from './data/logo.json';
import { Reel } from './film.js';
import { LANDMARKS, HOMES, PLACES } from './data/content.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, out = x => 1 - (1 - clamp(x)) ** 4;
const q = new URLSearchParams(location.search), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, fine = matchMedia('(hover:hover) and (pointer:fine)').matches, small = Math.min(innerWidth, innerHeight) < 620;

/* ---------- brand marks, all from the studio's own logo */
const evenodd = d => `<path fill-rule="evenodd" d="${d}"/>`;
$('#load-mark').innerHTML = evenodd(logo.mark.d);
$('.brand').innerHTML = `<svg viewBox="0 0 1440 412" aria-hidden="true">${evenodd(logo.mark.d)}<g transform="translate(455 8)">${logo.letters.map(l => `<g transform="translate(${l.x} 0)">${evenodd(l.d)}</g>`).join('')}<g transform="translate(0 203)">${evenodd(logo.arch.d)}</g></g></svg>`;
const wordSVG = () => { const x0 = logo.letters[0].x, x1 = logo.letters.at(-1).x + logo.letters.at(-1).w; return `<svg viewBox="${x0} 0 ${x1 - x0} 203" aria-hidden="true">${logo.letters.map(l => `<g class="l" data-x="${l.x}" transform="translate(${l.x} 0)">${evenodd(l.d)}</g>`).join('')}</svg>`; };
$('#foot').innerHTML = wordSVG();
// the opening shows the complete logo. Its mark is cut into three solid pieces and its two words into letters, so each part can move by itself
const cut = d => d.match(/M[^M]*/g), apart = d => { const g = []; for (const p of cut(d)) { const x = p.match(/-?[\d.]+/g).filter((_, i) => i % 2 === 0).map(Number), a = Math.min(...x), b = Math.max(...x), o = g.find(q => a < q.b && b > q.a); if (o) { o.d += p; o.a = Math.min(o.a, a); o.b = Math.max(o.b, b); } else g.push({ d: p, a, b }); } return g.sort((m, n) => m.a - n.a).map(q => q.d); };
const mk = cut(logo.mark.d), pieces = [ // path, place, drift while scrolling away, delay on the way in
  [mk.filter((_, i) => i !== 1 && i !== 5).join(''), 0, 0, -44, -34, 0], [mk[1], 0, 0, -166, 2, .26], [mk[5], 0, 0, -188, 46, .14],
  ...logo.letters.map((l, i) => [l.d, 455 + l.x, 8, 26 + i * 27, -30, .16 + i * .05]), ...apart(logo.arch.d).map((d, i) => [d, 455, 211, 26 + i * 15, 34, .30 + i * .03])];
$('#word').innerHTML = `<svg viewBox="0 0 1445 412" aria-hidden="true">${pieces.map(p => `<g>${evenodd(p[0])}</g>`).join('')}</svg>`;
const parts = $$('#word g'), word = $('#word'); let gone = false;

/* ---------- captions: words behind masks */
const caps = $$('.cap').map(el => { const h = el.querySelector('h2'), wrap = n => [...n.childNodes].forEach(c => { if (c.nodeType === 3) { const f = document.createDocumentFragment(); c.textContent.split(/(\s+)/).forEach(w => { if (!w.trim()) return f.append(w); const o = document.createElement('span'), i = document.createElement('span'); o.className = 'w'; i.textContent = w; o.append(i); f.append(o); }); c.replaceWith(f); } else wrap(c); }); wrap(h); return { el, a: +el.dataset.a, b: +el.dataset.b, w: [...h.querySelectorAll('.w>span')], rest: [...el.children].filter(c => c !== h), on: null }; });
const frame = $('.frame'), veil = $('.veil'), scrim = $('.scrim'), room = $('#room'), film = $('#film'), nav = $('#nav');

/* ---------- sections */
$('#marq').innerHTML = Array(2).fill(['Resorts', 'Residences', 'Interiors', 'Townships', 'Landscape', 'Commerce'].map(w => `<span>${w}</span><i>✦</i>`).join('')).join('');
const say = $('#say'); say.innerHTML = say.textContent.trim().split(' ').map(w => `<span>${w}</span>`).join(' '); const sayW = [...say.children];
$('#rail').innerHTML = LANDMARKS.map((p, i) => `<button class="lm" data-img="${p.img}"><span class="im"><img src="./work/${p.img}.webp" srcset="./work/${p.img}-s.webp 900w, ./work/${p.img}.webp 2000w" sizes="(max-width:820px) 90vw, 76vw" alt="${p.name}, ${p.place}" loading="lazy"></span><b aria-hidden="true">${i + 1}</b><span class="t"><span><strong>${p.name}</strong><small>${p.place}</small></span><span>${p.text}</span></span></button>`).join('');
$('#list').innerHTML = HOMES.map(p => `<li><button data-img="${p.img}"><img src="./work/${p.img}-s.webp" alt="" loading="lazy"><strong>${p.name}</strong><span>${p.place}</span><i aria-hidden="true">↗</i></button></li>`).join('');
$('#peek').innerHTML = HOMES.map(p => `<img src="./work/${p.img}-s.webp" alt="" loading="lazy" data-k="${p.img}">`).join('');
$('#places tbody').innerHTML = PLACES.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');

/* project viewer */
const view = $('#view'), all = [...LANDMARKS, ...HOMES]; const open = k => { const p = all.find(x => x.img === k); const im = view.querySelector('img'); im.src = `./work/${k}.webp`; im.alt = `${p.name}, ${p.place}`; view.querySelector('h3').textContent = p.name; view.querySelector('.where').textContent = p.place; view.querySelector('.what').textContent = p.text; view.showModal(); };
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
addEventListener('pointermove', e => { if (!cur.dataset.on) { cur.dataset.on = 1; cx = px = e.clientX; cy = py = e.clientY; } mx = e.clientX; my = e.clientY; const t = e.target; const im = t.closest?.('.lm'), inter = t.closest?.('a,button,input,select,textarea,dialog'); const st = im ? 'v' : inter ? 'h' : t.closest?.('#film') ? '' : 's'; if (cur.className !== st) { cur.className = st; curS.textContent = st === 'v' ? 'View' : ''; } }, { passive: true });
$$('#list button').forEach(b => { b.addEventListener('pointerenter', () => { if (!fine) return; peek.classList.add('on'); [...peek.children].forEach(i => i.classList.toggle('on', i.dataset.k === b.dataset.img)); }); }); $('#list').addEventListener('pointerleave', () => peek.classList.remove('on'));

/* ---------- the film
   Computers with a graphics card run it live. Phones, tablets and everything else play the same film from
   frames rendered with the same code (see film.js), so it is smooth and quick to open wherever it is seen. */
let world = null, reel = null, T = 0, intro = 0, ready = false, t0 = 0, W = 0, H = 0, SH = 0, FH = 0; const root = document.documentElement;
let shown = 0; const prog = p => { shown = Math.max(shown, Math.min(100, Math.round(p * 100))); $('#load-n').textContent = shown; };
function gpu() { try { const c = document.createElement('canvas').getContext('webgl2'); if (!c) return ''; const x = c.getExtension('WEBGL_debug_renderer_info'), n = String(c.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : c.RENDERER)); c.getExtension('WEBGL_lose_context')?.loseContext(); return /swiftshader|llvmpipe|software|basic render/i.test(n) ? '' : n || 'gpu'; } catch { return ''; } }
const portrait = () => $('.stage').clientWidth < $('.stage').clientHeight * .95;
async function play(first) { // switch to frames; a canvas keeps its first context for life, so it gets a fresh one
  const old = world; world = null; root.dataset.film = 'frames'; const c = $('#gl'), n = c.cloneNode(); c.replaceWith(n); try { old?.r.dispose(); } catch {}
  reel?.stop(); reel = new Reel(n, portrait() ? 'p' : 'l'); size(); await reel.open(T, first ? prog : () => {});
}
async function live(g) {
  const { World } = await import('./gl/world.js'); const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4; const cv = $('#gl');
  world = new World(cv, q.get('q') || (weak ? 'low' : /nvidia|radeon (rx|pro)|apple m/i.test(g) ? 'high' : 'mid')); root.dataset.film = 'live';
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (world) play(); }); await world.load('./', p => prog(p * .7)); size(); await world.warm(p => prog(.7 + p * .3));
}
async function boot() {
  const want = q.get('film'), g = want === 'live' ? 'forced' : gpu(), touch = !fine || small; let late;
  try { if (want === 'frames' || !g || (touch && want !== 'live')) throw 0; await Promise.race([live(g), new Promise((_, no) => { late = setTimeout(() => no(new Error('The live film took too long to start')), want ? 120000 : 22000); })]); }
  catch (e) { if (e) console.warn('Playing the rendered film instead.', e); await play(true); }
  clearTimeout(late); size(); prog(1); ready = true; t0 = performance.now(); root.classList.add('ready');
}
function size() {
  const s = $('.stage'); W = innerWidth; H = innerHeight; SH = s.clientHeight; FH = film.offsetHeight - SH;
  if (world?.post) world.resize(s.clientWidth, SH); else if (reel) { const o = portrait() ? 'p' : 'l'; if (o !== reel.set) return void play(); reel.fit(s.clientWidth, SH); }
}
// phones resize the window every time the address bar slides: only a real change of shape counts
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (!fine && innerWidth === W && Math.abs(innerHeight - H) < 180) return; size(); layRail(); }, 140); });
layRail(); document.fonts?.ready.then(() => { layRail(); FH = film.offsetHeight - SH; }); addEventListener('load', layRail);

/* adaptive resolution: hold the frame rate, give up pixels first, then lens blur, then bounced light, then play the frames */
let acc = 0, cnt = 0, last = 0; function pace(now) { const d = now - last; last = now; if (d > 250 || !world || now - t0 < 3500) return; acc += d; if (++cnt < 45) return; const m = acc / cnt; acc = cnt = 0; const less = lo => { world.scale = Math.max(lo, world.scale * .86); size(); }; if (m <= 23) return; if (world.scale > .7) less(.7); else if (world.q.lens) world.q.lens = 0; else if (world.scale > .5) less(.5); else if (m > 30 && world.q.ao) world.q.ao = false; else if (m > 45) play(); }

let before = 0, prevY = 0, exK = 0, domT = -1, domY = -1, capV = 0; const railIm = cards.map(c => [c, c.querySelector('img'), c.querySelector('b')]), marq = $('#marq'), inside = $('#inside img'), insideF = $('#inside figure');
function tick(now) {
  requestAnimationFrame(tick); lenis?.raf(now); const dt = Math.min(.1, (now - before) / 1000); before = now; const y = Math.max(0, scrollY), vh = SH || innerHeight, fh = FH || 1, p = clamp(y / fh); const tgt = clamp(p / .965); T += (tgt - T) * (calm || q.has('nolenis') ? 1 : 1 - Math.exp(-dt * 10)); if (Math.abs(tgt - T) < 1e-5) T = tgt;
  const seen = y < fh + vh; intro = ready ? calm ? 1 : clamp((now - t0) / 3000) : 0;
  if (seen) {
    if (ready) { if (world?.post) { pace(now); if (T < .985) { world.mouse.x += ((fine && !calm ? mx / innerWidth * 2 - 1 : 0) - world.mouse.x) * .05; world.mouse.y += ((fine && !calm ? my / innerHeight * 2 - 1 : 0) - world.mouse.y) * .05; world.render(T, calm ? 12 : 8 + (now - t0) / 1000, ss(0, 1, intro)); } } else if (reel) reel.draw(T, dt, ss(0, 1, intro), Math.abs(tgt - T) > .0006); }
  }
  if (seen && !(T === domT && y === domY && ready && now - t0 > 3200)) { domT = ready ? T : -1; domY = y;
    // the logo: its parts rise into place, then drift apart as the camera moves off
    scrim.style.setProperty('--h', 1 - ss(.02, .06, T)); const left = T > .06; if (!left || !gone) { const rise = calm ? 1 : clamp((now - t0 - 380) / 1500), w = ready ? ss(0, .052, T) : 0, o = 1 - ss(.022, .054, T); parts.forEach((g, i) => { const [, x, y, dx, dy, wait] = pieces[i], e = ready ? out(rise * 1.6 - wait) : 0; g.setAttribute('transform', `translate(${x + dx * w} ${y + (1 - e) * 58 + dy * w})`); g.style.opacity = e * o; }); word.style.visibility = left ? 'hidden' : ''; gone = left; }
    capV = 0; for (const c of caps) { const d = c.b - c.a, k = (T - c.a) / (c.b > 1 ? .020 : Math.min(.05, d * .32)), x = c.b > 1 ? 0 : ss(c.b - .024, c.b, T), on = T > c.a - .002 && T < c.b; if (on !== c.on) { c.on = on; c.el.style.visibility = on ? 'visible' : 'hidden'; } if (!on) continue; const n = c.w.length; c.w.forEach((s, i) => { s.style.transform = `translateY(${(1 - out(k * 1.5 - i / n * .6)) * 112}%)`; }); c.rest.forEach(r => { r.style.opacity = out(k * 1.3 - .4); }); c.el.style.opacity = 1 - x; c.el.style.transform = `translateY(${-x * 34}px)`; capV = Math.max(capV, Math.min(clamp(k), 1 - x)); } veil.style.setProperty('--v', capV * .95);
    const ro = ss(.960, .982, T); room.style.opacity = ro; room.style.transform = `scale(${(reel?.zoom || 1) * (1 + .05 * ss(.982, 1, T))})`;
    const ex = ss(fh - vh * .12, fh + vh * .62, y); if (ex !== exK) { exK = ex; frame.style.transform = ex > 0 ? `scale(${1 - ex * .13})` : ''; frame.style.borderRadius = ex > 0 ? Math.round(ex * 16) * 2.4 + 'px' : ''; }
  }
  // nav
  const dy = y - prevY; if (Math.abs(dy) > 1.5) { nav.classList.toggle('up', dy > 0 && y > vh * .4); prevY = y; } nav.classList.toggle('bg', y > fh + vh * .9);
  // paragraph fills with scroll
  if (near.has(say)) { const r = say.getBoundingClientRect(); const k = clamp((vh * .82 - r.top) / (r.height + vh * .28)) * sayW.length; sayW.forEach((s, i) => s.style.setProperty('--o', calm ? 1 : .24 + .76 * clamp(k - i))); }
  if (!calm) { if (near.has(marq.parentElement)) marq.style.transform = `translate3d(${-((y * .32 + now * .028) % marqW)}px,0,0)`; if (near.has(land) && pinned) { const m = land.getBoundingClientRect(); rail.scrollLeft = clamp(-m.top / (m.height - innerHeight)) * travel; } if (near.has(land)) railIm.forEach(([c, im, b]) => { const x = c.getBoundingClientRect(), k = clamp((x.left + x.width / 2) / innerWidth - .5, -1.2, 1.2); im.style.transform = `translate3d(${-5.3 - k * 4.4}%,0,0)`; b.style.transform = `translate3d(${k * 60}px,0,0)`; }); if (near.has(insideF)) { const u = insideF.getBoundingClientRect(); inside.style.transform = `translate3d(0,${-clamp((vh - u.top) / (vh + u.height)) * 15}%,0)`; } }
  if (fine) { cx += (mx - cx) * .22; cy += (my - cy) * .22; cur.style.transform = `translate3d(${cx}px,${cy}px,0)`; px += (mx - px) * .11; py += (my - py) * .11; peek.style.transform = `translate3d(${clamp(px + 30, 0, innerWidth - peek.offsetWidth - 20)}px,${clamp(py - peek.offsetHeight / 2, 10, innerHeight - peek.offsetHeight - 10)}px,0)`; }
}
const near = new Set(), eye = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? near.add(e.target) : near.delete(e.target)), { rootMargin: '12% 0px' }); [say, marq.parentElement, land, insideF].forEach(e => eye.observe(e));
requestAnimationFrame(tick); boot(); if (import.meta.env.DEV) window.__film = { get T() { return T; }, get world() { return world; }, get reel() { return reel; } };
