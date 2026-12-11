"""Glyph builder: the drawing primitives the letters are written in, and rendering to clean polygons.

A letter is written in ink-box units (left edge of the ink near x = 0). Straight parts are rectangles and slanted
quads with exact corners, curved parts are pen strokes (tf/pen.py), and everything is united with Clipper. In the
round-ended and broad-nib families the same calls become pen sweeps, whose ends stop short of the line by the pen's
own reach so a rounded stem still stands on the baseline and stops at the cap height.
"""
import copy
import math
import random
import zlib
import numpy as np
import pyclipper

from .geom import to_clip, from_clip, orient, union, boolean, circle, area
from .pen import (N, vec, unit, left, tangents, ribbon, centre, curve, bez, sweep, support, pen_width, ellipse_pen,
                  nib_pen, cut_polyline, fillet, notch, flatten)

BIG = 4000.0


class G:
    def __init__(self, P, name, case='lc', boxw=None, seed_name=None):
        if name in P.terms:
            P = copy.copy(P)
            P.term = P.terms[name]
        self.P = P
        self.name = name
        self.case = case
        self.st = self.s = P.stc if case in ('uc', 'fig') else P.st     # vertical stem
        self.h = P.hair(self.s)                                         # horizontal stroke
        self.o = P.ov
        self.boxw = boxw or {}
        self.parts = []      # clip paths
        self.subs = []       # polygons to subtract at the end
        self.clipbox = None  # (ymin, ymax)
        self.anchors = {}
        self.rng = random.Random(zlib.crc32(('%s|%s' % (seed_name or name, P.seed)).encode()))
        self.adv = None
        self.wused = None
        self.jit = P.jitter
        self.mode = P.ink     # 'flat' | 'round' | 'nib'
        self.is_mark = case == 'mark'
        if self.mode == 'round':
            self.pen = ellipse_pen(self.s, self.h)
        elif self.mode == 'nib':
            self.pen = nib_pen(P.nib[0] * (self.s / P.st), P.nib[1], P.nib[2])
        else:
            self.pen = None

    # ---------------------------------------------------------- sizes
    def w(self, default, of=None):
        """Ink width of the letter: the shipped one where the family locks it, else the style's own formula."""
        self.wused = self.boxw.get(of or self.name, default)
        return self.wused

    def ballr(self):
        """Radius of a ball terminal: the style's own, held to what the letter's height has room for."""
        P = self.P
        return min(self.s * P.ball, P.cap * 0.112 if self.case in ('uc', 'fig') else P.xh * 0.132)

    def lim(self, n, H, gap=0.105):
        """A letter with n horizontals in a height of H: thin them until the counters between them stay open."""
        self.h = min(self.h, H * (1 - (n - 1) * gap) / n)
        return self.h

    def lims(self, w, frac=0.385):
        """Thin the stems of a narrow letter until its counter stays open."""
        self.s = min(self.s, w * frac)
        return self.s

    def thin(self):
        """Width of the lighter diagonals (A's left leg, V's right)."""
        P = self.P
        if self.mode == 'round':
            return self.s               # one pen draws the whole letter
        if P.diag is not None:
            return self.s * P.diag
        return self.s * min(1.0, 1 - (1 - P.ratio) * 0.9)

    def tip(self):
        """Width of an arch where it leaves the stem: the heavier the letter, the finer, so the crotch stays open."""
        return self.s * max(0.22, min(0.62, self.P.join - 0.30))

    def a(self, key):
        """Angle of a terminal above (below) the middle of its bowl, in degrees."""
        P = self.P
        if P.angles and key in P.angles:
            return P.angles[key]
        base, rng = {'C': (26, 30), 'G': (26, 28), 'c': (28, 26), 'e': (26, 24), 'a': (30, 22), 's': (22, 28), '2': (26, 12),
                     '3': (28, 16), '6': (30, 16), 'g': (34, 18), 'J': (26, 18), 'j': (44, 18), 'r': (52, 10), 'f': (52, 10),
                     't': (40, 16), 'q': (20, 16)}[key]
        return base + rng * P.aperture

    # ---------------------------------------------------------- ink
    def _add(self, paths):
        self.parts.extend(paths)

    def poly(self, pts):
        self._add_poly(pts)

    def _add_poly(self, pts):
        pts = np.array(pts, float)
        self._add([to_clip(pts if area(pts) > 0 else pts[::-1])])

    def small(self, f):
        """A finer nib for small signs (broad-nib families, whose pen does not follow the widths asked for)."""
        if self.mode == 'nib':
            self.pen = self.pen * f
            self.s *= f
            self.h *= f

    def cut(self, pts):
        self.subs.append(np.array(pts, float))

    def clip(self, ymin=None, ymax=None):
        self.clipbox = (ymin, ymax)

    def wiggle(self, nodes):
        """Hand-drawn families: strokes vary a little in weight. (Their wobble is put on the finished letter, so that
        strokes which meet still meet.)"""
        j = self.jit
        if j <= 0 or self.is_mark:
            return nodes
        return [N(n.x, n.y, n.t, None if n.w is None else n.w * (1 + self.rng.gauss(0, 1) * 0.05 * j), n.k) for n in nodes]

    def widths(self, nodes, closed=False):
        T = tangents(nodes, closed)
        out = []
        for nd, t in zip(nodes, T):
            if nd.w is not None:
                out.append(nd.w)
            elif self.pen is not None:
                out.append(pen_width(self.pen, t))
            else:
                out.append(self.P.penw(self.s, self.h, t))
        return out

    def rib(self, nodes, c0='S', c1='S', closed=False, k=None):
        """A stroke. Caps: 'S' a real end, 'none' an end buried in another stroke, ('T', deg) a terminal cut from a
        quarter bowl at deg degrees from its horizontal axis, ('x', v) / ('y', v) cut on a vertical / horizontal line."""
        P = self.P
        nodes = [N(*n) if isinstance(n, tuple) else n for n in nodes]
        nodes = self.wiggle(nodes)
        W = self.widths(nodes, closed)
        k = P.sq if k is None else k
        if self.mode == 'round':
            # from here on widths are sizes of the pen (1 = the letter's own)
            self.pen = ellipse_pen(self.s, self.h)
            W = [self.even(w / pen_width(self.pen, t)) for w, t in zip(W, tangents(nodes, closed))]
        if self.pen is None:
            pieces = [[to_clip(orient(p, True))] for p in ribbon(nodes, W, k, P.chamfer, closed, P.stress_shift(self.s, self.h))]
            if not closed:
                for which, cap in ((0, c0), (-1, c1)):
                    pl = self._plane(nodes, W, k, cap, which)
                    if pl is None:
                        continue
                    p, nrm, ball = pl
                    half = to_clip([p + left(nrm) * BIG, p - left(nrm) * BIG, p - left(nrm) * BIG + nrm * BIG, p + left(nrm) * BIG + nrm * BIG])
                    pieces[which] = boolean(pieces[which], [half], pyclipper.CT_INTERSECTION)
                    if ball is not None:
                        # the ball rolls off the outer edge: tangent to it exactly where the stroke is cut
                        m, r = ball
                        ends = [q for q in np.vstack([from_clip(c) for c in pieces[which]]) if abs(np.dot(q - p, nrm)) < 0.2]
                        e = min(ends, key=lambda q: np.dot(q, m)) if ends else p
                        pieces[which] = union(pieces[which] + [to_clip(circle(e + m * r, r, 144))])
            for pc in pieces:
                self._add(pc)
            return
        segs = centre(nodes, W, k, P.chamfer, closed)
        pts = np.vstack([segs[0][0]] + [s[0][1:] for s in segs[1:]])
        wid = np.concatenate([segs[0][1]] + [s[1][1:] for s in segs[1:]])
        if not closed:
            for at_end, cap in ((False, c0), (True, c1)):
                pts, wid = self._stop(nodes, pts, wid, k, cap, at_end)
        sc = np.array(wid, float) if self.mode == 'round' else np.ones(len(pts))
        prof = self._profile(closed)
        if prof is not None:
            d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
            sc = sc * np.array([prof(x) for x in (d / max(d[-1], 1e-9))])
        paths = sweep(pts, sc, self.pen)
        self._add(paths)

    # where a trimmed end is cut: point, inward normal and (ball terminals) the ball
    def _quarter(self, nodes, W, k, cap, which):
        i, j = (0, 1) if which == 0 else (len(nodes) - 1, len(nodes) - 2)
        a, b = nodes[i], nodes[j]           # a: the end at the side of the bowl, b: the top or bottom of the bowl
        T = tangents(nodes)
        kk = a.k if a.k is not None else (b.k if b.k is not None else k)
        seg = curve(np.array([b.x, b.y]), T[j] * (1 if which == -1 else -1), np.array([a.x, a.y]),
                    T[i] * (1 if which == -1 else -1), kk, self.P.chamfer)
        deg = abs(cap[1])
        cx, cy = b.x, a.y
        rx, ry = a.x - b.x, b.y - a.y
        best = None
        pts = []
        for sg in seg:
            for q in range(41):
                t = q / 40
                p = bez(sg[1:], t) if sg[0] == 'C' else sg[1] + (sg[2] - sg[1]) * t
                pts.append(p)
        for q in range(1, len(pts)):
            p = pts[q]
            ang = math.degrees(math.atan2((p[1] - cy) / ry if abs(ry) > 1e-6 else 0, (p[0] - cx) / rx if abs(rx) > 1e-6 else 0))
            e = abs(ang - deg)
            if best is None or e < best[0]:
                best = (e, p, unit(p - pts[q - 1]), q / len(pts))
        _, p, d, frac = best
        return p, d, np.array([math.copysign(1, rx), math.copysign(1, ry)]), np.array([cx, cy]), W[j] + (W[i] - W[j]) * frac

    def _plane(self, nodes, W, k, cap, which):
        if not isinstance(cap, tuple):
            return None
        if cap[0] in ('x', 'y'):
            j = 0 if which == 0 else len(nodes) - 1
            n = nodes[1] if which == 0 else nodes[-2]
            e = nodes[j]
            if cap[0] == 'x':
                p = np.array([cap[1], e.y])
                return p, np.array([1.0 if n.x > cap[1] else -1.0, 0.0]), None
            p = np.array([e.x, cap[1]])
            return p, np.array([0.0, 1.0 if n.y > cap[1] else -1.0]), None
        p, d, sg, c, w = self._quarter(nodes, W, k, cap, which)
        term = cap[2] if len(cap) > 2 else self.P.term
        ball = None
        if isinstance(term, tuple) and abs(term[1]) <= 12:
            # a level cut close to the inside of the bowl would leave a nick or a sliver: bring it flush
            nb = nodes[1] if which == 0 else nodes[-2]
            inner = nb.y - sg[1] * W[1 if which == 0 else len(nodes) - 2] / 2
            if (inner - p[1]) * sg[1] < self.P.cap * 0.045:
                return np.array([p[0], inner]), np.array([0.0, sg[1]]), None
        if isinstance(term, tuple) and abs(term[1]) >= 78:
            # an upright cut must stay inside the counter, or it would close the letter
            e = nodes[0] if which == 0 else nodes[-1]
            x = c[0] + sg[0] * (abs(e.x - c[0]) - W[0 if which == 0 else len(nodes) - 1] / 2) * 0.62
            if (p[0] - x) * sg[0] > 0:
                return np.array([x, p[1]]), np.array([-sg[0], 0.0]), None
        if isinstance(term, tuple):
            ang = math.radians(term[1])
            line = np.array([math.cos(ang) * sg[0], math.sin(ang) * sg[1]])
            # never cut nearly along the stroke: turn the cut until it meets the stroke at a fair angle
            lo = 34.0
            for _ in range(30):
                cr = abs(line[0] * d[1] - line[1] * d[0])
                if cr >= math.sin(math.radians(lo)):
                    break
                perp = left(d)
                if np.dot(perp, line) < 0:
                    perp = -perp
                line = unit(line * 0.85 + perp * 0.15)
            nrm = left(line)
        else:
            nrm = np.array(d)
        if np.dot(nrm, d) > 0:
            nrm = -nrm
        if term == 'ball':
            r = self.ballr()
            inward = unit(c - p)
            m = left(d)
            if np.dot(m, inward) < 0:
                m = -m
            ball = (m, r)
        return np.array(p), np.array(nrm), ball

    def _stop(self, nodes, pts, wid, k, cap, at_end):
        """Shorten a swept stroke so the pen's edge, not its centre, lands on the line."""
        if isinstance(cap, tuple):
            if cap[0] in ('x', 'y'):
                ax = 0 if cap[0] == 'x' else 1
                q = pts if at_end else pts[::-1]
                w = wid if at_end else wid[::-1]
                side = np.sign(q[0][ax] - cap[1]) or 1
                keep = [i for i in range(len(q)) if (q[i][ax] - cap[1]) * side > 0]
                last = 0
                for i in range(len(q)):
                    if (q[i][ax] - cap[1]) * side > 0:
                        last = i
                    elif i > len(q) * 0.5:
                        break
                if last + 1 < len(q):
                    t = (cap[1] - q[last][ax]) / (q[last + 1][ax] - q[last][ax] + 1e-9)
                    q = np.vstack([q[:last + 1], q[last] + (q[last + 1] - q[last]) * t])
                    w = np.r_[w[:last + 1], w[last]]
                pts, wid = (q, w) if at_end else (q[::-1], w[::-1])
            else:
                which = -1 if at_end else 0
                p, d, sg, c, _ = self._quarter(nodes, wid if len(wid) == len(nodes) else [0] * len(nodes), k, cap, which)
                i = int(np.argmin(np.linalg.norm(pts - p, axis=1)))
                if at_end:
                    i = max(i, 2)
                    pts, wid = np.vstack([pts[:i], p]), wid[:i + 1]
                else:
                    i = min(i, len(pts) - 3)
                    pts, wid = np.vstack([p, pts[i + 1:]]), wid[i:]
        elif cap == 'none':
            return pts, wid
        u = unit(pts[-1] - pts[-2]) if at_end else unit(pts[0] - pts[1])
        w = wid[-1] if at_end else wid[0]
        sc = w if self.mode == 'round' else 1.0
        return cut_polyline(pts, wid, max(0.0, support(self.pen, u) * sc), at_end)

    def _profile(self, closed):
        """Width along a swept stroke (s = 0..1). swell: a balloon sausage, fatter in the middle. brush: lands with
        pressure, carries, lifts into a taper; seeded, so repeated letters are not identical."""
        P = self.P
        if self.is_mark or closed or (not P.swell and not P.brush):
            return None
        sw, br = P.swell, P.brush
        press = 1.0 + br * (0.05 + 0.07 * self.rng.random())
        lift = br * (0.16 + 0.10 * self.rng.random())

        def f(s):
            m = 1.0
            if sw:
                m *= 1.0 - sw * 0.5 * (1 - math.sin(math.pi * min(1.0, max(0.0, s))))
            if br:
                m *= 1 + (press - 1) * max(0.0, 1 - s / 0.4)
                if s > 0.5:
                    m *= 1 - lift * ((s - 0.5) / 0.5) ** 1.5
            return m
        return f

    # ---------------------------------------------------------- straight parts
    def soft(self):
        return self.pen is not None

    @staticmethod
    def even(r):
        """Size of the pen for a stroke r times its natural width. Near enough is the letter's own pen: strokes drawn
        with one pen meet without a bump."""
        if 0.86 <= r <= 1.22:
            return 1.0
        return r + (1 - 0.86) * max(0.0, (r - 0.6) / 0.26) if r < 0.86 else r

    def reach(self, w=None):
        """How far above its path the pen's ink goes: a stroke w thick that stops at a line ends this far inside it.
        Two strokes that meet in a point start from the same centre, or the rounder end shows as a bump."""
        if self.pen is None:
            return 0.0
        if self.mode == 'round':
            self.pen = ellipse_pen(self.s, self.h)
        r = support(self.pen, np.array([0.0, 1.0]))
        return r * self.even(w / pen_width(self.pen, np.array([0.0, 1.0]))) if self.mode == 'round' and w else r

    def vst(self, x0, y0, y1, w=None, c0='S', c1='S'):
        """Vertical stem, left edge at x0."""
        w = self.s if w is None else w
        if self.soft():
            self.rib([(x0 + w / 2, y0, 'v', w), (x0 + w / 2, y1, 'v', w)], c0, c1)
        else:
            self.poly([(x0, y0), (x0 + w, y0), (x0 + w, y1), (x0, y1)])

    def hst(self, x0, x1, y0, h=None, c0='S', c1='S'):
        """Horizontal bar, lower edge at y0."""
        h = self.h if h is None else h
        if self.soft():
            # (an end hidden in a stem stays clear of its far edge, however heavily the brush lands)
            in_ = self.s * 0.2 * self.P.brush
            x0, x1 = x0 + (in_ if c0 == 'none' else 0), x1 - (in_ if c1 == 'none' else 0)
            self.rib([(x0, y0 + h / 2, 'h', h), (x1, y0 + h / 2, 'h', h)], c0, c1)
        else:
            self.poly([(x0, y0), (x1, y0), (x1, y0 + h), (x0, y0 + h)])

    def hd(self, w, dx, dy):
        """Horizontal width of a slanted stroke w thick whose body runs dx across and dy up, cut level at both ends."""
        dy = abs(dy)
        dx = abs(dx)
        q = w
        for _ in range(12):
            r = max(dx - q, 0.0) if dx > 0 else 0.0
            q = w * math.hypot(r, dy) / dy
        return min(q, w * 2.2)

    def slab(self, xb, yb, xt, yt, hd, c0='S', c1='S', w=None):
        """Slanted stroke with level ends: lower left corner (xb, yb), upper left (xt, yt), hd wide."""
        if self.soft():
            a = math.degrees(math.atan2(yt - yb, xt - xb))
            ww = w if w is not None else hd * abs(math.sin(math.radians(a)))
            self.rib([(xb + hd / 2, yb, a, ww), (xt + hd / 2, yt, a, ww)], c0, c1)
        else:
            self.poly([(xb, yb), (xb + hd, yb), (xt + hd, yt), (xt, yt)])

    def quadclip(self, pts, *quads):
        """A polygon cut to each of the convex quads in turn."""
        res = [to_clip(orient(np.array(pts, float), True))]
        for q in quads:
            res = boolean(res, [to_clip(orient(np.array(q, float), True))], pyclipper.CT_INTERSECTION)
        for r in res:
            self.poly(from_clip(r))

    def flatw(self, hl, hr):
        """How wide the flat tip of an apex is."""
        P = self.P
        if P.apexw is not None:
            return P.apexw * self.s
        m = (hl + hr) / 2
        return {'flat': m * 0.96, 'point': m * 0.22, 'over': m * 0.4}[P.apex]

    def vee(self, x0, x1, yopen, ytip, wl, wr, tip=None, cap='S'):
        """Two legs from an open side (x0..x1 at yopen) to a tip at ytip: a V when ytip is below, a lambda when above.
        Returns (hl, hr, tip width, yc) with yc the height where the inner edges meet."""
        H = abs(ytip - yopen)
        cx = (x0 + x1) / 2
        t = self.s
        for _ in range(4):
            hl = wl * math.hypot(max(cx - t / 2 - x0, 1), H) / H
            hr = wr * math.hypot(max(x1 - cx - t / 2, 1), H) / H
            t = self.flatw(hl, hr) if tip is None else tip
        yc = (x1 - x0 - hl - hr) / max(x1 - x0 - t, 1) * H
        yc = yopen + math.copysign(min(yc, H), ytip - yopen)
        if self.soft():
            yt = ytip + math.copysign(self.reach(max(wl, wr)), yopen - ytip)
            for x, hw_ in ((x0 + hl / 2, wl), (x1 - hr / 2, wr)):
                a = math.degrees(math.atan2(yt - yopen, cx - x))
                self.rib([(x, yopen, a, hw_), (cx, yt, a, hw_)], cap, 'none' if self.pen is not None else 'S')
        else:
            quad = [(x0, yopen), (x1, yopen), (cx + t / 2, ytip), (cx - t / 2, ytip)]
            self.quadclip([(x0, yopen), (x0 + hl, yopen), (cx - t / 2 + hl, ytip), (cx - t / 2, ytip)], quad)
            self.quadclip([(x1 - hr, yopen), (x1, yopen), (cx + t / 2, ytip), (cx + t / 2 - hr, ytip)], quad)
        return hl, hr, t, yc

    # ---------------------------------------------------------- bowls
    def ring(self, x0, y0, x1, y1, l=None, r=None, t=None, b=None, k=None):
        s, h = self.s, self.h
        l = s * 1.03 if l is None else l
        r = s * 1.03 if r is None else r
        t = h if t is None else t
        b = h if b is None else b
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        self.rib([N(x1 - r / 2, cy, 'v', r), N(cx, y1 - t / 2, 'h', t), N(x0 + l / 2, cy, 'v', l), N(cx, y0 + b / 2, 'h', b)], closed=True, k=k)

    def inrad(self, cw, ch):
        """Horizontal radius of the inside of a D-shaped bowl whose counter is cw wide and ch high."""
        return min(cw * 0.86, ch / 2 * 1.12 * self.P.bowlr)

    def dbowl(self, xs, x1, y0, y1, r=None, t=None, b=None, start=None):
        """D-shaped bowl: bars from xs out to a half round whose right edge is x1. start: where the bars begin."""
        s, h = self.s, self.h
        r = s * 1.03 if r is None else r
        t = h if t is None else t
        b = h if b is None else b
        if start is None:
            # a round stroke reaches back half its own thickness: keep that inside the stem
            start = xs - s * 0.5 if not self.soft() else xs - min(s * 0.5, max(s - max(t, b) / 2 - s * (0.1 + 0.2 * self.P.brush), s * 0.12))
        bx = x1 - r - self.inrad(x1 - r - xs, y1 - y0 - t - b)
        bx = max(bx, xs + (x1 - xs) * 0.06)
        self.rib([N(start, y1 - t / 2, 'h', t), N(bx, y1 - t / 2, 'h', t), N(x1 - r / 2, (y0 + y1) / 2, 'v', r),
                  N(bx, y0 + b / 2, 'h', b), N(start, y0 + b / 2, 'h', b)], 'none', 'none')
        return bx

    def copen(self, x0, y0, x1, y1, a0, a1, l=None, r=None, x1b=None):
        """A bowl open on the right: upper terminal at a0, lower at a1 degrees."""
        s, h = self.s, self.h
        l = s * 1.03 if l is None else l
        r = s if r is None else r
        if self.P.term == 'ball':
            r = h * 1.15
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        xb = x1 if x1b is None else x1b
        self.rib([N(x1 - r / 2, cy, 'v', r), N(cx, y1 - h / 2, 'h', h), N(x0 + l / 2, cy, 'v', l), N(cx, y0 + h / 2, 'h', h),
                  N(xb - r / 2, cy, 'v', r)], ('T', a0), ('T', a1) if self.P.term != 'ball' else ('T', a1, 'flat'))

    def dot(self, cx, cy, r=None):
        P = self.P
        r = r or self.st * P.dotr
        if P.dot == 'square':
            q = r * 0.9
            self._add([to_clip([(cx - q, cy - q), (cx + q, cy - q), (cx + q, cy + q), (cx - q, cy + q)])])
        elif P.dot == 'diamond':
            q = r * 1.22
            self._add([to_clip([(cx, cy - q), (cx + q, cy), (cx, cy + q), (cx - q, cy)])])
        else:
            self._add([to_clip(circle((cx, cy), r, 144))])

    # ---------------------------------------------------------- serifs
    def serif(self, x, y, where='foot', side='both', w=None, scale=1.0, lean=0.0, inner=None):
        """where: 'foot' (sits on y, grows up), 'head' (hangs from y), 'flag' (top left of a lowercase stem),
        'beak' (vertical serif at an arm end; x is the arm end, y its outer edge). x is the stem's centre.
        lean: how far the stroke moves sideways per unit away from the serif line (diagonals).
        inner: ('l' or 'r', length) caps the serif on that side."""
        P = self.P
        if P.serif == 'none':
            return
        s = w if w is not None else self.s
        L = P.sl * scale
        T = P.sth * scale
        up = 1 if where == 'foot' else -1
        if where == 'flag':
            xl, xr = x - s / 2, x + s / 2
            if P.serif == 'slab':
                self.poly([(xl - L * 1.1, y), (x, y), (x, y - T), (xl - L * 1.1, y - T)])
            elif P.serif == 'wedge':
                self.poly([(xl - L * 1.1, y - T * 0.5), (xl, y), (x, y), (x, y - T * 2.6), (xl, y - T * 2.6)])
            elif P.serif == 'hair':
                th = max(T, 9)
                self.poly([(xl - L * 0.95, y), (x, y), (x, y - th), (xl - L * 0.95, y - th)])
            else:
                th = T
                drop = L * 0.34
                self.poly([(xl - L * 0.95, y - drop), (xl, y), (x, y), (x, y - drop - th * 2.4), (xl, y - drop - th * 2.1), (xl - L * 0.95, y - drop - th * 0.75)])
            return
        if where == 'beak':
            th = self.h
            sgn = 1 if y > 0 else -1
            drop = max(P.sl * 0.95 * scale, self.s * 0.30 * scale)
            if P.serif == 'slab':
                bw = max(T * 0.82, self.s * 0.34)
                self.poly([(x - bw, y), (x, y), (x, y - sgn * (th + drop)), (x - bw, y - sgn * (th + drop))])
            elif P.serif == 'hair':
                bw = max(self.s * 0.36, th * 1.6)
                self.poly([(x - bw, y), (x, y), (x, y - sgn * (th + drop * 1.9))])
            else:
                bw = max(self.s * 0.42, th * 0.8)
                self.poly([(x - bw * 1.5, y), (x, y), (x, y - sgn * (th + drop)), (x - bw * 0.42, y - sgn * (th + drop)), (x - bw * 1.5, y - sgn * th * 0.8)])
            return
        for sd in (('l', 'r') if side == 'both' else (side,)):
            sg = -1 if sd == 'l' else 1
            xe = x + sg * s / 2
            xo = xe + sg * (min(L, inner[1]) if inner and inner[0] == sd else L)
            if inner and inner[0] == sd and inner[1] < 14:
                continue
            if P.serif == 'slab':
                k = lean * T / 2
                if abs(sg * (xo - xe) - sg * k) < 18 and lean:
                    xo = xe + k         # hardly clears the leaning stroke: end flush with it
                pts = [(x, y), (xo + k, y), (xo + k, y + up * T), (x + k, y + up * T)]
            elif P.serif == 'wedge':
                k = lean * T * 2.6
                pts = [(x, y), (xo, y), (xe + k, y + up * T * 2.6), (x + k, y + up * T * 2.6)]
            else:
                th = T if P.serif == 'bracket' else max(T, 9)
                bh = th + L * (0.85 if P.serif == 'bracket' else 0.34)
                if sg * (xo - xe - lean * bh) < 12:
                    # the stroke leans out over its own serif: no bracket, and no stub either
                    if sg * (xo - xe - lean * th) < 12:
                        xo = xe + lean * th
                        self.poly([(x, y), (xe, y), (xo, y + up * th), (x, y + up * th)])
                    else:
                        self.poly([(x, y), (xo, y), (xo, y + up * th), (x, y + up * th)])
                    continue
                pts = [(x, y), (xo, y), (xo, y + up * th)]
                br = curve(np.array([xo, y + up * th]), np.array([-sg, 0.0]), np.array([xe + lean * bh, y + up * bh]),
                           unit([lean, float(up)]), 0.62)
                pts += [tuple(q) for q in flatten(br, 2.0)[1:]]
                pts += [(x + lean * bh, y + up * bh)]
            self.poly(pts)

    # ---------------------------------------------------------- render
    def render(self):
        P = self.P
        res = union(self.parts) if self.parts else []
        if self.subs and res:
            res = boolean(res, [to_clip(orient(s, True)) for s in self.subs], pyclipper.CT_DIFFERENCE)
        if self.clipbox:
            y0, y1 = self.clipbox
            y0 = -3000 if y0 is None else y0
            y1 = 3000 if y1 is None else y1
            res = boolean(res, [to_clip([(-3000, y0), (6000, y0), (6000, y1), (-3000, y1)])], pyclipper.CT_INTERSECTION)
        polys = normalize(res)
        if self.jit > 0 and polys and not self.is_mark:
            # an unsteady hand, then the whole letter sits a little off: tilt and baseline bounce
            j = self.jit
            polys = wobble(polys, self.rng, 16.0 * j * (P.shake / 900.0) ** 0.8, P.shake)
            ang = math.radians(self.rng.gauss(0, 1) * 2.2 * j)
            dy = self.rng.gauss(0, 1) * 9 * j
            allx = np.vstack(polys)[:, 0]
            c = np.array([(allx.min() + allx.max()) / 2, P.xh / 2])
            R = np.array([[math.cos(ang), math.sin(ang)], [-math.sin(ang), math.cos(ang)]])
            polys = [(p - c) @ R + c + np.array([0.0, dy]) for p in polys]
        if P.trap and not self.is_mark and self.case != 'sym' and self.name not in ('rupee', 'sterling', 'euro', 'yen', 'cent', 'dollar'):
            polys = notch(polys, self.s * 0.36 * P.trap, 26.0, 62.0)
        r, ri = P.corner, P.softin
        if polys and (r > 0 or ri > 0):
            polys = normalize([to_clip(fillet(deledge(p), min(r, self.s * 0.5), ri)) for p in polys])
        if P.lift:
            polys = [p + np.array([0.0, P.lift]) for p in polys]
        return tidy(polys, P.st)


