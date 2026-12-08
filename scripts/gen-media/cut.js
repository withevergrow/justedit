// Cut photos out with JustEdit's own background remover, headless.
// node scripts/gen-media/cut.js jobs.json outdir
//   jobs: { name: { src: 'path/under/repo.jpg', model: 'u2net-int8' | 'u2net_human_seg-int8', maxSide: 1280 } }
// Needs a static server on 8790 serving the repo root: python -m http.server 8790 --bind 127.0.0.1
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const jobs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = process.argv[3]; fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ serviceWorkers: 'block' })).newPage();
  p.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
  await p.goto('http://localhost:8790/labs/bg-remove/', { waitUntil: 'networkidle' });
  for (const [name, j] of Object.entries(jobs)) {
    const t = Date.now();
    const data = await p.evaluate(async ({ src, model, maxSide }) => {
      const img = new Image(); img.src = '/' + src; await img.decode();
      const r = await LE.bgRemove.cutout(img, { model, maxSide: maxSide || 1280 });
      return { url: LE.bgRemove.applyMask(img, r.mask).toDataURL('image/png'), cov: r.coverage };
    }, { src: j.src.replace(/\\/g, '/'), model: j.model || 'u2net-int8', maxSide: j.maxSide });
    fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(data.url.split(',')[1], 'base64'));
    console.log(name, j.model, 'coverage', data.cov && data.cov.toFixed(2), (Date.now() - t) + ' ms');
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
