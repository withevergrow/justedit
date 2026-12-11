"""JustEdit originals, display set 2 (November 2026).

Genres chosen from the owner's second reference set (justedit-media/font-references-2026-11-18/set2/9-11.webp,
about 27 commercial display faces). The sheets were studied for GENRE only: proportions, contrast, terminals,
rhythm and mood. Every outline here is constructed from scratch by set2/geo.py (rings, stems and quads), drawn
by hand on a pixel grid (set2/pixel_glyphs.py) or treated by set2/fx.py; nothing was traced, auto-vectorised or
measured from the references, no signature letter was recreated, and no name was reused.

Each family: name, genre, ref (reference image that showed the genre), sample, feel (fixed picker list), tags,
categories, description (one line), concept, uses, category (sans | serif | display | mono), engine
('geo' constructed | 'pixel' bitmap), base (shared parameters) and instances: key, style, weight class,
italic, parameter overrides.
"""


def I(key, style, wclass, italic=False, **p):
    return dict(key=key, style=style, wclass=wclass, italic=italic, p=p)


GEO_SANS = dict(engine='geo', sx=2.0, bowl='full', gterm='v', ratio=0.94, cap=700, xh=510, asc=740, desc=-200, wid=1.0,
                ap=48, ap_C=58, ap_e=40, ap_s=40, ap_r=52, ap_f=48, ap_j=50, ap_g=50, ap_G=36, ap_3=40, ap_2=30, ap_6=44,
                apexw=0.12, join=1.0, spacing=1.0, v={'a': 1, 'g': 1, 'j': 'straight', 'G': 'bar', 'R': 'diag', 'one': 'flag'},
                terms={'S': 'h', 's': 'h', 'dollar': 'h', 'section': 'h', 'two': 'flat', 'three': 'flat', 'five': 'flat', 'six': 'flat', 'nine': 'flat',
                       'question': 'flat', 'sterling': 'flat', 'J': 'flat', 'g': 'flat', 'germandbls': 'flat', 'ae': 'flat', 'longs': 'flat'})

