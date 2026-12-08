'use strict';
/* Links on layers (assets/js/le-studio-links.js, docs/FORMAT-DESIGN.md "Links"): the Link popover (More, right-click,
   Ctrl+K), layer.link in the scene, the project file and the open format, clickable /Link annotations in both PDF paths,
   and LE.studioLinks.boxes for Present. */
const cases = {};

async function studio(browser, base, h, vp) {
  const page = await h.studioWithSample(browser, base, vp || 'desktop');
  page.setDefaultTimeout(15000);
  await page.evaluate(() => window.LEStudio.coach && window.LEStudio.coach('off'));
  await h.settle(page);
  const ids = await h.addLayers(page, [
    { type: 'text', text: 'Visit us', x: 100, y: 120, w: 500, h: 100, size: 64, font: 'Inter' },
    { type: 'shape', shape: 'rect', x: 400, y: 500, w: 200, h: 100, rotation: 90, fill: { type: 'solid', color: '#ff3366' } },
    { type: 'shape', shape: 'rect', x: 50, y: 700, w: 100, h: 100, visible: false, fill: { type: 'solid', color: '#3366ff' } }
  ]);
  await h.need(page, ['links', 'ctxmenu']);
  await page.evaluate(() => window.LEStudio.scene.select([]));
  return { page, text: ids[0], rot: ids[1], hidden: ids[2] };
}
const linkOf = (page, id) => page.evaluate((i) => { const l = window.LEStudio.L(i); return l && l.link ? l.link.url : null; }, id);
async function openWithKey(page, h, id) {
  await h.select(page, [id]);
  await page.locator('#sx-stage').focus().catch(() => {});
  await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await page.keyboard.press('Control+k');
  await page.waitForSelector('#sx-pop:not([hidden]) #sxl-url');
}
/* Reads every link annotation of a PDF with the site's pdf-lib: [{ w, h, annots: [{ sub, rect, uri, destPage, contents }] }]. */
async function annots(page, blobExpr) {
  return page.evaluate(async (expr) => {
    const blob = await (0, eval)(expr);
    const PL = window.PDFLib;
    const doc = await PL.PDFDocument.load(new Uint8Array(await blob.arrayBuffer()));
    const pages = doc.getPages();
    const N = (n) => PL.PDFName.of(n);
    return pages.map((pg) => {
      const sz = pg.getSize();
      const arr = pg.node.Annots();
      const out = [];
      for (let i = 0; arr && i < arr.size(); i++) {
        const d = arr.lookup(i, PL.PDFDict);
        const A = d.lookupMaybe(N('A'), PL.PDFDict);
        const dest = d.lookupMaybe(N('Dest'), PL.PDFArray);
        const ref = dest ? dest.get(0) : null;
        out.push({
          sub: String(d.get(N('Subtype'))), rect: d.lookup(N('Rect'), PL.PDFArray).asArray().map((n) => n.asNumber()),
          uri: A ? A.lookup(N('URI')).decodeText() : null, s: A ? String(A.get(N('S'))) : null,
          destPage: ref ? pages.findIndex((p) => String(p.ref) === String(ref)) : -1, fit: dest ? String(dest.get(1)) : null,
          contents: d.lookupMaybe(N('Contents'), PL.PDFHexString, PL.PDFString) ? d.lookup(N('Contents')).decodeText() : ''
        });
      }
      return { w: sz.width, h: sz.height, annots: out };
    });
  }, blobExpr);
}
const near = (a, b, tol) => Math.abs(a - b) <= (tol || 1);

