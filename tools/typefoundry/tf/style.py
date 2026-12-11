"""Design parameters for one instance (one family at one weight)."""
import math

# Shared vertical metrics: identical across all twenty families so they can be
# swapped in a layout without the line box jumping.
UPM = 1000
ASCENT = 950
DESCENT = -250

DEFAULTS = dict(
    # proportions
    cap=700, xh=510, asc=745, desc=-205, ov=11,
    wid=1.0,            # horizontal scale of the letter bodies
    # pen
    st=86,              # lowercase vertical stem
    capst=1.06,         # caps stem / lowercase stem
    ratio=0.86,         # horizontal stroke / vertical stem (contrast; 1 = monoline)
    stress=0.0,         # tilt of the axis of contrast, degrees (+ = backward lean, humanist)
    # curves
    sq=0.58,            # curve tension 0.55 round ... 0.8 squarish
    chamfer=0.0,        # >0 replaces curves with straight chamfers (angular)
    round_join=False,
    # terminals and ends
    term='h',           # terminal on c e s a r f j y: 'h','v','flat','round','ball','taper',('cut',deg)
    stemcap='flat',     # stem ends: 'flat' | 'round'
    diagcut='B',        # diagonal ends at base/top line: 'B' cut horizontal, 'round'
    ball=0.6,
    apex='flat',        # 'flat' | 'point' | 'over' (pointed with overshoot)
    # serifs
    serif='none',       # 'none','slab','bracket','wedge','hair'
    sl=0.0,             # serif length (each side), units
    sth=0.0,            # serif thickness (slab) or base height (wedge)
    # openness
    aperture=0.45,      # 0 closed (grotesque) ... 1 open (humanist)
    # finish
    slant=0.0,          # degrees
    jitter=0.0,         # 0..1 hand irregularity
    shake=900,          # how long the waves of an unsteady hand are (short = a tremor)
    seed=7,
    track=0,            # extra units each side
    spacing=1.0,        # multiplier on optical spacing
    inktrap=0.0,        # 0..1 depth of the V cut into inside corners
    corner=0.0,         # radius of rounding of convex corners (units)
    softin=0.0,         # radius of rounding of concave corners
    join=0.82,          # stroke thinning where arches meet stems
    dot='round',        # 'round','square','diamond'
    # skeleton variants
    v=None,
    lift=0,             # moves every letter up (down) by this much
    terms=None,         # terminals of single letters: {'S': 'h', ...}
    # display treatments (tf/effects.py): list of ('name', {params}); applied after the pen, before spacing
    fx=None,
    mono=0,             # >0: monospaced, every glyph on this advance (wide letters are narrowed to fit)
    kern=1.0,           # kerning strength multiplier (0 = none)
    spacemin=0,         # minimum word space (very condensed faces)
    swell=0.0,          # 0..1 stroke fatter mid-way, thinner at its ends (balloon sausages)
    brush=0.0,          # 0..1 brush pressure profile: press on landing, taper on lift
    alts=False,         # draw a .alt of every letter (new seed) and cycle them with calt
    # ink (tf/pen.py)
    ink=None,           # 'flat' ribbons | 'round' swept round pen | 'nib' swept broad nib; None: from stemcap
    nib=None,           # (length, thickness, degrees) of the broad nib
    diag=None,          # lighter diagonals as a fraction of the stem (None: from ratio)
    apexw=None,         # flat tip of A, V, W, M as a fraction of the stem (None: from apex)
    angles=None,        # terminal angles by letter, overriding aperture (tf/draw.py G.a)
    bowlr=1.0,          # how far the round of a D-shaped bowl reaches towards its stem
    dotr=0.62,          # dot radius / stem
    grow=0.55,          # how much a heavier stem widens the letters
)

VARIANT_DEFAULTS = dict(a=2, g=1, y='straight', l='plain', e='h', R='diag', G='bar', Q='tail',
                        M='vertical', J='base', one='flag', four='closed', seven='straight', t='plain',
                        k='arm', u='stem', W='crossed', i='plain', f='plain', zero='plain', amp='classic',
                        dollar='through', ss='plain')


class Style:
    def __init__(self, **kw):
        d = dict(DEFAULTS)
        d.update(kw)
        v = dict(VARIANT_DEFAULTS)
        v.update(d.get('v') or {})
        d['v'] = v
        for k, val in d.items():
            setattr(self, k, val)
        self.stc = self.st * self.capst
        cut = {'h': ('cut', 0), 'v': ('cut', 90)}
        self.term = cut.get(self.term, self.term)
        self.terms = {n: cut.get(t, t) for n, t in (self.terms or {}).items()}
        if self.ink is None:
            self.ink = 'round' if self.stemcap == 'round' else 'flat'
        self.rounded = self.ink == 'round'
        self.trap = self.inktrap

    def hair(self, stem):
        """Thickness of a horizontal stroke."""
        return stem * self.ratio

    def thin(self, stem):
        return stem * min(1.0, 1 - (1 - self.ratio) * 0.9)

    def penw(self, s, h, d):
        """Width of a stroke travelling along the unit vector d, for stems s and horizontals h."""
        return h + (s - h) * abs(d[1])

    def stress_shift(self, s, h):
        """Units by which the inside of a bowl is turned round, so the thin parts sit off the vertical."""
        return math.sin(math.radians(self.stress)) * (s - h) * 1.2 if self.stress else 0.0

    def U(self, frac, stems=2):
        """Cap width: fraction of cap height scaled by width, plus weight growth."""
        return frac * self.cap * self.wid + stems * (self.stc - 86) * self.grow

    def V(self, frac, stems=2):
        """Lowercase width relative to x-height."""
        return frac * self.xh * self.wid * 1.02 + stems * (self.st - 86) * self.grow
