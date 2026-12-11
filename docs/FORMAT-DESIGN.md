# JustEdit design files (`.jedesign.json`) — format 1

One design as one plain JSON file. Every page and layer opens as editable in the JustEdit studio (`/studio/` → File → Open design file). An AI agent (Claude Code, Cursor, Codex, …) or a person can write it with an ordinary text editor; the studio writes the same format back (File → Save as design file).

- JSON Schema: `schema/design-1.json` (`https://justedit.io/schema/design-1.json`).
- Ten worked examples: `examples/designs/*.jedesign.json`.
- Names: a design is `<name>.jedesign.json`; the design and its photos in one zip is `<name>.jepack`. Files with the older names (`.ledesign.json`, `.leproject`) still open.
- Code: `LE.design` in `assets/js/le-design.js`. Every file goes through `LE.project.validate`, the same safety gate as `.jepack`.

## Writing a design as an agent: checklist

1. Start from `examples/designs/hello-world.jedesign.json`.
2. Give every layer a short readable `id` (`"title"`, `"hero-photo"`); later requests can say "change `title`".
3. Use shorthand: `"x": "center"`, `"w": "90%"`, `"fill": "#E0B354"`, `"type": "icon"`, `"slot": true`, `"fit": "shrink"`. The studio normalises it.
4. Leave `h` out on text: it is measured from the wrapped text.
5. Use only fonts, icons, shapes and recipes listed below. Unknown ones are reported.
6. Never put HTML, script or `javascript:` in any string. Files that do are refused.
7. Open the file in the studio. Problems come back as `{ path, message }` with a JSON pointer such as `/pages/0/layers/3/x`; warnings list overflowing text, layers off the page, low contrast, missing images and unknown fonts.

## The document

```json
{
  "$schema": "https://justedit.io/schema/design-1.json",
  "format": "justedit-design",
  "version": 1,
  "name": "Summer sale post",
  "variables": [{ "key": "name", "label": "Name", "type": "text", "default": "Ana" }],
  "pages": [
    {
      "id": "post",
      "width": 1080,
      "height": 1080,
      "background": "#FFF3E2",
      "layers": [
        { "id": "title", "type": "text", "text": "SUMMER\nSALE", "font": "Anton", "size": 180, "align": "center", "x": "center", "y": 700, "w": "90%" },
        { "id": "badge", "type": "shape", "shape": "ellipse", "fill": "#E0B354", "x": 820, "y": 60, "w": 200, "h": 200 },
        { "id": "sun", "type": "icon", "icon": "lucide:sun", "color": "#1C1917", "x": 880, "y": 120, "w": 80 },
        { "id": "hero", "type": "image", "slot": true, "x": 0, "y": 0, "w": 1080, "h": 640 }
      ]
    }
  ]
}
```

| Key | Type | Required | Notes |
|---|---|---|---|
| `$schema` | string | no | Ignored by the reader; helps editors. |
| `format` | `"justedit-design"` | yes | The older `"localeditor-design"` is accepted too. A file you edit in place keeps the id it has; the studio and `justedit new` write `justedit-design`. |
| `version` | `1` | yes | A higher number is refused with "needs a newer JustEdit". |
| `name` | string ≤ 160 | no | Default "Imported design". |
| `variables` | array ≤ 50 | no | Template variables, see below. |
| `remix` | `{ name, by }` | no | Credit for a shared template; plain text (≤ 160 / ≤ 80), `<` and `>` removed. |
| `notes` | array ≤ 200 | no | Notes pinned for an assistant (agent mode): `{ id, page, layer?, x, y, text, status: "open" \| "done", reply?, at }`. `page` is a page index or a page id (the studio writes the id when the page has one); `x`, `y` are page pixels; `text` and `reply` are plain text ≤ 1000. Stored in `meta.studio.notes`. |
| `pages` | array, 1–50 | yes | |

Any other top-level key is ignored with a warning.

### Pages

| Key | Type / range | Default | Notes |
|---|---|---|---|
| `id` | id | none | Unique in the file. Stored on the page itself, so it stays with that page when pages are moved, deleted or duplicated in the studio (a duplicate starts without an id). Older projects kept ids by position in `meta.studio.pageIds`; that list is still read when no page has its own id. |
| `width`, `height` | 16–20000 px | 1080 | |
| `background` | colour string or object | `#ffffff` | See Backgrounds. |
| `collage` | object | none | See Collages. |
| `carousel` | `{ slides, slideWidth }` | none | See Carousels. |
| `maker` | `{ id, style, size, values, sig }` | none | See Quick makers. |
| `anim` | `{ length, style }` | none | How long the page plays as a video or GIF. See Animation. |
| `layers` | array ≤ 600 | `[]` | Back to front. |

### Carousels

```json
{ "id": "deck", "width": 3240, "height": 1350, "carousel": { "slides": 3 }, "layers": [ … ] }
```

One wide page split into seamless slides (Instagram carousel). `slides` 1–20 (required); `slideWidth` = page width ÷ slides, may be left out. A `slideWidth` that does not match is corrected with a `carousel-width` warning. The studio shows slide guides and exports one image per slide.

### Quick makers

```json
{ "id": "card", "maker": { "id": "quote", "style": "", "size": "", "values": { "quote": "Small steps every day.", "author": "Ana" } } }
```

| Key | Type | Notes |
|---|---|---|
| `id` | maker id | `quote`, `review`, `receipt`, `milestone`, `palette`, `film` (see `assets/js/makers/`). Required. |
| `style`, `size` | ids | The maker's first style and size when left out. |
| `values` | object | The maker's form fields by key. |
| `sig` | string | Written by the studio: a fingerprint of the generated layers, so it can tell hand edits from a fresh build. |

**A page with only `maker` (no `layers`) is generated when the file is read** (`LE.makers.build`): the page takes the maker's size (a different `width`/`height` is replaced, with a `maker-size` warning) and its background unless you give one. An agent can write just the form values. With `layers`, the layers are used as written and `maker` is kept so the studio can remake the page. The studio writes both. An unknown maker or invalid values are an error at `/pages/N/maker`. Outside the studio (no makers loaded) a maker-only page opens empty with a `maker-unavailable` warning.

### Layers: common fields

An **id** is 1–48 characters of letters, digits, `-`, `_`, `.` or `:`, unique in the file. Missing ids become `<type>-<n>`.

**Sizes are not negative.** A file with `"w": -5` still opens (the reader warns, `negative-size`, and uses 5); an agent's operation that writes a negative `w` or `h` is refused with the path, so the mistake is fixed at the source.

| Key | Type / range | Default | Notes |
|---|---|---|---|
| `id` | id | `<type>-<n>` | Must be unique. |
| `name` | string ≤ 120 | the id | The name shown in the layers panel. |
| `type` | `image` `text` `shape` `svg` `icon` `path` `group` | — | Required. Anything else is refused. |
| `x`, `y` | number, `"50%"`, or a word | 0 | Words: `x` = `left` `center` `right`; `y` = `top` `center` `bottom`. Percentages are of the page width / height. |
| `w`, `h` | number or `"50%"` | see type | Text `h` may be `"auto"` or missing (measured). |
| `rotation` | degrees | 0 | |
| `opacity` | 0–1 | 1 | |
| `blend` | CSS blend mode | `source-over` | `normal` is accepted. |
| `visible`, `locked`, `flipX`, `flipY` | boolean | true / false / false / false | |
| `groupId` | id of a `group` layer on the same page | none | |
| `shadow` | `{ color, blur 0–500, x, y }` | none | Defaults `rgba(23,19,31,.35)`, 16, 0, 8. |
| `anim` | `{ in, delay, dur, ease }` | none | How the layer comes in when the page plays as a video or GIF. See Animation. |
| `link` | `{ url }` (or the url alone) | none | Clickable in downloaded PDFs and in Present: a web address, email, phone number or another page of the design. See Links. |

### Text

