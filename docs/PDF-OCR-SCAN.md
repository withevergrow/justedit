# Make searchable (D9), Scan with camera (D10), Make text editable and reading scans for Office

Product build of the two prototypes in `docs/research/pdf-ocr-scan.md`, extended on 23 November 2026
(`docs/superpowers/specs/2026-11-23-paddle-ocr-editable-office-design.md`) with a second, default text reader, style analysis,
editable scanned pages and scans read straight into Word, Excel and PowerPoint. Everything runs on the device; nothing is
uploaded. Download sizes and the one-question rule: docs/DOWNLOADS.md "Text reader". Module sizes: docs/LOADING.md.

UI copy never says OCR, Paddle, Tesseract, WASM or ONNX (tests check the panels): the reader is "the text reader" and the
three options are "Quick", "Balanced" and "Most accurate" (see "The three options"). This document uses the engine names.

| | Make searchable (D9) | Scan with camera (D10) |
|---|---|---|
| Module | `assets/js/le-pdf-ocr.js` + `assets/css/pdf-ocr.css` (prefix `por-`) | `assets/js/le-pdf-scan.js` + `assets/css/pdf-scan.css` (prefix `psn-`) |
| Engine | `window.LE.ocr` (Part 1 of the file) | `window.LE.scan` (Part 1 of the file) |
| Studio part | `PS.ocr` (Part 2) | `PS.scan` (Part 2) |
| Downloads | by reading option, on first use, through `LE.downloads` (one question per run): for English Quick 7.6 MB, Balanced 32.4 MB, Most accurate 135 MB (other languages: "The three options") | none |
| Engines | the standard reader `LE.ocrPaddle` (`assets/js/le-ocr-paddle.js`, PP-OCRv6 and v5 script readers, loaded on first need) and the classic reader (Tesseract, inside `le-pdf-ocr.js`) | |
| Tests | `node tests/run.js pdf-ocr`, `pdf-ocr-tiers`, `pdf-ocr-preview`, `ocr-paddle`, `ocr-style`, `pdf-editable`, `pdf-to-office` (the real-read cases skip cleanly without the git-ignored model files) | `node tests/run.js pdf-scan` |
| Lab | `labs/pdf-ocr/` (now loads the product module) | `labs/scan/` (now loads the product module) |

## Where people find it

- **Scan** tab in the PDF Studio rail (panel id `scan`, `noDoc: true`): the "Read the text in scans" card and the "Scan paper with your camera" card.
- **Offer bar**: when a document is opened (or pages are added) and some pages are pictures with no text, a bar at the bottom of the stage says so, with **Make searchable** (starts at once with the remembered options) and **Not now** (remembered for that set of documents in this session).
- **Start screen tile** "Scan with camera" (after "Images to PDF"): one tap at phone size.
- **Find sensitive data** (Protect): when the search reports picture pages, a hint offers **Read the scans and search again** (see the D2 hook below).
- Deep links: `pdf-studio/?panel=scan` opens the panel; `pdf-studio/?panel=scan&job=camera` opens the scanner.

## Flows

**Make searchable.** Step 1 Language of the text, step 2 How to read it (three option cards), Page sharpness (Lower 150 dpi, Normal 200 dpi, Higher 300 dpi on computers only), "Only pages without text" (on).

- **Language of the text** is a button that opens a list in the panel: a search box (16 px on phones, so iOS does not zoom), **Detect the language** first, then **Recent**, then every language this copy can read grouped by script (Latin, Chinese characters, Japanese, Korean, Arabic, Devanagari, Cyrillic, Greek, Hebrew, then the rest by name). Each row shows its download size for the chosen option, or "On this device" / "Included". Up to 3 languages can be picked (a page that mixes French and Arabic, say); the others are then greyed. A language is listed when the standard reader covers its script, or when its classic data is on this copy (`LE.ocr.available()`), in which case the standard reader finds the lines and the classic reader reads them. Every language any option can read is listed; the options then follow from the languages. **Detect** reads the first scanned page with the multi-script reader and picks the language from the share of letters in each script; when more than 15 % of the lines read poorly and many do not look like Latin text, it stops and says "This page may be in another script: choose language." with the list open.
- **How to read it** comes after the language: three cards in a radio group, **Quick**, **Balanced** (Recommended, the default) and **Most accurate**, each with its colour, icon, size for the chosen languages in brackets, one-line use, speed and accuracy meters and time a page, and a note that Most accurate takes noticeably longer and downloads more. Details, the setup each option runs per language and the measurements: "The three options" below. The same two steps are drawn in Make text editable and in PDF to Word, PowerPoint and Excel (`PS.ocr.mountPickers`). The words OCR, Paddle, Tesseract, WASM and ONNX never appear (tested).
- Choices are kept in `localStorage`: `le-ocr-langs` (a JSON list of up to 3 ids, or `["detect"]`), `le-ocr-tier` (`quick`, `balanced` or `best`), `le-ocr-recent`. The old `le-ocr-lang` is read once, moved to `le-ocr-langs` and removed. An old `le-ocr-tier` moves over once (`LE.ocr.choiceId`): `fast` and `better` become `quick`, `small` and `auto` become `balanced`, `medium` becomes `best`; the office panels' own stored `tier` is read the same way.

The run asks `LE.support.gate('ocr.read')` (`ocr.paddle-medium` for Most accurate), works out the plan (`LE.ocr.plan`), then asks `LE.downloads.request()` once for everything the plan has not stored yet (silent in automatic mode up to 60 MB; one question in "ask" mode or on a metered line; "Text reading needs a one-time download of N MB." when declined), shows the studio's progress card ("Getting the text reader ready (first time only) · 2.1 of 7.8 MB", "Page 3 of 12 · about 40 s left") and the shared download chip. **Cancel** aborts at once: it terminates the worker, the document is not touched. On success each source document is replaced by its searchable copy with one undo step ("Make searchable"); page rotation, annotations and form values carry over. The panel then shows pages read, words found, uncertain words (confidence under 60), the language and option used (and, when the chosen option could not run here, which one read instead), and pages that were hard to read (under 5 words or confidence under 50): "Couldn't read page 3 well. Try one of these:" with **Read again with Most accurate**, **Choose another language** (opens the list) and, on computers below 300 dpi, **Read again with more detail**. The two "read again" offers read only those pages.

