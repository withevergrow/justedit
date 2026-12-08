# Mockup generator

Built 27 November 2026. A photo scene, with a design placed on its screen, poster or card so it looks photographed.
Everything is drawn on the device.

Three places:

- **Landing** `/mockup-generator/` (listed through `TOOLS` in `scripts/build.js`). Written by `python scripts/gen-media/mockup-landing.py` from `assets/data/mockups.json`; change it there, never in the page. It follows `docs/UI-CRAFT.md`.
- **Studio** `/mockup-generator/studio/`: the shared studio-dialog layout (`docs/STUDIO-LAB.md`, it loads `studio-lab.css` and `le-studio-lab.js`) with its own top bar and footer. Scenes on the left (search, device chips, collections as picture tiles), the picture in the middle with a floating stage bar, settings on the right. On phones the picture comes first and the panes sit under two tabs, Library and Settings. Deep link: `?scene=<id>`.
- **Inside the Design Studio**: Apps › Mockup studio, or `studio/?tool=mockup`, opens the same studio inside `LE.lab.open` (`le-studio-mockuplab.js`, modules `mockuplib`, `mockupstudio`, `mockuplab` and `studiolab` in `le-studio-lazy.js`). It opens with the selection (or, with nothing selected, the whole page) already on every surface of a scene that suits its shape. **Add to design** (head and footer) brings the finished mockup back as a photo layer (one undo step), or starts a design from it when none is open. The hosting headers forbid frames, so the studio is mounted into the dialog (`LEMockupStudio.mount(null, { lab, getPage, getSelection, start, onAdd })`), not loaded in an iframe.

| File | Role |
|---|---|
| `assets/js/le-mockup.js` | `LE.mockup`: manifest, scene loading, the warp, shading, reflection, frames. No studio dependency. |
| `assets/js/le-mockup-studio.js`, `assets/css/mockup-studio.css` | The studio, built on `LE.lab` (its panes, sections, fields, tiles). `window.LEMockupLab` on the standalone page, for tests. |
| `assets/js/le-studio-mockuplab.js`, `assets/css/studio-mockuplab.css` | The dialog in the Design Studio. `LEStudioPanels._mockuplab`. |
| `assets/js/le-mockup-landing.js`, `assets/css/mockup-landing.css` | The landing page. |
| `assets/data/mockups.json` | The scenes: collections, and per scene its size and surfaces. Written by the pipeline. |
| `assets/photos/mockups/` | `<id>.webp` (the photo), `<id>-m<n>.webp` (one mask per surface), `<id>-t.webp` (thumbnail), `samples/` (four sample designs), `landing/` (hero pictures), `credits.json`. On demand, never precached. |
| `scripts/gen-media/mockup-scenes.json` | The plan: collections and every scene's prompt, size and surfaces. |
| `scripts/gen-media/mockup-process.py` | Jobs for the image model, then photo to scene files (needs Pillow and numpy). |
| `scripts/gen-media/mockup-art.js`, `scenes/mockup-samples.html` | The sample designs, the thumbnails and the landing pictures, drawn with the real engine. |
| `tests/mockup.test.js` | Engine, scene files, studio, dialog, landing. |

## A scene

```json
{ "id": "ember-duet", "name": "Ember duet", "collection": "ember", "device": "laptop", "w": 2304, "h": 1536,
  "surfaces": [{ "id": "s1", "kind": "screen", "aspect": 1.61, "quad": [[x, y], [x, y], [x, y], [x, y]] }],
  "tags": ["dark", "concrete"], "glow": 22 }
```

- `glow` (only on scenes lit by coloured light of their own): the hue, in degrees, of that light. Scene lighting turns this hue to the colour a person picks. A scene without it is washed in the colour instead. See "Light and look".
- `quad`: the surface's corners in photo pixels: top-left, top-right, bottom-right, bottom-left, as the design should read. For a rounded screen these are where the straight edges would meet.
- `aspect`: width over height of the real surface, so Fill and Fit inside know the design's shape.
- `device`: `laptop`, `smartphone`, `tablet`, `monitor` (also televisions), `poster` (also billboards and signs), `business card` or `paper` (book and magazine covers, flyers, letter paper). The studio's chips filter on it.
- `kind`: `screen` (makes its own light: a little of the scene's light, a reflection and a glow by default) or `print` (paper: more of the scene's light, no reflection, no glow).
- The mask `<id>-m<n>.webp` is the size of the photo. Alpha is how much of each pixel belongs to the surface (rounded corners, a thumb over the glass, soft edges). Colour is the light on the surface relative to its own white. In the 70 scenes that colour is flat white (the surfaces were generated evenly white), so it carries no light; the light on a design is read from the photo around the surface instead.
- In the photo file the surface is painted out with the colours around it, so a placed design blends with the bezel or the wall at its edge and no white shows. An empty surface is drawn white by the engine.

