"""Punctuation, symbols, currency, accents and the letters that are not simple compositions."""
import copy
import math
import numpy as np
from .pen import N, curve, flatten, K90
from .glyphs_basic import REG, glyph, clamp, level, tip_w, S_shape, arch, sbowl, fig_w, ring_s, e_body
from . import glyphs_basic as B


def mid(P):
    """Height of the maths axis and dashes."""
    return P.xh * 0.52


def bar(g, x0, x1, yc, h, c0='S', c1='S'):
    """Horizontal bar h thick, centred on yc."""
    g.hst(x0, x1, yc - h / 2, h, c0, c1)


def stick(g, x0, y0, x1, y1, w, c0='S', c1='S'):
    """Straight stroke w thick with square ends."""
    g.rib([(x0, y0, None, w), (x1, y1, None, w)], c0, c1)


def lean(g, w, yb, yt, t, rise=True):
    """Slanted stroke t thick with level ends, filling 0..w from yb to yt."""
    hd = min(g.hd(t, w, yt - yb), w * 0.7)
    if rise:
        g.slab(0, yb, w - hd, yt, hd, w=t)
    else:
        g.slab(w - hd, yb, 0, yt, hd, w=t)


def sign(g):
    """Stroke of the maths signs: one weight in every direction."""
    r = min(1.35, max(0.44, g.P.ratio))
    return min(g.s * r * 0.92, g.P.xh * 0.22)


def stop_r(g):
    """Radius of a full stop."""
    return g.st * max(0.66, g.P.dotr)


# ===================================================================== punctuation
@glyph('space', 0x20, 'sym')
def space(g):
    g.adv = max(g.P.V(0.50, 0) * 0.62 + g.P.track * 2, g.P.spacemin)


@glyph('period', 0x2E, 'sym')
def period(g):
    r = stop_r(g)
    g.dot(r, r, r)


def comma_shape(g, x, y, r, up=False):
    """A dot with a tail; (x, y) is the dot's centre. up: turned half round (the cedilla of a g)."""
    f = -1 if up else 1
    P = g.P

    def pt(a, b):
        return (x + f * a * r, y + f * b * r)
    if P.dot == 'square':
        q = 0.9
        g.poly([pt(-q, q), pt(q, q), pt(q, -q * 0.85), pt(q * 0.10, -2.75), pt(-q * 0.80, -2.75), pt(-q * 0.02, -q), pt(-q, -q)])
        return
    if P.dot == 'diamond':
        q = 1.22
        g.poly([pt(0, q), pt(q, 0), pt(-0.75, -2.75), pt(-0.35, -q * 0.72), pt(-q, 0)])
        return
    if g.soft():
        g.dot(x, y, r)
    else:
        g.dot(x, y, r)
    o = flatten(curve(np.array(pt(1, 0)), np.array([0.0, -1.0 * f]), np.array(pt(-0.62, -2.62)), np.array([-0.80 * f, -0.60 * f]), K90), 1.5, 16)
    i = flatten(curve(np.array(pt(-0.86, -2.22)), np.array([0.80 * f, 0.60 * f]), np.array(pt(0.10, -0.55)), np.array([0.25 * f, 0.97 * f]), K90), 1.5, 12)
    pts = [pt(0, 0.2)] + [pt(1, 0.0)] + [tuple(q) for q in o] + [tuple(q) for q in i]
    g._add_poly(pts)


@glyph('comma', 0x2C, 'sym')
def comma(g):
    r = stop_r(g)
    comma_shape(g, r, r, r)


def dot_r(g):
    """Dots of : ; ! ? - as big as the full stop, unless two would run together."""
    return min(stop_r(g), g.P.xh * 0.205)


@glyph('colon', 0x3A, 'sym')
def colon(g):
    r = dot_r(g)
    g.dot(r, r, r)
    g.dot(r, g.P.xh - r, r)


@glyph('semicolon', 0x3B, 'sym')
def semicolon(g):
    r = dot_r(g)
    comma_shape(g, r, r, r)
    g.dot(r, g.P.xh - r, r)


@glyph('exclam', 0x21, 'sym')
def exclam(g):
    P = g.P
    C = P.cap
    r = min(stop_r(g), C * 0.165)
    s = min(g.s * 1.04, r * 1.7)
    y0 = max(C * 0.29, 2 * r + max(r * 0.42, 30))
    if g.soft():
        g.rib([N(r, C, 'v', s), N(r, y0, 'v', s * 0.80)])
    else:
        g.poly([(r - s / 2, C), (r + s / 2, C), (r + s * 0.34, y0), (r - s * 0.34, y0)])
    g.dot(r, r, r)


@glyph('question', 0x3F, 'sym')
def question(g):
    P = g.P
    C, o = P.cap, P.ov
    w = g.w(P.U(0.50, 1))
    s = g.lims(w, 0.37)
    h = g.lim(3, C * 1.02, 0.12)
    r = min(stop_r(g), C * 0.160)
    y0 = max(C * 0.275, 2 * r + max(r * 0.40, 28))
    xs = w * 0.47
    xr = w - s / 2
    yt = C + o - h / 2
    yb = C * 0.735
    r0 = tip_w(g)
    ym = y0 + (yb - y0) * 0.44
    sd = s * 0.94 if P.ratio <= 1 else s
    if P.sq >= 0.78 and not P.chamfer:
        ym = max(C * 0.50, y0 + h * 0.62)
        yu = (yt + ym) / 2
        xk = max(xs + s * 0.30, (xs + xr) / 2)
        g.rib([N(r0 / 2, yu, 'v', r0), N(w * 0.48, yt, 'h', h), N(xr, yu, 'v', s), N(xk, ym, 'h', h * 0.96), N(xs, min(ym - h * 0.2, y0 + (ym - y0) * 0.5), 'v', sd), N(xs, y0, 'v', sd)], ('T', g.a('2')), 'S')
        g.dot(xs, r, r)
        return
    foot, cap = [N(xs, y0, 'v', sd)], 'S'
    if s > (ym - y0) * 1.1:
        # too thick to turn upright in the room there is: it runs on down at a slant
        foot, cap = ([N(xs, y0, 64, sd)], 'S') if g.soft() else ([N(xs - s * 0.14, y0 - s * 0.42, 64, sd)], ('y', y0))
    g.rib([N(r0 / 2, yb, 'v', r0), N(w * 0.48, yt, 'h', h), N(xr, yb, 'v', s), N(xs + (xr - xs) * 0.46, ym, 48, (sd + h) / 2 if P.ratio <= 1 else s)] + foot, ('T', g.a('2')), cap)
    g.dot(xs, r, r)


def tick(g, x, s):
    P = g.P
    y1, y0 = P.cap + P.ov, P.cap * 0.655
    if g.soft():
        g.rib([N(x, y1, 'v', s), N(x, y0, 'v', s * 0.82)])
    else:
        g.poly([(x - s / 2, y1), (x + s / 2, y1), (x + s * 0.33, y0), (x - s * 0.33, y0)])


@glyph('quotesingle', 0x27, 'sym')
def quotesingle(g):
    s = g.s * 0.9
    tick(g, s / 2, s)


@glyph('quotedbl', 0x22, 'sym')
def quotedbl(g):
    s = g.s * 0.86
    tick(g, s / 2, s)
    w = max(g.w(s + g.s * 1.22), s * 1.5)
    tick(g, w - s / 2, s)


@glyph('quoteright', 0x2019, 'sym')
def quoteright(g):
    r = g.st * 0.60
    comma_shape(g, r, g.P.cap - r * 0.9, r)


@glyph('quotedblright', 0x201D, 'sym')
def quotedblright(g):
    r = g.st * 0.60
    comma_shape(g, r, g.P.cap - r * 0.9, r)
    comma_shape(g, max(g.w(r * 4.46) - r, r * 2.6), g.P.cap - r * 0.9, r)


@glyph('quotesinglbase', 0x201A, 'sym')
def quotesinglbase(g):
    r = stop_r(g)
    comma_shape(g, r, r, r)


