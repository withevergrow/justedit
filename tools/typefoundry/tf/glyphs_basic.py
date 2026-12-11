"""A-Z, a-z and 0-9. Every coordinate is derived from the Style; the ink of a letter starts at x = 0."""
import math
import numpy as np
from .geom import SCALE, area
from .pen import N, curve, flatten

REG = {}


def glyph(name, uni=None, case='lc'):
    def deco(fn):
        REG[name] = (fn, uni, case)
        return fn
    return deco


def clamp(v, lo, hi):
    return max(lo, min(hi, v))


def level(g):
    """True where terminals are cut level or upright (hooks then end on a vertical line, as in a grotesk)."""
    return isinstance(g.P.term, tuple) and g.P.term[1] in (0, 90)


def hook(g, x, y, h, rest, cap):
    """The end of the hook of f j r t: run out level to an upright cut at x (grotesks), or the quarter turn `rest`
    trimmed at an angle. Returns (nodes, cap)."""
    if level(g) and not g.soft():
        return [N(x, y, 'h', h)], 'none'
    return [rest], cap


def spring(g, xm, y, xs, up, h, H, into=40.0, most=1e9):
    """The last piece of an arch or bowl, from its top (up = 1) or bottom (up = -1) at (xm, y) into the edge xs of a
    stem. The outside comes down to the stem at a slope, leaving a crotch deep enough to read as one; the inside
    runs down flush with the stem. H: height of the arch, which sets the depth of the crotch; into: how far the piece
    may reach into the stem; most: the deepest the inside may run."""
    P = g.P
    sx = 1.0 if xs > xm else -1.0
    dx = max(abs(xs - xm), 1.0)
    drop = min(clamp(dx * 0.8, H * 0.07, H * 0.26), most)
    dip = min(clamp(dx * 0.42, H * 0.055, H * 0.17), drop + h * 0.25)
    a = max(math.radians(50), min(math.radians(84), math.atan2(dip, dx) + math.radians(22)))
    P0, P3 = np.array([xm, y]), np.array([xs, y - up * dip])
    outer = flatten(curve(P0, np.array([sx, 0.0]), P3, np.array([sx * math.cos(a), -up * math.sin(a)]), P.sq, P.chamfer))
    Q0, Q3 = np.array([xm, y - up * h]), np.array([xs, y - up * (h + drop)])
    inner = flatten(curve(Q0, np.array([sx, 0.0]), Q3, np.array([0.0, -float(up)]), P.sq, P.chamfer))
    d = min(g.s * 0.3, into)
    q = min(dip + d * 1.2, h + drop)
    g._add_poly([tuple(v) for v in outer] + [(xs + sx * d, y - up * q), (xs + sx * d, y - up * (h + drop))] + [tuple(v) for v in inner[::-1]])
    return y - up * (h + drop)


def tip_w(g):
    """Stroke width at the open end of a hook or bowl: hairline before a ball, else nearly a stem."""
    return g.h * 1.15 if g.P.term == 'ball' else g.s * 0.94


def top_of(g, y):
    """A pointed apex rises a little past the line it should look level with."""
    return y + (g.P.ov if g.P.apex in ('point', 'over') and g.mode == 'flat' else 0)


def mirrored(g, draw, turn):
    """Draw something, then keep only its mirror image: turn maps (x, y) in clip units to the mirrored point."""
    n = len(g.parts)
    draw()
    made = g.parts[n:]
    del g.parts[n:]
    for p in made:
        q = [turn(x, y) for x, y in p]
        g.parts.append(q if area(np.array(q, float)) > 0 else q[::-1])


# ===================================================================== UPPERCASE
@glyph('A', 0x41, 'uc')
def A(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.80))
    top = top_of(g, C)
    hl, hr, t, yc = g.vee(0, w, 0, top, g.thin(), g.s)
    hb = min(g.h * 0.94, C * 0.19)
    y0 = clamp((yc - hb) * 0.37, C * 0.12, C * 0.25)
    if P.serif == 'slab':
        y0 = max(y0, P.sth + C * 0.075)
    cx = w / 2
    run, rise = (cx - hl / 2, top - g.reach(g.s)) if g.soft() else (cx - t / 2, top)
    runr = cx - hr / 2 if g.soft() else run

    def xl(y):
        return hl / 2 + run * y / rise

    def xr(y):
        return w - hr / 2 - runr * y / rise
    if g.soft():
        g.hst(xl(y0 + hb / 2), xr(y0 + hb / 2), y0, hb, 'none', 'none')
    else:
        g.poly([(xl(y0), y0), (xr(y0), y0), (xr(y0 + hb), y0 + hb), (xl(y0 + hb), y0 + hb)])
    g.serif(hl / 2, 0, 'foot', w=hl, lean=(cx - t / 2) / top)
    g.serif(w - hr / 2, 0, 'foot', w=hr, lean=-(cx - t / 2) / top)
    g.anchors['ogonek'] = w - hr * 0.35


@glyph('B', 0x42, 'uc')
def B(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.66))
    g.lims(w, 0.39)
    h = g.lim(3, C)
    s = g.s
    ym = C * 0.53
    g.vst(0, 0, C)
    g.dbowl(s, w - w * 0.05, ym - h / 2, C, r=s)
    g.dbowl(s, w, 0, ym + h / 2)
    g.serif(s / 2, 0, 'foot', side='l')
    g.serif(s / 2, C, 'head', side='l')


@glyph('C', 0x43, 'uc')
def C_(g):
    P = g.P
    C, o = P.cap, P.ov
    w = g.w(P.U(0.78))
    a = g.a('C')
    g.copen(0, -o, w, C + o, a, -a)
    g.anchors['cedilla'] = w * 0.52


@glyph('D', 0x44, 'uc')
def D(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.78))
    s = g.lims(w)
    g.vst(0, 0, C)
    g.dbowl(s, w, 0, C)
    g.serif(s / 2, 0, 'foot', side='l')
    g.serif(s / 2, C, 'head', side='l')


def E_like(g, w, arms=(1.0, 0.92, 1.0), F=False, mid=0.525):
    P, C = g.P, g.P.cap
    h = g.lim(3, C)
    s = g.s = min(g.s, w * 0.5)
    g.vst(0, 0, C)
    g.hst(s / 2, w * arms[0], C - h, h, 'none')
    hm = h * 0.96
    ym = C * mid
    g.hst(s / 2, w * arms[1], ym - hm / 2, hm, 'none')
    if not F:
        g.hst(s / 2, w * arms[2], 0, h, 'none')
    g.serif(s / 2, 0, 'foot', side='both' if F else 'l')
    g.serif(s / 2, C, 'head', side='l')
    g.serif(w * arms[0], C, 'beak')
    if not F:
        g.serif(w * arms[2], 0, 'beak')
    if P.serif == 'hair':
        bw, x = g.s * 0.3, w * arms[1]
        g.poly([(x - bw, ym), (x, ym + C * 0.11), (x, ym - C * 0.11)])


@glyph('E', 0x45, 'uc')
def E(g):
    w = g.w(g.P.U(0.60, 1))
    E_like(g, w)
    g.anchors['ogonek'] = w * 0.8


@glyph('F', 0x46, 'uc')
def F(g):
    w = g.w(g.P.U(0.57, 1))
    E_like(g, w, (1.0, 0.9, 1.0), F=True, mid=0.49)


@glyph('G', 0x47, 'uc')
def G_(g):
    P = g.P
    C, o = P.cap, P.ov
    w = g.w(P.U(0.80))
    s, h = g.s, g.h
    l = s * 1.03
    yj = C * 0.455
    cx, cy = w / 2, C / 2
    r = tip_w(g)
    hb = min(h, C * 0.2)
    if h + hb + C * 0.1 > yj:
        # heavy: the bar, the foot of the bowl and the white between them have to share the lower half
        yj = C * 0.48
        h = min(h, (yj - C * 0.1) * 0.56)
        hb = min(hb, yj - C * 0.1 - h)
    spur = P.v['G'] == 'spur' and not g.soft()
    xr = w - s / 2
    if spur:
        g.vst(w - s, 0, yj)
        end = [N(w - s + g.tip() / 2, C * 0.30, 'v', g.tip())]
        cxb = (l / 2 + w - s) / 2
    else:
        yq = min(cy, max(yj - hb * 0.4, C * 0.3))
        end = [N(xr, yq, 'v', s), N(xr, yj, 'v', s)] if yj - yq > 4 else [N(xr, yj, 'v', s)]
        cxb = cx
    g.rib([N(w - r / 2, cy, 'v', r), N(cx, C + o - h / 2, 'h', h), N(l / 2, cy, 'v', l), N(cxb, -o + h / 2, 'h', h)] + end,
          ('T', g.a('G')), 'none' if spur else 'S')
    g.hst(w * 0.53, w - s / 2, yj - hb, hb, 'S', 'none')
    if P.serif in ('bracket', 'hair'):
        g.serif(xr, yj, 'head', scale=0.7)


@glyph('H', 0x48, 'uc')
def H(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.76))
    s = g.lims(w, 0.39)
    h = min(g.h, C * 0.28)
    g.vst(0, 0, C)
    g.vst(w - s, 0, C)
    g.hst(s / 2, w - s / 2, C * 0.52 - h / 2, h, 'none', 'none')
    for x in (s / 2, w - s / 2):
        g.serif(x, 0, 'foot')
        g.serif(x, C, 'head')


