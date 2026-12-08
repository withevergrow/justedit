#!/usr/bin/env python3
"""JustEdit: paints the four watercolour eucalyptus sprigs (Elements > Flowers > Watercolour) from scratch.

    python tools/illustrations/make-eucalyptus.py [output folder]

Nothing here is copied from any picture. Every leaf is drawn by this script as a few translucent washes (soft edge, darker rim, uneven pigment, a pale
vein), laid over each other on a transparent canvas, so the sprigs sit in the same set as the cut-out museum flowers. They are original works of
JustEdit and are dedicated to the public domain under CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/). Needs numpy, opencv-python, Pillow.
Writes <id>.webp (longest side 1200 px) and <id>-t.webp (tile, longest side 240 px) like the other watercolour pictures. Only the WebP files are committed.
"""
import math, os, sys
import numpy as np, cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', '..', 'assets', 'data', 'illustrations', 'flowers-watercolour')
SS = 2  # supersample
RGBA = None


def noise(h, w, rng, scales=(60, 20, 7), amps=(.5, .3, .2)):
    n = np.zeros((h, w), np.float32)
    for s, a in zip(scales, amps):
        g = rng.random((h // s + 2, w // s + 2)).astype(np.float32)
        n += a * cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC)
    return (n - n.min()) / (n.max() - n.min() + 1e-6)


class Canvas:
    def __init__(self, w, h, seed):
        self.w, self.h = w, h
        self.rgb = np.zeros((h, w, 3), np.float32)
        self.a = np.zeros((h, w), np.float32)
        self.rng = np.random.default_rng(seed)
        self.tex = noise(h, w, self.rng)

    def roi(self, mask, pad):
        rows = np.flatnonzero(mask.max(1) > 0)
        if not len(rows):
            return None
        cols = np.flatnonzero(mask.max(0) > 0)
        return (slice(max(rows[0] - pad, 0), min(rows[-1] + pad + 1, self.h)), slice(max(cols[0] - pad, 0), min(cols[-1] + pad + 1, self.w)))

    def wash(self, mask, colour, strength=.8, rim=.35, grain=.35):
        """Lay one wash of pigment: mask is a 0..1 float picture of the shape."""
        r = self.roi(mask, 40)
        if r is None:
            return
        mask = mask[r]
        tex = self.tex[r]
        k = max(3, int(self.w / 170)) | 1
        soft = cv2.GaussianBlur(mask, (0, 0), 1.4)
        inner = cv2.GaussianBlur(mask, (0, 0), k * 1.6)
        edge = np.clip(soft - inner, 0, 1)                       # strongest at the rim: pigment pools there
        dens = np.clip(1 - rim + rim * 2.4 * edge, 0, 1.4) * (1 - grain * .5 + grain * tex)
        col = np.array(colour, np.float32)[None, None, :] / 255.0
        c = col ** (0.75 + 0.9 * dens[..., None] * .5)
        al = np.clip(soft * strength * (.55 + .45 * np.clip(dens, 0, 1)), 0, 1)
        old_a = self.a[r]
        old_rgb = self.rgb[r]
        mul = np.where(old_a[..., None] > .02, c * (.78 + .22 * old_rgb), c)   # overlap darkens like real glazes
        self.rgb[r] = old_rgb * (1 - al[..., None]) + mul * al[..., None]
        self.a[r] = old_a + al * (1 - old_a)

    def line(self, pts, widths, colour, strength=.85):
        m = np.zeros((self.h, self.w), np.float32)
        for i in range(len(pts) - 1):
            cv2.line(m, tuple(int(v) for v in pts[i]), tuple(int(v) for v in pts[i + 1]), 1.0, max(1, int(widths[i])), cv2.LINE_AA)
        self.wash(m, colour, strength, rim=.3, grain=.3)

    def thin(self, pts, width, colour, alpha):
        m = np.zeros((self.h, self.w), np.float32)
        for i in range(len(pts) - 1):
            cv2.line(m, tuple(int(v) for v in pts[i]), tuple(int(v) for v in pts[i + 1]), 1.0, max(1, int(width)), cv2.LINE_AA)
        r = self.roi(m, 4)
        if r is None:
            return
        m = cv2.GaussianBlur(m[r], (0, 0), 1.0) * alpha
        col = np.array(colour, np.float32)[None, None, :] / 255.0
        self.rgb[r] = self.rgb[r] * (1 - m[..., None]) + col * m[..., None]


def bez(p0, p1, p2, n=40):
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 2 * np.array(p0) + 2 * (1 - t) * t * np.array(p1) + t ** 2 * np.array(p2)


def leaf_pts(base, ang, length, width, bend, profile, n=36):
    """Outline of a leaf from its base point, direction ang (radians), length, max width, sideways bend."""
    bx, by = base
    dx, dy = math.cos(ang), math.sin(ang)
    nx, ny = -dy, dx
    tip = (bx + dx * length + nx * bend * length, by + dy * length + ny * bend * length)
    mid = (bx + dx * length * .5 + nx * bend * length * 1.1, by + dy * length * .5 + ny * bend * length * 1.1)
    c = bez((bx, by), mid, tip, n)
    d = np.gradient(c, axis=0)
    d /= (np.linalg.norm(d, axis=1, keepdims=True) + 1e-6)
    nrm = np.stack([-d[:, 1], d[:, 0]], 1)
    t = np.linspace(0, 1, n)
    w = profile(t) * width / 2
    left = c + nrm * w[:, None]
    right = c - nrm * w[:, None]
    return c, np.vstack([left, right[::-1]])


def prof_round(t):    # silver dollar: nearly circular
    return np.sqrt(np.clip(np.sin(np.pi * np.clip(t * .98 + .01, 0, 1)), 0, 1)) ** 1.05 * (1 - .12 * t)


def prof_oval(t):
    return np.clip(np.sin(np.pi * t), 0, 1) ** .7 * (1 - .25 * t)


def prof_blade(t):    # long narrow willow leaf, widest below the middle, drawn-out tip
    return np.clip(np.sin(np.pi * t ** .8), 0, 1) ** .85 * (1 - .2 * t)


def paint_leaf(cv, base, ang, length, width, bend, profile, palette, veins=True):
    rng = cv.rng
    c, poly = leaf_pts(base, ang, length, width, bend, profile)
    col = palette[rng.integers(len(palette))]
    for layer, (scale, jit, st) in enumerate([(1.0, 0, .62), (.93, .03, .42), (.62, .04, .3)]):
        p = poly.copy()
        if layer:
            cen = p.mean(0)
            p = cen + (p - cen) * scale + rng.normal(0, length * jit, 2) * .6
        m = np.zeros((cv.h, cv.w), np.float32)
        cv2.fillPoly(m, [np.round(p).astype(np.int32)], 1.0, cv2.LINE_AA)
        tint = np.clip(np.array(col) * (1 - .12 * layer) + rng.normal(0, 5, 3), 0, 255)
        cv.wash(m, tint, strength=st, rim=.4)
    if veins:
        cv.thin([tuple(v) for v in c[2:-4]], max(1, int(length / 130)), (225, 235, 225), .42)
        for k in range(5, len(c) - 8, 5):
            side = 1 if k % 2 else -1
            p0 = c[k]
            a = ang + side * 1.0
            cv.thin([tuple(p0), (p0[0] + math.cos(a) * width * .24, p0[1] + math.sin(a) * width * .24)], max(1, int(length / 220)), (220, 232, 222), .22)
    return c


def stem_path(pts_ctrl, n=120):
    pts = np.array(pts_ctrl, np.float32)
    out = []
    for i in range(len(pts) - 2):
        a = pts[i] if i == 0 else (pts[i] + pts[i + 1]) / 2
        b = pts[i + 1]
        c = pts[i + 2] if i == len(pts) - 3 else (pts[i + 1] + pts[i + 2]) / 2
        out.append(bez(a, b, c, n // (len(pts) - 2)))
    return np.vstack(out)


def sprig(seed, name, W, H, ctrl, leaf_fn, spacing, stem_col, stem_w, extras=None):
    cv = Canvas(W * SS, H * SS, seed)
    s = [(x * SS, y * SS) for x, y in ctrl]
    path = stem_path(s)
    seg = np.linalg.norm(np.diff(path, axis=0), axis=1)
    cum = np.concatenate([[0], np.cumsum(seg)])
    total = cum[-1]
    widths = np.linspace(stem_w * SS, stem_w * SS * .45, len(path) - 1)
    cv.line([tuple(p) for p in path], widths, stem_col, .9)
    cv.thin([tuple(p) for p in path[::2]], max(1, int(SS)), (200, 160, 140), .28)
    # leaves at nodes along the stem, from the tip back to the base so tip leaves sit under bigger ones
    nodes = [total * (.08 + i * spacing) for i in range(int((1 - .08) / spacing) + 1)]
    nodes = [n for n in nodes if n < total * .985]
    for i, d in reversed(list(enumerate(nodes))):
        k = int(np.searchsorted(cum, d))
        k = min(k, len(path) - 2)
        tang = path[min(k + 2, len(path) - 1)] - path[max(k - 2, 0)]
        ang = math.atan2(tang[1], tang[0])
        frac = d / total
        for (side, args) in leaf_fn(i, len(nodes), frac, cv.rng):
            la, ll, lw, lb, prof, pal = args
            ang_l = ang + side * la
            paint_leaf(cv, tuple(path[k]), ang_l, ll * SS, lw * SS, lb * side, prof, pal)
    if extras:
        extras(cv, path, cum, total)
    # the tip of the stem carries a small leaf pair
    return cv


def finish(cv, name):
    rgb = np.clip(cv.rgb, 0, 1)
    a = np.clip(cv.a * 1.08, 0, 1)
    a = cv2.GaussianBlur(a, (0, 0), 0.8)
    rgba = np.dstack([(rgb * 255).astype(np.uint8), (a * 255).astype(np.uint8)])
    ys, xs = np.where(rgba[..., 3] > 10)
    p = 8 * SS
    rgba = rgba[max(ys.min() - p, 0):ys.max() + p, max(xs.min() - p, 0):xs.max() + p]
    img = Image.fromarray(rgba, 'RGBA')
    sc = 1200 / max(img.size)
    img = img.resize((round(img.width * sc), round(img.height * sc)), Image.LANCZOS)
    img.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82, method=6, alpha_quality=90)
    t = img.copy()
    t.thumbnail((240, 240), Image.LANCZOS)
    t.save(os.path.join(OUT, name + '-t.webp'), 'WEBP', quality=80, method=6)
    print(name, img.size, os.path.getsize(os.path.join(OUT, name + '.webp')) + os.path.getsize(os.path.join(OUT, name + '-t.webp')))


SAGE = [(122, 158, 148), (108, 148, 146), (136, 168, 150), (118, 152, 156)]
SAGE_ROSE = [(150, 150, 140), (146, 138, 132), (128, 160, 150)]
GREEN = [(112, 150, 112), (126, 160, 118), (104, 142, 118), (138, 166, 124)]
BLUE = [(98, 140, 150), (112, 152, 160), (96, 134, 146)]
STEM = (150, 112, 96)
STEM_G = (132, 120, 90)


def silver_dollar(i, n, frac, rng):
    size = 1 - .55 * frac
    L = (178 * size + rng.normal(0, 6)); Wd = L * .93
    pal = SAGE + (SAGE_ROSE if i % 3 == 0 else [])
    return [(1, (1.25 + rng.normal(0, .12), L, Wd, .06, prof_round, pal)), (-1, (1.25 + rng.normal(0, .12), L * .96, Wd * .95, .06, prof_round, pal))]


def seeded(i, n, frac, rng):
    size = 1 - .5 * frac
    L = 118 * size + rng.normal(0, 5); Wd = L * .8
    out = [(1, (1.1 + rng.normal(0, .15), L, Wd, .05, prof_round, BLUE)), (-1, (1.1 + rng.normal(0, .15), L * .95, Wd * .95, .05, prof_round, BLUE))]
    return out


def willow(i, n, frac, rng):
    size = 1 - .4 * frac
    L = 330 * size + rng.normal(0, 14); Wd = L * .17
    side = 1 if i % 2 else -1
    return [(side, (.62 + rng.normal(0, .1), L, Wd, .22 * (1 if i % 2 else -1) * -1, prof_blade, GREEN))]


def spiral(i, n, frac, rng):
    size = 1 - .45 * frac
    L = 215 * size + rng.normal(0, 10); Wd = L * .4
    side = 1 if i % 2 else -1
    return [(side, (.75 + rng.normal(0, .12), L, Wd, .25 * side * -1, prof_oval, SAGE_ROSE + SAGE))]


def gum_nuts(cv, path, cum, total):
    rng = cv.rng
    for f in (.3, .48, .66):
        k = min(int(np.searchsorted(cum, total * f)), len(path) - 2)
        p = path[k]
        for dx, dy in ((14, 8), (-14, 10)):
            r = 9 * SS
            m = np.zeros((cv.h, cv.w), np.float32)
            cv2.circle(m, (int(p[0] + dx * SS), int(p[1] + dy * SS)), int(r), 1.0, -1, cv2.LINE_AA)
            cv.wash(m, (150, 118, 96), .8, rim=.5)
            m2 = np.zeros_like(m)
            cv2.circle(m2, (int(p[0] + dx * SS), int(p[1] + dy * SS)), int(r * .5), 1.0, -1, cv2.LINE_AA)
            cv.wash(m2, (110, 84, 70), .6, rim=.3)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    finish(sprig(11, 'fl-wc-eucalyptus-silver-dollar', 700, 1100,
                 [(250, 1060), (300, 820), (330, 560), (300, 320), (360, 80)], silver_dollar, .125, STEM, 9), 'fl-wc-eucalyptus-silver-dollar')
    finish(sprig(23, 'fl-wc-eucalyptus-baby-blue', 640, 1000,
                 [(180, 980), (240, 760), (230, 520), (330, 300), (440, 90)], seeded, .075, STEM, 7, gum_nuts), 'fl-wc-eucalyptus-baby-blue')
    finish(sprig(37, 'fl-wc-eucalyptus-willow', 1000, 1000,
                 [(120, 930), (300, 760), (500, 600), (700, 380), (880, 120)], willow, .075, STEM_G, 8), 'fl-wc-eucalyptus-willow')
    finish(sprig(51, 'fl-wc-eucalyptus-spiral', 900, 1000,
                 [(150, 950), (260, 700), (330, 460), (480, 250), (700, 90)], spiral, .085, STEM, 8, gum_nuts), 'fl-wc-eucalyptus-spiral')
