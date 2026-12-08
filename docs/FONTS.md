# Font library

Roadmap item F1. 257 families: 253 in the repository plus 4 Chinese, Japanese and Korean families fetched at deploy time. Every one is OFL-1.1 or Apache-2.0, self-hosted, loaded only when used.

## Files

| Path | What |
|---|---|
| `scripts/fonts/families.js` | The list, by hand: family, style, kind, feel (1–3), flags (`i` italics, `s` script first, `cjk`). |
| `scripts/fonts/lock.json` | Pinned npm package, version, tarball URL and SHA-512 per family. |
| `scripts/fonts/popularity.json` | npm monthly downloads (rank). Code fonts count a fifth. |
| `scripts/fonts/pairings.js` | "Goes well with" pairs. |
| `scripts/fonts/built.json` | What the last build produced (faces, subsets, ranges, sizes); the manifest is written from it. |
| `scripts/fonts/previews.py` | Name-only preview subsets (fontTools). |
| `assets/fonts/library/<slug>/` | `<slug>-<subset>-<face>.<rev>.woff2` + `LICENSE.txt`. Face: `v`/`vi` (variable weight axis, upright/italic) or `400`, `700`, `400i`, `700i`. `rev` = hash of the family's bytes (files are served immutable). |
| `assets/fonts/cjk/` | Git-ignored. Noto Sans SC, TC, JP, KR (about 17 MB, 100–125 slices each) and `available.json`. |
| `assets/fonts/previews/` | `pack-<n>.<hash>.bin`: 16 preview fonts per pack in rank order (about 2 KB per family, 530 KB in all). |
| `assets/fonts/originals/<slug>/` | JustEdit's own typefaces (F2), see below. |
| `assets/data/fonts-index.json` | The slim index (113 KB, 19 KB gzipped): style, kind, feel, scripts, subsets, faces, weights, rank, bytes, rev, licence, preview location, shared unicode ranges, pairs. |
| `assets/data/fonts-details.json` | Copyright, package, per-file sizes. Info view only. |
| `assets/data/fonts-cjk.json` | Slice table of the CJK families (first CJK use only). |
| `assets/js/le-fonts.js` | `LE.fonts`. Carries only the names (about 7 KB) so `list()` and `css()` answer at once. |
| `assets/js/le-fonts-sfnt.js`, `assets/vendor/woff2-decompress.js` | The PDF path (below). Loaded on first PDF embed. |
| `assets/js/le-studio-fonts.js`, `assets/css/studio-fonts.css` | The studio picker and upkeep hooks. |
| `assets/vendor/licenses/fonts-LICENSES.md` | Generated licence table. |

## Building

```bash
node scripts/fetch-fonts.js                 # library + manifest (needs the npm registry)
LE_PYTHON=/path/to/venv/bin/python node scripts/fetch-fonts.js --previews   # venv with: pip install fonttools brotli
node scripts/fetch-fonts.js --cjk           # CJK into assets/fonts/cjk (scripts/deploy.sh runs this when missing)
node scripts/fetch-fonts.js --index         # manifest only, from files on disk
node scripts/fetch-fonts.js --lock          # re-resolve newest versions (then rebuild)
node scripts/fetch-fonts.js --popularity    # refresh ranks
```

Packages come from npm: `@fontsource-variable/<id>` when it has a weight axis, else `@fontsource/<id>` (400 and 700, italics for `i` rows). Tarballs are checked against the lock's SHA-512. Only these subsets ship: latin, latin-ext, vietnamese, cyrillic, greek, devanagari, bengali, tamil, telugu, gujarati, gurmukhi, kannada, malayalam, arabic, hebrew, thai (cyrillic-ext, greek-ext, math and symbols are left out).

### Licence rules (enforced by the script)

A family is built only when the package's `metadata.json` licence, its `package.json` licence and the text of its `LICENSE` file agree and are OFL-1.1, Apache-2.0, MIT, BSD or ISC. Ubuntu Font Licence text is rejected. Only Google Fonts families via Fontsource are used: no Fontshare/ITF, no "free for personal use" foundries. Font files are copied byte for byte. `LICENSE.txt` in each folder = the copyright line + the package's full licence text. Preview subsets are modified fonts, so they are renamed inside (`LE Preview <n>`) and registered under internal names (`LEP <slug>`), never under a Reserved Font Name.

