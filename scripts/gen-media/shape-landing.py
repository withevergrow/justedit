"""Writes svg-shape-generator/index.html, the landing page of the SVG Shape Generator, from assets/data/shapes/art.json
(made by scripts/gen-media/shape-art.js). The page sits in the site shell like the home page: the menu and the floating
pill header (<header class="le-top" data-fill>, filled by app.js) around <main class="le-content">. The footer is copied
from qr-code-generator/index.html, so scripts/build-pages.js keeps it in step like on every tool page. Run from the repo root:
    python scripts/gen-media/shape-landing.py
"""
import json, re, html
ROOT = '.'
art = json.load(open(ROOT + '/assets/data/shapes/art.json', encoding='utf8'))
A = {a['id']: a for a in art['art']}
src = open(ROOT + '/qr-code-generator/index.html', encoding='utf8').read()
head = src[:src.index('<script type="application/ld+json">')]
footer = src[src.index('<!-- BEGIN site footer -->'):src.index('<!-- END site footer -->') + len('<!-- END site footer -->')]
esc = lambda s: html.escape(s, quote=True)

TITLE = 'Free SVG Shape Generator: Squircles, Blobs, Bauhaus Tiles | JustEdit'
DESC = 'Make shapes for posters, flyers and posts: blobs, stars, squircles, Bauhaus tiles and more. Download SVG or PNG, or add them to a design. Free and offline.'
head = re.sub(r'<title>.*?</title>', '<title>' + TITLE + '</title>', head)
head = re.sub(r'<meta name="description" content="[^"]*">', '<meta name="description" content="' + DESC + '">', head)
head = re.sub(r'<meta name="keywords" content="[^"]*">', '<meta name="keywords" content="svg shape generator, shape generator, squircle generator, blob generator, bauhaus pattern generator, geometric shapes svg, spirograph generator, superformula, phyllotaxis, voronoi svg, abstract shapes, cool shapes, svg shapes free">', head)
head = head.replace('https://justedit.io/qr-code-generator/', 'https://justedit.io/svg-shape-generator/')
head = re.sub(r'<meta property="og:title" content="[^"]*">', '<meta property="og:title" content="SVG Shape Generator: shapes from equations">', head)
head = re.sub(r'<meta property="og:description" content="[^"]*">', '<meta property="og:description" content="Squircles, spirographs, sunflower spirals, Voronoi, Chladni figures, Cool shapes and Bauhaus tile sets, mixed in layers and saved as clean SVG. Made on your device.">', head)
head = re.sub(r'<meta property="og:image" content="[^"]*">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">', '<meta property="og:image" content="https://justedit.io/assets/photos/shapes/posters/shp-bauhaus-talks.webp">', head)
head = head.replace('<link rel="stylesheet" href="../assets/css/qr.css">', '<link rel="stylesheet" href="../assets/css/shape-landing.css">')
head = head.replace('<link rel="manifest"', '<link rel="preload" as="image" href="../assets/photos/shapes/clip-shape-poster.webp" fetchpriority="high">\n<link rel="manifest"')

# Hero depth scene: [art id, x %, y %, width px, layer (0 far, 1 mid, 2 near), turn deg, float seconds]
# Hero: a few generated shapes around the demo frame: [art id, x %, y % of the stage, width px, layer (0 far, 1 mid, 2 near), turn deg, float seconds]
SCENE = [
    ('leaf-mint', 30, -3, 70, 0, 18, 9), ('gear-cobalt', 101, 40, 64, 0, 0, 14), ('ring-teal', -2, 62, 60, 0, 20, 8),
    ('star-gold', 96, -2, 90, 1, -10, 8), ('burst-coral', -1, 82, 88, 1, 14, 8), ('dome-sun', 62, -3, 70, 1, 0, 9),
    ('flower-pink', -3, 8, 128, 2, -6, 9), ('squircle-violet', 99, 80, 112, 2, 8, 11)
]
def scene():
    out = []
    for layer in (0, 1, 2):
        items = []
        for (i, x, y, w, l, r, d) in SCENE:
            if l != layer: continue
            a = A[i]
            h = round(w * a['h'] / a['w'])
            items.append('<span class="sg-obj" style="--x:%s%%;--y:%s%%;--w:%spx;--r:%sdeg;--d:%ss"><img src="../%s" alt="" width="%d" height="%d" decoding="async" loading="lazy"></span>'
                         % (x, y, w, r, d, a['img'], w, h))
        out.append('<div class="sg-layer" data-depth="%s">%s</div>' % ((0.25, 0.55, 1)[layer], ''.join(items)))
    return '\n        '.join(out)

