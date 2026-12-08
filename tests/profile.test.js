'use strict';
/* Business profile (roadmap item 7): LE.profile set/get/export/import with the sanitiser, maker prefill that never
   overwrites typed values, "Your brand" on maker styles (recoloured, AA text), the editor on a phone, the PDF Studio
   entry points. docs/FORMAT-BRAND.md "Business profile", docs/MAKERS.md "Business profile and brand". */

/* A real 64 x 32 PNG (a navy bar). */
const LOGO = (function () {
  const zlib = require('zlib');
  const w = 64, hh = 32, raw = Buffer.alloc((w * 3 + 1) * hh);
  for (let y = 0; y < hh; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = 0x14; raw[o + 1] = 0x21; raw[o + 2] = 0x3d; } }
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(hh, 4); ihdr[8] = 8; ihdr[9] = 2;
  return 'data:image/png;base64,' + Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]).toString('base64');
})();
const KIT = { name: 'Harbour', colors: ['#14213d', '#e0b354', '#fff8ec', '#17131f'], fonts: [{ family: 'Fraunces', weight: 700, role: 'heading' }, { family: 'Inter', weight: 400, role: 'body' }], logos: [] };

async function studio(h, browser, base, vp) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop');
  await h.need(page, ['makers', 'profile']);
  page.outside = [];
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !/^(data|blob):/.test(u)) page.outside.push(u); });
  await page.waitForFunction(() => window.LEStudio && window.LEStudioMakers && window.LE.makers && window.LE.profile);
  await page.evaluate(() => LE.makers.ready());
  return page;
}

const cases = {};