## The engine

```
LE.mockup.manifest()                    -> Promise<{ collections, scenes }>   (read defensively: ids become file paths)
LE.mockup.load(scene)                   -> Promise<loaded>                    (the last three scenes stay decoded)
LE.mockup.render(loaded, fills, opts)   -> canvas
LE.mockup.frame(scene, aspectId)        -> the part of the scene a shape shows
LE.mockup.size(scene, frame, scale)     -> { w, h }
LE.mockup.layout(scene, frame)          -> where each surface sits, as fractions (click targets)
LE.mockup.homography(from4, to4), project(h, x, y)
```

`fills[surfaceId] = { image, fit: 'cover' | 'contain' | 'stretch', zoom, x, y, turn, bg }`; `x` and `y` run from -1 to 1 across the spare room. `opts = { scale, frame, gl, into, glare, shade, glow, light, relight, grade, grain, fx }`; without `glare`, `shade`, `glow` or `light` each surface takes its kind's default (`LE.mockup.DEFAULTS`).

How a picture is drawn:

1. The photo, relit when `relight` asks for it (see below).
2. Each design is drawn flat at the surface's true proportions, on a power-of-two canvas about 1.5 times the surface's size on screen. Its brightness (`light`) and the scene's light (`shade`) are applied here, flat.
3. It is bent into the four corners with WebGL (one projective lookup per pixel, mip-mapped and anisotropic, so text stays clean at steep angles). Without WebGL, or past its size limit, the surface is cut into small triangles on a plain canvas. `opts.gl: false` forces that path (tests use it).
4. A reflection is screened over it (`glare`) and the mask's alpha cuts it out.
5. The screen's glow (`glow`) is screened onto the photo around it, then the design is laid over the photo.
6. The finished picture is graded (`grade`) and given effects (`fx`, `grain`).

A larger export is drawn again from the design at that size, so the design stays sharp at 2x while the photo is enlarged. Effect sizes (pixel blocks, dots, grain) follow the picture's size, so a large export looks like the preview.

## Light and look

Everything here is plain canvas work (pixel loops and blend modes), so it is the same with and without WebGL.

**The scene's light** (`relight: { color, amount }`). Framos-style "lighting colour", done two ways because the scenes are of two kinds:

- A scene with `glow` (the ember, neon and pastel scenes, and one clean one: 19 of 70) is lit by coloured light, and nearly all the colour in the photo comes from it. Every pixel's hue is turned by the same angle, the one that takes `glow` to the picked colour's hue, keeping its lightness (HSL); a paler pick makes paler light, grey makes it white. Grey pixels are untouched. A two-colour scene (pink and blue neon) keeps its two colours, turned together.
- Any other scene (a desk, a hand, a street) would look wrong with its wood or skin turned blue, so it is washed: every pixel is multiplied towards the colour, as a gel over the lamps would do, and lifted a little so it does not go dark.

Which scenes have `glow` is set in the plan (`"relight": "hue"` on a collection, or `"hue"` / `"wash"` on one scene to overrule it); the hue itself is measured from the photo when the manifest is written (`glow_hue` in `mockup-process.py`). The relit photo is kept on the loaded scene until the colour, amount or drawn width changes.

**Light on the design.**

- `shade` (Scene light): the photo is read just outside each of the surface's four corners (after relighting, so it follows the new light), each against the brightest of the four. The design is multiplied by that four-corner gradient: darker and tinted on the side where the scene is. It is relative, so a poster on an evenly dark wall is not dimmed.
- `glow` (Screen glow): the surface's shape, blurred wide, in the design's average colour, screened onto the photo under the design. Drawn as a canvas shadow, the one blur every browser has.
- `glare` (Reflection) and `light` (Brightness) as before; the reflection is stronger than it was.

