"""Constructed punctuation, symbols, currency and special Latin letters for the set-2 sans families.
Same conventions as geo.py (names from tf/, left ink edge near x = 0)."""
import math
import numpy as np

from .geo import (g, GEO, bowl_cut_o, arch, cup, side_bowl, hook_down, hook_up, legs_v, legs_a, hw_of, thin, dw,
                  comma_shape, stacked_s, _se, arm_leg)


def mid_y(k):
    P = k.P
    return P.mathy if P.mathy is not None else P.xh * 0.5 + P.ov * 0.0


def mathw(k):
    return k.W(k.P.mathw, 0) + k.V * 0.6


def dot_r(k):
    return k.V * k.P.dotr


# ======================================================================= punctuation
@g('period')
def period(k):
    r = dot_r(k)
    k.dot(r, r, r)


@g('comma')
def comma(k):
    r = dot_r(k)
    comma_shape(k, r, r, r)


@g('colon')
def colon(k):
    r = dot_r(k)
    k.dot(r, r, r)
    k.dot(r, k.P.xh - r, r)


@g('semicolon')
def semicolon(k):
    r = dot_r(k)
    comma_shape(k, r, r, r)
    k.dot(r, k.P.xh - r, r)


@g('exclam')
def exclam(k):
    P = k.P
    r = dot_r(k)
    V = k.V * 0.92
    x = r - V / 2
    k.rect(x, r * 2 + P.idot * 0.7, x + V, P.cap)
    k.dot(r, r, r)


@g('question')
def question(k):
    P = k.P
    C, V, H, o = P.cap, k.V, k.H, P.ov
    w = k.Wc(0.56)
    r = dot_r(k)
    yb = C * 0.36
    k.ring(0, yb, w, C + o)
    cx, cy = w / 2, (yb + C + o) / 2
    k.sub([(-3000, -3000), (cx - V * 0.5, -3000), (cx - V * 0.5, cy), (-3000, cy)])
    k.term_cut(cx, cy, 'l', 'top', P.ap, w / 2, (C + o - yb) / 2)
    k.rect(cx - V * 0.5, r * 2 + P.idot * 0.7, cx + V * 0.5, yb + H * 0.5)
    k.dot(cx, r, r)


def quote_bar(k, x, top, h):
    V = k.V * 0.84
    k.rect(x, top - h, x + V, top)


@g('quotesingle')
def quotesingle(k):
    quote_bar(k, 0, k.P.cap, k.P.cap * 0.32)


@g('quotedbl')
def quotedbl(k):
    V = k.V * 0.84
    quote_bar(k, 0, k.P.cap, k.P.cap * 0.32)
    quote_bar(k, V * 1.9, k.P.cap, k.P.cap * 0.32)


def comma_at(k, x, top):
    r = dot_r(k)
    comma_shape(k, x + r, top - r, r)


@g('quoteright')
def quoteright(k):
    comma_at(k, 0, k.P.cap)


@g('quotedblright')
def quotedblright(k):
    r = dot_r(k)
    comma_at(k, 0, k.P.cap)
    comma_at(k, r * 2.7, k.P.cap)


@g('quotesinglbase')
def quotesinglbase(k):
    r = dot_r(k)
    comma_shape(k, r, r, r)


@g('quotedblbase')
def quotedblbase(k):
    r = dot_r(k)
    comma_shape(k, r, r, r)
    comma_shape(k, r * 3.7, r, r)


@g('hyphen')
def hyphen(k):
    H = k.H * 0.96
    y = mid_y(k)
    k.rect(0, y - H / 2, k.W(0.40, 1), y + H / 2)


@g('endash')
def endash(k):
    H = k.H * 0.92
    y = mid_y(k)
    k.rect(0, y - H / 2, 500 - 60, y + H / 2)


@g('emdash')
def emdash(k):
    H = k.H * 0.92
    y = mid_y(k)
    k.rect(0, y - H / 2, 1000 - 80, y + H / 2)


@g('underscore')
def underscore(k):
    H = k.H * 0.9
    k.rect(0, -120 - H, k.W(0.9, 0), -120)


def paren(k, left):
    P = k.P
    V = k.V * 0.92
    top, bot = P.cap + (P.asc - P.cap) * 1.4, P.desc * 0.8
    h = top - bot
    rw = max(k.W(0.34, 1), V * 1.9)
    k.ring(0, bot, rw * 2, top, V, V, k.H * 0.9, k.H * 0.9, n=max(k.n, 2.0))
    k.keep_box(-10, bot - 10, rw, top + 10) if left else k.keep_box(rw, bot - 10, rw * 2 + 10, top + 10)


@g('parenleft')
def parenleft(k):
    paren(k, True)


