/* The maker cards and UI chips for the comparison pages (run through scripts/render-alt-visuals.js, which has the header).
   chips(): screenshots of real panels in the Design Studio, Expert mode and the PDF Studio, at 2x, cached in .benchtmp/alt/chip/.
   makers(): one picture per card in CARDS: a coloured card, a real result from the app, a BEN2 cut-out breaking out of the top,
   and floating chips; screenshot with a transparent background and saved as WebP in assets/photos/pages/alt/. */
'use strict';
const fs = require('fs');
const path = require('path');

/* ---------- Chips ---------- */
/* The union of the boxes of elements whose own text matches, inside `scope`, padded. */
async function clipOf(p, scope, texts, pad, opts) {
  opts = opts || {};
  return p.evaluate(([sc, ts, pd, o]) => {
    const root = document.querySelector(sc); if (!root) return null;
    const rr = root.getBoundingClientRect();
    let top = Infinity, bottom = -Infinity, left = Infinity, right = -Infinity;
    for (const t of ts) {
      const all = Array.from(root.querySelectorAll('*')).filter((e) => e.offsetParent !== null && e.children.length === 0 && (e.textContent || '').trim() === t);
      const el = all[0]; if (!el) return { missing: t };
      const b = (o.up ? el.closest(o.up) || el : el).getBoundingClientRect();
      top = Math.min(top, b.top); bottom = Math.max(bottom, b.bottom); left = Math.min(left, b.left); right = Math.max(right, b.right);
    }
    if (o.full) { left = rr.left + (o.inset || 0); right = rr.right - (o.inset || 0); }
    return { x: Math.round(left - pd), y: Math.round(top - pd), width: Math.round(right - left + pd * 2), height: Math.round(bottom - top + pd * 2 + (o.extra || 0)) };
  }, [scope, texts, pad, opts]);
}
async function shootClip(p, file, clip) {
  if (!clip || clip.missing) { console.log('  chip skipped', path.basename(file), clip && clip.missing ? '(no "' + clip.missing + '")' : ''); return false; }
  await p.screenshot({ path: file, clip });
  console.log('  chip', path.basename(file), clip.width + 'x' + clip.height);
  return true;
}
async function studio(ctx, base, photo) {
  const p = await ctx.newPage();
  await p.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  if (photo) {
    await p.evaluate(async (s) => { const b = await (await fetch(s)).blob(); await window.LEStudio.newFromPhoto(new File([b], 'photo.webp', { type: b.type })); }, photo);
    await p.waitForTimeout(600);
  }
  return p;
}
async function chips(ctx0, base, dirs) {
  const { CHIP } = dirs;
  fs.mkdirSync(CHIP, { recursive: true });
  const browser = ctx0.browser();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await ctx.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('le-studio-coach', '"done"'); localStorage.setItem('le-photo-setup', '"seen"'); localStorage.setItem('le-expert-mask-view', '"off"'); } catch (e) { /* storage blocked */ } });
  const C = (n) => path.join(CHIP, n + '.png');
  const PB = '#sx-panel-body';
  /* Design Studio */
  let p = await studio(ctx, base, '/assets/photos/stock/campaign-people/campaign-people-05.webp');
  const open = async (id, o) => { await p.evaluate(([i, oo]) => window.LEStudio.openPanel(i, oo || {}), [id, o || null]); await p.waitForTimeout(2200); };
  await open('filters');
  await p.waitForTimeout(2500);
  const fl = await p.evaluate((sc) => { const root = document.querySelector(sc); const leaf = (t) => Array.from(root.querySelectorAll('*')).find((e) => e.offsetParent && !e.children.length && e.textContent.trim() === t); const a = leaf('Luminous Skin'), b = leaf('Window Light'); if (!a || !b) return null; const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), w = rb.right - ra.left; return { x: Math.round(ra.left - 10), y: Math.round(ra.top - w / 3 - 4), width: Math.round(w + 20), height: Math.round(rb.bottom - ra.top + w / 3 + 14) }; }, PB);
  await shootClip(p, C('filters'), fl);
  await open('cutout');
  await shootClip(p, C('cutout'), await clipOf(p, PB, ['Remove background', 'Soft edges for hair'], 14, { up: 'button,label', full: true, inset: 4 }));
  await open('templates');
  await p.waitForTimeout(1500);
  const sr = await p.evaluate((sc) => { const i = document.querySelector(sc + ' input'); if (!i) return null; /* the live count changes as templates are added: the chip shows no number */ if (/\d/.test(i.placeholder)) i.placeholder = 'Search templates'; const b = (i.closest('label,div') || i).getBoundingClientRect(); return { x: Math.round(b.left - 10), y: Math.round(b.top - 10), width: Math.round(b.width + 20), height: Math.round(b.height + 70) }; }, PB);
  await shootClip(p, C('search'), sr);
  /* Expert: a curve, the layers panel with an adjustment layer and its mask, the Heal options bar */
  await p.evaluate(() => window.LEStudio.mode('expert'));
  await p.waitForFunction(() => window.LE.expert && window.LE.expert.active());
  await p.evaluate(() => window.LE.fxBoot.load());
  await p.waitForTimeout(2500);
  await p.evaluate(() => { const X = window.LE.expert, id = window.LEStudio.targetImage().id; X.doc.addFx(id, 'curves', { p: { curve: { master: [[0, 0], [0.25, 0.17], [0.75, 0.85], [1, 1]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [0.5, 0.46], [1, 1]] } } }, 'chip'); });
  await p.waitForTimeout(800);
  const lt = p.locator('#xp-right button.xp-pane-tog[aria-expanded="true"]', { hasText: 'Layers' }).first();
  if (await lt.count()) await lt.click();
  await p.waitForTimeout(400);
  await p.evaluate(() => window.LE.expert.workspace.components().develop.reveal('curves', true));
  await p.waitForTimeout(900);
  await p.evaluate(() => document.querySelector('#xp-right [data-card="curves"]').scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(500);
  const cv = await p.evaluate(() => { const e = document.querySelector('#xp-right [data-card="curves"]'); const b = e.getBoundingClientRect(); const s = e.querySelector('.xp-curve-svg').getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), width: Math.round(b.width), height: Math.round(Math.min(s.bottom + 12, innerHeight) - b.top) }; });
  await shootClip(p, C('curves'), cv);
  const lo = p.locator('#xp-right button.xp-pane-tog[aria-expanded="false"]', { hasText: 'Layers' }).first();
  if (await lo.count()) await lo.click();
  await p.waitForTimeout(400);
  await p.locator('#xp-right .xp-lay-foot [data-act="adj"]').click(); await p.waitForTimeout(400);
  await p.keyboard.type('exposure'); await p.waitForTimeout(400); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
  await p.evaluate(() => { const X = window.LE.expert, a = window.LEStudio.scene.layers().find((l) => l.type === 'adjust'); X.doc.setMask(a.id, null, { parts: [Object.assign(X.maskPart('linear'), { x0: 0.5, y0: 0.08, x1: 0.5, y1: 0.55 })] }, 'chipm'); window.LEStudio.scene.update(a.id, { blend: 'multiply', opacity: 0.8 }); });
  await p.waitForTimeout(1000);
  const lay = await p.evaluate(() => { const a = document.querySelector('#xp-right .xp-lay-props'), f = document.querySelector('#xp-right .xp-lay-foot'); if (!a || !f) return null; const b = a.getBoundingClientRect(), c = f.getBoundingClientRect(); return { x: Math.round(b.left - 6), y: Math.round(b.top - 8), width: Math.round(b.width + 12), height: Math.round(c.top - b.top + 4) }; });
  await shootClip(p, C('layers'), lay);
  await p.evaluate(() => window.LEStudio.scene.select([]));
  await p.locator('button[aria-label^="Heal ("]').first().click(); await p.waitForTimeout(900);
  const ob = await p.evaluate(() => { const o = document.querySelector('.xp-opts'); if (!o) return null; const b = o.getBoundingClientRect(); return { x: Math.round(b.left - 10), y: Math.round(b.top - 8), width: Math.round(b.width + 20), height: Math.round(b.height + 16) }; });
  await shootClip(p, C('heal'), ob);
  await p.close();

  /* PDF Studio */
  p = await ctx.newPage();
  await p.goto(base + '/pdf-studio/', { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.PS && window.LE && window.LE.pdf);
  await p.evaluate(() => window.LE.pdf.ready());
  await p.evaluate(async () => {
    const P = window.PDFLib; const d = await P.PDFDocument.create(); const f = await d.embedFont(P.StandardFonts.Helvetica), fb = await d.embedFont(P.StandardFonts.HelveticaBold);
    const ink = P.rgb(0.1, 0.11, 0.16), line = P.rgb(0.86, 0.87, 0.9);
    const pg = d.addPage([595.28, 841.89]);
    pg.drawRectangle({ x: 0, y: 781.89, width: 595.28, height: 60, color: P.rgb(0.16, 0.33, 0.62) });
    pg.drawText('Northwind Studio', { x: 56, y: 806, size: 18, font: fb, color: P.rgb(1, 1, 1) });
    pg.drawText('Services agreement', { x: 56, y: 720, size: 24, font: fb, color: ink });
    pg.drawText('Issued 18 November 2026 (sample)', { x: 56, y: 698, size: 11, font: f, color: P.rgb(0.42, 0.44, 0.5) });
    let y = 650; for (let i = 0; i < 16; i++) { pg.drawRectangle({ x: 56, y, width: i % 5 === 4 ? 260 : 483, height: 7, color: line }); y -= 22; if (i % 5 === 4) y -= 14; }
    await window.PS.addFiles([new File([await d.save()], 'Agreement.pdf', { type: 'application/pdf' })]);
  });
  await p.waitForTimeout(1800);
  const pv = await p.evaluate(() => { const e = document.querySelector('.pv-page'); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), width: Math.round(b.width), height: Math.round(Math.min(b.height, innerHeight - b.top - 60)) }; });
  await shootClip(p, C('pdf-page'), pv);
  const tb = await p.evaluate(() => { const all = Array.from(document.querySelectorAll('button')).filter((b) => b.offsetParent && /^(Select|Text|Edit text|Highlight|Draw)$/.test(b.textContent.trim())); if (all.length < 3) return null; const bs = all.map((b) => b.getBoundingClientRect()); const l = Math.min(...bs.map((b) => b.left)), r = Math.max(...bs.map((b) => b.right)), t = Math.min(...bs.map((b) => b.top)), bo = Math.max(...bs.map((b) => b.bottom)); return { x: Math.round(l - 10), y: Math.round(t - 8), width: Math.round(r - l + 20), height: Math.round(bo - t + 16) }; });
  await shootClip(p, C('pdf-toolbar'), tb);
  const pane = '.ps-pane:not([hidden])';
  const panel = async (id) => { await p.evaluate((i) => window.PS.openPanel(i), id); await p.waitForTimeout(1300); };
  await panel('sign');
  const can = p.locator('.ps-pane[data-pane="sign"] .ps-pad canvas').first();
  const cb = await can.boundingBox().catch(() => null);
  if (cb) {
    const SIG = 'M4 34c10-2 14-24 22-24 7 0-4 30 4 30 6 0 10-20 16-20 5 0 1 14 7 14 5 0 9-10 14-10 4 0 2 8 7 8 8 0 18-8 30-10 10-2 20 0 30 2';
    const pts = await p.evaluate(([d, bx, by, bw, bh]) => { const NS = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(NS, 'svg'), pa = document.createElementNS(NS, 'path'); pa.setAttribute('d', d); svg.appendChild(pa); document.body.appendChild(svg); const L = pa.getTotalLength(), out = [], k = bw * 0.78 / 160; for (let i = 0; i <= 90; i++) { const q = pa.getPointAtLength(L * i / 90); out.push([bx + bw * 0.1 + q.x * k, by + bh * 0.5 - 24 * k + q.y * k]); } svg.remove(); return out; }, [SIG, cb.x, cb.y, cb.width, cb.height]);
    await p.mouse.move(pts[0][0], pts[0][1]); await p.mouse.down(); for (const q of pts) await p.mouse.move(q[0], q[1]); await p.mouse.up();
    await p.waitForTimeout(400);
  }
  await shootClip(p, C('pdf-sign'), await clipOf(p, '.ps-pane[data-pane="sign"]', ['Signature', 'Use a finger, stylus or mouse'], 12, { full: true, inset: 6 }));
  await panel('convert');
  await shootClip(p, C('pdf-convert'), await clipOf(p, '.ps-pane[data-pane="convert"]', ['Into PDF', 'Scan with camera'], 10, { full: true, inset: 6 }));
  await shootClip(p, C('pdf-ocr'), await clipOf(p, '.ps-pane[data-pane="convert"]', ['Make searchable (OCR)'], 14, { full: true, inset: 6, extra: 44 }));
  await panel('protect');
  await shootClip(p, C('pdf-protect'), await clipOf(p, '.ps-pane[data-pane="protect"]', ['Make it safe to send', 'Hide information for good'], 12, { full: true, inset: 6, up: 'button,a,li,[role=button]' }));
  await panel('pages');
  await shootClip(p, C('pdf-pages'), await clipOf(p, '.ps-pane[data-pane="pages"]', ['Rotate left', 'Organize'], 10, { full: true, inset: 6, up: 'button' }));
  void pane;
  await p.close();
  await ctx.close();
}

