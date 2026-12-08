# Quick makers

A maker is a small guided form (a few words, a photo or two, a style) that produces a finished design made of ordinary, editable layers. It never produces a flat picture. Every made page records the form values in `doc.maker`, so "Edit details" can reopen the form, and an agent can write a design by writing only that block.

Files:

| File | What |
|---|---|
| `assets/js/le-makers.js` | `LE.makers`: registry, validation, layout helpers (`env`), build pipeline, quality checks. Pure: no studio dependency. |
| `assets/js/makers/<id>.js` | One maker per file, loaded lazily by `LE.makers.ready()`. List the file in `FILES` at the top of `le-makers.js`. |
| `assets/js/le-studio-makers.js`, `assets/css/studio-makers.css` | Gallery (Apps → Make, start screen), form sheet with live preview, Edit details, `?make=` links. |
| `tests/makers.test.js` | Builds every maker × style × size × {sample, minimal, worst} and checks the results. New makers are covered automatically. |

## Add a maker in about 40 lines

```js
/* assets/js/makers/badge.js */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  LE.makers.register({
    id: 'badge', name: 'Name badge', category: 'Events', summary: 'A name and a role, ready to print.',
    keywords: ['badge', 'name tag', 'conference'],
    // sizes: omit for square, portrait (4:5) and story (9:16), or pass ids / { id, name, w, h }
    inputs: [
      { key: 'name', label: 'Name', type: 'text', required: true, max: 40, placeholder: 'Ada Lovelace' },
      { key: 'role', label: 'Role', type: 'text', max: 60 },
      { key: 'photo', label: 'Photo', type: 'photo' }
    ],
    styles: [{ id: 'clean', name: 'Clean' }, { id: 'dark', name: 'Dark' }, { id: 'bold', name: 'Bold' }, { id: 'soft', name: 'Soft' }],
    sample: { values: { name: 'Ada Lovelace', role: 'Analyst', photo: 'sample:people-03' } },
    build: function (v, env) {
      var dark = env.style === 'dark';
      var bg = dark ? '#141318' : '#FFFFFF', ink = env.color.readable(bg, ['#16131C']);
      var page = env.page(bg), M = 96, L = [];
      var y = env.tall ? 240 : 120;
      if (v.photo) { L.push(env.photo({ id: 'photo', src: v.photo, x: (env.W - 360) / 2, y: y, w: 360, h: 360, mask: 'ellipse', label: 'Your photo' })); y += 420; }
      var name = env.text({ id: 'name', name: 'Name', text: v.name, x: M, y: y, w: env.W - 2 * M, h: 300,
        font: 'Fraunces', weight: 700, size: 120, min: 40, align: 'center', balance: true, color: ink });
      L.push(name);
      if (v.role) L.push(env.text({ id: 'role', name: 'Role', text: v.role, x: M, y: name.y + name.h + 24, w: env.W - 2 * M,
        font: 'Inter', weight: 700, size: 34, min: 20, maxLines: 2, uppercase: true, tracking: 0.12, align: 'center', color: ink }));
      env.place(L, { x: 0, y: 120, w: env.W, h: env.H - 240 }, 'middle');
      page.layers = L;
      return { name: 'Badge — ' + v.name, pages: [page] };
    }
  });
})();
```

Then add `'badge'` to `FILES` in `le-makers.js`, run `node tests/run.js makers`, and look at your contact sheet (below).

## The definition

