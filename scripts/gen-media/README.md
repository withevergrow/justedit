# gen-media

Helpers that make the redesign's pictures and clips. Run from the repo root. Scratch files go to `.benchtmp/gm/`
(never shipped). Keys are read from the main checkout's `secrets/` and never printed.

| Script | What it does |
| --- | --- |
| `oa-gen.mjs jobs.json` | OpenAI Images (`gpt-image-1.5` by default; `gpt-image-1` is retired). Jobs: `[{id, prompt, size, quality, transparent}]`. Ledger `.benchtmp/oa/ledger.json`, hard cap $8. Writes `.benchtmp/oa/<id>.png`. |
| `or-gen.mjs jobs.json` | OpenRouter image models (default `google/gemini-2.5-flash-image`). Stops once $0.50 is spent (ledger `.benchtmp/gm/or-ledger.json`). Writes `.benchtmp/gm/or/<id>.png`. |
| `or-check.mjs [--models]` | OpenRouter key usage and limit. Spends nothing. |
| `px-search.py queries.json out.json` | Pixabay search: `{name: query}` to preview URLs plus an id map (`out-ids.json`). Names starting `f-` ask for wide photos, `v-` for tall ones. |
| `px-sheet.py out.json dir` | Numbered contact sheets of the candidates. |
| `px-fetch.py pick.json dir` | Download chosen photos: `{name: largeImageURL}`. |
| `cut.js jobs.json outdir` | JustEdit's own background remover, headless, against `http://localhost:8790/labs/bg-remove/`. Jobs: `{name: {src, model, maxSide}}`, `src` relative to the repo root. |
| `cutsheet.py dir out.jpg` | Trim cut-outs (in place) and show them on teal/violet grounds to spot halos. |
| `webp.py in out.webp --max N --q Q [--trim] [--crop x,y,w,h]` | Resize and encode WebP (alpha kept). |
| `credit.py file source origin licence edits [--for id]` | Add or replace an entry in `assets/photos/pages/credits.json`. |
| `defringe.py in out [--erase/--key-light/--fill-poly/--dark-shadow ...]` | Clean a cut-out: islands, edge tighten, colour decontamination, targeted fixes. |
| `square.py in out.webp 720 [--kb 60]` | Trim a cut-out and centre it on a transparent square. |
| `shoot-screens.js [family ...]` | Screens of the real app for the family stills (`.benchtmp/gm/screens/`); `scenes/code.html` and `scenes/install.html` are built scenes. |
| `compose-stills.py [family ...]` | Family stills: screen as a rounded card on the homepage mesh with grain -> `assets/photos/pages/fam/fam-*.webp`. |
| `render-og.js list.json [slug ...]` | Social cards from `scenes/og.html` (page lists, or explicit `{outPath, title, line, mesh, cut, still, peek, note}` jobs). |
| `readme.js [hero walls recipes expert example credits]` | Still pictures of the repository's README (`docs/readme/*.webp`, never shipped) from real templates, recipes and screens, composed by `scenes/readme.html`. `example` runs the commands printed in the README; `credits` draws the open source banner and group marks. |
| `readme-gifs.py [studio pdf recipes]` | The README's GIFs, from the recordings in `assets/media/pages/` and the recipe photos. Needs Pillow, numpy and fontTools with brotli. |
| `tool-cards.py [slug ...]` | Related-tool cards (640x400, object popping out of a pastel panel) -> `assets/photos/tools/<slug>/card.webp`. |
| `tool-cut-sm.py [slug ...] [--force]` | For the All tools page: `hero.webp` -> `cut-360.webp` (360 px cut-out) and the frame 3 s into `clip-sm.mp4` -> `clip-mid.webp` (a poster of the tool at work). Then run `tools-manifest.py`. |
| `tools-manifest.py` | Rebuild `assets/photos/tools/media.json` from the files present. |
| `record-page-clips.js [name ...]` | Product clips (Playwright + ffmpeg against the real app), modelled on `scripts/record-home-clips.js`. One file per clip in `clips/` (`_util.js`, `_tool.js` are helpers); a clip may set `out`, `poster`, `limit` for non-page outputs (tool clips). |
| `hub-scenes.js [name ...]` | Section scenes for the /photo/, /pdf/ and /tools/ tops (`assets/photos/pages/hub/scenes/`): seeded SVG landscapes, clouds, blossoms and a patchwork strip, rendered by headless Chromium to WebP (AVIF for the heroes) at 960 and 1920 px. |
| `hub-scenes-ai.py` | Converts the section scenes of the /photo/, /pdf/ and /tools/ tops (OpenAI gpt-image-2 renders from `hub-scenes-ai.json` via `oa-gen.mjs`, and one Pixabay photo) to WebP/AVIF at 960 and 1536 px in `assets/photos/pages/hub/scenes/`. |
| `hub-samples.js` | The sample PDFs the /pdf/ drop zone offers (`assets/samples/pdf/`): invented documents marked SAMPLE, drawn with the bundled pdf-lib and standard fonts, a few KB each. |
| `frames.py clip.mp4 out.jpg [n]` | Contact sheet of a clip's frames, for checking. |
| `src/` | Source pictures for clips (not shipped), e.g. the shadow-free mug. |

Output rules: WebP stills at quality 74-80, longest side at most 1.5x display size, cut-outs usually 480 px or less,
each under about 120 KB. Clips under 1.5 MB each with separate phone cuts. Nothing here is precached
(`assets/photos` and `assets/media` are ON_DEMAND).
