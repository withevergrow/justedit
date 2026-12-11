"""The pen: centre-line strokes to clean outlines.

Two ways to ink a stroke, picked by the style:

  ribbon   (flat-ended families) The two edges of a stroke are curves of their own: each skeleton node is pushed
           out to the left and to the right by half the stroke's width there, and a new Bezier with the same tangents
           and the same tension is drawn through the pushed-out nodes. Offsetting sampled points instead makes the
           inner edge fold over itself wherever the curve is tighter than the stroke is thick, which is what tore
           the counters and joins of the heavy weights.
  sweep    (round-ended and broad-nib families) A convex pen shape is dragged along the centre line: the ink is the
           union of the hulls of neighbouring positions. Ends come out as the pen's own shape.

A stroke is inked one segment at a time, so a terminal is simply a quarter bowl cut by a straight line.
"""
import math
import numpy as np
import pyclipper

from .geom import to_clip, from_clip, union, boolean, area, orient

K90 = 0.5523  # Bezier handle length of a quarter circle


class N:
    """Skeleton node. t = tangent axis: 'h', 'v' or degrees; w = stroke width here in units (None: the pen's own
    width in that direction); k = curve tension override for the segments that touch it."""
    __slots__ = ('x', 'y', 't', 'w', 'k')

    def __init__(self, x, y, t=None, w=None, k=None):
        self.x, self.y, self.t, self.w, self.k = float(x), float(y), t, w, k


def vec(t):
    if t == 'h':
        return np.array([1.0, 0.0])
    if t == 'v':
        return np.array([0.0, 1.0])
    a = math.radians(t)
    return np.array([math.cos(a), math.sin(a)])


def unit(v):
    n = math.hypot(v[0], v[1])
    return np.array(v, float) / n if n > 1e-9 else np.array([1.0, 0.0])


def left(d):
    return np.array([-d[1], d[0]])


def tangents(nodes, closed=False):
    """Unit tangent of every node in the direction of travel."""
    n = len(nodes)
    out = []
    for i, nd in enumerate(nodes):
        a = nodes[i - 1] if (i > 0 or closed) else nd
        b = nodes[(i + 1) % n] if (i < n - 1 or closed) else nd
        ref = np.array([b.x - a.x, b.y - a.y])
        t = unit(ref) if nd.t is None else vec(nd.t)
        if np.dot(t, ref) < 0:
            t = -t
        out.append(t)
    return out


def turn_tension(th):
    """Handle length as a fraction of the way to the corner of the tangents, for a circular arc turning th radians."""
    if th < 1e-3:
        return 2.0 / 3
    return (4.0 / 3) * math.tan(th / 4) / math.tan(th / 2)


def curve(p0, t0, p3, t3, k=K90, chamfer=0.0):
    """One edge from p0 (leaving along t0) to p3 (arriving along t3)."""
    chord = p3 - p0
    d = float(np.linalg.norm(chord))
    if d < 0.02:
        return [('L', p0, p3)]
    cr = t0[0] * t3[1] - t0[1] * t3[0]
    u0 = float(np.dot(t0, chord)) / d
    u3 = float(np.dot(t3, chord)) / d
    if abs(cr) < 0.02:
        if u0 > 0.9995:
            return [('L', p0, p3)]
    else:
        M = np.array([[t0[0], t3[0]], [t0[1], t3[1]]])
        s, u = np.linalg.solve(M, chord)
        if s > 0.015 * d and u > 0.015 * d:
            corner = p0 + t0 * s
            if chamfer > 0:
                return [('L', p0, p0 + (corner - p0) * (1 - chamfer)),
                        ('L', p0 + (corner - p0) * (1 - chamfer), p3 + (corner - p3) * (1 - chamfer)),
                        ('L', p3 + (corner - p3) * (1 - chamfer), p3)]
            th = math.acos(max(-1.0, min(1.0, float(np.dot(t0, t3)))))
            if k > 1:
                # a box: straight sides and a corner of radius (2 - k) times the shorter side
                r = min(s, u) * (2 - k)
                a, b = corner - t0 * r, corner + t3 * r
                return [sg for sg in (('L', p0, a), ('C', a, a + t0 * r * 0.6, b - t3 * r * 0.6, b), ('L', b, p3)) if np.linalg.norm(sg[-1] - sg[1]) > 0.02]
            kk = min(0.97, k * turn_tension(th) / K90)
            return [('C', p0, p0 + t0 * s * kk, p3 - t3 * u * kk, p3)]
    if u0 <= 0.05 or u3 <= 0.05 or chamfer > 0:
        return [('L', p0, p3)]
    return [('C', p0, p0 + t0 * d * 0.42, p3 - t3 * d * 0.42, p3)]


