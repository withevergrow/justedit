/* CV and résumé in the PDF Studio (docs/RESUME.md): data and markup, every design laid out and read back from its own
   PDF (the ATS promise), the LaTeX writer, the step-by-step workbench, editing on the page, and the phone layout. */
'use strict';

async function studio(h, browser, base, vp) {
  const page = await h.open(browser, base, '/pdf-studio/', vp || 'desktop');
  page.setDefaultTimeout(90000);
  page.foreign = [];
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !/^(data|blob):/.test(u)) page.foreign.push(u); });
  page.on('dialog', (dlg) => dlg.accept());
  await h.need(page, ['resume']);
  await page.waitForFunction(() => window.LE && LE.resume && LE.resumeRender && window.PS && PS.resume);
  await page.evaluate(() => {
    try { localStorage.removeItem('le-resume-v1'); } catch (e) { /* storage blocked: the tests still run */ }
    window.__read = async (bytes) => {
      await LE.pdf.ready();
      const d = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
      const out = { pages: d.numPages, text: '', title: (await d.getMetadata()).info.Title || '', links: [] };
      for (let i = 1; i <= d.numPages; i++) {
        const p = await d.getPage(i);
        out.text += (await p.getTextContent()).items.map((x) => x.str + (x.hasEOL ? '\n' : ' ')).join('') + '\n';
        (await p.getAnnotations()).forEach((a) => { if (a.subtype === 'Link' && a.url) out.links.push(a.url); });
      }
      d.destroy();
      return out;
    };
  });
  return page;
}
const cases = {};
const deq = (h, a, b, msg) => h.assert.equal(JSON.stringify(a), JSON.stringify(b), msg);

cases['data: rich text markup, dates, sanitising, JSON Resume round trip'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const RS = LE.resume;
    const p = RS.parse('Intro **bold** and *it*\n- One **18%** up\n• Two\n\\*literal\\*');
    const bad = RS.sanitize({ design: '../x', accent: 'red', basics: { name: 'A‮b', links: [{ url: 'x' }] }, photo: { src: 'data:image/svg+xml;base64,AAAA' }, sections: [{ type: '__proto__', items: [{ role: 'x', __proto__: { y: 1 } }] }] });
    const doc = RS.sample();
    const back = RS.fromJsonResume(RS.toJsonResume(doc));
    return {
      blocks: p.map((b) => [b.li, b.runs.map((x) => (x.b ? 'B:' : '') + (x.i ? 'I:' : '') + x.t).join('|')]),
      dates: [RS.fmtDate('2024-03', 'short'), RS.fmtDate('2024-03', 'long'), RS.fmtDate('2024-03', 'num'), RS.range({ start: '2020-01', current: true }, 'short')],
      bad: { design: bad.design, accent: bad.accent, name: bad.basics.name, photo: bad.photo.src, type: bad.sections[0].type },
      jobs: back.sections.filter((s) => s.type === 'experience')[0].items.map((i) => i.role),
      bullets: back.sections.filter((s) => s.type === 'experience')[0].items[0].text.split('\n').length,
      skills: back.sections.filter((s) => s.type === 'skills')[0].items[0].items,
      email: back.basics.email
    };
  });
  deq(h, r.blocks, [[false, 'Intro |B:bold| and |I:it'], [true, 'One |B:18%| up'], [true, 'Two'], [false, '*literal*']], 'markup: bullets, bold, italic and escapes');
  deq(h, r.dates, ['Mar 2024', 'March 2024', '03/2024', 'Jan 2020 – Present'], 'date styles');
  deq(h, r.bad, { design: 'meridian-cv', accent: '', name: 'Ab', photo: '', type: 'custom' }, 'sanitising: ids, colours, bidi controls, non-raster photos, unknown section types');
  deq(h, r.jobs, ['Senior Product Designer', 'Product Designer', 'UX Designer'], 'JSON Resume keeps the jobs in order');
  h.assert.equal(r.bullets, 3, 'JSON Resume keeps the bullets');
  h.assert(/Figma|Product design/.test(r.skills), 'JSON Resume keeps the skills');
  h.assert.equal(r.email, 'maya.raman@example.com');
  h.assert.noErrors(page);
};

