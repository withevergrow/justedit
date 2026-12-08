"""Polygon effects for set-2 pen families. Each effect takes the clean polygons of one glyph (outer contours
counter-clockwise, holes clockwise, y up) and returns new clean polygons. Effects are original treatments
applied to our own outlines; nothing here reads any other font."""
import math
import random
import zlib
import numpy as np
import pyclipper

from tf.geom import to_clip, from_clip, area, orient, union, boolean, offset, soften, circle
from tf.draw import normalize


def _ellipse(cx, cy, rx, ry, n=64):
    return np.array([[cx + rx * math.cos(2 * math.pi * i / n), cy + ry * math.sin(2 * math.pi * i / n)] for i in range(n)])


def _split(polys):
    outers = [p for p in polys if area(p) > 0]
    holes = [p for p in polys if area(p) < 0]
    return outers, holes


def _centroid(p):
    x, y = p[:, 0], p[:, 1]
    x1, y1 = np.roll(x, -1), np.roll(y, -1)
    cr = x * y1 - x1 * y
    a = cr.sum() / 2
    if abs(a) < 1e-6:
        return p.mean(0)
    return np.array([((x + x1) * cr).sum() / (6 * a), ((y + y1) * cr).sum() / (6 * a)])


def _inside_dist(pt, poly):
    """Distance from pt to the nearest edge of poly."""
    a = poly
    b = np.roll(poly, -1, axis=0)
    ab = b - a
    t = np.clip(((pt - a) * ab).sum(1) / np.maximum((ab * ab).sum(1), 1e-9), 0, 1)
    proj = a + ab * t[:, None]
    return float(np.sqrt(((proj - pt) ** 2).sum(1)).min())


def _pole(poly, steps=24):
    """Approximate pole of inaccessibility (centre of the largest inscribed circle) of a hole."""
    x0, y0 = poly.min(0)
    x1, y1 = poly.max(0)
    path = to_clip(poly)
    best, bd = _centroid(poly), -1
    for i in range(steps + 1):
        for j in range(steps + 1):
            pt = np.array([x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * j / steps])
            if pyclipper.PointInPolygon(to_clip([pt])[0], path) == 0:
                continue
            d = _inside_dist(pt, poly)
            if d > bd:
                bd, best = d, pt
    return best, max(bd, 0.0)


def dotcounter(polys, P, name, rx=None, ry=None, minw=None, keep=(), **kw):
    """Close every counter and punch a small horizontal oval at its pole instead (a chunky, toy-like
    black). Counters narrower than minw are closed for good."""
    outers, holes = _split(polys)
    if not holes or name in keep:
        return polys
    st = P.stc if name[:1].isupper() else P.st
    rx = rx or 0.50
    ry = ry or 0.30
    cuts = []
    for h in holes:
        c, r = _pole(h)
        w = np.ptp(h[:, 0])
        hh = np.ptp(h[:, 1])
        ex = min(st * rx, w * 0.62 + st * 0.10)
        ey = min(st * ry, hh * 0.5, ex * 0.72)
        ex = max(ex, st * 0.20)
        ey = max(ey, st * 0.16)
        cuts.append(_ellipse(c[0], c[1], ex, ey))
    solid = union([to_clip(orient(p, True)) for p in outers])
    res = boolean(solid, [to_clip(orient(e, True)) for e in cuts], pyclipper.CT_DIFFERENCE)
    return normalize(res)


def round_all(polys, P, name, r=20, rin=0, **kw):
    """Soften every convex (and optionally concave) corner by r units."""
    res = soften([to_clip(p) for p in polys], r, rin)
    return normalize(res)