@g('parenright')
def parenright(k):
    paren(k, False)


def bracket(k, left):
    P = k.P
    V, H = k.V * 0.92, k.H * 0.92
    top, bot = P.cap + (P.asc - P.cap) * 1.4, P.desc * 0.8
    w = max(k.W(0.32, 1), V * 1.9)
    if left:
        k.rect(0, bot, V, top)
        k.rect(0, top - H, w, top)
        k.rect(0, bot, w, bot + H)
    else:
        k.rect(w - V, bot, w, top)
        k.rect(0, top - H, w, top)
        k.rect(0, bot, w, bot + H)


@g('bracketleft')
def bracketleft(k):
    bracket(k, True)


@g('bracketright')
def bracketright(k):
    bracket(k, False)


def brace(k, left):
    P = k.P
    V = k.V * 0.84
    H = k.H * 0.84
    top, bot = P.cap + (P.asc - P.cap) * 1.4, P.desc * 0.8
    m = (top + bot) / 2
    r = max(k.W(0.16, 0), V * 1.05)
    xs = r * 2 - V / 2          # stem centre (left brace: stem right of the point)
    n = 2.0
    # quarter rings: (box, keep region)
    def q(x0, y0, x1, y1, kx0, ky0, kx1, ky1):
        k.ring(x0, y0, x1, y1, V, V, H, H, n=n)
        k.keep_box(kx0, ky0, kx1, ky1)
    xl, xr = xs - V / 2, xs + V / 2
    # top and bottom hooks curve right, the middle nub points left
    q(xl, top - 2 * r, xl + 2 * r, top, xl - 1, top - r, xl + r, top + 1)
    q(xl, bot, xl + 2 * r, bot + 2 * r, xl - 1, bot - 1, xl + r, bot + r)
    q(xr - 2 * r, m, xr, m + 2 * r, xr - r, m - 1, xr + 1, m + r)
    q(xr - 2 * r, m - 2 * r, xr, m, xr - r, m - r, xr + 1, m + 1)
    k.rect(xl, m + r - 1, xr, top - r + 1)
    k.rect(xl, bot + r - 1, xr, m - r + 1)
    if not left:
        k.mirror = True


@g('braceleft')
def braceleft(k):
    brace(k, True)


@g('braceright')
def braceright(k):
    brace(k, False)


def slash_glyph(k, back=False, light=1.0):
    P = k.P
    top, bot = P.cap + (P.asc - P.cap) * 0.6, P.desc * 0.55
    w = k.W(0.56, 1) + (top - bot) * 0.06
    hd = hw_of(k, k.V * 0.95 * light, w, top - bot)
    if not back:
        k.quad([(0, bot), (hd, bot), (w, top), (w - hd, top)])
    else:
        k.quad([(w - hd, bot), (w, bot), (hd, top), (0, top)])


@g('slash')
def slash(k):
    slash_glyph(k)


@g('backslash')
def backslash(k):
    slash_glyph(k, True)


@g('fraction')
def fraction(k):
    P = k.P
    w = k.W(0.40, 1)
    hd = hw_of(k, k.V * 0.7, w, P.cap)
    k.quad([(0, 0), (hd, 0), (w, P.cap), (w - hd, P.cap)])


@g('bar')
def bar_(k):
    P = k.P
    k.rect(0, P.desc * 0.9, k.V * 0.85, P.asc + (P.asc - P.cap) * 0.3)


@g('brokenbar')
def brokenbar(k):
    P = k.P
    top, bot = P.asc + (P.asc - P.cap) * 0.3, P.desc * 0.9
    m = (top + bot) / 2
    gap = k.V * 0.7
    k.rect(0, bot, k.V * 0.85, m - gap / 2)
    k.rect(0, m + gap / 2, k.V * 0.85, top)


@g('numbersign')
def numbersign(k):
    P = k.P
    C = P.cap * 0.9
    V, H = k.V * 0.82, k.H * 0.82
    w = k.Wc(0.62)
    sl = C * 0.10
    for xb in (w * 0.22, w * 0.60):
        k.quad([(xb - V / 2, 0), (xb + V / 2, 0), (xb + V / 2 + sl, C), (xb - V / 2 + sl, C)])
    for y in (C * 0.33, C * 0.68):
        k.rect(0, y - H / 2, w, y + H / 2)


@g('percent')
def percent(k):
    P = k.P
    C = P.cap
    V = k.V * 0.72
    rw = k.Wc(0.30, 1)
    rh = C * 0.40
    w = rw * 2 + V * 1.6 + k.V * 0.6
    k.ring(0, C - rh, rw, C, V, V, V * 0.95, V * 0.95)
    k.ring(w - rw, 0, w, rh, V, V, V * 0.95, V * 0.95)
    hd = hw_of(k, V * 0.92, w - rw, C)
    k.quad([(rw * 0.5, 0), (rw * 0.5 + hd, 0), (w - rw * 0.5, C), (w - rw * 0.5 - hd, C)])


