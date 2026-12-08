# SVG Shape Generator

Two pages, built 25 November 2026:

- **Landing** `/svg-shape-generator/` (the tool page listed through `TOOLS` in `scripts/build.js`). Written by `python scripts/gen-media/shape-landing.py` from `assets/data/shapes/art.json` and `assets/data/shapes/posters.json`; change it there, never in the page. It follows `docs/UI-CRAFT.md`: plain words for people new to editing, labelled actions, no em dashes, the privacy line word for word, nothing fading in on scroll.
  - **Order.** What people can make first, then how shapes work, then export: the hero; *Poster ideas* (the eight shape posters, each opening its template); *How it works* (a direct answer and three steps); *Shape styles* (24 picture cards, each "Good for ..."); *Style mixes* (four rules, then the mixes); *Tile patterns*; *Download and use* (Download SVG, Download PNG, Copy SVG code, Add to a design, then the privacy card and the facts); the reference table; questions; the closing call. Each section heading is the question it answers, for search and answer engines; the FAQ, HowTo, VideoObject, the poster and mix ItemLists and the DefinedTermSet of styles are in the JSON-LD.
  - **Hero.** It is the home hero (`index.html`, `assets/css/home.css`), kept compact so "Open the shape studio" shows above the fold on a laptop and at 360 px.
    - It sits in the site shell like home: `.le-app` › `.le-main` › the pill `<header class="le-top" data-fill>` (filled by `app.js`) › `<main class="le-content sg">`. The pill floats over the hero with no band behind it.
    - One filled button. While it is on screen the header's own action steps back (`html.sg-hero-on`, `le-shape-landing.js`).
    - Each skin has its own background. Aqua has an aura and teal contours; Lapis has the mesh, ink contours and home's landing palette, in light and dark.
    - **The demo clip** sits beside the words (below them on phones) with eight generated shapes at its edges in three depth layers. It shows the usual job: a poster template is open, the Shape studio opens from Elements › Shapes, a flower is picked, its petals and colours change, Add to design puts it on the poster, and Download opens. It is recorded from the real app by `scripts/gen-media/clips/shape-poster.js` (`node scripts/gen-media/record-page-clips.js shape-poster`, with a static server on `LE_BASE`), into `assets/media/shapes/clip-shape-poster.webm/.mp4` (under 420 KB each, muted) and the still `assets/photos/shapes/clip-shape-poster.webp`. The still shows first; the clip loads and loops only while on screen, pauses off screen, and has a labelled Pause demo button. Under reduced motion or Save-Data the still stays and no video is fetched.
