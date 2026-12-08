"""Card pictures for feature pages, cut from each page's social preview.

    python scripts/gen-media/page-thumbs.py

assets/photos/pages/og/<slug>.jpg (1200x630) carries the page title on its left half and a product picture on its right.
The right part is cropped (no baked-in words) and saved as assets/photos/pages/thumb/<slug>.webp, 480x300. Hub pages and
the search window show these on their cards (scripts/build-pages.js, assets/js/app.js). Re-run after new previews.
"""
import glob
import os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
SRC = os.path.join(ROOT, 'assets', 'photos', 'pages', 'og')
OUT = os.path.join(ROOT, 'assets', 'photos', 'pages', 'thumb')
os.makedirs(OUT, exist_ok=True)
total = 0
files = sorted(glob.glob(os.path.join(SRC, '*.jpg')))
for f in files:
    im = Image.open(f).convert('RGB')
    w, h = im.size
    # The right 40% of the frame (long titles reach past the middle), 16:10, centred vertically.
    x0 = int(w * 0.60)
    cw = w - x0
    ch = int(cw * 10 / 16)
    y0 = max(0, (h - ch) // 2)
    im = im.crop((x0, y0, x0 + cw, y0 + ch)).resize((480, 300), Image.LANCZOS)
    out = os.path.join(OUT, os.path.splitext(os.path.basename(f))[0] + '.webp')
    im.save(out, 'WEBP', quality=70, method=6)
    total += os.path.getsize(out)
print(len(files), 'thumbs,', total // 1024, 'KB')
