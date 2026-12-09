# JustEdit stock library

Photos and backgrounds in 32 categories, made for JustEdit and served with the app (no outside requests).

- Files: `<category>/<id>.webp` (1400 px long edge) and `<category>/<id>-t.webp` (400 px thumbnail).
- Manifest: `assets/data/stock-local.json` (`{ version, images: [{ id, cat, file, thumb, w, h, alt, tags, model }] }`).
- Resolver: `assets/js/le-stock-local.js` (`LE.stockLocal.load / pick / resolve`; template references `stock:<cat>`,
  `stock:<cat>#<n>` and `stock:<cat>.<n>`; n is 0-based and wraps). It falls back to `assets/photos/collage/` when the
  library or a category is missing.
- Tests: `tests/stock-local.test.js`.

The **Layered designs** collection includes standalone artworks generated for JustEdit with the built-in ImageGen tool. `nature-meadow-editorial` depicts a woman in a periwinkle dress among tall meadow grasses. `abstract-ink-tides` shows peacock blue and carmine marbled ink. `seasonal-evergreen-cutout` is a photographic fir sticker with an ivory paper edge and a transparent background. Each is a replaceable image layer in the editor.

<details>
<summary>Layered designs artwork prompts</summary>

**Meadow artwork**

> Create one standalone original artwork only for a fragrance campaign layer. Vertical photograph with painterly analog fine grain and a soft-focus distant view from above of a woman in a pale periwinkle linen dress and dark brimmed hat seated among long meadow grasses, one knee bent, white wildflowers and olive greens flowing in late spring wind. Place her across the middle, lots of uninterrupted darker leafy green at the bottom for text applied separately later. Moody luminous green and muted blue. Full bleed. No text, logos, writing, graphics, circles, margins, or poster layout.

**Marbling artwork**

> Create one standalone original artwork only, square macro photograph of wet hand-marbled ink for a contemporary gallery show. Rich deep peacock blue pool at center pinched by intricate folding waves of carmine red, copper, cream, cobalt and palest slate. Finely striated eddies and convincing liquid gloss, rim-to-rim composition with an organic asymmetric flow. This should look like a juried physical artwork. No frame, typography, lettering, mark or poster layout.

**Evergreen postcard cutout**

> A single isolated photorealistic noble fir Christmas tree cutout for a vintage scrapbook. Full tree including the short trunk, from narrow natural tip to broad layered lower branches, loosely triangular with softly irregular edges and finely resolved pine needles. Deep forest green branches with soft warm side lighting, archival print grain, photographed indoors with no ornaments and no snow. Add a continuous warm ivory die-cut paper silhouette following the outer perimeter of the tree and around the trunk, approximately 4 percent of the tree width, clean soft edges, like a real vintage printed sticker. Outside this cream paper edge and across the entire background use true transparent alpha. Center the evergreen vertically in a portrait image with 5 percent clearance on each side. No floor, furniture, letters, extra artwork, cast shadow outside the cutout, or reference poster composition.

</details>

