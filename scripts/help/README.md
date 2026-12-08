# The help centre (`/help/`)

Step-by-step guides for every JustEdit feature, with screen recordings for the main features and pictures for the
smaller ones. Everything is made from the real app.

| What | Where | Shipped? |
| --- | --- | --- |
| Guide text, one file per area | `scripts/help/content/<area>.json` | no (build input) |
| Capture scripts, one folder per area | `scripts/help/capture/<area>/<name>.js` | no |
| Clips | `assets/media/help/<area>/<name>.webm` and `.mp4` | yes, on request |
| Pictures and clip posters | `assets/photos/help/<area>/<name>.webp` | yes, on request |
| Checking copies (JPEG) | `.benchtmp/help/<area>/` | no (git-ignored) |
| Pages | `help/index.html`, `help/<slug>/index.html` | yes, generated |
| Look and behaviour | `assets/css/help.css`, `assets/js/le-help.js` | yes |

```bash
node scripts/help/capture.js <area> [name ...]   # record clips and pictures (starts its own preview server)
node scripts/build-help.js --check <area>        # check one area's content file, writes nothing
node scripts/build-help.js                       # write every page (also run by scripts/build.js)
node scripts/build-help.js --report              # every guide with its clip and picture count
```

The worked example to copy is the collage guide: `content/layouts.json`, `capture/layouts/collage.js` (a clip) and
`capture/layouts/collage-shots.js` (pictures).

## Who reads this

Small business owners, shopkeepers, teachers, parents, office staff. Most are new to editing tools. They arrive with a
job ("I need to shrink this PDF") and want to see exactly where to click. Write for them:

- Plain words and short sentences. Say what to click and what happens. No jargon without a few words of explanation.
- Name every control exactly as the app shows it, in bold: `**Download**`, `**Corner radius**`. Open the app and read
  the label. Never guess a label.
- Keys go in backticks: `` `Ctrl+Z` ``.
- **No em dashes or en dashes anywhere** (the build refuses them). Use a full stop, comma, colon or "and".
- British spelling, as on the site: colour, centre, licence (noun).
- Only state what you saw the app do, or what the code or `docs/*.md` say it does. No invented limits, numbers or
  features. If you could not confirm something, leave it out.
- The privacy line is fixed wording and is added by the generator. Do not write your own version of it. You may say
  plainly that a file is not uploaded where that matters to the task.
- No marketing voice. This is help, not a landing page.

## A content file

```jsonc
{
  "area": "layouts",                 // must equal the file name
  "title": "Collages, sizes and batches",
  "blurb": "One line that says what is in this area.",
  "icon": "grid",                    // image layers wand sliders grid file shield swap wrench bolt chart robot device receipt sparkles book
  "hue": "photo",                    // photo | pdf | convert | util  (accent colour)
  "order": 4,                        // position on the help home
  "updated": "2026-11-27",
  "articles": [ { ...guide... } ]
}
```

A guide:

```jsonc
{
  "slug": "collage-maker",           // URL /help/collage-maker/ ; lowercase-hyphenated; unique across ALL areas
  "title": "Make a photo collage",   // a task, the way a person would ask for it
  "summary": "One or two sentences, under 220 characters.",
  "time": "2 min",                   // honest reading-and-doing time
  "featured": true,                  // optional; at most one per area, only for a guide with a clip
  "keywords": ["collage", "photo grid"],   // other words people would search for
  "launch": { "href": "studio/?tool=collage", "label": "Open the collage maker" },   // site path, no leading slash
  "video":  { "name": "collage", "alt": "Screen recording: what happens, in order.", "caption": "Short caption." },
  "steps": [                          // the main path, 3 to 6 steps
    { "title": "Do this", "text": "What to click and what you see.", "shot": { "name": "collage-open", "alt": "What the picture shows.", "caption": "Optional." } }
  ],
  "sections": [                       // one per sub-feature or option: this is where "everything it can do" goes
    { "title": "Swap two photos", "text": "A paragraph, or an array of paragraphs.", "bullets": ["optional"],
      "shot": { "name": "...", "alt": "..." }, "video": { "name": "...", "alt": "..." }, "tip": "optional", "note": "optional privacy or safety note" }
  ],
  "tips": ["Good to know lines."],
  "shortcuts": [["Ctrl+Z", "Undo"]],
  "faq": [{ "q": "A real question?", "a": "A short honest answer." }],
  "related": ["another-slug"]         // guides in any area; unknown slugs are dropped at the full build
}
```