@g('ampersand')
def ampersand(k):
    P = k.P
    C, V, H, o = P.cap, k.V, k.H, P.ov
    w = k.Wc(0.80)
    t = V * 0.94
    th = H * 0.94
    # upper loop (closed)
    ux0, ux1 = w * 0.12, w * 0.12 + max(w * 0.44, t * 2 + C * 0.12)
    uy0 = C * 0.54
    k.ring(ux0, uy0, ux1, C + o, t, t, th, th)
    # lower bowl, open on its upper right
    lx1 = w * 0.78
    ly1 = C * 0.64
    k.ring(0, -o, lx1, ly1, t, t, th, th)
    lcx, lcy = lx1 / 2, (ly1 - o) / 2
    k.sub([(lcx, lcy), (3000, lcy), (3000, 3000), (lcx, 3000)])
    # diagonal from the loop's lower left to the base right
    xa, ya = ux0 + t * 0.5, uy0 + th * 0.5
    hd = hw_of(k, V * 1.02, w - xa, ya)
    k.quad([(xa - hd * 0.5, ya), (xa + hd * 0.5, ya), (w, 0), (w - hd, 0)])
    k.keep_box(-50, 0, w, C + 100)
    # short arm off the bowl's right side
    ya2 = lcy + th * 0.1
    k.rect(lx1 - t, ya2 - th / 2, w * 0.98, ya2 + th / 2)
    k.keep_box(lx1 - t, ya2 - th, w, ya2 + th)


@g('at')
def at(k):
    P = k.P
    C = P.cap
    t = k.V * 0.78
    th = k.H * 0.78
    R = C * 0.56
    cx, cy = R, C * 0.42
    k.ring(0, cy - R, 2 * R, cy + R, t, t, th, th, n=min(k.n, 2.6))
    ri = R * 0.46
    ang = math.degrees(math.asin(min(0.95, (ri - th * 0.2) / (R - t * 0.5))))
    k.cut_wedge(cx, cy, -78, -ang + 2)
    k.ring(cx - ri, cy - ri, cx + ri, cy + ri, t, t, th, th, n=min(k.n, 2.6))
    xs = cx + ri - t
    k.rect(xs, cy - ri, cx + ri, cy + ri)
    k.rect(xs, cy - ri, cx + R - t * 0.5, cy - ri + th)
    k.keep(_se(0, cy - R, 2 * R, cy + R, min(k.n, 2.6)))


@g('asterisk')
def asterisk(k):
    P = k.P
    V = k.V * 0.80
    R = max(P.cap * 0.20, V * 1.6)
    cx, cy = R, P.cap - R
    for a in (90, 90 + 72, 90 + 144, 90 + 216, 90 + 288):
        t = math.radians(a)
        ex, ey = cx + R * math.cos(t), cy + R * math.sin(t)
        nx, ny = -math.sin(t) * V / 2, math.cos(t) * V / 2
        k.quad([(cx + nx, cy + ny), (cx - nx, cy - ny), (ex - nx, ey - ny), (ex + nx, ey + ny)])


def math_bar(k, x0, x1, y):
    H = k.H * 0.88
    k.rect(x0, y - H / 2, x1, y + H / 2)


@g('plus')
def plus(k):
    w = mathw(k)
    y = mid_y(k)
    V = k.V * 0.88
    math_bar(k, 0, w, y)
    k.rect(w / 2 - V / 2, y - w / 2, w / 2 + V / 2, y + w / 2)


@g('minus')
def minus(k):
    math_bar(k, 0, mathw(k), mid_y(k))


@g('equal')
def equal(k):
    w = mathw(k)
    y = mid_y(k)
    gap = k.H * 0.88 + max(k.H * 0.9, w * 0.14)
    math_bar(k, 0, w, y + gap / 2)
    math_bar(k, 0, w, y - gap / 2)


@g('plusminus')
def plusminus(k):
    w = mathw(k)
    y = mid_y(k) + k.H * 0.6
    V = k.V * 0.88
    math_bar(k, 0, w, y)
    k.rect(w / 2 - V / 2, y - w * 0.42, w / 2 + V / 2, y + w * 0.42)
    math_bar(k, 0, w, y - w * 0.42 - k.H * 1.4)


@g('multiply')
def multiply(k):
    w = mathw(k) * 0.82
    y = mid_y(k)
    V = k.V * 0.84
    for s in (1, -1):
        hd = V * 1.414
        k.quad([(0, y - s * w / 2), (hd, y - s * w / 2), (w, y + s * w / 2), (w - hd, y + s * w / 2)])
    k.keep_box(0, y - w / 2, w, y + w / 2)