@glyph('I', 0x49, 'uc')
def I(g):
    C = g.P.cap
    g.vst(0, 0, C)
    g.serif(g.s / 2, 0, 'foot')
    g.serif(g.s / 2, C, 'head')


@glyph('J', 0x4A, 'uc')
def J(g):
    P = g.P
    C, o = P.cap, P.ov
    w = g.w(P.U(0.52, 1))
    s = g.lims(w, 0.42)
    h = g.h
    xr, cx = w - s / 2, w * 0.49
    r = tip_w(g)
    yq = -o + h / 2 + clamp((xr - cx) * 1.15, C * 0.16, C * 0.34)
    g.rib([N(xr, C, 'v', s), N(xr, yq, 'v', s), N(cx, -o + h / 2, 'h', h), N(r / 2, yq, 'v', r)], 'S', ('T', -g.a('J') * 0.6))
    g.serif(xr, C, 'head')


def arm_leg(g, w, top, yj):
    """K / k: an arm from the stem to the top right and a leg from the arm to the bottom right."""
    s = g.s
    wa, wl = g.thin(), g.s * 0.98
    hu = min(g.hd(wa, w * 0.97 - s, top - yj), (w - s) * 0.62)
    x1 = w * 0.975
    p0, p1 = (s * 0.72, yj), (x1 - hu / 2, top)      # the arm's centre line
    sl = (p1[1] - p0[1]) / (p1[0] - p0[0])
    if g.soft():
        p0 = (s * 0.62, yj - s * 0.10 * sl)         # so far in that its round end stays inside the stem
    q = (s + (w - s) * 0.30, 0)
    qy = p0[1] + (q[0] - p0[0]) * sl
    hl = min(g.hd(wl, w - q[0], qy), (w - s) * 0.66)
    if g.soft():
        a = math.degrees(math.atan2(p1[1] - p0[1], p1[0] - p0[0]))
        g.rib([(p0[0], p0[1], a, wa), (p1[0], p1[1], a, wa)], 'none', 'S')
        b = math.degrees(math.atan2(-qy, w - hl / 2 - q[0]))
        f = (s * 0.12 + 4) / qy              # the leg's own end stays under the arm
        g.rib([(q[0] + (w - hl / 2 - q[0]) * f, qy * (1 - f), b, wl), (w - hl / 2, 0, b, wl)], 'none', 'S')
    else:
        yb = p0[1] - ((p0[0] + hu / 2) - s * 0.9) * sl
        xb = p0[0] - (p0[1] - yb) / sl
        g.quadclip([(xb - hu / 2, yb), (xb + hu / 2, yb), (p1[0] + hu / 2, top), (p1[0] - hu / 2, top)],
                   [(0, -50), (w * 2, -50), (w * 2, top), (0, top)])

        def on_arm(bx):
            # where a line from (bx, 0) parallel to the leg meets the arm's centre line
            dx, dy = q[0] - (w - hl / 2), qy
            t = (p0[1] + (bx - p0[0]) * sl) / (dy - dx * sl)
            return (bx + dx * t, dy * t)
        g.poly([(w - hl, 0), (w, 0), on_arm(w), on_arm(w - hl)])
    g.leans = (-1 / sl, -(w - hl / 2 - q[0]) / qy)
    return x1 - hu / 2, hu, w - hl / 2, hl


@glyph('K', 0x4B, 'uc')
def K(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.74))
    s = g.lims(w, 0.42)
    g.vst(0, 0, C)
    xa, wa, xl, wl = arm_leg(g, w, C, C * 0.33)
    room = (xl - wl / 2 - s - 30) / 2
    up = (xa - wa / 2 - s - 30) / 2
    g.serif(s / 2, 0, 'foot', inner=('r', room))
    g.serif(s / 2, C, 'head', inner=('r', up))
    g.serif(xa, C, 'head', w=wa, lean=g.leans[0], inner=('l', up))
    g.serif(xl, 0, 'foot', w=wl, lean=g.leans[1], inner=('l', room))


@glyph('L', 0x4C, 'uc')
def L(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.55, 1))
    s = g.s = min(g.s, w * 0.52)
    h = min(g.h, C * 0.3)
    g.vst(0, 0, C)
    g.hst(s / 2, w, 0, h, 'none')
    g.serif(s / 2, C, 'head')
    g.serif(s / 2, 0, 'foot', side='l')
    g.serif(w, 0, 'beak')
    g.anchors['top'] = s * 0.7
    g.anchors['caron'] = s * 1.25


@glyph('M', 0x4D, 'uc')
def M(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.92, 3))
    s = g.s = min(g.s, w * 0.245)
    sl = g.thin() if P.diag is None else s
    t = g.thin()
    g.vst(0, 0, C, sl)
    g.vst(w - s, 0, C)
    yv = 0 if w > C * 0.72 else C * 0.10
    if g.soft():
        cx = w / 2
        c_ = 'none' if g.pen is not None else 'S'
        yt, yv = C - g.reach(s), yv + g.reach(s)
        a = math.degrees(math.atan2(yv - yt, cx - sl / 2))
        g.rib([(sl / 2, yt, a, s * 0.94), (cx, yv, a, s * 0.94)], c_, c_)
        b = math.degrees(math.atan2(yt - yv, w - s / 2 - cx))
        g.rib([(cx, yv, b, s * 0.94), (w - s / 2, yt, b, t)], c_, c_)     # from as broad as the first, or the point has a bump
    else:
        # each diagonal leaves the top just past the inner edge of its stem, never inside it: no step in the shoulder
        hl, hr = (x * math.hypot(w / 2 - s * 0.4, C - yv) / (C - yv) for x in (s * 0.94, t))
        g.vee(max(0, sl - hl + 5), w - max(0, s - hr + 5), C, yv, s * 0.94, t)
    g.serif(sl / 2, 0, 'foot', w=sl)
    g.serif(w - s / 2, 0, 'foot')
    g.serif(sl / 2, C, 'head', side='l', w=sl)
    g.serif(w - s / 2, C, 'head', side='r')


@glyph('N', 0x4E, 'uc')
def N_(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.78))
    s = g.lims(w, 0.34)
    t = g.thin() if P.diag is None else s
    g.vst(0, 0, C, t)
    g.vst(w - t, 0, C, t)
    hd = min(g.hd(s, w, C), w * 0.42)
    if g.pen is not None:
        r_, x_ = g.reach(s), max(t / 2, s * 0.48)
        g.rib([(w - x_, r_, None, s * 0.96), (x_, C - r_, None, s * 0.96)], 'none', 'none')
    else:
        g.slab(w - hd, 0, 0, C, hd, 'S', 'S', w=s * 0.96)
    g.serif(t / 2, 0, 'foot', w=t)
    g.serif(t / 2, C, 'head', side='l', w=t)
    g.serif(w - t / 2, C, 'head', w=t)


@glyph('O', 0x4F, 'uc')
def O(g):
    P = g.P
    w = g.w(P.U(0.84))
    g.lims(w)
    g.ring(0, -P.ov, w, P.cap + P.ov)


@glyph('P', 0x50, 'uc')
def P_(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.66))
    s = g.lims(w, 0.40)
    h = g.lim(3, C)
    g.vst(0, 0, C)
    g.dbowl(s, w, C * 0.42 - h * 0.2, C)
    g.serif(s / 2, 0, 'foot')
    g.serif(s / 2, C, 'head', side='l')


@glyph('Q', 0x51, 'uc')
def Q(g):
    P, C, o = g.P, g.P.cap, g.P.ov
    w = g.w(P.U(0.84), 'O')
    g.lims(w)
    s = g.s
    g.ring(0, -o, w, C + o)
    yb, yt = -C * 0.085, C * 0.21
    if P.v['Q'] == 'below':
        yb, yt = -C * 0.16, C * 0.05
    xe, xs = w * 1.0, w * 0.56
    t = min(s * 0.9, C * 0.2)
    hd = min(g.hd(t, xe - xs, yt - yb), s * 1.5)
    if g.soft():
        g.slab(xe - hd, yb, xs - hd * 0.2, yt, hd, 'S', 'S', w=t)
    else:
        dx, dy = (xs - hd * 0.15) - (xe - hd), yt - yb
        m = math.hypot(dx, dy)
        ux, uy = dx / m, dy / m
        k = hd * uy / 2            # half the stroke, square to its run
        f = 0.84
        if s > 64:
            # a heavy tail stops inside the ring: a stub in the counter would look like a slip
            rx, ry = (w - s) / 2, (C + 2 * o - g.h) / 2
            for q in range(5, 85):
                px, py = xe - hd / 2 + dx * q / 100, yb + dy * q / 100
                if ((px - w / 2) / rx) ** 2 + ((py - C / 2) / ry) ** 2 <= 1.0:
                    f = q / 100
                    break
        tx, ty = xe - hd / 2 + dx * f, yb + dy * f
        g.poly([(xe - hd, yb), (xe, yb), (tx + uy * k, ty - ux * k), (tx - uy * k, ty + ux * k)])


