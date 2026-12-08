/* Shared steps for the PDF Studio captures. Files starting with "_" are not captures. */
'use strict';

/* Opens the PDF Studio on its start screen and waits until the engine is ready. */
async function start(p, base, url) {
  await p.goto(base + (url || '/pdf-studio/'), { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.PS && window.LE && LE.pdf && LE.modules);
  await p.evaluate(() => LE.pdf.ready());
}

/* Opens a PDF the way a person does: pointer to Choose files, file chooser. */
async function choose(p, t, file) {
  const btn = p.getByRole('button', { name: 'Choose files' });
  await btn.waitFor({ state: 'visible', timeout: 40000 });
  await t.to(btn, 18);
  await t.pause(400);
  let fc = null;
  for (let i = 0; i < 4 && !fc; i++) {
    try { [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), btn.click()]); } catch (e) { await t.pause(800); }
  }
  if (!fc) throw new Error('The file chooser did not open');
  await fc.setFiles(file);
  await p.waitForFunction(() => window.PS && PS.S.pages.length > 0, null, { timeout: 40000 });
  await t.pause(1400);
}

/* Start and open in one go (for pictures). */
async function open(p, base, t, file, panel) {
  await start(p, base);
  await choose(p, t, file);
  if (panel) await rail(p, t, panel, true);
}

/* A rail item by its id (pages, edit, sign, fill, protect, convert, tools). */
async function rail(p, t, id, quick) {
  const b = p.locator('#ps-rail > button[data-panel="' + id + '"]');
  if (quick) await b.click(); else await t.tap(b, 14);
  await t.pause(quick ? 900 : 750);
}

/* Hides the small status hint that a panel change leaves at the bottom of the page. */
function noHint(p) { return p.addStyleTag({ content: '#ps-hint{display:none!important}' }); }

/* A fresh pdf-lib document made in the page from a drawing function (sample content only). */
async function makePdf(p, src, name) {
  return p.evaluate(async ([s, n]) => {
    await LE.pdf.ready();
    const bytes = await (new Function('return (' + s + ')')())();
    await PS.addFiles([new File([bytes], n, { type: 'application/pdf' })]);
  }, [src, name]);
}

module.exports = { start, choose, open, rail, noHint, makePdf };
