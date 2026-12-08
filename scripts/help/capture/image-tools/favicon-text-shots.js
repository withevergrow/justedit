/* Favicon generator in text mode. */
'use strict';
const C = require('./_common');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await C.open(p, base, 'favicon-generator');
    await t.pause(800);
    await t.shot('favicon-text', { ring: '[data-v="text"]', ringPad: 5 });
  }
};