**Grade** (`LE.mockup.GRADE`, each -1 to 1): exposure, warmth (`temperature`), tint, contrast, highlights and shadows are folded into one 256-step curve per colour channel; saturation mixes each pixel with its own grey. **Effects** (`LE.mockup.FX` and `grain`, each 0 to 1): vignette, colour fringe (the three channels drawn at slightly different sizes), pixelate, halftone dots (a 45 degree dot screen whose dots grow with the light), dither (a 4 x 4 ordered pattern down to two levels a channel) and glitch (bands knocked sideways with red split from the rest; a fixed seed, so the same picture every time).

Cost, measured in headless Chromium at a 752 x 501 preview: about 25 ms a draw plain, 55 to 70 ms with relighting, a mood and a vignette. A 4608 x 3072 export with every effect on takes about 5 seconds; with none, under one.

Shapes (`frame`): a shape the scene can hold with its surfaces inside is a crop centred on them. One it cannot (a 9:16 story from a wide laptop photo) keeps the whole scene and pads it with a blurred copy, so the device is never cut.

## The studio

Layout (both places): Library (search, chips Laptops, Phones, Tablets, Monitors, Posters, Cards, Paper; collections as picture tiles, `aria-pressed`), Stage (the picture; stage bar: Shuffle scene, Undo, Redo, Zoom in or Zoom to fit), Settings, footer (Copy picture and Download on the left with the status line; Add to design in the dialog, Download on the page, on the right).

Settings, in order:

1. **Your design** (the key section): Put it on (All, or one surface, when a scene has several); where the design comes from: This page, Selection (dialog only), A picture (choose or paste), Sample; the current design with its size; Choose a picture and Paste. Reset goes back to what it opened with.
2. **Placement**: Fill, Fit inside or Stretch; Zoom; Left and right; Up and down; Turn a quarter; Colour behind (Fit inside). Applies to every surface Put it on names.
3. **Scene lighting**: Original, Match design (the strongest colour of the selected design, `LE.mockup.dominant`) or Colour (eight named swatches or any colour), with Strength. The line under it says what this scene will do (glow in the colour, or be washed in it).
4. **Mood**: Natural, Bright, Moody, Warm, Cool, Film, Black and white (chips), then **Light and colour**: Exposure, Contrast, Saturation, Warmth, Tint, Highlights, Shadows. A mood sets the seven grade sliders, the grain and the vignette; moving one of those by hand unchecks the mood.
5. **Light on your design**: Reflection, Screen glow, Scene light, Brightness. These four start from the surface kind's default and are only saved once moved.
6. **Effects** (closed at first): Film grain, Vignette, Colour fringe, Pixelate, Halftone dots, Dither, Glitch.
7. "Reset the whole look" (between Effects and Shape) puts sections 3 to 6 back at once.
8. **Shape**: Original, Square, 4:5, 4:3, 3:4, 16:9, 9:16 (a segmented control in two rows), with the pixel size.
9. **More settings** (closed): file type and size for the download, the privacy line.

Every section has a Reset. Every slider shows its value; two-way sliders fill from the middle. The look is one flat record (`st.look`; `setLook({...})` changes parts of it by name).

