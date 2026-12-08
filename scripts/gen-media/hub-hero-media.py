"""Stills for the /photo/ and /pdf/ showcase heroes -> assets/photos/pages/hub/hero/.

python scripts/gen-media/hub-hero-media.py <cut-dir>

<cut-dir> holds the cut-outs made with JustEdit's own remover (scripts/gen-media/cut.js, model u2net_human_seg-int8):
  couple-d.png  rcp-wedding-02.webp cut, then defringe.py --islands 0.02 --erode 1
  biz.png       rcp-corporate-02.webp cut
Sources are the recipe photos already in the repo (Pexels, credited in assets/photos/pages/credits.json).
"""
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REC = os.path.join(ROOT, 'assets', 'photos', 'pages', 'recipes')
OUT = os.path.join(ROOT, 'assets', 'photos', 'pages', 'hub', 'hero')
cut = sys.argv[1] if len(sys.argv) > 1 else None  # without it, only the fan cards are made
os.makedirs(OUT, exist_ok=True)


def save(im, name, w, q=76, avif=False, alpha=False):
    im = im.copy()
    if im.width > w:
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    if not alpha:
        im = im.convert('RGB')
    p = os.path.join(OUT, name)
    im.save(p + '.webp', 'WEBP', quality=q, method=6)
    if avif:
        im.save(p + '.avif', 'AVIF', quality=max(40, q - 26), speed=4)
    print(name, im.size, os.path.getsize(p + '.webp') // 1024, 'KB')




def card(name, src, fy=0.5):
    # A 4:5 card for the fan: crop round the given height (0 top, 1 bottom), 400 px wide.
    im = Image.open(os.path.join(REC, src)).convert('RGB')
    h = round(im.width * 5 / 4)
    if h > im.height:
        w = round(im.height * 4 / 5); x = (im.width - w) // 2; im = im.crop((x, 0, x + w, im.height))
    else:
        y = round((im.height - h) * fy); im = im.crop((0, y, im.width, y + h))
    save(im, name, 400, q=74)


# Fan cards beside the before/after: recipe covers as JustEdit renders them.
card('card-party', 'rcp-party-02-after.webp', 0.3)
card('card-lake', 'rcp-travel-02-after.webp', 0.6)
card('card-wedding', 'rcp-wedding-03-after.webp', 0.2)
card('card-family', 'rcp-family-02-after.webp', 0.5)
if cut is None:
    sys.exit(0)

# Before / after: the lake photo and six recipe looks rendered by the engine (same 3:2 frame).
save(Image.open(os.path.join(REC, 'rcp-travel-01.webp')).resize((1200, 800), Image.LANCZOS), 'photo-before', 880, avif=True)
for look in ['warm', 'film', 'cool', 'mono', 'moody', 'airy']:
    save(Image.open(os.path.join(REC, 'mood-%s-after.webp' % look)), 'photo-look-' + look, 880, avif=look == 'warm')

# Background removal: the wedding photo and its cut-out, same crop and size so they line up exactly.
src = Image.open(os.path.join(REC, 'rcp-wedding-02.webp')).convert('RGB')
cc = Image.open(os.path.join(cut, 'couple-d.png')).convert('RGBA').resize(src.size, Image.LANCZOS)
box = (0, 0, src.width, round(src.width * 4 / 3)) if src.width * 4 / 3 <= src.height else (0, 0, src.width, src.height)
save(src.crop(box), 'photo-couple', 480, q=74)
save(cc.crop(box), 'photo-couple-cut', 480, q=80, alpha=True)

# The PDF hero's person: trimmed to the figure, cropped at the waist.
b = Image.open(os.path.join(cut, 'biz.png')).convert('RGBA')
b = b.crop(b.getbbox())
b = b.crop((0, 0, b.width, round(b.height * 0.86)))
save(b, 'pdf-person', 520, q=80, alpha=True)
