# Clean a cut-out: drop stray islands, tighten the edge, pull background colour out of soft edge pixels.
# python scripts/gen-media/defringe.py in.png out.png [--islands 0.01] [--erode 1] [--lo 40 --hi 220] [--decon 12]
#        [--erase x,y,w,h ...] [--key-light x,y,w,h ...] [--light 225]
# Coordinates are in the input's pixels. --key-light clears near-white/grey background left inside a region
# (for example the hole of a padlock shackle).
import argparse
import cv2
import numpy as np
from PIL import Image
a = argparse.ArgumentParser()
a.add_argument('src'); a.add_argument('out')
a.add_argument('--islands', type=float, default=0.01, help='drop parts smaller than this share of the largest part')
a.add_argument('--erode', type=int, default=1)
a.add_argument('--lo', type=int, default=40); a.add_argument('--hi', type=int, default=220)
a.add_argument('--decon', type=int, default=12, help='blur radius for edge colour decontamination; 0 = off')
a.add_argument('--erase', action='append', default=[]); a.add_argument('--key-light', action='append', default=[])
a.add_argument('--light', type=int, default=225)
a.add_argument('--dark-shadow', action='store_true', help='turn soft, light (whitish) shadow pixels into a soft dark shadow')
a.add_argument('--fill-poly', action='append', default=[], help='x,y,x,y,...:#rrggbb  make a polygon solid in that colour (a cut-away phone screen)')
o = a.parse_args()
im = np.array(Image.open(o.src).convert('RGBA')).astype(np.float32)
rgb, al = im[..., :3], im[..., 3]
box = lambda s: tuple(map(int, s.split(',')))
for r in o.erase:
    x, y, w, h = box(r); al[y:y + h, x:x + w] = 0
for r in o.key_light:
    x, y, w, h = box(r); sub = rgb[y:y + h, x:x + w]
    light = (sub.min(axis=2) > o.light) & ((sub.max(axis=2) - sub.min(axis=2)) < 24)
    al[y:y + h, x:x + w][light] = 0
for spec in o.fill_poly:
    pts, col = spec.split(':'); p = np.array(list(map(int, pts.split(','))), np.int32).reshape(-1, 2)
    m = np.zeros(al.shape, np.uint8); cv2.fillPoly(m, [p], 255); m = m > 0
    c = np.array([int(col[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
    yy = np.linspace(0, 1, al.shape[0])[:, None, None]
    rgb[m] = (c + (yy * np.ones_like(rgb) * 18))[m]
    al[m] = 255
if o.dark_shadow:
    sh = (al < 235) & (rgb.min(axis=2) > 140)
    rgb[sh] = (24, 22, 34); al[sh] *= 0.55
if o.islands > 0:
    n, lab, st, _ = cv2.connectedComponentsWithStats((al > 32).astype(np.uint8), 8)
    if n > 2:
        big = st[1:, cv2.CC_STAT_AREA].max()
        for i in range(1, n):
            if st[i, cv2.CC_STAT_AREA] < big * o.islands: al[lab == i] = 0
if o.erode > 0:
    al = cv2.erode(al, np.ones((2 * o.erode + 1, 2 * o.erode + 1), np.uint8))
    al = cv2.GaussianBlur(al, (0, 0), 0.7)
al = np.clip((al - o.lo) / max(1, o.hi - o.lo) * 255, 0, 255)
if o.decon > 0:
    solid = (al >= 250).astype(np.float32)
    k = (0, 0)
    num = cv2.GaussianBlur(rgb * solid[..., None], k, o.decon)
    den = cv2.GaussianBlur(solid, k, o.decon)[..., None]
    fill = np.where(den > 1e-3, num / np.maximum(den, 1e-3), rgb)
    t = (al / 255.0)[..., None]
    rgb = rgb * t + fill * (1 - t)
out = np.dstack([np.clip(rgb, 0, 255), al]).astype(np.uint8)
Image.fromarray(out, 'RGBA').save(o.out)
print(o.out, out.shape[1], 'x', out.shape[0])