| Field | Meaning |
|---|---|
| `id` | `^[a-z][a-z0-9-]{1,39}$`. Also the file name and the `?make=` id. |
| `name`, `category`, `summary`, `keywords` | Gallery card, category chips and search. Categories in use: Social, Business, Life, Photo, Print, Events. Keywords are generic words, not brand names. |
| `sizes` | `[{ id, name, w, h, print }]` or ids from `LE.makers.SIZES` (`square` 1080×1080, `portrait` 1080×1350, `story` 1080×1920) or paper ids from `LE.makers.PAPER` (see Print below). First is the default. At most five, with short names: the size buttons share one row at 360 px. |
| `maxPages` | Most pages one build may return (default 8, at most 50, the project's page limit). Multi-page makes land as consecutive pages; Edit details on any of them remakes the whole run (see Multi-page makers). |
| `inputs` | `{ key, label, type, required, max, placeholder, options, default, hint }`. See types below. |
| `styles` | `[{ id, name, hint, group }]`. First is the default. Social makers: 4–6 genuinely different looks. Print and identity makers: 30 or more (see "Luxury looks"). `hint` is one line shown as the card's tooltip. `group` (optional, a short word): `'luxury'` puts the style in the picker's **Luxury** section, shown first and never folded; any other word (`'essentials'`, `'seasonal'`, …) makes a fold of that name; no group lands in "More styles". Never rename a shipped style id: saved documents carry it. |
| `sample.values` | What the gallery card and a fresh form show. Use `sample:<name>` photo ids from `assets/photos/collage/`, or `stock:<category>` (and `stock:<category>#<n>`, or `.<n>`, for the n-th) for the generated stock library through `LE.stockLocal` (categories as in the stock manifest); both are ingested into the design when the person makes it. Without the stock library a `stock:` id falls back to a bundled photo of a similar subject. |
| `build(values, env)` | Returns `{ name, pages: [sceneDoc] }`. Synchronous and deterministic. `values` are validated and cleaned; empty required text arrives as its placeholder; `default`s are filled in. |

Input types and what `validate` accepts:

| type | Value | Limits |
|---|---|---|
| `text` | string, one line (newlines become spaces) | `max` (default 80); optional `pattern` (a RegExp source string the whole value must match), `patternHint` (the error shown when it does not) and `worst` (a valid longest example that `cases()` uses instead of filler text) |
| `longtext` | string, newlines kept | `max` (default 600), `maxLines` (default 12) |
| `photo` | asset id `^[\w:.-]{1,80}$` | |
| `photos` | array of asset ids | `max` (default 4) |
| `color` | `#RRGGBB` | |
| `choice` | one of `options` (`'a'` or `{ id, name }`) | |
| `date` | `YYYY-MM-DD`, a real calendar date | `today: true` stores today's date when left empty at make time |
| `number` | number (or numeric string) | `min`, `max`, `step` |
| `list` | array of strings, or with `columns: ['Item','Value']` array of string arrays | `max` rows (default 15), `cellMax` (default 48) |
| `toggle` | boolean | |
| `table` | rows of cells for `columns: [{ key, label, max, aliases, worst }]`; arrays of rows, or the packed form below | `max` rows (default 300); every cell ≤ its column's `max`; all text ≤ 80,000 characters |

Unknown keys, wrong types and over-long values are errors. Script-like text is valid: it is only ever drawn as text on a canvas or set as `.value`/`.textContent`, never as markup.

### Guided form and full form

Every maker's form has two modes, generated from its inputs (`le-studio-makers.js`, nothing per maker):

- **Guided** (`wizard`): a start screen (the preview is already a finished design; *Guide me* or *Show all fields*),
  then at most five question screens (one question each, big fields, Back · Skip · Next, a progress bar, *Skip to the
  look*), then **Pick a look**: the style picker (Your brand first) and the size, and Make it. Enter goes to the next
  question; Next checks that screen's answers.
- **Full** (`full`): the essentials open, then the look and size, then two folds: **More details** (common) and **More
  options** (advanced). Inputs the business does not need are hidden behind one button.

The mode is switchable in the header and remembered per maker (`localStorage` `le-makers-mode`: `{ <id>: 'wizard' |
'full', '*': last choice }`). A first visit starts with the guided start screen; the last choice carries over to makers
not opened yet; Edit details and `&v=` links open the full form; `beautify`, `photobooth` and `recap` (camera, paste,
photo piles) open full by default (`M.fullFirst`). A maker's own `ui` extras live in the full form. The tests' harness
seeds `{"*":"full"}`; `tests/makers-wizard.test.js` covers the guided form.

Input metadata (all optional): `priority` (`'essential' | 'common' | 'advanced'`), `ask` (the guided question) and `step`
(inputs with the same step share a screen; a `number` input uses `wizardStep`, since its `step` is its increment). The
14 most-used makers carry theirs in `INPUT_META` in `le-makers.js` (so their files stay untouched); a value on the input
wins. Without metadata: required inputs and the first four text fields are essential, and so is a leading choice,
photo, list or table; photos, colours, lists, tables and dates are common; inputs in a maker `fold`, and the rest, are
advanced; an inferred maker's guided form also asks for its first photo. `LE.makers.inputMeta(def, { needs })` and
`LE.makers.wizardPlan(def, { meta })` are pure. `needs` is `LE.profile.needs(key, { maker, input, type, label, priority })`
→ `'required'` (made essential), `'suggested'` (at least common) or `'hidden'` (left out of both modes unless required;
a hidden field still holding the sample is emptied).

Prefill, in order: the business profile (`forMaker`), then the person's last values for this maker (`LE.profile.recent(
'maker:<id>')` / `remember`, else `localStorage` `le-makers-recent`; typed words only, never photos, sample values or
profile values), then the sample. Fields are tagged *From your business profile*, *From last time* or *Sample*; sample
text is selected on focus so typing replaces it; *Clear the sample* (or *Start empty*) empties them in one tap. Skipping
everything makes the full sample design. Business makers show `LE.profile.mountSwitcher(host)` in the header when the
profile offers it. Help ids are in `assets/data/help/makers-wizard.json`; folds carry `data-le-fold-desc` and
`data-le-fold-preview`. Public: `LEStudioMakers.mode(m?)`, `.step(i?)`, `.next()`, and `open(id, { mode })`.

### Form extras (`ui`)

A definition may add `ui(form, api)`: studio-only extras for the form (a camera, paste and drop, sorting by capture date). It is called once when the form opens, after the fields are drawn, and may return a cleanup function, which runs when the form closes for any reason (Cancel, ×, Escape, the backdrop, or Make). `form` is the open form (`values`, `style`, `size`, `node`, `form`, `c` the studio). `api.refresh()` redraws the fields from `form.values` and the preview; `api.schedule()` redraws only the preview; `api.make()` makes the design (resolves to the first page, or null). Put your own elements before `form.form` (inside `.mk-body`) so `refresh()` keeps them. `build` never sees any of this: whatever `ui` decides must end up in `values`, so it is in `doc.maker` and an agent can write it.

## The style picker

The form shows styles as a gallery of real thumbnails (`stylePicker` in `assets/js/le-studio-makers.js`, CSS in
`assets/css/studio-makers.css`). Each card is the maker's own `build` with the person's current values, at the chosen size,
rendered at thumbnail size with `renderPage`. Cards are drawn only when on screen (IntersectionObserver), one at a time,
cached by maker, style, size and values (up to 360 pictures), and redrawn 650 ms after the values change. The section
order: `group: 'luxury'` first (open), then one `<details class="le-fold" data-le-fold="mk-styles-<maker>-<group>">` per
other group and a "More styles" fold for the rest; the fold holding the chosen style opens. With 8 styles or fewer there
are no folds. A new size redraws the cards in that shape. Nothing a maker does is needed for this beyond `group` and
`hint`; it works for every maker.

Help ids: each gallery card carries `data-le-help="maker-<id>"`; the picker `maker-style-picker`, its Luxury heading `maker-looks-luxury`, and each style card `mk-style-<maker>-<style>`. Any other plain field on a style (strings, numbers, booleans) is kept by `register`.

### Card pictures and loading (speed, round 7b)

The makers gallery, the "Quick makers" view and the start screen's row draw each card from a ready-made picture,
`assets/img/makers/<id>.webp` (the maker's sample at its portrait size, 360 px on the long edge), and the row takes the
makers' names from the same map, `THUMBS` in `assets/js/le-studio-makers.js` (id -> [picture hash, name, source hash]). So
the start screen downloads no maker code, no fonts and no sample photos. A maker missing from the map, or a picture that
fails to load, is drawn live as before. The start screen's search reads the makers' names, summaries and keywords from
`assets/data/makers-index.json` (about 4 KB gzip), so typing downloads no maker either. **After adding a maker or changing a
maker's file (or a helper file it reads), run `node scripts/maker-thumbs.js`** (or `--only=id,id`); it rewrites the
pictures, the map and the index. `tests/makers.test.js` fails until you do: it checks the names, the index, and the source
hash (sha1 of the maker's file and its helpers', `scripts/maker-src.js`) against the files on disk.

`LE.makers.ready(ids)` loads only those makers and the files each one reads (`DEPS` in `le-makers.js`: the print kit
`M.kit`, the luxury looks `M.luxe`, the RSVP kit `M.rsvp`, and the style pack `M.lux`, which lives in `flyer.js`), so one
maker builds exactly as it does with all of them loaded. `ready()` with no argument still loads every maker (the gallery,
deep links, agents). Opening a card, `build(id)`, a design file's maker page and Edit details load only the maker they need.
**A maker that starts reading a helper must add it to `DEPS`**: `tests/makers.test.js` reads the makers' code for those
helpers, and loads each maker alone in a fresh page and compares every style with the build made after all have loaded.
Write the entries for your styles in your agent's file under `assets/data/help/` (the print and identity set is in
`makers1.json`).

## Luxury looks (print and identity set)

`assets/js/makers/luxe.js` (listed in `FILES`, registers nothing; publishes `LE.makers.luxe` and then runs
`LE.makers.luxeWait`) holds a shared vocabulary of 30 looks and an ornament library. Certificate, business card, ID badge,
letterhead, loyalty card, voucher and ticket each keep their own styles (`group: 'essentials'`, ids and drawing unchanged,
the first still the default) and add:

- ten luxury looks (`group: 'luxury'`): `noir-gilt`, `private-bank`, `engraved-ivory`, `emerald-salon`, `bordeaux-reserve`,
  `champagne`, `marble-atelier`, `midnight-sapphire`, `atelier-blanc`, `heritage-crest`;
- twenty established looks: `corporate`, `scandi`, `deco`, `swiss`, `editorial`, `eco`, `retro`, `tech`, `pastel`, `mono`,
  `botanical`, `zen`, `geometric`, `navy`, `letterpress`, `coastal`, `terracotta`, `varsity`, `kraft`, `neon` (a look a maker
  already has under the same id is not repeated).

`X.styles(own)` builds that list; a maker's `build` sends any id that is not its own to its `buildLook(v, env, K, X, look)`.
A look is plain data (`X.LOOKS[id]`: `title`, `hint`, `bg`/`bg2`, `ink`, `muted`, `accent`, `foil`, `head`/`name`/`body`/`small`
fonts and weights, `caps`, `track`, `orn`, `left`, `airy`, `grain`). Helpers:

| Helper | Notes |
|---|---|
| `X.ornament(env, look, trim, bleed, u, { P, acc, ink, bg, compact, sparse, pw, ph })` | The look's border and decoration as one SVG layer named "Border": engraved frames with corner scrolls, guilloché bands and rosettes, Art Deco steps and fans, laurels, marble veins, Swiss grid, sprigs, Bauhaus shapes, ensō and more. Edge-to-edge parts run into the bleed. `compact` for cards, `sparse` for pages people write on. `X.INNER[orn]` is how far (in `u`) the border reaches in. |
| `X.Art(w, h, rnd)` | The drawing behind it: `frame`, `rule`, `divider`, `lozenge`, `filigree`, `deco`, `fan`, `sunburst`, `waves`, `waveFrame`, `rosette`, `laurel`, `meander`, `pinstripes`, `hatch`, `marble`, `grain`, `sprig`, `shield`, `ring`, `seal`, `geo`, `blob`, `grid`, `halftone`, `enso`; `markup()`; `X.layer(env, art, id, name)`. |
| `X.foilFill(C, foil, bg)` | A metallic text fill (`gold`, `rose`, `silver`, `champagne`, `bronze`, `copper`, `platinum`) with every stop pushed to 4.6:1 on `bg`, because `check()` cannot measure gradients. Ornament paints take a foil name and become one gradient across the whole page. |
| `X.under(C, look)` | The colour text must read against (the darker or lighter end of a gradient ground). |

Rules the looks follow: text colours come from `C.ensure`/`C.readable` against `X.under`, so worst-case values and a
custom accent stay at 4.5:1; dark looks print a letterhead's band on light paper (letters are written on paper); QR codes
always sit on a white tile; no real brand names, crests or trademarks (the crest carries the issuer's own initials).

## The `env` helpers

Geometry: `env.W`, `env.H`, `env.k` (min side / 1080), `env.square`, `env.portrait`, `env.tall` (9:16), `env.style`, `env.size`, `env.today`, `env.type` (a scale: `display h1 h2 h3 body small caption`), `env.random()` (seeded by maker, style, size and values), `env.seed`.

Layers (each returns a plain layer object; push them into `page.layers`, back to front):

| Helper | Notes |
|---|---|
| `env.page(bg)` | `bg` is a colour or a background object (`{ type: 'gradient', kind, angle, colors }`). |
| `env.text(spec)` | Fits text into `{ x, y, w, h }`: shrinks from `size` to `min`, wraps exactly like `LE.Scene`, never breaks a word unless it must, respects `maxLines`, `balance: true` evens the lines (narrows the box), `valign: top|middle|bottom`. Also `font weight italic color align lineHeight tracking (em) uppercase background stroke shadow rotation opacity`. The layer's `h` is the measured height, so `l.y + l.h` is where the next thing goes. Text the font cannot draw (non-Latin scripts) switches to a shipped family whose stack ends in the system font. |
| `env.fit(spec)` | The same measurement without making a layer: `{ size, lines, lineCount, width, textWidth, height, font }`. |
| `env.rect(spec)` | `radius` makes a rounded rectangle. `fill` is a colour or a fill object (`linear`/`radial` with `colors`, `angle`). |
| `env.ellipse`, `env.star`, `env.shape(id, spec)`, `env.line(spec)` | `line`: `{ x, y, w, width, color, dash }`. Shape ids from `LE.assets.shapes()` (`speech-round`, `burst`, `heart`, …). |
| `env.photo(spec)` | Always a replaceable slot (`slot: { id, label }`). With `src` it is cover-cropped (`focus: { x, y }`); without, a labelled empty slot. `mask: 'ellipse'`, `maskPath` (SVG path in layer coordinates), `radius`, `border`, and the look as data: `adjust`, `filter`. |
| `env.svg(spec)` | Inline, sanitised SVG markup (`markup`). Good for decorations that would otherwise be dozens of layers (bars, perforations, star ratings). |
| `env.icon(assetId, spec)` | An icon (`lucide:sun`); the set is loaded automatically. |
| `env.qr(text, spec)` | A QR code as an SVG layer (`color`, `background`, `level`). The encoder loads automatically. |

Colour (`env.color`): `contrast(a, b)`, `readable(bg, [candidates])` (first candidate that reaches 4.5:1, else ink or white), `ensure(fg, bg, ratio)` (same hue pushed until it reads), `tint`, `shade`, `mix`, `over` (translucent over opaque), `rgba(c, a)`, `hsl`, `luminance`, `isDark`, `hex`. Also `env.colorName(hex)` ("Sage", "Rust"), `env.palette(photoId, n)` (on-device extraction via `LE.palette`, dark to light, or `null` without the image), `env.gradient(id)`, `env.colorSet(id)`.

Layout: `env.box`, `env.inset(box, t, r, b, l)`, `env.centre(w, h, box)`, `env.grid(box, n, cols, gap)`, `env.split(box, [weights], gap, vertical)`, `env.place(layers, box, valign)` (moves a stacked block as one; returns its height).

Dates (`env.date`): `parse`, `iso`, `format(date, 'D MMMM YYYY')` (tokens `YYYY YY MMMM MMM MM M DD D dddd ddd`, `[literal]`), `diff(a, b)` → `{ years, months, days, totalMonths, totalWeeks, totalDays, sign }` with month-end clamping (31 Jan + 1 month = 28/29 Feb), `describe(a, b)` → "2 years, 3 months", `addMonths`, `daysIn`, `leap`, `today`.

`env.warn(kind, message, layer)` adds to the build's warnings. A warning of kind `input` with `layer` set to an input key shows as a note under that field in the form (the invitation uses it for "this link is long", the Wi-Fi sign for a password of the wrong length).

`env.page(bg, own)` gives a page its own size: `{ w, h }` in px, optionally with `print` (`{ paper, w, h, dpi }`, mm), or `{ paper: 'a4' }` for a size from `LE.makers.PAPER` (300 dpi px and a real `doc.print`). Without it a page takes the chosen size, and `doc.print` when the chosen size is a paper size. For cut marks on such a page pass `page: { w, h }` to `env.print.cutMarks`.

### Multi-page makers

`build` may return up to `maxPages` pages (the event kit returns an invitation, a story, a banner and name-tag sheets; a catalogue up to 50). The first page must have the chosen size (the tests check it); the others may use `env.page(bg, own)`. In the studio (one mechanism for every maker, `place` in `le-studio-makers.js`):

- A new make goes on the current page when it is empty, else on new pages after the run the current page belongs to. The first page is shown.
- The pages share one `doc.maker`. Edit details on any of them remakes the whole run (neighbouring pages with the same id, style, size and values, so hand edits elsewhere and page moves around it do not break it), growing or shrinking it to fit. The page being looked at stays in view.
- Studio history is per page, so the page in view is replaced through history and the rest of the run in the project; one undo (or redo) on that page swaps the whole run back. Switching page ends that link, like any page history.
- The form preview shows the pages side by side with an "N pages" note; past 6 pages only the first 6 are drawn.

### QR codes

Use `env.qr(text, { quiet: 4, color: '#111111', background: '#FFFFFF', level: 'M' })`: dark on light only, the standard four-module quiet zone, and put it on a white tile when the page is dark. Keep it at least about a quarter of the page width so it scans from a phone screen and from print. Build the payload in a pure function the maker exposes (`LE.makers.payPayload`, `LE.makers.wifiPayload`) so tests can assert it exactly; `tests/makers.test.js` also reads every code back from the rendered page with a decoder vendored for tests (`tests/lib/jsqr.js`, shared with the PDF office tests). Never fetch anything for a code and never invent its contents: without the person's ID or link, draw an empty, labelled code box.

## The pipeline and the public API

```
LE.makers.register(def)
LE.makers.ready()                       → Promise<list>   (loads the maker files)
LE.makers.list() / get(id)
LE.makers.validate(id, values)          → { ok, errors: [{ key, message, required? }], values (cleaned) }
LE.makers.build(id, values, { size, style, images: { assetId: canvas }, today })
                                        → Promise<{ name, pages, warnings }>
