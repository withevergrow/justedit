# Palette-quantises a PNG until it is under a size limit.  python pngq.py in.png out.png [maxKB]
import io, sys
from PIL import Image
src, out = sys.argv[1], sys.argv[2]; lim = (float(sys.argv[3]) if len(sys.argv) > 3 else 300) * 1024
im = Image.open(src).convert('RGB')
best = None
for colors, dither in [(256, Image.FLOYDSTEINBERG), (192, Image.FLOYDSTEINBERG), (128, Image.FLOYDSTEINBERG), (96, Image.FLOYDSTEINBERG), (64, Image.FLOYDSTEINBERG)]:
    pal = im.quantize(colors=colors, method=Image.Quantize.FASTOCTREE)
    q = im.quantize(palette=pal, dither=dither)
    b = io.BytesIO(); q.save(b, 'PNG', optimize=True)
    best = (b.getvalue(), colors)
    if len(best[0]) <= lim: break
open(out, 'wb').write(best[0]); print(out, im.size, '%d colours' % best[1], '%.0f KB' % (len(best[0]) / 1024))
