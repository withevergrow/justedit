"""Constructed glyphs for the set-2 sans families (geometric, grotesk, rounded, condensed, black).

Each function receives a kit.K and draws one glyph with left ink edge near x = 0 (spacing is computed later
from the outlines). Names follow tf/glyphs_basic.py so the shared composites (accents), spacing, kerning and
tables apply unchanged; glyphs not defined here fall back to the pen skeleton of tf/.

Family switches read from the Style (P):
  sx      bowl squareness: 2 round ... 4 squarish ... 8 boxy
  bowl    'full' (bowl meets the stem as a whole oval) | 'half' (D-shaped: half oval plus straight bars)
  term    terminal faces: 'h' | 'v' | angle in degrees
  ap      how far c, e, s, a, g, j, r open (degrees of the bowl left open)
  apexw   flat width of the A, V, W, M apexes as a fraction of the stem (0 = sharp)
  rw, nw  width multipliers for round (O C G Q D) and narrow (B E F L P S) capitals
  v       variants: a (1 single storey | 2 double), t ('plain' | 'hook'), y ('straight' | 'tail'),
          G ('spur' | 'bar'), R ('leg' | 'diag'), M ('vertical' | 'splay'), Q ('cross' | 'tail'), one ('flag' | 'plain'),
          l ('plain' | 'tail'), zero ('plain' | 'slash' | 'dot'), J ('base' | 'cap')
"""
import math
import numpy as np

GEO = {}


def g(*names):
    def deco(fn):
        for n in names:
            GEO[n] = fn
        return fn
    return deco


def hw_of(k, w, dx, dy):
    """Horizontal width of a straight stroke of perpendicular width w and direction (dx, dy)."""
    s = abs(dy) / math.hypot(dx, dy)
    return w / max(s, 0.25)


# ======================================================================= helpers
def bowl_cut_o(k, x0, y0, x1, y1, side, where, ap, l=None, r=None, t=None, b=None):
    """An open bowl (c e s ...): ring then terminal cut."""
    k.ring(x0, y0, x1, y1, l, r, t, b)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    k.term_cut(cx, cy, side, where, ap, (x1 - x0) / 2, (y1 - y0) / 2)


def arch(k, x0, x1, ytop, ry, ybot=None, right_stem=True, left_l=None):
    """Upper half of a bowl from x0 to x1 (outer), top at ytop, vertical radius ry, plus the right stem
    down to ybot (n, h, m). left_l: thickness of the arch where it springs from the left stem."""
    P = k.P
    V, H = k.V, k.H
    cy = ytop - ry
    k.part()
    k.add(_se(x0, cy - ry, x1, ytop, k.n))
    li = x0 + (left_l if left_l is not None else V * P.join)
    k.sub(_se(li, cy - ry + H, x1 - V, ytop - H, k._inner_n(k.n, x1 - x0, 2 * ry, V, H)))
    k.keep_box(x0 - 5, cy, x1 + 5, ytop + 50)
    if right_stem:
        k.rect(x1 - V, ybot if ybot is not None else 0, x1, cy + 1)
    return cy


def cup(k, x0, x1, ybot, ry, ytop=None, left_stem=True):
    """Lower half of a bowl (u, U, J): mirror of arch."""
    P = k.P
    V, H = k.V, k.H
    cy = ybot + ry
    if left_stem and ytop is not None:
        k.rect(x0, cy - 1, x0 + V, ytop)
    k.part()
    k.add(_se(x0, ybot, x1, cy + ry, k.n))
    k.sub(_se(x0 + V, ybot + H, x1 - V * P.join, cy + ry - H, k._inner_n(k.n, x1 - x0, 2 * ry, V, H)))
    k.keep_box(x0 - 5, ybot - 50, x1 + 5, cy)
    return cy


def _se(x0, y0, x1, y1, n):
    from .kit import se_poly
    return se_poly(x0, y0, x1, y1, n)


def side_bowl(k, xs, x1, y0, y1, side='r', l=None, t=None, b=None, full=None):
    """A bowl attached to a stem whose inner edge is at xs (b d p q D P B R): 'half' = straight bars from
    the stem then a half oval; 'full' = a whole oval whose stem side is hidden in the stem."""
    P = k.P
    V, H = k.V, k.H
    full = (P.bowl == 'full') if full is None else full
    t = H if t is None else t
    b = H if b is None else b
    if side == 'r':
        if full:
            k.ring(xs - V, y0, x1, y1, V * P.join + 0.0, l if l is not None else V, t, b)
        else:
            w = x1 - xs
            ry = (y1 - y0) / 2
            rx = min(w, ry * P.bowlr)
            cx = x1 - rx
            k.ring(cx - rx, y0, x1, y1, V, l if l is not None else V, t, b)
            k.keep_box(cx, y0 - 50, x1 + 50, y1 + 50)
            if cx > xs:
                k.rect(xs - 1, y1 - t, cx + 1, y1)
                k.rect(xs - 1, y0, cx + 1, y0 + b)
    else:
        if full:
            k.ring(x1, y0, xs + V, y1, l if l is not None else V, V * P.join, t, b)
        else:
            w = xs - x1
            ry = (y1 - y0) / 2
            rx = min(w, ry * P.bowlr)
            cx = x1 + rx
            k.ring(x1, y0, cx + rx, y1, l if l is not None else V, V, t, b)
            k.keep_box(x1 - 50, y0 - 50, cx, y1 + 50)
            if cx < xs:
                k.rect(cx - 1, y1 - t, xs + 1, y1)
                k.rect(cx - 1, y0, xs + 1, y0 + b)


def hook_down(k, x0, x1, ybot, ry, ap, ytop):
    """Stem on the right from ytop down into a hook that ends on the left (g j J y)."""
    V = k.V
    cy = ybot + ry
    k.ring(x0, ybot, x1, cy + ry)
    k.keep_box(x0 - 5, ybot - 50, x1 + 5, cy)
    k.term_cut((x0 + x1) / 2, cy, 'l', 'bot', ap, (x1 - x0) / 2, ry)
    k.rect(x1 - V, cy - 1, x1, ytop)
    return cy


