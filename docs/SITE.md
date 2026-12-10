# Category hubs and feature pages

One data file, `assets/data/site.json`, drives the category hubs, the feature pages, the header search, the drawer's "Browse by need" list, the homepage's "Browse by what you need" list and footer, and the "Find by need" section of `llms.txt`. `scripts/build-pages.js` writes them; `node scripts/build.js` runs it.

## The status rule

| Status | Page | Listed on hubs, homepage, drawer, search, llms.txt, sitemap |
|---|---|---|
| `live` | yes | yes |
| `beta` | yes, with a Beta label | yes, with a Beta label |
| `soon` | **no** | **no**. Never linked, never named, not in search. Data only. |

Launching a feature:

1. In `assets/data/site.json`, change the entry's `"status": "soon"` to `"live"` (or `"beta"`).
2. Check its wording and `launch` against what actually shipped. The soon entries were written ahead of the feature.
3. Run `node scripts/build.js` (or `node scripts/build-pages.js`). It refuses to build, with a list of problems, if anything is missing or the launch URL does not resolve to a page.
4. Run `node tests/run.js pages`, then commit the new folder plus the changed hubs, `index.html`, `assets/js/app.js` and `llms.txt`.

Rolling back is the same in reverse: set it to `soon` and rebuild. The generator deletes any folder it wrote that the data no longer asks for. It never touches a folder it did not write (it checks for its `<meta name="generator">` tag) and fails if a feature's URL is already taken by a hand-made page.

## URL scheme

Short, lowercase, hyphenated, one level deep, never renamed once live.

- **Hubs** (twelve, in this order on the homepage, in the drawer and in the footer): `/photo/`, `/pdf/`, `/expert/` (Expert mode), `/photographers/`, `/social/` (social and creators), `/sellers/` (online sellers), `/business/`, `/office/`, `/teachers/`, `/privacy-tools/`, `/ai-agents/` (for AI agents), `/tools/`. Hub order is the order of the entries in `site.json`. A hub leads with 3 to 12 entries, a one-sentence promise and an honest privacy line; a hub can list another hub (the photo hub lists Expert mode).
- **Feature pages**: named after what people search for, at the top level so a feature can belong to several hubs with one canonical URL: `/collage-maker/`, `/photo-backgrounds/`, `/batch-edit/`, `/social-media-sizes/`, `/photo-editor/`, `/add-text-to-photo/`, `/brand-kit/`, `/pdf-editor/`, `/word-to-pdf/`, `/install/`, `/storage-manager/`.
- **Expert mode** is a hub plus nine feature pages (`/colour-grading/`, `/creative-effects/`, `/product-shadows/`, `/compositing/`, `/portrait-retouching/`, `/liquify/`, `/raw-develop/`, `/hdr-merge/`, `/relight/`). **AI agents** is a hub plus `/agent-mode/` and `/agent-cli/`; its guide, schema, `llms.txt` and agent-kit rows are `kind: tool` entries whose `launch` is the published file.
- **Tool pages built by hand** (`/photo-privacy/`, `/device-check/`, the single-step tools) are entries of kind `tool` with a `launch` URL and no `url`: they are listed, never generated. Both are also in `TOOLS` in `scripts/build.js`, which is what the tool directory, `llms.txt`'s tool lists, the about page and the header search read; the homepage directory (`index.html`) is edited by hand, so add a tool there too.

## Entry schema

```jsonc
{
  "id": "collage-maker",            // unique, lowercase-hyphenated; referenced from other entries
  "kind": "feature",                 // category | audience | feature | tool
  "status": "live",                  // live | beta | soon
  "url": "collage-maker/",           // page URL (categories, audiences, features). Omit for kind tool.
  "title": "Collage maker",          // name in lists, crumbs, search
  "tagline": "…",                    // one line in lists and search
  "icon": "collage",                 // key in ICONS in scripts/build-pages.js (or a build.js tool icon)
  "headline": "Make a collage, {every cell its own photo.}",  // h1; {braces} = the serif italic accent
  "metaTitle": "…",                  // <title> (suffixed "| JustEdit") and og:title; unique
  "description": "…",                // meta description, at most 170 characters; unique
  "summary": "…",                    // lead paragraph
  "launch": "studio/?tool=collage",  // root-relative URL that opens the tool at this feature
  "launchLabel": "Make a collage",   // the one gold button
  "panel": "apps", "panelOpts": { "app": "collage" },  // studio panel the launch must open (tested)
  "job": "redact",                   // PDF Studio only: the job inside the panel (security: send, reveal, safety, redact, find; bulk: protect, merge, split, watermark, compress)
  "maker": "quote",                  // quick makers only: launch is studio/?make=<maker>; the test checks the form that opens
  "action": "install",               // optional: install | storage | appearance; the button opens that dialog in place (appearance renders a <button>, because the shell does not cancel a link)
  "launchCheck": "expert",           // studio launches without a panel or maker: expert (?mode=expert) | agent (?agent=1) | file (a published file answers 200) | page (a page with an h1) | appearance
  "secondary": { "href": "…", "label": "…" },          // optional ghost button
  "widget": "trust-proof",           // optional live part under the hero: trust-proof (/privacy-proof/) | it-kit (/it-teams/); see WIDGETS in build-pages.js
  "tool": "remover",                 // optional working tool on the page: see "Inline tools" below and INLINE_TOOLS in build-pages.js
  "toolOpts": { "target": "200kb" }, // optional settings for that tool on this page (reach the tool as JSON in data-tw-opts)
  "toolLead": "…",                   // optional: the compact hero's one-line lead, instead of the summary's first sentence
  "art": "collage",                  // hero composition, see ART in build-pages.js
  "parents": ["photo"],              // category ids; the first live one is the breadcrumb
  "audiences": ["social"],           // audience hub ids ("Part of …")
  "does": ["…"],                     // features: 3 to 5 plain bullets
  "steps": ["…", "…", "…"],          // features: exactly 3
  "privacy": "…",                    // one honest paragraph
  "faq": [["Question?", "Answer."]], // 2 to 5
  "related": ["photo-editor", "tool:merge-pdf"],
  "keywords": ["…"]                  // search only, never shown
}
```