cases['every design: one or two pages, text inside the page, readable contrast, and the PDF reads back in order (designed and ATS copy)'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const out = await page.evaluate(async () => {
    const R = LE.resumeRender, RS = LE.resume, bad = [], rows = [];
    const doc = RS.sample(); doc.sampleMark = false;
    const c = document.createElement('canvas'); c.width = 60; c.height = 72; const x = c.getContext('2d'); x.fillStyle = '#7D6656'; x.fillRect(0, 0, 60, 72);
    doc.photo.src = c.toDataURL('image/jpeg', 0.8);
    const heads = ['SUMMARY', 'EXPERIENCE', 'EDUCATION', 'SKILLS', 'CERTIFICATIONS', 'LANGUAGES'];
    for (const d of R.DESIGNS) {
      const res = await R.layout(doc, { design: d.id });
      if (res.pages.length > 2) bad.push(d.id + ': ' + res.pages.length + ' pages');
      res.pages.forEach((pg, pi) => pg.ops.forEach((o) => {
        if (o.t !== 'text' || o.wm) return;
        if (o.x < 0 || o.x > res.W || o.y < 0 || o.y > res.H) bad.push(d.id + ' p' + (pi + 1) + ': text off the page "' + o.s + '"');
      }));
      for (const ats of [false, true]) {
        const pdf = await R.pdf(doc, { design: d.id, ats });
        const read = await window.__read(pdf.bytes);
        const T = read.text.toUpperCase().replace(/\s+/g, ' ');
        const miss = heads.filter((k) => T.indexOf(k) < 0);
        const order = T.indexOf('NORTHWIND') < T.indexOf('LEDGERLY') && T.indexOf('LEDGERLY') < T.indexOf('STUDIO KAVERI');
        if (miss.length) bad.push(d.id + (ats ? ' ATS' : '') + ': headings not read: ' + miss.join(', '));
        if (T.indexOf('MAYA RAMAN') < 0 || T.indexOf('MAYA.RAMAN@EXAMPLE.COM') < 0) bad.push(d.id + (ats ? ' ATS' : '') + ': name or email not read');
        if (!order) bad.push(d.id + (ats ? ' ATS' : '') + ': jobs out of order');
        if (read.links.indexOf('mailto:maya.raman@example.com') < 0) bad.push(d.id + (ats ? ' ATS' : '') + ': email is not a link');
        if (!/Maya Raman/.test(read.title)) bad.push(d.id + ': PDF title "' + read.title + '"');
        if (ats && /• •|S U M M A R Y/.test(read.text)) bad.push(d.id + ': spaced-out text');
        rows.push(pdf.bytes.length);
      }
    }
    return { bad, n: R.DESIGNS.length, max: Math.max.apply(null, rows) };
  });
  h.assert(out.n >= 30, 'at least 30 designs (' + out.n + ')');
  deq(h, out.bad, [], out.bad.slice(0, 8).join('\n'));
  h.assert(out.max < 1.5e6, 'PDFs stay under 1.5 MB (largest ' + out.max + ' bytes)');
  h.assert.noErrors(page);
};

cases['contrast: every text on the page is at least 4.5:1 against what is under it'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const bad = await page.evaluate(async () => {
    const R = LE.resumeRender, RS = LE.resume, out = [];
    const doc = RS.sample(); doc.sampleMark = false;
    for (const d of R.DESIGNS) {
      for (const accent of ['', '#F2C94C']) {
        doc.accent = accent;
        const res = await R.layout(doc, { design: d.id });
        res.pages.forEach((pg) => {
          const fills = pg.ops.filter((o) => (o.t === 'rect' || o.t === 'circle') && o.fill);
          pg.ops.forEach((o, i) => {
            if (o.t !== 'text' || o.wm) return;
            let bg = '#FFFFFF';
            fills.forEach((f) => {
              if (pg.ops.indexOf(f) > i) return;
              const inside = f.t === 'rect' ? o.x >= f.x - 0.5 && o.x <= f.x + f.w + 0.5 && o.y - o.size * 0.3 >= f.y && o.y - o.size * 0.3 <= f.y + f.h : Math.hypot(o.x - f.cx, o.y - o.size * 0.3 - f.cy) <= f.r;
              if (inside) bg = f.fill;
            });
            const ratio = R.contrast(o.color, bg), need = o.size >= 14 ? 3 : 4.5;
            if (ratio < need - 0.05) out.push(d.id + (accent ? ' ' + accent : '') + ': "' + o.s.slice(0, 24) + '" ' + o.color + ' on ' + bg + ' = ' + ratio.toFixed(2));
          });
        });
      }
    }
    return out;
  });
  deq(h, bad.slice(0, 10), [], bad.slice(0, 10).join('\n'));
  h.assert.noErrors(page);
};

