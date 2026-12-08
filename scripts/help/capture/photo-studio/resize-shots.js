/* Resize a design: the Resize panel, a size preview, using it, and Copy to more sizes. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.photoDesign(p, t, {});
    await t.shot('rz-entry', { ring: ['#sx-foot [data-cmd=resize]', '#sx-head [data-cmd=titleMenu]'], ringPad: 4 });
    await t.tap(p.locator('#sx-foot [data-cmd=resize]'), 10);
    await p.mouse.move(900, 500);
    await t.pause(1800);
    await t.shot('rz-panel');
    const body = '#sx-panel-body';
    await p.locator(body).evaluate((e) => { e.scrollTop = 520; });
    await t.pause(500);
    await t.shot('rz-sizes');
    const size = p.locator(body + ' button', { hasText: /Instagram portrait/ }).last();
    await size.scrollIntoViewIfNeeded();
    await t.tap(size, 10);
    await p.mouse.move(900, 500);
    await t.pause(1500);
    await t.shot('rz-preview');
    const use = p.locator('button', { hasText: /Use this size/ }).first();
    await t.shot('rz-use', { ring: use, ringPad: 5 });
    await use.click();
    await t.pause(1800);
    await p.mouse.move(900, 500);
    await t.shot('rz-done');

    /* Copy to more sizes. */
    await L.photoDesign(p, t, {});
    await p.evaluate(() => window.LEStudio.cmd('resizeCopy'));
    await p.mouse.move(900, 500);
    await t.pause(1800);
    await t.shot('rz-copy-card');
    await t.tap(p.getByText('Choose sizes', { exact: true }).first(), 10);
    await p.mouse.move(640, 790);
    await t.pause(1800);
    await t.shot('rz-copy-choose');
  }
};