@glyph('quotedblbase', 0x201E, 'sym')
def quotedblbase(g):
    r = g.st * 0.60
    comma_shape(g, r, r, r)
    comma_shape(g, max(g.w(r * 4.46) - r, r * 2.6), r, r)


def dash_h(g):
    return clamp(g.h * 1.03, g.s * 0.32, g.P.xh * 0.34)


@glyph('hyphen', 0x2D, 'sym')
def hyphen(g):
    P = g.P
    bar(g, 0, g.w(P.V(0.62, 0)), mid(P), dash_h(g))


@glyph('endash', 0x2013, 'sym')
def endash(g):
    bar(g, 0, g.w(500 - g.P.st * 0.6), mid(g.P), dash_h(g) * 0.96)


@glyph('emdash', 0x2014, 'sym')
def emdash(g):
    bar(g, 0, g.w(1000 - g.P.st * 0.9), mid(g.P), dash_h(g) * 0.96)


@glyph('underscore', 0x5F, 'sym')
def underscore(g):
    h = min(g.h, g.P.xh * 0.2)
    bar(g, 0, g.w(g.P.V(0.95, 0)), -g.P.xh * 0.16, h)


def paren(g, left):
    P = g.P
    s = g.s * 0.95
    top, bot = P.asc + P.ov * 2, P.desc * 0.82
    w = g.w(P.V(0.42, 1), 'parenleft')
    s = min(s, w * 0.62)
    ym = (top + bot) / 2
    te = max(s * 0.72, min(g.h, s))
    xo, xi = s / 2, w - te * 0.45
    a = math.degrees(math.atan2((top - bot) * 0.5, (xi - xo) * 1.9))
    if left:
        g.rib([N(xi, top, a, te, 0.62), N(xo, ym, 'v', s, 0.62), N(xi, bot, 180 - a, te, 0.62)], ('y', top), ('y', bot))
    else:
        g.rib([N(w - xi, top, 180 - a, te, 0.62), N(w - xo, ym, 'v', s, 0.62), N(w - xi, bot, a, te, 0.62)], ('y', top), ('y', bot))


@glyph('parenleft', 0x28, 'sym')
def parenleft(g):
    paren(g, True)


@glyph('parenright', 0x29, 'sym')
def parenright(g):
    paren(g, False)


def bracket(g, left=True):
    P = g.P
    top, bot = P.asc + P.ov * 2, P.desc * 0.82
    w = g.w(P.V(0.40, 1), 'bracketleft')
    s = min(g.s * 0.92, w * 0.56)
    h = min(g.h, (top - bot) * 0.12)
    x0, x1 = (0, w) if left else (w, 0)
    g.vst(0 if left else w - s, bot, top, s)
    for y in (top - h, bot):
        g.hst(min(x0 + (s / 2 if left else 0), x1), max(x0 - (0 if left else s / 2), x1), y, h, 'none' if left else 'S', 'S' if left else 'none')


@glyph('bracketleft', 0x5B, 'sym')
def bracketleft(g):
    bracket(g, True)


@glyph('bracketright', 0x5D, 'sym')
def bracketright(g):
    bracket(g, False)


def brace(g, left=True):
    P = g.P
    top, bot = P.asc + P.ov * 2, P.desc * 0.82
    w = g.w(P.V(0.46, 1), 'braceleft')
    s = min(g.s * 0.88, w * 0.44)
    h = min(g.h * 0.95, s * 1.1, (top - bot) * 0.11)
    ym = (top + bot) / 2

    def X(x):
        return x if left else w - x
    xc = w * 0.47
    xt = s * 0.10
    ry = min((top - bot) * 0.17, w * 0.62)
    for up in (1, -1):
        ye = top if up > 0 else bot
        g.rib([N(X(w), ye - up * h / 2, 'h', h), N(X(xc), ye - up * (h / 2 + ry), 'v', s), N(X(xc), ym + up * (h * 0.4 + ry * 0.75), 'v', s), N(X(xt), ym, 'h', h * 0.9)], 'S', 'none')


@glyph('braceleft', 0x7B, 'sym')
def braceleft(g):
    brace(g, True)


@glyph('braceright', 0x7D, 'sym')
def braceright(g):
    brace(g, False)


def slash_w(P):
    return P.V(0.62, 1) + P.st * 0.9


@glyph('slash', 0x2F, 'sym')
def slash(g):
    P = g.P
    w = g.w(slash_w(P))
    lean(g, w, P.desc * 0.6, P.cap + P.ov * 3, min(g.s * 0.9, w * 0.5))


@glyph('backslash', 0x5C, 'sym')
def backslash(g):
    P = g.P
    w = g.w(slash_w(P), 'slash')
    lean(g, w, P.desc * 0.6, P.cap + P.ov * 3, min(g.s * 0.9, w * 0.5), False)


@glyph('fraction', 0x2044, 'sym')
def fraction(g):
    P = g.P
    w = g.w(P.V(0.5, 1) + P.st * 0.6)
    lean(g, w, 0, P.cap, max(g.thin() * 0.78, g.s * 0.22))


@glyph('bar', 0x7C, 'sym')
def bar_(g):
    P = g.P
    g.vst(0, P.desc * 0.82, P.asc + P.ov * 2, g.s * 0.9)


@glyph('brokenbar', 0xA6, 'sym')
def brokenbar(g):
    P = g.P
    m = (P.asc + P.desc) / 2
    g.vst(0, P.desc * 0.82, m - 40, g.s * 0.9)
    g.vst(0, m + 40, P.asc + P.ov * 2, g.s * 0.9)


@glyph('at', 0x40, 'sym')
def at(g):
    P = g.P
    C = P.cap
    w = g.w(P.U(1.02, 2))
    g.small(0.5)
    t = min(g.s * 0.78, w * 0.11)
    th = min(g.h * 0.78, t, C * 0.13) if P.ratio <= 1 else min(g.h * 0.6, C * 0.075)
    th = max(th, t * 0.42)
    top, bot = C * 0.98, P.desc * 0.62
    by0, by1 = C * 0.17, C * 0.69
    bx0, bx1 = w * 0.275, w * 0.665
    g.ring(bx0, by0, bx1, by1, l=t * 1.05, r=t * 1.05, t=th, b=th)
    xs = bx1 - t / 2
    xr = w - t / 2
    ym = (top + bot) / 2 + C * 0.04
    xh = (xs + t / 2 + xr - t / 2) / 2
    g.rib([N(xs, by1 + C * 0.035, 'v', t), N(xs, by0 + (xh - xs) * 0.9 + th * 0.5, 'v', t), N(xh, by0 - th * 0.15 + th / 2, 'h', th), N(xr, ym, 'v', t), N(w * 0.50, top - th / 2, 'h', th),
           N(t * 0.52, (top + bot) / 2, 'v', t * 1.04), N(w * 0.50, bot + th / 2, 'h', th), N(w * 0.95, (top + bot) / 2, 'v', t)], 'S', ('T', -50, 'flat'))


@glyph('numbersign', 0x23, 'sym')
def numbersign(g):
    P = g.P
    C = P.cap
    w = g.w(P.U(0.66, 1))
    t = min(g.s * 0.84, w * 0.185)
    h = clamp(g.h * 0.86, t * 0.40, C * 0.145)
    sl = w * 0.15
    for xx in (w * 0.13, w * 0.53):
        hd = t * math.hypot(sl, C) / C
        g.slab(xx, 0, xx + sl, C, hd, w=t)
    for yy in (C * 0.325, C * 0.675):
        bar(g, 0, w, yy, h)


@glyph('percent', 0x25, 'sym')
def percent(g):
    P = g.P
    C, o = P.cap, P.ov
    w = g.w(P.U(0.92, 2))
    g.small(0.6)
    rw = w * 0.43
    t = min(g.s * 0.80, rw * 0.31)
    th = min(g.h * 0.80, C * 0.115)
    g.ring(0, C * 0.50, rw, C + o, l=t, r=t, t=th, b=th)
    g.ring(w - rw, -o, w, C * 0.50, l=t, r=t, t=th, b=th)
    td = clamp(g.thin() * 0.82, g.s * 0.22, w * 0.11)
    x0, x1 = w * 0.17, w * 0.83
    hd = min(g.hd(td, x1 - x0, C), w * 0.3)
    g.slab(x0, 0, x1 - hd, C, hd, w=td)


