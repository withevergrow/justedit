/* Campaign posters (round 5): the image plan for the "Campaign posters" templates, merged into scripts/stock-plan.json.
   Run: node scripts/stock-plan-campaign.js            (idempotent: replaces the campaign-* categories and images)
   Then: node scripts/gen-stock.mjs gen --openai-only --cats <campaign cats> --openai-max-calls 120 --openai-stop 9.00
   Every image is AI-generated for JustEdit with OpenAI GPT Image (gpt-image-2, medium quality). No real brands, logos,
   text or recognisable people are requested; packaging is blank so the templates' own type sits on top. */
'use strict';
const fs = require('fs');
const path = require('path');
const PLAN = path.join(__dirname, 'stock-plan.json');
const M = 'openai/gpt-image-2';

const CATS = [
  ['campaign-sport', 'Sportswear and sneaker campaign photography for a social poster: dynamic, crisp daylight, fast shutter, saturated but natural colour, a large calm area for a giant headline.'],
  ['campaign-beauty', 'Modern skincare advertising photography for social media: bright soft daylight, dewy textures, minimal set, blank unlabelled packaging, generous negative space for type.'],
  ['campaign-drinks', 'Beverage advertising photography: blank unlabelled cans and bottles, cold condensation droplets, vivid colour, crisp product light, room for a headline.'],
  ['campaign-snacks', 'Snack and food brand advertising photography: playful bright colour, crisp studio light, blank unlabelled wrappers, clean composition with room for type.'],
  ['campaign-tech', 'Minimal premium technology product photography: seamless studio sweep, soft gradient light, precise reflections, the product small in a large empty frame, no screens showing content.'],
  ['campaign-people', 'Contemporary lifestyle and streetwear campaign photography: candid confident people, natural skin texture, relaxed hands, clean simple background that separates the subject well.'],
  ['campaign-sky', 'Background plate for an advertising poster, no people, no objects unless described.']
];