| Key | Type / range | Default | Notes |
|---|---|---|---|
| `text` | string ≤ 8000 | required | `\n` breaks lines. `{{key}}` is ordinary text (see variables). |
| `font` | font family | `Plus Jakarta Sans` | See Fonts. |
| `weight` | 100–900, `"normal"`, `"bold"` | 700 | Most families ship 400 and 700. |
| `italic` | boolean | false | |
| `size` | 1–5000 px | 48 | |
| `color` | colour | `#1C1917` | |
| `fill` | fill | none | A gradient fill replaces `color`. |
| `align` | `left` `center` `right` | `left` | |
| `lineHeight` | 0.5–5 | 1.2 | |
| `letterSpacing` | px | 0 | |
| `uppercase`, `underline`, `strike` | boolean | false | |
| `stroke` | `{ width, color }` | none | Outline. |
| `background` | colour or `{ color, radius, padding }` | none | A highlight pill behind each line; radius 999, padding 8. |
| `curve` | −360…360 degrees | 0 | Text on an arc. |
| `tfx` | object | none | **Poster type** (drawn by `le-text-fx.js`; edited in Effects → Poster type). Any of: `stack: true` (every line sized to the box width; the block sits in the middle of the box and shrinks to fit its height), `ring: true` (the words all the way round a circle in the middle of the box, evenly spaced), `warp: { kind: flag \| wave \| arch \| valley \| bulge \| rise, amount −1…1, waves 0.5…6, phase 0…360 }`, `skew` −40…40 degrees, `rough: { amount 0…1, size 0.2…4, seed }` (worn print), `repeat: { sep ≤ 12 characters, rows 1…12, gap 0…2, offset 0…1, shift 0…1 }` (the first line repeated across the box, a marquee band), `echo: { count 1…10, dx, dy (ems, −2…2), color, outline, fade }`. They combine (a band can wave). Values are clamped; unknown parts are dropped. With `tfx`, `curve` and `background` are not drawn. |
| `fit` | `"shrink"` | none | Shorthand: the largest `size` (≤ the given size) at which the text fits its `w` × `h` box without breaking words. Needs a fixed `h`. |

`w` defaults to 80 % of the page width. `h` missing or `"auto"`: the height of the wrapped lines (`lines × size × lineHeight`), measured with the real font.

### Image

