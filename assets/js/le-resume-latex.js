/* JustEdit CV and résumé, part 3 of 4: LaTeX source (docs/RESUME.md).
   LE.resumeLatex.build(doc, design) -> { tex, files: [{ name, data }] } and LE.resumeLatex.download(doc, design).
   The source compiles with pdfLaTeX (Overleaf's default) using TeX Live packages only. It follows the design's layout
   (one or two columns), heading style, entry style, accent colour and the nearest TeX Live font, and turns on
   \pdfgentounicode so the compiled PDF's text can be copied and parsed. A photo is saved beside the .tex in a zip.
   Needs le-resume-core.js. ES2018. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  var RS = LE.resume;
  if (!RS) return;

  /* ---------- escaping ---------- */
  var MAP = { '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '$': '\\$', '&': '\\&', '#': '\\#', '%': '\\%', '_': '\\_', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}',
    '\u2013': '--', '\u2014': '---', '\u2018': '`', '\u2019': "'", '\u201C': '``', '\u201D': "''", '\u2022': '\\textbullet{}', '\u00B7': '\\textperiodcentered{}', '\u2026': '\\ldots{}',
    '\u20B9': 'Rs.~', '\u20AC': '\\texteuro{}', '\u00A0': '~', '<': '\\textless{}', '>': '\\textgreater{}', '|': '\\textbar{}' };
  function tex(s) {
    s = String(s == null ? '' : s);
    var out = '';
    Array.from(s).forEach(function (ch) {
      if (MAP[ch] != null) { out += MAP[ch]; return; }
      var cp = ch.codePointAt(0);
      /* pdfLaTeX with T1 covers Latin; anything outside (emoji, other scripts) is left out rather than breaking the build */
      if (cp < 0x20) return;
      if (cp > 0x24F && !(cp >= 0x2000 && cp <= 0x206F)) { out += ''; return; }
      out += ch;
    });
    return out;
  }
  function url(u) { return String(u || '').replace(/[\\{}%#~^\s]/g, function (c) { return c === '%' ? '\\%' : c === '#' ? '\\#' : c === '~' ? '\\~{}' : ''; }); }
  function href(u) { u = String(u || '').trim(); return /^[a-z]+:/i.test(u) ? u : 'https://' + u; }
  function runs(rs) { return rs.map(function (r) { var t = tex(r.t); if (r.b) t = '\\textbf{' + t + '}'; if (r.i) t = '\\textit{' + t + '}'; return t; }).join(''); }
  /* rich text -> paragraphs and itemize lists */
  function rich(text) {
    var blocks = RS.parse(text), out = [], inList = false;
    blocks.forEach(function (b) {
      if (b.li && !inList) { out.push('\\begin{itemize}'); inList = true; }
      if (!b.li && inList) { out.push('\\end{itemize}'); inList = false; }
      out.push(b.li ? '  \\item ' + runs(b.runs) : runs(b.runs) + '\\par');
    });
    if (inList) out.push('\\end{itemize}');
    return out.join('\n');
  }
  function hexOf(c) { return String(c || '#000000').replace('#', '').toUpperCase(); }

  /* ---------- fonts: the nearest TeX Live family ---------- */
  var FONTS = {
    'Lato': '\\usepackage[default]{lato}',
    'Source Sans 3': '\\usepackage[default]{sourcesanspro}',
    'Source Serif 4': '\\usepackage[default]{sourceserifpro}',
    'Open Sans': '\\usepackage[default]{opensans}',
    'Roboto': '\\usepackage[sfdefault]{roboto}',
    'IBM Plex Sans': '\\usepackage[sfdefault]{plex-sans}',
    'Montserrat': '\\usepackage[defaultfam]{montserrat}',
    'Raleway': '\\usepackage[default]{raleway}',
    'EB Garamond': '\\usepackage{ebgaramond}',
    'Public Sans': '\\usepackage[sfdefault]{roboto}'
  };
  var SERIF = /Garamond|Baskerville|Serif|Lora|Playfair|Fraunces|Merriweather|Crimson|Spectral|Literata|Newsreader|Cormorant/;
  function fontLine(des) {
    var body = des.fonts.body[0];
    if (FONTS[body]) return FONTS[body];
    if (SERIF.test(body)) return '\\usepackage{libertine}';
    return '\\usepackage{tgheros}\n\\renewcommand{\\familydefault}{\\sfdefault}';
  }

  /* ---------- pieces ---------- */
  function contact(doc, sep) {
    return RS.TYPES && LE.resumeRender ? LE.resumeRender.contactList(doc).map(function (c) {
      return c.url ? '\\href{' + url(c.url) + '}{' + tex(c.t) + '}' : tex(c.t);
    }).join(sep) : '';
  }
  function headingDef(des, side) {
    var st = des.heading, caps = des.headCaps != null ? des.headCaps : st !== 'plain' && st !== 'center';
    var up = caps ? '\\MakeUppercase' : '';
    var col = st === 'plain' || st === 'side' ? '' : '\\color{accent}';
    if (st === 'center') return '\\titleformat{\\section}{\\centering\\large\\bfseries\\color{accent}}{}{0pt}{' + up + '}[\\vspace{-0.4ex}{\\color{accent!30}\\titlerule}]';
    if (st === 'bar' || st === 'pill' || st === 'dot' || st === 'underline') return '\\titleformat{\\section}{\\large\\bfseries' + col + '}{}{0pt}{\\textcolor{accent}{\\rule[-0.15ex]{3pt}{1.6ex}}\\hspace{6pt}' + up + '}';
    if (st === 'block') return '\\titleformat{\\section}{\\large\\bfseries\\color{accent}}{}{0pt}{' + up + '}[\\vspace{-0.3ex}{\\color{accent!25}\\titlerule[2.5pt]}]';
    if (st === 'plain') return '\\titleformat{\\section}{\\large\\bfseries}{}{0pt}{' + up + '}';
    return '\\titleformat{\\section}{\\large\\bfseries' + col + '}{}{0pt}{' + up + '}[\\vspace{-0.4ex}\\titlerule]';
  }
  function entry(des, sec, it, ds) {
    var T = RS.TYPES[sec.type].item, dates = tex(RS.range(it, ds)), lines = [];
    var title = tex(T === 'school' ? it.degree : (it.role || it.name || '')), org = tex(it.org || ''), loc = tex(it.location || '');
    if (des.entry === 'org') {
      lines.push('\\textbf{' + (org || title) + '}\\hfill ' + loc + '\\\\');
      if (org && title) lines.push('\\textit{' + title + '}\\hfill ' + dates + '\\\\');
      else if (dates) lines.push('\\hfill ' + dates + '\\\\');
    } else if (des.entry === 'stacked') {
      lines.push('\\textbf{' + (title || org) + '}\\\\');
      if (title && org) lines.push('\\textcolor{accent}{' + org + '}\\\\');
      var meta = [title ? loc : '', dates].filter(Boolean).join(' \\textperiodcentered{} ');
      if (meta) lines.push('{\\small\\color{muted}' + meta + '}\\\\');
    } else {
      lines.push('\\textbf{' + (title || org) + '}\\hfill {\\small ' + dates + '}\\\\');
      var ol = [org, loc].filter(Boolean).join(', ');
      if (title && ol) lines.push('\\textit{' + ol + '}\\\\');
    }
    if (T === 'school' && it.score) lines.push(tex(it.score) + '\\\\');
    if (it.link) lines.push('\\href{' + url(href(it.link)) + '}{' + tex(it.link) + '}\\\\');
    var s = lines.join('\n');
    if (s.slice(-2) === '\\\\') s = s.slice(0, -2) + '\\par';
    if (it.text) s += '\n' + rich(it.text);
    return s + '\n\\vspace{4pt}';
  }
  function body(des, sec, ds, side) {
    var T = RS.TYPES[sec.type].item, its = sec.items.filter(function (it) { return !it.hidden && RS.itemText(it); });
    if (sec.type === 'skills') return its.map(function (it) { return (it.name ? '\\textbf{' + tex(it.name) + ':} ' : '') + tex(String(it.items || '').split(/\s*[,;\n]\s*/).filter(Boolean).join(', ')) + '\\par'; }).join('\n');
    if (sec.type === 'languages') return its.map(function (it) { return tex(it.name) + (it.level ? ' (' + RS.LANG_LEVELS[it.level] + ')' : ''); }).join(side ? '\\par\n' : ' \\textperiodcentered{} ') + '\\par';
    if (T === 'text') return its.map(function (it) { return rich(it.text); }).join('\n');
    if (T === 'job' || T === 'school' || T === 'project' || (T === 'entry' && its.some(function (it) { return it.start || it.end; }))) return its.map(function (it) { return entry(side ? Object.assign({}, des, { entry: 'stacked' }) : des, sec, it, ds); }).join('\n');
    return its.map(function (it) {
      var d = RS.fmtDate(it.end, ds);
      var s = '\\textbf{' + tex(it.name || '') + '}' + (d && !side ? '\\hfill {\\small ' + tex(d) + '}' : '') + '\\\\\n';
      var sub = [it.org || it.role, it.contact, side ? d : ''].filter(Boolean).map(tex).join(' \\textperiodcentered{} ');
      if (sub) s += '{\\small\\color{muted}' + sub + '}\\\\\n';
      if (it.link) s += '\\href{' + url(href(it.link)) + '}{' + tex(it.link) + '}\\\\\n';
      s = s.replace(/\\\\\n$/, '\\par\n');
      if (it.text) s += rich(it.text) + '\n';
      return s + '\\vspace{3pt}';
    }).join('\n');
  }

  /* ---------- the document ---------- */
  function build(doc, des) {
    doc = RS.sanitize(doc);
    des = des || (LE.resumeRender ? LE.resumeRender.design(doc.design) : null);
    if (!des) throw new Error('design missing');
    var two = des.layout === 'side-left' || des.layout === 'side-right';
    var accent = doc.accent || des.c.accent, band = two && des.c.band;
    var photo = des.photo && doc.photo && doc.photo.show && doc.photo.src ? doc.photo : null;
    var ds = doc.dateStyle, B = doc.basics, L = [];
    L.push('% ' + (B.name || 'Résumé') + ' - made with JustEdit (justedit.io), design "' + des.name + '".');
    L.push('% Compile with pdfLaTeX (the default on Overleaf). Fonts are the nearest TeX Live match to the design.');
    L.push('% Text outside the Latin alphabet is left out: pdfLaTeX cannot typeset it without extra set-up.');
    L.push('\\documentclass[' + (des.size >= 10 ? '11pt' : '10pt') + ',' + (doc.paper === 'Letter' ? 'letterpaper' : 'a4paper') + ']{article}');
    var m = ((des.margin || 48) / 72 * 2.54).toFixed(1);
    L.push('\\usepackage[' + (doc.paper === 'Letter' ? 'letterpaper' : 'a4paper') + ',top=' + Math.min(1.8, m) + 'cm,bottom=1.6cm,left=' + m + 'cm,right=' + m + 'cm]{geometry}');
    L.push('\\usepackage[T1]{fontenc}', '\\usepackage[utf8]{inputenc}', '\\usepackage{textcomp}', fontLine(des));
    L.push('\\usepackage[dvipsnames]{xcolor}', '\\usepackage{titlesec}', '\\usepackage{enumitem}', '\\usepackage[hidelinks]{hyperref}');
    if (photo) L.push('\\usepackage{graphicx}', '\\usepackage{tikz}');
    if (two) L.push('\\usepackage{paracol}');
    if (band) L.push('\\usepackage{eso-pic}');
    L.push('\\definecolor{accent}{HTML}{' + hexOf(accent) + '}', '\\definecolor{muted}{HTML}{' + hexOf(des.c.muted) + '}', '\\definecolor{ink}{HTML}{' + hexOf(des.c.ink) + '}');
    if (band) L.push('\\definecolor{band}{HTML}{' + hexOf(des.c.band) + '}', '\\definecolor{bandink}{HTML}{' + hexOf(des.c.bandInk || 'FFFFFF') + '}');
    L.push('% Copyable, parsable text in the PDF (pdfLaTeX only)', '\\ifdefined\\pdfgentounicode\\input{glyphtounicode}\\pdfgentounicode=1\\fi');
    L.push('\\hypersetup{pdftitle={' + tex(B.name) + (B.title ? ' -- ' + tex(B.title) : '') + '},pdfauthor={' + tex(B.name) + '},pdfsubject={Resume}}');
    L.push('\\pagestyle{empty}', '\\setlength{\\parindent}{0pt}', '\\setlength{\\parskip}{0pt}', '\\color{ink}');
    L.push('\\makeatletter', headingDef(des), '\\makeatother');
    L.push('\\titlespacing*{\\section}{0pt}{12pt}{5pt}');
    L.push('\\setlist[itemize]{leftmargin=1.2em,itemsep=1pt,topsep=2pt,parsep=0pt,label=' + (des.group === 'Creative' ? '\\textcolor{accent}{--}' : '\\textcolor{accent}{\\textbullet}') + '}');
    if (two) L.push('\\columnratio{' + (des.layout === 'side-left' ? '0.31' : '0.69') + '}', '\\setlength{\\columnsep}{1.4cm}');
    if (band) {
      var bw = ((des.sideW || 180) / 72 * 2.54).toFixed(2);
      var px = des.layout === 'side-left' ? '0' : '\\LenToUnit{\\dimexpr\\paperwidth-' + bw + 'cm\\relax}';
      L.push('\\AddToShipoutPictureBG{\\AtPageLowerLeft{\\put(' + px + ',0){\\color{band}\\rule{' + bw + 'cm}{\\paperheight}}}}');
    }
    L.push('', '\\begin{document}', '');

    var photoTex = photo ? (photo.shape === 'circle'
      ? '\\begin{tikzpicture}\\clip (0,0) circle (1.3cm);\\node at (0,0) {\\includegraphics[width=2.6cm]{photo}};\\end{tikzpicture}'
      : '\\includegraphics[width=2.6cm]{photo}') : '';
    var nameTex = '{\\Huge\\bfseries ' + (des.nameCaps ? '\\MakeUppercase{' + tex(B.name) + '}' : tex(B.name)) + '}';
    var titleTex = B.title ? '{\\large\\color{accent} ' + tex(B.title) + '}' : '';
    var vis = RS.visible(doc);
    var sideTypes = { skills: 1, languages: 1, certifications: 1, awards: 1, interests: 1, references: 1 };
    var toSide = function (s) { return two && (s.side === 'side' || (s.side !== 'main' && sideTypes[s.type])); };
    var sec = function (s, side) { return '\\section*{' + tex(s.title) + '}\n' + body(des, s, ds, side) + '\n'; };
    var summary = RS.plain(doc.summary).trim() ? '\\section*{' + tex(doc.summaryTitle || 'Summary') + '}\n' + rich(doc.summary) + '\n' : '';

    if (two) {
      var sideTex = [], mainTex = [];
      if (photo) sideTex.push('\\begin{center}' + photoTex + '\\end{center}\\vspace{6pt}');
      sideTex.push('\\section*{Contact}', LE.resumeRender.contactList(doc).map(function (c) { return c.url ? '\\href{' + url(c.url) + '}{' + tex(c.t) + '}' : tex(c.t); }).join('\\par\n') + '\\par');
      vis.filter(toSide).forEach(function (s) { sideTex.push(sec(s, true)); });
      mainTex.push(nameTex + '\\par\\vspace{4pt}', titleTex ? titleTex + '\\par' : '', '\\vspace{8pt}', summary);
      vis.filter(function (s) { return !toSide(s); }).forEach(function (s) { mainTex.push(sec(s, false)); });
      var first = des.layout === 'side-left' ? sideTex : mainTex, second = des.layout === 'side-left' ? mainTex : sideTex;
      L.push('\\begin{paracol}{2}');
      if (band) L.push(des.layout === 'side-left' ? '\\color{bandink}' : '');
      L.push(first.filter(Boolean).join('\n'));
      L.push('\\switchcolumn', band ? (des.layout === 'side-left' ? '\\color{ink}' : '\\color{bandink}') : '');
      L.push(second.filter(Boolean).join('\n'));
      L.push('\\end{paracol}');
    } else {
      var centre = des.header === 'center';
      if (centre) {
        L.push('\\begin{center}');
        if (photoTex) L.push(photoTex + '\\\\[4pt]');
        L.push(nameTex + '\\\\[4pt]', titleTex ? titleTex + '\\\\[3pt]' : '', '{\\small ' + contact(doc, ' \\quad\\textperiodcentered\\quad ') + '}', '\\end{center}');
      } else if (des.header === 'split' || des.header === 'block' || des.header === 'strip') {
        L.push('\\begin{minipage}[t]{0.6\\linewidth}', nameTex + '\\\\[4pt]', titleTex, '\\end{minipage}\\hfill', '\\begin{minipage}[t]{0.38\\linewidth}\\raggedleft\\small',
          LE.resumeRender.contactList(doc).map(function (c) { return c.url ? '\\href{' + url(c.url) + '}{' + tex(c.t) + '}' : tex(c.t); }).join('\\\\\n'), '\\end{minipage}', '\\par\\vspace{6pt}\\hrule\\vspace{4pt}');
      } else {
        if (photoTex) L.push('\\begin{minipage}[c]{0.74\\linewidth}');
        L.push(nameTex + '\\\\[4pt]', titleTex ? titleTex + '\\\\[4pt]' : '', '{\\small ' + contact(doc, ' \\quad\\textperiodcentered\\quad ') + '}');
        if (photoTex) L.push('\\end{minipage}\\hfill', '\\begin{minipage}[c]{0.22\\linewidth}\\raggedleft', photoTex, '\\end{minipage}');
        L.push('\\par');
      }
      L.push(summary);
      vis.forEach(function (s) { L.push(sec(s, false)); });
    }
    L.push('\\end{document}', '');
    var files = [];
    if (photo) files.push({ name: 'photo.' + (/^data:image\/png/.test(photo.src) ? 'png' : 'jpg'), data: photo.src });
    return { tex: L.filter(function (x) { return x !== ''; }).join('\n').replace(/\n{3,}/g, '\n\n'), files: files };
  }

  function dataBytes(src) {
    var m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(src || '');
    if (!m) return null;
    var bin = atob(m[2]), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  /* -> Promise<{ blob, name }>: a .tex file, or a .zip with the photo */
  function file(doc, des) {
    var out = build(doc, des), base = RS.fileBase(RS.sanitize(doc));
    if (!out.files.length) return Promise.resolve({ blob: new Blob([out.tex], { type: 'application/x-tex;charset=utf-8' }), name: base + '.tex' });
    var root = (global.document && document.documentElement.getAttribute('data-root')) || '';
    var load = global.JSZip ? Promise.resolve() : (LE.lazy ? Promise.resolve(LE.lazy(root + 'assets/vendor/jszip.min.js')) : Promise.reject(new Error('zip missing')));
    return load.then(function () {
      var z = new global.JSZip();
      z.file('resume.tex', out.tex);
      out.files.forEach(function (f) { var b = dataBytes(f.data); if (b) z.file(f.name, b); });
      z.file('README.txt', 'Open resume.tex in Overleaf (New project > Upload project > this zip) or run: pdflatex resume.tex\nThe photo file must stay next to resume.tex.\nMade with JustEdit on your device.\n');
      return z.generateAsync({ type: 'blob', mimeType: 'application/zip' });
    }).then(function (blob) { return { blob: blob, name: base + '-LaTeX.zip' }; });
  }

  LE.resumeLatex = { build: build, file: file, tex: tex };
})(typeof window !== 'undefined' ? window : globalThis);
