'use strict';
/* "Text found" in the Scan panel (assets/js/le-pdf-ocr.js, Part 2): after Make searchable, each page read shows its text with
 * page number, word and line counts, unsure words marked, a Copy button, and lines that show their box on the page.
 * Keyboard (arrows, Enter, Escape), every theme in light and dark, nothing leaves the device. Uses scripts/fixtures/scanned.pdf. */
const fs = require('fs');
const cases = {};

async function readScans(h, browser, base, viewport) {
  const page = await h.open(browser, base, '/pdf-studio/', viewport || 'desktop');
  const outside = [];
  /* Model files may come from their pinned public hosts (Hugging Face, then this site, then the backup copy): those are
     blocked here so this site's copy is used, and they carry no document data. Nothing else may leave. */
  const MODEL_HOSTS = /^(huggingface\.co|agents\.(?:justedit\.io|justedit\.io))$/;
  await page.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
  page.on('request', (r) => { const u = new URL(r.url()); if (!/^(127\.0\.0\.1|localhost)$/.test(u.hostname) && !MODEL_HOSTS.test(u.hostname) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  await h.need(page, ['ocr']);
  const b64 = fs.readFileSync(h.FIXTURE('scanned.pdf')).toString('base64');
  await page.evaluate(async (b) => {
    const bin = atob(b); const u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
    await PS.addFiles([new File([u], 'scanned.pdf', { type: 'application/pdf' })]);
  }, b64);
  await page.waitForFunction(() => PS.S.pages.length === 3);
  await page.evaluate(() => PS.openPanel('scan'));
  await page.waitForSelector('.por-read [data-por="go"]:not([disabled])', { timeout: 20000 });
  h.assert.equal(await page.$('.por-pv'), null, 'preview shown before anything was read');
  await page.click('.por-read [data-por="go"]');
  await page.waitForFunction(() => PS.ocr.state.last && !PS.ocr.state.busy, null, { timeout: 80000 });
  await page.waitForSelector('.por-pv .por-pv-page');
  page._outside = outside;
  return page;
}

cases['text found: per page text, counts, unsure words, copy, lines show their box, keyboard, undo'] = async ({ browser, base, h }) => {
  const page = await readScans(h, browser, base, 'desktop');
  const info = await page.evaluate(() => [].map.call(document.querySelectorAll('.por-pv-page'), (n) => ({
    page: n.getAttribute('data-page'), num: n.querySelector('.por-pv-num').textContent, count: n.querySelector('.por-pv-count').textContent,
    text: n.querySelector('.por-pv-text').textContent, lines: n.querySelectorAll('.por-pv-line[data-key]').length, low: n.querySelectorAll('mark.por-pv-low').length
  })));
  h.assert.equal(info.length, 2, 'two scanned pages, the text page is not listed: ' + JSON.stringify(info.map((i) => i.num)));
  h.assert.equal(info.map((i) => i.num).join(','), 'Page 1,Page 2');
  info.forEach((i) => h.assert(/^\d+ words? · \d+ lines?( · \d+ unsure)?$/.test(i.count), 'count line: ' + i.count));
  h.assert(/4471/.test(info[0].text) && /Leeds/.test(info.map((i) => i.text).join(' ')), 'recognised text missing: ' + info[0].text.slice(0, 200));
  h.assert(info.every((i) => i.lines > 2), 'lines should be pressable when boxes exist');
  /* unsure words are marked exactly where the engine was below 60 */
  const lowWanted = await page.evaluate(() => PS.ocr.preview().reduce((a, r) => a + r.lines.reduce((b, ln) => b + ln.words.filter((w) => w.confidence < 60).length, 0), 0));
  h.assert.equal(info.reduce((a, i) => a + i.low, 0), lowWanted, 'marked words differ from low-confidence words');

  /* Copy (one page) */
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  await page.click('.por-pv-page[data-page="1"] [data-por="pv-copy"]');
  await page.waitForTimeout(150);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  h.assert(/4471/.test(clip) && clip.split('\n').length === info[0].lines, 'copied text: ' + clip.slice(0, 120));

  /* click a line: its box appears on page 1, inside the page */
  const first = '.por-pv-page[data-page="1"] .por-pv-line[data-key]';
  await page.click(first);
  await page.waitForFunction(() => document.querySelector('.pv-ov-ocr .por-hl'), null, { timeout: 3000 }).catch(() => {});
  h.assert(await page.evaluate(() => !!PS.ocr.state.hl), 'click did not choose the line');
  const hl = await page.evaluate(() => {
    const ref = PS.S.pages[0], p = PS.pageEls[ref.uid], m = p && p.querySelector('.pv-ov-ocr .por-hl');
    if (!m) return null;
    const a = m.getBoundingClientRect(), b = p.getBoundingClientRect();
    return { w: a.width, h: a.height, inside: a.left >= b.left - 4 && a.right <= b.right + 4 && a.top >= b.top - 4 && a.bottom <= b.bottom + 4 };
  });
  h.assert(hl && hl.w > 10 && hl.h > 3 && hl.inside, 'line box on the page: ' + JSON.stringify(hl));
  h.assert.equal(await page.getAttribute(first, 'aria-pressed'), 'true');

  /* keyboard: arrows move, Enter shows, Escape clears */
  await page.focus(first);
  await page.keyboard.press('ArrowDown');
  const focused = await page.evaluate(() => document.activeElement.getAttribute('data-key'));
  h.assert(focused && focused !== await page.getAttribute(first, 'data-key'), 'ArrowDown did not move focus');
  await page.keyboard.press('Enter');
  h.assert.equal(await page.evaluate(() => PS.ocr.state.hl && PS.ocr.state.hl.key), focused, 'Enter did not show the line');
  await page.keyboard.press('Escape');
  h.assert.equal(await page.evaluate(() => PS.ocr.state.hl), null, 'Escape did not clear');
  await page.waitForFunction(() => !document.querySelector('.pv-ov-ocr .por-hl'));
  /* Tab reaches each page's text once (roving focus) */
  const tabStops = await page.evaluate(() => document.querySelectorAll('.por-pv-text [tabindex="0"]').length);
  h.assert.equal(tabStops, 2, 'one tab stop per page');

  h.assert.equal(page._outside.join(' '), '', 'requests left the device');
  /* Undo: the preview goes with the searchable copy */
  await page.evaluate(() => PS.undo());
  await page.evaluate(() => PS.ocr.render());
  h.assert.equal(await page.$('.por-pv'), null, 'preview still shown after undo');
  h.assert.noErrors(page, [/ERR_FAILED/, /status of 404/]);   /* the blocked model hosts; a model file this copy does not have */
};

cases['text found reads well in every theme, light and dark, and fits a phone'] = async ({ browser, base, h }) => {
  const page = await readScans(h, browser, base, 'phone');
  h.assert(await h.noOverflow(page), 'sideways scroll with the preview');
  const small = await page.evaluate(() => [].slice.call(document.querySelectorAll('.por-pv button')).filter((b) => b.offsetParent).map((b) => { const r = b.getBoundingClientRect(); return [b.textContent.trim(), Math.round(r.width), Math.round(r.height)]; }).filter((x) => x[1] < 44 || x[2] < 44));
  h.assert(!small.length, 'small targets: ' + JSON.stringify(small));
  const skins = ['', 'aqua', 'lapis', 'graphite', 'lumen', 'folio', 'paper', 'contrast'];
  const bad = await page.evaluate((list) => {
    function rgb(s) { const m = s.match(/[\d.]+/g); return m ? m.slice(0, 4).map(Number) : [0, 0, 0, 1]; }
    function lum(c) { return c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0); }
    function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
    function bg(n) { while (n) { const c = rgb(getComputedStyle(n).backgroundColor); if (c[3] === undefined || c[3] > 0.9) return c; n = n.parentElement; } return [255, 255, 255]; }
    const out = [], r = document.documentElement;
    const text = document.querySelector('.por-pv-text'), low = document.querySelector('.por-pv-low'), num = document.querySelector('.por-pv-num'), cnt = document.querySelector('.por-pv-count');
    for (const skin of list) for (const theme of ['light', 'dark']) {
      if (skin) r.setAttribute('data-skin', skin); else r.removeAttribute('data-skin');
      r.setAttribute('data-theme', theme);
      const b = bg(text);
      [[text, 4.5], [num, 4.5], [cnt, 4.5]].concat(low ? [[low, 4.5]] : []).forEach(([n, min]) => {
        const k = ratio(rgb(getComputedStyle(n).color), n === low ? bg(low) : b);
        if (k < min) out.push((skin || 'default') + '/' + theme + ' ' + n.className + ' ' + k.toFixed(2));
      });
    }
    r.removeAttribute('data-skin'); r.setAttribute('data-theme', 'light');
    return out;
  }, skins);
  h.assert(!bad.length, 'low contrast: ' + bad.join('; '));
  h.assert.noErrors(page, [/ERR_FAILED/, /status of 404/]);   /* the blocked model hosts; a model file this copy does not have */
};

module.exports = cases;