| Key | Type / range | Default | Notes |
|---|---|---|---|
| `src` | image source | none | See Image sources. No `src` = an empty frame. |
| `slot` | `true` or `{ id, label, photo }` | none | A photo slot the person fills. `true` → `{ id: <layer id>, label: <name or "Photo"> }`. |
| `crop` | `{ x, y, w, h }` fractions 0–1 | cover crop | The part of the photo shown. |
| `fit` | `cover` `contain` `stretch` | `cover` | Shorthand used only when `crop` is missing: `cover` crops the photo to fill the frame (centred), `contain` shrinks the frame to the photo's shape, `stretch` shows the whole photo distorted. |
| `radius` | px | 0 | Corner radius. |
| `border` | `{ width, color }` | none | |
| `mask` | shape id | `none` | e.g. `ellipse`, `heart`, `star`. |
| `maskPath` | SVG path (`M L C Q A H V Z` and numbers) | none | Custom clip. |
| `adjust` | `{ key: number }` | `{}` | `brightness contrast saturation warmth tint exposure highlights shadows vibrance sharpness blur vignette grain hue fade clarity splitShadowHue splitShadowAmount splitHighlightHue splitHighlightAmount splitBalance black white gamma`, each −1000…1000 (the studio's sliders use ±100). |
| `filter` | name or `{ name, intensity 0–100 }` | none | A key of `LE.presets.filters`. |
| `recipe` | recipe id, `{ id, strength }`, or the long form | none | Shorthand: applies that recipe's look on top of `adjust`. The studio writes the long form `{ id, name, strength, add, prev, filter, prevFilter }` so the look can be re-tuned or removed. |
| `removeBg` | `{ color, tolerance 0–255 }` | none | Colour-key removal. |
| `fx` | `{ src, kind, … }` | none | Baked photo effect (`duotone`, `outline`, `blurbg`); `src` is the original photo. A **list** here is the effect stack instead: see Expert fields. |
| `cutout` | `{ src, enabled, model, feather, refine, outline }` | none | Background removal that stays editable. `src` is the mask image (white or alpha = keep) at the photo's resolution, given like any image source (data: URI, relative path, device id; `asset` is accepted as an alias). `enabled` (true), `model` (e.g. `u2netp`, informational), `feather` 0–50 px (0), `refine` `guided` or `none` (`guided`), `outline` `{ color, width 0–200 }` or none. Needs a `src` photo. Template links drop the cut-out with the photo. |
| `art` | `{ style, orig, strength, detail, line, brush, colour, paper, face, seed }` | none | Photo to art (docs/ART.md). `src` is the art as a picture; `orig` is the photo it was drawn from, given like any image, so the studio can draw it again (Edit again) or put the photo back. `style` is a style id such as `pencil`, `watercolour` or `cartoon`; the numbers are 0 to 100. Left out of template links, and dropped with a warning when `orig` is not available (the picture stays). |
| `source` | `{ provider, photographer, pageUrl, photographerUrl, license, attribution }` | none | Stock credit kept with the photo. |

If `w` and `h` are both missing and the photo is known, the image is as wide as the page with the photo's proportions; with one of them missing, the other follows the photo.

A recipe on an empty slot is fine: the look applies to the photo the person adds.

### Shape

| Key | Type / range | Default | Notes |
|---|---|---|---|
| `shape` | shape id | `rectangle` | `rectangle rounded-rectangle ellipse triangle right-triangle diamond pentagon hexagon octagon star burst heart cloud speech-round speech-square arrow-right arrow-double arrow-curved chevron plus cross ring arc half-circle arch parallelogram trapezoid cylinder blob blob-2 blob-3 line dashed-line arrow-line polyline curve`; since round 4 also `pill squircle rounded-top leaf-rect chamfer ticket quarter-circle pie speech-oval speech-thought callout callout-side chevron-double arrow-notched arrow-step arrow-bent arrow-uturn arrow-quad arrow-circular star-4 star-6 star-8 sparkle-star heptagon seal-badge rosette shield ribbon-banner banner-wave ribbon-notched drop moon lightning tag check flower frame-square frame-rounded brackets blob-4 wave-strip` (their `params` are listed by `LE.assets.shapes()[i].editable`; groups by `LE.assets.shapeGroups()`), and `glyph` (a letter or number, below). `rect`, `rounded-rect` (the studio's own names) and `circle` are accepted and read as `rectangle`, `rounded-rectangle` and `ellipse`. Unknown ids draw a rectangle and warn. |
| `params` | `{ name: number }` | shape defaults | e.g. `rounded-rectangle` `{ "radius": 36 }`, `star` `{ "points": 5, "innerRatio": 0.4 }`, `glyph` `{ "char": 65, "font": 0 }` (`char` is the Unicode code point, 65 = "A"; `font` 0 bold sans, 1 serif). A glyph fills its box, centred, with any fill (a pattern too) and an optional `stroke`. |
| `radius` | px | 0 | Rounds the corners of `rectangle` (it becomes `rounded-rectangle` with that radius) and `rounded-rectangle`. On a shape with no radius setting (ellipse, pill, star…) it is ignored, with a warning. |
| `fill` | fill | none | **No fill unless you give one.** |
| `stroke` | colour or `{ width, color, dash, cap, join }` | none | A colour string means a 4 px stroke. |
| `redact` | `{ mode, amount, color }` | none | Makes the shape a redaction of everything beneath it, burned in on export: `mode` `solid` (default), `pixelate` or `blur`; `amount` 0–500 page px (0 = automatic, never too weak to hide text); `color` hex for `solid` (`#1C1917`). |

### Vector shapes

`shape: "vector"` is a shape whose outline is an SVG path, written by the pen tool, Combine shapes and Trace to vector. It takes `fill` and `stroke` like any shape and moves, resizes, rotates and flips with its box.

| `params` key | Type | Notes |
|---|---|---|
| `d` | SVG path text | Commands `M L H V C S Q T A Z`, absolute or relative, numbers only (the path alphabet; anything else draws the box instead). At most 600,000 characters. Holes follow the even-odd rule. The studio writes absolute `M L C Z` with 2 decimals. |
| `vw`, `vh` | numbers above 0 | The box `d` is written in (0..`vw` by 0..`vh`). The layer draws it scaled to its `w` by `h`. Missing, they default to `w` and `h`. |
| `nodes`, `open` | points `{ x, y, ix, iy, ox, oy }`, true or false | What Expert mode's pen writes instead of `d`: up to 50,000 points in fractions of the layer box, handles relative to the point. `open: true` is a line that does not close. |
| `polys` | lists of numbers | What Expert mode's combined shapes and outlined text write instead of `d`: loops `[x, y, x, y, ...]` in fractions of the layer box. |

```json
{ "type": "shape", "shape": "vector", "x": 120, "y": 80, "w": 200, "h": 160,
  "params": { "d": "M0 160C0 60 80 0 200 0L200 160Z", "vw": 200, "vh": 160 },
  "fill": { "type": "solid", "color": "#5B4BDB" } }
```

A vector shape is not checked against the shape catalogue (it gets an `unknown-shape` warning only when it has no outline), and a `radius` has no effect on it. `fill: none` with a `stroke` gives an open line. Details and the editing tools: `docs/VECTOR.md`.

### Icons and SVG

`type: "icon"` is shorthand for an `svg` layer that names a catalogue icon:

```json
{ "id": "sun", "type": "icon", "icon": "lucide:sun", "color": "#1C1917", "strokeWidth": 2, "x": 40, "y": 40, "w": 96 }
```

| Key | Type | Default | Notes |
|---|---|---|---|
| `icon` / `assetId` | `set:name` | — | Sets: `lucide` (2100), `phosphor` (1798, also `ph:`), `emoji` (918), `stickers` (42), `withicons:<style>/<icon>`. |
| `color` | colour | `#1C1917` for lucide / phosphor | |
| `strokeWidth` | 0–48 | 2 for lucide | |
| `w`, `h` | px | 120 | One side given → square. |
| `iconStyle` | object | none | Icon picker state (`style`, `name`, `palette`, `color`, `colors`). |
| `qr` | `{ text, fg, bg, ec }`, plus the style keys in `docs/QR.md` (`shape`, `eye`, `quiet`, `radius`, `image`, `picture`, `frame`) | none | QR code settings. QR layers keep their `svg`; a layer with `qr` and no `svg` is drawn by the studio from the settings. |

The studio writes icons as `{ "type": "svg", "assetId": "lucide:sun", … }` without markup. An `svg` layer with raw `svg` markup is allowed (≤ 200 KB) but goes through the SVG sanitiser; markup with `<script>`, event handlers, `foreignObject` or `javascript:` is refused.

### Path (drawings)

`points: [[x, y, pressure?], …]` (≤ 20000), `smoothing` 0–1 (0.55), `width` 0.5–2000 (4), `color` (`#1C1917`), `mode` `pen` `marker` `highlighter` `pencil` `calligraphy` (round 5: pencil has a fixed graphite grain, calligraphy a flat nib at -38°).

### Lines and arrows (round 5)

A line is a shape with `shape: "pathline"`, `fill` none and a `stroke` `{ width, color, cap: round | square | butt }`. `params`:

| Key | Values | Default | Notes |
|---|---|---|---|
| `kind` | `straight` `poly` `curve` `elbow` `arc` `free` | `straight` | |
| `pts` | `[[u, v], …]` (≤ 256) | | Control points as fractions of the layer box, so resizing the box scales the line. straight `[a, b]`; poly `[a, …, z]`; curve `[a, c1, c2, b]` (cubic Bézier); elbow `[a, b]`; arc `[a, through, b]`; free `[a, …, z]` drawn smooth. |
| `start`, `end` | `none` `arrow` `open` `triangle` `circle` `square` `bar` `diamond` | `none` | The ends grow with the stroke width. |
| `head` | 0.3–4 | 1 | Size of the ends. |
| `dash` | `solid` `dash` `dot` `long` | `solid` | Dash lengths follow the width. |
| `mid`, `axis` | 0–1, `h` or `v` | 0.5, `h` | Elbow: where the bend sits, and which way the line leaves its start. |

```json
{ "type": "shape", "shape": "pathline", "x": 100, "y": 200, "w": 600, "h": 120, "stroke": { "width": 6, "color": "#1C1917", "cap": "round" },
  "params": { "kind": "curve", "pts": [[0.05, 0.8], [0.3, 0.1], [0.7, 0.1], [0.95, 0.8]], "end": "arrow" } }
```

Shape `params` may hold numbers, point lists and short words (`^[a-z][a-z0-9-]{0,23}$`); only a vector shape may hold more (above). Drawn by `assets/js/le-lines.js` (`LE.lines`: `make`, `rebake`, `worldPts`, `svg`).

### Group

A `group` layer is a box; members point at it with `groupId`. Members are listed after the group as ordinary layers.

| Key | Type / range | Default | Notes |
|---|---|---|---|
| `chart` | `{ type, data: { columns, rows }, map?, theme?, options? }` | none | Makes the group a chart (`docs/CHARTS.md`): plain data, at most 5,000 cells, never evaluated. The members are the chart drawn as ordinary shapes and text. **A chart group without members is drawn when the file is read**, so an agent can write only the data. `type`: `bar column line area pie donut scatter bubble histogram combo waterfall funnel radar gauge lollipop slope bullet heatmap treemap pictogram stat sparkline table`. `theme`: `clean paper dark contrast mono pastel grey vivid brand`. |

## Animation

```json
{ "id": "invite", "width": 1080, "height": 1920, "anim": { "length": 6, "style": "rise" }, "layers": [
  { "id": "photo", "type": "image", "src": "party.jpg", "x": 0, "y": 0, "w": 1080, "h": 1920, "anim": { "in": "pan" } },
  { "id": "title", "type": "text", "text": "Party time", "x": "center", "y": 300, "w": 900, "anim": { "in": "rise", "delay": 0.3 } },
  { "id": "when", "type": "text", "text": "Saturday 8 pm", "x": "center", "y": 520, "w": 700, "anim": { "in": "typewriter", "delay": 0.9, "dur": 1.2 } }
] }
```

Entrance animations are plain data, so an agent animates a design by writing them. The studio plays them on the canvas
(Animate › Play) and downloads them as MP4 (WebM where MP4 cannot be recorded) or GIF (Download › Video). Every
layer starts where its entrance leaves it and stays there until the page ends; a layer with no `anim` is there from the start.

| Key | Type / range | Default | Notes |
|---|---|---|---|
| layer `anim.in` | `fade` `rise` `drop` `slide-left` `slide-right` `pop` `zoom` `wipe` `typewriter` `blur` `pan` | — | Required. `rise` moves up into place, `drop` down, `slide-left` comes in from the right, `slide-right` from the left, `pop` springs up from small, `zoom` settles from large, `wipe` is revealed left to right, `typewriter` shows text letter by letter, in place: the finished text (template fields filled in) is revealed one letter at a time, so nothing moves or re-wraps (other layers, and text with `tfx` or `curve`, wipe instead), `blur` comes into focus, `pan` is a slow zoom for photos that runs from `delay` to the end of the page (a plain rectangular photo zooms inside its box; a photo with a mask, rounded corners, a border or a shadow zooms as a whole, so nothing is cut flat). An unknown word leaves the whole `anim` out with an `anim` warning. |
| layer `anim.delay` | 0–10 s | 0 | From the start of the page. |
| layer `anim.dur` | 0.2–4 s | 0.6 | How long the entrance takes. |
| layer `anim.ease` | `out` `inout` `spring` | `out` | `spring` overshoots a little and settles (the studio's Pop uses it). |
| page `anim.length` | 2–30 s | as long as the last entrance plus 1.5 s | How long the page plays. When an entrance would end after it, the page plays until the last entrance is in plus 0.3 s (the studio also raises the stored length when you push a Delay past it). |
| page `anim.style` | `rise` `fade` `pop` `typewriter` `slide` `zoom` `custom` | none | The one-tap style last applied in the studio (`custom` after hand changes). Informational: the layers' `anim` is what plays. |

- A **group**'s `anim` moves the whole group as one; its members' own `anim` is not used (the reader warns). A clipped layer
  (`clip`) and a clipped adjustment layer move with the layer under them; an adjustment layer that is not clipped never
  moves and keeps changing everything under it, moving layers included. Blend modes (`blend`) blend with what is under
  them in every frame. Hidden layers do not play; locked layers do.
- Numbers outside their range are clamped (with an `anim` warning in the reader; rounding to hundredths is not a warning). Pages play one after another when the
  studio downloads "All pages in a row"; a carousel page moves as one wide picture.

## Links

```json
{ "id": "cv", "width": 2480, "height": 3508, "layers": [
  { "id": "site", "type": "text", "text": "ana.design", "x": 200, "y": 400, "w": 900, "link": { "url": "https://ana.design" } },
  { "id": "mail", "type": "text", "text": "hello@ana.design", "x": 200, "y": 520, "w": 900, "link": "mailto:hello@ana.design" },
  { "id": "next", "type": "shape", "shape": "rect", "x": 2000, "y": 3300, "w": 300, "h": 120, "link": { "url": "#page-projects" } }
] }
```

Any layer can carry a link. It is plain data: the studio never opens it by itself. A downloaded PDF gets a clickable
area (a PDF link annotation) over the layer, and Present lays a link over it. Images, the embed viewer, video and GIF
downloads ignore links.

| `link.url` | Means | In a PDF |
|---|---|---|
| `https://…`, `http://…` | a web page. It needs a host; a user name (`https://name@host`) is refused. | opens the address (`/URI`) |
| `mailto:…` | write an email | opens the mail app (`/URI`) |
| `tel:…` | call a number: digits, `+`, `(`, `)`, `-`, `.` (no spaces) | opens the phone app (`/URI`) |
| `#page-<page id>` | another page of this design, by its `id` (page ids: letters, digits, `-`, `_`, `.`, `:`, up to 48) | goes to that page (`/Dest`) |
| `{{field}}` | one whole template field (see Template variables) | the filled-in value, when it is a link as above |

- **Refused:** `javascript:`, `data:`, `file:`, `blob:` and every other scheme; spaces, quotes, `<`, `>`, backticks,
  backslashes, control and direction characters; more than 2,000 characters. The reader refuses the file with the path
  (`/pages/0/layers/3/link`); a `.jepack` file and the studio drop such a link. A field's filled-in value is checked
  again before a download: `example.com` becomes `https://example.com` and `ana@example.com` becomes `mailto:`, and
  anything that is still not a link is left out.
- **Where the link is:** the layer's box, turned with the layer and taken as the upright box around it, then cut to the
  page. A group's link covers the group's box; a link on a member covers that member and sits on top. A hidden layer (or
  a layer in a hidden group) has no link, and a link to a page that is not in the download (a hidden page, or "This page"
  only) is left out.
- **Every size and copy-and-resize** keep the link on the adapted layers.
- In the studio: select a layer, then Link in its More menu, the right-click menu or `Ctrl K`. Paste a web address, an
  email or a phone number, or pick a page of this design. Remove link takes it off; each change is one undo step.
- `LE.studioLinks.boxes(page?)` (`assets/js/le-studio-links.js`) lists the links of a page as
  `[{ id, x, y, w, h, url, kind: 'web' | 'mail' | 'tel' | 'page', page?, label }]` in page pixels, for Present.

## Expert fields

Optional, on any layer. The model is in `docs/EXPERT-MODE.md`; effect ids, parameters and ranges come from the effect registry (`LE.fx.describe()` lists them and `LE.fx.describe(id)` gives one in full, in the studio; `justedit catalog fx [id]` on the command line; `docs/FX-AUTHORING.md` has the contract). An effect has up to 48 parameters; a parameter may be a flat list of up to 4,096 numbers (16,384 per layer). A LUT parameter holds an asset id; a file with embedded images carries the LUT text as a `data:text/plain;base64,…` URI of up to 4 MB in its place, and that is the only place such a URI is read. On a photo layer the cut-out is applied before the effects. A design that uses them still opens in the simple studio and draws the same.

| Key | Type | Notes |
|---|---|---|
| `fx` | list of entries | The effect stack, first runs first. On image layers an **object** here is the older baked photo effect (see Image); when a layer has both, the baked one is written as `fxBaked`. |
| `layerMask` | `{ on, invert, parts: [...] }` | The layer mask. On an image layer, `mask` given as an object is read as this (`mask` as a string stays the frame shape). |
| `transform` | `{ quad: [[x,y],[x,y],[x,y],[x,y]] }` | Perspective or distort: the four corners in page units, top-left, top-right, bottom-right, bottom-left. Set `x y w h` to the quad's bounding box. Moving, resizing or rotating the layer afterwards carries the distortion with it. Photo layers only for now. |
| `retouch` | `{ asset, version }` | An RGBA overlay drawn over the source photo before crop and effects. `asset` is an image source. |
| `maps` | `{ depth: { asset, model, version }, normals: {…}, face: { landmarks, parts: { asset }, model, version } }` | Derived maps; each `asset` is an image source. Safe to delete: they can be regenerated. |
| `raw` | `{ profile, wb: { temp, tint }, exposure, … }` | Develop settings for RAW and HDR sources. Kept as data until the RAW step is built. |

**An effect entry:** `{ "id", "type", "on": true, "amount": 1, "blend": "normal", "mask": null, "p": { … } }`. Only `type` is required. `amount` 0–1 mixes the effect with what was there; `blend` is one of `normal multiply screen overlay soft-light hard-light darken lighten difference color luminosity`; `mask` limits the effect to part of the layer. Up to 32 entries. Starter types: `exposure` (`ev`), `white-balance` (`temperature`, `tint`), `contrast` (`amount`, `pivot`), `highlights-shadows` (`highlights`, `shadows`, `whites`, `blacks`), `levels`, `curves` (`curve`: `{ master, r, g, b }`, each a list of `[x, y]` control points; a bare list means master), `saturation` (`saturation`, `vibrance`), `gaussian-blur` (`radius`), `grain` (`amount`, `size`, `luminance`, `color`, `seed`), `drop-shadow` (`x`, `y`, `blur`, `spread`, `color`, `opacity`).

**A mask:** `{ "on": true, "invert": false, "parts": [...] }`, up to 8 parts combined in order, starting from nothing: `add` keeps the larger value, `subtract` removes, `intersect` keeps the overlap. Every part has `kind`, `mode`, `invert`, `density` (0–1), `feather` (0–1) and `blur` (document pixels); coordinates are fractions of the layer box.

| kind | fields |
|---|---|
| `linear` | `x0 y0 x1 y1`: full at the first point, none at the second; `feather` 0 is a straight ramp, 1 an eased one |
| `radial` | `cx cy rx ry rotation`; `feather` is the soft part of the radius |
| `luma` | `min max soft` (0–1) |
| `color` | `h` (0–360), `s l range soft` (0–1) |
| `asset` | `asset`: an image source; its alpha times its brightness |
| `subject` | the layer's cut-out |
| `depth` | `near far soft` (0 nearest, 1 farthest); needs `maps.depth` |
| `segment` | `class`: `person hair skin clothes background`; needs `maps.segments` |
| `face` | `part`: `skin eyes lips teeth brows under-eyes inner-mouth` (`underEyes` and `innerMouth` are read and stored hyphenated); needs `maps.face` |

`feather` shapes `linear` and `radial` parts only; `blur` softens any part.

**Adjustment layer:** `{ "type": "adjust", "fx": [...], "layerMask": …, "clip": false }`. Its stack applies to everything beneath it inside its box; without `w` and `h` it covers the page. `clip: true` applies it to the layer directly below only. `opacity` fades it.

```json
{ "id": "hero", "type": "image", "src": "assets/hero.jpg", "x": 0, "y": 0, "w": 1080, "h": 1080,
  "fx": [
    { "type": "white-balance", "p": { "temperature": 12 } },
    { "type": "highlights-shadows", "p": { "highlights": -40, "shadows": 30 } },
    { "type": "curves", "p": { "curve": [[0, 0.03], [0.25, 0.22], [0.75, 0.8], [1, 1]] } },
    { "type": "gaussian-blur", "p": { "radius": 14 }, "mask": { "parts": [{ "kind": "radial", "cx": 0.5, "cy": 0.45, "rx": 0.35, "ry": 0.4, "feather": 0.5, "invert": true }] } },
    { "type": "grain", "p": { "amount": 18, "seed": 4 } }
  ] }
```

What the reader does with them: the shape is checked always (sizes, types, forbidden keys); when the effect registry can be loaded, every entry is checked against its effect: unknown parameters are dropped and out-of-range values clamped, each with a warning. An entry whose `type` is not known is kept in the file and not drawn (warning `unknown-type`), so a file made by a newer build survives a round trip through an older one. In the long form the keys inside expert fields are sorted, and an entry carries every field and every parameter (`amount`, `blend`, `id`, `mask`, `on`, `p`, `type`), so a file reads the same after any number of round trips.

## Fills and colours

A **colour** is `#RGB`, `#RGBA`, `#RRGGBB`, `#RRGGBBAA`, `rgb()` / `rgba()` / `hsl()` / `hsla()`, or a CSS name.

A **fill** is a colour string (→ `{ "type": "solid", "color": … }`), `"none"`, or `{ "type": "solid" | "linear" | "radial" | "none", "color", "colors": [..8], "angle" }`. Linear `angle` 0 runs left → right, 90 top → bottom.

**One way to write a gradient, everywhere:** `{ "type": "linear" | "radial", "colors": [..], "angle": 90 }` works for shape and text fills and for page backgrounds. The page-background spelling `{ "type": "gradient", "kind": "linear" | "radial", … }` is read in fills too. Writers store fills as `"type": "linear" | "radial"` and backgrounds as `"type": "gradient"` (with `"kind": "radial"` when radial), so older readers keep working.

On a **shape or text**, a fill can also be a rich gradient: `{ "type": "rich", "color": "#C9A86A", "gradient": { …rich gradient… } }` (below).

On a **shape**, a fill can also be a pattern: `{ "type": "pattern", "color": "#D94A6E", "pattern": { …motif pattern… } }`. The pattern (below) is drawn inside the shape's outline, its sizes measured on the shape; `color` is the swatch shown for it elsewhere (other apps, the toolbar). The shape casts its `shadow` once, and its `stroke` is drawn on top.

### Motif patterns

An icon / emoji pattern, used as a page background (`spec` with `"type": "color"`) or a shape fill. It is plain data: the studio draws it at any size, so it stays sharp, and it repeats seamlessly (radial and spiral are laid out once, centred). Each motif is a self-contained SVG, so the file needs nothing else to open; the studio's catalogue (`lucide`, `phosphor`, `emoji`) is where the pattern maker gets them. The reader checks every field: unsafe SVG (`<script>`, event handlers, `foreignObject`, `javascript:`, external links) is dropped, numbers are clamped, and a pattern with no usable motif is refused.

| Key | Range | Default | Notes |
|---|---|---|---|
| `kind` | `"motif"` | — | Required. |
| `motifs` | 1–24 × `{ svg, ref?, mono? }` | — | `svg` ≤ 40 000 characters. `ref` (`"emoji:lemon"`, `"lucide:heart"`, `"withicons:clay/heart"`, `"shape:star"`, `"upload:u1"`) says where it came from. `mono: true` = a one-colour icon (`currentColor`) drawn in the motif colours; otherwise drawn in its own colours. |
| `layout` | `grid halfdrop brick diamond poisson scatter slant wave concentric honeycomb` (and, read for older files, `diagonal radial spiral`) | `grid` | All of the first ten repeat seamlessly (the tile wraps at every edge). `poisson` places motifs at random with none touching; `scatter` is a grid loosened by jitter; `slant` is rows that step sideways; `concentric` is a rosette of rings per tile. `radial` and `spiral` are laid out once, centred, and are no longer offered by the maker. |
| `size` | 0.02–0.6 | 0.12 | Motif size as a share of the area's shorter side. |
| `spacing` | 0–4 | 0.6 | Gap as a multiple of the size. |
| `rotation` | −360…360 | 0 | Every motif; radial, spiral and wave also turn motifs to follow the layout. |
| `jitter` | `{ rotate 0–180, scale 0–0.9 }` | `{ 0, 0 }` | Random ± rotation (degrees) and size per motif. |
| `seed` | 1–999999 | 1 | Picks the random arrangement (scatter, jitter, mixed colours); the same seed always draws the same pattern. |
| `colors` | 1–8 colours | `["#1C1917"]` | Motif colours, cycled. |
| `cycle` | `sequence` `random` | `sequence` | |
| `bg` | colour | `#ffffff` | The area behind the motifs; `rgba(0,0,0,0)` for none. |
| `opacity` | 0–1 | 1 | Of the motifs. |
| `tint` | boolean | false | Draw multicolour motifs (emoji) as silhouettes in the motif colours. |
| `flip` | boolean | false | Mirror every other motif sideways. |
| `pad` | 0–0.4 | 0 | A clear margin at the edges of the area, as a share of its shorter side. |
| `bg2`, `bgAngle` | colour, 0–360 | none, 135 | A second ground colour: the ground becomes a two-colour fade. Not part of an exported tile (it would not repeat). |
| `maker` | object | none | How the pattern was made, so the pattern maker reopens as it was left: `{ v: 1, mode: "set" \| "own" \| "surprise", set, cat, style (a withicons style id or "mix"), items: ["wi:heart", "emoji:lemon", "shape:star", "up:u1", …], n, colorMode: "one" \| "palette" \| "random" \| "duotone" \| "original" \| "brand", palette }`. Reading it is optional: the motifs and the other keys are the pattern. |
| `id`, `name` | text | `custom` | A ready-made pattern's id, or the name it was saved under. |

```json
{ "type": "color", "color": "#FFF6F3", "spec": { "kind": "motif", "layout": "scatter", "size": 0.06, "spacing": 1,
  "jitter": { "rotate": 35, "scale": 0.35 }, "seed": 21, "colors": ["#D94A6E", "#F2A08F"], "cycle": "random", "bg": "#FFF6F3",
  "motifs": [{ "ref": "lucide:heart", "mono": true, "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" d=\"M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2c-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z\"/></svg>" }] } }
```

### Rich gradients

A shape of colour drawn from 2–9 colours: soft mesh blends, aurora curtains, silk folds, glass orbs, layered dunes and more. It is plain data that the studio (`assets/js/le-gradients.js`) draws at any size, so a poster exported at 8K is as smooth as the screen. Colours mix in OKLab with their chroma kept (opposite hues go round the colour wheel), so midpoints never turn grey. The same `seed` always draws the same picture. Used as a page background (`spec` of a `"type": "gradient"` background) or as a fill on a **shape or text**: `{ "type": "rich", "color": "#C9A86A", "gradient": { …rich gradient… } }` (`color` is its swatch elsewhere).

| Key | Range | Default | Notes |
|---|---|---|---|
| `kind` | `"rich"` | — | Required. |
| `type` | `mesh aurora conic liquid grainy silk holo orbs dunes arch sunburst rings ribbons glow vignette leak clouds metal linear radial` | `mesh` | The shape. Unknown names read as `mesh`. |
| `colors` | 2–9 colours | — | Required. Light-to-dark order matters for some types (silk, metal and dunes sort by lightness themselves). |
| `angle` | −360…360 | 0 | Rotation, direction or light angle, depending on the type. |
| `spread` | 0–1 | per type | Flow, swirl, height, offset, gap… (the editor shows the type's own name for it). |
| `soft` | 0–1 | per type | Softness of edges, blends and glows. |
| `grain` | 0–1 | per type | Film grain laid over it at the output size (brushed along `angle` for `metal`). |
| `scale` | 0.25–4 | 1 | Size of its features: waves, rings, folds, blobs, rays. |
| `seed` | 1–999999 | 1 | Picks the arrangement. |
| `points` | 2–9 × `{ x, y, color }` | auto | `mesh` only: the colour points, `x` / `y` as shares of the area (0–1). Without it the points are placed from `seed`. |
| `palette`, `id`, `name` | text | — | Informational: the palette and the ready-made gradient it came from. |

As a page background, `colors` and `angle` on the background itself are what a reader without the engine draws (a plain linear gradient); the studio writes them from the palette:

```json
{ "type": "gradient", "kind": "linear", "colors": ["#2B2118", "#6E5639", "#C9A86A", "#E8D5A9", "#F7EEDC"], "angle": 0,
  "spec": { "kind": "rich", "type": "silk", "colors": ["#2B2118", "#6E5639", "#C9A86A", "#E8D5A9", "#F7EEDC"],
            "angle": 28, "spread": 0.5, "soft": 0.45, "grain": 0.03, "scale": 1, "seed": 4127, "palette": "champagne" } }
```

The studio's 134 ready-made gradients and 100 palettes live in `LE.grad.presets` and `LE.grad.palettes` (le-gradients.js).

**Gradient Studio (round 3).** Four more `type`s: `blobs` (blurred blobs over the first colour), `swirl` (liquid folds), `stripes` (bent chroma bands), `spot` (glows on the first colour). `points` takes up to 12. Optional keys, written only when set, so earlier gradients are unchanged:

| Key | Range | Default | Notes |
|---|---|---|---|
| `warp` | 0–1 | 0 (per type) | Bends the whole field with soft noise, for any type. |
| `vignette` | 0–1 | 0 | Darkens and calms the edges. |
| `grainSize` | 0.5–4 | 1 | Grain size; 1 is fine film grain at the output size. |
| `noise` | `mono` `color` | `mono` | Grey grain, or a separate noise per channel. |

With `grainSize` or `noise` present (studio gradients), `grain: 0` means no grain; classic gradients keep a whisper of it. The 47 studio looks are `LE.grad.studioPresets`.

**Colour stops.** `stops` is optional: one position (0 to 1) per colour, the same length as `colors`, in rising order, as in a CSS gradient, for example `"colors": ["#1B1F4B", "#E0668E", "#FFD9A0"], "stops": [0, 0.2, 1]`. Left out, the colours are evenly spaced, which is what every earlier gradient means, so those files read and draw exactly as before. Colour k sits at `stops[k]`; the colour is flat before the first stop and after the last, and neighbours mix as they always do (eased, in OKLab, chroma kept). The reader clamps each position to 0 to 1 and rounds it to 4 places, puts colours and stops in rising order together if they are not, drops `stops` when its length differs from `colors` or an entry is not a number, and drops it when the positions are simply even. Every type that draws along the palette ramp follows the stops: `linear`, `radial` (with stops the colours keep their own order, the first at the centre, where otherwise the lightest is), `conic` (out to the half turn at half each position, then mirrored home), `swirl`, `grainy`, `rings`, `arch`, and the types that sort the palette by lightness (`silk`, `dunes`, `metal`, `sunburst`, `vignette`, `clouds`, `leak`, `holo`, `glow`), which give the k-th position to their k-th colour. Types that place colours as points or shapes (`mesh`, `aurora`, `liquid`, `orbs`, `ribbons`, `blobs`, `stripes`, `spot`) ignore them. `LE.grad` has the editing helpers: `stopsOf`, `colorAt`, `addStop`, `removeStop`, `moveStop`, `reverse`.

### Generated graphics (Waves & shapes)

An `svg` layer made by a generator carries its settings in `gen`, next to the drawn `svg`, so it reopens editable: `{ "kind": "gen", "type", "colors": [backdrop, …], "fill": "flat" | "gradient", "clear": bool, "seed", "p": { control: number }, "role": "bg" | "el" }`. `type` is one of `waves peaks steps blob blobscene blurblobs circles lowpoly lines contour squiggle dots burst`; `p` holds that generator's 3–4 controls (`LE.gen.types[i].controls`), clamped to their ranges. `role: "bg"` marks the page-sized, locked bottom layer used as the background. Readers without the generator draw the `svg` as any graphic; `LE.gen.svg(gen, w, h)` redraws it identically from the same `seed`.

## Backgrounds

| Form | Meaning |
|---|---|
| `"#FFF3E2"` | Solid colour. |
| `{ "type": "color", "color": "#FFF3E2" }` | Same, long form. |
| `{ "type": "gradient", "kind": "linear" \| "radial", "colors": [..], "angle": 90 }` | Gradient (2–8 colours). `{ "type": "linear" \| "radial", … }`, as fills write it, is read the same. |
| `{ "type": "gradient", "colors": [..], "spec": { "kind": "rich", "type": "aurora", … } }` | A rich gradient (see "Rich gradients" under Fills). `colors` / `angle` are its plain fallback. |
| `{ "type": "pattern", "id": "dots", "fg": "#E6DFF7", "bg": "#F5F1FF", "scale": 1 }` | Shorthand: a catalogue pattern, drawn crisp at the page size when opened. Also `type: "texture"`. |
| `{ "type": "color", "color": "#FFF6F3", "spec": { "kind": "motif", … } }` | An icon / emoji pattern (see "Motif patterns" under Fills). `color` is the colour shown behind it; the studio sets it to the pattern's `bg`. |
| `{ "type": "image", "src": …, "fit": "fill", … }` | Photo background. |

Photo background fields (all optional except `src`):

| Key | Range | Default | Notes |
|---|---|---|---|
| `color` | colour | `#ffffff` | Base under the photo. |
| `fit` | `fill` `fit` `stretch` `tile` | `fill` | **Friendly names.** `fill` covers the page (stored as legacy `cover`), `fit` shows the whole photo (`contain`), `stretch` distorts to the page (stored as legacy `fill`), `tile` repeats. `cover` and `contain` are also accepted. The studio writes the friendly names. |
| `crop` | `{x,y,w,h}` 0–1 | full | |
| `x`, `y` | −10…10 | 0 | Offset of the photo centre, as a fraction of page width / height. |
| `scale` | 0.05–50 | 1 | Zoom on top of the fit; not for `tile`. |
| `rotation` | degrees | 0 | |
| `flipX`, `flipY` | boolean | false | |
| `opacity` | 0–1 | 1 | |
| `blur` | 0–250 px | 0 | |
| `dim` | `{ color, amount 0–1 }` | none | |
| `adjust`, `filter` | as on images | none | |
| `tile` | `{ size 0.02–4, gap 0–1 }` | `{ 0.25, 0 }` | Fractions of the page width. |
| `spec` | object | none | The gradient / pattern / texture recipe the studio redraws on resize, or a motif pattern (`kind: "motif"`, with `type: "color"`). |
| `from` | `{ "layer": { … } }` | none | What the picture was made from, so the studio can edit it again (Edit map) or take it off the background as an element. Only two kinds of layer: an `image` layer with `geomap` or `model3d` and no `src` (the background's `src` is its picture; keys `id name x y w h rotation opacity flipX flipY mask radius geomap model3d`), or an `svg` / `icon` layer. Anything else is left out with a `background-from` warning and the background stays a plain picture. |

## Image sources

| `src` | What happens |
|---|---|
| `data:image/png;base64,…` (PNG, JPEG, WebP, GIF, AVIF, BMP) | Decoded and stored. One self-contained file. SVG data URIs are refused (use an `svg` layer). |
| `assets/beach.jpg` (relative path) | Read from the folder or zip that holds the file (`opts.resolve(path)`). Opened as a single file, the image is reported as missing and the frame stays empty. No `..`, `\`, `?`, `#` or leading `/`. |
| `https://…` | **Never fetched automatically.** The reader returns it in `remote` with its host; the studio asks once per site ("Download images?", with the buttons Download from example.com and Skip). Skipped images stay as empty photo slots. A download is cut off at 80 MB, sent with no cookies and no referrer, and is the only thing a design file ever asks the network for. Masks and effect maps are never fetched. `http:` and other schemes are refused. |
| 64 hex characters | An image already on this device (the studio's own asset id). |

Each image is ≤ 80 MB and must decode. Identical images are stored once (SHA-256). A picture is checked before it is decoded: its first bytes must match an allowed type (a JPEG named `.png` still opens, as a JPEG), and it may be at most 40,000 pixels on a side and 268,435,456 pixels in all.

## Collages

```json
{ "width": 1080, "height": 1350, "collage": { "layout": "r-2.3", "spacing": 14, "margin": 40, "radius": 18 },
  "layers": [ { "id": "photo-1", "type": "image", "slot": true }, … ] }
```

| Key | Range | Default | Notes |
|---|---|---|---|
| `layout` | layout id | best for the count | `r-2.3` = a row of 2 then a row of 3; `c-…` columns; `h-l-62` hero left at 62 % (also `r`, `t`, `b`); `m-2` mosaic with seed 2. |
| `template` | collage style id | none | A catalogue style (`assets/data/collages/index.json`). With no slot layers on the page, its slots and decorations are created. |
| `count` | 1–20 | none | Shorthand: how many empty cells to create when the page has no slot layers and the layout id does not say. |
| `spacing`, `margin` | px | 16 and 24 × (short side / 1080) | |
| `radius` | px | 0 | |
| `border` | `{ width, color }` | none | |
| `aspect` | `1:1` `4:5` `9:16` `16:9` `3:2` `2:3` `custom` | from the page | |
| `cells` | `[[x, y, w, h], …]` fractions of the content box | from `layout` | Authoritative geometry, ≤ 60. |
| `order` | slot ids | the slot layers in order | Cell *i* holds the image whose `slot.id` is `order[i]`. |

With only `layout` (or slot layers without positions), the reader lays the slots out; slot layers then need no `x`/`y`/`w`/`h`. With a `layout` like `r-2.3` and no slot layers, it creates `cell1…cellN`. The studio writes `cells` and `order` and the positions.

## Template variables

```json
"variables": [
  { "key": "name", "label": "Recipient name", "type": "text", "required": true, "sample": "Alex Morgan" },
  { "key": "price", "type": "number" },
  { "key": "photo", "label": "Photo", "type": "image" }
],
"values": { "name": "Alex Morgan", "price": 899 }
```

`key` starts with a letter or `_`, then letters, digits, `_ . -` (≤ 40); `name` is accepted for `key`. `type` is `text` (default), `number`, `date`, `image`, `colour` (`color` accepted), `url` or `boolean`. `sample` (an example), `default` (used when a value is empty) ≤ 2000; `required`. The list is optional: fields are also found from the layers. Stored in `meta.studio.variables`.

| Where | Field | Meaning |
|---|---|---|
| text | `{{key}}`, `{{key\|pipe:arg\|pipe}}` | Filled when drawn. Pipes: `upper`, `lower`, `title`, `number[:0–6]`, `currency:INR` (whole amounts without decimals), `date:long\|medium\|short\|iso\|year\|month\|day\|weekday`, `default:text`. `{{#}}` and `{{#total}}` are the row number and count. Unknown pipes are drawn as written and reported (`unknown-pipe`). |
| text | `overflow` | `shrink` (default for text with fields), `wrap` or `ellipsis`: what happens when the filled text is longer than the box. `minSize` is the shrink limit (40 % of `size`). `"fit": "shrink"` on text with fields means `overflow: "shrink"`. |
| any layer | `bind` | `{ "content": key }` fills a photo slot (image layer; the value is an image source) or a QR code (svg layer); `{ "color": key }` a text, shape or icon colour (hex); `{ "show": key }` shows the layer when a yes / no field is yes (`"!key"` inverts); `"fit": "cover" \| "contain"` for photos. `"bind": "photo"` is shorthand for `{ "content": "photo" }`; `"color": "{{brand}}"` or `"fill": "{{brand}}"` for `{ "color": "brand" }`. |
| document / page | `values` | `{ key: text \| number \| true/false }`. Top-level values fill every page; a page's own `values` win. The writer puts values shared by every page at the top. An image field's value is an image source like `src`. |
| page | `print` | `{ "paper", "w", "h", "dpi" }` in millimetres: the physical page, used by PDF export and print sheets. |

Filling never changes the layers: a template with values draws the values; without values it draws its `{{fields}}`. The full model, the bulk engine and the agent operations: `docs/VARIABLES.md`.

## The long form (what the studio writes)

- Keys in a fixed order; two-space indent; short lists and small flat objects on one line, so text diffs stay small.
- Layer key order: `id`, `name`, `type`, `x`, `y`, `w`, `h`, the common fields, then the type's own fields in the order of the tables above.
- Defaults are left out where the reader restores them: `name` equal to the id, `rotation 0`, `opacity 1`, normal blend, visible, unlocked, unflipped; text `Plus Jakarta Sans` / 700 / 48 / `#1C1917` / left / 1.2; empty `adjust`; full `crop` on an empty frame; shape fill `none`.
- `x y w h` are rounded to 0.01 px, fractions to 0.0001. Text `h` is always written.
- Photos carry `crop` always. Icons are written by asset id, never as inline SVG.
- Per-layer side data the studio keeps in `meta.studio` (`icons`, `qr`, `fx`, keyed by layer id) is written on the layer as `iconStyle`, `qr` and `fx`, and moved back on read.
- An applied recipe (`adjust.recipe` inside the studio) is written as `recipe` next to `adjust`.
- Background `fit` uses the friendly names.
- Images: `embed` writes data URIs (one self-contained file, the default in the studio); `paths` writes `assets/<readable-name>.<ext>` and returns the list of files for a folder or zip. Cut-out masks are written the same way, as `cutout.src`.
- Page ids are written from the page (`page.id`).
- Reading a long-form file and writing it again gives the same bytes.

## What the reader refuses

| Refused | Path points at |
|---|---|
| Not JSON, not an object, `format` missing or different, `version` missing or not 1 | `""`, `/format`, `/version` |
| Keys named `__proto__`, `constructor`, `prototype` anywhere | the key |
| Any string (except `svg` markup and `src`) containing HTML tags such as `<script`, `<img`, `<a`, `<svg`, or `javascript:` / `vbscript:` / `data:text/html` | the string |
| Unknown layer `type`, layers that are not objects, duplicate ids, bad ids | the layer / `type` / `id` |
| Wrong value types (`"x": "left-ish"`, `"opacity": "half"`, bad colours) | the field |
| `src` with `javascript:`, `http:`, `file:` or any other scheme; SVG data URIs; paths with `..` | `src` |
| `link` that is not `https://`, `http://`, `mailto:`, `tel:`, `#page-<id>` or one whole `{{field}}` (see Links) | `link` / `link/url` |
| SVG markup with script, event handlers, `foreignObject`, `javascript:`, DOCTYPE/ENTITY, or that the sanitiser cannot read; > 200 KB | `svg` |
| Unknown catalogue icons, unknown recipes, unknown collage styles | `icon` / `recipe` / `collage/template` |
| Files over 12 MB; more than 50 pages, 600 layers per page, 50 variables; nesting deeper than 40 | the list |
| Images that do not decode, unsupported image types, images over 80 MB | `src` |

Names and labels (layer, page, photo and design names, credit text) have control and direction characters and `<` `>` taken out when the file is read; layer text keeps what it says. A document or file from someone else never runs code and never loads anything by itself: scripts, event handlers and outside references in `svg` markup are removed, SVG is only ever drawn as a picture, and pictures from other sites wait for the ask above.

A refused file changes nothing in the studio. Errors are `{ "path": "/pages/0/layers/2/x", "message": "…" }`.

Warnings (the file still opens): `unknown-key`, `default-size`, `unknown-shape`, `unknown-icon` (a set that does not ship), `missing-image`, `shrink-needs-height`, `link-image`, `remote-failed`, `sanitised`, and the lint kinds below.

## Lint

`LE.design.lint(project)` → `[{ path, layer, kind, message }]`. Run after every read.

| Kind | When |
|---|---|
| `overflow` | Text taller than its box (4 % slack), or a word wider than the box. |
| `clipped` | A text box runs past the edge of the page. |
| `off-page` | A layer is completely outside the page. |
| `missing-image` | A photo's asset is not available. The command line keeps a relative path it cannot find in the file as written (it shows once the image is there) and reports it with `severity: "error"`. |
| `unknown-font` | A font family that does not ship with JustEdit. |
| `low-contrast` | Text colour against a solid page colour, a text highlight, or a solid rectangle fully behind it, under 3:1 (size ≥ 24) or 4.5:1. Over photos and gradients only with a renderer: `LE.design.lintRendered` (in the studio it uses the studio's renderer) draws each page once at low resolution without its text and judges the contrast reached over 80 % of the text box (20th percentile); plain `lint` accepts the same as an `opts.sample(pageIndex, box, layer) → [[r, g, b], …]` hook and otherwise skips them. |

## Fonts that ship

Sans: Inter, Poppins, Montserrat, DM Sans, Manrope, Space Grotesk, Outfit, Nunito, Work Sans, Rubik, Plus Jakarta Sans. Serif: Playfair Display, Lora, Merriweather, DM Serif Display (400), Cormorant Garamond, Libre Baskerville, Fraunces, EB Garamond, Instrument Serif (400). Display: Bebas Neue, Anton, Archivo Black, Abril Fatface, Righteous, Lobster, Bungee (all 400), Oswald, Syne. Handwriting: Dancing Script, Caveat, Kalam, Great Vibes, Sacramento, Pacifico, Satisfy, Allura, Shadows Into Light, Homemade Apple, Mr Dafoe, Alex Brush (400 unless listed with 700). Mono: JetBrains Mono, Space Mono, IBM Plex Mono. Most families have 400 and 700; a weight that does not exist uses the nearest.

## Recipes that ship

`cinematic-portrait soft-wedding golden-hour soft-skin crisp-headshot clean-product white-sweep ecommerce-export fresh-food moody-table vivid-landscape blue-hour misty-morning vintage-film warm-negative teal-orange instant-fade classic-bw noir silver-matte sepia-print feed-pop pastel-dream clean-scan whiteboard crisp-receipt`, plus recipes the person saved.

## Brand

`"brand"` at the top of a design names the brand it follows: a path to a brand file in the design's folder (`"brand": "brand.jebrand.json"`) or the brand inline (`"brand": { "name": …, "colors": [ … ], "fonts": { … } }`). It is plain data and is written back unchanged. Lint then also reports colours and fonts outside the brand, text that is hard to read on a brand colour, and logos that are too small or crowded, each with a fix an agent can apply. A path is read by the command line, the MCP server and CI; the studio checks an inline brand. Full description: `docs/FORMAT-BRAND.md`; schema: `schema/brand-1.json`. In a template link an inline brand travels without embedded logos.

## Template links (remix)

A design without its photos can travel in a link: `https://justedit.io/studio/#d=<payload>`. The part after `#` never reaches a server.

- `payload` = one tag letter + base64url (no padding) of the minified design JSON: `z` = deflate-raw (`CompressionStream`), `j` = plain JSON (browsers without compression; longer links). Same scheme as recipe links.
- Caps: payload ≤ 30,000 characters; decompressed ≤ 512 KB. Larger links are refused before anything is parsed.
- The link form carries layout, text, styles, shapes, icons by asset id, colour / gradient / pattern backgrounds, collage meta, variables and the `remix` credit, and **no bitmaps**: photos become empty slots that keep their frame, crop, mask, radius, border, look (`adjust`, `filter`, `recipe`) and label. Photo backgrounds and baked effects are left out (the share dialog says so).
- The decoded text goes through `LE.design.parse` with `link: true`: any `src` in a link is dropped, never fetched.
- Links never carry photos, notes to the assistant or brand notes (do and don't). The brand travels as colours and fonts only.
- Opening a link shows a "Shared template" sheet (name, pages, preview with empty slots, "Originally by …") with **Use this template** / **Cancel**. Using it adds a new design; the open one stays in Your designs. A damaged or oversized link shows a message and changes nothing.
- QR codes are offered for links up to 1,200 characters (denser codes do not scan reliably from a screen).

- The same payload opens read-only at `/embed/#d=<payload>`: a small viewer for a blog or docs page with an "Open in the studio to edit" button (`docs/EMBED.md`). The Share sheet copies the embed code.

Measured on the examples (link length, characters, Chromium deflate): hello-world 360, quote-card 686, collage 710, summer sale 810, YouTube thumbnail 820, sale banner 1,006, event invite 1,110, carousel (4 pages) 1,137, travel story 1,154, certificate 1,322.

## What a shared file leaves out

A design file or design pack can hold more than the page shows. When you download one, the save sheet shows a section called **What goes in this file**, only when it finds something:

| Row | Default |
|---|---|
| Photos you added but did not use (a design pack only) | left out |
| Earlier sizes of this design, kept so you can go back (a design pack only; `sizeHistory` and `meta.studio.anchor`) | left out |
| Where and when photos were taken, and the camera | removed from a copy of each photo; orientation and colour profile stay, and the photo looks the same |
| Notes to your assistant (`notes`) | included |
| The file names of your photos | replaced by `photo-1.jpg`, `photo-2.png` and so on |

**Change what is included** opens the tick boxes; **Include everything** ticks them all. A photo whose type cannot be rewritten (GIF, AVIF, BMP) goes as it is, and the sheet says "Use Photo privacy on it first". Hidden pages, hidden layers and covered parts stay in an editable file, and the sheet says the person you send it to can show them again; **Apply covers first** burns the covers in and **Send a picture instead** exports an image. A design with nothing private in it saves exactly as before, and the sheet shows nothing extra. The open design is never changed: the cleaning is done on a copy.

On the command line, `justedit convert --clean` does the same and `--keep-all` keeps everything (`docs/AGENT-CLI.md`). `justedit inspect <file>` and the MCP tool `file_inspect` show what a file holds, and what it would load, before anything is opened.

## API

```js
LE.design.parseLayer(shorthandLayer, { width, height, background?, assets? }, { resolve?, link? })
  → Promise<parse result + { layer }>   // one layer; every path is relative to the layer ("/x", "/src")
LE.design.layerToLong(layer, { width, height, assets, studio })   → the long form of one studio layer (images by id)
LE.design.lintRendered(project, { render?(page, scale) → Promise<canvas> }) → Promise<warnings[]>   // lint + contrast over photos and gradients
LE.design.parse(textOrObject, { resolve?(path) → Blob|Promise<Blob>, link?: boolean, assets?: { id: meta } })
  → Promise<{ ok, project, assets: { id: Blob }, remote: [{ url, host, refs }], regenerate: [pageIndex], errors: [{ path, message }], warnings: [{ path, layer?, kind, message }] }>
LE.design.stringify(project, { images: 'embed' | 'paths' | 'ids' | 'none', dataUris?, minify?, remix? })
  → { text, assets: [{ id, path, name, type, bytes }], dropped, missing }
LE.design.exportText(project, { images = 'embed', blobs? }) → Promise<{ text, assets, bytes, missing, dropped }>
LE.design.lint(project, { measure? }) → warnings[]
LE.design.fetchRemote(result, [hosts]) → Promise<result>   // only after the person agreed
LE.design.toLink(project, { by?, base?, compress? }) → Promise<{ url, payload, length, chars, json, fits, compressed, qr, dropped }>
LE.design.fromLink(urlOrHash) → Promise<parse result>
LE.design.openShare(ctx), LE.design.saveDialog(ctx), LE.design.importText(ctx, text, { name, resolve })   // studio UI
```

## Ten examples

| File | Shows |
|---|---|
| `hello-world` | The smallest useful file. |
| `summer-sale-post` | Shapes past the page edge, icon, text highlight pill. |
| `travel-story` | 9:16 story, gradient background, photo slot with border, shadow and `recipe`. |
| `quote-card` | `fit: "shrink"` on a fixed box. |
| `sale-banner` | Pattern background shorthand, rounded-rectangle button. |
| `youtube-thumbnail` | Photo slot, gradient-fill shape, outlined text, rotation, `fit: "shrink"`. |
| `photo-collage` | `collage.layout` with five slots laid out by the reader. |
| `tips-carousel` | Four pages with page ids. |
| `event-invite` | Script and serif type, outline frames, icons with text. |
| `certificate` | `variables` and `{{name}}`, signature, seal. |