Inline text supports `**bold**`, `` `key` `` and `[link text](target)`. A link target is a site path
(`studio/?tool=collage`), another guide (`help:collage-maker`) or a full `https://` address.

**How much per guide.** A main feature gets a clip (8 to 20 seconds) plus 3 to 6 steps with a picture on most steps, then
a section for each sub-feature or option, with a picture wherever the control is not obvious. A small feature or tool gets
steps and 2 to 4 pictures; give it a clip too if it is quick to record. A guide with no picture at all is not finished.
Cover the sub-features: every option, mode, export choice and setting in your territory should be findable in some guide.

## Captures

A capture is a small Playwright script. `run(p, base, t)` gets the page `p`, the server address `base`, and a toolkit `t`.

```js
/* scripts/help/capture/<area>/<name>.js */
'use strict';
module.exports = {
  kind: 'clip',                       // or 'shots'
  // posterAt: 0.82,                  // clip only: which moment becomes the poster (0 to 1); default is near the end
  // init: () => { localStorage.setItem('x', 'y'); },   // optional, runs in the page before the app starts
  async run(p, base, t) {
    await t.studio('/studio/?tool=collage');           // open the Design Studio and wait for it
    t.mark('start');                                    // clip: keep from here ...
    await t.tap(p.getByRole('button', { name: 'Add photos' }));   // moves the visible pointer, then clicks
    await t.pause(900);
    t.mark('end');                                      // ... to here
  }
};
```

For pictures: `kind: 'shots'` and `await t.shot('name', opts)` once per picture. `opts`:

- nothing: the whole window (1280 x 800). Best for "where am I" pictures.
- `{ el: locatorOrSelector, pad: 12 }`: just that element, for a close look at one panel or dialog.
- `{ clip: { x, y, width, height } }`: a hand-picked rectangle.
- `{ ring: locatorOrSelector }` (or an array): draws an orange ring around the control the step is about. Use it
  whenever a picture says "click this". Combine with any of the above.

Toolkit: `t.to(target)` move the pointer, `t.tap(target)` move then click, `t.slide(rangeInput, value)` drag a slider,
`t.type(target, 'text')` type letter by letter, `t.pause(ms)`, `t.ring(target)` / `t.unring()`, `t.studio(url)`,
`t.fromPhoto('/assets/photos/collage/people-07.jpg')` start a design from a photo, `t.panel(id, opts)` open a studio
panel, `t.addFiles([path])` add files through a page's "Choose" button, and `t.sample`:
`t.sample.photo(0..2)`, `t.sample.pdf('invoice' | 'offer-letter' | 'tenancy-agreement')`, `t.sample.list('certificate')`,
`t.sample.fixture('pdf-security/...')`, `t.sample.file('assets/photos/collage/garden-05.jpg')`.

Every capture starts in the Aqua theme, light, at 1280 x 800, with first-run coaching, pets and install prompts hidden.

**Finding your way in the app.** Do not guess selectors. Look them up:

- `tests/*.test.js` drive every feature with working selectors and waits. Search them for your feature first.
  `tests/lib/harness.js` has shared helpers.
- `scripts/gen-media/clips/*.js`, `scripts/record-home-clips.js` and `scripts/record-alt-clips.js` are existing clips of
  many features (cut-out, edit, invoice, redact, certificates, sizes and most small tools). Adapt them; `mark('start')`
  there is `t.mark('start')` here, and `_util.js` helpers are on `t`.
