# RAW develop and HDR merge (Expert step X5), as built

Effects: `docs/FX-REFERENCE.md` (pack `develop`).
Tests: `tests/fx-develop.test.js` (plus `tests/raw.test.js`, `tests/hdr.test.js` for the decoders and the merge core).

## Files

| File | Loaded | Holds |
|---|---|---|
| `assets/js/raw/le-raw-studio.js` | with the studio page (about 6 KB, the only RAW code loaded up front) | takes RAW files from the photo chooser and canvas drops, the licence toast, commands `rawOpen`, `hdrMerge`, `rawLicence` |
| `assets/js/raw/le-raw-layer.js` | when a RAW file is opened or a document has a RAW/HDR layer | `LE.raw.open`, working copies, the float-source provider, settings, presets, auto tone, `LE.hdr.mergeFiles`, the HDR container |
| `assets/js/raw/raw-work-worker.js` | by the above | the working copy: orientation, highlight reconstruction, camera matrix, resampling, auto white balance, CA estimate, statistics |
| `assets/js/raw/raw-lens.js` | with `le-raw-layer.js` (about 43 KB unminified, a third of it source notes) | `LERawLens.read(bytes)`: camera, lens, focal length, crop factor, exposure facts and the lens correction the camera embedded, as one radial profile; `profileFromModel`, `evalLensfun`; `lensfun(db, det)` matches the lens in the lensfun database and gives the same profile |
| `assets/js/raw/hdr.js`, `hdr-worker.js` | by the above, for a merge | alignment, deghosting, radiance merge, exposure fusion (promoted from `labs/hdr/`) |
| `assets/js/raw/raw.js`, `raw-core.js`, `raw-worker.js`, `raw-develop.js` | by the above | decoders (S1), unchanged |
| `assets/js/fx/le-fx-develop.js` | with the renderer | the four effects, the CPU references, `LE.fx.sources` and the `LE.fx.layer` seam |

## Document model

```
layer.raw = {
  v: 1, kind: 'raw' | 'hdr',
  source: { asset, format, decoder: 'builtin'|'camera', name, bytes, stored }           // RAW: the original file (PNG-wrapped asset)
        | { asset, encoding: 'le-log16', space: 'camera'|'linear-srgb', stored },        // HDR: the merged radiance (16-bit log PNG asset)
  size: { w, h },                          // full-resolution, upright pixel size (document pixels of the develop stage)
  camera: { make, model, iso, exposureTime, fNumber, focalLength, lens },
  color: { colorMatrix1/2, forwardMatrix1/2, cameraCal1/2, analogBalance, illuminant1/2, asShotNeutral, asShotWhiteXY },   // camera -> XYZ data
  asShot: { temp, tint }, auto: { temp, tint }, baseline,                                // white points (K, Duv x 5000) and baseline exposure (EV)
  merge: { frames, mode, reference, deghost, align, evs[], exposureSource, shiftX[], shiftY[], rotation[] }               // HDR only
}
layer.src  = the default development as an 8-bit JPEG asset: what Simple mode without WebGL2, thumbnails and old builds show
layer.fx   = [ develop.basic, develop.detail, …anything else ]   // the develop settings are ordinary fx entries (plain data)
```

All of it is plain data and passes `LE.Scene.expertOf` (depth, key and size limits) and `.jepack` / `.jedesign.json` unchanged.
The develop entries run first on RAW/HDR layers, in a fixed order (see `docs/FX-REFERENCE.md`).

## Storage

- **Original RAW bytes**: a document asset whose blob is a PNG (a 512-pixel preview) with a private ancillary chunk `leRw` holding
  the file unchanged and a `tEXt` `le-raw` with `{ v, name, format, bytes }`. PNG decoders skip unknown ancillary chunks, so it hashes,
  stores, exports and imports like any photo with no change to the project format. `LE.raw.unwrap(blob)` returns the bytes. Limit:
  the project's 80 MB asset cap. A larger RAW is opened and edited from its working copy on this device; `source.stored` is false and
  the person is told the original is not kept in the design. **Proposal**: a per-type cap (e.g. 160 MB for this asset kind).