def hook_up(k, x0, x1, ytop, ry, ap, ybot):
    """Stem on the left from ybot up into a hook that ends on the right (f, r-like)."""
    V = k.V
    cy = ytop - ry
    k.ring(x0, cy - ry, x1, ytop)
    k.keep_box(x0 - 5, cy, x1 + 5, ytop + 50)
    k.term_cut((x0 + x1) / 2, cy, 'r', 'top', ap, (x1 - x0) / 2, ry)
    k.rect(x0, ybot, x0 + V, cy + 1)
    return cy


def legs_v(k, x0, x1, ytop, ybot, vw, lw=None, rw=None):
    """A V shape between x0 and x1 (outer top corners), flat vertex of width vw at ybot."""
    lw = k.V if lw is None else lw
    rw = k.V if rw is None else rw
    cx = (x0 + x1) / 2
    hl = hw_of(k, lw, cx - x0, ytop - ybot)
    hr = hw_of(k, rw, x1 - cx, ytop - ybot)
    k.part()
    k.add([(x0, ytop), (x0 + hl, ytop), (cx - vw / 2 + hl, ybot), (cx - vw / 2, ybot)])
    k.add([(x1 - hr, ytop), (x1, ytop), (cx + vw / 2, ybot), (cx + vw / 2 - hr, ybot)])
    k.keep([(x0, ytop), (x1, ytop), (cx + vw / 2, ybot), (cx - vw / 2, ybot)])
    return hl, hr


def legs_a(k, x0, x1, ytop, ybot, vw, lw=None, rw=None):
    lw = k.V if lw is None else lw
    rw = k.V if rw is None else rw
    cx = (x0 + x1) / 2
    hl = hw_of(k, lw, cx - x0, ytop - ybot)
    hr = hw_of(k, rw, x1 - cx, ytop - ybot)
    k.part()
    k.add([(x0, ybot), (x0 + hl, ybot), (cx - vw / 2 + hl, ytop), (cx - vw / 2, ytop)])
    k.add([(x1 - hr, ybot), (x1, ybot), (cx + vw / 2, ytop), (cx + vw / 2 - hr, ytop)])
    k.keep([(x0, ybot), (x1, ybot), (cx + vw / 2, ytop), (cx - vw / 2, ytop)])
    return hl, hr


def _inter(a, da, b, db):
    M = np.array([[da[0], -db[0]], [da[1], -db[1]]], float)
    s, _ = np.linalg.solve(M, np.array([b[0] - a[0], b[1] - a[1]], float))
    return (a[0] + da[0] * s, a[1] + da[1] * s)


def arm_leg(k, w, top, yj, frac=None, x0=0.0):
    """K / k: an arm from the stem to the top right and a leg that springs from the arm to the base right.
    Both diagonals end cleanly: the arm inside the stem, the leg on the arm's upper edge."""
    P = k.P
    V = k.V
    t = thin(k)
    frac = P.kleg if frac is None else frac
    hu = hw_of(k, t, w - V, top - yj)
    p1 = (x0 + w - hu / 2, top)
    p0 = (x0 + V * 0.5, yj)
    d = (p1[0] - p0[0], p1[1] - p0[1])
    # extend the arm down-left past the stem's outer edge (clipped below)
    s = (V * 1.5) / d[0]
    pe = (p0[0] - d[0] * s, p0[1] - d[1] * s)
    k.quad([(pe[0] - hu / 2, pe[1]), (pe[0] + hu / 2, pe[1]), (p1[0] + hu / 2, top), (p1[0] - hu / 2, top)])
    k.keep_box(x0, 0, x0 + w + 2, top)
    # leg
    xv = x0 + V
    tq = (xv - p0[0]) / d[0] + frac * (1 - (xv - p0[0]) / d[0])
    q0 = (p0[0] + d[0] * tq, p0[1] + d[1] * tq)
    hl = hw_of(k, V * P.kw, w - q0[0], q0[1])
    b0, b1 = (x0 + w - hl, 0.0), (x0 + w, 0.0)
    dl = (q0[0] - (x0 + w - hl / 2), q0[1])
    up_a, up_d = (p0[0] - hu / 2, p0[1]), d
    t0 = _inter(b0, dl, up_a, up_d)
    t1 = _inter(b1, dl, up_a, up_d)
    k.quad([b0, b1, t1, t0])


def dw(k, w, frac=1.0):
    """Horizontal width of a flat diagonal (X Z x z): a multiple of the stem, never more than about half the letter."""
    return min(k.V * k.P.xd * frac, w * 0.46)


def thin(k):
    """Width of the thinner diagonal in A V W M N (a little contrast keeps diagonals even)."""
    return k.V * k.P.diag


def stacked_s(k, x0, x1, y0, y1, ap_top, ap_bot, inset=None, mid=0.53, spine=None):
    """S built from two open bowls that share a horizontal spine."""
    V, H = k.V, k.H
    sp = H * (spine or k.P.spine)
    ym = y0 + (y1 - y0) * mid
    d = (x1 - x0) * (0.035 if inset is None else inset)
    # upper bowl
    tx0, tx1 = x0 + d, x1 - d
    ty0, ty1 = ym - sp / 2, y1
    tcx, tcy = (tx0 + tx1) / 2, (ty0 + ty1) / 2
    k.ring(tx0, ty0, tx1, ty1, V, V, H, sp)
    k.sub([(tcx, -2000), (3000, -2000), (3000, tcy), (tcx, tcy)])
    k.term_cut(tcx, tcy, 'r', 'top', ap_top, (tx1 - tx0) / 2, (ty1 - ty0) / 2)
    # lower bowl
    by0, by1 = y0, ym + sp / 2
    bcx, bcy = (x0 + x1) / 2, (by0 + by1) / 2
    k.ring(x0, by0, x1, by1, V, V, sp, H)
    k.sub([(-2000, bcy), (bcx, bcy), (bcx, 3000), (-2000, 3000)])
    k.term_cut(bcx, bcy, 'l', 'bot', ap_bot, (x1 - x0) / 2, (by1 - by0) / 2)


