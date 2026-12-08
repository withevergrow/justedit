# Campaign kit and campaign photos: licence record

Checked 19 November 2026 (round 5, Campaign posters).

## Campaign kit art (Elements › Campaign kit, templates)

Every sticker and component in `assets/js/le-campaign-parts.js` was drawn for JustEdit in code, from simple geometry
(wavy and scalloped circles, starbursts, stars, hearts, four-point sparkles, hand-drawn-style strokes, a zigzag receipt,
a peace hand, a thumbs up, a smiley, a lightning bolt, a daisy, a droplet, a leaf, tags, tape, a pointer, chain and search
glyphs, a heart-eyes face) and from the studio's own layers (review cards, chat bubbles, a question box, an emoji slider,
link and search pills, an @mention, badges with ring text, sale bursts, receipts). No outside source was traced or copied.
They are dedicated to the public domain under **CC0 1.0** (https://creativecommons.org/publicdomain/zero/1.0/).
None imitates a real brand, logo or app interface; social stickers use generic wording ("Ask me a question") and invented
handles and links.

| Set | Count | Licence | Source |
|---|---|---|---|
| Stickers (`LE.campaignParts.stickers`) | 33 | CC0 1.0, original | `assets/js/le-campaign-parts.js` |
| Editable components (`LE.campaignParts.parts`) | 14 | CC0 1.0, original | `assets/js/le-campaign-parts.js` |

## Campaign photos (assets/photos/stock/campaign-*)

80 photos in 7 categories (`campaign-sport`, `-beauty`, `-drinks`, `-snacks`, `-tech`, `-people`, `-sky`), **AI-generated
for JustEdit** with OpenAI GPT Image (`gpt-image-2`, medium quality) through the OpenAI Images API, on 19 November 2026,
by `scripts/gen-stock.mjs` from the plan `scripts/stock-plan-campaign.js` (merged into `scripts/stock-plan.json`). Each
image's prompt, alt text and model are in the plan and in `assets/data/stock-local.json`.

- **Released for use (owner approval, round 6, 2026-11-19):** these 80 photos were made for JustEdit with an AI image
  model and are dedicated by JustEdit under CC0 1.0 like the site's other originals: free to use in your designs, no
  credit needed. The licence page (`licenses/index.html`) and the in-app credit (`le-studio-stock.js` `creditText`) say so.
- No real brands, logos, text, trademarks or recognisable people were requested; packaging is blank.
- OpenAI's Terms of Use assign the rights in output to the user who generated it (subject to those terms and the usage
  policies). Not legal advice; re-check the current terms before relying on them.
- Spend: 81 requests (one refused by the provider's safety check at no charge, then reworded), US$3.61 billed by token
  usage at OpenAI's published GPT Image 2 rates, against an owner budget of US$10.00.
- Encoded with Pillow: 1400 px WebP (editing), 400 px WebP thumbnail, 2048 px JPEG full size. Not precached
  (`assets/photos/` is on demand in `scripts/build.js`).
