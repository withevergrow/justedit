# Trim a transparent cut-out and centre it on a transparent square (or w x h) canvas, as WebP under a size cap.
# python scripts/gen-media/square.py in.png out.webp 720 [--h 720] [--pad 0.06] [--kb 60]
import argparse, io
from PIL import Image
a = argparse.ArgumentParser(); a.add_argument('src'); a.add_argument('out'); a.add_argument('w', type=int)
a.add_argument('--h', type=int); a.add_argument('--pad', type=float, default=0.06); a.add_argument('--kb', type=float, default=60)
o = a.parse_args(); H = o.h or o.w
im = Image.open(o.src).convert('RGBA'); bb = im.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox(); im = im.crop(bb)
bw, bh = round(o.w * (1 - 2 * o.pad)), round(H * (1 - 2 * o.pad)); s = min(bw / im.width, bh / im.height)
im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
c = Image.new('RGBA', (o.w, H), (0, 0, 0, 0)); c.alpha_composite(im, ((o.w - im.width) // 2, (H - im.height) // 2))
q = 82
while True:
    b = io.BytesIO(); c.save(b, 'WEBP', quality=q, method=6, alpha_quality=80)
    if b.tell() <= o.kb * 1024 or q <= 50: break
    q -= 3
open(o.out, 'wb').write(b.getvalue()); print(o.out, '%dx%d' % c.size, 'q%d' % q, b.tell())