/* ---------- Maker cards ----------
   person: a campaign photo id cut out in .benchtmp/alt/cut/; content: a real result (repo-relative); chips: chip names. */
const CARDS = {
  canva: [
    { id: 'poster', color: ['#5b7cfa', '#8fa8ff'], content: 'assets/data/templates/gallery/previews/a4-exhibition.webp', person: 'campaign-people-03', chips: [['search', 'tl']] },
    { id: 'instagram', color: ['#f472b6', '#fbcfe8'], content: 'assets/data/templates/gallery/previews/ig-weekend-lifestyle.webp', person: 'campaign-people-07', chips: [['filters', 'bl']] },
    { id: 'thumbnail', color: ['#facc15', '#fde68a'], content: 'assets/data/templates/gallery/previews/yt-desk-setup.webp', wide: true, person: 'campaign-people-04', chips: [['cutout', 'tl']] },
    { id: 'invitation', color: ['#fb7185', '#fecdd3'], content: 'assets/data/templates/gallery/previews/inv-wedding-photo.webp', person: 'campaign-people-12', chips: [] },
    { id: 'resume', color: ['#34d399', '#bbf7d0'], content: 'assets/img/makers/resume.webp', person: 'campaign-people-10', chips: [] },
    { id: 'business-card', color: ['#a78bfa', '#ddd6fe'], content: 'assets/data/templates/gallery/previews/bc-botanical.webp', wide: true, person: 'campaign-people-14', chips: [] },
    { id: 'linkedin', color: ['#38bdf8', '#bae6fd'], content: 'assets/data/templates/gallery/previews/li-hiring-swiss.webp', person: 'campaign-people-09', chips: [['search', 'bl']] },
    { id: 'collage', color: ['#fb923c', '#fed7aa'], content: 'assets/photos/pages/card/collage-maker.webp', wide: true, person: 'campaign-sport-02', chips: [['adjust', 'tl']] },
  ],
  photoshop: [
    { id: 'cutout', color: ['#22d3ee', '#a5f3fc'], checker: true, person: 'campaign-people-13', chips: [['cutout', 'tl']] },
    { id: 'retouch', color: ['#f9a8d4', '#fce7f3'], content: 'assets/photos/pages/card/portrait-retouching.webp', wide: true, person: 'campaign-beauty-05', chips: [['heal', 'tl']] },
    { id: 'relight', color: ['#fbbf24', '#fde68a'], content: 'assets/photos/pages/card/relight.webp', wide: true, person: 'campaign-people-08', chips: [['curves', 'bl']] },
    { id: 'shadows', color: ['#c4b5fd', '#ede9fe'], content: 'assets/photos/pages/card/product-shadows.webp', wide: true, person: null, chips: [['adjust', 'tl']] },
    { id: 'compositing', color: ['#60a5fa', '#bfdbfe'], content: 'assets/photos/pages/card/compositing.webp', wide: true, person: 'campaign-sport-02', chips: [['layers', 'bl']] },
    { id: 'grading', color: ['#fb923c', '#fed7aa'], content: 'assets/photos/pages/card/colour-grading.webp', wide: true, person: 'campaign-people-05', chips: [['curves', 'tl']] },
  ],
  pdf: [
    { id: 'merge', color: ['#60a5fa', '#dbeafe'], page: true, stack: true, chips: [['pdf-pages', 'bl']] },
    { id: 'sign', color: ['#a78bfa', '#ede9fe'], page: true, person: 'campaign-people-14', chips: [['pdf-sign', 'bl']] },
    { id: 'redact', color: ['#6366f1', '#c7d2fe'], page: true, redact: true, chips: [['pdf-protect', 'bl']] },
    { id: 'ocr', color: ['#facc15', '#fef9c3'], page: true, mark: true, chips: [['pdf-ocr', 'bl']] },
    { id: 'compress', color: ['#34d399', '#d1fae5'], page: true, person: 'campaign-people-07', chips: [['pdf-toolbar', 'tl']] },
    { id: 'forms', color: ['#fb7185', '#ffe4e6'], content: 'assets/photos/pages/card/fillable-pdf-forms.webp', wide: true, chips: [['pdf-toolbar', 'bl']] },
    { id: 'convert', color: ['#38bdf8', '#e0f2fe'], page: true, stack: true, chips: [['pdf-convert', 'bl']] },
    { id: 'scan', color: ['#fb923c', '#ffedd5'], content: 'assets/photos/pages/card/camera-scan.webp', wide: true, person: 'campaign-people-07', chips: [['pdf-ocr', 'tl']] },
  ],
};

