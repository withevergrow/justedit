# Resize and encode WebP, alpha kept.
# python scripts/gen-media/webp.py in out.webp [--max 480] [--q 78] [--trim] [--crop x,y,w,h] [--kb 70] [--minq 62]
# --kb: lower quality (down to --minq), then shrink 6% at a time, until the file is at most that many KB.
import argparse, io, os
from PIL import Image
a = argparse.ArgumentParser(); a.add_argument('src'); a.add_argument('out'); a.add_argument('--max', type=int, default=0)
a.add_argument('--q', type=int, default=78); a.add_argument('--crop'); a.add_argument('--trim', action='store_true')
a.add_argument('--kb', type=float, default=0); a.add_argument('--minq', type=int, default=62)
o = a.parse_args()
im = Image.open(o.src)
im = im.convert('RGBA') if (im.mode in ('RGBA', 'LA') or 'transparency' in im.info) else im.convert('RGB')
if o.trim and im.mode == 'RGBA':
    bb = im.getchannel('A').point(lambda v: 255 if v > 16 else 0).getbbox(); im = im.crop(bb) if bb else im
if o.crop:
    x, y, w, h = map(int, o.crop.split(',')); im = im.crop((x, y, x + w, y + h))
if o.max and max(im.size) > o.max: im.thumbnail((o.max, o.max), Image.LANCZOS)
def enc(img, q):
    b = io.BytesIO(); img.save(b, 'WEBP', quality=q, method=6, alpha_quality=80); return b.getvalue()
q, data = o.q, enc(im, o.q)
while o.kb and len(data) > o.kb * 1024:
    if q > o.minq: q -= 3
    else: im = im.resize((round(im.width * 0.94), round(im.height * 0.94)), Image.LANCZOS)
    data = enc(im, q)
os.makedirs(os.path.dirname(o.out) or '.', exist_ok=True)
open(o.out, 'wb').write(data)
print(o.out, '%dx%d' % im.size, 'q%d' % q, len(data), 'bytes')