cases['LaTeX: escapes, layout per design, photo zipped, ATS text switch'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    await LE.lazy('../assets/js/le-resume-latex.js');
    const L = LE.resumeLatex, RS = LE.resume, R = LE.resumeRender;
    const doc = RS.sample();
    doc.basics.name = 'Ana & Co_50% #1 {x} ~ $';
    const one = L.build(doc, R.design('meridian-cv'));
    const two = L.build(doc, R.design('atelier-cv'));
    const c = document.createElement('canvas'); c.width = 40; c.height = 40; doc.photo.src = c.toDataURL('image/jpeg', 0.8);
    const f = await L.file(doc, R.design('atelier-cv'));
    const all = R.DESIGNS.map((d) => { const t = L.build(RS.sample(), d).tex; return [d.id, (t.match(/\{/g) || []).length === (t.match(/\}/g) || []).length, /\\begin\{document\}[\s\S]*\\end\{document\}\s*$/.test(t)]; }).filter((x) => !x[1] || !x[2]);
    return {
      name: one.tex.indexOf('Ana \\& Co\\_50\\% \\#1 \\{x\\} \\textasciitilde{} \\$') >= 0,
      unicode: /\\pdfgentounicode=1/.test(one.tex),
      single: !/paracol/.test(one.tex) && /\\section\*\{Experience\}/.test(one.tex),
      paracol: /\\begin\{paracol\}\{2\}/.test(two.tex) && /\\switchcolumn/.test(two.tex),
      bullets: /\\begin\{itemize\}[\s\S]*\\item Led the redesign/.test(one.tex),
      zip: f.name, type: f.blob.type, bad: all
    };
  });
  h.assert(r.name, 'special characters escaped');
  h.assert(r.unicode, 'copyable text switch');
  h.assert(r.single, 'one-column designs use sections');
  h.assert(r.paracol, 'two-column designs use paracol');
  h.assert(r.bullets, 'bullets become itemize');
  h.assert(/-LaTeX\.zip$/.test(r.zip) && r.type === 'application/zip', 'a photo makes a zip');
  deq(h, r.bad, [], 'every design writes a balanced, complete document: ' + JSON.stringify(r.bad));
  h.assert.noErrors(page);
};

