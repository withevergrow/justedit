# Word art

Ten word art styles in one studio: type words, pick a style, change its settings, add the picture to the design. Everything is drawn on this device.

| Id | Name | What it makes |
|---|---|---|
| `rebus` | Rebus designer | Mixed-type and photo posters, picture phrases, and word-position puzzles |
| `water` | Water and glass | Glass drops, gel drops and capsules that bend the words under them |
| `brush` | Brush lettering | Painted strokes with bristle streaks, from our own stroke alphabet |
| `cutout` | Photo in text | A photo that shows through heavy letters |
| `quote` | Poster quote | Chunky script, a thick outline, a deep shadow |
| `shapefit` | Words in a shape | Words stretched to fill a built-in, made or hand-drawn shape |
| `neon` | Neon sign | Glowing tubes on a wall |
| `block3d` | 3D block letters | Extruded letters and long shadows |
| `foil` | Foil and glitter | Gold, rose gold, silver, holographic |
| `sticker` | Sticker letters | Bubble letters with a die-cut edge |

## Files

| Path | What |
|---|---|
| `assets/js/le-wordart.js` | `LE.wordart`: the catalogue, the registry, shared helpers, `render`. Loads a style file on first use. |
| `assets/js/wordart/<id>.js` | One style each. Calls `LE.wordart.define({...})`. |
| `assets/js/le-wordart-studio.js`, `assets/css/wordart-studio.css` | The Word art studio, built on the shared studio dialog (`LE.lab`, docs/STUDIO-LAB.md): Library (the ten styles, then the chosen style's looks), the stage (Shuffle the look, Undo, Redo, light or dark page, zoom), Settings (Your words, Font, Colours, the style's own sections, More settings), drawn from each style's `controls`. The stylesheet keeps only what is Word art's own. |
| `assets/js/le-studio-wordartlab.js` | The studio inside the photo editor: `cmd wordArt`, Elements, "Edit word art". |
| `scripts/wordart-preview.js`, `scripts/wordart/preview.html` | Development tool: renders a style to PNG sheets and runs the contract checks. |
| `tests/wordart.test.js` | The contract checks for all ten styles and the studio wiring. |

## Rebus designer

Open **Apps → Rebus designer** or `/studio/?tool=rebus-designer`. The library opens on twelve editable poster templates. **Puzzles** contains the classic rebuses, **Photos** holds the three poster photo slots, and **Styles** opens the other Word Art tools.

Enter one line for each poster row. Enclose words in `*asterisks*` for the accent font or `~tildes~` for script. Insert a shape from Settings, or type a token such as `[heart]`, `[spark]` or `[wave]`. Tokens `[1]`, `[2]` and `[3]` place the corresponding photo. A token can sit between letters, such as `C[cup]ZY`. Poster settings include square, portrait and wide formats, three fonts, line spacing and colors.

In **Poster** and **Pictures**, **Suggested icons** matches words and short phrases with the bundled icon libraries. Pick a suggestion to replace those words. Withicons Line is the default. The same control offers Withicons Solid, Lucide and Emoji. An inserted token such as `[icon:line/snowflake]` can be moved or removed in the words field.

Download the poster as a PNG or add it to the current design as a Word Art layer. Photos selected from the device stay in the open maker session. The exported PNG includes them.

## The spec

A piece of word art is a flat, plain-JSON object. `LE.wordart.clean` keeps only the keys in the style's `defaults`, each to the type of its default (numbers clamped to their slider, `#RRGGBB` colours, strings capped at 4000 characters, arrays capped at 400 entries).

```js
{ kind: 'wordart', style: 'brush', v: 1, text: 'HOPE', seed: 7, ...the style's own keys }
```

Shared key names (use them where they apply, so the studio behaves the same in every style):

- `text`: the words; `\n` is a line break. Required, non-empty in `defaults`.
- `seed`: a number 1 to 999999 for anything random. The same spec must always draw the same picture: never call `Math.random()` in `render`.
- `bgOn` (boolean) and `bg` (`#RRGGBB`): an optional backdrop. With `bgOn` false the canvas is clear outside the art.
- Colour lists are arrays of `#RRGGBB`.

## A style file

Vanilla ES2018 in one IIFE, no dependencies, no network requests other than this site's own fonts and sample photos through the helpers below, no `eval`. Our own code and art only: do not copy code, glyphs or artwork from anywhere, and do not trace the reference pictures.

