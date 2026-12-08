#!/usr/bin/env python3
"""Mockup scenes (docs/MOCKUPS.md): turns generated scene photos into the files the Mockup studio reads.

  py -3 scripts/gen-media/mockup-process.py jobs [id ...]      writes .benchtmp/mockups/jobs.json for oa-gen.mjs
  py -3 scripts/gen-media/mockup-process.py process [id ...]   scene + mask + thumb for every raw PNG, then the manifest
  py -3 scripts/gen-media/mockup-process.py sheet [id ...]     check pictures (.benchtmp/mockups/check/<id>.jpg)
  py -3 scripts/gen-media/mockup-process.py manifest           rewrites assets/data/mockups.json only

Plan: scripts/gen-media/mockup-scenes.json. Raw pictures: .benchtmp/mockups/<id>.png (never shipped).
Every scene is generated with its surface flat white. Per surface this script finds that white region, writes a soft
mask (alpha) with the light that falls on the surface (colour), fits the four corners, and paints the surface out of
the scene so no white shows at the edge of a placed design. Needs Pillow and numpy.
"""
import json
import math
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PLAN = os.path.join(ROOT, 'scripts', 'gen-media', 'mockup-scenes.json')
RAW = os.path.join(ROOT, '.benchtmp', 'mockups')
OUT = os.path.join(ROOT, 'assets', 'photos', 'mockups')
MANIFEST = os.path.join(ROOT, 'assets', 'data', 'mockups.json')
META = os.path.join(RAW, 'meta')
CHECK = os.path.join(RAW, 'check')

KEY = {
    'screen': ('The {dev} screen is switched on and displays a completely blank, pure white, perfectly uniform flat '
               'white rectangle that fills the display edge to edge: no content, no text, no icons, no reflections, no '
               'glare, no gradient. A thin black bezel surrounds the screen, with no notch and no camera cut-out. '
               'All four corners of the screen are fully inside the frame and nothing overlaps the screen.'),
    'print': ('The {dev} is completely blank, pure white and unprinted: no text, no picture, no pattern, no logo. '
              'All four corners of it are fully inside the frame and nothing overlaps it.'),
}
TAIL = ' No logos, no brand marks, no text or lettering anywhere, no watermark.'


def plan():
    with open(PLAN, encoding='utf8') as f:
        return json.load(f)


def scenes(ids):
    all_ = plan()['scenes']
    return [s for s in all_ if not ids or s['id'] in ids]


def prompt_of(s):
    parts = [s['prompt'].strip()]
    seen = set()
    for su in s['surfaces']:
        k = (su.get('kind', 'screen'), su.get('dev', s['device']))
        if k in seen:
            continue
        seen.add(k)
        if su.get('key'):
            parts.append(su['key'])
            continue
        text = KEY[k[0]].format(dev=k[1])
        if su.get('each'):
            text = text.replace('The ' + k[1], 'Each ' + k[1], 1).replace('the frame and nothing overlaps', 'the frame, and nothing overlaps')
        parts.append(text)
    return ' '.join(parts) + TAIL


# ---------- geometry ----------

def hull(points):
    pts = sorted(set(map(tuple, points)))
    if len(pts) < 3:
        return pts

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]


def line_x(p1, p2, p3, p4):
    """Intersection of line p1p2 with line p3p4, or None when parallel."""
    d = (p1[0] - p2[0]) * (p3[1] - p4[1]) - (p1[1] - p2[1]) * (p3[0] - p4[0])
    if abs(d) < 1e-9:
        return None
    a = p1[0] * p2[1] - p1[1] * p2[0]
    b = p3[0] * p4[1] - p3[1] * p4[0]
    return ((a * (p3[0] - p4[0]) - (p1[0] - p2[0]) * b) / d, (a * (p3[1] - p4[1]) - (p1[1] - p2[1]) * b) / d)


def tri_area(a, b, c):
    return abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2


def poly_area(p):
    return abs(sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p)))) / 2


