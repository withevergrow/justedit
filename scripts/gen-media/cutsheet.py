# Trim cut-outs to their box (in place) and show them on teal/violet grounds to spot halos.
# python scripts/gen-media/cutsheet.py dir out.jpg [tile]
import os, sys
from PIL import Image, ImageDraw
d = sys.argv[1]; out = sys.argv[2]; T = int(sys.argv[3]) if len(sys.argv) > 3 else 260
fs = sorted(f for f in os.listdir(d) if f.endswith('.png'))
cols = 5; rows = (len(fs) + cols - 1) // cols
s = Image.new('RGB', (cols * T, rows * (T + 16)), 'white')
for i, f in enumerate(fs):
    im = Image.open(os.path.join(d, f)).convert('RGBA')
    bb = im.getchannel('A').point(lambda v: 255 if v > 16 else 0).getbbox()
    if bb and bb != (0, 0) + im.size: im = im.crop(bb); im.save(os.path.join(d, f))
    im.thumbnail((T - 10, T - 10))
    bg = Image.new('RGBA', (T, T), (120, 70, 200, 255) if i % 2 else (40, 160, 150, 255))
    bg.alpha_composite(im, ((T - im.width) // 2, (T - im.height) // 2))
    s.paste(bg.convert('RGB'), ((i % cols) * T, (i // cols) * (T + 16) + 16))
    ImageDraw.Draw(s).text(((i % cols) * T + 4, (i // cols) * (T + 16) + 2), f, fill='black')
s.save(out, quality=78)
