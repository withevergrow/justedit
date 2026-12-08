# Numbered contact sheets of Pixabay candidates. python scripts/gen-media/px-sheet.py out.json dir  -> dir/sheet-NN-name.jpg
import json, os, sys, urllib.request
from PIL import Image, ImageDraw
src = json.load(open(sys.argv[1])); out = sys.argv[2]
os.makedirs(out + '/c', exist_ok=True)
for g, (name, urls) in enumerate(src.items()):
    tiles = []
    for i, u in enumerate(urls):
        f = out + '/c/' + u.rsplit('/', 1)[1]
        if not os.path.exists(f):
            try: open(f, 'wb').write(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30).read())
            except Exception as e: print('fail', u, e); continue
        im = Image.open(f).convert('RGB'); im.thumbnail((240, 240))
        t = Image.new('RGB', (240, 256), 'white'); t.paste(im, ((240 - im.width) // 2, 16))
        ImageDraw.Draw(t).text((4, 2), name + ' ' + str(i), fill='black'); tiles.append(t)
    if not tiles: continue
    cols = 5; rows = (len(tiles) + cols - 1) // cols
    s = Image.new('RGB', (cols * 240, rows * 256), 'white')
    for i, t in enumerate(tiles): s.paste(t, ((i % cols) * 240, (i // cols) * 256))
    s.save(out + '/sheet-%02d-%s.jpg' % (g, name), quality=70); print(g, name, len(tiles))
