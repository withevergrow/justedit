'use strict';
/* Screenshots of a shape's Fill control (each tab) and the Elements shapes page, light and dark. Not run by run.js.
   node tests/qa/shape-fill-shots.js <out-folder> */
const path = require('path');
const h = require('../lib/harness');
(async () => {
  const out = process.argv[2] || require('os').tmpdir();
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  for (const theme of ['light', 'dark']) {
    const page = await h.newDesign(browser, base, 'desktop', 'Instagram post', { colorScheme: theme });
    await page.evaluate((t) => { try { localStorage.setItem('le-studio-coach', '"done"'); } catch (e) {} document.documentElement.setAttribute('data-theme', t); }, theme);
    await page.addStyleTag({ content: '.sx-coach{display:none!important}' });
    await h.need(page, ['assets', 'shapefill']);
    const ids = await h.addLayers(page, [
      { type: 'shape', shape: 'seal-badge', x: 120, y: 120, w: 420, h: 420, fill: { type: 'solid', color: '#7457F0' }, stroke: { width: 10, color: '#17131F' } },
      { type: 'shape', shape: 'ribbon-banner', x: 560, y: 700, w: 460, h: 150, fill: { type: 'solid', color: '#E0668E' } }
    ]);
    await page.evaluate((i) => { window.LEStudio.scene.select([i]); window.LEStudio.openPanel('edit'); }, ids[0]);
    await page.waitForSelector('#sx-panel-body .sxf-fill');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(out, 'fill-solid-' + theme + '.png') });
    for (const t of ['Gradient', 'Pattern']) {
      await page.click('#sx-panel-body .sxf-fill [role="tab"]:has-text("' + t + '")');
      await page.waitForSelector('#sx-panel-body .sxf-pane:not([hidden]) .sxf-grid .sxf-tile', { timeout: 15000 });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: path.join(out, 'fill-' + t.toLowerCase() + '-' + theme + '.png') });
      await page.click('#sx-panel-body .sxf-pane:not([hidden]) .sxf-grid .sxf-tile >> nth=1');
      await page.waitForTimeout(1500);
      await page.screenshot({ path: path.join(out, 'fill-' + t.toLowerCase() + '-applied-' + theme + '.png') });
    }
    await page.evaluate(() => window.LEStudio.openPanel('elements'));
    await h.need(page, ['elements']);
    await page.waitForTimeout(600);
    await page.evaluate(() => { const b = [...document.querySelectorAll('#sx-panel-body button, #sx-panel-body [role=button]')].find((x) => /^Shapes/.test((x.textContent || '').trim())); if (b) b.click(); });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(out, 'elements-shapes-' + theme + '.png') });
    await page.evaluate(() => { const b = document.getElementById('sx-panel-body'); b.scrollTop = 700; });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(out, 'elements-shapes2-' + theme + '.png') });
    await page.evaluate(() => { const b = document.getElementById('sx-panel-body'); b.scrollTop = 1500; });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(out, 'elements-shapes3-' + theme + '.png') });
    await page.context().close();
  }
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