**When an option cannot run** (spec section 7): a missing, damaged or unreachable model file, or a session that fails, drops that run to the next setup down (the medium line finder to the small one with the same line data, then the classic reader with fast data) for the rest of the page's visit, records `LE.support.reportFailure`, and the result says so. A refused download is the person's answer and is not worked around. Cancel terminates both workers. **Copy text** and **Save text (.txt)** use the document's text (pdf.js), so they include pages that already had text.

**Text found.** After a run, the panel lists each page that was read: "Page 3", a count ("214 words · 31 lines · 5 unsure"), the text in a scrollable block (220 px, 180 px on phones), and **Copy** for that page. Words the engine was under 60 % sure of are marked (`mark.por-pv-low`, warn tokens plus a dotted underline, "(unsure)" for screen readers). Each line is a button: click, Enter or Space draws its box on the page (`PS.overlays.ocr`, `.por-hl`) and scrolls there; a second press or Escape clears it. Arrow keys, Home and End move between lines, and each page block is one Tab stop. The keys are handled in a window capture listener because the studio's own capture handler stops arrows and Space. Text can still be selected with the mouse; a drag-select is not treated as a press. The rows come from `makeSearchable`'s report (`pages[].lines`) and disappear after Undo or a new run. Six pages are shown first, then "Show all N pages". Test: `node tests/run.js pdf-ocr-preview`.

**Scan with camera.** Start view: Take a photo (live camera when `navigator.mediaDevices.getUserMedia` exists on a secure page, otherwise the system camera / photo chooser), Choose photos (several), and on touch devices "Use the camera app" (`capture="environment"`, full resolution). Camera view: back camera (`facingMode: environment`, 4032×3024 then 1920×1080 then any), live page outline every 450 ms (solid Lapis when confident, white dashed when not), shutter (72 px). Corners view: detected outline with four handles (44 px targets, keyboard-reachable invisible buttons that move with the arrow keys), magnifier while dragging, Find page, Whole photo, Rotate left/right. Clean view: Original, Document (black on white), Colour boost, Greyscale (engine ids `none`, `bw`, `whiten`, `gray`). Tray: thumbnails, move earlier/later, adjust, retake, delete, add more; page size A4 / Letter / Same as photo; "Make it searchable too"; **Make PDF** (opens it in the studio: a new document, or pages appended to the open one) or **Download PDF** (keeps the pages for another try); Discard. Camera denied, missing or busy each get one plain sentence and the photo chooser stays one tap away. The camera stops when the view changes and when the tab is hidden.

## APIs

```
LE.ocr.choices(langs) -> Promise<[{ id: 'quick'|'balanced'|'best', label, sub, recommended, bytes, notCached, cached, support, why, speed (1-3), accuracy (1-3),
                                 perPage, ms, setup: 'fast'|'small'|'medium'|'small-best'|'medium-best' }]>   the three options for these languages
LE.ocr.choicesNow(langs)                            the same, synchronously, from what is known now (sizes null before the standard reader's table loads)
LE.ocr.choiceId(id) -> 'quick'|'balanced'|'best'    an old or stored id moved over (fast, better -> quick; small, auto -> balanced; medium -> best)
LE.ocr.tiers(langs?) -> [{ id: 'auto'|'small'|'medium'|'better'|'fast', label, short, sub, bytes, notCached, cached, support: 'ok'|'limited'|'unsupported' }]   (old list, kept)
LE.ocr.languages({ tier }?) -> [{ id, label, script, rtl, paddle: 'v6'|'v5-devanagari'|'v5-korean'|'v5-arabic'|null, tesseract: { fast, best },
                                 onSite: { fast, best }, bytes: { fast, best, small, medium }, cached, cachedBy, bundled, path, url, licence }]
                                                    the full classic list (scripts/fetch-ocr-data.js, 119 languages) plus the standard reader's own; English first
LE.ocr.plan({ langs, tier }) -> { tier (the setup), choice, requested, lineData, engine: 'paddle'|'hybrid'|'tesseract', route: { det, rec, tess }, langs, files: [{ id, bytes, cached }], bytes, notCached, reasons }
                                                    looks only (Cache Storage is read, never created); an option id and 'auto' are resolved here.
                                                    tier everywhere (plan, recognize, pageModel, makeSearchable, readJobs) takes quick | balanced | best,
                                                    a setup id, or the old ids (small, medium, better, fast run their setup as before; auto picks as before)
LE.ocr.refresh()                                    re-read what is in 'le-models-v1' (tiers() and languages() answer from the last reading)
LE.ocr.load(lang | plan, onProgress, signal, { data: 'fast'|'best' })   classic engine + language data into a worker
LE.ocr.recognize(canvas, { lang | langs, tier, engine, signal, onProgress, psm, dpi, minConfidence, timeoutMs, confirmed })
                                                    -> { text, words, lines, blocks, confidence, engine, tier (the setup that read), choice?, route, fallback?, ... }
                                                    with only `lang` (the old call) the classic reader reads, as before; with `langs` the default tier is 'auto'
                                                    lines[] += quad, angle, script, engine, dir; words[] += quad, chars? (standard reader)
LE.ocr.pageModel(pdfjsDoc | pdfBytes | { canvas, width, height }, { page (0-based), langs, tier, dpi, signal, onProgress, styles })
                                                    -> PageModel (contract C1): page, width, height, rotate, engine, tier, ms, confidence, scale, canvas, release(),
                                                       blocks [{ bbox, lines, dir }], lines [{ text, confidence, bbox, quad, angle, baseline, size, dir, script, style?, words }]
                                                    all in PDF points on the page's unrotated scale-1 viewport; style from LE.ocrStyle when it is loaded
LE.ocr.detect(canvas, { signal, latin }) -> { langs, script, share, weak, lines }
LE.ocr.status(pdfBytes | pdfjsDoc, { maxPages, signal }) -> { count, pages:[{ page, chars, picture, scan }], scans:[0-based], text:[0-based] }
LE.ocr.makeSearchable(pdfBytes, { lang | langs, tier, pages (1-based), dpi, skipTextPages, signal, onProgress, minConfidence, confirmed })
                                                    -> Uint8Array with .report { pages:[{ page, words, uncertain, confidence, ms, weak, engine, tier, lines } | { page, skipped }],
                                                       words, uncertain, skipped, weak, tier, engines, fallback? }
                                                    lines: [{ text, confidence, box:{x,y,w,h}, quad, engine, dir, words:[{ text, confidence, box }] }] in page points
                                                    (pdf.js scale-1 viewport); keepText:false leaves them out
LE.ocr.available() -> Promise<[lang ids on this copy]>   from assets/data/packs.json (LE.downloads.manifest()); English always
LE.ocr.defaults() -> { dpi, maxPixels, maxDpi, small }    150 dpi and 4.5 MP pages on phones and devices with ≤ 4 GB
LE.ocr.languages() / languagesWithCache() / cachedLanguages() / engineCached() / engineBytes() / clearCache(id | 'engine')
LE.ocr.unload()                                     terminate both workers (frees 100–400 MB)

PS.ocr.run({ langs, tier, dpi, all, jobs })         the studio job (gate, Detect, plan, one download question, progress, cancel, swap with undo)
PS.ocr.readJobs([{ bytes, pages }], { label, langs | lang, tier, dpi, skipTextPages }) -> [Uint8Array] (+ .plan)
                                                    progress card + chip + cancel, no swap (used by D2, D10 and PDF to Office); the panel's languages and quality by default
PS.ocr.setLangs(ids) / setTier(id) / langs() / pickable()
PS.ocr.status() / check() / allText() / copyText() / saveText() / addSection({ order, render }) / state
PS.ocr.preview() -> rows still on screen [{ at, uid, docId, pageIndex, lines, words, uncertain }] / clearHighlight()

LE.scan.detect(source, { maxSide }) / warp(source, corners, { maxSide, maxSource, aspect }) / enhance(canvas, mode) / rotate90(canvas, q)
LE.scan.toSource(blob, { maxSide }) -> canvas (EXIF orientation applied, capped)
LE.scan.exportBlobs([{ out: Blob, mode }], { size: 'a4'|'letter'|'fit', dpi, onProgress, signal }) -> Uint8Array
LE.scan.exportPdf([{ canvas, mode }], opts)         (lab API, kept)
LE.scan.limits() -> { maxSource, outSide, warnPages, maxPages, small }
LE.scan.camera.supported() / start(video) / capture(video) / stop(video)

PS.scan.open({ camera }) / close() / addPhotos(files) / makePdf('studio' | 'download') / state
```

