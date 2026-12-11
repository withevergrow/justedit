"""Turn a Style into a complete TrueType font (glyphs, spacing, kerning, composites, tables)."""
import io
import math
import unicodedata
import numpy as np
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.cu2qu import curve_to_quadratic
from fontTools.pens.reverseContourPen import ReverseContourPen
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.agl import UV2AGL

from .style import Style, UPM, ASCENT, DESCENT
from .draw import G
from .geom import fit_contour, cubic_extrema_split
from .spacing import Spacer, profile
from .glyphs_basic import REG
from . import glyphs_more  # noqa: F401  (registers the rest)
from .glyphs_more import SPACING_ACCENTS

VERSION = '1.000'

MARKS = {0x300: 'grave', 0x301: 'acute', 0x302: 'circumflex', 0x303: 'tilde', 0x304: 'macron', 0x306: 'breve',
         0x307: 'dotaccent', 0x308: 'dieresis', 0x30A: 'ring', 0x30B: 'hungarumlaut', 0x30C: 'caron',
         0x327: 'cedilla', 0x328: 'ogonek', 0x326: 'commaaccent'}
BELOW = {'cedilla', 'ogonek', 'commaaccent'}
COMMA_BELOW = {0x122, 0x136, 0x137, 0x13B, 0x13C, 0x145, 0x146, 0x156, 0x157}
CARON_ALT = {0x10F, 0x13D, 0x13E, 0x165}

COVERAGE = (list(range(0x20, 0x7F)) + list(range(0xA0, 0x100)) + list(range(0x100, 0x180)) +
            [0x218, 0x219, 0x21A, 0x21B, 0x237, 0x2C6, 0x2C7, 0x2D8, 0x2D9, 0x2DA, 0x2DB, 0x2DC, 0x2DD,
             0x2013, 0x2014, 0x2018, 0x2019, 0x201A, 0x201C, 0x201D, 0x201E, 0x2022, 0x2026, 0x2039, 0x203A,
             0x2044, 0x20AC, 0x20B9, 0x2122, 0x2212])

KERN_LETTERS = [chr(c) for c in range(0x41, 0x5B)] + [chr(c) for c in range(0x61, 0x7B)]
KERN_EXTRA = ['period', 'comma', 'colon', 'semicolon', 'hyphen', 'quoteright', 'quotedblright', 'quotesingle', 'quotedbl',
              'quoteleft', 'quotedblleft', 'guillemotleft', 'guillemotright', 'parenleft', 'parenright', 'slash', 'ampersand',
              'AE', 'OE', 'oe', 'ae', 'germandbls', 'Oslash', 'oslash', 'Eth', 'Thorn', 'thorn', 'eth']


def gname(cp):
    return UV2AGL.get(cp, 'uni%04X' % cp)


NAME_OF = {}
for _n, (_fn, _u, _c) in REG.items():
    if _u is not None:
        NAME_OF[_u] = _n


class Drawn:
    __slots__ = ('name', 'polys', 'case', 'anchors', 'adv', 'lsb', 'rsb', 'mark', 'comp', 'shift', 'recentre', 'wused')

    def __init__(self, name):
        self.name = name
        self.polys = []
        self.anchors = {}
        self.adv = 0
        self.mark = False
        self.comp = None
        self.shift = 0.0


def _mono_fit(polys, P, g):
    """Narrow a letter that is too wide for the monospaced cell (M, W, m, w, @ ...), keeping stems upright."""
    allx = np.vstack(polys)[:, 0]
    x0, x1 = allx.min(), allx.max()
    room = P.mono * 0.86
    if x1 - x0 <= room:
        return polys
    s = room / (x1 - x0)
    out = [np.column_stack([x0 + (p[:, 0] - x0) * s, p[:, 1]]) for p in polys]
    for k, v in list(g.anchors.items()):
        if k != 'topy' and isinstance(v, (int, float)):
            g.anchors[k] = x0 + (v - x0) * s
    return out


ALT_BASES = [chr(c) for c in range(0x41, 0x5B)] + [chr(c) for c in range(0x61, 0x7B)]