```js
(function () {
  'use strict';
  var W = window.LE && window.LE.wordart;
  if (!W) return;
  W.define({
    id: 'brush',                       // must be one of the ten ids
    defaults: { text: 'HOPE', seed: 7, width: 0.5, colors: ['#1D4ED8', '#38BDF8'], bgOn: false, bg: '#FFFFFF' },
    controls: [ ... ] | function (spec) { return [ ... ]; },
    presets: [{ id: 'ocean', name: 'Ocean blue', spec: { colors: [...] } }, ...],   // at least 6; partial specs over defaults
    randomise: function (spec, rnd) { return { ...keys to change }; },             // rnd() is seeded 0..1
    render: function (spec, env) { return canvas | Promise<canvas>; }
  });
})();
```

### render(spec, env)

- `env.size`: the long edge, in pixels, the returned canvas should come to (about 900 for the preview, 2400 for the page). Lay the art out so it fills the canvas with only the margin its shadow or glow needs; scale every length from `env.size`, never from fixed pixels. The canvas may have any aspect ratio. Hard cap 4096 px a side (`W.canvas` enforces it).
- `env.fast`: true while a slider is being dragged. Skip or coarsen the slowest pass (fewer blur passes, half-resolution displacement) and keep the same layout, so the preview does not jump on release.
- `env.image(key)`: the picture for an `image` control (an `HTMLImageElement` or canvas), already loaded, or `null`: draw a neutral gradient then.
- `env.W`: the helpers (also `LE.wordart`).
- Fonts must be loaded before drawing: `return W.font('Anton', 400).then(function () { ... draw ... })`. `W.font` also fetches the slices the spec's words need and a library face for any script the family lacks, and `W.css` lists that face, so other scripts draw.
- **Any font.** A style that draws letters takes any family in the font library and the JustEdit originals. Resolve the spec's family with `W.face(spec.font, OWN, 'Default', 'heavy')`: families in the style's own table keep their tuned settings, any other gets the weight asked for ('heavy', 'bold', 'regular', 'light' or a number) from the library's list of its weights, and a family the library does not know falls back to the default. Never test `OWN[spec.font]` to decide whether a font is allowed.
- Budgets on a mid laptop: fast preview at 600 px under 700 ms (aim for under 150 ms so sliders feel live); 900 px under 2.5 s; 2400 px under 9 s. Reuse work between frames where it is cheap to cache (key the cache on the inputs).
- Any text must draw without an error: empty, one letter, 200 characters, several lines, accents, symbols, other scripts. Wrap or shrink long text; never let it leave the canvas.

### controls

Each control: `{ id, type, label, group?, help?, when?(spec) → boolean, ...type fields }`. `id` is the spec key. `label` is short, sentence case, plain words ("Brush width", "How wobbly"), British spelling ("Colour"), no em dashes. `group` is a section heading; use these in this order where they fit: `Words`, `Letters`, `Look`, `Colours`, `Backdrop`. `help` is one plain line. Keep to the 6 to 14 controls a person would really use; hide rarely needed ones with `when`.

| type | Value | Fields |
|---|---|---|
| `text` | string | `rows` (1, or 2 to 4 for a multi-line box), `max` (characters), `placeholder` |
| `range` | number | `min`, `max`, `step`, `unit` (`'%'`, `'°'`, `'px'` or none; shown after the number) |
| `select` | string | `options: [[value, label], ...]` (2 to 4 show as a segmented row, more as picture-free chips) |
| `toggle` | boolean | |
| `color` | `#RRGGBB` | |
| `colors` | array of `#RRGGBB` | `min`, `max` (how many) |
| `palette` | array of `#RRGGBB` | `options: [{ id, name, colors: [...] }]`; picking one sets the list, each colour can then be changed |
| `font` | family name | Any family in `LE.fonts` (the studio shows `LE.lab.fontPicker` over the whole library and the originals). `options: ['Anton', 'Loudline', ...]`: the families the style is tuned for, shown as "Suggested". `also: { key: value }`: set with the font (Brush lettering switches to "A font you choose"). |
| `image` | key string | `samples: ['nature-01', ...]` names from `assets/photos/collage/` (arch, books, garden, nature, paper, people, screen, sky, soft, still, street, travel; each `-01` to `-04`). The value is `'sample:<name>'` or a key for a photo the person chose. |
| `seed` | number | Draws a "Shuffle" button. |
| `custom` | anything JSON | `mount(host, api)`: build your own control in `host`. `api.spec()` gives the current spec; `api.set(patch, final)` changes it (`final` false while dragging, true on release); `api.W`. May return `{ update(spec), destroy() }`. Use the classes in `assets/css/wordart-studio.css` only if they exist; otherwise style with inline styles and CSS variables `--ink`, `--muted`, `--line`, `--surface`, `--primary`. Every button has a text label. |