@glyph('ampersand', 0x26, 'sym')
def ampersand(g):
    P = g.P
    C, o = P.cap, P.ov
    w = g.w(P.U(0.80, 2))
    g.small(0.86)
    h = g.lim(3, C + 2 * o, 0.125)
    s = g.s = min(g.lims(w, 0.235), C * 0.235)
    h = g.h = min(h, C * 0.155)
    if P.ratio > 1:
        h = g.h = min(h, C * 0.17)
    yt, yb = C + o - h / 2, -o + h / 2
    xl, xr = w * 0.13, w * 0.63               # the top loop
    yu = C * 0.785
    yc = C * 0.555                            # where the strokes cross
    yl = C * 0.262
    leg, arm = s * 0.98, (g.thin() + s) / 2 * 0.90
    xe, xk = w - s * 0.60, w * 0.36
    al = math.degrees(math.atan2(yc, xk - xe))
    ux, uy = math.cos(math.radians(al)), math.sin(math.radians(al))
    xa, ya = w * 0.955 - arm / 2, C * 0.455   # top of the arm
    soft = g.soft()
    g.rib([N(xe, 0, al, leg) if soft else N(xe - ux * leg, -uy * leg, al, leg), N(xk, yc, al, leg * 0.98), N(xl + s * 0.45, yu, 'v', s * 0.90),
           N((xl + xr) / 2, yt, 'h', h), N(xr - s * 0.45, yu, 'v', s * 0.90), N(w * 0.40, yc - C * 0.015, 32, P.penw(s, h, (0.85, 0.53)) * 0.96),
           N(s * 0.5, yl, 'v', s), N(w * 0.38, yb, 'h', h), N(xa, ya, 72, arm)], 'S' if soft else ('y', 0), 'S' if soft else ('y', ya))


@glyph('asterisk', 0x2A, 'sym')
def asterisk(g):
    C = g.P.cap
    r = C * 0.2
    t = min(g.s * 0.68, r * 0.62)
    cx, cy = r * 1.05, C - r * 1.05
    for i in range(5):
        a = math.radians(90 + 72 * i)
        if g.soft():
            stick(g, cx, cy, cx + r * math.cos(a), cy + r * math.sin(a), t, 'none', 'S')
        else:
            ux, uy = math.cos(a), math.sin(a)
            g.poly([(cx - uy * q * t / 2 + ux * d, cy + ux * q * t / 2 + uy * d) for q, d in ((0.72, 0), (1.08, r * 1.04), (-1.08, r * 1.04), (-0.72, 0))])


def math_w(P):
    return P.V(0.98, 0) + 20


@glyph('plus', 0x2B, 'sym')
def plus(g):
    w = g.w(math_w(g.P))
    m = mid(g.P)
    t = sign(g)
    bar(g, 0, w, m, t)
    g.vst(w / 2 - t / 2, m - w / 2, m + w / 2, t)


@glyph('minus', 0x2212, 'sym')
def minus(g):
    bar(g, 0, g.w(math_w(g.P), 'plus'), mid(g.P), sign(g))


@glyph('equal', 0x3D, 'sym')
def equal(g):
    P = g.P
    w = g.w(math_w(P))
    m = mid(P)
    t = sign(g)
    d = max(P.xh * 0.23, t + max(t * 0.55, 46))
    bar(g, 0, w, m + d / 2, t)
    bar(g, 0, w, m - d / 2, t)


@glyph('plusminus', 0xB1, 'sym')
def plusminus(g):
    P = g.P
    w = g.w(math_w(P))
    t = sign(g)
    m = mid(P) + 50
    hh = w * 0.42
    bar(g, 0, w, m, t)
    g.vst(w / 2 - t / 2, m - hh, m + hh, t)
    bar(g, 0, w, m - hh - t / 2 - max(t * 0.4, 34), t)


@glyph('multiply', 0xD7, 'sym')
def multiply(g):
    P = g.P
    w = g.w(math_w(P) * 0.82)
    m = mid(P)
    t = sign(g)
    e = t * 0.354 if not g.soft() else 0
    for sg in (1, -1):
        stick(g, e, m - sg * (w / 2 - e), w - e, m + sg * (w / 2 - e), t)


@glyph('divide', 0xF7, 'sym')
def divide(g):
    P = g.P
    w = g.w(math_w(P))
    m = mid(P)
    t = sign(g)
    bar(g, 0, w, m, t)
    r = min(g.st * 0.55, w * 0.17)
    d = max(w * 0.36, t / 2 + r + max(30, r * 0.4))
    g.dot(w / 2, m + d, r)
    g.dot(w / 2, m - d, r)


def chevron(g, x0, x1, m, H, t, left=True):
    """< or >: tip at x0 (left) or x1, 2H tall, strokes t thick with upright ends."""
    if g.soft():
        a, b = (x1, x0) if left else (x0, x1)
        # (one stroke round the corner: two would each stop short of it and leave the point with two heads)
        b += g.reach(t) if left else -g.reach(t)
        for sg in (1, -1):
            stick(g, b, m, a, m + sg * (H - t * 0.3), t, 'none', 'S')
        return
    dx = x1 - x0
    for _ in range(6):
        v = t * math.hypot(dx, H - 0) / dx       # thickness measured upright
        v = min(v, H * 1.1)
    k = v * dx / H
    a, b, s = (x1, x0, 1) if left else (x0, x1, -1)
    tip = min(t * 0.22, dx * 0.1)                # a flat on the point, so it does not look sharper than the rest
    ty = tip * H / dx
    pts = [(a, m + H), (b + s * tip, m + ty), (b + s * tip, m - ty), (a, m - H), (a, m - H + v)]
    if k < dx:
        pts += [(b + s * k, m)]
    pts += [(a, m + H - v)]
    if H - v <= 0:
        pts = pts[:4]
    g.poly(pts)


@glyph('less', 0x3C, 'sym')
def less(g):
    w = g.w(math_w(g.P))
    t = sign(g)
    chevron(g, 0, w, mid(g.P), w * 0.40 + t * 0.5, t, True)


@glyph('greater', 0x3E, 'sym')
def greater(g):
    w = g.w(math_w(g.P), 'less')
    t = sign(g)
    chevron(g, 0, w, mid(g.P), w * 0.40 + t * 0.5, t, False)


@glyph('logicalnot', 0xAC, 'sym')
def logicalnot(g):
    w = g.w(math_w(g.P))
    m = mid(g.P)
    t = sign(g)
    bar(g, 0, w, m, t)
    g.vst(w - t, m - max(w * 0.35, t * 1.4), m + t / 2, t)


@glyph('asciicircum', 0x5E, 'sym')
def asciicircum(g):
    P = g.P
    w = g.w(math_w(P) * 0.9)
    t = sign(g) * 0.92
    C = P.cap
    y0 = C * 0.5
    if g.soft():
        for x in (t * 0.4, w - t * 0.4):
            stick(g, x, y0, w / 2, C, t)
        return
    H = C - y0
    hd = min(t * math.hypot(w / 2, H) / H, w * 0.36)
    top = min(hd * 0.6, w * 0.3)
    yi = y0 + H * (w - 2 * hd) / (w - top) if w > top else y0
    g.poly([(0, y0), ((w - top) / 2, C), ((w + top) / 2, C), (w, y0), (w - hd, y0), (w / 2, yi), (hd, y0)])


@glyph('asciitilde', 0x7E, 'sym')
def asciitilde(g):
    w = g.w(math_w(g.P))
    m = mid(g.P)
    t = sign(g) * 0.96
    a = max(w * 0.07, t * 0.28)
    g.rib([N(t * 0.1, m - a, 62, t * 0.9), N(w * 0.29, m + a, 'h', t), N(w * 0.71, m - a, 'h', t), N(w - t * 0.1, m + a, 62, t * 0.9)])


