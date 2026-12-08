/* JustEdit display originals (Nov 2026): the poster and display set built by
   tools/typefoundry/build_display.py (families_display.py). Checks what users get: every face loads,
   draws every basic Latin character, the picker lists the set, PDFs embed it, and nothing downloads
   until a family is used. tests/fonts-originals.test.js covers coverage, metrics and OTS for every original. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/fonts-originals.json'), 'utf8'));
const DISPLAY = MANIFEST.families.filter((f) => f.intent === 'display');
const BASIC = (() => {
  let s = '';
  for (let c = 0x21; c < 0x7f; c++) s += String.fromCharCode(c);
  return s + 'ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝßàáâãäåçèéêëìíîïñòóôõöøùúûüýÿ€£¥©®°';
})();
/* Commercial fonts in the owner's reference sheets: the display set must not reuse their names. */
const REFERENCE_NAMES = ['alga', 'rainer', 'zc casual', 'falutin', 'nyck', 'digestive', 'bitzer', 'boldonse', 'viltrum', 'txt25', 'zhivov',
  'giboula', 'name sans', 'eckmannpsych', 'joc display', 'motley', 'nan jaune', 'clarette', 'paraiso', 'ompu', 'zeplin', 'cheee', 'mayonnaise',
  'mint grotesk', 'min sans', 'nostra', 'ragequit', 'discordia', 'stupid sans', 'waverse', 'falling script', 'shrill', 'scorpione', 'kante',
  'looklyn', 'auroc', 'paragraf', 'nikolai', 'banto', 'bizzarri', 'boomme', 'newblack', 'roille', 'conthic', 'qebox', 'mystic dream', 'filthy creation'];

async function blank(browser, base) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.msgs = [];
  page.on('console', (m) => page.msgs.push(m.type() + ': ' + m.text()));
  await page.goto(base + '/404.html');
  return page;
}

