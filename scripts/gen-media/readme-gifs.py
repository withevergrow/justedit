#!/usr/bin/env python3
"""The moving pictures of README.md (GitHub plays GIFs from a repository, not videos).

  python scripts/gen-media/readme-gifs.py [studio pdf recipes]      (default: all)

studio, pdf   screen recordings the site already uses (assets/media/pages/), cut and sped up, on a cream mat
recipes       one photo, wiped from look to look; every "after" is the real recipe (recipe-afters.js)

Writes docs/readme/*.gif. Needs ffmpeg on the PATH, Pillow (with WebP) and numpy."""
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont, GifImagePlugin

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs' / 'readme'
MAT, RADIUS = 34, 14
W, H = 960, 600          # the recordings' own size, so their text stays sharp
CREAM = (246, 235, 219)

# (start, end, speed) in seconds of the recording. The fades at both ends and the waiting in the middle are left out.
CLIPS = {
    'studio': ('clip-alt-design', [(0.35, 6.3, 1.0), (6.3, 8.9, 3.0), (8.9, 12.35, 1.0)], 10, 1800),
    'pdf': ('clip-alt-pdf', [(1.0, 5.0, 1.15), (5.0, 11.2, 1.15), (11.2, 14.75, 1.3)], 10, 1800),
}


def rounded(size, radius, scale=4):
    m = Image.new('L', (size[0] * scale, size[1] * scale), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, size[0] * scale - 1, size[1] * scale - 1), radius * scale, fill=255)
    return m.resize(size, Image.LANCZOS)


def write_gif(path, size, frames):
    """frames: [(palette image, (x, y), milliseconds)]. Each frame is only the part that changed, with its own colours;
    index 255 is see-through."""
    with open(path, 'wb') as f:
        f.write(b'GIF89a' + size[0].to_bytes(2, 'little') + size[1].to_bytes(2, 'little') + b'\x00\x00\x00')
        f.write(b'\x21\xff\x0bNETSCAPE2.0\x03\x01\x00\x00\x00')
        for im, at, ms in frames:
            for part in GifImagePlugin.getdata(im, at, duration=ms, disposal=1, transparency=255, include_color_table=True):
                f.write(part)
        f.write(b';')
    print(path.name, size, len(frames), 'frames', round(path.stat().st_size / 1e6, 2), 'MB')