LE.makers.check(page)                   → [{ layer, kind: overflow|offpage|contrast|font, message }]
LE.makers.renderPage(page, { images, maxEdge })  → Promise<canvas>
LE.makers.cases(id, photoIds)           → { sample, minimal, worst }   (QA fixtures)
LE.makers.signature(layers), encodeValues(values), decodeValues(id, b64)
```

`build` runs your `build` once, sees which fonts, icon sets or the QR encoder it touched, loads them, and runs it again so measurement uses the real fonts. Keep `build` free of side effects. `images` lets photo layers be cover-cropped and palettes be extracted; the studio passes the photos it holds.

## `doc.maker`

Every page a maker builds carries:

```json
"maker": {
  "v": 1,
  "id": "quote",
  "style": "editorial",
  "size": "square",
  "values": { "quote": "Not all those who wander are lost.", "author": "J. R. R. Tolkien", "photo": "a1b2c3" },
  "sig": "k3x9q1"
}
```

- `values` are the person's values (not placeholders): plain strings, numbers, booleans, and arrays of those (one level of nesting for list rows), at most 40 keys, strings at most 2000 characters, photos as asset ids. Sanitised by `LE.Scene.makerOf` on load, undo/redo and `.jepack` import.
- `sig` fingerprints what the person sees (geometry, text, sources, colours). If the layers no longer match it, Edit details warns that remaking replaces the hand edits. Remaking is one undo step.
- An agent can author a page by writing just `{ "maker": { "id", "style", "size", "values" } }` and building it with `LE.makers.build`.

Deep link: `/studio/?make=<id>` opens the form; `&style=`, `&size=` pick the look; `&v=<base64url JSON>` prefills values and is validated strictly (anything wrong and the form starts from the sample, with a message).

## Quality bar

Every style must look like a good designer made it, at phone size, with short and long inputs, with and without a photo, in every size.

- Text never overflows or collides. Size boxes from the space left, use `env.text` with a sensible `min`, and stack with `l.y + l.h`. Long inputs shrink; they never spill.
- Contrast is at least 4.5:1 against any solid colour behind text (`LE.makers.check` measures it). Over photos use a scrim that is darkest where the words sit.
- Only the 44 shipped families. Pick weights the family has (most have 400 and 700).
- Stories keep about 220 px clear at the top and 280 px at the bottom for app chrome.
- Without a photo, a style either leaves a labelled slot where the photo is the point, or composes without it where it is optional. Never a big grey hole in the middle of a text card.
- No look-alikes of real brands' apps, packaging or logos. Decorative barcodes are not scannable codes.
- Look at it. Run the contact sheet and read the image:

```bash
node <scratch>/mk-sheet.js <makerId>          # sample / minimal / worst per size, every style
node <scratch>/mk-sheet.js <makerId> sample   # bigger tiles
```

(The script used for the first six makers renders `LE.makers.cases()` through `LE.makers.renderPage` and prints every `check()` problem; copy it from the wave 2M report or write the same 60 lines.)

## Style pack (`LE.makers.lux`): 30+ looks

The flyer, CV, greeting card, event kit, invitation with QR, Wi-Fi sign, labels and calendar each offer 30 or more
looks: their own original styles first (the first stays the default, every old id draws exactly as before), then ten
luxury looks flagged `group: 'luxury'` (`maison`, `grandhotel`, `members`, `horloger`, `degustation`, `emerald`,
`atelier`, `noir`, `riviera`, `heritage`), then established styles (`swiss`, `scandi`, `corporate`, `deco`, `botanical`,
`retro`, `magazine`, `brutalist`, `candy`, `nocturne`, `mono`, `pastel`, `letterpress`, `bauhaus`, `aurora`,
`terracotta`, `coastal`, `neon`, `japandi`, `varsity`, `retail`, `natural`, `classic`), each maker choosing the ones that
suit it.

A look is plain data in `LE.makers.lux.THEMES` (palette, type pairing, frame, divider, pattern, photo treatment, button
style). The pack is defined in `flyer.js`; it also draws the shared pieces as single SVG layers: `frame` (hair, double,
thick, engraved, Art Deco, corners, notched), `divider` (rule, diamond, flourish, fan, star, dots, waves, leaf, bar),
`pattern` (guilloché rosette, sunburst rays, pinstripe, leaf sprigs, rainbow arcs, arches, Bauhaus shapes, soft glows),
`crest` (laurel), `monogram`, `photo` (arch, oval, circle, inset with a hairline ring) and `button`. `styles(own, std,
names)` builds a maker's styles array; `theme(id, color, accent)` returns a look with contrast-checked inks (`inkC`,
`mutedC`, `accC`, `accText`).

Maker files load in any order, so a maker that calls `LE.makers.lux` while registering waits for it:
`if (LE.makers.lux) register(); else (LE.makers.luxWait = LE.makers.luxWait || []).push(register);` (flyer.js drains the
queue). CV looks stay one column in reading order with real text, so applicant tracking systems read them; dark looks
become a header band over white paper. `tests/makers.test.js` builds every look × size × case and checks the counts,
the luxury ten and the CV reading order.

## Styled sets (30+ styles)

`catalogue`, `review`, `quote`, `linkcard`, `receipt`, `payposter` and `milestone` each offer 30 styles: their original
looks first (ids unchanged), then ten luxury looks (`group: 'luxury'`: refined serif pairings, fine rules, deep or ivory
tones, generous margins, in the manner of couture, fine jewellery, private banking and five-star hospitality) and the
well-known everyday styles (clean shop, marketplace, bold sale, Swiss, editorial, dark, retro, brutalist, playful…).

Each set is a table of themes (`SET` in the maker file: colours, font pairs, frame, ornament, layout id) over a few
layouts written once (centred, flush left, photo split, full photo, card, type poster, gallery mat, seal, calendar…), so
a new look is usually one table row. The original looks keep their own code path (`classic`), so their output is
unchanged. The catalogue's styled looks add fields to its `LOOKS` table: card `mode` (`tile`, `lux`, `boxed`), photo
tile colour and ratio, columns and rows per page, cover (`lux`, `split`, `type`) and section heads (`lux`, `index`,
`band`, `highlight`). Help text for every style is in `assets/data/help/makers3.json` under `mk-style-<maker>-<style>`.
Sample photos use the generated stock library (`stock:<category>` or `stock:<category>.<n>`), except the quote's.

## Print

Print makers (category `Print`) lay out real paper at 300 dpi. Seven exist: `calendar`, `chart`, `labels`, `stickers`, `photobook`, `zine`, `catalogue`.

### Paper sizes and `doc.print`

| id | Paper | Pixels |
|---|---|---|
| `a4` / `a4-landscape` | 210 × 297 mm | 2480 × 3508 |
| `a5` / `a5-landscape` | 148 × 210 mm | 1748 × 2480 |
| `letter` / `letter-landscape` | 8.5 × 11 in | 2550 × 3300 |
| `photo-4x6` | 4 × 6 in | 1200 × 1800 |
| `square-20` | 20 × 20 cm | 2362 × 2362 |

300 dpi is the ceiling on purpose: A4 landscape (3508 px, 8.7 MP) is under the smallest device canvas the studio plans for (4096 px edge on older phones, 16.7 MP on iOS), so print pages always render and export at 1×. A3 at 300 dpi (4961 px) would not, so it is not offered.

A page built at a paper size carries page meta, sanitised by `LE.Scene.printOf` and kept through undo, redo and `.jepack` (wired exactly like `doc.maker`):

```json
"print": { "v": 1, "paper": "a4", "w": 210, "h": 297, "dpi": 300 }
```

`w`/`h` are millimetres. PDF export (Download → PDF, and the Print action next to it) makes each page `w × h` mm in points (A4 = 595.28 × 841.89 pt) with the image at 100%. If the page was resized since, its pixels are mapped at `dpi`; pages without `print` keep the old 96 dpi (0.75 pt a pixel). Mixed designs get mixed page sizes. `LEStudioExport.print.pageSize(doc)` returns the size in points.

### `env.print`

| Helper | Notes |
|---|---|
| `paper`, `dpi` | The size's `print` meta (or null) and its dpi (300). |
| `mm(n)`, `inch(n)`, `pt(n)` | Physical units to pixels. |
| `safe(mm = 10)` | The page inside a margin home printers reach. |
| `sheet(area, { cols, rows, w, h, gx, gy })` | Cells (`{ x, y, w, h, row, col, i }`) tiled N-up with gutters; with `w`/`h` the grid keeps that cell size and is centred. |
| `labels(count)` | A generic label grid for this paper as cells (`LE.makers.labelGrid(paper, count)`): 8 (2×4), 14 (2×7), 21 (3×7), 24 (3×8), 30 (3×10), 65 (5×13), in A4 and Letter dimensions. No brands or product codes. |
| `cutMarks({ cells, marks, lines, outlines, folds, cuts, holes, color, width, len, gap, name })` | Guides as ordinary layers in one group named "Cut marks" (or `name`): crop ticks in the margin at every distinct cell edge (sides without room are skipped), dashed cut lines, dashed outlines (`rect`/`ellipse`), dashed fold lines, a solid cut, punch-hole circles. Put it first in `page.layers` (under the design), or last for marks that must show on top (punch holes). The person hides or deletes the group in Layers; makers offer a toggle. |
| `group(name, layers, id)` | Any layers under a named group layer. Returns members + group (the group goes after its members, as `LE.Scene` stores it). |
| `zine(W, H)`, `placeIn(layers, panel)` | The 8-page mini-zine imposition (front bottom right; 2–5 along the top, turned 180°; 6, 7, back along the bottom) and a mover that draws a panel's layers onto the sheet, turning them when the panel is turned. Also `LE.makers.print.zine`. |
| `theme(id, accent)` | Shared print looks `clean`, `friendly`, `pastel`, `bold`, `ink` (ink saver: no filled areas): `{ bg, ink, muted, line, faint, accent, accent2, accent3, head, headWeight, body, r, hair, inkSaver }`. |

Calendars: `env.date.monthGrid(y, m, weekStart)` (weeks of `{ y, m, d, inMonth, iso }`, 4–6 rows), `weekOf(date, weekStart)`, `addDays`, `weekday` (0 = Sunday), `weekdays(weekStart, 'dddd' | 'ddd' | 'd')`. `weekStart` is 1 for Monday, 0 for Sunday.

`env.photoName(id)` is a photo's file name (the studio passes `names` to `build`), for matching photos to rows.

### Tables

A `table` input holds rows in fixed columns. In `doc.maker.values` it is stored packed: an array of at most 40 strings of at most 2,000 characters, each a run of rows (`cell\tcell` lines joined by `\n`). That fits the existing `doc.maker` limits (40 array entries, 2,000-character strings) without widening them, so 300 rows of ordinary product data (about 20–30 KB) round-trip through undo, projects and links; the hard cap is 300 rows and 80,000 characters. Each page of a multi-page make carries the same values (a 300-row catalogue of ~28 pages stores about 0.8 MB of meta in all).

`LE.makers.table`: `parse(text, delim)` (CSV, TSV and pasted spreadsheet cells; quotes), `match(columns, grid)` (header names and aliases → column indexes; no header → by position), `rows(columns, grid, match, max)` (cells shortened to each column's max, with counts), `pack(rows)`, `unpack(packed, ncols)`. Validation accepts plain row arrays (what an agent writes) and stores the packed form. The form's table field takes pasted cells or a CSV / TSV / Excel file (Excel through `LE.pdfBulk.parseTable`, which lazy-loads the vendored SheetJS) and shows one select per column for the mapping.

### Print quality bar

Everything in the main quality bar, plus: real sizes in mm (`env.print.mm`), body text at least about 2.5 mm, text 4.5:1 on paper, an ink-saving style with no filled areas, and a look at the exported PDF, not only the canvas.

## Weekly-use set: screenshots, photobooth, recaps

| Maker | id | What it makes | Studio extras (`ui`) |
|---|---|---|---|
| Screenshot beautifier (2.8) | `beautify` | A screenshot in a generic browser window, desktop window, phone or tablet (or no frame), or code in a plain window, on a gradient, soft glow, plain, dot-grid or "match the screenshot" backdrop. Sizes square, 4:5, 16:9, story. | Paste an image or code anywhere in the form (Ctrl+V), drop a file; **Hide something** makes the design and opens the Redact panel on the screenshot. CSS: `assets/css/makers-beautify.css`. |
| Photobooth strip (2.10) | `photobooth` | A strip of 4 or 3 frames (2 × 6 in), a 2 × 2 print (4 × 6 in) or a wide strip (6 × 2 in), styles classic white, black, pastel, film edge; caption and date line; one look on every frame (`filter` from `LE.presets.filters`); mirror. **Print sheet** adds a 4 × 6 in page (6 × 4 in for wide) with two copies and a cut line. | **Use the camera**: front camera, mirrored preview, 3-2-1 countdown, flash, tap a frame to retake it, saved the right way round unless "Save mirrored" is ticked, frames ingested like any photo. The stream stops when the panel closes, the page is hidden or the maker closes. Without a camera or permission, the note says so and the photo picker works as usual. CSS: `assets/css/makers-photobooth.css`. |
| Recap collage (2.10) | `recap` | My week / month / year / trip from 4–30 photos: title, date range, a stats line the person types. Styles: clean grid and big title (layouts from `LE.collage.layouts`, chosen for least cropping; fitted rows above 20 photos), fitted rows (justified, uncropped), prints, contact sheet. Square, 4:5, story. | Photos are put in the order they were taken (`order: 'taken'`; capture date read on the device with `LE.privacy.inspect`, falling back to `LE.exif`) and an empty date range is filled from them. The order lives in `values.photos`. |

Code in `beautify` is drawn as one text layer per colour (grouped as "Code"), all on the same grid in JetBrains Mono, each row starting with a zero-width space so indentation survives text wrapping. The highlighter is `LE.makers.highlight(code, lang)` → `{ lang, lines: [[{ t, c }]] }` with classes `plain punct comment keyword string number func type`; languages: JS, TS, Python, HTML/XML, CSS, JSON, shell, SQL, Go, Rust, C/C++, Java/Kotlin, Swift, PHP, Ruby, plain, and detection. Other pure helpers for tests and agents: `LE.makers.recapRange(from, to, period)`, `LE.makers.photoboothFrames(sizeId)`.

Not expressible as a maker today: an "original" aspect for the beautifier (a page always takes the chosen size id's fixed pixels), so the four fixed sizes are offered and the person can use Resize afterwards.

## Shop payment display (`paycounter`)

`assets/js/makers/paycounter.js`. Print-ready UPI counter displays a shopkeeper prints at home, from their own UPI ID (the same string as `payposter`: `LE.makers.counterPayload(values)` equals `LE.makers.payPayload`).

| Size id | What prints |
|---|---|
| `tent-a6` | An A5 sheet folded in half: two A6 landscape faces, the top one turned 180° so both read upright on the counter, a dashed fold line |
| `tent-a5` | The same on A4: two A5 faces |
| `a4` | An A4 wall poster |
| `standee` | 4 × 6 in for an acrylic or card standee |
| `stickers` | Six 85 mm square stickers on A4 with crop marks and rounded cut lines |

15 designs (`styles`, grouped): **luxury** boutique, jeweller, café; **shop** kirana bright, general store, sky blue counter, violet counter, fresh mint (the sky and violet looks are our own colour treatments for people who want a bright "payments app" feel, with no company's layout, mark or wording); **modern** minimal, bold black, Swiss grid; **festive** marigold, rangoli; **regional** regional bold (the language line first and large); **print** ink saver. Each design is a row of plain data (palette, type pair, frame, ornament, code tile) over three layouts written once: portrait (poster, standee), landscape (tent faces: the code on the left at up to 47% of the width, the words on the right) and square (stickers).

Inputs: shop name, UPI ID (validated), the account name (defaults to the shop), an optional fixed amount (₹1 to ₹1,00,000), a note, the heading and second line ("Scan & pay" / "with any UPI app"), **Also in** (Hindi, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, Gujarati, Punjabi, each in a Baloo family made for its script; `LE.makers.counterLangs`), your own line in any of those scripts, a shop logo, up to four **acceptance logos** (the official decals from the shopkeeper's bank or provider; nothing is bundled, see docs/QR.md "UPI app logos"), and **Black and white** (no colour, no filled bands; the ink saver design is this by default).

Rules it keeps: the code is always black on a white tile with a 4-module margin and at least about 60% of the width on portrait pages; the UPI ID is printed as text; every word reaches 4.5:1 (`check()`); meaning never depends on colour. `fontFor` now keeps a family made for an Indian script (its name says the script, or a known Baloo, Hind or Mukta family) instead of falling back to Inter, so these lines are drawn in their own font. `tests/qr.test.js` builds every design at every size, checks it, and reads every face's code back at 150 dpi.

## Print and identity set: cards, certificates, badges, stationery

| Maker | id | Pages | Sizes | Fields for Create many |
|---|---|---|---|---|
| Certificate | `certificate` | 1 | A4 and US Letter, wide and tall, 1600 × 1131 screen | `name`, `reason`, `awarded` |
| Business card | `businesscard` | front, back, + 2 print sheets | 85 × 55, 3.5 × 2 in, 90 × 54, 65 × 65, 55 × 85 mm, each with 3 mm bleed (0.125 in on the US size) | `name`, `role`, `phone`, `email`; `qr` on the back (and on the Large QR front) |
| ID badge | `idbadge` | front, optional back, + sheets | 85.6 × 54 mm tall or wide, A6, 4 × 3 in | `name`, `role`, `id` (text and QR), `photo` |
| Letterhead | `letterhead` | letter, optional slip and envelope front | A4, US Letter | `name`, `address` (letter and envelope) |
| Gift voucher | `voucher` | 1 + sheet | DL, A6, 1600 × 900 | `to`, `from`, `value`, `code` (text and QR) |
| Event ticket | `ticket` | 1 + sheet | 140 × 55 mm, 5.5 × 2 in, 180 × 70 mm | `no` (text and QR), `seat` |
| Loyalty card | `loyaltycard` | front, back, + 2 sheets | 85 × 55 mm, 3.5 × 2 in, with bleed | `name`, `no` (on the back) |
| Flyer | `flyer` | 1 | A5, A4, US Letter, 1080 × 1350 | none: one design, no list button |
| CV on one page | `resume` | 1 | A4, US Letter | none: one document |
| Greeting card | `greetingcard` | outside, inside | A4 or A5 turned sideways (folds to A5 / A6), flat 5 × 7 in | `name`, `note` (on the inside page) |

Menus have their own maker (`menu`, below); `catalogue` keeps its simple menu layout for product-style lists.

They share `assets/js/makers/printkit.js` (`LE.makers.kit`), which is listed in `FILES` but registers nothing. Maker files
load in any order, so a maker that needs the kit registers through it:

```js
function go(K) { M.register({ … }); }
if (M.kit) go(M.kit); else (M.kitWait = M.kitWait || []).push(go);
```

| Kit helper | Notes |
|---|---|
| `size(id, name, wMm, hMm, bleedMm)`, `paper(id, name)` | A physical size at 300 dpi with its `doc.print` (bleed added on every side), and a paper size under a shorter button name. |
| `stack(env, box, items, o)` | Text specs and blocks top to bottom, scaled down together until they fit `box` (trial passes only measure, so layer ids are stable). An item with `field: 'key'` becomes a template field; `fallback: true` keeps its words as the token's default. When even the smallest scale is too tall, the longest text's `input` gets a note in the form. |
| `column(env, box, align, { top, mid, bottom }, vals, gap)` | Up to three stacks in one box: top, bottom, and the middle in what is left. |
| `field(layer, key, vals, o)`, `bind(layer, key, fit)` | A fitted text layer becomes `{{key}}` (`overflow: 'shrink'`, `minSize`), its text the page value; a QR layer or photo slot follows a field. Put `vals` in `page.values`. |
| `trimMarks(env, bleedPx, { color, guides, safe })` | Crop ticks in the four corners of the bleed (group "Crop marks"), and with `guides` dashed trim and safe-area outlines (group "Trim and safe guides"). |
| `grid(paper, w, h, gap, margin)` (pure), `sheet`, `sheets(env, o)`, `copy` | Pieces n-up on A4 or Letter, upright or turned, whichever holds more; `back` is where each piece lands when the sheet is turned over (`flip`: `long` for a tall sheet, `short` for a wide one). `sheets` returns one sheet page per side, with cut marks outside the bleed and a note in the margin that names the flip edge. |
| `qrTile`, `vcard` (`LE.makers.vcardPayload`), `link`, `logo`, `seal`, `initials` | A code on a white tile; a vCard 3.0 payload; a typed address as a link; a logo slot that takes the picture's shape; a rosette seal as one SVG layer. |
| `many(id, rows, fill, page)` | The maker's `ui`: adds **Make one for each row of a list** beside Make it. It makes the design, moves to the page that carries the fields (`page`), opens Create many (`?tool=bulk`) with `rows` (the example list, first row the column names) loaded and its columns matched. `fill` names form inputs that are only fields when filled in; left empty they take the first example row. The lists are `LE.makers.lists[id]`, published as `assets/samples/<id>-list.csv` for the quick pages (`tests/makers-print.test.js` checks they are the same). |

Rules this set adds:

- **Fields.** Only the parts that change per person are fields. Keys are plain words a column would be called. Avoid keys that
  `LE.variables` reads as another type: anything starting with `is`, `has` or `show` is a yes / no field, `date` a date,
  `price` a number, and anything ending in `age` (so not `message`). `LE.makers.check` measures a field as it is drawn (its page value, else its default).
- **Bleed.** A card page is the trim size plus the bleed, so the PDF is print-ready as it is; text keeps 5 mm from the trim.
- **Into the editor.** Make it places the pages in the editor (after the current run when a design is open, never over it),
  and the toast offers Edit details. There is no "start a new design instead" choice in the form.
- **Exports** come from the Download panel, which reads `doc.print`: PNG / JPG / WebP, PDF at the physical size (this page or
  all pages) and Print. Create many offers One PDF with every card (the default), One PDF per person, One image per person (zip),
  Several per printed page (cut marks) or Add as pages in this design, one per row.

## Business profile and brand

Business makers fill themselves from the business profile (`LE.profile`, docs/FORMAT-BRAND.md "Business profile"), and every maker can wear the person's brand. Both are generic: nothing in a maker file is needed.

**Prefill.** `LE.profile.forMaker(def)` maps inputs by key, the same for every maker: `company`, `business`, `shop`, `org`, `issuer` → business name; `payee` → legal name; `tagline`, `phone`, `email`; `site` / `website` → website without `https://`; `address` → one line; `contact` → phone · website; `reg` → the country's first two tax numbers ("GSTIN … · PAN …"); `upiId` → UPI ID; a photo input `logo` → the profile logo (the photo id `profile:logo`, ingested as an ordinary asset when the design is made). Per maker: the business card's `name` and `role` are the profile's person and role. A new maker with these keys is covered without a table. When a form opens, a field is filled when it is empty or still holds the maker's sample value; values from Edit details or a `?make=&v=` link count as the person's own. Filled fields say "From your business profile"; typing in a field makes it the person's and the profile never fills it again in that form. **Use profile** refills every field except typed ones (the toast says how many were kept). Editing the profile while a form is open refills the same way. The first business maker someone opens with an empty profile shows a one-time card to set it up.

