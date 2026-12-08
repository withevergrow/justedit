/* Trades and local services (round 6): the image plan for the trades-*.js templates (HVAC, roofing, barbers, plumbing,
   electrical, lawn care, cleaning, auto, pest control, painting, salons, locksmiths). Merged into scripts/stock-plan.json.
   Run: node scripts/stock-plan-trades.js            (idempotent: replaces the campaign-trades category and images)
   Then: node scripts/gen-stock.mjs gen --openai-only --cats campaign-trades --openai-max-calls 45 --openai-stop 5.00
   Every image is AI-generated for JustEdit with OpenAI GPT Image (gpt-image-2, medium quality). No real brands, logos,
   text, numbers on uniforms or recognisable people are requested, so the templates' own type sits on top.
   Named campaign-trades so the campaign helper ph('trades-01') resolves them (scripts/design-templates/_campaign-lib.js). */
'use strict';
const fs = require('fs');
const path = require('path');
const PLAN = path.join(__dirname, 'stock-plan.json');
const M = 'openai/gpt-image-2';

const CATS = [
  ['campaign-trades', 'Premium editorial advertising photography for a local trade or service business: cinematic light, rich but natural colour, clean uniforms and tools with no logos or text, real craftsmanship detail, shallow depth of field, a large calm area left empty for a headline.']
];