- **Working copy**: decoded once, upright, highlight-reconstructed, converted with the camera matrix to scene-linear Rec. 709 primaries,
  at most 4096 / 3072 / 2048 px long side (desktop / modern / older, `LE.device.tier()`). In memory (an LRU of 700 / 300 / 120 MB) and
  in Cache Storage `le-models-v1` as half floats, `x-le-model: raw-work`, trimmed to 1.5 GB / 600 / 250 MB. The storage manager shows
  it as "RAW working copies" (owner: this feature; size; delete), through `LEPwa.describeModel`. Rebuilt from the original when gone.
- **Previews** come from the working copy reduced to the preview size; while a control is dragged, half that.
- **Export** decodes the original again at full resolution when the export needs more pixels than the working copy (desktop up to
  48 MP, modern devices 24 MP, older devices use the working copy); the renderer tiles it.
- **HDR merge**: one PNG asset, 16-bit RGB, code = (log2 x + 20) / 36 x 65534 + 1 (0 = zero), Sub filter, deflate; `tEXt le-hdr`
  describes the encoding and whether the values are camera RGB (RAW brackets, re-developed with the reference frame's matrices) or
  linear sRGB (JPEG brackets). Precision 0.00055 EV over 36 stops; a 6 MP merge is about 20–30 MB. It is an ordinary image to every
  tool, so it round-trips through designs, `.jepack` and the open format by asset id with no format change.

## Opening a RAW

`LE.raw.open(file, { onPreview, onProgress, signal, demosaic })` → `{ layer, assets: { src, raw }, info }`:

1. `LE.raw.probe` — the embedded JPEG preview goes to `onPreview` at once (the studio places it while the decode runs, when it is
   at least 800 px).
2. Decode in a worker (built-in DNG reader, or the optional camera module for CR2, CR3, NEF, ARW, RAF, ORF, RW2, PEF, SRW, …;
   `LE.raw.formats()` lists 25 extensions). Half size when the file is at least twice the working size.
3. Working copy in `raw-work-worker.js`; auto white balance (grey world on near-neutral pixels, in camera space) and luminance
   statistics on the way.
4. Default development rendered by the renderer (or by the CPU reference of `develop.basic` without WebGL2) to the layer's JPEG.

The camera module download goes through `LE.downloads` (no extra question in the main flow) and `LE.support` (`raw.camera`, gated
with "Try anyway"); its licence line is shown once in the studio's toast with a "Licence and source" action, stays in the storage
manager entry "Camera RAW support", in `/licenses/#libraw`, and on any camera-RAW error ("Camera RAW support · licence").
Nothing under `assets/js/raw/` except the studio hook, and nothing under `assets/vendor/raw-decoder/`, is fetched before a RAW file
is opened (tested).

## Lens corrections from the file

`le-raw-layer.js` calls `LERawLens.read` on the file's bytes while it opens (0.5 to 20 ms; it never throws, and a failure only
means no profile). What it finds goes on the layer, small and plain:

- `layer.raw.camera` gains make and model; `layer.raw.lens = { make, model, spec, focal35, crop, source }`.
- `layer.raw.lensProfile = { v, source, dist[33], caR[33], caB[33], vig[33] }`: knots at r = i/32 of the half-diagonal of the
  corrected picture. The corrected pixel at r samples the source at r * dist(r) (red and blue also times caR / caB); vig is a gain
  on linear light at the corrected radius. A component the file does not carry is left out.
- When there is a profile, the default stack gains `develop.lens` with `profile: true, fill: true`. The person switches it off, or
  turns down distortion, vignetting and colour fringes separately, in Optics, Lens corrections; the card names the camera, lens and
  focal length (and the full-frame equivalent). Without a profile the card says so and the manual sliders are the way.