cases['Ctrl+K on a text layer: paste example.com, Enter, one undo step; the PDF has a /Link /URI over it, inside the page'] = async ({ browser, base, h }) => {
  const { page, text, rot, hidden } = await studio(browser, base, h);
  await openWithKey(page, h, text);
  h.assert.equal(await page.locator('#sx-pop .sx-pop-head strong').textContent(), 'Add a link', 'the popover title');
  h.assert(await page.evaluate(() => document.activeElement && document.activeElement.id === 'sxl-url'), 'the address field has focus');
  await page.keyboard.type('example.com/menu');
  await page.waitForFunction(() => /Opens example\.com/.test(document.getElementById('sxl-msg').textContent));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('sx-pop').hidden);
  h.assert.equal(await linkOf(page, text), 'https://example.com/menu', 'a bare address became https://');
  /* the toolbar chip shows the address, and the selection box has the badge */
  const chip = page.locator('#sx-tool .sxl-chip');
  await chip.waitFor();
  h.assert.equal((await chip.locator('.sxl-chip-t').textContent()).trim(), 'example.com', 'the chip shows the domain');
  h.assert(/Opens example\.com/.test(await chip.getAttribute('title')), 'the chip tooltip names the domain');
  h.assert(await page.evaluate(() => document.querySelector('.le-sel').classList.contains('sxl-linked')), 'the selection box has the link badge');
  /* one undo step, and redo brings it back */
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal(await linkOf(page, text), null, 'undo removes the link in one step');
  await page.evaluate(() => window.LEStudio.scene.redo());
  h.assert.equal(await linkOf(page, text), 'https://example.com/menu', 'redo puts it back');
  /* a rotated shape and a hidden one */
  await page.evaluate(([r, hd]) => { const c = window.LEStudio; c.patch(r, { link: { url: 'mailto:hi@example.com' } }); c.patch(hd, { link: { url: 'https://hidden.example' } }); }, [rot, hidden]);
  const d = await h.doc(page);
  const pdfs = await annots(page, "window.LEStudio.exportImage({ format: 'pdf', dryRun: true, pages: 'current' })");
  h.assert.equal(pdfs.length, 1, 'one page');
  const pg = pdfs[0];
  const links = pg.annots.filter((a) => a.sub === '/Link');
  h.assert.equal(links.length, 2, 'two links (the hidden layer has none): ' + JSON.stringify(links));
  const s = pg.w / d.width;
  const web = links.find((a) => a.uri === 'https://example.com/menu');
  h.assert(web && web.s === '/URI', 'the text layer has a /URI action: ' + JSON.stringify(links));
  h.assert(near(web.rect[0], 100 * s) && near(web.rect[2], 600 * s) && near(web.rect[3], pg.h - 120 * s) && near(web.rect[1], pg.h - 220 * s), 'the /Rect is the text box, y flipped: ' + web.rect + ' s=' + s);
  for (const a of links) h.assert(a.rect[0] >= 0 && a.rect[1] >= 0 && a.rect[2] <= pg.w + 0.01 && a.rect[3] <= pg.h + 0.01, 'inside the page: ' + a.rect);
  const mail = links.find((a) => a.uri === 'mailto:hi@example.com');
  /* 200 × 100 turned 90°: the upright box is 100 × 200 around the same centre (500, 550) */
  h.assert(mail && near(mail.rect[0], 450 * s) && near(mail.rect[2], 550 * s) && near(mail.rect[1], pg.h - 650 * s) && near(mail.rect[3], pg.h - 450 * s), 'the rotated layer uses its upright bounds: ' + (mail && mail.rect));
  h.assert(/Opens example\.com/.test(web.contents), 'the annotation has a description for screen readers: ' + web.contents);
  h.assert.noErrors(page);
};