def draw_all(P, boxw=None, only=None):
    """Every glyph (or only those named) as clean polygons. boxw: body widths to draw to, by glyph name, in place of
    the style's own formulas."""
    out = {}
    jobs = [(name, name, v) for name, v in REG.items()]
    if P.alts:
        # a second drawing of every letter under its own seed (wobble, drips): cycled by calt
        jobs += [(n + '.alt', n, REG[n]) for n in ALT_BASES if n in REG]
    for name, base, (fn, uni, case) in jobs:
        if only is not None and name not in only:
            continue
        g = G(P, base, case, boxw, seed_name=name)
        fn(g)
        d = Drawn(name)
        d.case = case
        d.mark = case == 'mark'
        d.comp = getattr(g, 'composite_of', None)
        if d.comp is None:
            polys = g.render()
            if getattr(g, 'rotate180', False) and polys:
                allp = np.vstack(polys)
                c = (allp.min(0) + allp.max(0)) / 2
                polys = [2 * c - p for p in polys]
            if P.mono and polys and not d.mark:
                polys = _mono_fit(polys, P, g)
            if P.fx and polys:
                from .effects import apply as fx_apply
                polys = fx_apply(polys, P, name, P.fx, is_mark=d.mark)
            d.polys = polys
        d.anchors = dict(g.anchors)
        d.adv = g.adv
        d.wused = g.wused
        d.recentre = getattr(g, 'recentre', False)
        out[name] = d
    return out


# letters drawn to another letter's width
FOLLOWS = {'Q': 'O', 'Oslash': 'O', 'oslash': 'o', 'eth': 'o', 'Eth': 'D', 'Dcroat': 'D', 'dcroat': 'd', 'thorn': 'p', 'Hbar': 'H',
           'hbar': 'h', 'Tbar': 'T', 'tbar': 't', 'Lslash': 'L', 'eng': 'n', 'kgreenlandic': 'k', 'mu': 'u', 'backslash': 'slash', 'minus': 'plus',
           'greater': 'less', 'guilsinglright': 'guilsinglleft', 'guillemotright': 'guillemotleft', 'parenright': 'parenleft', 'bracketright': 'bracketleft', 'braceright': 'braceleft'}


class Lock:
    """The metrics of a face that is already out. Saved designs and templates were laid out with them, so a redrawn
    letter keeps its advance width and its kerning; only the ink inside changes."""

    def __init__(self, path):
        from fontTools.ttLib import TTFont
        with open(path, 'rb') as fh:
            f = TTFont(io.BytesIO(fh.read()))       # the file itself may be about to be replaced
        self.adv = {n: a for n, (a, _) in f['hmtx'].metrics.items()}
        self.heights = {'sxHeight': f['OS/2'].sxHeight, 'sCapHeight': f['OS/2'].sCapHeight}
        self.underline = f['post'].underlineThickness
        self.tables = {t: f[t] for t in ('GPOS', 'GSUB') if t in f}
        for t in self.tables.values():
            t.ensureDecompiled(recurse=True)
        g = f['glyf']
        self.box = {n: (g[n].xMin, g[n].xMax) for n in f.getGlyphOrder() if g[n].numberOfContours}
        self.slack = {}          # glyph: how many units the new drawing is narrower (+) or wider (-) than its slot

    def refit(self, P, D):
        """Body widths for the letters whose new drawing is too wide or too narrow for the slot they have to keep."""
        out = {}
        for n, d in D.items():
            if n == 'one' or d.comp is not None or d.mark or not d.polys or d.wused is None or n not in self.adv:
                continue
            gap = self.adv[n] - d.adv
            if P.mono:
                allx = np.vstack(d.polys)[:, 0]
                gap = min(0.0, P.mono * 0.90 - (allx.max() - allx.min()))
            if abs(gap) > 10:
                out[n] = max(d.wused * 0.6, min(d.wused * 1.4, d.wused + gap * (0.92 if gap < 0 else 0.8)))
        return out

    def apply(self, D):
        for n, d in D.items():
            if n not in self.adv or d.comp is not None or d.mark:
                continue
            gap = self.adv[n] - d.adv
            self.slack[n] = gap
            if d.polys and gap:
                d.polys = [p + np.array([gap / 2, 0.0]) for p in d.polys]
                d.anchors = {k: (v + gap / 2 if k != 'topy' else v) for k, v in d.anchors.items()}
                d.lsb += gap / 2
                d.rsb += gap / 2
            d.adv = self.adv[n]


