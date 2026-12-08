# Maps

Real maps as design elements: Elements › Maps and the Map panel ("Edit map"). Why these sources and what their policies
allow: `docs/research/MAPS-2026-11.md`.

## For a person

1. Elements › Maps (or the Maps row on the Elements home: a tap on a theme opens Maps in it; or search "map").
2. The first time, one card asks to allow online maps (the studio's one online question, `le-online-libs`). Nothing is
   fetched before Allow; Not now keeps maps off (Settings › Online photo libraries turns them on).
3. Search a place (Enter or Search), or press My location (only where the browser and the site allow it). Drag and zoom the
   preview; Pin centre adds pins.
4. Pick a theme (25), a shape (16) and proportions (Square, Wide, Tall, Banner), pins (pin, heart, star, dot, flag, paw; Join
   the pins draws a dotted trip line), and what to show (labels, roads, buildings, water, parks, places of interest, label font).
5. **Add to design**: the view is drawn at twice its placed size into a picture layer with that frame shape, plus a credit
   line under it ("© OpenStreetMap contributors", an ordinary text layer; one undo removes both).
6. Select the map: **Edit map** in the toolbar reopens the same view, theme, shape and pins; **Update map** redraws it in place.
   The shape alone can also change in Edit photo › Frame shape.

## Files

| File | What |
|---|---|
| `assets/js/le-geomap.js` | `LE.geomap`: 25 themes (palette + effects), `style(themeId, { show, font, brand, pins, route })` (MapLibre style v8, source `openmaptiles` = OpenFreeMap, no `glyphs`, no `sprite`), patterns and pins drawn on a canvas (`image(id)`, ids `lep:<kind>:<RRGGBB>:<alpha>` and `lepin:<style>:<RRGGBB>`), `thumb(id)` (small SVG of a theme), `brandPalette(colors)`, `SHAPES`, `ASPECTS`, `source(place)` (asset credit). Pure; runs in node for tests. |
| `assets/js/le-studio-maps.js` | The maker (`LEStudioMaps.open(c, host, { edit, theme })`), consent, MapLibre on demand, place search, adding and updating, `P.maps` panel, `P._cmds.geomap` (`geomap:edit`). |
| `assets/css/studio-maps.css` | Styles (`gm-` prefix), panel-kit tokens. |
| `assets/vendor/maplibre/` | MapLibre GL JS 5.24.0 (BSD-3-Clause), on demand, never precached. |
| `assets/js/le-studio-lazy.js` | The `geomaplib` and `maps` modules, the Elements category, the toolbar's Edit map. |
| `assets/js/le-objects.js`, `le-project.js`, `le-design.js`, `schema/design-1.json` | `layer.geomap` (sanitised by `LE.Scene.geomapOf`). |

## The layer

An image layer (`src` is the PNG) with `mask` (the studio shape id, or `none`) and:

```
geomap: { v: 1, lat, lng, zoom, bearing, theme, aspect, vw, show: { labels, roads, buildings, water, parks, pois },
          font?, place?, pins?: [{ lat, lng, style, color? }], join?, brand?: [hex], credit: "© OpenStreetMap contributors" }
```

`vw` is the preview width (CSS px) the zoom belongs to; reopening at another width shifts the zoom by log2(width / vw), so the
same area shows. The picture's asset source is `{ provider: 'openstreetmap', photographer: 'OpenStreetMap contributors',
license: 'ODbL 1.0 (map data)', attribution, pageUrl }`, so Credits lists it.

**Licence wording (owner-approved, round 6):** the ODbL data is allowed. Where a person first meets maps (the online question card and the Maps panel credit) one plain paragraph says the data comes from OpenStreetMap volunteers, that the map can be used in anything, that the small "© OpenStreetMap" credit must stay visible, and links to https://www.openstreetmap.org/copyright and https://openfreemap.org/tos/. `licenses/index.html#map-data` says the same. "My location" works because the Permissions-Policy is `geolocation=(self)`; a refusal shows a polite line.

## Network

Only after Allow: `https://tiles.openfreemap.org/planet` (TileJSON) and its tiles; `https://nominatim.openstreetmap.org/search`
on Search (at most one request a second, cached for the session; no autocomplete), `https://photon.komoot.io/api/` if Nominatim
fails. Labels, patterns and pins are drawn on the device (no fonts, glyphs or sprites fetched). Listed in the privacy brief
(`le-trust-brief.js`, id `maps`). `connect-src` already allows `https:`.

## Adding a theme

One entry in `THEMES` (`le-geomap.js`): `{ id, name, group, font, bold?, p: { land, park, water, building, motorway, major,
minor, label, … }, fx: { roads, casing, glow, blur, outline, upper, spacing, land / park / water: 'kind:RRGGBB:alpha' } }`.
Missing colours are derived. Pattern kinds: dots, halftone, snow, grain, grid, hatch, waves, hearts, stars, sparkle, petals.

## Tests

`node tests/run.js geomaps` (`tests/geomaps.test.js`): every map host is stubbed; `tests/lib/mvt.js` writes a made-up vector tile.
