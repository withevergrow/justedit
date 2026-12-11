# Light first load (roadmap L1)

Owner, 12 November 2026: "making this whole setup very light weight initially and unlocking features to download as people use
them in the background." The Design Studio, the PDF Studio and the home page load a small **core** first. Everything else loads
when it is first used, when a link or a document needs it, or in the background once the device is idle. Offline nothing
changes: the worker still keeps every file of the installed app (see "Offline" below).


## Size rule (owner, 18 November 2026)

- Before a page is ready, its scripts and styles together stay under **4 MB** (raw, uncompressed). `tests/loading.test.js` enforces it per page.
- The whole editor (code, data, fonts and other media) may be up to **40 MB**, raster images excluded; under that it downloads whole on the first visit (`scripts/build.js` `WHOLE_EDITOR_LIMIT`, docs/DOWNLOADS.md).
- The older per-KB first-load budgets below are history: deferring modules is still good practice, but no longer a gate.

## Budgets (`tests/loading.test.js`)

gzip (level 9) of what the page's HTML loads before it is interactive: `<script src>` that is not `async` (defer counts) and
`<link rel="stylesheet">`. Raise a budget only with a reason written here.

| Page | JS | CSS | Total | Budget (JS / CSS / total) | Before (12 Nov) |
|---|---|---|---|---|---|
| `/studio/` | 198 KB | 41 KB | **240 KB** | 201 / 44 / 242 KB | 551 + 72 = 623 KB |
| `/pdf-studio/` | 242 KB | 41 KB | **283 KB** | 248 / 44 / 290 KB | 490 + 59 = 549 KB |
| `/` (home) | 14 KB | 30 KB | **44 KB** | 20 / 34 / 90 KB | 13 + 30 KB, plus 83 KB of install/support/download code before the load event |

The studio's target is 240 KB (it was 250 until 13 November); it sits right at it, so the next module that grows the core must
give something back. The PDF Studio and home rows are the 12 November measurements; their budgets are in "Budget changes".

## The core

**Design Studio** (`studio/index.html`, in order): `app.js`, `le-engine.js`, `le-load.js`, `le-objects.js`, `le-project.js`,
`le-fx-boot.js`, `le-studio-panels.js` (the everyday panels: Design's frame, Elements, Text, Uploads, Draw, Adjust, Filters,
Effects, Edit, the Apps list), `le-studio-lazy.js` (the loader map), `le-studio.js`, `raw/le-raw-studio.js`; styles
`app.css` (all five themes' tokens stay here), `le-objects.css`, `studio.css`. That is enough to open or drop a photo, see it,
pan and zoom, adjust, filter, crop, add shapes, undo, autosave and restore.

**PDF Studio** (`pdf-studio/index.html`, all `defer`): `app.js`, `le-engine.js`, `le-objects.js`, `le-fonts.js`,
`le-fonts-originals.js`, `le-assets.js`, `le-pdf.js`, `le-pdf-studio.js`, `-color`, `-panels`, `-graphics`, `-office`,
`le-load.js`, `le-pdf-studio-lazy.js`; styles `app.css`, `le-objects.css`, `pdf-studio.css`. That is the viewer and the everyday
panels (Pages, Edit, Sign, Forms, Tools, Convert, Export). pdf.js, pdf-lib and fontkit load when a PDF opens (`LE.pdf.ready()`),
as before.

**Icon motion** (pass 5): `le-icon-motion.css` (about 4 KB gzip) and `le-icon-motion.js` (about 2 KB) load from `app.js` when the
page is idle after the load event, or at the first pointer or key use; never as tags, never before first paint (`tests/icon-motion.test.js`).

**Every page** (`app.js`): `le-pwa.js`, `le-support.js`, `le-downloads.js` and their CSS now load **after the load event**, when
the main thread is idle (`window.__leLate`). `le-pwa.js` is the always part (15 KB; it was 32): install state, the install
prompt, notices, worker registration, updates and update safety, limits, launch files. The storage manager, the storage report
and clearing, backup, erase and the install chooser are `le-pwa-more.js` (20 KB), which `le-pwa.js` loads on first use: Install
app, Storage, `?storage=1`, `#storage`, a low-space notice's buttons, or a call to `LEPwa.openStorage`, `openChooser`, `report`,
`plan`, `freeUpSpace`, `clearCategory`, `trimVersions`, `enforceLimits`, `backup`, `eraseEverything`, `repairAppFiles` (each
answers with the same promise as before; `install()` now answers once the chooser is open). The housekeeping pass (limits, at
most every 6 hours, when idle) also loads it. The code was moved, not rewritten; the update functions are untouched. They load at once for `?install=`, `?storage=1`, `#storage`, `?share-target=`,
`?shared=`, or when Install app / Storage is tapped before they arrived (the tap is then carried out). The install prompt is still
caught early by `app.js`; the worker registers a moment later than before; update safety is untouched.

No vendor library (fontkit, SheetJS, pdf-lib, pdf.js and its worker, mammoth, html2canvas, JSZip, the WOFF2 decoder) is requested
before a studio is interactive: they were already loaded through `LE.lazy` where they are used (PDF export, office files, fonts).
No font or image blocks the first paint: the default theme uses system fonts, `@font-face` rules use `font-display: swap`, and
the home page's only preload is its hero picture.

## The mechanism: `LE.modules` (`assets/js/le-load.js`)

A page's loader map declares each deferred module with `LE.modules.defer({...})`. Modules run one after another on one chain (a
dependency always runs first), CSS before script, so a panel is never drawn unstyled. Their files download side by side
(10 Dec 2026): the moment a module is asked for, `need()` adds a `<link rel="preload" data-le-hint>` for its script and
stylesheet and for every dependency's, and the chain's own tags then use those downloads (each file is still fetched once;
a hint is removed when its file has run or failed). Before, a file was requested only when the one before it had run, so
five modules paid five round trips in a row. A link that opens a panel (`?tool=collage`, `?panel=documents`) hints the
module that owns the panel while the map is read, before the studio has booted; it still runs only when the panel opens. A failed download is never cached: the tag is
removed and the next request (Try again, the next tap) asks the network again. `LE.lazy` (in `le-objects.js`) and `le-pdf.js`'s
script loader now do the same.

When a module arrives after the studio booted:

- `init` hooks it added run once with the studio context; `ready` hooks run once with the boot result if the studio was already ready;
- calls to hooks listed in `replay` (a shortcut pressed before it arrived) are replayed to the module's own hooks;
- the rail is redrawn; the toolbar too when `retool` is set; the open panel re-renders when it belongs to the module (`panels`,
  `wrap`, `rerender`); `after(ctx)` runs. The rail and toolbar redraw once per burst of modules (10 Dec 2026): at once for
  a module that arrives alone, otherwise after a 120 ms gap (400 ms at most), and never between a pointer going down and
  its click. Opening Text used to redraw the rail 16 times in 1.5 s (one per module), which could take the button from
  under a tap; it is now 2.

