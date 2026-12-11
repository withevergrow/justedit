"""Look every letter of every original over for the faults that show at poster size.

  py tools/typefoundry/check.py [face ...] [--dir DIR] [--only slug,slug] [--json OUT] [--sheet OUT.png] [-v]

Faces: .ttf, .woff or .woff2 files; with none named, every woff2 under assets/fonts/originals (or every font in DIR).
Each letter, figure and common sign is rendered at 400 px, and its outline is read as well:

  speck      a stray blot of ink or a pinhole, smaller than any dot or counter
  sliver     a hair of white inside the ink, or a thread of ink sticking out of it (2 px or less)
  closed     a counter that has filled in (the bowl of a 4, the two of an 8 ...)
  hole       a hole where the letter should have none
  step       a tiny ledge, nick or spike in an edge that should be smooth (under 10 units)
  ragged     an edge that zigzags
  crossed    an outline that crosses itself, or two that overlap
  missing    a letter the family should have, with no ink

The exit code is 1 when anything is found. ALLOW lists what a family does on purpose.
"""
import argparse
import io
import json
import math
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import pyclipper
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
ORIGINALS = os.path.join(ROOT, 'assets', 'fonts', 'originals')

PX = 400
SHOWS = 1000 / PX * 0.8         # units: a ledge under four fifths of a pixel does not show
CHARS = ([chr(c) for c in range(0x21, 0x7F)] + list('¡¢£¤¥§©ª®«»°±¶·º¿×÷ß€₹™–—‘’‚“”„•…‹›ÆæŒœØøÐðÞþĐđŁłĦħŦŧŊŋıµÀÉÎÑÖÅÇàéîñöåçąşčğőÿžŞŽ'))

# how many holes a letter has: (least, most)
HOLES = dict([(c, (0, 0)) for c in 'CEFGHIJKLMNSTUVWXYZcfhijklmnrstuvwxyz12357!?.,:;-/\\|()[]{}<>+=_"\'~^*¡¿–—•…«»‹›'])
HOLES.update({'A': (1, 1), 'B': (2, 2), 'D': (1, 1), 'O': (1, 1), 'P': (1, 1), 'Q': (1, 2), 'R': (1, 1), 'a': (1, 1), 'b': (1, 1), 'd': (1, 1),
              'e': (1, 1), 'g': (1, 2), 'o': (1, 1), 'p': (1, 1), 'q': (1, 1), '0': (1, 2), '4': (1, 1), '6': (1, 1), '8': (2, 2),
              '9': (1, 1), '&': (1, 2), '@': (1, 2), '%': (2, 3), '#': (1, 1)})

# What each family means to do: kinds of fault it is not told off for ('kind:letters' lets only those letters off).
# Keep this short and say why.
DELIBERATE = {
    'cratemark': {'hole', 'closed'},        # stencil: the bridges open the counters
    'deepset': {'hole', 'closed', 'speck',  # a block shadow: the faces' counters run into the cut line,
                'sliver:îÿžğ'},             # and an accent's shadow stops just short of its letter
    'glintwire': {'hole', 'closed',         # the inline engraves holes into every stroke,
                  'sliver:ªº@§'},           # and is a hairline in the smallest letters
    'syrupdrop': {'speck', 'hole'},         # drops that have just let go
    'hewnblock': {'step', 'ragged'},        # chipped woodcut edges
    'kerfline': {'step'},                   # notches cut into the joins
    'tessbit-mono': {'step', 'hole', 'closed', 'ragged', 'crossed'},  # pixels
    'tessbit-dot': {'step', 'hole', 'closed', 'ragged', 'crossed'},
}


# ------------------------------------------------------------------ outlines
class Flat(BasePen):
    """Contours as polygons, with the turn of the outline at every point where two segments meet."""

    def __init__(self, gs):
        super().__init__(gs)
        self.polys = []
        self.cur = None

    def _moveTo(self, p):
        self.cur = [p]

    def _lineTo(self, p):
        if p != self.cur[-1]:
            self.cur.append(p)

    def _qCurveToOne(self, c, p):
        a = self.cur[-1]
        n = max(3, int(math.hypot(p[0] - a[0], p[1] - a[1]) / 7) + 2)
        for i in range(1, n + 1):
            t = i / n
            self.cur.append(((1 - t) ** 2 * a[0] + 2 * t * (1 - t) * c[0] + t * t * p[0],
                             (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * c[1] + t * t * p[1]))

    def _curveToOne(self, c1, c2, p):
        a = self.cur[-1]
        for i in range(1, 13):
            t = i / 12
            m = 1 - t
            self.cur.append(tuple(m ** 3 * a[k] + 3 * m * m * t * c1[k] + 3 * m * t * t * c2[k] + t ** 3 * p[k] for k in (0, 1)))

    def _closePath(self):
        q = self.cur
        if len(q) > 1 and q[0] == q[-1]:
            q = q[:-1]
        if len(q) > 2:
            self.polys.append(np.array(q, float))
        self.cur = None

    _endPath = _closePath


def area(p):
    x, y = p[:, 0], p[:, 1]
    return 0.5 * float(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1)))