@glyph('R', 0x52, 'uc')
def R(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.70))
    s = g.lims(w, 0.385)
    h = g.lim(3, C)
    g.vst(0, 0, C)
    yb = C * 0.43 - h * 0.2
    xb = w * 0.95
    g.dbowl(s, xb, yb, C)
    yl = yb + h * 0.55
    if P.v['R'] in ('straight', 'leg'):
        hd = min(s * 1.03, (w - s) * 0.72)
        x0 = w - hd - s * 0.20
    else:
        hd = min(g.hd(s, w * 0.42, yl), (w - s) * 0.70)
        x0 = max(s * 0.95, min(w * 0.38, w - hd - w * 0.12))
    if not g.soft():
        # the top of the leg stays under the bowl, or its corner shows beside it
        nn = math.log(0.5) / math.log(min(0.97, (4 + 3 * P.sq) / 8))
        bx = xb - s * 1.03 - g.inrad(xb - s * 2.03, C - yb - 2 * h)
        f = clamp((yl - yb) / ((C - yb) / 2), 0, 1)
        x0 = min(x0, bx + (xb - bx) * (1 - (1 - f) ** nn) ** (1 / nn) - hd - 4)
    if g.pen is not None:
        yl = yb + h / 2 - max(0.0, g.reach(s * 0.98) - h / 2) - 3
    g.slab(w - hd, 0, x0, yl, hd, 'S', 'none', w=s * 0.98)
    g.serif(s / 2, 0, 'foot')
    g.serif(s / 2, C, 'head', side='l')
    g.serif(w - hd / 2, 0, 'foot', side='r', w=hd, scale=0.8, lean=(x0 - w + hd) / yl)


def S_shape(g, x0, x1, y0, y1, mid=0.517, lim=True):
    """S by its ink box; the upper bowl a little narrower than the lower."""
    P = g.P
    w, H = x1 - x0, y1 - y0
    if lim:
        g.lim(3, H)
    g.lims(w, 0.37)
    s, h = g.s, g.h
    ym = y0 + H * mid
    d = w * 0.035
    xlu, xru = x0 + d + s / 2, x1 - d * 1.3 - s / 2
    xll, xrl = x0 + s / 2, x1 - s / 2
    yt, yb = y1 - h / 2, y0 + h / 2
    yu, yl = (yt + ym) / 2, (yb + ym) / 2
    xc = (x0 + x1) / 2
    f = 0.66
    while True:
        ang = math.atan2((yu - yl) * f, xrl - xlu)
        sp = P.penw(s, h, (math.cos(ang), math.sin(ang))) * 1.02
        if P.ratio > 1:
            sp = h
        inner = ym + sp / 2 / math.cos(ang)
        room = yu - inner
        rise = (xc - xlu - s / 2) * math.tan(ang)
        if f < 0.08 or room - rise > 0.55 * room:
            break
        f -= 0.04
    r = tip_w(g)
    a = g.a('s')
    spine = -math.degrees(ang)
    n0 = N(x1 - d * 1.3 - r / 2, yu, 'v', r)
    n1 = N(x0 + r / 2, yl, 'v', r)
    g.rib([n0, N((xlu + xru) / 2, yt, 'h', h), N(xlu, yu, 'v', s), N(xc, ym, spine, sp),
           N(xrl, yl, 'v', s * 1.02), N((xll + xrl) / 2, yb, 'h', h), n1], ('T', a), ('T', -a))
    return w


@glyph('S', 0x53, 'uc')
def S(g):
    P = g.P
    w = g.w(P.U(0.66))
    S_shape(g, 0, w, -P.ov, P.cap + P.ov)
    g.anchors['cedilla'] = w * 0.5


@glyph('T', 0x54, 'uc')
def T(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.70, 1))
    s = g.s = min(g.s, w * 0.48)
    h = min(g.h, C * 0.3)
    g.hst(0, w, C - h, h)
    g.vst(w / 2 - s / 2, 0, C - h / 2, s, 'S', 'none')
    g.serif(w / 2, 0, 'foot')
    if P.serif != 'none':
        g.serif(w, C, 'beak')
        ww = int(round(w * SCALE))
        mirrored(g, lambda: g.serif(w, C, 'beak'), lambda x, y: (ww - x, y))
    g.anchors['cedilla'] = w / 2
    g.anchors['caron'] = w / 2


@glyph('U', 0x55, 'uc')
def U(g):
    P = g.P
    C, o = P.cap, P.ov
    w = g.w(P.U(0.76))
    s = g.lims(w, 0.39)
    h = g.h
    t = g.thin() if P.serif != 'none' and P.ratio < 0.7 else s
    yq = -o + h / 2 + clamp((w - s) * 0.56, C * 0.14, C * 0.42)
    g.rib([N(s / 2, C, 'v', s), N(s / 2, yq, 'v', s), N((w + s - t) / 2, -o + h / 2, 'h', h), N(w - t / 2, yq, 'v', t), N(w - t / 2, C, 'v', t)])
    g.serif(s / 2, C, 'head')
    g.serif(w - t / 2, C, 'head', w=t)
    g.anchors['ogonek'] = w * 0.55


@glyph('V', 0x56, 'uc')
def V(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.78))
    hl, hr, t, yc = g.vee(0, w, C, -top_of(g, 0), g.s, g.thin())
    g.serif(hl / 2, C, 'head', w=hl, lean=(w - t) / 2 / C)
    g.serif(w - hr / 2, C, 'head', w=hr, lean=-(w - t) / 2 / C)


def double_vee(g, w, top, wl, wt):
    """W / w: four legs, drawn as two V's and the lambda between them, each cut to its own outline."""
    b1, b2, m = w * 0.268, w * 0.732, w * 0.5
    bot = -top_of(g, 0)
    H = top - bot
    if g.soft():
        r_ = g.reach(max(wl, wt))
        c_ = 'none' if g.pen is not None else 'S'
        xs = [wl / 2 * 1.05, b1, m, b2, w - wt / 2 * 1.05]
        ys = [top, bot + r_, top - r_, bot + r_, top]
        ws = [wl, wt, wl, wt]
        g.leans = 0.0
        for i in range(4):
            a = math.degrees(math.atan2(ys[i + 1] - ys[i], xs[i + 1] - xs[i]))
            g.rib([(xs[i], ys[i], a, ws[i]), (xs[i + 1], ys[i + 1], a, ws[i])], 'S' if i == 0 else c_, 'S' if i == 3 else c_)
        return wl, wt
    hm = wl * math.hypot(b1 * 0.8, H) / H
    ht = wt * math.hypot(b1 * 0.8, H) / H
    vw = g.flatw(hm, ht)
    vt = vw
    L1 = [(0, top), (hm, top), (b1 - vw / 2 + hm, bot), (b1 - vw / 2, bot)]
    L2 = [(b1 + vw / 2 - ht, bot), (b1 + vw / 2, bot), (m - vt / 2 + ht, top), (m - vt / 2, top)]
    L3 = [(m + vt / 2 - hm, top), (m + vt / 2, top), (b2 - vw / 2 + hm, bot), (b2 - vw / 2, bot)]
    L4 = [(b2 + vw / 2 - ht, bot), (b2 + vw / 2, bot), (w, top), (w - ht, top)]
    V1 = [(0, top), (m - vt / 2 + ht, top), (b1 + vw / 2, bot), (b1 - vw / 2, bot)]
    V2 = [(m + vt / 2 - hm, top), (w, top), (b2 + vw / 2, bot), (b2 - vw / 2, bot)]
    La = [(b1 + vw / 2 - ht, bot), (b2 - vw / 2 + hm, bot), (m + vt / 2, top), (m - vt / 2, top)]
    g.quadclip(L1, V1)
    g.quadclip(L2, V1, La)
    g.quadclip(L3, V2, La)
    g.quadclip(L4, V2)
    g.leans = (b1 - vw / 2) / H
    return hm, ht


@glyph('W', 0x57, 'uc')
def W(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(1.14, 3))
    g.s = min(g.s, w * 0.20)
    hm, ht = double_vee(g, w, C, g.s, g.thin())
    g.serif(hm / 2, C, 'head', w=hm, lean=g.leans)
    g.serif(w - ht / 2, C, 'head', w=ht, lean=-g.leans)


def cross(g, w, top, sc=1.0):
    hd = min(g.hd(g.s, w, top), w * 0.40)
    ht = min(g.hd(g.thin(), w, top), w * 0.40)
    x0 = w * 0.015
    g.slab(w - hd, 0, 0, top, hd, w=g.s)
    g.slab(x0, 0, w - x0 - ht, top, ht, w=g.thin())
    m1, m2 = (w - hd) / top, (w - 2 * x0 - ht) / top
    gap = w - hd - ht - x0 - (m1 + m2) * g.P.sth * sc / 2        # between the two strokes, where the serifs end
    room = max(0.0, (gap - max(w * 0.10, 40)) / 2)
    for x, y, ww, m, sd in ((hd / 2, top, hd, m1, 'r'), (w - hd / 2, 0, hd, -m1, 'l'), (x0 + ht / 2, 0, ht, m2, 'r'), (w - x0 - ht / 2, top, ht, -m2, 'l')):
        g.serif(x, y, 'foot' if y == 0 else 'head', w=ww, scale=sc, lean=m, inner=(sd, room))


@glyph('X', 0x58, 'uc')
def X(g):
    cross(g, g.w(g.P.U(0.76)), g.P.cap)