FAM_ORDER = ['tiles', 'pieces', 'cool', 'squircle', 'superformula', 'star', 'gear', 'flower', 'rose', 'lissajous', 'harmonograph', 'spiro', 'spiral', 'phyllotaxis', 'voronoi', 'reaction', 'metaballs', 'blob', 'topo', 'interference', 'chladni', 'standing', 'moire', 'fractal']
F = {f['id']: f for f in art['families']}
def fam_cards():
    out = []
    for fid in FAM_ORDER:
        f = F[fid]
        link = 'studio/?preset=' + f['preset'] if f['preset'] else 'studio/'
        out.append('<li class="sg-fam"><a href="%s"><span class="sg-fam-pic"><img src="../%s" alt="" width="%d" height="%d" loading="lazy" decoding="async"></span><span class="sg-fam-t"><b>%s</b><small>Good for %s</small></span></a></li>'
                   % (link, f['img'], f['w'], f['h'], esc(f['name']), esc(FAMILY_INFO[fid][2].lower())))
    return '\n        '.join(out)


FAMILY_INFO = {
    'tiles': ('A grid of matching pieces turned in quarter steps', 'Bauhaus and Swiss poster design', 'Patterns, backgrounds, brand graphics'),
    'pieces': ('Quarter and half circles, leaves, drops and arches on one cell size', 'Modular type and tile design', 'Icons, logos, repeat patterns'),
    'cool': ('57 flat shapes from the Coolshapes set (MIT)', 'Vijay Verma, 2023', 'Stickers, accents, social posts'),
    'squircle': ('|x/a|ⁿ + |y/b|ⁿ = 1', 'Gabriel Lamé, 1818', 'App icons, cards, soft buttons'),
    'superformula': ('r(φ) = (|cos(mφ/4)|^n₂ + |sin(mφ/4)|^n₃)^(−1/n₁)', 'Johan Gielis, 2003', 'Badges, organic stars, logos'),
    'star': ('Points alternating between two radii', 'Regular polygon geometry', 'Ratings, badges, sale stickers'),
    'gear': ('A ring of trapezoid teeth around a disc', 'Mechanical drawing', 'Settings icons, industrial themes'),
    'flower': ('r(θ) = 1 − d + d·|cos(nθ/2)|^(1/s)', 'Polar curves', 'Florals, scalloped frames, badges'),
    'rose': ('r = cos(kθ), k = n/d', 'Guido Grandi, 1723', 'Mandalas, lace, ornaments'),
    'lissajous': ('x = sin(at + δ), y = sin(bt)', 'Jules Lissajous, 1857', 'Line art, tech and audio visuals'),
    'harmonograph': ('Damped sums of pendulum swings', 'Victorian drawing machines, 1840s', 'Elegant line art, music posters'),
    'spiro': ('Hypotrochoids and epitrochoids from two gear sizes', 'Spirograph toy, 1965; curves known since the 1600s', 'Guilloche, certificates, patterns'),
    'spiral': ('Golden r = φ^(2θ/π), Archimedes r = aθ, Fermat r = a√θ', 'Archimedes, Fermat, Bernoulli', 'Logos, hypnotic backgrounds'),
    'phyllotaxis': ('θₖ = k · 137.508°, rₖ = c√k', 'Helmut Vogel, 1979', 'Dot patterns, halftone, nature themes'),
    'voronoi': ('Each point belongs to its nearest seed', 'Georgy Voronoi, 1908', 'Mosaics, pebbles, maps'),
    'reaction': ('Gray–Scott reaction–diffusion', 'Alan Turing, 1952', 'Coral, animal prints, organic textures'),
    'metaballs': ('Σ rᵢ²/|x − cᵢ|² = threshold', 'Jim Blinn, 1982', 'Liquid blobs, gooey shapes'),
    'blob': ('A smooth Catmull–Rom curve through random radii', 'Spline curves', 'Website blobs, backgrounds'),
    'topo': ('Contours of layered noise', 'Topographic maps', 'Outdoor, travel and map designs'),
    'interference': ('ψ(x) = Σ cos(2π|x − sᵢ|/λ)', 'Thomas Young, 1801', 'Op-art, ripple backgrounds'),
    'chladni': ('cos(nπx)cos(mπy) − cos(mπx)cos(nπy) = 0', 'Ernst Chladni, 1787', 'Music, sound and science visuals'),
    'standing': ('y = A·sin(kπx)·cos(ωt)', 'String vibration, 1700s', 'Audio, wave and retro designs'),
    'moire': ('Two near-identical line sets overlaid', 'Optical art', 'Op-art, tech backgrounds'),
    'fractal': ('L-system rewriting, drawn by a turtle', 'Aristid Lindenmayer, 1968; Helge von Koch, 1904', 'Snowflakes, ferns, mazes'),
}
def family_rows():
    return '\n          '.join('<tr><th scope="row"><a href="%s">%s</a></th><td><code>%s</code></td><td>%s</td><td>%s</td></tr>' % (
        'studio/?preset=' + F[fid]['preset'] if F[fid]['preset'] else 'studio/', esc(F[fid]['name']), esc(FAMILY_INFO[fid][0]), esc(FAMILY_INFO[fid][1]), esc(FAMILY_INFO[fid][2])) for fid in FAM_ORDER)