The searchable layer is Tesseract's GlyphLessFont in text render mode 3 (invisible), one `Tm` per word, added after the page's own content; the page image is not changed. Text extractors rebuild lines and spaces from positions, so the layer is drawn for them: every word of a line shares the line's angle and size, a line within 1.5 degrees of level is drawn level (each word stretched to its width with `Tz`), a tilted line keeps one `Tz` and fits each word with `Tc` (under 0.1 em, so it never reads as a space), and the gap before the next word is drawn between 0.25 and 0.5 em unless the words are more than 2 em apart (table cells). The standard reader pads its word boxes up to the neighbour, which without this loses spaces ("12March") or splits lines word by word. pdf.js is always opened with `isEvalSupported: false`.

## Languages and routes

The language decides the reader (spec section 3.2, `ROUTES` in `le-ocr-paddle.js`):

- Latin-script languages, Greek, Chinese and Japanese: the PP-OCRv6 reader of the chosen tier. A Latin line under 0.5 is read again by the classic reader when that language's data is already on the device; the higher score wins.
- Hindi: the Devanagari reader and the classic reader on every line; the classic reading wins whenever it has Devanagari letters (`tessFirst`, set by the benchmark), and the Devanagari reader's is kept for lines the classic reader could not read (its data missing on this copy, say). The classic `hin` data is part of the plan.
- Marathi, Nepali, Sanskrit: the Devanagari reader; lines under 0.6 are read again by the classic reader the same way (not measured yet).
- Korean: the Korean reader.
- Arabic: the line finder, the Arabic reader and the classic reader on every line (psm 7, `preserve_interword_spaces` 0, a cleaned strip); the classic reading wins whenever it has Arabic letters (`tessFirst`). Persian and Urdu: the same, but the higher score wins (not measured yet). Pieces of one row are joined right to left.
- Several languages: a line goes to a second script's reader when the first reading scores under 0.5, contains that script's letters, or leaves more than 30 % of the line's ink unread (a Latin reading of an Arabic line can come back as just its digits).
- Every other language with classic data (Bengali, Tamil, Russian, Thai and so on): the line finder, then the classic reader reads each line. Its data is part of the plan and downloads with the rest.
- With a classic quality the classic reader reads the whole page, as before; Classic, sharper uses the best_int data where a language has it (118 of 119), the fast data otherwise.

The classic language list (119 languages, fast and best_int, each with its size and sha256) lives in `scripts/fetch-ocr-data.js` (`PACKS`); `node scripts/fetch-ocr-data.js --catalogue` writes it into the generated table in `le-pdf-ocr.js`, which `scripts/build.js` reads into `assets/data/models.json`. Language data now loads through `LE.modelFetch` (this site's copy, sha256 and size checked before use and before it is stored). Fetch the data with `node scripts/fetch-ocr-data.js <ids> | all` (fast, into `assets/models/ocr/more/`) and `node scripts/fetch-ocr-data.js --best-int <ids> | all` (into `assets/models/ocr/best/`, from the npm registry tarball of `@tesseract.js-data/<id>` 1.0.0, folder `4.0.0_best_int`, checked against the registry's sha512 and then the table); both folders are git-ignored and uploaded with the site. Downloads are kept once in `node_modules/.cache/justedit/ocr-models/` (shared by every worktree).

## Engines and setups