@glyph('Y', 0x59, 'uc')
def Y(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.76))
    s, t = g.s, g.thin()
    cx = w / 2
    yj = C * 0.40
    if g.soft():
        for x, ww in ((s * 0.52, s), (w - t * 0.52, t)):
            a = math.degrees(math.atan2(yj - C, cx - x))
            g.rib([(x, C, a, ww), (cx, yj, a, ww)], 'S', 'none')
        g.vst(cx - s / 2, 0, yj, s, 'S', 'none')
        return
    hl = min(g.hd(s, cx - s / 2 + s * 0.4, C - yj), w * 0.46)
    hr = min(g.hd(t, cx - s / 2 + s * 0.4, C - yj), w * 0.46)
    # inner edges run parallel to the outer ones; they meet at the crotch
    ml = (cx - s / 2) / (C - yj)
    mr = (w - cx - s / 2) / (C - yj)
    dy = (w - hl - hr) / (ml + mr)
    g.poly([(0, C), (hl, C), (hl + ml * dy, C - dy), (w - hr, C), (w, C), (cx + s / 2, yj), (cx + s / 2, 0), (cx - s / 2, 0), (cx - s / 2, yj)])
    g.serif(cx, 0, 'foot')
    g.serif(hl / 2, C, 'head', w=hl, lean=ml)
    g.serif(w - hr / 2, C, 'head', w=hr, lean=-mr)


def zed(g, w, top, inset):
    P = g.P
    h = g.h = min(g.h, top * 0.25)
    s = g.s
    hd = min(g.hd(s if P.ratio < 1.2 else s * 1.1, w, top - h), w * 0.56)
    g.hst(inset, w, top - h, h, 'S', 'S')
    g.hst(0, w, 0, h, 'S', 'S')
    if g.soft():
        g.rib([(s / 2, h / 2, None, s * 0.96), (w - s / 2, top - h / 2, None, s * 0.96)], 'none', 'none')
    else:
        g.poly([(0, h), (hd, h), (w, top - h), (w - hd, top - h)])
        if h < s * 0.5:
            # thin bars: run the diagonal on through them so the corners stay sharp
            g.poly([(0, 0), (hd * 0.9, 0), (hd, h), (0, h)])
            g.poly([(w - hd, top - h), (w, top - h), (w, top), (w - hd * 0.9, top)])
    sc = 1.0 if top == P.cap else 0.7
    if P.serif != 'none':
        g.serif(w, 0, 'beak', scale=sc)
        sx, sy = int(round((w + inset) * SCALE)), int(round(top * SCALE))
        # the top left beak is the bottom right one turned round
        mirrored(g, lambda: g.serif(w, 0, 'beak', scale=sc), lambda x, y: (sx - x, sy - y))


@glyph('Z', 0x5A, 'uc')
def Z(g):
    w = g.w(g.P.U(0.66, 1))
    zed(g, w, g.P.cap, w * 0.03)


# ===================================================================== lowercase
def arch(g, xs, xr, top, y0=0, c0='S', s=None):
    """n-like arch: springs from the stem whose right edge is xs, over to a stem ending at xr."""
    h, o = g.h, g.o
    s = g.s if s is None else s
    we = g.tip()
    a, b = xs - we / 2 - s * g.P.swell * 0.3, xr - s / 2
    xm = (xs - we / 2 + b) / 2 + s * 0.02
    yt = top + o - h / 2
    ys = yt - clamp((b - xm) * 1.2, top * 0.16, top * 0.46)
    yj = top + o - h - clamp((xm - xs) * 0.8, top * 0.07, top * 0.26)
    if g.soft():
        g.rib([N(b, y0, 'v', s), N(b, ys, 'v', s), N(xm, yt, 'h', h), N(a, yj, 'v', we)], c0, 'none')
    else:
        g.rib([N(b, y0, 'v', s), N(b, ys, 'v', s), N(xm, yt, 'h', h)], c0, 'none')
        return spring(g, xm, top + o, xs, 1, h, top)


def sbowl(g, xs, x1, y0, y1, r=None):
    """The bowl of b d p q a g: springs from the stem edge xs and swings out to x1 (either side) and back."""
    h = g.h
    s = g.s
    r = s * 1.03 if r is None else r
    sg = 1 if x1 > xs else -1
    we = g.tip()
    a = xs - sg * we / 2
    b = x1 - sg * r / 2
    xm = (a + b) / 2 + sg * s * 0.02
    a -= sg * s * g.P.swell * 0.3           # under the stem's edge, which a balloon stroke pulls in towards its ends
    cy = (y0 + y1) / 2
    if g.soft():
        drop = clamp(abs(xm - xs) * 0.8, (y1 - y0) * 0.07, (y1 - y0) * 0.26)
        g.rib([N(a, y1 - h - drop, 'v', we), N(xm, y1 - h / 2, 'h', h), N(b, cy, 'v', r), N(xm, y0 + h / 2, 'h', h), N(a, y0 + h + drop, 'v', we)], 'none', 'none')
        return
    g.rib([N(xm, y1 - h / 2, 'h', h), N(b, cy, 'v', r), N(xm, y0 + h / 2, 'h', h)], 'none', 'none')
    most = (y1 - y0 - 2 * h) * 0.33          # leave the counter a straight side
    spring(g, xm, y1, xs, 1, h, y1 - y0, most=most)
    spring(g, xm, y0, xs, -1, h, y1 - y0, most=most)


def bowl_stem(g, w, top, stem_top, right=True, asc=False, desc=False):
    P, o = g.P, g.P.ov
    s = g.lims(w, 0.39)
    g.h = min(g.h, top * 0.36)
    xe = w - s if right else s
    y0 = P.desc if desc else 0
    y1 = P.asc if asc else stem_top
    g.vst(w - s if right else 0, y0, y1)
    sbowl(g, xe, 0 if right else w, -o, top + o)
    xs = w - s / 2 if right else s / 2
    if asc:
        g.serif(xs, P.asc, 'flag')
    if desc:
        g.serif(xs, P.desc, 'foot')
    elif right:
        g.serif(xs, 0, 'foot', side='r')
    return xs


@glyph('a', 0x61)
def a(g):
    P, X, o = g.P, g.P.xh, g.P.ov
    if P.v['a'] == 1:
        w = g.w(P.V(0.86))
        bowl_stem(g, w, X, X, right=True)
        g.anchors['ogonek'] = w - g.s * 0.3
        return
    w = g.w(P.V(0.80))
    s = g.lims(w, 0.385)
    h = g.lim(3, X + 2 * o, 0.115)
    xr = w - s / 2
    # hook and stem
    xl = w * 0.05
    r = tip_w(g) if P.term == 'ball' else s * 0.92
    cx = (xl + w) / 2
    yt = X + o - h / 2
    ry = clamp((xr - cx) * 1.05, X * 0.18, X * 0.34)
    g.rib([N(xl + r / 2, yt - ry, 'v', r), N(cx, yt, 'h', h), N(xr, yt - ry, 'v', s), N(xr, 0, 'v', s)], ('T', g.a('a') if P.term != 'ball' else 50), 'S')
    # bowl
    hb = h * 0.94
    yb = X * 0.605
    l = s * 1.0
    ybm = (yb - o) / 2
    ci = w - s - l
    bx = l + min(ci * 0.62, (yb + o - h - hb) / 2 * 1.2)
    we = g.tip()
    drop = clamp(ci * 0.42, X * 0.05, X * 0.17)
    xm = min(bx, l + ci * 0.5)
    run = [N(xr, yb - hb / 2, 'h', hb), N(bx, yb - hb / 2, 'h', hb), N(l / 2, ybm, 'v', l), N(xm, -o + h / 2, 'h', h)]
    if g.soft():
        g.rib(run + [N(w - s + we / 2, -o + h + drop, 'v', we)], 'none', 'none')
    else:
        g.rib(run, 'none', 'none')
        spring(g, xm, -o, w - s, -1, h, X, most=(yb - hb - h + o) * 0.45)
    g.serif(xr, 0, 'foot', side='r')
    g.anchors['ogonek'] = xr + s * 0.2


@glyph('b', 0x62)
def b(g):
    bowl_stem(g, g.w(g.P.V(0.92)), g.P.xh, g.P.asc, right=False, asc=True)


@glyph('c', 0x63)
def c(g):
    P, X, o = g.P, g.P.xh, g.P.ov
    w = g.w(P.V(0.80))
    g.s = min(g.s, w * 0.46)
    g.h = min(g.h, X * 0.36)
    a_ = g.a('c')
    g.copen(0, -o, w, X + o, a_, -a_)
    g.anchors['cedilla'] = w * 0.52


@glyph('d', 0x64)
def d(g):
    w = g.w(g.P.V(0.92))
    xs = bowl_stem(g, w, g.P.xh, g.P.asc, right=True, asc=True)
    g.anchors['caron'] = xs + g.s * 0.9
    g.anchors['bar'] = xs


