# Design-kit backgrounds (assets/photos/kit/<theme>/): hue-soft, hue-deep, hue-soft-dark (1600x1000) per theme,
# plus seamless tex.webp for aqua and lapis. Procedural, no sources.  python scripts/gen-media/kit.py [theme...]
# Contrast is checked on every pixel: soft >= 4.5:1 for ink #121017, deep and soft-dark >= 4.5:1 for white / #F2F2F5.
import io, json, os, sys
import numpy as np
from PIL import Image, ImageFilter

OUT = 'assets/photos/kit/'
W, H = 1600, 1000
LW, LH = 160, 100   # fields are drawn small and scaled up: smooth and cheap to encode

def hx(s): s = s.lstrip('#'); return np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)], np.float32)
def mix(a, b, t): return hx(a) * (1 - t) + hx(b) * t

def rel(a):
    c = a / 255.0; c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return 0.2126 * c[..., 0] + 0.7152 * c[..., 1] + 0.0722 * c[..., 2]

# Each look: base colour and blobs (colour, x, y, radius, strength) in 0..1 frame units.
# Blobs keep the centre-top calm-ish and sit at corners/edges.
T = {
 'aqua': {
  'soft': ('#F7FAFD', [(mix('#F7FAFD', '#3B82F6', .30), .92, .10, .45, 1), (mix('#F7FAFD', '#0E7C8C', .26), .08, .95, .50, 1), (mix('#F7FAFD', '#7C4DDB', .22), .70, .95, .40, .9)]),
  'deep': ('#0F3D7A', [('#1D4ED8', .90, .15, .55, 1), ('#0E6470', .05, .90, .60, 1), ('#5B32B8', .75, .95, .45, .9)]),
  'dark': ('#0B1220', [(mix('#0B1220', '#3B82F6', .32), .90, .10, .45, 1), (mix('#0B1220', '#0E7C8C', .40), .08, .95, .50, 1), (mix('#0B1220', '#7C4DDB', .30), .72, .95, .40, .9)])},
 'lapis': {
  'soft': ('#F7F5EF', [(mix('#F7F5EF', '#1F3A93', .16), .90, .12, .50, 1), (mix('#F7F5EF', '#C6A15B', .30), .08, .92, .45, 1), (mix('#F7F5EF', '#1F3A93', .10), .60, 1.0, .40, .8)]),
  'deep': ('#172C72', [('#1F3A93', .85, .20, .60, 1), ('#0F1E52', .05, .95, .55, 1), ('#7A6131', .95, .95, .35, .75)]),
  'dark': ('#0C1126', [(mix('#0C1126', '#1F3A93', .55), .88, .12, .50, 1), (mix('#0C1126', '#C6A15B', .22), .08, .95, .45, 1)])},
 'clear': {
  'soft': ('#F6F3EC', [(mix('#F6F3EC', '#DDE4E3', .9), .90, .10, .50, 1), (mix('#F6F3EC', '#F2E6D2', .9), .10, .90, .55, 1), (mix('#F6F3EC', '#2F5D50', .14), .85, .95, .40, .9)]),
  'deep': ('#2B5549', [('#2F5D50', .85, .15, .55, 1), ('#1E4036', .05, .95, .55, 1), ('#3F6A5E', .95, .90, .35, .8)]),
  'dark': ('#101815', [(mix('#101815', '#2F5D50', .55), .88, .12, .50, 1), (mix('#101815', '#DDE4E3', .10), .10, .92, .45, 1)])},
 'graphite': {
  'soft': ('#EDEDEA', [('#E2E2DF', .90, .10, .55, 1), ('#F5F5F3', .10, .95, .50, 1), ('#DADAD7', .85, .95, .35, .8)]),
  'deep': ('#141414', [('#262626', .85, .15, .55, 1), ('#0D0D0D', .05, .95, .55, 1), ('#1E1E1E', .95, .95, .35, .8)]),
  'dark': ('#0F0F10', [('#1D1D1F', .88, .12, .50, 1), ('#151516', .10, .92, .45, 1)])},
 'lumen': {
  'soft': ('#F1F1F3', [(mix('#F1F1F3', '#6D5BF6', .24), .90, .10, .45, 1), (mix('#F1F1F3', '#38BDF8', .26), .08, .92, .45, 1), (mix('#F1F1F3', '#FF9ED2', .30), .70, .98, .40, 1)]),
  'deep': ('#3527B0', [('#5546E8', .85, .15, .50, 1), ('#0B5F8C', .05, .92, .50, 1), ('#8E2F6E', .78, .98, .40, .9)]),
  'dark': ('#0E0D1A', [(mix('#0E0D1A', '#6D5BF6', .40), .88, .10, .45, 1), (mix('#0E0D1A', '#38BDF8', .28), .08, .94, .45, 1), (mix('#0E0D1A', '#FF9ED2', .22), .70, .98, .40, 1)])},
 'folio': {
  'soft': ('#FBFAF8', [(mix('#FBFAF8', '#B0114F', .10), .90, .12, .45, 1), (mix('#FBFAF8', '#0A0A0A', .05), .08, .95, .45, 1)]),
  'deep': ('#0A0A0A', [('#B0114F', .92, .15, .55, 1), ('#5A0A2A', .10, .95, .45, .8)]),
  'dark': ('#0B0B0B', [(mix('#0B0B0B', '#B0114F', .35), .90, .12, .45, 1), ('#151515', .08, .95, .45, 1)])},
 'paper': {
  'soft': ('#F6F1E7', [(mix('#F6F1E7', '#C9A97A', .30), .90, .10, .50, 1), (mix('#F6F1E7', '#A63A26', .12), .08, .95, .45, 1), (mix('#F6F1E7', '#C9A97A', .18), .70, 1.0, .35, .8)]),
  'deep': ('#8E3020', [('#A63A26', .85, .15, .55, 1), ('#5E2A18', .05, .95, .55, 1), ('#6E5434', .95, .95, .35, .8)]),
  'dark': ('#17120D', [(mix('#17120D', '#C9A97A', .22), .88, .12, .50, 1), (mix('#17120D', '#A63A26', .30), .08, .95, .45, 1)])},
}

