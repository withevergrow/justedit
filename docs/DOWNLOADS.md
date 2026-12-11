# Download policy

Set by the owner, 12 November 2026. One rule for every part of the app that fetches something large: features, on-device models, fonts, packs. Feature code does not show its own download prompts; it asks `LE.downloads`.

## The rules

1. **Do not keep asking.** Download prompts and size notes appear as rarely as possible. The app decides from how the person uses it.
2. **One setting**, in Settings and in the storage manager: "Downloading features for offline use"
   - **Automatically, as I use them** (default). Things download in the background when a feature is used or is likely to be used next. No prompt for ordinary downloads; a quiet progress chip only.
   - **Always ask first.** One short question the first time each feature needs a download; the answer is remembered.
   - **Download now:** four buttons, each showing its size once: **Basic editor**, **Basic editor + models**, **Expert editor**, **Everything** (both editors and all models).
3. **Quality first, then speed.** When there are several options for the same job (for example background-remover models), pick the best-quality one this device can run well according to `LE.support`; among equals, the faster. Never pick a faster, worse option just to save time. If the best one is not on the device yet, use the best one that is and fetch the better one in the background for next time.
4. **Small enough means all at once.** If the editor's code and built-in data (not models, not the font library) is under 40 MB to transfer, raster images excluded (owner rule, 18 November 2026), download the whole editor on the first visit instead of feature by feature. The same test is applied to Basic + Expert together.
5. **When a question is still right, ask once:** a single download above the automatic limit, a metered or data-saver connection, or not enough free space. Say the size in whole megabytes, what it is for in a few words, and remember the answer.

## Numbers

| Thing | Value |
|---|---|
| Whole-editor threshold | 40 MB transfer size, raster images excluded |
| Automatic limit per download (auto mode, unmetered) | 60 MB |
| Metered or data-saver connection | ask above 5 MB |
| Free space | never fill past the storage manager's budget; ask if a download would |

## Contract for feature code

```
LE.downloads.mode()                      → 'auto' | 'ask'
LE.downloads.request({ id, name, bytes, kind: 'feature'|'model'|'font'|'pack', reason })
                                         → Promise<{ ok, why }>   // resolves at once when no question is needed
LE.downloads.track(id, { name, bytes })  → { progress(loaded), done(), fail(err) }   // one shared, quiet progress chip
LE.downloads.pick(options)               → the option to use now, and the one to fetch for next time
     options: [{ id, quality, speed, bytes, supportId, cached }]
LE.downloads.packs()                     → [{ id: 'basic'|'basic+models'|'expert'|'all', bytes, done, download() }]
```

Feature-detect it: when `LE.downloads` is missing, download without asking if the item is 60 MB or less and ask once otherwise.

## Implementation (12 November 2026)

`assets/js/le-downloads.js` + `assets/css/le-downloads.css`, loaded on every page by the loader at the end of `assets/js/app.js`.
Sheets reuse `le-pwa.css`. Tests: `tests/downloads.test.js`.

### Full API

```
LE.downloads.mode() / setMode('auto'|'ask')
LE.downloads.request({ id, name, bytes, kind, reason, confirmed, quiet })
     confirmed: true  the person just tapped a button that showed the size: only free space can stop it (no question)
     quiet: true      never show a sheet (background use): { ok:false, why:'ask' } where a question would be needed
     why: 'auto' | 'remembered' | 'kind' | 'asked' | 'confirmed' | 'not-now' | 'declined' | 'space' | 'ask'
LE.downloads.track(id, { name, bytes, cancel }) → { progress(loaded, total?), done(), fail(err), onCancel(fn) }
LE.downloads.pick(options) → { now, next, ranked }   options may carry fetch({ signal }) so `next` is fetched in the background
LE.downloads.packs() → [{ id, name, about, bytes, raw, gzip, files, state, done, progress, empty, download(), cancel(), remove() }]
LE.downloads.used(featureId)          a usage signal (feature modules call it when the person uses something)
LE.downloads.want({ id, name, bytes, kind, reason, files | fetch })   fetch this when idle
LE.downloads.pending() / log() / usage() / forget()
LE.downloads.on('request'|'deferred'|'done'|'fail'|'cancel'|'packs'|'log'|'used'|'mode'|'background'|'forget', fn)
     (also window events 'le-downloads:<name>')
LE.downloads.open()                   the settings sheet; also ?downloads=1 or #downloads on any page
LE.downloads.renderSettings(el), studioRow(ctx, host), ready (Promise of packs), refresh(), manifest()
```

