'use strict';
/* Deep links into the two studios: /studio/?tool=<id> (TOOL_MAP in le-studio.js) and /pdf-studio/?panel=<id>&job=<job>.
   Feature pages launch through these, so each one has to land on the feature itself. */
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PDF = path.join(ROOT, 'tests/fixtures/pdf-bulk/payslips-30.pdf');
const cases = {};

/* ---------- Design Studio ---------- */
const TOOLS = [
  ['brand', 'brand', {}],
  ['cutout', 'cutout', {}],
  ['remove-background', 'cutout', {}],
  ['redact', 'redact', {}],
  ['thumbnail', 'apps', { app: 'thumbnail' }],
  ['make', 'apps', { app: 'make' }],
  ['makers', 'apps', { app: 'make' }],
  ['export-sizes', 'export', { tab: 'sizes' }],
  ['carousel', 'export', { tab: 'slides' }],
  ['slides', 'export', { tab: 'slides' }],
  ['replay', 'export', { tab: 'replay' }],
  ['share', 'export', { tab: 'image' }],
  ['design-file', 'projects', {}],
  /* the older entries keep working */
  ['collage', 'apps', { app: 'collage' }],
  ['resize', 'design', { tab: 'sizes' }],
  ['metadata', 'apps', { app: 'metadata' }],
  ['export', 'export', {}],
];
for (const [tool, panel, opts] of TOOLS) {
  cases['/studio/?tool=' + tool + ' opens ' + panel + (Object.keys(opts).length ? ' ' + JSON.stringify(opts) : '')] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/?tool=' + tool, 'desktop');
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.S && window.LEStudio.S.panel, null, { timeout: 15000 });
    const got = await page.evaluate(() => ({ panel: window.LEStudio.S.panel, opts: window.LEStudio.S.panelOpts || {} }));
    h.assert.equal(got.panel, panel, tool + ' panel');
    Object.keys(opts).forEach((k) => h.assert.equal(got.opts[k], opts[k], tool + ' ' + k));
    h.assert.noErrors(page);
  };
}

cases['/studio/?tool= with an unknown name opens no panel and does not break the start screen'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?tool=not-a-tool', 'desktop');
  await page.waitForTimeout(800);
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), null, 'no panel');
  h.assert(await page.isVisible('.sx-start-inner'), 'start screen is showing');
  h.assert.noErrors(page);
};

cases['/studio/?tool=export-sizes on a phone opens the sheet on the Every size tab'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?tool=export-sizes', 'phone');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.S && window.LEStudio.S.panel === 'export', null, { timeout: 15000 });
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panelOpts.tab), 'sizes', 'tab');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
};

cases['the export deep links show their tab once a design is open'] = async ({ browser, base, h }) => {
  for (const [tool, selector] of [['export-sizes', '.sxe-size-chip'], ['carousel', '.sxe-stepper'], ['replay', '.sxe-make']]) {
    const page = await h.open(browser, base, '/studio/?tool=' + tool, 'desktop');
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.S && window.LEStudio.S.panel === 'export', null, { timeout: 15000 });
    await page.evaluate(() => window.LEStudio.useSample());
    await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
    await page.evaluate((t) => { window.LEStudio.openPanel('export', { tab: { 'export-sizes': 'sizes', carousel: 'slides', replay: 'replay' }[t] }); }, tool);
    await page.waitForSelector(selector, { timeout: 8000 });
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['/studio/?make= opens the form for each of the six makers, and says so for an unknown one'] = async ({ browser, base, h }) => {
  for (const id of ['quote', 'review', 'receipt', 'milestone', 'palette', 'film']) {
    const page = await h.open(browser, base, '/studio/?make=' + id, 'desktop');
    await page.waitForFunction(() => window.LEStudioMakers && window.LEStudioMakers.form(), null, { timeout: 15000 });
    h.assert.equal(await page.evaluate(() => window.LEStudioMakers.form().m.id), id, id);
    h.assert.noErrors(page);
    await page.context().close();
  }
  const page = await h.open(browser, base, '/studio/?make=not-a-maker', 'desktop');
  await page.waitForSelector('text=There is no maker called', { timeout: 10000 });
  h.assert.equal(await page.evaluate(() => window.LEStudioMakers.form()), null, 'no form');
};

/* ---------- PDF Studio ---------- */
async function ready(page) {
  await page.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'), null, { timeout: 15000 });
  await page.waitForLoadState('load');
  await page.waitForTimeout(300);
}
async function chooseFile(page) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.pst [data-pst="choose"]:visible, [data-act="intent"][data-intent="merge"]:visible')]);
  await chooser.setFiles(PDF);
}