@g('divide')
def divide(k):
    w = mathw(k)
    y = mid_y(k)
    r = dot_r(k) * 0.85
    math_bar(k, 0, w, y)
    k.dot(w / 2, y + k.H * 0.5 + r * 1.9, r)
    k.dot(w / 2, y - k.H * 0.5 - r * 1.9, r)


def chevron(k, x0, w, y, h, right, V):
    """An angle bracket from (x0, y +- h/2) to the point; right=True points right."""
    hd = min(hw_of(k, V, w, h / 2), w * 0.62)
    if right:
        k.quad([(x0, y + h / 2), (x0 + hd, y + h / 2), (x0 + w, y), (x0 + w - hd, y)])
        k.quad([(x0, y - h / 2), (x0 + hd, y - h / 2), (x0 + w, y), (x0 + w - hd, y)])
    else:
        k.quad([(x0 + w, y + h / 2), (x0 + w - hd, y + h / 2), (x0, y), (x0 + hd, y)])
        k.quad([(x0 + w, y - h / 2), (x0 + w - hd, y - h / 2), (x0, y), (x0 + hd, y)])


@g('less')
def less(k):
    w = mathw(k)
    chevron(k, 0, w * 0.9, mid_y(k), w * 0.9, False, k.V * 0.86)


@g('greater')
def greater(k):
    w = mathw(k)
    chevron(k, 0, w * 0.9, mid_y(k), w * 0.9, True, k.V * 0.86)


@g('logicalnot')
def logicalnot(k):
    w = mathw(k)
    y = mid_y(k)
    H = k.H * 0.88
    math_bar(k, 0, w, y + H / 2)
    k.rect(w - k.V * 0.88, y - w * 0.28, w, y + H)


@g('asciicircum')
def asciicircum(k):
    P = k.P
    w = mathw(k)
    legs_a(k, 0, w, P.cap, P.cap * 0.55, k.V * 0.3, k.V * 0.8, k.V * 0.8)


@g('asciitilde')
def asciitilde(k):
    w = mathw(k)
    y = mid_y(k)
    th = k.H * 0.9
    a = w * 0.10
    top, bot = [], []
    for i in range(49):
        t = i / 48
        x = w * t
        yy = y + a * math.sin(t * 2 * math.pi)
        top.append((x, yy + th / 2))
        bot.append((x, yy - th / 2))
    k.quad(top + bot[::-1])


@g('grave')
def grave_sp(k):
    P = k.P
    s = P.st * P.markw
    W = P.xh * 0.34 + s * 0.9
    Hm = P.markh + s * 0.35
    y0 = P.xh + P.mgap + P.xh * 0.04
    hd = hw_of(k, s * 0.95, W * 0.5, Hm)
    k.quad([(W * 0.5 - hd * 0.5, y0), (W * 0.5 + hd * 0.5, y0), (hd * 0.5, y0 + Hm), (-hd * 0.5, y0 + Hm)])


@g('bullet')
def bullet(k):
    r = dot_r(k) * 1.35
    k.dot(r, mid_y(k), r)


@g('periodcentered')
def periodcentered(k):
    r = dot_r(k)
    k.dot(r, mid_y(k), r)


@g('ellipsis')
def ellipsis(k):
    r = dot_r(k)
    step = r * 2 + max(r * 1.3, 60)
    for i in range(3):
        k.dot(r + i * step, r, r)


def guil(k, right, double):
    P = k.P
    V = k.V * 0.74
    h = P.xh * 0.62
    w = max(P.xh * 0.30, V * 2.3)
    y = P.xh * 0.5
    chevron(k, 0, w, y, h, right, V)
    if double:
        chevron(k, w * 0.86 + V * 0.4, w, y, h, right, V)


@g('guilsinglleft')
def guilsinglleft(k):
    guil(k, False, False)


@g('guilsinglright')
def guilsinglright(k):
    guil(k, True, False)


@g('guillemotleft')
def guillemotleft(k):
    guil(k, False, True)


@g('guillemotright')
def guillemotright(k):
    guil(k, True, True)


@g('degree')
def degree(k):
    P = k.P
    R = max(P.cap * 0.16, k.V * 1.1)
    t = k.V * 0.62
    k.ring(0, P.cap - 2 * R, 2 * R, P.cap, t, t, t, t, n=2.0)


def circled(k):
    """Returns (w, cx, cy, inner scale) after drawing the ring of the copyright / registered sign."""
    P = k.P
    C = P.cap
    D = C * 1.04
    t = max(k.V * 0.42, 22)
    k.corner_cap = t * 0.3
    k.ring(0, -P.ov * 2 + (C - D) / 2, D, (C + D) / 2 + P.ov, t, t, t, t, n=2.0)
    return D, D / 2, C / 2