cases['set, get, export and import round-trip; the sanitiser refuses prototype keys and bad values'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate((LOGO) => {
    const P = LE.profile;
    P.clear();
    const out = { empty: P.isEmpty() };
    const changes = [];
    const off = P.onChange((p) => changes.push(p.name));
    const s = P.set({ name: '  Harbour Bakery\n', legal: 'Harbour Bakery Pvt Ltd', colors: { primary: '#14213d', accent: 'red' }, ids: { gstin: '29ABCDE1234F1ZW', nonsense: 'x' },
      logo: LOGO, signature: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=', upi: 'harbour@okbank', iban: 'gb82 west 1234 5698 7654 32', country: 'in', address1: 'Shop 4, <b>Main</b> Road', city: 'Bengaluru', region: 'Karnataka', postcode: '560001' });
    off();
    P.set({ phone: '+91 98765 43210' });
    out.saved = s.ok;
    out.p = P.get();
    out.stored = JSON.parse(localStorage.getItem('le-business-profile'));
    out.changes = changes;
    out.oneLine = P.oneLine();
    out.tax = P.taxLine();
    out.gstOk = P.checkId('gstin', '29ABCDE1234F1ZW', 'IN');
    out.gstBad = P.checkId('gstin', '29ABCDE1234F1ZX', 'IN');
    out.iban = P.ibanOk(out.p.iban);
    const file = P.toJSON();
    out.file = JSON.parse(file);
    P.clear();
    out.cleared = P.isEmpty();
    out.imp = P.importJSON(file).ok;
    out.after = P.get();
    out.older = P.fromJSON(file.replace('justedit-profile', 'localeditor-business-profile')).ok;
    out.deep = P.fromJSON('{"profile":{"name":"X","a":' + '['.repeat(9) + ']'.repeat(9) + '}}').errors[0];
    out.proto = P.fromJSON('{"format":"justedit-profile","version":1,"profile":{"name":"X","__proto__":{"polluted":1}}}');
    out.ctor = P.fromJSON('{"profile":{"name":"X","ids":{"constructor":{"prototype":{"a":1}}}}}');
    out.other = P.fromJSON('{"format":"justedit-brand","name":"x"}');
    out.empty2 = P.fromJSON('{"profile":{"foo":"bar"}}');
    out.polluted = ({}).polluted === undefined && Object.prototype.a === undefined;
    out.seller = P.toSeller();
    return out;
  }, LOGO);
  h.assert(r.empty, 'starts empty');
  h.assert(r.saved, 'saved to localStorage');
  h.assert.equal(r.p.name, 'Harbour Bakery', 'trimmed one line');
  h.assert.equal(r.p.colors.primary, '#14213D', 'colour upper-cased');
  h.assert.equal(r.p.colors.accent, '', 'a named colour is not kept');
  h.assert.equal(r.p.ids.gstin, '29ABCDE1234F1ZW', 'GSTIN kept');
  h.assert(!('nonsense' in r.p.ids), 'unknown id key dropped');
  h.assert.equal(r.p.logo, LOGO, 'PNG logo kept');
  h.assert.equal(r.p.signature, '', 'an SVG data URL is refused');
  h.assert.equal(r.p.country, 'IN', 'country code');
  h.assert.equal(r.p.iban, 'GB82WEST12345698765432', 'IBAN compacted');
  h.assert(r.iban === true, 'IBAN check digits');
  h.assert(r.gstOk === true && r.gstBad === false, 'GSTIN check digit: ' + r.gstOk + ' ' + r.gstBad);
  h.assert.equal(r.stored.name, 'Harbour Bakery', 'stored under le-business-profile');
  h.assert.equal(r.changes.length, 1, 'onChange fired once, then unsubscribed');
  h.assert(/Bengaluru, Karnataka 560001/.test(r.oneLine), 'address line: ' + r.oneLine);
  h.assert(/^GSTIN 29ABCDE1234F1ZW/.test(r.tax), 'tax line: ' + r.tax);
  h.assert.equal(r.file.format, 'justedit-profile', 'file format');
  h.assert(r.older && /nested too deeply/.test(r.deep), 'a file with the older id opens; deep nesting is refused: ' + r.deep);
  h.assert(r.cleared && r.imp, 'clear then import');
  h.assert.equal(JSON.stringify(Object.assign({}, r.after, { updated: 0 })), JSON.stringify(Object.assign({}, r.p, { updated: 0 })), 'import restores the same profile');
  h.assert(!r.proto.ok && /__proto__/.test(r.proto.errors[0]), '__proto__ refused');
  h.assert(!r.ctor.ok && /constructor|prototype/.test(r.ctor.errors[0]), 'constructor refused: ' + r.ctor.errors[0]);
  h.assert(!r.other.ok && !r.empty2.ok, 'other formats and empty profiles refused');
  h.assert(r.polluted, 'no prototype pollution');
  h.assert.equal(r.seller.seller.gstin, '29ABCDE1234F1ZW', 'toSeller carries GSTIN');
  h.assert.equal(r.seller.seller.state, '29', 'toSeller: IN state from GSTIN');
  h.assert.equal(r.seller.seller.name, 'Harbour Bakery Pvt Ltd', 'toSeller: legal name for the seller');
  h.assert(!page.outside.length, 'nothing fetched from outside: ' + page.outside.join(', '));
  h.assert.noErrors(page);
};

cases['makers prefill from the profile, never over typed values; Use profile refills; the logo becomes an asset'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate((LOGO) => { localStorage.setItem('le-business-profile-asked', '{"any":1}'); LE.profile.clear(); LE.profile.set({ name: 'Harbour Bakery', tagline: 'Fresh bread since 1998', phone: '+44 20 7946 0000', email: 'hello@harbour.example', website: 'https://harbour.example/', person: 'Ada Brook', role: 'Head baker', logo: LOGO, address1: '4 Quay Street', city: 'Bristol', postcode: 'BS1 4DJ', country: 'GB', ids: { vat: 'GB123456789' } }); }, LOGO);
  await page.evaluate(() => LEStudioMakers.open('businesscard'));
  await page.waitForSelector('.mk-sheet .mk-prof');
  let st = await page.evaluate(() => { const F = LEStudioMakers.form(); return { values: F.values, from: F.from, note: document.querySelectorAll('.mk-from').length, bar: document.querySelector('.mk-prof').textContent }; });
  h.assert.equal(st.values.company, 'Harbour Bakery', 'company from the profile (replaced the sample)');
  h.assert.equal(st.values.name, 'Ada Brook', 'person name on the business card');
  h.assert.equal(st.values.site, 'harbour.example', 'website without https');
  h.assert.equal(st.values.logo, 'profile:logo', 'logo slot takes the profile logo');
  h.assert(st.note >= 5, 'fields say "From your business profile": ' + st.note);
  h.assert(/from your business profile/i.test(st.bar), 'the bar counts them: ' + st.bar);
  /* The person types over the phone; a profile change and "Use profile" keep it. */
  const phone = page.locator('.mk-field[data-key="phone"] input');
  await phone.fill('07700 900123');
  await page.evaluate(() => LE.profile.set({ phone: '+44 20 0000 0000', tagline: 'New tagline' }));
  await page.waitForFunction(() => LEStudioMakers.form().values.tagline === 'New tagline');
  st = await page.evaluate(() => LEStudioMakers.form().values);
  h.assert.equal(st.phone, '07700 900123', 'typed phone kept when the profile changes');
  await page.click('.mk-prof button:has-text("Use profile")');
  st = await page.evaluate(() => LEStudioMakers.form().values);
  h.assert.equal(st.phone, '07700 900123', 'Use profile keeps the typed phone');
  h.assert.equal(st.tagline, 'New tagline', 'Use profile refills');
  /* Make it: the logo is ingested as a real asset of the design. */
  await page.evaluate(() => LEStudioMakers.make());
  const made = await page.evaluate(() => { const d = LEStudio.scene.toJSON(); return { logo: d.maker.values.logo, phone: d.maker.values.phone, imgs: d.layers.filter((l) => l.type === 'image' && l.src).map((l) => l.src) }; });
  h.assert(made.logo && made.logo !== 'profile:logo', 'logo stored as an asset id: ' + made.logo);
  h.assert(made.imgs.includes(made.logo), 'logo layer uses the asset');
  h.assert.equal(made.phone, '07700 900123', 'typed value made');
  /* Edit details: values in the page are the person's, never replaced by the profile. */
  await page.evaluate(() => LE.profile.set({ name: 'Another Name' }));
  await page.evaluate(() => LEStudioMakers.edit());
  await page.waitForSelector('.mk-sheet .mk-prof');
  st = await page.evaluate(() => LEStudioMakers.form().values);
  h.assert.equal(st.company, 'Harbour Bakery', 'Edit details keeps the made company');
  await page.evaluate(() => LEStudioMakers.close());
  /* A pure helper check: prefill fills empties and samples, skips typed. */
  const pf = await page.evaluate(() => LE.profile.prefill(LE.makers.get('letterhead'), { company: 'Sample Ltd', phone: 'mine', address: '' }, { sample: { company: 'Sample Ltd' }, typed: { phone: 1 } }));
  h.assert.equal(pf.values.company, 'Another Name', 'sample replaced');
  h.assert.equal(pf.values.phone, 'mine', 'typed kept');
  h.assert(/4 Quay Street/.test(pf.values.address), 'empty filled');
  h.assert(/^VAT no\. GB123456789/.test(pf.values.reg), 'letterhead registration line from tax ids: ' + pf.values.reg);
  h.assert.noErrors(page);
};

cases['first business maker with no profile offers to set one up, once'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => { localStorage.removeItem('le-business-profile-asked'); LE.profile.clear(); });
  await page.evaluate(() => LEStudioMakers.open('voucher'));
  await page.waitForSelector('.mk-sheet .bp-prompt.is-inline');
  await page.click('.bp-prompt .bp-later');
  await page.evaluate(() => LEStudioMakers.close());
  await page.evaluate(() => LEStudioMakers.open('letterhead'));
  await page.waitForSelector('.mk-sheet .mk-prof');
  await page.waitForTimeout(400);
  h.assert(!(await page.$('.bp-prompt')), 'not offered a second time');
  await page.evaluate(() => LEStudioMakers.close());
  /* A non-business maker never asks. */
  await page.evaluate(() => { localStorage.removeItem('le-business-profile-asked'); return LEStudioMakers.open('quote'); });
  await page.waitForTimeout(500);
  h.assert(!(await page.$('.bp-prompt')), 'the quote maker does not ask');
  await page.evaluate(() => LEStudioMakers.close());
  h.assert.noErrors(page);
};

cases['Your brand recolours every style, keeps AA text, records the brand; thumbnails redraw with the switch'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async (KIT) => {
    const M = LE.makers;
    const B = M.brandOf(KIT, null);
    const out = { brand: B, bad: [], counts: {}, palette: {} };
    const hex = (c) => String(c || '').toUpperCase();
    for (const id of ['businesscard', 'letterhead', 'voucher', 'loyaltycard', 'flyer', 'certificate', 'idbadge', 'paycounter', 'catalogue', 'quote', 'wifisign']) {
      const m = M.get(id);
      const styles = m.styles.map((s) => s.id);
      const pick = [styles[0], styles[1], styles.find((s) => /noir|grandhotel|maison|private-bank|emerald/.test(s)), styles[styles.length - 1]].filter(Boolean);
      for (const st of pick) {
        const plain = await M.build(id, m.sample.values, { style: st, today: '2026-11-12' });
        const b = await M.build(id, m.sample.values, { style: st, brand: B, today: '2026-11-12' });
        const pg = b.pages[0];
        const cols = JSON.stringify(pg).toUpperCase();
        const uses = ['#14213D', '#E0B354', '#FFF8EC', '#17131F'].filter((c) => cols.indexOf(c) >= 0).length;
        const changed = JSON.stringify(plain.pages[0]) !== JSON.stringify(pg);
        const contrast = M.check(pg).filter((p) => p.kind === 'contrast').map((p) => p.message);
        const plainContrast = M.check(plain.pages[0]).filter((p) => p.kind === 'contrast').length;
        if (contrast.length > plainContrast) out.bad.push(id + '/' + st + ': ' + contrast.join(' '));
        if (!changed) out.bad.push(id + '/' + st + ': unchanged');
        if (!uses) out.bad.push(id + '/' + st + ': no brand colour');
        if (!pg.maker.brand || pg.maker.brand.c[2] !== '#14213D') out.bad.push(id + '/' + st + ': maker.brand missing');
        out.counts[id] = (out.counts[id] || 0) + 1;
      }
    }
    /* The look libraries map type roles: a luxury business card in the brand's heading font. */
    const lux = await M.build('businesscard', M.get('businesscard').sample.values, { style: 'noir-gilt', brand: B });
    out.fonts = Array.from(new Set(lux.pages[0].layers.filter((l) => l.type === 'text').map((l) => l.font)));
    /* QR codes stay black on white. */
    const qr = await M.build('voucher', Object.assign({}, M.get('voucher').sample.values, { code: 'AB12', qr: true }), { style: M.get('voucher').styles[0].id, brand: B });
    out.qr = qr.pages[0].layers.filter((l) => /^qr/.test(l.id || '')).map((l) => (l.svg || '').match(/#[0-9A-Fa-f]{6}/g));
    /* The snapshot survives the scene sanitiser. */
    out.snap = LE.Scene.makerOf(Object.assign({}, lux.pages[0].maker, { brand: Object.assign({}, lux.pages[0].maker.brand, { evil: '<x>' }) }));
    return out;
  }, KIT);
  h.assert(r.brand && r.brand.colors.primary === '#14213D' && r.brand.colors.background === '#FFF8EC', 'brand roles from the kit: ' + JSON.stringify(r.brand));
  h.assert(!r.bad.length, r.bad.slice(0, 6).join(' | '));
  h.assert(Object.keys(r.counts).length >= 10, 'makers covered');
  h.assert(r.fonts.includes('Fraunces'), 'luxury look takes the brand heading font: ' + r.fonts.join(', '));
  h.assert(!r.fonts.includes('Bodoni Moda'), 'the look\'s own heading font is replaced');
  (r.qr || []).forEach((m) => (m || []).forEach((c) => h.assert(/^#(111111|16131C|000000|FFFFFF)$/i.test(c), 'QR colour untouched: ' + c)));
  h.assert(r.snap.brand && !r.snap.brand.evil && r.snap.brand.c.length === 4, 'makerOf keeps a clean brand snapshot');

  /* The picker: "Your brand" first; the switch redraws every thumbnail in the brand. */
  await page.evaluate((KIT) => { LE.project.brandKit = () => Promise.resolve(KIT); localStorage.setItem('le-makers-brand-all', '0'); localStorage.setItem('le-business-profile-asked', '{"any":1}'); }, KIT);
  await page.evaluate(() => LEStudioMakers.open('loyaltycard'));
  await page.waitForSelector('.mk-style[data-brand="1"]');
  const first = await page.evaluate(() => { const b = document.querySelector('.mk-stylebox .mk-style'); return b.getAttribute('data-brand'); });
  h.assert.equal(first, '1', '"Your brand" is the first style card');
  await page.click('.mk-style[data-brand="1"]');
  let F = await page.evaluate(() => ({ on: LEStudioMakers.form().brandOn, pressed: document.querySelector('.mk-style[data-brand="1"]').getAttribute('aria-pressed') }));
  h.assert(F.on && F.pressed === 'true', 'choosing Your brand turns it on');
  await page.waitForFunction(() => document.querySelector('.mk-style[data-brand="1"] .mk-style-thumb.is-ready'), null, { timeout: 30000 });
  await page.click('.mk-brandbar .mk-toggle');
  await page.waitForFunction(() => !document.querySelector('.mk-style[data-brand="1"]') && document.querySelectorAll('.mk-style.is-brand').length > 10);
  await page.waitForFunction(() => document.querySelectorAll('.mk-style .mk-style-thumb.is-ready').length >= 2, null, { timeout: 30000 });
  F = await page.evaluate(() => ({ all: LEStudioMakers.form().brandAll, pref: localStorage.getItem('le-makers-brand-all') }));
  h.assert(F.all && F.pref === '1', 'switch on and remembered');
  await page.evaluate(() => LEStudioMakers.make());
  const d = await page.evaluate(() => LEStudio.scene.toJSON().maker);
  h.assert(d.brand && d.brand.c[2] === '#14213D', 'the made page records the brand');
  h.assert.noErrors(page);
};

cases['the editor works on a phone: folds, validation, preview, autosave, no sideways scroll'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  await page.evaluate(() => { LE.profile.clear(); return LE.profile.open({ where: 'studio' }); });
  await page.waitForSelector('.bp-sheet.is-on');
  await h.noOverflow(page);
  const box = await page.$eval('.bp-card', (n) => { const r = n.getBoundingClientRect(); return { w: r.width, sw: n.scrollWidth }; });
  h.assert(box.w <= 390 && box.sw <= 391, 'fits 390 px: ' + JSON.stringify(box));
  await page.fill('#bp-name', 'Harbour Bakery');
  await page.click('[data-le-fold="profile-address"] > summary');
  await page.selectOption('#bp-country', 'IN');
  await page.click('[data-le-fold="profile-tax"] > summary');
  await page.fill('#bp-ids-gstin', '29ABCDE1234F1ZX');
  await page.waitForFunction(() => /does not look right|Check this number/i.test((document.querySelector('[data-path="ids.gstin"] .bp-msg') || {}).textContent || ''));
  await page.fill('#bp-ids-gstin', '29ABCDE1234F1ZW');
  await page.waitForFunction(() => /looks right/i.test(document.querySelector('[data-path="ids.gstin"] .bp-msg').textContent));
  const help = await page.$$eval('.bp-sheet [data-le-help]', (n) => n.length);
  h.assert(help >= 15, 'options carry data-le-help: ' + help);
  const targets = await page.$$eval('.bp-sheet button, .bp-sheet summary, .bp-sheet .bp-input', (n) => n.filter((x) => x.offsetParent && !x.matches('.le-fold--flat > summary')).map((x) => { const r = x.getBoundingClientRect(); return { h: r.height, t: x.textContent.trim().slice(0, 20) || x.id }; }).filter((x) => x.h < 40));
  h.assert(!targets.length, 'touch targets: ' + JSON.stringify(targets.slice(0, 4)));
  await page.click('.bp-done');
  await page.waitForFunction(() => !document.querySelector('.bp-sheet'));
  const p = await page.evaluate(() => LE.profile.get());
  h.assert.equal(p.name, 'Harbour Bakery', 'autosaved name');
  h.assert.equal(p.ids.gstin, '29ABCDE1234F1ZW', 'autosaved GSTIN');
  h.assert.equal(p.country, 'IN', 'autosaved country');
  /* Settings in the studio opens it. */
  await page.evaluate(() => LEStudio.openPanel('settings'));
  await page.waitForSelector('[data-le-profile-open]');
  await page.click('[data-le-profile-open]');
  await page.waitForSelector('.bp-sheet.is-on');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.bp-sheet'));
  h.assert.noErrors(page);
};

cases['PDF Studio: Settings and Documents open the profile; the first visit offers it once'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await page.waitForFunction(() => window.PS && window.LE && LE.modules && LE.modules.has('profile') && LE.modules.has('profile-ui'));
  await page.evaluate(() => { localStorage.removeItem('le-business-profile'); localStorage.removeItem('le-business-profile-asked'); });
  await page.evaluate(() => PS.openPanel('documents'));
  await page.waitForSelector('.bp-prompt', { timeout: 20000 });
  /* One prompt, not two: while the first-run card asks, the Business profile row is hidden. */
  await page.waitForSelector('.ps-pane[data-pane="documents"] [data-le-profile-open]', { state: 'attached', timeout: 20000 });
  h.assert.equal(await page.isVisible('.ps-pane[data-pane="documents"] [data-le-profile-open]'), false, 'one profile prompt while the card shows');
  await page.click('.bp-prompt .bp-go');
  /* "Set up profile" starts the friendly questions; skipping them leaves smart defaults, then the full editor opens. */
  await page.waitForSelector('.bps-sheet.is-on');
  await page.click('.bps-skipall');
  await page.waitForFunction(() => !document.querySelector('.bps-sheet'));
  h.assert.equal(await page.evaluate(() => LE.profile.get().setup), 'skipped', 'Skip setup marks the profile skipped');
  await page.click('.ps-pane[data-pane="documents"] [data-le-profile-open]');
  await page.waitForSelector('.bp-sheet.is-on');
  await page.fill('#bp-name', 'Kirana Store');
  await page.click('.bp-done');
  const p = await page.evaluate(() => LE.profile.get().name);
  h.assert.equal(p, 'Kirana Store', 'saved from the PDF Studio');
  const seller = await page.evaluate(() => LE.profile.toSeller().seller.name);
  h.assert.equal(seller, 'Kirana Store', 'Documents can read it');
  await page.waitForSelector('.ps-pane[data-pane="documents"] .bp-switch .bp-chip');
  h.assert(/Kirana Store/.test(await page.textContent('.ps-pane[data-pane="documents"] .bp-chip')), 'the Documents panel shows the profile switcher');
  h.assert.noErrors(page);
};

cases['the old single profile migrates to a one-profile list; several profiles: create, use, duplicate, remove, export and import all'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate((LOGO) => {
    const P = LE.profile, out = {};
    localStorage.removeItem('le-business-profiles');
    localStorage.setItem('le-business-profile', JSON.stringify({ v: 1, name: 'Old Harbour', country: 'GB', ids: { vat: 'GB123456789' }, logo: LOGO }));
    P._reset();
    out.migrated = P.get();
    out.list1 = P.list();
    out.stored = JSON.parse(localStorage.getItem('le-business-profiles'));
    const reasons = [], lists = [];
    const off = P.onChange((p, info) => reasons.push(info.reason + ':' + p.name));
    const offL = P.onListChange((l) => lists.push(l.length));
    const a = P.active();
    const b = P.create({ name: 'Studio North', kind: 'agency', country: 'IN', taxReg: 'yes', currency: 'inr', makes: ['invoice', 'nonsense', 'quote'] });
    out.afterCreate = { active: P.active() === b, name: P.get().name, kind: P.get().kind, cur: P.get().currency, makes: P.get().makes, mirror: JSON.parse(localStorage.getItem('le-business-profile')).name };
    out.seller = P.toSeller().seller.name;
    const c = P.duplicate(b);
    out.dup = { name: P.byId(c).name, stillB: P.active() === b, n: P.list().length };
    out.useA = P.use(a); out.nameA = P.get().name; out.bad = P.use('p-nope');
    out.avatar = P.avatar(P.byId(b));
    out.all = P.exportAll();
    out.rmB = P.remove(b); out.rmActive = P.remove(a);
    out.afterRemove = { n: P.list().length, active: P.get().name };
    const imp = P.importJSON(out.all);
    out.imp = { ok: imp.ok, count: imp.count, n: P.list().length, names: P.list().map((s) => s.name).sort(), active: P.get().name };
    out.single = P.importJSON(P.toJSON(P.byId(c)), { add: true });
    out.nAfterSingle = P.list().length;
    off(); offL();
    out.reasons = reasons; out.lists = lists.length;
    /* Leave one clean profile for the next case. */
    P.list().forEach((s) => P.remove(s.id)); P.clear();
    out.cleanN = P.list().length;
    return out;
  }, LOGO);
  h.assert.equal(r.migrated.name, 'Old Harbour', 'the old key is read');
  h.assert(r.migrated.id && /^p-/.test(r.migrated.id), 'migrated profile has an id: ' + r.migrated.id);
  h.assert(r.list1.length === 1 && r.list1[0].active && r.list1[0].logo, 'one profile, active, with its logo as avatar');
  h.assert(r.stored && r.stored.v === 2 && r.stored.profiles.length === 1, 'written to le-business-profiles');
  h.assert(r.afterCreate.active && r.afterCreate.name === 'Studio North', 'create makes it active');
  h.assert(r.afterCreate.kind === 'agency' && r.afterCreate.cur === 'INR' && r.afterCreate.makes.join() === 'invoice,quote', 'business answers sanitised: ' + JSON.stringify(r.afterCreate));
  h.assert.equal(r.afterCreate.mirror, 'Studio North', 'active profile mirrored to the old key');
  h.assert.equal(r.seller, 'Studio North', 'toSeller reads the active profile');
  h.assert(r.dup.name === 'Studio North copy' && r.dup.stillB && r.dup.n === 3, 'duplicate: ' + JSON.stringify(r.dup));
  h.assert(r.useA && r.nameA === 'Old Harbour' && r.bad === false, 'use switches; an unknown id is refused');
  h.assert(r.avatar.initials === 'SN' && !r.avatar.logo, 'avatar initials: ' + JSON.stringify(r.avatar));
  h.assert(r.rmB && r.rmActive && r.afterRemove.n === 1 && r.afterRemove.active === 'Studio North copy', 'remove, and a new active one is chosen: ' + JSON.stringify(r.afterRemove));
  h.assert(r.imp.ok && r.imp.n === 3 && r.imp.names.join('|') === 'Old Harbour|Studio North|Studio North copy', 'import all restores every profile: ' + JSON.stringify(r.imp));
  h.assert.equal(r.imp.active, 'Old Harbour', 'the exported active profile is active again');
  h.assert(r.single.ok && r.nAfterSingle === 4, 'a one-profile file with add: true arrives as a new profile');
  h.assert(r.reasons.some((x) => /^create:Studio North/.test(x)) && r.reasons.some((x) => /^use:Old Harbour/.test(x)) && r.reasons.some((x) => /^remove:/.test(x)) && r.reasons.some((x) => /^import:/.test(x)), 'onChange reasons: ' + r.reasons.join(', '));
  h.assert(r.lists >= 5, 'list listeners told: ' + r.lists);
  h.assert.equal(r.cleanN, 1, 'removing the last leaves one blank profile');
  h.assert.noErrors(page);
};

cases['needs(): which fields matter for IN registered and unregistered, UK VAT, US, and by kind'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const P = LE.profile;
    await P.ready();
    const ask = (ctx, keys) => keys.reduce((o, k) => { o[k] = P.needs(k, ctx); return o; }, {});
    const keys = ['gstin', 'pan', 'hsn', 'placeOfSupply', 'vat', 'ein', 'salesTaxId', 'hours', 'rate', 'qty', 'unit', 'upi', 'iban', 'taxColumn', 'tip', 'table'];
    P.clear();
    P.set({ country: 'IN', taxReg: 'no', kind: 'freelancer' });
    const fromProfile = ask(undefined, keys);
    P.clear();
    return {
      inFree: ask({ country: 'IN', taxReg: false, kind: 'freelancer' }, keys),
      inShop: ask({ country: 'IN', taxReg: true, kind: 'shop' }, keys),
      inUnsure: ask({ country: 'IN', taxReg: null, kind: 'shop' }, keys),
      ukVat: ask({ country: 'GB', taxReg: 'yes', kind: 'agency' }, keys),
      ukNo: ask({ country: 'GB', taxReg: 'no', kind: 'agency' }, keys),
      us: ask({ country: 'US', taxReg: null, kind: 'restaurant' }, keys),
      fromProfile, unknown: P.needs('somethingNew'), tax: P.taxInfo('GB'), taxIN: P.taxInfo('IN'), other: P.taxInfo('KE'), kinds: P.kinds().length
    };
  });
  const e = (o, k, v, why) => h.assert.equal(o[k], v, why + ': ' + k);
  ['gstin', 'hsn', 'placeOfSupply', 'taxColumn'].forEach((k) => e(r.inFree, k, 'hidden', 'unregistered Indian freelancer'));
  ['hours', 'rate'].forEach((k) => e(r.inFree, k, 'required', 'consultant'));
  e(r.inFree, 'qty', 'hidden', 'consultant'); e(r.inFree, 'pan', 'suggested', 'India'); e(r.inFree, 'upi', 'suggested', 'India');
  ['gstin', 'hsn', 'placeOfSupply', 'qty', 'unit', 'taxColumn'].forEach((k) => e(r.inShop, k, 'required', 'GST-registered Indian shop'));
  e(r.inShop, 'hours', 'hidden', 'shop'); e(r.inShop, 'vat', 'hidden', 'India');
  e(r.inUnsure, 'gstin', 'suggested', 'not sure'); e(r.inUnsure, 'placeOfSupply', 'hidden', 'not sure');
  e(r.ukVat, 'vat', 'required', 'VAT-registered UK'); e(r.ukVat, 'gstin', 'hidden', 'UK'); e(r.ukVat, 'hsn', 'hidden', 'UK');
  e(r.ukNo, 'vat', 'hidden', 'UK not registered'); e(r.ukNo, 'taxColumn', 'hidden', 'UK not registered');
  e(r.us, 'ein', 'suggested', 'US'); e(r.us, 'vat', 'hidden', 'US'); e(r.us, 'gstin', 'hidden', 'US'); e(r.us, 'tip', 'suggested', 'US restaurant'); e(r.us, 'table', 'suggested', 'restaurant');
  h.assert.equal(JSON.stringify(r.fromProfile), JSON.stringify(r.inFree), 'with no ctx, needs() reads the active profile');
  h.assert.equal(r.unknown, 'suggested', 'unknown keys are never hidden');
  h.assert(r.tax.tax === 'VAT' && /90,000/.test(r.tax.threshold) && r.tax.currency === 'GBP', 'UK tax info: ' + JSON.stringify(r.tax));
  h.assert(r.taxIN.tax === 'GST' && r.taxIN.currency === 'INR', 'India tax info');
  h.assert(r.other.code === 'KE' && r.other.threshold, 'another country gets the general line');
  h.assert.equal(r.kinds, 14, 'fourteen kinds of business');
  h.assert.noErrors(page);
};

cases['recent(): the last 5 per kind, per profile, plain JSON and size-capped'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const P = LE.profile, out = {};
    P.list().forEach((s) => P.remove(s.id)); P.clear(); P.forget();
    P.set({ name: 'First' });
    for (let i = 0; i < 8; i++) P.remember('invoice', { n: i, items: [{ desc: 'Work ' + i, qty: 1, rate: 100 }], client: { name: 'Acme' }, terms: 'Net 15' });
    out.five = P.recent('invoice').map((x) => x.n);
    out.one = P.recent('invoice', 1);
    out.dedupe = (P.remember('invoice', P.recent('invoice', 1)[0]), P.recent('invoice').length);
    out.clean = (P.remember('quote', { a: 'x', fn: function () {}, nested: { __proto__: { evil: 1 }, ok: 'y' }, logo: 'data:image/png;base64,' + 'A'.repeat(5000), long: 'z'.repeat(5000) }), P.recent('quote')[0]);
    out.refusedKind = P.remember('__proto__', { a: 1 }) || P.remember('bad kind!', { a: 1 });
    out.tooBig = P.remember('menu', { items: Array.from({ length: 200 }, (_, i) => ({ t: 'x'.repeat(1990) + i })) });
    const second = P.create({ name: 'Second' });
    out.secondEmpty = P.recent('invoice').length;
    P.remember('invoice', { n: 'second' });
    P.use(P.list()[0].id);
    out.firstAgain = P.recent('invoice').length;
    /* The device cap: many kinds of large snapshots never pass 400 KB. */
    for (let k = 0; k < 40; k++) P.remember('k' + k, { blob: Array.from({ length: 22 }, () => 'y'.repeat(1990)) });
    out.bytes = (localStorage.getItem('le-business-recent') || '').length;
    out.kinds = Object.keys(JSON.parse(localStorage.getItem('le-business-recent')).by[P.active()]).length;
    P.remove(second);
    out.secondGone = !JSON.parse(localStorage.getItem('le-business-recent')).by[second];
    P.forget(); P.clear();
    return out;
  });
  h.assert.equal(r.five.join(), '7,6,5,4,3', 'newest first, five kept: ' + r.five.join());
  h.assert(r.one.length === 1 && r.one[0].client.name === 'Acme' && r.one[0].items[0].desc === 'Work 7', 'the previous invoice prefills');
  h.assert.equal(r.dedupe, 5, 'remembering the same snapshot again does not add a copy');
  h.assert(r.clean.a === 'x' && !('fn' in r.clean) && r.clean.nested.ok === 'y' && !r.clean.nested.evil && r.clean.logo === '' && r.clean.long.length === 2000, 'plain JSON only: ' + JSON.stringify(r.clean).slice(0, 200));
  h.assert(!r.refusedKind, 'bad kind names refused');
  h.assert(!r.tooBig, 'a snapshot over 48 KB is refused');
  h.assert.equal(r.secondEmpty, 0, 'each profile has its own recent documents');
  h.assert.equal(r.firstAgain, 5, 'switching back finds the first profile’s');
  h.assert(r.bytes <= 400000, 'device cap: ' + r.bytes);
  h.assert(r.kinds <= 30, 'kinds capped: ' + r.kinds);
  h.assert(r.secondGone, 'removing a profile drops its recent documents');
  h.assert.noErrors(page);
};

cases['the switcher chip: switching updates listeners, open makers forms and the chip; Settings shows it'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate((LOGO) => {
    const P = LE.profile;
    localStorage.setItem('le-business-profile-asked', '{"any":1}');
    P.list().forEach((s) => P.remove(s.id)); P.clear();
    P.set({ name: 'Harbour Bakery', tagline: 'Fresh bread since 1998', phone: '+44 20 7946 0000', logo: LOGO, country: 'GB', kind: 'shop', setup: 'done' });
    P.create({ name: 'Northwind Consulting', phone: '+1 555 0100', country: 'US', kind: 'freelancer' }, { use: false });
    window.__seen = [];
    P.onChange((p, info) => window.__seen.push(info.reason + ':' + p.name));
    const host = document.createElement('div'); host.id = 'sw-test'; host.style.cssText = 'position:fixed;top:80px;left:20px;z-index:2000';
    document.body.appendChild(host);
    window.__sw = P.mountSwitcher(host, { where: 'test' });
  }, LOGO);
  await page.waitForSelector('#sw-test .bp-chip');
  h.assert(/Harbour Bakery/.test(await page.textContent('#sw-test .bp-chip')), 'chip shows the active profile');
  h.assert(await page.$('#sw-test .bp-chip .bp-av.has-logo img'), 'avatar is the logo');
  /* A makers form is open behind: it refills from the new profile. */
  await page.evaluate(() => LEStudioMakers.open('businesscard'));
  await page.waitForSelector('.mk-sheet .mk-head .bp-switch .bp-chip');
  h.assert.equal(await page.evaluate(() => LEStudioMakers.form().values.company), 'Harbour Bakery', 'form filled from the first profile');
  await page.click('.mk-head .bp-chip');
  await page.waitForSelector('.bp-menu.is-on [role="menuitemradio"]');
  const items = await page.$$eval('.bp-menu [role="menuitemradio"]', (n) => n.map((x) => x.textContent.trim()));
  h.assert(items.length === 2 && /Northwind/.test(items[1]), 'menu lists both profiles: ' + items.join(' | '));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => LEStudioMakers.form().values.company === 'Northwind Consulting');
  const st = await page.evaluate(() => ({ v: LEStudioMakers.form().values, seen: window.__seen, chip: document.querySelector('#sw-test .bp-chip').textContent, head: document.querySelector('.mk-head .bp-chip').getAttribute('aria-label') }));
  h.assert.equal(st.v.phone, '+1 555 0100', 'phone from the new profile');
  h.assert(st.v.tagline !== 'Fresh bread since 1998', 'the old profile’s tagline is not left behind: ' + st.v.tagline);
  h.assert(st.seen.indexOf('use:Northwind Consulting') >= 0, 'listeners told: ' + st.seen.join(', '));
  h.assert(/Northwind/.test(st.chip) && /Northwind/.test(st.head), 'every chip updates');
  await page.evaluate(() => { LEStudioMakers.close(); window.__sw.destroy(); });
  /* Settings carries the chip too. */
  await page.evaluate(() => LEStudio.openPanel('settings'));
  await page.waitForSelector('.sx-prof-sw .bp-chip');
  h.assert(/Northwind/.test(await page.textContent('.sx-prof-sw .bp-chip')), 'Settings shows the active profile');
  await page.evaluate(() => { const P = LE.profile; P.list().forEach((s) => P.remove(s.id)); P.clear(); });
  h.assert.noErrors(page);
};