cases['javascript:, data: and other schemes are refused in the popover, the scene, the project file and the open format'] = async ({ browser, base, h }) => {
  const { page, text } = await studio(browser, base, h);
  await openWithKey(page, h, text);
  await page.fill('#sxl-url', 'javascript:alert(1)');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /Links can start with https:\/\/, mailto: or tel:/.test(document.getElementById('sxl-msg').textContent));
  h.assert(!(await page.evaluate(() => document.getElementById('sx-pop').hidden)), 'the popover stays open on a bad link');
  h.assert.equal(await page.getAttribute('#sxl-url', 'aria-invalid'), 'true', 'the field is marked invalid');
  h.assert.equal(await linkOf(page, text), null, 'no link was added');
  await page.keyboard.press('Escape');
  const res = await page.evaluate(() => {
    const S = window.LE.Scene, P = window.LE.project, N = window.LE.studioLinks.normalize;
    const bad = ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\tscript:alert(1)', 'data:text/html,<b>x</b>', 'data:image/png;base64,AAAA', 'vbscript:x', 'file:///etc/passwd', 'blob:https://x/1',
      'https://evil.com@good.com', 'http://', 'https://a b.com', 'https://x.com/"onclick', 'https://x.com/<s>', '//evil.com', 'ftp://x.com', 'https://x.com/\u202egnp.exe', 'tel:', 'mailto:', '#page-', '#page-a b', '{{a}}{{b}}'];
    const good = ['https://example.com', 'HTTP://example.com/a?b=1#c', 'mailto:ana@example.com?subject=Hi', 'tel:+441234567890', '#page-p2-abc', '{{website}}', 'https://x.com/{{id}}'];
    const c = window.LEStudio, id = c.sel()[0] || c.scene.layers().slice(-3)[0].id;
    c.scene.update(id, { link: { url: 'javascript:alert(1)' } });
    const sceneKept = c.L(id).link || null;
    const proj = P.validate({ schema: P.SCHEMA, v: P.VERSION, id: 'dX', name: 'x', pages: [{ v: 1, width: 100, height: 100, layers: [{ id: 'a', type: 'text', text: 'x', link: { url: 'javascript:alert(1)' } }, { id: 'b', type: 'text', text: 'y', link: { url: 'https://ok.example' } }] }], activePage: 0, meta: {}, assets: {} });
    return {
      badScene: bad.filter((u) => S.linkOf({ url: u })), badProject: bad.filter((u) => P.linkOf({ url: u })), badTyped: bad.filter((u) => u !== '//evil.com' && N(u).url),
      goodScene: good.filter((u) => !S.linkOf({ url: u })), goodProject: good.filter((u) => !P.linkOf({ url: u })), sceneKept,
      proj: proj.ok ? proj.project.pages[0].layers.map((l) => l.link || null) : proj.errors,
      typed: ['example.com', 'www.example.com/x y', 'ana@example.com', '+44 1234 567890', '(555) 123-4567', 'https://example.com', 'localhost'].map((u) => N(u).url || N(u).error)
    };
  });
  h.assert.equal(res.badScene.length, 0, 'the scene refuses ' + res.badScene);
  h.assert.equal(res.badProject.length, 0, 'the project sanitiser refuses ' + res.badProject);
  h.assert.equal(res.badTyped.length, 0, 'typing refuses ' + res.badTyped);
  h.assert.equal(res.goodScene.length + res.goodProject.length, 0, 'safe links pass: ' + res.goodScene + ' / ' + res.goodProject);
  h.assert.equal(res.sceneKept, null, 'a patch with javascript: leaves no link');
  h.assert.equal(JSON.stringify(res.proj), JSON.stringify([null, { url: 'https://ok.example' }]), 'the project file drops the bad link and keeps the good one: ' + JSON.stringify(res.proj));
  h.assert.equal(JSON.stringify(res.typed.slice(0, 6)), JSON.stringify(['https://example.com', 'https://www.example.com/x%20y', 'mailto:ana@example.com', 'tel:+441234567890', 'tel:5551234567', 'https://example.com']), 'typed text is tidied: ' + JSON.stringify(res.typed));
  h.assert(/not a web address/.test(res.typed[6]), 'a word is not a link: ' + res.typed[6]);
  /* the open format: a bad link refuses the file with the path; a good one reads and writes back */
  await h.need(page, 'design');
  const fmt = await page.evaluate(async () => {
    const D = window.LE.design;
    const file = (link) => JSON.stringify({ format: 'localeditor-design', version: 1, pages: [{ width: 400, height: 300, layers: [{ id: 't', type: 'text', text: 'Hi', x: 10, y: 10, w: 200, h: 40, link }] }] });
    const bad = await D.parse(file({ url: 'ftp://x.example' }));
    const js = await D.parse(file('javascript:alert(1)'));
    const ok = await D.parse(file('https://ok.example/a'));
    const out = ok.ok ? D.stringify(ok.project).text : '';
    return { bad: bad.ok ? 'opened' : bad.errors.map((e) => e.path), js: js.ok ? 'opened' : js.errors.length, ok: ok.ok ? ok.project.pages[0].layers[0].link : ok.errors, back: /"link":\{"url":"https:\/\/ok\.example\/a"\}/.test(out.replace(/\s/g, '')), keys: D.layerKeys ? D.layerKeys().includes('link') : null };
  });
  h.assert.equal(JSON.stringify(fmt.bad), JSON.stringify(['/pages/0/layers/0/link/url']), 'ftp: is refused at the link path: ' + JSON.stringify(fmt.bad));
  h.assert(fmt.js !== 'opened', 'javascript: refuses the file');
  h.assert.equal(JSON.stringify(fmt.ok), JSON.stringify({ url: 'https://ok.example/a' }), 'the url alone is read as { url }');
  h.assert(fmt.back, 'the link is written back to the file');
  h.assert(fmt.keys !== false, 'link is a known layer key');
  h.assert.noErrors(page);
};

