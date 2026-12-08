// Cut the blossom branches out of the generated sky render with JustEdit's own "Plain colour" remover: the engine
// step "background" (what the studio runs), applied once per sky shade sampled from the empty middle of the picture.
// Then run scripts/gen-media/blossom-touchup.py for the hand-made final touches.
//   CUT_BASE=http://127.0.0.1:<port> node scripts/gen-media/blossom-cut.js     (a server on the repo root: node scripts/serve.js <port>)
// Reads .benchtmp/oa-hub/ai-blossom-sky.png (the gpt-image-2 render, prompt ai-blossom-sky in hub-scenes-ai.json); writes
// .benchtmp/cut/blossom-day-plain.png. The render is staged in tmp-cut/ (the server does not serve dot folders) and removed.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(ROOT, '.benchtmp/oa-hub/ai-blossom-sky.png');
const STAGE = path.join(ROOT, 'tmp-cut');
(async () => {
  fs.mkdirSync(STAGE, { recursive: true });
  fs.mkdirSync(path.join(ROOT, '.benchtmp/cut'), { recursive: true });
  fs.copyFileSync(SRC, path.join(STAGE, 'blossom-day.png'));
  /* Sky shades: the median of the empty middle strip at seven heights. */
  const cols = JSON.parse(execFileSync('python', ['-c', `
import json, numpy as np
from PIL import Image
a = np.asarray(Image.open(r'${SRC}').convert('RGB')).astype(int); h, w, _ = a.shape
print(json.dumps(['#%02x%02x%02x' % tuple(np.median(a[max(0, int(h*f)-6):int(h*f)+6, int(w*0.4):int(w*0.6)].reshape(-1, 3), axis=0).astype(int)) for f in (0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95)]))
`]).toString());
  const b = await chromium.launch();
  try {
    const p = await (await b.newContext({ serviceWorkers: 'block' })).newPage();
    const base = process.env.CUT_BASE || 'http://127.0.0.1:8765';
    await p.goto(base + '/labs/bg-remove/', { waitUntil: 'networkidle' });
    await p.addScriptTag({ url: base + '/assets/js/le-engine.js' });
    await p.waitForFunction(() => window.LE && LE.applySteps);
    const url = await p.evaluate(async (list) => {
      const img = new Image(); img.src = '/tmp-cut/blossom-day.png'; await img.decode();
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0);
      const r = await LE.applySteps(c, list.map((color) => ({ operation: 'background', parameters: { color, tolerance: 14 } })));
      return r.canvas.toDataURL('image/png');
    }, cols);
    fs.writeFileSync(path.join(ROOT, '.benchtmp/cut/blossom-day-plain.png'), Buffer.from(url.split(',')[1], 'base64'));
    console.log('cut with', cols.join(' '));
  } finally {
    await b.close();
    fs.rmSync(STAGE, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });
