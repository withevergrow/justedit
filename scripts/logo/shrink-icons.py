"""Shrinks the brand PNGs (icon-192, icon-512, maskable-512) to 256-colour PNGs without visible banding.
The mark's tile is a smooth gradient, and a plain 256-colour cut shows rings. Here the solid pixels get a median-cut
palette and Floyd-Steinberg dithering (an even, invisible texture instead of steps); the tile's anti-aliased edge gets
its own palette entries with their own alpha (PNG tRNS), so the rounded corners stay smooth; one entry is clear.
Run after node scripts/screenshots.js --icons-only:
    python scripts/logo/shrink-icons.py
"""
import os
import numpy as np
from PIL import Image

DIR = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'icons')
EDGE = 48            # palette entries for the anti-aliased edge
BODY = 256 - EDGE - 1


def shrink(path):
    im = np.asarray(Image.open(path).convert('RGBA'))
    a = im[..., 3]
    solid, clear = a == 255, a == 0
    edge = ~solid & ~clear
    rgb = im[..., :3].copy()
    if solid.any():
        rgb[~solid] = rgb[solid].mean(axis=0).astype(np.uint8)   # keep the body palette for the body
    body_img = Image.fromarray(rgb, 'RGB')
    pal = body_img.quantize(colors=BODY, method=Image.Quantize.MEDIANCUT)
    idx = np.asarray(body_img.quantize(palette=pal, dither=Image.Dither.FLOYDSTEINBERG)).copy()
    body_pal = pal.getpalette()[:BODY * 3]
    body_pal += [0] * (BODY * 3 - len(body_pal))
    edge_pal, edge_alpha = [], []
    n_edge = int(edge.sum())
    if n_edge:
        px = im[edge].reshape(1, n_edge, 4)
        eq = Image.fromarray(px, 'RGBA').quantize(colors=EDGE, method=Image.Quantize.FASTOCTREE)
        epal = eq.getpalette(rawmode='RGBA')[:EDGE * 4]
        epal += [0] * (EDGE * 4 - len(epal))
        for i in range(EDGE):
            edge_pal += epal[i * 4:i * 4 + 3]
            edge_alpha.append(epal[i * 4 + 3])
        idx[edge] = np.asarray(eq).reshape(-1) + BODY
    else:
        edge_pal, edge_alpha = [0] * (EDGE * 3), [0] * EDGE
    idx[clear] = 255
    out = Image.fromarray(idx.astype(np.uint8), 'P')
    out.putpalette(body_pal + edge_pal + [0, 0, 0])
    out.info['transparency'] = bytes([255] * BODY + edge_alpha + [0])
    out.save(path, optimize=True, transparency=out.info['transparency'])
    print(os.path.basename(path), os.path.getsize(path))


for name in ('icon-192.png', 'icon-512.png', 'maskable-512.png'):
    shrink(os.path.join(DIR, name))
