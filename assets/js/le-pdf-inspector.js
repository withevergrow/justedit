/* JustEdit PDF Studio: the tool directory. It used to be the right-hand inspector (a second rail of 12 categories);
 * the PDF Studio now has one rail of seven (PS.IA in le-pdf-studio.js), so this file draws nothing. It keeps what other
 * modules and the tools search rely on: every tool as a card with words to find it by, grouped in the old categories, each
 * mapped to the rail item that holds it (PS.inspector.home), search, favourites and recently used kept on this device.
 * A card runs its tool (PS.setTool), opens the panel that holds it (PS.openPanel) or does the job at once (rotate, save).
 * A module can add cards with PS.inspector.add({ id, cat, title, desc, icon, run, keywords }).
 * Loaded with the first document (le-pdf-studio-lazy.js); nothing here is in the first load. */
(function (global) {
  'use strict';
  var PS = global.PS, LE = global.LE, d = document;
  if (!PS || !PS.panels || PS.inspector) return;
  var S = PS.S;
  var KEY = 'le-pdf-inspector', FAV = 'le-pdf-insp-favs', REC = 'le-pdf-insp-recent';
  function lsGet(k, def) { try { var v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mq(q) { return global.matchMedia ? global.matchMedia(q).matches : false; }
  function size() { return mq('(max-width: 767px)') ? 'phone' : mq('(max-width: 1023px)') ? 'tablet' : 'desktop'; }
  var STROKE = '<svg class="pi-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var OWN = {
    camera: '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.5" r="3.5"/>',
    ocr: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M8 9h8M8 12h8M8 15h5"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    starFill: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" fill="currentColor"/>',
    marks: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h6M10 17h4"/>',
    watermark: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.5 15.5l7-7" stroke-dasharray="2 2"/>',
    headfoot: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 6.5h8M8 17.5h8"/>',
    fold: '<path d="m9 6 6 6-6 6"/>',
    legal: '<path d="M12 3v18M7 21h10M5 7h14M12 5l-7 2M12 5l7 2"/><path d="M5 7l-3 7a3.5 3.5 0 0 0 6 0zM19 7l-3 7a3.5 3.5 0 0 0 6 0z"/>'
  };
  function ic(name) {
    if (OWN[name]) return STROKE + OWN[name] + '</svg>';
    return PS.icon ? PS.icon(name, 'pi-svg') : '';
  }
  function say(m) { if (PS.say) PS.say(m); }
  function hasDoc() { return !!(S.pages && S.pages.length); }
  function uids() { var u = PS.selectedUids ? PS.selectedUids() : []; if (!u.length && S.pages[S.current]) u = [S.pages[S.current].uid]; return u; }
  function panel(id, fallback) { return function () { if (PS.panels[id]) PS.openPanel(id); else if (fallback) fallback(); else say('That panel is not on this copy yet.'); }; }
  function tool(t) { return function () { PS.setTool(t); }; }
  function need(mod, fn) { return function () { var M = LE && LE.modules; if (M && M.need) M.need(mod).then(fn, function () { say('That did not download. Check your connection and try again.'); }); else fn(); }; }
  function clickAct(act) { return function () { var b = d.querySelector('.ps-top [data-act="' + act + '"]'); if (b) b.click(); }; }

  /* ---------- Categories and cards (data) ---------- */
  var CATS = [
    { id: 'home', label: 'Overview', icon: 'grid', desc: 'Favourites, recent tools and every category.' },
    { id: 'annotate', label: 'Annotate', icon: 'edit', desc: 'Text, highlights, drawing, shapes, comments and stamps.' },
    { id: 'pages', label: 'Pages', icon: 'pages', desc: 'Rotate, reorder, insert, delete, split and extract pages.' },
    { id: 'marks', label: 'Page marks', icon: 'hash', desc: 'Page numbers, watermarks, headers, footers and Bates numbers.' },
    { id: 'sign', label: 'Sign', icon: 'sign', desc: 'Your signature, initials, the date and check marks.' },
    { id: 'forms', label: 'Forms', icon: 'forms', desc: 'Fill in form fields, or place text where a form has none.' },
    { id: 'protect', label: 'Protect', icon: 'shield', desc: 'Passwords, redaction and removing hidden data.' },
    { id: 'text', label: 'Text & scans', icon: 'ocr', desc: 'Read the text of scanned pages, scan paper, find words.' },
    { id: 'convert', label: 'Convert', icon: 'convert', desc: 'Merge files and turn documents, slides and photos into pages.' },
    { id: 'export', label: 'Export', icon: 'export', desc: 'Save the PDF, export pages as images, compress.' },
    { id: 'office', label: 'Office', icon: 'checklist', desc: 'Invoices, comparisons, packs, workflows and bulk jobs.' },
    { id: 'legal', label: 'Legal', icon: 'legal', desc: 'Bates numbers, exhibits, redaction logs, PDF/A and compare.' }
  ];
  var CARDS = [
    /* Annotate */
    { id: 'select', cat: 'annotate', sec: 'Tools', title: 'Select and move', desc: 'Pick, move and resize what you added.', icon: 'pointer', run: tool('select'), k: 'pointer arrow move' },
    { id: 'text', cat: 'annotate', sec: 'Tools', title: 'Add text', desc: 'Click a page and type anywhere.', icon: 'text', run: tool('text'), k: 'type write' },
    { id: 'highlighter', cat: 'annotate', sec: 'Tools', title: 'Highlighter', desc: 'Mark lines like a felt pen.', icon: 'highlight', run: tool('highlighter'), k: 'marker' },
    { id: 'hlbox', cat: 'annotate', sec: 'Tools', title: 'Highlight box', desc: 'Drag a soft box over an area.', icon: 'hlbox', run: tool('hlbox'), k: 'highlight area' },
    { id: 'pen', cat: 'annotate', sec: 'Tools', title: 'Draw', desc: 'Free-hand ink with a pen or finger.', icon: 'pen', run: tool('pen'), k: 'ink freehand pen' },
    { id: 'eraser', cat: 'annotate', sec: 'Tools', title: 'Eraser', desc: 'Rub out ink you drew.', icon: 'eraser', run: tool('eraser'), k: 'erase rub' },
    { id: 'note', cat: 'annotate', sec: 'Tools', title: 'Comment', desc: 'Pin a note for a reader.', icon: 'note', run: tool('note'), k: 'note sticky comment' },
    { id: 'box', cat: 'annotate', sec: 'Shapes', title: 'Box', desc: 'Drag a rectangle on a page.', icon: 'square', run: tool('shape:rectangle'), k: 'rectangle shape' },
    { id: 'arrow', cat: 'annotate', sec: 'Shapes', title: 'Arrow', desc: 'Point at something that matters.', icon: 'arrow', run: tool('shape:arrow-line'), k: 'line pointer' },
    { id: 'stamps', cat: 'annotate', sec: 'Shapes', title: 'Stamps and icons', desc: 'Approved, Draft, Paid, icons and images.', icon: 'stamp', run: panel('graphics'), panel: true, k: 'stamp approved draft paid confidential sticker emoji image' },
    /* Pages */
    { id: 'organize', cat: 'pages', sec: 'Arrange', title: 'Organise pages', desc: 'Every page in a grid: drag to reorder.', icon: 'grid', run: function () { PS.openOrganizer(); }, k: 'reorder grid sort organize' },
    { id: 'rot-l', cat: 'pages', sec: 'Arrange', title: 'Rotate left', desc: 'The selected pages, a quarter turn.', icon: 'rotL', run: function () { PS.rotatePages(uids(), -90); }, k: 'turn anticlockwise' },
    { id: 'rot-r', cat: 'pages', sec: 'Arrange', title: 'Rotate right', desc: 'The selected pages, a quarter turn.', icon: 'rotR', run: function () { PS.rotatePages(uids(), 90); }, k: 'turn clockwise' },
    { id: 'reverse', cat: 'pages', sec: 'Arrange', title: 'Reverse order', desc: 'Last page first.', icon: 'reverse', run: function () { PS.reorderAll(LE.pdf.order.reverse(S.pages), 'Reverse'); say('Order reversed'); }, k: 'flip order backwards' },
    { id: 'dup', cat: 'pages', sec: 'Add or remove', title: 'Duplicate', desc: 'Copy the selected pages.', icon: 'copy', run: function () { PS.duplicatePages(uids()); }, k: 'copy clone' },
    { id: 'blank', cat: 'pages', sec: 'Add or remove', title: 'Insert blank page', desc: 'After this page, the same size.', icon: 'blank', run: function () { PS.insertBlank('same'); }, k: 'empty add page' },
    { id: 'from-file', cat: 'pages', sec: 'Add or remove', title: 'Insert from a file', desc: 'Pages from a PDF, document or photo.', icon: 'filePlus', run: function () { PS.pickFiles(PS.ACCEPT_ANY, true).then(function (f) { if (f.length) PS.addFiles(f, { at: S.current + 1 }); }); }, k: 'add import merge' },
    { id: 'delete', cat: 'pages', sec: 'Add or remove', title: 'Delete pages', desc: 'The selected pages. Undo brings them back.', icon: 'trash', run: function () { PS.deletePages(uids()); }, k: 'remove' },
    { id: 'extract', cat: 'pages', sec: 'Split', title: 'Extract pages', desc: 'The selected pages as a new PDF.', icon: 'scissors', run: function () { if (PS.extractSelected) PS.extractSelected(); }, k: 'save selection' },
    { id: 'split', cat: 'pages', sec: 'Split', title: 'Split by ranges', desc: 'Type ranges; each becomes its own PDF.', icon: 'scissors', run: panel('pages'), panel: true, k: 'split ranges separate' },
    /* Page marks */
    { id: 'page-numbers', cat: 'marks', title: 'Page numbers', desc: 'Number every page, in the style you choose.', icon: 'hash', run: panel('marks'), panel: true, k: 'numbering' },
    { id: 'watermark', cat: 'marks', title: 'Watermark', desc: 'Text or a logo across every page.', icon: 'watermark', run: panel('marks'), panel: true, k: 'draft confidential' },
    { id: 'header-footer', cat: 'marks', title: 'Header and footer', desc: 'A line of text at the top or bottom.', icon: 'headfoot', run: panel('marks'), panel: true, k: 'header footer' },
    { id: 'bates', cat: 'marks', title: 'Bates numbering', desc: 'Legal numbering with a prefix.', icon: 'hash', run: panel('marks'), panel: true, k: 'legal' },
    /* Sign */
    { id: 'signature', cat: 'sign', title: 'Signature', desc: 'Draw, type or upload yours, then place it.', icon: 'sign', run: panel('sign'), panel: true, k: 'sign autograph' },
    { id: 'initials', cat: 'sign', title: 'Initials', desc: 'Short version of your signature.', icon: 'sign', run: panel('sign'), panel: true, k: 'initial' },
    { id: 'date', cat: 'sign', title: 'Date', desc: 'Today’s date where you click.', icon: 'calendar', run: tool('date'), k: 'today' },
    { id: 'check', cat: 'sign', title: 'Check mark', desc: 'Tick a box on a printed form.', icon: 'check', run: tool('check'), k: 'tick checkbox' },
    /* Forms */
    { id: 'fill', cat: 'forms', title: 'Fill this form', desc: 'Type into the form’s own fields.', icon: 'forms', run: panel('forms'), panel: true, k: 'fill fields acroform' },
    { id: 'form-text', cat: 'forms', title: 'Type on a flat form', desc: 'Click a line and type on a scanned form.', icon: 'text', run: tool('text'), k: 'flat scanned fill' },
    /* Protect */
    { id: 'protect', cat: 'protect', title: 'Password and permissions', desc: 'Lock the file or limit printing and copying.', icon: 'lock', run: panel('security'), panel: true, k: 'password encrypt lock security' },
    { id: 'clean', cat: 'protect', title: 'Remove hidden data', desc: 'Author, history, comments and other leftovers.', icon: 'shield', run: panel('security'), panel: true, k: 'metadata scrub privacy sanitize' },
    { id: 'redact', cat: 'protect', title: 'Redact', desc: 'Black out text for good when you save.', icon: 'redact', run: tool('redact'), k: 'black out censor' },
    { id: 'whiteout', cat: 'protect', title: 'Whiteout', desc: 'Cover something with white.', icon: 'whiteout', run: tool('whiteout'), k: 'cover hide' },
    /* Text & scans */
    { id: 'ocr', cat: 'text', title: 'Read text of scans', desc: 'Make scanned pages searchable and copyable.', icon: 'ocr', run: panel('scan'), panel: true, k: 'ocr recognise recognize scan text' },
    { id: 'camera', cat: 'text', title: 'Scan with the camera', desc: 'Paper to a clean, straight PDF.', icon: 'camera', run: need('scan', function () { if (PS.scan && PS.scan.open) PS.scan.open(); }), k: 'camera photo paper' },
    { id: 'find', cat: 'text', title: 'Find in document', desc: 'Search the words on every page.', icon: 'search', run: clickAct('find'), k: 'search find words' },
    /* Convert */
    { id: 'merge', cat: 'convert', title: 'Merge files', desc: 'Add PDFs, documents or photos at the end.', icon: 'merge', run: function () { PS.pickFiles(PS.ACCEPT_ANY, true).then(function (f) { if (f.length) PS.addFiles(f); }); }, k: 'combine join append' },
    { id: 'convert', cat: 'convert', title: 'Word, slides and sheets', desc: 'Turn office files into PDF pages.', icon: 'convert', run: panel('convert'), panel: true, k: 'docx pptx xlsx word powerpoint excel' },
    { id: 'images', cat: 'convert', title: 'Images to PDF', desc: 'Photos and scans as pages.', icon: 'images', run: panel('convert'), panel: true, k: 'jpg png photos' },
    /* Export */
    { id: 'save', cat: 'export', title: 'Save PDF', desc: 'Download the edited PDF.', icon: 'download', run: function () { if (PS.save) PS.save(); }, k: 'download export save' },
    { id: 'export', cat: 'export', title: 'Export options', desc: 'Pages as images, compression, a copy.', icon: 'export', run: panel('export'), panel: true, k: 'png jpg compress' },
    /* Office */
    { id: 'office', cat: 'office', title: 'Office kit', desc: 'Fill from your details, compare, packs, workflows.', icon: 'checklist', run: panel('office'), panel: true, k: 'compare pack workflow fingerprint stamps summary' },
    { id: 'docs', cat: 'office', title: 'Invoices and quotes', desc: 'Make one, or pull tables out of a PDF.', icon: 'receipt', run: panel('docs'), panel: true, k: 'invoice quote business tables' },
    { id: 'bulk', cat: 'office', title: 'Bulk jobs', desc: 'Protect, split, watermark or compress many files.', icon: 'lock', run: panel('bulk'), panel: true, k: 'batch many files mail merge' }
  ];
  var EXTRA = [];   /* PS.inspector.add() */
  var COVERED = { edit: 1, pages: 1, tools: 1, marks: 1, graphics: 1, edittext: 1, sign: 1, forms: 1, security: 1, scan: 1, convert: 1, export: 1, office: 1, docs: 1, bulk: 1 };
  /* Panels nobody made a card for (a module that arrived later) get one under More. */
  function autoCards() {
    return Object.keys(PS.panels).filter(function (id) { var p = PS.panels[id]; return !COVERED[id] && p && p.title && !EXTRA.some(function (c) { return c.panelId === id; }); }).map(function (id) {
      var p = PS.panels[id];
      return { id: 'panel-' + id, cat: 'more', title: p.title, desc: p.desc || p.summary || 'Opens ' + p.title + '.', icon: p.icon || 'tools', run: panel(id), panel: true, panelId: id, auto: true };
    });
  }
  function allCards() { return CARDS.concat(EXTRA, autoCards()); }
  function cats() {
    var list = CATS.slice(), cards = allCards(), have = {};
    cards.forEach(function (c) { have[c.cat] = (have[c.cat] || 0) + 1; });
    Object.keys(have).forEach(function (k) { if (!list.some(function (c) { return c.id === k; })) list.push({ id: k, label: k === 'more' ? 'More' : k.charAt(0).toUpperCase() + k.slice(1), icon: k === 'more' ? 'more' : 'tools', desc: k === 'more' ? 'Panels added on this copy.' : '' }); });
    return list.map(function (c) { return Object.assign({ n: have[c.id] || 0 }, c); });
  }
  function card(id) { var l = allCards(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function catOf(id) { var l = cats(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }

  /* ---------- Favourites, recent ---------- */
  function list(k) { var v = lsGet(k, []); return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string'; }) : []; }
  function isFav(id) { return list(FAV).indexOf(id) >= 0; }
  function setFav(id, on) { var l = list(FAV).filter(function (x) { return x !== id; }); if (on) l.unshift(id); lsSet(FAV, l.slice(0, 30)); }
  function touch(id) { var l = [id].concat(list(REC).filter(function (x) { return x !== id; })).slice(0, 6); lsSet(REC, l); }

  /* ---------- Search ---------- */
  function words(s) { return String(s || '').toLowerCase(); }
  function search(q) {
    var toks = words(q).split(/\s+/).filter(Boolean);
    if (!toks.length) return [];
    return allCards().map(function (c, i) {
      var cat = catOf(c.cat), total = 0;
      for (var t = 0; t < toks.length; t++) {
        var tok = toks[t], title = words(c.title), at = title.indexOf(tok), sc;
        if (at === 0) sc = 0; else if (at > 0) sc = /\s/.test(title.charAt(at - 1)) ? 1 : 2;
        else if (words(c.k).indexOf(tok) >= 0) sc = 3;
        else if (cat && words(cat.label).indexOf(tok) >= 0) sc = 4;
        else if (words(c.desc).indexOf(tok) >= 0) sc = 5;
        else return null;
        total += sc;
      }
      return { c: c, s: total, i: i };
    }).filter(Boolean).sort(function (a, b) { return a.s - b.s || a.i - b.i; }).map(function (o) { return o.c; });
  }

  /* Where each old category now lives: the rail item of PS.IA. */
  var HOME = { home: 'tools', annotate: 'edit', pages: 'pages', marks: 'pages', sign: 'sign', forms: 'fill', protect: 'protect', text: 'convert', convert: 'convert', export: 'tools', office: 'tools', legal: 'tools', create: 'tools', more: 'tools' };
  function homeOfCat(id) { return HOME[id] || 'tools'; }

  function run(id) {
    var c = card(id); if (!c) return;
    if (!hasDoc() && !c.noDoc) { say('Open a PDF first.'); return; }
    touch(id);
    try { c.run(); } catch (e) { console.error(e); say('That did not work. Try again.'); }
  }

  PS.inspector = {
    add: function (c) { if (!c || !c.id || typeof c.run !== 'function') return false; EXTRA = EXTRA.filter(function (x) { return x.id !== c.id; }); EXTRA.push(Object.assign({ cat: 'more', icon: 'tools', desc: '' }, c)); return true; },
    cats: function () { return cats().map(function (c) { return c.id; }); },
    cards: function (catId) { return allCards().filter(function (c) { return !catId || c.cat === catId; }).map(function (c) { return c.id; }); },
    describe: function (id) { var c = card(id) || catOf(id); return c ? { id: c.id, title: c.title || c.label, desc: c.desc || '', cat: c.cat || null, home: homeOfCat(c.cat || c.id), panel: !!c.panel } : null; },
    home: function (id) { var c = card(id); return homeOfCat(c ? c.cat : id); },
    search: function (q) { return search(String(q || '').trim()).map(function (c) { return c.id; }); },
    favourites: function () { return list(FAV).filter(function (id) { return !!card(id); }); },
    recent: function () { return list(REC).filter(function (id) { return !!card(id); }); },
    setFavourite: function (id, on) { setFav(id, !!on); },
    run: run,
    /* Kept so older callers do not throw: there is no panel to open any more. */
    open: function () {}, isOpen: function () { return false; }, cat: function (id) { return id || 'home'; }, refresh: function () {}
  };
})(window);
