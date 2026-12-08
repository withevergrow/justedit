# Final touches on the blossom cut-outs for the closing section of the /photo/, /pdf/ and /tools/ tops.
#
# The cut itself is JustEdit's own "Plain colour" remover (the engine step "background", as the studio runs it),
# applied once per sky shade sampled from the empty middle of the render (scripts/gen-media/blossom-cut.js writes
# .benchtmp/cut/blossom-day-plain.png). The remover leaves what a person would then fix by hand with the brush and eraser:
#   1. faint specks of sky and half-clear petal interiors   -> firm up the alpha (a soft threshold)
#   2. small islands of left-over sky                        -> erased (connected pieces under 220 px)
#   3. pockets of sky trapped between petals                 -> keyed against the row's own sky colour; true pinholes
#      (under 12 px) inside a blossom are filled
#   4. anything below the branches                           -> brushed out with a soft eraser (fades from 52 % to 66 % height)
#   5. a halo of sky colour on the petal edges               -> despill: each edge pixel's colour is un-mixed from the
#      local sky colour (the row's median sky), then blue spill is clamped on the rim (blue no higher than red or
#      green); the night cut's rim is pulled in by a pixel so no navy line is left
# The night render's branches are almost the colour of its navy sky, so keying it leaves them ghostly; the night cut is
# instead the clean day cut-out with a night grade (darker and cooler, the petal highlights kept warm like lantern light).
# python scripts/gen-media/blossom-touchup.py  ->  assets/photos/pages/hub/scenes/blossom-cut-{day,night}-{1536,960}.webp
import os
import numpy as np
import cv2
from PIL import Image

OUT = 'assets/photos/pages/hub/scenes'
def night_grade(rgba):
    rgb, a = rgba[..., :3].astype(np.float32) / 255.0, rgba[..., 3:]
    lum = (0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2])[..., None]
    cool = rgb * np.array([0.52, 0.5, 0.66]) + 0.02
    warm = np.clip(lum - 0.62, 0, 1) / 0.38
    lantern = rgb * np.array([0.9, 0.72, 0.6])
    out = cool * (1 - warm * 0.65) + lantern * warm * 0.65
    return np.dstack([np.clip(out * 255, 0, 255), a]).round().astype(np.uint8)

for name, src in (('day', 'blossom-day'),):
    orig = np.asarray(Image.open('.benchtmp/oa-hub/ai-blossom-sky.png').convert('RGB')).astype(np.float32)
    cut = np.asarray(Image.open('.benchtmp/cut/%s-plain.png' % src).convert('RGBA')).astype(np.float32)
    h, w, _ = orig.shape
    a = cut[..., 3] / 255.0

    # The local sky: the median colour of the pixels the remover cleared, row by row (smoothed down the image).
    sky = np.zeros((h, 3), np.float32)
    last = orig[:, w // 2].mean(axis=0)
    for y in range(h):
        row = orig[y][a[y] < 0.05]
        if len(row) > 20:
            last = np.median(row, axis=0)
        sky[y] = last
    sky = cv2.GaussianBlur(sky.reshape(h, 1, 3), (1, 61), 0).reshape(h, 3)

    # 1. Firm up: faint specks go, the inside of petals becomes solid.
    a = np.clip((a - 0.18) / 0.62, 0, 1)

    # 3a. Pockets of sky between petals that the single-colour passes missed: keyed against this row's sky.
    dist = np.sqrt(((orig - sky[:, None, :]) ** 2).sum(axis=2))
    lo, hi = (26, 58) if name == 'day' else (30, 70)
    a = np.minimum(a, np.clip((dist - lo) / (hi - lo), 0, 1))

    # 2. Islands of left-over sky (small pieces not attached to a branch) are erased.
    solid = (a > 0.1).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(solid, connectivity=8)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] < 220:
            a[lab == i] = 0

    # 3. Pinholes inside blossoms are filled.
    holes = (a < 0.1).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(holes, connectivity=4)
    for i in range(1, n):
        x, y, ww, hh, area = stats[i]
        if area < 12 and x > 0 and y > 0 and x + ww < w and y + hh < h:
            a[lab == i] = 1

    # 4. A soft eraser below the branches.
    ys = np.arange(h, dtype=np.float32) / h
    a *= np.clip((0.66 - ys) / 0.14, 0, 1)[:, None]

    # The night rim is pulled in by a pixel; then a light feather so the edge is not stair-stepped.
    if name == 'night':
        a = np.minimum(a, cv2.erode(a, np.ones((3, 3), np.uint8)) + 0.15)
    a = cv2.GaussianBlur(a, (0, 0), 0.7)

    # 5. Despill: un-mix each pixel from the local sky (observed = a*petal + (1-a)*sky).
    s = sky[:, None, :]
    aa = np.maximum(a, 0.08)[..., None]
    fg = np.clip((orig - (1 - aa) * s) / aa, 0, 255)
    edge = (a < 0.98)[..., None]
    rgb = np.where(edge, fg, orig)
    # Blue spill on the rim (within a few pixels of clear sky): blue no higher than the larger of red and green.
    rim = (cv2.erode((a > 0.5).astype(np.uint8), np.ones((7, 7), np.uint8)) == 0) & (a > 0)
    cap = np.maximum(rgb[..., 0], rgb[..., 1])
    rgb[..., 2] = np.where(rim, np.minimum(rgb[..., 2], cap + 6), rgb[..., 2])

    out = np.dstack([rgb, a * 255]).round().astype(np.uint8)
    im = Image.fromarray(out, 'RGBA')
    bbox = im.getbbox()
    print(name, 'content box', bbox)
    for w2 in (1536, 960):
        x = im.resize((w2, round(h * w2 / w)), Image.LANCZOS)
        p = os.path.join(OUT, 'blossom-cut-%s-%d.webp' % (name, w2))
        x.save(p, 'WEBP', quality=82, method=6)
        print(p, os.path.getsize(p))
    if name == 'day':
        night = Image.fromarray(night_grade(out), 'RGBA')
        for w2 in (1536, 960):
            x = night.resize((w2, round(h * w2 / w)), Image.LANCZOS)
            p = os.path.join(OUT, 'blossom-cut-night-%d.webp' % w2)
            x.save(p, 'WEBP', quality=82, method=6)
            print(p, os.path.getsize(p))
