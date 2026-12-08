/* ID badge maker pictures. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.standard(p, t, {
      id: 'idbadge', pre: 'id',
      fills: { org: 'Maple Street Bakery', name: 'Asha Rao', role: 'Head baker' },
      moreFills: { idno: 'MS-0042', valid: '31 December 2027' },
      more: ['idno', 'valid', 'photo', 'code'],
      extra: [{ name: 'back', keys: ['slot', 'back', 'paper'] }],
      style: 'Colour band'
    });
  }
};
