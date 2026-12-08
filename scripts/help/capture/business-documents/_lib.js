/* Shared steps for the business-documents captures. Files starting with "_" are not captures. */
'use strict';

/* Opens the Documents panel, optionally straight into one document type. mode: 'full' skips the guided intro. */
async function open(p, base, qs, mode) {
  const url = base + '/pdf-studio/?panel=documents' + (qs ? '&' + qs : '') + (mode ? '&mode=' + mode : '');
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.waitForSelector(qs && /kind=/.test(qs) ? '.pdm-page svg' : '.pdm-kind', { timeout: 60000 });
  await p.waitForTimeout(1800);
  await p.addStyleTag({ content: '#ps-hint{display:none!important}' });
}

/* Types a value into a form field by its data-path (or line and key) and waits for the preview to settle. */
async function put(p, path, value, wait) {
  const loc = p.locator('[data-path="' + path + '"]:visible').first();
  if (await loc.count()) await loc.fill(String(value));
  else {
    /* inside a closed fold: set it the way typing would */
    await p.evaluate(([pa, v]) => {
      const e = document.querySelector('[data-path="' + pa + '"]');
      if (!e) throw new Error('No field ' + pa);
      e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));
    }, [path, String(value)]);
  }
  await p.waitForTimeout(wait == null ? 160 : wait);
}
async function putLine(p, line, key, value, group) {
  const sel = '[data-line="' + line + '"][data-key="' + key + '"]:visible';
  const loc = group != null ? p.locator(sel).nth(group) : p.locator(sel).first();
  await loc.fill(String(value));
  await p.waitForTimeout(160);
}
async function pick(p, path, value) {
  await p.locator('[data-path="' + path + '"]:visible').first().selectOption(value);
  await p.waitForTimeout(300);
}

/* Scrolls the form so that a section (by its heading) sits at the top of the form column. */
async function section(p, title, offset) {
  await p.evaluate(([t, off]) => {
    const h = [...document.querySelectorAll('.pdm-sec h3, .pdm-sec .pdm-sec-t, h3')].find((e) => e.textContent.trim().indexOf(t) === 0);
    if (!h) throw new Error('No section called ' + t);
    const body = document.querySelector('.pdm-body');
    const sec = h.closest('.pdm-sec') || h;
    body.scrollTop += sec.getBoundingClientRect().top - body.getBoundingClientRect().top - (off == null ? 8 : off);
  }, [title, offset]);
  await p.waitForTimeout(500);
}
/* Scrolls so that one field sits near the top. */
async function field(p, sel, offset) {
  await p.evaluate(([s, off]) => {
    const e = document.querySelector(s);
    const body = document.querySelector('.pdm-body');
    body.scrollTop += e.getBoundingClientRect().top - body.getBoundingClientRect().top - (off == null ? 60 : off);
  }, [sel, offset]);
  await p.waitForTimeout(500);
}
/* Opens a "More details" style fold by the words in its heading. */
async function fold(p, text) {
  await p.evaluate((t) => {
    [...document.querySelectorAll('details')].filter((d) => d.querySelector('summary') && d.querySelector('summary').textContent.indexOf(t) >= 0).forEach((d) => { d.open = true; });
  }, text);
  await p.waitForTimeout(400);
}
async function scrollTop(p) { await p.evaluate(() => { document.querySelector('.pdm-body').scrollTop = 0; }); await p.waitForTimeout(300); }

/* The pieces a picture usually frames. */
const FORM = { x: 0, y: 64, width: 600, height: 670 };     /* the left column at 1280 x 800 */
async function formBox(p) {
  const b = await p.locator('.pdm-body').boundingBox();
  return b;
}

module.exports = { open, put, putLine, pick, section, field, fold, scrollTop, FORM, formBox };

/* Plainly invented people and shops, the same everywhere. */
const SHOP = { name: 'Maple Street Bakery', address: '12 Maple Street\nLeeds LS1 1AA', email: 'hello@example.com', phone: '0113 496 0000' };
const BUYER = { name: 'Asha Rao', address: '4 Orchard Lane\nHarrogate HG1 1AA', email: 'asha@example.com' };

async function fillSeller(p, o, extra) {
  o = Object.assign({}, SHOP, o || {});
  await put(p, 'seller.name', o.name);
  await put(p, 'seller.address', o.address);
  await put(p, 'seller.email', o.email);
  await put(p, 'seller.phone', o.phone);
  /* the UK sample carries its own company number and office: replace them too */
  const dflt = { vat: 'GB000000000', company: '00000000', office: o.address.replace(/\n/g, ', ') };
  for (const k of Object.keys(dflt)) {
    if (extra && extra[k] != null) continue;
    if (await p.locator('[data-path="seller.' + k + '"]').count()) await put(p, 'seller.' + k, dflt[k]);
  }
  for (const k of Object.keys(extra || {})) await put(p, 'seller.' + k, extra[k]);
}
async function fillBuyer(p, o) {
  o = Object.assign({}, BUYER, o || {});
  await put(p, 'buyer.name', o.name);
  await put(p, 'buyer.address', o.address);
}
/* rows: [[description, qty, unit, price, rate?], ...] */
async function fillLines(p, rows) {
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    await putLine(p, i, 'description', r[0]);
    if (r[5] != null) await putLine(p, i, 'code', r[5]);
    await putLine(p, i, 'qty', r[1]);
    if (r[2] != null) await putLine(p, i, 'unit', r[2]);
    await putLine(p, i, 'price', r[3]);
    if (r[4] != null) await putLine(p, i, 'rate', r[4]);
  }
}
async function settle(p, ms) { await p.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }); await p.waitForTimeout(ms || 1500); }

/* The rest of a made-up document: who signs, how to pay. */
async function fillEnd(p, o) {
  for (const k of Object.keys(o || {})) await put(p, k, o[k]);
}
/* Waits until the design previews that are on screen have been drawn. */
async function galleryReady(p) {
  await p.evaluate(() => { document.querySelector('.pdm-gal-grid').scrollTop = 0; });
  await p.waitForFunction(() => {
    const g = document.querySelector('.pdm-gal-grid'); const gr = g.getBoundingClientRect();
    return [...g.querySelectorAll('.pdm-card')].filter((c) => { const r = c.getBoundingClientRect(); return r.bottom > gr.top && r.top < gr.bottom; }).every((c) => !c.querySelector('.skel'));
  }, null, { timeout: 60000 });
  await p.waitForTimeout(600);
}
/* The panel's own scroll area, moved to the end. */
async function panelEnd(p) { await p.evaluate(() => { const b = document.querySelector('#ps-panel-body'); b.scrollTop = b.scrollHeight; }); await p.waitForTimeout(500); }
const PANEL = { x: 0, y: 50, width: 330, height: 1010 };

/* Scrolls the preview column so that one of its pages is on screen. */
async function pageAt(p, n) {
  await p.evaluate((i) => { document.querySelectorAll('.pdm-page')[i].scrollIntoView({ block: 'start' }); }, n);
  await p.waitForTimeout(700);
}

Object.assign(module.exports, { fillEnd, galleryReady, panelEnd, PANEL, SHOP, BUYER, fillSeller, fillBuyer, fillLines, settle, pageAt });