| Option | Meaning |
|---|---|
| `id`, `src` | Required. `src` is relative to the page. |
| `css` | Its stylesheet, loaded before the script (and so before its first render). |
| `deps` | Module ids that must run first (`tools` needs `color`; `agent` needs `design`). |
| `label` | Plain words for "Downloading …" and errors. |
| `panels: { id: 'Title' }` | Panels the module provides. Until it arrives, the panel opens at once with a skeleton (`.skel` from `app.css`), loads the module and swaps in the real panel; on a slow network the skeleton says "Downloading …"; on failure it says so in plain words with **Try again**. Deep links (`?tool=`) and `openPanel(id, opts)` work with it. |
| `wrap: { panelId: fn(opts, ctx) }` | Views the module adds inside another panel; those views wait for it (with the same skeleton and retry). |
| `queue: 'onRecipeFile'` | A handler the module puts on `ctx.S` when its panel renders; calls made before it arrives are replayed. |
| `cmds: ['copyStyle']` | `data-cmd` commands the module registers. A stub loads the module, then runs the real command. |
| `on: ['select']` | Hooks that are the trigger to load (the first selection loads the modules that add selection tools). |
| `replay: ['key']` | Hooks whose calls are kept and replayed once it is there. |
| `retool` | Redraw the toolbar after it loads (it adds toolbar buttons). |
| `doc: fn(pages, project)` | Documents that need it. `ctx.startProject` (restore, open, import, design files) and version previews call `LE.modules.forDoc(project)` and wait for these before the first render — the same idea as `LE.fxBoot` for Expert data. A module that cannot load (offline and not kept) does not stop the document opening. |
| `param`, `hash`, `when` | Load at once: a URL parameter (`?make=`, `?agent`, `?link=`), a hash (`#d=`, `#ops=`), or a test (a session to resume). |
| `idle: rank` | Warm it when the device is idle (lower first). Without it, a module loads only when asked. |
| `features` | `LE.downloads` usage ids that move it up the warm-up order (panel ids count as `studio.<panel>` already). |

API: `LE.modules.need(id)`, `needAll(ids)`, `forDoc(doc)`, `loaded(id)`, `state(id)` (`waiting`, `loading`, `loaded`, `error`),
`list()`, `on(fn)` (also a `le-load` window event), `interactive()` (the PDF Studio calls it on load; the Design Studio's `ready`
hook does), `warmStatus()`.

**Warm-up.** It starts at the first pointer, key or touch after the app is interactive, or 5 s after it, whichever is first, then
loads one module per idle slot, most-used first (`LE.downloads` usage signals from the last 30 days, then `idle` rank). It never
runs offline, on a metered or data-saver connection (`navigator.connection` `saveData`, `cellular`, `slow-2g`/`2g`/`3g`), on a
device with under 2 GB (`navigator.deviceMemory`) or `LE.perf.level() === 'low'`, or when downloads are set to "ask"
(`LE.downloads.mode()`). `window.LE_LOAD_NO_WARM = true` turns it off (tests).

## The Design Studio's map (`assets/js/le-studio-lazy.js`)

Sizes are gzip, script + CSS.

