/* JSON formatter: valid and broken input, the fix, minify, indent, sort keys and the tree. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'json-formatter', 100);
    await t.shot('json-open', { ring: ['#inp', '#open', '#sample'], ringPad: 4 });
    await C.fill(p, '#inp', C.JSON_OK, 900);
    await t.shot('json-formatted', { ring: '#out', ringPad: 4 });
    await p.locator('#min').click(); await p.waitForTimeout(700);
    await t.shot('json-minify', { ring: '#min', ringPad: 5 });
    await p.locator('#fmt').click(); await p.waitForTimeout(400);
    await p.locator('button[data-v="4"]').first().click(); await p.locator('label:has(#sort)').click(); await p.waitForTimeout(800);
    await t.shot('json-indent-sort', { ring: ['button[data-v="4"]', 'label:has(#sort)'], ringPad: 5 });
    await p.locator('label:has(#sort)').click(); await p.locator('button[data-v="2"]').first().click(); await p.waitForTimeout(300);
    await p.locator('button[data-v="tree"]').first().click(); await p.waitForTimeout(900);
    await t.shot('json-tree', { ring: 'button[data-v="tree"]', ringPad: 5 });
    await p.locator('button[data-v="text"]').first().click(); await p.waitForTimeout(300);
    await C.fill(p, '#inp', C.JSON_BAD, 900); await C.scroll(p, -30);
    await t.shot('json-error', { ring: '#inp', ringPad: 4 });
    const fix = p.getByRole('button', { name: /Try to fix/ });
    if (await fix.count()) {
      await t.shot('json-fix', { ring: fix.first(), ringPad: 5 });
      await fix.first().click(); await p.waitForTimeout(900); await C.scroll(p, -30);
      await t.shot('json-fixed');
    }
  }
};
