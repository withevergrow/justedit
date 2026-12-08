"""Writes mockup-generator/index.html, the landing page of the Mockup generator, from assets/data/mockups.json (made by
scripts/gen-media/mockup-process.py). The page sits in the site shell like the home page: the menu and the floating pill
header (<header class="le-top" data-fill>, filled by app.js) around <main class="le-content">. The head and the footer are
copied from qr-code-generator/index.html, so scripts/build-pages.js keeps the footer in step like on every tool page.
Run from the repo root, after the scenes and their thumbnails exist:
    python scripts/gen-media/mockup-landing.py
Copy rules (docs/UI-CRAFT.md): plain words, labelled buttons, no em dashes, the privacy line word for word.
"""
import json, re, html
ROOT = '.'
M = json.load(open(ROOT + '/assets/data/mockups.json', encoding='utf8'))
src = open(ROOT + '/qr-code-generator/index.html', encoding='utf8').read()
head = src[:src.index('<script type="application/ld+json">')]
footer = src[src.index('<!-- BEGIN site footer -->'):src.index('<!-- END site footer -->') + len('<!-- END site footer -->')]
esc = lambda s: html.escape(s, quote=True)
SITE = 'https://justedit.io/'
PRIVACY = 'Works offline. Your bills, IDs, and photos never leave your device.'

scenes = M['scenes']
cols = M['collections']
N = len(scenes)
by = {s['id']: s for s in scenes}
plural = lambda n: '1 scene' if n == 1 else '%d scenes' % n

TITLE = 'Free Mockup Generator: Laptop, Phone and Poster Mockups | JustEdit'
DESC = 'Put a screenshot or design on a laptop, phone, tablet, monitor, poster or business card in a real-looking photo. %d scenes, free, no account, made on your device.' % N
head = re.sub(r'<title>.*?</title>', '<title>' + TITLE + '</title>', head)
head = re.sub(r'<meta name="description" content="[^"]*">', '<meta name="description" content="' + esc(DESC) + '">', head)
head = re.sub(r'<meta name="keywords" content="[^"]*">', '<meta name="keywords" content="mockup generator, device mockup, laptop mockup, phone mockup, tablet mockup, monitor mockup, poster mockup, business card mockup, screenshot mockup, app mockup, website mockup, free mockup maker, mockup without photoshop">', head)
head = head.replace(SITE + 'qr-code-generator/', SITE + 'mockup-generator/')
head = re.sub(r'<meta property="og:title" content="[^"]*">', '<meta property="og:title" content="Mockup Generator: your design on a real-looking device">', head)
head = re.sub(r'<meta property="og:description" content="[^"]*">', '<meta property="og:description" content="Pick a photo scene, drop your screenshot on the screen and download a realistic mockup. Made on your device.">', head)
head = re.sub(r'<meta property="og:image" content="[^"]*">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">', '<meta property="og:image" content="' + SITE + 'assets/photos/mockups/landing/hero-a.webp">', head)
head = head.replace('<link rel="stylesheet" href="../assets/css/qr.css">', '<link rel="stylesheet" href="../assets/css/mockup-landing.css">')
head = head.replace('<link rel="manifest"', '<link rel="preload" as="image" href="../assets/photos/mockups/landing/hero-a.webp" fetchpriority="high">\n<link rel="manifest"')
assert 'mockup-landing.css' in head and 'qr' not in head.split('</title>')[1].lower().replace('square', ''), 'the copied head still mentions the QR page'

CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>'
ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'