Hubs (`category`, `audience`) also take `eyebrow`, `audience` (who it is for), and `sections: [{ "title", "items": [ids] }]`. Put soon features in a section already: they stay hidden until flipped, then appear in place. A section with nothing live is left out. `"directory": true` (the every-tool hub) renders the filterable tool directory instead.

Entries of kind `tool` that live in `site.json` (the quick makers, the studio quick tools, the agent guides) are listed on hubs and are searchable by their title, tagline and `keywords`; the ones built by `scripts/build.js` are searched through `TOOLS` as before.

`tool:<slug>` refers to an entry in `TOOLS` in `scripts/build.js`, so a tool added there appears on `/tools/` at the next build.

## Deep links: what a launch URL must do

A feature page is only useful if its button opens the feature itself, and `tests/pages.test.js` opens every launch URL in a browser and checks it. Add the deep link first, then the data.

**Design Studio**: `studio/?tool=<id>`. `TOOL_MAP` in `assets/js/le-studio.js` maps an id to a panel id, or to `[panel, options]` (the options are what `openPanel(id, opts)` receives: `{ app }` for Apps, `{ tab }` for Design and Download). Current ids beyond the original set: `brand`, `cutout` (`remove-background`), `redact`, `thumbnail`, `make` (`makers`), `export-sizes`, `carousel` (`slides`), `replay`, `share`, `design-file`, `gradient` (`gradients`: Background on its Gradients tab), `gradient-maker` (the same tab, straight into the gradient editor when the page has a rich gradient). Quick makers are not panels: `studio/?make=<id>` opens that maker's form (quote, review, receipt, milestone, palette, film).