**Your brand.** `LE.makers.brandOf(kit, profile)` turns the studio's Brand kit (colours without roles, fonts with roles) or the profile's two colours into `{ colors: { background, text, primary, accent }, heading, body }` (lightest kit colour → background, darkest → text, the first strong colours → primary and accent). `LE.makers.build(id, values, { brand })` applies it to any style:

- The shared look libraries map their palettes and type roles onto the brand while the maker builds (`LE.makers.activeBrand`, read by `X.look()` in `makers/luxe.js` and `M.lux.theme()` in `makers/flyer.js`; `LE.makers.brandTheme(look, brand)`): dark looks get a deep brand ground with light ink, light looks the brand's paper and text; accents become the brand's; foils become the solid accent; head/name → heading font, body/small/label → body font. The makers' own contrast checks then run on brand colours.
- Every other style is recoloured after it is built: colours are grouped by hue and, biggest area first, take the primary, then the accent, then blends of both. A brand colour is used exactly where it can only read better, otherwise at the replaced colour's lightness, so the page keeps its light and dark structure. Near-white paper becomes the brand background, near-black ink the brand text; pure white and black, photos and QR codes (with their white tiles) are untouched. Fonts follow type roles (the largest text's family → heading, other families → body; monospace and non-Latin text keep theirs) and shrink inside their own boxes if they no longer fit.
- Then every text layer whose background is measurable (its own highlight, a solid shape, or the bare page, every stop of a gradient page) is pushed to 4.5:1.