module.exports = {
  'manifest: the display set with genres, tags, categories, faces, licence and original names': async ({ h }) => {
    h.assert(DISPLAY.length >= 10 && DISPLAY.length <= 14, 'ten to fourteen display families (' + DISPLAY.length + ')');
    const genres = new Set();
    DISPLAY.forEach((f) => {
      const id = f.family;
      h.assert(f.source === 'justedit' && f.collection === 'display', id + ' source and collection');
      h.assert(f.categories.indexOf('Display') >= 0 && f.categories.indexOf('Poster') >= 0, id + ' categories');
      h.assert(f.tags.length >= 3 && f.genre, id + ' tags and genre');
      h.assert(f.files['400'] && f.weights.indexOf(400) >= 0, id + ' has a regular face');
      h.assert(f.description.length < 90, id + ' one-line description');
      h.assert(/JustEdit/.test(f.license), id + ' licence');
      Object.keys(f.files).forEach((k) => {
        h.assert(/^(\d00)i?$/.test(k), id + ' face key ' + k);
        h.assert(fs.existsSync(path.join(ROOT, f.files[k].woff2)) && fs.existsSync(path.join(ROOT, f.files[k].woff)), id + ' ' + k + ' files');
        if (/i$/.test(k)) h.assert(f.italic === true, id + ' marks italic');
      });
      const lic = fs.readFileSync(path.join(ROOT, 'assets/fonts/originals', f.slug, 'LICENSE'), 'utf8');
      h.assert(lic.indexOf(f.family) >= 0 && /No outlines were copied/.test(lic), id + ' LICENSE text');
      const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/fonts/originals', f.slug, 'family.json'), 'utf8'));
      h.assert(Array.isArray(meta.refs) && meta.refs.every((n) => n >= 1 && n <= 6), id + ' records its reference sheets');
      const low = f.family.toLowerCase();
      h.assert(!REFERENCE_NAMES.some((n) => low.indexOf(n) >= 0), id + ' does not reuse a reference font name');
      genres.add(f.genre);
    });
    h.assert(genres.size === DISPLAY.length, 'one genre per family');
    h.assert(DISPLAY.some((f) => f.italic && f.category === 'serif'), 'a serif with an italic');
  },

  'every face loads and draws every basic Latin character (non-blank, no fallback)': async ({ browser, base, h }) => {
    const page = await blank(browser, base);
    const faces = [];
    DISPLAY.forEach((f) => Object.keys(f.files).forEach((k) => faces.push([f.family, k, f.files[k].woff2])));
    const out = await page.evaluate(async ([list, chars]) => {
      const res = [];
      const c = document.createElement('canvas');
      c.width = 160; c.height = 160;
      const x = c.getContext('2d', { willReadFrequently: true });
      const ink = () => { const d = x.getImageData(0, 0, 160, 160).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; };
      for (const [fam, key, file] of list) {
        const name = 'D-' + fam + '-' + key;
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
          /* the same advance under two different fallbacks means the face itself drew it */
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
    h.assert(out.length >= DISPLAY.length * 1.5, 'faces checked: ' + out.length);
    const bad = page.msgs.filter((m) => /OTS|decode/i.test(m));
    h.assert(!bad.length, 'console: ' + bad.join(' | '));
    await page.context().close();
  },

  'Syrupdrop and Jollyhop: calt alternates, drip rules, balloon extents': async ({ browser, base, h }) => {
    const page = await blank(browser, base);
    await page.addScriptTag({ url: base + '/assets/vendor/fontkit.umd.min.js' });
    const pick = (n) => DISPLAY.find((f) => f.family === n).files['400'].woff;
    const out = await page.evaluate(async (files) => {
      const res = {};
      for (const [fam, file] of files) {
        const font = fontkit.create(new Uint8Array(await (await fetch('/' + file)).arrayBuffer()));
        const run = font.layout('mmmm Hello').glyphs.map((g) => g.name);
        const bb = (ch) => { const g = font.glyphForCodePoint(ch.codePointAt(0)); const b = g.bbox; return { minY: b.minY, maxY: b.maxY, name: g.name }; };
        const yMins = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').map((c) => bb(c).minY);
        res[fam] = { run, hyphen: bb('-'), period: bb('.'), mid: bb('·'), c: bb('c'), s: bb('s'), lowest: Math.min.apply(null, yMins),
          dripping: yMins.filter((y) => y < -120).length, glyphs: font.numGlyphs };
      }
      return res;
    }, [['Syrupdrop', pick('Syrupdrop')], ['Jollyhop', pick('Jollyhop')], ['Blimpwell', pick('Blimpwell')]]);
    ['Syrupdrop', 'Jollyhop'].forEach((f) => {
      const r = out[f].run;
      h.assert(r[0] === 'm' && r[1] === 'm.alt' && r[2] === 'm' && r[3] === 'm.alt', f + ': calt alternates doubled letters: ' + r.slice(0, 4));
      h.assert(r.indexOf('l.alt') >= 0, f + ': "ll" in Hello alternates: ' + r.join(' '));
    });
    const s = out.Syrupdrop;
    h.assert(s.dripping >= 20, 'Syrupdrop: most letters and figures drip below the baseline (' + s.dripping + ')');
    /* drips stop at -245; the round caps of p and q's descenders reach -267 by design */
    h.assert(s.lowest >= -270, 'drips stay inside the descender (' + s.lowest + ')');
    h.assert(s.hyphen.minY > 100 && s.period.minY > -40 && s.mid.minY > 100, 'punctuation never drips: ' + JSON.stringify([s.hyphen, s.period, s.mid]));
    h.assert(s.c.minY > -80 && s.s.minY > -80, 'no baseline drip under c and s (would read as a cedilla): ' + s.c.minY + ' / ' + s.s.minY);
    /* inflated descenders must stay inside usWinDescent (350) or Windows clips them */
    h.assert(out.Blimpwell.lowest >= -340, 'Blimpwell balloons stay inside the clipping box (' + out.Blimpwell.lowest + ')');
    await page.context().close();
  },

  'kerning on (except the monospace), Bold heavier, italics lean': async ({ browser, base, h }) => {
    const page = await blank(browser, base);
    const res = await page.evaluate(async (fams) => {
      const out = [];
      for (const f of fams) {
        for (const k of Object.keys(f.files)) {
          const face = new FontFace(f.family, 'url(/' + f.files[k].woff2 + ')', { weight: String(parseInt(k, 10)), style: /i$/.test(k) ? 'italic' : 'normal' });
          document.fonts.add(await face.load());
        }
        const span = (txt, kern) => {
          const s = document.createElement('span');
          s.style.cssText = 'position:absolute;white-space:pre;font-size:200px;font-family:"' + f.family + '";font-kerning:' + kern;
          s.textContent = txt; document.body.appendChild(s);
          const r = s.getBoundingClientRect().width; s.remove(); return r;
        };
        const ink = (w, st) => {
          const c = document.createElement('canvas'); c.width = 1400; c.height = 300;
          const x = c.getContext('2d'); x.font = st + ' ' + w + ' 160px "' + f.family + '"'; x.fillText('Hamburg', 10, 210);
          const d = x.getImageData(0, 0, 1400, 300).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i]; return n;
        };
        out.push({ fam: f.family, mono: f.category === 'mono', av: span('AVTo', 'normal'), avOff: span('AVTo', 'none'),
          bold: !!f.files['700'], r: ink(400, 'normal'), b: f.files['700'] ? ink(700, 'normal') : 0 });
      }
      return out;
    }, DISPLAY);
    res.forEach((r) => {
      if (r.mono) h.assert(Math.abs(r.av - r.avOff) < 1, r.fam + ': monospace keeps its cells');
      else h.assert(r.avOff - r.av > 4, r.fam + ': kerning applied (' + r.av + ' vs ' + r.avOff + ')');
      /* Deepset's 700 is the outline-over-block cut (a style, not more ink). */
      if (r.bold && r.fam !== 'Deepset') h.assert(r.b > r.r * 1.05, r.fam + ': Bold heavier (' + r.r + ' vs ' + r.b + ')');
    });
    await page.context().close();
  },

  'on demand: no display font in the precache or on first load; using one fetches only its face': async ({ browser, base, h }) => {
    const sw = path.join(ROOT, 'sw.js');
    if (fs.existsSync(sw)) h.assert(!/\.\/assets\/fonts\/originals\//.test(fs.readFileSync(sw, 'utf8')), 'sw.js precaches no original font file');
    ['studio/index.html', 'pdf-studio/index.html', 'fonts/index.html', 'index.html'].forEach((p) => {
      const src = fs.readFileSync(path.join(ROOT, p), 'utf8');
      h.assert(!/rel="preload"[^>]+fonts\/originals/.test(src), p + ' preloads no original');
    });
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const reqs = [];
    page.on('request', (r) => reqs.push(r.url()));
    await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    h.assert(!reqs.some((u) => /fonts\/originals\//.test(u)), 'no original font on first load: ' + reqs.filter((u) => /originals/.test(u)).join(', '));
    await page.evaluate(() => window.LE.lazy ? Promise.resolve() : null);
    await page.waitForFunction(() => window.LE && LE.fonts && LE.fonts.list().some((f) => f.family === 'Cratemark'), null, { timeout: 15000 }).catch(() => {});
    const listed = await page.evaluate(() => LE.fonts.list().some((f) => f.family === 'Cratemark'));
    if (!listed) await page.addScriptTag({ url: base + '/assets/js/le-fonts-originals.js' });
    reqs.length = 0;
    await page.evaluate(() => LE.fonts.load('Cratemark', 400));
    await page.waitForTimeout(300);
    const got = reqs.filter((u) => /fonts\/originals\//.test(u));
    h.assert(got.length === 1 && /cratemark-400\.woff2/.test(got[0]), 'only the used face: ' + got.join(', '));
    h.assert(await page.evaluate(() => document.fonts.check('40px Cratemark')), 'Cratemark ready');
    await ctx.close();
  },

  'picker: Display & poster chip lists the set with descriptions; search finds them by idea': async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
    await h.need(page, ['fonts']);
    await h.openPanel(page, 'fonts');
    await page.waitForSelector('.sf-row');
    await page.click('[data-view=originals]');
    await page.waitForSelector('.sf-intents [data-intent=display]');
    h.assert(await page.evaluate(() => document.querySelector('.sf-intents [data-intent=display]').getAttribute('data-le-help') === 'fonts.display'), 'chip carries help');
    await page.click('.sf-intents [data-intent=display]');
    await page.waitForTimeout(400);
    h.assert.equal(await page.evaluate(() => document.querySelector('.sf-count').textContent), DISPLAY.length + ' fonts', 'count');
    const rows = await page.evaluate(() => Array.from(document.querySelectorAll('.sf-pick')).map((b) => [b.getAttribute('data-fam'), (b.querySelector('small') || {}).textContent]));
    h.assert(rows.length >= 6 && rows.every((r) => DISPLAY.some((f) => f.family === r[0] && f.description === r[1])), 'rows are display families with descriptions: ' + rows.map((r) => r[0]));
    await page.waitForFunction(() => document.querySelector('.sf-row .sf-name.is-ready'));
    const found = await page.evaluate(() => ({ stencil: LE.fonts.search('stencil').map((f) => f.family), drip: LE.fonts.search('drip').map((f) => f.family), italic: LE.fonts.find('Gildmore').italic }));
    h.assert(found.stencil.indexOf('Cratemark') >= 0, 'search stencil: ' + found.stencil.slice(0, 5));
    h.assert(found.drip.indexOf('Syrupdrop') >= 0, 'search drip: ' + found.drip.slice(0, 5));
    h.assert(found.italic === true, 'Gildmore registered with italics');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'PDF: display faces (and an italic) embed through the app\'s PDF engine': async ({ browser, base, h }) => {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.goto(base + '/pdf-studio/', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LE && window.LE.pdf && window.LE.fonts && window.LE.fonts.list().some((f) => f.family === 'Polestack'), null, { timeout: 20000 });
    const fams = DISPLAY.map((f) => f.family);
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
      const it = await window.LE.fonts.bytes('Gildmore', 400, true).then((b) => { const f = fontkit.create(new Uint8Array(b)); return { italic: !!(f['OS/2'].fsSelection.italic || (f.head.macStyle && f.head.macStyle.italic)), angle: f.post.italicAngle }; }).catch((e) => ({ err: e.message }));
      let s = ''; const u = new Uint8Array(bytes); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
      return { res, b64: btoa(s), it };
    }, fams);
    out.res.forEach((r) => h.assert(!r.warnings.some((w) => /font/i.test(w)), r.fam + ': ' + r.warnings.join(' ')));
    h.assert(out.it && !out.it.err && out.it.angle < 0, 'italic face for the PDF path: ' + JSON.stringify(out.it));
    const read = await h.pdfRead(browser, base, Buffer.from(out.b64, 'base64'));
    /* pdf.js may read a wide space (Polestack, the monospace) as several: compare with spaces collapsed */
    const flat = read.text.replace(/\s+/g, ' ');
    const missing = fams.filter((f) => flat.indexOf(f + ' Größe €3.50 Łódź') < 0);
    h.assert(!missing.length, 'text extracts for every family; missing ' + missing.join(', ') + ' in: ' + read.text.slice(0, 600));
    await ctx.close();
  }
};
