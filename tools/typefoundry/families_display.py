"""JustEdit display originals (November 2026): poster and display faces in the genres the owner's
reference sheets show (justedit-media/font-references-2026-11-18/1-6: condensed grotesks, fat faces,
wedge serifs, inflated, stencil, 3D, inline, wide techno, blackletter-inspired, drip, mono, hand-drawn).
The sheets were studied for GENRE only; REFS below records which sheet showed each genre.

Original constructions only: every family is a parameter set for the typefoundry pen (tf/style.py)
plus optional treatments (tf/effects.py). No outlines, metrics or names come from any other font.

Each family: name, sample, genre, feel (picker's fixed list), tags, description (one line), concept,
category (sans | serif | display | mono | handwriting), base (Style params shared by all instances)
and instances: key ('400', '700', '400i' ...), style name, weight class, italic, params overrides.
"""
from families import FEELS  # noqa: F401  (same fixed feel list as the first twenty)


def I(key, style, wclass, italic=False, **p):
    return dict(key=key, style=style, wclass=wclass, italic=italic, p=p)


# Letters that have no counter get stencil bridges at these fractions of their ink width.
STENCIL_EXTRA = {
    'H': [0.31, 0.69], 'E': [0.31], 'F': [0.31], 'L': [0.31], 'T': [], 'K': [0.36], 'N': [0.5], 'M': [0.5],
    'U': [0.5], 'J': [0.5], 'C': [0.5], 'G': [0.5], 'S': [0.5], 'W': [0.5], 'Z': [-0.5], 'X': [0.5],
    'h': [0.5], 'n': [0.5], 'm': [0.32, 0.68], 'u': [0.5], 'r': [0.5], 'c': [0.5], 's': [0.5], 't': [0.72], 'f': [0.62],
    'k': [0.4], 'j': [0.2], 'w': [0.5], 'z': [-0.5], 'two': [0.5], 'three': [0.5], 'five': [0.5], 'seven': [0.5], 'one': [],
    'dollar': [], 'ampersand': [], 'percent': [],
}

