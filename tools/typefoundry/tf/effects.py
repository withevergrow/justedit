"""Display treatments applied to a finished letter (after the pen, before spacing).

Every effect takes and returns clean polygons (outers positive, holes negative, y-up) so the
spacer, kerning, composites and TrueType writer downstream see an ordinary letter. Effects are
listed per instance in families_display.py as ('name', {params}) and run in order.

They are constructions, not textures pasted on: an outline is the letter minus its own inset,
a 3D block is the letter's own silhouette swept along a vector, a stencil bridge sits where the
letter's counter is, a drip hangs from where the ink touches the baseline. So the same rules
produce every glyph, accents and figures included.
"""
import math
import random
import zlib
import numpy as np
import pyclipper

from .geom import to_clip, from_clip, union, boolean, offset, soften, circle, area, orient, SCALE
from .draw import normalize, deledge


def _clip(polys):
    return [to_clip(p) for p in polys]


def _bbox(polys):
    a = np.vstack(polys)
    return a[:, 0].min(), a[:, 1].min(), a[:, 0].max(), a[:, 1].max()


def _rng(name, seed):
    return random.Random(zlib.crc32(('%s|fx|%s' % (name, seed)).encode()))


def _drop_specks(paths, min_area):
    out = normalize(paths)
    keep = []
    for p in out:
        if abs(area(p)) >= min_area or area(p) < 0:
            keep.append(p)
    # holes whose outer was dropped vanish with the union below
    return normalize(_clip(keep)) if keep else []


def _stout(paths, r):
    """The shape without the parts thinner than 2r. Its other edges stay exactly as they were."""
    if not paths:
        return paths
    return boolean(paths, offset(offset(paths, -r, pyclipper.JT_MITER), r + 2, pyclipper.JT_MITER), pyclipper.CT_INTERSECTION)


# ------------------------------------------------------------------ outline / inline
def outline(polys, P, name, t=40, **_):
    """Hollow letter: the shape minus its own inset by t."""
    c = _clip(polys)
    inner = offset(c, -t, pyclipper.JT_MITER if P.corner == 0 else pyclipper.JT_ROUND)
    return normalize(boolean(c, inner, pyclipper.CT_DIFFERENCE))


def inline(polys, P, name, depth=None, gap=None, **_):
    """A white line carved inside every stroke at a fixed depth from the edge (engraved / chrome highlight)."""
    s = P.st
    depth = depth or s * 0.22
    gap = gap or max(10, s * 0.12)
    c = _clip(polys)
    ink = sum(area(p) for p in polys)
    whole = sum(area(p) > 0 for p in normalize(c))
    best = None
    for f in (1.0, 0.88, 0.76, 0.65, 0.55):
        # thin parts get their line nearer the edge, so that it runs all the way round the letter; no line at all
        # where the core it leaves would be a splinter
        a = offset(c, -depth * f, pyclipper.JT_MITER)
        line = gap * max(f, 0.75)
        kept = _drop_specks(offset(c, -depth * f - line, pyclipper.JT_MITER), (s * 0.3 * f) ** 2)
        core = _stout(union([to_clip(p) for p in kept]), 4)       # the line stops where it would leave a hair
        bits = [area(p) for p in normalize(core)]
        if not bits:
            continue
        thin = sum(bits) <= ink * 0.16
        rank = (thin, -sum(bits) if thin else abs(sum(b > 0 for b in bits) - whole))
        if best is None or rank < best[0]:
            best = (rank, a, core, line)
        if rank == (False, 0):
            break
    if best is None or best[0][0] and -best[0][1] < ink * 0.08:
        return polys                       # too thin for a line: solid
    _, a, core, line = best
    ring = boolean(a, offset(core, line * 1.6, pyclipper.JT_MITER), pyclipper.CT_INTERSECTION)
    ring = boolean(ring, core, pyclipper.CT_DIFFERENCE)
    res = boolean(c, _stout(ring, line * 0.2), pyclipper.CT_DIFFERENCE)
    return [deledge(p, 14.0) for p in _drop_specks(res, 400)]