def e_body(g, x0, x1, a_):
    """The e between x0 and x1 (used by e, ae, oe)."""
    P, X, o = g.P, g.P.xh, g.P.ov
    s = g.s
    h = g.h
    l, r = s * 1.02, s * 0.98
    cx, cy = (x0 + x1) / 2, X / 2
    yt, yb = X + o - h / 2, -o + h / 2
    hb = h * 0.88
    y0 = X * 0.53 - hb / 2
    r1 = tip_w(g)
    if g.soft():
        yy = y0 + hb / 2
        rise = X * 0.06 if P.v['e'] == 'slant' else 0
        g.rib([(x0 + l / 2, yy - rise, None, hb), (x1 - r / 2, yy + rise, None, hb)], 'none', 'none')
        g.rib([N(x1 - r / 2, yy + rise, 'v', r), N(cx, yt, 'h', h), N(x0 + l / 2, cy, 'v', l), N(cx, yb, 'h', h), N(x1 - r1 / 2, cy, 'v', r1)], 'none', ('T', -a_))
        return
    g.hst(x0 + l / 2, x1 - r / 2, y0, hb)
    g.rib([N(x1 - r / 2, cy, 'v', r), N(cx, yt, 'h', h), N(x0 + l / 2, cy, 'v', l), N(cx, yb, 'h', h), N(x1 - r1 / 2, cy, 'v', r1)],
          ('y', y0) if y0 > cy else 'none', ('T', -a_, 'flat') if P.term == 'ball' else ('T', -a_))
    if y0 < cy:
        g.rib([N(cx, yb, 'h', h), N(x1 - r / 2, cy, 'v', r)], ('y', y0), 'none')


@glyph('e', 0x65)
def e(g):
    P, X, o = g.P, g.P.xh, g.P.ov
    w = g.w(P.V(0.86))
    g.lims(w, 0.39)
    g.lim(3, X + 2 * o, 0.115)
    e_body(g, 0, w, g.a('e'))
    g.anchors['ogonek'] = w * 0.55


@glyph('f', 0x66)
def f(g):
    P, X, A, o = g.P, g.P.xh, g.P.asc, g.P.ov
    w = g.w(P.V(0.56, 1))
    s = g.s = min(g.s, w * 0.56)
    h = min(g.h, A * 0.2)
    xl = w * 0.17
    ri = clamp((w - xl - s) * 0.62, s * 0.12, w)
    xm = xl + s + ri
    yt = A + o - h / 2
    ry = clamp(ri * 1.15 + h / 2, (A - X) * 0.45 + h * 0.3, (A - X) * 0.95 + h * 0.4)
    r = tip_w(g)
    end, cap = hook(g, w, yt, h, N(xm + (w - xm) * 1.6 + r / 2, yt - ry, 'v', r), ('T', g.a('f')))
    if P.term == 'ball':
        rb = g.ballr()
        x1 = max(w * 1.10, xl + s + 2 * rb + 30)       # right edge of the ball
        xm = (xl + s / 2 + x1) / 2
        ry = max(ry, rb * 1.5)
        end, cap = [N(x1 - r / 2, yt - ry, 'v', r)], ('T', 30)
    g.rib([N(xl + s / 2, 0, 'v', s), N(xl + s / 2, yt - ry, 'v', s), N(xm, yt, 'h', h)] + end, 'S', cap)
    hb = min(h, g.h * 0.95)
    g.hst(0, w * 0.93, X - hb, hb)
    g.serif(xl + s / 2, 0, 'foot')


@glyph('g', 0x67)
def g_(g):
    P, X, D, o = g.P, g.P.xh, g.P.desc, g.P.ov
    if P.v['g'] == 2:
        return g2(g)
    w = g.w(P.V(0.90))
    s = g.lims(w, 0.39)
    g.h = min(g.h, X * 0.32)
    xr = w - s / 2
    sbowl(g, w - s, 0, -o * 0.4, X + o)
    hd = min(g.h, -D * 0.60)
    r = tip_w(g) if P.term == 'ball' else s * 0.9
    xl = w * 0.06
    cx = w * 0.48
    y0 = D - o
    ry = clamp((xr - cx) * 0.95, hd * 0.6, -D * 0.95)
    end = N(xl + r / 2, y0 + hd / 2 + ry, 'v', r)
    g.rib([N(xr, X, 'v', s), N(xr, y0 + hd / 2 + ry, 'v', s), N(cx, y0 + hd / 2, 'h', hd), end], 'S', ('T', -(g.a('g'))))
    if P.serif != 'none':
        g.serif(xr, X, 'head', side='r', scale=0.7)


def g2(g):
    """Two-storey g: a small bowl with an ear, a link, and a closed loop."""
    P, X, D, o = g.P, g.P.xh, g.P.desc, g.P.ov
    w = g.w(P.V(0.86))
    g.lims(w * 0.84, 0.34)
    s = g.s
    h = g.h = min(g.h, (X + o - D) * 0.085)
    bx0, bx1 = w * 0.05, w * 0.86
    ybot = X * 0.345
    g.ring(bx0, ybot, bx1, X + o, l=s * 0.94, r=s * 0.94, t=h, b=h)
    # ear: springs from the top right of the bowl
    g.rib([N(bx1 - s * 0.55, X * 0.86, 40, h * 1.2), N(w * 1.02, X + o * 0.6 - h * 0.75, 'h', h * 1.5)], 'none', 'S')
    # loop
    lb, lt = D - o, X * 0.115
    sl = s * 0.80
    h2 = h * 1.2
    g.rib([N(w * 0.50, lt - h2 / 2, 'h', h2 * 1.5), N(w - sl / 2, (lt + lb) / 2 - 4, 'v', sl), N(w * 0.48, lb + h / 2, 'h', h), N(sl / 2, (lt + lb) / 2 - 10, 'v', sl * 0.86), N(w * 0.40, lt - h2 / 2, 'h', h2 * 1.1)], 'none', 'none')
    g.rib([N(w * 0.40, lt - h2 / 2, 'h', h2 * 1.1), N(w * 0.50, lt - h2 / 2, 'h', h2 * 1.5)], 'none', 'none')
    # link: from under the bowl out to the left and into the top of the loop
    x0 = bx0 + (bx1 - bx0) * 0.33
    xk = w * 0.10
    wk = max(h * 1.25, s * 0.40)
    g.rib([N(x0, ybot + h * 0.7, 215, wk), N(xk + wk / 2, (ybot + lt) / 2 - h2 * 0.1, 'v', wk), N(w * 0.40, lt - h2 / 2, 'h', h2 * 1.1)], 'none', 'none')


@glyph('h', 0x68)
def h_(g):
    P = g.P
    w = g.w(P.V(0.86))
    s = g.lims(w, 0.39)
    g.vst(0, 0, P.asc)
    arch(g, s, w, P.xh)
    g.serif(s / 2, P.asc, 'flag')
    g.serif(s / 2, 0, 'foot')
    g.serif(w - s / 2, 0, 'foot')
    g.anchors['top'] = s / 2
    g.anchors['topy'] = P.asc
    g.anchors['bar'] = s / 2


def idot(g, x):
    """The dot of i and j: clear of the stem, level with the capitals at most."""
    P = g.P
    r = g.s * P.dotr
    k = 0.9 if P.dot == 'square' else (1.22 if P.dot == 'diamond' else 1.0)
    room = P.asc + P.cap * 0.07 - P.xh            # between the stem and a little over the ascenders
    least = max(room * 0.20, 36)
    if P.dot == 'square':
        # as wide as it likes, but never so tall it crowds the stem
        hh, ww = min(2 * r * k, room - least), 2 * r * k
        gap = clamp(max(P.asc - P.xh - hh, 0) * 0.5 + g.s * 0.10, least, 120)
        if hh < ww * 0.98:
            y = P.xh + gap
            g._add_poly([(x - ww / 2, y), (x + ww / 2, y), (x + ww / 2, y + hh), (x - ww / 2, y + hh)])
            return
    r = min(r, (room - least) / 2 / k)
    gap = clamp(max(P.asc - P.xh - 2 * r * k, 0) * 0.5 + g.s * 0.10, least, 120)
    g.dot(x, P.xh + gap + r * k, r)


@glyph('i', 0x69)
def i(g):
    P, s = g.P, g.s
    g.vst(0, 0, P.xh)
    idot(g, s / 2)
    g.serif(s / 2, P.xh, 'flag')
    g.serif(s / 2, 0, 'foot')
    g.anchors['ogonek'] = s * 0.6


@glyph('dotlessi', 0x131)
def dotlessi(g):
    s = g.s
    g.vst(0, 0, g.P.xh)
    g.serif(s / 2, g.P.xh, 'flag')
    g.serif(s / 2, 0, 'foot')


def j_body(g, dot=True):
    P, X, D, o = g.P, g.P.xh, g.P.desc, g.P.ov
    s = g.s
    xs = s / 2
    if P.v.get('j') == 'straight':
        g.vst(0, D, X)
    else:
        hd = min(g.h, -D * 0.60)
        y0 = D - o
        ri = clamp(s * 0.34, 16, 60)
        xe = -clamp(s * 0.62, 46, 120)
        cx = -ri
        ry = clamp(ri * 1.2 + hd / 2, hd * 0.6, -D * 0.9)
        r = tip_w(g)
        x3 = min(xe - r * 0.4, cx - (xs - cx) * 0.9)
        if P.term == 'ball':
            rb = g.ballr()
            x3 = -2 * rb - 28 + r / 2
            cx = (x3 + xs) / 2
            ry = max(ry, rb * 1.35)
        end, cap = hook(g, xe, y0 + hd / 2, hd, N(x3, y0 + hd / 2 + ry, 'v', r), ('T', (P.angles or {}).get('j', 58) if P.term != 'ball' else 34))
        g.rib([N(xs, X, 'v', s), N(xs, y0 + hd / 2 + ry, 'v', s), N(cx, y0 + hd / 2, 'h', hd)] + end, 'S', cap)
    if dot:
        idot(g, xs)
    g.serif(xs, X, 'flag')
    g.anchors['top'] = xs