- `assets/data/site.json` lists every feature with its `launch` address. Design Studio: `studio/?tool=<id>`,
  `studio/?make=<maker>`, `studio/?mode=expert`. PDF Studio: `pdf-studio/?panel=<panel>&job=<job>`.
- In the Design Studio, `window.LEStudio` has `openPanel(id, opts)`, `cmd(name)`, `scene.layers()`, `scene.select([])`,
  `newFromPhoto(file)`; `LE.modules.needAll(['collage'])` loads an on-demand module.
- `docs/*.md` explain each area (MAKERS, CHARTS, QR, VARIABLES, EXPERT-UI, FX-REFERENCE, RAW-HDR, DOCUMENTS, PDF-OCR-SCAN,
  SHAPES, MAPS, FONTS, INSTALL, AGENT-GUIDE, AGENT-CLI, EMBED, SITE).

**Sample content only.** Photos from `assets/photos/collage/` and `assets/photos/stock/`, PDFs from `assets/samples/pdf/`
and `scripts/fixtures/`, lists from `assets/samples/`. Anything typed must be plainly invented (Asha Rao, Maple Street
Bakery, hello@example.com). Never a real person's details, never a real key or password.

**Check every picture and clip by eye.** After each run, open the JPEG copy in `.benchtmp/help/<area>/` with the Read
tool (`<name>.jpg` for a picture, `<name>-sheet.jpg` for six frames of a clip, `<name>-error.jpg` after a failure) and
confirm that it shows exactly what your text says: the right panel open, the right control ringed, real content on the
canvas, nothing cut off, no error message, no loading spinner, no empty state where a result should be. If it does not,
fix the script and run it again. Then delete the wording that no longer matches. A clip must show the feature working
from start to result; aim for 8 to 20 seconds and keep it under 800 KB per file (the tool reports sizes).

If a feature cannot run in a headless browser on this machine (a camera, a model that is not downloaded, a file type
with no sample), do not fake it. Show the real starting screen, describe the steps from the code and docs, and list it
in your report.

## Rules for whoever writes an area

- Write only inside your own area: `scripts/help/content/<area>.json`, `scripts/help/capture/<area>/`,
  `assets/media/help/<area>/`, `assets/photos/help/<area>/`. Change nothing else in the repository. Other people are
  working in this checkout at the same time.
- Do not edit product code, even to fix a bug you find. Report it instead.
- Do not run `node scripts/build.js`, `node scripts/build-help.js` without `--check`, or the test suite. Do not commit.
- Run one capture command at a time and wait for it to finish (one browser per person).
- Before you finish: `node scripts/build-help.js --check <area>` must print "No problems." and list no picture or clip
  as "not on disk yet". Remove capture scripts and media you ended up not using.
- Finish with a short report: the guides you wrote (slug, clip yes or no, picture count), anything you could not
  capture and why, and any product bug or confusing label you noticed, with the page and the steps.

## Areas