def space_all(P, D):
    sp = Spacer(P)
    digits = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
    for d in D.values():
        if d.comp is not None:
            continue
        if d.name == 'space':
            continue
        if not d.polys:
            d.adv = d.adv or 0
            continue
        allx = np.vstack(d.polys)[:, 0]
        xmin, xmax = allx.min(), allx.max()
        if d.mark:
            d.shift = 0.0
            d.adv = 0
            continue
        lsb, rsb = sp.sidebearings(d.polys, d.case, d.name)
        xmin, xmax = sp.last_extent
        if d.recentre:
            m = (lsb + rsb) / 2
            lsb = rsb = m
        d.lsb, d.rsb = lsb, rsb
        d.shift = lsb - xmin
        d.adv = lsb + (xmax - xmin) + rsb
    # tabular figures
    widths = [np.ptp(np.vstack(D[n].polys)[:, 0]) for n in digits]
    fsb = sp.sb_uc * 0.62
    fadv = max(widths) + 2 * fsb
    for n in digits:
        d = D[n]
        allx = np.vstack(d.polys)[:, 0]
        xmin, xmax = allx.min(), allx.max()
        d.shift = (fadv - (xmax - xmin)) / 2 - xmin
        d.adv = fadv
        d.lsb = d.rsb = (fadv - (xmax - xmin)) / 2
    if P.mono:
        for d in D.values():
            if d.comp is not None or d.mark:
                continue
            if not d.polys:
                if d.adv:
                    d.adv = P.mono
                continue
            allx = np.vstack(d.polys)[:, 0]
            xmin, xmax = allx.min(), allx.max()
            d.shift = (P.mono - (xmax - xmin)) / 2 - xmin
            d.adv = P.mono
            d.lsb = d.rsb = (P.mono - (xmax - xmin)) / 2
    for d in D.values():
        if d.shift:
            d.polys = [p + np.array([d.shift, 0.0]) for p in d.polys]
            d.anchors = {k: (v + d.shift if k not in ('topy',) else v) for k, v in d.anchors.items()}
        if d.polys and not d.mark:
            allx = np.vstack(d.polys)
            d.anchors.setdefault('top', (allx[:, 0].min() + allx[:, 0].max()) / 2)
            d.anchors.setdefault('cedilla', (allx[:, 0].min() + allx[:, 0].max()) / 2)
            d.anchors.setdefault('bottom', (allx[:, 0].min() + allx[:, 0].max()) / 2)
            d.anchors.setdefault('ogonek', allx[:, 0].max() - P.st * 0.45)
            d.anchors.setdefault('caron', allx[:, 0].max() + P.st * 0.5)
    D['space'].adv = D['space'].adv
    return sp