MIX_SHOW = ['mix-bauhaus-burst', 'mix-wave-dome', 'mix-topo-bloom', 'mix-seed-squircle', 'mix-flower-field', 'mix-chladni-sun', 'mix-fern-arch', 'mix-pendulum-stars']
M = {m['id']: m for m in art['mixes']}
def mix_cards():
    out = []
    for k, mid in enumerate(MIX_SHOW):
        m = M[mid]
        size = ''
        out.append('<li class="sg-mix-card%s"><a href="studio/?mix=%s"><img src="../%s" alt="%s: a style mix" width="%d" height="%d" loading="lazy" decoding="async"><span class="sg-mix-t"><b>%s</b><small>%s</small></span></a></li>'
                   % (size, mid, m['img'], esc(m['name']), m['w'], m['h'], esc(m['name']), esc(m['note'])))
    return '\n        '.join(out)
RULES = [
    ('Line against mass', 'A fine line drawing needs one solid shape to anchor it, or the eye has nowhere to land.', 'mix-topo-bloom'),
    ('One warm accent', 'Keep the palette cool and give a single shape the only warm colour. That shape becomes the focus.', 'mix-bauhaus-burst'),
    ('Scale contrast', 'Repeat a shape small as texture, then show the same shape once, huge.', 'mix-flower-field'),
    ('Shared geometry', 'Pair families built from the same curve, like quarter-circle arches and the golden spiral.', 'mix-arches-spiral'),
]
def rule_cards():
    out = []
    for k, (t, d, mid) in enumerate(RULES):
        m = M[mid]
        out.append('<li><a href="studio/?mix=%s"><img src="../%s" alt="" width="%d" height="%d" loading="lazy" decoding="async"><span class="sg-rule-n">%02d</span><b>%s</b><span class="sg-rule-d">%s</span><span class="sg-rule-see">See it: %s</span></a></li>'
                   % (mid, m['img'], m['w'], m['h'], k + 1, esc(t), esc(d), esc(m['name'])))
    return '\n        '.join(out)

CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>'
ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
def icon(d):
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'
PRIVACY = 'Works offline. Your bills, IDs, and photos never leave your device.'

# The demo clip in the hero: recorded from the real Design Studio by scripts/gen-media/record-page-clips.js shape-poster
# (scripts/gen-media/clips/shape-poster.js). A still of its first frame shows until it plays, and instead of it under
# reduced motion or Save-Data.
CLIP = {'video': 'assets/media/shapes/clip-shape-poster', 'still': 'assets/photos/shapes/clip-shape-poster.webp', 'w': 960, 'h': 600,
        'about': 'Screen recording: a poster is open in the Design Studio; the shape studio opens, a flower shape is picked, its petals and colours are changed, it is added to the poster, and the poster is downloaded.'}

posters = json.load(open(ROOT + '/assets/data/shapes/posters.json', encoding='utf8'))
def poster_cards():
    out = []
    for k, p in enumerate(posters):
        href = 'studio/?tool=templates&q=' + p['title'].replace(' ', '+') if p.get('template') else 'studio/'
        out.append('<li class="sg-poster"><a href="../%s"><span class="sg-poster-pic"><img src="../%s" alt="%s, a %s made with generated shapes" width="540" height="%d" loading="%s" decoding="async"></span>'
                   '<span class="sg-poster-t"><b>%s</b><small>%s</small><span class="sg-go">Use this template%s</span></span></a></li>'
                   % (esc(href), p['img540'], esc(p['title']), esc(p['kind'].lower()), round(540 * p['h'] / p['w']), 'eager' if k < 4 else 'lazy', esc(p['title']), esc(p['kind']), ARROW))
    return '\n          '.join(out)

