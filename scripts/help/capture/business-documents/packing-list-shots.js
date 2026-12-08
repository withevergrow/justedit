/* Packing list: shipment details, packages with weights and sizes, totals. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  timeout: 150000,
  viewport: { w: 1280, h: 1100 },
  async run(p, base, t) {
    await L.open(p, base, 'kind=packing-list&country=GB', 'full');
    await L.fillSeller(p);
    await L.fillBuyer(p, { name: 'Asha Rao Catering', address: '4 Orchard Lane\nHarrogate HG1 1AA' });
    await L.put(p, 'ship.carrier', 'Sample Carriers');
    await L.put(p, 'ship.mode', 'Road');
    await L.put(p, 'ship.incoterms', 'DAP');
    await L.put(p, 'ship.from', 'Leeds');
    await L.put(p, 'ship.to', 'Harrogate');
    const rows = [['Cake boxes, flat packed', 'MS/01-04', '4819.10', '200 boxes', 4, '18.0', '21.0', '60x40x45'], ['Linen napkins, folded', 'MS/05-06', '6302.53', '600 pcs', 2, '48.0', '53.2', '50x40x30']];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      await L.putLine(p, i, 'description', r[0]); await L.putLine(p, i, 'marks', r[1]); await L.putLine(p, i, 'hs', r[2]);
      await L.putLine(p, i, 'qty', r[3]); await L.putLine(p, i, 'packages', r[4]); await L.putLine(p, i, 'net', r[5]); await L.putLine(p, i, 'gross', r[6]); await L.putLine(p, i, 'dims', r[7]);
    }
    await L.fillEnd(p, { 'sign.name': 'Ben Carter', 'sign.title': 'Owner', reference: 'ORDER-001' });
    await L.settle(p, 2000);
    await L.scrollTop(p);
    await t.shot('packing-type', { ring: '[data-le-help="docs-kind"]', ringPad: 6 });
    await L.section(p, 'Details', 8);
    await L.fold(p, 'More details');
    await L.field(p, '[data-path="ship.carrier"]', 120);
    await t.shot('packing-shipment', { ring: ['[data-path="ship.carrier"]', '[data-path="ship.incoterms"]', '[data-path="ship.from"]', '[data-path="ship.to"]'], ringPad: 5 });
    await L.section(p, 'Packages', 8);
    await t.shot('packing-packages', { ring: ['[data-line="0"][data-key="packages"]', '[data-line="0"][data-key="net"]', '[data-line="0"][data-key="gross"]', '[data-line="0"][data-key="dims"]'], ringPad: 5 });
    await L.scrollTop(p);
    await t.shot('packing-document', { el: '.pdm-page', pad: 10 });
  }
};