# ------------------------------------------------------------------ 3D block
def extrude(polys, P, name, dx=60, dy=-60, gap=16, steps=14, face='solid', t=34, **_):
    """The letter swept along (dx, dy) as a solid block, separated from the face by a white gap.
    face='solid' keeps the face filled; 'outline' leaves a hollow face over the solid block."""
    c = _clip(polys)
    # the trail of every edge, the letter where it started and the letter where it ends
    vx, vy = int(dx * SCALE), int(dy * SCALE)
    side = list(c) + [[(x + vx, y + vy) for (x, y) in p] for p in c]
    for p in c:
        for (ax, ay), (bx, by) in zip(p, list(p[1:]) + [p[0]]):
            cr = (bx - ax) * vy - (by - ay) * vx
            q = [(ax, ay), (bx, by), (bx + vx, by + vy), (ax + vx, ay + vy)]
            if cr:
                side.append(q if cr > 0 else q[::-1])
    side = union(side)
    halo = offset(c, gap, pyclipper.JT_ROUND)
    block = boolean(side, halo, pyclipper.CT_DIFFERENCE)
    block = _clip([deledge(p, 10.0) for p in normalize(_stout(block, 6))])        # no splinters where it runs out
    if face == 'outline':
        # (a stroke too thin to be hollow stays solid)
        inner = _clip([deledge(p, 14.0) for p in normalize(_stout(offset(c, -t, pyclipper.JT_MITER), 5))])
        facep = boolean(c, inner, pyclipper.CT_DIFFERENCE)
    else:
        facep = c
    return _drop_specks(union(block + facep), 80)