@g('copyright')
def copyright(k):
    P = k.P
    D, cx, cy = circled(k)
    C = P.cap
    rx, ry = D * 0.22, C * 0.25
    t = max(k.V * 0.50, 24)
    k.ring(cx - rx, cy - ry, cx + rx, cy + ry, t, t, t * P.ratio, t * P.ratio, n=max(2.0, k.n))
    oldV, oldH = k.V, k.H
    k.V, k.H = t, t * P.ratio
    k.term_cut(cx, cy, 'r', 'both', max(P.ap, 35), rx, ry)
    k.V, k.H = oldV, oldH


@g('registered')
def registered(k):
    P = k.P
    D, cx, cy = circled(k)
    C = P.cap
    t = max(k.V * 0.50, 24)
    h = C * 0.50
    x0, y0 = cx - D * 0.17, cy - h / 2
    k.rect(x0, y0, x0 + t, y0 + h)
    bw = D * 0.32
    oldV, oldH = k.V, k.H
    k.V, k.H = t, t * P.ratio
    side_bowl(k, x0 + t, x0 + bw, y0 + h * 0.42, y0 + h, full=False)
    hl = hw_of(k, t, bw * 0.5, h * 0.45)
    k.quad([(x0 + bw * 0.45, y0 + h * 0.46), (x0 + bw * 0.45 + hl, y0 + h * 0.46), (x0 + bw + t * 0.4, y0), (x0 + bw + t * 0.4 - hl, y0)])
    k.V, k.H = oldV, oldH


@g('trademark')
def trademark(k):
    P = k.P
    s = 0.40
    T = k.sub_glyph('T', GEO['T'], st=P.st * 1.45)
    M = k.sub_glyph('M', GEO['M'], st=P.st * 1.45)
    y = P.cap * (1 - s)
    k.add_polys(T, s, s, 0, y)
    tw = max(p[:, 0].max() for p in T) * s
    k.add_polys(M, s, s, tw + k.V * 0.5, y)


@g('section')
def section(k):
    P = k.P
    C = P.cap
    w = k.Wc(0.52)
    o = P.ov
    stacked_s(k, 0, w, C * 0.18, C + o, P.ap_s, P.ap_s, mid=0.55)
    stacked_s(k, 0, w, -o - C * 0.04, C * 0.80, P.ap_s, P.ap_s, mid=0.45)


@g('paragraph')
def paragraph(k):
    P = k.P
    C, V = P.cap, k.V * 0.84
    w = k.Wc(0.56)
    k.rect(w - V, P.desc * 0.6, w, C)
    k.rect(w - V * 2.6, P.desc * 0.6, w - V * 1.6, C)
    k.part()
    k.add(_se(0, C * 0.40, (w - V * 2.0) * 2, C, 2.0))
    k.keep_box(-10, C * 0.38, w - V * 2.0, C + 10)
    k.rect(w - V * 2.6, C - k.H, w, C)


@g('mu')
def mu(k):
    P = k.P
    X, V = P.xh, k.V
    w = k.W(0.86)
    k.stem(w - V, 0, X)
    cup(k, 0, w, -P.ov, min((w - V * 0.5) * 0.52, X * 0.6), X)
    k.stem(0, P.desc, X * 0.5)


# ======================================================================= currency
@g('dollar')
def dollar(k):
    P = k.P
    C, o = P.cap, P.ov
    w = k.Wc(0.62 * P.nw)
    stacked_s(k, 0, w, -o, C + o, P.ap_s, P.ap_s)
    V = k.V * 0.80
    ext = C * 0.10
    k.rect(w / 2 - V / 2, C, w / 2 + V / 2, C + ext)
    k.rect(w / 2 - V / 2, -ext, w / 2 + V / 2, 0)


@g('cent')
def cent(k):
    P = k.P
    X, o = P.xh, P.ov
    w = k.W(0.86)
    y0 = P.cap * 0.5 - X / 2
    bowl_cut_o(k, 0, y0 - o, w, y0 + X + o, 'r', 'both', P.ap)
    V = k.V * 0.80
    k.rect(w * 0.52 - V / 2, y0 - X * 0.18, w * 0.52 + V / 2, y0 + X * 1.18)


@g('euro')
def euro(k):
    P = k.P
    C, o, H = P.cap, P.ov, k.H * 0.82
    w = k.Wc(0.72)
    x0 = w * 0.16
    bowl_cut_o(k, x0, -o, w, C + o, 'r', 'both', P.ap)
    for y in (C * 0.40, C * 0.60):
        k.rect(0, y - H / 2, w * 0.66, y + H / 2)


