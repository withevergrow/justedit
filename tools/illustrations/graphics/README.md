# Design graphics: authoring guide

These are the ready-made vector graphics in Elements → Graphics (banners, badges, frames, garlands, shop, school, food,
festivals, business, callouts). People drop them into posters, flyers, menus, certificates, invitations, worksheets and
social posts that get printed and shared. **Every graphic has to look professionally made.** A weak drawing is worse than none:
leave it out.

All of them are drawn here as plain geometry. Nothing is copied, traced or downloaded, so there is no outside licence.

## Files

- `kit.js`: shared helpers (colours, shapes, paths, stars, scallops, splines, sagging strings). Read it before drawing.
- `sets/<set>.js`: one file per set. Exports `{ pack: { id, title, group, tags }, items: [{ id, title, tags, svg }] }`.
  `svg` is a complete `<svg xmlns="http://www.w3.org/2000/svg" viewBox="...">...</svg>` string (use `K.svg(w, h, body)`).
- `sheet.js`: contact sheets for reviewing by eye (see below).
- `../build-graphics.js`: writes the files into `assets/data/illustrations/gfx-<set>/` and the manifest.

## Hard technical rules

- Allowed elements only: `g path rect circle ellipse line polyline polygon defs linearGradient radialGradient stop clipPath`.
  No `text`, `filter`, `mask`, `pattern`, `use`, `image`, `style`, `symbol`. (The build drops anything else, so it would vanish.)
  Anything that needs text (SALE, OPEN, 50% OFF) is drawn without words: people add their own text on top.
- Allowed attributes: geometry, `fill stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray opacity fill-opacity
  stroke-opacity fill-rule transform`, gradient attributes, `clip-path` pointing at a local `clipPath`. Colours as `#rrggbb`.
- The viewBox hugs the drawing: about 2 to 4 percent margin, nothing spilling out. Wide things (banners, borders, garlands) get a
  wide viewBox, tall things a tall one. Use a scale of roughly 300 to 800 units across.
- Size: each file at most 24 KB after the build; aim for 2 to 6 KB. Use the kit's helpers (they round to 0.1).
- Ids: `gx-<setprefix>-<slug>`, lowercase, digits and hyphens, unique.
- Titles: plain UK English, sentence case, specific ("Scalloped price tag", "Stack of three books"). No em dashes.
  Colour variants go after a comma: "Folded ribbon banner, navy".
- Tags: a space-separated string of search words people would type, including synonyms and uses
  (e.g. `'apple teacher school fruit red healthy back to school classroom'`). 6 to 15 words.

## Colour rules (so Edit → Colours can recolour)

The build maps colours to roles: the heaviest hue family becomes **primary**, the next distinct hue (more than ~32 degrees away)
becomes **accent**, dark and grey neutrals become **ink**, near-white stays as is. Recolouring keeps each shade's lightness offset.
So:

- Build each graphic from **one main hue in tonal shades** (`K.shade(c, -14)` for the shadow side, `K.shade(c, 12)` for the lit side),
  plus **at most one second hue** for the accent, plus white and dark ink. Multicolour is fine where the object really is
  multicoloured (bunting, crayons, confetti), but know that only two hue families recolour.
- Use the kit palette `K.PAL` as a starting point: rich, print-friendly colours. No muddy, neon or washed-out tones.
- Dark outlines: either none (flat shaded style) or one consistent ink outline across the whole graphic (sticker/line style).
  Don't mix half-outlined shapes.

## The quality bar

- **Recognisable at 120 px** in the tile, and crisp at poster size.
- **Real proportions.** A pencil is long and thin with a sharpened cone and a ferrule; a shopping bag has a gusset and handles that
  attach to the bag. Check the silhouette first, details second.
- **One light source, top left.** Lit faces lighter, far/under faces darker, a soft highlight where it makes sense. Use 2 to 4 tones
  per surface, not flat single fills on 3D objects and not busy gradients.
- **Clean construction.** Parts that touch really touch (no hairline gaps, no floating handles, no tails that don't meet the ribbon),
  symmetric things are exactly symmetric (draw half and mirror with `K.mirrorX`), curves are smooth (use arcs, `K.smooth`,
  quadratic and cubic Béziers, not jagged polylines), strokes have round caps and joins.
- **Room for text** in banners, badges, frames, tags, signs, boards and bubbles: a clear, flat, centred area.
- **Variety** across a set: different forms, not 20 recolours of one shape. Colour variants at most about 15 percent of a set.
- **Modern, warm, polished flat-vector style**, the kind seen in good poster and Canva-style elements. No clip-art cheese,
  no childish wobble unless the item is meant to be hand-drawn (doodle arrows, scribbles).
- Our audience is worldwide with many users in India (shops, teachers, small businesses). Where it fits, include items that work
  for them (marigold toran, diya, rangoli, chai, UPI-style payment standee without any logo). Never draw brand logos, trademarks,
  real currency notes, flags of real countries, or copyrighted characters.

## Reviewing

```
node tools/illustrations/graphics/sheet.js <set> <outDir> --big     # 6 per image, large: check details
node tools/illustrations/graphics/sheet.js <set> <outDir>           # 24 per image: check the set as a whole
node tools/illustrations/graphics/sheet.js <set> <outDir> --dark    # on a dark background
node tools/illustrations/graphics/sheet.js <set> <outDir> --big --only=gx-sch-apple,gx-sch-globe
```

It runs the real build conversion, prints PNG paths, and lists problems (conversion failures, oversize files, loose or spilling
viewBox, duplicate ids). Look at every sheet. Fix or delete anything that isn't excellent.