def bez(c, t):
    p0, c1, c2, p3 = c
    m = 1 - t
    return m ** 3 * p0 + 3 * m * m * t * c1 + 3 * m * t * t * c2 + t ** 3 * p3


def flatten(segs, step=2.0, least=10):
    """Polyline through a run of edge segments."""
    pts = [segs[0][1]]
    for sg in segs:
        if sg[0] == 'L':
            pts.append(sg[2])
        else:
            c = sg[1:]
            L = sum(float(np.linalg.norm(c[i + 1] - c[i])) for i in range(3))
            n = max(least, min(90, int(L / step)))
            pts += [bez(c, i / n) for i in range(1, n + 1)]
    return np.array(pts)


# ------------------------------------------------------------------ ribbon
def ribbon(nodes, widths, k, chamfer=0.0, closed=False, stress=0.0):
    """List of simple polygons, one per segment. stress: how far the inner edge is turned round the bowl (units
    along the stroke), which tilts the axis of contrast the way a broad pen does."""
    T = tangents(nodes, closed)
    n = len(nodes)
    P = [np.array([nd.x, nd.y]) for nd in nodes]
    Le = [P[i] + left(T[i]) * widths[i] / 2 for i in range(n)]
    Re = [P[i] - left(T[i]) * widths[i] / 2 for i in range(n)]
    if stress:
        for i in range(n):
            if not closed and i in (0, n - 1):
                continue
            a, b = T[i - 1], T[(i + 1) % n]
            tn = (a[0] * T[i][1] - a[1] * T[i][0]) + (T[i][0] * b[1] - T[i][1] * b[0])
            if abs(tn) < 0.6:
                continue
            if tn > 0:
                Le[i] = Le[i] + T[i] * stress
                Re[i] = Re[i] - T[i] * stress * 0.45
            else:
                Re[i] = Re[i] - T[i] * stress
                Le[i] = Le[i] + T[i] * stress * 0.45
    out = []
    pairs = [(i, i + 1) for i in range(n - 1)] + ([(n - 1, 0)] if closed else [])
    for i, j in pairs:
        kk = nodes[i].k if nodes[i].k is not None else (nodes[j].k if nodes[j].k is not None else k)
        lf = flatten(curve(Le[i], T[i], Le[j], T[j], kk, chamfer))
        rt = flatten(curve(Re[i], T[i], Re[j], T[j], kk, chamfer))
        out.append(np.vstack([lf, rt[::-1]]))
    return out


def centre(nodes, widths, k, chamfer=0.0, closed=False, step=5.0):
    """Centre line as dense samples: list per segment of (points, widths)."""
    T = tangents(nodes, closed)
    n = len(nodes)
    P = [np.array([nd.x, nd.y]) for nd in nodes]
    out = []
    pairs = [(i, i + 1) for i in range(n - 1)] + ([(n - 1, 0)] if closed else [])
    for i, j in pairs:
        kk = nodes[i].k if nodes[i].k is not None else (nodes[j].k if nodes[j].k is not None else k)
        pts = flatten(curve(P[i], T[i], P[j], T[j], kk, chamfer), step)
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
        t = d / d[-1] if d[-1] > 0 else d
        w = widths[i] + (widths[j] - widths[i]) * (t * t * (3 - 2 * t))
        out.append((pts, w))
    return out


# ------------------------------------------------------------------ sweep
def ellipse_pen(a, b, n=128):
    t = np.arange(n) * 2 * math.pi / n
    return np.column_stack([a / 2 * np.cos(t), b / 2 * np.sin(t)])


