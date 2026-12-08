# Related-tool picture cards: 640 x 400 WebP, a rounded pastel gradient panel with a cut-out object that rises out of
# its top edge into a transparent band (like the homepage "start from the job" cards). No text.
# python scripts/gen-media/tool-cards.py [slug ...]   source cut-outs: .benchtmp/oa/tool-card-<slug>.png or tool-hero-<slug>.png
import io, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
W, H, TOP, R = 640, 400, 64, 30          # panel starts TOP px down; corner radius R
PAL = {  # pastel pairs (top-left -> bottom-right) that suit each object
 'image-compressor': ('#D9F2EE', '#C9C2F7'), 'merge-pdf': ('#E4EEFA', '#C8E6E1'), 'word-counter': ('#FBF0DA', '#F4D9C6'),
 'password-generator': ('#F7EBCB', '#D5E9DC'), 'image-resizer': ('#FBF3D6', '#D8E8F7'), 'image-converter': ('#DDF1EC', '#E2D8FB'),
 'jpg-to-pdf': ('#F6E8D7', '#D7EBF6'), 'split-pdf': ('#E6F1EE', '#F2DCCF'), 'organize-pdf': ('#F3EDE2', '#D6E6F4'),
 'case-converter': ('#FBE6D9', '#D7EEDC'), 'text-diff': ('#F9E1E1', '#E3E7FA'), 'lorem-ipsum-generator': ('#DDF0E5', '#F5E6D3'),
 'hash-generator': ('#F7E1DA', '#E4DDF7'), 'image-cropper': ('#FBEBD9', '#DCEFE6'), 'rotate-flip-image': ('#E1ECFA', '#F6E3D4'),
 'watermark-image': ('#EAF1F6', '#F3E6D3'), 'image-to-base64': ('#DFF2E6', '#E3DDF8'), 'color-picker': ('#FBE4E0', '#E1F0E8'),
 'favicon-generator': ('#E8E1FB', '#D8EEF6'), 'image-filters': ('#F8E7DA', '#DEE3F9'), 'photo-privacy': ('#DDF0EC', '#F7E3E3'), 'background-remover': ('#DDF0EE', '#E6DDFB'), 'pdf-to-jpg': ('#FFE3DE', '#FED2BB'), 'rotate-pdf': ('#FFE9E2', '#F9C9C4'), 'add-page-numbers': ('#FFEDE3', '#FFD1CC'),
 'watermark-pdf': ('#FFE1DC', '#FEC9B0'), 'verify': ('#FFEBE5', '#F6CFCB'), 'json-formatter': ('#E6E0FA', '#DDF1EA'), 'base64-encoder': ('#DFF2EC', '#F7E5D6'),
 'unit-converter': ('#FBF1D6', '#DCE9F7'), 'color-converter': ('#DDE6FB', '#EBDDF8'), 'device-check': ('#DCEFF7', '#DDF2E2'),
 'compare-pdfs': ('#EEF1F6', '#F4E6D6'), 'storage-manager': ('#F4E9DB', '#E0E3F8'), 'install': ('#DDF1EE', '#E5DDFA'), 'social-media-sizes': ('#FBF0D6', '#F3DCE6'), 'uuid-generator': ('#FCEBD6', '#DDE6FA'), 'qr-code-generator': ('#EFE7DA', '#D3ECE6')}
hexrgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)

def panel(c1, c2):
    y, x = np.mgrid[0:H - TOP, 0:W].astype(np.float32)
    t = (x / W * 0.6 + y / (H - TOP) * 0.4)[..., None]
    g = hexrgb(c1) * (1 - t) + hexrgb(c2) * t
    hl = np.exp(-(((x - W * 0.2) / (W * 0.5)) ** 2 + ((y - 0) / (H * 0.5)) ** 2))[..., None] * 18   # soft light, top left
    n = np.random.default_rng(3).normal(0, 3.2, g.shape[:2])[..., None]
    rgb = np.clip(g + hl + n, 0, 255).astype(np.uint8)
    im = Image.fromarray(rgb).convert('RGBA')
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, W - 1, H - TOP - 1), R, fill=255); im.putalpha(m)
    return im

def card(slug):
    src = '.benchtmp/oa/tool-card-%s.png' % slug
    if not os.path.exists(src): src = '.benchtmp/oa/tool-hero-%s.png' % slug
    obj = Image.open(src).convert('RGBA'); obj = obj.crop(obj.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox())
    c = Image.new('RGBA', (W, H), (0, 0, 0, 0)); c.alpha_composite(panel(*PAL[slug]), (0, TOP))
    # object: grounded 34 px above the card's foot, its top crossing ~34 px above the panel edge; flat objects may grow wider (to 560 px)
    want_h = H - 34 - (TOP - 34)
    s = min(want_h / obj.height, 560 / obj.width, 1.6 * 420 / max(obj.width, obj.height))
    obj = obj.resize((round(obj.width * s), round(obj.height * s)), Image.LANCZOS)
    x = W - 30 - obj.width; y = H - 34 - obj.height
    sh = Image.new('RGBA', c.size, (0, 0, 0, 0)); a = obj.getchannel('A').point(lambda v: int(v * 0.32))
    m = Image.new('L', c.size, 0); m.paste(a, (x, y + 16)); m = m.filter(ImageFilter.GaussianBlur(14))
    sh = Image.new('RGBA', c.size, (30, 22, 60, 255)); sh.putalpha(m); c.alpha_composite(sh); c.alpha_composite(obj, (x, y))
    out = 'assets/photos/tools/%s/card.webp' % slug; os.makedirs(os.path.dirname(out), exist_ok=True)
    q = 80
    while True:
        b = io.BytesIO(); c.save(b, 'WEBP', quality=q, method=6, alpha_quality=80)
        if b.tell() <= 39 * 1024 or q <= 50: break
        q -= 3
    open(out, 'wb').write(b.getvalue()); print(out, 'q%d' % q, b.tell())

for slug in (sys.argv[1:] or list(PAL)): card(slug)