def wobble(polys, rng, amp, wave):
    """Bend a whole letter by a smooth random field: the line shakes but the strokes stay joined."""
    waves = []
    for axis in (0, 1):
        for _ in range(4):
            th = rng.uniform(0, 2 * math.pi)
            k = 2 * math.pi / (wave * rng.uniform(0.75, 1.5))
            waves.append((axis, k * math.cos(th), k * math.sin(th), rng.uniform(0, 2 * math.pi)))
    out = []
    for p in polys:
        q = np.roll(p, -1, axis=0)
        dense = []
        for a, b in zip(p, q):
            n = max(1, int(math.ceil(np.linalg.norm(b - a) / 12.0)))
            dense.extend(a + (b - a) * i / n for i in range(n))
        d = np.array(dense)
        off = np.zeros_like(d)
        for axis, kx, ky, ph in waves:
            off[:, axis] += 0.6 * np.sin(d[:, 0] * kx + d[:, 1] * ky + ph)
        out.append(d + off * amp)
    return out


def tidy(polys, st):
    """Drop specks and pinholes no pen would leave: nothing smaller than a full stop's worth of a hairline."""
    tiny = max(30.0, (st * 0.09) ** 2)
    return [deledge(p) for p in polys if abs(area(p)) > tiny]


def deledge(poly, size=8.0):
    """Melt the little ledges that are left where two strokes meet almost, but not quite, edge to edge."""
    poly = np.asarray(poly, float)
    for _ in range(24):
        n = len(poly)
        if n < 6:
            return poly
        seg = np.roll(poly, -1, axis=0) - poly
        L = np.hypot(seg[:, 0], seg[:, 1])
        if L.min() < 1e-6:
            poly = poly[L > 1e-6]
            continue
        u = seg / L[:, None]
        v = np.roll(u, 1, axis=0)
        turn = np.degrees(np.arctan2(v[:, 0] * u[:, 1] - v[:, 1] * u[:, 0], (u * v).sum(1)))
        hit = None
        for i in np.flatnonzero(np.abs(turn) >= 20):
            d, j, net = 0.0, i, turn[i]
            while d < size * 1.6:
                d += L[j]
                j = (j + 1) % n
                if d >= size * 1.6 or j == i:
                    break
                net += turn[j]
                if abs(turn[j]) >= 20 and turn[j] * turn[i] < 0 and abs(net) >= 50 and n > 8:
                    # a nick in the point of a crotch or a spur: the point itself is enough
                    poly = np.delete(poly, i if abs(turn[i]) < abs(turn[j]) else j, axis=0)
                    hit = 'cut'
                    break
                if abs(turn[j]) >= 20 and turn[j] * turn[i] < 0 and abs(net) < 50 and d < size:
                    hit = (i, j, d)
                    break
            if hit:
                break
        if not hit:
            return poly
        if hit == 'cut':
            continue
        i, j, d = hit
        run = min(44.0, 7.0 * d + 8.0)

        def walk(k, step):
            """The point `run` away along the outline, stopping short of the next corner."""
            got, pts = 0.0, []
            while True:
                q = k + step
                a, b = poly[k % n], poly[q % n]
                m = float(np.hypot(*(b - a)))
                if got + m >= run:
                    return a + (b - a) * (run - got) / m, q if step > 0 else q, pts
                got += m
                if abs(turn[q % n]) >= 20 or len(pts) > n // 2:
                    return a + (b - a) * 0.5, q, pts
                pts.append(q % n)
                k = q
        A, ka, _ = walk(i, -1)
        B, kb, _ = walk(j, 1)
        ta, tb = u[(ka) % n], u[(kb - 1) % n]
        ch = float(np.hypot(*(B - A)))
        if ch < 1e-6:
            return poly
        c = (A, A + ta * ch / 3, B - tb * ch / 3, B)
        mid_ = [bez(c, t) for t in np.linspace(0, 1, 11)]
        # keep the vertices from kb round to ka
        keep, k = [], kb % n
        while True:
            keep.append(poly[k])
            if k == ka % n:
                break
            k = (k + 1) % n
            if len(keep) > n:
                break
        poly = np.array(keep + mid_)
    return poly


def normalize(paths):
    """Re-run a union through a PolyTree so outers are positive (CCW, y-up) and holes negative."""
    pc = pyclipper.Pyclipper()
    ok = False
    for p in paths:
        if len(p) >= 3:
            try:
                pc.AddPath(p, pyclipper.PT_SUBJECT, True)
                ok = True
            except pyclipper.ClipperException:
                pass
    if not ok:
        return []
    tree = pc.Execute2(pyclipper.CT_UNION, pyclipper.PFT_NONZERO, pyclipper.PFT_NONZERO)
    out = []

    def walk(node):
        for ch in node.Childs:
            poly = from_clip(ch.Contour)
            if len(poly) >= 3 and abs(area(poly)) > 4:
                out.append(orient(poly, not ch.IsHole))
            walk(ch)
    walk(tree)
    return out
