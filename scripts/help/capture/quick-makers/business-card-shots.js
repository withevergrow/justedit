/* Business card maker pictures. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.standard(p, t, {
      id: 'businesscard', pre: 'bc',
      fills: { name: 'Asha Rao', role: 'Owner', company: 'Maple Street Bakery', phone: '+44 20 7946 0000', email: 'hello@example.com' },
      moreFills: { site: 'example.com', address: '12 Maple Street, Leeds LS1 4AB', tagline: 'Fresh bread every morning' },
      more: ['site', 'tagline', 'logo', 'qr'],
      extra: [{ name: 'print', keys: ['guides', 'paper'] }],
      style: 'Champagne',
      async after(pg, tt) {
        await pg.evaluate(() => window.LEStudio.openPanel('pages'));
        await tt.pause(2500);
        await tt.shot('bc-pages');
      }
    });
  }
};
