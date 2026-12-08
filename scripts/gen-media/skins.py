# Skin media (Graphite, Lumen, Folio, Paper, Clear) -> assets/photos/skins/<skin>/
#   python scripts/gen-media/skins.py [skin ...]
# Sources: .benchtmp/oa/skin-* (OpenAI renders, see credits). Textures and the paper edge are drawn here (seamless by
# construction). Show cards get a soft top-left wash so their text reads: dark wash for white text (graphite, lumen),
# light wash for dark text (folio, paper, clear). Graphite and Folio are forced to true greyscale.
import io, json, os, sys
import numpy as np
from PIL import Image, ImageFilter
SRC = '.benchtmp/oa/'
OUT = 'assets/photos/skins/'
GREY = {'graphite', 'folio'}
INK = {'graphite': 'white', 'lumen': 'white', 'folio': 'dark', 'paper': 'dark', 'clear': 'dark'}
WASH = {'graphite': (14, 14, 16), 'lumen': (24, 20, 64), 'folio': (246, 245, 242), 'paper': (250, 246, 238), 'clear': (250, 250, 248)}
SHOWS = ['studio', 'cutout', 'makers', 'pdf', 'expert', 'agents', 'close']

def save(im, path, kb, q=80, alpha=False, shrink=False):
    """Lower quality to 52; then (opaque) soften film grain a little, or (shrink) scale down 8% at a time."""
    soft = 0
    while True:
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6, **({'alpha_quality': 75} if alpha else {}))
        if b.tell() <= kb * 1024: break
        if q > 52: q -= 4; continue
        if shrink: im = im.resize((round(im.width * .92), round(im.height * .92)), Image.LANCZOS)
        elif soft < 8: im = im.filter(ImageFilter.GaussianBlur(0.45)); soft += 1
        else: break
    open(path, 'wb').write(b.getvalue()); return q, b.tell()

def cover(im, w, h, focus_y=0.5):
    s = max(w / im.width, h / im.height); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x = (im.width - w) // 2; y = round((im.height - h) * focus_y); return im.crop((x, y, x + w, y + h))

def lum(a): return (a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722)

def rel(a):
    c = a / 255.0; c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return 0.2126 * c[..., 0] + 0.7152 * c[..., 1] + 0.0722 * c[..., 2]

def wash(im, skin):
    """Soft wash from the top-left until text in the text area (left 45%, top 55%) passes 4.5:1 at its worst 5% of pixels:
    white text needs relative luminance <= 0.18 there; dark ink (#121017) needs >= 0.20."""
    a = np.asarray(im).astype(np.float32); h, w = a.shape[:2]
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    m = np.clip(1.32 - np.hypot(x / (w * 0.66), y / (h * 0.86)), 0, 1) ** 1.1   # full strength over the text area, fading out
    c = np.array(WASH[skin], np.float32)
    for k in np.linspace(0, 0.97, 40):
        b = a * (1 - (m * k)[..., None]) + c * (m * k)[..., None]
        r = rel(b[: int(h * .55), : int(w * .45)])
        if (INK[skin] == 'white' and np.percentile(r, 95) <= 0.18) or (INK[skin] == 'dark' and np.percentile(r, 5) >= 0.20): break
    return Image.fromarray(np.clip(b, 0, 255).astype(np.uint8))

def prep(path, skin):
    im = Image.open(path).convert('RGB')
    if skin in GREY: im = im.convert('L').convert('RGB')
    return im