@glyph('grave', 0x60, 'sym')
def grave_spacing(g):
    accent_draw(g, 'grave', g.P.xh, 1.0, 0)
    g.recentre = True


@glyph('bullet', 0x2022, 'sym')
def bullet(g):
    P = g.P
    r = max(g.st * 1.2, P.xh * 0.17)
    r = g.w(2 * min(r, P.xh * 0.40)) / 2
    g.dot(r, mid(P), r)


@glyph('periodcentered', 0xB7, 'sym')
def periodcentered(g):
    r = stop_r(g)
    g.dot(r, mid(g.P), r)


@glyph('ellipsis', 0x2026, 'sym')
def ellipsis(g):
    r = stop_r(g)
    w = g.w(6 * r + 2 * max(r * 2.0, g.P.V(0.25, 0)))
    r = min(r, w / 7.6)
    gap = (w - 6 * r) / 2
    for i in range(3):
        g.dot(r + i * (2 * r + gap), r, r)


def guil(g, n, left):
    P = g.P
    t = sign(g) * 0.95
    H = P.xh * 0.30 + t * 0.35
    W = g.w(P.V(0.42, 1) + (n - 1) * (t * 1.5 + 40), 'guilsinglleft' if n == 1 else 'guillemotleft')
    t = min(t, W * (0.34 if n == 1 else 0.20))
    gap = max(28, t * 0.45) + (t * 0.35 if g.soft() else 0) + P.jitter * 14
    w = W
    if n == 2:
        for _ in range(8):
            w = max(W - (t * math.hypot(w, H) / H + gap), P.xh * 0.16)
    w = min(w, H * 2.1)
    d = t * math.hypot(w, H) / H + gap
    for i in range(n):
        chevron(g, i * d, i * d + w, mid(P), H, t, left)


@glyph('guilsinglleft', 0x2039, 'sym')
def guilsinglleft(g):
    guil(g, 1, True)


@glyph('guilsinglright', 0x203A, 'sym')
def guilsinglright(g):
    guil(g, 1, False)


@glyph('guillemotleft', 0xAB, 'sym')
def guillemotleft(g):
    guil(g, 2, True)


@glyph('guillemotright', 0xBB, 'sym')
def guillemotright(g):
    guil(g, 2, False)


def small_ring(g, x0, y0, x1, y1, t, th=None):
    g.ring(x0, y0, x1, y1, l=t, r=t, t=t if th is None else th, b=t if th is None else th)


@glyph('degree', 0xB0, 'sym')
def degree(g):
    P = g.P
    D = 2 * P.cap * 0.17 + g.st * 0.3
    g.small(0.6)
    t = min(g.s * 0.66, D * 0.29)
    th = clamp(g.h * 0.7, t * 0.45, t) if P.ratio <= 1 else t
    small_ring(g, 0, P.cap + P.ov - D, D, P.cap + P.ov, t, th)


def badge(g):
    """The circle of the copyright and registered signs. Returns its radius."""
    P = g.P
    g.small(0.5)
    R = P.cap * 0.52
    t = min(g.s * 0.56, R * 0.155)
    small_ring(g, 0, P.cap * 0.5 - R, 2 * R, P.cap * 0.5 + R, t, clamp(g.h * 0.56, t * 0.5, t) if P.ratio <= 1 else t)
    return R


@glyph('copyright', 0xA9, 'sym')
def copyright(g):
    P = g.P
    R = badge(g)
    cx, cy = R, P.cap * 0.5
    rr = R * 0.50
    g.s = min(g.s * 0.62, rr * 0.46)
    g.h = min(g.s, max(g.h * 0.62, g.s * 0.42)) if P.ratio <= 1 else min(g.h * 0.5, rr * 0.5)
    term, P.term = P.term, 'flat'
    g.copen(cx - rr * 0.94, cy - rr * 1.02, cx + rr * 0.92, cy + rr * 1.02, 46, -46, r=g.s * 0.94)
    P.term = term


@glyph('registered', 0xAE, 'sym')
def registered(g):
    P = g.P
    R = badge(g)
    cx, cy = R, P.cap * 0.5
    s = g.s = min(g.s * 0.6, R * 0.2)
    h = g.h = min(s, max(g.h * 0.6, s * 0.45)) if P.ratio <= 1 else min(g.h * 0.5, R * 0.18)
    x0, x1 = cx - R * 0.36, cx + R * 0.40
    y0, y1 = cy - R * 0.50, cy + R * 0.50
    g.vst(x0, y0, y1, s)
    yb = cy - R * 0.02 - h / 2
    g.dbowl(x0 + s, x1 - R * 0.03, yb, y1, r=s)
    hd = s * 1.1
    g.slab(x1 - hd, y0, x0 + s + (x1 - x0 - s) * 0.12, yb + h * 0.6, hd, 'S', 'none', w=s)


@glyph('trademark', 0x2122, 'sym')
def trademark(g):
    P = g.P
    C = P.cap
    g.small(0.5)
    H = C * 0.42
    y0 = C - H
    t = min(g.s * 0.6, H * 0.19)
    h = clamp(g.h * 0.6, t * 0.5, H * 0.2)
    f = g.w(H * 2.14) / (H * 2.14)
    t = min(t, H * 0.19 * f)
    tw = H * 0.82 * f
    g.hst(0, tw, C - h, h)
    g.vst(tw / 2 - t / 2, y0, C - h / 2, t, 'S', 'none')
    x = tw + H * 0.2 * f
    mw = H * 1.12 * f
    g.vst(x, y0, C, t)
    g.vst(x + mw - t, y0, C, t)
    s = g.s
    g.s = t
    if g.soft():
        xm = x + mw / 2
        stick(g, x + t / 2, C, xm, y0 + H * 0.3, t, 'S', 'none')
        stick(g, x + mw - t / 2, C, xm, y0 + H * 0.3, t, 'S', 'none')
    else:
        g.vee(x, x + mw, C, y0 + H * 0.16, t * 0.94, t * 0.94, tip=t * 0.9)
    g.s = s


@glyph('section', 0xA7, 'sym')
def section(g):
    P = g.P
    C, o = P.cap, P.ov
    w = g.w(P.U(0.52, 1))
    g.small(0.8)
    s = min(g.s * 0.94, w * 0.27)
    h = min(g.h * 0.94, C * 0.095)
    y1, y0 = C + o, -C * 0.14
    m = (y0 + y1) / 2
    yt = y1 - h / 2
    r = g.h * 1.1 if P.term == 'ball' else s * 0.94
    ya, yb = m + C * 0.185, m - C * 0.185          # centre lines of the top and bottom of the ring
    yu = (yt + ya) / 2
    ang = -math.degrees(math.atan2((yu - m) * 0.45, w - s))
    sp = P.penw(s, h, (0.9, 0.44))

    def turn(nodes):
        return [N(w - n.x, 2 * m - n.y, n.t, n.w) for n in nodes]
    st = [N(w * 0.955 - r / 2, yu, 'v', r), N(w * 0.5, yt, 'h', h), N(w * 0.06 + s / 2, yu, 'v', s), N(w * 0.5, ya, ang, sp), N(w - s / 2, m, 'v', s), N(w * 0.5, yb, -ang * 0.2, h)]
    a = g.a('s')
    g.rib(st, ('T', a), 'none')
    g.rib(turn(st), ('T', a), 'none')


@glyph('paragraph', 0xB6, 'sym')
def paragraph(g):
    P = g.P
    C = P.cap
    w = g.w(P.U(0.62, 2))
    t = min(g.s * 0.84, w * 0.17)
    h = min(g.h, C * 0.16, t * 1.2)
    xb = w - t
    xa = xb - t - max(t * 0.7, w * 0.11)
    bot = P.desc * 0.5
    g.vst(xa, bot, C, t)
    g.vst(xb, bot, C, t)
    g.hst(xa + t / 2, xb + t / 2, C - h, h, 'none', 'none')
    ym, rx = C * 0.40, min(xa, (C * 0.60) / 2 * 1.1)
    top = flatten(curve(np.array([rx, C]), np.array([-1.0, 0.0]), np.array([0.0, (C + ym) / 2]), np.array([0.0, -1.0]), P.sq, P.chamfer), 2.0, 14)
    low = flatten(curve(np.array([0.0, (C + ym) / 2]), np.array([0.0, -1.0]), np.array([rx, ym]), np.array([1.0, 0.0]), P.sq, P.chamfer), 2.0, 14)
    g._add_poly([(xa + t * 0.5, C)] + [tuple(p) for p in top] + [tuple(p) for p in low[1:]] + [(xa + t * 0.5, ym)])