def nib_pen(length, thick, deg):
    """Broad nib: a thin rectangle held at deg degrees."""
    a = math.radians(deg)
    d = np.array([math.cos(a), math.sin(a)])
    m = left(d)
    return np.array([d * length / 2 + m * thick / 2, -d * length / 2 + m * thick / 2,
                     -d * length / 2 - m * thick / 2, d * length / 2 - m * thick / 2])


def support(pen, d):
    """How far the pen reaches from its centre in direction d."""
    return float((pen @ np.asarray(d, float)).max())


def pen_width(pen, d):
    """Width of the stroke the pen leaves when it travels along d."""
    m = left(d)
    return support(pen, m) + support(pen, -m)


def hull(pts):
    p = sorted(map(tuple, pts))
    if len(p) < 3:
        return p

    def half(seq):
        h = []
        for q in seq:
            while len(h) >= 2 and (h[-1][0] - h[-2][0]) * (q[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (q[0] - h[-2][0]) <= 0:
                h.pop()
            h.append(q)
        return h[:-1]
    return half(p) + half(p[::-1])


def sweep(pts, scales, pen):
    """Ink of a pen dragged along pts, at the given scale at each point. Returns clip paths."""
    if len(pts) == 1:
        return [to_clip(np.array(pts[0]) + pen * scales[0])]
    pts, scales = thinned(pts, scales, float(np.abs(pen).max()))
    paths = []
    for i in range(len(pts) - 1):
        a = pts[i] + pen * scales[i]
        b = pts[i + 1] + pen * scales[i + 1]
        # the pen is convex: the trail is the back half of it where it was and the front half where it is
        side = pen @ left(pts[i + 1] - pts[i])
        lo, hi = int(np.argmin(side)), int(np.argmax(side))
        front = np.arange(lo, hi + 1 if hi >= lo else hi + 1 + len(pen)) % len(pen)
        back = np.arange(hi, lo + 1 if lo >= hi else lo + 1 + len(pen)) % len(pen)
        paths.append(to_clip(np.vstack([b[front], a[back]])))
    while len(paths) > 8:
        paths = [q for i in range(0, len(paths), 6) for q in union(paths[i:i + 6])] if len(paths) > 14 else union(paths)
    return union(paths)


def thinned(pts, scales, r, tol=0.04):
    """A path without the samples a straight or barely bent run can do without (r: the pen's reach)."""
    keep = [0]
    i, n = 0, len(pts)
    while i < n - 1:
        j = i + 1
        while j + 1 < n and j - i < 24:
            q = pts[i:j + 2]
            ch = q[-1] - q[0]
            m = np.linalg.norm(ch)
            if m < 1e-9:
                break
            off = np.abs((q[:, 0] - q[0, 0]) * ch[1] - (q[:, 1] - q[0, 1]) * ch[0]) / m
            t = ((q - q[0]) @ ch) / (m * m)
            sc = np.asarray(scales[i:j + 2])
            if off.max() > tol or np.abs(sc - (sc[0] + (sc[-1] - sc[0]) * t)).max() * r > tol * 2:
                break
            j += 1
        keep.append(j)
        i = j
    return np.asarray(pts)[keep], np.asarray(scales)[keep]


def cut_polyline(pts, wid, dist, at_end):
    """Shorten a polyline by dist units at one end."""
    if at_end:
        p, w = cut_polyline(pts[::-1], wid[::-1], dist, False)
        return p[::-1], w[::-1]
    if dist == 0:
        return pts, wid
    d = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    if dist < 0:
        u = unit(pts[0] - pts[1])
        return np.vstack([pts[0] - u * dist, pts]), np.r_[wid[0], wid]
    tot = d.sum()
    dist = min(dist, tot * 0.98)
    acc = 0.0
    for i in range(len(d)):
        if acc + d[i] >= dist:
            t = (dist - acc) / d[i]
            q = pts[i] + (pts[i + 1] - pts[i]) * t
            return np.vstack([q, pts[i + 1:]]), np.r_[wid[i] + (wid[i + 1] - wid[i]) * t, wid[i + 1:]]
        acc += d[i]
    return pts[-2:], wid[-2:]


# ------------------------------------------------------------------ corners
def resample_corners(poly, tol=0.35):
    """Closed polygon without doubled points."""
    keep = [poly[0]]
    for p in poly[1:]:
        if np.linalg.norm(p - keep[-1]) > tol:
            keep.append(p)
    if len(keep) > 1 and np.linalg.norm(keep[0] - keep[-1]) <= tol:
        keep.pop()
    return np.array(keep)


def corner_list(poly, min_turn=24.0, reach=2.6):
    """Corners of a closed polyline: (index, signed turn in degrees, unit direction in, unit direction out).
    Positive turn = the outline turns left (a convex corner of the ink when the ink is on the left)."""
    n = len(poly)
    seg = np.roll(poly, -1, axis=0) - poly
    L = np.linalg.norm(seg, axis=1)
    cand = []
    for i in range(n):
        a, b = seg[i - 1], seg[i]
        la, lb = L[i - 1], L[i]
        if la < 1e-9 or lb < 1e-9:
            continue
        sn = (a[0] * b[1] - a[1] * b[0]) / (la * lb)
        cs = float(np.dot(a, b)) / (la * lb)
        t = math.degrees(math.atan2(sn, cs))
        if abs(t) >= 13:
            cand.append(i)
    if not cand:
        return []
    # corners Clipper has split into two close points count as one
    groups = [[cand[0]]]
    for i in cand[1:]:
        j = groups[-1][-1]
        if sum(L[q] for q in range(j, i)) <= reach:
            groups[-1].append(i)
        else:
            groups.append([i])
    if len(groups) > 1:
        gap = sum(L[q] for q in range(groups[-1][-1], n)) + sum(L[q] for q in range(0, groups[0][0]))
        if gap <= reach:
            last = groups.pop()
            groups[0] = last + groups[0]
    out = []
    for gr in groups:
        i, j = gr[0], gr[-1]
        din, dout = unit(seg[i - 1]), unit(seg[j])
        t = math.degrees(math.atan2(din[0] * dout[1] - din[1] * dout[0], float(np.dot(din, dout))))
        if abs(t) >= min_turn:
            out.append((gr[len(gr) // 2], t, din, dout))
    return out


def fillet(poly, r_convex, r_concave, min_turn=24.0):
    """Round the corners of one closed outline (ink on the left), each by at most the radius asked for and never by
    more than its neighbours leave room for. Unlike shrinking and growing the letter back, thin strokes survive."""
    poly = resample_corners(np.asarray(poly, float))
    n = len(poly)
    cs = corner_list(poly, min_turn)
    if not cs or n < 3:
        return poly
    seg = np.roll(poly, -1, axis=0) - poly
    L = np.linalg.norm(seg, axis=1)
    acc = np.r_[0, np.cumsum(L)]
    tot = acc[-1]
    pos = [acc[c[0]] for c in cs]
    m = len(cs)

    def at(s):
        s = s % tot
        i = int(np.searchsorted(acc, s, side='right') - 1)
        i = min(max(i, 0), n - 1)
        return poly[i] + seg[i] * ((s - acc[i]) / L[i] if L[i] > 1e-9 else 0.0), unit(seg[i])
    want = []
    for i, (idx, t, din, dout) in enumerate(cs):
        r = r_convex if t > 0 else r_concave
        want.append(r * math.tan(math.radians(min(abs(t), 165)) / 2) if r > 0 else 0.0)
    trims = []
    for i in range(m):
        prv = (pos[i] - pos[i - 1]) % tot if m > 1 else tot
        nxt = (pos[(i + 1) % m] - pos[i]) % tot if m > 1 else tot
        w = want[i]
        for gap, other in ((prv, want[i - 1]), (nxt, want[(i + 1) % m])):
            if w + other > gap * 0.98:
                w = min(w, gap * 0.98 * (w / (w + other) if w + other > 0 else 0.5))
        trims.append(w)
    out = []
    for i in range(m):
        s0 = pos[i] + trims[i]
        s1 = pos[(i + 1) % m] - trims[(i + 1) % m]
        while s1 < s0 - 1e-6:
            s1 += tot
        # the corner itself
        if trims[i] > 0.4:
            a, ta = at(pos[i] - trims[i])
            b, tb = at(pos[i] + trims[i] + 1e-6)
            th = math.acos(max(-1.0, min(1.0, float(np.dot(ta, tb)))))
            # fine enough that no later step can take the rounding itself for a corner
            out += list(flatten(curve(a, ta, b, tb, K90), 1.5, max(8, int(math.degrees(th) / 6) + 1)))
        else:
            out.append(poly[cs[i][0]])
        # the run up to the next corner
        for j in range(n * 3):
            idx = j % n
            s = acc[idx] + tot * (j // n)
            if s0 + 0.3 < s < s1 - 0.3:
                out.append(poly[idx])
    return resample_corners(np.array(out))


def ink_depth(polys, p, d):
    """How far it is from p along the unit vector d to the next edge of the ink."""
    best = 1e9
    for q in polys:
        a = np.asarray(q, float)
        e = np.roll(a, -1, axis=0) - a
        den = d[0] * e[:, 1] - d[1] * e[:, 0]
        w = a - p
        with np.errstate(divide='ignore', invalid='ignore'):
            t = (w[:, 0] * e[:, 1] - w[:, 1] * e[:, 0]) / den
            u = (w[:, 0] * d[1] - w[:, 1] * d[0]) / den
        hit = t[(np.abs(den) > 1e-9) & (u >= 0) & (u <= 1) & (t > 1.0)]
        if len(hit):
            best = min(best, float(hit.min()))
    return best


def along(poly, i, run, stop=()):
    """The outline of a closed polygon from its i-th point on for run units (backwards when run is negative), or most of
    the way to the next of the points in stop. Returns the points passed, the last of them where it ends."""
    n, step, left_ = len(poly), (1 if run > 0 else -1), abs(run)
    out = []
    while True:
        a, b = poly[i % n], poly[(i + step) % n]
        d = float(np.linalg.norm(b - a))
        if d >= left_:
            return out + [a + (b - a) * left_ / d]
        left_ -= d
        i += step
        if i % n in stop:
            return out + [a + (b - a) * 0.85]
        out.append(b)


def notch(polys, depth, spread, max_angle=100.0):
    """Cut an ink trap into every sharp inside corner: the corner runs on into the ink, along its own bisector, as a
    clean wedge that opens spread degrees wide. (Never a slit: a hairline of white looks like a fault in big type.)"""
    cuts = []
    for p in polys:
        if area(p) < 0:
            continue                       # a closed counter keeps its own shape (a trap at each end makes an eye of it)
        q = resample_corners(np.asarray(p, float))
        found = corner_list(q, 24.0)
        stop = {f[0] for f in found}
        for idx, t, din, dout in found:
            open_ = 180 + t
            if t >= 0 or open_ > max_angle or open_ < spread + 12:      # a very sharp corner is open enough as it is
                continue
            bis = unit(din - dout)
            c = q[idx]
            # never more than part of the way through the ink behind the corner
            deep = min(depth, ink_depth(polys, c, bis) * 0.40)
            if deep < 10:
                continue
            half, wedge = math.radians(open_) / 2, math.radians(spread) / 2
            run = deep * math.sin(wedge) / math.sin(half - wedge)       # where the wedge leaves the two edges
            run = min(run, deep * 1.2)
            m = left(bis) * (1.0 if float(np.dot(left(bis), din)) < 0 else -1.0)
            tip = c + bis * deep
            # the wedge opens on the outline itself, which may curve away from the corner
            a, b = along(q, idx, -run, stop), along(q, idx, run, stop)
            cuts.append(to_clip(orient(np.array([a[-1], tip + m * 4.5, tip - m * 4.5, b[-1]] + b[-2::-1] + [c] + a[:-1]), True)))
    if not cuts:
        return polys
    from .draw import normalize
    return normalize(boolean([to_clip(p) for p in polys], cuts, pyclipper.CT_DIFFERENCE))