def composites(P, D):
    """Returns dict glyphName -> (list of (component, dx, dy, scale or None), advance, base_for_kerning, cp)."""
    comps = {}
    X, C = P.xh, P.cap
    for cp in COVERAGE:
        if cp in NAME_OF:
            continue
        ch = chr(cp)
        name = gname(cp)
        if cp == 0xA0:
            comps[name] = ([], D['space'].adv, 'space', cp)
            continue
        if cp == 0xAD:
            continue  # mapped to hyphen in cmap
        if cp in SPACING_ACCENTS:
            kind = SPACING_ACCENTS[cp]
            m = D[kind + 'comb']
            ext = np.vstack(m.polys)[:, 0]
            w = ext.max() - ext.min()
            sb = D['period'].lsb * 0.9
            adv = w + 2 * sb
            comps[name] = ([(kind + 'comb', sb - ext.min(), 0, None)], adv, None, cp)
            continue
        dec = unicodedata.decomposition(ch).split()
        if not dec:
            continue
        if dec[0].startswith('<'):
            tag = dec[0]
            parts = [int(x, 16) for x in dec[1:]]
            if cp in (0x132, 0x133):  # IJ ij
                a, b = NAME_OF[parts[0]], ('dotlessj' if cp == 0x133 else NAME_OF[parts[1]])
                a = 'i' if cp == 0x133 else a
                bj = 'j' if cp == 0x133 else b
                comps[name] = ([(a, 0, 0, None), (bj, D[a].adv - D[bj].lsb * 0.4, 0, None)], D[a].adv + D[bj].adv - D[bj].lsb * 0.4, a, cp)
            elif cp in (0x13F, 0x140):  # L middle dot
                base = 'L' if cp == 0x13F else 'l'
                dot = D['periodcentered']
                if cp == 0x13F:
                    dx = D['L'].adv * 0.48 - dot.adv / 2
                    comps[name] = ([(base, 0, 0, None), ('periodcentered', dx, P.cap * 0.42 - P.xh * 0.52, None)], D['L'].adv, 'L', cp)
                else:
                    comps[name] = ([(base, 0, 0, None), ('periodcentered', D['l'].adv - dot.lsb * 0.5, 0, None)], D['l'].adv + dot.adv - dot.lsb * 0.5, 'l', cp)
            elif cp == 0x149:
                comps[name] = ([('quoteright', 0, 0, None), ('n', D['quoteright'].adv - D['n'].lsb * 0.5, 0, None)], D['quoteright'].adv + D['n'].adv - D['n'].lsb * 0.5, 'n', cp)
            elif tag == '<super>':
                src = NAME_OF[parts[0]]
                s = 0.6
                d = D[src]
                comps[name] = ([(src, d.adv * 0.08, C * 0.42, s)], d.adv * s + d.adv * 0.16, None, cp)
            elif tag == '<fraction>':
                a, b = NAME_OF[parts[0]], NAME_OF[parts[2]]
                s = 0.56
                da, db = D[a], D[b]
                fr = D['fraction']
                w1 = da.adv * s
                x = 0
                lst = [(a, x, C * 0.44, s)]
                x += w1 - fr.lsb * 0.3
                lst.append(('fraction', x, 0, None))
                x += fr.adv - fr.rsb * 0.3
                lst.append((b, x, 0, s))
                comps[name] = (lst, x + db.adv * s, None, cp)
            continue
        base_cp = int(dec[0], 16)
        mark_cp = int(dec[1], 16) if len(dec) > 1 else None
        if mark_cp not in MARKS or base_cp not in NAME_OF:
            continue
        base = NAME_OF[base_cp]
        kind = MARKS[mark_cp]
        upper = unicodedata.category(chr(base_cp)) == 'Lu'
        if cp in COMMA_BELOW:
            kind = 'commaturned' if cp == 0x123 else 'commaaccent'
        if cp in CARON_ALT:
            kind = 'caronalt'
        if base == 'i' and kind not in BELOW:
            base = 'dotlessi'
        if base == 'j' and kind not in BELOW:
            base = 'dotlessj'
        b = D[base]
        mark = kind + 'comb' + ('.case' if upper and kind not in BELOW else '')
        if kind in BELOW:
            key = {'cedilla': 'cedilla', 'ogonek': 'ogonek', 'commaaccent': 'cedilla'}[kind]
            dx = b.anchors.get(key)
            if kind == 'commaaccent':
                dx = b.anchors.get('bottom')
            dy = 0
        elif kind == 'caronalt':
            dx = b.anchors.get('caron')
            dy = 0
            if base == 't':
                dy = -(P.asc - P.xh) * 0.25
        else:
            dx = b.anchors.get('top')
            dy = (b.anchors['topy'] - X) if ('topy' in b.anchors and not upper) else 0
        comps[name] = ([(base, 0, 0, None), (mark, dx, dy, None)], b.adv, base, cp)
    return comps