@g('sterling')
def sterling(k):
    P = k.P
    C, V, H = P.cap, k.V, k.H
    w = k.Wc(0.62)
    xs = w * 0.20
    rx = (w - xs) * 0.62
    ry = min(rx, C * 0.30)
    hook_up(k, xs, xs + 2 * rx, C + P.ov, ry, P.ap_f, H * 0.5)
    k.rect(0, 0, w, H)
    yb = C * 0.44
    k.rect(0, yb - H * 0.45, xs + V + w * 0.30, yb + H * 0.45)


@g('yen')
def yen(k):
    P = k.P
    C, V, H = P.cap, k.V, k.H * 0.8
    w = k.Wc(0.72)
    yj = C * 0.46
    cx = w / 2
    hl = hw_of(k, V, cx, C - yj)
    k.part()
    k.add([(0, C), (hl, C), (cx + V / 2, yj), (cx - V / 2, yj)])
    k.add([(w - hl, C), (w, C), (cx + V / 2, yj), (cx - V / 2, yj)])
    k.stem(cx - V / 2, 0, yj + 1)
    for y in (C * 0.36, C * 0.16):
        k.rect(w * 0.12, y - H / 2, w * 0.88, y + H / 2)


@g('currency')
def currency(k):
    P = k.P
    w = mathw(k)
    y = mid_y(k)
    t = k.V * 0.7
    r = w * 0.36
    cx = w / 2
    k.ring(cx - r, y - r, cx + r, y + r, t, t, t, t, n=2.0)
    for a in (45, 135, 225, 315):
        u = math.radians(a)
        ex, ey = cx + (r + t * 1.1) * math.cos(u), y + (r + t * 1.1) * math.sin(u)
        bx, by = cx + (r - t * 0.5) * math.cos(u), y + (r - t * 0.5) * math.sin(u)
        nx, ny = -math.sin(u) * t / 2, math.cos(u) * t / 2
        k.quad([(bx + nx, by + ny), (bx - nx, by - ny), (ex - nx, ey - ny), (ex + nx, ey + ny)])


# ======================================================================= special letters
def glyph_polys(k, name, **over):
    return k.sub_glyph(name, GEO[name], **over)


def with_bar(k, base, x0, x1, y, h=None):
    k.add_polys(glyph_polys(k, base))
    h = (h or k.H) * 0.85
    k.rect(x0, y - h / 2, x1, y + h / 2)


def ext(polys):
    a = np.vstack(polys)
    return a.min(0), a.max(0)


@g('Oslash')
def Oslash(k):
    P = k.P
    polys = glyph_polys(k, 'O')
    k.add_polys(polys)
    (x0, y0), (x1, y1) = ext(polys)
    hd = hw_of(k, k.V * 0.8, x1 - x0, y1 - y0)
    k.quad([(x0 - k.V * 0.2, y0 - P.ov * 4), (x0 - k.V * 0.2 + hd, y0 - P.ov * 4), (x1 + k.V * 0.2, y1 + P.ov * 4), (x1 + k.V * 0.2 - hd, y1 + P.ov * 4)])


@g('oslash')
def oslash(k):
    P = k.P
    polys = glyph_polys(k, 'o')
    k.add_polys(polys)
    (x0, y0), (x1, y1) = ext(polys)
    hd = hw_of(k, k.V * 0.8, x1 - x0, y1 - y0)
    k.quad([(x0 - k.V * 0.2, y0 - P.ov * 4), (x0 - k.V * 0.2 + hd, y0 - P.ov * 4), (x1 + k.V * 0.2, y1 + P.ov * 4), (x1 + k.V * 0.2 - hd, y1 + P.ov * 4)])


@g('Eth', 'Dcroat')
def Eth(k):
    P = k.P
    polys = glyph_polys(k, 'D')
    (x0, y0), (x1, y1) = ext(polys)
    dx = k.V * 0.9
    k.add_polys(polys, dx=dx)
    k.rect(0, P.cap * 0.5 - k.H * 0.42, dx + k.V + (x1 - x0) * 0.30, P.cap * 0.5 + k.H * 0.42)


@g('dcroat')
def dcroat(k):
    P = k.P
    polys = glyph_polys(k, 'd')
    (x0, y0), (x1, y1) = ext(polys)
    k.add_polys(polys)
    y = P.xh + (P.asc - P.xh) * 0.52
    k.rect(x1 - k.V - k.V * 1.1, y - k.H * 0.4, x1 + k.V * 0.6, y + k.H * 0.4)
    k.anchors['top'] = (x0 + x1) / 2


