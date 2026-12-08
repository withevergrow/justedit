/* Shared steps for the PDF privacy captures. Files starting with "_" are not captures. */
'use strict';
const D = require('./_docs');

async function start(p, base, url) {
  await p.goto(base + (url || '/pdf-studio/'), { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.PS && window.LE && LE.pdf && LE.modules);
  await p.evaluate(() => LE.pdf.ready());
}

/* Opens a sample builder from _docs.js as if it were a file the person chose. */
async function addDoc(p, builder, name) {
  await p.evaluate(async ([src, n]) => {
    await LE.pdf.ready();
    const bytes = await (new Function('return (' + src + ')')())();
    await PS.addFiles([new File([bytes], n, { type: 'application/pdf' })]);
  }, [D[builder].toString(), name]);
  await p.waitForFunction(() => PS.S.pages.length > 0, null, { timeout: 40000 });
  await p.waitForTimeout(1500);
}

/* Opens a shipped sample file through the Choose files button. */
async function addFile(p, t, file) {
  await p.evaluate(() => LE.pdf.ready());
  const btn = p.getByRole('button', { name: 'Choose files' });
  await btn.waitFor({ state: 'visible', timeout: 40000 });
  let fc = null;
  for (let i = 0; i < 4 && !fc; i++) { try { [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), btn.click()]); } catch (e) { await t.pause(800); } }
  if (!fc) throw new Error('The file chooser did not open');
  await fc.setFiles(file);
  await p.waitForFunction(() => PS.S.pages.length > 0, null, { timeout: 40000 });
  await t.pause(1400);
}

module.exports = { start, addDoc, addFile };