@glyph('j', 0x6A)
def j(g):
    j_body(g, True)


@glyph('dotlessj', 0x237)
def dotlessj(g):
    j_body(g, False)


@glyph('k', 0x6B)
def k(g):
    P, X, A = g.P, g.P.xh, g.P.asc
    w = g.w(P.V(0.80))
    s = g.lims(w, 0.42)
    g.vst(0, 0, A)
    xa, wa, xl, wl = arm_leg(g, w, X, X * 0.28)
    room = (xl - wl / 2 - s - 26) / 2           # between the two feet
    g.serif(s / 2, A, 'flag')
    g.serif(s / 2, 0, 'foot', inner=('r', room))
    g.serif(xa, X, 'head', w=wa, scale=0.8, lean=g.leans[0])
    g.serif(xl, 0, 'foot', w=wl, scale=0.8, lean=g.leans[1], inner=('l', room))


@glyph('l', 0x6C)
def l(g):
    P, A, o = g.P, g.P.asc, g.P.ov
    s, h = g.s, g.h
    if P.v['l'] == 'tail':
        ri = clamp(s * 0.4, 22, 60)
        yq = -o + h / 2 + clamp(ri * 1.25 + h / 2, h * 0.6, P.xh * 0.4)
        xm = s + ri
        g.rib([N(s / 2, A, 'v', s), N(s / 2, yq, 'v', s), N(xm, -o + h / 2, 'h', h), N(xm + s * 1.1, yq, 'v', tip_w(g))], 'S', ('T', -62))
    else:
        g.vst(0, 0, A)
        g.serif(s / 2, 0, 'foot')
    g.serif(s / 2, A, 'flag')
    g.anchors['top'] = s / 2
    g.anchors['topy'] = A
    g.anchors['caron'] = s * 1.6


@glyph('m', 0x6D)
def m(g):
    P, X = g.P, g.P.xh
    w = g.w(P.V(1.32, 3))
    s = g.s = min(g.s, w * 0.232)
    x2 = (w + s) / 2     # right edge of the middle stem
    g.vst(0, 0, X)
    arch(g, s, x2, X)
    yf = arch(g, x2, w, X)
    if yf is not None:
        g.vst(x2 - s, 0, yf)        # the middle stem is straight right up to where the second arch leaves it
    g.serif(s / 2, X, 'flag')
    for x in (s / 2, x2 - s / 2, w - s / 2):
        g.serif(x, 0, 'foot', scale=0.8 if P.serif != 'wedge' else 0.7)


@glyph('n', 0x6E)
def n(g):
    P, X = g.P, g.P.xh
    w = g.w(P.V(0.86))
    s = g.lims(w, 0.39)
    g.vst(0, 0, X)
    arch(g, s, w, X)
    g.serif(s / 2, X, 'flag')
    g.serif(s / 2, 0, 'foot')
    g.serif(w - s / 2, 0, 'foot')


@glyph('o', 0x6F)
def o_(g):
    P = g.P
    w = g.w(P.V(0.90))
    g.lims(w, 0.39)
    g.h = min(g.h, P.xh * 0.36)
    g.ring(0, -P.ov, w, P.xh + P.ov)


@glyph('p', 0x70)
def p(g):
    P = g.P
    bowl_stem(g, g.w(P.V(0.92)), P.xh, P.xh, right=False, desc=True)
    g.serif(g.s / 2, P.xh, 'flag')


@glyph('q', 0x71)
def q(g):
    P = g.P
    bowl_stem(g, g.w(P.V(0.92)), P.xh, P.xh, right=True, desc=True)


@glyph('r', 0x72)
def r(g):
    P, X, o = g.P, g.P.xh, g.P.ov
    w = g.w(P.V(0.60, 1))
    s = g.s = min(g.s, w * 0.56)
    h = min(g.h, X * 0.34)
    g.vst(0, 0, X)
    we = g.tip()
    xm = s + (w - s) * 0.66
    yj = X + o - h - clamp((xm - s) * 0.85, X * 0.08, X * 0.24)
    te = tip_w(g)
    rx = (w - xm) * 1.12 + s * 0.12
    if P.term == 'ball':
        rx = max(w - xm + te * 0.2, s * 0.3)
    ry = clamp(rx * 0.9, h * 0.9, X * 0.4)
    top = X + o - h / 2
    if level(g) and not g.soft():
        xm = s + (w - s) * 0.80
    end, cap = hook(g, w, top, h, N(xm + rx, top - ry, 'v', te), ('T', 50))
    if g.soft():
        g.rib([N(s - we / 2, yj, 'v', we), N(xm, top, 'h', h)] + end, 'none', cap)
    else:
        spring(g, xm, X + o, s, 1, h, X)
        g.rib([N(xm, top, 'h', h)] + end, 'none', cap)
    g.serif(s / 2, X, 'flag')
    g.serif(s / 2, 0, 'foot', scale=1.1)


@glyph('s', 0x73)
def s_(g):
    P = g.P
    w = g.w(P.V(0.70))
    S_shape(g, 0, w, -P.ov, P.xh + P.ov)
    g.anchors['cedilla'] = w * 0.5


@glyph('t', 0x74)
def t(g):
    P, X, o = g.P, g.P.xh, g.P.ov
    w = g.w(P.V(0.56, 1))
    s = g.s = min(g.s, w * 0.54)
    h = min(g.h, X * 0.3)
    xl = w * 0.17
    top = X + (P.asc - X) * 0.66
    if P.v['t'] == 'cross':
        xl = (w * 0.94 - s) * 0.46
        g.vst(xl, 0, top)
    else:
        ri = clamp((w - xl - s) * 0.55, s * 0.12, w)
        xm = xl + s + ri
        yq = -o + h / 2 + clamp(ri * 1.2 + h / 2, h * 0.55, X * 0.42)
        r_ = tip_w(g)
        end, cap = hook(g, w, -o + h / 2, h, N(xm + (w - xm) * 1.6 + r_ / 2, yq, 'v', r_ if P.term != 'ball' else g.h * 1.1), ('T', 52, 'flat'))
        g.rib([N(xl + s / 2, top, 'v', s), N(xl + s / 2, yq, 'v', s), N(xm, -o + h / 2, 'h', h)] + end, 'S', cap)
    hb = min(h, g.h * 0.95)
    g.hst(0, w * 0.94, X - hb, hb)
    if g.mode == 'flat' and P.aperture > 0.35 and P.v['t'] != 'cross':
        g.cut([(xl - 60, top + 40), (xl + s + 60, top + 40), (xl + s + 60, top + 26), (xl - 60, top - s * 0.42 - 26)])
    g.anchors['top'] = xl + s / 2
    g.anchors['caron'] = xl + s * 1.6
    g.anchors['cedilla'] = xl + s * 0.9


@glyph('u', 0x75)
def u(g):
    P, X, o = g.P, g.P.xh, g.P.ov
    w = g.w(P.V(0.86))
    s = g.lims(w, 0.39)
    h = g.h
    we = g.tip()
    a_, b_ = w - s + we / 2, s / 2
    xm = (a_ + b_) / 2 - s * 0.02
    yb = -o + h / 2
    ys = yb + clamp((xm - b_) * 1.2, X * 0.16, X * 0.46)
    yj = -o + h + clamp((w - s - xm) * 0.8, X * 0.07, X * 0.26)
    if g.soft():
        g.rib([N(b_, X, 'v', s), N(b_, ys, 'v', s), N(xm, yb, 'h', h), N(a_, yj, 'v', we)], 'S', 'none')
    else:
        g.rib([N(b_, X, 'v', s), N(b_, ys, 'v', s), N(xm, yb, 'h', h)], 'S', 'none')
        spring(g, xm, -o, w - s, -1, h, X)
    g.vst(w - s, 0, X)
    g.serif(s / 2, X, 'flag')
    g.serif(w - s / 2, X, 'flag', scale=0.8)
    g.serif(w - s / 2, 0, 'foot', side='r')
    g.anchors['ogonek'] = w - s * 0.3


@glyph('v', 0x76)
def v(g):
    P, X = g.P, g.P.xh
    w = g.w(P.V(0.82))
    hl, hr, t, yc = g.vee(0, w, X, -top_of(g, 0), g.s, g.thin())
    g.serif(hl / 2, X, 'head', w=hl, scale=0.85, lean=(w - t) / 2 / X)
    g.serif(w - hr / 2, X, 'head', w=hr, scale=0.85, lean=-(w - t) / 2 / X)


@glyph('w', 0x77)
def w_(g):
    P, X = g.P, g.P.xh
    w = g.w(P.V(1.22, 3))
    g.s = min(g.s, w * 0.20)
    hm, ht = double_vee(g, w, X, g.s, g.thin())
    g.serif(hm / 2, X, 'head', w=hm, scale=0.8, lean=g.leans)
    g.serif(w - ht / 2, X, 'head', w=ht, scale=0.8, lean=-g.leans)