def field(base, blobs):
    y, x = np.mgrid[0:LH, 0:LW].astype(np.float32); x /= LW; y /= LH
    a = np.zeros((LH, LW, 3), np.float32) + hx(base)
    for c, bx, by, r, s in blobs:
        c = hx(c) if isinstance(c, str) else c
        m = (np.exp(-((x - bx) ** 2 * (W / H) ** 2 + (y - by) ** 2) / (2 * (r * .6) ** 2)) * s)[..., None]
        a = a * (1 - m) + c * m
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(6))
    return np.asarray(im).astype(np.float32)

def grain(a, amp, seed):
    r = np.random.default_rng(seed); n = r.normal(0, amp, (H // 2, W // 2)).astype(np.float32)
    n = np.asarray(Image.fromarray(n, 'F').resize((W, H), Image.BILINEAR))
    return a + n[..., None]

def overlay(theme, kind, a):
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    if theme == 'graphite' and kind in ('soft', 'dark'):          # faint 24 px grid
        g = ((x % 24) < 1) | ((y % 24) < 1)
        a = a + g[..., None] * (-7 if kind == 'soft' else 6)
    if theme == 'folio':                                             # halftone dots, stronger towards the bottom right
        cell = 12; cx = (x % cell) - cell / 2; cy = (y % cell) - cell / 2
        t = np.clip((x / W * .6 + y / H * .7) - .55, 0, 1)            # 0 at top left, up to ~.75 bottom right
        dot = (np.hypot(cx, cy) < (cell * .48) * np.sqrt(t))
        ink = {'soft': hx('#B0114F'), 'deep': hx('#B0114F'), 'dark': hx('#B0114F')}[kind]
        k = {'soft': .10, 'deep': .35, 'dark': .22}[kind]
        a = np.where(dot[..., None], a * (1 - k) + ink * k, a)
    if theme == 'paper':                                             # fibres
        r = np.random.default_rng(7); f = np.zeros((H, W), np.float32)
        for _ in range(900):
            px, py = r.integers(0, W), r.integers(0, H); L = r.integers(10, 40); ang = r.uniform(0, np.pi)
            t = np.arange(L); xx = (px + t * np.cos(ang)).astype(int) % W; yy = (py + t * np.sin(ang)).astype(int) % H
            f[yy, xx] = 1
        f = np.asarray(Image.fromarray((f * 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(.6))).astype(np.float32) / 255
        a = a + f[..., None] * (-14 if kind == 'soft' else 10)
    return a

def fit(a, kind):
    """Every pixel: soft >= L 0.20 (ink #121017 at 4.5:1); deep <= 0.175 (white); dark <= 0.155 (#F2F2F5)."""
    base = a.copy()
    for k in np.linspace(1, 0.4, 61):
        if kind == 'soft':
            b = 255 - (255 - base) * k
            if rel(b).min() >= 0.205: return b, rel(b).min()
        else:
            b = base * k
            if rel(b).max() <= (0.172 if kind == 'deep' else 0.152): return b, rel(b).max()
    return b, rel(b).max()

def save(im, path, kb, q=82):
    soft = 0
    while True:
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6)
        if b.tell() <= kb * 1024: break
        if q > 52: q -= 4; continue
        if soft < 8: im = im.filter(ImageFilter.GaussianBlur(0.5)); soft += 1
        else: break
    open(path, 'wb').write(b.getvalue()); return q, b.tell()

def tile(theme):
    r = np.random.default_rng(3); N = 512
    def periodic(scale, amp):
        n = r.normal(0, 1, (N // scale, N // scale)).astype(np.float32)
        n = np.tile(n, (3, 3)); im = Image.fromarray(n, 'F').resize((N * 3, N * 3), Image.BICUBIC)
        return np.asarray(im)[N:2 * N, N:2 * N] * amp
    if theme == 'aqua':   # cool frosted grain with soft mottling
        base = hx('#F5F8FC'); n = periodic(1, 1.8) + periodic(16, 2.5) + periodic(64, 2)
        a = base[None, None, :] + n[..., None] * np.array([.9, 1, 1.1], np.float32)
    else:                 # lapis: ivory laid paper, faint chain and laid lines
        base = hx('#F7F5EF'); y, x = np.mgrid[0:N, 0:N].astype(np.float32)
        laid = np.sin(y * 2 * np.pi / 4) * 1.1; chain = np.exp(-((x % 64) - 32) ** 2 / 2.0) * -3
        n = periodic(1, 1.8) + periodic(8, 1.6) + laid + chain
        a = base[None, None, :] + n[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

def run(theme):
    d = OUT + theme + '/'; os.makedirs(d, exist_ok=True); res = {}
    for kind, name in (('soft', 'hue-soft'), ('deep', 'hue-deep'), ('dark', 'hue-soft-dark')):
        base, blobs = T[theme][kind]
        a = overlay(theme, kind, grain(field(base, blobs), 1.3 if kind == 'soft' else 1.0, len(theme) * 7 + len(name)))
        a, L = fit(np.clip(a, 0, 255), kind)
        q, n = save(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), d + name + '.webp', 45)
        res[name] = (q, n, L)
        print(theme, name, 'q%d %.1f KB  L %s %.3f' % (q, n / 1024, 'min' if kind == 'soft' else 'max', L))
    if theme in ('aqua', 'lapis'):
        q, n = save(tile(theme), d + 'tex.webp', 30, 80); res['tex'] = (q, n, None); print(theme, 'tex q%d %.1f KB' % (q, n / 1024))
    return res

if __name__ == '__main__':
    for t in (sys.argv[1:] or list(T)): run(t)