def notch(polys, P, name, depth=0.5, width=0.16, min_angle=25, max_angle=120, **kw):
    """Cut a narrow V notch into every concave corner sharper than max_angle (the crotch of A, V, N, M, K...)
    so the joins read as cut wood type."""
    st = P.stc if name[:1].isupper() else P.st
    cuts = []
    for p in polys:
        a = area(p)
        n = len(p)
        if n < 4:
            continue
        for i in range(n):
            prev, cur, nxt = p[i - 1], p[i], p[(i + 1) % n]
            v1 = prev - cur
            v2 = nxt - cur
            l1, l2 = np.linalg.norm(v1), np.linalg.norm(v2)
            if l1 < 6 or l2 < 6:
                continue
            cross = v1[0] * v2[1] - v1[1] * v2[0]
            ang = math.degrees(math.acos(np.clip(np.dot(v1, v2) / (l1 * l2), -1, 1)))
            concave = (cross > 0) if a > 0 else (cross < 0)
            if not concave or ang < min_angle or ang > max_angle:
                continue
            bis = -(v1 / l1 + v2 / l2)
            bl = np.linalg.norm(bis)
            if bl < 1e-6:
                continue
            bis /= bl
            nrm = np.array([-bis[1], bis[0]])
            d = st * depth
            w = st * width
            cuts.append(np.array([cur - bis * 2 + nrm * w / 2, cur + bis * d, cur - bis * 2 - nrm * w / 2]))
    if not cuts:
        return polys
    res = boolean([to_clip(p) for p in polys], [to_clip(orient(c, True)) for c in cuts], pyclipper.CT_DIFFERENCE)
    return normalize(res)


def woodcut(polys, P, name, bites=0.010, depth=(0.10, 0.24), width=(0.12, 0.30), chip=0.5, seed=5, **kw):
    """Cut-wood-type treatment: seeded triangular bites along the outer edges and chipped corners,
    so every letter reads as cut and printed by hand. Holes keep their shape."""
    st = P.stc if name[:1].isupper() else P.st
    rng = random.Random(zlib.crc32(('%s|%d' % (name, seed)).encode()))
    cuts = []
    for p in polys:
        if area(p) <= 0 or len(p) < 4:
            continue
        seg = np.roll(p, -1, axis=0) - p
        L = np.sqrt((seg ** 2).sum(1))
        total = float(L.sum())
        n = max(1, int(total * bites / 10 * rng.uniform(0.7, 1.3)))
        cum = np.concatenate([[0], np.cumsum(L)])
        for _ in range(n):
            s = rng.uniform(0, total)
            i = int(np.searchsorted(cum, s, side='right') - 1)
            i = min(i, len(p) - 1)
            if L[i] < 1e-6:
                continue
            t = (s - cum[i]) / L[i]
            pt = p[i] + seg[i] * t
            dvec = seg[i] / L[i]
            inward = np.array([-dvec[1], dvec[0]])  # outer contours are CCW: left is inside
            dd = st * rng.uniform(*depth)
            ww = st * rng.uniform(*width)
            skew = rng.uniform(-0.4, 0.4) * ww
            cuts.append(np.array([pt - dvec * ww / 2 - inward * 2, pt + dvec * ww / 2 - inward * 2,
                                  pt + inward * dd + dvec * skew]))
        # chip a few convex corners
        m = len(p)
        for i in range(m):
            a_, b_, c_ = p[i - 1], p[i], p[(i + 1) % m]
            v1, v2 = a_ - b_, c_ - b_
            l1, l2 = np.linalg.norm(v1), np.linalg.norm(v2)
            if l1 < 20 or l2 < 20:
                continue
            cross = v1[0] * v2[1] - v1[1] * v2[0]
            if cross >= 0 or rng.random() > chip:
                continue
            k1, k2 = st * rng.uniform(0.06, 0.16), st * rng.uniform(0.06, 0.16)
            q1, q2 = b_ + v1 / l1 * k1, b_ + v2 / l2 * k2
            out = b_ - (v1 / l1 + v2 / l2) * 10
            cuts.append(np.array([q1, out, q2]))
    if not cuts:
        return polys
    res = boolean([to_clip(p) for p in polys], [to_clip(orient(c, True)) for c in cuts], pyclipper.CT_DIFFERENCE)
    return normalize(res)


EFFECTS = {'dotcounter': dotcounter, 'round': round_all, 'notch': notch, 'woodcut': woodcut}


def apply(polys, P, name, effects, is_mark=False):
    for kind, opts in effects:
        if is_mark and not opts.get('marks', False):
            continue
        fn = EFFECTS[kind]
        o = {k: v for k, v in opts.items() if k != 'marks'}
        polys = fn(polys, P, name, **o)
    return polys