/* [id suffix, cat, aspect, prompt, alt, tags] */
const IMG = [
  /* ---- sport ---- */
  ['sport-01', 'campaign-sport', '2:3', 'A woman runner mid-stride on an empty sunlit city street at dawn, side view, long shadows, wearing a lime running top and black shorts, photographed from low angle.', 'Runner mid-stride on an empty sunlit street at dawn', ['run', 'runner', 'street', 'dawn', 'sport']],
  ['sport-02', 'campaign-sport', '2:3', 'A young man jumping high against a clear blue sky, arms raised, white t-shirt and wide shorts, photographed from below, crisp midday sun.', 'Young man jumping high against a clear blue sky', ['jump', 'sky', 'energy', 'sport']],
  ['sport-03', 'campaign-sport', '1:1', 'A single chunky white and lime running sneaker floating at a slight angle against a soft blue sky with small clouds, no laces logo, studio-sharp product detail.', 'White and lime running sneaker floating in a blue sky', ['sneaker', 'shoe', 'sky', 'product']],
  ['sport-04', 'campaign-sport', '3:2', 'A pair of minimal off-white sneakers on a bright orange seamless studio floor with a hard shadow, top-down three-quarter view.', 'Off-white sneakers on a bright orange studio floor', ['sneaker', 'shoe', 'orange', 'product']],
  ['sport-05', 'campaign-sport', '2:3', 'A woman tennis player serving on a green hard court, full body, white tennis dress, ball tossed high, bright afternoon light, clean court lines.', 'Tennis player serving on a green hard court', ['tennis', 'court', 'serve', 'sport']],
  ['sport-06', 'campaign-sport', '3:2', 'Top-down view of a blue tennis court corner with white lines, a tennis ball and a racket lying on it, strong sunlight and crisp shadows, lots of empty court.', 'Tennis ball and racket on a blue court, top-down', ['tennis', 'court', 'flat lay', 'blue']],
  ['sport-07', 'campaign-sport', '2:3', 'A man sprinter in the starting blocks on a red running track, side view, focused, crisp stadium daylight, track lanes leading into the distance.', 'Sprinter in the starting blocks on a red track', ['sprint', 'track', 'athletics', 'start']],
  ['sport-08', 'campaign-sport', '2:3', 'A basketball player in a baggy jersey holding a basketball against an orange wall, low angle, confident expression, late-afternoon sun.', 'Basketball player holding a ball against an orange wall', ['basketball', 'street', 'orange', 'sport']],
  ['sport-09', 'campaign-sport', '2:3', 'A woman doing a deep lunge stretch on a rooftop at sunrise, wearing a sage green training set, city skyline soft in the distance.', 'Woman stretching on a rooftop at sunrise', ['stretch', 'training', 'rooftop', 'fitness']],
  ['sport-10', 'campaign-sport', '1:1', 'Close-up of running shoes and legs of a runner splashing through a shallow puddle on asphalt, droplets frozen in motion, backlit.', 'Running shoes splashing through a puddle', ['run', 'splash', 'shoes', 'rain']],
  ['sport-11', 'campaign-sport', '2:3', 'A skateboarder in an oversized hoodie mid-ollie against a pale concrete wall, full body, sharp midday light.', 'Skateboarder mid-ollie against a pale wall', ['skate', 'street', 'jump', 'streetwear']],
  ['sport-12', 'campaign-sport', '3:2', 'A rolled-up lime green yoga mat and a black foam roller on a light wood floor, soft window light, minimal, lots of empty space.', 'Lime yoga mat and foam roller on a wood floor', ['yoga', 'mat', 'fitness', 'product']],
  ['sport-13', 'campaign-sport', '2:3', 'A woman boxer wrapping her hands in a sunlit gym, half body, determined look, warm light, soft background.', 'Boxer wrapping her hands in a sunlit gym', ['boxing', 'gym', 'training', 'fitness']],
  ['sport-14', 'campaign-sport', '2:3', 'A cyclist in a bright yellow jersey riding up an empty mountain road, viewed from the front at a distance, big blue sky above.', 'Cyclist climbing an empty mountain road', ['cycling', 'bike', 'mountain', 'sport']],
  ['sport-15', 'campaign-sport', '2:3', 'An older man in his sixties jogging along a seaside promenade in the morning, relaxed smile, grey training top, soft sea light.', 'Older man jogging along a seaside promenade', ['run', 'jog', 'senior', 'sea']],
  ['sport-16', 'campaign-sport', '1:1', 'A single high-top sneaker in pastel lilac and cream, standing on a pale yellow seamless background, crisp product light, soft shadow.', 'Lilac and cream high-top sneaker on yellow', ['sneaker', 'shoe', 'pastel', 'product']],
  /* ---- beauty ---- */
  ['beauty-01', 'campaign-beauty', '2:3', 'A hand holding up a blank white pump bottle of serum against a bright blue sky with soft white clouds, the bottle centred, natural nails.', 'Hand holding a blank serum bottle against a blue sky', ['skincare', 'serum', 'hand', 'sky']],
  ['beauty-02', 'campaign-beauty', '2:3', 'A hand holding a blank soft-touch peach sunscreen tube against a grainy pale blue sky, the tube upright, warm sunlight on the skin.', 'Hand holding a blank sunscreen tube against the sky', ['sunscreen', 'spf', 'hand', 'sky']],
  ['beauty-03', 'campaign-beauty', '3:2', 'Top-down flat lay on a green tennis court with white lines: a blank white spray bottle, a tennis ball, sunglasses and a folded white towel, hard summer shadows.', 'Spray bottle, tennis ball and sunglasses on a tennis court', ['skincare', 'tennis', 'flat lay', 'summer']],
  ['beauty-04', 'campaign-beauty', '1:1', 'A blank frosted glass jar of face cream with its lid off, on wet pale pink stone with water droplets, soft daylight.', 'Open frosted cream jar on wet pink stone', ['cream', 'jar', 'skincare', 'pink']],
  ['beauty-05', 'campaign-beauty', '2:3', 'Close-up portrait of a woman with glowing dewy skin and freckles, eyes closed, face tilted to the sun, against a soft blue sky.', 'Woman with dewy skin tilting her face to the sun', ['skin', 'glow', 'portrait', 'beauty']],
  ['beauty-06', 'campaign-beauty', '1:1', 'Three blank amber dropper bottles in a row on a sand-coloured plinth with a sharp palm-leaf shadow, warm late sun.', 'Three amber dropper bottles with palm shadows', ['serum', 'dropper', 'shadow', 'skincare']],
  ['beauty-07', 'campaign-beauty', '2:3', 'A man with short curly hair applying moisturiser to his cheek, bright bathroom light, white towel on shoulder, natural skin texture.', 'Man applying moisturiser in bright light', ['men', 'moisturiser', 'skincare', 'routine']],
  ['beauty-08', 'campaign-beauty', '1:1', 'A thick swatch of pale pink gel cream smeared on clear glass, macro, backlit, soft bokeh.', 'Swatch of pink gel cream on glass, macro', ['texture', 'cream', 'swatch', 'macro']],
  ['beauty-09', 'campaign-beauty', '3:2', 'A blank lipstick and a blank compact on a glossy cherry red surface with reflections, hard light, editorial.', 'Lipstick and compact on a glossy red surface', ['makeup', 'lipstick', 'red', 'beauty']],
  ['beauty-10', 'campaign-beauty', '2:3', 'A blank tall white bottle of body lotion standing in shallow turquoise pool water, sunlight caustics around it.', 'Lotion bottle standing in sunlit pool water', ['bodycare', 'pool', 'summer', 'water']],
  ['beauty-11', 'campaign-beauty', '2:3', 'A smiling woman in her fifties with silver hair touching her cheek, soft cream background, natural skin texture, warm light.', 'Smiling woman with silver hair touching her cheek', ['skin', 'portrait', 'mature', 'beauty']],
  ['beauty-12', 'campaign-beauty', '1:1', 'A blank lilac squeeze tube lying on crushed ice with mint leaves, top-down, fresh cool light.', 'Lilac tube on crushed ice with mint', ['tube', 'ice', 'fresh', 'skincare']],
  /* ---- drinks ---- */
  ['drinks-01', 'campaign-drinks', '2:3', 'A blank matte coral aluminium soda can floating against a bright blue sky with puffy clouds, cold droplets, slight tilt.', 'Coral soda can floating in a blue sky', ['soda', 'can', 'sky', 'drink']],
  ['drinks-02', 'campaign-drinks', '2:3', 'A clear blank water bottle standing on a rock against a vast pale sky, bright and airy, the horizon low.', 'Clear water bottle on a rock under a wide sky', ['water', 'bottle', 'sky', 'pure']],
  ['drinks-03', 'campaign-drinks', '1:1', 'A blank lime green can surrounded by flying lime slices and splashes of sparkling water on a lime background.', 'Green can with flying lime slices and splashes', ['soda', 'lime', 'splash', 'can']],
  ['drinks-04', 'campaign-drinks', '1:1', 'Halved grapefruits, raspberries and a blank pink can arranged on a pink and orange colour-blocked surface, hard light.', 'Pink can with grapefruit and raspberries', ['soda', 'grapefruit', 'berry', 'colour block']],
  ['drinks-05', 'campaign-drinks', '3:2', 'Friends laughing at a picnic table in summer, raising blank coloured cans in a toast, golden-hour light, candid.', 'Friends raising cans in a toast at a summer picnic', ['friends', 'summer', 'toast', 'lifestyle']],
  ['drinks-06', 'campaign-drinks', '2:3', 'A tall glass of iced coffee with milk swirling into it, on a sunny café table, condensation, warm tones.', 'Iced coffee with swirling milk on a sunny table', ['coffee', 'iced', 'cafe', 'drink']],
  ['drinks-07', 'campaign-drinks', '1:1', 'A blank matte black energy drink can on wet black stone with electric blue rim light and droplets.', 'Black energy can on wet stone with blue rim light', ['energy', 'can', 'dark', 'drink']],
  ['drinks-08', 'campaign-drinks', '2:3', 'A woman drinking from a blank reusable steel water bottle after a run, sitting on stadium steps, bright morning light.', 'Woman drinking water on stadium steps after a run', ['water', 'bottle', 'run', 'hydrate']],
  ['drinks-09', 'campaign-drinks', '1:1', 'A glass of sparkling orange drink with ice and an orange wheel, bubbles rising, against a solid tangerine background.', 'Sparkling orange drink against tangerine', ['orange', 'sparkling', 'glass', 'drink']],
  ['drinks-10', 'campaign-drinks', '1:1', 'A blank kraft-paper coffee bag and a few roasted coffee beans on a cream background, soft shadow, minimal.', 'Kraft coffee bag with beans on cream', ['coffee', 'bag', 'beans', 'product']],
  /* ---- snacks ---- */
  ['snacks-01', 'campaign-snacks', '3:2', 'A blank magenta snack bar wrapper floating horizontally with almonds, cashews and raspberries floating around it on a magenta background.', 'Snack bar with floating nuts and berries on magenta', ['bar', 'nuts', 'berries', 'magenta']],
  ['snacks-02', 'campaign-snacks', '1:1', 'Crispy potato chips bursting out of a blank yellow bag on a lilac background, chips flying, hard light.', 'Chips bursting from a yellow bag on lilac', ['chips', 'crisps', 'snack', 'colour']],
  ['snacks-03', 'campaign-snacks', '1:1', 'A stack of three chunky chocolate chip cookies with one broken in half, crumbs, on a mint green background.', 'Stack of chocolate chip cookies on mint', ['cookies', 'chocolate', 'bakery', 'snack']],
  ['snacks-04', 'campaign-snacks', '3:2', 'Granola with yoghurt and fresh berries in a ceramic bowl, top-down on an orange table, spoon, morning light.', 'Granola bowl with yoghurt and berries, top-down', ['granola', 'breakfast', 'berries', 'healthy']],
  ['snacks-05', 'campaign-snacks', '1:1', 'Mixed nuts, dried apricots and dark chocolate pieces scattered on a pale yellow background, top-down, crisp shadows.', 'Nuts, apricots and chocolate pieces on yellow', ['nuts', 'trail mix', 'snack', 'healthy']],
  ['snacks-06', 'campaign-snacks', '2:3', 'A person holding a large glossy glazed doughnut with pink icing and sprinkles up to the camera, bright pastel background.', 'Hand holding a pink glazed doughnut', ['doughnut', 'sweet', 'pink', 'treat']],
  ['snacks-07', 'campaign-snacks', '1:1', 'A juicy smash burger with melted cheese on a paper wrapper against a bright red background, hard flash light.', 'Smash burger with melted cheese on red', ['burger', 'fast food', 'red', 'food']],
  ['snacks-08', 'campaign-snacks', '1:1', 'A scoop of pistachio ice cream in a cone tilted against a soft pink background, slight melt, crisp light.', 'Pistachio ice cream cone on pink', ['ice cream', 'summer', 'dessert', 'pink']],
  ['snacks-09', 'campaign-snacks', '3:2', 'Fresh strawberries, blueberries and raspberries tumbling through the air against a deep blue background.', 'Berries and snack packs tumbling on deep blue', ['berries', 'fruit', 'snack', 'packs']],
  ['snacks-10', 'campaign-snacks', '1:1', 'A slice of pizza being pulled from the pie with a long cheese stretch, top-down on a green checked cloth.', 'Pizza with snack bags on a green checked cloth', ['pizza', 'snacks', 'food', 'party']],
  /* ---- tech (tech-08 and tech-10 came back as product stills; their alt text says what they show) ---- */
  ['tech-01', 'campaign-tech', '1:1', 'A pair of minimal white wireless earbuds and their open rounded charging case on a pale grey seamless sweep, soft top light.', 'White wireless earbuds and case on pale grey', ['earbuds', 'audio', 'minimal', 'tech']],
  ['tech-02', 'campaign-tech', '2:3', 'A minimal round smartwatch with a dark blank face and a sage silicone strap standing on a white plinth, soft gradient light.', 'Minimal smartwatch on a white plinth', ['watch', 'wearable', 'minimal', 'tech']],
  ['tech-03', 'campaign-tech', '3:2', 'A slim aluminium laptop half open on a deep navy seamless background, the screen dark, a single soft rim light along the edge.', 'Slim laptop half open on navy', ['laptop', 'computer', 'dark', 'tech']],
  ['tech-04', 'campaign-tech', '1:1', 'A cylindrical fabric smart speaker in warm terracotta on a matching terracotta seamless background, soft shadow.', 'Terracotta smart speaker on matching background', ['speaker', 'audio', 'home', 'tech']],
  ['tech-05', 'campaign-tech', '1:1', 'Over-ear headphones in soft cream with brushed metal arms, floating at an angle against a pale lilac gradient.', 'Cream headphones floating on lilac', ['headphones', 'audio', 'pastel', 'tech']],
  ['tech-06', 'campaign-tech', '2:3', 'A thin smartphone-like glass slab standing upright, its screen dark, on a black reflective floor with a single blue light streak behind.', 'Dark glass phone on a reflective black floor', ['phone', 'device', 'dark', 'tech']],
  ['tech-07', 'campaign-tech', '3:2', 'A tidy modern desk with a plain monitor showing a soft gradient, a keyboard, a plant and a coffee cup, morning light, minimal startup office.', 'Tidy modern desk with monitor and plant', ['desk', 'workspace', 'startup', 'office']],
  ['tech-08', 'campaign-tech', '3:2', 'A small founding team of three people laughing around a laptop in a bright loft office, candid, natural light.', 'Small matte black device on a soft grey sweep', ['device', 'gadget', 'minimal', 'tech']],
  ['tech-09', 'campaign-tech', '1:1', 'A compact handheld game console-like device in bright orange, buttons blank, on a pale blue background, playful product light.', 'Bright orange handheld device on pale blue', ['gadget', 'game', 'playful', 'tech']],
  ['tech-10', 'campaign-tech', '2:3', 'A woman with headphones around her neck working on a laptop at a window seat, city view, warm afternoon, focused smile.', 'Black over-ear headphones on a grey gradient', ['headphones', 'audio', 'minimal', 'tech']],
  /* ---- people ---- */
  ['people-01', 'campaign-people', '2:3', 'A young woman creator sitting sideways in a curved retro armchair, sneakers up, looking at the camera, plain warm grey studio wall, full body.', 'Young woman sitting sideways in a retro armchair', ['creator', 'chair', 'studio', 'portrait']],
  ['people-02', 'campaign-people', '2:3', 'A young man in an oversized cream hoodie and cargo trousers standing confidently, full body, against a plain light grey studio wall.', 'Young man in an oversized hoodie, full body, grey studio', ['streetwear', 'hoodie', 'fashion', 'studio']],
  ['people-03', 'campaign-people', '2:3', 'Fashion editorial: an adult woman wearing a tailored bright red trouser suit and white sneakers, standing relaxed against a plain pale blue studio wall, full length, crisp daylight.', 'Woman in a red suit against a pale blue wall', ['fashion', 'suit', 'red', 'confident']],
  ['people-04', 'campaign-people', '2:3', 'A smiling man in his thirties with a beard, wearing a denim jacket, half body, laughing, against a plain sunny yellow background.', 'Laughing man in a denim jacket on yellow', ['portrait', 'denim', 'happy', 'yellow']],
  ['people-05', 'campaign-people', '2:3', 'A woman in a summer dress spinning with arms open on a beach dune under a big blue sky, hair moving, full body, from a slight low angle.', 'Woman spinning on a dune under a blue sky', ['summer', 'beach', 'joy', 'sky']],
  ['people-06', 'campaign-people', '2:3', 'Two friends in matching tracksuits posing back to back against a plain concrete wall, streetwear, full body, crisp light.', 'Two friends in tracksuits posing back to back', ['streetwear', 'friends', 'tracksuit', 'fashion']],
  ['people-07', 'campaign-people', '2:3', 'A woman with curly hair holding a phone and smiling at it, sitting cross-legged on a plain studio floor, soft pastel pink backdrop.', 'Woman smiling at her phone on a pink backdrop', ['creator', 'phone', 'social', 'pink']],
  ['people-08', 'campaign-people', '2:3', 'A man in a wheelchair in a sporty jacket laughing on a sunny city plaza, half body, candid, bright daylight.', 'Man in a wheelchair laughing on a sunny plaza', ['portrait', 'city', 'happy', 'inclusive']],
  ['people-09', 'campaign-people', '2:3', 'A model in a black puffer jacket and beanie standing against a plain orange studio wall, three-quarter body, serious look.', 'Model in a black puffer jacket on orange', ['streetwear', 'puffer', 'winter', 'fashion']],
  ['people-10', 'campaign-people', '2:3', 'A young woman with a shaved head wearing a white tank top, arms crossed, confident, against a plain deep green background, half body.', 'Confident woman in a white tank top on deep green', ['portrait', 'confident', 'minimal', 'fashion']],
  ['people-11', 'campaign-people', '2:3', 'A teenage boy mid-laugh jumping with a basketball in front of a plain light blue wall, full body, sharp.', 'Teenager jumping with a basketball', ['youth', 'jump', 'basketball', 'energy']],
  ['people-12', 'campaign-people', '2:3', 'A woman in festive gold sequin top holding a small wrapped gift box, smiling, plain deep red background, half body, warm light.', 'Woman in a gold sequin top holding a gift', ['festive', 'gift', 'party', 'sale']],
  ['people-13', 'campaign-people', '2:3', 'A woman shopper holding several colourful paper shopping bags, walking toward the camera on a bright street, mid-stride, happy.', 'Shopper walking with colourful bags', ['shopping', 'sale', 'bags', 'city']],
  ['people-14', 'campaign-people', '2:3', 'A man podcaster sitting in a tall studio chair with headphones, leaning forward, plain dark blue backdrop, three-quarter body.', 'Podcaster in a studio chair with headphones', ['creator', 'podcast', 'studio', 'chair']],
  /* ---- sky and plates ---- */
  ['sky-01', 'campaign-sky', '2:3', 'Bright blue sky with soft puffy white clouds, slight film grain, nothing else.', 'Bright blue sky with puffy clouds', ['sky', 'clouds', 'blue', 'background']],
  ['sky-02', 'campaign-sky', '2:3', 'Pale grainy blue sky fading to warm white near the bottom, very soft wispy clouds, analogue film look.', 'Pale grainy sky fading to white', ['sky', 'grain', 'film', 'background']],
  ['sky-03', 'campaign-sky', '3:2', 'A wide sunset sky in peach, pink and lilac bands with a few thin clouds, calm and smooth.', 'Sunset sky in peach, pink and lilac', ['sunset', 'sky', 'pastel', 'background']],
  ['sky-04', 'campaign-sky', '3:2', 'A long tunnel made of stacked plain cardboard shipping boxes, warm light at the end, symmetrical, empty.', 'Tunnel made of stacked cardboard boxes', ['boxes', 'delivery', 'tunnel', 'sale']],
  ['sky-05', 'campaign-sky', '2:3', 'Deep night sky with soft glowing gold bokeh lights and a few sparkles, festive, dark navy.', 'Night sky with gold bokeh lights', ['festive', 'night', 'bokeh', 'background']],
  ['sky-06', 'campaign-sky', '1:1', 'Smooth turquoise pool water surface with sunlight caustic patterns, top-down, no objects.', 'Turquoise pool water with caustics', ['water', 'pool', 'summer', 'texture']],
  ['sky-07', 'campaign-sky', '3:2', 'Rolling green hills under a clear morning sky, soft haze, a lot of sky, peaceful, no buildings.', 'Rolling green hills under a clear sky', ['nature', 'hills', 'fresh', 'landscape']],
  ['sky-08', 'campaign-sky', '1:1', 'Crumpled white paper texture in soft side light, close-up, neutral.', 'Crumpled white paper texture', ['paper', 'texture', 'grunge', 'background']]
];