The page records it in `doc.maker.brand` (`{ c: [background, text, primary, accent], h, hw, b, bw }`, sanitised by `LE.Scene.makerOf`), so Edit details remakes it the same way and an agent can write it. The style picker puts **Your brand** first (the maker's first style with the brand) with the brand's swatches, and a switch **Apply my brand to every style** that redraws every thumbnail in the brand (remembered on the device, `le-makers-brand-all`). Without a kit or profile colours it offers to add them. Help ids: `maker-style-brand`, `maker-looks-brand`, `maker-brand-all`, and `profile-*` in `assets/data/help/profile.json`.

## Wedding suite (`weddingsuite`)

`assets/js/makers/weddingsuite.js`, with the RSVP kit `assets/js/makers/rsvpkit.js` (both in `FILES`). One form makes a
matching set: the main ceremony first, then every other event of the chosen tradition in date order, then optional
pages (save the date, RSVP card, menu, welcome sign, thank-you card). Up to 16 pages (`maxPages`). Sizes: portrait 4:5
(WhatsApp e-invites), story 9:16 and Print 5×7; with Print 5×7 the RSVP card is 3.5 × 5 in, the menu 4 × 9 in and the
welcome sign A4, each with its own `doc.print`.

**Traditions** (`LE.makers.weddings.TRADITIONS`, 15): Christian (Protestant), Catholic, Hindu North Indian, Hindu South
Indian, Sikh, Jewish, Muslim, Chinese, Buddhist, Jain, Parsi, Nigerian, Greek Orthodox, civil/courthouse, interfaith.
Each is plain data: events (`[name, days from the wedding day, time, line, { m: main, d: dress line }]`), a
traditional host line and invitation line, an optional invocation, the default second-language line, a palette (light,
tint, ink, jewel, dark, accent, foil), an emblem (`motif`) and a border pattern (`band`), and a sample menu kitchen.

| Tradition | Events | Emblem / border | Second language (default) | Invocation (off unless chosen) |
|---|---|---|---|---|
| Christian | rehearsal dinner, ceremony, reception | laurel / guilloché | none | 1 Corinthians 13:4 |
| Catholic | rehearsal dinner, Nuptial Mass, reception | rosette / guilloché | none | 1 Corinthians 13:8 |
| Hindu, North | roka, mehndi, haldi, sangeet, baraat, vivah (pheras), reception | mandala / marigold toran | Hindi शुभ विवाह | ॥ श्री गणेशाय नमः ॥ |
| Hindu, South | nichayathartham, reception, muhurtham, nalangu | pulli kolam / Kanjivaram temple border | Tamil திருமண அழைப்பிதழ் | உ (pillaiyar suzhi) |
| Sikh | kurmai, mehndi, jaggo, Anand Karaj (gurdwara: head covering, shoes off), reception | phulkari star / phulkari diamonds | Punjabi ਅਨੰਦ ਕਾਰਜ | ੴ ਸਤਿਗੁਰ ਪ੍ਰਸਾਦਿ |
| Jewish | aufruf, kabbalat panim and tisch, ketubah signing, chuppah, reception, sheva brachot | chuppah / arches | Hebrew קול ששון וקול שמחה, Hebrew date | בס״ד |
| Muslim | mangni, mehndi, nikah, walima | khatam star / girih stars, pointed arch | Urdu دعوتِ نکاح (Arabic بارك الله لكما on request) | the bismillah |
| Chinese | guo da li, tea ceremony, wedding banquet | 囍 in a ring / fret (回纹) | Chinese 百年好合 | none |
| Buddhist | blessing ceremony, wedding ceremony, reception | lotus / lotus row | none | Namo Buddhaya |
| Jain | sagai, mada mandap, mehndi, vivah, reception | lotus / lotus row | Hindi शुभ विवाह | ॥ णमो अरिहंताणं ॥ |
| Parsi | madhavsaro, adarni, lagan (at sunset), lagan nu bhonu | two fish and a flower / chalk fish | Gujarati શુભ લગ્ન | With the blessings of Ahura Mazda |
| Nigerian | traditional engagement (aso ebi line), white wedding, reception | coral beads / aso-oke strips | none | To God be the glory |
| Greek Orthodox | krevati, Sacrament of Holy Matrimony (Betrothal and Crowning), reception | stefana / Greek key | Greek Με την ευλογία του Θεού | With the blessing of God |
| Civil | civil ceremony, drinks and lunch, evening party | two rings / rules | none | none |
| Interfaith | welcome dinner, ceremony honouring both traditions, reception | vine and rings / guilloché | none | none |

Rules the suite keeps:

- **Inclusive by default.** The fields are Partner 1 and Partner 2 with an optional family line under each; no text
  says bride or groom (the baraat is "the procession to the wedding venue"). `tests/makers-wedding.test.js` fails a
  build whose text contains "bride" or "groom".
- **Religious lines are opt-in.** The invocation (bismillah, Ganesh vandana, Mool Mantar opening, בס״ד, a verse) is
  printed only with `invocation: true`. Host lines that name a blessing (Sikh, Buddhist, Parsi, Greek) are the
  traditional wording and are replaced by Warm or Modern wording or the person's own line.
- **Right to left.** Hebrew and Arabic-script lines are wrapped in U+200F marks (`LE.makers.weddings.bidi`), so a
  trailing full stop, a comma or a number sits where a reader expects in the canvas's left-to-right paragraph. Fonts:
  Frank Ruhl Libre (Hebrew), Amiri (Arabic), Noto Nastaliq Urdu (Urdu, line height 1.9), Tiro Devanagari Hindi, Noto
  Serif Gurmukhi, Noto Serif Tamil, Noto Serif Gujarati, EB Garamond (Greek). Names typed in another script pick the
  family for that script (`scriptFont`). Chinese uses Noto Sans SC when the copy has the CJK fonts (fetched at deploy
  time); otherwise the line and the 囍 fall back to the device's own font, and nothing breaks.
- **Script fonts in makers** (`le-makers.js`): `SCRIPT_FONTS` now also keeps Hebrew, Arabic/Urdu, Chinese and Greek
  in families that carry them, and a text layer whose letters go beyond Latin also loads that family's slices for
  those letters (`LE.fonts.load(family, { text })`), not only Latin.
- **Hebrew date**: `hebrewDate(iso, evening)` → `{ he, en }` from the Intl Hebrew calendar, day and year in Hebrew
  numerals (`gematria`: 15 → ט״ו, 5787 → תשפ״ז). "After sunset" prints the next day's Hebrew date.
- **Events**: an empty `events` list uses the tradition's events with dates counted from the wedding day; rows the
  person types keep a known event's description, dress line and day offset (matched by name, the tradition first).
  The form's **Edit this tradition's events** fills the list with real dates to change.
- **Looks**: ten, each drawn in the tradition's colours and emblem: luxury `gilded`, `noir`, `jewel`; classic
  `heritage`, `botanical`, `arch` (pointed for Muslim), `pastel`; modern `modern`, `minimal`, `photo`. Foil text
  uses `LE.makers.luxe.foilFill`; borders and emblems are one SVG layer each (`LE.makers.luxe.Art`). Words stack in
  one box that shrinks together to fit and grows together on tall pages.

Form extras (`le-studio-makers.js`, for every maker): an input with `help` gets that `data-le-help`; consecutive
inputs with the same `fold` share a closed `<details class="le-fold mk-fold">` (a field with an error opens its fold).

Template gallery: 30 wedding templates by tradition, two or three per tradition with the older Indian invitation (`scripts/design-templates/invite-traditions.js`, drawn with the
same emblems and borders) carry `trad`; the gallery's Wedding category shows a second chip row, "All traditions" and one
chip per tradition (`index.json` `traditions`).

## RSVP without a server (`LE.makers.rsvp`)

`assets/js/makers/rsvpkit.js`, used by the wedding suite, the invitation with QR (`linkKind` WhatsApp reply, text
reply, add to calendar; `phone`; `rsvpCard` adds a matching card page; a map code with no link is built from the
venue) and the event kit (`rsvpVia` adds an RSVP card page). All payloads are pure functions:

| Function | Payload |
|---|---|
| `replyText({ title, when })` | `RSVP: …\n<date>\nName: \nAttending: Yes / No\nNumber of guests: \nDietary needs: ` |
| `wa(phone, text)` | `https://wa.me/<digits>?text=<RFC 3986 encoded>`; without a number `https://wa.me/?text=…` (the guest picks the chat). A `00` international prefix is dropped. |
| `sms(phone, text)` | `sms:+<digits>?&body=…` (the form Android and iOS both accept) |
| `vevent(ev)` | `BEGIN:VEVENT`…`END:VEVENT` with floating local times (the time on the card), a whole day when no time can be read, three hours by default, a written range ("9.00 to 10.30 am") as start and end. Phone cameras offer to add it to the calendar. |
| `ics(events, o)` | A complete iCalendar file: CRLF, lines folded at 75 octets, UID and DTSTAMP, RFC 5545 text escaping. The form's **Download calendar file (.ics)** saves it on the device. A `data:` link in a QR is not opened by phone scanners, so the calendar code carries a VEVENT instead. |
| `map(place, kind)` | `web` (a maps search URL every phone opens), `osm` (OpenStreetMap search) or `geo` (`geo:0,0?q=`, Android map apps) |
| `card(env, o)` | An RSVP card page in the maker's own colours: reply code, caption, the number, small calendar and directions codes; without a number or link, accept and decline lines to write on |

Codes are dark on a white tile with a 4-module quiet zone. `tests/makers-wedding.test.js` asserts every payload exactly
and reads the codes back from rendered cards of all three makers. The gallery's RSVP cards (`wed-trad-*-rsvp`,
`party-rsvp-whatsapp`) carry an editable QR layer (`qr: { text }`) with a wa.me link to a reserved drama-range number,
so Edit QR puts in the host's own number.

