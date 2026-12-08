"""Pixel monospace builder: bitmaps from pixel_glyphs.py -> TrueType.

Cells are U units square; the cap height is seven cells (700), the x-height five (500), the descender two (-200),
and every glyph advances six cells (600), so the face sits on the same vertical metrics as every other original.
Accented letters are stacked from the base bitmap and a mark bitmap. Styles:
  square  each cell a square, adjacent cells merged into one outline (Regular)
  bold    cells widened to the right by `grow` of a cell (Bold)
  dot     each cell a round dot (LED / dot-matrix look)
"""
import math
import unicodedata

import numpy as np
import pyclipper
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.agl import UV2AGL

from tf.style import UPM, ASCENT, DESCENT
from tf.build import COVERAGE
from tf.geom import to_clip, from_clip, union, area, orient
from tf.draw import normalize
from .pixel_glyphs import R, MARKS, BELOW

U = 100
CELL = 6
ADV = CELL * U

MARK_OF = {0x300: 'grave', 0x301: 'acute', 0x302: 'circumflex', 0x303: 'tilde', 0x304: 'macron', 0x306: 'breve',
           0x307: 'dotaccent', 0x308: 'dieresis', 0x30A: 'ring', 0x30B: 'hungarumlaut', 0x30C: 'caron',
           0x327: 'cedilla', 0x328: 'ogonek', 0x326: 'commaaccent'}
COMMA_BELOW = {0x122, 0x123, 0x136, 0x137, 0x13B, 0x13C, 0x145, 0x146, 0x156, 0x157, 0x218, 0x219, 0x21A, 0x21B}
CARON_ALT = {0x10F, 0x13D, 0x13E, 0x165}
SPACING = {0xB4: 'acute', 0xA8: 'dieresis', 0xAF: 'macron', 0xB8: 'cedilla', 0x2C6: 'circumflex', 0x2DC: 'tilde',
           0x2C7: 'caron', 0x2D8: 'breve', 0x2D9: 'dotaccent', 0x2DA: 'ring', 0x2DB: 'ogonek', 0x2DD: 'hungarumlaut'}


def gname(cp):
    return UV2AGL.get(cp, 'uni%04X' % cp)


def cells_of(rows, row0=0):
    """(col, row) cells; row 0 = cap top. row0 shifts the rows."""
    out = []
    for r, line in enumerate(rows):
        for c, ch in enumerate(line):
            if ch == '#':
                out.append((c, r + row0))
    return out


def compose(cp):
    """Cells for a code point, or None."""
    ch = chr(cp)
    if ch in R:
        return cells_of(R[ch])
    if cp in SPACING:
        kind = SPACING[cp]
        if kind in MARKS:
            m = MARKS[kind]
            return cells_of(m, 1 - len(m))
        b = BELOW[kind]
        return cells_of(b, 7)
    dec = unicodedata.decomposition(ch).split()
    if not dec or dec[0].startswith('<'):
        return None
    base_cp = int(dec[0], 16)
    mark_cp = int(dec[1], 16) if len(dec) > 1 else None
    if mark_cp not in MARK_OF:
        return None
    base = chr(base_cp)
    kind = MARK_OF[mark_cp]
    if cp in COMMA_BELOW:
        kind = 'commaaccent'
    if base == 'i' and kind not in BELOW:
        base = 'ı'
    if base == 'j' and kind not in BELOW:
        base = 'ȷ'
    if base not in R:
        return None
    cells = cells_of(R[base])
    upper = unicodedata.category(base) == 'Lu'
    if cp in CARON_ALT:
        # apostrophe-style caron beside the ascender
        return cells + [(5, 0), (5, 1)] if base in 'dl' else cells + [(4, -1), (4, 0)] if base == 't' else cells + [(4, 0), (4, 1)]
    if kind in BELOW:
        m = BELOW[kind]
        if kind == 'ogonek':
            return cells + cells_of(m, 7)
        rows = cells_of(m, 7)
        return cells + rows
    m = MARKS[kind]
    # one empty row between the mark and the top of the letter
    top = min(r for c, r in cells)
    bottom_row = top - 2
    return cells + cells_of(m, bottom_row - len(m) + 1)


def cell_poly(c, r, style, grow):
    x0 = (c + 0.5) * U
    y1 = (7 - r) * U
    y0 = y1 - U
    if style == 'dot':
        cx, cy = x0 + U / 2, y0 + U / 2
        rr = U * 0.46
        return [np.array([(cx + rr * math.cos(2 * math.pi * i / 28), cy + rr * math.sin(2 * math.pi * i / 28)) for i in range(28)])]
    x1 = x0 + U + (grow * U if style == 'bold' else 0)
    return [np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], float)]


