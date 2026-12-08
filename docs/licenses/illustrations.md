# Illustrations: licence record

Checked 19 November 2026 by reading each source's own licence page or repository. Bundled files: `assets/data/illustrations/` (built by
`tools/illustrations/build.js`, which sanitises, optimises and maps colour roles; see that file's header). The licence notices that
travel with the files are in `assets/data/illustrations/LICENSES.txt`. The same four rows are in `assets/vendor/LICENSES.md`, which
generates the public page at `/licenses/`.

## Bundled (verified)

| Pack | Licence | Source | Items | Evidence |
|---|---|---|---|---|
| Illlustrations (Vijay Verma, realvjy) | MIT | https://github.com/realvjy/illlustrations (branch `develop`, `content/illlustrations/*.svg`) | 117 of 130 | `LICENSE`: "The MIT License (MIT) Copyright (c) 2015 vijay verma ... to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies". The project's own licence page lists Commercial use and Distribution as permitted. |
| Coolshapes (Vijay Verma, realvjy) | MIT | https://github.com/realvjy/coolshap.es (`public/shapes/svg`) | 57 of 66 | `LICENSE.md`: "MIT License Copyright (c) 2024 Coolshapes". Site: https://www.coolshap.es "Licensed under MIT. Free for both personal & commercial use." |
| Coolshapes Grainy and Solid sets (Vijay Verma, realvjy) | MIT | https://github.com/realvjy/coolshap.es (the `noise` and `solid` SVG sets, same licence as above) | 115 + 115 | Same `LICENSE.md` as the row above. Kept exactly as published (blur, mask and, in Grainy, the feTurbulence grain), in `assets/data/illustrations/coolshapes/noise/SVG` and `.../solid/SVG`; manifest `coolshapes/sets.json` built by `tools/coolshapes/build.js`. Elements tiles "Cool shapes — Grainy" and "Cool shapes — Solid"; fetched on use, never precached. |
| Open Doodles (Pablo Stanley) | CC0 1.0 | https://www.opendoodles.com (each doodle's own SVG link) | 33 of 33 | The page says "Free for Commercial and Personal Use. No need to credit, license, or anything." and carries the CC0 badge linking to http://creativecommons.org/publicdomain/zero/1.0/ . |
| CocoMaterial (PIWEEK / Kaleidos) | CC0 1.0 | https://cocomaterial.com (public API https://cocomaterial.com/api/vectors/) | 500 of 3,386 | The site's licence page (https://cocomaterial.com/license, read 28 Nov 2026): "The illustrations in CocoMaterial are under CC0 1.0 Universal (CC0 1.0) Public Domain Dedication ... You can use them for commercial and non-commercial purposes. You do not need to ask permission from or provide credit". Picked for our users' subjects, at most two of one subject; left out on purpose: famous and real people, film and game characters, brand logos, flags, alphabet letters, COVID-era scenes. The list is `tools/illustrations/packs-sources.json`; built by `tools/illustrations/build-packs.js`. A lazy pack: its own manifest `cocomaterial/index.json` loads only when the pack is opened or a search is typed. |
| Transhumans (Pablo Stanley) | CC0 1.0 | https://www.transhumans.xyz | 38 of 38 | The home page: "Free for commercial and personal use under CC0 License." Lazy pack like CocoMaterial; numbers rounded to whole units on the 1080 canvas to keep the files small, with WebP tiles for the grid. |
| Flowbite Illustrations (Themesberg) | MIT | https://github.com/themesberg/flowbite-illustrations (`src/3d/light`) | 52 of 54 | `LICENSE`: "MIT License Copyright (c) 2025 Themesberg" (the GitHub API also reports MIT). The notice travels in `assets/data/illustrations/LICENSES.txt`. Left out: woman-map (embedded image and pattern) and woman-vr-headset (draws wrong once its mask is removed); 7 others lose a decorative mask. Lazy pack. |
| Open Peeps (Pablo Stanley) | CC0 1.0 | https://www.openpeeps.com (the peeps shown on the page) | 49 | "Free for commercial and personal use under CC0 License." with a link to https://creativecommons.org/publicdomain/zero/1.0/ . Only the 49 ready-made peeps the page serves as SVG are bundled. The full mix-and-match kit is a Gumroad checkout (https://gum.co/openpeeps), which we did not use. |
| Flowers from Openclipart (55 artists' works) | CC0 1.0 | https://openclipart.org, each flower's own detail page | 55 of ~470 reviewed | The licence field of every item's page was read before download and names https://creativecommons.org/publicdomain/zero/1.0/ (the site's licence page: https://openclipart.org/share). Item-by-item list with artist and URL: `docs/licenses/flowers.md`. Chosen by eye from the CC0 results for flower searches; many were left out for looks (broken gradients, black fills, backgrounds), not licence. |
| Flowers drawn for JustEdit (41) | CC0 1.0 | `tools/illustrations/flowers-flat.js` | Plain geometry written for this project; nothing copied. Dedicated to the public domain under CC0 1.0 by the owner (round 5). |
| Design graphics drawn for JustEdit (490: banners, badges, frames, garlands, shop, school, food, festivals, business, callouts) | Original | `tools/illustrations/graphics/sets/*.js` (kit and authoring guide in `tools/illustrations/graphics/`) | Plain geometry written for this project; nothing copied, traced or downloaded. Per-pack counts: `docs/licenses/graphics.md`. |
| Watercolour flowers (artists named per flower) | CC0 1.0 | https://www.clevelandart.org/open-access (Open Access API, share_license_status CC0) | 58 pictures of ~190 reviewed, plus 4 originals | Cut out from Cleveland Museum of Art Open Access scans (CC0 per the museum's API); seven are assembled from several plates. The 4 eucalyptus sprigs are original paintings by `tools/illustrations/make-eucalyptus.py` (CC0). Per-item record in `docs/licenses/flowers.md`. |


None of the four requires credit. We show the pack's credit anyway (the info button next to an illustration in Edit → Colours, and the
pack chips in the browser).

