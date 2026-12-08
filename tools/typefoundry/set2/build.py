"""Build one instance of a set-2 family.

Every family goes through the shared typefoundry pipeline (tf/build.py: spacing, kerning, accented
composites, tables) with three additions that live here so tf/ stays untouched:
  * engine 'geo': glyphs constructed by set2/geo.py (exact booleans of rings, stems and quads) replace the pen
    skeletons; anything geo.py does not define keeps its pen-drawn form from tf/;
  * polygon effects (set2/fx.py) applied to every glyph between drawing and spacing;
  * any weight class / italic flag / style name (tf/build.py only knows Regular and Bold).
"""
import numpy as np
from fontTools.ttLib import TTFont

from tf import build as B
from . import fx as FX
from . import geo as GEOMOD
from . import geo_sym  # noqa: F401  (registers punctuation, symbols and special letters)
from .kit import K

_orig_draw_all = B.draw_all

GEO_DEFAULTS = dict(
    engine='pen', sx=2.0, grow=0.55, bowl='full', bowlr=1.0, gterm='h',
    ap=32, ap_G=30, ap_e=28, ap_a=30, ap_s=24, ap_f=30, ap_r=40, ap_j=40, ap_g=40, ap_2=20, ap_3=24, ap_6=30,
    apexw=0.9, rw=1.0, nw=1.0, nwl=1.0, rwl=1.0, abar=0.26, gbar=0.46, gbarx=0.52, diag=0.94, mdepth=1.0, wmid=1.0,
    kleg=0.32, kw=1.0, archr=1.0, mw=1.0, ebar=0.52, abowl=0.58, gbowl=0.0, ttop=0.42, fw=1.0, sixb=0.60,
    two_r=0.30, fiveb=0.60, jw=0.52, xd=1.25, zd=1.0, ebarh=1.0, terms=None, mathw=0.62, mathy=None,
    dotr=0.62, idot=None, dotround=0.0, markw=0.85, mgap=50, markh=150, spine=1.0, fx2=None, tweak=None,
)


def _geo_glyphs(P, D):
    for name, fn in GEOMOD.GEO.items():
        if name not in D:
            continue
        d = D[name]
        if d.comp is not None:
            continue
        k = K(P, name, d.case)
        fn(k)
        polys = k.render()
        if getattr(k, 'rotate180', False) and polys:
            allp = np.vstack(polys)
            c = (allp.min(0) + allp.max(0)) / 2
            polys = [2 * c - p for p in polys]
        d.polys = polys
        d.anchors = dict(k.anchors)
        if d.mark or k.is_mark:
            d.mark = True
        if k.adv is not None:
            d.adv = k.adv


def _draw_all_set2(P):
    D = _orig_draw_all(P)
    if getattr(P, 'engine', 'pen') == 'geo':
        _geo_glyphs(P, D)
    effects = getattr(P, 'fx2', None)
    if effects:
        for name, d in D.items():
            if d.comp is None and d.polys:
                d.polys = FX.apply(d.polys, P, name, effects, is_mark=d.mark)
    tweak = getattr(P, 'tweak', None)
    if tweak:
        for name, d in D.items():
            if d.comp is None and d.polys and name in tweak:
                d.polys = tweak[name](d.polys, P)
    if getattr(P, 'spaceadv', None):
        D['space'].adv = P.spaceadv
    return D


B.draw_all = _draw_all_set2

WEIGHT_NAMES = {100: 'Thin', 200: 'ExtraLight', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'SemiBold',
                700: 'Bold', 800: 'ExtraBold', 900: 'Black'}


def style_name(wclass, italic, label=None):
    w = label or WEIGHT_NAMES.get(wclass, 'Regular')
    if italic:
        return 'Italic' if w == 'Regular' else w + ' Italic'
    return w


def full_params(params):
    p = dict(GEO_DEFAULTS)
    p.update(params)
    if p.get('idot') is None:
        p['idot'] = p.get('st', 86) * 0.55 + 22
    gt = p.get('gterm', 'h')
    if 'term' not in params:
        p['term'] = gt if gt in ('h', 'v') else ('cut', float(gt))
    return p


def fix_tables(ttf, family, style, wclass, italic, slant=0.0, width_class=5):
    """Weight class, style bits and RIBBI-correct names for any weight."""
    f = TTFont(ttf)
    os2 = f['OS/2']
    os2.usWeightClass = int(wclass)
    os2.usWidthClass = int(width_class)
    bold = style in ('Bold', 'Bold Italic')
    fs = (1 << 7)
    if italic:
        fs |= 1
    if bold:
        fs |= (1 << 5)
    if not italic and not bold:
        fs |= (1 << 6)
    os2.fsSelection = fs
    f['head'].macStyle = (1 if bold else 0) | (2 if italic else 0)
    f['post'].italicAngle = -float(slant or 0)
    ribbi = style in ('Regular', 'Bold', 'Italic', 'Bold Italic')
    name = f['name']
    ps = (family + '-' + style).replace(' ', '')
    full = family + ' ' + style
    for nid in (1, 2, 3, 4, 6, 16, 17):
        name.removeNames(nameID=nid)
    if ribbi:
        fam1, sub2 = family, style
    else:
        fam1 = (family + ' ' + style.replace('Italic', '').strip()).strip()
        sub2 = 'Italic' if italic else 'Regular'
    for nid, val in ((1, fam1), (2, sub2), (3, '1.000;%s;JustEdit' % ps), (4, full), (6, ps)):
        name.setName(val, nid, 3, 1, 0x409)
    if not ribbi:
        for nid, val in ((16, family), (17, style)):
            name.setName(val, nid, 3, 1, 0x409)
    f.save(ttf)


def build_instance(fam, style, wclass, italic, params, ttf):
    """fam: dict with at least name and description. Returns tf.build's info dict."""
    p = full_params(params)
    info = B.build_font(fam, style, p, ttf)
    fix_tables(ttf, fam['name'], style, wclass, italic, p.get('slant', 0.0), p.get('wclass_width', 5))
    return info
