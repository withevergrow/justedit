# Contact sheet of frames from a clip, to check it. python scripts/gen-media/frames.py clip.mp4 out.jpg [n]
import subprocess, sys, os, tempfile
from PIL import Image
src, out = sys.argv[1], sys.argv[2]; n = int(sys.argv[3]) if len(sys.argv) > 3 else 6
d = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout)
tmp = tempfile.mkdtemp(); ims = []
for i in range(n):
    t = d * (i + 0.5) / n; f = os.path.join(tmp, '%d.png' % i)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '%.2f' % t, '-i', src, '-frames:v', '1', f]); im = Image.open(f); im.thumbnail((480, 600)); ims.append(im)
w, h = ims[0].size; cols = 3 if w > h else n
s = Image.new('RGB', (cols * w, ((n + cols - 1) // cols) * h), 'white')
for i, im in enumerate(ims): s.paste(im, ((i % cols) * w, (i // cols) * h))
s.save(out, quality=80); print(out, '%.1fs' % d)