@glyph('mu', 0xB5)
def mu(g):
    B.u(g)
    P = g.P
    g.vst(0, P.desc, P.xh * 0.5, g.s, 'S', 'none')


@glyph('ordfeminine', 0xAA, 'sym')
def ordfeminine(g):
    g.composite_of = [('a', 0.62, 0, None), ('underscore_ord', 1, 0, None)]


@glyph('ordmasculine', 0xBA, 'sym')
def ordmasculine(g):
    g.composite_of = [('o', 0.62, 0, None), ('underscore_ord', 1, 0, None)]


@glyph('underscore_ord', None, 'sym')
def underscore_ord(g):
    P = g.P
    h = min(g.h * 0.7, 60)
    bar(g, 0, P.V(0.6, 0), P.cap * 0.38 - 30 - h / 2, h)


# ===================================================================== currency
@glyph('dollar', 0x24, 'fig')
def dollar(g):
    P = g.P
    C, o = P.cap, P.ov
    w = g.w(fig_w(P))
    S_shape(g, 0, w, C * 0.02 - o, C * 0.98 + o)
    s = g.s
    t = min(s * 0.72, w * 0.17)
    x = w / 2 - t / 2
    if P.v['dollar'] == 'through' and s < w * 0.20 and P.ratio < 1.2:
        g.vst(x, -C * 0.12, C * 1.12, t)
    else:
        g.vst(x, -C * 0.12, C * 0.06, t, 'S', 'none')
        g.vst(x, C * 0.94, C * 1.12, t, 'none', 'S')


@glyph('cent', 0xA2, 'fig')
def cent(g):
    P = g.P
    w = g.w(fig_w(P) * 0.9)
    X = P.xh * 1.05
    y0 = P.cap * 0.08
    g.s = min(g.s, w * 0.42)
    g.h = min(g.h, X * 0.3)
    a = g.a('c')
    if isinstance(P.term, tuple) and abs(P.term[1]) >= 78:
        g.P = copy.copy(P)          # (an upright cut would end the bowl at the bar)
        g.P.term, a = ('cut', 45), min(a, 46)
    g.copen(0, y0, w, y0 + X, a, -a)
    t = min(g.s * 0.7, w * 0.18)
    x = w * 0.52 - t / 2
    if g.s < w * 0.26:
        g.vst(x, y0 - X * 0.18, y0 + X * 1.18, t)
    else:
        g.vst(x, y0 - X * 0.18, y0 + g.h * 0.5, t, 'S', 'none')
        g.vst(x, y0 + X - g.h * 0.5, y0 + X * 1.18, t, 'none', 'S')


@glyph('euro', 0x20AC, 'fig')
def euro(g):
    P = g.P
    C, o = P.cap, P.ov
    w = g.w(fig_w(P) * 1.05)
    x0 = w * 0.14
    s = g.lims(w, 0.33)
    h = g.lim(4, C + 2 * o, 0.10)
    a = g.a('C') + 6
    if isinstance(P.term, tuple) and abs(P.term[1]) >= 78:
        g.P = copy.copy(P)          # so narrow a bowl, cut upright, ends in two spikes
        g.P.term, a = ('cut', 45), min(a, 54)
    g.copen(x0, -o, w, C + o, a, -a)
    hb = min(h * 0.92, C * 0.11)
    d = hb / 2 + max(hb * 0.32, C * 0.035)
    for yy, x1 in ((C * 0.5 + d, w * 0.80), (C * 0.5 - d, w * 0.74)):
        bar(g, 0, max(x1, x0 + s * 1.3), yy, hb)


@glyph('sterling', 0xA3, 'fig')
def sterling(g):
    P = g.P
    C, o = P.cap, P.ov
    w = g.w(fig_w(P))
    s = g.lims(w, 0.31)
    h = g.lim(3, C, 0.13)
    xs = w * 0.16 + s / 2
    r = tip_w(g)
    xt = w * 0.97
    cx = (xs + s / 2 + xt) / 2 - s * 0.05
    yu = C * 0.70
    g.rib([N(xt - r / 2, yu, 'v', r), N(cx, C + o - h / 2, 'h', h), N(xs, yu, 'v', s), N(xs, C * 0.34, 'v', s), N(w * 0.06 + s * 0.42, h * 0.5, 62, s * 0.72)], ('T', g.a('2')), 'none')
    g.hst(0, w, 0, h)
    hb = h * 0.92
    g.hst(0, w * 0.74, C * 0.47 - hb / 2, hb)
    g.clip(0, None)


@glyph('yen', 0xA5, 'fig')
def yen(g):
    P = g.P
    C = P.cap
    w = g.w(fig_w(P) * 1.1)
    s = min(g.s, w * 0.31)
    t = min(g.thin(), s)
    h = min(g.h * 0.86, C * 0.095)
    cx = w / 2
    yj = C * 0.46
    if g.soft():
        for x, ww in ((s * 0.52, s), (w - t * 0.52, t)):
            a = math.degrees(math.atan2(yj - C, cx - x))
            g.rib([(x, C, a, ww), (cx, yj, a, ww)], 'S', 'none')
        g.vst(cx - s / 2, 0, yj, s, 'S', 'none')
    else:
        hl = min(g.hd(s, cx - s * 0.1, C - yj), w * 0.45)
        hr = min(g.hd(t, cx - s * 0.1, C - yj), w * 0.45)
        ml = (cx - s / 2) / (C - yj)
        mr = (w - cx - s / 2) / (C - yj)
        dy = (w - hl - hr) / (ml + mr)
        g.poly([(0, C), (hl, C), (hl + ml * dy, C - dy), (w - hr, C), (w, C), (cx + s / 2, yj), (cx + s / 2, 0), (cx - s / 2, 0), (cx - s / 2, yj)])
    d = h + max(h * 0.62, C * 0.045)
    for k in (0, 1):
        bar(g, w * 0.08, w * 0.92, C * 0.15 + h / 2 + k * d, h)


@glyph('currency', 0xA4, 'fig')
def currency(g):
    P = g.P
    w = g.w(fig_w(P) * 0.9)
    g.small(0.7)
    m = mid(P) + 30
    r = w * 0.34
    cx = w / 2
    t = min(g.s * 0.78, r * 0.5)
    th = min(g.h * 0.78, r * 0.5)
    g.ring(cx - r, m - r, cx + r, m + r, l=t, r=t, t=th, b=th)
    for dx, dy in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
        e = t * 0.3
        stick(g, cx + dx * r * 0.62, m + dy * r * 0.62, cx + dx * (w / 2 - e), m + dy * (w / 2 - e), min(t * 0.9, th * 1.4), 'none', 'S')


@glyph('rupee', 0x20B9, 'fig')
def rupee(g):
    P = g.P
    C = P.cap
    w = g.w(fig_w(P))
    s = g.lims(w, 0.34)
    h = min(g.h * 0.9, C * 0.115)
    y2 = C * 0.70
    g.hst(0, w, C - h, h)
    g.hst(0, w, y2, h)
    yb = C * 0.415
    x1 = w * 0.86
    g.dbowl(w * 0.06, x1, yb, C, r=s, t=h, b=h, start=w * 0.02)
    g.clip(None, C)
    hd = min(g.hd(s, w * 0.6, yb), w * 0.48)
    # the leg's top stays under the level part of the bowl, or a sliver of white opens between them
    xt = w * 0.10
    if not g.soft() and g.pen is None:
        xt = min(xt, w * 0.46 - hd)
        hd = min(hd, w * 0.46 - max(xt, -w * 0.02))
        xt = max(xt, -w * 0.02)
    g.slab(w - hd, 0, xt, yb + h * 0.5, hd, 'S', 'none', w=s * 0.96)