DISPLAY = [
    # ---------------------------------------------------------------- condensed grotesks
    dict(name='Polestack', sample='NIGHT MARKET', genre='Ultra-condensed heavy grotesk',
         feel=['bold', 'urgent'], tags=['condensed', 'grotesk', 'poster', 'headline'], category='sans',
         description='Ultra-condensed and heavy. Fits a huge word into a narrow column.',
         concept='Compressed black grotesk: near-parallel sides, closed apertures, square-shouldered bowls and tight fit; '
                 'Regular is the condensed width, Bold the blacker, slightly wider cut.',
         base=dict(st=118, wid=0.50, cap=742, xh=560, asc=770, ratio=0.80, sq=0.74, aperture=0.08, term='h', spacing=0.78,
                   join=0.70, ov=10, capst=1.04, spacemin=170),
         instances=[I('400', 'Regular', 400), I('700', 'Bold', 700, st=150, wid=0.56, ratio=0.76, join=0.62, spacing=0.74)]),
    # ---------------------------------------------------------------- serifs
    dict(name='Gildmore', sample='The Velvet Hour', genre='Fat-face ball-terminal serif',
         feel=['elegant', 'bold'], tags=['fat face', 'didone', 'ball terminals', 'fashion', 'italic'], category='serif',
         description='Fat face with ball ends. Opulent headlines with a true italic.',
         concept='Fat-face display serif: extreme vertical stress, hairline serifs, big ball terminals and a wide stance; '
                 'the italic has single-storey a and g, a curved y and a tailed l.',
         base=dict(st=162, ratio=0.11, stress=0, serif='hair', sl=62, sth=8, term='ball', ball=0.40, xh=470, wid=1.06, sq=0.58,
                   aperture=0.18, spacing=0.88, join=0.50, ov=13),
         instances=[I('400', 'Regular', 400),
                    I('400i', 'Italic', 400, True, slant=13, wid=0.98, v=dict(a=1, g=1, y='curve')),
                    I('700', 'Bold', 700, st=208, ratio=0.09, ball=0.42, wid=1.12, join=0.46),
                    I('700i', 'Bold Italic', 700, True, st=208, ratio=0.09, ball=0.42, wid=1.04, join=0.46, slant=13,
                      v=dict(a=1, g=1, y='curve'))]),
    dict(name='Razorquill', sample='Sharp Edges', genre='Sharp wedge serif',
         feel=['tense', 'elegant'], tags=['wedge serif', 'sharp', 'italic', 'editorial'], category='serif',
         description='Knife-sharp wedge serifs and pointed apexes, with a fast italic.',
         concept='Wedge serif of normal width: triangular serifs, pointed apexes, angled cut terminals and moderate-high '
                 'contrast with a slight diagonal stress. The italic leans 14 degrees with cursive a and y.',
         base=dict(st=112, ratio=0.30, stress=8, serif='wedge', wedgefill=True, sl=72, sth=42, term=('cut', 32), apex='point', xh=500, wid=0.98,
                   sq=0.60, aperture=0.35, spacing=0.94, join=0.62),
         instances=[I('400', 'Regular', 400),
                    I('400i', 'Italic', 400, True, slant=14, wid=0.92, v=dict(a=1, y='curve')),
                    I('700', 'Bold', 700, st=152, ratio=0.26, sl=78, sth=50, join=0.56),
                    I('700i', 'Bold Italic', 700, True, st=152, ratio=0.26, sl=78, sth=50, join=0.56, slant=14, wid=0.92, v=dict(a=1, y='curve'))]),
    # ---------------------------------------------------------------- inflated, stencil, 3D, inline
    dict(name='Blimpwell', sample='Bubble Tea!', genre='Inflated balloon display',
         feel=['playful', 'friendly'], tags=['bubble', 'inflated', 'balloon', 'puffy', 'chrome'], category='display',
         description='Blown-up balloon letters. Perfect under chrome and gradient effects.',
         concept='Every stroke is inflated on its own, fatter in the middle than at its ends, so strokes meet in '
                 'pinched knots like twisted balloons; round ends, pocket counters and a squashed, wide stance. '
                 'Bold blows them up further.',
         base=dict(st=214, ratio=0.96, wid=1.34, sq=0.56, stemcap='round', term='round', diagcut='round', round_join=True,
                   aperture=0.78, xh=652, cap=772, asc=800, desc=-205, lift=-30, spacing=0.44, join=0.95, swell=0.42, grow=0.2, kern=1.1, jitter=0.3, seed=17,
                   v=dict(a=1, g=1, y='curve'), fx=[('smooth', dict(sigma=5))]),
         instances=[I('400', 'Regular', 400), I('700', 'Bold', 700, st=252, wid=1.40, spacing=0.38)]),
    dict(name='Cratemark', sample='FIELD DEPOT 07', genre='Stencil',
         feel=['bold', 'technical'], tags=['stencil', 'military', 'industrial', 'crate'], category='display',
         description='Heavy stencil with clean bridges. Crates, signage and expedition posters.',
         concept='A sturdy squared sans cut with stencil bridges: one through every counter, and at the stem joins of '
                 'letters with no counter, so each letter falls into parts that a sprayed stencil could hold.',
         base=dict(st=136, ratio=0.84, wid=1.04, xh=530, sq=0.70, aperture=0.20, term='h', spacing=0.92, join=0.70,
                   fx=[('stencil', dict(extra=STENCIL_EXTRA, gap=36))]),
         instances=[I('400', 'Regular', 400), I('700', 'Bold', 700, st=176, wid=1.08, join=0.6)]),
    dict(name='Deepset', sample='BLOCK PARTY', genre='3D block display',
         feel=['bold', 'playful'], tags=['3d', 'extruded', 'shadow', 'retro'], category='display',
         description='Letters with a built-in 3D block. One colour, real depth.',
         concept='Each letter is swept down and to the right into a solid block, separated from the face by a white '
                 'cut line; Bold keeps the block and leaves the face hollow (outline over solid).',
         base=dict(st=124, ratio=0.84, wid=1.06, xh=530, sq=0.64, aperture=0.28, term='h', spacing=1.0, join=0.70,
                   fx=[('extrude', dict(dx=78, dy=-78, gap=16, steps=22))]),
         instances=[I('400', 'Regular', 400),
                    I('700', 'Bold', 700, st=150, fx=[('extrude', dict(dx=84, dy=-84, gap=16, steps=22, face='outline', t=32))])]),
    dict(name='Glintwire', sample='Starlight Revue', genre='Inline display',
         feel=['elegant', 'nostalgic'], tags=['inline', 'engraved', 'art deco', 'chrome'], category='display',
         description='Heavy letters with a fine engraved inline. Deco signs and chrome titles.',
         concept='A heavy, slightly squared sans with a hairline carved at a fixed depth inside every stroke, '
                 'the way sign-painters and engravers add a highlight.',
         base=dict(st=190, ratio=0.80, wid=1.08, xh=520, sq=0.62, aperture=0.30, term='h', spacing=0.98, join=0.62,
                   fx=[('inline', dict(depth=40, gap=13))]),
         instances=[I('400', 'Regular', 400), I('700', 'Bold', 700, st=232, join=0.54, wid=1.12, fx=[('inline', dict(depth=40, gap=14))])]),
    # ---------------------------------------------------------------- wide, boxy, techno
    dict(name='Slabhouse', sample='CONCRETE', genre='Wide brutalist caps',
         feel=['bold', 'technical'], tags=['wide', 'brutalist', 'techno', 'square'], category='display',
         description='Extra-wide, square and blunt. Brutalist and techno headlines.',
         concept='Extended square sans: superelliptic near-square bowls, flat horizontal cuts, closed apertures and '
                 'a very wide stance; made for short all-caps words.',
         base=dict(st=212, wid=1.62, xh=520, ratio=0.80, sq=0.84, aperture=0.12, term='h', spacing=0.92, join=0.70, dot='square',
                   v=dict(R='straight')),
         instances=[I('400', 'Regular', 400), I('700', 'Bold', 700, st=262, wid=1.72, join=0.56)]),
    # ---------------------------------------------------------------- blackletter, spikes, drips
    dict(name='Nibgrave', sample='Old Town Brewery', genre='Blackletter-inspired display',
         feel=['nostalgic', 'tense'], tags=['blackletter', 'gothic', 'broad nib', 'beer'], category='display',
         description='Broken, broad-nib gothic forms that still read like a modern sans.',
         concept='A broad-nib pen at 40 degrees drawn on a chamfered skeleton: curves broken into straight facets, '
                 'diamond dots, pointed apexes and wedge feet, condensed like a textura.',
         base=dict(st=126, ratio=0.50, stress=0, chamfer=0.86, wid=0.72, xh=530, cap=710, serif='wedge', sl=22, sth=18,
                   apex='point', term=('cut', 45), dot='diamond', aperture=0.2, spacing=0.88, join=0.7, sq=0.62, fx=[('softcorner', dict(r=5, rin=9))]),
         instances=[I('400', 'Regular', 400), I('700', 'Bold', 700, st=160, ratio=0.46, join=0.62)]),
    dict(name='Syrupdrop', sample='Acid Summer', genre='Psychedelic melt and drip',
         feel=['playful', 'tense'], tags=['drip', 'melt', 'psychedelic', 'halloween', 'slime'], category='display',
         description='Heavy, swaying letters with drips running off bars and baseline.',
         concept='A heavy round sans with swollen strokes and a sideways sway, as if it is running; drips of '
                 'different lengths hang from the baseline and from bars and counters, ending in swollen drops, '
                 'some with a drop just letting go. Every second letter takes a differently dripping alternate.',
         base=dict(st=142, ratio=0.86, wid=1.06, sq=0.58, stemcap='round', term='round', diagcut='round', round_join=True,
                   aperture=0.42, xh=545, spacing=0.88, join=0.74, corner=10, softin=10, swell=0.22, alts=True,
                   v=dict(a=1, y='curve', e='slant'),
                   fx=[('smooth', dict(sigma=5)), ('drip', dict(wave=13, period=420, wfac=0.7, maxlen=245, rate=1.0, drops=0.45, maxn=4,
                                                                      nobase=['c', 'C', 's', 'S', 't', 'T', 'e', 'E', 'a', 'A']))]),
         instances=[I('400', 'Regular', 400)]),
    # ---------------------------------------------------------------- mono, pixel
    dict(name='Gatecode', sample='GATE 12 / BOARDING 06:45', genre='Soft-corner monospace',
         feel=['technical', 'calm'], tags=['mono', 'monospace', 'labels', 'techno'], category='mono',
         description='Monospaced with softened corners. Labels, tickets and tech captions.',
         concept='Monospace on a 600-unit cell: squared superelliptic curves with every corner softened, slashed zero, '
                 'square dots; wide letters are narrowed to the cell, narrow ones get serifs-free centring.',
         base=dict(st=90, ratio=0.92, wid=1.0, sq=0.80, aperture=0.28, term='h', mono=600, kern=0, corner=14, softin=4, dot='square',
                   xh=540, join=0.84, v=dict(zero='slash')),
         instances=[I('400', 'Regular', 400), I('700', 'Bold', 700, st=132, join=0.74)]),
    # ---------------------------------------------------------------- hand
    dict(name='Jollyhop', sample='Lemonade Stand', genre='Bubbly hand-brushed display',
         feel=['playful', 'friendly'], tags=['hand-drawn', 'brush', 'bubbly', 'quirky'], category='handwriting',
         description='Fat brush lettering that presses, swells and lifts. Lively and cheerful.',
         concept='A round brush with pressure: each stroke lands heavy, carries and lifts off thinner, with a '
                 'diagonal pen contrast, seeded wobble, letters that bounce off the baseline, and a second drawing of '
                 'every letter that alternates in a word so doubled letters never match.',
         base=dict(st=150, ratio=0.62, stress=-32, jitter=1.25, slant=5, stemcap='round', term='round', diagcut='round', round_join=True,
                   aperture=0.45, xh=548, wid=1.02, sq=0.55, spacing=0.88, join=0.80, seed=41, corner=6, softin=12,
                   brush=1.0, alts=True, v=dict(a=1, g=1, y='curve'), fx=[('rough', dict(amp=2.4, wave=62, marks=False)), ('smooth', dict(sigma=6))]),
         instances=[I('400', 'Regular', 400)]),
]


# Which reference sheet(s) showed the genre each family is built in (genre only; nothing was traced).
REFS = {
    'Polestack': [1, 4, 6], 'Gildmore': [1, 3], 'Razorquill': [1, 3, 5], 'Blimpwell': [2, 3, 6],
    'Cratemark': [2, 4], 'Deepset': [1, 2], 'Glintwire': [2, 6], 'Slabhouse': [1, 2, 6],
    'Nibgrave': [1, 3], 'Syrupdrop': [4, 6], 'Gatecode': [1, 3], 'Jollyhop': [1, 2, 4],
}
for _f in DISPLAY:
    _f['refs'] = REFS[_f['name']]


def slug(name):
    return name.lower().replace(' ', '-')


def params(fam, inst):
    p = dict(fam['base'])
    over = dict(inst['p'])
    if 'v' in over and 'v' in p:
        v = dict(p['v'])
        v.update(over.pop('v'))
        p['v'] = v
    p.update(over)
    return p