# ------------------------------------------------------------------ stencil
def _rows(polys, y0, y1, step=9.0):
    """The ink along level lines through a letter: for each line, its (left, right) runs."""
    out = []
    y = y0 + step / 2
    while y < y1:
        xs = []
        for p in polys:
            q = np.roll(p, -1, axis=0)
            hit = (p[:, 1] <= y) != (q[:, 1] <= y)
            a, b = p[hit], q[hit]
            xs += list(a[:, 0] + (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / (b[:, 1] - a[:, 1]))
        xs.sort()
        out.append(list(zip(xs[::2], xs[1::2])))
        y += step
    return out


def _splinters(rows, cx, gap, st):
    """How much thin stuff a cut at cx would leave standing beside it."""
    l, r, bad, any_ = cx - gap / 2, cx + gap / 2, 0.0, False
    for row in rows:
        for a, b in row:
            if b <= l or a >= r:
                continue
            any_ = True
            for left in (l - a, b - r):
                if 0.5 < left < st * 0.42:
                    bad += 1
        # nor a ledge, where it passes close by a stem without touching it
        bad += sum(1 for a, b in row for left in (l - b, a - r) if 0.5 < left < st * 0.14)
    return bad if any_ else 1e6


def stencil(polys, P, name, gap=None, extra=None, **_):
    """Bridges: a vertical channel through the middle of every counter, cut up and down out of the letter,
    plus extra channels at fractions of the width for letters without counters (H, E, T ...)."""
    if not polys:
        return polys
    gap = gap or max(16, P.st * 0.22)
    x0, y0, x1, y1 = _bbox(polys)
    cuts = []
    holes = [p for p in polys if area(p) < 0]
    for h in holes:
        hx0, hy0, hx1, hy1 = h[:, 0].min(), h[:, 1].min(), h[:, 0].max(), h[:, 1].max()
        if (hx1 - hx0) < gap * 1.2:
            continue
        cuts.append((hx0 + hx1) / 2)
    cuts.sort()
    i = 1
    while i < len(cuts):
        # counters above one another share a bridge
        if cuts[i] - cuts[i - 1] < P.st * 0.7:
            cuts[i - 1:i + 1] = [(cuts[i - 1] + cuts[i]) / 2]
        else:
            i += 1
    rows = _rows(polys, y0, y1)
    for i, cx in enumerate(cuts if name != 'numbersign' else []):
        # a little off the middle of a counter where the middle would leave a ledge
        near = [cx + gap * q / 20 for q in range(-16, 17)]
        cuts[i] = min(near, key=lambda c: (round(_splinters(rows, c, gap, P.st)), abs(c - cx)))
    for fx in (extra or {}).get(name, []):
        want = x0 + (x1 - x0) * abs(fx)
        if fx < 0:                         # exactly here
            cuts.append(want)
            continue
        reach = min((x1 - x0) * 0.16, P.st * 0.75)
        near = [want + reach * q / 24 for q in range(-24, 25)]
        near += [e + sg * gap / 2 for r in rows for a, b in r for e, sg in ((a, -1), (b, 1)) if abs(e + sg * gap / 2 - want) <= reach]
        # beside a stem, not through its edge: no slivers
        cx = min(near, key=lambda c: (round(_splinters(rows, c, gap, P.st)), abs(c - want)))
        if all(abs(cx - c) > gap * 1.8 for c in cuts):
            cuts.append(cx)
    if not cuts:
        return polys
    cuts = [[(cx - gap / 2, y0 - 50), (cx + gap / 2, y0 - 50), (cx + gap / 2, y1 + 50), (cx - gap / 2, y1 + 50)] for cx in cuts]
    res = boolean(_clip(polys), [to_clip(np.array(q)) for q in cuts], pyclipper.CT_DIFFERENCE)
    return [deledge(p) for p in _drop_specks(res, (P.st * 0.5) ** 2)]


# ------------------------------------------------------------------ inflate (balloon)
def inflate(polys, P, name, r=30, soft=40, **_):
    """Blow the letter up: grow by r with round joins, then round every corner. Counters shrink to pockets."""
    c = _clip(polys)
    g = offset(c, r, pyclipper.JT_ROUND)
    g = soften(g, soft, soft * 0.8)
    out = normalize(g)
    if getattr(P, '_is_mark', False) and out:
        # the letters grew by r, so accents move away from them by the same amount
        cy = (np.vstack(out)[:, 1].min() + np.vstack(out)[:, 1].max()) / 2
        dy = r * 1.15 if cy > P.xh * 0.5 else -r * 1.15
        out = [p + np.array([0.0, dy]) for p in out]
    return out


# ------------------------------------------------------------------ drips (melt)
def _ray_down(E, x, y):
    """Highest ink edge strictly below y on the vertical line at x (or None)."""
    m = ((E[:, 0] <= x) & (E[:, 2] > x)) | ((E[:, 2] <= x) & (E[:, 0] > x))
    if not m.any():
        return None
    t = (x - E[m, 0]) / (E[m, 2] - E[m, 0])
    ys = E[m, 1] + t * (E[m, 3] - E[m, 1])
    ys = ys[ys < y - 3]
    return ys.max() if len(ys) else None


def _drip_shape(cx, y, L, w, rng):
    """One drip, hanging L below y: syrup that leaves the edge w wide, thins to a neck and gathers in a drop."""
    root, neck, drop = w * 0.5, w * rng.uniform(0.27, 0.33), w * rng.uniform(0.44, 0.52)
    top, bot = y + root, y - L + drop          # bot: the middle of the drop
    lean = rng.uniform(-0.10, 0.10) * w
    n = max(30, int((top - bot) / 2))
    t = np.linspace(0, 1, n)
    up, low = np.maximum(0.0, 1 - t / 0.5), np.maximum(0.0, (t - 0.45) / 0.55)
    half = neck + (root - neck) * up ** 1.8 + (drop - neck) * low * low * (3 - 2 * low)
    mid, yy = cx + lean * t * t, top + (bot - top) * t
    half = half * np.sqrt(np.maximum(0.004, 1 - np.maximum(0.0, (yy - y) / root) ** 2))    # its top, inside the letter, is round
    a = np.linspace(math.pi, 2 * math.pi, 41)[1:-1]
    end = np.column_stack([mid[-1] + drop * np.cos(a), bot + drop * np.sin(a)])
    return [to_clip(np.vstack([np.column_stack([mid - half, yy]), end, np.column_stack([mid + half, yy])[::-1]]))]


DRIP_GLYPHS = {'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'germandbls', 'ae', 'oe', 'oslash',
               'thorn', 'eth', 'AE', 'OE', 'Oslash', 'Thorn', 'Eth', 'dotlessi', 'dotlessj', 'ampersand', 'dollar', 'Lslash', 'lslash',
               'Dcroat', 'dcroat', 'Hbar', 'hbar', 'Eng', 'eng', 'kgreenlandic', 'napostrophe'}


def drip(polys, P, name, seed=5, rate=0.85, maxlen=230, w=None, wfac=0.5, nobase=(), bars=True, drops=0.35,
         wave=0.0, period=460, maxn=3, **_):
    """Melt and drip.
    wave: the letter's outline sways sideways along y (amplitude in units), as if it is running.
    Drips hang from every downward-facing edge with clear space below it: the baseline (into the descender
    zone) and, shorter and thinner, the underside of crossbars and the ceilings of counters. Rules that keep
    text legible: a bar drip never reaches the ink below (max 55% of the gap), no drip is closer than
    1.8 drip-widths to another, at most maxn per letter, no baseline drip under letters that take a
    cedilla or ogonek (nobase), drips stay above -240. Each letter (and its .alt) gets its own seeded set,
    some with a detached drop. Roots are filleted so a drip reads as poured from the letter."""
    if not polys or getattr(P, '_is_mark', False):
        return polys
    rng = _rng(name, seed)
    base_name = name.split('.')[0]
    if not (len(base_name) == 1 and base_name.isalpha()) and base_name not in DRIP_GLYPHS:
        return polys  # punctuation never drips: a dripping hyphen or middle dot would read as another sign
    w = w or P.st * wfac
    if wave:
        ph = rng.uniform(0, 2 * math.pi)
        polys = [_dense(p, 9.0) for p in polys]
        polys = [np.column_stack([p[:, 0] + wave * np.sin(2 * math.pi * p[:, 1] / period + ph), p[:, 1]]) for p in polys]
        polys = normalize(_clip(polys))
    from .spacing import edges
    E = edges(polys)
    x0, y0, x1, y1 = _bbox(polys)
    floor = y0
    # runs of downward-facing edge (outers and holes alike: the outward normal of the ink points down)
    runs = []
    for p in polys:
        n = len(p)
        cur = []
        # start the walk on an edge that does not face down, so no run is split by the contour's start point
        dd = np.roll(p, -1, axis=0) - p
        ll = np.hypot(dd[:, 0], dd[:, 1]) + 1e-9
        notdown = np.where((ll >= 0.5) & (dd[:, 0] / ll <= 0.5))[0]
        if len(notdown):
            p = np.roll(p, -int(notdown[0]), axis=0)
        for i in range(n):
            a, b = p[i], p[(i + 1) % n]
            d = b - a
            L = math.hypot(d[0], d[1])
            if L < 0.5:
                continue  # duplicate points must not split a run
            down = d[0] / L > 0.72
            if down:
                cur.append((a, b))
            elif cur:
                runs.append(cur)
                cur = []
        if cur:
            runs.append(cur)
    cands = []
    for r in runs:
        xa = min(min(a[0], b[0]) for a, b in r)
        xb = max(max(a[0], b[0]) for a, b in r)
        ym = sum((a[1] + b[1]) / 2 for a, b in r) / len(r)
        if xb - xa < w * 0.8:
            continue
        at_base = ym < floor + P.st * 0.4
        if at_base and base_name in nobase:
            continue
        if not at_base and not bars:
            continue
        cands.append((xa, xb, ym, at_base))
    rng.shuffle(cands)
    cands.sort(key=lambda c: not c[3])  # baseline first
    adds, roots, placed = [], [], []
    for xa, xb, ym, at_base in cands:
        if len(placed) >= maxn:
            break
        if rng.random() > (rate if at_base else rate * 0.6):
            continue
        cx = xa + (xb - xa) * rng.uniform(0.3, 0.7)
        if any(abs(cx - q) < w * 1.8 for q in placed):
            continue
        hit = _ray_down(E, cx, ym)
        if at_base:
            room = ym + 240
            L = min(room - 8, maxlen * rng.uniform(0.5, 1.0))
            ww = w * rng.uniform(0.85, 1.1)
        else:
            gap = (ym - hit) if hit is not None else (ym + 240)
            L = min(gap * 0.55, maxlen * 0.6) * rng.uniform(0.6, 1.0)
            ww = w * rng.uniform(0.6, 0.75)
        if L < ww * 1.3:
            continue
        if at_base and xb - xa < ww * 1.5:
            # from the round end of a stem: in the middle of it and no wider, or its shoulders stick out of the stem
            cx, ww = (xa + xb) / 2, min(ww, (xb - xa) * 0.92)
        adds += _drip_shape(cx, ym, L, ww, rng)
        roots.append((cx, ym, ww, L))
        placed.append(cx)
        # a drop that has just let go
        if at_base and rng.random() < drops:
            rd = ww * 0.36
            yd = ym - L - rd * 2.6
            if yd - rd > -245:
                adds.append(to_clip(circle((cx, yd), rd, 144)))
    if not adds:
        return polys
    res = union(_clip(polys) + adds)
    # where a drip leaves the letter, syrup fills the corner
    out = list(res)
    for (x, y, ww, L) in roots:
        r = ww * 0.46
        fill = boolean(offset(offset(res, r), -r), res, pyclipper.CT_DIFFERENCE)
        for q in fill:
            pts = from_clip(q)
            lo, hi = pts.min(0), pts.max(0)
            if pyclipper.Orientation(q) and hi[0] - lo[0] > 3 and x - ww * 2 < lo[0] and hi[0] < x + ww * 2 and y - L < lo[1] and lo[1] < y + r * 0.4 and hi[1] < y + r * 2.2:
                out += offset([q], 0.12)
    return normalize(union(out))


def _dense(p, step):
    """The same outline with a point at least every step units, so that bending it bends its straight edges too."""
    out = []
    for a, b in zip(p, np.roll(p, -1, axis=0)):
        n = max(1, int(math.ceil(float(np.linalg.norm(b - a)) / step)))
        out.extend(a + (b - a) * i / n for i in range(n))
    return np.array(out)


# ------------------------------------------------------------------ pixel grid
def pixel(polys, P, name, grid=70, thresh=0.42, gx=None, base=0, **_):
    """Rebuild the letter on a coarse grid: a cell is ink when the letter covers enough of it."""
    if not polys:
        return polys
    gx = gx or grid
    c = _clip(polys)
    x0, y0, x1, y1 = _bbox(polys)
    cells = []
    j0 = int(math.floor((y0 - base) / grid))
    j1 = int(math.ceil((y1 - base) / grid))
    i0 = int(math.floor(x0 / gx))
    i1 = int(math.ceil(x1 / gx))
    for j in range(j0, j1):
        for i in range(i0, i1):
            sq = [(i * gx, base + j * grid), ((i + 1) * gx, base + j * grid), ((i + 1) * gx, base + (j + 1) * grid), (i * gx, base + (j + 1) * grid)]
            inter = boolean(c, [to_clip(np.array(sq, float))], pyclipper.CT_INTERSECTION)
            a = sum(abs(area(from_clip(p))) * (1 if area(from_clip(p)) > 0 else -1) for p in inter)
            if a >= thresh * grid * gx:
                cells.append(to_clip(np.array(sq, float)))
    if not cells:
        return polys
    return normalize(union(cells))


# ------------------------------------------------------------------ notches (woodcut)
def notch(polys, P, name, seed=3, every=150, depth=None, width=None, rate=0.6, bevel=0, **_):
    """Small V cuts into the outer edge at seeded intervals, like a gouge slipping on wood."""
    if not polys:
        return polys
    rng = _rng(name, seed)
    depth = depth or P.st * 0.34
    width = width or P.st * 0.15
    cuts = []
    for p in polys:
        if area(p) <= 0 or len(p) < 4:
            continue
        # straight runs of the outline (consecutive samples within 3 degrees of each other)
        n = len(p)
        dirs = [math.atan2(*(p[(i + 1) % n] - p[i])[::-1]) for i in range(n)]
        runs = []
        start = 0
        for i in range(1, n + 1):
            if i == n or abs((dirs[i % n] - dirs[start] + math.pi) % (2 * math.pi) - math.pi) > math.radians(3):
                a, b = p[start], p[i % n]
                if np.linalg.norm(b - a) > P.st * 1.1:
                    runs.append((a, b))
                start = i
        for a, b in runs:
            Lr = np.linalg.norm(b - a)
            k = max(1, int(Lr / every + rng.random()))
            for _ in range(k):
                if rng.random() > rate:
                    continue
                d = (b - a) / Lr
                nrm = np.array([d[1], -d[0]])  # outward for a CCW outer
                c = a + d * Lr * rng.uniform(0.22, 0.78)
                lean = rng.uniform(-0.6, 0.6)
                dp = depth * rng.uniform(0.7, 1.15)
                cuts.append([c + d * width + nrm * 6, c - d * width + nrm * 6, c - d * width * 0.2 - nrm * dp + d * lean * dp])
    base = _clip(polys)
    if bevel:
        # cut every convex corner at 45 degrees, like a chisel taking the corner off a block
        base = offset(offset(base, -bevel, pyclipper.JT_MITER), bevel, pyclipper.JT_SQUARE)
    res = boolean(base, [to_clip(orient(np.array(q), True)) for q in cuts], pyclipper.CT_DIFFERENCE) if cuts else base
    return _drop_specks(res, 200)


# ------------------------------------------------------------------ spikes (metal)
def spikes(polys, P, name, length=None, every=1, min_turn=55, seed=9, rate=1.0, zone=None, **_):
    """Thorns grown from convex corners along their bisector: the stroke ends become blades."""
    if not polys:
        return polys
    rng = _rng(name, seed)
    length = length or P.st * 0.9
    adds = []
    x0, y0, x1, y1 = _bbox(polys)
    for p in polys:
        if area(p) <= 0 or len(p) < 4:
            continue
        n = len(p)
        last = None
        for i in range(n):
            a, b, c = p[i - 1], p[i], p[(i + 1) % n]
            v1 = b - a
            v2 = c - b
            l1, l2 = np.linalg.norm(v1), np.linalg.norm(v2)
            if l1 < 3 or l2 < 3:
                continue
            v1, v2 = v1 / l1, v2 / l2
            cross = v1[0] * v2[1] - v1[1] * v2[0]
            turn = math.degrees(math.acos(max(-1, min(1, float(np.dot(v1, v2))))))
            if cross <= 0 or turn < min_turn:
                continue  # concave or too gentle
            if zone == 'ends' and not (b[1] < y0 + P.st * 0.6 or b[1] > y1 - P.st * 0.6):
                continue
            if last is not None and np.linalg.norm(b - last) < P.st * 0.8:
                continue
            if rng.random() > rate:
                continue
            bis = (-v1 + v2)
            bis = -bis / (np.linalg.norm(bis) + 1e-9)
            L = length * rng.uniform(0.75, 1.15)
            half = P.st * 0.2
            tip = b + bis * L
            side = np.array([-bis[1], bis[0]])
            adds.append(to_clip(orient(np.array([b - bis * half * 1.5 + side * half, tip, b - bis * half * 1.5 - side * half]), True)))
            last = b
    if not adds:
        return polys
    return normalize(union(_clip(polys) + adds))


# ------------------------------------------------------------------ dry brush texture
def drybrush(polys, P, name, seed=4, streaks=7, angle=None, depth=0.55, **_):
    """Dry-brush: thin white streaks that start at a stroke's edge and run along the brush direction
    for part of its length, plus a ragged edge. Kept sparse so the letter still reads at 40 px."""
    if not polys:
        return polys
    rng = _rng(name, seed)
    x0, y0, x1, y1 = _bbox(polys)
    ang = math.radians(angle if angle is not None else (90 + (P.slant or 0) * -1))
    d = np.array([math.cos(ang), math.sin(ang)])
    nrm = np.array([-d[1], d[0]])
    cuts = []
    W = x1 - x0
    H = y1 - y0
    n = max(3, int(streaks * max(W, 200) / 500))
    for k in range(n):
        cx = x0 + rng.uniform(0.05, 0.95) * W
        cy = y0 + rng.uniform(0.1, 0.9) * H
        L = rng.uniform(0.25, 0.6) * H
        w = rng.uniform(12, 26)
        c = np.array([cx, cy])
        a = c - d * L / 2
        b = c + d * L / 2
        cuts.append([a + nrm * 0.5, c + nrm * w / 2, b + nrm * 0.5, b - nrm * 0.5, c - nrm * w / 2, a - nrm * 0.5])
    # ragged edge: tiny bites along the outline
    rag = []
    for p in polys:
        seg = np.diff(np.vstack([p, p[:1]]), axis=0)
        L = np.linalg.norm(seg, axis=1)
        acc = np.cumsum(L)
        pos = rng.uniform(0, 30)
        while pos < acc[-1]:
            kk = min(int(np.searchsorted(acc, pos)), len(p) - 1)
            a = p[kk]
            r = rng.uniform(5, 11)
            rag.append(circle(a, r, 7))
            pos += rng.uniform(70, 150)
    res = boolean(_clip(polys), [to_clip(orient(np.array(q), True)) for q in cuts] + [to_clip(q) for q in rag], pyclipper.CT_DIFFERENCE)
    return _drop_specks(res, 120)


# ------------------------------------------------------------------ rough brush edge
def rough(polys, P, name, amp=4.0, wave=34.0, seed=12, **_):
    """Brush-edge irregularity: every outline point moves along its normal by smooth seeded noise
    (two summed sines per contour), a few units only, so the edge reads hand-made but stays clean at
    small sizes. Counters move with the ink."""
    if not polys:
        return polys
    rng = _rng(name, seed)
    out = []
    for p in polys:
        # resample evenly (straight runs have few points) so the noise is smooth along the edge
        q0 = np.vstack([p, p[:1]])
        d0 = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q0, axis=0), axis=1))]
        n = max(12, int(d0[-1] / 7))
        t = np.linspace(0, d0[-1], n, endpoint=False)
        p = np.column_stack([np.interp(t, d0, q0[:, 0]), np.interp(t, d0, q0[:, 1])])
        q = np.vstack([p, p[:1]])
        seg = np.diff(q, axis=0)
        L = np.linalg.norm(seg, axis=1)
        s = np.r_[0, np.cumsum(L)][:-1]
        nrm = np.column_stack([seg[:, 1], -seg[:, 0]]) / (L[:, None] + 1e-9)
        nrm = (nrm + np.roll(nrm, 1, axis=0)) / 2
        f1, f2 = rng.uniform(0.8, 1.2), rng.uniform(2.1, 2.9)
        ph1, ph2 = rng.uniform(0, 6.3), rng.uniform(0, 6.3)
        d = amp * (0.7 * np.sin(2 * math.pi * s / (wave * f1 * 4) + ph1) + 0.3 * np.sin(2 * math.pi * s / (wave * f2 * 0.8) + ph2))
        out.append(p + nrm * d[:, None])
    return normalize(_clip(out))


