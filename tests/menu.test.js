'use strict';
/* Menu maker (assets/js/makers/menu.js): prices per locale, marks, paste and CSV import, the table tent fold, folded
   menus, QR codes that read back, text that fits (and warns, continues or reports), branches through Create many,
   and the form's table editor (paste, keyboard reorder, sizes, phone width). Every style × size × case is built by
   makers.test.js. */
const path = require('path');
const fs = require('fs');

async function studio(h, browser, base, vp) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop');
  await h.need(page, ['makers', 'design']);
  await page.waitForFunction(() => window.LEStudio && window.LEStudioMakers && window.LE.makers);
  await page.evaluate(() => LE.makers.ready());
  return page;
}
async function withDecoder(page) {
  await page.addScriptTag({ path: path.join(__dirname, 'lib', 'jsqr.js') });
  await page.evaluate(() => {
    /* Reads every code in a region of a page (x, y, w, h in page px). */
    window.__readQR = async (doc, region, edge) => {
      const c = await LE.makers.renderPage(doc, { maxEdge: edge || 1800 }), k = c.width / doc.width;
      const g = region || [0, 0, doc.width, doc.height];
      const d = c.getContext('2d').getImageData(Math.round(g[0] * k), Math.round(g[1] * k), Math.round(g[2] * k), Math.round(g[3] * k));
      const r = window.jsQR(d.data, d.width, d.height);
      return r ? r.data : null;
    };
  });
}
const cases = {};

cases['prices: each currency is written the local way; variants and words stay right'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const P = LE.makers.menuPrice;
    return {
      gbp: P('12.5', 'gbp', 'auto', false), gbpWhole: P('12', 'gbp', 'auto', true), usd: P('1234.5', 'usd', 'two'),
      eur: P('12.5', 'eur', 'auto', false), eurIn: P('1.250,00', 'eur', 'two'), eurEn: P('12.5', 'eur-en', 'auto', false),
      inr: P('125000', 'inr', 'auto', true), inrSmall: P('350', 'inr', 'auto', true), inrTyped: P('₹ 1,250', 'inr', 'auto', true),
      aed: P('45', 'aed', 'auto', true), sar: P('45.5', 'sar', 'auto', false), jpy: P('1200', 'jpy', 'auto', false), chf: P('1234.5', 'chf', 'two'),
      zar: P('85', 'zar', 'two'), plain: P('3.4', 'plain', 'auto', false), as: P('3.4', 'as'), variants: P('4.5 / 6', 'gbp', 'short'),
      range: P('350–550', 'inr', 'auto', true), words: P('Market price', 'gbp'), comma: P('12,50', 'eur', 'auto', false), short: P('12', 'usd', 'short'),
      currencies: Object.keys(LE.makers.menuCurrencies).length
    };
  });
  h.assert.equal(r.gbp, '£12.50'); h.assert.equal(r.gbpWhole, '£12'); h.assert.equal(r.usd, '$1,234.50');
  h.assert.equal(r.eur, '12,50 €'); h.assert.equal(r.eurIn, '1.250,00 €'); h.assert.equal(r.eurEn, '€12.50');
  h.assert.equal(r.inr, '₹1,25,000', 'Indian grouping'); h.assert.equal(r.inrSmall, '₹350'); h.assert.equal(r.inrTyped, '₹1,250');
  h.assert.equal(r.aed, 'AED 45'); h.assert.equal(r.sar, 'SAR 45.50'); h.assert.equal(r.jpy, '¥1,200'); h.assert.equal(r.chf, 'CHF 1’234.50');
  h.assert.equal(r.zar, 'R 85.00'); h.assert.equal(r.plain, '3.40'); h.assert.equal(r.as, '3.4');
  h.assert.equal(r.variants, '£4.50 / £6'); h.assert.equal(r.range, '₹350 – ₹550'); h.assert.equal(r.words, 'Market price');
  h.assert.equal(r.comma, '12,50 €'); h.assert.equal(r.short, '$12');
  h.assert(r.currencies >= 14, 'currencies ' + r.currencies);
};