Left out of the bundle for technical reasons (not licence): 13 Illlustrations files that use filters, masks, embedded images, text or
`<use>`; 9 Coolshapes "star" files that are blurred colour blends and need filters; Coolshapes keeps its shapes only and drops the
grain filter on those that had one. Illlustrations loses its full-bleed background rectangle and the artist's caption/logo line along
the bottom, and every file is cropped to its drawing.

## Not bundled (reported with the exact clause)

| Source | Verdict | Why |
|---|---|---|
| unDraw (https://undraw.co/license) | Forbidden | "You can use them for noncommercial and commercial purposes", but the licence "does not include the right to compile assets, vectors or images from unDraw", to "replicate a similar or competing service, in any form", or to "distribute the assets in packs or otherwise"; it extends to "automated and non-automated ways to link, embed, scrape, search or download the assets". An illustration library inside an editor is exactly that. Also bars AI training. Third-party "MIT" mirrors of the unDraw art on GitHub do not change the artist's licence. |
| ManyPixels (https://www.manypixels.co/gallery) | Forbidden | Same custom wording: no right to "compile assets, vectors or images from ManyPixels", "distribute the assets in packs or otherwise", or "replicate a similar or competing service, in any form"; also "create integrations for it". |
| Łukasz Adam (https://lukaszadam.com/illustrations) | Not bundled | The page calls the set "CC0 license (MIT license)", which is two different licences, and the only download is behind an email sign-up (a mailing-list opt-in we will not do for the owner). Reconsider if the author clarifies the licence in writing and offers a direct download. |
| Humaaans (Pablo Stanley, https://www.humaaans.com) | Not bundled | Published under CC BY 4.0 (the community mirror https://github.com/Calinou/humaaans lists CC-BY-4.0), which requires attribution and is outside the allowed list. |
| Free Gophers Pack (https://github.com/MariaLetta/free-gophers-pack) | Held back | The repository is CC0, but the pictures are the Go gopher, whose original design is by Renee French under CC BY 3.0. Owner decision if wanted (140 more SVGs). |
| IRA Design (https://github.com/ira-design/ira-illustrations) | Not bundled | MIT covers the Creative Tim web tool; the repository holds the generator's pieces, not finished SVG illustrations (5 SVG files). |
| Blush, Ouch/Icons8, DrawKit, Storyset | Not bundled | Blush and Ouch are commercial libraries with their own terms; Storyset requires attribution. Not allowed by the rules and not checked further. |