# ======================================================================= UPPERCASE
@g('A')
def A(k):
    P = k.P
    C = P.cap
    w = k.Wc(0.78)
    vw = k.V * P.apexw
    hl, hr = legs_a(k, 0, w, C, 0, vw, thin(k), k.V)
    yb = C * P.abar
    k.rect(0, yb, w, yb + k.H)
    cx = w / 2
    k.keep([(0, 0), (w, 0), (cx + vw / 2, C), (cx - vw / 2, C)])
    k.anchors['ogonek'] = w - hr * 0.4


@g('B')
def B(k):
    P = k.P
    C, V, H = P.cap, k.V, k.H
    w = k.Wc(0.64 * P.nw)
    ym = C * 0.54
    k.stem(0, 0, C)
    side_bowl(k, V, w - w * 0.06, ym - H / 2, C, full=False)
    side_bowl(k, V, w, 0, ym + H / 2, full=False)


@g('C')
def C_(k):
    P = k.P
    C, o = P.cap, P.ov
    w = k.Wc(0.76 * P.rw)
    bowl_cut_o(k, 0, -o, w, C + o, 'r', 'both', P.ap)
    k.anchors['cedilla'] = w * 0.52


@g('D')
def D(k):
    P = k.P
    C, V = P.cap, k.V
    w = k.Wc(0.74 * P.rw)
    k.stem(0, 0, C)
    side_bowl(k, V, w, 0, C, full=False)


def E_like(k, w, F=False, mid=0.5, arms=(1.0, 0.92, 1.0)):
    P = k.P
    C, V, H = P.cap, k.V, k.H
    k.stem(0, 0, C)
    k.rect(0, C - H, w * arms[0], C)
    ym = C * mid + H * 0.04
    k.rect(0, ym - H / 2, w * arms[1], ym + H / 2)
    if not F:
        k.rect(0, 0, w * arms[2], H)


@g('E')
def E(k):
    w = k.Wc(0.58 * k.P.nw, 1)
    E_like(k, w)
    k.anchors['ogonek'] = w * 0.8


@g('F')
def F(k):
    w = k.Wc(0.56 * k.P.nw, 1)
    E_like(k, w, True, 0.48)


@g('G')
def G_(k):
    P = k.P
    C, o, V, H = P.cap, P.ov, k.V, k.H
    w = k.Wc(0.80 * P.rw)
    ybar = C * P.gbar
    k.ring(0, -o, w, C + o)
    cx, cy = w / 2, C / 2
    k.term_cut(cx, cy, 'r', 'top', P.ap_G, w / 2, C / 2 + o)
    k.sub([(cx, ybar), (3000, ybar), (3000, cy + 1), (cx, cy + 1)])
    k.rect(w * P.gbarx, ybar - H, w, ybar)
    k.keep(_se(0, -o, w, C + o, k.n))
    if P.v['G'] == 'spur':
        k.rect(w - V, -o * 0.5, w, ybar)
        k.cut([(w, -200), (3000, -200), (3000, 2000), (w, 2000)])


@g('H')
def H_(k):
    P = k.P
    C, V, H = P.cap, k.V, k.H
    w = k.Wc(0.72)
    k.stem(0, 0, C)
    k.stem(w - V, 0, C)
    ym = C * 0.5 + H * 0.04
    k.rect(0, ym - H / 2, w, ym + H / 2)


@g('I')
def I_(k):
    k.stem(0, 0, k.P.cap)


@g('J')
def J_(k):
    P = k.P
    C, V = P.cap, k.V
    w = k.Wc(0.56)
    ry = min(w * 0.55, C * 0.36)
    hook_down(k, 0, w, -P.ov, ry, P.ap_j, C)


@g('K')
def K_(k):
    P = k.P
    C, V = P.cap, k.V
    w = k.Wc(0.68)
    k.stem(0, 0, C)
    arm_leg(k, w, C, C * 0.36)


@g('L')
def L_(k):
    P = k.P
    C, V, H = P.cap, k.V, k.H
    w = k.Wc(0.54 * P.nw, 1)
    k.stem(0, 0, C)
    k.rect(0, 0, w, H)
    k.anchors['caron'] = V * 1.6
    k.anchors['top'] = V * 0.5


@g('M')
def M_(k):
    P = k.P
    C, V = P.cap, k.V
    w = k.Wc(0.90, 3)
    t = thin(k)
    vw = V * P.apexw
    ybot = 0 if P.mdepth >= 1 else C * (1 - P.mdepth)
    if P.v['M'] == 'splay':
        sp = w * 0.08
        legs_a(k, 0, w / 2 + V * 0.3, C, 0, vw, V, t)
        legs_a(k, w / 2 - V * 0.3, w, C, 0, vw, t, V)
    else:
        k.stem(0, 0, C)
        k.stem(w - V, 0, C)
        cx = w / 2
        hl = hw_of(k, t, cx, C - ybot)
        k.part()
        k.add([(0, C), (hl, C), (cx + vw / 2, ybot), (cx + vw / 2 - hl, ybot)])
        k.add([(w - hl, C), (w, C), (cx - vw / 2 + hl, ybot), (cx - vw / 2, ybot)])
        k.keep([(0, C), (w, C), (w, ybot), (0, ybot)])


@g('N')
def N_(k):
    P = k.P
    C, V = P.cap, k.V
    w = k.Wc(0.74)
    t = thin(k) * 1.04
    k.stem(0, 0, C)
    k.stem(w - V, 0, C)
    hd = hw_of(k, t, w, C)
    k.quad([(0, C), (hd, C), (w, 0), (w - hd, 0)])