for (const job of ['protect', 'merge', 'split', 'watermark', 'compress']) {
  cases['/pdf-studio/?panel=bulk&job=' + job + ' opens the Bulk panel and that job, with no file needed'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/pdf-studio/?panel=bulk&job=' + job, 'desktop');
    await ready(page);
    await page.waitForFunction(() => PS.S.panel === 'bulk', null, { timeout: 10000 });
    await page.waitForSelector('.pb-work:not([hidden])[data-job="' + job + '"]', { timeout: 10000 });
    h.assert.noErrors(page);
  };
}

cases['/pdf-studio/?panel=bulk opens the list of bulk jobs, and a job that does not exist is ignored'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=bulk', 'desktop');
  await ready(page);
  await page.waitForFunction(() => PS.S.panel === 'bulk');
  h.assert(await page.isVisible('.pb-jobs'), 'job list');
  h.assert.equal(await page.locator('.pb-work:not([hidden])').count(), 0, 'no job open');
  const page2 = await h.open(browser, base, '/pdf-studio/?panel=bulk&job=nonsense', 'desktop');
  await ready(page2);
  await page2.waitForFunction(() => PS.S.panel === 'bulk');
  h.assert.equal(await page2.locator('.pb-work:not([hidden])').count(), 0, 'unknown job ignored');
  h.assert.noErrors(page);
  h.assert.noErrors(page2);
};

for (const [job, view] of [['redact', 'redact'], ['reveal', 'reveal'], ['safety', 'safety'], ['send', 'send'], ['find', 'redact']]) {
  cases['/pdf-studio/?panel=security&job=' + job + ' keeps the open-file prompt, then continues to Protect on that job'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/pdf-studio/?panel=security&job=' + job, 'desktop');
    await ready(page);
    const before = await page.evaluate(() => ({ panel: PS.S.panel, pending: PS.pendingPanel, job: PS.pendingJob, pages: PS.S.pages.length }));
    h.assert.equal(before.panel, '', 'no panel yet: it needs a document');
    h.assert.equal(before.pending, 'security', 'panel remembered');
    h.assert.equal(before.job, job, 'job remembered');
    h.assert(await page.isVisible('#ps-empty'), 'the open-file prompt is still showing');
    await chooseFile(page);
    await page.waitForFunction(() => PS.S.panel === 'security', null, { timeout: 20000 });
    await page.waitForSelector('.sec-pane[data-view="' + view + '"]', { timeout: 10000 });
    if (job === 'find') await page.waitForSelector('.sec-findbox', { timeout: 5000 });
    h.assert.equal(await page.evaluate(() => PS.pendingPanel), null, 'pending cleared');
    h.assert.noErrors(page);
  };
}

cases['/pdf-studio/?panel=security without a job opens the Protect home after a file is chosen'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=security', 'desktop');
  await ready(page);
  await chooseFile(page);
  await page.waitForFunction(() => PS.S.panel === 'security', null, { timeout: 20000 });
  await page.waitForSelector('.sec-pane[data-view="home"] .sec-entry', { timeout: 10000 });
  h.assert.noErrors(page);
};