def to_quad(h):
    """Smallest four-sided polygon around a convex hull: drop the edge whose removal adds least area, until four
    are left. Rounded corners are short edges, so they go first and the long sides meet in a sharp corner."""
    h = list(h)
    while len(h) > 4:
        n = len(h)
        best = None
        for i in range(n):
            a, b, c, d = h[(i - 1) % n], h[i], h[(i + 1) % n], h[(i + 2) % n]
            p = line_x(a, b, c, d)
            if p is None:
                continue
            # the meeting point must lie beyond b (from a) and beyond c (from d)
            if (p[0] - b[0]) * (b[0] - a[0]) + (p[1] - b[1]) * (b[1] - a[1]) < 0:
                continue
            if (p[0] - c[0]) * (c[0] - d[0]) + (p[1] - c[1]) * (c[1] - d[1]) < 0:
                continue
            add = tri_area(b, p, c)
            if best is None or add < best[0]:
                best = (add, i, p)
        if best is None:
            break
        _, i, p = best
        j = (i + 1) % n
        h[i] = p
        del h[j]
    return h


def fit_side(pts, a, b):
    """Least-squares line through the edge points near side ab (corners left out). Returns two points on it."""
    a = np.array(a, float)
    b = np.array(b, float)
    d = b - a
    ln = np.hypot(*d)
    if ln < 8:
        return tuple(a), tuple(b)
    u = d / ln
    nrm = np.array([-u[1], u[0]])
    rel = pts - a
    t = rel @ u / ln
    dist = rel @ nrm
    sel = (t > 0.14) & (t < 0.86) & (np.abs(dist) < 4.0)
    P = pts[sel]
    if len(P) < 12:
        return tuple(a), tuple(b)
    for _ in range(3):
        c = P.mean(axis=0)
        _, _, vt = np.linalg.svd(P - c, full_matrices=False)
        dirv = vt[0]
        nv = np.array([-dirv[1], dirv[0]])
        r = (P - c) @ nv
        keep = np.abs(r) < max(0.8, 2.0 * r.std())
        if keep.all() or keep.sum() < 12:
            break
        P = P[keep]
    c = P.mean(axis=0)
    _, _, vt = np.linalg.svd(P - c, full_matrices=False)
    dirv = vt[0]
    return tuple(c - dirv * ln), tuple(c + dirv * ln)


def order_quad(q, rot=0):
    """Top-left, top-right, bottom-right, bottom-left as seen in the picture; `rot` turns the start corner."""
    cx = sum(p[0] for p in q) / 4
    cy = sum(p[1] for p in q) / 4
    q = sorted(q, key=lambda p: math.atan2(p[1] - cy, p[0] - cx))   # clockwise on screen (y down)
    s = min(range(4), key=lambda i: q[i][0] + q[i][1])
    q = q[s:] + q[:s]
    k = int(rot // 90) % 4
    return q[k:] + q[:k]


def homography(src, dst):
    A, B = [], []
    for (x, y), (u, v) in zip(src, dst):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        A.append([0, 0, 0, x, y, 1, -v * x, -v * y])
        B += [u, v]
    h = np.linalg.solve(np.array(A, float), np.array(B, float))
    return np.append(h, 1).reshape(3, 3)


def quad_aspect(q, W, H, nominal):
    """Width / height of the real rectangle behind a perspective quad (Zhang and He), checked against the plan."""
    tl, tr, br, bl = [np.array([p[0] - W / 2, p[1] - H / 2, 1.0]) for p in q]
    m1, m2, m3, m4 = bl, br, tl, tr
    sides = (np.hypot(*(tr - tl)[:2]) + np.hypot(*(br - bl)[:2])) / max(1e-6, np.hypot(*(bl - tl)[:2]) + np.hypot(*(br - tr)[:2]))
    est = sides
    try:
        k2 = np.dot(np.cross(m1, m4), m3) / np.dot(np.cross(m2, m4), m3)
        k3 = np.dot(np.cross(m1, m4), m2) / np.dot(np.cross(m3, m4), m2)
        n2 = k2 * m2 - m1
        n3 = k3 * m3 - m1
        if abs(n2[2]) > 1e-7 and abs(n3[2]) > 1e-7:
            f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2])
            if f2 > (0.3 * max(W, H)) ** 2:
                r = (n2[0] ** 2 / f2 + n2[1] ** 2 / f2 + n2[2] ** 2) / (n3[0] ** 2 / f2 + n3[1] ** 2 / f2 + n3[2] ** 2)
                if r > 0:
                    est = math.sqrt(r)
    except Exception:
        pass
    if nominal and not (0.8 < est / nominal < 1.25):
        est = sides if 0.8 < sides / nominal < 1.25 else nominal
    return float(est)