@g('O')
def O_(k):
    P = k.P
    C, o = P.cap, P.ov
    w = k.Wc(0.84 * P.rw)
    k.ring(0, -o, w, C + o)


@g('P')
def P_(k):
    P = k.P
    C, V, H = P.cap, k.V, k.H
    w = k.Wc(0.64 * P.nw)
    k.stem(0, 0, C)
    side_bowl(k, V, w, C * 0.44 - H / 2, C, full=False)


@g('Q')
def Q_(k):
    P = k.P
    C, o, V = P.cap, P.ov, k.V
    w = k.Wc(0.84 * P.rw)
    k.ring(0, -o, w, C + o)
    t = V * 0.95
    if P.v['Q'] == 'tail':
        k.quad([(w * 0.56, C * 0.10), (w * 0.56 + t * 1.1, C * 0.10), (w + V * 0.25, -C * 0.10), (w + V * 0.25 - t * 1.2, -C * 0.10)])
    else:
        hd = hw_of(k, t, 1, 1)
        k.quad([(w * 0.52, C * 0.30), (w * 0.52 + hd, C * 0.30), (w + V * 0.15, -o - C * 0.04), (w + V * 0.15 - hd, -o - C * 0.04)])


@g('R')
def R_(k):
    P = k.P
    C, V, H = P.cap, k.V, k.H
    w = k.Wc(0.66 * P.nw)
    k.stem(0, 0, C)
    yb = C * 0.44
    side_bowl(k, V, w - w * 0.03, yb - H / 2, C, full=False)
    if P.v['R'] == 'leg':
        k.rect(w - V, 0, w, yb)
        k.keep_box(0, 0, w, C) if False else None
    else:
        xa = w * 0.40
        hl = hw_of(k, V, w - xa, yb)
        k.quad([(xa, yb), (xa + hl, yb), (w, 0), (w - hl, 0)])


@g('S')
def S_(k):
    P = k.P
    C, o = P.cap, P.ov
    w = k.Wc(0.64 * P.nw)
    stacked_s(k, 0, w, -o, C + o, P.ap_s, P.ap_s)


@g('T')
def T_(k):
    P = k.P
    C, V, H = P.cap, k.V, k.H
    w = k.Wc(0.64, 1)
    k.rect(0, C - H, w, C)
    k.stem(w / 2 - V / 2, 0, C)


@g('U')
def U_(k):
    P = k.P
    C, V, o = P.cap, k.V, P.ov
    w = k.Wc(0.72)
    ry = min(w * 0.5, C * 0.42)
    k.ring(0, -o, w, -o + 2 * ry)
    k.keep_box(-5, -100, w + 5, -o + ry)
    k.rect(0, -o + ry - 1, V, C)
    k.rect(w - V, -o + ry - 1, w, C)


@g('V')
def V_(k):
    P = k.P
    C = P.cap
    w = k.Wc(0.76)
    legs_v(k, 0, w, C, 0, k.V * P.apexw, k.V, thin(k))


@g('W')
def W_(k):
    P = k.P
    C, V = P.cap, k.V
    w = k.Wc(1.08, 3)
    t = thin(k)
    vw = V * P.apexw
    ov = V * 0.30
    legs_v(k, 0, w / 2 + ov, C, 0, vw, V, t)
    legs_v(k, w / 2 - ov, w, C, 0, vw, V, t)


@g('X')
def X_(k):
    P = k.P
    C, V = P.cap, k.V
    w = k.Wc(0.74)
    t = thin(k)
    h1 = dw(k, w, 1.0)
    h2 = dw(k, w, P.diag)
    k.quad([(0, C), (h1, C), (w, 0), (w - h1, 0)])
    k.quad([(w - h2, C), (w, C), (h2, 0), (0, 0)])


@g('Y')
def Y_(k):
    P = k.P
    C, V = P.cap, k.V
    w = k.Wc(0.72)
    yj = C * 0.42
    cx = w / 2
    t = thin(k)
    hl = hw_of(k, V, cx, C - yj)
    hr = hw_of(k, t, cx, C - yj)
    k.part()
    k.add([(0, C), (hl, C), (cx + V / 2, yj), (cx - V / 2, yj)])
    k.add([(w - hr, C), (w, C), (cx + V / 2, yj), (cx - V / 2, yj)])
    k.add([(cx - V / 2 - 0, yj - 0), (cx + V / 2, yj), (cx + V / 2, yj + V * 0.6), (cx - V / 2, yj + V * 0.6)])
    k.stem(cx - V / 2, 0, yj + 1)


@g('Z')
def Z_(k):
    P = k.P
    C, V, H = P.cap, k.V, k.H
    w = k.Wc(0.64)
    k.rect(0, C - H, w, C)
    k.rect(0, 0, w, H)
    hd = dw(k, w, P.zd)
    k.quad([(0, H - 1), (hd, H - 1), (w, C - H + 1), (w - hd, C - H + 1)])


# ======================================================================= lowercase
def ry_arch(k, w):
    P = k.P
    return min((w - k.V * 0.5) * 0.52, P.xh * 0.60) * P.archr


@g('a')
def a_(k):
    P = k.P
    X, V, H, o = P.xh, k.V, k.H, P.ov
    if P.v['a'] == 1:
        w = k.W(0.92)
        k.ring(0, -o, w, X + o, V, V * P.join, H, H)
        k.stem(w - V, 0, X)
        return
    w = k.W(0.84)
    ytop = X + o
    ry = ry_arch(k, w)
    cy = ytop - ry
    # top hook
    k.ring(V * 0.10, cy - ry, w, ytop)
    k.keep_box(-5, cy, w + 5, ytop + 50)
    k.term_cut((V * 0.1 + w) / 2, cy, 'l', 'top', P.ap_a, (w - V * 0.1) / 2, ry)
    k.rect(w - V, 0, w, cy + 1)
    # bowl
    yb = X * P.abowl
    side_bowl(k, w - V, 0, -o, yb, side='l', full=False, t=H * 0.92)