cases['/pdf-studio/?panel=edit opens that panel once a file is chosen; panel=convert opens at once'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=edit', 'desktop');
  await ready(page);
  h.assert.equal(await page.evaluate(() => PS.S.panel), '', 'waits');
  await chooseFile(page);
  await page.waitForFunction(() => PS.S.panel === 'edit', null, { timeout: 20000 });
  const page2 = await h.open(browser, base, '/pdf-studio/?panel=convert', 'desktop');
  await ready(page2);
  await page2.waitForFunction(() => PS.S.panel === 'convert');
  h.assert.noErrors(page);
  h.assert.noErrors(page2);
};

cases['/pdf-studio/?panel= with an unknown panel is ignored and the studio starts normally'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=not-a-panel&job=redact', 'desktop');
  await ready(page);
  await page.waitForTimeout(500);
  h.assert.equal(await page.evaluate(() => PS.S.panel), '', 'no panel');
  h.assert.equal(await page.evaluate(() => PS.pendingPanel || null), null, 'nothing pending');
  h.assert(await page.isVisible('#ps-empty'), 'start screen');
  h.assert.noErrors(page);
};

cases['/pdf-studio/?panel=bulk&job=protect on a phone opens the job over the studio'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=bulk&job=protect', 'phone');
  await ready(page);
  await page.waitForSelector('.pb-work:not([hidden])[data-job="protect"]', { timeout: 10000 });
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
};

/* ---------- Landing-page links (roadmap items 1, 2, 3, 15, 22; docs/SITE.md "Deep links") ---------- */
const fs = require('fs');
const FX = path.join(ROOT, 'tests/fixtures/pdf-bulk');

cases['compress to a size: parseTarget reads 100kb, 1.5mb and 2MB strictly, and refuses nonsense'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=bulk', 'desktop');
  await ready(page);
  await page.waitForFunction(() => window.LE && LE.pdfBulk && LE.pdfBulk.parseTarget);
  const r = await page.evaluate(() => ['100kb', '1.5mb', '2MB', ' 200 kb ', 'abc', '5kb', '900mb', '', null].map((s) => LE.pdfBulk.parseTarget(s)));
  h.assert.equal(r[0].bytes, 100000, '100 KB is 100,000 bytes');
  h.assert.equal(r[0].label, 'Under 100 KB');
  h.assert.equal(r[1].bytes, 1500000, '1.5 MB');
  h.assert.equal(r[2].label, 'Under 2 MB');
  h.assert.equal(r[3].bytes, 200000, 'spaces and case are fine');
  h.assert(r.slice(4).every((x) => x === null), 'nonsense, too small, too big and empty are refused');
  h.assert.noErrors(page);
};

cases['/pdf-studio/?panel=bulk&job=compress&target=700kb selects the linked size, compresses under it and says so'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=bulk&job=compress&target=700kb', 'desktop');
  await ready(page);
  await page.waitForSelector('.pb-work:not([hidden])[data-job="compress"] [data-v="link"][aria-pressed="true"]', { timeout: 10000 });
  h.assert.equal((await page.textContent('[data-job="compress"] [data-v="link"]')).trim(), 'Under 700 KB', 'label');
  h.assert(/700,000 bytes/.test(await page.textContent('.pb-work:not([hidden])[data-job="compress"]')), 'the strict reading is explained');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.pb-work:not([hidden]) .pb-source .btn:not(.btn-ghost)')]);
  await fc.setFiles(path.join(FX, 'images-heavy.pdf'));
  await page.click('.pb-go');
  await page.waitForSelector('.pb-result', { timeout: 60000 });
  const res = await page.textContent('.pb-result');
  h.assert(/Done\./.test(res), 'target reached: ' + res.slice(0, 160));
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('.pb-go')]);
  const bytes = fs.readFileSync(await dl.path());
  h.assert(bytes.length <= 700000, 'download is under 700,000 bytes: ' + bytes.length);
  h.assert(bytes.length < fs.statSync(path.join(FX, 'images-heavy.pdf')).size, 'smaller than the original');
  h.assert.noErrors(page);
};