cases['a page in this design becomes a /Dest to that page; groups, members and template fields; boxes() for Present'] = async ({ browser, base, h }) => {
  const { page, text, rot } = await studio(browser, base, h);
  await page.evaluate(() => window.LEStudio.addPage(true));
  await page.waitForTimeout(400);
  await page.evaluate(() => window.LEStudio.switchPage(0));
  await page.waitForTimeout(400);
  await h.select(page, [text]);
  await page.evaluate(() => window.LEStudio.cmd('link'));
  await page.waitForSelector('#sx-pop:not([hidden]) #sxl-page');
  await page.selectOption('#sxl-page', '1');
  await page.waitForFunction(() => /Goes to page 2/.test(document.getElementById('sxl-msg').textContent));
  await page.click('#sx-pop .sxl-done');
  const url = await linkOf(page, text);
  const pid = await page.evaluate(() => window.LEStudio.S.project.pages[1].id);
  h.assert(pid && url === '#page-' + pid, 'the link names page 2 by its id: ' + url + ' / ' + pid);
  /* Every size and resize adapt a copy of the page: the link stays on the adapted layer */
  const kept = await page.evaluate((t) => { const c = window.LEStudio; const d = c.size.compute(c.doc(), 540, 960, c.size.opts({})); return (d.layers.find((l) => l.id === t) || {}).link || null; }, text);
  h.assert(kept && kept.url === url, 'a resized copy keeps the link: ' + JSON.stringify(kept));
  /* several layers at once: one undo step for all of them */
  const two = await page.evaluate(([t, r]) => {
    const c = window.LEStudio;
    c.patch(r, { link: { url: 'https://member.example' } });
    c.scene.select([t, r]);
    window.LEStudioPanels._cmds.unlink(c);
    const gone = !c.L(t).link && !c.L(r).link;
    c.scene.undo();
    return { gone, back: [c.L(t).link && c.L(t).link.url, c.L(r).link && c.L(r).link.url] };
  }, [text, rot]);
  h.assert(two.gone && two.back[0] === url && two.back[1] === 'https://member.example', 'Remove link on a multi-selection is one undo step: ' + JSON.stringify(two));
  /* a group link covers the group's box; a member keeps its own link on top; a {{field}} is filled from the page values */
  await page.evaluate(([t, r]) => {
    const c = window.LEStudio;
    c.scene.add({ type: 'shape', shape: 'rect', x: 450, y: 660, w: 100, h: 60, fill: { type: 'solid', color: '#22aa66' } });
    const other = c.scene.layers().slice(-1)[0].id;
    c.scene.select([r, other]);
    c.cmd('group');
    const g = c.sel()[0];
    if (!g || c.L(g).type !== 'group') throw new Error('not grouped');
    c.patch(g, { link: { url: 'https://group.example' } });
    const f = c.scene.add({ type: 'text', text: 'Site', x: 700, y: 100, w: 200, h: 60, size: 40, font: 'Inter' });
    c.patch(f.id || c.scene.layers().slice(-1)[0].id, { link: { url: '{{site}}' } });
  }, [text, rot]);
  await page.evaluate(() => { const c = window.LEStudio; c.syncProject(); c.S.project.pages[0].values = { site: 'shop.example/sale' }; c.scene.load(Object.assign({}, c.S.project.pages[0])); });
  await page.waitForTimeout(200);
  const boxes = await page.evaluate(async () => { const c = window.LEStudio; c.syncProject(); await window.LE.studioLinks.ready(); return window.LE.studioLinks.boxes(c.S.project.pages[0]); });
  const byUrl = (u) => boxes.find((b) => b.url === u);
  h.assert(byUrl('#page-' + pid) && byUrl('#page-' + pid).kind === 'page' && byUrl('#page-' + pid).page === 1, 'boxes() lists the page link with its page index: ' + JSON.stringify(boxes));
  const g = byUrl('https://group.example');
  h.assert(g && g.kind === 'web' && near(g.x, 450) && near(g.y, 450) && near(g.w, 100) && near(g.h, 270), 'the group link covers the group box (the turned shape and the new one): ' + JSON.stringify(g));
  h.assert(byUrl('https://shop.example/sale'), 'the template field was filled and tidied: ' + JSON.stringify(boxes));
  const pdfs = await annots(page, "window.LEStudio.exportImage({ format: 'pdf', dryRun: true, pages: 'all' })");
  h.assert.equal(pdfs.length, 2, 'two PDF pages');
  const dest = pdfs[0].annots.find((a) => a.destPage >= 0);
  h.assert(dest && dest.destPage === 1 && dest.fit === '/Fit' && !dest.uri, 'the page link is a /Dest to page 2: ' + JSON.stringify(pdfs[0].annots));
  h.assert(pdfs[0].annots.some((a) => a.uri === 'https://group.example') && pdfs[0].annots.some((a) => a.uri === 'https://shop.example/sale'), 'group and field links are in the PDF');
  const gi = pdfs[0].annots.findIndex((a) => a.uri === 'https://group.example'), mi = pdfs[0].annots.findIndex((a) => a.uri === 'https://member.example');
  h.assert(gi >= 0 && mi > gi, 'the member link comes after (on top of) its group link: ' + gi + ' ' + mi);
  /* the print PDF path (paper size) gets the same links */
  const printed = await annots(page, "window.LEStudioExport.print.pdf(window.LEStudio, { pages: 'all' })");
  h.assert.equal(printed[0].annots.length, pdfs[0].annots.length, 'the print PDF has the same links');
  /* a hidden page is not in the download, so a link to it is left out */
  await page.evaluate(() => { const c = window.LEStudio; c.S.project.pages[1].hidden = true; });
  const one = await annots(page, "window.LEStudio.exportImage({ format: 'pdf', dryRun: true, pages: 'all' })");
  h.assert(!one[0].annots.some((a) => a.destPage >= 0) && one.length === 1, 'no /Dest to a page that is not in the PDF');
  h.assert.noErrors(page);
};

