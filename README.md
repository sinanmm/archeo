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
| Film playback on phones | `src/film.js` |

## The film

Computers with a graphics card draw the film live with WebGL. Phones, tablets and computers without one play
the same film from frames in `public/film` (`p` portrait, `l` landscape). After changing anything in `src/gl` or
`src/data/film.js`, render those frames again with `tools/frames.cjs`, then convert them with `tools/webp.py`.

Add `?film=live` or `?film=frames` to the address to force either one.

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