- `fill` zooms in just enough (found by bisection over the frame's border) that no corner is empty; off, a sample from outside
  the picture is transparent.

| Format | Read from | Distortion | Colour fringes | Vignetting |
|---|---|---|---|---|
| Sony ARW | SubIFD tags 0x7037, 0x7035, 0x7032 | yes | yes | yes |
| Fujifilm RAF | FujiIFD 0xf00b, 0xf00f, 0xf010 | yes | yes | yes |
| DNG (phones, drones, converted files) | OpcodeList3 `WarpRectilinear` (also list 2), `FixVignetteRadial` in list 3 | yes | when it has three planes | yes |
| Panasonic RW2 | IFD0 0x0119 | yes | no | no |
| OM System / Olympus ORF | maker note 0x2040, tags 0x150a, 0x150c | yes | yes | not documented |
| Canon, Nikon, Pentax, others | camera and lens facts only | | | |

The meaning of the numbers comes from the public format notes and from reading what darktable does with them (its code is GPL;
none was copied); `raw-lens.js` cites each source in its header. `node tools/raw-lens/check.js` prints what it reads from the
sample files and runs 900 damaged inputs through the reader. Real camera samples for the tests:
`node scripts/fetch-raw-samples.js --pixls` (CC0 files from raw.pixls.us, git-ignored under `labs/raw/samples/pixls/`).

The noise of the photo is measured on the working copy at open (`raw-work-worker.js`, `noiseStats`) and kept as
`layer.raw.noise = { a, b, chroma, scale }`; `develop.detail` reads it through the hidden `nA`, `nB`, `nS` when "Match the photo's
noise" is on, and a clearly noisy file opens with it on. Documents made before this round have no measurement, and the switch then
leaves the slider as it was.

A gentle default exposure is set on open: half of the mid-tone error that Auto tone would correct, beyond 0.5 EV, at most 1 EV.
The Auto tone button on Develop applies the whole suggestion as one undo step.

## HDR merge

`LE.hdr.mergeFiles(files, { mode: 'radiance'|'fusion', align, deghost: 'off'|'low'|'medium'|'high', reference, maxPixels, evs, signal, onProgress })`
→ `{ layer, assets: { src, hdr }, info }`. 2–9 frames, all RAW or all JPEG/PNG.

- RAW brackets are decoded to camera space (no white balance, raw clip level 1.0), so the clip test of the merge is exact; exposure
  from metadata (time, ISO, aperture), else estimated from the pictures (median ratio of well-exposed pixels).
- Alignment: Ward's median-threshold bitmaps, coarse to fine, with a rotation search of ±3° at about 320 px; the result is applied
  at the working size. **Handheld**: translation plus small rotation is what it does; beyond 3° or with perspective change (a step
  sideways) it fails — say so and suggest a tripod or the "fusion" mode with deghost high.
- Deghost: reference-frame consistency through a brightness transfer function (histogram matching), at ≤ 2 MP; levels map to
  thresholds 0.20 / 0.12 / 0.07 of display luminance. Moving things come from the reference frame alone.
- Runs in a worker, cancellable (`signal`), with progress. Memory: merged at up to 8 / 5 / 3 MP (desktop / modern / older): five
  24 MP frames at full size would need about 4.5 GB in JavaScript. The result keeps that size; export uses it.
- The new layer opens with `develop.tonemap` (local, strength 50) and `develop.basic` (Standard).

**Single-image HDR look**: `develop.tonemap` on a RAW layer (preset `hdr-look`).

## Agent surface

All through plain data; nothing needs a human gesture except picking files.

```js
await LE.lazy('/assets/js/raw/le-raw-layer.js'); await LE.rawLayer.ready();   // or LE.fxBoot.load() when a document already has one
const r = await LE.raw.open(file);                     // r.layer is a complete layer spec; r.assets.src / .raw hold the blobs
const s = LE.raw.settings.copy(layer);                 // { v, kind: 'develop-settings', fx: [...] }
const patch = LE.raw.settings.paste(layer, s, { whiteBalance: false });     // { fx } for scene.update(layer.id, patch)
LE.raw.presets.list(); LE.raw.presets.get('night-city').settings;
await LE.raw.autoTone(layer);                           // develop.basic values: exposure, highlights, shadows, whites, blacks
const h = await LE.hdr.mergeFiles(files, { deghost: 'medium' });
LE.fx.ops.apply(doc, { op: 'fx.update', layer: id, id: entryId, p: { exposure: 0.5 } });   // develop settings are ordinary entries
```

**In agent mode** these are wired (`assets/js/le-agent.js`, the "Expert effects" block): operations `raw.open` (`file`: a reference from `LEAgent.file(blob, name)`, a `data:` URI or a local path), `hdr.merge` (`files`), `raw.settings` (`preset`, `from` or `settings`), `raw.autoTone`, and `LEAgent.catalog("raw")`. They run on the batch like every other operation (one undo step). The lines below are the calls they make:

```js
// LEAgent.apply, ops 'raw.open' and 'hdr.merge' (files from the agent's file list), and 'raw.settings' / 'raw.autoTone':
function rawLib() { return LE.lazy('../assets/js/raw/le-raw-layer.js').then(function () { return LE.rawLayer.ready(); }); }
if (op.op === 'raw.open') return rawLib().then(function () { return LE.rawStudio.open([op.file], op.at); });            // -> [layerId]
if (op.op === 'hdr.merge') return rawLib().then(function () { return LE.rawStudio.mergeHdr(op.files, { deghost: op.deghost, mode: op.mode, align: op.align }); });
if (op.op === 'raw.settings') return rawLib().then(function () { var l = scene.layer(op.layer); var p = LE.raw.settings.paste(l, op.settings, op); scene.update(op.layer, p); return { ok: true }; });
if (op.op === 'raw.autoTone') return rawLib().then(function () { return LE.raw.autoTone(scene.layer(op.layer)); }).then(function (v) { /* then fx.update develop.basic with v */ return v; });
// LEAgent.catalog('raw'):
rawLib().then(function () { return { formats: LE.raw.formats(), presets: LE.raw.presets.list(), fields: 'docs/RAW-HDR.md#document-model', module: LE.raw.module }; });
```

`LE.fx.analyze({ scene, layer })` works on RAW layers as on any layer (it measures the developed picture).

## Seams in shared files (all small)

| File | Change |
|---|---|
| `assets/js/fx/le-fx.js` | `PACKS = ['basic', 'develop']` |
| `assets/js/le-fx-boot.js` | `has(l)` also true for `l.raw && l.raw.source`; `key(l)` includes `l.raw` |
| `assets/js/le-objects.js` | `expertAssets(l)` also scans `l.raw && l.raw.source` (so the RAW / HDR asset is kept by designs and the cleaner) |
| `studio/index.html` | one `<script>` for `le-raw-studio.js` after `le-studio.js` |
| `tools/dng-synth/dng-synth.js` | `writeDNG({ shutter: [n, d] })` writes the exposure time (for bracket tests) |
| `tests/fx.test.js` | the section list in the registry case now has every section of `docs/EXPERT-UI.md` (it lacked Detail) |

**Since the wrap-up (P6) the seam is in the core.** The float-source registry (`LE.fx.sources`: `register`, `lazy`, `split`,
`inject`, `is`, `forget`) is in `le-fx.js` and the source stage in `LE.fx.layer` (`le-fx-gl.js`); the develop pack only declares
its four effects as that stage (`source: { order, required }`, `inject(p, ctx)`) and says where this module is. A RAW/HDR layer is
developed from its float data, the cut-out is applied, and the picture goes on **as float pixels** (cropped) through the rest of the
stack, frame, masks and quad; see "Float sources" in `docs/FX-AUTHORING.md`. `LE.Scene._fx.steps` (one name added in
`le-objects.js`) tells the core whether a layer has legacy 8-bit steps. **Proposal (workspace)**: sort registrations inside a section by `ui.order`, as `docs/FX-AUTHORING.md`
says (`assets/js/expert/expert.js`, the `defs()` sort); today Develop is listed after the starter Light effects. Tried here; it changes
which effect `tests/expert-ui.test.js` finds first in the add-effect search, so it belongs with the workspace owner. **Proposal**: move that wrapper into `FX.layer` itself (about 25 lines) so other float sources (depth,
scans, a future HDR display path) use it without a pack.

## RAW workflow round (December 2026): what people usually do with a RAW, against Expert

The modules photographers use most in darktable (its manual's "scene-referred workflow" and module list), mapped to Expert.
darktable is GPL-3: only its documented ideas and published algorithms were used; no code or data files were copied.

| darktable module | What it is for | Expert before this round | This round |
|---|---|---|---|
| exposure (camera compensation) | brightness in stops, before the curve | `develop.basic` exposure, DNG baseline exposure | a gentle default exposure on open (half of any mid-tone error beyond 0.5 EV, at most 1 EV); **Auto tone** button on Develop |
| filmic rgb / sigmoid | scene-referred tone mapping | `develop.basic` profiles (filmic curve, highlight path to white), `develop.tonemap` | unchanged (covered) |
| color calibration, white balance | as-shot white balance, chromatic adaptation | camera matrices for kelvin/tint, as-shot and auto from the file, `calibration`, `channel-mixer` | unchanged (covered) |
| lens correction (lensfun or embedded metadata) | distortion, vignetting, transverse CA | manual sliders, auto CA estimate, defringe | **automatic from the file**: Sony ARW, Fujifilm RAF, Panasonic RW2, DNG / phone RAW opcodes (OM System / Olympus see below); for files without their own (most Canon, Nikon), **the lensfun database** (1,551 lenses), downloaded on demand; one switch, strengths, fill the frame; camera, lens and focal length shown in Optics |
| rotate and perspective (ashift) | keystone, converging verticals, horizon | crop tool's straighten slider, `transform.quad` by hand | **`perspective`** with automatic line detection (vertical, horizontal, both, horizon); crop tool **Auto straighten** |
| denoise (profiled) | noise by camera and ISO | `develop.detail` (guided filter, ISO-based defaults), `noise-reduction` | **noise measured from the photo** and **non-local means** in `develop.detail` |
| sharpen, diffuse or sharpen | capture and output sharpening | `develop.detail` sharpening, `sharpen`, `smart-sharpen`, `texture` | unchanged (covered) |
| local contrast | detail and clarity | `clarity`, `texture`, `detail-bands` | unchanged (covered) |
| highlight reconstruction | clipped channels | `recovery: reconstruct` (inpainting with fade to neutral) | unchanged (covered; casts noted in Limits) |
| raw chromatic aberrations, defringe | colour fringes | auto CA estimate, `caRed`/`caBlue`, defringe | profile CA from the file |
| vignetting | creative and corrective | `vignette`, `develop.lens` vignetting | profile vignetting from the file |
| haze removal | dehaze | `dehaze`, `haze` | unchanged (covered) |
| color zones, color equalizer | per-hue changes | `hsl`, `hue-curves`, `selective-color` | unchanged (covered) |
| tone equalizer | exposure by brightness zone, edge-aware | `develop.tonemap`, highlights/shadows, masks | **`tone-equalizer`**: nine EV bands on an edge-aware mask, fit-mask button, presets |
| retouch, spot removal | heal, clone | `spot-heal`, heal/clone/patch tools | unchanged (covered) |
| crop | crop and rotate | studio crop, straighten | auto straighten (above) |
| hot pixels | stuck and hot photosites | none | **`hot-pixels`** |
| negadoctor | film negatives to positives | none | **`film-negative`** with Fit to photo |
| rgb curve, rgb levels, color balance rgb, monochrome, lut 3D, liquify, graduated density, grain, bloom | the rest of the everyday toolbox | all present (`tone-curve`, `levels`, `color-grading`, `bw-mix`, `lut`, `liquify`, masks, `film-grain`, `bloom`) | unchanged |

Lens database. A RAW file that stores no correction of its own (most Canon, Nikon and Pentax files) is matched against the
lensfun project's database (CC BY-SA 3.0, owner-approved exception of 10 December 2026, `/licenses/#lensfun`):
`assets/models/lensfun/lensfun-db.json`, about 1 MB (297 KB gzip), built by `tools/lensfun/build-db.js`, downloaded only then
through `LE.downloads` (`raw.lensdb`) and the verified model downloader, kept for offline use and listed in the storage manager.
The match is strict: the focal range and maximum aperture in the lens name must agree, maker and mount must fit, and a tie
between different lenses is no match (a Canon "24-70mm" that could be either the f/2.8 or the f/4 gets the manual sliders, not a
guess). The calibration is interpolated to the shot's focal length (and aperture, for vignetting). Phones, drones and action
cameras never ask for it. The open waits at most 8 seconds for it; on a slow line the photo opens without, and the next RAW
uses the cached copy. Where the camera stores a profile, it wins; on the CC0 samples both agree at the corner within 1 %.

## Limits, said plainly

- Masks on develop entries use layer-box fractions like every other mask (also on a cropped layer); under a perspective quad
  they are in the coordinates before the warp.
- The develop output is display-referred and stays float through the rest of the stack. A layer that also has legacy adjustments,
  a legacy filter, colour background removal or a baked retouch overlay is quantised to 8 bits after the develop stage, because
  those steps are 8-bit CPU code. Scene-referred work still belongs in the develop entries.
- Highlight reconstruction leaves faint mint or lilac casts at the edge of large clipped areas (better than clip-to-white on
  brightness, about equal on colour); see the test numbers.
- The lensfun database covers lenses lensfun's volunteers calibrated; others (many third-party and very new lenses) get the
  manual sliders. Fisheye lenses are left out (Expert mode corrects rectilinear projection only). Vignetting uses the farthest
  focus distance's calibration.
- Embedded profiles: off-centre optical centres are treated as centred and tangential terms are ignored (each with a warning);
  DNG `WarpRectilinear2` and Fujifilm crop modes have no sample to check against; Panasonic is checked on one mild sample only.
- Embedded DNG profiles (`ProfileHueSatMap`, look tables) are not applied; "Camera neutral" is our own curve on the camera matrix.
- Output gamut: sRGB in the studio (its compositor is sRGB). `LE.fx.apply(source, { colorSpace: 'display-p3' })` makes
  `develop.basic` aim its gamut compression and final clip at Display P3 (`g.gamut`).
- HDR merge in JavaScript at ≤ 8 MP; the GPU port of the merge (planned in the research) is not done.

## Focus stacking (proposal only)

Input: 2–30 frames at different focus distances, same exposure. Steps: (1) align with the HDR aligner extended to scale (focus
breathing changes magnification by up to a few percent; search scale 0.97–1.03 on the median-threshold bitmaps) and a homography
refined by sparse feature matching on a 1 MP copy; (2) per-frame sharpness = local Laplacian energy (5x5, on luminance), smoothed
with a guided filter (radius about 0.5 % of the long side) so the choice follows objects; (3) either a depth-map merge (argmax of
sharpness, with a small-scale consistency filter, keeps colours exact) or a Laplacian-pyramid merge with sharpness weights (no
seams, but halos at depth edges); offer both, depth-map by default; (4) store as an ordinary photo asset plus
`layer.raw = { kind: 'stack', frames, method }` with the depth index map as an asset (it doubles as a rough depth map for depth
masks). Memory as for HDR: at most 8 MP on desktop in JavaScript; a GPU version of steps 2–3 makes full size possible. Licence: all
from public papers (Pertuz et al. 2013 on focus measures; Burt-Adelson pyramids).