| Module | File | KB | Loads on | Warm rank |
|---|---|---|---|---|
| `fontlib`, `fontorig` | `le-fonts.js`, `le-fonts-originals.js` | 15, 4 | first edit or selection; Text panel; a document with text (scene redrawn after) | 0 |
| `assets` | `le-assets.js` | 19 | first edit or selection; Elements panel; a document with icons, stickers or library shapes | 0 |
| `export` | `le-studio-export.js` + css | 23+3 | Download panel; `ctx.exportImage`; a carousel document | 0 |
| `tools` | `le-studio-tools.js` + css (moved from studio.css) | 15+2 | first selection; format painter, QR, rulers commands; shortcuts (replayed); rulers left on; a document with frames | 1 |
| `pages` | `le-studio-pages.js` + `studio-pages.css` (the page strip, the Pages panel grid, page menus, page undo; docs/PANEL-UX.md "Pages") | about 12+2 | the first page shown (any design); before the first draw of a multi-page design; the footer Page button (`pages` command); the Pages panel | 0 |
| `ctxmenu` | `le-studio-ctxmenu.js` + css (round 4: right-click menu, long press, Shift+F10; "change all" suggestion) | 10+1 | first selection; a right-click on the canvas (a stub in the map listens from the start); Cut, Copy, Paste, Select all commands; Shift+F10 and Ctrl+A (replayed) | 1 |
| `findtext` | `le-studio-findtext.js` + `studio-findtext.css` (find and replace text: Replace all › Text; docs/PANEL-UX.md "Find and replace text") | 21+4 (7+1.5 gzip) | Replace all › Text; the `findText` command (Ctrl+F, Ctrl+H: a stub in the map listens from the start; the canvas menu's Find and replace text) | 5 |
| `links` | `le-studio-links.js` + `studio-links.css` (links on layers: the Link popover, the toolbar chip and selection badge of a linked layer, PDF link annotations, `LE.studioLinks.boxes` for Present; docs/FORMAT-DESIGN.md "Links") | 21+2.4 (7.7+1.1 gzip) | the `link` / `unlink` commands (More, right-click, Ctrl+K: the key stub lives in the map); a design with a link when it opens; a PDF download with a link (`P._pdfLinks` in the map waits for it) | 6 |
| `qr`, `qrui` | `le-qr.js`, `le-qr-ui.js` + `qr.css` (docs/QR.md) | 16, 15+2 | the QR dialog (Add or Edit QR); a QR code pasted from the tool page; a design or agent layer with `qr` settings and no `svg`; a maker asked for a QR look. The decoder (`assets/vendor/jsqr.js`, 55) loads with the first check | — |
| `fonts` | `le-studio-fonts.js` + css | 9+2 | Fonts panel | 1 |
| `textlayouts` | `le-studio-textlayouts.js` + css; data `assets/data/text-layouts.json` (158 KB, 28 KB gzip, fetched on first open; built by `scripts/build-text-layouts.js`) | 12+1 | Text panel (a skeleton until it arrives); dragging a layout card. Card previews load each layout's fonts only when the card scrolls into view | 3 |
| `panels2` | `le-studio-panels-more.js` + css (moved from studio.css) | 15+2 | Design's tabs (text layouts, Resize, Size history: a skeleton under the tab bar until it arrives); Position (arrange, layers); Your designs; Version history; Performance; Apps → Watermark, Meme, Palette, Metadata, Before / after, Upscale, Contact sheet | 1 |
| `color` | `le-studio-color.js` + css (moved) | 23+2 | colour picker (`_colorPop`); Replace, Brand kit; dep of tools, icons, background | 2 |
| `privacy` | `le-studio-privacy.js` + css | 7+1 | first selection; Elements; Redact; Apps → Metadata; redaction commands; a document with redactions | 3 |
| `background` | `le-studio-background.js` + css | 14+2 | first selection; Background panel; its commands; a document with an image background | 4 |
| `bgkeep` | `le-studio-bgkeep.js` (backgrounds stay editable: Edit map / Edit gradient / …, Make it an element; styles in `studio-background.css`) | about 4 | with `background` (its dependency); the `bgkeep` command | with `background` |
| `mapcolors` | `le-studio-maps-colors.js` (the map maker's Colours section; styles in `studio-maps.css`) | about 2 | with `maps` (its dependency) | — |
| `patterns` | `le-studio-patterns.js` + css (needs `background`) | 9+2 | Background → Patterns (a skeleton until it arrives); `patternEdit`, `patternMaker`; a document with an icon / emoji pattern or a patterned shape. Its drawing code `le-motif.js` (5) is not in the map: `LE.motifBoot` (le-objects.js) loads it the first time a page or an export draws a pattern or a letter shape; the ready-made list is `assets/data/motif-presets.json` (70 KB raw, fetched on first open) | 9 |
| `shapescool`, `shapeslib`, `shapestudio`, `shapelab` | `le-shapes-cool.js`, `le-shapes.js`, `le-shape-studio.js` + `shape-studio.css`, `le-studio-shapelab.js` + css (docs/SHAPES.md) | 31, 84, 45+21, 8+2 (raw KB) | the Shape studio dialog (`shapeLab`, `?tool=shape-studio`, the Open the Shape studio tile, Edit shape); a tap on a Shapes from maths tile. The shelf in Elements › Shapes is drawn from `le-studio-lazy.js` with the published family pictures, so it loads no script | — |
| `wordartlib`, `wordartstudio`, `wordartlab` | `le-wordart.js`, `le-wordart-studio.js` + `wordart-studio.css`, `le-studio-wordartlab.js` (docs/WORDART.md); each style is `assets/js/wordart/<id>.js`, fetched by `LE.wordart.load(id)` when first picked | 15, 27+13, 6 (raw KB); styles 35 to 80 each, 510 in all | the Word art studio dialog (`wordArt`, `wordArt:<style>`, `?tool=word-art`, Apps › Word art studio, a style found by the Apps or Ctrl+K search, Elements › Word art, Edit word art). The Elements tile and its search rows are drawn from `le-studio-lazy.js` with published pictures (`assets/photos/wordart/`, on demand), so they load no script | never warmed |
| `mockuplib`, `mockupstudio`, `mockuplab` | `le-mockup.js`, `le-mockup-studio.js` + `mockup-studio.css`, `le-studio-mockuplab.js` + css (docs/MOCKUPS.md) | 20, 31+10, 3+1 (raw KB) | the Mockup studio dialog (`mockupLab`, `?tool=mockup`, Apps › Mockup studio). Scene pictures (`assets/photos/mockups/`, on demand) load one scene at a time as it is picked | never warmed |
| `patternmaker` | `le-pattern-maker.js` (87 KB raw) + `studio-pattern-maker.css` (needs `patterns`, which brings `studiolab`) | never warmed | The pattern maker (a studio dialog on `LE.lab`: library of ready-made patterns, icon sets and icons; the live stage; settings) and the "Made from our icons" gallery. `le-studio-patterns.js` asks for it the first time the Patterns tab or the maker is shown. It then fetches `assets/data/pattern-sets.json` (18 KB: 35 themed sets and 24 ready-made looks) and only the icons the visible previews need (a small style pack such as `line`, or one `across/<icon>.json.gz` of about 30 KB, which holds the icon in all 34 styles so a style switch is free). Nothing of it is in the first load (`tests/patterns-next.test.js`) | on use |
| `gradients` | `le-studio-gradients.js` + css (needs `background`) | 9+2 | Background → Gradient (a skeleton until it arrives); `gradientEdit`; a document with a shape or text filled with a rich gradient. Its drawing code `le-gradients.js` (engine, 100 palettes, 134 ready-made gradients; about 25 KB gzip) is not in the map: `LE.gradBoot` (le-objects.js) loads it the first time a page, a fill or an export draws a rich gradient, and it runs itself as a worker for full-size renders. The core keeps only a whitelist sanitiser and a loader stub. Two more drawing parts left the core the same way (18 Nov, to keep the budgets): `le-redact.js` (blur and pixelate redaction; a solid cover is drawn until it arrives, which never hides less; `privacy` depends on it) and `le-text-arc.js` (text on an arc). `le-objects.js` loads each on its first draw and before any export that needs it | 9 |
| `collage`, `collagelib` | `le-studio-collage.js` + css, `le-collage.js` | 24+4, 6 | first selection; Design → Templates; Uploads → Stock; Apps → Collage; Replace photo; a document with slots | 5 |
| `icons` | `le-studio-icons.js` + css (moved) | 8+1 | the 34 icon styles in Elements; its commands | 6 |
| `xmas` | `le-studio-xmas.js` + `studio-xmas.css`; data `assets/data/xmas/` (built by `scripts/build-xmas.js`): `index.json` 6, `top.json` 29 (shelf and first rows), one file per art style 9–35, all gzip, fetched on use | 10+2 | Elements while the season is on (15 Nov to 6 Jan, device date: the shelf); Elements tab `xmas` (the collection; out of season a one-line entry in the core stub opens it); Elements search; the `xmasColors` command; a document with `xmas:` layers. The data is not precached: `^assets\/data\/xmas\/` belongs in `ON_DEMAND` (`scripts/build.js`) | never warmed |
| `cutout` | `le-studio-cutout.js` + css | 26+3 | first selection; Remove background; Apps → Thumbnail; its commands; a document with cut-outs | 6 |
| `aishimmer` | `le-ai-shimmer.js` + `le-ai-shimmer.css` | 16+2 (raw KB) | the "working on this device" overlay (a dotted, waving WebGL veil with a progress pill) over a photo while an AI tool runs: Remove background and the AI tools cards (`le-studio-cutout.js` run), Upscale, the Text behind subject preview. `LE.aiWorking(el, opts)` / `LE.aiWorkingLayer(c, id, opts)` answer at once and attach when it arrives. The recipe studio loads the same file with `LE.lazy` the first time a look or a download takes a moment; its Download panel (`le-recipes-export.js`) loads on the first Download or Batch tab | — |
| `recipes2` | `le-recipes-v2.js` | 7 | with `recipes` (its dependency): the reader for recipes 2.0, shared with the recipes page | — |
| `recipepacks` | `le-recipes-packs.js` | 5 | with `recipes` (its dependency): the occasion recipes (wedding, holidays, travel, corporate, party, family), shared with the recipe studio | — |
| `recipes` | `le-studio-recipes.js` + css | 17+4 | Recipes panel (`.jerecipe` launches queue onto it); Apps → Batch when the wizard is not registered; a document with a recipe look | 7 |
| `batch` | `le-studio-batch.js` + `studio-batch.css` (needs `recipes`, `lookslib`) | 22+5 | Batch edit, a full-screen wizard: Import (files, folders, drops; filters) → Choose (every recipe, filter and premium look as a live example, or the look of a photo in a design) → Edit (the workflow on one photo) → Review (apply to all, one or two photos at a time; per-photo touch-ups) → Export (zip in parts of 400 MB at most, or file by file; names and folders kept). Apps → Batch, `?tool=batch`, a recipe card's "Apply to many photos". `window.LEStudioBatch` | never warmed |
| `makers`, `makerslib` | `le-studio-makers.js` + css, `le-makers.js` | 12+2, 25 | the start screen's makers row (a skeleton until the studio is interactive and idle, or scrolled to); Apps → Make; `?make=`; a document with a maker page | 8 |
| `stock` | `le-stock.js` | 10 | Uploads → Stock | 9 |
| `aitools` | `le-studio-ai.js` + `studio-ai.css` (AI tools: every on-device AI tool in one panel, grouped by intent; it starts the other modules' tools: cut-out, text behind, upscale, auto-enhance, suggestions, Expert's Light and face liquify, the PDF Studio's Scan) | about 27+8 raw | the rail's AI tools item (after Draw; registered in the map with `P._rail`), the phone's More sheet, `openPanel('ai')`. Reads Cache Storage `le-models-v1` only when it already exists, to say Ready or Download N MB once | never warmed |
| `eraser`, `enhance` | `le-studio-eraser.js` (Remove objects) and `le-studio-enhance.js` (Enhance photo), both on the full-screen workspace `bench` (`le-studio-bench.js` + `studio-bench.css`), with their engines `inpaintlib` (`le-inpaint.js`, `le-inpaint-core.js`, worker `le-inpaint-worker.js`) and `enhancelib` (`le-enhance.js`, `le-enhance-core.js`, worker `le-enhance-worker.js`, and `upscalelib`) | on first use | `eraseObjects`, `enhancePhoto`; Apps → Remove objects, Enhance photo; `?tool=object-remover`, `?tool=photo-enhancer`. Their AI models download only when the person presses the button | never warmed |
| `stockui` | `le-studio-stock.js` + `studio-stock.css` (the stock gallery, docs/spec-collage-stock.md) | 27+6 (the collage module lost 4 KB of old stock code) | Uploads → Stock; the replace and background photo sheets' Stock tab; the collage picker; command `stockGallery` | 9 |
| `photospanel` | `le-studio-photos.js` + `studio-photos.css` (the Photos panel and Elements › Photos, docs/PANEL-UX.md) | 9+2 | the Photos panel (`P._photos` is a skeleton stub until it arrives); Elements › Photos, its home row and its search group (stubs in `le-studio-lazy.js`) | 9 |
| `folders` | `le-studio-folders.js` + `studio-folders.css` (folders on this device as a photo source: Add folder in Photos and the large gallery, "Your folders", thumbnails cached in IndexedDB `le-folders`) | 20+2 | the pointer nearing Add folder (the folder chooser needs the click itself); the Photos panel or the large gallery opening when folders were added before (localStorage `le-folders`); the gallery's "Your folders" list | never warmed |
| `design` | `le-design.js` + css | 37+1 | `#d=` template links (also on hashchange); Open/Save design file; Share as template link; dropping a `.jedesign.json` | 10 |
| `chartslib`, `charts` | `le-charts.js`, `le-studio-charts.js` + css | 52, 10+2 | the Chart panel (Elements → Chart from your numbers, Apps → Chart, `?tool=chart`, the Edit chart chip); `chart.*` operations in agent mode; a design file with a chart group that has no drawn layers; the chart poster maker's first build; the command-line engine (`LE_AGENT_HEADLESS`). A design that contains a chart draws without them | never warmed |
| `agent`, `agentui`, `link` | `le-agent.js`, `le-studio-agent.js` + css, `le-link.js` | 37, 14+3, 18 | `?agent`, `#ops=`, `?link=`, a session to resume, `LE_AGENT_HEADLESS` (the command-line engine; it also loads `link`), File → Agent mode…, any call on `window.LEAgent` | never warmed |
| `panelux` | `le-panelux.js` + `le-panelux.css` (both studios; docs/PANEL-UX.md) | 11+3 | after the first paint: idle about 2 s after the studio is interactive, or the first tap or key. Folds work natively before it arrives (their resting look is in `studio.css` / `pdf-studio.css`); the help files (`assets/data/help/`, about 40 KB gzip) load when idle after it | — (own trigger) |
| `trust`, `trustbrief` | `le-trust.js` + `le-trust.css`, `le-trust-brief.js` (both studios; also `/privacy-proof/` and `/it-teams/`) | 21+10, 18 | after the first paint, like `panelux`, so opening Private by design requests nothing. The header badge is drawn by the map; the request counter reads Resource Timing (buffered) plus the recorder at the top of `app.js` | — (own trigger) |
| `start` | `le-start.js` + `le-start.css` ("What are you making?", both studios) | 26+7 | `?start=<job>`, the header Start button (`startChooser`), a first-run tile. The first-run tiles themselves are drawn by the map (no request on the first visit) | never warmed |
| `animate`, `gif` | `le-studio-animate.js` + `studio-animate.css` (round 7: entrance animations, Play, Download › Video & GIF; docs/PANEL-UX.md "Animate"), `le-gif.js` (own GIF encoder; needs nothing) | 17+3, 4 | the Animate panel; `animate`, `animPreview`; Download › Video & GIF (a skeleton until it arrives); a document with `anim` on a layer or page. `gif` only when a GIF is made | — |
| `present` | `le-studio-present.js` + `studio-present.css` (round 7: the pages full screen as a slideshow; docs/PANEL-UX.md "Present") | 49+10 (15+2.6 gzip) | the `present` command (the strip's and Pages panel's Present, Download's Present row, the menu's View › Present; Ctrl+Alt+P through a stub in the map, which also asks for full screen inside the tap); `?present=1` | — |
| `lineslib`, `draw` | `le-lines.js`, `le-studio-draw.js` + `studio-draw.css` (round 5: lines, arrows and pens; docs/PANEL-UX.md "Draw") | 8, 18+2 | the Draw panel (`P` too); Elements › Lines & arrows ("Draw your own", a placeholder until it arrives); selecting a line; Edit for a line or a stroke; a document with a line; its toolbar commands. `le-lines.js` also loads on its own (`le-objects.js`) the first time a page or an export draws a line, a pencil or a calligraphy stroke | 6 |
| `vector` | `le-vector.js` (27 KB raw; docs/VECTOR.md) | never warmed | A dependency of the vector modules below (the shared path geometry, `LE.vector`). Drawing a vector shape needs none of it: `le-objects.js` draws it | on use |
| `pen` | `le-studio-pen.js` + `studio-pen.css` (54+7 KB raw; the pen tool and Edit points; docs/VECTOR.md; needs `vector`) | never warmed | The commands `penStart`, `editPoints`, `toVector`: the Draw panel's pen row, Ctrl+K, `?tool=pen`, the Edit points toolbar button, a double-click on a vector shape. Redraws the toolbar after loading | on use |
| `vectorbool` | `le-vector-bool.js` (25 KB raw; the boolean engine `LE.vector.boolean`; needs `vector`) | never warmed | A dependency of `combine` | on use |
| `combine` | `le-studio-combine.js` + `studio-combine.css` (18+2 KB raw; Unite, Subtract, Intersect, Exclude; needs `vector`, `vectorbool`) | never warmed | Selecting two or more things (the Combine toolbar button and right-click entries come with it); the `combine` command. Redraws the toolbar after loading | on use |
| `tracelib` | `le-trace.js` (64 KB raw; the tracing engine `LE.trace`, also its own Web Worker script; needs `vector`) | never warmed | A dependency of `trace` | on use |
| `trace` | `le-studio-trace.js` + `studio-trace.css` (19+4 KB raw; Trace to vector; needs `vector`, `tracelib`) | never warmed | The `trace` panel (Apps → For this photo, `?tool=trace`) and the `trace` command (the Trace toolbar button on a selected photo, Ctrl+K). The toolbar buttons are drawn from `le-studio-lazy.js`, so selecting a photo loads nothing | on use |

Stubs kept in the core (each is replaced when its module arrives): `LE.design` (`isDesignFile` is synchronous; the rest forward),
`window.LEAgent` (every method forwards and returns its promise; `on()` returns a working `off`), `LEStudioCollage.openReplace`,
`LEStudioBackground.fromLayer`, `P._colorPop`, the Elements views `P._grids`, `P._stylesTab`, `P._withIcons`, `P._withIconsSearch`, the Design views `P._templates`,
`P._sizes`, `P._sizeHistory`, one-line panel specs (title and eyebrow) for panels a module draws (`fonts`, `background`, `layers`,
`recipes`, `projects`, `history`, `export`, `settings`),
the command stubs above, and the Apps → Thumbnail entry (registration data stays in the core).

## The PDF Studio's map (`assets/js/le-pdf-studio-lazy.js`)

| Module | KB | Loads on | Warm rank |
|---|---|---|---|
| `security` (Protect) | 58+3 | its rail tab or panel; `?panel=security`; with Office kit | 1 |
| `office` (Office kit) | 69+5 | its start-screen link or panel; the Tools panel (it lists the kit first; a skeleton until it arrives); `?panel=office`; saved workflows opened from the system (`PS.office.open` stub). Edit and Forms draw at once, ask for it in the background and gain their office rows when it arrives. Bulk and Protect follow it in the background. | 2 |
| `bulk` (Bulk & protect) | 53+3 | its rail tab, start-screen link or panel; `?panel=bulk&job=…` | 3 |
| `docs` (Business docs) | 30+3 | its rail tab, start-screen link or panel; `?panel=docs` | 4 |
| `tooffice` (PDF to Word, Excel, PowerPoint; `le-pdf-to-office.js` and `pdf-to-office.css`, needs `docs` for borderless tables) | 315+13 (91+3.3 gzip) | Save & export → Word / Excel / PowerPoint; Add & convert → "The other way"; `?panel=export-office&job=word\|excel\|ppt`. Never warmed. It writes the Office XML itself; the vendored JSZip loads on the first conversion. Reading scans asks for `ocr` and `ocrstyle` (and the text reader's models only after the one download question); the preview never asks for models | — |
| `ocr` (Scan & read text; `le-pdf-ocr.js` and `pdf-ocr.css`) | 186+11 (57+2.6 gzip) | its rail tab or panel; `?panel=scan`; **a PDF opening** (when idle, it checks for scanned pages and offers to read them). About 60 KB raw of the script is the generated table of 119 classic languages (`fetch-ocr-data.js --catalogue`) | 5 |
| `ocrpaddle` (the standard text reader, not in the map: `le-ocr-paddle.js`, plus `le-ocr-paddle-worker.js` as its worker) | 89 (28 gzip), worker 9 (3.2 gzip) | loaded by `le-pdf-ocr.js` itself (`loadScript`) the first time the Scan panel opens, the person reaches the pickers in Make text editable or the office panel, or a read needs the standard reader; never on page load. Its models and onnxruntime-web are downloads (docs/DOWNLOADS.md "Text reader"), not app files | — |
| `ocrstyle` (text styles from page pixels, paragraph shape, background rebuild under text; `le-ocr-style.js`, no dependencies) | 68 (22 gzip) | `M.need('ocrstyle')` from Make text editable and the office export when they read a scan. No trigger of its own; never warmed | — |
| `edittext` (Edit text: change the words already in a PDF, the rich editor toolbar, find and replace with style; `le-pdf-edittext.js` and `pdf-edittext.css`) | 225+19 (65+4.4 gzip) | the Edit text quick tool, its inspector card or `?panel=edittext`; warmed when idle | 9 |
| `editable` (Make text editable: the Edit text section, its page reader and the scan edits; `le-pdf-editable.js` and `pdf-editable.css`, needs `edittext`) | 82+2 (25+0.7 gzip) | right after Edit text arrives; `?panel=edittext&job=editable`; "Edit this text" in Scan & read text and "Make this page editable" in Edit text (`PS.editable.makePage` stand-in). Drawing the section asks for `ocr` (the language and quality pickers; it is warmed when a PDF opens anyway); `le-ocr-paddle.js` and the plan wait until the person reaches the section (focus or pointer). Reading a page then asks for `ocrstyle` and `tooffice` (the text reader's models only after the one download question). Not warmed on its own, but Edit text's `after()` asks for it, so it arrives whenever Edit text is warmed or opened | — |
| `scan` (camera scan) | 25+3 | the Scan with camera tile; `?panel=scan&job=camera` | 6 |
| `inspector` (right-hand inspector, `le-pdf-inspector.js` + `pdf-inspector.css`) | 10+3 | **the first document opening** (its pages appear); `?inspector` | 1 |
| `find` (find in the document and the settings popover, `le-pdf-studio-find.js`) | 3 | the Find button or Ctrl+F, the settings button (stand-ins `PS.openFind` / `PS.openSettings` load it and pass the call on) | 8 |
| `trust`, `trustbrief` (Private by design) | 21+10, 18 | after the load event, like `panelux`; the header badge is drawn by the map | — |
| `start` ("What are you making?") | 26+7 | `?start=<job>`; the "What are you making?" link on the start screen | — |

Read scans, editable text and office export (23 November 2026, measured with gzip level 9 against `main` 559dfe66): `ocrpaddle`
(27 KB gzip), `ocrstyle` (22 KB) and `editable` (25 + 0.7 KB) are new; `tooffice` grew 45 → 89 KB gzip (options, preview, batch,
the writer upgrades, and about 6 KB for reading scans straight into the layout), `ocr` 26 → 57 KB (the language table, the
picker, plans and page models) and `edittext` 40 → 64 KB (the rich editor). None of them blocks the first paint: the PDF Studio's
budget is unchanged. The text reader's models are downloads, counted in docs/DOWNLOADS.md, not here.

The rail tabs and start-screen links are drawn by the map with the modules' own markup, in their usual order, so the first paint is
unchanged; the modules find them there. Their link styles are copied into `pdf-studio.css`. Protect swaps its stand-in tab for
its own (it picks a PDF first when none is open). Deep links load the module during parsing, so it is there by the load event,
when the studio applies `?panel=&job=`.

## Saved designs: lists read cards, not designs (`assets/js/le-project.js`, database `le-project-cards`)

Every list of saved designs (the studio home row, Your designs, the Your designs panel, the home search, storage sizes) reads
only the `cards` store: one small record per design (id, name, kind, dates, pages, width, height, bytes, thumbnail Blob).
The version history reads `vcards` (id, projectId, at, label, kind, width, height, pages, bytes, thumbnail). A whole design is
read by `LE.project.open(id)` when the person opens it; a whole version by `LE.project.version(id)` when it is previewed.

The cards live in their own database, `le-project-cards` (version 1). The designs database `le-projects` keeps version 1 and is
opened without a version: tabs of builds before this one hold it open and never let go, so upgrading it would freeze every
updated tab while such a tab is open (docs/HANDOFF.md, hard rules). Because the two cannot share a transaction, the order is
fixed: a design or version is written first and its card after; deleted first and its card after. Lists read the cards first
and the record keys after, so a card whose record is missing really is left over (swept), and a record with no card gets one.
Design records keep their own thumbnail too (an older build lists it from there; a lost card is made again with its picture).
A card older than its record (saved by an older build) is put right, when idle, once the design is opened. `remove(id)` clears
unused photos when idle, or before it resolves with `{ gc: true }` (the storage manager). If `le-project-cards` cannot be
opened, lists make every card from the records (slow, but complete). No open waits forever: blocked gives up after 4 s with
"JustEdit is open in another tab…", anything else after 8 s; every list shows that with Try again.

Stores written before the cards (or by an older tab) need no step: each list compares the record keys with its cards (keys
only, cheap); a record with no card is read once, its card is made in memory and the list returns, and the cards are written
afterwards, 16 per transaction while the page is idle. Records are only read by this, never changed.

In the lists, thumbnails are made into object URLs only when a card comes within about a screen of the visible part of its
list (`LEStudioPanels._lazyThumb`: one IntersectionObserver per scrolling list, rooted at the element that scrolls it, margin
100 % of its height; the home row of six loads its pictures at once). They decode async and fade in over a placeholder in the
design's own shape inside a fixed 4:3 box, so nothing moves. The home revokes its URLs when it is redrawn or closed; the panel
revokes each once it has loaded. The number of designs the last list found is kept (`le-studio-designs-n`), so the home row,
the Your designs view and the panel's find field are drawn at their final size before the cards arrive (placeholder cards with
the same boxes). A tapped card (or a design in the home search, or a version) answers at once, shows a bar and says
"Opening …" if it takes more than 150 ms (`LEStudioPanels._opening`). Rename, duplicate and delete change the card in place:
the find text, the scroll and the focus stay.
Tests: `tests/designs-index.test.js` (spies on IndexedDB reads) and `tests/designs-lists.test.js` (older tabs, errors,
lazy pictures, in-place actions, states, layout shift). Numbers: `node tests/qa/designs-list.js` (before = base branch).

Measured 20 Nov 2026 (this machine, noisy; 37 KB of JSON and a 36 KB thumbnail per design; before → after):

| | 50 designs | 200 designs |
|---|---|---|
| `LE.project.list()` | 28–31 ms → 3–8 ms | 108–173 ms → 6–10 ms |
| bytes the list reads | 1.9 MB → 9 KB | 7.5 MB → 35 KB |
| JS garbage per list | 6.4 MB → 0.2 MB | 22 MB → 0.2 MB |
| Your designs, click to all cards + visible pictures | 69–81 ms → 56–71 ms | 281–514 ms → 76–143 ms |
| thumbnails decoded by then | 50 (1.8 MB) → 24 (0.9 MB) | 200 (7.1 MB) → 24 (0.9 MB) |

## Offline

`scripts/build.js` splits the Basic editor into app parts by following what each studio page loads, including the string paths in
the code it loads (`'../assets/js/…'`). The loader maps name every deferred file that way, so each stays in its studio's part:
`le-load.js` is shared (core); the Design Studio's modules and CSS are in the design part; the PDF Studio's in the pdf part. No
change to `build.js` was needed; `tests/loading.test.js` fails if a deferred file falls out of its part, and
`tests/install.test.js` loads every deferred studio module offline in a Design-only install.

What the worker keeps besides the precache (Dec 2026): the `/help/` front page is precached; feature and tool pages are not
(`tests/pages.test.js`) but are kept once visited. Template preview pictures and catalogue data are kept as they are seen
(revision-tagged copies replace older ones), and seeing a template also keeps its design file, so a template seen once opens
offline. When the worker becomes active, `le-pwa.js` sends it a `le-keep` message with what the page already loaded before the
worker took over (at most 400 files), and shows "Ready to use offline." once per device.

## The worker yields to the person (10 Dec 2026)

A first visit downloads the whole editor for offline use (about 900 files, 12 MB gzip). On a slow link that used to start
30 ms after the studio was usable and hold the connection for about a minute, just when the first taps need their own files.

- **A first visit registers the worker when the page has gone quiet** (`app.js`): no file of its own finished and no tap or
  key for 3 s, at most 15 s after the load event, or at once when the tab is hidden. A page the worker already serves
  registers at the first idle moment as before, so update checks are not later. `window.LE_SW_NOW = true` skips the wait.
- **The open studio's files come first** (`swMain` in `scripts/build.js`, `ordered`): the must-have files, then the shared
  core and the part of the studio an open page shows, then everything else in its usual order.
- **Two lanes while the page needs the link, six otherwise.** `app.js` sends an installing worker `le-pace`
  (`{ busy: true, ms }`) while an `LE.modules` file is loading and for 4 s after a tap or key. The word runs out by itself
  (15 s at most), so a closed tab never holds the download back.

Nothing in "Updates reach everyone" (docs/HANDOFF.md) changed: the same files, `cache: 'reload'`, the install still fails
only on a missing must-have file, the first install still takes over at once, later versions still ask open tabs.
`tests/loading.test.js` runs the generated worker with a counted `fetch` (lanes, order, every file once); `tests/pwa.test.js`
and `tests/install.test.js` cover install, offline and updates as before.

## How to add a deferred module

Take its `<script>` (and `<link>`) out of the page and add one `M.defer({...})` line to the page's loader map. Then make sure nothing
the page does before a tap needs it: panel specs become `panels`; views inside other panels become `wrap`; its `data-cmd` names
go in `cmds`; hooks it needs to see from the start become triggers (`on`) or `replay`; anything another file checks synchronously
(`window.X && X.fn`) gets a stub in the map that forwards after `M.need(id)`; anything that changes how a document draws gets a
`doc` test. Registration data (rail entries, app tiles, start-screen links) stays in the map as data.

1. Its CSS goes in `css` (never in `studio.css`), so it loads before its first render.
2. `deps` for every module whose globals it reads while running.
3. A `doc` test if saved designs use it; a `param`/`hash` if a link opens it.
4. `idle` only if most people use it soon; agent-like tools stay "only when asked".
5. Tests that drive its API straight away call `await h.need(page, 'id')`.
6. Run `node tests/run.js loading`, the module's own suite, `deep-links`, `shell`, `smoke`, `install`.

## What still blocks, and why

| File | KB | Why it is core |
|---|---|---|
| `le-studio.js`, `le-studio-panels.js` | 53, 20 | The editor and the everyday panels. Elements, Effects and Uploads stay: other modules wrap them (`wrap`, `P._u`), so they cannot become placeholders without changing those modules. |
| `le-objects.js`, `le-engine.js` | 45, 29 | The scene and the adjust/filter pipeline draw the first photo. `le-engine.js` also carries the recipe catalogue and helpers for the tool pages. |
| `le-project.js` | 17 | Autosave, restore and the start screen's "Your designs"; `le-studio.js` will not start without it. |
| `app.js`, `app.css` | 14, 24 | The shell and the five themes on every page. |
| `studio.css` | 18 | The shell and core panels; rules for deferred modules' own elements moved out. |
| `raw/le-raw-studio.js`, `le-fx-boot.js` | 3, 1 | Capture RAW drops and Expert documents before the studio sees them. |
| PDF: `le-pdf.js`, `le-pdf-studio*.js`, `le-assets.js`, `le-fonts.js` | 31, 77, 19, 19 | The viewer, its panels, the sign panel's inks and text editing. `le-assets.js` and `le-fonts*.js` cannot be deferred from the map alone (see "Not done" below). |

## Measurements (12 November 2026, this machine, shared with other test runs)

Desktop 1440 × 900, 4× CPU slowdown, cache disabled, served from localhost, median of 3. Interactive = the studio's size cards and
scene are there; the PDF Studio's `PS` and shell; the home page's `main`. Relative only. Method: the scratch script used for the
report (requests until interactive, gzip sizes as served by CloudFront).

| | Studio before | Studio after | PDF before | PDF after | Home before | Home after |
|---|---|---|---|---|---|---|
| Requests before interactive | 86 | 20 | 32 | 19 | 18 | 15 |
| JS before interactive (gzip) | 750 KB | 281 KB | 491 KB | 243 KB | 86 KB | 46 KB |
| CSS before interactive (gzip) | 82 KB | 52 KB | 68 KB | 41 KB | 40 KB | 40 KB |
| Time to interactive (4× CPU) | 2.3 s | 2.0 s | 0.81 s | 0.74 s | 1.25 s | 1.08 s |
| First contentful paint | 1.04 s | 0.93 s | 0.55 s | 0.42 s | 0.92 s | 0.40 s |
| Layout shift | 0.07 | 0 | 0.19 | 0.19 | 0 | 0 |

"JS before interactive" counts what had arrived when the page became interactive: on the studio it includes `le-pwa.js`,
`le-support.js` and `le-downloads.js`, which now start after the load event but still land during the studio's async boot.
The PDF Studio's layout shift is the same before and after this work; it was not investigated here.

## Speed budgets (round 7b, 20 November 2026; `tests/perf-budget.test.js`)

The studio start screen draws everything it shows without the code behind it:

- **Quick makers row**: ready-made card pictures and names (`THUMBS` in `le-studio-makers.js`, pictures in
  `assets/img/makers/`, written by `node scripts/maker-thumbs.js`; see docs/MAKERS.md). No maker code, fonts or sample
  photos download until a card is opened, and then only that maker (`LE.makers.ready([id])`).
- **Template row**: starts at the first idle moment (it waited a further 1.2 s), with six skeleton cards the size of the real
  ones, so nothing moves when they arrive.
- **The studio starts in the start screen's layout** (`studio/index.html`: `.sx.is-start.sx-no-design`): no rail, no editing
  actions, no "Untitled design" (the header says JustEdit until a design exists), and the canvas does not draw
  (`Scene.pause`). The rail and toolbar are measured once, when a design opens (`fitRail` / `fitToolbar` skip while
  `.is-start`), not at boot.
- **A returning visit starts in the editor's layout**: a tiny inline script in `studio/index.html` drops `is-start` before the
  first paint when a design is about to open (`le-studio-last`, or a photo handed over by a tool page, `le-handoff-at`), so
  the rail and toolbar do not push the canvas across when the last design arrives (layout shift 0.05 before, 0 after).
- **Start-screen search**: maker results come from `assets/data/makers-index.json`, not from downloading all forty makers
  (CPU 4x, typing "wifi" until the Wi-Fi sign shows: 42 maker files and 221-234 ms before, none and 102-108 ms after;
  picking it downloads the Wi-Fi sign, the flyer's style pack and the print kit).
- **Help "i"**: `le-panelux.js` reads whether an option needs `position: relative` once per scan, after all its writes (it
  read it between writes, one full style pass per option: seconds for the Templates gallery), and options with the same
  explanation share one description element.
- **Stored files**: `le-downloads.js` lists each cache once (`storedSet`) instead of one `caches.match` per file (about 2,000
  per page), and its first look waits for an idle moment. The worker registers at the first idle moment after load.
- **PDF faces** (548 KB) are kept offline a minute into a visit, or when the Basic pack finishes, not at the first idle moment.
- **Panels that kept old copies of themselves**: the Templates gallery (an observer of every card), Text layouts (an observer
  and a design listener), Edit photo and Looks (design listeners), and the shared lazy observers in `le-panelkit.js`,
  `le-panelux.js` and `le-studio-blobs.js` now let go of what left the page.
- Download: the panel's code starts loading when a pointer comes to rest on Download (`le-studio-lazy.js`, `dlWarm`).
- **Templates gallery pages its cards** (23 Nov 2026, `le-studio-templates.js` `pager`): the panel draws 24 cards on open,
  the full-screen gallery (the expand button beside the panel's search, `LE.templates.openGallery()`) 42; one
  IntersectionObserver per view watches a placeholder row after the list and draws the next batch within 600 px (400 in the
  full view). A shelf of 8 cards or fewer is never split. Chips, the size, New and search start over at one batch; a panel
  redrawn under the same filters (a module that loaded) draws as many cards as before and returns to its place. Pictures
  stay `loading="lazy"` + `decoding="async"` over a skeleton of the card's own shape. Desktop, index in memory, median of 3:
  panel open 133 cards / 1,769 nodes / 22 preview requests / 112 ms to the first card before, 24 / 314 / 18 / 61 ms after;
  full view 42 cards / 27 preview requests / 63 ms. `LE.templates.paging()` reports what each view has drawn.

Measured with Playwright Chromium on this machine, production cache headers, CPU 1x, median of 3, cold, before and after run
back to back (scratch scripts, r7b):

| Studio, cold, no clicks, first 12 s | Before | After |
|---|---|---|
| Requests | 260 | 163 |
| Scripts | 103 files, 5.0 MB | 60 files, 3.7 MB |
| Maker scripts | 42 files, 1.27 MB | 0 |
| Font files | 49 files, 1.36 MB | 0 |
| Images | 787 KB | 107 KB |
| Interactive | 1.50 s | 0.51 s |
| Total blocking time | 87 ms | 0 ms |
| Largest paint | 1.18 s | 0.87 s |
| Layout shift | 0.095 | 0.011 |

| Panels and memory | Before | After |
|---|---|---|
| Templates, first open: first frame / longest task | 0.49 s / 0.40 s (1.9 s / 1.3 s on a loaded machine) | 0.29 s / 0.16 s |
| Templates, second open: first frame / longest task | 1.33 s / 1.22 s | 0.19 s / 0.11 s |
| Nodes kept per open and close: Templates, Text, Edit photo with a photo | +2,912, +1,067, +431 | 0, about +100, 0 |
| Listeners kept per open and close: Templates, Text, Edit photo | +562, +97, +54 | 0, about +15, 0 |
| `caches.match` calls at a page start (home or studio, worker installed) | 2,165 | 1 |
| Network requests on a repeat studio visit with the worker | 111 | 37 |

Not done here (in the audit, larger work): the help texts still load as 46 files at idle (a merged or per-panel load would
need a build step every agent's help edits go through); render-blocking CSS is still about 88% unused at start (splitting
`app.css` and `le-skins.css` per page and skin); Text layout previews still load their fonts (a prebuilt picture sheet);
Filters previews still render in one go; the Elements panel still grows the heap by about 1 MB per open (code and strings,
not detached nodes: no fix found yet).

## Speed plan, loading stream (10 December 2026)

Bench: `scripts/perf/bench.js load` (its own gzip server, cold = no cache and no worker). Phone 390 x 844, CPU 4x.

| Median of 3, before and after run turn about | Before | After |
|---|---|---|
| `/studio/?tool=collage`, Fast 3G cold, usable | 10.5 s | 5.7 s |
| `/pdf-studio/?panel=documents`, Fast 3G cold, usable | 6.1 s | 5.1 s |
| Design, Fast 3G cold, first paint / usable | 3.4 / 4.2 s | 3.4 / 3.8 s |
| PDF Studio, Fast 3G cold, first paint / usable | 1.8 / 3.0 s | 1.5 / 3.0 s |
| Design, Slow 4G warm (worker installed, after a build), usable | 1.05 s (1.03 to 1.43) | 1.25 s (1.07 to 1.35) |
| PDF Studio, Slow 4G warm, usable | 1.13 s | 1.15 s |

(The machine was busy with other runs, so the absolute numbers are higher than `BASELINE.md`; the two columns were
measured under the same load. A warm visit is only as fast as before once `scripts/build.js` has put `le-motion.css` in
the worker's cache: against an old worker it is one more stylesheet over the network.)

Done: side-by-side module downloads, deep-link hints and one rail redraw per burst (`le-load.js`); the worker yields
(above); `app.js` no longer reads the scroll position while the page's scripts run (the forced layout in `lift()`); `.skel`
sweeps by `transform`; no glass blur on a moving surface or on the low tier (`le-skins.css`, `data-perf="low"`); no
transition in `app.css` or `le-skins.css` lists `box-shadow` or `background` any more (colour, `transform`, `opacity` only).

Not done, with the measurements that say why:

- **Start screen painted from HTML.** With a stand-in text node in `studio/index.html` the first paint is 1.1 to 1.4 s on
  Fast 3G (the nine stylesheets arrive at about 1.0 s) and 2.4 s on Slow 4G. The 1.2 s / 1.8 s budgets need the shell's
  rules inline in the head and the stylesheet links below the shell in the body. That waits for the shell markup.
- **Usable at 2.6 s.** The link is full from 0.2 s to 3.0 s (113 KB gzip of CSS, 370 KB of script, 200 KB/s). A per-skin
  `le-skins.css` and per-theme tokens would give back about 20 KB gzip (0.1 s). The rest must come out of the studio's
  blocking scripts.
- **Per-skin and per-theme CSS.** Design worked out, not built: a generator in `scripts/build.js` writes
  `assets/css/skins/<skin>.css` (the rules of `le-skins.css` that can match under that skin, in the same order; a rule is
  dropped only when every selector names another skin or a `data-skin-preview`), the head script links the stored skin's
  file, and `app.js` swaps in the full file (inserted at the same place, so the cascade does not move) before the
  Appearance picker opens or a skin is set. It needs a computed-style comparison across 8 skins and 2 modes on the studio
  pages before it ships. Two things stand in the way: `LE.appearance.setSkin` is synchronous today and tests rely on it
  (`tests/panelkit.test.js`, `tests/skins.test.js` set a skin and read styles in the same step), and
  `tests/skins.test.js` asserts that every page links `app.css` then `le-skins.css`. The gain is about 13 KB gzip of
  blocking CSS on the studio pages (65 ms on Fast 3G), so it was left for a pass that can change those too.
- **Convert from PDF, longest task.** The forced layout is gone, but the page's first layout itself is about 500 ms at 4x
  and does not shrink when `main` and the footer are hidden (trace: Layout 480 to 590 ms with or without them), so it is
  not the amount of content. Unexplained; check on a real phone before spending more here.

## Budget changes

- 10 Dec 2026: requests before the studio is interactive 27 → 29 (`le-motion.css`, `le-motion.js`: the phone sheet's
  transform driver and the loading shapes).

- 13 Nov 2026: studio JS 214 → 217 KB and PDF Studio JS 248 → 250 KB. `le-objects.js` grew 1.6 KB gzip for template fields (the detector that loads `le-variables.js` and the seam that draws a filled copy of a layer). The studio now blocks on about 257 KB against the 250 KB target; splitting `le-studio-panels.js` (20 to 25 KB) is the way back under.
- Template fields (`le-studio-variables.js` + `studio-variables.css`) are in the studio's loader map: first selection, the Fields and Create many panels, or a document with fields or values.
- 13 Nov 2026 (later): studio JS 217 → 201 KB, CSS 45 → 44 KB, total 259 → 242 KB; the target is now 240 KB. Measured 198.3 + 41.4 =
  239.7 KB (it was 215.6 + 42.8 = 258.4). `le-studio-panels.js` went from 36.9 to 19.2 KB: Design's tabs, Position, Your designs,
  Version history, Performance and seven small Apps moved to `le-studio-panels-more.js` (module `panels2`, 14.7 KB + 2.2 KB of
  styles moved out of `studio.css`); and the core's own Fonts, Recipes, Download, Background and Batch renderers were removed:
  their modules have replaced them since the loader map arrived, so they were never drawn. `le-pwa.js` (after the load event,
  not in this budget) went from 32.4 to 15.2 KB; see "Every page".

## AI models on the command line (model store)

The browser downloads models on demand (`le-model-fetch.js`). The command line, MCP and the headless engine use one store instead:

- **Path:** `~/.justedit/models` (`justedit models path`), or `LE_MODELS_DIR` (absolute). Files are `sha256/<hex>` under a `.justedit-store` marker.
- **Budget:** `LE_MODELS_MAX`, default 2 GB. A pull over it needs `--yes`; `justedit models prune` frees space.
- **Sources:** Hugging Face, then GitHub, then the justedit.io backup. Every file is checked against its pinned SHA-256, and the browser checks it again when it is used.
- **Permission warnings** (`justedit doctor`), each with its fix:
  - Store can be written by other users (macOS, Linux): `chmod 700 ~/.justedit/models`
  - Custom folder on Windows: `icacls "<dir>" /inheritance:r /grant:r "%USERNAME%:(OI)(CI)F"`
  - A link, another user's folder, or a non-empty folder without the marker: the store is not used. Point `LE_MODELS_DIR` at an empty folder in your home.
  - Outside your home folder or in a synced folder (OneDrive, Dropbox, iCloud, Google Drive, Box): move it into your home folder.
  While a warning stands, models still work from network sources.

## Not done, and why

- **PDF Studio: `le-assets.js`, `le-fonts.js`, `le-fonts-originals.js` stay blocking (38 KB).** The core calls them at boot
  (`le-pdf-studio-panels.js` preloads the default text font in its wiring) and about forty call sites assume they are there:
  some unguarded (`LE.assets.svg` in the Edit and Add panels), some guarded in a way that would fail quietly if the library
  were late (`le-pdf.js` embeds a built-in font when `LE.fonts` is missing; `PS.ensureSets` skips graphics on export; the bulk
  and Office kit modules read `LE.fonts`). Deferring them safely needs awaits in `le-pdf.js`, `le-pdf-studio.js`, `-panels`,
  `-graphics`, `-color`, `le-pdf-bulk.js` and `le-pdf-office.js`, not only map entries.
- **The start screen's makers row still loads the makers when idle.** Its thumbnails are drawn at runtime: each card runs its
  maker with sample values and paints the result (`thumb()` in `le-studio-makers.js`). A static list needs shipped thumbnail
  images first (25 small files from `scripts/`), then the row can be data in the map and a maker loads on tap.
- 14 Nov 2026: studio JS 201 → 204 KB and total 242 → 246 KB. The chart maker and the styled QR maker each added under 1 KB to the core (document sanitisers and loader map entries); the engines themselves load on use. The studio blocks on about 243 KB against the 250 KB target.
- 18 Nov 2026 (after the overhaul merges): studio CSS sub-budget 44 → 46 KB; the studio total stays 246 KB and JS 204 KB.
  `app.css` (blocking on every page) grew 2.4 KB gzip, mostly the two new themes Lumen and Folio (about 2.2 KB of tokens, light
  and dark), which must be there before the first paint so a person who chose them never sees a flash of another theme.
  Measured 201.5 + 44.2 = 245.7 KB. Loading a theme's tokens only when it is chosen (a link written by the head script) would
  give this back; not done yet.
- 18 Nov 2026: the PDF Studio was at 293.0 KB against its 292 KB total (`app.css` +2.4 KB for the themes; `le-objects.js` +1.9 KB
  for motif patterns and collage styles; `le-pdf-studio-panels.js` +1.4 KB for folds and explainer ids; Documents entries in the
  map). Find in the document and the settings popover (about 1.7 KB gzip, used by few visits) moved from
  `le-pdf-studio-panels.js` to the deferred `le-pdf-studio-find.js` (module `find`): 247.9 + 43.4 = 291.3 KB, budgets unchanged.

## Clips (video) and the load event

Never put `src` on a clip's `<source>` or `<video>`: use `<source data-src="..." type="...">`. `app.js` names the sources
after the load event, within 800 px of the screen, MP4 first in Safari. In WebKit a WebM source holds the load event back
even with `preload="none"`, for good when the film cannot be read: 220 pages never finished loading there (December 2026).
`tests/webkit-pages.test.js` checks every page for it.

## Gradients on a phone

Tiles are drawn in one worker, near the screen only, and shown as images made through one shared canvas
(`LE.grad.pictureUrl`). The worker has two lines: the picture being applied goes before every tile
(`LE.grad.pixelsAsync(spec, w, h, { wanted })` skips a tile that scrolled away). The draft drawn at a tap is sized from
how long drafts take on this device. A touch device keeps 14 cached pictures, a computer 48.