cases['/pdf-studio/?panel=bulk&job=compress without a target keeps the usual choices (Under 2 MB first pick)'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=bulk&job=compress&target=lots', 'desktop');
  await ready(page);
  await page.waitForSelector('.pb-work:not([hidden])[data-job="compress"] [data-v="2mb"][aria-pressed="true"]', { timeout: 10000 });
  h.assert.equal(await page.locator('[data-job="compress"] [data-v="link"]').count(), 0, 'an unreadable target adds nothing');
  h.assert.noErrors(page);
};

for (const [q, kind, country] of [['kind=tax-invoice&country=IN', 'tax-invoice', 'IN'], ['type=delivery-note&country=IN', 'delivery-note', 'IN'], ['kind=tax-invoice&country=GB', 'tax-invoice', 'GB'], ['kind=rent-receipt&country=IN', 'rent-receipt', 'IN']]) {
  cases['/pdf-studio/?panel=documents&' + q + ' opens the Documents editor on that type and country'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/pdf-studio/?panel=documents&' + q, 'desktop');
    await ready(page);
    await page.waitForFunction(() => PS.S.panel === 'documents' && PS.docs3 && PS.docs3.state() && PS.docs3.state().doc, null, { timeout: 15000 });
    const doc = await page.evaluate(() => PS.docs3.state().doc);
    h.assert.equal(doc.kind, kind, 'type');
    h.assert.equal(doc.country, country, 'country');
    h.assert.noErrors(page);
  };
}

cases['/pdf-studio/?panel=bates opens Bates numbering, or the bundle builder that has it while that panel is not in this copy'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=bates', 'desktop');
  await ready(page);
  const has = await page.evaluate(() => !!PS.panels.bates);
  if (has) {
    await page.waitForFunction(() => PS.S.panel === 'bates' || PS.pendingPanel === 'bates', null, { timeout: 10000 });
  } else {
    await page.waitForFunction(() => PS.S.panel === 'office', null, { timeout: 10000 });
    await page.waitForSelector('.po-work:not([hidden])[data-job="bundle"]', { timeout: 15000 });
  }
  h.assert.noErrors(page);
};

cases['/pdf-studio/?panel=edittext opens Edit text, or waits for a file and opens Edit while that panel is not in this copy'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=edittext', 'desktop');
  await ready(page);
  const want = await page.evaluate(() => (PS.panels.edittext ? 'edittext' : 'edit'));
  if (!(await page.evaluate((p) => !!PS.panels[p].noDoc, want))) {
    h.assert.equal(await page.evaluate(() => PS.pendingPanel), want, 'remembers the panel');
    await chooseFile(page);
  }
  await page.waitForFunction((p) => PS.S.panel === p, want, { timeout: 20000 });
  h.assert.noErrors(page);
};

cases['/pdf-studio/?panel=office&job=workflows&workflow=… opens saved workflows; an extra parameter is harmless'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=office&job=workflows&workflow=hra-proof-pack', 'desktop');
  await ready(page);
  await page.waitForSelector('.po-work:not([hidden])[data-job="workflows"]', { timeout: 15000 });
  h.assert.noErrors(page);
};

cases['/studio/?make=menu opens the menu maker, or the catalogue maker while it is not in this copy; an unknown maker opens the makers'] = async ({ browser, base, h }) => {
  for (const [id, alt] of [['menu', 'catalogue'], ['weddingsuite', 'eventkit']]) {
    const page = await h.open(browser, base, '/studio/?make=' + id, 'desktop');
    await page.waitForFunction(() => window.LEStudioMakers && window.LEStudioMakers.form(), null, { timeout: 15000 });
    const got = await page.evaluate((m) => ({ id: window.LEStudioMakers.form().m.id, has: !!window.LE.makers.get(m) }), id);
    h.assert.equal(got.id, got.has ? id : alt, id + ' opens ' + (got.has ? id : alt));
    h.assert.noErrors(page);
    await page.context().close();
  }
  const page = await h.open(browser, base, '/studio/?make=not-a-maker', 'desktop');
  await page.waitForFunction(() => window.LEStudio.S.panel === 'apps' && (window.LEStudio.S.panelOpts || {}).app === 'make', null, { timeout: 15000 });
  h.assert.noErrors(page);
};

