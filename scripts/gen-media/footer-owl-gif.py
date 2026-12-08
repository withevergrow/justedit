"""Builds assets/img/footer/scene/owl.gif from the PNG frames that scripts/gen-media/footer-owl.js renders.

    python scripts/gen-media/footer-owl-gif.py <frames folder> <out.gif>

GIF transparency is one bit, so each frame's soft edge is first blended onto the night sky (MATTE), then pixels
under ALPHA_CUT become transparent. One palette for all frames (no shimmer), 70 ms a frame, looped forever.
"""
import sys
from pathlib import Path
from PIL import Image

MATTE = (0x18, 0x20, 0x4A)
ALPHA_CUT = 96
DELAY_MS = 70


def main(folder, out):
    rgba = [Image.open(p).convert('RGBA') for p in sorted(Path(folder).glob('f*.png'))]
    if not rgba:
        raise SystemExit('no frames in ' + folder)
    w, h = rgba[0].size
    flat = []
    for im in rgba:
        bg = Image.new('RGBA', (w, h), MATTE + (255,))
        flat.append(Image.alpha_composite(bg, im).convert('RGB'))
    # one shared palette of 63 colours from all frames side by side; index 63 is transparent
    strip = Image.new('RGB', (w * len(flat), h))
    for i, im in enumerate(flat):
        strip.paste(im, (i * w, 0))
    pal = strip.quantize(colors=63, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    frames = []
    for im, src in zip(flat, rgba):
        q = im.quantize(palette=pal, dither=Image.Dither.NONE)
        mask = src.getchannel('A').point(lambda a: 255 if a < ALPHA_CUT else 0)
        q.paste(63, mask=mask)
        frames.append(q)
    frames[0].save(out, save_all=True, append_images=frames[1:], duration=DELAY_MS, loop=0,
                   transparency=63, disposal=2, optimize=False)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
