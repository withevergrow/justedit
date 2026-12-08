# Glass and light backgrounds (`LE.bgfx`)

Background creators drawn from colours and maths, and the same looks as photo filters. Nine looks: Reeded glass, Fluted glass, Sliced glow, Pixel stretch (glass and light), Woven, Motion streaks, Dot lens grid (texture and photo), Echo glow, Soft tube (forms).

## Where people find them

- **Studio panel `bgfx`** ("Glass and light", `assets/js/le-studio-bgfx.js`): a tile per look, then the look's controls, palettes plus custom colours, Randomise, "Add as background" and "Add as element". With a photo selected, the looks that take a photo show "Apply to photo".
- **Apps → Generate** (`GEN_ROWS` in `assets/js/le-studio-panels-more.js`): one row for the panel and a search-only row per look, so Apps search and Ctrl+K find "reeded", "fluted", "woven" and so on.
- **Edit photo → Filters**: a "Glass and texture" row of tiles for the looks that take a photo; a tile opens the panel on that look, applied to the selected photo.

The result is an ordinary image layer (a PNG asset). The look's settings stay with the layer for this session (`ST.made` in the panel), so "Edit look" reopens them while the studio is open. Applying to a photo replaces that photo's pixels in one undo step (`c.replaceImage`).

## Files

| File | Role |
|---|---|
| `assets/js/le-bgfx.js` | Core: registry, shared maths (`LE.bgfx.U`), palettes, `render`, the quality gate (`quality`, `measure`, `judge`), `random` with bounded retries |
| `assets/js/bgfx/le-bgfx-glass.js` | Reeded glass, Fluted glass, Sliced glow, Pixel stretch |
| `assets/js/bgfx/le-bgfx-photo.js` | Woven, Motion streaks, Dot lens grid |
| `assets/js/bgfx/le-bgfx-forms.js` | Echo glow, Soft tube |
| `assets/js/le-studio-bgfx.js`, `assets/css/studio-bgfx.css` | The studio panel |
| `labs/bgfx-lab/` | Dev page the audit drives; open `?look=reeded&n=24` (add `&raw=1`, `&photo=garden-01`) to look by hand |
| `scripts/bgfx-audit.js` | Fail rates, preset checks, render time, contact sheets |
| `tests/bgfx.test.js` | Many seeds per look through the gate, every preset, every photo filter on a sample photo, the panel |

All modules are lazy (`le-studio-lazy.js`: `bgfxlib`, `bgfxglass`, `bgfxphoto`, `bgfxforms`, `bgfx`). Nothing loads before the panel, a tile, a search hit or a filter tile asks for it.

## Adding a look

```js
LE.bgfx.add({
  id: 'reeded', name: 'Reeded glass', desc: 'Shapes seen through ribbed glass', words: 'reeded ribbed glass fluted strips',
  mode: 'both',                 // 'gen' colours only, 'filter' needs a photo, 'both' works either way
  palettes: ['tangerine', 'sunset', 'plum'],   // ids from LE.bgfx.palettes that suit it (Randomise picks from these)
  params: [
    { key: 'colors', label: 'Colours', type: 'colors', def: ['#FFF7E6', '#FF7A2F'], min: 2, max: 5 },
    { key: 'ribs', label: 'Strips', type: 'range', min: 4, max: 60, step: 1, def: 14 },
    { key: 'angle', label: 'Angle', type: 'range', min: -90, max: 90, step: 1, def: 0, unit: '°' },
    { key: 'shape', label: 'Shapes', type: 'select', options: [['circles', 'Circles'], ['rings', 'Rings']], def: 'circles' },
    { key: 'weave', label: 'Canvas texture', type: 'bool', def: true }
  ],
  presets: [ { name: 'Tangerine', p: { ... } } ],   // 6 or more; the FIRST is the known-good fallback
  rand: function (R, env) { return { ribs: R.int(8, 24) }; },   // coupled choices; env.src true when a photo is in
  render: function (ctx, p, env) { ... },           // draw the whole frame, opaque
  q: { edges: [0.002, 0.5], photo: { sim: 0.2 } },  // gate limits for this look (photo: only when a photo is in)
  check: function (p, m, withPhoto) { return ''; }  // or a reason string to fail
});
```