@g('b')
def b_(k):
    P = k.P
    X, V, o = P.xh, k.V, P.ov
    w = k.W(0.94)
    k.stem(0, 0, P.asc)
    side_bowl(k, V, w, -o, X + o)


@g('c')
def c_(k):
    P = k.P
    X, o = P.xh, P.ov
    w = k.W(0.86)
    bowl_cut_o(k, 0, -o, w, X + o, 'r', 'both', P.ap)
    k.anchors['cedilla'] = w * 0.5


@g('d')
def d_(k):
    P = k.P
    X, V, o = P.xh, k.V, P.ov
    w = k.W(0.94)
    k.stem(w - V, 0, P.asc)
    side_bowl(k, w - V, 0, -o, X + o, side='l')
    k.anchors['caron'] = w + V * 0.6
    k.anchors['bar'] = w - V / 2


@g('e')
def e_(k):
    P = k.P
    X, V, H, o = P.xh, k.V, k.H, P.ov
    w = k.W(0.92)
    ym = X * P.ebar
    k.ring(0, -o, w, X + o)
    cx, cy = w / 2, (X) / 2
    # open the lower right below the bar
    ry = X / 2 + o
    k.term_cut(cx, cy, 'r', 'bot', P.ap_e, w / 2, ry)
    if ym - H / 2 > cy:
        k.sub([(cx, cy - 1), (3000, cy - 1), (3000, ym - H / 2), (cx, ym - H / 2)])
    eh = H * P.ebarh
    k.rect(V * 0.5, ym - eh / 2, w - V * 0.3, ym + eh / 2)
    k.keep(_se(0, -o, w, X + o, k.n))
    k.anchors['ogonek'] = w * 0.55


@g('f')
def f_(k):
    P = k.P
    X, V, H = P.xh, k.V, k.H
    A = P.asc + P.ov
    w = k.W(0.50, 1)
    rx = (w * 0.62 + V * 0.5)
    ry = min(rx * 1.05, (A - X) * 0.95)
    xs = w * 0.22
    hook_up(k, xs, xs + 2 * rx, A, ry, P.ap_f, 0)
    k.rect(0, X - H, xs + V + w * 0.44, X)
    k.anchors['top'] = xs + V / 2


@g('g')
def g_(k):
    P = k.P
    X, V, H, o, D = P.xh, k.V, k.H, P.ov, P.desc
    w = k.W(0.94)
    k.stem(w - V, D * 0.55, X)
    side_bowl(k, w - V, 0, -o * 0 + X * P.gbowl, X + o, side='l')
    ry = min(w * 0.42, (-D) * 0.62)
    hook_down(k, V * 0.15, w, D - o, ry, P.ap_g, D * 0.4 + 0)
    k.anchors['top'] = w / 2


@g('h')
def h_(k):
    P = k.P
    X, V = P.xh, k.V
    w = k.W(0.86)
    k.stem(0, 0, P.asc)
    arch(k, 0, w, X + P.ov, ry_arch(k, w))
    k.anchors['top'] = V / 2
    k.anchors['bar'] = V / 2


@g('i')
def i_(k):
    P = k.P
    X, V = P.xh, k.V
    k.stem(0, 0, X)
    r = V * P.dotr
    k.dot(V / 2, X + P.idot + r, r)


@g('dotlessi')
def dotlessi(k):
    k.stem(0, 0, k.P.xh)


def j_body(k):
    P = k.P
    X, V, D = P.xh, k.V, P.desc
    if P.v.get('j') == 'straight':
        k.stem(0, D, X)
        return
    w = k.W(P.jw, 1)
    ry = min(w * 0.62, -D * 0.62)
    hook_down(k, -w + V, V, D - P.ov, ry, P.ap_j, X)


@g('j')
def j_(k):
    P = k.P
    j_body(k)
    r = k.V * P.dotr
    k.dot(k.V / 2, P.xh + P.idot + r, r)
    k.anchors['top'] = k.V / 2


@g('dotlessj')
def dotlessj(k):
    j_body(k)
    k.anchors['top'] = k.V / 2


@g('k')
def k_(k):
    P = k.P
    X, V = P.xh, k.V
    w = k.W(0.80)
    k.stem(0, 0, P.asc)
    arm_leg(k, w, X, X * 0.30)
    k.anchors['top'] = V / 2


@g('l')
def l_(k):
    P = k.P
    V = k.V
    if P.v['l'] == 'tail':
        w = k.W(0.42, 1)
        ry = min(w * 0.6, P.xh * 0.3)
        cup(k, 0, w + V, -P.ov, ry, P.asc)
        k.term_cut((w + V) / 2, -P.ov + ry, 'r', 'bot', P.ap_j, (w + V) / 2, ry)
    else:
        k.stem(0, 0, P.asc)
    k.anchors['top'] = V / 2
    k.anchors['caron'] = V * 1.6


@g('m')
def m_(k):
    P = k.P
    X, V = P.xh, k.V
    w1 = k.W(0.70 * P.mw)
    k.stem(0, 0, X)
    arch(k, 0, w1, X + P.ov, ry_arch(k, w1))
    arch(k, w1 - V, 2 * w1 - V, X + P.ov, ry_arch(k, w1))


@g('n')
def n_(k):
    P = k.P
    X = P.xh
    w = k.W(0.86)
    k.stem(0, 0, X)
    arch(k, 0, w, X + P.ov, ry_arch(k, w))


@g('o')
def o_(k):
    P = k.P
    X, o = P.xh, P.ov
    w = k.W(0.96 * P.rwl)
    k.ring(0, -o, w, X + o)


@g('p')
def p_(k):
    P = k.P
    X, V, o = P.xh, k.V, P.ov
    w = k.W(0.94)
    k.stem(0, P.desc, X)
    side_bowl(k, V, w, -o, X + o)


@g('q')
def q_(k):
    P = k.P
    X, V, o = P.xh, k.V, P.ov
    w = k.W(0.94)
    k.stem(w - V, P.desc, X)
    side_bowl(k, w - V, 0, -o, X + o, side='l')


