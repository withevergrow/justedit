# Phone-size tool clips: 640x400 clip-sm.jpg (<= 25 KB), clip-sm.webm and clip-sm.mp4 next to every tool clip, same frames.
# python scripts/gen-media/tool-sm.py [slug ...]      then python scripts/gen-media/tools-manifest.py
import io, os, subprocess, sys
from PIL import Image

MEDIA, PHOTOS = 'assets/media/tools/', 'assets/photos/tools/'
FIRST = ['image-compressor', 'merge-pdf', 'word-counter', 'password-generator']
slugs = sys.argv[1:] or sorted(d for d in os.listdir(MEDIA) if os.path.exists(MEDIA + d + '/clip.mp4'))
slugs = [s for s in FIRST if s in slugs] + [s for s in slugs if s not in FIRST]

def ff(args):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-y'] + args, capture_output=True)
    if r.returncode: raise SystemExit(r.stderr.decode())

for s in slugs:
    src = MEDIA + s + '/clip.mp4'
    vf = 'scale=640:400:flags=lanczos'
    ff(['-i', src, '-vf', vf, '-an', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '30', '-pix_fmt', 'yuv420p', '-profile:v', 'main', '-movflags', '+faststart', MEDIA + s + '/clip-sm.mp4'])
    ff(['-i', src, '-vf', vf, '-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '38', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '1', '-pix_fmt', 'yuv420p', MEDIA + s + '/clip-sm.webm'])
    im = Image.open(PHOTOS + s + '/clip.jpg').convert('RGB').resize((640, 400), Image.LANCZOS)
    q = 70
    while True:
        b = io.BytesIO(); im.save(b, 'JPEG', quality=q, optimize=True, progressive=True)
        if b.tell() <= 25 * 1024 or q <= 40: break
        q -= 4
    open(PHOTOS + s + '/clip-sm.jpg', 'wb').write(b.getvalue())
    k = lambda f: round(os.path.getsize(f) / 1024)
    print(s, 'jpg q%d %d KB' % (q, k(PHOTOS + s + '/clip-sm.jpg)'.rstrip(')'))), 'mp4', k(MEDIA + s + '/clip-sm.mp4'), 'KB webm', k(MEDIA + s + '/clip-sm.webm'), 'KB')