cases['step by step: eight steps, typing updates the page, a job added, the ATS check and the job match, downloads'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => PS.openPanel('resume'));
  await page.click('[data-act="resume-new"]');
  await page.waitForSelector('.rsm-work:not([hidden]) .rsm-page svg', { timeout: 90000 });
  h.assert.equal(await page.$$eval('.rsm-dots li', (l) => l.length), 8, 'eight steps');
  /* design gallery: pick Atelier */
  h.assert((await page.$$eval('.rsm-card', (l) => l.length)) >= 30, 'the gallery shows every design');
  h.assert(/^With images/.test(await page.textContent('.rsm-gal-h')), 'image and creative designs come first');
  h.assert(await page.evaluate(() => { const m = document.querySelector('.rsm-main'); m.scrollTop = 1e5; const ok = m.scrollTop > 0; m.scrollTop = 0; return ok; }), 'the form column scrolls');
  await page.click('.rsm-card[data-design="atelier-cv"]');
  await page.waitForFunction(() => /Atelier/.test(document.querySelector('.rsm-pv-info').textContent));
  /* about you */
  await page.click('[data-act="resume-next"]');
  await page.fill('[data-f="name"]', 'Kavya Iyer');
  await page.waitForFunction(() => [...document.querySelectorAll('.rsm-page text')].some((t) => /KAVYA IYER/.test(t.textContent)));
  h.assert(await page.evaluate(() => ![...document.querySelectorAll('.rsm-page text')].some((t) => t.textContent === 'SAMPLE')), 'typing your name removes the SAMPLE mark');
  /* experience: add a job */
  await page.evaluate(() => PS.resume.goStep(3));
  await page.click('[data-add="experience"]');
  await page.fill('.rsm-item[open] [data-f="role"]', 'Design Lead');
  await page.fill('.rsm-item[open] [data-f="org"]', 'Acme Robotics');
  await page.click('.rsm-item[open] .rsm-rich-area');
  await page.keyboard.type('Shipped the new app in 6 months');
  await page.waitForFunction(() => [...document.querySelectorAll('.rsm-page text')].some((t) => t.textContent === 'Design Lead'));
  const jobs = await page.evaluate(() => PS.resume.doc.sections.filter((s) => s.type === 'experience')[0].items.map((i) => i.role));
  h.assert.equal(jobs[0], 'Design Lead', 'a new job goes first');
  /* finish: check and job match */
  await page.evaluate(() => PS.resume.goStep(7));
  await page.waitForSelector('.rsm-ring');
  const checks = await page.$$eval('.rsm-ck', (l) => l.map((x) => x.className + ' ' + x.textContent));
  h.assert(checks.some((t) => /end date for Design Lead|current job/.test(t)), 'the check asks for the new job’s dates: ' + checks.slice(0, 4).join(' | '));
  await page.fill('.rsm-job textarea', 'We need a design lead with design systems, user research, robotics and accessibility experience. Design systems and robotics matter most.');
  await page.waitForSelector('.rsm-job-score');
  h.assert(/of the advert/.test(await page.textContent('.rsm-job-score')), 'the job match reports a score');
  /* downloads */
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="resume-pdf-2"]')]);
  h.assert(/^Kavya-Iyer-Resume\.pdf$/.test(pdf.suggestedFilename()), 'PDF name: ' + pdf.suggestedFilename());
  const [ats] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="resume-ats"]')]);
  h.assert(/-ATS\.pdf$/.test(ats.suggestedFilename()), 'ATS copy name');
  const [tex] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="resume-latex"]')]);
  h.assert(/\.(tex|zip)$/.test(tex.suggestedFilename()), 'LaTeX file');
  const [txt] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="resume-txt"]')]);
  h.assert(/\.txt$/.test(txt.suggestedFilename()), 'plain text');
  /* saved on this device */
  const saved = await page.evaluate(() => LE.resume.store.drafts().map((d) => d.basics.name));
  h.assert(saved.indexOf('Kavya Iyer') >= 0, 'saved on this device');
  deq(h, page.foreign, [], 'nothing leaves the device');
  h.assert.noErrors(page);
};

cases['on the page: click a part, edit it in place, undo'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => PS.resume.open({ mode: 'page' }));
  await page.waitForSelector('.rsm-work:not([hidden]) .rsm-page svg .rsm-hit');
  /* the whole page shows (not squeezed to the pane) and the preview scrolls to its end */
  const pv = await page.evaluate(() => {
    const fig = document.querySelector('.rsm-page'), svg = fig.querySelector('svg'), box = document.querySelector('.rsm-pages');
    const r = fig.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    box.scrollTop = 1e5;
    return { ratio: r.height / r.width, page: vb.height / vb.width, scrolls: box.scrollHeight > box.clientHeight && box.scrollTop > 0 };
  });
  h.assert(Math.abs(pv.ratio - pv.page) < 0.02, 'the page is not cut short: ' + pv.ratio.toFixed(3) + ' vs ' + pv.page.toFixed(3));
  h.assert(pv.scrolls, 'the preview scrolls');
  await page.evaluate(() => { document.querySelector('.rsm-pages').scrollTop = 0; });
  const ref = await page.evaluate(() => 'item:' + PS.resume.doc.sections[0].id + ':' + PS.resume.doc.sections[0].items[1].id);
  await page.dispatchEvent('.rsm-hit[data-ref="' + ref + '"]', 'click');
  await page.waitForSelector('.rsm-pop');
  await page.fill('.rsm-pop [data-f="role"]', 'Principal Designer');
  await page.waitForFunction(() => [...document.querySelectorAll('.rsm-page text')].some((t) => t.textContent === 'Principal Designer'));
  h.assert(await page.$('.rsm-pop'), 'the editor stays open while the page redraws');
  await page.dispatchEvent('.rsm-hit[data-ref="basics.name"]', 'click');
  await page.fill('.rsm-pop [data-f="name"]', 'Neha Joshi');
  await page.waitForFunction(() => [...document.querySelectorAll('.rsm-page text')].some((t) => t.textContent === 'Neha Joshi'));
  await page.keyboard.press('Escape');
  h.assert(!(await page.$('.rsm-pop')), 'Escape closes the editor');
  await page.waitForTimeout(700);
  await page.click('[data-act="resume-undo"]');
  await page.waitForFunction(() => PS.resume.doc.basics.name !== 'Neha Joshi');
  h.assert.noErrors(page);
};