@glyph('x', 0x78)
def x(g):
    cross(g, g.w(g.P.V(0.80)), g.P.xh, 0.8)


@glyph('y', 0x79)
def y(g):
    P, X, D, o = g.P, g.P.xh, g.P.desc, g.P.ov
    w = g.w(P.V(0.82))
    hdsc = min(g.h, -D * 0.60)
    if P.v['y'] == 'curve':
        s = g.lims(w, 0.39)
        h = g.h
        we = g.tip()
        a_, b_ = w - s + we / 2, s / 2
        xm = (a_ + b_) / 2 - s * 0.02
        yb = h / 2
        ys = yb + clamp((xm - b_) * 1.2, X * 0.16, X * 0.46)
        yj = h + clamp((w - s - xm) * 0.8, X * 0.07, X * 0.26)
        if g.soft():
            g.rib([N(b_, X, 'v', s), N(b_, ys, 'v', s), N(xm, yb, 'h', h), N(a_, yj, 'v', we)], 'S', 'none')
        else:
            g.rib([N(b_, X, 'v', s), N(b_, ys, 'v', s), N(xm, yb, 'h', h)], 'S', 'none')
            spring(g, xm, 0, w - s, -1, h, X)
        xr, cx = w - s / 2, w * 0.48
        r_ = s * 0.9
        y0 = D - o
        ry = clamp((xr - cx) * 0.95, hdsc * 0.6, -D * 0.95)
        g.rib([N(xr, X, 'v', s), N(xr, y0 + hdsc / 2 + ry, 'v', s), N(cx, y0 + hdsc / 2, 'h', hdsc), N(w * 0.06 + r_ / 2, y0 + hdsc / 2 + ry, 'v', r_)], 'S', ('T', -g.a('g')))
        g.serif(s / 2, X, 'flag')
        g.serif(w - s / 2, X, 'flag', scale=0.8)
        return
    s, tw = g.s, g.thin()
    cx = w / 2
    t_ = tw
    for _ in range(4):
        t_ = tw * math.hypot(cx - t_ / 2, X) / X      # as wide as the right leg, which runs on below the line
    hl, hr, t_, yc = g.vee(0, w, X, 0, s, tw, tip=t_)
    if g.soft():
        x0, y0 = w - hr / 2, X
        dx, dy = cx - x0, -X
        k_ = -D / X
        a_ = math.degrees(math.atan2(dy, dx))
        g.rib([(x0, y0, a_, tw), (cx + dx * k_, D, a_, tw)])
    else:
        slope = (w - cx - t_ / 2) / X
        x0 = cx + t_ / 2
        xd = x0 + slope * D      # right edge at the descender line
        tail = P.serif != 'none' or P.aperture > 0.35
        if not tail:
            g.poly([(x0 - hr, 0), (x0, 0), (w, X), (w - hr, X)])
            g.poly([(x0 - hr, 1), (x0, 1), (xd, D), (xd - hr, D)])
        else:
            a_ = math.degrees(math.atan2(-X, -(w - x0)))
            tn = slope
            yk = D * 0.42
            px = x0 - hr / 2 + tn * yk
            xe = min(px - hr * 1.2, w * 0.02 + s * 0.2) if P.serif == 'none' else w * 0.02 + s * 0.3
            xe = max(xe, -w * 0.12)
            xk = (px + xe) / 2 - hr * 0.1
            g.rib([N(x0 - hr / 2 + tn * X * 0.3, X * 0.3, a_, tw), N(px, yk, a_, tw), N(xk, D - o + hdsc / 2, 'h', hdsc)], 'none', 'none')
            if P.term == 'ball':
                rb = g.ballr()
                xe = min(xe, xk - rb * 1.4)
                g.rib([N(xk, D - o + hdsc / 2, 'h', hdsc), N(xe, D - o + hdsc * 0.5 + rb * 1.5, 'v', hdsc)], 'none', ('T', 36))
            else:
                g.rib([N(xk, D - o + hdsc / 2, 'h', hdsc), N(xe, D - o + hdsc / 2, 'h', hdsc * 1.06)], 'none', 'S')
    g.serif(hl / 2, X, 'head', w=hl, scale=0.85, lean=(w - t_) / 2 / X)
    g.serif(w - hr / 2, X, 'head', w=hr, scale=0.85, lean=-(w - t_) / 2 / X)


@glyph('z', 0x7A)
def z(g):
    w = g.w(g.P.V(0.72, 1))
    zed(g, w, g.P.xh, w * 0.03)


# ===================================================================== figures
def fig_w(P):
    return P.U(0.57, 1.5)


def ring_s(g, w):
    return g.lims(w, 0.375)


@glyph('zero', 0x30, 'fig')
def zero(g):
    P, C, o = g.P, g.P.cap, g.P.ov
    w = g.w(fig_w(P))
    s = ring_s(g, w)
    g.ring(0, -o, w, C + o)
    kind = P.v['zero']
    cw = w - 2 * s
    if kind == 'slash' and g.mode == 'flat':
        t_ = min(g.h * 0.55, cw * 0.42)
        hd = g.hd(t_, cw, C * 0.4)
        g.poly([(s * 0.8, C * 0.27), (s * 0.8 + hd, C * 0.27), (w - s * 0.8, C * 0.73), (w - s * 0.8 - hd, C * 0.73)])
    elif kind == 'dot':
        g.dot(w / 2, C / 2, min(s * 0.45, cw * 0.28))


@glyph('one', 0x31, 'fig')
def one(g):
    P, C = g.P, g.P.cap
    base = P.v['one'] == 'base' or P.serif != 'none' or bool(P.mono)
    if 'one' in g.boxw and not base:
        w = g.boxw['one']
        s = g.s = min(g.s, w * 0.6)
        xs, x0 = w - s, 0.0
    else:
        w = fig_w(P)
        s = ring_s(g, w)
        xs, x0 = w * 0.58 - s / 2, w * 0.10
        if base:
            xs = w * 0.53 - s / 2
    h = g.h if P.ratio < 1 else g.s
    v_ = max(min(h * 1.0, C * 0.2), s * 0.36)       # flag thickness, measured upright
    yk = C * 0.80
    if g.soft():
        g.vst(xs, 0, C)
        g.rib([(xs + s / 2, C - g.reach(s), None, s * 0.86), (x0 + s * 0.2, yk - C * 0.02, None, s * 0.86)], 'none' if g.pen is not None else 'S', 'S')
        if base:
            g.hst(x0, w * 0.96, 0)
        return
    g.vst(xs, 0, C)
    if P.serif != 'none' and P.ratio < 0.7:
        v_ = max(h * 1.4, s * 0.30)
        yk = C * 0.86
    g.poly([(xs + s * 0.35, C), (xs, C), (x0, yk), (x0, yk - v_ * 1.18), (xs + s * 0.35, C - v_ * 1.18 - (C - yk) * 0.06)])
    if base:
        hb = min(g.h, C * 0.2)
        if P.serif in ('bracket', 'hair', 'wedge'):
            g.serif(xs + s / 2, 0, 'foot', scale=1.0)
            g.hst(w * 0.14, w * 0.92, 0, max(min(P.sth, hb), 9) if P.serif != 'wedge' else hb * 0.6)
        else:
            g.hst(w * 0.12, w * 0.94, 0, hb)


@glyph('two', 0x32, 'fig')
def two(g):
    P, C, o = g.P, g.P.cap, g.P.ov
    w = g.w(fig_w(P))
    s = ring_s(g, w)
    h = g.lim(3, C, 0.12)
    xl = w * 0.02
    r = tip_w(g)
    cx = (xl + w) / 2 * 0.98
    yt = C + o - h / 2
    ry = C * 0.265
    yq = yt - ry
    if P.sq >= 0.78 and not P.chamfer:
        # squared faces: the bowl turns back along the middle and down into the base
        ym = C * 0.50
        yu = (yt + ym) / 2
        hm = h * 0.96
        yl = max(h * 0.8, (ym + h) / 2 - h * 0.1)
        g.rib([N(xl + r / 2, yu, 'v', r), N(cx, yt, 'h', h), N(w - s / 2, yu, 'v', s), N(w / 2, ym, 'h', hm), N(s / 2, yl, 'v', s), N(s / 2, h * 0.5, 'v', s)], ('T', g.a('2')), 'none')
        g.hst(0, w, 0, h, 'S', 'S')
        return
    xr = w * 0.985 - s / 2
    # the neck: a straight stroke up from the left end of the base, turning into the bowl's right side
    yc = yq - s * 0.60 - C * 0.045
    th, wn = math.atan2(yc - h, xr), s
    for _ in range(4):
        d = (math.cos(th), math.sin(th))
        wn = P.penw(s, h, d) if P.ratio < 1 else (s + h) / 2
        # its upper edge runs into the top left corner of the base
        ex, ey = (s * 0.5, h * 0.5) if g.soft() else (wn / 2 * d[1], h * 1.02 - wn / 2 * d[0])
        th = math.atan2(yc - ey, xr - ex)
    u = (yq - yc) * 0.9
    deg = math.degrees(th)
    run = [N(xl + r / 2, yq, 'v', r), N(cx, yt, 'h', h), N(xr, yq, 'v', s), N(xr - d[0] * u, yc - d[1] * u, deg, wn)]
    if g.soft():
        g.rib(run + [N(ex, ey, deg, wn)], ('T', g.a('2')), 'none')
    else:
        g.rib(run + [N(ex - d[0] * wn, ey - d[1] * wn, deg, wn)], ('T', g.a('2')), ('x', 0))
    g.hst(0, w, 0, h, 'S', 'S')
    if P.serif not in ('none',) and P.ratio < 0.5:
        g.poly([(w - s * 0.3, 0), (w, 0), (w, h + C * 0.12)])
    g.clip(0, None)


