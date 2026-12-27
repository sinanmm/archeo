# Arkheo Architects

One-page website with a scroll-driven opening film.

## Run it

```bash
npm install
```

```bash
npm run dev
```

`npm run build` writes the finished site to `dist/`. Any static host can serve that folder.

## Where things are

| Change | File |
| --- | --- |
| Projects, residences, places | `src/data/content.js` |
| Headlines, contact details, section text | `index.html` |
| Colours, type, layout | `src/style.css` |
| Camera path, sun, jet | `src/data/film.js` |
| 3-D film | `src/gl/` |
| Film playback | `src/tape.js`, `src/tape.worker.js`, `src/film.js` |

## The film

The page opens on a still picture of the valley. There is no loading screen, and nothing waits for the film.

1. **Packed film** (`src/tape.js`): one H.264 file per shape of screen, `public/film/p.bin` (portrait) and `l.bin`
   (landscape), listed in `src/data/tape-*.json`. A worker decodes it with the device's video chip and draws it
   with WebGL, so scrolling is never held up. Phones and tablets play this one.
2. **Live film** (`src/gl/`): computers with a graphics card build the real 3D scene in a second worker and change
   over to it once it is ready and fast enough. If it is too slow, the packed film stays.
3. **Plain pictures** (`src/film.js`, `public/film/p`, `public/film/l`): for browsers without WebCodecs or WebGL 2.

Add `?film=tape` or `?film=live` to the address to force either film, and `?tape=worker`, `?tape=page` or
`?tape=pictures` to choose how the packed one is played.

After changing anything in `src/gl` or `src/data/film.js`, serve a build that includes `lab.html` and render again:

| Step | Tool |
| --- | --- |
| Plain pictures and the opening still | `tools/frames.cjs`, then `tools/webp.py` |
| How far the picture moves between moments | `tools/motion.cjs` |
| Where the frames of the packed film go, more of them where it moves fast | `tools/pace.py` |
| Render those frames, and the erosion (`intro:24`) | `tools/film.cjs` |
| Pack them | `tools/pack.py` |

| Technique | File |
| --- | --- |
| Hydraulic erosion | `tools/erode.c`, morph in `terrain.js` |
| Geometry clipmaps, texture splatting | `terrain.js` |
| Rayleigh scattering | `sky.js` |
| Image-based lighting | `world.js`, `glsl.js` |
| Crepuscular rays | `post.js` |
| Vapor cone, wingtip vortices, shock diamonds | `jet.js` |
| Wave function collapse | `wfc.js`, `site.js` |
| Interior mapping | `site.js` |
| Bevelled geometry | `site.js`, chamfered boxes, ring beams and copings |
| PBR materials | `tools/materials.py` bakes the eight surfaces, `site.js` lights them |
| Global illumination | `post.js`, bounced light and contact shade from the picture itself |
| Surface imperfections | `site.js`, rain streaks, algae, worn edges, uneven glass; `jet.js`, worn paint |
| Volumetric light | `post.js`, sun shafts cut by shadows; `site.js`, glow round the lamps |
| Depth of field | `post.js`, focus distances in `src/data/film.js` |

`python3 tools/materials.py public` bakes the surfaces again. `tools/impostors` draws the trees.