cases['paste and CSV import: headers matched, headerless lines and documents read, marks parsed'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.makers.menuImport, T = LE.makers.menuTags;
    const csv = I('Category,Dish,Price,Notes,Diet\nStarters,"Samosa, two",120,"Potato, peas",veg\nStarters,Chicken 65,240,Curry leaves,"non-veg, spicy"\nMains,Dal makhani,280,,veg gf');
    const tsv = I('Item\tPrice\tSection\tTime\nHaircut\t35\tHair\t45 min\nColour\t80\tHair\t2 hr');
    const loose = I('Coffee\nFlat white ..... 3.40\nCortado\t3.10\nCakes\nBrownie   £2.80\nLemon drizzle\t2.60\tvegan\tWith a lemon glaze');
    return {
      csv: csv.rows, csvHeader: csv.header, tsv: tsv.rows, loose: loose.rows, sections: loose.sections,
      tags: [T('Veg, GF, spicy'), T('non veg'), T('very spicy'), T('vegan nuts chef new'), T('egg dairy df'), T('random words')].map((x) => x.join('+')),
      rows: LE.makers.menuRows(csv.rows.map((x) => x)).map((s) => s.name + ':' + s.items.length).join(',')
    };
  });
  h.assert(r.csvHeader, 'header row found');
  h.assert.equal(JSON.stringify(r.csv[0]), JSON.stringify(['Samosa, two', '120', 'Potato, peas', 'Starters', 'veg', '', '']));
  h.assert.equal(r.csv[1][4], 'non-veg, spicy');
  h.assert.equal(r.rows, 'Starters:2,Mains:1');
  h.assert.equal(JSON.stringify(r.tsv[1]), JSON.stringify(['Colour', '80', '', 'Hair', '', '2 hr', '']));
  h.assert.equal(JSON.stringify(r.loose.map((x) => [x[0], x[1], x[3]])), JSON.stringify([['Flat white', '3.40', 'Coffee'], ['Cortado', '3.10', 'Coffee'], ['Brownie', '£2.80', 'Cakes'], ['Lemon drizzle', '2.60', 'Cakes']]));
  h.assert.equal(r.loose[3][4], 'vegan'); h.assert.equal(r.loose[3][2], 'With a lemon glaze');
  h.assert.equal(r.sections, 2);
  h.assert.equal(r.tags.join(' | '), 'veg+gf+spicy | nonveg | hot | vegan+nuts+chef+new | egg+df+dairy | ');
};

cases['table tents: both faces on one sheet, the top face turned, a fold line, and both codes scan'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await withDecoder(page);
  const r = await page.evaluate(async () => {
    const M = LE.makers, v = Object.assign({}, M.get('menu').sample.values); delete v.photos;
    const want = M.menuPayload(v), out = [];
    for (const size of ['tent-a5', 'tent-a6']) for (const style of ['bistro', 'chalk', 'fine', 'tiffin']) for (const back of ['auto', 'same', 'info']) {
      const res = await M.build('menu', Object.assign({}, v, { tentBack: back }), { size, style });
      const p = res.pages[0], H = p.height, W = p.width;
      const top = p.layers.filter((l) => l.type === 'text' && l.y + l.h <= H / 2 + 1), bottom = p.layers.filter((l) => l.type === 'text' && l.y >= H / 2 - 1);
      out.push({ key: size + '/' + style + '/' + back, pages: res.pages.length, fold: p.layers.some((l) => /Fold/.test(l.name) && l.type === 'group'),
        turned: top.length > 0 && top.every((l) => l.rotation === 180), upright: bottom.length > 0 && bottom.every((l) => !l.rotation),
        print: p.print && p.print.paper, probs: M.check(p).filter((x) => x.kind !== 'font').map((x) => x.kind + ':' + x.layer).slice(0, 3).join(','),
        qrTop: style === 'bistro' ? await window.__readQR(p, [0, 0, W, H / 2]) === want : true,
        qrBottom: style === 'bistro' ? await window.__readQR(p, [0, H / 2, W, H / 2]) === want : true,
        codes: p.layers.filter((l) => /^qr(-\d+)?$/.test(l.id)).length });
    }
    return out;
  });
  r.forEach((x) => {
    h.assert.equal(x.pages, 1, x.key + ' one sheet');
    h.assert(x.fold, x.key + ' fold line');
    h.assert(x.turned && x.upright, x.key + ' top face turned 180°, bottom face upright');
    h.assert(!x.probs, x.key + ' ' + x.probs);
    h.assert(x.qrTop && x.qrBottom, x.key + ' both faces scan');
    h.assert(x.codes === 2 || (/info$/.test(x.key) && x.codes >= 1), x.key + ' codes ' + x.codes);
  });
  h.assert.equal(r[0].print, 'a4', 'A5 tent prints on A4');
  h.assert.equal(r[r.length - 1].print, 'a5', 'A6 tent prints on A5');
};