cases['setup questions: skippable with smart defaults, or answered one per screen to a finished profile (desktop and phone)'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await studio(h, browser, base, vp);
    await page.evaluate(() => { const P = LE.profile; P.list().forEach((s) => P.remove(s.id)); P.clear(); });
    /* Skip setup at once: defaults from the device. */
    let job = page.evaluate(() => LE.profile.setup({ where: 'test' }).then((p) => p && { setup: p.setup, country: p.country, currency: p.currency, makes: p.makes }));
    job.catch(() => {});
    await page.waitForSelector('.bps-sheet.is-on .bps-screen[data-step="kind"]');
    await h.noOverflow(page);
    const helpN = await page.$$eval('.bps-sheet [data-le-help]', (n) => n.length);
    h.assert(helpN >= 16, 'every option has data-le-help: ' + helpN);
    await page.click('.bps-skipall');
    let res = await job;
    h.assert(res && res.setup === 'skipped' && res.makes.length >= 1, 'Skip setup leaves smart defaults: ' + JSON.stringify(res));
    h.assert(!res.country || res.currency, 'a known country brings its currency');
    /* Now answer every question. */
    await page.evaluate(() => { LE.profile.clear(); });
    job = page.evaluate(() => LE.profile.setup({ where: 'test' }).then((p) => p));
    job.catch(() => {});
    await page.waitForSelector('.bps-sheet.is-on .bps-screen[data-step="kind"] .bps-tile');
    await page.click('.bps-sheet.is-on .bps-screen[data-step="kind"] .bps-tile[data-value="shop"]');
    await page.waitForSelector('.bps-sheet.is-on .bps-screen[data-step="country"]:not(.to-left) .bps-tile');
    await page.click('.bps-sheet.is-on .bps-screen[data-step="country"] .bps-tile[data-value="IN"]');
    await page.click('.bps-sheet.is-on .bps-screen[data-step="country"] .bps-next');
    await page.waitForSelector('.bps-sheet.is-on .bps-screen[data-step="tax"]:not(.to-left) .bps-tile');
    const q = await page.textContent('.bps-sheet.is-on .bps-screen[data-step="tax"] .bps-title');
    h.assert(/GST/.test(q), 'the question uses India’s name for the tax: ' + q);
    h.assert(/₹40 lakh/.test(await page.textContent('.bps-sheet.is-on .bps-screen[data-step="tax"] .bps-line')), 'threshold explained in one line');
    await page.click('.bps-sheet.is-on .bps-screen[data-step="tax"] .bps-tile[data-value="yes"]');
    await page.waitForSelector('.bps-sheet.is-on .bps-screen[data-step="currency"]:not(.to-left) .bps-tile[aria-pressed="true"]');
    h.assert.equal(await page.getAttribute('.bps-sheet.is-on .bps-screen[data-step="currency"] .bps-tile[aria-pressed="true"]', 'data-value'), 'INR', 'currency prefilled from the country');
    await page.click('.bps-sheet.is-on .bps-screen[data-step="currency"] .bps-next');
    await page.waitForSelector('.bps-sheet.is-on .bps-screen[data-step="makes"]:not(.to-left) .bps-tile');
    const pre = await page.$$eval('.bps-sheet.is-on .bps-screen[data-step="makes"] .bps-tile[aria-pressed="true"]', (n) => n.map((x) => x.getAttribute('data-value')));
    h.assert(pre.indexOf('receipt') >= 0, 'what a shop makes is preselected: ' + pre.join());
    await page.click('.bps-sheet.is-on .bps-screen[data-step="makes"] .bps-tile[data-value="menu"]');
    await page.click('.bps-sheet.is-on .bps-screen[data-step="makes"] .bps-next');
    await page.waitForSelector('.bps-sheet.is-on .bps-screen[data-step="details"]:not(.to-left) #bps-name');
    /* Back keeps answers. */
    await page.click('.bps-sheet.is-on .bps-back');
    await page.waitForSelector('.bps-sheet.is-on .bps-screen[data-step="makes"]:not(.to-left) .bps-tile[data-value="menu"][aria-pressed="true"]');
    await page.click('.bps-sheet.is-on .bps-screen[data-step="makes"] .bps-next');
    await page.waitForSelector('.bps-sheet.is-on .bps-screen[data-step="details"]:not(.to-left) #bps-name');
    await page.fill('#bps-name', 'Kesar Stores');
    await page.fill('#bps-email', 'hello@kesar.example');
    await page.setInputFiles('.bps-file', { name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(LOGO.split(',')[1], 'base64') });
    await page.waitForFunction(() => !!LE.profile.get().logo);
    await page.click('.bps-sheet.is-on .bps-screen[data-step="details"] .bps-next');
    await page.waitForSelector('.bps-sheet.is-on .bps-screen.is-finish .bps-done');
    await h.noOverflow(page);
    const fin = await page.textContent('.bps-sheet.is-on .bps-screen.is-finish');
    h.assert(/Kesar Stores/.test(fin) && /GSTIN/.test(fin) && /HSN/.test(fin) && /Place of supply/.test(fin), 'the finish screen lists what invoices will ask for: ' + fin.slice(0, 300));
    await page.click('.bps-sheet.is-on .bps-done');
    res = await job;
    h.assert(res.kind === 'shop' && res.country === 'IN' && res.taxReg === 'yes' && res.currency === 'INR' && res.setup === 'done', 'answers saved: ' + JSON.stringify({ k: res.kind, c: res.country, t: res.taxReg, cur: res.currency, s: res.setup }));
    h.assert(res.makes.indexOf('menu') >= 0 && res.name === 'Kesar Stores' && res.email === 'hello@kesar.example' && res.logo, 'makes, name, email and logo saved');
    /* The calm editor: the GSTIN shows open and marked needed; the VAT number is not offered. */
    await page.evaluate(() => LE.profile.open({ where: 'test' }));
    await page.waitForSelector('.bp-sheet.is-on');
    const ed = await page.evaluate(() => ({ taxOpen: document.querySelector('[data-le-fold="profile-tax"]').open, gst: (document.querySelector('[data-path="ids.gstin"]') || {}).getAttribute && document.querySelector('[data-path="ids.gstin"]').getAttribute('data-need'), vat: !!document.querySelector('[data-path="ids.vat"]'), upi: !!document.querySelector('.bp-fold-body > [data-path="upi"]'), chip: !!document.querySelector('.bp-sheet .bp-chip') }));
    h.assert(ed.taxOpen && ed.gst === 'required' && !ed.vat && ed.upi && ed.chip, 'the editor shows this business’s fields: ' + JSON.stringify(ed));
    await h.noOverflow(page);
    await page.keyboard.press('Escape');
    await page.evaluate(() => { LE.profile.clear(); });
    h.assert.noErrors(page);
  }
};