cases['the menus have Link and Remove link; Ctrl+K at 390 px opens a sheet that fits, with 44 px targets'] = async ({ browser, base, h }) => {
  const { page, text } = await studio(browser, base, h, 'phone');
  await openWithKey(page, h, text);
  const m = await page.evaluate(() => {
    const p = document.getElementById('sx-pop'), r = p.getBoundingClientRect();
    const tall = [...p.querySelectorAll('#sxl-url, .sxl-done, .sx-pop-x')].map((n) => [n.className || n.id, n.offsetHeight, n.offsetWidth]);
    return { sheet: p.classList.contains('is-sheet'), left: r.left, right: r.right, vw: innerWidth, tall, type: document.getElementById('sxl-url').getAttribute('inputmode'), hint: document.getElementById('sxl-url').getAttribute('enterkeyhint'), font: parseFloat(getComputedStyle(document.getElementById('sxl-url')).fontSize) };
  });
  h.assert(m.sheet, 'a sheet on a phone');
  h.assert(m.left >= -0.5 && m.right <= m.vw + 0.5, 'fits the width: ' + JSON.stringify(m));
  for (const t of m.tall.filter((x) => !/sx-pop-x/.test(x[0]))) h.assert(t[1] >= 44, '44 px tall: ' + JSON.stringify(t));
  h.assert(m.type === 'url' && m.hint === 'done' && m.font >= 16, 'a url keyboard with Done, 16 px text: ' + JSON.stringify(m));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  await page.fill('#sxl-url', 'hello@example.com');
  await page.click('#sx-pop .sxl-done');
  h.assert.equal(await linkOf(page, text), 'mailto:hello@example.com', 'an email address became mailto:');
  /* the phone More menu lists Edit link and Remove link (the shared registry) */
  const reg = await page.evaluate(() => window.LEStudio.actions().flatMap((g) => g.items).map((i) => i.cmd + ':' + i.label));
  h.assert(reg.includes('link:Edit link…') && reg.includes('unlink:Remove link'), 'the registry has Edit link and Remove link: ' + reg);
  await page.evaluate(() => window.LEStudio.cmd('unlink'));
  h.assert.equal(await linkOf(page, text), null, 'Remove link takes it off');
  h.assert.noErrors(page);
};