def outline(cells, style, grow):
    polys = []
    for c, r in cells:
        polys.extend(cell_poly(c, r, style, grow))
    if style == 'dot':
        return polys
    res = union([to_clip(orient(p, True)) for p in polys])
    out = normalize(res)
    # drop collinear points left by the union
    clean = []
    for p in out:
        keep = []
        n = len(p)
        for i in range(n):
            a, b, c = p[i - 1], p[i], p[(i + 1) % n]
            if abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1e-6:
                keep.append(b)
        if len(keep) >= 3:
            clean.append(np.array(keep))
    return clean


def tt_poly(polys, dot=False):
    pen = TTGlyphPen(None)
    for p in polys:
        # TrueType: outer contours clockwise
        q = orient(p, False) if area(p) > 0 else orient(p, True)
        if dot:
            q = orient(p, False)
        pts = [tuple(int(round(v)) for v in pt) for pt in q]
        pen.moveTo(pts[0])
        for pt in pts[1:]:
            pen.lineTo(pt)
        pen.closePath()
    return pen.glyph()


def build_pixel(fam, style_name, wclass, style, ttf, grow=0.42):
    cps = [cp for cp in COVERAGE if cp >= 0x20]
    extra = [0x2122, 0x2212, 0x20B9, 0x2026, 0x2039, 0x203A, 0x2022, 0x2018, 0x2019, 0x201A, 0x201C, 0x201D, 0x201E, 0x2013, 0x2014, 0x20AC, 0xBC, 0xBD, 0xBE, 0xB9, 0xB2, 0xB3]
    for e in extra:
        if e not in cps:
            cps.append(e)
    glyphs = {}
    metrics = {}
    cmap = {}
    order = ['.notdef', 'space']
    nd = TTGlyphPen(None)
    for (x0, y0, x1, y1, rev) in ((100, 0, 500, 700, False), (160, 60, 440, 640, True)):
        pts = [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]
        if rev:
            pts = pts[::-1]
        nd.moveTo(pts[0])
        for p in pts[1:]:
            nd.lineTo(p)
        nd.closePath()
    glyphs['.notdef'] = nd.glyph()
    metrics['.notdef'] = (ADV, 100)
    glyphs['space'] = TTGlyphPen(None).glyph()
    metrics['space'] = (ADV, 0)
    cmap[0x20] = 'space'
    cmap[0xA0] = 'space'
    missing = []
    for cp in cps:
        if cp in (0x20, 0xA0):
            continue
        if cp == 0xAD:
            cmap[cp] = 'hyphen'
            continue
        cells = compose(cp)
        if cells is None:
            missing.append(cp)
            continue
        name = gname(cp)
        polys = outline(cells, style, grow)
        g = tt_poly(polys, style == 'dot')
        glyphs[name] = g
        xs = [p[:, 0].min() for p in polys] if polys else [0]
        metrics[name] = (ADV, int(round(min(xs))))
        cmap[cp] = name
        order.append(name)
    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    glyf = fb.font['glyf']
    hm = {}
    for n in order:
        g = glyf[n]
        g.recalcBounds(glyf)
        hm[n] = (metrics[n][0], getattr(g, 'xMin', 0) if g.numberOfContours else 0)
    fb.setupHorizontalMetrics(hm)
    fb.setupHorizontalHeader(ascent=ASCENT, descent=DESCENT, lineGap=0)
    family = fam['name']
    ps = (family + '-' + style_name).replace(' ', '')
    fb.setupNameTable({
        'copyright': '© 2026 JustEdit. All rights reserved.',
        'familyName': family, 'styleName': style_name,
        'uniqueFontIdentifier': '1.000;%s;JustEdit' % ps, 'fullName': family + ' ' + style_name,
        'version': 'Version 1.000', 'psName': ps, 'manufacturer': 'JustEdit',
        'designer': 'JustEdit typefoundry (pixel grid, drawn by hand)', 'description': fam.get('description', ''),
        'licenseDescription': 'Bundled for use within JustEdit designs and exports. All rights reserved pending the owner’s licence decision. See LICENSE.',
    })
    bold = style_name == 'Bold'
    fs = (1 << 7) | ((1 << 5) if bold else (1 << 6))
    fb.setupOS2(version=4, usWeightClass=wclass, usWidthClass=5, fsType=0, achVendID='LOCE',
                sTypoAscender=ASCENT, sTypoDescender=DESCENT, sTypoLineGap=0, usWinAscent=1050, usWinDescent=350,
                sxHeight=500, sCapHeight=700, fsSelection=fs, ulUnicodeRange1=(1 << 0) | (1 << 1) | (1 << 2),
                ulCodePageRange1=(1 << 0) | (1 << 1))
    fb.setupPost(isFixedPitch=1, underlinePosition=-120, underlineThickness=U)
    fb.font['head'].macStyle = 1 if bold else 0
    fb.save(ttf)
    return {'glyphs': len(order), 'pairs': 0, 'missing': missing}