**Expert mode**: `studio/?mode=expert` (the Expert workspace opens at once and the choice is remembered on that device; the parameter is removed from the address). There is no deep link to a tool or an effect inside Expert, so every Expert page launches here and its steps say which section to open. **Agent mode**: `studio/?agent=1` (shows the explanation sheet; the person must press Turn on agent mode. Without it, an agent's first begin() opens "Let an assistant edit?" with Allow / Not now).

**PDF Studio**: `pdf-studio/?panel=<id>&job=<job>`. A panel that needs a document leaves the open-file prompt on screen with a short message, and continues to the panel (and job) once a file is chosen. Panels that work without a file (`bulk`, `convert`, `office`, `docs`, `scan`) open at once. An unknown panel or job is ignored. The jobs are `PS.security.go(view)` for Protect, `PS.bulk.open(id)` for Bulk, and the Office kit's own `deepJob` for `panel=office&job=details|compare|bundle|stamps|workflows|fingerprint`; `panel=scan&job=camera` opens the camera scanner; `panel=docs` (invoices, quotes, tables) opens its panel and has no job; `job=find` opens Hide information for good with the Find sensitive data box open.

**Documents**: `pdf-studio/?panel=documents&kind=<type>&country=<CC>` opens the Documents editor on that type (`type=` is accepted as an alias of `kind=`): `tax-invoice`, `invoice`, `quote`, `estimate`, `proforma`, `receipt`, `credit-note`, `purchase-order`, `delivery-note`, `packing-list`, `statement`, `rent-receipt` (IN), `payslip`, `expense-report`, `timesheet`, `letter`; countries US IN GB CN DE FR JP CA AU BR AE SG NL ZA. A type the country lacks opens an invoice. `panel=docs` is the older Business docs panel (tables to a spreadsheet).

**CV and résumé** (docs/RESUME.md): `pdf-studio/?panel=resume` opens the panel; `&new=1` opens a new résumé at once,
`&design=<id>` in that design (step 2), `&mode=steps|page` picks Step by step or On the page, `&step=<0-7>` a step.

**Compress to a size**: `pdf-studio/?panel=bulk&job=compress&target=<n>kb|<n>mb` (20 KB to 100 MB, up to two decimals) puts "Under <n> KB" first in the Target size choices and selects it. The size is read in decimal units (100 KB = 100,000 bytes), the stricter reading, so the result also passes a portal that counts 1 KB as 1,024 bytes; the panel says so. An unreadable target is ignored. `LE.pdfBulk.parseTarget(text)` does the reading.

**Template gallery**: `studio/?tool=templates&cat=<category>&q=<words>&size=<size id>` opens Design → Templates filtered (read once, then removed from the address; unknown values are ignored). Categories are the ids in `assets/data/templates/gallery/index.json` (`invitations`, `wedding`, `party`, `food`…) and `signature`. Gallery search also answers to platform names for a size (`status`, `reel cover`, `shorts`, `linkedin carousel`).

**Links to features other branches are still building** degrade gracefully. In the PDF Studio an unknown panel is ignored, and two have a stand-in that already does the job (`DEEP_FALLBACK` in `le-pdf-studio.js`, exposed as `PS.deepFallback`): `bates` opens Office kit → bundle builder (which has Bates numbers), `edittext` opens Edit. In the Design Studio an unknown maker opens its stand-in (`MAKE_FALLBACK` in `le-studio-makers.js`, `LEStudioMakers.fallback`): `menu` → catalogue, `weddingsuite` → event kit; any other unknown maker says so and opens the makers gallery. Extra parameters (`workflow=hra-proof-pack`, `kit=sneak-peek`) are ignored until the module that reads them arrives. Once the real panel or maker exists, the stand-in is never used; the tests accept either.

The tests are `tests/pages.test.js` (every launch in `site.json`) and `tests/deep-links.test.js` (the table of ids and the edge cases).

## Platform sizes

Sizes are named the way people ask for them (roadmap item 22). They are in `SIZES` in `assets/js/le-studio.js` (new design, Design → Resize, Compare sizes, Export every size), on the studio start screen (WhatsApp Status, Google Business Profile post), in the image resizer's presets, and as search words in the template gallery. Most platforms do not publish a pixel spec for these, so the numbers follow the consensus of current guides (checked 18 November 2026):

| Size | Pixels | Notes and sources |
|---|---|---|
| WhatsApp Status | 1080 × 1920 | 9:16, the same as a story. [Instasize](https://instasize.com/size-guides/whatsapp/status), [Chatarmin](https://chatarmin.com/en/blog/whats-app-image-size-guide) |
| WhatsApp DP | 640 × 640 | Stored at 640 × 640 and shown as a circle; guides range from 500 to 1080 square. [Pixotter](https://pixotter.pages.dev/blog/whatsapp-image-size/), [Moda](https://moda.app/resources/sizes/whatsapp) |
| Google Business Profile post | 1200 × 900 | 4:3; Google's help gives only 10 KB–5 MB, JPG or PNG. [SocialK.it](https://socialk.it/en/sizes/google-business-post-size), [Semrush](https://www.semrush.com/blog/google-business-profile-photo-size/) |
| Facebook event cover | 1920 × 1005 | About 1.91:1, the size since 2024. [Snappa](https://snappa.com/blog/facebook-event-photo-size), [ContentStudio](https://contentstudio.io/blog/facebook-event-photo-size-guide) |
| Instagram Reel cover | 1080 × 1920 | Shown cropped to 3:4 on the profile grid: keep titles in the middle. [Hopper HQ](https://www.hopperhq.com/blog/instagram-reel-size/), [Planoly](https://planoly.com/blog/guide-to-instagrams-new-vertical-grid) |
| Instagram grid post 3:4 | 1080 × 1440 | The profile grid became 3:4 in 2025. [Oktopost](https://www.oktopost.com/blog/instagram-grid-size-guide/), [Planoly](https://planoly.com/blog/guide-to-instagrams-new-vertical-grid) |
| YouTube Shorts cover | 1080 × 1920 | The Shorts frame; YouTube picks the cover from the video in most cases. [SocialRails](https://socialrails.com/sizes/youtube/shorts), [Instasize](https://instasize.com/size-guides/youtube/shorts-thumbnail) |
| YouTube channel banner | 2560 × 1440 | As in `LE.presets.sizes`. |
| LinkedIn carousel slide | 1080 × 1350 | 4:5 portrait pages of a PDF document post. [Contentin](https://contentin.io/blog/linkedin-carousel-size/), [Sendible](https://sendible.com/insights/linkedin-post-size) |

Several of these share pixels with an existing size (Story / Reel is 1080 × 1920); the size list marks every name that matches the current page as current.

## The audit

`tests/site-pages.test.js` (cases starting "site data") and `tests/pages.test.js` together open every launch link in `site.json`:

- studio and PDF Studio launches must name what they open (`panel`, `maker` or `launchCheck`), and `pages.test.js` checks the panel, the app or tab, the maker form, the PDF job;
- `launchCheck` launches (Expert, agent mode, published files, plain pages, the Appearance button) are opened and checked for an empty console;
- titles are at most 75 characters with the suffix and descriptions 70 to 170, no hype words, no competitor or brand names;
- a dozen layperson searches ("blur background", "remove spots", "scan to pdf", "raw", "wifi sign"…) find the page that answers them. When you add an entry, add the words people would type to its `keywords` and a row to `SEARCH` in that test.

## Inline tools

A feature entry with `"tool"` puts the working tool on its own page: a compact hero (no picture; the gold button goes to `#tool`, the ghost button is the entry's studio launch, checked as before), then `<section class="tw" id="tool" data-tw="…">`, which the tool script fills. The scripts load deferred, only on that page; heavy engines and models load when first used, exactly as in the studio. Nothing is uploaded and the tools add no storage keys.

| Tool | Script | Pages | "Open in" |
| --- | --- | --- | --- |
| `remover` | le-tool-remover.js | background-remover/ | the photo and its mask go to studio/?tool=cutout, where the cut-out is applied (one undo step) |
| `gradient` | le-tool-gradient.js + le-grad-editor.js | gradient-maker/ | a new design of the chosen size with the gradient as the page background, studio/?tool=gradient-maker opens its editor |

Shared parts: le-tool-kit.js (`window.LETW`: drop zone with samples and paste, lazy script loader, the studio hand-off record, download, `busy()` so a site update never reloads a page with work on it) and le-tool-pages.css (`.tw-*`). The gradient controls (stop bar, angle dial, type switch, swatches, readability line) are le-grad-editor.js and .css, shared with the studio's Gradient maker. Each tool exposes a small hook for tests (`LERemoverPage`, `LEGradientPage`); tests/inline-tools.test.js covers them. Hand-off records are `{ blob, meta }` under IndexedDB "localeditor" / "kv" / "handoff"; the cut-out adds `meta.cutout { mask, model, feather, backdrop }`, the gradient sends `{ blob: null, meta: { kind: 'gradient', spec, w, h } }`.

## Adding a category or feature

Add an entry, run the build, read the page at 360 px and 1440 px in both themes, run `node tests/run.js pages`. A new hub also appears in the drawer, the homepage list, the footer and search automatically.

## The Apps menu and search (assets/data/apps.json)

The drawer's **Apps** section and the header search both read `assets/data/apps.json`, written by `scripts/build-apps.js` (`node scripts/build.js` runs it after the pages). It lists every folder with an `index.html` (except `assets/`, `docs/`, `tests/` and other non-app folders), every quick maker in `makers-index.json` and every studio tool link, each in one category: Quick makers, Business documents, Design and social, Photo tools, Convert files, PDF tools, Expert photo, Recipes, Privacy and safety, Text and developer, For AI agents, Settings and help. The studios sit on their own above them; hubs stay under "Browse by need". A category fold shows a count pill (`Quick makers 44`); the category holding the current page opens.

- **Placement.** The rules in `catOf()` place most pages (maker launches, `x-to-y/` formats, hub sections, the `TOOLS` subject). When one lands in the wrong place, add it to `PLACE`.
- **Words people type.** `WORDS` is the synonym table: each row a group of phrases for one job (`'remove background', 'cut out', 'erase background', …`). `WORDS.prefer` names the app a phrase usually means, so it ranks first; `WORDS.same` folds spellings (colour/color, jpeg/jpg, compressor/compress). `assets/js/le-find.js` (loaded on first use) adds plurals, words still being typed and one or two typos.
- **Tests.** `node tests/run.js apps-menu` fails when a page is missing from the menu, a count pill is wrong, `apps.json` is stale, or a lay query in its `LAY` list stops finding its app. When you add an app whose name people would not type, add a row to `WORDS` and to `LAY`.

## Comparison pages (/canva-alternative/ and the like)

They live in `site.json` under a separate top-level `"comparisons"` list, not in `entries`, so the rule that entries never name another product still holds. `scripts/build-pages.js` (`validateComparisons`, `comparePage`) writes them with the same kit, footer, search and llms.txt entries as feature pages. Each needs: a title of 75 characters or fewer, a description of 70 to 170, a dated comparison table, a "when X is the better choice" section, three switch steps, 3 to 8 FAQs and a clip. Keep competitor claims checkable and price-free, and keep the trademark note. Clips are recorded from the real app by `scripts/record-alt-clips.js` (see its header for the model and browser it needs). Tests: `node tests/run.js alternative-pages`.

Below the comparison table each page has showcase sections, all optional and driven by fields of its `comparisons` entry (`altExpertHTML`, `altShowcaseHTML`, `altMakersHTML`, `altLooksHTML` in `scripts/build-pages.js`, styles `pg-xp-*`, `pg-bento*`, `pg-mk*`, `pg-lk*` in `compare.css`):

- **Expert mode, recorded** (`expert`, `expertTitle`, `expertLine`; Photoshop page): `[clip, entry id, title, line]`. Clips `clip-alt-xp-curves|xp-layers|xp-heal` are real recordings of `studio/?mode=expert` (curves with the split view; an Exposure adjustment layer with a gradient mask, Multiply and opacity; the Heal brush), made by `node scripts/record-alt-clips.js xp-curves xp-layers xp-heal` (installed Chrome, no model needed; campaign photos, CC0). Shown whole on phones (no phone cut).
- **Everything it does** (`showcase`, `showcaseTitle`, `showcaseLine`): 18 to 30 tiles, each `[entry id, size, media, chip]`. Size `l` 6×4, `w` 6×2, `t` 3×4, `s` 3×2 on a 12-column grid (6 on tablets, 2 on phones). Media is the entry's own picture (`picFor`) or `clip:<CLIPS name>`; chip is a decorative app element drawn in HTML (`search`, `tabs`, `dots`, `player`, `social`, `count`). The whole tile links to the entry's page or tool. Keep the total area a multiple of a full row so the grid has no holes (the test counts holes at 390 px).
- **Made in the app** (`makers`, `makersTitle`, `makersLine`): `[card, entry id, title, line]`; pictures `assets/photos/pages/alt/maker-<canva|photoshop|pdf>-<card>.webp`.
- **One photo, nine looks** (`looksTitle`): `look-a…i.webp`, one campaign photo (campaign-people-05, CC0) cut into the tiles of `ALT_MOSAIC`, each tile a different look from `LE.looks` rendered by `LE.fx.apply`, or the subject cut out by BEN2 over a new background. The tiles line up, so the photo carries on across the gutters. `ALT_LOOKS` in build-pages.js mirrors `ALT_MOSAIC`.

The pictures are made by `node scripts/render-alt-visuals.js [cuts|looks|chips|makers]` (with `scripts/alt-visuals-makers.js`): BEN2 cut-outs of campaign photos, screenshots of real panels (Filters, Remove background, template search, Expert curves, layers and Heal options, PDF Sign, Convert, OCR, page actions, toolbar), composited into the cards in a blank scene page. Intermediate files go to `.benchtmp/alt/` (not shipped). Every showcase video is muted, inline, `preload="none"` with no poster until 400 px from the screen, plays only while a third is visible and never under reduced motion or Save-Data (`ALT_LZ_JS`; Expert clips then show a Play button). Images are lazy WebP with width, height and alt; the cards and look tiles carry real descriptions.

## Wording rules

- No invented numbers, ratings or testimonials.
- Never claim legal compliance (GDPR, HIPAA, FERPA or any certification). Say what the design does (files stay on the device) and that the reader's organisation decides whether that is enough.
- No competitor or brand names in titles, copy or `keywords` (platform names used for sizes, such as Instagram and YouTube, are fine). Describe what is there: a feature that exists only through agents or the command line is described as that, never as a button.
- Never mention a `soon` feature on a live page, including in FAQ answers ("coming soon" counts). The tests check every page for every soon title.

## Checklist when a feature ships

1. Deep link works (above). 2. Entry flipped, wording checked against the module and its tests: real behaviour, real limits, no numbers that are not in the code, no compliance claims. 3. `node scripts/build.js`. 4. `node tests/run.js pages deep-links`. 5. Commit the generated pages, `assets/js/app.js`, `assets/data/apps.json`, `index.html` and `llms.txt`; leave `sw.js` and `sitemap.xml` to integration.

## Format pages with a filled sample

A feature entry can carry `"sample": { "src", "alt", "caption", "cta", "parts": [...] }`: a section right under the hero shows the filled document next to what the format holds, with a quiet button to fill it in (the hero keeps the one filled button). The pictures are made by `node scripts/render-format-samples.js` from the Documents maker's own invented sample data (`LE.docs.sample`), marked SAMPLE, into `assets/photos/formats/<id>.webp` (on demand, not precached); the build fails if one is missing. Used by the Indian format pages: GST invoice and GST bill, quotation, proforma, delivery challan, rent receipt, salary slip, credit note.

## Offline

Hub pages are precached by the service worker. Feature pages are not (they are one tap from a hub and the precache has a size and count budget); `assets/data/site.json` is build input and is not precached either. See `notPrecached` in `scripts/build-pages.js`.

## The home page (index.html)

The home page is edited by hand (the build only rewrites the two hub blocks between the `BEGIN`/`END` comments). Its landing parts load on this page only: `assets/css/home.css` (classes `lh-*`; `lp-*` belongs to le-pwa.css) and `assets/js/le-home.js` (deferred). The shared `hp-*` parts (start tiles, tool directory, FAQ, footer) stay in app.css and pages.css, and the tests read them by those names.

Sections, in order: hero with the live editor demo, templates marquee, What are you making?, the two studios (bento), the privacy band, every tool, questions, the closing call. `tests/dashboards.test.js` checks the order; `tests/home.test.js` covers the demo, the clips, motion comfort and touch targets.

- **The live demo** is HTML and CSS driven by a timeline in le-home.js (cut-out, background, title, Lift effect, sticker, warmth, saved). It is one `role="img"` with a description; it pauses off screen and in a hidden tab. The cut-out (`assets/img/home/people-08-cut.webp`) was made by the app's own background remover from the CC0 hero photo.
- **Templates marquee**: real gallery previews (`assets/data/templates/gallery/previews/`), each linking to `studio/?tool=templates&q=<name>`. le-home.js doubles the rows for the loop (copies are `aria-hidden`, out of the tab order); hover holds them. Keyboard focus stops that row and scrolls the focused card into view (a mouse press does not, so the card never moves under the pointer). The previews use `data-src` and load when the rows come within half a screen (the second row waits until on screen on Save-Data or 2G/3G); without scripts a card shows its name. Still rows (reduced motion, Pause motion) get Earlier / More arrows for a mouse. The heading's rotating word shows only its first word unless le-home.js turns it.
- **Clips** (`assets/media/home/clip-*.webm|mp4`, stills in `assets/img/home/clip-*.webp`): screen recordings of the real studios made by `node scripts/record-home-clips.js` (needs ffmpeg). Muted, inline, looping, `preload="none"`; the still is a lazy `<img>` under the video so nothing heavy loads before the first paint. They load only when they scroll near, never with Save-Data, a 2G/3G connection or reduced motion (a Play button shows instead), and they are not precached. Phones (600 px and under) get `clip-studio-m` and `clip-pdf-m`, 480 x 600 cuts of the canvas and the page (`node scripts/record-home-clips.js phone`), so the text is readable. Whenever the reader is in charge of a clip its button names it ("Play the Design Studio clip") and turns into Pause while it plays, also under reduced motion; a tap on a clip pauses or plays it. Budget: under 1.5 MB per file, 4 MB in all (tested).
- **Motion comfort**: `prefers-reduced-motion` shows the finished demo, a still swipeable template row and no reveals. "Pause motion" under the demo stops everything on the page and is remembered on the device (`le-home-still`); "Play motion" starts every part again, also after a still load (le-home.js `whenMoving`). The label flips, so the button has no `aria-pressed`. Print shows every section (no reveal waits). Only transforms and opacity move, so nothing shifts the layout; the hero picture rises without a fade so it counts as painted at once.
- **One filled button in view**: le-home.js greys the header's Open studio while the hero's or the closing section's button is on screen.
- **Measured** (20 Nov 2026, Playwright, 390 × 844 at 2.6×, Slow 4G 150 ms / 1.6 Mbps, CPU 4×, cold cache, gzip): LCP is the headline, 1.4 to 2.4 s (median about 1.6 s); CLS 0 while loading and under 0.001 after scrolling the whole page.

## Recipes landing and recipe studio

`/recipes/` is a hand-made landing (`recipes/index.html`, `assets/css/recipes-landing.css` with prefix `rl-`, `assets/js/le-recipes-landing.js`, deferred); the library, editor, import and share links moved to `/recipes/studio/` (`recipes/studio/index.html`, `recipes.css`, `le-recipes-ui.js`). The landing forwards old deep links (`/recipes/#r=…`, `/recipes/#<recipe-id>`) to the studio with a tiny script at the top of its head; its own anchors (`#signature`, `#looks`, `#how`, `#occasions`, `#wedding` … `#family`, `#faq`, `#make`, `#what-is-a-recipe`) stay. `FOOT_ADD` puts the site footer on the landing; the studio has its own slim footer. The studio page is added to the sitemap in `buildMeta()`; `llms.txt` points at both pages (Key facts).

- **Order**: hero (copy and the film side by side), eight signature looks, one photo in six moods, a recipe taken apart, the occasion index and its six sections, questions, the way into the studio. The best looks come before the occasions (tested).
- **Themes**: everything uses tokens and follows `data-theme` and `data-skin`; the page defaults to light like the rest of the site (the head script no longer follows the system's dark setting). The only fixed colours are the dark chips over photos and the film, and the grade layers. Contrast is measured against the rendered pixels behind each text box (light and dark, 1440 and 360 px).
- **Sections** are written by `node scripts/gen-media/recipes-landing.js` from the built-in recipes (`le-engine.js`) and `assets/js/le-recipes-packs.js` (`LE.recipes.packs.list` for the occasions, `LE.recipes.packs.landing` for the hero looks, the signature looks and the moods), between the `recipe ld`, `recipe answer`, `recipe hero`, `recipe signature`, `recipe moods`, `recipe how`, `recipe index`, `recipe packs` and `recipe faq` markers. Edit the data, rerun it and `node scripts/gen-media/recipe-afters.js` (the "after" pictures are the recipes applied by the engine; `recipe-afters.js <base> sig mood` makes only the new sets), never the generated blocks. The questions live in the generator (`FAQ`) so the page and the `FAQPage` JSON-LD agree; JSON-LD also has `CollectionPage`, `ItemList` (every recipe shown), `HowTo` and `BreadcrumbList`.
- **Hero film**: a Pexels clip (Maksim Goncharenok, a woman in a wildflower field in even daylight), 1280×720 and a 576×720 (4:5) phone cut, H.264 and VP9, muted, 8 s, under 1.6 MB each, in `assets/media/pages/`, with posters in `assets/photos/pages/recipes/`. It loads only with motion allowed and no Save-Data or 2G/3G, plays only while the hero is on screen and the tab visible, and stays a poster under reduced motion. Right of a line, a look is drawn over the film with CSS only (`.rl-grade`: a `backdrop-filter` layer plus a `lighten` shadow tint and a `darken` highlight tint, one set per recipe id); every few seconds the line sweeps out, the next recipe is set and it sweeps back, and the panel below shows that recipe's real steps and opens it. Picking a look or dragging across the film stops the cycle. The five looks (warm gold, teal and orange, black and white, faded film, vivid pop) are tested to differ on screen.
- **Pictures**: eighteen Pexels occasion photos, the six mood "afters" of one of them, and eight signature pairs on covers from the bundled stock library (`sig-<recipe>.webp`, 1000 px), all credited in `assets/photos/pages/credits.json`, under 150 KB each, lazy, never precached (`assets/photos/` and `assets/media/` are on demand).
- **Motion**: reveals, the first sweep of each before/after and the hero motion run only without reduced motion and only with scripts; without either everything is shown at rest.

## Privacy and licences pages

`about/index.html` (the privacy policy, footer link "About & privacy") is now a hand-maintained page in the page-kit design: edit it directly, keep its `#install` anchor (other pages link to `about/#install`) and change its "Last updated" date and the JSON-LD `dateModified` when the policy changes. `buildAbout()` in `scripts/build.js` still writes the old page and must be removed from the build's main call, or it will overwrite the policy. `licenses/index.html` is generated: record licence rows in `assets/vendor/LICENSES.md` and run `node tools/licenses-page/build.js`. `tools/licenses-page/render.js` lays the page out, and the build stops if a table row of `LICENSES.md` is missing from the page or if the `#libraw` section loses its source offer. Both pages share `assets/css/legal.css` and `assets/js/le-legal.js`. Tests: `tests/legal-pages.test.js`. `terms/index.html` (Terms of Use) is hand-maintained in the same layout. What each policy claim rests on, and the owner placeholders still to fill, are in `docs/LEGAL-NOTES.md`; any new network call must update the policy.

- **Sizes and fingerprints appear once.** Keep writing them in `LICENSES.md` as before ("(…, 15,737,423 bytes, sha256 `…`)" in the name, "`file` (… bytes, sha256 `…`)" in the source). `render.js` lifts them out: the name cell shows the name, the leftover words as a short descriptor, and one mono line with the size and a shortened fingerprint whose button copies the full sha256; upstream files' sizes and fingerprints move into "Files and notes". A note such as "sizes and sha256 pinned in PACKS" stays as text. `tests/legal-pages.test.js` fails if a byte count or a full fingerprint is left in the page text.
- **Hero.** Both pages use the shared full-width hero (below) with the same self-hosted Pexels photo (`assets/photos/pages/hub/legal-hero-leaves-{960,1920}.{avif,webp}`, Bruno Casttro), credited in the hero, in the Illustrations table of `LICENSES.md` and in `assets/photos/pages/credits.json`.
- **Contents list.** The shared numbered, folding list (below), in groups: licences by kind, the policy in three parts.

## Full-width hero and contents list (shared)

Long reading pages (`/about/`, `/licenses/`, and the tops of `/photo/`, `/pdf/` and `/tools/`) share two parts: `assets/css/le-page-nav.css` (link it before the page's own CSS) and `assets/js/le-page-nav.js` (deferred, before page scripts). Kit and theme tokens only, so all eight themes work in light and dark.

**Hero.** Put it directly in `<main class="le-content">`, outside `div.pg`, so it spans the window; its copy lines up with the page grid.

```html
<section class="le-fullhero" aria-labelledby="pg-title">            <!-- optional style="--le-hero-drift:url(...)" -->
  <div class="le-fullhero-media" aria-hidden="true"><picture>…<img … sizes="100vw" fetchpriority="high"></picture><span class="le-fullhero-drift"></span></div>
  <div class="le-fullhero-inner">
    <nav class="pg-crumbs" aria-label="Breadcrumb">…</nav>
    <p class="k-label le-fullhero-eyebrow">…</p>
    <h1 class="k-display" id="pg-title">… <em>…</em></h1>
    <p class="le-fullhero-answer">…</p>
    <div class="k-actions le-fullhero-cta">…buttons…</div>
    <ul class="le-fullhero-meta">…</ul>                              <!-- optional ticks; a <p class="le-fullhero-meta"> for a date -->
  </div>
  <p class="le-fullhero-credit">Photo: <a …>Name</a> on Pexels</p>
  <dl class="le-fullhero-glance">…four <div><dt>n</dt><dd>label</dd></div>…</dl>   <!-- optional facts band; class="is-warn" adds a dot -->
</section>
```

The scrim is the page colour (copy measured at 4.57:1 or more on the worst pixel, light and dark, 360 and 1440 px). `--le-hero-drift` is the overlay picture (default: the leaves photo); it sways in the bottom-right and stops under `prefers-reduced-motion`. The Contrast skin hides the photo.

**Contents list.**

```html
<nav class="le-toc" aria-label="Sections" data-le-toc>
  <details class="le-toc-box" open data-le-toc-box>
    <summary class="le-toc-bar"><span class="le-toc-label">Sections</span><span class="le-toc-now" data-le-toc-now></span></summary>
    <div class="le-toc-panel">
      <div class="le-toc-group" data-le-toc-group>
        <button type="button" class="le-toc-g" aria-expanded="true" aria-controls="toc-g1"><svg …/><span class="le-toc-gt">Group</span><span class="le-toc-count">5</span></button>
        <div class="le-toc-fold" id="toc-g1"><ol class="le-toc-list">
          <li><a href="#section-id"><span class="le-toc-num" aria-hidden="true">01</span><svg …/><span class="le-toc-t">Title</span><span class="le-toc-count">3</span></a></li>
        </ol></div>
      </div>
    </div>
  </details>
</nav>
```

- Numbers run 01 to N across groups; every item has an icon (a 24-unit stroke SVG); counts are optional.
- From 1000 px: sticky beside the text, scrolls by itself. Narrower: a sticky bar under the header names the section being read and opens a menu that fits the screen; it folds after a pick, on Escape or a tap outside.
- The marked section is the last whose top has passed a line under the header (and bar). Only its group is open and it follows the scroll; a group opened by hand stays open; folded lists are `visibility: hidden`, so out of the tab order. Without the script every group stays open.
- Give targets `scroll-margin-top: calc(var(--le-toc-bar-h) + 12px)` (html already pads by the header).
- `data-le-toc-hide` on an `li`, a group or a target skips it. `window.LEToc.refresh()` re-reads after a filter; `LEToc.expandAll(true|false)` opens every visible group while filtering. The nav fires `le-toc:change` with `detail.id`.
- Wide breakpoint: `data-le-toc-wide="1000"` on the nav (match the CSS if you change it).

**Fan modifier.** `le-fullhero--fan` centres the hero: eyebrow, headline, then a `.le-fullhero-stage` that may run wider than the copy (up to 1120 px), then the answer, buttons and facts, all centred. The media layer has no scrim; the page draws its own quiet field. The gutter is measured on the hero (container units); the credit sits centred under everything.

```html
<section class="le-fullhero le-fullhero--fan" aria-labelledby="pg-title">
  <div class="le-fullhero-media" aria-hidden="true">…</div>
  <div class="le-fullhero-inner">…eyebrow, h1, <div class="le-fullhero-stage">…</div>, answer, buttons, meta…</div>
  <p class="le-fullhero-credit">…</p>
</section>
```

**Hero clips.** `<video data-le-video="path/without-extension" poster="…" preload="none" muted loop playsinline>` anywhere on a page that loads `le-page-nav.js`: nothing is fetched with the page; after the load event and an idle moment a clip in view gets its `.webm` and `.mp4` sources (`data-le-video-m` names a phone cut for screens up to 600 px) and plays, pausing off screen and in hidden tabs. Under reduced motion, Save-Data or without IntersectionObserver it stays its poster (`data-le-video-still`).

## Photo and PDF hub tops, and the /tools/ top

`/photo/` and `/pdf/` open with a working top instead of a picture (`showcaseHero()`, `hsDemos()`, `hsStudio()` and `hsPills()` in `scripts/build-pages.js`; `SHOWCASE` lists the hubs, `HS` holds each hub's jobs, samples and kinds, `HS_STUDIO` its studio section). No breadcrumb (the BreadcrumbList JSON-LD stays). Styles `assets/css/hub-hero.css`, behaviour `assets/js/le-hub-hero.js`, tests `tests/hub-heroes.test.js`. `/tools/` shares the drop card and the sticky bar (`toolsHero()`, `toolsPicks()`, `toolsPills()`; `tools-page.css`; `tests/tools-page.test.js`) and has no contents panel.

- **Hero:** eyebrow with the count, the headline, then a big white drop card: a dashed inner zone with an upload disc, the title, a hint, a Choose button and two small pictures of what it takes tucked into its sides (`ZONE_DECO`), then the four quick jobs as chips (photo: Remove background, Enhance, Resize for Instagram, Blur background; PDF: Merge, Compress, Sign, Edit text) and three samples (photos from `assets/photos/pages/hub/hero/`, PDFs from `assets/samples/pdf/`, made by `node scripts/gen-media/hub-samples.js`: invented documents marked SAMPLE). The ticks and a link to the studio follow. The photo and PDF heroes sit on the plain page with a faint artboard grid; `/tools/` keeps the home page's warm field, a finer artboard grid and crop marks.
- **Samples:** a photo sample's thumbnail is the very file that opens, at its own shape (`--ar` from its width and height), so the studio shows exactly what was picked. Each sample PDF has a Preview: a modal `<dialog>` that draws every page with the bundled pdf.js (`isEvalSupported: false`), scrollable, with Close, Esc, a click on the backdrop and a focus trap; "Use this sample" picks it as a click on the sample would. With a file in hand, every link to the studio on the page (the hero's link, the studio section's call, the header's button) carries it too, not only the job chips.
- **Hero search:** the hero has its own search field in the open space left of the cat, just above the drop card (above the cat on phones). It shares the sticky bar's index: typing in either carries over to the other (the bar's field drives the filter), the hero says how many tools match, Enter takes the reader to the results with the caret in the bar, and Escape clears both.
- **The cat:** the footer's own pet drawing (`assets/js/pets/cat.js`, the same file the footer stage loads) rises from behind the drop card with only its upper body showing (`.hs-pet`, behind the card in the stacking order). `le-hub-hero.js` takes the pet files' `window.LEFootPet.define` hook and passes every define on to the footer's, so both can use the same files. It loads after the page has painted, follows the pointer with its eyes and head, blinks, breathes and stretches up while a file is dragged over the card; under reduced motion it sits still. Decorative (`aria-hidden`).
- **Jobs and the hand-off:** each job is a link that works without scripts (it opens the tool). With a file chosen, `le-hub-hero.js` writes it to the hand-off store the studios already read (`LE.handoff`: IndexedDB `justedit`, store `kv`, key `handoff`, `{ blob, meta: { name, files: [{ blob, name, type }] } }`) and opens the job: the Design Studio (`studio/?tool=…`, including `?tool=blur-background`, Edit photo › Effects), the PDF Studio (`pdf-studio/?from=convert&panel=…`), a one-job tool page (`?from=hub`: `LETool.drop` in `le-tool-ui.js` opens the files once, then drops the mark from the address) or Convert to PDF (`?from=hub`, `le-convert-ui.js`). A job clicked before a file asks for one; cancelling opens the tool. On `/tools/` the jobs follow the file's kind (`TL_ACTS`: photo, PDF, Office, text); before a file the four marked idle show. Nothing leaves the device.
- **Four micro demos** (`DEMOS`): CSS loops on real photos and drawn pages, each a card that opens its tool. Photo: background removed to a checkerboard then a colour, a look swept over a photo, one photo re-framed for a post, portrait, story and video, four photos falling into a collage. PDF: three files merged, a page compressed, a signature drawn and stamped, a scan read into text. Fixed strong fields (pictures, the same in every theme) with dark-glass chips. The Pexels credits sit under the row.
- **Studio section** (`hsStudio`): a large heading and the hub's summary at the top left, the studio's call (its two buttons) at the right; below, one big rounded media card on a soft gradient holding the studio's own recording in a window frame (lazy `data-le-video`, `le-page-nav.js`), and beside it three features, each an outlined icon tile, a title, the entry's own tagline and a "Learn more →" link to its page.
- **Sticky bar:** one pill as wide as the site header with a wide search field and the kinds (`hsBar`), sticky under the header. While it is stuck and the reader scrolls down, the header slides away and the bar moves up into its band (`html.hs-nav-off` and `.is-stuck`, set by `le-hub-hero.js` from a pin just before the bar); scrolling up brings the header back with the bar under it. An open header menu or focus in the header keeps it. Phones put the search above the kinds. Photo kinds: All · Popular · Edit & Retouch · Crop & Resize · Effects · Convert · Templates & makers. PDF: All · Popular · Edit & Sign · Organise · Convert · Protect · Business documents. Kinds come from `HS.*.tags` (by entry id) and `tagGroups` (by group title); a kind with no entries is left out. A kind picked while the bar is stuck starts its list just under it (the listing has `overflow-anchor: none`, so the browser does not move it).
- **Search:** typing in the bar hides the demos and the studio section (`[data-hs-show]`) and filters the listing (each card carries `data-k` words and `data-hc` kinds), keeping the bar where the reader is typing; the count is said under the bar, Enter moves to the first result, Escape clears. On `/tools/` the field is app.js's `[data-dir-search]` (the `[data-tool-dir]` filter is on `<main>`), and the featured row steps aside while a search or a kind is on.
- **Listing surfaces:** each group of the listing sits on its own full-width band (`data-band`: plain, artboard grid, dark workspace, steel, blueprint), re-dealt to the groups still shown after a filter; the old grainy tint (`data-gg`) is not used on these hubs. The Contrast skin draws no bands.
- **/tools/ featured row and grid:** four colour-tinted cards (`TL_PICKS`: Remove Background, Compress Image, Merge PDF, Resize & Crop) with before/after pictures, then the families in one full-width column (no contents panel): an even grid of four columns, three under 1024 px, two, then rows on phones. Accents per family: Cobalt for photos, Coral for PDFs, Emerald for the convert sections (`convert: true` in `TL_FAMILIES`), Amber for text and utilities; accents colour drawings, icons and hover fills, text stays ink.
- **Section scenes** (`assets/photos/pages/hub/scenes/`: OpenAI gpt-image-2 renders, prompts, model and date in `scripts/gen-media/hub-scenes-ai.json`, made with `OA_MODEL=gpt-image-2 node scripts/gen-media/oa-gen.mjs scripts/gen-media/hub-scenes-ai.json` (it reads the key file itself and never prints it; `OA_CAP` and `OA_OUT` give a run its own cap and ledger), plus one Pixabay photo (`px-search.py`, `px-fetch.py`); `node scripts/gen-media/hub-scenes-ai.py` converts them to WebP, AVIF for the heroes, at 960 and 1536 px; credited in `credits.json` and the Illustrations table of `LICENSES.md`): a day and a dark picture each (`hsScene()`; CSS shows the one for the theme). `/photo/` hero: pastel wildflower hills; `/pdf/` hero: a flat print-style landscape; studio sections: cumulus clouds over hills; the listing's dark band: sunset clouds behind a dark scrim; a soft band: blurred blossoms; the closing section: flowering branches hanging from its top corners over a soft sky (cut out of a render with JustEdit's own Plain colour remover, `scripts/gen-media/blossom-cut.js`, then touched up by hand, `blossom-touchup.py`: specks and islands erased, sky pockets keyed, a soft eraser below, despill; the dark version is the same cut-out with a night grade); `/tools/`: no photos; its faint 24 px grid lights a soft trail of cells under a mouse pointer (`assets/js/le-grid-trail.js`, one canvas, idle when nothing fades; off for touch, reduced motion, Contrast and off screen; switched by `TL_TRAIL` in `build-pages.js`). Edges are soft (fading masks) or crisp cuts in the page colour (`.hs-cut-hill` under the photo and PDF heroes, `.hs-cut-wave` under `/tools/` and over the dark band, a cloud edge over the studio scene, the patchwork strip `quilt.svg` under it and before the `/tools/` listing). Words sit on the page, on cards, on the frosted ticks pill or behind a scrim. Phones get calmer scenes and no corner decorations; the Contrast skin draws none. The first, SVG versions of the scenes are still drawn by `scripts/gen-media/hub-scenes.js` on request; by default it writes only the patchwork strip.
- **Phones:** fewer words: no lines under the demo titles, the media caption and the long `/tools/` summary are left out, the studio lead is cut to three lines, the zone's side pictures go, the jobs sit two by two, and the cat sits in the middle above the card.
- **Motion:** transform, opacity and clip-path only; loops pause off screen and in a hidden tab (`.is-off`). Every static rule is the finished state, which is what reduced motion shows; no clip loads then and the cat does not move. Jobs light up once when a file arrives; buttons and cards press to 0.97.
- **Contrast:** measured on the rendered colours (canvas-resolved, translucent layers composited) for every text in the tops, in all eight skins, light and dark (`tests/hub-heroes.test.js`).
- `le-fullhero--fan` (le-page-nav.css) and `scripts/gen-media/hub-hero-bg.js` are no longer used by these pages.