@g('r')
def r_(k):
    P = k.P
    X, V = P.xh, k.V
    w = k.W(0.58, 1)
    k.stem(0, 0, X)
    rx = w * 0.62 + V * 0.4
    ry = min(rx * 1.0, X * 0.56) * P.archr
    hook_up(k, 0, 2 * rx, X + P.ov, ry, P.ap_r, 0)


@g('s')
def s_(k):
    P = k.P
    X, o = P.xh, P.ov
    w = k.W(0.76 * P.nwl)
    stacked_s(k, 0, w, -o, X + o, P.ap_s, P.ap_s)


@g('t')
def t_(k):
    P = k.P
    X, V, H = P.xh, k.V, k.H
    w = k.W(0.52, 1)
    top = X + (P.asc - X) * P.ttop
    xs = w * 0.22
    if P.v['t'] == 'hook':
        ry = min(w * 0.55, X * 0.28)
        x1 = xs + (w - xs) * 1.25
        cup(k, xs, x1, -P.ov, ry, top, True)
        k.term_cut((xs + x1) / 2, -P.ov + ry, 'r', 'bot', P.ap_j, (x1 - xs) / 2, ry)
    else:
        k.stem(xs, 0, top)
    k.rect(0, X - H, w, X)
    k.anchors['top'] = xs + V / 2
    k.anchors['caron'] = xs + V * 1.6


@g('u')
def u_(k):
    P = k.P
    X, V = P.xh, k.V
    w = k.W(0.86)
    k.stem(w - V, 0, X)
    ry = ry_arch(k, w)
    cup(k, 0, w, -P.ov, ry, X)
    k.anchors['ogonek'] = w - V * 0.3


@g('v')
def v_(k):
    P = k.P
    X = P.xh
    w = k.W(0.84)
    legs_v(k, 0, w, X, 0, k.V * P.apexw, k.V, thin(k))


@g('w')
def w_(k):
    P = k.P
    X, V = P.xh, k.V
    w = k.W(1.26, 3)
    t = thin(k)
    vw = V * P.apexw
    ov = V * 0.30
    legs_v(k, 0, w / 2 + ov, X, 0, vw, V, t)
    legs_v(k, w / 2 - ov, w, X, 0, vw, V, t)


@g('x')
def x_(k):
    P = k.P
    X, V = P.xh, k.V
    w = k.W(0.82)
    h1 = dw(k, w, 1.0)
    h2 = dw(k, w, P.diag)
    k.quad([(0, X), (h1, X), (w, 0), (w - h1, 0)])
    k.quad([(w - h2, X), (w, X), (h2, 0), (0, 0)])


@g('y')
def y_(k):
    P = k.P
    X, V, D = P.xh, k.V, P.desc
    w = k.W(0.84)
    t = thin(k)
    cx = w / 2
    vw = V * P.apexw
    hl, hr = legs_v(k, 0, w, X, 0, vw, V, t)
    # the right arm carries on to the descender
    xo0 = cx + vw / 2
    slope = (w - xo0) / X
    xoD = xo0 + slope * D
    k.quad([(xo0 - hr, 2), (xo0, 2), (xoD, D), (xoD - hr, D)])


@g('z')
def z_(k):
    P = k.P
    X, V, H = P.xh, k.V, k.H
    w = k.W(0.74)
    k.rect(0, X - H, w, X)
    k.rect(0, 0, w, H)
    hd = dw(k, w, P.zd)
    k.quad([(0, H - 1), (hd, H - 1), (w, X - H + 1), (w - hd, X - H + 1)])


# ======================================================================= figures
def FW(k, frac):
    return k.Wc(frac * k.P.fw)


@g('zero')
def zero(k):
    P = k.P
    C = P.cap
    w = FW(k, 0.66)
    k.ring(0, -P.ov, w, C + P.ov, n=max(k.n, 2.0))
    if P.v['zero'] == 'slash':
        h = hw_of(k, k.H, w, C)
        k.quad([(w * 0.22, C * 0.2), (w * 0.22 + k.V * 0.7, C * 0.2), (w * 0.78, C * 0.8), (w * 0.78 - k.V * 0.7, C * 0.8)])
    elif P.v['zero'] == 'dot':
        r = k.V * 0.42
        k.dot(w / 2, C / 2, r)


@g('one')
def one(k):
    P = k.P
    C, V, H = P.cap, k.V, k.H
    w = FW(k, 0.44)
    xs = w - V
    k.stem(xs, 0, C)
    if P.v['one'] == 'flag':
        hf = hw_of(k, H * 1.05, 1, 0.7)
        k.quad([(xs + 1, C), (xs + 1, C - H * 1.5), (0, C - C * 0.24 - H * 0.8), (0, C - C * 0.24 + H * 0.2)])
        k.clip_all([(-50, 0), (w + 50, 0), (w + 50, C), (-50, C)])


@g('two')
def two(k):
    P = k.P
    C, V, H, o = P.cap, k.V, k.H, P.ov
    w = FW(k, 0.62)
    ry = C * P.two_r
    cy = C + o - ry
    rx = w / 2
    cx = rx
    k.ring(0, cy - ry, w, C + o)
    k.term_cut(cx, cy, 'l', 'top', P.ap_2, rx, ry)
    rxc, ryc = rx - V / 2, ry - H / 2
    B = np.array([V * 0.5, H * 0.5])
    # where the bowl's centre line runs parallel to the line down to the base: leave the bowl there
    best = None
    for i in range(0, 90):
        th = math.radians(-i)
        p = np.array([cx + rxc * math.cos(th), cy + ryc * math.sin(th)])
        tan = np.array([-rxc * math.sin(th), ryc * math.cos(th)])
        tan = -tan / np.linalg.norm(tan)
        d = B - p
        d = d / np.linalg.norm(d)
        err = 1 - float(np.dot(tan, d))
        if best is None or err < best[0]:
            best = (err, i, p, d)
    _, deg, p0, d = best
    k.cut_wedge(cx, cy, 180, 360 - deg)
    nrm = np.array([-d[1], d[0]]) * V * 0.52
    k.quad([p0 + nrm, p0 - nrm, B - nrm + d * V, B + nrm + d * V])
    k.keep_box(-50, 0, w, C + 100)
    k.rect(0, 0, w, H)


