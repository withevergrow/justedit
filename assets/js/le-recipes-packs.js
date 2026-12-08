/* JustEdit recipe packs: curated looks by occasion (wedding, holidays, travel, corporate, party, family).
   Plain .jerecipe data (docs/FORMAT-WORKFLOW.md), checked by LE.recipes.check and added to LE.recipes.builtins,
   so the recipes landing (/recipes/), the recipe studio (/recipes/studio/), the studio's Recipes panel and Batch all
   read the same list. Each recipe's cover is its own photo in assets/photos/pages/recipes/ (cover ids rcp-<pack>-NN);
   the landing's "after" pictures are these recipes applied by the engine (scripts/gen-media/recipe-afters.js). */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.recipes || LE.recipes.packs) return;
  var R = LE.recipes;

  function st(operation, parameters, label, description) {
    var s = { operation: operation, label: label, parameters: parameters };
    if (description) s.description = description;
    return s;
  }
  function look(id, name, pack, n, strength, description, tags, steps) {
    return {
      format: 'justedit-recipe',
      version: '1.1',
      metadata: { id: id, name: name, description: description, author: 'JustEdit', category: pack, difficulty: 'beginner', tags: tags, license: 'Free to use and share', cover: 'rcp-' + pack + '-0' + n },
      compatibility: { mobileSupported: true },
      parameters: [{ id: 'intensity', label: 'Strength', type: 'slider', min: 0, max: 100, default: strength }],
      steps: steps,
      export: { format: 'jpeg', quality: 90 }
    };
  }

  /* Occasions, in the order the landing shows them. `photo` credits live in assets/photos/pages/credits.json. */
  var PACKS = [
    { id: 'wedding', label: 'Wedding', title: 'Wedding', line: 'Gowns that keep their detail, skin that stays soft, light that feels like the day did.' },
    { id: 'holidays', label: 'Holidays', title: 'Holidays', line: 'Candlelight, long tables and late dinners: warm without turning orange, faces lifted out of the dark.' },
    { id: 'travel', label: 'Travel', title: 'Travel', line: 'Haze cleared, water kept blue, dusk given its colour back, so the view looks the way you remember it.' },
    { id: 'corporate', label: 'Corporate', title: 'Corporate', line: 'Neutral whites, honest skin and crisp edges for headshots, team pages and annual reports.' },
    { id: 'party', label: 'Party', title: 'Party', line: 'Confetti, string lights and phones in the dark: colour that pops and shadows that still hold a face.' },
    { id: 'family', label: 'Family', title: 'Family', line: 'Backlit afternoons and everyday moments, kept gentle and true for the album and the frame on the wall.' }
  ];

  var LOOKS = [
    look('ivory-vows', 'Ivory Vows', 'wedding', 1, 82, 'Airy and bright, with held whites, soft skin and a cream glow in the highlights.', ['wedding', 'bright', 'soft', 'airy'], [
      st('exposure', { value: 0.12 }, 'Exposure', 'Open up the scene.'),
      st('highlights', { value: -22 }, 'Highlights', 'Keep the dress white, not blown.'),
      st('shadows', { value: 14 }, 'Shadows', 'Lift the suit and the shade.'),
      st('tint', { value: -4 }, 'Tint', 'Take the green out of the foliage light.'),
      st('clarity', { value: -12 }, 'Clarity', 'Soften skin texture.'),
      st('split-tone', { shadowHue: 205, shadowAmount: 8, highlightHue: 40, highlightAmount: 14, balance: 10 }, 'Ivory tone', 'Cream light, cool shade.'),
      st('fade', { amount: 8 }, 'Fade', 'A whisper of matte.')
    ]),
    look('garden-film', 'Garden Film', 'wedding', 2, 80, 'Soft film colour for garden ceremonies: muted greens, gentle contrast and fine grain.', ['wedding', 'film', 'garden', 'matte'], [
      st('contrast', { value: -8 }, 'Contrast', 'Soft light.'),
      st('saturation', { value: -12 }, 'Saturation', 'Quiet the greens.'),
      st('temperature', { value: 6 }, 'Warmth', 'A little sun.'),
      st('fade', { amount: 16 }, 'Fade', 'Matte blacks, like a print.'),
      st('split-tone', { shadowHue: 160, shadowAmount: 14, highlightHue: 38, highlightAmount: 16, balance: 0 }, 'Film tone', 'Sage shadows, warm light.'),
      st('grain', { amount: 10 }, 'Grain', 'Fine film grain.')
    ]),
    look('candlelit-vows', 'Candlelit Vows', 'wedding', 3, 78, 'Rich and close for evening portraits: deep warm tones, held highlights and a quiet frame.', ['wedding', 'evening', 'warm', 'portrait'], [
      st('contrast', { value: 14 }, 'Contrast', 'Depth for evening light.'),
      st('highlights', { value: -14 }, 'Highlights', 'Hold the veil and the faces.'),
      st('temperature', { value: 9 }, 'Warmth', 'Candle warmth.'),
      st('vibrance', { value: 8 }, 'Vibrance', 'Healthy skin.'),
      st('clarity', { value: 6 }, 'Clarity', 'Lace and hair detail.'),
      st('vignette', { amount: 0.3 }, 'Vignette', 'Draw the eye in.')
    ]),

    look('hearth-glow', 'Hearth Glow', 'holidays', 1, 80, 'Warm, lifted faces around a festive table, with amber light that stays clean.', ['holidays', 'christmas', 'warm', 'dinner'], [
      st('shadows', { value: 20 }, 'Shadows', 'Lift faces out of the dark.'),
      st('highlights', { value: -14 }, 'Highlights', 'Calm the sparklers and lamps.'),
      st('temperature', { value: 6 }, 'Warmth', 'Hearth warmth.'),
      st('vibrance', { value: 12 }, 'Vibrance', 'Reds and greens without neon.'),
      st('contrast', { value: 8 }, 'Contrast', 'A clear base.'),
      st('split-tone', { shadowHue: 25, shadowAmount: 6, highlightHue: 40, highlightAmount: 12, balance: 10 }, 'Amber tone', 'Gold in the light.'),
      st('vignette', { amount: 0.22 }, 'Vignette', 'Gather the table.')
    ]),
    look('supper-candles', 'Supper by Candles', 'holidays', 2, 82, 'For dim dining rooms: brighter faces, real blacks and detail in the table.', ['holidays', 'low light', 'dinner', 'candles'], [
      st('exposure', { value: 0.12 }, 'Exposure', 'Brighten the room.'),
      st('shadows', { value: 24 }, 'Shadows', 'Open the corners.'),
      st('levels', { black: 8, white: 250, gamma: 1 }, 'Levels', 'Keep real blacks.'),
      st('clarity', { value: 10 }, 'Clarity', 'Glass, plates and faces.'),
      st('temperature', { value: 4 }, 'Warmth', 'Candle warmth.'),
      st('vignette', { amount: 0.18 }, 'Vignette', 'A soft frame.')
    ]),
    look('winter-card', 'Winter Card', 'holidays', 3, 78, 'A soft, printed-card finish: gentle matte, cool shade and gold in the lights.', ['holidays', 'matte', 'card', 'festive'], [
      st('fade', { amount: 12 }, 'Fade', 'Card-stock matte.'),
      st('saturation', { value: -8 }, 'Saturation', 'Calmer colour.'),
      st('contrast', { value: 6 }, 'Contrast', 'Keep shape.'),
      st('split-tone', { shadowHue: 210, shadowAmount: 14, highlightHue: 45, highlightAmount: 18, balance: 0 }, 'Frost and gold', 'Cool shade, gold lights.'),
      st('grain', { amount: 8 }, 'Grain', 'Printed texture.')
    ]),

    look('alpine-clear', 'Alpine Clear', 'travel', 1, 80, 'Clears haze from mountain and lake views: deeper blues, crisp ridges and calm skies.', ['travel', 'mountains', 'lake', 'crisp'], [
      st('levels', { black: 12, white: 250, gamma: 1 }, 'Levels', 'Cut through the haze.'),
      st('highlights', { value: -18 }, 'Highlights', 'Keep the snow and sky.'),
      st('clarity', { value: 22 }, 'Clarity', 'Ridges and rock.'),
      st('vibrance', { value: 22 }, 'Vibrance', 'Water and forest.'),
      st('temperature', { value: -4 }, 'Warmth', 'Clean alpine air.'),
      st('sharpen', { amount: 16 }, 'Sharpen', 'Crisp distance.')
    ]),
    look('still-water', 'Still Water', 'travel', 2, 78, 'Quiet, cool and slightly matte, for lakes, docks and early mornings.', ['travel', 'cool', 'calm', 'lake'], [
      st('temperature', { value: -10 }, 'Warmth', 'Morning cool.'),
      st('saturation', { value: -14 }, 'Saturation', 'Quiet colour.'),
      st('contrast', { value: -4 }, 'Contrast', 'Soft air.'),
      st('fade', { amount: 10 }, 'Fade', 'A gentle matte.'),
      st('split-tone', { shadowHue: 205, shadowAmount: 18, highlightHue: 30, highlightAmount: 8, balance: -10 }, 'Lake tone', 'Blue shade, pale light.')
    ]),
    look('dusk-reflection', 'Dusk Reflection', 'travel', 3, 80, 'Gives dusk its colour back: blue in the water, rose in the sky, depth in the land.', ['travel', 'sunset', 'dusk', 'reflection'], [
      st('contrast', { value: 12 }, 'Contrast', 'Shape in the land.'),
      st('vibrance', { value: 16 }, 'Vibrance', 'Bring the sky back.'),
      st('temperature', { value: 4 }, 'Warmth', 'Evening warmth.'),
      st('split-tone', { shadowHue: 228, shadowAmount: 24, highlightHue: 22, highlightAmount: 22, balance: 0 }, 'Dusk tone', 'Blue water, rose sky.'),
      st('vignette', { amount: 0.2 }, 'Vignette', 'A quiet frame.')
    ]),

    look('clean-boardroom', 'Clean Boardroom', 'corporate', 1, 82, 'Neutral whites and crisp detail for team photos, offices and reports.', ['corporate', 'office', 'neutral', 'team'], [
      st('temperature', { value: -5 }, 'Warmth', 'Neutral daylight.'),
      st('levels', { black: 6, white: 248, gamma: 1 }, 'Levels', 'Clean whites.'),
      st('contrast', { value: 10 }, 'Contrast', 'A confident base.'),
      st('highlights', { value: -10 }, 'Highlights', 'Hold the windows.'),
      st('clarity', { value: 12 }, 'Clarity', 'Suits and paper.'),
      st('sharpen', { amount: 14 }, 'Sharpen', 'Crisp edges.')
    ]),
    look('executive-headshot', 'Executive Headshot', 'corporate', 2, 80, 'Flattering and honest: soft skin, sharp eyes and a calm background.', ['corporate', 'headshot', 'portrait', 'linkedin'], [
      st('exposure', { value: 0.06 }, 'Exposure', 'Light the face.'),
      st('shadows', { value: 10 }, 'Shadows', 'Open the jacket.'),
      st('clarity', { value: -8 }, 'Clarity', 'Soften skin.'),
      st('vibrance', { value: 6 }, 'Vibrance', 'Healthy colour.'),
      st('temperature', { value: 3 }, 'Warmth', 'A touch of warmth.'),
      st('sharpen', { amount: 16 }, 'Sharpen', 'Eyes in focus.'),
      st('vignette', { amount: 0.18 }, 'Vignette', 'Settle the background.')
    ]),
    look('quiet-authority', 'Quiet Authority', 'corporate', 3, 78, 'An editorial, slightly cool finish for leadership pages and annual reports.', ['corporate', 'editorial', 'cool', 'muted'], [
      st('saturation', { value: -18 }, 'Saturation', 'Muted, serious colour.'),
      st('contrast', { value: 14 }, 'Contrast', 'Weight and shape.'),
      st('temperature', { value: -6 }, 'Warmth', 'Cool office light.'),
      st('fade', { amount: 6 }, 'Fade', 'A printed feel.'),
      st('split-tone', { shadowHue: 215, shadowAmount: 16, highlightHue: 35, highlightAmount: 6, balance: -10 }, 'Steel tone', 'Blue-grey shade.'),
      st('vignette', { amount: 0.22 }, 'Vignette', 'Hold the eye.')
    ]),

    look('afterglow', 'Afterglow', 'party', 1, 82, 'Colour that pops for confetti and balloons, without losing faces to the flash.', ['party', 'vivid', 'confetti', 'celebration'], [
      st('contrast', { value: 16 }, 'Contrast', 'Punch.'),
      st('vibrance', { value: 26 }, 'Vibrance', 'Confetti colour.'),
      st('highlights', { value: -14 }, 'Highlights', 'Tame the flash.'),
      st('shadows', { value: 10 }, 'Shadows', 'Keep faces.'),
      st('clarity', { value: 10 }, 'Clarity', 'Sparkle and texture.'),
      st('vignette', { amount: 0.2 }, 'Vignette', 'Focus the room.')
    ]),
    look('champagne-gold', 'Champagne Gold', 'party', 2, 80, 'Golden light and soft grain for toasts, confetti and New Year at midnight.', ['party', 'gold', 'new year', 'warm'], [
      st('temperature', { value: 12 }, 'Warmth', 'Champagne warmth.'),
      st('contrast', { value: 12 }, 'Contrast', 'Depth in the dark.'),
      st('split-tone', { shadowHue: 20, shadowAmount: 10, highlightHue: 45, highlightAmount: 26, balance: 10 }, 'Gold tone', 'Gold in every highlight.'),
      st('vibrance', { value: 6 }, 'Vibrance', 'Warm skin.'),
      st('grain', { amount: 12 }, 'Grain', 'Night-film grain.')
    ]),
    look('string-lights', 'String Lights', 'party', 3, 82, 'Rescues phone shots in low light: brighter faces, calmer bulbs, real blacks.', ['party', 'low light', 'night', 'phone'], [
      st('exposure', { value: 0.16 }, 'Exposure', 'Brighten the night.'),
      st('shadows', { value: 24 }, 'Shadows', 'Find the faces.'),
      st('highlights', { value: -18 }, 'Highlights', 'Calm the bulbs.'),
      st('levels', { black: 10, white: 255, gamma: 1 }, 'Levels', 'Keep real blacks.'),
      st('vibrance', { value: 10 }, 'Vibrance', 'Warm skin.'),
      st('grain', { amount: 8 }, 'Grain', 'Hide phone noise.')
    ]),

    look('golden-afternoon', 'Golden Afternoon', 'family', 1, 80, 'For backlit afternoons: faces lifted out of the shade, warm light, a soft finish.', ['family', 'backlit', 'golden', 'outdoor'], [
      st('shadows', { value: 26 }, 'Shadows', 'Lift faces from the backlight.'),
      st('highlights', { value: -20 }, 'Highlights', 'Hold the sky.'),
      st('temperature', { value: 7 }, 'Warmth', 'Late sun.'),
      st('vibrance', { value: 12 }, 'Vibrance', 'Grass and skin.'),
      st('split-tone', { shadowHue: 30, shadowAmount: 6, highlightHue: 42, highlightAmount: 14, balance: 0 }, 'Golden tone', 'Honey in the light.'),
      st('fade', { amount: 6 }, 'Fade', 'A gentle finish.')
    ]),
    look('soft-keepsake', 'Soft Keepsake', 'family', 2, 78, 'A gentle, album-ready look: soft contrast, quiet colour and fine grain.', ['family', 'soft', 'album', 'film'], [
      st('exposure', { value: 0.06 }, 'Exposure', 'A little brighter.'),
      st('contrast', { value: -8 }, 'Contrast', 'Soft light.'),
      st('fade', { amount: 14 }, 'Fade', 'Album matte.'),
      st('saturation', { value: -8 }, 'Saturation', 'Quiet colour.'),
      st('temperature', { value: 5 }, 'Warmth', 'Warm memory.'),
      st('grain', { amount: 8 }, 'Grain', 'Fine grain.')
    ]),
    look('true-colour-day', 'True Colour Day', 'family', 3, 80, 'Clean, vivid daylight for parks and holidays, with real whites and clear detail.', ['family', 'daylight', 'vivid', 'clean'], [
      st('levels', { black: 10, white: 248, gamma: 1 }, 'Levels', 'Real blacks and whites.'),
      st('vibrance', { value: 20 }, 'Vibrance', 'Bright, natural colour.'),
      st('contrast', { value: 10 }, 'Contrast', 'A clear base.'),
      st('highlights', { value: -10 }, 'Highlights', 'Keep the sky.'),
      st('clarity', { value: 10 }, 'Clarity', 'Detail in leaves and faces.'),
      st('sharpen', { amount: 12 }, 'Sharpen', 'Crisp edges.')
    ])
  ];

  var ids = {};
  R.builtins.forEach(function (w) { ids[w.metadata.id] = 1; });
  var added = [];
  LOOKS.forEach(function (raw) {
    if (ids[raw.metadata.id]) return;
    var v = R.check(raw);
    if (!v.ok) return;
    R.builtins.push(v.workflow);
    ids[raw.metadata.id] = 1;
    added.push(v.workflow);
  });
  PACKS.forEach(function (p) {
    if (!R.categories.some(function (c) { return c[0] === p.id; })) R.categories.push([p.id, p.label]);
    p.recipes = added.filter(function (w) { return w.metadata.category === p.id; }).map(function (w) { return w.metadata.id; });
  });

  var COVER = /^rcp-([a-z]+)-(\d{2})$/;
  /* What the recipes landing shows before the occasions (scripts/gen-media/recipes-landing.js writes it; the "after"
     pictures are made by scripts/gen-media/recipe-afters.js). All ids are built-in recipes in le-engine.js.
     - hero: the looks the hero film cycles through, each with the grade the landing draws over the film (CSS only).
     - signature: bold looks, each on its own cover photo from the bundled stock library.
     - moods: one travel photo in six looks; `photo` is an occasion cover. */
  var LANDING = {
    hero: [
      { recipe: 'golden-hour', label: 'Warm gold' },
      { recipe: 'teal-orange', label: 'Teal and orange' },
      { recipe: 'classic-bw', label: 'Black and white' },
      { recipe: 'instant-fade', label: 'Faded film' },
      { recipe: 'feed-pop', label: 'Vivid pop' }
    ],
    signature: ['amber-glow', 'teal-dream', 'autumn-ember', 'frost-light', 'noir', 'vintage-film', 'colour-fix', 'bleach-steel'],
    moodPhoto: 'rcp-travel-01',
    moods: [
      { id: 'warm', label: 'Warm', recipe: 'golden-hour', line: 'Sunset gold in the light, held highlights.' },
      { id: 'cool', label: 'Cool', recipe: 'frost-light', line: 'Icy blues with a warm glint.' },
      { id: 'airy', label: 'Bright and airy', recipe: 'pastel-dream', line: 'Light, soft and pastel.' },
      { id: 'moody', label: 'Moody', recipe: 'velvet-night', line: 'Deep blue dusk, darker frame.' },
      { id: 'mono', label: 'Black and white', recipe: 'noir', line: 'Hard light, deep blacks, grain.' },
      { id: 'film', label: 'Film', recipe: 'vintage-film', line: 'Faded colour and fine grain.' }
    ]
  };
  R.packs = {
    list: PACKS,
    landing: LANDING,
    ids: added.map(function (w) { return w.metadata.id; }),
    has: function (id) { return added.some(function (w) { return w.metadata.id === id; }); },
    isPack: function (cat) { return PACKS.some(function (p) { return p.id === cat; }); },
    /* Cover ids of the occasion photos map to fixed files; anything else is not ours. */
    isCover: function (id) { return COVER.test(String(id || '')); },
    coverUrl: function (id, root, after) {
      if (!COVER.test(String(id || ''))) return null;
      return (root || '') + 'assets/photos/pages/recipes/' + id + (after ? '-after' : '') + '.webp';
    }
  };
})();