const SCENE = `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;background:transparent}
#s{position:relative;width:600px;height:720px;overflow:hidden;font-family:system-ui,sans-serif}
.card{position:absolute;left:30px;top:190px;width:540px;height:500px;border-radius:44px;overflow:hidden;box-shadow:0 30px 60px -30px rgba(20,20,50,.45)}
.card::after{content:"";position:absolute;inset:0;background:radial-gradient(120% 80% at 20% 0%,rgba(255,255,255,.35),transparent 60%);pointer-events:none}
.grain{position:absolute;inset:0;opacity:.18;mix-blend-mode:overlay}
.content{position:absolute;border-radius:18px;box-shadow:0 18px 40px -12px rgba(0,0,0,.45);object-fit:cover;background:#fff}
.page{position:absolute;border-radius:10px;box-shadow:0 24px 50px -14px rgba(0,0,0,.45);background:#fff}
.who{position:absolute;left:0;top:0;width:600px;height:690px;overflow:hidden;pointer-events:none}
.who canvas{position:absolute;filter:drop-shadow(0 18px 22px rgba(0,0,0,.28))}
.chip{position:absolute;border-radius:20px;background:#fff;padding:8px;box-shadow:0 22px 44px -12px rgba(20,20,60,.42),0 0 0 1px rgba(20,20,60,.06)}
.chip img{display:block;border-radius:12px}
.checker{position:absolute;inset:0;background-color:#fff;background-image:linear-gradient(45deg,#e8ecf3 25%,transparent 25%,transparent 75%,#e8ecf3 75%),linear-gradient(45deg,#e8ecf3 25%,transparent 25%,transparent 75%,#e8ecf3 75%);background-size:36px 36px;background-position:0 0,18px 18px;opacity:.55}
.bar{position:absolute;background:#111;border-radius:2px}
</style></head><body><div id="s"></div></body></html>`;

