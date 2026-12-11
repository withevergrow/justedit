/* JustEdit: the quick search inside the Design Studio and the PDF Studio ("/", Ctrl+K or Cmd+K, the Search button).
   Loaded by assets/js/app.js the first time it opens in a studio; off the studios the site search in app.js is used.
   It only lists what the studio it opens in can do: the Design Studio's tools, apps, makers, templates, photos, vectors,
   fonts and help, or the PDF Studio's tools, pages and help. Never both.
   Words are understood like the pet's Ask box (le-studio-pets.js): stems, synonyms and phrases, and typos within one or
   two letters. Exact names and phrases rank first ("text behind image" finds Text behind a photo first).
   Photos and Vectors reuse the studio's own searches: the free photo library (le-studio-stock.js, on this device) and
   Elements (le-studio-elements.js: icons, shapes, stickers, emoji). Searches stay on this device.
   API: window.LEStudioSearch.open(q?), .close(), .isOpen(), .scope(), .results() (for tests). */
(function () {
  'use strict';
  if (window.LEStudioSearch) return;
  var LE = window.LE = window.LE || {};
  var d = document;
  var ROOT = d.documentElement.getAttribute('data-root') || '';

  function scope() { return d.getElementById('ps-app') && window.PS ? 'pdf' : window.LEStudio ? 'design' : ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function need(id) { var M = LE.modules; return M && M.need ? M.need(id) : Promise.reject(new Error('no loader')); }
  function lsGet(k, def) { try { var v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: recent searches are optional */ } }
  function coarse() { return !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches); }

  /* ---------- Words: stems, synonyms, phrases and typo tolerance ---------- */
  var STOP = ' a an the i to of in on for is it my me how do can you with and or this that what where please want would like be get some your am are at by from so just use new put set make'.split(' ').reduce(function (o, w) { o[w] = 1; return o; }, {});
  var SYN = { pic: 'photo', pics: 'photo', picture: 'photo', pictures: 'photo', image: 'photo', images: 'photo', img: 'photo', photograph: 'photo', photos: 'photo',
    colour: 'color', colours: 'color', colors: 'color', bg: 'background', backdrop: 'background', erase: 'remove', delete: 'remove', rid: 'remove',
    words: 'text', writing: 'text', letters: 'text', lettering: 'text', heading: 'text', headline: 'text', title: 'text', caption: 'text', typography: 'text',
    save: 'download', export: 'download', typeface: 'font', fonts: 'font', vector: 'icon', vectors: 'icon', icons: 'icon', graphic: 'icon', graphics: 'icon',
    cutout: 'cut', transparent: 'remove', resize: 'size', dimensions: 'size', bigger: 'size', smaller: 'size', larger: 'size', template: 'template', layouts: 'template',
    sign: 'signature', autograph: 'signature', combine: 'merge', join: 'merge', compress: 'compress', shrink: 'compress', lock: 'password', encrypt: 'password' };
  function norm(s) { return String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function stem(w) {
    w = SYN[w] || w;
    if (w.length > 4) w = w.replace(/(ings|ing|ers|ed|es|s)$/, '');
    return SYN[w] || w;
  }
  function toks(s) { return norm(s).split(' ').filter(function (w) { return w && !STOP[w]; }).map(stem); }
  /* Edit distance with swapped neighbours counted once (optimal string alignment), stopping early past max. */
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var p2 = null, p = [], i, j;
    for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) {
      var cur = [i], low = i;
      for (j = 1; j <= b.length; j++) {
        var v = Math.min(p[j] + 1, cur[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
        cur[j] = v;
        if (v < low) low = v;
      }
      if (low > max) return max + 1;
      p2 = p; p = cur;
    }
    return p[b.length];
  }
  function has(list, w) { return list.indexOf(w) >= 0; }
  function pre(list, w) { for (var i = 0; i < list.length; i++) if (list[i].indexOf(w) === 0) return true; return false; }
  function near(list, w) {
    if (w.length < 4) return false;
    var max = w.length >= 8 ? 2 : 1;   /* as the site search: "invoice" is not "invite" */
    for (var i = 0; i < list.length; i++) if (list[i].length >= 3 && list[i].charAt(0) === w.charAt(0) && dist(w, list[i], max) <= max) return true;
    return false;
  }
  /* Everyday words for the same job, from the site's word table (assets/data/apps.json "words", scripts/build-apps.js):
     ALT[word] lists the other single words of its groups, so "backdrop" or "wallpaper" also reach a background maker. A
     word reached this way counts a little less than the word itself. Filled when apps.json arrives (loadGuides). */
  var ALT = {};
  function altsOf(w) { return ALT[w] || null; }
  function setWords(groups) {
    var out = {};
    (groups || []).forEach(function (g) {
      if (!Array.isArray(g)) return;
      var one = g.map(function (p) { var t = toks(p); return t.length === 1 ? t[0] : ''; }).filter(function (w) { return w && w.length > 1; });
      one.forEach(function (w) {
        var l = out[w] || (out[w] = []);
        one.forEach(function (x) { if (x !== w && l.indexOf(x) < 0 && l.length < 16) l.push(x); });
      });
    });
    ALT = out;
  }
  function inSet(set, list) { for (var i = 0; i < list.length; i++) if (set[list[i]]) return true; return false; }
  function prep(e) {
    e.tn = toks(e.name); e.tw = toks(e.words || ''); e.td = toks(e.desc || '');
    e.sn = {}; e.sw = {}; e.sd = {};
    e.tn.forEach(function (w) { e.sn[w] = 1; }); e.tw.forEach(function (w) { e.sw[w] = 1; }); e.td.forEach(function (w) { e.sd[w] = 1; });
    e.ph = ' ' + norm(e.name + ' ' + (e.words || '')) + ' ';
    e.all = ' ' + e.tn.concat(e.tw).join(' ') + ' ';
    e.nn = norm(e.name);
    return e;
  }
  /* How well an entry matches: name words count most, then its search words, then its description. The last word may be
     half typed (a prefix). A word within one or two letters counts too. Every word should match; with three or more words
     most of them will do. Then an exact name, a name that starts with the words, or the whole phrase in the name or
     search words, ranks above anything else. */
  function score(e, q, qt) {
    if (!qt.length) return 0;
    var s = 0, hit = 0;
    qt.forEach(function (w, i) {
      var last = i === qt.length - 1, b = 0;
      if (has(e.tn, w)) b = 10;
      else if (has(e.tw, w)) b = 6;
      else if (has(e.td, w)) b = 3;
      else if (last && w.length >= 2 && pre(e.tn, w)) b = 7;
      else if (last && w.length >= 3 && (pre(e.tw, w) || pre(e.td, w))) b = 3;
      else if (near(e.tn, w)) b = 6;
      else if (near(e.tw, w)) b = 3;
      else {
        /* the same job in other words: a name word 7, a search word 4, a description word 2 */
        var alt = altsOf(w);
        if (alt) { if (inSet(e.sn, alt)) b = 7; else if (inSet(e.sw, alt)) b = 4; else if (inSet(e.sd, alt)) b = 2; }
      }
      if (b) hit++;
      s += b;
    });
    var cov = hit / qt.length;
    if (cov < (qt.length >= 3 ? 0.6 : qt.length === 2 ? 0.5 : 1)) return 0;
    s *= cov * cov;
    var qn = norm(q);
    if (e.nn === qn) s += 60;
    else if (e.nn.indexOf(qn) === 0) s += 30;
    else if ((' ' + e.nn + ' ').indexOf(' ' + qn) >= 0) s += 18;
    if (qn.indexOf(' ') > 0 && e.ph.indexOf(' ' + qn + ' ') >= 0) s += 25;
    if (qt.length > 1 && e.all.indexOf(' ' + qt.join(' ') + ' ') >= 0) s += 25;
    return s + (e.boost || 0);
  }
  function rank(list, q, max) {
    var qt = toks(q);
    return list.map(function (e) { return { e: e, s: score(e, q, qt) }; }).filter(function (r) { return r.s > 0; })
      .sort(function (a, b) { return b.s - a.s; }).slice(0, max || 40).map(function (r) { r.e._s = r.s; return r.e; });
  }

  /* ---------- Icons ---------- */
  var SV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var IC = {
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-3.6-3.6"/>',
    tool: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L4 16.8V20h3.2l5.3-5.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
    app: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
    wand: '<path d="m4 20 11-11M14 4v2M19 9h2M17.5 5.5 19 4M12 7l5 5"/>',
    template: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h5M8 15h8"/>',
    photo: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 8"/>',
    vector: '<path d="M12 3 4 8v8l8 5 8-5V8z"/><circle cx="12" cy="12" r="2.4"/>',
    font: '<path d="M5 19 10.5 5h1L17 19M7.4 14h7.2"/><path d="M19 19v-5"/>',
    help: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 5.5v16M9 8h7"/>',
    tip: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    page: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
    out: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'
  };
  function ic(n) { return SV + (IC[n] || IC.tool) + '</svg>'; }

  /* ---------- What each studio offers ---------- */
  /* Design Studio tools and panels: [public tool name (le-studio.js TOOL_MAP) or 'cmd:<command>', name, one line, search words]. */
  var DESIGN_TOOLS = [
    ['cmd:photoTextBehind', 'Text behind a photo', 'Put a headline behind the person or subject', 'text behind image text behind photo text behind subject words behind person depth effect pop out behind object layered text cut out'],
    ['templates', 'Templates', 'Ready-made designs to start from', 'template layout start design idea ready made poster flyer post'],
    ['elements', 'Elements', 'Shapes, icons, stickers, frames and more', 'element shape icon sticker emoji frame line arrow illustration graphic'],
    ['text', 'Text', 'Add a heading, body text or a text style', 'add text heading title words type font style caption'],
    ['photos', 'Photos', 'Your photos and the free photo library', 'upload photo image picture add my photo'],
    ['free-photos', 'Free photos', 'Search the free photo library', 'stock photo free picture library'],
    ['background', 'Background', 'Page colour, gradients and textures', 'background page color gradient texture fill'],
    ['gradients', 'Gradient maker', 'Linear, radial and mesh gradients for a background', 'gradient maker gradient backgrounds generator ombre mesh linear radial background wallpaper backdrop colour blend fade'],
    ['photo', 'Edit photo', 'Adjust, filters and looks for a photo', 'edit photo adjust filter look enhance'],
    ['adjust', 'Adjust', 'Brightness, contrast, colour and blur', 'brightness contrast exposure saturation warmth sharpen blur adjust'],
    ['filters', 'Filters', 'One-tap moods for a photo', 'filter vintage black white mono moody'],
    ['looks', 'Looks', 'Saved colour grades and recipes', 'look grade recipe preset'],
    ['crop', 'Crop', 'Trim a photo to a shape or ratio', 'crop trim cut ratio'],
    ['cutout', 'Remove background', 'Lift the subject off its background', 'remove background cut out cutout erase background transparent isolate subject no background'],
    ['blur-background', 'Blur background', 'Soften what is behind the subject', 'blur background bokeh portrait depth soft'],
    ['effects', 'Effects', 'Shadows, outlines, curved text and poster type', 'effect shadow glow outline curve curved text neon poster type highlight'],
    ['fonts', 'Fonts', 'Every font, with previews', 'font typeface lettering handwriting serif script'],
    ['draw', 'Draw', 'Pens, markers and highlighters', 'draw pen brush sketch doodle marker freehand'],
    ['layers', 'Layers', 'Everything on the page, front to back', 'layer order front back behind lock hide'],
    ['position', 'Arrange', 'Align, order, rotate and flip', 'align arrange position rotate flip order distribute'],
    ['resize', 'Resize the design', 'Every social size, or your own', 'resize size dimension instagram story post facebook youtube a4 letter'],
    ['export', 'Download', 'PNG, JPG, PDF, SVG or a video', 'download export save png jpg pdf svg mp4'],
    ['carousel', 'Carousel slides', 'Split a wide design into swipe slides', 'carousel slides swipe split instagram'],
    ['brand', 'Brand kit', 'Your colours, fonts and logo', 'brand kit colours fonts logo'],
    ['your-designs', 'Your designs', 'Every design saved on this device', 'my designs projects open saved'],
    ['earlier-sizes', 'Earlier sizes', 'Sizes this design was before', 'history earlier sizes undo resize'],
    ['icons', 'Icons', 'Icons in many styles', 'icon symbol pictogram'],
    ['stickers', 'Stickers', 'Fun stickers for posts', 'sticker badge'],
    ['emoji', 'Emoji', 'Every emoji as a sharp picture', 'emoji smiley'],
    ['frames', 'Photo frames', 'Frame a photo in a shape', 'frame mask shape circle arch'],
    ['shapes', 'Shapes', 'Circles, stars, arrows and more', 'shape circle square star arrow line'],
    ['apps', 'Apps', 'Collage, meme, watermark and more', 'apps tools collage meme watermark'],
    ['settings', 'Settings', 'Theme, speed and storage', 'settings theme dark mode storage offline']
  ];
  var DESIGN_SUGGEST = ['templates', 'cutout', 'cmd:photoTextBehind', 'text', 'resize', 'export'];
  /* Help centre groups (assets/data/apps.json guides) for each studio. */
  var GUIDE_GROUPS = {
    design: /^(Design Studio basics|Text, photos, shapes and layers|Collages, sizes and batches|Edit and fix photos|Templates, fonts and brand|Charts, QR codes|Backgrounds, patterns|Quick makers|Posters, printables|Expert mode)/,
    pdf: /^(PDF Studio basics|Convert, scan and compress PDFs|PDF privacy and security|PDF jobs for the office|Invoices and business documents)/
  };
  /* The "i" explainers (le-panelux.js) that belong to each studio. */
  var TIP_OTHER = /^(pdf|docs-|edittext-|legal|profile-|mk-style-|maker-|menu-|qr-|ws-|rsvp-|printshop|theme-|trust)/;
  function tipFor(sc, id) { return sc === 'pdf' ? /^(pdf|docs-|edittext-|legal)/.test(id) : !TIP_OTHER.test(id); }
  var PDF_SUGGEST = ['merge', 'signature', 'fill', 'page-numbers', 'protect', 'save'];

  var CHIPS = {
    design: [['all', 'All'], ['tools', 'Tools'], ['templates', 'Templates'], ['elements', 'Elements'], ['photos', 'Photos'], ['vectors', 'Vectors'], ['fonts', 'Fonts'], ['help', 'Help']],
    pdf: [['all', 'All'], ['tools', 'Tools'], ['pages', 'Pages'], ['help', 'Help']]
  };
  var ORIENTS = [['', 'Any shape'], ['landscape', 'Landscape'], ['portrait', 'Portrait'], ['square', 'Square']];
  var VKINDS = [['', 'All kinds'], ['icons', 'Icons'], ['shapes', 'Shapes'], ['stickers', 'Stickers'], ['emoji', 'Emoji']];

  /* ---------- State ---------- */
  var ST = { sc: '', q: '', chip: 'all', orient: '', color: '', vkind: '', vstyle: '', active: '', seq: 0 };
  var DATA = { design: null, pdf: null };   /* static entries per studio, built once */
  var SRC = { apps: null, guides: null, tips: null, templates: null };
  var MEDIA = {};   /* key → { state: 'loading' | 'done', items } */
  var ACT = {};     /* option key → { run, keep } */
  var dlg, input, body, chipRow, filterRow, live, foot;

  function studio() { return window.LEStudio; }
  function toolEntry(t) {
    return prep({ key: 't:' + t[0], kind: 'tool', icon: 'tool', name: t[1], desc: t[2], words: t[3], boost: 2, run: function () {
      var c = studio(); if (!c) return;
      if (t[0].indexOf('cmd:') === 0) {
        if (t[0] === 'cmd:photoTextBehind' && !(c.S && c.S.project)) { c.toast('Add a photo first, then choose Text behind a photo.'); c.openTool('photos'); return; }
        c.cmd(t[0].slice(4));
      } else c.openTool(t[0]);
    } });
  }
  function designStatic() {
    if (DATA.design) return DATA.design;
    DATA.design = DESIGN_TOOLS.map(toolEntry);
    return DATA.design;
  }
  /* Apps rows that a tool above already opens (Gradient maker is the Gradient backgrounds app). */
  var SAME_AS_TOOL = { gradient: 1 };
  /* Words people use for what an Apps row makes, beyond its own (the Shape generator is the Shape studio). */
  var APP_WORDS = { shapes: 'shape studio pattern texture background wallpaper backdrop geometric' };
  function appEntries() {
    if (SRC.apps) return SRC.apps;
    var A = window.LEStudioApps;
    if (!A || !A.rows) return [];
    SRC.apps = A.rows().filter(function (r) { return !SAME_AS_TOOL[r.id] && !DESIGN_TOOLS.some(function (t) { return t[1] === r.name; }); }).map(function (r) {
      return prep({ key: 'a:' + r.id, kind: 'tool', icon: r.group === 'Quick makers' ? 'wand' : 'app', name: r.name, desc: r.group + ' · ' + r.desc, words: r.words + (APP_WORDS[r.id] ? ' ' + APP_WORDS[r.id] : ''), run: function () { r.run(studio()); } });
    });
    return SRC.apps;
  }
  function pdfStatic() {
    var PS = window.PS, I = PS && PS.inspector;
    var out = [];
    if (I && I.cards) {
      I.cards().forEach(function (id) {
        var x = I.describe(id);
        if (x) out.push(prep({ key: 'p:' + id, kind: 'tool', icon: 'tool', name: x.title, desc: x.desc, words: (x.cat || '') + ' ' + (PDF_WORDS[id] || ''), run: function () { I.run(id); } }));
      });
    } else if (PS && PS.panels) {
      Object.keys(PS.panels).forEach(function (id) {
        var p = PS.panels[id];
        if (!p || !p.title || id.charAt(0) === '_') return;
        out.push(prep({ key: 'p:' + id, kind: 'tool', icon: 'tool', name: p.title, desc: p.desc || '', words: id + ' ' + (PDF_WORDS[id] || ''), run: function () { PS.openPanel(id); } }));
      });
    }
    if (out.length && PS.panels && PS.panels.security) out.push(prep({ key: 'p:find-sensitive', kind: 'tool', icon: 'search', name: 'Find sensitive data', desc: 'Finds ID and card numbers, emails and phones, and blacks them out for good', words: 'aadhaar aadhar pan card number ssn bank account private personal information hide black out', run: function () {
      PS.openPanel('security'); if (PS.security) { PS.security.findOpen = true; PS.security.go('redact'); }
    } }));
    return out;
  }
  /* What people type, in their own words -> the tools that do it, first (entry keys, or names). */
  var HIDE = /\b(aadhaa?r|pan (card|number)|ssn|censor\w*|black ?out|redact\w*|hide (my )?(number|name|address|id|detail|info|text)\w*)\b/;
  var LEADS = {
    design: [
      [HIDE, /^(Privacy|Redact|Hide faces.*|Pixelate)$/i],
      [/\b(4k|8k|upscal\w*|higher resolution|(big+er|larger|enlarge\w*) (a |my |the )?(photo|picture|pic|image)s?|(photo|picture|pic|image)s? (big+er|larger))\b/, /^(Upscale|Make it bigger and sharper)$/],
      [/\b(put|add|write|writing|type)\b.*\b(text|words|writing)\b|\btext on\b/, /^Text and fonts$/]
    ],
    pdf: [[HIDE, /^(Find sensitive data|Redact)$/]]
  };
  function leadFirst(list, entries) {
    var q = norm(ST.q), head = [];
    (LEADS[ST.sc === 'pdf' ? 'pdf' : 'design'] || []).forEach(function (l) {
      if (l[0].test(q)) entries.forEach(function (e) { if (l[1].test(e.name) && head.indexOf(e) < 0) head.push(e); });
    });
    head.sort(function (a, b) { return (/^Find sensitive/.test(b.name) ? 1 : 0) - (/^Find sensitive/.test(a.name) ? 1 : 0); });
    head.forEach(function (e) { e._s = Math.max(e._s || 0, 90); });
    return head.length ? head.concat(list.filter(function (e) { return head.indexOf(e) < 0; })) : list;
  }
  /* "free picture of a beach" is a search for "beach" among the photos, shown first; otherwise null. */
  function photoSubject() {
    var m = /^(?:find |get |show |search |need |want |a |an |some |any |me )*(?:free |stock )*(?:photo|picture|pic|image)s? (?:of|with|about|showing) (?:a |an |the |some |my )*(.+)$/.exec(norm(ST.q));
    return m ? m[1] : null;
  }
  /* Extra words for PDF tools the cards do not carry in describe() (their own k words stay inside the inspector). */
  var PDF_WORDS = { merge: 'combine join append add files', signature: 'sign autograph', fill: 'fill form fields', protect: 'password lock encrypt',
    'page-numbers': 'number pages numbering', save: 'download save export', redact: 'black out hide censor', ocr: 'ocr scan text searchable',
    organize: 'reorder sort move pages organise', split: 'split separate', extract: 'extract pull out pages', export: 'compress smaller jpg png images',
    watermark: 'watermark draft confidential stamp', convert: 'word docx excel powerpoint office', images: 'jpg png photos to pdf', delete: 'remove pages' };

  /* assets/data/apps.json (one file, the site search's own): the help guides with their picture and "3 min · 5 steps",
     the word table, the shortcuts shown first (pins) and the Expert mode features. */
  var siteWait = null;
  function loadGuides() {
    if (SRC.guides) return Promise.resolve(SRC.guides);
    if (siteWait) return siteWait;
    siteWait = fetch(ROOT + 'assets/data/apps.json', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) {
      setWords(j.words);
      SRC.pins = (Array.isArray(j.pins) ? j.pins : []).filter(function (p) { return p && p.name && p.href && Array.isArray(p.words); });
      SRC.features = (Array.isArray(j.features) ? j.features : []).filter(function (f) { return f && f[0] && /^studio\/\?mode=expert/.test(f[1] || ''); });
      /* The site's own tools (invoices, converters, compressors): offered when the studio has nothing as close. */
      SRC.site = [];
      (Array.isArray(j.cats) ? j.cats : []).forEach(function (c) {
        (c.items || []).forEach(function (t) { if (t && t[0] && t[1] && !/^(studio|pdf-studio|help)\//.test(t[1]) && !(j.fold && j.fold[t[1]])) SRC.site.push({ href: t[1], name: t[0], desc: c.name + ' · ' + (t[2] || ''), words: t[3] || '' }); });
      });
      SRC.guides = (Array.isArray(j.guides) ? j.guides : []).filter(function (g) { return /^help\//.test(g[1] || '') && g[5]; }).map(function (g) {
        return { href: g[1], name: g[0], desc: g[2], words: g[3], group: g[5], pic: g[4] || '', meta: g[6] || '' };
      });
      return SRC.guides;
    }).catch(function () { SRC.guides = []; SRC.pins = []; SRC.features = []; SRC.site = []; return []; });
    return siteWait;
  }
  function siteEntries() {
    var seen = {};
    return (SRC.site || []).filter(function (t) { if (seen[t.href]) return false; seen[t.href] = 1; return true; }).map(function (t) {
      if (!t._e) t._e = prep({ key: 's:' + t.href, kind: 'tool', icon: 'app', name: t.name, desc: t.desc, words: t.words, ext: true, run: function () { window.open(ROOT + t.href, '_blank', 'noopener'); } });
      return t._e;
    });
  }
  function guideEntries() {
    return (SRC.guides || []).filter(function (g) { return GUIDE_GROUPS[ST.sc].test(g.group); }).map(function (g) {
      if (!g._e) g._e = prep({ key: 'g:' + g.href, kind: 'help', icon: 'help', name: g.name, desc: g.desc, words: g.words, ext: true, boost: 1, guide: g, run: function () { window.open(ROOT + g.href, '_blank', 'noopener'); } });
      return g._e;
    });
  }
  /* Expert mode features (Curves, Levels, the Healing brush, Scopes...): they open Expert with that tool, panel or effect,
     in place, as the studio's own ?mode=expert links do (assets/js/expert/links.js). Expert needs a tablet or a computer, so
     a phone does not list them. */
  function phone() { return !!(window.matchMedia && matchMedia('(max-width: 767px)').matches); }
  function expertLink(href) {
    var u, dl = {};
    try { u = new URL(href, 'https://x/'); } catch (e) { return dl; }
    ['tab', 'tool', 'add', 'cat', 'open'].forEach(function (k) { var v = u.searchParams.get(k); if (v) dl[k] = v; });
    return dl;
  }
  function openExpert(href) {
    var c = studio(), dl = expertLink(href);
    if (!c || !c.mode) { location.href = ROOT + href; return; }
    if (dl.open && c.cmd) { c.cmd(dl.open === 'raw' ? 'rawOpen' : 'hdrMerge'); return; }
    Promise.resolve(c.mode('expert')).then(function () {
      if ((dl.tab || dl.tool || dl.add || dl.cat) && LE.expert && LE.expert.links) LE.expert.links(dl);
    });
  }
  function featureEntries() {
    if (ST.sc !== 'design' || phone()) return [];
    return (SRC.features || []).map(function (f) {
      if (!f._e) {
        var sec = f[5] && f[5] !== 'Expert mode' ? 'Expert mode · ' + f[5] : 'Expert mode';
        f._e = prep({ key: 'x:' + f[1], kind: 'tool', icon: 'sliders', name: f[0], desc: sec + ' · ' + f[2], words: f[3], expert: true, run: function () { openExpert(f[1]); } });
      }
      return f._e;
    });
  }
  /* Shortcuts above every result when the query names their subject: a search about gradients offers the Gradient maker
     first. A word matches a pin word as typed, as a plural, while still being typed (four letters on) or one slip away. */
  function pinWord(q, w) {
    if (q === w) return true;
    if (q.length >= 4 && w.indexOf(q) === 0) return true;
    return q.length >= 5 && w.length >= 5 && q.charAt(0) === w.charAt(0) && dist(q, w, 1) <= 1;
  }
  function pinsFor(q) {
    var qt = toks(q);
    if (!qt.length || ST.sc === 'pdf') return [];
    return (SRC.pins || []).filter(function (p) {
      var pw = p._w || (p._w = p.words.map(function (x) { return toks(x); }));
      return pw.some(function (ph) {
        /* a one-word phrase: any typed word; a longer phrase: its words in a row */
        if (ph.length === 1) return qt.some(function (w) { return pinWord(w, ph[0]); });
        for (var i = 0; i + ph.length <= qt.length; i++) { var ok = true; for (var k = 0; k < ph.length && ok; k++) ok = pinWord(qt[i + k], ph[k]); if (ok) return true; }
        return false;
      });
    }).map(function (p) {
      return { key: 'pin:' + p.id, kind: 'pin', icon: 'spark', pin: p.id, name: p.name, desc: p.desc, run: function () { openHref(p.href); } };
    });
  }
  /* A studio link runs here (?tool=x opens that tool), a page opens in this tab. */
  function openHref(href) {
    /* inside the studio, a tool that also has its own page opens here (the gradient pin's gradient-maker/ is the Gradient maker) */
    if (href === 'gradient-maker/') href = 'studio/?tool=gradient-maker';
    var c = studio(), m = /^studio\/\?tool=([\w-]+)$/.exec(href || '');
    if (m && c && c.openTool) { c.openTool(m[1]); return; }
    location.href = ROOT + href;
  }
  function loadTips() {
    if (SRC.tips) return Promise.resolve(SRC.tips);
    var go = LE.panelux ? Promise.resolve() : need('panelux');
    return go.then(function () { return LE.panelux && LE.panelux.ready ? LE.panelux.ready() : null; }).then(function () {
      var ux = LE.panelux;
      SRC.tips = ux ? ux.entries().map(function (id) { var e = ux.entry(id) || {}; return e.title && e.short ? { id: id, title: e.title, short: e.short, long: e.long || '' } : null; }).filter(Boolean) : [];
      return SRC.tips;
    }).catch(function () { SRC.tips = []; return []; });
  }
  function tipEntries() {
    return (SRC.tips || []).filter(function (t) { return tipFor(ST.sc, t.id); }).map(function (t) {
      if (!t._e) t._e = prep({ key: 'h:' + t.id, kind: 'help', icon: 'tip', name: t.title, desc: t.short, words: '', tip: t });
      return t._e;
    });
  }
  function loadTemplates() {
    if (SRC.templates) return Promise.resolve(SRC.templates);
    return need('templates').then(function () { return LE.templates.index(); }).then(function (ix) {
      SRC.templates = (ix && ix.templates || []).map(function (t) {
        var s = ix.byId && ix.byId[t.size];
        return prep({ key: 'tp:' + t.id, kind: 'template', name: t.name, desc: s ? s.name : '', words: [t.style, t.brand, (t.cats || []).join(' '), (t.tags || []).join(' '), s ? s.name + ' ' + s.group : ''].join(' '),
          thumb: ROOT + 'assets/data/templates/gallery/previews/' + t.id + '.webp' + (t.rev ? '?v=' + t.rev : ''), ar: t.w && t.h ? t.w / t.h : 1,
          run: function () { LE.templates.apply(t.id); } });
      });
      return SRC.templates;
    }).catch(function () { SRC.templates = []; return []; });
  }

  /* ---------- Photos and vectors: the studio's own searches ---------- */
  function photoKey() { return 'ph|' + (photoSubject() || ST.q) + '|' + ST.orient + '|' + ST.color; }
  function photos(cb) {
    var key = photoKey(), m = MEDIA[key];
    if (m) return m;
    m = MEDIA[key] = { state: 'loading', items: [] };
    need('stockui').then(function () { return window.LEStudioStock.ready(); }).then(function () {
      var S = window.LEStudioStock, r = S.search(photoSubject() || ST.q);
      var items = (r && r.items || []).filter(function (it) {
        if (ST.color && S.hasColor && !S.hasColor(it, ST.color)) return false;
        if (!ST.orient || !it.w || !it.h) return true;
        var k = it.w / it.h;
        return ST.orient === 'landscape' ? k > 1.1 : ST.orient === 'portrait' ? k < 0.9 : k >= 0.9 && k <= 1.1;
      });
      m.items = items.slice(0, 60);
      m.state = 'done';
    }).catch(function () { m.state = 'done'; m.failed = true; }).then(cb);
    return m;
  }
  function vectorKey() { return 'vx|' + ST.q + '|' + ST.vkind + '|' + ST.vstyle; }
  function vectors(cb) {
    var key = vectorKey(), m = MEDIA[key];
    if (m) return m;
    m = MEDIA[key] = { state: 'loading', items: [] };
    var c = studio(), q = ST.q.toLowerCase().trim(), kind = ST.vkind;
    need('elements').then(function () {
      var K = window.LEStudioPanels && LEStudioPanels._elKit, A = LE.assets;
      if (!K || !A) throw new Error('no elements');
      var jobs = [];
      var style = ST.vstyle || K.wiStyle(c);
      function set(id, lim, k) { return A.load(id).then(function () { return (A.search(q, { set: id, style: id === 'withicons' ? style : undefined, limit: lim }) || []).map(function (r) { return { kind: 'svg', id: r.id, name: K.labelOf(r.name || r.id), _k: k }; }); }, function () { return []; }); }
      if (!kind || kind === 'shapes') {
        var qt = toks(q);
        jobs.push(Promise.resolve((c && c.shapeList ? c.shapeList() : []).filter(function (sp) {
          var hay = ' ' + toks(sp.name + ' ' + sp.id + ' ' + (sp.keywords || '') + ' ' + ((K.SHAPE_TAGS || {})[sp.id] || '')).join(' ') + ' ';
          return qt.length && qt.every(function (w) { return hay.indexOf(' ' + w) >= 0; });
        }).slice(0, 24).map(function (sp) { return { kind: 'shape', id: sp.id, name: sp.name, _k: 'shapes' }; })));
      }
      if (!kind || kind === 'icons') { jobs.push(set('withicons', 36, 'icons')); jobs.push(set('lucide', kind ? 24 : 12, 'icons')); }
      if (!kind || kind === 'stickers') jobs.push(set('stickers', 24, 'stickers'));
      if (!kind || kind === 'emoji') jobs.push(set('emoji', kind ? 36 : 12, 'emoji'));
      return Promise.all(jobs).then(function (lists) {
        var out = [], seen = {};
        lists.forEach(function (l) { l.forEach(function (x) { if (!seen[x.kind + x.id]) { seen[x.kind + x.id] = 1; out.push(x); } }); });
        m.items = out.slice(0, 72);
        m.kit = K;
      });
    }).catch(function () { m.failed = true; }).then(function () { m.state = 'done'; cb(); });
    return m;
  }
  function fontKey() { return 'ft|' + ST.q; }
  function fonts(cb) {
    var key = fontKey(), m = MEDIA[key];
    if (m) return m;
    m = MEDIA[key] = { state: 'loading', items: [] };
    need('fonts').then(function () { return LE.fonts.ready(); }).then(function () {
      var q = ST.q.trim();
      m.items = (LE.fonts.search(q) || []).filter(function (f) { return f && f.family; }).slice(0, 24).map(function (f) { return f.family; });
    }).catch(function () { m.failed = true; }).then(function () { m.state = 'done'; cb(); });
    return m;
  }
  function useFont(fam) {
    var c = studio(); if (!c) return;
    var go = function () {
      var one = c.one && c.one();
      if (!one || one.type !== 'text') { c.addText({ text: fam, size: 72 }); }
      if (window.LEStudioFonts) window.LEStudioFonts.apply(c, fam);
    };
    if (window.LEStudioFonts) go(); else need('fonts').then(go, function () { c.toast('Fonts did not download. Check your connection and try again.'); });
  }

  /* ---------- Drawing ---------- */
  var uid = 0;
  function opt(key, html, cls, act) {
    ACT[key] = act;
    var id = 'qs-o' + (++uid);
    return '<div class="' + cls + '" role="option" id="' + id + '" data-k="' + esc(key) + '" aria-selected="false">' + html + '</div>';
  }
  /* A help guide: its first picture, the title, one line of what it covers, then "Guide · section · 3 min · 5 steps". */
  function guideRow(e, extra) {
    var g = e.guide, kbd = '<kbd class="qs-enter" aria-hidden="true">Enter</kbd>';
    var meta = ['Guide', g.group, g.meta].filter(Boolean).join(' · ');
    var html = '<span class="qs-gpic">' + (g.pic ? '<img alt="" loading="lazy" decoding="async" src="' + esc(ROOT + g.pic) + '">' : ic('help')) + '</span>' +
      '<span class="qs-txt"><b>' + esc(e.name) + '</b><span>' + esc(e.desc || '') + '</span><small class="qs-gmeta">' + esc(meta) + '</small></span>' +
      '<span class="qs-ext" title="Opens in a new tab">' + ic('out') + '<span class="sr">Opens in a new tab</span></span>' + kbd;
    return opt(e.key, html, 'qs-row is-guide' + (extra || ''), { run: e.run });
  }
  function pinRow(e) {
    var html = '<span class="qs-ic qs-pin-art" data-pin="' + esc(e.pin) + '" aria-hidden="true"></span><span class="qs-txt"><b>' + esc(e.name) + '</b><span>' + esc(e.desc || '') + '</span></span><kbd class="qs-enter" aria-hidden="true">Enter</kbd>';
    return opt(e.key, html, 'qs-row is-pin', { run: e.run });
  }
  function row(e, extra) {
    if (e.guide) return guideRow(e, extra);
    var kbd = '<kbd class="qs-enter" aria-hidden="true">Enter</kbd>';
    var html = '<span class="qs-ic">' + ic(e.icon || 'tool') + '</span><span class="qs-txt"><b>' + esc(e.name) + '</b><span>' + esc(e.desc || '') + '</span></span>' +
      (e.ext ? '<span class="qs-ext" title="Opens in a new tab">' + ic('out') + '<span class="sr">Opens in a new tab</span></span>' : '') + kbd;
    var a = e.tip ? { keep: true, run: function (node) { toggleTip(node, e.tip); } } : { run: e.run };
    return opt(e.key, html, 'qs-row' + (extra || ''), a);
  }
  function sec(title, inner, more) {
    if (!inner) return '';
    return '<div class="qs-sec" role="group" aria-label="' + esc(title) + '"><div class="qs-h"><h3>' + esc(title) + '</h3>' +
      (more ? '<button type="button" class="qs-more" data-chip="' + more[0] + '">' + esc(more[1]) + '</button>' : '') + '</div>' + inner + '</div>';
  }
  function skels(n, cls) { var s = ''; for (var i = 0; i < n; i++) s += '<span class="qs-tile qs-skel ' + (cls || '') + '" aria-hidden="true"></span>'; return s; }
  function imgTile(key, name, src, act, ar) {
    var html = '<span class="qs-art"' + (ar ? ' style="aspect-ratio:' + Math.max(0.5, Math.min(2, ar)).toFixed(3) + '"' : '') + '><i class="qs-sk" aria-hidden="true"></i><img alt="" loading="lazy" decoding="async" data-src="' + esc(src) + '"></span><span class="qs-cap">' + esc(name) + '</span>';
    return opt(key, html, 'qs-tile', act);
  }
  function note(t) { return '<p class="qs-note">' + t + '</p>'; }

  function templateTiles(list) {
    return list.map(function (e) { return imgTile(e.key, e.name, e.thumb, { run: e.run }); }).join('');
  }
  function photoSection(max, full) {
    var m = photos(repaint);
    if (m.state === 'loading') return '<div class="qs-grid qs-photos">' + skels(full ? 12 : max) + '</div>';
    if (!m.items.length) return full ? note(m.failed ? 'The photo library did not load. Check your connection and try again.' : 'No free photos match “' + esc(ST.q) + '”. Try another word, or search the online libraries.') : '';
    var S = window.LEStudioStock;
    return '<div class="qs-grid qs-photos">' + m.items.slice(0, max).map(function (it, i) {
      var src = S.thumbOf(it);
      return src ? imgTile('ph:' + (it.id || it.key || i), it.alt || 'Photo', src, { run: function () { S.use('add', it, studio()); } }) : '';
    }).join('') + '</div>';
  }
  function vectorSection(max, full) {
    var m = vectors(repaint);
    if (m.state === 'loading') return '<div class="qs-grid qs-vecs">' + skels(full ? 16 : max, 'is-sq') + '</div>';
    if (!m.items.length) return full ? note(m.failed ? 'Elements did not load. Check your connection and try again.' : 'No icons or shapes match “' + esc(ST.q) + '”. Try a simpler word, like “star” or “heart”.') : '';
    return '<div class="qs-grid qs-vecs" data-vec="' + esc(vectorKey()) + '">' + m.items.slice(0, max).map(function (it, i) {
      var k = 'vx:' + it.kind + ':' + it.id;
      return opt(k, '<span class="qs-art is-sq" data-vi="' + i + '"><i class="qs-sk" aria-hidden="true"></i></span><span class="qs-cap">' + esc(it.name) + '</span>', 'qs-tile', { run: function () { m.kit.insertItem(studio(), it); } });
    }).join('') + '</div>';
  }
  function fontSection(max, full) {
    var m = fonts(repaint);
    if (m.state === 'loading') return full ? '<div class="qs-list">' + skels(4, 'is-row') + '</div>' : '';
    if (!m.items.length) return full ? note('No fonts match “' + esc(ST.q) + '”.') : '';
    return m.items.slice(0, max).map(function (fam) {
      return opt('ft:' + fam, '<span class="qs-ic">' + ic('font') + '</span><span class="qs-txt"><b class="qs-font" data-fam="' + esc(fam) + '">' + esc(fam) + '</b><span>Use this font on the selected text, or add a heading in it</span></span><kbd class="qs-enter" aria-hidden="true">Enter</kbd>', 'qs-row', { run: function () { useFont(fam); } });
    }).join('');
  }
  function filterBar() {
    var h = '';
    if (ST.chip === 'photos') {
      h += '<label class="qs-sel"><span class="sr">Shape</span><select data-f="orient">' + ORIENTS.map(function (o) { return '<option value="' + o[0] + '"' + (ST.orient === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>';
      var cols = window.LEStudioStock && LEStudioStock.colors ? LEStudioStock.colors() : [];
      h += '<div class="qs-swatches" role="group" aria-label="Colour"><button type="button" class="qs-sw is-any" data-color="" aria-pressed="' + (!ST.color) + '">Any colour</button>' + cols.map(function (c) {
        return '<button type="button" class="qs-sw" data-color="' + c[0] + '" aria-pressed="' + (ST.color === c[0]) + '" aria-label="' + esc(c[1]) + '" title="' + esc(c[1]) + '" style="--sw:' + esc(c[2]) + '"></button>';
      }).join('') + '</div>';
      h += '<button type="button" class="qs-link" data-online>Search online libraries</button>';
    } else if (ST.chip === 'vectors' || ST.chip === 'elements') {
      h += '<label class="qs-sel"><span class="sr">Kind</span><select data-f="vkind">' + VKINDS.map(function (o) { return '<option value="' + o[0] + '"' + (ST.vkind === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>';
      var styles = LE.assets && LE.assets.iconStyles ? LE.assets.iconStyles() : [];
      if (styles.length) h += '<label class="qs-sel"><span class="sr">Icon style</span><select data-f="vstyle"><option value="">Icon style: yours</option>' + styles.map(function (s) { return '<option value="' + esc(s.id) + '"' + (ST.vstyle === s.id ? ' selected' : '') + '>' + esc(s.name || s.label || s.id) + '</option>'; }).join('') + '</select></label>';
    }
    filterRow.innerHTML = h;
    filterRow.hidden = !h;
  }

  function staticResults() {
    if (ST.sc === 'pdf') { DATA.pdf = DATA.pdf && DATA.pdf.length ? DATA.pdf : pdfStatic(); return { tools: leadFirst(rank(DATA.pdf, ST.q, 40), DATA.pdf) }; }
    var every = designStatic().concat(appEntries(), featureEntries());
    return { tools: leadFirst(rank(every, ST.q, 40), every) };
  }
  /* Help centre guides and the studio's "i" explainers, one row per title (a guide wins a tie: it has pictures). */
  /* Guides (whole articles with pictures) before the one-line "i" explainers, each list in its own best-first order. */
  function guidesFirst(list) { return list.filter(function (e) { return e.guide; }).concat(list.filter(function (e) { return !e.guide; })); }
  function helpResults() {
    var seen = {};
    return guidesFirst(rank(guideEntries().concat(tipEntries()), ST.q, 60).filter(function (e) {
      var k = e.nn;
      if (seen[k]) return false;
      seen[k] = 1;
      return true;
    })).slice(0, 30);
  }

  function suggested() {
    var sug;
    if (ST.sc === 'pdf') {
      var list = DATA.pdf && DATA.pdf.length ? DATA.pdf : (DATA.pdf = pdfStatic());
      sug = PDF_SUGGEST.map(function (id) { return list.filter(function (e) { return e.key === 'p:' + id; })[0]; }).filter(Boolean);
      if (!sug.length) sug = list.slice(0, 6);
    } else sug = DESIGN_SUGGEST.map(function (id) { return designStatic().filter(function (e) { return e.key === 't:' + id; })[0]; }).filter(Boolean);
    return sug;
  }
  function emptyView() {
    var h = '', rec = lsGet('le-qs-recent-' + ST.sc, []);
    if (Array.isArray(rec) && rec.length) {
      h += sec('Recent searches', rec.slice(0, 5).map(function (q) {
        return opt('r:' + q, '<span class="qs-ic">' + ic('clock') + '</span><span class="qs-txt"><b>' + esc(q) + '</b></span><kbd class="qs-enter" aria-hidden="true">Enter</kbd>', 'qs-row is-slim', { keep: true, run: function () { setQ(q); } });
      }).join(''));
    }
    var sug = suggested();
    if (ST.chip === 'photos' || ST.chip === 'vectors' || ST.chip === 'elements' || ST.chip === 'templates' || ST.chip === 'fonts') {
      var ideas = ST.chip === 'photos' ? ['flowers', 'coffee', 'beach', 'office', 'birthday'] : ST.chip === 'templates' ? ['birthday', 'sale', 'wedding', 'quote', 'menu'] : ST.chip === 'fonts' ? ['script', 'serif', 'handwriting', 'bold', 'retro'] : ['star', 'heart', 'arrow', 'leaf', 'phone'];
      h += sec('Try', '<div class="qs-ideas">' + ideas.map(function (w) { return '<button type="button" class="qs-idea" data-q="' + w + '">' + w + '</button>'; }).join('') + '</div>');
    }
    h += sec('Suggested', sug.map(function (e) { return row(e); }).join(''));
    return h;
  }

  function paint() {
    if (!dlg) return;
    ACT = {}; uid = 0;
    var prev = ST.active;
    filterBar();
    var q = ST.q.trim(), chip = ST.chip, h = '';
    if (!q) h = emptyView();
    else if (ST.sc === 'pdf') {
      var r = staticResults();
      var pages = pageResults();
      if (chip === 'all' || chip === 'tools') h += sec('Tools', r.tools.slice(0, chip === 'all' ? 8 : 40).map(function (e) { return row(e); }).join(''));
      if (chip === 'all' || chip === 'pages') h += sec('This document', pages.map(function (e) { return row(e); }).join(''));
      if (chip === 'pages' && !pages.length) h += note(window.PS && PS.S && PS.S.pages && PS.S.pages.length ? 'Type a page number, or words to find in this document.' : 'Open a PDF to go to its pages or find words in it.');
      if (chip === 'all' || chip === 'help') h += sec('Help', helpResults().slice(0, chip === 'all' ? 5 : 30).map(function (e) { return row(e); }).join(''), chip === 'all' ? ['help', 'More help'] : null);
    } else {
      var all = chip === 'all';
      var tools = staticResults().tools;
      /* the pin leads; the same tool is not listed again just below it */
      var pins = all || chip === 'tools' ? pinsFor(q) : [];
      if (pins.length) { h += sec('Best match', pins.map(pinRow).join('')); tools = tools.filter(function (e) { return !pins.some(function (p) { return 'Open ' + e.name === p.name; }); }); }
      var ph1 = all && photoSubject();
      if (ph1) h += sec('Photos of “' + esc(ph1) + '”', photoSection(6, false), ['photos', 'See all']);
      /* A job the studio does not do itself ("invoice"): the site's own tool, when it fits better than any studio tool. */
      if (all) {
        var site = rank(siteEntries(), q, 3), top = tools[0] ? tools[0]._s || 0 : 0;
        if (site.length && site[0]._s > top) h += sec('Elsewhere in JustEdit', site.filter(function (e) { return e._s > top * 0.6; }).map(function (e) { return row(e); }).join(''));
      }
      if (all || chip === 'tools') h += sec(all ? 'Tools and apps' : 'Tools', tools.slice(0, all ? 7 : 40).map(function (e) { return row(e); }).join(''), all && tools.length > 7 ? ['tools', 'See all ' + tools.length] : null);
      if (all || chip === 'templates') {
        var tp = SRC.templates ? rank(SRC.templates, q, all ? 6 : 48) : null;
        h += sec('Templates', tp ? (tp.length ? '<div class="qs-grid qs-tpls">' + templateTiles(tp) + '</div>' : chip === 'templates' ? note('No templates match “' + esc(q) + '”.') : '') : '<div class="qs-grid qs-tpls">' + skels(all ? 4 : 8) + '</div>', all ? ['templates', 'See all'] : null);
      }
      if ((all && !ph1) || chip === 'photos') h += sec('Photos', photoSection(all ? 6 : 60, !all), all ? ['photos', 'See all'] : null);
      if (all || chip === 'vectors' || chip === 'elements') h += sec(chip === 'elements' ? 'Elements' : 'Vectors', vectorSection(all ? 8 : 72, !all), all ? ['vectors', 'See all'] : null);
      if (chip === 'elements') h += sec('Element tools', rank(designStatic().filter(function (e) { return /elements|icons|stickers|emoji|frames|shapes/.test(e.key); }).concat(appEntries().filter(function (e) { return /Generate/.test(e.desc); })), q, 12).map(function (e) { return row(e); }).join(''));
      if (all || chip === 'fonts') h += sec('Fonts', fontSection(all ? 3 : 24, !all), all ? ['fonts', 'See all'] : null);
      if (all || chip === 'help') h += sec('Help', helpResults().slice(0, all ? 4 : 30).map(function (e) { return row(e); }).join(''), all ? ['help', 'More help'] : null);
    }
    if (q && !/role="option"/.test(h) && !/qs-skel|qs-note/.test(h)) {
      h += '<div class="qs-none"><b>Nothing matches “' + esc(q) + '”</b><span>Check the spelling, or start with one of these.</span></div>' + sec('Suggested', suggested().map(function (e) { return row(e); }).join(''));
    }
    body.innerHTML = h;
    hydrate();
    var opts = options();
    /* The best match leads until the person moves (keys or pointer); after that a redraw keeps their place. */
    var keep = ST.moved && prev && opts.filter(function (o) { return o.getAttribute('data-k') === prev; })[0];
    setActive(keep || opts[0] || null, false);
    /* The count is said once the groups still loading (photos, elements, fonts, templates) have answered, not for each
       one that joins, and not while a group still shows placeholders. */
    var n = opts.length, busy = /qs-skel/.test(h);
    clearTimeout(liveT);
    if (!q) live.textContent = '';
    else if (!busy) {
      var said = n ? n + (n === 1 ? ' result' : ' results') : 'No results';
      liveT = setTimeout(function () { if (dlg && dlg.open && live.textContent !== said) live.textContent = said; }, 250);
    }
    edge();
  }
  var liveT = 0;
  var repaintT = 0;
  function repaint() { if (repaintT) return; repaintT = setTimeout(function () { repaintT = 0; if (dlg && dlg.open) paint(); }, 30); }

  /* Images appear when they arrive; a picture that cannot load takes its tile away, never a broken image. */
  function hydrate() {
    [].forEach.call(body.querySelectorAll('.qs-gpic img'), function (im) { im.onerror = function () { var p = im.parentNode; if (p) p.innerHTML = ic('help'); }; });
    [].forEach.call(body.querySelectorAll('img[data-src]'), function (im) {
      var tile = im.closest('.qs-tile');
      im.onload = function () { tile.classList.add('is-ready'); };
      im.onerror = function () { tile.remove(); };
      im.src = im.getAttribute('data-src');
      im.removeAttribute('data-src');
    });
    var grid = body.querySelector('.qs-vecs[data-vec]');
    if (grid) {
      var m = MEDIA[grid.getAttribute('data-vec')];
      [].forEach.call(grid.querySelectorAll('[data-vi]'), function (art) {
        var it = m && m.items[+art.getAttribute('data-vi')];
        if (!it || !m.kit) return;
        var tile = m.kit.itemTile(studio(), it);
        var timer = setInterval(function () {
          if (!tile.classList.contains('is-loading')) {
            clearInterval(timer);
            if (tile.classList.contains('is-missing')) { var o = art.closest('.qs-tile'); if (o) o.remove(); return; }
            var pic = tile.querySelector('svg, img');
            if (pic) { art.innerHTML = ''; art.appendChild(pic); art.closest('.qs-tile').classList.add('is-ready'); }
          }
        }, 60);
        setTimeout(function () { clearInterval(timer); }, 15000);
        tile.__elPaint();
      });
    }
    [].forEach.call(body.querySelectorAll('.qs-font[data-fam]'), function (b) {
      var fam = b.getAttribute('data-fam');
      if (LE.fonts && LE.fonts.preview) LE.fonts.preview(fam).then(function (css) { if (css) b.style.fontFamily = '"' + String(css).replace(/"/g, '') + '", system-ui'; }).catch(function () {});
    });
  }

  function pageResults() {
    var PS = window.PS, S = PS && PS.S, out = [], q = ST.q.trim();
    if (!S || !S.pages || !S.pages.length) return out;
    var n = /^(?:p|page|pg)?\s*(\d{1,4})$/i.exec(q);
    if (n && +n[1] >= 1 && +n[1] <= S.pages.length) out.push(prep({ key: 'pg:' + n[1], kind: 'page', icon: 'page', name: 'Go to page ' + n[1], desc: 'Of ' + S.pages.length + ' pages', run: function () { PS.goTo(+n[1] - 1); } }));
    if (q && !n) out.push(prep({ key: 'find:' + q, kind: 'page', icon: 'search', name: 'Find “' + q + '” in this document', desc: 'Every page, with the words highlighted', run: function () { findInPdf(q); } }));
    return out;
  }
  function findInPdf(q) {
    var b = d.querySelector('.ps-top [data-act="find"]');
    if (!b) return;
    b.click();
    var tries = 0;
    (function fill() {
      var f = d.querySelector('.ps-find input, input[aria-label*="Find"]');
      if (!f) { if (++tries < 40) setTimeout(fill, 60); return; }
      f.value = q; f.dispatchEvent(new Event('input', { bubbles: true }));
    })();
  }

  function toggleTip(node, t) {
    var open = node.nextElementSibling && node.nextElementSibling.classList.contains('qs-tipbody');
    if (open) { node.nextElementSibling.remove(); node.setAttribute('aria-expanded', 'false'); return; }
    var p = d.createElement('div');
    p.className = 'qs-tipbody';
    p.innerHTML = '<p>' + esc(t.short) + '</p>' + (t.long ? '<p>' + esc(t.long) + '</p>' : '');
    node.parentNode.insertBefore(p, node.nextSibling);
    node.setAttribute('aria-expanded', 'true');
    p.scrollIntoView({ block: 'nearest' });
  }

  /* ---------- Keyboard and the active option ---------- */
  function options() { return [].slice.call(body.querySelectorAll('[role="option"]')); }
  function setActive(o, scroll) {
    var cur = body.querySelector('.is-active');
    if (cur) { cur.classList.remove('is-active'); cur.setAttribute('aria-selected', 'false'); }
    if (!o) { input.removeAttribute('aria-activedescendant'); ST.active = ''; return; }
    o.classList.add('is-active');
    o.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', o.id);
    ST.active = o.getAttribute('data-k');
    if (scroll) o.scrollIntoView({ block: 'nearest' });
  }
  /* Up and Down walk rows one by one, and grids one picture row at a time. */
  function move(dir) {
    var opts = options();
    if (!opts.length) return;
    var cur = body.querySelector('.is-active'), i = opts.indexOf(cur);
    ST.moved = true;
    if (i < 0) { setActive(opts[dir > 0 ? 0 : opts.length - 1], true); return; }
    var next = opts[i + dir];
    if (cur.classList.contains('qs-tile')) {
      var r = cur.getBoundingClientRect(), best = null, bd = 1e9;
      opts.forEach(function (o) {
        if (o === cur) return;
        var b = o.getBoundingClientRect();
        if (dir > 0 ? b.top < r.bottom - 2 : b.bottom > r.top + 2) return;
        var dv = Math.abs(dir > 0 ? b.top - r.bottom : r.top - b.bottom), dh = Math.abs((b.left + b.width / 2) - (r.left + r.width / 2));
        var dd = dv * 4 + dh;
        if (dd < bd) { bd = dd; best = o; }
      });
      if (best) next = best;
    }
    if (next) setActive(next, true);
  }
  function runOption(o) {
    if (!o) return;
    var k = o.getAttribute('data-k'), a = ACT[k];
    if (!a) return;
    if (ST.q.trim() && !/^r:/.test(k)) remember(ST.q.trim());
    if (a.keep) { a.run(o); return; }
    close();
    setTimeout(function () { try { a.run(o); } catch (e) { if (window.console) console.error(e); } }, 0);
  }
  function remember(q) {
    var key = 'le-qs-recent-' + ST.sc, list = lsGet(key, []);
    list = (Array.isArray(list) ? list : []).filter(function (x) { return typeof x === 'string' && x.toLowerCase() !== q.toLowerCase(); });
    list.unshift(q.slice(0, 80));
    lsSet(key, list.slice(0, 8));
  }
  function setQ(q) { input.value = q; ST.q = q; syncClear(); paint(); input.focus(); }
  function syncClear() { dlg.querySelector('.qs-clear').hidden = !input.value; input.setAttribute('aria-expanded', 'true'); }
  function setChip(id) {
    ST.chip = id;
    ST.active = ''; ST.moved = false;
    [].forEach.call(chipRow.querySelectorAll('[data-chip]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-chip') === id)); });
    var on = chipRow.querySelector('[aria-pressed="true"]');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    paint();
    body.scrollTop = 0;
  }
  /* The results fade at an edge that has more below or above it. */
  function edge() {
    var more = body.scrollHeight - body.clientHeight - body.scrollTop > 4;
    body.classList.toggle('is-more', more);
    body.classList.toggle('is-scrolled', body.scrollTop > 4);
  }

  /* ---------- The dialog ---------- */
  function build() {
    var sc = ST.sc;
    dlg = d.createElement('dialog');
    dlg.className = 'le-qs';
    dlg.setAttribute('aria-label', sc === 'pdf' ? 'Search the PDF Studio' : 'Search the Design Studio');
    var ph = sc === 'pdf' ? 'Search PDF tools, pages and help' : 'Search tools, templates, photos and help';
    dlg.innerHTML =
      '<div class="qs-top">' + ic('search') +
        '<input type="search" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="qs-list" aria-label="' + ph + '" placeholder="' + ph + '" autocomplete="off" spellcheck="false" enterkeyhint="go">' +
        '<button type="button" class="qs-clear" hidden>Clear</button>' +
        '<button type="button" class="qs-x" aria-label="Close search"><span class="qs-x-l">Close</span><kbd aria-hidden="true">Esc</kbd></button>' +
      '</div>' +
      '<div class="qs-chips" role="group" aria-label="Show only">' + CHIPS[sc].map(function (c) { return '<button type="button" data-chip="' + c[0] + '" aria-pressed="' + (c[0] === 'all') + '">' + c[1] + '</button>'; }).join('') + '</div>' +
      '<div class="qs-filters" hidden></div>' +
      '<div class="qs-body" id="qs-list" role="listbox" aria-label="Results"></div>' +
      '<div class="qs-foot"><span><kbd>↑</kbd><kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span><span><kbd>Tab</kbd> for filters</span><span class="qs-priv">Searches stay on this device.</span></div>' +
      '<p class="sr" aria-live="polite"></p>';
    d.body.appendChild(dlg);
    input = dlg.querySelector('input'); body = dlg.querySelector('.qs-body'); chipRow = dlg.querySelector('.qs-chips');
    filterRow = dlg.querySelector('.qs-filters'); live = dlg.querySelector('[aria-live]'); foot = dlg.querySelector('.qs-foot');
    var t = 0;
    input.addEventListener('input', function () {
      syncClear();
      clearTimeout(t);
      t = setTimeout(function () { ST.q = input.value; ST.active = ''; ST.moved = false; paint(); body.scrollTop = 0; }, 70);
    });
    input.addEventListener('keydown', function (e) {
      /* Esc closes at once (a search field would only clear itself first). */
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); }
      else if (e.key === 'Enter') { e.preventDefault(); if (input.value !== ST.q) { ST.q = input.value; paint(); } runOption(body.querySelector('.is-active') || options()[0]); }
      else if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); for (var i = 0; i < 5; i++) move(e.key === 'PageDown' ? 1 : -1); }
    });
    dlg.querySelector('.qs-clear').onclick = function () { setQ(''); };
    dlg.querySelector('.qs-x').onclick = close;
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    dlg.addEventListener('mousedown', function (e) { if (e.target === dlg) close(); });
    chipRow.addEventListener('click', function (e) { var b = e.target.closest('[data-chip]'); if (b) setChip(b.getAttribute('data-chip')); });
    chipRow.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var bs = [].slice.call(chipRow.querySelectorAll('button')), i = bs.indexOf(d.activeElement);
      if (i < 0) return;
      e.preventDefault();
      var n = bs[(i + (e.key === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length];
      n.focus(); setChip(n.getAttribute('data-chip'));
    });
    filterRow.addEventListener('change', function (e) { var s = e.target.closest('select[data-f]'); if (s) { ST[s.getAttribute('data-f')] = s.value; paint(); } });
    filterRow.addEventListener('click', function (e) {
      var sw = e.target.closest('[data-color]');
      if (sw) { ST.color = sw.getAttribute('data-color'); paint(); var again = filterRow.querySelector('[data-color="' + ST.color + '"]'); if (again) again.focus(); return; }
      if (e.target.closest('[data-online]')) {
        var q = ST.q; close();
        need('stockui').then(function () { var S = window.LEStudioStock; S.set({ q: q, orient: ST.orient, color: ST.color }); S.open({ c: studio(), mode: 'add' }); }).catch(function () {});
      }
    });
    body.addEventListener('click', function (e) {
      var more = e.target.closest('[data-chip]');
      if (more) { setChip(more.getAttribute('data-chip')); input.focus(); return; }
      var idea = e.target.closest('[data-q]');
      if (idea) { setQ(idea.getAttribute('data-q')); return; }
      var o = e.target.closest('[role="option"]');
      if (o) { setActive(o, false); runOption(o); }
    });
    /* The pointer picks a row only when it really moves: results redrawn under a still pointer (or the browser's own
       mousemove after a redraw) never steal the place the keyboard is at. */
    var px = -1, py = -1;
    body.addEventListener('mousemove', function (e) {
      if (e.clientX === px && e.clientY === py) return;
      var first = px < 0;
      px = e.clientX; py = e.clientY;
      if (first) return;
      var o = e.target.closest('[role="option"]');
      if (o && !o.classList.contains('is-active')) { ST.moved = true; setActive(o, false); }
    });
    body.addEventListener('scroll', edge, { passive: true });
    window.addEventListener('resize', function () { if (dlg.open) edge(); });
  }
  var back = null;
  function open(q) {
    var sc = scope();
    if (!sc) return false;
    if (dlg && ST.sc !== sc) { dlg.remove(); dlg = null; }
    ST.sc = sc;
    if (!dlg) build();
    if (dlg.open) { input.focus(); input.select(); return true; }
    back = d.activeElement;
    ST.chip = 'all'; ST.active = ''; ST.moved = false;
    [].forEach.call(chipRow.querySelectorAll('[data-chip]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-chip') === 'all')); });
    input.value = q || ''; ST.q = input.value;
    syncClear();
    paint();
    try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); }
    /* a phone: as tall as what can be seen, so the keyboard never covers the end of the list (app.js, IT.seen) */
    if (window.IT && IT.seen) IT.seen(dlg, '(max-width: 640px)');
    d.documentElement.classList.add('le-qs-open');
    input.focus();
    if (!coarse()) input.select();
    /* Everything else arrives in the background and fills in what is already shown. */
    var then = function () { if (dlg.open) paint(); };
    if (sc === 'design') {
      if (!window.LEStudioApps) need('panels2').then(function () { SRC.apps = null; then(); }, function () {});
      loadTemplates().then(then);
    } else if (!(window.PS && PS.inspector)) need('inspector').then(function () { DATA.pdf = null; then(); }, function () {});
    loadGuides().then(then);
    loadTips().then(then);
    return true;
  }
  function close() {
    if (!dlg || !dlg.open) return;
    try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); }
    d.documentElement.classList.remove('le-qs-open');
    if (back && back.focus && d.contains(back)) { try { back.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
    back = null;
  }

  /* ---------- The same search for a page (the studio home's results page, le-studio-home.js) ----------
     query(q, { kinds }) answers at once with one promise per group, each with the same ranking, words and typo tolerance
     as the quick search above, and each result runs as it does here: { tools, templates, photos, vectors, fonts, help }.
       tools      [{ key, name, desc, icon, ext, maker, run }]       best first; maker: a quick maker row from the apps list
       templates  [{ key, id, name, desc, thumb, ar, run }]          every match, best first
       photos     [{ key, name, thumb, w, h, run }]                  the free photo library on this device
       vectors    [{ key, name, kind, run, paint(art) }]             paint(art) draws the vector into art (false: none)
       fonts      [{ key, family, run, preview() }]                  preview() resolves to a CSS family for the sample
       help       [{ key, name, desc, icon, ext, run }]
     Vectors and fonts need a design to go into: with none open, a square design is made first. Design Studio only. */
  function withDesign(fn) {
    return function () {
      var c = studio();
      if (!c) return;
      if (!(c.S && c.S.project) && c.newDesign) { c.newDesign(1080, 1080, 'Untitled design'); setTimeout(fn, 60); return; }
      fn();
    };
  }
  function vectorTile(kit, it) {
    return function (art) {
      if (!kit || !kit.itemTile) return false;
      var tile = kit.itemTile(studio(), it), t0 = Date.now();
      var timer = setInterval(function () {
        if (tile.classList.contains('is-loading') && Date.now() - t0 < 15000) return;
        clearInterval(timer);
        var pic = tile.classList.contains('is-missing') ? null : tile.querySelector('svg, img');
        if (pic) { art.innerHTML = ''; art.appendChild(pic); art.classList.add('is-ready'); }
        else if (art.__gone) art.__gone();
      }, 60);
      if (tile.__elPaint) tile.__elPaint();
      return true;
    };
  }
  function query(q, o) {
    o = o || {};
    q = String(q == null ? '' : q).trim();
    var kinds = o.kinds || ['tools', 'templates', 'photos', 'vectors', 'fonts', 'help'];
    var want = function (k) { return kinds.indexOf(k) >= 0; };
    var out = {}, none = Promise.resolve([]);
    if (!ST.sc) ST.sc = 'design';
    if (!q || scope() !== 'design') { kinds.forEach(function (k) { out[k] = none; }); return out; }
    if (want('tools')) {
      out.tools = Promise.all([window.LEStudioApps ? Promise.resolve() : need('panels2').catch(function () {}), loadGuides()]).then(function () {
        if (window.LEStudioApps) SRC.apps = null;
        return rank(designStatic().concat(appEntries(), featureEntries()), q, 60).map(function (e) {
          return { key: e.key, name: e.name, desc: e.desc, icon: e.icon, ext: !!e.ext, maker: /^a:maker-/.test(e.key), expert: !!e.expert, run: e.run };
        });
      });
      out.pins = loadGuides().then(function () { return pinsFor(q).map(function (e) { return { key: e.key, pin: e.pin, name: e.name, desc: e.desc, run: e.run }; }); });
    }
    if (want('templates')) {
      out.templates = loadTemplates().then(function (list) {
        return rank(list, q, 400).map(function (e) { return { key: e.key, id: e.key.slice(3), name: e.name, desc: e.desc, thumb: e.thumb, ar: e.ar, run: e.run }; });
      });
    }
    if (want('photos')) {
      out.photos = need('stockui').then(function () { return window.LEStudioStock.ready(); }).then(function () {
        var S = window.LEStudioStock, r = S.search(q);
        return (r && r.items || []).slice(0, 60).map(function (it, i) {
          var src = S.thumbOf(it);
          return src ? { key: 'ph:' + (it.id || it.key || i), name: it.alt || 'Photo', thumb: src, w: it.w, h: it.h, run: function () { S.use('add', it, studio()); } } : null;
        }).filter(Boolean);
      }).catch(function () { return []; });
    }
    if (want('vectors')) {
      var saved = { q: ST.q, vkind: ST.vkind, vstyle: ST.vstyle };
      ST.q = q; ST.vkind = ''; ST.vstyle = '';
      var key = vectorKey();
      ST.q = saved.q; ST.vkind = saved.vkind; ST.vstyle = saved.vstyle;
      out.vectors = new Promise(function (res) {
        var m = MEDIA[key];
        var done = function () {
          res((m.items || []).map(function (it) {
            return { key: 'vx:' + it.kind + ':' + it.id, name: it.name, kind: it._k || it.kind, paint: vectorTile(m.kit, it), run: withDesign(function () { m.kit.insertItem(studio(), it); }) };
          }));
        };
        if (m && m.state === 'done') { done(); return; }
        if (m) { var iv = setInterval(function () { if (m.state === 'done') { clearInterval(iv); done(); } }, 100); return; }
        ST.q = q; ST.vkind = ''; ST.vstyle = '';
        m = vectors(function () { done(); });
        ST.q = saved.q; ST.vkind = saved.vkind; ST.vstyle = saved.vstyle;
        if (m.state === 'done') done();
      });
    }
    if (want('fonts')) {
      out.fonts = need('fonts').then(function () { return LE.fonts.ready(); }).then(function () {
        return (LE.fonts.search(q) || []).filter(function (f) { return f && f.family; }).slice(0, 24).map(function (f) {
          var fam = f.family;
          return { key: 'ft:' + fam, family: fam, run: withDesign(function () { useFont(fam); }),
            preview: function () { return LE.fonts.preview ? Promise.resolve(LE.fonts.preview(fam)).catch(function () { return null; }) : Promise.resolve(null); } };
        });
      }).catch(function () { return []; });
    }
    if (want('help')) {
      out.help = loadGuides().then(function () {
        return helpResults_(q).filter(function (e) { return !e.tip; }).map(function (e) { var g = e.guide || {}; return { key: e.key, name: e.name, desc: e.desc, icon: e.icon, ext: !!e.ext, pic: g.pic ? ROOT + g.pic : '', group: g.group || '', meta: g.meta || '', run: e.run }; });
      });
    }
    return out;
  }
  /* helpResults for any query (the quick search's own uses ST.q). */
  function helpResults_(q) {
    var seen = {};
    return guidesFirst(rank(guideEntries().concat(tipEntries()), q, 60).filter(function (e) { if (seen[e.nn]) return false; seen[e.nn] = 1; return true; })).slice(0, 30);
  }

  window.LEStudioSearch = {
    open: open, close: close, scope: scope, query: query,
    /* The word table, pins and Expert features (apps.json), for quick() below. */
    ready: function () { if (!ST.sc) ST.sc = scope() || 'design'; return loadGuides(); },
    /* At once, for a type-ahead (the studio home): { pins, tools } with the tools and apps of the Design Studio, Expert
       features included, best first. Empty until ready() has answered. */
    quick: function (q, n) {
      q = String(q == null ? '' : q).trim();
      if (!q || scope() !== 'design') return { pins: [], tools: [] };
      ST.sc = 'design';
      return {
        pins: pinsFor(q).map(function (e) { return { key: e.key, pin: e.pin, name: e.name, desc: e.desc, run: e.run }; }),
        tools: rank(designStatic().concat(appEntries(), featureEntries()), q, n || 8).map(function (e) { return { key: e.key, name: e.name, desc: e.desc, icon: e.icon, expert: !!e.expert, score: e._s, run: e.run }; })
      };
    },
    /* The free online photo libraries, searched for q (the stock gallery; it asks before anything leaves the device). */
    online: function (q) {
      return need('stockui').then(function () { var S = window.LEStudioStock; S.set({ q: q || '' }); S.open({ c: studio(), mode: 'add' }); });
    },
    isOpen: function () { return !!(dlg && dlg.open); },
    /* For tests: the visible results in order, [{ key, name, section }] */
    results: function () {
      return dlg ? options().map(function (o) { var s = o.closest('.qs-sec'); var b = o.querySelector('b, .qs-cap'); return { key: o.getAttribute('data-k'), name: b ? b.textContent : '', section: s ? s.getAttribute('aria-label') : '' }; }) : [];
    },
    _rank: function (q) { return rank(ST.sc === 'pdf' || scope() === 'pdf' ? pdfStatic() : designStatic().concat(appEntries()), q, 10).map(function (e) { return e.name; }); }
  };
})();