# ---------- pixels ----------

def components(binary, scale=4):
    """Connected white regions on a small copy: [{ area, seed (full-size px), box }] largest first."""
    h, w = binary.shape
    hs, ws = h // scale, w // scale
    small = binary[:hs * scale, :ws * scale].reshape(hs, scale, ws, scale).mean(axis=(1, 3)) > 0.6
    lab = np.zeros((hs, ws), np.int32)
    out = []
    n = 0
    for y0 in range(hs):
        row = small[y0]
        for x0 in np.nonzero(row & (lab[y0] == 0))[0]:
            if lab[y0, x0]:
                continue
            n += 1
            q = deque([(y0, x0)])
            lab[y0, x0] = n
            pts = []
            while q:
                y, x = q.popleft()
                pts.append((y, x))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < hs and 0 <= xx < ws and small[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = n
                        q.append((yy, xx))
            if len(pts) < 40:
                continue
            a = np.array(pts)
            cy, cx = a.mean(axis=0)
            i = int(np.argmin((a[:, 0] - cy) ** 2 + (a[:, 1] - cx) ** 2))
            out.append({'area': len(pts) * scale * scale, 'seed': (int(a[i, 1] * scale + scale // 2), int(a[i, 0] * scale + scale // 2)),
                        'box': (a[:, 1].min() * scale, a[:, 0].min() * scale, (a[:, 1].max() + 1) * scale, (a[:, 0].max() + 1) * scale),
                        'touch': bool(a[:, 0].min() == 0 or a[:, 1].min() == 0 or a[:, 0].max() == hs - 1 or a[:, 1].max() == ws - 1)})
    out.sort(key=lambda c: -c['area'])
    return out


def region(binary, seed):
    im = Image.fromarray((binary * 255).astype(np.uint8), 'L').copy()
    if im.getpixel(seed) != 255:
        return None
    ImageDraw.floodfill(im, seed, 128, thresh=0)
    return np.asarray(im) == 128


def dilate(m, r):
    im = Image.fromarray((m * 255).astype(np.uint8), 'L').filter(ImageFilter.MaxFilter(2 * r + 1))
    return np.asarray(im) > 127


def erode(m, r):
    im = Image.fromarray((m * 255).astype(np.uint8), 'L').filter(ImageFilter.MinFilter(2 * r + 1))
    return np.asarray(im) > 127


def blur(a, r):
    """Gaussian blur of a float array (Pillow cannot blur float pictures): a small kernel, applied each way."""
    a = a.astype(np.float32)
    n = max(1, int(math.ceil(r * 2.6)))
    k = np.exp(-(np.arange(-n, n + 1) ** 2) / (2.0 * r * r)).astype(np.float32)
    k /= k.sum()
    for axis in (0, 1):
        pad = [(n, n) if ax == axis else (0, 0) for ax in range(2)]
        p = np.pad(a, pad, mode='edge')
        out = np.zeros_like(a)
        for i, w in enumerate(k):
            out += w * (p[i:i + a.shape[0], :] if axis == 0 else p[:, i:i + a.shape[1]])
        a = out
    return a


def edge_points(m):
    e = m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1))
    ys, xs = np.nonzero(e)
    return np.stack([xs, ys], axis=1).astype(float)


def find_quad(reg, rot):
    pts = edge_points(reg)
    step = max(1, len(pts) // 6000)
    hl = hull(pts[::step].tolist() if step > 1 else pts.tolist())
    # thin the hull: drop vertices that barely bend it
    thin = [hl[0]]
    for i in range(1, len(hl)):
        if tri_area(thin[-1], hl[i], hl[(i + 1) % len(hl)]) > 0.6 or i == len(hl) - 1:
            thin.append(hl[i])
    q = to_quad(thin)
    if len(q) != 4:
        return None
    lines = [fit_side(pts, q[i], q[(i + 1) % 4]) for i in range(4)]
    cx = sum(p[0] for p in q) / 4
    cy = sum(p[1] for p in q) / 4
    out = []
    for i in range(4):
        p = line_x(lines[(i - 1) % 4][0], lines[(i - 1) % 4][1], lines[i][0], lines[i][1])
        if p is None or math.hypot(p[0] - q[i][0], p[1] - q[i][1]) > 14:
            p = q[i]
        # edge pixels are centres half a pixel inside the true edge
        d = math.hypot(p[0] - cx, p[1] - cy) or 1
        out.append((p[0] + 0.5 + (p[0] - cx) / d * 0.7, p[1] + 0.5 + (p[1] - cy) / d * 0.7))
    return order_quad(out, rot)


def inpaint_edge(rgb, hole, rounds=10):
    """Carries the colours around a hole a few pixels into it (so the edge of a placed design blends with what is
    really next to it); the rest of the hole takes the mean of that rim."""
    img = rgb.astype(np.float32).copy()
    known = ~hole
    for _ in range(rounds):
        acc = np.zeros_like(img)
        cnt = np.zeros(hole.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            k = np.roll(np.roll(known, dy, 0), dx, 1)
            acc += np.roll(np.roll(img, dy, 0), dx, 1) * k[..., None]
            cnt += k
        new = (~known) & (cnt > 0)
        img[new] = acc[new] / cnt[new][:, None]
        known = known | new
    ring = known & hole
    if ring.any():
        img[~known] = img[ring].mean(axis=0)
    return img


def sample_design(w, h, colors, seed=1):
    """A soft mesh gradient with a few interface-like blocks: what the thumbnails and check sheets show."""
    rnd = np.random.RandomState(seed)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xx /= w
    yy /= h
    img = np.zeros((h, w, 3), np.float32) + np.array(colors[0], np.float32)
    for i, c in enumerate(colors[1:]):
        cx, cy = rnd.uniform(0.1, 0.9), rnd.uniform(0.1, 0.9)
        r = rnd.uniform(0.35, 0.7)
        g = np.exp(-(((xx - cx) * (w / max(w, h))) ** 2 + ((yy - cy) * (h / max(w, h))) ** 2) / (r * r))
        img = img * (1 - g[..., None] * 0.85) + np.array(c, np.float32) * g[..., None] * 0.85
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), 'RGB')


def test_design(w, h):
    im = Image.new('RGB', (w, h), (255, 255, 255))
    d = ImageDraw.Draw(im)
    n = 8
    for j in range(n):
        for i in range(n):
            if (i + j) % 2:
                d.rectangle([i * w / n, j * h / n, (i + 1) * w / n, (j + 1) * h / n], fill=(60, 90, 220))
    d.rectangle([0, 0, w - 1, h - 1], outline=(230, 30, 30), width=max(3, w // 120))
    d.polygon([(w * 0.5, h * 0.06), (w * 0.4, h * 0.22), (w * 0.6, h * 0.22)], fill=(230, 30, 30))   # arrow: this way up
    d.rectangle([0, 0, w * 0.12, h * 0.12], fill=(20, 180, 60))                                      # green: top-left
    return im


def warp_into(design, quad, size):
    """The design drawn into `quad` on a transparent canvas of `size` (w, h)."""
    w, h = design.size
    Hm = homography(quad, [(0, 0), (w, 0), (w, h), (0, h)])   # output -> design
    co = (Hm / Hm[2, 2]).flatten()[:8]
    return design.convert('RGBA').transform(size, Image.PERSPECTIVE, tuple(co), Image.BICUBIC)


def composite(scene_rgb, surfaces, designs):
    out = scene_rgb.astype(np.float32)
    H, W = out.shape[:2]
    for su, des in zip(surfaces, designs):
        lay = np.asarray(warp_into(des, su['quad'], (W, H)), np.float32)
        a = su['alpha'] * (lay[..., 3] / 255.0)
        out = out * (1 - a[..., None]) + lay[..., :3] * su['shade'] * a[..., None]
    return np.clip(out, 0, 255).astype(np.uint8)


def process_scene(s):
    raw = os.path.join(RAW, s['id'] + '.png')
    if not os.path.exists(raw):
        return None
    im = Image.open(raw).convert('RGB')
    W, H = im.size
    rgb = np.asarray(im)
    mn = rgb.min(axis=2).astype(np.int16)
    mx = rgb.max(axis=2).astype(np.int16)
    found = []
    used = np.zeros((H, W), bool)
    for su in s['surfaces']:
        kind = su.get('kind', 'screen')
        t = su.get('t', 205 if kind == 'screen' else 190)
        binary = (mn >= t) & ((mx - mn) <= su.get('chroma', 34 if kind == 'screen' else 60)) & ~used
        seed = su.get('seed')
        reg = None
        if seed:
            reg = region(binary, (int(seed[0] * W), int(seed[1] * H)))
        else:
            best = None
            for c in components(binary)[:8]:
                if c['area'] < su.get('min', 0.008) * W * H or c['touch']:
                    continue
                r = region(binary, c['seed'])
                if r is None:
                    continue
                q = find_quad(r, 0)
                if not q:
                    continue
                fill = r.sum() / max(1.0, poly_area(q))
                score = r.sum() * (fill ** 4)
                nominal = su.get('aspect')
                if nominal:
                    est = quad_aspect(q, W, H, None)
                    if not (0.75 < est / nominal < 1.33) and not (0.75 < (1 / est) / nominal < 1.33):
                        score *= 0.05
                    elif not (0.75 < est / nominal < 1.33):
                        score *= 0.5
                if fill > 0.86 and (best is None or score > best[0]):
                    best = (score, r)
            reg = best[1] if best else None
        if reg is None:
            print('  !! no region for surface', su.get('id'), 'of', s['id'])
            return None
        used |= dilate(reg, 3)
        found.append(reg)
    if s.get('order') == 'x':   # surfaces that look alike (three frames, two cards) are numbered left to right
        found.sort(key=lambda r: np.nonzero(r)[1].mean())

    scene = rgb.astype(np.float32)
    surfaces = []
    for i, (su, reg) in enumerate(zip(s['surfaces'], found)):
        kind = su.get('kind', 'screen')
        quad = find_quad(reg, su.get('rot', 0))
        if not quad:
            print('  !! no quad for', s['id'])
            return None
        # work inside the region's box only (the heavy steps are per pixel)
        ys, xs = np.nonzero(reg)
        pad = 48
        y0, y1 = max(0, ys.min() - pad), min(H, ys.max() + pad + 1)
        x0, x1 = max(0, xs.min() - pad), min(W, xs.max() + pad + 1)
        regc = reg[y0:y1, x0:x1]
        rgbc = rgb[y0:y1, x0:x1].astype(np.float32)
        core = erode(regc, 4)
        band = dilate(regc, 3)
        ringm = dilate(regc, 9) & ~dilate(regc, 4)
        lum = rgbc.mean(axis=2)
        hi = float(np.percentile(lum[core], 60)) if core.any() else 250.0
        lo = float(np.median(lum[ringm])) if ringm.any() else 20.0
        if su.get('mask') == 'quad':
            m = Image.new('L', ((x1 - x0) * 3, (y1 - y0) * 3), 0)
            ImageDraw.Draw(m).polygon([((x - x0) * 3, (y - y0) * 3) for x, y in quad], fill=255)
            alpha = np.asarray(m.resize((x1 - x0, y1 - y0), Image.LANCZOS), np.float32) / 255.0
        else:
            a0, a1 = lo + 0.30 * (hi - lo), lo + 0.80 * (hi - lo)
            alpha = np.clip((lum - a0) / max(1.0, a1 - a0), 0, 1)
            alpha[~band] = 0
            alpha[core] = 1
            alpha = np.clip(blur(alpha, 0.65), 0, 1)
            alpha[alpha < 0.012] = 0
        # light on the surface: colour relative to its own white
        white = np.array([np.percentile(rgbc[..., c][core], 90) for c in range(3)], np.float32) if core.any() else np.array([255.0] * 3)
        white = np.maximum(white, 1)
        if kind == 'screen':
            white[:] = white.max()          # a screen makes its own white: keep only how even it is, not a colour cast
        sh = rgbc / white
        w8 = (alpha > 0.98).astype(np.float32)
        rad = su.get('blur', 14 if kind == 'screen' else 1.2)
        cover = blur(w8, rad)
        den = np.maximum(cover, 1e-3)
        shade = np.stack([blur(sh[..., c] * w8, rad) / den for c in range(3)], axis=2)
        if kind == 'screen':
            shade = shade.mean(axis=2, keepdims=True).repeat(3, axis=2)
        shade = np.clip(shade, 0.72 if kind == 'screen' else 0.10, 1.0)
        shade[cover < 0.02] = 1.0
        # paint the key out of the scene
        hole = dilate(alpha > 0.004, 1)
        scene[y0:y1, x0:x1] = inpaint_edge(scene[y0:y1, x0:x1], hole)
        A = np.zeros((H, W), np.float32)
        A[y0:y1, x0:x1] = alpha
        S = np.ones((H, W, 3), np.float32)
        S[y0:y1, x0:x1] = shade
        surfaces.append({'id': su.get('id', 's%d' % (i + 1)), 'kind': kind, 'quad': quad, 'alpha': A, 'shade': S,
                         'nominal': su.get('aspect'), 'hi': hi, 'lo': lo})
    return {'W': W, 'H': H, 'scene': np.clip(scene, 0, 255).astype(np.uint8), 'surfaces': surfaces, 'raw': rgb}


PALETTES = {
    'default': [(28, 22, 60), (240, 96, 60), (255, 190, 90), (90, 60, 220), (250, 240, 230)],
}


def palette_of(s, cols):
    c = cols.get(s['collection'], {}).get('sample')
    if c:
        return [tuple(int(x[i:i + 2], 16) for i in (1, 3, 5)) for x in c]
    return PALETTES['default']


def design_for(su, pal, seed, test=False):
    asp = su['aspect']
    w = 1200 if asp >= 1 else int(1200 * asp)
    h = int(1200 / asp) if asp >= 1 else 1200
    return test_design(w, h) if test else sample_design(w, h, pal, seed)


def run_process(ids, sheet_only=False):
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(META, exist_ok=True)
    os.makedirs(CHECK, exist_ok=True)
    cols = {c['id']: c for c in plan()['collections']}
    for s in scenes(ids):
        r = process_scene(s)
        if r is None:
            if os.path.exists(os.path.join(RAW, s['id'] + '.png')):
                print('FAILED', s['id'])
            continue
        W, H = r['W'], r['H']
        meta = {'id': s['id'], 'w': W, 'h': H, 'surfaces': []}
        for su in r['surfaces']:
            su['aspect'] = quad_aspect(su['quad'], W, H, su['nominal'])
            meta['surfaces'].append({'id': su['id'], 'kind': su['kind'], 'aspect': round(su['aspect'], 4),
                                     'quad': [[round(x, 2), round(y, 2)] for x, y in su['quad']]})
        pal = palette_of(s, cols)
        # check picture: the test card warped in, corners marked
        test = composite(r['scene'], r['surfaces'], [design_for(su, pal, 1, True) for su in r['surfaces']])
        chk = Image.fromarray(test)
        d = ImageDraw.Draw(chk)
        for su in r['surfaces']:
            q = su['quad']
            d.line(q + [q[0]], fill=(255, 0, 255), width=2)
            for k, p in enumerate(q):
                d.ellipse([p[0] - 7, p[1] - 7, p[0] + 7, p[1] + 7], outline=(255, 255, 0), width=2)
        chk.save(os.path.join(CHECK, s['id'] + '.jpg'), quality=88)
        # close-ups of the corners, for edge quality
        tiles = []
        nice = Image.fromarray(composite(r['scene'], r['surfaces'], [design_for(su, pal, 7 + i) for i, su in enumerate(r['surfaces'])]))
        for su in r['surfaces'][:1]:
            for p in su['quad']:
                x, y = int(p[0]), int(p[1])
                box = (max(0, x - 60), max(0, y - 60), min(W, x + 60), min(H, y + 60))
                tiles.append(nice.crop(box).resize((240, 240), Image.NEAREST))
        if tiles:
            strip = Image.new('RGB', (240 * len(tiles), 240))
            for k, t in enumerate(tiles):
                strip.paste(t, (240 * k, 0))
            strip.save(os.path.join(CHECK, s['id'] + '-corners.png'))
        nice.resize((W * 900 // max(W, H), H * 900 // max(W, H)), Image.LANCZOS).save(os.path.join(CHECK, s['id'] + '-nice.jpg'), quality=86)
        if sheet_only:
            print('sheet', s['id'], [m['aspect'] for m in meta['surfaces']])
            continue
        Image.fromarray(r['scene']).save(os.path.join(OUT, s['id'] + '.webp'), quality=86, method=4)
        for i, su in enumerate(r['surfaces']):
            m = np.dstack([np.clip(su['shade'] * 255, 0, 255), su['alpha'][..., None] * 255]).astype(np.uint8)
            Image.fromarray(m, 'RGBA').save(os.path.join(OUT, '%s-m%d.webp' % (s['id'], i + 1)), quality=90, alpha_quality=100, exact=True, method=4)
        tw = 560 if W >= H else 400
        nice.resize((tw, round(H * tw / W)), Image.LANCZOS).save(os.path.join(OUT, s['id'] + '-t.webp'), quality=78, method=6)
        with open(os.path.join(META, s['id'] + '.json'), 'w', encoding='utf8') as f:
            json.dump(meta, f)
        sizes = [os.path.getsize(os.path.join(OUT, s['id'] + e)) // 1024 for e in ('.webp', '-m1.webp', '-t.webp')]
        print('ok', s['id'], '%dx%d' % (W, H), 'aspect', [m['aspect'] for m in meta['surfaces']], 'KB', sizes)
    if not sheet_only:
        write_manifest()


def glow_hue(path):
    """The hue (degrees) of a scene's coloured light: the fullest hue of the photo, weighted by how strong and how
    bright each pixel's colour is. The studio turns this hue to the light colour a person picks."""
    import colorsys
    px = np.asarray(Image.open(path).convert('RGB').resize((96, 64), Image.LANCZOS)).reshape(-1, 3) / 255.0
    hist = np.zeros(72)
    for r, g, b in px:
        h, l, sat = colorsys.rgb_to_hls(r, g, b)
        hist[int(h * 72) % 72] += sat * (1 - abs(2 * l - 1))
    smooth = sum(np.roll(hist, k) for k in (-2, -1, 0, 1, 2))
    return int(np.argmax(smooth)) * 5 + 2


def write_manifest():
    p = plan()
    hue_cols = set(c['id'] for c in p['collections'] if c.get('relight') == 'hue')
    out = {'v': 2, 'collections': [], 'scenes': []}
    for s in p['scenes']:
        f = os.path.join(META, s['id'] + '.json')
        if s.get('hold') or not os.path.exists(f) or not os.path.exists(os.path.join(OUT, s['id'] + '.webp')):
            continue
        with open(f, encoding='utf8') as fh:
            m = json.load(fh)
        row = {'id': s['id'], 'name': s['name'], 'collection': s['collection'], 'device': s['device'],
               'w': m['w'], 'h': m['h'], 'surfaces': m['surfaces'], 'tags': s.get('tags', [])}
        # scenes lit by coloured light of their own ("relight": "hue" on the scene or its collection) say which hue
        if s.get('relight', 'hue' if s['collection'] in hue_cols else None) == 'hue':
            row['glow'] = glow_hue(os.path.join(OUT, s['id'] + '.webp'))
        out['scenes'].append(row)
    have = set(x['collection'] for x in out['scenes'])
    for c in p['collections']:
        if c['id'] in have:
            out['collections'].append({'id': c['id'], 'name': c['name'], 'note': c.get('note', ''), 'sample': c.get('sample', [])})
    os.makedirs(os.path.dirname(MANIFEST), exist_ok=True)
    with open(MANIFEST, 'w', encoding='utf8') as f:
        json.dump(out, f, separators=(',', ':'))
        f.write('\n')
    print('manifest:', len(out['scenes']), 'scenes in', len(out['collections']), 'collections')


def run_jobs(ids):
    jobs = []
    for s in scenes(ids):
        if s.get('hold'):
            continue
        jobs.append({'id': s['id'], 'size': s.get('size', '2304x1536'), 'quality': s.get('quality', 'medium'), 'prompt': prompt_of(s),
                     'force': bool(s.get('force'))})
    os.makedirs(RAW, exist_ok=True)
    with open(os.path.join(RAW, 'jobs.json'), 'w', encoding='utf8') as f:
        json.dump(jobs, f, indent=1)
    print(len(jobs), 'jobs ->', os.path.join(RAW, 'jobs.json'))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'manifest'
    ids = sys.argv[2:]
    if cmd == 'jobs':
        run_jobs(ids)
    elif cmd == 'process':
        run_process(ids)
    elif cmd == 'sheet':
        run_process(ids, True)
    elif cmd == 'manifest':
        write_manifest()
    else:
        print(__doc__)
