"""Footer scene cut-outs: keys the flat magenta background out of the gpt-image-2 sheets (that model has no transparent
background), removes the magenta fringe from the edge pixels, splits each sprite sheet into its objects and writes them
as WebP with alpha to assets/img/footer/scene/. Sheets come from .benchtmp/footer-oa/<id>.png (scripts/gen-media/oa-gen.mjs
with OA_MODEL=gpt-image-2); provenance is in assets/img/footer/scene/credits.json.
Usage: python scripts/gen-media/footer-cutout.py"""
import json
import os
from collections import deque

import numpy as np
from PIL import Image

SRC = '.benchtmp/footer-oa'
OUT = 'assets/img/footer/scene'
LO, HI = 34.0, 120.0  # colour distance from the key: below LO is background, above HI is solid

# Sheet -> names of the objects, in reading order (rows top to bottom, then left to right).
SHEETS = {
    'clouds': ['cloud-long', 'cloud-big', 'cloud-mid', 'cloud-small', 'cloud-tiny'],
    'trees': ['tree-blossom', 'tree-green', 'tree-pine', 'tree-autumn'],
    'plants': ['bush', 'bush-flowers', 'hedge', 'tulips', 'daisies-yellow', 'daisies-white', 'grass-a', 'grass-b'],
    'critters': ['bird', 'cottage', 'butterfly', 'mushroom', 'fence'],
}
STRIPS = {'hills': 'hills', 'meadow': 'meadow'}


def key_out(path):
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    h, w, _ = im.shape
    border = np.concatenate([im[0], im[-1], im[:, 0], im[:, -1]])
    key = np.median(border, axis=0)
    d = np.sqrt(((im - key) ** 2).sum(axis=2))
    a = np.clip((d - LO) / (HI - LO), 0, 1)
    # Unmix the key colour from the partly transparent edge pixels: P = a*C + (1-a)*K.
    am = np.maximum(a, 1e-3)[..., None]
    col = np.clip((im - (1 - a[..., None]) * key) / am, 0, 255)
    col[a < 0.02] = 0
    a[a < 0.02] = 0
    return np.dstack([col, a * 255]).astype(np.uint8), key


def components(alpha, grow=10, min_area=1200):
    """Objects = connected regions of the (slightly grown) mask, found on a quarter-size grid."""
    s = 4
    small = alpha[::s, ::s] > 60
    g = max(1, grow // s)
    m = small.copy()
    for dy in range(-g, g + 1):
        for dx in range(-g, g + 1):
            m |= np.roll(np.roll(small, dy, 0), dx, 1)
    h, w = m.shape
    lab = np.zeros((h, w), np.int32)
    boxes = []
    n = 0
    for y in range(h):
        for x in range(w):
            if m[y, x] and not lab[y, x]:
                n += 1
                q = deque([(y, x)]); lab[y, x] = n
                y0, y1, x0, x1, area = y, y, x, x, 0
                while q:
                    cy, cx = q.popleft(); area += 1
                    y0, y1, x0, x1 = min(y0, cy), max(y1, cy), min(x0, cx), max(x1, cx)
                    for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                        if 0 <= ny < h and 0 <= nx < w and m[ny, nx] and not lab[ny, nx]:
                            lab[ny, nx] = n; q.append((ny, nx))
                if area * s * s >= min_area:
                    boxes.append((y0 * s, y1 * s + s, x0 * s, x1 * s + s, n))
    return lab, s, boxes


def save(rgba, name, scale=1.0):
    img = Image.fromarray(rgba, 'RGBA')
    if scale != 1.0:
        img = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
    p = os.path.join(OUT, name + '.webp')
    img.save(p, 'WEBP', quality=84, method=6, alpha_quality=90)
    return {'file': name + '.webp', 'w': img.width, 'h': img.height, 'bytes': os.path.getsize(p)}


def main():
    os.makedirs(OUT, exist_ok=True)
    made = {}
    for sheet, names in SHEETS.items():
        rgba, _ = key_out(os.path.join(SRC, sheet + '.png'))
        lab, s, boxes = components(rgba[..., 3])
        # reading order: by row (centre y in bands of 160 px), then x
        boxes.sort(key=lambda b: (round(((b[0] + b[1]) / 2) / 160), (b[2] + b[3]) / 2))
        if len(boxes) != len(names):
            raise SystemExit(sheet + ': found %d objects, expected %d' % (len(boxes), len(names)))
        for (y0, y1, x0, x1, n), name in zip(boxes, names):
            own = np.repeat(np.repeat(lab == n, s, 0), s, 1)[:rgba.shape[0], :rgba.shape[1]]
            part = rgba.copy(); part[~own] = 0
            ys, xs = np.nonzero(part[..., 3] > 8)
            pad = 3
            crop = part[max(0, ys.min() - pad):ys.max() + pad + 1, max(0, xs.min() - pad):xs.max() + pad + 1]
            made[name] = dict(save(crop, name), sheet=sheet)
    for sheet, name in STRIPS.items():
        rgba, _ = key_out(os.path.join(SRC, sheet + '.png'))
        ys = np.nonzero(rgba[..., 3].max(axis=1) > 8)[0]
        crop = rgba[max(0, ys.min() - 2):]
        made[name] = dict(save(crop, name), sheet=sheet)
    print(json.dumps(made, indent=1))
    print('total bytes', sum(v['bytes'] for v in made.values()))
    with open(os.path.join('.benchtmp/footer-oa', 'sizes.json'), 'w') as f:
        json.dump(made, f, indent=1)


if __name__ == '__main__':
    main()