const plan = JSON.parse(fs.readFileSync(PLAN, 'utf8'));
const catIds = CATS.map((c) => c[0]);
plan.categories = plan.categories.filter((c) => catIds.indexOf(c.slug) < 0)
  .concat(CATS.map(([slug, style]) => ({ slug, style, count: IMG.filter((x) => x[1] === slug).length, byModel: { O: IMG.filter((x) => x[1] === slug).length } })));
plan.images = plan.images.filter((im) => catIds.indexOf(im.cat) < 0).concat(IMG.map(([id, cat, aspect, prompt, alt, tags]) => ({
  id: 'campaign-' + id, cat, model: M, aspect, prompt, alt, tags: tags.concat(['campaign'])
})));
/* OpenAI's published GPT Image 2 token rates (USD per million): text input 5, image input 8, image output 30.
   Medium 1024 x 1536 is about $0.041; the estimate keeps a margin for the in-flight check. */
const m = plan.models[M];
m.estimate = 0.06;
m.pricing = { input_per_million: 5, image_input_per_million: 8, output_per_million: 30 };
m.params = Object.assign({}, m.params, { quality: 'medium', output_format: 'jpeg', output_compression: 92, moderation: 'auto' });
m.use = 'Campaign posters (round 5): product shots, people in action, flat lays, skies';
fs.writeFileSync(PLAN, JSON.stringify(plan, null, 1) + '\n');
console.log('campaign images planned: ' + IMG.length + ', estimate $' + (IMG.length * m.estimate).toFixed(2) + ' (cap), about $' + (IMG.length * 0.041).toFixed(2) + ' at the published medium rate');
module.exports = { CATS: catIds };
