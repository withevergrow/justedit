/* JustEdit originals, display set 2 (Nov 2026): tools/typefoundry/build_set2.py (families_set2.py).
   Every face loads, draws every basic Latin character, the picker lists the set under "Brand & retro",
   PDFs embed it, and nothing downloads until a family is used. tests/fonts-originals.test.js also covers
   coverage, metrics and OTS for every original, these included. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/fonts-originals.json'), 'utf8'));
const SET2 = MANIFEST.families.filter((f) => f.set === 'display-2');
const BASIC = (() => {
  let s = '';
  for (let c = 0x21; c < 0x7f; c++) s += String.fromCharCode(c);
  return s + 'ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝß' +
    'àáâãäåçèéêëìíîïñòóôõöøùúûüýÿ€£¥©®°';
})();
/* Commercial fonts in the owner's set-2 reference sheets: the set must not reuse their names. */
const REFERENCE_NAMES = ['bigstage', 'franie', 'trivane', 'montech', 'juturu', 'freiburg', 'hexa', 'helvena', 'triumph', 'dozed', 'caleb',
  'nority', 'swinger', 'grift', 'monoglyphic', 'merchis', 'dirty weather', 'commune', 'puff balloon', 'konfus', 'grand mighty', 'salty ages',
  'hitchcut', 'palmore', 'soge', 'painful', 'sunny side', 'thumpa'];

async function blank(browser, base) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.msgs = [];
  page.on('console', (m) => page.msgs.push(m.type() + ': ' + m.text()));
  await page.goto(base + '/404.html');
  return page;
}