cases['Documents keys: every key le-docs-studio passes to needs() has a rule; three businesses see the right fields'] = async ({ browser, base, h }) => {
  const fs = require('fs'), path = require('path');
  /* The keys Documents asks about: its fallbackNeed switch and every need('…') call. */
  const src = fs.readFileSync(path.join(h.ROOT || path.resolve(__dirname, '..'), 'assets/js/le-docs-studio.js'), 'utf8');
  const start = src.indexOf('function fallbackNeed'), end = src.indexOf('function need(', start);
  const keys = new Set();
  (src.slice(start, end).match(/case '([\w.]+)'/g) || []).forEach((m) => keys.add(m.slice(6, -1)));
  (src.match(/\bneed\('([\w.]+)'\)/g) || []).forEach((m) => keys.add(m.slice(6, -2)));
  (src.match(/\[\s*'([\w.]+)',\s*(?:field|grid|seg|payForm|imageRow)\(/g) || []).forEach((m) => keys.add(/'([\w.]+)'/.exec(m)[1]));
  h.assert(keys.size >= 30, 'found the Documents keys: ' + keys.size);
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  page.setDefaultTimeout(60000);
  await h.need(page, ['documents', 'profile']);
  await page.waitForFunction(() => window.LE && LE.docs && LE.profile && LE.profile.ready && window.PS && PS.docs3);
  const r = await page.evaluate(async (KEYS) => {
    const P = LE.profile;
    await P.ready();
    const out = { missing: KEYS.filter((k) => !P.hasRule(k)), runs: {}, clash: [] };
    const scen = {
      inFree: [{ name: 'Asha Rao Design', country: 'IN', kind: 'freelancer', taxReg: 'no' }, () => { const d = LE.docs.sample('invoice', 'IN'); d.seller.gstin = ''; return d; }],
      inShop: [{ name: 'Kesar Stores', country: 'IN', kind: 'shop', taxReg: 'yes' }, () => { const d = LE.docs.sample('tax-invoice', 'IN'); d.seller.gstin = '29ABCDE1234F1ZW'; d.seller.state = '29'; d.buyer.state = '27'; d.buyer.gstin = '27AAPFU0939F1ZV'; d.placeOfSupply = '27'; return d; }],
      ukAgency: [{ name: 'Northwind Studio', country: 'GB', kind: 'agency', taxReg: 'yes' }, () => LE.docs.sample('invoice', 'GB')]
    };
    for (const id of Object.keys(scen)) {
      P.list().forEach((s) => P.remove(s.id)); P.clear(); P.set(scen[id][0]);
      PS.docs3.open(scen[id][1]());
      const o = {};
      KEYS.forEach((k) => {
        o[k] = PS.docs3.need(k);
        const law = PS.docs3.fallbackNeed(k);
        if (law === 'required' && o[k] !== 'required') out.clash.push(id + ' ' + k);
      });
      out.runs[id] = o;
    }
    P.list().forEach((s) => P.remove(s.id)); P.clear();
    return out;
  }, [...keys]);
  h.assert(!r.missing.length, 'every Documents key has an explicit rule in profile-rules.json: ' + r.missing.join(', '));
  h.assert(!r.clash.length, 'a field Documents requires is never downgraded: ' + r.clash.join(', '));
  const show = (o, k) => o[k] !== 'hidden';
  const a = r.runs.inFree, b = r.runs.inShop, c = r.runs.ukAgency;
  ['placeOfSupply', 'items.code', 'irn', 'taxOptions', 'shipTo'].forEach((k) => h.assert.equal(a[k], 'hidden', 'India unregistered freelancer hides ' + k));
  ['seller.ids', 'buyer.address', 'due', 'payment'].forEach((k) => h.assert.equal(a[k], 'required', 'India unregistered freelancer asks for ' + k));
  ['placeOfSupply', 'items.code', 'buyer.taxId', 'buyer.state', 'seller.state', 'seller.ids', 'due', 'sign'].forEach((k) => h.assert.equal(b[k], 'required', 'GST-registered shop, inter-state: ' + k));
  ['shipTo', 'taxOptions', 'deliveryDate'].forEach((k) => h.assert(show(b, k), 'GST-registered shop shows ' + k));
  ['supplyDate', 'seller.ids', 'due', 'buyer.address'].forEach((k) => h.assert.equal(c[k], 'required', 'UK VAT agency asks for ' + k));
  ['placeOfSupply', 'items.code', 'seller.state', 'buyer.state', 'irn', 'shipTo'].forEach((k) => h.assert.equal(c[k], 'hidden', 'UK VAT agency hides ' + k));
  h.assert(show(c, 'buyer.taxId') && show(c, 'taxOptions'), 'UK VAT agency can add the client VAT number and reverse charge');
  h.assert.noErrors(page);
};

module.exports = cases;