SET2 = [
    # ------------------------------------------------------------------ geometric sans, hairline to black
    dict(name='Orbitline', genre='Geometric sans, hairline to black', ref=[9, 10],
         sample='Light travels in circles', category='sans', engine='geo',
         feel=['calm', 'elegant', 'bold'], tags=['geometric', 'circle', 'hairline', 'black', 'italic', 'brand', 'modern'],
         categories=['sans', 'geometric', 'display'],
         description='Pure circles and straight lines, from hairline to black, with italics.',
         concept='Geometric sans built from true circles and straight stems: single-storey a and g, straight j, '
                 'pointed apexes and vertical terminal cuts. Five weights from a 22-unit hairline to a black, '
                 'plus Italic and Black Italic (11 degree obliques).',
         uses=['Brand wordmarks', 'Fashion and beauty', 'Big quiet headlines'],
         base=dict(GEO_SANS),
         instances=[I('100', 'Thin', 100, st=22, ratio=1.0, apexw=0.0, dotr=1.6, markw=1.6, spacing=1.12, grow=0.4),
                    I('300', 'Light', 300, st=50, ratio=0.98, apexw=0.04, dotr=0.95, markw=1.1, spacing=1.06),
                    I('400', 'Regular', 400, st=84),
                    I('400i', 'Italic', 400, True, st=84, slant=11),
                    I('700', 'Bold', 700, st=132, ratio=0.9, grow=0.7, diag=0.88, ebarh=0.86, spacing=0.96),
                    I('900', 'Black', 900, st=174, ratio=0.86, grow=0.86, diag=0.8, xh=520, ebarh=0.72, spacing=0.92, two_r=0.33),
                    I('900i', 'Black Italic', 900, True, st=174, ratio=0.86, grow=0.86, diag=0.8, xh=520, ebarh=0.72, spacing=0.92,
                      two_r=0.33, slant=11)]),
    # ------------------------------------------------------------------ tight grotesk
    dict(name='Kantgrid', genre='Tight Swiss grotesk', ref=[9],
         sample='Form follows function', category='sans', engine='geo',
         feel=['trust', 'technical', 'bold'], tags=['grotesk', 'swiss', 'neo-grotesk', 'tight', 'corporate', 'industrial'],
         categories=['sans', 'grotesk'],
         description='Tight, squared Swiss grotesk. Crisp headlines for business and editorial.',
         concept='Neo-grotesk on squared ovals: D-shaped bowls on straight bars, horizontal terminals and closed '
                 'apertures, double-storey a, hooked t, spurred G and a large x-height, spaced tight for headlines.',
         uses=['Corporate headlines', 'Reports and decks', 'Signage'],
         base=dict(engine='geo', sx=2.35, bowl='half', bowlr=0.92, gterm='h', cap=700, xh=530, asc=730, desc=-200,
                   ratio=0.88, wid=0.96, ap=16, ap_e=14, ap_s=17, ap_a=18, ap_r=40, ap_f=26, ap_j=22, ap_g=22, ap_G=16,
                   ap_2=12, ap_3=16, ap_6=18, apexw=0.85, spacing=0.88, gbar=0.44,
                   v={'a': 2, 'g': 1, 'R': 'diag', 'G': 'spur', 't': 'hook', 'one': 'flag'}),
         instances=[I('400', 'Regular', 400, st=88),
                    I('700', 'Bold', 700, st=136, ratio=0.84, grow=0.7, ebarh=0.86, spacing=0.86),
                    I('900', 'Black', 900, st=174, ratio=0.8, grow=0.85, ebarh=0.75, diag=0.84, spacing=0.84, xh=540)]),
    # ------------------------------------------------------------------ rounded friendly bold
    dict(name='Pudgewell', genre='Friendly rounded bold sans', ref=[11],
         sample='Hello, sunshine!', category='sans', engine='geo',
         feel=['friendly', 'playful', 'bold'], tags=['rounded', 'soft', 'friendly', 'bold', 'kids', 'food', 'sticker'],
         categories=['sans', 'rounded', 'display'],
         description='Soft-cornered, chunky and warm. Made for stickers, snacks and kids.',
         concept='A plump grotesk with every corner rounded by a third of the stem: short ascenders, big x-height, '
                 'horizontal terminals and slightly squared bowls. Pairs with the Puffy sticker and Chrome '
                 'bubble text styles (outline plus hard offset shadow).',
         uses=['Stickers and packaging', 'Kids and food', 'Social posts'],
         base=dict(engine='geo', sx=2.3, bowl='half', bowlr=0.95, gterm='h', cap=700, xh=560, asc=730, desc=-190,
                   ratio=0.9, wid=1.04, ap=20, ap_e=18, ap_s=20, ap_a=22, ap_r=44, ap_f=30, ap_j=30, ap_g=30, ap_G=20,
                   ap_2=16, ap_3=20, ap_6=22, apexw=0.9, spacing=0.94, v={'a': 2, 'g': 1, 'R': 'diag', 't': 'hook'}),
         instances=[I('400', 'Regular', 400, st=112, corner=40, softin=6, grow=0.6),
                    I('700', 'Bold', 700, st=150, corner=56, softin=8, ratio=0.86, grow=0.75, ebarh=0.82, spacing=0.92),
                    I('900', 'Black', 900, st=186, corner=70, softin=10, ratio=0.82, grow=0.9, ebarh=0.72, diag=0.84,
                      spacing=0.9, xh=570)]),
    # ------------------------------------------------------------------ ultra-tall condensed
    dict(name='Stiltline', genre='Ultra-tall condensed sans', ref=[9],
         sample='TALL ORDERS', category='sans', engine='geo',
         feel=['elegant', 'technical', 'calm'], tags=['condensed', 'compressed', 'tall', 'narrow', 'poster', 'fashion'],
         categories=['sans', 'condensed', 'display'],
         description='Very tall and narrow, stadium-shaped bowls. Fills a column with one word.',
         concept='Compressed sans with an 800-unit cap height on the shared metrics: flat-sided stadium bowls, '
                 'horizontal cuts and a moderate stem, so it stays light and elegant where most condensed faces go black.',
         uses=['Fashion and music posters', 'Tall narrow layouts', 'Magazine headlines'],
         base=dict(engine='geo', sx=4.2, bowl='half', bowlr=0.6, gterm='h', cap=790, xh=600, asc=810, desc=-170,
                   ratio=0.9, wid=0.50, ap=14, ap_e=12, ap_s=15, ap_a=16, ap_r=40, ap_f=24, ap_j=22, ap_g=22, ap_G=14,
                   ap_2=10, ap_3=14, ap_6=14, apexw=0.8, spacing=0.92, grow=0.25, spaceadv=150, xd=1.1, archr=0.75, two_r=0.26,
                   v={'a': 2, 'g': 1, 'R': 'leg', 'G': 'spur', 't': 'plain', 'Q': 'tail'}),
         instances=[I('400', 'Regular', 400, st=68),
                    I('700', 'Bold', 700, st=106, ratio=0.86, grow=0.32, ebarh=0.85, spacing=0.9)]),
    # ------------------------------------------------------------------ chunky with dot counters
    dict(name='Buttonhead', genre='Chunky black with dot counters', ref=[10],
         sample='BIG BOLD BAKERY', category='display', engine='geo',
         feel=['bold', 'playful', 'friendly'], tags=['black', 'chunky', 'dot counters', 'poster', 'cartoon', 'retro'],
         categories=['display', 'sans', 'black'],
         description='Wide and ultra-black, with counters shrunk to little ovals.',
         concept='A wide black grotesk whose counters are closed up and punched again as small horizontal ovals at '
                 'their centre, like buttonholes; open letters keep a narrow aperture. Bold and an even blacker Black.',
         uses=['Bold posters', 'Packaging', 'Logos and badges'],
         base=dict(engine='geo', sx=2.5, bowl='half', bowlr=1.0, gterm='h', cap=700, xh=560, asc=730, desc=-180,
                   ratio=0.88, wid=1.12, ap=12, ap_e=10, ap_s=14, ap_a=14, ap_r=38, ap_f=24, ap_j=24, ap_g=24, ap_G=12,
                   ap_2=10, ap_3=12, ap_6=14, apexw=1.1, spacing=0.86, diag=0.86, ebarh=0.7, two_r=0.34,
                   v={'a': 2, 'g': 1, 'R': 'diag', 't': 'plain'},
                   fx2=[('dotcounter', {'rx': 0.48, 'ry': 0.26})]),
         instances=[I('700', 'Bold', 700, st=176, grow=0.95),
                    I('900', 'Black', 900, st=194, grow=1.05, ratio=0.84, fx2=[('dotcounter', {'rx': 0.44, 'ry': 0.22})])]),
    # ------------------------------------------------------------------ retro display with notched joins
    dict(name='Kerfline', genre='Retro wide display with notched joins', ref=[9],
         sample='SUPER RETRO', category='display', engine='geo',
         feel=['nostalgic', 'bold', 'urgent'], tags=['retro', 'ink traps', 'notched', 'wide', 'heavy', '70s', 'poster'],
         categories=['display', 'sans', 'retro'],
         description='Heavy, squarish and wide, with narrow notches cut into its joins.',
         concept='A heavy squared grotesk with deep, narrow V-notches cut into every inside corner (the crotch of A, '
                 'V, N, M, K and the joins of bowls), the way retro display type keeps its joins open at big sizes.',
         uses=['Retro posters', 'Merch and apparel', 'Event titles'],
         base=dict(engine='geo', sx=3.4, bowl='half', bowlr=0.85, gterm='h', cap=700, xh=560, asc=730, desc=-180,
                   ratio=0.84, wid=1.12, ap=12, ap_e=10, ap_s=14, ap_a=14, ap_r=36, ap_f=22, ap_j=22, ap_g=22, ap_G=12,
                   ap_2=10, ap_3=12, ap_6=14, apexw=1.0, spacing=0.84, diag=0.86, ebarh=0.74, two_r=0.34,
                   v={'a': 2, 'g': 1, 'R': 'leg', 'G': 'spur', 't': 'plain'},
                   fx2=[('notch', {'depth': 0.46, 'spread': 24, 'max_angle': 58})]),
         instances=[I('400', 'Regular', 400, st=150, grow=0.85),
                    I('700', 'Bold', 700, st=190, grow=0.95, ratio=0.8, fx2=[('notch', {'depth': 0.42, 'spread': 24, 'max_angle': 58})])]),
    # ------------------------------------------------------------------ boxy semi-condensed poster caps
    dict(name='Billbox', genre='Boxy semi-condensed poster caps', ref=[9],
         sample='BIG STAGE NIGHT', category='display', engine='geo',
         feel=['bold', 'urgent', 'technical'], tags=['boxy', 'square', 'poster', 'condensed', 'blocky', 'sport', 'caps'],
         categories=['display', 'sans', 'condensed'],
         description='Square-cut, heavy and semi-condensed. Shouts from a billboard.',
         concept='Letters cut from near-rectangles: superellipse bowls so square they read as boxes with small inner '
                 'radii, slot-like counters, flat apexes and horizontal cuts. The lowercase follows the same boxes.',
         uses=['Sport and events', 'Sale posters', 'Streetwear'],
         base=dict(engine='geo', sx=9.0, bowl='half', bowlr=0.55, gterm='h', cap=700, xh=560, asc=730, desc=-180,
                   ratio=0.92, wid=0.80, ap=8, ap_e=8, ap_s=12, ap_a=12, ap_r=30, ap_f=20, ap_j=18, ap_g=18, ap_G=10,
                   ap_2=8, ap_3=10, ap_6=10, apexw=1.4, spacing=0.86, diag=0.9, two_r=0.36, archr=0.8, corner=4, softin=3,
                   dot='square', v={'a': 2, 'g': 1, 'R': 'leg', 'G': 'spur', 't': 'plain', 'M': 'vertical', 'Q': 'tail'}),
         instances=[I('400', 'Regular', 400, st=150, grow=0.75, ebarh=0.8),
                    I('700', 'Bold', 700, st=188, grow=0.85, ratio=0.88, ebarh=0.72)]),
    # ------------------------------------------------------------------ woodcut
    dict(name='Hewnblock', genre='Woodcut notched block display', ref=[11],
         sample='GOOD EVENING', category='display', engine='geo',
         feel=['nostalgic', 'tense', 'bold'], tags=['woodcut', 'wood type', 'rough', 'blocky', 'western', 'print', 'grunge'],
         categories=['display', 'textured'],
         description='Wide blocky letters with chipped, hand-cut edges like wood type.',
         concept='Wide, heavy, squared letters treated like cut wood: seeded triangular bites along every edge and '
                 'chipped corners, different on each letter, while the counters stay clean so words still read.',
         uses=['Film and gig posters', 'Craft beer and food', 'Western and folk'],
         base=dict(engine='geo', sx=6.0, bowl='half', bowlr=0.7, gterm='h', cap=700, xh=560, asc=730, desc=-180,
                   ratio=0.9, wid=1.08, ap=10, ap_e=10, ap_s=12, ap_a=12, ap_r=32, ap_f=20, ap_j=20, ap_g=20, ap_G=10,
                   ap_2=8, ap_3=10, ap_6=12, apexw=1.4, spacing=0.88, diag=0.9, two_r=0.36, dot='square',
                   v={'a': 2, 'g': 1, 'R': 'leg', 'G': 'spur', 't': 'plain'},
                   fx2=[('woodcut', {'seed': 5})]),
         instances=[I('400', 'Regular', 400, st=164, grow=0.85, ebarh=0.78),
                    I('700', 'Bold', 700, st=200, grow=0.95, ratio=0.86, ebarh=0.72, fx2=[('woodcut', {'seed': 9})])]),
    # ------------------------------------------------------------------ pixel
    dict(name='Tessbit Mono', genre='Pixel monospace', ref=[10],
         sample='PLAYER 1 READY', category='mono', engine='pixel',
         feel=['technical', 'playful', 'nostalgic'], tags=['pixel', 'bitmap', 'mono', 'monospace', 'retro', 'gaming', '8-bit'],
         categories=['mono', 'display', 'pixel'],
         description='Crisp pixel monospace on a 5 by 7 grid. Games, tech and retro.',
         concept='Drawn cell by cell on a five-by-seven grid with stepped corners, every glyph six cells wide. '
                 'Regular uses one-cell strokes; Bold widens each cell by two fifths.',
         uses=['Gaming and esports', 'Tech launches', 'Retro labels'],
         base=dict(pixel='square'),
         instances=[I('400', 'Regular', 400), I('700', 'Bold', 700, pixel='bold', grow=0.42)]),
    dict(name='Tessbit Dot', genre='Dot-matrix display', ref=[10],
         sample='NOW BOARDING', category='mono', engine='pixel',
         feel=['technical', 'nostalgic', 'calm'], tags=['dot matrix', 'led', 'pixel', 'mono', 'departure board', 'signage'],
         categories=['mono', 'display', 'pixel'],
         description='Round LED dots on the Tessbit grid. Departure boards and signs.',
         concept='The Tessbit Mono bitmaps drawn as round dots, like an LED or dot-matrix sign.',
         uses=['Transit and event signs', 'Tickets', 'Tech captions'],
         base=dict(pixel='dot'),
         instances=[I('400', 'Regular', 400)]),
]


def slug(name):
    return name.lower().replace(' ', '-')


def params(fam, inst):
    p = dict(fam['base'])
    over = dict(inst['p'])
    for key in ('v', 'terms'):
        if key in over and key in p and p[key] is not None:
            v = dict(p[key])
            v.update(over.pop(key))
            p[key] = v
    p.update(over)
    return p