Left out on purpose: Ubuntu and Ubuntu Mono (Ubuntu Font Licence), Fontshare families (Satoshi, General Sans, Clash Display: ITF licence), Montserrat Alternates and other close duplicates (budget), Material icon fonts (not text), Noto Color Emoji (size), extra CJK families (one per language).

### Adding a family

1. Add a row to `scripts/fonts/families.js` (exact Google Fonts name; style; kind; one to three feel ids from `trust calm friendly playful elegant bold urgent tense nostalgic technical`).
2. `node scripts/fetch-fonts.js --only "Family Name"` (resolves and pins it, builds it, rewrites the manifest).
3. `--previews`, then `node tests/run.js fonts`.

### JustEdit originals

The originals (the twenty of F2 and the twelve display faces below) are registered at load time by `assets/js/le-fonts-originals.js` through `LE.fonts.register(list, { collection, source })`. Registering fetches nothing: the families join `list()` and `css()` at once and the index when it first loads. Files stay in `assets/fonts/originals/<slug>/` (woff2 for the browser; `LE.fonts.bytes` decodes the woff2 like any library face, so PDFs go through the same `fontFileForPdf` step). The picker's "JustEdit originals" view shows their one-line descriptions and an intent filter (attention, trust, positive feeling, tension); names are drawn with the real regular face (16–28 KB each) rather than preview subsets. `LE.fontsOriginals` stays for the `/fonts/` specimen page. Sizes for "Save for offline" are an estimate (18 KB per face) because the shim's compact list has no byte counts.

### Display and poster originals (November 2026)

Twelve more originals for headlines and posters, in the genres shown on the owner's six reference sheets (`justedit-media/font-references-2026-11-18/1.webp`–`6.webp`, type specimens from independent foundries). The sheets were studied for **genre only**: nothing was traced, auto-vectorised or measured, no names or signature letters were reused (tests/fonts-display.test.js rejects the reference fonts' names), and every family is a parameter set for our own pen plus constructed treatments. Licence: the same as the first twenty (`JustEdit-Proprietary (pending owner decision)`, `LICENSE` in each folder; the owner may switch all originals to SIL OFL 1.1).

| Family | Genre | Faces | Reference sheets (genre) | Specimen |
|---|---|---|---|---|
| Polestack | Ultra-condensed heavy grotesk | 400, 700 (blacker, a little wider) | 1, 4, 6 | [polestack](fonts-display/polestack.webp) |
| Gildmore | Fat-face ball-terminal serif | 400, 400i, 700, 700i | 1, 3 | [gildmore](fonts-display/gildmore.webp) |
| Razorquill | Sharp wedge serif | 400, 400i, 700, 700i | 1, 3, 5 | [razorquill](fonts-display/razorquill.webp) |
| Blimpwell | Inflated balloon display (made for chrome and gradient effects): every stroke inflated on its own so joins pinch like knotted balloons, pillowy swell, rounded ends, slight bounce | 400, 700 (blown up further) | 2, 3, 6 | [blimpwell](fonts-display/blimpwell.webp) |
| Cratemark | Stencil | 400, 700 | 2, 4 | [cratemark](fonts-display/cratemark.webp) |
| Deepset | 3D block display | 400 (solid face), 700 (outline face over the block) | 1, 2 | [deepset](fonts-display/deepset.webp) |
| Glintwire | Inline (engraved / chrome highlight) | 400, 700 | 2, 6 | [glintwire](fonts-display/glintwire.webp) |
| Slabhouse | Wide brutalist / techno caps | 400, 700 | 1, 2, 6 | [slabhouse](fonts-display/slabhouse.webp) |
| Nibgrave | Blackletter-inspired display (broad nib on a faceted skeleton) | 400, 700 | 1, 3 | [nibgrave](fonts-display/nibgrave.webp) |
| Syrupdrop | Psychedelic melt and drip: swaying outlines, drips from the baseline and bars, drops, `calt` alternates | 400 (+ 52 `.alt` letters) | 4, 6 | [syrupdrop](fonts-display/syrupdrop.webp) |
| Gatecode | Soft-corner monospace (600-unit cell, slashed zero) | 400, 700 | 1, 3 | [gatecode](fonts-display/gatecode.webp) |
| Jollyhop | Hand-brushed display: pressure (lands heavy, lifts thin), diagonal contrast, brush-edge irregularity, baseline bounce, `calt` alternates | 400 (+ 52 `.alt` letters) | 1, 2, 4 | [jollyhop](fonts-display/jollyhop.webp) |