/* [id suffix, cat, aspect, prompt, alt, tags] */
const C = 'campaign-trades';
const IMG = [
  /* ---- HVAC ---- */
  ['trades-01', C, '2:3', 'A sleek modern outdoor air conditioner condenser unit beside a white modern house wall on a bright hot summer day, strong sun, deep blue sky, crisp shadows, low angle, lots of sky above.', 'Modern AC condenser beside a white house in summer sun', ['hvac', 'air conditioning', 'summer', 'ac']],
  ['trades-02', C, '2:3', 'Close-up of a technician\'s gloved hands adjusting a modern wall thermostat glowing soft warm orange in a cosy dark living room in winter, window with snowfall softly blurred behind.', 'Technician adjusting a glowing thermostat in winter', ['hvac', 'heating', 'furnace', 'winter', 'thermostat']],
  ['trades-03', C, '2:3', 'A confident HVAC technician in a clean navy work uniform with no logo standing beside a white service van at dusk, warm street light, calm, three-quarter view, van side completely blank.', 'HVAC technician beside a blank white service van at dusk', ['hvac', 'technician', 'van', 'emergency', '24/7']],
  ['trades-04', C, '1:1', 'Minimal premium product shot of a modern ductless mini split indoor unit mounted on a smooth warm plaster wall, soft cool breeze suggested by a sheer curtain moving, clean architectural light.', 'Ductless mini split on a warm plaster wall', ['hvac', 'mini split', 'cooling', 'install']],
  ['trades-05', C, '2:3', 'A bright modern storefront of a heating and cooling showroom at golden hour, large glass windows, warm interior light, empty sign band above the door, polished concrete sidewalk.', 'Heating and cooling showroom storefront at golden hour', ['hvac', 'new location', 'grand opening', 'storefront']],
  ['trades-06', C, '1:1', 'Abstract close-up of the metal fins of an air conditioner coil with soft frost and cool blue and silver light, shallow depth of field, graphic and clean.', 'Frosted air conditioner coil fins in cool light', ['hvac', 'cooling', 'texture', 'tune-up']],
  /* ---- Roofing ---- */
  ['trades-07', C, '2:3', 'A roofer in a harness and plain grey work shirt laying new dark architectural shingles on a steep roof, dramatic sunset sky behind, silhouetted edges, warm rim light.', 'Roofer laying shingles at sunset', ['roofing', 'roofer', 'shingles', 'new roof']],
  ['trades-08', C, '2:3', 'A beautiful modern house with a brand-new charcoal standing seam metal roof after a storm, dark dramatic clouds clearing to golden light, wet driveway reflections.', 'House with a new metal roof after a storm', ['roofing', 'storm damage', 'inspection', 'metal roof']],
  ['trades-09', C, '1:1', 'Top-down close-up of neat overlapping slate roof tiles with a few autumn leaves, rich texture, soft overcast light, deep grey and copper tones.', 'Slate roof tiles with autumn leaves', ['roofing', 'slate', 'texture', 'autumn', 'gutters']],
  ['trades-10', C, '2:3', 'A roofing crew of two in plain work wear carrying a ladder toward a suburban home at early morning, soft mist, warm low sun, seen from behind, no faces visible.', 'Roofing crew carrying a ladder at dawn', ['roofing', 'crew', 'team', 'veterans']],
  ['trades-11', C, '2:3', 'Clean copper gutter and downspout on a white brick house corner with a light dusting of first snow, crisp winter morning light, minimal composition.', 'Copper gutter on white brick with first snow', ['roofing', 'gutters', 'winter', 'prep']],
  /* ---- Barbers ---- */
  ['trades-12', C, '2:3', 'A luxurious barbershop interior with a vintage leather and chrome barber chair, dark green walls, brass mirrors, warm Edison bulbs, empty and inviting, moody cinematic light.', 'Luxury barbershop with a leather chair and brass mirrors', ['barber', 'barbershop', 'grand opening', 'interior']],
  ['trades-13', C, '2:3', 'Close-up of a barber\'s hands performing a precise skin fade with clippers on a man\'s neck and hairline, shallow depth of field, warm dark background, the client\'s face not visible.', 'Barber cutting a precise skin fade, close-up', ['barber', 'fade', 'haircut', 'craft']],
  ['trades-14', C, '1:1', 'Flat lay of premium barber tools on dark walnut wood: straight razor, brass comb, badger shaving brush, scissors and an unlabelled amber pomade jar, soft window light.', 'Barber tools on dark walnut', ['barber', 'tools', 'shave', 'gift card']],
  ['trades-15', C, '2:3', 'A father and young son sitting side by side in barber chairs both getting haircuts, seen from behind in a warm vintage barbershop, mirrors softly blurred, faces not shown clearly.', 'Father and son in barber chairs', ['barber', 'fathers day', 'family', 'kids']],
  ['trades-16', C, '2:3', 'A hot towel shave moment in a dim luxury barbershop, steam rising from a white towel in warm light, black and gold tones, cinematic, no face visible.', 'Hot towel shave with rising steam', ['barber', 'shave', 'hot towel', 'luxury', 'holiday']],
  ['trades-17', C, '2:3', 'The exterior of a classic barbershop at night with a glowing red white and blue barber pole, rain-wet pavement reflections, warm windows, blank sign board.', 'Barbershop at night with a glowing pole', ['barber', 'pole', 'night', 'black friday']],
  /* ---- Plumbing ---- */
  ['trades-18', C, '2:3', 'A modern matte black kitchen faucet with a single drop of water falling in slow motion, dark marble background, dramatic studio light, lots of negative space.', 'Black faucet with a falling drop on marble', ['plumbing', 'faucet', 'drop', 'leak']],
  ['trades-19', C, '2:3', 'A plumber in a plain charcoal uniform kneeling under a bright white kitchen sink fitting a new pipe, warm home light, focused hands, tidy toolbox, face turned away.', 'Plumber fitting a pipe under a sink', ['plumbing', 'plumber', 'repair', 'first visit']],
  ['trades-20', C, '1:1', 'Polished copper pipes and brass fittings arranged in a graphic composition against a deep teal wall, crisp studio light, premium industrial still life.', 'Copper pipes and brass fittings on teal', ['plumbing', 'pipes', 'copper', 'new location']],
  ['trades-21', C, '2:3', 'Frost covered outdoor copper water pipe and brass spigot on a stone wall in deep winter, icicles, blue cold morning light, sharp detail.', 'Frozen spigot with icicles in winter', ['plumbing', 'frozen pipes', 'winter', 'holiday']],
  /* ---- Electrical ---- */
  ['trades-22', C, '2:3', 'A beautiful two storey house at blue hour wrapped in elegant warm white holiday string lights along the roofline and trees, light snow on the ground, magical but tasteful.', 'House with warm white holiday lights at blue hour', ['electrician', 'holiday lights', 'christmas', 'install']],
  ['trades-23', C, '2:3', 'A sleek wall-mounted EV charger on a clean modern garage wall with a charging cable plugged into a dark electric car, cool blue accent light, minimal, no brand marks.', 'Wall EV charger plugged into an electric car', ['electrician', 'ev charger', 'install', 'electric car']],
  ['trades-24', C, '1:1', 'An electrician\'s hands in insulated gloves testing a neat modern breaker panel with a voltage tester, crisp light, tidy colour coded wiring, no labels readable.', 'Electrician testing a neat breaker panel', ['electrician', 'panel', 'safety', 'service area']],
  /* ---- Lawn and landscaping ---- */
  ['trades-25', C, '2:3', 'A perfectly striped green lawn in front of an elegant home in fresh spring morning light, blooming tulips in borders, dew sparkle, wide angle from low.', 'Striped green lawn and tulips in spring', ['lawn care', 'landscaping', 'spring', 'cleanup']],
  ['trades-26', C, '2:3', 'A landscaper in plain olive work wear raking golden autumn leaves on a lawn under a big maple tree, backlit warm afternoon sun, leaves in the air, face turned away.', 'Landscaper raking autumn leaves in warm light', ['lawn care', 'fall', 'leaves', 'cleanup']],
  ['trades-27', C, '1:1', 'A modern backyard with clean stone pavers, manicured hedges and a lit fire pit at dusk, string lights above, premium outdoor living, no people.', 'Modern backyard with pavers and fire pit at dusk', ['landscaping', 'patio', 'memorial day', 'summer']],
  /* ---- Cleaning ---- */
  ['trades-28', C, '2:3', 'A spotless bright minimal living room with sunlight streaming through big windows, crisp white sofa, fresh flowers, gleaming wood floor, airy and calm, no people.', 'Spotless sunlit living room', ['cleaning', 'house cleaning', 'spring cleaning', 'fresh']],
  ['trades-29', C, '1:1', 'A neat caddy of unlabelled amber and white cleaning bottles, a folded microfibre cloth and fresh eucalyptus on a white marble counter, soft morning light.', 'Cleaning caddy with eucalyptus on marble', ['cleaning', 'supplies', 'eco', 'new year']],
  ['trades-30', C, '2:3', 'An empty freshly cleaned apartment with moving boxes stacked by the door, bright hardwood floors, keys on the window sill, hopeful morning light.', 'Empty clean apartment with moving boxes', ['cleaning', 'move out', 'moving', 'deep clean']],
  /* ---- Auto ---- */
  ['trades-31', C, '2:3', 'A dark luxury car on a lift in an immaculate modern auto workshop with glossy epoxy floor and cool white LED light bars, cinematic, no brand badges visible.', 'Car on a lift in an immaculate workshop', ['auto repair', 'garage', 'mechanic', 'grand opening']],
  ['trades-32', C, '1:1', 'Close-up of golden motor oil pouring in a smooth ribbon against a black background, crisp studio light, glossy and premium.', 'Golden motor oil pouring on black', ['auto repair', 'oil change', 'service', 'deal']],
  ['trades-33', C, '2:3', 'A new winter tyre with deep tread standing on fresh snow, soft snowfall, cool blue evening light, dramatic product shot, no brand lettering.', 'Winter tyre standing on fresh snow', ['auto repair', 'winter tires', 'tyre', 'season']],
  /* ---- Pest control ---- */
  ['trades-34', C, '2:3', 'A peaceful family backyard at summer dusk with glowing lanterns, a dining table set for dinner and soft green lawn, calm and bug free feeling, no people.', 'Backyard dinner table at summer dusk', ['pest control', 'mosquito', 'summer', 'backyard']],
  ['trades-35', C, '1:1', 'A pest control technician in a plain light grey uniform inspecting a home foundation with a flashlight, clean suburban setting, morning light, face turned away.', 'Pest control technician inspecting a foundation', ['pest control', 'inspection', 'technician', 'new customer']],
  /* ---- Painting ---- */
  ['trades-36', C, '2:3', 'A painter on a ladder rolling a rich deep navy paint onto a craftsman house exterior on a sunny summer day, crisp white trim, blue sky, seen from behind.', 'Painter rolling navy paint on a house exterior', ['painting', 'exterior', 'summer', 'fourth of july']],
  ['trades-37', C, '1:1', 'Open paint tins in warm terracotta, sage and cream with a clean wet brush resting across one, on a drop cloth, soft studio light, premium still life, no labels.', 'Open paint tins in terracotta, sage and cream', ['painting', 'colour', 'interior', 'new location']],
  /* ---- Salons ---- */
  ['trades-38', C, '2:3', 'A chic hair salon styling station with a round lit mirror, blush pink velvet chair, fresh roses and gold accents, soft glowing light, empty and elegant.', 'Chic salon station with pink velvet chair and roses', ['salon', 'hair', 'valentines', 'beauty']],
  ['trades-39', C, '2:3', 'Close-up of a manicurist painting a client\'s nails a soft rose colour, elegant hands, a bouquet of peonies softly blurred behind, warm luxurious light.', 'Manicure in soft rose with peonies behind', ['salon', 'nails', 'mothers day', 'gift']],
  /* ---- Locksmith and garage doors ---- */
  ['trades-40', C, '2:3', 'A brand-new modern black and timber garage door and front door with brass hardware on a contemporary home at dusk, warm porch light, clean driveway, no people.', 'Modern garage door and front door at dusk', ['locksmith', 'garage door', 'doors', 'grand opening']]
];

const plan = JSON.parse(fs.readFileSync(PLAN, 'utf8'));
const catIds = CATS.map((c) => c[0]);
plan.categories = plan.categories.filter((c) => catIds.indexOf(c.slug) < 0)
  .concat(CATS.map(([slug, style]) => ({ slug, style, count: IMG.filter((x) => x[1] === slug).length, byModel: { O: IMG.filter((x) => x[1] === slug).length } })));
plan.images = plan.images.filter((im) => catIds.indexOf(im.cat) < 0).concat(IMG.map(([id, cat, aspect, prompt, alt, tags]) => ({
  id: 'campaign-' + id, cat, model: M, aspect, prompt, alt, tags: tags.concat(['campaign', 'trades', 'local business'])
})));
fs.writeFileSync(PLAN, JSON.stringify(plan, null, 1) + '\n');
console.log('trades images planned: ' + IMG.length);
module.exports = { CATS: catIds, IMG };