| Setup | Used by | Engine | Files |
|---|---|---|---|
| `fast` | Quick | Tesseract 5 LSTM (tesseract.js-core 7.0.0) with fast data, whole page | engine 3.7 MB + 0.4 to 12 MB per language |
| `small` | Balanced | PP-OCRv6 small line finder + the reader for the language's script (`le-ocr-paddle.js`), onnxruntime-web 1.22 WebAssembly in a worker; classic line reads with fast data where the route asks | about 32 MB for Latin |
| `medium` | Most accurate (Latin, Greek, Chinese, Japanese, Korean, Hindi, Arabic) | PP-OCRv6 medium line finder (and medium Latin reader); WebGPU where `LE.support` reports it, WebAssembly otherwise | about 135 MB for Latin |
| `small-best` | Most accurate (languages with no standard reader) | as `small`, classic line reads with best_int data | `small` + the best_int data |
| `medium-best` | Most accurate when a language with no standard reader is read with a Latin one | as `medium`, classic line reads with best_int data | |
| `better` | no option (kept for callers and the benchmark) | Tesseract with best_int data, whole page | engine 3.7 MB + about 5 MB per language |

The panels offer `quick`, `balanced` and `best` (`TIER_IDS`). When a setup cannot run (missing, damaged or unreachable file, or
an engine error) the run drops to the next one (`medium` to `small`, `medium-best` to `small-best`, then `fast`), reports it
with `LE.support.reportFailure` and puts `fallback` on the result; the panel names the option that could not run ("Balanced
could not run here, so the quick reader was used."). Best_int line data that cannot be had for a language falls back to its
fast data for that read. An old call with only `lang` still reads with the classic reader and fast data, as before; `auto`
still lets `LE.downloads.pick` choose.

## The three options (24 November 2026)

The person picks the language first (step 1), then one of three options shown as cards (step 2, a radio group, not a
dropdown): **Quick**, **Balanced** (Recommended, the default) and **Most accurate**. The names say the trade-off in plain
words, in order: how fast against how careful. "High quality" was not used because nothing about the picture's quality
changes, only how carefully the words are read; "Standard" and "Classic" named engines, not outcomes.

Each card has its own colour (teal, blue, violet: `--por-quick`, `--por-balanced`, `--por-best` on `:root`, with dark
variants, AA ink on their tints), an icon and its name, so colour is never the only cue; then the download size for the chosen
languages in brackets ("(32.4 MB)", or "(on this device)"), one line on what it suits, a speed meter and an accuracy meter
(three bars each; the speed bars rank the three options' times a page for these languages, quickest 3 bars, equal times
equal bars) and the time a page ("about 1 s a page", "about 3
to 7 s a page", "about 30 s or more a page, best on a computer"). A note under the cards says Most accurate takes noticeably
longer and downloads more (or, where it does not take longer, that it downloads a little more). An option that cannot run
here is shown off with a short reason: Quick when a language has no quick data on this copy ("Not for Hindi"), Most accurate
where `LE.support` rates `ocr.paddle-medium` unsupported ("Does not run on this device"), any option whose reader failed to
start this session; `limited` adds "May be slow on this device". The reason stays at full contrast while the rest of the
card fades. When the saved option is off for the chosen languages (Quick, then Chinese on a copy without its classic data),
Balanced is drawn chosen and reads, a polite note under the cards says so ("Quick does not read Chinese (simplified), so
Balanced is used."), `plan()` gives the same reason, and the saved choice stays for languages Quick reads. Make searchable
checks the device (`LE.support.gate`) for the setup the option uses with these languages: Most accurate on Russian is
checked as the small line finder. The cards re-draw when the languages change. Arrow keys
move the choice (and skip options that are off), Home and End go to the ends, the group is one Tab stop; each card is named
by its name and size and described by "Recommended" (Balanced), its use, meters and time for screen readers. In Word,
PowerPoint and Excel the sizes appear once the reader table loads, with no click; Make text editable loads the table when
its pickers come into view.

Each option is an engine setup chosen per language route (`setupFor` in `le-pdf-ocr.js`; with several languages one setup
covers every language's wish: the larger line finder if any wants it, files counted once; best_int line data only for
the languages whose own wish asks for it, so Hindi or Arabic beside Russian keep their fast data). Quick needs the
language's classic data on this copy (else that language reads with Balanced's setup), and best_int data counts only
where this copy carries it (`assets/models/ocr/best/` listed by the build; else the fast data, and Most accurate on a
language with no standard reader is the same download as Balanced):

| Route | Quick | Balanced | Most accurate |
|---|---|---|---|
| Latin-script languages, Greek, Chinese, Japanese | classic reader, fast data (`fast`) | standard reader, small, weak lines read again by the classic reader when its data is on the device (`small`) | standard reader, medium (`medium`) |
| Hindi (and the other Devanagari languages), Arabic, Persian, Urdu | `fast` | small line finder + v5 script reader + classic line reads, classic reading first (`small`) | medium line finder + v5 reader + classic line reads with fast data (`medium`) |
| Korean | `fast` | small line finder + v5 Korean reader (`small`) | medium line finder + v5 Korean reader (`medium`) |
| No standard reader (Russian, Bengali, Thai, Hebrew...) | `fast` | small line finder + classic reader per line, fast data (`small`) | small line finder + classic reader per line, best_int data (`small-best`) |

Sizes (1 MB = 1,048,576 bytes; what the cards show before anything is stored): English 7.6 / 32.4 / 135.0 MB, Chinese 6.1 /
32.4 / 135.0, Hindi 4.8 / 24.5 / 74.3, Arabic 5.1 / 24.9 / 74.6, Korean 5.3 / 25.0 / 74.8, Russian 7.4 / 19.6 / 20.7, Bengali
4.5 / 16.7 / 17.6; English and Hindi together 8.7 / 44.8 / 147.3.

**Measured** (`node scripts/ocr-bench.js --engines quick,balanced,best`, Chromium, one thread, Windows 11 laptop, the warm
time a page; other jobs shared the machine, so times are high by up to 2 times; the Russian pages `ru-clean` and `ru-poor` were
added to `tests/fixtures/ocr-bench/make.js` for this):

| Page | Quick CER / IoU / time | Balanced CER / IoU / time | Most accurate CER / IoU / time |
|---|---|---|---|
| en-clean | 0.00% / 0.955 / 0.4 s | 0.00% / 0.885 / 8.8 s | 0.00% / 0.879 / 28 s |
| en-poor | 0.00% / 0.913 / 1.1 s | 0.00% / 0.893 / 5.4 s | 0.00% / 0.884 / 25 s |
| en-8pt | 0.46% / 0.937 / 0.9 s | 0.00% / 0.902 / 5.7 s | 0.00% / 0.886 / 34 s |
| en-75dpi | 18.17% / 0.231 / 0.6 s | 0.12% / 0.880 / 4.5 s | 0.12% / 0.881 / 30 s |
| en-lowcontrast | 0.00% / 0.936 / 1.3 s | 0.00% / 0.885 / 5.1 s | 0.00% / 0.900 / 34 s |
| hi-clean | 0.50% / 0.942 / 0.2 s | 0.50% / 0.931 / 1.3 s | 0.50% / 0.945 / 10.6 s * |
| hi-poor | 0.50% / 0.896 / 0.2 s | 0.50% / 0.902 / 1.4 s | 0.50% / 0.903 / 6.8 s * |
| ar-clean | 1.49% / 0.868 / 0.2 s | 0.99% / 0.709 / 1.5 s | 0.50% / 0.702 / 10.4 s * |
| ar-poor | 1.49% / 0.499 / 0.2 s | 0.50% / 0.500 / 1.1 s | 0.50% / 0.609 / 6.9 s * |
| fr-ar-mixed | 1.36% / 0.905 / 0.6 s | 0.39% / 0.809 / 5.7 s | 0.19% / 0.817 / 46 s * |
| ko-clean | 100.00% / 0.000 / 0.1 s | 0.00% / 0.879 / 1.5 s | 0.00% / 0.889 / 5.4 s |
| ko-poor | 0.97% / 0.594 / 0.2 s | 0.00% / 0.893 / 1.3 s | 0.00% / 0.898 / 3.5 s |
| ru-clean | 1.08% / 0.931 / 0.3 s | 1.08% / 0.906 / 1.0 s | 1.08% / 0.922 / 1.1 s |
| ru-poor | 1.08% / 0.559 / 0.5 s | 1.08% / 0.747 / 1.0 s | 1.08% / 0.773 / 1.1 s |

\* the `medium` setup (`--engines hybrid-medium`, run under heavier load). The first proposal for Hindi and Arabic was the
medium line finder with best_int line data (`medium-best`); measured, it read worse: Hindi 0.99% CER on the clean page,
Arabic 1.98% (clean) and 0.99% (poor scan), against 0.50% with fast data, so Most accurate there uses fast line data. The
best_int data on the small route (`small-best`) was no better either (Arabic 1.49% and 1.98%). For Russian, `small-best`
read the same letters as `small` with better word boxes on the poor scan (0.773 against 0.747) at the same time; `medium-best`
read the same at 6 times the time, so the larger line finder is not used for languages with no standard reader.

What this means for the person: Quick is right for clean Latin, Hindi and Arabic print (it also gives the tightest word
boxes) but fails on small or low-resolution print (en-75dpi) and on clean Korean (it read nothing on ko-clean); Balanced is
right for nearly everything; Most accurate earned nothing on these Latin pages (benchmark B said the same) and is offered for
hard real-world pages the fixtures do not cover, at 5 to 6 times Balanced's time.

## The standard reader's pipeline (`le-ocr-paddle.js` + `le-ocr-paddle-worker.js`)

1. **Plan.** `route(langs, tier)` groups the languages by the reader that covers their script (`ROUTES`), and `files()` lists the
   models, the dictionary and the runtime to fetch; `LE.ocr.plan` adds the classic files a hybrid route needs.
2. **Page prep.** The page is rendered by pdf.js (`isEvalSupported: false`) at the panel's detail (150, 200 or 300 dpi, capped
   at 9 MP, 4.5 MP on phones), shading is flattened and a skew over 0.5 degrees is straightened.
3. **Find lines.** The detector gets BGR input with ImageNet normalisation, sized to a multiple of 32 with the longest side at
   1280 px (Standard) or 1600 px (High accuracy). Post-processing: threshold 0.2, box score 0.45, unclip 1.4, rotating calipers;
   corners in TL, TR, BR, BL order, and vertical CJK columns turned the way PaddleOCR does.
4. **Read lines.** Each line is cut out by an affine warp into a 48 px strip (very long lines split at the widest blank run),
   strips are batched by width with output memory capped, and decoded with greedy CTC, keeping each letter's first and last
   time step. The orientation check (`ppocr-textline-ori`) runs only when asked (`opts.orientation`). The shared PP-OCRv6
   reader only picks letters of the languages chosen (`allowMask`, applied in the worker's argmax): basic Latin, digits,
   ASCII, Latin-1 and general punctuation and symbols always; each language's own accented letters (`LATIN_EXTRA`);
   Latin-1's other letters (À to ÿ: Sánchez, São Paulo, Søren), the Greek alphabet and super/subscripts (CO₂, 10⁻⁶) when
   the reader is at least 90% sure of them (on the person's newspaper pages a faint mark over a letter read "Ímaginary" at
   0.53 and "Reltón" at 0.82); every Greek letter form for Greek; Chinese characters, kana and full-width forms only when Chinese or
   Japanese is chosen. So a smudge or a word cut off at the picture's edge no longer comes back as a Chinese character, nor
   a plain letter as a Latin Extended one ("Šaturday"). A step where the mask took away a letter the reader was at least
   50% sure of lowers the next letter's score to match, so the line's score shows it. The v5 script readers are not
   limited.
5. **Map back.** Word boxes and letter positions go back through the affine into page pixels, word boxes are tightened to the
   ink (table rules ignored), each line gets a baseline, and spaces the reader dropped are put back from blank column runs
   (Latin, Devanagari, Hangul and similar, not CJK or right-to-left). The bar is never under the page's own gaps between
   letters (their 99th percentile, x 1.2), and before a line's last letter it is a full space (the reader places the last
   letter late: "stil l"). For the Latin-script languages a comma, semicolon, question or exclamation mark, or a full stop
   after a word, straight before a letter gets a space when a real blank (0.3 x the space bar, wider than the gaps inside a
   word) separates them, and punctuation then a quote then a letter gets one on the wider side of the quote ("more,
   'right", "wear," he"); never inside a link, path or code name (watch?v=abc, java.util.List, f(a,b), Inc.'s). Inside a
   token that is mostly digits, o and O read as 0 (3 digits or more, between digits, or after a digit in a 2-digit token or a
   decade), and l and I between digits as 1 ("199o", "'8os"); O2, O3, a cell O12 and Portuguese 1o stay.
6. **Order.** First, a line the line finder ran across a narrow column gutter is cut there (`splitAtGutters`: a blank wider
   than the line's own word spaces at the same place in three stacked lines, or in two with the columns' edges beside
   them; only the shared v6 reader's lines, as Korean and Devanagari pages are not measured yet). Words cut off at the
   picture's side edges (short boxes on the edge, most of what touches it, none sharing its row with a short line of
   about its height, as a receipt's prices do) are read last.
   Then a recursive XY-cut over the line boxes in the page's own frame: gutters are gaps of half a line height or more in
   the boxes' projection; columns are read one after the other while every paragraph band agrees with them, and a band
   that does not (a page header with a piece at each side, a headline or caption across the columns) is cut off first.
   Tables and forms (most lines under 4 words, on shared rows) read by row; a sidebar of short lines beside text columns
   stays a column. A column of short items each on the first row of a stack of lines beside it (list numbers with their
   hanging-indented text, the terms of a definition list, a form's labels with wrapped values) is one block with that
   stack, read item then stack. Chinese and Japanese lines count as running text by width (8 line heights), since their
   words split only at punctuation. Right-to-left lines are reversed as PaddleOCR does.
7. **Hybrid.** On hybrid routes the classic worker is lent as `opts.lineReader` (psm 7) and the higher calibrated score wins per
   line (calibration is identity until the benchmark sets it).

The worker is terminated after 60 s idle, on Cancel and by `LE.ocr.unload()`. First read with start-up about 4.3 s; then about
3.5 to 4 s per 200 dpi page on one thread (Standard), 20 to 40 s per page (High accuracy, WebAssembly), against about 0.4 to 0.6 s
for Classic smallest (wave 1 bench, headless Chromium). `scripts/ocr-bench.js` measures CER, WER, word-box IoU and time per page.

## Page model and styles

`LE.ocr.pageModel(input, { page, langs, tier, dpi, signal, onProgress, styles })` reads one page and returns it in PDF points on
the unrotated scale-1 viewport (`rotate` says how the page was turned): `blocks`, `lines` with `quad`, `angle`, `baseline`,
`size`, `dir`, `script`, `words` with confidence, and, when `LE.ocrStyle` is loaded, a `style` per line plus `pageStyle`
(`family`, `bodySize`, `paper`). The canvas stays on the model until `release()`.

`LE.ocrStyle` (`le-ocr-style.js`, canvas 2D only) gives the look:

- `analyze(canvas, lines, { dpi, fonts })`: paper and ink colour, coloured words (deltaE over 12) and highlights (deltaE over 15
  on 70 % of the word), size from the ink height against the font's ascent, family by comparing each word with renders of
  Arimo, Tinos and Courier Prime (Cousine) softened to the scan's blur, bold from ink mass against the page median, italic from a
  shear search, underline and strike from long ink runs, letter spacing fitted from word widths. Sizes are returned in points
  when `dpi` is given, so `pageModel` does not scale them again. `await LE.ocrStyle.ready()` loads the candidate fonts first.
- `paragraphs()`: alignment, line height, indent and first-line indent, list markers and headings.
- `inpaint()`: rebuilds the paper behind given boxes (glyph mask widened 2 px, max filter and blur, a residual from untouched
  paper, masked diffusion on textured paper), touching only the returned region. `mask()` returns one quad's glyph mask.

## Make text editable (Edit text)

`assets/js/le-pdf-editable.js` (module `editable`, after Edit text; spec 2026-11-23 sections 4.3 to 4.5) turns a page into paragraphs Edit text can open:

- **Scanned pages** (a picture over most of the page and no visible text; a page made searchable counts, its text layer is invisible): `LE.ocr.pageModel` with styles, grouped by `LE.ocrStyle.paragraphs`, given to Edit text through `PS.editText.registerProvider`. Nothing changes in the file until a paragraph is changed.
- **Changing one** (`onVirtualApply('ocr')`, `LE.pdfEditable.rebuildScanPage`): the words are erased from the picture at its own resolution (`LE.ocrStyle.inpaint`) and the picture is replaced in the file (JPEG 0.9, PNG under 256 colours; the old one is deleted when nothing else draws it); the old invisible layer and this module's previous layer (marked content `/LeEditable`) are taken out; invisible text is written for every paragraph left as it was; each changed paragraph gets a stand-in that `LE.pdfEditText.apply` retypes with its spans in the detected look (method `chosen`, project fonts as subsets, Noto faces for other scripts).
- **Pages with text**: "Use the modern text reader" gives paragraphs, list items and table cells from `LE.pdfToOffice._internals.readPage` + `layoutPage`; their edits are ordinary Edit text edits. "Also read text inside pictures" reads each picture on an ordinary page (a crop through `pageModel`).
- **Choices** (localStorage `le-pet-editable`): scope (this page, all scanned pages, chosen pages), Match the look, Clean background behind edits, the modern reader, inside pictures. The language and quality are the Scan & read text ones (`PS.ocr.mountPickers`), with one download question (`PS.ocr.allowPlan`). "Convert all now" (off by default) retypes every paragraph in one undo step.
- Entry points: the section (`?panel=edittext&job=editable`), "Make this page editable" when a page with no text is clicked, and "Edit this text" in the Scan & read text result.
- **Turned pages** (`/Rotate` 90, 180, 270): the reader works on the upright render; paragraphs are in the page's shown points, and the erase and the retype go through the page's own transform, so new text reads upright where the old words were (tests cover all four turns).
- **Pictures inside a form** (one level, common in scanner output): the picture is found through the form's Matrix and Resources and replaced in a copy of the form for this page, so other pages drawing the same form keep theirs. A picture two forms deep (or text not on any picture) is covered in the paper colour, with the note "This text is not on a picture that can be cleaned...".
- **Replace all** on pages this module read (`PS.editText.onReplace`): the replacement is made in the paragraphs (runs kept, "Replace with style" becomes a run), each page is rebuilt like an edit, and the new document gets the changed paragraphs; the engine skips those pages (it would only cover the invisible layer).
- **Scripts that need shaping** (Arabic, Hebrew, the Indic scripts, Thai, Tibetan, Myanmar, Khmer ...): Edit text's engine writes one glyph per character with no shaping or right-to-left order (checked: Devanagari comes out missing, Arabic as unjoined letters in the wrong order). Those lines keep the scanned picture and stay searchable, the editor says so ("Stays as scanned"), an edit that would type them is refused with the page unchanged, and Convert all leaves them. Right-to-left words in the invisible layer are written in the order they are seen, so pdf.js and copy and paste give them in reading order.
- The rebuild always starts from the current file and re-applies every changed paragraph, so a second edit of one paragraph, undo, redo and before/after stay consistent. Words under 60 % confidence get a dotted underline in the editor. The editor (U3) gives the same rich toolbar as for ordinary text: font, size, bold, italic, underline, strike, colour, highlight, super and subscript, alignment, line height, letter spacing, case and lists.
- Limits: an SMask on a replaced picture is dropped; pictures over 24 MP are downsampled when rewritten; a picture more than one form deep is covered in the paper colour, not cleaned; invisible text inside a form is not stripped.

## Reading scans for Word, Excel and PowerPoint (`le-pdf-to-office.js`)

- **Straight into the layout.** When `opts.ocr` is an object (`{ langs, tier, pages, insidePictures, minConfidence, confirmed, quiet, signal, onProgress, strict }`) and no `itemsFor` is given, `convert()` and `detect()` call `LE.ocr.pageModel` for each page that needs it, and `_internals.ocrItems(model)` turns lines and words into converter items: words sharing a look become one run (Arimo → Arial, Tinos → Times New Roman, Cousine or Courier → Courier New; bold, italic, colour, underline, strike, highlight, spacing, confidence), flagged `ocr: true`, so `layoutPage` finds headings, lists, columns and tables as it does for text PDFs. There is no searchable-copy step any more, and the open document is never changed.
- **Which pages.** `_internals.ocrWhich` uses the rule of `LE.ocr.status`: 25 letters or fewer (invisible text counted) plus a picture. `pages: 'all'` also reads pages with no text and no picture; with `insidePictures`, ordinary pages have only the words inside their pictures read (clear over the picture in PowerPoint; paragraphs beside it in Word). `scannedPages` delegates to `LE.ocr.status` when it is loaded.
- **Scan picture per format.** Word: text only for Editable, the scan behind the words for Exact layout (or keep the picture, then the words). PowerPoint: the scan as the slide picture with selectable words (default), or editable text only. Excel: tables in scans become cells, other words go on the text sheet.
- **Panel.** "Read text in scanned pages" is on by itself when scans are found; up to 3 languages and a reading quality are offered under it through `PS.ocr.mountPickers` (saved per job in `le-pto-<job>` as `langs` and `tier`; until chosen there, the Scan & read text choice stands), plus "Also read text inside pictures". `readerPlan` loads `ocr` and `ocrstyle`, waits for `LE.ocrStyle.ready()`, plans and asks the one download question through `PS.ocr.allowPlan` (the same request id as Scan & read text and Make text editable); then `convert` / `convertMany` read with `confirmed: true` and the reader is unloaded afterwards. The preview reads only when the reader is already stored (`plan.notCached === 0`); otherwise scanned pages show as pictures with a note.
- **Report.** `report.ocr = { langs, tier, pages: [{ page, how, engine, tier, words, uncertain, confidence, ms, weak, fallback? }], words, uncertain, weak, engines, tiers, failed, available }`. `minConfidence` leaves weak words out; a page that fails is listed and kept as a picture unless `strict`. The panel's page-by-page report shows words read and uncertain words per page.
- Tests: `node tests/run.js pdf-to-office` (scan cases with a stand-in reader; the real read skips without the model files).

## Hook in Find sensitive data (D2)

Two lines in `assets/js/le-pdf-security.js`, both no-ops without this module:

1. The search calls `(SEC.findWith || API.findSensitive)(src.bytes, { terms })` instead of `API.findSensitive(...)`. `SEC.findWith` (set by `le-pdf-ocr.js`) passes straight through unless the person asked to read the scans; then it finds the picture pages (`LE.ocr.status`), reads them into a temporary searchable copy (`PS.ocr.readJobs`, with Cancel), searches that copy, and marks matches on those pages `fromScan: true, possible: true` with " · read from a scan, please check" in the label, so they start unticked and the person confirms each one. The open document is not changed. Cancel falls back to the ordinary search.
2. After the "this page is a picture" notes: `if (SEC.scanHint) { var hint = SEC.scanHint(h); if (hint) s.appendChild(hint); }`. The hint names the scanned pages and has the **Read the scans and search again** button.

Redaction of a scanned page rasterises it (existing D1 behaviour), so an invisible text layer on that page is removed with it.

## Memory rules

- **One page at a time.** Make searchable renders one page with pdf.js, cleans it, encodes a PNG for the worker and releases each canvas (`width = height = 1`) before the next page; `page.cleanup()` after each page. pdf-lib holds the document itself (the file size), nothing per page.
- **Caps.** Working image ≤ 9 MP on computers, ≤ 4.5 MP on phones and devices reporting ≤ 4 GB (`LE.ocr.defaults()`); 300 dpi is offered on computers only. Scanner photos are capped at 3600 px (2400 px on phones, 2000 px at ≤ 2 GB) while editing; finished pages at 2339 px (A4 at 200 dpi), 1754 px on phones.
- **Finished scan pages are files, not bitmaps.** Each page in the tray is a JPEG (or PNG for Document mode) Blob plus a 220 px thumbnail URL; the source photo is kept as the picked File or a JPEG Blob so "Adjust" can re-open it. A 50-page scan holds 50 compressed files (typically 150–400 KB each) and one decoded photo at most. `warp()` reads the source canvas directly when it is already within the cap, and drops its own pixel copy as soon as the warp is done.
- **PDF export decodes one page at a time.** JPEG pages are embedded as they are; Document pages are decoded, packed to 1 bit per pixel and released.
- **Workers end with the job.** `LE.ocr.unload()` runs at the end of every studio job (success, error or cancel); WebAssembly cannot be interrupted, so Cancel terminates the worker.
- **Undo keeps the previous document** (bytes and its pdf.js handle) until the studio is closed, like every other studio document.
- **Phone warning.** At 30 pages on a phone (80 on a computer) the scanner suggests making a PDF and starting a new scan; 200 pages is the hard limit.

## Caches (owner, size, clear)

| Cache | Owner | Size | Listed / cleared in |
|---|---|---|---|
| Cache Storage `le-models-v1`, `x-le-model: ocr-engine` (`assets/vendor/tesseract/tesseract-core-simd-lstm.wasm.js`, or the plain core without SIMD) | `le-pdf-ocr.js` | 3.9 MB | Storage manager → AI models → "Text reader" (named with `LEPwa.describeModel`); `LE.ocr.clearCache('engine')` |
| `le-models-v1`, `x-le-model: ocr-<lang>` (`assets/models/ocr/eng.traineddata`, `more/<id>.traineddata`) | `le-pdf-ocr.js` | 4.1 MB English, 0.4–12 MB others | Storage manager → AI models → "Text reader: English"; `LE.ocr.clearCache(id)` |
| `le-models-v1`, `x-le-model: ocr-best-<lang>` (`assets/models/ocr/best/<id>.traineddata`) | `le-pdf-ocr.js` | 5.2 MB English | "Text reader: English (sharper)"; `LE.ocr.clearCache('best-<id>')` |
| `le-models-v1`, the standard reader's files (`x-le-model: ppocr6-small-det`, `ppocr6-small-rec`, `…-dict` and the others in `le-ocr-paddle.js`) | `le-ocr-paddle.js` through `LE.modelFetch` | 32 MB Standard, 135 MB High accuracy, 8–13 MB per script reader | "Text reader: Line finder, standard" and so on |
| `le-models-v1` entry for `worker.min.js` (only when the service worker fetched it) | service worker | 0.1 MB | AI models (by file name) |
| `localStorage` `le-ocr-langs`, `le-ocr-tier`, `le-ocr-recent`, `le-ocr-dpi`, `le-scan-mode`, `le-scan-size`, `le-scan-ocr` (`le-ocr-lang` is moved to `le-ocr-langs` once) | the two modules | a few bytes | "Reset all settings" |

The scanner itself stores nothing on the device: pages live in memory until Make PDF, Discard or closing the tab.

## Device support (`LE.support`)

| Id | Needs | Wants | Memory | Notes |
|---|---|---|---|---|
| `ocr.read` | `wasm`, `worker` | `wasm-simd`, `cache-storage`, `device-memory-4gb` | 350 MB | The classic reader; gated when the job starts (all qualities but High accuracy). Unknown answers (Safari and Firefox do not report memory) leave "Try anyway". Success and failures are recorded. |
| `ocr.paddle-small` | `wasm`, `wasm-simd`, `worker` | `cache-storage` | 600 MB | Standard. Download 34 MB. Rates the Standard option for `LE.downloads.pick`; a failure is recorded when it falls back. |
| `ocr.paddle-medium` | `wasm`, `wasm-simd`, `worker` | `webgpu`, `device-memory-4gb`, `cache-storage` | 1400 MB | High accuracy. Download 146 MB. Gated when chosen; WebGPU is used when `LE.support` reports it, WebAssembly otherwise. |
| `scan.camera` | `camera`, `secure-context` | `device-memory-4gb` | 250 MB | `degraded`: Try anyway is always offered; without the API the photo chooser opens instead. |
| `scan.cleanup` | `canvas-2d` | `device-memory-4gb`, `createimagebitmap` | 250 MB | Everything except the live camera. |

## Measured on this machine

See the report for the numbers of this build (headless Chromium, shared 4-vCPU Xeon; times ±30 %). The research note has the accuracy tables for the same engine.

## Limits

- Engine choice: the 22 November 2026 review (`docs/research/ocr-models-2026-11.md`) kept Tesseract; the 23 November design (`docs/superpowers/specs/2026-11-23-paddle-ocr-editable-office-design.md`) made the PP-OCRv6 reader the default, with the classic reader for the hybrid line reads, the classic qualities and as the fall back. Benchmark B (`docs/research/ocr-bench-2026-11.md`, `scripts/ocr-bench.js`) kept the detector limits (1280 / 1600) and the Latin threshold (0.5), made the classic reading win on Hindi and Arabic lines, and fixed the space restoring on light-on-dark lines, table cells and decimal numbers.
- The best_int data on the npm registry has no copy for German (Fraktur), `deu_latf`; its best_int line reads use the fast data.

- Accuracy is measured on rendered and synthetically degraded pages, not on real scanner or phone output; tables with ruled lines and very small print (under about 7 px x-height) are the weak spots. Matches read from scans are never auto-ticked for redaction.
- Right-to-left text layers (Arabic) and Devanagari are the least tested part of the PDF writer; only pdf.js was used to check the text layer (not Acrobat, Preview or Chrome's viewer).
- Page detection is right about 3 times in 4 on hard photos; the corner editor is always shown. Curled pages are straightened as flat pages. No blur or glare warning yet.
- No phone, iOS or real camera was available here: the camera path was tested with a canvas stream standing in for the camera. iOS Safari stills come from the video frame; "Use the camera app" is the better path there.
- HEIC photos open only where the browser decodes them (Safari).
- Up to three languages per run. Detect reads one page and picks one language; it does not yet tell Chinese simplified from traditional, or one Latin-script language from another (it keeps the Latin-script language chosen most recently).

## Build and hosting notes

- `assets/vendor/tesseract/` and `assets/models/` are already outside the precache (`ON_DEMAND` in `scripts/build.js`) and inside the `ocr` feature group (`FEATURE_FILES`), so the background downloader can fetch them for people who use the feature. The two new modules and CSS files are ordinary app files and are precached with the PDF Studio.
- Serve `.traineddata` with a compressible type or pre-gzipped (see the research note), otherwise first use is 8 MB instead of 3.5 MB on the wire.
- `scripts/fixtures/scanned.pdf` is generated by `node scripts/fixtures/make-scanned-pdf.js` (two scanned pages, one text page).
