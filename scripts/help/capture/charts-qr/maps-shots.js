/* Map pictures: Apps, Map, the online question, a searched place, themes, shape, pins, what to show, Add to design. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  timeout: 40000,
  async run(p, base, t) {
    await L.blank(p, t, '1080x1080');
    await p.evaluate(() => window.LEStudio.openPanel('apps'));
    await p.waitForSelector('.sxm-app');
    await t.pause(1000);
    await L.reveal(p, '.sxm-app:has-text("Map")', 200);
    await t.shot('maps-open', { ring: ['.sx-rail-btn:has-text("Apps")', '.sxm-app:has-text("A styled map")'] });
    await p.locator('.sxm-app', { hasText: 'A styled map' }).first().click();
    await p.waitForSelector('#sx-panel-body :text("Show real maps?")', { state: 'visible' });
    await t.pause(1500);
    await L.reveal(p, '#sx-panel-body :text("Show real maps?")', 40);
    await t.shot('maps-consent', { ring: ['#sx-panel-body button:has-text("Allow")', '#sx-panel-body button:has-text("Not now")'], ringPad: 4 });
    await p.click('#sx-panel-body button:has-text("Allow")');
    await t.pause(2500);
    await L.scrollPanel(p, 0);
    await p.fill('#sx-panel-body input[placeholder="Search a place"]', 'Colosseum, Rome');
    await p.keyboard.press('Enter');
    await p.waitForTimeout(5000);
    await t.shot('maps-results', { ring: ['#sx-panel-body input[placeholder="Search a place"]', '#sx-panel-body button:has-text("Search")'], ringPad: 4 });
    await p.locator('#sx-panel-body :text("Piazza del Colosseo")').first().click();
    await p.waitForTimeout(7000);
    await t.shot('maps-search', { ring: ['#sx-panel-body canvas, #sx-panel-body .maplibregl-map'], ringPad: 4 });
    await p.locator('#sx-panel-body button:has-text("Pin centre")').click();
    await p.waitForTimeout(1500);
    await L.scrollPanel(p, 250);
    await t.shot('maps-pin', { ring: ['#sx-panel-body button:has-text("Pin centre")', '#sx-panel-body button:has-text("My location")'], ringPad: 4 });
    await L.reveal(p, '#sx-panel-body :text-is("Pins")', 60);
    await t.shot('maps-pins', { ring: ['#sx-panel-body :text-is("Pins")'], ringPad: 6 });
    await L.reveal(p, '#sx-panel-body :text("Theme")', 60);
    await t.shot('maps-themes', { ring: '#sx-panel-body :text("Theme") >> nth=0', ringPad: 6 });
    const bp = p.locator('#sx-panel-body button', { hasText: 'Blueprint' }).first();
    await bp.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await bp.click();
    await p.waitForTimeout(6000);
    await L.scrollPanel(p, 0);
    await t.pause(500);
    await t.shot('maps-blueprint', { ring: ['#sx-panel-body canvas, #sx-panel-body .maplibregl-map'], ringPad: 4 });
    await L.reveal(p, '#sx-panel-body :text-is("Shape")', 60);
    await t.shot('maps-shape', { ring: ['#sx-panel-body :text-is("Shape")'], ringPad: 6 });
    await p.locator('#sx-panel-body button', { hasText: 'Wide' }).first().click();
    await p.waitForTimeout(3500);
    await L.reveal(p, '#sx-panel-body :text-is("Show")', 60);
    await t.shot('maps-show', { ring: ['#sx-panel-body :text-is("Show")', '#sx-panel-body :text-is("Label font")'], ringPad: 6 });
    await L.reveal(p, '#sx-panel-body :text("Credit")', 120);
    await t.shot('maps-credit', { ring: ['#sx-panel-body :text("Add the credit line under the map")'], ringPad: 6 });
    await p.locator('#sx-panel-body button:has-text("Add to design")').click();
    await p.waitForTimeout(5000);
    await p.evaluate(() => { window.LEStudio.cmd('fit'); document.querySelectorAll('.sx-toast').forEach((e) => e.remove()); });
    await t.pause(1200);
    await t.shot('maps-added', { ring: '[data-cmd="geomap:edit"]', ringPad: 4 });
  }
};
