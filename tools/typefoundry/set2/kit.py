"""Constructive outline kit for the set-2 families.

Glyphs are built the way a type designer constructs geometric display letters in a vector editor: superellipse
rings for bowls, rectangles for stems and bars, quads with horizontal ends for diagonals, cut by half-planes
for terminals, then united. Every number is derived from the instance parameters, so one construction serves a
hairline and a black, a square and a round family. Booleans are exact (Clipper), so heavy weights never break.
"""
import math
import numpy as np
import pyclipper

from tf.geom import to_clip, from_clip, area, orient, union, boolean, soften
from tf.draw import normalize

BIG = 5000


def se_pts(cx, cy, rx, ry, n, a0=0.0, a1=360.0, steps=None):
    """Points of a superellipse |x/rx|^n + |y/ry|^n = 1 from angle a0 to a1 (degrees, parametric)."""
    steps = steps or max(48, int((a1 - a0) / 360.0 * 200))
    out = []
    for i in range(steps + 1):
        t = math.radians(a0 + (a1 - a0) * i / steps)
        c, s = math.cos(t), math.sin(t)
        out.append((cx + rx * math.copysign(abs(c) ** (2.0 / n), c), cy + ry * math.copysign(abs(s) ** (2.0 / n), s)))
    return out


def se_poly(x0, y0, x1, y1, n):
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    pts = se_pts(cx, cy, (x1 - x0) / 2, (y1 - y0) / 2, n, 0, 360, 220)[:-1]
    return np.array(pts)


def rounded_rect(x0, y0, x1, y1, r, steps=10):
    r = max(0.0, min(r, (x1 - x0) / 2, (y1 - y0) / 2))
    if r < 0.5:
        return np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], float)
    pts = []
    for cx, cy, a0 in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        for i in range(steps + 1):
            a = math.radians(a0 + 90 * i / steps)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return np.array(pts)


