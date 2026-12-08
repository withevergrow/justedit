/* JustEdit CV and résumé, part 2 of 4: layout, designs and painters (docs/RESUME.md).
   LE.resumeRender: 30 designs (data), a layout engine that measures every word with the real font files (fontkit, the
   same bytes pdf-lib embeds, so the preview and the PDF wrap identically), an SVG painter for the preview and the
   gallery, and a PDF painter (pdf-lib, vector text in embedded subset fonts, clickable email and links).
   ATS rules the engine keeps: every word is real text; text is written in reading order (header, summary, side column,
   main column), so a parser that reads the content stream gets the same order a person does; headings are words, never
   pictures; bars, dots and icons are decoration beside text that says the same thing. opts.ats lays any design out as
   one column in its own fonts and colour ("ATS copy").
   Needs le-resume-core.js. ES2018. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  var RS = LE.resume;
  if (!RS) return;

  function asset(path) { var r = (global.document && document.documentElement.getAttribute('data-root')) || ''; return r + path; }
  function lazy(path) { return LE.lazy ? Promise.resolve(LE.lazy(asset(path))) : Promise.reject(new Error('loader missing')); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function n2(v) { return Math.round(v * 100) / 100; }

  /* ---------- colour ---------- */
  function hex(c) { var m = /^#?([0-9a-f]{6})$/i.exec(String(c || '')); return m ? '#' + m[1].toUpperCase() : null; }
  function rgb(c) { c = hex(c) || '#000000'; return [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255]; }
  function lum(c) { var v = rgb(c).map(function (x) { return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return '#' + x.map(function (v, i) { var n = Math.round((v * (1 - t) + y[i] * t) * 255); return ('0' + n.toString(16)).slice(-2); }).join('').toUpperCase(); }
  function inkOn(bg) { return contrast(bg, '#FFFFFF') >= contrast(bg, '#141414') ? '#FFFFFF' : '#141414'; }
  /* darken (or lighten) c until it reaches ratio r against bg */
  function readable(c, bg, r) {
    c = hex(c) || '#333333'; var dark = lum(bg) > 0.4, k = 0;
    while (contrast(c, bg) < r && k < 20) { c = mix(c, dark ? '#000000' : '#FFFFFF', 0.12); k++; }
    return c;
  }

  /* =====================================================================
     Designs. fonts: [family, weight, italic?] per role. c: ink, muted, faint, accent, rule, soft, band, bandInk, paper.
     layout: single | side-left | side-right. header: left | center | split | band | bigname | monogram | block | strip.
     heading: rule | line | bar | underline | plain | center | pill | side | block | dot | number.
     entry: classic | org | stacked | dates | timeline | card. skills: inline | tags | bars | dots | columns.
     ats: 'best' (one column) or 'good' (two columns; the PDF keeps reading order and an ATS copy is offered).
     ===================================================================== */
  function F(name, head, body, extra) {
    var o = { name: name, head: head, body: body, bold: [body[0], Math.max(600, extra && extra.bw || 600)], italic: [body[0], body[1], true], label: extra && extra.label || [body[0], 600] };
    if (extra && extra.bold) o.bold = extra.bold;
    return o;
  }
  var DESIGNS = [
    /* ---------- Standard: one column, quiet, the safest for tracking systems ---------- */
    { id: 'meridian-cv', name: 'Meridian', group: 'Standard', blurb: 'Clean sans, rules under headings', fonts: F(['Inter', 700], ['Inter', 700], ['Inter', 400]),
      c: { ink: '#14181F', muted: '#4A5361', faint: '#7A8494', accent: '#1F3A5F', rule: '#C9D1DC', soft: '#EEF2F7' },
      layout: 'single', header: 'left', heading: 'rule', entry: 'classic', skills: 'inline', size: 9.3, nameSize: 26, margin: 50 },
    { id: 'ivy', name: 'Ivy', group: 'Standard', blurb: 'Traditional serif, centred, school first', fonts: F(['EB Garamond', 600], ['EB Garamond', 600], ['EB Garamond', 400], { bw: 600 }),
      c: { ink: '#111111', muted: '#3F3F3F', faint: '#6E6E6E', accent: '#111111', rule: '#9C9C9C', soft: '#F1F0EC' },
      layout: 'single', header: 'center', heading: 'rule', entry: 'org', skills: 'inline', size: 10.6, nameSize: 25, nameCaps: true, nameLs: 2, headCaps: true, margin: 54 },
    { id: 'executive', name: 'Executive', group: 'Standard', blurb: 'Serif name, contact on the right', fonts: F(['Libre Baskerville', 700], ['Libre Baskerville', 700], ['Source Sans 3', 400]),
      c: { ink: '#1E1A18', muted: '#514843', faint: '#857A73', accent: '#7A2E2E', rule: '#D8CFC9', soft: '#F6F0EC' },
      layout: 'single', header: 'split', heading: 'line', entry: 'classic', skills: 'inline', size: 9.8, nameSize: 23, margin: 50 },
    { id: 'clarity', name: 'Clarity', group: 'Standard', blurb: 'Friendly sans, stacked details', fonts: F(['Lato', 700], ['Lato', 700], ['Lato', 400], { bw: 700 }),
      c: { ink: '#0F2324', muted: '#475B5D', faint: '#7A8C8E', accent: '#0F5F63', rule: '#CFE0E0', soft: '#EBF4F4' },
      layout: 'single', header: 'left', heading: 'plain', entry: 'stacked', skills: 'inline', size: 9.8, nameSize: 27, headCaps: true, margin: 50 },
    { id: 'compact', name: 'Compact', group: 'Standard', blurb: 'Dense and tidy, fits more on one page', fonts: F(['Source Sans 3', 700], ['Source Sans 3', 700], ['Source Sans 3', 400], { bw: 600 }),
      c: { ink: '#1A1A1A', muted: '#484848', faint: '#767676', accent: '#2B2B2B', rule: '#BDBDBD', soft: '#F2F2F2' },
      layout: 'single', header: 'center', heading: 'rule', entry: 'classic', skills: 'inline', size: 9, nameSize: 21, headCaps: true, margin: 38, tight: true },
    { id: 'scholar', name: 'Scholar', group: 'Standard', blurb: 'Academic CV, dates in the margin', fonts: F(['Source Serif 4', 600], ['Source Serif 4', 600], ['Source Serif 4', 400]),
      c: { ink: '#1B1E24', muted: '#4B505A', faint: '#7C818B', accent: '#22406B', rule: '#C6CCD6', soft: '#EFF2F6' },
      layout: 'single', header: 'center', heading: 'underline', entry: 'dates', skills: 'inline', size: 9.8, nameSize: 24, margin: 54 },
    { id: 'engineer', name: 'Engineer', group: 'Standard', blurb: 'Technical, mono labels, skill columns', fonts: F(['IBM Plex Sans', 700], ['IBM Plex Sans', 600], ['IBM Plex Sans', 400], { label: ['IBM Plex Mono', 500] }),
      c: { ink: '#121619', muted: '#454B52', faint: '#757C84', accent: '#0B6E4F', rule: '#CBD5D0', soft: '#EAF4EF' },
      layout: 'single', header: 'left', heading: 'bar', entry: 'classic', skills: 'columns', size: 9.2, nameSize: 25, margin: 48, monoDates: true },
    { id: 'plain-cv', name: 'Plain', group: 'Standard', blurb: 'No colour, no frills, reads anywhere', fonts: F(['Roboto', 700], ['Roboto', 700], ['Roboto', 400], { bw: 700 }),
      c: { ink: '#111111', muted: '#424242', faint: '#6F6F6F', accent: '#111111', rule: '#BDBDBD', soft: '#F2F2F2' },
      layout: 'single', header: 'left', heading: 'plain', entry: 'classic', skills: 'inline', size: 9.6, nameSize: 22, headCaps: true, margin: 50 },
    { id: 'heritage-cv', name: 'Heritage', group: 'Standard', blurb: 'Serif headings between fine rules', fonts: F(['Lora', 600], ['Lora', 600], ['Lato', 400], { bw: 700 }),
      c: { ink: '#1F1B16', muted: '#554C42', faint: '#887E73', accent: '#5B3A1E', rule: '#D3C7B8', soft: '#F5EFE6' },
      layout: 'single', header: 'center', heading: 'center', entry: 'org', skills: 'inline', size: 9.6, nameSize: 26, margin: 52, doubleRule: true },
    { id: 'swiss-cv', name: 'Swiss', group: 'Standard', blurb: 'Grid: headings in the left column', fonts: F(['Inter', 700], ['Inter', 600], ['Inter', 400]),
      c: { ink: '#111111', muted: '#4A4A4A', faint: '#7B7B7B', accent: '#D22E1E', rule: '#D6D6D6', soft: '#F3F3F3' },
      layout: 'single', header: 'left', heading: 'side', entry: 'classic', skills: 'inline', size: 9.2, nameSize: 30, nameLs: -0.6, margin: 46, gutter: 104 },
    { id: 'corporate', name: 'Corporate', group: 'Standard', blurb: 'Tinted heading bars, strong hierarchy', fonts: F(['Montserrat', 700], ['Montserrat', 700], ['Open Sans', 400], { label: ['Montserrat', 600] }),
      c: { ink: '#141A26', muted: '#475166', faint: '#7A8396', accent: '#24467A', rule: '#D4DBE6', soft: '#ECF1F8' },
      layout: 'single', header: 'left', heading: 'block', entry: 'classic', skills: 'inline', size: 9.1, nameSize: 25, headCaps: true, margin: 48, headerRule: true },
    { id: 'civic', name: 'Civic', group: 'Standard', blurb: 'Detailed and plain, for long careers', fonts: F(['Public Sans', 700], ['Public Sans', 700], ['Public Sans', 400]),
      c: { ink: '#1B1B1B', muted: '#454545', faint: '#717171', accent: '#1A4480', rule: '#C5CBD3', soft: '#EFF3F8' },
      layout: 'single', header: 'split', heading: 'rule', entry: 'stacked', skills: 'inline', size: 9.5, nameSize: 23, headCaps: true, margin: 48 },

    /* ---------- Creative ---------- */
    { id: 'atelier-cv', name: 'Atelier', group: 'Creative', blurb: 'Dark side column with your photo', fonts: F(['Raleway', 700], ['Raleway', 700], ['Lora', 400], { label: ['Raleway', 600] }),
      c: { ink: '#1D232B', muted: '#4E5864', faint: '#7F8995', accent: '#B5835A', rule: '#DCE1E6', soft: '#F2F4F6', band: '#1E2A38', bandInk: '#F3EEE7', bandMuted: '#B9C3CE' },
      layout: 'side-left', sideW: 186, header: 'left', heading: 'underline', entry: 'classic', skills: 'bars', size: 9.2, nameSize: 27, nameCaps: true, nameLs: 1.5, photo: 'circle', margin: 42 },
    { id: 'horizon-cv', name: 'Horizon', group: 'Creative', blurb: 'Colour band header, photo, skill tags', fonts: F(['Manrope', 800], ['Manrope', 700], ['Manrope', 400], { bw: 700 }),
      c: { ink: '#101828', muted: '#475467', faint: '#7A8699', accent: '#2F5D8A', rule: '#D9E1EA', soft: '#ECF2F8', band: '#2F5D8A', bandInk: '#FFFFFF' },
      layout: 'single', header: 'band', heading: 'dot', entry: 'classic', skills: 'tags', size: 9.2, nameSize: 27, photo: 'circle', margin: 46 },
    { id: 'canvas-cv', name: 'Canvas', group: 'Creative', blurb: 'Warm side column, timeline of roles', fonts: F(['DM Serif Display', 400], ['DM Serif Display', 400], ['DM Sans', 400], { bw: 700, label: ['DM Sans', 600] }),
      c: { ink: '#2A2320', muted: '#625650', faint: '#94877F', accent: '#A4553A', rule: '#E5D9CE', soft: '#F6EEE6', band: '#F3EBE2', bandInk: '#2A2320', bandMuted: '#6E615A' },
      layout: 'side-right', sideW: 180, header: 'left', heading: 'plain', entry: 'timeline', skills: 'tags', size: 9.2, nameSize: 32, photo: 'circle', margin: 44 },
    { id: 'monogram', name: 'Monogram', group: 'Creative', blurb: 'Your initials as a mark, refined serif', fonts: F(['Fraunces', 600], ['Fraunces', 600], ['Figtree', 400], { bw: 600 }),
      c: { ink: '#1E1B24', muted: '#524C5C', faint: '#857E8F', accent: '#5B3E8C', rule: '#DDD6E6', soft: '#F3EFF8' },
      layout: 'single', header: 'monogram', heading: 'line', entry: 'classic', skills: 'inline', size: 9.4, nameSize: 26, margin: 50 },
    { id: 'bold-cv', name: 'Bold', group: 'Creative', blurb: 'Big display name, filled heading bars', fonts: F(['Unbounded', 700], ['Space Grotesk', 700], ['Space Grotesk', 400], { bw: 600 }),
      c: { ink: '#121212', muted: '#454545', faint: '#767676', accent: '#E0482F', rule: '#DADADA', soft: '#FBEDEA' },
      layout: 'single', header: 'bigname', heading: 'pill', entry: 'classic', skills: 'tags', size: 9.2, nameSize: 34, nameCaps: true, margin: 46 },
    { id: 'timeline-cv', name: 'Timeline', group: 'Creative', blurb: 'A line through your career, photo top left', fonts: F(['Poppins', 700], ['Poppins', 600], ['Poppins', 400], { label: ['Poppins', 500] }),
      c: { ink: '#16161D', muted: '#4B4B5A', faint: '#7D7D8C', accent: '#3E5BD8', rule: '#DADDEA', soft: '#EEF1FC' },
      layout: 'single', header: 'left', heading: 'bar', entry: 'timeline', skills: 'dots', size: 8.9, nameSize: 25, photo: 'circle', photoSide: 'left', margin: 46 },
    { id: 'editorial-cv', name: 'Editorial', group: 'Creative', blurb: 'Magazine serif, numbered sections', fonts: F(['Playfair Display', 700], ['Playfair Display', 700], ['Source Serif 4', 400], { label: ['Source Sans 3', 600] }),
      c: { ink: '#161412', muted: '#4D4844', faint: '#807973', accent: '#9E2B25', rule: '#D9D2CB', soft: '#F6F1EC' },
      layout: 'single', header: 'bigname', heading: 'number', entry: 'dates', skills: 'inline', size: 9.6, nameSize: 40, margin: 50, gutter: 92 },
    { id: 'slate-cv', name: 'Slate', group: 'Creative', blurb: 'Slate side column, skill dots', fonts: F(['Inter', 800], ['Inter', 700], ['Inter', 400]),
      c: { ink: '#15181D', muted: '#4A515C', faint: '#7B828D', accent: '#3C6E91', rule: '#DADFE5', soft: '#EFF2F5', band: '#2B2F36', bandInk: '#F2F4F7', bandMuted: '#AEB6C1' },
      layout: 'side-left', sideW: 182, header: 'left', heading: 'rule', entry: 'classic', skills: 'dots', size: 9, nameSize: 27, photo: 'rounded', margin: 42 },
    { id: 'mint', name: 'Mint', group: 'Creative', blurb: 'Soft mint side column, pill headings', fonts: F(['Plus Jakarta Sans', 800], ['Plus Jakarta Sans', 700], ['Plus Jakarta Sans', 400], { bw: 700 }),
      c: { ink: '#10211B', muted: '#43574F', faint: '#768A82', accent: '#167A5B', rule: '#D2E6DD', soft: '#E6F4EE', band: '#E6F4EE', bandInk: '#10211B', bandMuted: '#4F665D' },
      layout: 'side-left', sideW: 178, header: 'left', heading: 'pill', entry: 'stacked', skills: 'tags', size: 9, nameSize: 26, photo: 'circle', margin: 42 },
    { id: 'noir-cv', name: 'Noir', group: 'Creative', blurb: 'Black name block, sharp and modern', fonts: F(['Syne', 800], ['Syne', 700], ['Inter', 400], { bw: 600 }),
      c: { ink: '#111111', muted: '#474747', faint: '#787878', accent: '#111111', rule: '#D4D4D4', soft: '#F2F2F2', band: '#111111', bandInk: '#FFFFFF', bandMuted: '#BDBDBD' },
      layout: 'single', header: 'block', heading: 'rule', entry: 'classic', skills: 'inline', size: 9.2, nameSize: 28, nameCaps: true, margin: 46 },
    { id: 'aurora-cv', name: 'Aurora', group: 'Creative', blurb: 'A colour strip down the edge', fonts: F(['Sora', 700], ['Sora', 600], ['Sora', 400], { label: ['Sora', 500] }),
      c: { ink: '#13151C', muted: '#4A4E5C', faint: '#7C8090', accent: '#7046D8', rule: '#DFDAF0', soft: '#F1EDFB', band: '#7046D8' },
      layout: 'single', header: 'strip', heading: 'dot', entry: 'classic', skills: 'tags', size: 8.9, nameSize: 26, margin: 52 },
    { id: 'studio-cv', name: 'Studio', group: 'Creative', blurb: 'Violet side column, skill bars', fonts: F(['Outfit', 700], ['Outfit', 600], ['Outfit', 400], { label: ['Outfit', 500] }),
      c: { ink: '#16131F', muted: '#4C4759', faint: '#7E798C', accent: '#5B3FD9', rule: '#E0DBF2', soft: '#F1EEFC', band: '#4B33B8', bandInk: '#FFFFFF', bandMuted: '#D3CBF5' },
      layout: 'side-right', sideW: 178, header: 'left', heading: 'underline', entry: 'classic', skills: 'bars', size: 9.4, nameSize: 29, photo: 'circle', margin: 44 },
    { id: 'paper-cv', name: 'Paper', group: 'Creative', blurb: 'Italic serif name, calm and literary', fonts: F(['Instrument Serif', 400, true], ['Instrument Serif', 400], ['Instrument Sans', 400], { bw: 600 }),
      c: { ink: '#1C1A17', muted: '#54504A', faint: '#87827B', accent: '#7A5C2E', rule: '#DCD4C8', soft: '#F6F2EA', paper: '#FFFDF8' },
      layout: 'single', header: 'center', heading: 'center', entry: 'stacked', skills: 'inline', size: 9.4, nameSize: 36, headSize: 14, headCaps: false, margin: 54 },
    { id: 'terra', name: 'Terra', group: 'Creative', blurb: 'Earthy tint header with a square photo', fonts: F(['Bricolage Grotesque', 700], ['Bricolage Grotesque', 700], ['Karla', 400], { bw: 700 }),
      c: { ink: '#24170F', muted: '#5C4A3E', faint: '#8E7B6E', accent: '#B4532A', rule: '#E8D8CB', soft: '#F8EEE6', band: '#F8EEE6', bandInk: '#24170F', bandMuted: '#6E5A4C' },
      layout: 'single', header: 'band', heading: 'underline', entry: 'timeline', skills: 'tags', size: 9.4, nameSize: 30, photo: 'rounded', margin: 46 },
    { id: 'grid-cv', name: 'Grid', group: 'Creative', blurb: 'Two columns divided by a fine rule', fonts: F(['Archivo', 800], ['Archivo', 700], ['Archivo', 400]),
      c: { ink: '#121212', muted: '#464646', faint: '#777777', accent: '#0E7C86', rule: '#D2D2D2', soft: '#EEF6F6' },
      layout: 'side-left', sideW: 170, sideRule: true, header: 'left', heading: 'plain', entry: 'classic', skills: 'columns', size: 9, nameSize: 30, headCaps: true, margin: 44 },
    { id: 'cards', name: 'Cards', group: 'Creative', blurb: 'Each role on a soft card', fonts: F(['Urbanist', 800], ['Urbanist', 700], ['Urbanist', 400], { bw: 700 }),
      c: { ink: '#141824', muted: '#4A5164', faint: '#7C8397', accent: '#E0556E', rule: '#E3E6EE', soft: '#F5F6FA', band: '#FDEEF1', bandInk: '#141824', bandMuted: '#5D5361' },
      layout: 'single', header: 'band', heading: 'plain', entry: 'card', skills: 'tags', size: 9.4, nameSize: 30, photo: 'circle', margin: 44 },
    { id: 'blueprint-cv', name: 'Blueprint', group: 'Creative', blurb: 'Engineer’s grid, numbered sections', fonts: F(['Space Grotesk', 700], ['Space Grotesk', 600], ['Inter', 400], { label: ['JetBrains Mono', 500] }),
      c: { ink: '#0F1830', muted: '#45506A', faint: '#77819B', accent: '#1D4ED8', rule: '#D5DCF0', soft: '#EDF1FD' },
      layout: 'single', header: 'split', heading: 'number', entry: 'classic', skills: 'columns', size: 9.1, nameSize: 27, margin: 46, monoDates: true },
    { id: 'sunrise', name: 'Sunrise', group: 'Creative', blurb: 'Coral side column, photo and dots', fonts: F(['Lexend', 600], ['Lexend', 600], ['Lexend', 300], { bw: 500, label: ['Lexend', 500] }),
      c: { ink: '#1E1614', muted: '#57493F', faint: '#8A7A70', accent: '#C2412D', rule: '#EEDAD3', soft: '#FCEFEA', band: '#C2412D', bandInk: '#FFFFFF', bandMuted: '#F7D2C8' },
      layout: 'side-left', sideW: 180, header: 'left', heading: 'line', entry: 'stacked', skills: 'dots', size: 9.2, nameSize: 28, photo: 'circle', margin: 42 },
    { id: 'lumen-cv', name: 'Lumen', group: 'Creative', blurb: 'Airy indigo, headings in the margin', fonts: F(['Figtree', 800], ['Figtree', 700], ['Figtree', 400], { bw: 600 }),
      c: { ink: '#14162A', muted: '#4A4D66', faint: '#7C7F99', accent: '#4F46E5', rule: '#DFE0F2', soft: '#EFEFFD' },
      layout: 'single', header: 'monogram', heading: 'side', entry: 'stacked', skills: 'tags', size: 9.2, nameSize: 28, margin: 46, gutter: 100 }
  ];
  /* ---------- With images: textures and photos from the site's own library (assets/photos/stock, stock-local.json),
     cropped to their zone and toned on a canvas until every text on them passes 4.5:1 (prepareMedia) ---------- */
  var STOCK = 'assets/photos/stock/';
  DESIGNS.push(
    { id: 'marble', name: 'Marble', group: 'With images', blurb: 'Carrara marble paper, refined serif', fonts: F(['Cormorant Garamond', 600], ['Cormorant Garamond', 700], ['Jost', 400], { label: ['Jost', 500] }),
      c: { ink: '#1E1B18', muted: '#4F4842', faint: '#6F675F', accent: '#7A5C2E', rule: '#CFC6BA', soft: '#F2EDE6' },
      layout: 'single', header: 'center', heading: 'center', entry: 'stacked', skills: 'inline', size: 9.5, nameSize: 34, nameCaps: true, nameLs: 1.4, headCaps: true, margin: 56,
      media: { src: STOCK + 'texture-paper-marble/texture-paper-marble-001.webp', zone: 'page', tone: 'light' } },
    { id: 'dusk', name: 'Dusk', group: 'With images', blurb: 'Midnight-to-teal photo header', fonts: F(['Manrope', 800], ['Manrope', 700], ['Manrope', 400], { bw: 700 }),
      c: { ink: '#0F1A24', muted: '#44525F', faint: '#6B7885', accent: '#0F6E7A', rule: '#D6E0E6', soft: '#E9F2F4', band: '#0B1D33', bandInk: '#FFFFFF', bandMuted: '#C9D8E6' },
      layout: 'single', header: 'band', heading: 'dot', entry: 'classic', skills: 'tags', size: 9.2, nameSize: 30, photo: 'circle', margin: 46,
      media: { src: STOCK + 'abstract-gradient/abstract-gradient-019.webp', zone: 'band', tone: 'dark' } },
    { id: 'gallery-cv', name: 'Gallery', group: 'With images', blurb: 'Colonnade photo down the side, timeline', fonts: F(['DM Serif Display', 400], ['DM Serif Display', 400], ['DM Sans', 400], { bw: 700, label: ['DM Sans', 600] }),
      c: { ink: '#1B1A1E', muted: '#4D4B53', faint: '#75727C', accent: '#8A5A2B', rule: '#E2DDD6', soft: '#F4F0EA', band: '#1F2430', bandInk: '#FFFFFF', bandMuted: '#D5D9E2' },
      layout: 'side-left', sideW: 190, header: 'left', heading: 'plain', entry: 'timeline', skills: 'tags', size: 9.2, nameSize: 32, photo: 'circle', margin: 42,
      media: { src: STOCK + 'architecture/architecture-015.webp', zone: 'side', tone: 'dark' } },
    { id: 'monstera', name: 'Monstera', group: 'With images', blurb: 'Leaf-shadow photo column, green and calm', fonts: F(['Fraunces', 600], ['Fraunces', 600], ['Figtree', 400], { bw: 600 }),
      c: { ink: '#13201A', muted: '#45544C', faint: '#6C7A72', accent: '#1F6B4A', rule: '#D5E3DA', soft: '#EAF3EE', band: '#163A2A', bandInk: '#FFFFFF', bandMuted: '#CFE3D7' },
      layout: 'side-right', sideW: 184, header: 'left', heading: 'underline', entry: 'classic', skills: 'dots', size: 9.2, nameSize: 30, photo: 'circle', margin: 44,
      media: { src: STOCK + 'nature-botanical/nature-botanical-002.webp', zone: 'side', tone: 'dark' } },
    { id: 'spectrum', name: 'Spectrum', group: 'With images', blurb: 'Holographic header, bold display name', fonts: F(['Syne', 800], ['Syne', 700], ['Inter', 400], { bw: 600 }),
      c: { ink: '#121218', muted: '#45465A', faint: '#6E6F84', accent: '#6A3FD8', rule: '#E0DCF2', soft: '#F1EEFC', band: '#241A4A', bandInk: '#FFFFFF', bandMuted: '#DCD4FA' },
      layout: 'single', header: 'band', heading: 'pill', entry: 'classic', skills: 'tags', size: 9.1, nameSize: 32, nameCaps: true, margin: 46,
      media: { src: STOCK + 'abstract-gradient/abstract-gradient-004.webp', zone: 'band', tone: 'dark' } },
    { id: 'linen', name: 'Linen', group: 'With images', blurb: 'Woven linen paper, quiet italic serif', fonts: F(['Instrument Serif', 400, true], ['Instrument Serif', 400], ['Instrument Sans', 400], { bw: 600 }),
      c: { ink: '#211D18', muted: '#4E473F', faint: '#6E665D', accent: '#7B4A2A', rule: '#D8CDBF', soft: '#F3ECE2' },
      layout: 'single', header: 'center', heading: 'line', entry: 'stacked', skills: 'inline', size: 9.4, nameSize: 38, headCaps: false, headSize: 14, margin: 54,
      media: { src: STOCK + 'texture-paper-marble/texture-paper-marble-009.webp', zone: 'page', tone: 'light' } },
    { id: 'skyline', name: 'Skyline', group: 'With images', blurb: 'Architecture photo across the top', fonts: F(['Space Grotesk', 700], ['Space Grotesk', 600], ['Inter', 400], { label: ['JetBrains Mono', 500] }),
      c: { ink: '#10141B', muted: '#424B57', faint: '#6A7380', accent: '#1D4ED8', rule: '#D5DCF0', soft: '#EDF1FD', band: '#0E1524', bandInk: '#FFFFFF', bandMuted: '#CBD5E8' },
      layout: 'single', header: 'band', heading: 'number', entry: 'classic', skills: 'columns', size: 9.1, nameSize: 30, photo: 'rounded', margin: 46, monoDates: true,
      media: { src: STOCK + 'architecture/architecture-025.webp', zone: 'band', tone: 'dark' } },
    { id: 'velvet', name: 'Velvet', group: 'With images', blurb: 'Black and gold backdrop column, luxe', fonts: F(['Playfair Display', 700], ['Playfair Display', 700], ['Lato', 400], { bw: 700 }),
      c: { ink: '#16130F', muted: '#4A443C', faint: '#716960', accent: '#9A7330', rule: '#E2D9C8', soft: '#F6F0E4', band: '#14110D', bandInk: '#FFFFFF', bandMuted: '#E3D6BD' },
      layout: 'side-left', sideW: 186, header: 'left', heading: 'rule', entry: 'classic', skills: 'bars', size: 9.2, nameSize: 30, photo: 'circle', margin: 42,
      media: { src: STOCK + 'luxury-backdrop/luxury-backdrop-006.webp', zone: 'side', tone: 'dark' } }
  );
  var BY_ID = {};
  DESIGNS.forEach(function (x) { x.ats = x.layout === 'single' ? 'best' : 'good'; x.icons = x.layout !== 'single'; BY_ID[x.id] = x; });
  function design(id) { return BY_ID[id] || BY_ID['meridian-cv']; }
  /* the one-column twin used for "ATS copy" */
  function atsTwin(des) {
    if (des.layout === 'single' && des.header !== 'band' && des.header !== 'block') return Object.assign({}, des, { photo: null, media: null, atsCopy: true });
    return Object.assign({}, des, { id: des.id, layout: 'single', media: null, header: 'left', heading: des.heading === 'side' ? 'rule' : (des.heading === 'pill' ? 'bar' : des.heading), entry: des.entry === 'card' ? 'classic' : des.entry,
      skills: 'inline', photo: null, sideRule: false, atsCopy: true, c: Object.assign({}, des.c, { band: null }) });
  }

  /* =====================================================================
     Fonts
     ===================================================================== */
  var faceCache = {}, stdFaces = null;
  function loadFace(family, weight, italic, text) {
    if (!LE.fonts || typeof LE.fonts.bytes !== 'function') return Promise.reject(new Error('fonts unavailable'));
    return Promise.resolve(LE.fonts.bytes(family, weight, !!italic, text)).then(function (bytes) {
      var u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      var key = family + '|' + weight + '|' + (italic ? 'i' : '') + '|' + u8.length;
      if (!faceCache[key]) {
        var fk = global.fontkit.create(u8);
        faceCache[key] = { family: family, weight: weight, italic: !!italic, bytes: u8, fk: fk, upm: fk.unitsPerEm, widths: new Map(), key: key };
      }
      return faceCache[key];
    });
  }
  function standard() {
    if (stdFaces) return stdFaces;
    stdFaces = lazy('assets/vendor/pdf-lib.min.js').then(function () {
      var L = global.PDFLib;
      return L.PDFDocument.create().then(function (pdf) {
        return Promise.all([pdf.embedFont(L.StandardFonts.Helvetica), pdf.embedFont(L.StandardFonts.HelveticaBold), pdf.embedFont(L.StandardFonts.HelveticaOblique)]).then(function (f) {
          return [['Helvetica', 400, false], ['HelveticaBold', 700, false], ['HelveticaOblique', 400, true]].map(function (x, i) { return { family: 'Helvetica', css: 'Helvetica, Arial, sans-serif', weight: x[1], italic: x[2], std: x[0], font: f[i], widths: new Map(), key: 'std' + i }; });
        });
      });
    });
    stdFaces.catch(function () { stdFaces = null; });
    return stdFaces;
  }
  function prepareFonts(des, text) {
    var roles = des.fonts, keys = Object.keys(roles), jobs = {};
    function get(fam, w, it) { var k = fam + '|' + w + '|' + (it ? 1 : 0); if (!jobs[k]) jobs[k] = loadFace(fam, w, it, text).catch(function () { return null; }); return jobs[k]; }
    var ready = LE.fonts && LE.fonts.bytes ? Promise.resolve() : Promise.reject(new Error('no fonts'));
    return ready.then(function () {
      return Promise.all(keys.map(function (r) {
        var x = roles[r];
        return Promise.all([get(x[0], x[1], x[2]), get('Noto Sans', x[1] >= 600 ? 700 : 400, x[2])]);
      }));
    }).then(function (sets) {
      var out = { roles: {} };
      keys.forEach(function (r, i) { out.roles[r] = sets[i].filter(Boolean); });
      if (!keys.some(function (r) { return !out.roles[r].length; })) return out;
      return standard().then(function (std) { keys.forEach(function (r) { if (!out.roles[r].length) out.roles[r] = [pickStd(std, roles[r])]; }); out.std = true; return out; });
    }, function () {
      return standard().then(function (std) { var out = { roles: {}, std: true }; keys.forEach(function (r) { out.roles[r] = [pickStd(std, roles[r])]; }); return out; });
    });
  }
  function pickStd(std, x) { return x[2] ? std[2] : std[x[1] >= 600 ? 1 : 0]; }
  function covers(face, cp) {
    if (face.std) return cp >= 0x20 && cp < 0x17F;
    try { return face.fk.hasGlyphForCodePoint(cp); } catch (e) { return false; }
  }
  function rawWidth(face, s) {
    var w = face.widths.get(s);
    if (w != null) return w;
    if (face.std) { try { w = face.font.widthOfTextAtSize(s, 1000) / 1000; } catch (e) { w = s.length * 0.55; } }
    else { try { var run = face.fk.layout(s); w = 0; for (var i = 0; i < run.glyphs.length; i++) w += run.glyphs[i].advanceWidth; w /= face.upm; } catch (e) { w = s.length * 0.55; } }
    if (face.widths.size > 20000) face.widths.clear();
    face.widths.set(s, w);
    return w;
  }
  function runs(chain, s) {
    var out = [], cur = null, buf = '';
    Array.from(String(s)).forEach(function (ch) {
      var cp = ch.codePointAt(0), f = null;
      if (cp === 0x20 || cp === 0xA0) f = cur || chain[0];
      else for (var k = 0; k < chain.length; k++) if (covers(chain[k], cp)) { f = chain[k]; break; }
      if (!f) { f = chain[0]; if (f.std) ch = '?'; }
      if (f !== cur) { if (buf) out.push({ s: buf, f: cur }); cur = f; buf = ch; } else buf += ch;
    });
    if (buf) out.push({ s: buf, f: cur });
    return out;
  }

  /* =====================================================================
     Photos: cropped to the design's shape on a canvas, once per source and shape
     ===================================================================== */
  var photoCache = {};
  function photoFor(src, shape) {
    if (!src || !global.document) return Promise.resolve(null);
    var key = shape + '|' + src.length + '|' + src.slice(-40);
    if (photoCache[key]) return photoCache[key];
    photoCache[key] = new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        var S = 360, c = document.createElement('canvas'); c.width = S; c.height = S;
        var x = c.getContext('2d');
        var side = Math.min(img.naturalWidth, img.naturalHeight), sx = (img.naturalWidth - side) / 2, sy = Math.max(0, (img.naturalHeight - side) / 2 - side * 0.04);
        x.save();
        if (shape !== 'square') {
          x.beginPath();
          if (shape === 'circle') x.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2);
          else { var r = S * 0.14; x.moveTo(r, 0); x.arcTo(S, 0, S, S, r); x.arcTo(S, S, 0, S, r); x.arcTo(0, S, 0, 0, r); x.arcTo(0, 0, S, 0, r); x.closePath(); }
          x.clip();
        }
        x.imageSmoothingQuality = 'high';
        x.drawImage(img, sx, sy, side, side, 0, 0, S, S);
        x.restore();
        try { resolve(shape === 'square' ? c.toDataURL('image/jpeg', 0.9) : c.toDataURL('image/png')); } catch (e) { resolve(null); }
      };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
    return photoCache[key];
  }

  /* =====================================================================
     Pictures behind text (designs With images): cover-cropped to the zone at about 2 px a point, then a layer of the
     zone's colour is added until the brightest (dark zones) or darkest (light zones) 0.5% of pixels give every text
     colour on it 4.5:1 or more. The result is one JPEG; `tone` is that worst-case pixel colour.
     ===================================================================== */
  var mediaCache = {}, imgCache = {};
  function loadImg(src) {
    if (!imgCache[src]) imgCache[src] = new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { delete imgCache[src]; reject(new Error('picture missing')); };
      img.src = asset(src);
    });
    return imgCache[src];
  }
  function linear(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function prepareMedia(w) {
    return loadImg(w.src).then(function (img) {
      var k = Math.min(2, 1700 / Math.max(w.w, w.h)), pw = Math.max(8, Math.round(w.w * k)), ph = Math.max(8, Math.round(w.h * k));
      var c = document.createElement('canvas'); c.width = pw; c.height = ph;
      var x = c.getContext('2d', { willReadFrequently: true });
      var iw = img.naturalWidth, ih = img.naturalHeight, s = Math.max(pw / iw, ph / ih);
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, (pw - iw * s) / 2, (ph - ih * s) / 2, iw * s, ih * s);
      var data = x.getImageData(0, 0, pw, ph).data, dark = w.tone === 'dark';
      var tint = rgb(w.tint).map(function (v) { return v * 255; });
      var lums = w.text.map(lum), bound = dark ? Math.min.apply(null, lums.map(function (L) { return (L + 0.05) / 4.6 - 0.05; }))
        : Math.max.apply(null, lums.map(function (L) { return (L + 0.05) * 4.6 - 0.05; }));
      var cl = w.clear, feather = 28 * k, kx = pw / w.w;
      /* 0 in the clear region, 1 where text can be, a soft ramp between */
      var weight = function (px, py) {
        if (!cl) return 1;
        /* the soft edge lies inside the clear region, so text (outside it) always sits on the full overlay */
        var v = cl.axis === 'y' ? py : px, a0 = cl.from * kx, a1 = cl.to * kx, len0 = cl.axis === 'y' ? ph : pw;
        if (v < a0 || v > a1) return 1;
        var r0 = a0 > 0 ? (v - a0) / feather : 1, r1 = a1 < len0 - 1 ? (a1 - v) / feather : 1;
        return Math.max(0, 1 - Math.min(1, r0, r1));
      };
      var aClear = dark ? 0.16 : 0.3;
      var step = Math.max(1, Math.floor(data.length / 4 / 40000)) * 4, a = dark ? 0.3 : 0.45, worst = null;
      for (; a <= 0.97; a += 0.04) {
        var px = [];
        for (var i = 0; i < data.length; i += step) {
          var pi = i / 4, wgt = weight(pi % pw, Math.floor(pi / pw));
          if (wgt < 1) continue; /* only where text can be */
          var r = data[i] * (1 - a) + tint[0] * a, g = data[i + 1] * (1 - a) + tint[1] * a, b = data[i + 2] * (1 - a) + tint[2] * a;
          px.push([0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b), r, g, b]);
        }
        px.sort(function (p, q) { return p[0] - q[0]; });
        var pick = px[dark ? Math.floor(px.length * 0.995) : Math.floor(px.length * 0.005)];
        worst = pick;
        if (dark ? pick[0] <= bound : pick[0] >= bound) break;
      }
      a = Math.min(0.97, a);
      var tc = tint.map(Math.round).join(',');
      if (!cl) { x.fillStyle = 'rgba(' + tc + ',' + a.toFixed(3) + ')'; x.fillRect(0, 0, pw, ph); }
      else {
        /* the overlay as a gradient along the clear axis: light over the clear part, full where text can be */
        var len = cl.axis === 'y' ? ph : pw, g = cl.axis === 'y' ? x.createLinearGradient(0, 0, 0, ph) : x.createLinearGradient(0, 0, pw, 0);
        var at = function (v) { return Math.max(0, Math.min(1, v * kx / len)); };
        var full = 'rgba(' + tc + ',' + a.toFixed(3) + ')', soft = 'rgba(' + tc + ',' + aClear + ')';
        if (cl.from > 0) { g.addColorStop(0, full); g.addColorStop(at(cl.from), full); g.addColorStop(at(cl.from + 28), soft); } else g.addColorStop(0, soft);
        if (cl.to * kx < len - 1) { g.addColorStop(at(cl.to - 28), soft); g.addColorStop(at(cl.to), full); g.addColorStop(1, full); } else g.addColorStop(1, soft);
        x.fillStyle = g; x.fillRect(0, 0, pw, ph);
      }
      var hx = '#' + worst.slice(1).map(function (v) { return ('0' + Math.round(v).toString(16)).slice(-2); }).join('').toUpperCase();
      return { src: c.toDataURL('image/jpeg', 0.82), tone: hx, alpha: a };
    }).catch(function () { return { failed: true }; });
  }

  /* =====================================================================
     Icons (contact lines): small geometric line marks, decoration only
     ===================================================================== */
  function iconOps(ctx, p, kind, x, y, s, color) {
    var w = Math.max(0.55, s * 0.085), o = { stroke: color, sw: w, deco: true };
    var L = function (pts) { ctx.op(p, { t: 'path', d: 'M' + pts.map(function (q) { return n2(x + q[0] * s) + ' ' + n2(y + q[1] * s); }).join('L'), fill: null, stroke: color, sw: w, deco: true }); };
    if (kind === 'email') { ctx.op(p, { t: 'rect', x: x + 0.06 * s, y: y + 0.2 * s, w: 0.88 * s, h: 0.62 * s, r: 0.08 * s, fill: null, stroke: color, sw: w, deco: true }); L([[0.08, 0.24], [0.5, 0.56], [0.92, 0.24]]); }
    else if (kind === 'phone') { ctx.op(p, { t: 'rect', x: x + 0.28 * s, y: y + 0.06 * s, w: 0.44 * s, h: 0.88 * s, r: 0.1 * s, fill: null, stroke: color, sw: w, deco: true }); L([[0.44, 0.8], [0.56, 0.8]]); }
    else if (kind === 'location') { ctx.op(p, { t: 'circle', cx: x + 0.5 * s, cy: y + 0.4 * s, r: 0.15 * s, fill: null, stroke: color, sw: w, deco: true }); L([[0.18, 0.44], [0.5, 0.96], [0.82, 0.44]]); ctx.op(p, { t: 'circle', cx: x + 0.5 * s, cy: y + 0.4 * s, r: 0.33 * s, fill: null, stroke: color, sw: w, deco: true, half: true }); }
    else if (kind === 'link') { ctx.op(p, { t: 'circle', cx: x + 0.5 * s, cy: y + 0.5 * s, r: 0.42 * s, fill: null, stroke: color, sw: w, deco: true }); L([[0.08, 0.5], [0.92, 0.5]]); ctx.op(p, { t: 'ellipse', cx: x + 0.5 * s, cy: y + 0.5 * s, rx: 0.18 * s, ry: 0.42 * s, stroke: color, sw: w, deco: true }); }
    return o;
  }

  /* =====================================================================
     Layout context
     ===================================================================== */
  var PAGES = { A4: [595.28, 841.89], Letter: [612, 792] };
  var SPACING = { compact: 0.78, normal: 1, airy: 1.22 };
  function Ctx(doc, des, fonts, opts) {
    this.doc = doc; this.D = des; this.fonts = fonts; this.opts = opts || {};
    var pg = PAGES[doc.paper] || PAGES.A4;
    this.W = pg[0]; this.H = pg[1];
    this.k = (doc.scale || 1) * (this.opts.fitK || 1);
    this.gapK = (SPACING[doc.spacing] || 1) * (des.tight ? 0.82 : 1) * (this.opts.fitK ? Math.max(0.7, this.opts.fitK * this.opts.fitK) : 1);
    this.bs = des.size * this.k;
    var m = des.margin || 48;
    this.M = { l: m, r: m, t: Math.min(m, 50), b: Math.max(40, m - 4) };
    var acc = hex(doc.accent) || des.c.accent;
    var c = Object.assign({}, des.c);
    c.paper = c.paper || '#FFFFFF';
    c.accent = acc;
    c.accentText = readable(acc, c.paper, 4.5);
    if (c.band && doc.accent && des.c.band === des.c.accent) c.band = acc;
    if (c.band && !des.media && des.c.band && des.c.band !== des.c.accent && lum(des.c.band) < 0.2 && doc.accent && this.D.layout !== 'single') c.band = mix(acc, '#000000', 0.45);
    if (c.band) { c.bandInk = contrast(c.bandInk || inkOn(c.band), c.band) >= 4.5 ? (c.bandInk || inkOn(c.band)) : inkOn(c.band); c.bandMuted = c.bandMuted && contrast(c.bandMuted, c.band) >= 4.5 ? c.bandMuted : mix(c.bandInk, c.band, 0.22);
      if (contrast(c.bandMuted, c.band) < 4.5) c.bandMuted = contrast(c.bandInk, c.band) >= 7 ? readable(mix(c.bandInk, c.band, 0.12), c.band, 4.5) : c.bandInk; c.bandAccent = contrast(acc, c.band) >= 4.7 ? acc : (contrast(readable(acc, c.band, 4.7), c.band) >= 4.7 ? readable(acc, c.band, 4.7) : c.bandInk); }
    c.soft = doc.accent ? mix(acc, '#FFFFFF', 0.9) : c.soft;
    c.muted = readable(c.muted, c.paper, 4.5); c.faint = readable(c.faint, c.paper, 4.5);
    this.col = c;
    this.pages = []; this.hits = [];
    this.side = des.layout === 'side-left' || des.layout === 'side-right' ? (des.sideW || 180) : 0;
    this.mediaCache = this.opts.mediaCache || {};
    this.wants = [];
  }
  var P = Ctx.prototype;
  /* the prepared picture for a zone of w × h points, or null (the zone is then asked for, and the layout runs again) */
  P.mediaFor = function (zone, w, h, clear) {
    var M = this.D.media;
    if (!M || M.zone !== zone) return null;
    var c = this.col, dark = M.tone === 'dark';
    var key = M.src + '|' + zone + '|' + Math.round(w) + 'x' + Math.round(h) + '|' + (clear ? [clear.axis, Math.round(clear.from), Math.round(clear.to)].join(':') : '') + '|' + (dark ? c.band : c.paper) + '|' + (dark ? [c.bandInk, c.bandMuted, c.bandAccent] : [c.ink, c.muted, c.faint, c.accentText]).join(',');
    var got = this.mediaCache[key];
    if (got) return got.failed ? null : got;
    if (!this.wants.some(function (x) { return x.key === key; })) {
      this.wants.push({ key: key, src: M.src, zone: zone, w: w, h: h, tone: M.tone, clear: clear || null, tint: dark ? c.band : '#FFFFFF',
        text: dark ? [c.bandInk, c.bandMuted, c.bandAccent] : [c.ink, c.muted, c.faint, c.accentText] });
    }
    return null;
  };
  /* a picture zone: the worst-case colour underneath (what the contrast checks measure against), then the picture */
  P.mediaOps = function (p, zone, x, y, w, h, fallback, clear) {
    var m = this.mediaFor(zone, w, h, clear), pg = this.pages[p];
    pg.ops.push({ t: 'rect', x: x, y: y, w: w, h: h, fill: m ? m.tone : fallback, deco: true });
    if (m) pg.ops.push({ t: 'img', src: m.src, x: x, y: y, w: w, h: h, fit: 'fill', deco: true, media: true });
    return !!m;
  };
  P.chain = function (role) { return this.fonts.roles[role] || this.fonts.roles.body; };
  P.page = function (i) {
    while (this.pages.length <= i) {
      var pg = { w: this.W, h: this.H, ops: [], hits: [] };
      this.pages.push(pg);
      this.decor(this.pages.length - 1);
    }
    return this.pages[i];
  };
  P.op = function (p, o) { this.page(p).ops.push(o); return o; };
  P.hit = function (p, x, y, w, h, ref) { if (ref && h > 0) this.page(p).hits.push({ x: n2(x), y: n2(y), w: n2(w), h: n2(h), ref: ref }); };
  P.bottom = function () { return this.H - this.M.b; };
  P.width = function (s, st) {
    st = st || {};
    var size = st.size || this.bs, ls = st.ls || 0;
    s = st.caps ? String(s).toUpperCase() : String(s);
    var w = 0, n = 0;
    runs(this.chain(st.f || 'body'), s).forEach(function (r) { w += rawWidth(r.f, r.s) * size; n += Array.from(r.s).length; });
    return w + ls * Math.max(0, n - 1);
  };
  P.text = function (p, x, y, s, st) {
    st = st || {};
    s = String(s == null ? '' : s);
    if (st.caps) s = s.toUpperCase();
    if (!s) return 0;
    var size = st.size || this.bs, ls = st.ls || 0, self = this;
    var rs = runs(this.chain(st.f || 'body'), s), w = 0, n = 0;
    rs.forEach(function (r) { r.w = rawWidth(r.f, r.s) * size; w += r.w; n += Array.from(r.s).length; });
    var total = w + ls * Math.max(0, n - 1);
    var sx = st.align === 'right' ? x - total : st.align === 'center' ? x - total / 2 : x;
    rs.forEach(function (r) {
      self.op(p, { t: 'text', x: n2(sx), y: n2(y), s: r.s, face: r.f, size: size, color: st.color || self.col.ink, ls: ls });
      sx += r.w + ls * Array.from(r.s).length;
    });
    if (st.url) this.op(p, { t: 'link', x: n2(st.align === 'right' ? x - total : st.align === 'center' ? x - total / 2 : x), y: n2(y - size * 0.82), w: n2(total), h: n2(size * 1.1), url: st.url });
    return total;
  };
  /* rich text: [{li, runs:[{t,b,i}]}] -> lines [{li, first, segs:[{t, f}], w}] wrapped to maxW (bullets indent) */
  P.richLines = function (blocks, maxW, st) {
    var self = this, out = [], size = st.size || this.bs;
    var ind = size * 1.15;
    blocks.forEach(function (b) {
      var w = b.li ? maxW - ind : maxW;
      var toks = [];
      b.runs.forEach(function (r) {
        var f = r.b ? 'bold' : r.i ? 'italic' : (st.f || 'body');
        /* a line may break after a space or after a slash (long links) */
        (r.t.match(/[^\s\/]*\/+\s*|[^\s\/]+\s*|\s+/g) || []).forEach(function (t) { toks.push({ t: t, f: f }); });
      });
      var line = [], lw = 0, first = true;
      var flush = function () {
        if (!line.length) return;
        var last = line[line.length - 1]; last.t = last.t.replace(/\s+$/, '');
        out.push({ li: b.li, first: first, segs: line, w: lw, ind: b.li ? ind : 0 });
        first = false; line = []; lw = 0;
      };
      toks.forEach(function (tk) {
        var tw = self.width(tk.t.replace(/\s+$/, ''), { f: tk.f, size: size });
        var full = self.width(tk.t, { f: tk.f, size: size });
        if (line.length && lw + tw > w) flush();
        if (!line.length && /^\s+$/.test(tk.t)) return;
        /* a single word wider than the line: break it by characters */
        if (!line.length && tw > w) {
          var chars = Array.from(tk.t), part = '';
          chars.forEach(function (ch) { if (self.width(part + ch, { f: tk.f, size: size }) > w && part) { line.push({ t: part, f: tk.f }); lw = self.width(part, { f: tk.f, size: size }); flush(); part = ''; } part += ch; });
          tk = { t: part, f: tk.f }; full = self.width(part, { f: tk.f, size: size });
        }
        var prev = line[line.length - 1];
        if (prev && prev.f === tk.f) prev.t += tk.t; else line.push({ t: tk.t, f: tk.f });
        lw += full;
      });
      flush();
    });
    return out;
  };
  P.drawLine = function (p, x, y, ln, st) {
    var self = this, size = st.size || this.bs, cx = x + ln.ind;
    if (ln.li && ln.first) {
      var bx = x + size * 0.28, by = y - size * 0.32;
      if (st.bullet === 'dash') this.op(p, { t: 'line', x1: n2(bx - size * 0.1), y1: n2(by), x2: n2(bx + size * 0.38), y2: n2(by), color: st.bulletColor || this.col.accentText, w: n2(size * 0.09) });
      else if (st.bullet === 'square') this.op(p, { t: 'rect', x: n2(bx), y: n2(by - size * 0.13), w: n2(size * 0.26), h: n2(size * 0.26), fill: st.bulletColor || this.col.accentText });
      else this.text(p, x + size * 0.12, y, '•', { f: 'body', size: size, color: st.bulletColor || this.col.accentText });
    }
    ln.segs.forEach(function (sg) {
      cx += self.text(p, cx, y, sg.t, { f: sg.f, size: size, color: st.color });
      cx += 0;
    });
  };
  P.lh = function (size) { return size * (this.D.tight ? 1.3 : 1.38); };

  /* a column cursor that flows onto new pages */
  function Col(ctx, x, w, y, p, kind) { this.ctx = ctx; this.x = x; this.w = w; this.y = y; this.p = p || 0; this.kind = kind || 'main'; }
  Col.prototype.need = function (h) {
    if (this.y + h <= this.ctx.bottom() + 0.5) return false;
    this.p++; this.ctx.page(this.p);
    this.y = this.ctx.topOf(this.p, this);
    return true;
  };
  P.topOf = function (p) { return this.M.t + 6; };

  /* page decoration: side column fill, colour strip, paper tint */
  P.decor = function (i) {
    var D = this.D, c = this.col, pg = this.pages[i];
    if (D.media && D.media.zone === 'page') this.mediaOps(i, 'page', 0, 0, this.W, this.H, c.paper);
    else if (c.paper && c.paper !== '#FFFFFF') pg.ops.push({ t: 'rect', x: 0, y: 0, w: this.W, h: this.H, fill: c.paper, deco: true });
    if (this.side && c.band) {
      var sx = D.layout === 'side-left' ? 0 : this.W - this.side;
      if (D.media && D.media.zone === 'side') this.mediaOps(i, 'side', sx, 0, this.side, this.H, c.band, i === 0 && this.sideClear ? { axis: 'y', from: 0, to: this.sideClear } : null);
      else pg.ops.push({ t: 'rect', x: sx, y: 0, w: this.side, h: this.H, fill: c.band, deco: true });
    }
    if (this.side && D.sideRule) {
      var rx = D.layout === 'side-left' ? this.side : this.W - this.side;
      pg.ops.push({ t: 'line', x1: rx, y1: this.M.t, x2: rx, y2: this.H - this.M.b, color: c.rule, w: 0.6, deco: true });
    }
    if (D.header === 'strip' && !D.atsCopy) pg.ops.push({ t: 'rect', x: 0, y: 0, w: 14, h: this.H, fill: c.band || c.accent, deco: true });
  };
  /* geometry of the columns */
  P.cols = function () {
    var D = this.D, M = this.M;
    if (!this.side) return { main: [M.l, this.W - M.r], side: null };
    var pad = 26;
    if (D.layout === 'side-left') return { side: [24, this.side - 22], main: [this.side + pad, this.W - M.r] };
    return { main: [M.l, this.W - this.side - pad], side: [this.W - this.side + 22, this.W - 24] };
  };
  P.onBand = function (col) { return this.side && this.col.band && col.kind === 'side'; };
  P.inks = function (col) {
    var c = this.col;
    if (this.onBand(col)) return { ink: c.bandInk, muted: c.bandMuted, accent: c.bandAccent || c.bandInk, rule: mix(c.bandInk, c.band, 0.7), soft: mix(c.bandInk, c.band, 0.86) };
    return { ink: c.ink, muted: c.muted, accent: c.accentText, rule: c.rule, soft: c.soft };
  };

  /* =====================================================================
     Header
     ===================================================================== */
  function contactList(doc) {
    var B = doc.basics, out = [];
    if (B.email) out.push({ k: 'email', t: B.email, url: 'mailto:' + B.email.trim() });
    if (B.phone) out.push({ k: 'phone', t: B.phone, url: 'tel:' + B.phone.replace(/[^\d+]/g, '') });
    if (B.location) out.push({ k: 'location', t: B.location });
    B.links.forEach(function (l) {
      var u = String(l.url || '').trim(); if (!u) return;
      var shown = u.replace(/^https?:\/\//i, '').replace(/\/$/, '');
      out.push({ k: 'link', t: shown, label: l.label, url: /^[a-z]+:/i.test(u) ? u : 'https://' + u });
    });
    return out;
  }
  function nameStyle(ctx, onDark) {
    var D = ctx.D;
    var size = (D.nameSize || 26) * ctx.k;
    return { f: 'name', size: size, caps: !!D.nameCaps, ls: Math.min((D.nameLs || 0) * ctx.k, size * 0.05), color: onDark ? ctx.col.bandInk : ctx.col.ink };
  }
  /* contact on one wrapping line, " · " between items; returns height */
  function contactFlow(ctx, p, x, y, w, items, o) {
    o = o || {};
    var size = (o.size || ctx.bs * 0.98), lh = size * 1.55, sep = '   ', cx = x, cy = y + size, rows = 1;
    var icons = o.icons, isz = size * 1.05, color = o.color || ctx.col.muted;
    var widths = items.map(function (it) { return ctx.width(it.t, { size: size }) + (icons ? isz + 3 : 0); });
    var lineW = function (from, to) { var s = 0; for (var i = from; i < to; i++) s += widths[i] + (i > from ? ctx.width(sep, { size: size }) : 0); return s; };
    if (o.align === 'center' || o.align === 'right') {
      /* split into rows first, then place each row */
      var rowsList = [], cur = [];
      items.forEach(function (it, i) { if (cur.length && lineW(cur[0], i + 1) > w) { rowsList.push(cur); cur = []; } cur.push(i); });
      if (cur.length) rowsList.push(cur);
      rowsList.forEach(function (r, ri) {
        var tw = lineW(r[0], r[r.length - 1] + 1), sx = o.align === 'center' ? x + (w - tw) / 2 : x + w - tw;
        r.forEach(function (i, j) {
          if (j) sx += ctx.text(p, sx, y + size + ri * lh, sep, { size: size, color: color });
          if (icons) { iconOps(ctx, p, items[i].k, sx, y + size + ri * lh - isz * 0.86, isz, o.iconColor || ctx.col.accentText); sx += isz + 3; }
          sx += ctx.text(p, sx, y + size + ri * lh, items[i].t, { size: size, color: color, url: items[i].url });
        });
      });
      return rowsList.length * lh;
    }
    items.forEach(function (it, i) {
      var need = widths[i] + (cx > x ? ctx.width(sep, { size: size }) : 0);
      if (cx > x && cx + need > x + w) { cx = x; cy += lh; rows++; }
      else if (cx > x) cx += ctx.text(p, cx, cy, sep, { size: size, color: color });
      if (icons) { iconOps(ctx, p, it.k, cx, cy - isz * 0.86, isz, o.iconColor || ctx.col.accentText); cx += isz + 3; }
      cx += ctx.text(p, cx, cy, it.t, { size: size, color: color, url: it.url });
    });
    return rows * lh;
  }
  /* contact stacked one per line (side columns, split headers) */
  function contactStack(ctx, p, x, y, w, items, o) {
    o = o || {};
    var size = o.size || ctx.bs * 0.95, lh = size * 1.62, cy = y, isz = size * 1.1, color = o.color || ctx.col.muted;
    items.forEach(function (it) {
      var lines = ctx.richLines([{ li: false, runs: [{ t: it.t }] }], w - (o.icons ? isz + 5 : 0), { size: size });
      lines.forEach(function (ln, j) {
        cy += lh;
        var tx = x + (o.icons ? isz + 5 : 0);
        if (o.align === 'right') { ctx.text(p, x + w, cy - lh * 0.3, ln.segs.map(function (s) { return s.t; }).join(''), { size: size, color: color, align: 'right', url: it.url }); }
        else {
          if (o.icons && !j) iconOps(ctx, p, it.k, x, cy - lh * 0.3 - isz * 0.84, isz, o.iconColor || ctx.col.accentText);
          ctx.text(p, tx, cy - lh * 0.3, ln.segs.map(function (s) { return s.t; }).join(''), { size: size, color: color, url: it.url });
        }
      });
    });
    return cy - y;
  }
  function initials(name) {
    var p = String(name || '').trim().split(/\s+/).filter(Boolean);
    return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  }
  /* draws the photo op (already cropped) */
  function photoOp(ctx, p, src, x, y, s, shape) {
    if (!src) return;
    ctx.op(p, { t: 'img', src: src, x: n2(x), y: n2(y), w: n2(s), h: n2(s), photo: true });
    if (shape === 'circle' && ctx.D.photoRing) ctx.op(p, { t: 'circle', cx: x + s / 2, cy: y + s / 2, r: s / 2, fill: null, stroke: ctx.col.accent, sw: 1.2, deco: true });
  }

  /* header renderers: draw on page 0 across [x0,x1]; return the y where content starts */
  var HEADERS = {
    left: function (ctx, x0, x1, y, o) {
      var D = ctx.D, doc = ctx.doc, ph = o.photo && D.layout === 'single' ? o.photo : null, s = 76 * ctx.k;
      var tx = x0, tw = x1 - x0;
      if (ph) { if (D.photoSide === 'left') { photoOp(ctx, 0, ph, x0, y, s, o.shape); tx = x0 + s + 18; tw = x1 - tx; } else { photoOp(ctx, 0, ph, x1 - s, y, s, o.shape); tw = x1 - x0 - s - 18; } }
      var ns = nameStyle(ctx), top = y;
      var nl = ctx.richLines([{ runs: [{ t: (ns.caps ? doc.basics.name.toUpperCase() : doc.basics.name) || 'Your name' }] }], tw, { f: 'name', size: ns.size });
      nl.forEach(function (ln, i) { y += ns.size * (i ? 1.05 : 0.92); ctx.text(0, tx, y, ln.segs[0].t, ns); });
      ctx.hit(0, tx, top, tw, y - top + 4, 'basics.name');
      if (doc.basics.title) { var t0 = y; y += ctx.bs * 1.75; ctx.text(0, tx, y, doc.basics.title, { f: 'head', size: ctx.bs * 1.32, color: ctx.col.accentText }); ctx.hit(0, tx, t0, tw, y - t0 + 4, 'basics.title'); }
      var items = contactList(doc);
      if (items.length && !o.noContact) { var c0 = y + 4; var h = contactFlow(ctx, 0, tx, y + 6, tw, items, { icons: !!D.icons }); y += 6 + h; ctx.hit(0, tx, c0, tw, y - c0, 'basics.contact'); }
      y = Math.max(y, ph ? top + s : y);
      if (D.headerRule) { y += 10; ctx.op(0, { t: 'line', x1: x0, y1: y, x2: x1, y2: y, color: ctx.col.accent, w: 1.6, deco: true }); }
      return y + 16 * ctx.gapK;
    },
    center: function (ctx, x0, x1, y, o) {
      var D = ctx.D, doc = ctx.doc, ns = nameStyle(ctx), cx = (x0 + x1) / 2, top = y;
      if (o.photo && D.layout === 'single') { var s = 70 * ctx.k; photoOp(ctx, 0, o.photo, cx - s / 2, y, s, o.shape); y += s + 10; }
      if (D.doubleRule) { ctx.op(0, { t: 'line', x1: x0, y1: y, x2: x1, y2: y, color: ctx.col.rule, w: 0.6, deco: true }); ctx.op(0, { t: 'line', x1: x0, y1: y + 2.4, x2: x1, y2: y + 2.4, color: ctx.col.rule, w: 0.6, deco: true }); y += 12; }
      var nl = ctx.richLines([{ runs: [{ t: (ns.caps ? doc.basics.name.toUpperCase() : doc.basics.name) || 'Your name' }] }], x1 - x0, { f: 'name', size: ns.size });
      var n0 = y;
      nl.forEach(function (ln, i) { y += ns.size * (i ? 1.05 : 0.92); ctx.text(0, cx, y, ln.segs[0].t, Object.assign({ align: 'center' }, ns)); });
      ctx.hit(0, x0, n0, x1 - x0, y - n0 + 4, 'basics.name');
      if (doc.basics.title) { var t0 = y; y += ctx.bs * 1.7; ctx.text(0, cx, y, doc.basics.title, { f: D.fonts.name[2] ? 'italic' : 'head', size: ctx.bs * 1.25, color: ctx.col.accentText, align: 'center' }); ctx.hit(0, x0, t0, x1 - x0, y - t0 + 4, 'basics.title'); }
      var items = contactList(doc);
      if (items.length) { var c0 = y + 4; y += 6 + contactFlow(ctx, 0, x0, y + 4, x1 - x0, items, { align: 'center' }); ctx.hit(0, x0, c0, x1 - x0, y - c0, 'basics.contact'); }
      if (D.doubleRule) { y += 8; ctx.op(0, { t: 'line', x1: x0, y1: y, x2: x1, y2: y, color: ctx.col.rule, w: 0.6, deco: true }); ctx.op(0, { t: 'line', x1: x0, y1: y + 2.4, x2: x1, y2: y + 2.4, color: ctx.col.rule, w: 0.6, deco: true }); y += 4; }
      return y + 14 * ctx.gapK;
    },
    split: function (ctx, x0, x1, y, o) {
      var D = ctx.D, doc = ctx.doc, ns = nameStyle(ctx), top = y, lw = (x1 - x0) * 0.6;
      var nl = ctx.richLines([{ runs: [{ t: (ns.caps ? doc.basics.name.toUpperCase() : doc.basics.name) || 'Your name' }] }], lw, { f: 'name', size: ns.size });
      nl.forEach(function (ln, i) { y += ns.size * (i ? 1.05 : 0.92); ctx.text(0, x0, y, ln.segs[0].t, ns); });
      ctx.hit(0, x0, top, lw, y - top + 4, 'basics.name');
      if (doc.basics.title) { var t0 = y; y += ctx.bs * 1.75; ctx.text(0, x0, y, doc.basics.title, { f: 'head', size: ctx.bs * 1.3, color: ctx.col.accentText }); ctx.hit(0, x0, t0, lw, y - t0 + 4, 'basics.title'); }
      var items = contactList(doc), ch = 0;
      if (items.length) { ch = contactStack(ctx, 0, x0 + lw + 10, top - 2, x1 - x0 - lw - 10, items, { align: 'right' }); ctx.hit(0, x0 + lw, top, x1 - x0 - lw, ch, 'basics.contact'); }
      y = Math.max(y, top + ch) + 10;
      ctx.op(0, { t: 'line', x1: x0, y1: y, x2: x1, y2: y, color: D.id === 'blueprint-cv' ? ctx.col.accent : ctx.col.rule, w: D.id === 'blueprint-cv' ? 1.4 : 0.8, deco: true });
      return y + 16 * ctx.gapK;
    },
    band: function (ctx, x0, x1, y, o) {
      var D = ctx.D, doc = ctx.doc, c = ctx.col, ph = o.photo, s = 82 * ctx.k;
      var ns = nameStyle(ctx, true);
      var pad = 22, bx = 0, bw = ctx.W, by = 0;
      var tx = x0 + (ph ? s + 20 : 0), tw = (D.media && D.media.zone === 'band' ? Math.min(x1, ctx.W * 0.62) : x1) - tx;
      var nl = ctx.richLines([{ runs: [{ t: (ns.caps ? doc.basics.name.toUpperCase() : doc.basics.name) || 'Your name' }] }], tw, { f: 'name', size: ns.size });
      var hText = nl.length * ns.size * 1.05 + (doc.basics.title ? ctx.bs * 1.8 : 0) + ctx.bs * 1.6 * 1.4;
      var bh = Math.max(ph ? s + pad * 2 : 0, hText + pad * 2 + 6);
      if (D.media && D.media.zone === 'band') { bh = Math.round(Math.max(bh, 150 * ctx.k)); ctx.mediaOps(0, 'band', bx, by, bw, bh, c.band, { axis: 'x', from: ctx.W * 0.66, to: ctx.W }); }
      else ctx.op(0, { t: 'rect', x: bx, y: by, w: bw, h: bh, fill: c.band, deco: true });
      var yy = by + pad + 2, n0 = yy;
      if (ph) photoOp(ctx, 0, ph, x0, by + (bh - s) / 2, s, o.shape);
      nl.forEach(function (ln, i) { yy += ns.size * (i ? 1.05 : 0.92); ctx.text(0, tx, yy, ln.segs[0].t, ns); });
      ctx.hit(0, tx, n0, tw, yy - n0 + 4, 'basics.name');
      if (doc.basics.title) { var t0 = yy; yy += ctx.bs * 1.75; ctx.text(0, tx, yy, doc.basics.title, { f: 'head', size: ctx.bs * 1.3, color: c.bandInk }); ctx.hit(0, tx, t0, tw, yy - t0 + 4, 'basics.title'); }
      var items = contactList(doc);
      if (items.length) { var c0 = yy + 4; yy += 6 + contactFlow(ctx, 0, tx, yy + 4, tw, items, { color: c.bandMuted, icons: false }); ctx.hit(0, tx, c0, tw, yy - c0, 'basics.contact'); }
      return Math.max(bh, yy + pad) + 20 * ctx.gapK;
    },
    bigname: function (ctx, x0, x1, y, o) {
      var D = ctx.D, doc = ctx.doc, ns = nameStyle(ctx), top = y;
      var ph = o.photo && D.layout === 'single' ? o.photo : null, s = 84 * ctx.k, tw = x1 - x0 - (ph ? s + 18 : 0);
      if (ph) photoOp(ctx, 0, ph, x1 - s, y, s, o.shape);
      var name = (ns.caps ? doc.basics.name.toUpperCase() : doc.basics.name) || 'Your name';
      var parts = name.split(/\s+/), lines = parts.length > 1 ? [parts.slice(0, -1).join(' '), parts[parts.length - 1]] : [name];
      var size = ns.size;
      lines.forEach(function (l) { while (ctx.width(l, Object.assign({}, ns, { size: size })) > tw && size > 14) size -= 1; });
      lines.forEach(function (l, i) { y += size * (i ? 1.0 : 0.9); ctx.text(0, x0, y, l, Object.assign({}, ns, { size: size, color: i ? ctx.col.accentText : ns.color })); });
      ctx.hit(0, x0, top, tw, y - top + 4, 'basics.name');
      if (doc.basics.title) { var t0 = y; y += ctx.bs * 2; ctx.text(0, x0, y, doc.basics.title, { f: 'head', size: ctx.bs * 1.32, color: ctx.col.ink }); ctx.hit(0, x0, t0, tw, y - t0 + 4, 'basics.title'); }
      var items = contactList(doc);
      if (items.length) { var c0 = y + 4; y += 6 + contactFlow(ctx, 0, x0, y + 6, tw, items, {}); ctx.hit(0, x0, c0, tw, y - c0, 'basics.contact'); }
      y = Math.max(y, ph ? top + s : y) + 8;
      ctx.op(0, { t: 'line', x1: x0, y1: y, x2: x1, y2: y, color: ctx.col.ink, w: 1.4, deco: true });
      return y + 16 * ctx.gapK;
    },
    monogram: function (ctx, x0, x1, y, o) {
      var D = ctx.D, doc = ctx.doc, c = ctx.col, ms = 50 * ctx.k, top = y;
      ctx.op(0, { t: 'circle', cx: x0 + ms / 2, cy: y + ms / 2, r: ms / 2, fill: c.accent, deco: true });
      ctx.text(0, x0 + ms / 2, y + ms / 2 + ms * 0.15, initials(doc.basics.name), { f: 'name', size: ms * 0.42, color: inkOn(c.accent), align: 'center', ls: 0.5 });
      var tx = x0 + ms + 16, tw = x1 - tx, ns = nameStyle(ctx);
      var nl = ctx.richLines([{ runs: [{ t: (ns.caps ? doc.basics.name.toUpperCase() : doc.basics.name) || 'Your name' }] }], tw, { f: 'name', size: ns.size });
      var yy = y + 4;
      nl.forEach(function (ln, i) { yy += ns.size * (i ? 1.05 : 0.92); ctx.text(0, tx, yy, ln.segs[0].t, ns); });
      ctx.hit(0, tx, top, tw, yy - top + 4, 'basics.name');
      if (doc.basics.title) { var t0 = yy; yy += ctx.bs * 1.7; ctx.text(0, tx, yy, doc.basics.title, { f: 'italic', size: ctx.bs * 1.22, color: c.accentText }); ctx.hit(0, tx, t0, tw, yy - t0 + 4, 'basics.title'); }
      var items = contactList(doc);
      if (items.length) { var c0 = yy + 4; yy += 6 + contactFlow(ctx, 0, tx, yy + 4, tw, items, {}); ctx.hit(0, tx, c0, tw, yy - c0, 'basics.contact'); }
      return Math.max(yy, top + ms) + 18 * ctx.gapK;
    },
    block: function (ctx, x0, x1, y, o) {
      var D = ctx.D, doc = ctx.doc, c = ctx.col, ns = nameStyle(ctx, true);
      var bw = (x1 - x0) * 0.62, pad = 16, top = y;
      var nl = ctx.richLines([{ runs: [{ t: (ns.caps ? doc.basics.name.toUpperCase() : doc.basics.name) || 'Your name' }] }], bw - pad * 2, { f: 'name', size: ns.size });
      var bh = nl.length * ns.size * 1.05 + pad * 2 + (doc.basics.title ? ctx.bs * 1.9 : 0);
      ctx.op(0, { t: 'rect', x: x0 - 6, y: y, w: bw, h: bh, fill: c.band || c.ink, deco: true });
      var yy = y + pad;
      nl.forEach(function (ln, i) { yy += ns.size * (i ? 1.05 : 0.9); ctx.text(0, x0 + pad - 6, yy, ln.segs[0].t, ns); });
      ctx.hit(0, x0, top, bw, yy - top + 4, 'basics.name');
      if (doc.basics.title) { yy += ctx.bs * 1.8; ctx.text(0, x0 + pad - 6, yy, doc.basics.title, { f: 'head', size: ctx.bs * 1.22, color: c.bandMuted || c.bandInk }); }
      var items = contactList(doc), ch = 0;
      if (items.length) { ch = contactStack(ctx, 0, x0 + bw + 12, y, x1 - x0 - bw - 12, items, { align: 'right' }); ctx.hit(0, x0 + bw, y, x1 - x0 - bw, ch, 'basics.contact'); }
      return y + Math.max(bh, ch) + 20 * ctx.gapK;
    },
    strip: function (ctx, x0, x1, y, o) {
      var r = HEADERS.split(ctx, x0, x1, y, o);
      return r;
    }
  };

  /* =====================================================================
     Section headings: draw at col.y, return nothing (col.y moves)
     ===================================================================== */
  function headStyle(ctx, col) {
    var D = ctx.D, ink = ctx.inks(col);
    var caps = D.headCaps != null ? D.headCaps : ['rule', 'line', 'bar', 'center', 'pill', 'side', 'block', 'dot', 'number', 'underline'].indexOf(D.heading) >= 0;
    var size = (D.headSize || (caps ? 9.4 : 11.6)) * ctx.k;
    if (col.kind === 'side') size = Math.min(size, (caps ? 9.2 : 11) * ctx.k);
    /* tracking stays at or under 0.05 em: wider spacing makes PDF readers and tracking systems read "S U M M A R Y" */
    return { f: 'head', size: size, caps: caps, ls: caps ? size * 0.05 : 0, color: D.heading === 'plain' || D.heading === 'side' ? ink.ink : ink.accent };
  }
  var secNo = 0;
  function heading(ctx, col, title, ref, opts) {
    var D = ctx.D, st = headStyle(ctx, col), ink = ctx.inks(col), x = col.x, w = col.w, size = st.size;
    var style = D.heading;
    if (col.kind === 'side' && (style === 'side' || style === 'block' || style === 'center' || style === 'number')) style = 'rule';
    var h = size * 2.2 + 4;
    col.need(h + (opts && opts.next || 0));
    var y = col.y, p = col.p, base = y + size * 1.05;
    var title2 = st.caps ? title.toUpperCase() : title;
    if (style === 'rule') {
      ctx.text(p, x, base, title2, st);
      ctx.op(p, { t: 'line', x1: x, y1: base + size * 0.55, x2: x + w, y2: base + size * 0.55, color: col.kind === 'side' && ctx.onBand(col) ? ink.rule : (D.id === 'ivy' ? ink.ink : ctx.col.rule), w: D.id === 'ivy' ? 0.7 : 0.8, deco: true });
      h = size * 2.05;
    } else if (style === 'line') {
      var tw = ctx.text(p, x, base, title2, st);
      ctx.op(p, { t: 'line', x1: x + tw + 8, y1: base - size * 0.32, x2: x + w, y2: base - size * 0.32, color: ink.rule, w: 0.8, deco: true });
      h = size * 1.95;
    } else if (style === 'bar') {
      ctx.op(p, { t: 'rect', x: x, y: base - size * 0.82, w: 3.2, h: size * 0.98, fill: ctx.inks(col).accent, deco: true });
      ctx.text(p, x + 9, base, title2, st);
      h = size * 1.95;
    } else if (style === 'underline') {
      ctx.text(p, x, base, title2, st);
      ctx.op(p, { t: 'rect', x: x, y: base + size * 0.42, w: 26, h: 2, fill: ink.accent, deco: true });
      h = size * 2.15;
    } else if (style === 'plain') {
      ctx.text(p, x, base, title2, Object.assign({}, st, { color: ink.ink }));
      h = size * 1.75;
    } else if (style === 'center') {
      var cw = ctx.width(title2, st), cx = x + w / 2;
      ctx.text(p, cx, base, title2, Object.assign({ align: 'center' }, st));
      ctx.op(p, { t: 'line', x1: x, y1: base - size * 0.32, x2: cx - cw / 2 - 10, y2: base - size * 0.32, color: ink.rule, w: 0.7, deco: true });
      ctx.op(p, { t: 'line', x1: cx + cw / 2 + 10, y1: base - size * 0.32, x2: x + w, y2: base - size * 0.32, color: ink.rule, w: 0.7, deco: true });
      h = size * 2.05;
    } else if (style === 'pill') {
      var pw = ctx.width(title2, st) + 18, fill = ctx.onBand(col) ? ink.accent : ctx.col.accent, tink = inkOn(fill);
      ctx.op(p, { t: 'rect', x: x, y: base - size * 1.02, w: pw, h: size * 1.5, r: size * 0.75, fill: fill, deco: true });
      ctx.text(p, x + 9, base, title2, Object.assign({}, st, { color: tink }));
      h = size * 2.25;
    } else if (style === 'block') {
      ctx.op(p, { t: 'rect', x: x - 6, y: base - size * 1.05, w: w + 12, h: size * 1.6, fill: ctx.col.soft, deco: true });
      ctx.text(p, x, base, title2, Object.assign({}, st, { color: ctx.col.accentText }));
      h = size * 2.3;
    } else if (style === 'dot') {
      ctx.op(p, { t: 'circle', cx: x + size * 0.36, cy: base - size * 0.34, r: size * 0.34, fill: ink.accent, deco: true });
      ctx.text(p, x + size * 1.1, base, title2, st);
      h = size * 1.95;
    } else if (style === 'number') {
      secNo++;
      var num = (secNo < 10 ? '0' : '') + secNo;
      var nw = ctx.text(p, x, base, num, { f: 'label', size: size, color: ink.accent, ls: 0.3 });
      ctx.text(p, x + nw + 8, base, title2, Object.assign({}, st, { color: ink.ink }));
      ctx.op(p, { t: 'line', x1: x, y1: base + size * 0.55, x2: x + w, y2: base + size * 0.55, color: ink.rule, w: 0.7, deco: true });
      h = size * 2.1;
    } else if (style === 'side') {
      /* the heading sits in the gutter on the first line of the section; content starts at the same y */
      var gw = (D.gutter || 100) - 14;
      var lines = ctx.richLines([{ runs: [{ t: title2 }] }], gw, { f: 'head', size: size * 0.92 });
      lines.forEach(function (ln, i) { ctx.text(p, x, y + size * 1.05 + i * size * 1.2, ln.segs[0].t, Object.assign({}, st, { size: size * 0.92, color: ctx.col.accentText })); });
      ctx.hit(p, x, y, gw, lines.length * size * 1.2 + 4, ref);
      return { gutter: true };
    }
    ctx.hit(p, x, y, w, h, ref);
    col.y = y + h + 2 * ctx.gapK;
    return {};
  }

  /* =====================================================================
     Entries and section bodies
     ===================================================================== */
  function dateSt(ctx, col) { var ink = ctx.inks(col); return { f: ctx.D.monoDates ? 'label' : 'body', size: ctx.bs * (ctx.D.monoDates ? 0.88 : 0.92), color: ink.muted }; }
  /* a paragraph block flowing in the column: returns nothing (col.y moves) */
  function flowRich(ctx, col, x, w, text, st, ref) {
    var blocks = RS.parse(text);
    if (!blocks.length) return;
    var size = st.size || ctx.bs, lh = ctx.lh(size), lines = ctx.richLines(blocks, w, st), y0 = col.y, p0 = col.p;
    lines.forEach(function (ln, i) {
      var gap = ln.li && ln.first && i ? size * 0.22 : 0;
      if (col.need(lh + gap)) { y0 = col.y; p0 = col.p; }
      col.y += gap;
      ctx.drawLine(col.p, x, col.y + size * 0.95, ln, st);
      col.y += lh;
      if (ref && (i === lines.length - 1 || false)) ctx.hit(col.p, x, y0, w, col.y - y0, ref);
    });
  }
  /* an entry's top lines: [{ left: [segments...], right: text }] laid one per row */
  function entryHead(ctx, col, x, w, rows, ref) {
    var ink = ctx.inks(col), y0 = col.y;
    rows.forEach(function (r) {
      var size = r.size || ctx.bs, lh = size * 1.42;
      var rw = r.right ? ctx.width(r.right, r.rst || dateSt(ctx, col)) + 10 : 0;
      var lines = ctx.richLines([{ runs: r.left.map(function (s) { return { t: s.t, b: s.f === 'bold', i: s.f === 'italic' }; }) }], w - rw, { size: size, f: r.f || 'body' });
      lines.forEach(function (ln, i) {
        col.need(lh);
        var by = col.y + size * 0.95;
        var cx = x;
        ln.segs.forEach(function (sg) { cx += ctx.text(col.p, cx, by, sg.t, { f: sg.f, size: size, color: r.color || ink.ink }); });
        if (!i && r.right) ctx.text(col.p, x + w, by, r.right, Object.assign({ align: 'right' }, r.rst || dateSt(ctx, col)));
        col.y += lh;
      });
    });
    return y0;
  }
  function jobEntry(ctx, col, sec, it, first) {
    var D = ctx.D, ink = ctx.inks(col), x = col.x, w = col.w, dates = RS.range(it, ctx.doc.dateStyle), style = D.entry, size = ctx.bs;
    var title = it.role || it.degree || it.name || '', org = it.org || '', loc = it.location || '';
    if (sec.type === 'education') { title = it.degree || ''; }
    var gap = (first ? 2 : 10) * ctx.gapK;
    if (!col.need(gap + size * 4.2)) col.y += gap;
    var y0 = col.y, p0 = col.p;
    var bodyX = x, bodyW = w, cardPad = 0;
    var tl = style === 'timeline' && col.kind === 'main', dl = style === 'dates' && col.kind === 'main', card = style === 'card' && col.kind === 'main';
    if (tl) { bodyX = x + 18; bodyW = w - 18; }
    if (dl) { var g = (D.gutter || 92); bodyX = x + g; bodyW = w - g; }
    if (card) { cardPad = 10; bodyX = x + cardPad; bodyW = w - cardPad * 2; col.y += cardPad; }
    var opsStart = ctx.page(col.p).ops.length;
    var B = { f: 'bold' }, I = { f: 'italic' };
    var orgLine = [org, loc].filter(Boolean).join(', ');
    if (dl) {
      /* dates in the left margin, then the content */
      var dy = col.y + size * 0.95;
      ctx.text(col.p, x, dy, dates, dateSt(ctx, col));
      if (loc) ctx.text(col.p, x, dy + size * 1.3, loc, { size: size * 0.86, color: ink.muted });
      entryHead(ctx, col, bodyX, bodyW, [{ left: [{ t: title || org, f: 'bold' }] }].concat(title && org ? [{ left: [{ t: org, f: 'italic' }], color: ink.muted }] : []));
    } else if (style === 'org' && col.kind === 'main') {
      entryHead(ctx, col, bodyX, bodyW, [{ left: [{ t: org || title, f: 'bold' }], right: loc }, { left: [{ t: org ? title : '', f: 'italic' }], right: dates }].filter(function (r) { return r.left[0].t || r.right; }));
    } else if (style === 'stacked' || col.kind === 'side') {
      entryHead(ctx, col, bodyX, bodyW, [{ left: [{ t: title || org, f: 'bold' }], size: size * 1.04 }].concat(title && org ? [{ left: [{ t: org, f: 'body' }], color: ink.accent }] : []));
      var meta = [title ? loc : [org, loc].filter(Boolean).slice(1).join(''), dates].filter(Boolean).join('  ·  ');
      if (meta) entryHead(ctx, col, bodyX, bodyW, [{ left: [{ t: meta, f: ctx.D.monoDates ? 'label' : 'body' }], size: size * 0.88, color: ink.muted }]);
    } else {
      if (tl) { var ty = col.y + size * 0.82; ctx.text(col.p, bodyX, ty, dates, Object.assign({}, dateSt(ctx, col), { size: size * 0.84, color: ink.accent })); col.y += size * 1.3; }
      entryHead(ctx, col, bodyX, bodyW, [{ left: [{ t: title || org, f: 'bold' }], right: tl ? '' : dates, size: size * 1.04 }]
        .concat(title && orgLine ? [{ left: [{ t: orgLine, f: 'italic' }], color: ink.muted }] : []));
    }
    if (sec.type === 'education' && it.score) entryHead(ctx, col, bodyX, bodyW, [{ left: [{ t: it.score, f: 'body' }], size: size * 0.94, color: ink.muted }]);
    if (it.link) entryHead(ctx, col, bodyX, bodyW, [{ left: [{ t: it.link, f: 'body' }], size: size * 0.9, color: ink.accent }]);
    if (it.text) { col.y += size * 0.25; flowRich(ctx, col, bodyX, bodyW, it.text, { size: size, color: ink.ink, bullet: D.bullet || (D.group === 'Creative' ? 'dash' : 'dot'), bulletColor: ink.accent }); }
    if (card) col.y += cardPad;
    /* decoration that needs the entry's height: the timeline rail and dot, the card */
    if (col.p === p0) {
      var hgt = col.y - y0;
      if (tl) {
        var pg = ctx.page(col.p), deco = [
          { t: 'line', x1: x + 4, y1: y0 + size * 0.9, x2: x + 4, y2: col.y + 6, color: ink.rule, w: 1.1, deco: true },
          { t: 'circle', cx: x + 4, cy: y0 + size * 0.5, r: 3.6, fill: ctx.col.paper, stroke: ink.accent, sw: 1.6, deco: true }
        ];
        pg.ops.splice.apply(pg.ops, [opsStart, 0].concat(deco));
      }
      if (card) {
        var pg2 = ctx.page(col.p);
        pg2.ops.splice(opsStart, 0, { t: 'rect', x: x, y: y0, w: w, h: hgt - size * 0.35, r: 8, fill: ctx.col.soft, deco: true });
      }
    }
    ctx.hit(p0, x, y0, w, (col.p === p0 ? col.y : ctx.bottom()) - y0, 'item:' + sec.id + ':' + it.id);
  }
  function levelOf(it) { return Math.max(0, Math.min(5, it.level || 0)); }
  function skillsBody(ctx, col, sec) {
    var D = ctx.D, ink = ctx.inks(col), size = ctx.bs, style = col.kind === 'side' && (D.skills === 'columns') ? 'inline' : D.skills, x = col.x, w = col.w;
    var its = sec.items.filter(function (it) { return !it.hidden && RS.itemText(it); });
    its.forEach(function (it, idx) {
      var y0 = col.y, p0 = col.p;
      var list = String(it.items || '').split(/\s*[,;\n]\s*/).filter(Boolean);
      if (style === 'tags') {
        if (it.name) entryHead(ctx, col, x, w, [{ left: [{ t: it.name, f: 'bold' }], size: size * 0.96 }]);
        var th = size * 1.75, cx = x, padX = size * 0.62;
        col.need(th);
        var rowY = col.y;
        list.forEach(function (s) {
          var tw = ctx.width(s, { size: size * 0.9 }) + padX * 2;
          if (cx > x && cx + tw > x + w) { cx = x; rowY += th + 3; col.y = rowY; if (col.need(th)) rowY = col.y; }
          ctx.op(col.p, { t: 'rect', x: n2(cx), y: n2(rowY), w: n2(tw), h: n2(th - 2), r: n2((th - 2) / 2), fill: ink.soft, deco: true });
          ctx.text(col.p, cx + padX, rowY + th * 0.62, s, { size: size * 0.9, color: ink.ink });
          cx += tw + 4;
        });
        col.y = rowY + th + 6;
      } else if (style === 'bars' || style === 'dots') {
        var lvl = levelOf(it);
        entryHead(ctx, col, x, w, [{ left: [{ t: it.name || list.slice(0, 1).join(''), f: 'bold' }], right: lvl ? RS.LEVELS[Math.min(4, lvl)] : '', rst: { size: size * 0.82, color: ink.muted } }]);
        if (lvl) {
          col.need(8);
          if (style === 'bars') {
            ctx.op(col.p, { t: 'rect', x: x, y: col.y + 1, w: w, h: 3.2, r: 1.6, fill: ink.soft, deco: true });
            ctx.op(col.p, { t: 'rect', x: x, y: col.y + 1, w: n2(w * Math.min(1, lvl / 4)), h: 3.2, r: 1.6, fill: ink.accent, deco: true });
          } else {
            for (var k = 0; k < 5; k++) ctx.op(col.p, { t: 'circle', cx: x + 4 + k * 11, cy: col.y + 3, r: 3.3, fill: k < Math.round(lvl * 5 / 4) ? ink.accent : ink.soft, deco: true });
          }
          col.y += 9;
        }
        if (list.length && it.name) flowRich(ctx, col, x, w, list.join(', '), { size: size * 0.92, color: ink.muted });
        col.y += 5;
      } else if (style === 'columns' && col.kind === 'main') {
        if (it.name) entryHead(ctx, col, x, w, [{ left: [{ t: it.name, f: 'bold' }], size: size * 0.96 }]);
        var n = w > 380 ? 3 : 2, cw = w / n, lh = ctx.lh(size), rowsN = Math.ceil(list.length / n);
        for (var r = 0; r < rowsN; r++) {
          col.need(lh);
          for (var cI = 0; cI < n; cI++) {
            var s2 = list[r + cI * rowsN];
            if (!s2) continue;
            ctx.op(col.p, { t: 'rect', x: n2(x + cI * cw + 1), y: n2(col.y + size * 0.48), w: 3, h: 3, fill: ink.accent, deco: true });
            var fit = ctx.richLines([{ runs: [{ t: s2 }] }], cw - 12, { size: size });
            ctx.text(col.p, x + cI * cw + 9, col.y + size * 0.95, fit[0] ? fit[0].segs[0].t : s2, { size: size, color: ink.ink });
          }
          col.y += lh;
        }
        col.y += 4;
      } else {
        /* inline: "Group: a, b, c" */
        var text = (it.name ? '**' + it.name.replace(/\*/g, '') + ':** ' : '') + list.join(', ');
        flowRich(ctx, col, x, w, text, { size: size, color: ink.ink });
        col.y += 2.5;
      }
      ctx.hit(p0, x, y0, w, (col.p === p0 ? col.y : ctx.bottom()) - y0, 'item:' + sec.id + ':' + it.id);
    });
  }
  function languagesBody(ctx, col, sec) {
    var D = ctx.D, ink = ctx.inks(col), size = ctx.bs, x = col.x, w = col.w;
    var its = sec.items.filter(function (it) { return !it.hidden && it.name; });
    var dots = D.skills === 'dots' || D.skills === 'bars';
    if (!dots && col.kind === 'main') {
      var t = its.map(function (it) { return it.name + (it.level ? ' (' + RS.LANG_LEVELS[it.level] + ')' : ''); }).join('  ·  ');
      var y0 = col.y, p0 = col.p;
      flowRich(ctx, col, x, w, t, { size: size, color: ink.ink });
      ctx.hit(p0, x, y0, w, col.y - y0, 'sec:' + sec.id);
      return;
    }
    its.forEach(function (it) {
      var y0 = col.y, p0 = col.p;
      entryHead(ctx, col, x, w, [{ left: [{ t: it.name, f: 'bold' }], right: it.level ? RS.LANG_LEVELS[it.level] : '', rst: { size: size * 0.86, color: ink.muted } }]);
      if (dots && it.level) {
        col.need(8);
        for (var k = 0; k < 5; k++) ctx.op(col.p, { t: 'circle', cx: x + 4 + k * 11, cy: col.y + 3, r: 3.3, fill: k < it.level ? ink.accent : ink.soft, deco: true });
        col.y += 10;
      }
      col.y += 2;
      ctx.hit(p0, x, y0, w, col.y - y0, 'item:' + sec.id + ':' + it.id);
    });
  }
  function simpleBody(ctx, col, sec) {
    var ink = ctx.inks(col), size = ctx.bs, x = col.x, w = col.w, T = RS.TYPES[sec.type].item;
    sec.items.filter(function (it) { return !it.hidden && RS.itemText(it); }).forEach(function (it, i) {
      var y0 = col.y, p0 = col.p;
      if (i) col.y += 5 * ctx.gapK;
      if (T === 'text') { flowRich(ctx, col, x, w, it.text, { size: size, color: ink.ink }); }
      else {
        var date = RS.fmtDate(it.end, ctx.doc.dateStyle);
        var sub = [it.org || it.role, it.contact].filter(Boolean).join('  ·  ');
        entryHead(ctx, col, x, w, [{ left: [{ t: it.name || '', f: 'bold' }], right: col.kind === 'side' ? '' : date }]
          .concat(sub || (col.kind === 'side' && date) ? [{ left: [{ t: [sub, col.kind === 'side' ? date : ''].filter(Boolean).join('  ·  '), f: 'body' }], size: size * 0.92, color: ink.muted }] : []));
        if (it.link) entryHead(ctx, col, x, w, [{ left: [{ t: it.link, f: 'body' }], size: size * 0.9, color: ink.accent }]);
        if (it.text) flowRich(ctx, col, x, w, it.text, { size: size * 0.96, color: ink.ink });
      }
      ctx.hit(p0, x, y0, w, (col.p === p0 ? col.y : ctx.bottom()) - y0, 'item:' + sec.id + ':' + it.id);
    });
  }
  function sectionBody(ctx, col, sec) {
    var T = RS.TYPES[sec.type].item;
    if (sec.type === 'skills') return skillsBody(ctx, col, sec);
    if (sec.type === 'languages') return languagesBody(ctx, col, sec);
    if (T === 'job' || T === 'school' || T === 'project' || (T === 'entry' && sec.items.some(function (it) { return it.start || it.end; }))) {
      sec.items.filter(function (it) { return !it.hidden && RS.itemText(it); }).forEach(function (it, i) { jobEntry(ctx, col, sec, it, i === 0); });
      return;
    }
    return simpleBody(ctx, col, sec);
  }
  function renderSection(ctx, col, sec, title) {
    var D = ctx.D, gapTop = 14 * ctx.gapK;
    if (col.y > ctx.topOf(col.p) + 2) col.y += gapTop;
    var hd = heading(ctx, col, title || sec.title, sec.id === '_summary' ? 'summary.title' : 'sec:' + sec.id, { next: ctx.bs * 1.6 });
    if (hd.gutter) {
      /* side headings: the body is indented by the gutter for the whole section */
      var g = D.gutter || 100, saved = { x: col.x, w: col.w };
      col.x += g; col.w -= g;
      if (sec.id === '_summary') flowRich(ctx, col, col.x, col.w, ctx.doc.summary, { size: ctx.bs, color: ctx.col.ink }, 'summary');
      else sectionBody(ctx, col, sec);
      col.x = saved.x; col.w = saved.w;
      return;
    }
    if (sec.id === '_summary') { var ink = ctx.inks(col); flowRich(ctx, col, col.x, col.w, ctx.doc.summary, { size: ctx.bs, color: ink.ink }, 'summary'); return; }
    sectionBody(ctx, col, sec);
  }

  /* which column a section goes in (two-column designs) */
  var SIDE_TYPES = { skills: 1, languages: 1, certifications: 1, awards: 1, interests: 1, references: 1 };

  /* =====================================================================
     Layout
     ===================================================================== */
  function docText(doc) { return RS.text(doc) + ' 0123456789–•·()+,.:/@'; }
  function layoutOnce(doc, des, fonts, photo, opts) {
    secNo = 0;
    var ctx = new Ctx(doc, des, fonts, opts);
    /* a side-column picture stays clear behind the portrait at the top of page 1 */
    if (des.media && des.media.zone === 'side' && photo) ctx.sideClear = ctx.M.t + Math.min((des.sideW || 180) - 46, 118 * ctx.k) + 6;
    ctx.page(0);
    var cols = ctx.cols(), M = ctx.M, D = des;
    var shape = (doc.photo && doc.photo.shape) || (D.photo === 'rounded' ? 'rounded' : 'circle');
    var useSide = !!cols.side;
    var main = new Col(ctx, cols.main[0], cols.main[1] - cols.main[0], M.t, 0, 'main');
    var side = useSide ? new Col(ctx, cols.side[0], cols.side[1] - cols.side[0], M.t, 0, 'side') : null;
    var hdr = HEADERS[D.header] || HEADERS.left;
    if (useSide) {
      /* name and headline at the top of the main column; photo and contact head the side column */
      main.y = hdr(ctx, main.x, main.x + main.w, M.t + 4, { photo: null, noContact: true });
      var sy = M.t;
      if (photo) { var s = Math.min(side.w, 118 * ctx.k); photoOp(ctx, 0, photo, side.x + (side.w - s) / 2, sy, s, shape); sy += s + 18; }
      side.y = sy;
      var items = contactList(doc);
      if (items.length) {
        var ink = ctx.inks(side);
        heading(ctx, side, 'Contact', 'basics.contact', {});
        var c0 = side.y;
        side.y += contactStack(ctx, 0, side.x, side.y - 4, side.w, items, { icons: true, color: ink.ink, iconColor: ink.accent, size: ctx.bs * 0.92 });
        ctx.hit(0, side.x, c0, side.w, side.y - c0, 'basics.contact');
        side.y += 4;
      }
    } else {
      var hx0 = M.l, hx1 = ctx.W - M.r;
      if (D.header === 'strip') hx0 = Math.max(hx0, 34);
      main.y = hdr(ctx, hx0, hx1, M.t + 2, { photo: photo, shape: shape });
    }
    /* summary first, in the main column */
    if (RS.plain(doc.summary).trim()) renderSection(ctx, main, { id: '_summary', type: 'custom', items: [] }, doc.summaryTitle || 'Summary');
    var vis = RS.visible(doc);
    var toSide = function (s) { return useSide && (s.side === 'side' || (s.side !== 'main' && SIDE_TYPES[s.type])); };
    if (useSide) vis.filter(toSide).forEach(function (s) { renderSection(ctx, side, s); });
    vis.filter(function (s) { return !toSide(s); }).forEach(function (s) { renderSection(ctx, main, s); });
    /* running footer on every page when there are several */
    if (ctx.pages.length > 1) {
      ctx.pages.forEach(function (pg, i) {
        var fx = cols.main[0], fy = ctx.H - Math.max(18, M.b * 0.5);
        ctx.text(i, cols.main[1], fy, (doc.basics.name ? doc.basics.name + '  ·  ' : '') + 'Page ' + (i + 1) + ' of ' + ctx.pages.length, { size: ctx.bs * 0.78, color: ctx.col.faint, align: 'right' });
      });
    }
    if (doc.sampleMark && !opts.noMark) ctx.pages.forEach(function (pg) { pg.ops.push({ t: 'text', x: n2(ctx.W / 2 - 120), y: n2(ctx.H / 2 + 60), s: 'SAMPLE', face: fonts.roles.head[0], size: 96, color: '#D8DCE3', ls: 8, rot: -32, alpha: 0.35, wm: true }); });
    return { pages: ctx.pages, W: ctx.W, H: ctx.H, design: des.id, doc: doc, fonts: fonts, k: ctx.k, wants: ctx.wants };
  }
  /* how much of the last page holds content (0..1), not counting the running footer and decoration */
  function lastUse(res) {
    var pg = res.pages[res.pages.length - 1], top = 40, maxY = 0;
    pg.ops.forEach(function (op) { if (op.t === 'text' && !op.wm && op.y < res.H - 30) maxY = Math.max(maxY, op.y); });
    return Math.max(0, maxY - top) / (res.H - 80);
  }
  /* layout(doc, opts) -> Promise<{ pages, W, H, design, doc, warnings }>. opts: { design, ats, fit ('auto' | 'one' | 'off'), noMark } */
  function layout(doc, opts) {
    opts = opts || {};
    doc = RS.sanitize(doc);
    var des = design(opts.design || doc.design);
    if (opts.ats) des = atsTwin(des);
    var wantPhoto = !opts.ats && des.photo && doc.photo && doc.photo.show && doc.photo.src;
    var shape = (doc.photo && doc.photo.shape) || (des.photo === 'rounded' ? 'rounded' : 'circle');
    return Promise.all([
      Promise.resolve(LE.fonts && LE.fonts.ready ? LE.fonts.ready() : null).catch(function () {}),
      wantPhoto ? photoFor(doc.photo.src, shape) : Promise.resolve(null)
    ]).then(function (r) {
      var photo = r[1];
      return prepareFonts(des, docText(doc)).then(async function (fonts) {
        /* a layout that asks for pictures (zones and sizes are known only once laid out) is laid out again with them */
        var withMedia = async function (o) {
          o = Object.assign({}, o, { mediaCache: mediaCache });
          var r = layoutOnce(doc, des, fonts, photo, o);
          if (r.wants && r.wants.length) {
            await Promise.all(r.wants.map(function (w) { return prepareMedia(w).then(function (m) { mediaCache[w.key] = m; }); }));
            r = layoutOnce(doc, des, fonts, photo, o);
          }
          return r;
        };
        var res = await withMedia(opts);
        var fit = opts.fit || doc.fit || 'auto';
        if (fit === 'one' && res.pages.length > 1) {
          var ks = [0.96, 0.92, 0.88, 0.85, 0.82];
          for (var i = 0; i < ks.length && res.pages.length > 1; i++) res = await withMedia(Object.assign({}, opts, { fitK: ks[i] }));
        } else if (fit === 'auto' && res.pages.length > 1 && lastUse(res) < 0.2) {
          /* a few lines spilled onto the last page: tighten a little rather than leave a nearly empty page */
          var n = res.pages.length, ks2 = [0.97, 0.94, 0.91];
          for (var j = 0; j < ks2.length; j++) { var r2 = await withMedia(Object.assign({}, opts, { fitK: ks2[j] })); if (r2.pages.length < n) { res = r2; break; } }
        }
        res.warnings = fonts.std ? [{ id: 'fonts', text: 'The design’s fonts did not load, so a standard font is used.' }] : [];
        res.ats = des.ats || (des.layout === 'single' ? 'best' : 'good');
        res.atsCopy = !!opts.ats;
        return res;
      });
    });
  }

  /* =====================================================================
     Painters
     ===================================================================== */
  function rrPath(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    return 'M' + n2(x + r) + ' ' + n2(y) + 'H' + n2(x + w - r) + 'Q' + n2(x + w) + ' ' + n2(y) + ' ' + n2(x + w) + ' ' + n2(y + r) +
      'V' + n2(y + h - r) + 'Q' + n2(x + w) + ' ' + n2(y + h) + ' ' + n2(x + w - r) + ' ' + n2(y + h) + 'H' + n2(x + r) +
      'Q' + n2(x) + ' ' + n2(y + h) + ' ' + n2(x) + ' ' + n2(y + h - r) + 'V' + n2(y + r) + 'Q' + n2(x) + ' ' + n2(y) + ' ' + n2(x + r) + ' ' + n2(y) + 'Z';
  }
  function ellipsePath(cx, cy, rx, ry) {
    var k = 0.5523;
    return 'M' + n2(cx - rx) + ' ' + n2(cy) + 'C' + n2(cx - rx) + ' ' + n2(cy - ry * k) + ' ' + n2(cx - rx * k) + ' ' + n2(cy - ry) + ' ' + n2(cx) + ' ' + n2(cy - ry) +
      'C' + n2(cx + rx * k) + ' ' + n2(cy - ry) + ' ' + n2(cx + rx) + ' ' + n2(cy - ry * k) + ' ' + n2(cx + rx) + ' ' + n2(cy) +
      'C' + n2(cx + rx) + ' ' + n2(cy + ry * k) + ' ' + n2(cx + rx * k) + ' ' + n2(cy + ry) + ' ' + n2(cx) + ' ' + n2(cy + ry) +
      'C' + n2(cx - rx * k) + ' ' + n2(cy + ry) + ' ' + n2(cx - rx) + ' ' + n2(cy + ry * k) + ' ' + n2(cx - rx) + ' ' + n2(cy) + 'Z';
  }
  /* one page -> SVG markup. o: { width, label, hits (true: add invisible hit areas with data-ref) } */
  function toSVG(page, o) {
    o = o || {};
    var out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n2(page.w) + ' ' + n2(page.h) + '"' + (o.width ? ' width="' + n2(o.width) + '" height="' + n2(o.width * page.h / page.w) + '"' : '') + ' role="img" aria-label="' + esc(o.label || 'Résumé preview') + '" style="font-kerning:none;font-optical-sizing:none;font-variant-ligatures:common-ligatures;text-rendering:geometricPrecision;letter-spacing:0;word-spacing:0;font-feature-settings:normal;font-variation-settings:normal;font-stretch:normal;text-transform:none;font-synthesis:none">'];
    out.push('<rect width="100%" height="100%" fill="#FFFFFF"/>');
    page.ops.forEach(function (op) {
      var al = op.alpha != null && op.alpha < 1 ? ' opacity="' + n2(op.alpha) + '"' : '';
      var fs = function () { return (op.fill ? 'fill="' + op.fill + '"' : 'fill="none"') + (op.stroke ? ' stroke="' + op.stroke + '" stroke-width="' + n2(op.sw || 0.6) + '"' : '') + al; };
      if (op.t === 'rect') {
        if (op.r) out.push('<path d="' + rrPath(op.x, op.y, op.w, op.h, op.r) + '" ' + fs() + '/>');
        else out.push('<rect x="' + n2(op.x) + '" y="' + n2(op.y) + '" width="' + n2(op.w) + '" height="' + n2(op.h) + '" ' + fs() + '/>');
      } else if (op.t === 'line') {
        out.push('<line x1="' + n2(op.x1) + '" y1="' + n2(op.y1) + '" x2="' + n2(op.x2) + '" y2="' + n2(op.y2) + '" stroke="' + op.color + '" stroke-width="' + op.w + '"/>');
      } else if (op.t === 'circle') {
        if (op.half) return;
        out.push('<circle cx="' + n2(op.cx) + '" cy="' + n2(op.cy) + '" r="' + n2(op.r) + '" ' + fs() + '/>');
      } else if (op.t === 'ellipse') {
        out.push('<path d="' + ellipsePath(op.cx, op.cy, op.rx, op.ry) + '" fill="none" stroke="' + op.stroke + '" stroke-width="' + n2(op.sw) + '"/>');
      } else if (op.t === 'path') {
        out.push('<path d="' + op.d + '" ' + fs() + ' stroke-linecap="round" stroke-linejoin="round"/>');
      } else if (op.t === 'text') {
        var f = op.face || {};
        var fam = f.css || ("'" + f.family + "'");
        out.push('<text x="' + n2(op.x) + '" y="' + n2(op.y) + '" font-family="' + esc(fam) + '" font-weight="' + (f.weight || 400) + '"' + (f.italic ? ' font-style="italic"' : '') + ' font-size="' + n2(op.size) + '" fill="' + op.color + '"' + (op.ls ? ' letter-spacing="' + n2(op.ls) + '"' : '') + (op.rot ? ' transform="rotate(' + n2(op.rot) + ' ' + n2(op.x) + ' ' + n2(op.y) + ')"' : '') + al + ' xml:space="preserve">' + esc(op.s) + '</text>');
      } else if (op.t === 'img') {
        out.push('<image href="' + esc(op.src) + '" x="' + n2(op.x) + '" y="' + n2(op.y) + '" width="' + n2(op.w) + '" height="' + n2(op.h) + '" preserveAspectRatio="' + (op.fit === 'fill' ? 'none' : 'xMidYMid meet') + '"' + al + '/>');
      }
    });
    if (o.hits) page.hits.forEach(function (h) { out.push('<rect class="rsm-hit" data-ref="' + esc(h.ref) + '" x="' + h.x + '" y="' + h.y + '" width="' + h.w + '" height="' + h.h + '" rx="3" fill="transparent"/>'); });
    out.push('</svg>');
    return out.join('');
  }
  function webFonts(res) {
    if (!LE.fonts || !LE.fonts.load) return Promise.resolve();
    var want = {};
    res.pages.forEach(function (p) { p.ops.forEach(function (op) { if (op.t === 'text' && op.face && !op.face.std) { var k = op.face.family + '|' + (op.face.italic ? 1 : 0); (want[k] = want[k] || { fam: op.face.family, it: op.face.italic, w: {}, t: '' }); want[k].w[op.face.weight] = 1; if (want[k].t.length < 6000) want[k].t += op.s; } }); });
    return Promise.all(Object.keys(want).map(function (k) {
      var x = want[k];
      return Promise.resolve(LE.fonts.load(x.fam, { weights: Object.keys(x.w).map(Number), italic: !!x.it, text: x.t })).catch(function () {});
    }));
  }
  function dataBytes(src) {
    var m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(src || '');
    if (!m) return null;
    var bin = atob(m[2]), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return { type: m[1], bytes: u };
  }
  function hexRgb(L, c) { var v = rgb(c); return L.rgb(v[0], v[1], v[2]); }
  /* layout -> PDF bytes: vector text in embedded subset fonts (with ToUnicode, so the text can be copied and parsed),
     written in the layout's reading order; email, phone and links become link annotations. */
  function toPDF(res) {
    return lazy('assets/vendor/pdf-lib.min.js').then(function () {
      var L = global.PDFLib;
      return L.PDFDocument.create().then(function (pdf) {
        if (global.fontkit) pdf.registerFontkit(global.fontkit);
        var fonts = new Map(), images = new Map(), jobs = [];
        res.pages.forEach(function (p) {
          p.ops.forEach(function (op) {
            if (op.t === 'text' && op.face && !fonts.has(op.face)) {
              var f = op.face; fonts.set(f, null);
              jobs.push((f.std ? pdf.embedFont(L.StandardFonts[f.std]) : pdf.embedFont(f.bytes, { subset: true })).then(function (ef) { fonts.set(f, ef); }));
            }
            if (op.t === 'img' && !images.has(op.src)) {
              images.set(op.src, null);
              var b = dataBytes(op.src);
              if (b) jobs.push((b.type === 'png' ? pdf.embedPng(b.bytes) : pdf.embedJpg(b.bytes)).then(function (im) { images.set(op.src, im); }, function () {}));
            }
          });
        });
        return Promise.all(jobs).then(function () {
          res.pages.forEach(function (p) {
            var page = pdf.addPage([p.w, p.h]), H = p.h, annots = [];
            p.ops.forEach(function (op) {
              var al = op.alpha != null && op.alpha < 1 ? op.alpha : null;
              if (op.t === 'rect') {
                if (op.r) {
                  var o = { x: 0, y: H, borderWidth: op.stroke ? op.sw : 0 };
                  if (op.fill) o.color = hexRgb(L, op.fill);
                  if (op.stroke) o.borderColor = hexRgb(L, op.stroke);
                  page.drawSvgPath(rrPath(op.x, op.y, op.w, op.h, op.r), o);
                } else {
                  var ro = { x: op.x, y: H - op.y - op.h, width: op.w, height: op.h };
                  if (op.fill) ro.color = hexRgb(L, op.fill);
                  if (op.stroke) { ro.borderColor = hexRgb(L, op.stroke); ro.borderWidth = op.sw; }
                  page.drawRectangle(ro);
                }
              } else if (op.t === 'line') {
                page.drawLine({ start: { x: op.x1, y: H - op.y1 }, end: { x: op.x2, y: H - op.y2 }, thickness: op.w, color: hexRgb(L, op.color) });
              } else if (op.t === 'circle') {
                if (op.half) return;
                var co = { x: op.cx, y: H - op.cy, xScale: op.r, yScale: op.r };
                if (op.fill) co.color = hexRgb(L, op.fill);
                if (op.stroke) { co.borderColor = hexRgb(L, op.stroke); co.borderWidth = op.sw; }
                page.drawEllipse(co);
              } else if (op.t === 'ellipse') {
                page.drawEllipse({ x: op.cx, y: H - op.cy, xScale: op.rx, yScale: op.ry, borderColor: hexRgb(L, op.stroke), borderWidth: op.sw });
              } else if (op.t === 'path') {
                var po = { x: 0, y: H, borderWidth: op.stroke ? op.sw : 0 };
                if (op.fill) po.color = hexRgb(L, op.fill);
                if (op.stroke) { po.borderColor = hexRgb(L, op.stroke); if (L.LineCapStyle) po.borderLineCap = L.LineCapStyle.Round; }
                page.drawSvgPath(op.d, po);
              } else if (op.t === 'text') {
                var ef = fonts.get(op.face);
                if (!ef) return;
                if (op.ls) page.pushOperators(L.setCharacterSpacing(op.ls));
                var to = { x: op.x, y: H - op.y, size: op.size, font: ef, color: hexRgb(L, op.color) };
                if (op.rot) to.rotate = L.degrees(-op.rot);
                if (al != null) to.opacity = al;
                try { page.drawText(op.s, to); } catch (e) { try { page.drawText(op.s.replace(/[^\x20-\x7E]/g, '?'), to); } catch (e2) {} }
                if (op.ls) page.pushOperators(L.setCharacterSpacing(0));
              } else if (op.t === 'img') {
                var im = images.get(op.src);
                if (!im) return;
                page.drawImage(im, { x: op.x, y: H - op.y - op.h, width: op.w, height: op.h });
              } else if (op.t === 'link' && op.url) {
                annots.push(op);
              }
            });
            /* clickable email, phone and links */
            if (annots.length && L.PDFName && L.PDFString) {
              try {
                var arr = annots.map(function (a) {
                  var dict = pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [a.x, H - a.y - a.h, a.x + a.w, H - a.y], Border: [0, 0, 0],
                    A: { Type: 'Action', S: 'URI', URI: L.PDFString.of(String(a.url).slice(0, 500)) } });
                  return pdf.context.register(dict);
                });
                page.node.set(L.PDFName.of('Annots'), pdf.context.obj(arr));
              } catch (e) {}
            }
          });
          var doc = res.doc || {}, B = doc.basics || {};
          try {
            pdf.setTitle(((B.name || 'Résumé') + (B.title ? ' – ' + B.title : '')).trim(), { showInWindowTitleBar: true });
            pdf.setAuthor(String(B.name || ''));
            pdf.setSubject('Résumé' + (B.name ? ' of ' + B.name : ''));
            var kw = [];
            (doc.sections || []).forEach(function (s) { if (s.type === 'skills' && !s.hidden) s.items.forEach(function (it) { String(it.items || '').split(',').forEach(function (k) { k = k.trim(); if (k && kw.length < 40) kw.push(k); }); }); });
            pdf.setKeywords(['résumé', 'CV'].concat(B.title ? [B.title] : [], kw));
            pdf.setCreator('JustEdit'); pdf.setProducer('JustEdit CV and résumé (pdf-lib)');
            pdf.setCreationDate(new Date()); pdf.setModificationDate(new Date());
            pdf.setLanguage('en');
          } catch (e) {}
          return pdf.save({ useObjectStreams: true });
        });
      });
    });
  }
  function pdf(doc, opts) {
    return layout(doc, Object.assign({ noMark: false }, opts)).then(function (res) {
      return toPDF(res).then(function (bytes) { return { bytes: bytes, pages: res.pages.length, warnings: res.warnings, name: RS.fileBase(res.doc) + (opts && opts.ats ? '-ATS' : '') + '.pdf' }; });
    });
  }

  LE.resumeRender = {
    DESIGNS: DESIGNS, design: design, atsTwin: atsTwin, layout: layout, toSVG: toSVG, toPDF: toPDF, pdf: pdf, webFonts: webFonts,
    contrast: contrast, mix: mix, inkOn: inkOn, contactList: contactList, initials: initials, photoFor: photoFor, PAGES: PAGES,
    GROUPS: ['With images', 'Creative', 'Standard']
  };
})(typeof window !== 'undefined' ? window : globalThis);