cases['right-click › Link opens the popover by the item; a locked layer cannot be linked; every skin, light and dark, reads well'] = async ({ browser, base, h }) => {
  const { page, text } = await studio(browser, base, h);
  const p = await h.centerOf(page, text);
  await page.mouse.click(p.x, p.y, { button: 'right' });
  await page.waitForSelector('#sx-ctx');
  await page.click('#sx-ctx .pk-menu-row:has-text("Link…")');
  await page.waitForSelector('#sx-pop:not([hidden]) #sxl-url');
  h.assert(!(await page.evaluate(() => document.getElementById('sx-pop').classList.contains('is-sheet'))), 'a popover, not a sheet, on desktop');
  await page.fill('#sxl-url', 'tel:+1 555 010 9999');
  const before = await page.evaluate(() => ({ hidden: document.getElementById('sx-pop').hidden, act: document.activeElement && (document.activeElement.id || document.activeElement.className), panel: window.LEStudio.S.panel, sel: window.LEStudio.sel(), msg: (document.getElementById('sxl-msg') || {}).textContent }));
  await page.keyboard.press('Enter');
  h.assert.equal(await linkOf(page, text), 'tel:+15550109999', 'spaces in a phone link are taken out (' + JSON.stringify(before) + ')');
  /* reopen: Save, Remove link and Open link are there; the field shows the link */
  await page.evaluate(() => window.LEStudio.cmd('link'));
  await page.waitForSelector('#sx-pop:not([hidden]) .sxl-remove');
  h.assert.equal(await page.inputValue('#sxl-url'), 'tel:+15550109999', 'the field shows the link');
  h.assert(await page.locator('#sx-pop .sxl-open').count() === 1, 'Open link is offered');
  /* the warning words are what has to read well */
  await page.fill('#sxl-url', 'ftp://files.example');
  await page.press('#sxl-url', 'Enter');
  await page.waitForSelector('#sxl-msg.is-warn');
  const SKINS = ['aqua', 'clear', 'lapis', 'graphite', 'paper', 'contrast', 'lumen', 'folio'];
  const low = [];
  for (const theme of ['light', 'dark']) {
    for (const skin of SKINS) {
      await page.evaluate(([s, t]) => { const d = document.documentElement; d.setAttribute('data-theme', t); if (s === 'clear') d.removeAttribute('data-skin'); else d.setAttribute('data-skin', s); }, [skin, theme]);
      await page.waitForTimeout(350);
      for (const sel of ['#sx-pop .sxl-field > span', '#sx-pop #sxl-msg', '#sx-pop .sxl-done']) {
        const r = await h.inkContrast(page, sel);
        r.forEach((x) => { if (x.ratio < 4.5) low.push(theme + '/' + skin + ' ' + sel + ' ' + x.ratio); });
      }
    }
  }
  h.assert.equal(low.length, 0, 'text in the popover is AA in every skin: ' + low.join('; '));
  await page.keyboard.press('Escape');
  await page.evaluate((t) => { const c = window.LEStudio; c.patch(t, { locked: true }); }, text);
  const acts = await page.evaluate((id) => window.LEStudio.actions([id]).flatMap((g) => g.items).filter((i) => i.cmd === 'link'), text);
  h.assert(acts.length === 1 && acts[0].disabled, 'Link is off on a locked layer');
  h.assert.noErrors(page);
};