@g('Thorn')
def Thorn(k):
    P = k.P
    C, V, H = P.cap, k.V, k.H
    w = k.Wc(0.64 * P.nw)
    k.stem(0, 0, C)
    side_bowl(k, V, w, C * 0.18, C * 0.82, full=False)


@g('thorn')
def thorn(k):
    P = k.P
    X, V, o = P.xh, k.V, P.ov
    w = k.W(0.94)
    k.stem(0, P.desc, P.asc)
    side_bowl(k, V, w, -o, X + o)


@g('Hbar')
def Hbar(k):
    P = k.P
    polys = glyph_polys(k, 'H')
    (x0, y0), (x1, y1) = ext(polys)
    dx = k.V * 0.45
    k.add_polys(polys, dx=dx)
    y = P.cap * 0.76
    k.rect(0, y - k.H * 0.4, x1 + dx * 2, y + k.H * 0.4)


@g('hbar')
def hbar(k):
    P = k.P
    polys = glyph_polys(k, 'h')
    dx = k.V * 0.6
    k.add_polys(polys, dx=dx)
    y = P.xh + (P.asc - P.xh) * 0.5
    k.rect(0, y - k.H * 0.4, dx + k.V * 2.4, y + k.H * 0.4)
    k.anchors['top'] = dx + k.V / 2


@g('Lslash')
def Lslash(k):
    P = k.P
    dx = k.V * 0.55
    k.add_polys(glyph_polys(k, 'L'), dx=dx)
    yc = P.cap * 0.48
    hd = k.V * 0.9
    w = k.V * 2.6
    k.quad([(0, yc - w * 0.32), (hd, yc - w * 0.32), (w, yc + w * 0.32), (w - hd, yc + w * 0.32)])
    k.anchors['top'] = dx + k.V / 2


@g('lslash')
def lslash(k):
    P = k.P
    dx = k.V * 0.85
    k.add_polys(glyph_polys(k, 'l'), dx=dx)
    yc = P.xh * 0.5 + (P.asc - P.xh) * 0.45
    hd = k.V * 0.9
    w = k.V * 2.7
    k.quad([(0, yc - w * 0.32), (hd, yc - w * 0.32), (w, yc + w * 0.32), (w - hd, yc + w * 0.32)])
    k.anchors['top'] = dx + k.V / 2


@g('Tbar')
def Tbar(k):
    P = k.P
    polys = glyph_polys(k, 'T')
    (x0, y0), (x1, y1) = ext(polys)
    k.add_polys(polys)
    y = P.cap * 0.48
    k.rect((x0 + x1) / 2 - k.V * 1.6, y - k.H * 0.4, (x0 + x1) / 2 + k.V * 1.6, y + k.H * 0.4)


@g('tbar')
def tbar(k):
    P = k.P
    polys = glyph_polys(k, 't')
    (x0, y0), (x1, y1) = ext(polys)
    k.add_polys(polys)
    y = P.xh * 0.45
    k.rect(x0, y - k.H * 0.4, x1, y + k.H * 0.4)


@g('Eng')
def Eng(k):
    P = k.P
    C, V = P.cap, k.V
    w = k.Wc(0.74)
    k.stem(0, 0, C)
    arch(k, 0, w, C + P.ov, min(w * 0.5, C * 0.45), ybot=C * 0.1)
    ry = min(w * 0.30, -P.desc * 0.7)
    hook_down(k, w - V - w * 0.42, w, P.desc - P.ov, ry, P.ap_j, C * 0.2)


@g('eng')
def eng(k):
    P = k.P
    X, V = P.xh, k.V
    w = k.W(0.86)
    k.stem(0, 0, X)
    arch(k, 0, w, X + P.ov, min((w - V * 0.5) * 0.52, X * 0.6) * P.archr, ybot=X * 0.2)
    ry = min(w * 0.36, -P.desc * 0.6)
    hook_down(k, w - V - w * 0.40, w, P.desc - P.ov, ry, P.ap_j, X * 0.3)


@g('kgreenlandic')
def kgreenlandic(k):
    P = k.P
    X, V = P.xh, k.V
    w = k.W(0.80)
    k.stem(0, 0, X)
    arm_leg(k, w, X, X * 0.30)


@g('longs')
def longs(k):
    P = k.P
    X, V = P.xh, k.V
    A = P.asc + P.ov
    w = k.W(0.50, 1)
    rx = (w * 0.62 + V * 0.5)
    ry = min(rx * 1.05, (A - X) * 0.95)
    hook_up(k, 0, 2 * rx, A, ry, P.ap_f, 0)