# ===================================================================== letters with extra parts
def cross_slash(g, w, y0, y1, top, bot):
    """The stroke through O and o."""
    s = g.s
    cw = min(max(w - 2 * s, 20), max((top - bot) * 0.9 - 2 * g.h, 20) * 1.1)
    t = clamp(g.thin() * 0.7, 20, max(cw * 0.36, 30))
    dx, dy = min(w * 0.94, (top - bot) * 0.92), top - bot
    x0 = (w - dx) / 2
    hd = g.hd(t, dx, dy)
    if g.soft():
        stick(g, x0, bot, x0 + dx, top, t)
        return
    g.poly([(x0, bot), (x0 + hd, bot), (x0 + dx, top), (x0 + dx - hd, top)])


@glyph('Oslash', 0xD8, 'uc')
def Oslash(g):
    w = g.w(g.P.U(0.84), 'O')
    C = g.P.cap
    g.lims(w)
    g.ring(0, -g.P.ov, w, C + g.P.ov)
    cross_slash(g, w, 0, C, C * 1.05, -C * 0.05)


@glyph('oslash', 0xF8)
def oslash(g):
    P = g.P
    w = g.w(P.V(0.90), 'o')
    X = P.xh
    g.lims(w, 0.39)
    g.h = min(g.h, X * 0.36)
    g.ring(0, -P.ov, w, X + P.ov)
    cross_slash(g, w, 0, X, X * 1.07, -X * 0.07)


def thin_bar(g, H):
    return min(g.h * 0.86, H)


@glyph('Eth', 0xD0, 'uc')
def Eth(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.78), 'D')
    s = g.lims(w)
    g.vst(0, 0, C)
    g.dbowl(s, w, 0, C)
    g.serif(s / 2, 0, 'foot', side='l')
    g.serif(s / 2, C, 'head', side='l')
    bar(g, -max(s * 0.40, min(w * 0.08, 46)), min(max(s * 1.6, w * 0.36), w * 0.56), C * 0.5, thin_bar(g, C * 0.15))


@glyph('Dcroat', 0x110, 'uc')
def Dcroat(g):
    Eth(g)


def asc_bar(g, top=None):
    """Height and thickness of the bar through the ascender of d, h."""
    P = g.P
    room = P.asc - P.xh
    h = min(g.h * 0.78, room * 0.36)
    return P.xh + room * 0.52, h


@glyph('dcroat', 0x111)
def dcroat(g):
    P = g.P
    w = g.w(P.V(0.92), 'd')
    xs = B.bowl_stem(g, w, P.xh, P.asc, right=True, asc=True)
    yb, h = asc_bar(g)
    bar(g, xs - g.s * 1.45, xs + g.s * 0.95, yb, h)
    g.anchors['bar'] = xs


@glyph('eth', 0xF0)
def eth(g):
    P = g.P
    X, o, A = P.xh, P.ov, P.asc
    w = g.w(P.V(0.90), 'o')
    s = g.lims(w, 0.36)
    h = g.lim(3, X + 2 * o, 0.12)
    y1 = X * 0.93
    g.ring(0, -o, w, y1)
    yc = (y1 - o) / 2
    # the right side runs on up and over to the left
    g.rib([N(w - s * 0.515, yc, 'v', s * 1.03), N(w - s * 0.515, X * 0.66, 'v', s * 0.98), N(w * 0.30, A - h * 0.1, 150, max(h, s * 0.55) if P.ratio <= 1 else s)], 'none', 'S')
    t = max(min(g.thin() * 0.72, s * 0.6), s * 0.24)
    cx, cy = w * 0.56, X + (A - X) * 0.50
    L = w * 0.30
    stick(g, cx - L, cy - L * 0.42, cx + L, cy + L * 0.42, min(t, 64))


@glyph('Thorn', 0xDE, 'uc')
def Thorn(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.64))
    s = g.lims(w, 0.40)
    g.lim(3, C)
    g.vst(0, 0, C)
    g.dbowl(s, w, C * 0.20, C * 0.80)
    g.serif(s / 2, 0, 'foot')
    g.serif(s / 2, C, 'head')


@glyph('thorn', 0xFE)
def thorn(g):
    P = g.P
    w = g.w(P.V(0.92), 'p')
    B.bowl_stem(g, w, P.xh, P.xh, right=False, desc=True)
    g.vst(0, P.xh * 0.5, P.asc)
    g.serif(g.s / 2, P.asc, 'flag')


@glyph('Hbar', 0x126, 'uc')
def Hbar(g):
    B.H(g) if 'H' not in g.boxw else _as(g, 'H', B.H)
    w = g.w(g.P.U(0.76), 'H')
    C = g.P.cap
    bar(g, -g.s * 0.22, w + g.s * 0.22, C * 0.78, thin_bar(g, C * 0.12))


def _as(g, name, fn):
    """Draw another letter under its own name (so it picks up that letter's locked width)."""
    n, g.name = g.name, name
    fn(g)
    g.name = n


@glyph('hbar', 0x127)
def hbar(g):
    _as(g, 'h', B.h_)
    yb, h = asc_bar(g)
    bar(g, -max(g.s * 0.45, g.P.sl * 0.95 + 26 if g.P.serif != 'none' else 0), g.s * 1.95, yb, h)


@glyph('Lslash', 0x141, 'uc')
def Lslash(g):
    _as(g, 'L', B.L)
    C, s = g.P.cap, g.s
    t = clamp(min(g.h, s) * 0.85, s * 0.3, C * 0.13)
    stick(g, -s * 0.40, C * 0.36, s * 1.55, C * 0.60, t)


@glyph('lslash', 0x142)
def lslash(g):
    _as(g, 'l', B.l)
    X, s = g.P.xh, g.s
    t = clamp(min(g.h, s) * 0.85, s * 0.3, X * 0.2)
    stick(g, -s * 0.48, X * 0.50, s * 1.48, X * 0.82, t)


@glyph('Tbar', 0x166, 'uc')
def Tbar(g):
    _as(g, 'T', B.T)
    w = g.w(g.P.U(0.70, 1), 'T')
    C = g.P.cap
    bar(g, w * 0.16, w * 0.84, C * 0.44, thin_bar(g, C * 0.14))


@glyph('tbar', 0x167)
def tbar(g):
    _as(g, 't', B.t)
    w = g.w(g.P.V(0.56, 1), 't')
    X = g.P.xh
    bar(g, 0, w * 0.88, X * 0.43, thin_bar(g, X * 0.15))


def hooked(g, xr, y0, w):
    """The descending hook of the eng: from (xr, y0) down and round to the left."""
    P = g.P
    s = g.s
    D, o = P.desc, P.ov
    hd = min(g.h, -D * 0.6)
    yb = D - o + hd / 2
    cx = xr - clamp(w * 0.30, s * 0.55, s * 1.4)
    ry = clamp((xr - cx) * 0.95, hd * 0.6, -D * 0.95)
    r = tip_w(g)
    return [N(xr, yb + ry, 'v', s), N(cx, yb, 'h', hd), N(cx - (xr - cx) * 1.0, yb + ry, 'v', r)]


@glyph('Eng', 0x14A, 'uc')
def Eng(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(0.76))
    s = g.lims(w, 0.37)
    g.vst(0, 0, C)
    arch(g, s, w, C, y0=C * 0.14, c0='none')
    g.rib([N(w - s / 2, C * 0.2, 'v', s)] + hooked(g, w - s / 2, 0, w), 'none', ('T', -g.a('J')))
    g.serif(s / 2, 0, 'foot')
    g.serif(s / 2, C, 'head', side='l')


@glyph('eng', 0x14B)
def eng(g):
    P, X = g.P, g.P.xh
    w = g.w(P.V(0.86), 'n')
    s = g.lims(w, 0.39)
    g.vst(0, 0, X)
    arch(g, s, w, X, y0=X * 0.14, c0='none')
    g.rib([N(w - s / 2, X * 0.2, 'v', s)] + hooked(g, w - s / 2, 0, w), 'none', ('T', -g.a('J')))
    g.serif(s / 2, X, 'flag')
    g.serif(s / 2, 0, 'foot')


