/* Opens the invented order form in the PDF Studio, with or without real fields. Files starting with "_" are not captures. */
'use strict';
const L = require('./_lib');
const F = require('./_forms');

async function openForm(p, base, fillable) {
  await L.start(p, base);
  await p.evaluate(async ([src, fsrc, fill]) => {
    await LE.pdf.ready();
    window.__printedSrc = src;
    const bytes = fill ? await (new Function('return (' + fsrc + ')')())() : await (new Function('return (' + src + ')')())();
    await PS.addFiles([new File([bytes], 'order-form.pdf', { type: 'application/pdf' })]);
  }, [F.printedForm.toString(), F.fillableForm.toString(), !!fillable]);
  await p.waitForFunction(() => PS.S.pages.length > 0, null, { timeout: 40000 });
  await p.waitForTimeout(2000);
}
module.exports = { openForm };
