/* Searchable scans: the offer bar, the Scan panel, language, the three reading options, a finished run. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  timeout: 60000,
  async run(p, base, t) {
    await p.route(/huggingface\.co|agents\.justedit\.net/, (r) => r.abort());
    await L.studio(p, base, t, '/pdf-studio/', t.sample.fixture('scanned.pdf'), '.por-offer:not([hidden])');
    await t.shot('scans-offer', { ring: '[data-por-offer="go"]', ringPad: 5 });
    await p.evaluate(() => PS.openPanel('scan'));
    await p.waitForSelector('.por-read [data-por="go"]');
    await t.pause(1000);
    await t.shot('scans-panel', {});
    await p.click('[data-por="lang"]');
    await t.pause(900);
    await t.shot('scans-language', {});
    await p.locator('.por-pane button:has-text("Done")').first().click();
    await t.pause(500);
    await p.locator('.por-pane').getByText('Quick').first().scrollIntoViewIfNeeded();
    await p.locator('.por-pane [role=radio]:has-text("Quick"), .por-pane label:has-text("Quick")').first().click();
    await t.pause(500);
    await t.shot('scans-options', { ring: '.por-pane [role=radiogroup]', ringPad: 3 });
    await p.locator('.por-read [data-por="go"]').scrollIntoViewIfNeeded();
    await t.shot('scans-go', { ring: '.por-read [data-por="go"]', ringPad: 5 });
    await p.click('.por-read [data-por="go"]');
    await p.waitForFunction(() => PS.ocr.state.last && !PS.ocr.state.busy, null, { timeout: 120000 });
    await t.pause(1500);
    console.log(JSON.stringify(await p.evaluate(() => ({ ok: PS.ocr.state.last.ok, words: PS.ocr.state.last.report && PS.ocr.state.last.report.words }))));
    await p.locator('.por-pane .por-pv, .por-pane').first().evaluate((e) => { e.scrollTop = 0; });
    await t.shot('scans-done', {});
    await p.locator('.por-pane').first().evaluate((e) => { e.parentElement.scrollTop = 99999; e.scrollTop = 99999; });
    await t.pause(500);
    await t.shot('scans-text', {});
  }
};