@glyph('kgreenlandic', 0x138)
def kgreenlandic(g):
    P, X = g.P, g.P.xh
    w = g.w(P.V(0.78), 'k')
    s = g.lims(w, 0.42)
    g.vst(0, 0, X)
    xa, wa, xl, wl = B.arm_leg(g, w, X, X * 0.28)
    g.serif(s / 2, X, 'flag')
    g.serif(s / 2, 0, 'foot')
    g.serif(xl, 0, 'foot', w=wl, scale=0.8, lean=g.leans[1])


@glyph('longs', 0x17F)
def longs(g):
    P, X, A, o = g.P, g.P.xh, g.P.asc, g.P.ov
    w = g.w(P.V(0.50, 1))
    s = g.s = min(g.s, w * 0.6)
    h = min(g.h, A * 0.2)
    xl = w * 0.05
    ri = clamp((w - xl - s) * 0.62, s * 0.12, w)
    xm = xl + s + ri
    yt = A + o - h / 2
    ry = clamp(ri * 1.15 + h / 2, (A - X) * 0.45 + h * 0.3, (A - X) * 0.95 + h * 0.4)
    r = tip_w(g)
    end, cap = B.hook(g, w, yt, h, N(xm + (w - xm) * 1.6 + r / 2, yt - ry, 'v', r), ('T', g.a('f')))
    g.rib([N(xl + s / 2, 0, 'v', s), N(xl + s / 2, yt - ry, 'v', s), N(xm, yt, 'h', h)] + end, 'S', cap)
    g.serif(xl + s / 2, 0, 'foot')


@glyph('germandbls', 0xDF)
def germandbls(g):
    P, X, A, o = g.P, g.P.xh, g.P.asc, g.P.ov
    w = g.w(P.V(0.88))
    s = g.lims(w, 0.34)
    h = g.lim(3, A + 2 * o, 0.13)
    yt, yb = A + o - h / 2, -o + h / 2
    ym = A * 0.545
    xt = w * 0.93
    cx = (s + xt - s) / 2 + s * 0.05
    yu = (yt + ym) / 2
    yl = (ym + yb) / 2
    hm = h * 0.94
    xk = min(w * 0.50, xt - s * 1.05)
    ry = clamp((cx - s / 2) * 1.1, A * 0.12, A * 0.32)
    r = tip_w(g)
    g.rib([N(s / 2, 0, 'v', s), N(s / 2, yt - ry, 'v', s), N(cx, yt, 'h', h), N(xt - s * 0.48, yu, 'v', s * 0.96), N(xk, ym, 'h', hm)], 'S', 'S')
    bl = min(w * 0.60, w - s * 1.1)
    xe = s + max((w - 2 * s) * 0.24, 26)
    g.rib([N(xk, ym, 'h', hm), N(bl, ym, 'h', hm), N(w - s * 0.51, yl, 'v', s * 1.02), N(min(w * 0.56, w - s * 1.1), yb, 'h', h), N(xe, yb, 'h', h)], 'S', 'S')
    g.serif(s / 2, 0, 'foot', side='l')


@glyph('AE', 0xC6, 'uc')
def AE(g):
    P, C = g.P, g.P.cap
    w = g.w(P.U(1.02, 2))
    s = g.s = min(g.s, w * 0.25)
    h = g.lim(3, C)
    xs = w * 0.46                  # left edge of the stem
    wl = g.thin()
    hm = h * 0.96
    g.vst(xs, 0, C, s)
    g.hst(xs + s / 2, w, C - h, h, 'none')
    g.hst(xs + s / 2, w * 0.95, C * 0.525 - hm / 2, hm, 'none')
    g.hst(xs + s / 2, w, 0, h, 'none')
    xt = xs + s * 0.10             # where the left leg's outer edge meets the top
    hb = min(h * 0.92, C * 0.17)
    y0 = C * 0.17
    if g.soft():
        a = math.degrees(math.atan2(C, xt))
        g.rib([(wl * 0.55, 0, a, wl), (xt + s * 0.35, C, a, wl)])
        g.hst(wl * 0.5 + xt * (y0 / C), xs + s / 2, y0, hb, 'none', 'none')
    else:
        hd = min(g.hd(wl, xt, C), w * 0.32)
        g.poly([(0, 0), (hd, 0), (xt + hd, C), (xt, C)])
        g.poly([(hd / 2 + xt * y0 / C, y0), (xs + s / 2, y0), (xs + s / 2, y0 + hb), (hd / 2 + xt * (y0 + hb) / C, y0 + hb)])
        g.clip(None, C)
        g.serif(hd / 2, 0, 'foot', w=hd, lean=xt / C)
    g.serif(w, C, 'beak')
    g.serif(w, 0, 'beak')
    g.serif(xs + s / 2, 0, 'foot', side='l')


@glyph('ae', 0xE6)
def ae(g):
    P, X, o = g.P, g.P.xh, g.P.ov
    w = g.w(P.V(1.32, 3))
    s = g.s = min(g.s, w * 0.215)
    h = g.lim(3, X + 2 * o, 0.115)
    xe = w * 0.455                 # left edge of the e, where the a's stem stands
    e_body(g, xe, w, g.a('e'))
    # the a: hook into the e's left side, and a bowl
    xr = xe + s * 0.5
    r = tip_w(g) if P.term == 'ball' else s * 0.92
    xl = w * 0.03
    cx = (xl + xe + s) / 2
    yt = X + o - h / 2
    ry = clamp((xr - cx) * 1.05, X * 0.18, X * 0.36)
    g.rib([N(xl + r / 2, yt - ry, 'v', r), N(cx, yt, 'h', h), N(xr, yt - ry, 'v', s), N(xr, X * 0.5, 'v', s)], ('T', g.a('a')), 'none')
    hb = h * 0.94
    yb = X * 0.605
    ybm = (yb - o) / 2
    ci = xe - s
    bx = s + min(ci * 0.62, (yb + o - h - hb) / 2 * 1.2)
    we = g.tip()
    drop = clamp(ci * 0.42, X * 0.05, X * 0.17)
    xm = min(bx, s + ci * 0.5)
    run = [N(xr, yb - hb / 2, 'h', hb), N(bx, yb - hb / 2, 'h', hb), N(s / 2, ybm, 'v', s), N(xm, -o + h / 2, 'h', h)]
    if g.soft():
        g.rib(run + [N(xe + we / 2, -o + h + drop, 'v', we)], 'none', 'none')
    else:
        g.rib(run, 'none', 'none')
        # it runs into the e's bowl, which has already begun to curve away from the a where the two meet
        most = (yb - hb - h + o) * 0.45
        yj = -o + h + min(clamp((xe - xm) * 0.8, X * 0.07, X * 0.26), most)
        nn = math.log(0.5) / math.log(min(0.97, (4 + 3 * P.sq) / 8))
        f = clamp((X / 2 - yj) / (X / 2 + o), 0, 0.98)
        B.spring(g, xm, -o, xe + min((w - xe) / 2 * (1 - (1 - f ** nn) ** (1 / nn)), s * 0.4), -1, h, X, most=most)


@glyph('OE', 0x152, 'uc')
def OE(g):
    P, C, o = g.P, g.P.cap, g.P.ov
    w = g.w(P.U(1.12, 3))
    s = g.s = min(g.s, w * 0.235)
    h = g.lim(3, C)
    xs = w * 0.52
    l = s * 1.03
    cx = max((l + xs) / 2, l + 10)
    g.rib([N(xs + s / 2, C - h / 2, 'h', h), N(cx + (xs - l) * 0.10, C - h / 2, 'h', h), N(l / 2, C / 2, 'v', l), N(cx + (xs - l) * 0.10, h / 2, 'h', h), N(xs + s / 2, h / 2, 'h', h)], 'none', 'none')
    g.vst(xs, 0, C, s)
    g.hst(xs + s / 2, w, C - h, h, 'none')
    g.hst(xs + s / 2, w * 0.95, C * 0.525 - h * 0.48, h * 0.96, 'none')
    g.hst(xs + s / 2, w, 0, h, 'none')
    g.serif(w, C, 'beak')
    g.serif(w, 0, 'beak')