Contact sheet of the set: [fonts-display/all.webp](fonts-display/all.webp).

- **Coverage** (every face): ASCII, Latin-1, Latin Extended-A, Ș ș Ț ț, the curly quotes, dashes, guillemets, bullets, ellipsis, € £ ¥ ¢ ₹ © ® ™ °, fractions and superiors: 382 glyphs. Kerning is class-based GPOS (1,300–3,500 pairs; none in the monospace). Vertical metrics are shared with the first twenty (UPM 1000, ascender 950, descender −250, line gap 0) so swapping fonts never moves the line box.
- **How they are built**: `tools/typefoundry/families_display.py` (parameters, `REFS` = which sheet showed each genre) and `build_display.py` (`py -3.13 tools/typefoundry/build_display.py`, about a minute; then it rewrites `assets/data/fonts-originals.json` and the compact list in `le-fonts-originals.js` through `build_all.write_manifest`). The pen is the existing typefoundry skeleton/pen engine; the display treatments are in `tf/effects.py` and run on each finished letter before spacing, so spacing, kerning and accents see the final shape: `outline`, `inline` (a hairline carved at a fixed depth), `extrude` (the letter's own silhouette swept into a block, separated by a white gap), `stencil` (a bridge through every counter plus listed bridges for letters without one), `inflate` (grow with round joins, then soften; accents move up by the same amount), `drip` (an optional sideways sway of the outline, then drips from every downward-facing edge with clear space below: the baseline into the descender zone and, shorter and thinner, crossbars and counter ceilings; a bar drip never reaches the ink below it (max 55% of the gap), drips keep 1.8 widths apart, at most four per letter, stop at -245, never on punctuation and no baseline drip under letters that take a cedilla or ogonek; filleted roots, swollen drop ends, some detached drops), `rough` (smooth seeded brush-edge noise of a few units on an evenly resampled outline), `softcorner`, and (available but unused so far) `pixel`, `notch`, `spikes`, `drybrush`. New `Style` switches: `fx`, `mono` (fixed cell, wide letters narrowed), `kern` (strength), `wedgefill` (wedge serifs anchored at the stem centre), `spacemin`, `balloon` (each stroke offset and rounded on its own before the union, so joins keep a pinched crease; pin-holes are dropped), `swell` (a stroke fatter mid-way than at its ends), `brush` (per-stroke seeded pressure: press on landing, taper on lift), `alts` (a second drawing of A-Z a-z under a new seed as `<letter>.alt`, kerned with its base, and a `calt` rule `sub @base @base' by @alt` so every second letter of a run alternates and doubled letters never match). Instances can be any weight class and italic (`400i`, `700i`); non-RIBBI styles get typographic family names. Every TTF and WOFF2 passes OTS.
- **Files**: `assets/fonts/originals/<slug>/<slug>-<face>.woff2` (browser) and `.woff` (PDF path), `family.json` (genre, tags, categories `Display`/`Poster`, refs, parameters), `LICENSE`. 66 instances in all originals: 1.4 MB woff2 (display faces up to 62 KB: Jollyhop's resampled brush edge and alternates). Nothing is precached: a face downloads the first time a design uses it (same `le-fonts-v1` runtime cache), so the whole-editor download is unchanged.
- **In the app**: they register with the other originals (intent `display`, collection `display`); the picker's "JustEdit originals" view has a **Display & poster** chip (`data-le-help="fonts.display"`, help in `assets/data/help/fonts-new.json`), search matches their tags and genre (stencil, 3d, inline, drip, balloon, gothic, mono, condensed …), italics load through `LE.fonts.load(family, { italic: true })`, and `/fonts/` has a "Display and poster" group. `le-fonts-originals.js` now picks the nearest face a family has (some have only 400) and understands italic keys.
- **Specimens**: `py -3.13 tools/typefoundry/display_sheets.py OUT` writes one HTML sheet per family plus `all.html` (fonts embedded); shoot them with Chromium (`tools/typefoundry/shoot.js`) and keep WebP copies in `docs/fonts-display/`.
- **Reworked (owner review, Nov 2026)**: Syrupdrop, Blimpwell and Jollyhop were rebuilt after the first versions read as plain rounded sans; the earlier specimens are in git history (`docs/fonts-display/*.webp` before this change).
- **Dropped**: Grooveway (70s ink-trap caps: the traps did not read), Honeyfold (soft serif: serifs vanished under the rounding), Gougewood (woodcut: notches read as damage) failed review; Stiltwalk, Girderline, Rallyline, Tallrigg, Boxtone, Orbitfold, Thornhex, Bitstead, Pixelgrave and Scrubhand were started from a text-only genre list and removed on the owner's decision (fonts only from real reference images). Retro script was not attempted (needs connected skeletons the engine does not have).
- **Tests**: `tests/fonts-display.test.js` (manifest, names, every face draws every basic Latin and Latin-1 letter with no fallback, kerning, on-demand loading, picker, PDF embedding incl. an italic), the Syrupdrop/Jollyhop alternates, drip rules and Blimpwell extents (fontkit layout and bounding boxes), and the shared checks in `tests/fonts-originals.test.js` (coverage, metrics, OTS, studio, specimen page).

### Display set 2: brand, poster and retro originals (November 2026)

Ten more originals from the owner's second reference set (`justedit-media/font-references-2026-11-18/set2/9.webp`–`11.webp`, specimen sheets of about 27 commercial display faces). The images were studied for **genre only** (proportions, contrast, terminals, rhythm, mood): nothing was traced, auto-vectorised or measured, no signature letter was recreated, no reference name is reused (`tests/fonts-set2.test.js` checks), and every name was searched for collisions with known fonts (Gridbit was taken, so the pixel faces are Tessbit). Genres already covered by the first display set (balloon, bubbly brush, stencil, soft mono, ultra-condensed heavy, drip …) were left out. Licence: the same as every original (`JustEdit-Proprietary (pending owner decision)`, `LICENSE` in each folder).

| Family | Genre | Faces | Reference image | Specimen |
|---|---|---|---|---|
| Orbitline | Geometric sans, hairline to black | 100, 300, 400, 400i, 700, 900, 900i | 9, 10 | [orbitline](fonts-set2/orbitline.webp) |
| Kantgrid | Tight Swiss grotesk | 400, 700, 900 | 9 | [kantgrid](fonts-set2/kantgrid.webp) |
| Pudgewell | Friendly rounded bold sans (with the Puffy sticker and Chrome bubble text styles) | 400, 700, 900 | 11 | [pudgewell](fonts-set2/pudgewell.webp) |
| Stiltline | Ultra-tall condensed sans (790-unit caps) | 400, 700 | 9 | [stiltline](fonts-set2/stiltline.webp) |
| Buttonhead | Chunky black with dot counters | 700, 900 | 10 | [buttonhead](fonts-set2/buttonhead.webp) |
| Kerfline | Retro wide display with notched joins | 400, 700 | 9 | [kerfline](fonts-set2/kerfline.webp) |
| Billbox | Boxy semi-condensed poster caps | 400, 700 | 9 | [billbox](fonts-set2/billbox.webp) |
| Hewnblock | Woodcut notched block display | 400, 700 | 11 | [hewnblock](fonts-set2/hewnblock.webp) |
| Tessbit Mono | Pixel monospace (5 × 7 grid, drawn cell by cell) | 400, 700 | 10 | [tessbit-mono](fonts-set2/tessbit-mono.webp) |
| Tessbit Dot | Dot-matrix / LED (the Tessbit bitmaps as round dots) | 400 | 10 | [tessbit-dot](fonts-set2/tessbit-dot.webp) |

- **Coverage**: the same 382-glyph set as the first display set for the constructed families (ASCII, Latin-1, Latin Extended-A, Ș ș Ț ț, quotes, dashes, guillemets, € £ ¥ ¢ ₹ © ® ™ °, fractions, superiors); the pixel faces have 348 hand-drawn or stacked glyphs covering the same code points. Shared vertical metrics (UPM 1000, 950/−250, gap 0). Class kerning 650–2,000 pairs (none in the pixel monospace). 26 instances, about 390 KB of woff2 in all (6–20 KB a face).
- **How they are built**: `py -3.13 tools/typefoundry/build_set2.py [--only slug]` (about three minutes for all). Parameters and metadata: `tools/typefoundry/families_set2.py`. Engines in `tools/typefoundry/set2/` (new files; `tf/` is reused unchanged for spacing, kerning, accent composites and tables):
  - `kit.py` + `geo.py` + `geo_sym.py`: a **constructive** engine. Each glyph is built like a geometric display face in a vector editor: superellipse rings (squareness `sx` from 2, round, to 9, boxy), stems and bars, diagonals as quads with horizontal ends, terminals cut by half-planes (`h` horizontal, `v` vertical or an angle), united with exact Clipper booleans, so a 22-unit hairline and a black use the same construction and heavy weights never break. Letters, figures, punctuation, symbols, currency and special Latin letters are all constructed; accents are constructed marks placed by tf's composites.
  - `fx.py`: polygon treatments after drawing and before spacing: `dotcounter` (close each counter, punch a small horizontal oval at its pole: Buttonhead), `notch` (narrow V cuts into acute inside corners: Kerfline), `woodcut` (seeded bites along outer edges and chipped corners, counters untouched: Hewnblock).
  - `pixel.py` + `pixel_glyphs.py`: the pixel monospace. Bitmaps drawn by hand (five by seven, 100-unit cells, 600-unit advance); accented letters stack a mark bitmap one row above the letter; styles `square` (merged outlines), `bold` (cells widened by 0.42) and `dot` (round dots).
  - `build.py`: drives tf's `build_font` with the constructed glyphs and any weight class, italic flag and typographic family names. Italics are 11-degree obliques.
- **Outputs**: `assets/fonts/originals/<slug>/<slug>-<face>.woff2` and `.woff`, `family.json` (genre, ref, tags, categories, styles, `"set": "display-2"`), `LICENSE`. The build appends the set to `assets/data/fonts-originals.json` (entries with `"set": "display-2"` are replaced, the rest is left alone), rewrites the list between the set-2 markers in the second block of `assets/js/le-fonts-originals.js` and writes the cards between `<!-- BEGIN originals set-2 -->` markers on `/fonts/`. If `build_all.py` rewrites the manifest, run `build_set2.py` (or `python -c "from build_set2 import write_manifest; write_manifest()"`) again.
- **In the app**: registered by the second block of `le-fonts-originals.js` (intent `poster`, collection "JustEdit originals"); the picker's originals view has a **Brand & retro** chip (`data-le-help="fonts-set2.chip"`, help in `assets/data/help/fonts-set2.json`); search matches tags and genre (pixel, woodcut, geometric, rounded, condensed …). Nothing is precached; a face downloads the first time it is used. Text panel presets **Puffy sticker** and **Chrome bubble** (two layers: an outlined Pudgewell word over a dark offset copy). Twelve typographic gallery templates (`scripts/design-templates/fonts-set2.js`) and nine text layouts (`o2-*` in `scripts/build-text-layouts.js`, which now also accepts originals).
- **Tests**: `tests/fonts-set2.test.js` (manifest and names, every face draws every basic Latin and Latin-1 character with no fallback, kerning and weight order, on-demand loading, picker chip and search, PDF embedding of every family, the two text presets) plus the shared checks in `tests/fonts-originals.test.js`.
- **Not done**: a soft 70s serif, the flared 80s condensed serif, the dry-brush script and the pixel blackletter from the same sheets need curve-and-serif or brush skeletons the constructive engine does not have yet.

The older, folder-scanning route below (meta.json) still works for families added by hand:

Put `assets/fonts/originals/<slug>/meta.json` (`{ "family", "style", "kind", "feel": [...], "wght": [min, max]?, "license", "copyright", "version" }`), `LICENSE.txt`, and `<slug>-wght.woff2` / `<slug>-wght-italic.woff2` or `<slug>-400.woff2`, `<slug>-700.woff2`, `<slug>-400-italic.woff2`, then `node scripts/fetch-fonts.js --index` and `--previews`. They get `source: "justedit"`, collection `originals`, and the picker's "JustEdit originals" view (hidden when there are none).

## Site faces

The site's own heading and text faces (LE Display from Fraunces, LE Text from Figtree) are Latin subsets made from this library's copies and kept in `assets/fonts/`, not here; see docs/DESIGN.md, "Type". Changing them does not change the library.

## Budget

Before: 9.4 MB for 44 families (woff2 latin/latin-ext + one WOFF per face). Now: 31.5 MB of woff2 for 253 families (125 KB average; 123 are variable, so one file covers every weight; the 10 with an optical-size axis keep it, as Google Fonts serves them), 1.2 MB of licence texts, 0.5 MB of previews, about 0.5 MB of manifest data; the 44 old WOFF files (5.9 MB) are removed. The repository stays under 300 MB; the largest single font file is 0.2 MB. The CJK families add 17.3 MB and are not in git (`--cjk`). Each person downloads only what they use: a typical Latin font is 50–120 KB.

## Loading

- Nothing on first load: `le-fonts.js` holds names only. The index loads the first time a font or the picker is used.
- `load(family, { weights, italic, scripts, text })` fetches only the slices whose `unicode-range` the text touches. The old form `load(family, weight, italic)` loads latin + latin-ext (and the family's own script for script families).
- Missing letters: the studio hook calls `prepare(family, text)` for every text layer; letters of a script the family lacks are drawn by a library family for that script (Noto Sans/Serif + script, Noto Sans JP/KR/SC/TC), `css(family)` lists it after the family, and the person is told once.

## Storage

Two caches, both in the storage manager's Fonts category, per family with size and remove:

- `le-fonts-v1`: fonts fetched when used (the service worker stores them; least recently used are trimmed past 120 MB, and "Free up space" may remove them). They download again when needed.
- `le-fonts-saved-v1`: never trimmed automatically. Filled by **Save for offline** (per font from the selected text's card, per collection or everything in "Saved on this device"), and automatically with the slices used by the open design (download policy, `docs/DOWNLOADS.md`: default mode keeps them without asking; "Always ask first" asks once through `LE.downloads`). So a saved design always opens with its fonts offline.

PDF text faces: Plus Jakarta Sans, Lora, JetBrains Mono and Manrope (about 575 KB) are saved quietly once per device, when the Basic editor or Everything pack finishes or at the first idle moment in automatic mode (`LE.fonts.keepPdfFaces()`), so Convert to PDF, the invoice maker and the bulk tools set real text offline after a first visit.

`LE.fonts.sizeOf('all')` answers synchronously with a number generated into `le-fonts.js` (the download manager lists packs with it); other targets give a number once the index is loaded, else a Promise. `saveOffline(target, onProgress, { track: true })` shows the shared download chip (the picker passes it; LE.downloads' own packs track themselves).

Collections and "everything" go through `LE.downloads.request(...)` (fallback without it: no question up to 60 MB). Picking a font never asks. `saveOffline` reports total bytes in its first progress call, uses `LE.downloads.track` when present, and resumes: files already saved are skipped.

## PDF

`LE.fonts.bytes(family, weight, italic[, text])` is the source-format step in front of `le-pdf.js` `embedFont()`: it decodes the face's woff2 slices to TrueType (vendored Google WOFF2 decoder in WebAssembly), for a variable font makes a static instance at the weight (fontkit variation outlines and advances, composites flattened, hinting and variation tables dropped, OS/2 weight set), and merges the slices with the main script's slice first (its glyph ids, GSUB/GPOS and kerning untouched; others appended with a new cmap). Static single slices are returned as decoded. Checked: all 253 families at 400 and 700 decode, build and embed in pdf-lib with Latin text; Onest's variation data is unreadable by the vendored fontkit, so it embeds at its default weight.

Known: the vendored fontkit (`@pdf-lib/fontkit` 1.1.1 UMD) references `regeneratorRuntime` during contextual GSUB layout, so Devanagari, Bengali and other shaped scripts fail inside pdf-lib's `drawText` (the custom font is then replaced by a standard font). CJK families need the text passed as the 4th argument.

## API (`LE.fonts`)

Kept: `list()`, `load(family, weight, italic)`, `css(name)`, `bytes(...)`, `isOffline(family)`, `saveAllOffline(onProgress)`, `ensurePreview(family)`, `previewCSS()` (now empty).
New: `register(list, opts)`, `keepPdfFaces()`, `ready()`, `find(name)`, `list(filter)` (`style, feel, script, collection, q, source, favourites, recent, families`), `search(q)`, `load(family, opts)`, `prepare(family, text, opts)`, `missing(family, text)`, `fallbacks(family)`, `preview(family)`, `pairs(family)`, `collections()`, `recent()`, `favourites()`, `setFavourite(family, on)`, `sizeOf(target)`, `saveOffline(family | collectionId | 'all' | [families], onProgress)`, `removeOffline(...)`, `keep(families)`, `usage()`, `details(family)`, `cjkAvailable()`, `on(fn)`, `labels`.
