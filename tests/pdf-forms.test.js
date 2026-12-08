/* PDF Studio form builder (roadmap item 24): LE.pdfForms (le-pdf-forms.js), the Build tab of the Forms panel
   (le-pdf-forms-studio.js) and the fillable worksheets (le-pdf-worksheets.js). Fixtures are made in the page with
   pdf-lib: a "printed form" with label lines, boxes, a table, underscores and a tick box. FORMS_SHOTS=dir saves screenshots. */
'use strict';
const path = require('path');
const SHOTS = process.env.FORMS_SHOTS || '';

async function studio(h, browser, base, vp, opts) {
  const page = await h.open(browser, base, '/pdf-studio/', vp || 'desktop', opts);
  await h.need(page, ['forms', 'worksheets']);
  await page.waitForFunction(() => window.LE && LE.pdfForms && LE.pdfWorksheets && window.PS && PS.formBuilder);
  await page.evaluate(async () => {
    await LE.pdf.ready();
    /* A printed form with no fields: what the builder and auto-detect start from. */
    window.__printed = async () => {
      const P = PDFLib, doc = await P.PDFDocument.create(), pg = doc.addPage([595.28, 841.89]);
      const f = await doc.embedFont(P.StandardFonts.Helvetica), H = 841.89, ink = P.rgb(0.1, 0.1, 0.1);
      const t = (s, x, y, size) => pg.drawText(s, { x, y: H - y, size: size || 11, font: f, color: ink });
      const line = (x1, y, x2) => pg.drawLine({ start: { x: x1, y: H - y }, end: { x: x2, y: H - y }, thickness: 0.8, color: ink });
      const vline = (x, y1, y2) => pg.drawLine({ start: { x, y: H - y1 }, end: { x, y: H - y2 }, thickness: 0.8, color: ink });
      t('Club membership form', 50, 60, 18);
      t('Full name', 50, 110); line(120, 112, 400);                                   /* a label and a blank line */
      t('Email:', 50, 150);                                                           /* a label with room after it */
      t('Date of birth: ______________', 50, 190);                                    /* underscores */
      pg.drawRectangle({ x: 50, y: H - 290, width: 300, height: 70, borderColor: ink, borderWidth: 0.8 });   /* an empty box */
      t('Comments', 50, 212, 9);
      pg.drawRectangle({ x: 50, y: H - 335, width: 12, height: 12, borderColor: ink, borderWidth: 0.8 });    /* a tick box */
      t('I agree to the club rules', 70, 333);
      /* a table: header row with text, two empty rows */
      const tx = [50, 200, 350, 500], ty = [380, 404, 430, 456];
      ty.forEach((y) => line(50, y, 500));
      tx.forEach((x) => vline(x, 380, 456));
      t('Event', 56, 397, 10); t('Date', 206, 397, 10); t('Place', 356, 397, 10);
      return doc.save();
    };
    window.__kind = (f) => { const P = PDFLib; return f instanceof P.PDFTextField ? 'TextField' : f instanceof P.PDFCheckBox ? 'CheckBox' : f instanceof P.PDFRadioGroup ? 'RadioGroup' : f instanceof P.PDFDropdown ? 'Dropdown' : f instanceof P.PDFOptionList ? 'OptionList' : f instanceof P.PDFSignature ? 'Signature' : f instanceof P.PDFButton ? 'Button' : '?'; };
    window.__pdfjs = async (bytes) => pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
    window.__open = async (bytes, name) => { const n = await PS.addFiles([new File([bytes], name || 'form.pdf', { type: 'application/pdf' })]); await new Promise((r) => setTimeout(r, 300)); return n; };
    window.__all = () => [
      { type: 'text', page: 0, name: 'Full name', rect: { x: 120, y: 94, w: 280, h: 18 }, value: 'Zoë Ålund', required: true, tooltip: 'Your full name' },
      { type: 'text', page: 0, name: 'Postcode', rect: { x: 120, y: 470, w: 120, h: 22 }, comb: true, maxLength: 6, value: 'BS14QA', style: 'outline' },
      { type: 'text', page: 0, name: 'Comments', rect: { x: 52, y: 222, w: 296, h: 66 }, multiline: true, fontSize: 10, align: 'left' },
      { type: 'date', page: 0, name: 'Date of birth', rect: { x: 140, y: 176, w: 110, h: 18 }, format: 'DD/MM/YYYY', value: '23/04/1990' },
      { type: 'checkbox', page: 0, name: 'Agree', rect: { x: 50, y: 323, w: 12, h: 12 }, value: true },
      { type: 'radio', page: 0, name: 'Plan', rect: { x: 50, y: 520, w: 150, h: 16 }, options: ['Monthly', 'Yearly', 'Lifetime'], value: 'Yearly' },
      { type: 'dropdown', page: 0, name: 'Level', rect: { x: 220, y: 520, w: 120, h: 18 }, options: ['Beginner', 'Club', 'Pro'], value: 'Club' },
      { type: 'list', page: 0, name: 'Days', rect: { x: 360, y: 520, w: 120, h: 54 }, options: ['Mon', 'Wed', 'Fri'], multi: true, value: ['Wed', 'Fri'] },
      { type: 'signature', page: 0, name: 'Signature', rect: { x: 50, y: 600, w: 200, h: 40 } },
      { type: 'button', page: 0, name: 'Clear', rect: { x: 300, y: 610, w: 80, h: 22 }, action: 'reset' },
      { type: 'button', page: 0, name: 'Print', rect: { x: 390, y: 610, w: 80, h: 22 }, action: 'print' }
    ];
  });
  return page;
}
async function shot(page, name) { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); }