**One page per individual feature and per mini app.** Every tool page, every quick maker, every tile in the photo
studio's Apps panel, every PDF Studio job and every document type gets its own guide at its own address. Do not fold
two features into one guide. The only things that share a guide are preset variants of one tool (the "compress to 100
KB" pages are the compressor with a target filled in; "PNG to JPG" is the converter with formats chosen): give those a
section in the tool's guide that names each variant and links to it. `assets/data/apps.json` lists every app the site
knows; nothing in your territory may be missing from the help centre.

Twenty-four areas. Each lists the guides it must have; the slugs are fixed so areas can link to each other. Add more
guides where your territory has features these do not cover (keep new slugs specific, so they cannot clash).

| # | Area file | Title on the help home | hue, icon |
| --- | --- | --- | --- |
| 1 | `tutorials` | Tutorials for the basics | photo, book |
| 2 | `getting-started` | Getting started | util, device |
| 3 | `photo-studio` | Design Studio basics | photo, image |
| 4 | `design-elements` | Text, photos, shapes and layers | photo, layers |
| 5 | `layouts` | Collages, sizes and batches | photo, grid |
| 6 | `photo-editing` | Edit and fix photos | photo, wand |
| 7 | `templates-brand` | Templates, fonts and brand | photo, sparkles |
| 8 | `charts-qr` | Charts, QR codes, shapes and motion | util, chart |
| 9 | `background-generators` | Backgrounds, patterns and glass effects | photo, sparkles |
| 10 | `quick-makers` | Quick makers for work | photo, bolt |
| 11 | `shop-makers` | Quick makers for shops and events | photo, bolt |
| 12 | `social-makers` | Quick makers for social posts | photo, sparkles |
| 13 | `print-makers` | Posters, printables and keepsakes | photo, book |
| 14 | `expert-colour` | Expert mode: colour and effects | photo, sliders |
| 15 | `expert-retouch` | Expert mode: retouching, RAW and HDR | photo, wand |
| 16 | `pdf-studio` | PDF Studio basics | pdf, file |
| 17 | `pdf-convert-scan` | Convert, scan and compress PDFs | convert, swap |
| 18 | `pdf-privacy` | PDF privacy and security | pdf, shield |
| 19 | `pdf-office` | PDF jobs for the office | pdf, layers |
| 20 | `business-documents` | Invoices and business documents | pdf, receipt |
| 21 | `image-tools` | Small image tools | convert, wrench |
| 22 | `pdf-tools` | Small PDF tools | pdf, wrench |
| 23 | `text-dev-tools` | Text and developer tools | util, wrench |
| 24 | `ai-agents` | AI agents and developers | util, robot |

Guides per area (slug: what it covers; **clip** marks a guide that needs a screen recording):

1. **tutorials** (start-to-finish lessons for someone who has never opened the app; each one is a real job done from
   an empty start to a saved file, every one with a **clip** and a picture on every step, and each links to the
   feature guides for more): `tutorial-your-first-design` (pick a template, change the text, swap a photo, download);
   `tutorial-edit-your-first-photo` (open a photo, fix light and colour, crop, download); `tutorial-cut-out-a-product-photo`
   (remove the background, add a new one, save for a shop listing); `tutorial-your-first-collage`;
   `tutorial-a-post-in-every-size` (one design, every platform size); `tutorial-your-first-pdf` (open a PDF, fix a
   line of text, fill and sign, save); `tutorial-combine-and-shrink-pdfs` (merge files, compress to a size, password);
   `tutorial-make-an-invoice`; `tutorial-certificates-for-a-whole-class` (one design, a list of names, a file each);
   `tutorial-shrink-and-convert-photos` (compress, resize, change format with the small tools).
2. **getting-started**: `find-your-way` (home page, tool search with `Ctrl+K` or `/`, hubs, the menu, the Apps list)
   **clip**; `install-justedit` (install as an app, the three app names); `work-offline` (what works with no
   connection, the offline page); `storage-manager`; `themes-and-appearance` (the eight themes, Light, Dark, Auto)
   **clip**; `privacy-proof` (check that nothing is uploaded); `device-check`; `kit-for-it-teams`.
3. **photo-studio**: `photo-studio-tour` (rail, panel, canvas, top bar, Simple and Expert) **clip**; `start-a-design`
   (blank size, from a photo, from a template); `download-a-design` (every format and option in Download) **clip**;
   `your-designs` (saved on this device, reopen, rename, duplicate, delete, folders); `design-pages`;
   `resize-a-design`; `undo-and-history`; `photo-studio-shortcuts`; `studio-settings` (Menu, Performance, canvas
   surround, and whatever else the Menu holds that no other guide covers).
4. **design-elements**: `add-and-style-text` **clip**; `add-photos-to-a-design`; `shapes-and-elements` **clip**;
   `icons-stickers-and-emoji`; `illustrations`; `frames-and-borders`; `layers-and-arranging`;
   `backgrounds-and-colours`; `draw-on-a-design`; `effects-on-layers` (the Effects panel, if present).
5. **layouts**: `collage-maker` **clip**; `sizes-for-every-platform` **clip**; `export-every-size`; `carousel-maker`
   **clip**; `thumbnail-maker`; `contact-sheet` (Apps, Contact sheet); `sneak-peek-kit` (Apps, Sneak peek);
   `batch-in-the-studio` (Apps, Batch: one look on many photos); `recipes-and-batch-editing` (the recipes page and
   recipe studio) **clip**; `process-replay`; `template-links` (Share).
6. **photo-editing**: `remove-a-background` **clip**; `photo-backgrounds` (replace or blur); `adjust-a-photo` (Edit
   photo: light and colour) **clip**; `photo-filters-and-looks`; `blur-and-sharpen`; `crop-and-rotate`;
   `upscale-a-photo`; `watermark-in-the-studio` (Apps, Watermark); `colour-palette-from-a-photo` (Apps, Palette);
   `meme-maker`; `redact-a-photo` (Apps, Privacy: blur or hide faces and details); `photo-metadata` (Apps, Photo
   details); `before-and-after`; `photo-privacy-check` (the /photo-privacy/ page).
7. **templates-brand**: `design-templates` (browse, search, open, edit) **clip**; `social-media-templates`;
   `invitation-maker`; `wedding-invitation-maker`; `birthday-invitation-maker`; `swap-colours-fonts-and-text`;
   `font-library` **clip**; `justedit-original-fonts` (the /fonts/ page); `brand-kit` **clip**; `stock-photos`.
8. **charts-qr**: `chart-maker` **clip**; `qr-code-maker` (the QR page and Apps, QR code: styles, logo, frames,
   formats) **clip**; `svg-shape-generator` (the landing page and Apps, Shape generator) **clip**; `shape-studio`
   (/svg-shape-generator/studio/); `mockup-generator` (the page); `mockup-studio` (Apps, Mockup studio and
   /mockup-generator/studio/); `animate-a-design` (Apps, Animate: a video or a GIF) **clip**; `maps-in-a-design` (Apps,
   Map); `three-d-objects` (only if the studio has them: `docs/3D.md`).
9. **background-generators** (Apps panel, the generator tiles; one page each, each with a picture of the controls and
   one of a finished result, and a **clip** for the first three): `pattern-maker`; `gradient-backgrounds`;
   `waves-and-shapes`; `blurry-blobs`; `texture-backgrounds`; `glass-and-light`; `reeded-glass`; `fluted-glass`;
   `sliced-glow`; `pixel-stretch`; `woven-effect`; `motion-streaks`; `dot-lens-grid`; `echo-glow`; `soft-tube`.
10. **quick-makers**: `quick-makers` (what they are, the form, Simple and Full, into the studio) **clip**;
    `certificate-maker` **clip**; `bulk-create` (Apps, Fill from a list: fill-in templates and Create many) **clip**;
    `bulk-certificates`; `business-card-maker`; `id-badge-maker`; `letterhead-maker`; `cv-maker`.
11. **shop-makers**: `flyer-maker` **clip**; `menu-maker`; `catalogue-maker`; `gift-voucher-maker`; `ticket-maker`;
    `loyalty-card-maker`; `greeting-card-maker`; `wifi-sign`; `scan-to-pay-poster`; `upi-shop-payment-display`;
    `invitation-with-qr-code`; `event-kit`; `wedding-suite`.
12. **social-makers**: `screenshot-beautifier` **clip**; `quote-cards` **clip**; `review-cards`; `milestone-cards`;
    `receipt-style-lists`; `link-card-and-banner`; `app-store-screenshots`; `photobooth-strip`; `recap-collage`;
    `chart-poster`.
13. **print-makers**: `movie-poster` **clip**; `album-cover`; `newspaper-front-page`; `palette-poster`;
    `film-camera-looks`; `calendar-and-planner` **clip**; `chore-and-reward-charts`; `labels-and-gift-tags`;
    `sticker-sheets`; `photo-book`; `mini-zine`.
14. **expert-colour**: `expert-mode-tour` (switching, the workspace, the inspector, surround) **clip**; `colour-grading`
    **clip**; `creative-effects`; `product-shadows`; `compositing-and-blend-modes`; `expert-masks-and-layers` (if your
    reading of `docs/EXPERT-UI.md` shows them).
15. **expert-retouch**: `portrait-retouching` (heal and friends) **clip**; `liquify`; `raw-develop`; `hdr-merge`;
    `relight-and-depth`.
16. **pdf-studio**: `pdf-studio-tour` (open a PDF, the rail, pages, save) **clip**; `edit-pdf-text` **clip**;
    `fill-a-pdf-form`; `sign-a-pdf` **clip**; `organise-pdf-pages` (reorder, rotate, delete, insert); `annotate-a-pdf`
    (highlight, notes, shapes, if present); `fillable-pdf-forms`; `bates-numbering`; `resume-builder`.
17. **pdf-convert-scan**: `convert-to-pdf` (Word, images and more to PDF) **clip**; `convert-pdf-to-anything`;
    `pdf-to-word`; `pdf-to-excel`; `pdf-to-powerpoint`; `pdf-tables-to-a-spreadsheet`; `searchable-scans` (text
    recognition); `scan-with-a-camera`; `compress-a-pdf` (with a section for the target-size pages) **clip**.
18. **pdf-privacy**: `redact-a-pdf` **clip**; `find-sensitive-data`; `what-a-pdf-reveals`; `is-a-pdf-safe-to-open`;
    `safe-to-send` **clip**; `password-protect-a-pdf`; `per-recipient-watermarks`; `fingerprint-receipt`.
19. **pdf-office**: `compare-two-pdfs` **clip**; `pdf-mail-merge`; `split-a-pdf-by-text`; `build-a-pdf-pack`;
    `stamps-and-comment-summary`; `saved-pdf-workflows` **clip**; `hra-proof-pack`; `pdf-tools-for-legal-work`;
    `fill-forms-from-saved-details`.
20. **business-documents**: `invoices-quotes-receipts` (the Documents panel end to end) **clip**; `gst-invoice` (with
    the GST bill format as a section); `quotation-and-estimate`; `delivery-challan`; `packing-list`; `payslip` (with
    the salary slip format as a section); `rent-receipt`; `purchase-order`; `proforma-invoice`; `uk-vat-invoice`;
    `credit-note`.
21. **image-tools**: `compress-an-image` (with a section for the exact-size pages) **clip**; `resize-an-image`
    **clip**; `convert-image-formats` (with a section for the PNG, JPG, WebP and AVIF pages); `crop-an-image`;
    `rotate-and-flip-an-image`; `watermark-an-image`; `image-filters`; `favicon-generator`; `colour-picker`;
    `image-to-base64`; `passport-size-photo`; `resize-a-signature`.
22. **pdf-tools**: `merge-pdfs` **clip**; `split-a-pdf` **clip**; `images-to-pdf`; `pdf-to-images`; `rotate-a-pdf`;
    `organise-a-pdf`; `add-page-numbers`; `watermark-a-pdf`; `verify-a-file` (the /verify/ page).
23. **text-dev-tools**: `word-counter`; `case-converter`; `compare-two-texts`; `lorem-ipsum-generator`;
    `password-generator` **clip**; `json-formatter` **clip**; `base64-encoder`; `hash-generator`; `unit-converter`;
    `colour-converter`; `uuid-generator`.
24. **ai-agents** (how to use JustEdit with an AI agent, for people who have never done it): `agents-quick-start`
    (what an agent can do here, the three ways in, a first job from start to finish) **clip**; `agent-mode` (the
    studio's agent mode) **clip**; `agent-kit-setup` (the agent kit: what is in it and how to give it to Claude,
    ChatGPT or another agent, from `docs/AGENT-SETUP.md`); `command-line-tool`; `mcp-server`; `design-as-code`;
    `open-design-format`; `brand-file`; `embed-a-design` **clip**; `design-viewer` (the /embed/ viewer);
    `recipe-and-workflow-formats`; `agent-examples` (worked prompts and what they produce, from the docs and
    `examples/`).