def kerning(P, D, comps, sp):
    names = [n for n in KERN_LETTERS + KERN_EXTRA if n in D and D[n].polys]
    rows = {}
    for n in names:
        d = D[n]
        lw, rw = sp.side_rows(d.polys, d.adv, 0)
        rows[n] = {'lw': lw, 'rw': rw, 'lsb': d.lsb, 'rsb': d.rsb}
    punct = set(KERN_EXTRA[:14])
    pairs = {}
    for a in names:
        for b in names:
            if a in punct and b in punct:
                continue
            if not P.kern:
                continue
            k = sp.kern(rows[a], rows[b]) * P.kern
            k = int(round(k / 5.0) * 5)
            if abs(k) >= 15:
                pairs[(a, b)] = k
    # classes: each kerned base glyph plus the composites built on it
    members = {n: [n] for n in names}
    for cname, (lst, adv, kbase, cp) in comps.items():
        if kbase in members and cname not in members[kbase]:
            members[kbase].append(cname)
    for n in list(members):
        if n + '.alt' in D:
            members[n].append(n + '.alt')
    for extra, base in (('dotlessi', 'i'), ('dotlessj', 'j'), ('quoteleft', None)):
        if base and extra in D and extra not in members.get(base, []):
            members[base].append(extra)
    return pairs, members


def fea_for(pairs, members):
    lines = ['languagesystem DFLT dflt;', 'languagesystem latn dflt;']
    used_l = sorted(set(a for a, b in pairs))
    used_r = sorted(set(b for a, b in pairs))
    for n in used_l:
        lines.append('@kL_%s = [%s];' % (n, ' '.join(members[n])))
    for n in used_r:
        lines.append('@kR_%s = [%s];' % (n, ' '.join(members[n])))
    lines.append('feature kern {')
    for (a, b), k in sorted(pairs.items()):
        lines.append('  pos @kL_%s @kR_%s %d;' % (a, b, k))
    lines.append('} kern;')
    alts = [n for n in ALT_BASES if any(n + '.alt' in m for m in members.values())]
    if alts:
        # every second letter of a run takes its alternate drawing, so doubled letters never match
        lines.append('@caltBase = [%s];' % ' '.join(alts))
        lines.append('@caltAlt = [%s];' % ' '.join(n + '.alt' for n in alts))
        lines.append('feature calt {')
        lines.append("  sub @caltBase @caltBase' by @caltAlt;")
        lines.append('} calt;')
    return '\n'.join(lines)


def shear(polys, P):
    if not P.slant:
        return polys
    t = math.tan(math.radians(P.slant))
    ax = P.xh / 2
    return [np.column_stack([p[:, 0] + (p[:, 1] - ax) * t, p[:, 1]]) for p in polys]


_GRID = np.array([(x, y) for x in (-1, 0, 1) for y in (-1, 0, 1)], float)


def _bearing(v):
    return np.degrees(np.arctan2(v[..., 1], v[..., 0]))


def _apart(a, b):
    return (a - b + 180.0) % 360.0 - 180.0