### presets and randomise

- Presets are finished looks a shopkeeper or teacher would pick as they are. The first should be the style at its best. Names are two or three plain words.
- `randomise` must only produce good pictures: choose from designed palettes and coupled ranges, not independent uniform values, and keep the words. Readability comes first: letters must stay readable against their fill and backdrop (`W.contrast(a, b)` at least 3).

## Helpers (`LE.wordart`, `env.W`)

`clamp`, `lerp`, `num`, `rng(seed)`, `hash(string)`, `noise(seed)(x, y)`, `fbm(seed, octaves)(x, y)`, `hex`, `rgb`, `toHex(r, g, b)`, `mix(a, b, t)`, `lighten`, `darken`, `alpha(colour, a)`, `lum`, `contrast(a, b)`, `ramp(colours, t)`, `canvas(w, h)`, `inkBox(canvas)`, `trim(canvas, pad)`, `cover(ctx, img, x, y, w, h, fx, fy)`, `loadImage(url)`, `font(family, weight, italic, text)` → Promise, `css(px, family, weight, italic, kind)` → a canvas font string, `face(family, own, fallback, want)` → `{ family, w, kind, script, entry }`, `fontInfo(family)`, `hasFont(family)`, `root` (the site root URL), `MAX_SIDE`.

## Looking at your work

```bash
node scripts/wordart-preview.js <id> <outDir> --random 6          # <outDir>/<id>-sheet.png: default, every preset, 6 shuffles
node scripts/wordart-preview.js <id> <outDir> --each --size 1400   # also one PNG per preset
node scripts/wordart-preview.js <id> <outDir> --text "Happy Birthday Mum" --dark
node scripts/wordart-preview.js <id> --check                      # the contract checks; must end "all N checks passed"
```

The tool starts its own server on a free port, so several can run at the same time.

## In the Design Studio

- Apps lists "Word art studio" and each style by name; the studio's Ctrl+K search finds them (`le-studio-panels-more.js` `GEN_ROWS`).
- Elements has a "Word art" category and finds the styles from its search (`le-studio-lazy.js`).
- `studio/?tool=word-art` opens the studio; `?tool=word-art-<id>` opens one style.
- "Add to design" places the picture as a photo layer. Its settings are kept on this device (`localStorage` `le-wordart-layers`, newest 150), so "Edit word art" on the layer reopens them.

## Words in a shape: every shape

The shape picker (`LE.lab.shapePicker`, grouped, with search) offers every shape JustEdit has, gathered when it opens:

| Group | Source |
|---|---|
| Drawn | the twenty outlines drawn for the style, "Make: straight sides", "Make: soft blob" and "Draw your own" |
| Basic | the Elements shapes (`LE.assets.shapes`, le-assets.js) that are not photo frames |
| Frames | the 46 photo frame shapes (le-studio-panels.js `MASKS`) |
| Generated | the shape generator (`LE.shapes`, module `shapeslib`): its cool shapes, and the presets and families that make one silhouette (tiles, pieces, dots, Voronoi, reaction, interference and Chladni patterns are many small parts, not a silhouette, and are left out) |
| Icons | about 130 solid Phosphor icons that read as a silhouette (`assets/data/phosphor.json` through `LE.assets`) |

Each outline is turned into absolute `M L C Q Z` commands in a 0 0 100 100 box (arcs and relative commands converted), kept only when words can fill it (enough of its box, no limb too thin for a word), and written into the spec as `shapePath` (at most 4000 characters; long outlines are simplified) with `shapeRule` (`nonzero` or `evenodd`, so rings, gears and faces keep their holes). A design opened later draws the same shape with nothing else loaded. A small cell that no run of the next words fits (a tile, a dot) takes the phrase's word that fits it best, so no part of a shape is left without words.