- **Units.** Lengths are in units of 1/1000 of the frame's short side: multiply by `env.u` for pixels. A 448 px preview and a 4000 px export then look the same. Grain size too (`U.grain(ctx, w, h, amount, seed, size * env.u)`).
- **Same settings, same picture.** All randomness comes from `env.rng` (seeded by `p.seed`) or `U.noise(seed)`. Never `Math.random`.
- **Colours on a photo.** The panel hides the colour controls while a look is applied to a photo; set `colorsOnPhoto: true` on a look that uses its colours there (a tint, a gradient under the dots). Params with `photo: false` are hidden in photo mode, params with `photo: true` only show there.
- **env**: `{ w, h, u, src, rng, seed, U, preview }`. `src` is the photo already cover-fitted to `w x h` (a canvas) or null. A `'both'` look builds its own source from the colours when `src` is null.
- **Speed.** Canvas 2D and typed arrays only, so it runs on old phones without WebGL. Budgets: preview 448x560 under 60 ms, export 1080x1350 under 600 ms on a laptop (a phone is 4 to 6 times slower). Blur with `U.blurChannel` / `U.blurPlanes` (separable box passes, cost independent of radius). Draw shapes with Canvas 2D paths and gradients where you can. Set `heavy: true` if a render is over budget; Randomise then tries 4 draws, not 8.
- **Shared maths** (`LE.bgfx.U`): `clamp lerp smooth fract rng hash2 noise fbm hex toHex rgba mix luma toLin fromLin ramp rampAt canvas ctx2d cover blurChannel planes blank blurPlanes putPlanes sample grain`. `ramp(colors, 256)` mixes in linear light (no muddy midpoints).

## The quality gate

Built on the shape generator's gate (`LE.shapes.quality`, docs/SHAPES.md): render small (long side 240), measure, compare with limits, and let Randomise keep only drawings that pass. `dominant`, `colours`, `edges` and `pairDist` come from the shared `LE.shapes.measure` (le-shapes.js loads with `bgfxlib`), so both generators judge structure and colour the same way; le-bgfx.js adds the measures a raster background needs (brightness spread, clipping, transparency, likeness to the photo) and keeps a local copy of the shared ones for when le-shapes.js is absent. `pairDist` is reported, not gated by default (smooth gradients have no hard colour borders).

`LE.bgfx.quality(id, p, { src })` returns `{ ok, score, fails, m }`. `m` is measured on a box-averaged copy (long side 96), so grain does not count as detail:

| metric | meaning | default limit |
|---|---|---|
| `lumaStd` | spread of brightness: flat or washed out is low | 9 to 120 |
| `range` | 5th to 95th percentile of brightness | 28 or more |
| `meanL` | average brightness | 14 to 244 |
| `dominant` | share of the most common colour bin | 0.86 or less |
| `colours` | colour bins covering 2% or more | 1 or more |
| `edges` | share of neighbouring pixels that differ (structure; very high is noise) | 0.004 to 0.62 |
| `clipped` | share of pure black or white | 0.6 or less |
| `alpha` | share of see-through pixels | 0.01 or less |
| `diff` | with a photo: mean change from the photo | 6 or more |
| `sim` | with a photo: correlation of brightness with the photo (still recognisable) | 0.12 or more |

`LE.bgfx.random(id, seed, { src, keep })` draws up to 8 settings (4 if `heavy`), returns the first that passes, else the first preset if it passes, else the best score. `keep` holds keys fixed (the panel passes `{ colors }` for "Keep colours").

Calibrate limits by looking at contact sheets, not only numbers: `node scripts/bgfx-audit.js --only <id> --n 40 --raw --sheet <dir>` writes `<dir>/<id>.png` (and `<id>-photo.png`), red borders for fails with the reasons. Targets: every preset passes, raw fails at or under 15%, gated fails 0.