cases['folded menus: outside and inside sheets with fold lines; every format’s code reads back'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await withDecoder(page);
  const r = await page.evaluate(async () => {
    const M = LE.makers, v = Object.assign({}, M.get('menu').sample.values); delete v.photos;
    const want = M.menuPayload(v), out = {};
    for (const size of ['bifold', 'trifold']) {
      const res = await M.build('menu', v, { size, style: 'grandhotel' });
      const folds = res.pages.map((p) => { const g = p.layers.find((l) => l.name === 'Fold lines'); return g ? 1 : 0; });
      out[size] = { pages: res.pages.length, folds: folds.join(''), w: res.pages[0].width, h: res.pages[0].height, print: res.pages[0].print.paper,
        qr: await window.__readQR(res.pages[0]) === want, cover: res.pages[0].layers.some((l) => l.name === 'Business name'),
        inside: res.pages[1].layers.filter((l) => /^Item · /.test(l.name)).length };
    }
    out.reads = {};
    for (const size of ['a4', 'letter', 'a3', 'dl', 'board-wide', 'board-tall', 'post', 'story']) {
      const res = await M.build('menu', v, { size, style: size === 'post' ? 'noir' : 'bistro' });
      out.reads[size] = await window.__readQR(res.pages[0]) === want;
    }
    const none = await M.build('menu', Object.assign({}, v, { orderUrl: '' }), { size: 'a4' });
    out.noCode = none.pages[0].layers.every((l) => !/^qr/.test(l.id));
    const sticker = await M.build('menu', Object.assign({}, v, { qrlook: 'order' }), { size: 'a4' });
    out.sticker = await window.__readQR(sticker.pages[0]) === want;
    out.payload = want;
    const a3 = M.get('menu').sizes.find((s) => s.id === 'a3');
    out.a3 = a3.w + 'x' + a3.h + '@' + a3.print.dpi;
    return out;
  });
  ['bifold', 'trifold'].forEach((s) => {
    h.assert.equal(r[s].pages, 2, s + ' outside and inside');
    h.assert.equal(r[s].folds, '11', s + ' fold lines on both sheets');
    h.assert.equal(r[s].w + 'x' + r[s].h + ' ' + r[s].print, '3508x2480 a4-landscape');
    h.assert(r[s].qr && r[s].cover, s + ' cover and code');
    h.assert.equal(r[s].inside, 14, s + ' every item inside');
  });
  Object.keys(r.reads).forEach((k) => h.assert(r.reads[k], k + ' code reads back'));
  h.assert(r.noCode, 'no link, no code');
  h.assert(r.sticker, 'the "Order here" sticker scans');
  h.assert.equal(r.payload, 'https://harbourlane.example/order');
  h.assert.equal(r.a3, '2806x3969@240', 'A3 at 240 dpi stays under the 4096 px edge');
};