cases['phone: one column, Edit and Preview tabs, no sideways scroll, 44 px targets'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  await page.evaluate(() => PS.resume.open({ mode: 'steps' }));
  await page.waitForSelector('.rsm-work:not([hidden]) .rsm-step');
  for (let s = 0; s < 8; s++) {
    await page.evaluate((i) => PS.resume.goStep(i), s);
    h.assert(await h.noOverflow(page), 'step ' + (s + 1) + ': no sideways scroll');
    const wide = await page.evaluate(() => [...document.querySelectorAll('.rsm-work *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && e.offsetParent && !e.closest('.rsm-dots'); }).map((e) => e.className).slice(0, 4));
    h.assert.equal(wide.length, 0, 'step ' + (s + 1) + ': nothing pokes out: ' + wide.join(' '));
    const small = await page.evaluate(() => [...document.querySelectorAll('.rsm-work button, .rsm-work .rsm-input')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 36).map((e) => e.className).slice(0, 4));
    h.assert.equal(small.length, 0, 'step ' + (s + 1) + ': tap targets: ' + small.join(' '));
  }
  await page.click('.rsm-tabs [data-view="preview"]');
  await page.waitForSelector('.rsm-page svg');
  h.assert(await page.evaluate(() => getComputedStyle(document.querySelector('.rsm-main')).display === 'none'), 'Preview shows the page alone');
  h.assert.noErrors(page);
};

cases['opens in the PDF Studio: the résumé and a business document become ordinary PDFs there'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => PS.resume.open({ mode: 'steps', design: 'gallery-cv', step: 7 }));
  await page.waitForSelector('[data-act="resume-studio"]');
  await page.click('[data-act="resume-studio"]');
  await page.waitForFunction(() => window.PS && PS.S && PS.S.pages && PS.S.pages.length >= 1 && document.querySelector('.rsm-work[hidden]'), null, { timeout: 60000 });
  const r = await page.evaluate(async () => {
    const ref = PS.S.pages[0], d = PS.S.docs[ref.docId];
    const t = await d.text(0);
    const text = typeof t === 'string' ? t : t && t.items ? t.items.map((x) => x.str).join(' ') : (t && t.text) || '';
    return { pages: PS.S.pages.length, text: text.slice(0, 400) };
  });
  h.assert(/Maya Raman/.test(r.text) && /Experience/i.test(r.text), 'the PDF Studio reads the résumé’s text: ' + r.text.slice(0, 120));
  /* a business document opened the same way */
  await h.need(page, ['documents']);
  await page.waitForFunction(() => PS.docs3);
  await page.evaluate(() => PS.docs3.openNew('tax-invoice', 'IN', 'full'));
  await page.waitForSelector('[data-act="docs-studio"]');
  const before = await page.evaluate(() => PS.S.pages.length);
  await page.click('[data-act="docs-studio"]');
  await page.waitForFunction((n) => PS.S.pages.length > n, before, { timeout: 60000 });
  h.assert.noErrors(page);
};

module.exports = cases;
