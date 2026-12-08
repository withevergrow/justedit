/* JustEdit: the Documents cards in the PDF Studio's right-hand inspector (category "Create"): the panel, and the three
   most used types preselected. Loaded by le-pdf-studio-lazy.js when the inspector arrives; Documents itself loads on use. */
(function (global) {
  'use strict';
  var PS = global.PS, LE = global.LE, M = LE && LE.modules;
  if (!PS || !PS.inspector || !M || PS.inspector.__docsCards) return;
  PS.inspector.__docsCards = true;
  function openKind(k) {
    return function () {
      M.need('documents').then(function () {
        PS.openPanel('documents');
        if (!k) return;
        var D = LE.docs, c = D.store.prefs().country || D.suggestCountry();
        PS.docs3.open(D.blank(D.kindsFor(c).indexOf(k) >= 0 ? k : 'invoice', c), true);
      }, function () { if (PS.say) PS.say('That did not download. Check your connection and try again.'); });
    };
  }
  [['documents', 0, 'Business documents', 'Tax invoices, quotes, payslips and more, laid out for your country.', 'file', 'invoice gst vat quote receipt payslip challan statement letter christmas holiday seasonal'],
    ['docs-tax-invoice', 'tax-invoice', 'Tax invoice', 'GST, VAT or local tax with the fields the rules expect.', 'receipt', 'gst vat gstin hsn tax invoice'],
    ['docs-quote', 'quote', 'Quotation', 'A price before the work starts, with a place to accept.', 'file', 'quote estimate proposal'],
    ['docs-receipt', 'receipt', 'Receipt', 'Proof that a payment was received.', 'receipt', 'receipt paid payment']
  ].forEach(function (c) {
    PS.inspector.add({ id: c[0], cat: 'create', title: c[2], desc: c[3], icon: c[4], k: c[5], panel: true, noDoc: true, panelId: c[1] ? null : 'documents', run: openKind(c[1]) });
  });
})(window);