@g('three')
def three(k):
    P = k.P
    C, V, H, o = P.cap, k.V, k.H, P.ov
    w = FW(k, 0.62)
    ym = C * 0.55
    # upper bowl (open left), lower bowl (open left)
    tx0 = w * 0.06
    k.ring(tx0, ym - H / 2, w - w * 0.04, C + o)
    tcx, tcy = (tx0 + w - w * 0.04) / 2, (ym - H / 2 + C + o) / 2
    k.term_cut(tcx, tcy, 'l', 'top', P.ap_3, (w - w * 0.04 - tx0) / 2, (C + o - ym + H / 2) / 2)
    k.sub([(-100, ym - H / 2 - 50), (tcx * 0.85, ym - H / 2 - 50), (tcx * 0.85, tcy), (-100, tcy)])
    k.ring(0, -o, w, ym + H / 2)
    bcx, bcy = w / 2, (ym + H / 2 - o) / 2
    k.term_cut(bcx, bcy, 'l', 'bot', P.ap_3, w / 2, (ym + H / 2 + o) / 2)
    k.sub([(-100, bcy), (bcx * 0.85, bcy), (bcx * 0.85, ym + H / 2 + 50), (-100, ym + H / 2 + 50)])


@g('four')
def four(k):
    P = k.P
    C, V, H = P.cap, k.V, k.H
    w = FW(k, 0.68)
    xs = w - V - w * 0.12
    yb = C * 0.30
    k.stem(xs, 0, C)
    k.rect(0, yb - H / 2, w, yb + H / 2)
    hd = hw_of(k, V * 0.95, xs, C - yb)
    k.quad([(0, yb - H / 2), (hd, yb - H / 2), (xs + V, C), (xs + V - hd, C)])
    k.clip_all([(-50, 0), (w + 50, 0), (w + 50, C), (-50, C)])


@g('five')
def five(k):
    P = k.P
    C, V, H, o = P.cap, k.V, k.H, P.ov
    w = FW(k, 0.64)
    ym = C * P.fiveb
    ry = (ym + 2 * o) / 2
    k.ring(0, -o, w, ym + o)
    bcx, bcy = w / 2, ym / 2
    k.term_cut(bcx, bcy, 'l', 'bot', P.ap_3, w / 2, ry)
    xl = w * 0.06
    k.sub([(-100, bcy), (xl + V * 0.5, bcy), (xl + V * 0.5, ym + 100), (-100, ym + 100)])
    # stem meets the bowl's shoulder
    k.stem(xl, bcy + ry * 0.42, C, V)
    k.rect(xl, C - H, w * 0.92, C)


@g('six')
def six(k):
    P = k.P
    C, V, H, o = P.cap, k.V, k.H, P.ov
    w = FW(k, 0.64)
    yb = C * P.sixb
    k.ring(0, -o, w, yb + o)
    bcy = (yb - o + o) / 2
    if k.n > 3.0:
        # squared six: a corner piece from the bowl's left side up and over to a flat arm
        ty0 = C * 0.42
        k.ring(0, ty0, w, C + o)
        tcx, tcy = w / 2, (ty0 + C + o) / 2
        k.keep_box(-5, tcy, tcx + 1, C + 100)
        k.rect(0, bcy, V, tcy + 1)
        k.rect(tcx - 1, C + o - H, w * 0.92, C + o)
        return
    # the tall outer curve: left side up from the bowl, over the top, ending in a terminal on the right
    k.ring(0, -o, w, C + o)
    cx, cy = w / 2, C / 2
    k.keep_box(-5, bcy, w + 5, C + 100)
    k.sub([(cx, bcy - 1), (3000, bcy - 1), (3000, cy), (cx, cy)])
    k.term_cut(cx, cy, 'r', 'top', P.ap_6, w / 2, C / 2 + o)


@g('seven')
def seven(k):
    P = k.P
    C, V, H = P.cap, k.V, k.H
    w = FW(k, 0.60)
    k.rect(0, C - H, w, C)
    xb = w * 0.22
    hd = hw_of(k, V * 1.02, w - xb, C)
    k.quad([(xb, 0), (xb + hd, 0), (w, C - H + 1), (w - hd, C - H + 1)])
    k.clip_all([(-50, 0), (w + 50, 0), (w + 50, C), (-50, C)])


@g('eight')
def eight(k):
    P = k.P
    C, V, H, o = P.cap, k.V, k.H, P.ov
    w = FW(k, 0.64)
    ym = C * 0.55
    k.ring(w * 0.05, ym - H / 2, w * 0.95, C + o)
    k.ring(0, -o, w, ym + H / 2)


@g('nine')
def nine(k):
    six(k)
    k.rotate180 = True


# ======================================================================= marks (centred on x = 0)
def mark_base(k, kind):
    P = k.P
    upper = k.name.endswith('.case')
    base = 0 if kind in ('cedilla', 'ogonek', 'commaaccent') else (P.cap if upper else P.xh)
    if kind == 'caronalt':
        base = P.cap if upper else P.asc
    return base, upper