EXPORTS = [
    ('Download SVG', 'Sharp at any size, for websites, print shops and cutting machines.', '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
    ('Download PNG', 'A picture up to 4096 px wide, for documents, slides and chats.', '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m20.5 16-5-5-8 8.5"/>'),
    ('Copy SVG code', 'Paste the shape straight into a web page or an app.', '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
    ('Add to a design', 'Opens the Design Studio with your shape as a layer, next to your text and photos.', '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M12 8v8M8 12h8"/>'),
]
def export_cards():
    return '\n          '.join('<li class="k-card sg-out"><span class="sg-out-ic">%s</span><h3>%s</h3><p>%s</p></li>' % (icon(d), esc(t), esc(s)) for t, s, d in EXPORTS)

FAQ = [
    ('What can I make with the shape generator?', 'Posters, flyers, menus, invitations, social media posts, shop signs, logos and website backgrounds. Make a shape, then add it to a template in the Design Studio, or download it as an SVG or PNG and use it anywhere.'),
    ('Is the shape generator free?', 'Yes. It is free, with no account, no watermark and no limit on downloads.'),
    ('Does it work offline?', 'Yes. After your first visit the shape studio keeps working without a connection. Every shape is drawn in your browser, so nothing is uploaded.'),
    ('Can I use the shapes in my own work?', 'Yes. The shapes are generated on your device from your settings, so what you download is yours to use in personal and commercial projects, with no credit needed. The Cool shapes style comes from an open set under the MIT licence, which also allows commercial use.'),
    ('How do I put a shape on a poster?', 'Open a poster template in the Design Studio, then go to Elements, Shapes and choose Open the shape studio. Pick a style, change it until it looks right and press Add to design. The shape lands on your poster as a layer you can move and resize.'),
    ('What is the difference between SVG and PNG?', 'An SVG is drawn from instructions, so it stays sharp at any size and stays small. Use it for websites, print and cutting machines. A PNG is a picture made of pixels. Use it for documents, slides and chat apps that do not take SVG.'),
    ('Is the SVG safe to put on a website?', 'Yes. The file holds only shapes, at most a few gradients and an optional background rectangle. It has no scripts, fonts or outside links, and opens in any browser, design app or code editor.'),
    ('What is a style mix?', 'Two to six shape styles stacked on one frame, such as a Bauhaus grid with a sunburst badge, or contour lines around a solid blob. Each layer keeps its own place, fading and blend, and every layer stays editable in the studio.'),
    ('How do I make a Bauhaus-style pattern?', 'Open Geometric tiles in the studio. Set the columns and rows, pick a piece set, and change Big tiles and Coloured cells until the balance looks right. Tile pieces repeats any single piece up to 100 times, in turn or shuffled.'),
    ('How do I get the same shape again?', 'Shapes that use randomness have a Variation number. The same style, settings and Variation always draw the same shape. Save it with the star and it stays in Saved on this device.'),
    ('What is a squircle, and how do I make one?', 'A squircle is a shape between a square and a circle, used for app icons and soft cards. Open Superellipse in the studio, set the roundness between 4 and 5, and download the SVG.'),
    ('How do I make a blob shape for a website?', 'Open Organic blobs, pick how many points and how much wobble you want, press Variation until you like it, and download the SVG or copy the SVG code into your page. Metaballs give a more liquid blob.'),
]
STEPS = [
    ('Pick a shape style', 'Open the shape studio and choose a style: stars, flowers, blobs, tiles, spirals and more. Every option shows a small picture of what it does.'),
    ('Tweak it', 'Move the sliders to change petals, points, roundness or spacing. Pick colours, a fill and an outline. The shape redraws as you go.'),
    ('Add it to a poster and download', 'Press Add to design to place it on a poster in the Design Studio, or download it as an SVG or PNG.'),
]
faq_html = '\n      '.join('<details><summary>%s</summary><p>%s</p></details>' % (esc(q), esc(a)) for q, a in FAQ)
steps_html = '\n          '.join('<li class="k-card sg-step"><span class="sg-step-n" aria-hidden="true">%d</span><h3>%s</h3><p>%s</p></li>' % (i + 1, esc(a), esc(b)) for i, (a, b) in enumerate(STEPS))

ld = {"@context": "https://schema.org", "@graph": [
    {"@type": "WebApplication", "name": "SVG Shape Generator", "url": "https://justedit.io/svg-shape-generator/", "applicationCategory": "DesignApplication", "operatingSystem": "Any (browser-based)", "browserRequirements": "Requires JavaScript", "isAccessibleForFree": True, "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}, "description": DESC, "datePublished": "2026-11-25", "dateModified": "2026-11-26", "screenshot": "https://justedit.io/" + CLIP['still'], "publisher": {"@id": "https://justedit.io/#org"}, "about": {"@id": "https://justedit.io/svg-shape-generator/#families"},
     "featureList": ["Shapes for posters, flyers, menus, invitations and social posts", "24 shape styles: stars, flowers, blobs, squircles, spirals, Bauhaus tiles and more", "Style mixes: two to six styles layered on one frame", "Add a shape to a design in the Design Studio", "Download SVG or PNG up to 4096 px, or copy the SVG code", "Free, no account, no watermark", "Works offline; nothing is uploaded"]},
    {"@type": "VideoObject", "name": "Make a shape and add it to a poster", "description": CLIP['about'], "thumbnailUrl": "https://justedit.io/" + CLIP['still'], "contentUrl": "https://justedit.io/" + CLIP['video'] + ".mp4", "uploadDate": "2026-11-26", "duration": "PT20S"},
    {"@type": "HowTo", "name": "How do I make a shape and put it on a poster?", "totalTime": "PT1M", "step": [{"@type": "HowToStep", "position": i + 1, "name": a, "text": b} for i, (a, b) in enumerate(STEPS)]},
    {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in FAQ]},
    {"@type": "ItemList", "name": "Poster templates made with shapes", "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": p['title'], "image": "https://justedit.io/" + p['img'], "url": "https://justedit.io/studio/?tool=templates&q=" + p['title'].replace(' ', '+')} for i, p in enumerate(posters)]},
    {"@type": "DefinedTermSet", "@id": "https://justedit.io/svg-shape-generator/#families", "name": "Shape styles of the SVG Shape Generator", "hasDefinedTerm": [{"@type": "DefinedTerm", "name": F[fid]['name'], "description": FAMILY_INFO[fid][0] + '. Origin: ' + FAMILY_INFO[fid][1] + '. Good for: ' + FAMILY_INFO[fid][2] + '.', "url": "https://justedit.io/svg-shape-generator/" + ('studio/?preset=' + F[fid]['preset'] if F[fid]['preset'] else 'studio/')} for fid in FAM_ORDER]},
    {"@type": "ItemList", "name": "Style mixes", "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": M[mid]['name'], "description": M[mid]['note'], "url": "https://justedit.io/svg-shape-generator/studio/?mix=" + mid} for i, mid in enumerate(MIX_SHOW)]},
    {"@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": 1, "name": "JustEdit", "item": "https://justedit.io/"}, {"@type": "ListItem", "position": 2, "name": "Image tools", "item": "https://justedit.io/#image"}, {"@type": "ListItem", "position": 3, "name": "SVG Shape Generator", "item": "https://justedit.io/svg-shape-generator/"}]}]}