KINDS = [
    ('laptop', 'Laptops', 'Good for websites, dashboards and desktop apps.'),
    ('smartphone', 'Phones', 'Good for app screens, stories and mobile sites.'),
    ('tablet', 'Tablets', 'Good for menus, catalogues and drawing apps.'),
    ('monitor', 'Monitors', 'Good for wide pages, video and presentations.'),
    ('poster', 'Posters', 'Good for event posters, flyers and wall art.'),
    ('business card', 'Business cards', 'Good for cards, vouchers and small print.'),
    ('paper', 'Books and paper', 'Good for book covers, magazines, flyers and letterheads.'),
]
STEPS = [
    ('Pick a scene', 'Choose a photo with a laptop, phone, tablet, monitor, poster or card. There are %d scenes in %d styles, from dark concrete to bright marble.' % (N, len(cols))),
    ('Add your design', 'Drop a picture on the screen, paste one, or choose a file. It bends to the screen, takes the light of the photo and gets a soft reflection.'),
    ('Set the light and the mood', 'Change the colour of the light in the scene, or let it match your design. Pick a mood such as Bright, Moody or Film, or move the sliders yourself.'),
    ('Download the mockup', 'Save a PNG, JPG or WebP at up to twice the size of the photo. Pick a square, portrait, wide or story shape for where you will post it.'),
]
FAQ = [
    ('What is a mockup?', 'A mockup is a picture that shows your design in use: a website on a laptop, an app on a phone, a poster on a wall. People use mockups in portfolios, pitches, shop listings and social posts because a design looks finished when it sits in a real setting.'),
    ('Is the mockup generator free?', 'Yes. It is free, with no account, no watermark and no limit on downloads.'),
    ('Are my screenshots uploaded?', 'No. The scene photos are part of this site and your picture is placed on them in your browser. ' + PRIVACY),
    ('How do I make a laptop or phone mockup from a screenshot?', 'Open the mockup studio, pick a laptop or phone scene, then drop your screenshot on the screen or paste it with Ctrl+V. Drag it to move it, zoom if you need to, and press Download.'),
    ('What size are the downloads?', 'Standard is the size of the scene photo, up to 2304 by 1536 pixels. Large doubles that, up to 4608 by 3072 pixels, and your design stays sharp because it is drawn again at the larger size.'),
    ('Can I change the lighting of a scene?', 'Yes. Under Scene lighting choose Colour and pick any colour, or choose Match design to take the strongest colour of your picture. Scenes with coloured light, such as the concrete and neon ones, glow in the new colour. Other scenes are washed in it, as if the lamps had changed. You can also set exposure, contrast, warmth, highlights and shadows, and add grain, a vignette and other effects.'),
    ('Can I make every scene of a style at once?', 'Yes. Open More settings and press Download the whole collection. Your design and look are put on every scene of that style, and the pictures are saved together in one ZIP file.'),
    ('Can I show two designs in one mockup?', 'Yes. Scenes with two or three devices, frames or cards take a picture each. Click a surface to choose which one you are changing.'),
    ('Can I use the mockups for client work and in my shop?', 'Yes. The scene photos were made for JustEdit and you may use the mockups you make for personal and commercial work.'),
    ('Can I make a mockup of a design from the Design Studio?', 'Yes. In the Design Studio open Apps and choose Mockup studio. The design you are working on is placed on the screen, and Add to design brings the finished mockup back as a picture.'),
    ('Does it work offline?', 'The studio works offline after your first visit. Scene photos are downloaded one at a time as you pick them, so the ones you have used are there without a connection.'),
]

def thumb(s, cls=''):
    w = 560 if s['w'] >= s['h'] else 400
    h = round(w * s['h'] / s['w'])
    return '<img%s src="../assets/photos/mockups/%s-t.webp" alt="%s" width="%d" height="%d" loading="lazy" decoding="async">' % (
        (' class="' + cls + '"') if cls else '', s['id'], esc(alt(s)), w, h)

def alt(s):
    dev = {'smartphone': 'phone', 'paper': 'printed page'}.get(s['device'], s['device'])
    n = len(s['surfaces'])
    return ('A sample design on %s surfaces' % {2: 'two', 3: 'three'}.get(n, n) if n > 1 else 'A sample design on a ' + dev) + ' in the scene ' + s['name']

# ---------- sections ----------
hero = '''
  <section class="mg-hero" aria-labelledby="tl-title">
    <div class="mg-aura" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="mg-hero-in mg-wrap">
      <div class="mg-hero-copy">
        <nav class="breadcrumbs mg-crumbs" aria-label="Breadcrumb"><a href="../">Home</a> › <a href="../#image">Image tools</a> › Mockup Generator</nav>
        <h1 id="tl-title">Show your design <em>on a real screen.</em></h1>
        <p class="mg-alt">A free mockup generator for laptops, phones, tablets, monitors, posters, cards and book covers.</p>
        <p class="mg-lead">Pick a photo, drop your screenshot on it and download a picture that looks photographed. No design skills needed.</p>
        <div class="mg-ctas"><a class="btn btn-primary btn-lg mg-cta" href="studio/" data-mg-cta><span>Open <span class="mg-wide">the </span>mockup studio</span>%s</a><a class="btn btn-ghost btn-lg" href="#scenes"><span>See the scenes</span></a></div>
        <ul class="mg-trust" aria-label="Free and private"><li>%sFree, no account, no watermark</li><li>%s%s</li></ul>
      </div>
      <figure class="mg-stage">
        <img class="mg-shot mg-shot-a" src="../assets/photos/mockups/landing/hero-a.webp" width="1400" height="933" alt="A travel website shown on a laptop and its app on a phone, on dark concrete with warm light" decoding="async" fetchpriority="high">
        <img class="mg-shot mg-shot-b" src="../assets/photos/mockups/landing/hero-b.webp" width="560" height="840" alt="An app screen on a phone held in a hand in a cafe" decoding="async">
        <img class="mg-shot mg-shot-c" src="../assets/photos/mockups/landing/hero-c.webp" width="560" height="840" alt="A night market poster in a frame on a wall" decoding="async">
        <figcaption class="mg-cap">Made in the mockup studio with the sample designs.</figcaption>
      </figure>
    </div>
  </section>
''' % (ARROW, CHECK, CHECK, PRIVACY)

