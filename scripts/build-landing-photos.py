"""Landing page pictures for the Aqua skin (index.html): cut-outs, backgrounds, baked blur, fluted glass and contour lines.

Usage:  python scripts/build-landing-photos.py <source folder>

The source folder holds the Pixabay downloads (1280 px previews) named as in SOURCES below, plus the cut-outs made with
JustEdit's own background remover (labs/bg-remove, u2net models) saved as <name>.png. Pixabay photos are free for
commercial use under the Pixabay Content License (https://pixabay.com/service/license-summary/); credits.json keeps
the page of every one. Output goes to assets/photos/landing/, which stays out of the offline download (scripts/build.js
ON_DEMAND covers assets/photos/).

Why bake: a frosted card over a photo normally needs backdrop-filter, which costs a repaint on every scroll frame.
A pre-blurred 48 px copy of the same photo, stretched by the browser, looks the same for about 1 KB. The fluted
glass panel is baked too: each rib shows a squeezed, shaded strip of the photo behind it, so the page draws one
picture instead of filtering live. Needs Pillow, numpy and matplotlib (contours only).
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance

# Backdrops behind Aqua glass also get a frosted copy: 160 px wide and soft, so a card can show the blurred photo behind
# it as a plain background (le-home.js lines it up) instead of filtering live on every scroll frame.
BLURRED = {'bg-daisies', 'bg-liquid', 'bg-clouds', 'g-sky'}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'photos', 'landing')

# name: (pixabay id, kind, max edge). kind: cut = a cut-out (transparent), bg = a background photo.
SOURCES = {
    'jumper': (4036106, 'cut', 720), 'umbrella': (18766, 'cut', 640), 'skater': (315336, 'cut', 560),
    'corgi': (3389722, 'cut', 520), 'bunny': (740621, 'cut', 520),
    'monstera': (7304609, 'cut', 560), 'eucalyptus': (4460424, 'cut', 560),
    'roses': (1385982, 'cut', 560), 'rose': (3041864, 'cut', 440), 'blossom': (3353279, 'cut', 640),
    'butterfly': (2834085, 'cut', 360), 'fern': (3218562, 'cut', 560),
    # The footer sky behind the link cards. The dusk hills under it are inline SVG.
    'g-sky': (4215608, 'bg', 1280),
    'bg-clouds': (4086848, 'bg', 1280), 'bg-daisies': (2121591, 'bg', 1280), 'bg-liquid': (4981844, 'bg', 1280),
    'bg-monstera': (6941709, 'src', 1280),   # only the fluted night glass is made from it
}


def save(im, name, q=78, **kw):
    path = os.path.join(OUT, name)
    im.save(path, 'WEBP', quality=q, method=6, **kw)
    return os.path.getsize(path)


def open_src(src, name):
    for ext in ('png', 'jpg'):
        p = os.path.join(src, name + '.' + ext)
        if os.path.exists(p):
            return Image.open(p)
    raise SystemExit('missing source: ' + name)


def cutout(im, edge):
    """Trim to the subject, pull the alpha in a touch (no light halo from the old background), resize."""
    im = im.convert('RGBA')
    a = np.asarray(im.getchannel('A')).astype(np.float32) / 255
    a = np.clip((a - 0.12) / 0.88, 0, 1)
    im.putalpha(Image.fromarray((a * 255).astype(np.uint8)))
    im = im.crop(im.getbbox())
    im.thumbnail((edge, edge), Image.LANCZOS)
    return im


def tiny_blur(im, w=160, radius=1.8):
    """A frosted copy: 160 px wide and soft. The browser stretches it smoothly; grain in CSS hides the banding."""
    im = im.convert('RGB')
    h = max(1, round(im.height * w / im.width))
    small = im.resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(radius))
    return ImageEnhance.Color(small).enhance(1.25)


def fluted(im, w=1200, h=760, rib=40, squeeze=2.4, tint=None, soft=5):
    """Reeded glass: every rib shows the photo behind it squeezed and shifted, with a soft highlight and a dark seam."""
    base = im.convert('RGB')
    s = max(w / base.width, h / base.height)
    base = base.resize((math.ceil(base.width * s), math.ceil(base.height * s)), Image.LANCZOS)
    left, top = (base.width - w) // 2, (base.height - h) // 2
    base = base.crop((left, top, left + w, top + h)).filter(ImageFilter.GaussianBlur(soft))
    src = np.asarray(base).astype(np.float32)
    x = np.arange(w)
    u = (x % rib) / rib                                   # 0..1 across one rib
    cx = (x // rib) * rib + rib / 2
    sx = np.clip(cx + (u - 0.5) * rib * squeeze, 0, w - 1).astype(np.int32)
    out = src[:, sx, :]
    shade = 0.86 + 0.22 * np.sin(u * math.pi) + 0.16 * np.exp(-((u - 0.3) ** 2) / 0.006)   # body, then a glint
    seam = 1 - 0.28 * np.exp(-(u ** 2) / 0.0015) - 0.28 * np.exp(-((1 - u) ** 2) / 0.0015)
    out = out * (shade * seam)[None, :, None]
    if tint is not None:
        out = out * 0.72 + np.array(tint, np.float32)[None, None, :] * 0.28
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def hexrgb(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


# Static mesh gradients: a base colour and soft colour blobs (x, y, radius as fractions, colour). Made small and smooth,
# so a 960 px picture weighs a few KB; the page adds grain on top in CSS.
MESHES = {
    'mesh-hero':    ('#FFF7F0', [(0.08, 0.2, 0.45, '#FFD9E8'), (0.55, 0.0, 0.5, '#EADCFF'), (0.95, 0.35, 0.45, '#D4F5E6'), (0.6, 0.9, 0.5, '#FFE7CC')]),
    'mesh-studio':  ('#C21DD8', [(0.0, 0.0, 0.7, '#8B3DFF'), (1.0, 0.1, 0.6, '#FF4FB8'), (0.5, 1.1, 0.7, '#F3C6FF'), (0.85, 0.85, 0.4, '#FFB6E1')]),
    'mesh-cutout':  ('#FF5A5F', [(0.0, 0.0, 0.6, '#FF8A3D'), (1.0, 0.2, 0.6, '#FF2E7A'), (0.4, 1.1, 0.7, '#FFC0A8')]),
    'mesh-makers':  ('#FFB627', [(0.0, 0.0, 0.6, '#FFE066'), (1.0, 0.3, 0.6, '#FF7A3D'), (0.3, 1.1, 0.6, '#FFF1B8')]),
    'mesh-pdf':     ('#0E9F8E', [(0.0, 0.0, 0.6, '#2DD4BF'), (1.0, 0.1, 0.6, '#0E7490'), (0.5, 1.1, 0.7, '#B8F5E4')]),
    'mesh-expert':  ('#17132E', [(0.1, 0.0, 0.6, '#3B1E7A'), (1.0, 0.9, 0.6, '#B0186E'), (0.6, 0.3, 0.4, '#2A1F66')]),
    'mesh-agents':  ('#2BB36B', [(0.0, 0.0, 0.6, '#B6F04A'), (1.0, 0.2, 0.6, '#0F9D7A'), (0.5, 1.1, 0.7, '#DDFCC8')]),
    'mesh-close':   ('#FFE9F3', [(0.0, 0.5, 0.5, '#FFD27A'), (0.35, 0.0, 0.5, '#FF9FC8'), (0.7, 1.0, 0.5, '#C9A7FF'), (1.0, 0.3, 0.5, '#8EE6D0')]),
    'mesh-foot':    ('#15111F', [(0.1, 0.0, 0.55, '#3A1F6E'), (0.55, 0.0, 0.45, '#7A1F5C'), (0.95, 0.1, 0.5, '#8A3B12'), (0.5, 1.0, 0.6, '#101828')]),
}


def mesh(base, blobs, w=960, h=600):
    sw, sh = w // 4, h // 4
    yy, xx = np.mgrid[0:sh, 0:sw].astype(np.float32)
    xx /= sw; yy /= sh
    out = np.zeros((sh, sw, 3), np.float32) + hexrgb(base)
    for (bx, by, r, col) in blobs:
        d2 = ((xx - bx) * (w / h)) ** 2 + (yy - by) ** 2
        k = np.exp(-d2 / (2 * (r * 0.62) ** 2))[..., None]
        out = out * (1 - k) + hexrgb(col) * k
    im = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
    a = np.asarray(im).astype(np.float32) + np.random.default_rng(3).normal(0, 1.2, (h, w, 1))   # dither against banding
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def contours(name, w=1600, h=900, levels=11, seed=7, stroke='#000'):
    """Topographic lines from smooth noise, as a small SVG used as a CSS mask (the page picks the colour)."""
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    rng = np.random.default_rng(seed)
    field = np.zeros((h // 8, w // 8), np.float32)
    for octave, amp in ((5, 1.0), (9, 0.45), (17, 0.18)):
        g = rng.random((octave, round(octave * w / h))).astype(np.float32)
        field += amp * np.asarray(Image.fromarray(g).resize((w // 8, h // 8), Image.BICUBIC))
    cs = plt.contour(field, levels=levels)
    paths = []
    for segs in cs.allsegs:
        for seg in segs:
            if len(seg) < 8:
                continue
            pts = seg[::3] * 8
            d = 'M' + ' '.join('%.0f %.0f' % (p[0], p[1]) for p in pts)
            paths.append(d)
    plt.close('all')
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" preserveAspectRatio="xMidYMid slice">'
           '<g fill="none" stroke="%s" stroke-width="1.2" stroke-linejoin="round">' % (w, h, stroke) +
           ''.join('<path d="%s"/>' % d for d in paths) + '</g></svg>')
    path = os.path.join(OUT, name)
    open(path, 'w').write(svg)
    return os.path.getsize(path)


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    src = sys.argv[1]
    os.makedirs(OUT, exist_ok=True)
    sizes, credits = {}, []
    for name, (pid, kind, edge) in SOURCES.items():
        im = open_src(src, name)
        if kind == 'cut':
            sizes[name + '.webp'] = save(cutout(im, edge), name + '.webp', q=64 if name.startswith('g-') else 74)
        elif kind == 'bg':
            im = im.convert('RGB'); im.thumbnail((edge, edge), Image.LANCZOS)
            sizes[name + '.webp'] = save(im, name + '.webp', q=62)
            if name in BLURRED:
                sizes[name + '-blur.webp'] = save(tiny_blur(im), name + '-blur.webp', q=70)
        credits.append({'file': 'fluted-night.webp' if kind == 'src' else name + '.webp', 'source': 'Pixabay', 'page': 'https://pixabay.com/photos/id-%d/' % pid,
                        'license': 'Pixabay Content License',
                        'edited': {'cut': 'cut out with JustEdit', 'bg': 'resized', 'src': 'tinted and set behind fluted glass'}[kind]})
    night = fluted(open_src(src, 'bg-monstera'), tint=(10, 90, 110))
    sizes['fluted-night.webp'] = save(night, 'fluted-night.webp', q=64)
    sizes['fluted-night-blur.webp'] = save(tiny_blur(night), 'fluted-night-blur.webp', q=70)
    for name, (base, blobs) in MESHES.items():
        sizes[name + '.webp'] = save(mesh(base, blobs), name + '.webp', q=80)
    sizes['contours.svg'] = contours('contours.svg')
    sizes['contours-teal.svg'] = contours('contours-teal.svg', stroke='#38B6CC')
    sizes['contours-white.svg'] = contours('contours-white.svg', stroke='#FFFFFF')
    sizes['contours-ink.svg'] = contours('contours-ink.svg', stroke='#2A2540')
    json.dump({'note': 'Landing page pictures (Aqua). Made by scripts/build-landing-photos.py.', 'images': credits},
              open(os.path.join(OUT, 'credits.json'), 'w'), indent=1)
    total = 0
    for k, v in sorted(sizes.items()):
        total += v
        print('%-26s %6.1f KB' % (k, v / 1024))
    print('total %.0f KB' % (total / 1024))


if __name__ == '__main__':
    main()