def tile(kind, dark=False, seed=1):
    """Seamless 512 tile: wrapped (periodic) noise, so edges meet."""
    r = np.random.default_rng(seed); N = 512
    def periodic(scale, amp):
        n = r.normal(0, 1, (N // scale, N // scale)).astype(np.float32)
        n = np.tile(n, (3, 3)); im = Image.fromarray(n, 'F').resize((N * 3, N * 3), Image.BICUBIC)
        return np.asarray(im)[N:2 * N, N:2 * N] * amp
    base = {'concrete': (232, 230, 226), 'graphite': (38, 38, 41), 'grain': (250, 250, 252), 'stars': (11, 13, 30),
            'newsprint': (241, 238, 230), 'blackstock': (24, 23, 22), 'cotton': (250, 246, 238), 'kraft': (44, 41, 38), 'linen': (248, 247, 243)}[kind]
    if kind in ('concrete', 'graphite'): n = periodic(2, 6) + periodic(8, 5) + periodic(32, 4)
    elif kind == 'grain': n = periodic(1, 2.2)
    elif kind == 'stars': n = periodic(1, 2.5)
    elif kind in ('newsprint', 'blackstock'): n = periodic(1, 4) + periodic(4, 3)
    elif kind in ('cotton', 'kraft'): n = periodic(1, 3) + periodic(6, 4) + periodic(24, 3)
    else:  # linen: faint woven threads
        y, x = np.mgrid[0:N, 0:N].astype(np.float32)
        n = (np.sin(x * 2 * np.pi / 4) + np.sin(y * 2 * np.pi / 4)) * 1.4 + periodic(2, 1.6)
    a = np.clip(np.array(base, np.float32)[None, None, :] + n[..., None], 0, 255)
    if kind == 'stars':
        for _ in range(70):
            px, py = r.integers(0, N, 2); a[py, px] = 150 + r.integers(0, 100)
    if kind in ('cotton', 'newsprint', 'kraft'):  # sparse fibres
        for _ in range(140):
            px, py = r.integers(0, N, 2); L = r.integers(6, 22); ang = r.uniform(0, np.pi)
            for t in range(L):
                xx, yy = int(px + t * np.cos(ang)) % N, int(py + t * np.sin(ang)) % N
                a[yy, xx] = a[yy, xx] * 0.94 if not dark else np.minimum(a[yy, xx] * 1.25, 255)
    return Image.fromarray(a.astype(np.uint8))

def edge():
    """Torn cream paper edge, 1600 x 48, transparent below the tear."""
    W, H = 1600, 48; r = np.random.default_rng(5)
    prof = np.cumsum(r.normal(0, 1.4, W)); prof = prof - np.linspace(prof[0], prof[-1], W)
    prof = np.asarray(Image.fromarray(prof.astype(np.float32)[None, :], 'F').resize((W, 1), Image.BILINEAR))[0]
    prof = 26 + prof / max(1, np.abs(prof).max()) * 9 + r.normal(0, 1.2, W)
    y = np.arange(H)[:, None]; alpha = np.clip((prof[None, :] - y) * 1.6, 0, 1)
    fib = np.clip((prof[None, :] + 3 - y) * 0.5, 0, 1) * (r.random((H, W)) > 0.55)       # deckled fibres
    a = np.maximum(alpha, fib * 0.6)
    rgb = np.zeros((H, W, 3), np.float32) + np.array([250, 246, 238], np.float32)
    rgb -= (1 - alpha)[..., None] * 18                                                     # fibre edge slightly darker
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8), 'RGBA')

TEX = {'graphite': ('concrete', 'graphite'), 'lumen': ('grain', 'stars'), 'folio': ('newsprint', 'blackstock'), 'paper': ('cotton', 'kraft'), 'clear': ('linen', None)}

def run(skin):
    d = OUT + skin + '/'; os.makedirs(d, exist_ok=True); log = []
    def note(name, q, n): log.append('%s q%d %dB' % (name, q, n))
    hero = prep(SRC + 'skin-hero-%s.png' % skin, skin); note('hero.webp', *save(cover(hero, 1600, 1000), d + 'hero.webp', 108))
    if os.path.exists(SRC + 'skin-hero-%s-dark.png' % skin):
        note('hero-dark.webp', *save(cover(prep(SRC + 'skin-hero-%s-dark.png' % skin, skin), 1600, 1000), d + 'hero-dark.webp', 108))
    for s in SHOWS:
        im = wash(cover(prep(SRC + 'skin-%s-show-%s.png' % (skin, s), skin), 960, 600), skin)
        note('show-%s.webp' % s, *save(im, d + 'show-%s.webp' % s, 44))
    foot = prep(SRC + 'skin-%s-foot.png' % skin, skin); note('foot.webp', *save(cover(foot, 1600, 700, 0.55), d + 'foot.webp', 98))
    for i in range(1, 5):
        c = Image.open(SRC + 'skin-%s-cut-%d.png' % (skin, i)).convert('RGBA')
        if skin in GREY: g = c.convert('LA').convert('RGBA'); g.putalpha(c.getchannel('A')); c = g
        c = c.crop(c.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()); c.thumbnail((640, 640), Image.LANCZOS)
        note('cut-%d.webp' % i, *save(c, d + 'cut-%d.webp' % i, 54, alpha=True, shrink=True))
    lt, dk = TEX[skin]
    note('tex.webp', *save(tile(lt), d + 'tex.webp', 29))
    if dk: note('tex-dark.webp', *save(tile(dk, dark=True, seed=2), d + 'tex-dark.webp', 29))
    if skin == 'paper': note('edge.webp', *save(edge(), d + 'edge.webp', 19, alpha=True))
    print(skin, '; '.join(log))

for s in (sys.argv[1:] or list(INK)): run(s)