### Sources (researched 18 Nov 2026)

Wording and customs follow what several of these agree on; families and officiants should review final wording (the
help text says so for Hebrew).

- Sikh: [SGSSS Anand Karaj guidelines](https://sgsss.org/wp-content/uploads/2024/01/SGSSS-Anand-Karaj-Guidelines-V1.2-Jan-24.pdf), [Discover Sikhism, Anand Karaj](https://discoversikhism.com/sikhism/sikh_anand_karaj.html), [Aza guest guide](https://www.azafashions.com/blog/what-to-wear-to-a-sikh-wedding-anand-karaj-guest-guide/) (gurdwara-only ceremony, covered heads, shoes off, modest dress).
- Jewish: [Paperlust, Jewish invitations](https://paperlust.co/blog/jewish-wedding-invitations/), [Simchamaker, Hebrew wording](https://www.simchamaker.com/guides/hebrew-wedding-invitation-wording), [Zola, traditional Jewish invitations](https://zola.com/expert-advice/traditional-jewish-wedding-invitations) ("share in our joy", Hebrew date, kabbalat panim, Kol Sasson).
- Muslim: [Paperlust, Muslim invitations](https://paperlust.co/blog/muslim-wedding-invitations/), [Zola, the traditional Muslim invitation](https://www.zola.com/expert-advice/the-traditional-muslim-wedding-invitation), [123WeddingCards guide](https://www.123weddingcards.com/blog/islamic-wedding-invitation-guide) (nikah and walima as separate events, bismillah openings).
- Hindu, South: [WeddingSutra, Tamil weddings](https://weddingsutra.com/planning/wedding-tradition-series-explore-the-myriad-rituals-aspects-of-tamil-weddings), [1Invites, Tamil invitations](https://blog.1invites.com/tamil-wedding-invitations-designs-ideas-and-tips) (nichayathartham, muhurtham timing, lagna pathirikai).
- Chinese: [Paperlust, Chinese wedding traditions](https://paperlust.co/blog/chinese-wedding-traditions-guide/), [Lin and Jirsa, Chinese customs](https://www.linandjirsa.com/chinese-wedding-customs) (guo da li, tea ceremony, banquet, red and gold, 囍).
- Parsi: [Parsi Khabar, the ceremonies of a Parsi wedding](https://parsikhabar.net/customs/the-ceremonies-of-a-parsi-wedding/997), [Parsi Cuisine, wedding ceremonies](https://parsicuisine.com/wedding-ceremonies/) (madhavsaro four days before, adarni, lagan, lagan nu bhonu).
- Nigerian: [Paperlust, Nigerian and African invitations](https://paperlust.co/blog/?p=17740), [Guardian Nigeria on aso ebi](https://guardian.ng/?p=2834290) (separate traditional and white-wedding suites, aso ebi line).
- Greek Orthodox: [Paperlust, Greek Orthodox invitations](https://paperlust.co/blog/?p=17738), [Saint Sophia Cathedral wedding packet](https://www.saintsophiadc.org/wp-content/uploads/2025/12/WEDDING_PACKET2026Updated.pdf) (Betrothal and Crowning, koumbaros line).
- Jain: [WeddingWire India, Jain marriage](https://weddingwire.in/wedding-tips/jain-marriage--c2061), [Cultural India, Jain wedding](https://culturalindia.net/weddings/regional-weddings/jain-wedding.html) (lagna lekhan, mada mandap).
- Buddhist: [Poruwa ceremony](https://en.wikipedia.org/wiki/Poruwa_ceremony), [University of Sri Jayewardenepura on the poruwa](https://www.sjp.ac.lk/blog/poruwa-ceremony-sinhalese-buddhists-marriage-ritual/) (monks bless rather than officiate).
- Catholic: [Paperlust, Catholic invitations and Mass wording](https://paperlust.co/blog/?p=17727) (Nuptial Mass vs Rite of Marriage).
- Inclusive wording: [Zola, LGBTQ+ invitations](https://zola.com/expert-advice/lgbt-wedding-invitations-101), [The Knot](https://www.theknot.com/content/wedding-invitations-to-a-gay-or-lesbian-couple), [Joy, inclusive glossary](https://withjoy.com/blog/inclusive-wedding-glossary).

## Menus and price lists (`menu`)

`assets/js/makers/menu.js` (build, pure), `assets/js/makers/menu-editor.js` and `assets/css/makers-menu.css` (the form's
table editor, loaded when the form opens), help in `assets/data/help/menu.json`, tests in `tests/menu.test.js`.

| Size id | What prints or shows |
|---|---|
| `a4`, `letter`, `a3` | One page (A3 poster at 240 dpi, 2806 × 3969 px, to stay under the 4096 px edge); header, columns, footer with the code |
| `dl` | A 99 × 210 mm long menu, one column |
| `bifold`, `trifold` | A4 sideways, two pages: outside (back with about, hours, Wi-Fi and the code; cover; the tri-fold's flap holds the specials) and inside, with fold lines. The tri-fold's flap panel is 97 mm, the others 100 mm |
| `tent-a5`, `tent-a6` | Both faces on A4 / A5, the top face turned 180°, a dashed fold line (as `paycounter`). `tentBack`: split a long menu over both faces, the same on both, or an information face with a large code |
| `board-wide`, `board-tall` | Screens behind a counter (1920 × 1080, 1080 × 1920); the wide board puts the name, details and code in a side column |
| `post`, `story` | Instagram 4:5 and 9:16 (the story keeps 220 / 280 px clear) |

More than five sizes: sizes may carry `group`, and the form shows them as one grouped select (`sizeSelect` in
`le-studio-makers.js`) instead of the segmented buttons.

**Content.** The `items` table has columns name, price, description, section, tags, duration, photo (aliases for pasted
headers: dish, service, category, course, diet, allergens, time…), at most 120 rows. An empty section cell keeps the one
above. Prices are formatted by `LE.makers.menuPrice(cell, currency, decimals, allWhole)`: 14 currencies with their own
symbol position, grouping (Indian lakh grouping for ₹, `’` for CHF) and decimal mark; variants ("4.5 / 6") and ranges
keep both numbers; words stay as typed. Tags (`LE.makers.menuTags`) become neutral generic marks drawn as SVG: a ringed
dot (vegetarian), a ringed triangle (non-vegetarian), a ringed oval (egg), letter rings VG, GF, DF, N, D, chillies, a
star and a NEW tab, with a legend of the marks used. No certification body's mark is copied. Specials (up to four) get
a box; `orderUrl` becomes the code (`LE.makers.menuPayload`, https:// added), drawn with any QR look or sticker (`qrLook`).

**Fitting.** Every block (specials box, section head, item) is measured at a scale and placed through the panel's
column boxes; a section head always travels with its first item. The largest scale up to 1.3× that fits is found by
bisection, the columns are balanced to an even height and centred. Below the size where descriptions reach the
format's `warn` size (7 pt on A4) the form shows a note under the menu; below the `floor` (5.6 pt on A4) the menu
continues on more pages of the same format (up to 12 pages) instead of shrinking further, and a table tent says how many
items were left out. Blocks have ids that do not depend on the format, so measurements are cached within a build.

**Looks.** 34 styles as rows of data (palette, five font roles, section head kind, item layout: dotted leaders, right
prices, inline prices or centred courses, header kind, specials box, photo shape, border). Borders come from `luxe.js`
or from the menu's own drawings (chalkboard frame and chalk texture, kraft fibres, checkerboard, gingham, truck-art
bunting, jaali border with mandala corners, banana leaves, seigaiha waves, scallops, citrus slices, papel picado, barber
stripes, an ensō signature). Ten luxury looks, three salon and spa price lists, the rest everyday.

**Editor and branches.** The form hides the plain table field and shows sections and items to type into, drag (pointer
or touch on the handle, or Alt+↑/↓), dietary chips, a paste box (`LE.makers.menuImport`: header rows matched by name;
without one, a short line alone is a section heading and "Name ..... 3.40" an item) and CSV / Excel import. A fresh
form takes the business name, address, phone, hours, logo and accent from `LE.profile` when that module is present
(read defensively). "Make one for each row of a list" makes a menu per branch: `branch`, `address`, `phone` and `wifi`
are fields inside their lines and the code is bound to `order` (`assets/samples/menu-list.csv`).
