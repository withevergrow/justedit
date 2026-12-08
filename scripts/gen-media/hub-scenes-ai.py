# The section scenes of the /photo/, /pdf/ and /tools/ tops, from generated and stock pictures:
#   OpenAI gpt-image-2 renders made by  OA_MODEL=gpt-image-2 node scripts/gen-media/oa-gen.mjs scripts/gen-media/hub-scenes-ai.json
#   (prompts, model and date recorded there; renders land in .benchtmp/oa-hub/, not committed), and one Pixabay photo
#   fetched with px-fetch.py into .benchtmp/px-full/. This writes assets/photos/pages/hub/scenes/<name>-{1536,960}.webp
#   (+ .avif for the two hero scenes). python scripts/gen-media/hub-scenes-ai.py
import os
from PIL import Image
OUT = 'assets/photos/pages/hub/scenes'
SRC = {
    'meadow-day': '.benchtmp/oa-hub/ai-meadow-day.png', 'meadow-dusk': '.benchtmp/oa-hub/ai-meadow-dusk.png',
    'riso-day': '.benchtmp/oa-hub/ai-riso-day.png', 'riso-night': '.benchtmp/oa-hub/ai-riso-night.png',
    'clouds-day': '.benchtmp/oa-hub/ai-clouds-day.png', 'clouds-dusk': '.benchtmp/oa-hub/ai-clouds-dusk.png',
    'golden': '.benchtmp/oa-hub/ai-golden.png',
    # the blossom branches are cut out and touched up separately: blossom-cut.js, then blossom-touchup.py
    'dreamy': '.benchtmp/px-full/px-cosmos.jpg',
}
AVIF = {'meadow-day', 'meadow-dusk', 'riso-day', 'riso-night'}
os.makedirs(OUT, exist_ok=True)
for name, src in SRC.items():
    im = Image.open(src).convert('RGB')
    for w in (1536, 960):
        if im.size[0] < w and w != 960:
            w = im.size[0]
        x = im.resize((w, round(im.size[1] * w / im.size[0])), Image.LANCZOS)
        tag = 1536 if w > 960 else 960
        p = os.path.join(OUT, '%s-%d.webp' % (name, tag))
        x.save(p, 'WEBP', quality=(66 if name in AVIF else 78) if tag > 960 else (64 if name in AVIF else 74), method=6)
        if name in AVIF:
            x.save(os.path.join(OUT, '%s-%d.avif' % (name, tag)), 'AVIF', quality=40)
        print(name, tag, x.size, os.path.getsize(p))