class K:
    """One glyph under construction."""

    def __init__(self, P, name, case):
        self.P = P
        self.name = name
        self.case = case
        self.uc = case in ('uc', 'fig')
        self.V = P.st * (P.capst if self.uc else 1.0)          # vertical stem
        self.H = self.V * P.ratio                               # horizontal stroke
        self.n = P.sx                                           # bowl squareness (2 = ellipse)
        self.parts = []
        self.cuts = []
        self.ands = []
        self.anchors = {}
        self.adv = None
        self.is_mark = case == 'mark'
        self.composite_of = None
        self.recentre = False
        self._cur = None

    # ------------------------------------------------------------ sizes
    def W(self, frac, stems=2):
        """Width of a lowercase body: fraction of x-height, scaled by width, plus weight growth."""
        P = self.P
        return frac * P.xh * P.wid * 1.02 + stems * (self.V - 80) * P.grow

    def Wc(self, frac, stems=2):
        P = self.P
        return frac * P.cap * P.wid + stems * (self.V - 80) * P.grow

    # ------------------------------------------------------------ parts
    def part(self):
        self._cur = []
        self.parts.append(self._cur)
        return self

    def _ops(self):
        if self._cur is None:
            self.part()
        return self._cur

    def add(self, poly):
        self._ops().append(('+', np.asarray(poly, float)))
        return self

    def sub(self, poly):
        self._ops().append(('-', np.asarray(poly, float)))
        return self

    def keep(self, poly):
        """Intersect the current part with poly."""
        self._ops().append(('&', np.asarray(poly, float)))
        return self

    def cut(self, poly):
        """Subtract from the finished glyph (after all parts are united)."""
        self.cuts.append(np.asarray(poly, float))

    def clip_all(self, poly):
        self.ands.append(np.asarray(poly, float))

    # ------------------------------------------------------------ primitives (each starts a new part unless same=True)
    def rect(self, x0, y0, x1, y1, same=False, r=0.0):
        if not same:
            self.part()
        if x1 < x0:
            x0, x1 = x1, x0
        if y1 < y0:
            y0, y1 = y1, y0
        return self.add(rounded_rect(x0, y0, x1, y1, r) if r else [(x0, y0), (x1, y0), (x1, y1), (x0, y1)])

    def stem(self, x, y0, y1, w=None):
        """Vertical stem with its left edge at x."""
        w = self.V if w is None else w
        return self.rect(x, y0, x + w, y1)

    def bar(self, x0, x1, ytop, h=None):
        """Horizontal bar hanging from ytop (top edge)."""
        h = self.H if h is None else h
        return self.rect(x0, ytop - h, x1, ytop)

    def barc(self, x0, x1, yc, h=None):
        """Horizontal bar centred on yc."""
        h = self.H if h is None else h
        return self.rect(x0, yc - h / 2, x1, yc + h / 2)

    def quad(self, pts, same=False):
        if not same:
            self.part()
        return self.add(pts)

    def leg(self, xb, yb, xt, yt, w=None, same=False):
        """Straight diagonal stroke between two centre points, ends cut horizontally; w = stroke width
        measured perpendicular to the stroke."""
        w = self.V if w is None else w
        dx, dy = xt - xb, yt - yb
        L = math.hypot(dx, dy)
        s = abs(dy) / L if L else 1
        hw = w / 2 / max(s, 0.25)
        return self.quad([(xb - hw, yb), (xb + hw, yb), (xt + hw, yt), (xt - hw, yt)], same)

    def leg_edges(self, xb0, xb1, yb, xt0, xt1, yt, same=False):
        return self.quad([(xb0, yb), (xb1, yb), (xt1, yt), (xt0, yt)], same)

    def oval(self, x0, y0, x1, y1, n=None, same=False):
        if not same:
            self.part()
        return self.add(se_poly(x0, y0, x1, y1, n or self.n))

    def ring(self, x0, y0, x1, y1, l=None, r=None, t=None, b=None, n=None, ni=None, same=False):
        """Bowl by its outer box; l, r = side thickness, t, b = top/bottom thickness."""
        n = n or self.n
        l = self.V if l is None else l
        r = self.V if r is None else r
        t = self.H if t is None else t
        b = self.H if b is None else b
        if not same:
            self.part()
        self.add(se_poly(x0, y0, x1, y1, n))
        if x1 - r > x0 + l + 2 and y1 - t > y0 + b + 2:
            self.sub(se_poly(x0 + l, y0 + b, x1 - r, y1 - t, ni or self._inner_n(n, x1 - x0, y1 - y0, l, t)))
        return self

    def _inner_n(self, n, w, h, l, t):
        """Inner contour slightly squarer than the outer so the stroke keeps its weight round the corners."""
        if n <= 2.05:
            return n
        return n * (1 + 0.35 * min(l / max(w, 1), t / max(h, 1)))

    def dot(self, cx, cy, r):
        P = self.P
        self.part()
        if P.dot == 'square':
            rr = r * 0.9
            return self.add(rounded_rect(cx - rr, cy - rr, cx + rr, cy + rr, rr * P.dotround))
        if P.dot == 'diamond':
            q = r * 1.2
            return self.add([(cx, cy - q), (cx + q, cy), (cx, cy + q), (cx - q, cy)])
        return self.add(se_poly(cx - r, cy - r, cx + r, cy + r, 2.0))

    # ------------------------------------------------------------ cut helpers (on the current part)
    def cut_right_of(self, x, ylo=-BIG, yhi=BIG):
        return self.sub([(x, ylo), (BIG, ylo), (BIG, yhi), (x, yhi)])

    def cut_left_of(self, x, ylo=-BIG, yhi=BIG):
        return self.sub([(-BIG, ylo), (x, ylo), (x, yhi), (-BIG, yhi)])

    def cut_above(self, y, xlo=-BIG, xhi=BIG):
        return self.sub([(xlo, y), (xhi, y), (xhi, BIG), (xlo, BIG)])

    def cut_below(self, y, xlo=-BIG, xhi=BIG):
        return self.sub([(xlo, -BIG), (xhi, -BIG), (xhi, y), (xlo, y)])

    def cut_wedge(self, cx, cy, a0, a1):
        """Remove the angular sector a0..a1 (degrees, CCW from +x) seen from (cx, cy)."""
        pts = [(cx, cy)]
        steps = max(2, int(abs(a1 - a0) / 10) + 1)
        for i in range(steps + 1):
            a = math.radians(a0 + (a1 - a0) * i / steps)
            pts.append((cx + BIG * math.cos(a), cy + BIG * math.sin(a)))
        return self.sub(pts)

    def cut_halfplane(self, p, nrm):
        """Remove {x : (x - p) . nrm > 0}."""
        p = np.asarray(p, float)
        nrm = np.asarray(nrm, float)
        nrm = nrm / np.linalg.norm(nrm)
        d = np.array([-nrm[1], nrm[0]])
        a, b = p + d * BIG, p - d * BIG
        return self.sub([a, b, b + nrm * BIG, a + nrm * BIG])

    def keep_box(self, x0, y0, x1, y1):
        return self.keep([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])

    def add_polys(self, polys, sx=1.0, sy=None, dx=0.0, dy=0.0):
        """Add finished outlines (outer contours positive, holes negative) as one part, scaled and moved."""
        from tf.geom import area as _area
        sy = sx if sy is None else sy
        self.part()
        outs = [p for p in polys if _area(p) > 0]
        holes = [p for p in polys if _area(p) <= 0]
        for p in outs:
            self.add(np.column_stack([p[:, 0] * sx + dx, p[:, 1] * sy + dy]))
        for p in holes:
            self.sub(np.column_stack([p[:, 0] * sx + dx, p[:, 1] * sy + dy]))
        return self

    def sub_glyph(self, name, fn, **over):
        """Render another constructed glyph with this glyph's Style (optionally overridden) and return its outlines."""
        P = self.P
        if over:
            saved = {k: getattr(P, k) for k in over}
            for k_, v in over.items():
                setattr(P, k_, v)
        try:
            kk = K(P, name, self.case)
            fn(kk)
            polys = kk.render()
        finally:
            if over:
                for k_, v in saved.items():
                    setattr(P, k_, v)
        return polys

    # ------------------------------------------------------------ open bowls (c e s a ...)
    def term_cut(self, cx, cy, side, where, ap, rx, ry):
        """Open a ring on `side` ('r' or 'l'): `where` 'top' or 'bot' or 'both'. Terminal faces follow P.term:
        'h' horizontal, 'v' vertical, number = angle of the cut face from horizontal."""
        P = self.P
        term = (P.terms or {}).get(self.name, P.gterm)
        sg = 1 if side == 'r' else -1
        if where in ('top', 'both'):
            self._term(cx, cy, sg, 1, ap, rx, ry, term)
        if where in ('bot', 'both'):
            self._term(cx, cy, sg, -1, ap, rx, ry, term)

    def _term(self, cx, cy, sg, up, ap, rx, ry, term):
        # The terminal sits at parametric angle `ap` degrees from the horizontal axis (0 = fully closed side).
        a = math.radians(ap)
        x0, x1 = (cx, BIG) if sg > 0 else (-BIG, cx)
        # terminal position on the stroke's centre line
        rxc = max(rx - self.V / 2, 1.0)
        ryc = max(ry - self.H / 2, 1.0)
        if term == 'h':
            y = cy + up * ryc * math.sin(a)
            ylo, yhi = (cy - 1, y) if up > 0 else (y, cy + 1)
            self.sub([(x0, ylo), (x1, ylo), (x1, yhi), (x0, yhi)])
        elif term == 'v':
            x = cx + sg * max(rx - self.V, 1.0) * math.cos(a)
            if sg > 0:
                self.sub([(x, cy), (BIG, cy), (BIG, cy + up * BIG), (x, cy + up * BIG)])
            else:
                self.sub([(-BIG, cy), (x, cy), (x, cy + up * BIG), (-BIG, cy + up * BIG)])
        else:
            # cut face at `term` degrees: a half-plane through the terminal point
            px = cx + sg * rxc * math.cos(a)
            py = cy + up * ryc * math.sin(a)
            ang = math.radians(float(term))
            # normal pointing into the removed region (towards the open side and the centre line)
            nrm = np.array([sg * math.sin(ang), -up * math.cos(ang)])
            if nrm[0] * sg < 0:
                nrm = -nrm
            self.sub(_halfplane_quad((px, py), nrm, (cx, cy), sg, up))

    # ------------------------------------------------------------ render
    def render(self):
        P = self.P
        shapes = []
        for ops in self.parts:
            cur = []
            for op, poly in ops:
                if len(poly) < 3:
                    continue
                path = to_clip(orient(poly, True))
                if op == '+':
                    cur = union(cur + [path]) if cur else [path]
                elif op == '-':
                    if cur:
                        cur = boolean(cur, [path], pyclipper.CT_DIFFERENCE)
                else:
                    if cur:
                        cur = boolean(cur, [path], pyclipper.CT_INTERSECTION)
            shapes.extend(cur)
        res = union(shapes) if shapes else []
        if self.cuts and res:
            res = boolean(res, [to_clip(orient(c, True)) for c in self.cuts], pyclipper.CT_DIFFERENCE)
        for a in self.ands:
            if res:
                res = boolean(res, [to_clip(orient(a, True))], pyclipper.CT_INTERSECTION)
        r_out = min(P.corner, self.V * 0.3) if not self.is_mark else min(P.corner * 0.6, self.V * 0.25)
        r_out = min(r_out, getattr(self, 'corner_cap', r_out))
        if res and (r_out > 0 or P.softin > 0):
            res = soften(res, r_out, P.softin)
        out = normalize(res)
        if getattr(self, 'mirror', False):
            out = [np.column_stack([-p[::-1, 0], p[::-1, 1]]) for p in out]
        return out


def _halfplane_quad(p, nrm, c, sg, up):
    p = np.asarray(p, float)
    nrm = np.asarray(nrm, float)
    nrm = nrm / np.linalg.norm(nrm)
    d = np.array([-nrm[1], nrm[0]])
    a, b = p + d * BIG, p - d * BIG
    poly = np.array([a, b, b + nrm * BIG, a + nrm * BIG])
    # restrict to the quadrant of the terminal so the cut never reaches the other side of the letter
    qx0, qx1 = (c[0], BIG) if sg > 0 else (-BIG, c[0])
    qy0, qy1 = (c[1], BIG) if up > 0 else (-BIG, c[1])
    quad = [(qx0, qy0), (qx1, qy0), (qx1, qy1), (qx0, qy1)]
    res = boolean([to_clip(orient(poly, True))], [to_clip(quad)], pyclipper.CT_INTERSECTION)
    if not res:
        return np.array([(0, 0), (0, 0), (0, 0)], float)
    return from_clip(max(res, key=lambda q: abs(pyclipper.Area(q))))