module.exports = {
  'engine: every field type is a real AcroForm field that pdf-lib and pdf.js read with the right type and value': async ({ browser, base, h }) => {
    const page = await studio(h, browser, base);
    const r = await page.evaluate(async () => {
      const out = await LE.pdfForms.writeFields(await __printed(), __all());
      const doc = await PDFLib.PDFDocument.load(out);
      const lib = {};
      doc.getForm().getFields().forEach((f) => {
        const k = __kind(f);
        lib[f.getName()] = { k, v: f.getText ? f.getText() : f.isChecked ? f.isChecked() : f.getSelected ? f.getSelected() : null, req: f.isRequired(), ro: f.isReadOnly(),
          comb: f.isCombed ? f.isCombed() : null, multi: f.isMultiline ? f.isMultiline() : null, max: f.getMaxLength ? f.getMaxLength() : null };
      });
      const pdf = await __pdfjs(out);
      const objs = await pdf.getFieldObjects();
      const js = {};
      Object.keys(objs).forEach((n) => { const o = objs[n].find((x) => x.type) || objs[n][0]; js[n] = { type: o.type, value: o.value, editable: o.editable }; });
      const anns = (await (await pdf.getPage(1)).getAnnotations()).filter((a) => a.subtype === 'Widget').map((a) => ({ n: a.fieldName, ft: a.fieldType, check: !!a.checkBox, radio: !!a.radioButton, push: !!a.pushButton, combo: !!a.combo, tip: a.alternativeText || '', ap: !!a.hasAppearance }));
      const pkg = await LE.pdfForms.readFields(out);
      return { lib, js, anns, warnings: out.report.warnings, read: pkg.fields.map((f) => [f.type, f.name, f.rect.x, f.rect.y, f.rect.w, f.rect.h]) };
    });
    h.assert.equal(r.warnings.length, 0, 'no warnings: ' + r.warnings.join(' | '));
    const L = r.lib;
    h.assert.equal(L['Full name'].k, 'TextField'); h.assert.equal(L['Full name'].v, 'Zoë Ålund'); h.assert(L['Full name'].req, 'required kept');
    h.assert.equal(L.Postcode.comb, true, 'comb'); h.assert.equal(L.Postcode.max, 6, 'max length'); h.assert.equal(L.Postcode.v, 'BS14QA');
    h.assert.equal(L.Comments.multi, true, 'multiline');
    h.assert.equal(L['Date of birth'].k, 'TextField'); h.assert.equal(L['Date of birth'].v, '23/04/1990');
    h.assert.equal(L.Agree.k, 'CheckBox'); h.assert.equal(L.Agree.v, true);
    h.assert.equal(L.Plan.k, 'RadioGroup'); h.assert.equal(L.Plan.v, 'Yearly');
    h.assert.equal(L.Level.k, 'Dropdown'); h.assert.equal(JSON.stringify(L.Level.v), '["Club"]');
    h.assert.equal(L.Days.k, 'OptionList'); h.assert.equal(JSON.stringify(L.Days.v), '["Wed","Fri"]');
    h.assert.equal(L.Signature.k, 'Signature');
    h.assert.equal(L.Clear.k, 'Button'); h.assert.equal(L.Print.k, 'Button');
    /* pdf.js sees the same fields with the same kinds and values */
    h.assert.equal(r.js['Full name'].type, 'text'); h.assert.equal(r.js['Full name'].value, 'Zoë Ålund');
    h.assert.equal(r.js.Agree.type, 'checkbox'); h.assert.equal(r.js.Plan.type, 'radiobutton'); h.assert.equal(r.js.Plan.value, 'Yearly');
    h.assert.equal(r.js.Level.type, 'combobox'); h.assert.equal(r.js.Level.value, 'Club');
    h.assert.equal(r.js.Days.type, 'listbox');
    const ann = (n) => r.anns.filter((a) => a.n === n);
    h.assert.equal(ann('Full name')[0].ft, 'Tx'); h.assert.equal(ann('Full name')[0].tip, 'Your full name', 'tooltip');
    h.assert.equal(ann('Date of birth')[0].tip, 'Date of birth (DD/MM/YYYY)', 'date format in the tooltip');
    h.assert(ann('Agree')[0].check, 'checkbox flag'); h.assert.equal(ann('Plan').length, 3, 'three bubbles'); h.assert(ann('Plan').every((a) => a.radio), 'radio flags');
    h.assert(ann('Level')[0].combo, 'combo'); h.assert.equal(ann('Signature')[0].ft, 'Sig'); h.assert(ann('Clear')[0].push, 'push button');
    h.assert(r.anns.every((a) => a.ap), 'every widget has an appearance stream');
    /* read back for editing: same types (date stays a date) and the boxes where they were drawn */
    const rd = Object.fromEntries(r.read.map((x) => [x[1], x]));
    h.assert.equal(rd['Date of birth'][0], 'date'); h.assert.equal(rd['Full name'].slice(2).join(','), '120,94,280,18'); h.assert.equal(rd.Signature[0], 'signature');
    h.assert.noErrors(page);
  },

  'engine: radio groups are exclusive, and so are their bubbles on the page in Fill in': async ({ browser, base, h }) => {
    const page = await studio(h, browser, base);
    const r = await page.evaluate(async () => {
      const out = await LE.pdfForms.writeFields(await __printed(), __all());
      const filled = await LE.pdfForms.fill(out, { Plan: 'Lifetime' });
      const doc = await PDFLib.PDFDocument.load(filled);
      const rg = doc.getForm().getRadioGroup('Plan');
      const states = rg.acroField.getWidgets().map((w) => String(w.getAppearanceState()));
      const pdf = await __pdfjs(filled);
      const anns = (await (await pdf.getPage(1)).getAnnotations()).filter((a) => a.fieldName === 'Plan');
      await __open(out, 'plan.pdf');
      PS.openPanel('forms');
      await new Promise((res) => setTimeout(res, 500));
      const radios = () => [...document.querySelectorAll('.pv-radio')].map((n) => n.getAttribute('aria-checked'));
      const before = radios();
      document.querySelectorAll('.pv-radio')[0].click();
      const afterA = radios();
      document.querySelectorAll('.pv-radio')[2].click();
      const afterC = radios();
      const built = await PS.buildPdf({});
      const back = (await PDFLib.PDFDocument.load(built)).getForm().getRadioGroup('Plan').getSelected();
      return { sel: rg.getSelected(), states, js: anns.map((a) => [a.buttonValue, a.fieldValue]), before, afterA, afterC, back, opts: rg.getOptions() };
    });
    h.assert.equal(r.sel, 'Lifetime');
    h.assert.equal(r.states.filter((s) => s !== '/Off').length, 1, 'exactly one bubble on: ' + r.states.join(','));
    h.assert.equal(r.js.length, 3); h.assert(r.js.every((x) => x[1] === 'Lifetime'), 'pdf.js: one group value');
    h.assert.equal(r.opts.join(','), 'Monthly,Yearly,Lifetime');
    h.assert.equal(r.before.join(','), 'false,true,false', 'the default choice shows');
    h.assert.equal(r.afterA.join(','), 'true,false,false');
    h.assert.equal(r.afterC.join(','), 'false,false,true');
    h.assert.equal(r.back, 'Lifetime', 'the choice made on the page is saved');
    h.assert.noErrors(page);
  },

  'engine: tab order is saved in the page and the form, and read back in that order': async ({ browser, base, h }) => {
    const page = await studio(h, browser, base);
    const r = await page.evaluate(async () => {
      const list = [
        { type: 'text', page: 0, name: 'C third on the page', rect: { x: 50, y: 500, w: 100, h: 18 } },
        { type: 'text', page: 0, name: 'A top', rect: { x: 50, y: 100, w: 100, h: 18 } },
        { type: 'checkbox', page: 0, name: 'B middle', rect: { x: 50, y: 300, w: 12, h: 12 } }
      ];
      const out = await LE.pdfForms.writeFields(await __printed(), list);
      const doc = await PDFLib.PDFDocument.load(out);
      const pg = doc.getPage(0), annots = pg.node.Annots();
      const order = [];
      for (let i = 0; i < annots.size(); i++) { const a = doc.context.lookup(annots.get(i)); const par = a.lookup(PDFLib.PDFName.of('Parent')); const t = a.get(PDFLib.PDFName.of('T')) || (par && par.get(PDFLib.PDFName.of('T'))); order.push(t ? t.decodeText() : '?'); }
      const fieldsOrder = doc.getForm().getFields().map((f) => f.getName());
      const pdf = await __pdfjs(out);
      const js = (await (await pdf.getPage(1)).getAnnotations()).map((a) => a.fieldName);
      const back = (await LE.pdfForms.readFields(out)).fields.map((f) => f.name);
      /* the builder: reorder in the studio, then the saved file follows */
      await __open(out, 'tabs.pdf');
      await PS.formBuilder.enter();
      const ids = PS.formBuilder.pageFields(0).map((f) => f.id);
      PS.formBuilder.reorder(0, [ids[2], ids[0], ids[1]]);
      await new Promise((res) => setTimeout(res, 120));
      const shown = [...document.querySelectorAll('.pfb-box .pfb-n')].map((n) => n.textContent).join(',');
      const built = await PS.buildPdf({});
      const p2 = await __pdfjs(built);
      const js2 = (await (await p2.getPage(1)).getAnnotations()).map((a) => a.fieldName);
      return { order, fieldsOrder, js, back, js2, shown, tabs: pg.node.get(PDFLib.PDFName.of('Tabs')) ? 'set' : 'none' };
    });
    const want = 'C third on the page,A top,B middle';
    h.assert.equal(r.order.join(','), want, '/Annots order');
    h.assert.equal(r.fieldsOrder.join(','), want, '/Fields order');
    h.assert.equal(r.js.join(','), want, 'pdf.js sees the same order');
    h.assert.equal(r.back.join(','), want, 'read back in tab order');
    h.assert.equal(r.tabs, 'none', 'no /Tabs override, so viewers follow /Annots');
    h.assert.equal(r.shown, '1,2,3', 'a number on every field');
    h.assert.equal(r.js2.join(','), 'B middle,C third on the page,A top', 'the order changed in the builder is saved');
    h.assert.noErrors(page);
  },

  'engine: flatten removes the fields but keeps what they show': async ({ browser, base, h }) => {
    const page = await studio(h, browser, base);
    const r = await page.evaluate(async () => {
      const list = [
        { type: 'text', page: 0, name: 'Big', rect: { x: 60, y: 600, w: 300, h: 40 }, value: 'HELLO FLAT', fontSize: 24, style: 'clear' },
        { type: 'checkbox', page: 0, name: 'Tick', rect: { x: 400, y: 600, w: 30, h: 30 }, value: true, style: 'outline' },
        { type: 'button', page: 0, name: 'Clear', rect: { x: 60, y: 700, w: 80, h: 22 }, action: 'reset' }
      ];
      const out = await LE.pdfForms.writeFields(await __printed(), list);
      const flat = await LE.pdfForms.flatten(out);
      const doc = await PDFLib.PDFDocument.load(flat);
      const acro = !!doc.catalog.get(PDFLib.PDFName.of('AcroForm'));
      const annots = doc.getPage(0).node.Annots();
      const pdf = await __pdfjs(flat);
      const p = await pdf.getPage(1);
      const text = (await p.getTextContent()).items.map((i) => i.str).join(' ');
      const vp = p.getViewport({ scale: 1 });
      const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      await p.render({ canvasContext: g, viewport: vp }).promise;
      const ink = (x, y, w, hh) => { const d = g.getImageData(x, y, w, hh).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128) n++; return n; };
      return { fields: doc.getForm().getFields().length, acro, widgets: annots ? annots.size() : 0, text, inkText: ink(60, 600, 300, 40), inkTick: ink(400, 600, 30, 30), inkButton: ink(60, 700, 80, 22) };
    });
    h.assert.equal(r.fields, 0, 'no fields after flattening');
    h.assert(!r.acro, 'no AcroForm left');
    h.assert.equal(r.widgets, 0, 'no widget annotations left');
    h.assert(/HELLO FLAT/.test(r.text), 'the answer is page text now: ' + r.text.slice(0, 120));
    h.assert(r.inkText > 150, 'the answer is drawn: ' + r.inkText);
    h.assert(r.inkTick > 20, 'the tick is drawn: ' + r.inkTick);
    h.assert.equal(r.inkButton, 0, 'buttons are dropped, not drawn');
    h.assert.noErrors(page);
  },

  'engine: no JavaScript in any output, and buttons use only Reset and Print actions': async ({ browser, base, h }) => {
    const page = await studio(h, browser, base);
    const r = await page.evaluate(async () => {
      const out = await LE.pdfForms.writeFields(await __printed(), __all());
      const audits = [await LE.pdfForms.scriptFree(out), await LE.pdfForms.scriptFree(await LE.pdfForms.flatten(out))];
      for (const d of LE.pdfWorksheets.designs) audits.push(await LE.pdfForms.scriptFree(await LE.pdfWorksheets.make(d.id, {})));
      const doc = await PDFLib.PDFDocument.load(out);
      const acts = ['Clear', 'Print'].map((n) => { const w = doc.getForm().getButton(n).acroField.getWidgets()[0]; const a = w.dict.lookup(PDFLib.PDFName.of('A')); return String(a.get(PDFLib.PDFName.of('S'))) + ' ' + String(a.get(PDFLib.PDFName.of('N')) || ''); });
      /* a plain byte scan of an uncompressed save as well */
      const raw = new TextDecoder('latin1').decode(await doc.save({ useObjectStreams: false }));
      return { ok: audits.map((a) => a.ok), found: [].concat(...audits.map((a) => a.found)), acts, rawJs: /\/(JavaScript|JS)\b|\/AA\b|\/OpenAction\b/.test(raw) };
    });
    h.assert(r.ok.every(Boolean), 'script found: ' + r.found.join(', '));
    h.assert.equal(r.ok.length, 10, 'form, flat copy and eight worksheets checked');
    h.assert(!r.rawJs, 'no script keys in the raw file');
    h.assert.equal(r.acts[0].trim(), '/ResetForm'); h.assert.equal(r.acts[1], '/Named /Print');
    h.assert.noErrors(page);
  },

  'engine: answers go out and come back as FDF, XFDF and CSV': async ({ browser, base, h }) => {
    const page = await studio(h, browser, base);
    const r = await page.evaluate(async () => {
      const out = await LE.pdfForms.writeFields(await __printed(), __all());
      const vals = await LE.pdfForms.values(out);
      const F = LE.pdfForms;
      const fdf = F.fromFDF(F.toFDF(vals)), xfdf = F.fromXFDF(F.toXFDF(vals, 'x.pdf')), csv = F.fromCSV(F.toCSV(vals));
      /* fill a copy from the imported XFDF and read it back */
      const again = await F.fill(out, Object.assign({}, xfdf, { 'Full name': 'Ada “Byron” Łovelace', Agree: 'Off' }));
      const v2 = await F.values(again);
      let dtd = '';
      try { F.fromXFDF('<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "b">]><xfdf/>'); } catch (e) { dtd = e.message; }
      return { vals, fdf, xfdf, csv, v2, dtd };
    });
    h.assert.equal(r.fdf['Full name'], 'Zoë Ålund', 'FDF keeps non-ASCII text');
    h.assert.equal(r.fdf.Agree, true); h.assert.equal(r.fdf.Plan, 'Yearly'); h.assert.equal(JSON.stringify(r.fdf.Days), '["Wed","Fri"]');
    h.assert.equal(r.xfdf['Full name'], 'Zoë Ålund'); h.assert.equal(r.xfdf.Level, 'Club'); h.assert.equal(r.xfdf.Agree, 'Yes');
    h.assert.equal(r.csv['Date of birth'], '23/04/1990'); h.assert.equal(r.csv.Days, 'Wed; Fri');
    h.assert.equal(r.v2['Full name'], 'Ada “Byron” Łovelace'); h.assert.equal(r.v2.Agree, false); h.assert.equal(r.v2.Level, 'Club');
    h.assert(/document type/.test(r.dtd), 'XFDF with a DOCTYPE is refused');
    h.assert.noErrors(page);
  },

  'engine: Create many fills one PDF per CSV row': async ({ browser, base, h }) => {
    const page = await studio(h, browser, base);
    await h.need(page, ['bulk']);
    const r = await page.evaluate(async () => {
      const out = await LE.pdfForms.writeFields(await __printed(), __all());
      const csv = 'Full name,Agree,Plan,Level\r\nAda Lovelace,yes,Monthly,Pro\r\nGrace Hopper,no,Yearly,Club\r\n"Wu, Chien-Shiung",yes,Lifetime,Beginner\r\n';
      const res = await LE.pdfForms.bulkFill(out, csv, { flatten: false });
      const back = [];
      for (const f of res.files) { const v = await LE.pdfForms.values(f.bytes); back.push([v['Full name'], v.Agree, v.Plan, v.Level]); }
      return { n: res.files.length, names: res.files.map((f) => f.name), back };
    });
    h.assert.equal(r.n, 3, 'three rows, three files');
    h.assert.equal(new Set(r.names).size, 3, 'distinct file names');
    h.assert.equal(JSON.stringify(r.back[0]), '["Ada Lovelace",true,"Monthly","Pro"]');
    h.assert.equal(JSON.stringify(r.back[1]), '["Grace Hopper",false,"Yearly","Club"]');
    h.assert.equal(r.back[2][0], 'Wu, Chien-Shiung');
    h.assert.noErrors(page);
  },

  'auto-detect: suggests fields from a line, a label, underscores, a box, a tick box and empty table cells': async ({ browser, base, h }) => {
    const page = await studio(h, browser, base);
    const r = await page.evaluate(async () => {
      const pdf = await __pdfjs(await __printed());
      const s = await LE.pdfForms.detect(pdf, 0);
      return s.map((x) => ({ type: x.type, source: x.source, name: x.name, x: Math.round(x.rect.x), y: Math.round(x.rect.y), w: Math.round(x.rect.w), h: Math.round(x.rect.h) }));
    });
    const by = (src) => r.filter((x) => x.source === src);
    const named = (n) => r.find((x) => x.name === n);
    h.assert(named('Full name') && named('Full name').source === 'line', 'the blank line after "Full name": ' + JSON.stringify(r));
    h.assert(named('Full name').x >= 118 && named('Full name').w > 250, 'over the line');
    h.assert(named('Email') && named('Email').source === 'label', 'room after "Email:"');
    const dob = named('Date of birth');
    h.assert(dob && dob.source === 'underscore' && dob.type === 'date', 'underscores after "Date of birth" as a date: ' + JSON.stringify(dob));
    const box = r.find((x) => x.source === 'box' && x.w > 250);
    h.assert(box && box.name === 'Comments', 'the empty box, named from the label above: ' + JSON.stringify(box));
    const tick = r.find((x) => x.type === 'checkbox');
    h.assert(tick && /agree/i.test(tick.name), 'the tick box, named from its text: ' + JSON.stringify(tick));
    const cells = by('cell');
    h.assert.equal(cells.length, 6, 'two empty rows of three cells (the header row has text): ' + JSON.stringify(cells));
    h.assert(!r.some((x) => x.y < 80), 'the title is not a field');
    h.assert.noErrors(page);
  },

  'studio: draw a field, set its properties, Done makes the PDF fillable, fill it and save': async ({ browser, base, h }) => {
    const page = await studio(h, browser, base);
    await page.evaluate(async () => { await __open(await __printed(), 'club.pdf'); PS.openPanel('forms'); });
    await page.waitForSelector('[data-pfb-tab="build"]');
    await page.click('[data-pfb-tab="build"]');
    await page.waitForFunction(() => document.body.classList.contains('pfb-on'));
    await page.click('[data-pfb-kind="text"]');
    const box = await page.evaluate(() => { const p = document.querySelector('.pv-page'); const r = p.getBoundingClientRect(); const s = r.width / 595.28; return { x: r.left + 122 * s, y: r.top + 94 * s, x2: r.left + 398 * s, y2: r.top + 111 * s }; });
    await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move((box.x + box.x2) / 2, box.y + 8, { steps: 4 }); await page.mouse.move(box.x2, box.y2, { steps: 4 }); await page.mouse.up();
    await page.waitForSelector('.pfb-box.is-sel');
    await shot(page, 'build-desktop');
    const first = await page.evaluate(() => PS.formBuilder.pageFields(0)[0]);
    h.assert.equal(first.name, 'Full name', 'named from the label next to it');
    h.assert(Math.abs(first.rect.x - 122) < 2 && Math.abs(first.rect.w - 276) < 3, 'where it was drawn: ' + JSON.stringify(first.rect));
    await page.fill('#pfb-' + first.id + '-t', 'As on your passport');
    await page.press('#pfb-' + first.id + '-t', 'Tab');
    /* the switch itself: in the narrower Fill panel the label's middle is its help (i) button */
    await page.click('.pfb-props .ps-toggle:has-text("Required") .ps-toggle-ui');
    await page.waitForFunction(() => PS.formBuilder.pageFields(0)[0].required && PS.formBuilder.pageFields(0)[0].tooltip === 'As on your passport');
    /* undo the required switch, redo it */
    await page.evaluate(() => PS.undo());
    h.assert.equal(await page.evaluate(() => PS.formBuilder.pageFields(0)[0].required), false, 'undo');
    await page.evaluate(() => PS.redo());
    h.assert.equal(await page.evaluate(() => PS.formBuilder.pageFields(0)[0].required), true, 'redo');
    await page.click('.pfb-foot .btn-primary');
    await page.waitForFunction(() => !document.body.classList.contains('pfb-on') && PS.S.fields.some((f) => f.name === 'Full name' && PS.S.pages[0].docId === f.docId));
    await page.waitForSelector('.pv-field[data-fkey$="|Full name"]');
    await page.fill('.pv-field[data-fkey$="|Full name"]', 'Mira Okafor');
    const r = await page.evaluate(async () => {
      const bytes = await PS.buildPdf({});
      const doc = await PDFLib.PDFDocument.load(bytes);
      const f = doc.getForm().getTextField('Full name');
      return { v: f.getText(), req: f.isRequired(), tip: f.acroField.dict.lookup(PDFLib.PDFName.of('TU')).decodeText(), pending: PS.formBuilder.pending() };
    });
    h.assert.equal(r.v, 'Mira Okafor'); h.assert(r.req, 'required'); h.assert.equal(r.tip, 'As on your passport'); h.assert(!r.pending, 'nothing waiting');
    h.assert.noErrors(page);
  },

  'studio: suggestions on the page are added or dismissed, and saving writes fields not yet made fillable': async ({ browser, base, h }) => {
    const page = await studio(h, browser, base);
    await page.evaluate(async () => { await __open(await __printed(), 'club.pdf'); PS.openPanel('forms'); });
    await page.evaluate(() => PS.formBuilder.detect('page'));
    await page.waitForSelector('.pfb-sug');
    await shot(page, 'suggestions-desktop');
    const n = await page.$$eval('.pfb-sug', (l) => l.length);
    h.assert(n >= 8, 'suggestions shown: ' + n);
    await page.click('.pfb-sug .pfb-sug-no');
    await page.waitForFunction((k) => document.querySelectorAll('.pfb-sug').length === k, n - 1);
    await page.click('.pfb-sug .pfb-sug-ok');
    await page.waitForFunction((k) => document.querySelectorAll('.pfb-sug').length === k, n - 2);
    h.assert.equal(await page.evaluate(() => PS.formBuilder.pageFields(0).length), 1, 'one added');
    await page.waitForSelector('.pfb-box');
    await page.click('.pfb-sugbar .btn-primary');
    const added = await page.evaluate(() => PS.formBuilder.pageFields(0).map((f) => f.name));
    h.assert.equal(added.length, n - 1, 'the rest added: ' + added.join(', '));
    h.assert.equal(new Set(added.map((x) => x.toLowerCase())).size, added.length, 'names are unique');
    /* one undo removes the batch */
    await page.evaluate(() => PS.undo());
    h.assert.equal(await page.evaluate(() => PS.formBuilder.pageFields(0).length), 1, 'undo removes the batch');
    await page.evaluate(() => PS.redo());
    /* saving straight away (still in Build) writes them */
    const r = await page.evaluate(async () => { const b = await PS.buildPdf({}); return (await PDFLib.PDFDocument.load(b)).getForm().getFields().map((f) => f.getName()); });
    h.assert.equal(r.length, n - 1, 'all written when saving: ' + r.join(', '));
    h.assert.noErrors(page);
  },

  'studio: a fillable PDF keeps its fields after annotating and reordering pages': async ({ browser, base, h }) => {
    const page = await studio(h, browser, base);
    const r = await page.evaluate(async () => {
      const P = PDFLib, d0 = await P.PDFDocument.load(await __printed());
      d0.addPage([595.28, 841.89]);
      const two = await LE.pdfForms.writeFields(await d0.save(), [__all()[0], Object.assign({}, __all()[4], { page: 1 })]);
      await __open(two, 'two.pdf');
      const sc = PS.mountScene(PS.S.pages[0].uid);
      sc.add({ type: 'text', name: 'Note', text: 'Checked by the office', x: 300, y: 40, w: 200, h: 20, size: 12, font: 'Inter', weight: 400, color: '#222222' });
      PS.reorderAll([PS.S.pages[1], PS.S.pages[0]], 'Swap');
      PS.S.formValues[PS.S.pages[0].docId] = { 'Full name': 'Kept Value' };
      const out = await PS.buildPdf({});
      const doc = await P.PDFDocument.load(out);
      const names = doc.getForm().getFields().map((f) => f.getName());
      const pdf = await __pdfjs(out);
      const objs = await pdf.getFieldObjects();
      return { names, v: doc.getForm().getTextField('Full name').getText(), js: Object.keys(objs || {}), pages: doc.getPageCount() };
    });
    h.assert.equal(r.pages, 2);
    h.assert.equal(r.names.sort().join(','), 'Agree,Full name', 'both fields survive: ' + r.names.join(','));
    h.assert.equal(r.v, 'Kept Value');
    h.assert.equal(r.js.sort().join(','), 'Agree,Full name', 'pdf.js sees them as form fields');
    h.assert.noErrors(page);
  },

  'teachers: answer lines and choice bubbles from the quick editor': async ({ browser, base, h }) => {
    const page = await studio(h, browser, base);
    await page.evaluate(async () => {
      const d = await PDFLib.PDFDocument.create(); d.addPage([595.28, 841.89]);
      await __open(await d.save(), 'blank.pdf');
      PS.openPanel('forms');
      await PS.formBuilder.enter();
    });
    const drag = async (x1, y1, x2, y2) => {
      const b = await page.evaluate(([a, bb, c, dd]) => { const p = document.querySelector('.pv-page'); const r = p.getBoundingClientRect(); const s = r.width / 595.28; return [r.left + a * s, r.top + bb * s, r.left + c * s, r.top + dd * s]; }, [x1, y1, x2, y2]);
      await page.mouse.move(b[0], b[1]); await page.mouse.down(); await page.mouse.move(b[2], b[3], { steps: 6 }); await page.mouse.up();
    };
    await page.evaluate(() => PS.formBuilder.arm('lines'));
    await drag(60, 100, 500, 196);
    const lines = await page.evaluate(() => ({ f: PS.formBuilder.pageFields(0).map((f) => [f.type, f.name, Math.round(f.rect.y)]), layers: (PS.S.pages[0].scene || { layers: [] }).layers.length }));
    h.assert.equal(lines.f.length, 4, '96 pt at 24 pt spacing: four lines ' + JSON.stringify(lines.f));
    h.assert.equal(lines.layers, 4, 'four ruled lines drawn on the page');
    await page.evaluate(() => { PS.formBuilder.state.mcq = { count: 5, choices: 4, mode: 'grid', text: '' }; PS.formBuilder.arm('mcq'); });
    await drag(60, 260, 400, 420);
    const g = await page.evaluate(() => PS.formBuilder.pageFields(0).filter((f) => f.type === 'radio').map((f) => [f.name, f.options.map((o) => o.value).join('')]));
    h.assert.equal(g.length, 5, 'five questions'); h.assert.equal(g[0][1], 'ABCD');
    await page.evaluate(() => { PS.formBuilder.state.mcq = { count: 0, choices: 4, mode: 'questions', text: '1. Which planet is largest?\nA) Mars\nB) Jupiter\nC) Venus\n2. How many legs has a spider?\nA) Six\nB) Eight' }; PS.formBuilder.arm('mcq'); });
    await drag(60, 460, 500, 700);
    const q = await page.evaluate(() => PS.formBuilder.pageFields(0).filter((f) => f.type === 'radio').slice(5).map((f) => f.options.map((o) => o.value).join('')));
    h.assert.equal(q.join('|'), 'ABC|AB', 'choices from the text');
    await shot(page, 'teachers-desktop');
    const out = await page.evaluate(async () => { const b = await PS.buildPdf({}); const doc = await PDFLib.PDFDocument.load(b); return { n: doc.getForm().getFields().length, radios: doc.getForm().getFields().filter((f) => __kind(f) === 'RadioGroup').length }; });
    h.assert.equal(out.n, 4 + 5 + 2); h.assert.equal(out.radios, 7);
    h.assert.noErrors(page);
  },

  'worksheets: eight designs, each a fillable PDF that opens in the studio': async ({ browser, base, h }) => {
    const page = await studio(h, browser, base);
    const r = await page.evaluate(async () => {
      const out = {};
      for (const d of LE.pdfWorksheets.designs) {
        const b = await LE.pdfWorksheets.make(d.id, { paper: 'a4' });
        const doc = await PDFLib.PDFDocument.load(b);
        const kinds = {};
        doc.getForm().getFields().forEach((f) => { const k = 'PDF' + __kind(f); kinds[k] = (kinds[k] || 0) + 1; });
        const pdf = await __pdfjs(b);
        const text = (await (await pdf.getPage(1)).getTextContent()).items.map((i) => i.str).join(' ');
        out[d.id] = { pages: doc.getPageCount(), kinds, title: /\S/.test(text) && text.indexOf(d.defaults.title) >= 0, warn: b.report.warnings };
      }
      return out;
    });
    h.assert.equal(Object.keys(r).length, 8, 'eight designs');
    Object.keys(r).forEach((k) => {
      const x = r[k];
      h.assert(Object.values(x.kinds).reduce((a, b) => a + b, 0) >= 5, k + ' has fields: ' + JSON.stringify(x.kinds));
      h.assert(x.title, k + ' shows its title');
      h.assert.equal(x.warn.length, 0, k + ' warnings: ' + x.warn.join('|'));
    });
    h.assert.equal(r.quiz.kinds.PDFRadioGroup, 6, 'quiz: one choice group per question');
    h.assert(r.maths.kinds.PDFTextField >= 16, 'maths: answer boxes');
    h.assert.equal(r.permission.kinds.PDFSignature, 1, 'permission slip: a signature field');
    h.assert(r.spelling.kinds.PDFCheckBox >= 20, 'spelling: marking boxes');
    /* the gallery: pick a design, create, it opens fillable */
    await page.evaluate(() => { PS.worksheets.open(); });
    await page.waitForSelector('.pws-card[data-ws="quiz"]');
    await page.waitForFunction(() => document.querySelectorAll('.pws-thumb.is-ready, .is-ready > canvas, .pws-card.is-ready').length >= 1 || document.querySelectorAll('.pws-thumb.is-ready').length >= 1, null, { timeout: 30000 });
    await page.click('.pws-card[data-ws="quiz"]');
    await page.waitForTimeout(1500);
    await shot(page, 'worksheets-desktop');
    await page.click('#ps-dialog .btn-gold, #ps-dialog .btn-primary');
    await page.waitForFunction(() => PS.S.pages.length > 0 && PS.S.fields.length >= 6, null, { timeout: 20000 });
    const opened = await page.evaluate(() => ({ panel: PS.S.panel, radios: PS.S.fields.filter((f) => f.type === 'radio').length }));
    h.assert.equal(opened.panel, 'forms'); h.assert(opened.radios >= 24, 'quiz bubbles fillable in the studio: ' + opened.radios);
    h.assert.noErrors(page);
  },

  'phone: Build fits a 390 px screen, the bar takes over when the sheet is closed': async ({ browser, base, h }) => {
    const page = await studio(h, browser, base, 'phone');
    await page.evaluate(async () => { await __open(await __printed(), 'club.pdf'); PS.openPanel('forms'); await PS.formBuilder.enter(); PS.formBuilder.add(0, { type: 'text', name: 'Full name', rect: { x: 120, y: 94, w: 280, h: 18 } }); });
    await page.waitForSelector('.pfb-tabs');
    await page.waitForTimeout(400);
    await shot(page, 'build-phone');
    h.assert(await h.noOverflow(page), 'no sideways scroll with the panel open');
    await page.evaluate(() => PS.setSheet('closed'));
    await page.waitForFunction(() => { const b = document.querySelector('.pfb-bar'); return b && !b.hidden; });
    await shot(page, 'bar-phone');
    const bar = await page.evaluate(() => { const b = document.querySelector('.pfb-bar').getBoundingClientRect(); const t = [...document.querySelectorAll('.pfb-bar button')].map((x) => x.getBoundingClientRect()); return { l: b.left, r: b.right, minH: Math.min(...t.map((x) => x.height)), minW: Math.min(...t.map((x) => x.width)) }; });
    h.assert(bar.l >= 0 && bar.r <= 390, 'bar on screen: ' + JSON.stringify(bar));
    h.assert(bar.minH >= 40 && bar.minW >= 40, 'touch targets: ' + JSON.stringify(bar));
    h.assert(await h.noOverflow(page), 'no sideways scroll with the bar');
    await page.click('.pfb-bar [data-bar="done"]');
    await page.waitForFunction(() => !document.body.classList.contains('pfb-on') && PS.S.fields.some((f) => f.name === 'Full name'));
    h.assert.noErrors(page);
  }
};