def _quads(segs, qerr):
    """A contour of lines and cubics as quadratic splines on whole units: a list of [off-curve points, end point],
    the first starting where the last one ends.

    Rounding each point by itself would turn the outline by a degree or two at every joint, which shows in big type
    as a faint corner. So the points either side of a smooth joint are rounded together, to whichever whole units
    keep it smooth."""
    run = []                                       # off-curve points, end point, tangent at the start and at the end
    here = np.round(segs[0][1])
    for s in segs:
        to = np.round(s[-1])
        if np.array_equal(to, here):
            continue                               # rounds away to nothing
        if s[0] == 'L':
            run.append([[], to, to - here, to - here])
        else:
            p0, c1, c2, p3 = s[1:]
            t0 = c1 - p0 if np.linalg.norm(c1 - p0) > 1e-6 else c2 - p0
            t3 = p3 - c2 if np.linalg.norm(p3 - c2) > 1e-6 else p3 - c1
            size = np.linalg.norm(to - here)
            if size < 3:
                run.append([[], to, t0, t3])       # too small for a curve to show on whole units
                here = to
                continue
            cubic = [here, c1 + here - p0, c2 + to - p3, to]
            try:
                q = curve_to_quadratic([tuple(map(float, v)) for v in cubic], qerr)
            except Exception:
                q = [here, (c1 + c2) / 2, to]
            run.append([[np.array(v, float) for v in q[1:-1]], to, t0, t3])
        here = to
    n = len(run)
    if n < 2:
        return run
    set_ = set()                                   # the off-curve points that have been settled: (piece, index)
    joints = []
    for k in range(n):
        a, b = run[k - 1], run[k]
        if any(r[0] and np.linalg.norm(r[1] - run[q - 1][1]) < 14 for q, r in ((k - 1, a), (k, b))):
            continue                               # no room to turn anything
        ta, tb = _bearing(np.asarray(a[3], float)), _bearing(np.asarray(b[2], float))
        if abs(_apart(ta, tb)) < 6.0 and (a[0] or b[0]):
            line = [r[1] - (run[q - 1][1]) for q, r in ((k - 1, a), (k, b)) if not r[0]]
            want = _bearing(line[0]) if line else ta + _apart(tb, ta) / 2
            level = min(abs(_apart(want, v)) for v in (0.0, 90.0, 180.0, 270.0)) < 0.5
            joints.append((0 if level else 1, k, want, level))
    for _, k, want, level in sorted(joints, key=lambda q: q[:2]):
        a, b, p = run[k - 1], run[k], run[k - 1][1]
        ends = [(r, q, len(r[0]) - 1 if r is a else 0) for r, q in ((a, (k - 1) % n), (b, k)) if r[0]]
        if level:
            ax = 0 if abs(_apart(want, 90.0)) < 1 or abs(_apart(want, 270.0)) < 1 else 1
            for r, q, i in ends:
                if (q, i) not in set_:
                    r[0][i] = np.round(r[0][i])
                    r[0][i][ax] = p[ax]
                    set_.add((q, i))
            continue
        opts = []
        for r, q, i in ends:
            v = r[0][i]
            c = v[None, :] if (q, i) in set_ else np.round(v)[None, :] + _GRID
            d = (p - c) if r is a else (c - p)
            opts.append((c, _apart(_bearing(d), want), ((c - v) ** 2).sum(1)))
        if len(opts) == 1:
            c, e, m = opts[0]
            best = (int(np.argmin(e ** 2 * 4 + m * 0.5)),)
        else:
            (c0, e0, m0), (c1, e1, m1) = opts
            cost = (e0[:, None] - e1[None, :]) ** 2 * 6 + e0[:, None] ** 2 + e1[None, :] ** 2 + (m0[:, None] + m1[None, :]) * 0.5
            best = np.unravel_index(int(np.argmin(cost)), cost.shape)
        for (r, q, i), (c, _e, _m), w in zip(ends, opts, best):
            r[0][i] = c[w]
            set_.add((q, i))
    for r in run:
        r[0] = [np.round(v) for v in r[0]]
    return run


def tt_glyph(polys, err=0.55, qerr=0.3):
    pen = TTGlyphPen(None)
    rp = ReverseContourPen(pen)
    for poly in polys:
        segs = fit_contour(poly, err=err)
        out = []
        for s in segs:
            out.extend(cubic_extrema_split(s) if s[0] == 'C' else [s])
        run = _quads(out, qerr) if out else []
        if len(run) < 2:
            continue
        rp.moveTo(tuple(int(v) for v in run[-1][1]))
        for off, to, _t0, _t3 in run:
            pts = [tuple(int(v) for v in q) for q in off + [to]]
            if off:
                rp.qCurveTo(*pts)
            else:
                rp.lineTo(pts[0])
        rp.closePath()
    return pen.glyph()