PLAY = '<svg class="sg-i-play" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 4.5v15l12-7.5z"/></svg><svg class="sg-i-pause" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'

main = f'''<main id="main" class="le-content sg">
  <section class="sg-hero" aria-labelledby="tl-title">
    <div class="sg-aura" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="sg-topo" aria-hidden="true"></div>
    <div class="sg-hero-in sg-wrap">
      <div class="sg-hero-copy">
        <nav class="breadcrumbs sg-crumbs" aria-label="Breadcrumb"><a href="../">Home</a> › <a href="../#image">Image tools</a> › SVG Shape Generator</nav>
        <h1 id="tl-title">Make shapes for your posters <em>in a few taps.</em></h1>
        <p class="sg-alt">A free SVG shape generator: blobs, stars, squircles, Bauhaus tiles and 20 more styles.</p>
        <p class="sg-lead">Pick a style, move a slider until it looks right, then put it on a poster or download it as SVG or PNG.</p>
        <div class="sg-ctas"><a class="btn btn-primary btn-lg sg-cta" href="studio/" data-sg-cta><span>Open <span class="sg-wide">the </span>shape studio</span>{ARROW}</a><a class="btn btn-ghost btn-lg sg-ghost" href="#posters"><span>See poster ideas</span></a></div>
        <ul class="sg-trust" aria-label="Free and private"><li>{CHECK}Free, no account</li><li>{CHECK}{PRIVACY}</li></ul>
      </div>
      <figure class="sg-stage">
        <div class="sg-depth" data-depth-scene aria-hidden="true">
          {scene()}
        </div>
        <div class="sg-demo" data-sg-demo>
          <img class="sg-demo-still" src="../{CLIP['still']}" width="{CLIP['w']}" height="{CLIP['h']}" alt="The Design Studio with a poster open and a flower shape added to it" decoding="async" fetchpriority="high">
          <video class="sg-demo-vid" muted playsinline loop preload="none" width="{CLIP['w']}" height="{CLIP['h']}" data-sg-video="../{CLIP['video']}" aria-label="{esc(CLIP['about'])}"></video>
          <button type="button" class="sg-vbtn" data-sg-vbtn aria-pressed="false" hidden>{PLAY}<span>Pause demo</span></button>
        </div>
        <figcaption class="sg-demo-cap">Pick a style, tweak it, add it to a poster, download.</figcaption>
      </figure>
    </div>
  </section>

  <section class="sg-sec sg-wrap" id="posters" aria-labelledby="sg-post-t">
    <div class="k-section-head">
      <p class="k-label">Poster ideas</p>
      <h2 class="k-title" id="sg-post-t">What can I make with these shapes?</h2>
      <p class="k-lead">Posters, flyers, menus and social posts. Each one below is a ready template in the Design Studio: open it, change the words and photos, and download.</p>
    </div>
    <ul class="sg-posters">
          {poster_cards()}
    </ul>
  </section>

  <section class="sg-sec sg-wrap" id="how" aria-labelledby="sg-how-t">
    <div class="k-section-head">
      <p class="k-label">How it works</p>
      <h2 class="k-title" id="sg-how-t">How does the shape generator work?</h2>
      <p class="k-lead sg-answer-p"><strong>You choose a shape style and move sliders to change it.</strong> The generator redraws the shape from a formula each time, so it stays sharp at any size. When it looks right, you add it to a design or download it.</p>
    </div>
    <ol class="sg-steps">
          {steps_html}
    </ol>
  </section>

  <section class="sg-sec sg-band" id="families" aria-labelledby="sg-fams-t">
    <div class="sg-wrap">
      <div class="k-section-head">
        <p class="k-label">Shape styles</p>
        <h2 class="k-title" id="sg-fams-t">Which shape styles can I choose?</h2>
        <p class="k-lead">24 styles, from simple stars and rounded squares to patterns found in nature. Each one has its own sliders. Tap a style to start from it.</p>
      </div>
      <ul class="sg-fams">
        {fam_cards()}
      </ul>
    </div>
  </section>

  <section class="sg-sec sg-wrap" id="mixes" aria-labelledby="sg-mix-t">
    <div class="k-section-head">
      <p class="k-label">Style mixes</p>
      <h2 class="k-title" id="sg-mix-t">Can I combine two shape styles?</h2>
      <p class="k-lead sg-answer-p"><strong>Yes. A style mix stacks two to six styles on one frame</strong>, each placed, faded and blended on its own. The mixes below follow four simple rules that make shapes look good together.</p>
    </div>
    <ol class="sg-rules">
        {rule_cards()}
    </ol>
    <ul class="sg-mixes">
        {mix_cards()}
    </ul>
  </section>

  <section class="sg-sec sg-wrap sg-tiles" id="tiles" aria-labelledby="sg-tiles-t">
    <div class="sg-tiles-card">
      <div class="sg-tiles-copy">
        <p class="k-label">Tile patterns</p>
        <h2 class="k-title" id="sg-tiles-t">How do I make a Bauhaus tile pattern?</h2>
        <p>Open Geometric tiles. Its eleven pieces (quarter and half circles, leaves, drops, arches, pills and cut-outs) share one size, so any two pieces side by side line up. Build a whole grid, or repeat one piece up to 100 times.</p>
        <div class="sg-ctas"><a class="btn btn-lg" href="studio/?preset=tiles-cobalt">Make a tile pattern{ARROW}</a><a class="btn btn-ghost btn-lg" href="studio/?preset=pieces-quarters">Repeat one piece</a></div>
      </div>
      <div class="sg-tiles-art" aria-hidden="true"></div>
    </div>
  </section>

  <section class="sg-sec sg-wrap" id="export" aria-labelledby="sg-out-t">
    <div class="k-section-head">
      <p class="k-label">Download and use</p>
      <h2 class="k-title" id="sg-out-t">How do I download or use my shape?</h2>
      <p class="k-lead">Four ways, all on the same screen in the shape studio. The SVG is clean: no scripts, no fonts, no outside links.</p>
    </div>
    <ul class="sg-outs">
          {export_cards()}
    </ul>
    <div class="sg-facts-row">
      <div class="k-card sg-private">
        <span class="sg-out-ic sg-ic-ok">{icon('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>')}</span>
        <h3>Do my shapes leave this device?</h3>
        <p><strong>No.</strong> {PRIVACY} Every shape is drawn in this browser tab, and no account is needed.</p>
      </div>
      <dl class="sg-facts" aria-label="At a glance">
        <div><dt>Shape styles</dt><dd>24</dd></div>
        <div><dt>Ready-made presets</dt><dd>68</dd></div>
        <div><dt>Style mixes</dt><dd>12</dd></div>
        <div><dt>Biggest PNG</dt><dd>4096 px</dd></div>
        <div><dt>Price</dt><dd>Free</dd></div>
        <div><dt>Uploaded</dt><dd>0 bytes</dd></div>
      </dl>
    </div>
  </section>

  <section class="sg-sec sg-wrap" id="reference" aria-labelledby="sg-table-t">
    <div class="k-section-head">
      <p class="k-label">Reference</p>
      <h2 class="k-title" id="sg-table-t">Where do these shapes come from?</h2>
      <p class="k-lead">Every shape is computed from a formula from mathematics, physics or nature, not drawn by hand. The table names the maths behind each style, where it comes from and what it is good for.</p>
    </div>
    <div class="k-scroll sg-table-wrap">
      <table class="sg-table">
        <caption class="tl-sr">The 24 shape styles of the SVG Shape Generator, their formula, origin and typical use</caption>
        <thead><tr><th scope="col">Style</th><th scope="col">The maths</th><th scope="col">Origin</th><th scope="col">Good for</th></tr></thead>
        <tbody>
          {family_rows()}
        </tbody>
      </table>
    </div>
  </section>

  <section class="sg-sec sg-wrap sg-faq tl-faq" id="faq" aria-labelledby="faq-t">
    <div class="k-section-head">
      <p class="k-label">Questions</p>
      <h2 class="k-title" id="faq-t">Questions people ask</h2>
    </div>
    <div class="faq">
      {faq_html}
    </div>
  </section>

  <aside class="k-cta tl-cta sg-wrap sg-final" aria-labelledby="cta-t">
    <div>
      <h2 class="k-title" id="cta-t">Your next poster shape is one slider away.</h2>
      <p>Free, with no account. {PRIVACY}</p>
    </div>
    <div class="k-actions"><a class="btn btn-lg k-btn-on-deep" href="studio/">Open the shape studio</a></div>
    <img class="tl-cta-art" src="../assets/photos/shapes/art/flower-pink.webp" alt="" width="240" height="{A['flower-pink']['h'] * 240 // A['flower-pink']['w']}" loading="lazy" decoding="async">
  </aside>
</main>'''

out = (head + '<script type="application/ld+json">\n' + json.dumps(ld, ensure_ascii=False, separators=(',', ':')) + '\n</script>\n</head>\n'
       + '<body class="le-built tl-page sg-page" data-tl-cat="image">\n<a class="skip" href="#main">Skip to content</a>\n'
       + '<div class="le-app">\n  <aside class="le-side" data-fill aria-label="Menu"></aside>\n  <div class="le-main">\n    <header class="le-top" data-fill></header>\n'
       + main.replace('</main>', footer + '\n</main>') + '\n  </div>\n</div>\n<button class="le-scrim" type="button" data-scrim hidden tabindex="-1" aria-label="Close menu"></button>\n'
       + '<script src="../assets/js/app.js"></script>\n<script src="../assets/js/le-shape-landing.js" defer></script>\n<script src="../assets/js/le-footer.js" defer></script>\n</body>\n</html>\n')
open(ROOT + '/svg-shape-generator/index.html', 'w', encoding='utf8', newline='\n').write(out)
print('wrote svg-shape-generator/index.html', len(out), 'bytes; title', len(TITLE), 'description', len(DESC))
