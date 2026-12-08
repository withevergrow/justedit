/* Letterhead maker pictures. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.standard(p, t, {
      id: 'letterhead', pre: 'lh',
      fills: { company: 'Maple Street Bakery', address: '12 Maple Street, Leeds LS1 4AB', phone: '+44 113 496 0000', email: 'hello@example.com' },
      moreFills: { tagline: 'Fresh bread every morning', site: 'example.com', toName: 'Ms Asha Rao' },
      more: ['tagline', 'site', 'reg', 'logo'],
      extra: [{ name: 'letter', keys: ['toName', 'date'] }, { name: 'extras', keys: ['watermark', 'slip', 'envelope'] }],
      style: 'Modern'
    });
  }
};