@glyph('three', 0x33, 'fig')
def three(g):
    P, C, o = g.P, g.P.cap, g.P.ov
    w = g.w(fig_w(P))
    s = ring_s(g, w)
    h = g.lim(3, C + 2 * o, 0.12)
    ym = C * 0.53
    xru = w * 0.955
    r = tip_w(g)
    xlu = w * 0.03
    yt, yb = C + o - h / 2, -o + h / 2
    yu = (C + o + ym - h / 2) / 2
    yl = (ym + h / 2 - o) / 2
    cxu, cxl = (xlu + xru) / 2, w / 2
    hm = h * 0.94
    bu = min(cxu * 1.04, xru - s * 1.02)
    bl = min(cxl * 1.04, w - s * 1.04)
    a_ = g.a('3')
    xm0 = min(w * 0.30, bu - 8)
    g.rib([N(xlu + r / 2, yu, 'v', r), N(cxu, yt, 'h', h), N(xru - s / 2, yu, 'v', s), N(bu, ym, 'h', hm), N(xm0, ym, 'h', hm)], ('T', a_), 'S')
    g.rib([N(xm0, ym, 'h', hm), N(bl, ym, 'h', hm), N(w - s * 1.02 / 2, yl, 'v', s * 1.02), N(cxl, yb, 'h', h), N(r / 2, yl, 'v', r)], 'S', ('T', -a_))


@glyph('four', 0x34, 'fig')
def four(g):
    P, C = g.P, g.P.cap
    w = g.w(fig_w(P))
    s = ring_s(g, w)
    hb = min(g.h * 0.96, C * 0.21)
    xs = w * 0.90 - s
    yb = C * 0.17 if hb > C * 0.12 else C * 0.215
    wd = min(g.thin() if P.diag is None else s * 0.9, xs * 0.62)
    if g.soft():
        g.vst(xs, 0, C)
        g.hst(0, w, yb, hb)
        wd = min(s * 0.94, xs * 0.8)
        g.rib([(xs + s / 2, C - max(g.reach(s), 2), None, wd), (max(hb, g.s if g.mode == 'round' else 0) * 0.5, yb + hb / 2, None, wd)], 'none' if g.pen is not None else 'S', 'none')
        return
    y1 = yb + hb
    g.vst(xs, 0, C)
    g.hst(0, w, yb, hb)
    hd = wd * math.hypot(xs, C - y1) / (C - y1)
    xt = min(xs, max(xs + s - hd, xs * 0.80))
    g.quadclip([(0, y1), (hd, y1), (xt + hd, C), (xt, C)], [(0, 0), (xs + s, 0), (xs + s, C), (0, C)])
    g.poly([(0, y1), (hd, y1), (hd, y1 - hb * 0.3), (0, y1 - hb * 0.3)])
    if P.serif in ('bracket', 'hair'):
        g.serif(xs + s / 2, 0, 'foot', scale=0.7)


@glyph('five', 0x35, 'fig')
def five(g):
    P, C, o = g.P, g.P.cap, g.P.ov
    w = g.w(fig_w(P))
    s = ring_s(g, w)
    h = g.lim(3, C + o, 0.12)
    ybt = C * 0.625 + h * 0.05
    xl = w * 0.09
    sv = s * 0.92 if P.ratio > 0.6 else max(g.h * 1.3, s * 0.24)
    if P.ratio > 1:
        sv = s
    d_ = w * 0.035
    yv = C * 0.40
    xin = xl - d_ + sv        # right edge of the upright at its foot
    r = tip_w(g)
    we = min(g.tip(), sv * 0.7)
    yl = (ybt - o) / 2
    cx = w * 0.50
    yj = ybt - h - clamp((cx - xin) * 0.75, C * 0.035, C * 0.13)
    gap = (ybt - h) - (h - o)               # the opening between the bowl's two horizontals
    drop = min(clamp(abs(cx + w * 0.02 - xin) * 0.8, C * 0.043, C * 0.161), gap * 0.42)
    yv = min(yv, ybt - h - drop - 2) if not g.soft() else min(yv, yj - 2)
    yv = max(yv, h - o + gap * 0.40)
    xin = xl - d_ + sv
    if g.pen is not None:
        # the pen turns at the foot of the upright and runs up into the bowl without lifting
        yt = C - g.reach(sv)
        g.rib([(xl + sv / 2, yt, None, sv), (xl - d_ + sv / 2, yv + C * 0.02, None, sv)], 'none', 'none')
        g.hst(xl + sv / 2, w * 0.94, C - h, h, 'none', 'S')
        foot = N(xl - d_ + sv / 2, yv + C * 0.02, 46, sv)
        run = [foot, N(cx + w * 0.02, ybt - h / 2, 'h', h), N(w - s * 1.02 / 2, yl, 'v', s * 1.02), N(cx, -o + h / 2, 'h', h), N(r / 2, yl, 'v', r)]
        g.rib(run, 'none', ('T', g.a('3')))
        return
    if g.soft():
        g.rib([(xl + sv / 2, C, None, sv), (xl - d_ + sv / 2, yv + C * 0.02, None, sv)], 'S', 'S')
        g.hst(xl + sv / 2, w * 0.94, C - h, h, 'none', 'S')
    else:
        g.poly([(xl, C), (xl - d_, yv), (xin, yv), (xl + sv, C)])
        hb = max(h, s * 0.26) if P.ratio < 0.5 else h
        g.hst(xl, w * 0.94, C - hb, hb)
    run = [N(cx + w * 0.02, ybt - h / 2, 'h', h), N(w - s * 1.02 / 2, yl, 'v', s * 1.02), N(cx, -o + h / 2, 'h', h), N(r / 2, yl, 'v', r)]
    if g.soft():
        g.rib([N(xin - we / 2, yj, 'v', we)] + run, 'none', ('T', g.a('3')))
    else:
        g.rib(run, 'none', ('T', g.a('3')))
        spring(g, cx + w * 0.02, ybt, xin, 1, h, C * 0.62, sv * 0.7, drop)


@glyph('six', 0x36, 'fig')
def six(g):
    P, C, o = g.P, g.P.cap, g.P.ov
    w = g.w(fig_w(P))
    s = ring_s(g, w)
    h = g.lim(3, C + 2 * o, 0.12)
    l = s * 1.03
    yt6 = C * 0.605 + h * 0.06
    yc = C * 0.5
    yl = (yt6 - o) / 2
    r = tip_w(g)
    g.ring(0, -o, w, yt6, l=l)
    cx = w * 0.515
    g.rib([N(w * 0.975 - r / 2, yc, 'v', r), N(cx, C + o - h / 2, 'h', h), N(l / 2, yc, 'v', l), N(l / 2, yl, 'v', l)], ('T', g.a('6') if P.term != 'ball' else 56), 'none')


@glyph('seven', 0x37, 'fig')
def seven(g):
    P, C = g.P, g.P.cap
    w = g.w(fig_w(P))
    s = ring_s(g, w)
    h = min(g.h, C * 0.26)
    xb = w * 0.17
    if g.soft():
        g.hst(0, w, C - h, h)
        g.rib([(w - s / 2, C - h / 2, None, s), (xb + s * 0.5, 0, None, s)], 'none', 'S')
        return
    g.hst(0, w, C - h, h)
    wd = s * 1.02 if P.ratio < 1 else s * 1.1
    hd = min(g.hd(wd, w - xb, C - h), w * 0.5)
    g.poly([(xb, 0), (xb + hd, 0), (w, C - h), (w, C - h + 1), (w - hd, C - h + 1), (w - hd, C - h)])
    if h < s * 0.5:
        g.poly([(w - hd, C - h), (w, C - h), (w, C), (w - hd * 0.6, C)])
        if P.serif != 'none':
            g.poly([(0, C), (s * 0.34, C), (0, C - h - C * 0.12)])


@glyph('eight', 0x38, 'fig')
def eight(g):
    P, C, o = g.P, g.P.cap, g.P.ov
    w = g.w(fig_w(P))
    s = ring_s(g, w)
    h = g.lim(3, C + 2 * o, 0.12)
    ym = C * 0.535
    d_ = w * 0.05
    hm = h * 0.98
    g.ring(d_, ym - hm / 2, w - d_, C + o, l=s * 0.97, r=s * 0.97, b=hm)
    g.ring(0, -o, w, ym + hm / 2, t=hm)


@glyph('nine', 0x39, 'fig')
def nine(g):
    six(g)
    g.rotate180 = True


GLYPH_ORDER_BASIC = list(REG.keys())