def _mark(kind):
    def fn(k):
        P = k.P
        base, upper = mark_base(k, kind)
        sc = 0.80 if upper else 1.0
        s = P.st * P.markw
        gap = (P.mgap + P.xh * 0.04) * sc
        y0 = base + gap
        Hm = (P.markh + s * 0.35) * sc
        W = P.xh * 0.34 + s * 0.9
        r = s * 0.62 * P.dotr / 0.62
        k.V = s
        k.H = s * P.ratio
        if kind in ('acute', 'grave'):
            sg = 1 if kind == 'acute' else -1
            hd = hw_of(k, s * 0.95, W * 0.5, Hm)
            x0 = -sg * W * 0.24
            x1 = sg * W * 0.26
            k.quad([(x0 - hd * 0.5, y0), (x0 + hd * 0.5, y0), (x1 + hd * 0.5, y0 + Hm), (x1 - hd * 0.5, y0 + Hm)])
        elif kind in ('circumflex', 'caron'):
            hh = Hm * 0.82
            vw = s * 0.9
            if kind == 'circumflex':
                legs_a(k, -W * 0.5, W * 0.5, y0 + hh, y0, vw, s * 0.85, s * 0.85)
                k.keep([(-W, y0), (W, y0), (W, y0 + hh), (-W, y0 + hh)])
            else:
                legs_v(k, -W * 0.5, W * 0.5, y0 + hh, y0, vw, s * 0.85, s * 0.85)
                k.keep([(-W, y0), (W, y0), (W, y0 + hh), (-W, y0 + hh)])
        elif kind == 'tilde':
            th = s * 0.78
            a = Hm * 0.25
            yc = y0 + Hm * 0.40
            pts_t, pts_b = [], []
            for i in range(41):
                t = i / 40
                x = -W * 0.55 + W * 1.1 * t
                y = yc + a * math.sin(t * 2 * math.pi + math.pi * 0.0) * (-1) * -1
                y = yc - a * math.sin((t - 0.0) * 2 * math.pi) * -1
                pts_t.append((x, y + th / 2))
                pts_b.append((x, y - th / 2))
            k.quad(pts_t + pts_b[::-1])
        elif kind == 'macron':
            k.rect(-W * 0.5, y0 + Hm * 0.25, W * 0.5, y0 + Hm * 0.25 + s * 0.8 * P.ratio)
        elif kind == 'breve':
            ry = Hm * 0.62
            k.ring(-W * 0.48, y0, W * 0.48, y0 + 2 * ry, s * 0.8, s * 0.8, s * 0.7, s * 0.7, n=2.0)
            k.keep_box(-W, y0 - 10, W, y0 + ry)
        elif kind == 'dotaccent':
            k.dot(0, y0 + r, r)
        elif kind == 'dieresis':
            d = max(W * 0.34, r * 1.75)
            k.dot(-d, y0 + r, r)
            k.dot(d, y0 + r, r)
        elif kind == 'ring':
            R = max(W * 0.30, s * 1.0)
            k.ring(-R, y0, R, y0 + 2 * R * 0.94, s * 0.62, s * 0.62, s * 0.58, s * 0.58, n=2.0)
        elif kind == 'hungarumlaut':
            for dx in (-W * 0.28, W * 0.28):
                hd = hw_of(k, s * 0.85, W * 0.4, Hm)
                k.quad([(dx - W * 0.16 - hd / 2, y0), (dx - W * 0.16 + hd / 2, y0), (dx + W * 0.2 + hd / 2, y0 + Hm), (dx + W * 0.2 - hd / 2, y0 + Hm)])
        elif kind == 'cedilla':
            th = s * 0.72
            k.V, k.H = th, th * 0.9
            yt, yb = -P.xh * 0.10, -P.xh * 0.36
            rx = (yt - yb) * 0.52
            k.rect(-th / 2, yt - th * 0.4, th / 2, 4)
            k.ring(-rx * 0.9, yb, rx * 1.1, yt, th, th, th * 0.9, th * 0.9, n=2.0)
            cx, cy = rx * 0.1, (yt + yb) / 2
            k.sub([(-2000, cy), (cx, cy), (cx, 2000), (-2000, 2000)])
            k.term_cut(cx, cy, 'l', 'bot', 25, rx, (yt - yb) / 2)
        elif kind == 'ogonek':
            th = s * 0.74
            k.V, k.H = th, th * 0.9
            yt, yb = P.xh * 0.10, -P.xh * 0.32
            rx = (yt - yb) * 0.40
            k.ring(-rx * 1.6, yb, rx * 0.4, yt, th, th, th * 0.9, th * 0.9, n=2.0)
            cx, cy = -rx * 0.6, (yt + yb) / 2
            k.sub([(cx, cy), (2000, cy), (2000, 2000), (cx, 2000)])
            k.term_cut(cx, cy, 'r', 'bot', 20, rx, (yt - yb) / 2)
            k.keep_box(-2000, -2000, 2000, P.xh * 0.04)
        elif kind in ('commaaccent', 'caronalt', 'commaturned'):
            rr = s * 0.5
            if kind == 'commaaccent':
                comma_shape(k, 0, -P.xh * 0.10 - rr, rr)
            elif kind == 'caronalt':
                comma_shape(k, 0, base - rr * 1.6, rr)
            else:
                comma_shape(k, 0, y0 + rr * 2.6, rr, turned=True)
        k.is_mark = True
    return fn


def comma_shape(k, x, y, r, turned=False):
    """Dot with a tapered tail (comma, quotes, accents); (x, y) = dot centre."""
    P = k.P
    k.dot(x, y, r)
    tl = r * 2.4
    sg = -1 if not turned else 1
    k.quad([(x + r * 0.95 * (1 if not turned else -1), y), (x - r * 0.15 * (1 if not turned else -1), y),
            (x - r * 1.05 * (1 if not turned else -1), y + sg * tl), (x - r * 0.45 * (1 if not turned else -1), y + sg * tl)])
    if P.dot == 'square':
        return


for _kind in ('grave', 'acute', 'circumflex', 'caron', 'tilde', 'macron', 'breve', 'dotaccent', 'dieresis', 'ring',
              'hungarumlaut', 'cedilla', 'ogonek', 'commaaccent', 'commaturned', 'caronalt'):
    GEO[_kind + 'comb'] = _mark(_kind)
    GEO[_kind + 'comb.case'] = _mark(_kind)