col_cards = []
for c in cols:
    list_ = [s for s in scenes if s['collection'] == c['id']]
    first = next((s for s in list_ if s['w'] >= s['h']), list_[0])
    col_cards.append('''      <li class="mg-col"><a href="studio/?scene=%s"><span class="mg-col-pic">%s</span><strong>%s</strong><span class="mg-col-note">%s</span><span class="mg-col-n">%s</span></a></li>''' % (
        first['id'], thumb(first), esc(c['name']), esc(c['note']), plural(len(list_))))
scenes_sec = '''
  <section class="mg-sec mg-wrap" id="scenes" aria-labelledby="mg-scenes-t">
    <div class="k-section-head">
      <p class="k-label">Scenes</p>
      <h2 class="k-title" id="mg-scenes-t">Which mockup scenes can I use?</h2>
      <p class="k-lead">%d photo scenes in %d styles. Each one opens in the studio, ready for your picture.</p>
    </div>
    <ul class="mg-cols">
%s
    </ul>
  </section>
''' % (N, len(cols), '\n'.join(col_cards))

steps = '\n'.join('      <li class="mg-step"><span class="mg-step-n">%d</span><h3>%s</h3><p>%s</p></li>' % (i + 1, esc(t), esc(p)) for i, (t, p) in enumerate(STEPS))
how_sec = '''
  <section class="mg-sec mg-wrap" id="how" aria-labelledby="mg-how-t">
    <div class="k-section-head">
      <p class="k-label">How it works</p>
      <h2 class="k-title" id="mg-how-t">How do I make a mockup?</h2>
      <p class="k-lead">Four steps, about a minute. You do not need Photoshop or a template file.</p>
    </div>
    <ol class="mg-steps">
%s
    </ol>
  </section>
''' % steps

kind_cards = []
for dev, name, line in KINDS:
    list_ = [s for s in scenes if s['device'] == dev]
    if not list_:
        continue
    wide = [x for x in list_ if x['w'] >= x['h']] or list_   # the card is 3:2, so a wide photo shows whole
    s = wide[min(1, len(wide) - 1)]
    kind_cards.append('      <li class="mg-kind"><a href="studio/?scene=%s"><span class="mg-kind-pic">%s</span><strong>%s</strong><span>%s</span><span class="mg-col-n">%s</span></a></li>' % (s['id'], thumb(s), name, line, plural(len(list_))))
kinds_sec = '''
  <section class="mg-sec mg-wrap" id="devices" aria-labelledby="mg-kinds-t">
    <div class="k-section-head">
      <p class="k-label">Devices and print</p>
      <h2 class="k-title" id="mg-kinds-t">What can I put my design on?</h2>
      <p class="k-lead">Screens for websites and apps, and paper for posters and cards.</p>
    </div>
    <ul class="mg-kinds">
%s
    </ul>
  </section>
''' % '\n'.join(kind_cards)

studio_sec = '''
  <section class="mg-sec mg-wrap" id="studio" aria-labelledby="mg-studio-t">
    <div class="mg-duo">
      <div class="mg-duo-copy">
        <p class="k-label">In the Design Studio</p>
        <h2 class="k-title" id="mg-studio-t">Can I mock up a design I made here?</h2>
        <p class="k-lead">Yes. Make a post, a flyer or a card in the Design Studio, then open Apps and choose Mockup studio. Your design is already on the screen. Add to design brings the finished mockup back as a picture you can caption and share.</p>
        <p class="mg-links"><a class="btn btn-secondary" href="../studio/?tool=mockup">Open it in the Design Studio</a></p>
      </div>
      <div class="mg-facts">
        <h3>The details</h3>
        <dl>
          <div><dt>Scenes</dt><dd>%d photos, %d with two or three surfaces</dd></div>
          <div><dt>Surfaces</dt><dd>Laptop, phone, tablet, monitor, TV, poster, billboard, business card, book, magazine</dd></div>
          <div><dt>Fit</dt><dd>Fill, fit inside or stretch, with zoom, position and turn</dd></div>
          <div><dt>Lighting</dt><dd>Keep the scene's light, match your design, or pick any colour</dd></div>
          <div><dt>Look</dt><dd>Seven moods, exposure, contrast, saturation, warmth, tint, highlights and shadows</dd></div>
          <div><dt>On your design</dt><dd>Reflection, screen glow, scene light and brightness</dd></div>
          <div><dt>Effects</dt><dd>Film grain, vignette, colour fringe, pixelate, halftone dots, dither and glitch</dd></div>
          <div><dt>Shapes</dt><dd>Original, square, 4:5, 4:3, 3:4, 16:9 and 9:16</dd></div>
          <div><dt>Download</dt><dd>PNG, JPG or WebP, up to 4608 by 3072 pixels, or a whole collection as one ZIP file</dd></div>
          <div><dt>Undo</dt><dd>Undo and redo every step, with the buttons or Ctrl+Z</dd></div>
          <div><dt>Price</dt><dd>Free, no account, no watermark</dd></div>
        </dl>
        <p class="mg-private">%s</p>
      </div>
    </div>
  </section>
''' % (N, sum(1 for s in scenes if len(s['surfaces']) > 1), PRIVACY)