def to_clip(p):
    return np.rint(p * 64).astype(np.int64).tolist()


def crossed(polys):
    """Where the outline overlaps itself: area that the two filling rules disagree about."""
    out = []
    try:
        pc = pyclipper.Pyclipper()
        pc.AddPaths([to_clip(p) for p in polys], pyclipper.PT_SUBJECT, True)
        a = pc.Execute(pyclipper.CT_UNION, pyclipper.PFT_NONZERO, pyclipper.PFT_NONZERO)
        b = pc.Execute(pyclipper.CT_UNION, pyclipper.PFT_EVENODD, pyclipper.PFT_EVENODD)
        pc = pyclipper.Pyclipper()
        pc.AddPaths(a, pyclipper.PT_SUBJECT, True)
        if b:
            pc.AddPaths(b, pyclipper.PT_CLIP, True)
        for r in pc.Execute(pyclipper.CT_XOR, pyclipper.PFT_EVENODD, pyclipper.PFT_EVENODD):
            q = np.array(r, float) / 64
            if abs(area(q)) > 12:
                out.append(tuple(q.mean(0)))
    except pyclipper.ClipperException:
        pass
    return out


def corners(p, least=24.0):
    """(distance round the outline, turn in degrees, point) of every corner."""
    seg = np.roll(p, -1, axis=0) - p
    L = np.hypot(seg[:, 0], seg[:, 1])
    keep = L > 1e-6
    p, seg, L = p[keep], seg[keep], L[keep]
    if len(p) < 3:
        return [], 0.0
    u = seg / L[:, None]
    v = np.roll(u, 1, axis=0)
    turn = np.degrees(np.arctan2(v[:, 0] * u[:, 1] - v[:, 1] * u[:, 0], (u * v).sum(1)))
    s = np.r_[0, np.cumsum(L)[:-1]]
    return [(s[i], turn[i], p[i]) for i in range(len(p)) if abs(turn[i]) >= least], float(L.sum())


def steps(polys, size=10.0):
    """Two opposite corners closer together than any stroke is thick: a ledge, a nick or a spike's foot."""
    out = []
    for p in polys:
        cs, total = corners(p)
        n = len(cs)
        for i in range(n):
            a, b = cs[i], cs[(i + 1) % n]
            if n < 2 or a is b:
                continue
            d = (b[0] - a[0]) % total
            if 0 < d < size and a[1] * b[1] < 0 and d * math.sin(math.radians(min(abs(a[1]), abs(b[1]), 90))) > SHOWS:
                out.append(tuple((a[2] + b[2]) / 2))
    return out


def ragged(polys):
    """Three or more kinks one after another that turn this way and that."""
    out = []
    for p in polys:
        cs, total = corners(p, 8.0)
        n = len(cs)
        for i in range(n):
            q = [cs[(i + j) % n] for j in range(4)] if n >= 4 else []
            if not q:
                continue
            span = (q[3][0] - q[0][0]) % total
            if 0 < span < 60 and all(q[j][1] * q[j + 1][1] < 0 for j in range(3)):
                m = q[3][2] - q[0][2]
                off = [abs(m[0] * (c[2] - q[0][2])[1] - m[1] * (c[2] - q[0][2])[0]) / (math.hypot(*m) + 1e-9) for c in q[1:3]]
                if max(off) > SHOWS:
                    out.append(tuple(q[1][2]))
    return out


# ------------------------------------------------------------------ pixels
def spread(a):
    """Grow the true area of a by a pixel all round."""
    b = a.copy()
    b[1:] |= a[:-1]
    b[:-1] |= a[1:]
    c = b.copy()
    c[:, 1:] |= b[:, :-1]
    c[:, :-1] |= b[:, 1:]
    return c


def label(a):
    """Connected areas (4-way) of a true/false picture: list of (pixels, x0, y0, x1, y1, touches the edge)."""
    h, w = a.shape
    parent = []

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    runs, prev = [], []
    for y in range(h):
        row = a[y]
        d = np.flatnonzero(np.diff(np.r_[False, row, False].astype(np.int8)))
        here = []
        j = 0
        for x0, x1 in zip(d[::2], d[1::2]):
            k = len(parent)
            parent.append(k)
            here.append((x0, x1, k))
            runs.append((y, x0, x1, k))
            while j < len(prev) and prev[j][1] <= x0:
                j += 1
            m = j
            while m < len(prev) and prev[m][0] < x1:
                r1, r2 = find(prev[m][2]), find(k)
                if r1 != r2:
                    parent[r2] = r1
                m += 1
        prev = here
    comps = {}
    for y, x0, x1, k in runs:
        r = find(k)
        c = comps.get(r)
        if c is None:
            comps[r] = [x1 - x0, x0, y, x1, y + 1]
        else:
            c[0] += x1 - x0
            c[1], c[2], c[3], c[4] = min(c[1], x0), min(c[2], y), max(c[3], x1), max(c[4], y + 1)
    return [tuple(c) + (c[1] == 0 or c[2] == 0 or c[3] == w or c[4] == h,) for c in comps.values()]