module.exports = {
  'manifest: ten families with genres, tags, categories, faces, licence, references and original names': async ({ h }) => {
    h.assert(SET2.length >= 10 && SET2.length <= 14, 'ten to fourteen families (' + SET2.length + ')');
    const names = new Set();
    const genres = new Set();
    MANIFEST.families.forEach((f) => { h.assert(!names.has(f.family) && !names.has(f.slug), 'unique name ' + f.family); names.add(f.family); names.add(f.slug); });
    SET2.forEach((f) => {
      const id = f.family;
      h.assert(f.source === 'justedit' && f.intent === 'poster', id + ' source and intent');
      h.assert(f.tags.length >= 4 && f.genre && f.categories.length >= 2, id + ' tags, genre and categories');
      h.assert(f.description.length < 90, id + ' one-line description');
      h.assert(/JustEdit/.test(f.license), id + ' licence');
      Object.keys(f.files).forEach((k) => {
        h.assert(/^(\d00)i?$/.test(k), id + ' face key ' + k);
        h.assert(fs.existsSync(path.join(ROOT, f.files[k].woff2)) && fs.existsSync(path.join(ROOT, f.files[k].woff)), id + ' ' + k + ' files');
      });
      const lic = fs.readFileSync(path.join(ROOT, 'assets/fonts/originals', f.slug, 'LICENSE'), 'utf8');
      h.assert(lic.indexOf(f.family) >= 0 && /No outlines were copied/.test(lic), id + ' LICENSE text');
      h.assert(Array.isArray(f.ref) && f.ref.every((n) => n >= 9 && n <= 11), id + ' records its reference image');
      const low = f.family.toLowerCase();
      h.assert(!REFERENCE_NAMES.some((n) => low.indexOf(n) >= 0), id + ' does not reuse a reference font name');
      genres.add(f.genre);
    });
    h.assert(genres.size === SET2.length, 'one genre per family');
    h.assert(SET2.some((f) => Object.keys(f.files).length >= 5 && f.italic), 'a family with five or more weights and italics');
  },

  'every face loads and draws every basic Latin character (non-blank, no fallback)': async ({ browser, base, h }) => {
    const page = await blank(browser, base);
    const faces = [];
    SET2.forEach((f) => Object.keys(f.files).forEach((k) => faces.push([f.family, k, f.files[k].woff2])));
    const out = await page.evaluate(async ([list, chars]) => {
      const res = [];
      const c = document.createElement('canvas');
      c.width = 160; c.height = 160;
      const x = c.getContext('2d', { willReadFrequently: true });
      const ink = () => { const d = x.getImageData(0, 0, 160, 160).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; };
      for (const [fam, key, file] of list) {
        const name = 'S2-' + fam + '-' + key;
        let face;
        try { face = await new FontFace(name, 'url(/' + file + ')').load(); } catch (e) { res.push({ fam, key, err: e.message }); continue; }
        document.fonts.add(face);
        const blankChars = [];
        const fallback = [];
        for (const ch of chars) {
          x.clearRect(0, 0, 160, 160);
          x.font = '96px "' + name + '"';
          x.fillText(ch, 30, 120);
          if (ink() < 6) blankChars.push(ch);
          x.font = '96px "' + name + '", serif'; const a = x.measureText(ch).width;
          x.font = '96px "' + name + '", monospace'; const b = x.measureText(ch).width;
          if (Math.abs(a - b) > 0.5) fallback.push(ch);
        }
        res.push({ fam, key, blank: blankChars.join(''), fallback: fallback.join('') });
      }
      return res;
    }, [faces, BASIC]);
    out.forEach((r) => {
      h.assert(!r.err, r.fam + ' ' + r.key + ' loads: ' + r.err);
      h.assert(!r.blank, r.fam + ' ' + r.key + ' blank glyphs: ' + r.blank);
      h.assert(!r.fallback, r.fam + ' ' + r.key + ' missing glyphs: ' + r.fallback);
    });
    h.assert(out.length === faces.length && out.length >= 20, 'faces checked: ' + out.length);
    const bad = page.msgs.filter((m) => /OTS|decode/i.test(m));
    h.assert(!bad.length, 'console: ' + bad.join(' | '));
    await page.context().close();
  },

  'kerning on (except the pixel monospace), heavier weights are heavier, italics lean': async ({ browser, base, h }) => {
    const page = await blank(browser, base);
    const res = await page.evaluate(async (fams) => {
      const out = [];
      for (const f of fams) {
        const keys = Object.keys(f.files);
        for (const k of keys) {
          const face = new FontFace(f.family, 'url(/' + f.files[k].woff2 + ')', { weight: String(parseInt(k, 10)), style: /i$/.test(k) ? 'italic' : 'normal' });
          document.fonts.add(await face.load());
        }
        const span = (txt, kern) => {
          const s = document.createElement('span');
          s.style.cssText = 'position:absolute;white-space:pre;font-size:200px;font-family:"' + f.family + '";font-weight:' + parseInt(keys[0], 10) + ';font-kerning:' + kern;
          s.textContent = txt; document.body.appendChild(s);
          const r = s.getBoundingClientRect().width; s.remove(); return r;
        };
        const ink = (w, st) => {
          const c = document.createElement('canvas'); c.width = 1600; c.height = 300;
          const x = c.getContext('2d'); x.font = st + ' ' + w + ' 160px "' + f.family + '"'; x.fillText('Hamburg', 10, 210);
          const d = x.getImageData(0, 0, 1600, 300).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i]; return n;
        };
        const ups = keys.filter((k) => !/i$/.test(k)).map((k) => parseInt(k, 10)).sort((a, b) => a - b);
        out.push({ fam: f.family, mono: f.category === 'mono', av: span('AVTo', 'normal'), avOff: span('AVTo', 'none'),
          inks: ups.map((w) => ink(w, 'normal')), ups });
      }
      return out;
    }, SET2);
    res.forEach((r) => {
      if (r.mono) h.assert(Math.abs(r.av - r.avOff) < 1, r.fam + ': monospace keeps its cells');
      else h.assert(r.avOff - r.av > 4, r.fam + ': kerning applied (' + r.av + ' vs ' + r.avOff + ')');
      for (let i = 1; i < r.inks.length; i++) h.assert(r.inks[i] > r.inks[i - 1] * 1.05, r.fam + ': ' + r.ups[i] + ' heavier than ' + r.ups[i - 1]);
    });
    await page.context().close();
  },

  'on demand: no set-2 font on first load; using one fetches only its face': async ({ browser, base, h }) => {
    const sw = path.join(ROOT, 'sw.js');
    if (fs.existsSync(sw)) h.assert(!/fonts\/originals\/(orbitline|tessbit)/.test(fs.readFileSync(sw, 'utf8')), 'sw.js precaches no set-2 font file');
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const reqs = [];
    page.on('request', (r) => reqs.push(r.url()));
    await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    h.assert(!reqs.some((u) => /fonts\/originals\//.test(u)), 'no original font on first load');
    const listed = await page.evaluate(() => !!(window.LE && LE.fonts && LE.fonts.list().some((f) => f.family === 'Orbitline')));
    if (!listed) {
      await page.addScriptTag({ url: base + '/assets/js/le-fonts.js' }).catch(() => {});
      await page.addScriptTag({ url: base + '/assets/js/le-fonts-originals.js' });
    }
    reqs.length = 0;
    await page.evaluate(() => LE.fonts.load('Orbitline', 900));
    await page.waitForTimeout(300);
    const got = reqs.filter((u) => /fonts\/originals\//.test(u));
    h.assert(got.length === 1 && /orbitline-900\.woff2/.test(got[0]), 'only the used face: ' + got.join(', '));
    h.assert(await page.evaluate(() => document.fonts.check('900 40px Orbitline')), 'Orbitline Black ready');
    await ctx.close();
  },

  'picker: Brand & retro chip lists the set with descriptions; search finds them by idea': async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
    await h.need(page, ['fonts']);
    await h.openPanel(page, 'fonts');
    await page.waitForSelector('.sf-row');
    await page.click('[data-view=originals]');
    await page.waitForSelector('.sf-intents [data-intent=poster]');
    h.assert(await page.evaluate(() => document.querySelector('.sf-intents [data-intent=poster]').getAttribute('data-le-help') === 'fonts-set2.chip'), 'chip carries help');
    await page.click('.sf-intents [data-intent=poster]');
    await page.waitForTimeout(400);
    h.assert.equal(await page.evaluate(() => document.querySelector('.sf-count').textContent), SET2.length + ' fonts', 'count');
    const rows = await page.evaluate(() => Array.from(document.querySelectorAll('.sf-pick')).map((b) => [b.getAttribute('data-fam'), (b.querySelector('small') || {}).textContent]));
    h.assert(rows.length >= 6 && rows.every((r) => SET2.some((f) => f.family === r[0] && f.description === r[1])), 'rows are set-2 families with descriptions: ' + rows.map((r) => r[0]));
    await page.waitForFunction(() => document.querySelector('.sf-row .sf-name.is-ready'));
    const found = await page.evaluate(() => ({ pixel: LE.fonts.search('pixel').map((f) => f.family), woodcut: LE.fonts.search('woodcut').map((f) => f.family), italic: LE.fonts.find('Orbitline').italic }));
    h.assert(found.pixel.indexOf('Tessbit Mono') >= 0, 'search pixel: ' + found.pixel.slice(0, 5));
    h.assert(found.woodcut.indexOf('Hewnblock') >= 0, 'search woodcut: ' + found.woodcut.slice(0, 5));
    h.assert(found.italic === true, 'Orbitline registered with italics');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'PDF: every set-2 family (and the italic) embeds through the app\'s PDF engine': async ({ browser, base, h }) => {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.goto(base + '/pdf-studio/', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LE && window.LE.pdf && window.LE.fonts && window.LE.fonts.list().some((f) => f.family === 'Orbitline'), null, { timeout: 20000 });
    const fams = SET2.map((f) => f.family);
    const out = await page.evaluate(async (list) => {
      await window.LE.pdf.ready();
      const doc = await window.PDFLib.PDFDocument.create();
      doc.addPage([400, 300]);
      let bytes = await doc.save();
      const res = [];
      for (const fam of list) {
        bytes = await window.LE.pdf.headerFooter(bytes, { headerCenter: fam + ' Größe €3.50 Łódź', font: fam, size: 14 });
        const rep = window.LE.pdf.lastReport || { warnings: [] };
        res.push({ fam, warnings: (rep.warnings || []).slice() });
      }
      let s = ''; const u = new Uint8Array(bytes); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
      return { res, b64: btoa(s) };
    }, fams);
    out.res.forEach((r) => h.assert(!r.warnings.some((w) => /font/i.test(w)), r.fam + ': ' + r.warnings.join(' ')));
    const read = await h.pdfRead(browser, base, Buffer.from(out.b64, 'base64'));
    const flat = read.text.replace(/\s+/g, ' ');
    const missing = fams.filter((f) => flat.indexOf(f + ' Größe €3.50 Łódź') < 0);
    h.assert(!missing.length, 'text extracts for every family; missing ' + missing.join(', ') + ' in: ' + read.text.slice(0, 600));
    await ctx.close();
  },

  'text styles: Puffy sticker and Chrome bubble are in the Text panel and use set-2 faces': async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
    await h.openPanel(page, 'text');
    await page.waitForSelector('.sx-combo');
    const labels = await page.evaluate(() => Array.from(document.querySelectorAll('.sx-combo small')).map((s) => s.textContent));
    h.assert(labels.indexOf('Puffy sticker') >= 0 && labels.indexOf('Chrome bubble') >= 0, 'presets listed: ' + labels.join(', '));
    const before = await page.evaluate(() => window.LEStudio.scene.layers().length);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.sx-combo')).find((x) => x.textContent.indexOf('Puffy sticker') >= 0); b.click(); });
    await page.waitForTimeout(300);
    const added = await page.evaluate((n) => window.LEStudio.scene.layers().slice(n).filter((l) => l.type === 'text').map((l) => ({ font: l.font, stroke: l.stroke && l.stroke.width })), before);
    h.assert(added.length === 2 && added.every((l) => l.font === 'Pudgewell' && l.stroke > 0), 'two outlined Pudgewell layers: ' + JSON.stringify(added));
    h.assert.noErrors(page);
    await page.context().close();
  }
};