faq = '\n'.join('      <details><summary>%s</summary><p>%s</p></details>' % (esc(q), esc(a)) for q, a in FAQ)
faq_sec = '''
  <section class="mg-sec mg-wrap mg-faq" id="questions" aria-labelledby="mg-faq-t">
    <div class="k-section-head">
      <p class="k-label">Questions</p>
      <h2 class="k-title" id="mg-faq-t">Common questions about mockups</h2>
    </div>
    <div class="faq">
%s
    </div>
  </section>

  <aside class="k-cta tl-cta mg-wrap mg-final" aria-labelledby="cta-t">
    <div>
      <h2 class="k-title" id="cta-t">Your design, on a real screen, in a minute.</h2>
      <p>Free, with no account. %s</p>
    </div>
    <div class="k-actions"><a class="btn btn-lg k-btn-on-deep" href="studio/">Open the mockup studio</a></div>
  </aside>
''' % (faq, PRIVACY)

ld = {'@context': 'https://schema.org', '@graph': [
    {'@type': 'WebApplication', 'name': 'Mockup Generator', 'url': SITE + 'mockup-generator/', 'applicationCategory': 'DesignApplication', 'operatingSystem': 'Any (browser-based)',
     'browserRequirements': 'Requires JavaScript', 'isAccessibleForFree': True, 'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}, 'description': DESC,
     'featureList': ['%d photo scenes' % N, 'Laptop, phone, tablet, monitor, poster and business card mockups', 'PNG, JPG and WebP downloads up to 4608 by 3072 pixels', 'Runs in the browser, nothing is uploaded']},
    {'@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': 1, 'name': 'JustEdit', 'item': SITE}, {'@type': 'ListItem', 'position': 2, 'name': 'Mockup Generator', 'item': SITE + 'mockup-generator/'}]},
    {'@type': 'HowTo', 'name': 'How to make a mockup', 'totalTime': 'PT1M', 'step': [{'@type': 'HowToStep', 'position': i + 1, 'name': t, 'text': p} for i, (t, p) in enumerate(STEPS)]},
    {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in FAQ]},
]}

body = '''<script type="application/ld+json">
%s
</script>
</head>
<body class="le-built tl-page mg-page" data-tl-cat="image">
<a class="skip" href="#main">Skip to content</a>
<div class="le-app">
  <aside class="le-side" data-fill aria-label="Menu"></aside>
  <div class="le-main">
    <header class="le-top" data-fill></header>
<main id="main" class="le-content mg">%s%s%s%s%s%s
%s
</main>
  </div>
</div>
<button class="le-scrim" type="button" data-scrim hidden tabindex="-1" aria-label="Close menu"></button>
<script src="../assets/js/app.js"></script>
<script src="../assets/js/le-mockup-landing.js" defer></script>
<script src="../assets/js/le-footer.js" defer></script>
</body>
</html>
''' % (json.dumps(ld, ensure_ascii=False), hero, scenes_sec, how_sec, kinds_sec, studio_sec, faq_sec, footer)

page = head + body
assert '—' not in page.split('<!-- BEGIN site footer -->')[0].split('</head>')[1], 'an em dash in the page copy'
import os
os.makedirs(ROOT + '/mockup-generator', exist_ok=True)
open(ROOT + '/mockup-generator/index.html', 'w', encoding='utf8', newline='\n').write(page)
print('mockup-generator/index.html', len(page) // 1024, 'KB,', N, 'scenes,', len(cols), 'collections')