def tapers(slits, white, c):
    """The white at c is only the point of a crotch (an M, a W, a V): it opens out into the white at one end."""
    x0, y0, x1, y1 = c[1] - 1, c[2] - 1, c[3] + 1, c[4] + 1
    here = slits[y0:y1, x0:x1]
    return len(label(spread(here) & white[y0:y1, x0:x1] & ~here)) <= 1


def pixels(font, ch, want):
    """Faults that show in the rendered letter: (kind, x, y in font units)."""
    x0, y0, x1, y1 = font.getbbox(ch, anchor='ls')
    if x1 <= x0 or y1 <= y0:
        return []
    ox, oy = 6 - x0, 6 - y0
    im = Image.new('L', (x1 - x0 + 12, y1 - y0 + 12), 0)
    ImageDraw.Draw(im).text((ox, oy), ch, font=font, fill=255, anchor='ls')
    ink = np.asarray(im) > 127
    u = 1000.0 / PX

    def at(c):
        return ((c[1] + c[3]) / 2 - ox) * u, (oy - (c[2] + c[4]) / 2) * u
    out = []
    for c in label(ink):
        if c[0] < 30:
            # (the last pixel of a sharp point is no blot, though it hangs on by its corner)
            x0_, y0_, x1_, y1_ = max(c[1] - 1, 0), max(c[2] - 1, 0), c[3] + 1, c[4] + 1
            if int(ink[y0_:y1_, x0_:x1_].sum()) <= c[0]:
                out.append(('speck',) + at(c))
    holes = 0
    for c in label(~ink):
        if c[5]:
            continue
        if c[0] < 14:
            # the last pixel of a fine crotch, cut off from the rest only at its corner, is no pinhole
            x0_, y0_, x1_, y1_ = max(c[1] - 1, 0), max(c[2] - 1, 0), c[3] + 1, c[4] + 1
            if int((~ink[y0_:y1_, x0_:x1_]).sum()) <= c[0]:
                out.append(('speck',) + at(c))
            continue
        # a counter that a pixel of ink all round would fill is no counter
        sub = ink[c[2] - 1:c[4] + 1, c[1] - 1:c[3] + 1]
        holes += 1
        if not (~spread(sub)).any():
            out.append(('sliver',) + at(c))
    lo, hi = want
    if lo is not None and holes < lo:
        out.append(('closed', 0, 0))
    if hi is not None and holes > hi:
        out.append(('hole', 0, 0))
    white = ~ink
    shut = ~spread(~spread(ink))          # closing: fills white 2 px wide or less
    slits = shut & ~ink
    for c in label(slits):
        long_ = max(c[3] - c[1], c[4] - c[2])
        if c[0] >= 9 and long_ >= 9 and not (long_ < 26 and tapers(slits, white, c)):
            out.append(('sliver',) + at(c))
    opened = spread(~spread(~ink))                                      # opening: drops ink 2 px wide or less
    for c in label(ink & ~opened):
        if c[0] >= 9 and max(c[3] - c[1], c[4] - c[2]) >= 9:
            out.append(('sliver',) + at(c))
    return out


# ------------------------------------------------------------------ one face
def family_of(path):
    """slug and weight key of a face, from its file name (or its folder)."""
    stem = os.path.splitext(os.path.basename(path))[0]
    slug, _, key = stem.rpartition('-')
    return slug, key


