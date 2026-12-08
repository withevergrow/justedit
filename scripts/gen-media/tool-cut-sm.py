"""Media for the All tools page (/tools/), from what each tool already has:
- assets/photos/tools/<slug>/hero.webp (720 px, transparent) -> cut-360.webp (360 px square, transparent, WebP q80).
  The page shows it at 120-240 px in the hero's story cards and the featured cards, so 360 covers 1.5x.
- assets/media/tools/<slug>/clip-sm.mp4 -> assets/photos/tools/<slug>/clip-mid.webp: the frame 3 s in, when the tool is at
  work (clip-sm.jpg is the empty drop screen of the first frame). Posters for the story and featured videos.
Needs ffmpeg on PATH. Run from the repo root, then tools-manifest.py.

    python scripts/gen-media/tool-cut-sm.py [slug ...]
"""
import os
import subprocess
import sys
import tempfile

from PIL import Image

ROOT = os.path.join('assets', 'photos', 'tools')
CLIPS = os.path.join('assets', 'media', 'tools')


def poster(slug):
    clip = os.path.join(CLIPS, slug, 'clip-sm.mp4')
    if not os.path.isfile(clip):
        return 0
    out = os.path.join(ROOT, slug, 'clip-mid.webp')
    with tempfile.TemporaryDirectory() as tmp:
        png = os.path.join(tmp, 'f.png')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '3', '-i', clip, '-frames:v', '1', png], check=True)
        Image.open(png).convert('RGB').save(out, 'WEBP', quality=78, method=4)
    return os.path.getsize(out)


def main(slugs):
    if not slugs:
        slugs = sorted(d for d in os.listdir(ROOT) if os.path.isfile(os.path.join(ROOT, d, 'hero.webp')))
    total = 0
    for slug in slugs:
        src = os.path.join(ROOT, slug, 'hero.webp')
        out = os.path.join(ROOT, slug, 'cut-360.webp')
        if not os.path.isfile(out) or '--force' in sys.argv:
            im = Image.open(src).convert('RGBA').resize((360, 360), Image.LANCZOS)
            im.save(out, 'WEBP', quality=80, method=6)
        size = os.path.getsize(out)
        mid = poster(slug)
        total += size + mid
        print('%-24s cut %6d  poster %6d bytes' % (slug, size, mid))
    print('%d files, %d bytes' % (len(slugs), total))


if __name__ == '__main__':
    main([a for a in sys.argv[1:] if not a.startswith('--')])