- Something good on open: the dialog places the selection or the page; with nothing to take (the page, or the dialog without a design) the samples fill every surface. A surface is never left white: a new scene's extra surfaces get your design, or the sample that suits them.
- A click on an empty surface opens the file picker for it. Drop a picture anywhere, or paste one (in the dialog the paste is caught before the Design Studio, so it goes on the mockup). Several files fill the surfaces in order.
- A placed design is dragged on the picture to move it and zoomed with the wheel. Enter on a focused surface chooses a picture for it.
- Undo and Redo: every change is one step (a slider drag or a picture drag is one step; scene changes too). Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z or Ctrl+Y inside the studio; a search box keeps its own text undo. Escape closes the dialog (and first clears a search with text in it).
- Shuffle scene picks another scene whose main surface has about the design's proportions, from the device chip chosen, not one of the last ten, and from another collection when there are enough.
- Live: a redraw per frame; while a slider or the picture is dragged it redraws at a lighter size, then once sharp 160 ms after it rests; a device whose redraw takes over 45 ms redraws at most every 120 ms.
- "Sample" places `samples/wide|tall|poster|card.webp` by surface kind and shape (`LE.mockup.sampleFor`). Samples follow the scene; a person's own picture is never swapped.
- Download the whole collection (More settings; `collection()` on the handle): the same design and look on every scene of the current scene's collection, made one scene at a time and saved as one ZIP, `mockups-<collection>.zip` holding `mockup-<scene>.<type>`. Designs are placed as the studio would place them on each scene (a surface keeps its design, an empty one takes your first picture, a sample follows the surface's shape). The file type and size are the ones chosen, except that PNG is always Standard size (a Large PNG is 15 to 25 MB, too much to hold ten of in memory); the line under the button says so. A second press stops it and saves nothing. The ZIP is written by the studio itself (files stored, not compressed again); a scene that cannot be loaded is left out and counted in the message. It adds no undo step.
- Download: PNG, JPG or WebP at Standard (the frame at the photo's size) or Large (twice that). Copy puts a PNG on the clipboard. On the standalone page "Open in the Design Studio" (footer; on phones in More settings) hands the PNG over through the hand-off store (`justedit` › `kv` › `handoff`), as the Shape studio does.
- Pictures over 4096 px on the long edge are drawn smaller once when placed.
- Tests and tools: `window.LEMockupLab` (the page) or `LEStudioPanels._mockuplab.live()` (the dialog) give `state()` (with `light`, the scene light's colour now), `setScene`, `setLook`, `useSource`, `shuffle`, `undo`, `redo`, `render`, `blob`.

Storage: localStorage `le-mockup-studio` (the last scene, shape, file type, size and look; never a picture). The look carries `v: 2`; a look saved before 28 November 2026 is dropped, because its "scene light" meant something else. Network: the scene files only, same origin.

## Making scenes

The scenes are 70 generated photos in ten collections, up to three surfaces each (OpenAI `gpt-image-2`, 27 and 28 November 2026; prompts in `mockup-scenes.json`, credit in `assets/photos/mockups/credits.json`). Each prompt asks for a generic device with no logos and for the surface to be flat white. White gives neutral light on the surroundings and is easy to find.

```bash
py -3 scripts/gen-media/mockup-process.py jobs [id ...]        # .benchtmp/mockups/jobs.json (the white-surface clause is added)
OA_MODEL=gpt-image-2 OA_OUT=.benchtmp/mockups OA_CAP=<dollars> OA_PRICE_IN=8 OA_PRICE_OUT=30 node scripts/gen-media/oa-gen.mjs .benchtmp/mockups/jobs.json
py -3 scripts/gen-media/mockup-process.py sheet [id ...]       # check pictures only, in .benchtmp/mockups/check/
py -3 scripts/gen-media/mockup-process.py process [id ...]     # scene, masks, thumbnail, then the manifest
node scripts/gen-media/mockup-art.js thumbs                    # thumbnails with the sample designs, by the real engine
python scripts/gen-media/mockup-landing.py                     # the landing page
node scripts/build.js
```

A wide scene (2304 x 1536) cost about $0.065 at medium quality. `oa-gen.mjs` keeps a ledger and stops at `OA_CAP`; a picture that already exists is skipped (set `"force": true` on a scene, or delete its PNG, to make it again).

What `process` does per surface:

1. Finds the white region: the largest near-white, low-colour area that is nearly a four-sided shape, does not touch the photo's edge and matches the plan's proportions. `"seed": [fx, fy]` in the plan names a point inside it when the guess is wrong; `"t"` and `"chroma"` change the thresholds.
   A scene with `"order": "x"` numbers its look-alike surfaces (three frames, two cards) left to right.
2. Corners: the region's outline is reduced to the four-sided shape that encloses it with the least extra area (rounded corners drop out first), then each side is refitted to the outline points along it. `"rot": 90` turns which corner counts as top-left.
3. Mask alpha from how white each edge pixel is, so the photo's own soft edge is kept. `"mask": "quad"` uses the four-sided shape itself (framed posters).
4. Light: the region's colour over its own white, blurred widely for screens and barely for paper. (Flat white in practice, since the prompt asks for an evenly white surface. A hand-shot scene with real shadow across the paper would carry it here.)
5. Paints the region out of the photo with the colours around it.
6. Proportions from the corners (the rectangle behind a perspective view), kept only when within a quarter of the plan's.

Always look at the check pictures: `<id>.jpg` has a test card in the surface (green corner top-left, arrow up) with the fitted corners drawn; `<id>-corners.png` shows the four corners close up.

Rules: generic devices only (no logos, no recognisable trade dress); invented names in the sample designs; nothing in `assets/photos/mockups/` is precached (the small `assets/data/mockups.json` is, so the library lists offline).

## Not built

Text and sticker layers in the mockup studio (hand the mockup to the Design Studio instead), a person's own scene photo with corners pinned by hand, video, 3D devices.