@g('germandbls')
def germandbls(k):
    P = k.P
    X, V, H, o = P.xh, k.V, k.H, P.ov
    A = P.asc + o
    w = k.W(0.92)
    ym = X * 0.78
    wu = w * 0.84
    # stem and upper bowl (from the stem over to the right and back in to the waist)
    k.stem(0, 0, (ym + A) / 2)
    k.ring(0, ym - H / 2, wu, A)
    cx, cy = wu / 2, (ym - H / 2 + A) / 2
    k.sub([(-2000, -2000), (V + (cx - V) * 0.35, -2000), (V + (cx - V) * 0.35, cy), (-2000, cy)])
    # lower bowl, open at the lower left
    lx0 = V + (cx - V) * 0.35 - V * 0.2
    k.ring(lx0, -o, w, ym + H / 2)
    bcx, bcy = (lx0 + w) / 2, (ym + H / 2 - o) / 2
    k.sub([(-2000, bcy), (lx0 + V * 0.6, bcy), (lx0 + V * 0.6, 3000), (-2000, 3000)])
    k.term_cut(bcx, bcy, 'l', 'bot', P.ap_3, (w - lx0) / 2, (ym + H / 2 + o) / 2)


@g('AE')
def AE(k):
    P = k.P
    C, V, H = P.cap, k.V, k.H
    w = k.Wc(1.02, 3)
    xm = w * 0.46
    t = thin(k)
    hl = hw_of(k, V, xm, C)
    k.quad([(0, 0), (hl, 0), (xm + hl * 0.2, C), (xm + hl * 0.2 - hl, C)])
    k.stem(xm, 0, C)
    k.rect(xm - hl * 0.6, C - H, w, C)
    ym = C * 0.5 + H * 0.04
    k.rect(xm, ym - H / 2, w * 0.94, ym + H / 2)
    k.rect(xm, 0, w, H)
    yb = C * P.abar
    k.rect(hl * 0.5, yb, xm + 1, yb + H)
    k.keep([(0, 0), (w + 10, 0), (w + 10, C), (xm - hl * 0.8, C)])


def joined(k, a, b, overlap):
    pa = glyph_polys(k, a)
    pb = glyph_polys(k, b)
    (ax0, _), (ax1, _) = ext(pa)
    (bx0, _), (bx1, _) = ext(pb)
    k.add_polys(pa)
    k.add_polys(pb, dx=ax1 - bx0 - overlap)


@g('ae')
def ae(k):
    joined(k, 'a', 'e', k.V * 1.0)


@g('OE')
def OE(k):
    P = k.P
    C, V, H, o = P.cap, k.V, k.H, P.ov
    w = k.Wc(1.14, 3)
    xs = w * 0.48
    k.ring(0, -o, xs + V * 2.2, C + o)
    k.keep_box(-10, -100, xs + V * 0.5, C + 100)
    k.stem(xs, 0, C)
    k.rect(xs, C - H, w, C)
    ym = C * 0.5 + H * 0.04
    k.rect(xs, ym - H / 2, w * 0.94, ym + H / 2)
    k.rect(xs, 0, w, H)


@g('oe')
def oe(k):
    joined(k, 'o', 'e', k.V * 1.0)


@g('eth')
def eth(k):
    P = k.P
    X, V, H, o = P.xh, k.V, k.H, P.ov
    w = k.W(0.92)
    k.ring(0, -o, w, X + o)
    # a stem rising from the bowl's right side, bending left at the top, with a cross stroke
    top = P.asc
    k.quad([(w - V, X * 0.5), (w, X * 0.5), (w * 0.62, top), (w * 0.62 - V * 1.05, top)])
    k.keep_box(-10, -100, w + 10, top)
    yb = X + (top - X) * 0.5
    hd = V * 2.4
    k.quad([(w * 0.30, yb - V * 0.55), (w * 0.30 + V * 0.3, yb - V * 0.55 - V * 0.3), (w * 0.95, yb + V * 0.25 + 0), (w * 0.95 - V * 0.3, yb + V * 0.25 + V * 0.3)])


@g('rupee')
def rupee(k):
    P = k.P
    C, V, H = P.cap, k.V, k.H * 0.85
    w = k.Wc(0.62)
    k.rect(0, C - H, w, C)
    k.rect(0, C * 0.66 - H / 2, w, C * 0.66 + H / 2)
    # bowl on the right between the two bars
    k.ring(-w * 0.55, C * 0.38 - H / 2, w * 0.86, C, V, V, H, H)
    k.keep_box(w * 0.15, C * 0.38 - H / 2 - 5, w, C - H * 0.5)
    k.rect(0, C * 0.38 - H / 2, w * 0.30, C * 0.38 + H / 2)
    hd = hw_of(k, V, w * 0.6, C * 0.38)
    k.quad([(w * 0.10, C * 0.38 - H / 2 + 1), (w * 0.10 + hd, C * 0.38 - H / 2 + 1), (w * 0.82, 0), (w * 0.82 - hd, 0)])
