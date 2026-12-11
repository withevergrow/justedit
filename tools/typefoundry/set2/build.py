"""Build one instance of a set-2 family.

Every family goes through the shared typefoundry pipeline (tf/build.py: drawing, spacing, kerning, accented
composites, tables) with three additions that live here:
  * the families' own words for a shape (sx: how square the bowls are, gterm: how the ends are cut, ap_*: where
    each bowl opens) are turned into the pen's (tf/style.py);
  * polygon effects (set2/fx.py) applied to every glyph between drawing and spacing;
  * any weight class / italic flag / style name.
"""
import numpy as np
from fontTools.ttLib import TTFont

from tf import build as B
from . import fx as FX

_orig_draw_all = B.draw_all


def _draw_all_set2(P, boxw=None, only=None):
    D = _orig_draw_all(P, boxw, only)
    effects = getattr(P, 'fx2', None)
    if effects:
        for name, d in D.items():
            if d.comp is None and d.polys:
                d.polys = FX.apply(d.polys, P, name, effects, is_mark=d.mark)
    if getattr(P, 'spaceadv', None) and 'space' in D:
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


# squareness of a superellipse (sx) to curve tension (sq)
TENSION = ((2.0, 0.5523), (2.3, 0.600), (2.5, 0.625), (3.4, 0.72), (4.2, 0.77), (5.9, 0.84), (6.0, 1.35), (9.0, 1.6))
# the letters each opening angle belongs to
OPEN = {'ap': ('C', 'c', 'J'), 'ap_C': ('C', 'c'), 'ap_G': ('G',), 'ap_e': ('e',), 'ap_s': ('s',), 'ap_a': ('a',), 'ap_r': ('r',), 'ap_f': ('f', 't'),
        'ap_j': ('j',), 'ap_g': ('g',), 'ap_2': ('2',), 'ap_3': ('3',), 'ap_6': ('6',)}


def full_params(params):
    p = dict(params)
    sx = p.pop('sx', 2.0)
    p['sq'] = float(np.interp(sx, [t[0] for t in TENSION], [t[1] for t in TENSION]))
    gt = p.pop('gterm', 'h')
    p.setdefault('term', gt if gt in ('h', 'v') else ('cut', float(gt)))
    angles = {}
    for key, letters in OPEN.items():
        a = p.pop(key, None)
        if a is not None:
            angles.update({l: max(a, 26) for l in letters})
    v = p['v'] = dict(p.get('v') or {})
    if v.get('t') != 'hook':
        v['t'] = 'cross'          # the geometric families' t is a plain cross
    p.setdefault('angles', angles)
    p.setdefault('aperture', 0.2)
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


def build_instance(fam, style, wclass, italic, params, ttf, lock=None):
    """fam: dict with at least name and description; lock: the shipped face whose metrics are kept.
    Returns tf.build's info dict."""
    p = full_params(params)
    info = B.build_font(fam, style, p, ttf, lock=lock)
    fix_tables(ttf, fam['name'], style, wclass, italic, p.get('slant', 0.0), p.get('wclass_width', 5))
    return info