cases['text fits: shrinks per panel, warns before it is too small, continues on more pages, and tents report what is left out'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const M = LE.makers, items = [];
    for (let i = 0; i < 40; i++) items.push(['Dish number ' + (i + 1), String(8 + i % 9) + '.50', 'Slow-cooked with seasonal vegetables, herbs from the garden and a little lemon', 'Section ' + (1 + Math.floor(i / 8)), i % 3 ? 'veg' : 'spicy', '', '']);
    const base = { business: 'Long Menu Kitchen', items, currency: 'usd' };
    const mid = await M.build('menu', Object.assign({}, base, { items: items.slice(0, 30) }), { size: 'a4', style: 'bistro' });
    const long = await M.build('menu', base, { size: 'dl', style: 'bistro' });
    const tent = await M.build('menu', base, { size: 'tent-a6', style: 'bistro' });
    const few = await M.build('menu', Object.assign({}, base, { items: items.slice(0, 4) }), { size: 'a4', style: 'fine' });
    const sz = (res) => Math.min(...res.pages[0].layers.filter((l) => /^Description/.test(l.name)).map((l) => l.size));
    const probs = [mid, long, tent, few].map((res) => res.pages.map((p) => M.check(p).filter((x) => x.kind !== 'font').length).reduce((a, b) => a + b, 0));
    return {
      midPages: mid.pages.length, midWarn: mid.warnings.map((w) => w.message).join(' | '), midDesc: sz(mid) / 300 * 72,
      longPages: long.pages.length, longWarn: long.warnings.filter((w) => w.kind === 'input' && w.layer === 'items').map((w) => w.message).join(' | '),
      longItems: long.pages.reduce((a, p) => a + p.layers.filter((l) => /^Item · /.test(l.name)).length, 0),
      tentWarn: tent.warnings.map((w) => w.message).join(' | '), fewDesc: sz(few) / 300 * 72, probs
    };
  });
  h.assert.equal(r.midPages, 1, '30 items fit an A4 page');
  h.assert(r.midDesc >= 5.5, 'descriptions stay at least 5.5 pt: ' + r.midDesc.toFixed(1));
  h.assert(r.longPages > 1 && /continues on/.test(r.longWarn), 'a long DL menu continues: ' + r.longPages + ' ' + r.longWarn);
  h.assert.equal(r.longItems, 40, 'every item is on one of the pages');
  h.assert(/do not fit|does not fit/.test(r.tentWarn), 'a tent says what is left out: ' + r.tentWarn);
  h.assert(r.fewDesc > r.midDesc, 'a short menu gets larger text');
  h.assert(r.probs.every((n) => n === 0), 'no overflow or contrast problems ' + r.probs.join(','));
};

cases['branches: Create many fields and the example list match, and a row fills each branch'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.waitForFunction(() => window.LE.varBoot).catch(() => {});
  await page.evaluate(() => LE.varBoot && LE.varBoot.ready());
  const csv = fs.readFileSync(path.join(h.ROOT, 'assets', 'samples', 'menu-list.csv'), 'utf8');
  const r = await page.evaluate(async (csv) => {
    const V = LE.variables, M = LE.makers, v = Object.assign({}, M.get('menu').sample.values, { branch: 'Harbour Lane' }); delete v.photos;
    const built = await M.build('menu', v, { size: 'a4', style: 'bistro' }), tpl = built.pages[0];
    const defs = V.definitions({ pages: [tpl] });
    const tbl = V.parseCSV(csv), mapping = V.automap(tbl.columns, defs), rv = V.rowsToValues(tbl, mapping, defs, {});
    const f = V.fillDoc(tpl, rv.rows[4].values), doc = f.doc || f.page || f;
    const text = (doc.layers || []).filter((l) => l.type === 'text').map((l) => l.text).join('\n');
    return { keys: defs.map((d) => d.key).sort().join(','), same: M.kit.csv(M.lists.menu) === csv, rows: tbl.rows.length, bad: rv.rows.filter((x) => x.problems.length).length,
      filled: text.indexOf('Cardiff Bay') >= 0 && text.indexOf('4 Mermaid Quay') >= 0 && text.indexOf('BayGuest') >= 0 && text.indexOf('Wi-Fi') >= 0, overflow: (f.problems || []).filter((p) => p.kind === 'overflow').length };
  }, csv);
  h.assert.equal(r.keys, 'address,branch,order,phone,wifi');
  h.assert(r.same, 'assets/samples/menu-list.csv is the list the form loads');
  h.assert.equal(r.rows, 12); h.assert.equal(r.bad, 0);
  h.assert(r.filled, 'a row fills the branch, address and Wi-Fi (keeping the words around it)');
  h.assert.equal(r.overflow, 0);
};