- **Studio** `/svg-shape-generator/studio/`: the same UI as the Design Studio's dialog, on the shared lab shell (`docs/STUDIO-LAB.md`; the page loads `le-studio-lab.js` and `studio-lab.css` and builds its own header and footer around the panes).
  - **Library** (left): Presets | Style mixes | Saved, a search, group chips, picture tiles grouped by family group; Saved tiles have a labelled Remove.
  - **Stage** (middle): the drawing on a checker (or its backdrop), a quiet caption (name, size, the formula, one line of the note; a click shows it all) and the floating bar: Randomise (gated, below), Undo, Redo, Save to favourites, Zoom in, Fit.
  - **Settings** (right): the key section *Shape family* (the current family with its picture and whole name; Change opens every family as pictures over the stage, grouped, searchable, Escape closes it), then Shape (the family's sliders with exact values, a picture per option, Variation), Colours (palettes with names, four colour wells, fill), Backdrop, Outline (open for line families), More settings (closed). A mix adds Layers as the key section and Layer position. Each section has a Reset.
  - **Footer**: Copy SVG and Download (one menu for SVG or PNG at 1024, 2048 or 4096 px) on the left, Add to design on the right (and in the head).
  - **Keys**: Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z (or Ctrl+Y) undo and redo inside the studio (not while typing in a number box), R randomises, Escape closes the family picker, then the dialog.
  - **Phone** (760 px and under): the stage on top, then Library | Settings tabs; 44 px targets.
  - **Pictures** draw as they scroll near (IntersectionObserver on each pane) by a scheduler in 12 ms slices, nearest first and heavy families last, cached for the session; family pictures warm up in the background so the picker opens drawn. A drawing without its backdrop sits on its palette's backdrop colour in a tile.
  - Deep links: `?preset=<id>`, `?mix=<id>`.

- **Inside the Design Studio**: Elements › Shapes starts with a *Shapes from maths* shelf (the Open the Shape studio tile, then 16 picks; See all lists every preset and mix), and `studio/?tool=shape-studio` or the shelf's first tile opens the whole Shape studio in the big dialog (`le-studio-shapelab.js`, modules `shapescool`, `shapeslib`, `shapestudio`, `shapelab` in `le-studio-lazy.js`). Add to design puts one sanitised svg layer on the page with `assetId` `shapegen:<family>` or `shapegen:mix`; with one selected, the toolbar's **Edit shape** reopens its settings (kept on this device in localStorage `le-shapelab-layers`, newest 150) and replaces it in place, as one undo step. The hosting headers forbid frames, so the studio is mounted into the dialog (`LE.lab.open(...)` gives the panes, then `LEShapeStudio.mount(null, { lab, embed: true, onAdd, addLabel })`), not loaded in an iframe. Editing says Edit shape and Replace shape.

| File | Role |
|---|---|
| `assets/js/le-shapes.js` | `LE.shapes`: 24 families, 10 palettes, 68 presets, 12 style mixes; `spec / clean / build / render / svg / compose / cleanMix / sheet / random`. Pure maths, no DOM; runs in Node (`global.window = global; require(...)`). |
| `assets/js/le-shapes-cool.js` | The 57 flat Cool shapes (Coolshapes by Vijay Verma, MIT), bundled by `node scripts/gen-media/shapes-cool.js` from `assets/data/illustrations/coolshapes/cs-*.svg`. Load it before `le-shapes.js`; without it the Cool shapes family is left out. |
| `assets/js/le-shape-studio.js`, `assets/css/shape-studio.css` | The studio UI on the lab shell (`le-studio-lab.js`, `studio-lab.css`); `shape-studio.css` holds only its own parts and the page shell. `window.LEShapeLab` for tests (page). |
| `assets/js/le-shape-landing.js`, `assets/css/shape-landing.css` | The landing page: depth parallax, fade-ups, posters from `assets/data/shapes/posters.json`. |
| `scripts/gen-media/shape-art.js` | Renders `assets/photos/shapes/{art,mixes,families}/*.webp` and `bg/*.svg` with Playwright, and writes `assets/data/shapes/art.json`. |
| `scripts/gen-media/shape-posters.js` | The 8 poster templates (`shp-*` in the template gallery), their previews and `posters.json`. Re-run after engine changes. |
| `scripts/shape-audit.js` | Quality audit: fail rate per family before and after the gate, contact sheets. |
| `tests/svg-shape-generator.test.js`, `tests/shape-posters.test.js`, `tests/shape-quality.test.js` | Engine audit, studio, landing order and copy rules, the hero demo clip, the hero against the home hero in Aqua and Lapis light and dark, 360 px light and dark, listing; posters. |

## Model

A **shape** is `{ family, p, seed, style }`. A **mix** is `{ kind: 'mix', name, w, h, bg, bgOn, layers: [{ spec, x, y, w, h, fit, opacity, blend, turn }] }` with up to six layers; `x, y, w, h` are fractions of the frame, `fit` is `meet` or `slice`, `blend` one of `LE.shapes.blends`. `compose()` draws each layer in a nested `<svg>`; layers drop their own backdrop (the frame has one). The studio's inspector edits the shape, or the selected layer.

Mixes in `MIXES` each carry a one-line `note` on why the pairing works (line against mass, one warm accent, scale contrast, shared geometry). The landing page repeats those four rules.

## Rules

- **Our own shapes.** Every family except Cool shapes is computed from its equation. Cool shapes are the flat set only (no grain, no blur) and keep their MIT credit in the family note and `assets/vendor/LICENSES.md`.
- **Clean SVG.** Only `svg` (nested for Cool shapes and mixes), `title`, `defs`, gradients, `rect`, `g` and `path`; numbers to a tenth (whole units past 160 KB); one path or group per colour in Mix fills. The test parses every preset, mix and random shape and refuses scripts, links and `NaN`.
- **Studio limit.** svg layers in the Design Studio are capped at 200 KB; Add to design refuses past 195,000 characters and says why.
- **Same settings, same shape.** Randomness only from `seed`; `clean()` clamps numbers and keeps option values exactly (text options such as `turn: 'step'` stay text).
- **Tile pieces and Cool shapes** repeat any piece or shape 1 to 100 times on a grid, with turns (fixed, step round, shuffle) and colours (in turn, shuffled, one).
- **Thumbnails** (library, family tiles, option pictures) are drawn lazily as they scroll near, in short slices with `fast: true`, and cached for the session; option pictures redraw 200–350 ms after a change.

## Storage

localStorage `le-shape-studio` (last shape or mix) and `le-shape-favs` (up to 200 saved shapes and mixes). Nothing else; no network.

## Quality gate

Every drawing Randomise hands out has passed `LE.shapes.quality(spec | mix)`, and every preset and style mix must pass it too (`tests/shape-quality.test.js`).

- **How it judges.** `quality()` writes the real SVG, rasterises it with `raster()` (pure JS: the svg, g, rect, path and gradient subset this engine writes, nested svg with meet or slice, rotate, opacity, multiply and screen; no DOM, so it runs in Node too) and `measure()` reads six numbers: `ink` (share of the frame visibly off the backdrop), `dominant` (share of the commonest colour), `colours` (colours on 2%+), `edges` (share of neighbouring pixels that differ: too low is flat or blank, too high is noise), `pairDist` (weakest difference between touching main colours) and `aspect`. A shape without its backdrop is judged on its palette backdrop.
- **Thresholds.** `QUALITY` holds the defaults for `fill` and `line` kinds and the stricter `multi` set for multi-colour families in Mix fill. A family overrides any of them with `q: { ink: [lo, hi], dominant, colours, edges: [lo, hi], aspect, pairDist, multi: { ... } }`, and can add its own rule with `check(p, G, m)` returning a reason or `''`.
- **Randomise.** `random(spec, rnd)` draws with `randomRaw` (every control from the middle of its range, then the family's `rand(R, style)` overrides; `R` has `num`, `int`, `pick`, `wpick`, `chance`), tries up to 14 draws (4 for `heavy` families), returns the first that passes, else the best if close, else the family's first preset. The gate is the safety net: a family's own `rand` should already pass most of the time (aim for 85%+ before the gate).
- **Look, do not only count.** `node scripts/shape-audit.js` prints the fail rate per family (`--only a,b`, `--n 300`, `--raw` for the draw before the gate) and with `--sheet <dir>` writes an HTML and PNG contact sheet per family, red borders on fails with the reasons and the settings.

## Adding a family

1. **Draw it.** Add an entry to `FAMILIES` in `assets/js/le-shapes.js`: `id, name, group, kind: 'fill' | 'line', eq, note, params, gen(p, rnd, q)` (plus `multi` for several colours, `seeded` if it uses `rnd`, `heavy` if one draw takes over ~50 ms, `bg` if it fills its frame). Draw with the path helpers (`poly`, `smooth`, `spline`, `rounded`, `circle`, `piece`, `contours`) so bounds are tracked. Keep `gen` safe for any settings a person can set: clamp couplings there (as Geometric tiles caps its 2 × 2 merges), not only in `rand`.
2. **Randomise it.** Give it `rand(R, style)`: ranges that look designed, coupled (density with stroke width, count with gap), not just the slider limits.
3. **Gate it.** Run `node scripts/shape-audit.js --only <id> --n 300 --sheet <dir>`, read the sheet, and add `q` or `check` until every ugly drawing fails and the good ones pass.
4. **Presets.** Add one or two `ps(...)` presets (the first is Randomise's fallback, so make it a safe one). Every preset must pass.
5. **Test and publish.** `node tests/run.js shape-quality` and `node tests/run.js svg-shape-generator` (the new family is picked up automatically), then `node scripts/gen-media/shape-art.js` and `python scripts/gen-media/shape-landing.py` for the family picture and the landing page.

## Adding a preset or a style mix

Add a `ps(...)` to `PRESETS` or an `mx(...)` to `MIXES` (with its one-line `note`), check it with `node scripts/shape-audit.js --only <family>` (presets that fail are listed) and `node tests/run.js shape-quality`. When a new design comes with an example picture, match the example first, then let the audit sheet show the variations Randomise will make from it.