def clip(name):
    src, cuts, fps, hold = CLIPS[name]
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(ROOT / 'assets/media/pages' / (src + '.mp4')), '-f', 'rawvideo',
                          '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
    video = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)
    times = [t for a, b, speed in cuts for t in np.arange(a, b, speed / fps)]
    size = (W + 2 * MAT, H + 2 * MAT)
    mask = np.asarray(rounded((W, H), RADIUS), np.float32)[..., None] / 255
    outside = np.asarray(rounded(size, 24)) < 128

    # Video noise would redraw the whole picture every time: a pixel moves on when it clearly changed, or when a small
    # difference stays for three frames (otherwise faint traces of the last screen would remain).
    shown, full, stale = None, [], np.zeros((H, W), np.int16)
    for t in times:
        now = video[min(len(video) - 1, int(round(t * 24)))].astype(np.int16)
        if shown is None:
            shown = now.copy()
        else:
            off = np.abs(now - shown).max(axis=2)
            stale = np.where(off > 1, stale + 1, 0)
            moved = (off > 9) | (stale >= 3)
            shown[moved], stale[moved] = now[moved], 0
        full.append(shown.astype(np.uint8))

    def place(frame):
        page = np.empty((size[1], size[0], 3), np.float32)
        page[:] = CREAM
        page[MAT:-MAT, MAT:-MAT] = frame * mask + np.float32(CREAM) * (1 - mask)
        return page.round().astype(np.uint8)

    # One palette for the whole clip, from frames spread over it.
    sample = np.concatenate([place(f)[::2, ::2] for f in full[::max(1, len(full) // 14)]])
    palette = Image.fromarray(sample).quantize(255, method=Image.MEDIANCUT, dither=Image.NONE, kmeans=2)
    frames, last = [], None
    for f in full:
        page = place(f)
        idx = np.asarray(Image.fromarray(page).quantize(palette=palette, dither=Image.NONE)).copy()
        idx[outside] = 255
        if last is None:
            box, part = (0, 0), idx
        else:
            diff = idx != last
            if not diff.any():
                frames[-1][2] += 1000 // fps
                continue
            ys, xs = np.where(diff.any(1))[0], np.where(diff.any(0))[0]
            y0, y1, x0, x1 = ys[0], ys[-1] + 1, xs[0], xs[-1] + 1
            part = np.where(diff, idx, 255)[y0:y1, x0:x1]
            box = (int(x0), int(y0))
        last = idx
        im = Image.fromarray(part.astype(np.uint8), 'P')
        im.putpalette((palette.getpalette() + [0] * 768)[:768])
        frames.append([im, box, 1000 // fps])
    frames[-1][2] += hold
    write_gif(OUT / (name + '.gif'), size, frames)


def recipes():
    photos = 'assets/photos/pages/recipes/'
    looks = [('Original', 'rcp-travel-01'), ('Golden Hour', 'mood-warm-after'), ('Pastel Dream', 'mood-airy-after'),
             ('Vintage Film', 'mood-film-after'), ('Noir', 'mood-mono-after')]
    size = (1000, 600)
    font = ImageFont.truetype(str(font_file()), 46)
    try:
        font.set_variation_by_axes([800])
    except OSError:
        pass
    outside = np.asarray(rounded(size, 20)) < 128
    pages = []
    for name, file in looks:
        im = Image.open(ROOT / photos / (file + '.webp')).convert('RGB')
        im = im.resize((size[0], round(size[0] * im.height / im.width)), Image.LANCZOS)
        im = im.crop((0, (im.height - size[1]) // 2, size[0], (im.height - size[1]) // 2 + size[1]))
        big = Image.new('L', (size[0] * 2, size[1] * 2), 0)
        w = font.getlength(name)
        ImageDraw.Draw(big).rounded_rectangle((56, (size[1] - 102) * 2, 56 + (w + 56) * 2, (size[1] - 28) * 2), 74, fill=255)
        im.paste((255, 251, 244), mask=big.resize(size, Image.LANCZOS))
        ImageDraw.Draw(im).text((56, size[1] - 69), name, (20, 22, 43), font=font, anchor='lm')
        q = im.quantize(254, method=Image.MEDIANCUT, kmeans=2)
        q = im.quantize(palette=q, dither=Image.FLOYDSTEINBERG)
        colours = (q.getpalette() + [0] * 768)[:762] + [255, 255, 255, 0, 0, 0]
        idx = np.asarray(q).copy()
        idx[outside] = 255
        pages.append((idx, colours))

    def part(idx, colours):
        im = Image.fromarray(idx.astype(np.uint8), 'P')
        im.putpalette(colours)
        return im
    frames = [[part(*pages[0]), (0, 0), 1500]]
    steps = 22
    for k in range(1, len(pages) + 1):
        idx, colours = pages[k % len(pages)]
        x = 0
        for s in range(1, steps + 1):                 # eased wipe, left to right, with a white edge
            u = s / steps
            to = round(size[0] * (u * u * (3 - 2 * u)))
            edge = min(size[0], to + 4) if s < steps else to
            strip = idx[:, x:edge].copy()
            strip[:, to - x:][~outside[:, to:edge]] = 254
            frames.append([part(strip, colours), (x, 0), 40])
            x = to
        frames[-1][2] = 1500 if k < len(pages) else 40
    write_gif(OUT / 'recipes.gif', size, frames)


def font_file():
    """The bundled Playfair Display italic, unpacked from WOFF2 for Pillow."""
    import tempfile
    from fontTools.ttLib import TTFont
    f = TTFont(next((ROOT / 'assets/fonts/library/playfair-display').glob('playfair-display-latin-vi.*.woff2')))
    f.flavor = None
    out = Path(tempfile.gettempdir()) / 'je-readme-playfair-italic.ttf'
    f.save(out)
    return out


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for what in sys.argv[1:] or ['studio', 'pdf', 'recipes']:
        recipes() if what == 'recipes' else clip(what)