# ------------------------------------------------------------------ smooth
def smooth(polys, P, name, sigma=6.0, **_):
    """Iron out bumps shorter than a few sigma, without shrinking the letter's curves. For letters with no corners."""
    out = []
    for p in polys:
        q = np.vstack([p, p[:1]])
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
        if d[-1] < sigma * 12:
            out.append(p)
            continue
        n = max(32, int(d[-1] / 3.0))
        t = np.arange(n) * d[-1] / n
        z = np.interp(t, d, q[:, 0]) + 1j * np.interp(t, d, q[:, 1])
        g = np.exp(-0.5 * (2 * math.pi * np.fft.fftfreq(n, d[-1] / n) * sigma) ** 2)
        z = np.fft.ifft(np.fft.fft(z) * (2 * g - g * g))
        out.append(np.column_stack([z.real, z.imag]))
    return normalize(_clip(out))


# ------------------------------------------------------------------ soft corners
def softcorner(polys, P, name, r=20, rin=0, **_):
    from .draw import deledge
    from .pen import fillet
    return normalize([to_clip(fillet(deledge(p), r, rin)) for p in polys])


FX = dict(outline=outline, inline=inline, extrude=extrude, stencil=stencil, inflate=inflate, drip=drip,
          pixel=pixel, notch=notch, spikes=spikes, drybrush=drybrush, softcorner=softcorner, rough=rough, smooth=smooth)


def apply(polys, P, name, fx, is_mark=False):
    for item in fx or []:
        kind, kw = item[0], dict(item[1]) if len(item) > 1 else {}
        if is_mark and kw.pop('marks', True) is False:
            continue
        kw.pop('marks', None)
        only = kw.pop('only', None)
        skip = kw.pop('skip', None)
        base = name.split('.')[0]
        if only and base not in only:
            continue
        if skip and base in skip:
            continue
        P._is_mark = is_mark
        polys = FX[kind](polys, P, name, **kw)
    return polys
