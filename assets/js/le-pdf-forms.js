/* JustEdit fillable form builder: the engine (LE.pdfForms). No interface here; le-pdf-forms-studio.js is the panel.
   - readFields(bytes)            the AcroForm fields of a PDF as plain design data (what the builder edits)
   - writeFields(bytes, fields)   real AcroForm fields written with pdf-lib, with appearance streams, in tab order
   - flatten(bytes)               answers drawn into the page, fields removed
   - detect(pdfjsDoc, pageIndex)  suggested fields from lines, boxes, table cells, "____" runs and "Label:" text
   - values: FDF, XFDF and CSV in and out; bulkFill(bytes, table) one PDF per row through LE.pdfBulk (Create many)
   Rules: no JavaScript is ever written (push buttons are only Reset, a ResetForm action, and Print, a Named action);
   pdf.js always runs with isEvalSupported: false. Field rectangles in design data are in the page's viewport space at
   scale 1 (top-left origin, the page's own /Rotate applied), the same space LE.pdf's readFormFields() reports. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.pdfForms) return;

  var TYPES = ['text', 'date', 'checkbox', 'radio', 'dropdown', 'list', 'signature', 'button'];
  var DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD.MM.YYYY', 'D MMM YYYY'];
  var STYLES = { fill: 1, outline: 1, clear: 1 };

  function PL() { if (!global.PDFLib) throw new Error('PDF library not loaded'); return global.PDFLib; }
  function N(n) { return PL().PDFName.of(n); }
  function ready() { return LE.pdf && LE.pdf.ready ? LE.pdf.ready() : Promise.resolve(); }
  function u8(b) { return b instanceof Uint8Array ? b : new Uint8Array(b); }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function r2(n) { return Math.round(n * 100) / 100; }
  function str(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, max || 400); }
  function uid() { return 'ff' + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 7); }

  /* Field names: pdf-lib reads "." as a hierarchy, so it becomes "_". Unique within a document. */
  function cleanName(s) {
    s = str(s, 120).replace(/\./g, '_').replace(/\s+/g, ' ').trim();
    return s || 'Field';
  }
  function uniqueName(name, taken) {
    var base = cleanName(name), n = base, k = 2;
    while (taken[n.toLowerCase()]) n = base + ' ' + (k++);
    taken[n.toLowerCase()] = 1;
    return n;
  }
  function nameFromLabel(label) {
    var s = String(label || '').replace(/[:_.…]+\s*$/, '').replace(/^[\s\d.)(]+(?=[A-Za-z])/, '').replace(/\s+/g, ' ').trim();
    if (s.length > 40) s = s.slice(0, 40).replace(/\s+\S*$/, '');
    return s;
  }
  function guessType(label) {
    var s = String(label || '').toLowerCase();
    if (/\b(date|dob|d\.o\.b|birth|dated)\b/.test(s)) return 'date';
    if (/\bsign(ature|ed)?\b/.test(s)) return 'signature';
    return 'text';
  }

  /* ---------- geometry: viewport (top-left, rotated) <-> PDF user space ---------- */
  function boxOf(page) {
    var cb = page.getCropBox ? page.getCropBox() : page.getMediaBox();
    var rot = ((page.getRotation().angle % 360) + 360) % 360;
    return { x: cb.x, y: cb.y, w: cb.width, h: cb.height, rot: rot };
  }
  function vpSize(b) { return b.rot % 180 ? { w: b.h, h: b.w } : { w: b.w, h: b.h }; }
  function vpToPdf(r, b) {
    var x = r.x, y = r.y, w = r.w, h = r.h;
    if (b.rot === 90) return { x: b.x + y, y: b.y + x, width: h, height: w };
    if (b.rot === 180) return { x: b.x + b.w - (x + w), y: b.y + y, width: w, height: h };
    if (b.rot === 270) return { x: b.x + b.w - (y + h), y: b.y + b.h - (x + w), width: h, height: w };
    return { x: b.x + x, y: b.y + b.h - (y + h), width: w, height: h };
  }
  function pdfToVp(r, b) {
    var X = r.x, Y = r.y, W = r.width, Hh = r.height;
    if (b.rot === 90) return { x: Y - b.y, y: X - b.x, w: Hh, h: W };
    if (b.rot === 180) return { x: b.x + b.w - (X + W), y: Y - b.y, w: W, h: Hh };
    if (b.rot === 270) return { x: b.y + b.h - (Y + Hh), y: b.x + b.w - (X + W), w: Hh, h: W };
    return { x: X - b.x, y: b.y + b.h - (Y + Hh), w: W, h: Hh };
  }
  function normRect(r) { return { x: r2(num(r && r.x, 0)), y: r2(num(r && r.y, 0)), w: r2(Math.max(4, num(r && r.w, 120))), h: r2(Math.max(4, num(r && r.h, 18))) }; }

  /* ---------- design data ---------- */
  function sanitize(f) {
    f = f || {};
    var type = TYPES.indexOf(f.type) >= 0 ? f.type : 'text';
    var o = {
      id: typeof f.id === 'string' && /^[\w-]{1,40}$/.test(f.id) ? f.id : uid(),
      type: type,
      page: Math.max(0, num(f.page, 0) | 0),
      name: cleanName(f.name || type),
      tooltip: str(f.tooltip, 300),
      required: !!f.required,
      readOnly: !!f.readOnly,
      rect: normRect(f.rect),
      style: STYLES[f.style] ? f.style : 'fill'
    };
    if (type === 'text' || type === 'date') {
      o.multiline = type === 'text' && !!f.multiline;
      o.maxLength = clamp(num(f.maxLength, 0) | 0, 0, 10000);
      o.comb = type === 'text' && !o.multiline && !!f.comb && o.maxLength > 0;
      o.fontSize = clamp(num(f.fontSize, 0), 0, 72);
      o.align = f.align === 'center' || f.align === 'right' ? f.align : 'left';
      o.value = str(f.value, 10000);
      if (type === 'date') o.format = DATE_FORMATS.indexOf(f.format) >= 0 ? f.format : DATE_FORMATS[0];
    } else if (type === 'checkbox') {
      o.value = !!f.value;
    } else if (type === 'radio') {
      var seen = {};
      o.options = (Array.isArray(f.options) ? f.options : []).map(function (op, i) {
        var v = str(op && typeof op === 'object' ? op.value : op, 80).trim() || String.fromCharCode(65 + (i % 26));
        while (seen[v]) v += '*';
        seen[v] = 1;
        var rel = op && op.rel ? { x: clamp(num(op.rel.x, 0), 0, 1), y: clamp(num(op.rel.y, 0), 0, 1), w: clamp(num(op.rel.w, 0.2), 0.01, 1), h: clamp(num(op.rel.h, 1), 0.01, 1) } : null;
        return { value: v, rel: rel };
      }).slice(0, 26);
      if (!o.options.length) o.options = [{ value: 'A', rel: null }, { value: 'B', rel: null }, { value: 'C', rel: null }];
      o.layout = f.layout === 'column' || f.layout === 'free' ? f.layout : 'row';
      if (o.layout !== 'free' || o.options.some(function (x) { return !x.rel; })) { if (o.layout === 'free') o.layout = 'row'; layoutRadio(o); }
      o.value = o.options.some(function (x) { return x.value === f.value; }) ? f.value : '';
    } else if (type === 'dropdown' || type === 'list') {
      o.options = (Array.isArray(f.options) ? f.options : []).map(function (x) { return str(x, 120).trim(); }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).slice(0, 200);
      if (!o.options.length) o.options = ['Option 1', 'Option 2', 'Option 3'];
      o.fontSize = clamp(num(f.fontSize, 0), 0, 72);
      if (type === 'dropdown') { o.editable = !!f.editable; o.value = o.editable || o.options.indexOf(f.value) >= 0 ? str(f.value, 200) : ''; }
      else {
        o.multi = !!f.multi;
        var vals = Array.isArray(f.value) ? f.value : f.value ? [f.value] : [];
        o.value = vals.map(String).filter(function (x) { return o.options.indexOf(x) >= 0; });
        if (!o.multi) o.value = o.value.slice(0, 1);
      }
    } else if (type === 'button') {
      o.action = f.action === 'print' ? 'print' : 'reset';
      o.label = str(f.label || (o.action === 'print' ? 'Print' : 'Clear form'), 40);
      o.required = false;
    }
    return o;
  }
  /* Radio choices sit inside the group's box: in a row or a column, each a square as tall (or wide) as fits. */
  function layoutRadio(f) {
    var n = f.options.length, r = f.rect;
    f.options.forEach(function (op, i) {
      if (f.layout === 'column') {
        var ch = r.h / n, s = Math.min(ch * 0.8, r.w, 22);
        op.rel = { x: 0, y: (i * ch + (ch - s) / 2) / r.h, w: s / r.w, h: s / r.h };
      } else {
        var cw = r.w / n, s2 = Math.min(cw * 0.8, r.h, 22);
        op.rel = { x: (i * cw + (cw - s2) / 2) / r.w, y: (r.h - s2) / 2 / r.h, w: s2 / r.w, h: s2 / r.h };
      }
    });
  }
  function optionRect(f, op) {
    var r = f.rect, q = op.rel || { x: 0, y: 0, w: 1, h: 1 };
    return { x: r.x + q.x * r.w, y: r.y + q.y * r.h, w: q.w * r.w, h: q.h * r.h };
  }

  /* ---------- reading ---------- */
  function decodeText(o) {
    if (!o) return '';
    try { return o.decodeText ? o.decodeText() : String(o.asString ? o.asString() : o); } catch (e) { return ''; }
  }
  function widgetPages(doc) {
    var map = new Map();
    doc.getPages().forEach(function (pg, i) {
      var annots = pg.node.Annots();
      if (!annots) return;
      for (var k = 0; k < annots.size(); k++) {
        var ref = annots.get(k), dict = doc.context.lookup(ref);
        if (dict) map.set(dict, { page: i, index: k, ref: ref });
      }
    });
    return map;
  }
  function kindOf(field) {
    var P = PL();
    if (field instanceof P.PDFTextField) return 'text';
    if (field instanceof P.PDFCheckBox) return 'checkbox';
    if (field instanceof P.PDFRadioGroup) return 'radio';
    if (field instanceof P.PDFDropdown) return 'dropdown';
    if (field instanceof P.PDFOptionList) return 'list';
    if (field instanceof P.PDFSignature) return 'signature';
    if (field instanceof P.PDFButton) return 'button';
    return '';
  }
  /* A push button is only ours to edit when its action is Reset or Print; anything else (JavaScript, links) is left alone. */
  function buttonAction(field) {
    var w = field.acroField.getWidgets()[0];
    var a = (w && w.dict.lookupMaybe(N('A'), PL().PDFDict)) || field.acroField.dict.lookupMaybe(N('A'), PL().PDFDict);
    if (!a) return null;
    if (w && w.dict.get(N('AA'))) return null;
    var s = String(a.get(N('S')) || '');
    if (s === '/ResetForm') return 'reset';
    if (s === '/Named' && String(a.get(N('N')) || '') === '/Print') return 'print';
    return null;
  }
  function daSize(field) {
    try { var m = /([\d.]+)\s+Tf/.exec(field.acroField.getDefaultAppearance() || ''); return m ? num(m[1], 0) : 0; } catch (e) { return 0; }
  }
  function styleOf(widget) {
    try {
      var mk = widget.getAppearanceCharacteristics && widget.getAppearanceCharacteristics();
      if (!mk) return 'clear';
      var bg = mk.getBackgroundColor && mk.getBackgroundColor(), bc = mk.getBorderColor && mk.getBorderColor();
      if (bg && bg.length) return 'fill';
      if (bc && bc.length) return 'outline';
    } catch (e) {}
    return 'clear';
  }

  async function readFields(input) {
    await ready();
    var P = PL();
    var doc = await P.PDFDocument.load(u8(input).slice(0), { updateMetadata: false });
    var pages = doc.getPages(), boxes = pages.map(boxOf), where = widgetPages(doc);
    var out = [], skipped = [];
    var form;
    try { form = doc.getForm(); } catch (e) { return { fields: [], skipped: [], pages: boxes.map(vpSize) }; }
    form.getFields().forEach(function (field) {
      var kind = kindOf(field), name = field.getName();
      var widgets = field.acroField.getWidgets();
      if (!kind || !widgets.length) { skipped.push(name); return; }
      var w0 = widgets[0], at = where.get(w0.dict);
      if (!at) { skipped.push(name); return; }
      var b = boxes[at.page];
      var dict = field.acroField.dict;
      var f = {
        type: kind, page: at.page, name: name, order: at.page * 10000 + at.index,
        tooltip: decodeText(dict.lookupMaybe(N('TU'), P.PDFString, P.PDFHexString)),
        required: field.isRequired(), readOnly: field.isReadOnly(),
        rect: pdfToVp(w0.getRectangle(), b), style: styleOf(w0)
      };
      if (kind === 'button') {
        var act = buttonAction(field);
        if (!act) { skipped.push(name); return; }
        f.action = act;
        var mk = w0.getAppearanceCharacteristics && w0.getAppearanceCharacteristics();
        f.label = (mk && mk.getCaptions && mk.getCaptions() && mk.getCaptions().normal) || (act === 'print' ? 'Print' : 'Clear form');
      } else if (kind === 'text') {
        f.multiline = field.isMultiline(); f.maxLength = field.getMaxLength() || 0; f.comb = field.isCombed();
        var al = field.getAlignment(); f.align = al === P.TextAlignment.Center ? 'center' : al === P.TextAlignment.Right ? 'right' : 'left';
        f.fontSize = daSize(field); f.value = field.getText() || '';
        if (String(dict.get(N('LE_Kind')) || '') === '/date') { f.type = 'date'; f.format = decodeText(dict.lookupMaybe(N('LE_Fmt'), P.PDFString, P.PDFHexString)) || DATE_FORMATS[0]; }
      } else if (kind === 'checkbox') {
        f.value = field.isChecked();
      } else if (kind === 'radio') {
        var opts = field.getOptions(), rects = widgets.map(function (w) { return pdfToVp(w.getRectangle(), b); });
        var x1 = Math.min.apply(null, rects.map(function (r) { return r.x; })), y1 = Math.min.apply(null, rects.map(function (r) { return r.y; }));
        var x2 = Math.max.apply(null, rects.map(function (r) { return r.x + r.w; })), y2 = Math.max.apply(null, rects.map(function (r) { return r.y + r.h; }));
        f.rect = { x: x1, y: y1, w: Math.max(1, x2 - x1), h: Math.max(1, y2 - y1) };
        f.layout = 'free';
        f.options = rects.map(function (r, i) { return { value: opts[i] != null ? opts[i] : String.fromCharCode(65 + i), rel: { x: (r.x - x1) / f.rect.w, y: (r.y - y1) / f.rect.h, w: r.w / f.rect.w, h: r.h / f.rect.h } }; });
        f.value = field.getSelected() || '';
      } else if (kind === 'dropdown') {
        f.options = field.getOptions(); f.editable = field.isEditable(); f.value = (field.getSelected() || [])[0] || ''; f.fontSize = daSize(field);
      } else if (kind === 'list') {
        f.options = field.getOptions(); f.multi = field.isMultiselect(); f.value = field.getSelected() || []; f.fontSize = daSize(field);
      }
      out.push(f);
    });
    out.sort(function (a, b2) { return a.order - b2.order; });
    return { fields: out.map(function (f) { var s = sanitize(f); if (f.type === 'radio') { s.layout = 'free'; s.options = f.options.map(function (o, i) { return { value: s.options[i] ? s.options[i].value : o.value, rel: o.rel }; }); } return s; }), skipped: skipped, pages: boxes.map(vpSize) };
  }

  /* ---------- writing ---------- */
  var INK = [0.07, 0.09, 0.16], LINE = [0.55, 0.6, 0.7], TINT = [0.92, 0.945, 1];
  function rgb(a) { return PL().rgb(a[0], a[1], a[2]); }
  function look(style) {
    /* Every key is present: pdf-lib paints white and black for keys that are missing. */
    if (style === 'outline') return { backgroundColor: undefined, borderColor: rgb(LINE), borderWidth: 0.8, textColor: rgb(INK) };
    if (style === 'clear') return { backgroundColor: undefined, borderColor: undefined, borderWidth: 0, textColor: rgb(INK) };
    return { backgroundColor: rgb(TINT), borderColor: undefined, borderWidth: 0, textColor: rgb(INK) };
  }
  function setTip(field, tip, P) { if (tip) field.acroField.dict.set(N('TU'), P.PDFHexString.fromText(tip)); }

  function sigAppearance(doc, w, h, style) {
    var P = PL(), ops = [];
    var bg = style === 'clear' ? null : TINT;
    if (bg) ops.push.apply(ops, P.drawRectangle({ x: 0, y: 0, width: w, height: h, color: rgb(bg), borderWidth: 0, rotate: P.degrees(0), xSkew: P.degrees(0), ySkew: P.degrees(0) }));
    ops.push.apply(ops, P.drawLine({ start: { x: 4, y: Math.max(3, h * 0.22) }, end: { x: w - 4, y: Math.max(3, h * 0.22) }, thickness: 0.8, color: rgb(LINE) }));
    var stream = doc.context.formXObject(ops, { BBox: doc.context.obj([0, 0, w, h]), Resources: doc.context.obj({}) });
    return doc.context.register(stream);
  }
  function addSignature(doc, form, page, name, r, rot, f) {
    var P = PL(), ctx = doc.context;
    var ap = sigAppearance(doc, rot % 180 ? r.height : r.width, rot % 180 ? r.width : r.height, f.style);
    var dict = ctx.obj({
      Type: 'Annot', Subtype: 'Widget', FT: 'Sig', F: 4,
      Rect: [r2(r.x), r2(r.y), r2(r.x + r.width), r2(r.y + r.height)],
      P: page.ref, MK: Object.assign(rot ? { R: rot } : {}, f.style === 'fill' ? { BG: TINT } : f.style === 'outline' ? { BC: LINE } : {}), AP: { N: ap }
    });
    dict.set(N('T'), P.PDFHexString.fromText(name));
    var ref = ctx.register(dict);
    page.node.addAnnot(ref);
    form.acroForm.addField(ref);
    return ref;
  }

  /* writeFields(bytes, fields, { replace: true, pages }) → bytes (with .report). replace: the fields the builder can edit
     are removed first and written again from the design (others, such as script buttons from another app, stay).
     pages: only those page indexes are rewritten; fields elsewhere are left exactly as they were. */
  async function writeFields(input, list, opts) {
    opts = opts || {};
    await ready();
    var P = PL();
    var doc = await P.PDFDocument.load(u8(input).slice(0), { updateMetadata: false });
    var form = doc.getForm(), pages = doc.getPages(), report = { warnings: [], fields: 0 };
    var taken = {}, only = Array.isArray(opts.pages) ? opts.pages : null, where = only ? widgetPages(doc) : null;
    var onPages = function (fl) { return !only || fl.acroField.getWidgets().some(function (w) { var at = where.get(w.dict); return at && only.indexOf(at.page) >= 0; }); };
    if (opts.replace !== false) {
      form.getFields().forEach(function (fl) {
        var k = kindOf(fl);
        if (!k || (k === 'button' && !buttonAction(fl)) || !onPages(fl)) { taken[fl.getName().toLowerCase()] = 1; return; }
        try { form.removeField(fl); } catch (e) { taken[fl.getName().toLowerCase()] = 1; report.warnings.push('The field “' + fl.getName() + '” could not be replaced.'); }
      });
    } else form.getFields().forEach(function (fl) { taken[fl.getName().toLowerCase()] = 1; });
    var fields = (list || []).map(sanitize).filter(function (f) { return f.page < pages.length && (!only || only.indexOf(f.page) >= 0); });
    var made = [];   /* [{ page, refs: [widget refs], fieldRef }] in tab order */
    var font = null;
    try { font = await doc.embedFont(P.StandardFonts.Helvetica); } catch (e) { font = null; }
    fields.forEach(function (f) {
      var page = pages[f.page], b = boxOf(page), rot = b.rot, name = uniqueName(f.name, taken);
      var r = vpToPdf(f.rect, b);
      var base = Object.assign({ x: r.x, y: r.y, width: r.width, height: r.height, rotate: P.degrees(rot) }, look(f.style));
      if (font) base.font = font;
      var field = null, sigRef = null;
      /* pdf-lib grows and turns the box it is given (border, page rotation); the widget is set to the exact box after. */
      var fit = function (rect) { var ws = field.acroField.getWidgets(); ws[ws.length - 1].setRectangle(rect); };
      try {
        if (f.type === 'text' || f.type === 'date') {
          field = form.createTextField(name);
          if (f.multiline) field.enableMultiline();
          var max = f.maxLength || (f.type === 'date' && f.comb ? f.format.length : 0);
          if (max) field.setMaxLength(max);
          if (f.comb && max) field.enableCombing();
          field.setAlignment(f.align === 'center' ? P.TextAlignment.Center : f.align === 'right' ? P.TextAlignment.Right : P.TextAlignment.Left);
          if (f.value) field.setText(max ? f.value.slice(0, max) : f.value);
          field.addToPage(page, base);
          fit(r);
          if (f.fontSize) field.setFontSize(f.fontSize);
          if (f.type === 'date') {
            field.acroField.dict.set(N('LE_Kind'), N('date'));
            field.acroField.dict.set(N('LE_Fmt'), P.PDFHexString.fromText(f.format));
            if (!f.tooltip) f.tooltip = f.name + ' (' + f.format + ')';
          }
        } else if (f.type === 'checkbox') {
          field = form.createCheckBox(name);
          field.addToPage(page, base);
          fit(r);
          if (f.value) field.check();
        } else if (f.type === 'radio') {
          field = form.createRadioGroup(name);
          f.options.forEach(function (op) {
            var orr = vpToPdf(optionRect(f, op), b);
            field.addOptionToPage(op.value, page, Object.assign({}, base, { x: orr.x, y: orr.y, width: orr.width, height: orr.height, borderColor: rgb(LINE), borderWidth: 0.9, backgroundColor: f.style === 'clear' ? undefined : rgb([1, 1, 1]) }));
            fit(orr);
          });
          if (f.value) field.select(f.value);
          plainRadio(field);
        } else if (f.type === 'dropdown') {
          field = form.createDropdown(name);
          field.addOptions(f.options);
          if (f.editable) field.enableEditing();
          if (f.value) { try { field.select(f.value); } catch (e) {} }
          field.addToPage(page, base);
          fit(r);
          if (f.fontSize) field.setFontSize(f.fontSize);
        } else if (f.type === 'list') {
          field = form.createOptionList(name);
          field.addOptions(f.options);
          if (f.multi) field.enableMultiselect();
          if (f.value.length) field.select(f.multi ? f.value : f.value[0]);
          field.addToPage(page, base);
          fit(r);
          if (f.fontSize) field.setFontSize(f.fontSize);
        } else if (f.type === 'signature') {
          sigRef = addSignature(doc, form, page, name, r, rot, f);
        } else if (f.type === 'button') {
          field = form.createButton(name);
          field.addToPage(f.label, page, Object.assign({}, base, { backgroundColor: rgb([0.93, 0.94, 0.97]), borderColor: rgb(LINE), borderWidth: 0.8 }));
          fit(r);
          var act = f.action === 'print' ? doc.context.obj({ S: 'Named', N: 'Print' }) : doc.context.obj({ S: 'ResetForm' });
          field.acroField.getWidgets().forEach(function (w) { w.dict.set(N('A'), act); });
        }
      } catch (e) {
        report.warnings.push('“' + name + '” could not be added: ' + (e && e.message ? e.message : e));
        return;
      }
      var dictOfField = field ? field.acroField.dict : doc.context.lookup(sigRef);
      if (f.tooltip) {
        /* on the field (Acrobat) and on each widget (pdf.js and browser viewers read it there) */
        dictOfField.set(N('TU'), P.PDFHexString.fromText(f.tooltip));
        if (field) field.acroField.getWidgets().forEach(function (w) { if (w.dict !== dictOfField) w.dict.set(N('TU'), P.PDFHexString.fromText(f.tooltip)); });
      }
      if (field) {
        if (f.required) field.enableRequired();
        if (f.readOnly) field.enableReadOnly();
      } else {
        var ff = (f.required ? 2 : 0) | (f.readOnly ? 1 : 0);
        if (ff) dictOfField.set(N('Ff'), P.PDFNumber.of(ff));
      }
      made.push({ page: f.page, fieldRef: field ? field.ref : sigRef, dicts: field ? field.acroField.getWidgets().map(function (w) { return w.dict; }) : [doc.context.lookup(sigRef)] });
      report.fields++;
    });
    orderTabs(doc, form, made);
    var bytes = await saveForm(doc, form, report);
    bytes.report = report;
    return bytes;
  }
  /* pdf-lib names each radio choice by its index ("0", "1"...) and keeps the words in /Opt. pdf.js and several phone
     viewers ignore /Opt and would show and return "1" instead of "Yearly", so plain ASCII choices are named by their
     own words and /Opt is dropped. Choices with other characters keep pdf-lib's way (Acrobat reads /Opt). */
  function plainRadio(field) {
    var P = PL(), opts = field.getOptions(), widgets = field.acroField.getWidgets();
    if (opts.length !== widgets.length || !opts.every(function (o) { return /^[!-~ ]{1,80}$/.test(o) && !/[#()<>\[\]{}\/%]/.test(o); })) return;
    var sel = field.getSelected();
    widgets.forEach(function (w, i) {
      var on = w.getOnValue && w.getOnValue();
      var name = P.PDFName.of(opts[i]);
      if (!on) return;
      var ap = w.dict.lookupMaybe(N('AP'), P.PDFDict);
      ['N', 'D'].forEach(function (k) {
        var sub = ap && ap.lookupMaybe(N(k), P.PDFDict);
        if (sub && sub.has(on)) { var v = sub.get(on); sub.delete(on); sub.set(name, v); }
      });
      w.setAppearanceState(sel === opts[i] ? name : N('Off'));
    });
    field.acroField.dict.delete(N('Opt'));
    if (sel) field.acroField.dict.set(N('V'), P.PDFName.of(sel)); else field.acroField.dict.delete(N('V'));
  }
  /* Saving with appearance streams for every field. Text Helvetica cannot show (Ł, Greek, Cyrillic...) is drawn with
     an embedded Unicode font; if even that fails, viewers are asked to draw the fields themselves (NeedAppearances). */
  async function unicodeLook(doc, form) {
    if (!LE.pdf || !LE.pdf.embedFont) throw new Error('no fonts');
    var font = await LE.pdf.embedFont(doc, 'Inter', 400, false, { warnings: [] });
    if (!font || /^Helvetica/.test(font.name || '')) throw new Error('no Unicode font');
    form.updateFieldAppearances(font);
  }
  async function saveForm(doc, form, report) {
    var P = PL();
    try { return u8(await doc.save({ updateFieldAppearances: true })); } catch (e) {}
    try { await unicodeLook(doc, form); return u8(await doc.save({ updateFieldAppearances: false })); } catch (e2) {}
    form.acroForm.dict.set(N('NeedAppearances'), P.PDFBool.True);
    if (report) report.warnings.push('Some text uses characters the standard font cannot show; viewers will draw those fields themselves.');
    return u8(await doc.save({ updateFieldAppearances: false }));
  }
  async function flattenForm(doc, form) {
    form.getFields().forEach(function (fl) { if (kindOf(fl) === 'button') { try { form.removeField(fl); } catch (e) {} } });
    try { form.flatten({ updateFieldAppearances: true }); }
    catch (e) { await unicodeLook(doc, form); form.flatten({ updateFieldAppearances: false }); }
    doc.catalog.delete(N('AcroForm'));
    /* no widget (or a reference to one that is gone) stays behind in a page's annotations */
    var P = PL();
    doc.getPages().forEach(function (pg) {
      var annots = pg.node.Annots();
      if (!annots) return;
      var keepRefs = [];
      for (var i = 0; i < annots.size(); i++) {
        var ref = annots.get(i), a = doc.context.lookup(ref);
        if (a instanceof P.PDFDict && String(a.get(N('Subtype'))) !== '/Widget') keepRefs.push(ref);
      }
      if (keepRefs.length) pg.node.set(N('Annots'), doc.context.obj(keepRefs)); else pg.node.delete(N('Annots'));
    });
    return u8(await doc.save({ updateFieldAppearances: false }));
  }
  /* Tab order: each page's widget annotations in the design's order (viewers tab through /Annots in order; no /Tabs
     key, so "unspecified" order applies), and /Fields in the same order. Other annotations keep their place first. */
  function orderTabs(doc, form, made) {
    var P = PL(), ctx = doc.context, pages = doc.getPages();
    var mine = new Map();
    made.forEach(function (m, i) { m.dicts.forEach(function (dct) { mine.set(dct, i); }); });
    pages.forEach(function (pg) {
      var annots = pg.node.Annots();
      if (!annots || !annots.size()) return;
      var others = [], ours = [];
      for (var k = 0; k < annots.size(); k++) {
        var ref = annots.get(k), dct = ctx.lookup(ref);
        if (mine.has(dct)) ours.push({ ref: ref, i: mine.get(dct), k: k }); else others.push(ref);
      }
      if (!ours.length) return;
      ours.sort(function (a, b) { return a.i - b.i || a.k - b.k; });
      pg.node.set(N('Annots'), ctx.obj(others.concat(ours.map(function (o) { return o.ref; }))));
      pg.node.delete(N('Tabs'));
    });
    var fieldsArr = form.acroForm.dict.lookupMaybe(N('Fields'), P.PDFArray);
    if (!fieldsArr) return;
    var order = made.map(function (m) { return m.fieldRef ? m.fieldRef.toString() : ''; });
    var rest = [], ourRefs = [];
    for (var j = 0; j < fieldsArr.size(); j++) {
      var fr = fieldsArr.get(j), at = order.indexOf(fr.toString());
      if (at >= 0) ourRefs.push({ ref: fr, at: at }); else rest.push(fr);
    }
    ourRefs.sort(function (a, b) { return a.at - b.at; });
    form.acroForm.dict.set(N('Fields'), ctx.obj(rest.concat(ourRefs.map(function (o) { return o.ref; }))));
  }

  /* flatten(bytes) → bytes: answers become page content; push buttons are dropped (nothing to press on paper). */
  async function flatten(input, opts) {
    opts = opts || {};
    await ready();
    var P = PL();
    var doc = await P.PDFDocument.load(u8(input).slice(0), { updateMetadata: false });
    var form = doc.getForm();
    if (opts.values) applyValues(form, opts.values);
    return flattenForm(doc, form);
  }

  /* ---------- values: fill, FDF, XFDF, CSV ---------- */
  function applyValues(form, values) {
    var probs = [];
    Object.keys(values || {}).forEach(function (name) {
      var v = values[name], fl;
      try { fl = form.getField(name); } catch (e) { probs.push(name); return; }
      var k = kindOf(fl);
      try {
        if (k === 'text') fl.setText(v == null ? '' : String(v));
        else if (k === 'checkbox') { if (truthy(v)) fl.check(); else fl.uncheck(); }
        else if (k === 'radio') { if (v === '' || v == null || v === 'Off') fl.clear(); else fl.select(String(v)); }
        else if (k === 'dropdown') { if (v === '' || v == null) fl.clear(); else fl.select(String(v)); }
        else if (k === 'list') { var arr = Array.isArray(v) ? v : String(v || '').split(/\s*;\s*/).filter(Boolean); if (arr.length) fl.select(arr); else fl.clear(); }
      } catch (e) { probs.push(name); }
    });
    return probs;
  }
  function truthy(v) { return v === true || /^(true|yes|on|1|x|✓|checked)$/i.test(String(v == null ? '' : v).trim()); }
  async function fill(input, values, opts) {
    opts = opts || {};
    await ready();
    var doc = await PL().PDFDocument.load(u8(input).slice(0), { updateMetadata: false });
    var form = doc.getForm();
    var probs = applyValues(form, values);
    var report = { warnings: probs.map(function (n) { return 'Could not set “' + n + '”.'; }) };
    var out = opts.flatten ? await flattenForm(doc, form) : await saveForm(doc, form, report);
    out.report = report;
    return out;
  }
  /* Current values of every field (for export). */
  async function values(input) {
    await ready();
    var doc = await PL().PDFDocument.load(u8(input).slice(0), { updateMetadata: false });
    var out = {};
    doc.getForm().getFields().forEach(function (fl) {
      var k = kindOf(fl), n = fl.getName();
      if (k === 'text') out[n] = fl.getText() || '';
      else if (k === 'checkbox') out[n] = fl.isChecked();
      else if (k === 'radio') out[n] = fl.getSelected() || '';
      else if (k === 'dropdown') out[n] = (fl.getSelected() || [])[0] || '';
      else if (k === 'list') out[n] = fl.getSelected() || [];
    });
    return out;
  }
  function xmlEsc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]; }); }
  function valText(v) { return v === true ? 'Yes' : v === false ? 'Off' : Array.isArray(v) ? v.join('; ') : String(v == null ? '' : v); }
  function toXFDF(vals, fileName) {
    var rows = Object.keys(vals || {}).map(function (k) {
      var v = vals[k];
      if (Array.isArray(v)) return '    <field name="' + xmlEsc(k) + '">' + v.map(function (x) { return '<value>' + xmlEsc(x) + '</value>'; }).join('') + '</field>';
      return '    <field name="' + xmlEsc(k) + '"><value>' + xmlEsc(valText(v)) + '</value></field>';
    });
    return '<?xml version="1.0" encoding="UTF-8"?>\n<xfdf xmlns="http://ns.adobe.com/xfdf/" xml:space="preserve">\n  <fields>\n' + rows.join('\n') + '\n  </fields>\n' + (fileName ? '  <f href="' + xmlEsc(fileName) + '"/>\n' : '') + '</xfdf>\n';
  }
  function fromXFDF(text) {
    var out = {};
    var s = String(text || '');
    if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw new Error('This XFDF file has a document type section, which is not accepted.');
    if (global.DOMParser) {
      var xml = new DOMParser().parseFromString(s, 'application/xml');
      if (xml.getElementsByTagName('parsererror').length) throw new Error('This is not a readable XFDF file.');
      var walk = function (node, prefix) {
        [].forEach.call(node.children || [], function (c) {
          if (c.localName !== 'field') return;
          var nm = (prefix ? prefix + '.' : '') + (c.getAttribute('name') || '');
          var vs = [].filter.call(c.children, function (x) { return x.localName === 'value'; }).map(function (x) { return x.textContent; });
          if (vs.length) out[nm] = vs.length > 1 ? vs : vs[0];
          walk(c, nm);
        });
      };
      var fl = xml.getElementsByTagName('fields')[0];
      if (fl) walk(fl, '');
      return out;
    }
    var re = /<field\s+name="([^"]*)"\s*>\s*<value>([\s\S]*?)<\/value>/g, m;
    while ((m = re.exec(s))) out[unXml(m[1])] = unXml(m[2]);
    return out;
  }
  function unXml(s) { return String(s).replace(/&(amp|lt|gt|quot|apos);/g, function (_, e) { return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e]; }); }
  /* FDF: names and text as UTF-16BE hex strings, ticks as /Yes and /Off. */
  function hex16(s) {
    var h = 'FEFF';
    for (var i = 0; i < s.length; i++) h += ('000' + s.charCodeAt(i).toString(16).toUpperCase()).slice(-4);
    return '<' + h + '>';
  }
  function pdfStr(s) { return /^[\x20-\x7e]*$/.test(s) ? '(' + s.replace(/[\\()]/g, '\\$&') + ')' : hex16(s); }
  function toFDF(vals) {
    var parts = Object.keys(vals || {}).map(function (k) {
      var v = vals[k], vv;
      if (v === true) vv = '/Yes'; else if (v === false) vv = '/Off';
      else if (Array.isArray(v)) vv = '[' + v.map(function (x) { return pdfStr(String(x)); }).join(' ') + ']';
      else vv = pdfStr(String(v == null ? '' : v));
      return '<< /T ' + pdfStr(k) + ' /V ' + vv + ' >>';
    });
    return '%FDF-1.2\n%âãÏÓ\n1 0 obj\n<< /FDF << /Fields [\n' + parts.join('\n') + '\n] >> >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n';
  }
  function readPdfString(s, i) {
    /* s[i] is "(" or "<"; returns { v, end } */
    if (s[i] === '<') {
      var j = s.indexOf('>', i), hx = s.slice(i + 1, j).replace(/\s+/g, '');
      var bytes = [];
      for (var k = 0; k < hx.length; k += 2) bytes.push(parseInt(hx.substr(k, 2) || '0', 16));
      return { v: decodeBytes(bytes), end: j + 1 };
    }
    var depth = 0, out = [], p = i;
    for (; p < s.length; p++) {
      var c = s[p];
      if (c === '\\') {
        var nx = s[++p];
        var map = { n: 10, r: 13, t: 9, b: 8, f: 12 };
        if (map[nx] != null) out.push(map[nx]);
        else if (/[0-7]/.test(nx)) { var oc = nx; while (oc.length < 3 && /[0-7]/.test(s[p + 1])) oc += s[++p]; out.push(parseInt(oc, 8) & 255); }
        else if (nx === '\r' || nx === '\n') { if (nx === '\r' && s[p + 1] === '\n') p++; }
        else out.push(nx.charCodeAt(0) & 255);
        continue;
      }
      if (c === '(') { depth++; if (depth === 1) continue; }
      if (c === ')') { depth--; if (depth === 0) break; }
      out.push(c.charCodeAt(0) & 255);
    }
    return { v: decodeBytes(out), end: p + 1 };
  }
  function decodeBytes(b) {
    if (b[0] === 0xfe && b[1] === 0xff) { var s = ''; for (var i = 2; i + 1 < b.length; i += 2) s += String.fromCharCode((b[i] << 8) | b[i + 1]); return s; }
    if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) { try { return new TextDecoder('utf-8').decode(new Uint8Array(b.slice(3))); } catch (e) {} }
    return String.fromCharCode.apply(null, b);
  }
  function fromFDF(text) {
    var s = typeof text === 'string' ? text : decodeBytes(Array.from(u8(text)));
    if (!/%FDF-/.test(s.slice(0, 1024))) throw new Error('This is not an FDF file.');
    var out = {}, re = /\/T\s*([(<])/g, m;
    while ((m = re.exec(s))) {
      var t = readPdfString(s, m.index + m[0].length - 1);
      var rest = s.slice(t.end), vm = /^\s*\/V\s*(\/[^\s/>\]]+|[(<\[])/.exec(rest);
      re.lastIndex = t.end;
      if (!vm) continue;
      var at = t.end + vm.index + vm[0].length - vm[1].length;
      if (vm[1][0] === '/') out[t.v] = vm[1] === '/Off' ? false : vm[1] === '/Yes' || vm[1] === '/On' ? true : vm[1].slice(1);
      else if (vm[1] === '[') {
        var arr = [], p = at + 1;
        while (p < s.length && s[p] !== ']') { if (s[p] === '(' || s[p] === '<') { var x = readPdfString(s, p); arr.push(x.v); p = x.end; } else p++; }
        out[t.v] = arr;
      } else out[t.v] = readPdfString(s, at).v;
    }
    return out;
  }
  function csvCell(v) { v = valText(v); return /[",\n\r]/.test(v) || /^[=+\-@]/.test(v) ? '"' + (/^[=+\-@]/.test(v) ? "'" : '') + v.replace(/"/g, '""') + '"' : v; }
  function toCSV(vals, names) {
    names = names || Object.keys(vals || {});
    return names.map(csvCell).join(',') + '\r\n' + names.map(function (n) { return csvCell(vals[n]); }).join(',') + '\r\n';
  }
  function parseCSV(text) {
    var rows = [], row = [], cell = '', q = false, s = String(text || '').replace(/^﻿/, '');
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
      if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    rows = rows.filter(function (r) { return r.some(function (x) { return x.trim(); }); });
    if (!rows.length) return { columns: [], rows: [] };
    var cols = rows[0].map(function (x) { return x.trim(); });
    return { columns: cols, rows: rows.slice(1).map(function (r) { var o = {}; cols.forEach(function (c, i) { if (c && !/^(__proto__|constructor|prototype)$/.test(c)) o[c] = r[i] == null ? '' : r[i]; }); return o; }) };
  }
  function fromCSV(text) { var t = parseCSV(text); return t.rows[0] || {}; }

  /* bulkFill(bytes, table | csvText, opts) → { files: [{ name, bytes, row }], summary, report } — Create many's mail-merge
     (LE.pdfBulk.mailMerge): one PDF per row, columns matched to field names, optional flatten and file names. */
  async function bulkFill(input, table, opts) {
    opts = opts || {};
    if (!LE.pdfBulk || !LE.pdfBulk.mailMerge) throw new Error('Create many is not loaded.');
    var t = typeof table === 'string' ? parseCSV(table) : table;
    var rows = Array.isArray(t) ? t : t.rows;
    if (!rows || !rows.length) throw new Error('The table has no rows.');
    return LE.pdfBulk.mailMerge(u8(input), rows, { flatten: !!opts.flatten, namePattern: opts.namePattern || '', onProgress: opts.onProgress, signal: opts.signal });
  }

  /* ---------- auto-detect ---------- */
  function mul(m, n) { return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; }
  function ap(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }

  /* Lines and rectangles the page paints (viewport space): { h: [{x1,x2,y}], v: [{y1,y2,x}], rects: [{x,y,w,h,filled}] } */
  async function vectors(page, vp) {
    var OPS = global.pdfjsLib.OPS;
    var ol = await page.getOperatorList();
    var fn = ol.fnArray, args = ol.argsArray;
    var ctm = vp.transform.slice(), stack = [];
    var path = null, out = { h: [], v: [], rects: [] };
    var PAINT = {};
    ['stroke', 'closeStroke', 'fill', 'eoFill', 'fillStroke', 'eoFillStroke', 'closeFillStroke', 'closeEOFillStroke'].forEach(function (k) { if (OPS[k] != null) PAINT[OPS[k]] = /fill/i.test(k) && !/Stroke/.test(k) ? 'fill' : 'stroke'; });
    function seg(a, b) {
      var dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]);
      if (dy < 1.2 && dx >= 8) out.h.push({ x1: Math.min(a[0], b[0]), x2: Math.max(a[0], b[0]), y: (a[1] + b[1]) / 2 });
      else if (dx < 1.2 && dy >= 6) out.v.push({ y1: Math.min(a[1], b[1]), y2: Math.max(a[1], b[1]), x: (a[0] + b[0]) / 2 });
    }
    /* A closed four-sided path with straight, upright sides is a rectangle, however it was drawn. */
    function asRect(pts) {
      if (pts.length === 5 && Math.abs(pts[4][0] - pts[0][0]) < 0.6 && Math.abs(pts[4][1] - pts[0][1]) < 0.6) pts = pts.slice(0, 4);
      if (pts.length !== 4) return null;
      for (var i = 0; i < 4; i++) { var p = pts[i], q = pts[(i + 1) % 4]; if (Math.abs(p[0] - q[0]) > 0.6 && Math.abs(p[1] - q[1]) > 0.6) return null; }
      return pts;
    }
    function commit(kind) {
      if (!path) return;
      path.subs.forEach(function (sub) {
        var q = !sub.curve && (sub.closed || sub.pts.length === 5) ? asRect(sub.pts) : null;
        if (q) { path.rects.push(q); return; }
        for (var i = 0; i + 1 < sub.pts.length; i++) if (!sub.pts[i + 1].c) path.segs.push([sub.pts[i], sub.pts[i + 1]]);
      });
      path.rects.forEach(function (r) {
        var x = Math.min(r[0][0], r[1][0], r[2][0], r[3][0]), X = Math.max(r[0][0], r[1][0], r[2][0], r[3][0]);
        var y = Math.min(r[0][1], r[1][1], r[2][1], r[3][1]), Y = Math.max(r[0][1], r[1][1], r[2][1], r[3][1]);
        var w = X - x, h = Y - y;
        if (h <= 2.6 && w >= 8) out.h.push({ x1: x, x2: X, y: (y + Y) / 2 });
        else if (w <= 2.6 && h >= 6) out.v.push({ y1: y, y2: Y, x: (x + X) / 2 });
        else if (w > 2.6 && h > 2.6) {
          out.rects.push({ x: x, y: y, w: w, h: h, filled: kind === 'fill' });
          /* a table's outer frame: its edges are the first and last rules of the grid */
          if (kind !== 'fill' && (w >= vp.width * 0.62 || h >= 160)) { out.h.push({ x1: x, x2: X, y: y }, { x1: x, x2: X, y: Y }); out.v.push({ y1: y, y2: Y, x: x }, { y1: y, y2: Y, x: X }); }
        }
      });
      path.segs.forEach(function (s) { seg(s[0], s[1]); });
      path = null;
    }
    for (var i = 0; i < fn.length; i++) {
      var op = fn[i], a = args[i];
      if (op === OPS.save) stack.push(ctm.slice());
      else if (op === OPS.restore) { if (stack.length) ctm = stack.pop(); }
      else if (op === OPS.transform) ctm = mul(ctm, a);
      else if (op === OPS.paintFormXObjectBegin) { stack.push(ctm.slice()); if (a && a[0]) ctm = mul(ctm, a[0]); }
      else if (op === OPS.paintFormXObjectEnd) { if (stack.length) ctm = stack.pop(); }
      else if (op === OPS.constructPath) {
        path = path || { rects: [], segs: [], subs: [] };
        var ops = a[0], co = a[1], c = 0, sub = path.subs[path.subs.length - 1] || null;
        for (var j = 0; j < ops.length; j++) {
          var o = ops[j];
          if (o === OPS.rectangle) {
            var x0 = co[c], y0 = co[c + 1], w0 = co[c + 2], h0 = co[c + 3]; c += 4;
            path.rects.push([ap(ctm, x0, y0), ap(ctm, x0 + w0, y0), ap(ctm, x0 + w0, y0 + h0), ap(ctm, x0, y0 + h0)]);
            sub = null;
          } else if (o === OPS.moveTo) { sub = { pts: [ap(ctm, co[c], co[c + 1])], curve: false, closed: false }; path.subs.push(sub); c += 2; }
          else if (o === OPS.lineTo) { var nx = ap(ctm, co[c], co[c + 1]); c += 2; if (sub) sub.pts.push(nx); }
          else if (o === OPS.curveTo) { if (sub) { sub.curve = true; var cp = ap(ctm, co[c + 4], co[c + 5]); cp.c = 1; sub.pts.push(cp); } c += 6; }
          else if (o === OPS.curveTo2 || o === OPS.curveTo3) { if (sub) { sub.curve = true; var cq = ap(ctm, co[c + 2], co[c + 3]); cq.c = 1; sub.pts.push(cq); } c += 4; }
          else if (o === OPS.closePath) { if (sub && sub.pts.length) { sub.pts.push(sub.pts[0]); sub.closed = true; sub = { pts: [sub.pts[0]], curve: false, closed: false }; path.subs.push(sub); } }
        }
      } else if (PAINT[op]) commit(PAINT[op]);
      else if (op === OPS.endPath) path = null;
    }
    return out;
  }
  function textItems(tc, vp) {
    var Util = global.pdfjsLib.Util, items = [];
    (tc.items || []).forEach(function (it) {
      if (!it || !it.str) return;
      var tx = Util.transform(vp.transform, it.transform);
      var h = Math.hypot(tx[2], tx[3]) || it.height || 8;
      var w = (it.width || 0) * vp.scale;
      if (Math.abs(tx[1]) > 0.01 * Math.abs(tx[0]) + 0.01) return;   /* rotated text is not a label row */
      items.push({ str: it.str, x: tx[4], y: tx[5] - h, w: w, h: h });
    });
    return items;
  }
  function merge(lines, key1, key2, at) {
    lines.sort(function (a, b) { return a[at] - b[at] || a[key1] - b[key1]; });
    var out = [];
    lines.forEach(function (l) {
      var last = out[out.length - 1];
      if (last && Math.abs(last[at] - l[at]) < 1.6 && l[key1] <= last[key2] + 2) { last[key2] = Math.max(last[key2], l[key2]); return; }
      out.push(Object.assign({}, l));
    });
    return out;
  }
  function overlap(a, b) {
    var x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    var y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    return x * y;
  }
  function iou(a, b) { var o = overlap(a, b); return o / Math.max(1, a.w * a.h + b.w * b.h - o); }
  function textIn(items, r) { return items.filter(function (t) { return overlap(t, r) > Math.min(t.w * t.h, r.w * r.h) * 0.3; }); }
  function labelFor(items, r) {
    var cy = r.y + r.h / 2, best = null, bd = 1e9;
    items.forEach(function (t) {
      if (/^_+$/.test(t.str.trim()) || !t.str.trim()) return;
      var tcy = t.y + t.h / 2;
      if (Math.abs(tcy - cy) < Math.max(r.h, t.h) * 0.75 && t.x + t.w <= r.x + 6 && r.x - (t.x + t.w) < 220) { var d1 = r.x - (t.x + t.w); if (d1 < bd) { bd = d1; best = t; } }
    });
    if (!best) items.forEach(function (t) {
      if (!t.str.trim() || /^_+$/.test(t.str.trim())) return;
      if (t.y + t.h <= r.y + 2 && r.y - (t.y + t.h) < 26 && t.x < r.x + r.w && t.x + t.w > r.x) { var d2 = 300 + r.y - (t.y + t.h); if (d2 < bd) { bd = d2; best = t; } }
    });
    return best ? nameFromLabel(best.str.replace(/_+/g, ' ')) : '';
  }

  /* detect(pdfjsDoc, pageIndex, { existing: [rect] }) → [{ type, rect, name, source }] (viewport space at scale 1). */
  async function detect(pdf, pageIndex, opts) {
    opts = opts || {};
    var page = await pdf.getPage(pageIndex + 1);
    try {
      var vp = page.getViewport({ scale: 1 });
      var vec = await vectors(page, vp);
      var items = textItems(await page.getTextContent(), vp);
      var H = merge(vec.h, 'x1', 'x2', 'y'), V = merge(vec.v, 'y1', 'y2', 'x');
      var sug = [];
      var push = function (s) {
        if (s.rect.w < 8 || s.rect.h < 6 || s.rect.x < -2 || s.rect.y < -2 || s.rect.x + s.rect.w > vp.width + 2 || s.rect.y + s.rect.h > vp.height + 2) return;
        s.rect = { x: r2(s.rect.x), y: r2(s.rect.y), w: r2(s.rect.w), h: r2(s.rect.h) };
        sug.push(s);
      };
      /* 1. Table cells: between two stacked lines, split by the verticals that span them. */
      var usedH = {};
      H.forEach(function (a, ai) {
        var below = null;
        H.forEach(function (b, bi) {
          if (b.y - a.y < 10 || b.y - a.y > 90) return;
          if (Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1) < 30) return;
          if (!below || b.y < below.l.y) below = { l: b, i: bi };
        });
        if (!below) return;
        var b = below.l, ox1 = Math.max(a.x1, b.x1), ox2 = Math.min(a.x2, b.x2);
        var xs = V.filter(function (v) { return v.x >= ox1 - 2 && v.x <= ox2 + 2 && v.y1 <= a.y + 2 && v.y2 >= b.y - 2; }).map(function (v) { return v.x; }).sort(function (p, q) { return p - q; });
        xs = xs.filter(function (x, i) { return !i || x - xs[i - 1] > 3; });
        if (xs.length < 2) return;
        usedH[ai] = usedH[below.i] = 1;
        for (var k = 0; k + 1 < xs.length; k++) {
          var cell = { x: xs[k] + 1.5, y: a.y + 1.5, w: xs[k + 1] - xs[k] - 3, h: b.y - a.y - 3 };
          if (cell.w < 14) continue;
          if (textIn(items, cell).length) continue;
          var sq = cell.w < 24 && cell.h < 24 && Math.abs(cell.w - cell.h) < 4;
          var nm = labelFor(items, cell);
          push({ type: sq ? 'checkbox' : guessType(nm), rect: cell, name: nm, source: 'cell' });
        }
      });
      /* 2. Boxes: rectangles drawn on the page, empty inside; small squares are tick boxes. */
      vec.rects.forEach(function (r) {
        if (r.w > vp.width * 0.9 && r.h > vp.height * 0.5) return;
        var sq = r.w >= 6 && r.w <= 22 && Math.abs(r.w - r.h) < 3;
        if (!sq && (r.h < 12 || r.h > 120 || r.w < 36)) return;
        var inner = { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 };
        if (textIn(items, inner).length) return;
        if (sq) {
          var right = items.filter(function (t) { return Math.abs(t.y + t.h / 2 - (r.y + r.h / 2)) < 8 && t.x >= r.x + r.w - 1 && t.x - (r.x + r.w) < 40; })[0];
          push({ type: 'checkbox', rect: inner, name: right ? nameFromLabel(right.str) : '', source: 'box' });
        } else {
          var nm2 = labelFor(items, inner);
          push({ type: r.h > 40 ? 'text' : guessType(nm2), multiline: r.h > 40, rect: inner, name: nm2, source: 'box' });
        }
      });
      /* 3. Answer lines: horizontal rules not part of a table, with room above. */
      H.forEach(function (l, i) {
        if (usedH[i] || l.x2 - l.x1 < 36 || l.x2 - l.x1 > vp.width * 0.97) return;
        var span = { x: l.x1, y: l.y - 20, w: l.x2 - l.x1, h: 19 };
        var over = items.filter(function (t) { return overlap(t, span) > 0 && !/^_+$/.test(t.str.trim()); });
        var covered = over.reduce(function (s, t) { return s + Math.max(0, Math.min(t.x + t.w, span.x + span.w) - Math.max(t.x, span.x)); }, 0);
        if (covered > span.w * 0.45) return;   /* underlined text, not a blank */
        var top = l.y - 18;
        over.forEach(function (t) { if (t.y + t.h < l.y - 4) top = Math.max(top, t.y + t.h + 1); });
        var h = clamp(l.y - top - 1, 10, 20);
        var nm3 = labelFor(items, { x: l.x1, y: l.y - h, w: l.x2 - l.x1, h: h });
        push({ type: guessType(nm3), rect: { x: l.x1, y: l.y - h - 1, w: l.x2 - l.x1, h: h }, name: nm3, source: 'line' });
      });
      /* 4. "Name: ________" typed as underscores. */
      items.forEach(function (t) {
        var re = /_{3,}/g, m;
        var cw = t.w / Math.max(1, t.str.length);
        while ((m = re.exec(t.str))) {
          var x = t.x + m.index * cw, w = m[0].length * cw;
          if (w < 24) continue;
          var before = t.str.slice(0, m.index).trim();
          var r = { x: x, y: t.y - 2, w: w, h: clamp(t.h + 4, 12, 20) };
          var nm4 = before ? nameFromLabel(before.split(/_{3,}/).pop()) : labelFor(items, r);
          push({ type: guessType(nm4), rect: r, name: nm4, source: 'underscore' });
        }
      });
      /* 5. "Label:" with empty room to its right. */
      items.forEach(function (t) {
        var s = t.str.trim();
        if (!/[:：]$/.test(s) || s.length > 48 || s.length < 2) return;
        var cy = t.y + t.h / 2, x0 = t.x + t.w + 4;
        var next = items.filter(function (o) { return o !== t && o.x >= x0 - 1 && Math.abs(o.y + o.h / 2 - cy) < t.h * 0.7; }).sort(function (a, b) { return a.x - b.x; })[0];
        var x1 = next ? next.x - 6 : vp.width - 36;
        if (x1 - x0 < 48) return;
        var h = clamp(t.h * 1.45, 13, 20);
        push({ type: guessType(s), rect: { x: x0, y: t.y + t.h - h + 2, w: Math.min(x1 - x0, 320), h: h }, name: nameFromLabel(s), source: 'label' });
      });
      /* Keep the best of overlapping suggestions, and none over fields that already exist. */
      var rank = { cell: 0, box: 1, line: 2, underscore: 3, label: 4 };
      sug.sort(function (a, b) { return rank[a.source] - rank[b.source]; });
      var kept = [];
      sug.forEach(function (s) {
        if ((opts.existing || []).some(function (r) { return iou(r, s.rect) > 0.25 || overlap(r, s.rect) > s.rect.w * s.rect.h * 0.5; })) return;
        if (kept.some(function (k) { return iou(k.rect, s.rect) > 0.3 || overlap(k.rect, s.rect) > Math.min(k.rect.w * k.rect.h, s.rect.w * s.rect.h) * 0.6; })) return;
        kept.push(s);
      });
      kept.sort(function (a, b) { return Math.abs(a.rect.y - b.rect.y) > 6 ? a.rect.y - b.rect.y : a.rect.x - b.rect.x; });
      kept.forEach(function (s, i) { s.page = pageIndex; s.id = 'sg' + pageIndex + '-' + i; });
      return kept;
    } finally { page.cleanup(); }
  }

  /* A JavaScript audit: true when no object in the file carries a script, an additional action or an open action. */
  async function scriptFree(input) {
    await ready();
    var P = PL();
    var doc = await P.PDFDocument.load(u8(input).slice(0), { updateMetadata: false });
    var bad = [];
    doc.context.enumerateIndirectObjects().forEach(function (pair) {
      var o = pair[1];
      var dict = o instanceof P.PDFDict ? o : o && o.dict instanceof P.PDFDict ? o.dict : null;
      if (!dict) return;
      ['JS', 'JavaScript', 'AA', 'OpenAction'].forEach(function (k) { if (dict.has(N(k))) bad.push(pair[0].toString() + ' /' + k); });
      if (String(dict.get(N('S')) || '') === '/JavaScript') bad.push(pair[0].toString() + ' /S /JavaScript');
    });
    return { ok: !bad.length, found: bad };
  }

  LE.pdfForms = {
    version: 1,
    TYPES: TYPES,
    DATE_FORMATS: DATE_FORMATS,
    sanitize: sanitize,
    layoutRadio: layoutRadio,
    optionRect: optionRect,
    cleanName: cleanName,
    uniqueName: uniqueName,
    nameFromLabel: nameFromLabel,
    guessType: guessType,
    vpToPdf: vpToPdf,
    pdfToVp: pdfToVp,
    readFields: readFields,
    nameNear: function (items, rect) { return labelFor(items || [], rect); },
    writeFields: writeFields,
    flatten: flatten,
    fill: fill,
    values: values,
    toXFDF: toXFDF,
    fromXFDF: fromXFDF,
    toFDF: toFDF,
    fromFDF: fromFDF,
    toCSV: toCSV,
    fromCSV: fromCSV,
    parseCSV: parseCSV,
    bulkFill: bulkFill,
    detect: detect,
    scriptFree: scriptFree
  };
})(typeof window !== 'undefined' ? window : globalThis);