/* Lays one card out in the scene page and resolves when the pictures are drawn. */
function drawCard(spec) {
  const s = document.getElementById('s');
  s.innerHTML = '';
  const load = (u) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('no ' + u)); i.src = u; });
  const card = document.createElement('div'); card.className = 'card';
  card.style.background = 'linear-gradient(150deg,' + spec.color[0] + ',' + spec.color[1] + ')';
  s.appendChild(card);
  if (spec.checker) { const c = document.createElement('div'); c.className = 'checker'; card.appendChild(c); }
  const jobs = [];
  const person = !!spec.personUrl;
  const who = document.createElement('div'); who.className = 'who'; s.appendChild(who);
  /* The result: a portrait design on the left, a wide one across the lower card, or a PDF page breaking out of the top. */
  if (spec.contentUrl) {
    const im = document.createElement('img'); im.className = 'content'; im.src = spec.contentUrl;
    if (spec.wide) Object.assign(im.style, person ? { left: '44px', top: '430px', width: '320px', height: '210px', transform: 'rotate(-3deg)' } : { left: '70px', top: '250px', width: '460px', height: '300px', transform: 'rotate(-2deg)' });
    else Object.assign(im.style, person ? { left: '58px', top: '330px', width: '210px', height: '297px', transform: 'rotate(-5deg)' } : { left: '170px', top: '240px', width: '260px', height: '368px', transform: 'rotate(-3deg)' });
    s.appendChild(im); jobs.push(im.decode());
  }
  if (spec.pageUrl && spec.stack) [[-9, 120, 104], [6, 196, 92]].forEach(([r, l, t]) => {
    const w2 = document.createElement('div'); w2.className = 'page';
    Object.assign(w2.style, { left: l + 'px', top: t + 'px', width: '270px', height: '370px', transform: 'rotate(' + r + 'deg)', overflow: 'hidden', opacity: '0.96' });
    const i2 = document.createElement('img'); i2.src = spec.pageUrl; i2.style.cssText = 'width:100%;display:block;filter:hue-rotate(' + (r * 14) + 'deg)';
    w2.appendChild(i2); s.appendChild(w2); jobs.push(i2.decode());
  });
  if (spec.pageUrl) {
    const wrap = document.createElement('div'); wrap.className = 'page';
    Object.assign(wrap.style, person ? { left: '60px', top: '90px', width: '250px', height: '340px', transform: 'rotate(-6deg)', overflow: 'hidden' } : { left: '165px', top: '80px', width: '290px', height: '420px', transform: 'rotate(-3deg)', overflow: 'hidden' });
    const im = document.createElement('img'); im.src = spec.pageUrl; im.style.cssText = 'width:100%;display:block';
    wrap.appendChild(im);
    if (spec.mark) { const b = document.createElement('div'); Object.assign(b.style, { position: 'absolute', left: '17%', top: '36.5%', width: '58%', height: '16px', background: 'rgba(250,204,21,.55)', borderRadius: '3px', outline: '2px solid rgba(37,99,235,.55)' }); wrap.appendChild(b); }
    if (spec.redact) [[0.18, 0.36, 0.5], [0.18, 0.45, 0.72], [0.4, 0.58, 0.36]].forEach(([x, y, w]) => { const b = document.createElement('div'); b.className = 'bar'; Object.assign(b.style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: '14px' }); wrap.appendChild(b); });
    s.appendChild(wrap); jobs.push(im.decode());
  }
  if (person) {
    jobs.push(load(spec.personUrl).then((im) => {
      /* Trim the transparent margin, then stand the person on the card's right, head well above its top edge. */
      const c0 = document.createElement('canvas'); c0.width = im.naturalWidth; c0.height = im.naturalHeight; const x0 = c0.getContext('2d'); x0.drawImage(im, 0, 0);
      const d = x0.getImageData(0, 0, c0.width, c0.height).data; let l = c0.width, r = 0, t = c0.height, b = 0;
      for (let y = 0; y < c0.height; y += 2) for (let x = 0; x < c0.width; x += 2) if (d[(y * c0.width + x) * 4 + 3] > 40) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
      const w = r - l, h = b - t, H = spec.personH || 640, k = H / h, W = w * k;
      const cv = document.createElement('canvas'); cv.width = Math.round(W); cv.height = Math.round(H);
      cv.getContext('2d').drawImage(c0, l, t, w, h, 0, 0, cv.width, cv.height);
      cv.style.left = Math.round(Math.min(560 - W * 0.85, 600 - W) + (spec.dx || 0)) + 'px'; cv.style.top = (Math.max(18, 690 - H + 60)) + 'px';
      if (W > 360) { cv.style.left = Math.round(300 - W / 2 + 90) + 'px'; }
      who.appendChild(cv);
    }));
  }
  const POS = { tl: { left: '0px', top: '150px' }, bl: { left: '0px', bottom: '24px' }, tr: { right: '0px', top: '150px' }, br: { right: '0px', bottom: '24px' } };
  (spec.chipUrls || []).forEach(([u, pos]) => {
    const ch = document.createElement('div'); ch.className = 'chip';
    const im = document.createElement('img'); im.src = u; ch.appendChild(im);
    jobs.push(im.decode().then(() => { const maxW = 300, maxH = 230, k = Math.min(maxW / im.naturalWidth, maxH / im.naturalHeight, 0.5); im.style.width = Math.round(im.naturalWidth * k) + 'px'; }));
    Object.assign(ch.style, POS[pos] || POS.tl, { transform: 'rotate(' + (pos === 'bl' ? 2 : -2) + 'deg)' });
    s.appendChild(ch);
  });
  return Promise.all(jobs).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function makers(ctx0, base, dirs) {
  const { CUT, CHIP, OUT, TMP, webp } = dirs;
  const browser = ctx0.browser();
  const ctx = await browser.newContext({ viewport: { width: 600, height: 720 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  void base;   /* the scene is a blank page: every picture is passed in as data, so no app script runs in it */
  await p.setContent(SCENE);
  const url = (f) => 'data:image/' + (/\.webp$/.test(f) ? 'webp' : 'png') + ';base64,' + fs.readFileSync(f).toString('base64');
  const only = process.env.ALT_CARD;
  for (const [pageId, list] of Object.entries(CARDS)) {
    for (const c of list) {
      if (only && only !== pageId + '-' + c.id) continue;
      const spec = Object.assign({}, c, {
        contentUrl: c.content ? url(path.join(path.resolve(__dirname, '..'), c.content)) : null,
        pageUrl: c.page && fs.existsSync(path.join(CHIP, 'pdf-page.png')) ? url(path.join(CHIP, 'pdf-page.png')) : null,
        personUrl: c.person && fs.existsSync(path.join(CUT, c.person + '.png')) ? url(path.join(CUT, c.person + '.png')) : null,
        chipUrls: (c.chips || []).filter(([n]) => fs.existsSync(path.join(CHIP, n + '.png'))).map(([n, pos]) => [url(path.join(CHIP, n + '.png')), pos]),
      });
      if (c.person && !spec.personUrl) console.log('  note: no cut-out for ' + c.person + ' (run: node scripts/render-alt-visuals.js cuts)');
      await p.evaluate('(' + drawCard.toString() + ')(' + JSON.stringify(spec) + ')');
      const png = path.join(TMP, 'maker-' + pageId + '-' + c.id + '.png');
      await p.locator('#s').screenshot({ path: png, omitBackground: true });
      console.log('  maker', pageId, c.id, webp(png, path.join(OUT, 'maker-' + pageId + '-' + c.id + '.webp'), 80, true) + ' KB');
    }
  }
  await ctx.close();
}

module.exports = { chips, makers, CARDS };