def build_font(fam, weight, params, outpath_ttf, inst=None, lock=None):
    """fam: dict with name, slug etc. weight: 'Regular' or 'Bold' (or any style name with inst =
    {'wclass': 100..900, 'italic': bool} for the display families). lock: path of the font already shipped, whose
    advance widths and kerning are kept."""
    P = Style(**params)
    lock = Lock(lock) if lock else None
    D = draw_all(P, params.get('boxw'))
    sp = space_all(P, D)
    if lock:
        for _ in range(2):
            boxw = lock.refit(P, D)
            if not boxw:
                break
            names = set(boxw) | {n for n, of in FOLLOWS.items() if of in boxw}
            boxw = dict(params.get('boxw') or {}, **boxw)
            D.update(draw_all(P, boxw, names))
            sp = space_all(P, D)
            params = dict(params, boxw=boxw)
        lock.apply(D)
    comps = composites(P, D)
    if lock:
        pairs, members = {}, {}
    else:
        pairs, members = kerning(P, D, comps, sp)

    order = ['.notdef'] + [n for n in D.keys() if n not in ('.notdef',)] + list(comps.keys())
    cmap = {}
    for n, (fn, uni, case) in REG.items():
        if uni is not None and uni in COVERAGE:
            cmap[uni] = n
    for n, (lst, adv, kb, cp) in comps.items():
        cmap[cp] = n
    cmap[0xAD] = 'hyphen'

    t = math.tan(math.radians(P.slant)) if P.slant else 0.0
    glyphs = {}
    metrics = {}
    # .notdef: a simple box
    nd = TTGlyphPen(None)
    w = 500
    for (x0, y0, x1, y1, rev) in ((60, 0, w - 60, P.cap, False), (60 + 50, 50, w - 110, P.cap - 50, True)):
        pts = [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]
        if rev:
            pts = pts[::-1]
        nd.moveTo(pts[0])
        for p in pts[1:]:
            nd.lineTo(p)
        nd.closePath()
    glyphs['.notdef'] = nd.glyph()
    metrics['.notdef'] = (w, 60)
    for n, d in D.items():
        if d.comp is not None:
            continue
        polys = shear(d.polys, P)
        g = tt_glyph(polys)
        glyphs[n] = g
        xmin = int(round(min(p[:, 0].min() for p in polys))) if polys else 0
        metrics[n] = (int(round(d.adv)), xmin)
    # simple composites from REG (ordfeminine etc.)
    for n, d in D.items():
        if d.comp is None:
            continue
        lst = []
        adv = 0
        for (src, s, dx, dy) in d.comp:
            sd = D[src]
            if src == 'underscore_ord':
                lst.append((src, D['a'].lsb * 0.6, 0, None))
            else:
                lst.append((src, sd.adv * 0.04, P.cap * 0.38, s))
                adv = max(adv, sd.adv * s + sd.adv * 0.1)
        comps[n] = (lst, adv, None, REG[n][1])
        cmap[REG[n][1]] = n
    for n, (lst, adv, kb, cp) in comps.items():
        pen = TTGlyphPen(glyphs)
        if not lst:
            glyphs[n] = pen.glyph()
            metrics[n] = (int(round(adv)), 0)
            continue
        for (src, dx, dy, s) in lst:
            dx2 = dx + dy * t
            if s is None:
                pen.addComponent(src, (1, 0, 0, 1, int(round(dx2)), int(round(dy))))
            else:
                # scaled component: keep it slanted consistently by compensating the shear of the offset
                a = P.xh / 2
                pen.addComponent(src, (s, 0, 0, s, int(round(dx + (dy - a * (1 - s)) * t)), int(round(dy))))
        g = pen.glyph()
        glyphs[n] = g
        metrics[n] = (int(round(adv)), 0)
    # rotated punctuation (composites with 180 degree rotation)
    rot = {'exclamdown': ('exclam', 0xA1, P.xh), 'questiondown': ('question', 0xBF, P.xh),
           'quoteleft': ('quoteright', 0x2018, None), 'quotedblleft': ('quotedblright', 0x201C, None)}
    for n, (src, cp, top) in rot.items():
        d = D[src]
        ys = np.vstack(d.polys)[:, 1]
        xs = np.vstack(shear(d.polys, P))[:, 0]
        if top is None:
            dy = ys.min() + ys.max()
        else:
            dy = top + ys.min() + 0
        dx = d.adv
        pen = TTGlyphPen(glyphs)
        pen.addComponent(src, (-1, 0, 0, -1, int(round(dx + (dy - P.xh) * t)), int(round(dy))))
        glyphs[n] = pen.glyph()
        metrics[n] = (int(round(d.adv)), 0)
        cmap[cp] = n
        order.append(n)
    order = list(dict.fromkeys(order))
    order = [n for n in order if n in glyphs]

    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    glyf = fb.font['glyf']
    if lock:
        for n in order:
            if n in lock.adv:
                metrics[n] = (lock.adv[n], metrics[n][1])
    hm = {}
    for n in order:
        adv = metrics[n][0]
        g = glyf[n]
        g.recalcBounds(glyf)
        lsb = getattr(g, 'xMin', 0) if g.numberOfContours != 0 else 0
        hm[n] = (max(0, adv), lsb)
    fb.setupHorizontalMetrics(hm)
    fb.setupHorizontalHeader(ascent=ASCENT, descent=DESCENT, lineGap=0)
    family = fam['name']
    style = weight
    psname = (family.replace(' ', '') + '-' + style.replace(' ', ''))
    extra_names = {}
    if style not in ('Regular', 'Bold', 'Italic', 'Bold Italic'):
        # non-RIBBI style: legacy family carries the style, typographic names keep the real family
        extra_names = {'typographicFamily': family, 'typographicSubfamily': style}
        family_legacy = family + ' ' + style.replace(' Italic', '')
        style_legacy = 'Italic' if style.endswith('Italic') else 'Regular'
    else:
        family_legacy, style_legacy = family, style
    fb.setupNameTable(dict({
        'familyName': family_legacy,
        'styleName': style_legacy,
    }, **extra_names, **{k: v for k, v in {
        'copyright': '© 2026 JustEdit. All rights reserved.',
        'uniqueFontIdentifier': '%s;%s;JustEdit' % (VERSION, psname),
        'fullName': family + ' ' + style,
        'version': 'Version ' + VERSION,
        'psName': psname,
        'manufacturer': 'JustEdit',
        'designer': 'JustEdit typefoundry (parametric)',
        'description': fam.get('description', ''),
        'licenseDescription': 'Bundled for use within JustEdit designs and exports. All rights reserved pending the owner’s licence decision. See LICENSE.',
    }.items()}))
    bold = style in ('Bold', 'Bold Italic') or (inst or {}).get('wclass') == 700
    italic = bool((inst or {}).get('italic'))
    wclass = (inst or {}).get('wclass') or (700 if bold else 400)
    fs = 0
    if bold:
        fs |= (1 << 5)
    if italic:
        fs |= 1
    if not fs:
        fs = (1 << 6)
    fs |= (1 << 7)  # USE_TYPO_METRICS
    fb.setupOS2(
        version=4, usWeightClass=wclass, usWidthClass=5,
        fsType=0, achVendID='LOCE',
        sTypoAscender=ASCENT, sTypoDescender=DESCENT, sTypoLineGap=0,
        usWinAscent=1050, usWinDescent=350,
        sxHeight=int(P.xh), sCapHeight=int(P.cap), fsSelection=fs,
        ulUnicodeRange1=(1 << 0) | (1 << 1) | (1 << 2), ulCodePageRange1=(1 << 0) | (1 << 1),
    )
    fb.setupPost(italicAngle=-float(P.slant), underlinePosition=-120, underlineThickness=int(max(40, P.st * 0.55)))
    fb.font['head'].fontRevision = float(VERSION)
    fb.font['head'].macStyle = (1 if bold else 0) | (2 if italic else 0)
    if lock:
        for k, v in lock.heights.items():
            setattr(fb.font['OS/2'], k, v)
        fb.font['post'].underlineThickness = lock.underline
        for tag, table in lock.tables.items():
            fb.font[tag] = table
    else:
        addOpenTypeFeaturesFromString(fb.font, fea_for(pairs, members))
    fb.font['OS/2'].usMaxContext = 2
    fb.save(outpath_ttf)
    return {'pairs': len(pairs), 'glyphs': len(order), 'kern': pairs, 'P': P, 'slack': lock.slack if lock else {}}