cases['/studio/?tool=templates&cat=wedding and &cat=party&q=birthday open the gallery filtered; unknown values are ignored'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?tool=templates&cat=wedding', 'desktop');
  await page.waitForSelector('.tpgx .tpg-chips [aria-pressed="true"]', { timeout: 20000 });
  const on = await page.evaluate(() => [...document.querySelectorAll('.tpgx .tpg-chips [aria-pressed="true"]')].map((b) => b.textContent.trim()));
  h.assert(on.includes('Wedding'), 'Wedding chip on: ' + on.join(', '));
  /* The wedding set keeps growing (every culture's invitations), so check it shows the whole set: 27 or more. */
  const wout = await page.textContent('.tpgx-count'), wn = +((/(\d+) templates/.exec(wout) || [])[1] || 0);
  h.assert(wn >= 27, 'all the wedding templates: ' + wout);
  h.assert.noErrors(page);
  await page.context().close();
  const p2 = await h.open(browser, base, '/studio/?tool=templates&cat=party&q=birthday', 'desktop');
  await p2.waitForSelector('.tpgx-search input', { timeout: 20000 });
  h.assert.equal(await p2.inputValue('.tpgx-search input'), 'birthday', 'search word');
  h.assert(/\b[5-9] templates|\b1\d templates/.test(await p2.textContent('.tpgx-count')), 'birthday party templates listed');
  h.assert.noErrors(p2);
  await p2.context().close();
  const p3 = await h.open(browser, base, '/studio/?tool=templates&cat=nope', 'desktop');
  await p3.waitForSelector('.tpgx .tpg-chips [aria-pressed="true"]', { timeout: 20000 });
  const on3 = await p3.evaluate(() => [...document.querySelectorAll('.tpgx .tpg-chips [aria-pressed="true"]')].map((b) => b.textContent.trim()));
  h.assert(on3.some((t) => /^(All|For you)/.test(t)), 'unknown category leaves All: ' + on3.join(', '));
  h.assert.noErrors(p3);
};

cases['platform sizes named the way people say them: in the size list, the start screen and the resize panel'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.SIZES);
  const sizes = await page.evaluate(() => Object.fromEntries(window.LEStudio.SIZES.map((s) => [s.id, [s.name, s.w, s.h]])));
  const want = { 'wa-status': ['WhatsApp Status', 1080, 1920], 'wa-dp': ['WhatsApp DP', 640, 640], 'gbp-post': ['Google Business Profile post', 1200, 900], 'fb-event': ['Facebook event cover', 1920, 1005],
    'ig-reel-cover': ['Instagram Reel cover', 1080, 1920], 'ig-grid': ['Instagram grid post 3:4', 1080, 1440], 'yt-shorts': ['YouTube Shorts cover', 1080, 1920], 'li-carousel': ['LinkedIn carousel slide', 1080, 1350] };
  Object.keys(want).forEach((id) => h.assert.equal(JSON.stringify(sizes[id]), JSON.stringify(want[id]), id));
  h.assert(await (await h.sizeCards(page)).filter({ hasText: 'WhatsApp Status' }).first().isVisible(), 'start screen offers WhatsApp Status');
  h.assert(await (await h.sizeCards(page)).filter({ hasText: 'Google Business Profile post' }).first().isVisible(), 'start screen offers Google Business Profile post');
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await page.evaluate(() => window.LEStudio.openPanel('design', { tab: 'sizes' }));
  await page.waitForSelector('.sx-sizes .sx-size-mini:has-text("Facebook event cover")', { timeout: 10000 });
  h.assert(await page.isVisible('.sx-sub:has-text("Chat and local")'), 'Chat and local group heading');
  h.assert.noErrors(page);
};

module.exports = cases;
