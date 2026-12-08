# Feature-family stills: a real JustEdit screen (shoot-screens.js) as a card on the homepage's mesh gradient.
# python scripts/gen-media/compose-stills.py [family ...]  -> assets/photos/pages/fam/fam-<family>.webp (1200 x 900, opaque)
# Layout: the card sits inside BOX, so the top 12% and the right 10% stay calm (the page overlaps a cut-out there).
import io, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
SHOTS = '.benchtmp/gm/screens'
OUT = 'assets/photos/pages/fam'
W, H = 1200, 900
BOX = (44, 128, 1064, 862)          # x0, y0, x1, y1 (right 10% and top 12% left clear)
R = 24                              # card corner radius (px in the still)
MESH = {'collage': 'studio', 'background': 'cutout', 'recipe': 'cutout', 'sizes': 'cutout', 'edit': 'expert', 'text': 'studio',
        'brand': 'makers', 'doc': 'pdf', 'convert': 'pdf', 'install': 'agents', 'storage': 'agents', 'code': 'agents', 'office': 'pdf',
        'privacy': 'agents', 'shop': 'makers', 'class': 'makers', 'invoice': 'pdf'}
# Crop of each 1280 x 800 screen (CSS px; shots are 2x): x, y, w, h. None = a transparent scene, trimmed.
CROP = {'collage': (64, 0, 1060, 800), 'edit': (64, 60, 1216, 740), 'text': (64, 60, 1216, 740), 'background': (64, 60, 1216, 740),
        'brand': (64, 60, 1110, 740), 'doc': (0, 0, 1280, 800), 'office': (0, 0, 1280, 800), 'convert': (0, 0, 1280, 800),
        'recipe': (110, 20, 1060, 760), 'class': (40, 20, 1160, 760), 'invoice': (0, 0, 1280, 800), 'shop': (64, 0, 1216, 800),
        'privacy': (90, 205, 1090, 595), 'storage': (300, 0, 680, 800), 'code': None, 'install': None, 'sizes': 'sizes'}

def backdrop(fam):
    m = Image.open('assets/photos/landing/mesh-%s.webp' % MESH[fam]).convert('RGB')
    s = max(W / m.width, H / m.height); m = m.resize((round(m.width * s), round(m.height * s)), Image.LANCZOS)
    m = m.crop(((m.width - W) // 2, (m.height - H) // 2, (m.width - W) // 2 + W, (m.height - H) // 2 + H))
    m = Image.blend(m, Image.new('RGB', (W, H), (250, 248, 252)), 0.34)   # a touch lighter: the page is light mode
    return m

def grain(im, amount=0.035):
    a = np.asarray(im).astype(np.float32)
    # Half-resolution grain, scaled up: it reads as film grain at display size and costs far fewer bytes than per-pixel noise.
    h, w = a.shape[:2]
    n = np.random.default_rng(7).normal(0, 255 * amount, (h // 2 + 1, w // 2 + 1)).astype(np.float32)
    n = np.asarray(Image.fromarray(n, 'F').resize((w, h), Image.BILINEAR))[..., None]
    return Image.fromarray(np.clip(a + n, 0, 255).astype(np.uint8))

def rounded(im, r):
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), r, fill=255)
    out = im.convert('RGBA'); out.putalpha(m); return out

def fit(im, bw, bh):
    s = min(bw / im.width, bh / im.height); return im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)

def shadow(canvas, im, x, y, blur=28, dy=18, op=0.30):
    a = im.getchannel('A').point(lambda v: int(v * op))
    sh = Image.new('RGBA', (im.width + 160, im.height + 160), (24, 18, 48, 0))
    sh.putalpha(Image.new('L', sh.size, 0)); m = Image.new('L', sh.size, 0); m.paste(a, (80, 80)); m = m.filter(ImageFilter.GaussianBlur(blur))
    sh.putalpha(m); canvas.alpha_composite(sh, (x - 80, y - 80 + dy))

def place(canvas, card, center=True):
    bw, bh = BOX[2] - BOX[0], BOX[3] - BOX[1]
    card = fit(card, bw, bh)
    x = BOX[0] + (bw - card.width) // 2; y = BOX[1] + (bh - card.height) // 2
    shadow(canvas, card, x, y); canvas.alpha_composite(card, (x, y))

def still(fam):
    bg = grain(backdrop(fam)).convert('RGBA')
    c = CROP[fam]
    if c == 'sizes':
        names = ['post', 'portrait', 'story']; ims = [Image.open('%s/sizes-%s.png' % (SHOTS, n)).convert('RGB') for n in names]
        gap = 30; bw, bh = BOX[2] - BOX[0], BOX[3] - BOX[1] - 30
        k = min(bh / max(i.height for i in ims), (bw - 2 * gap) / sum(i.width for i in ims))   # one scale for all three
        ims = [i.resize((round(i.width * k), round(i.height * k)), Image.LANCZOS) for i in ims]
        tw = sum(i.width for i in ims) + gap * 2; x = BOX[0] + (BOX[2] - BOX[0] - tw) // 2
        for i in ims:
            card = rounded(i, 18); y = BOX[3] - 20 - card.height
            shadow(bg, card, x, y); bg.alpha_composite(card, (x, y)); x += card.width + gap
    elif c is None:
        im = Image.open('%s/%s.png' % (SHOTS, fam)).convert('RGBA')
        bb = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox(); im = im.crop(bb)
        bw, bh = BOX[2] - BOX[0], BOX[3] - BOX[1]; im = fit(im, bw, bh)
        bg.alpha_composite(im, (BOX[0] + (bw - im.width) // 2, BOX[1] + (bh - im.height) // 2))
    else:
        im = Image.open('%s/%s.png' % (SHOTS, fam)).convert('RGB')
        k = im.width / 1280; x, y, w, h = c
        im = im.crop((round(x * k), round(y * k), round((x + w) * k), round((y + h) * k)))
        bw, bh = BOX[2] - BOX[0], BOX[3] - BOX[1]; im = fit(im, bw, bh)
        place(bg, rounded(im, R))
    return bg.convert('RGB')

def save(im, path, kb=90):
    q = 80
    while True:
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6)
        if b.tell() <= kb * 1024 or q <= 56: break
        q -= 3
    open(path, 'wb').write(b.getvalue()); return q, b.tell()

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for fam in (sys.argv[1:] or list(CROP)):
        im = still(fam); q, n = save(im, '%s/fam-%s.webp' % (OUT, fam))
        print('fam-%s.webp' % fam, '%dx%d' % im.size, 'q%d' % q, n)