### How the rules are applied

- **Auto mode**: silent when `bytes` ≤ 60 MB (5 MB when metered), it fits in free space and, for fonts (or `budget: true`), in the storage manager's download budget. Otherwise one sheet.
- **Metered**: `navigator.connection.saveData`, `type === 'cellular'` or `effectiveType` of `slow-2g`, `2g` or `3g`. Where the API is missing (Safari, Firefox) the connection counts as unmetered.
- **Space**: `navigator.storage.estimate()`. A download that would leave less than `min(20 MB, 5 % of the quota)` is refused with one polite sheet ("Not enough space … Free up space"), at most once per item per session.
- **Remembered**: "Download" is remembered per id (localStorage `le-downloads`); "Don't ask again for this kind" remembers the answer for the kind (feature, model, font, pack); "Not now" is remembered for the session (sessionStorage `le-downloads-session`) and the item is listed under "Waiting for your OK" in the settings, with a Download button.
- **Ask mode**: one question per id, remembered; no background downloads.
- **Chip**: one for the whole app, bottom left (above the studio's phone tab bar), appears only for downloads still running after one second, aggregates (`Downloading 2 items · 42%`), taps open a small list with Cancel, never a modal. Pack downloads run in the worker; a page opened meanwhile asks the worker (`le-pack-status`) and shows the same chip.
- **pick**: tiers `ok`, then `limited`, then `unknown` from `LE.support.check(supportId).status`; within a tier highest `quality`, ties by `speed` (number, or fast/medium/slow). `now` = the best cached option, else the best within the automatic limit, else the best; `next` = the best when it is not `now`, not cached, within the limit and the mode is auto.
- **Background**: only in auto mode, online, unmetered, battery charging or above 20 % (where `getBattery` exists), after 4 s without input, when the browser is idle. Any pointer, key, wheel or touch aborts the current file at once; it resumes later (files already stored are skipped). Candidates: wanted items (pick's `next`, `want()`), the files of features used twice in 30 days or once in the last 3 days (`features` in `packs.json`: cut-out → AI engine + Quick model; OCR → engine + English; expert → expert files), and fonts used by designs saved on this device (only where `LE.fonts` runs). Every download is logged in "What downloaded and why".
- **Usage signals** (localStorage `le-downloads-usage`): `{ f: { featureId: { n, first, last } } }`, at most 200 ids. Recorded automatically for studio tools (`data-panel-btn`, `data-cmd="tool:…"`), `data-le-feature` controls, `?tool=` deep links and visits to pages that need a download (the OCR, scan and background-remover labs); feature code may call `used(id)`. Nothing leaves the device. Cleared by "Forget what I use", "Reset all settings" and "Erase everything" in the storage manager.

### Packs (`assets/data/packs.json`, generated by `scripts/build.js`)

| Pack | Contents |
|---|---|
| Basic editor | What the worker precaches: pages, both studios, every tool, vendor code and built-in data, minus Expert files |
| Models (hidden; part of the combinations) | `assets/models/**` (cut-out models, the classic reader's English data, and any model present on this copy, e.g. `assets/models/local/` or the standard text reader's `assets/models/ocr/paddle/`), `assets/vendor/ort/**`, `assets/vendor/tesseract/**` |
| Expert editor | `assets/js/fx/**`, `assets/js/expert/**`, `assets/css/expert.css` (path rules, so new files are picked up) |
| Basic editor + models | both |
| Everything | Basic + Models + Expert, plus `LE.fonts.saveOffline('all')` (or `saveAllOffline`) and `LE.assets.saveStyleOffline('all')` |

**Parts (docs/INSTALL.md).** `packs.json` also splits the Basic editor into `parts` (shared core, Design Studio, PDF Studio, tools and pages) and lists the three installable `apps` with their parts and sizes. A studio installed on its own keeps only the core and its part offline (`LE.downloads.keep()`, marker `./__packs/app` in `le-packs-v1`); the suite and a plain browser visit keep everything, as described here. The settings section shows "Kept offline" with one row per part.

Not in any pack: labs pages, `pdf-lib-crypt`, the lucide/phosphor/emoji search data, collage sample photos and layouts (they stay on demand).

Sizes: `raw`, `gzip` (level 9) and `transfer` — gzip for text files of 1,000 bytes to 10 MB (what CloudFront compresses; it may
serve Brotli, which is smaller), raw bytes for everything else (models, `.wasm`, images, fonts). The 40 MB decisions use `transfer` without raster images.
1 MB = 1,048,576 bytes everywhere in this module. gzip sizes are cached in `node_modules/.cache/justedit/gzip-sizes.json`.

Decisions (printed by the build, written into `packs.json`, guarded by `tests/downloads.test.js`):
- `basicFirstVisit`: Basic < 40 MB → the worker precaches it on the first visit (today: 3.0 MB). Otherwise only the critical files are precached and the rest is kept as it is used.
- `expertWithBasic`: Basic + Expert < 40 MB → the Expert files are part of that first download. Otherwise the first time any Expert file is fetched (Expert mode switched on, or a design that needs the renderer) the worker stores a marker in `le-packs-v1` and downloads the rest of the Expert files in the background (progress in the chip); every later version's install adds them to its own download, so they stay offline. The Expert pack button does the same on request.
- `LE_PACK_DECISION=split|whole node scripts/build.js` pins a decision (tests).

Pack downloads go to the worker (`le-pack` message): resumable (stored files with the right size are skipped), cancelable (`le-pack-cancel`), verified (every file stored, sizes match the manifest), three files at a time, progress to every open page (`le-pack-progress`). Files go where the storage manager lists them: models and runtimes in `le-models-v1` (with `x-le-model`), app files in the current version. The worker now also keeps `assets/vendor/tesseract/**` in `le-models-v1`. Without a worker (blocked, first second of the first visit) the page downloads the files itself.

## Text reader (23 November 2026)

Reading scanned pages (Scan & read text, Make text editable in Edit text, and PDF to Word, Excel and PowerPoint) needs a text
reader on the device. Nothing is fetched before the person starts a read, and the document itself never leaves the device: only
the reader's files come down. Code: `assets/js/le-ocr-paddle.js` (the standard reader, `LE.ocrPaddle`) and
`assets/js/le-pdf-ocr.js` (the classic reader, the plan and the panel). Details of the engines and routes: docs/PDF-OCR-SCAN.md.

### The one-question rule

Every run works out a plan first (`LE.ocr.plan({ langs, tier })`: which reader, which files, which of them are already stored),
then asks `LE.downloads.request` **once** for the sum of everything not yet stored (`plan.notCached`), with id
`ocr-<tier>-<langs>` and kind `model`. Scan & read text, Make text editable (`PS.ocr.allowPlan`) and the office export
(`readerPlan` in `le-pdf-to-office.js`) use the same id, so a yes in one is remembered by the others. In automatic mode that is
silent up to 60 MB (5 MB on a metered line); Most accurate for a Latin-script language (about 135 MB) always gets the one question. The files then load
with `confirmed: true`, so no second question appears. "Not now" fetches nothing and leaves the document as it was ("Text reading
needs a one-time download of N MB."). The office preview never downloads: until the reader is stored, scanned pages show as
pictures in it. Progress shows on the studio's progress card and the shared chip; Cancel stops the download and the read.

The panels ask for the language first, then offer three options as cards: **Quick**, **Balanced** (Recommended, the default)
and **Most accurate**, each with its size for the chosen languages in brackets, or "(on this device)". The option is the
person's choice and is read as asked (`tier: 'quick'|'balanced'|'best'`, resolved per language route to an engine setup;
docs/PDF-OCR-SCAN.md "The three options"). Callers that still pass `tier: 'auto'` get `LE.downloads.pick` as before (Standard,
Classic sharper or Classic smallest by quality, then speed; High accuracy only when stored; offline, what is stored).

### Sizes per option and language route

1 MB = 1,048,576 bytes. The standard reader adds onnxruntime-web (`assets/vendor/ort/`, or the WebGPU build,
for the medium line finder where `LE.support` reports WebGPU). The classic engine is 3.7 MB (`assets/vendor/tesseract/`). onnxruntime-web downloads as its
Brotli copy (docs/DEPLOY.md, "The compressed AI engine"): 1.7 MB, or 4.0 MB for the WebGPU build. The tables below were counted at 2.8 MB (7 MB), so a first use is 1 MB (3 MB) less.

| Route | Quick | Balanced | Most accurate |
|---|---|---|---|
| English | 7.6 MB (classic engine + fast data) | 32.4 MB | 135.0 MB (medium line finder and reader) |
| Chinese, Japanese and the other Latin-script languages, Greek | engine + fast data (Chinese 6.1 MB) | 32.4 MB | 135.0 MB |
| Hindi | 4.8 MB | 24.5 MB | 74.3 MB (medium line finder + Devanagari reader + classic line reads) |
| Arabic | 5.1 MB | 24.9 MB | 74.6 MB |
| Korean | 5.3 MB | 25.0 MB | 74.8 MB |
| No standard reader (Russian, Bengali...) | engine + fast data (Russian 7.4 MB) | line finder + classic per line (Russian 19.6 MB) | the same with best_int data (Russian 20.7 MB) |
| Several languages | each language's data once | shared files once (English and Hindi 44.8 MB) | English and Hindi 147.3 MB |

The older per-engine sizes, for callers that still pass the old ids:

| Language route | Standard (`small`) | High accuracy (`medium`) | Classic, sharper (`better`) | Classic, smallest (`fast`) |
|---|---|---|---|---|
| Latin-script languages, Greek, Chinese, Japanese (PP-OCRv6 reader) | 32.5 MB (line finder 9.4, reader 20.2, list 0.1, engine 2.8) | 135 MB (line finder 59.2, reader 73.0, engine 2.8; 139 MB with WebGPU) | engine + best_int data (English 5.0 MB) | engine + fast data (English 3.9 MB) |
| Hindi (Devanagari reader, and the classic reader on every line) | about 24.6 MB (19.8 + classic engine 3.7 + Hindi data 1.1) | about 74 MB | as above | as above |
| Marathi, Nepali, Sanskrit (Devanagari reader) | 19.8 MB | 69.5 MB | as above | as above |
| Korean (Korean reader) | 25.1 MB | 74.8 MB | as above | as above |
| Arabic, Persian, Urdu (Arabic reader, and the classic reader on every line) | about 25 MB (19.9 + classic engine 3.7 + Arabic data 1.4) | about 75 MB | as above | as above |
| Other scripts with classic data (Bengali, Tamil, Russian, Thai and so on: the line finder, then the classic reader per line) | about 16 to 28 MB (line finder 9.4 + engine 2.8 + classic engine 3.7 + that language's data, 0.4 to 12 MB; Russian 19.6 MB) | about 66 to 78 MB | as above | as above |

The Latin, other Devanagari and other routes also re-read weak lines with the classic reader, but only when that language's classic
data is already on the device; it is never downloaded for that. Up to 3 languages per run: the plan adds each route's files
once. The panels show each option's size for the chosen languages in brackets, or "(on this device)".

### Where the files come from

- **Standard reader models** (`MODELS` in `le-ocr-paddle.js`, 8 `.onnx` files, Apache-2.0): Hugging Face at a pinned commit
  first (owner rule), then this site's copy `assets/models/ocr/paddle/<id>.onnx`, then the backup
  `https://agents.justedit.io/models/<sha256>/<file>`. Every file is checked against its sha256 and size before use and
  before it is stored (`LE.modelFetch`). The `.onnx` files are git-ignored: `node scripts/fetch-paddle-ocr.js all` fills them
  from the shared cache, and deploy uploads them.
- **Reader dictionaries** (`*.dict.txt`, 2 KB to 75 KB): committed, served from this site only, sha256-checked
  (`.gitattributes` keeps their LF endings).
- **Classic data**: this site only. English fast data is committed (`assets/models/ocr/eng.traineddata`); the other fast data
  (`assets/models/ocr/more/`) and best_int data (`assets/models/ocr/best/`) are git-ignored, fetched with
  `node scripts/fetch-ocr-data.js [--best-int] <ids> | all`, and uploaded with the site. Without `best/`, Classic sharper fails
  and the run falls back to Classic smallest.
- **Developer cache**: `node_modules/.cache/justedit/ocr-models/` in the main checkout, shared by every worktree.
- `assets/data/packs.json` is committed as built without the git-ignored model files; the downloads pack-manifest test compares
  it with `build.packsJSON(version, { tracked: true })`, so fetched models in a checkout do not make it stale. Of the text reader's
  models only the Standard reader (`ppocr6-small-*`, about 31 MB) is in the model packs; High accuracy, the per-script readers
  and the line-orientation model download only when a read needs them. `assets/data/models.json` lists every model with its sha256.

### Cache

Everything goes to Cache Storage `le-models-v1` with an `x-le-model` id (`ppocr6-small-det`, `ppocr6-small-rec`,
`ppocr6-small-rec-dict` and so on, `ocr-engine`, `ocr-<lang>`, `ocr-best-<lang>`, `ai-engine`). The storage manager lists them
under AI models ("Text reader: Line finder, standard", "Text reader: English (sharper)"), and each can be removed there or with
`LE.ocr.clearCache(id)`. The workers end with each job (`LE.ocr.unload()`), so the reader holds no memory between runs.

## Sharing files (18 November 2026)

`assets/js/le-share.js` + `assets/css/le-share.css` (module `share` in both studios' loader maps). One call for every
"Share" button: the Design Studio's Download panel (Image, Every size, Slides, Replay), the PDF Studio's Save & export
panel (**Share PDF**, **Share as images**), Documents (**Share** next to Download PDF) and the print-shop file.

```
LE.share.send(items, { title, text, zipName, base, guard, say(msg), download(blob, name) })
     → 'shared' | 'cancelled' | 'downloaded' | 'sheet'      (items: File, Blob, { blob, name }, or a list)
LE.share.supported(files?)    navigator.share + navigator.canShare({ files }) (Web Share API level 2)
LE.share.whatsapp(files)      → { ok, over, large, total, count, tooMany }
LE.share.smaller(file, { target })   image: resize + JPEG 85 % (PNG when transparent), never under 1080 px long edge;
                                     PDF: LE.pdf.compress 'balanced', then 'small' if still over
LE.share.fileName(base, ext)  LE.share.toFiles(items, base)  LE.share.data(files, opts)  LE.share.LIMITS
```

How it decides:
1. **Over WhatsApp's limits** (photos and videos 16 MB; documents 100 MB, the safe line for older apps and some
   WhatsApp Web sessions, current apps take 2 GB; 30 files at a time) → a sheet first: **Make it smaller**, **Share
   anyway**, **Download**. A document over 16 MB is allowed but flagged "large for a chat".
2. **The browser can share these files** → the system share sheet with `files`, `title` (names the share on Android) and
   `text` (the caption WhatsApp, Mail and Messages show). On iPhone and iPad `text` is left out: some apps (WhatsApp
   among them) keep only the text when text and files arrive together.
3. **The share needs a fresh tap** (`NotAllowedError`: the file took longer than the browser's user-activation window)
   → "Your file is ready" with one **Share** button.
4. **No file sharing** (desktop Firefox, some desktop browsers) → the file downloads (several as one .zip) and a sheet
   offers **Copy image** for a single picture and explains how to send it with WhatsApp Web or the desktop app (drag the
   file in, or paste the image). The "Open WhatsApp Web" link is an ordinary link the person taps; nothing is sent.

File names: the studio's own (`c.safeName`), the PDF Studio's File name box, and for Documents
"`<Document title> <number> <customer>.pdf`" with the caption "`<title> <number> from <business> · <total>`".
Captions are plain words: no links, no tracking, no app name.

### Manual checklist on real phones (not automatable here)

Tests mock `navigator.share`/`canShare` (`tests/share.test.js`). Before a release, check on real devices and note the
date, device, OS and browser versions:

**Android (Chrome, then Samsung Internet), WhatsApp installed**
- [ ] Studio → Download → PNG → **Share** → WhatsApp → a chat: the picture arrives as a photo with the design name as its caption.
- [ ] JPG, All pages: both pictures arrive in one message; the caption is on the first.
- [ ] PDF (one page and all pages): arrives as a document named `<design>.pdf`; open it in WhatsApp; the caption shows (newer WhatsApp versions show document captions; older ones send it as a separate message or drop it: note which).
- [ ] PDF Studio → Save & export → **Share PDF** and **Share as images** → WhatsApp: file name kept, pages as separate photos.
- [ ] Documents → IN tax invoice → **Share** → WhatsApp: "Tax invoice <number> <customer>.pdf", caption with the number and ₹ total.
- [ ] A 20 MB+ photo (e.g. Every size at 4×): the "Too big for WhatsApp" sheet appears; **Make it smaller** → "Your file is ready" → Share works and the photo arrives sharp.
- [ ] A slow share (Every size with 6 sizes on a mid-range phone): if the share sheet does not open by itself, "Your file is ready" appears and one tap opens it.
- [ ] Cancel the Android share sheet: no error, no download.
- [ ] Share to Gmail and to Google Drive: file name and type kept, the caption becomes the email body.
- [ ] Send to print shop → **Share** → WhatsApp and Gmail: the PDF arrives intact (open it, check page 1 is the spec).

**iPhone and iPad (Safari, then Chrome for iOS)**
- [ ] PNG / JPG / PDF to WhatsApp, Messages, Mail and AirDrop: the files arrive (no caption on iOS by design; the file name carries the meaning).
- [ ] Save to Files from the share sheet: the name and extension are kept.
- [ ] Documents → **Share** → Mail: the PDF is attached with its name.
- [ ] The 5-second activation window: share a multi-page PDF of a large design; the "Your file is ready" sheet appears when needed and works.
- [ ] Copy image is not offered where sharing works; where it is offered (iPadOS desktop mode), paste into Notes works.

**Desktop**
- [ ] Firefox (Windows, macOS, Linux): Share downloads the file and shows Copy image (pictures) and the WhatsApp Web hint; Copy image then Ctrl+V in WhatsApp Web sends the picture.
- [ ] Chrome and Edge on Windows: the Windows share sheet opens with the file; Safari on macOS: the share menu (AirDrop, Messages, Mail).
- [ ] Chrome on macOS and Linux (file sharing support varies by version): whichever path runs is honest about it.

## Send to print shop (18 November 2026)

`assets/js/le-printshop.js` (module `printshop`, needs `share`; studio Download panel → **Send to print shop**).
One PDF a local print shop accepts as is:
1. **Spec page** (A4, or Letter in US/CA locales): finished size in mm and inches, bleed, pages and sides, quantity and
   the sheets it needs at N-up, a paper suggestion by kind (cards 350 gsm, invitations 300–350 gsm, tents 300 gsm
   scored, stickers, flyers, posters, letters), fold lines for table tents and folded cards, a resolution check for
   each page and each photo (≥ 280 dpi sharp, ≥ 200 good for cards and invitations, below that "soft"), and the colour
   note: the file is RGB (sRGB), JustEdit cannot make true CMYK, please convert with the press profile; bright
   screen colours that CMYK cannot reach (approximate FOGRA39-like test: electric blues and cyans, bright greens,
   violets, neon oranges, pure screen reds) are named with swatches when over 1 % of the design. A thumbnail of
   page 1 with its trim line.
2. **Artwork**, one PDF page per design page at 100 %: the design's own bleed (makers' crop marks are read to find it)
   or 3 mm made by extending the edge pixels (on by default for pages without bleed), crop marks outside the bleed,
   dashed fold ticks in the margin, a slug line, `TrimBox` and `BleedBox`. Screen-only guides (crop marks, safe-area
   guides, sheet marks, fold lines) are hidden from the artwork. Pages are drawn at 300 dpi of the finished size,
   capped by what the device can draw (`c.maxScale`).
3. **N-up** (optional): 2-up or 4-up on A4, US Letter or A3, centred, bleed kept (gutter = 2 × bleed), pieces turned
   when that is the only way they fit, cut marks in the margins on every trim line, backs mirrored for double-sided
   pieces. If the pieces do not fit at 100 % the panel says so and suggests A3 or 2-up.
Pages without a print size (any design) choose a finished size: the closest shape from a list (cards, A6, 4 × 6,
5 × 7, A5, square, sticker, A4, Letter, A3), or a custom 5-inch-wide size with the same shape. Maker print sheets
(pages with `sheet-marks`) are left out of "All designs". `LE.printShop`: `analyse(doc, assets)`, `nup(o)`,
`gamut(imageData)`, `dpiVerdict(dpi)`, `pageFromCanvas(canvas, o)`, `build(o)`, `open(studioCtx)`.

## The done card

After a file is saved, `LE.done.show({ name, blob })` (`assets/js/le-done.js`) shows "Saved to your Downloads folder as <name>" with Download again, Share (native, when files can be shared), Email, WhatsApp and Copy file name. `IT.download` in `app.js` calls it for every tool page (loading the file on the first download); the studio loads it as the `done` module. The document maker and bulk tools: call `LE.done.show({ name, blob })` after the download and pass `{ quiet: true }` to `IT.download` to avoid the old toast. Email and WhatsApp links carry only the file name and say to attach the file from Downloads.