def check_face(path):
    slug, key = family_of(path)
    f = TTFont(path)
    f.flavor = None
    buf = io.BytesIO()
    f.save(buf)
    font = ImageFont.truetype(io.BytesIO(buf.getvalue()), PX, layout_engine=ImageFont.Layout.BASIC)
    gs = f.getGlyphSet()
    cmap = f.getBestCmap()
    allow = DELIBERATE.get(slug, set())
    glyf = f['glyf']
    found = []

    def add(ch, kind, x, y):
        if kind not in allow and not any(k.startswith(kind + ':') and ch in k[len(kind) + 1:] for k in allow):
            found.append((ch, kind, round(float(x)), round(float(y))))
    for ch in CHARS:
        n = cmap.get(ord(ch))
        if n is None:
            continue
        want = HOLES.get(ch, (None, None))
        g = glyf[n]
        if g.numberOfContours == 0:
            add(ch, 'missing', 0, 0)
            continue
        for kind, x, y in pixels(font, ch, want):
            add(ch, kind, x, y)
        if g.isComposite():
            for c in g.components:
                if glyf[c.glyphName].numberOfContours == 0:
                    add(ch, 'missing', 0, 0)
            continue
        pen = Flat(gs)
        gs[n].draw(pen)
        for x, y in crossed(pen.polys):
            add(ch, 'crossed', x, y)
        for x, y in steps(pen.polys):
            add(ch, 'step', x, y)
        for x, y in ragged(pen.polys):
            add(ch, 'ragged', x, y)
    # the rest of the alphabet (second drawings of hand-drawn letters, accents)
    seen = set(cmap.get(ord(c)) for c in CHARS)
    for n in f.getGlyphOrder():
        g = glyf[n]
        if n in seen or n == '.notdef' or g.numberOfContours <= 0:
            continue
        pen = Flat(gs)
        gs[n].draw(pen)
        for kind, fn in (('crossed', crossed), ('step', steps), ('ragged', ragged)):
            for x, y in fn(pen.polys):
                add(n, kind, x, y)
    return slug, key, found


# ------------------------------------------------------------------ report
def sheet(results, paths, out, size=150, most=14):
    """A picture of the flagged letters, ringed where the fault is."""
    rows = []
    for (slug, key, found), path in zip(results, paths):
        if not found:
            continue
        f = TTFont(path)
        f.flavor = None
        buf = io.BytesIO()
        f.save(buf)
        font = ImageFont.truetype(io.BytesIO(buf.getvalue()), size, layout_engine=ImageFont.Layout.BASIC)
        by = {}
        for ch, kind, x, y in found:
            if len(ch) == 1:
                by.setdefault(ch, []).append((x, y))
        if not by:
            continue
        chars = sorted(by)[:most]
        im = Image.new('RGB', (180 + most * int(size * 1.15), int(size * 1.3)), 'white')
        d = ImageDraw.Draw(im)
        d.text((4, 4), '%s %s' % (slug, key), fill='black')
        for i, ch in enumerate(chars):
            x0, base = 150 + i * int(size * 1.15), int(size * 0.95)
            d.text((x0, base), ch, font=font, fill='black', anchor='ls')
            for x, y in by[ch]:
                cx, cy = x0 + x * size / 1000, base - y * size / 1000
                d.ellipse((cx - 8, cy - 8, cx + 8, cy + 8), outline='red', width=2)
        rows.append(im)
    if not rows:
        return
    o = Image.new('RGB', (max(r.width for r in rows), sum(r.height for r in rows)), 'white')
    y = 0
    for r in rows:
        o.paste(r, (0, y))
        y += r.height
    o.save(out)


def main():
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    ap = argparse.ArgumentParser()
    ap.add_argument('faces', nargs='*')
    ap.add_argument('--dir', default='')
    ap.add_argument('--only', default='')
    ap.add_argument('--json', default='')
    ap.add_argument('--sheet', default='')
    ap.add_argument('--jobs', type=int, default=4)
    ap.add_argument('-v', action='store_true', help='name every fault')
    a = ap.parse_args()
    paths = list(a.faces)
    if not paths:
        want = ('.woff2',) if not a.dir else ('.woff2', '.ttf')
        for base, _, names in os.walk(a.dir or ORIGINALS):
            paths += [os.path.join(base, n) for n in names if n.endswith(want)]
    only = set(x for x in a.only.split(',') if x)
    paths = sorted(p for p in paths if not only or family_of(p)[0] in only or '-'.join(family_of(p)) in only)
    with ProcessPoolExecutor(max_workers=a.jobs) as ex:
        results = list(ex.map(check_face, paths))
    total = 0
    for slug, key, found in results:
        total += len(found)
        if not found:
            continue
        kinds = {}
        for ch, kind, x, y in found:
            kinds.setdefault(kind, []).append((ch, x, y))
        print('%-14s %-5s %4d  ' % (slug, key, len(found)) + '  '.join(
            '%s: %s' % (k, ' '.join(('%s@%d,%d' % v) for v in vs) if a.v else ' '.join(dict.fromkeys(v[0] for v in vs))) for k, vs in sorted(kinds.items())))
    clean = sum(1 for r in results if not r[2])
    print('%d faults in %d of %d faces' % (total, len(results) - clean, len(results)))
    if a.json:
        with open(a.json, 'w', encoding='utf-8', newline='\n') as fh:
            json.dump([dict(slug=s, key=k, faults=[dict(letter=c, kind=t, x=x, y=y) for c, t, x, y in fs]) for s, k, fs in results], fh, indent=1, ensure_ascii=False)
    if a.sheet:
        sheet(results, paths, a.sheet)
    sys.exit(1 if total else 0)


if __name__ == '__main__':
    main()