@glyph('oe', 0x153)
def oe(g):
    P, X, o = g.P, g.P.xh, g.P.ov
    w = g.w(P.V(1.40, 3))
    s = g.s = min(g.s, w * 0.205)
    g.lim(3, X + 2 * o, 0.115)
    l = s * 1.03
    xo = w / 2 + l / 2
    g.ring(0, -o, xo, X + o)
    e_body(g, xo - l, w, g.a('e'))


# ===================================================================== accents
ACCENTS = ['grave', 'acute', 'circumflex', 'caron', 'tilde', 'macron', 'breve', 'dotaccent', 'dieresis', 'ring',
           'hungarumlaut', 'cedilla', 'ogonek', 'commaaccent', 'commaturned', 'caronalt']


def accent_draw(g, kind, base, sc, x0=0):
    """Draw an accent centred on x0 with its bottom at `base`. sc = vertical scale (caps use < 1)."""
    P = g.P
    g.small(0.45)
    s = P.st
    sw = min(s * 0.82, 118)
    gap = 55 * sc + (P.xh * 0.05)
    y0 = base + gap
    H = 150 * sc
    W = max(P.xh * 0.38, min(s, 150) * 2.0)
    soft = g.soft()
    th = min(max(g.h, sw * 0.40), sw) * 0.82 if P.ratio <= 1 else sw * 0.95      # thickness of the flat strokes

    def wedge(cx, sg, wt, f=1.0):
        # a stroke leaning to sg, broad at the top, cut level
        a, b = cx - sg * W * 0.20 * f, cx + sg * W * 0.16 * f
        if soft:
            stick(g, a, y0 + wt * 0.35, b, y0 + H - wt * 0.1, wt * 0.9)
        else:
            hb, ht = wt * 0.74, wt * 1.18
            g.poly([(a - hb / 2, y0), (a + hb / 2, y0), (b + ht / 2, y0 + H), (b - ht / 2, y0 + H)])
    if kind == 'acute':
        wedge(x0, 1, sw)
    elif kind == 'grave':
        wedge(x0, -1, sw)
    elif kind in ('circumflex', 'caron'):
        hh = H * 0.88
        half = W * 0.52 + sw * 0.16
        t = th * 0.96
        if soft:
            ya, yb = (y0 + t * 0.3, y0 + hh - t * 0.2) if kind == 'circumflex' else (y0 + hh - t * 0.3, y0 + t * 0.2)
            for sg in (-1, 1):
                stick(g, x0 + sg * (half - t * 0.5), ya, x0, yb, t)
        else:
            hd = min(t * math.hypot(half, hh) / hh, half * 0.8)
            tip = hd * 0.62
            yi = hh * max(0.0, (half - hd) / (half - tip / 2)) * 1.0
            pts = [(-half, 0), (-tip / 2, hh), (tip / 2, hh), (half, 0), (half - hd, 0), (0, yi), (-half + hd, 0)]
            g.poly([(x0 + x, y0 + (y if kind == 'circumflex' else hh - y)) for x, y in pts])
    elif kind == 'tilde':
        t = th * 0.92
        a = max(H * 0.16, t * 0.26)
        yc = y0 + H * 0.4
        g.rib([N(x0 - W * 0.55, yc - a, 62, t * 0.86), N(x0 - W * 0.24, yc + a, 'h', t), N(x0 + W * 0.24, yc - a, 'h', t), N(x0 + W * 0.55, yc + a, 62, t * 0.86)])
    elif kind == 'macron':
        bar(g, x0 - W * 0.52, x0 + W * 0.52, y0 + H * 0.36, th * 0.92)
    elif kind == 'breve':
        t = th * 0.92
        rx = W * 0.45
        ye = y0 + max(H * 0.75, t + rx * 0.40)
        g.rib([N(x0 - rx, ye, 'v', t * 0.94), N(x0, y0 + t / 2, 'h', t), N(x0 + rx, ye, 'v', t * 0.94)])
    elif kind == 'dotaccent':
        r = min(s * 0.62, H * 0.56)
        g.dot(x0, y0 + r, r)
    elif kind == 'dieresis':
        r = min(s * 0.60, H * 0.54)
        d = max(W * 0.36, r * 1.5)
        g.dot(x0 - d, y0 + r, r)
        g.dot(x0 + d, y0 + r, r)
    elif kind == 'ring':
        R = max(W * 0.30, min(s * 0.95, H * 0.62))
        t = min(th * 0.8, R * 0.50)
        tv = min(sw * 0.8, R * 0.50)
        g.ring(x0 - R, y0 - H * 0.08, x0 + R, y0 - H * 0.08 + 2 * R * 0.95, l=tv, r=tv, t=t, b=t)
    elif kind == 'hungarumlaut':
        wt = sw * 0.80
        d = max(W * 0.26, wt * 0.72)
        for sg in (-1, 1):
            wedge(x0 + sg * d, 1, wt, 0.8)
    elif kind == 'cedilla':
        t = min(th * 0.80, P.xh * 0.11)
        X = P.xh
        yb = -X * 0.30
        ytop = -X * 0.08
        rx = max(W * 0.24, t * 1.15)
        # (its top stays inside a hairline bowl)
        g.rib([N(x0, min(X * 0.02 + P.jitter * 24, max(g.h * 0.45, 12) - P.ov + P.jitter * 24), 'v', t), N(x0, ytop, 'v', t)], 'none', 'none')
        g.rib([N(x0 - t * 0.5, ytop - t * 0.1, 'h', t), N(x0 + t * 0.1, ytop - t * 0.1, 'h', t), N(x0 + rx, (ytop + yb) / 2, 'v', t * 1.12), N(x0 - t * 0.05, yb + t / 2, 'h', t), N(x0 - W * 0.36, yb + t * 0.62, 'h', t * 0.9)], 'none', 'S')
    elif kind == 'ogonek':
        t = min(th * 0.80, P.xh * 0.11)
        X = P.xh
        yb = -X * 0.30
        g.rib([N(x0 + W * 0.06, t * 0.5, 55, t), N(x0 - W * 0.24, -X * 0.15, 'v', t * 1.12), N(x0, yb + t / 2, 'h', t), N(x0 + W * 0.28, yb + t * 0.78, 20, t * 0.86)], 'none', 'S')
    elif kind == 'commaaccent':
        r = min(s * 0.5, 66)
        comma_shape(g, x0, -P.xh * 0.12 - r, r)
    elif kind == 'commaturned':
        r = min(s * 0.5, 66)
        comma_shape(g, x0, y0 + r, r, up=True)
    elif kind == 'caronalt':
        r = min(s * 0.5, 66)
        comma_shape(g, x0, base - r * 1.3, r)


def _register_accents():
    for kind in ACCENTS:
        def lc(g, kind=kind):
            base = 0 if kind in ('cedilla', 'ogonek', 'commaaccent') else g.P.xh
            if kind == 'caronalt':
                base = g.P.asc
            accent_draw(g, kind, base, 1.0)

        def uc(g, kind=kind):
            base = 0 if kind in ('cedilla', 'ogonek', 'commaaccent') else g.P.cap
            if kind == 'caronalt':
                base = g.P.cap
            accent_draw(g, kind, base, 0.78)
        REG[kind + 'comb'] = (lc, None, 'mark')
        REG[kind + 'comb.case'] = (uc, None, 'mark')


_register_accents()

# spacing versions of the accents (Latin-1 and spacing modifier letters)
SPACING_ACCENTS = {0xB4: 'acute', 0xA8: 'dieresis', 0xAF: 'macron', 0xB8: 'cedilla', 0x2C6: 'circumflex', 0x2DC: 'tilde',
                   0x2C7: 'caron', 0x2D8: 'breve', 0x2D9: 'dotaccent', 0x2DA: 'ring', 0x2DB: 'ogonek', 0x2DD: 'hungarumlaut'}