cases['form: the table editor pastes rows, reorders from the keyboard, sizes are grouped, and it fits a phone'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => LEStudioMakers.open('menu'));
  await page.waitForSelector('.mkm .mkm-sec', { timeout: 30000 });
  const first = await page.evaluate(() => ({
    secs: document.querySelectorAll('.mkm-sec').length, items: document.querySelectorAll('.mkm-item').length,
    hidden: getComputedStyle(document.querySelector('.mk-field[data-key="items"] .mk-table')).display === 'none',
    sizes: [...document.querySelectorAll('.mk-size-select option')].length, groups: [...document.querySelectorAll('.mk-size-select optgroup')].map((g) => g.label).join(','),
    help: ['menu-editor', 'menu-paste', 'menu-import', 'menu-add-section', 'menu-currency', 'maker-size'].every((id) => document.querySelector('[data-le-help="' + id + '"]'))
  }));
  h.assert.equal(first.secs, 4); h.assert.equal(first.items, 14);
  h.assert(first.hidden, 'the plain table field steps aside');
  h.assert.equal(first.sizes, 12); h.assert.equal(first.groups, 'Print,Folded,Table tent,Screens,Social');
  h.assert(first.help, 'help ids on the editor and options');
  /* Keyboard reorder: the second coffee moves above the first. */
  await page.focus('.mkm-sec:first-child .mkm-item:nth-child(2) .mkm-handle');
  await page.keyboard.press('Alt+ArrowUp');
  await page.waitForTimeout(300);
  let names = await page.evaluate(() => LEStudioMakers.form().values.items.slice(0, 2).map((r) => r[0]).join(','));
  h.assert.equal(names, 'Cortado,Flat white', 'Alt+↑ moved the item');
  /* Paste rows: a new section is added. */
  await page.click('.mkm-bar [data-le-help="menu-paste"]');
  await page.fill('#mkm-paste-ta', 'Cocktails\nNegroni ..... 11\nSpritz\t9.5');
  await page.click('.mkm-append');
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => ({ rows: LEStudioMakers.form().values.items.length, last: LEStudioMakers.form().values.items.slice(-1)[0].join('|'), secs: document.querySelectorAll('.mkm-sec').length, note: document.querySelector('.mkm-note').textContent }));
  h.assert.equal(after.rows, 16); h.assert.equal(after.secs, 5);
  h.assert.equal(after.last, 'Spritz|9.5||Cocktails|||');
  h.assert(/2 rows read/.test(after.note), after.note);
  /* Drag with the pointer: the last coffee onto the top of the coffee list. */
  await page.locator('.mkm-sec:first-child .mkm-item:nth-child(1)').scrollIntoViewIfNeeded();
  const from = await page.locator('.mkm-sec:first-child .mkm-item:nth-child(4) .mkm-handle').boundingBox();
  const to = await page.locator('.mkm-sec:first-child .mkm-item:nth-child(1)').boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + 30, to.y + 4, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  names = await page.evaluate(() => LEStudioMakers.form().values.items.slice(0, 2).map((r) => r[0]).join(','));
  h.assert.equal(names, 'Matcha latte,Cortado', 'dragged to the top');
  /* Make it: the values in doc.maker are the editor's rows. */
  await page.evaluate(() => LEStudioMakers.make());
  await page.waitForFunction(() => !LEStudioMakers.form() && LEStudio.scene.toJSON().maker);
  const d = await h.doc(page);
  h.assert(d.maker.id === 'menu' && LE_rows(d), 'made');
  function LE_rows(doc) { return Array.isArray(doc.maker.values.items) && doc.maker.values.items.join('\n').indexOf('Spritz') >= 0; }
  h.assert.noErrors(page);
  /* Phone widths: no sideways scroll in the form. */
  for (const vp of ['phone', 'small']) {
    const p2 = await h.open(browser, base, '/studio/', vp);
    await h.need(p2, ['makers', 'design']);
    await p2.waitForFunction(() => window.LEStudioMakers && window.LE.makers);
    await p2.evaluate(() => LE.makers.ready().then(() => LEStudioMakers.open('menu')));
    await p2.waitForSelector('.mkm .mkm-item', { timeout: 30000 });
    const o = await p2.evaluate(() => { const b = document.querySelector('.mk-form'); return { sw: b.scrollWidth, cw: b.clientWidth, doc: document.documentElement.scrollWidth, win: innerWidth }; });
    h.assert(o.sw <= o.cw + 1 && o.doc <= o.win + 1, vp + ': no sideways scroll ' + JSON.stringify(o));
    await p2.close();
  }
};

module.exports = cases;