The Nappy collection contains photos marked public domain by Nappy under CC0. Each manifest entry
records the photographer and source page. The picker can insert the local WebP in a design, and the
preview links to the Nappy page for the original. See the [Nappy license](https://nappy.co/license).

## Status (2026-11-20)

The library is in the repo: 338 photos in 32 categories, every one listed in `assets/data/stock-local.json` (the
campaign set below included). The first library, made with the free tier of Recraft, was removed on 2026-11-18 (Recraft's
free tier does not grant commercial rights) and replaced by the paid run planned in `scripts/stock-plan.json`. Read
"Commercial-use terms" below before shipping a photo commercially; the Riverflow note there still applies.

For agents and scripts: `justedit catalog photos <words>` searches it offline (MCP `catalog_search` kind `photos`), and
an operation can name a photo as `"src": "stock:<id>"`; the command line copies it next to the design
(`docs/AGENT-CLI.md`, Pictures). In templates, `stock:<cat>` references resolve through `LE.stockLocal` as above.

To generate more, run `node scripts/gen-stock.mjs gen --orig <folder outside the repo>`. It needs
`secrets/openrouter.key.json`, which is never committed. The script prints the live price table, logs the billed cost of
every image, and stops before the running total plus the requests in flight passes $4.85.

## Models and provenance

Every image records its `model` in the manifest. The full prompt is the image prompt, plus the category style, the
model style and a global suffix (all in `scripts/stock-plan.json`). Images were requested through the OpenRouter Images
API (`https://openrouter.ai/api/v1/images`). Output is about 1 megapixel; it is resized with Lanczos to 1400 px and encoded
as WebP with Pillow.

| Model (OpenRouter id) | Used for | Price on OpenRouter, 2026-11-18 |
|---|---|---|
| `black-forest-labs/flux.2-pro` | hero banners and social posters | $0.00000732 per output unit, about $0.03 per 1 MP image |
| `sourceful/riverflow-v2.5-fast` | best product, luxury, food, interior and architecture shots | $0.00000455 per unit, about $0.018 per image |
| `black-forest-labs/flux-3-image-klein` | everyday photoreal: people scenes, food, products, interiors, pets | $0.00000192 per unit, about $0.008 per image (unverified until the first run) |
| `recraft/recraft-v4.1-flash-v2` (paid id, not `:free`) | textures, gradients, backdrops, flat lays, botanicals, landscapes | $0.00000168 per unit, about $0.007 per image |

No real people, brands, logos, trademarks or text were requested. All people, products, buildings and cars are fictional.
Alt text describes the scene only, with no nationality or ethnicity words.

## Campaign posters (round 5, 2026-11-19)

80 photos in `campaign-sport`, `campaign-beauty`, `campaign-drinks`, `campaign-snacks`, `campaign-tech`, `campaign-people` and
`campaign-sky`, AI-generated for JustEdit with **OpenAI GPT Image (`gpt-image-2`, medium quality)** through the OpenAI
Images API (`scripts/gen-stock.mjs` OpenAI direct; key `secrets/openai.key.json`, never committed). The plan is
`scripts/stock-plan-campaign.js` (run it to merge into `stock-plan.json`); the "Campaign posters" templates name them by
plan id (`scripts/design-templates/_campaign-lib.js` `ph('sport-01')`). Billed cost from token usage at OpenAI's published
rates (text in $5, image in $8, image out $30 per million tokens): **$3.6088 for 81 requests** (one refused by the safety
check, free, then reworded). Record: `docs/licenses/campaign-kit.md`. Released for use by the owner (round 6): CC0 1.0, free in your designs, no credit needed.

Run the generator from the main checkout (it owns `scripts/.gen-stock-progress.json`; a checkout without that file would
rewrite the manifest with only the images it knows).

## People photos (2026-12)

68 photos of people in `people-photo` and four plain drink photos (`campaign-drinks-11` … `-14`), made with OpenAI
gpt-image-2. `people-photo-40` … `-77` are transparent cut-outs (tag `cutout`). Templates refer to these rows by category
and position (`stock:people-photo#12`), so keep their ids and order. The people are not real. `method` in the manifest says
whether a photo was made from text only or guided by a reference picture.

## Licence of the library

On 9 December 2026 the owner confirmed that Evergrow holds the rights to the AI-made photos in this library and dedicated them, with the OpenAI campaign and people photos, to the public domain under CC0 1.0 (`assets/vendor/licenses/cc0-1.0-LEGALCODE.txt`). The Nappy collection is CC0 1.0 as marked by Nappy. No Riverflow image is in the library.

## Commercial-use terms (checked 2026-11-18; not legal advice; kept for the record)

- **OpenAI (GPT Image, campaign photos):** OpenAI's Terms of Use assign to the user the rights in output they generate,
  subject to the terms and usage policies. Re-check the current terms before relying on them.

- **Black Forest Labs (FLUX.2 pro, FLUX 3 Image Klein):** the BFL help centre says all images generated through the BFL
  API carry full commercial usage rights, included in the per-image price. The governing terms are BFL's FLUX API Service
  Terms and Developer Terms of Service. These images reach us through OpenRouter, not directly from BFL: confirm the rights
  pass through the reseller.
- **Recraft (paid V4.1 Flash V2):** Recraft's documentation says paid-plan images are owned by the user, with commercial
  rights. Free-plan images belong to Recraft and are not licensed for commercial use, which is why the free-tier library was
  removed. Recraft output may never be used to train AI models. Whether OpenRouter's paid API access counts as a "paid plan"
  is not stated: confirm with Recraft.
- **Sourceful (Riverflow V2.5 Fast):** the Riverflow Terms of Use (sourceful.com, last updated 2026-03-01) say that to use
  "Results" commercially, the user must either pay for a Sourceful Paid Subscription or arrange a commercial licence with
  Sourceful, which may carry a fee. They also restrict copying or distributing Results unless the terms allow it.
  **Do not ship the Riverflow images until a Sourceful subscription or licence is in place.** The alternative is to
  regenerate those slots with FLUX.2 pro.

## Stationery and scenes (round 8, 2026-11-22)

50 photos in `stationery` (styled flat lays for invitations, cards, tags and menus: the decoration stays on the edges and
the middle is left empty for the printed words) and `scenes` (staged hero shots for the editorial posters: a blank
newspaper held up, a gift passed across a table, a festive desk). AI-generated for JustEdit with **OpenAI GPT Image
(`gpt-image-2`, medium quality)**, plan `scripts/stock-plan-stationery.js` (run it to merge into `stock-plan.json`), ids
`st-*` and `sc-*`. Templates name them by id with `S('st-roses-ivory')` (`scripts/design-templates/lib.js`), which fails
the build if a photo is missing. No brands, text, landmarks or real people were requested; papers and boxes are blank.
Billed from token usage at OpenAI's published rates, about $0.042 per image. Released for use on the same terms as round 5.

`gen-stock.mjs` now keeps manifest rows the plan does not own (the Pixabay photos) when it rewrites the manifest.