cases['agent operations: add a layer with a link, link a group, a bad link is refused with its path and changes nothing'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await h.need(page, ['agentui']);
  await page.waitForFunction(() => window.LEAgent && window.LEStudio && LEAgent._internal.A.ready);
  const p = page.evaluate(() => LEAgent.begin({ name: 'Test agent', task: 'Links' }));
  await page.click('.sxa-ask [data-yes]');
  h.assert((await p).ok, 'session');
  await page.evaluate(() => LEAgent._person.setSpeed('instant'));
  const r = await page.evaluate(async () => {
    const out = {};
    out.add = await LEAgent.apply([
      { op: 'add', layers: [{ id: 'a', type: 'text', text: 'Site', x: 40, y: 40, w: 300, h: 60, link: 'example.org' }] }
    ]);
    out.add2 = await LEAgent.apply([
      { op: 'add', layers: [{ id: 'a', type: 'text', text: 'Site', x: 40, y: 40, w: 300, h: 60, link: { url: 'https://example.org' } }, { id: 'b', type: 'shape', shape: 'rect', x: 40, y: 140, w: 100, h: 100 }] },
      { op: 'group', ids: ['a', 'b'], groupId: 'ab' },
      { op: 'update', id: 'ab', set: { link: 'mailto:team@example.org' } }
    ]);
    const L = () => LEStudio.scene.toJSON().layers;
    out.after = L().filter((l) => l.link).map((l) => l.id + ' ' + l.link.url);
    out.bad = await LEAgent.apply([{ op: 'update', id: 'ab', set: { link: 'data:text/plain,hi' } }]);
    out.bad2 = await LEAgent.apply([{ op: 'update', id: 'a', set: { link: { url: 'ftp://x.org' } } }]);
    out.kept = L().filter((l) => l.link).map((l) => l.id + ' ' + l.link.url);
    out.off = await LEAgent.apply([{ op: 'update', id: 'a', set: { link: null } }]);
    out.end = L().filter((l) => l.link).map((l) => l.id + ' ' + l.link.url);
    return JSON.parse(JSON.stringify(out));
  });
  h.assert(!r.add.ok && r.add.errors.some((e) => /link/.test(e.path)), 'a bare address is refused in a file (no guessing): ' + JSON.stringify(r.add.errors));
  h.assert(r.add2.ok, 'add, group and link the group: ' + JSON.stringify(r.add2.errors));
  h.assert.equal(JSON.stringify(r.after.sort()), JSON.stringify(['a https://example.org', 'ab mailto:team@example.org']), 'links on the layer and the group');
  h.assert(!r.bad.ok && r.bad.errors.some((e) => /\/set\/link/.test(e.path)), 'data: is refused at /set/link: ' + JSON.stringify(r.bad.errors));
  h.assert(!r.bad2.ok && r.bad2.errors.some((e) => /link/.test(e.path)), 'ftp: is refused: ' + JSON.stringify(r.bad2.errors));
  h.assert.equal(JSON.stringify(r.kept.sort()), JSON.stringify(r.after.sort()), 'a refused batch changes nothing');
  h.assert(r.off.ok && JSON.stringify(r.end) === JSON.stringify(['ab mailto:team@example.org']), 'link: null takes it off: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['a design file opened in the studio: every PDF download has its web and page links; one page says page links were left out'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  page.setDefaultTimeout(20000);
  await h.settle(page);
  const file = { format: 'localeditor-design', version: 1, name: 'Flyer', pages: [
    { id: 'cover', width: 1748, height: 2480, background: '#1A1033', layers: [
      { id: 'next', type: 'shape', shape: 'pill', fill: '#FFC84A', x: 120, y: 2200, w: 640, h: 130, link: { url: '#page-programme' } }
    ] },
    { id: 'programme', width: 1748, height: 2480, background: '#FFF4E0', layers: [
      { id: 'back', type: 'text', text: 'Back to cover', size: 40, color: '#1A1033', x: 120, y: 60, w: 500, h: 60, link: { url: '#page-cover' } },
      { id: 'web', type: 'shape', shape: 'pill', fill: '#1A1033', x: 120, y: 2100, w: 900, h: 110, link: { url: 'https://sunsetsessions.example.com' } }
    ] }
  ] };
  await page.evaluate(async (t) => { await window.LEStudio.importProject(new File([t], 'flyer.ledesign.json', { type: 'application/json' })); }, JSON.stringify(file));
  await page.waitForFunction(() => window.LEStudio.S.project && window.LEStudio.S.project.pages.length === 2 && window.LEStudio.scene.layers().some((l) => l.id === 'next'));
  const all = await annots(page, "window.LEStudio.exportImage({ format: 'pdf', dryRun: true, pages: 'all' })");
  h.assert.equal(all.length, 2, 'two PDF pages');
  h.assert(all[0].annots.some((a) => a.destPage === 1), 'page 1 goes to page 2: ' + JSON.stringify(all[0].annots));
  h.assert(all[1].annots.some((a) => a.destPage === 0) && all[1].annots.some((a) => a.uri === 'https://sunsetsessions.example.com'), 'page 2 goes back and opens the site: ' + JSON.stringify(all[1].annots));
  const printed = await annots(page, "window.LEStudioExport.print.pdf(window.LEStudio, { pages: 'all' })");
  h.assert(printed.length === 2 && printed[1].annots.length === all[1].annots.length, 'the print PDF has the same links');
  /* This page only: its link goes to a page that is not in the file, and the person is told. */
  await page.evaluate(() => { const c = window.LEStudio; c.toast = ((orig) => function (m, o) { (window.__toasts = window.__toasts || []).push(String(m)); return orig.apply(this, arguments); })(c.toast); });
  const one = await annots(page, "window.LEStudio.exportImage({ format: 'pdf', dryRun: true, pages: 'current' })");
  h.assert(one.length === 1 && one[0].annots.length === 0, 'no link to a page that is not in the PDF');
  h.assert(await page.evaluate(() => (window.__toasts || []).some((m) => /Links to pages that are not in this PDF/.test(m))), 'the person is told why: ' + JSON.stringify(await page.evaluate(() => window.__toasts)));
  h.assert.noErrors(page);
};

module.exports = cases;
